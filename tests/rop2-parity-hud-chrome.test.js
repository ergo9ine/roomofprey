/** Pack-2 (검은방 2) HUD chrome parity: GameFrame_drawUI @0x42b0c.
 *
 * GameFrame_Render @0x45850 calls drawUI right after Map_drawMap (@0x4585c)
 * and BEFORE drawGameBotUI (@0x45860). drawUI returns at H <= 300
 * (@0x42b2c), otherwise fills the bottom (0,H-0x32,W,0x32) @0x42b60 and top
 * (0,0,W,0x32) @0x42b7c bars black, then blits i/IMG_SPACE (240x24,
 * _imgSpace loaded by GameFrame_loadRes @0x44cf0) at (CX, 0x32-h) and,
 * vertically mirrored (effect byte 4 @0x42c24), at (CX, H-0x32), anchor
 * 0x11, alpha (-40*_iSpaceFrm - 1) & 0xff, then steps _iSpaceFrm down
 * (@0x42c80-0x42c90). Cursor_doingOkKey stores _iSpaceFrm = 4 (@0x30e2c/
 * @0x30e34) when EventMgr_OnEventMsgOkKey accepts a hotspot OK. EventMgr_Render
 * never calls drawUI (only GameFrame_Render @0x4585c and MiniGame_Render
 * @0x686f0 do), so the strips belong to the idle game frame alone. The port's
 * idle room painted neither the bars' strips nor the fade.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP2_HUD_SPACE_STRIP, rop2HudSpaceAlpha255, rop2HudDrawUIPlan,
  ROP2_HUD_SITU, createRoP2SituState, rop2SituSetDraw, rop2SituCheck, rop2SituDrawPlan,
  ROP2_HUD_ACTOR_BADGE, rop2ActorBadgePlan, ROP2_HUD_CHILD_DIMS,
} from '../src/render/native-hud.js';
import { createRoP2Boot } from '../src/game/rop2/boot.js';
import { createRoP2QuickMenu, openRoP2QuickMenu } from '../src/ui/rop2/quickmenu.js';
import { describeRoP2MinigameDraw, paintRoP2Minigame } from '../src/render/rop2/minigame.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const ASSETS = path.join(ROOT, 'public', 'assets2');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

test('guest words: drawUI bars, strip placement, mirror, alpha and the _iSpaceFrm writers', () => {
  assert.equal(branchTarget(0x4585c), 0x42b0c, 'GameFrame_Render -> drawUI after Map_drawMap');
  assert.equal(branchTarget(0x45860), 0x44bb0, '... and before drawGameBotUI');
  assert.equal(u32(0x42b2c), 0xe352074b, 'cmp r2,#0x12c0000 (H <= 300 -> nothing)');
  assert.equal(u32(0x42b34), 0xe2433032, 'sub r3,r3,#0x32 (bottom bar y = H-50)');
  assert.equal(u32(0x42b4c), 0xe3a07032, 'bar height 0x32');
  assert.equal(u32(0x42bf8), 0xe2622032, 'rsb r2,r2,#0x32 (top strip y = 50 - h)');
  assert.equal(u32(0x42b94), 0xe3a0c011, 'anchor 0x11');
  assert.equal(u32(0x42c24), 0xe3a02004, 'bottom copy effect byte 4 (vertical mirror)');
  assert.equal(u32(0x42b84), 0xe3e02027, 'mvn r2,#0x27 (-40)');
  assert.equal(u32(0x42bb4), 0xe2433001, 'sub r3,r3,#1');
  assert.equal(u32(0x42c8c), 0xc2433001, 'subgt r3,r3,#1 (_iSpaceFrm steps down once per drawn frame)');
  assert.equal(u32(0x30e2c), 0xe3a02004, 'Cursor_doingOkKey: mov r2,#4');
  assert.equal(u32(0x30e34), 0xe5c32000, 'strb r2 -> _iSpaceFrm');
  assert.equal(branchTarget(0x30e1c), 0x3f9e8, '... only after EventMgr_OnEventMsgOkKey answers');
  assert.equal(u32(0x30e24), 0x0a000003, 'beq skips the store when the OK was refused');
  // Only two callers: the idle GameFrame and the minigame frame.
  assert.equal(branchTarget(0x686f0), 0x42b0c, 'MiniGame_Render -> drawUI');
});

test('drawUI plan: bars bottom-then-top, strips at (0,26) and V-mirrored at (0,350), alpha ramp 95..255', () => {
  const plan = rop2HudDrawUIPlan(240, 400);
  assert.equal(plan.skipped, false);
  assert.deepEqual(plan.bars.map((b) => [b.x, b.y, b.w, b.h, b.rgb]), [[0, 350, 240, 50, '#000000'], [0, 0, 240, 50, '#000000']]);
  assert.deepEqual(plan.strips.map((s) => [s.x, s.y, s.w, s.h, s.vflip, s.alpha255]), [[0, 26, 240, 24, false, 255], [0, 350, 240, 24, true, 255]]);
  assert.deepEqual([0, 1, 2, 3, 4].map(rop2HudSpaceAlpha255), [255, 215, 175, 135, 95]);
  assert.equal(rop2HudDrawUIPlan(240, 400, { spaceFrm: 4 }).strips[0].alpha255, 95);
  assert.equal(rop2HudDrawUIPlan(240, 300).skipped, true, 'H <= 300 draws nothing');
  const wide = rop2HudDrawUIPlan(320, 480);
  assert.deepEqual(wide.strips.map((s) => [s.x, s.y]), [[160 - 120, 26], [160 - 120, 430]], 'live CX / H words');
  assert.equal(ROP2_HUD_SPACE_STRIP.flashFrames, 4);
});

/* ------------------------------------------------------- boot integration */

