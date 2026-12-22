// Issue #07: field plan culls by PAINTED footprint, not the SLM record
// box. Real views map3/map111: their uid=1 room sprites record 64x64 but
// paint 1536x768 / 2385x768, so the old record-box cull dropped the whole
// background once the camera passed 64px. Footprint resolvers arrive via
// the painter-assets shape ({spriteSet, imageSize}); without them the
// record-box fallback (and true-offscreen culling) is preserved.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  parseRoP5Field, createRoP5FieldView, planRoP5Field, roP5FieldViewPlan,
  resolveRoP5SpriteFootprint, resolveRoP5ImageFootprint,
  roP5FieldElementCullRect, roP5FieldRectVisibleInViewport,
} from '../../../src/packs/rop5/render/field.js';
import { parseRoP5SpriteSet } from '../../../src/packs/rop5/render/sprite.js';
import { createRop5AssetLoader } from '../../../src/packs/rop5/resources/assets.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SLM_DIR = path.join(ROOT, 'public', 'assets5', 'blobs', 'slm.png');
const SPR_DIR = path.join(ROOT, 'public', 'assets5', 'blobs', 'sprite.png');
const loader = createRop5AssetLoader({
  fetchBytes: async (rel) => fs.readFileSync(path.join(ROOT, 'public', 'assets5', rel)),
});

let assetsPromise = null;
function realAssets() {
  assetsPromise ??= (async () => {
    const parsed = new Map();
    const sizes = new Map();
    for (const setNo of [75, 773]) {
      const bytes = fs.readFileSync(path.join(SPR_DIR, `1_${setNo}.bin`));
      let set;
      try { set = parseRoP5SpriteSet(bytes, setNo); }
      catch { set = parseRoP5SpriteSet(bytes, setNo, { allowTrailing: true }); }
      parsed.set(setNo, set);
      const imgSet = set.header.imageSetNo;
      for (const frame of set.frames ?? []) {
        for (const part of frame.parts ?? []) {
          const key = `${imgSet}/${part.image}`;
          if (!sizes.has(key)) {
            const im = await loader.loadImage(imgSet, part.image);
            sizes.set(key, { w: im.w, h: im.h });
          }
        }
      }
    }
    return {
      spriteSet: (n) => parsed.get(n) ?? null,
      imageSize: (setNo, imgNo) => {
        const set = parsed.get(setNo);
        return set ? (sizes.get(`${set.header.imageSetNo}/${imgNo}`) ?? null) : null;
      },
      imageAt: () => null,
      spriteImage: () => null,
    };
  })();
  return assetsPromise;
}

function fieldOf(fid) {
  return parseRoP5Field(fs.readFileSync(path.join(SLM_DIR, `1_${fid}.bin`)));
}

function viewAt(fid, { x = 0, y = 0, zoomPct = 100 } = {}) {
  const view = createRoP5FieldView(fieldOf(fid));
  return { ...view, camera: { ...view.camera, x, y, zoomPct } };
}

const spriteOp = (plan, elemIndex) => plan.ops.find((o) => o.kind === 'sprite' && o.elemIndex === elemIndex);
const planned = (plan, elemIndex) => plan.elements.some((e) => e.index === elemIndex);

test('audit #07: real room footprints are full-field despite the 64x64 record box', async () => {
  const assets = await realAssets();
  const cases = [[3, 1, 1536], [111, 1, 2385]];
  for (const [fid, elemIndex, width] of cases) {
    const bg = fieldOf(fid).elements[elemIndex];
    assert.equal(bg.uid, 1);
    assert.deepEqual([bg.w, bg.h], [64, 64], `map${fid} record box stays 64x64 (game data untouched)`);
    assert.deepEqual(
      resolveRoP5SpriteFootprint(bg, assets),
      { minX: 0, minY: 0, maxX: width, maxY: 768 },
      `map${fid} painted footprint`,
    );
  }
});

