// Consolidated unit suite (1 source file): tests/unit/platform/platform-cloud-saves.test.js
import { createLocalSaveService, LOCAL_SAVE_USER } from '../../../server/local-save-service.js';
import { SAVE_API_LIMITS } from '../../../server/save-api.js';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { createServer, request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const SAVE = 'roomofprey.save.quick:0';

// OS-selected ephemeral ports can include Fetch's forbidden ports on Windows.
async function listenAllowed(server) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    try {
      await new Promise((resolve, reject) => {
        const onError = (error) => { server.off('listening', onListening); reject(error); };
        const onListening = () => { server.off('error', onError); resolve(); };
        server.once('error', onError); server.once('listening', onListening);
        server.listen(randomInt(20000, 60001), '127.0.0.1');
      });
      return server.address().port;
    } catch (error) { if (error.code !== 'EADDRINUSE' || attempt === 9) throw error; }
  }
}

async function startDevServer(databasePath) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const reservation = createServer();
    const port = await listenAllowed(reservation);
    await new Promise((resolve) => reservation.close(resolve));
    const child = spawn(process.execPath, ['scripts/dev-server.mjs'], {
      cwd: ROOT, env: { ...process.env, PORT: String(port), ROP_LOCAL_AUTH: '0', ROP_LOCAL_SAVE_DB: databasePath },
      stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
    });
    try {
      const origin = await new Promise((resolve, reject) => {
        let output = '';
        const timeout = setTimeout(() => reject(new Error(`Dev server did not start: ${output}`)), 10000);
        const collect = (data) => {
          output += data;
          const match = output.match(/Room of Prey: (http:\/\/127\.0\.0\.1:\d+)/);
          if (match) { clearTimeout(timeout); resolve(match[1]); }
        };
        child.stdout.on('data', collect); child.stderr.on('data', collect);
        child.once('error', (error) => { clearTimeout(timeout); reject(error); });
        child.once('exit', (code) => {
          clearTimeout(timeout);
          const error = new Error(`Dev server exited ${code}: ${output}`);
          if (output.includes('EADDRINUSE')) error.code = 'EADDRINUSE';
          reject(error);
        });
      });
      return { child, origin };
    } catch (error) {
      if (child.exitCode === null && child.signalCode === null) { child.kill(); await once(child, 'exit'); }
      if (error.code !== 'EADDRINUSE' || attempt === 9) throw error;
    }
  }
}

async function serve(options = {}) {
  const service = await createLocalSaveService({ databasePath: ':memory:', enableMockAuth: false, ...options });
  const server = createServer(async (req, res) => {
    if (!await service.handleRequest(req, res)) { res.writeHead(404); res.end('Not found'); }
  });
  await listenAllowed(server);
  const origin = `http://127.0.0.1:${server.address().port}`;
  return {
    origin,
    fetch(path, options) { return fetch(`${origin}${path}`, { redirect: 'manual', ...options }); },
    async close() {
      const closing = new Promise((resolve) => server.close(resolve));
      server.closeAllConnections();
      await closing;
      service.close();
    },
  };
}

async function signin(server, returnTo = '/?game=1') {
  const response = await server.fetch(`/signin-with-chatgpt?return_to=${encodeURIComponent(returnTo)}`);
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), returnTo);
  const cookie = response.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly; SameSite=Lax; Path=\//);
  return cookie.split(';')[0];
}

function write(server, cookie, changes, baseRevision = 0, extraHeaders = {}) {
  return server.fetch('/api/saves', {
    method: 'PUT',
    headers: { Cookie: cookie, Origin: server.origin, 'Content-Type': 'application/json', 'X-Save-User-Id': LOCAL_SAVE_USER.id, ...extraHeaders },
    body: JSON.stringify({ baseRevision, changes }),
  });
}

