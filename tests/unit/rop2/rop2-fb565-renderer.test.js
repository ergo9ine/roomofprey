// Rop2Fb565 / Rop2Renderer: the fb565-backed Pack 2 renderer exercised
// in pure Node (zero DOM, zero canvas implementations) against the real
// public/assets2 PNGs. Working RGBA is bit-replication expansion,
// display RGBA is UNORM expansion, and the prim565 draws on
// `renderer.ctx` must match the array framebuffer with a 0-diff.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test, { describe, it } from 'node:test';
import { isRop2RendererImageError } from '../../../src/packs/rop2/adapters/state.js';
import {
  ROP2_FB_HEIGHT,
  ROP2_FB_WIDTH,
  Rop2Fb565,
  createRop2FbPresenter,
  createRop2Fb565ContextShim,
} from '../../../src/packs/rop2/presentation/render/rop2-fb565.js';
import {
  dmDrawRectRGB,
  dmFillRectAlphaRGB,
  dmFillRectBlendingRGB,
  dmFillRectRGB,
  rop2ArrayFb565,
} from '../../../src/packs/rop2/presentation/render/prim565.js';
import { Rop2Renderer } from '../../../src/packs/rop2/presentation/render/rop2-renderer.js';
import { Fb565, isImage565 } from '../../../src/platform/render565/index.js';

const ROOT = new URL('../../../', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('public/assets2/manifest.json', ROOT), 'utf8'));

const indexedItems = manifest.images.filter((item) => item.format === 'rgb565-indexed');
const pngItems = manifest.images.filter((item) => item.format === 'png');
const indexedItem = indexedItems.reduce(
  (best, item) => (!best || item.width * item.height < best.width * best.height ? item : best),
  null,
);
const pngItem = pngItems.find((item) => item.width === 21 && item.height === 10) ?? pngItems[0];

/** Real-file byte source: manifest `/assets2/...` URLs resolve under public/. */
async function fetchBytes(url) {
  return new Uint8Array(await readFile(new URL(`public${url}`, ROOT)));
}

function makeRenderer(overrides = {}) {
  return new Rop2Renderer(null, { fetchBytes, ...overrides });
}

async function rejectionOf(promise) {
  let error = null;
  try {
    await promise;
  } catch (err) {
    error = err;
  }
  assert.ok(error, 'expected promise to reject');
  return error;
}

