/**
 * render565 platform suite: png565/fb565/asset-store/presenter contracts
 * plus the direct-Uint16Array framebuffer fast paths in
 * `primitives/rgb565.js` (`createCanvasFb565`) and
 * `primitives/raster565.js` (`wideSrcPixels`, `paintWidePart565`,
 * `paintMaskShape`). Zero DOM: every canvas is a plain counting mock or
 * the pure-JS `Fb565` context shim.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { createArrayFb565, createCanvasFb565, pack565Rgb } from '../../../src/platform/primitives/rgb565.js';
import { effectBlendTableValue, fillOpaque565, paintMaskShape, paintWidePart565 } from '../../../src/platform/primitives/raster565.js';
import { AssetStore565 } from '../../../src/platform/render565/asset-store.js';
import { Fb565, createFb565ContextShim, pack565 } from '../../../src/platform/render565/fb565.js';
import { decodePngToImage565, image565FromRgba, isImage565 } from '../../../src/platform/render565/png565.js';
import { createFb565Presenter } from '../../../src/platform/render565/presenter.js';
import { createStructuredDrawList, executeStructuredDrawList, isStructuredDrawList, summarizeStructuredDrawList } from '../../../src/platform/render565/index.js';

/* ------------------------------------------------------------------ helpers */

const up5r = (v) => ((v & 0x1f) << 3) | ((v & 0x1f) >> 2);
const up6r = (v) => ((v & 0x3f) << 2) | ((v & 0x3f) >> 4);

function wordsToBytes(words, width, height) {
  const px = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    const word = words[i];
    px[i * 4] = up5r(word >> 11);
    px[i * 4 + 1] = up6r((word >> 5) & 0x3f);
    px[i * 4 + 2] = up5r(word & 0x1f);
    px[i * 4 + 3] = 255;
  }
  return px;
}

function bytesToWords(px, width, height) {
  const words = new Uint16Array(width * height);
  for (let i = 0; i < words.length; i += 1) {
    words[i] = pack565Rgb(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
  }
  return words;
}

/** Canvas2D-shaped mock over replicate-expanded bytes, with call counters. */
function makeCanvasMock(width, height, initialWords) {
  const px = wordsToBytes(initialWords, width, height);
  const counts = { get: 0, put: 0, fillRect: 0 };
  const ctx = {
    canvas: { width, height },
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '#000000',
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    save() {},
    restore() {},
    fillRect(x, y, rw, rh) {
      counts.fillRect += 1;
      const m = /^#([0-9a-f]{6})$/i.exec(ctx.fillStyle);
      const r = m ? Number.parseInt(m[1].slice(0, 2), 16) : 0;
      const g = m ? Number.parseInt(m[1].slice(2, 4), 16) : 0;
      const b = m ? Number.parseInt(m[1].slice(4, 6), 16) : 0;
      const x0 = Math.max(0, Math.floor(x));
      const y0 = Math.max(0, Math.floor(y));
      const x1 = Math.min(width, Math.floor(x + rw));
      const y1 = Math.min(height, Math.floor(y + rh));
      for (let yy = y0; yy < y1; yy += 1) {
        for (let xx = x0; xx < x1; xx += 1) {
          const i = (yy * width + xx) * 4;
          px[i] = r;
          px[i + 1] = g;
          px[i + 2] = b;
          px[i + 3] = 255;
        }
      }
    },
    getImageData(x, y, rw, rh) {
      counts.get += 1;
      const data = new Uint8ClampedArray(rw * rh * 4);
      for (let yy = 0; yy < rh; yy += 1) {
        const srcOff = ((y + yy) * width + x) * 4;
        data.set(px.subarray(srcOff, srcOff + rw * 4), yy * rw * 4);
      }
      return { width: rw, height: rh, data };
    },
    putImageData(img, dx, dy) {
      counts.put += 1;
      for (let yy = 0; yy < img.height; yy += 1) {
        const dstOff = ((dy + yy) * width + dx) * 4;
        px.set(img.data.subarray(yy * img.width * 4, (yy + 1) * img.width * 4), dstOff);
      }
    },
  };
  return { ctx, px, counts };
}

/** Real Fb565 shim whose get/putImageData fail the test if ever called. */
function makeCountingShim(fb) {
  const ctx = createFb565ContextShim(fb);
  const counts = { get: 0, put: 0 };
  ctx.getImageData = () => {
    counts.get += 1;
    throw new Error('getImageData forbidden on the direct path');
  };
  ctx.putImageData = () => {
    counts.put += 1;
    throw new Error('putImageData forbidden on the direct path');
  };
  return { ctx, counts };
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let k = 0; k < 8; k += 1) {
      crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function adler32(bytes) {
  let a = 1;
  let b = 0;
  for (const byte of bytes) {
    a = (a + byte) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function pngChunk(type, data) {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i += 1) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** Minimal RGBA8 PNG (filter 0, stored deflate block) built byte-by-byte. */
function makePngRgba(width, height, rgba) {
  const stride = width * 4;
  const raw = new Uint8Array(height * (1 + stride));
  for (let y = 0; y < height; y += 1) {
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), y * (1 + stride) + 1);
  }
  const zlib = new Uint8Array(11 + raw.length);
  const dv = new DataView(zlib.buffer);
  zlib[0] = 0x78;
  zlib[1] = 0x01;
  zlib[2] = 0x01;
  dv.setUint16(3, raw.length, true);
  dv.setUint16(5, raw.length ^ 0xffff, true);
  zlib.set(raw, 7);
  dv.setUint32(7 + raw.length, adler32(raw));
  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width);
  ihdrView.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib),
    pngChunk('IEND', new Uint8Array(0)),
  ];
  const joined = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    joined.set(part, at);
    at += part.length;
  }
  return joined;
}

