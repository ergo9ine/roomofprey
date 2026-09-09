/** Bounded ID0 original wall/hammer render regressions (pure + mounted view). */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  BREAK_ORDER_DRAW,
  buildWallDrawList,
  countWallParts,
  createWallVisual,
  wallCellRect,
  wallCursorOrigin,
  wallHitFromPoint,
  wallNormalizeFrame,
  wallVisualAdvanceAfterPaint,
  wallVisualOnHit,
  wallVisualOnShake,
  wallVisualProcessShake,
  WALL_BASE_H,
  WALL_BASE_W,
  WALL_BASE_X,
  WALL_BASE_Y,
  WALL_BORDER_RECTS,
  WALL_CROP,
  WALL_LOGICAL_H,
  WALL_LOGICAL_W,
  WALL_ORIGIN_X,
  WALL_ORIGIN_Y,
  WALL_TOUCH_CENTERS,
} from '../src/minigames/index.js';
import { mountMiniGame } from '../src/minigames/view.js';
import { breakMotion } from '../src/minigames/constants.js';

const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const wallEntry = spritesJson.sprites.find((e) => e.name === 's/_SPR_M_0_00');
const hammerEntry = spritesJson.sprites.find((e) => e.name === 's/_SPR_M_0_01');

const fresh = () => createWallVisual();
const draw = (counters, selected = 0, visual = fresh()) => buildWallDrawList({
  counters, selected, visual, wallEntry, hammerEntry,
});
const screenParts = (seg) => seg.parts.map((p) => [seg.x + p.x, seg.y + p.y, p.image, p.flags]);

/* ---- pure geometry: exact native contract probes ---- */

describe('minigame0 wall: native geometry + draw order', () => {
  it('logical frame, base, origin, crop, border, order', () => {
    assert.equal(WALL_LOGICAL_W, 240);
    assert.equal(WALL_LOGICAL_H, 400);
    assert.deepEqual([WALL_BASE_X, WALL_BASE_Y, WALL_BASE_W, WALL_BASE_H], [60, 127, 120, 146]);
    assert.deepEqual([WALL_ORIGIN_X, WALL_ORIGIN_Y], [96, 219]);
    assert.deepEqual(WALL_CROP, { sx: 43, sy: 30, w: 120, h: 146 });
    assert.deepEqual(WALL_BORDER_RECTS, [
      { x: 59, y: 126, w: 122, h: 1 },
      { x: 59, y: 126, w: 1, h: 148 },
      { x: 180, y: 126, w: 1, h: 148 },
      { x: 59, y: 273, w: 122, h: 1 },
    ]);
    assert.deepEqual([...BREAK_ORDER_DRAW], [1, 0, 2, 3, 5, 4]);
  });

  it('initial probe: draw order, base coords, first-part screens, idle hammer', () => {
    const dl = draw([0, 0, 0, 0, 0, 0], 0);
    assert.deepEqual(dl.walls.map((w) => w.seq), [1, 0, 2, 3, 5, 4]);
    assert.deepEqual([dl.base.x, dl.base.y], [60, 127]);
    const at = Object.fromEntries(dl.walls.map((w) => [w.seq, screenParts(w)[0].slice(0, 2)]));
    assert.deepEqual(at, {
      0: [63, 130], 1: [112, 127], 2: [60, 168],
      3: [116, 167], 4: [60, 218], 5: [96, 213],
    });
    const child = Object.fromEntries(dl.walls.map((w) => [w.seq, screenParts(w)[0][2]]));
    assert.deepEqual(child, { 0: 5, 1: 7, 2: 9, 3: 11, 4: 13, 5: 15 });
    assert.equal(dl.hammer.seq, 0);
    assert.equal(dl.hammer.frame, 0);
    assert.deepEqual([dl.hammer.x + dl.hammer.parts[0].x, dl.hammer.y + dl.hammer.parts[0].y], [92, 137]);
    assert.equal(dl.debris, null);
  });

  it('counters all5 swap to cracked children at the same geometry', () => {
    const dl = draw([5, 5, 5, 5, 5, 5], 0);
    assert.deepEqual(dl.walls.map((w) => w.motion), [2, 2, 2, 2, 2, 2]);
    const child = Object.fromEntries(dl.walls.map((w) => [w.seq, screenParts(w)[0][2]]));
    assert.deepEqual(child, { 0: 6, 1: 8, 2: 10, 3: 12, 4: 14, 5: 16 });
  });

  it('counters all10 draw exactly 67 stage-3 parts; all15 draw none, base remains', () => {
    assert.equal(countWallParts(draw([10, 10, 10, 10, 10, 10], 0)), 67);
    const gone = draw([15, 15, 15, 15, 15, 15], 0);
    assert.equal(countWallParts(gone), 0);
    assert.ok(gone.walls.every((w) => w.motion === 4 && w.parts.length === 0));
    assert.deepEqual([gone.base.x, gone.base.y], [60, 127]);
  });

  it('flags128 fragments stay at signed offsets, untransformed', () => {
    const dl = draw([10, 10, 10, 10, 10, 10], 0);
    const flagged = dl.walls.flatMap((w) => w.parts.map((p) => p.flags)).filter((f) => f === 128);
    assert.ok(flagged.length > 0, 'cracked walls carry flags128 entries');
    for (const w of dl.walls) {
      for (const p of w.parts) {
        assert.ok(Number.isInteger(p.x) && Number.isInteger(p.y));
        assert.ok(p.image >= 0 && p.image < 20);
      }
    }
  });

  it('cursor origins reuse the native fixed tables for all six regions', () => {
    assert.deepEqual(
      [0, 1, 2, 3, 4, 5].map((i) => [wallCursorOrigin(i).x, wallCursorOrigin(i).y]),
      [[83, 157], [147, 157], [83, 202], [147, 202], [83, 248], [147, 248]],
    );
  });

  it('touch mapping: native centers hit once; edges and the row-3 sliver miss', () => {
    WALL_TOUCH_CENTERS.forEach(([x, y], i) => assert.equal(wallHitFromPoint(x, y), i));
    assert.equal(wallHitFromPoint(59, 151), null);
    // Approved ROP1-B131 (S14-02): MiniGame_checkTouchRegion 0x52cbc..0x52cf4 includes x=180 and y=273; the port's 120x146 picture is x<180 and y<273. B01 still clamps the interior bottom pixels y=271..272.
    assert.equal(wallHitFromPoint(179, 151), 1);
    assert.equal(wallHitFromPoint(180, 151), null);
    assert.equal(wallHitFromPoint(90, 126), null);
    assert.equal(wallHitFromPoint(90, 274), null);
    assert.equal(wallHitFromPoint(90, 273), null);
    assert.equal(wallHitFromPoint(90, 272), 4);
    assert.equal(wallHitFromPoint(150, 271), 5);
    assert.equal(wallHitFromPoint(Number.NaN, 151), null);
  });

  it('cell rects tile the picture in 60x48 cells', () => {
    assert.deepEqual(
      [0, 1, 2, 3, 4, 5].map(wallCellRect),
      [
        { x: 60, y: 127, w: 60, h: 48 },
        { x: 120, y: 127, w: 60, h: 48 },
        { x: 60, y: 175, w: 60, h: 48 },
        { x: 120, y: 175, w: 60, h: 48 },
        { x: 60, y: 223, w: 60, h: 48 },
        { x: 120, y: 223, w: 60, h: 48 },
      ],
    );
  });

  it('source sprite JSON stays byte-identical across renders and advances', () => {
    const before = JSON.stringify([wallEntry, hammerEntry]);
    for (let i = 0; i < 5; i += 1) {
      let v = wallVisualOnHit(fresh(), { newMotion: 1, cell: i % 6 });
      v = wallVisualProcessShake(v, { x: 3, y: -4 });
      draw([i, i, i, i, i, i], i % 6, v);
      wallVisualAdvanceAfterPaint(v);
    }
    assert.equal(JSON.stringify([wallEntry, hammerEntry]), before);
  });
});

