/**
 * S22-K01 rule (orchestrator ruling, follow-up round 2): the literal '#'
 * and '*' characters are the phone's # and * keys on key-down in every
 * pack-1 owner, however the keyboard layout produces them (Shift+3 and
 * Shift+8 on the common layouts), while the plain Digit3/Digit8 keys keep
 * their native digits and every OTHER shifted digit-row key is its digit.
 *
 * Native:
 * - MainActivity.toWipiKey (classes.dex code_off 0x3d634) maps Android
 *   KEYCODE_3/8 (10/15) to WIPI 51/56 ('3'/'8'), KEYCODE_STAR/POUND
 *   (17/18) to 42/35 ('*'/'#'), and never reads Shift (getMetaState is not
 *   called from dispatchKeyEvent 0x3d574). A PC keyboard has no separate
 *   #/* key, so the browser adapter keeps the literal characters as those
 *   phone keys; plain 3/8 still produce the native digits.
 * - EventMgr_KeyPressed 0x378fc accepts only isOkKey, raw DPAD_DOWN (-2,
 *   0x379a4) and '#' (0x379ac); MiniGame_KeyProc ID2 0x548bc..0x548c4
 *   (sub #0x31 / cmp #8 -> MiniGame_Puz_MovCheck 0x52f38) treats 0x31..0x39
 *   as cells; ID3 table 0x5446c (+0x10 index) sends '*' 42 to 0x54b88
 *   (layer 0), '0' 48 to 0x54bc0 (layer 1), '#' 35 to 0x54c38 (layer 2);
 *   the lock table 0x547b0 routes its digit pairs through key_UpDown
 *   0x515f0. Symbols are unused in ID2/ID4-6.
 * - GameFrame_KeyReleased 0x3cfe4 clears the held key on ANY key-up, and
 *   the forwarded UP code never changes with Shift: a key-up ends the hold
 *   the same physical key started (S22-K04).
 *
 * The tests drive production paths: the real src/app.js keydown listener
 * and real GameSession for the host owners, the real S05 host with the real
 * cursor/minimap owners for the room, and createMiniGameController for the
 * puzzle, slate and lock minigames.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { createPack1NativeRandom } from '../src/game/native-random.js';
import {
  cycleUseItem, dismissAcquisition, isRoomIdle, movePlayerCursor,
} from '../src/game/player-actions.js';
import { shortMenuLeafFor } from '../src/game/native-choice-host.js';
import { loadCatalogs } from '../src/resources/catalogs.js';
import {
  acquisitionIdentityOf, isOrdinaryPopupAckEvent, popupAckStillValid,
} from '../src/ui/native-acquisition.js';
import { isPhoneKeyEvent } from '../src/ui/native-phone-keys.js';
import { quickSaveHashKeyRoute, quickSaveKeyDecision } from '../src/ui/native-quicksave.js';
import { createMiniGame, createMiniGameController } from '../src/minigames/index.js';
import { makeS05Host } from './helpers/s05-input-host.js';
import { fnSource, listenerSource } from './helpers/host-input-source.js';

const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
const BODY = { tagName: 'BODY' };

// ---------------------------------------------------------------- host owners

function map(id, command) {
  return {
    id, imageId: 0, musicId: 0, doors: [], sprites: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: Buffer.from(command).toString('hex') }] },
    strings: { entries: [{ id: 7, text: 'NEXT BODY' }, { id: 8, text: 'YES' }, { id: 9, text: 'NO' }] },
  };
}

/**
 * Real app.js keydown listener over a real GameSession for the dialogue,
 * delay, acquisition-popup, quicksave and in-game menu owners (same shape as
 * tests/rop1-s22-k02/k03/k05). The downstream presentation owners are not
 * under test here; their entry points are spied so an owner action is
 * observable.
 */
