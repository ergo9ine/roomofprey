import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createS14Browser } from './helpers/rop1-s14-browser.js';

let browser;
before(async () => { browser = await createS14Browser(); });
after(async () => { await browser?.close(); });

// Read the browser's COMPOSITED display, including CSS visibility. Reading
// just currentCanvas() would miss an incomplete canvas exposed by its host.
async function display(page) {
  const png = await page.screenshot();
  return page.evaluate(async bytes => {
    const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
    const canvas = new OffscreenCanvas(240, 400), ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0); image.close();
    const data = ctx.getImageData(0, 0, 240, 400).data;
    const actual = window.s14.handle.currentCanvas()?.getContext('2d').getImageData(0, 0, 240, 400).data;
    let nonBlack = 0, canvasDifferences = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] || data[i + 1] || data[i + 2] || data[i + 3] !== 255) nonBlack++;
      if (actual && data.subarray(i, i + 4).some((v, j) => v !== actual[i + j])) canvasDifferences++;
    }
    return { nonBlack, canvasDifferences, ready: window.s14.handle.controller.ready,
      busy: document.querySelector('.mg-root')?.getAttribute('aria-busy'),
      frames: window.s14.frameCount, popup: window.s14.snapshot().popup };
  }, [...png]);
}

// LoadFrame_Process 0x4d7ec completes MiniGame_LoadRes -> Initialize
// (0x56270) before Finalize installs mini callbacks at0x4d69c. timerCB
// 0x56894/0x56898/0x568c4 flushes only after Process and Render return.
// If loading is displayed, LoadFrame_Render0x4d598..0x4d5d0 fills the
// entire display black for loader8: no mini border, backdrop or sprites.
for (const id of [0, 1]) {
  test(`S13-03: ID${id} displays loader black until family, outer, arrow and timer art are complete`, async t => {
    const game = await browser.game(id, { holdImages: true, holdTimer: true });
    try {
      const pending = await display(game.page);
      t.diagnostic(`pending images ${JSON.stringify(pending)}`);
      assert.equal(pending.ready, false);
      assert.equal(pending.busy, 'true');
      assert.equal(pending.nonBlack, 0, 'resource-incomplete mini pixels must not reach the display');
      await game.page.keyboard.down('Enter');
      await game.page.evaluate(() => window.s14.frame());
      await game.page.keyboard.up('Enter');
      assert.equal(await game.page.evaluate(() => window.s14.snapshot().popup), 0);

      game.release();
      await game.page.waitForLoadState('networkidle');
      const timerPending = await display(game.page);
      t.diagnostic(`pending timer ${JSON.stringify(timerPending)}`);
      assert.equal(timerPending.ready, false);
      assert.equal(timerPending.nonBlack, 0, 'loaded family art must stay behind the loader while the strip is pending');

      await game.page.evaluate(() => window.s14.releaseTimer());
      await game.page.waitForFunction(() => window.s14.handle.controller.ready
        && document.querySelector('.mg-root').getAttribute('aria-busy') === 'false');
      const complete = await display(game.page);
      t.diagnostic(`complete ${JSON.stringify(complete)}`);
      assert.ok(complete.nonBlack > 10000, 'first published frame includes real shipped family art');
      assert.equal(complete.canvasDifferences, 0, 'the complete composed canvas is published at once');
      assert.equal(complete.frames, 0, 'art publication does not execute a gameplay frame');
      assert.equal(complete.popup, 0);
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  });

  test(`S13-03: ID${id} destroyed during LoadRes cannot publish from late resource promises`, async () => {
    const game = await browser.game(id, { holdImages: true });
    try {
      await game.page.evaluate(() => {
        window.s14.retiredRoot = document.querySelector('.mg-root');
        window.s14.handle.destroy();
      });
      game.release();
      await game.page.waitForLoadState('networkidle');
      assert.deepEqual(await game.page.evaluate(() => ({
        mounted: !!document.querySelector('.mg-root'),
        busy: window.s14.retiredRoot.getAttribute('aria-busy'),
        frames: window.s14.frameCount, destroyed: window.s14.handle.controller.destroyed,
      })), { mounted: false, busy: 'true', frames: 0, destroyed: true });
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  });
}

test('S13-03: legacy standalone presentation keeps its existing immediate loading fallback', async () => {
  const game = await browser.game(0, { native: false, holdImages: true });
  try {
    const pending = await display(game.page);
    assert.equal(pending.ready, true);
    assert.equal(pending.busy, null);
    assert.ok(pending.nonBlack > 0);
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});
