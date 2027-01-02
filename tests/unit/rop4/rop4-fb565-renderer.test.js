// Pure-Node contracts for the Pack-4 RGB565 render lane: Rop4Fb565
// (zero-copy views, snapshots, clone), the context shim, the single-buffer
// presenter, the draw-list IR/executor, and Rop4Renderer (fallback
// presenter reuse, microtask batch coalescing, named snapshots).
// No DOM: fake canvases record putImageData/createImageData calls.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  ROP4_FB_HEIGHT,
  ROP4_FB_WIDTH,
  ROP4_TRANSPARENT_KEY,
  Rop4Fb565,
  createRop4Fb565ContextShim,
  createRop4FbPresenter,
} from '../../../src/packs/rop4/presentation/render/rop4-fb565.js';
import { Fb565 as PlatformFb565 } from '../../../src/platform/render565/fb565.js';
import {
  ROP4_DRAW_LIST_FORMAT,
  ROP4_DRAW_OP_KINDS,
  createRop4DrawList,
  isRop4DrawList,
  summarizeRop4DrawList,
  executeRop4DrawList,
} from '../../../src/packs/rop4/presentation/render/rop4-draw-list.js';
import { fillRectAlpha4, fillRectBlend4, maskShape4 } from '../../../src/packs/rop4/presentation/render/prim565.js';
import { getRop4RendererForCanvas, Rop4Renderer } from '../../../src/packs/rop4/presentation/render/rop4-renderer.js';
import * as renderBarrel from '../../../src/packs/rop4/presentation/render/index.js';

/** Index-loop equality for typed arrays (never deepEqual on TypedArrays). */
function assertSeqEqual(actual, expected, label = 'sequence') {
  assert.equal(actual.length, expected.length, `${label}: length ${actual.length} !== ${expected.length}`);
  for (let i = 0; i < expected.length; i += 1) {
    if (actual[i] !== expected[i]) {
      assert.fail(`${label}: first mismatch at index ${i}: got ${actual[i]}, want ${expected[i]}`);
    }
  }
}

function pxAt(fb, x, y) {
  return fb.words[y * fb.w + x];
}

/** Deterministic word pattern for snapshot/clone comparisons. */
function patternWords(n) {
  const out = new Uint16Array(n);
  for (let i = 0; i < n; i += 1) out[i] = (i * 257 + 13) & 0xffff;
  return out;
}

function makeFakeCanvas() {
  const calls = { putImageData: [], createImageData: 0, getContext: 0 };
  const displayCtx = {
    imageSmoothingEnabled: true,
    createImageData(w, h) {
      calls.createImageData += 1;
      return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
    },
    putImageData(img, x, y) {
      calls.putImageData.push({ img, x, y });
    },
  };
  const canvas = {
    width: 400,
    height: 240,
    getContext(kind) {
      calls.getContext += 1;
      return kind === '2d' ? displayCtx : null;
    },
  };
  return { canvas, displayCtx, calls };
}

async function flushMicrotasks() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

/** Force the presenter's ctx.createImageData fallback allocation path. */
function withNoGlobalImageData(fn) {
  const desc = Object.getOwnPropertyDescriptor(globalThis, 'ImageData');
  if (!desc) return fn();
  try {
    delete globalThis.ImageData;
  } catch {
    return fn();
  }
  try {
    return fn();
  } finally {
    Object.defineProperty(globalThis, 'ImageData', desc);
  }
}

test('render barrel re-exports the same symbols', () => {
  assert.equal(renderBarrel.ROP4_FB_WIDTH, ROP4_FB_WIDTH);
  assert.equal(renderBarrel.ROP4_FB_HEIGHT, ROP4_FB_HEIGHT);
  assert.equal(renderBarrel.ROP4_TRANSPARENT_KEY, ROP4_TRANSPARENT_KEY);
  assert.equal(renderBarrel.Rop4Fb565, Rop4Fb565);
  assert.equal(renderBarrel.createRop4Fb565ContextShim, createRop4Fb565ContextShim);
  assert.equal(renderBarrel.createRop4FbPresenter, createRop4FbPresenter);
  assert.equal(renderBarrel.createRop4DrawList, createRop4DrawList);
  assert.equal(renderBarrel.executeRop4DrawList, executeRop4DrawList);
  assert.equal(renderBarrel.Rop4Renderer, Rop4Renderer);
  assert.equal(renderBarrel.getRop4RendererForCanvas, getRop4RendererForCanvas);
});

