/** RoP2 (pack 2) native-parity pins — Map_drawMap's camera-effect layer, the
 *  reverse/op18 object effects and the shaken background (map-effects /
 *  room-draw). Native: .analysis/rop2/native/assets/guest/libroomofprey2.arm32
 *  (text VA == file offset).
 *
 *  Differences this file pins as FIXED (each against the instruction words):
 *   1. every overlay painted on the DP rect (0,50,W,H-100) → flash/blind/cover
 *      use the MAP SHOW RECT [camera+8..0xe] (@0x5ff5c-0x5ff70, @0x5fda8);
 *   2. blind/cover/iris were alpha-ramp approximations → the exact stripes
 *      (@0x5fd4c), edge wipe (@0x5fe18) and DM_MaskShape iris (@0x5fc60);
 *   3. tone: alpha/255 only while state 18 → a PERCENT through
 *      DM_FillRectAlphaRGB (@0x6045c), gated by [camera+0x3c] alone
 *      (@0x5f954) — a finished fade-in tint stays on screen;
 *   4. map fade painted outside state 16 and through the covered/delete early
 *      return → only in the @0x5fc0c arm of the state switch;
 *   5. reverse was an H-mirror of narrow parts → effect 0x11 (blend 17 = the
 *      565 invert, alpha 0xff) on every part and the background over a white
 *      fill (@0x5f26c, @0x5edac/@0x5ede4);
 *   6. the background ignored the shake → it is blitted from the shaken
 *      camera window (@0x5ed4c/@0x5ec84) and clipped to the show rect.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  planCameraFxOverlays, paintCameraFxOverlay, paintMaskShape, fillRectAlphaRGB565,
  rop2PercentToAlpha255, rop2Change255Alpha, planShakeBars, paintRoomBackground,
} from '../src/render/rop2/effects.js';
import { applyObjectEffect, ROP2_REVERSE_EFFECT, planRoomSprites } from '../src/render/rop2/room.js';
import { createRoP2CameraFx } from '../src/game/rop2/state2.js';
import { createRoP2Boot } from '../src/game/rop2/boot.js';
import { makeSoftwareCanvas, pixelAt } from './rop2-pixel-oracle.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => P2BIN.readUInt32LE(va);
const W = 240;
const H = 400;
const SHOW = [0, 90, 240, 220]; // a 240x220 map on the 240x400 device (Map_initVar)

/* ------------------------------------------------------------ native words */

test('native words: the overlay layer reads the show rect, the tone gate and the percent cell', () => {
  // flash fill @0x5ff5c-0x5ff78: showX/showY/showW/showH ([+8]/[+0xa]/[+0xc]/[+0xe]).
  assert.equal(u32(0x5ff5c), 0xe1dc10f8, 'ldrsh r1,[ip,#8]');
  assert.equal(u32(0x5ff60), 0xe1dc20fa, 'ldrsh r2,[ip,#0xa]');
  assert.equal(u32(0x5ff6c), 0xe1dc30fc, 'ldrsh r3,[ip,#0xc]');
  assert.equal(u32(0x5ff70), 0xe1dcc0fe, 'ldrsh ip,[ip,#0xe]');
  assert.equal(u32(0x5ff38), 0xe3130001, 'tst r3,#1 (even [+0x27] frames only)');
  // blind @0x5fd4c: showH/20 stripes, 20 px apart.
  assert.equal(u32(0x60054), 0x66666667, '/20 magic literal');
  assert.equal(u32(0x5fddc), 0xe2855014, 'add r5,r5,#0x14 (next stripe)');
  assert.equal(u32(0x5fdb4), 0xe00c0c9b, 'mul ip,fp,ip (height = frames * step)');
  // tone: gated by [+0x3c] only, percent through DM_FillRectAlphaRGB.
  assert.equal(u32(0x5f954), 0xe5dc303c, 'ldrb r3,[ip,#0x3c] (tone gate, after the state switch)');
  assert.equal(u32(0x6047c), 0xe5dce03e, 'ldrb lr,[ip,#0x3e] (percent alpha)');
  assert.equal(u32(0x6048c), 0xebff4e20, 'bl DM_FillRectAlphaRGB @0x6048c (the percent fill)');
  // state 16 map fade arm only.
  assert.equal(u32(0x5fc14), 0xe5dc304c, 'ldrb r3,[ip,#0x4c] (fade level)');
  assert.equal(u32(0x5fc24), 0xe2633064, 'rsb r3,r3,#0x64 (100 - level %)');
  // reverse: effect 0x11 / alpha 0xff into Objects_drawObject.
  assert.equal(u32(0x5f26c), 0xe3a0c011, 'mov ip,#0x11');
  assert.equal(u32(0x5f270), 0xe3a0e0ff, 'mov lr,#0xff');
  assert.equal(u32(0x71d50), 0x059de034, 'ldreq lr,[sp,#0x34] (SP_drawSpriteEff: blend = effect)');
  // background reverse: white fill then blend 0x11.
  assert.equal(u32(0x5ed84), 0xe3e004ff, 'mvn r0,#0xff000000 (0x00ffffff white)');
  assert.equal(u32(0x5ede4), 0xe3a0c011, 'mov ip,#0x11 (bg blend)');
  // DM_MaskShape feather alphas.
  assert.equal(u32(0x37778), 0xe3a030c8, '0xc8');
  assert.equal(u32(0x377a4), 0xe3a03096, '0x96');
  assert.equal(u32(0x377d0), 0xe3a03064, '0x64');
  assert.equal(u32(0x377fc), 0xe3a03032, '0x32');
});

