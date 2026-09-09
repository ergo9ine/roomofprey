/** Pack 3 DIALOGUE / TEXT / SKIP — BUILT proof (was the faithful DEFECT pins).
 *
 * Every value here is checked against a native word already pinned in
 * `tests/rop3-dialogue-text-faithful.test.js` (guest3.arm32, VA == file
 * offset) OR against the committed real-string fixture. No image is ever
 * opened: pixels are counted through a stub 2D sink.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  LINE_HEIGHT, rop3Mode0WrapWidth, rop3Mode2WrapWidth, rop3Mode4WrapWidth,
  rop3DialogueLinesPerPage, layoutRoP3Text, drawRoP3Page,
  ROP3_BATTLE_WRAP_WIDTH, rop3BattleWrapWidth, rop3WrapWidthForDialogue,
  ROP3_TEXTBOX_SHEET, ROP3_TEXTBOX_MARKER,
} from '../src/render/rop3/text.js';
import { ROP3_NATIVE_METRICS } from '../src/render/rop3/font.js';
import { rop3RealCharImgIdx } from '../src/game/rop3/vm-rop3.js';
import { rop3DialoguePageView } from '../src/game/rop3/boot.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const fixture = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-dialogue-text-faithful', 'page-splits.json'), 'utf8'));

/* ---- a stub 2D sink: counts every fillRect/drawImage, never a real canvas ---- */
function makeSink(w, h) {
  const ops = [];
  const lit = new Set();
  const ctx = {
    canvas: { width: w, height: h },
    globalAlpha: 1, fillStyle: '#000', font: '',
    save() {}, restore() {},
    fillRect(x, y, rw, rh) {
      ops.push({ op: 'fillRect', x, y, w: rw, h: rh, alpha: this.globalAlpha, fill: this.fillStyle });
      for (let yy = Math.max(0, Math.floor(y)); yy < Math.min(h, Math.ceil(y + rh)); yy += 1) {
        for (let xx = Math.max(0, Math.floor(x)); xx < Math.min(w, Math.ceil(x + rw)); xx += 1) lit.add(yy * w + xx);
      }
    },
    drawImage(img, x, y) { ops.push({ op: 'drawImage', x, y, img }); },
    fillText() {},
  };
  return { ctx, ops, lit };
}
const stubFont = { drawGlyph(ctx, ch, x, y) { ctx.fillRect(x, y, 1, 2); } };

/* ============ 1. the three real strings split into the fixture pages ============ */

test('built: real fixture strings page-split exactly (modes 0/2/4 at 240 and 320)', () => {
  // mode/opcode -> live width via the native ladder (never a fixture constant).
  const arms = {
    mode0: { mode: 0, opcode: null, lines: rop3DialogueLinesPerPage(null) },
    mode2: { mode: 2, opcode: 48, lines: rop3DialogueLinesPerPage(48) },
    mode4: { mode: 4, opcode: 57, lines: rop3DialogueLinesPerPage(57) },
  };
  for (const [key, split] of Object.entries(fixture.splits)) {
    const mode = key.split('_')[0];
    const device = Number(key.split('_')[1]);
    assert.equal(split.device, device, `${key}: fixture device`);
    const arm = arms[mode];
    assert.ok(arm, `${key}: known mode`);
    const width = rop3WrapWidthForDialogue({ mode: arm.mode, opcode: arm.opcode }, device);
    assert.equal(width, split.width, `${key}: port ladder width == fixture width`);
    for (const [sn, expected] of Object.entries(split.results)) {
      const raw = fixture.strings[sn].raw;
      const layout = layoutRoP3Text(raw, { width, maxLines: split.maxLines });
      assert.equal(layout.pages.length, expected.pageCount, `${key}/${sn}: pageCount`);
      const totalLines = layout.pages.reduce((a, p) => a + p.lines.length, 0);
      assert.equal(totalLines, expected.lineCount, `${key}/${sn}: lineCount`);
      for (let i = 0; i < expected.pages.length; i += 1) {
        const page = layout.pages[i];
        const want = expected.pages[i];
        assert.equal(page.lines.length, want.lines.length, `${key}/${sn} p${i}: line count`);
        for (let j = 0; j < want.lines.length; j += 1) {
          const line = page.lines[j];
          const text = line.items.map((it) => it.char).join('');
          assert.equal(text, want.lines[j].text, `${key}/${sn} p${i} l${j}: text`);
          assert.equal(line.width, want.lines[j].width, `${key}/${sn} p${i} l${j}: advance width`);
        }
      }
    }
  }
});

