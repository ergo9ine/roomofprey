// Consolidated unit suite (8 source files): tests/unit/platform/platform-core-fast-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { handleSaveApi, SAVE_API_LIMITS } from '../../../server/save-api.js';
import worker from '../../../server/save-worker.js';
import { dmFillRectAlphaRGB, dmFillRoundRectRGB, rop2ArrayFb565 } from '../../../src/packs/rop2/render/prim565.js';
import { dmBoxBlurLCD, rop3ArrayFb565 } from '../../../src/packs/rop3/render/prim565.js';
import { decodeChildToRgba, TRANSPARENT_KEY_565 } from '../../../src/packs/rop4/render/image-codec.js';
import { Fb565, prepareImage } from '../../../src/packs/rop4/render/ui565.js';
import { ROP5_OPCODES } from '../../../src/packs/rop5/core/opcodes.js';
import { createRoP5Session } from '../../../src/packs/rop5/core/vm.js';
import { parseRoP6ScriptFile } from '../../../src/packs/rop6/core/script.js';
import { createRoP6Session, rop6ChunksFromDecode } from '../../../src/packs/rop6/core/vm.js';
import { PackError } from '../../../src/platform/primitives/errors.js';
import { decodeImageRgba, FTT_IMGFLAG_TRANSPARENT } from '../../../src/platform/primitives/ftt-container.js';
import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';
import { applyAnchor } from '../../../src/render/anchors.js';
import { blendNativeScreenImageClipInBuffer, SCREEN5_LUT } from '../../../src/render/native-alpha.js';
import { ROP2_HUD_DESCRIPTOR } from '../../../src/render/native-hud.js';
import { Renderer } from '../../../src/render/renderer.js';
import { loadManifest, resolveAssetSrc, siteBaseFromUrl } from '../../../src/resources/assets.js';
import { cloudSaveCacheKey, createCloudSaveStorage, isCloudSaveKey } from '../../../src/storage/cloud-saves.js';
import { createAccountSession } from '../../../src/ui/account-session.js';
import { mountAccountPanel } from '../../../src/ui/account.js';
import { createGestureGate } from '../../../src/ui/gesture-gate.js';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/account-session.test.js ---
await __suiteDescribe("account-session", async () => {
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
});

// --- tests/account-ui.test.js ---
await __suiteDescribe("account-ui", async () => {
function fakeElement(tagName) {
  const listeners = new Map();
  return {
    tagName, children: [], attributes: {}, parentNode: null, textContent: '',
    hidden: false, disabled: false, open: false, href: '', target: '',
    append(...nodes) { nodes.forEach((node) => this.appendChild(node)); },
    appendChild(node) {
      node.remove();
      this.children.push(node);
      node.parentNode = this;
      return node;
    },
    remove() {
      if (this.parentNode) {
        const children = this.parentNode.children;
        children.splice(children.indexOf(this), 1);
        this.parentNode = null;
      }
    },
    contains(node) { return this === node || this.children.some((child) => child.contains(node)); },
    setAttribute(name, value) { this.attributes[name] = String(value); },
    removeAttribute(name) { delete this.attributes[name]; if (name === 'href') this.href = ''; },
    addEventListener(name, listener) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name).add(listener);
    },
    removeEventListener(name, listener) { listeners.get(name)?.delete(listener); },
    async emit(name, options = {}) {
      const event = {
        defaultPrevented: false, propagationStopped: false,
        preventDefault() { this.defaultPrevented = true; },
        stopPropagation() { this.propagationStopped = true; },
        ...options,
      };
      for (const listener of listeners.get(name) || []) await listener(event);
      return event;
    },
    click() {
      this.clickCount = (this.clickCount || 0) + 1;
      const event = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
      for (const listener of listeners.get('click') || []) listener(event);
      if (!event.defaultPrevented) this.navigatedTo = this.href;
    },
    listenerCount(name) { return listeners.get(name)?.size || 0; },
  };
}

function fakeDocument() {
  const documentElement = fakeElement('html');
  const body = fakeElement('body');
  const head = fakeElement('head');
  documentElement.append(head, body);
  return Object.assign(fakeElement('#document'), {
    documentElement, body, head, baseURI: 'https://game.example/?game=5', URL: 'https://game.example/?game=5',
    createElement: fakeElement,
  });
}

const session = {
  user: { id: 'user-1', name: '플레이어', email: 'player@example.com' },
  loginUrl: '/signin-with-chatgpt?return_to=%2F%3Fgame%3D5',
  logoutUrl: '/signout-with-chatgpt?return_to=%2F%3Fgame%3D5',
  pendingCount: 0, cacheAvailable: true, error: null,
};

function fakeCloud(initial) {
  let state = { ...session, state: 'ready', ...initial };
  const listeners = new Set();
  return {
    calls: [],
    getState: () => state,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    update(next) { state = { ...state, ...next }; listeners.forEach((listener) => listener(state)); },
    async retry() { this.calls.push('retry'); return state; },
    async flush() { this.calls.push('flush'); return state; },
    get subscribers() { return listeners.size; },
  };
}

function byClass(root, className) {
  if (root.className === className) return root;
  for (const child of root.children) {
    const match = byClass(child, className);
    if (match) return match;
  }
  return null;
}

function mount(initial, options = {}) {
  const document = fakeDocument();
  const cloud = fakeCloud(initial);
  const panel = mountAccountPanel({ cloud, document, ...options });
  return { document, cloud, panel, find: (name) => byClass(panel.element, `rop-account-${name}`) };
}

test('guest panel is collapsed and uses server login link without starting storage or importing saves', () => {
  const { document, cloud, panel, find } = mount({ user: null, state: 'guest' });
  assert.equal(panel.element.tagName, 'details');
  assert.equal(panel.element.open, false);
  assert.equal(panel.element.parentNode, document.body);
  assert.equal(find('login').href, `https://game.example${session.loginUrl}`);
  assert.equal(find('login').target, '_top');
  assert.equal(find('login').hidden, false);
  assert.equal(find('logout').hidden, true);
  assert.equal(find('status').attributes['aria-live'], 'polite');
  assert.deepEqual(cloud.calls, []);
});

test('selector-only panel shows login status without claiming save synchronization or flushing on logout', () => {
  const { cloud, panel, find } = mount({}, { sessionOnly: true });
  assert.equal(find('status').textContent, 'ChatGPT 계정에 로그인했습니다.');
  assert.equal(find('retry').textContent, '다시 확인');
  assert.equal(find('cache-notice').hidden, true);
  find('logout').click();
  assert.equal(find('logout').navigatedTo, `https://game.example${session.logoutUrl}`);
  assert.deepEqual(cloud.calls, []);
  cloud.update({ state: 'guest', user: null });
  assert.equal(find('login').hidden, false);
  assert.match(find('status').textContent, /로그인하면 ROP1/);
  assert.doesNotMatch(find('status').textContent, /동기화 완료/);
  panel.dispose();
});

test('account name and email remain plain text and no guest import controls exist', () => {
  const { panel, find } = mount({ user: { name: '<img src=x onerror=alert(1)>', email: 'a&b@example.com' } });
  assert.equal(find('identity').textContent, '<img src=x onerror=alert(1)> · a&b@example.com');
  assert.equal(find('identity').children.length, 0);
  assert.equal(find('login').hidden, true);
  assert.equal(find('logout').target, '_top');
  assert.equal(byClass(panel.element, 'rop-account-import'), null);
});

test('sync states do not claim saved while pending, disconnected, conflicting, or signed out', () => {
  const { cloud, find } = mount();
  assert.equal(find('status').textContent, '계정 저장 동기화 완료');
  for (const state of ['loading', 'saving', 'pending', 'offline', 'conflict', 'signed-out', 'error']) {
    cloud.update({ state });
    assert.notEqual(find('status').textContent, '계정 저장 동기화 완료', state);
  }
  cloud.update({ state: 'ready', pendingCount: 1 });
  assert.match(find('status').textContent, /대기/);
  cloud.update({ state: 'conflict' });
  assert.match(find('status').textContent, /충돌/);
  assert.equal(find('retry').hidden, true);
  cloud.update({ state: 'signed-out' });
  assert.match(find('status').textContent, /세션이 만료/);
  assert.equal(find('login').hidden, false);
});

test('guest memory-only storage is described as page-lifetime storage', () => {
  const { find } = mount({ state: 'guest', user: null, cacheAvailable: false });
  assert.match(find('status').textContent, /페이지에서만 유지/);
  assert.match(find('status').textContent, /저장을 잃을 수/);
  assert.doesNotMatch(find('status').textContent, /이 브라우저에 보관됩니다/);
});

test('save error detail remains plain text alongside status', () => {
  const { find } = mount({ state: 'error', error: '<img src=x onerror=alert(1)> 저장 크기를 줄여주세요.' });
  assert.equal(find('error').hidden, false);
  assert.match(find('error').textContent, /저장 크기를 줄여주세요/);
  assert.equal(find('error').children.length, 0);
  assert.match(find('status').textContent, /완료하지 못/);
});

test('unpersisted pending account saves warn about page closure before any logout', () => {
  const { find } = mount({ state: 'offline', pendingCount: 1, cacheAvailable: false });
  const warning = find('cache-notice');
  assert.equal(warning.hidden, false);
  assert.match(warning.textContent, /저장을 잃을 수/);
});

test('retry calls only adapter retry and keeps failed synchronization visible', async () => {
  const { cloud, find } = mount({ state: 'offline', pendingCount: 2 });
  assert.equal(find('retry').hidden, false);
  await find('retry').emit('click');
  assert.deepEqual(cloud.calls, ['retry']);
  assert.match(find('status').textContent, /완료되지/);
  cloud.retry = async () => { throw new Error('network down'); };
  await find('retry').emit('click');
  assert.equal(find('notice').hidden, false);
  assert.match(find('notice').textContent, /브라우저에 남아/);
  assert.equal(find('retry').disabled, false);
});

test('logout waits for flush then activates ordinary top-level logout navigation', async () => {
  const { cloud, find } = mount();
  let release;
  cloud.flush = () => new Promise((resolve) => { release = resolve; });
  const click = find('logout').emit('click');
  assert.equal(find('logout').navigatedTo, undefined);
  assert.equal(find('logout').attributes['aria-disabled'], 'true');
  release(cloud.getState());
  const event = await click;
  assert.equal(event.defaultPrevented, true);
  assert.equal(find('logout').navigatedTo, `https://game.example${session.logoutUrl}`);
  assert.equal(find('logout').clickCount, 1);
});

test('failed flush retains page and requires an explicit unsynced logout click', async () => {
  const { panel, find } = mount({ state: 'offline', pendingCount: 2 });
  await find('logout').emit('click');
  assert.equal(find('logout').navigatedTo, undefined);
  assert.equal(panel.element.open, true);
  assert.match(find('notice').textContent, /서버 저장이 완료되지/);
  assert.match(find('notice').textContent, /브라우저에 남아/);
  assert.equal(find('leave').hidden, false);
  assert.equal(find('leave').target, '_top');
  find('leave').click();
  assert.equal(find('leave').navigatedTo, `https://game.example${session.logoutUrl}`);
});

test('a new pending save after flush resolution prevents logout navigation', async () => {
  const { cloud, find } = mount();
  cloud.flush = async () => {
    const result = cloud.getState();
    queueMicrotask(() => cloud.update({ state: 'pending', pendingCount: 1 }));
    return result;
  };
  await find('logout').emit('click');
  assert.equal(find('logout').navigatedTo, undefined);
  assert.match(find('status').textContent, /대기/);
});

