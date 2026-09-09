/** Scene overlay + camera-state effects: overlay RGB, title banner, map
 *  effects, focus spotlight, shake origin.
 *
 * Native evidence followed per case: EventMgr_drawAlpha 0x35844 +
 * EventMgr_setColor 0x35594 (overlay), EvetMgr_drawMapTitle 0x35dd0
 * (title band/lines/text), drawMap 0x4f71c families flash 0x4ff20..0x4ff9c
 * / blind 0x4fd24..0x4fdfc / cover 0x4fe00..0x50258, DM_MaskShape 0x346d4
 * spotlight radii (drawMap 0x4fbac..0x4fd20), Map_SetEffShake 0x4f560 +
 * procCamera state 4 0x50ee4..0x50f58 (shake origin). All expectations are
 * real geometry/behavior, never source strings.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { viewportGeometry, worldToScreen } from '../src/render/viewport.js';
import { overlayForSnapshot } from '../src/render/scene.js';
import { Renderer, focusRadiusFor, titleBannerPlan } from '../src/render/renderer.js';

const fakePaintCtx = () => {
  const fills = [];
  const ctx = {
    fills,
    canvas: { width: 240, height: 400 },
    getImageData(x, y, width, height) { return { width, height, data: new Uint8ClampedArray(width * height * 4).fill(255) }; },
    putImageData(image, x, y) { fills.push({ native: true, x, y, w: image.width, h: image.height, rgb: [...image.data.slice(0, 3)] }); },
    fillStyle: '#000',
    globalAlpha: 1,
    fillRect(x, y, w, h) {
      fills.push({ style: ctx.fillStyle, alpha: ctx.globalAlpha, x, y, w, h });
    },
  };
  return ctx;
};
const paintHost = () => {
  const ctx = fakePaintCtx();
  const host = Object.create(Renderer.prototype);
  host.ctx = ctx;
  return { host, ctx };
};

test('overlay is null at alpha<0 or >=255, else stored-RGB opacity', () => {
  assert.equal(overlayForSnapshot({ alpha: -1 }), null);
  assert.equal(overlayForSnapshot({ alpha: 255 }), null);
  assert.equal(overlayForSnapshot({ alpha: 300 }), null);
  assert.equal(overlayForSnapshot(null), null);
  assert.equal(overlayForSnapshot({}), null);
  assert.deepEqual(overlayForSnapshot({ alpha: 0, screenColor: { r: 0, g: 0, b: 0 } }), {
    color: 'rgb(0,0,0)', opacity: 1, storedAlpha: 0,
  });
  // Op-44 red fade color rides the fill (EventMgr_setColor 0x35594).
  assert.deepEqual(overlayForSnapshot({ alpha: 95, screenColor: { r: 160, g: 0, b: 0 } }), {
    color: 'rgb(160,0,0)', opacity: (255 - 95) / 255, storedAlpha: 95,
  });
  // Missing color falls back to black so the current snapshot keeps rendering.
  assert.equal(overlayForSnapshot({ alpha: 10 }).color, 'rgb(0,0,0)');
});

test('title band slides and fades per counter; decor only on 3..21', () => {
  // Entry frame 23: base y = 348-31, alpha 50, no decor.
  assert.deepEqual(titleBannerPlan(23, 240, 348), {
    counter: 23, bandY: 317, bandAlpha: 50, half: 120, decor: null,
  });
  // Frame 22 slides 4px up with alpha 130, still no decor.
  const slide = titleBannerPlan(22, 240, 348);
  assert.equal(slide.bandY, 313);
  assert.equal(slide.bandAlpha, 130);
  assert.equal(slide.decor, null);
  // Mid frame: held -8 offset, full decor in white.
  const mid = titleBannerPlan(10, 240, 348);
  assert.equal(mid.bandY, 309);
  assert.equal(mid.bandAlpha, 190);
  assert.deepEqual(mid.decor, {
    alpha: 255,
    gray: 'rgb(163,163,163)',
    fade: 'rgb(255,255,255)',
    line1: { x: 126, y0: 309, y1: 331 },
    line2: { x: 137, y0: 320, y1: 339 },
    text: { x: 146, y: 324 },
  });
  // Edge decor alphas 50 on 21/3, 150 on 20/4.
  assert.equal(titleBannerPlan(21, 240, 348).decor.alpha, 50);
  assert.equal(titleBannerPlan(3, 240, 348).decor.alpha, 50);
  assert.equal(titleBannerPlan(20, 240, 348).decor.alpha, 150);
  assert.equal(titleBannerPlan(4, 240, 348).decor.alpha, 150);
  // Exit frames slide out with no decor.
  assert.equal(titleBannerPlan(2, 240, 348).bandY, 317 - 12);
  assert.equal(titleBannerPlan(2, 240, 348).bandAlpha, 130);
  assert.equal(titleBannerPlan(1, 240, 348).bandY, 317 - 16);
  assert.equal(titleBannerPlan(1, 240, 348).bandAlpha, 50);
  // Counter 0 (final empty ack), null and out-of-range draw nothing.
  assert.equal(titleBannerPlan(0, 240, 348), null);
  assert.equal(titleBannerPlan(null, 240, 348), null);
  assert.equal(titleBannerPlan(24, 240, 348), null);
});

test('even-frame flash fills the map view by mode; odd frames skip', () => {
  const { host, ctx } = paintHost();
  host.paintMapEffect({ kind: 'flash', mode: 0, counter: 4, total: 10 });
  assert.equal(ctx.fills.length, 1);
  assert.deepEqual(ctx.fills[0], { style: '#000', alpha: 1, x: 0, y: 52, w: 240, h: 296 });
  const white = paintHost();
  white.host.paintMapEffect({ kind: 'flash', mode: 1, counter: 2, total: 10 });
  assert.equal(white.ctx.fills[0].style, '#fff');
  const red = paintHost();
  red.host.paintMapEffect({ kind: 'flash', mode: 2, counter: 0, total: 10 });
  assert.equal(red.ctx.fills[0].style, 'rgb(255,0,0)');
  const odd = paintHost();
  odd.host.paintMapEffect({ kind: 'flash', mode: 0, counter: 3, total: 10 });
  assert.equal(odd.ctx.fills.length, 0);
});

test('blind draws dph/20 stripes growing (20/type)*progress', () => {
  const { host, ctx } = paintHost();
  // type 2, progress 5 (total 20, counter 15): growth 50 -> clamped 20px.
  host.paintMapEffect({ kind: 'blind', type: 2, counter: 15, total: 20 });
  const stripes = Math.ceil(296 / 20);
  assert.equal(ctx.fills.length, stripes);
  for (const [i, fill] of ctx.fills.entries()) {
    assert.deepEqual([fill.x, fill.y, fill.w, fill.h], [0, 52 + i * 20, 240, Math.min(20, 296 - i * 20)]);
  }
  // Early progress: type 4, progress 1 -> 5px stripes.
  const early = paintHost();
  early.host.paintMapEffect({ kind: 'blind', type: 4, counter: 19, total: 20 });
  assert.ok(early.ctx.fills.length > 0);
  assert.equal(early.ctx.fills[0].h, 5);
  // Zero progress draws nothing.
  const none = paintHost();
  none.host.paintMapEffect({ kind: 'blind', type: 4, counter: 20, total: 20 });
  assert.equal(none.ctx.fills.length, 0);
});

// Approved ROP1-B156 (S04-V02): Map_SetEffCoverIn 0x4e8a8 divides span/type
// (296/10=29) and the APK's step*5 body stops at 145; the port spreads the
// same 10-frame timing proportionally (floor(296*5/10)=148) so the first
// cover-in frame covers the full span. loadResource 0x50918-0x50934 still
// fixes band thickness at showH/15 = 19px.
test('cover wipes directionally with a 200/140/80 soft edge', () => {
  // Top wipe in, half progress (total 10, counter 5): floor(296*5/10) = 148px body + 3 soft bands of 19px.
  const { host, ctx } = paintHost();
  host.paintMapEffect({ kind: 'coverIn', type: 10, speed: 1, counter: 5, total: 10 });
  assert.equal(ctx.fills.length, 4);
  assert.deepEqual([ctx.fills[0].x, ctx.fills[0].y, ctx.fills[0].w, ctx.fills[0].h], [0, 52, 240, 148]);
  assert.deepEqual(ctx.fills.slice(1).map((f) => f.rgb), [[48, 52, 48], [104, 112, 104], [168, 172, 168]]);
  // Original drawMap keeps all three bands at counter 0; the following
  // process tick removes the effect. No early zero-length-body return.
  const inFull = paintHost();
  inFull.host.paintMapEffect({ kind: 'coverIn', type: 10, speed: 3, counter: 0, total: 10 });
  assert.equal(inFull.ctx.fills.length, 3);
  assert.deepEqual(inFull.ctx.fills.map(f => [f.x, f.y, f.w, f.h]), [[0, 52, 19, 296], [19, 52, 19, 296], [38, 52, 19, 296]]);
  // Left wipe out at full cover covers the entire span (bands clamped at boundary).
  const outFull = paintHost();
  outFull.host.paintMapEffect({ kind: 'coverOut', type: 10, speed: 3, counter: 0, total: 10 });
  assert.equal(outFull.ctx.fills.length, 1);
  assert.deepEqual([outFull.ctx.fills[0].x, outFull.ctx.fills[0].y, outFull.ctx.fills[0].w, outFull.ctx.fills[0].h], [0, 52, 240, 296]);
  // Bottom wipe geometry runs along y (dir 2).
  const bottom = paintHost();
  bottom.host.paintMapEffect({ kind: 'coverIn', type: 10, speed: 2, counter: 5, total: 10 });
  assert.deepEqual([bottom.ctx.fills[0].x, bottom.ctx.fills[0].y, bottom.ctx.fills[0].w, bottom.ctx.fills[0].h], [0, 52 + 296 - 148, 240, 148]);
});

test('focus spotlight radii follow phase and counter', () => {
  assert.equal(focusRadiusFor({ phase: 'spot', counter: 0 }), 60);
  assert.equal(focusRadiusFor({ phase: 'cancel', counter: 5 }), 60);
  assert.equal(focusRadiusFor({ phase: 'cancel', counter: 1 }), 180);
  assert.equal(focusRadiusFor({ phase: 'hold', counter: 10 }), 260);
  assert.equal(focusRadiusFor({ phase: 'hold', counter: 0 }), 60);
  assert.equal(focusRadiusFor({ phase: 'move', counter: 0 }), null);
  assert.equal(focusRadiusFor(null), null);
});

test('shake {-3,2} shifts every worldToScreen draw origin by (-3,2)', () => {
  const still = viewportGeometry(275, 206, 17, 0);
  const shaken = viewportGeometry(275, 206, 17, 0);
  shaken.originX += -3;
  shaken.originY += 2;
  for (const [wx, wy] of [[0, 0], [80, 103], [274, 205]]) {
    const a = worldToScreen(wx, wy, still);
    const b = worldToScreen(wx, wy, shaken);
    assert.deepEqual([b.x - a.x, b.y - a.y], [-3, 2]);
  }
});
