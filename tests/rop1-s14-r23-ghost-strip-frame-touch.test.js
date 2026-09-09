/**
 * Round 23 S14-01 (corrected scope): in pack-1 native puzzle/slate/lock a
 * touch on the invisible top-band .mg-ghost strip is an ordinary frame
 * touch point.
 *
 * Native rule (re-derived from the APK):
 * - MainFrame_setTouchPointTime 0x4e140: 0x4e158..0x4e164 stores the first
 *   delivered DOWN of a frame and returns immediately while _tPointX > 0,
 *   so a second same-frame DOWN is dropped whatever its position (there is
 *   no screen region that swallows a touch).
 * - MiniGame_checkTouchPoint 0x53040 consumes the stored point at Render.
 *   Popup -1, point outside the picture (MiniGame_checkTouchRegion 0x52c20
 *   -> 0x530c0 -> 0x533f0): for IDs 4..6 both exits write lock[6] = -1
 *   (0x53424..0x53434 MainFrame_checkPointCancel, 0x5343c..0x53448 ->
 *   0x53418), which stops MiniGame_Lock_ReleaseTouch 0x52b58 (dir == -1).
 *   ID2 (puzzle) and ID3 (slate) only clear the point
 *   (MainFrame_initTouchPoint 0x4df48 at 0x5308c).
 * - MainFrame_setTouchReleaseTime 0x4e0c8: 0x4e10c..0x4e118 stores the UP
 *   time for IDs 4/5, ending the hold (MiniGame_Render 0x54f84..0x54fa0).
 *
 * The port has no APK counterpart for the top-band strips, so a press on
 * them must feed the same per-frame raw-point queue as any frame point.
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

/** Mount one active-play minigame and hand its page/CDP session to fn. */
async function withGame(id, fn) {
  // sharedGesture reproduces the real app: the document-level pack-1
  // boundary (src/app.js bindPackHostInput -> installHostGestureBoundary)
  // admits DOM-owner touches into the same gate the view receives.
  const game = await browser.game(id, { sharedGesture: true });
  const { page } = game;
  const cdp = await page.context().newCDPSession(page);
  try {
    // MiniGame_checkTouchPoint 0x53064..0x53088 acknowledges popup 0 at the
    // next Render; (10,10) is the top-band ghost '확인' area.
    await page.mouse.click(10, 10);
    await page.evaluate(() => { window.s14.frame(); });
    return await fn({ page, cdp });
  } finally {
    await game.close();
  }
}

/**
 * Hold the digit-1 up arrow (lock cell centre 107,171) and then rest a
 * second finger at (x,y) without lifting it. Returns the leading digit of
 * every Render after the second DOWN.
 */
async function lockHoldThenRest(page, cdp, x, y) {
  await touch(cdp, 'touchStart', [[1, 107, 171]]);
  await page.waitForTimeout(30);
  assert.deepEqual(await page.evaluate(() => window.s14.frame().digits), [1, 0, 0],
    'the held arrow steps once at its Render');
  await page.evaluate(() => { window.s14.time += 1001; });
  assert.deepEqual(await page.evaluate(() => window.s14.frame().digits), [2, 0, 0],
    'the hold repeats after 1000ms');
  // Second finger DOWN and stays down: touchStart carries both live points,
  // so only the new contact gets a pointerdown. 30 frames (1650 ms) cover
  // past the fresh 1000 ms delay, so a merely-delayed repeat would show.
  await touch(cdp, 'touchStart', [[1, 107, 171], [2, x, y]]);
  await page.waitForTimeout(30);
  const digits = [];
  for (let i = 0; i < 30; i += 1) {
    await page.evaluate(() => { window.s14.time += 55; });
    digits.push((await page.evaluate(() => window.s14.frame().digits))[0]);
  }
  await touch(cdp, 'touchEnd', []);
  return digits;
}

test('S14-01 lock: a DOWN-only second finger on the ghost strip stops the held arrow at the next Render', async () => {
  // S24-01 / ROP1-B326: B's DOWN acts on the repeat as in the APK: the DOWN
  // restarts the 1000 ms delay (set_LockFrm(-1), lock[4..5]=-1) and
  // checkTouchPoint writes lock[6]=-1 for an outside point (0x53434), so the
  // repeat stops. Only B's lift is ignored; the hold gate stays alive until A
  // lifts (or a whole-gesture cancel). The ghost strip and the picture edge
  // are both outside the lock zones, so both stop the repeat.
  const ghost = await withGame(4, ({ page, cdp }) => lockHoldThenRest(page, cdp, 60, 7));
  const pictureEdge = await withGame(4, ({ page, cdp }) => lockHoldThenRest(page, cdp, 20, 300));
  assert.deepEqual(ghost, pictureEdge,
    'the ghost strip must behave exactly like a frame point outside the picture');
  assert.ok(ghost.every(d => d === 2),
    `held digit must stay stopped after the ghost-strip DOWN (lock[6]=-1), saw ${ghost.join(',')}`);
});

