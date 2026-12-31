'use strict';

const common = require('../common');
const assert = require('assert');
const http = require('http');

const fields = ['X-Tag', 'one', 'Host', 'example.test', 'x-tag', 'two'];
let received = 0;
const server = http.createServer(common.mustCall((req, res) => {
  assert.deepStrictEqual(req.rawHeaders.slice(0, fields.length), fields);
  res.end();
  if (++received === 2) server.close();
}, 2));

server.listen(0, common.mustCall(() => {
  for (const headers of [fields.slice(), [['X-Tag', 'one'], ['Host', 'example.test'], ['x-tag', 'two']]]) {
    const req = http.request({ port: server.address().port, headers });
    headers.length = 0;
    assert.strictEqual(req.hasHeader('X-TAG'), true);
    assert.strictEqual(req.getHeader('host'), 'example.test');
    assert.deepStrictEqual(req.getHeader('x-tag'), ['one', 'two']);
    assert.deepStrictEqual(req.getHeaderNames(), ['x-tag', 'host']);
    assert.deepStrictEqual(req.getRawHeaderNames(), ['X-Tag', 'Host']);
    assert.deepStrictEqual(req.getHeaders(), {
      '__proto__': null, 'x-tag': ['one', 'two'], 'host': 'example.test',
    });
    req.end();
  }
}));