test('default API remains anonymous and forged dispatch headers cannot authenticate', async () => {
  const server = await serve();
  try {
    const headers = { 'oai-authenticated-user-id': 'victim', 'oai-authenticated-user-email': 'victim@example.com' };
    const session = await server.fetch('/api/session', { headers });
    assert.equal(session.status, 200);
    assert.equal(session.headers.get('cache-control'), 'no-store');
    const data = await session.json();
    assert.equal(data.user, null);
    assert.equal(data.loginUrl, null);
    assert.equal(data.logoutUrl, null);
    assert.equal((await server.fetch('/api/saves', { headers })).status, 401);
    for (const path of ['/signin-with-chatgpt', '/signout-with-chatgpt', '/callback']) assert.equal((await server.fetch(path)).status, 501);
  } finally { await server.close(); }
});

test('opt-in mock login uses only opaque server cookies and logout invalidates them', async () => {
  const server = await serve({ enableMockAuth: true });
  try {
    const invalid = `rop_local_save_session=${'f'.repeat(64)}`;
    assert.equal((await (await server.fetch('/api/session', { headers: { Cookie: invalid } })).json()).user, null);
    const cookie = await signin(server);
    const data = await (await server.fetch('/api/session?returnTo=%2F%3Fgame%3D1', {
      headers: { Cookie: cookie, 'oai-authenticated-user-id': 'victim', 'oai-authenticated-user-email': 'victim@example.com' },
    })).json();
    assert.deepEqual(data.user, LOCAL_SAVE_USER);
    assert.equal(data.loginUrl, '/signin-with-chatgpt?return_to=%2F%3Fgame%3D1');
    assert.equal((await server.fetch('/api/saves', { headers: { Cookie: `${cookie}; ${cookie}` } })).status, 401);
    const logout = await server.fetch('/signout-with-chatgpt?return_to=%2F%3Fgame%3D1', { headers: { Cookie: cookie } });
    assert.equal(logout.status, 302);
    assert.match(logout.headers.get('set-cookie'), /Max-Age=0/);
    assert.equal((await server.fetch('/api/saves', { headers: { Cookie: cookie } })).status, 401);
  } finally { await server.close(); }
});

test('real HTTP saves survive database reopen and migration is applied exactly once', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'rop-local-save-'));
  const databasePath = join(directory, 'persistent', 'saves.sqlite');
  let server = await serve({ databasePath, enableMockAuth: true });
  try {
    const oldCookie = await signin(server);
    assert.equal((await write(server, oldCookie, { [SAVE]: '{"checkpoint":"room1"}' })).status, 200);
    assert.equal((await write(server, oldCookie, { [SAVE]: 'stale' })).status, 409);
    assert.equal((await stat(databasePath)).isFile(), true);
    await server.close();
    server = await serve({ databasePath, enableMockAuth: true });
    assert.equal((await server.fetch('/api/saves', { headers: { Cookie: oldCookie } })).status, 401);
    const cookie = await signin(server);
    assert.deepEqual(await (await server.fetch('/api/saves', { headers: { Cookie: cookie } })).json(), {
      revision: 1, entries: { [SAVE]: '{"checkpoint":"room1"}' },
    });
    assert.equal((await write(server, cookie, { [SAVE]: null }, 1)).status, 200);
    assert.deepEqual(await (await server.fetch('/api/saves', { headers: { Cookie: cookie } })).json(), { revision: 2, entries: {} });
  } finally { await server.close(); await rm(directory, { recursive: true, force: true }); }
});

