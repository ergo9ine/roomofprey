/**
 * Approved ROP1-B155 (S04-V01, round 18): the room-title floor badge is
 * right-anchored at x=60.
 *
 * Native evidence (libroomofprey1.arm32):
 * - EvetMgr_drawMapTitle 0x35dd0 draws the floor image through
 *   GM_DrawEffect at 0x35f44 with x = lcdG+0x4c >> 1 = 60 (0x35f28/0x35f38),
 *   y = bandY + 2 (0x35f40), anchor 0x21 (right+top, 0x35ef8/0x35f00),
 *   mode 5 and alpha 0xff.
 * - GM_CalcAnchorR 0x3fb08 turns that anchor into a centre point:
 *   *x = 60 - (w >> 1) (asr #1 at 0x3fb44), *y = y + (h >> 1) (0x3fc08).
 * - GM_DrawImageRotateClip 0x3fcf4 calls GM_CalcAnchorR (0x3fd8c) and then
 *   blits with anchor 0x12 (0x3fdfc/0x3fe00); GM_CalcAnchor 0x3faa4
 *   subtracts (w >> 1) again (0x3fabc) and (h >> 1) (0x3fafc), so the APK's
 *   left edge is 60 - 2*(w>>1): the 25px badges (p/RMFL2/3/4) end at x=61.
 * - The approved correction places every badge with its right edge at x=60
 *   (left = 60 - w), matching the evident right anchor. The APK deviation is
 *   the arithmetic halving at 0x3fb44.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Renderer } from '../src/render/renderer.js';

const LOGICAL_WIDTH = 240;
const LOGICAL_HEIGHT = 400;

function createRecordingCanvas() {
  const pixels = new Uint8ClampedArray(LOGICAL_WIDTH * LOGICAL_HEIGHT * 4);
  for (let p = 0; p < pixels.length; p += 4) pixels.set([30, 60, 90, 255], p);
  const draws = [];
  const ctx = {
    canvas: { width: LOGICAL_WIDTH, height: LOGICAL_HEIGHT },
    globalAlpha: 1,
    fillStyle: '#000',
    drawImage(source, x, y) {
      draws.push({ width: source.width, height: source.height, x, y });
      for (let row = 0; row < source.height; row += 1) {
        for (let col = 0; col < source.width; col += 1) {
          const dx = x + col, dy = y + row;
          if (dx < 0 || dy < 0 || dx >= LOGICAL_WIDTH || dy >= LOGICAL_HEIGHT) continue;
          pixels.set([255, 255, 255, 255], (dy * LOGICAL_WIDTH + dx) * 4);
        }
      }
    },
    fillRect(x, y, w, h) {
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
  return { canvas, ctx, draws, pixel: (x, y) => [...pixels.slice((y * LOGICAL_WIDTH + x) * 4, (y * LOGICAL_WIDTH + x) * 4 + 3)] };
}

// Sizes from public/assets/manifest.json: p/RMFL0/1 22x16, p/RMFL2 25x16,
// p/RMFL3/4 25x18, p/RMFL5 26x16.
const FLOOR_BADGES = [
  { floor: 0, width: 22, height: 16 },
  { floor: 1, width: 22, height: 16 },
  { floor: 2, width: 25, height: 16 },
  { floor: 3, width: 25, height: 18 },
  { floor: 4, width: 25, height: 18 },
  { floor: 5, width: 26, height: 16 },
];

test('Approved ROP1-B155: every room-title floor badge ends at x=60', async () => {
  for (const { floor, width, height } of FLOOR_BADGES) {
    // Decor phase counter 10: bandY = (400>>1) - 31 - 8 = 161, badge top 163.
    const view = createRecordingCanvas();
    const renderer = new Renderer(view.canvas);
    const status = await renderer.render({
      screen: 'scene',
      map: null,
      title: {
        counter: 10, nativeRgb565: true, showW: 240, showBottom: 348,
        floor, badgeImage: { width, height },
      },
    });
    assert.equal(status.status, 'painted');
    const left = 60 - width;
    assert.deepEqual(view.draws, [{ width, height, x: left, y: 163 }],
      `p/RMFL${floor} (${width}px) must be right-anchored at x=60`);
    assert.equal(left + width - 1, 59);
    assert.deepEqual(view.pixel(left, 163), [255, 255, 255], 'badge leftmost pixel');
    assert.deepEqual(view.pixel(59, 163), [255, 255, 255], 'badge rightmost pixel at x=59');
    assert.notDeepEqual(view.pixel(60, 163), [255, 255, 255], 'nothing painted at x=60');
  }
});

test('Approved ROP1-B155: odd-width badges no longer shift one pixel right', async () => {
  for (const counter of [3, 21]) {
    const view = createRecordingCanvas();
    const renderer = new Renderer(view.canvas);
    await renderer.render({
      screen: 'scene', map: null,
      title: {
        counter, nativeRgb565: true, showW: 240, showBottom: 348,
        floor: 2, badgeImage: { width: 25, height: 16 },
      },
    });
    assert.deepEqual(view.draws, [{ width: 25, height: 16, x: 35, y: 163 }],
      `counter ${counter} badge left edge must be 60-25`);
  }
});
