'use strict';

const common = require('../common');
const assert = require('assert');
const net = require('net');

const delay = 10;

for (const schedule of [process.nextTick, queueMicrotask]) {
  let passed = false;
  setTimeout(() => {
    schedule(() => timer.refresh());
  }, delay);
  const timer = setTimeout(common.mustCall(() => {
    assert(passed);
  }), delay);
  setTimeout(() => { passed = true; }, delay);
}

{
  const socket = new net.Socket();
  let passed = false;
  setTimeout(() => {
    process.nextTick(() => {
      socket.setTimeout(delay);
      // Keep the event loop alive for the unref'ed socket timeout.
      setTimeout(() => socket.destroy(), delay);
    });
  }, delay);
  socket.setTimeout(delay, common.mustCall(() => {
    assert(passed);
  }));
  setTimeout(() => { passed = true; }, delay);
}

// Make all the timers due in the same pass.
common.sleepSync(delay * 2);
