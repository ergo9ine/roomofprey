/** RoP2 (pack 2) op48 map-title banner parity (TS-01).
 *
 *  Native: GameFrame_drawTitle @0x43d44 (libroomofprey2.arm32, text VA ==
 *  file offset), reached from EventMgr_Render @0x3fc1c and the
 *  GameFrame_Render tail @0x458a4 while the [event+0x370] counter byte is
 *  non-negative. op48 (@0x3ec18) arms step 0 + loads the i/IMG_G_T bank;
 *  tickMovie case 48 (@0x3df70) blocks until drawTitle terminates the run
 *  at step 25 (strb -1 @0x43e24). Every step 0..24 paints the fullscreen
 *  black DM_FillRectAlphaRGB fade (percent 20/40/60../50/40/30/20/10/0);
 *  steps 1..13 add the G_T card: child-6 bands at (CX,CY-120)/(CX,CY+54)
 *  (top plain flip 0x10, bottom V flip 4, blend 3 multiply), child 7 at
 *  (CX,CY) on steps 2..7, the four 0x707070 rules, the floor art
 *  (MiniMap_getFloor(_iMiniMapIdx) = first k with _iMapIdx[k] >= idx else
 *  5, bounds 6/13/20/29/36 @0x8d474) sliding 172->179, and the white room
 *  title sliding 215->207 (anchor 1 = centred).
 *
 *  The port held the wait + the input gate but painted nothing; these tests
 *  pin the words and the paint (opening site scene 0 + map-entry sites).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP2Boot } from '../src/game/rop2/boot.js';
import {
  ROP2_TITLE_BANNER,
  rop2TitleBannerPct,
  rop2TitleBandPct,
  rop2TitleArtY,
  rop2TitleTextY,
  describeRoP2TitleBannerDraw,
  paintRoP2TitleBanner,
} from '../src/render/rop2/banner.js';
import { ROP2_MINIMAP_FLOOR_BOUNDS } from '../src/render/rop2/title.js';
import { createBitmapFont } from '../src/render/font.js';
import { layoutRoP2Text, drawRoP2Page, rop2HfGetWidth } from '../src/render/rop2/text.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => P2BIN.readUInt32LE(va);
const ASSETS = path.join(ROOT, 'public', 'assets2');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const MANIFEST = readJson(path.join(ASSETS, 'manifest.json'));
const IMAGES = new Map(MANIFEST.images.map((i) => [i.id, i]));
const GT = MANIFEST.records.find((r) => r.name === 'i/IMG_G_T');
const GT_SRC = GT.imageIds.map((id) => IMAGES.get(id).src);
const GT_DIM = new Map(MANIFEST.images.map((i) => [i.src, { width: i.width, height: i.height }]));
const norm = (v) => String(v).replaceAll('\\', '/').toLowerCase();
const gtChildOfLoad = (src) => GT_SRC.findIndex((s) => norm(src).endsWith(norm(s)) || norm(s).endsWith(norm(src)));

/* ---------------------------------------------------------- native words */

test('native words: op48 arms step 0 and loads the i/IMG_G_T bank', () => {
  assert.equal(u32(0x3eab0), 0xea000058, 'onFunctions index-48 word -> 0x3ec18');
  assert.equal(u32(0x3ec20), 0xe5c35370, 'strb r5,[r3,#0x370] — step 0');
  assert.equal(u32(0x3ec24), 0xeb0015b4, 'bl GameFrame_loadTitleImg @0x442fc');
  assert.equal(u32(0x3ec28), 0xe1a00005, 'mov r0,r5 — park (return 0)');
  assert.equal(u32(0x442f4), 0x680, 'drawTitle literal: GOT slot 0x680 (_cGTitleImage)');
  assert.equal(u32(0x44314), 0xea001920, 'loadTitleImg tails Gbm_CreateGbmData @0x4a79c');
  assert.equal(P2BIN.subarray(0x860d0, 0x860d9).toString('latin1'), 'i/IMG_G_T', 'bank name @0x860d0');
  assert.deepEqual(ROP2_MINIMAP_FLOOR_BOUNDS, [6, 13, 20, 29, 36], 'art variant bounds (_iMapIdx @0x8d474 = 06 0d 14 1d 24)');
});