test('local login rejects foreign hosts and origins and validates return destinations', async () => {
  const server = await serve({ enableMockAuth: true });
  try {
    for (const path of ['/signin-with-chatgpt', '/api/session']) {
      const status = await new Promise((resolve, reject) => {
        const req = httpRequest(`${server.origin}${path}`, { headers: { Host: 'evil.example' } }, (res) => {
          res.resume(); res.on('end', () => resolve(res.statusCode));
        });
        req.on('error', reject); req.end();
      });
      assert.equal(status, 403);
    }
    assert.equal((await server.fetch('/signin-with-chatgpt', { headers: { Origin: 'https://evil.example' } })).status, 403);
    assert.equal((await server.fetch('/signin-with-chatgpt', { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403);
    assert.equal((await server.fetch('/signin-with-chatgpt', { method: 'POST' })).status, 405);
    assert.equal((await server.fetch('/callback')).status, 501);
    for (const value of ['https://evil.example', '//evil.example', '/\\evil.example', '/signin-with-chatgpt', '/callback', 'relative']) {
      const response = await server.fetch(`/signin-with-chatgpt?return_to=${encodeURIComponent(value)}`);
      assert.equal(response.status, 302);
      assert.equal(response.headers.get('location'), '/', value);
    }
  } finally { await server.close(); }
});

test('HTTP writes enforce account binding, origin, JSON and body limits', async () => {
  const server = await serve({ enableMockAuth: true });
  try {
    const cookie = await signin(server);
    assert.equal((await write(server, cookie, { [SAVE]: 'x' }, 0, { Origin: 'https://evil.example' })).status, 403);
    assert.equal((await write(server, cookie, { [SAVE]: 'x' }, 0, { 'X-Save-User-Id': 'victim' })).status, 401);
    assert.equal((await write(server, cookie, { [SAVE]: 'x' }, 0, { 'Content-Type': 'text/plain' })).status, 415);
    const tooLarge = await server.fetch('/api/saves', {
      method: 'PUT', headers: { Cookie: cookie, Origin: server.origin, 'Content-Type': 'application/json', 'X-Save-User-Id': LOCAL_SAVE_USER.id },
      body: ' '.repeat(SAVE_API_LIMITS.bodyBytes + 1),
    });
    assert.equal(tooLarge.status, 413);
    assert.deepEqual(await (await server.fetch('/api/saves', { headers: { Cookie: cookie } })).json(), { revision: 0, entries: {} });
  } finally { await server.close(); }
});

test('chunked requests cannot bypass body limits', async () => {
  const server = await serve({ enableMockAuth: true });
  try {
    const cookie = await signin(server);
    const status = await new Promise((resolve, reject) => {
      const req = httpRequest(`${server.origin}/api/saves`, {
        method: 'PUT', headers: { Cookie: cookie, Origin: server.origin, 'Content-Type': 'application/json', 'X-Save-User-Id': LOCAL_SAVE_USER.id },
      }, (res) => { res.resume(); res.on('end', () => resolve(res.statusCode)); });
      req.on('error', reject);
      for (let count = 0; count < 9; count += 1) req.write(Buffer.alloc(1024 * 1024, 32));
      req.end();
    });
    assert.equal(status, 413);
  } finally { await server.close(); }
});

test('dev server routes APIs before static method gate and preserves ranged assets', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'rop-dev-save-'));
  let child;
  try {
    const started = await startDevServer(join(directory, 'saves.sqlite'));
    child = started.child;
    const { origin } = started;
    assert.equal((await (await fetch(`${origin}/api/session`)).json()).user, null);
    assert.equal((await fetch(`${origin}/api/saves`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Origin: origin }, body: '{}' })).status, 401);
    assert.equal((await fetch(`${origin}/signin-with-chatgpt`, { redirect: 'manual' })).status, 501);
    assert.equal((await fetch(`${origin}/?game=1`)).status, 200);
    const css = await readFile(join(ROOT, 'public', 'styles.css'));
    const ranged = await fetch(`${origin}/styles.css`, { headers: { Range: 'bytes=2-12' } });
    assert.equal(ranged.status, 206);
    assert.equal(ranged.headers.get('content-range'), `bytes 2-12/${css.length}`);
    assert.deepEqual(Buffer.from(await ranged.arrayBuffer()), css.subarray(2, 13));
  } finally {
    if (child && child.exitCode === null && child.signalCode === null) { child.kill(); await once(child, 'exit'); }
    await rm(directory, { recursive: true, force: true });
  }
});
