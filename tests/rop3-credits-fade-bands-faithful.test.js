import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createRoP3CreditsState,
  describeRoP3CreditsDraw,
  paintRoP3CreditsPlan,
} from '../src/render/rop3/credits.js';

// Native EventMgr_drawStaff @ 0x46150:
// 0x46290-0x46304 draws 4 interleaved top/bottom black fade bands through
// DM_FillRectAlphaRGB @ 0x39260 (at 0x462b4 and 0x462f8).
// Top percentages: [100, 90, 80, 70] at y = [0, 26, 52, 78] (height 26).
// Bottom percentages: [50, 60, 70, 80] at y = [296, 322, 348, 374] (height 26).
//
// Native DM_FillRectAlphaRGB @ 0x39260 (format 1 branch 0x39418-0x39498):
// Unpacks stored 565 channels, weights with (255 - alpha), shifts and repacks into RGB565.
// For credits frame 200 (0-based, scrollY = -203), pixel (103, 101) with pre-band
// text RGB[196, 194, 185, 255] in band 3 (y=78, alpha 70%) evaluates to RGB565 word 0x39c6.
// Canvas 8-bit float alpha compositing produces RGBA[59, 58, 56, 255] which quantizes to 0x39c7.

test('credits fade bands use DM_FillRectAlphaRGB RGB565 blend (EventMgr_drawStaff 0x46150, DM_FillRectAlphaRGB 0x39260)', () => {
  const W = 240;
  const H = 400;
  const buf = new Uint8ClampedArray(W * H * 4);

  // Pixel (103, 101) sits in top band 3 (y=78..103, alpha 70%)
  const idx = (101 * W + 103) * 4;
  buf[idx] = 196;
  buf[idx + 1] = 194;
  buf[idx + 2] = 185;
  buf[idx + 3] = 255;

  let globalAlpha = 1;
  let fillStyle = '#000000';
  const ctx = {
    save() {},
    restore() {},
    set globalAlpha(v) { globalAlpha = v; },
    get globalAlpha() { return globalAlpha; },
    set fillStyle(v) { fillStyle = v; },
    get fillStyle() { return fillStyle; },
    fillRect(x, y, w, h) {
      if (globalAlpha < 1) {
        // Standard 8-bit browser canvas compositing with black
        for (let r = 0; r < h; r += 1) {
          for (let c = 0; c < w; c += 1) {
            const i = ((y + r) * W + (x + c)) * 4;
            buf[i] = Math.round(buf[i] * (1 - globalAlpha));
            buf[i + 1] = Math.round(buf[i + 1] * (1 - globalAlpha));
            buf[i + 2] = Math.round(buf[i + 2] * (1 - globalAlpha));
          }
        }
      }
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let r = 0; r < h; r += 1) {
        for (let c = 0; c < w; c += 1) {
          const si = ((y + r) * W + (x + c)) * 4;
          const di = (r * w + c) * 4;
          data[di] = buf[si];
          data[di + 1] = buf[si + 1];
          data[di + 2] = buf[si + 2];
          data[di + 3] = buf[si + 3];
        }
      }
      return { width: w, height: h, data };
    },
    putImageData({ width: w, height: h, data }, x, y) {
      for (let r = 0; r < h; r += 1) {
        for (let c = 0; c < w; c += 1) {
          const si = (r * w + c) * 4;
          const di = ((y + r) * W + (x + c)) * 4;
          buf[di] = data[si];
          buf[di + 1] = data[si + 1];
          buf[di + 2] = data[si + 2];
          buf[di + 3] = data[si + 3];
        }
      }
    },
  };

  const state = createRoP3CreditsState({ text: 'Line 0;Line 1', lineCount: 2 });
  state.scrollY = -203;
  state.frame = 200;
  const plan = describeRoP3CreditsDraw(state);
  const fontAssets = {
    font: {
      font: {},
      layout: () => ({
        pages: [{
          lines: [
            { text: 'Line 0', width: 20, lineIndex: 0 },
            { text: 'Line 1', width: 20, lineIndex: 1 },
          ],
        }],
      }),
      drawPage: () => {},
    },
  };

  paintRoP3CreditsPlan(ctx, plan, fontAssets);

  const r5 = buf[idx] >> 3;
  const g6 = buf[idx + 1] >> 2;
  const b5 = buf[idx + 2] >> 3;
  const rgb565 = (r5 << 11) | (g6 << 5) | b5;

  assert.equal(
    `0x${rgb565.toString(16)}`,
    '0x39c6',
    'credits fade band must blend through DM_FillRectAlphaRGB RGB565 integer math (0x39c6), not canvas float alpha (0x39c7)',
  );
});
