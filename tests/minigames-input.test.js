/** Bounded ID0 native input + cancellation regressions (session + view). */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createMiniGame } from '../src/minigames/index.js';
import { wallMove, wallKeyAction } from '../src/minigames/input.js';
import { mountMiniGame } from '../src/minigames/view.js';

/* ---- session boundary ---- */

const interact = (s) => {
  s.dispatch({ type: 'confirm' });
  assert.equal(s.snapshot().popup, -1);
  return s;
};

describe('minigame0 input: session confirm-hit + exit no-op', () => {
  it('instructions confirm enters play without a wall hit', () => {
    const s = createMiniGame(0);
    s.dispatch({ type: 'confirm' });
    assert.equal(s.snapshot().popup, -1);
    assert.deepEqual(s.snapshot().counters, [0, 0, 0, 0, 0, 0]);
  });

  it('active confirm hits the selected region exactly once', () => {
    const s = interact(createMiniGame(0));
    s.dispatch({ type: 'select', index: 3 });
    s.dispatch({ type: 'confirm' });
    assert.deepEqual(s.snapshot().counters, [0, 0, 0, 1, 0, 0]);
    assert.equal(s.snapshot().selected, 3);
    assert.equal(s.snapshot().popup, -1);
  });

  it('confirm-hit respects the 15 cap and needs all six', () => {
    const s = interact(createMiniGame(0));
    for (let r = 0; r < 6; r += 1) {
      s.dispatch({ type: 'select', index: r });
      for (let i = 0; i < 15; i += 1) s.dispatch({ type: 'confirm' });
    }
    assert.equal(s.snapshot().popup, 2);
    // Extra confirms after success acknowledge once, then complete.
    s.dispatch({ type: 'confirm' });
    assert.equal(s.takeResult().outcome, 'success');
  });

  it('five at 15 plus one at 14 stays in interaction', () => {
    const s = interact(createMiniGame(0));
    for (let r = 0; r < 6; r += 1) {
      const n = r === 5 ? 14 : 15;
      for (let i = 0; i < n; i += 1) s.dispatch({ type: 'hit', index: r });
    }
    assert.equal(s.snapshot().popup, -1);
  });

  it('active exit is a native no-op: no result/counter/timer change', () => {
    const s = interact(createMiniGame(0));
    s.dispatch({ type: 'hit', index: 1 });
    const before = s.snapshot();
    assert.equal(s.isTimerRunning(), true);
    s.dispatch({ type: 'exit' });
    const after = s.snapshot();
    assert.deepEqual(after.counters, before.counters);
    assert.equal(after.popup, -1);
    assert.equal(after.selected, before.selected);
    assert.equal(s.peekResult(), null);
    assert.equal(s.isTimerRunning(), true);
  });

  it('result confirm acknowledges once; exit outside interaction throws', () => {
    const s = interact(createMiniGame(0));
    for (let r = 0; r < 6; r += 1) {
      for (let i = 0; i < 15; i += 1) s.dispatch({ type: 'hit', index: r });
    }
    assert.equal(s.snapshot().popup, 2);
    s.dispatch({ type: 'confirm' });
    assert.equal(s.takeResult().outcome, 'success');
    const t = createMiniGame(0);
    assert.throws(() => t.dispatch({ type: 'exit' }), /interaction/);
  });
});

/* ---- pure key helper ---- */

