/** The live boot paint runs `Map::DrawMap @0xa9dfc` (roompaint.js): the room
 *  photo sits inside the 360x240 GameFrame at (viewX - curX, viewY - curY),
 *  the 40 px right strip and the DrawTape pillars stay black, and the camera
 *  latches (covered / mapDelete) clear the room exactly as the native early
 *  returns do. The raster itself is pinned byte-for-byte against the ARM code
 *  by rop4-parity-room-frames / -drawmap / -mapimg / -prims.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP4Boot } from '../src/game/rop4/boot.js';
import { expandStagedChild } from '../src/render/rop4/images.js';
import { createSurface4, pack565v4, fillRectAlpha4 } from '../src/render/rop4/prim565.js';
import * as cam4 from '../src/game/rop4/camera4.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const A4 = path.join(ROOT, 'public', 'assets4');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));

async function paint(mutate) {
  const realImageData = globalThis.ImageData;
  globalThis.ImageData = class {
    constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
  };
  try {
    const frames = [];
    const ctx = {
      set strokeStyle(_v) {}, set fillStyle(_v) {}, set globalAlpha(_v) {},
      save() {}, restore() {}, strokeRect() {}, fillRect() {}, fillText() {},
      measureText: (ch) => ({ width: ch.codePointAt(0) > 0xff ? 10 : 7 }),
      putImageData(img) { frames.push(Uint8ClampedArray.from(img.data)); },
      // a canvas reads back what was last put (the tone / mosaic pass is a read-modify-write)
      getImageData: (x, y, w, h) => ({
        width: w, height: h, data: frames.length ? Uint8ClampedArray.from(frames[frames.length - 1]) : new Uint8ClampedArray(w * h * 4),
      }),
    };
    const canvas = { width: 0, height: 0, getContext: () => null };
    await createRoP4Boot({ fetchJson, canvas });
    canvas.getContext = () => ctx;
    const boot = await createRoP4Boot({ fetchJson, canvas });
    await boot.drainOpening();
    if (mutate) mutate(boot.session.game.cameraFx4, boot);
    const report = await boot.paintSceneFrame({});
    return { report, px: frames[0], last: frames[frames.length - 1], boot };
  } finally {
    if (realImageData === undefined) delete globalThis.ImageData;
    else globalThis.ImageData = realImageData;
  }
}

const at = (px, x, y) => [px[(y * 400 + x) * 4], px[(y * 400 + x) * 4 + 1], px[(y * 400 + x) * 4 + 2]];

test('rop4 room wired: a 324-wide photo is centred in the 360x240 frame (InitVar @0xa7a04), bars stay black', async () => {
  const { report, px } = await paint();
  assert.deepEqual(report.bg.placedAt, { x: 18, y: 0 });
  assert.equal(report.camera.view.w, 324);
  assert.equal(report.camera.view.x, 18);
  const black = (x, y) => at(px, x, y).every((v) => v === 0);
  for (const y of [0, 60, 119, 239]) {
    for (const x of [0, 9, 17, 342, 359, 360, 380, 399]) assert.ok(black(x, y), `bar pixel ${x},${y}`);
  }
  const scene = await fetchJson(`images/${report.bg.asset}.json`);
  const photo = expandStagedChild(scene.children[0]);
  let same = 0; let total = 0;
  for (let y = 0; y < 240; y += 7) {
    for (let x = 0; x < 324; x += 5) {
      const o = (y * 324 + x) * 4;
      if (photo[o + 3] === 0) continue;
      total += 1;
      const got = at(px, 18 + x, y);
      if (got[0] === photo[o] && got[1] === photo[o + 1] && got[2] === photo[o + 2]) same += 1;
    }
  }
  assert.ok(total > 300 && same / total > 0.9, `photo pixels land at +18: ${same}/${total} (the rest are object sprites)`);
});

test('rop4 room wired: covered / mapDelete latches draw the black clear and no room (DrawMap @0xa9e90)', async () => {
  for (const cell of ['covered', 'fadeDark']) {
    const { report, px } = await paint((fx) => { fx[cell] = 1; });
    assert.equal(report.camera.hidesRoom, true);
    assert.equal(report.spritesPainted, 0);
    let lit = 0;
    for (let i = 0; i < 400 * 240; i += 1) if (px[i * 4] | px[i * 4 + 1] | px[i * 4 + 2]) lit += 1;
    assert.equal(lit, 0, `${cell}: whole surface black`);
  }
});

test('rop4 room wired: the fade arm (state 13) blends the fade colour over the GameFrame only', async () => {
  const base = await paint();
  const faded = await paint((fx) => { fx.state = 13; fx.fadePct = 0; fx.fadeColor = 0xff0000; });
  // @0xaa25c: fill alpha = 100 - pct (a raw 8-bit alpha, 100/255) through DrawFillRectAlphaRGB
  const [r, g, b] = at(base.px, 100, 100);
  const fb = createSurface4(1, 1);
  fb.px[0] = pack565v4(r, g, b);
  fillRectAlpha4(fb, 0, 0, 1, 1, ((100 << 24) | 0xff0000) >>> 0);
  const v = fb.px[0];
  const want = [((v >> 11) << 3) | ((v >> 11) >> 2), (((v >> 5) & 63) << 2) | (((v >> 5) & 63) >> 4), ((v & 31) << 3) | ((v & 31) >> 2)];
  assert.deepEqual(at(faded.px, 100, 100), want);
  assert.notDeepEqual(at(faded.px, 100, 100), at(base.px, 100, 100));
  assert.deepEqual(at(faded.px, 380, 100), at(base.px, 380, 100), 'the strip outside the frame is untouched');
});

test('rop4 room wired: the pTone / mosaic layer of EventMgr::PostRender (@0x8a55c / @0x8a5e4) lands over the frame', async () => {
  const base = await paint();
  assert.deepEqual(base.last, base.px, 'no tone, no mosaic: the frame is untouched');
  // pTone: black at 50 % over the GameFrame only (the 40 px strip outside it stays as it was)
  const toned = await paint((fx, boot) => {
    const lane = boot.session.game.evtFx4;
    lane.w8(0x75c, 1); lane.w16(0x75e, 50); lane.w32(0x760, 0x000000);
  });
  const [r, g, b] = at(base.px, 100, 100);
  const fb = createSurface4(1, 1);
  fb.px[0] = pack565v4(r, g, b);
  fillRectAlpha4(fb, 0, 0, 1, 1, ((Math.floor(50 * 255 / 100) << 24) | 0) >>> 0); // UM_change255Alpha(50) = 127
  const v = fb.px[0];
  const want = [((v >> 11) << 3) | ((v >> 11) >> 2), (((v >> 5) & 63) << 2) | (((v >> 5) & 63) >> 4), ((v & 31) << 3) | ((v & 31) >> 2)];
  assert.deepEqual(at(toned.last, 100, 100), want);
  assert.deepEqual(at(toned.last, 380, 100), at(base.px, 380, 100), 'the strip outside the 360 px GameFrame is untouched');
  // mosaic: block 100 -> every 100x100 cell of the frame is ONE colour
  const mosaic = await paint((fx, boot) => { boot.session.game.evtFx4.w8(0x774, 100); });
  const colours = new Set();
  for (let x = 0; x < 100; x += 1) colours.add(at(mosaic.last, x, 0).join(','));
  assert.equal(colours.size, 1, 'a mosaic cell is a single sampled colour');
  assert.ok(new Set([at(mosaic.last, 5, 5).join(','), at(mosaic.last, 150, 5).join(','), at(mosaic.last, 250, 150).join(',')]).size > 1);
});

// [P4-C28] op89's wipe on the live boot paint: the slot's art is fetched, the fill stops at the sprite width and Map::DrawMap's cover
// arm (@0xaa43c-@0xaa5d0) draws the edge sprite; GameFrame::PreRender @0x96664 clears the 40 px strip after the room. Pixel identity
// with the original is pinned by tests/rop4-parity-room-drawmap.test.js; this file proves the boot wiring.
const COVER_RECEIPT = { slot: 0x28, def: 'df1528_0', image: 'df1492_0', width: 58 };
const black = (px, x, y) => at(px, x, y).every((v) => v === 0);
const same = (a, b, x, y) => at(a, x, y).join() === at(b, x, y).join();

test('rop4 room wired [P4-C28]: a left wipe (op89 out, kind 2) fills to the sprite width 58 and draws the edge sprite', async () => {
  const base = await paint();
  assert.equal(base.report.cover, null, 'no wipe: no slot sprite');
  const wipe = await paint((fx, boot) => {
    cam4.setEffCover4(fx, boot.session.cameraEnv4(), true, 2, 5); // SetEffCoverOut(count 5, kind 2) @0xa7e14
    assert.deepEqual([fx.state, fx.coverLoaded, fx.coverFrame, fx.step], [5, 1, 0, 64], 'state 5, the slot loaded (frame byte 0), step 324 / 5');
    fx.zoomPhase = 2; // the third frame of the ramp: c = 2, prod = 128
    fx.coverFrame = 1; // the slot's second sequence (the glow line)
  });
  assert.deepEqual(wipe.report.cover, { ...COVER_RECEIPT, action: 2, frame: 1, x: 70, y: 120, parts: 6, painted: true });
  let fillLit = 0; let right = 0; let edge = 0; let strip = 0;
  for (let y = 0; y < 240; y += 1) {
    for (let x = 0; x < 400; x += 1) {
      if (x >= 18 && x <= 66 && !black(wipe.px, x, y)) fillLit += 1;
      if (x >= 128 && x < 342 && !same(wipe.px, base.px, x, y)) right += 1;
      if (x >= 88 && x < 128 && !same(wipe.px, base.px, x, y)) edge += 1;
      if (x >= 360 && !black(wipe.px, x, y)) strip += 1;
    }
  }
  assert.equal(fillLit, 0, 'DrawFillRectAlphaRGB(18, 0, 128 - 58 = 70, 240) (with width 0 it reached x = 145)');
  assert.equal(right, 0, 'right of the sprite (x 67 .. 127) the room is untouched');
  assert.ok(edge > 5000, `the edge sprite changes the room right of the fill (${edge} px)`);
  assert.equal(strip, 0);
});

test('rop4 room wired [P4-C28]: a top wipe (kind 0) edge sprite reaches x = 381; GameFrame::PreRender @0x96664 clears the 40 px strip after it', async () => {
  const base = await paint();
  const wipe = await paint((fx, boot) => {
    cam4.setEffCover4(fx, boot.session.cameraEnv4(), true, 0, 5); // step = viewH / 5 = 48
    assert.equal(fx.step, 48);
    fx.zoomPhase = 2; // prod = 96: the fill (18, 0, 324, 96 - 58 = 38), the sprite at (180, 38)
    fx.coverFrame = 1;
  });
  assert.deepEqual(wipe.report.cover, { ...COVER_RECEIPT, action: 0, frame: 1, x: 180, y: 38, parts: 8, painted: true });
  let fillLit = 0; let below = 0; let strip = 0;
  for (let y = 0; y < 240; y += 1) {
    for (let x = 0; x < 400; x += 1) {
      if (y < 38 && x >= 18 && x < 342 && !black(wipe.px, x, y)) fillLit += 1;
      if (y >= 38 && x >= 18 && x < 342 && !same(wipe.px, base.px, x, y)) below += 1;
      if (x >= 360 && !black(wipe.px, x, y)) strip += 1;
    }
  }
  assert.equal(fillLit, 0);
  assert.ok(below > 10000, `the edge sprite darkens the band under the fill (${below} px)`);
  assert.equal(strip, 0, 'df1528_0 action 0 sequence 1 lights x 362 .. 381 of rows 85 .. 93; the out-of-frame fill clears them (@0x966a4)');
});
