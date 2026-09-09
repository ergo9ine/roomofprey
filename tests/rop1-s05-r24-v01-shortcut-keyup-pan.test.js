// S05-V01 (round 24): every room shortcut's key-up releases the native key its
// key-down produced.
//
// Native (libroomofprey1.arm32):
// - GameFrame_KeyReleased 0x3cfe4 stores -9999 into _iKeyCode on both exit
//   paths (0x3d038..0x3d048 / 0x3d054..0x3d064) with no test of the key; the
//   Android UP carries only the toWipiKey result (classes.dex 0x3d634), never a
//   browser character, so the physical key that stored the slot selects it.
// - GameFrame_KeyProcess 0x3d784 then keeps the menu/minimap table at 0x3d7b8
//   unreachable for the cleared key, so nothing opens when the pan ends.
// Port: nativeKeyForRoomRelease must resolve Shift+8 ('*' on code Digit8), KeyI,
// KeyC and KeyT to the raw key their key-down stored (42 / -16 / 55 / -16).
// Round 2 (S05-V01 re-check): the port records the key-down's KeyboardEvent.code
// (and character) with the stored room key and matches the key-up by that code,
// like the Android keycode toWipiKey maps. A '*' typed as Shift+BracketRight on a
// German layout reports key '*' on DOWN and key '+' on UP after Shift is released
// first, but the same code BracketRight must still release native 42.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { makeS05Host } from './helpers/s05-input-host.js';
import { fnSource, listenerSource, loadFunctions } from './helpers/host-input-source.js';
import { movePlayerCursor, cycleUseItem } from '../src/game/player-actions.js';
import { shortMenuLeafFor } from '../src/game/native-choice-host.js';
import { isPhoneKeyEvent } from '../src/ui/native-phone-keys.js';
import { quickSaveHashKeyRoute, quickSaveKeyDecision } from '../src/ui/native-quicksave.js';

const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const map7 = mapsJson.maps.find(m => m.id === 7);

/** Real map 7 room-idle host plus the real document key-up owner. */
function makeHost() {
  const h = makeS05Host({ map: map7, imageDimensions: { 7: { w: 350, h: 206 } }, hud: true });
  loadFunctions(h.c, ['keyActionFor', 'isEditableKeyTarget', 'moveSessionCursor',
    'requestQuickSave', 'pendingQuickSaveIsCurrent', 'processQuickSaveOpen', 'quickSaveOwnsInput']);
  h.c.movePlayerCursor = movePlayerCursor;
  const realReset = h.c.resetUseActor;
  const realCycle = h.c.cycleUseItem;
  const effects = { resets: 0, cycles: 0 };
  h.c.resetUseActor = (...args) => { effects.resets += 1; return realReset(...args); };
  h.c.cycleUseItem = (...args) => { effects.cycles += 1; return realCycle(...args); };
  h.c.saveGame = () => {};
  h.session.setSkipEvent(true);
  for (let i = 0; i < 10; i++) {
    const snap = h.session.snapshot();
    if (snap.wait === null && snap.queue.length === 0) break;
    h.session.tick();
  }
  const keyupOwner = vm.runInContext(listenerSource('keyup', 'releaseNativeRoomKey'), h.c);
  const keyup = ev => keyupOwner({
    type: 'keyup', target: { tagName: 'BODY' }, repeat: false, preventDefault() {}, ...ev,
  });
  return { ...h, effects, keyup };
}

function armPan(h) {
  h.session.moveCursorImmediate(250, 103, 'test');
  h.c.moveSessionCursor(1, 0, false, 54);
  h.step();
  assert.notEqual(h.session.snapshot().cursorCameraTarget, null, 'the camera pan is armed');
}

function finishPan(h) {
  let ticks = 0;
  while (h.session.snapshot().cursorCameraTarget !== null) {
    assert.ok(++ticks < 100, 'the camera pan finishes');
    h.step();
  }
  h.step(); // first Process that can accept a still-held key
}

