// Boost Waves 1-4A.6 Pack 5 parity pins: native APK typography + staged font CSS,
// effdelay/cutscene/subtitle/HUD timing and dirty flags, VM effsprite ops, and
// router/form-paint/popup/investigation painter contracts.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP5_FONT_SLOTS,
  ensureRop5FontsLoaded,
  formatRop5CssFont,
  measureRop5Text,
  paintRop5TextBlock,
  rop5BaselineOffset,
  rop5FontSlot,
  rop5QuoteFontFamily,
  wrapRop5TextLines,
} from '../../../src/packs/rop5/render/typography.js';
import {
  ROP5_TITLE_FONTS,
  rop5ApplyFixedEff,
  rop5ClearEffOnDelay,
  rop5CreateEffState,
  rop5DecodeScript,
  rop5DeleteEffSlots,
  rop5EffDelayReady,
  rop5EffViewSprites,
  rop5StepOneEffSlot,
} from '../../../src/packs/rop5/host/boot.js';
import { rop5PlayResolveParks } from '../../../src/packs/rop5/host/boot-play-parks.js';
import {
  rop5PlayApplyEvent,
  rop5PlayWithholdOrRefuse,
} from '../../../src/packs/rop5/host/boot-play-events.js';
import { rop5PlayHudMenuButLive } from '../../../src/packs/rop5/host/boot-play-input.js';
import { createRoP5Session } from '../../../src/packs/rop5/core/vm.js';
import {
  createRoP5SubsView,
  roP5SubsRevealCount,
  roP5SubsSetQuestion,
  rop5SubsChangeFilmMot,
} from '../../../src/packs/rop5/ui/inquiry.js';
import {
  OPTION_WIRING,
  POPUP_WIRING,
  ROP5_EXTRA_CATEGORY,
  ROUTE_WIRING,
  buildRoP5ExtraState,
  createOptionState,
  createRoP5ExtraView,
  rop5ExtraRows,
  routeButtonPress,
} from '../../../src/packs/rop5/ui/screens.js';
import { createRoP5FormRouter } from '../../../src/packs/rop5/ui/router.js';
import {
  ROP5_FORM_HYDRATION,
  ROP5_FORM_REQUIRED_SETS,
} from '../../../src/packs/rop5/render/form-paint.js';
import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import { CFL_UI_EVENT, drawCflUiForm } from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import {
  createCflUiExtraForm,
  createCflUiPopupForm,
} from '../../../src/packs/rop5/ui/cfl-ui/forms/index.js';
import {
  createCflUiInquiryForm,
  createCflUiInsightForm,
  createCflUiSubsForm,
} from '../../../src/packs/rop5/ui/cfl-ui/ingame/index.js';
import {
  getRoP5SubsAns,
  getRoP5SubsClue,
  parseRoP5Tables,
} from '../../../src/packs/rop5/core/tables.js';
import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SURFACE = Object.freeze({ width: 960, height: 640 });

let tablesCache = null;
function rop5TablesFixture() {
  if (!tablesCache) {
    const bytes = new Uint8Array(fs.readFileSync(
      path.join(ROOT, 'public', 'assets5', 'blobs', 'xlsx.png', 'container.bin'),
    ));
    tablesCache = parseRoP5Tables(bytes);
  }
  return tablesCache;
}

let scriptCache = null;
function rop5ScriptFixture() {
  if (!scriptCache) {
    const bytes = new Uint8Array(fs.readFileSync(
      path.join(ROOT, 'public', 'assets5', 'blobs', 'script000.png', 'container.bin'),
    ));
    scriptCache = rop5DecodeScript(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  }
  return scriptCache;
}

function makeCtx({ charWidth = 9, withLetterSpacing = false } = {}) {
  const noop = () => {};
  const fills = [];
  const texts = [];
  const strokeTexts = [];
  const rects = [];
  const draws = [];
  let clips = 0;
  let saves = 0;
  let restores = 0;
  const ctx = {
    canvas: { width: 960, height: 640 },
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textBaseline: '',
    globalAlpha: 1,
    save() { saves += 1; },
    restore() { restores += 1; },
    translate: noop,
    scale: noop,
    rotate: noop,
    setTransform: noop,
    beginPath: noop,
    rect(x, y, w, h) { rects.push({ x, y, w, h }); },
    clip() { clips += 1; },
    moveTo: noop,
    lineTo: noop,
    closePath: noop,
    fill: noop,
    stroke: noop,
    arc: noop,
    fillRect(x, y, w, h) { fills.push({ x, y, w, h, style: this.fillStyle }); },
    strokeRect(x, y, w, h) {
      strokeTexts.push({ kind: 'rect', x, y, w, h, style: this.strokeStyle, lineWidth: this.lineWidth });
    },
    fillText(text, x, y) {
      texts.push({
        text: String(text), x, y, style: this.fillStyle, font: this.font,
        baseline: this.textBaseline, args: arguments.length,
      });
    },
    strokeText(text, x, y) {
      strokeTexts.push({
        kind: 'text', text: String(text), x, y, style: this.strokeStyle,
        font: this.font, lineWidth: this.lineWidth, args: arguments.length,
      });
    },
    measureText(text) { return { width: Array.from(String(text)).length * charWidth }; },
    drawImage(...args) { draws.push(args); },
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1 }),
    createLinearGradient: () => ({ addColorStop: noop }),
  };
  if (withLetterSpacing) ctx.letterSpacing = '0px';
  return {
    ctx, fills, texts, strokeTexts, rects, draws,
    clipCount: () => clips,
    saveCount: () => saves,
    restoreCount: () => restores,
  };
}

function makeRecordingAssets(seen) {
  return {
    spriteSet(setNo) {
      seen.push({ type: 'spriteSet', setNo });
      const makeData = (dataIdx) => {
        const cuts = new Proxy(
          Array.from({ length: 12 }, () => ({ frame: 0, dx: 0, dy: 0, link: 0 })),
          {
            get(target, prop, receiver) {
              if (typeof prop === 'string' && /^\d+$/.test(prop)) {
                seen.push({ type: 'cut', setNo, dataIdx, cutIdx: Number(prop) });
              }
              return Reflect.get(target, prop, receiver);
            },
          },
        );
        return { cuts };
      };
      const datas = new Proxy(
        Array.from({ length: 512 }, (_, i) => makeData(i)),
        {
          get(target, prop, receiver) {
            if (typeof prop === 'string' && /^\d+$/.test(prop)) {
              seen.push({ type: 'data', setNo, dataIdx: Number(prop) });
            }
            return Reflect.get(target, prop, receiver);
          },
        },
      );
      return {
        frames: [{ parts: [{ image: 0, dx: 0, dy: 0, link: 0, flip: 0 }], linkIdx: 0 }],
        links: [{ flags: 0 }],
        spriteDatas: datas,
        datas,
      };
    },
    spriteImage: (setNo, idx) => ({ setNo, idx }),
    imageSize: () => ({ w: 8, h: 8 }),
    imageAt: () => null,
    requestSet(setNo) { seen.push({ type: 'requestSet', setNo }); },
    measure: () => 8,
  };
}

function seenData(seen, setNo) {
  return seen
    .filter((entry) => entry.type === 'data' && entry.setNo === setNo)
    .map((entry) => entry.dataIdx);
}

function seenCuts(seen, setNo) {
  return seen
    .filter((entry) => entry.type === 'cut' && entry.setNo === setNo)
    .map((entry) => [entry.dataIdx, entry.cutIdx]);
}

/* ------------------------------- typography ------------------------------- */

test('boost parity typography: canonical native font slot table and CSS builders', () => {
  assert.deepEqual(ROP5_FONT_SLOTS.slot0.big, {
    id: 0, family: 'RoP5Yba', cssFamily: '"RoP5Yba", serif',
    size: 38, height: 50, baselineOffset: 40, letterSpace: 1, lineHeight: 0,
  });
  assert.deepEqual(ROP5_FONT_SLOTS.slot0.small, {
    id: 0, family: 'RoP5Yba', cssFamily: '"RoP5Yba", serif',
    size: 28, height: 36, baselineOffset: 29, letterSpace: 1, lineHeight: 0,
  });
  assert.deepEqual(ROP5_FONT_SLOTS.slot1, {
    id: 1, family: 'RoP5NanumGothic', cssFamily: '"RoP5NanumGothic", sans-serif',
    size: 20, height: 24, baselineOffset: 19, letterSpace: 0, lineHeight: 0,
  });
  assert.ok(Object.isFrozen(ROP5_FONT_SLOTS));
  for (const spec of [ROP5_FONT_SLOTS.slot0.big, ROP5_FONT_SLOTS.slot0.small, ROP5_FONT_SLOTS.slot1]) {
    assert.ok(Object.isFrozen(spec));
  }
  assert.equal(rop5FontSlot(0), ROP5_FONT_SLOTS.slot0.big);
  assert.equal(rop5FontSlot('0', true), ROP5_FONT_SLOTS.slot0.small);
  assert.equal(rop5FontSlot(1, true), ROP5_FONT_SLOTS.slot1);
  assert.equal(rop5FontSlot('slot1'), ROP5_FONT_SLOTS.slot1);
  assert.equal(rop5FontSlot('slot-1'), ROP5_FONT_SLOTS.slot1);
});

