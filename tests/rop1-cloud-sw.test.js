import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
const workerUrl = 'https://game.example/room/sw.js';
const dataCache = 'rop-ph3-data-test';
const shellCache = 'rop-ph3-shell-test';

function harness({ precache = [], fetchResponse = () => new Response('asset'), beforeDelete = async () => {} } = {}) {
  const handlers = new Map();
  const stores = new Map();
  const calls = [];
  const timers = [];
  const keyOf = (value) => new URL(typeof value === 'string' ? value : value.url, workerUrl).href;
  const caches = {
    async keys() { calls.push(['cache-keys']); return [...stores.keys()]; },
    async open(name) {
      calls.push(['open', name]);
      if (!stores.has(name)) stores.set(name, new Map());
      const entries = stores.get(name);
      return {
        async keys() { return [...entries.keys()].map((url) => new Request(url)); },
        async put(request, response) {
          calls.push(['put', name, keyOf(request)]);
          entries.set(keyOf(request), response.clone());
        },
        async delete(request) {
          calls.push(['delete-entry', name, keyOf(request)]);
          await beforeDelete(name, keyOf(request));
          return entries.delete(keyOf(request));
        },
      };
    },
    async match(request) {
      calls.push(['match', keyOf(request)]);
      for (const entries of stores.values()) {
        const response = entries.get(keyOf(request));
        if (response) return response.clone();
      }
      return undefined;
    },
    async delete(name) { calls.push(['delete-cache', name]); return stores.delete(name); },
  };
  const context = vm.createContext({
    URL, Request, Response, Set, Date, Promise,
    self: {
      location: new URL(workerUrl),
      addEventListener(name, handler) { handlers.set(name, handler); },
      async skipWaiting() { calls.push(['skipWaiting']); },
      clients: { async claim() { calls.push(['claim']); } },
    },
    caches,
    async fetch(request, options) {
      const url = keyOf(request);
      calls.push(['fetch', url, options]);
      return fetchResponse(url, request);
    },
    setTimeout(callback) { timers.push(callback); return timers.length; },
    setInterval(callback) { timers.push(callback); return timers.length; },
    clearTimeout() {}, clearInterval() {},
  });
  vm.runInContext(source.replaceAll('__ROP_BUILD_ID__', 'test')
    .replace('__ROP_PRECACHE__', JSON.stringify(precache)), context);

  return {
    calls, context, stores, timers,
    async seed(name, path, response = new Response('cached')) {
      await (await caches.open(name)).put(new URL(path, workerUrl).href, response);
      calls.length = 0;
    },
    async fetch(path, { method = 'GET', mode = 'cors', headers = {} } = {}) {
      const request = { url: new URL(path, workerUrl).href, method, mode, headers: new Headers(headers) };
      let intercepted = false;
      let response;
      handlers.get('fetch')({ request, respondWith(value) { intercepted = true; response = Promise.resolve(value); } });
      return { intercepted, response: response ? await response : null };
    },
    async activate() {
      let work;
      handlers.get('activate')({ waitUntil(value) { work = value; } });
      await work;
    },
    message(data, port) { handlers.get('message')({ data, ports: port ? [port] : [] }); },
    evaluate(code) { return vm.runInContext(code, context); },
  };
}

const privatePaths = [
  '/api', '/api/session', '/api/saves?game=1', '/api/saves/slot',
  '/signin-with-chatgpt?return_to=%2F%3Fgame%3D1', '/signout-with-chatgpt', '/callback?code=secret',
  '/room/api', '/room/api/session', '/room/api/saves?game=1',
  '/room/signin-with-chatgpt', '/room/signout-with-chatgpt', '/room/callback?code=secret',
];

test('API and authentication requests bypass interception, cache access, idle accounting and shell fallback', async () => {
  for (const path of privatePaths) {
    const worker = harness({ precache: ['index.html'] });
    await worker.seed(dataCache, path, new Response('stale private data'));
    for (const mode of ['cors', 'navigate']) {
      const result = await worker.fetch(path, { mode });
      assert.equal(result.intercepted, false, `${path} (${mode})`);
      assert.deepEqual(worker.calls, [], path);
      assert.equal(worker.timers.length, 0, path);
      assert.equal(worker.evaluate('lastFetchAt'), 0, path);
    }
  }
});

test('private URLs cannot enter fill queues or fillOne, including an unsafe precache list', async () => {
  const worker = harness({ precache: privatePaths });
  for (const path of privatePaths) {
    worker.context.targetUrl = new URL(path, workerUrl).href;
    worker.evaluate('wantFull(targetUrl)');
    assert.equal(await worker.evaluate('fillOne(targetUrl, DATA_CACHE)'), 0, path);
  }
  assert.equal(worker.evaluate('wantedData.size + wantedAudio.size'), 0);
  await worker.evaluate('fillPending()');
  assert.deepEqual(worker.calls, []);
});