/* ---- pure visual state: debris / hammer / shake lifecycles ---- */

describe('minigame0 wall: hit / debris / hammer / shake lifecycles', () => {
  it('first non-breaking hit: debris frame0 + hammer frame0 at selected0', () => {
    const v = wallVisualOnHit(fresh(), { newMotion: 1, cell: 0 });
    assert.equal(v.debrisActive, true);
    assert.equal(v.debrisFrame, 0);
    assert.deepEqual([v.hammerSeq, v.hammerFrame], [1, 0]);
    const dl = draw([1, 0, 0, 0, 0, 0], 0, v);
    assert.deepEqual(
      dl.debris.parts.map((p) => [dl.debris.x + p.x, dl.debris.y + p.y]),
      [[82, 150], [78, 158], [97, 167]],
    );
    assert.deepEqual([dl.hammer.x + dl.hammer.parts[0].x, dl.hammer.y + dl.hammer.parts[0].y], [74, 139]);
  });

  it('no-input paints advance debris 0->1->2->clear and hammer 0->1->2->idle', () => {
    let v = wallVisualOnHit(fresh(), { newMotion: 1, cell: 0 });
    const frames = [];
    for (let i = 0; i < 4; i += 1) {
      const dl = draw([1, 0, 0, 0, 0, 0], 0, v);
      frames.push([dl.debris ? dl.debris.frame : null, dl.hammer.frame, dl.hammer.seq]);
      v = wallVisualAdvanceAfterPaint(v);
    }
    assert.deepEqual(frames, [[0, 0, 1], [1, 1, 1], [2, 2, 1], [null, 0, 0]]);
  });

  it('repeated hit restarts hammer only; debris continues', () => {
    let v = wallVisualOnHit(fresh(), { newMotion: 1, cell: 0 });
    v = wallVisualAdvanceAfterPaint(v); // debris 1, hammer 1
    v = wallVisualOnHit(v, { newMotion: 1, cell: 0 });
    assert.deepEqual([v.debrisActive, v.debrisFrame], [true, 1]);
    assert.deepEqual([v.hammerSeq, v.hammerFrame], [1, 0]);
  });

  it('capped extra hit still restarts hammer but starts no debris', () => {
    const v = wallVisualOnHit(fresh(), { newMotion: 4, cell: 0 });
    assert.deepEqual([v.hammerSeq, v.hammerFrame], [1, 0]);
    assert.equal(v.debrisActive, false);
  });

  it('breaking 15th hit starts no new debris, restarts hammer, arms 5-pass shake', () => {
    let v = wallVisualOnHit(fresh(), { newMotion: 1, cell: 0 });
    v = wallVisualAdvanceAfterPaint(v);
    v = wallVisualAdvanceAfterPaint(v);
    v = wallVisualAdvanceAfterPaint(v); // debris cleared, hammer idle
    assert.equal(v.debrisActive, false);
    v = wallVisualOnHit(v, { newMotion: 4, thresholdBreak: true, cell: 0 });
    assert.equal(v.debrisActive, false);
    assert.deepEqual([v.hammerSeq, v.hammerFrame], [1, 0]);
    assert.equal(v.shakeRemaining, 5);
  });

  it('shake processes 4/samples then zero on the fifth pass; finite', () => {
    let v = wallVisualOnShake(fresh());
    const seen = [];
    const samples = [{ x: 3, y: -4 }, { x: -5, y: 5 }, { x: 0, y: 0 }, { x: 5, y: 5 }];
    for (const s of samples) {
      v = wallVisualProcessShake(v, s);
      seen.push([v.shakeRemaining, v.shakeX, v.shakeY]);
    }
    v = wallVisualProcessShake(v, { x: 5, y: 5 }); // must be ignored: remaining hits 0
    seen.push([v.shakeRemaining, v.shakeX, v.shakeY]);
    assert.deepEqual(seen, [
      [4, 3, -4], [3, -5, 5], [2, 0, 0], [1, 5, 5], [0, 0, 0],
    ]);
    const idle = wallVisualProcessShake(v, { x: 1, y: 1 });
    assert.deepEqual([idle.shakeRemaining, idle.shakeX, idle.shakeY], [0, 0, 0]);
    assert.throws(() => wallVisualProcessShake(wallVisualOnShake(fresh())), TypeError);
  });

  it('Approved ROP1-B257: selection moves retarget the hammer but not the struck wall burst', () => {
    let v = wallVisualOnHit(fresh(), { newMotion: 1, cell: 0 });
    v = wallVisualAdvanceAfterPaint(v);
    const moved = draw([1, 0, 0, 0, 0, 0], 5, v);
    assert.deepEqual([moved.debris.x, moved.debris.y], [83, 157],
      'the chip burst stays on struck cell 0 (MiniGame_Render 0x55730 reads Break[1] at draw time in the APK)');
    assert.deepEqual([moved.hammer.x, moved.hammer.y], [147, 248]);
  });

  it('fixed shake offsets every layer identically', () => {
    const v = { ...fresh(), shakeX: 3, shakeY: -4 };
    const dl = draw([0, 0, 0, 0, 0, 0], 0, v);
    assert.deepEqual([dl.base.x, dl.base.y], [63, 123]);
    assert.deepEqual([dl.hammer.x, dl.hammer.y], [86, 153]);
    assert.ok(dl.walls.every((w) => w.x === 99 && w.y === 215));
  });

  it('frame normalization mirrors the native reset-to-0 rule', () => {
    assert.equal(wallNormalizeFrame(-1, 3), 0);
    assert.equal(wallNormalizeFrame(3, 3), 0);
    assert.equal(wallNormalizeFrame(2, 3), 2);
    assert.equal(wallNormalizeFrame(0, 0), null);
    assert.equal(breakMotion(4), 1);
    assert.equal(breakMotion(9), 2);
    assert.equal(breakMotion(14), 3);
    assert.equal(breakMotion(15), 4);
  });
});

