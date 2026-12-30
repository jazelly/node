'use strict';

// Loading a file from a UNC path must not fail when there is no package.json
// between the file and the root of the share.
// Refs: https://github.com/nodejs/node/issues/67259

const common = require('../common');

if (!common.isWindows) {
  common.skip('UNC paths are specific to Windows');
}

const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { spawnSyncAndAssert } = require('../common/child_process');
const tmpdir = require('../common/tmpdir');

tmpdir.refresh();

fs.writeFileSync(tmpdir.resolve('file.js'), 'console.log("loaded");');

// Reach the temporary directory through the administrative share of its drive.
const { root } = path.parse(tmpdir.path);
const uncDir = path.join(`\\\\127.0.0.1\\${root[0]}$`,
                         path.relative(root, tmpdir.path));
const uncFile = path.join(uncDir, 'file.js');

try {
  fs.accessSync(uncFile);
} catch {
  common.skip('administrative shares are not accessible');
}

for (const args of [
  [uncFile],
  ['-e', `require(${JSON.stringify(uncFile)})`],
  ['-e', `import(${JSON.stringify(pathToFileURL(uncFile).href)})`],
]) {
  spawnSyncAndAssert(process.execPath, args, {
    encoding: 'utf8',
  }, {
    stdout: 'loaded',
    trim: true,
  });
}
