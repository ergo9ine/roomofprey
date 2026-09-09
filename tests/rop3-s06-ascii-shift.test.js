/** S06-11: Room banners and mission toast draw ASCII glyphs at lineY + 1 (not lineY + 2).
 *
 *  Native:
 *  - HF_DrawItemTextAnchorH2 @0x670c8: ASCII arm starts ink at lineY + 1:
 *    add r8, r2, #1 at 0x67a68, HF_DrawPixel at 0x67ab8.
 *  - Map_drawMapTitle @0x74b34 calls this at lineY = CY - 1 (199), placing
 *    digit 2 in 감옥2 at Y=200 (not 201).
 *  - MissionData_drawBase @0x34694 uses the same ASCII+1 font walk.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { rop3DrawBlendText565 } from '../src/render/rop3/prim565.js';
import { createBitmapFont } from '../src/render/font.js';
import { makeCanvas } from './helpers/rop3-s06-assets.js';

test('S06-11: ASCII glyph ink starts at lineY + 1 matching native HF_DrawItemTextAnchorH2 @0x67a68', () => {
  const canvas = makeCanvas(240, 400);

  // Mock font with an ASCII glyph whose row 0 has ink
  const asciiGlyph = {
    kind: 'ascii',
    char: '2',
    rowBytes: new Uint8Array([0x80, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]),
    advance: 6,
  };
  const fontObj = {
    asciiBaselineShift: 1,
    glyphForChar: (ch) => (ch === '2' ? asciiGlyph : { kind: 'missing', advance: 11 }),
  };

  const page = {
    lines: [
      {
        lineIndex: 0,
        items: [{ kind: 'glyph', char: '2', x: 0, drawX: 0, color: '#ffffff' }],
      },
    ],
  };

  // lineY = 199 (as in GameFrame_drawTitle for CY-1 = 199)
  rop3DrawBlendText565(canvas, fontObj, page, 120, 199, '#ffffff', 255);

  const idx200 = (200 * 240 + 120) * 4;
  const idx201 = (201 * 240 + 120) * 4;

  assert.ok(canvas.px[idx200 + 3] > 0, `ASCII row 0 ink lands at Y=200 (lineY 199 + 1), got alpha ${canvas.px[idx200 + 3]}`);
  assert.equal(canvas.px[idx201 + 3], 0, `Y=201 has no ink when row 1 is 0, got alpha ${canvas.px[idx201 + 3]}`);
});

test('S06-11: createBitmapFont exposes asciiBaselineShift and prim565 honors it', () => {
  const glyphs = JSON.parse(fs.readFileSync(new URL('../public/assets3/font-glyphs.json', import.meta.url), 'utf8'));
  const font = createBitmapFont(glyphs, { asciiBaselineShift: 1 });
  assert.equal(font.asciiBaselineShift, 1, 'font exposes asciiBaselineShift 1 for pack 3');

  const canvas = makeCanvas(240, 400);
  const page = {
    lines: [
      {
        lineIndex: 0,
        items: [{ kind: 'glyph', char: '2', x: 0, drawX: 0, color: '#ffffff' }],
      },
    ],
  };
  // lineY 199 as in GameFrame_drawTitle for 감옥2
  rop3DrawBlendText565(canvas, font, page, 120, 199, '#ffffff', 255);

  const asciiIndex = ('2'.codePointAt(0) - 32) * 11;
  let firstInkRow = 0;
  while (firstInkRow < 11 && glyphs.asciiBytes[asciiIndex + firstInkRow] === 0) firstInkRow += 1;

  const expectedY = 199 + 1 + firstInkRow;
  const firstCol = [0, 1, 2, 3, 4, 5, 6, 7].find((c) => (glyphs.asciiBytes[asciiIndex + firstInkRow] & (0x80 >> c)) !== 0);
  const idxExpected = (expectedY * 240 + 120 + firstCol) * 4;

  assert.ok(canvas.px[idxExpected + 3] > 0, `first ink row lands at native Y=${expectedY}`);
});

