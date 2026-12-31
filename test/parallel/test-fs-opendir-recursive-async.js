'use strict';

const common = require('../common');
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const tmpdir = require('../common/tmpdir');

async function read(path) {
  const options = { recursive: true, bufferSize: 1 };
  const dir = await fs.promises.opendir(path, options);
  const names = [];
  for await (const entry of dir) {
    names.push(entry.name);
  }
  assert.deepStrictEqual(names, ['subdir', 'nested', 'file']);

  // Close while the first read is opening a subdirectory.
  const other = await fs.promises.opendir(path, options);
  const pending = other.read();
  const closed = other.close();
  const afterClose = assert.rejects(other.read(), { code: 'ERR_DIR_CLOSED' });
  assert.strictEqual((await pending).name, 'subdir');
  await closed;
  await afterClose;
}

if (process.argv[2]) {
  read(process.argv[2]).then(common.mustCall());
} else {
  tmpdir.refresh();
  fs.mkdirSync(tmpdir.resolve('subdir', 'nested'), { recursive: true });
  fs.writeFileSync(tmpdir.resolve('subdir', 'nested', 'file'), '');

  const child = spawnSync(process.execPath, ['--trace-sync-io', __filename, tmpdir.path],
                          { encoding: 'utf8' });
  assert.strictEqual(child.status, 0, child.stderr);
  assert.doesNotMatch(child.stderr, /Detected use of sync API/);
}
