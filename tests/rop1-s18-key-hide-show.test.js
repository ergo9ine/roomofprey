import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { NativeCursorInput, isRoomIdle } from '../src/game/player-actions.js';
import { createNativeMenu } from '../src/ui/native-menu.js';
import { canSaveAt } from '../src/storage/saves.js';
import { QUICKSAVE_PHASE_SAVING_OPEN } from '../src/ui/native-quicksave.js';
import { hostContext, settle } from './helpers/s07-host.js';

function fixture() {
  let clock = 1000;
  const session = new GameSession({
    mapsJson: { maps: [{ id: 0, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } }] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 206 } },
  });
  session.loadMap(0); session.drainEffects();
  session.nativeCursorInput = new NativeCursorInput();
  const nativeMenu = createNativeMenu(), paints = [];
  const c = hostContext(['frameLoop', 'nextTickAnchor', 'gameStep',
    'onAppHidden', 'onAppVisible', 'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
    'pauseTimer', 'resumeTimer', 'shouldResumeTimer', 'timerRemainingMs',
    'openNativeMenu', 'commitNativeMenuOpen', 'requestQuickSave', 'moveSessionCursor',
    'pendingQuickSaveIsCurrent', 'processQuickSaveOpen'], {
    GAME_PACK: { id: 1 }, session, nativeMenu, screen: 'game', request: 1,
    gate: { isCurrent: token => token === c.request }, lastSnap: session.snapshot(),
    paused: false, halt: null, mg: null, secondary: null, appHidden: false,
    minimapController: { isOpen: () => false }, isRoomIdle, canSaveAt,
    frameErrorOwnsGameplay: () => false, paintOwner: { busy: () => false },
    quickSaveOwnsInput: () => c.quickSaveState !== null,
    currentNativeCursorOwner: () => ({ input: c.session.nativeCursorInput }),
    pendingNativeMenuOpen: null, pendingNativeQuickSave: null, pendingAppTimerResume: null,
    pendingRoomTimerResume: null, pendingCheckpointPlaytimeResume: null,
    quickSaveState: null, quickSaveGen: 0, quickSavePaint: { seq: 0 }, QUICKSAVE_PHASE_SAVING_OPEN,
    timerRun: { running: true, minutes: 1, remainingMs: 60000, endsAt: 61000 },
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 1000,
    playtimeMs: 0, lastPlaytimeTick: 1000, lastTick: 1000, lastMenuTick: 1000,
    lastQuickRetry: 0, gameTickMs: 55, gameFrame: 0,
    Date: { now: () => clock }, gameTouchClock: () => clock, requestAnimationFrame() {},
    processNativeTitleReturn: () => false, tickTimer() {}, processNativeCursorInput() {},
    serviceNativeMapBgm() {}, consumeNativeChoicePoint() {}, processEffects() {},
    dialogueKeyOf: () => null, lastDialogueKey: null, portraits: { reset() {} },
    syncPlacedBank() {}, lastMapId: 0, ensureTrack() {}, trackKeyFor() {},
    choiceOwner: null, armedCombineSlot: null, transferDraft: null,
    resetOverviewPresentation() {}, syncChrome() {}, hideFrameError() {}, stampQuickSavePaint() {},
    notify(error) { throw new Error(error); },
    pauseWithBoundary(error) { throw error; }, reportError(error) { throw error; },
    renderGame: async () => { paints.push(clock); },
  });
  return { c, paints, time(value) { clock = value; },
    async frame(value) { clock = value; c.frameLoop(value); await settle(); } };
}