function makeGameHost(command, { quickSave = false, menu = false } = {}) {
  const session = new GameSession({
    mapsJson: { maps: [map(106, [...command, 14, 4]), map(2, [14, 5])] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 320 } },
    nativeRandom: createPack1NativeRandom(),
  });
  session.loadMap(106);
  const out = { acks: 0, minimapToggles: 0, menuCalls: [] };
  const menuStub = {
    isOpen: () => menu,
    snapshot: () => ({ noticeKind: null }),
    move: (direction) => out.menuCalls.push(['move', direction]),
    confirm: () => { out.menuCalls.push(['confirm']); return []; },
    cancel: () => { out.menuCalls.push(['cancel']); return []; },
    touchTab: (tab) => { out.menuCalls.push(['touchTab', tab]); return []; },
  };
  const c = {
    document: { activeElement: null },
    GAME_PACK: { id: 1 },
    screen: 'game',
    session,
    catalogs,
    request: 1,
    gate: { isCurrent: token => token === 1 },
    sessionPopupSeq: 0,
    lastSnap: session.snapshot(),
    halt: null,
    paused: false,
    mg: null,
    secondary: null,
    pack1InputLive: () => true,
    nativeTitleReturnOwnsInput: () => false,
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    nativeMenu: menuStub,
    minimapController: {
      isOpen: () => false,
      toggle: () => { out.minimapToggles += 1; },
    },
    menuAcquireQueue: [],
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    quickSaveOwnsInput: () => quickSave,
    quickSavePhase: () => (quickSave ? 1 : null),
    ackQuickSave: () => { out.acks += 1; },
    quickSaveHashKeyRoute,
    quickSaveKeyDecision,
    isPhoneKeyEvent,
    frameErrorOwnsGameplay: () => false,
    isOrdinaryPopupAckEvent,
    isRoomIdle,
    transferDraft: null,
    paintOwner: { busy: () => false },
    pendingActions: [],
    runAction: (_label, action) => action(1),
    acquisitionIdentityOf,
    popupAckStillValid,
    dismissAcquisition,
    notify: () => {},
    lastPanelSig: null,
    syncChrome: () => {},
    requestMenuPaint: () => {},
    handleMenuEffect: () => {},
    unlockAudio: () => {},
    toggleSoundMuted: () => {},
    toggleFullscreen: () => {},
    pageIndex: 0,
    revealShown: 0,
    pagesCache: { key: '', pages: [] },
    tickDialogueReveal: () => {},
  };
  vm.createContext(c);
  vm.runInContext([
    fnSource('dismissPopupOfType'),
    fnSource('advanceInput'),
    fnSource('keyActionFor'),
    fnSource('isEditableKeyTarget'),
    fnSource('keyContextAllows'),
    fnSource('skipEntryAllows'),
  ].join('\n'), c);
  const keydown = vm.runInContext(`(${listenerSource('keydown', 'hasTypedTerminalPending()')})`, c);
  return {
    session,
    out,
    press(key, code) {
      keydown({
        type: 'keydown', key, code, repeat: false,
        ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
        shiftKey: false, target: BODY, activeElement: null,
        defaultPrevented: false, preventDefault() { this.defaultPrevented = true; },
      });
    },
  };
}

// ------------------------------------------------------------------- the room

const roomHelperScript = new vm.Script([
  'keyActionFor', 'isEditableKeyTarget', 'keyContextAllows',
  'moveSessionCursor', 'syncNativeCursorMovementMode',
  'openReferenceShortcut', 'escapeArming', 'toggleMinimap',
  'minimapToggleDecision', 'minimapModalPreventDefault', 'skipEntryAllows',
  'cycleItemAction', 'resetActorAction',
].map(name => fnSource(name)).join('\n'));
const keydownScript = new vm.Script(`(${listenerSource('keydown', 'hasTypedTerminalPending()')})`);
const keyupScript = new vm.Script(`(${listenerSource('keyup', 'releaseNativeRoomKey')})`);

