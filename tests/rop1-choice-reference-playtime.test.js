import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'espree';
import { createNativeMenu } from '../src/ui/native-menu.js';
import { isUnconfirmedChoiceSnapshot, shortMenuLeafFor } from '../src/game/native-choice-host.js';
const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const functions = ['frameLoop', 'commitNativeMenuOpen', 'closeNativeMenu', 'nextTickAnchor',
  'openNativeMenu', 'openReferenceShortcut', 'saveToSlot'].map(name => {
  const n = ast.body.map(n => n.type === 'ExportNamedDeclaration' ? n.declaration : n)
    .find(n => n?.type === 'FunctionDeclaration' && n.id.name === name);
  return source.slice(...n.range);
}).join('\n');
function fixture({ inheritedPause = false, ref = true, pack = 1, open = true,
  startClock = 100, lastTick = 100 } = {}) {
  let clock = startClock;
  const menu = createNativeMenu(), choice = Object.freeze({ id: 1, selected: 1 });
  const snap = { wait: ref ? 'select' : null, select: ref ? choice : null };
  const session = { gamePack: { id: pack }, snapshot: () => snap, nativeCursorNeedsCheck: false };
  const calls = [];
  const c = vm.createContext({ nativeMenu: menu, session, lastSnap: snap, GAME_PACK: { id: pack },
    request: 1, screen: 'game', requestAnimationFrame() {}, appHidden: false,
    pendingOverviewMenuPoint: null, pendingItemMenuPoint: null, pendingCharSelPoint: null,
    choiceOwner: { pendingPoint: null }, retainedNativePlaytimePaused: inheritedPause,
    retainedNativePlaytimeAnchor: 0, retainedNativeChoiceRefPlaytime: false,
    playtimeMs: 0, lastPlaytimeTick: lastTick, lastTick, lastMenuTick: lastTick,
    gameTickMs: 55, MENU_CADENCE_MS: 50, gameFrame: 0, menuTickCount: 0,
    pendingRoomTimerResume: null, pendingCheckpointPlaytimeResume: null,
    timerRun: { running: true, remainingMs: 5000 }, paused: false, halt: false, mg: null,
    secondary: null, menuRepaintWanted: null, lastPanelSig: null,
    quickSaveState: null, minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    pauseTimer() { c.timerRun.running = false; }, resetOverviewPresentation() {},
    armedCombineSlot: null, transferDraft: null, syncChrome() {}, requestMenuPaint() {},
    gameTouchClock: () => clock, Date: { now: () => clock },
    processNativeTitleReturn: () => false, paintOwner: { busy: () => false },
    renderGame: async () => calls.push('paint'), revalidateMenuOwnership() {},
    closeSecondary() {}, clearMenuDrafts() {}, renderer: { invalidate() {} },
    isRoomIdle: s => s.wait == null, isUnconfirmedChoiceSnapshot, shortMenuLeafFor,
    syncChoiceOwner: () => ({ session, id: snap.select?.id ?? null }),
    notify() {}, secondaryOpened: [],
    openSecondary(kind, options) { c.secondary = { kind, ...options }; c.secondaryOpened.push(kind); return true; },
    audioOwner: { markNativeRoomReturn() {} },
    focusCanvas() {}, lastQuickRetry: 0, tickTimer() { calls.push('gas'); },
    gameStep() { calls.push('process'); },
    resumeTimer() {}, timerRemainingMs: () => 0, mapTitleText: () => null,
    canSaveAt: () => ({ ok: true }), saveGame(storage, slot, sessionIn, options) {
      c.savedPlaytimes.push(options.playtimeMs); return {};
    },
    savedPlaytimes: [], localStorage: {}, QUICK_SLOT: 'quick1', fingerprint: null,
  });
  vm.runInContext(functions, c); if (open) c.commitNativeMenuOpen(1, ref, false);
  return { c, calls, choice, snap, frame(now) { clock = now; c.frameLoop(now); } };
}

