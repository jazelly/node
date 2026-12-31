'use strict';

require('../common');
const assert = require('node:assert');
const fs = require('node:fs');
const { test } = require('node:test');
const tmpdir = require('../common/tmpdir');

tmpdir.refresh();

for (const write of [fs.writeFileSync, fs.appendFileSync]) {
  for (const encoding of ['utf8', 'utf-8']) {
    test(`${write.name} flushes ${encoding} strings`, (t) => {
      const spy = t.mock.method(fs, 'fsyncSync');
      const path = tmpdir.resolve('file');
      const options = { encoding, flush: true };
      write(path, 'hello', options);
      assert.strictEqual(spy.mock.callCount(), 1);

      const fd = fs.openSync(path, 'a');
      try {
        write(fd, 'world', options);
        assert.strictEqual(spy.mock.callCount(), 2);
        assert.deepStrictEqual(spy.mock.calls[1].arguments, [fd]);
      } finally {
        fs.closeSync(fd);
      }
    });
  }
}
