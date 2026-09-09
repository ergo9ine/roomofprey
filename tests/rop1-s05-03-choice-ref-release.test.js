// S05-03 (round 36): Approved ROP1-B06 must also apply while the
// choice-reference notebook is open over an event wait.
//
// Native (libroomofprey1.arm32):
// - GMenuFrame_SetElementFunc 0x3af28 passes GOT+0x358 = 0x4d978
//   MainFrame_NullKey (a bare `bx lr`) as the key-release callback to
//   MainFrame_ElementAt 0x4da70 (0x3af84..0x3af8c); EventMgr_OnMsgEvent
//   0x377f0 installs the same NullKey. A direction held into a choice event
//   and released inside the reference notebook therefore stays in _iKeyCode.
// - GameFrame_KeyReleased 0x3cfe4 stores -9999 (0x3d048/0x3d064) on ANY
//   key-up, but it is never reached while EventMgr or the menu frame owns
//   the key-release callback, so the APK's held -4 replays as held movement
//   on room return and the cursor keeps stepping.
// - Approved ROP1-B06 corrects that original bug for ANY event wait: the
//   port ends a matching held direction when its key-up arrives during a
//   non-idle event wait. This test pins the same drop while the
//   choice-reference notebook (choiceRef) is open over the select wait, for
//   both releaseNativeRoomKey and the focus-loss blur path, and pins that
//   the room notebook outside an event wait keeps its guard.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import { makeS05Host } from './helpers/s05-input-host.js';
import { listenerSource, loadFunctions } from './helpers/host-input-source.js';
import { movePlayerCursor } from '../src/game/player-actions.js';

const BODY = { tagName: 'BODY' };

function host() {
  const h = makeS05Host();
  h.c.GAME_PACK = { id: 1 };
  loadFunctions(h.c, ['isEditableKeyTarget', 'keyActionFor', 'moveSessionCursor',
    'syncNativeCursorMovementMode', 'releasePack1KeysOnVisibleBlur']);
  Object.assign(h.c, { movePlayerCursor });
  const keyupOwner = vm.runInContext(listenerSource('keyup', 'releaseNativeRoomKey'), h.c);
  const keyup = event => keyupOwner({
    type: 'keyup', target: BODY, repeat: false, preventDefault() {}, ...event,
  });
  const press = () => vm.runInContext('moveSessionCursor(1, 0, false)', h.c);
  return { ...h, press, keyup };
}

/** Hold ArrowRight into the select wait, reference notebook open (as committed). */
function holdInSelectWithChoiceRef(h) {
  h.press();
  const input = h.session.nativeCursorInput;
  assert.equal(input.key?.kind, 'direction');
  assert.equal(input.directionKeys.currentRawKey, -4);
  h.session.wait = 'select'; // unconfirmed choice: isRoomIdle false
  h.menu.open(1, { choiceRef: true }); // the commitNativeMenuOpen production state
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.menu.snapshot().choiceRef, true);
  return input;
}

function closeToIdle(h) {
  h.menu.close();
  h.session.wait = null;
}

test('S05-03 a direction released inside the choice-reference notebook is dropped', () => {
  const h = host();
  const input = holdInSelectWithChoiceRef(h);
  // Real browser key-up path: releaseNativeRoomKey via the app.js listener.
  h.keyup({ key: 'ArrowRight', code: 'ArrowRight' });
  // Approved ROP1-B06: the dropped UP ends the hold immediately.
  assert.equal(input.key, null, 'the held direction ends on its key-up inside the choice-reference notebook');
  assert.equal(input.directionKeys.currentRawKey, null);
  assert.equal(input.directionKeys.currentDownTime, 0);
  closeToIdle(h);
  const x0 = h.session.snapshot().cursor.x;
  const xs = [];
  for (let i = 0; i < 5; i += 1) { h.step(); xs.push(h.session.snapshot().cursor.x); }
  assert.deepEqual(xs, Array(5).fill(x0), 'the cursor does not run by itself after the event');
});

test('S05-03 a direction lost on focus loss inside the choice-reference notebook is dropped', () => {
  const h = host();
  const input = holdInSelectWithChoiceRef(h);
  h.c.releasePack1KeysOnVisibleBlur({ type: 'blur' });
  assert.equal(input.key, null, 'the blur cancel ends the hold inside the choice-reference notebook');
  assert.equal(input.directionKeys.currentRawKey, null);
  closeToIdle(h);
  const x0 = h.session.snapshot().cursor.x;
  const xs = [];
  for (let i = 0; i < 5; i += 1) { h.step(); xs.push(h.session.snapshot().cursor.x); }
  assert.deepEqual(xs, Array(5).fill(x0), 'the cursor does not run by itself after the event');
});

