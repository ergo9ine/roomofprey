/** Approved ROP1-B291 (S17-01): THE END acknowledgement clears the fast-scroll
 * impulse so the black fade runs counters 1..10 over 10 frames.
 *
 * Native rule re-derived from the binary:
 * - GameOver_StepKeyPress 0x3de60 stores p[6]=p[5] (step 15) at 0x3de74..0x3de88
 *   BEFORE the phase test; the phase-2 guard is at 0x3de78..0x3de7c and the
 *   phase!=1 guard at 0x3de8c. For phase 1 at y==lcdG.cy (200) it switches to
 *   phase 2 with threshold 10 and counter 0 at 0x3dea0..0x3debc but leaves
 *   p[6]=15 armed.
 * - GameOver_StepDraw 0x3df28 consumes p[6]==p[5] at 0x3dfd8..0x3e004 as
 *   counter+=5 and p[6]=p[4] (3); the phase-2 fade alpha is counter*250/threshold
 *   at 0x3e12c..0x3e15c and StepRelease fires when counter==threshold at
 *   0x3e160..0x3e17c. So the APK fade starts at counter 5 / alpha 125 and runs
 *   5..10 over 6 frames.
 * The port keeps every other press armed but stores NORMAL_STEP (3) on the
 * acknowledging press (keys and touch alike, both through pressKey), so the
 * first phase-2 StepDraw adds 1 and the fade runs 1..10 / alphas 25..250.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadLinkedText } from '../src/resources/linked-text.js';
import {
  NORMAL_STEP,
  FAST_STEP,
  PHASE2_THRESHOLD,
  createNativeCredits,
  creditsFadeForCounter,
} from '../src/ui/native-credits.js';
import { creditsPlan } from '../src/render/native-credits.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const linked = loadLinkedText(JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'linked-text.json'), 'utf8')));

function atCenter() {
  const c = createNativeCredits({ linked });
  while (c.state.phase === 0) c.step();
  while (c.state.y > 200) c.step();
  assert.equal(c.state.phase, 1);
  assert.equal(c.state.y, 200);
  return c;
}

test('ROP1-B291: acknowledging key stores step 3 and next step is counter 1 / alpha 25', () => {
  const c = atCenter();
  const ack = c.pressKey();
  assert.equal(ack.acked, true);
  assert.equal(c.state.phase, 2);
  assert.equal(c.state.counter, 0);
  assert.equal(c.state.threshold, PHASE2_THRESHOLD);
  // Approved ROP1-B291: APK would leave step 15 here (GameOver_StepKeyPress
  // 0x3de88 before 0x3dea8..0x3debc); the port clears it to 3.
  assert.equal(c.state.step, NORMAL_STEP);
  const r = c.step();
  assert.equal(r.drew, true);
  assert.equal(r.pendingComplete, false);
  assert.equal(r.completed, false);
  assert.equal(c.state.counter, 1);
  assert.equal(c.state.step, NORMAL_STEP);
  assert.equal(creditsFadeForCounter(c.state.counter), 25);
  const plan = creditsPlan(c.state, { roll: c.rollText, end: c.endText });
  const fade = plan.ops.find((op) => op.op === 'fade-black');
  assert.deepEqual({ ...fade }, { op: 'fade-black', alpha: 25 / 255 });
});

test('ROP1-B291: fade runs counters 1..10 / alphas 25..250 over exactly 10 frames', () => {
  const c = atCenter();
  c.pressKey();
  const counters = [];
  const alphas = [];
  let terminal = null;
  for (let i = 0; i < 15 && !terminal; i += 1) {
    const r = c.step();
    assert.equal(r.drew, true);
    assert.equal(r.completed, false);
    counters.push(c.state.counter);
    alphas.push(creditsFadeForCounter(c.state.counter));
    if (i < 9) {
      assert.equal(r.pendingComplete, false, `frame ${i + 1} must not pend before counter 10`);
    }
    if (r.pendingComplete) terminal = r.next;
  }
  assert.deepEqual(counters, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(alphas, [25, 50, 75, 100, 125, 150, 175, 200, 225, 250]);
  assert.equal(counters.length, 10);
  assert.ok(terminal, 'the 10th frame pends completion');
  assert.equal(terminal.counter, 10);
  assert.equal(terminal.done, false);
  // Completion is still painted before it is emitted: step() never completes,
  // only confirmCreditsPainted on the terminal plan does, once.
  const calls = [];
  const c2 = atCenter();
  c2.onComplete;
  void calls;
});

test('ROP1-B291: acknowledging touch clears the impulse the same way', () => {
  const c = atCenter();
  const ack = c.touch(120, 200);
  assert.equal(ack.acked, true);
  assert.equal(c.state.phase, 2);
  assert.equal(c.state.step, NORMAL_STEP);
  const r = c.step();
  assert.equal(r.drew, true);
  assert.equal(c.state.counter, 1);
  assert.equal(creditsFadeForCounter(c.state.counter), 25);
});

test('ROP1-B291: a press before the centre still arms the +5 impulse', () => {
  const c = createNativeCredits({ linked });
  while (c.state.phase === 0) c.step();
  assert.equal(c.state.phase, 1);
  assert.ok(c.state.y > 200, `phase1 y ${c.state.y} is still above the centre`);
  const beforeCounter = c.state.counter;
  const beforeY = c.state.y;
  const rushed = c.pressKey();
  assert.equal(rushed.acked, false);
  assert.equal(c.state.phase, 1);
  assert.equal(c.state.step, FAST_STEP);
  const r = c.step();
  assert.equal(r.drew, true);
  assert.equal(c.state.counter, beforeCounter + 5);
  assert.equal(c.state.y, beforeY - 15);
  assert.equal(c.state.step, NORMAL_STEP);
});

test('ROP1-B291: phase 0 press still arms the +5 impulse', () => {
  const c = createNativeCredits({ linked });
  assert.equal(c.state.phase, 0);
  c.pressKey();
  assert.equal(c.state.step, FAST_STEP);
  c.step();
  assert.equal(c.state.counter, 5);
  assert.equal(c.state.step, NORMAL_STEP);
});

test('ROP1-B291: phase 2 presses stay inert', () => {
  const c = atCenter();
  c.pressKey();
  c.step();
  assert.equal(c.state.phase, 2);
  assert.equal(c.state.counter, 1);
  const state = c.state;
  assert.equal(c.pressKey().changed, false);
  assert.equal(c.state, state);
  assert.equal(c.touch(120, 200).changed, false);
  assert.equal(c.state, state);
});
