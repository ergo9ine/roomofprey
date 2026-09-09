// Controlled scheduling regression, not a guest replay or pixel-parity proof.
// Actual app functions and its document keydown listener run with a real VM
// and menu. Clock, RAF delivery, audio, chrome, and rendering are explicit
// doubles. Native evidence: KeyPressed only latches; Process resumes at
// 0x3dde8, then the menu-key branch pauses at 0x3d8f8 (return 0x3d8fc).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { parse } from 'espree';
import { GameSession } from '../src/game/vm.js';
import { createPack1NativeRandom } from '../src/game/native-random.js';
import { isUnconfirmedChoiceSnapshot, shortMenuLeafFor } from '../src/game/native-choice-host.js';
import { isOrdinaryPopupAckEvent } from '../src/ui/native-acquisition.js';
import { createNativeMenu, resolveMenuAction } from '../src/ui/native-menu.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { extractRoomHost, loadRoomModules, makeRoomHost } from '../tools/rop-audit/rop1-room-effects-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const modules = await loadRoomModules(root);
const noop = () => {};
const initialRemaining = 12345;

function room() {
  const map = id => ({ id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } });
  const session = new GameSession({ mapsJson: { maps: [map(105), map(106)] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } },
    nativeRandom: createPack1NativeRandom() });
  session.loadMap(105);
  session.drainEffects();
  return session;
}

function inputStatement(appSource, type) {
  const ast = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  const matches = ast.body.filter(node => {
    const call = node.type === 'ExpressionStatement' && node.expression;
    return call?.type === 'CallExpression' && call.callee.type === 'MemberExpression'
      && call.callee.object.name === 'document' && call.callee.property.name === 'addEventListener'
      && call.arguments[0]?.value === type && call.arguments[1]?.type === 'ArrowFunctionExpression';
  });
  assert.equal(matches.length, 1, `use the actual top-level gameplay ${type} listener exactly once`);
  return appSource.slice(...matches[0].range);
}