test('failed local persistence is never represented as a retained browser save', async () => {
  const { cloud, find } = mount({ state: 'offline', cacheAvailable: false, pendingCount: 1 });
  cloud.flush = async () => { throw new Error('network down'); };
  await find('logout').emit('click');
  assert.match(find('notice').textContent, /저장을 잃을 수/);
  assert.doesNotMatch(find('notice').textContent, /브라우저에 남아/);
});

test('successful later synchronization clears a stale failed-logout notice', async () => {
  const { cloud, panel, find } = mount({ state: 'offline', pendingCount: 1 });
  await find('logout').emit('click');
  assert.equal(find('notice').hidden, false);
  assert.equal(panel.element.children[0].textContent, '계정 · 연결 오류');
  cloud.update({ state: 'ready', pendingCount: 0 });
  assert.equal(find('notice').hidden, true);
  assert.equal(find('leave').hidden, true);
  assert.equal(panel.element.children[0].textContent, '계정 · 연결됨');
});

test('session change clears an earlier account logout fallback', async () => {
  const { cloud, find } = mount({ state: 'offline', pendingCount: 1 });
  await find('logout').emit('click');
  cloud.update({ user: { id: 'user-2', name: '다른 계정' }, state: 'offline' });
  assert.equal(find('notice').hidden, true);
  assert.equal(find('leave').hidden, true);
});

test('panel keyboard events stop bubbling without preventing native controls', async () => {
  const { document, panel } = mount();
  for (const name of ['keydown', 'keyup', 'keypress']) {
    const event = await panel.element.emit(name, { key: 'Enter' });
    assert.equal(event.propagationStopped, true, name);
    assert.equal(event.defaultPrevented, false, name);
    assert.equal(document.listenerCount(name), 0, name);
  }
  panel.dispose();
  assert.equal(panel.element.listenerCount('keyup'), 0);
});

test('fullscreen keeps panel visible and disposal removes listeners and subscription', async () => {
  const { document, cloud, panel } = mount();
  const stage = fakeElement('main');
  document.body.appendChild(stage);
  document.fullscreenElement = stage;
  await document.emit('fullscreenchange');
  assert.equal(panel.element.parentNode, stage);
  document.fullscreenElement = null;
  await document.emit('fullscreenchange');
  assert.equal(panel.element.parentNode, document.body);
  assert.equal(document.head.children.length, 1);
  panel.dispose();
  panel.dispose();
  assert.equal(panel.element.parentNode, null);
  assert.equal(document.head.children.length, 0);
  assert.equal(document.listenerCount('fullscreenchange'), 0);
  assert.equal(cloud.subscribers, 0);
});

test('unsafe or unrelated authentication URLs are not offered as login/logout links', () => {
  for (const loginUrl of ['javascript:alert(1)', 'https://evil.example/signin-with-chatgpt', '/some-other-path']) {
    const { find } = mount({ user: null, state: 'guest', loginUrl });
    assert.equal(find('login').hidden, true);
    assert.equal(find('login').href, '');
  }
  const { find } = mount({ logoutUrl: 'https://evil.example/signout-with-chatgpt' });
  assert.equal(find('logout').hidden, true);
});

test('a foreign base tag cannot change the allowed authentication origin', () => {
  const document = fakeDocument();
  document.baseURI = 'https://evil.example/resources/';
  const panel = mountAccountPanel({ document, cloud: fakeCloud({ state: 'guest', user: null }) });
  assert.equal(byClass(panel.element, 'rop-account-login').href, `https://game.example${session.loginUrl}`);
});

test('disposing during pending logout does not navigate', async () => {
  const { cloud, panel, find } = mount();
  let release;
  cloud.flush = () => new Promise((resolve) => { release = resolve; });
  const click = find('logout').emit('click');
  panel.dispose();
  release(cloud.getState());
  await click;
  assert.equal(find('logout').navigatedTo, undefined);
});

test('missing document or adapter contract fails clearly', () => {
  assert.throws(() => mountAccountPanel({ cloud: fakeCloud(), document: null }), TypeError);
  assert.throws(() => mountAccountPanel({ cloud: {}, document: fakeDocument() }), /cloud.getState/);
});
});

// --- tests/anchors.test.js ---
await __suiteDescribe("anchors", async () => {
test('center anchor subtracts half extents', () => {
  assert.deepEqual(applyAnchor(120, 255, 59, 69, 0x12), [120 - 29, 255 - 34]);
});

test('bottom-center anchor subtracts full height', () => {
  assert.deepEqual(applyAnchor(69, 84, 22, 14, 0x14), [69 - 11, 84 - 14]);
});

test('top-left anchor keeps the position', () => {
  assert.deepEqual(applyAnchor(10, 20, 30, 40, 9), [10, 20]);
});

test('right anchor subtracts full width', () => {
  assert.deepEqual(applyAnchor(100, 50, 30, 40, 0x20), [70, 50]);
});

test('invalid dimensions fail explicitly', () => {
  assert.throws(() => applyAnchor(0, 0, -1, 4, 9), RangeError);
  assert.throws(() => applyAnchor(0.5, 0, 4, 4, 9), TypeError);
});
});

// --- tests/basepath.test.js ---
await __suiteDescribe("basepath", async () => {
/** Site-base URL plumbing: root and project-subpath deployments. */

const manifestJson = {
  schemaVersion: 1,
  records: [{ name: 'mt/_IMG_M_00', imageIds: ['aaa'] }],
  images: [
    { id: 'aaa', src: '/assets/images/aaa.png', width: 8, height: 8, format: 'png', occurrences: [] },
  ],
  audio: [{ name: 'snd/_S_BG_01.ogg', src: '/assets/audio/01.ogg' }],
};

test('site base is the page directory, always slash-terminated', () => {
  assert.equal(siteBaseFromUrl('https://user.github.io/roomofprey/'), '/roomofprey/');
  assert.equal(siteBaseFromUrl('https://user.github.io/roomofprey/index.html'), '/roomofprey/');
  assert.equal(siteBaseFromUrl('https://user.github.io/'), '/');
  assert.equal(siteBaseFromUrl('https://user.github.io/index.html'), '/');
  assert.equal(siteBaseFromUrl('http://127.0.0.1:4180/'), '/');
  assert.equal(siteBaseFromUrl('http://127.0.0.1:4181/roomofprey/?inspect=1#x'), '/roomofprey/');
  assert.equal(siteBaseFromUrl('not a url at all ???'), '/');
});

test('only leading-slash provenance paths are rebased', () => {
  assert.equal(resolveAssetSrc('/assets/images/a.png', '/roomofprey/'), '/roomofprey/assets/images/a.png');
  assert.equal(resolveAssetSrc('/assets/images/a.png', '/'), '/assets/images/a.png');
  assert.equal(resolveAssetSrc('/assets/images/a.png', '/roomofprey'), '/roomofprey/assets/images/a.png');
  assert.equal(resolveAssetSrc('assets/images/a.png', '/roomofprey/'), 'assets/images/a.png');
  assert.equal(resolveAssetSrc('https://cdn.example/x.png', '/roomofprey/'), 'https://cdn.example/x.png');
  assert.equal(resolveAssetSrc('data:image/png;base64,AA==', '/roomofprey/'), 'data:image/png;base64,AA==');
  assert.equal(resolveAssetSrc('blob:https://x/y', '/roomofprey/'), 'blob:https://x/y');
  assert.equal(resolveAssetSrc(null, '/roomofprey/'), null);
});

test('loadManifest rebases media URLs without touching provenance', () => {
  const subpath = loadManifest(manifestJson, { base: '/roomofprey/' });
  assert.equal(subpath.siteBase, '/roomofprey/');
  assert.equal(subpath.imageById.get('aaa').src, '/roomofprey/assets/images/aaa.png');
  assert.equal(subpath.audioByName.get('snd/_S_BG_01.ogg').src, '/roomofprey/assets/audio/01.ogg');
  // Extraction provenance is preserved verbatim.
  assert.equal(manifestJson.images[0].src, '/assets/images/aaa.png');
  assert.equal(subpath.raw, manifestJson);
  const root = loadManifest(manifestJson, { base: '/' });
  assert.equal(root.imageById.get('aaa').src, '/assets/images/aaa.png');
  // No DOM in tests: default base leaves root-absolute URLs unchanged.
  const fallback = loadManifest(manifestJson);
  assert.equal(fallback.siteBase, '/');
  assert.equal(fallback.imageById.get('aaa').src, '/assets/images/aaa.png');
});
});

// --- tests/cloud-save-service.test.js ---
await __suiteDescribe("cloud-save-service", async () => {
function memoryStorage() {
  const values = new Map();
  return {
    getItem(key) { return values.get(String(key)) ?? null; },
    setItem(key, value) { values.set(String(key), String(value)); },
    removeItem(key) { values.delete(String(key)); },
    key(index) { return [...values.keys()][index] ?? null; },
    get length() { return values.size; },
  };
}

function service() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  sqlite.exec(readFileSync(new URL('../server/migrations/0000_cloud_saves.sql', __TESTS_URL), 'utf8'));
  let account = 'alice';
  const db = {
    prepare(sql) {
      return {
        sql, values: [],
        bind(...values) { this.values = values; return this; },
        async all() { return { success: true, results: sqlite.prepare(sql).all(...this.values) }; },
      };
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results = statements.map(({ sql, values }) => ({
          success: true, meta: { changes: Number(sqlite.prepare(sql).run(...values).changes) },
        }));
        sqlite.exec('COMMIT');
        return results;
      } catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    },
  };
  return {
    sqlite,
    setAccount(value) { account = value; },
    async fetch(path, options = {}) {
      const headers = new Headers(options.headers);
      // Simulate the hosted dispatch boundary, never a browser-supplied identity.
      if (account) {
        headers.set('oai-authenticated-user-id', account);
        headers.set('oai-authenticated-user-email', `${account}@example.com`);
      }
      if (options.method === 'PUT') headers.set('Origin', 'https://save.example');
      return worker.fetch(new Request(new URL(path, 'https://save.example'), { ...options, headers }), { DB: db });
    },
  };
}

test('independent client and Worker persist, restore, delete, and isolate account saves using the real schema', async () => {
  const server = service();
  const clients = [];
  const client = () => {
    const value = createCloudSaveStorage({ storage: memoryStorage(), fetch: server.fetch, debounceMs: 60000 });
    clients.push(value);
    return value;
  };
  try {
    const alice = client();
    await alice.initialize();
    alice.setItem('roomofprey.profile', '{"endings":[1,3]}');
    assert.equal((await alice.flush()).state, 'ready');
    assert.equal(server.sqlite.prepare('SELECT count(*) AS n FROM save_entries').get().n, 1);
    const secondDevice = client();
    await secondDevice.initialize();
    assert.equal(secondDevice.getItem('roomofprey.profile'), '{"endings":[1,3]}');
    server.setAccount('bob');
    const bob = client();
    await bob.initialize();
    assert.equal(bob.getItem('roomofprey.profile'), null);
    bob.setItem('roomofprey.profile', '{"endings":[2]}');
    assert.equal((await bob.flush()).state, 'ready');
    alice.setItem('roomofprey.profile', 'stale alice tab');
    assert.equal((await alice.flush()).state, 'signed-out');
    assert.equal(alice.getState().pendingCount, 1);
    assert.equal(server.sqlite.prepare('SELECT value FROM save_entries WHERE user_id = ?').get('bob').value, '{"endings":[2]}');
    server.setAccount('alice');
    secondDevice.removeItem('roomofprey.profile');
    assert.equal((await secondDevice.flush()).state, 'ready');
    const restored = client();
    await restored.initialize();
    assert.equal(restored.getItem('roomofprey.profile'), null);
    assert.equal(restored.getState().revision, 2);
  } finally { for (const instance of clients) instance.dispose(); server.sqlite.close(); }
});

