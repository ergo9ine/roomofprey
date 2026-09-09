/**
 * P2L9-INT-01 — timed-minigame ctx clock across the arm/gate boundary.
 *
 * GameFrame_HideNotify @0x43158 and GameFrame_ShowNotify @0x43138 never write
 * the minigame ctx timer. Balance_drawTimer @0x66f30 and @0x66f58 each call
 * MC_knlCurrentTime, and @0x66cb4 takes the result branch when the displayed
 * seconds are 0 (remaining < 1000). MC_knlSetTimer @0x79bb4 arms after the
 * show samples, and timerLoop @0x80a6c samples again. The ctx clock keeps the
 * signed wall delta from the ShowNotify sample through that later read.
 * Playtime and the chapter timer stay on their own resume anchors.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { timedHost } from './helpers/rop2-s13-r4-host.js';

async function resumeSlot6() {
  const e = timedHost({ slot: 6, start: 10000, head: 10050 });
  e.frame();
  const h = e.h.sandbox;
  h.rop2Host.audio.suspend = () => { e.now += 20; };
  h.rop2Host.audio.resume = () => { e.now += 30; };
  const origAccrue = e.session.accruePlayTime;
  e.session.accruePlayTime = function (...args) {
    const value = origAccrue.apply(this, args);
    e.now += 3;
    return value;
  };
  const origPause = e.session.pausePlayTime;
  e.session.pausePlayTime = function (...args) {
    const value = origPause.apply(this, args);
    e.now += 3;
    return value;
  };
  h.rop2OnAppHide();
  e.now = 18960;
  let armed = false;
  h.Date.now = () => {
    if (h.rop2.chapterClockSampleAt > 0 && !armed) {
      e.now += 5;
      armed = true;
    }
    return e.now;
  };
  h.rop2OnAppShow();
  const admitted = await h.rop2FrameOwnerOnce(18960);
  e.session.accruePlayTime = origAccrue;
  e.session.pausePlayTime = origPause;
  return { e, h, admitted };
}

test('P2L9-INT-01 Balance slot 6 drawTimer reaches secs 0 at wall 19008 without moving playtime or chapter', async () => {
  const { e, h, admitted } = await resumeSlot6();
  assert.equal(admitted, false, 'the arm millisecond is not a guest frame (timerLoop @0x80aa4)');
  assert.equal(h.rop2Mini.clockMs, 18990, 'ShowNotify stamps the ctx clock at its own sample');
  assert.equal(h.rop2.gameplayResumeAt, 18990);
  assert.equal(h.rop2.chapterClockSampleAt, 18993);
  assert.equal(h.rop2FrameLastSample, 18998, 'MC_knlSetTimer @0x79bb4 is later than the show sample');
  assert.equal(h.rop2FrameDue, 19008);

  e.now = 19008;
  h.Date.now = () => e.now;
  e.frame(e.now - h.rop2FrameLastSample);

  assert.equal(h.rop2Mini.clockMs, 19008, 'ctx wall includes the 8 ms between showAt and the arm');
  assert.equal(e.state.timer.startMs, 10000);
  assert.equal(e.state.timer.durationMs, 10000);
  const secs = e.state.frameOps.find((op) => 'secs' in op)?.secs;
  assert.equal(secs, 0, '992 ms remain; Balance_drawTimer @0x66cb4 takes secs == 0');
  assert.equal(e.state.popup, 'success', 'CheckSucFail @0x64178 / SetPop @0x66f20');
  assert.equal(e.session.game.playTimeMs, 100088, 'playtime stays on the PlaytimePause resume anchor');
  assert.equal(e.session.game.timer2.elapsedMs, 100088, 'chapter stays on the TimerPause resume anchor');
  assert.equal(e.session.game.timer2.paused, true, 'SetPop pauses the chapter timer');
  assert.equal(h.rop2.miniCtxWallAt, null, 'the show stamp is consumed once');
});

test('P2L9-INT-01 the ctx wall delta stays signed when the clock steps backward after ShowNotify', async () => {
  const { e, h } = await resumeSlot6();
  assert.equal(h.rop2Mini.clockMs, 18990);
  e.now = 18975;
  h.Date.now = () => e.now;
  e.frame(10);
  assert.equal(h.rop2Mini.clockMs, 18975, 'a backward currentTime sample is kept (no floor at the show stamp or the slice)');
  assert.equal(e.state.popup, 'play');
  assert.equal(h.rop2.miniCtxWallAt, null);
});

test('P2L9-INT-01 repeated hide before first guest frame preserves unconsumed independent ctx wall anchor', async () => {
  // GameFrame_HideNotify @0x43158 and ShowNotify @0x43138 never pause minigame ctx.
  // Balance_drawTimer @0x66f30 / 0x66f58 reads live currentTime; remaining < 1000
  // takes the result branch @0x66cb4 (secs == 0 -> success).
  const e = timedHost({ slot: 6, start: 10000, head: 10050 });
  const h = e.h.sandbox;
  h.rop2Host.audio.resume = () => {};
  e.frame();
  assert.equal(h.rop2Mini.clockMs, 10050);

  // First hide
  e.now = 10070;
  h.rop2OnAppHide();
  assert.equal(h.rop2Mini.clockMs, 10070);

  // First show: show body runs on the next frame owner attempt.
  // Independent clock samples on resume: show=18980, playtime=18983, chapter=18986, arm=gate=18990
  e.now = 18980;
  h.rop2OnAppShow();
  const samples = [18980, 18983, 18986, 18990, 18990];
  h.Date.now = () => (samples.length ? samples.shift() : e.now);
  const first = await h.rop2FrameOwnerOnce(18979);
  assert.equal(first, false, 'same-ms gate rejects guest frame');
  assert.equal(h.rop2Mini.clockMs, 18980, 'ShowNotify stamps ctx clock at its own sample');
  assert.equal(h.rop2.gameplayResumeAt, 18983);
  assert.equal(h.rop2.miniCtxWallAt, 18980, 'unconsumed ctx wall anchor remains intact');

  // Second hide before any admitted guest frame: must consume signed hideNow - miniCtxWallAt (15 ms),
  // not playtime activeFracMs (12 ms), banking the unconsumed 3 ms difference.
  e.now = 18995;
  h.Date.now = () => e.now;
  h.rop2OnAppHide();
  assert.equal(h.rop2Mini.clockMs, 18995, 'ctx wall includes all 15 ms between showAt and second hide');
  assert.equal(h.rop2.miniCtxWallAt, null, 'miniCtxWallAt consumed and cleared');

  // Second show
  e.now = 19002;
  h.rop2OnAppShow();
  const secondRejected = await h.rop2FrameOwnerOnce(e.now);
  assert.equal(secondRejected, false);
  assert.equal(h.rop2Mini.clockMs, 19002);
  assert.equal(h.rop2.miniCtxWallAt, 19002);

  // First admitted resumed frame at 19003
  e.now = 19003;
  const admitted = await h.rop2FrameOwnerOnce(e.now);
  assert.equal(admitted, true);
  assert.equal(h.rop2Mini.clockMs, 19003, 'total elapsed ctx wall time is exact (19003)');
  assert.equal(h.rop2.miniCtxWallAt, null);

  const secs = e.state.frameOps?.find((op) => 'secs' in op)?.secs;
  assert.equal(secs, 0, '997 ms remain; Balance_drawTimer @0x66cb4 takes secs == 0');
  assert.equal(e.state.popup, 'success', 'takes success outcome');
});