describe('Rop4Fb565', () => {
  test('400x240 defaults, constants, and replicate working expansion', () => {
    assert.equal(ROP4_FB_WIDTH, 400);
    assert.equal(ROP4_FB_HEIGHT, 240);
    assert.equal(ROP4_TRANSPARENT_KEY, 0xf81f);
    const fb = new Rop4Fb565();
    assert.ok(fb instanceof PlatformFb565);
    assert.equal(fb.kind, 'rop4-fb565');
    assert.equal(fb.workingExpansion, 'replicate');
    assert.equal(fb.width, 400);
    assert.equal(fb.height, 240);
    assert.equal(fb.w, 400);
    assert.equal(fb.h, 240);
    assert.equal(fb.words.length, 400 * 240);
    assert.deepEqual(fb.clip, { x: 0, y: 0, w: 400, h: 240 });
    assertSeqEqual(fb.words, new Uint16Array(400 * 240), 'fresh framebuffer is zeroed');
    // Bit replication: r5=4 expands to (4<<3)|(4>>2) = 33, not truncate 32.
    const small = new Rop4Fb565(2, 1);
    small.words[0] = 0x2000;
    const rgba = new Uint8ClampedArray(8);
    small.toWorkingRgba(rgba);
    assertSeqEqual([rgba[0], rgba[1], rgba[2], rgba[3]], [33, 0, 0, 255], 'working RGBA replicates');
  });

  test('zero-copy aliasing across words/px/data/surface4/ui views', () => {
    const fb = new Rop4Fb565(8, 4);
    assert.equal(fb.px, fb.words);
    assert.equal(fb.data, fb.words);
    const surface = fb.asSurface4();
    assert.equal(surface.px, fb.words);
    assert.equal(surface.w, 8);
    assert.equal(surface.h, 4);
    assert.equal(fb.asSurface4(), surface, 'surface view is cached');
    const ui = fb.asUiFb565();
    assert.equal(ui.data, fb.words);
    assert.equal(ui.width, 8);
    assert.equal(ui.height, 4);
    assert.equal(fb.asUiFb565(), ui, 'ui view is cached');
    fb.words[5] = 0x1234;
    assert.equal(surface.px[5], 0x1234);
    assert.equal(ui.data[5], 0x1234);
    assert.equal(fb.px[5], 0x1234);
    surface.px[6] = 0xbeef;
    assert.equal(fb.words[6], 0xbeef);
    ui.data[7] = 0x0bad;
    assert.equal(fb.words[7], 0x0bad);
    fb.px[8] = 0xcafe;
    assert.equal(ui.data[8], 0xcafe);
  });

  test('snapshotWords/restoreWords round-trip fires the dirty hook once', () => {
    let dirty = 0;
    const fb = new Rop4Fb565(8, 4, { onMutate: () => { dirty += 1; } });
    const pattern = patternWords(fb.words.length);
    fb.words.set(pattern);
    const snap = fb.snapshotWords();
    assert.ok(snap instanceof Uint16Array);
    assert.notEqual(snap, fb.words);
    assert.equal(snap.length, fb.words.length);
    assert.equal(dirty, 0, 'taking a snapshot does not dirty');
    fb.words.fill(0xffff);
    assertSeqEqual(snap, pattern, 'snapshot is isolated from later mutations');
    assert.equal(fb.restoreWords(snap), true);
    assertSeqEqual(fb.words, pattern, 'restore brings the pattern back');
    assert.equal(dirty, 1, 'restore fires onMutate exactly once');
    fb.words.set(snap);
    assertSeqEqual(snap, pattern, 'writing the snapshot into the fb does not alias');
    const snap2 = fb.snapshotWords();
    assert.notEqual(snap2, snap);
    assertSeqEqual(snap2, pattern, 'second snapshot matches');
  });

  test('restoreWords rejects invalid snapshots with RangeError', () => {
    let dirty = 0;
    const fb = new Rop4Fb565(8, 4, { onMutate: () => { dirty += 1; } });
    fb.words.set(patternWords(fb.words.length));
    const before = fb.snapshotWords();
    const invalid = [
      null,
      undefined,
      42,
      'snapshot',
      [0, 0, 0],
      new Uint8Array(fb.words.length),
      new Uint16Array(fb.words.length - 1),
      new Uint16Array(fb.words.length + 1),
    ];
    for (const bad of invalid) {
      assert.throws(() => fb.restoreWords(bad), RangeError, `rejects ${String(bad)}`);
    }
    assertSeqEqual(fb.words, before, 'failed restores leave words untouched');
    assert.equal(dirty, 0, 'failed restores never dirty');
  });

  test('clone copies words, clip, and clip stack independently', () => {
    const fb = new Rop4Fb565(8, 4);
    fb.words.set(patternWords(fb.words.length));
    fb.setClip(2, 1, 4, 2);
    fb.saveClip();
    fb.setClip(0, 0, 3, 3);
    const copy = fb.clone();
    assert.ok(copy instanceof Rop4Fb565);
    assert.equal(copy.kind, 'rop4-fb565');
    assert.equal(copy.workingExpansion, 'replicate');
    assert.equal(copy.onMutate, null);
    assert.notEqual(copy.words, fb.words);
    assertSeqEqual(copy.words, fb.words, 'clone words match');
    assert.deepEqual(copy.clip, { x: 2, y: 1, w: 1, h: 2 });
    assert.equal(copy._clipStack.length, 1);
    assert.deepEqual(copy._clipStack[0], { x: 2, y: 1, w: 4, h: 2 });
    assert.notEqual(copy._clipStack, fb._clipStack);
    assert.notEqual(copy._clipStack[0], fb._clipStack[0]);
    copy.words[0] = 0x9999;
    assert.notEqual(fb.words[0], 0x9999, 'clone word writes stay in the clone');
    copy.clip.x = 99;
    assert.equal(fb.clip.x, 2, 'clone clip writes stay in the clone');
    copy.saveClip();
    assert.equal(fb._clipStack.length, 1, 'clone stack growth stays in the clone');
    copy.restoreClip();
    copy.restoreClip();
    assert.deepEqual(copy.clip, { x: 2, y: 1, w: 4, h: 2 });
    assert.equal(fb._clipStack.length, 1, 'clone pops do not touch the original stack');
    assert.equal(copy.asSurface4().px, copy.words, 'clone builds fresh lazy views');
    assert.equal(copy.asUiFb565().data, copy.words);
  });

  test('context shim draws into the fb and reads back with replication', () => {
    const fb = new Rop4Fb565(8, 4);
    const ctx = createRop4Fb565ContextShim(fb);
    assert.equal(ctx.fb, fb);
    assert.equal(ctx.canvas.width, 8);
    assert.equal(ctx.canvas.height, 4);
    assert.equal(ctx.canvas.getContext('2d'), ctx);
    ctx.fillStyle = '#ff0000';
    ctx.fillRect(1, 1, 2, 1);
    assert.equal(pxAt(fb, 1, 1), 0xf800);
    assert.equal(pxAt(fb, 2, 1), 0xf800);
    assert.equal(pxAt(fb, 0, 1), 0);
    assert.equal(pxAt(fb, 3, 1), 0);
    fb.words[0] = 0x2000;
    const read = ctx.getImageData(0, 0, 1, 1);
    assertSeqEqual(
      [read.data[0], read.data[1], read.data[2], read.data[3]],
      [33, 0, 0, 255],
      'shim getImageData replicates',
    );
    const img = ctx.createImageData(2, 1);
    img.data.set([255, 0, 0, 255, 0, 255, 0, 255]);
    ctx.putImageData(img, 0, 0);
    assert.equal(fb.words[0], 0xf800);
    assert.equal(fb.words[1], 0x07e0);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 2, 2);
    ctx.clip();
    assert.deepEqual(fb.clip, { x: 0, y: 0, w: 2, h: 2 });
    ctx.restore();
    assert.deepEqual(fb.clip, { x: 0, y: 0, w: 8, h: 4 });
  });
});

