// Flags: --expose-gc
'use strict';

const common = require('../common');
if (!common.hasCrypto)
  common.skip('missing crypto');
const assert = require('assert');
const { AsyncLocalStorage } = require('async_hooks');
const { once } = require('events');
const { gcUntil } = require('../common/gc');
const fixtures = require('../common/fixtures');

async function test(mod, options) {
  const storage = new AsyncLocalStorage();
  const server = mod.createServer(options, (req, res) => res.end());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');

  const agent = new mod.Agent({ keepAlive: true, timeout: 30000 });
  let firstSocket;
  try {
    for (let i = 0; i < 2; i++) {
      const free = once(agent, 'free');
      let ref;
      storage.run({ i }, common.mustCall(() => {
        ref = new WeakRef(storage.getStore());
        mod.get({
          agent,
          host: '127.0.0.1',
          port: server.address().port,
          rejectUnauthorized: false,
        }, common.mustCall((res) => {
          assert.strictEqual(storage.getStore().i, i);
          res.resume();
        }));
      }));

      const [socket] = await free;
      firstSocket ??= socket;
      assert.strictEqual(socket, firstSocket);
      await gcUntil('idle socket releases the request store', () => !ref.deref());
      assert.ok(!socket.destroyed);
    }
  } finally {
    agent.destroy();
    server.close();
  }
}

test(require('http'), {});
test(require('https'), {
  key: fixtures.readKey('agent1-key.pem'),
  cert: fixtures.readKey('agent1-cert.pem'),
});