const SHORTCUTS = [
  {
    name: 'minimap Shift+8',
    down: h => h.c.toggleMinimap({ keyboard: true }),
    downEv: { key: '*', code: 'Digit8' },
    upEv: { key: '*', code: 'Digit8' },
    raw: 42,
    opened: h => h.minimapOpen.value === true,
  },
  {
    name: 'minimap Shift+8 released as 8',
    down: h => h.c.toggleMinimap({ keyboard: true }),
    downEv: { key: '*', code: 'Digit8' },
    upEv: { key: '8', code: 'Digit8' },
    raw: 42,
    opened: h => h.minimapOpen.value === true,
  },
  {
    name: 'notebook KeyI',
    down: h => h.c.openNativeMenu(0, { keyboard: true }),
    downEv: { key: 'i', code: 'KeyI' },
    upEv: { key: 'i', code: 'KeyI' },
    raw: -16,
    opened: h => h.menu.isOpen(),
  },
  {
    name: 'notebook KeyC',
    down: h => h.c.openReferenceShortcut('chars', { keyboard: true }),
    downEv: { key: 'c', code: 'KeyC' },
    upEv: { key: 'c', code: 'KeyC' },
    raw: 55,
    opened: h => h.menu.isOpen(),
  },
  {
    name: 'notebook KeyT',
    down: h => h.c.openNativeMenu(0, { keyboard: true }),
    downEv: { key: 't', code: 'KeyT' },
    upEv: { key: 't', code: 'KeyT' },
    raw: -16,
    opened: h => h.menu.isOpen(),
  },
];

const CONTROLS = [
  { name: 'phone *', down: h => h.c.toggleMinimap({ keyboard: true }),
    ev: { key: '*', code: 'NumpadMultiply' }, raw: 42 },
  { name: 'quicksave 0', down: h => h.c.requestQuickSave({ keyboard: true }),
    ev: { key: '0', code: 'Digit0' }, raw: 48 },
  { name: 'cursor-reset 1', down: h => h.c.resetActorAction(),
    ev: { key: '1', code: 'Digit1' }, raw: 49 },
  { name: 'cycle-item 3', down: h => h.c.cycleItemAction(),
    ev: { key: '3', code: 'Digit3' }, raw: 51 },
  { name: 'chars 7', down: h => h.c.openReferenceShortcut('chars', { keyboard: true }),
    ev: { key: '7', code: 'Digit7' }, raw: 55 },
  { name: 'keywords 9', down: h => h.c.openReferenceShortcut('keywords', { keyboard: true }),
    ev: { key: '9', code: 'Digit9' }, raw: 57 },
  { name: 'notebook CLR', down: h => h.c.openNativeMenu(0, { keyboard: true }),
    ev: { key: 'Escape', code: 'Escape' }, raw: -16 },
];

function rawOf(h) {
  const key = h.session.nativeCursorInput?.key;
  if (!key) return null;
  if (Number.isInteger(key.nativeKey)) return key.nativeKey;
  return ({ reset: 49, cycle: 51, hash: 35, quicksave: 48 })[key.kind] ?? -5;
}

for (const c of SHORTCUTS) {
  test(`S05-V01 ${c.name} released after one gated Process clears its slot and opens nothing`, () => {
    const h = makeHost();
    armPan(h);
    assert.notEqual(c.down(h), false, `${c.name} takes the native key slot`);
    assert.equal(rawOf(h), c.raw, `${c.name} stores its native raw key`);
    h.step(); // GameFrame_KeyProcess returns at the camera gate, having seen it
    assert.notEqual(h.session.snapshot().cursorCameraTarget, null, 'the pan is still in force');
    h.keyup(c.upEv);
    assert.equal(h.session.nativeCursorInput.key, null,
      'GameFrame_KeyReleased 0x3cfe4 clears the key the key-down stored');
    assert.equal(h.c.pendingNativeMenuOpen, null);
    assert.equal(h.c.pendingNativeQuickSave, null);
    finishPan(h);
    assert.equal(c.opened(h), false, `the released ${c.name} key opens nothing after the pan`);
  });

  test(`S05-V01 ${c.name} tapped and released before the first gated Process opens nothing`, () => {
    const h = makeHost();
    armPan(h);
    assert.notEqual(c.down(h), false, `${c.name} takes the native key slot`);
    h.keyup(c.upEv);
    assert.equal(h.session.nativeCursorInput.pendingRelease, true,
      'the key-up resolves to the held raw key and latches like ROP1-B90');
    finishPan(h);
    assert.equal(c.opened(h), false, `the released ${c.name} tap opens nothing after the pan`);
    assert.equal(h.c.pendingNativeMenuOpen, null);
  });
}