test('boost parity typography: baseline offsets, family quoting, crisp CSS formatting', () => {
  assert.equal(rop5BaselineOffset(ROP5_FONT_SLOTS.slot0.big), 40);
  assert.equal(rop5BaselineOffset({ family: 'RoP5Yba', size: 30 }), 32);
  assert.equal(rop5BaselineOffset({ family: 'RoP5NanumGothic', size: 20 }), 19);
  assert.equal(
    rop5BaselineOffset({ family: 'RoP5NanumGothic', size: 20, baselineOffset: 18 }),
    18,
    'explicit baselineOffset wins over family ratio',
  );
  assert.equal(rop5BaselineOffset({ family: 'Other', size: 20 }), 0);
  assert.equal(rop5BaselineOffset(null), 0);
  assert.equal(rop5QuoteFontFamily('RoP5Yba'), 'RoP5Yba');
  assert.equal(rop5QuoteFontFamily('RoP5Yba, serif'), 'RoP5Yba, serif');
  assert.equal(rop5QuoteFontFamily('Times New Roman, serif'), '"Times New Roman", serif');
  assert.equal(rop5QuoteFontFamily('A "weird" Face'), '"A \\"weird\\" Face"');
  assert.equal(rop5QuoteFontFamily('  '), 'sans-serif');
  assert.equal(rop5QuoteFontFamily(42), 'sans-serif');
  assert.equal(rop5QuoteFontFamily('"Already Quoted", monospace'), '"Already Quoted", monospace');
  assert.equal(formatRop5CssFont(ROP5_FONT_SLOTS.slot0.big), '38px "RoP5Yba", serif');
  assert.equal(formatRop5CssFont(ROP5_FONT_SLOTS.slot0.small), '28px "RoP5Yba", serif');
  assert.equal(formatRop5CssFont(ROP5_FONT_SLOTS.slot1), '20px "RoP5NanumGothic", sans-serif');
  assert.equal(formatRop5CssFont({ family: 'RoP5Yba', size: 38, bold: true }), '38px RoP5Yba');
  assert.equal(formatRop5CssFont({ family: 'RoP5NanumGothic', size: 20, bold: true }), '20px RoP5NanumGothic');
  assert.equal(
    formatRop5CssFont({ family: 'Times New Roman, serif', size: 12.4, bold: true }),
    'bold 12px "Times New Roman", serif',
  );
  assert.equal(formatRop5CssFont(null), '14px RoP5NanumGothic');
  assert.equal(
    formatRop5CssFont({ family: 'RoP5Yba', size: 20, cssFamily: '"RoP5Yba", serif' }),
    '20px "RoP5Yba", serif',
  );
});

test('boost parity typography: measureRop5Text spacing, codepoints, state restore', () => {
  let observed = null;
  const spaced = {
    font: 'old-font',
    letterSpacing: 'old-space',
    measureText(text) {
      observed = { text, font: this.font, spacing: this.letterSpacing };
      return { width: 15 };
    },
  };
  assert.equal(measureRop5Text(spaced, 'abc', ROP5_FONT_SLOTS.slot0.big), 15);
  assert.deepEqual(observed, {
    text: 'abc', font: '38px "RoP5Yba", serif', spacing: '1px',
  });
  assert.equal(spaced.font, 'old-font');
  assert.equal(spaced.letterSpacing, 'old-space');
  const plain = { measureText: () => ({ width: 0 }) };
  assert.equal(measureRop5Text(plain, '😀a', ROP5_FONT_SLOTS.slot0.big), 1, 'one code point boundary, 1px');
  assert.equal(measureRop5Text(plain, '😀a', ROP5_FONT_SLOTS.slot1), 0, 'slot1 letterSpace 0');
  assert.equal(measureRop5Text(null, 'abc', ROP5_FONT_SLOTS.slot1), 0);
  assert.equal(measureRop5Text({}, 'abc', ROP5_FONT_SLOTS.slot1), 0);
});

test('boost parity typography: wrapping and native tag painting never squash glyphs', () => {
  const ctx = { measureText: (text) => ({ width: Array.from(String(text)).length * 10 }) };
  assert.deepEqual(wrapRop5TextLines(ctx, 'abcdef', 20, { size: 10, letterSpace: 0 }), ['ab', 'cd', 'ef']);
  assert.deepEqual(wrapRop5TextLines(ctx, 'ab\ncd', 100, { size: 10, letterSpace: 0 }), ['ab', 'cd']);
  assert.deepEqual(wrapRop5TextLines(ctx, 'ab cd', 30, { size: 10, letterSpace: 0 }), ['ab ', 'cd']);
  assert.deepEqual(wrapRop5TextLines(ctx, '\x072ab\x0bc', 30, { size: 10, letterSpace: 0 }), ['abc']);

  const rec = makeCtx({ charWidth: 9, withLetterSpacing: true });
  const count = paintRop5TextBlock(rec.ctx, {
    text: 'A\x072B\x0bC', font: ROP5_FONT_SLOTS.slot0.big,
    x: 10, y: 20, w: 200, h: 60, align: 'left', valign: 'top',
  });
  assert.equal(count, 1);
  assert.equal(rec.texts.length, 3);
  assert.deepEqual(rec.texts.map((t) => t.text), ['A', 'B', 'C']);
  assert.deepEqual(rec.texts.map((t) => t.style), ['#ffffff', '#0f6edf', '#ffffff']);
  assert.deepEqual(rec.texts.map((t) => t.x), [10, 20, 30], '1px letterSpace runs between tag runs');
  for (const t of rec.texts) {
    assert.equal(t.args, 3, 'fillText still gets exactly 3 args (no 4th maxW)');
    assert.equal(t.font, '38px "RoP5Yba", serif');
    assert.equal(t.baseline, 'alphabetic');
    assert.equal(t.y, 60, 'drawY = lineTop + baselineOffset 40');
  }
  const strokes = rec.strokeTexts.filter((s) => s.kind === 'text');
  assert.equal(strokes.length, 3);
  for (const s of strokes) {
    assert.equal(s.args, 3);
    assert.equal(s.style, '#000000');
    assert.equal(s.lineWidth, 2);
    assert.equal(s.font, '38px "RoP5Yba", serif');
  }
  assert.equal(rec.ctx.lineJoin, 'round');
  assert.equal(rec.ctx.lineCap, 'round');
  assert.equal(rec.ctx.miterLimit, 2);
  assert.equal(rec.ctx.letterSpacing, '1px');
  assert.equal(rec.ctx.globalAlpha, 1);
  assert.deepEqual(rec.rects, [{ x: 8, y: 18, w: 204, h: 64 }]);
  assert.equal(rec.clipCount(), 1);

  const small = makeCtx({ charWidth: 10 });
  assert.equal(paintRop5TextBlock(small.ctx, {
    text: 'ab', font: ROP5_FONT_SLOTS.slot0.small,
    x: 0, y: 0, w: 100, h: 50,
    align: 'center', valign: 'middle', clip: false, outline: null,
  }), 1);
  assert.equal(small.texts.length, 1);
  assert.equal(small.texts[0].x, 39.5, 'centered width 21 (20 + 1px letterSpace)');
  assert.equal(small.texts[0].y, 36, 'middle totalH 36 -> startY 7 + baseline 29');
  assert.equal(small.texts[0].font, '28px "RoP5Yba", serif');
  assert.equal(small.strokeTexts.filter((s) => s.kind === 'text').length, 0, 'outline null suppresses stroke');
  assert.equal(small.rects.length, 0, 'clip false suppresses rect');
  assert.equal(small.clipCount(), 0);
  assert.equal(small.saveCount(), 1);
  assert.equal(small.restoreCount(), 1);

  const wrapped = makeCtx({ charWidth: 10 });
  const nanum = { family: 'RoP5NanumGothic', size: 10, height: 10, lineHeight: 0, letterSpace: 0 };
  assert.equal(paintRop5TextBlock(wrapped.ctx, {
    text: 'abcdef', font: nanum, x: 0, y: 0, w: 30, h: 100,
    wrap: true, maxLines: 1, clip: false, outline: null,
  }), 1);
  assert.deepEqual(wrapped.texts.map((t) => t.text), ['abc']);
  const wrappedAll = makeCtx({ charWidth: 10 });
  assert.equal(paintRop5TextBlock(wrappedAll.ctx, {
    text: 'abcdef', font: nanum, x: 0, y: 0, w: 30, h: 100,
    wrap: true, maxLines: 2, clip: false, outline: null,
  }), 2);
  assert.deepEqual(wrappedAll.texts.map((t) => t.text), ['abc', 'def']);
  assert.deepEqual(wrappedAll.texts.map((t) => t.y), [9, 19]);
  assert.equal(paintRop5TextBlock(wrappedAll.ctx, { text: null, font: nanum }), 0);
});