/** Real room owner: real GameSession cursor/minimap/notebook owners. */
function makeRoomHost() {
  const h = makeS05Host({ w: 350, h: 206, pack: 1 });
  const { c } = h;
  let now = 1000;
  let minimapOpen = false;
  const minimapToggles = [];
  Object.assign(c, {
    GAME_PACK: { id: 1 },
    catalogs,
    Date: { now: () => now },
    gameTouchClock: () => now,
    document: { activeElement: null },
    cursorHoldState: { dir: null, startTime: 0, lastTime: 0 },
    movePlayerCursor,
    menuAcquireQueue: [],
    shortMenuLeafFor,
    playtimeMs: 0,
    minimapController: {
      isOpen: () => minimapOpen,
      toggle: () => { minimapOpen = !minimapOpen; minimapToggles.push(minimapOpen); },
    },
    toggleSoundMuted: () => {},
    toggleFullscreen: () => {},
    nativeTitleReturnOwnsInput: () => false,
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    isOrdinaryPopupAckEvent: () => false,
    isNativeActivatableTarget: () => false,
    isEditingTarget: () => false,
    QUICK_SLOT: 0,
    saveToSlot() {},
    runAction: (_label, action) => action(1),
    cycleUseItem,
    isPhoneKeyEvent,
  });
  roomHelperScript.runInContext(c);
  const keydown = keydownScript.runInContext(c);
  const keyup = keyupScript.runInContext(c);
  return {
    ...h,
    c,
    minimapToggles,
    setNow(t) { now = t; },
    down(key, code, extra = {}) {
      keydown({
        type: 'keydown', key, code, repeat: false, shiftKey: false,
        target: BODY, activeElement: null, preventDefault() {}, ...extra,
      });
    },
    up(key, code, extra = {}) {
      keyup({
        type: 'keyup', key, code, repeat: false, shiftKey: false,
        target: BODY, preventDefault() {}, ...extra,
      });
    },
    /** Run the real GameFrame_KeyProcess equivalent once. */
    process(t = 1010) {
      now = t;
      c.processNativeCursorInput();
    },
  };
}

const heldKey = h => h.session.nativeCursorInput?.key ?? null;
const cursorOf = h => h.session.snapshot().cursor;

// ---------------------------------------------------------------- minigames

function clock() {
  let time = 0, next = 0;
  const callbacks = new Map();
  return {
    now: () => time,
    scheduler: {
      requestFrame(callback) { callbacks.set(++next, callback); return next; },
      cancelFrame(id) { callbacks.delete(id); },
    },
    frame(dt = 55) {
      time += dt;
      const due = [...callbacks.values()];
      callbacks.clear();
      for (const callback of due) callback(time);
    },
  };
}

function miniHarness({ id, board = null } = {}) {
  const time = clock(), session = createMiniGame(id);
  // Close the instruction popup; the tests exercise the active family map.
  session.dispatch({ type: 'confirm' });
  if (board !== null) session.board = [...board];
  session.drainEffects();
  const controller = createMiniGameController(session, {
    nativeKeyRender: true, now: time.now, scheduler: time.scheduler,
  });
  return { time, session, controller };
}

/** ID2 board whose blank is adjacent to `cell`, so that cell is movable. */
function puzzleBoardFor(cell) {
  const col = cell % 3;
  const neighbor = col < 2 ? cell + 1 : cell - 1;
  const board = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  board[neighbor] = 99;
  return { board, blank: neighbor };
}

function swapCells(board, cell) {
  const next = [...board];
  const blank = next.indexOf(99);
  next[blank] = next[cell];
  next[cell] = 99;
  return next;
}

function pressPuzzle(key, code, cell) {
  const { board } = puzzleBoardFor(cell);
  const h = miniHarness({ id: 2, board });
  try {
    h.controller.routeKeyEvent({ key, code });
    h.time.frame();
    return h.session.snapshot().board;
  } finally { h.controller.destroy(); }
}

function pressSlate(key, code, { before = [] } = {}) {
  const h = miniHarness({ id: 3 });
  try {
    h.time.frame();
    for (const [priorKey, priorCode] of before) {
      h.controller.routeKeyEvent({ key: priorKey, code: priorCode });
      h.time.frame();
      h.controller.routeKeyUp({ key: priorKey, code: priorCode });
      h.time.frame();
    }
    const from = h.session.snapshot();
    h.controller.routeKeyEvent({ key, code });
    h.time.frame();
    const to = h.session.snapshot();
    h.controller.routeKeyUp({ key, code });
    return { from, to };
  } finally { h.controller.destroy(); }
}

