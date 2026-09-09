/**
 * S22-K03: one physical key is one phone key everywhere. MainActivity has a
 * single KEYCODE_POUND (18) that toWipiKey (classes.dex code_off 0x3d634)
 * forwards as ASCII35; every owner sees the same code. MiniGame_KeyProc's
 * ID3 table at 0x5446c sends 35 to 0x54c38 (slate layer 2), EventMgr_KeyPressed
 * 0x379ac..0x379c4 sets _bSkipEvent or closes the acquisition popup, and the
 * browser adapter already mapped NumpadSubtract to that '#' in the minigames.
 * This test pins the same NumpadSubtract alias in every pack-1 '#' owner.
 * Packs 2-6 keep the event.key-only '#' rule.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { createPack1NativeRandom } from '../src/game/native-random.js';
import { dismissAcquisition, isRoomIdle } from '../src/game/player-actions.js';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { acquisitionIdentityOf, isOrdinaryPopupAckEvent, popupAckStillValid } from '../src/ui/native-acquisition.js';
import { isPhoneKeyEvent } from '../src/ui/native-phone-keys.js';
import { QUICKSAVE_PHASE_DONE, quickSaveHashKeyRoute } from '../src/ui/native-quicksave.js';
import { splashRawKeyRoute } from '../src/ui/native-startup-splash.js';
import { createMiniGame, createMiniGameController } from '../src/minigames/index.js';
import { fnSource, listenerSource } from './helpers/host-input-source.js';

const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
const BODY = { tagName: 'BODY' };
const HASH = { key: '#', code: 'Digit3', target: BODY };
const NUMPAD_MINUS = { key: '-', code: 'NumpadSubtract', target: BODY };
const guarded = extra => ({
  ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
  defaultPrevented: false, repeat: false, target: BODY, activeElement: null, ...extra,
});

function ensureAppDom() {
  const element = () => ({
    hidden: false, disabled: false, textContent: '', innerHTML: '', style: {},
    addEventListener() {}, removeEventListener() {}, append() {}, click() {},
    setAttribute() {}, removeAttribute() {}, querySelector: () => null,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
  });
  const canvas = () => ({ width: 0, height: 0, addEventListener() {}, getContext: () => ({ imageSmoothingEnabled: false }) });
  globalThis.location = { search: '', href: 'http://127.0.0.1/' };
  globalThis.document = {
    getElementById: id => (id === 'game' ? canvas() : element()),
    querySelector: () => null,
    addEventListener() {},
    createElement: tag => (tag === 'canvas' ? canvas() : element()),
    exitFullscreen: () => Promise.resolve(),
    documentElement: { requestFullscreen: () => Promise.resolve() },
    fullscreenElement: null,
    activeElement: null,
  };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.fetch = () => new Promise(() => {});
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
}
ensureAppDom();
const app = await import('../src/app.js');

test('S22-K03 keyActionFor: NumpadSubtract is the same skip key as # in pack 1', () => {
  assert.deepEqual(app.keyActionFor(guarded(HASH)), { action: 'skip', allowRepeat: false });
  assert.deepEqual(app.keyActionFor(guarded(NUMPAD_MINUS)), { action: 'skip', allowRepeat: false });
});

test('S22-K03 phone-key gate, popup ack, quicksave, splash and combine instruction agree', () => {
  assert.equal(isPhoneKeyEvent(guarded(HASH)), true);
  assert.equal(isPhoneKeyEvent(guarded(NUMPAD_MINUS)), true);
  assert.equal(isOrdinaryPopupAckEvent(guarded(HASH), true, true), true);
  assert.equal(isOrdinaryPopupAckEvent(guarded(NUMPAD_MINUS), true, true), true);
  assert.equal(quickSaveHashKeyRoute(guarded(HASH), { phase: QUICKSAVE_PHASE_DONE, allowRepeat: true }), 'ack');
  assert.equal(quickSaveHashKeyRoute(guarded(NUMPAD_MINUS), { phase: QUICKSAVE_PHASE_DONE, allowRepeat: true }), 'ack');
  assert.equal(splashRawKeyRoute(guarded(HASH), true), 'consume');
  assert.equal(splashRawKeyRoute(guarded(NUMPAD_MINUS), true), 'consume');
  assert.equal(app.combineInstructionHashKeyRoute(guarded(HASH), { noticeKind: 'combine-instruction', allowRepeat: true }), 'ack');
  assert.equal(app.combineInstructionHashKeyRoute(guarded(NUMPAD_MINUS), { noticeKind: 'combine-instruction', allowRepeat: true }), 'ack');
});

test('S22-K03 packs 2-6 keep the event.key-only # rule', () => {
  const other = { ...guarded(NUMPAD_MINUS) };
  assert.equal(isOrdinaryPopupAckEvent(other), false);
  assert.equal(splashRawKeyRoute(other, false), null);
  assert.equal(splashRawKeyRoute(other), null);
});

function map(id, command) {
  return {
    id, imageId: 0, musicId: 0, doors: [], sprites: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: Buffer.from(command).toString('hex') }] },
    strings: { entries: [{ id: 7, text: 'NEXT BODY' }, { id: 8, text: 'YES' }, { id: 9, text: 'NO' }] },
  };
}

function makeHost(command) {
  const session = new GameSession({
    mapsJson: { maps: [map(106, [...command]), map(2, [14, 5])] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 320 } },
    nativeRandom: createPack1NativeRandom(),
  });
  session.loadMap(106);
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
    pack1InputLive: () => true,
    nativeTitleReturnOwnsInput: () => false,
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    menuAcquireQueue: [],
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    quickSaveOwnsInput: () => false,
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
    unlockAudio: () => {},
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
  const press = event => {
    const built = {
      type: 'keydown', key: event.key, code: event.code, repeat: false,
      ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
      shiftKey: false, target: BODY, activeElement: null,
      defaultPrevented: false, preventDefault() { this.defaultPrevented = true; },
    };
    keydown(built);
    return built;
  };
  return { session, press };
}

test('S22-K03 dialogue and delay: NumpadSubtract sets _bSkipEvent exactly like #', () => {
  for (const command of [[34, 7, 34, 8], [14, 4]]) {
    for (const event of [HASH, NUMPAD_MINUS]) {
      const h = makeHost(command);
      h.press(event);
      assert.equal(h.session.snapshot().skipping, true, `${event.code} skips ${h.session.snapshot().wait}`);
    }
  }
});

test('S22-K03 room idle: both keys are consumed without a skip or a cursor move', () => {
  for (const event of [HASH, NUMPAD_MINUS]) {
    const h = makeHost([]);
    assert.equal(h.session.snapshot().wait, null);
    const before = h.session.snapshot().cursor;
    const pressed = h.press(event);
    assert.equal(pressed.defaultPrevented, true, event.code);
    assert.equal(h.session.snapshot().skipping, false);
    assert.deepEqual(h.session.snapshot().cursor, before);
  }
});

test('S22-K03 slate minigame: # and NumpadSubtract both select layer 2', () => {
  const clock = () => {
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
  };
  for (const event of [{ key: '#', code: 'Digit3' }, { key: '-', code: 'NumpadSubtract' }]) {
    const time = clock(), session = createMiniGame(3);
    session.dispatch({ type: 'confirm' });
    const controller = createMiniGameController(session, { nativeKeyRender: true, now: time.now, scheduler: time.scheduler });
    try {
      time.frame();
      controller.routeKeyEvent({ key: '5', code: 'Digit5' });
      time.frame();
      controller.routeKeyUp({ key: '5', code: 'Digit5' });
      controller.routeKeyEvent(event);
      time.frame();
      assert.equal(session.snapshot().selectedLayer, 2, event.code);
    } finally { controller.destroy(); }
  }
});