async function bootPack2() {
  assert.ok(fs.existsSync(path.join(ASSETS, 'manifest.json')), 'assets2 must be staged (no silent skip)');
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const spaceRec = manifestJson.records.find((r) => r.name === 'i/IMG_SPACE');
  const spaceSrc = manifestJson.images.find((i) => i.id === spaceRec.imageIds[0]).src;
  // every i/IMG_GUI child the boot's ensureHudArt can blit (quick icons 0..4,
  // situ 5, actor badge 11, MENU 12, Dn-arrow 13/14, SKIP 16): any drawImage
  // with one of these srcs is GameFrame chrome, never map art.
  const guiRec = manifestJson.records.find((r) => r.name === 'i/IMG_GUI');
  const guiNeed = [0, 1, 2, 3, 4, ROP2_HUD_SITU.child, ROP2_HUD_ACTOR_BADGE.child, 12, 13, 14, 16];
  const guiSrcs = new Set(guiNeed.map((index) => manifestJson.images.find((i) => i.id === guiRec.imageIds[index])?.src).filter(Boolean));
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() { ops.push(['save']); }, restore() { ops.push(['restore']); },
    translate: (x, y) => ops.push(['translate', x, y]), scale: (x, y) => ops.push(['scale', x, y]),
    beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect: (x, y, w, h) => ops.push(['fillRect', x, y, w, h]),
    drawImage(img, x, y) { ops.push(['drawImage', img?.__id ?? 'img', x, y, this.globalAlpha]); },
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    // the translucent HUD fills are 565 read-modify-writes (src/render/rop2/
    // prim565.js): the write-back is the recorded paint, at its LCD-clipped rect
    putImageData: (d, x, y) => ops.push(['putImageData', x, y, d.width, d.height]),
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
  return { boot, ops, spaceSrc, guiSrcs };
}

function settle(s) {
  for (let n = 0; n < 6000 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.error) throw new Error(`VM halt: ${s.error.message}`);
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
}

test('idle renderRoom paints drawUI (bars + both strips) BEFORE the softkey band; the OK fade runs 4 frames', async () => {
  const { boot, ops, spaceSrc } = await bootPack2();
  const s = boot.session;
  boot.enterScene(94);
  settle(s);
  ops.length = 0;
  const audit = await boot.renderRoom();
  assert.equal(audit.drawUI?.skipped, false, 'the idle GameFrame draws drawUI');
  const strips = ops.filter((o) => o[0] === 'drawImage' && o[1] === spaceSrc);
  assert.equal(strips.length, 2, 'top + mirrored bottom strip');
  assert.deepEqual(strips[0].slice(2), [0, 26, 1]);
  assert.deepEqual(strips[1].slice(2), [0, 0, 1], 'mirrored copy drawn through translate(0, 374) + scale(1,-1)');
  assert.ok(ops.some((o) => o[0] === 'translate' && o[1] === 0 && o[2] === 350 + 24));
  const firstStrip = ops.findIndex((o) => o[0] === 'drawImage' && o[1] === spaceSrc);
  const band = ops.findIndex((o, i) => i > firstStrip && o[0] === 'putImageData' && o[2] === 391 && o[3] === 240 && o[4] === 9);
  assert.ok(band > firstStrip, 'drawGameBotUI band (y 391) paints after drawUI');
  const bars = ops.filter((o) => o[0] === 'fillRect' && o[3] === 240 && o[4] === 50);
  assert.deepEqual(bars.map((o) => o[2]), [350, 0], 'bottom bar then top bar');

  assert.equal(boot.noteSpaceFlash(), 4);
  const alphas = [];
  // The OK frame's own GameFrame_Render draws frm 4 (alpha 95) and stores 3
  // (@0x30e34 runs inside Map_drawMap @0x45858, before drawUI @0x4585c), then
  // each following owner frame draws 3,2,1,0. Repaints of one frame reuse the
  // value that frame drew: only a new advanceRoomTick() applies the store.
  alphas.push((await boot.renderRoom()).drawUI.alpha255);
  for (let k = 0; k < 5; k += 1) {
    boot.advanceRoomTick();
    const a = await boot.renderRoom();
    alphas.push(a.drawUI.alpha255);
  }
  assert.deepEqual(alphas, [95, 135, 175, 215, 255, 255], 'one step per drawn idle frame (@0x42c8c)');
  assert.equal(boot.spaceFlashFrames(), 0);
  boot.noteSpaceFlash();
  // A second repaint of the SAME frame keeps the value that frame drew.
  const same = await boot.renderRoom();
  assert.equal(same.drawUI.alpha255, 95);
  assert.equal(boot.spaceFlashFrames(), 4);
  assert.equal(boot.advanceRoomTick(), true, 'a pending fade keeps the idle frame repainting');
  assert.equal(boot.spaceFlashFrames(), 4, 'advancing the room does not burn the fade — only a drawn drawUI does');
  assert.equal((await boot.renderRoom()).drawUI.alpha255, 135, 'the store lands on the next owner frame');
});

/* ------------------------------------------- situation badge (kind 0) ---- */

