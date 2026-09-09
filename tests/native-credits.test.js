import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadLinkedText } from '../src/resources/linked-text.js';
import { createBitmapFont } from '../src/render/font.js';
import {
  CREDITS_BGM_ID,
  CREDITS_GLYPH_CLEARANCE,
  CREDITS_ROW_STRIDE,
  NORMAL_STEP,
  FAST_STEP,
  PHASE0_Y0,
  PHASE1_THRESHOLD,
  PHASE2_THRESHOLD,
  createNativeCredits,
  creditsBgmIntent,
  creditsBandHeight,
  creditsFadeForCounter,
  creditsLineCount,
  creditsLastLineY,
  creditsRollEndYForLineCount,
  isCreditsRollCleared,
  phase0ClearThresholdForLineCount,
  phase0ThresholdForLineCount,
} from '../src/ui/native-credits.js';
import {
  CREDITS_BAND_BOTTOM_ALPHAS,
  CREDITS_BAND_BOTTOM_YS,
  CREDITS_BAND_TOP_ALPHAS,
  CREDITS_BAND_TOP_YS,
  CREDITS_GLYPH_HEIGHT,
  CREDITS_LINE_HEIGHT,
  CREDITS_TEXT_COLOR,
  CREDITS_TEXT_POS,
  creditsPlan,
  layoutCreditsPlainText,
  paintCreditsPlan,
  paintCreditsPlanGuarded,
  prepareAndPaintCredits,
} from '../src/render/native-credits.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const linkedJson = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'linked-text.json'), 'utf8'));
const linked = loadLinkedText(linkedJson);
const font = createBitmapFont(JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'font.json'), 'utf8')));

function controller(options = {}) {
  return createNativeCredits({ linked, ...options });
}

test('credits bank is exactly t/_T_S group6 with two entries', () => {
  assert.equal(linked.banks.credits.entries.length, 2);
  assert.equal(linked.banks.credits.entries[1].text, 'THE END');
  assert.deepEqual([linked.banks.credits.entries[0].byteOffset, linked.banks.credits.entries[1].byteOffset], [8, 345]);
  assert.ok(linked.banks.credits.entries[0].text.startsWith('Cast;'));
  assert.ok(linked.banks.credits.entries[0].text.endsWith('...and You'));
  assert.equal(linked.sources.credits.name, 't/_T_S');
  assert.equal(linked.sources.credits.recordIndex, 476);
  assert.throws(() => createNativeCredits({}), TypeError);
});

test('BGM7 is an explicit host intent, never owned playback', () => {
  assert.equal(CREDITS_BGM_ID, 7);
  assert.deepEqual({ ...creditsBgmIntent() }, { type: 'play-bgm', bgm: 7 });
  const intents = [];
  controller({ onBgmIntent: (intent) => intents.push(intent) });
  assert.deepEqual(intents.map((intent) => ({ ...intent })), [{ type: 'play-bgm', bgm: 7 }]);
});

test('line count uses the native printable extent rule', () => {
  assert.equal(creditsLineCount('a;b;c'), 3);
  assert.equal(creditsLineCount('a'), 1);
  assert.equal(phase0ThresholdForLineCount(3), Math.floor((400 + 33) / 3));
  assert.equal(phase0ThresholdForLineCount(3), 144);
  assert.equal(PHASE1_THRESHOLD, 136);
  assert.equal(PHASE1_THRESHOLD, Math.floor((400 + 9) / 3));
  assert.equal(PHASE2_THRESHOLD, 10);
  assert.equal(NORMAL_STEP, 3);
  assert.equal(FAST_STEP, 15);
  assert.equal(PHASE0_Y0, 400);
  assert.throws(() => creditsLineCount(42), TypeError);
  assert.throws(() => phase0ThresholdForLineCount(0), RangeError);
  const realCount = creditsLineCount(linked.banks.credits.entries[0].text, 240);
  assert.ok(realCount > 10);
  const c = controller();
  assert.equal(c.state.lineCount, realCount);
  // Approved ROP1-B229 (S17-V01): the live exit is the 15px row-pitch
  // boundary, not the APK's 11px formula (kept below as provenance).
  assert.equal(c.state.threshold, phase0ClearThresholdForLineCount(realCount));
  assert.equal(c.state.threshold, 407);
  assert.equal(phase0ThresholdForLineCount(realCount), 335);
});