/* ---- mounted view: persistent canvas, overlay cells, no-asset limit ---- */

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
    if (typeof ev.preventDefault !== 'function') ev.preventDefault = () => {};
    if (typeof ev.stopPropagation !== 'function') ev.stopPropagation = () => {};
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
}

class CanvasEl extends El {
  constructor(trackPixels = false) {
    super('canvas');
    this.calls = [];
    this._ctx = null;
    this._trackPixels = trackPixels;
    this._w = 0;
    this._h = 0;
    this._pixels = new Uint8ClampedArray(0);
    if (!trackPixels) {
      this.width = 0;
      this.height = 0;
    }
  }
  _realloc() {
    this._pixels = new Uint8ClampedArray(Math.max(0, this._w) * Math.max(0, this._h) * 4);
  }
  get width() { return this._trackPixels ? this._w : this._plainW; }
  set width(v) {
    if (this._trackPixels) { this._w = v; this._realloc(); }
    else this._plainW = v;
  }
  get height() { return this._trackPixels ? this._h : this._plainH; }
  set height(v) {
    if (this._trackPixels) { this._h = v; this._realloc(); }
    else this._plainH = v;
  }
  getContext(kind) {
    if (kind !== '2d') return null;
    if (!this._ctx) {
      const canvas = this;
      const writeProbe = (dx, dy, dw, dh, sample) => {
        for (let row = 0; row < dh; row += 1) {
          for (let col = 0; col < dw; col += 1) {
            const di = ((dy + row) * canvas._w + (dx + col)) * 4;
            if (di < 0 || di + 3 >= canvas._pixels.length) continue;
            const rgba = sample(col, row);
            canvas._pixels[di] = rgba[0];
            canvas._pixels[di + 1] = rgba[1];
            canvas._pixels[di + 2] = rgba[2];
            canvas._pixels[di + 3] = rgba[3];
          }
        }
      };
      this._ctx = {
        imageSmoothingEnabled: true,
        _fill: '#000',
        canvas,
        drawImage(src, ...args) {
          canvas.calls.push(['drawImage', src, ...args]);
          if (!canvas._trackPixels) return;
          if (args.length === 2) {
            const w = src.width || src.naturalWidth || 0;
            const h = src.height || src.naturalHeight || 0;
            // Map-19 background is the only 206x206 decode in this fixture.
            const color = w === 206 && h === 206 ? [131, 133, 138, 255] : [0, 0, 0, 255];
            writeProbe(args[0] | 0, args[1] | 0, w, h, () => color);
          } else if (args.length === 8 && src._pixels) {
            const [sx, sy, sw, sh, dx, dy, dw, dh] = args;
            writeProbe(dx, dy, dw, dh, (col, row) => {
              const sx0 = sx + Math.floor((col * sw) / dw);
              const sy0 = sy + Math.floor((row * sh) / dh);
              const si = (sy0 * src.width + sx0) * 4;
              return src._pixels.subarray(si, si + 4);
            });
          }
        },
        fillRect(...args) { canvas.calls.push(['fillRect', canvas._ctx._fill, ...args]); },
        clearRect(...args) { canvas.calls.push(['clearRect', ...args]); },
        getImageData(x, y, w, h) {
          if (!canvas._trackPixels) {
            return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
          }
          const data = new Uint8ClampedArray(w * h * 4);
          for (let row = 0; row < h; row += 1) {
            for (let col = 0; col < w; col += 1) {
              const si = ((y + row) * canvas._w + (x + col)) * 4;
              data.set(canvas._pixels.subarray(si, si + 4), (row * w + col) * 4);
            }
          }
          return { width: w, height: h, data };
        },
        putImageData(img, dx = 0, dy = 0) {
          canvas.calls.push(['putImageData', img.width, img.height, dx, dy]);
          if (!canvas._trackPixels) return;
          const w = img.width;
          const h = img.height;
          for (let row = 0; row < h; row += 1) {
            for (let col = 0; col < w; col += 1) {
              const di = ((dy + row) * canvas._w + (dx + col)) * 4;
              if (di < 0 || di + 3 >= canvas._pixels.length) continue;
              canvas._pixels.set(img.data.subarray((row * w + col) * 4, (row * w + col) * 4 + 4), di);
            }
          }
        },
        createImageData(w, h) {
          return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
        },
      };
      Object.defineProperty(this._ctx, 'fillStyle', {
        get() { return this._fill; },
        set(v) { this._fill = String(v); },
      });
    }
    return this._ctx;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: this.width || 240, height: this.height || 400 };
  }
}