test('S05-03 the room notebook in room idle keeps its menu guard', () => {
  const h = host();
  h.press();
  const input = h.session.nativeCursorInput;
  assert.equal(input.directionKeys.currentRawKey, -4);
  h.session.wait = null;
  h.menu.open(1, { choiceRef: false });
  assert.equal(h.menu.isOpen(), true);
  h.keyup({ key: 'ArrowRight', code: 'ArrowRight' });
  assert.equal(input.key?.kind, 'direction', 'the room-idle notebook still suppresses the room release');
  assert.equal(input.directionKeys.currentRawKey, -4);
});

test('S05-03 a choiceRef menu in room idle keeps its menu guard', () => {
  const h = host();
  h.press();
  const input = h.session.nativeCursorInput;
  assert.equal(input.directionKeys.currentRawKey, -4);
  h.session.wait = null;
  h.menu.open(1, { choiceRef: true });
  assert.equal(h.menu.isOpen(), true);
  h.keyup({ key: 'ArrowRight', code: 'ArrowRight' });
  assert.equal(input.key?.kind, 'direction', 'no event wait: B06 does not run');
  assert.equal(input.directionKeys.currentRawKey, -4);
});

// Review round 2 branch regression: reach shipped map 31 door 1/event 3,
// admit the reference notebook through the live choice host (openNativeMenu
// over the pending select:31:7:24:1 owner, never a direct menu.open), release
// the held direction inside the choice-reference notebook, finish the event,
// and assert the key cleared and the next idle frames stay at the same X.
// Native: EventMgr_OnMsgEvent 0x377f0 and GMenuFrame_SetElementFunc 0x3af28
// install 0x4d978 MainFrame_NullKey; GameFrame_KeyReleased 0x3cfe4 would
// store -9999 (0x3d048/0x3d064) but is unreachable while the menu owns the
// callback, so B06 drops the matching release here instead.
test('S05-03 map 31 live-choice: held Right cleared on key-up inside the choice-reference notebook and idle frames stay put', () => {
  const maps = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8')).maps;
  const map31 = maps.find(map => map.id === 31);
  const h = makeS05Host({ map: map31, imageDimensions: { [map31.imageId]: { w: 240, h: 240 } } });
  loadFunctions(h.c, ['isEditableKeyTarget', 'keyActionFor', 'moveSessionCursor',
    'releasePack1KeysOnVisibleBlur']);
  Object.assign(h.c, { movePlayerCursor });
  const { session } = h;
  session.setSkipEvent(true);
  for (let i = 0; i < 25 && (session.wait || session.funcQueue.length); i += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    session.tick();
  }
  session.setSkipEvent(false);
  assert.equal(session.wait, null);
  session.moveCursorImmediate(220, 120, 's05-03-live');
  const contact = session.refreshNativeCursorContact();
  assert.equal(contact.hit?.eventId, 3, 'map 31 door 1/event 3 contact');
  vm.runInContext('moveSessionCursor(1, 0, false)', h.c);
  assert.equal(session.nativeCursorInput.directionKeys.currentRawKey, -4);
  assert.equal(session.inspect(contact.hit.eventId), true);
  session.setSkipEvent(true);
  for (let i = 0; i < 25 && session.wait !== 'select'; i += 1) session.tick();
  assert.equal(session.wait, 'select');
  assert.equal(session.select.options.length, 3);
  const choiceId = session.select.id;
  assert.equal(choiceId, 'select:31:7:24:1');
  h.c.choiceOwner = { session, id: choiceId };
  assert.equal(h.c.openNativeMenu(1, { choiceRef: true }), true,
    'the live choice host admits the reference notebook');
  assert.equal(h.menu.snapshot().choiceRef, true);
  const keyup = vm.runInContext(listenerSource('keyup', 'releaseNativeRoomKey'), h.c);
  keyup({ type: 'keyup', target: BODY, repeat: false, preventDefault() {},
    key: 'ArrowRight', code: 'ArrowRight' });
  assert.equal(session.nativeCursorInput.key, null,
    'B06 cleared the held direction on its key-up inside the live choice notebook');
  assert.equal(session.nativeCursorInput.directionKeys.currentRawKey, null);
  h.menu.close();
  session.respondSelect(0);
  const before = session.snapshot().cursor.x;
  for (let i = 0; i < 25 && (session.wait || session.funcQueue.length); i += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    session.tick();
  }
  assert.equal(session.wait, null, 'the shipped event finishes after the choice');
  const xs = [];
  for (let i = 0; i < 4; i += 1) { h.step(); xs.push(session.snapshot().cursor.x); }
  assert.deepEqual(xs, Array(4).fill(before),
    'the cursor does not run by itself after the live choice event');
  assert.equal(before, 220);
});