test('normal roll advances y-3/counter+1; impulse advances y-15/counter+5 once', () => {
  const c = controller();
  const y0 = c.state.y;
  c.step();
  assert.equal(c.state.y, y0 - 3);
  assert.equal(c.state.counter, 1);
  assert.equal(c.state.step, 3);
  c.pressKey();
  assert.equal(c.state.step, 15);
  const y1 = c.state.y;
  const n1 = c.state.counter;
  c.step();
  assert.equal(c.state.y, y1 - 15);
  assert.equal(c.state.counter, n1 + 5);
  assert.equal(c.state.step, 3);
  c.step();
  assert.equal(c.state.counter, n1 + 6);
});

test('phase0 reaches phase1 with y400/counter0/threshold136, never skips', () => {
  const c = controller();
  let steps = 0;
  while (c.state.phase === 0 && steps < 20000) {
    c.step();
    steps += 1;
  }
  assert.equal(c.state.phase, 1);
  assert.equal(c.state.y, 400);
  assert.equal(c.state.counter, 0);
  assert.equal(c.state.threshold, 136);
  assert.ok(steps > 10);
});

test('phase1 clamps at center200 and only center acks into phase2', () => {
  const c = controller();
  while (c.state.phase === 0) c.step();
  while (c.state.y > 200) c.step();
  assert.equal(c.state.y, 200);
  const stalled = c.state.counter;
  c.step();
  assert.equal(c.state.y, 200);
  assert.equal(c.state.counter, stalled + 1);

  const early = controller();
  while (early.state.phase === 0) early.step();
  assert.ok(early.state.y > 200);
  const before = early.state;
  const rushed = early.pressKey();
  assert.equal(rushed.acked, false);
  assert.equal(early.state.phase, 1);
  assert.equal(early.state.y, before.y);
  assert.equal(early.state.step, 15);

  while (c.state.y !== 200) c.step();
  const ack = c.pressKey();
  assert.equal(ack.acked, true);
  // Approved ROP1-B291 (S17-01): the APK arms step15 BEFORE the phase test
  // (GameOver_StepKeyPress 0x3de88) and leaves it armed through the
  // phase1->2 switch (0x3dea8..0x3debc), so the first fade jumps +5; the
  // port clears the impulse to NORMAL_STEP on the ack (see
  // tests/rop1-approved-b291-credits-fade.test.js).
  assert.equal(c.state.phase, 2);
  assert.equal(c.state.counter, 0);
  assert.equal(c.state.threshold, 10);
  assert.equal(c.state.step, 3);
  const afterAck = c.pressKey();
  assert.equal(afterAck.changed, false);
});

test('phase2 fades by counter*250/10 and completes once only after the final paint', () => {
  assert.equal(creditsFadeForCounter(0), 0);
  assert.equal(creditsFadeForCounter(5), 125);
  assert.equal(creditsFadeForCounter(10), 250);
  assert.throws(() => creditsFadeForCounter(11), RangeError);
  const calls = [];
  const c = controller({ onComplete: (e) => calls.push(e) });
  while (c.state.phase === 0) c.step();
  while (c.state.y > 200) c.step();
  c.pressKey();
  assert.equal(c.state.phase, 2);
  let terminal = null;
  for (let i = 0; i < 30 && !terminal; i++) {
    const r = c.step();
    assert.equal(r.completed, false);
    assert.equal(calls.length, 0);
    if (r.pendingComplete) terminal = r.next;
  }
  assert.ok(terminal);
  assert.equal(terminal.counter, 10);
  assert.equal(terminal.done, false);
  assert.equal(calls.length, 0);
  const plan = creditsPlan(terminal, { roll: c.rollText, end: c.endText });
  const fade = plan.ops.find((op) => op.op === 'fade-black');
  assert.deepEqual({ ...fade }, { op: 'fade-black', alpha: 250 / 255 });
  assert.equal(paintCreditsPlanGuarded(stubRenderer([], font), {}, plan, c.state), 'painted');
  const done = c.confirmCreditsPainted(terminal);
  assert.equal(done.completed, true);
  assert.deepEqual({ ...calls[0] }, { creditsComplete: true });
  assert.equal(c.state.done, true);
  assert.equal(c.confirmCreditsPainted(terminal).completed, false);
  for (let i = 0; i < 3; i++) {
    const r = c.step();
    assert.equal(r.completed, false);
    assert.equal(r.drew, false);
  }
  assert.equal(calls.length, 1);
});