describe('createRop4FbPresenter', () => {
  test('returns null without a usable canvas', () => {
    assert.equal(createRop4FbPresenter(null), null);
    assert.equal(createRop4FbPresenter(undefined), null);
    assert.equal(createRop4FbPresenter({}), null);
    assert.equal(createRop4FbPresenter({ getContext: () => null }), null);
  });

  test('reuses a single ImageData buffer across presentFb calls', () => {
    withNoGlobalImageData(() => {
      const { canvas, calls } = makeFakeCanvas();
      const presenter = createRop4FbPresenter(canvas);
      assert.ok(presenter);
      const fb = new Rop4Fb565(8, 4);
      assert.equal(presenter.presentFb(fb), true);
      assert.equal(presenter.presentFb(fb), true);
      assert.equal(calls.putImageData.length, 2);
      assert.equal(calls.putImageData[0].img, calls.putImageData[1].img, 'same ImageData object');
      assert.equal(calls.createImageData, 1, 'allocated once, not per frame');
      assert.equal(calls.putImageData[0].x, 0);
      assert.equal(calls.putImageData[0].y, 0);
      const smaller = new Rop4Fb565(4, 2);
      assert.equal(presenter.presentFb(smaller), true);
      assert.notEqual(calls.putImageData[2].img, calls.putImageData[0].img, 'new size reallocates');
      assert.equal(calls.createImageData, 2);
      presenter.dispose();
    });
  });

  test('uploads working RGBA with bit replication', () => {
    const { canvas, calls } = makeFakeCanvas();
    const presenter = createRop4FbPresenter(canvas);
    const fb = new Rop4Fb565(8, 4);
    fb.words[0] = 0x2000;
    fb.words[1] = 0x07e0;
    assert.equal(presenter.presentFb(fb), true);
    const data = calls.putImageData[0].img.data;
    assertSeqEqual([data[0], data[1], data[2], data[3]], [33, 0, 0, 255], 'pixel 0 replicates r5=4');
    assertSeqEqual([data[4], data[5], data[6], data[7]], [0, 255, 0, 255], 'pixel 1 replicates g6=63');
    presenter.dispose();
  });

  test('present() recalls the last presented framebuffer', () => {
    const { canvas, calls } = makeFakeCanvas();
    const presenter = createRop4FbPresenter(canvas);
    const fbA = new Rop4Fb565(8, 4);
    const fbB = new Rop4Fb565(8, 4);
    assert.equal(presenter.present(), false, 'nothing to recall yet');
    assert.equal(presenter.presentFb(null), false);
    assert.equal(presenter.presentFb({ width: 8, height: 4 }), false);
    assert.equal(presenter.present(), false, 'failed presents do not set the recall slot');
    fbA.words[0] = 0xffff;
    assert.equal(presenter.presentFb(fbA), true);
    fbA.words[0] = 0x0000;
    assert.equal(presenter.present(), true);
    assert.equal(calls.putImageData.length, 2);
    assert.equal(calls.putImageData[1].img.data[0], 0, 'recall re-uploads current fbA contents');
    fbB.words[0] = 0xf800;
    assert.equal(presenter.present(fbB), true);
    fbA.words[0] = 0xffff;
    assert.equal(presenter.present(), true);
    const last = calls.putImageData[calls.putImageData.length - 1].img.data;
    assert.equal(last[0], 255, 'fbB red saturates R');
    assert.equal(last[1], 0, 'recall now tracks fbB (green 0), not white fbA (green 255)');
    assert.equal(presenter.presentFb(null), false);
    assert.equal(presenter.present(), true, 'failed presentFb keeps the recall slot');
    presenter.dispose();
  });

  test('layout.present() fires unless the display ctx is hooked', () => {
    const { canvas, displayCtx, calls } = makeFakeCanvas();
    let layoutPresent = 0;
    let sampled = 0;
    const layout = {
      present() { layoutPresent += 1; },
      sampleDpr() { sampled += 1; },
      presenter: { dispose() { this.disposed = (this.disposed ?? 0) + 1; } },
    };
    const presenter = createRop4FbPresenter(canvas, layout);
    assert.equal(presenter.canvas, canvas);
    assert.equal(presenter.displayCtx, displayCtx);
    assert.equal(presenter.layout, layout);
    assert.ok(presenter.nearest && typeof presenter.nearest.present === 'function');
    const fb = new Rop4Fb565(8, 4);
    assert.equal(presenter.presentFb(fb), true);
    assert.equal(layoutPresent, 1);
    assert.ok(sampled >= 1, 'layout sampleDpr runs per present');
    displayCtx.__rop4PresentHooked = true;
    const puts = calls.putImageData.length;
    assert.equal(presenter.presentFb(fb), true);
    assert.equal(layoutPresent, 1, 'hooked ctx skips layout.present()');
    assert.equal(calls.putImageData.length, puts + 1, 'blit still happens');
    delete displayCtx.__rop4PresentHooked;
    assert.equal(presenter.presentFb(fb), true);
    assert.equal(layoutPresent, 2);
    assert.equal(presenter.invalidate(), false);
    presenter.dispose();
    assert.equal(layout.presenter.disposed, 1, 'dispose reaches layout.presenter');
    assert.equal(presenter.layout, null);
  });

  test('a layout without present() gets no nearest presenter but still blits', () => {
    const { canvas, calls } = makeFakeCanvas();
    const presenter = createRop4FbPresenter(canvas, { sampleDpr() {} });
    assert.equal(presenter.nearest, null);
    assert.equal(presenter.presentFb(new Rop4Fb565(8, 4)), true);
    assert.equal(calls.putImageData.length, 1);
    presenter.dispose();
  });

  test('dispose() is clean and idempotent', () => {
    const { canvas, calls } = makeFakeCanvas();
    const presenter = createRop4FbPresenter(canvas);
    const fb = new Rop4Fb565(8, 4);
    assert.equal(presenter.presentFb(fb), true);
    presenter.dispose();
    assert.equal(presenter.presentFb(fb), false);
    assert.equal(presenter.present(), false);
    assert.equal(presenter.invalidate(), false);
    const puts = calls.putImageData.length;
    presenter.dispose();
    assert.equal(presenter.presentFb(fb), false);
    assert.equal(calls.putImageData.length, puts, 'no blit after dispose');
  });
});

