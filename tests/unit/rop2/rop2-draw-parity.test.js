// rop2-draw / rop2-draw-list / Rop2Renderer draw-list IR: pure-Node
// unit + pixel-parity suite. The direct fb565 lane
// (`ctx.fb.blitImage`) must land byte-identical RGB565 words to the
// Canvas2D shim lane (`drawImage` + translate/scale flip +
// `globalAlpha`) for every blitRop2Image case. Word arrays are only
// ever compared through the index loop below (never `assert.deepEqual`
// on a TypedArray, which can OOM the Node diff formatter).
import assert from 'node:assert/strict';
import test, { describe, it } from 'node:test';
import {
  ROP2_FB_HEIGHT,
  ROP2_FB_WIDTH,
  Rop2Fb565,
  createRop2Fb565ContextShim,
} from '../../../src/packs/rop2/presentation/render/rop2-fb565.js';
import {
  blitRop2Image,
  blitRop2SpritePart,
  fillRop2Rect,
  hasFbBlit,
} from '../../../src/packs/rop2/presentation/render/rop2-draw.js';
import {
  ROP2_DRAW_LIST_SCHEMA,
  acquisitionPlanToDrawList,
  quickMenuPlanToDrawList,
  selectPlanToDrawList,
  spriteFrameToDrawList,
  timerHudToDrawList,
  titlePlanToDrawList,
} from '../../../src/packs/rop2/presentation/render/rop2-draw-list.js';
import { Rop2Renderer } from '../../../src/packs/rop2/presentation/render/rop2-renderer.js';
import * as renderBarrel from '../../../src/packs/rop2/presentation/render/index.js';
import {
  diffDrawLists,
  opBlit,
  opFillRect565,
  opTextLine,
} from '../../../src/platform/render565/draw-list.js';
import { pctToAlphaByte } from '../../../src/platform/primitives/rgb565.js';

