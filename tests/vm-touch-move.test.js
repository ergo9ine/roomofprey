/** Touch camera scroll (R01) and cursor clamping / on-map predicate (R13). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession, isWorldPointInDisplayedMap, isWorldPointOnMap } from '../src/game/vm.js';

const WIDE = { 0: { w: 350, h: 206 } }; // map-7 geometry
const SMALL = { 0: { w: 275, h: 206 } };

function synthMap({ id = 900, conds = [''], funcs = [''], imageId = 0 } = {}) {
  return {
    id, imageId, doors: [],
    conditions: { chunks: conds.map((h, i) => ({ id: i, hex: h })) },
    functions: { chunks: funcs.map((h, i) => ({ id: i, hex: h })) },
    strings: { entries: [] },
  };
}
const synthSession = (map, imageDimensions) => new GameSession({
  mapsJson: { maps: [map] },
  spritesJson: { sprites: [] },
  imageDimensions,
});

test('Pack1 touchMoveTo reserves scrolling; later Process ticks bring map-7 x=323 into view', () => {
  const s = synthSession(synthMap({ funcs: [''] }), WIDE);
  s.loadMap(900);
  // Default camera centers the 350px map: (55, 0).
  assert.deepEqual([s.snapshot().camera.x, s.snapshot().camera.y], [55, 0]);
  s.setCursorPos(100, 100);
  const out = s.touchMoveTo(323, 100);
  assert.equal(out.moved, true);
  const v = s.snapshot();
  assert.deepEqual([v.cursor.x, v.cursor.y], [323, 100]);
  assert.equal(v.camera.x, 55, 'the touch Render retains its current camera');
  assert.deepEqual(v.cursorCameraTarget, { x: 110, y: 0 });
  for (let i = 0; i < 11; i++) s.tick();
  assert.equal(s.camera.x, 110);
  assert.ok(323 - s.camera.x <= 240, 'x=323 enters the 240px view after Process scrolling');
});

test('touchMoveTo reports no movement for the current point', () => {
  const s = synthSession(synthMap({ funcs: [''] }), WIDE);
  s.loadMap(900);
  s.setCursorPos(100, 100);
  const before = s.snapshot().camera.x;
  assert.deepEqual(s.touchMoveTo(100, 100), { moved: false });
  assert.equal(s.snapshot().camera.x, before);
});

test('touchMoveTo clamps to 4..size-10 and refuses while busy', () => {
  const s = synthSession(synthMap({ funcs: [''] }), SMALL);
  s.loadMap(900);
  // Approved ROP1-B160 (S05-01): Cursor_moveX 0x3131c left the raw sum
  // when camX != 0 (this 275px map starts at x=17). The port now clamps
  // that X arm to 4. High Y still clamps to size-10 because camera Y is 0.
  s.touchMoveTo(-500, 9999);
  assert.deepEqual([s.snapshot().cursor.x, s.snapshot().cursor.y], [4, 196]);
  s.touchMoveTo(100.6, 100.4); // fractional taps round to integers
  assert.deepEqual([s.snapshot().cursor.x, s.snapshot().cursor.y], [101, 100]);
  // The same tap at camera 0 still takes the native 4..size-10 low clamp.
  const centered = synthSession(synthMap({ funcs: [''] }), SMALL);
  centered.loadMap(900);
  centered.camera = { x: 0, y: 0 };
  centered.touchMoveTo(-500, 9999);
  assert.deepEqual([centered.snapshot().cursor.x, centered.snapshot().cursor.y], [4, 196]);
  assert.throws(() => s.touchMoveTo(NaN, 2), TypeError);
  assert.throws(() => s.touchMoveTo('x', 2), TypeError);
});

test('setCursorPos clamps into the native window and never leaves the map', () => {
  const s = synthSession(synthMap({ funcs: [''] }), SMALL);
  s.loadMap(900);
  s.setCursorPos(-50, 9999);
  assert.deepEqual([s.snapshot().cursor.x, s.snapshot().cursor.y], [4, 196]);
  s.setCursorPos(500, 500);
  assert.deepEqual([s.snapshot().cursor.x, s.snapshot().cursor.y], [265, 196]);
  assert.throws(() => s.setCursorPos(1.5, 2), TypeError);
});

test('isWorldPointOnMap gates taps to the native clamp window', () => {
  const s = synthSession(synthMap({ funcs: [''] }), SMALL);
  s.loadMap(900);
  const snap = s.snapshot();
  assert.equal(isWorldPointOnMap(snap, 100, 100), true);
  assert.equal(isWorldPointOnMap(snap, 4, 4), true);
  assert.equal(isWorldPointOnMap(snap, 265, 196), true);
  assert.equal(isWorldPointOnMap(snap, 0, 0), false);
  assert.equal(isWorldPointOnMap(snap, 266, 196), false);
  assert.equal(isWorldPointOnMap(snap, 100, 197), false);
  assert.equal(isWorldPointOnMap(null, 100, 100), false);
});

test('isWorldPointInDisplayedMap accepts the full tap strip incl. scroll corridor', () => {
  const s = synthSession(synthMap({ funcs: [''] }), WIDE);
  s.loadMap(900);
  const snap = s.snapshot();
  assert.deepEqual([snap.camera.x, snap.camera.y], [55, 0]);
  // fc-49 tap (map 7, world 262.5,152.6): inside world strip 55..295,
  // although past screen originX+displayedW = -55+240 = 185.
  assert.equal(isWorldPointInDisplayedMap(snap, 262.5, 152.6), true);
  assert.equal(isWorldPointInDisplayedMap(snap, 55, 0), true);
  assert.equal(isWorldPointInDisplayedMap(snap, 295, 206), true);
  assert.equal(isWorldPointInDisplayedMap(snap, 54.9, 100), false);
  assert.equal(isWorldPointInDisplayedMap(snap, 295.1, 100), false);
  assert.equal(isWorldPointInDisplayedMap(snap, 100, 206.1), false);
  assert.equal(isWorldPointInDisplayedMap(null, 100, 100), false);
});