describe('rop4 draw list builder', () => {
  test('defaults, chaining, and recorded op shapes', () => {
    assert.equal(ROP4_DRAW_LIST_FORMAT, 'rop4-draw-list-v1');
    assert.equal(ROP4_DRAW_OP_KINDS.size, 17);
    for (const kind of ['fillRect', 'fillRectAlpha', 'fillRectBlend', 'maskShape', 'debugGeometry', 'custom']) {
      assert.ok(ROP4_DRAW_OP_KINDS.has(kind), `kind ${kind} registered`);
    }
    const builder = createRop4DrawList();
    assert.equal(builder.format, ROP4_DRAW_LIST_FORMAT);
    assert.equal(builder.width, 400);
    assert.equal(builder.height, 240);
    assert.equal(builder.meta, null);
    assert.deepEqual(builder.ops, []);
    const meta = { scene: 3 };
    const customFn = () => {};
    const chained = builder
      .fillRect(1, 2, 3, 4, 0xffff0000)
      .fillRectAlpha(0, 0, 2, 2, 0x80ff0000)
      .fillRectBlend(5, 6, 7, 8, 2, 0xc04080ff)
      .maskShape(10, 11, 0, 6)
      .debugGeometry({ doors: [] })
      .custom(customFn);
    assert.equal(chained, builder, 'convenience methods return the builder');
    assert.equal(builder.ops.length, 6);
    assert.deepEqual(builder.ops[0], { kind: 'fillRect', x: 1, y: 2, w: 3, h: 4, argb: 0xffff0000 });
    assert.deepEqual(builder.ops[1], { kind: 'fillRectAlpha', x: 0, y: 0, w: 2, h: 2, argb: 0x80ff0000 });
    assert.deepEqual(builder.ops[2], { kind: 'fillRectBlend', x: 5, y: 6, w: 7, h: 8, mode: 2, argb: 0xc04080ff });
    assert.deepEqual(builder.ops[3], { kind: 'maskShape', cx: 10, cy: 11, mode: 0, radius: 6 });
    assert.deepEqual(builder.ops[4], { kind: 'debugGeometry', geometry: { doors: [] }, offsetX: 0, offsetY: 0 });
    assert.equal(builder.ops[5].kind, 'custom');
    assert.equal(builder.ops[5].fn, customFn);
    assert.equal(builder.ops[5].label, 'custom');
    const sized = createRop4DrawList({ width: 16, height: 12, meta });
    assert.equal(sized.width, 16);
    assert.equal(sized.height, 12);
    assert.equal(sized.meta, meta);
  });

  test('push validates kinds and clear() resets', () => {
    const builder = createRop4DrawList();
    assert.equal(builder.push({ kind: 'fillRect', x: 0, y: 0, w: 1, h: 1, argb: 0xffffffff }), builder);
    assert.equal(builder.ops.length, 1);
    assert.throws(() => builder.push({ kind: 'nope' }), TypeError);
    assert.throws(() => builder.push({ kind: 'nope' }), /unknown op kind nope/);
    assert.throws(() => builder.push(null), TypeError);
    assert.throws(() => builder.push({}), TypeError);
    assert.equal(builder.ops.length, 1, 'rejected pushes record nothing');
    assert.equal(builder.clear(), builder);
    assert.deepEqual(builder.ops, []);
    builder.fillRect(0, 0, 1, 1, 0xff000000);
    assert.equal(builder.ops.length, 1, 'builder stays usable after clear');
  });

  test('freeze() snapshots frozen ops isolated from the builder', () => {
    const meta = { room: 7 };
    const builder = createRop4DrawList({ width: 16, height: 12, meta });
    builder.fillRect(1, 1, 2, 2, 0xffff0000).custom(() => {}, 'mark');
    const frozen = builder.freeze();
    assert.equal(frozen.format, ROP4_DRAW_LIST_FORMAT);
    assert.equal(frozen.width, 16);
    assert.equal(frozen.height, 12);
    assert.equal(frozen.meta, meta);
    assert.equal(frozen.ops.length, 2);
    assert.ok(Object.isFrozen(frozen));
    assert.ok(Object.isFrozen(frozen.ops));
    assert.ok(Object.isFrozen(frozen.ops[0]));
    assert.notEqual(frozen.ops, builder.ops);
    assert.notEqual(frozen.ops[0], builder.ops[0]);
    assert.throws(() => { frozen.ops[0].x = 99; }, TypeError);
    builder.fillRect(0, 0, 1, 1, 0xffffffff);
    builder.ops[0].x = 9;
    assert.equal(frozen.ops.length, 2, 'later builder pushes do not leak into the freeze');
    assert.equal(frozen.ops[0].x, 1, 'later builder edits do not leak into the freeze');
    assert.ok(isRop4DrawList(frozen));
  });

  test('isRop4DrawList accepts builders and frozen lists, rejects lookalikes', () => {
    assert.equal(isRop4DrawList(createRop4DrawList()), true);
    assert.equal(isRop4DrawList(createRop4DrawList().fillRect(0, 0, 1, 1, 0xffffffff).freeze()), true);
    assert.equal(isRop4DrawList({ format: ROP4_DRAW_LIST_FORMAT, width: 8, height: 8, ops: [] }), true);
    const rejects = [
      null,
      undefined,
      42,
      'rop4-draw-list-v1',
      {},
      { format: 'other', width: 8, height: 8, ops: [] },
      { format: ROP4_DRAW_LIST_FORMAT, width: 0, height: 8, ops: [] },
      { format: ROP4_DRAW_LIST_FORMAT, width: -1, height: 8, ops: [] },
      { format: ROP4_DRAW_LIST_FORMAT, width: 1.5, height: 8, ops: [] },
      { format: ROP4_DRAW_LIST_FORMAT, width: '8', height: 8, ops: [] },
      { format: ROP4_DRAW_LIST_FORMAT, width: 8, height: 0, ops: [] },
      { format: ROP4_DRAW_LIST_FORMAT, width: 8, height: 8 },
      { format: ROP4_DRAW_LIST_FORMAT, width: 8, height: 8, ops: {} },
    ];
    for (const value of rejects) {
      assert.equal(isRop4DrawList(value), false, `rejected: ${JSON.stringify(value)}`);
    }
  });

  test('summarizeRop4DrawList counts by kind and rejects non-lists', () => {
    const summary = summarizeRop4DrawList(
      createRop4DrawList()
        .fillRect(0, 0, 1, 1, 0xffffffff)
        .fillRect(1, 1, 1, 1, 0xffffffff)
        .maskShape(4, 4, 0, 2)
        .custom(() => {})
        .freeze(),
    );
    assert.equal(summary.format, ROP4_DRAW_LIST_FORMAT);
    assert.equal(summary.width, 400);
    assert.equal(summary.height, 240);
    assert.equal(summary.total, 4);
    assert.deepEqual(summary.byKind, { fillRect: 2, maskShape: 1, custom: 1 });
    const empty = summarizeRop4DrawList(createRop4DrawList().freeze());
    assert.equal(empty.total, 0);
    assert.deepEqual(empty.byKind, {});
    assert.throws(() => summarizeRop4DrawList(null), TypeError);
    assert.throws(() => summarizeRop4DrawList({}), TypeError);
    assert.throws(() => summarizeRop4DrawList({ format: 'x', width: 8, height: 8, ops: [] }), TypeError);
  });
});

/** Run a list on one fb and a direct prim on a twin; return first mismatch index or -1. */
function twinMismatch(list, direct) {
  const viaList = new Rop4Fb565(16, 12);
  const viaPrim = new Rop4Fb565(16, 12);
  viaList.words.fill(0x1234);
  viaPrim.words.fill(0x1234);
  executeRop4DrawList(viaList, list);
  direct(viaPrim.asSurface4());
  for (let i = 0; i < viaList.words.length; i += 1) {
    if (viaList.words[i] !== viaPrim.words[i]) return i;
  }
  return -1;
}