test('boost parity typography: font CSS and loader pin the staged TTF faces', async () => {
  const cssPath = path.join(ROOT, 'public', 'styles.css');
  const css = fs.readFileSync(cssPath, 'utf8');
  const blocks = [...css.matchAll(/@font-face\s*\{([\s\S]*?)\}/g)].map((m) => m[1]);
  const nanum = blocks.find((b) => /font-family:\s*"RoP5NanumGothic"/.test(b));
  const yba = blocks.find((b) => /font-family:\s*"RoP5Yba"/.test(b));
  assert.ok(nanum, 'RoP5NanumGothic @font-face');
  assert.ok(yba, 'RoP5Yba @font-face');
  assert.match(nanum, /src:\s*url\("assets5\/fonts\/NanumGothic\.ttf"\)\s*format\("truetype"\)/);
  assert.match(nanum, /font-weight:\s*400\s+700/);
  assert.match(nanum, /font-style:\s*normal/);
  assert.match(nanum, /font-display:\s*swap/);
  assert.match(yba, /src:\s*url\("assets5\/fonts\/yba\.ttf"\)\s*format\("truetype"\)/);
  assert.match(yba, /font-weight:\s*400/);
  assert.match(yba, /font-display:\s*swap/);
  for (const match of css.matchAll(/url\("([^"]+)"\)/g)) {
    const url = match[1];
    assert.ok(!url.startsWith('/'), `base-path-relative font URL: ${url}`);
    const disk = path.join(ROOT, 'public', url);
    assert.ok(fs.existsSync(disk), `font asset exists: ${url}`);
    assert.ok(fs.statSync(disk).size > 0, `font asset non-empty: ${url}`);
  }
  for (const font of ROP5_TITLE_FONTS) {
    const disk = path.join(ROOT, 'public', 'assets5', font.file);
    assert.ok(fs.existsSync(disk) && fs.statSync(disk).size > 0, `ROP5_TITLE_FONTS ${font.file}`);
  }
  const indexHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  assert.match(indexHtml, /<link rel="stylesheet" href="styles\.css">/);
  assert.ok(ROP5_FORM_HYDRATION[59].sprites.some((s) => s.set === 906 && s.data === 7));

  const faces = [];
  const added = [];
  const loaded = [];
  class FakeFontFace {
    constructor(family, source, descriptors) {
      this.family = family;
      this.source = source;
      this.descriptors = descriptors;
      faces.push(this);
    }
    async load() { return this; }
  }
  const fonts = {
    add(face) { added.push(face); },
    async load(font, text) { loaded.push([font, text]); return []; },
  };
  assert.deepEqual(
    await ensureRop5FontsLoaded('assets5///', { fonts }, { FontFace: FakeFontFace }),
    { ok: true },
  );
  assert.equal(faces.length, 3);
  assert.deepEqual(faces.map((f) => [f.family, f.source, f.descriptors]), [
    ['RoP5Yba', 'url("assets5/fonts/yba.ttf")', undefined],
    ['RoP5NanumGothic', 'url("assets5/fonts/NanumGothic.ttf")', { weight: '400', style: 'normal' }],
    ['RoP5NanumGothic', 'url("assets5/fonts/NanumGothic.ttf")', { weight: '700', style: 'normal' }],
  ]);
  assert.equal(added.length, 3);
  assert.deepEqual(loaded, [
    ['38px "RoP5Yba"', '회색도시'],
    ['20px "RoP5NanumGothic"', '회색도시'],
  ]);

  class FailingFace extends FakeFontFace {
    async load() { throw new Error('face-load-failed'); }
  }
  assert.deepEqual(
    await ensureRop5FontsLoaded('assets5', { fonts: { add() {}, async load() { return []; } } }, { FontFace: FailingFace }),
    { ok: false },
  );
  const failingFonts = { add() {}, async load() { throw new Error('fonts-load-failed'); } };
  assert.deepEqual(
    await ensureRop5FontsLoaded('assets5', { fonts: failingFonts }, { FontFace: FakeFontFace }),
    { ok: false },
  );
  assert.deepEqual(await ensureRop5FontsLoaded('assets5', null, {}), { ok: false });
});

/* ------------------------- eff / cutscene / timing ------------------------ */

function effSlot(over = {}) {
  return { loop: 0, done: false, fadeState: 0, fadeDir: null, ...over };
}

test('boost parity eff: effdelay gates fade-in, fade-out and un-looped unfinished sprites', () => {
  const mount = { parsed: () => ({}), cutData: () => ({ cuts: [{ frame: 0 }, { frame: 0 }] }) };
  const state = (...slots) => ({ slots, fixSlots: [null, null, null] });
  assert.equal(rop5EffDelayReady(state(null, null, null), mount), true);
  assert.equal(rop5EffDelayReady(state(effSlot({ loop: 0, done: false })), mount), false);
  assert.equal(rop5EffDelayReady(state(effSlot({ loop: 1, done: false })), mount), true);
  assert.equal(rop5EffDelayReady(state(effSlot({ loop: 0, done: true })), mount), true);
  assert.equal(rop5EffDelayReady(state(effSlot({ loop: 1, fadeState: 1, fadeDir: 'in' })), mount), true);
  assert.equal(rop5EffDelayReady(state(effSlot({ loop: 1, done: true, fadeState: 3, fadeDir: 'out' })), mount), false);
  assert.equal(rop5EffDelayReady(state(effSlot({ loop: 1, done: true, fadeDir: 'out' })), mount), false);
  assert.equal(rop5EffDelayReady(state(effSlot({ loop: 0, done: false })), null), true);
});

test('boost parity eff: fade steps, cross-fade views, fixed stage, clear/delete', () => {
  const mount = { parsed: () => ({}), cutData: () => ({ cuts: [{ duration: 0 }, { duration: 0 }] }) };
  const base = {
    slot: 0, id: 7, setNo: 5, motNo: 0, loop: 0, x: 10, y: 20, fade: 10,
    fadeState: 1, fadeDir: 'in', fadeStep: 10, ticksLeft: 10, alpha: 0,
    cutIdx: 0, tick: 0, done: false,
  };
  const fadeIn = rop5StepOneEffSlot(base, mount, false);
  assert.equal(fadeIn.alpha, 10);
  assert.equal(fadeIn.fadeState, 1);
  assert.equal(fadeIn.ticksLeft, 9);
  const fadeDone = rop5StepOneEffSlot({ ...base, alpha: 90, ticksLeft: 2 }, mount, false);
  assert.equal(fadeDone.alpha, 100);
  assert.equal(fadeDone.fadeState, 0);
  assert.equal(fadeDone.fadeDir, null);
  const fadeOut = rop5StepOneEffSlot({ ...base, fadeState: 3, fadeDir: 'out', alpha: 30, ticksLeft: 5 }, mount, false);
  assert.equal(fadeOut.alpha, 20);
  assert.equal(fadeOut.fadeState, 3);
  assert.equal(fadeOut.ticksLeft, 4);
  assert.equal(rop5StepOneEffSlot({ ...base, fadeState: 3, fadeDir: 'out', alpha: 10, ticksLeft: 2 }, mount, false), null);

  const cross = {
    slot: 0, id: 7, setNo: 5, motNo: 2, loop: 1, x: 100, y: 200,
    fadeState: 2, fadeDir: 'cross', prevMotNo: 1, prevCutIdx: 3, prevTick: 4,
    prevAlpha: 60, alpha: 30, cutIdx: 5, tick: 6,
  };
  const fixed = {
    slot: 1, id: 9, setNo: 6, motNo: 4, loop: 1, x: 7, y: 8, alpha: 80,
    fadeState: 0, cutIdx: 2, tick: 0, done: false, fixed: true,
  };
  const ops = rop5EffViewSprites({ slots: [cross, null, null], fixSlots: [null, fixed, null] });
  assert.equal(ops.length, 3);
  assert.deepEqual(ops[0], {
    stage: 'effsprite', kind: 'sprite', x: 100, y: 200,
    sprite: { setNo: 5, dataIdx: 1, cutIdx: 3, tick: 4 }, alpha: 60,
  });
  assert.deepEqual(ops[1], {
    stage: 'effsprite', kind: 'sprite', x: 100, y: 200,
    sprite: { setNo: 5, dataIdx: 2, cutIdx: 5, tick: 6 }, alpha: 30,
  });
  assert.deepEqual(ops[2], {
    stage: 'fixedEff', kind: 'sprite', x: 7, y: 8,
    sprite: { setNo: 6, dataIdx: 4, cutIdx: 2, tick: 0 }, alpha: 80, fixed: true,
  });

  const eff = rop5CreateEffState();
  eff.slots[0] = { ...base, alpha: 40, fadeState: 1, fadeDir: 'in' };
  eff.slots[1] = { ...base, alpha: 40, fadeState: 3, fadeDir: 'out' };
  rop5ClearEffOnDelay(eff, mount);
  assert.ok(eff.slots[0], 'fade-in slot survives effdelay');
  assert.equal(eff.slots[1], null, 'fade-out slot clears on effdelay');
  rop5DeleteEffSlots(eff, { args: [7, 5] });
  assert.equal(eff.slots[0].fadeState, 3);
  assert.equal(eff.slots[0].fadeDir, 'out');
  rop5ClearEffOnDelay(eff, null);
  assert.equal(eff.slots[0], null);
  rop5ApplyFixedEff(eff, { op: 192, args: [230, 1, 1, 2, 10, 20] }, mount);
  assert.equal(eff.fixSlots[2].setNo, 230);
  // op191 DelEffSprite @0x140fc4 deletes slots[0..2] ONLY; fixSlots survive.
  rop5DeleteEffSlots(eff, { args: [230, 0] });
  assert.equal(eff.fixSlots[2]?.setNo, 230, 'op191 leaves fixSlots[2] intact');
  assert.equal(eff.fixSlots[2]?.fixed, true, 'op191 preserves the fixed-eff record');
  // op193 FreeFixedEffSpr is the fixed-eff delete leg of rop5ApplyFixedEff:
  // it deletes fixSlots by id/setNo (slot 2 here).
  rop5ApplyFixedEff(eff, { op: 193, args: [230] }, mount);
  assert.equal(eff.fixSlots[2], null, 'op193 deletes fixSlots[2]');
});

function parkHarness(over = {}) {
  const resolved = [];
  const refusals = [];
  const rt = {
    ctx2d: null,
    art: null,
    session: { state: () => ({ skip: false }), resolveField: () => resolved.push('field') },
    resolveSimplePark: () => false,
    refuse: (message) => refusals.push(message),
    ...over,
  };
  return { rt, resolved, refusals };
}

