/** Finite native gameplay HUD: geometry, owners, hit zones, paint order.
 *
 * Source evidence: `.analysis/opencode/native-game-menu-entry-hud-contract.md`
 * (GameFrame_Render 0x3daf0 order, p/_IMG_G_UI literal 0x5bf20, c/RPT_Touch
 * 76x12 SHA 5f4ed5eb, inclusive y H-20..H + seven x ranges with the
 * 110..130 middle test first) and `native-hud-owner-contract.md` (full
 * bottom is GameFrame-only; EventMgr framed textmode0/1 draws right
 * MENU/CLR for select popup else SKIP; mode2/3 draws no right label;
 * notebook outer-only; minigame/title/secondary none).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { applyAnchor } from '../src/render/anchors.js';
import { Renderer } from '../src/render/renderer.js';
import { rop2ArrayFb565, rop2Expand565, dmFillRectAlphaRGB, dmFillRoundRectRGB } from '../src/render/rop2/prim565.js';
import {
  HUD_BACKING_ALPHA,
  HUD_CENTER_BACKING,
  HUD_CENTER_CLIP_H,
  HUD_CENTER_CLIP_Y,
  HUD_CENTER_CLIPS,
  HUD_CHILD_DIMS,
  HUD_CORNER_BACKING_W,
  HUD_DECO_COUNT,
  HUD_DECO_DX,
  HUD_DECO_X0,
  HUD_DECO_Y,
  HUD_HIT_RANGES,
  HUD_LEFT_LABEL,
  HUD_LOGICAL_H,
  HUD_LOGICAL_W,
  HUD_OUTER_BANDS,
  HUD_OUTER_LINE_RGB,
  HUD_OUTER_LINES,
  HUD_RIGHT_LABEL,
  HUD_ROUNDING,
  HUD_ROUND_TOP_Y,
  HUD_RULE_POS,
  HUD_SKIP_LABEL,
  HUD_TOUCH_DIMS,
  HUD_TOUCH_RECORD,
  HUD_TOUCH_Y0,
  HUD_TOUCH_Y1,
  HUD_UI_RECORD,
  ROP1_HUD_DESCRIPTOR,
  ROP2_HUD_BAND_FILL,
  ROP2_HUD_CHILD_DIMS,
  ROP2_HUD_DESCRIPTOR,
  ROP2_HUD_EVENT_ZONES,
  ROP2_HUD_IDLE_ZONES,
  ROP2_HUD_LETTERBOX_BANDS,
  ROP2_HUD_MENU_LABEL,
  ROP2_HUD_QUICK_ROW,
  ROP2_HUD_SKIP_LABEL,
  backingRows,
  centerBackingRows,
  hitTestHudBottom,
  hitTestRoP2IdleBottom,
  isPointInRoP2Zone,
  leftBackingRows,
  planHudForSnapshot,
  rightBackingRows,
  validateHudAssets,
} from '../src/render/native-hud.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const imageById = new Map(manifest.images.map((image) => [image.id, image]));
const recordByName = new Map(manifest.records.filter((r) => r.name).map((r) => [r.name, r]));

// ---- exact raw asset bindings ----

test('p/_IMG_G_UI holds exactly the six proven raster children', () => {
  const record = recordByName.get('p/_IMG_G_UI');
  assert.ok(record, 'p/_IMG_G_UI record present');
  assert.deepEqual(record.imageIds, [
    '3bdd51f7ec0ae1e2e79b43f7daa52061f5d93715fca79fae10ca5e455f6f8882',
    'e1841de4b1ff1cb23884eebb600ef745eeece374c50931b40f1f45126487d6b9',
    '05890df183ab58498030b6fc8a3071ed14e273b206f280bfe12ad44eec2e1b3c',
    '326e35cc55665bd19c8d2ba5ee916ad7d5ef7490b3f1665e0a9b336cdd4c3d81',
    'f0e5be50258cd8bacf666ee9f903859b82cfcd251e83fb3e9f45e95e64120d0c',
    'c952d18ebe85ef122536a4caa24d5b6291ce9438b4f2fa22ea64f031fa9f93bd',
  ]);
  const dims = record.imageIds.map((id) => {
    const image = imageById.get(id);
    return { w: image.width, h: image.height };
  });
  assert.deepEqual(dims, HUD_CHILD_DIMS);
});

test('c/RPT_Touch is the single proven 76x12 strip', () => {
  const record = recordByName.get('c/RPT_Touch');
  assert.ok(record, 'c/RPT_Touch record present');
  assert.deepEqual(record.imageIds, [
    '5f4ed5ebae8ae626370920902a384502bc02446ea741552179abab6aec8a029c',
  ]);
  const image = imageById.get(record.imageIds[0]);
  assert.deepEqual({ w: image.width, h: image.height }, HUD_TOUCH_DIMS);
});

// ---- exact native geometry/anchors/clips ----

test('outer bands, gray79 lines, deco ticks and rules match the contract', () => {
  assert.equal(HUD_LOGICAL_W, 240);
  assert.equal(HUD_LOGICAL_H, 400);
  assert.deepEqual(HUD_OUTER_BANDS, [
    { x: 0, y: 0, w: 240, h: 52 },
    { x: 0, y: 348, w: 240, h: 52 },
  ]);
  assert.deepEqual(HUD_OUTER_LINES, [
    { x: 0, y: 25, w: 240, h: 1 },
    { x: 0, y: 374, w: 240, h: 1 },
  ]);
  assert.equal(HUD_OUTER_LINE_RGB, 79);
  assert.equal(HUD_DECO_X0, 4);
  assert.equal(HUD_DECO_DX, 15);
  assert.equal(HUD_DECO_COUNT, 16);
  assert.deepEqual(
    Array.from({ length: HUD_DECO_COUNT }, (_, k) => HUD_DECO_X0 + HUD_DECO_DX * k)[15],
    229,
  );
  assert.deepEqual(HUD_DECO_Y, [28, 363]);
  assert.deepEqual(HUD_RULE_POS, [{ x: 0, y: 41 }, { x: 0, y: 349 }]);
});

test('corner/skip labels resolve to exact top-left origins via native anchors', () => {
  // left '*MAP' draw(2,398) anchor 0x0c -> (2,389); right MENU CLR
  // draw(238,398) anchor 0x24 -> (190,389); SKIP child5 -> (199,388).
  assert.deepEqual(applyAnchor(HUD_LEFT_LABEL.x, HUD_LEFT_LABEL.y, 36, 9, HUD_LEFT_LABEL.anchor), [2, 389]);
  assert.deepEqual(applyAnchor(HUD_RIGHT_LABEL.x, HUD_RIGHT_LABEL.y, 48, 9, HUD_RIGHT_LABEL.anchor), [190, 389]);
  assert.deepEqual(applyAnchor(HUD_SKIP_LABEL.x, HUD_SKIP_LABEL.y, 39, 10, HUD_SKIP_LABEL.anchor), [199, 388]);
});

test('center strip clips match the five native source/destination pairs', () => {
  assert.deepEqual(HUD_CENTER_CLIPS, [
    { sx: 0, w: 9, dx: 73 },
    { sx: 16, w: 10, dx: 94 },
    { sx: 33, w: 10, dx: 115 },
    { sx: 50, w: 8, dx: 137 },
    { sx: 66, w: 10, dx: 157 },
  ]);
  assert.equal(HUD_CENTER_CLIP_Y, 398);
  assert.equal(HUD_CENTER_CLIP_H, 12);
  // Anchor 0x0c draws at top = 398-12 = 386; clips stay inside the strip.
  assert.equal(HUD_CENTER_CLIP_Y - HUD_CENTER_CLIP_H, 386);
  for (const clip of HUD_CENTER_CLIPS) {
    assert.ok(clip.sx + clip.w <= HUD_TOUCH_DIMS.w, `clip sx ${clip.sx}+w ${clip.w} inside 76px strip`);
  }
});

test('backings use black alpha150 with the native [5,3,2,1,1] rounding', () => {
  assert.deepEqual(HUD_ROUNDING, [5, 3, 2, 1, 1]);
  assert.equal(HUD_ROUND_TOP_Y, 385);
  assert.equal(HUD_BACKING_ALPHA, 150 / 255);
  assert.deepEqual(HUD_CENTER_BACKING, { x: 94, y: 390, w: 52, h: 10 });
  const left = leftBackingRows();
  assert.deepEqual(left, [
    { x: 0, y: 385, w: 52, h: 1 },
    { x: 0, y: 386, w: 54, h: 1 },
    { x: 0, y: 387, w: 55, h: 1 },
    { x: 0, y: 388, w: 56, h: 1 },
    { x: 0, y: 389, w: 56, h: 1 },
    { x: 0, y: 390, w: 57, h: 10 },
  ]);
  const right = rightBackingRows();
  assert.deepEqual(right, [
    { x: 188, y: 385, w: 52, h: 1 },
    { x: 186, y: 386, w: 54, h: 1 },
    { x: 185, y: 387, w: 55, h: 1 },
    { x: 184, y: 388, w: 56, h: 1 },
    { x: 184, y: 389, w: 56, h: 1 },
    { x: 183, y: 390, w: 57, h: 10 },
  ]);
  // Exact native bilateral center form (0x3cce4 sb=-2: x = 94+shave,
  // width = 52-2*shave), never a split floor/ceil inference.
  assert.deepEqual(centerBackingRows(), [
    { x: 99, y: 385, w: 42, h: 1 },
    { x: 97, y: 386, w: 46, h: 1 },
    { x: 96, y: 387, w: 48, h: 1 },
    { x: 95, y: 388, w: 50, h: 1 },
    { x: 95, y: 389, w: 50, h: 1 },
    { x: 94, y: 390, w: 52, h: 10 },
  ]);
  assert.throws(() => backingRows({ x: 0, w: 57, edge: 'top' }), /edge/);
  assert.throws(() => backingRows({ x: 94, w: 52, edge: 'both' }), /edge/);
});

// ---- exact strict-upper-bound hit ranges, gaps, outside ----

test('seven strict-upper-bound hit ranges with native keys and owners (Approved ROP1-B145)', () => {
  assert.deepEqual(HUD_HIT_RANGES.map((r) => [r.x0, r.x1, r.key, r.action]), [
    [0, 39, '*', 'minimap'],
    [68, 87, '1', 'cursor-reset'],
    [89, 108, '3', 'cycle-item'],
    [110, 129, '7', 'chars'],
    [131, 150, '9', 'keywords'],
    [152, 171, '0', 'quicksave'],
    [190, 239, 'CLR', 'notebook'],
  ]);
  assert.equal(HUD_TOUCH_Y0, 380);
  assert.equal(HUD_TOUCH_Y1, 399);
  const at = (x, y = 390) => hitTestHudBottom(x, y);
  // Strict upper boundaries of every range (x0..x0+len-1).
  assert.deepEqual(at(0), { key: '*', action: 'minimap' });
  assert.deepEqual(at(39), { key: '*', action: 'minimap' });
  assert.deepEqual(at(40), { consumed: true });
  assert.deepEqual(at(68), { key: '1', action: 'cursor-reset' });
  assert.deepEqual(at(87), { key: '1', action: 'cursor-reset' });
  assert.deepEqual(at(88), { consumed: true });
  assert.deepEqual(at(89), { key: '3', action: 'cycle-item' });
  assert.deepEqual(at(108), { key: '3', action: 'cycle-item' });
  assert.deepEqual(at(109), { consumed: true });
  assert.deepEqual(at(110), { key: '7', action: 'chars' });
  assert.deepEqual(at(129), { key: '7', action: 'chars' });
  assert.deepEqual(at(130), { consumed: true });
  assert.deepEqual(at(131), { key: '9', action: 'keywords' });
  assert.deepEqual(at(150), { key: '9', action: 'keywords' });
  assert.deepEqual(at(151), { consumed: true });
  assert.deepEqual(at(152), { key: '0', action: 'quicksave' });
  assert.deepEqual(at(171), { key: '0', action: 'quicksave' });
  assert.deepEqual(at(172), { consumed: true });
  assert.deepEqual(at(190), { key: 'CLR', action: 'notebook' });
  assert.deepEqual(at(239), { key: 'CLR', action: 'notebook' });
  assert.deepEqual(at(240), { consumed: true });
  // The proven right-softkey tap lands in the notebook zone.
  assert.deepEqual(at(216, 390), { key: 'CLR', action: 'notebook' });
  // Band edges y380..399 hit; y=400 is outside under strict upper bounds.
  assert.deepEqual(at(216, 380), { key: 'CLR', action: 'notebook' });
  assert.deepEqual(at(216, 399), { key: 'CLR', action: 'notebook' });
  assert.deepEqual(at(120, 399), { key: '7', action: 'chars' });
  assert.equal(at(216, 400), null);
  assert.equal(at(120, 400), null);
});

test('native gaps are consumed; outside the band is null', () => {
  assert.deepEqual(hitTestHudBottom(41, 390), { consumed: true });
  assert.deepEqual(hitTestHudBottom(67, 390), { consumed: true });
  assert.deepEqual(hitTestHudBottom(173, 390), { consumed: true });
  assert.deepEqual(hitTestHudBottom(189, 390), { consumed: true });
  assert.equal(hitTestHudBottom(120, 379), null);
  assert.equal(hitTestHudBottom(120, 200), null);
  assert.equal(hitTestHudBottom(NaN, 390), null);
});

// ---- owner/mode plan ----

const idleSnap = () => ({ error: null, wait: null, queue: [], dialogue: null });
const dialogueSnap = (mode, wait = 'dialogue', face = null, alpha = -1) => ({
  error: null, wait, queue: [], alpha, dialogue: { mode, face }, select: wait === 'select' ? { options: [] } : null,
});
const eventSnap = (wait, alpha = -1) => ({ error: null, wait, queue: [], alpha, dialogue: null });

test('ordinary room idle is the only full-bottom owner', () => {
  assert.deepEqual(planHudForSnapshot(idleSnap(), {}), { outer: true, bottom: 'full', textRight: null });
});

test('event owners: outer plus framed-text right label, never the full bottom', () => {
  assert.deepEqual(planHudForSnapshot(dialogueSnap(0), { skipMap: false }), {
    outer: true, bottom: null, textRight: 'skip',
  });
  assert.deepEqual(planHudForSnapshot(dialogueSnap(1), { skipMap: false }), {
    outer: true, bottom: null, textRight: 'skip',
  });
  // Select popup in a framed mode draws right MENU/CLR instead of SKIP.
  assert.deepEqual(planHudForSnapshot(dialogueSnap(0, 'select'), { skipMap: false }), {
    outer: true, bottom: null, textRight: 'menu',
  });
  // Centered textmode2 skips the map: no outer, no framed-text label.
  assert.deepEqual(planHudForSnapshot(dialogueSnap(2), { skipMap: true }), {
    outer: false, bottom: null, textRight: null,
  });
  // Hidden-map branch has no outer.
  assert.deepEqual(planHudForSnapshot(dialogueSnap(0), { skipMap: true }), {
    outer: false, bottom: null, textRight: null,
  });
  // Acquisition popup over the room: map outer, no full bottom, no text label.
  assert.deepEqual(
    planHudForSnapshot({ error: null, wait: 'popup', queue: [], alpha: -1, dialogue: null, popup: { type: 0 } }, {}),
    { outer: true, bottom: null, textRight: null },
  );
  // Alpha0 (native solid background) suppresses map/outer, while the
  // framed-text right label still draws over the background.
  assert.deepEqual(planHudForSnapshot(dialogueSnap(0, 'dialogue', null, 0), { skipMap: false }), {
    outer: false, bottom: null, textRight: 'skip',
  });
  assert.deepEqual(planHudForSnapshot(dialogueSnap(0, 'select', null, 0), { skipMap: false }), {
    outer: false, bottom: null, textRight: 'menu',
  });
});

test('nontext event phases keep outer-only while the map is visible', () => {
  // Native EventMgr_Render 0x39700..39710 draws the map for non-talk
  // animation/camera/fade/delay/title/cursor/switch/scene/image/effect
  // phases; EventMgr_drawMap gates map+outer on _screenAlpha != 0.
  for (const wait of [
    'animation', 'camera', 'fade', 'fade44', 'delay', 'title', 'cursor',
    'image', 'effect', 'shake', 'yield', 'yieldTo',
  ]) {
    assert.deepEqual(planHudForSnapshot(eventSnap(wait, -1), {}), {
      outer: true, bottom: null, textRight: null,
    }, `${wait} alpha -1`);
    assert.deepEqual(planHudForSnapshot(eventSnap(wait, 3), {}), {
      outer: true, bottom: null, textRight: null,
    }, `${wait} alpha nonzero`);
    assert.deepEqual(planHudForSnapshot(eventSnap(wait, 0), {}), {
      outer: false, bottom: null, textRight: null,
    }, `${wait} alpha 0`);
  }
  // A live function queue under wait null is EventMgr-active, not idle
  // GameFrame: outer-only, never the full bottom or pointer.
  assert.deepEqual(
    planHudForSnapshot({ error: null, wait: null, queue: [1], alpha: -1, dialogue: null }, {}),
    { outer: true, bottom: null, textRight: null },
  );
  assert.deepEqual(
    planHudForSnapshot({ error: null, wait: null, queue: [1], alpha: 0, dialogue: null }, {}),
    { outer: false, bottom: null, textRight: null },
  );
});

test('blocking owners get no HUD: notebook/menu, minigame, terminals, errors', () => {
  assert.deepEqual(planHudForSnapshot(idleSnap(), { menuOpen: true }), {
    outer: true, bottom: null, textRight: null,
  });
  assert.deepEqual(planHudForSnapshot(idleSnap(), { minigameOpen: true }), {
    outer: false, bottom: null, textRight: null,
  });
  for (const wait of ['minigame', 'gameover', 'credits', 'blocked']) {
    assert.deepEqual(planHudForSnapshot({ error: null, wait, queue: [] }, {}), {
      outer: false, bottom: null, textRight: null,
    }, wait);
  }
  assert.deepEqual(planHudForSnapshot({ error: new Error('x'), wait: null, queue: [] }, {}), {
    outer: false, bottom: null, textRight: null,
  });
  assert.deepEqual(planHudForSnapshot(null, {}), { outer: false, bottom: null, textRight: null });
});

// ---- asset validation ----

test('validateHudAssets accepts exact shapes and rejects anything else', () => {
  const ui = HUD_CHILD_DIMS.map((d) => ({ width: d.w, height: d.h }));
  const touch = { width: HUD_TOUCH_DIMS.w, height: HUD_TOUCH_DIMS.h };
  assert.equal(validateHudAssets(ui, touch, { needTouch: true }), true);
  assert.equal(validateHudAssets(ui, null, { needTouch: false }), true);
  assert.throws(() => validateHudAssets(ui.slice(0, 5), touch, { needTouch: true }), /holds 5/);
  assert.throws(
    () => validateHudAssets(ui.map((d, i) => (i === 2 ? { width: 47, height: 9 } : d)), touch, { needTouch: true }),
    /\[2\]/,
  );
  assert.throws(() => validateHudAssets(ui, null, { needTouch: true }), /c\/RPT_Touch/);
  assert.throws(() => validateHudAssets(ui, { width: 75, height: 12 }, { needTouch: true }), /c\/RPT_Touch/);
});

// ---- GAME-PACK 2 (RoP2) softkey descriptor — disasm-cited parity ----
//
// Every value below is proven from assets/guest/libroomofprey2.arm32
// (see the address map in src/render/native-hud.js):
//   GameFrame_drawGameBotUI 0x44bb0 · GameFrame_drawUIBack 0x44424
//   GameFrame_drawQuickIcon 0x44324 · GameFrame_selectQuickMenu 0x42cbc
//   GameFrame_checkTouchPoint 0x42e5c · GameFrame_KeyProc 0x44d3c
//   GameFrame_drawUI 0x42b0c (letterbox) · GameFrame_Render 0x45850
//   EventMgr_drawTextFrame 0x3c830 (SKIP label) / 0x3ca38 (MENU via botUI)
//   EventMgr_checkTouchPoint 0x39b04 · MainFrame_checkPointSoftKey 0x5bb2c
//   MainFrame_checkPointSoftKey1 0x5badc · ...2 0x5ba88 · isPointInZone
//   0x5ba4c · GameMenu_LoadRes 0x4a17c (i/IMG_GUI literal 0x4a1b4 →
//   _cGUIImage @0xa1794, GOT [0x8bd58+0x514]=0x8c26c).

const manifest2 = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', import.meta.url), 'utf8'));
const imageById2 = new Map(manifest2.images.map((image) => [image.id, image]));
const recordByName2 = new Map(manifest2.records.filter((r) => r.name).map((r) => [r.name, r]));

test('RoP2 i/IMG_GUI holds exactly the seventeen proven raster children', () => {
  const record = recordByName2.get('i/IMG_GUI');
  assert.ok(record, 'i/IMG_GUI record present in the served pack-2 manifest');
  assert.equal(ROP2_HUD_DESCRIPTOR.uiRecord, 'i/IMG_GUI'); // GameMenu_LoadRes 0x4a1b4
  assert.equal(ROP2_HUD_DESCRIPTOR.touchRecord, null); // no strip: quick icons are
  // i/IMG_GUI children 0..4 (GameFrame_drawQuickIcon Gbm_getGbm @0x44398)
  assert.equal(record.imageIds.length, 17);
  const dims = record.imageIds.map((id) => {
    const image = imageById2.get(id);
    return { w: image.width, h: image.height };
  });
  assert.deepEqual(dims, ROP2_HUD_CHILD_DIMS);
});

test('RoP2 band geometry matches the drawUIBack/drawTextFrame disassembly', () => {
  // kind2 band fill @0x4446c: (0, H-9, W, 9), DM_FillRectAlphaRGB args
  // h=9 [sp], alpha=0x50 [sp+4], rgb=0xe1000+0x10c=0x0e110c [sp+8].
  assert.deepEqual(
    { ...ROP2_HUD_BAND_FILL, rgb: undefined, rgb256: [...ROP2_HUD_BAND_FILL.rgb256] },
    { x: 0, y: 391, w: 240, h: 9, alpha: 80 / 100, rgb: undefined, rgb256: [14, 17, 12] },
  );
  // MENU label: Gbm_DrawGbmImg(idx 0xc, x=W-2, y=H-8, anchor 0x21) @0x444a4..0x444c4
  // (audit hud-band-device-baked: x/y are the 240x400 REFERENCE instance;
  // at(lcdW,lcdH) resolves the live _lcdG words — a move back to bare baked
  // numbers re-freezes the label 2/8 px off the device.)
  assert.deepEqual({ ...ROP2_HUD_MENU_LABEL, at: null }, { child: 12, x: 238, y: 392, anchor: 0x21, at: null });
  assert.deepEqual(ROP2_HUD_MENU_LABEL.at(240, 400), { x: 238, y: 392 }, 'reference device matches the frozen instance');
  assert.deepEqual(ROP2_HUD_MENU_LABEL.at(320, 480), { x: 318, y: 472 }, 'the label rides the live _lcdG words (W-2, H-8)');
  // 36x7 child, right-top anchor → box (202,392)..(238,399)
  assert.deepEqual(applyAnchor(238, 392, 36, 7, 0x21), [202, 392]);
  // SKIP label: EventMgr_drawTextFrame Gbm_DrawGbmImg(idx 0x10,
  // x=[0x4c]-0x1d=W-29, y=[0x4e]-8=H-8, anchor 9) @0x3ca88..0x3cab4
  // (D4 of sweep-dialogue-select: x/y are the 240x400 REFERENCE instance;
  // painters resolve at(lcdW,lcdH) with the live canvas words — a move back
  // to bare baked numbers re-freezes the label 29/8 px off the device.)
  assert.deepEqual({ ...ROP2_HUD_SKIP_LABEL, at: null }, { child: 16, x: 211, y: 392, anchor: 9, dxFromRight: -29, dyFromBottom: -8, at: null });
  assert.deepEqual(ROP2_HUD_SKIP_LABEL.at(240, 400), { x: 211, y: 392 }, 'reference device matches the frozen instance');
  assert.deepEqual(ROP2_HUD_SKIP_LABEL.at(320, 480), { x: 291, y: 472 }, 'the label rides the live _lcdG words');
  assert.deepEqual(applyAnchor(211, 392, 28, 7, 9), [211, 392]);
  // Quick row @0x44624: five icons x0=(W>>1)-68=52 (_lcdG+0x48=W>>1 per
  // DM_Initialize 0x37e6c), pitch 0x1e, y=H-28=372; per-slot 30x30
  // rounded backing r=4 at (x-7,y-7) (drawQuickIcon 0x44348..0x44384),
  // icon at (x+2, y+2) @0x443f4, alpha 0x64.
  assert.equal(ROP2_HUD_QUICK_ROW.x0, 52);
  assert.equal(ROP2_HUD_QUICK_ROW.pitch, 0x1e);
  assert.equal(ROP2_HUD_QUICK_ROW.y, 372);
  assert.deepEqual({ ...ROP2_HUD_QUICK_ROW.backing }, {
    dx: -7, dy: -7, size: 30, radius: 4, alpha: 100 / 100, rgb: 'rgb(14,17,12)',
  });
  assert.deepEqual({ ...ROP2_HUD_QUICK_ROW.icon }, { dx: 2, dy: 2, alpha: 100 / 100 });
  // Letterbox bars (GameFrame_drawUI 0x42b34/0x42b64): two black 50px
  // full-width rows at y=0 and y=H-50, only when H>300.
  assert.deepEqual([...ROP2_HUD_LETTERBOX_BANDS], [
    { x: 0, y: 0, w: 240, h: 50 },
    { x: 0, y: 350, w: 240, h: 50 },
  ]);
});

test('RoP2 idle softkey zones match GameFrame_checkTouchPoint ordering', () => {
  // Quick row zones (selectQuickMenu 0x42cbc: x0 base (W>>1)-68-7=45,
  // 30x30 slots, keys 0x31/0x33/0x37/0x39/0x30 @0x42ddc/0x42e04/0x42e1c/
  // 0x42e34/0x42d9c), '*' zone [0..27]x[384..400] (0x42f08) gated on
  // _isSituOn (0x42e90), right softkey [200..240]x[384..400] → -16
  // (0x42ea8 → KeyProc slot0 0x44ec4 → GameMenu_OnMsgOpen @0x45048).
  assert.deepEqual(ROP2_HUD_IDLE_ZONES.map((z) => [z.x0, z.x1, z.y0, z.y1, z.key]), [
    [45, 75, 365, 395, '1'],
    [75, 105, 365, 395, '3'],
    [105, 135, 365, 395, '7'],
    [135, 165, 365, 395, '9'],
    [165, 195, 365, 395, '0'],
    [0, 27, 384, 400, '*'],
    [200, 240, 384, 400, 'CLR'],
  ]);
  const at = (x, y, situ = false) => hitTestRoP2IdleBottom(x, y, ROP2_HUD_DESCRIPTOR, { situOn: situ });
  // Proven mobile tap points (mirrors RoP1 case geometry): the (216,390)
  // MENU tap lands in the right zone; (218,390) too.
  assert.deepEqual(at(216, 390), { key: 'CLR', action: 'notebook' });
  assert.deepEqual(at(218, 390), { key: 'CLR', action: 'notebook' });
  // Inclusive edges of the right zone; endpoints 240/400 retain the
  // MainFrame_isPointInZone (0x5ba4c) inclusive hit semantics.
  assert.deepEqual(at(200, 384), { key: 'CLR', action: 'notebook' });
  assert.deepEqual(at(240, 400), { key: 'CLR', action: 'notebook' });
  // Quick slots (native order: tested FIRST, 0x42e84), including slot
  // boundaries at x=75 (zone0 wins over zone1, native slot order).
  assert.deepEqual(at(60, 380), { key: '1', action: 'cursor-reset' });
  assert.deepEqual(at(75, 380), { key: '1', action: 'cursor-reset' });
  assert.deepEqual(at(90, 370), { key: '3', action: 'item-menu' });
  assert.deepEqual(at(120, 365), { key: '7', action: 'short-menu' });
  assert.deepEqual(at(150, 395), { key: '9', action: 'short-menu' });
  assert.deepEqual(at(180, 380), { key: '0', action: 'quicksave' });
  // '*' situ zone only while the native _isSituOn byte holds.
  assert.equal(at(10, 390), null);
  assert.deepEqual(at(10, 390, true), { key: '*', action: 'situ-event' });
  assert.deepEqual(at(27, 384, true), { key: '*', action: 'situ-event' });
  // Band gaps fall through to the world cursor (0x42ee8..0x42f5c) — RoP2
  // NEVER consumes them, unlike RoP1's packed seven-key table.
  assert.equal(at(35, 390), null);
  assert.equal(at(197, 390), null);
  assert.equal(at(216, 383), null);
  assert.equal(at(216, 401), null);
  assert.equal(hitTestRoP2IdleBottom(NaN, 390), null);
  // The shared bottom entry with the pack-2 descriptor routes the same.
  assert.deepEqual(hitTestHudBottom(216, 390, ROP2_HUD_DESCRIPTOR), { key: 'CLR', action: 'notebook' });
  assert.equal(hitTestHudBottom(216, 390, ROP1_HUD_DESCRIPTOR)?.action, 'notebook');
  assert.equal(hitTestHudBottom(50, 390)?.consumed, true); // RoP1 gap 41..67 consumed
});

test('RoP2 event-owner zones equal the proven MainFrame_checkPointSoftKey geometry', () => {
  // right (MainFrame_checkPointSoftKey2 0x5ba88): x0=W-42..W-42+40,
  // y0=H-17..H-17+15 → [198..238]x[383..398] → KeyPressed(0x23 '#')
  // left  (MainFrame_checkPointSoftKey1 0x5badc): x0=0..40, y0=H-17..H-2
  // → KeyPressed(0x2a '*'). Numerically identical to RoP1's zones.
  assert.deepEqual({ ...ROP2_HUD_EVENT_ZONES.right }, { x0: 198, x1: 238, y0: 383, y1: 398 });
  assert.deepEqual({ ...ROP2_HUD_EVENT_ZONES.left }, { x0: 0, x1: 40, y0: 383, y1: 398 });
  assert.equal(isPointInRoP2Zone(ROP2_HUD_EVENT_ZONES.right, 218, 390), true);
  assert.equal(isPointInRoP2Zone(ROP2_HUD_EVENT_ZONES.right, 198, 383), true);
  assert.equal(isPointInRoP2Zone(ROP2_HUD_EVENT_ZONES.right, 239, 390), false);
  assert.equal(isPointInRoP2Zone(ROP2_HUD_EVENT_ZONES.right, 218, 382), false);
  assert.equal(isPointInRoP2Zone(ROP2_HUD_EVENT_ZONES.left, 40, 398), true);
  assert.equal(isPointInRoP2Zone(ROP2_HUD_EVENT_ZONES.left, 41, 390), false);
});

test('RoP2 validateHudAssets accepts the seventeen children and rejects wrong shapes', () => {
  const ui = ROP2_HUD_CHILD_DIMS.map((d) => ({ width: d.w, height: d.h }));
  assert.equal(validateHudAssets(ui, null, { hud: ROP2_HUD_DESCRIPTOR }), true);
  assert.throws(
    () => validateHudAssets(ui.slice(0, 16), null, { hud: ROP2_HUD_DESCRIPTOR }),
    /i\/IMG_GUI holds 16 images, need 17/,
  );
  assert.throws(
    () => validateHudAssets(
      ui.map((d, i) => (i === 12 ? { width: 35, height: 7 } : d)), null,
      { hud: ROP2_HUD_DESCRIPTOR },
    ),
    /i\/IMG_GUI\[12\] is 35x7, need 36x7/,
  );
});

test('registry attaches the exact per-pack HUD descriptors', async () => {
  const { ROP1_PACK, ROP2_PACK } = await import('../src/game/registry.js');
  // game 1 descriptor is byte-identical to today's exported constants
  assert.equal(ROP1_PACK.hud, ROP1_HUD_DESCRIPTOR);
  assert.equal(ROP1_PACK.hud.uiRecord, HUD_UI_RECORD);
  assert.equal(ROP1_PACK.hud.touchRecord, HUD_TOUCH_RECORD);
  assert.equal(ROP1_PACK.hud.childDims, HUD_CHILD_DIMS);
  assert.deepEqual(ROP1_PACK.hud.hitRanges, HUD_HIT_RANGES);
  assert.equal(ROP1_PACK.hud.leftLabel, HUD_LEFT_LABEL);
  assert.equal(ROP1_PACK.hud.rightLabel, HUD_RIGHT_LABEL);
  assert.equal(ROP1_PACK.hud.skipLabel, HUD_SKIP_LABEL);
  // game 2 descriptor is the RoP2 source
  assert.equal(ROP2_PACK.hud, ROP2_HUD_DESCRIPTOR);
  assert.equal(ROP2_PACK.hud.uiRecord, 'i/IMG_GUI');
  assert.equal(ROP2_PACK.hud.touchRecord, null);
});

// ---- renderer preflight/cancellation/ordering ----

function stubCtx(log) {
  return {
    canvas: { width: 240, height: 400 },
    getImageData(x, y, width, height) { return { width, height, data: new Uint8ClampedArray(width * height * 4).fill(255) }; },
    putImageData(image, x, y) { log.fills.push([x, y, image.width, image.height, 'native']); },
    save() {},
    restore() {},
    beginPath() {},
    rect() {},
    clip() {},
    drawImage(...args) { log.draws.push(args); },
    fillRect(x, y, w, h) { log.fills.push([x, y, w, h, this.globalAlpha, this.fillStyle]); },
    fillText() {},
    strokeRect() {},
    globalAlpha: 1,
    fillStyle: '#000',
    strokeStyle: '',
    lineWidth: 1,
  };
}

function testRenderer(log, loader) {
  const canvas = { width: 0, height: 0, getContext: () => stubCtx(log) };
  const renderer = new Renderer(canvas);
  renderer.loadImage = loader;
  // This test double observes geometry/order. Actual screen-blend pixels are tested
  // separately against the original CPU, not Canvas drawImage behavior.
  renderer.drawNativeScreenImageClip = (source, x, y, crop) => {
    log.draws.push([source, crop.x, crop.y, crop.w, crop.h, x, y, crop.w, crop.h]);
  };
  return renderer;
}

const uiRefs = [0, 1, 2, 3, 4, 5].map((i) => ({ url: `ui${i}`, format: 'png' }));
const touchRef = { url: 'touch', format: 'png' };
const artFor = (url) => {
  if (url === 'touch') return { width: HUD_TOUCH_DIMS.w, height: HUD_TOUCH_DIMS.h, tag: url };
  const index = Number(url.slice(2));
  return { width: HUD_CHILD_DIMS[index].w, height: HUD_CHILD_DIMS[index].h, tag: url };
};
const idleScene = (hud) => ({
  screen: 'scene',
  map: {
    background: { url: 'bg', format: 'png' },
    mapW: 100, mapH: 100, camera: { x: 0, y: 0 },
    sprites: [], markers: [], cursor: null,
  },
  overlay: null, effectSprite: null, effectImage: null, closeup: null,
  face: null, frame: null, name: null, text: null, popup: null, icons: null,
  hud,
});

test('full idle bottom paints outer then labels in native order', async () => {
  const log = { draws: [], fills: [] };
  const seen = [];
  const renderer = testRenderer(log, (url) => {
    seen.push(url);
    if (url === 'bg') return Promise.resolve({ width: 100, height: 100, tag: url });
    return Promise.resolve(artFor(url));
  });
  const result = await renderer.render(idleScene({
    outer: true, bottom: 'full', textRight: null, ui: uiRefs, touch: touchRef,
  }));
  assert.equal(result.status, 'painted');
  // Every needed asset resolved through the shared cache loader.
  assert.deepEqual([...seen].sort(), ['bg', 'touch', 'ui0', 'ui1', 'ui2', 'ui3', 'ui4', 'ui5'].sort());
  // Outer black bands (after the initial clear), then gray79 lines.
  assert.ok(log.fills.some((f) => f[0] === 0 && f[1] === 0 && f[2] === 240 && f[3] === 52), 'top band');
  assert.ok(log.fills.some((f) => f[0] === 0 && f[1] === 348 && f[2] === 240 && f[3] === 52), 'bottom band');
  assert.ok(log.fills.some((f) => f[4] === 1 && String(f[5]).includes('79')), 'gray79 separator lines');
  // Pack1 alpha150 uses native RGB565 writeback, preserving all rounded rows.
  assert.deepEqual(log.fills.filter(f => f[4] === 'native').map(f => f.slice(0, 4)),
    [...leftBackingRows(), ...centerBackingRows(), ...rightBackingRows()].map(r => [r.x, r.y, r.w, r.h]));
  // Five center clips carry the exact native source/destination pairs.
  const clips = log.draws.filter((args) => args.length === 9);
  assert.equal(clips.length, 5);
  assert.deepEqual(clips.map((args) => [args[1], args[3], args[5]]), [
    [0, 9, 73], [16, 10, 94], [33, 10, 115], [50, 8, 137], [66, 10, 157],
  ]);
  for (const args of clips) {
    assert.equal(args[2], 0);
    assert.equal(args[4], 12);
    assert.equal(args[6], 386);
    assert.equal(args[7], args[3]);
    assert.equal(args[8], 12);
  }
});

test('framed-text right label paints after frame/name and before text', async () => {
  const order = [];
  const log = { draws: [], fills: [] };
  const canvas = {
    width: 0, height: 0,
    getContext: () => {
      const ctx = stubCtx(log);
      const rawPut = ctx.putImageData.bind(ctx);
      ctx.putImageData = (image, x, y) => {
        if (x === 1 && y === 328) order.push('frame');
        if (x === 188 && y === 385) order.push('right-backing');
        rawPut(image, x, y);
      };
      const rawFill = ctx.fillRect.bind(ctx);
      ctx.fillRect = (x, y, w, h) => {
        if (x === 1 && y === 328) order.push('frame');
        rawFill(x, y, w, h);
      };
      const rawDraw = ctx.drawImage.bind(ctx);
      ctx.drawImage = (...args) => {
        if (args.length === 3) order.push('label');
        return rawDraw(...args);
      };
      return ctx;
    },
  };
  const renderer = new Renderer(canvas);
  renderer.loadImage = (url) => {
    if (url === 'bg') return Promise.resolve({ width: 100, height: 100, tag: url });
    return Promise.resolve(artFor(url));
  };
  renderer.setFont({
    measureLine: () => ({ width: 10 }),
    drawLine: () => ({ width: 0, drawn: 1 }),
  });
  const laidOut = { lines: [{ width: 10, items: [] }] };
  const result = await renderer.render({
    ...idleScene({ outer: true, bottom: null, textRight: 'skip', ui: uiRefs, touch: null }),
    frame: { x: 1, y: 328, w: 238, h: 57, fillAlpha: 150 / 255, border: '#aaa' },
    name: { text: 'name', x: 6, y: 315, align: 'left', color: '#000' },
    text: { page: laidOut, x: 11, y: 337 },
  });
  assert.equal(result.status, 'painted');
  // The outer deco/rule draws come first; the framed-text right label is
  // the last 3-arg draw, ordered frame -> right-backing -> label.
  assert.deepEqual(order.slice(-3), ['frame', 'right-backing', 'label']);
});

test('missing HUD art fails loudly with no framebuffer write', async () => {
  const log = { draws: [], fills: [] };
  const renderer = testRenderer(log, (url) => {
    if (url === 'ui2') return Promise.reject(new Error('renderer: cannot fetch ui2'));
    if (url === 'bg') return Promise.resolve({ width: 100, height: 100, tag: url });
    return Promise.resolve(artFor(url));
  });
  await assert.rejects(
    renderer.render(idleScene({ outer: true, bottom: 'full', textRight: null, ui: uiRefs, touch: touchRef })),
    /ui2/,
  );
  assert.deepEqual(log.fills, []);
  assert.deepEqual(log.draws, []);
});

test('late HUD assets never overpaint a newer owner (stale receipt)', async () => {
  const log = { draws: [], fills: [] };
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const renderer = testRenderer(log, (url) => {
    if (url === 'bg') return Promise.resolve({ width: 100, height: 100, tag: url });
    return gate.then(() => artFor(url));
  });
  const pending = renderer.render(idleScene({
    outer: true, bottom: 'full', textRight: null, ui: uiRefs, touch: touchRef,
  }));
  renderer.invalidate(); // a newer menu/title/popup took ownership first
  release();
  const result = await pending;
  assert.equal(result.status, 'stale');
  assert.deepEqual(log.fills, []);
  assert.deepEqual(log.draws, []);
});

// ---- RoP2 renderer band painting through the shared scene seam ----
//
// Pack 2 paints the band and the quick-slot backings into the RGB565
// framebuffer (DM_FillRectAlphaRGB @0x444a0, DM_FillRoundRectRGB @0x44384),
// so these tests read the PIXELS back: the context below is a real 240x400
// RGBA surface (getImageData/putImageData over one buffer, seeded with a
// deterministic 565 pattern), and the result must equal — word for word —
// the native call sequence replayed on an array framebuffer through the
// Unicorn-pinned 565 primitives (tests/rop-audit-fast-rop2-primitive.test.js).
// Canvas globalAlpha fills / anti-aliased roundRect paths are NOT the native
// raster and must not appear.

const ROP2_BAND_RGB = 0x0e110c; // `mov ip,#0xe1000; add ip,ip,#0x10c` @0x44474/0x4447c and @0x44344/0x44354

function rop2SeedWords() {
  const words = new Uint16Array(240 * 400);
  let s = 0x2545f491;
  for (let i = 0; i < words.length; i += 1) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    words[i] = s >>> 16;
  }
  for (let y = 0; y < 400; y += 1) words[y * 240] = 0xffff; // column 0 white: hand-checked pixels below
  return words;
}

function bandCtx(log) {
  const ctx = stubCtx(log);
  const W = 240;
  const H = 400;
  const seed = rop2SeedWords();
  const rgba = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < seed.length; i += 1) {
    const [r, g, b] = rop2Expand565(seed[i]);
    rgba.set([r, g, b, 255], i * 4);
  }
  ctx.rgba = rgba;
  ctx.getImageData = (x, y, w, h) => {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let row = 0; row < h; row += 1) data.set(rgba.subarray(((y + row) * W + x) * 4, ((y + row) * W + x + w) * 4), row * w * 4);
    return { width: w, height: h, data };
  };
  ctx.putImageData = (image, x, y) => {
    for (let row = 0; row < image.height; row += 1) {
      rgba.set(image.data.subarray(row * image.width * 4, (row + 1) * image.width * 4), ((y + row) * W + x) * 4);
    }
    log.fills.push([x, y, image.width, image.height, 'native']);
  };
  ctx.beginPath = () => { log.paths.push([]); };
  ctx.roundRect = (x, y, w, h, r) => { log.paths[log.paths.length - 1].push(['round', x, y, w, h, JSON.stringify(r)]); };
  ctx.rect = (x, y, w, h) => { log.paths[log.paths.length - 1].push(['rect', x, y, w, h]); };
  ctx.fill = () => { log.fills.push(['path', ctx.globalAlpha, ctx.fillStyle]); };
  return ctx;
}

/** The surface read back as 565 words (the exact inverse of the expansion). */
function bandWords(ctx) {
  const out = new Uint16Array(240 * 400);
  for (let i = 0; i < out.length; i += 1) {
    const d = ctx.rgba;
    out[i] = ((d[i * 4] >> 3) << 11) | ((d[i * 4 + 1] >> 2) << 5) | (d[i * 4 + 2] >> 3);
  }
  return out;
}