function makeDom({ imageDims, trackPixels } = {}) {
  const dims = imageDims ?? new Map();
  const pendingImages = [];
  const canvases = [];
  class FakeImage {
    set src(u) {
      this._src = u;
      const d = dims.get(u) || { w: 8, h: 8 };
      this.naturalWidth = d.w;
      this.naturalHeight = d.h;
      this.width = d.w;
      this.height = d.h;
      pendingImages.push(() => { if (this.onload) this.onload(); });
    }
    get src() { return this._src; }
  }
  const win = { addEventListener() {} };
  const document = {
    activeElement: null,
    createElement(tag) {
      if (tag === 'canvas') {
        const c = new CanvasEl(!!trackPixels);
        canvases.push(c);
        return c;
      }
      return new El(tag);
    },
  };
  return { document, window: win, FakeImage, canvases, flushImages: () => { pendingImages.splice(0).forEach((j) => j()); } };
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
  t.afterEach(() => {
    globalThis.document = prevGlobals.document;
    globalThis.window = prevGlobals.window;
    globalThis.Image = prevGlobals.Image;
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
    frames(n = 1) {
      for (let i = 0; i < n; i += 1) {
        t += 16;
        const jobs = [...pending.values()];
        pending.clear();
        for (const cb of jobs) cb(t);
      }
    },
  };
}

describe('minigame0 view: persistent canvas + overlay cells + no-asset limit', () => {
  it('canvas 240x400 persists across phases; grid only while active; labels stay test-readable', async (t) => {
    useDom(t);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, { id: 0, now: ck.now, scheduler: ck.scheduler });
    const root = container.children[0];
    const canvas = () => byClass(root, 'mg-wall')[0];
    const grid = () => byClass(root, 'mg-wall-grid')[0];
    assert.ok(canvas(), 'canvas mounted during instructions');
    assert.equal(canvas().width, 240);
    assert.equal(canvas().height, 400);
    assert.equal(grid(), undefined, 'no hit grid during instructions');
    const firstCanvas = canvas();
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    assert.ok(grid(), 'grid mounted for interaction');
    const cells = byClass(grid(), 'mg-btn');
    assert.equal(cells.length, 6);
    cells.forEach((b, i) => {
      assert.equal(b.textContent, `벽 ${i + 1}: 0/15`);
      assert.equal(b.getAttribute('aria-label'), `벽 ${i + 1}: 0/15`);
    });
    cells[2].click();
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 1, 0, 0, 0]);
    assert.equal(byClass(grid(), 'mg-btn')[2].textContent, '벽 3: 1/15');
    // Win all six: canvas identity persists, grid is removed on result.
    for (let r = 0; r < 6; r += 1) {
      for (let i = handle.session.snapshot().counters[r]; i < 15; i += 1) {
        byClass(root, 'mg-wall-grid')[0].children[r].click();
      }
    }
    assert.equal(handle.session.snapshot().popup, 2);
    assert.equal(canvas(), firstCanvas, 'same canvas object across popup changes');
    assert.equal(grid(), undefined, 'result removes the grid as before');
    const notes = byClass(root, 'mg-note');
    assert.ok(notes.some((n) => (n.textContent || '').includes('assets')),
      'missing art failure is explicit, never a fake visual success');
    handle.destroy();
  });

  it('canvas tap at a native center selects and hits exactly once; outside misses', async (t) => {
    useDom(t);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, { id: 0, now: ck.now, scheduler: ck.scheduler });
    const root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    const stage = byClass(root, 'mg-wall-stage')[0];
    stage.dispatchEvent({ type: 'pointerdown', bubbles: true, clientX: 150, clientY: 199 });
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 0, 1, 0, 0]);
    assert.equal(handle.session.snapshot().selected, 3);
    stage.dispatchEvent({ type: 'pointerdown', bubbles: true, clientX: 10, clientY: 10 });
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 0, 1, 0, 0]);
    stage.dispatchEvent({ type: 'pointerdown', bubbles: true, clientX: 90, clientY: 272 });
    // Move back means: native includes far edge y=272 in row 2 (region 4), so counter 4 increments.
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 0, 1, 1, 0]);
    handle.destroy();
  });

  it('destroyed mounts take zero late writes from resolving art', async (t) => {
    const dom = useDom(t);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, {
      id: 0,
      now: ck.now,
      scheduler: ck.scheduler,
      assets: {
        groupChildren: (name) => {
          if (name === 'i/_IMG_M_0_00') return Array.from({ length: 20 }, (_, i) => ({ url: `w${i}` }));
          if (name === 'i/_IMG_M_0_01') return [{ url: 'h0' }, { url: 'h1' }, { url: 'h2' }];
          if (name === 'mt/_IMG_M_19') return [{ url: 'bg' }];
          throw new Error(`unknown ${name}`);
        },
        sprite: (name) => {
          if (name === 's/_SPR_M_0_00') return wallEntry;
          if (name === 's/_SPR_M_0_01') return hammerEntry;
          throw new Error(`unknown ${name}`);
        },
      },
    });
    handle.destroy();
    assert.equal(container.children.length, 0);
    // Late asset settlements (packed onloads, PNG rejections) must write nothing.
    dom.flushImages();
    await new Promise((r) => setTimeout(r, 0));
    ck.frames(5);
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(container.children.length, 0);
  });
});