describe('executeRop4DrawList', () => {
  test('fillRect writes exact 565 words and clips to the surface', () => {
    const fb = new Rop4Fb565(16, 12);
    const receipt = executeRop4DrawList(
      fb,
      createRop4DrawList().fillRect(2, 3, 3, 2, 0xffff0000).fillRect(6, 3, 2, 2, 0xff00ff00).freeze(),
    );
    assert.equal(receipt.opsExecuted, 2);
    assert.deepEqual(receipt.byKind, { fillRect: 2 });
    for (let y = 3; y < 5; y += 1) {
      for (let x = 2; x < 5; x += 1) assert.equal(pxAt(fb, x, y), 0xf800, `red at ${x},${y}`);
    }
    assert.equal(pxAt(fb, 6, 3), 0x07e0);
    assert.equal(pxAt(fb, 1, 3), 0);
    assert.equal(pxAt(fb, 5, 3), 0);
    assert.equal(pxAt(fb, 2, 2), 0);
    assert.equal(pxAt(fb, 2, 5), 0);
    const clipped = new Rop4Fb565(8, 8);
    executeRop4DrawList(clipped, createRop4DrawList().fillRect(-2, -1, 4, 3, 0xff0000ff).freeze());
    assert.equal(pxAt(clipped, 0, 0), 0x001f);
    assert.equal(pxAt(clipped, 1, 1), 0x001f);
    assert.equal(pxAt(clipped, 2, 0), 0);
    assert.equal(pxAt(clipped, 0, 2), 0);
  });

  test('fillRectAlpha: alpha 0 is a no-op, opaque matches solid, partial matches the prim', () => {
    const fb = new Rop4Fb565(16, 12);
    executeRop4DrawList(fb, createRop4DrawList().fillRectAlpha(1, 1, 3, 3, 0x00ff0000).freeze());
    assertSeqEqual(fb.words, new Uint16Array(16 * 12), 'transparent alpha rect writes nothing');
    executeRop4DrawList(fb, createRop4DrawList().fillRectAlpha(1, 1, 3, 3, 0xffff0000).freeze());
    assert.equal(pxAt(fb, 2, 2), 0xf800, 'opaque alpha rect equals the solid fill');
    const mismatch = twinMismatch(
      createRop4DrawList().fillRectAlpha(2, 3, 5, 4, 0x80ff8040).freeze(),
      (s) => fillRectAlpha4(s, 2, 3, 5, 4, 0x80ff8040),
    );
    assert.equal(mismatch, -1, 'partial alpha matches fillRectAlpha4 pixel-for-pixel');
  });

  test('fillRectBlend matches the prim and respects alpha 0', () => {
    const fb = new Rop4Fb565(16, 12);
    executeRop4DrawList(fb, createRop4DrawList().fillRectBlend(1, 1, 3, 3, 2, 0x004080ff).freeze());
    assertSeqEqual(fb.words, new Uint16Array(16 * 12), 'transparent blend rect writes nothing');
    const mismatch = twinMismatch(
      createRop4DrawList().fillRectBlend(1, 1, 6, 5, 2, 0xc04080ff).freeze(),
      (s) => fillRectBlend4(s, 1, 1, 6, 5, 2, 0xc04080ff),
    );
    assert.equal(mismatch, -1, 'blend matches fillRectBlend4 pixel-for-pixel');
  });

  test('maskShape matches the prim in mode 0 and rejects mode 1', () => {
    const mismatch = twinMismatch(
      createRop4DrawList().maskShape(8, 6, 0, 4).freeze(),
      (s) => maskShape4(s, 8, 6, 0, 4),
    );
    assert.equal(mismatch, -1, 'mask matches maskShape4 pixel-for-pixel');
    const fb = new Rop4Fb565(16, 12);
    fb.words.fill(0xffff);
    executeRop4DrawList(fb, createRop4DrawList().maskShape(8, 6, 0, 4).freeze());
    assert.equal(pxAt(fb, 8, 6), 0xffff, 'mask centre stays lit');
    assert.equal(pxAt(fb, 0, 0), 0x0000, 'mask corners go black');
    assert.equal(pxAt(fb, 15, 11), 0x0000);
    assert.throws(
      () => executeRop4DrawList(new Rop4Fb565(16, 12), createRop4DrawList().maskShape(8, 6, 1, 4).freeze()),
      RangeError,
    );
  });

  test('debugGeometry draws door/zone borders with offsets', () => {
    const fb = new Rop4Fb565(12, 10);
    const geometry = {
      doors: [{ x: 1, y: 1, w: 4, h: 3 }],
      zones: [{ x: 6, y: 5, w: 4, h: 3 }],
    };
    const receipt = executeRop4DrawList(fb, createRop4DrawList().debugGeometry(geometry, 1, 1).freeze());
    assert.deepEqual(receipt.byKind, { debugGeometry: 1 });
    assert.equal(pxAt(fb, 2, 2), 0xffff, 'door top-left border (offset applied)');
    assert.equal(pxAt(fb, 5, 2), 0xffff, 'door top-right border');
    assert.equal(pxAt(fb, 2, 4), 0xffff, 'door bottom-left border');
    assert.equal(pxAt(fb, 3, 3), 0, 'door interior untouched');
    assert.equal(pxAt(fb, 7, 6), 0x8c51, 'zone border is grey 0x888888 packed');
    assert.equal(pxAt(fb, 8, 7), 0, 'zone interior untouched');
    const empty = new Rop4Fb565(12, 10);
    const emptyReceipt = executeRop4DrawList(empty, createRop4DrawList().debugGeometry({}).freeze());
    assert.equal(emptyReceipt.opsExecuted, 1);
    assertSeqEqual(empty.words, new Uint16Array(12 * 10), 'empty geometry draws nothing');
  });

  test('custom ops receive (fb, op, env) and require a fn', () => {
    const fb = new Rop4Fb565(8, 8);
    const seen = [];
    const env = { marker: 42 };
    const receipt = executeRop4DrawList(
      fb,
      createRop4DrawList().custom((target, op, e) => {
        seen.push({ target, kind: op.kind, label: op.label, marker: e.marker });
        target.px[0] = 0xbeef;
      }, 'stamp').freeze(),
      env,
    );
    assert.equal(receipt.opsExecuted, 1);
    assert.equal(seen.length, 1);
    assert.equal(seen[0].target, fb);
    assert.equal(seen[0].kind, 'custom');
    assert.equal(seen[0].label, 'stamp');
    assert.equal(seen[0].marker, 42);
    assert.equal(fb.words[0], 0xbeef);
    assert.throws(
      () => executeRop4DrawList(new Rop4Fb565(8, 8), createRop4DrawList().custom(null).freeze()),
      TypeError,
    );
    assert.throws(
      () => executeRop4DrawList(new Rop4Fb565(8, 8), createRop4DrawList().custom(null).freeze()),
      /custom op requires a fn/,
    );
  });

  test('a chained mixed list runs in order with a single dirty flush', () => {
    let dirty = 0;
    const fb = new Rop4Fb565(24, 12, { onMutate: () => { dirty += 1; } });
    fb.words.fill(0xffff);
    const receipt = executeRop4DrawList(
      fb,
      createRop4DrawList()
        .maskShape(18, 6, 0, 3)
        .fillRect(0, 0, 4, 4, 0xffff0000)
        .fillRectAlpha(4, 0, 4, 4, 0xffff0000)
        .fillRectBlend(8, 0, 4, 4, 0, 0xff00ff00)
        .custom((target) => { target.px[11 * 24 + 23] = 0x1234; })
        .freeze(),
    );
    assert.equal(receipt.opsExecuted, 5);
    assert.deepEqual(receipt.byKind, {
      maskShape: 1, fillRect: 1, fillRectAlpha: 1, fillRectBlend: 1, custom: 1,
    });
    assert.equal(pxAt(fb, 18, 6), 0xffff, 'mask centre untouched');
    assert.equal(pxAt(fb, 12, 0), 0, 'mask blacks outside the disc');
    assert.equal(pxAt(fb, 1, 1), 0xf800, 'fillRect drawn after the mask wins');
    assert.equal(pxAt(fb, 5, 1), 0xf800, 'opaque alpha rect drawn after the mask wins');
    assert.equal(pxAt(fb, 23, 11), 0x1234, 'custom runs last over the mask-black corner');
    assert.equal(dirty, 1, 'exactly one onMutate for the whole list');
  });

  test('unknown kinds and invalid inputs throw TypeError', () => {
    const fb = new Rop4Fb565(8, 8);
    assert.throws(
      () => executeRop4DrawList(fb, { format: ROP4_DRAW_LIST_FORMAT, width: 8, height: 8, meta: null, ops: [{ kind: 'nope' }] }),
      TypeError,
    );
    assert.throws(
      () => executeRop4DrawList(fb, { format: ROP4_DRAW_LIST_FORMAT, width: 8, height: 8, meta: null, ops: [{ kind: 'nope' }] }),
      /unknown op kind nope/,
    );
    assert.throws(() => executeRop4DrawList(null, createRop4DrawList().freeze()), TypeError);
    assert.throws(() => executeRop4DrawList(fb, null), TypeError);
    assert.throws(() => executeRop4DrawList(fb, null), /drawList required/);
    assert.throws(
      () => executeRop4DrawList(fb, { format: 'other', width: 8, height: 8, ops: [] }),
      /drawList required/,
    );
  });

  test('empty lists execute zero ops without dirtying; decorate replaces or falls through', () => {
    let dirty = 0;
    const fb = new Rop4Fb565(8, 8, { onMutate: () => { dirty += 1; } });
    const empty = executeRop4DrawList(fb, createRop4DrawList().freeze());
    assert.equal(empty.opsExecuted, 0);
    assert.deepEqual(empty.byKind, {});
    assert.equal(dirty, 0, 'no ops, no dirty flush');
    const list = createRop4DrawList().fillRect(0, 0, 2, 2, 0xffff0000).freeze();
    executeRop4DrawList(fb, list, {
      decorate: (target, op) => (op.kind === 'fillRect' ? { ...op, x: 4, y: 4 } : null),
    });
    assert.equal(pxAt(fb, 0, 0), 0, 'decorated op replaces the original rect');
    assert.equal(pxAt(fb, 4, 4), 0xf800);
    const fb2 = new Rop4Fb565(8, 8);
    executeRop4DrawList(fb2, list, { decorate: () => null });
    assert.equal(pxAt(fb2, 0, 0), 0xf800, 'null decorate result keeps the original op');
  });

  test('runs on plain surfaces and ui565 views sharing the same words', () => {
    const plain = { w: 8, h: 8, px: new Uint16Array(64) };
    const receipt = executeRop4DrawList(plain, createRop4DrawList().fillRect(0, 0, 2, 2, 0xffff0000).freeze());
    assert.equal(receipt.opsExecuted, 1);
    assert.equal(plain.px[0], 0xf800);
    const fb = new Rop4Fb565(8, 8);
    executeRop4DrawList(fb.asUiFb565(), createRop4DrawList().fillRect(1, 1, 2, 2, 0xff0000ff).freeze());
    assert.equal(pxAt(fb, 1, 1), 0x001f, 'ui view writes land in the shared words');
    const tiny = new Rop4Fb565(8, 8);
    executeRop4DrawList(tiny, createRop4DrawList().fillRect(6, 6, 10, 10, 0xffffffff).freeze());
    assert.equal(pxAt(tiny, 7, 7), 0xffff, 'oversized rects clip instead of throwing');
    assert.equal(pxAt(tiny, 5, 5), 0);
  });
});

