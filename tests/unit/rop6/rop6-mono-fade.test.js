import assert from 'node:assert/strict';
import test from 'node:test';
import { createSolveEnv } from '../../../scripts/lib/rop6-solve/env.mjs';
import { createRoP6MonoFade, stepRoP6MonoFade, tapRoP6MonoFade } from '../../../src/packs/rop6/core/mono-fade.js';
import { createRoP6TypingFont } from '../../../src/packs/rop6/core/text-print.js';
import { ROP6_OPCODES } from '../../../src/packs/rop6/core/opcodes.js';
import { createRoP6PlayLoop } from '../../../src/packs/rop6/host/boot.js';

function snap(fade) {
  return fade.tracks.map((track) => [track.phase, track.alpha]);
}

function stepN(fade, count) {
  let next = fade;
  for (let i = 0; i < count; i += 1) next = stepRoP6MonoFade(next);
  return next;
}

/**
 * @param {number} hold
 * @param {number} out
 * @param {number} width
 * @param {number[]} taps
 * @returns {Array<Array<number>>}
 */
function typedRunFrames(hold, out, width, taps) {
  const font = createRoP6TypingFont();
  font.setTyping({ width: 1280, widths: [width], linesPerPage: 8, pixel: 10 });
  let fade = createRoP6MonoFade(0, [hold, out]);
  assert.ok(fade, 'typed fade created');
  const frames = [];
  font.draw();
  frames.push(snap(fade)[0]);
  const tapSet = new Set(taps);
  for (let tick = 1; tick <= 200; tick += 1) {
    if (tapSet.has(tick) && fade.tracks[0].phase === 0) font.nextPageTyping(true);
    fade = stepRoP6MonoFade(fade, font.isTypingEnd());
    assert.ok(fade, 'typed fade step succeeded');
    if (fade.tracks[0].phase === -1) {
      frames.push(snap(fade)[0]);
      return frames;
    }
    font.draw();
    frames.push(snap(fade)[0]);
  }
  throw new Error('typed run did not hide');
}

test('single timed line hides on tick 93 for 10 60 20', () => {
  let fade = createRoP6MonoFade(1, [10, 60, 20]);
  assert.deepEqual(snap(fade), [[0, 0]]);
  assert.equal(fade.done, false);
  fade = stepN(fade, 10);
  assert.deepEqual(snap(fade), [[0, 100]]);
  fade = stepRoP6MonoFade(fade);
  assert.deepEqual(snap(fade), [[2, 100]]);
  fade = stepN(fade, 60);
  assert.deepEqual(snap(fade), [[2, 100]]);
  fade = stepRoP6MonoFade(fade);
  assert.deepEqual(snap(fade), [[1, 95]]);
  fade = stepN(fade, 19);
  assert.deepEqual(snap(fade), [[1, 0]]);
  fade = stepRoP6MonoFade(fade);
  assert.deepEqual(snap(fade), [[1, 0]]);
  assert.equal(fade.done, false);
  fade = stepRoP6MonoFade(fade);
  assert.deepEqual(snap(fade), [[-1, 0]]);
  assert.equal(fade.done, true);
  fade = stepRoP6MonoFade(fade);
  assert.deepEqual(snap(fade), [[-1, 0]]);
  assert.equal(fade.done, true);
});

test('second line starts on the tick the first line reaches hold', () => {
  let fade = createRoP6MonoFade(2, [10, 170, 20, 42, 70, 100, 20]);
  assert.deepEqual(snap(fade), [[0, 0], [-1, 0]]);
  fade = stepN(fade, 10);
  assert.deepEqual(snap(fade), [[0, 100], [-1, 0]]);
  fade = stepRoP6MonoFade(fade);
  assert.deepEqual(snap(fade), [[2, 100], [0, 1]]);
  fade = stepN(fade, 69);
  assert.deepEqual(snap(fade), [[2, 100], [0, 70]]);
  fade = stepRoP6MonoFade(fade);
  assert.deepEqual(snap(fade), [[2, 100], [2, 100]]);
  fade = stepN(fade, 121);
  assert.deepEqual(snap(fade), [[1, 0], [1, 0]]);
  assert.equal(fade.done, false);
  fade = stepRoP6MonoFade(fade);
  assert.deepEqual(snap(fade), [[-1, 0], [-1, 0]]);
  assert.equal(fade.done, true);
});

