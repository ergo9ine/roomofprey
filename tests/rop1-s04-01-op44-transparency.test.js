/**
 * S04-01: opcode 44 direction-0 with transparent target 255 keeps the
 * disabled -1 sentinel (no fill) instead of starting at 254.
 *
 * Native: EventMgr_setScreenEffect 0x38460..0x3846c normalises only
 * _screenAlpha == 255 to 254 (0x38464 cmp #0xff, 0x38468 moveq #0xfe,
 * 0x3846c streq), leaving -1 untouched; EventMgr_drawAlpha 0x35860..0x35864
 * (cmp #0xff, bhi) skips DM_FillRectAlphaRGB while _screenAlpha is -1, and
 * EventMgr_tickAlpha 0x352dc clamps -1 + (-5) = -6 up to floor 255 in one
 * tick. The next rung 44(...,225) starts at 254 (fill alpha 1).
 * Pack 1 only; packs 2-6 keep the previous -1 -> 254 start.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { overlayForSnapshot } from '../src/render/scene.js';

function synthSession(funcs) {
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
  s.loadMap(900);
  return s;
}

/** Tick until the wait leaves fade44; return the alphas seen after each tick. */
function runFade44(session, limit = 40) {
  const alphas = [];
  let n = 0;
  while (session.snapshot().wait === 'fade44') {
    if (n++ > limit) throw new Error('fade44 stall');
    session.tick();
    alphas.push(session.snapshot().alpha);
  }
  return alphas;
}

test('S04-01: 44(0,134,86,57,255) from -1 draws no fill on the opcode frame, then 255', () => {
  // 2c 00 86 56 39 ff = opcode 44, direction 0, r=134, g=86, b=57, tail=255.
  const s = synthSession(['', '2c00865639ff']);
  assert.equal(s.snapshot().wait, 'fade44');
  assert.equal(s.snapshot().alpha, -1, 'opcode frame keeps -1 (native setScreenEffect leaves it)');
  assert.equal(overlayForSnapshot(s.snapshot(), { nativeRgb565: true }), null, 'no overlay fill on the opcode frame');
  assert.equal(s.game.screenAlpha.dx, -5);
  assert.equal(s.game.screenAlpha.floor, 255);
  s.tick();
  assert.equal(s.snapshot().alpha, 255, 'first tick clamps -6 to floor 255');
  assert.equal(s.game.screenAlpha.dx, 0);
  // Settle tick finishes the wait in the same number of ticks as the old 254 start.
  s.tick();
  assert.equal(s.snapshot().wait, null);
  assert.equal(s.snapshot().alpha, 255);
});

test('S04-01: the next rung 44(0,134,86,57,225) starts at 254 as before', () => {
  const s = synthSession(['', '2c00865639ff2c00865639e1']);
  // First rung (floor 255) from -1: opcode -1, tick 255, settle done.
  assert.equal(s.snapshot().alpha, -1);
  s.tick();
  assert.equal(s.snapshot().alpha, 255);
  s.tick();
  assert.equal(s.snapshot().wait, 'fade44', 'second rung starts immediately after the first settles');
  assert.equal(s.snapshot().alpha, 254, 'second rung starts at 254 (fill alpha 1)');
  assert.equal(s.game.screenAlpha.floor, 225);
  assert.deepEqual(runFade44(s).slice(0, 3), [249, 241, 229]);
});

test('S04-01: B251 start still applies when floor < 255; packs 2-6 keep 254 at floor 255', () => {
  const s = synthSession(['', '2c00865639e1']);
  assert.equal(s.snapshot().alpha, 254, 'floor 225 still starts at 254 (Approved ROP1-B251)');
  s.tick();
  assert.equal(s.snapshot().alpha, 249);
  // Fresh load with pack override before the opcode runs.
  const map = {
    id: 900, imageId: 0, doors: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '2c00865639ff' }] },
    strings: { entries: [] },
  };
  const g = new GameSession({
    mapsJson: { maps: [map] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  g.gamePack = { ...g.gamePack, id: 2 };
  g.loadMap(900);
  assert.equal(g.snapshot().alpha, 254, 'pack 2 keeps the previous -1 -> 254 start at floor 255');
});
