import test from 'node:test';
import assert from 'node:assert/strict';
import { valueToKey } from '../src/game/rop2/minigames/timing.js';
import { timedHost } from './helpers/rop2-s13-r4-host.js';

// Timing_Render 0x665a4/0x665d0 -> SetPop -> fresh ctx pause 0x64d18.
// Paused drawTimer 0x65db4..0x65dcc then overwrites success at 0x660a0.
test('S18-R4-10: real host retains both result cues when final settle work crosses a second', () => {
  const e = timedHost({ slot: 4, start: 1000, head: 1050 });
  // The shipped Timing4 launch is preceded by op28[0].
  e.session.execute({ id: 0, pc: 0 }, { opcode: 28, operands: [0] });
  const actualStep = e.h.sandbox.stepMiniGame;
  e.h.sandbox.stepMiniGame = (...args) => {
    if (args[1]?.type === 'tick' && e.now === 25000) e.now += 1;
    return actualStep(...args);
  };
  let cues = 0, keys = 0;
  e.h.sandbox.rop2Host.audio.handle = event => { if (event.phase === 'pop') cues += 1; };
  for (let now = 1050; now <= 25000; now += 50) {
    e.now = now;
    if (e.state.pos < e.state.seqLen && (keys < 14 || now === 24900)) {
      e.h.key(valueToKey(e.state.command[e.state.pos]));
      keys += 1;
    }
    e.frame();
  }
  assert.equal(keys, 15);
  assert.equal(e.state.timer.accumMs, 24001);
  assert.equal(e.state.frameOps.find(op => 'secs' in op).secs, 0);
  assert.equal(e.state.popup, 'failure');
  assert.equal(cues, 2);
});
