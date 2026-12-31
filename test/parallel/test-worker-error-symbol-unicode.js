'use strict';
const common = require('../common');
const assert = require('assert');
const { Worker } = require('worker_threads');

const worker = new Worker('throw Symbol.for("é中文😀");', { eval: true });
worker.on('error', common.mustCall((err) => {
  assert.strictEqual(err, Symbol.for('é中文😀'));
}));
