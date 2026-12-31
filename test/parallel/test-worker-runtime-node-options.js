'use strict';
const common = require('../common');
const assert = require('assert');
const fs = require('fs');
const { Worker } = require('worker_threads');
const { spawnSyncAndAssert } = require('../common/child_process');
const tmpdir = require('../common/tmpdir');

if (process.config.variables.node_without_node_options) {
  common.skip('missing NODE_OPTIONS support');
}

if (process.argv[2] === 'child') {
  function checkOptions(noDeprecation) {
    const worker = new Worker(`
      const assert = require('assert');
      assert.strictEqual(process.traceDeprecation, true);
      assert.strictEqual(!!process.noDeprecation, ${noDeprecation});
      assert(!process.traceProcessWarnings);
    `, { eval: true });
    worker.on('exit', common.mustCall((code) => assert.strictEqual(code, 0)));
  }

  checkOptions(false);
  process.env.NODE_OPTIONS = '--no-deprecation --trace-warnings';
  checkOptions(true);
  delete process.env.NODE_OPTIONS;
  checkOptions(false);
  process.env.NODE_OPTIONS = '--nonexistent-options';
  assert.throws(() => new Worker('', { eval: true }), {
    code: 'ERR_WORKER_INVALID_EXEC_ARGV',
  });
} else {
  tmpdir.refresh();
  const config = tmpdir.resolve('node.config.json');
  fs.writeFileSync(config, JSON.stringify({
    nodeOptions: { 'trace-deprecation': true },
  }));
  const env = { ...process.env };
  delete env.NODE_OPTIONS;
  spawnSyncAndAssert(process.execPath, [
    `--config-file=${config}`, '--title', 'worker-parent',
    '--no-trace-warnings', __filename, 'child',
  ], { env }, {});
}