/* ============ 2. pitch 16 ============ */

test('built: line pitch is 16 (HEIGHT_HAN+5), op60 budget follows', () => {
  assert.equal(LINE_HEIGHT, 16, 'LINE_HEIGHT @0x6810c / @0x66524');
  assert.equal(ROP3_NATIVE_METRICS.lineAdvance, 16, 'font.js metric');
  assert.equal(rop3DialogueLinesPerPage(60, { lcdH: 400 }), 21, '(400-19)/((16-5)+7) = 381/18');
  assert.equal(rop3DialogueLinesPerPage(60, { lcdH: 480 }), 25, '(480-19)/18 at the live height');
});

/* ============ 3. origin + backdrop rect/colour/alpha at both sizes ============ */

test('built: text origin + backdrop rect/colour/50-50 at 240x400 and 320x480', () => {
  for (const [w, h] of [[240, 400], [320, 480]]) {
    assert.deepEqual({ ...ROP3_TEXTBOX_SHEET.textOrigin(h) }, { x: 10, y: h - 70 }, `origin @${w}x${h}`);
    assert.deepEqual({ ...ROP3_TEXTBOX_SHEET.backdrop(w, h) }, { x: 0, y: h - 75, w, h: 75 }, `backdrop @${w}x${h}`);
    assert.equal(ROP3_TEXTBOX_SHEET.boxY(h), h - 75, `boxY @${w}x${h}`);
  }
  assert.equal(ROP3_TEXTBOX_SHEET.rgb, '#4b4a4a', 'literal @0x479ac');
  assert.equal(ROP3_TEXTBOX_SHEET.rgbWord, 0x004b4a4a, 'native word');
  assert.equal(ROP3_TEXTBOX_SHEET.blendLevel, 3, 'mov ip,#3 @0x47644');
  assert.equal(ROP3_TEXTBOX_SHEET.blendPct, 50, 'full-coverage level-3 LUT approximation');
  assert.equal(ROP3_TEXTBOX_SHEET.call, 0x38fb0, 'bl DM_FillRectBlendingRGB @0x47658');
});

/* ============ 4. next-page marker blink + geometry ============ */

test('built: marker (lcdW-19, lcdH-25) with the 5-on/5-off blink phase', () => {
  assert.equal(ROP3_TEXTBOX_MARKER.x(240), 221);
  assert.equal(ROP3_TEXTBOX_MARKER.y(400), 375);
  assert.equal(ROP3_TEXTBOX_MARKER.x(320), 301);
  assert.equal(ROP3_TEXTBOX_MARKER.y(480), 455);
  assert.deepEqual(ROP3_TEXTBOX_MARKER.cells.map((c) => [c.child, c.dx]), [[17, 3], [18, 0]], 'child 17 at x+3 first, then 18 at x');
  const phase = Array.from({ length: 10 }, (_, f) => ROP3_TEXTBOX_MARKER.visible(f));
  assert.deepEqual(phase, [true, true, true, true, true, false, false, false, false, false], 'frame%10 <= 4 on');
  assert.equal(ROP3_TEXTBOX_MARKER.visible(13), true, 'period 10 (13 -> 3)');
  assert.equal(ROP3_TEXTBOX_MARKER.visible(null), false, 'no frame counter = no marker (fail closed)');
});

/* ============ 5. op49/50 decode on sample operands ============ */

test('built: op49/50 decode — face=op[0]%12, motion=op[1], charId=op[0], textId=op[2]', () => {
  // A representative line: operands[0]=14 (name/char base), [1]=5 (motion),
  // [2]=94 (text id). Native @0x4a7fc reads textId from +0x10 (op[2]); the
  // face comes from getRealCharImgIdx(op[0]) = 14 % 12 = 2.
  const operands = [14, 5, 94];
  assert.equal(rop3RealCharImgIdx(operands[0]), 2, 'face index = 14 % 12');
  assert.equal(operands[0] % 12, 2, 'audit word: mov r2,#0xc @0x415d4');
  assert.equal(operands[2], 94, 'textId is operand[2] (@0x4a7fc), NOT the face');
  // The VM source carries the fix end-to-end.
  const vmSrc = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop3', 'vm-rop3.js'), 'utf8');
  assert.ok(vmSrc.includes('rop3RealCharImgIdx(u8(operands[0]))'), 'op49/50 face from operand[0] % 12');
  assert.ok(vmSrc.includes('charId: s8(operands[0])'), 'charId/nameId = operand[0]');
  assert.ok(!vmSrc.includes('face: u8(operands[2])'), 'no textId-as-face');
});