function pressLock(key, code, { before = [] } = {}) {
  const h = miniHarness({ id: 4 });
  try {
    h.time.frame();
    for (const [priorKey, priorCode] of before) {
      h.controller.routeKeyEvent({ key: priorKey, code: priorCode });
      h.time.frame();
      h.controller.routeKeyUp({ key: priorKey, code: priorCode });
      h.time.frame();
    }
    const from = h.session.snapshot();
    h.controller.routeKeyEvent({ key, code });
    h.time.frame();
    const to = h.session.snapshot();
    h.controller.routeKeyUp({ key, code });
    return { from, to };
  } finally { h.controller.destroy(); }
}

// ------------------------------------------------------------ shared fixtures

const PHONE_HASH = [
  ['literal # / Digit3', '#', 'Digit3'],
  ['NumpadSubtract', '-', 'NumpadSubtract'],
];
const PHONE_STAR = [
  ['literal * / Digit8', '*', 'Digit8'],
  ['NumpadMultiply', '*', 'NumpadMultiply'],
];

// --------------------------------------------------------------- owner tests

describe('S22-K01 phone # key: #/Digit3 equals NumpadSubtract in every owner', () => {
  it('room: both records native ASCII35 history and starts no cursor/key action', () => {
    for (const [label, key, code] of PHONE_HASH) {
      const h = makeRoomHost();
      const before = cursorOf(h);
      h.down(key, code);
      h.process();
      assert.equal(h.session.nativeCursorInput.directionKeys.previousRawKey, 35, label);
      assert.equal(heldKey(h), null, label);
      assert.equal(h.c.pendingNativeMenuOpen, null, label);
      assert.deepEqual(cursorOf(h), before, label);
    }
  });

  it('dialogue: both set the native _bSkipEvent', () => {
    for (const [label, key, code] of PHONE_HASH) {
      const h = makeGameHost([34, 7, 34, 8]);
      h.press(key, code);
      assert.equal(h.session.snapshot().skipping, true, label);
    }
  });

  it('script delay: both set the native _bSkipEvent', () => {
    for (const [label, key, code] of PHONE_HASH) {
      const h = makeGameHost([14, 4]);
      h.press(key, code);
      assert.equal(h.session.snapshot().skipping, true, label);
    }
  });

  it('acquisition popup types 0/1/2: both close it like native #', () => {
    for (const command of [[23, 0], [53, 0, 1], [56, 0, 2]]) {
      for (const [label, key, code] of PHONE_HASH) {
        const h = makeGameHost(command);
        h.press(key, code);
        assert.equal(h.session.snapshot().popup, null, `${command}: ${label}`);
        assert.equal(h.session.hasPendingNativeWaitAck(), true, `${command}: ${label}`);
      }
    }
  });

  it('quicksave completed notice: both acknowledge once', () => {
    for (const [label, key, code] of PHONE_HASH) {
      const h = makeGameHost([14, 4], { quickSave: true });
      h.press(key, code);
      assert.equal(h.out.acks, 1, label);
    }
  });

  it('menus: both are native skip keys and leave the notebook untouched', () => {
    for (const [label, key, code] of PHONE_HASH) {
      const h = makeGameHost([14, 4], { menu: true });
      h.press(key, code);
      assert.deepEqual(h.out.menuCalls, [], label);
    }
  });

  it('puzzle ID2: both are unused symbols and move no tile', () => {
    for (const [label, key, code] of PHONE_HASH) {
      const { board } = puzzleBoardFor(2);
      assert.deepEqual(pressPuzzle(key, code, 2), board, label);
    }
  });

  it('slate ID3: both select layer 2', () => {
    for (const [label, key, code] of PHONE_HASH) {
      const { from, to } = pressSlate(key, code);
      assert.equal(from.selectedLayer, 0, label);
      assert.equal(to.selectedLayer, 2, label);
    }
  });

  it('lock ID4: both are unused symbols and change nothing', () => {
    for (const [label, key, code] of PHONE_HASH) {
      const { from, to } = pressLock(key, code);
      assert.deepEqual(to.digits, from.digits, label);
      assert.equal(to.selectedDigit, from.selectedDigit, label);
    }
  });
});

