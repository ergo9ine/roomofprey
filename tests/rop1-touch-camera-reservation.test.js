// Synthetic room fixtures exercise real VM and extracted app input functions.
// Saved row2766 is the separate native/whole-app pixel evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { ROP1_PACK, ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK } from '../src/game/registry.js';
import { NativeCursorInput, isRoomIdle, movePlayerCursor, resolveSceneLayout } from '../src/game/player-actions.js';
import { describeCursor } from '../src/render/native-cursor.js';
import { hitTestHudBottom } from '../src/render/native-hud.js';
import { viewportGeometry } from '../src/render/viewport.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { readPack1ApkMember } from '../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { readReviewedNative } from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
function make(w = 248, h = 206, gamePack = ROP1_PACK) {
  const map = { id: 900, imageId: 0, doors: [], sprites: [],
    conditions: { chunks: [{ id: 0, hex: '' }] },
    functions: { chunks: [{ id: 0, hex: '' }] }, strings: { entries: [] } };
  const s = new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w, h } }, gamePack });
  s.loadMap(900);
  s.camera = { x: 0, y: 0 }; // Explicit unit baseline, never native RAM injection.
  s.setCursorPos(62, 64);
  return s;
}
function host(s) {
  const input = new NativeCursorInput(s.nativeDirectionKeys);
  s.nativeCursorInput = input;
  const owner = { session: s, input };
  const c = vm.createContext({ session: s, currentNativeCursorOwner: () => owner,
    nativeMenu: { isOpen: () => false }, isRoomIdle, movePlayerCursor, viewportGeometry,
    resolveSceneLayout, describeCursor, hitTestHudBottom,
    imageDimensions: { 0: { ...s.viewport.dims } }, maps: s.mapsById, pendingNativeMenuOpen: null,
    lastSnap: s.snapshot(), Date });
  vm.runInContext(extractHostFunctions(source, [
    'consumeNativeWorldPoint', 'processNativeCursorInput', 'syncNativeCursorMovementMode',
  ]).source, c);
  return { c, input };
}

test('ARM pins map option1 and touch Y/X before drawMap, then next Process camera service', () => {
  const native = readReviewedNative(readPack1ApkMember(readFileSync('roomofprey1_64bit_v6.apk'), 'assets/guest/libroomofprey1.arm32'));
  assert.equal(native.read(0x4e9dc, 4).readUInt32LE(), 0xe3a00001);
  for (const [at, target] of [[0x50c24, 0x4e9d8], [0x4e9e0, 0x4e5ec],
    [0x3c844, 0x3109c], [0x3c854, 0x31b3c], [0x31334, 0x4ea68],
    [0x3daec, 0x3c700], [0x3daf0, 0x4f71c], [0x3dd8c, 0x50cd4]]) {
    const word = native.read(at, 4).readUInt32LE();
    assert.equal(word >>> 24, 0xeb);
    assert.equal(at + 8 + ((word << 8) >> 6), target, at.toString(16));
  }
});

test('actual app row2766 touch reserves x8 during Render without moving camera; next ticks move 5 then8', () => {
  const s = make(), { c, input } = host(s);
  input.queuePoint({ x: 227, y: 281 });
  assert.deepEqual(s.game.cursor, { x: 62, y: 64 });
  c.consumeNativeWorldPoint();
  assert.deepEqual(s.game.cursor, { x: 227, y: 184 });
  assert.deepEqual(s.camera, { x: 0, y: 0 });
  assert.deepEqual(s.cursorCameraTarget, { x: 8, y: 0 });
  assert.equal(s.cameraEffOn, false);
  assert.equal(input.key.kind, 'ok');
  s.tick(); assert.equal(s.camera.x, 5);
  s.tick(); assert.equal(s.camera.x, 8);
  assert.notEqual(s.cursorCameraTarget, null);
  s.tick(); assert.equal(s.cursorCameraTarget, null);
});

test('touch default processes Y then X: X reservation replaces both target coordinates', () => {
  const s = make(500, 700);
  s.touchMoveTo(220, 290);
  assert.deepEqual(s.camera, { x: 0, y: 0 });
  assert.deepEqual(s.cursorCameraTarget, { x: 120, y: 0 });
  assert.deepEqual(s.game.cursor, { x: 220, y: 290 });
});

test('explicit X ignores an out-of-deadzone stationary Y; explicit Y ignores stationary X', () => {
  const s = make(500, 700);
  s.setCursorPos(220, 290);
  s.touchMoveTo(225, 290, { axis: 'x' });
  assert.deepEqual(s.cursorCameraTarget, { x: 120, y: 0 });
  s.touchMoveTo(225, 295, { axis: 'y' });
  assert.deepEqual(s.cursorCameraTarget, { x: 0, y: 200 });
});

