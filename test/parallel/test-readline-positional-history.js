'use strict';
const common = require('../common');
const assert = require('assert');
const { Readable } = require('stream');

for (const { createInterface } of [require('readline'), require('readline/promises')]) {
  const input = Readable.from([]);
  input.history = ['not a readline option'];
  input.onHistoryFileLoaded = common.mustNotCall();

  const rl = createInterface(input);
  assert.deepStrictEqual(rl.history, []);
  rl.close();

  const history = ['first', 'second'];
  const configured = createInterface({ input: Readable.from([]), history, historySize: 2 });
  assert.strictEqual(configured.history, history);
  assert.strictEqual(configured.historySize, 2);
  configured.close();
}
