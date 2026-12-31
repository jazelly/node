'use strict';

const common = require('../common');
const fixtures = require('../common/fixtures');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

if (common.isWindows) common.skip('Signals are not supported on Windows');

const file = fixtures.path('test-runner', 'never_ending_async.js');

async function test(isolation, signal, code) {
  const child = spawn(process.execPath, [
    '--test', '--test-reporter=tap', `--test-isolation=${isolation}`, file,
  ]);
  child.stdout.once('data', common.mustCall(() => child.kill(signal)));
  const [status, exitSignal] = await once(child, 'exit');
  assert.strictEqual(exitSignal, null);
  assert.strictEqual(status, code);
}

test('none', 'SIGINT', 130).then(common.mustCall());
test('none', 'SIGTERM', 143).then(common.mustCall());
test('process', 'SIGTERM', 143).then(common.mustCall());
