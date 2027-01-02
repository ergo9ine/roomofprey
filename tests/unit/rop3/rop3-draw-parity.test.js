// rop3-draw / rop3-draw-list: pure-Node unit + pixel-parity suite. The
// direct fb565 lane (`ctx.fb.blitImage`) must land byte-identical RGB565
// words to the Canvas2D shim lane (`drawImage` + translate/scale flip +
// `globalAlpha`) for every blitRop3Image case. Word/alpha arrays are only
// ever compared through the index loops below (never `assert.deepEqual`
// on a TypedArray, which can OOM the Node diff formatter).
import assert from 'node:assert/strict';
import test, { describe, it } from 'node:test';
import {
  Rop3Fb565,
  createRop3Fb565ContextShim,
} from '../../../src/packs/rop3/presentation/render/rop3-fb565.js';
import {
  blitRop3Image,
  blitRop3SpritePart,
  cropImage565,
  fillRop3Rect,
  hasFbBlit,
  hsbTransformImage565,
  mirrorDoubleImage565,
} from '../../../src/packs/rop3/presentation/render/rop3-draw.js';
import { ROP3_LEAF565 } from '../../../src/packs/rop3/presentation/render/prim565.js';
import {
  ROP3_DRAW_LIST_SCHEMA,
  hudBandToDrawList,
  mainMenuPlanToDrawList,
  missionPopToDrawList,
  spriteFrameToDrawList,
  timerHudToDrawList,
  titlePlanToDrawList,
} from '../../../src/packs/rop3/presentation/render/rop3-draw-list.js';
import { Rop3Renderer } from '../../../src/packs/rop3/presentation/render/rop3-renderer.js';
import { executeDrawList } from '../../../src/platform/render565/draw-list.js';
import { changeHsb565 } from '../../../src/platform/primitives/rgb565.js';

/** Compare two typed arrays, reporting the first mismatching index. */
function assertArrayEqual(actual, expected, label) {
  assert.equal(actual.length, expected.length, `${label}: length`);
  for (let i = 0; i < actual.length; i += 1) {
    if (actual[i] !== expected[i]) {
      const fmt = (v) => `0x${(v >>> 0).toString(16).padStart(4, '0')}`;
      assert.fail(`${label}: first mismatch at index ${i}: actual ${fmt(actual[i])} !== expected ${fmt(expected[i])}`);
    }
  }
}

function wordAt(fb, x, y) {
  return fb.words[y * fb.width + x];
}

/** Opaque Image565 fixture; `patternAlpha` mixes semi-transparent pixels. */
function makeImage565(width, height, { patternAlpha = false } = {}) {
  const words = new Uint16Array(width * height);
  const alpha = new Uint8Array(width * height);
  const alphas = [255, 170, 0, 85];
  for (let i = 0; i < words.length; i += 1) {
    const r = (i * 7 + 3) % 32;
    const g = (i * 11 + 5) % 64;
    const b = (i * 13 + 9) % 32;
    words[i] = (r << 11) | (g << 5) | b;
    alpha[i] = patternAlpha ? alphas[i % 4] : 255;
  }
  return { kind: 'image565', width, height, words, alpha };
}

function prefill(fb, word = 0x1111) {
  fb.words.fill(word);
  return fb;
}

/**
 * Canvas2D-shaped facade over an fb565 shim with NO `fb` property, so
 * `blitRop3Image` takes the `drawImage` fallback lane (globalAlpha,
 * save/translate/scale/restore) while still painting into the shim fb.
 */
function canvasFacadeOver(shim) {
  const facade = {
    drawImage(...args) { shim.drawImage(...args); },
    save() { shim.save(); },
    restore() { shim.restore(); },
    translate(dx, dy) { shim.translate(dx, dy); },
    scale(sx, sy) { shim.scale(sx, sy); },
  };
  Object.defineProperty(facade, 'globalAlpha', {
    enumerable: true,
    get() { return shim.globalAlpha; },
    set(value) { shim.globalAlpha = value; },
  });
  return facade;
}

