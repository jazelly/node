'use strict';

const common = require('../common');
const assert = require('node:assert');
const { Writable } = require('node:stream');

for (const afterClose of [false, true]) {
  const stream = new Writable();

  function end() {
    let sync = true;
    stream.end(common.mustCall((err) => {
      assert.strictEqual(sync, false);
      assert.strictEqual(err.code, 'ERR_STREAM_DESTROYED');
    }));
    sync = false;
  }

  if (afterClose) stream.once('close', common.mustCall(end));
  stream.destroy();
  if (!afterClose) end();
}
