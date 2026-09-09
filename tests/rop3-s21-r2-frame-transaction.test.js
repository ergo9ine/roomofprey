/** [P3-S21-01] One timer delivery is one complete Process/Render/flush transaction.
 *
 *  Native: timerCB @0x7ea48 stamps the start (@0x7ea64), runs MainFrame_Process
 *  (@0x7ea68), MainFrame_Render (@0x7ea6c), the flush (@0x7ea98) and the audio
 *  polls (@0x7ea9c/@0x7eaa0) and only then tail-calls MyTimer_setTimerAfterPaint
 *  (@0x7e94c, via @0x7eaac), which samples the completion clock (@0x7e954) and
 *  arms the one-shot delay max(period - (now - start), 10) (@0x7e968-@0x7e9bc).
 *  MainFrame_Process (@0x6e4d8) increments the global counter once per such
 *  completed delivery, so no second Process can run behind a slow Render.
 *
 *  The test runs the production rop3Pump + rop3GameSlice of src/app.js on the
 *  out-of-game main-menu path whose paint (art decoding) is the slow async part.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { appFunctions } from './helpers/rop3-s21-r2-source.js';

const code = appFunctions(['rop3Pump', 'rop3GameSlice', 'rop3SyncElementFrameRate']);

function menuHost() {
  let clock = 1000;
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const log = { process: 0, playtime: 0, paints: 0 };
  const c = {
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: false,
    rop3PumpLastTs: 0, rop3FramePeriodMs: 50,
    canvas: { dataset: {} }, performance: { now: () => clock }, requestAnimationFrame: () => {},
    rop3GameStarted: false, rop3SliceBusy: false, rop3Mini: null,
    rop3RoomWallPendingMs: 0, rop3PlayWallPendingMs: 0, rop3RoomWallFracMs: 0,
    rop3Shell: { menu: null, leaf: null, front: { surface: 'main' }, collection: null, titleLeaf: null },
    rop3Host: { saves: {}, audio: { poll() {} } },
    // MainFrame_Process counter (@0x6e4d8): the production slice calls it once per delivery.
    rop3: { session: { _hostPumpDeadline: 1000 }, stepMainFrame: () => { log.process += 1; } },
    rop3PlaytimeSlice: () => { log.playtime += 1; },
    rop3GameMenuSlice: () => {}, rop3QuickMenuSlice: () => {}, rop3NotebookSlice: () => {},
    rop3QuickSaveBandSlice: () => {}, rop3MissionPopSlice: () => {}, rop3PaintFrame: () => {},
    // The only slow part: the main-menu art decode awaited by the front paint.
    rop3FrontSlice: async () => { log.paints += 1; await gate; },
  };
  vm.runInContext(code, vm.createContext(c));
  return { c, log, setClock: (t) => { clock = t; }, release: () => release() };
}

test('S21-01: no second MainFrame_Process or frame work runs while a 120 ms main-menu paint is pending', async () => {
  const h = menuHost();
  h.c.rop3Pump(1000); // timerCB #1: Process + Render start; the paint awaits its art
  assert.equal(h.log.process, 1);
  assert.equal(h.log.paints, 1);
  for (const t of [1050, 1100]) { // later due callbacks while the transaction is still open
    h.setClock(t);
    h.c.rop3Pump(t);
  }
  assert.equal(h.log.process, 1, 'the global frame counter advances once per completed delivery');
  assert.equal(h.log.playtime, 1, 'no frame-count work (clocks, saves, toasts) runs behind the pending paint');
  assert.equal(h.log.paints, 1);
  h.setClock(1120); // the paint completes after 120 ms
  h.release();
  await new Promise((resolve) => setImmediate(resolve));
  // MyTimer_setTimerAfterPaint @0x7e94c: delay = max(50 - 120, 10) from the completion clock.
  assert.equal(h.c.rop3.session._hostPumpDeadline, 1130, 'rearmed at completion (1120) + 10 ms floor');
  h.setClock(1121);
  h.c.rop3Pump(1121); // 1121 + 10 > 1130: the next delivery runs now
  assert.equal(h.log.process, 2);
  assert.equal(h.log.paints, 2);
});
