'use strict';
const common = require('../common');
common.skipIfInspectorDisabled();

const assert = require('assert');
const { Session } = require('inspector');
const { hijackStdout, restoreStdout } = require('../common/hijackstdio');

const session = new Session();
const events = [];
let output = '';
hijackStdout((chunk) => output += chunk);
session.connect();
session.post('Runtime.enable');
session.on('Runtime.consoleAPICalled', ({ params }) => events.push(params.type));

console.group('group %d', 1);
console.log('message');
console.groupEnd();
console.groupCollapsed('nested');
console.groupEnd();

session.disconnect();
restoreStdout();
assert.deepStrictEqual(events, ['startGroup', 'log', 'endGroup', 'startGroupCollapsed', 'endGroup']);
assert.strictEqual(output, 'group 1\n  message\nnested\n');

const original = console.log;
console.log = common.mustCall((label) => assert.strictEqual(label, 'custom'));
console.group('custom');
console.groupEnd();
console.log = original;
