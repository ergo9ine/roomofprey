import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { NativeCursorInput, pickUseSlot, resetUseActor, movePlayerCursor } from '../src/game/player-actions.js';
import { describeCursor } from '../src/render/native-cursor.js';
import { hitTestHudBottom } from '../src/render/native-hud.js';
import { viewportGeometry } from '../src/render/viewport.js';
import { makeS05Host } from './helpers/s05-input-host.js';
import { loadFunctions } from './helpers/host-input-source.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const probe = spawnSync(process.execPath, ['tools/rop-audit/run-native-elf.mjs', '--probe'], {
  cwd: root, encoding: 'utf8', windowsHide: true,
  env: { ...process.env, PYTHONPATH: resolve(root, '.analysis/native-audit/deps') },
});
const python = probe.status === 0 ? JSON.parse(probe.stdout).python : null;

// Cursor_changeCursor 0x2fdd0..0x2fe08 -> setGCurMotion 0x2fcc4..0x2fcd8;
// GameFrame_KeyReleased 0x3cff0 resets only motion2, retaining motion3.
test('S05-01 APK key1 resets selected cursor motion/direction/frame and preserves last direction', {
  skip: python ? false : 'requires Python with Capstone/pyelftools/Unicorn',
}, () => {
  const result = spawnSync(python, ['-I', '-B', 'tests/helpers/s05-return-native.py', 'reset'], {
    cwd: root, encoding: 'utf8', windowsHide: true, timeout: 30000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), [
    { selected: 13, startType: 1, releasedMotion: 3, type: 0, motion: 0, direction: 1, lastDirection: 4, frame: 0 },
    { selected: 13, startType: 0, releasedMotion: 3, type: 1, motion: 0, direction: 1, lastDirection: 4, frame: 0 },
    { selected: -1, startType: 0, releasedMotion: 3, type: 0, motion: 3, direction: 4, lastDirection: 4, frame: 2 },
  ]);
});

function fixture(selected = true, pack = 1) {
  const h = makeS05Host({ w: 230, pack });
  const { c, session } = h;
  session.game.itemSlots = [13];
  if (selected) pickUseSlot(session, 0);
  const input = session.nativeCursorInput = new NativeCursorInput(session.nativeDirectionKeys);
  input.syncMovementMode(selected ? 'item' : 'examine');
  input.setMovement(3, 4, selected ? 'item' : 'examine');
  input.movement.frame = 2;
  input.lastDirection = 4;
  input.releaseKey();
  Object.assign(c, { catalogs: {}, resetUseActor, useCursorArmed: selected,
    runAction: (_name, action) => action(), inspectItem: () => ({ name: 'item' }) });
  loadFunctions(c, ['resetActorAction']);
  return { ...h, input };
}

test('S05-01 actual key1 Process returns item dash to examine hover, then resets the item bank on re-arm', () => {
  const { c, session, input } = fixture();
  for (const type of [0, 1]) {
    c.resetActorAction(true);
    const movement = session.snapshot().nativeCursorInput.movement;
    assert.equal(session.game.cursorType, type);
    assert.deepEqual({ mode: movement.mode, motion: movement.motion, direction: movement.direction, frame: movement.frame },
      { mode: type ? 'item' : 'examine', motion: 0, direction: 1, frame: 0 });
    assert.equal(input.lastDirection, 4);
    assert.deepEqual(session.game.useData.slice(0, 2), [13, 0]);
    if (type === 0) {
      const plan = describeCursor(session.snapshot(), { spriteDefs: c.sprites });
      assert.equal(plan.parts[0].image, 0, 'ordinary examine hover instead of the dash image');
    }
  }
});

test('S05-01 no selected item retains the existing movement; packs2-6 retain their behavior', () => {
  for (const pack of [1, 2, 3, 4, 5, 6]) {
    const { c, input } = fixture(false, pack);
    const before = { ...input.movement };
    c.resetActorAction(true);
    assert.deepEqual(input.movement, before, `pack${pack} without a selected item`);
  }
});

test('Approved ROP1-B18 (S05-R4-05): key1 clears the in-flight OK confirmation latch', () => {
  const { c, input } = fixture();
  input.pressOk('item', 1);
  c.resetActorAction(true);
  assert.equal(input.confirmation, null);
  assert.equal(input.movement.motion, 0);
});

// Approved ROP1-B18 (S05-R4-05): Cursor_changeCursor 0x2fdf8..0x2fe08 resets motion/frame to 0
// but retains cursor+0x4d in APK. The port clears confirmation so room taps are unlocked immediately.
test('Approved ROP1-B18 (S05-R4-05): key1 cancels OK motion and clears latch, unlocking room taps immediately', () => {
  const h = makeS05Host({ w: 230, pack: 1 });
  const { c, session } = h;
  session.game.itemSlots = [13];
  pickUseSlot(session, 0);
  const input = c.currentNativeCursorOwner(true).input;
  input.syncMovementMode('item');
  input.setMovement(3, 4, 'item');
  input.movement.frame = 2;
  input.lastDirection = 4;
  input.releaseKey();
  Object.assign(c, { catalogs: {}, resetUseActor, useCursorArmed: true, hitTestHudBottom, viewportGeometry, movePlayerCursor,
    runAction: (_name, action) => action(), inspectItem: () => ({ name: 'item' }) });
  loadFunctions(c, ['resetActorAction', 'consumeNativeWorldPoint', 'processNativeCursorInput',
    'nativeCursorPaintReceipt', 'syncNativeCursorMovementMode']);
  input.pressOk('item', 1);
  c.resetActorAction(true);
  assert.equal(input.confirmation, null);

  // Subsequent paints retire without pending confirmation
  const receipt = c.nativeCursorPaintReceipt({ map: { cursor: true, covered: false } }, true);
  assert.equal(receipt?.motion, undefined);

  // Room tap is accepted immediately and moves cursor (unlocked by cleared latch)
  input.queuePoint({ x: 100, y: 100 });
  const beforeX = session.snapshot().cursor.x;
  c.consumeNativeWorldPoint();
  assert.equal(session.snapshot().cursor.x, 95, 'room tap moves cursor X');
  assert.equal(input.key?.kind, 'ok', 'room tap queues ok key for the tapped location');

  // Process accepts the queued ok key and starts examine interaction
  c.processNativeCursorInput();
  assert.equal(input.confirmation?.mode, 'examine', 'tapped target starts examine confirmation');
});