test('alpha increments truncate toward zero', () => {
  let fade = stepRoP6MonoFade(createRoP6MonoFade(1, [6, 1, 6]));
  assert.deepEqual(snap(fade), [[0, 16]]);
  fade = stepN(fade, 5);
  assert.deepEqual(snap(fade), [[0, 96]]);
  fade = stepRoP6MonoFade(fade);
  assert.deepEqual(snap(fade), [[2, 100]]);
});

test('tap advances each track once with no tick and never reactivates finished tracks', () => {
  let fade = createRoP6MonoFade(2, [10, 170, 20, 42, 70, 100, 20]);
  fade = tapRoP6MonoFade(fade);
  assert.deepEqual(snap(fade), [[2, 100], [0, 0]]);
  assert.equal(fade.done, false);
  fade = stepRoP6MonoFade(fade);
  assert.deepEqual(snap(fade), [[2, 100], [0, 1]]);
  fade = tapRoP6MonoFade(fade);
  assert.deepEqual(snap(fade), [[1, 100], [2, 100]]);
  fade = stepRoP6MonoFade(fade);
  assert.deepEqual(snap(fade), [[1, 95], [2, 100]]);
  fade = tapRoP6MonoFade(fade);
  assert.deepEqual(snap(fade), [[-1, 0], [1, 100]]);
  assert.equal(fade.done, false);
  fade = tapRoP6MonoFade(fade);
  assert.deepEqual(snap(fade), [[-1, 0], [-1, 0]]);
  assert.equal(fade.done, true);
  fade = tapRoP6MonoFade(fade);
  assert.deepEqual(snap(fade), [[-1, 0], [-1, 0]]);
  assert.equal(fade.done, true);
});

test('tap from intro resets the hold counter in full', () => {
  let fade = stepN(createRoP6MonoFade(1, [10, 60, 20]), 5);
  assert.deepEqual(snap(fade), [[0, 50]]);
  fade = tapRoP6MonoFade(fade);
  assert.deepEqual(snap(fade), [[2, 100]]);
  fade = stepN(fade, 60);
  assert.deepEqual(snap(fade), [[2, 100]]);
  fade = stepRoP6MonoFade(fade);
  assert.deepEqual(snap(fade), [[1, 95]]);
});

test('untimed and invalid timings return null', () => {
  const invalid = [
    [0, []],
    [0, [10, 60, 20]],
    [3, [10, 60, 20]],
    [1, []],
    [1, null],
    [1, undefined],
    [1, [0, 0, 0]],
    [1, [0, 60, 20]],
    [1, [10, 0, 20]],
    [1, [10, 60, 0]],
    [1, [-1, 60, 20]],
    [1, [10.5, 60, 20]],
    [1, [10, 60]],
    [1, [10, 60, 20, 99]],
    [1, [32768, 60, 20]],
    [1, [10, 32768, 20]],
    [1, [10, 60, 32768]],
    [1, ['10', 60, 20]],
    [1, [Number.NaN, 60, 20]],
    [2, [10, 60, 20, 42, 70, 100]],
    [2, [10, 60, 20, 42, 0, 100, 20]],
    [2, [10, 60, 20, 42, 70, 0, 20]],
    [2, [10, 60, 20, 42, 70, 100, 0]],
    [2, [10, 60, 20, 42, 32768, 100, 20]],
    [2, [10, 60, 20, 42, 70, 100, 20, 99]],
  ];
  for (const [win, params] of invalid) {
    assert.equal(createRoP6MonoFade(win, params), null);
  }
  assert.notEqual(createRoP6MonoFade(1, [1, 1, 1]), null);
  assert.notEqual(createRoP6MonoFade(1, [32767, 32767, 32767]), null);
  assert.notEqual(createRoP6MonoFade(2, [10, 60, 20, 0, 70, 100, 20]), null);
  assert.notEqual(createRoP6MonoFade(2, [10, 60, 20, 123456, 70, 100, 20]), null);
});

