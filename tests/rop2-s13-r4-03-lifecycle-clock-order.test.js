/**
 * S13-R4-03 — Minigame lifecycle clocks and the resume deadline are sampled
 * with the native sound-callback ordering.
 *
 * Native libroomofprey2.arm32:
 *  - GameFrame_HideNotify @0x43158:
 *    0x4315c first calls SM_StopSound; only afterwards 0x43164 calls PlaytimePause(1)
 *    and 0x43170 tail-calls TimerPause(1). Those pause functions take fresh wall
 *    samples at 0x42fd4 and 0x43104. MiniGame_SetElementFunc installs this callback
 *    at 0x67d6c-0x67d88.
 *  - GameFrame_ShowNotify @0x43138:
 *    0x43140 calls SM_PlayBg(1) before PlaytimePause(0) at 0x43148 and TimerPause(0)
 *    at 0x43154. Their fresh start samples are 0x42fc8 and 0x430f4.
 *  - MainFrame_ShowNotify @0x5c048:
 *    The installed element's ShowNotify runs at 0x5c070-0x5c074; only after it returns
 *    does 0x5c078 call MyTimer_setTimer. MyTimer_setTimer 0x68c34-0x68c44 arms a
 *    delay of 10 ms from the later arm-time sample. MC_knlSetTimer @0x79b7c takes a
 *    fresh sample at 0x79bb4 and stores armNow + 10 at 0x79bd8.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { createMiniGame, stepMiniGame, KEY } from '../src/game/rop2/minigames/index.js';
import { createRealRoP2HostContext } from './helpers/rop2-mini-host.js';

for (const armGapMs of [0, 5]) test(`S13-R4-03: independent resume clocks survive ${armGapMs} ms before timer arming`, async () => {
  const appSrc = fs.readFileSync('src/app.js', 'utf8');

  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });

  s.wait = 'minigame';
  s.game.timer2 = {
    loaded: true,
    limitMs: 600000,
    elapsedMs: 100000,
    paused: false,
  };
  s.game.playTimeMs = 100000;

  let simulatedNow = 10050;
  const h = createRealRoP2HostContext({
    src: appSrc,
    session: s,
  });
  h.sandbox.Date.now = () => simulatedNow;

  h.sandbox.rop2GameStarted = true;
  h.sandbox.rop2.gameplayResumeAt = 10000;
  h.sandbox.rop2.chapterClockSampleAt = 10000;

  const mg = createMiniGame(6, { rng: () => 0, nowMs: 10000 });
  const mgState = stepMiniGame(mg, KEY.OK).state;
  assert.equal(mgState.popup, 'play');

  h.sandbox.rop2Mini = {
    slot: 6,
    family: 'balance',
    state: mgState,
    art: { images: {}, sprites: {}, texts: {} },
    clockMs: 10050,
    lastSliceMs: 50,
    slices: 1,
    env: { origin: { ox: 120, oy: 200 } },
  };

  // Simulate synchronous audio driver callbacks taking 20 ms for suspend, 30 ms for resume.
  // In native GameFrame_HideNotify @0x43158 and ShowNotify @0x43138, playtime and chapter
  // clocks take independent samples at 0x42fd4/0x43104 and 0x42fc8/0x430f4.
  // Simulate 3 ms elapsed callback work between playtime and chapter clock operations.
  h.sandbox.rop2Host.audio.suspend = () => { simulatedNow += 20; };
  h.sandbox.rop2Host.audio.resume = () => { simulatedNow += 30; };

  const origAccruePlay = s.accruePlayTime;
  s.accruePlayTime = function (...args) {
    const r = origAccruePlay.apply(this, args);
    simulatedNow += 3;
    return r;
  };
  const origPausePlay = s.pausePlayTime;
  s.pausePlayTime = function (...args) {
    const r = origPausePlay.apply(this, args);
    simulatedNow += 3;
    return r;
  };

  // Hide starts at 10050. audio.suspend takes 20 ms, finishing at 10070.
  // GameFrame_HideNotify @0x43158 stops sound first, then pauses playtime at 10070 (banks 70 ms).
  // 3 ms callback work elapses, then chapter timer pauses at 10073 (banks 73 ms).
  h.sandbox.rop2OnAppHide();

  assert.equal(s.game.playTimeMs, 100070, 'playTimeMs must bank 70 ms (100070 ms total)');
  assert.equal(s.game.timer2.elapsedMs, 100073, 'timer2 elapsed must bank 73 ms (100073 ms total)');
  assert.equal(s.game.timer2.paused, true, 'timer2 paused on hide');

  // Resume happens at 20000. audio.resume takes 30 ms, finishing at 20030.
  // GameFrame_ShowNotify @0x43138 restarts sound, resumes playtime at 20030,
  // 3 ms elapses, resumes chapter timer at 20033.
  // MainFrame_ShowNotify @0x5c048 then arms +10 ms deadline at 20033 -> 20043.
  simulatedNow = 20000;
  let armWorkDone = false;
  h.sandbox.Date.now = () => {
    if (h.sandbox.rop2.chapterClockSampleAt > 0 && !armWorkDone) {
      simulatedNow += armGapMs;
      armWorkDone = true;
    }
    return simulatedNow;
  };
  h.sandbox.rop2OnAppShow();
  // Native parity P2L9-NAT-01: MainFrame_ShowNotify runs on the first resumed host frame:
  const admitted = await h.sandbox.rop2FrameOwnerOnce(simulatedNow);
  assert.equal(admitted, false, 'resumed host frame at arm ms is not admitted');

  assert.equal(h.sandbox.rop2.gameplayResumeAt, 20030, 'gameplay resume stamp must be 20030');
  assert.equal(h.sandbox.rop2.chapterClockSampleAt, 20033, 'chapter resume stamp must be 20033');
  assert.equal(h.sandbox.rop2FrameDue, 20043 + armGapMs, 'timer arms after the chapter resume and callback work');
  assert.equal(h.sandbox.rop2FrameLastSample, 20033 + armGapMs);

  // First resumed frame arrives at 20043 (10 ms after timer arm at 20033).
  // Restore normal accruePlayTime callback so ordinary in-frame accrual does not inject hide-work.
  s.accruePlayTime = origAccruePlay;
  simulatedNow = 20043 + armGapMs;
  h.sandbox.Date.now = () => simulatedNow;
  h.sandbox.rop2GameSlice(simulatedNow - h.sandbox.rop2FrameLastSample);
  h.paint();

  // Playtime accrued from independent gameplayResumeAt (20030): 13 ms -> 100083 ms.
  // Chapter timer accrued from chapterClockSampleAt (20033): 10 ms -> 100083 ms.
  assert.equal(s.game.playTimeMs, 100083 + armGapMs, 'playtime retains its independent resume anchor');
  assert.equal(s.game.timer2.elapsedMs, 100083 + armGapMs, 'chapter includes all time between resume and timer arming');
});
