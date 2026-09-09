/** RoP4 Map::DrawMap @0xa9dfc op-stream parity: the whole native room frame plan
 *  (clear, DrawBgi, DrawMapImg, DrawObjects args, flash light, cursor, every
 *  camera-state effect arm, zoom spotlight, tone overlay, DrawTape bars) replayed
 *  against the ORIGINAL ARM routine under Unicorn with every graphics/sprite
 *  callee recorded (tools/rop-audit/rop4-room-cpu.py draw ->
 *  tests/fixtures/rop4-parity-room/drawmap-vectors.json). The camera cells after
 *  the call (the draw-side counters +0xbe/+0x68/+0xb0) must match too.
 *
 *  [P4-C28] The cover wipe's slot sprite against the original run with the REAL slot (SP_LoadSpriteRes(+0x28, df1528_0, df1492_0) as
 *  shipped code, B-S12 design Appendix A; `python tools/rop-audit/rop4-room-cpu.py cover` prints the table below): SpriteMgr::
 *  SP_DrawSprite_Res @0xca404 over noise (15 calls: the surface and the frame byte after the call) and nine op89 wipes frame by frame
 *  (Map::DrawMap + Camera::ProcCamera: the camera cells and the slot after every frame, the 400x240 surface on frames 0 and 2).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { createRoP4CameraFx } from '../src/game/rop4/state4.js';
import { camera4FromBlock, camera4ToBlock, initCameraVar4, setEffCover4, procCamera4 } from '../src/game/rop4/camera4.js';
import { drawMap4, spriteResFrame4, drawTapeRects4, outOfFrameRects4 } from '../src/render/rop4/mapdraw.js';
import { paintRoom4, coverResource4, roomSpriteRes4, ROP4_COVER_SPRITE } from '../src/render/rop4/roompaint.js';
import { loadRoP4SpriteDef } from '../src/render/rop4/spritedef.js';
import { spriteResource, spMaxFrame } from '../src/render/rop4/uisprite.js';
import { ROP4_BG_DIMS } from '../src/resources/rop4/bgdims.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'drawmap-vectors.json'), 'utf8'));

test('rop4 parity room drawmap: op stream + counters match Map::DrawMap for every sampled camera state', () => {
  let ops = 0;
  const seen = new Set();
  for (const [ci, c] of V.cases.entries()) {
    const fx = camera4FromBlock(createRoP4CameraFx(), Buffer.from(c.before, 'hex'));
    const got = drawMap4(fx, {
      lcdW: 400, lcdH: 240,
      frame: { x: 0, y: 0, w: 360, h: 240, cx: 180, cy: 120 },
      imageReady: true, drawCursor: c.drawCursor, cursor: { x: c.cursor[0], y: c.cursor[1] },
      coverWidth: c.coverWidth,
    });
    assert.deepEqual(got, c.ops, `case ${ci} state=${fx.state} img=${c.imgW}x${c.imgH}`);
    const after = Buffer.from(c.after, 'hex');
    assert.deepEqual(Array.from(camera4ToBlock(fx)), Array.from(after), `case ${ci} camera block after`);
    ops += got.length;
    seen.add(fx.state);
  }
  assert.ok(ops > 2000);
  assert.ok(seen.size >= 15, `states exercised: ${[...seen].sort((a, b) => a - b)}`);
});

// ------------------------------------------------------------------------------------------------------------------------ [P4-C28]
const A4 = path.join(ROOT, 'public', 'assets4');
const readPublic = async (url) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', String(url).replace(/^\//, '')), 'utf8'));
const COVER_DEF = (await loadRoP4SpriteDef(readPublic, `df${ROP4_COVER_SPRITE.def}_0`)).def;
const COVER_NAME = spriteResource(COVER_DEF, ROP4_COVER_SPRITE.img).containers[0];
const COVER = coverResource4(COVER_DEF, JSON.parse(fs.readFileSync(path.join(A4, 'images', `${COVER_NAME}.json`), 'utf8')));
const SCENARIO = JSON.parse(fs.readFileSync(path.join(A4, 'scenario.json'), 'utf8'));
const stagedBg = (bg) => JSON.parse(fs.readFileSync(path.join(A4, 'images', `df${0x1e4 + (bg < 128 ? bg : bg - 256)}_0.json`), 'utf8')).children[0];
const sha = (px) => crypto.createHash('sha256').update(Buffer.from(px.buffer, px.byteOffset, px.byteLength)).digest('hex');
const FRAME = { x: 0, y: 0, w: 360, h: 240, cx: 180, cy: 120 };

/** The generator's noise565 (tools/rop-audit/rop4-room-cpu.py): x = x * 1103515245 + 12345 (mod 2^31), pixel = (x >> 8) & 0xffff. */
function noise565(n, seed) {
  const out = new Uint16Array(n);
  let x = seed & 0x7fffffff;
  for (let i = 0; i < n; i += 1) {
    x = Number((BigInt(x) * 1103515245n + 12345n) & 0x7fffffffn);
    out[i] = (x >> 8) & 0xffff;
  }
  return out;
}