// Native: GameFrame_KeyProcess pauses playtime and gas before the room
// notebook (GameFrame_TimerPause 0x3d0cc at 0x3d8f8, GameFrame_PlaytimePause
// 0x3d6d8 at 0x3d900, then GMenuFrame_OnMsgGameMenu 0x3b2b8 at 0x3d924).
// EventMgr_KeyPressed 0x37a04..0x37a34 opens the same GMenuFrame from an
// unconfirmed choice (0x37a2c mov r0,#1 -> 0x3b2b8; 0x37/0x39 -> 0x3b26c)
// without either pause; GMenuFrame_KeyPressed CLR 0x3b1b0 -> 0x3b1f4 ->
// EventMgr_OnMsgEvent 0x377f0 returns without a clock call.
// Approved ROP1-B233 (S18-V02) corrects that: the choice notebook and the
// 7/9 short menus bank the running span and pause, and the return to the
// choice restarts the clock, so only the dwell is excluded.
test('Approved ROP1-B233 (S18-V02): choice-reference dwell is excluded from playtime', () => {
  const h = fixture({ open: false });
  h.frame(1100);
  assert.equal(h.c.playtimeMs, 1000, '1000 ms of play before the notebook');
  assert.equal(h.c.retainedNativePlaytimePaused, false);
  assert.equal(h.c.commitNativeMenuOpen(1, true, false), true);
  assert.equal(h.c.retainedNativePlaytimePaused, true, 'the choice notebook pauses the play-time clock');
  h.frame(61100);
  assert.equal(h.c.playtimeMs, 1000, 'the 60 s dwell is not play time');
  h.c.closeNativeMenu();
  assert.equal(h.c.retainedNativePlaytimePaused, false, 'EventMgr_OnMsgEvent return restarts the clock');
  assert.equal(h.c.lastPlaytimeTick, 61100);
  h.frame(61600);
  assert.equal(h.c.playtimeMs, 1500, '500 ms of play after the notebook');
  assert.strictEqual(h.snap.select, h.choice);
  assert.equal(h.choice.selected, 1);
});

test('Approved ROP1-B233 (S18-V02): the 7 and 9 short menus exclude their dwell too', () => {
  for (const action of ['chars', 'keywords']) {
    const h = fixture({ open: false });
    h.frame(1100);
    assert.equal(h.c.playtimeMs, 1000);
    assert.equal(h.c.openReferenceShortcut(action), true, `${action}: the choice shortcut opens`);
    assert.deepEqual(h.c.secondaryOpened, [action === 'chars' ? 'char' : 'keyword']);
    assert.equal(h.c.retainedNativePlaytimePaused, true, `${action}: the shortcut pauses the clock`);
    h.frame(61100);
    assert.equal(h.c.playtimeMs, 1000, `${action}: dwell excluded`);
    h.c.closeNativeMenu();
    assert.equal(h.c.retainedNativePlaytimePaused, false, `${action}: return restarts the clock`);
    h.frame(61600);
    assert.equal(h.c.playtimeMs, 1500, `${action}: only play time is counted`);
  }
});

test('Approved ROP1-B233 (S18-V02): a save after the choice stores the corrected play time', () => {
  const h = fixture({ open: false });
  h.frame(1100);
  h.c.commitNativeMenuOpen(1, true, false);
  h.frame(61100);
  h.c.closeNativeMenu();
  h.frame(61600);
  assert.equal(h.c.playtimeMs, 1500);
  // The choice resolved back to room idle before the manual save.
  h.snap.wait = null; h.snap.select = null;
  h.c.saveToSlot('slot1');
  assert.deepEqual(h.c.savedPlaytimes, [1500], 'saveGame receives the corrected play time');
});

test('Approved ROP1-B233 (S18-V02): an inherited pause and ordinary notebook entries still exclude dwell', () => {
  for (const options of [{ inheritedPause: true }, { ref: false }]) {
    const h = fixture(options); h.frame(1000);
    assert.equal(h.c.playtimeMs, 0);
    assert.equal(h.c.retainedNativePlaytimePaused, true);
    h.c.closeNativeMenu();
    assert.equal(h.c.retainedNativePlaytimePaused, true,
      'a pause already in force (and the room notebook resume path) stays paused');
  }
});

// GMenuFrame_Initialize @0x3b208 sets period to 50ms; GMenuFrame_KeyPressed @0x3b144
// / Cancel @0x3b1f4 returns to EventMgr without restoring gameTickMs.
// Under Approved ROP1-B27 (S10-03), closeNativeMenu restores gameTickMs for choiceRef.
test('Approved ROP1-B27 (S10-03): closing choice-reference notebook restores gameTickMs period', () => {
  const h = fixture({ ref: true });
  h.c.frameLoop.nativeTimer = { period: 50 };
  assert.equal(h.c.nativeMenu.snapshot().choiceRef, true);
  h.c.closeNativeMenu();
  assert.equal(h.c.frameLoop.nativeTimer.period, 55);
});
