// Approved ROP1-B257 (S13-Y02): the Break chip burst belongs to the wall that
// was struck. Native MiniGame_KeyProc 0x54980/0x54ce0 only sets Break[0]=1
// (0x54d04), and MiniGame_Render 0x55730 reads Break[1] (the cursor cell) at
// draw time, so the APK moves the burst when the cursor moves during its three
// frames. Pack 1 anchors the burst on the struck cell; a hit on another wall
// while it runs moves only its anchor there and keeps its frame counter
// (S13-03); the hammer keeps following the cursor.
// These tests drive the mounted view's real hit queue + paintWall path.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { deflateSync } from 'node:zlib';
import { mountMiniGame } from '../src/minigames/view.js';

const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const wallEntry = spritesJson.sprites.find((e) => e.name === 's/_SPR_M_0_00');
const hammerEntry = spritesJson.sprites.find((e) => e.name === 's/_SPR_M_0_01');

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
  constructor() {
    super('canvas');
    this.calls = [];
    this._ctx = null;
    this._w = 0;
    this._h = 0;
  }
  get width() { return this._w; }
  set width(v) { this._w = v; }
  get height() { return this._h; }
  set height(v) { this._h = v; }
  getContext(kind) {
    if (kind !== '2d') return null;
    if (!this._ctx) {
      const canvas = this;
      this._ctx = {
        imageSmoothingEnabled: true,
        canvas,
        drawImage(...args) { canvas.calls.push(['drawImage', ...args]); },
        fillRect(...args) { canvas.calls.push(['fillRect', canvas._ctx.fillStyle, ...args]); },
        clearRect(...args) { canvas.calls.push(['clearRect', ...args]); },
        getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
        putImageData(...args) { canvas.calls.push(['putImageData', ...args]); },
        createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
      };
      this._ctx.fillStyle = '#000';
    }
    return this._ctx;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: this.width || 240, height: this.height || 400 };
  }
}

function makeDom() {
  const pendingImages = [];
  const canvases = [];
  class FakeImage {
    set src(u) {
      this._src = u;
      const d = { w: 8, h: 8 };
      this.naturalWidth = d.w;
      this.naturalHeight = d.h;
      this.width = d.w;
      this.height = d.h;
      pendingImages.push(() => { if (this.onload) this.onload(); });
    }
    get src() { return this._src; }
  }
  const document = {
    activeElement: null,
    createElement(tag) {
      if (tag === 'canvas') {
        const c = new CanvasEl();
        canvases.push(c);
        return c;
      }
      return new El(tag);
    },
  };
  return { document, window: { addEventListener() {} }, FakeImage, canvases,
    flushImages: () => { pendingImages.splice(0).forEach((j) => j()); } };
}

function crc32(bytes) {
  let value = 0xffffffff;
  for (const byte of bytes) {
    value ^= byte;
    for (let i = 0; i < 8; i += 1) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  }
  return (value ^ 0xffffffff) >>> 0;
}

function fixturePng(width, height) {
  const chunk = (type, bytes) => {
    const result = Buffer.alloc(bytes.length + 12);
    result.writeUInt32BE(bytes.length);
    result.write(type, 4);
    bytes.copy(result, 8);
    result.writeUInt32BE(crc32(result.subarray(4, result.length - 4)), result.length - 4);
    return result;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.alloc((width * 4 + 1) * height))), chunk('IEND', Buffer.alloc(0))]);
}

