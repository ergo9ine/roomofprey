import test from 'node:test';
import assert from 'node:assert/strict';
import { createAccountSession } from '../src/ui/account-session.js';

const A = { id: 'account-a', email: 'a@example.com', name: '사용자 A' };
const B = { id: 'account-b', email: 'b@example.com', name: '사용자 B' };
const payload = (user = A, extra = {}) => ({ user, loginUrl: '/signin-with-chatgpt?return_to=%2F', logoutUrl: '/signout-with-chatgpt?return_to=%2F', ...extra });
const response = (value, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => value });

function windowStub(href = 'https://game.example/?select=all#games') {
  const listeners = new Map();
  const win = {
    location: { href },
    navigator: {},
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(listener);
    },
    removeEventListener(type, listener) { listeners.get(type)?.delete(listener); },
    emit(type, event) { for (const listener of listeners.get(type) ?? []) listener(event); },
    count(type) { return listeners.get(type)?.size ?? 0; },
  };
  Object.defineProperty(win, 'localStorage', { get() { throw new Error('Session adapter must not access storage'); } });
  return win;
}

function setup(t, fetched, options = {}) {
  const win = options.window ?? windowStub();
  const calls = [];
  const adapter = createAccountSession({ window: win, document: { URL: win.location.href }, ...options, fetch: async (path, init) => {
    calls.push({ path, init });
    return typeof fetched === 'function' ? fetched(path, init) : response(fetched ?? payload());
  } });
  t.after(() => adapter.dispose());
  return { adapter, win, calls };
}

test('constructor is inert and only requests the selector session with no save or storage access', async (t) => {
  const { adapter, win, calls } = setup(t, payload());
  assert.equal(calls.length, 0);
  assert.equal(win.count('pageshow'), 0);
  assert.equal(adapter.getState().state, 'loading');
  const initialized = adapter.initialize();
  assert.equal(adapter.initialize(), initialized);
  const state = await initialized;
  assert.equal(state.state, 'ready');
  assert.deepEqual(state.user, A);
  assert.equal(state.pendingCount, 0);
  assert.equal(state.cacheAvailable, null);
  assert.equal(calls.length, 1);
  const url = new URL(calls[0].path, win.location.href);
  assert.equal(url.pathname, '/api/session');
  assert.equal(url.searchParams.get('return_to'), '/?select=all#games');
  assert.equal(calls[0].init.method, 'GET');
  assert.equal(calls[0].init.credentials, 'same-origin');
  assert.equal(calls[0].init.cache, 'no-store');
  assert.equal(Object.hasOwn(calls[0].init, 'body'), false);
  assert.equal(win.count('pageshow'), 1);
});

test('anonymous and disabled authentication responses keep links absent', async (t) => {
  const { adapter } = setup(t, payload(null, { loginUrl: null, logoutUrl: null }));
  const state = await adapter.initialize();
  assert.equal(state.state, 'guest');
  assert.equal(state.user, null);
  assert.equal(state.loginUrl, null);
  assert.equal(state.logoutUrl, null);
});

test('auth URLs accept only the current document origin and exact platform routes', async (t) => {
  const { adapter } = setup(t, payload(A, {
    loginUrl: 'https://game.example/signin-with-chatgpt?return_to=%2F%3Fselect%3Dall',
    logoutUrl: 'https://evil.example/signout-with-chatgpt',
  }), { document: { URL: 'https://game.example/', baseURI: 'https://evil.example/' } });
  const state = await adapter.initialize();
  assert.equal(state.loginUrl, '/signin-with-chatgpt?return_to=%2F%3Fselect%3Dall');
  assert.equal(state.logoutUrl, null);
  for (const value of ['javascript:alert(1)', '/other', '//evil.example/signin-with-chatgpt', '/\\evil.example/signin-with-chatgpt', 'https://name@game.example/signin-with-chatgpt']) {
    const other = setup(t, payload(null, { loginUrl: value })).adapter;
    assert.equal((await other.initialize()).loginUrl, null, value);
  }
});

test('retry and logout flush recheck identity and never request or mutate saves', async (t) => {
  let identity = A;
  const { adapter, calls } = setup(t, () => response(payload(identity)));
  await adapter.initialize();
  identity = B;
  assert.deepEqual((await adapter.flush()).user, B);
  identity = null;
  assert.equal((await adapter.retry()).state, 'guest');
  assert.equal(adapter.getState().user, null);
  assert.equal(calls.length, 3);
  assert.ok(calls.every(({ path, init }) => new URL(path, 'https://game.example').pathname === '/api/session' && init.method === 'GET' && !init.body));
});

test('malformed identity and JSON clear previously verified identity and links', async (t) => {
  for (const invalid of [{}, { user: [] }, { user: { id: 'a' } }, { user: { ...A, id: '' } }, { user: { ...A, name: [] } }]) {
    let broken = false;
    const { adapter } = setup(t, () => response(broken ? invalid : payload()));
    await adapter.initialize(); broken = true;
    const state = await adapter.retry();
    assert.equal(state.state, 'error');
    assert.equal(state.errorCode, 'invalid_session_response');
    assert.equal(state.user, null);
    assert.equal(state.loginUrl, null);
    assert.equal(state.logoutUrl, null);
  }
  const { adapter } = setup(t, () => ({ ok: true, json: async () => { throw new SyntaxError('bad JSON'); } }));
  assert.equal((await adapter.initialize()).state, 'error');
});