/* ---- host-pause gate: every view input silently no-ops while inactive ---- */

describe('minigame0 view: host-pause blocks every input silently', () => {
  it('paused confirm/click/keys/taps change nothing, banner nothing; resume works once', async (t) => {
    useDom(t);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, { id: 0, now: ck.now, scheduler: ck.scheduler });
    const root = container.children[0];
    const note = () => byClass(root, 'mg-note')[0].textContent;
    const beforeNote = note();
    // Paused instructions: confirm is a silent no-op (still popup 0).
    handle.controller.setActive(false);
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    assert.equal(handle.session.snapshot().popup, 0);
    assert.equal(note(), beforeNote);
    // Resume exactly (twice is one resume): confirm enters play, no hit.
    handle.controller.setActive(true);
    handle.controller.setActive(true);
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    assert.equal(handle.session.snapshot().popup, -1);
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    // Paused mid-play: buttons, keys, and canvas taps all no-op at once.
    handle.controller.setActive(false);
    byClass(root, 'mg-wall-grid')[0].children[0].click();
    root.dispatchEvent({ type: 'keydown', key: '5', bubbles: true });
    root.dispatchEvent({ type: 'keydown', key: 'ArrowRight', bubbles: true });
    byClass(root, 'mg-wall-stage')[0].dispatchEvent(
      { type: 'pointerdown', bubbles: true, clientX: 90, clientY: 151 });
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    assert.equal(handle.session.snapshot().selected, 0);
    assert.equal(handle.session.snapshot().popup, -1);
    assert.equal(handle.session.peekResult(), null);
    assert.equal(note(), beforeNote);
    // Queued-while-paused hits must not exist: resume then paint stays clean.
    handle.controller.setActive(true);
    ck.frames(3);
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    byClass(root, 'mg-wall-grid')[0].children[0].click();
    assert.deepEqual(handle.session.snapshot().counters, [1, 0, 0, 0, 0, 0]);
    handle.destroy();
  });

  it('no successful completion is reachable while host-paused', async (t) => {
    useDom(t);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, { id: 0, now: ck.now, scheduler: ck.scheduler });
    const root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    handle.controller.setActive(false);
    for (let r = 0; r < 6; r += 1) {
      for (let i = 0; i < 15; i += 1) {
        byClass(root, 'mg-wall-grid')[0].children[r].click();
      }
    }
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    assert.equal(handle.session.snapshot().popup, -1);
    assert.equal(handle.session.peekResult(), null);
    handle.destroy();
  });
});