test('boost parity parks: field flashMove snap/live gating and staff live-surface refusal', () => {
  const noSurface = parkHarness({
    flashMove: { cx: 10, cy: 20, tx: 100, ty: 200, done: false },
  });
  rop5PlayResolveParks(noSurface.rt, ['field']);
  assert.deepEqual(noSurface.resolved, ['field']);
  assert.deepEqual(noSurface.rt.flashMove, { cx: 100, cy: 200, tx: 100, ty: 200, done: true });

  const livePending = parkHarness({
    ctx2d: {}, flashMove: { cx: 10, cy: 20, tx: 100, ty: 200, done: false },
  });
  rop5PlayResolveParks(livePending.rt, ['field']);
  assert.deepEqual(livePending.resolved, []);
  assert.deepEqual(livePending.rt.flashMove, { cx: 10, cy: 20, tx: 100, ty: 200, done: false });

  const liveDone = parkHarness({
    ctx2d: {}, flashMove: { cx: 100, cy: 200, tx: 100, ty: 200, done: true },
  });
  rop5PlayResolveParks(liveDone.rt, ['field']);
  assert.deepEqual(liveDone.resolved, ['field']);

  const artSurface = parkHarness({
    art: { loadImage() {} },
    flashMove: { cx: 10, cy: 20, tx: 100, ty: 200, done: false },
  });
  rop5PlayResolveParks(artSurface.rt, ['field']);
  assert.deepEqual(artSurface.resolved, [], 'art.loadImage counts as live surface');
  assert.equal(artSurface.rt.flashMove.done, false);

  const cameraBusy = parkHarness({
    ctx2d: {},
    flashMove: { cx: 100, cy: 200, tx: 100, ty: 200, done: true },
    fieldView: {
      field: { width: 2000, height: 1200 },
      camera: { x: 0, y: 0, viewW: 960, viewH: 640, focusTarget: { x: 300, y: 200 } },
    },
  });
  rop5PlayResolveParks(cameraBusy.rt, ['field']);
  assert.deepEqual(cameraBusy.resolved, [], 'camera focus keeps the field park busy');

  const skipped = parkHarness({
    session: { state: () => ({ skip: true }), resolveField: () => skipped.resolved.push('field') },
    fieldView: {
      field: { width: 2000, height: 1200 },
      camera: { x: 0, y: 0, viewW: 960, viewH: 640, focusTarget: { x: 300, y: 200 } },
    },
    flashMove: { cx: 10, cy: 20, tx: 100, ty: 200, done: false },
  });
  rop5PlayResolveParks(skipped.rt, ['field']);
  assert.deepEqual(skipped.resolved, ['field']);
  assert.deepEqual(skipped.rt.flashMove, { cx: 100, cy: 200, tx: 100, ty: 200, done: true });
  assert.equal(skipped.rt.fieldView.camera.focusTarget, null);
  assert.equal(skipped.rt.fieldView.camera.x, 300);
  assert.equal(skipped.rt.fieldView.camera.y, 200);

  const missingStaff = parkHarness({ ctx2d: {} });
  rop5PlayResolveParks(missingStaff.rt, ['staff']);
  assert.deepEqual(missingStaff.refusals, [
    'rop5-play-staff-unmounted (op196 StartStaff @0x14992c: no SET_38 roll model)',
  ]);
  const liveSurfaceInactiveStaff = parkHarness({ ctx2d: {}, art: { loadImage() {} }, staff: { active: false } });
  rop5PlayResolveParks(liveSurfaceInactiveStaff.rt, ['staff']);
  assert.equal(liveSurfaceInactiveStaff.refusals.length, 1, 'live surface never bypasses staff park invariant');
  const activeStaff = parkHarness({ ctx2d: {}, staff: { active: true } });
  rop5PlayResolveParks(activeStaff.rt, ['staff']);
  assert.deepEqual(activeStaff.refusals, []);
});

/* ---------------------------------- subs ---------------------------------- */

function subsEventHarness({ open = true } = {}) {
  const tables = rop5TablesFixture();
  const router = createRoP5FormRouter({ forms: {}, surface: SURFACE, tables });
  const logs = { refusals: [], events: [], withheld: [] };
  const rt = {
    tables,
    router,
    eventLog: logs.events,
    withheld: logs.withheld,
    subsIntro: null,
    subsFilmMot: null,
    subsView: { stale: true, filmMot: 99, stage: 'stale' },
    audio: { playUiSound() {} },
    session: { subsState: () => ({ open, meter: 7 }) },
    refuse: (message) => logs.refusals.push(message),
    now: () => 0,
  };
  rt.withholdOrRefuse = (kind, message) => rop5PlayWithholdOrRefuse(rt, kind, message);
  return { rt, router, logs, tables };
}

test('boost parity subs: events consume filmMot and read the router view directly', () => {
  const { rt, router, tables } = subsEventHarness();
  rop5PlayApplyEvent(rt, { op: 158, k: 'subs-start', idx: 0, text: '시작', n: 42 });
  assert.equal(rt.subsIntro.idx, 0);
  assert.equal(rt.subsIntro.text, '시작');
  assert.equal(rt.subsIntro.n, 42);
  assert.deepEqual([...rt.subsIntro.clueTexts], [0, 1, 2, 3, 4].map((col) => getRoP5SubsClue(tables, 0, col)));
  assert.deepEqual([...rt.subsIntro.clueAns], [0, 1, 2, 3, 4].map((col) => getRoP5SubsAns(tables, 0, col)));
  assert.equal(rt.subsFilmMot, null);
  assert.equal(router.vmViewOf('subs'), null);

  rop5PlayApplyEvent(rt, { op: 159, k: 'subs-film-mot', mot: 2 });
  assert.equal(rt.subsFilmMot, 2, 'film mot stashed while no subs form is mounted');
  assert.equal(router.vmViewOf('subs'), null);

  rop5PlayApplyEvent(rt, { op: 160, k: 'subs-question', a: 0, text: '질문', b: 10, c: 11, d: 1 });
  const view = router.vmViewOf('subs');
  assert.ok(view, 'op160 mounts the subs form from the stashed intro');
  assert.equal(rt.subsIntro, null);
  assert.equal(rt.subsFilmMot, null, 'op160 consumes the stashed film mot');
  assert.equal(view.idx, 0);
  assert.equal(view.state, 4);
  assert.equal(view.stage, 'answer');
  assert.equal(view.filmMot, 2);
  assert.equal(view.filmScript, 10);
  assert.equal(view.doneScript, 11);
  assert.equal(view.damage, 1);
  assert.equal(view.doneScriptFired, false);
  assert.equal(view.question.text, '질문');
  assert.equal(view.answer, getRoP5SubsAns(tables, 0, 0));
  assert.equal(view.shown, roP5SubsRevealCount(tables, 0));
  assert.equal(rt.subsView.filmMot, 99, 'stale cache untouched');

  rop5PlayApplyEvent(rt, { op: 159, k: 'subs-film-mot', mot: 1 });
  assert.equal(router.vmViewOf('subs').filmMot, 1, 'op159 edits the router view directly');
  assert.equal(rt.subsView.filmMot, 99, 'no stale cache write');

  router.vmSetView('subs', { ...router.vmViewOf('subs'), doneScriptFired: true });
  rop5PlayApplyEvent(rt, { op: 159, k: 'subs-film-mot', mot: 2 });
  rop5PlayApplyEvent(rt, { op: 160, k: 'subs-question', a: 1, text: '질문2', b: 20, c: 21, d: 2 });
  const reask = router.vmViewOf('subs');
  assert.equal(reask.doneScriptFired, false, 'new op160 re-arms doneScriptFired');
  assert.equal(reask.state, 4);
  assert.equal(reask.stage, 'answer');
  assert.equal(reask.filmMot, 2);
  assert.equal(reask.filmScript, 20);
  assert.equal(reask.doneScript, 21);
  assert.equal(reask.damage, 2);

  rt.subsFilmMot = 3;
  rop5PlayApplyEvent(rt, { op: 162, k: 'subs-end', success: false });
  assert.equal(rt.subsIntro, null);
  assert.equal(rt.subsFilmMot, null);
  assert.equal(router.vmViewOf('subs'), null);

  rop5PlayApplyEvent(rt, { op: 158, k: 'subs-start', idx: 0, text: '시작2', n: 43 });
  rop5PlayApplyEvent(rt, { op: 160, k: 'subs-question', a: 0, text: '질문3', b: 30, c: 31, d: 3 });
  assert.equal(router.vmViewOf('subs').state, 4);
  rop5PlayApplyEvent(rt, { op: 162, k: 'subs-end', success: true });
  const endView = router.vmViewOf('subs');
  assert.equal(endView.state, 12);
  assert.equal(endView.stage, 'end-success');
  assert.equal(endView.phase, 'mot');
  assert.equal(endView.fresh, true);
  assert.equal(rt.withheld.at(-1).k, 'subs-end');
  assert.match(rt.withheld.at(-1).name, /rop5-play-surface-unmounted:subs-end-success-motion/);
  assert.equal(rt.subsView.stale, true, 'success end also reads router view, not stale cache');
});

test('boost parity subs: op160 without a form withholds and clears the stashed intro', () => {
  const { rt, router, logs } = subsEventHarness({ open: false });
  rt.subsIntro = { idx: 0, text: 'x', n: 1, clueTexts: [], clueAns: [] };
  rop5PlayApplyEvent(rt, { op: 160, k: 'subs-question', a: 0, text: 'q', b: 1, c: 2, d: 3 });
  assert.equal(rt.subsIntro, null);
  assert.deepEqual(rt.withheld, [{
    k: 'subs-question',
    name: 'rop5-play-subs-question-no-form (SetSubsQuestion @0x1493ca: no form 0x22)',
  }]);
  assert.deepEqual(logs.refusals, []);
  assert.equal(router.vmViewOf('subs'), null);
});