/** Call-recording Canvas2D stub (no fb): fallback-lane assertions. */
function makeRecorder() {
  const calls = [];
  const ctx = {
    calls,
    globalAlpha: 1,
    fillStyle: null,
    drawImage(...args) {
      calls.push({ name: 'drawImage', args: [...args], globalAlpha: ctx.globalAlpha });
    },
    save() { calls.push({ name: 'save', args: [] }); },
    restore() { calls.push({ name: 'restore', args: [] }); },
    translate(dx, dy) { calls.push({ name: 'translate', args: [dx, dy] }); },
    scale(sx, sy) { calls.push({ name: 'scale', args: [sx, sy] }); },
    fillRect(x, y, w, h) {
      calls.push({ name: 'fillRect', args: [x, y, w, h], fillStyle: ctx.fillStyle });
    },
  };
  return ctx;
}

function callNames(ctx) {
  return ctx.calls.map((call) => call.name);
}

/**
 * Blit through both lanes onto identically prepared 16x12 framebuffers
 * and demand 0-diff words. Returns the direct-lane framebuffer.
 */
function runBlitBoth(label, image, x, y, opts) {
  const fbDirect = prefill(new Rop3Fb565(16, 12));
  const fbShim = prefill(new Rop3Fb565(16, 12));
  assert.equal(
    blitRop3Image({ fb: fbDirect }, image, x, y, opts), true, `${label}: direct returns true`,
  );
  const shim = createRop3Fb565ContextShim(fbShim);
  const facade = canvasFacadeOver(shim);
  assert.equal(hasFbBlit(facade), false, `${label}: facade has no fb blit`);
  assert.equal(
    blitRop3Image(facade, image, x, y, opts), true, `${label}: shim lane returns true`,
  );
  assertArrayEqual(fbDirect.words, fbShim.words, label);
  return fbDirect;
}

test('zero DOM globals in the test process', () => {
  assert.equal(typeof document, 'undefined');
  assert.equal(typeof window, 'undefined');
});

describe('hasFbBlit', () => {
  it('is true for renderer.ctx and the shim, false for a stub ctx / null', () => {
    const renderer = new Rop3Renderer();
    assert.equal(hasFbBlit(renderer.ctx), true, 'renderer.ctx carries ctx.fb.blitImage');
    const fb = new Rop3Fb565(4, 4);
    assert.equal(hasFbBlit(createRop3Fb565ContextShim(fb)), true);
    assert.equal(hasFbBlit({ fb }), true);
    assert.equal(hasFbBlit(makeRecorder()), false, 'stub Canvas2D ctx has no fb');
    assert.equal(hasFbBlit({}), false);
    assert.equal(hasFbBlit({ fb: {} }), false);
    assert.equal(hasFbBlit({ fb: { blitImage: 'nope' } }), false);
    assert.equal(hasFbBlit(null), false);
    assert.equal(hasFbBlit(undefined), false);
  });
});

