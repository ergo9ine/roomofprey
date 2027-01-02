/** Mounted-view tests: steam pointer lifecycle + slate composition (DOM shim). */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mountMiniGame } from '../src/packs/rop1/presentation/minigames/view.js';
import { successTextFor } from '../src/packs/rop1/presentation/minigames/index.js';

/* ---- minimal DOM double (spec-faithful event/capture/abort semantics) ---- */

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
  constructor(rasterSources) {
    super('canvas');
    this.width = 0;
    this.height = 0;
    this._ctx = null;
    this._rasterSources = rasterSources;
    this._drawnSrc = null;
    this._lastPut = null;
  }
  getContext(kind) {
    if (kind !== '2d') return null;
    if (!this._ctx) {
      const canvas = this;
      this._ctx = {
        drawImage(img) { canvas._drawnSrc = img.src; },
        getImageData() {
          const src = canvas._rasterSources.get(canvas._drawnSrc);
          if (!src) throw new Error(`no raster for ${canvas._drawnSrc}`);
          return { width: src.w, height: src.h, data: new Uint8ClampedArray(src.data) };
        },
        createImageData(w, h) {
          return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
        },
        putImageData(img) { canvas._lastPut = new Uint8ClampedArray(img.data); },
        clearRect() {},
      };
    }
    return this._ctx;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: this.width || 120, height: this.height || 146 };
  }
}

function makeDom({ rasterSources, imageDims, onWindow }) {
  const pendingImages = [];
  class FakeImage {
    constructor() { this.onload = null; this.onerror = null; }
    set src(u) {
      this._src = u;
      const d = imageDims.get(u) || { w: 8, h: 8 };
      this.naturalWidth = d.w;
      this.naturalHeight = d.h;
      this.width = d.w;
      this.height = d.h;
      pendingImages.push(() => { if (this.onload) this.onload(); });
    }
    get src() { return this._src; }
  }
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
      if (tag === 'canvas') return new CanvasEl(rasterSources);
      return new El(tag);
    },
  };
  if (onWindow) onWindow(win);
  return {
    document, window: win, FakeImage,
    flushImages() {
      const jobs = pendingImages.splice(0);
      for (const j of jobs) j();
    },
  };
}