// GameFrame_HideNotify 0x3d768 and ShowNotify 0x3d748 only call audio,
// PlaytimePause and TimerPause 0x3d0cc; none clears _iKeyCode 0x8bdf0.
// The next KeyProcess consumes raw55 at 0x3d8f4..0x3d934 (overview tab1)
// or raw48 at 0x3da18..0x3da38 (QuikSave), after both lifecycle callbacks.
for (const kind of ['menu', 'quicksave']) {
  test(`S21-V01: admitted ${kind} survives Hide and Show until the next real Process`, async () => {
    const h = fixture(), c = h.c;
    if (kind === 'menu') assert.equal(c.openNativeMenu(1, { keyboard: true }), true);
    else await c.requestQuickSave({ keyboard: true });
    const admitted = c.timerRun;
    assert.equal(c.session.nativeCursorInput.key.nativeKey, kind === 'menu' ? 55 : 48);
    h.time(1050); c.onAppHidden();
    assert.notEqual(c.timerRun, admitted);
    assert.equal(c.timerRun.running, false);
    assert.equal(c.timerRun.remainingMs, 59950);
    assert.equal(c.session.nativeCursorInput.key?.nativeKey, kind === 'menu' ? 55 : 48);
    if (kind === 'menu') assert.equal(c.pendingNativeMenuOpen?.timer, c.timerRun);
    else assert.equal(c.pendingNativeQuickSave?.timer, c.timerRun);
    const hidden = c.timerRun;
    h.time(2000); c.onAppVisible();
    assert.notEqual(c.timerRun, hidden);
    assert.equal(c.timerRun.running, true);
    if (kind === 'menu') assert.equal(c.pendingNativeMenuOpen?.timer, c.timerRun);
    else assert.equal(c.pendingNativeQuickSave?.timer, c.timerRun);
    await h.frame(2020);
    assert.equal(c.gameFrame, 0, 'Show keeps its independent first-callback deadline');
    assert.equal(c.nativeMenu.isOpen(), false);
    assert.equal(c.quickSaveState, null);
    await h.frame(2021);
    assert.equal(c.gameFrame, 1);
    assert.deepEqual(h.paints, [2021]);
    if (kind === 'menu') {
      assert.equal(c.nativeMenu.isOpen(), true);
      assert.equal(c.nativeMenu.snapshot().tab, 1);
      assert.equal(c.quickSaveState, null);
    } else {
      assert.equal(c.nativeMenu.isOpen(), false);
      assert.equal(c.quickSaveState?.phase, QUICKSAVE_PHASE_SAVING_OPEN);
      assert.equal(c.quickSaveState?.remainingMs, 59929);
    }
    assert.equal(c.timerRun.running, false);
    assert.equal(c.timerRemainingMs(), 59929);
    assert.equal(c.session.nativeCursorInput.key, null, 'KeyProcess consumes the key once');
  });
}

// GameFrame_KeyReleased 0x3d038..0x3d048 clears the slot; ShowNotify 0x3d748 never does.
// DEX lambda$queueKey$2 0x3cec8..0x3ced8 drops hidden UP. Approved ROP1-B81 clears only a
// held direction (GameFrame_IsDirectionKey 0x3c43c: -1..-4, 50, 52, 54, 56) at production Hide.
test('ROP1-B81: production Hide releases direction and Show requires a fresh press', async () => {
  for (const rawKey of [-4, 54]) {
    const h = fixture(), c = h.c, input = c.session.nativeCursorInput;
    c.moveSessionCursor(1, 0, false, rawKey === 54 ? 54 : null);
    assert.equal(input.directionKeys.currentRawKey, rawKey);
    assert.ok(input.directionMove(1050));
    h.time(1050); c.onAppHidden();
    assert.equal(input.key, null);
    assert.equal(input.directionKeys.currentRawKey, null);
    assert.equal(input.directionMove(1100), null);
    h.time(2000); c.onAppVisible(); await h.frame(2021);
    assert.equal(input.directionMove(2021), null);
    h.time(2022); c.moveSessionCursor(1, 0, false, rawKey === 54 ? 54 : null);
    assert.equal(input.directionKeys.currentRawKey, rawKey);
    assert.ok(input.directionMove(2022));
  }
});

// GameFrame_HideNotify 0x3d768 / ShowNotify 0x3d748 preserve non-direction _iKeyCode 0x8bdf0
// (GameFrame_KeyProcess 0x3d938..0x3d950 clears non-direction raw keys on consumption).
test('L23-INT-01: production Hide preserves non-direction room keys in NativeCursorInput', async () => {
  const h = fixture(), c = h.c, input = c.session.nativeCursorInput;
  assert.equal(input.queueKey({ kind: 'reset', nativeKey: 49, startedAt: 1000 }), true);
  h.time(1050); c.onAppHidden();
  assert.equal(input.directionKeys.currentRawKey, 49);
  assert.equal(input.key?.kind, 'reset');
  h.time(2000); c.onAppVisible();
  assert.equal(input.directionKeys.currentRawKey, 49);
  assert.deepEqual(input.takeKey(), { kind: 'reset', nativeKey: 49, startedAt: 1000 });
  assert.equal(input.directionKeys.currentRawKey, null);
});

for (const kind of ['menu', 'quicksave']) {
  test(`S21-V01: Show cannot resurrect a ${kind} admitted for a replaced timer`, async () => {
    const h = fixture(), c = h.c;
    if (kind === 'menu') c.openNativeMenu(1, { keyboard: true });
    else await c.requestQuickSave({ keyboard: true });
    c.timerRun = { ...c.timerRun };
    h.time(1050); c.onAppHidden(); h.time(2000); c.onAppVisible();
    await h.frame(2021);
    assert.equal(c.nativeMenu.isOpen(), false);
    assert.equal(c.quickSaveState, null);
    assert.equal(c.pendingNativeMenuOpen, null);
    assert.equal(c.pendingNativeQuickSave, null);
  });
}
