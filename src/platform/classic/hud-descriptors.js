// @ts-check
/*
 * Pure, import-free Pack 3 (`검은방 3` / Room of Prey 3) HUD geometry & touch
 * descriptor (`src/game/registry.js` -> `ROP3_PACK.hud`, `src/packs/rop3/descriptor.js`,
 * `src/packs/rop3/presentation/render/hud.js`).
 *
 * Import discipline (bundle & cycle guard): this leaf module imports NOTHING,
 * mirroring `src/platform/classic/native-hud.js` so `src/game/registry.js` can expose
 * `ROP3_PACK.hud` without pulling any Pack 3 render code (`render/hud.js`,
 * `timerhud.js`, `title.js`, `sprite.js`, `prim565.js`) into shared or Pack 1
 * chunks.
 *
 * Provenance (`libroomofprey3.arm32` + `public/assets3/shell-records.json`):
 * - `_lcdG` metrics (`DM_Initialize @0x3f5e0`): 240x400 portrait, CX=120, CY=200.
 * - `GameFrame_SetElementFunc @0x50470`: `stuInitWithResource("td/T_D_IG")` +
 *   `stuSetPage(0) @0x50480` (flags 0x6 -> origin (120, 399), 6 zones).
 * - `GameFrame_checkTouchPoint @0x4f808`: index = act - 15000 (`cmp r0,#6`, table
 *   base `@0x4f854`); act 15004 is inert (`@0x4f864`).
 * - `GameFrame_drawUIBack @0x50710` / `GameFrame_drawGameBotUI @0x50cc8` /
 *   `GameFrame_drawGameSituation @0x50ac8` / `GameFrame_drawTitle @0x4f978`.
 * - `EventMgr_checkTouchPoint @0x49878` (inclusive edges `@0x6dd80`): left-softkey
 *   SKIP zone `x 0..51, y lcdH-20..lcdH-2`.
 */

/* _lcdG metrics (DM_Initialize @0x3f5e0): 240x400, CX/CY = 120/200. */
export const ROP3_HUD_LCD = Object.freeze({ W: 240, H: 400, CX: 120, CY: 200 });

/* Shared Pack 1 minigame ID list (keeps ROP1_PACK.minigames.ids === MINIGAME_IDS without shared->pack imports). */
export const ROP1_MINIGAME_IDS = Object.freeze([0, 1, 2, 3, 4, 5, 6]);

/* The td/T_D_IG page id the HUD band lives on (GameFrame_SetElementFunc @0x50470, stuSetPage(0) @0x50480). */
export const ROP3_HUD_PAGE = 0;

/* Base stu action id (ACT_BASE in src/packs/rop3/domain/data/touch-layout.js). */
export const ROP3_HUD_ACT_BASE = 15000;

/* GameFrame_checkTouchPoint @0x4f808 act -> synthetic key (acts 15000..15006; act 15004 inert @0x4f864). */
export const ROP3_HUD_ACT_TO_KEY = Object.freeze({
  15000: 0x31, // '1' — GameData_initUseChar + Cursor_changeCursor(0)
  15001: 0x33, // '3' — QuickMenu_OnMsgOpen(1,1) (TimerPause first)
  15002: 0x37, // '7' — MissionMenu_OnMsgOpen(1)
  15003: 0x39, // '9' — MiniMap_OnMsgOpen(1)
  15005: -16,  // right softkey — GameMenu_OnMsgOpen(0,1)
  15006: 0x2a, // left softkey — situation/event-skip
});

/* GameFrame_KeyProc @0x50ed8 — what each synthetic key DOES in the room. */
export const ROP3_HUD_KEY_SEMANTICS = Object.freeze({
  0x31: Object.freeze({ action: 'char-reset', native: 'GameData_initUseChar @0x5112c + Cursor_changeCursor(0)' }),
  0x33: Object.freeze({ action: 'quickmenu', native: 'TimerPause(1)+RTimerPause(1)+QuickMenu_OnMsgOpen(1,1) @0x5111c' }),
  0x37: Object.freeze({ action: 'missionmenu', native: 'MissionMenu_OnMsgOpen(1) @0x510f4' }),
  0x39: Object.freeze({ action: 'minimap', native: 'MiniMap_OnMsgOpen(1) @0x51148' }),
  '-16': Object.freeze({ action: 'gamemenu', native: 'GameMenu_OnMsgOpen(0,1) @0x511bc' }),
  0x2a: Object.freeze({ action: 'situation', native: 'TimerPause(1)+RTimerPause(1); if _isSituOn -> EventMgr_checkAndDoEvent(-1,4)' }),
});

/* ERRATA §4 — dead legacy softkey pair (MainFrame_checkPointSoftKey @0x6df20, 0 references). */
export const ROP3_HUD_LEGACY_SOFTKEYS = Object.freeze({
  function: 'MainFrame_checkPointSoftKey @0x6df20',
  emittedKeys: Object.freeze({ left: 0x2a, right: 0x23 }),
  verdict: 'DEAD — zero B/BL/relocations/literal words reference it',
  rule: 'do NOT port; mutual exclusion is by td/ blob lifetime (stuRelease @0x90198), not zone priority',
});

