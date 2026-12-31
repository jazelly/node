'use strict';

const common = require('../common');
const assert = require('node:assert');
const { openAsBlob } = require('node:fs');
const tmpdir = require('../common/tmpdir');

tmpdir.refresh();

async function test() {
  await assert.rejects(openAsBlob(123), { code: 'ERR_INVALID_ARG_TYPE' });
  await assert.rejects(openAsBlob(__filename, null), { code: 'ERR_INVALID_ARG_TYPE' });
  const missing = tmpdir.resolve('missing');
  await assert.rejects(openAsBlob(missing), { code: 'ENOENT', path: missing });
}

test().then(common.mustCall());
