'use strict';
const common = require('../common');
const { isMainThread } = require('worker_threads');
const { spawnSyncAndAssert } = require('../common/child_process');

if (!isMainThread) {
  common.skip('This test only works on the main thread');
}

// Dropping the whole scope must not reinstate a runtime default that
// was explicitly dropped.
spawnSyncAndAssert(process.execPath, [
  '--permission', '--allow-env=TZ', '-e', `
    const assert = require('assert');
    assert.strictEqual(process.permission.has('env', 'TZ'), true);
    process.permission.drop('env', 'TZ');
    assert.strictEqual(process.permission.has('env', 'TZ'), false);
    process.permission.drop('env');
    assert.strictEqual(process.permission.has('env', 'TZ'), false);
    assert.strictEqual(process.env.TZ, undefined);
  `,
], { env: { ...process.env, TZ: 'UTC' } }, {});
