import test from 'node:test';
import assert from 'node:assert/strict';
import { timedHost } from './helpers/rop2-s13-r4-host.js';

// Balance_drawTimer 0x66f20 -> SetPop 0x65bf8 -> chapter pause 0x43104:
// include this frame's prefix, then exclude button blits 0x674dc/0x6755c.
test('S14-R4-01: result banks the five-ms Render prefix at the chapter pause', () => {
  const e = timedHost({ bank: 9000, backgroundMs: 5, buttonMs: 2 });
  e.frame();
  assert.equal(e.state.popup, 'success');
  assert.equal(e.session.game.timer2.elapsedMs, 9055);
  assert.equal(e.state.timer.accumMs, 9055);
  assert.equal(e.now, 10057);
});
