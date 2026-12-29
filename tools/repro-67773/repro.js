'use strict';

// Standalone reproduction for
//   https://github.com/nodejs/node/issues/67773
//   https://github.com/nodejs/node/issues/66465
//
// Both reports describe intermittent data corruption on Windows x64 with the
// official Node.js >= 24 binaries: valid zstd/gzip input sometimes fails to
// decompress (or decompresses to the wrong bytes), and even
// Buffer.alloc(n).fill(x) is reported to produce wrong contents.
//
// This script has no dependencies and does not use the test harness, so it can
// be run with any node binary (official releases included):
//
//   node tools/repro-67773/repro.js [--rounds=5000] [--inject]
//
// Every round runs each probe once, interleaved, because the reports say the
// failures come in bursts. Exit code is 1 if any probe saw a wrong result.
//
// Probes:
//   fill       Buffer.alloc(n).fill(0x41), verified by sha256 AND by a byte
//              scan. No zlib involved (from #66465).
//   js-fill    Same, but filled and checksummed by plain JS loops. Control:
//              if only this one stays clean, native memory/SIMD paths are
//              the suspects.
//   zstd       zstdDecompressSync of a ~360 KB frame without checksum; the
//              output is compared byte by byte (silent corruption).
//   gzip       gunzipSync of the same payload (zlib verifies its own CRC32).
//   brotli     brotliDecompressSync of the same payload (reported clean).
//   zstd-ck    zstdDecompressSync of small checksummed frames (from #67773).
//
// --inject flips one byte in a few results on purpose, to prove that the
// detection works on a healthy machine.

const zlib = require('zlib');
const crypto = require('crypto');
const os = require('os');

const args = process.argv.slice(2);
const ROUNDS = Number((args.find((a) => a.startsWith('--rounds=')) || '').slice(9)) || 5000;
const INJECT = args.includes('--inject');
const HAS_ZSTD = typeof zlib.zstdCompressSync === 'function';
const MAX_DETAILS = 10;

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

// Describes how `actual` differs from `expected`: where the first wrong byte
// is, how many bytes are wrong and how far the damage spans. The offsets
// modulo 16/32/64 hint at the vector width if a SIMD path is involved.
function describeDiff(actual, expected) {
  if (actual.length !== expected.length) {
    return { kind: 'length', actual: actual.length, expected: expected.length };
  }
  let first = -1;
  let last = -1;
  let wrong = 0;
  for (let i = 0; i < actual.length; i++) {
    if (actual[i] !== expected[i]) {
      if (first === -1) first = i;
      last = i;
      wrong++;
    }
  }
  if (first === -1) return { kind: 'none' };
  return {
    kind: 'content',
    first,
    last,
    span: last - first + 1,
    wrongBytes: wrong,
    firstMod64: first % 64,
    actual: actual.subarray(first, Math.min(first + 16, actual.length)).toString('hex'),
    expected: expected.subarray(first, Math.min(first + 16, expected.length)).toString('hex'),
  };
}

// --- Inputs, all generated in-process and never mutated afterwards. ---

const FILL_SIZE = 366890;
const fillExpected = Buffer.alloc(FILL_SIZE, 0x41);
const fillExpectedHash = sha256(fillExpected);

const payload = Buffer.from(
  Array.from({ length: 4000 }, (_, i) =>
    `line-${i} session-record payload with some repeated text to make it compressible 0123456789\n`,
  ).join(''),
);
const packed = {
  gzip: zlib.gzipSync(payload),
  brotli: zlib.brotliCompressSync(payload),
};
if (HAS_ZSTD) packed.zstd = zlib.zstdCompressSync(payload);

// Small low-compressibility records as individual checksummed frames (#67773).
const frames = [];
const records = [];
if (HAS_ZSTD) {
  const withChecksum = { params: { [zlib.constants.ZSTD_c_checksumFlag]: 1 } };
  let seed = 123456789;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  for (let i = 0; i < 1500; i++) {
    let t = '';
    const n = 1200 + ((rnd() * 1800) | 0);
    for (let j = 0; j < n; j++) t += alphabet[(rnd() * alphabet.length) | 0];
    const record = Buffer.from(JSON.stringify({ i, t }) + '\n');
    records.push(record);
    frames.push(zlib.zstdCompressSync(record, withChecksum));
  }
}

