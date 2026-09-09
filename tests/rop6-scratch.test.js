// P6-C24: the scratch raster (src/render/rop6/scratch.js) against the native
// MiniGame_Scratch::__ProcImageScratch @T 0x1f92d8 + __Update @T 0x1f97b0
// (THEATER ELF, re-read for this batch; pools 25/255/10/100 @0x1f9624-30,
// 17.5 @0x1f9aa4, 80.0 @0x1f9aac, 0.5 @0x1f9ab0).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { createRoP6Minigame } from '../src/render/rop6/minigame.js';
import { createRop6AssetLoader } from '../src/render/rop6/assets.js';
import {
  ROP6_SCRATCH_TILES,
  ROP6_SCRATCH_STEP,
  ROP6_SCRATCH_COMPLETE_AT,
  ROP6_SCRATCH_ORIGIN,
  roP6ScratchDabAlpha,
  roP6ScratchDabPoints,
  createRoP6ScratchRaster,
} from '../src/render/rop6/scratch.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const A6 = path.join(ROOT, 'public', 'assets6');

test('shipped FG tiles are the two staged 100x300 set-32 images at x 0/448', async () => {
  const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
  const man = JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8'));
  const assets = createRop6AssetLoader({ fetchBytes, manifest: man });
  assert.equal(ROP6_SCRATCH_TILES.length, 2);
  for (const [i, img] of [2, 3].entries()) {
    const im = await assets.loadImage(32, img);
    assert.equal(im.w, 100, `img${img} w`);
    assert.equal(im.h, 300, `img${img} h`);
    assert.equal(ROP6_SCRATCH_TILES[i].w, im.w);
    assert.equal(ROP6_SCRATCH_TILES[i].h, im.h);
  }
  assert.deepEqual(ROP6_SCRATCH_TILES.map((t) => [t.x, t.y]), [[0, 0], [448, 0]]);
  assert.equal(ROP6_SCRATCH_STEP, 17.5); // pool @0x1f9aa4
  assert.equal(ROP6_SCRATCH_COMPLETE_AT, 80); // pool @0x1f9aac, bge @0x1f98fa
});

test('dab alpha: integer disk d2<=1224, inner d2<=624 full, ring trunc((35-dist)*255/10)', () => {
  // native: cmp #0x4c8/bgt @0x1f957a-7e; cmp #0x270/mov #0xff/ble @0x1f9580-88;
  // ring vsub/vmul/vdiv/vcvt.s32 @0x1f95a8-b8, min(.,255) @0x1f95c2-c8.
  assert.equal(roP6ScratchDabAlpha(0, 0), 255);
  assert.equal(roP6ScratchDabAlpha(24, 0), 255); // d2=576 <= 624
  assert.equal(roP6ScratchDabAlpha(24, 7), 255); // d2=625 ring, dist=25 -> trunc(10*25.5)=255
  assert.equal(roP6ScratchDabAlpha(25, 0), 255); // dist=25 ring -> 255
  assert.equal(roP6ScratchDabAlpha(26, 0), 229); // trunc(9*25.5)=trunc(229.5)
  assert.equal(roP6ScratchDabAlpha(30, 0), 127); // trunc(5*25.5)=trunc(127.5)
  assert.equal(roP6ScratchDabAlpha(24, 8), 247); // d2=640, dist=25.298.. -> trunc(247.39..)
  assert.equal(roP6ScratchDabAlpha(34, 0), 25); // trunc(1*25.5)
  assert.equal(roP6ScratchDabAlpha(34, 7), 7); // d2=1205, dist=34.7128.. -> trunc(7.32..)
  assert.equal(roP6ScratchDabAlpha(35, 0), 0); // d2=1225 > 1224
  assert.equal(roP6ScratchDabAlpha(0, 35), 0);
  assert.equal(roP6ScratchDabAlpha(25, 25), 0); // d2=1250 > 1224
  assert.equal(roP6ScratchDabAlpha(24, 24), 27); // d2=1152, dist=33.941.. -> trunc(27.0..)
});