function installDom(t) {
  const dom = makeDom();
  const prev = {
    document: globalThis.document, window: globalThis.window, Image: globalThis.Image,
    fetch: globalThis.fetch, createImageBitmap: globalThis.createImageBitmap,
  };
  globalThis.document = dom.document;
  globalThis.window = dom.window;
  globalThis.Image = dom.FakeImage;
  // PNG loader (renderer.js rule): a real PNG signature/IHDR reaches the
  // fixture decoder; createImageBitmap reports the real scripted dimensions.
  const dims = new Map([['h0', [26, 45]], ['h1', [23, 45]], ['h2', [120, 146]], ['bg', [206, 206]]]);
  globalThis.fetch = async (url) => {
    const [width, height] = dims.get(url) ?? [8, 8];
    const bytes = fixturePng(width, height);
    return { ok: true, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
  };
  globalThis.createImageBitmap = async (blob) => {
    const bytes = Buffer.from(await blob.arrayBuffer());
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  };
  t.afterEach(() => {
    globalThis.document = prev.document;
    globalThis.window = prev.window;
    globalThis.Image = prev.Image;
    globalThis.fetch = prev.fetch;
    if (prev.createImageBitmap === undefined) delete globalThis.createImageBitmap;
    else globalThis.createImageBitmap = prev.createImageBitmap;
  });
  return dom;
}

function wallAssets() {
  return {
    groupChildren: (name) => {
      if (name === 'i/_IMG_M_0_00') return Array.from({ length: 20 }, (_, i) => ({ url: `w${i}` }));
      if (name === 'i/_IMG_M_0_01') return [{ url: 'h0' }, { url: 'h1' }, { url: 'h2' }];
      if (name === 'mt/_IMG_M_19') return [{ url: 'bg' }];
      if (name === 'p/_IMG_G_UI') return Array.from({ length: 5 }, () => ({ url: 'hud' }));
      if (name === 'p/RMGC') return Array.from({ length: 5 }, () => ({ url: 'arrow' }));
      throw new Error(`unknown ${name}`);
    },
    sprite: (name) => {
      if (name === 's/_SPR_M_0_00') return wallEntry;
      if (name === 's/_SPR_M_0_01') return hammerEntry;
      throw new Error(`unknown ${name}`);
    },
  };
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

async function settle(dom, ck) {
  dom.flushImages();
  for (let i = 0; i < 4; i += 1) await new Promise((r) => setTimeout(r, 0));
  ck.frames(2);
  for (let i = 0; i < 2; i += 1) await new Promise((r) => setTimeout(r, 0));
}

async function mount(t) {
  const dom = installDom(t);
  const ck = clock();
  const container = new El('div');
  const handle = mountMiniGame(container, {
    id: 0,
    nativeKeyRender: true,
    now: ck.now,
    scheduler: ck.scheduler,
    assets: wallAssets(),
  });
  t.after(() => handle.destroy());
  const root = container.children[0];
  await settle(dom, ck);
  await handle.firstPaint;
  const wall = byClass(root, 'mg-wall')[0];
  const confirm = byClass(root, 'mg-btn').find((b) => b.textContent === '확인');
  const press = (key) => root.dispatchEvent({ type: 'keydown', key, bubbles: true });
  // popup 0 is painted first; the first OK dismisses it in one scheduled Render.
  confirm.click();
  ck.frames(1);
  assert.equal(handle.session.snapshot().popup, -1);
  const debrisDraws = () => {
    wall.calls.length = 0;
    ck.frames(1);
    return wall.calls
      .filter((c) => c[0] === 'drawImage' && c.length === 4 && /^w(?:17|18|19)$/.test(c[1]?._src))
      .map((c) => [c[1]._src, c[2], c[3]]);
  };
  const hammerDraws = () => wall.calls
    .filter((c) => c[0] === 'drawImage' && c.length === 4 && [23, 26].includes(c[1]?.width))
    .map((c) => [c[1].width, c[2], c[3]]);
  return { dom, ck, root, handle, wall, press, debrisDraws, hammerDraws };
}

const FRAME0 = [['w19', 82, 150], ['w19', 78, 158], ['w17', 97, 167]];
const FRAME1 = [['w18', 65, 164], ['w18', 97, 144], ['w19', 83, 158], ['w17', 88, 127], ['w17', 59, 184]];
const FRAME2 = [['w18', 45, 147], ['w17', 134, 130], ['w17', 103, 192], ['w17', 75, 99]];

describe('Approved ROP1-B257: Break chip burst stays on the struck wall', () => {
  it('a RIGHT cursor move during the burst does not move the chips', async (t) => {
    const h = await mount(t);
    h.press('5');
    const f0 = h.debrisDraws();
    assert.deepEqual(f0, FRAME0, 'hit on cell 0 draws burst frame 0 at (83,157)');
    h.press('ArrowRight');
    const f1 = h.debrisDraws();
    assert.equal(h.handle.session.snapshot().selected, 1, 'the cursor really moved to cell 1');
    assert.deepEqual(f1, FRAME1, 'frame 1 stays on struck cell 0 (the APK draws it at Break[1] = (147,157))');
    assert.deepEqual(h.debrisDraws(), FRAME2);
  });

  it('the hammer keeps following the moved cursor while the burst stays put', async (t) => {
    const h = await mount(t);
    h.press('5');
    h.debrisDraws();
    h.press('ArrowRight');
    h.debrisDraws();
    assert.deepEqual(h.hammerDraws(), [[26, 138, 139]],
      'hammer frame 1 at the moved cursor cell 1 origin (147,157) + (-9,-18)');
  });

  it('a hit on another wall during the burst moves its anchor, keeping its frame (S13-03)', async (t) => {
    const h = await mount(t);
    h.press('5');
    assert.deepEqual(h.debrisDraws(), FRAME0);
    h.press('ArrowRight');
    assert.deepEqual(h.debrisDraws(), FRAME1);
    // Second real hit, cell 1, while the first burst is still running.
    h.press('5');
    const continued = h.debrisDraws();
    assert.equal(h.handle.session.snapshot().counters[1], 1, 'the second hit landed on cell 1');
    assert.deepEqual(continued.map((c) => c[0]), FRAME2.map((c) => c[0]),
      'the burst continues to frame 2 (S13-03: the APK never restarts a running burst)');
    assert.deepEqual(continued.map((c) => [c[1], c[2]]), [[109, 147], [198, 130], [167, 192], [139, 99]],
      'frame 2 is drawn at struck cell 1 (147,157)');
    assert.deepEqual(h.debrisDraws(), [], 'the burst ends after its third frame');
  });

  it('a same-cell repeat hit leaves the running burst on its frame schedule', async (t) => {
    const h = await mount(t);
    h.press('5');
    assert.deepEqual(h.debrisDraws(), FRAME0);
    h.press('5');
    assert.deepEqual(h.debrisDraws(), FRAME1, 'the burst continues instead of restarting');
    assert.equal(h.handle.session.snapshot().counters[0], 2);
    assert.deepEqual(h.debrisDraws(), FRAME2);
  });
});
