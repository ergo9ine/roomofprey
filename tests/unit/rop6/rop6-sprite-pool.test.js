// @ts-check
// Pooling proofs for the rop6 sprite scratch lanes (sprite.js):
// - vivid-light (selector 7) and gray/tint/invert (selectors 8/9/10) paints
//   reuse ONE pooled readback canvas at the same bounds (no same-size
//   width/height setter resets), request `willReadFrequently`, clearRect
//   before drawing, and reallocate when the canvas factory changes.
// - plain {width,height,rgba} drawables reuse the SEPARATE pooled raster
//   canvas (never aliasing the readback canvas) with identical pixels.
// Pure Node: scratch canvases come from a mock `ownerDocument` factory on
// `ctx.canvas.ownerDocument` with OffscreenCanvas/document stubbed away.
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  applyRoP6LinkFx,
  freshRoP6Fx,
  paintRoP6Frame,
} from '../../../src/packs/rop6/render/sprite.js';

const PW = 4;
const PH = 3;
const PX = 10;
const PY = 20;
const MAIN_W = 40;
const MAIN_H = 40;

function patternPixel(i) {
  return [(60 + i * 37) % 256, (90 + i * 91) % 256, (30 + i * 53) % 256, 255];
}

function patternRgba() {
  const rgba = new Uint8ClampedArray(PW * PH * 4);
  for (let i = 0; i < PW * PH; i += 1) rgba.set(patternPixel(i), i * 4);
  return rgba;
}

function imageInfo(src) {
  if (src instanceof MockCanvas) return { w: src._w, h: src._h, data: src._data };
  const data = src?.rgba ?? src?.data;
  if (!data) throw new Error('mock drawImage: source has no pixels');
  return { w: src.width ?? src.w, h: src.height ?? src.h, data };
}

class MockCtx {
  constructor(canvas) {
    this.canvas = canvas;
    this.globalAlpha = 1;
    this.globalCompositeOperation = 'source-over';
    this._ctm = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
    this._stack = [];
    this.ops = [];
    this.clearRectCalls = [];
    this.putImageDataCalls = [];
  }

  save() {
    this._stack.push({
      ga: this.globalAlpha,
      gco: this.globalCompositeOperation,
      ctm: { ...this._ctm },
    });
  }

  restore() {
    const saved = this._stack.pop();
    if (saved) {
      this.globalAlpha = saved.ga;
      this.globalCompositeOperation = saved.gco;
      this._ctm = saved.ctm;
    }
  }

  getTransform() {
    return { ...this._ctm };
  }

  setTransform(a, b, c, d, e, f) {
    this._ctm = { a, b, c, d, e, f };
    this.ops.push(['setTransform', a, b, c, d, e, f]);
  }

  translate(x, y) {
    this._ctm.e += this._ctm.a * x + this._ctm.c * y;
    this._ctm.f += this._ctm.b * x + this._ctm.d * y;
  }

  scale(x, y) {
    this._ctm.a *= x;
    this._ctm.b *= x;
    this._ctm.c *= y;
    this._ctm.d *= y;
  }

  rotate(rad) {
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const { a, b, c, d } = this._ctm;
    this._ctm.a = a * cos + c * sin;
    this._ctm.b = b * cos + d * sin;
    this._ctm.c = -a * sin + c * cos;
    this._ctm.d = -b * sin + d * cos;
  }

