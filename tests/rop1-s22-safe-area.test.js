import test from 'node:test';
import assert from 'node:assert/strict';
import { inputBrowser } from './helpers/rop1-s22-browser.js';

// Host geometry helper 0x1a9e64..0x1a9ea4 fits the whole 240x400
// frame at min(W/240,H/400) and centers it. MainActivity.onCreate
// dex:0x3d9e0..0x3da0e supplies the full available surface. Browser
// safe-area padding must therefore be removed from available W/H first.
test('S22-10 the full frame and softkeys fit inside the safe-area content box', async () => {
  await inputBrowser(async (page, errors) => {
    const cdp = await page.context().newCDPSession(page);
    for (const [width, height, top, right, bottom, left] of [
      [240, 400, 44, 0, 34, 0], [400, 240, 0, 44, 0, 34],
      [360, 640, 44, 12, 34, 20], [800, 400, 30, 25, 18, 40],
      [360, 640, 0, 0, 0, 0], [240, 400, 0, 0, 0, 0],
    ]) {
      await page.setViewportSize({ width, height });
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, right, bottom, left } });
      const rect = await page.evaluate(() => ({
        ...document.querySelector('.frame-wrap').getBoundingClientRect().toJSON(),
        scrollHeight: document.documentElement.scrollHeight,
        scrollWidth: document.documentElement.scrollWidth,
      }));
      const scale = Math.min((width - left - right) / 240, (height - top - bottom) / 400);
      // S22-01: the APK's FCVTZU draw offset is an integer, and the port now
      // places the frame on that same truncated integer margin touch uses
      // (B85 shared margin), so center on the truncated spare.
      const cw = width - left - right, ch = height - top - bottom;
      const expected = { width: 240 * scale, height: 400 * scale,
        x: left + Math.trunc((cw - 240 * scale) / 2), y: top + Math.trunc((ch - 400 * scale) / 2) };
      for (const key of ['x', 'y', 'width', 'height']) {
        assert.ok(Math.abs(rect[key] - expected[key]) <= 1 / 32,
          `${width}x${height} ${key}: ${rect[key]} versus ${expected[key]} (CSS subpixel precision)`);
      }
      assert.ok(rect.y + (398 / 400) * rect.height <= height - bottom, 'bottom softkey row stays visible');
      assert.equal(rect.scrollHeight, height);
      assert.equal(rect.scrollWidth, width);
    }
    assert.deepEqual(errors, []);
  });
});