/** GameFrame_drawGameBotUI @0x44bb0 replayed natively: kind1 (unless the
 *  select popup holds, @0x44bcc/0x44be0) = five DM_FillRoundRectRGB(x-7,
 *  y-7, 30, 30, r 4, pct 0x64, 0x0e110c) at x = CX-0x44+30k, y = H-0x1c
 *  (@0x44be4..0x44c08 → drawQuickIcon @0x44360..0x44384); then kind2 =
 *  DM_FillRectAlphaRGB(0, H-9, W, 9, pct 0x50, 0x0e110c) @0x444a0. */
function rop2BotUIOracle({ icons }) {
  const fb = rop2ArrayFb565(240, 400, rop2SeedWords());
  if (icons) for (let k = 0; k < 5; k += 1) dmFillRoundRectRGB(fb, (120 - 0x44) + 0x1e * k - 7, (400 - 0x1c) - 7, 0x1e, 0x1e, 4, 0x64, ROP2_BAND_RGB);
  dmFillRectAlphaRGB(fb, 0, 400 - 9, 240, 9, 0x50, ROP2_BAND_RGB);
  return fb.data;
}

function firstWordDiff(actual, expected) {
  for (let i = 0; i < expected.length; i += 1) {
    if (actual[i] !== expected[i]) return `(${i % 240},${Math.floor(i / 240)}) got 0x${actual[i].toString(16)} want 0x${expected[i].toString(16)}`;
  }
  return null;
}