test('destroyed credits never advance, paint, or complete', () => {
  const calls = [];
  const c = controller({ onComplete: () => calls.push(1) });
  c.step();
  const livePlan = creditsPlan(c.state, { roll: c.rollText, end: c.endText });
  c.destroy();
  assert.equal(c.destroyed, true);
  const before = c.state;
  const r = c.step();
  assert.equal(r.changed, false);
  assert.equal(r.drew, false);
  assert.equal(r.completed, false);
  assert.equal(c.pressKey().changed, false);
  assert.equal(c.state.revision, before.revision);
  assert.equal(calls.length, 0);
  assert.equal(paintCreditsPlanGuarded(stubRenderer([], font), {}, livePlan, c.state), 'stale');
  assert.equal(c.confirmCreditsPainted(livePlan).completed, false);
  assert.throws(() => c.touch(Number.NaN, 0), TypeError);
});

test('done credits never repaint a dead presentation', () => {
  const c = controller();
  while (c.state.phase === 0) c.step();
  while (c.state.y > 200) c.step();
  c.pressKey();
  let terminal = null;
  for (let i = 0; i < 30 && !terminal; i++) {
    const r = c.step();
    if (r.pendingComplete) terminal = r.next;
  }
  assert.ok(terminal);
  const plan = creditsPlan(terminal, { roll: c.rollText, end: c.endText });
  assert.equal(paintCreditsPlanGuarded(stubRenderer([], font), {}, plan, c.state), 'painted');
  assert.equal(c.confirmCreditsPainted(terminal).completed, true);
  const r = c.step();
  assert.equal(r.drew, false);
  assert.equal(r.completed, false);
});

test('credits plan uses exact text geometry, bands, and fade', () => {
  assert.deepEqual({ ...CREDITS_TEXT_POS }, { x: 120, width: 240, maxLines: 1000 });
  assert.equal(CREDITS_TEXT_COLOR, '#c8c8c8');
  assert.equal(creditsBandHeight(400), 26);
  assert.equal(creditsBandHeight(15), 1);
  const c = controller();
  const plan = creditsPlan(c.state, { roll: c.rollText, end: c.endText });
  assert.equal(plan.view, 'credits');
  assert.equal(plan.ops[0].op, 'fill');
  assert.deepEqual(
    { ...plan.ops[1] },
    {
      op: 'text', textId: 'credits:roll', text: c.rollText, x: 120, y: 400,
      width: 240, maxLines: 1000, color: '#c8c8c8', align: 'center',
    },
  );
  const bands = plan.ops.filter((op) => op.op === 'band');
  assert.equal(bands.length, 8);
  assert.ok(bands.every((band) => band.h === 26 && band.w === 240));
  assert.deepEqual(bands.map((b) => b.y), [0, 296, 26, 322, 52, 348, 78, 374]);
  assert.deepEqual(
    bands.map((b) => Math.round(b.alpha * 255)),
    [250, 100, 200, 150, 150, 200, 100, 250],
  );
  assert.deepEqual([...CREDITS_BAND_TOP_YS], [0, 26, 52, 78]);
  assert.deepEqual([...CREDITS_BAND_BOTTOM_YS], [296, 322, 348, 374]);
  assert.deepEqual([...CREDITS_BAND_TOP_ALPHAS], [250, 200, 150, 100]);
  assert.deepEqual([...CREDITS_BAND_BOTTOM_ALPHAS], [100, 150, 200, 250]);
  assert.ok(!plan.ops.some((op) => op.op === 'fade-black'));
  while (c.state.phase === 0) c.step();
  while (c.state.y > 200) c.step();
  c.pressKey();
  const fadePlan = creditsPlan(c.state, { roll: c.rollText, end: c.endText });
  assert.equal(fadePlan.ops[1].textId, 'credits:end');
  assert.equal(fadePlan.ops[1].text, 'THE END');
  assert.deepEqual({ ...fadePlan.ops.at(-1) }, { op: 'fade-black', alpha: 0 / 255 });
  assert.throws(() => creditsPlan(c.state, { roll: null, end: 'x' }), TypeError);
});

