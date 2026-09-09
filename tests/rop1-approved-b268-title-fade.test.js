/**
 * Approved ROP1-B268 (S04-01, round 25): the room-title banner's floor badge
 * and left divider fade with the rest of the banner on its four fade frames.
 *
 * Native evidence (libroomofprey1.arm32):
 * - EvetMgr_drawMapTitle 0x35dd0 computes r8 = 50 on counters 3/21
 *   (0x35ea8), 150 on 4/20 (0x35ebc), 255 otherwise (0x35eb8) and calls
 *   DM_SetAlpha(r8) at 0x35ec4. The badge is drawn via GM_DrawEffect with a
 *   literal alpha 0xff from the caller's stack (0x35edc/0x35ee0) which
 *   tail-calls opaque GM_DrawImageRotateClip (0x40ad8), and the left divider
 *   (x=66) via DM_DrawLineRGB with literal RGB 0xa3 (0x35f4c..0x35f68); the
 *   right divider and room name follow r8. The port improves the badge to
 *   alpha a/255 and the native x66 divider to round(163*a/255) = 32/96.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Renderer, titleBannerPlan } from '../src/render/renderer.js';

const LOGICAL_WIDTH = 240;
const LOGICAL_HEIGHT = 400;

function createRecordingCanvas() {
  const pixels = new Uint8ClampedArray(LOGICAL_WIDTH * LOGICAL_HEIGHT * 4);
  for (let p = 0; p < pixels.length; p += 4) pixels.set([30, 60, 90, 255], p);
  const draws = [];
  const fills = [];
  const ctx = {
    canvas: { width: LOGICAL_WIDTH, height: LOGICAL_HEIGHT },
    globalAlpha: 1,
    fillStyle: '#000',
    drawImage(source, x, y) {
      draws.push({ width: source.width, height: source.height, x, y, alpha: ctx.globalAlpha });
      for (let row = 0; row < source.height; row += 1) {
        for (let col = 0; col < source.width; col += 1) {
          const dx = x + col, dy = y + row;
          if (dx < 0 || dy < 0 || dx >= LOGICAL_WIDTH || dy >= LOGICAL_HEIGHT) continue;
          pixels.set([255, 255, 255, 255], (dy * LOGICAL_WIDTH + dx) * 4);
        }
      }
    },
    fillRect(x, y, w, h) {
      fills.push({ x, y, w, h, style: ctx.fillStyle, alpha: ctx.globalAlpha });
      for (let row = Math.max(0, y); row < Math.min(LOGICAL_HEIGHT, y + h); row += 1) {
        for (let col = Math.max(0, x); col < Math.min(LOGICAL_WIDTH, x + w); col += 1) {
          pixels.set([0, 0, 0, 255], (row * LOGICAL_WIDTH + col) * 4);
        }
      }
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row += 1) {
        const source = ((y + row) * LOGICAL_WIDTH + x) * 4;
        data.set(pixels.subarray(source, source + w * 4), row * w * 4);
      }
      return { width: w, height: h, data };
    },
    putImageData(image, x, y) {
      for (let row = 0; row < image.height; row += 1) {
        const source = row * image.width * 4;
        pixels.set(image.data.subarray(source, source + image.width * 4),
          ((y + row) * LOGICAL_WIDTH + x) * 4);
      }
    },
  };
  const canvas = { width: LOGICAL_WIDTH, height: LOGICAL_HEIGHT, getContext: () => ctx };
  return { canvas, ctx, draws, fills };
}

test('Approved ROP1-B268: native plan scales the left divider, legacy keeps 163', () => {
  assert.equal(titleBannerPlan(21, 240, 348, 3, true).decor.gray, 'rgb(32,32,32)');
  assert.equal(titleBannerPlan(3, 240, 348, 3, true).decor.gray, 'rgb(32,32,32)');
  assert.equal(titleBannerPlan(20, 240, 348, 3, true).decor.gray, 'rgb(96,96,96)');
  assert.equal(titleBannerPlan(4, 240, 348, 3, true).decor.gray, 'rgb(96,96,96)');
  assert.equal(titleBannerPlan(19, 240, 348, 3, true).decor.gray, 'rgb(163,163,163)');
  assert.equal(titleBannerPlan(10, 240, 348, 3, true).decor.gray, 'rgb(163,163,163)');
  assert.equal(titleBannerPlan(5, 240, 348, 3, true).decor.gray, 'rgb(163,163,163)');
  // Legacy policy (other packs) stays opaque 163.
  assert.equal(titleBannerPlan(21, 240, 348, 3, false).decor.gray, 'rgb(163,163,163)');
  assert.equal(titleBannerPlan(20, 240, 348, 3, false).decor.gray, 'rgb(163,163,163)');
  const src = readFileSync('src/render/renderer.js', 'utf8');
  assert.match(src, /\/\/ Approved ROP1-B268 \(S04-01\):/);
});

test('Approved ROP1-B268: production paint fades badge alpha and left divider on fade frames', async () => {
  const cases = [
    { counter: 21, a: 50, gray: 'rgb(32,32,32)' },
    { counter: 20, a: 150, gray: 'rgb(96,96,96)' },
    { counter: 4, a: 150, gray: 'rgb(96,96,96)' },
    { counter: 3, a: 50, gray: 'rgb(32,32,32)' },
    { counter: 19, a: 255, gray: 'rgb(163,163,163)' },
    { counter: 10, a: 255, gray: 'rgb(163,163,163)' },
  ];
  for (const { counter, a, gray } of cases) {
    const view = createRecordingCanvas();
    const renderer = new Renderer(view.canvas);
    renderer.setFont({ drawLine() {} });
    const status = await renderer.render({
      screen: 'scene', map: null,
      title: { counter, nativeRgb565: true, showW: 240, showBottom: 348, floor: 3, text: 'X', badgeImage: { width: 25, height: 16 } },
    });
    assert.equal(status.status, 'painted');
    const badgeDraw = view.draws.find((d) => d.width === 25 && d.height === 16);
    assert.ok(badgeDraw, `counter ${counter}: badge draws`);
    assert.deepEqual([badgeDraw.x, badgeDraw.y], [35, 163], `counter ${counter}: badge position unchanged`);
    assert.equal(badgeDraw.alpha, a / 255, `counter ${counter}: badge alpha ${a}/255`);
    const left = view.fills.find((f) => f.x === 66 && f.y === 161 && f.w === 1);
    assert.ok(left, `counter ${counter}: left divider fills`);
    assert.equal(left.style, gray, `counter ${counter}: left divider ${gray}`);
    assert.equal(left.alpha, 1, `counter ${counter}: left divider opaque scaled grey`);
    const right = view.fills.find((f) => f.x === 77 && f.y === 172 && f.w === 1);
    assert.ok(right, `counter ${counter}: right divider fills`);
    assert.equal(right.style, `rgb(${a},${a},${a})`, `counter ${counter}: right divider unchanged`);
  }
  // Untouched fade-adjacent frames stay opaque (counters 22..5 except 21/20/4/3).
  for (const counter of [5, 6, 18]) {
    const view = createRecordingCanvas();
    const renderer = new Renderer(view.canvas);
    renderer.setFont({ drawLine() {} });
    await renderer.render({
      screen: 'scene', map: null,
      title: { counter, nativeRgb565: true, showW: 240, showBottom: 348, floor: 3, text: 'X', badgeImage: { width: 25, height: 16 } },
    });
    const badgeDraw = view.draws.find((d) => d.width === 25 && d.height === 16);
    assert.equal(badgeDraw.alpha, 1, `counter ${counter}: badge opaque`);
    const left = view.fills.find((f) => f.x === 66 && f.y === 161 && f.w === 1);
    assert.equal(left.style, 'rgb(163,163,163)', `counter ${counter}: left divider opaque`);
  }
});