test('pack-2 full bottom paints band fill, five quick slots and the MENU child via renderScene', async () => {
  const log = { draws: [], fills: [], paths: [] };
  let surface = null;
  const canvas = { width: 0, height: 0, getContext: () => { surface = bandCtx(log); return surface; } };
  const renderer = new Renderer(canvas);
  const ui2 = ROP2_HUD_CHILD_DIMS.map((d, i) => ({ url: `g2-${i}`, format: 'png', dims: d }));
  renderer.loadImage = (url) => {
    if (url === 'bg') return Promise.resolve({ width: 100, height: 100, tag: url });
    const entry = ui2.find((item) => item.url === url);
    return Promise.resolve({ width: entry.dims.w, height: entry.dims.h, tag: url });
  };
  const result = await renderer.render({
    screen: 'scene',
    map: {
      background: { url: 'bg', format: 'png' },
      mapW: 100, mapH: 100, camera: { x: 0, y: 0 },
      sprites: [], markers: [], cursor: null,
    },
    overlay: null, effectSprite: null, effectImage: null, closeup: null,
    face: null, frame: null, name: null, text: null, popup: null, icons: null,
    hud: {
      outer: true, bottom: 'full', textRight: null,
      descriptor: ROP2_HUD_DESCRIPTOR, ui: ui2, touch: null,
    },
  });
  assert.equal(result.status, 'painted');
  // Game-2 outer is a no-op (no RoP1 bands/lines/deco/rules) — the band
  // arrives via bottom:'full' (GameFrame_Render 0x45850 → 0x44bb0).
  // kind2 band (0,391,240,9) is ONE 565 read-modify-write of exactly that rect.
  assert.ok(log.fills.some((f) => f[0] === 0 && f[1] === 391 && f[2] === 240 && f[3] === 9 && f[4] === 'native'),
    `kind2 band (0,391,240,9) through DM_FillRectAlphaRGB (got ${JSON.stringify(log.fills.slice(0, 3))})`);
  // Five 30x30 rounded backings at 45+30k, y 365 (GameFrame_drawQuickIcon
  // @0x44360/0x4436c): DM_FillRoundRectRGB's middle band (x, y+r, w, h+1-2r).
  const middles = log.fills.filter((f) => f[1] === 369 && f[2] === 30 && f[3] === 23 && f[4] === 'native');
  assert.deepEqual(middles.map((f) => f[0]), [45, 75, 105, 135, 165]);
  assert.deepEqual(log.paths.flat().filter((p) => p[0] === 'round' || p[3] === 30), [], 'no canvas roundRect/30x30 paths: the backings are the native integer arcs + three bands');
  assert.ok(!log.fills.some((f) => typeof f[4] === 'number' && f[4] !== 1), 'no translucent canvas fill stands in for a 565 alpha fill');
  // Pixel parity: the whole framebuffer equals drawGameBotUI replayed natively.
  const words = bandWords(surface);
  assert.equal(firstWordDiff(words, rop2BotUIOracle({ icons: true })), null, 'framebuffer == kind1 backings + kind2 band (native order)');
  // Hand-derived words (DM_FillRectAlphaRGB 565 arm @0x33ecc, a = 0x50*255/100
  // = 204 via the 0x51eb851f magic): band over white = R5 (51*248+204*14)>>11 = 7,
  // G6 (51*252+204*17)>>10 = 15, B5 (51*248+204*12)>>11 = 7 -> 0x39e7 (a /255
  // canvas 0.8 alpha or a 0.314 /0xff alpha cannot land here).
  assert.equal(words[395 * 240], 0x39e7, 'band pixel over white at (0,395)');
  // pct 0x64 -> a = 255, inv 0: the backing body is 0x0e110c packed through
  // the alpha arm = R5 1, G6 4, B5 1 (0x0881), whatever lay beneath.
  assert.equal(words[380 * 240 + 47], 0x0881, 'backing body at (47,380)');
  assert.equal(words[380 * 240 + 44], rop2SeedWords()[380 * 240 + 44], 'one pixel left of the first backing is untouched');
  // Icons children 0..4 at (54+30k, 374) and MENU child 12 at (202,392).
  const spots = log.draws
    .filter((args) => args.length === 3 && String(args[0].tag).startsWith('g2-'))
    .map((args) => [args[0].tag, args[1], args[2]]);
  assert.deepEqual(spots, [
    ['g2-0', 54, 374], ['g2-1', 84, 374], ['g2-2', 114, 374], ['g2-3', 144, 374], ['g2-4', 174, 374],
    ['g2-12', 202, 392],
  ]);
});