test('native words: the title wait blocks, both renders gate on bit 7, the escalator frees at 25', () => {
  assert.equal(u32(0x3ddec), 0xea00005f, 'tickMovie index-48 word -> 0x3df70');
  assert.equal(u32(0x3df74), 0xe5d33370, 'tickMovie case 48: ldrb [0x370]');
  assert.equal(u32(0x3df78), 0xe3130080, 'tst #0x80');
  assert.equal(u32(0x3df7c), 0x0affffd3, 'beq -> return 1 (blocked while non-negative)');
  assert.equal(u32(0x3fc14), 0xe3130080, 'EventMgr_Render: tst [0x370],#0x80');
  assert.equal(u32(0x3fc1c), 0xeb001048, 'bl GameFrame_drawTitle @0x43d44');
  assert.equal(u32(0x45894), 0xe3130080, 'GameFrame_Render tail: tst #0x80');
  assert.equal(u32(0x458a4), 0xeafff926, 'b GameFrame_drawTitle (idle frames too)');
  assert.equal(u32(0x43ddc), 0x03a08014, 'step 0 -> pct 20 (moveq r8,#0x14)');
  assert.equal(u32(0x43df0), 0x03a08028, 'step 1 -> pct 40 (moveq r8,#0x28)');
  assert.equal(u32(0x43dfc), 0xd3a0803c, 'steps 2..18 -> pct 60 (movle r8,#0x3c)');
  assert.equal(u32(0x43e04), 0xe3e08009, 'fade-out arm: mvn r8,#9 (r8 = step*-10-16)');
  assert.equal(u32(0x43e24), 0xe5c63370, 'terminate: strb -1,[0x370]');
  assert.equal(u32(0x43e68), 0x0a00007a, 'step 0 skips the card (beq -> increment)');
  assert.equal(u32(0x4405c), 0xe2833001, 'add r3,r3,#1');
  assert.equal(u32(0x44060), 0xe5c23370, 'strb [0x370] — +1 per rendered frame');
  assert.equal(u32(0x43e54), 0xebffbfae, 'bl DM_FillRectAlphaRGB (the fullscreen fade)');
  assert.equal(u32(0x442f8), 0x707070, 'band colour literal 0x707070');
});

test('native words: the card — bands, rules, art slide, title slide', () => {
  assert.equal(u32(0x43ee4), 0xe3a01006, 'Gbm_getGbm child 6 (the bands)');
  assert.equal(u32(0x4416c), 0xe3a01007, 'Gbm_getGbm child 7 (steps 2..7 centre)');
  assert.equal(u32(0x43f08), 0xe3a00010, 'top band flip 0x10 (plain)');
  assert.equal(u32(0x43f94), 0xe3a02004, 'bottom band flip 4 (V-mirror)');
  assert.equal(u32(0x43f18), 0xe3a02003, 'GM_DrawEffect blend 3 (multiply)');
  assert.equal(u32(0x43f1c), 0xe3a000ff, 'alpha byte 0xff');
  assert.equal(u32(0x43ed4), 0xe3a09011, 'anchor 0x11 (bands + floor art)');
  assert.equal(u32(0x441ac), 0xe3a01012, 'anchor 0x12 (child 7 centre)');
  assert.equal(u32(0x43e78), 0xe2433078, 'top band y = CY-0x78');
  assert.equal(u32(0x43e74), 0xe283c036, 'bottom band y = CY+0x36');
  assert.equal(u32(0x44080), 0xe2488056, 'rule gap = (W-0x56)>>1');
  assert.equal(u32(0x44088), 0xe243e823, 'art base = CY-0x23');
  assert.equal(u32(0x4408c), 0xe283c815, 'text base = CY+0x15');
  assert.equal(u32(0x44148), 0xe3530003, 'slide switch: cmp step,#3');
  assert.equal(u32(0x4414c), 0x908ff103, 'addls pc,pc,r3,lsl#2');
  assert.equal(u32(0x44240), 0xeb001877, 'bl Gbm_DrawGbmImg (floor art)');
  assert.equal(u32(0x44258), 0xeb0068e0, 'bl Map_drawMapTitle (white, anchor 1)');
});

/* ------------------------------------------------------- recorders/boot */

