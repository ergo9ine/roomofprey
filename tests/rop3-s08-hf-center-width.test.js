/** S08-17: pack-3 centred HF text uses HF_GetWidth2's 1-based measurement.
 *
 *  HF_GetWidth2 @0x62e3c initialises the measured width to 1 (0x62e64), then
 *  adds REAL_WIDTH_HAN+1 per Korean glyph (0x62ec8..0x62ed0) or
 *  HF_getRealEngWidth+1 per ASCII byte (0x62ee4..0x62ef0). HF_DrawTextAnchorH
 *  0x68afc subtracts width>>1 from the anchor x (0x68b74..0x68b88), and
 *  HF_DrawTextAnchorH2 repeats that at every line (@0x68154..@0x68170).
 *
 *  The port's layout pen sum is (native width - 1), so the native centre
 *  offset is (pen+1)>>1. For the Help heading 도움말 (pen 33) at x 113 the
 *  first glyph origin is 96, not the old 97; 예 (pen 11) at its anchor is -6.
 *
 *  Drives the real production painter paintRoP3HfText (src/render/rop3/
 *  mainmenu.js), the one the Help/Yes/No/save popups use through the hftext
 *  draw op.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { paintRoP3HfText } from '../src/render/rop3/mainmenu.js';
import { paintRoP3NotebookOps } from '../src/render/rop3/notebook.js';
import { layoutRoP3Text } from '../src/render/rop3/text.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const GLYPHS = path.join(ROOT, 'public', 'assets3', 'font-glyphs.json');
const staged = fs.existsSync(GLYPHS);

function paintOrigins(text, x) {
  const origins = [];
  const ctx = { fillRect() {}, fillStyle: '' };
  const font = {
    font: {},
    layout: (value, opts) => layoutRoP3Text(value, opts),
    drawPage: (_ctx, _font, _plan, originX) => { origins.push(originX); },
  };
  paintRoP3HfText(ctx, { text, x, y: 100, color: 0xffffff, anchor: 1 }, font);
  return origins;
}

test('HF anchor-1 centring uses the native 1-based width', { skip: !staged }, () => {
  // 도움말: 3 Korean glyphs, pen sum 33 -> native width 34 -> offset 17.
  assert.deepEqual(paintOrigins('도움말', 113), [96]);
  // 예: one Korean glyph, pen sum 11 -> native width 12 -> offset 6.
  assert.deepEqual(paintOrigins('예', 120), [114]);
  // OK: two ASCII glyphs at real widths 7+7 = pen 16 -> native width 17 ->
  // offset 8 (floor(native/2)).
  assert.deepEqual(paintOrigins('OK', 120), [112]);
});

test('HF anchor-1 centring bounds per-line measurement with HF_GetWidth2 (shipped T_SKL6)', { skip: !staged }, () => {
  const linked = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'linked-text.json'), 'utf8'));
  const text = linked.banks['t/T_SKL'].entries[6].text;
  const calls = [];
  const font = {
    font: {},
    layout: (value, opts) => layoutRoP3Text(value, opts),
    drawPage: (_target, _font, page, originX, originY) => {
      calls.push({ lineIndex: page.lines[0]?.lineIndex, char: page.lines[0]?.items[0]?.char, count: page.lines[0]?.items.length, originX, originY });
    },
  };
  paintRoP3NotebookOps({}, [{ kind: 'nbpage', text, x: 120, y: 100, w: 220, color: 0xffffff, anchor: 1 }], { font });
  // Shipped T_SKL6 at center x120 and width 220 wraps across 5 lines (96 glyphs total).
  // Native HF_GetWidth2 @0x62e3c returns the prior width 211 when line 2's advance (221)
  // exceeds the bound (220) at glyph '까', so anchor 1 centres at 120 - (211 >> 1) = 15.
  assert.equal(calls.length, 5);
  assert.equal(calls[1].char, '/');
  assert.equal(calls[1].count, 23);
  assert.equal(calls[1].originX, 15);
  const totalGlyphs = calls.reduce((sum, c) => sum + c.count, 0);
  assert.equal(totalGlyphs, 96);
});

test('notebook module preserves its public API without leaking private paintNbPage', async () => {
  const notebook = await import('../src/render/rop3/notebook.js');
  assert.equal('paintNbPage' in notebook, false, 'paintNbPage must remain private to notebook.js');
});

test('S12-03: HF anchor-2 right alignment in paintRoP3NotebookOps uses the native 1-based width (HF_GetWidth2 @0x62e64, HF_DrawItemTextAnchorH2 @0x670c8)', { skip: !staged }, () => {
  const calls = [];
  const font = {
    font: {},
    layout: (value, opts) => layoutRoP3Text(value, opts),
    drawPage: (_target, _font, page, originX, originY) => {
      calls.push({ originX, originY, text: page.lines[0]?.items?.map((it) => it.char).join('') });
    },
  };
  // Shipped keyword 0 caption '감옥/류태현': pen sum 62 -> native width 63 -> anchor 226 gives origin x = 226 - 63 = 163 (was 164)
  paintRoP3NotebookOps({}, [{
    kind: 'nbpage', text: '감옥/류태현', x: 226, y: 100, w: 212, color: 0xffffff, anchor: 2,
  }], { font });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].originX, 163, 'origin x is 163 (226 - 63), not 164 (226 - 62)');
});


