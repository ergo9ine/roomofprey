// S13-V01: a real host view-size change must cancel an asset-backed Dry hold.
// DEX GameSurface.onSizeChanged (method 194, code_item 0x3d070) invokes
// cancelActiveTouches unconditionally after GLSurfaceView.onSizeChanged;
// cancelActiveTouches (method 181, code_item 0x3cad0) queues touch action
// UP(20) for every tracked id (const/16 #20 @0x3cb1a, invoke-direct queueTouch
// @0x3cb1e), clears the map (SparseArray.clear @0x3cb2a) and closes the
// gesture (iput-boolean acceptingGesture=false @0x3cb30). The guest UP runs
// MainFrame_setTouchReleaseTime 0x4e0c8 (bl MiniGame_checkTouchPoint @0x4e120)
// with r0=-5 -> MiniGame_KeyReleased 0x53f20: 0x53f5c clears the hold
// key/time, 0x53f94 stamps the current cell's release, 0x53fbc records the
// 3000ms warm grace, so the released cell cannot keep heating.
import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createS14Browser } from './helpers/rop1-s14-browser.js';
import { createProductionDryGame } from './helpers/rop1-s13-prod-browser.js';

let browser;
before(async () => { browser = await createS14Browser(); });
after(async () => { await browser?.close(); });

const frameRect = page => page.evaluate(() => {
  const r = document.querySelector('.mg-frame').getBoundingClientRect();
  return { width: r.width, height: r.height };
});
const logicalPoint = (rect, x, y) => ({
  x: rect.width * (x / 240), y: rect.height * (y / 400),
});

test('S13-V01: asset-backed Dry drops a held finger when the surface size changes', async () => {
  // Real manifest/sprites/images through mountMiniGame: the loader keeps the
  // controller ready=false until every required asset decodes, so the view
  // must install the size observation before that point.
  const game = await browser.game(1);
  try {
    const { page } = game;
    await page.waitForFunction(() => window.s14?.handle?.controller?.ready === true);
    // The shipped Dry mount is asset-backed; the observation must already be
    // installed while the loader owned the controller.
    const initial = await frameRect(page);
    assert.ok(initial.width > 0 && initial.height > 0);
    // Make the mount responsive, then resize the real browser viewport:
    // a real GameSurface.onSizeChanged analogue, delivered by ResizeObserver
    // / window resize (no browser pointercancel).
    await page.addStyleTag({ content: '#host{width:80vw!important;height:80vh!important}' });
    await page.waitForTimeout(150);
    const scaled = await frameRect(page);
    assert.ok(scaled.width < initial.width && scaled.height < initial.height);
    // Enter interaction (popup 0 -> -1) and hold the picture's cell 3
    // (native region (120,175) of the 240x400 frame).
    await page.keyboard.down('Enter');
    await page.evaluate(() => window.s14.frame());
    await page.keyboard.up('Enter');
    const hold = logicalPoint(scaled, 120, 175);
    await page.mouse.move(hold.x, hold.y);
    await page.mouse.down();
    const held = await page.evaluate(() => window.s14.frame(window.s14.time + 550));
    assert.equal(held.holding?.index, 3);
    assert.equal(held.heat[3], 550);
    // A genuine viewport/view-size change without lifting the finger.
    await page.setViewportSize({ width: 300, height: 520 });
    await page.waitForFunction(() => {
      const r = document.querySelector('.mg-frame').getBoundingClientRect();
      return r.width > 200 && r.height > 400;
    });
    await page.waitForTimeout(150);
    // 0x3cad0 queues UP(20): the hold is released with grace (0x53fbc) and
    // the next 1000ms of Process cannot heat the released cell.
    const afterResize = await page.evaluate(() => window.s14.frame(window.s14.time + 1000));
    assert.equal(afterResize.holding, null, 'the resize UP released the held OK');
    assert.equal(afterResize.heat[3], 550, '3000ms warm grace freezes the released cell');
    // The gesture is closed until a fresh primary DOWN (onTouchEvent 197):
    // a continuing secondary finger cannot start a new hold.
    const wide = await frameRect(page);
    const secondary = logicalPoint(wide, 90, 151);
    await page.evaluate(({ x, y }) => {
      document.querySelector('.mg-frame').dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true, pointerId: 2, pointerType: 'touch', isPrimary: false,
        clientX: x, clientY: y, button: 0, buttons: 1,
      }));
    }, secondary);
    const afterSecondary = await page.evaluate(() => window.s14.frame(window.s14.time + 500));
    assert.equal(afterSecondary.holding, null, 'a non-primary DOWN stays outside the closed gesture');
    assert.equal(afterSecondary.heat[0], 0, 'the dropped finger heats nothing');
    assert.equal(afterSecondary.heat[3], 550);
    // A fresh primary DOWN reopens the gesture, so the closure is not a lock.
    await page.mouse.up();
    await page.mouse.move(secondary.x, secondary.y);
    await page.mouse.down();
    const fresh = await page.evaluate(() => window.s14.frame(window.s14.time + 550));
    assert.equal(fresh.holding?.index, 0);
    assert.equal(fresh.heat[0], 550);
    await page.mouse.up();
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});