test('boost parity subs: roP5SubsSetQuestion arms canonical state 4 answer view', () => {
  const base = createRoP5SubsView({ idx: 0, text: 't', n: 5, meter: 8, filmMot: 3 });
  const marked = {
    ...base, stage: 'film', state: 7, selected: 2, correct: true, verdictTimer: 50,
    zoom: 4, film: 70, phase: 'out', fresh: true, done: true, doneScriptFired: true,
    busy: false, fx: [{ type: 'note' }],
  };
  const view = roP5SubsSetQuestion(marked, 2, 'q', 11, 12, 13);
  assert.equal(view.state, 4);
  assert.equal(view.stage, 'answer');
  assert.equal(view.doneScriptFired, false);
  assert.equal(view.filmMot, 3, 'filmMot lane preserved');
  assert.deepEqual(view.question, { a: 2, text: 'q', b: 11, c: 12, d: 13 });
  assert.equal(view.filmScript, 11);
  assert.equal(view.doneScript, 12);
  assert.equal(view.damage, 13);
  assert.equal(view.busy, true);
  assert.equal(view.done, false);
  assert.equal(view.fresh, false);
  assert.equal(view.phase, null);
  assert.equal(view.selected, -1);
  assert.equal(view.correct, null);
  assert.equal(view.subtitle, null);
  assert.equal(view.verdictTimer, 0);
  assert.equal(view.zoom, 0);
  assert.equal(view.film, 0);
  assert.deepEqual(view.fx, []);
  assert.ok(Object.isFrozen(view));
  assert.equal(view.clueCards.length, 5);
  assert.equal(rop5SubsChangeFilmMot(view, 5).filmMot, 5);
  assert.equal(rop5SubsChangeFilmMot(view, 3), view, 'same filmMot returns the same view');
});

/* ---------------------------------- hud ----------------------------------- */

function hudRtFactory(patch = {}) {
  const {
    mode = 0, waits = [], state = {}, runner = {}, sessionPatch = {}, ...rest
  } = patch;
  return {
    world: 'ingame', phase: 'done', mapLoad: null, choiceOpen: false, ...rest,
    session: {
      vmInGameState: () => ({ mode }),
      waits: () => waits,
      state: () => state,
      vmRunnerState: () => runner,
      ...sessionPatch,
    },
  };
}

test('boost parity hud: MenuBut live gate honors overlays and fade-busy sources', () => {
  assert.equal(rop5PlayHudMenuButLive(hudRtFactory()), true);
  assert.equal(rop5PlayHudMenuButLive(hudRtFactory({ mode: 1 })), false);
  assert.equal(rop5PlayHudMenuButLive(hudRtFactory({ waits: ['text'] })), false);
  assert.equal(rop5PlayHudMenuButLive(hudRtFactory({ phase: 'scene' })), false);
  assert.equal(rop5PlayHudMenuButLive(hudRtFactory({ world: 'title' })), false);
  assert.equal(rop5PlayHudMenuButLive(hudRtFactory({ mapLoad: { map: 1 } })), false);
  assert.equal(rop5PlayHudMenuButLive(hudRtFactory({ choiceOpen: true })), false);

  const blocked = [
    { backlogExists: true },
    { backlog: {} },
    { invenDrawer: { open: true } },
    { invenOpen: true },
    { routerOpen: true },
    { router: { stackOf: () => [{ screen: 'menu' }] } },
    { monoState: { active: true } },
    { mapNameState: { active: true } },
    { goalBanner: { kind: 'big', active: true } },
    { bigGoal: true },
    { cutin: { torn: false, active: true } },
    { closeup: { torn: false } },
    { staff: { active: true } },
    { staff: true },
    { bgEffect: { coverTransition: true } },
    { bgEffect: { coverHoldBlack: true } },
    { fadeBusy: true },
    { fadeStateBusy: true },
    { sessionPatch: { fadeBusy: true } },
    { state: { fadeBusy: true } },
    { state: { ev: { fadeBusy: true } } },
    { runner: { fadeBusy: true } },
  ];
  for (const patch of blocked) {
    assert.equal(rop5PlayHudMenuButLive(hudRtFactory(patch)), false, JSON.stringify(patch));
  }
  const open = [
    { cutin: { torn: true } },
    { closeup: { active: false } },
    { backlog: null },
    { router: { stackOf: () => [] } },
    { staff: { active: false } },
    { goalBanner: { kind: 'small' } },
    { bgEffect: { coverTransition: false, coverHoldBlack: false } },
    { sessionPatch: { state: () => { throw new Error('headless-refusal'); } } },
  ];
  for (const patch of open) {
    assert.equal(rop5PlayHudMenuButLive(hudRtFactory(patch)), true, JSON.stringify(patch));
  }
});

/* ----------------------------------- vm ----------------------------------- */

function u16le(value) {
  return [value & 0xff, (value >> 8) & 0xff];
}

function u32le(value) {
  return [value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff, (value >> 24) & 0xff];
}

function buildScriptChunk(blockId, cmds) {
  const out = [];
  let prevFwd = -1;
  const push = (op, arg = [], argc = 0) => {
    const fwd = arg.length;
    const bwd = prevFwd < 0 ? 0 : prevFwd;
    out.push(op & 0xff, (op >> 8) & 0xff, fwd, bwd, 0, 0, 0, argc, ...arg);
    prevFwd = fwd;
  };
  push(1, u32le(blockId), 1);
  for (const c of cmds) push(c.op, c.arg ?? [], c.argc ?? 0);
  push(2);
  const bytes = new Uint8Array(out.length);
  bytes.set(out, 0);
  return { bytes, bank: out.length, count: 1 };
}

const op189Args = (id, slot) => [
  ...u16le(id), 0, 0, 0, slot & 0xff, 0, 0, 0, 0,
];
const op190Args = (id, mot, loop = 0, fade = 0) => [
  ...u16le(id), mot & 0xff, loop & 0xff, ...u16le(fade),
];
const op191Args = (id, fade = 0) => [...u16le(id), ...u16le(fade)];

function makeVmSession(cmds) {
  const { streams } = rop5ScriptFixture();
  const fake = new Map(streams);
  fake.set(3, buildScriptChunk(1508, cmds));
  const session = createRoP5Session({ chunks: fake });
  session.fireBlock(1508);
  return session;
}

test('boost parity vm: op189..191 canonical effsprite events and slot release', () => {
  const session = makeVmSession([
    { op: 189, arg: op189Args(77, 2), argc: 7 },
    { op: 190, arg: op190Args(77, 3, 1, 0), argc: 4 },
    { op: 191, arg: op191Args(77, 0), argc: 2 },
    { op: 195, arg: [], argc: 0 },
  ]);
  session.tick(16);
  const events = session.takeEvents();
  const effEvents = events.filter((e) => ['effsprite', 'effsprite-del', 'effdelay'].includes(e.k));
  assert.deepEqual(effEvents.map((e) => [e.k, e.op, e.name ?? null]), [
    ['effsprite', 189, 'SetEffSprite'],
    ['effsprite', 190, 'ChangeEffSpriteMot'],
    ['effsprite-del', 191, null],
    ['effdelay', 195, null],
  ]);
  for (const event of effEvents) {
    assert.equal(Object.hasOwn(event, 'effSlots'), false, 'no synthetic effSlots field');
    assert.equal(Object.hasOwn(event, 'slots'), false, 'no synthetic slots field');
  }
  assert.ok(Array.isArray(effEvents[0].args));
  assert.ok(Array.isArray(effEvents[1].args));
  assert.ok(Array.isArray(effEvents[2].args));
  assert.ok(session.waits().includes('effdelay'));
  session.tick(32);
  assert.deepEqual(session.waits(), [], 'op191 released the slot so op195 completes next tick');

  const held = makeVmSession([
    { op: 189, arg: op189Args(42, 1), argc: 7 },
    { op: 195, arg: [], argc: 0 },
  ]);
  held.tick(16);
  assert.ok(held.waits().includes('effdelay'));
  held.tick(32);
  assert.ok(held.waits().includes('effdelay'), 'occupied slot keeps ProcEffDelay parked');
  held.notifyEffCutEnd(1);
  held.tick(48);
  assert.deepEqual(held.waits(), [], 'notifyEffCutEnd releases the busy token');
  assert.throws(() => held.notifyEffCutEnd(9), /effslot-oob:9/);

  const noAlloc = makeVmSession([
    { op: 190, arg: op190Args(88, 1, 0, 0), argc: 4 },
    { op: 191, arg: op191Args(88, 0), argc: 2 },
    { op: 195, arg: [], argc: 0 },
  ]);
  noAlloc.tick(16);
  const noAllocEvents = noAlloc.takeEvents();
  assert.ok(noAllocEvents.some((e) => e.k === 'effsprite' && e.name === 'ChangeEffSpriteMot'));
  assert.ok(noAllocEvents.some((e) => e.k === 'effsprite-del'));
  for (const event of noAllocEvents) assert.equal(Object.hasOwn(event, 'effSlots'), false);
  noAlloc.tick(32);
  assert.deepEqual(noAlloc.waits(), [], 'op190/op191 never allocate a slot');
});

/* ---------------------------------- ui ------------------------------------ */

function wiringForm(wiring, rects, width = 960, height = 640) {
  const maxReg = Math.max(...wiring.map((row) => row.reg));
  const regOrder = Array.from({ length: maxReg + 1 }, () => ({
    kind: 1, idWord: 1, x: 0, y: 0, w: 0, h: 0, children: [], tail: null,
  }));
  for (const row of wiring) {
    const rect = rects[row.panel] ?? { x: 0, y: 0, w: 0, h: 0 };
    regOrder[row.reg] = {
      kind: 1, idWord: 1, x: rect.x, y: rect.y, w: rect.w, h: rect.h,
      children: [], tail: null,
    };
  }
  return { header: { w: width, h: height }, regOrder, children: regOrder };
}

