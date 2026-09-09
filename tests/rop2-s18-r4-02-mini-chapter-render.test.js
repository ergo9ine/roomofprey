import test from 'node:test';
import assert from 'node:assert/strict';
import { timedHost } from './helpers/rop2-s13-r4-host.js';

// MiniGame_Render 0x687c0 calls Balance before the popup gate 0x6877c.
// GameFrame_drawTimer 0x687a8 is reached only if that renderer leaves PLAY.
test('S18-R4-02: chapter expiry waits for the real family Render popup gate', () => {
  const e = timedHost({ head: 9990, bank: 599960, backgroundMs: 20 });
  e.frame();
  assert.equal(e.state.popup, 'success', 'background work reaches the Balance verdict first');
  assert.equal(e.session.game.timer2.loaded, true, 'the result suppresses this frame\'s chapter poll');
  assert.equal(e.session.game.timer2.paused, true);
  assert.equal(e.session.game.timer2.elapsedMs, 600030);
});

test('S18-R4-02: PLAY chapter read includes the whole twenty-ms background span', () => {
  const e = timedHost({ start: 10000, head: 10000, bank: 599930, backgroundMs: 20 });
  e.frame();
  assert.equal(e.session.game.timer2.loaded, false);
  assert.equal(e.trace.filter(d => d.record === 'i/IMG_TIMER').length, 8);
});
