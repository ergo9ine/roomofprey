/** Approved ROP1-B229 (S17-V01): the pack-1 happy-ending credits roll must
 * run until its last 15px row has left the 400px viewport.
 *
 * Native rule re-derived from the binary:
 * - GameOver_StepLoad 0x3e238..0x3e24c computes the phase-0 threshold as
 *   floor((400 + 11*N)/3): mov r2,#0xb @0x3e238, mla r0,r2,r0,r3 (r3=lcdH)
 *   @0x3e240, __divsi3 by [obj+4]=3 @0x3e244, strh @0x3e24c.
 * - HF_DrawTextAnchorH2 advances the row top by 15, not 11: add r0,r0,#0xf
 *   @0x4874c, 0x4899c, 0x489dc, 0x48a8c, 0x48d6c.
 * - GameOver_StepDraw subtracts step from y BEFORE the draw (rsb r6,r2,r6
 *   @0x3dfb8, drawn @0x3e054) and switches phase 0 -> 1 after that draw
 *   when counter >= threshold (ldrsh counter/threshold + cmp + bge
 *   @0x3e0f4..0x3e100; non-strict).
 * For the 55 real rows the APK cuts the roll at 335 ticks with the last row
 * top at 205. The approved correction keeps the ROP1-B07 55-line count and
 * exits only when y + (N-1)*15 + 11 <= 0: ceil((400+15*(N-1)+11)/3) = 407.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadLinkedText } from '../src/resources/linked-text.js';
import { createBitmapFont } from '../src/render/font.js';
import {
  NORMAL_STEP,
  PHASE0_Y0,
  PHASE1_THRESHOLD,
  createNativeCredits,
  creditsLastLineY,
  creditsRollEndYForLineCount,
  isCreditsRollCleared,
} from '../src/ui/native-credits.js';
import { creditsPlan, paintCreditsPlan } from '../src/render/native-credits.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const linked = loadLinkedText(JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'linked-text.json'), 'utf8')));
const font = createBitmapFont(JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'font.json'), 'utf8')));

const LINES = 55;
const CLEAR_TICK = 407;

test('ROP1-B229: the real controller keeps rolling at tick 335 and exits at 407', () => {
  const c = createNativeCredits({ linked });
  assert.equal(c.state.lineCount, LINES);
  assert.equal(c.state.threshold, CLEAR_TICK);
  assert.equal(creditsRollEndYForLineCount(LINES), -821);

  for (let i = 0; i < 335; i += 1) c.step();
  // At the APK's own threshold the roll must still be on screen: nine
  // non-empty staff rows were visible here before the approved correction.
  assert.equal(c.state.phase, 0, 'tick 335 is still phase 0');
  assert.equal(c.state.counter, 335);
  assert.equal(c.state.y, PHASE0_Y0 - 335 * NORMAL_STEP);
  assert.equal(isCreditsRollCleared(c.state.y, LINES), false);

  let last = null;
  let switchedAt = null;
  for (let i = 336; c.state.phase === 0 && i <= 1000; i += 1) {
    const r = c.step();
    last = r.next;
    if (c.state.phase !== 0) switchedAt = i;
  }
  assert.equal(switchedAt, CLEAR_TICK);
  assert.equal(last.counter, CLEAR_TICK);
  assert.equal(last.y, PHASE0_Y0 - CLEAR_TICK * NORMAL_STEP);
  assert.equal(creditsLastLineY(last.y, LINES), -11);
  assert.equal(isCreditsRollCleared(last.y, LINES), true);
  assert.equal(c.state.phase, 1);
  assert.equal(c.state.y, PHASE0_Y0);
});

test('ROP1-B229: THE END never replaces a roll frame that still has rows on screen', () => {
  const c = createNativeCredits({ linked });
  let previousRollY = c.state.y;
  let firstEnd = null;
  for (let i = 0; i < 2000 && !firstEnd; i += 1) {
    const r = c.step();
    if (r.next.phase === 0) {
      previousRollY = r.next.y;
      continue;
    }
    firstEnd = r;
  }
  assert.ok(firstEnd, 'the controller reaches THE END');
  assert.equal(isCreditsRollCleared(previousRollY, LINES), true,
    'the last drawn roll frame has no row inside the viewport');
  assert.equal(firstEnd.next.y, 397);
  // Paint that last roll frame through the real painter: no glyph may land
  // inside the 400px viewport (paint y is the row top; glyph rows are 11px).
  const paintedYs = [];
  const renderer = {
    ctx: { globalAlpha: 1, fillStyle: '', fillRect() {} },
    font: {
      advanceForChar: (ch) => font.advanceForChar(ch),
      extentForChar: (ch) => font.extentForChar(ch),
      drawGlyph: (ctx, ch, x, y, color) => { paintedYs.push(y); font.drawGlyph(ctx, ch, x, y, color); },
    },
  };
  const plan = creditsPlan(
    { ...firstEnd.next, owner: firstEnd.next.owner, phase: 0, y: previousRollY, counter: CLEAR_TICK },
    { roll: c.rollText, end: c.endText },
  );
  assert.equal(plan.ops[1].textId, 'credits:roll');
  assert.equal(paintCreditsPlan(renderer, {}, plan), 'painted');
  assert.ok(paintedYs.length > 0, 'the roll frame still has text to paint');
  const visible = paintedYs.filter((y) => y + 11 > 0 && y <= 399);
  assert.deepEqual(visible, [], 'no roll glyph row is inside the screen at the switch');
});

test('ROP1-B229: held keys never cut the roll short; the fast switch stays at the same roll position', () => {
  const c = createNativeCredits({ linked });
  let impulse = 0;
  let switchFrame = null;
  while (c.state.phase === 0 && impulse < 200) {
    c.pressKey();
    const r = c.step();
    impulse += 1;
    if (c.state.phase !== 0) switchFrame = r.next;
    assert.equal(c.state.phase === 0 || isCreditsRollCleared(r.next.y, LINES), true,
      `impulse ${impulse} must not switch while a row is on screen`);
    if (c.state.phase === 0) {
      assert.equal(r.next.y, PHASE0_Y0 - 3 * r.next.counter, 'y = 400 - 3*counter');
    }
  }
  assert.equal(impulse, 82, '82 five-count impulses are the first to reach 407');
  assert.equal(switchFrame.counter, 410, 'the fast step adds 5 per tick, so 410 is the first count >= 407');
  assert.equal(switchFrame.y, -830);
  assert.equal(isCreditsRollCleared(switchFrame.y, LINES), true);
  // One impulse earlier: counter 405, last row top -5 (still 6px inside).
  const before = createNativeCredits({ linked });
  for (let i = 0; i < 81; i += 1) {
    before.pressKey();
    before.step();
  }
  assert.equal(before.state.phase, 0);
  assert.equal(before.state.counter, 405);
  assert.equal(before.state.y, -815);
  assert.equal(isCreditsRollCleared(before.state.y, LINES), false);
});

test('ROP1-B229: the THE END phase keeps its native frames from its first frame on', () => {
  const c = createNativeCredits({ linked });
  while (c.state.phase === 0) c.step();
  const seen = [];
  for (let i = 0; i < 70; i += 1) {
    const r = c.step();
    assert.equal(r.drew, true);
    assert.equal(r.next.phase, 1);
    assert.equal(r.next.threshold, PHASE1_THRESHOLD);
    seen.push({ y: r.next.y, counter: r.next.counter });
    const plan = creditsPlan(r.next, { roll: c.rollText, end: c.endText });
    assert.equal(plan.ops[1].textId, 'credits:end');
    assert.equal(plan.ops[1].text, 'THE END');
  }
  assert.deepEqual(seen, Array.from({ length: 70 }, (_, i) => {
    const k = i + 1;
    return { y: Math.max(200, PHASE0_Y0 - k * NORMAL_STEP), counter: k };
  }));
});
