/**
 * Approved ROP1-B359 (S04-V01): opcode 44 direction-0 with transparent
 * target 255 keeps _screenAlpha at 255 (no fill) instead of nudging it to
 * 254 for one frame.
 *
 * Native (original bug): EventMgr_setScreenEffect 0x38460..0x3846c rewrites
 * _screenAlpha == 255 to 254 without checking the floor (operand 4 stored
 * at 0x38480..0x38488), so 44(0,r,g,b,255) from 255 paints a one-frame
 * 1/255 tint (fill alpha 1) on the opcode frame, snaps back to 255 via
 * EventMgr_tickAlpha 0x352dc (0x3532c clamp), then the next rung
 * 44(0,r,g,b,225) starts at 254 again: a dark-bright-dark blip.
 * The port keeps 255 at floor 255 and finishes in the same 2 ticks; the
 * 255 -> 254 nudge still applies when floor < 255. Pack 1 only; packs 2-6
 * keep the native nudge.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { overlayForSnapshot } from '../src/render/scene.js';

function synthSession(funcs, pack = 1) {
  const map = {
    id: 900, imageId: 0, doors: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: funcs.map((hex, i) => ({ id: i, hex })) },
    strings: { entries: [] },
  };
  const s = new GameSession({
    mapsJson: { maps: [map] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  s.gamePack = { ...s.gamePack, id: pack };
  s.loadMap(900);
  return s;
}

function driveToFade44(session, limit = 40) {
  let n = 0;
  while (session.snapshot().wait !== 'fade44') {
    if (n++ > limit) throw new Error(`fade44 stall wait=${session.snapshot().wait}`);
    session.tick();
  }
  return session;
}

test('Approved ROP1-B359 (S04-V01): 44(0,134,86,57,255) from 255 paints no fill', () => {
  // 46(1) 47(0,5) drives the shared slot to 255, then 44 floor 255.
  const s = driveToFade44(synthSession(['', '2e012f00052c00865639ff']));
  assert.equal(s.snapshot().alpha, 255, 'opcode frame keeps 255 (no blip)');
  assert.equal(overlayForSnapshot(s.snapshot(), { nativeRgb565: true }), null, 'no overlay fill on the opcode frame');
  assert.equal(s.game.screenAlpha.dx, -5);
  assert.equal(s.game.screenAlpha.floor, 255);
  s.tick();
  assert.equal(s.snapshot().alpha, 255, 'settle tick stays at 255');
  assert.equal(s.game.screenAlpha.dx, 0);
  s.tick();
  assert.equal(s.snapshot().wait, null, 'same 2-tick duration as the native blip');
  assert.equal(s.snapshot().alpha, 255);
});

test('Approved ROP1-B359 (S04-V01): the next rung 44(0,134,86,57,225) starts at 254 as before', () => {
  const s = driveToFade44(synthSession(['', '2e012f00052c00865639ff2c00865639e1']));
  assert.equal(s.snapshot().alpha, 255);
  s.tick();
  assert.equal(s.snapshot().alpha, 255);
  s.tick();
  assert.equal(s.snapshot().wait, 'fade44', 'second rung starts after the first settles');
  assert.equal(s.snapshot().alpha, 254, 'second rung starts at 254 (fill alpha 1)');
  assert.equal(s.game.screenAlpha.floor, 225);
  s.tick();
  assert.equal(s.snapshot().alpha, 249);
});

test('Approved ROP1-B359 (S04-V01): floor < 255 still nudges 255 to 254; pack 2 keeps the native blip', () => {
  const s = driveToFade44(synthSession(['', '2e012f00052c00865639e1']));
  assert.equal(s.snapshot().alpha, 254, 'floor 225 still nudges 255 -> 254');
  const g = driveToFade44(synthSession(['', '2e012f00052c00865639ff'], 2));
  assert.equal(g.snapshot().alpha, 254, 'pack 2 keeps the native 255 -> 254 blip at floor 255');
});