describe('Rop4Renderer', () => {
  test('headless construction, ctx shim, font, and paintGfxOps smoke', () => {
    const doc = { title: 'headless' };
    const renderer = new Rop4Renderer(null, { width: 8, height: 4, doc });
    assert.equal(renderer.canvas, null);
    assert.ok(renderer.fb instanceof Rop4Fb565);
    assert.equal(renderer.fb.width, 8);
    assert.equal(renderer.fb.height, 4);
    assert.equal(renderer.ctx.fb, renderer.fb);
    assert.equal(renderer.createContextShim().fb, renderer.fb);
    const other = new Rop4Fb565(4, 4);
    assert.equal(renderer.createContextShim(other).fb, other);
    assert.equal(renderer.presentation, null);
    assert.equal(renderer._fallbackPresenter, null);
    assert.equal(renderer.lastDrawList, null);
    assert.equal(renderer.doc, doc);
    assert.equal(renderer.font, null);
    const font = { glyphForChar: () => null };
    renderer.setFont(font);
    assert.equal(renderer.font, font);
    renderer.setFont();
    assert.equal(renderer.font, null);
    assert.equal(renderer.paintGfxOps([]).opsExecuted, 0);
    assert.equal(renderer.present(), false, 'headless present is a no-op false');
    assert.equal(renderer._fallbackPresenter, null, 'headless present creates no fallback');
    const sized = new Rop4Renderer();
    assert.equal(sized.fb.width, 400);
    assert.equal(sized.fb.height, 240);
  });

  test('canvas WeakMap lookup', () => {
    const { canvas } = makeFakeCanvas();
    const renderer = new Rop4Renderer(canvas, { width: 8, height: 4 });
    assert.equal(getRop4RendererForCanvas(canvas), renderer);
    const replacement = new Rop4Renderer(canvas, { width: 8, height: 4 });
    assert.equal(getRop4RendererForCanvas(canvas), replacement, 'newest renderer wins the slot');
    assert.equal(getRop4RendererForCanvas({}), null);
    assert.equal(getRop4RendererForCanvas(null), null);
    assert.equal(getRop4RendererForCanvas(undefined), null);
    assert.equal(getRop4RendererForCanvas('canvas'), null);
    assert.equal(getRop4RendererForCanvas(42), null);
    renderer.dispose();
    replacement.dispose();
  });

  test('lazy fallback presenter is created once and reused', () => {
    withNoGlobalImageData(() => {
      const { canvas, calls } = makeFakeCanvas();
      const renderer = new Rop4Renderer(canvas, { width: 8, height: 4 });
      assert.equal(renderer._fallbackPresenter, null, 'fallback starts lazy');
      assert.equal(renderer.present(), true);
      const first = renderer._fallbackPresenter;
      assert.ok(first);
      assert.equal(renderer.present(), true);
      assert.equal(renderer.present(), true);
      assert.equal(renderer._fallbackPresenter, first, 'same presenter instance reused');
      assert.equal(calls.putImageData.length, 3);
      assert.equal(calls.putImageData[0].img, calls.putImageData[1].img);
      assert.equal(calls.putImageData[1].img, calls.putImageData[2].img, 'single ImageData buffer');
      assert.equal(calls.createImageData, 1, 'ImageData allocated once, not per frame');
      renderer.dispose();
    });
  });

  test('mutations coalesce into one microtask present', async () => {
    const { canvas, calls } = makeFakeCanvas();
    const renderer = new Rop4Renderer(canvas, { width: 8, height: 4 });
    renderer.fb.fillRect565(0, 0, 1, 1, 0xffff);
    renderer.fb.fillRect565(1, 0, 1, 1, 0xffff);
    renderer.fb.fillRect565(2, 0, 1, 1, 0xffff);
    assert.equal(calls.putImageData.length, 0, 'presents never fire synchronously');
    await flushMicrotasks();
    assert.equal(calls.putImageData.length, 1, 'three mutations coalesce to one present');
    renderer.schedulePresent();
    renderer.schedulePresent();
    renderer.schedulePresent();
    await flushMicrotasks();
    assert.equal(calls.putImageData.length, 2, 'repeat schedulePresent calls coalesce too');
    renderer.fb.fillRect565(3, 0, 1, 1, 0xffff);
    await flushMicrotasks();
    assert.equal(calls.putImageData.length, 3, 'a later mutation presents again');
    renderer.dispose();
  });

  test('present batches hold, nest, and flush exactly once', async () => {
    const { canvas, calls } = makeFakeCanvas();
    const renderer = new Rop4Renderer(canvas, { width: 8, height: 4 });
    renderer.beginPresentBatch();
    renderer.beginPresentBatch();
    renderer.fb.fillRect565(0, 0, 1, 1, 0xffff);
    await flushMicrotasks();
    assert.equal(calls.putImageData.length, 0, 'batch depth 2 holds the present');
    renderer.endPresentBatch();
    await flushMicrotasks();
    assert.equal(calls.putImageData.length, 0, 'inner release keeps holding');
    renderer.endPresentBatch();
    assert.equal(calls.putImageData.length, 0, 'flush is deferred to a microtask');
    await flushMicrotasks();
    assert.equal(calls.putImageData.length, 1, 'outermost release flushes exactly once');
    renderer.endPresentBatch();
    renderer.endPresentBatch();
    await flushMicrotasks();
    assert.equal(calls.putImageData.length, 1, 'extra releases are harmless no-ops');
    renderer.dispose();
  });

  test('a present scheduled before beginPresentBatch is held to batch end', async () => {
    const { canvas, calls } = makeFakeCanvas();
    const renderer = new Rop4Renderer(canvas, { width: 8, height: 4 });
    renderer.schedulePresent();
    renderer.beginPresentBatch();
    await flushMicrotasks();
    assert.equal(calls.putImageData.length, 0, 'queued microtask defers into the batch');
    renderer.endPresentBatch();
    await flushMicrotasks();
    assert.equal(calls.putImageData.length, 1, 'batch end releases the held present once');
    renderer.dispose();
  });

  test('named snapshots capture, restore, and clear independently', () => {
    const renderer = new Rop4Renderer(null, { width: 8, height: 4 });
    assert.equal(renderer.hasSnapshot('a'), false);
    assert.equal(renderer.restoreSnapshot('a'), false);
    renderer.fb.words[0] = 0x1234;
    const snap = renderer.captureSnapshot('a');
    assert.ok(snap instanceof Uint16Array);
    assert.equal(snap.length, 32);
    assert.notEqual(snap, renderer.fb.words);
    assert.equal(renderer.hasSnapshot('a'), true);
    renderer.fb.words[0] = 0x9999;
    renderer.fb.words[1] = 0x7777;
    assert.equal(snap[0], 0x1234, 'stored snapshot is isolated from fb mutations');
    assert.equal(renderer.restoreSnapshot('a'), true);
    assert.equal(renderer.fb.words[0], 0x1234);
    assert.equal(renderer.fb.words[1], 0, 'restore overwrites every word');
    renderer.fb.words[0] = 0x4321;
    renderer.captureSnapshot('a');
    renderer.fb.words[0] = 0x9999;
    assert.equal(renderer.restoreSnapshot('a'), true);
    assert.equal(renderer.fb.words[0], 0x4321, 'recapturing a key replaces its snapshot');
    renderer.captureSnapshot('b');
    assert.equal(renderer.clearSnapshot('a'), true);
    assert.equal(renderer.hasSnapshot('a'), false);
    assert.equal(renderer.hasSnapshot('b'), true, 'clearing one key keeps the others');
    assert.equal(renderer.clearSnapshot('a'), false, 'clearing twice reports false');
    renderer.captureSnapshot('c');
    renderer.clearAllSnapshots();
    assert.equal(renderer.hasSnapshot('b'), false);
    assert.equal(renderer.hasSnapshot('c'), false);
    assert.equal(renderer.restoreSnapshot('b'), false);
    renderer.dispose();
  });

  test('installPresentation accepts direct presenters exactly once', () => {
    const renderer = new Rop4Renderer(null, { width: 8, height: 4 });
    assert.equal(renderer.installPresentation(null), false);
    assert.equal(renderer.installPresentation(undefined), false);
    assert.equal(renderer.installPresentation(0), false);
    assert.equal(renderer.presentation, null);
    let presentFbCalls = 0;
    let disposeCalls = 0;
    let fbResult = true;
    let seenFb = null;
    const presenter = {
      presentFb(fb) { presentFbCalls += 1; seenFb = fb; return fbResult; },
      dispose() { disposeCalls += 1; },
    };
    assert.equal(renderer.installPresentation(presenter), true);
    assert.equal(renderer.presentation, presenter);
    assert.equal(renderer.present(), true);
    assert.equal(seenFb, renderer.fb);
    fbResult = false;
    assert.equal(renderer.present(), false, 'present() returns the presenter result');
    const late = { presentFb: () => true, dispose() {} };
    assert.equal(renderer.installPresentation(late), false, 'second install is refused');
    assert.equal(renderer.presentation, presenter);
    renderer.dispose();
    assert.equal(disposeCalls, 1);
    assert.equal(renderer.present(), false);
    assert.equal(presentFbCalls, 2, 'no delegate call after dispose');
    renderer.dispose();
    assert.equal(disposeCalls, 1, 'dispose stays idempotent');
  });

  test('installPresentation maps present()-only presenters and skips wrapping presentFb objects', () => {
    const undefinedPresenter = new Rop4Renderer(null, { width: 8, height: 4 });
    assert.equal(undefinedPresenter.installPresentation({ present: () => undefined }), true);
    assert.equal(undefinedPresenter.present(), false, 'undefined maps to false');
    undefinedPresenter.dispose();
    const truePresenter = new Rop4Renderer(null, { width: 8, height: 4 });
    let presentCalls = 0;
    assert.equal(truePresenter.installPresentation({ present: () => { presentCalls += 1; return true; } }), true);
    assert.equal(truePresenter.present(), true);
    assert.equal(presentCalls, 1);
    truePresenter.dispose();
    const { canvas } = makeFakeCanvas();
    const withCanvas = new Rop4Renderer(canvas, { width: 8, height: 4 });
    const direct = { presentFb: () => true, dispose() {} };
    assert.equal(withCanvas.installPresentation(direct), true);
    assert.equal(withCanvas.presentation, direct, 'objects with presentFb install as-is, unwrapped');
    withCanvas.dispose();
  });

  test('installPresentation wraps display layouts and disposes the fallback', () => {
    const { canvas, calls } = makeFakeCanvas();
    const renderer = new Rop4Renderer(canvas, { width: 8, height: 4 });
    assert.equal(renderer.present(), true);
    const fallback = renderer._fallbackPresenter;
    assert.ok(fallback);
    let layoutPresent = 0;
    let layoutDispose = 0;
    const layout = {
      present() { layoutPresent += 1; },
      sampleDpr() {},
      presenter: { dispose() { layoutDispose += 1; } },
    };
    assert.equal(renderer.installPresentation(layout), true);
    assert.equal(renderer._fallbackPresenter, null, 'fallback slot cleared on install');
    assert.equal(fallback.presentFb(renderer.fb), false, 'evicted fallback was disposed');
    assert.ok(renderer.presentation && renderer.presentation !== layout, 'layout is wrapped');
    const puts = calls.putImageData.length;
    assert.equal(renderer.present(), true);
    assert.equal(calls.putImageData.length, puts + 1, 'wrapped presenter still blits');
    assert.equal(layoutPresent, 1, 'layout.present() fires through the renderer');
    assert.equal(renderer.installPresentation(layout), false, 'reinstall is refused');
    renderer.dispose();
    assert.equal(layoutDispose, 1, 'renderer dispose reaches layout.presenter');
    renderer.dispose();
    assert.equal(layoutDispose, 1);
  });

  test('renderDrawList presents unless disabled and tracks lastDrawList', () => {
    const { canvas, calls } = makeFakeCanvas();
    const renderer = new Rop4Renderer(canvas, { width: 8, height: 4 });
    const list = createRop4DrawList().fillRect(0, 0, 2, 2, 0xff00ff00).freeze();
    const receipt = renderer.renderDrawList(list);
    assert.equal(receipt.opsExecuted, 1);
    assert.equal(renderer.lastDrawList, list);
    assert.equal(pxAt(renderer.fb, 0, 0), 0x07e0);
    assert.equal(calls.putImageData.length, 1, 'renderDrawList presents by default');
    const second = createRop4DrawList().fillRect(2, 0, 2, 2, 0xffff0000).freeze();
    renderer.renderDrawList(second, { present: false });
    assert.equal(renderer.lastDrawList, second);
    assert.equal(pxAt(renderer.fb, 2, 0), 0xf800);
    assert.equal(calls.putImageData.length, 1, 'present:false suppresses the present');
    const other = new Rop4Fb565(8, 4);
    const third = createRop4DrawList().fillRect(0, 0, 1, 1, 0xff0000ff).freeze();
    const otherReceipt = renderer.renderDrawList(third, { fb: other });
    assert.equal(otherReceipt.opsExecuted, 1);
    assert.equal(pxAt(other, 0, 0), 0x001f, 'env.fb receives the paint');
    assert.equal(renderer.lastDrawList, second, 'foreign-fb runs do not move lastDrawList');
    assert.equal(calls.putImageData.length, 2, 'renderDrawList still presents the live fb');
    renderer.dispose();
    const headless = new Rop4Renderer(null, { width: 8, height: 4 });
    const headlessReceipt = headless.renderDrawList(list);
    assert.equal(headlessReceipt.opsExecuted, 1);
    assert.equal(headless.lastDrawList, list);
    assert.equal(pxAt(headless.fb, 0, 0), 0x07e0, 'headless render still paints');
    headless.dispose();
  });

  test('dispose is idempotent and blocks every later present', async () => {
    const { canvas, calls } = makeFakeCanvas();
    const renderer = new Rop4Renderer(canvas, { width: 8, height: 4 });
    assert.equal(renderer.present(), true);
    const fallback = renderer._fallbackPresenter;
    renderer.captureSnapshot('keep');
    renderer.schedulePresent();
    renderer.dispose();
    await flushMicrotasks();
    assert.equal(calls.putImageData.length, 1, 'a present queued before dispose never fires');
    assert.equal(renderer.present(), false);
    assert.equal(renderer._fallbackPresenter, null);
    assert.equal(fallback.presentFb(renderer.fb), false, 'fallback was disposed');
    assert.equal(renderer.hasSnapshot('keep'), false, 'snapshots are dropped');
    renderer.fb.fillRect565(0, 0, 1, 1, 0xffff);
    await flushMicrotasks();
    assert.equal(calls.putImageData.length, 1, 'mutations after dispose never present');
    renderer.beginPresentBatch();
    renderer.endPresentBatch();
    await flushMicrotasks();
    assert.equal(calls.putImageData.length, 1, 'batch cycling after dispose is inert');
    renderer.dispose();
    assert.equal(renderer.present(), false);
    const headless = new Rop4Renderer(null, { width: 8, height: 4 });
    headless.dispose();
    headless.dispose();
    assert.equal(headless.present(), false);
  });
});