// --- Bookkeeping. ---

const stats = {};
const details = [];
const failedRounds = new Set();
let round = 0;

function stat(name) {
  return stats[name] ??= { runs: 0, mismatches: 0, throws: 0, errorCodes: {} };
}

function report(name, info) {
  failedRounds.add(round);
  if (details.length < MAX_DETAILS) {
    details.push({ probe: name, round, ms: Date.now() - startedAt, ...info });
  }
}

function inject(buf) {
  if (INJECT && round % 1000 === 500) buf[buf.length >> 1] ^= 0xff;
}

function checkDecompress(name, fn, input, expected) {
  const s = stat(name);
  s.runs++;
  let out;
  try {
    out = fn(input);
  } catch (err) {
    s.throws++;
    s.errorCodes[err.code] = (s.errorCodes[err.code] || 0) + 1;
    // Was the input damaged, or did decoding intact input fail?
    report(name, { threw: err.code, retrySucceeds: succeeds(fn, input) });
    return;
  }
  inject(out);
  if (out.equals(expected)) return;
  s.mismatches++;
  report(name, { diff: describeDiff(out, expected), retrySucceeds: succeeds(fn, input) });
}

function succeeds(fn, input) {
  try {
    fn(input);
    return true;
  } catch {
    return false;
  }
}

function probeFill() {
  const s = stat('fill');
  s.runs++;
  const b = Buffer.alloc(FILL_SIZE);
  b.fill(0x41);
  inject(b);
  const hash = sha256(b);
  if (hash === fillExpectedHash) return;
  s.mismatches++;
  // Distinguish a wrong buffer from a wrong hash of a correct buffer.
  const diff = describeDiff(b, fillExpected);
  report('fill', { diff, secondHashMatches: sha256(b) === fillExpectedHash });
}

function probeJsFill() {
  const s = stat('js-fill');
  s.runs++;
  const b = new Uint8Array(FILL_SIZE);
  for (let i = 0; i < b.length; i++) b[i] = 0x41;
  inject(b);
  let sum = 0;
  for (let i = 0; i < b.length; i++) sum = (sum + b[i]) | 0;
  if (sum === FILL_SIZE * 0x41) return;
  s.mismatches++;
  report('js-fill', { sum, expected: FILL_SIZE * 0x41 });
}

// --- Run. ---

const cpu = os.cpus()[0] || {};
console.log(JSON.stringify({
  node: process.version,
  platform: process.platform,
  arch: process.arch,
  osRelease: os.release(),
  cpu: cpu.model,
  cores: os.cpus().length,
  totalMemGB: +(os.totalmem() / 2 ** 30).toFixed(1),
  clang: process.config.variables.clang,
  zstd: process.versions.zstd,
  zlib: process.versions.zlib,
  rounds: ROUNDS,
  inject: INJECT,
}, null, 2));

const startedAt = Date.now();
for (round = 0; round < ROUNDS; round++) {
  probeFill();
  probeJsFill();
  if (HAS_ZSTD) checkDecompress('zstd', zlib.zstdDecompressSync, packed.zstd, payload);
  checkDecompress('gzip', zlib.gunzipSync, packed.gzip, payload);
  checkDecompress('brotli', zlib.brotliDecompressSync, packed.brotli, payload);
  if (HAS_ZSTD) {
    for (let k = 0; k < 6; k++) {
      const i = (round * 6 + k) % frames.length;
      checkDecompress('zstd-ck', zlib.zstdDecompressSync, frames[i], records[i]);
    }
  }
}
const seconds = (Date.now() - startedAt) / 1000;

console.table(stats, ['runs', 'mismatches', 'throws']);
for (const [name, s] of Object.entries(stats)) {
  if (s.throws) console.log(`${name} error codes:`, s.errorCodes);
}
if (!HAS_ZSTD) console.log('zstd probes skipped: this node has no zstd support');
if (details.length) {
  console.log(`first ${details.length} failures:`);
  for (const d of details) console.log(JSON.stringify(d));
}

const failed = failedRounds.size;
console.log(`${failed ? 'FAIL' : 'PASS'}: ${failed}/${ROUNDS} rounds had a wrong result ` +
            `(${seconds.toFixed(1)}s)`);
process.exitCode = failed ? 1 : 0;