describe('blitRop3Image pixel parity: direct fb.blitImage vs shim Canvas2D lane', () => {
  it('plain whole blit', () => {
    const image = makeImage565(6, 4);
    const fb = runBlitBoth('plain', image, 2, 3);
    assert.equal(wordAt(fb, 2, 3), image.words[0], 'dest origin takes src (0,0)');
    assert.equal(wordAt(fb, 7, 6), image.words[23], 'dest corner takes src (5,3)');
    assert.equal(wordAt(fb, 1, 3), 0x1111, 'left of the blit stays background');
  });

  it('flipH: true', () => {
    const image = makeImage565(6, 4);
    const fb = runBlitBoth('flipH', image, 2, 3, { flipH: true });
    assert.equal(wordAt(fb, 2, 3), image.words[5], 'dest left edge takes src (5,0)');
    assert.equal(wordAt(fb, 7, 3), image.words[0], 'dest right edge takes src (0,0)');
    assert.equal(wordAt(fb, 2, 6), image.words[23], 'bottom-left takes src (5,3)');
  });

  it('flipV: true', () => {
    const image = makeImage565(6, 4);
    const fb = runBlitBoth('flipV', image, 2, 3, { flipV: true });
    assert.equal(wordAt(fb, 2, 3), image.words[18], 'dest top edge takes src (0,3)');
    assert.equal(wordAt(fb, 7, 3), image.words[23], 'dest top-right takes src (5,3)');
    assert.equal(wordAt(fb, 7, 6), image.words[5], 'dest bottom-right takes src (5,0)');
  });

  it('alpha255: 128', () => {
    const image = makeImage565(6, 4);
    const fb = runBlitBoth('alpha128', image, 2, 3, { alpha255: 128 });
    assert.notEqual(wordAt(fb, 2, 3), 0x1111, 'blit painted over the background');
  });

  it('alpha255: 0 paints nothing', () => {
    const image = makeImage565(6, 4);
    const fb = runBlitBoth('alpha0', image, 2, 3, { alpha255: 0 });
    const background = prefill(new Rop3Fb565(16, 12));
    assertArrayEqual(fb.words, background.words, 'alpha0 paints nothing');
  });

  it('sub-rect crop (sx, sy, sw, sh)', () => {
    const image = makeImage565(8, 6);
    const fb = runBlitBoth('subrect', image, 1, 1, { sx: 2, sy: 1, sw: 3, sh: 2 });
    assert.equal(wordAt(fb, 1, 1), image.words[1 * 8 + 2], 'dest origin takes src (2,1)');
    assert.equal(wordAt(fb, 3, 2), image.words[2 * 8 + 4], 'dest (3,2) takes src (4,2)');
    assert.equal(wordAt(fb, 4, 1), 0x1111, 'past the crop width stays background');
  });
});
describe('blitRop3Image fallback on a stub recorder ctx (no ctx.fb)', () => {
  const image = { width: 6, height: 4 };

  it('plain: single rounded 3-arg drawImage, alpha untouched', () => {
    const ctx = makeRecorder();
    assert.equal(blitRop3Image(ctx, image, 3.6, 4.4), true);
    assert.deepEqual(callNames(ctx), ['drawImage']);
    assert.equal(ctx.calls[0].args.length, 3);
    assert.equal(ctx.calls[0].args[0], image);
    assert.equal(ctx.calls[0].args[1], 4, 'x rounds to 4');
    assert.equal(ctx.calls[0].args[2], 4, 'y rounds to 4');
    assert.equal(ctx.calls[0].globalAlpha, 1, 'alpha during draw');
    assert.equal(ctx.globalAlpha, 1, 'alpha after normal return');
  });

  it('sub-rect: 9-arg drawImage with dw/dh defaulting to sw/sh', () => {
    const ctx = makeRecorder();
    assert.equal(blitRop3Image(ctx, image, 5, 6, { sx: 2, sy: 1, sw: 3, sh: 2 }), true);
    assert.deepEqual(callNames(ctx), ['drawImage']);
    const args = ctx.calls[0].args;
    assert.equal(args.length, 9);
    assert.equal(args[0], image);
    assert.deepEqual(args.slice(1), [2, 1, 3, 2, 5, 6, 3, 2]);
  });

  it('flipH: save/translate/scale/drawImage/restore with exact args', () => {
    const ctx = makeRecorder();
    assert.equal(blitRop3Image(ctx, image, 10, 20, { flipH: true }), true);
    assert.deepEqual(callNames(ctx), ['save', 'translate', 'scale', 'drawImage', 'restore']);
    assert.deepEqual(ctx.calls[1].args, [16, 20], 'translate adds drawW=6 on x');
    assert.deepEqual(ctx.calls[2].args, [-1, 1]);
    assert.equal(ctx.calls[3].args[0], image);
    assert.deepEqual(ctx.calls[3].args.slice(1), [0, 0]);
    assert.equal(ctx.globalAlpha, 1);
  });

  it('flipV: translate adds drawH on y, scale(1, -1)', () => {
    const ctx = makeRecorder();
    assert.equal(blitRop3Image(ctx, image, 10, 20, { flipV: true }), true);
    assert.deepEqual(callNames(ctx), ['save', 'translate', 'scale', 'drawImage', 'restore']);
    assert.deepEqual(ctx.calls[1].args, [10, 24], 'translate adds drawH=4 on y');
    assert.deepEqual(ctx.calls[2].args, [1, -1]);
    assert.deepEqual(ctx.calls[3].args.slice(1), [0, 0]);
  });

  it('alpha255 != 255: globalAlpha scaled during draw, restored after', () => {
    const ctx = makeRecorder();
    assert.equal(blitRop3Image(ctx, image, 1, 2, { alpha255: 128 }), true);
    assert.deepEqual(callNames(ctx), ['drawImage']);
    assert.equal(ctx.calls[0].globalAlpha, 128 / 255, 'alpha during draw');
    assert.equal(ctx.globalAlpha, 1, 'alpha restored after return');
    const dim = makeRecorder();
    dim.globalAlpha = 0.5;
    assert.equal(blitRop3Image(dim, image, 1, 2, { alpha255: 128 }), true);
    assert.equal(dim.calls[0].globalAlpha, 0.5 * (128 / 255), 'prev alpha multiplies');
    assert.equal(dim.globalAlpha, 0.5, 'prev alpha restored');
  });

  it('returns false for missing ctx/image or a ctx with no draw path', () => {
    assert.equal(blitRop3Image(null, image, 0, 0), false);
    assert.equal(blitRop3Image(undefined, image, 0, 0), false);
    assert.equal(blitRop3Image(makeRecorder(), null, 0, 0), false);
    assert.equal(blitRop3Image({}, image, 0, 0), false);
  });
});