/* -------------------------------------------------------------------- png565 */

test('png565: decodePngToImage565 round-trips RGBA and alpha policy', () => {
  const rgba = new Uint8Array([
    255, 0, 0, 255, 0, 255, 0, 128,
    0, 0, 255, 0, 248, 0, 248, 255,
  ]);
  const bytes = makePngRgba(2, 2, rgba);
  const img = decodePngToImage565(bytes, { kind: 'image565', preserveAlpha: true });
  assert.equal(isImage565(img), true);
  assert.equal(img.kind, 'image565');
  assert.deepEqual([...img.words], [0xf800, 0x07e0, 0x001f, 0xf81f]);
  assert.deepEqual([...img.alpha], [255, 128, 0, 0], 'magenta 0xf81f stays transparent');
  assert.equal(Object.isFrozen(img), true);

  const opaque = decodePngToImage565(bytes);
  assert.equal(opaque.kind, 'rop1-image565');
  assert.equal(isImage565(opaque), true);
  assert.deepEqual([...opaque.alpha], [255, 255, 255, 0]);
  assert.deepEqual([...opaque.words], [...img.words]);

  const restored = decodePngToImage565(bytes, { restoreOpaqueBlack: true });
  assert.deepEqual([...restored.alpha], [255, 128, 0, 0]);

  const fromRgba = image565FromRgba(2, 2, rgba, { kind: 'image565', preserveAlpha: true });
  assert.deepEqual([...fromRgba.words], [...img.words]);
  assert.deepEqual([...fromRgba.alpha], [...img.alpha]);

  assert.equal(isImage565(null), false);
  assert.equal(isImage565({ kind: 'other', width: 1, height: 1, words: new Uint16Array(1), alpha: new Uint8Array(1) }), false);
  assert.equal(isImage565({ kind: 'image565', width: 2, height: 2, words: new Uint16Array(3), alpha: new Uint8Array(4) }), false);
  assert.equal(isImage565({ kind: 'rop1-image565', width: 1, height: 1, words: new Uint16Array(1), alpha: new Uint8Array(1) }), true);
});

/* --------------------------------------------------------------------- fb565 */

test('fb565: truncate vs replicate working expansion and UNORM display bytes', () => {
  const word = 0x8c31; // r5=17, g6=33, b5=17 (low bits differ per expansion)
  const trunc = new Fb565(1, 1, { workingExpansion: 'truncate' });
  trunc.words[0] = word;
  assert.deepEqual([...trunc.toWorkingRgba()], [136, 132, 136, 255]);

  const repl = new Fb565(1, 1, { workingExpansion: 'replicate' });
  repl.words[0] = word;
  assert.deepEqual([...repl.toWorkingRgba()], [140, 134, 140, 255]);

  const bogus = new Fb565(1, 1, { workingExpansion: 'bogus' });
  bogus.words[0] = word;
  assert.equal(bogus.workingExpansion, 'truncate');
  assert.deepEqual([...bogus.toWorkingRgba()], [136, 132, 136, 255]);

  // UNORM display expansion: round(i * 255 / 31) and round(i * 255 / 63).
  assert.deepEqual([...trunc.toDisplayRgba()], [140, 134, 140, 255]);
  const extremes = new Fb565(2, 1);
  extremes.words.set([0x0000, 0xffff]);
  assert.deepEqual([...extremes.toDisplayRgba()], [0, 0, 0, 255, 255, 255, 255, 255]);

  const probe = new Fb565(4, 1);
  probe.words.set([0xf800, 0x07e0, 0x001f, 0x4210]);
  const disp = probe.toDisplayRgba();
  const expectWord = (w) => [
    Math.round(((w >> 11) & 0x1f) * 255 / 31),
    Math.round(((w >> 5) & 0x3f) * 255 / 63),
    Math.round((w & 0x1f) * 255 / 31),
    255,
  ];
  for (let i = 0; i < 4; i += 1) {
    assert.deepEqual([...disp.subarray(i * 4, i * 4 + 4)], expectWord(probe.words[i]));
  }

  // The shim's getImageData follows the framebuffer working expansion.
  const shim = createFb565ContextShim(repl);
  assert.deepEqual([...shim.getImageData(0, 0, 1, 1).data], [140, 134, 140, 255]);
  const shimTrunc = createFb565ContextShim(trunc);
  assert.deepEqual([...shimTrunc.getImageData(0, 0, 1, 1).data], [136, 132, 136, 255]);
});

test('fb565: maskShape honours explicit closedDisc policy handling', () => {
  const at = (fb, x, y) => fb.words[y * fb.width + x];
  const make = () => {
    const fb = new Fb565(40, 40);
    fb.words.fill(0xffff);
    return fb;
  };

  const native = make();
  native.maskShape(20, 20, 16);
  assert.equal(at(native, 36, 20), 0x0000, 'native half-open square blacks (cx+r, cy)');
  assert.equal(at(native, 20, 20), 0xffff, 'centre untouched');
  assert.notEqual(at(native, 35, 20), 0xffff, 'feather band darkens (cx+r-1, cy)');
  assert.notEqual(at(native, 35, 20), 0x0000);

  const closed = make();
  closed.maskShape(20, 20, 16, null, { closedDisc: true });
  assert.equal(at(closed, 36, 20), 0x31a6, 'closed disc gives ring alpha 200 over white');

  let fired = 0;
  const disabled = make();
  disabled.maskShape(20, 20, 16, null, {
    closedDisc: true,
    policy: { isEnabled: () => false, patchFired: () => { fired += 1; } },
  });
  assert.equal(at(disabled, 36, 20), 0x0000, 'policy disabled keeps native behaviour');
  assert.equal(fired, 0);

  const events = [];
  const enabled = make();
  enabled.maskShape(20, 20, 16, null, {
    closedDisc: true,
    policy: {
      isEnabled: (id) => id === 'ROP1-B285',
      patchFired: (event) => events.push(event),
    },
  });
  assert.equal(at(enabled, 36, 20), 0x31a6);
  assert.equal(events.length, 1);
  assert.equal(events[0].id, 'ROP1-B285');

  const policyOnly = make();
  policyOnly.maskShape(20, 20, 16, null, {
    policy: { isEnabled: () => true, patchFired: (event) => events.push(event) },
  });
  assert.equal(at(policyOnly, 36, 20), 0x0000, 'policy without closedDisc stays native');
  assert.equal(events.length, 1);

  const legacy = make();
  legacy.maskShape(20, 20, 16, null, true);
  assert.equal(at(legacy, 36, 20), 0x31a6, 'legacy boolean opts means closedDisc');
});

