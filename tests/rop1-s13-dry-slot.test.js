import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createS14Browser } from './helpers/rop1-s14-browser.js';

let browser;
before(async () => { browser = await createS14Browser(); });
after(async () => { await browser?.close(); });

async function down(page, id, x, y, target = '.mg-frame') {
  await page.evaluate(({ id, x, y, target }) => {
    document.querySelector(target).dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true, pointerId: id, pointerType: 'touch', isPrimary: id === 1,
      clientX: x, clientY: y, button: 0, buttons: 1,
    }));
  }, { id, x, y, target });
}
async function up(page, id) {
  await page.evaluate(id => document.querySelector('.mg-frame').dispatchEvent(new PointerEvent('pointerup', {
    bubbles: true, pointerId: id, pointerType: 'touch', isPrimary: id === 1,
  })), id);
}
async function active(game) {
  await game.page.keyboard.down('Enter');
  await game.page.evaluate(() => window.s14.frame());
  await game.page.keyboard.up('Enter');
  assert.equal(await game.page.evaluate(() => window.s14.snapshot().popup), -1);
}

// MainFrame_setTouchPointTime 0x4e158..0x4e180 checks pendingX>0 before
// storing raw XY, even for an outside-picture DOWN. ID1 inside points
// consume immediately (0x4e1dc..0x4e208); outside points wait for Render's
// isTouchState/checkTouchPoint calls at 0x54d90/0x5503c, before KeyProc.
for (const target of ['.mg-frame', '.mg-cell']) {
  test(`S13-V01: outside DOWN blocks a second finger on ${target} until Render`, async () => {
    const game = await browser.game(1);
    try {
      const { page } = game;
      await active(game);
      await down(page, 1, 20, 50);
      await down(page, 2, 90, 151, target);
      assert.equal(await page.evaluate(() => window.s14.snapshot().holding), null);
      const first = await page.evaluate(() => window.s14.frame(window.s14.time + 500));
      assert.equal(first.heat[0], 0);
      assert.equal(first.holding, null);
      await up(page, 2);
      await down(page, 2, 90, 151, target);
      assert.equal(await page.evaluate(() => window.s14.snapshot().holding.index), 0);
      assert.equal(await page.evaluate(() => window.s14.frame(window.s14.time + 500).heat[0]), 500);
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  });
}

// MainFrame_setTouchReleaseTime 0x4e120 also consumes raw XY through
// checkTouchPoint, then KeyReleased 0x4e12c clears the synthesized key.
test('S13-V01: a delivered UP consumes outside XY before the next DOWN', async () => {
  const game = await browser.game(1);
  try {
    const { page } = game;
    await active(game);
    await down(page, 1, 20, 50); await up(page, 1);
    await down(page, 1, 90, 151);
    assert.equal(await page.evaluate(() => window.s14.snapshot().holding.index), 0);
    assert.equal(await page.evaluate(() => window.s14.frame(window.s14.time + 500).heat[0]), 500);
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});

// Approved ROP1-B20 (S06-07): queueNativeDryerPoint keeps pending X>=0.
// An inside DOWN still consumes immediately once that slot is free.
test('Approved ROP1-B20 (S06-07): X0 is not replaced and inside DOWNs consume immediately', async () => {
  const game = await browser.game(1);
  try {
    const { page } = game;
    await active(game);
    await down(page, 1, 0, 50); await down(page, 2, 90, 151);
    assert.equal(await page.evaluate(() => window.s14.snapshot().holding), null);
    await up(page, 2); await up(page, 1);
    await down(page, 1, 90, 151); await down(page, 2, 150, 151);
    assert.equal(await page.evaluate(() => window.s14.snapshot().selected), 1);
    assert.equal(await page.evaluate(() => window.s14.snapshot().holding.index), 1);
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});

// MainFrame_setTouchPointTime 0x4e140..0x4e1dc (MiniGame_isInPic 0x52c20 -> 0)
// keeps outside-picture XY queued until Render or UP. In native APK,
// MainFrame_setTouchReleaseTime 0x4e0c8..0x4e12c called MiniGame_checkTouchPoint
// 0x53064..0x53094 (synthesizing KeyPressed(-5)) and immediately cleared it via
// MiniGame_KeyReleased 0x53f20..0x53f60. Approved ROP1-B45 (S14-05) preserves an
// unconsumed popup key across UP for one Render (MiniGame_KeyProc 0x54084) while
// Approved ROP1-B42 (S13-R5-03) stamps no grace when no hold was active; a held
// outside DOWN still waits for Render to acknowledge the popup.
test('Approved ROP1-B45 (S14-05): an outside popup tap UP preserves ACK for Render while a held DOWN also waits for Render', async () => {
  const tapGame = await browser.game(1);
  try {
    const { page } = tapGame;
    await down(page, 1, 20, 50); await up(page, 1);
    assert.equal(await page.evaluate(() => window.s14.snapshot().popup), 0);
    const acked = await page.evaluate(() => window.s14.frame());
    assert.equal(acked.popup, -1);
    assert.equal(acked.holding, null);
    assert.deepEqual(acked.decayDelay, [0, 0, 0, 0, 0, 0]);
    assert.deepEqual(acked.releasedAt, [null, null, null, null, null, null]);
    const next = await page.evaluate(() => window.s14.frame(window.s14.time + 500));
    assert.equal(next.popup, -1);
    assert.equal(next.holding, null);
    assert.deepEqual(next.heat, [0, 0, 0, 0, 0, 0]);
    assert.deepEqual(next.decayDelay, [0, 0, 0, 0, 0, 0]);
    assert.deepEqual(tapGame.errors, []);
  } finally { await tapGame.close(); }

  const holdGame = await browser.game(1);
  try {
    const { page } = holdGame;
    await down(page, 1, 20, 50);
    assert.equal(await page.evaluate(() => window.s14.snapshot().popup), 0);
    assert.equal(await page.evaluate(() => window.s14.snapshot().holding), null);
    const holdAcked = await page.evaluate(() => window.s14.frame());
    assert.equal(holdAcked.popup, -1);
    assert.equal(holdAcked.holding, null);
    await up(page, 1);
    const afterUp = await page.evaluate(() => window.s14.snapshot());
    assert.deepEqual(afterUp.decayDelay, [0, 0, 0, 0, 0, 0]);
    assert.deepEqual(afterUp.releasedAt, [null, null, null, null, null, null]);
    assert.deepEqual(holdGame.errors, []);
  } finally { await holdGame.close(); }
});
