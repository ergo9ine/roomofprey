// FreeType 2 metrics registry + greedy char wrap for render/typography.js.
// Global metric state is always cleared in afterEach so it never leaks
// into the ctx.measureText fallback tests (boost parity typo suite).
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP5_FONT_SLOTS,
  getRop5FontMetrics,
  measureRop5CharWidth,
  measureRop5Text,
  paintRop5TextBlock,
  resolveRop5MetricsSlot,
  setRop5FontMetrics,
  wrapRop5TextLines,
} from '../../../src/packs/rop5/render/typography.js';
import { ROP5_FONT_METRICS } from '../../../src/packs/rop5/render/font-metrics.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const BIG = ROP5_FONT_SLOTS.slot0.big;

function loadFixtureTextOp(name) {
  const fixture = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop5-parity-ui', `${name}.json`), 'utf8',
  ));
  const op = fixture.frames[0].ops.find((entry) => entry.kind === 'text');
  assert.ok(op, `${name} text op`);
  return op;
}

function installMetrics() {
  setRop5FontMetrics(ROP5_FONT_METRICS);
  return ROP5_FONT_METRICS;
}

afterEach(() => {
  setRop5FontMetrics(null);
  assert.equal(getRop5FontMetrics(), null);
});

test('freetype typography 1: setRop5FontMetrics validation and null fallback restore', () => {
  try {
    assert.equal(setRop5FontMetrics(null), null);
    assert.equal(getRop5FontMetrics(), null);
    assert.equal(setRop5FontMetrics(undefined), null);
    assert.equal(getRop5FontMetrics(), null);

    const metrics = ROP5_FONT_METRICS;
    assert.equal(metrics.format, 'rop5-font-metrics-v1');
    assert.equal(setRop5FontMetrics(metrics), metrics);
    assert.equal(getRop5FontMetrics(), metrics);

    const invalid = [
      {},
      { format: 'rop5-font-metrics-v1' },
      { format: 'wrong', slots: {} },
      { format: 'rop5-font-metrics-v1', slots: null },
      { format: 'rop5-font-metrics-v1', slots: 'slots' },
      'metrics',
      42,
      [],
    ];
    for (const bad of invalid) {
      assert.throws(
        () => setRop5FontMetrics(bad),
        { name: 'TypeError', message: /rop5-font-metrics-v1/ },
        JSON.stringify(bad),
      );
    }
    assert.equal(getRop5FontMetrics(), metrics, 'rejected install leaves active metrics intact');

    assert.equal(setRop5FontMetrics(null), null);
    assert.equal(getRop5FontMetrics(), null);
    assert.equal(measureRop5CharWidth('회', BIG), null, 'no metrics -> null char width');
    assert.equal(measureRop5Text(null, 'abc', BIG), 0, 'no metrics + no ctx -> 0');
    const mock = { measureText: (text) => ({ width: Array.from(String(text)).length * 10 }) };
    assert.equal(
      measureRop5Text(mock, 'abc', { size: 10, letterSpace: 0 }), 30,
      'fallback ctx.measureText path restored',
    );
  } finally {
    setRop5FontMetrics(null);
  }
});

test('freetype typography 2: resolve slot + per-char FreeType advances', () => {
  try {
    const metrics = installMetrics();
    const big = resolveRop5MetricsSlot(BIG);
    assert.equal(big.slotKey, 'slot0_big');
    assert.equal(big.slot, metrics.slots.slot0_big);
    assert.equal(big.scale, 1);
    assert.equal(resolveRop5MetricsSlot(ROP5_FONT_SLOTS.slot0.small).slotKey, 'slot0_small');
    assert.equal(resolveRop5MetricsSlot(ROP5_FONT_SLOTS.slot1).slotKey, 'slot1');
    assert.equal(resolveRop5MetricsSlot({ id: '1', size: 38 }).slotKey, 'slot1');
    assert.equal(resolveRop5MetricsSlot({ family: 'NanumGothic', size: 20 }).slotKey, 'slot1');
    const scaled = resolveRop5MetricsSlot({ size: 76, family: 'RoP5Yba' });
    assert.equal(scaled.slotKey, 'slot0_big');
    assert.equal(scaled.scale, 2);
    assert.equal(resolveRop5MetricsSlot(BIG, null), null);
    assert.equal(resolveRop5MetricsSlot(BIG, { slots: {} }), null);

    assert.equal(measureRop5CharWidth('회', BIG), 32);
    assert.equal(measureRop5CharWidth('회', ROP5_FONT_SLOTS.slot0.small), 23);
    assert.equal(measureRop5CharWidth('회', ROP5_FONT_SLOTS.slot1), 19, 'slot1 hangulDefault (overrides empty)');
    assert.equal(measureRop5CharWidth('a', BIG), 19, 'ascii slot0_big');
    assert.equal(measureRop5CharWidth(' ', BIG), 11);
    assert.equal(measureRop5CharWidth('?', BIG), 20);
    assert.equal(measureRop5CharWidth('é', BIG), 20, "unknown cp falls back to '?' advance");
    assert.equal(measureRop5CharWidth('a', { size: 76, family: 'RoP5Yba' }), 38, 'scale 2 advance');

    setRop5FontMetrics({ format: 'rop5-font-metrics-v1', slots: {} });
    assert.equal(resolveRop5MetricsSlot(BIG), null, 'resolved slot absent -> null');
    assert.equal(measureRop5CharWidth('회', BIG), null);
  } finally {
    setRop5FontMetrics(null);
  }
});