test('fb565: blitImage skips canvas data() method and uses getImageData (@napi-rs/canvas)', () => {
  const fb = new Fb565(2, 2);
  const canvasLike = {
    width: 2,
    height: 2,
    data() { return Buffer.alloc(16); },
    getContext(kind) {
      if (kind !== '2d') return null;
      return {
        getImageData(x, y, w, h) {
          // opaque red pixels (255, 0, 0, 255)
          const out = new Uint8ClampedArray(w * h * 4);
          for (let i = 0; i < out.length; i += 4) { out[i] = 255; out[i + 3] = 255; }
          return { width: w, height: h, data: out };
        },
      };
    },
  };
  fb.blitImage(canvasLike, 0, 0);
  const expected = pack565(255, 0, 0); // 0xF800, non-black
  assert.equal(expected, 0xf800);
  for (const word of fb.words) {
    assert.equal(word, expected, 'getImageData red used; data() skipped (not solid 0x0000 black)');
  }
});

/* --------------------------------------------------------------- asset-store */

test('asset-store: exact renderer error prefixes (fetch/load/timeout/abort)', async () => {
  const url = 'https://example.invalid/sprite.png';
  const surface = { width: 1, height: 1, words: new Uint16Array(1), alpha: new Uint8Array(1) };

  const fetchFail = new AssetStore565({
    fetchBytes: async () => { throw new Error('socket boom'); },
    decodePng: async () => surface,
  });
  await assert.rejects(fetchFail.loadImage(url, 'png'), (err) => {
    assert.equal(err.message, `renderer: cannot fetch ${url}`);
    return true;
  });

  const decodeFail = new AssetStore565({
    fetchBytes: async () => new Uint8Array([1, 2, 3]),
    decodePng: async () => { throw new Error('bad png'); },
  });
  await assert.rejects(decodeFail.loadImage(url, 'png'), (err) => {
    assert.equal(err.message, `renderer: cannot load ${url}: bad png`);
    return true;
  });

  const slow = new AssetStore565({
    fetchBytes: () => new Promise(() => {}),
    decodePng: async () => surface,
    timeoutMs: 20,
  });
  await assert.rejects(slow.loadImage(url, 'png'), (err) => {
    assert.equal(err.name, 'TimeoutError');
    assert.equal(err.message, `renderer: image load timed out (20ms): ${url}`);
    return true;
  });

  const abortErr = new Error('The operation was aborted');
  abortErr.name = 'AbortError';
  const aborted = new AssetStore565({
    fetchBytes: async () => { throw abortErr; },
    decodePng: async () => surface,
  });
  await assert.rejects(aborted.loadImage(url, 'png'), (err) => {
    assert.equal(err.name, 'AbortError');
    assert.equal(err.message, `renderer: image load aborted: ${url}`);
    return true;
  });

  let fetches = 0;
  const ok = new AssetStore565({
    fetchBytes: async () => { fetches += 1; return new Uint8Array([9]); },
    decodePng: async () => surface,
  });
  assert.equal(ok.createAbortError(url).message, `renderer: image load aborted: ${url}`);
  assert.equal(await ok.loadImage(url, 'png'), surface);
  assert.equal(await ok.loadImage(url, 'png'), surface);
  assert.equal(fetches, 1, 'second load is a cache hit');
});

/* ----------------------------------------------------------------- presenter */

test('presenter: layout immediate attach, invalidate(), dispose()', () => {
  const puts = [];
  const displayCtx = {
    imageSmoothingEnabled: true,
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (img, x, y) => puts.push({ img, x, y }),
  };
  const canvas = { width: 4, height: 4, getContext: () => displayCtx };
  let sampled = 0;
  let presented = 0;
  let invalidated = 0;
  let disposed = 0;
  const layout = { sampleDpr: () => { sampled += 1; } };
  const nearest = {
    present: (c) => { presented += 1; assert.equal(c, canvas); },
    invalidate: () => { invalidated += 1; return true; },
    dispose: () => { disposed += 1; },
  };
  let nearestFor = null;
  const presenter = createFb565Presenter(canvas, {
    layout,
    createNearest: (l) => { nearestFor = l; return nearest; },
  });
  assert.ok(presenter);
  assert.equal(presenter.layout, layout, 'supplied layout attaches immediately at construction');
  assert.equal(nearestFor, layout);
  assert.equal(presenter.nearest, nearest);

  const fb = new Fb565(2, 2);
  fb.words.set([0xf800, 0x07e0, 0x001f, 0xffff]);
  assert.equal(presenter.presentFb(fb), true);
  assert.equal(puts.length, 1);
  assert.deepEqual([...puts[0].img.data], [...fb.toDisplayRgba()]);
  assert.equal(presented, 1);
  assert.equal(sampled, 1);

  assert.equal(presenter.invalidate(), true);
  assert.equal(invalidated, 1);

  presenter.dispose();
  assert.equal(disposed, 1);
  assert.equal(presenter.layout, null);
  assert.equal(presenter.presentFb(fb), false, 'disposed presenter refuses frames');
  assert.equal(puts.length, 1);
  presenter.dispose();
  assert.equal(disposed, 1, 'dispose is idempotent');

  assert.equal(createFb565Presenter(null), null);
});