describe('blitRop3SpritePart', () => {
  const surface = { width: 4, height: 3 };

  it("'wide' injects ROP3_LEAF565 into the delegated part", () => {
    const ctx = makeRecorder();
    const part = { op: 'drawEffect', left: 1, top: 2, mode: 3 };
    const seen = [];
    const paintWidePartOp = (...args) => { seen.push(args); };
    const lane = blitRop3SpritePart(ctx, part, surface, { paintWidePartOp, tag: 'hero' });
    assert.equal(lane, 'wide');
    assert.equal(seen.length, 1, 'painter called once');
    assert.equal(seen[0][0], ctx);
    assert.equal(seen[0][1].leaf565, ROP3_LEAF565, 'ROP3_LEAF565 injected');
    assert.equal(seen[0][1].op, 'drawEffect', 'part fields carried over');
    assert.equal(seen[0][1].mode, 3);
    assert.equal(seen[0][2], surface);
    assert.equal(seen[0][3], undefined);
    assert.equal(seen[0][4], 'hero');
    assert.equal(part.leaf565, undefined, 'caller part is not mutated');
    assert.deepEqual(callNames(ctx), [], 'no direct drawImage traffic');
  });

  it("'wide' keeps a part-supplied leaf565 instead of overriding it", () => {
    const ctx = makeRecorder();
    const customLeaf = Object.freeze({ table: null });
    const part = { op: 'drawEffect', left: 0, top: 0, leaf565: customLeaf };
    const seen = [];
    const lane = blitRop3SpritePart(ctx, part, surface, {
      paintWidePartOp: (...args) => { seen.push(args); },
    });
    assert.equal(lane, 'wide');
    assert.equal(seen[0][1].leaf565, customLeaf, 'existing leaf preserved');
  });

  it("'mirror' mode 4 flips vertically (flipV)", () => {
    const ctx = makeRecorder();
    const part = { op: 'drawImageMirror', mode: 4, left: 5, top: 7 };
    assert.equal(blitRop3SpritePart(ctx, part, surface), 'mirror');
    assert.deepEqual(callNames(ctx), ['save', 'translate', 'scale', 'drawImage', 'restore']);
    assert.deepEqual(ctx.calls[1].args, [5, 10], 'translate adds height=3 on y');
    assert.deepEqual(ctx.calls[2].args, [1, -1]);
    assert.equal(ctx.calls[3].args[0], surface);
    assert.deepEqual(ctx.calls[3].args.slice(1), [0, 0]);
  });

  it("'mirror' mode 8 flips horizontally (flipH) and passes alpha255", () => {
    const ctx = makeRecorder();
    const part = { op: 'drawImageMirror', mode: 8, left: 5, top: 7, alpha255: 64 };
    assert.equal(blitRop3SpritePart(ctx, part, surface), 'mirror');
    assert.deepEqual(callNames(ctx), ['save', 'translate', 'scale', 'drawImage', 'restore']);
    assert.deepEqual(ctx.calls[1].args, [9, 7], 'translate adds width=4 on x');
    assert.deepEqual(ctx.calls[2].args, [-1, 1]);
    assert.equal(ctx.calls[3].globalAlpha, 64 / 255, 'alpha255 reaches the draw');
    assert.equal(ctx.globalAlpha, 1, 'alpha restored after return');
  });

  it("'blit' passes part.alpha255 through; defaults to opaque", () => {
    const ctx = makeRecorder();
    const part = { op: 'drawImage', left: 5, top: 7, alpha255: 128 };
    assert.equal(blitRop3SpritePart(ctx, part, surface), 'blit');
    assert.deepEqual(callNames(ctx), ['drawImage']);
    assert.equal(ctx.calls[0].args[0], surface);
    assert.deepEqual(ctx.calls[0].args.slice(1), [5, 7]);
    assert.equal(ctx.calls[0].globalAlpha, 128 / 255, 'alpha255 during draw');
    const plain = makeRecorder();
    assert.equal(blitRop3SpritePart(plain, { op: 'drawImage', left: 5, top: 7 }, surface), 'blit');
    assert.equal(plain.calls[0].globalAlpha, 1, 'alpha defaults to opaque');
  });

  it('null part or surface returns null and draws nothing', () => {
    const ctx = makeRecorder();
    assert.equal(blitRop3SpritePart(ctx, null, surface), null);
    assert.equal(blitRop3SpritePart(ctx, { op: 'drawImage', left: 0, top: 0 }, null), null);
    assert.equal(blitRop3SpritePart(ctx, null, null), null);
    assert.deepEqual(callNames(ctx), []);
  });
});

