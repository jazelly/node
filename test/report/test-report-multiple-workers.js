'use strict';

const common = require('../common');
const assert = require('assert');
const { once } = require('events');
const { Worker } = require('worker_threads');

// Worker subreports look up native stack symbols concurrently. On Windows
// the symbol handler must not be cleaned up while another thread uses it.
(async () => {
  const workers = Array.from({ length: 2 }, () => new Worker(`
    require('worker_threads').parentPort.once('message', () => {});
  `, { eval: true }));
  await Promise.all(workers.map((worker) => once(worker, 'online')));

  const ids = new Set(workers.map((worker) => worker.threadId));
  for (let i = 0; i < 3; i++) {
    const { workers: reports } = process.report.getReport();
    assert.deepStrictEqual(new Set(reports.map((r) => r.header.threadId)), ids);
    for (const report of reports) {
      assert(Array.isArray(report.nativeStack));
    }
  }

  await Promise.all(workers.map((worker) => worker.terminate()));
})().then(common.mustCall());