test('standalone Worker leaves game paths unmounted and login callbacks owned by Sites', async () => {
  for (const path of ['/', '/?game=1', '/signin-with-chatgpt', '/signout-with-chatgpt', '/callback']) {
    assert.equal((await worker.fetch(new Request(`https://save.example${path}`), {})).status, 404);
  }
});

test('importing optional client and UI does not access browser storage, fetch, or mount a document', async () => {
  const originals = new Map(['localStorage', 'document', 'fetch'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  try {
    for (const key of originals.keys()) {
      Object.defineProperty(globalThis, key, { configurable: true, get() { throw new Error(`Unexpected ${key} access on import`); } });
    }
    await import("../../../src/storage/cloud-saves.js?independent-import-test");
    await import("../../../src/ui/account.js?independent-import-test");
  } finally {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});
});

// --- tests/cloud-saves.test.js ---
await __suiteDescribe("cloud-saves", async () => {
const SAVE = 'roomofprey.save.quick:0';
const PROFILE = 'roomofprey.profile';
const A = { id: 'chatgpt-user-a', name: 'A' };
const B = { id: 'chatgpt-user-b', name: 'B' };

function memoryStorage(seed = {}) {
  const values = new Map(Object.entries(seed));
  return {
    getItem: (key) => values.get(String(key)) ?? null,
    setItem: (key, value) => { values.set(String(key), String(value)); },
    removeItem: (key) => { values.delete(String(key)); },
    key: (index) => [...values.keys()][index] ?? null,
    get length() { return values.size; },
  };
}

const response = (value, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => value });

function server({ user = A, entries = {}, revision = 0 } = {}) {
  const remote = { user, entries: { ...entries }, revision, calls: [], failRead: false, failWrite: false, onWrite: null };
  remote.fetch = async (path, options = {}) => {
    const method = options.method ?? 'GET';
    remote.calls.push({ path, method, options });
    if (path === '/api/session') return response({ user: remote.user, loginUrl: '/signin-with-chatgpt', logoutUrl: '/logout' });
    assert.equal(path, '/api/saves');
    assert.equal(options.credentials, 'same-origin');
    if (!remote.user || options.headers['X-Save-User-Id'] !== remote.user.id) return response({}, 401);
    if (method === 'GET') {
      if (remote.failRead) throw new Error('network offline');
      return response({ revision: remote.revision, entries: { ...remote.entries } });
    }
    assert.equal(method, 'PUT');
    if (remote.onWrite) await remote.onWrite(options);
    if (remote.failWrite) throw new Error('network offline');
    const body = JSON.parse(options.body);
    if (body.baseRevision !== remote.revision) return response({}, 409);
    for (const [key, value] of Object.entries(body.changes)) {
      if (value === null) delete remote.entries[key];
      else remote.entries[key] = value;
    }
    remote.revision += 1;
    return response({ revision: remote.revision });
  };
  remote.writes = () => remote.calls.filter((call) => call.method === 'PUT');
  return remote;
}

function client(t, remote, storage = memoryStorage(), options = {}) {
  const cloud = createCloudSaveStorage({ storage, fetch: remote.fetch, debounceMs: 60000, ...options });
  t.after(() => cloud.dispose());
  return cloud;
}

function journalRecords(storage) {
  const records = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (!key.startsWith('roomofprey.cloud-journal.') || key.endsWith('.ack')) continue;
    records.push({ key, ...JSON.parse(storage.getItem(key)) });
  }
  return records;
}

test('allowlist covers every gameplay storage lane and excludes local metadata', () => {
  for (const key of [
    SAVE, 'roomofprey.save.manual:2', PROFILE, 'roomofprey.rank', 'roomofprey.endings',
    'roomofprey2.profile', 'roomofprey2.save.at', 'roomofprey2.save.sob',
    'roomofprey3.profile', 'roomofprey3.save.run', 'roomofprey3.save.o_g',
    'roomofprey4.profile', 'roomofprey4.save.run', 'roomofprey4.save.slot0',
    'roomofprey4.save.slotEvent2', 'roomofprey4.save.kgame1', 'roomofprey4.save.first',
    'roomofprey4.save.cash', 'roomofprey4.save.costume', 'roomofprey5.sfa',
    'roomofprey5.agree', 'roomofprey5.b.0', 'roomofprey5.dg.999', 'roomofprey5.pos',
    'roomofprey6.save', 'roomofprey6.pos', 'rop6.theater.dat.v1',
    'roomofprey6.files.moderncity_state_v1.dat', 'roomofprey6.files.roomofprey6.port.json',
    'roomofprey6.files.roomofprey6.pos.json',
  ]) assert.equal(isCloudSaveKey(key), true, key);
  for (const key of [
    'roomofprey.series.last', 'roomofprey2.save.qa', 'roomofprey6.probe', 'roomofprey6.ph2.probe',
    'roomofprey6.files.last_http_error.txt', 'roomofprey6.files.last_runtime_error.txt',
    'roomofprey6.nobackup.cityofmist2_last_pre_import.zip', cloudSaveCacheKey(A.id),
    'roomofprey.save.manual:3', 'roomofprey4.save.slot3', 'roomofprey5.b.1000',
    'roomofprey5.b.-1', 'roomofprey5.dg.01', 'roomofprey6.files.../outside', '__proto__', null,
  ]) assert.equal(isCloudSaveKey(key), false, String(key));
});

test('constructing adapter is inert and guests keep local saves without network writes', async (t) => {
  const remote = server({ user: null });
  const storage = memoryStorage({ [SAVE]: 'guest-progress', unrelated: 'keep' });
  const cloud = client(t, remote, storage);
  assert.equal(remote.calls.length, 0);
  await cloud.initialize();
  assert.equal(cloud.getState().state, 'guest');
  assert.equal(cloud.getItem(SAVE), 'guest-progress');
  cloud.setItem(SAVE, 'guest-new');
  await cloud.flush();
  assert.equal(storage.getItem(SAVE), 'guest-new');
  assert.equal(remote.writes().length, 0);
  assert.equal(storage.getItem('unrelated'), 'keep');
});

test('authenticated saves do not read or auto-upload guest progress', async (t) => {
  const remote = server({ entries: { [PROFILE]: 'cloud-profile' } });
  const storage = memoryStorage({ [SAVE]: 'guest-progress', unrelated: 'keep' });
  const cloud = client(t, remote, storage);
  await cloud.initialize();
  assert.equal(cloud.getItem(SAVE), null);
  assert.equal(cloud.getItem(PROFILE), 'cloud-profile');
  assert.equal(remote.writes().length, 0);
  cloud.setItem(SAVE, 'account-progress');
  assert.equal(storage.getItem(SAVE), 'guest-progress');
  assert.equal(cloud.getState().pendingCount, 1);
  await cloud.flush();
  assert.equal(remote.entries[SAVE], 'account-progress');
  assert.equal(cloud.getState().state, 'ready');
  assert.equal(cloud.getState().pendingCount, 0);
  assert.equal(remote.writes()[0].options.headers['X-Save-User-Id'], A.id);
});

test('account-specific caches isolate A, B and anonymous sessions', async (t) => {
  const storage = memoryStorage({ [SAVE]: 'guest' });
  const remoteA = server({ entries: { [SAVE]: 'a-progress' } });
  const cloudA = client(t, remoteA, storage);
  await cloudA.initialize();
  const remoteB = server({ user: B });
  const cloudB = client(t, remoteB, storage);
  await cloudB.initialize();
  assert.equal(cloudB.getItem(SAVE), null);
  assert.equal(cloudB.getItem(cloudSaveCacheKey(A.id)), null);
  assert.equal([...Array(cloudB.length)].some((_, index) => cloudB.key(index) === cloudSaveCacheKey(A.id)), false);
  assert.notEqual(cloudSaveCacheKey(A.id), cloudSaveCacheKey(B.id));
  const guest = client(t, server({ user: null }), storage);
  await guest.initialize();
  assert.equal(guest.getItem(SAVE), 'guest');
  assert.equal(guest.getItem(cloudSaveCacheKey(A.id)), null);
  assert.equal(cloudA.getItem(SAVE), 'a-progress');
});

test('failed writes and deletes survive reload in a pending journal and retry', async (t) => {
  const storage = memoryStorage();
  const remote = server({ entries: { [SAVE]: 'old', [PROFILE]: 'profile' } });
  const first = client(t, remote, storage);
  await first.initialize();
  first.setItem(SAVE, 'new');
  first.removeItem(PROFILE);
  remote.failWrite = true;
  await first.flush();
  assert.equal(first.getState().state, 'offline');
  assert.equal(first.getItem(SAVE), 'new');
  assert.equal(first.getItem(PROFILE), null);
  first.dispose();
  remote.failRead = true;
  const second = client(t, remote, storage);
  await second.initialize();
  assert.equal(second.getState().state, 'offline');
  assert.equal(second.getState().pendingCount, 2);
  assert.equal(second.getItem(SAVE), 'new');
  assert.equal(second.getItem(PROFILE), null);
  remote.failRead = false;
  remote.failWrite = false;
  await second.retry();
  assert.deepEqual(remote.entries, { [SAVE]: 'new' });
  assert.equal(second.getState().pendingCount, 0);
});

test('writes made while request is in flight are serialized and do not disappear', async (t) => {
  const remote = server();
  const cloud = client(t, remote);
  await cloud.initialize();
  let release;
  let entered;
  const started = new Promise((resolve) => { entered = resolve; });
  const blocked = new Promise((resolve) => { release = resolve; });
  let count = 0;
  remote.onWrite = async () => { if (++count === 1) { entered(); await blocked; } };
  cloud.setItem(SAVE, 'first');
  const flushing = cloud.flush();
  await started;
  cloud.setItem(SAVE, 'second');
  assert.equal(cloud.flush(), flushing);
  release();
  await flushing;
  assert.equal(remote.entries[SAVE], 'second');
  assert.equal(remote.writes().length, 2);
  assert.deepEqual(remote.writes().map((call) => JSON.parse(call.options.body).baseRevision), [0, 1]);
  assert.equal(cloud.getState().pendingCount, 0);
});

test('revision conflicts automatically merge changes to different keys', async (t) => {
  const remote = server({ entries: { [SAVE]: 'old', [PROFILE]: 'old-profile' } });
  const cloud = client(t, remote);
  await cloud.initialize();
  cloud.setItem(SAVE, 'new-save');
  remote.entries[PROFILE] = 'other-device-profile';
  remote.revision += 1;
  await cloud.flush();
  assert.equal(remote.entries[SAVE], 'new-save');
  assert.equal(remote.entries[PROFILE], 'other-device-profile');
  assert.equal(cloud.getItem(PROFILE), 'other-device-profile');
  assert.equal(cloud.getState().state, 'ready');
});

test('overlapping revision conflicts preserve both versions and require explicit resolution', async (t) => {
  const remote = server({ entries: { [SAVE]: 'old' } });
  const storage = memoryStorage();
  const cloud = client(t, remote, storage);
  await cloud.initialize();
  cloud.setItem(SAVE, 'local-progress');
  remote.entries[SAVE] = 'other-device-progress';
  remote.revision += 1;
  await cloud.flush();
  assert.equal(cloud.getState().state, 'conflict');
  assert.deepEqual(cloud.getState().conflictKeys, [SAVE]);
  assert.equal(cloud.getItem(SAVE), 'local-progress');
  assert.equal(remote.entries[SAVE], 'other-device-progress');
  const attemptedWrites = remote.writes().length;
  await cloud.retry();
  assert.equal(remote.writes().length, attemptedWrites);
  cloud.dispose();
  const reloaded = client(t, remote, storage);
  await reloaded.initialize();
  assert.equal(reloaded.getState().state, 'conflict');
  reloaded.resolveConflicts('cloud');
  assert.equal(reloaded.getItem(SAVE), 'other-device-progress');
  assert.equal(reloaded.getState().pendingCount, 0);
  assert.equal(reloaded.getState().state, 'ready');
});

test('choosing local conflict version commits against the newly observed revision', async (t) => {
  const remote = server({ entries: { [SAVE]: 'old' } });
  const cloud = client(t, remote);
  await cloud.initialize();
  cloud.setItem(SAVE, 'local-progress');
  remote.entries[SAVE] = 'other-progress';
  remote.revision = 2;
  await cloud.flush();
  cloud.resolveConflicts('local');
  await cloud.flush();
  assert.equal(remote.entries[SAVE], 'local-progress');
  assert.equal(remote.revision, 3);
  assert.equal(cloud.getState().state, 'ready');
});

test('lost successful response reconciles acknowledged journal after reload', async (t) => {
  const remote = server();
  const storage = memoryStorage();
  const cloud = client(t, remote, storage);
  await cloud.initialize();
  cloud.setItem(SAVE, 'accepted');
  const originalFetch = remote.fetch;
  let loseResponse = true;
  const fetched = client(t, { fetch: async (path, options) => {
    const result = await originalFetch(path, options);
    if (options?.method === 'PUT' && loseResponse) { loseResponse = false; throw new Error('connection lost'); }
    return result;
  } }, storage);
  cloud.dispose();
  await fetched.initialize();
  await fetched.flush();
  assert.equal(fetched.getState().state, 'offline');
  assert.equal(remote.entries[SAVE], 'accepted');
  const reloaded = client(t, remote, storage);
  await reloaded.initialize();
  assert.equal(reloaded.getState().state, 'ready');
  assert.equal(reloaded.getState().pendingCount, 0);
  assert.equal(remote.writes().length, 1);
});

test('login change stops old account writes without leaking its journal to new account', async (t) => {
  const remote = server();
  const storage = memoryStorage();
  const cloud = client(t, remote, storage);
  await cloud.initialize();
  cloud.setItem(SAVE, 'a-pending');
  remote.user = B;
  await cloud.flush();
  assert.equal(cloud.getState().state, 'signed-out');
  assert.equal(cloud.getState().user.id, A.id);
  assert.equal(cloud.getState().pendingCount, 1);
  assert.equal(remote.writes().length, 0);
  assert.equal(journalRecords(storage).some((record) => record.userId === A.id && record.changes[SAVE]?.value === 'a-pending'), true);
  remote.user = A;
  await cloud.retry();
  assert.equal(remote.writes().length, 0);
});

test('server identity binding catches a login change between session check and PUT', async (t) => {
  const remote = server();
  const fetched = async (path, options) => {
    if (path === '/api/saves' && options?.method === 'PUT') remote.user = B;
    return remote.fetch(path, options);
  };
  const cloud = client(t, { fetch: fetched });
  await cloud.initialize();
  cloud.setItem(SAVE, 'a-pending');
  await cloud.flush();
  assert.equal(cloud.getState().state, 'signed-out');
  assert.equal(cloud.getState().pendingCount, 1);
  assert.equal(remote.entries[SAVE], undefined);
});

test('unknown identity never reads a previously authenticated account cache', async (t) => {
  const storage = memoryStorage({ [SAVE]: 'guest' });
  const cloudA = client(t, server({ entries: { [SAVE]: 'private-a' } }), storage);
  await cloudA.initialize();
  const anonymous = client(t, { fetch: async () => { throw new Error('session offline'); } }, storage);
  await anonymous.initialize();
  assert.equal(anonymous.getState().state, 'guest');
  assert.equal(anonymous.getItem(SAVE), 'guest');
  assert.equal(anonymous.getState().user, null);
});

test('unavailable local storage still permits cloud saving and advertises memory-only cache', async (t) => {
  const remote = server();
  const cloud = client(t, remote, null);
  await cloud.initialize();
  cloud.setItem(SAVE, 'memory-progress');
  assert.equal(cloud.getItem(SAVE), 'memory-progress');
  assert.equal(cloud.getState().cacheAvailable, false);
  await cloud.flush();
  assert.equal(remote.entries[SAVE], 'memory-progress');
  assert.equal(cloud.getState().state, 'ready');
});

test('quota failures preserve latest guest values in memory rather than returning stale data', async (t) => {
  const storage = memoryStorage({ [SAVE]: 'stale' });
  storage.setItem = () => { throw new Error('quota'); };
  storage.removeItem = () => { throw new Error('quota'); };
  const cloud = client(t, server({ user: null }), storage);
  await cloud.initialize();
  cloud.setItem(SAVE, 'new');
  assert.equal(cloud.getItem(SAVE), 'new');
  assert.equal(cloud.getState().cacheAvailable, false);
  cloud.removeItem(SAVE);
  assert.equal(cloud.getItem(SAVE), null);
  assert.equal(cloud.length, 0);
});

test('manual guest import keeps existing cloud progress and leaves original guest data intact', async (t) => {
  const remote = server({ entries: { [PROFILE]: 'cloud-profile' } });
  const storage = memoryStorage({ [SAVE]: 'guest-progress', [PROFILE]: 'guest-profile', 'roomofprey2.save.qa': 'debug' });
  const cloud = client(t, remote, storage);
  await cloud.initialize();
  assert.equal(cloud.importGuestSaves(), 1);
  assert.equal(cloud.getItem(PROFILE), 'cloud-profile');
  await cloud.flush();
  assert.equal(remote.entries[SAVE], 'guest-progress');
  assert.equal(remote.entries['roomofprey2.save.qa'], undefined);
  assert.equal(storage.getItem(SAVE), 'guest-progress');
  assert.equal(storage.getItem(PROFILE), 'guest-profile');
});

test('Storage enumeration and clear keep local caches, guest saves and unrelated data', async (t) => {
  const remote = server({ entries: { [SAVE]: 'account', [PROFILE]: 'profile' } });
  const storage = memoryStorage({ [SAVE]: 'guest', unrelated: 'keep', 'roomofprey.series.last': '6' });
  const cloud = client(t, remote, storage);
  await cloud.initialize();
  assert.deepEqual([...Array(cloud.length)].map((_, index) => cloud.key(index)).sort(), [SAVE, PROFILE, 'unrelated', 'roomofprey.series.last'].sort());
  assert.equal(cloud.key(-1), null);
  cloud.clear();
  await cloud.flush();
  assert.deepEqual(remote.entries, {});
  assert.equal(storage.getItem(SAVE), 'guest');
  assert.equal(storage.getItem('unrelated'), 'keep');
  assert.notEqual(storage.getItem(cloudSaveCacheKey(A.id)), null);
});

test('large save sets obey both maximum changes and encoded request body limits', async (t) => {
  const remote = server();
  const cloud = client(t, remote, memoryStorage(), { maxChanges: 2, maxBodyBytes: 230 });
  await cloud.initialize();
  for (let index = 0; index < 5; index += 1) cloud.setItem(`roomofprey5.dg.${index}`, '진행'.repeat(8));
  await cloud.flush();
  assert.equal(Object.keys(remote.entries).length, 5);
  assert.equal(cloud.getState().pendingCount, 0);
  assert.equal(remote.writes().length >= 3, true);
  for (const { options } of remote.writes()) {
    assert.equal(Object.keys(JSON.parse(options.body).changes).length <= 2, true);
    assert.equal(new TextEncoder().encode(options.body).byteLength <= 230, true);
  }
});

test('oversized single request retains pending data and reports failure', async (t) => {
  const remote = server();
  const cloud = client(t, remote, memoryStorage(), { maxBodyBytes: 100 });
  await cloud.initialize();
  cloud.setItem(SAVE, 'value'.repeat(100));
  await cloud.flush();
  assert.equal(cloud.getState().state, 'error');
  assert.equal(cloud.getState().pendingCount, 1);
  assert.equal(cloud.getState().errorCode, 'body_too_large');
  assert.equal(cloud.getItem(SAVE), 'value'.repeat(100));
  assert.equal(remote.writes().length, 0);
});

test('invalid server snapshot preserves locally journaled data instead of replacing it', async (t) => {
  const storage = memoryStorage();
  const remote = server();
  const first = client(t, remote, storage);
  await first.initialize();
  first.setItem(SAVE, 'pending');
  first.dispose();
  const broken = client(t, { fetch: async (path) => path === '/api/session'
    ? response({ user: A }) : response({ revision: 1, entries: { '__proto__.invalid': 'unsafe' } }) }, storage);
  await broken.initialize();
  assert.equal(broken.getState().state, 'offline');
  assert.equal(broken.getItem(SAVE), 'pending');
  assert.equal(broken.getState().pendingCount, 1);
});

test('server validation rejection is actionable and retains journal for correction', async (t) => {
  const remote = server();
  const cloud = client(t, { fetch: async (path, options) => options?.method === 'PUT'
    ? response({ error: 'account_too_large' }, 413) : remote.fetch(path, options) });
  await cloud.initialize();
  cloud.setItem(SAVE, 'retained');
  await cloud.flush();
  assert.equal(cloud.getState().state, 'error');
  assert.equal(cloud.getState().errorCode, 'account_too_large');
  assert.equal(cloud.getState().pendingCount, 1);
  assert.equal(cloud.getItem(SAVE), 'retained');
});

test('single values above server limits are retained without sending doomed requests', async (t) => {
  const remote = server();
  const cloud = client(t, remote, memoryStorage(), { maxValueBytes: 10 });
  await cloud.initialize();
  cloud.setItem(SAVE, '진행'.repeat(5));
  await cloud.flush();
  assert.equal(cloud.getState().state, 'error');
  assert.equal(cloud.getState().errorCode, 'value_too_large');
  assert.equal(cloud.getState().pendingCount, 1);
  assert.equal(remote.writes().length, 0);
});

test('default batches fit the D1 Free query budget even when callers request more', async (t) => {
  const remote = server();
  const cloud = client(t, remote, memoryStorage(), { maxChanges: 128 });
  await cloud.initialize();
  for (let index = 0; index < 70; index += 1) cloud.setItem(`roomofprey5.dg.${index}`, 'progress');
  await cloud.flush();
  assert.equal(Object.keys(remote.entries).length, 70);
  assert.deepEqual(remote.writes().map(({ options }) => Object.keys(JSON.parse(options.body).changes).length), [32, 32, 6]);
});

test('two offline tabs retain disjoint pending saves through a third reload', async (t) => {
  const remote = server();
  const storage = memoryStorage();
  const first = client(t, remote, storage);
  const second = client(t, remote, storage);
  await first.initialize();
  await second.initialize();
  remote.failRead = true;
  first.setItem(SAVE, 'first-tab-save');
  second.setItem(PROFILE, 'second-tab-profile');
  await first.flush();
  await second.flush();
  assert.equal(journalRecords(storage).length, 2);
  first.dispose(); second.dispose();
  const third = client(t, remote, storage);
  await third.initialize();
  assert.equal(third.getItem(SAVE), 'first-tab-save');
  assert.equal(third.getItem(PROFILE), 'second-tab-profile');
  assert.equal(third.getState().pendingCount, 2);
  remote.failRead = false;
  await third.retry();
  assert.deepEqual(remote.entries, { [SAVE]: 'first-tab-save', [PROFILE]: 'second-tab-profile' });
  assert.equal(third.getState().pendingCount, 0);
  assert.equal(journalRecords(storage).length, 0);
});

test('two offline tabs editing the same key preserve both variants until an explicit choice', async (t) => {
  const remote = server();
  const storage = memoryStorage();
  const first = client(t, remote, storage);
  const second = client(t, remote, storage);
  await first.initialize(); await second.initialize();
  remote.failRead = true;
  first.setItem(SAVE, 'first-tab');
  second.setItem(SAVE, 'second-tab');
  first.dispose(); second.dispose();
  const recovered = client(t, remote, storage);
  await recovered.initialize();
  assert.equal(recovered.getState().state, 'conflict');
  assert.deepEqual(recovered.getState().localConflictValues[SAVE].sort(), ['first-tab', 'second-tab']);
  assert.deepEqual(journalRecords(storage).map((record) => record.changes[SAVE].value).sort(), ['first-tab', 'second-tab']);
  assert.equal(remote.writes().length, 0);
  remote.failRead = false;
  await recovered.retry();
  assert.throws(() => recovered.resolveConflicts('local'), /보존할 값을/);
  assert.throws(() => recovered.resolveLocalConflicts({ [SAVE]: 'unknown' }), /existing local/);
  recovered.resolveLocalConflicts({ [SAVE]: 'second-tab' });
  await recovered.flush();
  assert.equal(remote.entries[SAVE], 'second-tab');
  assert.equal(journalRecords(storage).length, 0);
  const again = client(t, remote, storage);
  await again.initialize();
  assert.equal(again.getState().pendingCount, 0);
  assert.equal(again.getItem(SAVE), 'second-tab');
});

test('foreign newer journal generations survive acknowledgement of an older in-flight version', async (t) => {
  const remote = server();
  const storage = memoryStorage();
  const owner = client(t, remote, storage);
  const recovery = client(t, remote, storage);
  await owner.initialize(); await recovery.initialize();
  owner.setItem(SAVE, 'first-version');
  let entered;
  let release;
  const started = new Promise((resolve) => { entered = resolve; });
  const wait = new Promise((resolve) => { release = resolve; });
  remote.onWrite = async () => { entered(); await wait; };
  const saving = recovery.flush();
  await started;
  owner.setItem(SAVE, 'newer-version');
  release();
  await saving;
  assert.equal(remote.entries[SAVE], 'first-version');
  assert.equal(recovery.getState().state, 'conflict');
  assert.equal(recovery.getItem(SAVE), 'newer-version');
  assert.equal(journalRecords(storage).some((record) => record.changes[SAVE]?.value === 'newer-version'), true);
  owner.dispose(); recovery.dispose();
  const reloaded = client(t, remote, storage);
  await reloaded.initialize();
  assert.equal(reloaded.getItem(SAVE), 'newer-version');
  assert.equal(reloaded.getState().pendingCount, 1);
});

test('stale offline tab cannot replace a newer shared cached baseline', async (t) => {
  const remote = server({ entries: { [PROFILE]: 'old-profile' } });
  const storage = memoryStorage();
  const oldTab = client(t, remote, storage);
  const newTab = client(t, remote, storage);
  await oldTab.initialize(); await newTab.initialize();
  newTab.setItem(PROFILE, 'new-profile');
  await newTab.flush();
  assert.equal(newTab.getState().revision, 1);
  remote.failRead = true;
  oldTab.setItem(SAVE, 'old-tab-pending');
  await oldTab.flush();
  oldTab.dispose(); newTab.dispose();
  const third = client(t, remote, storage);
  await third.initialize();
  assert.equal(third.getItem(PROFILE), 'new-profile');
  assert.equal(third.getItem(SAVE), 'old-tab-pending');
  assert.equal(third.getState().revision, 1);
});

test('settled writer snapshots clean up and acknowledgements do not duplicate large values', async (t) => {
  const remote = server();
  const storage = memoryStorage();
  const owner = client(t, remote, storage);
  await owner.initialize();
  owner.setItem(SAVE, 'large-value'.repeat(100));
  owner.dispose();
  const recovered = client(t, remote, storage);
  await recovered.initialize(); await recovered.flush();
  assert.equal(journalRecords(storage).length, 0);
  const ackKeys = [...Array(storage.length)].map((_, index) => storage.key(index)).filter((key) => key.endsWith('.ack'));
  assert.equal(ackKeys.length, 1);
  assert.equal(storage.getItem(ackKeys[0]).includes('large-value'), false);
  const count = storage.length;
  for (let index = 0; index < 5; index += 1) {
    const next = client(t, remote, storage);
    await next.initialize();
  }
  assert.equal(storage.length, count);
});

test('failed conflict replacement journal never acknowledges or deletes durable prior variants', async (t) => {
  const remote = server();
  const storage = memoryStorage();
  const first = client(t, remote, storage);
  const second = client(t, remote, storage);
  await first.initialize(); await second.initialize();
  first.setItem(PROFILE, 'first-variant');
  second.setItem(PROFILE, 'second-variant');
  first.dispose(); second.dispose();
  const resolver = client(t, remote, storage);
  await resolver.initialize();
  assert.equal(resolver.getState().state, 'conflict');
  const durableKeys = journalRecords(storage).map((record) => record.key).sort();
  const originalSet = storage.setItem;
  storage.setItem = (key, value) => {
    if (key.startsWith('roomofprey.cloud-journal.') && !key.endsWith('.ack')) throw new Error('QuotaExceededError');
    originalSet(key, value);
  };
  resolver.resolveLocalConflicts({ [PROFILE]: 'first-variant' });
  assert.equal(resolver.getState().cacheAvailable, false);
  assert.equal(resolver.getItem(PROFILE), 'first-variant');
  assert.deepEqual(journalRecords(storage).map((record) => record.key).sort(), durableKeys);
  resolver.dispose();
  storage.setItem = originalSet;
  const reloaded = client(t, remote, storage);
  await reloaded.initialize();
  assert.equal(reloaded.getState().state, 'conflict');
  assert.deepEqual(reloaded.getState().localConflictValues[PROFILE].sort(), ['first-variant', 'second-variant']);
  assert.equal(remote.writes().length, 0);
});
});