describe('fillRop3Rect', () => {
  it('exact RGB565 word on Rop3Fb565 matches the shim fillRect lane', () => {
    const fbFast = prefill(new Rop3Fb565(16, 12), 0x2222);
    const fbShim = prefill(new Rop3Fb565(16, 12), 0x2222);
    const ctxFast = createRop3Fb565ContextShim(fbFast);
    const ctxShim = createRop3Fb565ContextShim(fbShim);
    assert.equal(fillRop3Rect(ctxFast, 2, 3, 5, 4, 0x336699), true);
    ctxShim.fillStyle = '#336699';
    ctxShim.fillRect(2, 3, 5, 4);
    assert.equal(fillRop3Rect(ctxFast, 9, 8, 3, 2, '#336699'), true);
    ctxShim.fillStyle = '#336699';
    ctxShim.fillRect(9, 8, 3, 2);
    assertArrayEqual(fbFast.words, fbShim.words, 'fillRect fast path vs shim fillRect');
    assert.equal(wordAt(fbFast, 2, 3), 0x3333, '0x336699 packs to word 0x3333');
    assert.equal(wordAt(fbFast, 9, 8), 0x3333, 'string colour packs identically');
    assert.equal(wordAt(fbFast, 1, 3), 0x2222, 'outside the rect stays background');
  });

  it('fallback on a stub ctx sets fillStyle then calls fillRect', () => {
    const ctx = makeRecorder();
    assert.equal(fillRop3Rect(ctx, 1, 2, 3, 4, 0x336699), true);
    assert.equal(ctx.fillStyle, '#336699');
    assert.deepEqual(callNames(ctx), ['fillRect']);
    assert.deepEqual(ctx.calls[0].args, [1, 2, 3, 4]);
    assert.equal(ctx.calls[0].fillStyle, '#336699', 'fillStyle set before fillRect');
    const text = makeRecorder();
    assert.equal(fillRop3Rect(text, 0, 0, 1, 1, '#ff8800'), true);
    assert.equal(text.fillStyle, '#ff8800', 'string colour passes through');
    assert.deepEqual(text.calls[0].args, [0, 0, 1, 1]);
  });

  it('returns false when the ctx has neither fb words nor fillRect', () => {
    assert.equal(fillRop3Rect({}, 0, 0, 1, 1, 0xff0000), false);
    assert.equal(fillRop3Rect(null, 0, 0, 1, 1, 0xff0000), false);
    assert.equal(fillRop3Rect(undefined, 0, 0, 1, 1, 0xff0000), false);
  });
});
describe('hsbTransformImage565', () => {
  function hsbFixture() {
    return {
      kind: 'image565',
      width: 4,
      height: 2,
      words: new Uint16Array([0xf800, 0x07e0, 0x1234, 0x001f, 0x5678, 0x9abc, 0xdef0, 0x1111]),
      alpha: new Uint8Array([255, 0, 200, 0, 128, 255, 0, 90]),
    };
  }

  it('identity shift returns the same object', () => {
    const image = hsbFixture();
    assert.equal(hsbTransformImage565(image, 0, 0, 0), image);
  });

  it('non-zero shift matches changeHsb565 pixel-for-pixel; alpha 0 stays 0', () => {
    const image = hsbFixture();
    const [h, s, b] = [30, 20, -10];
    const out = hsbTransformImage565(image, h, s, b);
    assert.notEqual(out, image);
    assert.equal(out.width, 4);
    assert.equal(out.height, 2);
    for (let i = 0; i < image.words.length; i += 1) {
      if (image.alpha[i] === 0) {
        assert.equal(out.words[i], 0, `pixel ${i}: transparent word`);
        assert.equal(out.alpha[i], 0, `pixel ${i}: transparent alpha`);
      } else {
        assert.equal(out.words[i], changeHsb565(image.words[i], h, s, b, 0), `pixel ${i}: shifted word`);
        assert.equal(out.alpha[i], image.alpha[i], `pixel ${i}: alpha preserved`);
      }
    }
  });

  it('repeat call with the same shift returns the cached object', () => {
    const image = hsbFixture();
    const first = hsbTransformImage565(image, 30, 20, -10);
    assert.equal(hsbTransformImage565(image, 30, 20, -10), first, 'same shift hits the cache');
    assert.notEqual(hsbTransformImage565(image, 31, 20, -10), first, 'different shift derives fresh');
  });
});