function makeMockCanvas() {
  const ctx = {
    imageSmoothingEnabled: true,
    putImageDataCalls: [],
    putImageData(imageData, dx, dy) {
      this.putImageDataCalls.push({ imageData, dx, dy });
    },
    createImageData(width, height) {
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
  };
  const canvas = {
    width: 240,
    height: 400,
    getContext(kind) {
      return kind === '2d' ? ctx : null;
    },
  };
  return { canvas, ctx };
}

/** Display layout whose nearest surface is pre-seeded (no DOM needed). */
function makeLayout() {
  const nearest = {
    presentCalls: [],
    invalidateCalls: 0,
    disposeCalls: 0,
    present(frame) {
      this.presentCalls.push(frame);
      return true;
    },
    invalidate() {
      this.invalidateCalls += 1;
      return true;
    },
    dispose() {
      this.disposeCalls += 1;
    },
  };
  const layout = {
    sampleDprCalls: 0,
    sampleDpr() {
      this.sampleDprCalls += 1;
    },
    presenter: nearest,
  };
  return { layout, nearest };
}

function wordAt(fb, x, y) {
  return fb.words[y * fb.width + x];
}

describe('pure-Node construction', () => {
  it('defaults to a null canvas over a 240x400 replicate framebuffer', () => {
    const renderer = new Rop2Renderer();
    assert.equal(ROP2_FB_WIDTH, 240);
    assert.equal(ROP2_FB_HEIGHT, 400);
    assert.equal(renderer.canvas, null);
    assert.ok(renderer.fb instanceof Rop2Fb565);
    assert.ok(renderer.fb instanceof Fb565);
    assert.equal(renderer.fb.width, 240);
    assert.equal(renderer.fb.height, 400);
    assert.equal(renderer.fb.kind, 'rop2-fb565');
    assert.equal(renderer.fb.workingExpansion, 'replicate');
    assert.equal(renderer.ctx.fb, renderer.fb);
    assert.equal(renderer.cache, renderer.assetStore.cache);
    assert.equal(renderer.presentation, null);
    assert.equal(renderer.host, null);
    assert.equal(renderer.doc, null);
    assert.equal(renderer.paintPolicy, null);
    assert.equal(renderer.present(), false);
  });

  it('tolerates a canvas without getContext and stores doc/policy/host', () => {
    const doc = { title: 'fake-doc' };
    const policy = { isEnabled: () => true };
    const renderer = new Rop2Renderer({}, { doc, policy, fetchBytes });
    assert.equal(renderer.doc, doc);
    assert.equal(renderer.paintPolicy, policy);
    assert.equal(renderer.present(), false);
    const host = { playBg() {}, playEffect() {} };
    renderer.setEffectsHost(host);
    assert.equal(renderer.host, host);
  });
});

describe('bit-replication working RGBA vs UNORM display RGBA', () => {
  it('expands r5=3,g6=32,b5=7 as replicate [24,130,57] vs UNORM [25,130,58]', () => {
    const fb = new Rop2Fb565(1, 1);
    fb.words[0] = (3 << 11) | (32 << 5) | 7;
    assert.deepEqual([...fb.toWorkingRgba()], [24, 130, 57, 255]);
    assert.deepEqual([...fb.toDisplayRgba()], [25, 130, 58, 255]);
  });

  it('the context shim reads back replicate working RGBA', () => {
    const fb = new Rop2Fb565(1, 1);
    fb.words[0] = (3 << 11) | (32 << 5) | 7;
    const ctx = createRop2Fb565ContextShim(fb);
    assert.equal(ctx.fb, fb);
    assert.deepEqual([...ctx.getImageData(0, 0, 1, 1).data], [24, 130, 57, 255]);
  });

  it('clone() stays a Rop2Fb565 with kind and replicate expansion', () => {
    const fb = new Rop2Fb565(2, 2);
    fb.words.set([0x1234, 0x8000, 0xffff, 0x0001]);
    fb.setClip(1, 1, 1, 1);
    const copy = fb.clone();
    assert.ok(copy instanceof Rop2Fb565);
    assert.equal(copy.kind, 'rop2-fb565');
    assert.equal(copy.workingExpansion, 'replicate');
    assert.deepEqual([...copy.words], [0x1234, 0x8000, 0xffff, 0x0001]);
    assert.deepEqual(copy.clip, fb.clip);
    copy.words[0] = 0;
    copy.clip.x = 9;
    assert.equal(fb.words[0], 0x1234, 'clone words are independent');
    assert.notEqual(fb.clip.x, 9, 'clone clip is independent');
    assert.ok(copy.clone() instanceof Rop2Fb565);
  });
});

describe('loadImage over the real assets2 manifest', () => {
  it('manifest holds both rgb565-indexed (1303) and png (2) records', () => {
    assert.equal(indexedItems.length, 1303);
    assert.equal(pngItems.length, 2);
    assert.ok(indexedItem);
    assert.ok(pngItem);
  });

  it('decodes an rgb565-indexed PNG preserving its indexed alpha channel', async () => {
    const renderer = makeRenderer();
    const image = await renderer.loadImage(indexedItem.src, indexedItem.format);
    assert.equal(image.width, indexedItem.width);
    assert.equal(image.height, indexedItem.height);
    assert.equal(image.kind, 'image565');
    assert.ok(isImage565(image));
    assert.equal(image.words.length, indexedItem.width * indexedItem.height);
    assert.equal(image.alpha.length, indexedItem.width * indexedItem.height);
  });

  it('decodes a plain-png PNG with opaque (non-magenta) alpha', async () => {
    const renderer = makeRenderer();
    const image = await renderer.loadImage(pngItem.src, pngItem.format);
    assert.equal(image.width, pngItem.width);
    assert.equal(image.height, pngItem.height);
    assert.equal(image.kind, 'image565');
    assert.ok(isImage565(image));
    assert.ok([...image.alpha].every((a) => a === 0 || a === 255));
  });

  it('caches by URL and clearImageCache forces a refetch', async () => {
    const fetched = [];
    const countingFetch = async (url) => {
      fetched.push(url);
      return fetchBytes(url);
    };
    const renderer = makeRenderer({ fetchBytes: countingFetch });
    const first = await renderer.loadImage(pngItem.src, pngItem.format);
    const second = await renderer.loadImage(pngItem.src, pngItem.format);
    assert.equal(second, first);
    assert.deepEqual(fetched, [pngItem.src]);
    renderer.clearImageCache();
    assert.equal(renderer.cache.size, 0);
    const third = await renderer.loadImage(pngItem.src, pngItem.format);
    assert.notEqual(third, first);
    assert.deepEqual(fetched, [pngItem.src, pngItem.src]);
  });
});

describe('isRop2RendererImageError prefixes', () => {
  it('fetch failure becomes "renderer: cannot fetch <url>"', async () => {
    const renderer = makeRenderer({
      fetchBytes: async () => { throw new Error('socket boom'); },
    });
    const url = '/assets2/images/missing.png';
    const error = await rejectionOf(renderer.loadImage(url, 'png'));
    assert.equal(error.message, `renderer: cannot fetch ${url}`);
    assert.equal(isRop2RendererImageError(error), true);
  });

  it('corrupt PNG becomes "renderer: cannot load <url>: <cause>"', async () => {
    const renderer = makeRenderer({
      fetchBytes: async () => Uint8Array.from(Buffer.from('definitely not a png.....', 'utf8')),
    });
    const url = '/assets2/images/corrupt.png';
    const error = await rejectionOf(renderer.loadImage(url, 'rgb565-indexed'));
    assert.ok(error.message.startsWith(`renderer: cannot load ${url}: `));
    assert.equal(isRop2RendererImageError(error), true);
  });

  it('timeout becomes a TimeoutError "renderer: image load timed out (25ms): <url>"', async () => {
    const renderer = makeRenderer({
      assetLoadTimeoutMs: 25,
      fetchBytes: () => new Promise(() => {}),
    });
    const url = '/assets2/images/slow.png';
    const error = await rejectionOf(renderer.loadImage(url, 'png'));
    assert.equal(error.name, 'TimeoutError');
    assert.equal(error.message, `renderer: image load timed out (25ms): ${url}`);
    assert.equal(isRop2RendererImageError(error), true);
  });

  it('abort becomes "renderer: image load aborted: <url>"', async () => {
    const renderer = makeRenderer({
      fetchBytes: async () => {
        const abort = new Error('The operation was aborted');
        abort.name = 'AbortError';
        throw abort;
      },
    });
    const url = '/assets2/images/aborted.png';
    const error = await rejectionOf(renderer.loadImage(url, 'png'));
    assert.equal(error.name, 'AbortError');
    assert.equal(error.message, `renderer: image load aborted: ${url}`);
    assert.equal(isRop2RendererImageError(error), true);
  });

  it('rejects non-renderer errors, strings, and null', () => {
    assert.equal(isRop2RendererImageError(new Error('renderer: something else')), false);
    assert.equal(isRop2RendererImageError(new Error('logic boom')), false);
    assert.equal(isRop2RendererImageError('plain string'), false);
    assert.equal(isRop2RendererImageError(null), false);
    assert.equal(isRop2RendererImageError({ message: 'renderer: cannot fetch x' }), true);
  });
});

/** The same prim565 sequence applied to a ctx target and an array fb target. */
function applyPrims(target) {
  dmFillRectRGB(target, 10, 10, 60, 40, 0x336699);
  dmFillRectAlphaRGB(target, 30, 25, 70, 45, 50, 0xff8800);
  dmFillRectBlendingRGB(target, 55, 55, 45, 35, 4, 0x2244cc);
  dmDrawRectRGB(target, 5, 5, 90, 70, 0x00ff88);
}

describe('prim565 on renderer.ctx matches rop2ArrayFb565 (0-diff)', () => {
  it('fill / alpha-fill / blending-fill / draw-rect land byte-identical words', () => {
    const renderer = makeRenderer();
    const arrayFb = rop2ArrayFb565(240, 400);
    applyPrims(renderer.ctx);
    applyPrims(arrayFb);
    assert.ok(arrayFb.data.some((word) => word !== 0), 'primitives painted');
    assert.deepEqual(renderer.fb.words, arrayFb.data);
  });
});

describe('clear, drawSpriteParts, snapshot/restore, bytes, shim factory', () => {
  it('drawSpriteParts blits an opaque pixel, honors alpha 0, rejects missing parts', async () => {
    const renderer = makeRenderer();
    const image = await renderer.loadImage(pngItem.src, pngItem.format);
    let opaque = null;
    for (let i = 0; i < image.alpha.length && !opaque; i += 1) {
      if (image.alpha[i] === 255) {
        opaque = { x: i % image.width, y: Math.floor(i / image.width), word: image.words[i] };
      }
    }
    assert.ok(opaque, 'png fixture has an opaque pixel');
    renderer.drawSpriteParts([image], [{ image: 0, x: 0, y: 0 }], 5, 7, 1);
    assert.equal(wordAt(renderer.fb, 5 + opaque.x, 7 + opaque.y), opaque.word);
    renderer.clear();
    renderer.drawSpriteParts([image], [{ image: 0, x: 0, y: 0 }], 5, 7, 0);
    assert.equal(wordAt(renderer.fb, 5 + opaque.x, 7 + opaque.y), 0);
    assert.throws(
      () => renderer.drawSpriteParts([image], [{ image: 3, x: 0, y: 0 }], 0, 0),
      /renderer: sprite part images\[3\] missing/,
    );
  });

  it('clear() zeroes the framebuffer', () => {
    const renderer = makeRenderer();
    renderer.fb.fillRect565(0, 0, 240, 400, 0xffff);
    renderer.clear();
    assert.deepEqual(renderer.fb.words, new Uint16Array(240 * 400));
  });

  it('snapshotFb()/restoreFb() round-trip and stay independent', () => {
    const renderer = makeRenderer();
    renderer.fb.fillRect565(0, 0, 4, 4, 0xabcd);
    const snap = renderer.snapshotFb();
    assert.ok(snap instanceof Rop2Fb565);
    assert.notEqual(snap, renderer.fb);
    renderer.fb.fillRect565(0, 0, 4, 4, 0x1111);
    assert.equal(snap.words[0], 0xabcd, 'snapshot is a copy');
    renderer.clear();
    renderer.restoreFb(snap);
    assert.deepEqual(renderer.fb.words, snap.words);
    assert.throws(() => renderer.restoreFb(new Rop2Fb565(2, 2)), TypeError);
  });

  it('toRgb565Bytes() is little-endian and reuses the output buffer', () => {
    const renderer = makeRenderer();
    renderer.fb.words[0] = 0x1234;
    renderer.fb.words[1] = 0x8000;
    const bytes = renderer.toRgb565Bytes();
    assert.equal(bytes.length, 240 * 400 * 2);
    assert.deepEqual([...bytes.subarray(0, 4)], [0x34, 0x12, 0x00, 0x80]);
    const out = new Uint8Array(240 * 400 * 2);
    assert.equal(renderer.toRgb565Bytes(out), out);
  });

  it('createContextShim() binds the live fb by default and a custom fb on request', () => {
    const renderer = makeRenderer();
    assert.equal(renderer.createContextShim().fb, renderer.fb);
    const custom = new Rop2Fb565(3, 2);
    const shim = renderer.createContextShim(custom);
    shim.fillStyle = '#ff0000';
    shim.fillRect(0, 0, 1, 1);
    assert.equal(custom.words[0], 0xf800);
  });
});

describe('installPresentation, present(), invalidate(), dispose()', () => {
  it('keeps the first presenter only and present() hands it the live fb', () => {
    const renderer = makeRenderer();
    const seen = [];
    const fake = {
      presentFb(fb) {
        seen.push(fb);
        return true;
      },
    };
    assert.equal(renderer.installPresentation(null), false);
    assert.equal(renderer.installPresentation(undefined), false);
    assert.equal(renderer.presentation, null);
    assert.equal(renderer.installPresentation(fake), true);
    assert.equal(renderer.installPresentation({ presentFb: () => true }), false);
    assert.equal(renderer.presentation, fake);
    assert.equal(renderer.present(), true);
    assert.equal(seen[0], renderer.fb);
  });

  it('falls back to a present()-only presenter (native surface shape)', () => {
    const renderer = makeRenderer();
    let calls = 0;
    assert.equal(renderer.installPresentation({
      present() {
        calls += 1;
        return true;
      },
    }), true);
    assert.equal(renderer.present(), true);
    assert.equal(calls, 1);
  });

  it('wraps a bare display layout in the rop2 fb presenter', () => {
    const { canvas, ctx } = makeMockCanvas();
    const { layout, nearest } = makeLayout();
    const renderer = new Rop2Renderer(canvas, { fetchBytes });
    assert.equal(renderer.installPresentation(layout), true);
    const presenter = renderer.presentation;
    assert.notEqual(presenter, layout);
    assert.equal(typeof presenter.presentFb, 'function');
    assert.equal(typeof presenter.present, 'function');
    assert.equal(typeof presenter.invalidate, 'function');
    assert.equal(typeof presenter.dispose, 'function');
    assert.equal(presenter.layout, layout);
    assert.equal(presenter.nearest, nearest);
    assert.equal(renderer.installPresentation({ presentFb: () => true }), false);

    assert.equal(renderer.present(), true);
    assert.equal(ctx.putImageDataCalls.length, 1);
    assert.equal(ctx.putImageDataCalls[0].imageData.width, 240);
    assert.equal(ctx.putImageDataCalls[0].imageData.height, 400);
    assert.equal(layout.sampleDprCalls, 1);
    assert.deepEqual(nearest.presentCalls, [canvas]);

    // present() re-presents the last fb; present(fb) switches to the caller's fb.
    assert.equal(presenter.present(), true);
    assert.equal(ctx.putImageDataCalls.length, 2);
    const other = new Rop2Fb565(2, 1);
    assert.equal(presenter.present(other), true);
    assert.equal(ctx.putImageDataCalls.at(-1).imageData.width, 2);
    assert.equal(presenter.present(), true);
    assert.equal(ctx.putImageDataCalls.at(-1).imageData.width, 2);

    assert.equal(presenter.invalidate(), true);
    assert.equal(nearest.invalidateCalls, 1);

    presenter.dispose();
    assert.equal(nearest.disposeCalls, 1);
    assert.equal(presenter.layout, null);
    assert.equal(presenter.nearest, null);
    assert.equal(presenter.presentFb(renderer.fb), false);
    assert.equal(presenter.present(), false);
    assert.equal(renderer.present(), false);
    presenter.dispose();
    assert.equal(nearest.disposeCalls, 1, 'dispose is idempotent');
  });

  it('createRop2FbPresenter returns null for contextless canvases', () => {
    const { layout } = makeLayout();
    assert.equal(createRop2FbPresenter(null, layout), null);
    assert.equal(createRop2FbPresenter(undefined, layout), null);
    assert.equal(createRop2FbPresenter({}, layout), null);
    assert.equal(createRop2FbPresenter({ getContext: () => null }, layout), null);
  });

  it('presenter without a layout still blits; present() needs a prior fb', () => {
    const { canvas, ctx } = makeMockCanvas();
    const presenter = createRop2FbPresenter(canvas);
    assert.ok(presenter);
    assert.equal(presenter.present(), false);
    const fb = new Rop2Fb565(3, 2);
    assert.equal(presenter.presentFb(fb), true);
    assert.equal(ctx.putImageDataCalls.length, 1);
    assert.equal(presenter.present(), true);
    assert.equal(ctx.putImageDataCalls.length, 2);
    assert.equal(presenter.invalidate(), false);
    presenter.dispose();
    assert.equal(presenter.presentFb(fb), false);
  });

  it('present() falls back to a one-shot canvas blit with no presenter', () => {
    const { canvas, ctx } = makeMockCanvas();
    const renderer = new Rop2Renderer(canvas, { fetchBytes });
    assert.equal(renderer.presentation, null);
    assert.equal(renderer.present(), true);
    assert.equal(ctx.putImageDataCalls.length, 1);
    assert.equal(ctx.imageSmoothingEnabled, false);
  });
});

test('zero DOM globals in the test process', () => {
  assert.equal(typeof globalThis.document, 'undefined');
});