function makeUiForms() {
  return {
    43: wiringForm(ROUTE_WIRING, {
      ReflashBtn: { x: 0, y: 280, w: 128, h: 80 },
      OptionBtn: { x: 828, y: 435, w: 132, h: 79 },
      GiftBoxBtn: { x: 584, y: 530, w: 190, h: 110 },
      FriendBtn: { x: 397, y: 530, w: 190, h: 110 },
    }),
    14: wiringForm(OPTION_WIRING, {
      CancelBtn: { x: 857, y: 0, w: 103, h: 98 },
      Sound_Line1_RBtn: { x: 653, y: 232, w: 205, h: 60 },
      GamePlay_Line1_RBtn: { x: 653, y: 197, w: 205, h: 60 },
    }),
    8: wiringForm(POPUP_WIRING, {
      AllTouch: { x: 0, y: 0, w: 960, h: 640 },
    }),
  };
}

function makeRouteModel() {
  return {
    vector: Array.from({ length: 21 }, (_, i) => ({
      kind: i === 20 ? 3 : 1, index: i, playable: true, chapter: i, state: 0,
    })),
  };
}

function makeRouter({ save = () => ({ saved: true }), audio = null } = {}) {
  return createRoP5FormRouter({
    forms: makeUiForms(),
    route: makeRouteModel(),
    option: createOptionState({ push: 0 }),
    surface: SURFACE,
    audio,
    save,
  });
}

function tapRow(router, screen, panel) {
  const row = router.rowsOf(screen).find((r) => r.panel === panel);
  assert.ok(row, `row ${screen}.${panel}`);
  const x = row.rect.x + Math.max(1, Math.floor(row.rect.w / 2));
  const y = row.rect.y + Math.max(1, Math.floor(row.rect.h / 2));
  router.press(x, y);
  return router.release(x, y);
}

test('boost parity router: ReflashBtn emits target-less refresh and re-centres route', () => {
  const press = routeButtonPress('ReflashBtn');
  assert.equal(press.panel, 'ReflashBtn');
  assert.equal(press.reg, 106);
  assert.deepEqual(press.fx, [
    { type: 'sound', id: 98 },
    { type: 'refresh' },
  ]);
  assert.equal(Object.hasOwn(press.fx[1], 'target'), false);

  const router = makeRouter();
  assert.equal(router.open('route').opened, true);
  const released = tapRow(router, 'route', 'ReflashBtn');
  assert.equal(released.handled, true);
  const log = router.logOf();
  const refresh = log.find((entry) => entry.fx === 'note' && entry.kind === 'refresh');
  assert.ok(refresh, 'router records the refresh note');
  assert.equal(refresh.screen, undefined, 'refresh event has no screen/target payload');
  assert.equal(Object.hasOwn(refresh, 'target'), false);
  assert.ok(!log.some((entry) => entry.target === 'reflash' || entry.screen === 'reflash'));
});

test('boost parity router: HScrollBar track jump uses round(thumbW/2) grab offset', () => {
  const router = makeRouter();
  assert.equal(router.open('route').opened, true);
  const track = router.rowsOf('route').find((row) => row.panel === 'HScrollBar').rect;
  const metrics = router.routeMetricsOf('route');
  assert.ok(metrics.maxScroll > 0, 'route model is horizontally scrollable');
  const viewportW = metrics.viewport.w;
  const thumbW = Math.max(24, Math.min(
    track.w,
    Math.round(track.w * (viewportW / (viewportW + metrics.maxScroll || 1))),
  ));
  const travel = Math.max(1, track.w - thumbW);
  const thumbX = track.x + Math.round((track.w - thumbW) * (0 / metrics.maxScroll));
  const x = track.x + track.w - 1;
  assert.ok(x >= thumbX + thumbW, 'press point lies on the track, off the thumb');
  const y = track.y + Math.floor(track.h / 2);
  const pressed = router.press(x, y);
  assert.equal(pressed.handled, true);
  assert.equal(pressed.panel, 'HScrollBar');
  const grab = Math.round(thumbW / 2);
  const scrollAt = (px) => {
    const pos = Math.max(0, Math.min(travel, px - track.x - grab));
    return Math.max(0, Math.min(metrics.maxScroll, Math.round((pos / travel) * metrics.maxScroll)));
  };
  assert.equal(router.routeMetricsOf('route').scrollX, scrollAt(x));
  const moved = router.move(x - 40, y);
  assert.equal(moved.handled, true);
  assert.equal(moved.panel, 'HScrollBar');
  assert.equal(router.routeMetricsOf('route').scrollX, scrollAt(x - 40), 'drag preserves dragOffset');
  const released = router.release(x - 40, y);
  assert.equal(released.handled, true);
  assert.equal(released.outcome, 'route-scroll-release');
});

test('boost parity router: closeOptions syncs audio and saves with { saveType, via }', () => {
  const calls = [];
  const setOptions = [];
  const audio = {
    setOption: (bus, value) => setOptions.push([bus, value]),
    playUiSound() {},
  };
  const router = makeRouter({ save: (info) => { calls.push(info); return { saved: true }; }, audio });
  assert.equal(router.open('options').opened, true);
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['options']);
  tapRow(router, 'options', 'CancelBtn');
  assert.deepEqual(calls, [], 'clean close saves nothing');
  assert.deepEqual(router.stackOf().map((f) => f.screen), ['route']);
  assert.deepEqual(setOptions, [['bg', 40], ['eff', 60], ['voice', 100], ['vib', 1]]);

  const dirtyCalls = [];
  const dirtyRouter = makeRouter({
    save: (info) => { dirtyCalls.push(info); return { saved: true }; },
    audio,
  });
  assert.equal(dirtyRouter.open('options').opened, true);
  dirtyRouter.dispatch('options', 'GamePlay_Line1_RBtn');
  assert.equal(dirtyRouter.optionStateOf().vib, 0);
  tapRow(dirtyRouter, 'options', 'CancelBtn');
  assert.deepEqual(dirtyCalls, [{
    saveType: 1,
    via: 'cGameInOptionMenu::OnSpriteEnd @0x14dc22',
  }]);
  assert.deepEqual(dirtyRouter.stackOf().map((f) => f.screen), ['route']);
});

/* --------------------------- painter / form-paint ------------------------- */

test('boost parity form-paint: offline forms 62..64 require sets 906 and 907', () => {
  for (const formId of [62, 63, 64]) {
    assert.deepEqual([...ROP5_FORM_REQUIRED_SETS[formId]], [906, 907], `form ${formId} sets`);
    assert.equal(ROP5_FORM_REQUIRED_SETS[formId], ROP5_FORM_REQUIRED_SETS[62]);
  }
  assert.ok(Object.isFrozen(ROP5_FORM_REQUIRED_SETS));
  assert.ok(Object.isFrozen(ROP5_FORM_REQUIRED_SETS[62]));
  assert.ok(ROP5_FORM_REQUIRED_SETS[59].includes(906), 'form 59 still warms 906');
});

test('boost parity popup: Form 59 uses cfl-ui 906:0/7/3 sprites, suppresses close label, and silent-skips missing assets', () => {
  assert.deepEqual(ROP5_FORM_HYDRATION[59].sprites.map((s) => [s.set, s.data]), [
    [906, 0],
    [906, 7],
  ]);

  const seen = [];
  const popup = createCflUiPopupForm(loadParsedForm(59), {
    surface: SURFACE,
    formId: 59,
    bodyText: '저장하시겠습니까?',
    mode: 'yesno',
    yesLabel: '예',
    noLabel: '아니오',
  });
  const live = drawFormTrace(popup.form, makeRecordingAssets(seen));
  const data906 = seenData(seen, 906);
  assert.ok(data906.includes(0), '906:0 card painted');
  assert.ok(data906.includes(7), '906:7 close plate painted');
  assert.equal(data906.filter((dataIdx) => dataIdx === 3).length, 2, 'two 906:3 rest button plates');
  assert.equal(data906.filter((dataIdx) => dataIdx === 4).length, 0, '906:4 is the 9-cut appear cut (cut 0 transparent), never a rest plate');
  assert.ok(live.draws.some((args) => args[1] === 634 && args[2] === 120), 'close X at (634,120)');
  const scrim = live.trace.find((op) => op.kind === 'rect' && op.role === 'scrim');
  assert.deepEqual(scrim?.box, [0, 0, 960, 640], 'scrim covers full surface');
  assert.equal(scrim?.alpha, 204, 'native 80% black scrim');
  const liveTexts = live.texts.map((t) => t.text);
  assert.ok(liveTexts.includes('저장하시겠습니까?'));
  assert.ok(liveTexts.includes('예'));
  assert.ok(liveTexts.includes('아니오'));
  assert.ok(!liveTexts.includes('닫기'), 'native 906:7 plate owns the close affordance');
  for (const entry of live.texts) {
    assert.equal(entry.font, '20px "RoP5NanumGothic", sans-serif', 'Form 59 text uses slot 1');
  }
  assert.ok(!live.fills.some((fill) => fill.style === 'rgba(11, 17, 29, 0.86)'), 'no fallback card');

  // OK mode shows the single center 906:3 plate with card 906:0 and close plate 906:7.
  // Note: legacy onlyText/cost-token/wireframe fallback branches are not in cfl-ui.
  const okSeen = [];
  const okPopup = createCflUiPopupForm(loadParsedForm(59), {
    surface: SURFACE,
    formId: 59,
    bodyText: '저장 완료',
    mode: 'ok',
    yesLabel: '확인',
  });
  const okDraw = drawFormTrace(okPopup.form, makeRecordingAssets(okSeen));
  const okData = seenData(okSeen, 906);
  assert.ok(okData.includes(0), 'ok mode paints 906:0 card');
  assert.ok(okData.includes(7), 'ok mode paints 906:7 close plate');
  assert.equal(okData.filter((dataIdx) => dataIdx === 3).length, 1, 'ok mode paints single center 906:3 plate');
  assert.equal(okData.filter((dataIdx) => dataIdx === 4).length, 0, '906:4 appear cut never paints in ok mode');
  const okTexts = okDraw.texts.map((t) => t.text);
  assert.ok(okTexts.includes('저장 완료'));
  assert.ok(okTexts.includes('확인'));
  assert.ok(!okTexts.includes('아니오'));
  assert.ok(!okTexts.includes('닫기'));

  // Missing assets silent-skip sprite blits (no legacy wireframe fallback card or synthetic 닫기 text).
  const headless = drawFormTrace(popup.form, null);
  assert.equal(headless.draws.length, 0, 'headless draw emits no sprite blits');
  assert.ok(!headless.texts.some((t) => t.text === '닫기'), 'no synthetic close label without assets');
  assert.ok(headless.texts.some((t) => t.text === '저장하시겠습니까?'), 'body text still draws');
  assert.ok(!headless.fills.some((fill) => fill.style === 'rgba(11, 17, 29, 0.86)'));
  assert.ok(!headless.fills.some((fill) => fill.style === 'rgba(22, 34, 54, 0.9)'));

  const emptyAssets = {
    spriteSet: () => null,
    spriteImage: () => null,
    imageSize: () => null,
    imageAt: () => null,
    requestSet() {},
    measure: () => 8,
  };
  const notNative = drawFormTrace(popup.form, emptyAssets);
  assert.equal(notNative.draws.length, 0, 'empty assets emit no sprite blits');
  assert.ok(!notNative.texts.some((t) => t.text === '닫기'), 'no synthetic close label when spriteSet returns null');
  assert.ok(notNative.texts.some((t) => t.text === '저장하시겠습니까?'));
  assert.ok(!notNative.fills.some((fill) => fill.style === 'rgba(11, 17, 29, 0.86)'));
});