test('S05-03 map 31 live-choice: held Right cleared on blur inside the choice-reference notebook and idle frames stay put', () => {
  const maps = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8')).maps;
  const map31 = maps.find(map => map.id === 31);
  const h = makeS05Host({ map: map31, imageDimensions: { [map31.imageId]: { w: 240, h: 240 } } });
  loadFunctions(h.c, ['isEditableKeyTarget', 'keyActionFor', 'moveSessionCursor',
    'releasePack1KeysOnVisibleBlur']);
  Object.assign(h.c, { movePlayerCursor });
  const { session } = h;
  session.setSkipEvent(true);
  for (let i = 0; i < 25 && (session.wait || session.funcQueue.length); i += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    session.tick();
  }
  session.setSkipEvent(false);
  assert.equal(session.wait, null);
  session.moveCursorImmediate(220, 120, 's05-03-live-blur');
  const contact = session.refreshNativeCursorContact();
  assert.equal(contact.hit?.eventId, 3);
  vm.runInContext('moveSessionCursor(1, 0, false)', h.c);
  assert.equal(session.nativeCursorInput.directionKeys.currentRawKey, -4);
  assert.equal(session.inspect(contact.hit.eventId), true);
  session.setSkipEvent(true);
  for (let i = 0; i < 25 && session.wait !== 'select'; i += 1) session.tick();
  assert.equal(session.wait, 'select');
  const choiceId = session.select.id;
  h.c.choiceOwner = { session, id: choiceId };
  assert.equal(h.c.openNativeMenu(1, { choiceRef: true }), true);
  h.c.releasePack1KeysOnVisibleBlur({ type: 'blur' });
  assert.equal(session.nativeCursorInput.key, null);
  assert.equal(session.nativeCursorInput.directionKeys.currentRawKey, null);
  h.menu.close();
  session.respondSelect(0);
  const before = session.snapshot().cursor.x;
  for (let i = 0; i < 25 && (session.wait || session.funcQueue.length); i += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    session.tick();
  }
  assert.equal(session.wait, null);
  const xs = [];
  for (let i = 0; i < 4; i += 1) { h.step(); xs.push(session.snapshot().cursor.x); }
  assert.deepEqual(xs, Array(4).fill(before));
  assert.equal(before, 220);
});

test('S05-03 map 31 live-choice: still-held Right keeps stepping after the event as a control', () => {
  const maps = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8')).maps;
  const map31 = maps.find(map => map.id === 31);
  const h = makeS05Host({ map: map31, imageDimensions: { [map31.imageId]: { w: 240, h: 240 } } });
  loadFunctions(h.c, ['isEditableKeyTarget', 'keyActionFor', 'moveSessionCursor',
    'releasePack1KeysOnVisibleBlur']);
  Object.assign(h.c, { movePlayerCursor });
  const { session } = h;
  session.setSkipEvent(true);
  for (let i = 0; i < 25 && (session.wait || session.funcQueue.length); i += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    session.tick();
  }
  session.setSkipEvent(false);
  assert.equal(session.wait, null);
  session.moveCursorImmediate(220, 120, 's05-03-live-held');
  const contact = session.refreshNativeCursorContact();
  assert.equal(contact.hit?.eventId, 3);
  vm.runInContext('moveSessionCursor(1, 0, false)', h.c);
  assert.equal(session.nativeCursorInput.directionKeys.currentRawKey, -4);
  assert.equal(session.inspect(contact.hit.eventId), true);
  session.setSkipEvent(true);
  for (let i = 0; i < 25 && session.wait !== 'select'; i += 1) session.tick();
  assert.equal(session.wait, 'select');
  const choiceId = session.select.id;
  h.c.choiceOwner = { session, id: choiceId };
  assert.equal(h.c.openNativeMenu(1, { choiceRef: true }), true);
  // No release: the hold stays.
  assert.equal(session.nativeCursorInput.directionKeys.currentRawKey, -4);
  h.menu.close();
  session.respondSelect(0);
  const before = session.snapshot().cursor.x;
  for (let i = 0; i < 25 && (session.wait || session.funcQueue.length); i += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    session.tick();
  }
  assert.equal(session.wait, null);
  for (let i = 0; i < 4; i += 1) h.step();
  assert.equal(session.snapshot().cursor.x, before + 10,
    'still-held Right steps 220 -> 230 after the live choice event');
});
