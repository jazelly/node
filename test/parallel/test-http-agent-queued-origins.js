'use strict';

const common = require('../common');
const assert = require('assert');
const http = require('http');
const net = require('net');

const agent = new http.Agent({ maxSockets: 1, maxTotalSockets: 2 });
agent.createConnection = () => new net.Socket();

function request(host) {
  const req = {
    getHeader() { return host; },
    onSocket: common.mustCall((socket) => { req.socket = socket; }),
  };
  agent.addRequest(req, { host });
  return req;
}

const first = request('a.test');
const other = request('b.test');
const queued = request('a.test');
const eligible = request('c.test');

// Closing B frees a slot for C, even though A is first in the queue.
other.socket.once('close', common.mustCall(() => {
  assert.strictEqual(agent.totalSocketCount, 2);
  assert.strictEqual(queued.socket, undefined);
  assert.ok(eligible.socket);
  eligible.socket.destroy();
  first.socket.destroy();
  first.socket.once('close', common.mustCall(() => queued.socket.destroy()));
}));
other.socket.destroy();
