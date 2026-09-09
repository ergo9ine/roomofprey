// MiniGame_Render 0x54d88 (0x54dfc ID0 branch -> 0x54e0c..0x54e34) reads the
// same LCD height/width as room rendering and blits to the full 240x400 LCD
// context via MC_grpCopyFrameBuffer (0x5f49c). The wall minigame has one
// unified display/input transform without an independent aspect-ratio-fit canvas.
// MiniGame_checkTouchPoint 0x53040 (0x532a4..0x53338) divides (y-127) by 48
// at 0x53308, doubles the quotient at 0x53314, and stores the selected cell.
// Logical Y=175 is the top of row 1 (cell 2), and Y=223 is the top of row 2 (cell 4).
// FixedRenderGeometry.touchY (classes.dex:0x3c548) projects through the retained
// full-surface height/margin/scale. The wall stage and canvas must fill the same
// explicitly sized frame-wrap as other minigames at fractional DPR.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inputBrowser, startGame } from './helpers/rop1-s22-browser.js';

test('S21-V01: fractional DPR sizes the wall canvas to the full frame-wrap and keeps row boundaries', async () => {
  await inputBrowser(async (page, errors) => {
    await startGame(page);
    await page.evaluate(() => globalThis.s22.mountMini(0));
    await page.waitForFunction(() => {
      const st = globalThis.s22.state();
      return st.mini && st.miniReady && st.miniPresented && !st.busy;
    });

    // Dismiss instructions popup ('확인')
    await page.keyboard.press('5');
    await page.waitForFunction(() => {
      const st = globalThis.s22.state();
      return st.mini?.popup === -1 && !st.busy;
    });

    const geometry = await page.evaluate(() => {
      const fw = document.querySelector('.frame-wrap').getBoundingClientRect();
      const wall = document.querySelector('#panel-minigame .mg-wall').getBoundingClientRect();
      const stage = document.querySelector('#panel-minigame .mg-wall-stage').getBoundingClientRect();
      return {
        frameWrap: { width: fw.width, height: fw.height },
        wall: { width: wall.width, height: wall.height },
        stage: { width: stage.width, height: stage.height },
      };
    });

    // At DPR 1.3 and viewport 393x851, rounded buffer 511x1106 creates frame-wrap height 655.296875px.
    // The native wall canvas and stage must match frame-wrap height exactly (not 655px via aspect-ratio).
    assert.equal(geometry.wall.height, geometry.frameWrap.height,
      `wall canvas height (${geometry.wall.height}) must equal frame-wrap height (${geometry.frameWrap.height})`);
    assert.equal(geometry.stage.height, geometry.frameWrap.height,
      `wall stage height (${geometry.stage.height}) must equal frame-wrap height (${geometry.frameWrap.height})`);

    // A tap just below the native row 0/1 boundary (logical x=90, y=175.05 in the displayed wall image)
    // must hit row 1 cell 2, not fall into row 0 cell 0 due to an under-height canvas.
    const pointRow1 = await page.evaluate(() => {
      const wall = document.querySelector('#panel-minigame .mg-wall').getBoundingClientRect();
      return {
        x: wall.left + (90 / 240) * wall.width,
        y: wall.top + (175.05 / 400) * wall.height,
      };
    });
    await page.mouse.click(pointRow1.x, pointRow1.y);
    await page.waitForTimeout(200);

    const snapRow1 = await page.evaluate(() => globalThis.s22.state().mini);
    assert.equal(snapRow1.selected, 2, 'tap at visual y=175.05 must select cell 2 (row 1)');
    assert.deepEqual(snapRow1.counters, [0, 0, 1, 0, 0, 0], 'cell 2 counter increments');

    // A tap just below the native row 1/2 boundary (logical x=90, y=223.05 in the displayed wall image)
    // must hit row 2 cell 4, not fall into row 1 cell 2.
    const pointRow2 = await page.evaluate(() => {
      const wall = document.querySelector('#panel-minigame .mg-wall').getBoundingClientRect();
      return {
        x: wall.left + (90 / 240) * wall.width,
        y: wall.top + (223.05 / 400) * wall.height,
      };
    });
    await page.mouse.click(pointRow2.x, pointRow2.y);
    await page.waitForTimeout(200);

    const snapRow2 = await page.evaluate(() => globalThis.s22.state().mini);
    assert.equal(snapRow2.selected, 4, 'tap at visual y=223.05 must select cell 4 (row 2)');
    assert.deepEqual(snapRow2.counters, [0, 0, 1, 0, 1, 0], 'cell 4 counter increments');

    assert.deepEqual(errors, []);
  }, { viewport: { width: 393, height: 851 }, deviceScaleFactor: 1.3 });
});