test('credits paint needs the recovered font and never partial-writes', () => {
  const c = controller();
  const plan = creditsPlan(c.state, { roll: c.rollText, end: c.endText });
  const calls = [];
  assert.throws(() => paintCreditsPlan(stubRenderer(calls, null), {}, plan), Error);
  assert.equal(calls.length, 0);
  const okCalls = [];
  assert.equal(paintCreditsPlan(stubRenderer(okCalls, font), {}, plan), 'painted');
  assert.ok(okCalls.some((call) => call[0] === 'fillRect'));
  assert.ok(okCalls.filter((call) => call[0] === 'fillRect').length > 10);
  assert.equal(paintCreditsPlanGuarded(stubRenderer([], font), {}, plan, c.state), 'painted');
  c.step();
  const staleCalls = [];
  assert.equal(paintCreditsPlanGuarded(stubRenderer(staleCalls, font), {}, plan, c.state), 'stale');
  assert.equal(staleCalls.length, 0);
});

test('async credits preparation rechecks the live owner', async () => {
  const c = controller();
  const plan = creditsPlan(c.state, { roll: c.rollText, end: c.endText });
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const pending = prepareAndPaintCredits(
    stubRenderer([], font),
    () => gate.then(() => ({})),
    plan,
    () => c.state,
  );
  c.step();
  release();
  assert.equal(await pending, 'stale');
});

test('credits plain H2 preserves every ASCII and Korean glyph', () => {
  const laid = layoutCreditsPlainText('Cast', { font, width: 240 });
  assert.equal(laid.lines.length, 1);
  assert.deepEqual(laid.lines[0].items.map((it) => it.char), ['C', 'a', 's', 't']);
  const roll = layoutCreditsPlainText(linked.banks.credits.entries[0].text, { font, width: 240 });
  const drawn = roll.lines.flatMap((line) => line.items.map((it) => it.char)).join('');
  for (const word of ['Cast', 'Credit', 'Project Manager']) {
    assert.ok(drawn.includes(word), `missing ${word}`);
  }
  assert.ok(drawn.includes('우은지'));
  const calls = [];
  const ctx = { globalAlpha: 1, fillStyle: '', fillRect(...args) { calls.push(args); } };
  const before = calls.length;
  font.drawGlyph(ctx, 'a', 0, 0, '#fff');
  assert.ok(calls.length > before);
});

test('deferred terminal load rejected/stale/destroyed yields zero writes/callbacks', async () => {
  const calls = [];
  const c = controller({ onComplete: () => calls.push(1) });
  const plan = creditsPlan(c.state, { roll: c.rollText, end: c.endText });
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const pending = prepareAndPaintCredits(
    stubRenderer([], font),
    () => gate.then(() => ({})),
    plan,
    () => c.state,
  );
  c.step();
  release();
  assert.equal(await pending, 'stale');
  assert.equal(calls.length, 0);
  const failing = prepareAndPaintCredits(
    stubRenderer([], font),
    () => Promise.reject(new Error('load failed')),
    plan,
    () => c.state,
  );
  await assert.rejects(() => failing, Error);
  assert.equal(calls.length, 0);
  const c2 = controller({ onComplete: () => calls.push(1) });
  const p2 = creditsPlan(c2.state, { roll: c2.rollText, end: c2.endText });
  c2.destroy();
  assert.equal(await prepareAndPaintCredits(stubRenderer([], font), async () => ({}), p2, () => c2.state), 'stale');
  assert.equal(calls.length, 0);
});

test('original H2 rows render 15px apart with first two at 397/412', () => {
  assert.equal(CREDITS_LINE_HEIGHT, 15);
  assert.equal(CREDITS_GLYPH_HEIGHT, 11);
  assert.equal(CREDITS_ROW_STRIDE, 15);
  assert.equal(CREDITS_GLYPH_CLEARANCE, 11);
  const c = controller();
  c.step();
  assert.equal(c.state.y, 397);
  const ys = [];
  const recFont = {
    advanceForChar: (ch) => font.advanceForChar(ch),
    extentForChar: (ch) => font.extentForChar(ch),
    drawGlyph: (ctx, ch, x, y, color) => {
      ys.push(y);
      return font.drawGlyph(ctx, ch, x, y, color);
    },
  };
  const calls = [];
  const renderer = {
    ctx: { globalAlpha: 1, fillStyle: '', fillRect(...args) { calls.push(['fillRect', ...args]); } },
    font: recFont,
  };
  const plan = creditsPlan(c.state, { roll: c.rollText, end: c.endText });
  assert.equal(paintCreditsPlan(renderer, {}, plan), 'painted');
  assert.ok(ys.length > 7);
  assert.equal(ys[0], 397);
  assert.equal(ys[4], 412);
  assert.equal(ys[4] - ys[0], 15);
});

