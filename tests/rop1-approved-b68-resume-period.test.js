import test from 'node:test';
import assert from 'node:assert/strict';
import { hostContext } from './helpers/s07-host.js';

function fixture(owner, period, pack = 1, pendingLoader = null, gameTick = period) {
  const menu = owner === 'notebook';
  const c = hostContext(['onAppHidden', 'onAppVisible', 'pauseTimerForAppHide', 'resumeTimerAfterAppShow'], {
    GAME_PACK: { id: pack }, screen: ['title', 'splash'].includes(owner) ? owner : 'game',
    request: 1, session: { gamePack: { id: pack }, pendingLoader,
      snapshot: () => ({ wait: owner === 'room' ? null : owner }) },
    lastSnap: { wait: owner === 'room' ? null : owner }, appHidden: false,
    pendingAppTimerResume: null, timerRun: { running: false }, gameTickMs: gameTick,
    lastTick: 0, lastSplashTick: 0, lastPlaytimeTick: 0, TITLE_CADENCE_MS: 50,
    mg: owner === 'minigame' ? { controller: { nativeAppTimer: true, session: {} } } : null,
    nativeMenu: { isOpen: () => menu }, minimapController: { isOpen: () => owner === 'minimap' },
    quickSaveOwnsInput: () => owner === 'quicksave', isRoomIdle: snap => snap.wait === null,
    pauseTimer() {}, resumeTimer() {}, gameTouchClock: () => 1000, Date: { now: () => 1000 },
    frameLoop: Object.assign(() => {}, { nativeTimer: { period: menu ? 50 : period, epoch: 0 } }),
  });
  return c;
}

// MainFrame_ShowNotify 0x4e260..264 calls owner Show before setTimer;
// MyTimer_setTimer 0x56848 arms 30ms, then 0x56864 overwrites rate with20fps.
// ROP1-B68 keeps the owner's selected game rate, or the menu's50ms rate.
// S18-03: the approved correction preserves the live period instead of
// recomputing it, so a state the APK did not corrupt stays untouched.
test('ROP1-B68: real Hide/Show keeps selected speed for every gameplay owner', () => {
  for (const owner of ['room', 'dialogue', 'select', 'minigame', 'minimap', 'quicksave', 'gameover', 'credits']) {
    for (const period of [45, 55, 71, 100, 166]) {
      const c = fixture(owner, period);
      c.onAppHidden(); c.onAppVisible();
      assert.equal(c.frameLoop.nativeTimer.period, period, `${owner}/${period}`);
      assert.equal(c.frameLoop.nativeTimer.deadline, 1030);
    }
  }
});

test('ROP1-B68: title, splash and notebook Show preserve their 50ms menu rate', () => {
  for (const owner of ['title', 'splash', 'notebook']) {
    // gameTickMs is 166, so a Show that installed the game rate would show up.
    const c = fixture(owner, 50, 1, null, 166);
    c.onAppHidden(); c.onAppVisible();
    assert.equal(c.frameLoop.nativeTimer.period, 50);
    assert.equal(c.frameLoop.nativeTimer.deadline, 1030);
  }
});

// S18-03: a pending kind-6 loader keeps the live (title/menu) period until
// LoadFrame_Finalize 0x4d694 installs the game rate, matching the APK where the
// Show-time 20fps overwrite was a no-op in this state.
test('ROP1-B68: a pending kind-6 loader keeps the live 50ms period across Show', () => {
  for (const reason of ['new-game', 'checkpoint-load']) {
    // The live title period is 50ms and the selected game rate is 166ms.
    const c = fixture('room', 50, 1, { kind: 6, reason }, 166);
    c.onAppHidden(); c.onAppVisible();
    assert.equal(c.frameLoop.nativeTimer.period, 50, reason);
    assert.equal(c.frameLoop.nativeTimer.deadline, 1030);
  }
  // The gameover-nextcycle loader already runs at the game rate and keeps it.
  const next = fixture('room', 166, 1, { kind: 6, reason: 'gameover-nextcycle' });
  next.onAppHidden(); next.onAppVisible();
  assert.equal(next.frameLoop.nativeTimer.period, 166);
});

test('ROP1-B68: a timer created by Show is armed from the owner state', () => {
  const c = fixture('room', 71);
  c.frameLoop.nativeTimer = { epoch: 0 };
  c.onAppHidden(); c.onAppVisible();
  assert.equal(c.frameLoop.nativeTimer.period, 71);
  assert.equal(c.frameLoop.nativeTimer.deadline, 1030);
});

test('ROP1-B68: non-pack1 Show keeps its existing host timer period', () => {
  for (let pack = 2; pack <= 6; pack += 1) {
    const c = fixture('room', 166, pack);
    c.onAppHidden(); c.onAppVisible();
    assert.equal(c.frameLoop.nativeTimer.period, 166);
  }
});