describe('S22-K01 phone * key: */Digit8 equals NumpadMultiply in every owner', () => {
  it('room: both queue the native minimap command (WIPI 42) with no cursor move', () => {
    for (const [label, key, code] of PHONE_STAR) {
      const h = makeRoomHost();
      const before = cursorOf(h);
      h.down(key, code);
      h.process();
      assert.equal(h.c.pendingNativeMenuOpen?.kind, 'minimap', label);
      assert.equal(h.session.nativeCursorInput.directionKeys.previousRawKey, 42, label);
      assert.deepEqual(cursorOf(h), before, label);
      assert.equal(h.minimapToggles.length, 0, label);
    }
  });

  it('dialogue, delay and acquisition popup: both do nothing there', () => {
    for (const command of [[34, 7, 34, 8], [14, 4], [23, 0]]) {
      for (const [label, key, code] of PHONE_STAR) {
        const h = makeGameHost(command);
        const popup = h.session.snapshot().popup;
        h.press(key, code);
        const snap = h.session.snapshot();
        assert.equal(snap.skipping, false, `${command}: ${label}`);
        assert.deepEqual(snap.popup, popup, `${command}: ${label}`);
        assert.equal(h.session.hasPendingNativeWaitAck(), false, `${command}: ${label}`);
        assert.equal(h.out.minimapToggles, 0, `${command}: ${label}`);
      }
    }
  });

  it('quicksave completed notice: both acknowledge once like any delivered phone key', () => {
    for (const [label, key, code] of PHONE_STAR) {
      const h = makeGameHost([14, 4], { quickSave: true });
      h.press(key, code);
      assert.equal(h.out.acks, 1, label);
    }
  });

  it('menus: both are ignored by the notebook owner', () => {
    for (const [label, key, code] of PHONE_STAR) {
      const h = makeGameHost([14, 4], { menu: true });
      h.press(key, code);
      assert.deepEqual(h.out.menuCalls, [], label);
    }
  });

  it('puzzle ID2: both are unused symbols and move no tile', () => {
    for (const [label, key, code] of PHONE_STAR) {
      const { board } = puzzleBoardFor(2);
      assert.deepEqual(pressPuzzle(key, code, 2), board, label);
    }
  });

  it('slate ID3: both select layer 0', () => {
    for (const [label, key, code] of PHONE_STAR) {
      const { from, to } = pressSlate(key, code, { before: [['#', 'Digit3']] });
      assert.equal(from.selectedLayer, 2, label);
      assert.equal(to.selectedLayer, 0, label);
    }
  });

  it('lock ID4: both are unused symbols and change nothing', () => {
    for (const [label, key, code] of PHONE_STAR) {
      const { from, to } = pressLock(key, code);
      assert.deepEqual(to.digits, from.digits, label);
      assert.equal(to.selectedDigit, from.selectedDigit, label);
    }
  });
});

describe('S22-K01 plain Digit3/Digit8 stay the native digits', () => {
  it('room: 3 queues native cycle (51), 8 is the UP direction (WIPI 50)', () => {
    const three = makeRoomHost();
    const before = cursorOf(three);
    three.down('3', 'Digit3');
    three.process();
    assert.equal(three.session.nativeCursorInput.directionKeys.previousRawKey, 51);
    assert.deepEqual(cursorOf(three), before);

    const eight = makeRoomHost();
    const y0 = cursorOf(eight).y;
    eight.down('8', 'Digit8');
    assert.equal(heldKey(eight)?.nativeKey, 50);
    eight.process();
    assert.ok(cursorOf(eight).y < y0, 'the digit 8 moves UP');
  });

  it('dialogue, delay and popup: neither digit 3 nor digit 8 skips or acknowledges', () => {
    for (const command of [[34, 7, 34, 8], [14, 4], [23, 0]]) {
      for (const [key, code] of [['3', 'Digit3'], ['8', 'Digit8']]) {
        const h = makeGameHost(command);
        const popup = h.session.snapshot().popup;
        h.press(key, code);
        const snap = h.session.snapshot();
        assert.equal(snap.skipping, false, `${command}: ${code}`);
        assert.deepEqual(snap.popup, popup, `${command}: ${code}`);
        assert.equal(h.session.hasPendingNativeWaitAck(), false, `${command}: ${code}`);
      }
    }
  });

  it('menus: 3 is not a menu key, 8 moves the selection up', () => {
    const three = makeGameHost([14, 4], { menu: true });
    three.press('3', 'Digit3');
    assert.deepEqual(three.out.menuCalls, []);

    const eight = makeGameHost([14, 4], { menu: true });
    eight.press('8', 'Digit8');
    assert.deepEqual(eight.out.menuCalls, [['move', 'up']]);
  });

  it('puzzle ID2: 3 is cell 8, 8 is cell 1 (PC-numpad positions)', () => {
    const { board: board3 } = puzzleBoardFor(8);
    assert.deepEqual(pressPuzzle('3', 'Digit3', 8), swapCells(board3, 8));
    const { board: board8 } = puzzleBoardFor(1);
    assert.deepEqual(pressPuzzle('8', 'Digit8', 1), swapCells(board8, 1));
  });

  it('slate ID3: 3 has no action, 8 moves the layer cursor up', () => {
    const three = pressSlate('3', 'Digit3');
    assert.equal(three.to.selectedLayer, three.from.selectedLayer);
    assert.deepEqual(three.to.positions, three.from.positions);

    const eight = pressSlate('8', 'Digit8');
    assert.ok(eight.to.positions[0].y < eight.from.positions[0].y, 'digit 8 moves up');
  });

  it('lock ID4: 3 has no action, 8 steps the selected digit up one', () => {
    const three = pressLock('3', 'Digit3');
    assert.deepEqual(three.to.digits, three.from.digits);
    assert.equal(three.to.selectedDigit, three.from.selectedDigit);

    const eight = pressLock('8', 'Digit8');
    assert.equal(eight.to.digits[eight.from.selectedDigit], (eight.from.digits[eight.from.selectedDigit] + 1) % 10);
  });
});

