'use strict';
require('../common');
const assert = require('assert');
const qs = require('querystring');

for (const value of ['\uD800\uD800', '\uDC00\uDC00', '\uDC00\uD800', 'a\uD800b', '\uDC00&b=1']) {
  const error = { name: 'URIError', code: 'ERR_INVALID_URI' };
  assert.throws(() => qs.escape(value), error);
  assert.throws(() => qs.stringify({ a: value }), error);
}

for (const value of ['\uD800\uDC00', '\uDBFF\uDFFF']) {
  assert.strictEqual(qs.escape(value), encodeURIComponent(value));
}
