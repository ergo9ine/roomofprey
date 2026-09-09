import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createBitmapFont } from '../src/render/font.js';
import { layoutText, drawLaidOutPage } from '../src/render/text.js';
import { fnSource } from './helpers/host-input-source.js';

const asset = (name) => JSON.parse(fs.readFileSync(new URL(`../public/assets/${name}.json`, import.meta.url), 'utf8'));
const font = createBitmapFont(asset('font'));
const manifest = asset('manifest');
const images = new Map(manifest.images.map((image) => [image.id, image]));
const rpt1 = manifest.records.find((record) => record.name === 'c/RPT1').imageIds.map((id, index) => ({
  ...images.get(id), index,
}));
const descriptions = asset('catalogs').groups['6'].rows;

function renderDescription(id, pack = 1) {
  const draws = [];
  const ctx = {
    fillStyle: '#ffffff',
    fillRect() {},
    drawImage(art, x, y) { draws.push({ icon: art.index, x, y }); },
  };
  const tracedFont = {
    ...font,
    drawGlyph(context, char, x, y, color) {
      draws.push({ char, x, y });
      return font.drawGlyph(context, char, x, y, color);
    },
  };
  const context = vm.createContext({
    renderer: { ctx, font: tracedFont }, GAME_PACK: { id: pack }, layoutText, drawLaidOutPage,
  });
  vm.runInContext(fnSource('secondaryCanvasAdapter'), context);
  const adapter = context.secondaryCanvasAdapter({ rpt1 });
  adapter.text(descriptions[id].dsc, 29, 29, '#ffffff', 'left', 177);
  return draws;
}

// KeywrodDscMenu_drawText 0x4be78..0x4bebc: (29,29), width=240-63.
// ItemData_DrawText3 0x4a700 -> HF_DrawTextAnchorH3 0x47b1c:
// 0x48480..0x484ec draws each RPT1 icon at pen-3 and advances by
// Gbm_getWidth 0x3f178. These coordinates were re-derived by executing
// those APK functions with i/RDI6_touch and c/RPT1 from the original VFS.
const expectedIcons = {
  2: [[1, 26, 74], [6, 88, 104]],
  3: [[1, 26, 74], [5, 88, 119]],
  6: [[1, 135, 59], [3, 190, 104], [4, 179, 134]],
  8: [[0, 106, 59]],
  49: [[1, 171, 74], [5, 106, 89], [6, 120, 89]],
  79: [[7, 168, 59]],
};
const expectedFollowers = {
  2: [['로', 56, 74], ['.', 96, 104]],
  3: [['로', 56, 74]],
  6: [['로', 165, 59], ['.', 29, 119], ['.', 189, 134]],
  8: [['를', 129, 59]],
  49: [['나', 29, 89], ['를', 128, 89]],
  79: [['을', 178, 59]],
};

for (const [id, expected] of Object.entries(expectedIcons)) {
  test(`keyword ${id} reserves the actual inline image widths`, () => {
    const draws = renderDescription(Number(id));
    assert.deepEqual(draws.filter((draw) => 'icon' in draw).map(({ icon, x, y }) => [icon, x, y]), expected);
    for (const [char, x, y] of expectedFollowers[id]) {
      assert.ok(draws.some((draw) => draw.char === char && draw.x === x && draw.y === y), `${char} at (${x},${y})`);
    }
  });
}

test('other packs retain the existing secondary-adapter icon metrics', () => {
  const draws = renderDescription(2, 2);
  assert.ok(draws.some((draw) => draw.char === '로' && draw.x === 37 && draw.y === 74));
});
