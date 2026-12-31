'use strict';

const common = require('../common');
if (!common.isWindows) {
  common.skip('Windows volume roots only');
}

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const tmpdir = require('../common/tmpdir');
const { spawnSyncAndAssert } = require('../common/child_process');

tmpdir.refresh();
const { root } = path.parse(tmpdir.path);
let dest;
try {
  dest = fs.mkdtempSync(path.join(root, 'node-cp-'));
} catch (err) {
  if (err.code === 'EPERM' || err.code === 'EACCES') {
    common.skip('Cannot write to the volume root');
  }
  throw err;
}

try {
  fs.writeFileSync(tmpdir.resolve('file'), 'data');
  const nested = path.join(dest, 'nested');
  fs.mkdirSync(nested);
  for (const target of [dest, nested]) {
    for (const filter of ['undefined', '() => true']) {
      spawnSyncAndAssert(process.execPath, [
        '-e', `
          const fs = require('fs');
          fs.cpSync(process.argv[1], process.argv[2], {
            recursive: true,
            filter: ${filter},
          });
        `, tmpdir.path, target,
      ], {}, {});
      const copy = path.join(target, 'file');
      assert.strictEqual(fs.readFileSync(copy, 'utf8'), 'data');
      fs.unlinkSync(copy);
    }
  }
} finally {
  fs.rmSync(dest, { recursive: true, force: true });
}
