import test from 'node:test';
import assert from 'node:assert/strict';
import { miniLoaderPump } from './helpers/s21-mini-host.js';
import { settle } from './helpers/s07-host.js';

// MiniGame_LoadMiniGame 0x538d4 retains the selected period. Loader8
// 0x4d7ec and its first Render finish before timerCB 0x568d0 rearms.
// MyTimer_setTimerAfterPaint 0x567dc..0x567ec: max(30, period-elapsed).
// Kernel timerLoop 0x6913c..0x69224 admits strictly now+10>deadline.
test('S21-09: actual VM loader8, mounted mini and pump wait for first paint before rearming', async t => {
  const h = await miniLoaderPump(t), c = h.c;
  h.frame(1000);
  assert.equal(c.session.wait, 'minigame'); assert.equal(c.gameFrame, 2);
  assert.equal(c.mg.controller.ready, false);
  assert.equal(c.frameLoop.nativeTimer.busy, true);
  const phase = c.gameFrame;
  h.frame(1079); assert.equal(c.gameFrame, phase);
  h.time(1080); await h.release(); await settle();
  assert.equal(c.mg.controller.ready, true);
  assert.equal(c.frameLoop.nativeTimer.busy, false);
  assert.equal(c.frameLoop.nativeTimer.period, 55);
  assert.equal(c.frameLoop.nativeTimer.deadline, 1110);
  // S19-V01: MyTimer_setTimerAfterPaint 0x567dc..0x567e8 clamped delay to 30 (due = armNow 1080 + 30 = 1110).
  // Approved ROP1-B266 (S18-01, round 25): the work-80 true floor arms pace 1110, so due-10 (1100) and due-9 (1101) both wait and the pace boundary admits.
  assert.equal(c.frameLoop.nativeTimer.paceDeadline, 1110, 'ROP1-B266: the true floor carries the pace boundary');
  h.frame(1081); h.frame(1101); assert.equal(c.gameFrame, phase);
  h.frame(1110); assert.equal(c.gameFrame, phase + 1);
});
