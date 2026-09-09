/** Probe for the dev-server unsafe-port retry (no browser, no game route).
 *
 * Ownership: runner listen path. scripts/qa-headless.mjs boots its static
 * server with server.listen(0); the OS ephemeral range on the lane machines
 * starts at 1024, which contains 17 of Chromium's restricted ports, so a run
 * sometimes lands on one (seen: 3659 -> net::ERR_UNSAFE_PORT, every case of
 * the run failing in under 2 s). listenLocalhost retries until the port is
 * unrestricted. The list below is data from Chromium's
 * net/base/port_util.cc (kRestrictedPorts), pinned verbatim (81 entries).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import {
  CHROME_RESTRICTED_PORTS,
  isChromeRestrictedPort,
  listenLocalhost,
} from '../scripts/qa-headless.mjs';

const CHROMIUM_K_RESTRICTED_PORTS = [
  0, 1, 7, 9, 11, 13, 15, 17, 19, 20, 21, 22, 23, 25, 37, 42, 43, 53, 69, 77,
  79, 87, 95, 101, 102, 103, 104, 109, 110, 111, 113, 115, 117, 119, 123, 135,
  137, 139, 143, 161, 179, 389, 427, 465, 512, 513, 514, 515, 526, 530, 531,
  532, 540, 548, 554, 556, 563, 587, 601, 636, 989, 990, 993, 995, 1719, 1720,
  1723, 2049, 3659, 4045, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669,
  6697, 10080,
];

test('restricted-port data matches Chromium kRestrictedPorts verbatim', () => {
  assert.deepEqual([...CHROME_RESTRICTED_PORTS], CHROMIUM_K_RESTRICTED_PORTS);
  assert.equal(CHROME_RESTRICTED_PORTS.length, 81);
});

test('predicate: the seen port, edges, and ordinary ports', () => {
  for (const p of [0, 1, 3659, 5060, 6000, 6667, 6697, 10080]) {
    assert.equal(isChromeRestrictedPort(p), true, `${p} is restricted`);
  }
  for (const p of [80, 443, 1024, 3000, 8080, 34140, 49152, 65535]) {
    assert.equal(isChromeRestrictedPort(p), false, `${p} is allowed`);
  }
  assert.equal(isChromeRestrictedPort('3659'), true, 'string ports coerce');
});

/** Minimal listen/address/close/on server with a scripted port per attempt. */
function scriptedServer(ports) {
  let i = -1;
  return {
    listens: 0,
    closes: 0,
    on() {},
    listen(port, host, cb) {
      i += 1;
      this.listens += 1;
      queueMicrotask(cb);
    },
    address() {
      return { port: ports[Math.min(i, ports.length - 1)] };
    },
    close(cb) {
      this.closes += 1;
      queueMicrotask(cb);
    },
  };
}

test('listenLocalhost retries a restricted port and keeps the next one', async () => {
  const server = scriptedServer([3659, 54321]);
  const url = await listenLocalhost(server);
  assert.equal(url, 'http://127.0.0.1:54321');
  assert.equal(server.listens, 2);
  assert.equal(server.closes, 1);
});

test('listenLocalhost keeps the first port when it is unrestricted', async () => {
  const server = scriptedServer([34140]);
  const url = await listenLocalhost(server);
  assert.equal(url, 'http://127.0.0.1:34140');
  assert.equal(server.listens, 1);
  assert.equal(server.closes, 0);
});

test('listenLocalhost past maxAttempts returns the last port (no new failure)', async () => {
  const server = scriptedServer([3659, 6000, 6667]);
  const url = await listenLocalhost(server, { maxAttempts: 2 });
  assert.equal(url, 'http://127.0.0.1:6000');
  assert.equal(server.listens, 2);
});

test('listenLocalhost still rejects when the address is undetermined', async () => {
  const server = {
    on() {},
    listen(port, host, cb) {
      queueMicrotask(cb);
    },
    address() {
      return null;
    },
    close(cb) {
      queueMicrotask(cb);
    },
  };
  await assert.rejects(() => listenLocalhost(server), /Could not determine local server port/);
});

test('listenLocalhost still rejects server errors', async () => {
  let handler = null;
  const server = {
    on(ev, fn) {
      if (ev === 'error') handler = fn;
    },
    listen() {
      queueMicrotask(() => handler(new Error('boom')));
    },
    address() {
      return { port: 34140 };
    },
    close(cb) {
      queueMicrotask(cb);
    },
  };
  await assert.rejects(() => listenLocalhost(server), /boom/);
});

test('listenLocalhost resolves an unrestricted port on a real server', async () => {
  const server = createServer((req, res) => res.end('ok'));
  try {
    const url = await listenLocalhost(server);
    assert.ok(url.startsWith('http://127.0.0.1:'), `loopback URL (${url})`);
    const port = Number(new URL(url).port);
    assert.equal(isChromeRestrictedPort(port), false, `port ${port} is unrestricted`);
  } finally {
    server.close();
  }
});
