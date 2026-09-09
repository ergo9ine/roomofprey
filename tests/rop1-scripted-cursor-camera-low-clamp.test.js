import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';

const view = {
  dims: { w: 275, h: 275 },
  displayed: { w: 206, h: 206 },
  maxscroll: { x: 69, y: 69 },
};

function sessionAt(cursor, camera, packId = 1) {
  const session = Object.create(GameSession.prototype);
  session.gamePack = { id: packId };
  session.game = { cursor: { ...cursor } };
  session.camera = { ...camera };
  session.viewport = { dims: { ...view.dims } };
  session.cursorCameraTarget = null;
  session.refreshNativeCursorContact = () => {};
  return session;
}

test('Approved ROP1-B160 (S05-01): Pack 1 negative X movement clamps to 4 while the camera is scrolled', () => {
  // Cursor_moveX 0x312f8..0x3131c used to store the raw sum when camX != 0.
  const session = sessionAt({ x: 4, y: 4 }, { x: 2, y: 2 });
  const next = session.applyScriptedCursorDelta(view, -2, 0, ['x']);

  assert.equal(next.cursor.x, 4);
  assert.equal(session.cursorCameraTarget.x, 0);
});

test('Pack 1 negative Y movement keeps the raw coordinate while that camera is scrolled', () => {
  const session = sessionAt({ x: 4, y: 4 }, { x: 2, y: 2 });
  const next = session.applyScriptedCursorDelta(view, 0, -2, ['y']);

  assert.equal(next.cursor.y, 2);
  assert.equal(session.cursorCameraTarget.y, 0);
});

test('Pack 1 negative scripted movement still clamps to 4 when that axis camera is zero', () => {
  const session = sessionAt({ x: 4, y: 4 }, { x: 0, y: 0 });
  const next = session.applyScriptedCursorDelta(view, -2, -2, ['x', 'y']);

  assert.deepEqual(next.cursor, { x: 4, y: 4 });
});

test('Pack 1 scripted cursor movement retains the high-side clamp while camera is scrolled', () => {
  const session = sessionAt({ x: 270, y: 100 }, { x: 2, y: 0 });
  const next = session.applyScriptedCursorDelta(view, 100, 0, ['x']);

  assert.equal(next.cursor.x, session.clampCursorTarget(370, 100).tx);
});