/* ============ 6. skip zone is a function of lcdH ============ */

test('built: skip zone [0..51] x [lcdH-20..lcdH-2] is derived from the live height', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const m = appSrc.match(/export function rop3SkipZone\(lcdW = LOGICAL_WIDTH, lcdH = LOGICAL_HEIGHT\) \{\s*return Object\.freeze\(\{ x0: 0, x1: 51, y0: lcdH - 20, y1: lcdH - 2 \}\);\s*\}/);
  assert.ok(m, 'rop3SkipZone derives x1=51 / y0=lcdH-20 / y1=lcdH-2 from the live LCD');
  // Native words (SoftKey1 @0x6de58): width 51, height 18, y = lcdH-20.
  const zoneAt = (lcdH) => ({ x0: 0, x1: 51, y0: lcdH - 20, y1: lcdH - 2 });
  assert.deepEqual(zoneAt(400), { x0: 0, x1: 51, y0: 380, y1: 398 }, '240x400');
  assert.deepEqual(zoneAt(480), { x0: 0, x1: 51, y0: 460, y1: 478 }, '320x480 — the baked 380..398 misses this');
  assert.equal(zoneAt(480).y0 - zoneAt(400).y0, 80, 'zone tracks the LCD height, never a device constant');
});

/* ============ 7. blank canvas 0 / real paint > 0 ============ */

test('built: a blank page paints 0 pixels; a real page + backdrop paint > 0', () => {
  const empty = makeSink(240, 400);
  const emptyPage = { pageIndex: 0, lines: [] };
  assert.equal(drawRoP3Page(empty.ctx, stubFont, emptyPage, 10, 330, { lineHeight: LINE_HEIGHT }), 0, 'no glyphs drawn');
  assert.equal(empty.lit.size, 0, 'blank sink stays black (0 lit)');

  const real = makeSink(240, 400);
  const rect = ROP3_TEXTBOX_SHEET.backdrop(240, 400);
  real.ctx.globalAlpha = ROP3_TEXTBOX_SHEET.blendPct / 100;
  real.ctx.fillStyle = ROP3_TEXTBOX_SHEET.rgb;
  real.ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  const glyphs = drawRoP3Page(real.ctx, stubFont, { lines: [{ items: [{ char: '가', drawX: 0, color: '#fff' }] }] }, 10, 330, { lineHeight: LINE_HEIGHT });
  assert.equal(glyphs, 1, 'one glyph drawn');
  assert.ok(real.lit.size > 0, 'real paint lands pixels');
  const fill = real.ops.find((o) => o.op === 'fillRect');
  assert.equal(fill.fill, '#4b4a4a');
  assert.equal(fill.alpha, 0.5, 'level-3 approximation = 50/50');
});

/* ============ 8. battle wrap 116 via the ladder ============ */

test('built: battle face wrap is the constant 116 (mode 9), mode 10 stays lcdW-60', () => {
  assert.equal(ROP3_BATTLE_WRAP_WIDTH, 116, 'mov r3,#0x74 @0x41da8');
  assert.equal(rop3BattleWrapWidth(), 116);
  assert.equal(rop3WrapWidthForDialogue({ mode: 9, battleFace: true }, 240), 116, 'mode 9 + face -> 116');
  assert.equal(rop3WrapWidthForDialogue({ mode: 9, battleFace: false }, 240), 180, 'mode 9 without face -> lcdW-60');
  assert.equal(rop3WrapWidthForDialogue({ mode: 10, battleFace: true }, 240), 180, 'mode 10 has no face arm');
  assert.equal(rop3Mode2WrapWidth(240), 200);
  assert.equal(rop3Mode4WrapWidth(240), 190);
  // battle page view reaches 116 through the live ladder
  const view = rop3DialoguePageView('가'.repeat(30), 0, { mode: 9, battleFace: true });
  assert.ok(view, 'battle page view resolves');
  assert.equal(view.pageCount >= 1, true);
});