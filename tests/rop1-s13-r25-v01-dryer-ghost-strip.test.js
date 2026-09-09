/**
 * Round 25 S13-V01: in pack-1 native Dry (ID1, nativeDryerInput) a DOWN on
 * the invisible top-band .mg-ghost strip reserves the native pending point
 * exactly like any other outside-picture first touch, so a second
 * same-frame cell DOWN is rejected.
 *
 * Native rule (re-derived from the APK):
 * - MainFrame_setTouchPointTime 0x4e140: 0x4e158..0x4e164 returns while
 *   _tPointX > 0 (positive X reserved), before storing a later DOWN at
 *   0x4e168..0x4e180. So the first DOWN of a frame owns the slot wherever
 *   it lands.
 * - MiniGame_checkTouchRegion 0x52c20 returns false for (60,7) (top band,
 *   outside the 120x146 picture at base (60,127)), leaving that point
 *   pending. MiniGame_Render 0x54d88 checks the pending touch at
 *   0x54d90..0x54da0 and calls MiniGame_checkTouchPoint 0x5303c; the
 *   outside-picture branch 0x533f0..0x5343c clears it through
 *   MainFrame_initTouchPoint 0x4df48 at 0x53094 without KeyPressed.
 *   The rejected second DOWN (90,151) is never replayed.
 * - DEX GameSurface.onTouchEvent admits both DOWN and POINTER_DOWN with
 *   no coordinate exclusion (two-contact cap only).
 */
import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createS14Browser } from './helpers/rop1-s14-browser.js';

let browser;
before(async () => { browser = await createS14Browser(); });
after(async () => { await browser?.close(); });

const touch = (cdp, type, points) => cdp.send('Input.dispatchTouchEvent', {
  type,
  touchPoints: points.map(([id, x, y]) => ({ id, x, y, radiusX: 1, radiusY: 1, force: 1 })),
});

async function withDryer(fn) {
  // sharedGesture reproduces the real app: src/app.js bindPackHostInput
  // shares one pack-1 gate between the document boundary and the view.
  const game = await browser.game(1, { sharedGesture: true });
  const { page } = game;
  const cdp = await page.context().newCDPSession(page);
  try {
    await page.keyboard.down('Enter');
    await page.evaluate(() => { window.s14.frame(); });
    await page.keyboard.up('Enter');
    const snap = await page.evaluate(() => window.s14.snapshot());
    assert.equal(snap.popup, -1, 'Dry is in active play before the finger sequence');
    return await fn({ page, cdp });
  } finally {
    await game.close();
  }
}

async function advanceMs(page, ms) {
  await page.evaluate(({ ms }) => { window.s14.time += ms; window.s14.frame(); }, { ms });
}

test('S13-V01 Dry: same-frame ghost-strip DOWN then cell DOWN leaves no heat', async () => {
  await withDryer(async ({ page, cdp }) => {
    // First finger on the ghost strip (60,7), outside the picture; the
    // native slot must reserve (60,7) and reject the second finger's cell
    // DOWN (90,151) before the next Render.
    await touch(cdp, 'touchStart', [[1, 60, 7]]);
    await page.waitForTimeout(30);
    const pending = await page.evaluate(() => window.s14.handle.controller._pendingNativeDryerPoint);
    assert.deepEqual(pending === null ? null : { x: pending.x, y: pending.y }, { x: 60, y: 7 },
      'ghost-strip DOWN must reserve the native pending point');
    await touch(cdp, 'touchStart', [[1, 60, 7], [2, 90, 151]]);
    await page.waitForTimeout(30);
    const mid = await page.evaluate(() => {
      const snap = window.s14.snapshot();
      return { holding: snap.holding, pending: window.s14.handle.controller._pendingNativeDryerPoint };
    });
    assert.equal(mid.holding, null, 'the same-frame cell DOWN behind the ghost point must not start a hold');
    assert.deepEqual(
      mid.pending === null ? null : { x: mid.pending.x, y: mid.pending.y },
      { x: 60, y: 7 },
      'the ghost point stays in the slot');
    // Hold both fingers through 1500 ms of Renders: still no heat.
    for (let i = 0; i < 30; i += 1) {
      await page.evaluate(() => { window.s14.time += 50; window.s14.frame(); });
    }
    const snap = await page.evaluate(() => window.s14.snapshot());
    assert.deepEqual(snap.heat, [0, 0, 0, 0, 0, 0],
      `both fingers held must not heat any cell, saw ${JSON.stringify(snap.heat)}`);
    assert.equal(snap.holding, null);
    await touch(cdp, 'touchEnd', []);
  });
});

test('S13-V01 Dry: ghost DOWN consumed by one Render, later cell DOWN heats', async () => {
  await withDryer(async ({ page, cdp }) => {
    await touch(cdp, 'touchStart', [[1, 60, 7]]);
    await page.waitForTimeout(30);
    await page.evaluate(() => { window.s14.frame(); });
    const cleared = await page.evaluate(() => window.s14.handle.controller._pendingNativeDryerPoint);
    assert.equal(cleared, null, 'the outside-picture Render must clear the ghost point');
    // Second finger taps the cell in the next frame while finger 1 rests.
    await touch(cdp, 'touchStart', [[1, 60, 7], [2, 90, 151]]);
    await page.waitForTimeout(30);
    const snap = await page.evaluate(() => window.s14.snapshot());
    assert.deepEqual(snap.holding, { index: 0, startMs: 0 },
      'a cell DOWN in a later frame must heat as now');
    await advanceMs(page, 1500);
    const heated = await page.evaluate(() => window.s14.snapshot());
    assert.deepEqual(heated.heat, [1500, 0, 0, 0, 0, 0],
      `the later cell hold must heat to 1500, saw ${JSON.stringify(heated.heat)}`);
    await touch(cdp, 'touchEnd', []);
  });
});

test('S13-V01 Dry control: ordinary outside-picture DOWN blocks same-frame cell', async () => {
  await withDryer(async ({ page, cdp }) => {
    // (60,80) on the frame itself is outside the picture and already
    // reserved the slot before this fix; it must stay unchanged.
    await touch(cdp, 'touchStart', [[1, 60, 80]]);
    await page.waitForTimeout(30);
    await touch(cdp, 'touchStart', [[1, 60, 80], [2, 90, 151]]);
    await page.waitForTimeout(30);
    const mid = await page.evaluate(() => window.s14.snapshot());
    assert.equal(mid.holding, null, 'the same-frame cell DOWN must still be rejected');
    await advanceMs(page, 1500);
    const snap = await page.evaluate(() => window.s14.snapshot());
    assert.deepEqual(snap.heat, [0, 0, 0, 0, 0, 0]);
    await touch(cdp, 'touchEnd', []);
  });
});
