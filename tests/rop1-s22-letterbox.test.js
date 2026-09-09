import test from 'node:test';
import assert from 'node:assert/strict';
import { inputBrowser, back, startGame } from './helpers/rop1-s22-browser.js';

// FixedRenderGeometry.touchX/Y dex:0x3c4f8/0x3c548 clamps every
// GameSurface touch to 0..239/0..399. MiniGame_checkTouchPoint
// 0x53064..0x53088 checks popup before coordinates and delivers -5.
test('S22-07 letterbox DOWN reaches every mini popup through its frame queue', async () => {
  await inputBrowser(async (page, errors) => {
    await back(page);
    await page.waitForFunction(() => globalThis.s22.state().title?.view === 'main');
    await page.keyboard.press('ArrowDown');
    await startGame(page);
    for (const id of [0, 1, 2, 3, 4, 5, 6]) {
      await page.evaluate(id => globalThis.s22.mountMini(id), id);
      await page.waitForFunction(() => globalThis.s22.state().miniReady);
      const geometry = await page.evaluate(() => ({ main: document.querySelector('#game').getBoundingClientRect().toJSON(), mini: globalThis.s22.miniFrame() }));
      assert.equal(geometry.main.width, 0, 'room canvas is hidden during a mini');
      assert.deepEqual([geometry.mini.x, geometry.mini.y, geometry.mini.width, geometry.mini.height], [0, 20, 360, 600]);
      const immediate = await page.evaluate(() => {
        document.body.dispatchEvent(new PointerEvent('pointerdown', {
          pointerId: 71, pointerType: 'touch', isPrimary: true, button: 0,
          clientX: 180, clientY: 5, bubbles: true, cancelable: true,
        }));
        return globalThis.s22.state().mini.popup;
      });
      assert.equal(immediate, 0, 'DOWN queues input; the scheduled frame consumes it');
      await page.waitForFunction(() => globalThis.s22.state().mini?.popup === -1);
      await page.evaluate(() => document.body.dispatchEvent(new PointerEvent('pointerup', {
        pointerId: 71, pointerType: 'touch', isPrimary: true,
        clientX: 180, clientY: 5, bubbles: true,
      })));
      assert.equal(await page.evaluate(() => globalThis.s22.state().mini.result), null);
    }
    // Real pointer plumbing also admits a bottom margin and side margins
    // after a resize, using the new current frame instead of a cached rect.
    for (const [width, height, x, y] of [[360, 640, 180, 635], [720, 640, 5, 320], [720, 640, 715, 320]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => globalThis.s22.mountMini(3));
      await page.waitForFunction(() => globalThis.s22.state().miniReady);
      await page.mouse.click(x, y);
      await page.waitForFunction(() => globalThis.s22.state().mini?.popup === -1);
    }
    for (const [popup, outcome] of [[2, 'success'], [3, 'failure']]) {
      await page.evaluate(() => globalThis.s22.mountMini(3));
      await page.waitForFunction(() => globalThis.s22.state().miniReady);
      await page.evaluate(value => globalThis.s22.popup(value), popup);
      await page.mouse.click(5, 320);
      await page.waitForFunction(outcome => globalThis.s22.state().mini?.result?.outcome === outcome, outcome);
    }
    assert.deepEqual(errors, []);
  });
});