for (const c of CONTROLS) {
  test(`S05-V01 ${c.name} key-up resolves to the held raw key outside a pan`, () => {
    const h = makeHost();
    assert.equal(h.session.snapshot().cursorCameraTarget, null, 'no camera pan');
    assert.notEqual(c.down(h), false, `${c.name} takes the native key slot`);
    assert.equal(rawOf(h), c.raw);
    h.keyup(c.ev);
    assert.equal(h.session.nativeCursorInput.pendingRelease, true,
      'the key-up matched the held native key');
    h.step();
    assert.equal(h.session.nativeCursorInput.key, null);
  });
}

test('S05-V01 a held minimap key still opens when the pan ends', () => {
  const h = makeHost();
  armPan(h);
  h.c.toggleMinimap({ keyboard: true });
  finishPan(h);
  assert.equal(h.minimapOpen.value, true, 'a key still held at the pan end acts');
  assert.equal(h.session.nativeCursorInput.key, null);
});

// ---------------------------------------------------------------------------
// Round 2: the real document key-down stores the event's physical identity and
// the real key-up owner releases the held native key by that code.
const roomEventHelpers = new vm.Script([
  'keyActionFor', 'isEditableKeyTarget', 'keyContextAllows',
  'moveSessionCursor', 'syncNativeCursorMovementMode',
  'openReferenceShortcut', 'escapeArming', 'toggleMinimap',
  'minimapToggleDecision', 'minimapModalPreventDefault', 'skipEntryAllows',
  'cycleItemAction', 'resetActorAction',
].map(name => fnSource(name)).join('\n'));
const keydownScript = new vm.Script(`(${listenerSource('keydown', 'hasTypedTerminalPending()')})`);
const keyupScript = new vm.Script(`(${listenerSource('keyup', 'releaseNativeRoomKey')})`);

/** Real map 7 host driven only through the production keydown/keyup owners. */
function makeEventHost() {
  const h = makeS05Host({ map: map7, imageDimensions: { 7: { w: 350, h: 206 } }, hud: true });
  const { c } = h;
  let now = 1000;
  Object.assign(c, {
    GAME_PACK: { id: 1 },
    Date: { now: () => now },
    gameTouchClock: () => now,
    document: { activeElement: null },
    cursorHoldState: { dir: null, startTime: 0, lastTime: 0 },
    movePlayerCursor,
    menuAcquireQueue: [],
    shortMenuLeafFor,
    playtimeMs: 0,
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
    quickSaveHashKeyRoute,
    quickSaveKeyDecision,
  });
  roomEventHelpers.runInContext(c);
  h.session.setSkipEvent(true);
  for (let i = 0; i < 10; i++) {
    const snap = h.session.snapshot();
    if (snap.wait === null && snap.queue.length === 0) break;
    h.session.tick();
  }
  const keydownOwner = keydownScript.runInContext(c);
  const keyupOwner = keyupScript.runInContext(c);
  const down = (key, code, extra = {}) => keydownOwner({
    type: 'keydown', key, code, repeat: false, shiftKey: false,
    target: { tagName: 'BODY' }, activeElement: null, preventDefault() {}, ...extra,
  });
  const up = (key, code, extra = {}) => keyupOwner({
    type: 'keyup', key, code, repeat: false, shiftKey: false,
    target: { tagName: 'BODY' }, preventDefault() {}, ...extra,
  });
  return {
    ...h, c, down, up,
    step() { now += 55; return c.gameStep(c.request); },
    armPan() {
      h.session.moveCursorImmediate(250, 103, 'test');
      c.moveSessionCursor(1, 0, false, 54);
      this.step();
      assert.notEqual(h.session.snapshot().cursorCameraTarget, null, 'the camera pan is armed');
    },
  };
}