test('guest words: drawGameSituation / setSituDraw / checkSitu and their triggers', () => {
  assert.equal(branchTarget(0x45864), 0x44b58, 'GameFrame_Render -> drawGameSituation after drawGameBotUI');
  assert.equal(u32(0x44b60), 0xe5d02007, 'ldrb [GF,#7] (mode)');
  assert.equal(u32(0x44b8c), 0xe2600000, 'x = -(3*[8])');
  assert.equal(u32(0x44b94), 0xe2411010, 'y = H - 0x10');
  assert.equal(u32(0x44574), 0xe3a0301b, 'back w 0x1b');
  assert.equal(u32(0x4454c), 0xe3e0c009, 'alpha = [8] * -10 ...');
  assert.equal(u32(0x44558), 0xe28cc05a, '... + 90 (percent)');
  assert.equal(u32(0x44568 + 0x5e4), 0x00121511, 'back colour literal 0x121511');
  assert.equal(u32(0x44588), 0xe3a01005, 'IMG_GUI child 5');
  assert.equal(u32(0x445c4), 0xe28aa005, 'dots at x+5');
  assert.equal(u32(0x445d4), 0xe0841084, '+3i');
  assert.equal(u32(0x445c8), 0xe2899004, 'dots at y+4');
  assert.equal(u32(0x445c0), 0xe59f858c, 'dot colour literal load');
  assert.equal(u32(0x44b54), 0x00626262);
  // setSituDraw: v == 0 -> [7]=0,[8]=9; v != 0 -> [8]=9 only if [7] != 0, [7]=1.
  assert.equal(u32(0x432c0), 0xe3a03009);
  assert.equal(u32(0x432d8), 0x13a03009, 'movne r3,#9 (only while shown)');
  assert.equal(u32(0x432e0), 0xe3a03001);
  // checkSitu: dots step on (MainFrame counter & 7) == 0.
  assert.equal(u32(0x435d8), 0xe3130007);
  // Triggers.
  assert.equal(branchTarget(0x41b88), 0x43298, 'checkSituSwOn (Map_loadMap) -> setSituDraw');
  assert.equal(branchTarget(0x61058), 0x41b70, 'Map_loadMap -> checkSituSwOn');
  assert.equal(branchTarget(0x41bdc), 0x41adc, 'setSwitchSitu (op77) clear -> setEachSituSwitch');
  assert.equal(branchTarget(0x41b3c), 0x43298, 'setEachSituSwitch -> setSituDraw');
  assert.equal(branchTarget(0x43330), 0x43298, 'GameFrame_SetElementFunc re-entry -> setSituDraw(1)');
  assert.equal(branchTarget(0x458ec), 0x4356c, 'GameFrame_Process -> checkSitu');
});

test('situ state machine: 9-frame slide from x -27 with 0..90 % back, then dots every 8 frames', () => {
  const s = createRoP2SituState();
  rop2SituSetDraw(s, 1); // bss slide 0: first show is immediate
  rop2SituCheck(s, 1);
  assert.deepEqual([s.mode, s.slide], [2, 0]);
  rop2SituSetDraw(s, 0);
  assert.deepEqual([s.mode, s.slide, s.on], [0, 9, 0]);
  assert.equal(rop2SituDrawPlan(s, 240, 400), null, 'hidden');
  rop2SituSetDraw(s, 1);
  assert.deepEqual([s.mode, s.slide], [1, 9], 'mode 0 -> 1 keeps the parked slide 9');
  const xs = [];
  for (let f = 1; f <= 9; f += 1) {
    rop2SituCheck(s, f);
    const p = rop2SituDrawPlan(s, 240, 400);
    xs.push([p.back.x, p.back.alphaPct]);
  }
  assert.deepEqual(xs, [[-24, 10], [-21, 20], [-18, 30], [-15, 40], [-12, 50], [-9, 60], [-6, 70], [-3, 80], [0, 90]]);
  assert.equal(s.mode, 2);
  const p = rop2SituDrawPlan(s, 240, 400);
  assert.deepEqual([p.back.y, p.back.w, p.back.h, p.icon.x, p.icon.y, p.icon.child], [390, 27, 10, 1, 384, 5]);
  rop2SituCheck(s, 16);
  rop2SituCheck(s, 17);
  assert.equal(s.dots, 1, 'only counters with (c & 7) == 0 step the dots');
  assert.deepEqual(rop2SituDrawPlan(s, 240, 400).dots.map((d) => [d.x, d.y, d.w, d.h]), [[5, 388, 2, 2]]);
  rop2SituCheck(s, 24); rop2SituCheck(s, 32);
  assert.deepEqual(rop2SituDrawPlan(s, 240, 400).dots.map((d) => d.x), [5, 8, 11]);
  rop2SituCheck(s, 40);
  assert.equal(rop2SituDrawPlan(s, 240, 400).dots.length, 0, '[0x39] & 3 wraps to no dots');
  rop2SituSetDraw(s, 1); // re-entry while shown restarts the slide
  assert.deepEqual([s.mode, s.slide], [1, 9]);
  assert.equal(ROP2_HUD_SITU.child, 5);
});

test('host: op77 raises the badge over the idle frame, it slides in, and renderRoom paints it after the band', async () => {
  const { boot, ops } = await bootPack2();
  const s = boot.session;
  boot.enterScene(94);
  settle(s);
  boot.tickGameFrameSitu(); // Map_initVar block seen -> setSituDraw(map bit 0)
  assert.deepEqual([boot.situState().mode, boot.situState().slide], [0, 9]);
  s.effects.push({ type: 'situSwitch', mapId: s.mapId, id: 0, value: 1 }); // the op77 trail
  assert.equal(boot.tickGameFrameSitu(), true, 'a visible step owes a repaint');
  assert.deepEqual([boot.situState().mode, boot.situState().slide], [1, 8]);
  ops.length = 0;
  const audit = await boot.renderRoom();
  assert.deepEqual(audit.situation, { x: -24, alphaPct: 10, dots: 0, mode: 1 });
  const band = ops.findIndex((o) => o[0] === 'putImageData' && o[2] === 391 && o[3] === 240);
  // the badge back (-24, 390, 27, h) at PERCENT 10, clipped by DM_FillRectAlphaRGB
  // to its on-LCD 3 columns (x<0 -> w += x, x = 0 @0x33d74)
  const back = ops.findIndex((o) => o[0] === 'putImageData' && o[1] === 0 && o[2] === 390 && o[3] === 27 - 24);
  assert.ok(band >= 0 && back > band, 'drawGameSituation paints after drawGameBotUI');
  for (let k = 0; k < 8; k += 1) boot.tickGameFrameSitu();
  assert.deepEqual([boot.situState().mode, boot.situState().slide], [2, 0]);
  // A non-GameFrame owner (menu/quick menu) then the idle frame again:
  boot.tickGameFrameSitu({ gameFrame: false });
  boot.tickGameFrameSitu();
  assert.deepEqual([boot.situState().mode, boot.situState().slide], [1, 8], 'GameFrame_SetElementFunc re-entry restarts the slide');
  s.effects.push({ type: 'situSwitch', mapId: s.mapId, id: 0, value: 0 });
  boot.tickGameFrameSitu();
  assert.equal(boot.situState().mode, 0, 'op77 clear hides it');
  ops.length = 0;
  assert.equal((await boot.renderRoom()).situation, null);
});

