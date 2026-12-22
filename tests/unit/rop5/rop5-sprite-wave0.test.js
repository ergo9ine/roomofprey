/**
 * RoP5 sprite wave-0 regression suite:
 * ABGR tint round-trip, multi-part scaled-transform seam composite, and
 * runtime mount tolerance for trailing sprite-set bytes.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import {
  applyRoP5LinkFx,
  freshRoP5Fx,
  paintRoP5Frame,
  parseRoP5SpriteSet,
  ROP5_LINKFLAG_BLEND,
  ROP5_LINKFLAG_RGB,
  rop5TintChannels,
  rop5TintPixel,
} from '../../../src/packs/rop5/render/sprite.js';
import { createRoP5ArtMount } from '../../../src/packs/rop5/resources/mount.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

function makeRecordingCtx() {
  const ops = [];
  const stack = [];
  let ga = 1;
  let gco = 'source-over';
  const ctx = {
    ops,
    filter: '',
    save() { stack.push({ ga, gco, filter: ctx.filter }); ops.push(['save']); },
    restore() {
      const saved = stack.pop();
      if (saved) { ga = saved.ga; gco = saved.gco; ctx.filter = saved.filter; }
      ops.push(['restore']);
    },
    translate(x, y) { ops.push(['t', x, y]); },
    scale(x, y) { ops.push(['s', x, y]); },
    rotate(a) { ops.push(['r', a]); },
    clearRect(x, y, w, h) { ops.push(['clear', x, y, w, h]); },
    drawImage(...args) { ops.push(['draw', ga, gco, ...args]); },
  };
  Object.defineProperties(ctx, {
    globalAlpha: { get: () => ga, set: (v) => { ga = v; } },
    globalCompositeOperation: { get: () => gco, set: (v) => { gco = v; } },
  });
  return ctx;
}

function drawsOf(ctx) {
  return ctx.ops.filter((op) => op[0] === 'draw');
}

function makeOffscreenMock() {
  const instances = [];
  class MockOffscreenCanvas {
    constructor(w, h) {
      this.width = w;
      this.height = h;
      this.ctx = makeRecordingCtx();
      instances.push(this);
    }

    getContext(kind) {
      return kind === '2d' ? this.ctx : null;
    }
  }
  return { MockOffscreenCanvas, instances };
}

function withOffscreenCanvas(Ctor, fn) {
  const prev = globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas = Ctor;
  try {
    return fn();
  } finally {
    if (prev === undefined) delete globalThis.OffscreenCanvas;
    else globalThis.OffscreenCanvas = prev;
  }
}

function withoutOffscreenCanvas(fn) {
  const prev = globalThis.OffscreenCanvas;
  delete globalThis.OffscreenCanvas;
  try {
    return fn();
  } finally {
    if (prev !== undefined) globalThis.OffscreenCanvas = prev;
  }
}

function tilePart(image, x, y, w, h, fxOverrides = {}) {
  return {
    image, imgW: w, imgH: h, w, h, x, y, flip: 0,
    fx: { ...freshRoP5Fx(), ...fxOverrides }, notes: [],
  };
}

function twoTilePlan(fxOverridesList = [{}, {}]) {
  return {
    parts: [
      tilePart(0, 10, 20, 100, 50, fxOverridesList[0]),
      tilePart(1, 110, 20, 80, 50, fxOverridesList[1]),
    ],
  };
}

const SCALED = { a: 1.5, b: 0, c: 0, d: 1.5, e: 0, f: 0 };

function makeCountingCtx() {
  const ops = [];
  const stack = [];
  let ga = 1;
  let gco = 'source-over';
  let filterValue = '';
  const ctx = {
    ops,
    filterSets: [],
    setTransformCalls: [],
    putImageDataCalls: [],
    imageDataReturns: [],
    createImageDataCalls: 0,
    fillStyle: '',
    save() { stack.push({ ga, gco, filter: filterValue }); ops.push(['save']); },
    restore() {
      const saved = stack.pop();
      if (saved) { ga = saved.ga; gco = saved.gco; filterValue = saved.filter; }
      ops.push(['restore']);
    },
    translate(x, y) { ops.push(['t', x, y]); },
    scale(x, y) { ops.push(['s', x, y]); },
    rotate(a) { ops.push(['r', a]); },
    clearRect(x, y, w, h) { ops.push(['clear', x, y, w, h]); },
    fillRect(x, y, w, h) { ops.push(['fill', x, y, w, h]); },
    drawImage(...args) { ops.push(['draw', ga, gco, ...args]); },
    setTransform(...args) { ctx.setTransformCalls.push(args); ops.push(['setTransform', ...args]); },
    transform(...args) { ops.push(['transform', ...args]); },
    getImageData(x, y, w, h) {
      const img = { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
      ctx.imageDataReturns.push(img);
      ops.push(['getImageData', x, y, w, h]);
      return img;
    },
    putImageData(img, x, y) {
      ctx.putImageDataCalls.push([img, x, y]);
      ops.push(['putImageData', img, x, y]);
    },
    createImageData(w, h) {
      ctx.createImageDataCalls += 1;
      return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
    },
  };
  Object.defineProperties(ctx, {
    globalAlpha: { enumerable: true, get: () => ga, set: (v) => { ga = v; } },
    globalCompositeOperation: { enumerable: true, get: () => gco, set: (v) => { gco = v; } },
    filter: {
      enumerable: true,
      get: () => filterValue,
      set: (v) => { filterValue = v; ctx.filterSets.push(v); },
    },
  });
  return ctx;
}

function makeCountingOffscreenMock() {
  const instances = [];
  class MockCountingOffscreenCanvas {
    constructor(w, h) {
      let width = w;
      let height = h;
      this.widthSets = 0;
      this.heightSets = 0;
      this.getContextCalls = [];
      this.ctx = makeCountingCtx();
      Object.defineProperties(this, {
        width: {
          enumerable: true,
          get: () => width,
          set: (v) => { this.widthSets += 1; width = v; },
        },
        height: {
          enumerable: true,
          get: () => height,
          set: (v) => { this.heightSets += 1; height = v; },
        },
      });
      instances.push(this);
    }

    getContext(kind, opts) {
      this.getContextCalls.push([kind, opts]);
      return kind === '2d' ? this.ctx : null;
    }
  }
  return { MockCountingOffscreenCanvas, instances };
}

test('wave0: ABGR tint round-trip through link FX', () => {
  const link = {
    index: 0, at: 0, flags: ROP5_LINKFLAG_BLEND | ROP5_LINKFLAG_RGB,
    amount: 100, scaleX: 100, scaleY: 100, rot: 0, selector: 0, rgb: [255, 64, 16],
  };
  const { fx } = applyRoP5LinkFx(freshRoP5Fx(), link, false);
  assert.equal(fx.tintColor, ((0xff << 24) | (16 << 16) | (64 << 8) | 255) >>> 0);
  assert.deepEqual(rop5TintChannels(fx.tintColor), [255, 64, 16]);
  assert.deepEqual(rop5TintPixel(255, 255, 255, fx.tintColor), [255, 64, 16]);
});

test('wave0: scaled multi-part frame composites onto scratch and blits once', () => {
  const { MockOffscreenCanvas, instances } = makeOffscreenMock();
  withOffscreenCanvas(MockOffscreenCanvas, () => {
    const ctx = makeRecordingCtx();
    ctx.getTransform = () => ({ ...SCALED });
    const assets = { image: (i) => `D${i}` };
    assert.equal(paintRoP5Frame(ctx, twoTilePlan(), assets), 2);
    assert.equal(instances.length, 1, 'one pooled offscreen canvas is created');
    const scratch = instances[0];
    assert.equal(scratch.width, 180);
    assert.equal(scratch.height, 50);
    assert.deepEqual(drawsOf(scratch.ctx).map((d) => d.slice(3)), [
      ['D0', 0, 0, 100, 50],
      ['D1', 100, 0, 80, 50],
    ]);
    const targetDraws = drawsOf(ctx);
    assert.equal(targetDraws.length, 1, 'exactly one blit onto the scaled target');
    assert.deepEqual(targetDraws[0].slice(3), [scratch, 0, 0, 180, 50, 10, 20, 180, 50]);
    assert.equal(targetDraws[0][2], 'source-over');

    // Pooled reuse: a second paint reuses the same scratch canvas.
    assert.equal(paintRoP5Frame(ctx, twoTilePlan(), assets), 2);
    assert.equal(instances.length, 1, 'pooled canvas is reused, not reallocated');
    assert.equal(drawsOf(ctx).length, 2);
    assert.equal(drawsOf(scratch.ctx).length, 4);
  });
});

test('wave0: scaled multi-part frame composites via ownerDocument canvas when OffscreenCanvas is absent', () => {
  withoutOffscreenCanvas(() => {
    const instances = [];
    const ownerDocument = {
      createElement(tag) {
        assert.equal(tag, 'canvas');
        const canvas = {
          width: 0,
          height: 0,
          ctx: makeRecordingCtx(),
          getContext(kind) { return kind === '2d' ? canvas.ctx : null; },
        };
        instances.push(canvas);
        return canvas;
      },
    };
    const ctx = makeRecordingCtx();
    ctx.getTransform = () => ({ ...SCALED });
    ctx.canvas = { ownerDocument };
    assert.equal(paintRoP5Frame(ctx, twoTilePlan(), { image: (i) => `D${i}` }), 2);
    assert.equal(instances.length, 1);
    assert.equal(drawsOf(instances[0].ctx).length, 2, 'both tiles painted onto scratch at 1:1');
    assert.deepEqual(drawsOf(ctx)[0].slice(3), [instances[0], 0, 0, 180, 50, 10, 20, 180, 50]);
  });
});

test('wave0: lighter blend, rotated part, single-part and identity contexts keep the direct path', () => {
  const cases = [
    {
      name: 'lighter blend',
      plan: twoTilePlan([{ blend: 'lighter' }, {}]),
      transform: SCALED,
    },
    {
      name: 'rotated part',
      plan: twoTilePlan([{ transforms: [{ kind: 'rotate', tag: 0x04000000, deg: 45 }] }, {}]),
      transform: SCALED,
    },
    {
      name: 'single part',
      plan: { parts: [tilePart(0, 10, 20, 100, 50)] },
      transform: SCALED,
    },
    {
      name: 'identity transform',
      plan: twoTilePlan(),
      transform: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 },
    },
    {
      name: 'mock context without getTransform',
      plan: twoTilePlan(),
      transform: null,
    },
  ];
  for (const scenario of cases) {
    const { MockOffscreenCanvas, instances } = makeOffscreenMock();
    withOffscreenCanvas(MockOffscreenCanvas, () => {
      const ctx = makeRecordingCtx();
      if (scenario.transform) ctx.getTransform = () => ({ ...scenario.transform });
      const painted = paintRoP5Frame(ctx, scenario.plan, { image: (i) => `D${i}` });
      assert.equal(painted, scenario.plan.parts.length, scenario.name);
      assert.equal(instances.length, 0, `${scenario.name}: no scratch canvas allocated`);
      assert.equal(drawsOf(ctx).length, scenario.plan.parts.length, `${scenario.name}: direct draws`);
    });
  }
  const { MockOffscreenCanvas, instances } = makeOffscreenMock();
  withOffscreenCanvas(MockOffscreenCanvas, () => {
    const ctx = makeRecordingCtx();
    ctx.getTransform = () => ({ ...SCALED });
    paintRoP5Frame(ctx, twoTilePlan([{ blend: 'lighter' }, {}]), { image: (i) => `D${i}` });
    assert.equal(drawsOf(ctx)[0][2], 'lighter', 'lighter composite is preserved on the direct path');
    assert.equal(instances.length, 0);
  });
});

test('wave0: mount parses real sprite set 969 (and trailing bytes on any runtime set)', () => {
  const bytes = fs.readFileSync(
    path.join(ROOT, 'public', 'assets5', 'blobs', 'sprite.png', '1_969.bin'),
  );
  // The strict parser default stays strict; only the runtime mount opts in.
  assert.throws(() => parseRoP5SpriteSet(new Uint8Array(bytes), 969), /trailing/);

  const mount = createRoP5ArtMount({ loadSetBytes: () => new Uint8Array(bytes) });
  try {
    const parsed = mount.parsed(969);
    assert.ok(parsed, 'set 969 resolves through the mount');
    assert.equal(parsed.header.setNo, 969);
    assert.ok(parsed.frames.length > 0);
    assert.ok(parsed.spriteDatas.length > 0);
  } finally {
    mount.dispose();
  }

  const padded = new Uint8Array(bytes.length + 16);
  padded.set(bytes);
  const paddedMount = createRoP5ArtMount({ loadSetBytes: () => padded });
  try {
    const parsed = paddedMount.parsed(7);
    assert.ok(parsed, 'a non-969 runtime set with trailing bytes still mounts');
    assert.ok(parsed.frames.length > 0);
  } finally {
    paddedMount.dispose();
  }
});

test('wave0: seam-composite pooled scratch avoids same-size backing-store resets', () => {
  const { MockCountingOffscreenCanvas, instances } = makeCountingOffscreenMock();
  withOffscreenCanvas(MockCountingOffscreenCanvas, () => {
    const ctx = makeCountingCtx();
    ctx.getTransform = () => ({ a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 });
    const assets = { image: (i) => `D${i}` };
    assert.equal(paintRoP5Frame(ctx, twoTilePlan(), assets), 2);
    assert.equal(instances.length, 1, 'one pooled seam scratch canvas is created');
    const scratch = instances[0];
    assert.equal(scratch.width, 180);
    assert.equal(scratch.height, 50);
    const widthSetsAfterFirst = scratch.widthSets;
    const heightSetsAfterFirst = scratch.heightSets;
    const setTransformAfterFirst = scratch.ctx.setTransformCalls.length;
    const filterSetsAfterFirst = scratch.ctx.filterSets.length;

    assert.equal(paintRoP5Frame(ctx, twoTilePlan(), assets), 2);
    assert.equal(instances.length, 1, 'pooled seam scratch is reused on the second paint');
    assert.equal(scratch.widthSets, widthSetsAfterFirst, 'same-size reuse must not assign width');
    assert.equal(scratch.heightSets, heightSetsAfterFirst, 'same-size reuse must not assign height');
    assert.ok(
      scratch.ctx.setTransformCalls.length > setTransformAfterFirst
        && scratch.ctx.setTransformCalls.some((args) => args.join(',') === '1,0,0,1,0,0'),
      'second paint resets the scratch transform to identity',
    );
    assert.ok(
      scratch.ctx.filterSets.length > filterSetsAfterFirst
        && scratch.ctx.filterSets.includes('none'),
      "second paint resets the scratch filter to 'none'",
    );
  });
});

test('wave0: vivid-light uses a dedicated pooled scratch with zero-copy putImageData', () => {
  const mockA = makeCountingOffscreenMock();
  const mockB = makeCountingOffscreenMock();
  const prev = globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas = mockA.MockCountingOffscreenCanvas;
  try {
    const vividCtx = makeCountingCtx();
    const vividPlan = () => ({ parts: [tilePart(0, 10, 20, 40, 30, { blend: 'vivid-light' })] });
    const vividAssets = { image: (i) => `V${i}` };

    assert.equal(paintRoP5Frame(vividCtx, vividPlan(), vividAssets), 1);
    assert.equal(mockA.instances.length, 1, 'one vivid scratch canvas is created');
    const vividScratch = mockA.instances[0];
    assert.ok(
      vividScratch.getContextCalls.some(([, opts]) => opts?.willReadFrequently === true),
      'vivid scratch context requests willReadFrequently',
    );
    assert.equal(vividScratch.ctx.createImageDataCalls, 0, 'zero-copy path must not call createImageData');
    assert.equal(vividScratch.ctx.putImageDataCalls.length, 1);
    assert.equal(
      vividScratch.ctx.putImageDataCalls[0][0],
      vividCtx.imageDataReturns[0],
      'putImageData receives the destination ImageData directly',
    );
    assert.deepEqual(vividScratch.ctx.putImageDataCalls[0].slice(1), [0, 0]);

    assert.equal(paintRoP5Frame(vividCtx, vividPlan(), vividAssets), 1);
    assert.equal(mockA.instances.length, 1, 'vivid scratch is pooled and reused');
    assert.equal(vividScratch.ctx.createImageDataCalls, 0);
    assert.equal(vividScratch.ctx.putImageDataCalls.length, 2);
    assert.equal(vividScratch.ctx.putImageDataCalls[1][0], vividCtx.imageDataReturns[1]);

    // The seam-composite pool is separate: a scaled 2-part frame allocates
    // its own canvas instead of aliasing the vivid scratch.
    const seamCtx = makeCountingCtx();
    seamCtx.getTransform = () => ({ a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 });
    const seamAssets = { image: (i) => `D${i}` };
    assert.equal(paintRoP5Frame(seamCtx, twoTilePlan(), seamAssets), 2);
    assert.equal(mockA.instances.length, 2, 'seam composite gets its own pooled canvas');
    assert.notEqual(mockA.instances[1], vividScratch);
    assert.equal(paintRoP5Frame(seamCtx, twoTilePlan(), seamAssets), 2);
    assert.equal(mockA.instances.length, 2, 'seam pool is reused independently');
    assert.equal(paintRoP5Frame(vividCtx, vividPlan(), vividAssets), 1);
    assert.equal(mockA.instances.length, 2, 'vivid pool still reuses its own canvas');

    globalThis.OffscreenCanvas = mockB.MockCountingOffscreenCanvas;
    assert.equal(paintRoP5Frame(vividCtx, vividPlan(), vividAssets), 1);
    assert.equal(mockB.instances.length, 1, 'swapped OffscreenCanvas recreates the vivid scratch');
    assert.equal(mockA.instances.length, 2);
    assert.equal(paintRoP5Frame(vividCtx, vividPlan(), vividAssets), 1);
    assert.equal(mockB.instances.length, 1, 'recreated vivid scratch is pooled again');
  } finally {
    if (prev === undefined) delete globalThis.OffscreenCanvas;
    else globalThis.OffscreenCanvas = prev;
  }
});

test('wave0: tint cache is a bounded per-drawable LRU keyed by canvas source', () => {
  const mockA = makeCountingOffscreenMock();
  const mockB = makeCountingOffscreenMock();
  const prev = globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas = mockA.MockCountingOffscreenCanvas;
  try {
    const ctx = makeCountingCtx();
    const drawable = { width: 20, height: 20 };
    const assets = { image: () => drawable };
    const tint = (n) => ((0xff << 24) | (n << 16) | ((n * 7) & 0xff) << 8 | ((n * 13) & 0xff)) >>> 0;
    const paintTint = (n) => paintRoP5Frame(
      ctx,
      { parts: [tilePart(0, 0, 0, 20, 20, { tintColor: tint(n) })] },
      assets,
    );

    assert.equal(paintTint(1), 1);
    assert.equal(paintTint(2), 1);
    assert.equal(mockA.instances.length, 2, 'one tint canvas per (size, color)');
    assert.equal(paintTint(1), 1);
    assert.equal(mockA.instances.length, 2, 'both tint colors are retained');

    for (let n = 3; n <= 8; n += 1) assert.equal(paintTint(n), 1);
    assert.equal(mockA.instances.length, 8, 'cache holds 8 entries at capacity');
    assert.equal(paintTint(1), 1);
    assert.equal(mockA.instances.length, 8, 'touching key 1 is a cache hit');
    assert.equal(paintTint(9), 1);
    assert.equal(mockA.instances.length, 9, 'inserting key 9 creates one canvas and evicts the LRU entry');
    assert.equal(paintTint(1), 1);
    assert.equal(mockA.instances.length, 9, 'touched key 1 survives eviction of key 2');
    assert.equal(paintTint(2), 1);
    assert.equal(mockA.instances.length, 10, 'untouched key 2 was evicted as LRU');
    assert.equal(paintTint(9), 1);
    assert.equal(mockA.instances.length, 10, 'most-recent key 9 remains cached');

    globalThis.OffscreenCanvas = mockB.MockCountingOffscreenCanvas;
    assert.equal(paintTint(1), 1);
    assert.equal(mockB.instances.length, 1, 'swapping OffscreenCanvas invalidates stale tint entries');
    assert.equal(mockA.instances.length, 10);
    assert.equal(paintTint(1), 1);
    assert.equal(mockB.instances.length, 1, 'tint entries cache again under the new source');
  } finally {
    if (prev === undefined) delete globalThis.OffscreenCanvas;
    else globalThis.OffscreenCanvas = prev;
  }
});