test('step and tap return fresh fades without mutating their input', () => {
  const params = Object.freeze([10, 170, 20, 42, 70, 100, 20]);
  const fade = createRoP6MonoFade(2, params);
  assert.deepEqual([...params], [10, 170, 20, 42, 70, 100, 20]);
  const before = JSON.parse(JSON.stringify(fade));
  const stepped = stepRoP6MonoFade(fade);
  const tapped = tapRoP6MonoFade(fade);
  assert.deepEqual(JSON.parse(JSON.stringify(fade)), before);
  assert.notEqual(stepped, fade);
  assert.notEqual(tapped, fade);
  assert.notEqual(stepped.tracks, fade.tracks);
  assert.notEqual(stepped.tracks[0], fade.tracks[0]);
  assert.notEqual(stepped.tracks[1], fade.tracks[1]);
  assert.notEqual(tapped.tracks, fade.tracks);
  assert.notEqual(tapped.tracks[0], fade.tracks[0]);
  assert.notEqual(tapped.tracks[1], fade.tracks[1]);
  for (const track of fade.tracks) Object.freeze(track);
  Object.freeze(fade.tracks);
  Object.freeze(fade);
  assert.deepEqual(snap(stepRoP6MonoFade(fade)), [[0, 10], [-1, 0]]);
  assert.deepEqual(snap(tapRoP6MonoFade(fade)), [[2, 100], [0, 0]]);
});

test('typed win 0 creates one validated track and rejects malformed params', () => {
  const params = Object.freeze([40, 10]);
  const fade = createRoP6MonoFade(0, params);
  assert.deepEqual([...params], [40, 10]);
  assert.deepEqual(snap(fade), [[0, 100]]);
  assert.deepEqual({ ...fade.tracks[0] }, {
    phase: 0, alpha: 100, remaining: 40, pending: false, fadeIn: -1, hold: 40, fadeOut: 10,
  });
  assert.equal(fade.done, false);
  assert.notEqual(createRoP6MonoFade(0, [1, 1]), null);
  assert.notEqual(createRoP6MonoFade(0, [32767, 32767]), null);
  const invalid = [
    [0, [40]],
    [0, [40, 10, 99]],
    [0, [0, 10]],
    [0, [40, 0]],
    [0, [-1, 10]],
    [0, [40, -1]],
    [0, [1.5, 10]],
    [0, [40, 1.5]],
    [0, ['40', 10]],
    [0, [40, '10']],
    [0, [32768, 10]],
    [0, [40, 32768]],
    [0, [Number.NaN, 10]],
    [0, null],
    [0, undefined],
  ];
  for (const [win, invalidParams] of invalid) {
    assert.equal(createRoP6MonoFade(win, invalidParams), null);
  }
});

test('typed step waits for typing end then reuses the timed hold and outro path', () => {
  let fade = createRoP6MonoFade(0, [40, 10]);
  fade = stepN(fade, 5);
  assert.deepEqual(snap(fade), [[0, 100]]);
  assert.equal(fade.tracks[0].remaining, 40);
  fade = stepRoP6MonoFade(fade, true);
  assert.deepEqual(snap(fade), [[2, 100]]);
  assert.equal(fade.tracks[0].remaining, 40);
  fade = stepN(fade, 40);
  assert.deepEqual(snap(fade), [[2, 100]]);
  assert.equal(fade.tracks[0].remaining, 0);
  fade = stepRoP6MonoFade(fade);
  assert.deepEqual(snap(fade), [[1, 90]]);
  assert.equal(fade.tracks[0].remaining, 10);
  fade = stepN(fade, 10);
  assert.deepEqual(snap(fade), [[1, 0]]);
  assert.equal(fade.tracks[0].remaining, 0);
  assert.equal(fade.done, false);
  fade = stepRoP6MonoFade(fade);
  assert.deepEqual(snap(fade), [[-1, 0]]);
  assert.equal(fade.tracks[0].remaining, 0);
  assert.equal(fade.done, true);
  assert.deepEqual(snap(stepRoP6MonoFade(fade, true)), [[-1, 0]]);
});

test('typed minimal hold and outro hide at each boundary', () => {
  let fade = createRoP6MonoFade(0, [1, 1]);
  assert.deepEqual(snap(stepRoP6MonoFade(fade)), [[0, 100]]);
  fade = stepRoP6MonoFade(fade, true);
  assert.deepEqual(snap(fade), [[2, 100]]);
  assert.equal(fade.tracks[0].remaining, 1);
  fade = stepRoP6MonoFade(fade);
  assert.deepEqual(snap(fade), [[2, 100]]);
  assert.equal(fade.tracks[0].remaining, 0);
  fade = stepRoP6MonoFade(fade);
  assert.deepEqual(snap(fade), [[1, 0]]);
  assert.equal(fade.tracks[0].remaining, 1);
  fade = stepRoP6MonoFade(fade);
  assert.deepEqual(snap(fade), [[1, 0]]);
  assert.equal(fade.tracks[0].remaining, 0);
  fade = stepRoP6MonoFade(fade);
  assert.deepEqual(snap(fade), [[-1, 0]]);
  assert.equal(fade.done, true);
});

