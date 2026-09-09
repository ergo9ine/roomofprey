/** S11-05 — Item-related mission toast text is shifted one pixel to the right.
 *
 *  Native re-derivation (guest3.arm32):
 *   - HF_GetWidth2 @0x62e3c:
 *     0x62e64: mov sl, #1 (0xe3a0a001) — initializes measured line width to 1.
 *     Accumulates glyph advances; returns measured width if next > maxW or at end.
 *   - MissionData_drawBase @0x34694:
 *     0x34848: mov r3, #0x6e (maxW = 110 for mission title)
 *     0x3484c: sub r1, fp, #0x1e (x - 30)
 *     0x34854: bl #0x6a3d4 (HF_DrawItemTextAnchorH2, which subtracts HF_GetWidth2 width)
 *     For mission 1 title "분해의 기본", native measured width is 60 (glyph advances 59 + 1),
 *     giving title origin x = 210 - 60 = 150 when popup x = 240.
 *
 *  Port defect:
 *   - paintRoP3MissionPop subtracted `line.width` (59) directly instead of the native
 *     measured width `rop3HfLineWidth(line, 110)` (60), shifting the text 1 pixel
 *     to the right (origin at 151 instead of 150).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describeRoP3MissionPopDraw, paintRoP3MissionPop } from '../src/render/rop3/missionpop.js';
import { makeCanvas } from './helpers/rop3-s06-assets.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('S11-05 native words: HF_GetWidth2 starts width at 1; MissionData_drawBase uses maxW 110 and x-30', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  // HF_GetWidth2 @0x62e3c: 0x62e64 mov sl, #1
  assert.equal(BIN.readUInt32LE(0x62e64), 0xe3a0a001, 'mov sl, #1 @0x62e64');
  // MissionData_drawBase @0x34694:
  // 0x34848: mov r3, #0x6e (110)
  assert.equal(BIN.readUInt32LE(0x34848), 0xe3a0306e, 'mov r3, #0x6e @0x34848');
  // 0x3484c: sub r1, fp, #0x1e
  assert.equal(BIN.readUInt32LE(0x3484c), 0xe24b101e, 'sub r1, fp, #0x1e @0x3484c');
  // 0x34854: bl #0x6a3d4
  assert.equal(BIN.readUInt32LE(0x34854), 0xeb00d6de, 'bl HF_DrawItemTextAnchorH2 @0x34854');
});

test('S11-05: mission toast title aligns to x = op.x - rop3HfLineWidth(line, 110)', () => {
  const bytes = new Uint8Array(22);
  bytes[0] = 0x80; // top-left pixel set
  const glyph = { kind: 'korean', index: 0, unicode: '분', bytes, advance: 11 };

  const line = {
    width: 59,
    lineIndex: 0,
    items: [
      { kind: 'glyph', char: '분', x: 0, drawX: 0, advance: 11, color: '#a7a090', glyph },
      { kind: 'glyph', char: '해', x: 11, drawX: 11, advance: 11, color: '#a7a090', glyph },
      { kind: 'glyph', char: '의', x: 22, drawX: 22, advance: 11, color: '#a7a090', glyph },
      { kind: 'glyph', char: ' ', x: 33, drawX: 33, advance: 4, color: '#a7a090', glyph },
      { kind: 'glyph', char: '기', x: 37, drawX: 37, advance: 11, color: '#a7a090', glyph },
      { kind: 'glyph', char: '본', x: 48, drawX: 48, advance: 11, color: '#a7a090', glyph },
    ],
  };

  const font = {
    font: { glyphForChar: () => glyph },
    layout: () => ({ pages: [{ lines: [line] }] }),
    drawPage: () => { throw new Error('must use 565 pixel path'); },
  };

  const canvas = makeCanvas(240, 400);
  const frame = { x: 240, y: 8, alpha: 100, alpha2: 100, id: 1 };
  const ops = describeRoP3MissionPopDraw(frame).filter((o) => o.kind === 'text' && o.role === 'title');

  paintRoP3MissionPop(canvas, ops, { font, text: () => '분해의 기본' });

  const wordAt = (x, y) => {
    const d = (y * 240 + x) * 4;
    return ((canvas.px[d] >> 3) << 11) | ((canvas.px[d + 1] >> 2) << 5) | (canvas.px[d + 2] >> 3);
  };

  // Popup x is 240; title dx is -30 -> op.x is 210.
  // Native width is 60 -> text origin is 150, so the first pixel is at (150, 21).
  // At base: subtracted line.width (59) -> text origin was 151, leaving (150, 21) unpainted.
  assert.notEqual(wordAt(150, 21), 0, 'first glyph pixel must be painted at native origin x=150, not shifted to 151');
});