function makeRecorder({ pixels = true } = {}) {
  const loads = [];
  const fills = [];
  const draws = [];
  const xforms = [];
  const locks = [];
  const puts = [];
  const target = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1, fillStyle: '#000000', strokeStyle: '#000000', globalCompositeOperation: 'source-over',
    save() { xforms.push(['save']); },
    restore() { xforms.push(['restore']); },
    translate(x, y) { xforms.push(['translate', x, y]); },
    scale(x, y) { xforms.push(['scale', x, y]); },
    setTransform() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {},
    rect() {}, clip() {}, fill() {}, stroke() {}, clearRect() {}, strokeRect() {},
    fillRect(x, y, w, h) { fills.push({ x, y, w, h, style: String(target.fillStyle), alpha: target.globalAlpha }); },
    drawImage(img, ...args) { draws.push({ src: img?.src ?? null, w: img?.width ?? null, h: img?.height ?? null, args, alpha: target.globalAlpha }); },
    measureText(t) { return { width: String(t).length * 8 }; },
    fillText() {}, strokeText() {},
  };
  if (pixels) {
    target.getImageData = (x, y, w, h) => {
      locks.push([x, y, w, h]);
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) };
    };
    target.putImageData = (img, x, y) => { puts.push([img?.width ?? null, img?.height ?? null, x, y]); };
    target.createImageData = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) });
  } else {
    // Present-but-undefined: the proxy below must not fabricate pixel access
    // (the painters gate their exact leaves on typeof getImageData).
    target.getImageData = undefined;
    target.putImageData = undefined;
  }
  const ctx = new Proxy(target, {
    get(t, p) { return p in t ? t[p] : (() => {}); },
    set(t, p, v) { t[p] = v; return true; },
  });
  const renderer = {
    ctx,
    loadImage: async (src, format) => {
      const url = String(src);
      loads.push({ src: url, format: format ?? null });
      const d = GT_DIM.get(url) ?? { width: 8, height: 8 };
      const img = { __id: url, src: url, width: d.width, height: d.height };
      if (pixels) img.px = new Uint8ClampedArray(d.width * d.height * 4);
      return img;
    },
  };
  return { ctx, renderer, loads, fills, draws, xforms, locks, puts };
}

function stubDocument(ctx) {
  globalThis.document = {
    createElement(tag) {
      if (tag !== 'canvas') throw new Error(`unexpected element ${tag}`);
      return { width: 0, height: 0, getContext: () => ctx };
    },
  };
}

async function bootPack2(rec) {
  stubDocument(rec.ctx);
  return createRoP2Boot({
    renderer: rec.renderer,
    href: 'http://localhost/?game=2',
    fetchJson: async (n) => readJson(path.join(ASSETS, n)),
    setStatus() {},
  });
}

/** Play forward until the op48 title wait (dialogue/select/popup answered). */
function driveToTitle(session, cap = 20000) {
  const inputs = { dialogue: 0, select: [], popup: [] };
  for (let n = 0; n < cap; n += 1) {
    if (session.wait === 'title') return inputs;
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') { inputs.dialogue += 1; session.advanceDialogue(); } else if (session.wait === 'select') { inputs.select.push(session.select.selected); session.respondSelect(0); } else if (session.wait === 'popup') { inputs.popup.push(session.popup.type); session.dismissPopup(); } else if ((session.wait === null || session.wait === undefined) && !session.busy) break;
    else session.tick(50);
  }
  assert.equal(session.wait, 'title', 'the drive reaches the op48 title wait');
  return inputs;
}

function drainTitle(session) {
  for (let n = 0; n < 120 && (session.wait === 'title' || session.busy); n += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick(50);
  }
}

const gtLoads = (rec) => rec.loads.map((l) => gtChildOfLoad(l.src)).filter((c) => c >= 0).sort((a, b) => a - b);
const whiteDotsIn = (rec, y0, y1) => rec.fills.filter((f) => f.w === 1 && f.h === 1 && f.style === '#ffffff' && f.y >= y0 && f.y < y1);

/* ------------------------------------------------------- the opening site */