describe('S22-K01 shifted digit-row keys are their digits', () => {
  // Shift+2/4/6 on the common layouts report '@'/'$'/'^' with the same
  // physical Digit2/4/6 code; the physical code is the phone digit.
  it('room: @ is DOWN (56), $ is LEFT (52), ^ is RIGHT (54)', () => {
    for (const [key, code, direction, nativeKey] of [
      ['@', 'Digit2', 'dy', 56],
      ['$', 'Digit4', 'dx', 52],
      ['^', 'Digit6', 'dx', 54],
    ]) {
      const h = makeRoomHost();
      const before = cursorOf(h);
      h.down(key, code);
      assert.equal(heldKey(h)?.nativeKey, nativeKey, code);
      h.process();
      const after = cursorOf(h);
      if (direction === 'dy') assert.ok(after.y > before.y, `${key} moves DOWN`);
      else if (nativeKey === 52) assert.ok(after.x < before.x, `${key} moves LEFT`);
      else assert.ok(after.x > before.x, `${key} moves RIGHT`);
    }
  });

  it('dialogue/delay/popup: @ is the approved DOWN digit and acknowledges; $ ^ do not', () => {
    for (const [command, isDelay] of [[[34, 7, 34, 8], false], [[14, 4], true], [[23, 0], false]]) {
      const at = makeGameHost(command);
      at.press('@', 'Digit2');
      if (isDelay) assert.equal(at.session.delayTicks, 0, `${command}: @ cuts the delay`);
      else assert.equal(at.session.hasPendingNativeWaitAck(), true, `${command}: @ acknowledges`);

      for (const [key, code] of [['$', 'Digit4'], ['^', 'Digit6']]) {
        const h = makeGameHost(command);
        const popup = h.session.snapshot().popup;
        h.press(key, code);
        const snap = h.session.snapshot();
        assert.equal(snap.skipping, false, `${command}: ${code}`);
        assert.deepEqual(snap.popup, popup, `${command}: ${code}`);
        assert.equal(h.session.hasPendingNativeWaitAck(), false, `${command}: ${code}`);
      }
    }
  });

  it('menus: @ = down, $ = left, ^ = right', () => {
    for (const [key, code, action] of [['@', 'Digit2', 'down'], ['$', 'Digit4', 'left'], ['^', 'Digit6', 'right']]) {
      const h = makeGameHost([14, 4], { menu: true });
      h.press(key, code);
      assert.deepEqual(h.out.menuCalls, [['move', action]], code);
    }
  });

  it('puzzle ID2: @ = cell 7, $ = cell 3, ^ = cell 5', () => {
    for (const [key, code, cell] of [['@', 'Digit2', 7], ['$', 'Digit4', 3], ['^', 'Digit6', 5]]) {
      const { board } = puzzleBoardFor(cell);
      assert.deepEqual(pressPuzzle(key, code, cell), swapCells(board, cell), code);
    }
  });

  it('slate ID3: @ = down, $ = left, ^ = right', () => {
    const down = pressSlate('@', 'Digit2', { before: [['8', 'Digit8']] });
    assert.ok(down.to.positions[0].y > down.from.positions[0].y, '@ moves down');

    const left = pressSlate('$', 'Digit4');
    assert.ok(left.to.positions[0].x < left.from.positions[0].x, '$ moves left');

    const right = pressSlate('^', 'Digit6', { before: [['4', 'Digit4']] });
    assert.ok(right.to.positions[0].x > right.from.positions[0].x, '^ moves right');
  });

  it('lock ID4: @ = digit down, $ = select left, ^ = select right', () => {
    const down = pressLock('@', 'Digit2');
    assert.equal(down.to.digits[down.from.selectedDigit], (down.from.digits[down.from.selectedDigit] + 9) % 10);

    const left = pressLock('$', 'Digit4', { before: [['6', 'Digit6']] });
    assert.equal(left.from.selectedDigit, 1);
    assert.equal(left.to.selectedDigit, 0);

    const right = pressLock('^', 'Digit6');
    assert.equal(right.from.selectedDigit, 0);
    assert.equal(right.to.selectedDigit, 1);
  });
});