test('audit #07: map3 background survives cam 64 (edge), 65 (regression) and the right/bottom extreme', async () => {
  const assets = await realAssets();
  for (const [x, y] of [[0, 0], [64, 0], [0, 64], [64, 64], [65, 0], [0, 65], [65, 65], [294, 128], [576, 128]]) {
    const plan = roP5FieldViewPlan(viewAt(3, { x, y }), { assets });
    const op = spriteOp(plan, 1);
    assert.ok(op, `map3 bg op at cam(${x},${y})`);
    assert.equal(op.x, 0 - x);
    assert.equal(op.y, 0 - y);
    assert.ok(planned(plan, 1), `map3 bg planned at cam(${x},${y})`);
  }
});

test('audit #07: map111 background and suspect hit-sprites survive the right extreme', async () => {
  const assets = await realAssets();
  for (const [x, y] of [[65, 0], [1425, 128], [1425, 0]]) {
    const plan = roP5FieldViewPlan(viewAt(111, { x, y }), { assets });
    const op = spriteOp(plan, 1);
    assert.ok(op, `map111 bg op at cam(${x},${y})`);
    assert.equal(op.x, -x);
  }
  // uid16 suspect element (idx16, record 270x381 at x1323): planned at the
  // right extreme where its screen box is onscreen.
  const plan = roP5FieldViewPlan(viewAt(111, { x: 1425, y: 128 }), { assets });
  assert.ok(planned(plan, 16), 'map111 uid16 planned at right extreme');
});

test('audit #07: footprint edge is exact — kept touching the viewport edge, culled one pixel beyond', async () => {
  const assets = await realAssets();
  const field = fieldOf(3);
  const at = (x) => planRoP5Field(field, { x, y: 0, viewW: 960, viewH: 640, zoomPct: 100 }, { assets });
  assert.ok(planned(at(64), 1), 'camX == x+w (old boundary) kept');
  assert.ok(planned(at(65), 1), 'camX == x+w+1 kept by footprint (the bug)');
  assert.ok(planned(at(1536), 1), 'footprint right edge touching viewport left edge kept');
  assert.equal(planned(at(1537), 1), false, 'one pixel past the footprint: truly offscreen');
});

test('audit #07: truly offscreen sprites stay culled (record and footprint both outside)', async () => {
  const assets = await realAssets();
  // map3 idx2 sits at x1470: offscreen at cam0 by record and by art.
  const plan = roP5FieldViewPlan(viewAt(3, { x: 0, y: 0 }), { assets });
  assert.equal(planned(plan, 2), false);
  assert.equal(spriteOp(plan, 2), undefined);
  // Triggers paint their record box: unchanged culling.
  const field = fieldOf(3);
  const trigger = field.elements.find((e) => e.type === 5 && e.x > 1200);
  assert.ok(trigger, 'map3 has a far-right trigger');
  assert.equal(planned(planRoP5Field(field, { x: 0, y: 0, viewW: 960, viewH: 640, zoomPct: 100 }, { assets }), trigger.index), false);
});

// --- synthetic sprite set: cut offset + frame-part offsets/sizes --------
function fakeSpriteSet({ cutDx = -30, cutDy = 5, parts }) {
  return {
    links: [{ flags: 0 }],
    frames: [{
      linkIdx: 0,
      parts: parts.map((p) => ({ link: 0, flip: 0, ...p })),
    }],
    spriteDatas: [{ unknown1: 0, cuts: [{ frame: 0, dx: cutDx, dy: cutDy, link: 0 }] }],
  };
}
const fakeAssets = {
  spriteSet: (n) => (n === 9
    ? fakeSpriteSet({ parts: [
      { image: 0, dx: 10, dy: 20 },
      { image: 1, dx: 100, dy: 0 },
    ] })
    : null),
  imageSize: (setNo, imgNo) => (imgNo === 0 ? { w: 50, h: 40 } : { w: 60, h: 30 }),
  imageAt: () => null,
};
function fakeField(elements) {
  return { width: 3000, height: 900, elements };
}
const fakeSpriteElem = (index, x, y, patch = {}) => ({
  index, uid: index + 1, type: 4, kind: 'sprite', x, y, w: 64, h: 64,
  setNo: 9, motion: 0, cutIdx: 0, ...patch,
});