function make() {
  const { ctx: c } = makeRoomHost(extractRoomHost(source), modules, 275, 206);
  const session = room(), menu = createNativeMenu();
  const paints = [], steps = [], callbacks = new Map(), rafDeliveries = [];
  let now = 1000, queuedFrame = null;
  const body = { tagName: 'BODY' };
  menu.open(0, { timerRunning: true });
  Object.assign(c, { session, maps: session.mapsById, request: 1, lastSnap: session.snapshot(),
    nativeMenu: menu, screen: 'game', paused: false, halt: false, appHidden: false,
    mg: null, secondary: null, miniLoaderOwner: null, pendingActions: [],
    pendingRoomTimerResume: null, pendingNativeMenuOpen: null, pendingNativeQuickSave: null, pendingNativeTitleReturn: null, quickSaveState: null, menuRepaintWanted: null,
    gameTickMs: 55, lastTick: 1000, lastPlaytimeTick: 1000, lastMenuTick: 1000,
    lastQuickRetry: 0, playtimeMs: 0, menuTickCount: 0, MENU_CADENCE_MS: 50,
    timerRun: { running: false, minutes: 5, endsAt: 0, remainingMs: initialRemaining }, timerExpired: false,
    Date: { now: () => now },
    document: { activeElement: body, addEventListener: (type, callback) => {
      assert.equal(callbacks.has(type), false); callbacks.set(type, callback);
    } },
    requestAnimationFrame: callback => { queuedFrame = callback; return rafDeliveries.length + 1; },
    gate: { isCurrent: token => token === c.request }, paintOwner: { busy: () => false },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false, quickSaveRetryDue: () => false,
    terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    minimapController: { isOpen: () => false }, renderer: { invalidate: noop },
    menuAcquireQueue: [], transferDraft: null, armedUseSlot: null, armedCombineSlot: null,
    menuAcquireGen: 0, retireAcquireMount: noop, isOrdinaryPopupAckEvent,
    isUnconfirmedChoiceSnapshot, shortMenuLeafFor, resolveMenuAction,
    closeSecondary: () => { c.secondary = null; }, clearMenuDrafts: noop,
    resetOverviewPresentation: noop, syncChrome: noop, focusCanvas: noop,
    ensureNativeMenuLayer: () => null, revalidateMenuOwnership: noop, unlockAudio: noop,
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    cursorHoldState: { dir: null, startTime: 0, lastTime: 0 },
    movePlayerCursor: modules.actions.movePlayerCursor,
    renderGame: async () => { paints.push({ clock: now, open: menu.isOpen(), frame: c.gameFrame,
      remaining: c.timerRemainingMs(), running: c.timerRun.running }); },
    pauseWithBoundary: error => { throw error; }, reportError: error => { throw error; },
    notify: noop,
  });
  vm.runInContext(extractHostFunctions(source, [
    'moveSessionCursor',
    'closeNativeMenu', 'closeNativeMenuSilent', 'openNativeMenu', 'commitNativeMenuOpen',
    'openReferenceShortcut', 'handleMenuEffect', 'requestMenuPaint',
    'startTimer', 'stopTimer', 'pauseTimer', 'timerRemainingMs', 'shouldResumeTimer',
    'resumeTimer', 'tickTimer', 'nextTickAnchor', 'frameLoop', 'gameTouchClock',
    'pendingQuickSaveIsCurrent', 'processQuickSaveOpen', 'nativeTitleReturnOwnsInput', 'processNativeTitleReturn',
    'isEditableKeyTarget', 'keyActionFor', 'keyContextAllows',
    // Real room-input owners reached by the scheduled Process/Render and the keyup path
    // (731b6076, 16c8763f, 26d8ddcc): the queued menu key lives on the NativeCursorInput owner.
    'currentNativeCursorOwner', 'consumeNativeWorldPoint', 'processNativeCursorInput',
    'syncNativeCursorMovementMode', 'nativeCursorPaintReceipt', 'releaseNativeRoomKey',
    'nativeMapBgmKey', 'serviceNativeMapBgm',
  ]).source, c);
  vm.runInContext(inputStatement(source, 'keydown'), c);
  vm.runInContext(inputStatement(source, 'keyup'), c);
  const tick = session.tick.bind(session);
  session.tick = () => {
    steps.push({ clock: now, running: c.timerRun.running, remaining: c.timerRemainingMs() });
    return tick();
  };
  c.requestAnimationFrame(c.frameLoop);
  const key = (value, code, extra = {}) => {
    const event = { key: value, code, target: body, repeat: false, cancelable: true,
      defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...extra };
    callbacks.get('keydown')(event);
    return event;
  };
  const frame = time => {
    now = time;
    assert.equal(typeof queuedFrame, 'function', 'deliver only an actually requested RAF');
    const callback = queuedFrame; queuedFrame = null; rafDeliveries.push(time); callback(time);
  };
  assert.equal(c.isRoomIdle(session.snapshot()), true);
  return { c, session, menu, paints, steps, key, frame,
    keyup: (key = '7', code = 'Digit7') => callbacks.get('keyup')({ key, code, target: body }), setTime: time => { now = time; }, rafDeliveries };
}

function resumeThroughClose(h) {
  h.key('Escape', 'Escape');
  assert.equal(h.menu.isOpen(), false, 'actual menu cancel effect reaches actual close');
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRemainingMs(), initialRemaining);
  h.frame(1049);
  assert.equal(h.steps.length, 0);
  h.frame(1050);
  assert.equal(h.steps.length, 1);
  assert.deepEqual(h.steps[0], { clock: 1050, running: true, remaining: initialRemaining });
  assert.equal(h.c.timerRun.endsAt, 1050 + initialRemaining);
}