describe('minigames view: host-pause blocks other families consistently', () => {
  it('sliding tiles, lock digits, and steam holds all no-op while paused', async (t) => {
    useDom(t);
    const ck = clock();
    const container = new El('div');
    const slide = mountMiniGame(container, { id: 2, now: ck.now, scheduler: ck.scheduler });
    let root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    slide.controller.setActive(false);
    const boardBefore = [...slide.session.snapshot().board];
    byClass(root, 'mg-btn').find((b) => b.textContent === '7').click();
    assert.deepEqual(slide.session.snapshot().board, boardBefore);
    slide.controller.setActive(true);
    byClass(root, 'mg-btn').find((b) => b.textContent === '7').click();
    assert.notDeepEqual(slide.session.snapshot().board, boardBefore);
    slide.destroy();

    const lock = mountMiniGame(container, { id: 4, now: ck.now, scheduler: ck.scheduler });
    root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    lock.controller.setActive(false);
    byClass(root, 'mg-btn').find((b) => b.textContent === '▲').click();
    assert.deepEqual(lock.session.snapshot().digits, [0, 0, 0]);
    lock.controller.setActive(true);
    byClass(root, 'mg-btn').find((b) => b.textContent === '▲').click();
    assert.deepEqual(lock.session.snapshot().digits, [1, 0, 0]);
    // Paused confirm is a silent no-op, never a premature answer check.
    lock.controller.setActive(false);
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    assert.equal(lock.session.snapshot().popup, -1);
    lock.destroy();

    const steam = mountMiniGame(container, { id: 1, now: ck.now, scheduler: ck.scheduler });
    root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    steam.controller.setActive(false);
    byClass(root, 'mg-hold')[0].dispatchEvent({ type: 'pointerdown', pointerId: 7, bubbles: true });
    assert.equal(steam.session.snapshot().holding, null);
    root.dispatchEvent({ type: 'pointerup', pointerId: 7, bubbles: true });
    assert.equal(steam.session.snapshot().holding, null);
    steam.controller.setActive(true);
    byClass(root, 'mg-hold')[0].dispatchEvent({ type: 'pointerdown', pointerId: 7, bubbles: true });
    assert.equal(steam.session.snapshot().holding?.index, 0);
    root.dispatchEvent({ type: 'pointerup', pointerId: 7, bubbles: true });
    assert.equal(steam.session.snapshot().holding, null);
    steam.destroy();
  });
});

/* ---- original art on screen: transparent cells + native layer draws ---- */

function wallAssets() {
  return {
    groupChildren: (name) => {
      if (name === 'i/_IMG_M_0_00') return Array.from({ length: 20 }, (_, i) => ({ url: `w${i}` }));
      if (name === 'i/_IMG_M_0_01') return [{ url: 'h0' }, { url: 'h1' }, { url: 'h2' }];
      if (name === 'mt/_IMG_M_19') return [{ url: 'bg' }];
      throw new Error(`unknown ${name}`);
    },
    sprite: (name) => {
      if (name === 's/_SPR_M_0_00') return wallEntry;
      if (name === 's/_SPR_M_0_01') return hammerEntry;
      throw new Error(`unknown ${name}`);
    },
  };
}

// Minimal valid PNG (signature + IHDR + IEND, no tRNS) for the native
// PNG-path stubs below.
function tinyPng() {
  const bytes = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const chunk = (kind, data) => {
    bytes.push((data.length >>> 24) & 255, (data.length >>> 16) & 255,
      (data.length >>> 8) & 255, data.length & 255);
    for (const c of kind) bytes.push(c.charCodeAt(0));
    bytes.push(...data, 0, 0, 0, 0);
  };
  chunk('IHDR', [0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]);
  chunk('IEND', []);
  return new Uint8Array(bytes);
}

// Native PNG-path stubs shared by the art tests below: scripted decode
// sizes in fixture call order (hammer 0/1/base, background).
function stubWallPng(t) {
  const prevFetch = globalThis.fetch;
  const prevBitmap = globalThis.createImageBitmap;
  const sizes = [[26, 45], [23, 45], [120, 146], [206, 206]];
  globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => tinyPng().buffer });
  globalThis.createImageBitmap = async () => {
    const [width, height] = sizes.shift() || [8, 8];
    return { width, height };
  };
  t.afterEach(() => {
    globalThis.fetch = prevFetch;
    if (prevBitmap === undefined) delete globalThis.createImageBitmap;
    else globalThis.createImageBitmap = prevBitmap;
  });
}

async function settleArt(dom, ck, frames = 2) {
  dom.flushImages();
  await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setTimeout(r, 0));
  ck.frames(frames);
  await new Promise((r) => setTimeout(r, 0));
}