/** vm-rop4 cameraEnv4's slot model: SP_LoadSpriteRes @0xcb094 (a fresh load zeroes [cam+0x68], SP_LoadSprite @0xcad28) and
 *  ProcCamera's SP_FreeAll @0xa89b0 (the merger cleared, @0xca934). */
const slotEnv = (fx) => ({
  skip: false,
  loadCoverSprite() { if (fx.coverLoaded !== 1) { fx.coverLoaded = 1; fx.coverFrame = 0; } },
  freeCoverSprite() { fx.coverLoaded = 0; },
});

// [action, frame byte, x, y, frame byte after the call, sha256 of the surface] (Appendix A `sprite`)
const SPRITE_VECTORS = [
  [0, 0, 180, 120, 0, '887787ef75972f1633491870321a55b076022fe8896a9c92a7ad3d2b8345aa50'],
  [0, 1, 180, 120, 1, '7407e3002a9a2259d3d287b3905845de1c840d951b1420dfb780f35172e56951'],
  [1, 0, 180, 120, 0, 'fb0a7f0ba847df58fc037173ddca83f52614069df336569259113e108076feab'],
  [1, 1, 180, 120, 1, '3b9182b58396d7e276505838d8b8cbd4387e32772b3d3cafe41fd410c165b869'],
  [2, 0, 180, 120, 0, '53e12e5c1f93cf3b2a7f426869fffa70b52e479295824192978c5814ec90c945'],
  [2, 1, 180, 120, 1, '417e1c45b6ed0757a79f8cf966849d8fbb016b1c4f759263fe667e3bf6349788'],
  [3, 0, 180, 120, 0, '5a826e24dffd67d3bb42b3e9b54bd8820e12ba5336ab196b59c8770d618cb99c'],
  [3, 1, 180, 120, 1, 'da0b1a98f8209089199440aabf8307bd2753dd31ed7c393563f7f07db4dd4d8b'],
  [0, 1, 18, 0, 1, 'dcd99702b284ffd9ad96c464d0b7b15615f853cd66b8fbf44e6b7db797429ac9'],
  [1, 0, 342, 239, 0, '73a53cf852dcc55f92d1d77884f5c8aa7be74ef368f6578e9647bfafe94d9b00'],
  [2, 1, 0, 57, 1, '6ca8fe2fd0327e7c174e05169697ba01d7dad6cf92cc5c714b88dcd603177ebf'],
  [3, 0, 300, 200, 0, '62b2fcee832e2c59a36e1febbb20b9a9614b73dd4ef316910366a5b76aa8e371'],
  [2, 5, 100, 120, 0, '255d7aca50c36a99eb59b4d46f650cbe744f53a490e8c148a599dfe499145a49'],
  [3, 255, 250, 120, 0, 'ac20e9d5342b21a505b675f97e10c7334931041fd8c794f163f7c563718289c3'],
  [0, 2, 180, 30, 0, '9c67f3680ce1e867a1079d12a3ef1f5f55aec847a097cf04be4783c473a53a4e'],
];

