// Flags: --expose-internals
'use strict';

const common = require('../common');
const tmpdir = require('../common/tmpdir');
const assert = require('node:assert');
const { mkdirSync, writeFileSync } = require('node:fs');
const { setTimeout } = require('node:timers/promises');
const { FilesWatcher } = require('internal/watch_mode/files_watcher');

if (!common.isMacOS && !common.isWindows && !common.isLinux) {
  common.skip('Requires directory watching');
}

tmpdir.refresh();

async function test() {
  const dir = tmpdir.resolve('src');
  const file = tmpdir.resolve('.env');
  mkdirSync(dir);
  const watcher = new FilesWatcher({ mode: 'all', debounce: 50 });
  try {
    watcher.watchPath(dir);
    watcher.filterFile(file, undefined, { allowMissing: true });

    // Wait for the parent watch to start before changing the sibling.
    const sibling = tmpdir.resolve('unrelated');
    await new Promise((resolve) => {
      const interval = setInterval(() => writeFileSync(file, 'FOO=bar'), 200);
      watcher.on('changed', common.mustCallAtLeast(({ trigger }) => {
        assert.notStrictEqual(trigger, sibling);
        if (trigger === file) {
          clearInterval(interval);
          resolve();
        }
      }));
    });

    writeFileSync(sibling, 'ignored');
    await setTimeout(500);
  } finally {
    watcher.clear();
  }
}

test().then(common.mustCall());