test('S18-11 host: checkSitu samples the shared MainFrame counter and wraps it at 1002', async () => {
  // MainFrame_Process @0x5bfac: old > 1000 -> 0, else old+1 (@0x5bfc8), and
  // GameFrame_checkSitu @0x435d0-@0x435e4 steps the dots on (counter & 7)==0.
  // The badge must not keep a private frame clock (the old host counter never
  // wrapped, so every dot phase after 1002 was shifted).
  const { boot } = await bootPack2();
  const s = boot.session;
  boot.enterScene(94);
  settle(s);
  boot.tickGameFrameSitu(); // Map_initVar block: situ bit 0
  s.effects.push({ type: 'situSwitch', mapId: s.mapId, id: 0, value: 1 });
  assert.equal(boot.tickGameFrameSitu(), true, 'the slide starts');
  for (let k = 0; k < 8; k += 1) boot.tickGameFrameSitu();
  assert.deepEqual([boot.situState().mode, boot.situState().dots], [2, 0]);

  // Native frames 1001 -> 0: the wrap resets the word, so the dots step on
  // this frame (0 & 7 == 0) even though frame 1002 would not.
  s.gameFrameCount = 1001;
  assert.equal(s.stepMainFrame(), 0, 'MainFrame_Process wraps old 1001 -> 0');
  assert.equal(boot.tickGameFrameSitu(), true, 'the dot count advances on the wrapped counter');
  assert.equal(boot.situState().dots, 1);

  // The phase is the shared word's: next advance only at counter 8.
  let advancedAt = -1;
  for (let k = 1; k <= 8; k += 1) {
    s.stepMainFrame();
    if (boot.tickGameFrameSitu()) advancedAt = s.gameFrameCount;
  }
  assert.equal(advancedAt, 8, 'the next dot step lands on counter 8, not on a private counter');
});

/* ----------------------------------------------- actor badge (kind 3) ---- */

test('guest words: drawUIBack(0,0x1e,3) draws child 11 + the actor name unless the actor is the hero', () => {
  assert.equal(u32(0x45868), 0xe3a00000, 'x 0');
  assert.equal(u32(0x4586c), 0xe3a0101e, 'y 0x1e');
  assert.equal(u32(0x45870), 0xe3a02003, 'kind 3');
  assert.equal(branchTarget(0x45874), 0x44424, 'GameFrame_Render -> drawUIBack');
  assert.equal(branchTarget(0x444d0), 0x40054, 'kind 3 -> GameData_getCurUserIsHero');
  assert.equal(u32(0x444d8), 0x1afffffa, 'hero -> return');
  assert.equal(u32(0x444e4), 0xe3a0100b, 'IMG_GUI child 11 (0xb)');
  assert.equal(u32(0x444e0), 0xe3a0c009, 'anchor 9');
  assert.equal(u32(0x444e8), 0xe28a2003, 'x + 3');
  assert.equal(u32(0x444f0), 0xe2893001, 'y + 1');
  assert.equal(u32(0x444fc), 0xe3e004ff, 'white');
  assert.equal(branchTarget(0x4451c), 0x569d4, 'ItemData_CharGetName(_useData[3])');
  assert.equal(u32(0x44520), 0xe28a1014, 'name x + 0x14');
  assert.equal(u32(0x44528), 0xe2892005, 'name y + 5');
  assert.equal(branchTarget(0x44538), 0x5681c, 'ItemData_DrawText (left-aligned HF_DrawText3)');
  assert.equal(u32(0x40068), 0xe1d100d3, 'ldrsb _useData[3]');
  assert.equal(u32(0x40070), 0xe1d230d0, 'ldrsb _iCurPlayerIdx');
  assert.deepEqual({ ...ROP2_HUD_CHILD_DIMS[11] }, { w: 11, h: 15 });
});

test('actor badge plan: null for the hero, child 11 at (3,31) + name at (20,35) otherwise', () => {
  assert.equal(rop2ActorBadgePlan({ heroChar: 0, useDataChar: 0 }), null);
  const p = rop2ActorBadgePlan({ heroChar: 0, useDataChar: 2 });
  assert.deepEqual([p.actor, p.icon.child, p.icon.x, p.icon.y, p.icon.anchor, p.name.x, p.name.y, p.name.color], [2, 11, 3, 31, 9, 20, 35, '#ffffff']);
  assert.equal(ROP2_HUD_ACTOR_BADGE.child, 11);
});