describe('mirrorDoubleImage565', () => {
  function mirrorFixture() {
    return {
      kind: 'image565',
      width: 3,
      height: 2,
      words: new Uint16Array([0x0101, 0x0202, 0x0303, 0x0404, 0x0505, 0x0606]),
      alpha: new Uint8Array([10, 20, 30, 40, 50, 60]),
    };
  }

  it("'mirror' keeps width W and reverses X in each row", () => {
    const image = mirrorFixture();
    const out = mirrorDoubleImage565(image, 'mirror');
    assert.equal(out.width, 3);
    assert.equal(out.height, 2);
    assertArrayEqual(out.words, new Uint16Array([0x0303, 0x0202, 0x0101, 0x0606, 0x0505, 0x0404]), 'mirror words');
    assertArrayEqual(out.alpha, new Uint8Array([30, 20, 10, 60, 50, 40]), 'mirror alpha');
  });

  it("'double' widens to 2*W: left original, right reversed", () => {
    const image = mirrorFixture();
    const out = mirrorDoubleImage565(image, 'double');
    assert.equal(out.width, 6);
    assert.equal(out.height, 2);
    assertArrayEqual(
      out.words,
      new Uint16Array([0x0101, 0x0202, 0x0303, 0x0303, 0x0202, 0x0101, 0x0404, 0x0505, 0x0606, 0x0606, 0x0505, 0x0404]),
      'double words',
    );
    assertArrayEqual(
      out.alpha,
      new Uint8Array([10, 20, 30, 30, 20, 10, 40, 50, 60, 60, 50, 40]),
      'double alpha',
    );
  });

  it('unknown mode or non-image returns the input unchanged', () => {
    const image = mirrorFixture();
    assert.equal(mirrorDoubleImage565(image, 'bogus'), image);
    const plain = { width: 3, height: 2 };
    assert.equal(mirrorDoubleImage565(plain, 'mirror'), plain);
  });
});