/* ---------------------------------------------------------------- planner */

const fx = (o) => Object.assign(createRoP2CameraFx(), o);

test('flash fills the MAP SHOW RECT (never the DP rect); mode 0 black / 1 white / else red', () => {
  const ops = planCameraFxOverlays(fx({ state: 3, count: 4, flashMode: 1 }), { lcdW: W, lcdH: H, showBox: SHOW });
  assert.deepEqual(ops.map((o) => [o.kind, o.box, o.color]), [['flash', SHOW, 0x00ffffff]]);
  const lcd = makeSoftwareCanvas(W, H);
  for (const op of ops) paintCameraFxOverlay(lcd.ctx, op);
  assert.deepEqual(pixelAt(lcd.px, W, 5, 60), [0, 0, 0, 0], 'y 60 (DP band above the map) untouched');
  assert.deepEqual(pixelAt(lcd.px, W, 5, 100), [255, 255, 255, 255], 'inside the map: white');
  assert.equal(planCameraFxOverlays(fx({ state: 3, count: 4, flashMode: 3 }), { lcdW: W, lcdH: H, showBox: SHOW })[0].color, 0x00ff0000, 'mode >= 2 is red (@0x5ff54 movne #0xff0000)');
});

test('blind: showH/20 black stripes, (progress|count) * step tall, one per 20 px', () => {
  const ops = planCameraFxOverlays(fx({ state: 7, progress: 3, count: 5, step: 4 }), { lcdW: W, lcdH: H, showBox: SHOW });
  assert.equal(ops.length, 1);
  assert.equal(ops[0].kind, 'blind');
  assert.equal(ops[0].rects.length, 11, '220/20');
  assert.deepEqual(ops[0].rects[0], [0, 90, 240, 12]);
  assert.deepEqual(ops[0].rects[10], [0, 290, 240, 12]);
  const out = planCameraFxOverlays(fx({ state: 8, progress: 0, count: 2, step: 4 }), { lcdW: W, lcdH: H, showBox: SHOW });
  assert.deepEqual(out[0].rects[0], [0, 90, 240, 8], 'blind-out paints with [+0x27]');
});