describe('minigame0 input: wall key mapping + 2x3 bounds', () => {
  it('arrows and 2/4/6/8 map to moves; Enter/Space/5 to confirm; Escape to cancel', () => {
    assert.deepEqual(wallKeyAction({ key: 'ArrowUp' }), { kind: 'move', direction: 'up', allowRepeat: true });
    assert.deepEqual(wallKeyAction({ key: 'ArrowDown' }), { kind: 'move', direction: 'down', allowRepeat: true });
    assert.deepEqual(wallKeyAction({ key: 'ArrowLeft' }), { kind: 'move', direction: 'left', allowRepeat: true });
    // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
    assert.equal(wallKeyAction({ key: '2' }).direction, 'down');
    assert.equal(wallKeyAction({ key: '8' }).direction, 'up');
    assert.equal(wallKeyAction({ key: '4' }).direction, 'left');
    assert.equal(wallKeyAction({ key: '6' }).direction, 'right');
    assert.equal(wallKeyAction({ code: 'Numpad2' }).direction, 'down');
    assert.equal(wallKeyAction({ code: 'Numpad8' }).direction, 'up');
    assert.equal(wallKeyAction({ code: 'Digit5' }).kind, 'confirm');
    assert.equal(wallKeyAction({ key: '5' }).kind, 'confirm');
    assert.equal(wallKeyAction({ key: 'Enter' }).kind, 'confirm');
    assert.equal(wallKeyAction({ key: ' ' }).kind, 'confirm');
    assert.equal(wallKeyAction({ key: 'Escape' }).kind, 'cancel');
  });

  it('2x3 selection clamps with no wrap', () => {
    assert.equal(wallMove(0, 'up'), 0);
    assert.equal(wallMove(0, 'left'), 0);
    assert.equal(wallMove(0, 'right'), 1);
    assert.equal(wallMove(0, 'down'), 2);
    assert.equal(wallMove(1, 'right'), 1);
    assert.equal(wallMove(1, 'down'), 3);
    assert.equal(wallMove(4, 'down'), 4);
    assert.equal(wallMove(5, 'down'), 5);
    assert.equal(wallMove(5, 'right'), 5);
    assert.equal(wallMove(4, 'up'), 2);
    assert.equal(wallMove(3, 'left'), 2);
  });

  it('IME/editable/modifier guards stay typing', () => {
    assert.equal(wallKeyAction({ key: '5', isComposing: true }), null);
    assert.equal(wallKeyAction({ key: '5', ctrlKey: true }), null);
    assert.equal(wallKeyAction({ key: '5', metaKey: true }), null);
    assert.equal(wallKeyAction({ key: '5', altKey: true }), null);
    assert.equal(wallKeyAction({ key: '5', target: { tagName: 'INPUT' } }), null);
    assert.equal(wallKeyAction({ key: '5', target: { tagName: 'TEXTAREA' } }), null);
    assert.equal(wallKeyAction({ key: 'ArrowUp', target: { isContentEditable: true } }), null);
  });
});

/* ---- mounted view keyboard (extended DOM double) ---- */

const docState = { capture: null };

class El {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.nodeType = 1;
    this.className = '';
    this.textContent = '';
    this.style = {};
    this.children = [];
    this._parent = null;
    this._listeners = [];
    this._attrs = new Map();
    this.disabled = false;
    this.type = '';
    this._html = '';
  }
  get parentNode() { return this._parent; }
  set innerHTML(v) {
    this._html = String(v);
    for (const c of this.children) c._parent = null;
    this.children = [];
  }
  get innerHTML() { return this._html; }
  append(...nodes) {
    for (const n of nodes) {
      n._parent = this;
      this.children.push(n);
    }
  }
  contains(node) {
    if (node === this) return true;
    return (this.children || []).some((c) => c === node || (typeof c.contains === 'function' && c.contains(node)));
  }
  focus() {
    if (globalThis.document) globalThis.document.activeElement = this;
  }
  setAttribute(k, v) { this._attrs.set(k, String(v)); }
  getAttribute(k) { return this._attrs.get(k) ?? null; }
  addEventListener(type, fn, opts = {}) {
    const rec = { type, fn };
    this._listeners.push(rec);
    const sig = opts?.signal;
    if (sig) {
      if (sig.aborted) this._listeners.splice(this._listeners.indexOf(rec), 1);
      else sig.addEventListener('abort', () => {
        const i = this._listeners.indexOf(rec);
        if (i >= 0) this._listeners.splice(i, 1);
      }, { once: true });
    }
  }
  dispatchEvent(ev) {
    if (typeof ev.preventDefault !== 'function') {
      ev.preventDefault = () => { ev.defaultPrevented = true; };
    }
    if (typeof ev.stopPropagation !== 'function') {
      ev.stopPropagation = () => { ev._stopped = true; };
    }
    let target = this;
    ev.target = target;
    // Document capture first (host-order faithful: app bubble handler was
    // registered before the view, so only view capture can pre-empt it).
    if (ev.bubbles !== false && globalThis.document?.__emitCapture) {
      globalThis.document.__emitCapture(ev);
    }
    if (!ev._stopped) {
      let node = target;
      while (node) {
        for (const l of [...node._listeners]) {
          if (l.type === ev.type) l.fn.call(node, ev);
        }
        if (ev.bubbles === false || ev._stopped) break;
        node = node._parent;
      }
    }
    if (!ev._stopped && ev.bubbles !== false && globalThis.document?.__emitBubble) {
      globalThis.document.__emitBubble(ev);
    }
    return true;
  }
  click() {
    if (this.disabled) return;
    this.dispatchEvent({ type: 'click', bubbles: true });
  }
}