  clearRect(x, y, w, h) {
    this.clearRectCalls.push([x, y, w, h]);
    this.ops.push(['clearRect', x, y, w, h]);
    const pts = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]
      .map(([px, py]) => [
        this._ctm.a * px + this._ctm.c * py + this._ctm.e,
        this._ctm.b * px + this._ctm.d * py + this._ctm.f,
      ]);
    const x0 = Math.max(0, Math.floor(Math.min(...pts.map((p) => p[0]))));
    const x1 = Math.min(this.canvas._w, Math.ceil(Math.max(...pts.map((p) => p[0]))));
    const y0 = Math.max(0, Math.floor(Math.min(...pts.map((p) => p[1]))));
    const y1 = Math.min(this.canvas._h, Math.ceil(Math.max(...pts.map((p) => p[1]))));
    for (let py = y0; py < y1; py += 1) {
      for (let px = x0; px < x1; px += 1) {
        const at = (py * this.canvas._w + px) * 4;
        this.canvas._data[at] = 0;
        this.canvas._data[at + 1] = 0;
        this.canvas._data[at + 2] = 0;
        this.canvas._data[at + 3] = 0;
      }
    }
  }

  createImageData(w, h) {
    return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  }

  getImageData(x, y, w, h) {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let j = 0; j < h; j += 1) {
      for (let i = 0; i < w; i += 1) {
        const sx = x + i;
        const sy = y + j;
        if (sx < 0 || sy < 0 || sx >= this.canvas._w || sy >= this.canvas._h) continue;
        const si = (sy * this.canvas._w + sx) * 4;
        const di = (j * w + i) * 4;
        data[di] = this.canvas._data[si];
        data[di + 1] = this.canvas._data[si + 1];
        data[di + 2] = this.canvas._data[si + 2];
        data[di + 3] = this.canvas._data[si + 3];
      }
    }
    return { width: w, height: h, data };
  }

  putImageData(img, x, y) {
    this.putImageDataCalls.push([img, x, y]);
    this.ops.push(['putImageData', x, y]);
    const ih = img.height ?? Math.floor(img.data.length / 4 / img.width);
    for (let j = 0; j < ih; j += 1) {
      for (let i = 0; i < img.width; i += 1) {
        const dx = x + i;
        const dy = y + j;
        if (dx < 0 || dy < 0 || dx >= this.canvas._w || dy >= this.canvas._h) continue;
        const si = (j * img.width + i) * 4;
        const di = (dy * this.canvas._w + dx) * 4;
        this.canvas._data[di] = img.data[si];
        this.canvas._data[di + 1] = img.data[si + 1];
        this.canvas._data[di + 2] = img.data[si + 2];
        this.canvas._data[di + 3] = img.data[si + 3];
      }
    }
  }

  drawImage(src, ...rest) {
    this.ops.push(['drawImage', src, ...rest]);
    const info = imageInfo(src);
    let sx = 0;
    let sy = 0;
    let sw = info.w;
    let sh = info.h;
    let dx;
    let dy;
    let dw;
    let dh;
    if (rest.length === 2) {
      [dx, dy] = rest;
      dw = sw;
      dh = sh;
    } else if (rest.length === 4) {
      [dx, dy, dw, dh] = rest;
    } else if (rest.length === 7) {
      [sx, sy, sw, sh, dx, dy] = rest;
      dw = sw;
      dh = sh;
    } else if (rest.length === 9) {
      [sx, sy, sw, sh, dx, dy, dw, dh] = rest;
    } else {
      throw new Error(`mock drawImage: unsupported arg count ${rest.length}`);
    }
    const copy = this.globalCompositeOperation === 'copy';
    for (let j = 0; j < dh; j += 1) {
      for (let i = 0; i < dw; i += 1) {
        const ux = dx + i + 0.5;
        const uy = dy + j + 0.5;
        const fx = Math.floor(this._ctm.a * ux + this._ctm.c * uy + this._ctm.e);
        const fy = Math.floor(this._ctm.b * ux + this._ctm.d * uy + this._ctm.f);
        if (fx < 0 || fy < 0 || fx >= this.canvas._w || fy >= this.canvas._h) continue;
        const qx = sx + Math.floor(((i + 0.5) * sw) / dw);
        const qy = sy + Math.floor(((j + 0.5) * sh) / dh);
        if (qx < 0 || qy < 0 || qx >= info.w || qy >= info.h) continue;
        const si = (qy * info.w + qx) * 4;
        const di = (fy * this.canvas._w + fx) * 4;
        if (copy) {
          this.canvas._data[di] = info.data[si];
          this.canvas._data[di + 1] = info.data[si + 1];
          this.canvas._data[di + 2] = info.data[si + 2];
          this.canvas._data[di + 3] = info.data[si + 3];
          continue;
        }
        const sa = (info.data[si + 3] / 255) * this.globalAlpha;
        const da = this.canvas._data[di + 3] / 255;
        const oa = sa + da * (1 - sa);
        if (oa <= 0) {
          this.canvas._data[di] = 0;
          this.canvas._data[di + 1] = 0;
          this.canvas._data[di + 2] = 0;
          this.canvas._data[di + 3] = 0;
          continue;
        }
        for (let k = 0; k < 3; k += 1) {
          this.canvas._data[di + k] = Math.round(
            (info.data[si + k] * sa + this.canvas._data[di + k] * da * (1 - sa)) / oa,
          );
        }
        this.canvas._data[di + 3] = Math.round(oa * 255);
      }
    }
  }
}

