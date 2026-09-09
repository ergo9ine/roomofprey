/** Pack 3 title painter — the leave-title action starts on a VALID EMPTY cell.
 *
 *  SP_drawSprite @0x8af58 draws exactly the clamped cell it is handed: the
 *  cell's part-count byte is loaded at 0x8b050 and a ZERO count branches
 *  straight to the return at 0x8afa0 (`mov r0, sb`), with no search for a
 *  later non-empty cell. s/SPR_TITLE action 5, dir 0 (the leave-title motion
 *  that Title_KeyPressed @0x3ff44 selects from idle motions 1..4, and whose
 *  cell Title_changeSprMot @0x3f8dc resets to 0) has 9 cells whose first
 *  partCount is 0 and whose second is 23. The first frame after the key must
 *  therefore paint NO TITLE parts.
 *
 *  Baseline probe: at 2ddfbaf65853b3acbb137348b5fd6fe4dc46bac3 the same call
 *  painted cell 1's 23 parts (drawSpriteCell3's firstFrame port policy).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseSpriteRecord3, getCell3, getMaxFrame3 } from '../src/resources/rop3/sprites.js';
import {
  describeRoP3TitleDraw, paintRoP3TitlePlan, titleKeyPress,
} from '../src/render/rop3/title.js';

const readJson = (name) => JSON.parse(fs.readFileSync(new URL(`../public/assets3/${name}`, import.meta.url), 'utf8'));
const spritesJson = readJson('sprites.json');
const manifest = readJson('manifest.json');

const definition = (name) => {
  const s = spritesJson.sprites.find((x) => x.name === name && x.kind === 'definition');
  assert.ok(s, `sprite definition ${name} must be staged`);
  return parseSpriteRecord3(Uint8Array.from(s.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), name);
};
const imgs = new Map(manifest.images.map((i) => [i.id, i]));
const childDims = (recordName) => {
  const r = manifest.records.find((x) => x.name === recordName);
  assert.ok(r, `image container ${recordName} must be staged`);
  return (r.imageIds ?? []).map((id) => {
    const im = imgs.get(id);
    assert.ok(im, `image ${id} must be staged`);
    return { width: im.width, height: im.height };
  });
};
const surface = (dims, id) => ({
  __id: id, width: dims.width, height: dims.height,
  px: new Uint8ClampedArray(dims.width * dims.height * 4),
});

const SPR = { TITLE: definition('s/SPR_TITLE'), PRESS: definition('s/SPR_PRESS') };
const assets = {
  sprites: SPR,
  spriteImages: {
    TITLE: childDims('i/MGR_TITLE').map((d, i) => surface(d, `title-${i}`)),
    PRESS: childDims('i/MGR_PRESS').map((d, i) => surface(d, `press-${i}`)),
  },
  banks: {
    'i/IMG_TITLE_GRA': surface({ width: 120, height: 58 }, 'gra'),
    'i/IMG_GRADE_12': surface({ width: 70, height: 82 }, 'grade'),
    'i/IMG_EA': surface({ width: 152, height: 25 }, 'ea'),
  },
};

/** The zeroed 2D-context double the pack-3 node lane uses: the wide parts run
 *  the real 565 rasterizer and only need getImageData/putImageData. */
function makeCtx() {
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1,
    fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {},
    fillRect: (x, y, w, h) => ops.push(['fillRect', x, y, w, h]),
    drawImage: (img, x, y) => ops.push(['drawImage', img?.__id ?? 'img', x, y]),
    fillText: (t, x, y) => ops.push(['fillText', t, x, y]),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (data, x, y) => ops.push(['putImageData', x, y]),
  };
  return { ctx, ops };
}

test('S20-03: s/SPR_TITLE action 5 cell 0 is a shipped empty cell (partCount 0), cell 1 is 23', () => {
  const max = getMaxFrame3(SPR.TITLE, 5, 0);
  assert.equal(max, 8, 'action 5 has nine cells (0..8)');
  assert.equal(getCell3(SPR.TITLE, 5, 0, 0).partCount, 0, 'cell 0 has zero parts');
  assert.equal(getCell3(SPR.TITLE, 5, 0, 1).partCount, 23, 'cell 1 has 23 parts');
});

test('S20-03: the idle-title key press paints SPR_TITLE action 5 cell 0 as a blank frame', () => {
  // Title_KeyPressed @0x3ff44: idle motions 1..4 -> changeSprMot(5), titleCell = 0.
  const idle = { motion: 2, titleCell: 5, pressMot: 4, pressCell: 7, flag: 1 };
  const pressed = titleKeyPress(idle);
  assert.equal(pressed.event, null);
  assert.deepEqual([pressed.state.motion, pressed.state.titleCell], [5, 0]);

  const plan = describeRoP3TitleDraw(pressed.state);
  assert.equal(plan.draws[1].sprite, 'TITLE');
  assert.equal(plan.draws[1].action, 5);
  assert.equal(plan.draws[1].cell, 0);

  const { ctx } = makeCtx();
  const audit = paintRoP3TitlePlan(ctx, plan, assets);
  const title = audit.audit.find((a) => a.kind === 'sprite' && a.sprite === 'TITLE');
  // SP_drawSprite @0x8b050-@0x8b058: partCount 0 -> return @0x8afa0, no draw.
  // At 2ddfbaf this was 23 (cell 1 drawn one cell early).
  assert.equal(title.parts, 0, 'the first leave-title frame must not draw cell 1');
});

test('S20-03: the next animation cell still paints its 23 parts', () => {
  const plan = describeRoP3TitleDraw({ motion: 5, titleCell: 1, pressMot: 5, pressCell: 1, flag: 1 });
  const { ctx } = makeCtx();
  const audit = paintRoP3TitlePlan(ctx, plan, assets);
  const title = audit.audit.find((a) => a.kind === 'sprite' && a.sprite === 'TITLE');
  assert.equal(title.parts, 23, 'cell 1 draws normally once the state reaches it');
});