test('op48 opening banner: step 0 paints only the 20% fade, step 1 the card + room name', async () => {
  const rec = makeRecorder();
  const boot = await bootPack2(rec);
  boot.enterScene(boot.pack2.scenario.firstSceneId);
  const s = boot.session;
  const inputs = driveToTitle(s);
  assert.equal(s.mapId, 0, 'opening scene/map 0 (op48 at chunk 1 offset 12)');
  assert.equal(inputs.dialogue, 49, 'the 49 opening dialogue parks');
  assert.deepEqual(inputs.select, [0], 'row 0');
  assert.deepEqual(inputs.popup, [3, 3, 2], 'popup states dismissed');
  assert.equal(s.game.titleBannerStep, 0);
  const shippedTitle = boot.content.roomTitleByMap.get(0).name;
  assert.equal(shippedTitle, '오래된 식당', 'shipped room-0 title');

  rec.loads.length = 0; rec.fills.length = 0; rec.draws.length = 0;
  const r0 = await boot.renderRoom();
  assert.ok(r0.order.includes('title'), `order carries the banner (${r0.order.join(',')})`);
  assert.equal(r0.order[r0.order.length - 1], 'title', 'banner paints last (native @0x3fc0c, ptone/mosaic off)');
  assert.equal(r0.title.step, 0);
  assert.equal(r0.title.variant, 0, 'b7 0 -> floor 0 -> G_T child 0');
  assert.equal(r0.title.roomTitle, '오래된 식당');
  assert.deepEqual(gtLoads(rec), [], 'step 0 stages no art (@0x43e68 beq skips the card)');
  assert.deepEqual(whiteDotsIn(rec, 200, 232), [], 'step 0 draws no title text');
  const fills0 = r0.title.images.filter((im) => im.kind === 'fill');
  assert.equal(fills0.length, 1, 'step 0 is exactly the fullscreen fade');
  assert.deepEqual([fills0[0].x, fills0[0].y, fills0[0].w, fills0[0].h], [0, 0, 240, 400]);
  assert.equal(fills0[0].pct, 20, 'step-0 percent (@0x43ddc moveq r8,#0x14)');
  assert.equal(fills0[0].color, 0);

  s.tick(50);
  assert.equal(s.game.titleBannerStep, 1);
  rec.loads.length = 0; rec.fills.length = 0; rec.draws.length = 0;
  const r1 = await boot.renderRoom();
  assert.equal(r1.title.step, 1);
  assert.deepEqual(gtLoads(rec), [0, 6], 'step 1 stages the floor art + the bands (child 7 joins at step 2)');
  assert.equal(r1.title.roomTitle, '오래된 식당');
  const art1 = r1.title.images.find((im) => im.kind === 'gbm');
  assert.equal(art1.child, 0);
  assert.deepEqual([art1.x, art1.y, art1.anchor], [120 - (23 >> 1), 172, 0x11], 'child 0 (23x19) centred at (120,172)');
  const bands1 = r1.title.images.filter((im) => im.kind === 'effect');
  assert.deepEqual(bands1.map((b) => [b.child, b.flip, b.blend, b.alpha255]), [[6, 0x10, 3, 0xff], [6, 4, 3, 0xff]], 'top plain / bottom V-mirror, blend 3 multiply, alpha 0xff');
  assert.deepEqual([bands1[0].x, bands1[0].y], [0, 80], 'top band (240x84) at (120,80) anchor 0x11');
  assert.deepEqual([bands1[1].x, bands1[1].y], [0, 254], 'bottom band at (120,254) anchor 0x11');
  const rules1 = r1.title.images.filter((im) => im.kind === 'fill' && im.color === 0x707070);
  assert.deepEqual(rules1.map((r) => [r.x, r.y, r.w, r.h, r.pct]),
    [[0, 200, 77, 1, 60], [163, 200, 77, 1, 60], [77, 198, 1, 5, 60], [162, 198, 1, 5, 60]],
    'the four 0x707070 rules at band pct 60 (step 1 @0x4404c)');
  const dots = whiteDotsIn(rec, 215, 231);
  assert.ok(dots.length > 0, 'the white room title lands on the text row (y 215)');
  const xs = dots.map((d) => d.x);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  assert.ok(Math.abs(cx - 120) <= 2, `title centred on x=120 (span centre ${cx})`);
  assert.deepEqual(r1.title.missing, [], 'nothing missing on shipped assets');
});

/* ------------------------------------------------------- map-entry sites */

test('op48 map-entry banner: scene 52 paints floor-2 art + its own room title', async () => {
  const rec = makeRecorder();
  const boot = await bootPack2(rec);
  boot.enterScene(52);
  const s = boot.session;
  driveToTitle(s);
  assert.equal(s.mapId, 52);
  assert.equal(s.game.titleBannerStep, 0);
  const scene = boot.pack2.scenario.byScene.get(52);
  assert.equal(scene.roomId, 22);
  assert.equal(scene.header.b7, 20, 'miniMapIdx 20 -> floor 2');
  const shippedTitle = boot.content.roomTitleByMap.get(22).name;
  assert.ok(typeof shippedTitle === 'string' && shippedTitle.length > 0);

  s.tick(50);
  rec.loads.length = 0; rec.fills.length = 0; rec.draws.length = 0;
  const r1 = await boot.renderRoom();
  assert.ok(r1.order.includes('title'));
  assert.equal(r1.title.step, 1);
  assert.equal(r1.title.variant, 2, 'first bound >= 20 is 20 -> index 2');
  assert.ok(gtLoads(rec).includes(2), `G_T child 2 staged (${gtLoads(rec).join(',')})`);
  assert.ok(!gtLoads(rec).includes(0), 'no opening art on another floor');
  assert.equal(r1.title.roomTitle, shippedTitle);
  const text = r1.title.images.find((im) => im.kind === 'text');
  assert.equal(text.text, shippedTitle);
  assert.deepEqual([text.x, text.y, text.anchor], [120, 215, 1], 'centred title at (120,215) on step 1');
  assert.ok(whiteDotsIn(rec, 215, 231).length > 0, 'the room-22 title reaches the canvas');
});

