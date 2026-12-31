import '../common/index.mjs';
import assert from 'node:assert/strict';
import { EventEmitter, on } from 'node:events';
import { Readable } from 'node:stream';
import { setImmediate } from 'node:timers/promises';

const done = { value: undefined, done: true };
const stream = Readable.from(['a', 'b', 'c']);
const iterator = on(stream, 'data', { highWaterMark: 1 });
await setImmediate();
assert(stream.isPaused());
assert.deepStrictEqual(await iterator.return(), done);
assert.deepStrictEqual(await iterator.next(), done);

// Canceling the iterator must not consume unread data from the stream.
await setImmediate();
assert.strictEqual(stream.read(), 'c');

// A close event still allows the consumer to drain queued events.
const emitter = new EventEmitter();
const draining = on(emitter, 'data', { close: ['close'] });
emitter.emit('data', 4);
emitter.emit('close');
assert.deepStrictEqual(await draining.next(), { value: [4], done: false });
assert.deepStrictEqual(await draining.next(), done);

// Cancellation can happen while an event is being dispatched.
emitter.once('data', () => canceled.return());
const canceled = on(emitter, 'data');
emitter.emit('data', 5);
assert.deepStrictEqual(await canceled.next(), done);
