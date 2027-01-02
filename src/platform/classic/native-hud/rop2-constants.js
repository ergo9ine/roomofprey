// @ts-check
/** Pack-2 HUD geometry constants (leaf). */

/** i/IMG_GUI manifest record holding every RoP2 softkey raster. */
export const ROP2_HUD_UI_RECORD = 'i/IMG_GUI';

/** RoP2 has no separate touch-strip record (quick icons = i/IMG_GUI 0..4). */
export const ROP2_HUD_TOUCH_RECORD = null;

/** Exact decoded i/IMG_GUI child dimensions (public/assets2/manifest.json). */
export const ROP2_HUD_CHILD_DIMS = Object.freeze([
  { w: 11, h: 13 }, // 0  quick icon slot 0 ('1', GameFrame_drawQuickIcon idx 0)
  { w: 12, h: 13 }, // 1  quick icon slot 1 ('3')
  { w: 12, h: 13 }, // 2  quick icon slot 2 ('7')
  { w: 12, h: 13 }, // 3  quick icon slot 3 ('9')
  { w: 12, h: 13 }, // 4  quick icon slot 4 ('0')
  { w: 23, h: 13 }, // 5  situation icon (GameFrame_drawUIBack kind0 idx 5 @ 0x44580)
  { w: 11, h: 13 }, // 6  menu art (not band)
  { w: 11, h: 11 }, // 7  menu art (not band)
  { w: 11, h: 15 }, // 8  menu art (not band)
  { w: 11, h: 13 }, // 9  menu art (not band) — kind 3's `mov ip,#9` @ 0x444e0 is the ANCHOR, not this child
  { w: 11, h: 11 }, // 10 menu art (not band)
  { w: 11, h: 15 }, // 11 actor badge (GameFrame_drawUIBack kind3 `mov r1,#0xb` @ 0x444e4)
  { w: 36, h: 7 },  // 12 right softkey label MENU (kind2 idx 0xc @ 0x444c0)
  { w: 13, h: 7 },  // 13 menu art (not band)
  { w: 5, h: 3 },   // 14 menu art (not band)
  { w: 24, h: 5 },  // 15 menu art (not band)
  { w: 28, h: 7 },  // 16 right softkey label SKIP (drawTextFrame idx 0x10 @ 0x3ca9c)
]);

/** Band fill (GameFrame_drawUIBack kind2 @ 0x444a0): full-width rect at
 *  y=H-9, height 9, alpha 0x50, color 0xe1000+0x10c = RGB(14,17,12) — the
 *  words are LIVE (`ldrsh r3,[r5,#0x4c]` = W @ 0x44484, y = H-9 from
 *  drawGameBotUI's r4 = _lcdG[0x4e]-9 + …); ROP2_HUD_BAND_FILL is the
 *  240x400 REFERENCE instance, live surfaces resolve through
 *  rop2HudBandFill(lcdW, lcdH) (audit hud-band-device-baked — a pin that
 *  bakes y:391/w:240 back re-asserts one device's words as if they were
 *  code). */
export const ROP2_HUD_BAND_FILL = Object.freeze({
  x: 0, y: 391, w: 240, h: 9, alpha: 0x50 / 100, rgb: 'rgb(14,17,12)', rgb256: Object.freeze([14, 17, 12]),
});

/** Right softkey MENU label: child 12, draw (W-2, H-8) anchor 0x21
 *  (right edge, top) → box (202,392)..(238,399). @ 0x444a4..0x444c4 —
 *  x = _lcdG[0x4c]-2 @ 0x444a4/0x444b8, y = (H-9)+1 = H-8 @ 0x444b0; the
 *  reference instance is the 240x400 landing, live via rop2HudMenuLabelAt. */
export const ROP2_HUD_MENU_LABEL = Object.freeze({
  child: 12, x: 238, y: 392, anchor: 0x21,
  at: (/** @type {number} */ lcdW, /** @type {number} */ lcdH) => ({ x: lcdW - 2, y: lcdH - 8 }),
});

/** Event-framed SKIP label: child 16, drawn at (_lcdG[0x4c]-29,
 *  _lcdG[0x4e]-8) anchor 9 (top-left) — LIVE words, EventMgr_drawTextFrame
 *  at 0x3ca88..0x3cab4. x/y are the 240x400 REFERENCE instance
 *  ((211,392)..(239,399)); painters resolve at(lcdW, lcdH) with the live
 *  canvas words (D4 of sweep-dialogue-select — never bake). */