test('S13-V01: asset-backed Break observes the visible wall canvas, not the hidden frame', async () => {
  // ID0 keeps the shared 240x400 frame detached; its visible owner is the
  // persistent .mg-wall stage. GameSurface.onSizeChanged (194 @0x3d070)
  // cancels touches on the surface the player actually touches.
  const game = await browser.game(0);
  try {
    const { page } = game;
    await page.waitForFunction(() => window.s14?.handle?.controller?.ready === true);
    await page.addStyleTag({ content: '#host{width:80vw!important;height:80vh!important}' });
    await page.waitForTimeout(150);
    const enter = async () => {
      await page.keyboard.down('Enter');
      await page.evaluate(() => window.s14.frame());
      await page.keyboard.up('Enter');
    };
    await enter();
    const wallRect = page => page.evaluate(() => {
      const r = document.querySelector('.mg-wall').getBoundingClientRect();
      return { width: r.width, height: r.height };
    });
    const scaled = await wallRect(page);
    const primary = logicalPoint(scaled, 90, 151);
    await page.mouse.move(primary.x, primary.y);
    await page.mouse.down();
    const hit = await page.evaluate(() => window.s14.frame(window.s14.time + 50));
    assert.equal(hit.counters[0], 1);
    assert.equal(hit.counters[1], 0);
    // The finger stays tracked while the host surface changes size.
    await page.setViewportSize({ width: 300, height: 520 });
    await page.waitForFunction(() => document.querySelector('.mg-wall').getBoundingClientRect().width > 200);
    await page.waitForTimeout(150);
    const wide = await wallRect(page);
    const second = logicalPoint(wide, 150, 151);
    await page.evaluate(({ x, y }) => {
      document.querySelector('.mg-wall').dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true, pointerId: 2, pointerType: 'touch', isPrimary: false,
        clientX: x, clientY: y, button: 0, buttons: 1,
      }));
    }, second);
    const afterSecondary = await page.evaluate(() => window.s14.frame(window.s14.time + 50));
    assert.equal(afterSecondary.counters[0], 1);
    assert.equal(afterSecondary.counters[1], 0, 'a continuing secondary finger cannot hit after the resize');
    // A fresh primary DOWN opens a new gesture and hits normally.
    await page.mouse.up();
    await page.mouse.move(second.x, second.y);
    await page.mouse.down();
    const fresh = await page.evaluate(() => window.s14.frame(window.s14.time + 50));
    assert.equal(fresh.counters[1], 1);
    await page.mouse.up();
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});

test('S13-V01: a same-task resize sampled on the DOWN must not strand the hold', async () => {
  // Production order: src/app.js installs pack1HostBoundary on document
  // capture at boot, before any minigame mounts (installHostGestureBoundary
  // -> GameSurface.onTouchEvent 197 @0x3c878 admission). DEX 194 @0x3d070
  // runs cancelActiveTouches 181 @0x3cad0 from the layout callback, never
  // inside one onTouchEvent, so the view samples its visible surface at
  // window capture before that admission. The unsampled 200->180 resize
  // cancels the OLD gesture, then the fresh primary DOWN is admitted and
  // tracked. Admitting first and cancelling afterwards keeps the gate's
  // per-event admission cached: the cell still queues its point with no
  // tracked finger, the real UP is dropped as untracked, and Dry heats
  // unattended (the regression this production-order test pins).
  const game = await createProductionDryGame();
  try {
    const { page } = game;
    // Seed the controller's view size with an observed change; the first
    // note only records the size (no cancel).
    await page.evaluate(() => {
      document.querySelector('.frame-wrap').style.width = '200px';
    });
    await page.waitForTimeout(250);
    const seeded = await page.evaluate(() => globalThis.s13.frameRect());
    assert.ok(seeded.width > 0 && seeded.height > 0);
    // Same task: resize (ResizeObserver has not run) then a fresh primary
    // DOWN on the Dry picture, exactly like a layout change delivered just
    // ahead of the touch.
    const down = await page.evaluate(() => {
      const wrap = document.querySelector('.frame-wrap');
      wrap.style.width = '180px';
      const cell = document.querySelectorAll('.mg-cell')[3];
      const r = cell.getBoundingClientRect();
      cell.dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true, pointerId: 21, pointerType: 'touch', isPrimary: true,
        clientX: r.left + r.width / 2, clientY: r.top + r.height / 2,
        button: 0, buttons: 1,
      }));
      return { tracked: globalThis.s13.trackedIds(), frame: globalThis.s13.frameRect() };
    });
    assert.ok(down.frame.width < seeded.width, 'the resize is first sampled on this DOWN');
    await page.waitForTimeout(650);
    const held = await page.evaluate(() => globalThis.s13.state().mini);
    const index = held.holding?.index;
    assert.ok(Number.isInteger(index) && index >= 0 && index <= 5,
      'the fresh DOWN heats its cell');
    assert.ok(held.heat[index] > 0);
    // The real pointerup must reach the guest: the finger is tracked. Sample
    // the heat in the SAME task as the lift, so the comparison measures the
    // 3000ms grace instead of the host delay between two evaluations.
    const heatAtRelease = await page.evaluate(index => {
      const before = globalThis.s13.state().mini.heat[index];
      const cell = document.querySelectorAll('.mg-cell')[3];
      cell.dispatchEvent(new PointerEvent('pointerup', {
        bubbles: true, pointerId: 21, pointerType: 'touch', isPrimary: true,
        clientX: 0, clientY: 0, button: 0, buttons: 0,
      }));
      return before;
    }, index);
    await page.waitForTimeout(1200);
    const after = await page.evaluate(() => globalThis.s13.state().mini);
    // MiniGame_KeyReleased -5 (0x53f20) clears the hold (0x53f5c) and stamps
    // the cell's release (0x53f94); 0x53fbc freezes it for 3000ms.
    assert.equal(after.holding, null, 'the real UP releases the fresh hold');
    assert.equal(after.heat[index], heatAtRelease,
      '3000ms warm grace freezes the released cell');
    assert.deepEqual(down.tracked, [21], 'the fresh DOWN stays tracked after the resize flush');
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});