function loadParsedForm(formId) {
  const bytes = new Uint8Array(fs.readFileSync(
    path.join(ROOT, 'public', 'assets5', 'blobs', 'gameui.png', `1_${formId - 1}.bin`),
  ));
  return parseRoP5Form(bytes, { formIndex: formId - 1 });
}

function fireSpriteEnds(form) {
  const active = [];
  for (let i = 0; i < form.regOrder.length; i += 1) {
    const ctrl = form.controlByReg(i);
    if (ctrl && ctrl.kind === 3 && !ctrl.isHidden()) active.push(ctrl);
  }
  for (const ctrl of active) {
    ctrl.fireEvent(CFL_UI_EVENT.SPRITE_END, {
      sender: ctrl, form, eventId: CFL_UI_EVENT.SPRITE_END,
    });
  }
}

function drawFormTrace(form, assets) {
  const rec = makeCtx();
  const trace = [];
  drawCflUiForm(rec.ctx, form, assets, { traceSink: (op) => trace.push(op) });
  return { ...rec, trace };
}

test('boost parity investigation: cfl-ui Inquiry, Subs and Insight keep native sprite bounds and 38px typography', () => {
  // Inquiry (Form 31): SET_201 bounds, SET_658:0 clock digits, 38px statement/label.
  const inquirySeen = [];
  const inquiry = createCflUiInquiryForm(loadParsedForm(31), {
    surface: SURFACE,
    phase: 'answer',
    statement: '질문',
    timerMs: 45000,
    gauges: [7, 4],
    answers: ['질문 선택'],
    cursor: 0,
    count: 1,
  });
  fireSpriteEnds(inquiry.form);
  const inquiryDraw = drawFormTrace(inquiry.form, makeRecordingAssets(inquirySeen));
  const data201 = seenData(inquirySeen, 201);
  assert.ok(data201.length > 0, 'Inquiry paints native SET_201 sprites');
  assert.ok(!data201.includes(30), 'SET_201 indices never exceed the shipped limit 28');
  assert.ok(data201.every((d) => d >= 0 && d <= 28), `no out of range 201 data in ${data201.join(',')}`);
  assert.ok(data201.includes(3) && data201.includes(14), 'settled bottom bar 201:3 and quest plate 201:14');
  assert.equal(data201.filter((d) => d === 18).length, 2, 'left + right gauge cells 201:18');
  const inquiryTexts = inquiryDraw.texts.map((t) => t.text);
  assert.ok(!inquiryTexts.includes('00:45'), 'clock emits digit-strip ops, never canvas text');
  const timerOps = inquiryDraw.trace.filter((op) => op.kind === 'image' && op.setNo === 658 && op.imgNo === 0);
  assert.deepEqual(timerOps.map((op) => op.srcRect[0] / 22), [0, 0, 4, 5, 0, 0], 'SET_658:0 digits for 45000ms');
  const inquiryStatement = inquiryDraw.texts.find((t) => t.text === '질문');
  assert.ok(inquiryStatement, 'Inquiry statement painted');
  assert.equal(inquiryStatement.font, '38px "RoP5Yba", serif');
  const inquiryStatementOp = inquiryDraw.trace.find((op) => op.kind === 'text' && op.role === 'inquiry-statement');
  assert.equal(inquiryStatementOp.fontSlot, 0);
  assert.equal(inquiryStatementOp.fontSize, 38);
  const inquiryLabelOp = inquiryDraw.trace.find((op) => op.kind === 'text' && op.role === 'inquiry-answer-label');
  assert.equal(inquiryLabelOp.fontSlot, 0);
  assert.equal(inquiryLabelOp.fontSize, 38);

  // Subs (Form 34): settled 297:0 band, no SET_67 in answer, 38px title text.
  const subsSeen = [];
  const subs = createCflUiSubsForm(loadParsedForm(34), {
    surface: SURFACE,
    phase: 'answer',
    title: '자막 본문',
    questions: ['하나', '둘', '셋', '넷', '다섯'],
    selectedIdx: 1,
  });
  fireSpriteEnds(subs.form);
  drawFormTrace(subs.form, makeRecordingAssets(subsSeen));
  assert.deepEqual(seenData(subsSeen, 297), [0], 'settled answer band paints 297:0 only');
  assert.ok(!seenData(subsSeen, 297).includes(5), 'out-of-range 297:5 never paints');
  assert.ok(seenCuts(subsSeen, 297).some(([dataIdx, cutIdx]) => dataIdx === 0 && cutIdx === 0),
    '297:0 answer band paints cut 0');
  assert.deepEqual(seenData(subsSeen, 67), [], 'answer phase paints no SET_67 ops');

  subs.setState({ phase: 'title' });
  const subsTitleSeen = [];
  const subsTitleDraw = drawFormTrace(subs.form, makeRecordingAssets(subsTitleSeen));
  const subsTitleText = subsTitleDraw.texts.find((t) => t.text === '자막 본문');
  assert.ok(subsTitleText, 'Subs title painted');
  assert.equal(subsTitleText.font, '38px "RoP5Yba", serif');
  const subsTitleOp = subsTitleDraw.trace.find((op) => op.kind === 'text' && op.role === 'subs-title');
  assert.equal(subsTitleOp.fontSlot, 0);
  assert.equal(subsTitleOp.fontSize, 38);

  subs.setState({ phase: 'film', filmSetNo: -1 });
  const filmSeen = [];
  drawFormTrace(subs.form, makeRecordingAssets(filmSeen));
  assert.deepEqual(seenData(filmSeen, 297), [], 'film phase without filmSetNo paints no 297 op');
  assert.equal(seenCuts(filmSeen, 297).length, 0, 'no 297 cuts painted without filmSetNo');

  // Insight (Form 22): SET_31 bounds (< 108), plates 89/92, S2 prompt suppression, 38px typography.
  const insightSeen = [];
  const insight = createCflUiInsightForm(loadParsedForm(22), {
    surface: SURFACE,
    phase: 'select',
    prompt: '통찰 질문',
    left: ['왼쪽 열쇠', '왼쪽 그림자'],
    right: ['오른쪽 거울', '오른쪽 시계'],
    candles: 7,
  });
  fireSpriteEnds(insight.form);
  const insightDraw = drawFormTrace(insight.form, makeRecordingAssets(insightSeen));
  const data31 = seenData(insightSeen, 31);
  assert.ok(data31.length > 0, 'Insight paints native SET_31 sprites');
  assert.ok(!data31.includes(110), '31:110 exceeds the shipped limit 108');
  assert.ok(data31.every((d) => d >= 0 && d < 108), `no out of range 31 data in ${data31.join(',')}`);
  assert.ok(data31.includes(89), 'left answer plate op 31:89');
  assert.ok(data31.includes(92), 'right answer plate op 31:92');
  // ARM32 Insight S2 (stage 'select') suppresses the question prompt.
  assert.ok(!insightDraw.texts.map((t) => t.text).includes('통찰 질문'),
    'S2 select suppresses the prompt (native S2 frame)');
  for (const [role, text] of [['insight-clue-left', '왼쪽 열쇠'], ['insight-clue-right', '오른쪽 거울']]) {
    const entry = insightDraw.texts.find((t) => t.text === text);
    assert.ok(entry, `Insight clue text ${text} painted`);
    assert.equal(entry.font, '38px "RoP5Yba", serif');
    const op = insightDraw.trace.find((item) => item.kind === 'text' && item.role === role);
    assert.equal(op.fontSlot, 0);
    assert.equal(op.fontSize, 38);
  }

  insight.setState({ phase: 'intro' });
  const insightIntroDraw = drawFormTrace(insight.form, makeRecordingAssets([]));
  const introPrompt = insightIntroDraw.texts.find((t) => t.text === '통찰 질문');
  assert.ok(introPrompt, 'intro phase paints the prompt');
  assert.equal(introPrompt.font, '38px "RoP5Yba", serif');
  const introPromptOp = insightIntroDraw.trace.find((op) => op.kind === 'text' && op.role === 'insight-prompt');
  assert.equal(introPromptOp.fontSlot, 0);
  assert.equal(introPromptOp.fontSize, 38);

  // Note: `createCflUiInsightForm` wires confirm yes/no labels (regs 140/145),
  // but has no DRAW handler on `talkBoxTxt` (reg 154) for confirm prompt text
  // and does not unhide candle child sprites (31:3..8) in `candle` phase.
  insight.setState({ phase: 'confirm' });
  const insightConfirmDraw = drawFormTrace(insight.form, makeRecordingAssets([]));
  for (const [role, label] of [['insight-yes', '예'], ['insight-no', '아니오']]) {
    const labelText = insightConfirmDraw.texts.find((t) => t.text === label);
    assert.ok(labelText, `confirm label ${label} painted`);
    assert.equal(labelText.font, '38px "RoP5Yba", serif');
    const labelOp = insightConfirmDraw.trace.find((op) => op.kind === 'text' && op.role === role);
    assert.equal(labelOp.fontSlot, 0);
    assert.equal(labelOp.fontSize, 38);
  }
});