export const ROP2_HUD_SKIP_LABEL = Object.freeze({
  child: 16, x: 211, y: 392, anchor: 9,
  dxFromRight: -29, dyFromBottom: -8, // @ 0x3ca94 sub #0x1d / @ 0x3ca9c sub #0x8
  at: (/** @type {number} */ lcdW, /** @type {number} */ lcdH) => ({ x: lcdW - 29, y: lcdH - 8 }),
});

/** Quick icon row (GameFrame_drawUIBack kind1 state-2 @ 0x44624..0x446b8 →
 *  GameFrame_drawQuickIcon 0x44324): five children 0..4, x0=CX-68 (live
 *  `ldrh [r5,#0x48]; sub #0x44` @ 0x44be8/0x44bf4 — CX=_lcdG[0x48]=(W>>1) so
 *  52 only on the 240-wide device), pitch 0x1e (`add r4,sl,#0x1e` @ 0x446fc),
 *  y=H-28 (`ldrh [r5,#0x4e]; sub #0x1c` @ 0x44be4/0x44bf0); per-slot 30x30
 *  rounded backing (r=4) at (x-7, y-7) @ 0x44360-0x4436c rgb(14,17,12) and
 *  icon at (x+2, y+2), both alpha 0x64. ROP2_HUD_QUICK_ROW is the 240x400
 *  REFERENCE instance; live surfaces resolve through rop2HudQuickRow
 *  (audit hud-band-device-baked). */
export const ROP2_HUD_QUICK_ROW = Object.freeze({
  childFirst: 0,
  count: 5,
  x0: 52,
  pitch: 0x1e,
  y: 372,
  backing: Object.freeze({ dx: -7, dy: -7, size: 30, radius: 4, alpha: 0x64 / 100, rgb: 'rgb(14,17,12)' }),
  icon: Object.freeze({ dx: 2, dy: 2, alpha: 0x64 / 100 }),
});

/** Letterbox bars (GameFrame_drawUI 0x42b34/0x42b64, H>300 only): two full
 *  width black 50px bars at y=0 and y=H-50, drawn AFTER the map and BEFORE
 *  drawGameBotUI in GameFrame_Render 0x45850 — the reference instance is
 *  the 240x400 landing (y 350 = H-50), live via rop2HudLetterboxBands. */
export const ROP2_HUD_LETTERBOX_BANDS = Object.freeze([
  { x: 0, y: 0, w: 240, h: 50 },
  { x: 0, y: 350, w: 240, h: 50 },
]);

/** i/IMG_SPACE — the letterbox edge strip GameFrame_drawUI @ 0x42b0c blits
 *  into BOTH bars of the idle game frame (GameFrame_Render @ 0x4585c; loaded
 *  by GameFrame_loadRes @ 0x44cf0 into _imgSpace). One 240x24 child. The top
 *  copy sits at (CX, 0x32 - h) (`rsb r2,r2,#0x32` @ 0x42bf8 over the stored
 *  height) with effect byte 0x10 (@ 0x42bc8); the bottom copy at (CX, H-0x32)
 *  (@ 0x42c74 [sp,#0x34]) with byte 4 = the vertical mirror (@ 0x42c24); both
 *  anchor 0x11 (@ 0x42b94), mode 5, alpha (-40*_iSpaceFrm - 1) & 0xff
 *  (@ 0x42ba0-0x42bb8 / @ 0x42c14-0x42c2c). */
export const ROP2_HUD_SPACE_STRIP = Object.freeze({
  record: 'i/IMG_SPACE',
  child: 0,
  w: 240,
  h: 24,
  anchor: 0x11,
  barH: 0x32,
  minLcdH: 300, // @ 0x42b2c `cmp r2,#0x12c0000; ble` — drawUI paints nothing at or below 300
  /** Cursor_doingOkKey @ 0x30e28-0x30e34: a hotspot OK that the event
   *  manager accepts stores 4; drawUI decrements it once per drawn frame
   *  (@ 0x42c80-0x42c90, `subgt` while > 0). */
  flashFrames: 4,
});

