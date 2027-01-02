// Rop3Fb565 / Rop3Renderer: the fb565-backed Pack 3 renderer exercised
// in pure Node (zero DOM, zero canvas implementations) against the real
// public/assets3 PNGs. Working RGBA is bit-replication expansion
// (useWorkingRgba: true), display RGBA is UNORM expansion, onMutate
// mutations coalesce into one microtask present, and the prim565 draws
// on `renderer.ctx` must match the array framebuffer with a 0-diff
// (including Pack 3's mode-5 divisor 31 and alpha-0 blending no-op).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test, { describe, it } from 'node:test';
import {
  ROP3_FB_HEIGHT,
  ROP3_FB_WIDTH,
  Rop3Fb565,
  createRop3FbPresenter,
  createRop3Fb565ContextShim,
} from '../../../src/packs/rop3/presentation/render/rop3-fb565.js';
import {
  dmBoxBlurLCD,
  dmFillRectAlphaRGB,
  dmFillRectBlendingAlphaRGB3,
  dmFillRectBlendingRGB3,
  dmFillRectRGB,
  dmGrayLcd,
  rop3ArrayFb565,
  rop3BlendTableValue,
  rop3ConstantFillBorderRect,
  rop3DrawBlendText565,
  rop3MenuFrameRoundLineRect,
} from '../../../src/packs/rop3/presentation/render/prim565.js';
import { Rop3Renderer, getRop3RendererForCanvas } from '../../../src/packs/rop3/presentation/render/rop3-renderer.js';
import { Fb565, isImage565 } from '../../../src/platform/render565/index.js';

const ROOT = new URL('../../../', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('public/assets3/manifest.json', ROOT), 'utf8'));

const indexedItems = manifest.images.filter((item) => item.format === 'rgb565-indexed');
const pngItems = manifest.images.filter((item) => item.format === 'png');
const pngItem = pngItems[0];

/** Real-file byte source: manifest `/assets3/...` URLs resolve under public/. */
async function fetchBytes(url) {
  return new Uint8Array(await readFile(new URL(`public${url}`, ROOT)));
}