test('freetype typography 3: episode_intro_startup greedy wrap at 645px without ctx', () => {
  try {
    installMetrics();
    const text = '태권도장 사범으로 일하던 양시백.\n앞이 보이지 않는 위기에 처한 그 앞에 뜻밖의 해결책이 나타난다.';
    const expected = [
      '태권도장 사범으로 일하던 양시백.',
      '앞이 보이지 않는 위기에 처한 그 앞에 뜻밖',
      '의 해결책이 나타난다.',
    ];
    const fixtureOp = loadFixtureTextOp('episode_intro_startup');
    assert.equal(fixtureOp.text, text);
    assert.deepEqual(fixtureOp.wrappedLines, expected);
    assert.equal(fixtureOp.clip[2], 645);
    assert.equal(fixtureOp.box[2], 645);

    assert.deepEqual(wrapRop5TextLines(null, text, 645, BIG), expected);
    assert.deepEqual(wrapRop5TextLines({}, text, 645, BIG), expected);
    assert.deepEqual(
      expected.map((line) => measureRop5Text(null, line, BIG)), [495, 634, 315],
      'exact FreeType widths (slot0_big, letterSpace 1 per gap)',
    );
    assert.equal(measureRop5Text(null, `${expected[1]}의`, BIG), 666, 'next char overflows 645');
    assert.ok(measureRop5Text(null, `${expected[1]}의`, BIG) > 645);

    let calls = 0;
    const throwingCtx = {
      measureText() { calls += 1; throw new Error('measureText must not be called'); },
    };
    assert.equal(measureRop5Text(throwingCtx, expected[1], BIG), 634);
    assert.equal(calls, 0, 'FreeType path never calls ctx.measureText');
  } finally {
    setRop5FontMetrics(null);
  }
});

test('freetype typography 4: ingame_talk_s_02 greedy wrap (clip 832 is panel, wrap width 782)', () => {
  try {
    installMetrics();
    const op = loadFixtureTextOp('ingame_talk_s_02');
    assert.equal(op.clip[2], 832);
    assert.deepEqual(op.wrappedLines, [
      '이것은 자동 줄바꿈 테스트를 위한 강조 텍스트 포함 ',
      '긴 한국어 문장입니다.',
    ]);

    // Honest width investigation: clip[2] (832) is the TalkS panel width,
    // not the wrap width. Native print box = panel.w - ROP5_PRINT_MARGIN.S
    // (50) = 782 (dialogue.js printTextBox('S','big'); form-paint.js uses
    // the same 960 - 128 - 50). At 832 the next syllable fits (823px), so
    // the fixture lines cannot be produced from 832. At 782 line 1 without
    // its trailing space is 779px; the trailing space accumulates unchecked
    // (CalculateLine @0x198368) to 791px and '긴' (823px total) overflows.
    const wrapW = op.clip[2] - 50;
    assert.equal(wrapW, 782);
    const [line1, line2] = op.wrappedLines;
    assert.equal(measureRop5Text(null, line1, BIG), 791);
    assert.equal(measureRop5Text(null, line1.slice(0, -1), BIG), 779);
    assert.equal(measureRop5Text(null, `${line1}긴`, BIG), 823);
    assert.ok(measureRop5Text(null, `${line1}긴`, BIG) > wrapW);
    assert.equal(measureRop5Text(null, line2, BIG), 320);

    assert.deepEqual(wrapRop5TextLines(null, op.text, wrapW, BIG), op.wrappedLines);
    assert.deepEqual(wrapRop5TextLines(null, op.text, wrapW, BIG), [
      '이것은 자동 줄바꿈 테스트를 위한 강조 텍스트 포함 ',
      '긴 한국어 문장입니다.',
    ]);
    // At the raw clip width the greedy break is genuinely later; pin that
    // actual result instead of fudging 832 into the native wrap width.
    assert.deepEqual(wrapRop5TextLines(null, op.text, op.clip[2], BIG), [
      '이것은 자동 줄바꿈 테스트를 위한 강조 텍스트 포함 긴 ',
      '한국어 문장입니다.',
    ]);
  } finally {
    setRop5FontMetrics(null);
  }
});

