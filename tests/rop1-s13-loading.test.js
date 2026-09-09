import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createS14Browser } from './helpers/rop1-s14-browser.js';

let browser;
before(async () => { browser = await createS14Browser(); });
after(async () => { await browser?.close(); });

// LoadFrame_Process 0x4d7ec calls MiniGame_LoadRes synchronously. ID0's
// loads at 0x562f8/0x5633c and ID1's at 0x563e0/0x56434 precede Initialize
// 0x56270 and Finalize's callback installation at 0x4d69c.
for (const id of [0, 1]) {
  test(`S13-14: ID${id} discards cold-load keys and touches until the complete initial picture`, async () => {
    const game = await browser.game(id, { holdImages: true });
    try {
      const { page } = game;
      await page.keyboard.down('Enter');
      await page.mouse.move(90, 151); await page.mouse.down();
      assert.equal(await page.evaluate(() => window.s14.frame().popup), 0);
      assert.equal(await page.evaluate(() => window.s14.frameCount), 0);
      assert.deepEqual(await page.evaluate(() => window.s14.events.filter(e => e.kind === 'pause' && !e.paused)), []);
      game.release(); await page.waitForLoadState('networkidle');
      assert.equal(await page.evaluate(() => window.s14.handle.controller.ready), true);
      assert.ok(await page.evaluate(() => window.s14.pictureDraws > 0));
      assert.ok(await page.evaluate(() => window.s14.popupGlyphs > 0));
      await page.mouse.up(); await page.keyboard.up('Enter');
      assert.equal(await page.evaluate(() => window.s14.frame().popup), 0, 'loading presses cannot leak into the ready frame');
      await page.keyboard.down('Enter');
      assert.equal(await page.evaluate(() => window.s14.frame().popup), -1);
      await page.keyboard.up('Enter');
      await page.mouse.move(90, 151); await page.mouse.down();
      const snapshot = await page.evaluate(() => window.s14.frame(window.s14.time + 500));
      if (id === 0) assert.equal(snapshot.counters[0], 1);
      else assert.equal(snapshot.heat[0], 500);
      await page.mouse.up();
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  });

  for (const record of [id === 0 ? 'i/_IMG_M_0_01' : 'i/_IMG_M_1_06', 'p/_IMG_G_UI', 'p/RMGC']) {
    test(`S13-14: ID${id} waits for required ${record}`, async () => {
      const game = await browser.game(id, { holdRecord: record });
      try {
        await game.page.keyboard.down('Enter');
        assert.equal(await game.page.evaluate(() => window.s14.frame().popup), 0);
        assert.equal(await game.page.evaluate(() => window.s14.frameCount), 0);
        game.release(); await game.page.waitForLoadState('networkidle');
        await game.page.keyboard.up('Enter');
        assert.equal(await game.page.evaluate(() => window.s14.frame().popup), 0);
        await game.page.keyboard.down('Enter');
        assert.equal(await game.page.evaluate(() => window.s14.frame().popup), -1);
        await game.page.keyboard.up('Enter');
        assert.deepEqual(game.errors, []);
      } finally { await game.close(); }
    });
  }

  test(`S13-14: ID${id} waits for the timer strip and cannot restart after destruction`, async () => {
    const game = await browser.game(id, { holdTimer: true });
    try {
      await game.page.keyboard.down('Enter');
      assert.equal(await game.page.evaluate(() => window.s14.frame().popup), 0);
      assert.equal(await game.page.evaluate(() => window.s14.frameCount), 0);
      await game.page.evaluate(() => window.s14.handle.destroy());
      await game.page.evaluate(() => window.s14.releaseTimer());
      assert.equal(await game.page.evaluate(() => window.s14.frameCount), 0);
      assert.deepEqual(await game.page.evaluate(() => window.s14.events.filter(e => e.kind === 'pause' && !e.paused)), []);
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  });
}
