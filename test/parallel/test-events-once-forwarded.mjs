// Flags: --expose-internals
import '../common/index.mjs';
import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import abortController from 'internal/abort_controller';

for (const event of ['value', 'error']) {
  for (const sync of [false, true]) {
    const source = new EventEmitter();
    const forwarder = new EventEmitter();
    const { signal } = new AbortController();
    const value = event === 'value' ? 42 : new Error('failed');

    forwarder.on('newListener', (name, listener) => {
      if (name === 'removeListener') return;
      source.on(name, listener);
      if (sync && name === event) source.emit(event, value);
    });
    forwarder.on('removeListener', (name, listener) => {
      source.removeListener(name, listener);
    });

    const promise = once(forwarder, 'value', { signal });
    if (!sync) source.emit(event, value);

    if (event === 'value') {
      assert.deepStrictEqual(await promise, [value]);
    } else {
      await assert.rejects(promise, (err) => err === value);
    }
    assert.strictEqual(abortController.getAbortAlgorithmCount(signal), 0);
    for (const emitter of [source, forwarder]) {
      assert.strictEqual(emitter.listenerCount('value'), 0);
      assert.strictEqual(emitter.listenerCount('error'), 0);
    }
  }
}
