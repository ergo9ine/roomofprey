import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { viewportGeometry, worldToScreen } from '../src/render/viewport.js';

function room(w, h) {
  const session = new GameSession({
    mapsJson: { maps: [{ id: 900, imageId: 0, doors: [], sprites: [],
      conditions: { chunks: [{ id: 0, hex: '' }] }, functions: { chunks: [] },
      strings: { entries: [] } }] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w, h } },
  });
  session.enterMap(900);
  return session;
}

// Cursor_moveCenter 0x30cfc (stores 0x30d44/0x30d68), loadResource
// 0x507ac..0x507bc (DPY=52), Cursor_drawCursor 0x30b10..0x30b28.
// Approved ROP1-B15 (S05-02): the APK adds screen margin to world Y, double-adding showY on draw; the port centers within the camera viewport.
for (const [w, h, x, y] of [[240, 600, 120, 300], [240, 80, 120, 40],
  [400, 296, 200, 148], [100, 296, 50, 148], [275, 206, 137, 103]]) {
  test(`Approved ROP1-B15 (S05-02): room ${w}x${h} centers cursor within the visible area`, () => {
    const session = room(w, h);
    assert.deepEqual(session.game.cursor, { x, y });
    const geometry = viewportGeometry(w, h, session.camera.x, session.camera.y);
    assert.equal(worldToScreen(x, y, geometry).y, 200);
    session.game.cursor = { x: -100, y: -100 };
    assert.equal(session.moveCenter(), true);
    assert.deepEqual(session.game.cursor, { x, y });
    assert.ok(y <= h, 'cursor stays within map bounds');
  });
}
