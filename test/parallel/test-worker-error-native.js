'use strict';
const common = require('../common');
const assert = require('assert');
const { Worker } = require('worker_threads');

const worker = new Worker(`
  const cause = new SuppressedError('first', 'second');
  delete cause.stack;
  throw new AggregateError([1], 'failure', { cause });
`, { eval: true });

worker.on('error', common.mustCall((err) => {
  assert(Error.isError(err));
  assert(err instanceof AggregateError);
  assert.deepStrictEqual(err.errors, [1]);
  assert.strictEqual(err.message, 'failure');
  assert(Error.isError(err.cause));
  assert(err.cause instanceof SuppressedError);
  assert.strictEqual(err.cause.stack, undefined);
  assert.strictEqual(err.cause.error, 'first');
  assert.strictEqual(err.cause.suppressed, 'second');
}));