test('network errors, timeouts and expired sessions report distinct states and allow retry', async (t) => {
  let offline = true;
  const { adapter } = setup(t, () => { if (offline) throw new Error('network offline'); return response(payload()); });
  assert.equal((await adapter.initialize()).state, 'offline');
  offline = false;
  assert.equal((await adapter.retry()).state, 'ready');
  const expired = setup(t, () => response({}, 401)).adapter;
  assert.equal((await expired.initialize()).state, 'signed-out');
  const timeout = setup(t, () => new Promise(() => {}), { requestTimeoutMs: 20 }).adapter;
  const hold = setTimeout(() => {}, 1000);
  try {
    const state = await timeout.initialize();
    assert.equal(state.state, 'offline');
    assert.equal(state.errorCode, 'session_timeout');
  } finally { clearTimeout(hold); }
});

test('initialization, retry and flush serialize concurrent calls', async (t) => {
  let release;
  const { adapter, calls } = setup(t, () => new Promise((resolve) => { release = resolve; }));
  const first = adapter.initialize();
  assert.equal(adapter.retry(), first);
  assert.equal(adapter.flush(), first);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls.length, 1);
  release(response(payload()));
  assert.equal((await first).state, 'ready');
});

test('bfcache restoration refreshes session and disposal removes the listener', async (t) => {
  let identity = A;
  const { adapter, win, calls } = setup(t, () => response(payload(identity)));
  await adapter.initialize();
  win.emit('pageshow', { persisted: false });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls.length, 1);
  identity = B;
  win.emit('pageshow', { persisted: true });
  await adapter.flush();
  assert.deepEqual(adapter.getState().user, B);
  assert.equal(calls.length, 2);
  adapter.dispose();
  assert.equal(win.count('pageshow'), 0);
  win.emit('pageshow', { persisted: true });
  assert.equal(calls.length, 2);
});

test('disposal aborts an in-flight request and suppresses its late response and notifications', async (t) => {
  let release;
  let signal;
  const { adapter, calls } = setup(t, (_path, init) => {
    signal = init.signal;
    return new Promise((resolve) => { release = resolve; });
  });
  const states = [];
  adapter.subscribe((state) => states.push(state));
  const initialized = adapter.initialize();
  await new Promise((resolve) => setImmediate(resolve));
  const count = states.length;
  adapter.dispose();
  assert.equal(signal.aborted, true);
  await initialized;
  release(response(payload(B)));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(states.length, count);
  assert.equal(adapter.getState().user, null);
  await adapter.retry(); await adapter.flush(); await adapter.initialize();
  assert.equal(calls.length, 1);
});

test('old-worker preflight failure prevents session requests and disposal cannot start a late fetch', async (t) => {
  const win = windowStub();
  win.navigator.serviceWorker = { controller: {}, getRegistration: async () => null, addEventListener() {}, removeEventListener() {} };
  const { adapter, calls } = setup(t, payload(), { window: win });
  assert.equal((await adapter.initialize()).state, 'offline');
  assert.equal(calls.length, 0);
  const late = setup(t, payload()).adapter;
  const started = late.initialize(); late.dispose();
  await started;
  assert.equal(late.getState().user, null);
});

test('safe-worker preflight gates fetching and disposal suppresses a late acknowledgement', async (t) => {
  const workerWindow = () => {
    const win = windowStub();
    let answer;
    let closed = 0;
    win.MessageChannel = class {
      constructor() {
        this.port1 = { onmessage: null, close() { closed += 1; } };
        this.port2 = { reply: (data) => this.port1.onmessage?.({ data }), close() { closed += 1; } };
      }
    };
    win.navigator.serviceWorker = { controller: { postMessage(_message, [port]) { answer = () => port.reply({ accountApiSafe: true }); } } };
    return { win, answer: () => answer(), closed: () => closed };
  };
  const safe = workerWindow();
  const first = setup(t, payload(), { window: safe.win });
  const checking = first.adapter.initialize();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(first.calls.length, 0);
  safe.answer();
  assert.equal((await checking).state, 'ready');
  assert.equal(first.calls.length, 1);
  assert.equal(safe.closed(), 2);
  const late = workerWindow();
  const second = setup(t, payload(), { window: late.win });
  const pending = second.adapter.initialize();
  await new Promise((resolve) => setImmediate(resolve));
  second.adapter.dispose();
  await pending;
  late.answer();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(second.calls.length, 0);
  assert.equal(second.adapter.getState().user, null);
  assert.equal(late.closed(), 2);
});

test('returned identity snapshots and failing listeners cannot mutate or interrupt the session', async (t) => {
  const { adapter } = setup(t, payload());
  adapter.subscribe(() => { if (adapter.getState().state === 'ready') throw new Error('panel failure'); });
  await adapter.initialize();
  const snapshot = adapter.getState(); snapshot.user.id = 'changed';
  assert.equal(adapter.getState().user.id, A.id);
  assert.throws(() => adapter.subscribe(null), TypeError);
  assert.throws(() => createAccountSession({ requestTimeoutMs: 0 }), TypeError);
});
