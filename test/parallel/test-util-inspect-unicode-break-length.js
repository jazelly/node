'use strict';
require('../common');
const assert = require('assert');
const { inspect } = require('util');

for (const colors of [false, true]) {
  const options = { colors, compact: true, breakLength: 25 };
  const format = (text) => inspect({ a: text, b: text }, options);

  assert.doesNotMatch(format('aaaaa'), /\n/);
  assert.doesNotMatch(format('a\u0301'.repeat(5)), /\n/);
  assert.match(format('木'.repeat(5)), /\n/);
  options.breakLength = Infinity;
  assert.doesNotMatch(format('木'.repeat(5)), /\n/);
}