/** The situation indicator (GameFrame_drawGameSituation @ 0x44b58 ->
 *  GameFrame_drawUIBack kind 0 @ 0x4453c): a speech-bubble badge (i/IMG_GUI
 *  child 5) that slides in from the left edge of the bottom band while the
 *  current map's each-situ bit stands, with 0..3 "typing" dots.
 *  State bytes (GameFrame = MainFrame+8): [7] mode 0 hidden / 1 sliding /
 *  2 shown, [8] slide counter, [0x39] dot counter; _isSituOn @ 0xa16bc.
 *   - GameFrame_setSituDraw @ 0x43298(v): _isSituOn = v; v == 0 -> [7]=0,
 *     [8]=9; else [8]=9 only when [7] != 0, then [7]=1. Callers: Map_loadMap
 *     -> checkSituSwOn @ 0x41b70 (the new map's bit), GameData_setSwitchSitu
 *     (op77) -> setEachSituSwitch @ 0x41adc (@ 0x41b3c v 0 / @ 0x41b64 v 1),
 *     GameFrame_SetElementFunc @ 0x4332c (re-entry while _isSituOn -> 1).
 *   - GameFrame_checkSitu @ 0x4356c (every GameFrame_Process frame): [7]==1
 *     -> [8]==0 ? ([7]=2,[0x39]=0) : (--[8]; [8]==0 ? ([7]=2,[0x39]=0) :
 *     [0x39]=0); [7]==2 -> ++[0x39] when (MainFrame counter & 7) == 0.
 *   - draw (only while [7] != 0 @ 0x44b70): x = -3*[8] (@ 0x44b88), y = H-0x10
 *     (@ 0x44b94); FillRectAlphaRGB(x, y+6, 0x1b, 10, (90-10*[8]) & 0xff
 *     PERCENT, 0x121511) @ 0x4457c; child 5 at (x+1, y) anchor 9 @ 0x4459c;
 *     then, when _isSituOn and ([0x39]&3) != 0, ([0x39]&3) 2x2 #626262 dots
 *     at (x+5+3i, y+4) @ 0x445d4-0x44600. */
export const ROP2_HUD_SITU = Object.freeze({
  child: 5,
  slideFrames: 9,
  dy: -0x10,
  back: Object.freeze({ dy: 6, w: 0x1b, h: 10, rgb: 'rgb(18,21,17)' }), // 0x121511
  icon: Object.freeze({ dx: 1, anchor: 9 }),
  dot: Object.freeze({ dx: 5, pitch: 3, dy: 4, size: 2, rgb: '#626262' }),
  dotPeriodMask: 7,
});

/** The actor badge (GameFrame_Render @ 0x45874 `drawUIBack(0, 0x1e, 3)` ->
 *  kind 3 @ 0x444d0): while the item-use actor is NOT the hero
 *  (GameData_getCurUserIsHero @ 0x40054: s8 _useData[3] vs s8
 *  _iCurPlayerIdx), i/IMG_GUI child 11 at (x+3, y+1) anchor 9 (@ 0x444e4
 *  `mov r1,#0xb`, @ 0x444e0 anchor 9 — child 11, not 9) and the actor's name
 *  (ItemData_CharGetName @ 0x569d4 = d/DI_0 column 5) in white
 *  (@ 0x444fc) LEFT-aligned at (x+0x14, y+5) through ItemData_DrawText
 *  at 0x5681c. Returns null when the hero is the actor. */
export const ROP2_HUD_ACTOR_BADGE = Object.freeze({
  x: 0, y: 0x1e, child: 11, icon: Object.freeze({ dx: 3, dy: 1, anchor: 9 }),
  name: Object.freeze({ dx: 0x14, dy: 5, color: '#ffffff' }),
});

/** Ordered inclusive idle zones (GameFrame_checkTouchPoint 0x42e5c native
 *  order: quick row first @ 0x42e84, situ '*' @ 0x42f08, right softkey
 *  at 0x42ea8). Outside every zone: null — RoP2 falls through to the world
 *  cursor, it never consumes band gaps. */
export const ROP2_HUD_IDLE_ZONES = Object.freeze([
  { x0: 45, x1: 75, y0: 365, y1: 395, key: '1', action: 'cursor-reset' },
  { x0: 75, x1: 105, y0: 365, y1: 395, key: '3', action: 'item-menu' },
  { x0: 105, x1: 135, y0: 365, y1: 395, key: '7', action: 'short-menu' },
  { x0: 135, x1: 165, y0: 365, y1: 395, key: '9', action: 'short-menu' },
  { x0: 165, x1: 195, y0: 365, y1: 395, key: '0', action: 'quicksave' },
  { x0: 0, x1: 27, y0: 384, y1: 400, key: '*', action: 'situ-event', situGated: true },
  { x0: 200, x1: 240, y0: 384, y1: 400, key: 'CLR', action: 'notebook' },
]);

/** 240x400 REFERENCE instance of rop2HudEventZones(240, 400) — [198..238]x
 *  [383..398] / [0..40]x[383..398]; live consumers call the function. */
export const ROP2_HUD_EVENT_ZONES = Object.freeze({
  right: Object.freeze({ x0: 198, x1: 238, y0: 383, y1: 398 }),
  left: Object.freeze({ x0: 0, x1: 40, y0: 383, y1: 398 }),
});