/* --------------------------------------------------------- createCanvasFb565 */

test('createCanvasFb565: direct Uint16Array fast path matches array + Canvas2D 0-diff', () => {
  const W = 8;
  const H = 6;
  const pattern = new Uint16Array(W * H);
  for (let i = 0; i < pattern.length; i += 1) pattern[i] = (i * 0x0911) & 0xffff;

  const fbDirect = new Fb565(W, H);
  fbDirect.words.set(pattern);
  const shim = makeCountingShim(fbDirect);
  const direct = createCanvasFb565(shim.ctx);
  assert.equal(direct.exact, true);
  assert.equal(direct.data, fbDirect.words);
  assert.equal(direct.ctx, shim.ctx);
  assert.equal(direct.width, W);
  assert.equal(direct.height, H);
  assert.equal(direct.lcdW, W);
  assert.equal(direct.lcdH, H);
  assert.equal(direct.ox, 0);
  assert.equal(direct.oy, 0);
  assert.equal(direct.lock(0, 0, W, H), true);
  assert.equal(direct.beginBatch(0, 0, W, H), true);
  assert.equal(direct.isBatchLocked(), false);
  direct.set(1, 1, 0xf800);
  direct.set(7, 5, 0x07e0);
  direct.fillOpaque(2, 2, 6, 4, 0x1234);
  assert.equal(direct.get(1, 1), 0xf800);
  direct.endBatch();
  direct.commit();
  assert.deepEqual(shim.counts, { get: 0, put: 0 });

  const arrayFb = createArrayFb565(W, H, Uint16Array.from(pattern));
  assert.equal(arrayFb.lock(0, 0, W, H), true);
  arrayFb.set(1, 1, 0xf800);
  arrayFb.set(7, 5, 0x07e0);
  arrayFb.fillOpaque(2, 2, 6, 4, 0x1234);
  assert.deepEqual([...fbDirect.words], [...arrayFb.data], 'direct matches createArrayFb565');

  const mock = makeCanvasMock(W, H, pattern);
  const canvasFb = createCanvasFb565(mock.ctx);
  assert.equal(canvasFb.exact, true);
  assert.equal(canvasFb.beginBatch(0, 0, W, H), true);
  canvasFb.set(1, 1, 0xf800);
  canvasFb.set(7, 5, 0x07e0);
  canvasFb.fillOpaque(2, 2, 6, 4, 0x1234);
  canvasFb.endBatch();
  assert.equal(canvasFb.lock(0, 0, W, H), true);
  canvasFb.set(0, 5, 0x001f);
  canvasFb.commit();
  direct.lock(0, 0, W, H);
  direct.set(0, 5, 0x001f);
  direct.commit();
  assert.ok(mock.counts.get > 0 && mock.counts.put > 0, 'Canvas2D path exercised');
  assert.deepEqual([...fbDirect.words], [...bytesToWords(mock.px, W, H)], 'direct matches Canvas2D mock 0-diff');
  assert.deepEqual(shim.counts, { get: 0, put: 0 });

  // fillOpaque565 takes the direct word fill, never the ctx.fillRect fallback.
  const fb2 = new Fb565(4, 4);
  const shim2 = makeCountingShim(fb2);
  const direct2 = createCanvasFb565(shim2.ctx);
  let fillRects = 0;
  const origFillRect = shim2.ctx.fillRect.bind(shim2.ctx);
  shim2.ctx.fillRect = (...args) => { fillRects += 1; return origFillRect(...args); };
  assert.equal(fillOpaque565(direct2, 1, 1, 2, 2, 0x07e0), 'exact');
  assert.equal(fillRects, 0);
  assert.equal(fb2.words[1 * 4 + 1], 0x07e0);
  assert.deepEqual(shim2.counts, { get: 0, put: 0 });
});

test('createCanvasFb565: direct path respects fb.clip in set/fillOpaque', () => {
  const fb = new Fb565(8, 6);
  fb.words.fill(0x1111);
  fb.setClip(2, 2, 3, 2); // x 2..4, y 2..3
  const shim = makeCountingShim(fb);
  const direct = createCanvasFb565(shim.ctx);
  direct.set(0, 0, 0xffff);
  direct.set(3, 2, 0xf800);
  direct.set(5, 2, 0xffff);
  assert.equal(fb.words[0], 0x1111, 'out-of-clip set is skipped');
  assert.equal(fb.words[2 * 8 + 3], 0xf800, 'in-clip set lands');
  assert.equal(fb.words[2 * 8 + 5], 0x1111);
  assert.equal(direct.get(0, 0), 0x1111, 'get ignores clip');
  direct.fillOpaque(0, 0, 8, 6, 0x07e0);
  for (let y = 0; y < 6; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      const inside = x >= 2 && x < 5 && y >= 2 && y < 4;
      assert.equal(fb.words[y * 8 + x], inside ? 0x07e0 : 0x1111, `pixel ${x},${y}`);
    }
  }
  assert.deepEqual(shim.counts, { get: 0, put: 0 });

  // Array-form clip [x0, y0, x1, y1] plus a translated transform offset.
  const handFb = { width: 4, height: 4, words: new Uint16Array(16).fill(0x2222), clip: [1, 1, 3, 3] };
  const handCtx = {
    fb: handFb,
    canvas: { width: 4, height: 4 },
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 2, f: 3 }),
  };
  const hand = createCanvasFb565(handCtx);
  assert.equal(hand.ox, 2);
  assert.equal(hand.oy, 3);
  hand.set(0, 0, 0xffff);
  hand.set(2, 2, 0xf800);
  hand.fillOpaque(0, 0, 4, 4, 0x07e0);
  assert.equal(handFb.words[0], 0x2222);
  assert.equal(handFb.words[1 * 4 + 1], 0x07e0);
  assert.equal(handFb.words[3 * 4 + 3], 0x2222);
});

