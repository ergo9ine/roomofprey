import test from 'node:test';
import assert from 'node:assert/strict';
import { paintNativeAlphaRect } from '../src/render/native-alpha.js';
import { COLORS, nativeAlpha565, rgb565 } from '../tools/rop-audit/rop1-alpha-cpu-audit.mjs';

test('native alpha matches independently ARM-verified RGB565 formula at every alpha and calibration color', () => {
  for (const [dst, src] of COLORS) for (let alpha = 0; alpha < 256; alpha++) {
    let pixel = new Uint8ClampedArray([...dst, 255]);
    const ctx = { canvas: { width: 1, height: 1 },
      getImageData() { return { data: pixel }; }, putImageData(image) { pixel = image.data; } };
    paintNativeAlphaRect(ctx, { x: 0, y: 0, w: 1, h: 1 }, alpha, src);
    assert.equal(rgb565(pixel), nativeAlpha565(dst, src, alpha));
    assert.equal(pixel[3], 255);
  }
});

test('native black alpha150 truncates unpacked RGB565 channels rather than using Canvas source-over', () => {
  const pixel = new Uint8ClampedArray([255, 255, 255, 255]);
  const ctx = { canvas: { width: 1, height: 1 }, getImageData() { return { data: pixel }; }, putImageData() {} };
  paintNativeAlphaRect(ctx, { x: 0, y: 0, w: 1, h: 1 }, 150);
  assert.deepEqual([...pixel], [96, 100, 96, 255]);
});

test('native alpha clips explicit rectangle to framebuffer bounds; empty/zero-alpha rectangles do not read pixels', () => {
  const calls = [], ctx = { canvas: { width: 4, height: 5 },
    getImageData(...rect) { calls.push(rect); return { data: new Uint8ClampedArray(rect[2] * rect[3] * 4) }; },
    putImageData(image, x, y) { calls.push([x, y, image.data.length]); } };
  paintNativeAlphaRect(ctx, { x: -2, y: 3, w: 5, h: 7 }, 150);
  assert.deepEqual(calls, [[0, 3, 3, 2], [0, 3, 24]]);
  calls.length = 0;
  paintNativeAlphaRect(ctx, { x: 0, y: 0, w: 4, h: 5 }, 0);
  paintNativeAlphaRect(ctx, { x: 5, y: 0, w: 4, h: 5 }, 150);
  assert.deepEqual(calls, []);
});