describe('S22-K01 a key-up ends the hold the same physical key started', () => {
  it('room: 8 held, Shift pressed, key released as * still ends the UP hold', () => {
    const h = makeRoomHost();
    const y0 = cursorOf(h).y;
    h.setNow(1000);
    h.down('8', 'Digit8');
    h.process(1010);
    assert.equal(heldKey(h)?.nativeKey, 50);
    const y1 = cursorOf(h).y;
    assert.ok(y1 < y0, 'the held 8 moved the cursor up');
    // Shift went down after the key; the browser reports the UP as '*'.
    h.setNow(1020);
    h.up('*', 'Digit8', { shiftKey: true });
    h.process(1030);
    assert.equal(heldKey(h), null, 'the physical Digit8 UP ends the hold');
    const y2 = cursorOf(h).y;
    h.process(1200);
    h.process(1400);
    assert.equal(cursorOf(h).y, y2, 'a released direction never keeps moving');
  });

  it('slate ID3: * (Shift+8) held, Shift released, key released as 8 ends the * latch', () => {
    const h = miniHarness({ id: 3 });
    try {
      h.time.frame();
      // The key went down as the literal '*' (Shift+8); the same physical
      // Digit8 comes up after Shift is released.
      h.controller.routeKeyEvent({ key: '*', code: 'Digit8', shiftKey: true });
      assert.equal(h.controller._pendingNativeKey?.key, '*');
      assert.equal(h.controller.routeKeyUp({ key: '8', code: 'Digit8' }), true,
        'the physical Digit8 key-up is the held key');
      h.time.frame();
      assert.equal(h.session.snapshot().selectedLayer, 0, 'the held * action still runs');
      h.controller.routeKeyEvent({ key: '0', code: 'Digit0' });
      h.time.frame();
      assert.equal(h.session.snapshot().selectedLayer, 1, 'the latch released; key 0 acts');
    } finally { h.controller.destroy(); }
  });

  it('slate ID3: 8 held, Shift pressed, key released as * still ends the UP hold', () => {
    const h = miniHarness({ id: 3 });
    try {
      h.time.frame();
      const y0 = h.session.snapshot().positions[0].y;
      h.controller.routeKeyEvent({ key: '8', code: 'Digit8' });
      h.time.frame();
      assert.ok(h.session.snapshot().positions[0].y < y0, 'held 8 moves up');
      assert.equal(h.controller.routeKeyUp({ key: '*', code: 'Digit8', shiftKey: true }), true,
        'the physical Digit8 key-up releases the held 8');
      h.time.frame();
      h.time.frame();
      const y1 = h.session.snapshot().positions[0].y;
      h.time.frame();
      assert.equal(h.session.snapshot().positions[0].y, y1, 'the released direction never keeps moving');
    } finally { h.controller.destroy(); }
  });
});
