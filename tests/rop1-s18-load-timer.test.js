import test from 'node:test';
import assert from 'node:assert/strict';
import { hostContext } from './helpers/s07-host.js';
import { nativeS18 } from './helpers/s18-native.js';

function fixture({ remaining = 120000, pack = 1, asyncStrip = false } = {}) {
  let wall = 100000, strips = 0, resolveStrip, swaps = 0;
  const restored = { session: { gamePack: { id: pack } }, timerRemainingMs: remaining, playtimeMs: 123 };
  const c = hostContext(['loadFromSlot'], {
    GAME_PACK: { id: pack }, screen: 'title', session: {}, request: 1,
    Date: { now: () => wall },
    // Approved ROP1-B70 (S18-08): the pack-1 playtime anchor samples gameTouchClock.
    gameTouchClock: () => wall,
    terminalBlocksSessionReplacement: () => false,
    quickSaveOwnsInput: () => false, nativeMenu: { isOpen: () => false },
    currentProfile: () => ({}), loadGame: () => restored, nativeUseDataForSession: () => [],
    localStorage: {}, mapsJsonRaw: {}, spritesJsonRaw: {}, imageDimensions: {}, characterData: {}, fingerprint: 'test',
    titleBtn: {}, startBtn: {}, newcycleBtn: {}, pauseBtn: {},
    playtimeMs: 0, lastPlaytimeTick: 0, retainedNativePlaytimeAnchor: 0, retainedNativePlaytimePaused: false,
    timerRun: { remainingMs: 0 }, timerExpired: false, mgTimerStripTask: null,
    gate: { isCurrent: token => token === c.request }, notify() {}, gameStep() {},
    swapSession(next) { swaps++; c.session = next; c.request++; },
    minigameTimerStrip() {
      strips++;
      if (asyncStrip) { c.mgTimerStripTask = new Promise(resolve => { resolveStrip = resolve; }); return null; }
      wall += 15; return {};
    },
  });
  return { c, strips: () => strips, swaps: () => swaps, finish(ms = 15) { wall += ms; resolveStrip({}); } };
}

// GameData_LoadGame 0x3bdf8..fc reaches GameFrame_loadTimer 0x3d190;
// TimerOn 0x3d15c anchors before image load, TimerPause 0x3d110 banks it.
test('S18-04: positive saved countdown banks timer-strip setup before installing paused time', () => {
  assert.deepEqual(nativeS18('load_timer'), { reads: [100000,100015], images: ['i/_IMG_TN'], remaining: 119985, bank: 15 });
  const h = fixture(); h.c.loadFromSlot('manual:0');
  assert.equal(h.strips(),1); assert.equal(h.swaps(),1);
  assert.equal(h.c.timerRun.remainingMs,119985);
  assert.equal(h.c.timerRun.bankedElapsedMs,15);
  assert.equal(h.c.timerRun.running,false);
});

test('S18-04: browser image decode finishes before committing the paused timer', async () => {
  const h = fixture({ asyncStrip: true }); const loading = h.c.loadFromSlot('manual:0');
  assert.equal(h.swaps(),0); h.finish(); await loading;
  assert.equal(h.swaps(),1); assert.equal(h.c.timerRun.remainingMs,119985);
});

test('S18-04: depleted loads retain the armed limit; stale loads cannot replace a new owner', async () => {
  const exhausted = fixture({ remaining: 1 }); exhausted.c.loadFromSlot('manual:0');
  assert.equal(exhausted.c.timerRun.remainingMs,-14); assert.equal(exhausted.c.timerRun.minutes,1);
  const stale = fixture({ asyncStrip: true }); const loading = stale.c.loadFromSlot('manual:0');
  stale.c.request++; stale.finish(); await loading; assert.equal(stale.swaps(),0);
});

test('S18-04: disarmed timers and other packs keep their existing restore path', () => {
  for (const options of [{ remaining: 0 }, { pack: 2 }]) {
    const h = fixture(options); h.c.loadFromSlot('manual:0');
    assert.equal(h.strips(),0); assert.equal(h.swaps(),1);
    assert.equal(h.c.timerRun.remainingMs,options.remaining ?? 120000);
  }
});
