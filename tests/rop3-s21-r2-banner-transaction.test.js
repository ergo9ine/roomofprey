/** [P3-S21-01] The op62 room-title banner is part of the timer transaction.
 *
 *  Native: timerCB @0x7ea48 stamps the frame start (@0x7ea64), runs
 *  MainFrame_Process (@0x7ea68) and MainFrame_Render (@0x7ea6c), flushes
 *  (@0x7ea98), polls audio (@0x7ea9c/@0x7eaa0) and only then tail-calls
 *  MyTimer_setTimerAfterPaint @0x7e94c (via @0x7eaac), which samples the
 *  completion clock (@0x7e954) and arms max(period - elapsed, 10)
 *  (@0x7e968-@0x7e9bc). GameFrame_Render @0x51e00 paints Map_drawMap and the
 *  banner tail @0x51e40-@0x51e54 in that same Render while op62 parks the
 *  interpreter, so a pending banner paint must hold the next Process.
 *
 *  The test runs the production rop3Pump/rop3GameSlice/rop3PaintFrame of
 *  src/app.js over the real shipped scene 1, whose entry function begins with
 *  op62 (title banner). Only the renderer completion is held.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { sliceHost, driveSession } from './helpers/rop3-s21-r2-host.js';

test('S21-01: a slow op62 banner paint blocks the next Process and re-arms from completion', async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  let paints = 0;
  const h = await sliceHost({
    scene: 1,
    ctxExtra: {
      rop3BannerRenderBusy: false,
      rop3RenderRoomWithBand: async () => { paints += 1; await gate; },
    },
    extraFunctions: ['rop3PaintFrame', 'rop3DrawTerminalFrame'],
  });
  assert.ok(h.s.game.titleBannerStep >= 0, 'scene 1 enters its shipped op62 title banner');
  assert.equal(h.s.decodeFunction(h.s.mapsById.get(1), 0)[0].opcode, 62, 'entry is op62');

  await h.pump(1000); // timerCB #1: Process + Render; the banner paint is still pending
  assert.equal(h.s.wait, 'title');
  assert.equal(h.s.game.titleBannerStep, 1);
  assert.equal(h.s._mainFrameCount, 1);
  assert.equal(h.s._hostFrameSeq, 1);
  assert.equal(paints, 1);
  assert.equal(h.c.rop3BannerRenderBusy, true, 'the banner render is in flight');
  assert.equal(h.s._hostFrameBusy, true, 'the banner Render holds the delivery open');
  assert.equal(h.s._hostPumpDeadline, 1000, 'the next delivery is not armed before Render finishes');

  for (const t of [1050, 1100]) {
    await h.pump(t);
    assert.equal(h.s._mainFrameCount, 1, 'no Process runs behind the pending banner Render');
    assert.equal(h.s.game.titleBannerStep, 1, 'the title banner step did not advance');
    assert.equal(h.s._hostFrameSeq, 1, 'no new scheduled frame was admitted');
    assert.equal(paints, 1, 'no second banner paint overlaps the first');
    assert.equal(h.s._hostFrameBusy, true, 'the delivery is still open');
  }

  // The paint completes at 1120: MyTimer_setTimerAfterPaint @0x7e94c arms
  // max(50 - (1120-1000), 10) from the completion clock => 1130.
  h.c.performance.now = () => 1120;
  release();
  for (let i = 0; i < 8; i += 1) await new Promise(setImmediate);
  assert.equal(h.c.rop3BannerRenderBusy, false, 'the render finished');
  assert.equal(h.s._hostFrameBusy, false, 'the transaction closed');
  assert.equal(h.s._hostPumpDeadline, 1130, 're-armed at completion (1120) + 10 ms floor');

  h.c.performance.now = () => 1121;
  await h.pump(1121); // 1121 + 10 > 1130: the next delivery runs now
  assert.equal(h.s._mainFrameCount, 2, 'the next Process runs only after the banner finished');
  assert.equal(h.s.game.titleBannerStep, 2);
  assert.equal(paints, 2, 'the next frame renders its own banner state');
});

test('S21-01: a synchronous 120 ms Render re-arms from its completion clock', async () => {
  // MyTimer_setTimerAfterPaint @0x7e94c samples the completion clock
  // UNCONDITIONALLY (@0x7e954), however the Render was implemented:
  // delay = max(period - (completion - start), 10) (@0x7e968-@0x7e9bc).
  // Shipped scene 112 reaches gameover; its terminal paints run synchronously.
  const h = await sliceHost({
    scene: 112,
    extraFunctions: ['rop3PaintFrame', 'rop3DrawTerminalFrame'],
  });
  h.s.dialogueRevealProbe = () => true;
  h.s.dialogueRevealStep = () => {};
  const steps = driveSession(h.s, (s) => s.wait === 'gameover');
  assert.ok(steps > 0, 'scene 112 reaches gameover through shipped waits');
  assert.equal(h.s.wait, 'gameover');
  let now = 1000;
  const paints = [];
  h.c.rop3MonotonicNow = () => now;
  h.c.ensureRoP3GameOverMount = () => {};
  h.c.rop3Host.gameover = {
    status: () => ({ mounted: true, running: true, freed: false }),
    tick: () => {},
    paint: () => { paints.push(now); now += 60; },
  };
  h.c.rop3Host.credits = { status: () => ({ mounted: false }) };
  await h.pump(1000);
  assert.deepEqual(paints, [1000, 1060], 'the slice and the Render tail paint synchronously');
  assert.equal(h.s._hostFrameBusy ?? false, false, 'no async transaction is open');
  assert.equal(h.s._hostPumpDeadline, 1130, 're-armed at completion (1120) + 10 ms floor');
});

test('S21-01: a non-due rAF starts no banner Render and cannot block the due Process', async () => {
  // MIDASKernelManager::timerLoop @0x9a7c0 adds slack 10 (@0x9a7d4,
  // @0x9a810-@0x9a81c) and dispatches only when now + 10 > deadline
  // STRICTLY (@0x9a8f4-@0x9a8f8). The op62 Render belongs to timerCB
  // @0x7ea68/@0x7ea6c: no banner paint may start between deliveries.
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let paints = 0;
  const h = await sliceHost({
    scene: 1,
    ctxExtra: { rop3RenderRoomWithBand: async () => { if (++paints === 2) await held; } },
    extraFunctions: ['rop3PaintFrame', 'rop3DrawTerminalFrame'],
  });
  await h.pump(1000);
  assert.equal(h.s._hostFrameSeq, 1);
  assert.equal(h.s.game.titleBannerStep, 1);
  assert.equal(paints, 1);
  assert.equal(h.s._hostPumpDeadline, 1050);
  await h.pump(1016); // 1016 + 10 <= 1050: the native timer is not due
  assert.equal(paints, 1, 'no banner Render starts outside an admitted delivery');
  assert.equal(h.s._hostFrameSeq, 1, 'no frame is admitted between deliveries');
  await h.pump(1041); // 1041 + 10 > 1050: the next delivery is due
  assert.equal(h.s._hostFrameSeq, 2, 'the due Process runs despite the intermediate rAF');
  assert.equal(h.s.game.titleBannerStep, 2);
  release();
  for (let i = 0; i < 8; i += 1) await new Promise(setImmediate);
});