test('host: the idle frame paints the badge only while another character holds the item', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  boot.enterScene(94);
  settle(s);
  s.game.useDataChar = s.game.heroChar;
  assert.equal((await boot.renderRoom()).actorBadge, null);
  s.game.useDataChar = (s.game.heroChar + 1) & 0x7f;
  const badge = (await boot.renderRoom()).actorBadge;
  assert.ok(badge, 'drawn');
  assert.deepEqual(badge.icon, { x: 3, y: 31 });
  assert.equal(badge.actor, s.game.useDataChar);
  assert.equal(typeof badge.name, 'string');
  assert.ok(badge.name.length > 0, 'CharGetName resolves through content.chars');
});

/* ---------------- H-001: no GameFrame chrome under the QuickMenu --------- */
// QuickMenu_Render @0x70bfc calls Map_drawMap @0x70c50 and then only its own
// panel tail (drawCancel @0x70cac, drawEvtPopup @0x70c98, item/menu draws):
// no drawUI / drawGameBotUI / drawGameSituation / drawUIBack / drawTimer.
// MainFrame_Render @0x5b80c is a bare element tail-call with no clear of its
// own, and Map_drawMap opens with a full-LCD black fill (@0x5f15c-0x5f188),
// so the original QuickMenu frame is the map under plain black bars.

test('H-001 guest words: the QuickMenu element replaces the GameFrame render', () => {
  assert.equal(u32(0x44ea8), 0xea000043, "key '3' table entry (index 0x33+0x10): b to the arm");
  assert.equal(branchTarget(0x44ea8), 0x44fbc);
  assert.equal(u32(0x44fbc), 0xe3a00001, 'mov r0,#1');
  assert.equal(branchTarget(0x44fc0), 0x430c0, 'TimerPause(1)');
  assert.equal(branchTarget(0x44fc8), 0x7090c, 'QuickMenu_OnMsgOpen(1)');
  assert.equal(branchTarget(0x70c50), 0x5f0a8, 'QuickMenu_Render opens with Map_drawMap');
  assert.equal(branchTarget(0x70cac), 0x4738c, '... then its own drawCancel tail');
  assert.equal(branchTarget(0x70c98), 0x39f58, '... and drawEvtPopup - never the GameFrame chrome calls');
  assert.equal(u32(0x5b824), 0xe593f000, 'MainFrame_Render: bare ldr pc,[r3] element tail-call');
  assert.equal(branchTarget(0x45874), 0x44424, 'GameFrame_Render -> drawUIBack (actor badge)');
  assert.equal(branchTarget(0x45880), 0x45108, 'GameFrame_Render -> drawTimer');
});

test('H-001 host: while the QuickMenu owns the frame the room paints the map underlay with NO chrome', async () => {
  const { boot, ops, spaceSrc, guiSrcs } = await bootPack2();
  assert.ok(guiSrcs.size > 0, 'the GUI record resolves to real image srcs');
  const s = boot.session;
  boot.enterScene(94);
  settle(s);
  // raise every chrome layer so the gate has something to hide
  s.game.useDataChar = (s.game.heroChar + 1) & 0x7f;
  boot.tickGameFrameSitu();
  s.effects.push({ type: 'situSwitch', mapId: s.mapId, id: 0, value: 1 });
  boot.tickGameFrameSitu();
  // control: the idle GameFrame paints all four layers
  ops.length = 0;
  const control = await boot.renderRoom();
  assert.equal(control.drawUI?.skipped, false, 'control paints drawUI');
  assert.ok(control.situation, 'control paints the situation badge');
  assert.ok(control.actorBadge, 'control paints the actor badge');
  assert.equal(control.hudBand.owner, 'idle');
  assert.ok(ops.some((o) => o[0] === 'drawImage' && o[1] === spaceSrc), 'control paints the strips');
  assert.ok(ops.filter((o) => o[0] === 'drawImage' && guiSrcs.has(o[1])).length >= 6, 'control paints the 5 icons + MENU label');
  // open the real element, then the host's QuickMenu-owned repaint
  const content = readJson(path.join(ASSETS, 'content.json'));
  const qm = createRoP2QuickMenu();
  assert.equal(openRoP2QuickMenu(qm, {
    bag: [], roster: [], cursor: { type: 0, mot: 0, itemType: -1, slot: 0, shown: 1 },
    useData: [-1, -1, 0], hero: 0, content,
  }), true, 'mode-1 open over the idle room');
  assert.equal(qm.open, true);
  assert.equal(s.wait, null, 'opening touches no session wait (the old owner test stayed true)');
  ops.length = 0;
  const qmFrame = await boot.renderRoom({ gameFrame: false });
  assert.equal(qmFrame.mapId, control.mapId, 'the same map underlay as the control frame');
  assert.equal(qmFrame.drawUI, null, 'no drawUI (bars/strips) under the QuickMenu');
  assert.equal(qmFrame.situation, null, 'no situation badge');
  assert.equal(qmFrame.actorBadge, null, 'no actor badge');
  assert.equal(qmFrame.hudBand.owner, 'quickmenu-none', 'no softkey band/icons/label');
  assert.ok(ops.some((o) => o[0] === 'fillRect' && o[1] === 0 && o[2] === 0 && o[3] === 240 && o[4] === 400), 'the full-LCD fill still opens the frame');
  assert.ok(!ops.some((o) => o[0] === 'drawImage' && o[1] === spaceSrc), 'no strips over the black bars');
  assert.ok(!ops.some((o) => o[0] === 'drawImage' && guiSrcs.has(o[1])), 'no band icons/labels/badges');
  assert.ok(!ops.some((o) => o[0] === 'putImageData' && o[2] === 391 && o[3] === 240 && o[4] === 9), 'no band fill');
  assert.ok(ops.some((o) => o[0] === 'drawImage' && o[1] !== spaceSrc && !guiSrcs.has(o[1])), 'the map underlay still paints');
  // closing hands the chrome back
  ops.length = 0;
  const back = await boot.renderRoom();
  assert.equal(back.drawUI?.skipped, false, 'the GameFrame repaints chrome once it re-owns the frame');
  assert.equal(back.hudBand.owner, 'idle');
});