test('cover: one region from the [camera+0x2b] edge, extent = frames * idiv(span, arm count)', () => {
  const base = { progress: 2, count: 3, coverArmCount: 10 };
  const at = (dir, state = 5) => planCameraFxOverlays(fx({ ...base, state, coverSpeed: dir }), { lcdW: W, lcdH: H, showBox: SHOW })[0]?.box;
  assert.deepEqual(at(0), [0, 90, 240, 44], 'top: 2 * (220/10)');
  assert.deepEqual(at(1), [0, 266, 240, 44], 'bottom');
  assert.deepEqual(at(2), [0, 90, 48, 220], 'left: 2 * (240/10)');
  assert.deepEqual(at(3), [192, 90, 48, 220], 'right');
  assert.deepEqual(at(0, 6), [0, 90, 240, 66], 'cover-in paints with [+0x27]');
  assert.equal(at(4), undefined, 'dir > 3 paints nothing (@0x60180 zero rect)');
});

test('iris: DM_ProcLcdShape → DM_MaskShape at the LCD centre, radius (maxDist/step - frame) * step', () => {
  const op = planCameraFxOverlays(fx({ state: 14, progress: 3, count: 10, circleRadius: 10 }), { lcdW: W, lcdH: H, showBox: SHOW })[0];
  assert.deepEqual(op.mask, { cx: 120, cy: 200, shape: 1, radius: 170 }, 'max(120,200,120,200)/10 = 20; (20 - 3) * 10; shape r2=1 @0x5fc8c (hard edge)');
  const past = planCameraFxOverlays(fx({ state: 15, count: 25, circleRadius: 10 }), { lcdW: W, lcdH: H, showBox: SHOW })[0];
  assert.deepEqual(past.mask, { full: true }, 'frame past the edge → the whole LCD black (@0x378ec)');
});

test('tone persists after its ramp ([camera+0x3c] gate) and uses the PERCENT domain', () => {
  const settled = fx({ state: 0, tone: { on: 1, alpha: 80, step: 16, color: 0, target: 80, tail: 0 } });
  const ops = planCameraFxOverlays(settled, { lcdW: W, lcdH: H, showBox: SHOW });
  assert.deepEqual(ops.map((o) => [o.kind, o.alphaPct, o.box]), [['tone', 80, [0, 0, W, H]]], 'state 0, still tinted, full LCD');
  assert.equal(rop2PercentToAlpha255(80), 204);
  const blended = planCameraFxOverlays(fx({ tone: { on: 1, alpha: 50, color: 0x00ff0000, target: 60, tail: 3 } }), { lcdW: W, lcdH: H })[0];
  assert.equal(blended.mode, 3);
  assert.equal(blended.alpha255, rop2Change255Alpha(50));
  const opaque = planCameraFxOverlays(fx({ tone: { on: 1, alpha: 50, color: 0, target: 120, tail: 3 } }), { lcdW: W, lcdH: H })[0];
  assert.equal(opaque.alpha255, 255, 'target > 100 → DM_FillRectBlendingRGB (@0x5f9a4)');
  // DM_FillRectAlphaRGB 565 arm: 80 % black over white.
  const lcd = makeSoftwareCanvas(4, 4);
  lcd.ctx.fillStyle = '#ffffff'; lcd.ctx.fillRect(0, 0, 4, 4);
  fillRectAlphaRGB565(lcd.ctx, 0, 0, 4, 4, 0x000000, 80);
  // a = 204, inv = 51: R5 = (51*248)>>11 = 6 → 0x31, G6 = (51*252)>>10 = 12 → 0x30
  assert.deepEqual(pixelAt(lcd.px, 4, 1, 1), [49, 48, 49, 255]);
});

test('map fade paints only in camera state 16; covered short-circuits every overlay', () => {
  const mapFade = { level: 40, color: 0 };
  assert.equal(planCameraFxOverlays(fx({ state: 0 }), { lcdW: W, lcdH: H, showBox: SHOW, mapFade }).length, 0, 'finished fade: nothing');
  const on = planCameraFxOverlays(fx({ state: 16 }), { lcdW: W, lcdH: H, showBox: SHOW, mapFade });
  assert.deepEqual(on.map((o) => [o.kind, o.alphaPct, o.box]), [['fade', 60, [0, 0, W, H]]]);
  const covered = planCameraFxOverlays(fx({ state: 3, count: 0, covered: 1, tone: { on: 1, alpha: 50, color: 0, target: 50, tail: 0 } }), { lcdW: W, lcdH: H, showBox: SHOW });
  assert.deepEqual(covered.map((o) => o.kind), ['covered'], 'the @0x5f144 early return skips flash and tone');
});