test('freetype typography 5: paintRop5TextBlock highlight run without measureText', () => {
  try {
    installMetrics();
    const texts = [];
    const strokes = [];
    // Deliberately no measureText: FreeType widths must drive x-offsets.
    const ctx = {
      fillStyle: '',
      strokeStyle: '',
      font: '',
      textBaseline: '',
      globalAlpha: 1,
      save() {},
      restore() {},
      fillText(text, x, y) {
        texts.push({
          text: String(text), x, y, style: this.fillStyle, font: this.font, args: arguments.length,
        });
      },
      strokeText(text, x, y) {
        strokes.push({ text: String(text), x, y, args: arguments.length });
      },
    };
    assert.equal(typeof ctx.measureText, 'undefined');
    const count = paintRop5TextBlock(ctx, {
      text: '가\u00076강조 텍스트\u000b나',
      font: BIG,
      x: 10, y: 20, w: 1000, h: 100, align: 'left', valign: 'top', clip: false,
    });
    assert.equal(count, 1);
    assert.deepEqual(texts.map((entry) => entry.text), ['가', '강조 텍스트', '나']);
    assert.deepEqual(texts.map((entry) => entry.style), ['#ffffff', '#f5a11d', '#ffffff']);
    // '가'=31 -> next x 10+31+1ls=42; '강조 텍스트'=177 -> 42+177+1=220.
    assert.deepEqual(texts.map((entry) => entry.x), [10, 42, 220]);
    assert.deepEqual(texts.map((entry) => entry.y), [60, 60, 60], 'y=20 + baselineOffset 40');
    for (const entry of texts) {
      assert.equal(entry.args, 3, 'fillText never receives a 4th maxW arg');
      assert.equal(entry.font, '38px "RoP5Yba", serif');
    }
    assert.deepEqual(strokes.map((entry) => entry.text), ['가', '강조 텍스트', '나']);
    assert.deepEqual(strokes.map((entry) => entry.x), [10, 42, 220]);
    for (const entry of strokes) assert.equal(entry.args, 3);
  } finally {
    setRop5FontMetrics(null);
  }
});

test('freetype typography 6: surrogate pairs, empty string and letterSpace arithmetic', () => {
  try {
    installMetrics();
    assert.equal(measureRop5Text(null, '', BIG), 0);
    assert.equal(measureRop5Text({}, '', BIG), 0);
    assert.equal(measureRop5CharWidth('', BIG), 0);
    assert.equal(measureRop5CharWidth('😀', BIG), 20, "surrogate pair counts once, '?' fallback");
    assert.equal(measureRop5Text(null, '😀', BIG), 20);
    assert.equal(measureRop5Text(null, '😀a', BIG), 40, '20 + 19 + 1 letterSpace for 2 code points');
    assert.equal(measureRop5Text(null, 'ab', BIG), 42, '19 + 22 + 1');
    assert.equal(measureRop5Text(null, 'ab', { ...BIG, letterSpace: 0 }), 41, 'explicit 0 wins over slot');
    assert.equal(measureRop5Text(null, 'ab', { ...BIG, letterSpace: 5 }), 46, 'explicit 5');
    assert.equal(
      measureRop5Text(null, 'ab', { size: 76, family: 'RoP5Yba' }), 84,
      'scale 2 advances (38+44) + slot letterSpace*scale (2); no explicit letterSpace',
    );
    assert.equal(measureRop5Text(null, '회', BIG), 32, 'single char: no letterSpace added');
  } finally {
    setRop5FontMetrics(null);
  }
});
