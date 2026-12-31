// Flags: --expose-internals
'use strict';
require('../common');
const assert = require('assert');
const { parseProxyConfigFromEnv } = require('internal/http');

const config = parseProxyConfigFromEnv({
  HTTP_PROXY: 'http://localhost:1234',
  NO_PROXY: 'one.test, two.test., .three.test., *.four.test., five.test.:8080',
}, 'http:');

assert.strictEqual(config.shouldUseProxy('one.test.', 80), false);
assert.strictEqual(config.shouldUseProxy('two.test', 80), false);
assert.strictEqual(config.shouldUseProxy('sub.three.test.', 80), false);
assert.strictEqual(config.shouldUseProxy('sub.four.test', 80), false);
assert.strictEqual(config.shouldUseProxy('five.test.', 8080), false);
assert.strictEqual(config.shouldUseProxy('five.test.', 80), true);
assert.strictEqual(config.shouldUseProxy('notthree.test.', 80), true);
assert.strictEqual(config.shouldUseProxy('one.test..', 80), true);