test('createCanvasFb565: non-integer transform falls back to the Canvas2D adapter', () => {
  const fb = new Fb565(4, 4);
  const ctx = createFb565ContextShim(fb);
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  const counts = { get: 0, put: 0 };
  const origGet = ctx.getImageData.bind(ctx);
  const origPut = ctx.putImageData.bind(ctx);
  ctx.getImageData = (...args) => { counts.get += 1; return origGet(...args); };
  ctx.putImageData = (...args) => { counts.put += 1; return origPut(...args); };
  const adapted = createCanvasFb565(ctx);
  assert.equal(adapted.exact, false);
  assert.equal(adapted.data, undefined);
  assert.equal(adapted.lock(0, 0, 2, 2), true);
  adapted.set(0, 0, 0xf800);
  adapted.commit();
  assert.ok(counts.get > 0 && counts.put > 0, 'fallback uses get/putImageData');
  assert.equal(fb.words[0], 0xf800);
});

/* ------------------------------------------------------------------ raster565 */

function makeTestImage565() {
  return {
    kind: 'image565',
    width: 4,
    height: 3,
    words: new Uint16Array([
      0xf800, 0x07e0, 0x001f, 0xffff,
      0x1234, 0x0000, 0x8421, 0x08c3,
      0x0000, 0x7bef, 0xf81f, 0x4208,
    ]),
    alpha: new Uint8Array([
      255, 255, 255, 255,
      255, 255, 128, 255,
      255, 255, 0, 255,
    ]),
  };
}

function widePattern(width, height) {
  const pattern = new Uint16Array(width * height);
  for (let i = 0; i < pattern.length; i += 1) pattern[i] = (i * 2653 + 0x0810) & 0xffff;
  return pattern;
}

test('raster565: paintWidePart565 on Image565 + Fb565 matches Canvas2D 0-diff', () => {
  const W = 8;
  const H = 6;
  const pattern = widePattern(W, H);
  const cases = [
    { box: { left: 1, top: 1, width: 4, height: 3 }, blend: 0, alpha255: 255 },
    { box: { left: 2, top: 1, width: 4, height: 3 }, blend: 3, alpha255: 128, mirrorU: true },
    { box: { left: 0, top: 2, width: 4, height: 3 }, blend: 16, alpha255: 200 },
    {
      box: { left: 1, top: 0, width: 4, height: 3 }, blend: 4, alpha255: 255,
      leaf565: { tableValue: (b, s, d) => effectBlendTableValue(b, s, d, 32) },
    },
    {
      box: { left: 1, top: 1, width: 3, height: 4 }, blend: 1, alpha255: 255,
      mirrorV: true, transpose: true,
    },
    { box: { left: 0, top: 0, width: 6, height: 4 }, blend: 3, alpha255: 255, clip: [2, 1, 4, 3] },
    {
      box: { left: 1, top: 1, width: 4, height: 3 }, blend: 5, alpha255: 100,
      leaf565: { alphaRevision: true, mode5Divisor: 31 },
    },
  ];
  for (const c of cases) {
    const image = makeTestImage565();
    let tempCanvases = 0;
    const makeTemp = (w, h) => {
      tempCanvases += 1;
      throw new Error(`temp canvas forbidden (${w}x${h})`);
    };
    const args = [
      image, c.box, c.blend, c.alpha255,
      c.mirrorU ?? false, c.mirrorV ?? false, c.transpose ?? false,
      makeTemp, c.clip ?? null, c.leaf565 ?? null,
    ];
    const mock = makeCanvasMock(W, H, pattern);
    const canvasWritten = paintWidePart565(mock.ctx, ...args);
    assert.ok(mock.counts.get > 0 && mock.counts.put > 0, 'Canvas2D branch exercised');

    const fb = new Fb565(W, H);
    fb.words.set(pattern);
    const shim = makeCountingShim(fb);
    const directWritten = paintWidePart565(shim.ctx, ...args);
    assert.equal(directWritten, canvasWritten);
    assert.deepEqual([...fb.words], [...bytesToWords(mock.px, W, H)], '0-diff vs Canvas2D branch');
    assert.deepEqual(shim.counts, { get: 0, put: 0 });
    assert.equal(tempCanvases, 0, 'Image565 expansion needs no temp canvas');
  }
});

test('raster565: paintWidePart565 on px source + Fb565 shim matches Canvas2D 0-diff', () => {
  const W = 8;
  const H = 6;
  const pattern = widePattern(W, H);
  const src565 = makeTestImage565();
  const px = new Uint8ClampedArray(4 * 3 * 4);
  for (let i = 0; i < src565.words.length; i += 1) {
    const word = src565.words[i];
    px[i * 4] = up5r(word >> 11);
    px[i * 4 + 1] = up6r((word >> 5) & 0x3f);
    px[i * 4 + 2] = up5r(word & 0x1f);
    px[i * 4 + 3] = src565.alpha[i];
  }
  const image = { width: 4, height: 3, px };
  const box = { left: 1, top: 1, width: 4, height: 3 };
  const mock = makeCanvasMock(W, H, pattern);
  const canvasWritten = paintWidePart565(mock.ctx, image, box, 3, 255, false, false, false);
  const fb = new Fb565(W, H);
  fb.words.set(pattern);
  const shim = makeCountingShim(fb);
  const directWritten = paintWidePart565(shim.ctx, image, box, 3, 255, false, false, false);
  assert.equal(directWritten, canvasWritten);
  assert.deepEqual([...fb.words], [...bytesToWords(mock.px, W, H)]);
  assert.deepEqual(shim.counts, { get: 0, put: 0 });
});