class MockCanvas {
  constructor(w = 0, h = 0) {
    this._w = w;
    this._h = h;
    this._data = new Uint8ClampedArray(w * h * 4);
    this.widthSets = 0;
    this.heightSets = 0;
    this.getContextCalls = [];
    this.ownerDocument = null;
    this._ctx = new MockCtx(this);
    Object.defineProperties(this, {
      width: {
        enumerable: true,
        get: () => this._w,
        set: (v) => {
          this.widthSets += 1;
          this._w = v;
          this._data = new Uint8ClampedArray(this._w * this._h * 4);
        },
      },
      height: {
        enumerable: true,
        get: () => this._h,
        set: (v) => {
          this.heightSets += 1;
          this._h = v;
          this._data = new Uint8ClampedArray(this._w * this._h * 4);
        },
      },
    });
  }

  getContext(kind, opts) {
    this.getContextCalls.push([kind, opts]);
    return kind === '2d' ? this._ctx : null;
  }
}

function makeFactory() {
  const instances = [];
  return {
    instances,
    createElement(tag) {
      assert.equal(tag, 'canvas');
      const canvas = new MockCanvas();
      instances.push(canvas);
      return canvas;
    },
  };
}

function withOwnerDocumentOnly(fn) {
  const prevOffscreen = globalThis.OffscreenCanvas;
  const prevDocument = globalThis.document;
  globalThis.OffscreenCanvas = undefined;
  globalThis.document = undefined;
  try {
    return fn();
  } finally {
    if (prevOffscreen === undefined) delete globalThis.OffscreenCanvas;
    else globalThis.OffscreenCanvas = prevOffscreen;
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
  }
}

function makeMainCtx(factory) {
  const canvas = new MockCanvas(MAIN_W, MAIN_H);
  canvas.ownerDocument = factory;
  return { canvas, ctx: canvas.getContext('2d') };
}

function fxForSelector(selector, amount = 100, rgb = [200, 100, 50]) {
  const fx = freshRoP6Fx();
  applyRoP6LinkFx(fx, {
    flags: 0x10, amount, selector, rgb, scaleX: 100, scaleY: 100, rot: 0,
  }, {});
  return fx;
}

function partFor(fx) {
  return {
    image: 0, imgW: PW, imgH: PH, x: PX, y: PY, flip: 0, originX: PX, originY: PY, fx,
  };
}

function paintOnce(factory, drawable, fx) {
  const main = makeMainCtx(factory);
  const n = paintRoP6Frame(main.ctx, { parts: [partFor(fx)] }, { image: () => drawable });
  assert.equal(n, 1);
  return main.canvas;
}

function pixelAt(canvas, x, y) {
  const at = (y * canvas._w + x) * 4;
  return [...canvas._data.subarray(at, at + 4)];
}

