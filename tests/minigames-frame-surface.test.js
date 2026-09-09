/** Minigame frame surface: one 240x400 canvas + hit layer, no chrome, timer visible. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mountMiniGame } from '../src/minigames/view.js';
import { presentId0Mini, restoreId0Mini } from '../src/minigames/present.js';
import { miniBackgroundPlan } from '../src/minigames/compose.js';

/* ---- minimal DOM double ---- */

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
  }
  get parentNode() { return this._parent; }
  set innerHTML(v) {
    String(v);
    for (const c of this.children) c._parent = null;
    this.children = [];
  }
  get innerHTML() { return ''; }
  append(...nodes) {
    for (const n of nodes) {
      n._parent = this;
      this.children.push(n);
    }
  }
  setAttribute(k, v) { this._attrs.set(k, String(v)); }
  addEventListener(type, fn) { this._listeners.push({ type, fn }); }
  click() {
    if (this.disabled) return;
    for (const l of [...this._listeners]) {
      if (l.type === 'click') l.fn.call(this, { preventDefault() {} });
    }
  }
}

class CanvasEl extends El {
  constructor(recorder) {
    super('canvas');
    this.width = 0;
    this.height = 0;
    this._recorder = recorder;
  }
  getContext() { return this._recorder; }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: this.width || 240, height: this.height || 400 };
  }
}

function makeRecorder() {
  return {
    fillRects: [],
    texts: [],
    fillStyle: '',
    globalAlpha: 1,
    imageSmoothingEnabled: true,
    fillRect(x, y, w, h) { this.fillRects.push([x, y, w, h]); },
    strokeRect() {},
    drawImage() {},
    set strokeStyle(v) { this._stroke = v; },
    get strokeStyle() { return this._stroke; },
  };
}

function installDom(t, recorder) {
  const prev = { document: globalThis.document, window: globalThis.window, Image: globalThis.Image };
  globalThis.document = {
    createElement: (tag) => (tag === 'canvas' ? new CanvasEl(recorder) : new El(tag)),
  };
  globalThis.window = undefined;
  globalThis.Image = class {
    set src(u) {
      this._src = u;
      setTimeout(() => { if (this.onerror) this.onerror(new Error('no art')); }, 0);
    }
    get src() { return this._src; }
  };
  t.afterEach(() => {
    globalThis.document = prev.document;
    globalThis.window = prev.window;
    globalThis.Image = prev.Image;
  });
}

const walk = (root, pred, out = []) => {
  if (pred(root)) out.push(root);
  for (const c of root.children || []) walk(c, pred, out);
  return out;
};
const byClass = (root, cls) => walk(root, (n) => (n.className || '').split(' ').includes(cls));

function manualScheduler() {
  const pending = [];
  return {
    requestFrame(cb) { pending.push(cb); return pending.length; },
    cancelFrame() {},
    run(t) { const jobs = pending.splice(0); for (const cb of jobs) cb(t); },
  };
}

describe('minigames frame surface: native 240x400 surface', () => {
  it('one 240x400 canvas + hit layer; no title/state chrome; timer visible in ID0', (t) => {
    const recorder = makeRecorder();
    installDom(t, recorder);
    const scheduler = manualScheduler();
    let now = 0;
    const container = new El('div');
    const handle = mountMiniGame(container, {
      id: 0, now: () => now, scheduler, timerRemainingMs: () => 60000,
    });
    const root = container.children[0];
    // Single persistent canvas at native geometry.
    const canvases = walk(root, (n) => n.tagName === 'CANVAS');
    assert.equal(canvases.length, 1);
    assert.equal(canvases[0].width, 240);
    assert.equal(canvases[0].height, 400);
    // Same CSS box as canvas#game: width 100%, 240/400, pixelated.
    const style = walk(root, (n) => n.tagName === 'STYLE')[0].textContent;
    assert.ok(style.includes('width:100%'));
    assert.ok(style.includes('aspect-ratio:240/400'));
    assert.ok(style.includes('image-rendering:pixelated'));
    assert.ok(style.includes('position:absolute;inset:0'));
    // No visible chrome classes anywhere in the frame.
    assert.equal(byClass(root, 'mg-title').length, 0);
    assert.equal(byClass(root, 'mg-state').length, 0);
    // Hit layer exists over the picture (ID0 keeps its verified
    // .mg-wall-stage/.mg-wall-grid overlay at identical geometry);
    // aria-only status mirrors state.
    assert.ok(byClass(root, 'mg-hit').length === 1 || byClass(root, 'mg-wall-stage').length === 1,
      'transparent hit layer over the picture');
    assert.equal(byClass(root, 'mg-status').length, 1);
    // Timer digits are painted during ID0 (fallback rect at native x178 y6).
    assert.ok(recorder.fillRects.some(([x, y]) => x === 178 && y === 6),
      `timer readout painted, got ${JSON.stringify(recorder.fillRects.slice(0, 4))}`);
    // Exit is a rule boundary for ID0 (disabled); confirm stays available.
    const exit = byClass(root, 'mg-btn').find((b) => b.textContent === '나가기');
    assert.equal(exit.disabled, true);
    handle.destroy();
  });

  it('exit lives only for ID3; cached-background plan per family', (t) => {
    const recorder = makeRecorder();
    installDom(t, recorder);
    const scheduler = manualScheduler();
    const container = new El('div');
    const slate = mountMiniGame(container, { id: 3, now: () => 0, scheduler });
    const sroot = container.children[0];
    byClass(sroot, 'mg-btn').find((b) => b.textContent === '확인').click();
    const exit = byClass(sroot, 'mg-btn').find((b) => b.textContent === '나가기');
    assert.equal(exit.disabled, false);
    slate.destroy();
    const lock = mountMiniGame(container, { id: 4, now: () => 0, scheduler });
    const lroot = container.children[0];
    assert.equal(byClass(lroot, 'mg-btn').find((b) => b.textContent === '나가기').disabled, true);
    lock.destroy();
    assert.deepEqual(miniBackgroundPlan(0), { kind: 'bands', originRecord: 'mt/_IMG_M_19' });
    assert.deepEqual(miniBackgroundPlan(1), { kind: 'dimmedMap', originRecord: 'mt/_IMG_M_19', originMap: 19 });
    assert.deepEqual(miniBackgroundPlan(5), { kind: 'dimmedMap', originRecord: 'mt/_IMG_M_25', originMap: 25 });
  });

  it('presentation fills the frame and restores the panel style', () => {
    const frameWrap = new El('div');
    const gameCanvas = new El('canvas');
    const panels = new El('div');
    const miniPanel = new El('section');
    miniPanel.style = { position: '', inset: '', width: '', height: '' };
    const env = { frameWrap, gameCanvas, panels, miniPanel };
    const token = presentId0Mini(env);
    assert.ok(token);
    assert.equal(miniPanel.style.position, 'absolute');
    assert.equal(miniPanel.style.inset, '0');
    assert.equal(restoreId0Mini(env, token), true);
    assert.equal(miniPanel.style.position, '');
  });
});
