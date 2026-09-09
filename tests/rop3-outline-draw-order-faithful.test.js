/** S09-10 — outlined menu/notebook text completes each glyph's outline and
 *  fill before advancing, like HF_DrawTextOutlineH2 @0x6522c.
 *
 *  The Hangul arm stamps one glyph's 3x3 outline through HF_DrawOutlinePixel
 *  @0x637a0 (@0x659e8..0x65a24) and then its fill through HF_DrawPixel
 *  @0x63f78 (@0x65f70/@0x65fa4). SysMenu_Render @0x57204 draws the shipped
 *  t/T_GM[1] 저장하기 at (120,223), anchor 1, white fill, outline 0x4e4842
 *  (loaded @0x571dc). A following glyph's left outline overwrites the previous
 *  glyph's rightmost ink: pixel (119,225) is outline 0x4a48, not white.
 *
 *  The old painters drew the whole line's nine outline passes and then the
 *  whole fill line, restoring that pixel to white.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { paintRoP3HfText } from '../src/render/rop3/mainmenu.js';
import { paintRoP3NotebookOps } from '../src/render/rop3/notebook.js';
import { createBitmapFont } from '../src/render/font.js';
import { layoutRoP3Text, drawRoP3Page } from '../src/render/rop3/text.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const HAVE = fs.existsSync(path.join(A3, 'font-glyphs.json')) && fs.existsSync(path.join(A3, 'linked-text.json'));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function recordTarget() {
  const pixels = new Map();
  const target = {
    fillStyle: '#000000', globalAlpha: 1,
    fillRect(x, y, w, h) {
      for (let dy = 0; dy < h; dy += 1) for (let dx = 0; dx < w; dx += 1) pixels.set(`${x + dx},${y + dy}`, target.fillStyle);
    },
    save() {}, restore() {}, translate() {}, scale() {}, drawImage() {},
  };
  return { target, pixels };
}

function orderedDraw(text) {
  const font = createBitmapFont(readJson(path.join(A3, 'font-glyphs.json')));
  return { font, layout: layoutRoP3Text, drawPage: drawRoP3Page };
}

test('selected 저장하기 keeps the overlapping outline pixel (119,225) = 0x4a48', { skip: !HAVE }, () => {
  const text = readJson(path.join(A3, 'linked-text.json')).banks['t/T_GM'].entries[1].text;
  assert.equal(text, '저장하기');
  // SysMenu_Render @0x57204: fill 0xffffff, outline 0x4e4842, centre (120,223).
  const { target, pixels } = recordTarget();
  paintRoP3HfText(target, { text, x: 120, y: 223, anchor: 1, color: 0xffffff, outline: 0x4e4842 }, orderedDraw(text));
  assert.equal(pixels.size, 470, 'same 470-pixel coverage as the original');
  assert.equal(pixels.get('119,225'), '#4a4942', 'the next glyph outline overwrote the earlier fill (565 0x4a48)');
  const colors = new Map();
  for (const c of pixels.values()) colors.set(c, (colors.get(c) ?? 0) + 1);
  assert.deepEqual([...colors.entries()].sort(), [['#4a4942', 333], ['#ffffff', 137]]);
});

test('notebook HF_DrawItemTextOutlineH2 page uses the same per-glyph order', { skip: !HAVE }, () => {
  const { target, pixels } = recordTarget();
  paintRoP3NotebookOps(target, [{
    kind: 'nbpage', text: '저장하기', x: 120, y: 223, w: 999, color: 0xffffff, outline: 0x4e4842, anchor: 1,
  }], { font: orderedDraw('저장하기') });
  assert.equal(pixels.size, 470);
  assert.equal(pixels.get('119,225'), '#4a4942');
});
