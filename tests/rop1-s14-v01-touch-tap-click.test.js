/**
 * Surface S14 / Defect S14-V01 (round 14).
 *
 * Defect:
 * On touch input a tap is replayed as a click on a cell created or repositioned
 * under the finger.
 * Native rule:
 * MiniGame_checkTouchPoint 0x53040: a touch received while a popup is up is consumed
 * completely by nBASE_KeyPressed(-5); finger lift (MainFrame_setTouchReleaseTime 0x4e0c8)
 * has no effect on minigame cells.
 * MiniGame_checkTouchPoint 0x53110: digit column touch selects lock[0]=i and returns;
 * trailing clicks must not activate the newly positioned UP arrow button.
 *
 * Port fix:
 * In native Pack 1 mode, pointer-generated clicks (detail > 0 || pointerType) on
 * native point cells are ignored, while keyboard and assistive clicks (detail === 0)
 * continue to activate cells.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mountMiniGame } from '../src/minigames/view.js';
import { MiniGameSession } from '../src/minigames/session.js';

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
  removeEventListener(type, fn) {
    this._listeners = this._listeners.filter((l) => !(l.type === type && l.fn === fn));
  }
  dispatchEvent(ev) {
    if (typeof ev.preventDefault !== 'function') ev.preventDefault = () => {};
    if (typeof ev.stopPropagation !== 'function') ev.stopPropagation = () => {};
    let target = this;
    if (docState.capture && ev.pointerId !== undefined
      && docState.capture.pid === ev.pointerId
      && (ev.type === 'pointerup' || ev.type === 'pointercancel' || ev.type === 'pointermove')) {
      target = docState.capture.el;
      if (ev.type === 'pointerup' || ev.type === 'pointercancel') docState.capture = null;
    }
    ev.target = target;
    let node = target;
    while (node) {
      for (const l of [...node._listeners]) {
        if (l.type === ev.type) l.fn.call(node, ev);
      }
      if (ev.bubbles === false) break;
      node = node._parent;
    }
    return true;
  }
  click() {
    if (this.disabled) return;
    this.dispatchEvent({ type: 'click', bubbles: true });
  }
  setPointerCapture(pid) { docState.capture = { el: this, pid }; }
  releasePointerCapture() { docState.capture = null; }
}

class CanvasEl extends El {
  constructor() {
    super('canvas');
    this.width = 0;
    this.height = 0;
    this._ctx = null;
  }
  getContext(kind) {
    if (kind !== '2d') return null;
    if (!this._ctx) {
      this._ctx = {
        drawImage() {},
        getImageData() { return { width: 1, height: 1, data: new Uint8ClampedArray(4) }; },
        createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
        putImageData() {},
        clearRect() {},
      };
    }
    return this._ctx;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: this.width || 120, height: this.height || 146 };
  }
}

function makeDom() {
  const listeners = new Map();
  const win = {
    addEventListener(type, fn, opts = {}) {
      if (!listeners.has(type)) listeners.set(type, []);
      const rec = { fn };
      listeners.get(type).push(rec);
      const sig = opts?.signal;
      if (sig) sig.addEventListener('abort', () => {
        listeners.set(type, (listeners.get(type) || []).filter((r) => r !== rec));
      }, { once: true });
    },
    emit(type, ev = {}) {
      for (const r of [...(listeners.get(type) || [])]) r.fn(ev);
    },
  };
  const document = {
    createElement(tag) {
      if (tag === 'canvas') return new CanvasEl();
      return new El(tag);
    },
  };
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
  let t = 1000;
  const pending = new Map();
  let next = 1;
  const scheduler = {
    requestFrame(cb) { const id = next++; pending.set(id, cb); return id; },
    cancelFrame(id) { pending.delete(id); },
    pending: () => pending.size,
  };
  return {
    scheduler,
    now: () => t,
    advance(ms, step = 55) {
      let left = ms;
      while (left > 0) {
        const dt = Math.min(step, left);
        t += dt;
        const jobs = [...pending.values()];
        pending.clear();
        for (const cb of jobs) cb(t);
        left -= dt;
      }
    },
  };
}

describe('S14-V01: pointer-generated clicks on native point cells are ignored', () => {
  it('ID4 lock: popup dismissal tap does not replay trailing click on newly built digit/arrow cells', (t) => {
    useDom(t);
    const ck = clock();
    const session = new MiniGameSession({ id: 4 });
    const container = new El('div');
    const handle = mountMiniGame(container, {
      session,
      nativeKeyRender: true,
      now: ck.now,
      scheduler: ck.scheduler,
    });
    try {
      const root = container.children[0];
      assert.equal(session.snapshot().popup, 0);
      assert.deepEqual(session.snapshot().digits, [0, 0, 0]);

      // Tap over digit column 0 / up arrow (108, 172)
      root.dispatchEvent({
        type: 'pointerdown',
        pointerId: 7,
        pointerType: 'touch',
        clientX: 108,
        clientY: 172,
        bubbles: true,
      });
      ck.advance(55);
      assert.equal(session.snapshot().popup, -1);

      // Buttons are now mounted in the hit layer under the finger
      const buttons = byClass(root, 'mg-cell');
      const up = buttons.find((b) => b.getAttribute('aria-label') === '자릿수 1 올리기');
      assert.ok(up, 'UP arrow button must exist');

      // Trailing pointer click from the gesture arrives on the newly created button
      up.dispatchEvent({
        type: 'click',
        detail: 1,
        pointerType: 'touch',
        bubbles: true,
      });

      // S14-V01: pointer click must not step the digit
      assert.deepEqual(session.snapshot().digits, [0, 0, 0],
        'trailing pointer click from popup dismiss must not alter digits');

      // Semantic/keyboard click (detail 0) still activates
      up.dispatchEvent({
        type: 'click',
        detail: 0,
        bubbles: true,
      });
      assert.deepEqual(session.snapshot().digits, [1, 0, 0],
        'semantic detail-0 click must activate the cell');
    } finally {
      handle.destroy();
    }
  });

  it('ID2 puzzle: popup dismissal tap does not replay trailing click on newly built confirm button', (t) => {
    useDom(t);
    const ck = clock();
    const session = new MiniGameSession({ id: 2 });
    const container = new El('div');
    const handle = mountMiniGame(container, {
      session,
      nativeKeyRender: true,
      now: ck.now,
      scheduler: ck.scheduler,
    });
    try {
      const root = container.children[0];
      assert.equal(session.snapshot().popup, 0);

      // Tap over confirm zone (120, 247)
      root.dispatchEvent({
        type: 'pointerdown',
        pointerId: 7,
        pointerType: 'touch',
        clientX: 120,
        clientY: 247,
        bubbles: true,
      });
      ck.advance(55);
      assert.equal(session.snapshot().popup, -1);

      // Confirm button is now mounted
      const buttons = byClass(root, 'mg-cell');
      const confirm = buttons.find((b) => b.getAttribute('aria-label') === '확인');
      assert.ok(confirm, 'confirm button must exist');

      // Trailing pointer click arrives
      confirm.dispatchEvent({
        type: 'click',
        detail: 1,
        pointerType: 'touch',
        bubbles: true,
      });

      // S14-V01: confirm must NOT be clicked (which would fail unsolved puzzle and open popup 3)
      assert.equal(session.snapshot().popup, -1,
        'trailing pointer click on confirm must not open failure popup');
    } finally {
      handle.destroy();
    }
  });

  it('ID3 slate: popup dismissal tap does not replay trailing click on newly built layer selector', (t) => {
    useDom(t);
    const ck = clock();
    const session = new MiniGameSession({ id: 3 });
    const container = new El('div');
    const handle = mountMiniGame(container, {
      session,
      nativeKeyRender: true,
      now: ck.now,
      scheduler: ck.scheduler,
    });
    try {
      const root = container.children[0];
      assert.equal(session.snapshot().popup, 0);
      assert.equal(session.snapshot().selectedLayer, 0);

      // Tap over selector box 1 (x=75, y=265)
      root.dispatchEvent({
        type: 'pointerdown',
        pointerId: 7,
        pointerType: 'touch',
        clientX: 75,
        clientY: 265,
        bubbles: true,
      });
      ck.advance(55);
      assert.equal(session.snapshot().popup, -1);

      // Layer 2 selector button is now mounted
      const buttons = byClass(root, 'mg-cell');
      const box2 = buttons.find((b) => b.getAttribute('aria-label') === '네모 2');
      assert.ok(box2, 'layer 2 button must exist');

      // Trailing pointer click arrives
      box2.dispatchEvent({
        type: 'click',
        detail: 1,
        pointerType: 'touch',
        bubbles: true,
      });

      // S14-V01: trailing click must not select layer 1
      assert.equal(session.snapshot().selectedLayer, 0,
        'trailing pointer click must not select layer 1');
    } finally {
      handle.destroy();
    }
  });

  it('ID4 lock active state: digit selection tap does not replay trailing click on repositioned arrow cell', (t) => {
    useDom(t);
    const ck = clock();
    const session = new MiniGameSession({ id: 4 });
    const container = new El('div');
    const handle = mountMiniGame(container, {
      session,
      nativeKeyRender: true,
      now: ck.now,
      scheduler: ck.scheduler,
    });
    try {
      const root = container.children[0];
      // Dismiss popup normally
      root.dispatchEvent({
        type: 'pointerdown',
        pointerId: 7,
        pointerType: 'touch',
        clientX: 10,
        clientY: 10,
        bubbles: true,
      });
      ck.advance(55);
      assert.equal(session.snapshot().popup, -1);
      assert.equal(session.snapshot().selectedDigit, 0);
      assert.deepEqual(session.snapshot().digits, [0, 0, 0]);

      // Tap on digit column 1 at y=180 (within the 5px overlap with UP arrow y167..182)
      root.dispatchEvent({
        type: 'pointerdown',
        pointerId: 7,
        pointerType: 'touch',
        clientX: 122,
        clientY: 180,
        bubbles: true,
      });
      ck.advance(55);
      assert.equal(session.snapshot().selectedDigit, 1);

      // Arrow button is now rebuilt over column 1 under the finger
      const buttons = byClass(root, 'mg-cell');
      const up = buttons.find((b) => b.getAttribute('aria-label') === '자릿수 2 올리기');
      assert.ok(up, 'UP arrow for column 1 must exist');

      // Trailing pointer click arrives
      up.dispatchEvent({
        type: 'click',
        detail: 1,
        pointerType: 'touch',
        bubbles: true,
      });

      // S14-V01: trailing click must not step digit 1
      assert.deepEqual(session.snapshot().digits, [0, 0, 0],
        'trailing click on repositioned arrow must not step digit 1');
    } finally {
      handle.destroy();
    }
  });
});
