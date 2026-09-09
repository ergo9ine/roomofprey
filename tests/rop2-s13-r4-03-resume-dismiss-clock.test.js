import test from 'node:test';
import assert from 'node:assert/strict';
import { KEY } from '../src/game/rop2/minigames/index.js';
import { makeHost } from './helpers/rop2-s13-r2-host.js';

// GameFrame_ShowNotify 0x430f4 retains the chapter start before timer arm
// 0x5c078. On the first resumed frame, KeyProc 0x680e8 -> ExitMiniGame
// 0x67f28 pauses chapter at 0x43104 BEFORE any family renderer can run.
test('S13-R4-03: first resumed result-dismissal key includes the chapter-to-arm gap', async () => {
  const h = await makeHost(6);
  await h.mount();
  let now = 10000;
  h.sandbox.Date.now = () => now;
  h.key(KEY.OK);
  h.sandbox.rop2GameSlice(50);
  h.paint();
  now = 10050;
  h.sandbox.rop2GameSlice(10000);
  h.paint();
  assert.equal(h.getMini().state.popup, 'success', 'real Balance timeout produces the result');

  const s = h.session;
  // A chapter already banked by SetPop stays paused behind its result card.
  s.game.timer2 = { loaded: true, limitMs: 600000, elapsedMs: 100000, paused: true };
  s.game.playTimeMs = 100000;
  h.sandbox.rop2.gameplayResumeAt = 10000;
  h.sandbox.rop2.chapterClockSampleAt = 0;
  h.sandbox.rop2Host.audio.suspend = () => { now += 20; };
  h.sandbox.rop2Host.audio.resume = () => { now += 30; };
  const accrue = s.accruePlayTime, pause = s.pausePlayTime;
  s.accruePlayTime = function (...args) { const result = accrue.apply(this, args); now += 3; return result; };
  s.pausePlayTime = function (...args) { const result = pause.apply(this, args); now += 3; return result; };
  h.onHide();
  assert.equal(s.game.timer2.elapsedMs, 100000);
  now = 20000;
  let armWorkDone = false;
  h.sandbox.Date.now = () => {
    if (h.sandbox.rop2.chapterClockSampleAt > 0 && !armWorkDone) { now += 5; armWorkDone = true; }
    return now;
  };
  h.onShow();
  // Native parity P2L9-NAT-01: MainFrame_ShowNotify runs on the first resumed host frame:
  const admitted = await h.sandbox.rop2FrameOwnerOnce(now);
  assert.equal(admitted, false, 'resumed host frame at arm ms is not admitted');
  assert.equal(h.sandbox.rop2.chapterClockSampleAt, 20033);
  assert.equal(h.sandbox.rop2FrameLastSample, 20038);
  s.accruePlayTime = accrue;
  s.pausePlayTime = pause;
  now = 20048;
  h.sandbox.Date.now = () => now;
  h.key(KEY.OK);
  h.sandbox.rop2GameSlice(10);
  assert.equal(s.game.timer2.elapsedMs, 100015, 'ExitMiniGame banks all 15 ms since the chapter resume');
  assert.equal(s.game.timer2.paused, true);
  assert.equal(s.game.playTimeMs, 100088);
  assert.equal(h.getMini(), null, 'the production exit clears the minigame');
  assert.equal(h.canvas.dataset.rop2MiniOutcome, 'success');
  assert.equal(h.canvas.dataset.rop2MiniError, undefined);
});