test('H-001 host wiring: rop2RepaintNow threads QuickMenu ownership into renderRoom', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  // S11-05 adds the optional frameOwnerHold flag for the confirming GameFrame
  // pass; gameFrame/ptone ownership is unchanged.
  assert.match(appSrc, /await rop2\.renderRoom\(\{\s*gameFrame:\s*!rop2Qm\.open,\s*ptone:\s*false(?:,\s*frameOwnerHold:\s*[^}]*)?\s*\}\)/,
    'the repaint passes gameFrame:false and ptone:false while the QuickMenu element owns the frame (QuickMenu_Render replaces GameFrame_Render)');
  // S04-05: pin host order renderRoom -> dialogue/overlays -> paintPTone
  // (native EventMgr_Render: Map_drawMap @0x3fbb8 -> drawText @0x3fdf4 -> overlays -> PTone @0x3fc30)
  const repaintBlock = appSrc.slice(
    appSrc.indexOf('async function rop2RepaintNow('),
    appSrc.indexOf('async function rop2MovieSkipArm(')
  );
  const renderRoomIdx = repaintBlock.indexOf('await rop2.renderRoom');
  const dialogueIdx = repaintBlock.indexOf('rop2.paintDialogue(');
  const overlaysIdx = repaintBlock.indexOf('paintRoP2Overlays()');
  const ptoneIdx = repaintBlock.indexOf('rop2.paintPTone()');
  assert.ok(renderRoomIdx !== -1, 'renderRoom called');
  assert.ok(dialogueIdx !== -1, 'paintDialogue called');
  assert.ok(overlaysIdx !== -1, 'paintRoP2Overlays called');
  assert.ok(ptoneIdx !== -1, 'paintPTone called');
  assert.ok(renderRoomIdx < dialogueIdx, 'host order: renderRoom before paintDialogue');
  assert.ok(dialogueIdx < overlaysIdx, 'host order: paintDialogue before overlays');
  assert.ok(overlaysIdx < ptoneIdx, 'host order: overlays before paintPTone');
});

/* ------------- HUD-03: the strip fade freezes under the QuickMenu -------- */
// QuickMenu_Render never calls drawUI @0x42b0c (its only callers are
// GameFrame_Render @0x4585c and MiniGame_Render @0x686f0), so _iSpaceFrm
// never steps and the strip alpha (-40*frm-1)&0xff freezes mid-fade.

test('HUD-03 host: QuickMenu-owned repaints neither paint nor step the strip fade', async () => {
  const { boot, ops, spaceSrc } = await bootPack2();
  const s = boot.session;
  boot.enterScene(94);
  settle(s);
  assert.equal(boot.noteSpaceFlash(), 4, 'an accepted hotspot OK arms 4 (Cursor_doingOkKey @0x30e2c)');
  // The OK frame is one owner frame: its drawUI reads 4 and stores 3
  // (@0x42ba0/@0x42c8c), so the QuickMenu opens on a LATER frame with 3.
  boot.advanceRoomTick();
  for (let k = 0; k < 3; k += 1) {
    boot.advanceRoomTick();
    ops.length = 0;
    const a = await boot.renderRoom({ gameFrame: false });
    assert.equal(a.drawUI, null, `QM repaint ${k}: no drawUI`);
    assert.ok(!ops.some((o) => o[0] === 'drawImage' && o[1] === spaceSrc), `QM repaint ${k}: no strip blit`);
  }
  assert.equal(boot.spaceFlashFrames(), 4, 'the counter freezes while the QuickMenu owns the frame');
  ops.length = 0;
  boot.advanceRoomTick();
  const back = await boot.renderRoom();
  assert.equal(back.drawUI.alpha255, 135, 'the fade resumes where it parked once the GameFrame re-owns the frame');
  assert.equal(boot.spaceFlashFrames(), 3);
});

/* ------------- ROOMDRAW-2: the strip fade blends in RGB565 ------------- */
// GameFrame_drawUI blits the strips through the GM effect call (blend slot 0,
// mode 5, byte alpha, 100/100, angle 0, flip 0x10/4). GM_DrawEffectClip
// @0x4bcc0 sends blend 0 + alpha 255 to the plain copy leaf (b #0x4afb4) and
// every fading alpha to GM_DrawImageBlendingClip565 @0x4ff78: per-pixel table
// lookup (slot 0 = identity) + byte-alpha lerp with a5 = alpha>>3,
// a6 = (alpha&0xf8)>>2, skipping 565-zero sources. Canvas source-over at the
// same byte alpha is up to ~10 LSB apart (alpha 215 over black: native
// [66,69,66] vs sRGB [76,75,76]).