test('S13-V01: a resize while the frame delivery is busy must release behind the queued DOWN', async () => {
  // Production order: when the GL frame delivery is busy (native frame lock
  // across an asynchronous barrier), a physical DOWN is queued in the
  // busy-frame touch FIFO (0x3d1f8 queueTouch -> 0x3d21c queueEvent).
  // A subsequent layout change invokes cancelActiveTouches (0x3d070 -> 0x3cad0):
  // it clears tracking immediately so subsequent physical inputs are dropped,
  // while its stored-coordinate UP(20) is queued into the SAME FIFO behind
  // the pending DOWN (0x3cb1e). When the frame finishes and drains, the
  // DOWN delivers first and the resize UP delivers second, releasing the
  // hold with native grace (0x4e120..0x4e12c -> 0x53f20 / 0x53f5c / 0x53fbc)
  // so Dry cannot remain stuck heating.
  const game = await createProductionDryGame();
  try {
    const { page } = game;
    // Seed the controller's view size with an observed change; the first
    // note only records the size (no cancel).
    await page.evaluate(() => {
      document.querySelector('.frame-wrap').style.width = '200px';
    });
    await page.waitForTimeout(250);
    const seeded = await page.evaluate(() => globalThis.s13.frameRect());
    assert.ok(seeded.width > 0 && seeded.height > 0);

    // Force the real pack1FrameDelivery busy, then dispatch DOWN,
    // a layout change, and physical UP before draining.
    const result = await page.evaluate(() => {
      const delivery = globalThis.s13.delivery();
      const lock = delivery.begin();

      const cell = document.querySelectorAll('.mg-cell')[3];
      const r = cell.getBoundingClientRect();
      const pt = { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };

      cell.dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true, cancelable: true, pointerId: 21, pointerType: 'touch', isPrimary: true,
        clientX: pt.clientX, clientY: pt.clientY,
        button: 0, buttons: 1,
      }));
      const trackedOnDown = globalThis.s13.trackedIds();

      // View size change
      const wrap = document.querySelector('.frame-wrap');
      wrap.style.width = '180px';

      // Physical UP
      cell.dispatchEvent(new PointerEvent('pointerup', {
        bubbles: true, cancelable: true, pointerId: 21, pointerType: 'touch', isPrimary: true,
        clientX: pt.clientX, clientY: pt.clientY,
        button: 0, buttons: 0,
      }));
      const trackedOnUp = globalThis.s13.trackedIds();

      // Drain the busy frame FIFO
      delivery.finish(lock);
      const afterDrain = globalThis.s13.state().mini;
      return { trackedOnDown, trackedOnUp, afterDrain };
    });

    assert.deepEqual(result.trackedOnDown, [21], 'the pending DOWN was admitted and tracked');
    assert.deepEqual(result.trackedOnUp, [], 'the resize flush cleared tracking before physical UP');
    assert.equal(result.afterDrain.holding, null, 'the FIFO-queued resize UP released the hold on drain');

    // Wait 1 second: the cell must not heat
    await page.waitForTimeout(1000);
    const afterWait = await page.evaluate(() => globalThis.s13.state().mini);
    assert.equal(afterWait.holding, null);
    assert.equal(afterWait.heat[2], 0, 'the released cell remains at zero heat');
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});
