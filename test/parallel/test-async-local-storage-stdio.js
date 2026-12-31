'use strict';

const common = require('../common');
const assert = require('assert');
const { AsyncLocalStorage } = require('async_hooks');
const { spawnSyncAndAssert } = require('../common/child_process');
const { gcUntil } = require('../common/gc');

if (process.argv[2] === 'child') {
  const storage = new AsyncLocalStorage();
  let ref;
  storage.run({}, common.mustCall(() => {
    ref = new WeakRef(storage.getStore());
    console.log('out');
    console.error('err');
    assert.strictEqual(storage.getStore(), ref.deref());
  }));

  gcUntil('the first console call releases its store', () => !ref.deref());
} else {
  // Ensure both streams are pipes and have not been accessed yet.
  spawnSyncAndAssert(process.execPath, ['--expose-gc', __filename, 'child'], {
    stdout: 'out',
    stderr: 'err',
    trim: true,
  });
}