test('raster565: paintWidePart565 direct honours fb.clip', () => {
  const W = 8;
  const H = 6;
  const pattern = widePattern(W, H);
  const image = makeTestImage565();
  const noTemp = () => { throw new Error('temp canvas forbidden'); };
  const runDirect = (clipArgs) => {
    const fb = new Fb565(W, H);
    fb.words.set(pattern);
    if (clipArgs) fb.setClip(...clipArgs);
    const shim = makeCountingShim(fb);
    const written = paintWidePart565(
      shim.ctx, image, { left: 0, top: 0, width: 8, height: 6 }, 0, 255, false, false, false, noTemp,
    );
    assert.deepEqual(shim.counts, { get: 0, put: 0 });
    return { fb, written };
  };
  const full = runDirect(null);
  const clipped = runDirect([2, 1, 4, 3]); // x 2..5, y 1..3
  assert.ok(clipped.written > 0 && clipped.written <= full.written);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const i = y * W + x;
      const inside = x >= 2 && x < 6 && y >= 1 && y < 4;
      assert.equal(clipped.fb.words[i], inside ? full.fb.words[i] : pattern[i], `pixel ${x},${y}`);
    }
  }
});

test('raster565: paintMaskShape on Fb565 shim matches Canvas2D 0-diff with zero get/put', () => {
  const W = 16;
  const H = 16;
  const pattern = new Uint16Array(W * H);
  for (let i = 0; i < pattern.length; i += 1) pattern[i] = (i * 0x0411 + 0x2000) & 0xffff;

  const mock = makeCanvasMock(W, H, pattern);
  const canvasRes = paintMaskShape(mock.ctx, { cx: 8, cy: 8, shape: 0, radius: 6 }, W, H);
  assert.equal(canvasRes.mask, 'circle');
  assert.ok(mock.counts.get > 0 && mock.counts.put > 0, 'Canvas2D mask branch exercised');

  const fb = new Fb565(W, H);
  fb.words.set(pattern);
  const shim = makeCountingShim(fb);
  const directRes = paintMaskShape(shim.ctx, { cx: 8, cy: 8, shape: 0, radius: 6 }, W, H);
  assert.deepEqual(directRes, canvasRes);
  assert.deepEqual(shim.counts, { get: 0, put: 0 });
  assert.deepEqual([...fb.words], [...bytesToWords(mock.px, W, H)], 'feathered mask 0-diff');

  const mockHard = makeCanvasMock(W, H, pattern);
  paintMaskShape(mockHard.ctx, { cx: 8, cy: 8, shape: 1, radius: 5 }, W, H);
  const fbHard = new Fb565(W, H);
  fbHard.words.set(pattern);
  const shimHard = makeCountingShim(fbHard);
  paintMaskShape(shimHard.ctx, { cx: 8, cy: 8, shape: 1, radius: 5 }, W, H);
  assert.deepEqual([...fbHard.words], [...bytesToWords(mockHard.px, W, H)], 'hard mask 0-diff');
  assert.deepEqual(shimHard.counts, { get: 0, put: 0 });

  // Narrow clip: the right half must stay untouched on the direct path.
  const fbClip = new Fb565(W, H);
  fbClip.words.set(pattern);
  fbClip.setClip(0, 0, 8, 16);
  const shimClip = makeCountingShim(fbClip);
  paintMaskShape(shimClip.ctx, { cx: 8, cy: 8, shape: 0, radius: 6 }, W, H);
  for (let y = 0; y < H; y += 1) {
    for (let x = 8; x < W; x += 1) {
      assert.equal(fbClip.words[y * W + x], pattern[y * W + x], `clipped pixel ${x},${y}`);
    }
  }
  assert.equal(fbClip.words[2 * W + 7], 0, 'feather blacks outside-circle pixel inside clip');
  assert.deepEqual(shimClip.counts, { get: 0, put: 0 });
});

/* ------------------------------------------------------- structured draw-list */

const STRUCTURED_FORMAT = 'structured-test/1';
const STRUCTURED_KINDS = new Set(['clear', 'fillRect', 'blit']);

function makeStructuredBuilder(overrides = {}) {
  return createStructuredDrawList({
    format: STRUCTURED_FORMAT,
    width: 4,
    height: 3,
    validKinds: STRUCTURED_KINDS,
    ...overrides,
  });
}

