// Thin single-buffer Rop1Fb565 presenter: one reusable ImageData, one
// putImageData per frame, and never a readback of the canvas.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createRop1FbPresenter,
  presentFbToCanvas,
} from '../../../src/packs/rop1/presentation/render/presenter.js';

function makeCtx() {
  return {
    imageSmoothingEnabled: true,
    putImageDataCalls: [],
    getImageDataCalls: 0,
    createImageDataCalls: [],
    putImageData(imageData, dx, dy) {
      this.putImageDataCalls.push({ imageData, dx, dy });
    },
    getImageData() {
      this.getImageDataCalls += 1;
      return { width: 0, height: 0, data: new Uint8ClampedArray(0) };
    },
    createImageData(width, height) {
      this.createImageDataCalls.push([width, height]);
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
  };
}

function makeCanvas(ctx) {
  return {
    width: 240,
    height: 400,
    getContext(kind) {
      return kind === '2d' ? ctx : null;
    },
  };
}

function makeFb(width = 2, height = 2) {
  return {
    width,
    height,
    outs: [],
    toDisplayRgba(out) {
      this.outs.push(out);
      for (let i = 0; i < out.length; i += 1) out[i] = (i + 1) % 256;
    },
  };
}

function makeHarness({ attachImpl = null, ownsNearest = true } = {}) {
  const ctx = makeCtx();
  const canvas = makeCanvas(ctx);
  const layout = {
    sampleDprCalls: 0,
    sampleDpr() { this.sampleDprCalls += 1; },
  };
  const nearest = {
    presentCalls: [],
    disposeCalls: 0,
    present(target) { this.presentCalls.push(target); },
    dispose() { this.disposeCalls += 1; },
  };
  let attachCalls = 0;
  let createNearestCalls = 0;
  const seenPolicies = [];
  const attachDisplay = (target, policy) => {
    attachCalls += 1;
    seenPolicies.push(policy);
    assert.equal(target, canvas);
    return attachImpl ? attachImpl(attachCalls, layout) : layout;
  };
  const createNearest = (candidate) => {
    createNearestCalls += 1;
    assert.equal(candidate, layout);
    return nearest;
  };
  const presenter = createRop1FbPresenter(canvas, { attachDisplay, createNearest, ownsNearest });
  return {
    ctx,
    canvas,
    layout,
    nearest,
    presenter,
    seenPolicies,
    counts: () => ({ attachCalls, createNearestCalls }),
  };
}

test('reuses a single buffer across multiple frames (same Uint8ClampedArray identity)', () => {
  const { presenter, ctx } = makeHarness();
  const fb = makeFb(2, 2);
  assert.equal(presenter.presentFb(fb), true);
  assert.equal(presenter.presentFb(fb), true);
  assert.equal(presenter.presentFb(fb), true);
  assert.equal(fb.outs.length, 3);
  assert.equal(fb.outs[1], fb.outs[0]);
  assert.equal(fb.outs[2], fb.outs[0]);
  assert.equal(ctx.putImageDataCalls[0].imageData, ctx.putImageDataCalls[1].imageData);
  assert.equal(ctx.putImageDataCalls[2].imageData, ctx.putImageDataCalls[0].imageData);
  assert.equal(ctx.putImageDataCalls[0].imageData.data, fb.outs[0]);
  assert.equal(ctx.putImageDataCalls[0].imageData.width, 2);
  assert.equal(ctx.putImageDataCalls[0].imageData.height, 2);
});

test('exactly 1 putImageData per presentFb and 0 getImageData', () => {
  const { presenter, ctx } = makeHarness();
  const fb = makeFb(3, 1);
  assert.equal(presenter.presentFb(fb), true);
  assert.equal(ctx.putImageDataCalls.length, 1);
  assert.equal(ctx.putImageDataCalls[0].dx, 0);
  assert.equal(ctx.putImageDataCalls[0].dy, 0);
  assert.equal(ctx.getImageDataCalls, 0);
  assert.equal(presenter.presentFb(fb), true);
  assert.equal(ctx.putImageDataCalls.length, 2);
  assert.equal(ctx.getImageDataCalls, 0);
});

test('calls sampleDpr() and nearest.present(canvas), exposes layout/nearest/canvas/displayCtx', () => {
  const h = makeHarness();
  const fb = makeFb();
  assert.equal(h.ctx.imageSmoothingEnabled, false);
  assert.equal(h.presenter.canvas, h.canvas);
  assert.equal(h.presenter.displayCtx, h.ctx);
  assert.equal(h.presenter.layout, h.layout);
  assert.equal(h.presenter.nearest, h.nearest);
  assert.equal(h.presenter.presentFb(fb), true);
  assert.equal(h.presenter.presentFb(fb), true);
  assert.equal(h.layout.sampleDprCalls, 2);
  assert.deepEqual(h.nearest.presentCalls, [h.canvas, h.canvas]);
  assert.deepEqual(h.seenPolicies, [null]);
});

test('lazily retries attachDisplay when it initially returns null', () => {
  const h = makeHarness({ attachImpl: (call, layout) => (call < 3 ? null : layout) });
  const fb = makeFb(2, 2);
  // Construction attempted the attach once and got null: no nearest created.
  assert.deepEqual(h.counts(), { attachCalls: 1, createNearestCalls: 0 });
  assert.equal(h.presenter.layout, null);
  assert.equal(h.presenter.nearest, null);

  // First frame: retry (2nd attach) still null, but the blit still happens.
  assert.equal(h.presenter.presentFb(fb), true);
  assert.deepEqual(h.counts(), { attachCalls: 2, createNearestCalls: 0 });
  assert.equal(h.layout.sampleDprCalls, 0);
  assert.equal(h.nearest.presentCalls.length, 0);
  assert.equal(h.ctx.putImageDataCalls.length, 1);

  // Second frame: retry (3rd attach) succeeds, nearest is created and used.
  assert.equal(h.presenter.presentFb(fb), true);
  assert.deepEqual(h.counts(), { attachCalls: 3, createNearestCalls: 1 });
  assert.equal(h.presenter.layout, h.layout);
  assert.equal(h.presenter.nearest, h.nearest);
  assert.equal(h.layout.sampleDprCalls, 1);
  assert.deepEqual(h.nearest.presentCalls, [h.canvas]);

  // Once attached, no further attach attempts.
  assert.equal(h.presenter.presentFb(fb), true);
  assert.deepEqual(h.counts(), { attachCalls: 3, createNearestCalls: 1 });
  assert.equal(h.ctx.getImageDataCalls, 0);
});

test('reallocates the buffer only when dimensions change', () => {
  const { presenter, ctx } = makeHarness();
  const fb = makeFb(2, 2);
  assert.equal(presenter.presentFb(fb), true);
  const firstOut = fb.outs[0];
  assert.equal(firstOut.length, 16);
  assert.equal(presenter.presentFb(fb), true);
  assert.equal(fb.outs[1], firstOut, 'same-size frame reuses the buffer');

  const fb2 = makeFb(3, 1);
  assert.equal(presenter.presentFb(fb2), true);
  assert.notEqual(fb2.outs[0], firstOut);
  assert.equal(fb2.outs[0].length, 12);
  const lastPut = ctx.putImageDataCalls.at(-1);
  assert.equal(lastPut.imageData.width, 3);
  assert.equal(lastPut.imageData.height, 1);
  assert.equal(lastPut.imageData.data, fb2.outs[0]);

  assert.equal(presenter.presentFb(fb2), true);
  assert.equal(fb2.outs[1], fb2.outs[0], 'new size is then reused');
  assert.equal(ctx.getImageDataCalls, 0);
});

test('dispose() prevents subsequent presentFb calls and calls nearest.dispose()', () => {
  const h = makeHarness();
  const fb = makeFb();
  assert.equal(h.presenter.presentFb(fb), true);
  const putsBefore = h.ctx.putImageDataCalls.length;
  const fillsBefore = fb.outs.length;
  const samplesBefore = h.layout.sampleDprCalls;

  h.presenter.dispose();
  assert.equal(h.nearest.disposeCalls, 1);
  assert.equal(h.presenter.layout, null);
  assert.equal(h.presenter.nearest, null);

  assert.equal(h.presenter.presentFb(fb), false);
  assert.equal(h.ctx.putImageDataCalls.length, putsBefore);
  assert.equal(fb.outs.length, fillsBefore);
  assert.equal(h.layout.sampleDprCalls, samplesBefore);
  assert.equal(h.ctx.getImageDataCalls, 0);

  // Idempotent: a second dispose does not re-dispose the nearest presenter.
  h.presenter.dispose();
  assert.equal(h.nearest.disposeCalls, 1);
});

test('ownsNearest: false borrows the shared nearest presenter without disposing it', () => {
  const h = makeHarness({ ownsNearest: false });
  const fb = makeFb();
  assert.equal(h.presenter.presentFb(fb), true);
  assert.deepEqual(h.nearest.presentCalls, [h.canvas]);

  const putsBefore = h.ctx.putImageDataCalls.length;
  const fillsBefore = fb.outs.length;
  const samplesBefore = h.layout.sampleDprCalls;

  h.presenter.dispose();
  assert.equal(h.presenter.layout, null);
  assert.equal(h.presenter.nearest, null);
  assert.equal(h.nearest.disposeCalls, 0);

  assert.equal(h.presenter.presentFb(fb), false);
  assert.equal(h.ctx.putImageDataCalls.length, putsBefore);
  assert.equal(fb.outs.length, fillsBefore);
  assert.equal(h.layout.sampleDprCalls, samplesBefore);
  assert.equal(h.ctx.getImageDataCalls, 0);

  h.presenter.dispose();
  assert.equal(h.nearest.disposeCalls, 0);
});

test('null or contextless canvas returns null', () => {
  assert.equal(createRop1FbPresenter(null), null);
  assert.equal(createRop1FbPresenter(undefined), null);
  assert.equal(createRop1FbPresenter({}), null);
  assert.equal(createRop1FbPresenter({ getContext: 'nope' }), null);
  assert.equal(createRop1FbPresenter({ getContext: () => null }), null);
});

test('invalid fb returns false without touching the canvas', () => {
  const h = makeHarness();
  assert.equal(h.presenter.presentFb(null), false);
  assert.equal(h.presenter.presentFb(undefined), false);
  assert.equal(h.presenter.presentFb({ width: 2, height: 2 }), false);
  assert.equal(h.presenter.presentFb({ width: 0, height: 2, toDisplayRgba() {} }), false);
  assert.equal(h.ctx.putImageDataCalls.length, 0);
  assert.equal(h.ctx.getImageDataCalls, 0);
});

test('presentFbToCanvas happy path writes via a single putImageData', () => {
  const ctx = makeCtx();
  const canvas = makeCanvas(ctx);
  const fb = makeFb(2, 2);
  assert.equal(presentFbToCanvas(fb, canvas), true);
  assert.equal(fb.outs.length, 1);
  assert.equal(ctx.putImageDataCalls.length, 1);
  assert.equal(ctx.putImageDataCalls[0].imageData.data, fb.outs[0]);
  assert.equal(ctx.putImageDataCalls[0].imageData.width, 2);
  assert.equal(ctx.putImageDataCalls[0].imageData.height, 2);
  assert.equal(ctx.putImageDataCalls[0].dx, 0);
  assert.equal(ctx.putImageDataCalls[0].dy, 0);
  assert.equal(ctx.getImageDataCalls, 0);
  assert.equal(ctx.imageSmoothingEnabled, false);
  assert.equal(fb.outs[0][0], 1);
});

test('presentFbToCanvas returns false for missing context / invalid fb', () => {
  const ctx = makeCtx();
  const canvas = makeCanvas(ctx);
  const fb = makeFb();
  assert.equal(presentFbToCanvas(fb, null), false);
  assert.equal(presentFbToCanvas(fb, undefined), false);
  assert.equal(presentFbToCanvas(fb, {}), false);
  assert.equal(presentFbToCanvas(fb, { getContext: () => null }), false);
  assert.equal(presentFbToCanvas(fb, { getContext: () => ({}) }), false);
  assert.equal(presentFbToCanvas(null, canvas), false);
  assert.equal(presentFbToCanvas({ width: 2, height: 2 }, canvas), false);
  assert.equal(presentFbToCanvas({ width: 2, height: 0, toDisplayRgba() {} }, canvas), false);
  assert.equal(ctx.putImageDataCalls.length, 0);
  assert.equal(ctx.getImageDataCalls, 0);
  assert.equal(fb.outs.length, 0);
});
