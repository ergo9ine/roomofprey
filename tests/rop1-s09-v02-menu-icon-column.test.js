/** S09-V02: Approved ROP1-B164 MENU icon must fit the text column.
 *
 * Native evidence (assets/guest/libroomofprey1.arm32):
 * - HF_DrawTextAnchorH3 0x47b1c inline-icon arm 0x48480..0x484ec draws
 *   c/RPT1[letter-'a'] at pixelPen-3 (0x4848c sub r7,r6,#3, anchor 9) and
 *   advances by Gbm_getWidth (0x484b8/0x484c8). The wrap test before it
 *   (0x47e04..0x47e14, pen+6 > width) counts an icon as a 7px character.
 *   The APK's icon i (c/RPT1[8], 10x10) therefore fits at x 204..213 on
 *   map 106 text 36 line y=56 (L/P before 196, drawX 193).
 * - EventMgr_setTextScript 0x37584 opcode-39 arm (EventMgr_setTextBox
 *   0x36bf4..0x36c14) makes a 218px column from x 11 (11..228).
 *
 * Port defect: Approved ROP1-B164 substitutes c/RPT1[1] b (30x9 MENU soft
 * key) for i, and with the native 6px wrap the 30px art stayed on the same
 * line at x 204..233 (5px past x 228). The fix (pack 1, map 106 text 36
 * only) measures that one substituted icon by its real advance in the
 * draw wrap test, so it moves to the next line and every other icon and
 * page stays exactly as before.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createBitmapFont } from '../src/render/font.js';
import { layoutText } from '../src/render/text.js';
import { dialogueLayout, exactIconAdvances } from '../src/render/scene.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const mapsDoc = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const font = createBitmapFont(JSON.parse(fs.readFileSync(new URL('../public/assets/font.json', import.meta.url), 'utf8')));
const imageById = new Map(manifest.images.map((image) => [image.id, image]));
const rpt1 = manifest.records.find((r) => r.name === 'c/RPT1');
const iconWidths = exactIconAdvances(rpt1.imageIds.slice(0, 9).map((id) => imageById.get(id).width));

const shipped = mapsDoc.maps.find((m) => m.id === 106).strings.entries.find((e) => e.id === 36).text;
const snap = { dialogue: { mode: 1, profileId: 0, textId: 36, face: null, closeup: null, rawText: '' }, mapId: 106 };
const layout = dialogueLayout(snap, false);
assert.equal(layout.origin.x, 11);
assert.equal(layout.wrapWidth, 218);
const COL_LEFT = layout.origin.x;
const COL_RIGHT = layout.origin.x + layout.wrapWidth - 1;

function layout10636(packId = 1, mapId = 106, textId = 36) {
  return layoutText(shipped, {
    font, width: layout.wrapWidth, maxLines: layout.maxLines,
    lineHeight: layout.lineHeight, align: 'left', iconAdvance: iconWidths,
    packId, mapId, textId, mode: 1, profileId: 0, face: null, closeup: null,
  });
}

test('S09-V02 map 106 text 36: every icon stays inside the column x 11..228', () => {
  const laid = layout10636(1, 106, 36);
  assert.equal(laid.pages.length, 1);
  const icons = [];
  for (const line of laid.pages[0].lines) {
    for (const it of line.items) {
      if (it.kind !== 'icon') continue;
      const left = layout.origin.x + it.drawX;
      const right = left + it.advance - 1;
      icons.push([it.letter, it.iconIndex, left, right, line.lineIndex]);
      assert.ok(left >= COL_LEFT - 3, `icon ${it.letter} left ${left} may start at most -3`);
      assert.ok(right <= COL_RIGHT, `icon ${it.letter} right ${right} must be <= ${COL_RIGHT}`);
    }
  }
  assert.deepEqual(icons.map((i) => i[0]), ['b', 'f', 'g']);
  // The substituted MENU icon wrapped: b opens line 4 at drawX -3 (8..37).
  const b = icons[0];
  assert.equal(b[1], 1);
  assert.equal(b[2], 8);
  assert.equal(b[3], 37);
  assert.equal(b[4], 4);
  // No glyph or icon of the page crosses the right edge.
  for (const line of laid.pages[0].lines) {
    for (const it of line.items) {
      if (it.kind === 'icon') continue;
      assert.ok(layout.origin.x + it.drawX + it.advance - 1 <= COL_RIGHT, `glyph ${JSON.stringify(it.char)} must fit`);
    }
  }
});

test('S09-V02 page stays one page of eight lines with the moved breaks', () => {
  const laid = layout10636(1, 106, 36);
  assert.equal(laid.pages.length, 1);
  assert.equal(laid.pages[0].lines.length, 8);
  // Same token sequence, only the break moved: the icon is first on line 4.
  const line3 = laid.pages[0].lines[3];
  assert.ok(!line3.items.some((it) => it.kind === 'icon'));
  assert.equal(line3.width, 196);
  const line4 = laid.pages[0].lines[4];
  assert.equal(line4.items[0].kind, 'icon');
  assert.equal(line4.items[0].letter, 'b');
  assert.equal(line4.width, 215);
  // Pagination domain (maxLines 3 geometry) also stays 3 pages of 3/3/2.
  const laid3 = layoutText(shipped, {
    font, width: 218, maxLines: 3, lineHeight: 15, align: 'left',
    iconAdvance: iconWidths, packId: 1, mapId: 106, textId: 36, mode: 1,
  });
  assert.deepEqual(laid3.pages.map((p) => p.lines.length), [3, 3, 2]);
});

test('S09-V02 other icons and other pages are unchanged', () => {
  // Pack 2 keeps the APK letter i on its original line (no wrap fix).
  const shippedLaid = layout10636(2, 106, 36);
  const iIcons = shippedLaid.pages[0].lines.flatMap((l) => l.items).filter((it) => it.kind === 'icon');
  assert.deepEqual(iIcons.map((it) => [it.letter, layout.origin.x + it.drawX, layout.origin.x + it.drawX + it.advance - 1]), [
    ['i', 204, 213], ['f', 37, 46], ['g', 51, 58],
  ]);
  // A different string with the same ids is not in scope: no fix flag.
  const other = layoutText('선택 대기 중에는 b나', {
    font, width: 218, maxLines: 22, lineHeight: 15, align: 'left',
    iconAdvance: iconWidths, packId: 1, mapId: 106, textId: 35, mode: 1,
  });
  // textId 35 is not the B164 string; the icon (if tokenized) keeps the
  // native wrap. It is far from the edge, so assert it stays on line 0.
  assert.equal(other.pages[0].lines.length, 1);
  // Omitted ids with the exact shipped text see the same fix as production.
  const omitted = layoutText(shipped, {
    font, width: layout.wrapWidth, maxLines: layout.maxLines,
    lineHeight: layout.lineHeight, align: 'left', iconAdvance: iconWidths,
    packId: 1, mode: 1,
  });
  assert.deepEqual(
    omitted.pages[0].lines.map((l) => l.items.map((it) => (it.kind === 'icon' ? `[${it.letter}]` : it.char))),
    layout10636(1, 106, 36).pages[0].lines.map((l) => l.items.map((it) => (it.kind === 'icon' ? `[${it.letter}]` : it.char))),
    'omitted ids match production by exact text',
  );
});
