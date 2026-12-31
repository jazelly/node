'use strict';

const common = require('../common');
const assert = require('node:assert');
const fs = require('node:fs');
const tmpdir = require('../common/tmpdir');

tmpdir.refresh();
fs.mkdirSync(tmpdir.resolve('dir'));
fs.writeFileSync(tmpdir.resolve('dir', 'file'), '');

async function test() {
  for (const recursive of ['false', 0, 1, {}]) {
    await assert.rejects(fs.promises.readdir(tmpdir.path, { recursive }), {
      code: 'ERR_INVALID_ARG_TYPE',
      message: /options\.recursive/,
    });
  }

  for (const recursive of [null, undefined, false]) {
    assert.deepStrictEqual(await fs.promises.readdir(tmpdir.path, { recursive }), ['dir']);
  }
}

test().then(common.mustCall());