function assertClearBeforeEachDraw(scratchCtx) {
  let cleared = false;
  let draws = 0;
  for (const op of scratchCtx.ops) {
    if (op[0] === 'clearRect') {
      assert.deepEqual(op.slice(1), [0, 0, PW, PH], 'clearRect covers the pooled bounds');
      cleared = true;
    } else if (op[0] === 'drawImage') {
      assert.ok(cleared, 'clearRect must run before each pooled drawImage');
      cleared = false;
      draws += 1;
    }
  }
  assert.ok(draws > 0, 'expected at least one pooled drawImage');
}

test('rop6 sprite pool: vivid/gray/tint/invert reuse one pooled readback canvas', () => {
  withOwnerDocumentOnly(() => {
    const factoryA = makeFactory();
    const drawable = new MockCanvas(PW, PH);
    drawable._data.set(patternRgba());

    // First vivid-light paint allocates the pooled readback canvas.
    const vividDst1 = paintOnce(factoryA, drawable, fxForSelector(7));
    assert.equal(factoryA.instances.length, 1, 'one readback canvas is created');
    const readback = factoryA.instances[0];
    assert.equal(readback.width, PW);
    assert.equal(readback.height, PH);
    assert.deepEqual(pixelAt(vividDst1, PX, PY), patternPixel(0),
      'vivid-light over transparent passes the opaque source pixel through');
    const widthSets = readback.widthSets;
    const heightSets = readback.heightSets;

    // Every selector lane at the same bounds reuses that one canvas, with
    // its real transform applied (pattern pixel 0 = [60, 90, 30, 255]).
    const expectedFirstPixel = new Map([
      [7, patternPixel(0)],
      [8, [79, 79, 79, 255]],
      [9, [47, 35, 6, 255]],
      [10, [195, 165, 225, 255]],
    ]);
    for (const selector of [7, 8, 9, 10, 7, 8]) {
      const dst = paintOnce(factoryA, drawable, fxForSelector(selector));
      assert.equal(factoryA.instances.length, 1,
        `selector ${selector} reuses the pooled readback canvas`);
      assert.deepEqual(pixelAt(dst, PX, PY), expectedFirstPixel.get(selector),
        `selector ${selector} pixel lands transformed`);
    }
    assert.equal(readback.widthSets, widthSets,
      'same-size reuse must not assign width (backing-store reset)');
    assert.equal(readback.heightSets, heightSets,
      'same-size reuse must not assign height (backing-store reset)');

    // The readback context is always requested with willReadFrequently.
    assert.ok(readback.getContextCalls.length >= 7,
      'getContext is requested on every pooled paint');
    assert.ok(
      readback.getContextCalls.every(([kind, opts]) => kind === '2d' && opts?.willReadFrequently === true),
      'every readback getContext passes { willReadFrequently: true }',
    );

    // The pooled canvas is cleared cleanly before each draw.
    assert.ok(readback._ctx.clearRectCalls.length >= 7);
    assert.ok(readback._ctx.clearRectCalls.every((c) => c.join(',') === `0,0,${PW},${PH}`),
      'clearRect(0, 0, bounds.w, bounds.h) on every paint');
    assertClearBeforeEachDraw(readback._ctx);

    // Repeated vivid paints produce identical destination pixels.
    const vividDst2 = paintOnce(factoryA, drawable, fxForSelector(7));
    assert.deepEqual([...vividDst2._data], [...vividDst1._data]);
    assert.equal(factoryA.instances.length, 1);

    // A new canvas factory (ownerDocument identity change) invalidates the
    // pool: exactly one new canvas is allocated, then pooled again.
    const factoryB = makeFactory();
    paintOnce(factoryB, drawable, fxForSelector(8));
    assert.equal(factoryB.instances.length, 1,
      'changed factory reallocates the readback canvas');
    assert.equal(factoryA.instances.length, 1, 'old factory allocates nothing more');
    const readbackB = factoryB.instances[0];
    assert.notEqual(readbackB, readback);
    const widthSetsB = readbackB.widthSets;
    const heightSetsB = readbackB.heightSets;
    paintOnce(factoryB, drawable, fxForSelector(10));
    assert.equal(factoryB.instances.length, 1, 'new factory pool is reused');
    assert.equal(readbackB.widthSets, widthSetsB);
    assert.equal(readbackB.heightSets, heightSetsB);
    assert.ok(
      readbackB.getContextCalls.every(([, opts]) => opts?.willReadFrequently === true),
      'reallocated readback also requests willReadFrequently',
    );
  });
});