test('op48 banner variants: b7 picks the G_T floor child 1..5 across map entries', async () => {
  const rec = makeRecorder();
  const boot = await bootPack2(rec);
  const s = boot.session;
  for (const [sceneId, want] of [[16, 1], [52, 2], [70, 3], [90, 4], [126, 5]]) {
    boot.enterScene(sceneId);
    driveToTitle(s);
    s.tick(50);
    rec.loads.length = 0;
    const r = await boot.renderRoom();
    const scene = boot.pack2.scenario.byScene.get(sceneId);
    assert.equal(r.title.variant, want, `scene ${sceneId} (b7 ${scene.header.b7}) -> child ${want}`);
    assert.ok(gtLoads(rec).includes(want), `scene ${sceneId} stages G_T child ${want}`);
    assert.equal(r.title.roomTitle, boot.content.roomTitleByMap.get(scene.roomId).name, `scene ${sceneId} titles room ${scene.roomId}`);
    drainTitle(s);
    assert.equal(s.game.titleBannerStep, -1, `scene ${sceneId} banner released`);
  }
});

/* ------------------------------------------------------------- the timing */

test('op48 banner timing: 25 painted steps, card arms, then release', async () => {
  const rec = makeRecorder();
  const boot = await bootPack2(rec);
  boot.enterScene(52);
  const s = boot.session;
  driveToTitle(s);
  const fade = [20, 40, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 50, 40, 30, 20, 10, 0];
  for (let step = 0; step <= 24; step += 1) {
    assert.equal(s.game.titleBannerStep, step, `VM holds step ${step}`);
    const r = await boot.renderRoom();
    assert.ok(r.order.includes('title'), `step ${step} paints the banner`);
    const fills = r.title.images.filter((im) => im.kind === 'fill' && im.color === 0);
    assert.equal(fills.length, 1, `step ${step}: one fullscreen fade`);
    assert.equal(fills[0].pct, fade[step], `step ${step}: fade pct ${fade[step]}`);
    const card = r.title.images.some((im) => im.kind === 'gbm');
    assert.equal(card, step >= 1 && step <= 13, `step ${step}: card ${step >= 1 && step <= 13 ? 'on' : 'off'} (@0x44054 ble)`);
    const centre = r.title.images.some((im) => im.kind === 'effect' && im.child === 7);
    assert.equal(centre, step >= 2 && step <= 7, `step ${step}: child-7 ${step >= 2 && step <= 7 ? 'on' : 'off'} (@0x44018 bls)`);
    // S04-10: GameFrame_drawTitle @0x43d44 draws child 6 bands on steps 1..24
    const bands = r.title.images.filter((im) => im.kind === 'effect' && im.child === 6);
    assert.equal(bands.length, step >= 1 && step <= 24 ? 2 : 0, `step ${step}: child-6 bands ${step >= 1 && step <= 24 ? 'on' : 'off'} (S04-10 @0x43f74/@0x44004)`);
    if (step === 1 || step === 12) {
      const rules = r.title.images.filter((im) => im.kind === 'fill' && im.color === 0x707070);
      assert.ok(rules.length === 4 && rules.every((q) => q.pct === 60), `step ${step}: band pct 60`);
    }
    if (step === 13) {
      const rules = r.title.images.filter((im) => im.kind === 'fill' && im.color === 0x707070);
      assert.ok(rules.length === 4 && rules.every((q) => q.pct === 40), 'step 13: band pct 40 (@0x44034)');
    }
    if (step === 5) {
      const rules = r.title.images.filter((im) => im.kind === 'fill' && im.color === 0x707070);
      assert.ok(rules.length === 4 && rules.every((q) => q.pct === 100), 'mid-run: band pct 100');
    }
    s.tick(50);
  }
  assert.equal(s.game.titleBannerStep, -1, 'step 25 frees (strb -1 @0x43e24)');
  // [S01-04] Native tickMovie @0x3df70 tests the step BEFORE drawTitle;
  // step 25's drawTitle frees the banner but tickMovie already reported busy.
  // The wait clears on the NEXT frame (frame 26), matching native frame count.
  assert.equal(s.wait, 'title', 'step 25 frees but tickMovie still busy on that frame');
  s.tick(50);
  assert.equal(s.wait, null, 'frame 26 releases (tickMovie sees 0xff high bit @0x3df78)');
  const r = await boot.renderRoom();
  assert.ok(!r.order.includes('title'), 'no banner once released');
  assert.equal(r.title, null);
});

