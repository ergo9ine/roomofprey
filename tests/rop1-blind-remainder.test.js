import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { Renderer } from '../src/render/renderer.js';

// drawMap 0x4fd40..0x4fdd0: trunc(showH / 20) & 255 rectangles,
// pitch 20, with no partial stripe for the remaining bottom rows.
// Under Approved ROP1-B13 (S04-02), stripes are rounded up so the entire height is covered.
test('Approved ROP1-B13 (S04-02): the improved blind covers the bottom height remainder', () => {
  for (const showH of [206, 212, 200]) {
    const fills = [];
    const renderer = Object.create(Renderer.prototype);
    renderer.ctx = { fillRect: (...rect) => fills.push(rect) };
    renderer.paintMapEffect({ kind: 'blind', mode: 1, type: 5, total: 5, counter: 0,
      showX: 17, showY: 97, showW: 206, showH });
    const expectedStripes = Math.ceil(showH / 20);
    assert.deepEqual(fills, Array.from({ length: expectedStripes }, (_, i) =>
      [17, 97 + i * 20, 206, Math.min(20, showH - i * 20)]));
    const bottom = fills.at(-1)[1] + fills.at(-1)[3];
    assert.equal(97 + showH - bottom, 0);
  }
});

// procCamera 0x51060..0x51074 decrements through zero; the following
// call reaches 0x50ebc..0x50edc and sets camera+0x4c for blind-out (state 7).
test('S04-02: the zero-counter stripe frame precedes the persistent cover', () => {
  const session = new GameSession({
    mapsJson: { maps: [{ id: 900, imageId: 0, doors: [], sprites: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '2969' }] },
      strings: { entries: [] } }] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 206, h: 206 } },
  });
  session.enterMap(900);
  for (let i = 0; i < 5; i += 1) session.tick();
  assert.equal(session.snapshot().mapEffect.counter, 0);
  assert.equal(session.snapshot().covered, false);
  session.tick();
  assert.equal(session.snapshot().mapEffect, null);
  assert.equal(session.snapshot().covered, true);
});