function makeRenderer(overrides = {}) {
  return new Rop3Renderer(null, { fetchBytes, ...overrides });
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

/** Bare display layout (sampleDpr only): installPresentation wraps it. */
function makeDisplayLayout() {
  return {
    sampleDprCalls: 0,
    sampleDpr() {
      this.sampleDprCalls += 1;
    },
  };
}

/** Present-capable layout for createRop3FbPresenter's nearest surface. */
function makePresentLayout() {
  const layout = {
    sampleDprCalls: 0,
    presentCalls: [],
    sampleDpr() {
      this.sampleDprCalls += 1;
    },
    present(frame) {
      this.presentCalls.push(frame);
      return true;
    },
    presenter: {
      disposeCalls: 0,
      dispose() {
        this.disposeCalls += 1;
      },
    },
  };
  return layout;
}

function wordAt(fb, x, y) {
  return fb.words[y * fb.width + x];
}

/** O(N) TypedArray equality: never deepEqual a large buffer (OOM diff). */
function assertWordsEqual(actual, expected, label) {
  assert.equal(actual.length, expected.length, `${label}: length`);
  for (let i = 0; i < actual.length; i += 1) {
    if (actual[i] !== expected[i]) {
      assert.fail(`${label}: word ${i} ${actual[i]} !== ${expected[i]}`);
    }
  }
}

function seedPair() {
  const renderer = makeRenderer();
  const arrayFb = rop3ArrayFb565(240, 400);
  for (let i = 0; i < 240 * 400; i += 1) {
    const word = ((i * 31) ^ (i >> 3)) & 0xffff;
    renderer.fb.words[i] = word;
    arrayFb.data[i] = word;
  }
  return { renderer, arrayFb };
}

function assertParity(renderer, arrayFb, label) {
  assert.ok(arrayFb.data.some((word) => word !== 0), `${label}: painted`);
  assertWordsEqual(renderer.fb.words, arrayFb.data, label);
}

describe('Rop3Fb565', () => {
  it('defaults to 240x400 kind rop3-fb565 with replicate working expansion', () => {
    const fb = new Rop3Fb565();
    assert.equal(ROP3_FB_WIDTH, 240);
    assert.equal(ROP3_FB_HEIGHT, 400);
    assert.ok(fb instanceof Fb565);
    assert.equal(fb.width, 240);
    assert.equal(fb.height, 400);
    assert.equal(fb.kind, 'rop3-fb565');
    assert.equal(fb.workingExpansion, 'replicate');
    assert.equal(fb.onMutate, null);
    const small = new Rop3Fb565(3, 2);
    assert.equal(small.words.length, 6);
  });

  it('toWorkingRgba replicates bits while toDisplayRgba uses UNORM scaling', () => {
    const fb = new Rop3Fb565(1, 1);
    fb.words[0] = (3 << 11) | (32 << 5) | 7;
    assert.deepEqual([...fb.toWorkingRgba()], [24, 130, 57, 255]);
    assert.deepEqual([...fb.toDisplayRgba()], [25, 130, 58, 255]);
    fb.words[0] = 0x0000;
    assert.deepEqual([...fb.toWorkingRgba()], [0, 0, 0, 255]);
    assert.deepEqual([...fb.toDisplayRgba()], [0, 0, 0, 255]);
    fb.words[0] = 0xffff;
    assert.deepEqual([...fb.toWorkingRgba()], [255, 255, 255, 255]);
    assert.deepEqual([...fb.toDisplayRgba()], [255, 255, 255, 255]);
  });

  it('the context shim reads back replicate working RGBA', () => {
    const fb = new Rop3Fb565(1, 1);
    fb.words[0] = (3 << 11) | (32 << 5) | 7;
    const ctx = createRop3Fb565ContextShim(fb);
    assert.equal(ctx.fb, fb);
    assert.deepEqual([...ctx.getImageData(0, 0, 1, 1).data], [24, 130, 57, 255]);
  });

  it('clone() is detached and does not copy onMutate', () => {
    let mutations = 0;
    const fb = new Rop3Fb565(2, 2, { onMutate: () => { mutations += 1; } });
    fb.words.set([0x1234, 0x8000, 0xffff, 0x0001]);
    fb.setClip(1, 1, 1, 1);
    const copy = fb.clone();
    assert.ok(copy instanceof Rop3Fb565);
    assert.equal(copy.kind, 'rop3-fb565');
    assert.equal(copy.workingExpansion, 'replicate');
    assert.equal(copy.onMutate, null, 'clone drops the onMutate hook');
    assertWordsEqual(copy.words, fb.words, 'clone words');
    assert.deepEqual(copy.clip, fb.clip);
    copy.words[0] = 0;
    copy.clip.x = 9;
    copy.fillRect565(0, 0, 2, 2, 0x1111);
    assert.equal(fb.words[0], 0x1234, 'clone words are independent');
    assert.notEqual(fb.clip.x, 9, 'clone clip is independent');
    assert.equal(mutations, 0, 'clone mutations never fire the source hook');
  });

  it('copyFrom() copies words and fires onMutate', () => {
    let mutations = 0;
    const target = new Rop3Fb565(2, 1, { onMutate: () => { mutations += 1; } });
    const source = new Rop3Fb565(2, 1);
    source.words.set([0xabcd, 0x4321]);
    target.copyFrom(source);
    assertWordsEqual(target.words, source.words, 'copyFrom words');
    assert.equal(mutations, 1);
    assert.throws(() => target.copyFrom(new Rop3Fb565(1, 1)), TypeError);
    assert.equal(mutations, 1, 'rejected copyFrom does not fire');
  });
});

describe('pure-Node construction and canvas registry', () => {
  it('null canvas: replicate fb, no presenter, present() is false', () => {
    const renderer = new Rop3Renderer();
    assert.equal(renderer.canvas, null);
    assert.ok(renderer.fb instanceof Rop3Fb565);
    assert.equal(renderer.fb.workingExpansion, 'replicate');
    assert.equal(renderer.fb.onMutate, null, 'no canvas means no present hook');
    assert.equal(renderer.ctx.fb, renderer.fb);
    assert.equal(renderer.cache, renderer.assetStore.cache);
    assert.equal(renderer.presentation, null);
    assert.equal(renderer.present(), false);
  });

  it('tolerates a contextless canvas object and stores doc/policy/host', () => {
    const doc = { title: 'fake-doc' };
    const policy = { isEnabled: () => true };
    const renderer = new Rop3Renderer({}, { doc, policy, fetchBytes });
    assert.equal(renderer.doc, doc);
    assert.equal(renderer.paintPolicy, policy);
    assert.equal(renderer.present(), false);
    const host = { playBg() {}, playEffect() {} };
    renderer.setEffectsHost(host);
    assert.equal(renderer.host, host);
  });

  it('getRop3RendererForCanvas resolves the bound renderer or null', () => {
    const { canvas } = makeMockCanvas();
    const renderer = new Rop3Renderer(canvas, { fetchBytes });
    assert.equal(getRop3RendererForCanvas(canvas), renderer);
    assert.equal(getRop3RendererForCanvas({}), null);
    assert.equal(getRop3RendererForCanvas(null), null);
    assert.equal(getRop3RendererForCanvas(undefined), null);
    assert.equal(getRop3RendererForCanvas('canvas'), null);
    renderer.dispose();
  });
});

describe('loadImage over the real assets3 manifest', () => {
  it('manifest holds rgb565-indexed (1645) and plain-png (8) records', () => {
    assert.equal(indexedItems.length, 1645);
    assert.equal(pngItems.length, 8);
    assert.ok(pngItem);
  });

  it('decodes an rgb565-indexed PNG preserving its tRNS alpha channel', async () => {
    const renderer = makeRenderer();
    const candidates = [...indexedItems]
      .filter((item) => item.width >= 8 && item.height >= 8)
      .sort((a, b) => a.width * a.height - b.width * b.height)
      .slice(0, 40);
    let image = null;
    let item = null;
    for (const candidate of candidates) {
      const decoded = await renderer.loadImage(candidate.src, candidate.format);
      if ([...decoded.alpha].some((a) => a < 255)) {
        image = decoded;
        item = candidate;
        break;
      }
    }
    assert.ok(image, 'found an indexed image with transparent pixels');
    assert.equal(image.width, item.width);
    assert.equal(image.height, item.height);
    assert.equal(image.kind, 'image565');
    assert.ok(isImage565(image));
    assert.equal(image.words.length, item.width * item.height);
    assert.equal(image.alpha.length, item.width * item.height);
    assert.ok([...image.alpha].some((a) => a === 255), 'keeps opaque pixels');
  });

  it('decodes a plain-png PNG keyed fully opaque', async () => {
    const renderer = makeRenderer();
    const image = await renderer.loadImage(pngItem.src, pngItem.format);
    assert.equal(image.width, pngItem.width);
    assert.equal(image.height, pngItem.height);
    assert.equal(image.kind, 'image565');
    assert.ok(isImage565(image));
    assert.equal(image.words.length, pngItem.width * pngItem.height);
    assert.ok([...image.alpha].every((a) => a === 255));
  });

  it('caches by URL; clearImageCache and clearCache both force a refetch', async () => {
    const fetched = [];
    const countingFetch = async (url) => {
      fetched.push(url);
      return fetchBytes(url);
    };
    const renderer = makeRenderer({ fetchBytes: countingFetch });
    const first = await renderer.loadImage(pngItem.src, pngItem.format);
    assert.equal(await renderer.loadImage(pngItem.src, pngItem.format), first);
    assert.deepEqual(fetched, [pngItem.src]);
    renderer.clearImageCache();
    assert.equal(renderer.cache.size, 0);
    const second = await renderer.loadImage(pngItem.src, pngItem.format);
    assert.notEqual(second, first);
    renderer.clearCache();
    assert.equal(renderer.cache.size, 0);
    const third = await renderer.loadImage(pngItem.src, pngItem.format);
    assert.notEqual(third, second);
    assert.deepEqual(fetched, [pngItem.src, pngItem.src, pngItem.src]);
  });
});

describe('drawSpriteParts, clear, snapshot/restore, bytes, shim, dispose', () => {
  it('drawSpriteParts blits opaque pixels, honors alpha 0, rejects missing parts', () => {
    const renderer = makeRenderer();
    const image = {
      kind: 'image565',
      width: 2,
      height: 1,
      words: Uint16Array.from([0xf800, 0x07e0]),
      alpha: Uint8Array.from([255, 255]),
    };
    renderer.drawSpriteParts([image], [{ image: 0, x: 0, y: 0 }], 5, 7, 1);
    assert.equal(wordAt(renderer.fb, 5, 7), 0xf800);
    assert.equal(wordAt(renderer.fb, 6, 7), 0x07e0);
    renderer.clear();
    renderer.drawSpriteParts([image], [{ image: 0, x: 0, y: 0 }], 5, 7, 0);
    assert.equal(wordAt(renderer.fb, 5, 7), 0);
    assert.throws(
      () => renderer.drawSpriteParts([image], [{ image: 3, x: 0, y: 0 }], 0, 0),
      /renderer: sprite part images\[3\] missing/,
    );
  });

  it('clear() zeroes the framebuffer', () => {
    const renderer = makeRenderer();
    renderer.fb.fillRect565(0, 0, 240, 400, 0xffff);
    renderer.clear();
    assert.ok(!renderer.fb.words.some((word) => word !== 0));
  });

  it('snapshotFb()/restoreFb() round-trip and stay independent', () => {
    const renderer = makeRenderer();
    renderer.fb.fillRect565(0, 0, 4, 4, 0xabcd);
    const snap = renderer.snapshotFb();
    assert.ok(snap instanceof Rop3Fb565);
    assert.notEqual(snap, renderer.fb);
    renderer.fb.fillRect565(0, 0, 4, 4, 0x1111);
    assert.equal(snap.words[0], 0xabcd, 'snapshot is a copy');
    renderer.clear();
    renderer.restoreFb(snap);
    assertWordsEqual(renderer.fb.words, snap.words, 'restored');
    assert.throws(() => renderer.restoreFb(new Rop3Fb565(2, 2)), TypeError);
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
    const custom = new Rop3Fb565(3, 2);
    const shim = renderer.createContextShim(custom);
    shim.fillStyle = '#ff0000';
    shim.fillRect(0, 0, 1, 1);
    assert.equal(custom.words[0], 0xf800);
  });

  it('dispose() tears down the presenter, clears the cache, and blocks present', async () => {
    const renderer = makeRenderer();
    await renderer.loadImage(pngItem.src, pngItem.format);
    assert.ok(renderer.cache.size > 0);
    let disposeCalls = 0;
    renderer.installPresentation({ presentFb: () => true, dispose: () => { disposeCalls += 1; } });
    renderer.dispose();
    assert.equal(disposeCalls, 1);
    assert.equal(renderer.presentation, null);
    assert.equal(renderer.cache.size, 0);
    assert.equal(renderer.present(), false);
    renderer.dispose();
    assert.equal(disposeCalls, 1, 'dispose is idempotent');
  });
});

describe('schedulePresent microtask coalescing', () => {
  it('5 mutations in one turn present exactly once after the microtask', async () => {
    const { canvas } = makeMockCanvas();
    const renderer = new Rop3Renderer(canvas, { fetchBytes });
    let presents = 0;
    const seen = [];
    assert.equal(renderer.installPresentation({
      presentFb(fb) {
        presents += 1;
        seen.push(fb);
        return true;
      },
    }), true);
    renderer.fb.fillRect565(0, 0, 4, 4, 0xffff);
    renderer.ctx.fillStyle = '#00ff00';
    renderer.ctx.fillRect(10, 10, 4, 4);
    dmFillRectRGB(renderer.ctx, 20, 20, 4, 4, 0x0000ff);
    renderer.fb.fillRect565(30, 30, 4, 4, 0xf800);
    renderer.ctx.fillRect(40, 40, 4, 4);
    assert.equal(presents, 0, 'nothing presents synchronously');
    await Promise.resolve();
    assert.equal(presents, 1, 'five mutations coalesce into one present');
    assert.equal(seen[0], renderer.fb);
    renderer.fb.fillRect565(50, 50, 4, 4, 0x07e0);
    await Promise.resolve();
    assert.equal(presents, 2, 'a later mutation schedules a fresh present');
    renderer.dispose();
  });

  it('never presents after dispose even when the fb mutates', async () => {
    const { canvas } = makeMockCanvas();
    const renderer = new Rop3Renderer(canvas, { fetchBytes });
    let presents = 0;
    renderer.installPresentation({
      presentFb() {
        presents += 1;
        return true;
      },
    });
    renderer.dispose();
    renderer.fb.fillRect565(0, 0, 4, 4, 0xffff);
    renderer.schedulePresent();
    await Promise.resolve();
    assert.equal(presents, 0);
  });

  it('beginPresentBatch/endPresentBatch holds presents across async awaits and flushes once', async () => {
    const { canvas } = makeMockCanvas();
    const renderer = new Rop3Renderer(canvas, { fetchBytes });
    let presents = 0;
    renderer.installPresentation({
      presentFb() {
        presents += 1;
        return true;
      },
    });
    renderer.beginPresentBatch();
    renderer.fb.fillRect565(0, 0, 4, 4, 0xffff);
    await Promise.resolve();
    assert.equal(presents, 0);
    renderer.beginPresentBatch();
    renderer.fb.fillRect565(10, 10, 4, 4, 0xf800);
    await Promise.resolve();
    assert.equal(presents, 0);
    renderer.endPresentBatch();
    await Promise.resolve();
    assert.equal(presents, 0, 'inner end does not flush while the outer batch is open');
    renderer.endPresentBatch();
    await Promise.resolve();
    assert.equal(presents, 1, 'outermost end flushes exactly once');
    renderer.dispose();
  });

  it('endPresentBatch without mutations schedules nothing, and dispose clears pending batch state', async () => {
    const { canvas } = makeMockCanvas();
    const renderer = new Rop3Renderer(canvas, { fetchBytes });
    let presents = 0;
    renderer.installPresentation({
      presentFb() {
        presents += 1;
        return true;
      },
    });
    renderer.beginPresentBatch();
    renderer.endPresentBatch();
    await Promise.resolve();
    assert.equal(presents, 0);
    renderer.beginPresentBatch();
    renderer.fb.fillRect565(0, 0, 4, 4, 0xffff);
    renderer.dispose();
    renderer.endPresentBatch();
    await Promise.resolve();
    assert.equal(presents, 0);
  });
});

describe('createRop3FbPresenter (useWorkingRgba: true)', () => {
  it('returns null for contextless canvases', () => {
    const layout = makePresentLayout();
    assert.equal(createRop3FbPresenter(null, layout), null);
    assert.equal(createRop3FbPresenter(undefined, layout), null);
    assert.equal(createRop3FbPresenter({}, layout), null);
    assert.equal(createRop3FbPresenter({ getContext: () => null }, layout), null);
  });

  it('writes bit-replicated working RGBA (not UNORM) and calls layout.present()', () => {
    const { canvas, ctx } = makeMockCanvas();
    const layout = makePresentLayout();
    const presenter = createRop3FbPresenter(canvas, layout);
    assert.ok(presenter);
    assert.equal(presenter.layout, layout);
    const fb = new Rop3Fb565(1, 1);
    fb.words[0] = (3 << 11) | (32 << 5) | 7;
    assert.equal(presenter.presentFb(fb), true);
    assert.equal(ctx.putImageDataCalls.length, 1);
    assert.equal(ctx.putImageDataCalls[0].imageData.width, 1);
    assert.equal(ctx.putImageDataCalls[0].imageData.height, 1);
    assert.deepEqual([...ctx.putImageDataCalls[0].imageData.data], [24, 130, 57, 255]);
    assert.deepEqual([...ctx.putImageDataCalls[0].imageData.data], [...fb.toWorkingRgba()]);
    assert.notDeepEqual([...ctx.putImageDataCalls[0].imageData.data], [...fb.toDisplayRgba()]);
    assert.equal(layout.sampleDprCalls, 1);
    assert.equal(layout.presentCalls.length, 1, 'layout.present() ran once');
  });

  it('skips duplicate layout.present() when displayCtx.__rop3PresentHooked is set', () => {
    const { canvas, ctx } = makeMockCanvas();
    const layout = makePresentLayout();
    const originalPutImageData = ctx.putImageData.bind(ctx);
    ctx.__rop3PresentHooked = true;
    ctx.putImageData = (...args) => {
      const out = originalPutImageData(...args);
      layout.present();
      return out;
    };
    const presenter = createRop3FbPresenter(canvas, layout);
    const fb = new Rop3Fb565(1, 1);
    assert.equal(presenter.presentFb(fb), true);
    assert.equal(layout.presentCalls.length, 1);
    presenter.dispose();
    assert.equal(layout.presenter.disposeCalls, 1);
  });

  it('re-presents the last fb, switches on present(fb), disposes once', () => {
    const { canvas, ctx } = makeMockCanvas();
    const layout = makePresentLayout();
    const presenter = createRop3FbPresenter(canvas, layout);
    assert.equal(presenter.present(), false, 'no fb presented yet');
    const first = new Rop3Fb565(3, 2);
    assert.equal(presenter.presentFb(first), true);
    assert.equal(presenter.present(), true, 're-presents the last fb');
    const other = new Rop3Fb565(2, 1);
    assert.equal(presenter.present(other), true);
    assert.equal(ctx.putImageDataCalls.at(-1).imageData.width, 2);
    assert.equal(presenter.present(), true);
    assert.equal(ctx.putImageDataCalls.at(-1).imageData.width, 2);
    presenter.dispose();
    assert.equal(layout.presenter.disposeCalls, 1);
    assert.equal(presenter.presentFb(first), false);
    assert.equal(presenter.present(), false);
    presenter.dispose();
    assert.equal(layout.presenter.disposeCalls, 1, 'dispose is idempotent');
  });

  it('renderer wraps a bare display layout in the rop3 presenter', () => {
    const { canvas, ctx } = makeMockCanvas();
    const layout = makeDisplayLayout();
    const renderer = new Rop3Renderer(canvas, { fetchBytes });
    assert.equal(renderer.installPresentation(layout), true);
    assert.notEqual(renderer.presentation, layout);
    assert.equal(typeof renderer.presentation.presentFb, 'function');
    assert.equal(renderer.installPresentation({ presentFb: () => true }), false);
    assert.equal(renderer.present(), true);
    assert.equal(ctx.putImageDataCalls.length, 1);
    assert.equal(layout.sampleDprCalls, 1);
    renderer.dispose();
  });

  it('renderer wraps an attachRop3Display-shaped layout (sampleDpr + present, no presentFb)', () => {
    const { canvas, ctx } = makeMockCanvas();
    const layout = makePresentLayout();
    assert.equal(typeof layout.sampleDpr, 'function');
    assert.equal(typeof layout.present, 'function');
    assert.equal(layout.presentFb, undefined);
    const renderer = new Rop3Renderer(canvas, { fetchBytes });
    assert.equal(renderer.installPresentation(layout), true);
    assert.notEqual(renderer.presentation, layout);
    assert.equal(typeof renderer.presentation.presentFb, 'function');
    renderer.fb.words[0] = (3 << 11) | (32 << 5) | 7;
    assert.equal(renderer.present(), true);
    assert.equal(ctx.putImageDataCalls.length, 1);
    assert.deepEqual([...ctx.putImageDataCalls[0].imageData.data.subarray(0, 4)], [24, 130, 57, 255]);
    assert.equal(layout.presentCalls.length, 1);
    renderer.dispose();
  });

  it('fallback present without installPresentation reuses one ImageData buffer across repeated presents', () => {
    const { canvas, ctx } = makeMockCanvas();
    const renderer = new Rop3Renderer(canvas, { fetchBytes });
    for (let i = 0; i < 5; i += 1) {
      assert.equal(renderer.present(), true);
    }
    assert.equal(ctx.putImageDataCalls.length, 5);
    for (let i = 1; i < ctx.putImageDataCalls.length; i += 1) {
      assert.equal(ctx.putImageDataCalls[i].imageData, ctx.putImageDataCalls[0].imageData);
    }
    const fallback = renderer._fallbackPresenter;
    assert.ok(fallback);
    assert.equal(renderer.installPresentation(makePresentLayout()), true);
    assert.equal(renderer._fallbackPresenter, null, 'installPresentation disposes the fallback presenter');
    renderer.dispose();
    assert.equal(renderer.present(), false);
  });
});

describe('prim565 on renderer.ctx matches rop3ArrayFb565 (0-diff)', () => {
  it('dmFillRectRGB and dmFillRectAlphaRGB land byte-identical words', () => {
    const { renderer, arrayFb } = seedPair();
    dmFillRectRGB(renderer.ctx, 10, 10, 60, 40, 0x336699);
    dmFillRectRGB(arrayFb, 10, 10, 60, 40, 0x336699);
    dmFillRectAlphaRGB(renderer.ctx, 30, 25, 70, 45, 50, 0xff8800);
    dmFillRectAlphaRGB(arrayFb, 30, 25, 70, 45, 50, 0xff8800);
    assertParity(renderer, arrayFb, 'fill + alpha-fill');
  });

  it('mode 5 divides by 31 (not 32): table values and painted r5 pin it', () => {
    assert.equal(rop3BlendTableValue(5, 20, 10), 28);
    assert.equal(rop3BlendTableValue(5, 15, 10), 19);
    assert.equal(rop3BlendTableValue(5, 5, 20), 23);
    const { renderer, arrayFb } = seedPair();
    const dst = (10 << 11) | (20 << 5) | 10;
    renderer.fb.words[0] = dst;
    arrayFb.data[0] = dst;
    dmFillRectBlendingRGB3(renderer.ctx, 0, 0, 1, 1, 5, 0xa0a0a0);
    dmFillRectBlendingRGB3(arrayFb, 0, 0, 1, 1, 5, 0xa0a0a0);
    assert.equal(arrayFb.data[0] >> 11, 28, 'divisor-31 dodge: 28 (divisor 32 gives 25)');
    assert.equal(arrayFb.data[0] & 0x1f, 28);
    dmFillRectBlendingRGB3(renderer.ctx, 40, 40, 50, 40, 5, 0x2244cc);
    dmFillRectBlendingRGB3(arrayFb, 40, 40, 50, 40, 5, 0x2244cc);
    assertParity(renderer, arrayFb, 'mode-5 blending fill');
  });

  it('alpha 0 blending is a no-op; alpha 128 lerps; alpha 255 equals opaque', () => {
    const { renderer, arrayFb } = seedPair();
    const seed = Uint16Array.from(renderer.fb.words);
    dmFillRectBlendingAlphaRGB3(renderer.ctx, 10, 10, 60, 50, 5, 0, 0xffffff);
    dmFillRectBlendingAlphaRGB3(arrayFb, 10, 10, 60, 50, 5, 0, 0xffffff);
    assertWordsEqual(renderer.fb.words, seed, 'alpha-0 ctx leaves every word');
    assertWordsEqual(arrayFb.data, seed, 'alpha-0 array leaves every word');
    dmFillRectBlendingAlphaRGB3(renderer.ctx, 10, 10, 60, 50, 5, 128, 0xff8800);
    dmFillRectBlendingAlphaRGB3(arrayFb, 10, 10, 60, 50, 5, 128, 0xff8800);
    assertParity(renderer, arrayFb, 'alpha-128 blending fill');
    const opaque = rop3ArrayFb565(240, 400);
    opaque.data.set(seed);
    const fullAlpha = rop3ArrayFb565(240, 400);
    fullAlpha.data.set(seed);
    dmFillRectBlendingRGB3(opaque, 10, 10, 60, 50, 5, 0xff8800);
    dmFillRectBlendingAlphaRGB3(fullAlpha, 10, 10, 60, 50, 5, 255, 0xff8800);
    assertWordsEqual(fullAlpha.data, opaque.data, 'alpha-255 equals the opaque blend');
  });

  it('dmBoxBlurLCD blurs identically on both targets', () => {
    const { renderer, arrayFb } = seedPair();
    const seed = Uint16Array.from(arrayFb.data);
    assert.equal(dmBoxBlurLCD(renderer.ctx, 3), 'exact');
    assert.equal(dmBoxBlurLCD(arrayFb, 3), 'exact');
    assertParity(renderer, arrayFb, 'box blur');
    let changed = false;
    for (let i = 0; i < seed.length; i += 1) {
      if (seed[i] !== arrayFb.data[i]) changed = true;
    }
    assert.ok(changed, 'blur actually changed pixels');
  });

  it('dmGrayLcd grays identically on both targets', () => {
    const { renderer, arrayFb } = seedPair();
    assert.equal(dmGrayLcd(renderer.ctx), 'exact');
    assert.equal(dmGrayLcd(arrayFb), 'exact');
    assertParity(renderer, arrayFb, 'gray lcd');
  });

  it('rop3ConstantFillBorderRect draws identically on both targets', () => {
    const { renderer, arrayFb } = seedPair();
    rop3ConstantFillBorderRect(renderer.ctx, 10, 10, 100, 80, 3, 0xff0000, 0x00ff00, 200);
    rop3ConstantFillBorderRect(arrayFb, 10, 10, 100, 80, 3, 0xff0000, 0x00ff00, 200);
    assertParity(renderer, arrayFb, 'constant fill border');
    assert.notEqual(wordAt(renderer.fb, 50, 10), 0, 'top border painted');
    assert.notEqual(wordAt(renderer.fb, 50, 50), 0, 'body fill painted');
  });

  it('rop3MenuFrameRoundLineRect draws identically on both targets', () => {
    const { renderer, arrayFb } = seedPair();
    rop3MenuFrameRoundLineRect(renderer.ctx, 20, 20, 120, 90, 0xff8800, 0x224466, 180);
    rop3MenuFrameRoundLineRect(arrayFb, 20, 20, 120, 90, 0xff8800, 0x224466, 180);
    assertParity(renderer, arrayFb, 'menu frame round line');
  });

  it('rop3DrawBlendText565 with a mock bitmap font matches on both targets', () => {
    const font = {
      glyphForChar(ch) {
        if (ch === 'A') {
          return { kind: 'ascii', rowBytes: Uint8Array.from([0x7e, 0x81, 0x81, 0xff, 0x81, 0x81, 0x81, 0x81, 0x81, 0x81, 0x81]) };
        }
        return { kind: 'korean', bytes: Uint8Array.from([0xff, 0xff, 0x80, 0x01, 0x80, 0x01, 0xff, 0xff, 0x80, 0x01, 0x80, 0x01, 0x80, 0x01, 0x80, 0x01, 0x80, 0x01, 0x80, 0x01, 0x80, 0x01]) };
      },
    };
    const page = {
      lines: [{
        lineIndex: 0,
        items: [
          { char: 'A', drawX: 0, color: '#ff0000' },
          { char: '가', drawX: 12, color: '#00ff00' },
        ],
      }],
    };
    for (const alpha of [255, 128]) {
      const { renderer, arrayFb } = seedPair();
      rop3DrawBlendText565(renderer.ctx, font, page, 20, 20, '#ffffff', alpha);
      rop3DrawBlendText565(arrayFb, font, page, 20, 20, '#ffffff', alpha);
      assertParity(renderer, arrayFb, `blend text alpha ${alpha}`);
    }
    const fresh = seedPair();
    const before = Uint16Array.from(fresh.arrayFb.data);
    rop3DrawBlendText565(fresh.renderer.ctx, font, page, 20, 20, '#ffffff', 255);
    let painted = false;
    for (let i = 0; i < before.length; i += 1) {
      if (before[i] !== fresh.renderer.fb.words[i]) painted = true;
    }
    assert.ok(painted, 'blend text actually painted pixels');
  });
});

test('zero DOM globals in the test process', () => {
  assert.equal(typeof document, 'undefined');
  assert.equal(typeof window, 'undefined');
});
