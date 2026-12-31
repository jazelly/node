'use strict';

const common = require('../common');
const assert = require('node:assert');
const fs = require('node:fs');
const { promisify } = require('node:util');
const tmpdir = require('../common/tmpdir');

if (!common.isMacOS) {
  common.skip('lchmod is only available on macOS');
}

tmpdir.refresh();

async function test() {
  const file = tmpdir.resolve('file');
  const dir = tmpdir.resolve('dir');
  fs.writeFileSync(file, '');
  fs.mkdirSync(dir);

  for (const lchmod of [fs.lchmodSync, promisify(fs.lchmod), fs.promises.lchmod]) {
    for (const [path, mode] of [[file, 0o444], [file, 0o200], [dir, 0o555]]) {
      fs.chmodSync(path, mode);
      await lchmod(path, 0o700);
      assert.strictEqual(fs.lstatSync(path).mode & 0o777, 0o700);
    }
  }
}

test().then(common.mustCall());
