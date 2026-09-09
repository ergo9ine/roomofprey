/** S08-18: pack-3 ASCII glyph ink sits at lineY+1, not lineY+2.
 *
 *  Native HF_DrawTextAnchorH2 0x67d78, ASCII arm: 0x6874c loads the current
 *  line y (`ldr r2,[sp,#0x20]`) and 0x68758 `add r8,r2,#1` before the 11 row
 *  blits at 0x687a8; Korean glyphs use lineY+row unchanged. HF_DrawTextOutlineH2
 *  0x6522c repeats the same +1 in its ASCII branch (0x65a44..0x65aa0), so the
 *  outline pass around an ASCII glyph follows the fill.
 *
 *  The shared font module keeps its historical ASCII_BASELINE_SHIFT=2 for the
 *  other packs; the pack-3 boot builds its font with shift 1. This test boots
 *  the REAL pack-3 controller (served public/assets3 data) and reads the ink
 *  rows back from the production glyph font.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { createBitmapFont, ASCII_BASELINE_SHIFT } from '../src/render/font.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const A3 = path.join(ROOT, 'public', 'assets3');
const staged = fs.existsSync(path.join(A3, 'manifest.json')) && fs.existsSync(path.join(A3, 'font-glyphs.json'));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function pixelSet(font, ch) {
  const px = new Set();
  const ctx = { fillStyle: '', fillRect: (x, y, w, h) => { for (let dx = 0; dx < w; dx += 1) for (let dy = 0; dy < h; dy += 1) px.add(`${x + dx},${y + dy}`); } };
  font.drawGlyph(ctx, ch, 0, 0, '#ffffff');
  return px;
}

function inkRows(px) {
  const rows = new Set();
  for (const key of px) rows.add(Number(key.split(',')[1]));
  return [...rows].sort((a, b) => a - b);
}

async function bootPack3() {
  const fetchJson = async (name) => readJson(path.join(A3, name));
  const manifestJson = readJson(path.join(A3, 'manifest.json'));
  const dimensions = new Map();
  for (const img of manifestJson.images) dimensions.set(img.src, { width: img.width, height: img.height });
  const renderer = {
    ctx: { fillStyle: '', strokeStyle: '', lineWidth: 1, fillRect() {}, strokeRect() {}, drawImage() {}, beginPath() {}, rect() {}, fill() {} },
    async loadImage(src) {
      const dims = dimensions.get(src) ?? { width: 240, height: 320 };
      return { __id: src, width: dims.width, height: dims.height, px: new Uint8ClampedArray(dims.width * dims.height * 4) };
    },
  };
  return createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: () => {} });
}

test('pack-3 boot builds the glyph font with the native ASCII +1 baseline', { skip: !staged }, async () => {
  const boot = await bootPack3();
  assert.equal(boot.fontRenderable, true);
  const font = boot.pack3.glyphFont;

  // Shared default stays +2 for packs 1/2/4-6 (unchanged behaviour).
  const glyphs = readJson(path.join(A3, 'font-glyphs.json'));
  assert.equal(ASCII_BASELINE_SHIFT, 2);
  const shared = createBitmapFont(glyphs);
  const sharedRows = inkRows(pixelSet(shared, 'O'));
  const asciiIndex = ('O'.codePointAt(0) - 32) * 11;
  let firstInk = 0;
  while (firstInk < 11 && glyphs.asciiBytes[asciiIndex + firstInk] === 0) firstInk += 1;
  assert.ok(firstInk < 11, 'O has ink rows');
  assert.equal(sharedRows[0], ASCII_BASELINE_SHIFT + firstInk, 'other packs keep the +2 baseline');

  // Pack-3 font: the same glyph starts at lineY+1 (HF_DrawTextAnchorH2 ASCII).
  const rows = inkRows(pixelSet(font, 'O'));
  assert.equal(rows[0], 1 + firstInk, 'pack-3 ASCII ink starts one pixel higher');

  // Korean ink is row-aligned with the line origin in both fonts.
  const koRows = inkRows(pixelSet(font, '예'));
  assert.ok(koRows.length > 0, 'Korean glyph ink');
  assert.equal(koRows[0], 0, 'Korean glyph ink starts on the line origin (no shift)');
});