test('subdivision: D>17.5 -> N=trunc(D/17.5) interpolated (+0.5 trunc) + endpoint; else endpoint only', () => {
  // native __Update @0x1f9890 bhi, @0x1f9996-9a42 (step D/(N+1) @0x1f99ec,
  // +0.5 pool @0x1f9ab0 then vcvt.s32 @0x1f9a0e/12, endpoint @0x1f9a42).
  const xs = (pts) => pts.map((p) => [p.x, p.y]);
  assert.deepEqual(xs(roP6ScratchDabPoints(0, 0, 17, 0)), [[17, 0]]); // D=17 <= 17.5
  assert.deepEqual(xs(roP6ScratchDabPoints(0, 0, 0, 0)), [[0, 0]]); // D=0 still dabs the endpoint
  assert.deepEqual(xs(roP6ScratchDabPoints(0, 0, 18, 0)), [[9, 0], [18, 0]]); // N=1, step 9
  assert.deepEqual(xs(roP6ScratchDabPoints(0, 0, 35, 0)), [[12, 0], [23, 0], [35, 0]]); // N=2 -> 3 dabs
  assert.equal(roP6ScratchDabPoints(0, 0, 200, 0).length, 12); // N=11 -> 12 dabs
  assert.deepEqual(xs(roP6ScratchDabPoints(0, 0, 30, 40)), [[10, 13], [20, 27], [30, 40]]); // D=50, N=2
  assert.deepEqual(xs(roP6ScratchDabPoints(50, 50, 50, 250)).map((p) => p[1]),
    [67, 83, 100, 117, 133, 150, 167, 183, 200, 217, 233, 250]); // 200px vertical, spacing 200/12
});

test('raster dab: max-accumulate, per-tile clip, gap and outside centers', () => {
  const r = createRoP6ScratchRaster();
  const raised = r.dab(50, 150);
  assert.ok(raised > 3000, `one fresh dab raises thousands of pixels (${raised})`);
  assert.equal(r.alphaAt(0, 50, 150), 255);
  assert.equal(r.alphaAt(0, 80, 150), 127); // dx=30 ring
  assert.equal(r.alphaAt(0, 85, 150), 0); // dx=35 outside the disk
  assert.equal(r.alphaAt(1, 50, 150), 0); // tile1 untouched
  const v = r.version;
  assert.equal(r.dab(50, 150), 0, 're-dab of the same disk raises nothing (max, @0x1f954a ble)');
  assert.equal(r.version, v, 'no raise -> no version bump');
  assert.equal(r.dab(274, 150), 0, 'gap center (100<=x<448, >35 from both tiles) clears nothing');
  assert.deepEqual(r.percentages()[1], 0);
  // A center outside the tile still clears edge pixels within the disk
  // (the loop box is clipped per image, the center is not).
  const r2 = createRoP6ScratchRaster();
  r2.dab(120, 150); // 20px into the gap from tile0's right edge
  assert.equal(r2.alphaAt(0, 99, 150), 255); // dx=-21, d2=441 <= 624
  assert.equal(r2.alphaAt(0, 85, 150), 0); // dx=-35, d2=1225 > 1224
  const r3 = createRoP6ScratchRaster();
  r3.dab(-10, -10);
  assert.equal(r3.alphaAt(0, 0, 0), 255); // d2=200 <= 624, clipped not wrapped
  assert.equal(r3.alphaAt(0, 99, 299), 0);
});

test('percentages: per-tile sum*100/(255*w*h), win is the AVERAGE >= 80 (one full tile is 50)', () => {
  const r = createRoP6ScratchRaster();
  const fill = (x0) => {
    for (let y = -20; y <= 320; y += 10) for (let x = x0 - 20; x <= x0 + 120; x += 10) r.dab(x, y);
  };
  fill(0);
  assert.deepEqual(r.percentages(), [100, 0]);
  assert.equal(r.average(), 50);
  assert.equal(r.complete(), false, 'avg @0x1f98ea, bge 80.0 @0x1f98fa: one tile alone never wins');
  fill(448);
  assert.deepEqual(r.percentages(), [100, 100]);
  assert.equal(r.average(), 100);
  assert.equal(r.complete(), true);
});

