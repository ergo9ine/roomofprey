import test from 'node:test';
import assert from 'node:assert/strict';
import { mountAccountPanel } from '../src/ui/account.js';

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
