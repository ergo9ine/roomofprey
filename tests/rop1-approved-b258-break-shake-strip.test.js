// Approved ROP1-B258 (S13-Y03): the Break wall-break shake must not leave the
// previous frame in the strip its offset uncovers. Native MiniGame_Render
// 0x54e00 copies the 240x400 cache at (Break[9],Break[10]) through
// MC_grpCopyFrameBuffer 0x5f49c without clearing, so the APK keeps old pixels
// in up to 5 edge columns/rows. Pack 1 clears that strip to native black
// (0x000000) before the shaken copy; the copy, offsets (same UM_Rand calls),
// four-frame length and every non-shake frame stay as they are.
// The test mounts the real ID0 view with the Pack-1 RGB565 presentation and
// reads the persistent raster, the same surface the shake copy lands on.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { deflateSync } from 'node:zlib';
import { mountMiniGame } from '../src/minigames/view.js';
import { native565RasterCanvas } from '../src/render/native-presentation.js';

const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const wallEntry = spritesJson.sprites.find((e) => e.name === 's/_SPR_M_0_00');
const hammerEntry = spritesJson.sprites.find((e) => e.name === 's/_SPR_M_0_01');

/* ---- tiny software canvas (real pixels, no browser) ---- */

const RGB = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/;

class PixCanvas {
  constructor() {
    this.tagName = 'CANVAS';
    this.nodeType = 1;
    this.className = '';
    this.style = {};
    this.textContent = '';
    this.children = [];
    this._parent = null;
    this._listeners = [];
    this._attrs = new Map();
    this.calls = [];
    this._ctx = null;
    this._w = 0;
    this._h = 0;
    this._pixels = new Uint8ClampedArray(0);
  }
  get width() { return this._w; }
  set width(v) {
    this._w = Math.max(0, Math.trunc(v) || 0);
    this._pixels = new Uint8ClampedArray(this._w * this._h * 4);
  }
  get height() { return this._h; }
  set height(v) {
    this._h = Math.max(0, Math.trunc(v) || 0);
    this._pixels = new Uint8ClampedArray(this._w * this._h * 4);
  }
  setAttribute(k, v) { this._attrs.set(k, String(v)); }
  getAttribute(k) { return this._attrs.get(k) ?? null; }
  append(...nodes) { for (const n of nodes) { n._parent = this; this.children.push(n); } }
  addEventListener() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: this._w || 240, height: this._h || 400 }; }
  getContext(kind) {
    if (kind !== '2d') return null;
    if (this._ctx) return this._ctx;
    const canvas = this;
    const colorOf = (style) => {
      const s = String(style);
      const m = RGB.exec(s);
      if (m) return [Number(m[1]), Number(m[2]), Number(m[3]), 255];
      if (s === '#000' || s === '#000000') return [0, 0, 0, 255];
      return [0, 0, 0, 255];
    };
    const put = (x, y, rgba) => {
      if (x < 0 || y < 0 || x >= canvas._w || y >= canvas._h) return;
      const i = (y * canvas._w + x) * 4;
      canvas._pixels[i] = rgba[0];
      canvas._pixels[i + 1] = rgba[1];
      canvas._pixels[i + 2] = rgba[2];
      canvas._pixels[i + 3] = rgba[3];
    };
    const fill = (x, y, w, h, rgba) => {
      for (let row = 0; row < h; row += 1) {
        for (let col = 0; col < w; col += 1) put(x + col, y + row, rgba);
      }
    };
    const copy = (src, sx, sy, sw, sh, dx, dy) => {
      const source = src?._pixels;
      if (!source) {
        // Fixture image (natural size): the 206x206 map crop is grey, art is black.
        const w = src?.width ?? src?.naturalWidth ?? 0;
        const h = src?.height ?? src?.naturalHeight ?? 0;
        const solid = w === 206 && h === 206 ? [131, 133, 138, 255] : [0, 0, 0, 255];
        fill(dx, dy, sw ?? w, sh ?? h, solid);
        return;
      }
      for (let row = 0; row < sh; row += 1) {
        for (let col = 0; col < sw; col += 1) {
          const sx0 = sx + col;
          const sy0 = sy + row;
          if (sx0 < 0 || sy0 < 0 || sx0 >= (src.width || 0) || sy0 >= (src.height || 0)) continue;
          const si = (sy0 * src.width + sx0) * 4;
          if (source[si + 3] === 0) continue;
          put(dx + col, dy + row, source.subarray(si, si + 4));
        }
      }
    };
    this._ctx = {
      canvas,
      imageSmoothingEnabled: false,
      fillStyle: '#000',
      drawImage(src, ...args) {
        canvas.calls.push(['drawImage', src, ...args]);
        if (args.length === 2) {
          const w = src?.width ?? src?.naturalWidth ?? 0;
          const h = src?.height ?? src?.naturalHeight ?? 0;
          copy(src, 0, 0, w, h, args[0], args[1]);
        } else if (args.length === 8) {
          copy(src, args[0], args[1], args[2], args[3], args[4], args[5]);
        }
      },
      fillRect(x, y, w, h) {
        canvas.calls.push(['fillRect', this.fillStyle, x, y, w, h]);
        fill(x, y, w, h, colorOf(this.fillStyle));
      },
      clearRect(x, y, w, h) {
        fill(x, y, w, h, [0, 0, 0, 0]);
      },
      getImageData(x, y, w, h) {
        const data = new Uint8ClampedArray(w * h * 4);
        for (let row = 0; row < h; row += 1) {
          for (let col = 0; col < w; col += 1) {
            const si = ((y + row) * canvas._w + (x + col)) * 4;
            const di = (row * w + col) * 4;
            data[di] = canvas._pixels[si] ?? 0;
            data[di + 1] = canvas._pixels[si + 1] ?? 0;
            data[di + 2] = canvas._pixels[si + 2] ?? 0;
            data[di + 3] = canvas._pixels[si + 3] ?? 0;
          }
        }
        return { width: w, height: h, data };
      },
      putImageData(img, dx = 0, dy = 0) {
        for (let row = 0; row < img.height; row += 1) {
          for (let col = 0; col < img.width; col += 1) {
            const si = (row * img.width + col) * 4;
            put(dx + col, dy + row, img.data.subarray(si, si + 4));
          }
        }
      },
      createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
      save() {}, restore() {},
    };
    return this._ctx;
  }
}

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
  append(...nodes) { for (const n of nodes) { n._parent = this; this.children.push(n); } }
  contains(node) {
    if (node === this) return true;
    return (this.children || []).some((c) => c === node || (typeof c.contains === 'function' && c.contains(node)));
  }
  focus() {}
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
  const pendingImages = [];
  const canvases = [];
  class FakeImage {
    set src(u) {
      this._src = u;
      this.naturalWidth = 8;
      this.naturalHeight = 8;
      this.width = 8;
      this.height = 8;
      pendingImages.push(() => { if (this.onload) this.onload(); });
    }
    get src() { return this._src; }
  }
  const document = {
    activeElement: null,
    createElement(tag) {
      if (tag === 'canvas') {
        const c = new PixCanvas();
        canvases.push(c);
        return c;
      }
      return new El(tag);
    },
  };
  const prev = {
    document: globalThis.document, window: globalThis.window, Image: globalThis.Image,
    fetch: globalThis.fetch, createImageBitmap: globalThis.createImageBitmap,
  };
  globalThis.document = document;
  globalThis.window = { addEventListener() {} };
  globalThis.Image = FakeImage;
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
  t.after(() => {
    globalThis.document = prev.document;
    globalThis.window = prev.window;
    globalThis.Image = prev.Image;
    globalThis.fetch = prev.fetch;
    if (prev.createImageBitmap === undefined) delete globalThis.createImageBitmap;
    else globalThis.createImageBitmap = prev.createImageBitmap;
  });
  return { document, canvases, flushImages: () => { pendingImages.splice(0).forEach((j) => j()); } };
}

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
  return {
    scheduler: {
      requestFrame(cb) { const id = next++; pending.set(id, cb); return id; },
      cancelFrame(id) { pending.delete(id); },
    },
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

async function settle(dom) {
  dom.flushImages();
  for (let i = 0; i < 4; i += 1) await new Promise((r) => setTimeout(r, 0));
}

const pixelsOf = (ctx, x, y, w, h) => ctx.getImageData(x, y, w, h).data;

describe('Approved ROP1-B258: Break shake clears the uncovered edge strip', () => {
  it('a shaken frame has black uncovered columns and the shifted cache elsewhere', async (t) => {
    const dom = installDom(t);
    const ck = clock();
    const container = new El('div');
    // UM_Rand(-5,5) per axis, one pair per process pass. Native order x then y.
    const samples = [-5, 0, 0, 4, -3, 2, 0, 0];
    const handle = mountMiniGame(container, {
      id: 0,
      now: ck.now,
      scheduler: ck.scheduler,
      assets: wallAssets(),
      nativeRandom: { range(lo, hi) { assert.deepEqual([lo, hi], [-5, 5]); return samples.shift(); } },
      nativeRgb565Presentation: true,
    });
    t.after(() => handle.destroy());
    await settle(dom);
    const root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    ck.frames(1);
    assert.equal(handle.session.snapshot().popup, -1);

    const visible = byClass(root, 'mg-wall')[0];
    const raster = native565RasterCanvas(visible);
    assert.notEqual(raster, visible, 'Pack-1 drawing lands on the persistent raster');
    const ctx = raster.getContext('2d');
    const pixel = (x, y) => [...ctx.getImageData(x, y, 1, 1).data];

    // A non-shake frame: the HUD rule bar y=25 spans x0..239, including x=239.
    handle.session.counters[0] = 14;
    handle.controller.sync();
    assert.deepEqual(pixel(239, 25), [79, 79, 79, 255], 'rule bar reaches the right edge');
    assert.deepEqual(pixel(239, 26), [0, 0, 0, 255]);

    // 15th hit: Break[0xb]=5 (MiniGame_KeyProc 0x54d34..0x54d3c) arms the shake.
    byClass(root, 'mg-wall-grid')[0].children[0].click();
    assert.equal(handle.session.snapshot().counters[0], 15);
    // First Process pass: remaining 4, sample (-5,0); MiniGame_Render copies
    // the cache to x=-5 and the APK leaves x=235..239 untouched.
    ck.frames(1);
    for (let y = 0; y < 400; y += 47) {
      for (let x = 235; x < 240; x += 1) {
        assert.deepEqual(pixel(x, y), [0, 0, 0, 255],
          `uncovered right column (${x},${y}) is black, not the previous frame`);
      }
    }
    assert.deepEqual(pixel(234, 25), [79, 79, 79, 255], 'the shifted cache keeps the rule bar at x=234');
    assert.deepEqual(pixel(235, 26), [0, 0, 0, 255]);

    // Second pass: remaining 3, sample (0,4); the top 4 rows are uncovered.
    ck.frames(1);
    for (let y = 0; y < 4; y += 1) {
      for (const x of [0, 120, 239]) assert.deepEqual(pixel(x, y), [0, 0, 0, 255]);
    }
    assert.deepEqual(pixel(239, 29), [79, 79, 79, 255], 'cache shifted down by 4 keeps the bar at y=29');

    // Third pass: remaining 2, sample (-3,2); right 3 columns and top 2 rows.
    ck.frames(1);
    for (let y = 0; y < 400; y += 53) {
      for (let x = 237; x < 240; x += 1) assert.deepEqual(pixel(x, y), [0, 0, 0, 255]);
    }

    // Fourth pass: remaining 1, sample (0,0): no strip exists and the packet
    // must be pixel-identical to a plain repaint of the same state.
    ck.frames(1);
    assert.deepEqual(pixel(239, 25), [79, 79, 79, 255], 'a zero offset covers every pixel');
    const settled = Buffer.from(pixelsOf(ctx, 0, 0, 240, 400));
    handle.controller.sync();
    assert.equal(Buffer.compare(settled, Buffer.from(pixelsOf(ctx, 0, 0, 240, 400))), 0,
      'offset (0,0) frames and non-shake repaints stay pixel-identical');

    // Fifth pass clears the shake (remaining 0) and draws unshifted.
    ck.frames(1);
    assert.deepEqual(pixel(239, 25), [79, 79, 79, 255]);
    assert.deepEqual(pixel(0, 25), [79, 79, 79, 255]);
  });
});