// --- tests/gesture-gate.test.js ---
await __suiteDescribe("gesture-gate", async () => {
/** Packs 1-4 host gesture gate: v6 GameSurface admission contract.
 *
 * Each case pins one decoded v6 word (pack-1..4 dex, mid 197 @0x3c878 and
 * mid 181 @0x3cad0; bodies byte-identical across packs). The gate is the
 * single admission point in front of every packs 1-4 room/menu/minigame
 * pointer dispatch; packs 5/6 never construct it.
 */

test('primary DOWN opens a gesture; its UP delivers once and closes it', () => {
  const gate = createGestureGate();
  assert.equal(gate.accepting, false);
  // 197@0x26-0x2b + 0x67-0xa4: admitted DOWN delivers DOWN(19).
  assert.deepEqual(gate.down(7, 90, 175, true), { admitted: true, flushed: [] });
  assert.equal(gate.accepting, true);
  assert.deepEqual(gate.trackedIds, [7]);
  // 197@0x72-0xa4 + 0xae-0xb2: tracked UP delivers UP(20), then closes.
  assert.deepEqual(gate.up(7, true), { deliver: true, x: 90, y: 175 });
  assert.equal(gate.accepting, false);
  assert.deepEqual(gate.trackedIds, []);
});

test('bare MOVE/UP with no gesture are dropped', () => {
  const gate = createGestureGate();
  // 197@0x2e-0x32: nothing is accepted before a primary DOWN.
  assert.deepEqual(gate.move(7, 90, 175), { deliver: false });
  assert.deepEqual(gate.up(7, true), { deliver: false, x: null, y: null });
  assert.deepEqual(gate.up(7, false), { deliver: false, x: null, y: null });
  assert.equal(gate.accepting, false);
});

test('non-primary DOWN needs an open gesture; the third finger is dropped', () => {
  const gate = createGestureGate();
  // 197@0x26/0x2e: POINTER_DOWN with no gesture is dropped.
  assert.deepEqual(gate.down(8, 150, 175, false), { admitted: false, flushed: [] });
  gate.down(7, 90, 175, true);
  // 197@0x67-0x71: the second DOWN is admitted, the third is dropped.
  assert.deepEqual(gate.down(8, 150, 175, false), { admitted: true, flushed: [] });
  assert.deepEqual(gate.down(9, 200, 175, false), { admitted: false, flushed: [] });
  assert.deepEqual(gate.trackedIds, [7, 8]);
});

test('MOVE/UP for untracked ids are dropped; MOVE refreshes the last point', () => {
  const gate = createGestureGate();
  gate.down(7, 90, 175, true);
  // 197@0x72-0x7c: the id must be tracked, even inside an open gesture.
  assert.deepEqual(gate.move(8, 150, 175), { deliver: false });
  assert.deepEqual(gate.up(8, false), { deliver: false, x: null, y: null });
  // 197@0x9d-0xa1: an admitted MOVE stores its point for the later UP.
  assert.deepEqual(gate.move(7, 95, 180), { deliver: true });
  assert.deepEqual(gate.lastPoint(7), { x: 95, y: 180 });
  assert.deepEqual(gate.up(7, true), { deliver: true, x: 95, y: 180 });
});

test('stale primary DOWN flushes tracked UPs before re-admitting', () => {
  const gate = createGestureGate();
  gate.down(7, 90, 175, true);
  // 197@0x26-0x2b: the lost UP is synthesized (UP first), then the DOWN delivers.
  assert.deepEqual(gate.down(7, 150, 175, true), {
    admitted: true,
    flushed: [{ id: 7, x: 90, y: 175 }],
  });
  assert.equal(gate.accepting, true);
  assert.deepEqual(gate.lastPoint(7), { x: 150, y: 175 });
});

test('cancel emits UP per tracked id in ascending order, then closes', () => {
  const gate = createGestureGate();
  gate.down(9, 90, 175, true);
  gate.down(2, 150, 175, false);
  // 181@0x0c-0x22: keyAt ascending order with each id's last point ...
  assert.deepEqual(gate.cancel(), [
    { id: 2, x: 150, y: 175 },
    { id: 9, x: 90, y: 175 },
  ]);
  // ... 181@0x25-0x28: ... then the map is cleared and the gesture closes.
  assert.equal(gate.accepting, false);
  assert.deepEqual(gate.trackedIds, []);
  assert.deepEqual(gate.up(9, true), { deliver: false, x: null, y: null });
  assert.deepEqual(gate.cancel(), []);
});

test('Android POINTER_UP keeps the gesture open; final ACTION_UP closes it', () => {
  const gate = createGestureGate();
  gate.down(7, 90, 175, true);
  gate.down(8, 150, 175, false);
  assert.deepEqual(gate.up(8, false), { deliver: true, x: 150, y: 175 });
  assert.equal(gate.accepting, true);
  assert.deepEqual(gate.trackedIds, [7]);
  assert.deepEqual(gate.up(7, true), { deliver: true, x: 90, y: 175 });
  assert.equal(gate.accepting, false);
});

test('UP after Android final ACTION_UP is dropped even for a stale tracked id', () => {
  const gate = createGestureGate();
  gate.down(7, 90, 175, true);
  gate.down(8, 150, 175, false);
  gate.up(7, true);
  // 197@0x2e: the gesture gate runs before the tracked-id check.
  assert.deepEqual(gate.up(8, false), { deliver: false, x: null, y: null });
});

test('untracked final Android ACTION_UP closes admission (197 pc 0xb0)', () => {
  const gate = createGestureGate();
  gate.down(7, 10, 20, true); gate.down(8, 30, 40, false); gate.down(9, 50, 60, false);
  gate.up(7, false); gate.up(8, false);
  assert.equal(gate.up(9, true).deliver, false);
  assert.equal(gate.accepting, false);
  assert.equal(gate.down(10, 70, 80, false).admitted, false);
});
});