test('shake bars: only where the shaken window leaves the map (camera at an edge)', () => {
  // non-scrolling 240-wide map: camX 0 = maxCamX; op60 X offsets are <= 0.
  assert.deepEqual(planShakeBars({ shakeX: -3, shakeY: 0, camera: { x: 0, y: 0, maxX: 0, maxY: 0 }, box: SHOW }), [[237, 90, 3, 220]]);
  assert.deepEqual(planShakeBars({ shakeX: 0, shakeY: 4, camera: { x: 0, y: 0, maxX: 0, maxY: 0 }, box: SHOW }), [[0, 90, 240, 4]]);
  assert.deepEqual(planShakeBars({ shakeX: 0, shakeY: -5, camera: { x: 0, y: 0, maxX: 0, maxY: 0 }, box: SHOW }), [[0, 305, 240, 5]]);
  assert.deepEqual(planShakeBars({ shakeX: -3, shakeY: 0, camera: { x: 40, y: 0, maxX: 80, maxY: 0 }, box: SHOW }), [], 'mid-scroll: the camera absorbs it');
});

test('DM_MaskShape: black outside r, 4 feather rings inside (alpha 0xc8/0x96/0x64/0x32)', () => {
  const lcd = makeSoftwareCanvas(64, 64);
  lcd.ctx.fillStyle = '#ffffff'; lcd.ctx.fillRect(0, 0, 64, 64);
  paintMaskShape(lcd.ctx, { cx: 32, cy: 32, shape: 0, radius: 20 }, 64, 64);
  assert.deepEqual(pixelAt(lcd.px, 64, 0, 0), [0, 0, 0, 255], 'corner band');
  assert.deepEqual(pixelAt(lcd.px, 64, 32, 32), [255, 255, 255, 255], 'centre untouched');
  assert.deepEqual(pixelAt(lcd.px, 64, 32 + 21, 32), [0, 0, 0, 255], 'd > r: black');
  assert.deepEqual(pixelAt(lcd.px, 64, 32 + 20, 32), [0, 0, 0, 255], 'x = cx + r lies in the right band (DM_FillRect @0x3750c)');
  // d = 19 (361 > (r-2)² = 324): 0xc8 → R/B (31 * (31-25)) >> 5 = 5, G6 = (62 * (62-50)) >> 6 = 11.
  assert.deepEqual(pixelAt(lcd.px, 64, 32 + 19, 32).slice(0, 3), [41, 44, 41], 'outer feather ring');
  // d = 10 (100 > (r-12)² = 64 only): 0x32 → R/B (31*25)>>5 = 24, G6 = (62*50)>>6 = 48.
  assert.deepEqual(pixelAt(lcd.px, 64, 32 + 10, 32).slice(0, 3), [198, 195, 198], 'inner feather ring');
  assert.deepEqual(pixelAt(lcd.px, 64, 32 + 7, 32).slice(0, 3), [255, 255, 255], 'd² = 49 <= 64: untouched');
});

/* ------------------------------------------------------ objects / background */