test('segment stroke matches the independent native oracle (200px stroke = 22.8% avg)', () => {
  // Oracle numbers from the F1 verifier's from-words raster (separate code):
  // a 200px vertical stroke fully inside tile0 -> tile0 45.6%, avg 22.8%.
  const r = createRoP6ScratchRaster();
  for (const p of roP6ScratchDabPoints(50, 50, 50, 250)) r.dab(p.x, p.y);
  const [p0, p1] = r.percentages();
  assert.ok(Math.abs(p0 - 45.6) < 0.4, `tile0 ${p0} vs oracle 45.6`);
  assert.equal(p1, 0);
  assert.ok(Math.abs(r.average() - 22.8) < 0.2, `avg ${r.average()} vs oracle 22.8`);
  // Re-rubbing the identical stroke adds exactly 0 (max-accumulate).
  const before = r.average();
  for (const p of roP6ScratchDabPoints(50, 50, 50, 250)) r.dab(p.x, p.y);
  assert.equal(r.average(), before);
  // 100 interior-gap dabs clear exactly 0 on a fresh raster.
  const g = createRoP6ScratchRaster();
  for (let k = 0; k < 100; k += 1) g.dab(150 + (k % 250), 150);
  assert.equal(g.average(), 0);
});

test('custom tile sets: denominators are per-image (w*h), count averaged', () => {
  const r = createRoP6ScratchRaster([{ x: 0, y: 0, w: 10, h: 10 }, { x: 100, y: 0, w: 20, h: 5 }]);
  r.dab(5, 5); // whole 10x10 tile is inside the inner disk (max d2=50)
  assert.deepEqual(r.percentages(), [100, 0]);
  assert.equal(r.average(), 50);
  assert.equal(r.alphaAt(9, 0, 0), 0, 'bad tile index reads 0');
  assert.equal(r.alphaAt(0, 10, 0), 0, 'out-of-tile pixel reads 0');
});

// Actual THEATER __Update + __ProcImageScratch executed in Unicorn at
// 5579f07661438243aa19ca02af8fd28e68f5b6d34eedcb39774edef542ac72a6.
// Absolute interpolation @0x1f99fc-22 precedes widget translation @0x1f92f8.
for (const [name, points, sum, hash] of [
  ['left', [-20, 150, 120, 150], 1510896, '48987c22bffce7df2502803c1f977878ff3728ad46a324b34543069cf5d8150f'],
  ['top', [50, -20, 50, 120], 2184531, '1ae59f52603a004fd8118a2c6dac6ac625991f698e86ab5d94b990469822ef6c'],
  ['corner', [-20, -20, 20, 20], 575435, '2670ffce53d3ed549d6e3fbedb5f457425b683836a840355750339e6f51c854e'],
]) {
  test(`screen-frame interpolation matches every native mask byte crossing the ${name} edge`, () => {
    const r = createRoP6ScratchRaster();
    const dabs = roP6ScratchDabPoints(...points);
    if (name === 'left') assert.deepEqual(dabs.map((p) => p.x), [-4, 11, 27, 42, 58, 73, 89, 104, 120]);
    if (name === 'top') assert.deepEqual(dabs.map((p) => p.y), [-4, 11, 27, 42, 58, 73, 89, 104, 120]);
    for (const p of dabs) r.dab(p.x, p.y);
    assert.equal(r.tiles[0].sum, sum);
    assert.equal(createHash('sha256').update(r.tiles[0].mask).digest('hex'), hash);
    assert.equal(r.tiles[1].sum, 0);
  });
}

test('fractional boundary feeds convert absolute screen coordinates to s16 before translating', () => {
  assert.deepEqual(ROP6_SCRATCH_ORIGIN, { x: 363, y: 236 });
  assert.deepEqual(roP6ScratchDabPoints(-0.75, -0.75, -0.75, -0.75), [{ x: -1, y: -1 }]);
  const m = createRoP6Minigame({ game: 'scratch', win: 302, lose: 303 }).state;
  m.scratchPress(-0.75, -0.75);
  m.scratchMove(-0.75, -0.75);
  const r = createRoP6ScratchRaster();
  r.dab(-1, -1);
  assert.deepEqual(m.scratchRaster.tiles[0].mask, r.tiles[0].mask, 'trunc(local) would instead stamp at (0,0)');
});