test('ROOMDRAW-2 guest words: the effect args, the plain/blend dispatch and the 565 leaf', () => {
  assert.equal(branchTarget(0x42c10), 0x4bee8, 'top strip -> GM_DrawEffect');
  assert.equal(branchTarget(0x42c7c), 0x4bee8, 'bottom strip -> GM_DrawEffect');
  assert.equal(u32(0x42ba4), 0xe3a00010, 'top flip byte 0x10');
  assert.equal(u32(0x42bcc), 0xe58d5010, 'angle 0');
  assert.equal(u32(0x42bd0), 0xe58d8014, 'scaleX 100');
  assert.equal(u32(0x42bd4), 0xe58d8018, 'scaleY 100');
  assert.equal(u32(0x42bd8), 0xe58d501c, 'blend slot 0 (r5)');
  assert.equal(u32(0x42bdc), 0xe58db024, 'effect mode 5 (fp)');
  assert.equal(u32(0x42c40), 0xe58d501c, 'blend slot 0 on the mirrored call too');
  assert.equal(u32(0x4bd28), 0xe3580005, 'dispatch: mode == 5');
  assert.equal(u32(0x4bd40), 0xe3570000, 'dispatch: blend == 0 ...');
  assert.equal(u32(0x4bd44), 0x035300ff, '... && alpha == 0xff -> the plain copy leaf');
  assert.equal(branchTarget(0x4bd48), 0x4be5c, '... else the blending path');
  assert.equal(u32(0x50068), 0xe20770f8, 'leaf: alpha & 0xf8');
  assert.equal(u32(0x50074), 0xe1a07127, 'leaf: a6 = (alpha & 0xf8) >> 2');
  assert.equal(u32(0x50078), 0xe1a031a6, 'leaf: a5 = alpha >> 3');
  assert.equal(u32(0x50fd8), 0xe263a01f, 'leaf: 31 - a5');
  assert.equal(u32(0x50fdc), 0xe26ee03e, 'leaf: 62 - a6');
  assert.equal(u32(0x51034), 0xe3500000, 'leaf: cmp src565, #0 ...');
  assert.equal(branchTarget(0x51044), 0x510e4, '... beq skips 565-zero sources');
  assert.equal(u32(0x5105c), 0xe35a001e, 'leaf: cmp a5, #0x1e (opaque iff alpha >= 248)');
  assert.equal(u32(0x5108c), 0x8a00000e, 'leaf: bhi the table-only store');
});

/** A 2D context over a real software framebuffer: fills and putImageData
 *  write pixels, blits only record (the map underlay never reaches the bar
 *  rows the bars repaint black anyway). */
function softwareCtx(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  const css = (c) => {
    let m = /^#([0-9a-f]{6})$/i.exec(c);
    if (m) return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)];
    m = /^#([0-9a-f]{3})$/i.exec(c);
    if (m) return [...m[1]].map((d) => parseInt(d + d, 16));
    m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(c);
    if (m) return [Number(m[1]) & 0xff, Number(m[2]) & 0xff, Number(m[3]) & 0xff];
    throw new Error(`ROOMDRAW-2 ctx: unreviewed fill ${String(c)}`);
  };
  const ops = [];
  const puts = [];
  const ctx = {
    canvas: { width: w, height: h }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, rect() {}, clip() {}, fill() {}, stroke() {}, roundRect() {}, fillText() {},
    fillRect(x, y, fw, fh) {
      const [r, g, b] = css(ctx.fillStyle);
      const x0 = Math.max(0, Math.round(x)); const y0 = Math.max(0, Math.round(y));
      const x1 = Math.min(w, x0 + Math.round(fw)); const y1 = Math.min(h, y0 + Math.round(fh));
      for (let yy = y0; yy < y1; yy += 1) {
        for (let xx = x0; xx < x1; xx += 1) data.set([r, g, b, 255], (yy * w + xx) * 4);
      }
      ops.push(['fillRect', x, y, fw, fh]);
    },
    drawImage(img, ...rest) { ops.push(['drawImage', img?.__id ?? 'img', ...rest, ctx.globalAlpha]); },
    getImageData(x, y, cw, ch) {
      const out = new Uint8ClampedArray(cw * ch * 4);
      for (let yy = 0; yy < ch; yy += 1) out.set(data.subarray(((y + yy) * w + x) * 4, ((y + yy) * w + x + cw) * 4), yy * cw * 4);
      return { width: cw, height: ch, data: out };
    },
    putImageData(img, x, y) {
      puts.push({ x, y, w: img.width, h: img.height, data: Uint8ClampedArray.from(img.data) });
      for (let yy = 0; yy < img.height; yy += 1) data.set(img.data.subarray(yy * img.width * 4, (yy + 1) * img.width * 4), ((y + yy) * w + x) * 4);
    },
  };
  const px = (x, y) => [...data.subarray((y * w + x) * 4, (y * w + x) * 4 + 3)];
  return { ctx, ops, puts, px };
}

/** Synthetic 240x24 strip: the audit's sample pixel [90,89,90] everywhere,
 *  [200,100,50] at src (0,0) and [10,200,90] at src (239,23), all opaque. */
function syntheticStrip(id = 'i/IMG_SPACE') {
  const px = new Uint8ClampedArray(240 * 24 * 4);
  for (let i = 0; i < 240 * 24; i += 1) px.set([90, 89, 90, 255], i * 4);
  px.set([200, 100, 50, 255], 0);
  px.set([10, 200, 90, 255], (23 * 240 + 239) * 4);
  return { __id: id, width: 240, height: 24, px };
}

// Hand-derived from the 565 leaf over black dst (blend slot 0 = identity, so
// R/B = (src5*a5)>>5 and G6 = ((srcG5<<1)*a6)>>6 with a5 = alpha>>3 and
// a6 = (alpha&0xf8)>>2, expanded by bit replication), cross-checked against
// rop2ProcPixelBlending: mid = [90,89,90], c0 = [200,100,50], c1 = [10,200,90].
const STRIP565 = Object.freeze({
  95: Object.freeze({ mid: [24, 28, 24], c0: [66, 32, 16], c1: [0, 69, 24] }),
  135: Object.freeze({ mid: [41, 44, 41], c0: [99, 48, 24], c1: [0, 101, 41] }),
  175: Object.freeze({ mid: [57, 56, 57], c0: [132, 60, 24], c1: [0, 130, 57] }),
  215: Object.freeze({ mid: [66, 69, 66], c0: [165, 77, 33], c1: [0, 162, 66] }),
});
const putPx = (put, x, y) => [...put.data.subarray((y * put.w + x) * 4, (y * put.w + x) * 4 + 3)];