test('controlled typed run reaches hold outro and hidden at the contracted ages', () => {
  const frames = typedRunFrames(40, 10, 153, []);
  assert.equal(frames.length, 69);
  assert.deepEqual(frames[0], [0, 100]);
  assert.equal(frames.findIndex((frame) => frame[0] === 2), 16);
  assert.equal(frames.findIndex((frame) => frame[0] === 1), 57);
  assert.deepEqual(frames[57], [1, 90]);
  assert.deepEqual(frames[68], [-1, 0]);

  const tapped = typedRunFrames(40, 10, 153, [7, 11, 25]);
  assert.equal(tapped.length, 61);
  assert.deepEqual(tapped[0], [0, 100]);
  assert.equal(tapped.findIndex((frame) => frame[0] === 2), 8);
  assert.equal(tapped.findIndex((frame) => frame[0] === 1), 49);
  assert.deepEqual(tapped[49], [1, 90]);
  assert.deepEqual(tapped[60], [-1, 0]);
});

test('tap never advances a typed track', () => {
  let fade = createRoP6MonoFade(0, [40, 10]);
  const tappedIntro = tapRoP6MonoFade(fade);
  assert.deepEqual(snap(tappedIntro), [[0, 100]]);
  assert.equal(tappedIntro.tracks[0].remaining, 40);
  fade = stepRoP6MonoFade(fade, true);
  const tappedHold = tapRoP6MonoFade(fade);
  assert.deepEqual(snap(tappedHold), [[2, 100]]);
  assert.equal(tappedHold.tracks[0].remaining, 40);
  fade = stepN(fade, 41);
  assert.deepEqual(snap(fade), [[1, 90]]);
  const tappedOutro = tapRoP6MonoFade(fade);
  assert.deepEqual(snap(tappedOutro), [[1, 90]]);
  assert.equal(tappedOutro.tracks[0].remaining, 10);
  fade = stepN(fade, 11);
  assert.deepEqual(snap(fade), [[-1, 0]]);
  assert.equal(fade.done, true);
  assert.deepEqual(snap(tapRoP6MonoFade(fade)), [[-1, 0]]);
});

test('typed sentinel is rejected on timed and multi track fades', () => {
  const timed = JSON.parse(JSON.stringify(createRoP6MonoFade(1, [10, 60, 20])));
  timed.tracks[0].fadeIn = -1;
  assert.equal(stepRoP6MonoFade(timed, false), null);
  assert.equal(tapRoP6MonoFade(timed), null);

  const typed = createRoP6MonoFade(0, [40, 10]);
  const typedTrack = { ...typed.tracks[0] };
  assert.equal(stepRoP6MonoFade({ tracks: [typedTrack, { ...typedTrack }], done: false }, false), null);
  const twoTrack = JSON.parse(JSON.stringify(createRoP6MonoFade(2, [10, 170, 20, 42, 70, 100, 20])));
  twoTrack.tracks[0] = typedTrack;
  assert.equal(stepRoP6MonoFade(twoTrack, false), null);
  assert.equal(tapRoP6MonoFade(twoTrack), null);

  const pending = JSON.parse(JSON.stringify(typed));
  pending.tracks[0].pending = true;
  assert.equal(stepRoP6MonoFade(pending, true), null);
  const wrongAlpha = JSON.parse(JSON.stringify(typed));
  wrongAlpha.tracks[0].alpha = 0;
  assert.equal(stepRoP6MonoFade(wrongAlpha, true), null);
  assert.equal(stepRoP6MonoFade(typed, 1), null);
  assert.equal(stepRoP6MonoFade(typed, null), null);
});