test('zero delta in the explicitly requested axis still reserves beyond its deadzone', () => {
  const s = make(500, 700); s.setCursorPos(220, 290);
  assert.deepEqual(s.touchMoveTo(220, 290, { axis: 'x' }), { moved: false });
  assert.deepEqual(s.cursorCameraTarget, { x: 120, y: 0 });
  s.touchMoveTo(220, 290, { axis: 'y' });
  assert.deepEqual(s.cursorCameraTarget, { x: 0, y: 200 });
});

test('rejected app X keeps successful Y reservation and does not queue OK', () => {
  // Approved ROP1-B89 (S05-06): the port rejects the tap when either axis is outside, before either move.
  const s = make(500, 700), { c, input } = host(s);
  input.queuePoint({ x: 501, y: 342 });
  c.consumeNativeWorldPoint();
  assert.deepEqual(s.game.cursor, { x: 62, y: 64 });
  assert.equal(s.cursorCameraTarget, null);
  assert.equal(input.key, null);
});

test('direction reserves before the same Process VM tick; stationary axis cannot replace it', () => {
  const s = make(500, 700), { c, input } = host(s);
  s.setCursorPos(199, 290);
  input.queueKey({ kind: 'direction', dx: 1, dy: 0, fast: false, startedAt: Date.now() });
  c.processNativeCursorInput();
  assert.deepEqual(s.game.cursor, { x: 205, y: 290 });
  assert.deepEqual(s.camera, { x: 0, y: 0 });
  assert.deepEqual(s.cursorCameraTarget, { x: 120, y: 0 });
  s.tick(); assert.deepEqual(s.camera, { x: 5, y: 0 });
  c.processNativeCursorInput(); assert.equal(s.game.cursor.x, 205, 'held direction is refused while camera owns state1');
  const body = extractHostFunctions(source, ['gameStep']).source;
  assert.ok(body.indexOf('processNativeCursorInput();') < body.indexOf('session.tick();'));
});

test('all cardinal directions reserve only their axis; zero direction has no reservation', () => {
  for (const [dx, dy, expected] of [[1, 0, [170, 50]], [-1, 0, [0, 50]], [0, 1, [50, 250]], [0, -1, [50, 0]]]) {
    const s = make(500, 700); s.camera = { x: 50, y: 50 };
    s.setCursorPos(dx < 0 ? 89 : 249, dy < 0 ? 69 : 325);
    s.movePlayer(dx, dy);
    assert.deepEqual([s.cursorCameraTarget.x, s.cursorCameraTarget.y], expected);
    assert.deepEqual(s.camera, { x: 50, y: 50 });
  }
  const s = make(500, 700); s.setCursorPos(220, 290); s.movePlayer(0, 0);
  assert.equal(s.cursorCameraTarget, null);
});

test('existing scripted default retains X then Y replacement order', () => {
  const s = make(500, 700); s.moveCursorImmediate(220, 290, 'unit');
  assert.deepEqual(s.cursorCameraTarget, { x: 0, y: 200 });
  assert.deepEqual(s.camera, { x: 0, y: 0 });
});

test('no-scroll rooms, hidden/busy guards and input validation remain intact', () => {
  const s = make(200, 180); s.touchMoveTo(500, 500);
  assert.deepEqual(s.game.cursor, { x: 190, y: 170 });
  assert.equal(s.cursorCameraTarget, null);
  s.game.cursorVisible = false;
  assert.deepEqual(s.touchMoveTo(10, 10), { moved: false });
  s.game.cursorVisible = true; s.wait = 'dialogue';
  assert.throws(() => s.touchMoveTo(10, 10), /busy/);
  s.wait = null;
  assert.throws(() => s.touchMoveTo(NaN, 10), TypeError);
  assert.throws(() => s.touchMoveTo(10, 10, { axis: 'z' }), TypeError);
});

test('packs2-6 retain immediate touch and direction follow with no pending target', () => {
  for (const pack of [ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK]) {
    const s = make(248, 206, pack); s.touchMoveTo(227, 184);
    assert.deepEqual(s.camera, { x: 8, y: 0 });
    assert.equal(s.cursorCameraTarget, null);
    s.camera = { x: 0, y: 0 }; s.setCursorPos(199, 64); s.movePlayer(1, 0);
    assert.equal(s.camera.x, 5); assert.equal(s.cursorCameraTarget, null);
  }
});