test('reverse = effect 0x11: every part becomes a blend-17 (invert) opaque DM_DrawEffect, flip/box kept', () => {
  assert.deepEqual(ROP2_REVERSE_EFFECT, { blend: 0x11, alpha255: 0xff });
  const narrow = { op: 'drawImageMirror', mode: 8, child: 2, left: 10, top: 20, width: 7, height: 9 };
  const n = applyObjectEffect(narrow, ROP2_REVERSE_EFFECT);
  assert.deepEqual(
    [n.op, n.mode, n.scale, n.alpha255, n.angle, n.left, n.top, n.boxW, n.boxH, n.effectParams.arg4, n.effectParams.arg5],
    ['drawEffect', 8, 17, 255, 0, 10, 20, 7, 9, 100, 100],
    'narrow: own flip (8), 100/100, angle 0, the same centred box — NOT a mirror of a plain part',
  );
  const plain = applyObjectEffect({ op: 'drawImage', mode: 0x10, left: 0, top: 0, width: 4, height: 4 }, ROP2_REVERSE_EFFECT);
  assert.equal(plain.mode, 0x10, 'a plain part stays unflipped');
  const wide = applyObjectEffect({ op: 'drawEffect', mode: 4, scale: 3, alpha255: 120, angle: 90, left: 1, top: 2, boxW: 5, boxH: 6, effectParams: { arg4: 80, arg5: 80, arg6: 90, arg7: 120 } }, ROP2_REVERSE_EFFECT);
  assert.deepEqual([wide.scale, wide.alpha255, wide.mode, wide.angle, wide.effectParams.arg4, wide.effectParams.arg7], [17, 255, 4, 90, 80, 255], 'wide: own flip/angle/scale, blend 17, effect alpha');
  // planRoomSprites wiring (real corpus room 89 uses op51 [1]/[0]).
  const maps = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8')).maps;
  const spritesJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'sprites.json'), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'manifest.json'), 'utf8'));
  const payloads = new Map(spritesJson.sprites.map((e) => [e.name, e.payloadHex]));
  const records = new Map(manifest.records.map((r) => [r.name, r]));
  const images = new Map(manifest.images.map((i) => [i.id, i]));
  const deps = {
    parseDefinition: (name) => (payloads.get(name) ? Uint8Array.from(Buffer.from(payloads.get(name), 'hex')) : null),
    containerChildren: (name) => (records.get(name)?.imageIds ?? []).map((id) => ({ width: images.get(id).width, height: images.get(id).height })),
  };
  const room = maps.find((r) => (r.sprites ?? []).length > 0);
  const plainPlans = planRoomSprites(room, { ...deps });
  const revPlans = planRoomSprites(room, { ...deps, reverse: 1 });
  assert.ok(plainPlans.length > 0);
  for (let i = 0; i < plainPlans.length; i += 1) {
    for (let k = 0; k < plainPlans[i].parts.length; k += 1) {
      const a = plainPlans[i].parts[k];
      const b = revPlans[i].parts[k];
      assert.equal(b.op, 'drawEffect');
      assert.equal(b.scale, 17);
      assert.equal(b.alpha255, 255);
      assert.deepEqual([b.left, b.top], [a.left, a.top], 'placement unchanged (no mirror of positions)');
    }
  }
});

test('background: shaken window + show-rect clip; reverse = white fill + inverted blit', () => {
  const lcd = makeSoftwareCanvas(W, H);
  const img = { width: 240, height: 220, px: new Uint8ClampedArray(240 * 220 * 4) };
  for (let i = 0; i < img.px.length; i += 4) { img.px[i] = 0x40; img.px[i + 1] = 0x80; img.px[i + 2] = 0xc0; img.px[i + 3] = 255; }
  const res = paintRoomBackground(lcd.ctx, img, { left: -3, top: 90 + 4, clip: SHOW });
  assert.deepEqual(res.box, [0, 94, 237, 216], 'shifted by (-3,+4), clipped to the show rect');
  assert.deepEqual(pixelAt(lcd.px, W, 238, 100), [0, 0, 0, 0], 'the uncovered right sliver stays unpainted');
  const inv = makeSoftwareCanvas(W, H);
  paintRoomBackground(inv.ctx, img, { left: 0, top: 90, clip: SHOW, blend: 0x11, alpha255: 0xff, whiteFill: true });
  // 565 blend-17 table on 5-bit channels (green on its top 5 bits, stored
  // T<<6): (31-8, (31-16)*2, 31-24) → upscaled.
  assert.deepEqual(pixelAt(inv.px, W, 10, 100), [0xbd, 0x79, 0x39, 255]);
  assert.deepEqual(pixelAt(inv.px, W, 10, 60), [0, 0, 0, 0], 'outside the show rect: untouched');
});

