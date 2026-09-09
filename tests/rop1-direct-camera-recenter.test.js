import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK } from '../src/game/registry.js';

function make(tail = '1c') {
  const session = new GameSession({
    mapsJson: { maps: [{ id: 900, imageId: 0, doors: [], sprites: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: `0113016400${tail}` }] },
      strings: { entries: [] } }] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } },
  });
  session.enterMap(900);
  session.camera = { x: 0, y: 0 };
  session.game.cursor = { x: 10, y: 100 };
  session.drainEffects();
  return session;
}

// procCamera state 2: 0x50e78..0x50e90 applies both camera deltas and
// branches directly to 0x50e44..0x50e5c, clearing effOn before calling
// Cursor_moveCenter(1) in that same invocation. Cursor_moveCenter
// 0x30d28..0x30d68 stores camera + DPX/DPY + showW/H / 2.
// Approved ROP1-B15 (S05-02): pack 1 omits DPY, so y is showH/2 (103), not 155.
test('S04-04: direct camera applies scroll and recenters in the same frame', () => {
  const s = make();
  assert.deepEqual(s.snapshot().cameraTarget, { x: 35, y: 0 });
  s.tick();
  const snap = s.snapshot();
  assert.deepEqual(snap.camera, { x: 35, y: 0 });
  assert.deepEqual([snap.cursor.x, snap.cursor.y], [155, 103]);
  assert.equal(snap.cameraEffOn, false);
  assert.equal(snap.wait, 'camera', 'the next script opcode still waits for the following tick');
  assert.equal(snap.titleCounter, null);
  s.tick();
  assert.equal(s.snapshot().wait, 'title');
  assert.equal(s.snapshot().titleCounter, 23);
});

test('S04-04: script resume does not recenter a second time', () => {
  const s = make();
  s.tick();
  s.game.cursor = { x: 10, y: 100 };
  s.tick();
  assert.deepEqual(s.game.cursor, { x: 10, y: 100 });
  assert.equal(s.snapshot().wait, 'title');
});

// Cursor_moveCenter(1) 0x30d10..0x30d18 returns when
// checkCursorInsideMap 0x30418 accepts the existing cursor.
test('S04-04: an already valid cursor is retained on the application frame', () => {
  const s = make();
  s.game.cursor = { x: 100, y: 100 };
  s.tick();
  assert.deepEqual(s.game.cursor, { x: 100, y: 100 });
});

test('S04-04: the native effOn guard skips recenter when the flag is already clear', () => {
  const s = make();
  s.cameraEffOn = false;
  s.tick(); s.tick();
  assert.deepEqual(s.game.cursor, { x: 10, y: 100 });
});

test('S04-04: other packs retain their existing direct-camera resume timing', () => {
  for (const pack of [ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK]) {
    const s = make('');
    s.gamePack = pack;
    s.tick();
    assert.deepEqual(s.game.cursor, { x: 10, y: 100 }, `pack ${pack.id} application`);
    s.tick();
    assert.deepEqual(s.game.cursor, { x: 155, y: 155 }, `pack ${pack.id} resume`);
  }
});
