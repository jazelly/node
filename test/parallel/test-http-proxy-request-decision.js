// Flags: --expose-internals
'use strict';

const common = require('../common');
const assert = require('assert');
const { checkShouldUseProxy, parseProxyConfigFromEnv } = require('internal/http');

const env = {
  HTTP_PROXY: 'http://proxy.test',
  NO_PROXY: Array.from({ length: 100 }, (_, i) => `host${i}.test:80`).join(','),
};
const config = parseProxyConfigFromEnv(env, 'http:');
const options = { host: 'host99.test', port: 80 };
config.shouldUseProxy = common.mustCall(config.shouldUseProxy, 3);

// Request rewriting and connection creation can share a decision.
assert.strictEqual(checkShouldUseProxy(config, options, true), false);
assert.strictEqual(checkShouldUseProxy(config, { ...options }), false);

// Agent overrides must still be checked.
assert.strictEqual(checkShouldUseProxy(config, { ...options, port: 81 }), true);
assert.strictEqual(checkShouldUseProxy(config, { ...options, host: 'other.test' }), true);
const other = parseProxyConfigFromEnv({ ...env, NO_PROXY: env.NO_PROXY.replace('host99', 'other') }, 'http:');
assert.strictEqual(checkShouldUseProxy(other, options), true);
