// S18-R4-01: Quick-save pauses gas once and uses the frozen remainder for
// both the HUD and the checkpoint. Native GameFrame_KeyProcess 0x3da18:
// TimerPause(1) at 0x3da1c, PlaytimePause(1) at 0x3da24, QuikSave_OnMsgOpen
// at 0x3da28. TimerPause(1) 0x3d10c-0x3d128 samples MC_knlCurrentTime once
// and banks elapsed; getTimerLimit 0x3d09c reads limit-bank. SaveGame
// 0x3bf64-0x3bf70 serializes that same getTimerLimit return value.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { appSource, hostContext } from './helpers/s07-host.js';
import {
  QUICKSAVE_PHASE_SAVING_OPEN,
  QUICKSAVE_PHASE_SAVING_WRITE,
  QUICKSAVE_PHASE_DONE,
  QUICKSAVE_DONE_TEXT_ID,
} from '../src/ui/native-quicksave.js';

function fixture() {
  let wall = 1000;
  const c = hostContext([
    'processQuickSaveOpen', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
    'timerRemainingMs', 'pendingQuickSaveIsCurrent', 'quickSaveIsCurrent',
    'quickSaveOwnsInput', 'quickSavePhase', 'stampQuickSavePaint',
  ], {
    GAME_PACK: { id: 1 }, screen: 'game', session: { gamePack: { id: 1 },
      snapshot: () => ({ wait: null, mapId: 17, cursorCameraTarget: null }) },
    QUICKSAVE_PHASE_SAVING_OPEN,
    QUICKSAVE_PHASE_SAVING_WRITE,
    QUICKSAVE_PHASE_DONE,
    QUICKSAVE_DONE_TEXT_ID,
    request: 1, paused: false, halt: null, mg: null, secondary: null,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    frameErrorOwnsGameplay: () => false, quickSaveOwnsInput: () => false,
    canSaveAt: () => ({ ok: true }), isRoomIdle: () => true,
    Date: { now: () => wall },
    // Approved ROP1-B70 (S18-08): the pack-1 playtime sample reads gameTouchClock.
    gameTouchClock: () => wall,
    timerRun: { running: true, minutes: 10, endsAt: 601000, remainingMs: 600000,
      bankedElapsedMs: 0 },
    timerExpired: false,
    lastPlaytimeTick: 1000, playtimeMs: 0, retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 1000,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null,
    pendingRoomTimerResume: null, pendingCheckpointPlaytimeResume: null,
    quickSaveGen: 0, quickSaveState: null,
    quickSavePaint: { gen: 0, seq: 0, phase: 0 },
    gate: { isCurrent: token => token === 1 },
    canvas: { setAttribute() {} }, hideFrameError() {}, syncChrome() {},
    lastPanelSig: null,
  });
  return { c, setWall(v) { wall = v; } };
}

// The key assertion: with successive clock reads T+60000 and T+60001 (as in a
// normal millisecond-boundary crossing), both the paused timer and the saved
// checkpoint must hold the same remainder. Native uses one sample inside
// TimerPause; the port must not take a separate pre-pause sample.
test('S18-R4-01: quick-save uses the paused remainder, not a pre-pause read', () => {
  const { c, setWall } = fixture();
  // Timer was started at wall=1000 with 10min. At wall=61000, 60s elapsed.
  setWall(61000);
  const owner = { session: c.session, token: 1, timer: c.timerRun,
    mapId: 17, gen: 0, keyboard: true };
  const result = c.processQuickSaveOpen(1, owner);
  assert.equal(result, true);
  // The paused timer's remainingMs (from pauseTimer's Date.now sample) must
  // equal the quickSaveState.remainingMs that will be serialized to the save.
  assert.equal(c.timerRun.running, false, 'gas must be paused');
  assert.equal(c.quickSaveState.remainingMs, c.timerRun.remainingMs,
    'saved remainder must match the frozen HUD/resume value');
});

test('S18-R4-01: millisecond crossing does not split the saved and paused remainder', () => {
  let callIndex = 0;
  const samples = [61000, 61001, 61002]; // successive close reads
  const { c } = fixture();
  c.Date = { now: () => samples[Math.min(callIndex++, samples.length - 1)] };
  c.gameTouchClock = c.Date.now;
  const owner = { session: c.session, token: 1, timer: c.timerRun,
    mapId: 17, gen: 0, keyboard: true };
  c.processQuickSaveOpen(1, owner);
  // Both must be the same value, derived from the single pauseTimer read.
  assert.equal(c.quickSaveState.remainingMs, c.timerRun.remainingMs,
    'save and HUD use the same banked value even across a ms boundary');
});

// Native order: gas pause before playtime pause. After processQuickSaveOpen,
// retainedNativePlaytimePaused must be true and the accumulated interval must
// be banked into playtimeMs.
test('S18-R4-01: gas pauses before playtime in the quick-save open path', () => {
  const { c, setWall } = fixture();
  c.lastPlaytimeTick = 1000;
  setWall(61000);
  const owner = { session: c.session, token: 1, timer: c.timerRun,
    mapId: 17, gen: 0, keyboard: true };
  c.processQuickSaveOpen(1, owner);
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.playtimeMs, 60000, 'playtime banked from lastPlaytimeTick to wall');
  assert.equal(c.timerRun.running, false, 'gas is paused');
  // The quickSaveState playtimeMs includes the just-banked interval
  assert.equal(c.quickSaveState.playtimeMs, 60000);
});