// --- tests/p3-perf-benchmarks.test.js ---
await __suiteDescribe("p3-perf-benchmarks", async () => {
/**
 * Phase 3 Wave A performance budgets & ARM/JS bit-exact parity benchmarks.
 *
 * Verifies:
 *  - Pack 4 `decodeChildToRgba` (400x240) bit-exact parity + <= 0.50 ms warm avg
 *  - Shared `decodeImageRgba` (1280x768) bit-exact parity + <= 1.50 ms warm avg
 *  - Shared `lzma.js` real Pack 6 `image46.png` (9 LZMA leaves, 44 MB) <= 600 ms
 *    + BUG-08 (EOS/bounds) & BUG-25 (lc > 0 prevByte litState)
 *  - Pack 1 `SCREEN5_LUT` 5-bit green LSB truncation + Pack 1 & Pack 2 idle HUD
 *    `getImageData <= 1` per frame with bit-exact pixel parity
 *  - Pack 3 `dmBoxBlurLCD` 2D SAT bit-exact parity vs naive O(W*H*k^2) reference
 *  - Pack 4 `Fb565.drawRegionScaled` & `drawRegionRotateScaled` table-blend guard
 *  - Pack 5 (`P5-C19` cross-block fallthrough + `byAtIdx`) & Pack 6 (`byAt`) VM parity
 *  - `server/save-api.js` O(delta) UTF-8 byte-quota parity without fetching untouched values
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');

function makeLcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s;
  };
}

function makePixelCanvas(w, h) {
  const pixels = new Uint8ClampedArray(w * h * 4);
  const canvas = { width: w, height: h, pixels, getImageDataCalls: 0, putImageDataCalls: 0 };
  const ctx = {
    canvas,
    fillStyle: '#000000',
    globalAlpha: 1,
    imageSmoothingEnabled: false,
    save() {},
    restore() {},
    clearRect(x, y, rw, rh) {
      const x0 = Math.max(0, Math.trunc(x));
      const y0 = Math.max(0, Math.trunc(y));
      const x1 = Math.min(w, Math.trunc(x + rw));
      const y1 = Math.min(h, Math.trunc(y + rh));
      for (let yy = y0; yy < y1; yy += 1) {
        pixels.fill(0, (yy * w + x0) * 4, (yy * w + x1) * 4);
      }
    },
    fillRect(x, y, rw, rh) {
      let r = 0; let g = 0; let b = 0;
      const m = /^#([0-9a-f]{6})$/i.exec(this.fillStyle);
      if (m) {
        const hex = parseInt(m[1], 16);
        r = (hex >> 16) & 0xff;
        g = (hex >> 8) & 0xff;
        b = hex & 0xff;
      } else {
        const rgb = /^rgb\(\s*(\d+),\s*(\d+),\s*(\d+)\s*\)$/i.exec(this.fillStyle);
        if (rgb) {
          r = Number(rgb[1]); g = Number(rgb[2]); b = Number(rgb[3]);
        }
      }
      const x0 = Math.max(0, Math.trunc(x));
      const y0 = Math.max(0, Math.trunc(y));
      const x1 = Math.min(w, Math.trunc(x + rw));
      const y1 = Math.min(h, Math.trunc(y + rh));
      for (let yy = y0; yy < y1; yy += 1) {
        for (let xx = x0; xx < x1; xx += 1) {
          const o = (yy * w + xx) * 4;
          pixels[o] = r; pixels[o + 1] = g; pixels[o + 2] = b; pixels[o + 3] = 255;
        }
      }
    },
    getImageData(x, y, rw, rh) {
      canvas.getImageDataCalls += 1;
      const sx = Math.trunc(x);
      const sy = Math.trunc(y);
      const sw = Math.trunc(rw);
      const sh = Math.trunc(rh);
      const out = new Uint8ClampedArray(sw * sh * 4);
      for (let yy = 0; yy < sh; yy += 1) {
        const srcY = sy + yy;
        if (srcY < 0 || srcY >= h) continue;
        for (let xx = 0; xx < sw; xx += 1) {
          const srcX = sx + xx;
          if (srcX < 0 || srcX >= w) continue;
          const si = (srcY * w + srcX) * 4;
          const di = (yy * sw + xx) * 4;
          out[di] = pixels[si];
          out[di + 1] = pixels[si + 1];
          out[di + 2] = pixels[si + 2];
          out[di + 3] = pixels[si + 3];
        }
      }
      return { width: sw, height: sh, data: out };
    },
    putImageData(img, x, y) {
      canvas.putImageDataCalls += 1;
      const dx = Math.trunc(x);
      const dy = Math.trunc(y);
      const sw = img.width;
      const sh = img.height;
      const src = img.data;
      for (let yy = 0; yy < sh; yy += 1) {
        const dstY = dy + yy;
        if (dstY < 0 || dstY >= h) continue;
        for (let xx = 0; xx < sw; xx += 1) {
          const dstX = dx + xx;
          if (dstX < 0 || dstX >= w) continue;
          const si = (yy * sw + xx) * 4;
          const di = (dstY * w + dstX) * 4;
          pixels[di] = src[si];
          pixels[di + 1] = src[si + 1];
          pixels[di + 2] = src[si + 2];
          pixels[di + 3] = src[si + 3];
        }
      }
    },
    drawImage() {},
  };
  canvas.getContext = () => ctx;
  return { canvas, ctx };
}

test('PERF-05: decodeChildToRgba 400x240 bit-exact parity (8bpp/4bpp/multi-key/mirror) and <= 0.50 ms warm avg', (t) => {
  const rng = makeLcg(0x400240);
  const w = 400;
  const h = 240;
  const palette8 = new Uint16Array(256);
  for (let i = 0; i < 256; i += 1) palette8[i] = rng() & 0xffff;
  // Multi-key 0xF81F magenta slots
  palette8[0] = TRANSPARENT_KEY_565;
  palette8[77] = TRANSPARENT_KEY_565;
  palette8[200] = TRANSPARENT_KEY_565;
  const pixels8 = new Uint8Array(w * h);
  for (let i = 0; i < pixels8.length; i += 1) pixels8[i] = rng() & 0xff;
  const child8 = { kind: 'gbmA', w, h, stride: w, bpp: 8, palette: palette8, pixelBytes: pixels8 };

  const refDecode = (child, mirror) => {
    const out = new Uint8ClampedArray(child.w * child.h * 4);
    for (let y = 0; y < child.h; y += 1) {
      for (let x = 0; x < child.w; x += 1) {
        const sx = mirror ? child.w - 1 - x : x;
        const idx = child.bpp === 4
          ? ((child.pixelBytes[y * child.stride + (sx >> 1)] >> ((sx & 1) ? 0 : 4)) & 0x0f)
          : child.pixelBytes[y * child.stride + sx];
        const v = child.palette[idx] ?? 0;
        if (v !== TRANSPARENT_KEY_565) {
          const r5 = (v >> 11) & 0x1f;
          const g6 = (v >> 5) & 0x3f;
          const b5 = v & 0x1f;
          const o = (y * child.w + x) * 4;
          out[o] = (r5 << 3) | (r5 >> 2);
          out[o + 1] = (g6 << 2) | (g6 >> 4);
          out[o + 2] = (b5 << 3) | (b5 >> 2);
          out[o + 3] = 255;
        }
      }
    }
    return out;
  };

  // Parity checks: 8bpp normal & mirrored
  assert.deepEqual(decodeChildToRgba(child8, { mirror: false }), refDecode(child8, false));
  assert.deepEqual(decodeChildToRgba(child8, { mirror: true }), refDecode(child8, true));

  // Parity checks: 4bpp normal & mirrored
  const palette4 = new Uint16Array(16);
  for (let i = 0; i < 16; i += 1) palette4[i] = rng() & 0xffff;
  palette4[0] = TRANSPARENT_KEY_565;
  palette4[9] = TRANSPARENT_KEY_565;
  const pixels4 = new Uint8Array((w >> 1) * h);
  for (let i = 0; i < pixels4.length; i += 1) pixels4[i] = rng() & 0xff;
  const child4 = { kind: 'gbmB', w, h, stride: w >> 1, bpp: 4, palette: palette4, pixelBytes: pixels4 };
  assert.deepEqual(decodeChildToRgba(child4, { mirror: false }), refDecode(child4, false));
  assert.deepEqual(decodeChildToRgba(child4, { mirror: true }), refDecode(child4, true));

  // Warm performance budget: <= 0.50 ms
  for (let i = 0; i < 15; i += 1) decodeChildToRgba(child8);
  const runs = 50;
  const t0 = performance.now();
  for (let i = 0; i < runs; i += 1) decodeChildToRgba(child8);
  const avgMs = (performance.now() - t0) / runs;
  t.diagnostic(`decodeChildToRgba(400x240 8bpp) warm avg = ${avgMs.toFixed(4)} ms (budget <= 0.50 ms)`);
  assert.ok(avgMs <= 0.50, `decodeChildToRgba warm avg ${avgMs.toFixed(4)} ms exceeded 0.50 ms budget`);
});

test('PERF-17: decodeImageRgba 1280x768 bit-exact parity over all 65536 RGB565 words and <= 1.50 ms warm avg', (t) => {
  // Exactness over all 65,536 16-bit RGB565 values
  const allWords = new Uint8Array(65536 * 2);
  const dv = new DataView(allWords.buffer);
  for (let w = 0; w < 65536; w += 1) dv.setUint16(w * 2, w, true);
  const gotKeyed = decodeImageRgba({ w: 256, h: 256, format: 1, flags: FTT_IMGFLAG_TRANSPARENT }, allWords).rgba;
  const gotOpaque = decodeImageRgba({ w: 256, h: 256, format: 1, flags: 0 }, allWords).rgba;
  for (let w = 0; w < 65536; w += 1) {
    const o = w * 4;
    const r = Math.round(((w >> 11) & 0x1f) * 255 / 31);
    const g = Math.round(((w >> 5) & 0x3f) * 255 / 63);
    const b = Math.round((w & 0x1f) * 255 / 31);
    assert.equal(gotOpaque[o], r);
    assert.equal(gotOpaque[o + 1], g);
    assert.equal(gotOpaque[o + 2], b);
    assert.equal(gotOpaque[o + 3], 255);
    assert.equal(gotKeyed[o], r);
    assert.equal(gotKeyed[o + 1], g);
    assert.equal(gotKeyed[o + 2], b);
    assert.equal(gotKeyed[o + 3], w === 0xf81f ? 0 : 255);
  }

  // Warm 1280x768 benchmark: <= 1.50 ms
  const W = 1280;
  const H = 768;
  const frameBytes = new Uint8Array(W * H * 2);
  const fdv = new DataView(frameBytes.buffer);
  const rng = makeLcg(0x1280768);
  for (let i = 0; i < W * H; i += 1) fdv.setUint16(i * 2, (i & 31) === 0 ? 0xf81f : (rng() & 0xffff), true);
  const imgHd = { w: W, h: H, format: 1, flags: FTT_IMGFLAG_TRANSPARENT };

  for (let i = 0; i < 8; i += 1) decodeImageRgba(imgHd, frameBytes);
  const runs = 25;
  const t0 = performance.now();
  for (let i = 0; i < runs; i += 1) decodeImageRgba(imgHd, frameBytes);
  const avgMs = (performance.now() - t0) / runs;
  t.diagnostic(`decodeImageRgba(1280x768 keyed RGB565) warm avg = ${avgMs.toFixed(4)} ms (budget <= 1.50 ms)`);
  assert.ok(avgMs <= 1.50, `decodeImageRgba warm avg ${avgMs.toFixed(4)} ms exceeded 1.50 ms budget`);
});

test('PERF-08/HP-3: lzma.js real Pack 6 image46.png <= 600 ms plus BUG-08 & BUG-25 guards', (t) => {
  const containerPath = path.join(ROOT, 'public/assets6/containers/image46.png');
  assert.ok(fs.existsSync(containerPath), `expected staged Pack 6 container at ${containerPath}`);
  const raw = new Uint8Array(fs.readFileSync(containerPath));
  const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);

  // Collect all LZMA leaves (codec 6) in the FTT chunk tree
  const leaves = [];
  const walk = (at) => {
    if (raw[at] === 1) {
      const lo = dv.getUint32(at + 4, true);
      const hi = dv.getUint32(at + 8, true);
      const codec = lo & 0x7f;
      const csize = lo >>> 8;
      if (codec === 6) {
        leaves.push({ payload: raw.subarray(at + 12, at + 12 + csize), claimed: hi });
      }
      return;
    }
    const count = (dv.getUint32(at, true) >>> 16) & 0xffff;
    const base = at + 4 + count * 4;
    for (let i = 0; i < count; i += 1) {
      walk(base + dv.getUint32(at + 4 + i * 4, true));
    }
  };
  walk(12);
  assert.ok(leaves.length > 0, 'image46.png must contain LZMA leaves');

  // Verify BUG-25: Pack 6 leaves include lc=3 streams; warm up on smallest leaf for JIT stability
  const sortedBySize = [...leaves].sort((a, b) => a.payload.length - b.payload.length);
  const warmDecoded = decompressLzmaAlone(sortedBySize[0].payload);
  assert.ok(warmDecoded.length > 0);

  const t0 = performance.now();
  let totalOut = 0;
  for (const leaf of leaves) {
    const out = decompressLzmaAlone(leaf.payload);
    assert.ok(out.length <= leaf.claimed, `decoded ${out.length} > claimed ${leaf.claimed}`);
    totalOut += out.length;
  }
  const elapsedMs = performance.now() - t0;
  t.diagnostic(`lzma.js image46.png (${leaves.length} leaves, ${(totalOut / 1048576).toFixed(2)} MiB) = ${elapsedMs.toFixed(2)} ms (budget <= 600 ms)`);
  assert.equal(totalOut, 44033164, 'image46.png exact decompressed byte count');
  assert.ok(elapsedMs <= 600, `lzma.js image46.png took ${elapsedMs.toFixed(2)} ms (budget <= 600 ms)`);

  // BUG-08: unknown-size (0xFFFFFFFFFFFFFFFF) truncated stream must fail closed with LzmaError
  const badUnknown = new Uint8Array(18);
  badUnknown[0] = 0x5d; // lc=3, lp=0, pb=2
  badUnknown[1] = 0x00; badUnknown[2] = 0x10; badUnknown[3] = 0x00; badUnknown[4] = 0x00; // dict 4096
  badUnknown.fill(0xff, 5, 13); // unknown unpack size
  badUnknown[13] = 0x00; // valid range coder leading byte, then truncated payload
  assert.throws(() => decompressLzmaAlone(badUnknown), (e) => e instanceof PackError && e.code === 'LZMA_ERROR');
});

test('PERF-02/PERF-03/PERF-04: SCREEN5_LUT 5-bit green drop + Pack 1 & Pack 2 idle HUD <= 1 getImageData with bit-exact parity', (t) => {
  // 1) Exhaustive SCREEN5_LUT 32x32 parity (ARM lsl #3 5-bit channel table)
  for (let s = 0; s < 32; s += 1) {
    for (let d = 0; d < 32; d += 1) {
      const out5 = 31 - Math.trunc(((31 - s) * (31 - d)) / 31);
      assert.equal(SCREEN5_LUT[(s << 5) | d], out5 << 3);
    }
  }
  // Verify 5-bit green LSB drop on odd green values
  const buf = new Uint8ClampedArray([0, 0x04, 0, 255]); // dst green = 4 -> g5 = 0
  const src = { width: 1, height: 1, data: new Uint8ClampedArray([0, 0x04, 0, 255]) }; // src green = 4 -> g5 = 0
  blendNativeScreenImageClipInBuffer(buf, 0, 0, 1, 1, src, 0, 0, { x: 0, y: 0, w: 1, h: 1 });
  assert.equal(buf[1], 0, '5-bit green truncation drops low 3 bits before SCREEN5_LUT');

  // 2) Pack 1 idle HUD: batched (<= 1 getImageData) vs unbatched reference pixel parity
  const rng = makeLcg(0x111111);
  const seed = new Uint8ClampedArray(240 * 400 * 4);
  for (let i = 0; i < seed.length; i += 4) {
    seed[i] = rng() & 0xff;
    seed[i + 1] = rng() & 0xff;
    seed[i + 2] = rng() & 0xff;
    seed[i + 3] = 255;
  }
  const touchSurf = makePixelCanvas(180, 16);
  for (let i = 0; i < touchSurf.canvas.pixels.length; i += 4) {
    const opaque = (rng() & 3) !== 0;
    touchSurf.canvas.pixels[i] = rng() & 0xff;
    touchSurf.canvas.pixels[i + 1] = rng() & 0xff;
    touchSurf.canvas.pixels[i + 2] = rng() & 0xff;
    touchSurf.canvas.pixels[i + 3] = opaque ? 255 : 0;
  }
  const uiStub = Array.from({ length: 20 }, () => ({ width: 24, height: 12 }));

  const p1Batched = makePixelCanvas(240, 400);
  p1Batched.canvas.pixels.set(seed);
  const rBatched = new Renderer(p1Batched.canvas);
  rBatched.paintHudFullBottom(uiStub, touchSurf.canvas);

  const p1Ref = makePixelCanvas(240, 400);
  p1Ref.canvas.pixels.set(seed);
  const rRef = new Renderer(p1Ref.canvas);
  // Force unbatched legacy path to compare exact pixels
  rRef.paintHudBacking = (...args) => Renderer.prototype.paintHudBacking.apply(rRef, args);
  rRef.paintHudFullBottom(uiStub, touchSurf.canvas);

  t.diagnostic(`Pack 1 idle HUD getImageData calls: batched=${p1Batched.canvas.getImageDataCalls}, unbatched=${p1Ref.canvas.getImageDataCalls}`);
  assert.ok(p1Batched.canvas.getImageDataCalls <= 1, `Pack 1 HUD expected <= 1 getImageData, got ${p1Batched.canvas.getImageDataCalls}`);
  assert.ok(p1Ref.canvas.getImageDataCalls > 1, 'unbatched reference must use multiple getImageData calls');
  assert.deepEqual(p1Batched.canvas.pixels, p1Ref.canvas.pixels, 'Pack 1 batched HUD must be bit-identical to unbatched path');

  // 3) Pack 2 idle HUD: batched (<= 1 getImageData) vs unbatched reference pixel parity
  const p2Batched = makePixelCanvas(240, 400);
  p2Batched.canvas.pixels.set(seed);
  const r2Batched = new Renderer(p2Batched.canvas);
  r2Batched.paintRoP2Band(uiStub, { icons: true, bars: true });

  const p2Ref = makePixelCanvas(240, 400);
  p2Ref.canvas.pixels.set(seed);
  const fill = ROP2_HUD_DESCRIPTOR.bandFill;
  const row = ROP2_HUD_DESCRIPTOR.quickRow;
  const b = row.backing;
  dmFillRectAlphaRGB(p2Ref.ctx, fill.x, fill.y, fill.w, fill.h, Math.round(fill.alpha * 100), fill.rgb);
  for (let k = 0; k < row.count; k += 1) {
    const x = row.x0 + row.pitch * k;
    dmFillRoundRectRGB(p2Ref.ctx, x + b.dx, row.y + b.dy, b.size, b.size, b.radius, Math.round(b.alpha * 100), b.rgb);
  }
  t.diagnostic(`Pack 2 idle HUD getImageData calls: batched=${p2Batched.canvas.getImageDataCalls}, unbatched=${p2Ref.canvas.getImageDataCalls}`);
  assert.ok(p2Batched.canvas.getImageDataCalls <= 1, `Pack 2 HUD expected <= 1 getImageData, got ${p2Batched.canvas.getImageDataCalls}`);
  assert.deepEqual(p2Batched.canvas.pixels, p2Ref.canvas.pixels, 'Pack 2 batched HUD must be bit-identical to unbatched path');
});

test('PERF-11: Pack 3 dmBoxBlurLCD 2D SAT bit-exact parity vs naive O(W*H*k^2) reference', (t) => {
  const W = 240;
  const H = 400;
  const rng = makeLcg(0x333333);
  const src = new Uint16Array(W * H);
  for (let i = 0; i < src.length; i += 1) src[i] = rng() & 0xffff;

  const naiveBoxBlur = (input, n) => {
    const k = (n | 0) < 2 ? 2 : (n | 0);
    const out = new Uint16Array(W * H);
    for (let y = 0; y < H; y += 1) {
      const y0 = y > 0 ? y - 1 : 0;
      const y1 = Math.min(H, y - 1 + k);
      for (let x = 0; x < W; x += 1) {
        const x0 = x > 0 ? x - 1 : 0;
        const x1 = Math.min(W, x - 1 + k);
        let sr = 0; let sg = 0; let sb = 0; let c = 0;
        for (let yy = y0; yy < y1; yy += 1) {
          const row = yy * W;
          for (let xx = x0; xx < x1; xx += 1) {
            const p = input[row + xx];
            sr += p >> 11;
            sg += (p >> 5) & 0x3f;
            sb += p & 0x1f;
            c += 1;
          }
        }
        const qr = Math.trunc(sr / c);
        const qg = Math.trunc(sg / c);
        const qb = Math.trunc(sb / c);
        out[y * W + x] = ((qr << 11) | ((qg << 5) & 0x7e0) | (qb & 0x1f)) & 0xffff;
      }
    }
    return out;
  };

  for (const k of [2, 5, 9]) {
    const fb = rop3ArrayFb565(W, H, new Uint16Array(src));
    const t0 = performance.now();
    const res = dmBoxBlurLCD(fb, k);
    const ms = performance.now() - t0;
    assert.equal(res, 'exact');
    const ref = naiveBoxBlur(src, k);
    assert.deepEqual(fb.data, ref, `dmBoxBlurLCD(k=${k}) must be bit-identical to naive reference`);
    t.diagnostic(`dmBoxBlurLCD(240x400, k=${k}) = ${ms.toFixed(3)} ms`);
  }
});

test('PERF-07: Pack 4 drawRegionScaled & drawRegionRotateScaled preserve table-blend green LSB drop guard', () => {
  const palette = [0xf81f, 0xffff, 0x0020, 0x8430];
  const pixelsB64 = Buffer.from([1, 2, 3, 1]).toString('base64');
  const img = prepareImage({ w: 2, h: 2, stride: 2, bpp: 8, palette, pixelsB64 });

  const fbScaled = new Fb565(16, 16);
  fbScaled.data.fill(0x1234);
  fbScaled.alpha = 0xff;
  fbScaled.blendMode = 0;
  fbScaled.drawRegionScaled(img, 0, 0, 2, 2, 0, 2, 2, 200, 200, 0);
  // Source pixel 0xFFFF has G6=63 (odd); table blend MUST drop green LSB -> 0xFFDF!
  assert.equal(fbScaled.data[2 * 16 + 2], fbScaled.blend(0xffff, 0x1234));
  assert.equal(fbScaled.data[2 * 16 + 2], 0xffdf, 'drawRegionScaled must NOT take 0xff00 plain-copy shortcut');
  // Source pixel 0x0020 has G6=1 (odd); table blend MUST drop green LSB -> 0x0000!
  assert.equal(fbScaled.data[2 * 16 + 4], fbScaled.blend(0x0020, 0x1234));
  assert.equal(fbScaled.data[2 * 16 + 4], 0x0000);

  const fbRotScaled = new Fb565(16, 16);
  fbRotScaled.data.fill(0x1234);
  fbRotScaled.alpha = 0xff;
  fbRotScaled.blendMode = 0;
  fbRotScaled.drawRegionRotateScaled(img, 0, 0, 2, 2, 0, 8, 8, 200, 200, 0);
  // Every written non-background pixel must have even green (bit 5 === 0)
  let wrote = 0;
  for (let i = 0; i < fbRotScaled.data.length; i += 1) {
    if (fbRotScaled.data[i] !== 0x1234) {
      wrote += 1;
      assert.equal(fbRotScaled.data[i] & 0x0020, 0, 'drawRegionRotateScaled must preserve green LSB truncation');
    }
  }
  assert.ok(wrote > 0, 'drawRegionRotateScaled must write pixels');
});

test('PERF-13/PERF-14: Pack 5 VM (P5-C19 fallthrough + byAtIdx) & Pack 6 VM (byAt) branch/goto parity', () => {
  // 1) Pack 5 synthetic chunk: scriptIf(false -> else), scriptGoto(forward + backward), and P5-C19 cross-block fallthrough
  const u16le = (v) => [v & 0xff, (v >> 8) & 0xff];
  const u32le = (v) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff];
  const WW = { u8: 1, i8: 1, u16: 2, i16: 2, u32: 4 };
  const minFwd = (op) => {
    let m = 0;
    for (const [w, off] of (ROP5_OPCODES[op].av ?? [])) m = Math.max(m, off + WW[w] - 8);
    return m;
  };
  const buildRop5Chunk = (blocks) => {
    const out = [];
    let prevFwd = -1;
    const push = (op, arg, f4 = 0, f5 = 0, f6 = 0, argc = 0) => {
      const fwd = arg.length;
      const bwd = prevFwd < 0 ? 0 : prevFwd;
      out.push(op & 0xff, (op >> 8) & 0xff, fwd, bwd, f4, f5, f6, argc, ...arg);
      prevFwd = fwd;
    };
    for (const b of blocks) {
      push(1, u32le(b.id), 0, 0, 0, 1);
      for (const c of b.cmds) {
        const arg = [...(c.args ?? [])];
        while (arg.length < minFwd(c.op)) arg.push(0);
        push(c.op, arg, c.f4 ?? 0, c.f5 ?? 0, c.f6 ?? 0, c.argc ?? Math.max(0, ROP5_OPCODES[c.op].argc));
      }
    }
    return { bytes: new Uint8Array(out), bank: out.length, count: blocks.length };
  };
  const smeta = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/rop5-script/streams.json'), 'utf8'));
  const sbin = fs.readFileSync(path.join(ROOT, 'tests/fixtures/rop5-script/streams.bin'));
  const c1Meta = smeta[1];
  const chunks5 = new Map([
    [1, { bytes: sbin.subarray(c1Meta.streamOff, c1Meta.streamOff + c1Meta.streamLen), bank: c1Meta.bank, count: c1Meta.hdrB }],
    // Chunk 3 serves block range [1500..]; build two consecutive blocks where block 1500 has NO End (P5-C19 fallthrough!)
    [3, buildRop5Chunk([
      {
        id: 1500,
        cmds: [
          // op22: global[0] = 1 (assign subop = 39)
          { op: 22, args: [...u16le(0), ...u16le(39), ...u32le(1)] },
          // op10 (ScriptIfCompare): id=7, 1 == 2 (false) -> jump to op6 else(7)
          { op: 10, args: [...u16le(7), ...u16le(1), ...u16le(0), ...u16le(2)] },
          // skipped branch: global[0] = 99
          { op: 22, args: [...u16le(0), ...u16le(39), ...u32le(99)] },
          // op6 (Else id=7)
          { op: 6, args: u16le(7) },
          // taken branch: global[1] = 42
          { op: 22, args: [...u16le(1), ...u16le(39), ...u32le(42)] },
          // op7 (EndIf id=7)
          { op: 7, args: u16le(7) },
          // op16 (Goto forward dir=0, label=3) -> jumps over global[1]=88 to op17(3)
          { op: 16, args: [0, 3] },
          { op: 22, args: [...u16le(1), ...u16le(39), ...u32le(88)] },
          { op: 17, args: [3] },
          // NO op26 End! Falls through into block 1501 per P5-C19!
        ],
      },
      {
        id: 1501,
        cmds: [
          // global[2] = 77 (reached only via P5-C19 fallthrough!)
          { op: 22, args: [...u16le(2), ...u16le(39), ...u32le(77)] },
          { op: 26, args: [] },
        ],
      },
    ])],
  ]);
  const s5 = createRoP5Session({ chunks: chunks5 });
  s5.fireBlock(1500);
  s5.tick(0);
  assert.equal(s5.readVar(0, 0), 1, 'Pack 5 if-false branch skipped');
  assert.equal(s5.readVar(0, 1), 42, 'Pack 5 else branch ran and goto skipped overwrite');
  assert.equal(s5.readVar(0, 2), 77, 'Pack 5 P5-C19 cross-block fallthrough preserved');

  // 2) Pack 6 real staged script000.png VM execution with byAt O(1) lookup
  const blob6 = path.join(ROOT, 'public/assets6/blobs/script000.png/container.bin');
  assert.ok(fs.existsSync(blob6), `expected staged Pack 6 script000 at ${blob6}`);
  const parsed6 = parseRoP6ScriptFile(new Uint8Array(fs.readFileSync(blob6)), { decompress: decompressLzmaAlone });
  const chunks6 = rop6ChunksFromDecode(parsed6);
  const s6 = createRoP6Session({ chunks: chunks6 });
  s6.fireBlock(1);
  const st6 = s6.tick(0);
  assert.equal(st6.refusal ?? null, null, 'Pack 6 real boot block executes cleanly with byAt O(1) index');
  assert.ok(s6.executed().size > 0, 'Pack 6 VM dispatched opcodes');
});

test('server/save-api.js: O(delta) UTF-8 byte-quota parity and zero full-value scans on PUT', async (t) => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  sqlite.exec('PRAGMA foreign_keys = ON');
  sqlite.exec(fs.readFileSync(path.join(ROOT, 'server/migrations/0000_cloud_saves.sql'), 'utf8'));

  const executedSelects = [];
  const returnedRowKeys = new Set();
  const db = {
    prepare(sql) {
      return {
        sql,
        values: [],
        bind(...values) { this.values = values; return this; },
        async all() {
          executedSelects.push(sql);
          const rows = sqlite.prepare(sql).all(...this.values);
          for (const row of rows) for (const k of Object.keys(row)) returnedRowKeys.add(k);
          return { success: true, results: rows };
        },
      };
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results = statements.map((st) => ({
          success: true,
          meta: { changes: Number(sqlite.prepare(st.sql).run(...st.values).changes) },
        }));
        sqlite.exec('COMMIT');
        return results;
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
    },
  };

  const ORIGIN = 'https://roomofprey.example';
  const put = (changes, baseRevision) => handleSaveApi(new Request(`${ORIGIN}/api/saves`, {
    method: 'PUT',
    headers: {
      'oai-authenticated-user-id': 'quota-user',
      'oai-authenticated-user-email': 'quota@example.com',
      'X-Save-User-Id': 'quota-user',
      Origin: ORIGIN,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ baseRevision, changes }),
  }), { DB: db });

  // Fill near exact 16 MiB boundary using multi-byte UTF-8 values ('한' = 3 B, '😀' = 4 B)
  const enc = new TextEncoder();
  const unit = '한😀a'; // 3 + 4 + 1 = 8 UTF-8 bytes
  const chunk = unit.repeat(128 * 1024); // exactly 1 MiB (1,048,576 bytes)
  assert.equal(enc.encode(chunk).byteLength, 1024 * 1024);

  let rev = 0;
  let expectedBytes = 0;
  for (let i = 0; i < 15; i += 1) {
    const key = `roomofprey5.b.${i}`;
    const res = await put({ [key]: chunk }, rev);
    assert.equal(res.status, 200);
    rev += 1;
    expectedBytes += enc.encode(key).byteLength + enc.encode(chunk).byteLength;
  }

  // Assert PUT queries never fetch raw `value` strings (only metadata byte lengths)
  assert.ok(executedSelects.length > 0);
  assert.equal(returnedRowKeys.has('value'), false, 'PUT quota query must not return raw value column');
  for (const sql of executedSelects) {
    assert.match(sql, /LENGTH\(CAST\(e\.value AS BLOB\)\)/i);
    assert.doesNotMatch(sql, /SELECT[\s\S]*,\s*e\.value\s*(?:,|\bFROM\b)/i);
  }

  // Fill up to EXACT SAVE_API_LIMITS.totalBytes
  const lastKey = 'roomofprey5.b.15';
  const remaining = SAVE_API_LIMITS.totalBytes - expectedBytes - enc.encode(lastKey).byteLength;
  assert.ok(remaining > 0 && remaining <= SAVE_API_LIMITS.valueBytes);

  // 1 byte over limit -> 413
  assert.equal((await put({ [lastKey]: 'z'.repeat(remaining + 1) }, rev)).status, 413);
  // Exact limit -> 200
  assert.equal((await put({ [lastKey]: 'z'.repeat(remaining) }, rev)).status, 200);
  rev += 1;
  // Adding 1 more key -> 413
  assert.equal((await put({ 'roomofprey.profile': 'x' }, rev)).status, 413);
  // Simultaneous delete + add fitting in freed space -> 200
  assert.equal((await put({ 'roomofprey5.b.0': null, 'roomofprey.profile': '한글ok' }, rev)).status, 200);
});
});