function requestMenu(h, key = '7', code = 'Digit7') {
  const paintsBefore = h.paints.length, ownerTimer = h.c.timerRun;
  h.key(key, code);
  assert.equal(h.menu.isOpen(), false, 'keydown only reserves room menu input');
  assert.equal(h.c.timerRun, ownerTimer, 'input does not pause, replace, or re-anchor gas');
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.paints.length, paintsBefore, 'no keydown menu paint');
  const pending = h.c.pendingNativeMenuOpen;
  assert.ok(pending);
  assert.equal(pending.session, h.c.session);
  assert.equal(pending.request, h.c.request);
  assert.equal(pending.timer, ownerTimer);
  assert.equal(pending.mapId, 105);
  assert.equal(pending.keyboard, true, 'actual raw keydown marks a releasable reservation');
  return pending;
}

test('actual close -> due Process resume -> native7 keydown -> next due Process pauses once', () => {
  const h = make(); resumeThroughClose(h); requestMenu(h);
  const frameBefore = h.c.gameFrame, paintsBefore = h.paints.length;
  h.frame(1104);
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.steps.length, 1);
  assert.equal(h.paints.length, paintsBefore);
  h.frame(1105);
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.menu.snapshot().tab, 1, 'native7 opens overview, not a secondary leaf');
  assert.equal(h.c.secondary, null);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRemainingMs(), initialRemaining - 55);
  assert.equal(h.c.pendingNativeMenuOpen, null);
  assert.equal(h.steps.length, 2, 'preserve the one existing Process tail VM tick after KeyProcess');
  assert.deepEqual(h.steps[1], { clock: 1105, running: false, remaining: initialRemaining - 55 });
  assert.equal(h.c.gameFrame, frameBefore + 1, 'one existing scheduled Process, no fixed frame injection');
  assert.equal(h.paints.length, paintsBefore + 1);
  assert.equal(h.paints.at(-1).remaining, initialRemaining - 55);
  h.frame(1154);
  assert.equal(h.paints.length, paintsBefore + 1, '49ms is not yet a menu Render');
  h.frame(1155);
  assert.equal(h.paints.length, paintsBefore + 2, 'first 50ms menu Render must not be spent initializing its anchor');
  assert.equal(h.c.gameFrame, frameBefore + 2);
  assert.equal(h.c.timerRemainingMs(), initialRemaining - 55);
  assert.equal(h.steps.length, 2);
});

test('native9 and keyboard inventory alias use their actual listener paths without input-time open', () => {
  for (const [key, code, tab] of [['9', 'Digit9', 2], ['i', 'KeyI', 0]]) {
    const h = make(); resumeThroughClose(h); requestMenu(h, key, code); h.frame(1105);
    assert.equal(h.menu.snapshot().tab, tab);
    assert.equal(h.c.timerRemainingMs(), initialRemaining - 55);
    assert.equal(h.steps.length, 2);
  }
});

test('same-owner duplicate menu inputs retain the first reservation and never add a tick', () => {
  const h = make(); resumeThroughClose(h); requestMenu(h);
  h.key('9', 'Digit9'); const pending = h.c.pendingNativeMenuOpen;
  h.key('9', 'Digit9', { repeat: true });
  assert.equal(h.c.pendingNativeMenuOpen, pending);
  assert.equal(pending.tab, 2);
  h.frame(1105);
  assert.equal(h.menu.snapshot().tab, 2);
  assert.equal(h.c.timerRemainingMs(), initialRemaining - 55);
  assert.equal(h.steps.length, 2);
});

for (const [name, replace] of [
  ['request', h => { h.c.request = 2; }],
  ['session with equal map state', h => { h.c.session = room(); h.c.maps = h.c.session.mapsById; h.c.lastSnap = h.c.session.snapshot(); }],
  ['timer with equal scalar values', h => { h.c.timerRun = { ...h.c.timerRun }; }],
  ['map', h => { h.session.loadMap(106); h.session.drainEffects(); h.c.lastSnap = h.session.snapshot(); }],
]) test(`stale pending menu cannot pause/open a replacement ${name}`, () => {
  const h = make(); resumeThroughClose(h); requestMenu(h); replace(h);
  const timer = h.c.timerRun; h.frame(1105);
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.c.pendingNativeMenuOpen, null);
  assert.equal(h.c.timerRun, timer);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.c.timerRun.endsAt, 1050 + initialRemaining);
});

