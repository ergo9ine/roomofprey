import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { ROP1_PACK, ROP2_PACK, ROP3_PACK, ROP4_PACK } from '../src/game/registry.js';
import { movePlayerCursor, isRoomIdle } from '../src/game/player-actions.js';
import { readPack1ApkMember } from '../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { readReviewedNative } from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';
import { cursorCameraPlans, cursorCameraCommands, readCursorCameraStates } from '../tools/rop-audit/rop1-cursor-camera-cpu-audit.mjs';

const map = (id, hex = '') => ({ id, imageId: 0, doors: [], sprites: [],
  conditions: { chunks: [{ id: 0, hex: '01' }] }, functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex }] }, strings: { entries: [] } });
const context = hex => ({ mapsJson: { maps: [map(900, hex), map(901)] }, spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 301, h: 176 } } });
const make = (hex = '') => { const s = new GameSession(context(hex)); s.enterMap(900); return s; };
const reserve = s => s.moveCursorImmediate(249, 56, 'test');

test('original ARM pins option-1 reservation, idle processing and no-error key refusal', () => {
  const native = readReviewedNative(readPack1ApkMember(readFileSync('roomofprey1_64bit_v6.apk'), 'assets/guest/libroomofprey1.arm32'));
  for (const [at, word] of [[0x4e9dc, 0xe3a00001], [0x311b4, 0xe3530001], [0x31334, 0xeb0075cb],
    [0x3dd8c, 0xeb004bd0], [0x3d7b4, 0x1a000066], [0x50e5c, 0xebff7fa6]]) {
    assert.equal(native.read(at, 4).readUInt32LE(), word, at.toString(16));
  }
});

test('scripted cursor reserves without jumping; event end retains it and idle ticks finish without recenter', () => {
  const s = make('06f9003800');
  assert.deepEqual(s.snapshot().camera, { x: 30, y: 0 });
  assert.deepEqual(s.snapshot().cursorCameraTarget, { x: 61, y: 0 });
  assert.equal(s.cameraEffOn, false);
  s.tick(); assert.equal(s.wait, null); assert.equal(s.camera.x, 30);
  for (const x of [35, 40, 45, 50, 55, 60, 61]) { s.tick(); assert.equal(s.camera.x, x); assert.notEqual(s.cursorCameraTarget, null); }
  s.tick(); assert.equal(s.cursorCameraTarget, null);
  assert.deepEqual(s.game.cursor, { x: 249, y: 56 });
});

test('reservation stays parked during fade and skip, but is released by a map load', () => {
  const s = make('06f90038002f0002');
  s.tick(); assert.equal(s.wait, 'fade');
  s.setSkipEvent(true); s.tick(); assert.equal(s.camera.x, 30);
  assert.deepEqual(s.cursorCameraTarget, { x: 61, y: 0 });
  s.enterMap(901); assert.equal(s.cursorCameraTarget, null); assert.equal(s.camera.x, 30);
});

test('actual player action seam ignores direction keys while reserved, then accepts after completion', () => {
  const s = make(); reserve(s); assert.equal(isRoomIdle(s.snapshot()), true);
  const before = s.snapshot();
  const result = movePlayerCursor(s, before, -1, 0);
  assert.deepEqual(result, { snapshot: before, atEdge: false });
  assert.deepEqual(s.snapshot(), before);
  for (let i = 0; i < 8; i++) s.tick();
  movePlayerCursor(s, s.snapshot(), -1, 0); assert.equal(s.game.cursor.x, 244);
});

