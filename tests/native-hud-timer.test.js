/** Native gas-timer readout: GameFrame_drawTimer 0x3d240 over i/_IMG_TN.
 *
 * The original splits the remaining ms into minutes/seconds/hundredths
 * (divisors 60000/1000/10 at 0x3d2ac..0x3d384) and issues eight
 * DM_DrawImageClip calls (0x3d3f8..0x3d608) at y=6, x=178..231, clip w=9
 * h=11, srcX=digit*9 (colon srcX 99 at 0x3d46c, dot srcX 90 at 0x3d550),
 * anchor 9. GameFrame_TimerOn 0x3d144 loads the 107x11 strip. All
 * expectations below are real clip geometry, never source strings.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  TIMER_CLIP_X,
  TIMER_COLON_SRCX,
  TIMER_DIGIT_H,
  TIMER_DIGIT_W,
  TIMER_DOT_SRCX,
  TIMER_STRIP_DIMS,
  TIMER_Y,
  paintTimerReadout,
  timerDigitDraws,
} from '../src/render/native-hud.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));

const fakeCtx = () => {
  const calls = [];
  return {
    calls,
    drawImage: (...args) => { calls.push(args); },
  };
};
const fakeStrip = (w = TIMER_STRIP_DIMS.w, h = TIMER_STRIP_DIMS.h) => ({ width: w, height: h });

test('i/_IMG_TN is the single proven 107x11 countdown strip', () => {
  const record = manifest.records.find((r) => r.name === 'i/_IMG_TN');
  assert.ok(record, 'i/_IMG_TN record present');
  assert.equal(record.imageIds.length, 1);
  const image = manifest.images.find((i) => i.id === record.imageIds[0]);
  assert.deepEqual([image.width, image.height], [TIMER_STRIP_DIMS.w, TIMER_STRIP_DIMS.h]);
  assert.deepEqual(TIMER_CLIP_X, [178, 187, 196, 199, 208, 217, 222, 231]);
  assert.equal(TIMER_Y, 6);
  assert.equal(TIMER_COLON_SRCX, 99);
  assert.equal(TIMER_DOT_SRCX, 90);
});

test('5:03.27 splits into the eight native (x, srcX) clip pairs', () => {
  // 5*60000 + 3*1000 + 270 = 303270ms: minutes 05, seconds 03, hundredths 27.
  const draws = timerDigitDraws(5 * 60000 + 3 * 1000 + 270);
  assert.deepEqual(draws, [
    { x: 178, srcX: 0 }, // minute tens 0
    { x: 187, srcX: 45 }, // minute ones 5*9
    { x: 196, srcX: 99 }, // colon
    { x: 199, srcX: 0 }, // second tens 0
    { x: 208, srcX: 27 }, // second ones 3*9
    { x: 217, srcX: 90 }, // dot
    { x: 222, srcX: 18 }, // hundredth tens 2*9
    { x: 231, srcX: 63 }, // hundredth ones 7*9
  ]);
});

test('minutes wrap at the native 3600000 branch; zero clamps', () => {
  assert.deepEqual(
    timerDigitDraws(0).map((d) => d.srcX),
    [0, 0, 99, 0, 0, 90, 0, 0],
  );
  // 59:59.99 just under one hour.
  assert.deepEqual(
    timerDigitDraws(59 * 60000 + 59 * 1000 + 990).map((d) => d.srcX),
    [45, 81, 99, 45, 81, 90, 81, 81],
  );
  // Exactly one hour wraps to 00:00.00 (native modulo branch).
  assert.deepEqual(
    timerDigitDraws(3600000).map((d) => d.srcX),
    [0, 0, 99, 0, 0, 90, 0, 0],
  );
  assert.deepEqual(
    timerDigitDraws(-50).map((d) => d.srcX),
    [0, 0, 99, 0, 0, 90, 0, 0],
  );
});

test('paintTimerReadout issues eight 9x11 clips at y=6 in draw order', () => {
  const ctx = fakeCtx();
  paintTimerReadout(ctx, fakeStrip(), 5 * 60000 + 3 * 1000 + 270);
  assert.equal(ctx.calls.length, 8);
  const strip = fakeStrip();
  const expected = timerDigitDraws(303270);
  ctx.calls.forEach((args, index) => {
    assert.deepEqual(
      args,
      [strip, expected[index].srcX, 0, TIMER_DIGIT_W, TIMER_DIGIT_H, expected[index].x, TIMER_Y, TIMER_DIGIT_W, TIMER_DIGIT_H],
    );
  });
});

test('paintTimerReadout rejects a wrong strip or context loudly', () => {
  assert.throws(() => paintTimerReadout(null, fakeStrip(), 1000), /timer ctx/);
  assert.throws(() => paintTimerReadout(fakeCtx(), fakeStrip(107, 12), 1000), /i\/_IMG_TN/);
  assert.throws(() => paintTimerReadout(fakeCtx(), null, 1000), /i\/_IMG_TN/);
});