// per frame: c = [state, +0xbe, +0xbc, +0x68, +0xc2] after Map::DrawMap, loaded = the slot after Camera::ProcCamera (absent on the
// last frame, which runs no ProcCamera), sha = the surface (frames 0 and 2 only) (Appendix A `seqs`)
const COVER_SEQS = [
  { sid: 1, out: 1, kind: 0, count: 5, frames: [
    { c: [5, 1, 5, 1, 0], loaded: 1, sha: 'f18bedb35127fb758da6a24f701a05e3a685a2f1682967a8fc9c3724f50d96cc' },
    { c: [5, 2, 4, 2, 0], loaded: 1 },
    { c: [5, 3, 3, 1, 0], loaded: 1, sha: '87e2c8a1d6de4cb9664d71bc366702c61d4cff8001e7f27a5d28229671b29850' },
    { c: [5, 4, 2, 2, 0], loaded: 1 },
    { c: [5, 5, 1, 1, 0], loaded: 1 },
    { c: [5, 6, 0, 2, 0], loaded: 0 },
    { c: [0, 6, 255, 2, 1] },
  ] },
  { sid: 1, out: 1, kind: 1, count: 5, frames: [
    { c: [5, 1, 5, 1, 0], loaded: 1, sha: 'f696a47664a6a68000b81100955c7683c215fe47505483c37ebc46b10e2ad197' },
    { c: [5, 2, 4, 2, 0], loaded: 1 },
    { c: [5, 3, 3, 1, 0], loaded: 1, sha: '55b3e56487bf296c36a8e7e4fcb113d1f9754f66e97191d9c7c1206964b6a623' },
    { c: [5, 4, 2, 2, 0], loaded: 1 },
    { c: [5, 5, 1, 1, 0], loaded: 1 },
    { c: [5, 6, 0, 2, 0], loaded: 0 },
    { c: [0, 6, 255, 2, 1] },
  ] },
  { sid: 1, out: 1, kind: 2, count: 5, frames: [
    { c: [5, 1, 5, 1, 0], loaded: 1, sha: 'f696a47664a6a68000b81100955c7683c215fe47505483c37ebc46b10e2ad197' },
    { c: [5, 2, 4, 2, 0], loaded: 1 },
    { c: [5, 3, 3, 1, 0], loaded: 1, sha: '735b8007bf7be1e4c8ede3ae3637b41161aeb74a69c6c802fe4865637244813e' },
    { c: [5, 4, 2, 2, 0], loaded: 1 },
    { c: [5, 5, 1, 1, 0], loaded: 1 },
    { c: [5, 6, 0, 2, 0], loaded: 0 },
    { c: [0, 6, 255, 2, 1] },
  ] },
  { sid: 1, out: 1, kind: 3, count: 5, frames: [
    { c: [5, 1, 5, 1, 0], loaded: 1, sha: 'f696a47664a6a68000b81100955c7683c215fe47505483c37ebc46b10e2ad197' },
    { c: [5, 2, 4, 2, 0], loaded: 1 },
    { c: [5, 3, 3, 1, 0], loaded: 1, sha: '6c3e11613ac3602b880e71aa0620e8efc745df0f060021dab45926e633cf72aa' },
    { c: [5, 4, 2, 2, 0], loaded: 1 },
    { c: [5, 5, 1, 1, 0], loaded: 1 },
    { c: [5, 6, 0, 2, 0], loaded: 0 },
    { c: [0, 6, 255, 2, 1] },
  ] },
  { sid: 1, out: 0, kind: 1, count: 5, frames: [
    { c: [6, 0, 5, 1, 0], loaded: 1, sha: '1795f531bc36c363b706bbc5a1e09e2d10235d3ca4f25726c1eddebfa6033762' },
    { c: [6, 0, 4, 2, 0], loaded: 1 },
    { c: [6, 0, 3, 1, 0], loaded: 1, sha: '5ebac6e2949b642aef18ee31c5cf3db88ee56f199f3b25648928ad8c30faf3a1' },
    { c: [6, 0, 2, 2, 0], loaded: 1 },
    { c: [6, 0, 1, 1, 0], loaded: 1 },
    { c: [6, 0, 0, 2, 0], loaded: 0 },
    { c: [0, 0, 255, 2, 0] },
  ] },
  { sid: 1, out: 0, kind: 2, count: 5, frames: [
    { c: [6, 0, 5, 1, 0], loaded: 1, sha: 'cd741594ca78872755f45674f21af9a053eb1f4e386fdbfb28190adef10567fa' },
    { c: [6, 0, 4, 2, 0], loaded: 1 },
    { c: [6, 0, 3, 1, 0], loaded: 1, sha: '6475dfc0a46fb67f35f2d0588b829315e8281d956590ac16f6258242bce28f2d' },
    { c: [6, 0, 2, 2, 0], loaded: 1 },
    { c: [6, 0, 1, 1, 0], loaded: 1 },
    { c: [6, 0, 0, 2, 0], loaded: 0 },
    { c: [0, 0, 255, 2, 0] },
  ] },
  { sid: 1, out: 0, kind: 3, count: 1, frames: [
    { c: [6, 0, 1, 1, 0], loaded: 1, sha: 'f2ce641ed39c5cd6066f7798f9737c9965d2cd31819007e6e3fa77945db43da4' },
    { c: [6, 0, 0, 2, 0], loaded: 0 },
    { c: [0, 0, 255, 2, 0], sha: 'f696a47664a6a68000b81100955c7683c215fe47505483c37ebc46b10e2ad197' },
  ] },
  { sid: 0, out: 1, kind: 2, count: 2, frames: [
    { c: [5, 1, 2, 1, 0], loaded: 1, sha: '9bd0e3693706106f20b40e2492c3d2f299151f220b6896d12b7b338a04282d87' },
    { c: [5, 2, 1, 2, 0], loaded: 1 },
    { c: [5, 3, 0, 1, 0], loaded: 0, sha: '9bd0e3693706106f20b40e2492c3d2f299151f220b6896d12b7b338a04282d87' },
    { c: [0, 3, 255, 1, 1] },
  ] },
  { sid: 0, out: 0, kind: 0, count: 5, frames: [
    { c: [6, 0, 5, 1, 0], loaded: 1, sha: '952da9144ef1ab39d5dd47056c2ec60ffec95f75c98c5b3467f88067e8e06382' },
    { c: [6, 0, 4, 2, 0], loaded: 1 },
    { c: [6, 0, 3, 1, 0], loaded: 1, sha: 'fe4911fe609312734dc2ff4f84bbd7ddffce86cdf2d0bd8169ded5d1281f434a' },
    { c: [6, 0, 2, 2, 0], loaded: 1 },
    { c: [6, 0, 1, 1, 0], loaded: 1 },
    { c: [6, 0, 0, 2, 0], loaded: 0 },
    { c: [0, 0, 255, 2, 0] },
  ] },
];