test('every original source line survives including final and duplicate blanks', () => {
  const text0 = linked.banks.credits.entries[0].text;
  assert.ok(text0.startsWith('Cast;'));
  assert.ok(text0.endsWith('...and You'));
  const parts = text0.split(';');
  assert.equal(parts.length, 55);
  assert.deepEqual(parts.slice(10, 14), ['최두환', '', '', 'Credit']);
  assert.deepEqual(parts.slice(-7), ['EA모바일코리아 스튜디오', 'EA모바일코리아 마케팅팀', '', '', '', '', '...and You']);
  const laid = layoutCreditsPlainText(text0, { font, width: 240 });
  assert.equal(laid.lines.length, 55);
  assert.equal(laid.lines[0].items.map((it) => it.char).join(''), 'Cast');
  assert.equal(laid.lines[11].items.length, 0);
  assert.equal(laid.lines[12].items.length, 0);
  assert.equal(laid.lines[50].items.length, 0);
  assert.equal(laid.lines[53].items.length, 0);
  assert.equal(laid.lines[54].items.map((it) => it.char).join(''), '...and You');
  assert.equal(creditsLineCount(text0, 240), 55);
  const drawnLines = laid.lines.map((line) => line.items.map((it) => it.char).join(''));
  assert.equal(drawnLines[54], '...and You');
  assert.ok(drawnLines.includes('Project Manager'));
  assert.ok(drawnLines.join(';').includes('...and You'));
});

test('normal and accelerated rolls exit on the row-pitch boundary (Approved ROP1-B229), never before it', () => {
  // Approved ROP1-B229 (S17-V01): the APK's own count is 335
  // (GameOver_StepLoad 0x3e238..0x3e24c: floor((400+11*N)/3), strh
  // @0x3e24c; GameOver_StepDraw decrements y BEFORE drawing, rsb
  // @0x3dfb8, and switches at counter >= threshold, cmp+bge
  // @0x3e0f4..0x3e100, non-strict). That cuts the roll with nine staff
  // rows still on screen because HF_DrawTextAnchorH2 paints 15px rows
  // (add r0,r0,#0xf @0x4874c etc.). The port keeps the ROP1-B07 55-line
  // count and exits only when the last row has cleared: 407 ticks,
  // y = -821. If this pin ever reads 335 again, the product regressed to
  // the APK's short roll formula — fix src/ui/native-credits.js, not this
  // assertion. This test is updated, never deleted.
  const c = controller();
  const lineCount = c.state.lineCount;
  assert.equal(lineCount, 55);
  assert.equal(phase0ThresholdForLineCount(lineCount), 335, 'APK formula, provenance only');
  assert.equal(phase0ClearThresholdForLineCount(lineCount), 407);
  assert.equal(creditsRollEndYForLineCount(lineCount), -821);
  assert.equal(isCreditsRollCleared(-821, lineCount), true);
  assert.equal(isCreditsRollCleared(-820, lineCount), false);
  assert.equal(creditsLastLineY(-821, lineCount), -11);
  let steps = 0;
  let draws = 0;
  let lastY = null;
  while (c.state.phase === 0 && steps < 20000) {
    const r = c.step();
    steps += 1;
    if (r.drew === true) {
      draws += 1;
      lastY = r.next.y;
    }
  }
  assert.equal(draws, 407);
  // Native GameOver_StepDraw (0x3df28..0x3e1a4) transitions phase 0 to 1 at
  // the end of the last roll draw with drew:true, so exactly 407 steps (not
  // 408 with an idle step) reach phase 1.
  assert.equal(steps, 407);
  assert.equal(lastY, 400 - 407 * 3);
  assert.equal(isCreditsRollCleared(lastY, lineCount), true);
  assert.equal(c.state.phase, 1);
  assert.equal(c.state.y, 400);

  const fast = controller();
  for (let i = 0; i < 66; i += 1) {
    fast.pressKey();
    fast.step();
  }
  assert.equal(fast.state.phase, 0);
  assert.equal(fast.state.y, 400 - 66 * 15);
  assert.equal(isCreditsRollCleared(fast.state.y, fast.state.lineCount), false);
  let fastSteps = 66;
  while (fast.state.phase === 0 && fastSteps < 20000) {
    fast.pressKey();
    fast.step();
    fastSteps += 1;
  }
  // 82 impulses reach counter 410 (the first count >= 407), with the roll
  // already fully cleared; the position relation y = 400-3*counter holds.
  assert.equal(fastSteps, 82);
  assert.equal(fast.state.phase, 1);
  assert.equal(fast.state.y, 400);
  const fastCleared = controller();
  // Phase 0 completes on impulse 82; 14 more impulses reach phase 1 clamped
  // at center y=200 (counter 70) before the next key acks into phase 2.
  for (let i = 0; i < 96; i += 1) {
    fastCleared.pressKey();
    fastCleared.step();
  }
  assert.equal(fastCleared.state.phase, 1);
  assert.equal(fastCleared.state.y, 200);
});