/*
 * GameFrame_drawUIBack @0x50710 / GameFrame_drawGameBotUI @0x50cc8 band geometry (i/MGR_GUI).
 * RGB565-quantized pen colors match MC_grpGetPixelFromRGB @0x91be0:
 * #c7bdad -> 0xc5f5 (#c6bead), #2d2b27 -> 0x2944 (#292821).
 */
export const ROP3_HUD_GB = Object.freeze({
  record: 'i/MGR_GUI',
  framePair: 0x16,           // 120x30, drawn as the mirrored pair (mode words 0x10/8, anchor 0x12)
  framePassModes: Object.freeze([0x10, 8]),
  rightTouch: 0x1e,
  rightNormal: 7,
  rightAnchor: 0x21,         // mov ip,#0x21 @0x50a74
  child0: Object.freeze({ child: 0, dx: -0x42, dy: 7 }),   // Gbm_DrawGbmImg @0x50988
  buttons: Object.freeze([
    Object.freeze({ child: 1, dx: -0x17, dy: 6 }), // @0x50998/0x50990
    Object.freeze({ child: 2, dx: 0x0d, dy: 6 }),  // @0x509b8
    Object.freeze({ child: 3, dx: 0x33, dy: 5 }),  // @0x509cc/0x509d8
  ]),
  softkeysNonTouch: Object.freeze([
    Object.freeze({ child: 0x17, dx: -0x32 }),
    Object.freeze({ child: 0x18, dx: -0x0d }),
    Object.freeze({ child: 0x19, dx: 0x1c }),
    Object.freeze({ child: 0x1a, dx: 0x3d }),
  ]),
  glyphDy: 0x10, // add r5,r5,#0x10 @0x509fc — y+16, NON-TOUCH ARM ONLY (@0x509f4 bne exit)
  // ItemData_DrawOutlineText pens run through HF_SetColor @0x63974 ->
  // MC_grpGetPixelFromRGB @0x91be0: #c7bdad packs to 0xc5f5 (#c6bead) and
  // #2d2b27 packs to 0x2944 (#292821).
  name: Object.freeze({ dxIcon: 4, dxText: 0x1e, dyAdd: 4, fill: '#c6bead', outline: '#292821', mode: 1 }), // (X,Y,3) arm: icon child 2 @0x50764-80, ItemData_getCharName @0x507a4 + ItemData_DrawOutlineText @0x507c8, pen (X+30, Y+4)
});

/* GameFrame_drawTitle @0x4f978 / GameFrame_loadTitleImg @0x4fbe0 — in-room map-title banner geometry. */
export const ROP3_HUD_BANNER = Object.freeze({
  record: 'i/MGR_TITLESPR',
  sprite: 's/SPR_TITLESPR',
  spriteKey: 'TITLESPR',
  titleBack: 'i/IMG_TITLEBACK',
  dimColor: '#564c42',      // literal @0x4fbd0 (states 1..19)
  dimColorEdge: '#918a84',  // literal @0x4fbd4 (states 0 and 20)
  dimLevel: 3,              // mov lr,#3 @0x4f9ec: DM_FillRectBlendingRGB mode 3
  firstDraw: 0, lastDraw: 20,     // fill gate: state <= 20 (@0x4f9a8-@0x4f9b0)
  spriteFirst: 2, spriteLast: 17, // @0x4fa10
  textFirst: 7, textLast: 17,     // @0x4fb2c
  titleColor: '#ccc1a2',          // Map_drawMapTitle @0x74b34 -> HF_SetColor @0x74b70 literal 0x00ccc1a2 @0x74ba8
  textAlphaByte: Object.freeze({ 7: 30, 8: 80, 17: 50 }), // HF_SetAlpha @0x63f3c raw byte (@0x4fb44/@0x4fb50/@0x4fb88)
  textAlpha255: Object.freeze({ 7: 30, 8: 80, 17: 50 }),
  textAlphaDefault255: 255,
  defaultTextColor: 0xccc1a2,     // Map_drawMapTitle literal @0x74b6c
  /** @param {number} CY */
  titleY: (CY) => CY - 1,         // ldrh [lcdG,#0x4a]; sub r1,r1,#1 @0x4fb60-74
  /** @param {number} CX @param {number} step */
  titleBackX: (CX, step) => CX - 0x65 - ((16 - step) >> 1), // @0x4fab0-@0x4fac0
  /** @param {number} CY */
  titleBackY: (CY) => CY - 0x42,  // @0x4fac4
  titleBackFirst: 9, titleBackLast: 16,
  titleBackBlend: 6,
  titleBackAlpha: 255,
  titleBackMode: 0x10,
});

