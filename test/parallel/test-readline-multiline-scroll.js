'use strict';
require('../common');
const assert = require('assert');
const { createInterface } = require('readline');
const { PassThrough } = require('stream');
const { stripVTControlCharacters } = require('util');

process.env.TERM = 'xterm';
const output = new PassThrough();
output.rows = 3;
output.columns = 30;
const rl = createInterface({
  input: new PassThrough(),
  output,
  terminal: true,
  history: ['four\rthree\rtwo\rone'],
});

let display = '';
output.on('data', (chunk) => display += chunk);

function move(name) {
  display = '';
  rl.write(null, { name });
  return stripVTControlCharacters(display);
}

move('up'); // Recall the four-line history entry.
move('up');
move('up');
assert.strictEqual(move('up'), '> one\n| two\n| three');
assert.strictEqual(rl.getCursorPos().rows, 0);
assert.strictEqual(rl.line, 'one\ntwo\nthree\nfour');

move('down');
move('down');
assert.strictEqual(move('down'), '| two\n| three\n| four');
assert.strictEqual(rl.getCursorPos().rows, 3);
rl.close();