test('S14-01 lock: a ghost-strip DOWN occupies the frame touch slot for a same-frame second DOWN', async () => {
  await withGame(4, async ({ page, cdp }) => {
    // No held arrow: finger 1 DOWN on the ghost strip (60,7), finger 2 DOWN
    // on the digit-2 cell (137,189) before the next Render.
    // MainFrame_setTouchPointTime 0x4e15c..0x4e164 drops the second point
    // while _tPointX > 0, so the ghost point stays in the slot and the
    // selection must stay 0. With the ghost strip swallowed by the button
    // guard the digit-2 cell is the first frame point and selects 2.
    await touch(cdp, 'touchStart', [[1, 60, 7]]);
    await page.waitForTimeout(30);
    await touch(cdp, 'touchStart', [[1, 60, 7], [2, 137, 189]]);
    await page.waitForTimeout(30);
    const snap = await page.evaluate(() => window.s14.frame());
    assert.equal(snap.selectedDigit, 0,
      'the same-frame digit-cell DOWN after a ghost-strip DOWN must be dropped');
    assert.deepEqual(snap.digits, [0, 0, 0], 'the ghost point itself steps no digit');
    await touch(cdp, 'touchEnd', []);
  });
});

test('S14-01 puzzle: a same-frame tile DOWN behind the ghost strip frame point is dropped', async () => {
  await withGame(2, async ({ page, cdp }) => {
    const initial = [6, 0, 5, 1, 4, 2, 3, 7, 99];
    assert.deepEqual(await page.evaluate(() => window.s14.snapshot().board), initial);
    await touch(cdp, 'touchStart', [[1, 60, 7]]);
    await page.waitForTimeout(30);
    // Tile 7 cell centre (120,212) in the same frame: dropped by the native
    // first-point rule (MainFrame_setTouchPointTime 0x4e15c).
    await touch(cdp, 'touchStart', [[1, 60, 7], [2, 120, 212]]);
    await page.waitForTimeout(30);
    assert.deepEqual(await page.evaluate(() => window.s14.frame().board), initial,
      'a same-frame tile DOWN behind the ghost point must not move the board');
    await touch(cdp, 'touchEnd', []);
  });
});

test('S14-01 puzzle: after the ghost point is consumed, a second-finger tile DOWN is delivered', async () => {
  await withGame(2, async ({ page, cdp }) => {
    const initial = [6, 0, 5, 1, 4, 2, 3, 7, 99];
    // Finger 1 rests on the ghost strip; its DOWN is a frame point and the
    // Render below consumes it (MainFrame_initTouchPoint 0x4df48).
    await touch(cdp, 'touchStart', [[1, 60, 7]]);
    await page.waitForTimeout(30);
    assert.deepEqual(await page.evaluate(() => window.s14.frame().board), initial);
    // Finger 2 taps tile 7 in the next frame while finger 1 still rests:
    // the secondary DOWN is delivered (v6 host rule) and, with the frame
    // slot free, moves the tile like the APK.
    await touch(cdp, 'touchStart', [[1, 60, 7], [2, 120, 212]]);
    await page.waitForTimeout(30);
    assert.deepEqual(await page.evaluate(() => window.s14.frame().board),
      [6, 0, 5, 1, 4, 2, 3, 99, 7],
      'a tile DOWN in a later frame is an ordinary frame point');
    await touch(cdp, 'touchEnd', []);
  });
});

test('S14-01 slate: a same-frame selector DOWN behind the ghost strip frame point is dropped', async () => {
  await withGame(3, async ({ page, cdp }) => {
    assert.equal(await page.evaluate(() => window.s14.snapshot().selectedLayer), 0);
    // Ghost-strip row 3 DOWN at (60,66), then selector box 2 centre
    // (75,265) before the next Render.
    await touch(cdp, 'touchStart', [[1, 60, 66]]);
    await page.waitForTimeout(30);
    await touch(cdp, 'touchStart', [[1, 60, 66], [2, 75, 265]]);
    await page.waitForTimeout(30);
    assert.equal(await page.evaluate(() => window.s14.frame().selectedLayer), 0,
      'a same-frame selector DOWN behind the ghost point must not select');
    await touch(cdp, 'touchEnd', []);
  });
});

test('S14-01 slate: after the ghost point is consumed, a second-finger selector DOWN is delivered', async () => {
  await withGame(3, async ({ page, cdp }) => {
    await touch(cdp, 'touchStart', [[1, 60, 66]]);
    await page.waitForTimeout(30);
    assert.equal(await page.evaluate(() => window.s14.frame().selectedLayer), 0);
    await touch(cdp, 'touchStart', [[1, 60, 66], [2, 75, 265]]);
    await page.waitForTimeout(30);
    assert.equal(await page.evaluate(() => window.s14.frame().selectedLayer), 1,
      'a selector DOWN in a later frame is an ordinary frame point');
    await touch(cdp, 'touchEnd', []);
  });
});
