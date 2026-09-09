// Controlled app/VM integration, not an APK replay or framebuffer proof.
// Expected literals are the reviewed native boundaries, not a second step oracle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { ROP1_PACK, ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK } from '../src/game/registry.js';
import { NativeCursorInput, isRoomIdle, movePlayerCursor, resolveSceneLayout } from '../src/game/player-actions.js';
import { describeCursor } from '../src/render/native-cursor.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const actual = extractHostFunctions(source, [
  'currentNativeCursorOwner', 'gameTouchClock', 'moveSessionCursor', 'processNativeCursorInput',
  'syncNativeCursorMovementMode',
]).source;

function make(pack = ROP1_PACK, w = 200, h = 180) {
  const map = { id: 900, imageId: 0, doors: [], sprites: [],
    conditions: { chunks: [{ id: 0, hex: '' }] },
    functions: { chunks: [{ id: 0, hex: '' }] }, strings: { entries: [] } };
  const session = new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w, h } }, gamePack: pack });
  session.loadMap(900);
  session.camera = { x: 0, y: 0 }; // Explicit synthetic unit baseline.
  session.setCursorPos(62, 64);
  session.drainEffects();
  return session;
}

function host(session = make()) {
  let now = 1000, menuOpen = false;
  const c = vm.createContext({ session, request: 7, nativeCursorOwner: null,
    NativeCursorInput, isRoomIdle, movePlayerCursor, resolveSceneLayout, describeCursor,
    paused: false, halt: null, mg: null,
    pendingNativeMenuOpen: null, lastSnap: session.snapshot(),
    Date: { now: () => now }, gate: { isCurrent: token => token === c.request },
    nativeMenu: { isOpen: () => menuOpen }, quickSaveOwnsInput: () => false });
  vm.runInContext(actual, c);
  return { c, session,
    get input() { return session.nativeCursorInput; },
    press(at = 1000, dx = 1, dy = 0, fast = false) {
      now = at; c.moveSessionCursor(dx, dy, fast);
    },
    process(at) { now = at; c.processNativeCursorInput(); },
    menu(open) { menuOpen = open; },
  };
}

for (const [start, at, step] of [
  [1000, 1000, 6], [1000, 1050, 6], [1000, 1500, 6], [1000, 1501, 9],
  [0, 0, 5], [0, 50, 5], [0, 500, 5], [0, 501, 5],
]) test(`actual app direction timestamp ${start}, Process ${at}: ${step}px`, () => {
  const h = host();
  h.press(start);
  assert.equal(h.session.game.cursor.x, 62, 'callback only reserves the key');
  h.process(at);
  assert.deepEqual(h.session.game.cursor, { x: 62 + step, y: 64 });
  if (start === 0) {
    assert.equal(h.input.key, null, 'timestamp0 input ends after one Process pulse');
    assert.equal(h.input.directionKeys.currentRawKey, null);
    h.process(at + 55);
    assert.deepEqual(h.session.game.cursor, { x: 62 + step, y: 64 }, 'second Process has no held direction');
  } else {
    assert.equal(h.input.key.startedAt, start, 'positive timestamp retains the held key');
  }
});

test('held direction takes 6 through exactly 500ms and 9 only after that boundary', () => {
  const h = host(); h.press(1000);
  h.process(1050); assert.equal(h.session.game.cursor.x, 68);
  h.process(1500); assert.equal(h.session.game.cursor.x, 74);
  h.process(1501); assert.equal(h.session.game.cursor.x, 83);
});

test('Shift-derived fast input does not override the native timestamp step', () => {
  const h = host(); h.press(1000, 1, 0, true);
  assert.equal(h.input.key.fast, true);
  h.process(1050); assert.equal(h.session.game.cursor.x, 68);
  h.process(1500); assert.equal(h.session.game.cursor.x, 74);
  h.process(1501); assert.equal(h.session.game.cursor.x, 83);
  const zero = host(); zero.press(0, 1, 0, true); zero.process(501);
  assert.equal(zero.session.game.cursor.x, 67);
});

test('a same-key repeat preserves the held timestamp; an opposite key replaces the slot', () => {
  // Approved ROP1-B88 (S05-01): GameFrame_KeyPressed 0x3dc70 keeps one slot;
  // the port lets a different key replace it with its own timestamp.
  const h = host(); h.press(1000);
  const key = h.input.key;
  h.press(1200);
  assert.equal(h.input.key, key, 'a repeat of the held key is not a new press');
  assert.equal(key.startedAt, 1000);
  assert.equal(key.dx, 1);
  h.process(1201);
  assert.equal(h.session.game.cursor.x, 68);
  h.press(1500, -1, 0, true);
  const left = h.input.key;
  assert.notEqual(left, key);
  assert.equal(left.dx, -1);
  assert.equal(left.dy, 0);
  assert.equal(left.startedAt, 1500);
  h.process(1501);
  assert.deepEqual(h.session.game.cursor, { x: 62, y: 64 });
  h.input.releaseKey(); h.process(1510);
  assert.deepEqual(h.session.game.cursor, { x: 62, y: 64 }, 'released direction is inert');
  h.press(1600, 0, 1); h.process(1650);
  assert.deepEqual(h.session.game.cursor, { x: 62, y: 70 });
  assert.equal(h.input.key.startedAt, 1600);
});

