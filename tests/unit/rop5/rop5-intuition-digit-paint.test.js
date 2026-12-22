// Pack5 audit regression: SET_1183:9 intuition digits are native 20x27
// crops at an 18px advance. Counts 1..99 centre in the FULL 60px panel
// box; only overflow (>99, clamped `99+`) uses the narrowed 38px box.
// Native Form 18/19 (panelX=900): regular 12 at 912/930, overflow at
// 902/920 (y=79 on select3) with `+` at 939. Form 8 (panelX=885, y=107):
// regular 12 at 897/915, overflow at 887/905 with `+` at 924.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import { parseRoP5SpriteSet } from '../../../src/packs/rop5/render/sprite.js';
import { drawCflUiForm } from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import { centeredDigitX, drawIntuitionCount, intuitionDigitBox } from '../../../src/packs/rop5/ui/cfl-ui/bitmap-numbers.js';
import { createCflUiPopupForm } from '../../../src/packs/rop5/ui/cfl-ui/forms/popup-form.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const SURFACE = Object.freeze({ width: 960, height: 640 });
const STRIP = Object.freeze({ tag: '1183:9' });
const PLUS = Object.freeze({ tag: '1183:10' });

function blobBytes(kind, n) {
  return new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets5', 'blobs', kind, `1_${n}.bin`)));
}

/** Minimal recording ctx sufficient for a full Form 8 draw. */
function recordingCtx() {
  const draws = [];
  const noop = () => {};
  const ctx = {
    canvas: { width: 960, height: 640 },
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    globalAlpha: 1,
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    rotate: noop,
    setTransform: noop,
    beginPath: noop,
    rect: noop,
    clip: noop,
    fillRect: noop,
    strokeRect: noop,
    fillText: noop,
    strokeText: noop,
    measureText: (text) => ({ width: Array.from(String(text)).length * 9 }),
    drawImage: (...args) => draws.push(args),
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1 }),
  };
  return { ctx, draws };
}

/** Assets over the real sprite sets, with marked 1183:9/10 drawables. */
function makeAssets() {
  const cache = new Map();
  const spriteSet = (setNo) => {
    if (!cache.has(setNo)) {
      let wrapped;
      try {
        wrapped = parseRoP5SpriteSet(blobBytes('sprite.png', setNo), setNo, { allowTrailing: true });
      } catch {
        wrapped = { header: {}, links: [], frames: [], spriteDatas: [], datas: [] };
      }
      cache.set(setNo, wrapped);
    }
    return cache.get(setNo);
  };
  return {
    spriteSet,
    spriteImage: (setNo, idx) => ({ setNo, idx, w: 8, h: 8 }),
    imageSize: () => ({ w: 8, h: 8 }),
    measure: () => 8,
    imageAt(setNo, imgNo) {
      if (setNo === 1183 && imgNo === 9) return { drawable: STRIP, w: 200, h: 27 };
      if (setNo === 1183 && imgNo === 10) return { drawable: PLUS, w: 20, h: 27 };
      return { drawable: { setNo, idx: imgNo }, w: 8, h: 8 };
    },
  };
}

const ASSETS = makeAssets();
const digitDraws = (draws) => draws.filter((args) => args[0] === STRIP);
const plusDraws = (draws) => draws.filter((args) => args[0] === PLUS);

/** Assert a number op's box/rect/x/y/w/h/value/displayText geometry. */
function assertNumberTrace(trace, role, box, value, displayText) {
  const op = trace.find((entry) => entry.role === role);
  assert.ok(op, `number op ${role} present`);
  assert.deepEqual(op.box, box);
  assert.deepEqual(op.rect, { x: box[0], y: box[1], w: box[2], h: box[3] });
  assert.deepEqual([op.x, op.y, op.w, op.h], box);
  assert.equal(op.value, value);
  assert.equal(op.displayText, displayText);
}

/** Paint the Form 18/19 intuition lane directly at a sender rect. */
function paintBitmap(x, y, count) {
  const draws = [];
  const trace = [];
  drawIntuitionCount({
    ctx: { drawImage: (...args) => draws.push(args) },
    assets: ASSETS,
    sender: { rect: { x, y, w: 60, h: 27 } },
    form: { formId: y === 79 ? 19 : 18, surface: SURFACE },
    clip: [0, 0, 960, 640],
    traceSink: (op) => trace.push(op),
  }, { formId: y === 79 ? 19 : 18, rowCount: y === 79 ? 3 : 2 }, count);
  return { draws, trace };
}

