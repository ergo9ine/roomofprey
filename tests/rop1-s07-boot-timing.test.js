import test from 'node:test';
import assert from 'node:assert/strict';
import { hostContext } from './helpers/s07-host.js';
import { createStartupSplash, splashTickDue } from '../src/ui/native-startup-splash.js';

function fixture(pack = 1) {
  let clock = 1000;
  const ticks = [];
  const c = hostContext(['enterStartupSplash', 'frameLoop', 'nextTickAnchor', 'onAppHidden', 'onAppVisible'], {
    GAME_PACK: { id: pack }, request: 1, screen: 'loading', appHidden: false,
    splash: null, splashArt: null, splashTitleReady: false, splashShownThisBoot: false,
    lastSplashTick: 0, titleFrame: 0, startBtn: {}, lastPanelSig: null,
    createStartupSplash, splashTickDue, SPLASH_CADENCE_MS: 50,
    // MIDASKernelManager::currentTime 0x690b8 reads ftime for timer samples.
    Date: { now: () => clock },
    gameTouchClock: () => clock, requestAnimationFrame() {},
    renderer: { invalidate() {} }, syncChrome() {}, paintStartupLoader() {},
    splashOwnerTick() { ticks.push(clock); }, reportError(error) { throw error; },
    lastTick: 0, lastPlaytimeTick: 0, pauseTimerForAppHide() {}, resumeTimerAfterAppShow() {},
  });
  return { c, ticks, set(value) { clock = value; }, frame(value) { clock = value; c.frameLoop(value); } };
}

// onStartApp 0x569e4..0x569f0 installs loader2, then MyTimer_setTimer;
// MyTimer_setTimer 0x56848..0x56858 schedules 30ms before the 50ms menu period.
// S18-R32-01: the boot alarm is the same one-shot as the Show alarm
// (MainFrame_ShowNotify 0x4e264), so MIDASKernelManager::timerLoop 0x6913c
// admits it strictly at now+10>due: 1020 waits (equality), 1021 fires, then
// the steady 50ms grid runs from that callback (1071).
test('S07-01/B133/S18-R32-01: cached loader2 starts at 1021ms, then retains the 50ms menu cadence', () => {
  const h = fixture();
  h.c.enterStartupSplash(1);
  h.frame(1019); assert.deepEqual(h.ticks, []);
  h.frame(1020); assert.deepEqual(h.ticks, [], 'timerLoop 0x6913c strict +10: equality waits');
  h.frame(1021); assert.deepEqual(h.ticks, [1021]);
  h.frame(1070); assert.deepEqual(h.ticks, [1021]);
  h.frame(1071); assert.deepEqual(h.ticks, [1021, 1071]);
});

test('S07-01: other packs keep their startup anchor', () => {
  const h = fixture(2);
  h.c.enterStartupSplash(1);
  assert.equal(h.c.lastSplashTick, 0);
});

// MainFrame_HideNotify 0x4e294 unsets the timer; ShowNotify0x4e264 calls
// MyTimer_setTimer0x56848..0x56858, giving both loader and HandsOn 30ms.
// Approved ROP1-B133 (S21-V01): Show first callback (2021, strict now+10>due) stays; steady 50ms waits for 2071.
for (const presented of [false, true]) test(`S07-07/B133: splash resume rearms30ms (presented=${presented})`, () => {
  const h = fixture(); h.c.enterStartupSplash(1);
  if (presented) { h.c.splash.loadWhat = 0; h.c.splash.notePaintSuccess(0); }
  h.c.onAppHidden(); h.frame(1999); assert.deepEqual(h.ticks, []);
  h.set(2000); h.c.onAppVisible();
  h.frame(2000); h.frame(2020); assert.deepEqual(h.ticks, []);
  h.frame(2021); assert.deepEqual(h.ticks, [2021]);
  h.frame(2061); assert.deepEqual(h.ticks, [2021]);
  h.frame(2062); assert.deepEqual(h.ticks, [2021], 'B133: deadline-9 waits');
  h.frame(2071); assert.deepEqual(h.ticks, [2021, 2071]);
  h.set(2090); h.c.onAppVisible();
  h.frame(2130); assert.deepEqual(h.ticks, [2021, 2071, 2130], 'duplicate show never rearms');
});
