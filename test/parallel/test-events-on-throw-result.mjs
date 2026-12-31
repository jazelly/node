import '../common/index.mjs';
import assert from 'node:assert/strict';
import { EventEmitter, on } from 'node:events';

const done = { done: true, value: undefined };
const error = new Error('stop');

for (const pending of [true, false]) {
  const iterator = on(new EventEmitter(), 'data');
  const next = pending ? iterator.next() : undefined;
  assert.deepStrictEqual(await iterator.throw(error), done);
  await assert.rejects(next ?? iterator.next(), (err) => err === error);
  assert.deepStrictEqual(await iterator.next(), done);
}
