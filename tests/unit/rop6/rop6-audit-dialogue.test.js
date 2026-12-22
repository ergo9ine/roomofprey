import assert from 'node:assert/strict';
import test from 'node:test';

import { createRoP6TypingFont, roP6KeyProcPrint } from '../../../src/packs/rop6/core/text-print.js';
import { rop6TapAdvanceText, sliceRop6TypingPlan } from '../../../src/packs/rop6/render/play-overlay.js';

function dialogue(widths) {
  const font = createRoP6TypingFont();
  font.setTyping({ widths, linesPerPage: 2, pixel: 10, width: 400 });
  let advances = 0;
  const play = {
    typingState: () => ({ typing: true, font: font.snapshot() }),
    keyProcPrint: () => roP6KeyProcPrint({ active: true, inputType: 1 }, font),
    stepTypingFrame: (opts) => font.draw(opts),
    advanceText: () => { advances += 1; },
  };
  const lines = widths.map((w, i) => ({ w, row: i, id: i, glyphs: [{ x: 0, w: 4 }] }));
  function visible() {
    const slice = sliceRop6TypingPlan({ lines }, play.typingState());
    return slice.lines.map((l) => [l.id, l.row]);
  }
  return { play, font, visible, get advances() { return advances; } };
}

test('a fully typed page still needs a release to show its next page before VM advance', () => {
  const d = dialogue([20, 20, 20]);
  // Tap on the exact draw completing the last visible line.
  for (let i = 0; i < 3; i += 1) d.font.draw();
  assert.equal(d.font.isTypingEnd(), true);
  assert.equal(d.font.isNextPageExist(), 1);
  assert.deepEqual(d.visible(), [[0, 0], [1, 1]]);
  rop6TapAdvanceText(d.play);
  assert.equal(d.advances, 0);
  assert.equal(d.font.snapshot().pageBase, 2);
  assert.deepEqual(d.visible(), [[2, 0]]);
  for (let i = 0; i < 4; i += 1) d.font.draw();
  assert.equal(rop6TapAdvanceText(d.play), 'advance');
  assert.equal(d.advances, 1);
});

test('a reveal tap does not release the pending text wait', () => {
  const d = dialogue([100]);
  d.font.draw();
  assert.equal(rop6TapAdvanceText(d.play), 'reveal');
  assert.equal(d.advances, 0);
  assert.equal(d.font.isTypingEnd(), true);
  assert.equal(rop6TapAdvanceText(d.play), 'advance');
  assert.equal(d.advances, 1);
});