const prevGlobals = {};
function useDom(t, opts = {}) {
  const dom = makeDom(opts);
  prevGlobals.document = globalThis.document;
  prevGlobals.window = globalThis.window;
  prevGlobals.Image = globalThis.Image;
  globalThis.document = dom.document;
  globalThis.window = dom.window;
  globalThis.Image = dom.FakeImage;
  docState.capture = null;
  t.afterEach(() => {
    globalThis.document = prevGlobals.document;
    globalThis.window = prevGlobals.window;
    globalThis.Image = prevGlobals.Image;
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

const ptr = (type, extra = {}) => ({ type, pointerId: 7, bubbles: true, ...extra });

/* ---- steam lifecycle through the real mounted view ---- */

describe('minigames view: steam hold lifetime + loop', () => {
  it('press warms via loop; root-level release/cancel/blur end the hold', async (t) => {
    useDom(t, { rasterSources: new Map(), imageDims: new Map() });
    const ck = clock();
    const pauses = [];
    const exits = [];
    const fx = [];
    const container = new El('div');
    const handle = mountMiniGame(container, {
      id: 1, now: ck.now, scheduler: ck.scheduler,
      onTimerPause: (p) => pauses.push(p),
      onExit: (r) => exits.push(r),
      onEffects: (e) => fx.push(...e),
    });
    assert.equal(pauses[0], true); // instructions paused
    const root = container.children[0];
    const footerBtns = byClass(root, 'mg-btn').filter((b) => b.textContent === '확인' || b.textContent === '나가기');
    const confirmBtn = footerBtns.find((b) => b.textContent === '확인');
    confirmBtn.click();
    assert.equal(pauses[pauses.length - 1], false);

    let holds = byClass(root, 'mg-hold');
    assert.equal(holds.length, 6);
    holds[0].dispatchEvent(ptr('pointerdown', { clientX: 5, clientY: 5 }));
    assert.equal(handle.session.snapshot().holding?.index, 0);
    // No destructive rebuild: the pressed button survives paint frames.
    ck.advance(600);
    assert.equal(byClass(root, 'mg-hold')[0], holds[0]);
    assert.ok(handle.session.snapshot().heat[0] > 400);
    // Release AWAY from the button (on the stable root) still releases.
    root.dispatchEvent(ptr('pointerup', { clientX: 200, clientY: 300 }));
    assert.equal(handle.session.snapshot().holding, null);
    assert.notEqual(handle.session.snapshot().releasedAt[0], null);
    const heatAfterRelease = handle.session.snapshot().heat[0];

    // pointercancel abandons with no grace.
    byClass(root, 'mg-hold')[1].dispatchEvent(ptr('pointerdown', { clientX: 5, clientY: 5 }));
    ck.advance(500);
    root.dispatchEvent(ptr('pointercancel'));
    assert.equal(handle.session.snapshot().holding, null);
    assert.equal(handle.session.snapshot().releasedAt[1], null);

    // window blur abandons too.
    byClass(root, 'mg-hold')[2].dispatchEvent(ptr('pointerdown', { clientX: 5, clientY: 5 }));
    ck.advance(500);
    globalThis.window.emit('blur');
    assert.equal(handle.session.snapshot().holding, null);
    assert.equal(handle.session.snapshot().releasedAt[2], null);
    assert.ok(heatAfterRelease > 0);

    handle.destroy();
    assert.equal(container.children.length, 0);
    assert.throws(() => handle.controller.press(0), /destroyed/);
  });

  it('pause abandons an interrupted hold; release-while-paused never scores, resume heats nothing', async (t) => {
    useDom(t, { rasterSources: new Map(), imageDims: new Map() });
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, {
      id: 1, now: ck.now, scheduler: ck.scheduler,
    });
    const root = container.children[0];
    const note = () => byClass(root, 'mg-note')[0].textContent;
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    byClass(root, 'mg-hold')[0].dispatchEvent(ptr('pointerdown', { clientX: 5, clientY: 5 }));
    ck.advance(600);
    assert.ok(handle.session.snapshot().heat[0] > 0);
    // Host pause boundary abandons the hold with no release scored.
    handle.controller.setActive(false);
    assert.equal(handle.session.snapshot().holding, null);
    assert.equal(handle.session.snapshot().releasedAt[0], null);
    assert.equal(handle.session.snapshot().decayDelay[0], 0);
    // A late pointerup while paused cleans up silently (no grace, no banner).
    const heatFrozen = handle.session.snapshot().heat[0];
    const noteBefore = note();
    root.dispatchEvent(ptr('pointerup', { clientX: 200, clientY: 300 }));
    assert.equal(handle.session.snapshot().holding, null);
    assert.equal(handle.session.snapshot().releasedAt[0], null);
    assert.equal(note(), noteBefore);
    assert.ok(!note().includes('오류'));
    // Resume with no pointer held heats nothing unattended.
    handle.controller.setActive(true);
    ck.advance(600);
    assert.equal(handle.session.snapshot().holding, null);
    assert.equal(handle.session.snapshot().heat[0], heatFrozen);
    // A fresh active press still holds and warms normally.
    byClass(root, 'mg-hold')[0].dispatchEvent(ptr('pointerdown', { clientX: 5, clientY: 5 }));
    ck.advance(600);
    assert.ok(handle.session.snapshot().heat[0] > heatFrozen);
    handle.destroy();
  });

  it('loop heats four regions to success UI, confirm exits once', async (t) => {
    useDom(t, { rasterSources: new Map(), imageDims: new Map() });
    const ck = clock();
    const pauses = [];
    const exits = [];
    const container = new El('div');
    const handle = mountMiniGame(container, {
      id: 1, now: ck.now, scheduler: ck.scheduler,
      onTimerPause: (p) => pauses.push(p),
      onExit: (r) => exits.push(r),
    });
    const root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    for (const i of [0, 1, 2, 5]) {
      byClass(root, 'mg-hold')[i].dispatchEvent(ptr('pointerdown'));
      ck.advance(1700);
      root.dispatchEvent(ptr('pointerup'));
    }
    ck.advance(100);
    assert.equal(handle.session.snapshot().popup, 2);
    const text = byClass(root, 'mg-text')[0];
    assert.equal(text.textContent, successTextFor(1)); // result UI after paint ack
    assert.equal(pauses[pauses.length - 1], true);
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    assert.equal(exits.length, 1);
    assert.equal(exits[0].outcome, 'success');
    assert.equal(exits[0].successFlag, 105);
    assert.equal(ck.scheduler.pending(), 0);
    handle.destroy();
  });
});

/* ---- slate composition through the real mounted view ---- */

function slateAssets() {
  const dims = new Map();
  const rasters = new Map();
  const kids = [];
  const specs = [
    [0, 7, 7], [1, 7, 7], [2, 120, 146], [3, 43, 24], [4, 43, 24],
    [5, 51, 49], [6, 51, 49], [7, 97, 94], [8, 97, 94],
  ];
  specs.forEach(([idx, w, h], k) => {
    const url = `fake://slate/${idx}`;
    kids[idx] = { url };
    dims.set(url, { w, h });
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i += 1) {
      data[i * 4] = (k * 37) % 256;
      data[i * 4 + 1] = (k * 91) % 256;
      data[i * 4 + 2] = (k * 53) % 256;
      data[i * 4 + 3] = idx === 2 || k % 2 === 0 ? 255 : 128;
    }
    rasters.set(url, { w, h, data });
  });
  return { assets: { groupChildren: (name) => {
    if (name !== 'i/_IMG_M_3') throw new Error(`unknown ${name}`);
    return kids;
  } }, dims, rasters };
}

describe('minigames view: slate original composition', () => {
  it('renders base + movable layers; drag and selection change pixels', async (t) => {
    const { assets, dims, rasters } = slateAssets();
    const dom = useDom(t, { rasterSources: rasters, imageDims: dims });
    const ck = clock();
    const exits = [];
    const container = new El('div');
    const handle = mountMiniGame(container, {
      id: 3, assets, now: ck.now, scheduler: ck.scheduler,
      onExit: (r) => exits.push(r),
    });
    const root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    dom.flushImages();
    await new Promise((r) => setTimeout(r, 0)); // let the art promise settle
    ck.advance(50);
    const canvas = byClass(root, 'mg-slate')[0];
    assert.ok(canvas, 'slate canvas mounted');
    assert.ok(canvas._lastPut, 'base+layers composited after art load');
    const composed = [...canvas._lastPut];
    // Dragging the canvas moves the selected layer and recomposites.
    const before = handle.session.snapshot().positions[0];
    canvas.dispatchEvent(ptr('pointerdown', { clientX: 100, clientY: 120 }));
    canvas.dispatchEvent(ptr('pointermove', { clientX: 60, clientY: 60 }));
    canvas.dispatchEvent(ptr('pointerup', { clientX: 60, clientY: 60 }));
    const after = handle.session.snapshot().positions[0];
    assert.notDeepEqual(after, before);
    assert.notDeepEqual([...canvas._lastPut], composed);
    // Selecting another layer recomposites (its highlight frame is added).
    const putBeforeSelect = [...canvas._lastPut];
    byClass(root, 'mg-btn').find((b) => b.textContent === '네모 2').click();
    assert.equal(handle.session.snapshot().selectedLayer, 1);
    assert.notDeepEqual([...canvas._lastPut], putBeforeSelect);
    // Legitimate exit: return, no flag.
    byClass(root, 'mg-btn').find((b) => b.textContent === '나가기').click();
    assert.equal(exits.length, 1);
    assert.equal(exits[0].outcome, 'return');
    assert.equal(exits[0].successFlag, null);
    handle.destroy();
  });

  it('missing assets fall back to coordinates with an explicit note', async (t) => {
    useDom(t, { rasterSources: new Map(), imageDims: new Map() });
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, {
      id: 3, now: ck.now, scheduler: ck.scheduler,
    });
    const root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    ck.advance(50);
    const notes = byClass(root, 'mg-note');
    assert.ok(notes.some((n) => (n.textContent || '').includes('assets')));
    const canvas = byClass(root, 'mg-slate')[0];
    assert.ok(canvas, 'canvas still mounted for geometry');
    handle.destroy();
  });
});

