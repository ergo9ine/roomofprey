/**
 * S22-06 — MyTimer_setTimerAfterPaint @0x7e94c arms from the completion clock.
 *
 * timerCB @0x7ea64 stores the frame start, then Process/Render/flush run, and
 * @0x7eaac tail-calls setTimerAfterPaint. @0x7e96c subtracts that start from
 * the completion sample (@0x7e954). The delay is period - elapsed, and
 * @0x7e9b0 forces 10 ms when the remainder is smaller. The next deadline is
 * frameStart + max(period, elapsed + 10). A sync slice with no pending paint
 * still counts: start 1000, period 50, elapsed 45 -> 1055; elapsed 86 -> 1096.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { loadFunctions } from './helpers/host-input-source.js';

function pumpHost(elapsed) {
  let clock = 1000;
  const ctx = vm.createContext({
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: false,
    rop3PumpLastTs: 0, rop3FramePeriodMs: 50, rop3PumpCarry: 0,
    canvas: { dataset: {} },
    rop3GameStarted: true, rop3SliceBusy: false,
    rop3: { session: { _hostPumpDeadline: 1000 } },
    rop3Mini: null, rop3RoomWallPendingMs: 0, rop3PlayWallPendingMs: 0,
    rop3PlaytimeSlice() {}, rop3GameMenuSlice() {}, rop3QuickMenuSlice() {},
    rop3NotebookSlice() {}, rop3MissionPopSlice() {}, rop3QuickSaveBandSlice() {},
    rop3Host: { saves: {} },
    rop3GameSlice() { clock = 1000 + elapsed; },
    rop3PaintFrame() {},
    requestAnimationFrame() {},
    performance: { now: () => clock },
    console,
    Math,
    Number,
    Boolean,
  });
  loadFunctions(ctx, ['rop3Pump']);
  return ctx;
}

test('S22-06 a 45 ms sync slice arms the timer at 1055', () => {
  const ctx = pumpHost(45);
  ctx.rop3Pump(1000);
  assert.equal(ctx.rop3.session._hostPumpDeadline, 1055);
});

test('S22-06 an 86 ms sync slice arms the timer at 1096', () => {
  const ctx = pumpHost(86);
  ctx.rop3Pump(1000);
  assert.equal(ctx.rop3.session._hostPumpDeadline, 1096);
});