test('S05-V01 a "*" typed as Shift+BracketRight and released Shift-first opens nothing after the pan', () => {
  const h = makeEventHost();
  h.armPan();
  // German QWERTZ: Shift+BracketRight is '*' on DOWN; the stored key is 42.
  h.down('*', 'BracketRight', { shiftKey: true });
  assert.equal(h.session.nativeCursorInput.key?.nativeKey, 42);
  assert.equal(h.session.nativeCursorInput.key?.code, 'BracketRight');
  h.step(); // GameFrame_KeyProcess returns at the camera gate, having seen it
  // Shift comes up first, so the browser reports '+' for the same physical key.
  h.up('+', 'BracketRight');
  assert.equal(h.session.nativeCursorInput.key, null,
    'the matching physical code releases the held native 42');
  assert.equal(h.c.pendingNativeMenuOpen, null);
  finishPan(h);
  assert.equal(h.minimapOpen.value, false, 'the released German * key opens nothing after the pan');
});

test('S05-V01 the same Shift+BracketRight "*" held through the pan end opens the minimap', () => {
  const h = makeEventHost();
  h.armPan();
  h.down('*', 'BracketRight', { shiftKey: true });
  h.step();
  finishPan(h);
  assert.equal(h.minimapOpen.value, true, 'a key still held at the pan end acts');
  assert.equal(h.session.nativeCursorInput.key, null);
});

for (const c of [
  { name: 'notebook KeyI', key: 'i', code: 'KeyI', tab: 0 },
  { name: 'notebook KeyC', key: 'c', code: 'KeyC', tab: 1 },
  { name: 'notebook KeyT', key: 't', code: 'KeyT', tab: 0 },
]) {
  test(`S05-V01 ${c.name} held through the pan end opens its notebook tab`, () => {
    const h = makeEventHost();
    h.armPan();
    h.down(c.key, c.code);
    h.step();
    assert.equal(h.session.nativeCursorInput.key?.code, c.code, 'the key-down records its physical code');
    finishPan(h);
    assert.equal(h.menu.isOpen(), true, 'a key still held at the pan end opens the notebook');
    assert.equal(h.menu.snapshot().tab, c.tab, 'the same tab the key-down reserved');
    assert.equal(h.session.nativeCursorInput.key, null);
  });
}

for (const c of [
  { name: 'Shift+8', key: '*', code: 'Digit8', shiftKey: true },
  { name: 'KeyI', key: 'i', code: 'KeyI' },
  { name: 'KeyC', key: 'c', code: 'KeyC' },
  { name: 'KeyT', key: 't', code: 'KeyT' },
]) {
  test(`S05-V01 ${c.name} pressed and released outside a pan leaves no stuck key`, () => {
    const h = makeEventHost();
    assert.equal(h.session.snapshot().cursorCameraTarget, null, 'no camera pan');
    h.down(c.key, c.code, { shiftKey: c.shiftKey === true });
    assert.notEqual(h.session.nativeCursorInput.key, null, 'the key-down takes the slot');
    h.up(c.key, c.code);
    assert.equal(h.session.nativeCursorInput.pendingRelease, true,
      'the key-up matched the recorded physical code');
    h.step();
    assert.equal(h.session.nativeCursorInput.key, null, 'the next Process consumes the B90 latch');
    assert.equal(h.session.nativeCursorInput.pendingRelease, false);
    assert.equal(h.c.pendingNativeMenuOpen, null);
  });
}

test('S05-V01 a key-up of another physical key never releases the held room key', () => {
  const h = makeEventHost();
  h.armPan();
  h.down('*', 'Digit8', { shiftKey: true });
  h.step();
  h.up('i', 'KeyI');
  assert.equal(h.session.nativeCursorInput.key?.nativeKey, 42,
    'an unrelated physical key-up leaves the stored room key alone');
  h.up('*', 'Digit8');
  assert.equal(h.session.nativeCursorInput.key, null, 'the matching Digit8 key-up releases it');
  finishPan(h);
  assert.equal(h.minimapOpen.value, false);
});