/* ---- touch-safety + family smoke ---- */
describe('minigames view: touch safety + family smoke', () => {
  for (const [name, rect] of [
    ['identity', { left: 0, top: 0, width: 240, height: 400 }],
    ['scaled and offset', { left: 37, top: 29, width: 480, height: 800 }],
  ]) {
    it(`native puzzle ignores the exact bottom pixel through the ${name} mounted view`, (t) => {
      useDom(t, { rasterSources: new Map(), imageDims: new Map() });
      const ck = clock();
      const effects = [];
      const handle = mountMiniGame(new El('div'), {
        id: 2, nativeKeyRender: true, now: ck.now, scheduler: ck.scheduler,
        onEffects: batch => effects.push(...batch),
      });
      t.after(() => handle.destroy());
      const frame = handle.currentCanvas();
      frame.getBoundingClientRect = () => rect;
      const tap = (x, y) => {
        const point = { clientX: rect.left + x * rect.width / 240, clientY: rect.top + y * rect.height / 400 };
        frame.dispatchEvent(ptr('pointerdown', point));
        ck.advance(55, 55);
        frame.dispatchEvent(ptr('pointerup', point));
      };
      tap(120, 160); // Normal instructions ACK, consumed by the mounted native Render.
      assert.equal(handle.session.snapshot().popup, -1);
      tap(121, 213);
      const afterCell7 = handle.session.snapshot().board;
      const afterCell7Effects = [...effects];
      assert.equal(afterCell7.indexOf(99), 7);
      tap(147, 226);
      assert.deepEqual(handle.session.snapshot().board, afterCell7);
      assert.deepEqual(effects, afterCell7Effects);
      tap(158, 213); // Approved ROP1-B179: the drawn grid's right edge (x=158) is the last visible column.
      assert.equal(handle.session.snapshot().board.indexOf(99), 8);
    });
  }

  it('Pack1 steam pointer truncates the inclusive native picture edge', (t) => {
    useDom(t, { rasterSources: new Map(), imageDims: new Map() });
    const ck = clock();
    const handle = mountMiniGame(new El('div'), {
      id: 1, nativeDryerInput: true, now: ck.now, scheduler: ck.scheduler,
    });
    t.after(() => handle.destroy());
    const frame = handle.currentCanvas();
    handle.controller.routeKeyEvent({ key: '5', code: 'Digit5', repeat: false });
    ck.advance(55, 55);
    handle.controller.routeKeyUp({ key: '5', code: 'Digit5' });
    assert.equal(handle.session.snapshot().popup, -1);

    // Approved ROP1-B131 (S14-02): MiniGame_checkTouchRegion 0x52cbc..0x52cf4
    // includes x=origin+w on the ID1 picture. pointFromFrameEvent truncates
    // first; steamHitFromPoint then rejects x>=180 and still accepts x=179.
    frame.dispatchEvent(ptr('pointerdown', { clientX: 180.5, clientY: 151 }));
    assert.equal(handle.session.snapshot().holding, null,
      'truncating x=180.5 to 180 misses the strict 120x146 picture gate');
    frame.dispatchEvent(ptr('pointerup', { clientX: 180.5, clientY: 151 }));
    frame.dispatchEvent(ptr('pointerdown', { clientX: 179.5, clientY: 151 }));
    assert.equal(handle.session.snapshot().holding?.index, 1,
      'truncating x=179.5 to 179 selects region 1');
  });

  it('scoped touch rules present; wall/slide/lock operate by tap', async (t) => {
    useDom(t, { rasterSources: new Map(), imageDims: new Map() });
    const ck = clock();
    const container = new El('div');
    const wall = mountMiniGame(container, { id: 0, now: ck.now, scheduler: ck.scheduler });
    const wroot = container.children[0];
    const style = walk(wroot, (n) => n.tagName === 'STYLE')[0];
    assert.ok(style.textContent.includes('touch-action:none'));
    assert.ok(style.textContent.includes('min-height:48px'));
    assert.ok(style.textContent.includes('touch-action:manipulation'));
    byClass(wroot, 'mg-btn').find((b) => b.textContent === '확인').click();
    const wbtn = byClass(wroot, 'mg-btn').find((b) => (b.textContent || '').startsWith('벽 1'));
    wbtn.click();
    assert.equal(wall.session.snapshot().counters[0], 1);
    wall.destroy();

    const slide = mountMiniGame(container, { id: 2, now: ck.now, scheduler: ck.scheduler });
    const sroot = container.children[0];
    byClass(sroot, 'mg-btn').find((b) => b.textContent === '확인').click();
    const tiles = byClass(sroot, 'mg-btn').filter((b) => b.textContent !== '확인' && b.textContent !== '나가기');
    tiles.find((b) => b.textContent === '7').click();
    assert.equal(slide.session.snapshot().board[7], 99);
    slide.destroy();

    const lock = mountMiniGame(container, { id: 4, now: ck.now, scheduler: ck.scheduler });
    const lroot = container.children[0];
    byClass(lroot, 'mg-btn').find((b) => b.textContent === '확인').click();
    byClass(lroot, 'mg-btn').find((b) => b.textContent === '▲').click();
    assert.equal(lock.session.snapshot().digits[0], 1);
    lock.destroy();
  });
});

