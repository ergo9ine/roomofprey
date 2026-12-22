// @ts-check
/**
 * Regression tests for actual Extra Canvas digit painting (`drawImage` args).
 * Trace/`number` ops are asserted unchanged where the native paint differs.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import { drawCflUiForm } from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import { createCflUiExtraForm } from '../../../src/packs/rop5/ui/cfl-ui/forms/extra-form.js';
import { ROP5_FONT_METRICS } from '../../../src/packs/rop5/render/font-metrics.js';
import { setRop5FontMetrics } from '../../../src/packs/rop5/render/typography.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const SURFACE = Object.freeze({ width: 960, height: 640 });

/** @param {number} formId @returns {any} parsed real shipped form blob. */
function realParsedForm(formId) {
  const bytes = new Uint8Array(fs.readFileSync(path.join(
    ROOT, 'public', 'assets5', 'blobs', 'gameui.png', `1_${formId - 1}.bin`,
  )));
  return parseRoP5Form(bytes, { formIndex: formId - 1 });
}

const PARSED_48 = realParsedForm(48);
const PARSED_49 = realParsedForm(49);
const PARSED_51 = realParsedForm(51);
const STRIP_SIZES = new Map([
  ['32:1', [110, 16]], ['507:13', [110, 21]], ['507:14', [11, 21]],
  ['23:15', [110, 15]], ['23:17', [170, 22]], ['23:18', [170, 22]],
]);

/** @returns {any} fake assets with tagged digit strips of native strip sizes. */
function fakeAssets() {
  return {
    spriteSet: () => ({
      frames: [{ parts: [{ image: 0, dx: 0, dy: 0, link: 0, flip: 0 }], linkIdx: 0 }],
      links: [{ flags: 0, index: 0 }],
      spriteDatas: Array.from({ length: 512 }, () => ({
        cuts: [{ frame: 0, dx: 0, dy: 0, duration: 0, link: 0 }], cutCount: 1,
      })),
      datas: null,
    }),
    spriteImage: (setNo, idx) => ({ setNo, idx, width: 8, height: 8 }),
    imageAt: (setNo, imgNo) => {
      const tag = `${setNo}:${imgNo}`;
      const [w, h] = STRIP_SIZES.get(tag) ?? [10, 12];
      return { drawable: { tag, width: w, height: h }, w, h };
    },
  };
}

/** @returns {{ ctx: any, events: any[] }} recording context capturing every canvas call. */
function recordingCtx() {
  const events = [];
  const noop = () => {};
  const record = (/** @type {string} */ type) => (.../** @type {any[]} */ args) => {
    events.push({ type, args });
  };
  const ctx = {
    canvas: { width: 960, height: 640 }, fillStyle: '', strokeStyle: '', lineWidth: 1,
    font: '', textAlign: '', textBaseline: '', globalAlpha: 1,
    save: record('save'), restore: record('restore'), beginPath: record('beginPath'),
    rect: record('rect'), clip: record('clip'), drawImage: record('drawImage'),
    translate: noop, scale: noop, rotate: noop, setTransform: noop, moveTo: noop,
    lineTo: noop, closePath: noop, fill: noop, stroke: noop, arc: noop, fillRect: record('fillRect'),
    fillText: record('fillText'), strokeText: noop,
    measureText: (/** @type {any} */ text) => ({ width: Array.from(String(text)).length * 9 }),
    createLinearGradient: () => ({ addColorStop: noop }),
  };
  return { ctx, events };
}

/** @param {any} form @returns {{ events: any[], ops: any[] }} one full draw. */
function render(form) {
  const rec = recordingCtx();
  const opsAttr = /** @type {any[]} */ ([]);
  try {
    setRop5FontMetrics(ROP5_FONT_METRICS);
    drawCflUiForm(rec.ctx, form, fakeAssets(), { traceSink: (/** @type {any} */ op) => opsAttr.push(op) });
  } finally {
    setRop5FontMetrics(null);
  }
  return { events: rec.events, ops: opsAttr };
}

/**
 * Digit-strip `drawImage` args (without drawable) for one tag at one Y.
 * @param {any[]} events @param {string} tag @param {number} y @returns {any[][]}
 */
function digitArgs(events, tag, y) {
  return events
    .filter((e) => e.type === 'drawImage' && e.args[0]?.tag === tag && e.args.length >= 9 && e.args[6] === y)
    .map((e) => e.args.slice(1));
}

