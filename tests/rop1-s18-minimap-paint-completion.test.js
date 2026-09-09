import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { hostContext, settle } from './helpers/s07-host.js';

function fixture() {
  let clock = 1000, completePaint;
  const paints = [];
  const session = new GameSession({
    mapsJson: { maps: [{ id: 0, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } }] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 206 } },
  });
  session.loadMap(0); session.drainEffects();
  const c = hostContext(['frameLoop', 'nextTickAnchor', 'gameStep', 'createMinimapController'], {
    GAME_PACK: { id: 1 }, screen: 'game', request: 1, session,
    lastSnap: session.snapshot(), lastTick: 1000, lastMenuTick: 1000, gameTickMs: 55,
    gameFrame: 0, lastQuickRetry: 0, lastPlaytimeTick: 1000, playtimeMs: 0,
    retainedNativePlaytimePaused: false, pendingRoomTimerResume: null,
    pendingNativeMenuOpen: null, pendingNativeQuickSave: null, quickSaveState: null,
    timerRun: { running: false, minutes: 0, remainingMs: 0 },
    paused: false, halt: null, appHidden: false, mg: null, secondary: null,
    nativeMenu: { isOpen: () => false }, quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false, paintOwner: { busy: () => false },
    gate: { isCurrent: token => token === c.request }, requestAnimationFrame() {},
    Date: { now: () => clock }, gameTouchClock: () => clock,
    processNativeTitleReturn: () => false, pendingQuickSaveIsCurrent: () => false,
    isRoomIdle: snap => snap.wait === null, tickTimer() {}, processNativeCursorInput() {},
    serviceNativeMapBgm() {}, consumeNativeChoicePoint() {}, processEffects() {},
    dialogueKeyOf: () => null, lastDialogueKey: null, portraits: { reset() {} },
    syncPlacedBank() {}, lastMapId: 0, ensureTrack() {}, trackKeyFor() {},
    pauseWithBoundary(error) { throw error; }, reportError(error) { throw error; },
    renderGame() { throw new Error('minimap owns this Render'); },
  });
  c.minimapController = c.createMinimapController({
    getSession: () => c.session, getSnapshot: s => s.snapshot(),
    getToken: () => c.request, isCurrent: token => token === c.request,
    buildPlan: () => ({ available: true }), timerRunning: () => false,
    isSceneBusy: () => false, onPauseTimer() {}, onResumeTimer() {},
    syncChrome() {}, focusClose() {}, focusGame() {}, repaintScene() {},
    notify(error) { throw new Error(error); },
    paint() {
      paints.push(clock);
      return new Promise(resolve => { completePaint = resolve; });
    },
  });
  return { c, paints, frame(time) { clock = time; c.frameLoop(time); },
    async complete(time) { clock = time; completePaint('painted'); await settle(); } };
}

// timerCB 0x56894..0x568d0 finishes Process/Render/flush/audio before
// MyTimer_setTimerAfterPaint 0x567dc..0x567ec applies max(30, period-elapsed).
// MIDASKernelManager::timerLoop 0x6913c..0x69224 requires now+10>deadline.
for (const entry of ['already open', 'opened by gameStep']) {
  test(`S18-01/S21-01/S06-05/S04-12: real minimap ${entry} waits for paint before rearming`, async () => {
    const h = fixture(), c = h.c;
    if (entry === 'already open') c.minimapController.open({ paint: false });
    else c.pendingNativeMenuOpen = {
      session: c.session, request: c.request, timer: c.timerRun, mapId: 0, kind: 'minimap',
    };
    h.frame(1055); await settle();
    assert.equal(c.minimapController.isOpen(), true);
    assert.deepEqual(h.paints, [1055]);
    assert.equal(c.gameFrame, 1);
    assert.equal(c.frameLoop.nativeTimer.busy, true, 'Render owns the timer until the actual paint settles');
    h.frame(1150); assert.equal(c.gameFrame, 1);
    await h.complete(1200);
    assert.equal(c.frameLoop.nativeTimer.busy, false);
    assert.equal(c.frameLoop.nativeTimer.deadline, 1230);
    // S19-V01: MyTimer_setTimerAfterPaint 0x567dc..0x567e8 clamped delay to 30 (due = armNow 1200 + 30 = 1230).
    // Approved ROP1-B266 (S18-01, round 25): the work-145 true floor arms pace 1230, so due-10 (1220) and due-9 (1221) both wait and the pace boundary admits.
    assert.equal(c.frameLoop.nativeTimer.paceDeadline, 1230, 'ROP1-B266: the true floor carries the pace boundary');
    h.frame(1200); h.frame(1221); await settle();
    assert.deepEqual(h.paints, [1055]);
    assert.equal(c.gameFrame, 1);
    h.frame(1230); await settle();
    assert.deepEqual(h.paints, [1055, 1230]);
    assert.equal(c.gameFrame, 2);
    await h.complete(1230);
    // The second minimap callback was admitted at the pace deadline 1230
    // (on-time start), so MyTimer_setTimerAfterPaint 0x56794..0x567e8
    // computes max(30, 55 - (1230 - 1230)) = 55 and MC_knlSetTimer 0x620cc
    // arms armNow 1230 + 55 = 1285.
    assert.equal(c.frameLoop.nativeTimer.deadline, 1285);
  });
}