describe('cropImage565', () => {
  function cropFixture() {
    const words = new Uint16Array(12);
    const alpha = new Uint8Array(12);
    for (let i = 0; i < 12; i += 1) {
      words[i] = ((i + 1) * 0x111) & 0xffff;
      alpha[i] = 100 + i;
    }
    return { kind: 'image565', width: 4, height: 3, words, alpha };
  }

  /** Expectation built straight from the spec: in-bounds copies, else 0/0. */
  function expectedCrop(image, cx, cy, sw, sh) {
    const words = new Uint16Array(sw * sh);
    const alpha = new Uint8Array(sw * sh);
    for (let oy = 0; oy < sh; oy += 1) {
      for (let ox = 0; ox < sw; ox += 1) {
        const sx = cx + ox;
        const sy = cy + oy;
        if (sx < 0 || sy < 0 || sx >= image.width || sy >= image.height) continue;
        words[oy * sw + ox] = image.words[sy * image.width + sx];
        alpha[oy * sw + ox] = image.alpha[sy * image.width + sx];
      }
    }
    return { words, alpha };
  }

  it('interior crop copies word + alpha', () => {
    const image = cropFixture();
    const out = cropImage565(image, 1, 1, 2, 2);
    assert.equal(out.width, 2);
    assert.equal(out.height, 2);
    assertArrayEqual(out.words, new Uint16Array([image.words[5], image.words[6], image.words[9], image.words[10]]), 'interior words');
    assertArrayEqual(out.alpha, new Uint8Array([image.alpha[5], image.alpha[6], image.alpha[9], image.alpha[10]]), 'interior alpha');
  });

  it('out-of-bounds pixels stay word 0 / alpha 0 (negative origin corner)', () => {
    const image = cropFixture();
    const out = cropImage565(image, -1, -1, 3, 3);
    const expected = expectedCrop(image, -1, -1, 3, 3);
    assertArrayEqual(out.words, expected.words, 'negative-origin words');
    assertArrayEqual(out.alpha, expected.alpha, 'negative-origin alpha');
    assert.equal(out.words[0], 0, 'corner outside stays 0');
    assert.equal(out.alpha[0], 0, 'corner outside alpha stays 0');
    assert.equal(out.words[4], image.words[0], 'first in-bounds pixel copies src (0,0)');
  });

  it('out-of-bounds pixels stay word 0 / alpha 0 (overflowing corner)', () => {
    const image = cropFixture();
    const out = cropImage565(image, 2, 1, 4, 3);
    const expected = expectedCrop(image, 2, 1, 4, 3);
    assertArrayEqual(out.words, expected.words, 'overflow words');
    assertArrayEqual(out.alpha, expected.alpha, 'overflow alpha');
    assert.equal(out.words[2], 0, 'past the right edge stays 0');
    assert.equal(out.words[11], 0, 'past the bottom-right stays 0');
    assert.equal(out.alpha[11], 0, 'past the bottom-right alpha stays 0');
  });
});

/** Frozen envelope + clean replay on a fresh Rop3Fb565. Returns the fb. */
function assertFrozenExecutes(label, list) {
  assert.equal(list.schema, ROP3_DRAW_LIST_SCHEMA, `${label}: schema`);
  assert.ok(Object.isFrozen(list), `${label}: envelope frozen`);
  assert.ok(Object.isFrozen(list.ops), `${label}: ops frozen`);
  const fb = new Rop3Fb565(16, 12);
  const res = executeDrawList(fb, list);
  assert.equal(res.executed, list.ops.length, `${label}: executed count`);
  return fb;
}

