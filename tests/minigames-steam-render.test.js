/** ID1 steam draw-list oracle (native MiniGame_Render 0x5535c..0x55570). */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { loadSprites } from '../src/resources/sprites.js';
import {
  buildSteamDrawList,
  createSteamVisual,
  steamCellRect,
  steamHitFromPoint,
  steamSpriteOrigin,
  steamToolOrigin,
  steamVisualAdvanceAfterPaint,
  STEAM_ALPHA,
} from '../src/minigames/steam.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const sprites = loadSprites(JSON.parse(readFileSync(join(ROOT, 'public', 'assets', 'sprites.json'), 'utf8')));
const entries = [0, 1, 2, 3, 4, 5].map((i) => sprites.get(`s/_SPR_M_1_0${i}`));
const toolEntry = sprites.get('s/_SPR_M_1_06');

const draw = (heat, selected, holding, visual) => buildSteamDrawList({
  heat, selected, holding, visual, steamEntries: entries, toolEntry,
});

describe('minigames steam render: native draw list', () => {
  it('mirror child1 at (60,127); cold regions draw nothing; tool idle seq0', () => {
    const dl = draw([0, 0, 0, 0, 0, 0], 0, false, createSteamVisual());
    assert.deepEqual(
      [dl.mirror.asset, dl.mirror.child, dl.mirror.x, dl.mirror.y],
      ['i/_IMG_M_1_06', 1, 60, 127],
    );
    for (const s of dl.steams) {
      assert.equal(s.seq, null);
      assert.deepEqual(s.parts, []);
    }
    assert.deepEqual([dl.tool.asset, dl.tool.seq, dl.tool.frame, dl.tool.x, dl.tool.y],
      ['s/_SPR_M_1_06', 0, 0, 88, 162]);
    assert.ok(dl.tool.parts.length > 0);
  });

  it('stages map heat to (seq, alpha, origin): 500->(0,40), 1000->(1,110), 1500->(2,180)', () => {
    const dl = draw([500, 1000, 2000, 0, 4000, 499], 5, false, createSteamVisual());
    const byRegion = Object.fromEntries(dl.steams.map((s) => [s.region, s]));
    assert.deepEqual([byRegion[0].seq, byRegion[0].alpha], [0, 40]);
    assert.deepEqual([byRegion[1].seq, byRegion[1].alpha], [1, 110]);
    assert.deepEqual([byRegion[2].seq, byRegion[2].alpha], [2, 180]);
    assert.equal(byRegion[3].seq, null); // 0 heat: no sprite (0x553e4 stage<0 skip)
    assert.deepEqual([byRegion[4].seq, byRegion[4].alpha], [2, 180]); // capped heat still stage 2
    assert.equal(byRegion[5].seq, null); // 499 < 500 gate
    assert.deepEqual([byRegion[0].x, byRegion[0].y], [61 + 28, 111 + 35]);
    assert.deepEqual([byRegion[5].asset, byRegion[4].x, byRegion[4].y],
      ['s/_SPR_M_1_05', 61 + 28, 111 + 126]);
    assert.deepEqual(steamSpriteOrigin(5), { x: 153, y: 237 });
    assert.deepEqual([...STEAM_ALPHA], [40, 110, 180]);
  });

  it('held tool uses seq1 at the selection cursor; frame advances every 4th render', () => {
    const dl = draw([0, 0, 0, 0, 0, 0], 3, true, createSteamVisual());
    assert.equal(dl.tool.seq, 1);
    assert.deepEqual([dl.tool.x, dl.tool.y], [60 + 92, 127 + 80]);
    assert.deepEqual(steamToolOrigin(0), { x: 88, y: 162 });
    // Out-of-range stored frame normalizes to 0 for the lookup.
    const normed = draw([0, 0, 0, 0, 0, 0], 0, true, { toolFrame: 7, renderCount: 0 });
    assert.equal(normed.tool.frame, 0);
    // Advance: only every 4th paint bumps the stored frame.
    let v = createSteamVisual();
    v = steamVisualAdvanceAfterPaint(v, 0);
    assert.deepEqual([v.toolFrame, v.renderCount], [0, 1]);
    v = steamVisualAdvanceAfterPaint(v, 0);
    v = steamVisualAdvanceAfterPaint(v, 0);
    assert.equal(v.renderCount, 3);
    v = steamVisualAdvanceAfterPaint(v, 2);
    assert.deepEqual([v.toolFrame, v.renderCount], [3, 4]);
  });

  it('six 60x48 cells map (y-127)/48*2+(x-60)/60 (touch 0x53354..0x533e8)', () => {
    assert.deepEqual(steamCellRect(0), { x: 60, y: 127, w: 60, h: 48 });
    assert.deepEqual(steamCellRect(5), { x: 120, y: 223, w: 60, h: 48 });
    assert.equal(steamHitFromPoint(90, 151), 0);
    assert.equal(steamHitFromPoint(150, 151), 1);
    assert.equal(steamHitFromPoint(90, 199), 2);
    assert.equal(steamHitFromPoint(59, 151), null);
    // Approved ROP1-B131 (S14-02): MiniGame_checkTouchRegion 0x52cbc..0x52cf4 includes x=180; the port's 120x146 picture is x<180.
    assert.equal(steamHitFromPoint(179, 151), 1);
    assert.equal(steamHitFromPoint(180, 151), null);
    assert.equal(steamHitFromPoint(90, 126), null);
    assert.equal(steamHitFromPoint(90, 274), null);
    assert.equal(steamHitFromPoint(90, 273), null);
    assert.equal(steamHitFromPoint(90, 272), 4);
    assert.equal(steamHitFromPoint(150, 271), 5);
  });
});