test('structured draw-list: createStructuredDrawList chaining, clear(), freeze(), unknown kind', () => {
  const builder = makeStructuredBuilder({ meta: { name: 'demo' } });
  assert.equal(builder.format, STRUCTURED_FORMAT);
  assert.equal(builder.width, 4);
  assert.equal(builder.height, 3);
  assert.deepEqual(builder.meta, { name: 'demo' });
  assert.deepEqual(builder.ops, []);
  assert.equal(makeStructuredBuilder().meta, null, 'meta defaults to null');

  const rect = { kind: 'fillRect', x: 1, y: 2, w: 3, h: 4 };
  assert.equal(builder.push(rect), builder, 'push returns builder for chaining');
  assert.equal(builder.push({ kind: 'clear' }), builder);
  assert.equal(builder.ops.length, 2);
  assert.equal(builder.ops[0], rect, 'push appends the op as-is');

  assert.throws(() => builder.push({ kind: 'bogus' }), (err) => {
    assert.ok(err instanceof TypeError);
    assert.equal(err.message, 'draw-list: unknown op kind bogus');
    return true;
  });
  assert.throws(() => builder.push(null), (err) => {
    assert.ok(err instanceof TypeError);
    assert.equal(err.message, 'draw-list: unknown op kind undefined');
    return true;
  });
  assert.throws(() => makeStructuredBuilder({ label: 'mypack' }).push({ kind: 'nope' }), (err) => {
    assert.ok(err instanceof TypeError);
    assert.equal(err.message, 'mypack: unknown op kind nope');
    return true;
  });
  assert.throws(
    () => createStructuredDrawList({ format: STRUCTURED_FORMAT, width: 1, height: 1 }).push({ kind: 'clear' }),
    TypeError,
  );
  assert.throws(() => makeStructuredBuilder({ validKinds: ['clear'] }).push({ kind: 'clear' }), TypeError);
  assert.equal(builder.ops.length, 2, 'failed pushes append nothing');

  const frozen = builder.freeze();
  assert.deepEqual(
    { ...frozen, ops: frozen.ops.map((o) => ({ ...o })) },
    {
      format: STRUCTURED_FORMAT,
      width: 4,
      height: 3,
      meta: { name: 'demo' },
      ops: [{ kind: 'fillRect', x: 1, y: 2, w: 3, h: 4 }, { kind: 'clear' }],
    },
  );
  assert.equal(Object.isFrozen(frozen), true);
  assert.equal(Object.isFrozen(frozen.ops), true);
  assert.equal(Object.isFrozen(frozen.ops[0]), true);
  assert.throws(() => { frozen.width = 99; }, TypeError);
  assert.throws(() => { frozen.ops.push({ kind: 'clear' }); }, TypeError);
  assert.throws(() => { frozen.ops[0].x = 99; }, TypeError);

  rect.x = 99;
  assert.equal(frozen.ops[0].x, 1, 'freeze copies ops');
  builder.push({ kind: 'blit' });
  assert.equal(builder.ops.length, 3);
  assert.equal(frozen.ops.length, 2, 'later pushes do not leak into the frozen list');

  assert.equal(builder.clear(), builder, 'clear returns builder');
  assert.equal(builder.ops.length, 0);
  builder.push({ kind: 'clear' });
  assert.equal(builder.freeze().ops.length, 1);
});

test('structured draw-list: isStructuredDrawList valid vs bad format/dims/ops', () => {
  const frozen = makeStructuredBuilder().push({ kind: 'clear' }).freeze();
  assert.equal(isStructuredDrawList(frozen, STRUCTURED_FORMAT), true);
  assert.equal(isStructuredDrawList(makeStructuredBuilder(), STRUCTURED_FORMAT), true);
  assert.equal(isStructuredDrawList(frozen, 'other/1'), false);
  assert.equal(isStructuredDrawList(null, STRUCTURED_FORMAT), false);
  assert.equal(isStructuredDrawList(undefined, STRUCTURED_FORMAT), false);

  const base = { format: STRUCTURED_FORMAT, width: 4, height: 3, ops: [] };
  assert.equal(isStructuredDrawList(base, STRUCTURED_FORMAT), true);
  for (const bad of [0, -1, 1.5, '4', Number.NaN, null, undefined]) {
    assert.equal(isStructuredDrawList({ ...base, width: bad }, STRUCTURED_FORMAT), false, `width ${String(bad)}`);
    assert.equal(isStructuredDrawList({ ...base, height: bad }, STRUCTURED_FORMAT), false, `height ${String(bad)}`);
  }
  for (const badOps of [null, undefined, {}, 'ops', 1]) {
    assert.equal(isStructuredDrawList({ ...base, ops: badOps }, STRUCTURED_FORMAT), false);
  }
  assert.equal(isStructuredDrawList({ width: 4, height: 3, ops: [] }, STRUCTURED_FORMAT), false);
});

test('structured draw-list: summarizeStructuredDrawList counts and invalid input', () => {
  const frozen = makeStructuredBuilder()
    .push({ kind: 'fillRect', x: 0 })
    .push({ kind: 'fillRect', x: 1 })
    .push({ kind: 'clear' })
    .freeze();
  assert.deepEqual(summarizeStructuredDrawList(frozen, STRUCTURED_FORMAT), {
    format: STRUCTURED_FORMAT,
    width: 4,
    height: 3,
    total: 3,
    byKind: { fillRect: 2, clear: 1 },
  });
  assert.deepEqual(summarizeStructuredDrawList(makeStructuredBuilder().freeze(), STRUCTURED_FORMAT), {
    format: STRUCTURED_FORMAT,
    width: 4,
    height: 3,
    total: 0,
    byKind: {},
  });
  for (const bad of [null, undefined, { format: 'other/1', width: 4, height: 3, ops: [] }, { format: STRUCTURED_FORMAT, width: 0, height: 3, ops: [] }]) {
    assert.throws(() => summarizeStructuredDrawList(bad, STRUCTURED_FORMAT), (err) => {
      assert.ok(err instanceof TypeError);
      assert.equal(err.message, 'draw-list: drawList required');
      return true;
    });
  }
  assert.throws(() => summarizeStructuredDrawList(null, STRUCTURED_FORMAT, 'mypack'), (err) => {
    assert.ok(err instanceof TypeError);
    assert.equal(err.message, 'mypack: drawList required');
    return true;
  });
});

