import '../common/index.mjs';
import * as fixtures from '../common/fixtures.mjs';
import assert from 'node:assert';
import { createRequire } from 'node:module';

const url = fixtures.fileURL('es-module-loaders', 'syntax-error.mjs');

function checkLocation(err) {
  assert(err instanceof SyntaxError);
  assert.match(err.stack, /syntax-error\.mjs:2\nawait async \(\) => 0;/);
  return true;
}

const require = createRequire(import.meta.url);
assert.throws(() => require('../fixtures/es-module-loaders/syntax-error.mjs'), checkLocation);
await assert.rejects(import(url), checkLocation);
await assert.rejects(import(`data:text/javascript,import "${url}"`), checkLocation);

const prepareStackTrace = Error.prepareStackTrace;
try {
  Error.prepareStackTrace = (_, stack) => stack;
  await assert.rejects(import('data:text/javascript,abc%20xyz'), (err) => {
    assert(err instanceof SyntaxError);
    assert(Array.isArray(err.stack));
    return true;
  });
} finally {
  Error.prepareStackTrace = prepareStackTrace;
}