test('extra digit paint: Form 49 rows are 17x22/advance13 centered, bottom halves center in clips', () => {
  const extra = createCflUiExtraForm(PARSED_49, {
    surface: SURFACE, formId: 49, unlocked: 2, total: 55,
    items: [
      { title: '열린 항목', unlocked: true },
      { title: '잠긴 항목', unlocked: false },
    ],
  });
  const { events, ops } = render(extra.form);
  assert.deepEqual(digitArgs(events, '23:17', 156), [
    [0, 0, 17, 22, 492, 156, 17, 22],
    [17, 0, 17, 22, 505, 156, 17, 22],
  ], 'unlocked row 01 centered in 40x70 box at 485,132');
  assert.deepEqual(digitArgs(events, '23:18', 228), [
    [0, 0, 17, 22, 492, 228, 17, 22],
    [34, 0, 17, 22, 505, 228, 17, 22],
  ], 'locked row 02 uses SET23:18 at the next row');
  assert.deepEqual(digitArgs(events, '23:17', 608), [
    [0, 0, 17, 22, 879, 608, 17, 22],
    [34, 0, 17, 22, 892, 608, 17, 22],
    [85, 0, 17, 22, 926, 608, 17, 22],
    [85, 0, 17, 22, 939, 608, 17, 22],
  ], 'bottom 02 and 55 are minimum two digits centered in their clips at y608');
  assert.equal(events.some((e) => e.type === 'drawImage' && e.args[6] === 609), false, 'no digits at old y609');
  const left = ops.find((op) => op.role === 'listUnlocked');
  const right = ops.find((op) => op.role === 'listTotal');
  assert.deepEqual(
    [left?.box, left?.clip, left?.value, left?.digits, left?.leadingZero],
    [[880, 616, 34, 22], [875, 608, 34, 22], 2, 2, false],
    'listUnlocked summary op preserved',
  );
  assert.deepEqual(
    [right?.box, right?.clip, right?.value, right?.digits, right?.leadingZero],
    [[927, 616, 34, 22], [922, 608, 34, 22], 55, 2, false],
    'listTotal summary op preserved',
  );
});

test('extra digit paint: Form 51 row/folder centering and clipped 113 bottom total', () => {
  const extra = createCflUiExtraForm(PARSED_51, {
    surface: SURFACE, formId: 51, unlocked: 0, total: 113,
    items: Array.from({ length: 113 }, (_, i) => ({ id: i, title: `아트 ${i + 1}`, unlocked: false })),
  });
  const { events, ops } = render(extra.form);
  assert.deepEqual(digitArgs(events, '23:18', 156), [
    [0, 0, 17, 22, 422, 156, 17, 22],
    [17, 0, 17, 22, 435, 156, 17, 22],
  ], 'artwork row 01 centered in 40-wide box at 415');
  assert.deepEqual(digitArgs(events, '23:15', 228), [
    [0, 0, 11, 15, 221, 228, 11, 15],
    [0, 0, 11, 15, 231, 228, 11, 15],
    [22, 0, 11, 15, 254, 228, 11, 15],
    [77, 0, 11, 15, 264, 228, 11, 15],
  ], 'folder 00/27 glyphs 11x15 step10 centered at 221/254');
  assert.deepEqual(digitArgs(events, '23:17', 608), [
    [0, 0, 17, 22, 879, 608, 17, 22],
    [0, 0, 17, 22, 892, 608, 17, 22],
    [17, 0, 17, 22, 919, 608, 17, 22],
    [17, 0, 17, 22, 932, 608, 17, 22],
    [51, 0, 17, 22, 945, 608, 17, 22],
  ], 'bottom 00/113 centered in wide clip (113 not trimmed)');
  const drawIdx = events.findIndex((e) => e.type === 'drawImage' && e.args[0]?.tag === '23:17'
    && e.args[5] === 919 && e.args[6] === 608);
  assert.ok(drawIdx > 3, 'first 113 digit recorded');
  assert.deepEqual(events.slice(drawIdx - 4, drawIdx + 4).map((e) => e.type), [
    'save', 'beginPath', 'rect', 'clip', 'drawImage', 'drawImage', 'drawImage', 'restore',
  ], '113 draws are scoped by save/beginPath/rect/clip/restore');
  assert.deepEqual(events[drawIdx - 2].args, [922, 608, 34, 22], 'scoped clip is the right counter clip');
  assert.deepEqual(events.slice(drawIdx, drawIdx + 3).map((e) => e.args[5]), [919, 932, 945]);
  const total = ops.find((op) => op.role === 'listTotal');
  assert.deepEqual(
    [total?.box, total?.clip, total?.value, total?.digits, total?.leadingZero],
    [[927, 616, 34, 22], [922, 608, 34, 22], 113, 2, false],
    'listTotal summary op preserved for 113',
  );
});

test('extra digit paint: Form 48 badges center with step9 and SET507 counters stay intact', () => {
  const extra = createCflUiExtraForm(PARSED_48, {
    surface: SURFACE, formId: 48, unlocked: 8, total: 254,
  });
  const { events, ops } = render(extra.form);
  assert.deepEqual(digitArgs(events, '32:1', 234), [
    [22, 0, 11, 16, 318, 234, 11, 16],
    [22, 0, 11, 16, 491, 234, 11, 16],
    [22, 0, 11, 16, 668, 234, 11, 16],
    [22, 0, 11, 16, 835, 234, 11, 16],
  ], '1-digit badges glyph11x16 centered inside 11-wide panels (step9)');
  assert.deepEqual(digitArgs(events, '507:13', 411).slice(0, 4), [
    [0, 0, 11, 21, 252, 411, 11, 21],
    [22, 0, 11, 21, 263, 411, 11, 21],
    [55, 0, 11, 21, 285, 411, 11, 21],
    [55, 0, 11, 21, 296, 411, 11, 21],
  ], 'SET507 cat0 02/55 painting unchanged (11x21 step11)');
  const badge = ops.find((op) => op.kind === 'number' && op.setNo === 32);
  assert.deepEqual([badge?.box, badge?.clip], [[328, 243, 11, 16], [317, 234, 11, 16]], 'badge summary op preserved');
});