test('audit #07: sprite footprint accounts for cut anchor and frame-part offsets', () => {
  const elem = fakeSpriteElem(0, 0, 0);
  // cut(-30,5) + part0(10,20) 50x40 -> (-20,25)-(30,65);
  // cut + part1(100,0) 60x30 -> (70,5)-(130,35).
  assert.deepEqual(resolveRoP5SpriteFootprint(elem, fakeAssets), { minX: -20, minY: 5, maxX: 130, maxY: 65 });
});

test('audit #07: synthetic sprite kept by footprint past its record box, culled past both', () => {
  const field = fakeField([
    fakeSpriteElem(0, 0, 0),
    fakeSpriteElem(1, 2000, 0),
    fakeSpriteElem(2, -500, 300),
  ]);
  const at = (x) => planRoP5Field(field, { x, y: 0, viewW: 960, viewH: 640, zoomPct: 100 }, { assets: fakeAssets });
  assert.ok(planned(at(0), 0));
  assert.equal(planned(at(0), 1), false, 'far-right sprite truly offscreen');
  assert.equal(planned(at(0), 2), false, 'far-left sprite truly offscreen');
  assert.ok(planned(at(100), 0), 'record box gone (-100+64<0) but footprint still onscreen');
  assert.ok(planned(at(130), 0), 'footprint edge touching viewport edge');
  assert.equal(planned(at(131), 0), false, 'past footprint and record box');
});

test('audit #07: image elements cull by native image size, with record-box fallback', () => {
  const elem = { index: 0, uid: 1, type: 8, kind: 'image', x: 0, y: 0, w: 64, h: 64, setNo: 5, imgNo: 2 };
  const assets = {
    imageAt: (s, i) => (s === 5 && i === 2 ? { w: 512, h: 256 } : null),
    imageSize: () => ({ w: 12, h: 12 }), // unrelated sprite with the same set number
  };
  // >=256px art gets the painter's 1px layer bleed (fieldImageBox).
  assert.deepEqual(resolveRoP5ImageFootprint(elem, assets), { minX: -1, minY: -1, maxX: 513, maxY: 257 });
  const field = fakeField([elem]);
  const at = (x, a) => planRoP5Field(field, { x, y: 0, viewW: 960, viewH: 640, zoomPct: 100 }, a ? { assets: a } : {});
  assert.ok(planned(at(400, assets), 0), '512-wide image still visible at cam400');
  assert.equal(planned(at(600, assets), 0), false, 'past the image footprint');
  assert.equal(planned(at(400, null), 0), false, 'assetless fallback keeps record-box behaviour');
  assert.ok(planned(at(0, null), 0));
});

test('audit #07: zoom < 100 expands the cull viewport (elements zoom into view)', async () => {
  const assets = await realAssets();
  // Synthetic 64px sprite at x=1000: offscreen at 100% zoom, onscreen at
  // 50% (pre-zoom visible rect grows to [-480,1440]).
  const onePart = {
    spriteSet: () => fakeSpriteSet({
      cutDx: 0, cutDy: 0, parts: [{ image: 0, dx: 0, dy: 0 }],
    }),
    imageSize: () => ({ w: 64, h: 64 }),
    imageAt: () => null,
  };
  const field = fakeField([{ ...fakeSpriteElem(0, 1000, 0), setNo: 3 }]);
  const at = (zoomPct) => planRoP5Field(
    field, { x: 0, y: 0, viewW: 960, viewH: 640, zoomPct }, { assets: onePart },
  );
  assert.equal(planned(at(100), 0), false);
  assert.ok(planned(at(50), 0), 'kept under zoom<100 expansion');
  assert.equal(planned(at(200), 0), false, 'zoom>=100 keeps the plain viewport test');
  // Rect helper pins the asymmetry: shrink never applied above 100.
  const rect = { minX: 1000, minY: 0, maxX: 1064, maxY: 64 };
  assert.equal(roP5FieldRectVisibleInViewport(rect, 960, 640, 100), false);
  assert.equal(roP5FieldRectVisibleInViewport(rect, 960, 640, 50), true);
  assert.equal(roP5FieldRectVisibleInViewport(rect, 960, 640, 200), false);
  const kept = { minX: 800, minY: 0, maxX: 864, maxY: 64 };
  assert.equal(roP5FieldRectVisibleInViewport(kept, 960, 640, 200), true, 'zoom>100 does not shrink the test rect');
  // Real view under zoom: map3 bg present at zoom150 panned right.
  const plan = roP5FieldViewPlan(viewAt(3, { x: 576, y: 117, zoomPct: 150 }), { assets });
  assert.ok(spriteOp(plan, 1), 'map3 bg under zoom150 at cam(576,117)');
  assert.equal(spriteOp(plan, 1).zoomPct, 150);
});