test('rop6 sprite pool: rgba drawables reuse the separate pooled raster canvas', () => {
  withOwnerDocumentOnly(() => {
    const factory = makeFactory();
    const drawable = { width: PW, height: PH, rgba: patternRgba() };

    // First tint paint allocates the readback canvas first (render target),
    // then the raster canvas holding the plain rgba source.
    const dst1 = paintOnce(factory, drawable, fxForSelector(9));
    assert.equal(factory.instances.length, 2,
      'readback and raster pools allocate separate canvases');
    const [readback, raster] = factory.instances;
    assert.notEqual(raster, readback, 'raster pool must not alias the readback canvas');
    assert.ok(
      readback.getContextCalls.every(([kind, opts]) => kind === '2d' && opts?.willReadFrequently === true),
      'first canvas is the willReadFrequently readback canvas',
    );
    assert.ok(
      raster.getContextCalls.length > 0
        && raster.getContextCalls.every(([, opts]) => opts === undefined),
      'second canvas is the raster canvas (plain 2d context)',
    );
    assert.deepEqual([...raster._data], [...drawable.rgba],
      'raster canvas holds the source pixels verbatim');
    assert.deepEqual(pixelAt(dst1, PX, PY), [47, 35, 6, 255],
      'tint of pattern pixel 0 = [60, 90, 30] lands on the destination');
    const rasterPixels = [...raster._data];
    const dstPixels1 = [...dst1._data];
    const rasterWidthSets = raster.widthSets;
    const rasterHeightSets = raster.heightSets;
    const readbackWidthSets = readback.widthSets;
    const readbackHeightSets = readback.heightSets;

    // Repeated draws at the same size reuse both pools without resets and
    // reproduce identical raster and destination pixels.
    const dst2 = paintOnce(factory, drawable, fxForSelector(9));
    assert.equal(factory.instances.length, 2, 'both pools are reused, nothing allocated');
    assert.equal(raster.widthSets, rasterWidthSets, 'raster same-size reuse skips width set');
    assert.equal(raster.heightSets, rasterHeightSets, 'raster same-size reuse skips height set');
    assert.equal(readback.widthSets, readbackWidthSets, 'readback same-size reuse skips width set');
    assert.equal(readback.heightSets, readbackHeightSets, 'readback same-size reuse skips height set');
    assert.deepEqual([...raster._data], rasterPixels,
      'raster pixels are identical across repeated draws');
    assert.deepEqual([...dst2._data], dstPixels1,
      'destination pixels are identical across repeated draws');
    assertClearBeforeEachDraw(readback._ctx);

    // A different source transform still reads from the pristine raster
    // pool (no aliasing of the transformed readback contents) and still
    // allocates nothing.
    const dst3 = paintOnce(factory, drawable, fxForSelector(8));
    assert.equal(factory.instances.length, 2);
    assert.deepEqual([...raster._data], [...drawable.rgba],
      'raster pool still holds the untransformed source');
    assert.deepEqual(pixelAt(dst3, PX, PY), [79, 79, 79, 255],
      'gray of pattern pixel 0 lands instead');
    assert.notDeepEqual([...dst3._data], dstPixels1,
      'gray output differs from tint output (transform lanes really ran)');
  });
});