describe('minigame0 view: art-cell overlay contract', () => {
  it('hover never outlines art cells; focus-visible rings with labels transparent', async (t) => {
    stubWallPng(t);
    const dom = useDom(t);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, {
      id: 0, now: ck.now, scheduler: ck.scheduler, assets: wallAssets(),
    });
    const root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    await settleArt(dom, ck);
    const style = walk(root, (n) => n.tagName === 'STYLE')[0].textContent;
    // Pointer hover on art cells draws no outline (global .panel
    // button:hover would otherwise paint a blue rectangle over art).
    assert.ok(style.includes('.mg-wall-grid.mg-wall-art > button.mg-btn:hover'));
    const hoverRule = style.slice(style.indexOf('.mg-wall-grid.mg-wall-art > button.mg-btn:hover'));
    assert.ok(hoverRule.startsWith('.mg-wall-grid.mg-wall-art > button.mg-btn:hover{outline:none;'));
    // Keyboard focus keeps the visible ring but never reveals counters.
    const focusRule = style.slice(style.indexOf('.mg-wall-grid.mg-wall-art > button.mg-btn:focus-visible'));
    assert.ok(focusRule.includes('outline:2px solid #fff'));
    assert.ok(focusRule.startsWith('.mg-wall-grid.mg-wall-art > button.mg-btn:focus-visible{outline:2px solid #fff;'
      + 'outline-offset:-2px;border-color:transparent;color:transparent;text-shadow:none;}'));
    // DOM names stay intact for screen readers and existing UI tests.
    const cells = byClass(root, 'mg-wall-grid')[0].children;
    assert.equal(cells[0].textContent, '벽 1: 0/15');
    assert.equal(cells[0].getAttribute('aria-label'), '벽 1: 0/15');
    handle.destroy();
  });

  it('no-asset fallback keeps clearly labeled controls', async (t) => {
    useDom(t);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, { id: 0, now: ck.now, scheduler: ck.scheduler });
    const root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    const grid = byClass(root, 'mg-wall-grid')[0];
    assert.ok(!grid.className.split(' ').includes('mg-wall-art'));
    const style = walk(root, (n) => n.tagName === 'STYLE')[0].textContent;
    assert.ok(style.includes('.mg-wall-grid > button.mg-btn{'));
    handle.destroy();
  });
});

describe('minigame0 view: original art stage draws native layers', () => {
  it('loads packed + PNG art, marks transparent cells, paints base/walls/hammer', async (t) => {
    const restore = stubWallPng(t);
    void restore;
    const dom = useDom(t);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, {
      id: 0, now: ck.now, scheduler: ck.scheduler, assets: wallAssets(),
    });
    const root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    dom.flushImages();
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    ck.frames(2);
    await new Promise((r) => setTimeout(r, 0));
    const grid = byClass(root, 'mg-wall-grid')[0];
    assert.ok(grid.className.split(' ').includes('mg-wall-art'),
      'cells go visually transparent once original art is on screen');
    assert.equal(byClass(root, 'mg-note')[0].textContent, '');
    // Cached background canvas: 12 bands + dimmed 120x146 crop + border.
    const cache = dom.canvases.find((c) => c.width === 240 && c.height === 400 && c.className !== 'mg-wall');
    assert.ok(cache, 'background cache canvas built');
    const fills = cache.calls.filter((c) => c[0] === 'fillRect');
    assert.ok(fills.some((c) => c[1] === 'rgb(97,97,94)' && c[2] === 0 && c[3] === 0 && c[4] === 240 && c[5] === 33));
    assert.ok(fills.some((c) => c[1] === 'rgb(70,70,70)' && c[2] === 59 && c[3] === 126 && c[4] === 122 && c[5] === 1));
    // DM_FillRectAlphaRGB 0x32d00 dims the crop in RGB565, not Canvas rgba.
    assert.ok(!fills.some((c) => String(c[1]).startsWith('rgba(0,0,0')));
    const puts = cache.calls.filter((c) => c[0] === 'putImageData');
    assert.ok(puts.some((c) => c[1] === 120 && c[2] === 146),
      'native alpha blend covers the 120x146 crop at (60,127)');
    const crops = cache.calls.filter((c) => c[0] === 'drawImage' && c.length === 10);
    assert.ok(crops.some((c) => c[2] === 43 && c[3] === 30 && c[4] === 120 && c[5] === 146
      && c[6] === 60 && c[7] === 127 && c[8] === 120 && c[9] === 146));
    // Visible canvas: cache copy, base at (60,127), wall part at (112,127).
    const canvas = byClass(root, 'mg-wall')[0];
    const flat = canvas.calls.filter((c) => c[0] === 'drawImage' && c.length === 4);
    assert.ok(flat.some((c) => c[2] === 0 && c[3] === 0), 'full-frame cache copy');
    assert.ok(flat.some((c) => c[2] === 60 && c[3] === 127), 'recovered base child2');
    assert.ok(flat.some((c) => c[1]?._src === 'w7' && c[2] === 112 && c[3] === 127),
      'wall sequence draw order reaches (112,127)');
    assert.ok(flat.some((c) => c[1]?.width === 23 && c[1]?.height === 45 && c[2] === 92 && c[3] === 137),
      'idle hammer at (92,137)');
    // One real hit paints packed debris fragments on the next frames.
    byClass(root, 'mg-wall-grid')[0].children[0].click();
    ck.frames(1);
    const after = canvas.calls.filter((c) => c[0] === 'drawImage' && c.length === 4);
    assert.ok(after.some((c) => c[1]?._src === 'w19'), 'debris fragments draw from packed children');
    handle.destroy();
  });

  it('dims the cached wall crop with DM_FillRectAlphaRGB RGB565, not Canvas source-over', async (t) => {
    // MiniGame_Initialize 0x55bcc bl DM_FillRectAlphaRGB 0x32b0c, alpha 150,
    // black, over the centered 120x146 crop. RGB565 loop 0x32d00..0x32d50:
    // unpacked 131/133/138 -> 128/132/136, weight 105, packed back to
    // [48, 52, 48, 255]. Canvas source-over of the same source is ~[54, 55, 57].
    stubWallPng(t);
    const dom = useDom(t, { trackPixels: true });
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, {
      id: 0, now: ck.now, scheduler: ck.scheduler, assets: wallAssets(),
    });
    const root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    await settleArt(dom, ck);
    const cache = dom.canvases.find((c) => c.width === 240 && c.height === 400 && c.className !== 'mg-wall');
    assert.ok(cache, 'background cache canvas built');
    const ctx = cache.getContext('2d');
    const inside = [...ctx.getImageData(60, 127, 1, 1).data];
    const outside = [...ctx.getImageData(59, 127, 1, 1).data];
    assert.deepEqual(inside, [48, 52, 48, 255],
      'crop pixel (60,127) is the RGB565 alpha-150 blend of source (131,133,138)');
    assert.notDeepEqual(outside, [48, 52, 48, 255],
      'the dim rect starts at x=60; the border column stays undimmed');
    const blend = cache.calls.find((c) => c[0] === 'putImageData' && c[1] === 120 && c[2] === 146);
    assert.deepEqual(blend?.slice(3), [60, 127], 'putImageData lands on the native crop origin');
    handle.destroy();
  });
});