/* GameFrame_drawGameSituation @0x50ac8 -> drawUIBack(x, y, 0) @0x507d4 — situation strip geometry. */
export const ROP3_HUD_SITU = Object.freeze({
  record: 'i/MGR_GUI',
  unitChild: 6,      // Gbm_getWidth(_cGUIImage, 6): mov r1,#6 @0x50ae4, bl @0x50ae8 (42 px, IHDR)
  childTouch: 0x1d,  // movne r1,#0x1d @0x507f8: _isTouchPhone != 0 (MainFrame_IsTouchPhone @0x6da7c)
  childKeypad: 6,    // moveq r1,#6 @0x507fc
  divisor: 9,        // smull by 0x38e38e39 (@0x50b5c) @0x50b14 + rsb @0x50b20: W/9 toward zero
  slideFrames: 9,    // GameFrame_setSituDraw mov r3,#9 @0x50374 / movne @0x5038c
  dy: -0x12,         // ldrh r1,[_lcdG,#0x4e] @0x50b2c; sub r1,r1,#0x12 @0x50b38
  anchor: 9,         // mov ip,#9 @0x507d8 -> str ip,[sp] @0x50800 (TOP|LEFT)
});

/* Six bottom-HUD softkey bindings matching td/T_D_IG page 0. */
export const ROP3_HUD_SOFTKEY_LABELS = Object.freeze([
  Object.freeze({ char: '1', act: 15000, key: 0x31, opens: 'char-reset' }),
  Object.freeze({ char: '3', act: 15001, key: 0x33, opens: 'QuickMenu' }),
  Object.freeze({ char: '7', act: 15002, key: 0x37, opens: 'MissionMenu' }),
  Object.freeze({ char: '9', act: 15003, key: 0x39, opens: 'MiniMap' }),
  Object.freeze({ char: 'menu', act: 15005, key: -16, opens: 'GameMenu' }),
  Object.freeze({ char: '*', act: 15006, key: 0x2a, opens: 'situation' }),
]);

/*
 * In-event left-softkey SKIP zone on the live LCD framebuffer
 * (EventMgr_checkTouchPoint @0x49878, inclusive on all four edges @0x6dd80:
 * x 0..51, y lcdH-20..lcdH-2 — derived from live LCD height, never baked).
 */
/**
 * @param {number} [lcdW]
 * @param {number} [lcdH]
 */
export function rop3SkipZone(lcdW = ROP3_HUD_LCD.W, lcdH = ROP3_HUD_LCD.H) {
  void lcdW;
  return Object.freeze({ x0: 0, x1: 51, y0: lcdH - 20, y1: lcdH - 2 });
}

/*
 * Audited Pack 3 idle room bottom HUD hit zones from td/T_D_IG page 0
 * (origin (120, 399), public/assets3/shell-records.json, paired with
 * ROP3_HUD_SOFTKEY_LABELS / GameFrame_checkTouchPoint @0x4f808).
 * Half-open upper bounds (absX1 <= x < absX2, absY1 <= y < absY2), per td/.
 */
export const ROP3_HUD_TOUCH_ZONES = Object.freeze([
  Object.freeze({ act: 15000, char: '1', key: 0x31, opens: 'char-reset', x0: 49, y0: 370, x1: 82, y1: 399 }),
  Object.freeze({ act: 15001, char: '3', key: 0x33, opens: 'QuickMenu', x0: 84, y0: 370, x1: 124, y1: 399 }),
  Object.freeze({ act: 15002, char: '7', key: 0x37, opens: 'MissionMenu', x0: 125, y0: 370, x1: 158, y1: 399 }),
  Object.freeze({ act: 15003, char: '9', key: 0x39, opens: 'MiniMap', x0: 159, y0: 370, x1: 191, y1: 399 }),
  Object.freeze({ act: 15005, char: 'menu', key: -16, opens: 'GameMenu', x0: 192, y0: 374, x1: 240, y1: 400 }),
  Object.freeze({ act: 15006, char: '*', key: 0x2a, opens: 'situation', x0: 0, y0: 374, x1: 48, y1: 400 }),
]);

/*
 * Audited Pack 3 HUD geometry descriptor (wired onto ROP3_PACK.hud in
 * src/game/registry.js and re-exported by src/packs/rop3/descriptor.js and
 * src/packs/rop3/index.js). Pure, frozen, zero render imports.
 */
export const ROP3_HUD_DESCRIPTOR = Object.freeze({
  id: 3,
  uiRecord: 'i/MGR_GUI',
  bandRecord: ROP3_HUD_GB.record,
  touchRecord: 'td/T_D_IG',
  touchPage: ROP3_HUD_PAGE,
  touchOrigin: Object.freeze({ x: 120, y: 399 }),
  actBase: ROP3_HUD_ACT_BASE,
  logical: ROP3_HUD_LCD,
  bandGeometry: ROP3_HUD_GB,
  titleBanner: ROP3_HUD_BANNER,
  situation: ROP3_HUD_SITU,
  softkeys: ROP3_HUD_SOFTKEY_LABELS,
  actToKey: ROP3_HUD_ACT_TO_KEY,
  keySemantics: ROP3_HUD_KEY_SEMANTICS,
  idleZones: ROP3_HUD_TOUCH_ZONES,
  skipZone: rop3SkipZone(ROP3_HUD_LCD.W, ROP3_HUD_LCD.H),
  skipZoneOf: rop3SkipZone,
});