describe('rop3-draw-list', () => {
  it("ROP3_DRAW_LIST_SCHEMA is 'rop3-draw-list/1'", () => {
    assert.equal(ROP3_DRAW_LIST_SCHEMA, 'rop3-draw-list/1');
  });

  it('spriteFrameToDrawList: frozen, plain blit op, wide part separated, executes', () => {
    const surf = makeImage565(4, 3);
    const effect = { op: 'drawEffect', child: 0, left: 0, top: 0 };
    const list = spriteFrameToDrawList({
      parts: [{ op: 'drawImage', child: 0, left: 1, top: 1 }, effect],
    }, [surf]);
    assert.ok(Object.isFrozen(list.wideParts), 'wideParts frozen');
    assert.equal(list.wideParts.length, 1);
    assert.equal(list.wideParts[0], effect);
    assert.equal(list.ops.length, 1);
    assert.equal(list.ops[0].op, 'blit');
    assert.equal(list.ops[0].image, surf);
    assertFrozenExecutes('spriteFrame', list);
  });

  it('titlePlanToDrawList: frozen and executes (clear fill + gbm blit)', () => {
    const img = makeImage565(4, 3);
    const list = titlePlanToDrawList([
      { kind: 'clear', x: 0, y: 0, w: 4, h: 4, color: '#ff0000' },
      { kind: 'gbm', image: img, x: 1, y: 1 },
    ], {});
    assert.ok(Object.isFrozen(list.skipped), 'skipped frozen');
    assert.equal(list.ops.length, 2);
    assert.equal(list.ops[0].op, 'fillRect565');
    assert.equal(list.ops[0].word, 0xf800, 'clear #ff0000 packs to 0xf800');
    assert.equal(list.ops[1].op, 'blit');
    assert.equal(list.ops[1].image, img);
    assertFrozenExecutes('titlePlan', list);
  });

  it('mainMenuPlanToDrawList: frozen and executes (rect fill)', () => {
    const list = mainMenuPlanToDrawList([
      { kind: 'rect', x: 0, y: 0, w: 2, h: 2, color: '#00ff00' },
    ], {});
    assert.ok(Object.isFrozen(list.skipped), 'skipped frozen');
    assert.equal(list.ops.length, 1);
    assert.equal(list.ops[0].word, 0x07e0, 'rect #00ff00 packs to 0x07e0');
    assertFrozenExecutes('mainMenuPlan', list);
  });

  it('hudBandToDrawList: frozen and executes (gbm blit)', () => {
    const img = makeImage565(4, 3);
    const list = hudBandToDrawList({ draws: [{ kind: 'gbm', image: img, x: 2, y: 2 }] }, {});
    assert.ok(Object.isFrozen(list.skipped), 'skipped frozen');
    assert.equal(list.ops.length, 1);
    assert.equal(list.ops[0].op, 'blit');
    assert.equal(list.ops[0].image, img);
    assertFrozenExecutes('hudBand', list);
  });

  it('timerHudToDrawList: frozen and executes (strip cell blit)', () => {
    const strip = makeImage565(8, 4);
    const list = timerHudToDrawList([
      { srcX: 1, x: 2, y: 2, w: 2, h: 2, alpha255: 200 },
    ], { stripImage: strip });
    assert.ok(Object.isFrozen(list.skipped), 'skipped frozen');
    assert.equal(list.ops.length, 1);
    assert.equal(list.ops[0].op, 'blit');
    assert.equal(list.ops[0].image, strip);
    assert.equal(list.ops[0].sx, 1);
    assert.equal(list.ops[0].sw, 2);
    assertFrozenExecutes('timerHud', list);
  });

  it('missionPopToDrawList: frozen and executes (fillAlpha + gbm blit)', () => {
    const img = makeImage565(4, 3);
    const list = missionPopToDrawList([
      { kind: 'fillAlpha', x: 0, y: 0, w: 3, h: 3, color: '#ff0000', pct: 50 },
      { kind: 'gbm', image: img, x: 1, y: 1 },
    ], {});
    assert.ok(Object.isFrozen(list.skipped), 'skipped frozen');
    assert.equal(list.ops.length, 2);
    assert.equal(list.ops[0].op, 'fillAlphaRect');
    assert.equal(list.ops[1].op, 'blit');
    assert.equal(list.ops[1].image, img);
    assertFrozenExecutes('missionPop', list);
  });
});


