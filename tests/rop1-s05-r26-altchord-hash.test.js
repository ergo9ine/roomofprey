/** S05-02 (round 26): '#' and '*' typed through AltGr/Option work like
 * the APK's KEYCODE_POUND/STAR; Cmd/Meta and Ctrl-only chords stay ignored.
 *
 * Native rule: MainActivity.toWipiKey (classes.dex code 0x3d634) maps
 * KEYCODE_POUND (18) -> 35 ('#') and KEYCODE_STAR (17) -> 42 ('*') by the
 * key code alone, and dispatchKeyEvent (0x3d574) reads only getKeyCode /
 * getAction / getRepeatCount (no getMetaState), so the character produced
 * through any layout chord is the phone #/* key. EventMgr_KeyPressed
 * 0x379ac..0x379c4 stores the skip latch only for native 35; MiniMap
 * takes native 42. The port keeps the modifier guard for real Ctrl/Meta
 * shortcuts and accepts '#'/'*' when Alt is set and Meta is clear (AltGr
 * reports Ctrl+Alt, macOS Option reports Alt). Pack 1 only.
 *
 * Fails at the base (alt chords map to null); passes with the fix.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { createPack1NativeRandom } from '../src/game/native-random.js';
import { dismissAcquisition, isRoomIdle, movePlayerCursor } from '../src/game/player-actions.js';
import { shortMenuLeafFor } from '../src/game/native-choice-host.js';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { acquisitionIdentityOf, isOrdinaryPopupAckEvent, popupAckStillValid } from '../src/ui/native-acquisition.js';
import { isPhoneKeyEvent } from '../src/ui/native-phone-keys.js';
import { QUICKSAVE_PHASE_DONE, quickSaveHashKeyRoute, quickSaveKeyDecision } from '../src/ui/native-quicksave.js';
import { makeS05Host } from './helpers/s05-input-host.js';
import { fnSource, listenerSource } from './helpers/host-input-source.js';

const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
const BODY = { tagName: 'BODY' };
const base = (overrides = {}) => ({
  ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
  shiftKey: false, target: BODY, activeElement: null,
  defaultPrevented: false, repeat: false, preventDefault() { this.defaultPrevented = true; },
  ...overrides,
});
const alt = { altKey: true };
const altGr = { ctrlKey: true, altKey: true };
const ctrlOnly = { ctrlKey: true };
const meta = { metaKey: true };
// keyActionFor runs inside a vm realm; deepStrictEqual would compare
// cross-realm prototypes, so normalize through JSON (same lesson as
// tests/rop1-s05-command-repeat).
const norm = (v) => (v == null ? null : JSON.parse(JSON.stringify(v)));
const SKIP = { action: 'skip', allowRepeat: false };
const MINIMAP = { action: 'minimap', allowRepeat: false };

function keyActionForByExtraction() {
  const c = { document: { activeElement: null }, GAME_PACK: { id: 1 } };
  vm.createContext(c);
  vm.runInContext([
    fnSource('isEditableKeyTarget'),
    fnSource('keyActionFor'),
    fnSource('keyContextAllows'),
    fnSource('skipEntryAllows'),
  ].join('\n'), c);
  return c.keyActionFor;
}

describe('S05-02 keyActionFor accepts AltGr/Option # and *', () => {
  it('alt and altgr # map to skip; alt and altgr * map to minimap', () => {
    const f = keyActionForByExtraction();
    assert.deepEqual(norm(f(base({ key: '#', code: 'Digit3', ...alt }))), SKIP);
    assert.deepEqual(norm(f(base({ key: '#', code: 'Digit3', ...altGr }))), SKIP);
    assert.deepEqual(norm(f(base({ key: '*', code: 'Digit8', ...alt }))), MINIMAP);
    assert.deepEqual(norm(f(base({ key: '*', code: 'Digit8', ...altGr }))), MINIMAP);
  });
  it('plain shift chars still map (control)', () => {
    const f = keyActionForByExtraction();
    assert.deepEqual(norm(f(base({ key: '#', code: 'Digit3', shiftKey: true }))), SKIP);
    assert.deepEqual(norm(f(base({ key: '*', code: 'Digit8', shiftKey: true }))), MINIMAP);
  });
  it('ctrl-only, meta, composing and editing targets stay ignored', () => {
    const f = keyActionForByExtraction();
    assert.equal(f(base({ key: '#', code: 'Digit3', ...ctrlOnly })), null);
    assert.equal(f(base({ key: '#', code: 'Digit3', ...meta })), null);
    assert.equal(f(base({ key: '#', code: 'Digit3', altKey: true, metaKey: true })), null);
    assert.equal(f(base({ key: '#', code: 'Digit3', altKey: true, isComposing: true })), null);
    assert.equal(f(base({ key: '#', code: 'Digit3', altKey: true, target: { tagName: 'INPUT' } })), null);
    assert.equal(f(base({ key: '*', code: 'Digit8', ...ctrlOnly })), null);
    assert.equal(f(base({ key: '*', code: 'Digit8', ...meta })), null);
  });
  it('alt with any other key keeps the modifier guard', () => {
    const f = keyActionForByExtraction();
    assert.equal(f(base({ key: '7', code: 'Digit7', ...alt })), null);
    assert.equal(f(base({ key: '5', code: 'Digit5', ...alt })), null);
    assert.equal(f(base({ key: 'ArrowLeft', code: 'ArrowLeft', ...alt })), null);
    assert.equal(f(base({ key: 'Enter', code: 'Enter', ...alt })), null);
  });
});

function dialogueHost() {
  const map = (id, command) => ({
    id, imageId: 0, musicId: 0, doors: [], sprites: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: Buffer.from(command).toString('hex') }] },
    strings: { entries: [{ id: 7, text: 'NEXT BODY' }, { id: 8, text: 'YES' }, { id: 9, text: 'NO' }] },
  });
  const session = new GameSession({
    mapsJson: { maps: [map(106, [34, 7, 34, 8, 14, 4]), map(2, [14, 5])] },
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
    secondary: null,
    pack1InputLive: () => true,
    nativeTitleReturnOwnsInput: () => false,
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    nativeMenu: { isOpen: () => false, snapshot: () => ({ noticeKind: null }) },
    minimapController: { isOpen: () => false, toggle() {} },
    menuAcquireQueue: [],
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    quickSaveOwnsInput: () => false,
    quickSavePhase: () => null,
    ackQuickSave() {},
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
    notify() {},
    lastPanelSig: null,
    syncChrome() {},
    requestMenuPaint() {},
    handleMenuEffect() {},
    unlockAudio() {},
    toggleSoundMuted() {},
    toggleFullscreen() {},
    pageIndex: 0,
    revealShown: 0,
    pagesCache: { key: '', pages: [] },
    tickDialogueReveal() {},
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
    press(key, code, extra = {}) { keydown(base({ type: 'keydown', key, code, ...extra })); },
  };
}

const roomHelperScript = new vm.Script([
  'keyActionFor', 'isEditableKeyTarget', 'keyContextAllows',
  'moveSessionCursor', 'syncNativeCursorMovementMode',
  'openReferenceShortcut', 'escapeArming', 'toggleMinimap',
  'minimapToggleDecision', 'minimapModalPreventDefault', 'skipEntryAllows',
  'cycleItemAction', 'resetActorAction',
].map(name => fnSource(name)).join('\n'));
const roomKeydownScript = new vm.Script(`(${listenerSource('keydown', 'hasTypedTerminalPending()')})`);
const roomKeyupScript = new vm.Script(`(${listenerSource('keyup', 'releaseNativeRoomKey')})`);

function roomHost() {
  const h = makeS05Host({ w: 350, h: 206, pack: 1 });
  const { c } = h;
  let minimapOpen = false;
  const minimapToggles = [];
  Object.assign(c, {
    GAME_PACK: { id: 1 },
    catalogs,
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
    toggleSoundMuted() {},
    toggleFullscreen() {},
    nativeTitleReturnOwnsInput: () => false,
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    isOrdinaryPopupAckEvent: () => false,
    isNativeActivatableTarget: () => false,
    isEditingTarget: () => false,
    QUICK_SLOT: 0,
    saveToSlot() {},
    runAction: (_label, action) => action(1),
    isPhoneKeyEvent,
  });
  roomHelperScript.runInContext(c);
  const keydown = roomKeydownScript.runInContext(c);
  const keyup = roomKeyupScript.runInContext(c);
  return {
    ...h,
    c,
    minimapToggles,
    down(key, code, extra = {}) {
      keydown(base({ type: 'keydown', key, code, ...extra, shiftKey: false }));
    },
    up(key, code, extra = {}) {
      keyup(base({ type: 'keyup', key, code, ...extra, shiftKey: false }));
    },
    process(t = 1010) { c.processNativeCursorInput(); },
  };
}

describe('S05-02 alt chords drive the real owners', () => {
  it('dialogue: alt and altgr # set the native skip latch', () => {
    for (const extra of [alt, altGr]) {
      const h = dialogueHost();
      h.press('#', 'Digit3', extra);
      assert.equal(h.session.snapshot().skipping, true, JSON.stringify(extra));
    }
  });
  it('dialogue: ctrl-only and meta # stay ignored', () => {
    for (const extra of [ctrlOnly, meta]) {
      const h = dialogueHost();
      h.press('#', 'Digit3', extra);
      assert.equal(h.session.snapshot().skipping, false, JSON.stringify(extra));
    }
  });
  it('room: alt and altgr * queue the native minimap command', () => {
    for (const extra of [alt, altGr]) {
      const h = roomHost();
      h.down('*', 'Digit8', extra);
      assert.equal(h.c.pendingNativeMenuOpen?.kind, 'minimap', JSON.stringify(extra));
    }
  });
  it('room: ctrl-only * stays ignored', () => {
    const h = roomHost();
    h.down('*', 'Digit8', ctrlOnly);
    assert.equal(h.c.pendingNativeMenuOpen, null);
  });
});

describe('S05-02 raw hash routes keep Cmd/Meta and Ctrl-only guards', () => {
  it('quicksave: alt # acks a done notice, ctrl-only and meta stay null', () => {
    const hashBase = { key: '#', code: 'Digit3', defaultPrevented: false, ctrlKey: false, altKey: false, metaKey: false, isComposing: false, target: null, repeat: false };
    // S05-02 fix round 2: the alt chord is the pack-1 phone # key only with
    // pack1CodeKeys; the default non-pack-1 call keeps altKey -> null.
    assert.equal(quickSaveHashKeyRoute({ ...hashBase, altKey: true }, { phase: QUICKSAVE_PHASE_DONE }), null);
    assert.equal(quickSaveHashKeyRoute({ ...hashBase, altKey: true }, { phase: QUICKSAVE_PHASE_DONE, pack1CodeKeys: true }), 'ack');
    assert.equal(quickSaveHashKeyRoute({ ...hashBase, ctrlKey: true, altKey: true }, { phase: QUICKSAVE_PHASE_DONE }), null);
    assert.equal(quickSaveHashKeyRoute({ ...hashBase, ctrlKey: true, altKey: true }, { phase: QUICKSAVE_PHASE_DONE, pack1CodeKeys: true }), 'ack');
    assert.equal(quickSaveHashKeyRoute({ ...hashBase, ctrlKey: true }, { phase: QUICKSAVE_PHASE_DONE, pack1CodeKeys: true }), null);
    assert.equal(quickSaveHashKeyRoute({ ...hashBase, metaKey: true }, { phase: QUICKSAVE_PHASE_DONE, pack1CodeKeys: true }), null);
    assert.equal(quickSaveHashKeyRoute({ ...hashBase, altKey: true, isComposing: true }, { phase: QUICKSAVE_PHASE_DONE, pack1CodeKeys: true }), null);
    // Alt+NumpadSubtract (key '-') is not '#' and never acks via the chord.
    const subBase = { key: '-', code: 'NumpadSubtract', defaultPrevented: false, ctrlKey: false, altKey: false, metaKey: false, isComposing: false, target: null, repeat: false };
    assert.equal(quickSaveHashKeyRoute({ ...subBase, altKey: true }, { phase: QUICKSAVE_PHASE_DONE, pack1CodeKeys: true }), null);
    assert.equal(quickSaveHashKeyRoute({ ...subBase, ctrlKey: true, altKey: true }, { phase: QUICKSAVE_PHASE_DONE, pack1CodeKeys: true }), null);
    assert.equal(quickSaveHashKeyRoute({ ...subBase, altKey: true }, { phase: QUICKSAVE_PHASE_DONE }), null);
    assert.equal(quickSaveHashKeyRoute({ ...subBase }, { phase: QUICKSAVE_PHASE_DONE, pack1CodeKeys: true }), 'ack');
  });
  it('popup ack (pack-1 flags): alt # acks, ctrl-only and meta stay false', () => {
    const hash = { key: '#', code: 'Digit3', target: null };
    assert.equal(isOrdinaryPopupAckEvent({ ...hash, altKey: true }, true, true), true);
    assert.equal(isOrdinaryPopupAckEvent({ ...hash, ctrlKey: true, altKey: true }, true, true), true);
    assert.equal(isOrdinaryPopupAckEvent({ ...hash, ctrlKey: true }, true, true), false);
    assert.equal(isOrdinaryPopupAckEvent({ ...hash, metaKey: true }, true, true), false);
    assert.equal(isOrdinaryPopupAckEvent({ ...hash, altKey: true, isComposing: true }, true, true), false);
    // ArrowDown with alt keeps its own guard.
    assert.equal(isOrdinaryPopupAckEvent({ key: 'ArrowDown', code: 'ArrowDown', altKey: true }, true, true), false);
  });
});

// Extraction-safety pin (review round for S05-02): the S05-02 alt-chord gate
// read GAME_PACK.id directly, so slices extracted without GAME_PACK in scope
// (tests/rop1-s21-frame-input.test.js) threw ReferenceError. Native rule
// unchanged: toWipiKey 0x3d634 maps key code alone, dispatchKeyEvent 0x3d574
// never reads meta state, and the chord is pack-1-only -- so without the
// pack in scope the modifier guard must stay (alt chord -> null) while
// pack-independent mappings (Enter -> confirm, '#' -> skip, '#' -> ack)
// keep working.
function keyActionForWithoutPack() {
  const c = { document: { activeElement: null } };
  vm.createContext(c);
  vm.runInContext([
    fnSource('isEditableKeyTarget'),
    fnSource('keyActionFor'),
    fnSource('combineInstructionHashKeyRoute'),
  ].join('\n'), c);
  c.isNativeActivatableTarget = () => false;
  c.isEditingTarget = () => false;
  return c;
}

describe('S05-02 extracted slices without GAME_PACK must not throw', () => {
  it('keyActionFor Enter maps to confirm with no GAME_PACK in scope', () => {
    const c = keyActionForWithoutPack();
    assert.deepEqual(
      norm(c.keyActionFor(base({ key: 'Enter', code: 'Enter' }))),
      { action: 'confirm', allowRepeat: false });
  });
  it('keyActionFor plain # maps to skip, alt # keeps the modifier guard', () => {
    const c = keyActionForWithoutPack();
    assert.deepEqual(norm(c.keyActionFor(base({ key: '#', code: 'Digit3' }))), SKIP);
    assert.equal(c.keyActionFor(base({ key: '#', code: 'Digit3', ...alt })), null);
    assert.equal(
      c.keyActionFor(base({ key: '-', code: 'NumpadSubtract' })), null);
  });
  it('combineInstructionHashKeyRoute acks plain # with no GAME_PACK in scope', () => {
    const c = keyActionForWithoutPack();
    const ev = { key: '#', code: 'Digit3', target: BODY };
    assert.equal(c.combineInstructionHashKeyRoute(ev, { noticeKind: 'combine-instruction' }), 'ack');
    assert.equal(
      c.combineInstructionHashKeyRoute(
        { key: '-', code: 'NumpadSubtract', target: BODY },
        { noticeKind: 'combine-instruction' }), null);
  });
});