test('a new pause or silent lifecycle cancellation removes pending entry before Process', () => {
  for (const cancel of [h => h.c.pauseTimer(), h => h.c.closeNativeMenuSilent()]) {
    const h = make(); resumeThroughClose(h); requestMenu(h); cancel(h);
    assert.equal(h.c.pendingNativeMenuOpen, null);
    h.frame(1105);
    assert.equal(h.menu.isOpen(), false);
  }
});

test('timer stop/restart makes the old reservation stale without pausing the replacement timer', () => {
  for (const replace of [h => h.c.stopTimer(), h => h.c.startTimer(2, h.c.request)]) {
    const h = make(); resumeThroughClose(h); requestMenu(h); replace(h);
    const timer = h.c.timerRun, running = timer.running, endsAt = timer.endsAt;
    h.frame(1105);
    assert.equal(h.menu.isOpen(), false);
    assert.equal(h.c.pendingNativeMenuOpen, null);
    assert.equal(h.c.timerRun, timer);
    assert.equal(h.c.timerRun.running, running);
    assert.equal(h.c.timerRun.endsAt, endsAt);
    if (!running) assert.equal(h.c.timerRemainingMs(), 0, 'stopped gas cannot be revived');
  }
});

test('actual keyup before the due Process preserves raw keyboard menu entry under ROP1-B90', () => {
  const h = make(); resumeThroughClose(h); requestMenu(h); h.keyup();
  assert.ok(h.c.pendingNativeMenuOpen);
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.c.timerRun.running, true);
  h.frame(1105);
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRemainingMs(), initialRemaining - 55);
  assert.equal(h.steps.length, 2);
});

// Approved ROP1-B88 / ROP1-B90: semantic menu reservation is not cleared by unrelated room keyup.
test('semantic menu activation is not cancelled by an unrelated room keyup', () => {
  const h = make(); resumeThroughClose(h);
  assert.equal(h.c.openNativeMenu(0), true);
  assert.equal(h.c.pendingNativeMenuOpen.keyboard, false);
  h.keyup('ArrowUp', 'ArrowUp');
  assert.ok(h.c.pendingNativeMenuOpen);
  h.frame(1105);
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.c.timerRemainingMs(), initialRemaining - 55);
  assert.equal(h.steps.length, 2);
});


test('ArrowRight displaces the menu reservation and next Process moves cursor while menu remains closed', () => {
  const h = make(); resumeThroughClose(h); const pending = requestMenu(h);
  const before = h.session.snapshot().cursor;
  assert.equal(h.key('ArrowRight', 'ArrowRight').defaultPrevented, true);
  assert.equal(h.c.pendingNativeMenuOpen, null, 'ArrowRight displaces the menu reservation');
  assert.deepEqual(h.session.snapshot().cursor, before, 'movement is deferred until Process');
  h.frame(1105);
  assert.equal(h.menu.isOpen(), false, 'menu remains closed');
  assert.notDeepEqual(h.session.snapshot().cursor, before, 'next Process moves the cursor');
  assert.equal(h.session.snapshot().cursor.x, before.x + 6);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.c.timerRemainingMs(), initialRemaining - 55);
  assert.equal(h.steps.length, 2);
});

