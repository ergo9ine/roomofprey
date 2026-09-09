import test from 'node:test';
import assert from 'node:assert/strict';
import { timedHost } from './helpers/rop2-s13-r4-host.js';

// MiniGame_SetElementFunc 0x67d40 installs GameFrame_HideNotify/ShowNotify
// 0x43158/0x43138, neither of which touches the ctx timer anchor or flag.
// Balance_drawTimer 0x66f30/0x66f58 subtracts its start from signed realtime.
test('S18-V01: active ctx countdown retains a backward hide/show correction', async () => {
  const e = timedHost({ start: 5000, head: 10000 });
  e.frame();
  assert.equal(e.state.timer.startMs, 5000);
  e.h.onHide();
  e.now = 9000;
  e.h.onShow();
  // Native P2L9-NAT-01 (classes.dex @0x3cfac -> GameFrame_ShowNotify @0x43138): runs in first resumed host frame:
  await e.h.sandbox.rop2FrameOwnerOnce(9000);
  assert.equal(e.h.getMini().clockMs, 9000, 'signed hidden wall interval reaches the ctx clock');
  const arm = e.h.sandbox.rop2FrameLastSample;
  e.now = e.h.sandbox.rop2FrameDue;
  assert.equal(e.now, 9010);
  e.frame(e.now - arm);
  assert.equal(e.state.frameOps.find(op => 'secs' in op).secs, 5, '5990 ms remain at the first admitted callback');
  assert.equal(e.state.timer.startMs, 5000);
  assert.equal(e.state.timer.paused, false);
  assert.equal(e.state.popup, 'play');
});