/* ---- Pack1 top dead-band ghost controls ---- */
describe('minigames view: Pack1 top dead-band controls', () => {
  const pointerPress = (button, pointerType) => {
    button.dispatchEvent({ type: 'pointerdown', pointerId: 7, pointerType, bubbles: true });
    button.dispatchEvent({ type: 'pointerup', pointerId: 7, pointerType, bubbles: true });
    button.dispatchEvent({ type: 'click', detail: 1, pointerType, bubbles: true });
  };
  const keyboardClick = (button) => button.dispatchEvent({ type: 'click', detail: 0, bubbles: true });

  it('ignores pointer presses but keeps confirm, exit, and compatibility clicks keyboard-accessible', (t) => {
    useDom(t, { rasterSources: new Map(), imageDims: new Map() });
    const ck = clock();
    const exits = [];
    const handles = [];
    const mountNative = (id) => {
      const container = new El('div');
      const handle = mountMiniGame(container, {
        id, nativeKeyRender: true, now: ck.now, scheduler: ck.scheduler,
        onExit: (result) => exits.push(result),
      });
      handles.push(handle);
      return { handle, root: container.children[0] };
    };
    t.after(() => handles.forEach((handle) => handle.destroy()));

    const puzzle = mountNative(2);
    const puzzleConfirm = byClass(puzzle.root, 'mg-ghost').find((b) => b.textContent === '확인');
    const popupBefore = puzzle.handle.session.snapshot().popup;
    for (const pointerType of ['mouse', 'touch', 'pen']) pointerPress(puzzleConfirm, pointerType);
    assert.equal(puzzle.handle.session.snapshot().popup, popupBefore,
      'Pack1 ID2 pointer presses in the top band must not confirm');
    keyboardClick(puzzleConfirm);
    assert.equal(puzzle.handle.session.snapshot().popup, -1,
      'keyboard-generated click must still confirm');
    const slate = mountNative(3);
    keyboardClick(byClass(slate.root, 'mg-ghost').find((b) => b.textContent === '확인'));
    const layer = byClass(slate.root, 'mg-ghost').find((b) => b.textContent === '네모 2');
    pointerPress(layer, 'touch');
    assert.equal(slate.handle.session.snapshot().selectedLayer, 0);
    keyboardClick(layer);
    assert.equal(slate.handle.session.snapshot().selectedLayer, 1);
    const arrow = byClass(slate.root, 'mg-ghost').find((b) => b.getAttribute('aria-label') === '슬레이트 left 이동');
    const positionBefore = slate.handle.session.snapshot().positions[1];
    pointerPress(arrow, 'pen');
    assert.deepEqual(slate.handle.session.snapshot().positions[1], positionBefore,
      'Pack1 slate pointer press in the top band must not move a layer');
    keyboardClick(arrow);
    assert.notDeepEqual(slate.handle.session.snapshot().positions[1], positionBefore,
      'keyboard-generated click must still move the selected layer');
    const slateExit = byClass(slate.root, 'mg-ghost').find((b) => b.textContent === '나가기');
    pointerPress(slateExit, 'mouse');
    assert.equal(exits.length, 0, 'Pack1 ID3 pointer press in the top band must not exit');
    keyboardClick(slateExit);
    assert.equal(exits.length, 1, 'keyboard-generated click must still exit');

    const lock = mountNative(4);
    keyboardClick(byClass(lock.root, 'mg-ghost').find((b) => b.textContent === '확인'));
    const select = byClass(lock.root, 'mg-ghost').find((b) => b.textContent === '선택 2');
    const selectedBefore = lock.handle.session.snapshot().selectedDigit;
    pointerPress(select, 'pen');
    assert.equal(lock.handle.session.snapshot().selectedDigit, selectedBefore,
      'Pack1 lock pointer press in the top band must not select a digit');
    keyboardClick(select);
    assert.equal(lock.handle.session.snapshot().selectedDigit, 1,
      'keyboard-generated click must still select a digit');
  });

  it('keeps legacy ghost controls pointer-active without the Pack1 native route', (t) => {
    useDom(t, { rasterSources: new Map(), imageDims: new Map() });
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, { id: 3, now: ck.now, scheduler: ck.scheduler });
    t.after(() => handle.destroy());
    const root = container.children[0];
    keyboardClick(byClass(root, 'mg-ghost').find((b) => b.textContent === '확인'));
    const layer = byClass(root, 'mg-ghost').find((b) => b.textContent === '네모 2');
    pointerPress(layer, 'mouse');
    assert.equal(handle.session.snapshot().selectedLayer, 1,
      'non-Pack1 legacy mounts retain pointer activation');
  });
});