test('wrapped fixture extent uses actual layout rows at 15px', () => {
  const fixture = `${'A'.repeat(100)};B`;
  const count = creditsLineCount(fixture, 240);
  const laid = layoutCreditsPlainText(fixture, { font, width: 240 });
  assert.equal(count, laid.lines.length);
  assert.ok(count > 2);
  assert.equal(laid.lines.at(-1).items.map((it) => it.char).join(''), 'B');
  const endY = creditsRollEndYForLineCount(count);
  assert.equal(endY, -((count - 1) * 15 + 11));
  assert.equal(isCreditsRollCleared(endY, count), true);
  assert.equal(isCreditsRollCleared(endY + 1, count), false);
  assert.equal(creditsLastLineY(endY, count) + 11, 0);
});

test('last eligible roll frame is displayed before THE END', () => {
  const c = controller();
  const seen = [{ phase: c.state.phase, y: c.state.y, revision: c.state.revision, drew: true }];
  let guard = 0;
  // GameOver_StepDraw 0x3dfb8 decrements y BEFORE drawing; completion
  // 0x3e0f4..0x3e100 / 0x3e180..0x3e1a4 applies the phase-0 -> 1 switch
  // after that same drawing step, so every step has drew:true and no idle
  // drew:false frame exists.
  while (c.state.phase === 0 && guard < 20000) {
    const r = c.step();
    assert.equal(r.drew, true);
    seen.push({ phase: r.next.phase, y: r.next.y, revision: r.next.revision, drew: true });
    guard += 1;
  }
  assert.equal(c.state.phase, 1);
  assert.equal(c.state.y, 400);
  // Approved ROP1-B229 (S17-V01): the last drawn roll frame is the
  // counter-407 frame at y=-821 (400-407*3); its last row top is -11, so
  // the whole 11px row is above the viewport. The APK's own threshold 335
  // would cut this frame with the last row top at 205 and nine staff rows
  // on screen; the port no longer does that.
  const lastRoll = seen.at(-1);
  assert.equal(lastRoll.phase, 0);
  assert.equal(lastRoll.drew, true);
  assert.equal(lastRoll.y, 400 - 407 * 3);
  assert.equal(isCreditsRollCleared(lastRoll.y, c.state.lineCount), true);
  assert.equal(creditsLastLineY(lastRoll.y, c.state.lineCount) + 11, 0);
  // The next step already draws THE END at y=397 (no black y=400 frame).
  const firstEnd = c.step();
  assert.equal(firstEnd.drew, true);
  assert.equal(firstEnd.next.phase, 1);
  assert.equal(firstEnd.next.y, 397);
  const rollPlan = creditsPlan(
    { ...c.state, phase: 0, y: lastRoll.y, revision: lastRoll.revision, generation: lastRoll.revision, owner: c.owner, counter: 0, threshold: c.state.threshold },
    { roll: c.rollText, end: c.endText },
  );
  assert.equal(rollPlan.ops[1].textId, 'credits:roll');
  const endPlan = creditsPlan(firstEnd.next, { roll: c.rollText, end: c.endText });
  assert.equal(endPlan.ops[1].textId, 'credits:end');
  assert.equal(endPlan.ops[1].text, 'THE END');
  assert.equal(paintCreditsPlanGuarded(stubRenderer([], font), {}, endPlan, firstEnd.next), 'painted');
});

function stubRenderer(calls, useFont) {
  const ctx = {
    globalAlpha: 1,
    fillStyle: '',
    fillRect(...args) { calls.push(['fillRect', ...args]); },
  };
  if (useFont) {
    return {
      ctx,
      font,
      clear() { calls.push(['clear']); },
    };
  }
  return {
    ctx,
    font: null,
    clear() { calls.push(['clear']); },
  };
}