test('reservation is copied in snapshots and JSON continuations, legacy saves default to none', () => {
  const s = make(); reserve(s); const snap = s.snapshot(); snap.cursorCameraTarget.x = 0;
  assert.equal(s.cursorCameraTarget.x, 61);
  const save = JSON.parse(JSON.stringify(s.serialize())), r = GameSession.deserialize(save, context(''));
  r.cursorCameraTarget.x = 0; assert.equal(s.cursorCameraTarget.x, 61);
  const resumed = GameSession.deserialize(save, context(''));
  assert.equal(Object.hasOwn(save, 'nativeCursorInput'), false, 'room input/contact is transient, not checkpoint data');
  for (let i = 0; i < 8; i++) {
    s.tick(); resumed.tick();
    const { nativeCursorInput: liveInput, ...live } = s.snapshot();
    const { nativeCursorInput: restoredInput, ...restored } = resumed.snapshot();
    assert.deepEqual(live, restored);
    assert.equal(s.nativeCursorInput?.pending ?? false, false);
    assert.equal(resumed.nativeCursorInput?.pending ?? false, false);
  }
  delete save.cursorCameraTarget; assert.equal(GameSession.deserialize(save, context('')).cursorCameraTarget, null);
  save.cursorCameraTarget = { x: 62, y: 0 }; assert.throws(() => GameSession.deserialize(save, context('')), /invalid cursor camera target/);
});

test('opposite direction replaces the pending destination; explicit camera and effect setters take ownership', () => {
  const s = make(); reserve(s); s.moveCursorImmediate(4, 56, 'test');
  assert.deepEqual(s.cursorCameraTarget, { x: 0, y: 0 }); assert.equal(s.camera.x, 30);
  reserve(s); s.startCamera('smooth', { x: 0, y: 0 }, [120, 0, 100, 0]); assert.equal(s.cursorCameraTarget, null);
  for (let i = 0; i < 6; i++) s.progressCamera();
  assert.equal(s.camera.x, 0); assert.equal(s.game.cursor.x, 249);
  s.progressCamera(); assert.equal(s.cameraEffOn, false); assert.equal(s.wait, 'camera');
  // Approved ROP1-B15 (S05-02): pack 1 omits DPY 52, so showH 176 centers at y 88.
  assert.deepEqual(s.game.cursor, { x: 120, y: 88 }, 'native effOn-clear call already recenters');
  s.progressCamera(); assert.equal(s.wait, null);
  reserve(s); s.execute({ id: 1, pc: 0 }, { opcode: 45, operands: Uint8Array.of(1, 0), offset: 0 });
  assert.equal(s.cursorCameraTarget, null); assert.equal(s.wait, 'mapEffect');
});

test('non-pack1 cursor follow and serialization shape remain unchanged', () => {
  for (const pack of [ROP2_PACK, ROP3_PACK, ROP4_PACK]) {
    const s = make(); s.gamePack = pack; reserve(s);
    assert.equal(s.camera.x, 61); assert.equal(s.cursorCameraTarget, null);
    assert.equal(Object.hasOwn(s.snapshot(), 'cursorCameraTarget'), false);
    assert.equal(Object.hasOwn(s.serialize(), 'cursorCameraTarget'), false);
  }
});

test('CPU plans use real owner calls, with no injected camera or cursor memory', () => {
  for (const plan of cursorCameraPlans()) {
    const commands = cursorCameraCommands(plan);
    assert.ok(commands.every(c => !c.write));
    assert.ok(commands.some(c => c.call === 'getCameraState'));
    const native = { status: 'CALLS_RETURNED', error: null, runtime_before: {}, runtime_after: {},
      observations: commands.map(c => c.call ? { call: c.call, r0: 0 }
        : c.read ? { ...c, hex: '00'.repeat(c.read.size) } : c), calls: [] };
    let time = 100000;
    for (const c of commands) { if (c.clock_ms != null) time = c.clock_ms; if (c.call) native.calls.push({ name: c.call, args: c.args ?? [], at_ms: time }); }
    assert.equal(readCursorCameraStates(native, plan).length, plan.steps.length);
    const bad = structuredClone(native); bad.calls[0].args = [99];
    assert.throws(() => readCursorCameraStates(bad, plan));
    const badTime = structuredClone(native); badTime.calls.at(-1).at_ms++;
    assert.throws(() => readCursorCameraStates(badTime, plan));
  }
});