describe('minigame0 view: original input and scheduled render ownership', () => {
  it('keyboard hits reach hammer/debris and input redraws consume no animation frame', async (t) => {
    stubWallPng(t);
    const dom = useDom(t), ck = clock(), container = new El('div');
    const handle = mountMiniGame(container, { id: 0, now: ck.now, scheduler: ck.scheduler, assets: wallAssets() });
    try {
      const root = container.children[0];
      byClass(root, 'mg-btn').find(b => b.textContent === '확인').click();
      await settleArt(dom, ck);
      const canvas = byClass(root, 'mg-wall')[0];
      const draw = action => { canvas.calls.length = 0; action(); return canvas.calls.filter(c => c[0] === 'drawImage' && c.length === 4); };
      const debris = calls => calls.filter(c => /^w(?:17|18|19)$/.test(c[1]?._src)).map(c => [c[1]._src, c[2], c[3]]);
      const first = [['w19', 82, 150], ['w19', 78, 158], ['w17', 97, 167]];
      const input = draw(() => root.dispatchEvent({ type: 'keydown', key: '5', code: 'Digit5', bubbles: true }));
      assert.equal(handle.session.snapshot().counters[0], 1);
      assert.deepEqual(debris(input), first, 'ID0 must not be swallowed by the generic counter-only controller route');
      assert.ok(input.some(c => c[1]?.width === 26 && c[1]?.height === 45 && c[2] === 74 && c[3] === 139));
      for (let i = 0; i < 3; i++) assert.deepEqual(debris(draw(() => handle.controller.sync())), first);
      assert.deepEqual(debris(draw(() => ck.frames(1))), first, 'first native Render draws frame 0, not input-paint frame 1');
      assert.deepEqual(debris(draw(() => ck.frames(1))), [
        ['w18', 65, 164], ['w18', 97, 144], ['w19', 83, 158], ['w17', 88, 127], ['w17', 59, 184],
      ]);
      assert.deepEqual(debris(draw(() => ck.frames(1))), [
        ['w18', 45, 147], ['w17', 134, 130], ['w17', 103, 192], ['w17', 75, 99],
      ]);
      assert.deepEqual(debris(draw(() => ck.frames(1))), []);
    } finally { handle.destroy(); }
  });

  it('a threshold break consumes four RNG pairs only on scheduled process/render passes', async (t) => {
    stubWallPng(t);
    const dom = useDom(t), ck = clock(), container = new El('div');
    let samples = 0;
    const handle = mountMiniGame(container, { id: 0, now: ck.now, scheduler: ck.scheduler, assets: wallAssets(),
      nativeRandom: { range(lo, hi) { assert.deepEqual([lo, hi], [-5, 5]); samples++; return 0; } } });
    try {
      const root = container.children[0], confirm = byClass(root, 'mg-btn').find(b => b.textContent === '확인');
      confirm.click(); await settleArt(dom, ck);
      for (let i = 0; i < 14; i++) { confirm.click(); ck.frames(1); }
      assert.equal(samples, 0);
      confirm.click();
      assert.equal(handle.session.snapshot().counters[0], 15);
      assert.equal(samples, 0, 'input paint must not use a shake process pass');
      for (let i = 0; i < 4; i++) {
        handle.controller.sync(); handle.controller.sync();
        assert.equal(samples, i * 2, 'repaints must not consume native random history');
        ck.frames(1); assert.equal(samples, (i + 1) * 2);
      }
      ck.frames(1); assert.equal(samples, 8, 'fifth process clears shake without sampling');
      confirm.click(); ck.frames(1);
      assert.equal(handle.session.snapshot().counters[0], 15);
      assert.equal(samples, 8, 'capped hits restart the hammer but not the threshold shake');
    } finally { handle.destroy(); }
  });
});