/* -------------------------------------------------- plan/painter unit pins */

test('banner plan: gates, percent arms, slides and live-lcd geometry', () => {
  assert.equal(ROP2_TITLE_BANNER.record, 'i/IMG_G_T');
  for (const bad of [-1, 25, 26, null, 1.5]) assert.deepEqual(describeRoP2TitleBannerDraw({ step: bad }), [], `step ${String(bad)} -> no ops`);
  const pct = [20, 40, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 50, 40, 30, 20, 10, 0];
  pct.forEach((p, step) => assert.equal(rop2TitleBannerPct(step), p, `fade pct step ${step}`));
  assert.equal(rop2TitleBannerPct(25), null, 'step 25 terminates (no paint)');
  for (const step of [0, 13]) assert.equal(rop2TitleBandPct(step), 40, `band pct step ${step}`);
  for (const step of [1, 12]) assert.equal(rop2TitleBandPct(step), 60, `band pct step ${step}`);
  for (const step of [2, 7, 11]) assert.equal(rop2TitleBandPct(step), 100, `band pct step ${step}`);
  assert.deepEqual([1, 2, 3, 4, 13].map((st) => [rop2TitleArtY(st, 200), rop2TitleTextY(st, 200)]),
    [[172, 215], [176, 210], [178, 208], [179, 207], [179, 207]], 'art/text slides (jump table @0x44150)');
  const ops0 = describeRoP2TitleBannerDraw({ step: 0 });
  assert.equal(ops0.length, 1, 'step 0 is the fade alone');
  assert.deepEqual(
    { kind: ops0[0].kind, x: ops0[0].x, y: ops0[0].y, w: ops0[0].w, h: ops0[0].h, pct: ops0[0].pct, color: ops0[0].color },
    { kind: 'fill', x: 0, y: 0, w: 240, h: 400, pct: 20, color: 0 });
  const ops1 = describeRoP2TitleBannerDraw({ step: 1, miniMapIdx: 20, roomTitle: 't' });
  assert.deepEqual(ops1.map((o) => o.kind), ['fill', 'effect', 'effect', 'fill', 'fill', 'fill', 'fill', 'gbm', 'text'], 'step-1 op order (native call order)');
  assert.equal(ops1.find((o) => o.kind === 'gbm').child, 2, 'miniMapIdx 20 -> floor 2');
  assert.equal(describeRoP2TitleBannerDraw({ step: 1, miniMapIdx: -1, roomTitle: 't' }).find((o) => o.kind === 'gbm').child, 0, 'negative idx -> floor 0');
  assert.equal(describeRoP2TitleBannerDraw({ step: 1, miniMapIdx: 44, roomTitle: 't' }).find((o) => o.kind === 'gbm').child, 5, 'idx 44 -> floor 5');
  assert.ok(!describeRoP2TitleBannerDraw({ step: 1, roomTitle: null }).some((o) => o.kind === 'text'), 'no text without a title (never invented)');
  const ops2 = describeRoP2TitleBannerDraw({ step: 2, miniMapIdx: 0, roomTitle: 't' });
  assert.ok(ops2.some((o) => o.kind === 'effect' && o.child === 7), 'child 7 joins at step 2');
  const ops8 = describeRoP2TitleBannerDraw({ step: 8, miniMapIdx: 0, roomTitle: 't' });
  assert.ok(!ops8.some((o) => o.kind === 'effect' && o.child === 7), 'child 7 leaves after step 7');
  const ops14 = describeRoP2TitleBannerDraw({ step: 14, miniMapIdx: 0, roomTitle: 't' });
  // S04-10: GameFrame_drawTitle @0x43d44 draws child 6 image bands at @0x43f74/@0x44004
  // for all nonzero steps 1..24 before the step <= 13 card test @0x44050.
  assert.deepEqual(ops14.map((o) => o.kind), ['fill', 'effect', 'effect'], 'steps 14..24 retain child 6 image bands');
  const live = describeRoP2TitleBannerDraw({ step: 1, miniMapIdx: 0, roomTitle: 't', lcd: { W: 200, H: 300 } });
  const art = live.find((o) => o.kind === 'gbm');
  assert.deepEqual([art.x, art.y], [100, 150 - 28], 'CX/CY derive from the live LCD (never baked)');
  const rules = live.filter((o) => o.kind === 'fill' && o.color === 0x707070);
  assert.deepEqual([rules[0].x, rules[0].y, rules[0].w, rules[0].h], [0, 150, (200 - 86) >> 1, 1], 'rule gap derives from W');
});

