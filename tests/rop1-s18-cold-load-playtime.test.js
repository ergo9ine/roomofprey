// S18-V03: Cold Continue starts playtime before the saved gas strip loads.
// Native LoadFrame_Process 0x4d79c calls PlaytimeStart 0x3da74, which
// samples MC_knlCurrentTime at 0x3da80 and stores the running anchor at
// [GameFrame+0x28], BEFORE calling GameData_LoadGame 0x3bcdc (at 0x4d85c).
// GameData_LoadGame 0x3bdf8-0x3bdfc calls loadTimer -> TimerOn -> image load
// -> TimerPause, banking the load interval into gas. Then 0x3be08-0x3be14
// restores the playtime accumulator WITHOUT changing the PlaytimeStart anchor.
// Subsequent playtime thus includes the successful strip-load interval.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hostContext } from './helpers/s07-host.js';

function fixture({ remaining = 120000, paused = false, asyncStrip = false, readDelay = 0 } = {}) {
  let wall = 100000, strips = 0, resolveStrip, swaps = 0;
  const restored = { session: { gamePack: { id: 1 } }, timerRemainingMs: remaining, playtimeMs: 60001 };
  const c = hostContext(['loadFromSlot'], {
    GAME_PACK: { id: 1 }, screen: 'title', session: {}, request: 1,
    Date: { now: () => wall },
    // Approved ROP1-B70 (S18-08): the pack-1 playtime anchor samples gameTouchClock.
    gameTouchClock: () => wall,
    terminalBlocksSessionReplacement: () => false,
    quickSaveOwnsInput: () => false, nativeMenu: { isOpen: () => false },
    currentProfile: () => ({}),
    loadGame: () => {
      wall += readDelay;
      return restored;
    },
    nativeUseDataForSession: () => [],
    localStorage: {}, mapsJsonRaw: {}, spritesJsonRaw: {}, imageDimensions: {}, characterData: {}, fingerprint: 'test',
    titleBtn: {}, startBtn: {}, newcycleBtn: {}, pauseBtn: {},
    playtimeMs: 0, lastPlaytimeTick: 0, retainedNativePlaytimeAnchor: 0,
    retainedNativePlaytimePaused: paused,
    timerRun: { remainingMs: 0 }, timerExpired: false, mgTimerStripTask: null,
    pendingCheckpointPlaytimeResume: null,
    gate: { isCurrent: token => token === c.request }, notify() {}, gameStep() {},
    swapSession(next) { swaps++; c.session = next; c.request++; },
    minigameTimerStrip() {
      strips++;
      if (asyncStrip) { c.mgTimerStripTask = new Promise(resolve => { resolveStrip = resolve; }); return null; }
      wall += 7; return {};
    },
  });
  return { c, strips: () => strips, swaps: () => swaps,
    finish(ms = 7) { wall += ms; resolveStrip({}); } };
}

// Cold Continue (retainedNativePlaytimePaused = false): playtime anchor
// should be set before the strip loads, so the 7ms load interval is
// included in subsequent playtime reads.
test('S18-V03: cold Continue sets playtime anchor before strip loads', () => {
  const h = fixture({ paused: false });
  h.c.loadFromSlot('manual:0');
  assert.equal(h.swaps(), 1);
  // playtimeStartAnchor was captured at wall=100000 (before strip load)
  // Strip loaded at wall=100007 (7ms elapsed)
  // The playtime anchor should be 100000, not 100007
  assert.equal(h.c.lastPlaytimeTick, 100000,
    'playtime anchor is set before the strip loads (PlaytimeStart at 0x3da80)');
  assert.equal(h.c.retainedNativePlaytimeAnchor, 100000,
    'retained anchor also uses the pre-load timestamp');
  assert.equal(h.c.playtimeMs, 60001, 'saved accumulator is restored');
  // Gas still banks the load interval
  assert.equal(h.c.timerRun.remainingMs, 120000 - 7, 'gas banks 7ms load');
  assert.equal(h.c.timerRun.bankedElapsedMs, 7);
});