test('structured draw-list: executeStructuredDrawList order, byKind, decorate, markDirty', () => {
  const calls = [];
  let dirty = 0;
  const fb = { markDirty: () => { dirty += 1; calls.push('markDirty'); } };
  const executors = {
    clear: (fbArg, op, envArg) => { assert.equal(fbArg, fb); calls.push(`clear:${envArg.tag}`); },
    fillRect: (fbArg, op) => { assert.equal(fbArg, fb); calls.push(`fillRect:${op.x}`); },
    blit: (fbArg, op) => calls.push(`blit:${op.kind}`),
  };
  const frozen = makeStructuredBuilder()
    .push({ kind: 'clear' })
    .push({ kind: 'fillRect', x: 1 })
    .push({ kind: 'fillRect', x: 2 })
    .freeze();
  assert.deepEqual(
    executeStructuredDrawList(fb, frozen, executors, { tag: 'env' }, { format: STRUCTURED_FORMAT }),
    { opsExecuted: 3, byKind: { clear: 1, fillRect: 2 } },
  );
  assert.deepEqual(calls, ['clear:env', 'fillRect:1', 'fillRect:2', 'markDirty']);
  assert.equal(dirty, 1, 'markDirty called once for a non-empty list');

  // decorate: a shaped replacement wins; null / kind-less results keep the raw op.
  const decoratedCalls = [];
  let decoratedDirty = 0;
  const fb2 = { markDirty: () => { decoratedDirty += 1; } };
  const decorateCalls = [];
  const env = {
    decorate: (fbArg, raw) => {
      assert.equal(fbArg, fb2);
      decorateCalls.push(raw.kind);
      if (raw.kind === 'fillRect') return { ...raw, kind: 'blit', via: 'decorate' };
      if (raw.kind === 'clear') return {};
      return null;
    },
  };
  const executors2 = {
    clear: () => decoratedCalls.push('clear'),
    fillRect: () => decoratedCalls.push('fillRect'),
    blit: (fbArg, op) => decoratedCalls.push(`blit:${op.via}`),
  };
  const list2 = makeStructuredBuilder().push({ kind: 'clear' }).push({ kind: 'fillRect', x: 5 }).freeze();
  assert.deepEqual(
    executeStructuredDrawList(fb2, list2, executors2, env, { format: STRUCTURED_FORMAT }),
    { opsExecuted: 2, byKind: { clear: 1, blit: 1 } },
  );
  assert.deepEqual(decorateCalls, ['clear', 'fillRect']);
  assert.deepEqual(decoratedCalls, ['clear', 'blit:decorate']);
  assert.equal(decoratedDirty, 1);

  // Empty list: nothing executes and markDirty stays untouched.
  let emptyDirty = 0;
  const fbEmpty = { markDirty: () => { emptyDirty += 1; } };
  assert.deepEqual(
    executeStructuredDrawList(fbEmpty, makeStructuredBuilder().freeze(), executors, {}, { format: STRUCTURED_FORMAT }),
    { opsExecuted: 0, byKind: {} },
  );
  assert.equal(emptyDirty, 0);
  // A framebuffer without markDirty is fine; env=null reaches executors as {}.
  let seenEnv = null;
  const one = makeStructuredBuilder().push({ kind: 'clear' }).freeze();
  assert.deepEqual(
    executeStructuredDrawList({}, one, { clear: (fbArg, op, envArg) => { seenEnv = envArg; } }, null, { format: STRUCTURED_FORMAT }),
    { opsExecuted: 1, byKind: { clear: 1 } },
  );
  assert.deepEqual(seenEnv, {});
});

test('structured draw-list: executeStructuredDrawList error cases', () => {
  const fb = { markDirty: () => { throw new Error('markDirty must not run'); } };
  const executors = { clear: () => {}, fillRect: () => {} };
  const valid = makeStructuredBuilder().push({ kind: 'clear' }).freeze();

  assert.throws(() => executeStructuredDrawList(null, valid, executors, {}, { format: STRUCTURED_FORMAT, label: 'mypack' }), (err) => {
    assert.ok(err instanceof TypeError);
    assert.equal(err.message, 'mypack: framebuffer required');
    return true;
  });
  for (const bad of [null, undefined, { format: 'other/1', width: 4, height: 3, ops: [] }]) {
    assert.throws(() => executeStructuredDrawList(fb, bad, executors, {}, { format: STRUCTURED_FORMAT }), (err) => {
      assert.ok(err instanceof TypeError);
      assert.equal(err.message, 'draw-list: drawList required');
      return true;
    });
  }
  // drawList validation precedes the framebuffer check.
  assert.throws(() => executeStructuredDrawList(null, null, executors, {}, { format: STRUCTURED_FORMAT }), (err) => {
    assert.ok(err instanceof TypeError);
    assert.equal(err.message, 'draw-list: drawList required');
    return true;
  });

  const unknownList = { format: STRUCTURED_FORMAT, width: 1, height: 1, ops: [{ kind: 'nope' }] };
  assert.throws(() => executeStructuredDrawList({}, unknownList, executors, {}, { format: STRUCTURED_FORMAT }), (err) => {
    assert.ok(err instanceof TypeError);
    assert.equal(err.message, 'draw-list: unknown op kind nope');
    return true;
  });
  assert.throws(() => executeStructuredDrawList({}, valid, null, {}, { format: STRUCTURED_FORMAT }), (err) => {
    assert.ok(err instanceof TypeError);
    assert.equal(err.message, 'draw-list: unknown op kind clear');
    return true;
  });
  // Inherited executors do not count: lookup is hasOwn-only.
  const inherited = Object.create({ clear: () => {} });
  assert.throws(() => executeStructuredDrawList({}, valid, inherited, {}, { format: STRUCTURED_FORMAT }), TypeError);
  // decorate may rewrite an op into an unknown kind.
  const ghostList = makeStructuredBuilder().push({ kind: 'clear' }).freeze();
  assert.throws(
    () => executeStructuredDrawList({}, ghostList, executors, { decorate: () => ({ kind: 'ghost' }) }, { format: STRUCTURED_FORMAT }),
    (err) => {
      assert.ok(err instanceof TypeError);
      assert.equal(err.message, 'draw-list: unknown op kind ghost');
      return true;
    },
  );
});