function makeDom() {
  const docListeners = new Map();
  const document = {
    activeElement: null,
    createElement(tag) { return new El(tag); },
    addEventListener(type, fn, opts = {}) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      const rec = { fn, capture: opts?.capture === true };
      docListeners.get(type).push(rec);
      const sig = opts?.signal;
      if (sig) sig.addEventListener('abort', () => {
        docListeners.set(type, (docListeners.get(type) || []).filter((r) => r !== rec));
      }, { once: true });
    },
    __emitCapture(ev) {
      for (const r of [...(docListeners.get(ev.type) || [])]) {
        if (r.capture) {
          r.fn(ev);
          if (ev._stopped) break;
        }
      }
    },
    __emitBubble(ev) {
      for (const r of [...(docListeners.get(ev.type) || [])]) {
        if (!r.capture) {
          r.fn(ev);
          if (ev._stopped) break;
        }
      }
    },
    __docListenerCount(type) { return (docListeners.get(type) || []).length; },
  };
  const win = { addEventListener() {}, emit() {} };
  return { document, window: win };
}

const prevGlobals = {};
function useDom(t) {
  const dom = makeDom();
  prevGlobals.document = globalThis.document;
  prevGlobals.window = globalThis.window;
  globalThis.document = dom.document;
  globalThis.window = dom.window;
  docState.capture = null;
  t.afterEach(() => {
    globalThis.document = prevGlobals.document;
    globalThis.window = prevGlobals.window;
    docState.capture = null;
  });
  return dom;
}

const walk = (root, pred, out = []) => {
  if (pred(root)) out.push(root);
  for (const c of root.children || []) walk(c, pred, out);
  return out;
};
const byClass = (root, cls) => walk(root, (n) => (n.className || '').split(' ').includes(cls));

function clock() {
  let t = 0;
  const pending = new Map();
  let next = 1;
  const scheduler = {
    requestFrame(cb) { const id = next++; pending.set(id, cb); return id; },
    cancelFrame(id) { pending.delete(id); },
    pending: () => pending.size,
  };
  return { scheduler, now: () => t, advance(ms) { t += ms; } };
}

const key = (k, extra = {}) => ({
  type: 'keydown', key: k, bubbles: true, defaultPrevented: false, ...extra,
});