/* ---- production default-clock path + export surface ---- */

describe('minigames view: default clock + exports', () => {
  it('mounted view warms a hold on the real default clock', async (t) => {
    useDom(t, { rasterSources: new Map(), imageDims: new Map() });
    const ck = clock();
    // NOTE: no `now` passed — the controller must fall back to its
    // production default clock instead of throwing.
    const container = new El('div');
    const handle = mountMiniGame(container, { id: 1, scheduler: ck.scheduler });
    const root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    byClass(root, 'mg-hold')[0].dispatchEvent(ptr('pointerdown'));
    const deadline = Date.now() + 2000;
    while (Date.now() < deadline && handle.session.snapshot().heat[0] < 450) {
      await new Promise((r) => setTimeout(r, 10));
      ck.advance(25);
    }
    assert.ok(handle.session.snapshot().heat[0] >= 450,
      `mounted view must warm on default clock (got ${handle.session.snapshot().heat[0]})`);
    root.dispatchEvent(ptr('pointerup'));
    assert.equal(handle.session.snapshot().holding, null);
    handle.destroy();
  });

  it('view + index expose the complete integration surface', async (t) => {
    useDom(t, { rasterSources: new Map(), imageDims: new Map() });
    const viewMod = await import('../src/packs/rop1/presentation/minigames/view.js');
    const indexMod = await import('../src/packs/rop1/presentation/minigames/index.js');
    assert.equal(typeof viewMod.mountMiniGame, 'function');
    for (const k of [
      'MiniGameSession', 'createMiniGame', 'createMiniGameController',
      'applyMagentaKey', 'isMagentaKey', 'compositeSlate',
      'buildHostResolution', 'slateLimitsFromAssets',
      'validateId', 'successFlagFor',
    ]) {
      assert.equal(typeof indexMod[k], 'function', `index must export ${k}`);
    }
    assert.equal(indexMod.SLATE_BASE_W, 120);
    assert.equal(indexMod.SLATE_BASE_H, 146);
    assert.deepEqual([...indexMod.MINIGAME_IDS], [0, 1, 2, 3, 4, 5, 6]);
  });
});
