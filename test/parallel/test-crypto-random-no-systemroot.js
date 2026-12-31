'use strict';
const common = require('../common');
if (!common.isWindows || !common.hasCrypto || !require('worker_threads').isMainThread) {
  common.skip('requires the Windows main thread with crypto');
}

const { spawnSyncAndAssert } = require('../common/child_process');

// When SYSTEMROOT is missing, libuv copies it from the parent process.
// Remove it from this test process before starting the child.
const systemRoot = process.env.SystemRoot;
try {
  delete process.env.SystemRoot;
  spawnSyncAndAssert(process.execPath, ['-e', `
    const assert = require('assert');
    assert.strictEqual(process.env.SystemRoot, undefined);
    assert.strictEqual(require('crypto').randomBytes(16).length, 16);
  `], {}, {});
} finally {
  if (systemRoot !== undefined) process.env.SystemRoot = systemRoot;
}