test('app busy and modal guards cannot reserve or consume an extra direction', () => {
  const h = host(); h.session.wait = 'dialogue'; h.press();
  const collisionOwner = h.input;
  assert.equal(collisionOwner.pending, false); assert.equal(collisionOwner.key, null);
  h.session.wait = null; h.menu(true); h.press(); assert.equal(h.input, collisionOwner);
  assert.equal(collisionOwner.key, null);
  h.menu(false); h.c.paused = true; h.press(); assert.equal(h.input, collisionOwner);
  assert.equal(collisionOwner.key, null);
  h.c.paused = false; h.press();
  const input = h.input, owner = h.c.nativeCursorOwner;
  const history = { ...input.directionKeys };
  h.menu(true); h.process(1050); assert.equal(h.session.game.cursor.x, 62);
  h.menu(false); h.session.wait = 'dialogue'; h.process(1501);
  assert.equal(h.input, input, 'temporary EventMgr ownership preserves the input object');
  assert.equal(h.c.nativeCursorOwner, owner);
  assert.deepEqual({ ...input.directionKeys }, history, 'busy Process must not erase GameFrame key history');
  assert.equal(h.session.game.cursor.x, 62);
  h.session.wait = null; h.process(1556);
  assert.equal(h.session.game.cursor.x, 71, 'resumed key ages from the original admitted down');
});

test('camera reservation refuses held direction before the app reaches the movement seam', () => {
  const session = make(ROP1_PACK, 500, 700), h = host(session);
  session.setCursorPos(199, 64); h.press(1000); h.process(1050);
  assert.equal(session.game.cursor.x, 205);
  assert.deepEqual(session.cursorCameraTarget, { x: 120, y: 0 });
  session.tick(); assert.equal(session.camera.x, 5);
  h.process(1501); assert.equal(session.game.cursor.x, 205);
  assert.equal(h.input.key.startedAt, 1000);
});

for (const blocked of ['hidden', 'confirmation']) test(`timestamp0 ${blocked} consumes its pulse without moving or clearing double history`, () => {
  const h = host(); h.press(0);
  h.input.directionKeys.pendingDouble = true; // Explicit unit boundary, not an earned route.
  if (blocked === 'hidden') h.session.game.cursorVisible = false;
  else h.input.pressOk('examine', 4);
  h.process(55);
  assert.deepEqual(h.session.game.cursor, { x: 62, y: 64 });
  assert.equal(h.input.key, null);
  assert.equal(h.input.directionKeys.currentRawKey, null);
  assert.equal(h.input.directionKeys.pendingDouble, true);
  assert.equal(h.input.directionKeys.previousRawKey, -4);
});

test('timestamp0 camera guard preserves the pulse before the native KeyProcess tail', () => {
  const h = host(); h.press(0);
  h.session.cursorCameraTarget = { x: 1, y: 0 }; // Explicit unit reservation.
  h.process(55);
  assert.equal(h.input.key.startedAt, 0);
  assert.equal(h.input.directionKeys.currentRawKey, -4);
  assert.deepEqual(h.session.game.cursor, { x: 62, y: 64 });
});

test('hidden cursor remains unmoved through the actual app and movement APIs', () => {
  const h = host(); h.session.game.cursorVisible = false;
  h.press(1000); h.process(1501);
  assert.deepEqual(h.session.game.cursor, { x: 62, y: 64 });
  assert.equal(h.session.drainEffects().some(e => e.type === 'cursorMove'), false);
});

test('native literal steps do not replace the default/fast cursor speed banks', () => {
  const s = make(); s.game.cursorDefSpd = 3; s.game.cursorFastSpd = 17;
  movePlayerCursor(s, s.snapshot(), 1, 0); assert.equal(s.game.cursor.x, 65);
  movePlayerCursor(s, s.snapshot(), 1, 0, { fast: true }); assert.equal(s.game.cursor.x, 82);
  for (const step of [5, 6, 9, 40]) {
    s.setCursorPos(62, 64);
    movePlayerCursor(s, s.snapshot(), 1, 0, { fast: true, nativeKeyStep: step });
    assert.equal(s.game.cursor.x, 62 + step);
  }
  assert.equal(s.game.cursorDefSpd, 3); assert.equal(s.game.cursorFastSpd, 17);
  assert.throws(() => movePlayerCursor(s, s.snapshot(), 1, 0, { nativeKeyStep: 7 }), /invalid native direction step/);
});

test('packs2-6 ignore the Pack1 step option and retain their bank-controlled movement', () => {
  for (const pack of [ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK]) {
    const s = make(pack); s.game.cursorDefSpd = 3; s.game.cursorFastSpd = 17;
    movePlayerCursor(s, s.snapshot(), 1, 0, { nativeKeyStep: 6 });
    assert.equal(s.game.cursor.x, 65, `pack ${pack.id} ordinary bank`);
    movePlayerCursor(s, s.snapshot(), 1, 0, { fast: true, nativeKeyStep: 40 });
    assert.equal(s.game.cursor.x, 82, `pack ${pack.id} fast bank`);
    movePlayerCursor(s, s.snapshot(), 1, 0, { nativeKeyStep: 7 });
    assert.equal(s.game.cursor.x, 85, `pack ${pack.id} ignores Pack1-only validation`);
  }
});