test('pack-2 textRight menu paints fill+MENU (no icons), skip paints child 16 only', async () => {
  const run = async (kind) => {
    const log = { draws: [], fills: [], paths: [] };
    let surface = null;
    const canvas = { width: 0, height: 0, getContext: () => { surface = bandCtx(log); return surface; } };
    const renderer = new Renderer(canvas);
    const ui2 = ROP2_HUD_CHILD_DIMS.map((d, i) => ({ url: `g2-${i}`, format: 'png', dims: d }));
    renderer.loadImage = (url) => {
      if (url === 'bg') return Promise.resolve({ width: 100, height: 100, tag: url });
      const entry = ui2.find((item) => item.url === url);
      return Promise.resolve({ width: entry.dims.w, height: entry.dims.h, tag: url });
    };
    const result = await renderer.render({
      screen: 'scene',
      map: {
        background: { url: 'bg', format: 'png' },
        mapW: 100, mapH: 100, camera: { x: 0, y: 0 },
        sprites: [], markers: [], cursor: null,
      },
      overlay: null, effectSprite: null, effectImage: null, closeup: null,
      face: null, frame: null, name: null, text: null, popup: null, icons: null,
      hud: { outer: true, bottom: null, textRight: kind, descriptor: ROP2_HUD_DESCRIPTOR, ui: ui2, touch: null },
    });
    assert.equal(result.status, 'painted');
    return { log, words: bandWords(surface), spots: log.draws
      .filter((a) => a.length === 3 && String(a[0].tag).startsWith('g2-'))
      .map((a) => [a[0].tag, a[1], a[2]]) };
  };
  // 'menu' = drawTextFrame 0x3ca38 → drawGameBotUI: kind2 fill + child12,
  // NO kind1 icon row (isSelectPopup gate @0x44bd8), no RoP1 backings.
  const menu = await run('menu');
  assert.deepEqual(menu.spots, [['g2-12', 202, 392]]);
  assert.ok(menu.log.fills.some((f) => f[0] === 0 && f[1] === 391 && f[2] === 240 && f[3] === 9 && f[4] === 'native'));
  assert.deepEqual(menu.log.paths.flat().filter((p) => p[0] === 'round' || p[3] === 30), []);
  assert.equal(menu.log.fills.filter((f) => f[2] === 30 && f[3] === 23).length, 0, 'no quick-slot backing');
  assert.equal(firstWordDiff(menu.words, rop2BotUIOracle({ icons: false })), null, 'framebuffer == the kind2 band alone');
  assert.equal(menu.words[395 * 240], 0x39e7, 'band pixel over white at (0,395)');
  // 'skip' = EventMgr_drawTextFrame 0x3ca88: child16 (28x7) at (211,392),
  // nothing else.
  const skip = await run('skip');
  assert.deepEqual(skip.spots, [['g2-16', 211, 392]]);
  assert.equal(skip.log.fills.find((f) => f[0] === 0 && f[1] === 391), undefined);
  assert.deepEqual(skip.log.paths.flat().filter((p) => p[0] === 'round' || p[3] === 30), []);
  assert.equal(firstWordDiff(skip.words, rop2SeedWords()), null, 'skip leaves the framebuffer untouched (no band, no backings)');
});
