/** S18-R32-03: pack 1 writes no countdown-state sentence into .mg-status.
 *
 * Native rule (MiniGame_Render 0x54d88, size 2780): the render draws only
 * cache, picture, sprites, popup and timer cells — its call list contains
 * no text draw call — and the pack-1 title/host path has no screen-reader
 * text output at all. The port's `.mg-status` sentence ("일시정지
 * (카운트다운 정지)" / "진행 중 (카운트다운 동작)") is therefore port-only
 * in pack 1, which never writes it; packs 2-6 keep the sentence.
 * This test mounts the ACTUAL production mountMiniGame view for both legs
 * (pack-1 native flags from src/app.js:14841-14842 vs the legacy leg) and
 * reads the one live .mg-status element after the instruction pause and
 * after the confirm resume.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mountMiniGame } from '../src/minigames/view.js';

/* ---- minimal DOM double (copied shape from minigames-view.test.js) ---- */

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
    ev.target = this;
    let node = this;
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
  setPointerCapture() {}
  releasePointerCapture() {}
}

class CanvasEl extends El {
  constructor() {
    super('canvas');
    this.width = 0;
    this.height = 0;
    this._ctx = null;
  }
  getContext() {
    if (!this._ctx) {
      this._ctx = {
        drawImage() {}, putImageData() {}, clearRect() {},
        getImageData: () => ({ width: 8, height: 8, data: new Uint8ClampedArray(8 * 8 * 4) }),
        createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      };
    }
    return this._ctx;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: this.width || 120, height: this.height || 146 };
  }
}

const prevGlobals = {};
function useDom(t) {
  class FakeImage {
    set src(u) { this._src = u; if (this.onload) this.onload(); }
    get src() { return this._src ?? ''; }
  }
  const document = { createElement: (tag) => (tag === 'canvas' ? new CanvasEl() : new El(tag)) };
  prevGlobals.document = globalThis.document;
  prevGlobals.window = globalThis.window;
  prevGlobals.Image = globalThis.Image;
  globalThis.document = document;
  globalThis.window = { addEventListener() {} };
  globalThis.Image = FakeImage;
  t.afterEach(() => {
    globalThis.document = prevGlobals.document;
    globalThis.window = prevGlobals.window;
    globalThis.Image = prevGlobals.Image;
  });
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
  return {
    scheduler,
    now: () => t,
    advance(ms, step = 50) {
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

test('packs 2-6 leg publishes the countdown sentences into .mg-status', (t) => {
  useDom(t);
  const ck = clock();
  const container = new El('div');
  const handle = mountMiniGame(container, { id: 1, now: ck.now, scheduler: ck.scheduler });
  const root = container.children[0];
  const status = () => byClass(root, 'mg-status')[0].textContent;
  assert.equal(status(), '일시정지 (카운트다운 정지)', 'instruction pause publishes the sentence');
  byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
  assert.equal(status(), '진행 중 (카운트다운 동작)', 'resume publishes the running sentence');
  handle.destroy();
});

test('pack 1 leg never writes a countdown sentence into .mg-status', (t) => {
  useDom(t);
  const ck = clock();
  const container = new El('div');
  // Pack-1 host flags exactly as src/app.js passes them for minigame 1.
  const handle = mountMiniGame(container, {
    id: 1, nativeDryerInput: true, now: ck.now, scheduler: ck.scheduler,
  });
  const root = container.children[0];
  const status = () => byClass(root, 'mg-status')[0].textContent;
  assert.equal(status(), '', 'instruction pause writes nothing in pack 1');
  byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
  ck.advance(600);
  assert.equal(status(), '', 'resume and paints write nothing in pack 1');
  handle.destroy();
});