test('rop4 parity room drawmap [P4-C28]: the staged wipe slot is df1528_0 (4 actions of 2 sequences) over df1492_0 (one 58 x 120 child)', () => {
  assert.equal(COVER_NAME, 'df1492_0', 'one relative image: the container id is the image id itself (SP_LoadSpriteRes @0xcb0f4-@0xcb10c)');
  assert.deepEqual(COVER_DEF.actions.map((_, a) => spMaxFrame(COVER_DEF, a, 0)), [1, 1, 1, 1]);
  assert.deepEqual([COVER.children.length, COVER.children[0].w, COVER.children[0].h], [1, 58, 120]);
  assert.equal(roomSpriteRes4({ coverLoaded: 1 }, COVER).coverWidth, 58, 'DrawMap @0xaa458: u16 [getGbm([cam+0x6c], 0)] (unicorn: 58)');
  assert.equal(roomSpriteRes4({ coverLoaded: 0 }, COVER).coverWidth, 0, 'no slot, no width');
  assert.equal(roomSpriteRes4({ coverLoaded: 1 }, null).coverWidth, 0, 'art not fetched (yet)');
});

test('rop4 parity room drawmap [P4-C28]: SP_DrawSpriteEff stores an out-of-range frame byte back as 0 before DrawMap\'s ++ (@0xc9f8c-@0xc9fa0)', () => {
  const max = (slot) => (slot === 0x28 ? 1 : null);
  for (const [before, drawn] of [[0, 0], [1, 1], [2, 0], [5, 0], [0x7f, 0], [0x80, 0], [0xff, 0]]) {
    const fx = { coverFrame: before };
    assert.equal(spriteResFrame4(fx, 'coverFrame', { spriteMaxFrame: max }, 0x28, 2, 0), drawn, `byte ${before}`);
    assert.equal(fx.coverFrame, drawn, `byte ${before} stored back`);
  }
  const fx = { coverFrame: 5, spriteFrame2: 5 };
  assert.equal(spriteResFrame4(fx, 'coverFrame', {}, 0x28, 2, 0), null, 'no hook: the stubbed callee of the op-plan vectors');
  assert.equal(spriteResFrame4(fx, 'spriteFrame2', { spriteMaxFrame: max }, 0x70, 2, 0), null, 'an unloaded slot: the null-merger exit @0xc9f64');
  assert.equal(spriteResFrame4(fx, 'coverFrame', { spriteMaxFrame: max }, 0x28, 2, -1), null, 'dir < 0 (@0xc9f68)');
  assert.deepEqual([fx.coverFrame, fx.spriteFrame2], [5, 5]);
  // through the plan: state 5, kind 2, byte 5 -> the call draws 0, DrawMap's ++ leaves 1
  const cam = createRoP4CameraFx();
  initCameraVar4(cam, { lcdW: 400, lcdH: 240, imgW: 324, imgH: 240 });
  Object.assign(cam, { state: 5, kind: 2, step: 64, zoomPhase: 2, coverFrame: 5 });
  const frames = [];
  const ops = drawMap4(cam, {
    lcdW: 400, lcdH: 240, frame: FRAME, imageReady: true, drawCursor: false, cursor: { x: 0, y: 0 },
    coverWidth: 58, spriteMaxFrame: max, spriteFrames: frames,
  });
  assert.deepEqual(frames, [0]);
  assert.equal(cam.coverFrame, 1);
  assert.deepEqual(ops.find((o) => o[0] === 'spriteRes'), ['spriteRes', 0x28, 2, 0, 0x68, 70, 120, 0x12, -1, -1]);
  assert.deepEqual(ops.filter((o) => o[0] === 'fillRectA')[1], ['fillRectA', 18, 0, 70, 240, 0xff000000], 'prod 128 - width 58');
});