describe('minigame0 view: native keyboard + cancellation', () => {
  it('instructions Escape/confirm enter play with no hit; exit stays disabled', async (t) => {
    useDom(t);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, { id: 0, now: ck.now, scheduler: ck.scheduler });
    const root = container.children[0];
    const footer = byClass(root, 'mg-btn').filter((b) => b.textContent === '확인' || b.textContent === '나가기');
    const confirmBtn = footer.find((b) => b.textContent === '확인');
    const exitBtn = footer.find((b) => b.textContent === '나가기');
    assert.equal(exitBtn.disabled, true);
    root.dispatchEvent(key('Escape'));
    assert.equal(handle.session.snapshot().popup, -1);
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    handle.destroy();
  });

  it('active arrows move within bounds, 5/Enter hit once, Escape no-ops running', async (t) => {
    useDom(t);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, { id: 0, now: ck.now, scheduler: ck.scheduler });
    const root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    const wallBtns = () => byClass(root, 'mg-btn').filter((b) => (b.textContent || '').startsWith('벽'));
    assert.equal(wallBtns().length, 6);
    // Left at col 0 clamps: selection stays 0, no hit.
    root.dispatchEvent(key('ArrowLeft'));
    assert.equal(handle.session.snapshot().selected, 0);
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    root.dispatchEvent(key('ArrowRight'));
    assert.equal(handle.session.snapshot().selected, 1);
    root.dispatchEvent(key('6')); // right at bound stays 1
    assert.equal(handle.session.snapshot().selected, 1);
    root.dispatchEvent(key('ArrowDown'));
    assert.equal(handle.session.snapshot().selected, 3);
    // Numpad 5 hits selected exactly once.
    root.dispatchEvent(key('5', { code: 'Numpad5' }));
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 0, 1, 0, 0]);
    // Active Escape: no return, still running, counters unchanged.
    const exits = [];
    assert.equal(handle.session.snapshot().popup, -1);
    root.dispatchEvent(key('Escape'));
    assert.equal(handle.session.snapshot().popup, -1);
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 0, 1, 0, 0]);
    assert.equal(handle.session.peekResult(), null);
    assert.equal(handle.session.isTimerRunning(), true);
    assert.deepEqual(exits, []);
    // Active exit button stays disabled and never returns.
    const exitBtn = byClass(root, 'mg-btn').find((b) => b.textContent === '나가기');
    assert.equal(exitBtn.disabled, true);
    exitBtn.click();
    assert.equal(handle.session.peekResult(), null);
    handle.destroy();
  });

  it('focused wall Enter/Space use native activation exactly once (no double)', async (t) => {
    useDom(t);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, { id: 0, now: ck.now, scheduler: ck.scheduler });
    const root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    const first = byClass(root, 'mg-btn').find((b) => (b.textContent || '').startsWith('벽 1'));
    // Browser-faithful: keydown on the focused button must not synthesize a
    // hit; the following native click hits exactly once.
    first.dispatchEvent(key('Enter'));
    assert.equal(handle.session.snapshot().counters[0], 0);
    first.click();
    assert.equal(handle.session.snapshot().counters[0], 1);
    first.dispatchEvent(key(' ', { code: 'Space' }));
    assert.equal(handle.session.snapshot().counters[0], 1);
    first.click();
    assert.equal(handle.session.snapshot().counters[0], 2);
    assert.equal(handle.session.snapshot().selected, 0);
    handle.destroy();
  });

  it('modifier/IME/editable keys are ignored; destroy cleans up', async (t) => {
    const dom = useDom(t);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, { id: 0, now: ck.now, scheduler: ck.scheduler });
    const root = container.children[0];
    assert.equal(dom.document.__docListenerCount('keydown'), 1);
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    root.dispatchEvent(key('5', { ctrlKey: true }));
    root.dispatchEvent(key('ArrowUp', { isComposing: true }));
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    assert.equal(handle.session.snapshot().selected, 0);
    handle.destroy();
    assert.equal(container.children.length, 0);
    assert.equal(dom.document.__docListenerCount('keydown'), 0);
    assert.throws(() => handle.controller.confirm(), /destroyed/);
  });
});

describe('minigame0 view: host-order ownership (app handler registered first)', () => {
  // Faithful to src/app.js: confirm preventDefaults even while mg exists,
  // then does nothing (screen game + mg). Registered BEFORE mount, bubble.
  const mountHostFirst = (dom) => {
    let hostPrevented = 0;
    dom.document.addEventListener('keydown', (ev) => {
      const k = ev.key ?? '';
      if (k === 'Enter' || k === ' ' || k === '5') {
        ev.preventDefault();
        hostPrevented += 1;
      }
    });
    return () => hostPrevented;
  };

  it('capture owns entry/body confirms before the host bubble handler', async (t) => {
    const dom = useDom(t);
    const hostPrevented = mountHostFirst(dom);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, { id: 0, now: ck.now, scheduler: ck.scheduler });
    const root = container.children[0];
    // Focus outside the panel (body-equivalent): bubble fallback alone
    // would lose to the earlier host preventDefault; capture must win.
    root.dispatchEvent(key('Enter'));
    assert.equal(handle.session.snapshot().popup, -1);
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    root.dispatchEvent(key('5', { code: 'Digit5' }));
    assert.deepEqual(handle.session.snapshot().counters, [1, 0, 0, 0, 0, 0]);
    assert.equal(hostPrevented(), 0);
    handle.destroy();
  });

  it('non-ID0 families keep legacy local-only keys (no new global capture)', async (t) => {
    const dom = useDom(t);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, { id: 2, now: ck.now, scheduler: ck.scheduler });
    assert.equal(dom.document.__docListenerCount('keydown'), 0);
    handle.destroy();
  });
});