test('boot renderRoom: reverse inverts the background over white; overlays use the show rect', async () => {
  const base = path.join(ROOT, 'public', 'assets2');
  const readJson = (n) => JSON.parse(fs.readFileSync(path.join(base, n), 'utf8'));
  const manifestJson = readJson('manifest.json');
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const lcd = makeSoftwareCanvas(W, H);
  const renderer = {
    ctx: lcd.ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  lcd.ctx.beginPath = () => {}; lcd.ctx.rect = () => {}; lcd.ctx.fill = () => {}; lcd.ctx.roundRect = () => {}; lcd.ctx.fillText = () => {};
  const rawFill = lcd.ctx.fillRect.bind(lcd.ctx);
  lcd.ctx.fillRect = (...args) => {
    const m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(lcd.ctx.fillStyle);
    if (m) lcd.ctx.fillStyle = `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}`;
    if (!/^#[0-9a-f]{6}$|^rgb\(/i.test(lcd.ctx.fillStyle)) return; // HUD styles are not under test here
    rawFill(...args);
  };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(n), href: 'http://localhost/?game=2' });
  const s = boot.session;
  boot.enterScene(89);
  for (let n = 0; n < 6000 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  s.camFx.reverse = 1;
  let r = await boot.renderRoom();
  assert.equal(r.background.background, 'effect');
  assert.equal(r.background.blend, 17);
  // the (all-zero, i.e. zero-skipped) staged art leaves the white fill visible
  const [sx, sy] = [r.showBox[0] + 5, r.showBox[1] + 5];
  assert.deepEqual(pixelAt(lcd.px, W, sx, sy), [255, 255, 255, 255], 'white fill under the show rect (@0x5edac)');
  s.camFx.reverse = 0;
  s.camFx.state = 3; s.camFx.count = 2; s.camFx.flashMode = 1;
  r = await boot.renderRoom();
  assert.deepEqual(r.camFx.overlays, ['flash']);
  assert.deepEqual(pixelAt(lcd.px, W, 5, r.showBox[1] - 5), [0, 0, 0, 255], 'above the show rect: not flashed');
  assert.deepEqual(pixelAt(lcd.px, W, 5, r.showBox[1] + 5), [255, 255, 255, 255], 'inside: flashed');
});

test('boot renderRoom: [S03-03] cover-out and blind-in paint pre-increment ramp step (Map_drawMap @0x5fe30/@0x5fd6c)', async () => {
  const base = path.join(ROOT, 'public', 'assets2');
  const readJson = (n) => JSON.parse(fs.readFileSync(path.join(base, n), 'utf8'));
  const dims = new Map(readJson('manifest.json').images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const lcd = makeSoftwareCanvas(W, H);
  const renderer = {
    ctx: lcd.ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  lcd.ctx.beginPath = () => {}; lcd.ctx.rect = () => {}; lcd.ctx.fill = () => {}; lcd.ctx.roundRect = () => {}; lcd.ctx.fillText = () => {};
  const rawFill = lcd.ctx.fillRect.bind(lcd.ctx);
  lcd.ctx.fillRect = (...args) => {
    const m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(lcd.ctx.fillStyle);
    if (m) lcd.ctx.fillStyle = `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}`;
    if (!/^#[0-9a-f]{6}$|^rgb\(/i.test(lcd.ctx.fillStyle)) return;
    rawFill(...args);
  };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(n), href: 'http://localhost/?game=2' });
  const s = boot.session;
  boot.enterScene(89);
  // State 5: Map_drawMap @0x5fe30 reads camera+0x29 (progress) to size extent, then increments @0x601c4.
  // When progress was incremented to 1 during post-pass, progressDrawn is 0; first frame must paint extent 0.
  s.camFx.state = 5;
  s.camFx.progress = 1;
  s.camFx.progressDrawn = 0;
  s.camFx.coverSpeed = 1; // bottom
  s.camFx.step = 44;
  const r = await boot.renderRoom();
  // With progress 0, extent is 0 -> no cover overlay is painted.
  assert.equal(r.camFx.overlays.includes('cover'), false, 'first frame of cover-out has height 0 (no overlay painted yet)');
});

