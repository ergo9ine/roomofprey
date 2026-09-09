import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createS14Browser } from './helpers/rop1-s14-browser.js';

let browser;
before(async () => { browser = await createS14Browser(); });
after(async () => { await browser?.close(); });

// MiniGame_SetPop(-1) 0x53888..0x538b8 does not resume the clock.
// Render paints the puzzle at 0x55284..0x55358, then resumes at 0x55090..
// 0x55094 immediately before GameFrame_drawTimer (tail branch 0x55038).
test('S14-12: puzzle resumes after its first active picture and before the timer readout', async () => {
  const game = await browser.game(2);
  try {
    const { page } = game;
    await page.evaluate(() => { window.s14.events.length = 0; window.s14.imageCost = 1; });
    await page.mouse.click(10, 120);
    await page.evaluate(() => window.s14.frame(2000));
    const events = await page.evaluate(() => window.s14.events);
    const images = events.filter(e => e.kind === 'image');
    assert.equal(images.length, 9, 'base plus eight nonempty tile draws');
    assert.deepEqual(images.map(e => e.time), [2000, 2001, 2002, 2003, 2004, 2005, 2006, 2007, 2008]);
    assert.deepEqual(events.filter(e => e.kind === 'pause'), [{ kind: 'pause', paused: false, time: 2009 }]);
    const resumedAt = events.findIndex(e => e.kind === 'pause');
    assert.equal(events[resumedAt - 1].kind, 'image');
    assert.equal(events[resumedAt + 1].kind, 'timer');
    assert.equal(events[resumedAt + 1].time, 2009);
    await page.evaluate(() => { window.s14.events.length = 0; window.s14.frame(); });
    assert.deepEqual(await page.evaluate(() => window.s14.events.filter(e => e.kind === 'pause')), []);
    await page.evaluate(() => { window.s14.events.length = 0; });
    await page.mouse.click(120, 246);
    await page.evaluate(() => window.s14.frame());
    assert.equal(await page.evaluate(() => window.s14.snapshot().popup), 3);
    const failure = await page.evaluate(() => window.s14.events);
    assert.equal(failure[0].kind, 'pause');
    assert.equal(failure[0].paused, true, 'failure still pauses before the result picture');
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});

// LoadFrame_Process 0x4d7ec runs MiniGame_LoadRes synchronously before
// Finalize 0x4d69c installs MiniGame_SetElementFunc. ID2 images load at
// 0x56444..0x56458 before Initialize 0x56270.
for (const id of [2, 3, 4, 5, 6]) {
  test(`S14-13: ID${id} cold artwork blocks input and gameplay frames`, async () => {
    const game = await browser.game(id, { holdImages: true });
    try {
      const { page } = game;
      await page.mouse.click(10, 120);
      await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(() => window.s14.frame().popup), 0, 'early input is discarded');
      assert.equal(await page.evaluate(() => window.s14.frameCount), 0, 'loader owns the frame');
      assert.deepEqual(await page.evaluate(() => window.s14.events.filter(e => e.kind === 'pause' && !e.paused)), []);
      game.release();
      await page.waitForLoadState('networkidle');
      assert.ok(await page.evaluate(() => window.s14.pictureDraws > 0), 'complete family painted before accepting input');
      assert.ok(await page.evaluate(() => window.s14.popupGlyphs > 0), 'decoded popup painted before accepting input');
      assert.equal(await page.evaluate(() => window.s14.frame().popup), 0, 'loading input cannot leak into the ready frame');
      await page.mouse.move(10, 120); await page.mouse.down();
      assert.equal(await page.evaluate(() => window.s14.frame().popup), -1);
      await page.mouse.up();
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  });
}

// MiniGame_LoadRes 0x56210..0x56238 selects only the current family:
// ID2 loads at 0x56444, IDs4/5/6 at 0x5623c, and ID3 at 0x56474.
// Only ID3's Render branch calls GMenuFrame_drawCancel (0x55720 ->
// 0x3acc0), so its c/RPT1 child9 cannot gate puzzle or lock readiness.
for (const id of [2, 4, 5, 6]) {
  test(`S14-13: ID${id} accepts input while unrelated slate cancel artwork is withheld`, async () => {
    const game = await browser.game(id, { holdRecord: 'c/RPT1' });
    try {
      const { page } = game;
      await page.waitForFunction(() => window.s14.pictureDraws > 0 && window.s14.popupGlyphs > 0);
      await page.waitForFunction(() => window.s14.handle.controller.ready, null, { timeout: 5000 });
      assert.equal(await page.evaluate(() => window.s14.snapshot().popup), 0);
      await page.mouse.move(10, 120); await page.mouse.down();
      assert.equal(await page.evaluate(() => window.s14.frame().popup), -1);
      assert.equal(await page.evaluate(() => window.s14.frameCount), 1);
      await page.mouse.up();
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  });
}

for (const [id, record] of [[2, 'mt/_IMG_M_20'], [2, 'p/_IMG_G_UI'], [2, 'p/RMGC'], [3, 'c/RPT1']]) {
  test(`S14-13: input waits for required ${record} artwork`, async () => {
    const game = await browser.game(id, { holdRecord: record });
    try {
      const { page } = game;
      await page.mouse.click(10, 120);
      assert.equal(await page.evaluate(() => window.s14.frame().popup), 0);
      assert.equal(await page.evaluate(() => window.s14.frameCount), 0);
      game.release();
      await page.waitForLoadState('networkidle');
      await page.mouse.click(10, 120);
      assert.equal(await page.evaluate(() => window.s14.frame().popup), -1);
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  });
}

test('S14-13: retiring a view while images load cannot restart its controller', async () => {
  const game = await browser.game(2, { holdImages: true });
  try {
    await game.page.evaluate(() => window.s14.handle.destroy());
    game.release();
    await game.page.waitForLoadState('networkidle');
    assert.equal(await game.page.evaluate(() => window.s14.frameCount), 0);
    assert.equal(await game.page.evaluate(() => window.s14.pictureDraws), 0);
    assert.deepEqual(await game.page.evaluate(() => window.s14.events.filter(e => e.kind === 'pause' && !e.paused)), []);
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});

test('S14-13: a press begun during loading cannot acknowledge on release after loading', async () => {
  for (const id of [2, 3, 4, 5, 6]) {
    const game = await browser.game(id, { holdImages: true });
    try {
      const { page } = game;
      await page.mouse.move(50, 10); await page.mouse.down();
      game.release(); await page.waitForLoadState('networkidle');
      await page.mouse.up();
      assert.equal(await page.evaluate(() => window.s14.frame().popup), 0, `ID${id} discarded loading press`);
      await page.mouse.click(50, 10);
      assert.equal(await page.evaluate(() => window.s14.frame().popup), -1, `ID${id} accepts a fresh press`);
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  }
});

test('S14-13: the timer strip joins the readiness boundary', async () => {
  const game = await browser.game(2, { holdTimer: true });
  try {
    const { page } = game;
    await page.mouse.click(10, 120);
    assert.equal(await page.evaluate(() => window.s14.frame().popup), 0);
    assert.equal(await page.evaluate(() => window.s14.frameCount), 0);
    await page.evaluate(() => window.s14.releaseTimer());
    await page.waitForFunction(() => window.s14.handle.controller.ready);
    assert.ok(await page.evaluate(() => window.s14.pictureDraws > 0));
    await page.mouse.click(10, 120);
    assert.equal(await page.evaluate(() => window.s14.frame().popup), -1);
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});

test('S14-13: finishing resource loading preserves an external pause', async () => {
  const game = await browser.game(3, { holdImages: true });
  try {
    const { page } = game;
    await page.evaluate(() => window.s14.handle.controller.setActive(false));
    game.release(); await page.waitForLoadState('networkidle');
    assert.equal(await page.evaluate(() => window.s14.handle.controller.active), false);
    assert.equal(await page.evaluate(() => window.s14.frameCount), 0);
    await page.mouse.click(10, 120);
    assert.equal(await page.evaluate(() => window.s14.snapshot().popup), 0);
    await page.evaluate(() => window.s14.handle.controller.setActive(true));
    await page.mouse.click(10, 120);
    assert.equal(await page.evaluate(() => window.s14.frame().popup), 0, 'first complete frame precedes input');
    await page.mouse.click(10, 120);
    assert.equal(await page.evaluate(() => window.s14.frame().popup), -1);
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});
