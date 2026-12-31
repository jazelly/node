'use strict';
require('../common');
const assert = require('assert');
const Module = require('module');
const fixtures = require('../common/fixtures');

function load() {
  const filename = fixtures.path('empty.cjs');
  const mod = new Module(filename);
  mod.load(filename);
  assert(Object.keys(mod).includes('paths'));
  assert.strictEqual(typeof Object.getOwnPropertyDescriptor(mod, 'paths').get, 'function');
  return mod;
}

{
  const mod = load();
  const expected = Module._nodeModulePaths(mod.path);
  mod.path = __dirname;
  const paths = mod.paths;
  assert.deepStrictEqual(paths, expected);
  assert.strictEqual(Object.getOwnPropertyDescriptor(mod, 'paths').value, paths);
  paths.push('custom');
  assert.strictEqual(mod.paths.at(-1), 'custom');
}

{
  const mod = load();
  const paths = ['custom'];
  mod.paths = paths;
  assert.strictEqual(mod.paths, paths);
  assert.strictEqual(Object.getOwnPropertyDescriptor(mod, 'paths').value, paths);
}

for (const lock of [Object.seal, Object.freeze]) {
  const mod = lock(load());
  const paths = mod.paths;
  assert.deepStrictEqual(paths, Module._nodeModulePaths(mod.path));
  paths.push('custom');
  assert.strictEqual(paths, mod.paths);
  if (lock === Object.seal) {
    mod.paths = ['override'];
    assert.deepStrictEqual(mod.paths, ['override']);
  }
}