test('a reservation made while gas is paused survives the same Process resume identity replacement', () => {
  const h = make(); h.key('Escape', 'Escape'); h.setTime(1020); h.key('7', 'Digit7');
  const pending = h.c.pendingNativeMenuOpen;
  assert.equal(pending.timer.running, false);
  h.frame(1049);
  assert.equal(h.menu.isOpen(), false);
  h.frame(1050);
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.c.timerRemainingMs(), initialRemaining, 'no synthetic pre-Process interval charged');
  assert.deepEqual(h.steps[0], { clock: 1050, running: false, remaining: initialRemaining });
  assert.equal(h.steps.length, 1);
  assert.equal(h.c.pendingNativeMenuOpen, null);
});

// GameFrame_KeyProcess 0x3d7b4 preserves the slot until camera state is zero.
test('ordinary camera reservation retains menu keydown until scrolling ends', () => {
  const h = make(); resumeThroughClose(h);
  h.session.cursorCameraTarget = { x: 24, y: 0 };
  h.key('7', 'Digit7');
  assert.ok(h.c.pendingNativeMenuOpen);
  assert.equal(h.menu.isOpen(), false);
  h.frame(1105);
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.steps.length, 2, 'camera owner keeps its ordinary VM tick');
  for (const time of [1160, 1215, 1270]) h.frame(time);
  assert.equal(h.menu.isOpen(), true);
});


test('camera ownership acquired after reservation defers the same input to idle', () => {
  const h = make(); resumeThroughClose(h); requestMenu(h);
  h.session.cursorCameraTarget = { x: 24, y: 0 }; h.frame(1105);
  assert.ok(h.c.pendingNativeMenuOpen);
  assert.equal(h.menu.isOpen(), false);
  h.frame(1160);
  assert.equal(h.menu.isOpen(), false);
  h.frame(1215); h.frame(1270);
  assert.equal(h.menu.isOpen(), true);
});


test('live unconfirmed choice reference keeps immediate entry and exact choice identity', () => {
  const h = make(); resumeThroughClose(h);
  const choice = { id: 'same-choice', confirmed: false, opcode: 51, selection: 0,
    options: [{ labelText: 'A', questId: 1 }, { labelText: 'B', questId: 2 }] };
  h.session.wait = 'select'; h.session.select = choice;
  h.c.syncChoiceOwner = () => ({ session: h.session, id: choice.id });
  h.key('Escape', 'Escape');
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.menu.snapshot().choiceRef, true);
  assert.equal(h.menu.snapshot().tab, 1);
  assert.equal(h.c.pendingNativeMenuOpen, null);
  assert.equal(h.session.select, choice);
  assert.equal(h.session.wait, 'select');
  assert.equal(h.c.timerRemainingMs(), initialRemaining);
  h.frame(1105);
  assert.equal(h.steps.length, 1, 'choice reference menu freezes room services');
});

for (const pack of [2, 3, 4]) test(`shared host Pack${pack} menu entry retains its immediate legacy contract`, () => {
  const h = make(); resumeThroughClose(h);
  h.session.gamePack = { ...h.session.gamePack, id: pack };
  h.key('7', 'Digit7');
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.menu.snapshot().tab, 1);
  assert.equal(h.c.pendingNativeMenuOpen, null);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRemainingMs(), initialRemaining);
  h.frame(1105);
  assert.equal(h.steps.length, 1);
});

test('negative control reintroduced input-time menu commit is rejected by reservation assertions', () => {
  const h = make(); resumeThroughClose(h);
  vm.runInContext(`const actualRequestMenu = openNativeMenu;
    openNativeMenu = (...args) => {
      const accepted = actualRequestMenu(...args);
      if (pendingNativeMenuOpen) {
        const badOwner = pendingNativeMenuOpen;
        pendingNativeMenuOpen = null;
        commitNativeMenuOpen(badOwner.tab, false);
      }
      return accepted;
    };`, h.c);
  assert.throws(() => requestMenu(h), /keydown only reserves room menu input/,
    'controlled bad local wrapper is detector evidence, not shipped success');
  assert.equal(h.c.timerRemainingMs(), initialRemaining, 'bad input-time pause loses the real subsequent55ms');
});