/** Paint the full Form 8 popup tree and collect raw draws plus trace ops. */
function paintPopup(count) {
  const parsed = parseRoP5Form(blobBytes('gameui.png', 7), { formIndex: 7 });
  const adapter = createCflUiPopupForm(parsed, {
    surface: SURFACE,
    formId: 8,
    mode: 'yesno',
    popupType: 1,
    intuitionCount: count,
    bodyText: '이 실마리를 대입하시겠습니까?',
    yesLabel: '예',
    noLabel: '아니오',
  });
  const { ctx, draws } = recordingCtx();
  const trace = [];
  drawCflUiForm(ctx, adapter.form, ASSETS, { traceSink: (op) => trace.push(op) });
  return { draws, trace };
}

test('intuition-digit-paint: centeredDigitX floors the centred start', () => {
  // Overflow narrowed boxes.
  assert.equal(centeredDigitX(901, 38, 2, 18), 902, 'Form 18/19 overflow two-digit start');
  assert.equal(centeredDigitX(886, 38, 2, 18), 887, 'Form 8 overflow two-digit start');
  // Regular full 60px panels.
  assert.equal(centeredDigitX(900, 60, 1, 18), 921, 'Form 18/19 regular single digit');
  assert.equal(centeredDigitX(900, 60, 2, 18), 912, 'Form 18/19 regular two digits');
  assert.equal(centeredDigitX(885, 60, 1, 18), 906, 'Form 8 regular single digit');
  assert.equal(centeredDigitX(885, 60, 2, 18), 897, 'Form 8 regular two digits');
  assert.equal(centeredDigitX(10, 9, 1, 20), 4, 'Math.floor (not trunc) on a negative half');
});

test('intuition-digit-paint: intuitionDigitBox is full panel <=99, narrowed >99', () => {
  assert.deepEqual(intuitionDigitBox(900, 99, 99), [900, 99, 60, 27]);
  assert.deepEqual(intuitionDigitBox(900, 79, 5), [900, 79, 60, 27]);
  assert.deepEqual(intuitionDigitBox(900, 99, 100), [901, 99, 38, 27]);
  assert.deepEqual(intuitionDigitBox(885, 107, 12), [885, 107, 60, 27]);
  assert.deepEqual(intuitionDigitBox(885, 107, 109), [886, 107, 38, 27]);
});

test('intuition-digit-paint: Form 18 overflow (100/109) draws 902/920, plus 939, narrowed trace box', () => {
  for (const count of [100, 109]) {
    const { draws, trace } = paintBitmap(900, 99, count);
    assert.deepEqual(digitDraws(draws), [
      [STRIP, 180, 0, 20, 27, 902, 99, 20, 27],
      [STRIP, 180, 0, 20, 27, 920, 99, 20, 27],
    ], `count ${count} digits`);
    assert.deepEqual(plusDraws(draws), [[PLUS, 939, 99, 20, 27]]);
    const plusTrace = trace.find((op) => op.role === 'choice-intuition-plus');
    assert.deepEqual([plusTrace.x, plusTrace.y, plusTrace.w, plusTrace.h], [939, 99, 20, 27]);
    assertNumberTrace(trace, 'choice-intuition-count', [901, 99, 38, 27], 99, '99+');
  }
});

test('intuition-digit-paint: Form 19 (select3) 99+ raw draws at y=79', () => {
  const { draws, trace } = paintBitmap(900, 79, 109);
  assert.deepEqual(digitDraws(draws), [
    [STRIP, 180, 0, 20, 27, 902, 79, 20, 27],
    [STRIP, 180, 0, 20, 27, 920, 79, 20, 27],
  ]);
  assert.deepEqual(plusDraws(draws), [[PLUS, 939, 79, 20, 27]]);
  assertNumberTrace(trace, 'choice-intuition-count', [901, 79, 38, 27], 99, '99+');
});

test('intuition-digit-paint: Form 19 (select3) regular counts use the full panel at y=79', () => {
  const five = paintBitmap(900, 79, 5);
  assert.deepEqual(digitDraws(five.draws), [[STRIP, 100, 0, 20, 27, 921, 79, 20, 27]]);
  assert.deepEqual(plusDraws(five.draws), []);
  assertNumberTrace(five.trace, 'choice-intuition-count', [900, 79, 60, 27], 5, '5');
  const twelve = paintBitmap(900, 79, 12);
  assert.deepEqual(digitDraws(twelve.draws), [
    [STRIP, 20, 0, 20, 27, 912, 79, 20, 27],
    [STRIP, 40, 0, 20, 27, 930, 79, 20, 27],
  ]);
  assertNumberTrace(twelve.trace, 'choice-intuition-count', [900, 79, 60, 27], 12, '12');
});