/** Compare two word arrays, reporting the first mismatching index. */
function assertWordsEqual(actual, expected, label) {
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

/** Plain {id,width,height} image stand-in for draw-list translation. */
function fakeImg(id, width = 8, height = 6) {
  return { id, width, height };
}

function prefill(fb, word = 0x1111) {
  fb.words.fill(word);
  return fb;
}

/**
 * Canvas2D-shaped facade over an fb565 shim with NO `fb` property, so
 * `blitRop2Image` takes the `drawImage` fallback lane (globalAlpha,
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
function runBlitBoth(label, image, x, y, opts, configure) {
  const fbDirect = prefill(new Rop2Fb565(16, 12));
  const fbShim = prefill(new Rop2Fb565(16, 12));
  if (typeof configure === 'function') {
    configure(fbDirect);
    configure(fbShim);
  }
  assert.equal(
    blitRop2Image({ fb: fbDirect }, image, x, y, opts), true, `${label}: direct returns true`,
  );
  const shim = createRop2Fb565ContextShim(fbShim);
  const facade = canvasFacadeOver(shim);
  assert.equal(hasFbBlit(facade), false, `${label}: facade has no fb blit`);
  assert.equal(
    blitRop2Image(facade, image, x, y, opts), true, `${label}: shim lane returns true`,
  );
  assertWordsEqual(fbDirect.words, fbShim.words, label);
  return fbDirect;
}

test('zero DOM globals in the test process', () => {
  assert.equal(typeof document, 'undefined');
  assert.equal(typeof window, 'undefined');
});

describe('hasFbBlit', () => {
  it('is true on the fb565 context shim and false without ctx.fb', () => {
    const fb = new Rop2Fb565(4, 4);
    assert.equal(hasFbBlit(createRop2Fb565ContextShim(fb)), true);
    assert.equal(hasFbBlit({ fb }), true);
    assert.equal(hasFbBlit(makeRecorder()), false);
    assert.equal(hasFbBlit({}), false);
    assert.equal(hasFbBlit({ fb: {} }), false);
    assert.equal(hasFbBlit({ fb: { blitImage: 'nope' } }), false);
    assert.equal(hasFbBlit(null), false);
    assert.equal(hasFbBlit(undefined), false);
  });
});

describe('blitRop2Image pixel parity: direct fb.blitImage vs shim Canvas2D lane', () => {
  it('whole blit', () => {
    const image = makeImage565(6, 4);
    const fb = runBlitBoth('whole', image, 2, 3);
    assert.equal(wordAt(fb, 2, 3), image.words[0], 'dest origin takes src (0,0)');
    assert.equal(wordAt(fb, 7, 6), image.words[23], 'dest corner takes src (5,3)');
    assert.equal(wordAt(fb, 1, 3), 0x1111, 'left of the blit stays background');
  });

  it('sub-rect crop (sx, sy, sw, sh)', () => {
    const image = makeImage565(8, 6);
    const fb = runBlitBoth('subrect', image, 1, 1, { sx: 2, sy: 1, sw: 3, sh: 2 });
    assert.equal(wordAt(fb, 1, 1), image.words[1 * 8 + 2], 'dest origin takes src (2,1)');
    assert.equal(wordAt(fb, 3, 2), image.words[2 * 8 + 4], 'dest (3,2) takes src (4,2)');
    assert.equal(wordAt(fb, 4, 1), 0x1111, 'past the crop width stays background');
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

  it('flipH: true, flipV: true', () => {
    const image = makeImage565(6, 4);
    const fb = runBlitBoth('flipHV', image, 2, 3, { flipH: true, flipV: true });
    assert.equal(wordAt(fb, 2, 3), image.words[23], 'dest origin takes src (5,3)');
    assert.equal(wordAt(fb, 7, 6), image.words[0], 'dest corner takes src (0,0)');
  });

  it('semi-transparent source alpha pixels', () => {
    const image = makeImage565(6, 4, { patternAlpha: true });
    runBlitBoth('patternAlpha', image, 2, 3);
  });

  for (const alpha255 of [0, 128, 255]) {
    it(`alpha255: ${alpha255}`, () => {
      const image = makeImage565(6, 4);
      const fb = runBlitBoth(`alpha${alpha255}`, image, 2, 3, { alpha255 });
      if (alpha255 === 0) {
        const background = prefill(new Rop2Fb565(16, 12));
        assertWordsEqual(fb.words, background.words, 'alpha0 paints nothing');
      } else {
        assert.notEqual(wordAt(fb, 2, 3), 0x1111, 'blit painted over the background');
      }
    });
  }

  it('fb.clip clipping', () => {
    const image = makeImage565(8, 6);
    const fb = runBlitBoth('clip', image, 0, 0, undefined, (target) => {
      target.setClip(3, 2, 5, 4);
    });
    assert.equal(wordAt(fb, 2, 2), 0x1111, 'left of the clip is untouched');
    assert.equal(wordAt(fb, 3, 2), image.words[2 * 8 + 3], 'clip origin takes src (3,2)');
    assert.equal(wordAt(fb, 7, 5), image.words[5 * 8 + 7], 'clip corner takes src (7,5)');
    assert.equal(wordAt(fb, 8, 2), 0x1111, 'right of the clip is untouched');
    assert.equal(wordAt(fb, 3, 6), 0x1111, 'below the clip is untouched');
  });

  it('out-of-bounds destination (negative and overflowing)', () => {
    const image = makeImage565(6, 4);
    const negative = runBlitBoth('oob-negative', image, -2, -1);
    assert.equal(wordAt(negative, 0, 0), image.words[1 * 6 + 2], 'dest (0,0) takes src (2,1)');
    assert.equal(wordAt(negative, 3, 2), image.words[3 * 6 + 5], 'dest (3,2) takes src (5,3)');
    const overflow = runBlitBoth('oob-overflow', image, 14, 10);
    assert.equal(wordAt(overflow, 15, 11), image.words[1 * 6 + 1], 'dest (15,11) takes src (1,1)');
    assert.equal(wordAt(overflow, 14, 10), image.words[0], 'dest (14,10) takes src (0,0)');
  });
});

describe('blitRop2Image fallback on a stub recorder ctx (no ctx.fb)', () => {
  const image = { width: 6, height: 4 };

  it('whole blit: single rounded 3-arg drawImage, alpha untouched', () => {
    const ctx = makeRecorder();
    assert.equal(blitRop2Image(ctx, image, 3.6, 4.4), true);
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
    assert.equal(blitRop2Image(ctx, image, 5, 6, { sx: 2, sy: 1, sw: 3, sh: 2 }), true);
    assert.deepEqual(callNames(ctx), ['drawImage']);
    const args = ctx.calls[0].args;
    assert.equal(args.length, 9);
    assert.equal(args[0], image);
    assert.deepEqual(args.slice(1), [2, 1, 3, 2, 5, 6, 3, 2]);
  });

  it('scaled: 5-arg drawImage with dw/dh', () => {
    const ctx = makeRecorder();
    assert.equal(blitRop2Image(ctx, image, 5, 6, { dw: 12, dh: 8 }), true);
    assert.deepEqual(callNames(ctx), ['drawImage']);
    const args = ctx.calls[0].args;
    assert.equal(args.length, 5);
    assert.equal(args[0], image);
    assert.deepEqual(args.slice(1), [5, 6, 12, 8]);
  });

  it('flipH: save/translate/scale/drawImage/restore with exact args', () => {
    const ctx = makeRecorder();
    assert.equal(blitRop2Image(ctx, image, 10, 20, { flipH: true }), true);
    assert.deepEqual(callNames(ctx), ['save', 'translate', 'scale', 'drawImage', 'restore']);
    assert.deepEqual(ctx.calls[1].args, [16, 20], 'translate adds drawW=6 on x');
    assert.deepEqual(ctx.calls[2].args, [-1, 1]);
    assert.equal(ctx.calls[3].args[0], image);
    assert.deepEqual(ctx.calls[3].args.slice(1), [0, 0]);
    assert.equal(ctx.globalAlpha, 1);
  });

  it('flipV: translate adds drawH on y, scale(1, -1)', () => {
    const ctx = makeRecorder();
    assert.equal(blitRop2Image(ctx, image, 10, 20, { flipV: true }), true);
    assert.deepEqual(callNames(ctx), ['save', 'translate', 'scale', 'drawImage', 'restore']);
    assert.deepEqual(ctx.calls[1].args, [10, 24], 'translate adds drawH=4 on y');
    assert.deepEqual(ctx.calls[2].args, [1, -1]);
    assert.deepEqual(ctx.calls[3].args.slice(1), [0, 0]);
  });

  it('flipH + flipV: scale(-1, -1) at the far corner', () => {
    const ctx = makeRecorder();
    assert.equal(blitRop2Image(ctx, image, 10, 20, { flipH: true, flipV: true }), true);
    assert.deepEqual(ctx.calls[1].args, [16, 24]);
    assert.deepEqual(ctx.calls[2].args, [-1, -1]);
  });

  it('flip with sub-rect: drawW comes from sw', () => {
    const ctx = makeRecorder();
    const opts = { sx: 1, sy: 1, sw: 3, sh: 2, flipH: true };
    assert.equal(blitRop2Image(ctx, image, 10, 20, opts), true);
    assert.deepEqual(callNames(ctx), ['save', 'translate', 'scale', 'drawImage', 'restore']);
    assert.deepEqual(ctx.calls[1].args, [13, 20], 'translate adds sw=3 on x');
    const args = ctx.calls[3].args;
    assert.equal(args[0], image);
    assert.deepEqual(args.slice(1), [1, 1, 3, 2, 0, 0, 3, 2]);
  });

  it('alpha255 != 255: globalAlpha scaled during draw, restored after', () => {
    const ctx = makeRecorder();
    assert.equal(blitRop2Image(ctx, image, 1, 2, { alpha255: 128 }), true);
    assert.deepEqual(callNames(ctx), ['drawImage']);
    assert.equal(ctx.calls[0].globalAlpha, 128 / 255, 'alpha during draw');
    assert.equal(ctx.globalAlpha, 1, 'alpha restored after return');
    const dim = makeRecorder();
    dim.globalAlpha = 0.5;
    assert.equal(blitRop2Image(dim, image, 1, 2, { alpha255: 128 }), true);
    assert.equal(dim.calls[0].globalAlpha, 0.5 * (128 / 255), 'prev alpha multiplies');
    assert.equal(dim.globalAlpha, 0.5, 'prev alpha restored');
  });

  it('alpha255: 255 leaves globalAlpha alone', () => {
    const ctx = makeRecorder();
    assert.equal(blitRop2Image(ctx, image, 1, 2, { alpha255: 255 }), true);
    assert.equal(ctx.calls[0].globalAlpha, 1);
    assert.equal(ctx.globalAlpha, 1);
  });

  it('alpha + flip: scaled alpha spans the transform, restored after', () => {
    const ctx = makeRecorder();
    const opts = { flipH: true, alpha255: 64 };
    assert.equal(blitRop2Image(ctx, image, 10, 20, opts), true);
    assert.deepEqual(callNames(ctx), ['save', 'translate', 'scale', 'drawImage', 'restore']);
    assert.equal(ctx.calls[3].globalAlpha, 64 / 255, 'alpha during draw');
    assert.equal(ctx.globalAlpha, 1, 'alpha restored after return');
  });

  it('throwing drawImage still restores transform and globalAlpha', () => {
    const ctx = makeRecorder();
    ctx.drawImage = (...args) => {
      ctx.calls.push({ name: 'drawImage', args: [...args], globalAlpha: ctx.globalAlpha });
      throw new Error('draw boom');
    };
    const opts = { flipH: true, alpha255: 128 };
    assert.throws(() => blitRop2Image(ctx, image, 10, 20, opts), /draw boom/);
    assert.deepEqual(callNames(ctx), ['save', 'translate', 'scale', 'drawImage', 'restore']);
    assert.equal(ctx.calls[3].globalAlpha, 128 / 255, 'alpha was scaled during draw');
    assert.equal(ctx.globalAlpha, 1, 'alpha restored after throw');
  });

  it('returns false for missing ctx/image or a ctx with no draw path', () => {
    assert.equal(blitRop2Image(null, image, 0, 0), false);
    assert.equal(blitRop2Image(undefined, image, 0, 0), false);
    assert.equal(blitRop2Image(makeRecorder(), null, 0, 0), false);
    assert.equal(blitRop2Image({}, image, 0, 0), false);
  });
});

describe('blitRop2SpritePart', () => {
  const surface = { width: 4, height: 3 };

  it("'wide' delegates to paintWidePartOp with the exact tag", () => {
    const ctx = makeRecorder();
    const part = { op: 'drawEffect', left: 1, top: 2 };
    const seen = [];
    const paintWidePartOp = (...args) => { seen.push(args); };
    const lane = blitRop2SpritePart(ctx, part, surface, { paintWidePartOp, tag: 'hero' });
    assert.equal(lane, 'wide');
    assert.equal(seen.length, 1, 'painter called once');
    assert.equal(seen[0][0], ctx);
    assert.equal(seen[0][1], part);
    assert.equal(seen[0][2], surface);
    assert.equal(seen[0][3], undefined);
    assert.equal(seen[0][4], 'hero');
    assert.deepEqual(callNames(ctx), [], 'no direct drawImage traffic');
  });

  it("'wide' without a painter still reports the wide lane", () => {
    const ctx = makeRecorder();
    assert.equal(blitRop2SpritePart(ctx, { op: 'drawEffect', left: 0, top: 0 }, surface), 'wide');
    assert.deepEqual(callNames(ctx), []);
  });

  it("'mirror' mode 4 flips vertically (flipV)", () => {
    const ctx = makeRecorder();
    const part = { op: 'drawImageMirror', mode: 4, left: 5, top: 7 };
    assert.equal(blitRop2SpritePart(ctx, part, surface), 'mirror');
    assert.deepEqual(callNames(ctx), ['save', 'translate', 'scale', 'drawImage', 'restore']);
    assert.deepEqual(ctx.calls[1].args, [5, 10], 'translate adds height=3 on y');
    assert.deepEqual(ctx.calls[2].args, [1, -1]);
    assert.equal(ctx.calls[3].args[0], surface);
    assert.deepEqual(ctx.calls[3].args.slice(1), [0, 0]);
  });

  it("'mirror' mode 8 flips horizontally (flipH) and passes alpha255", () => {
    const ctx = makeRecorder();
    const part = { op: 'drawImageMirror', mode: 8, left: 5, top: 7, alpha255: 64 };
    assert.equal(blitRop2SpritePart(ctx, part, surface), 'mirror');
    assert.deepEqual(callNames(ctx), ['save', 'translate', 'scale', 'drawImage', 'restore']);
    assert.deepEqual(ctx.calls[1].args, [9, 7], 'translate adds width=4 on x');
    assert.deepEqual(ctx.calls[2].args, [-1, 1]);
    assert.equal(ctx.calls[3].globalAlpha, 64 / 255, 'alpha255 reaches the draw');
    assert.equal(ctx.globalAlpha, 1, 'alpha restored after return');
  });

  it("'blit' passes part.alpha255 through", () => {
    const ctx = makeRecorder();
    const part = { op: 'drawImage', left: 5, top: 7, alpha255: 128 };
    assert.equal(blitRop2SpritePart(ctx, part, surface), 'blit');
    assert.deepEqual(callNames(ctx), ['drawImage']);
    assert.equal(ctx.calls[0].args[0], surface);
    assert.deepEqual(ctx.calls[0].args.slice(1), [5, 7]);
    assert.equal(ctx.calls[0].globalAlpha, 128 / 255, 'alpha255 during draw');
    assert.equal(ctx.globalAlpha, 1, 'alpha restored after return');
  });

  it("'blit' defaults alpha255 to opaque", () => {
    const ctx = makeRecorder();
    assert.equal(blitRop2SpritePart(ctx, { op: 'drawImage', left: 5, top: 7 }, surface), 'blit');
    assert.equal(ctx.calls[0].globalAlpha, 1);
  });

  it('null part or surface returns null and draws nothing', () => {
    const ctx = makeRecorder();
    assert.equal(blitRop2SpritePart(ctx, null, surface), null);
    assert.equal(blitRop2SpritePart(ctx, { op: 'drawImage', left: 0, top: 0 }, null), null);
    assert.equal(blitRop2SpritePart(ctx, null, null), null);
    assert.deepEqual(callNames(ctx), []);
  });
});

describe('fillRop2Rect', () => {
  it('word fast path on ctx.fb.words matches shim fillRect word-for-word', () => {
    const fbFast = prefill(new Rop2Fb565(16, 12), 0x2222);
    const fbShim = prefill(new Rop2Fb565(16, 12), 0x2222);
    const ctxFast = createRop2Fb565ContextShim(fbFast);
    const ctxShim = createRop2Fb565ContextShim(fbShim);
    assert.equal(fillRop2Rect(ctxFast, 2, 3, 5, 4, 0x336699), true);
    ctxShim.fillStyle = '#336699';
    ctxShim.fillRect(2, 3, 5, 4);
    assert.equal(fillRop2Rect(ctxFast, 9, 8, 3, 2, '#336699'), true);
    ctxShim.fillStyle = '#336699';
    ctxShim.fillRect(9, 8, 3, 2);
    assertWordsEqual(fbFast.words, fbShim.words, 'fillRect fast path vs shim fillRect');
    assert.equal(wordAt(fbFast, 2, 3), 0x3333, '0x336699 packs to word 0x3333');
    assert.equal(wordAt(fbFast, 9, 8), 0x3333, 'string colour packs identically');
    assert.equal(wordAt(fbFast, 1, 3), 0x2222, 'outside the rect stays background');
  });

  it('fallback on a stub ctx calls fillRect with the hex colour', () => {
    const ctx = makeRecorder();
    assert.equal(fillRop2Rect(ctx, 1, 2, 3, 4, 0x336699), true);
    assert.equal(ctx.fillStyle, '#336699');
    assert.deepEqual(callNames(ctx), ['fillRect']);
    assert.deepEqual(ctx.calls[0].args, [1, 2, 3, 4]);
    assert.equal(ctx.calls[0].fillStyle, '#336699', 'fillStyle set before fillRect');
  });

  it('fallback zero-pads small numeric colours and passes strings through', () => {
    const numeric = makeRecorder();
    assert.equal(fillRop2Rect(numeric, 0, 0, 1, 1, 0xab), true);
    assert.equal(numeric.fillStyle, '#0000ab');
    const text = makeRecorder();
    assert.equal(fillRop2Rect(text, 0, 0, 1, 1, '#ff8800'), true);
    assert.equal(text.fillStyle, '#ff8800');
    assert.deepEqual(text.calls[0].args, [0, 0, 1, 1]);
  });

  it('returns false when the ctx has neither fb words nor fillRect', () => {
    assert.equal(fillRop2Rect({}, 0, 0, 1, 1, 0xff0000), false);
    assert.equal(fillRop2Rect(null, 0, 0, 1, 1, 0xff0000), false);
    assert.equal(fillRop2Rect(undefined, 0, 0, 1, 1, 0xff0000), false);
  });
});

describe('Rop2Renderer draw-list methods', () => {
  it('setFont installs the font and null/undefined clears it', () => {
    const renderer = new Rop2Renderer();
    assert.equal(renderer.font, null, 'font defaults to null');
    const font = { glyphForChar: () => null };
    renderer.setFont(font);
    assert.equal(renderer.font, font);
    renderer.setFont(null);
    assert.equal(renderer.font, null);
    renderer.setFont(font);
    renderer.setFont(undefined);
    assert.equal(renderer.font, null, 'undefined clears via ?? null');
  });

  it('executeDrawList paints the live fb and records lastDrawList', () => {
    const renderer = new Rop2Renderer();
    assert.equal(renderer.lastDrawList, null, 'lastDrawList starts null');
    const list = {
      ops: [opFillRect565(0, 0, 2, 2, 0xf800), opFillRect565(2, 0, 2, 2, 0x07e0)],
    };
    const res = renderer.executeDrawList(list);
    assert.equal(res.executed, 2);
    assert.equal(renderer.lastDrawList, list, 'live run is remembered');
    assert.equal(renderer.fb.words[0], 0xf800);
    assert.equal(renderer.fb.words[2], 0x07e0);
  });

  it('executeDrawList accepts an ops array; a custom fb leaves lastDrawList alone', () => {
    const renderer = new Rop2Renderer();
    const live = { ops: [opFillRect565(0, 0, 1, 1, 0xf800)] };
    renderer.executeDrawList(live);
    const other = new Rop2Fb565(8, 8);
    const res = renderer.executeDrawList([opFillRect565(0, 0, 1, 1, 0xffff)], { fb: other });
    assert.equal(res.executed, 1);
    assert.equal(other.words[0], 0xffff, 'custom fb painted');
    assert.equal(renderer.lastDrawList, live, 'custom-fb run is not remembered');
    assert.equal(renderer.fb.words[0], 0xf800, 'live fb untouched by the custom run');
  });

  it('text ops run through the installed font and require one', () => {
    const renderer = new Rop2Renderer();
    const list = { ops: [opTextLine('A', 0, 0)] };
    assert.throws(() => renderer.executeDrawList(list), /requires a font/);
    renderer.setFont({ glyphForChar: () => null });
    const res = renderer.executeDrawList(list);
    assert.equal(res.executed, 1);
    let painted = 0;
    for (let i = 0; i < renderer.fb.words.length; i += 1) {
      if (renderer.fb.words[i] !== 0) painted += 1;
    }
    assert.ok(painted > 0, 'fallback glyph box painted words');
  });

  it('renderDrawList presents unless present === false', () => {
    const renderer = new Rop2Renderer();
    const presenter = {
      fbSeen: [],
      presentFb(fb) {
        this.fbSeen.push(fb);
        return true;
      },
    };
    assert.equal(renderer.installPresentation(presenter), true);
    assert.equal(renderer.presentation, presenter);
    const list = { ops: [opFillRect565(0, 0, 1, 1, 0xffff)] };
    const res = renderer.renderDrawList(list);
    assert.equal(res.executed, 1, 'renderDrawList returns the execute result');
    assert.equal(renderer.lastDrawList, list);
    assert.equal(presenter.fbSeen.length, 1, 'present() called by default');
    assert.equal(presenter.fbSeen[0], renderer.fb, 'presenter received the live fb');
    renderer.renderDrawList(list, { present: false });
    assert.equal(presenter.fbSeen.length, 1, 'present: false skips present()');
    renderer.renderDrawList(list, { present: true });
    assert.equal(presenter.fbSeen.length, 2, 'present: true presents');
    renderer.renderDrawList(list, {});
    assert.equal(presenter.fbSeen.length, 3, 'empty opts presents');
    assert.equal(renderer.present(), true, 'present() delegates to presentFb');
    assert.equal(presenter.fbSeen.length, 4);
  });
});

describe('rop2-draw-list: schema and spriteFrameToDrawList', () => {
  it('ROP2_DRAW_LIST_SCHEMA is rop2-draw-list/1', () => {
    assert.equal(ROP2_DRAW_LIST_SCHEMA, 'rop2-draw-list/1');
  });

  it('plain parts become unflipped blits resolved through images[child]', () => {
    const surfA = fakeImg('a');
    const surfB = fakeImg('b');
    const frame = {
      parts: [{ op: 'drawImage', child: 0, left: 1, top: 2, alpha255: 200 }],
    };
    const result = spriteFrameToDrawList(frame, [surfA, surfB]);
    assert.ok(Object.isFrozen(result), 'envelope frozen');
    assert.ok(Object.isFrozen(result.ops), 'ops frozen');
    assert.ok(Object.isFrozen(result.wideParts), 'wideParts frozen');
    assert.equal(result.ops.length, 1);
    assert.equal(result.wideParts.length, 0);
    const op = result.ops[0];
    assert.equal(op.op, 'blit');
    assert.equal(op.image, surfA);
    assert.equal(op.x, 1);
    assert.equal(op.y, 2);
    assert.equal(op.flipH, false);
    assert.equal(op.flipV, false);
    assert.equal(op.alpha, 200);
    assert.equal(op.sx, 0);
    assert.equal(op.sw, null);
  });

  it('mirror mode 4 is flipV and mirror mode 8 is flipH', () => {
    const surf = fakeImg('s');
    const frame = {
      parts: [
        { op: 'drawImageMirror', mode: 4, child: 0, left: 3, top: 4 },
        { op: 'drawImageMirror', mode: 8, child: 0, left: 5, top: 6, alpha255: 128 },
      ],
    };
    const result = spriteFrameToDrawList(frame, [surf]);
    assert.equal(result.ops.length, 2);
    assert.equal(result.ops[0].image, surf);
    assert.equal(result.ops[0].flipV, true, 'mode 4 flips vertically');
    assert.equal(result.ops[0].flipH, false);
    assert.equal(result.ops[0].alpha, 255, 'alpha defaults to 255');
    assert.equal(result.ops[1].flipH, true, 'mode 8 flips horizontally');
    assert.equal(result.ops[1].flipV, false);
    assert.equal(result.ops[1].alpha, 128);
    assert.equal(result.ops[1].x, 5);
    assert.equal(result.ops[1].y, 6);
  });

  it('wide parts (drawEffect / wide flag) separate into wideParts, not ops', () => {
    const surf = fakeImg('s');
    const effect = { op: 'drawEffect', child: 0, left: 0, top: 0 };
    const flagged = { op: 'drawImage', wide: true, child: 0, left: 1, top: 1 };
    const plain = { op: 'drawImage', child: 0, left: 2, top: 2 };
    const result = spriteFrameToDrawList({ parts: [effect, plain, flagged] }, [surf]);
    assert.equal(result.ops.length, 1, 'only the plain part becomes an op');
    assert.equal(result.ops[0].x, 2);
    assert.equal(result.wideParts.length, 2);
    assert.equal(result.wideParts[0], effect, 'wideParts keep part identity');
    assert.equal(result.wideParts[1], flagged);
  });

  it('unresolved parts emit nothing; bad frames yield empty frozen lists', () => {
    const surf = fakeImg('s');
    const frame = {
      parts: [
        { op: 'drawImage', left: 9, top: 9 },
        { op: 'drawImage', surface: surf },
        null,
        'junk',
        { op: 'drawImage', child: 0, left: 7, top: 8 },
      ],
    };
    const result = spriteFrameToDrawList(frame, [surf]);
    assert.equal(result.ops.length, 1, 'only the positioned+surfaced part emits');
    assert.equal(result.ops[0].x, 7);
    assert.equal(result.ops[0].image, surf);
    const empty = spriteFrameToDrawList(null, []);
    assert.equal(empty.ops.length, 0);
    assert.equal(empty.wideParts.length, 0);
    assert.ok(Object.isFrozen(empty));
    assert.equal(spriteFrameToDrawList({ parts: 'nope' }, []).ops.length, 0);
  });
});

describe('rop2-draw-list: timerHudToDrawList', () => {
  it('cells become sub-rect blit ops with rounded coords', () => {
    const strip = fakeImg('strip', 40, 8);
    const ops = timerHudToDrawList([
      { srcX: 5, x: 10.6, y: 3.4, w: 7, h: 8, alpha255: 128 },
      { srcX: 20, x: 30, y: 3, w: 7, h: 8 },
    ], strip);
    assert.ok(Object.isFrozen(ops), 'ops array frozen');
    assert.equal(ops.length, 2);
    assert.equal(ops[0].op, 'blit');
    assert.equal(ops[0].image, strip);
    assert.equal(ops[0].x, 11, 'x rounds');
    assert.equal(ops[0].y, 3, 'y rounds');
    assert.equal(ops[0].sx, 5);
    assert.equal(ops[0].sy, 0);
    assert.equal(ops[0].sw, 7);
    assert.equal(ops[0].sh, 8);
    assert.equal(ops[0].alpha, 128);
    assert.equal(ops[1].sx, 20);
    assert.equal(ops[1].alpha, 255, 'alpha defaults to 255');
  });

  it('non-array cells yield an empty frozen list; null cells are skipped', () => {
    const strip = fakeImg('strip', 40, 8);
    const empty = timerHudToDrawList(null, strip);
    assert.ok(Object.isFrozen(empty));
    assert.equal(empty.length, 0);
    const one = timerHudToDrawList([null, { srcX: 1, x: 2, y: 3, w: 4, h: 8 }], strip);
    assert.equal(one.length, 1);
    assert.equal(one[0].sx, 1);
  });
});

describe('rop2-draw-list: plan translators', () => {
  it('titlePlanToDrawList expands composites and skips sprite/bogus draws', () => {
    const img = fakeImg('t', 10, 10);
    const spriteDraw = { kind: 'sprite', sprite: 'missing', x: 0, y: 0 };
    const plan = {
      draws: [
        { kind: 'clear', x: 0, y: 0, w: 240, h: 400, color: '#ff0000' },
        { kind: 'image', image: img, x: 100, y: 50 },
        { kind: 'text', text: 'HI', x: 5, y: 6 },
        { kind: 'alpha-rect', x: 1, y: 2, w: 3, h: 4, rgb: '#00ff00', alphaPct: 50 },
        { kind: 'line', x1: 10, y1: 8, x2: 6, y2: 12, color: '#0000ff' },
        { kind: 'popup-frame', x: 10, y: 20, w: 100, h: 50 },
        { kind: 'round-frame', x: 0, y: 0, w: 20, h: 10 },
        { kind: 'sel-rect', x: 4, y: 4, w: 30, h: 8 },
        spriteDraw,
        { kind: 'bogus', x: 1 },
      ],
    };
    const list = titlePlanToDrawList(plan, {});
    assert.equal(list.schema, 'rop2-draw-list/1');
    assert.ok(Object.isFrozen(list), 'envelope frozen');
    assert.ok(Object.isFrozen(list.ops), 'ops frozen');
    assert.ok(Object.isFrozen(list.skipped), 'skipped frozen');
    assert.equal(list.ops.length, 22, '1+1+1+1+1+7+5+5 ops');
    assert.equal(list.skipped.length, 2);
    assert.equal(list.skipped[0].kind, 'sprite', 'sprite without assets is skipped');
    assert.notEqual(list.skipped[0], spriteDraw, 'skipped entries are copies');
    assert.equal(list.skipped[1].kind, 'bogus');
    assert.equal(list.ops[0].op, 'fillRect565');
    assert.equal(list.ops[0].word, 0xf800, 'clear #ff0000 packs to 0xf800');
    assert.equal(list.ops[0].w, 240);
    assert.equal(list.ops[1].op, 'blit');
    assert.equal(list.ops[1].image, img);
    assert.equal(list.ops[1].x, 100, 'anchor 9 keeps x');
    assert.equal(list.ops[1].y, 50);
    assert.equal(list.ops[1].alpha, 255);
    assert.equal(list.ops[2].op, 'textLine');
    assert.equal(list.ops[2].text, 'HI');
    assert.equal(list.ops[2].x, 5);
    assert.equal(list.ops[2].align, 'left');
    assert.equal(list.ops[3].op, 'fillAlphaRect');
    assert.equal(list.ops[3].alpha, pctToAlphaByte(50));
    assert.deepEqual([...list.ops[3].color], [0, 255, 0]);
    assert.equal(list.ops[4].op, 'fillRect565');
    assert.equal(list.ops[4].x, 6, 'line box takes min x');
    assert.equal(list.ops[4].y, 8, 'line box takes min y');
    assert.equal(list.ops[4].w, 5);
    assert.equal(list.ops[4].h, 5);
    assert.equal(list.ops[4].word, 0x001f, 'line #0000ff packs to 0x001f');
    assert.equal(list.ops[5].x, 10, 'popup band 0 at frame x');
    assert.equal(list.ops[5].y, 20);
    assert.equal(list.ops[5].w, 100);
    assert.equal(list.ops[5].h, 1);
    assert.equal(list.ops[12].y, 0, 'round-frame top edge at y');
    assert.equal(list.ops[17].x, 7, 'sel-rect first bar inset by 3');
    assert.equal(list.ops[17].y, 4);
    assert.equal(list.ops[17].w, 24);
  });

  it('titlePlanToDrawList also accepts a bare draws array', () => {
    const list = titlePlanToDrawList(
      [{ kind: 'clear', x: 0, y: 0, w: 4, h: 4, color: '#0000ff' }],
      {},
    );
    assert.equal(list.ops.length, 1);
    assert.equal(list.ops[0].word, 0x001f);
    assert.equal(list.skipped.length, 0);
  });

  it('acquisitionPlanToDrawList expands popup-frame, icon, and text', () => {
    const img = fakeImg('i', 12, 12);
    const mystery = { kind: 'mystery', foo: 1 };
    const list = acquisitionPlanToDrawList({
      draws: [
        { kind: 'popup-frame', x: 10, y: 20, w: 100, h: 50 },
        { kind: 'icon', image: img, x: 30, y: 40, alpha: 200 },
        { kind: 'text', text: 'GET', x: 1, y: 2, mode: 'center' },
        mystery,
      ],
    }, {});
    assert.equal(list.schema, 'rop2-draw-list/1');
    assert.equal(list.ops.length, 9, '7 popup bands + icon + text');
    assert.equal(list.skipped.length, 1);
    assert.equal(list.skipped[0].kind, 'mystery');
    assert.notEqual(list.skipped[0], mystery, 'skipped entries are copies');
    assert.equal(list.ops[0].op, 'fillRect565');
    assert.equal(list.ops[0].x, 10);
    assert.equal(list.ops[0].y, 20);
    assert.equal(list.ops[0].h, 1);
    assert.equal(list.ops[7].op, 'blit');
    assert.equal(list.ops[7].image, img);
    assert.equal(list.ops[7].x, 30);
    assert.equal(list.ops[7].alpha, 200);
    assert.equal(list.ops[8].op, 'textLine');
    assert.equal(list.ops[8].text, 'GET');
    assert.equal(list.ops[8].align, 'center', 'mode center maps to centered text');
  });

  it('selectPlanToDrawList handles rect, strip-cell, select-frame, and text', () => {
    const strip = fakeImg('strip', 40, 8);
    const assets = { banks: { STIMER: strip } };
    const list = selectPlanToDrawList({
      draws: [
        { kind: 'rect', x: 1, y: 2, w: 3, h: 4, color: '#ff0000' },
        { kind: 'rect', x: 5, y: 6, w: 7, h: 8, color: '#00ff00', alphaPct: 50 },
        { kind: 'strip-cell', x: 10, y: 11, srcX: 4, w: 9, h: 8 },
        { kind: 'strip-cell', x: 0, y: 0, bank: 'NOPE', srcX: 0, w: 9, h: 8 },
        { kind: 'select-frame', x: 20, y: 20, w: 40, h: 10 },
        { kind: 'text', text: 'SEL', x: 3, y: 4 },
      ],
    }, assets);
    assert.equal(list.schema, 'rop2-draw-list/1');
    assert.equal(list.ops.length, 9, 'rect + rect + strip + 5 frame bars + text');
    assert.equal(list.skipped.length, 1, 'strip-cell with a missing bank is skipped');
    assert.equal(list.skipped[0].kind, 'strip-cell');
    assert.equal(list.ops[0].op, 'fillRect565');
    assert.equal(list.ops[0].word, 0xf800);
    assert.equal(list.ops[1].op, 'fillAlphaRect', 'alphaPct rect uses the alpha fill');
    assert.equal(list.ops[1].alpha, pctToAlphaByte(50));
    assert.deepEqual([...list.ops[1].color], [0, 255, 0]);
    assert.equal(list.ops[2].op, 'blit');
    assert.equal(list.ops[2].image, strip);
    assert.equal(list.ops[2].sx, 4);
    assert.equal(list.ops[2].sy, 0);
    assert.equal(list.ops[2].sw, 9);
    assert.equal(list.ops[2].sh, 8);
    assert.equal(list.ops[3].x, 23, 'select-frame first bar inset by 3');
    assert.equal(list.ops[3].y, 20);
    assert.equal(list.ops[3].w, 34);
    assert.equal(list.ops[8].op, 'textLine');
    assert.equal(list.ops[8].text, 'SEL');
  });

  it('quickMenuPlanToDrawList handles tuple leaves and object draws', () => {
    const leaves = [
      ['color', 0x112233],
      ['arect', 1, 2, 3, 4, 50, '#112233'],
      ['selrect', 10, 10, 30, 8, 9, 1],
      ['map', 1, 2],
    ];
    const list = quickMenuPlanToDrawList(leaves, {});
    assert.equal(list.schema, 'rop2-draw-list/1');
    assert.equal(list.ops.length, 6, 'arect + 5 selrect bars; color leaf emits nothing');
    assert.equal(list.ops[0].op, 'fillAlphaRect');
    assert.equal(list.ops[0].x, 1);
    assert.equal(list.ops[0].y, 2);
    assert.equal(list.ops[0].w, 3);
    assert.equal(list.ops[0].h, 4);
    assert.equal(list.ops[0].alpha, pctToAlphaByte(50));
    assert.deepEqual([...list.ops[0].color], [0x11, 0x22, 0x33]);
    assert.equal(list.ops[1].x, 13, 'selrect first bar inset by 3');
    assert.equal(list.ops[1].y, 10);
    assert.equal(list.ops[1].w, 24);
    assert.equal(list.skipped.length, 1, 'host-only tuple lands in skipped');
    assert.ok(Array.isArray(list.skipped[0]), 'tuple skip keeps the array shape');
    assert.equal(list.skipped[0][0], 'map');
    assert.notEqual(list.skipped[0], leaves[3], 'skipped tuples are copies');
    const objects = quickMenuPlanToDrawList({
      draws: [
        { kind: 'rect', x: 1, y: 1, w: 2, h: 2, color: '#0000ff' },
        { kind: 'bogus' },
      ],
    }, {});
    assert.equal(objects.ops.length, 1);
    assert.equal(objects.ops[0].op, 'fillRect565');
    assert.equal(objects.ops[0].word, 0x001f);
    assert.equal(objects.skipped.length, 1);
    assert.equal(objects.skipped[0].kind, 'bogus');
  });
});

describe('diffDrawLists', () => {
  it('reports an exact match for identical ops (images compare by id)', () => {
    const imgA = fakeImg('same-id');
    const imgB = fakeImg('same-id');
    const expected = { ops: [opFillRect565(0, 0, 2, 2, 0xf800), opBlit(imgA, 1, 2)] };
    const actual = { ops: [opFillRect565(0, 0, 2, 2, 0xf800), opBlit(imgB, 1, 2)] };
    const res = diffDrawLists(expected, actual);
    assert.equal(res.equal, true);
    assert.equal(res.firstDiff, null);
    assert.equal(res.diffs.length, 0);
    assert.equal(res.expectedCount, 2);
    assert.equal(res.actualCount, 2);
    assert.equal(diffDrawLists(expected.ops, actual.ops).equal, true, 'bare arrays compare too');
    assert.equal(diffDrawLists(expected, expected).equal, true, 'self-compare matches');
  });

  it('pinpoints the first field mismatch', () => {
    const img = fakeImg('i');
    const expected = { ops: [opFillRect565(0, 0, 2, 2, 0xf800), opBlit(img, 1, 2)] };
    const actual = { ops: [opFillRect565(0, 0, 2, 2, 0xf800), opBlit(img, 9, 2)] };
    const res = diffDrawLists(expected, actual);
    assert.equal(res.equal, false);
    assert.equal(res.firstDiff.index, 1);
    assert.equal(res.firstDiff.kind, 'field');
    assert.equal(res.firstDiff.field, 'x');
    assert.equal(res.firstDiff.expected, 1);
    assert.equal(res.firstDiff.actual, 9);
  });

  it('detects op-kind and length mismatches', () => {
    const fill = opFillRect565(0, 0, 2, 2, 0xf800);
    const res = diffDrawLists({ ops: [fill] }, { ops: [opTextLine('X', 0, 0)] });
    assert.equal(res.equal, false);
    assert.equal(res.firstDiff.kind, 'op', 'op-kind mismatch reports kind op');
    assert.equal(res.firstDiff.field, 'op');
    assert.equal(res.firstDiff.expected, 'fillRect565');
    assert.equal(res.firstDiff.actual, 'textLine');
    const two = { ops: [fill, fill] };
    const shorter = diffDrawLists(two, { ops: [fill] });
    assert.equal(shorter.equal, false);
    assert.equal(shorter.firstDiff.kind, 'length');
    assert.equal(shorter.expectedCount, 2);
    assert.equal(shorter.actualCount, 1);
  });
});

describe('render barrel (index.js)', () => {
  it('re-exports the draw helpers, renderer, and fb surface', () => {
    assert.equal(typeof renderBarrel.hasFbBlit, 'function');
    assert.equal(typeof renderBarrel.blitRop2Image, 'function');
    assert.equal(typeof renderBarrel.blitRop2SpritePart, 'function');
    assert.equal(typeof renderBarrel.fillRop2Rect, 'function');
    assert.equal(typeof renderBarrel.Rop2Renderer, 'function');
    assert.equal(typeof renderBarrel.Rop2Fb565, 'function');
    assert.equal(typeof renderBarrel.createRop2Fb565ContextShim, 'function');
    assert.equal(typeof renderBarrel.createRop2FbPresenter, 'function');
    assert.equal(typeof renderBarrel.diffDrawLists, 'function');
    assert.equal(typeof renderBarrel.executeDrawList, 'function');
    assert.equal(renderBarrel.ROP2_FB_WIDTH, ROP2_FB_WIDTH);
    assert.equal(renderBarrel.ROP2_FB_HEIGHT, ROP2_FB_HEIGHT);
  });
});
