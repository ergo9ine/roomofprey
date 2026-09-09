import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { NativeCursorInput, isRoomIdle, movePlayerCursor, resolveSceneLayout } from '../src/game/player-actions.js';
import { describeCursor } from '../src/render/native-cursor.js';
import { fnSource } from './helpers/host-input-source.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const probe = spawnSync(process.execPath, ['tools/rop-audit/run-native-elf.mjs', '--probe'], {
  cwd: root, encoding: 'utf8', windowsHide: true,
  env: { ...process.env, PYTHONPATH: resolve(root, '.analysis/native-audit/deps') },
});
const python = probe.status === 0 ? JSON.parse(probe.stdout).python : null;

// setBeforeCursor 0x301cc..0x301d4 restores motion with cursor+0x3c;
// Cursor_MoveAndCheck 0x31990 -> 0x3178c..0x31798 writes the new direction later.
test('S05-01 original ARM restores rightward dash before recording a leftward step', {
  skip: python ? false : 'requires Python with Capstone/pyelftools/Unicorn',
}, () => {
  const result = spawnSync(python, ['-I', '-B', 'tests/helpers/s05-native.py'], {
    cwd: root, encoding: 'utf8', windowsHide: true, timeout: 30000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { x: 50, type: 0, motion: 3, direction: 4, lastDirection: 3 });
  // 0x3197c/0x31988 -> 0x318fc -> 0x3178c: even a skipped step records direction3.
  const zero = spawnSync(python, ['-I', '-B', '-c',
    "import runpy,json; m=runpy.run_path('tests/helpers/s05-native.py'); print(json.dumps(m['foot_direction'](True)))"], {
    cwd: root, encoding: 'utf8', windowsHide: true, timeout: 30000,
  });
  assert.equal(zero.status, 0, zero.stderr);
  assert.deepEqual(JSON.parse(zero.stdout), { x: 56, type: 2, motion: 0, direction: 0, lastDirection: 3 });
});

test('Approved ROP1-B14 (S05-01): actual Process restores movement in the new direction when leaving a door', () => {
  const sprites = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url)));
  const map = { id: 900, imageId: 0, doors: [], sprites: [],
    conditions: { chunks: [{ id: 0, hex: '' }] }, functions: { chunks: [] }, strings: { entries: [] } };
  const session = new GameSession({ maps: [map], sprites, imageDimensions: { 0: { w: 230, h: 206 } } });
  session.loadMap(900);
  // Controlled fixture using the starting-room door geometry, no claimed story replay.
  session.game.doors = [{ x: 69, y: 84, w: 29, h: 48, state: 1, imageIndex: -1, eventId: 0 }];
  session.setCursorPos(4, 90); session.tick();
  let now = 1000, samples = null;
  const c = vm.createContext({ session, request: 7, nativeCursorOwner: null, NativeCursorInput,
    isRoomIdle, movePlayerCursor, resolveSceneLayout, describeCursor,
    maps: session.mapsById, sprites: session.nativeCursorSpriteDefs,
    nativeMenu: { isOpen: () => false }, Date: { now: () => samples?.shift() ?? now }, lastSnap: session.snapshot() });
  vm.runInContext(['currentNativeCursorOwner', 'syncNativeCursorMovementMode', 'processNativeCursorInput']
    .map(name => fnSource(name)).join('\n'), c);
  const input = c.currentNativeCursorOwner(true).input;
  function step(at, dx, press = true) {
    now = at;
    if (press) assert.equal(input.queueKey({ kind: 'direction', dx, dy: 0, startedAt: at }), true);
    c.processNativeCursorInput();
    return session.game.cursor.x;
  }
  assert.equal(step(1000, 1), 10); input.releaseKey();
  assert.equal(step(1100, 1), 50);
  assert.equal(input.movement.direction, 4);
  assert.equal(step(1150, 1, false), 56);
  assert.equal(input.visualMode, 'foot');
  // Approved ROP1-B341 (S05-02): the APK saves the running motion-3 jump and replays it on exit; the port saves a motion-3 as ended motion 0.
  assert.equal(input.beforeFootMovement.motion, 0);
  input.releaseKey();
  assert.equal(step(1200, -1), 50);
  assert.equal(input.lastDirection, 3, 'epilogue still records the new direction');
  assert.equal(input.visualMode, 'examine');
  // Approved ROP1-B14 (S05-01): the APK restored the preceding direction (4); the port restores the current direction (3).
  // Approved ROP1-B341 (S05-02): the saved jump is ended, so no 4-frame replay is drawn.
  assert.equal(input.movement.direction, 3, 'restoration uses the current direction');
  assert.equal(input.movement.motion, 0, 'restored jump is ended, not replayed');
  assert.equal(input.movement.frame, 0);
  // Ordinary motion-0 paint, not the motion-3 jump sequence
  const plan = describeCursor(session.snapshot(), { spriteDefs: c.sprites });
  assert.notDeepEqual(plan.parts?.map(p => [p.image, p.x, p.y]), [[3, -4, -4]]);
  assert.equal(input.movementPainted({ ...input.movement }), true);
  // Approved ROP1-B71 (S18-10): the APK sampled the clock twice, so a second
  // read past 500 ms could skip both moves; the port samples once and selects
  // step 6 at the boundary. Cursor_MoveAndCheck still records the direction.
  input.releaseKey(); samples = [2500, 2501];
  input.queueKey({ kind: 'direction', dx: 0, dy: -1, startedAt: 2000 });
  const before = { ...session.game.cursor };
  c.processNativeCursorInput();
  assert.deepEqual(session.game.cursor, { x: before.x, y: before.y - 6 });
  assert.equal(input.lastDirection, 1, 'boundary frame still records the new direction');
});