test('banner paint: recorder lane draws bands/art/rules/text, audits gaps', () => {
  const rec = makeRecorder({ pixels: false });
  stubDocument(rec.ctx);
  const bank = GT_SRC.map((src) => {
    const d = GT_DIM.get(src);
    return { src, width: d.width, height: d.height };
  });
  const seen = [];
  const font = {
    font: { drawGlyph(ctx, ch, x, y, color) { seen.push([ch, x, y, color]); } },
    layout: (text, opts) => ({ pages: [{ pageIndex: 0, lines: [{ items: [...text].map((char, i) => ({ char, drawX: i * 16, x: i * 16, advance: 16, color: opts?.defaultColor ?? '#ffffff' })), width: text.length * 16, lineIndex: 0 }] }] }),
    drawPage: (ctx, f, page, ox, oy) => {
      let drawn = 0;
      for (const line of page.lines) for (const it of line.items) { f.drawGlyph(ctx, it.char, ox + it.drawX, oy, it.color); drawn += 1; }
      return drawn;
    },
  };
  const out = paintRoP2TitleBanner(rec.ctx, describeRoP2TitleBannerDraw({ step: 2, miniMapIdx: 20, roomTitle: 'AB' }), { banks: { 'i/IMG_G_T': bank }, font });
  assert.deepEqual(out.missing, [], 'shipped bank + font: nothing missing');
  assert.ok(out.painted > 0);
  const full = rec.fills.find((f) => f.w === 240 && f.h === 400);
  assert.ok(full, 'the fullscreen fade reaches the canvas');
  assert.equal(full.alpha, 0.6, 'step-2 fade pct 60');
  assert.ok(rec.fills.some((f) => f.w === 77 && f.h === 1 && f.y === 200), 'the rules reach the canvas');
  const artDraw = rec.draws.find((d) => d.w === 23 && d.h === 19);
  assert.ok(artDraw, 'the 23x19 floor art draws');
  assert.deepEqual(artDraw.args, [109, 176], 'centred at (120,176) anchor 0x11 on step 2');
  assert.ok(rec.xforms.some((x) => x[0] === 'scale' && x[1] === 1 && x[2] === -1), 'the bottom band V-mirrors (flip 4)');
  assert.equal(seen.map((g) => g[0]).join(''), 'AB', 'the title glyphs draw');
  assert.ok(seen.every((g) => g[2] === 210 && g[3] === '#ffffff'), 'white, on the step-2 text row (y 210)');

  const rec2 = makeRecorder({ pixels: false });
  stubDocument(rec2.ctx);
  const thin = bank.slice();
  delete thin[7];
  const out2 = paintRoP2TitleBanner(rec2.ctx, describeRoP2TitleBannerDraw({ step: 2, miniMapIdx: 0, roomTitle: 't' }), { banks: { 'i/IMG_G_T': thin }, font: null });
  assert.ok(out2.missing.includes('i/IMG_G_T[7]'), 'a missing child is named, never remapped');
  assert.ok(out2.missing.includes('font'), 'a missing font is named');
  assert.ok(out2.painted > 0, 'the resolvable ops still paint');
});