test('typed step and tap return fresh fades without mutating their input', () => {
  const fade = createRoP6MonoFade(0, [40, 10]);
  const before = JSON.parse(JSON.stringify(fade));
  const waiting = stepRoP6MonoFade(fade, false);
  const entered = stepRoP6MonoFade(fade, true);
  const tapped = tapRoP6MonoFade(fade);
  assert.deepEqual(JSON.parse(JSON.stringify(fade)), before);
  assert.deepEqual(waiting, before);
  assert.notEqual(entered, fade);
  assert.notEqual(entered.tracks, fade.tracks);
  assert.notEqual(entered.tracks[0], fade.tracks[0]);
  assert.notEqual(tapped, fade);
  assert.notEqual(tapped.tracks, fade.tracks);
  assert.notEqual(tapped.tracks[0], fade.tracks[0]);
  for (const track of fade.tracks) Object.freeze(track);
  Object.freeze(fade.tracks);
  Object.freeze(fade);
  assert.deepEqual(snap(stepRoP6MonoFade(fade, false)), [[0, 100]]);
  assert.deepEqual(snap(stepRoP6MonoFade(fade, true)), [[2, 100]]);
  assert.deepEqual(snap(tapRoP6MonoFade(fade)), [[0, 100]]);
});

test('op71 second intro timing is u32 at offset 24', () => {
  const row = ROP6_OPCODES[71];
  assert.ok(row, 'op71 defined');
  assert.deepEqual(row.av[5].slice(0, 2), ['u32', 24]);
  assert.equal(row.av.some((arg) => arg[1] === 26), false);
});

test('real block 21002 mono fade follows the timed two line clock', async () => {
  const { boot, tables } = await createSolveEnv();
  const loop = createRoP6PlayLoop({
    boot, tables, surface: { width: 1280, height: 768 }, holdMotionParks: true,
  });
  loop.loadDefOffset(0, false);
  loop.startBlock(21002);
  let event = null;
  for (let i = 0; i < 100 && !event; i += 1) {
    loop.tick();
    event = loop.events().find((e) => e.k === 'mono-show');
  }
  assert.ok(event, 'mono-show emitted');
  assert.deepEqual(event.params, [30, 100, 30, 41, 30, 70, 30]);
  const tickN = (count) => {
    for (let i = 0; i < count; i += 1) loop.tick();
  };
  const expectFade = (expected, done) => {
    const state = loop.monoFadeState();
    assert.ok(state, 'mono fade state present');
    assert.deepEqual(snap(state.fade), expected);
    assert.equal(state.fade.done, done);
  };
  expectFade([[0, 3], [-1, 0]], false);
  tickN(30);
  expectFade([[2, 100], [0, 3]], false);
  tickN(30);
  expectFade([[2, 100], [2, 100]], false);
  tickN(71);
  expectFade([[1, 97], [1, 97]], false);
  tickN(31);
  expectFade([[-1, 0], [-1, 0]], true);
  loop.tick();
  assert.equal(loop.monoFadeState(), null);
  assert.equal(loop.waits().includes('mono'), false);
});

test('real op69 typed mono fades follow the injected width clocks', async () => {
  const cases = [
    { block: 118006, widths: [231], holdAge: 25, outroAge: 66, hiddenAge: 77 },
    { block: 61018, widths: [368, 345], holdAge: 72, outroAge: 113, hiddenAge: 124 },
  ];
  for (const { block, widths, holdAge, outroAge, hiddenAge } of cases) {
    const { boot, tables } = await createSolveEnv();
    const loop = createRoP6PlayLoop({
      boot, tables, surface: { width: 1280, height: 768 }, holdMotionParks: true,
      measureMonoLines: () => widths.slice(),
    });
    loop.loadDefOffset(0, false);
    loop.startBlock(block);
    let event = null;
    for (let i = 0; i < 100 && !event; i += 1) {
      loop.tick();
      event = loop.events().find((e) => e.k === 'mono-show');
    }
    assert.ok(event, 'op69 mono-show emitted');
    assert.equal(event.win, 0);
    assert.deepEqual(event.params, [40, 10]);
    let age = 1;
    const advanceTo = (target) => {
      while (age < target) {
        loop.tick();
        age += 1;
      }
    };
    const expectFade = (target, expected, done) => {
      advanceTo(target);
      const state = loop.monoFadeState();
      assert.ok(state, 'mono fade state present');
      assert.deepEqual(snap(state.fade), expected);
      assert.equal(state.fade.done, done);
    };
    expectFade(1, [[0, 100]], false);
    expectFade(holdAge - 1, [[0, 100]], false);
    expectFade(holdAge, [[2, 100]], false);
    expectFade(outroAge, [[1, 90]], false);
    expectFade(hiddenAge, [[-1, 0]], true);
    advanceTo(hiddenAge + 1);
    assert.equal(loop.monoFadeState(), null);
  }
});