test('ROOMDRAW-2 idle: the 4 fading frames blend the strips in RGB565, never source-over', async () => {
  assert.ok(fs.existsSync(path.join(ASSETS, 'manifest.json')), 'assets2 must be staged (no silent skip)');
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const spaceRec = manifestJson.records.find((r) => r.name === 'i/IMG_SPACE');
  const spaceSrc = manifestJson.images.find((i) => i.id === spaceRec.imageIds[0]).src;
  const strip = syntheticStrip(spaceSrc);
  const { ctx, ops, puts } = softwareCtx(240, 400);
  const renderer = {
    ctx,
    loadImage: async (src) => {
      if (src === spaceSrc) return strip;
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
  const s = boot.session;
  boot.enterScene(94);
  settle(s);
  s.game.useDataChar = s.game.heroChar; // the actor badge would sit on the top strip rows
  assert.equal(boot.noteSpaceFlash(), 4);
  const alphas = [];
  for (let k = 0; k < 4; k += 1) {
    if (k > 0) boot.advanceRoomTick(); // each drawn idle frame applies the store
    ops.length = 0;
    puts.length = 0;
    const audit = await boot.renderRoom();
    alphas.push(audit.drawUI.alpha255);
    const top = puts.filter((p) => p.x === 0 && p.y === 26 && p.w === 240 && p.h === 24);
    const bottom = puts.filter((p) => p.x === 0 && p.y === 350 && p.w === 240 && p.h === 24);
    assert.equal(top.length, 1, `frame ${k}: the top strip rides one 565 write-back`);
    assert.equal(bottom.length, 1, `frame ${k}: the mirrored strip rides one 565 write-back`);
    const want = STRIP565[audit.drawUI.alpha255];
    assert.deepEqual(putPx(top[0], 114, 8), want.mid, `frame ${k}: top sample pixel`);
    assert.deepEqual(putPx(top[0], 0, 0), want.c0, `frame ${k}: top src (0,0)`);
    assert.deepEqual(putPx(top[0], 239, 23), want.c1, `frame ${k}: top src (239,23)`);
    assert.deepEqual(putPx(bottom[0], 114, 15), want.mid, `frame ${k}: mirrored sample pixel`);
    assert.deepEqual(putPx(bottom[0], 0, 23), want.c0, `frame ${k}: src (0,0) lands on the last row`);
    assert.deepEqual(putPx(bottom[0], 239, 0), want.c1, `frame ${k}: src (239,23) lands on the first row`);
    assert.ok(!ops.some((o) => o[0] === 'drawImage' && o[1] === spaceSrc), `frame ${k}: no source-over strip blit`);
  }
  assert.deepEqual(alphas, [95, 135, 175, 215]);
  assert.equal(boot.spaceFlashFrames(), 1, 'the 215 frame stored 0; the next owner frame draws the steady 255');
  // Steady state keeps the plain copy leaf (a drawImage at alpha 1).
  boot.advanceRoomTick();
  ops.length = 0;
  puts.length = 0;
  const steady = await boot.renderRoom();
  assert.equal(steady.drawUI.alpha255, 255);
  const blits = ops.filter((o) => o[0] === 'drawImage' && o[1] === spaceSrc);
  assert.equal(blits.length, 2, 'top + mirrored bottom strip');
  assert.ok(blits.every((b) => b[b.length - 1] === 1), 'opaque');
  assert.ok(!puts.some((p) => p.w === 240 && p.h === 24), 'no 565 write-back at steady alpha');
});

test('ROOMDRAW-2 minigame: the shared drawUI hud icons fade in RGB565 too', () => {
  const strip = syntheticStrip();
  const assets = { images: { 'i/IMG_SPACE': [strip] } };
  const { ctx, ops, px } = softwareCtx(240, 400);
  const alphas = [];
  for (const frm of [4, 3, 2, 1]) {
    // A real plan (the live _iSpaceFrm feed) with empty slot content: the
    // hud op is the only painter reaching the bar rows.
    const plan = describeRoP2MinigameDraw({ slot: 8, frameOps: [], popup: 'play' }, { spaceFrm: frm, lcdW: 240, lcdH: 400 });
    const hud = plan.draws.find((d) => d.op === 'hud');
    assert.ok(hud && !hud.skipped, `spaceFrm ${frm}: the hud op paints`);
    assert.deepEqual(hud.icons.map((i) => i.alpha255), [(-40 * frm - 1) & 0xff, (-40 * frm - 1) & 0xff]);
    alphas.push(hud.icons[0].alpha255);
    ops.length = 0;
    paintRoP2Minigame(ctx, plan, assets);
    const want = STRIP565[hud.icons[0].alpha255];
    assert.deepEqual(px(114, 34), want.mid, `spaceFrm ${frm}: top sample pixel`);
    assert.deepEqual(px(0, 26), want.c0, `spaceFrm ${frm}: top src (0,0)`);
    assert.deepEqual(px(239, 49), want.c1, `spaceFrm ${frm}: top src (239,23)`);
    assert.deepEqual(px(114, 365), want.mid, `spaceFrm ${frm}: mirrored sample pixel`);
    assert.deepEqual(px(0, 373), want.c0, `spaceFrm ${frm}: src (0,0) lands on the last row`);
    assert.deepEqual(px(239, 350), want.c1, `spaceFrm ${frm}: src (239,23) lands on the first row`);
    assert.ok(!ops.some((o) => o[0] === 'drawImage' && o[1] === 'i/IMG_SPACE'), `spaceFrm ${frm}: no source-over strip blit`);
  }
  assert.deepEqual(alphas, [95, 135, 175, 215]);
});