test('banner paint: pixel lane runs the exact 565 leaves without throwing', () => {
  const rec = makeRecorder({ pixels: true });
  stubDocument(rec.ctx);
  const bank = GT_SRC.map((src) => {
    const d = GT_DIM.get(src);
    return { src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
  });
  const out = paintRoP2TitleBanner(rec.ctx, describeRoP2TitleBannerDraw({ step: 1, miniMapIdx: 0, roomTitle: 't' }), { banks: { 'i/IMG_G_T': bank }, font: null });
  assert.ok(out.missing.includes('font'));
  assert.ok(rec.puts.length > 0, 'the exact leaves commit pixels');
  assert.ok(out.painted > 0);
});

/* ------------------------------------------------------- the host pump arm */

test('banner pump: the title wait repaints every slice like a screenFx wait', () => {
  const app = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const start = app.indexOf('function syncRoP2SurfaceTransitions()');
  assert.ok(start > 0, 'the pack-2 transition pump exists');
  const body = app.slice(start, app.indexOf('function rop2PaintFrame()', start));
  assert.ok(body.length > 0);
  assert.match(body, /if \(snap\.wait === 'screenFx' \|\| snap\.wait === 'title'\) \{/,
    'same-wait title frames repaint every slice (drawTitle steps per RENDERED frame @0x44060)');
  assert.match(app, /\(advanced \|\| situMoved \|\| timerPolled\) && animSnap\.wait !== 'screenFx' && animSnap\.wait !== 'title'\)/,
    'the cell-move arm skips title (the transition arm already repaints — no duplicate)');
});

/* ------------------------------------------- S09-01: HF_GetWidth2 centring */

// S09-01: GameFrame_drawTitle @0x43d44 (0x44248..0x44258) calls
// Map_drawMapTitle(1, CX, textY, anchor=1) @0x5e5e0 (0x5e604..0x5e634), which
// delegates to ItemData_DrawTextAnchor @0x56858 -> HF_DrawItemTextAnchorH2
// @0x544b8. Its anchor==1 arm (@0x547c4..0x547e8) computes startX = x -
// (int16(HF_GetWidth2) >> 1), where HF_GetWidth2 @0x523cc initialises width to
// 1 (@0x523fc mov sl,#1) before adding 11/6 per Korean/ASCII glyph.
test('S09-01: banner room-title centring uses HF_GetWidth2 inclusive width (initial 1 + advances)', async () => {
  assert.equal(u32(0x5e634), 0xebffe087, 'Map_drawMapTitle @0x5e634 -> bl ItemData_DrawTextAnchor @0x56858');
  assert.equal(u32(0x568c4), 0xebfff6fb, 'ItemData_DrawTextAnchor @0x568c4 -> bl HF_DrawItemTextAnchorH2 @0x544b8');
  assert.equal(u32(0x547d4), 0xebfff6fc, 'HF_DrawItemTextAnchorH2 anchor 1 @0x547d4 -> bl HF_GetWidth2 @0x523cc');
  assert.equal(u32(0x547e0), 0xe04208c0, 'HF_DrawItemTextAnchorH2 @0x547e0 -> sub r0,r2,r0,asr #17');
  assert.equal(u32(0x523fc), 0xe3a0a001, 'HF_GetWidth2 @0x523fc -> mov sl,#1 (initial 1)');

  const rec = makeRecorder();
  const boot = await bootPack2(rec);
  boot.enterScene(boot.pack2.scenario.firstSceneId);
  driveToTitle(boot.session);
  boot.session.tick(50);
  rec.fills.length = 0;
  const r1 = await boot.renderRoom();
  const textOp = r1.title.images.find((im) => im.kind === 'text');
  assert.equal(textOp.text, '오래된 식당');
  assert.equal(rop2HfGetWidth('오래된 식당'), 62, '5 Korean (55) + 1 ASCII space (6) + initial 1 = 62');
  assert.equal(textOp.left, 89, '120 - (62 >> 1) = 89 (not 90 from advance sum 61)');
  const dots = whiteDotsIn(rec, 215, 231);
  const xs = dots.map((d) => d.x);
  assert.equal(Math.min(...xs), 90, 'room-0 leftmost white glyph ink pixel x');
  assert.equal(Math.max(...xs), 148, 'room-0 rightmost white glyph ink pixel x');

  const content = readJson(path.join(ASSETS, 'content.json'));
  const bitmapFont = createBitmapFont(readJson(path.join(ASSETS, 'font-glyphs.json')));
  const font = { font: bitmapFont, layout: layoutRoP2Text, drawPage: drawRoP2Page };
  const bank = GT_SRC.map((src) => {
    const d = GT_DIM.get(src);
    return { src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
  });
  let oddCount = 0;
  for (const rt of content.roomTitles) {
    const hfW = rop2HfGetWidth(rt.name);
    if ((hfW - 1) % 2 === 1) oddCount += 1;
    const ops = describeRoP2TitleBannerDraw({ step: 4, miniMapIdx: 0, roomTitle: rt.name });
    const out = paintRoP2TitleBanner(rec.ctx, ops, { banks: { 'i/IMG_G_T': bank }, font });
    const paintedText = out.images.find((im) => im.kind === 'text');
    assert.equal(paintedText.left, 120 - (hfW >> 1), `room ${rt.id} (${rt.name}) origin x`);
  }
  assert.equal(oddCount, 20, '20 of 47 shipped room names have odd advance sums');
});