test('audit #07: visibility and objShow gates still drop the op after planning', async () => {
  const assets = await realAssets();
  const hidden = viewAt(3, { x: 576, y: 128 });
  hidden.objects = hidden.objects.map((o) => (o.index === 1 ? { ...o, visible: false } : o));
  const hiddenPlan = roP5FieldViewPlan(hidden, { assets });
  assert.equal(spriteOp(hiddenPlan, 1), undefined, 'invisible bg emits no op');
  const gated = roP5FieldViewPlan(viewAt(3, { x: 576, y: 128 }), { assets, objShow: () => 0 });
  assert.equal(spriteOp(gated, 1), undefined, 'objShow!=1 emits no op');
  // Spotlight (lighting) op is unaffected by the cull change.
  const lit = roP5FieldViewPlan(viewAt(3, { x: 576, y: 128 }), {
    assets, cameraSpotlight: { cx: 800, cy: 300, r: 120 },
  });
  assert.ok(spriteOp(lit, 1), 'bg present alongside spotlight');
  assert.ok(lit.ops.some((o) => o.kind === 'camera-spotlight'), 'spotlight op still planned');
});

test('audit #07: asynchronously loaded / failing resolvers fall back without throwing', async () => {
  const pending = { spriteSet: () => null, imageSize: () => null, imageAt: () => null };
  const at65 = (a) => roP5FieldViewPlan(viewAt(3, { x: 65, y: 0 }), a ? { assets: a } : {});
  assert.doesNotThrow(() => at65(pending));
  assert.equal(spriteOp(at65(pending), 1), undefined, 'still-loading art: record fallback, painter would skip anyway');
  const throwing = {
    spriteSet: () => { throw new Error('not loaded'); },
    imageSize: () => { throw new Error('not loaded'); },
  };
  assert.doesNotThrow(() => at65(throwing));
  const assets = await realAssets();
  assert.ok(spriteOp(at65(assets), 1), 'same view plans the bg once art resolves (no stale cache)');
});

test('audit #07: resolvers attach to the view (createRoP5FieldView opts / view fields)', async () => {
  const assets = await realAssets();
  const attached = createRoP5FieldView(fieldOf(3), { assets });
  const view = { ...attached, camera: { ...attached.camera, x: 65, y: 0, zoomPct: 100 } };
  assert.ok(spriteOp(roP5FieldViewPlan(view, {}), 1), 'view.assets drives the footprint cull');
  const bare = viewAt(3, { x: 65, y: 0 });
  assert.ok(
    spriteOp(roP5FieldViewPlan({ ...bare, spriteSet: assets.spriteSet, imageSize: assets.imageSize }, {}), 1),
    'view.spriteSet/imageSize fallback (touch-target precedent)',
  );
  assert.ok(
    spriteOp(roP5FieldViewPlan(bare, { spriteSet: assets.spriteSet, imageSize: assets.imageSize }), 1),
    'opts.spriteSet/imageSize direct',
  );
});

test('audit #07: cull-rect helper unions record box and footprint', () => {
  const elem = fakeSpriteElem(0, 0, 0);
  const rect = roP5FieldElementCullRect(elem, 100, 50, fakeAssets);
  // record (100,50)-(164,114); footprint abs (80,55)-(230,115): union keeps both extents.
  assert.deepEqual(rect, { minX: 80, minY: 50, maxX: 230, maxY: 115 });
  const recordOnly = roP5FieldElementCullRect(elem, 100, 50, null);
  assert.deepEqual(recordOnly, { minX: 100, minY: 50, maxX: 164, maxY: 114 });
});