test('boost parity extra: Form 51 artwork uses cfl-ui list/folder chrome with no inline detail panel', () => {
  const state = buildRoP5ExtraState(rop5TablesFixture(), true);
  const view = createRoP5ExtraView(state, {
    activeCategory: ROP5_EXTRA_CATEGORY.ARTWORK,
    selected: 0,
  });
  assert.equal(view.formId, 51, 'artwork category routes to Form 51');
  const rows = rop5ExtraRows(view, 960, 640);
  const cancel = rows.find((row) => row.panel === 'ExtraCancel');
  assert.deepEqual({ ...cancel.rect }, { x: 830, y: 0, w: 130, h: 130 });
  const artworkRow = rows.find((row) => row.panel === 'ExtraItem_0');
  assert.ok(artworkRow?.unlocked, 'row 0 artwork unlocked');
  assert.equal(artworkRow.imgSet, 572);

  // List view via cfl-ui: Form 51 folder/list chrome only — NO synthetic inline
  // detail panel (detailTitle/detailDescription absent). Close X paints natively;
  // the 929:0 KakaoStory stamp (1_50.bin r144, hid=1 at rest) stays hidden.
  // Note: legacy fullscreen 572:0 / 929:0 / imageAt(572,0) overlay is not in cfl-ui.
  const artworkCat = view.categories[ROP5_EXTRA_CATEGORY.ARTWORK];
  const extra = createCflUiExtraForm(loadParsedForm(51), {
    surface: SURFACE,
    formId: view.formId,
    items: artworkCat.items,
    unlocked: artworkCat.unlocked,
    total: artworkCat.total,
    selectedIndex: 0,
  });
  const spriteSeen = [];
  const spriteRec = drawFormTrace(extra.form, makeRecordingAssets(spriteSeen));
  assert.ok(
    !spriteRec.fills.some((fill) => fill.style === 'rgba(10, 14, 20, 0.94)'),
    'no synthetic inline detail panel in Form 51 list view',
  );
  assert.equal(
    spriteRec.trace.filter((op) => op.role === 'detailTitle' || op.role === 'detailDescription').length,
    0,
    'Form 51 emits no inline detail text ops',
  );
  assert.ok(seenData(spriteSeen, 469).includes(0), 'Form 51 header 469:0 painted');
  assert.ok(!seenData(spriteSeen, 929).includes(0), 'Form 51 list stamp 929:0 NOT painted (hid=1 at rest)');
  assert.ok(seenData(spriteSeen, 22).includes(23), 'native 22:23 close X painted in list header');
  const backdrop = spriteRec.trace.find((op) => op.kind === 'rect' && op.role === 'backdrop');
  assert.equal(backdrop?.color, '#00436f');
  assert.equal(backdrop?.alpha, 128);
  assert.deepEqual(
    spriteRec.trace
      .filter((op) => op.role === 'folderTitle')
      .map((op) => op.text),
    ['스토리', '보너스', '프로필'],
    'Form 51 native folder rail titles painted',
  );
  const itemTitles = spriteRec.trace.filter((op) => op.role === 'itemTitle');
  assert.equal(itemTitles[0]?.text, artworkCat.items[0].title, 'first unlocked artwork title painted');
  assert.equal(itemTitles[0]?.fontSize, 38, 'Form 51 item titles use 38px slot 0');
  assert.deepEqual(
    spriteRec.trace
      .filter((op) => op.role === 'listUnlocked' || op.role === 'listTotal')
      .map((op) => [op.role, op.value]),
    [['listUnlocked', artworkCat.unlocked], ['listTotal', artworkCat.total]],
    'Form 51 bottom counter matches unlocked/total',
  );

  // Missing assets silent-skip without crashing or painting a synthetic detail panel.
  const emptyRec = drawFormTrace(extra.form, {
    spriteSet: () => null,
    spriteImage: () => null,
    imageSize: () => null,
    imageAt: () => null,
    requestSet() {},
    measure: () => 8,
  });
  assert.equal(emptyRec.draws.length, 0, 'missing assets emit no drawImage blits');
  assert.equal(emptyRec.trace.filter((op) => op.kind === 'sprite').length, 0, 'missing sprite sets emit no sprite ops');
  assert.ok(
    !emptyRec.fills.some((fill) => fill.style === 'rgba(10, 14, 20, 0.94)'),
    'missing assets paint no synthetic detail panel either',
  );
  assert.ok(emptyRec.texts.some((t) => t.text === artworkCat.items[0].title));
});

test('boost parity extra: item rows stay in right-pane columns clear of the blue sidebar', () => {
  const state = buildRoP5ExtraState(rop5TablesFixture(), true);
  const expected = [
    [ROP5_EXTRA_CATEGORY.ENDING, 485, 455, ['ExtraPrev', 'ExtraNext']],
    [ROP5_EXTRA_CATEGORY.ACHIEVEMENT, 485, 455, ['ExtraPrev', 'ExtraNext']],
    [ROP5_EXTRA_CATEGORY.ARTWORK, 415, 545, ['ExtraPrev', 'ArtworkFullscreen', 'ExtraNext']],
    [ROP5_EXTRA_CATEGORY.SOUNDTRACK, 415, 545, ['ExtraPrev', 'SoundPlayBtn', 'ExtraNext']],
  ];
  for (const [category, x, w, bottomPanels] of expected) {
    const view = createRoP5ExtraView(state, { activeCategory: category });
    const rows = rop5ExtraRows(view, 960, 640);
    const items = rows.filter((r) => r.kind === 'item');
    assert.ok(items.length > 0, `category ${category} has item rows`);
    for (const item of items) {
      assert.equal(item.rect.x, x, `category ${category} ${item.panel} x`);
      assert.equal(item.rect.w, w, `category ${category} ${item.panel} w`);
      assert.ok(item.rect.x >= (category <= 1 ? 485 : 415), `category ${category} ${item.panel} clear of sidebar`);
      assert.ok(item.rect.x > 140, `category ${category} ${item.panel} starts right of the 0..140 sidebar`);
      assert.ok(item.rect.y >= 132, `category ${category} ${item.panel} below the top close bar`);
    }
    const cancel = rows.find((r) => r.panel === 'ExtraCancel');
    assert.deepEqual({ ...cancel.rect }, { x: 830, y: 0, w: 130, h: 130 });
    for (const panel of bottomPanels) {
      const row = rows.find((r) => r.panel === panel);
      assert.ok(row, `category ${category} ${panel} exists`);
      if (panel === 'SoundPlayBtn') {
        // Jukebox row uses EXTRA_JUKEBOX_BASE (0,540,93,100), not the strip.
        assert.deepEqual({ ...row.rect }, { x: 0, y: 540, w: 93, h: 100 },
          `category ${category} ${panel} jukebox rect`);
      } else if (panel === 'ExtraPrev' || panel === 'ExtraNext') {
        const arrowX = category <= ROP5_EXTRA_CATEGORY.ACHIEVEMENT ? 614 : 622;
        assert.deepEqual({ ...row.rect }, { x: arrowX, y: panel === 'ExtraPrev' ? 90 : 476, w: 60, h: 42 });
      } else {
        assert.equal(row.rect.y, 538, `category ${category} ${panel} sits in the bottom strip`);
        assert.equal(row.rect.h, 102, `category ${category} ${panel} bottom strip height`);
      }
    }
  }
});

function tapPoint(router, x, y) {
  router.press(x, y);
  return router.release(x, y);
}

test('boost parity router: offline modals dismiss on Form 59 OK, card X, and top-right close', () => {
  const points = [
    ['form59-ok', 477, 429],
    ['form59-x', 672, 148],
    ['top-right', 895, 65],
  ];
  for (const [label, x, y] of points) {
    for (const screen of ['shop', 'invitation', 'friend']) {
      const router = makeRouter();
      assert.equal(router.open(screen, { origin: 'route' }).opened, true, `${screen} opens`);
      const closeRow = router.rowsOf(screen).find((r) => r.panel === 'CloseBtn');
      assert.ok(closeRow, `${screen} keeps the CloseBtn hit row`);
      assert.equal(closeRow.reg, 0);
      assert.deepEqual({ ...closeRow.rect }, { x: 830, y: 0, w: 130, h: 130 });
      const released = tapPoint(router, x, y);
      assert.equal(released.handled, true, `${screen} ${label} handled`);
      assert.deepEqual(router.stackOf().map((f) => f.screen), ['route'], `${screen} ${label} returns to route`);
    }
    const router = makeRouter();
    assert.equal(router.open('route').opened, true);
    tapRow(router, 'route', 'GiftBoxBtn');
    assert.deepEqual(router.stackOf().map((f) => f.screen), ['route', 'popup']);
    const released = tapPoint(router, x, y);
    assert.equal(released.handled, true, `postbox ${label} handled`);
    assert.deepEqual(router.stackOf().map((f) => f.screen), ['route'], `postbox ${label} returns to route`);
  }
});