test('activation purges legacy private entries in every owned cache before clients.claim', async () => {
  const worker = harness();
  for (const name of [dataCache, shellCache, 'rop-ph3-data-old']) {
    for (const path of privatePaths) await worker.seed(name, path);
    await worker.seed(name, '/room/assets/scene.bin');
  }
  await worker.seed('another-app', '/api/session', new Response('unrelated application'));
  await worker.activate();
  const claimIndex = worker.calls.findIndex(([name]) => name === 'claim');
  assert.ok(claimIndex > 0);
  for (const name of [dataCache, shellCache, 'rop-ph3-data-old']) {
    for (const path of privatePaths) {
      const url = new URL(path, workerUrl).href;
      const purgeIndex = worker.calls.findIndex(([op, cache, key]) => op === 'delete-entry' && cache === name && key === url);
      assert.ok(purgeIndex >= 0 && purgeIndex < claimIndex, `${name}: ${path}`);
    }
  }
  assert.equal(worker.stores.has('rop-ph3-data-old'), false);
  for (const name of [dataCache, shellCache]) {
    assert.deepEqual([...worker.stores.get(name).keys()], ['https://game.example/room/assets/scene.bin']);
  }
  assert.equal(worker.stores.get('another-app').has('https://game.example/api/session'), true);
});

test('a failed purge does not let claim race another pending private-entry purge', async () => {
  let release;
  const paused = new Promise((resolve) => { release = resolve; });
  const worker = harness({ beforeDelete: async (_name, url) => {
    if (url.endsWith('/api/session')) throw new Error('cache delete unavailable');
    await paused;
  } });
  await worker.seed(dataCache, '/api/session');
  await worker.seed(dataCache, '/api/saves');
  const activate = worker.activate();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(worker.calls.some(([name]) => name === 'claim'), false);
  release();
  await activate;
  assert.equal(worker.calls.some(([name]) => name === 'claim'), true);
  assert.equal(worker.stores.get(dataCache).has('https://game.example/api/saves'), false);
});

test('ordinary assets retain cache-first and Range reads from full cached bodies', async () => {
  const worker = harness();
  await worker.seed(dataCache, '/room/assets/scene.bin', new Response('0123456789', {
    headers: { 'Content-Type': 'application/octet-stream' },
  }));
  const result = await worker.fetch('/room/assets/scene.bin');
  assert.equal(result.intercepted, true);
  assert.equal(await result.response.text(), '0123456789');
  const range = await worker.fetch('/room/assets/scene.bin', { headers: { Range: 'bytes=2-5' } });
  assert.equal(range.response.status, 206);
  assert.equal(await range.response.text(), '2345');
  assert.equal(worker.calls.filter(([name]) => name === 'fetch').length, 0);
});

test('ordinary public assets and idle precache responses remain cacheable', async () => {
  const worker = harness({ precache: ['style.css'] });
  const first = await worker.fetch('/room/assets/new.bin');
  assert.equal(first.intercepted, true);
  assert.equal(await first.response.text(), 'asset');
  await Promise.resolve();
  assert.equal(worker.stores.get(dataCache).has('https://game.example/room/assets/new.bin'), true);
  await worker.evaluate('fillPending()');
  assert.equal(worker.stores.get(shellCache).has('https://game.example/room/style.css'), true);
});

test('no-store and private response directives prevent cache writes and cached fallback reads', async () => {
  for (const cacheControl of ['no-store', 'public, no-store', 'private', 'private="Authorization", max-age=0']) {
    const worker = harness({ fetchResponse: () => new Response('fresh', { headers: { 'Cache-Control': cacheControl } }) });
    await worker.seed(dataCache, '/room/assets/private.json', new Response('stale', { headers: { 'Cache-Control': cacheControl } }));
    const result = await worker.fetch('/room/assets/private.json');
    assert.equal(await result.response.text(), 'fresh', cacheControl);
    assert.equal(worker.calls.some(([name]) => name === 'put'), false, cacheControl);
    worker.context.targetUrl = 'https://game.example/room/assets/private.json';
    assert.equal(await worker.evaluate('fillOne(targetUrl, DATA_CACHE)'), 0, cacheControl);
    assert.equal(worker.calls.some(([name]) => name === 'put'), false, cacheControl);
  }
});

test('offline failure never falls back to an old no-store/private response', async () => {
  for (const cacheControl of ['no-store', 'private']) {
    const worker = harness({ fetchResponse: () => { throw new Error('offline'); } });
    await worker.seed(dataCache, '/room/assets/private.json', new Response('stale', { headers: { 'Cache-Control': cacheControl } }));
    await assert.rejects(worker.fetch('/room/assets/private.json'), /offline/);
  }
});

test('account API safety handshake identifies the updated worker without scheduling fill', () => {
  const worker = harness({ precache: ['index.html'] });
  let response;
  worker.message('rop-account-api-safe', { postMessage(value) { response = value; } });
  assert.equal(response?.accountApiSafe, true);
  assert.deepEqual(worker.calls, []);
  assert.equal(worker.timers.length, 0);
  assert.doesNotThrow(() => worker.message('rop-account-api-safe'));
});
