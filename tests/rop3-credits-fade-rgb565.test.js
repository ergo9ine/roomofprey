import test from 'node:test';
import assert from 'node:assert/strict';

import {
  describeRoP3CreditsDraw,
  createRoP3CreditsState,
  paintRoP3CreditsPlan,
} from '../src/render/rop3/credits.js';

// Native EventMgr_drawStaff @ 0x46150 (0x46280-0x46318):
// Paints eight fade bands using DM_FillRectAlphaRGB @ 0x39260 (top 100, 90, 80, 70
// and bottom 50, 60, 70, 80). LCD format 1 branches to the RGB565 leaf @ 0x39418-0x394b8,
// blending directly into the 16-bit framebuffer via integer channel arithmetic
// rather than standard floating-point Canvas alpha.
test('S17-01: credits fade bands blend via RGB565 DM_FillRectAlphaRGB (EventMgr_drawStaff 0x46150, DM_FillRectAlphaRGB 0x39260)', () => {
  const W = 240;
  const H = 400;
  const buffer = new Uint8ClampedArray(W * H * 4);
  // Fill framebuffer with white (RGB565 0xFFFF -> RGBA 255, 255, 255, 255)
  buffer.fill(255);

  let putImageDataCalls = 0;
  const fakeCtx = {
    canvas: { width: W, height: H },
    save() {},
    restore() {},
    fillRect() {},
    set fillStyle(_v) {},
    set globalAlpha(_v) {},
    getImageData(x, y, w, h) {
      const out = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row += 1) {
        const srcStart = ((y + row) * W + x) * 4;
        const srcEnd = srcStart + w * 4;
        out.set(buffer.subarray(srcStart, srcEnd), row * w * 4);
      }
      return { width: w, height: h, data: out };
    },
    putImageData(img, x, y) {
      putImageDataCalls += 1;
      for (let row = 0; row < img.height; row += 1) {
        const dstStart = ((y + row) * W + x) * 4;
        const srcStart = row * img.width * 4;
        buffer.set(img.data.subarray(srcStart, srcStart + img.width * 4), dstStart);
      }
    },
  };

  const fontAssets = {
    font: {
      font: {},
      layout: () => ({ pages: [{ lines: [{ text: 'Credit', width: 60, lineIndex: 0 }] }] }),
      drawPage() {},
    },
  };

  const state = createRoP3CreditsState({ text: 'Credit', lineCount: 1 });
  const plan = describeRoP3CreditsDraw(state);
  paintRoP3CreditsPlan(fakeCtx, plan, fontAssets);

  // 8 bands must be blended through dmFillRectAlphaRGB committing via putImageData
  assert.equal(putImageDataCalls, 8, 'all 8 fade bands must execute via 565 primitive with putImageData');

  // Verify RGB565 quantization on white background for the 80% black band at y=52..77:
  // Native integer math: pct 80 -> alpha = floor(80*255/100) = 204, inv = 51.
  // R5 = (51 * 248) >> 11 = 6 -> up5(6) = 49.
  // G6 = (51 * 252) >> 10 = 12 -> up6(12) = 48.
  // B5 = 6 -> up5(6) = 49.
  // Resulting pixel in 565 expanded RGBA is [49, 48, 49, 255].
  const idx = (55 * W + 100) * 4;
  assert.deepEqual(
    [buffer[idx], buffer[idx + 1], buffer[idx + 2]],
    [49, 48, 49],
    'band pixel must match native RGB565 integer blended channels [49, 48, 49]',
  );
});
