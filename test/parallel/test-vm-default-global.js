'use strict';
require('../common');
const assert = require('assert');
const vm = require('vm');

const context = vm.createContext();
assert.strictEqual(vm.runInContext('globalThis', context), context);
assert.strictEqual(context.Array, vm.runInContext('Array', context));
assert.strictEqual(vm.runInContext('Object.freeze(globalThis)', context), context);

const code = 'Object.freeze(globalThis)';
assert(Object.isFrozen(vm.runInNewContext(code)));
assert(Object.isFrozen(new vm.Script(code).runInNewContext(undefined)));

const sandbox = {};
assert.strictEqual(vm.createContext(sandbox), sandbox);
assert.notStrictEqual(vm.runInContext('globalThis', sandbox), sandbox);