test('rop4 parity room drawmap [P4-C28]: SP_DrawSprite_Res @0xca404 of the loaded slot paints the original surface byte for byte (15 calls over noise)', () => {
  const bg = noise565(400 * 240, 4242);
  const fx = { coverLoaded: 1, coverFrame: 0 };
  const slot = roomSpriteRes4(fx, COVER);
  for (const [action, frame, x, y, after, want] of SPRITE_VECTORS) {
    fx.coverFrame = frame;
    const drawn = spriteResFrame4(fx, 'coverFrame', { spriteMaxFrame: slot.spriteMaxFrame }, 0x28, action, 0);
    assert.equal(fx.coverFrame, after, `action ${action} byte ${frame}: the byte after the call`);
    const fb = { w: 400, h: 240, px: Uint16Array.from(bg) };
    slot.spriteRes(fb, ['spriteRes', 0x28, action, 0, 0x68, x, y, 0x12, -1, -1], drawn);
    assert.equal(sha(fb.px), want, `action ${action} byte ${frame} at (${x}, ${y})`);
    assert.equal(slot.receipt().painted, true);
  }
});

test('rop4 parity room drawmap [P4-C28]: nine op89 wipes frame by frame equal the original (cells and slot every frame, the surface on frames 0 and 2)', () => {
  let surfaces = 0;
  for (const s of COVER_SEQS) {
    const bg = SCENARIO.scenes[s.sid].header.bg;
    const [w, h] = ROP4_BG_DIMS.get(bg & 0xff);
    const bgChild = stagedBg(bg);
    const fx = createRoP4CameraFx();
    initCameraVar4(fx, { lcdW: 400, lcdH: 240, imgW: w, imgH: h });
    fx.coverFrame = 7; // a stale byte: the fresh slot load zeroes it
    const env = slotEnv(fx);
    setEffCover4(fx, env, s.out === 1, s.kind, s.count);
    s.frames.forEach((want, i) => {
      const tag = `scene ${s.sid} cover-${s.out ? 'out' : 'in'} kind ${s.kind} count ${s.count} frame ${i}`;
      const slot = roomSpriteRes4(fx, COVER);
      const room = paintRoom4({ fx, bgChild, coverWidth: slot.coverWidth, spriteMaxFrame: slot.spriteMaxFrame, spriteRes: slot.spriteRes });
      assert.deepEqual([fx.state & 0xff, fx.zoomPhase, fx.count, fx.coverFrame, fx.covered], want.c, `${tag}: state / +0xbe / +0xbc / +0x68 / +0xc2`);
      if (want.sha) {
        assert.equal(sha(room.fb.px), want.sha, `${tag}: surface`);
        surfaces += 1;
      }
      if (want.loaded !== undefined) {
        procCamera4(fx, env);
        assert.equal(fx.coverLoaded, want.loaded, `${tag}: the slot after ProcCamera`);
      }
    });
  }
  assert.equal(surfaces, 18);
});

test('rop4 parity room drawmap [P4-C28]: Map::DrawTape @0xa9608 and GameFrame::PreRender @0x96664 rects', () => {
  assert.deepEqual(drawTapeRects4(FRAME, 324, 240), [[[0, 0, 18, 240], [342, 0, 20, 240]]]);
  assert.deepEqual(drawTapeRects4(FRAME, 360, 206), [[[0, 0, 360, 17], [0, 223, 360, 17]]]);
  assert.deepEqual(drawTapeRects4(FRAME, 360, 240), []);
  assert.deepEqual(outOfFrameRects4(FRAME, { w: 400, h: 240 }), [[360, 0, 40, 240]]);
  assert.deepEqual(outOfFrameRects4({ x: 0, y: 0, w: 360, h: 200 }, { w: 400, h: 240 }), [[360, 0, 40, 240], [0, 200, 400, 40]]);
});
