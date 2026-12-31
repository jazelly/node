'use strict';

const common = require('../common');
const assert = require('node:assert');
const { pipeline, promises, Writable } = require('node:stream');

const source = new Writable();
const destination = new Writable();
const expected = { code: 'ERR_INVALID_ARG_VALUE', message: /streams\[0\].*readable/ };

assert.throws(() => pipeline(source, destination, common.mustNotCall()), expected);
assert.rejects(promises.pipeline(source, destination), expected).then(common.mustCall());

assert.deepStrictEqual(source.eventNames(), []);
assert.deepStrictEqual(destination.eventNames(), []);