// Warm Continue (retainedNativePlaytimePaused = true): APK retains pre-load
// anchor 100000 even when paused (0x3da84 sets anchor; 0x3be14 restores accumulator).
test('S18-V03: warm Continue retains pre-load anchor with pause bit intact', () => {
  const h = fixture({ paused: true });
  h.c.loadFromSlot('manual:0');
  assert.equal(h.swaps(), 1);
  // APK retains pre-load anchor 100000; pause bit remains true
  assert.equal(h.c.lastPlaytimeTick, 100000,
    'warm load retains pre-load anchor set by PlaytimeStart at 0x3da80');
  assert.equal(h.c.retainedNativePlaytimeAnchor, 100000);
  assert.equal(h.c.retainedNativePlaytimePaused, true, 'pause bit preserved');
});

// Async strip load: cold Continue should still use the pre-load anchor
test('S18-V03: async cold Continue uses pre-load anchor', async () => {
  const h = fixture({ paused: false, asyncStrip: true });
  const loading = h.c.loadFromSlot('manual:0');
  assert.equal(h.swaps(), 0, 'not committed yet');
  h.finish();
  await loading;
  assert.equal(h.swaps(), 1);
  assert.equal(h.c.lastPlaytimeTick, 100000,
    'async cold load still uses the pre-load PlaytimeStart anchor');
  assert.equal(h.c.timerRun.remainingMs, 120000 - 7, 'gas banks 7ms async load');
});

// Checkpoint read delay: with 5ms read and 7ms strip decode, playtime anchor
// is T (100000) and gas bank is 7ms (T+5 to T+12), losing no read time.
test('S18-V03: checkpoint read delay is included in playtime anchor without gas drift', () => {
  const h = fixture({ remaining: 120000, paused: false, readDelay: 5 });
  h.c.loadFromSlot('manual:0');
  assert.equal(h.swaps(), 1);
  assert.equal(h.c.lastPlaytimeTick, 100000,
    'playtime anchor is captured before the 5ms checkpoint file read');
  assert.equal(h.c.retainedNativePlaytimeAnchor, 100000);
  assert.equal(h.c.timerRun.bankedElapsedMs, 7, 'gas banks exactly the 7ms strip decode');
  assert.equal(h.c.timerRun.remainingMs, 120000 - 7);
});

// Unequal adjacent native start samples: PlaytimeStart at T, TimerOn at T+1,
// strip completion at T+8 yield gas bank 7 (not 8).
test('S18-V03: unequal start samples take separate gas-start timestamp (bank=7, not 8)', () => {
  let callIdx = 0;
  const samples = [100000, 100001, 100008];
  const h = fixture({ remaining: 120000, paused: false });
  // Approved ROP1-B70 (S18-08): PlaytimeStart 0x3da80 samples gameTouchClock
  // (sample 1); TimerOn/load bank on the monotonic host clock (samples 2 and 3)
  // after Approved ROP1-B122 (S18-02, round 11).
  const sample = () => samples[Math.min(callIdx++, samples.length - 1)];
  h.c.gameTouchClock = sample;
  h.c.Date = { now: sample };
  h.c.loadFromSlot('manual:0');
  assert.equal(h.swaps(), 1);
  assert.equal(h.c.lastPlaytimeTick, 100000, 'playtime anchor is sample 1 (100000)');
  assert.equal(h.c.retainedNativePlaytimeAnchor, 100000);
  assert.equal(h.c.timerRun.bankedElapsedMs, 7, 'gas banks 100008 - 100001 = 7ms, not 8ms');
  assert.equal(h.c.timerRun.remainingMs, 120000 - 7);
});

// Zero-gas Continue: PlaytimeStart anchor still includes the read interval
test('S18-V03: zero-gas Continue sets playtime anchor before checkpoint read', () => {
  const h = fixture({ remaining: 0, paused: false, readDelay: 5 });
  h.c.loadFromSlot('manual:0');
  assert.equal(h.strips(), 0, 'no strip loaded');
  assert.equal(h.swaps(), 1);
  assert.equal(h.c.lastPlaytimeTick, 100000,
    'playtime anchor is captured before the 5ms read even with zero gas');
  assert.equal(h.c.retainedNativePlaytimeAnchor, 100000);
  assert.equal(h.c.timerRun.remainingMs, 0);
});
