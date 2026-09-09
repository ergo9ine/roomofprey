import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { paintSteamImageAlpha, createSteamVisual, steamVisualAdvanceAfterPaint } from '../src/minigames/steam.js';
import { readReviewedNative } from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';

function context(width, height, pixels) {
  const bytes = Uint8ClampedArray.from(pixels), calls = [];
  return { canvas: { width, height }, bytes, calls,
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row++) for (let col = 0; col < w; col++) {
        const start = ((y + row) * width + x + col) * 4;
        data.set(bytes.subarray(start, start + 4), (row * w + col) * 4);
      }
      calls.push(['get', x, y, w, h]); return { data, width: w, height: h };
    },
    putImageData(image, x, y) {
      for (let row = 0; row < image.height; row++) for (let col = 0; col < image.width; col++) {
        const start = (row * image.width + col) * 4;
        bytes.set(image.data.subarray(start, start + 4), ((y + row) * width + x + col) * 4);
      }
      calls.push(['put', x, y]);
    },
  };
}

test('original RGB565 alpha arithmetic is pinned to the reviewed ARM path', () => {
  const n = readReviewedNative(readFileSync(new URL('../.analysis/rop4/native/libroomofprey1.arm32', import.meta.url)));
  for (const [at, word] of [[0x33a48, 0xe264c0ff], [0x33a68, 0xe0080894],
    [0x33a7c, 0xe1a091c9], [0x33a88, 0xe1a02442], [0x33a98, 0xe1a082a8],
    [0x33aa0, 0xe2022b3e], [0x33aac, 0xe1827da7]]) {
    assert.equal(n.read(at, 4).readUInt32LE(), word);
  }
});

test('all three steam alphas truncate RGB565 source and destination before /256 blending', () => {
  for (const alpha of [40, 110, 180]) for (const src of [0, 7, 8, 63, 128, 247, 248, 255]) {
    for (const dst of [0, 3, 4, 65, 127, 200, 252, 255]) {
      const ctx = context(1, 1, [dst, dst, dst, 255]);
      paintSteamImageAlpha(ctx, { w: 1, h: 1, data: [src, src, src, 255] }, 0, 0, alpha);
      const quantized = bits => Math.floor((Math.floor(src / 2 ** bits) * 2 ** bits * alpha
        + Math.floor(dst / 2 ** bits) * 2 ** bits * (255 - alpha)) / 256 / 2 ** bits) * 2 ** bits;
      assert.deepEqual([...ctx.bytes], [quantized(3), quantized(2), quantized(3), 255]);
    }
  }
});

test('transparent PNG keys preserve destination and explicit clipping preserves outside pixels', () => {
  const original = [15, 29, 47, 255, 120, 160, 200, 255];
  const ctx = context(2, 1, original);
  paintSteamImageAlpha(ctx, { w: 3, h: 1, data: [20, 20, 20, 255, 255, 0, 255, 0, 200, 200, 200, 255] }, -1, 0, 40);
  assert.deepEqual([...ctx.bytes.slice(0, 4)], original.slice(0, 4));
  assert.deepEqual(ctx.calls, [['get', 0, 0, 2, 1], ['put', 0, 0]]);
  const before = [...ctx.bytes];
  paintSteamImageAlpha(ctx, { w: 1, h: 1, data: [255, 255, 255, 255] }, 2, 0, 180);
  paintSteamImageAlpha(ctx, { w: 1, h: 1, data: [255, 255, 255, 255] }, 0, 0, 0);
  assert.deepEqual([...ctx.bytes], before);
});

test('native tool cadence advances after every fourth render, not each input repaint', () => {
  let state = createSteamVisual();
  const states = [];
  for (let i = 0; i < 8; i++) {
    state = steamVisualAdvanceAfterPaint(state, state.toolFrame);
    states.push(state.toolFrame);
  }
  assert.deepEqual(states, [0, 0, 0, 1, 1, 1, 1, 2]);
});
