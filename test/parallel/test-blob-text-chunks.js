'use strict';

const common = require('../common');
const assert = require('node:assert');
const { Blob } = require('node:buffer');

// Split the initial BOM, a multi-byte character and a second BOM across
// parts, then leave an incomplete sequence for the decoder to flush.
const bytes = Buffer.from('\uFEFF\u{1F34E}\uFEFF\u20AC');
const parts = Array.from(bytes.subarray(0, -1), (byte) => Uint8Array.of(byte));
const blob = new Blob(parts);

Promise.all([blob.text(), blob.text()]).then(common.mustCall(([first, second]) => {
  assert.strictEqual(first, '\u{1F34E}\uFEFF\uFFFD');
  assert.strictEqual(second, first);
}));