test('intuition-digit-paint: Form 18 regular 1..99 use full panel, no plus', () => {
  const cases = [
    { count: 1, value: 1, display: '1', draws: [[STRIP, 20, 0, 20, 27, 921, 99, 20, 27]] },
    { count: 5, value: 5, display: '5', draws: [[STRIP, 100, 0, 20, 27, 921, 99, 20, 27]] },
    {
      count: 12, value: 12, display: '12',
      draws: [[STRIP, 20, 0, 20, 27, 912, 99, 20, 27], [STRIP, 40, 0, 20, 27, 930, 99, 20, 27]],
    },
    {
      count: 99, value: 99, display: '99',
      draws: [[STRIP, 180, 0, 20, 27, 912, 99, 20, 27], [STRIP, 180, 0, 20, 27, 930, 99, 20, 27]],
    },
  ];
  for (const entry of cases) {
    const { draws, trace } = paintBitmap(900, 99, entry.count);
    assert.deepEqual(digitDraws(draws), entry.draws, `count ${entry.count} raw draws`);
    assert.deepEqual(plusDraws(draws), [], `count ${entry.count} paints no plus`);
    assert.ok(!trace.some((op) => op.role === 'choice-intuition-plus'), `count ${entry.count} traces no plus`);
    assertNumberTrace(trace, 'choice-intuition-count', [900, 99, 60, 27], entry.value, entry.display);
  }
});

test('intuition-digit-paint: count 0 paints and traces no number (Form 18 lane)', () => {
  const { draws, trace } = paintBitmap(900, 99, 0);
  assert.deepEqual(draws, []);
  assert.deepEqual(trace, []);
});

test('intuition-digit-paint: Form 8 overflow (100/109) draws 887/905, plus 924, narrowed trace box', () => {
  for (const count of [100, 109]) {
    const { draws, trace } = paintPopup(count);
    assert.deepEqual(digitDraws(draws), [
      [STRIP, 180, 0, 20, 27, 887, 107, 20, 27],
      [STRIP, 180, 0, 20, 27, 905, 107, 20, 27],
    ], `count ${count} digits`);
    assert.deepEqual(plusDraws(draws), [[PLUS, 924, 107, 20, 27]]);
    const plusTrace = trace.find((op) => op.role === 'intuition-plus');
    assert.deepEqual([plusTrace.x, plusTrace.y, plusTrace.w, plusTrace.h], [924, 107, 20, 27]);
    assertNumberTrace(trace, 'intuition-count', [886, 107, 38, 27], 99, '99+');
  }
});

test('intuition-digit-paint: Form 8 regular 1..99 use full panel, no plus', () => {
  const cases = [
    { count: 1, value: 1, display: '1', draws: [[STRIP, 20, 0, 20, 27, 906, 107, 20, 27]] },
    { count: 5, value: 5, display: '5', draws: [[STRIP, 100, 0, 20, 27, 906, 107, 20, 27]] },
    {
      count: 12, value: 12, display: '12',
      draws: [[STRIP, 20, 0, 20, 27, 897, 107, 20, 27], [STRIP, 40, 0, 20, 27, 915, 107, 20, 27]],
    },
    {
      count: 99, value: 99, display: '99',
      draws: [[STRIP, 180, 0, 20, 27, 897, 107, 20, 27], [STRIP, 180, 0, 20, 27, 915, 107, 20, 27]],
    },
  ];
  for (const entry of cases) {
    const { draws, trace } = paintPopup(entry.count);
    assert.deepEqual(digitDraws(draws), entry.draws, `count ${entry.count} raw draws`);
    assert.deepEqual(plusDraws(draws), [], `count ${entry.count} paints no plus`);
    assert.ok(!trace.some((op) => op.role === 'intuition-plus'), `count ${entry.count} traces no plus`);
    assertNumberTrace(trace, 'intuition-count', [885, 107, 60, 27], entry.value, entry.display);
  }
});

test('intuition-digit-paint: count 0 paints and traces no number (Form 8)', () => {
  const { draws, trace } = paintPopup(0);
  assert.deepEqual(digitDraws(draws), []);
  assert.deepEqual(plusDraws(draws), []);
  assert.ok(!trace.some((op) => op.role === 'intuition-count'));
  assert.ok(!trace.some((op) => op.role === 'intuition-plus'));
});
