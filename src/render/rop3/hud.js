/** GAME-PACK 3 (RoP3) in-game HUD band — `GameFrame_drawUIBack` @0x50710 /
 *  `GameFrame_drawGameBotUI` @0x50cc8 / `GameFrame_drawGameSituation` @0x50ac8
 *  (the situation strip, [P3-C23]) / `GameFrame_drawTitle` + the six
 *  `td/T_D_IG` page-0 touch zones.
 *
 *  THE STRUCTURAL RULE (`.analysis/rop3/spec-port/shell-surfaces.md` step 9 +
 *  `_ERRATA.md` §3): the hit rects are NOT constants in this file. They come
 *  from the decoded `td/T_D_IG` bank (page 0, six zones, first-hit-wins), via
 *  the proven stu runtime in `src/resources/rop3/touch-layout.js`. This module
 *  only owns the act -> synthetic-key conversion (`GameFrame_checkTouchPoint`
 *  @0x4f808, index = act - 15000, `cmp #6`, table base 0x4f854) and the draw
 *  plan; RoP2's hardcoded softkey/zone constants are deliberately NOT forked.
 *
 *  ERRATA §4 — the legacy hardcoded softkey pair `MainFrame_checkPointSoftKey`
 *  @0x6df20 (the 0x2a/0x23 pair at (0,H-20,52,19)/(W-53,H-20,52,19)) has ZERO
 *  references in the shipped image and is NOT ported here (no 0x23 anywhere).
 *  Mutual exclusion between the event-surface hardcoded rects and the td/
 *  zones is by td/ blob LIFETIME (`EventMgr_OnMsgEvent` calls `stuRelease`
 *  @0x90198, after which `stuOnEvent` returns -1 for every press), NOT by
 *  zone priority — see `_unk-touch-pages.md` §3.
 *
 *  T_D_IG page 0 (flags 0x6 -> origin (120,399), six zones — decoded):
 *    act 15000 (49,370)-(82,399)   -> key 0x31  character reset   (HUD '1')
 *    act 15001 (84,370)-(124,399)  -> key 0x33  QuickMenu         (HUD '3')
 *    act 15002 (125,370)-(158,399) -> key 0x37  MissionMenu       (HUD '7')
 *    act 15003 (159,370)-(191,399) -> key 0x39  MiniMap           (HUD '9')
 *    act 15005 (192,374)-(240,400) -> key -16   GameMenu          (right softkey)
 *    act 15006 (0,374)-(48,400)    -> key 0x2a  situation / skip  (left softkey)
 *  Page 0 publishes NO act 15004 — the table slot at index 4 (@0x4f864) is
 *  inert in the room. A tap that hits NO zone goes to
 *  `Cursor_forTouchMoveY/X` and then key -5 (room cursor model).
 */

import {
  dmFillRectBlendingRGB3, rop3Fb565, rop3Css565, ROP3_LEAF565, rop3AsFb565, rop3DrawBlendText565,
} from './prim565.js';
import { ACT_BASE, TOUCH_PRESS, createRoP3Stu } from '../../resources/rop3/touch-layout.js';
import { applyAnchor } from '../anchors.js';
import { paintWidePartOp } from '../rop2/effects.js';
import { planRoP3TimerHud, paintRoP3TimerHud, rop3ClockStripRead, ROP3_TIMER_HUD } from './timerhud.js';
import { paintRoP3TitlePlan, titleDrawnCell } from './title.js';
import { getMaxFrame3 } from './sprite.js';
import { rop3AlphaByte } from './alpha-domains.js';

/** _lcdG metrics (DM_Initialize @0x3f5e0): 240x400, CX/CY = 120/200. */
export const ROP3_HUD_LCD = Object.freeze({ W: 240, H: 400, CX: 120, CY: 200 });

/** The T_D_IG page id the HUD band lives on (page 0 — `GameFrame_SetElementFunc`
 *  @0x50470 `stuInitWithResource("td/T_D_IG")` + `stuSetPage(0)` @0x50480). */
export const ROP3_HUD_PAGE = 0;

/** `GameFrame_checkTouchPoint` @0x4f808 act -> synthetic key. The whole table
 *  covers acts 15000..15006 (index = act - 15000, `cmp r0,#6`); act 15004 is
 *  the inert slot (branch @0x4f864 emits NO key). */
export const ROP3_HUD_ACT_TO_KEY = Object.freeze({
  15000: 0x31, // '1' — GameData_initUseChar + Cursor_changeCursor(0)
  15001: 0x33, // '3' — QuickMenu_OnMsgOpen(1,1) (TimerPause first)
  15002: 0x37, // '7' — MissionMenu_OnMsgOpen(1)
  15003: 0x39, // '9' — MiniMap_OnMsgOpen(1)
  15005: -16,  // right softkey — GameMenu_OnMsgOpen(0,1)
  15006: 0x2a, // left softkey — situation/event-skip
});

/** `GameFrame_KeyProc` @0x50ed8 — what each synthetic key DOES in the room
 *  (the host executes the side effects; this table is the contract). */
export const ROP3_HUD_KEY_SEMANTICS = Object.freeze({
  0x31: Object.freeze({ action: 'char-reset', native: 'GameData_initUseChar @0x5112c + Cursor_changeCursor(0)' }),
  0x33: Object.freeze({ action: 'quickmenu', native: 'TimerPause(1)+RTimerPause(1)+QuickMenu_OnMsgOpen(1,1) @0x5111c' }),
  0x37: Object.freeze({ action: 'missionmenu', native: 'MissionMenu_OnMsgOpen(1) @0x510f4' }),
  0x39: Object.freeze({ action: 'minimap', native: 'MiniMap_OnMsgOpen(1) @0x51148' }),
  '-16': Object.freeze({ action: 'gamemenu', native: 'GameMenu_OnMsgOpen(0,1) @0x511bc' }),
  0x2a: Object.freeze({ action: 'situation', native: 'TimerPause(1)+RTimerPause(1); if _isSituOn -> EventMgr_checkAndDoEvent(-1,4)' }),
});

/** ERRATA §4 — recorded so a future reader cannot "restore" the dead pair.
 *  Nothing in this port emits key 0x23 from an in-room zone. */
export const ROP3_HUD_LEGACY_SOFTKEYS = Object.freeze({
  function: 'MainFrame_checkPointSoftKey @0x6df20',
  emittedKeys: Object.freeze({ left: 0x2a, right: 0x23 }),
  verdict: 'DEAD — zero B/BL/relocations/literal words reference it',
  rule: 'do NOT port; mutual exclusion is by td/ blob lifetime (stuRelease @0x90198), not zone priority',
});

/** Build the HUD zone map straight off a DECODED `td/T_D_IG` resource
 *  (page 0) — every rect is bank data, never a literal. Returns
 *  [{act, key, x1,y1,x2,y2 (absolute, half-open hit)}] in bank order. */
export function hudZoneMap(decodedIG) {
  const page = decodedIG?.pages?.[ROP3_HUD_PAGE];
  if (!page) throw new RangeError('rop3 hud: decoded T_D_IG has no page 0');
  return page.zones.map((z) => Object.freeze({
    act: z.act,
    key: Object.prototype.hasOwnProperty.call(ROP3_HUD_ACT_TO_KEY, z.act) ? ROP3_HUD_ACT_TO_KEY[z.act] : null,
    x1: z.absX1, y1: z.absY1, x2: z.absX2, y2: z.absY2,
  }));
}

/** The proven hit test for one in-room tap: bind a stu to T_D_IG, set page 0
 *  and press at (x,y). Returns {act, key, hit, zones, cursorMove} — `key` is
 *  the synthetic key `GameFrame_checkTouchPoint` would emit, `hit=false` means
 *  the tap falls through to the room cursor (Cursor_forTouchMove + key -5).
 *  `stu` may be an already-initialized runtime (the room's) or a decoded
 *  resource (this function wires it), matching the native single-owner rule. */
export function hudTapKey(stuOrDecoded, x, y, { event = TOUCH_PRESS } = {}) {
  let stu = stuOrDecoded;
  if (stu && typeof stu.onEvent === 'function' && typeof stu.page === 'function') {
    // already a live runtime (the room's); do NOT re-init or re-setPage — the
    // native single-owner rule says the room keeps T_D_IG page 0 attached.
  } else if (stu && Array.isArray(stu.pages)) {
    stu = createRoP3Stu();
    stu.initWithResource(stuOrDecoded);
    stu.setPage(ROP3_HUD_PAGE);
  } else {
    throw new TypeError('rop3 hud: hudTapKey needs a stu runtime or a decoded T_D_IG');
  }
  const act = stu.onEvent(event, x, y);
  const key = Object.prototype.hasOwnProperty.call(ROP3_HUD_ACT_TO_KEY, act) ? ROP3_HUD_ACT_TO_KEY[act] : null;
  const hit = act !== -1 && key !== null;
  const zones = hudZoneMapFromStu(stu);
  return {
    act,
    hit,
    key: hit ? key : (act === -1 ? -5 : null), // miss -> room cursor OK (-5); inert published act -> no key
    cursorMove: act === -1, // Cursor_forTouchMoveY/X runs before the -5 (room cursor model)
    zones,
  };
}

function hudZoneMapFromStu(stu) {
  try {
    const page = stu.page(ROP3_HUD_PAGE);
    return page.zones.map((z) => Object.freeze({
      act: z.act,
      key: Object.prototype.hasOwnProperty.call(ROP3_HUD_ACT_TO_KEY, z.act) ? ROP3_HUD_ACT_TO_KEY[z.act] : null,
      x1: z.absX1, y1: z.absY1, x2: z.absX2, y2: z.absY2,
    }));
  } catch {
    return null;
  }
}

/* ================================ the draw plan =========================== */

/** The band's vertical extent, derived from the BANK: the four centre zones
 *  start at y=370 and the side softkeys at y=374, all run to 400 — so
 *  bandTop = min(zone.absY1) over page 0. No magic number. */
export function hudBandRect(decodedIG) {
  const zones = hudZoneMap(decodedIG);
  const top = Math.min(...zones.map((z) => z.y1));
  const bottom = Math.max(...zones.map((z) => z.y2));
  return Object.freeze({ x: 0, y: top, w: ROP3_HUD_LCD.W, h: bottom - top });
}

/* [p3-G2] gbm children the band draws (`i/MGR_GUI` = `_cGUIImage` [GOT+0x5a4] = 0xbcba8,
 *  GameFrame_drawUIBack @0x50710; name literal @0x9ff50, manifest rec 82,
 *  31 children — IHDR-verified: child 0 20x16, 1 15x18, 2 17x19, 3 12x22,
 *  0x16 120x30, 0x17..0x1a 8x11, 0x1e 42x18).
 *  AUDIT FIX hud-band-wrong-arms: `GameFrame_drawGameBotUI @0x50cc8` is exactly
 *  `drawUIBack(CX, y, 1)` (@0x50d14-20) + `drawUIBack(lcdW, y, 2)` (@0x50d24-38)
 *  with y = lcdH - Gbm_getHeight(0x16) (@0x50cf0-0x50cf4). The mode-1 arm
 *  (@0x5080c) draws child 0x16 TWICE through GM_DrawEffect @0x5bfd0 as a
 *  mirrored half pair (pass1 desc+0x14=0x10 @0x508b0, x=CX-(W16>>1) @0x508ac,
 *  pass2 desc+0x14=8 @0x5093c, x=CX+(W16>>1) @0x5091c, BOTH desc+0x30=0x12
 *  @0x508e0/@0x50944, y = y+(H16>>1) @0x508f0), then child 0 at (CX-66, y+7)
 *  @0x5097c-88, child 1 (CX-23, y+6) @0x50990-a8, child 2 (CX+13, y+6)
 *  @0x509b8-c4, child 3 (CX+51, y+5) @0x509cc-e0. The glyph children
 *  0x17/0x18/0x19/0x1a live at y+16 (@0x509fc `add r5,r5,#0x10`) ONLY on the
 *  NON-touch arm: @0x509e4-94 loads `_isTouchPhone` (GOT+0xc8c @0xb3357...
 *  runtime), `cmp #0; bne 0x507cc` — and `MainFrame_Initialize @0x6e6ec`
 *  stores `MainFrame_IsTouchPhone` (@0x6da7c `mov r0,#1`) into it, so the
 *  glyphs NEVER run in the shipped build and the child-0/1e set IS the live
 *  behaviour. The mode-2 arm @0x50a74-9c draws child 0x1e (touch; else 7) at
 *  (W, y+12) with anchor 0x21 (RIGHT|TOP) -> box [W-42..W]x[y+12..y+30].
 *  (The mode-1 arm also carries a bank-presence gate `ldrb [r0,#6] @0x5080c`
 *  the band plan cannot model from the port side — verifier: immaterial.)
 *  The old port plan's 0x1d frame at (CX,370) is the mode-0 arm @0x507d4,
 *  which drawGameBotUI never calls; it and the inverted touch gate are gone
 *  (move-back-means: no `GameFrame_drawGameBotUI @0x50cc8` calls
 *  `drawUIBack(X,Y,0)` — its only calls are mov r2,#1 @0x50d1c / #2 @0x50d2c).
 *  [P3-C23] the mode-0 arm's only caller is `GameFrame_drawGameSituation
 *  @0x50ac8` (see `ROP3_HUD_SITU`): a separate plan, never part of the band. */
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
  // MC_grpGetPixelFromRGB @0x91be0: #c7bdad packs to 0xc5f5 (expanded
  // #c6bead) and #2d2b27 to 0x2944 (expanded #292821).
  name: Object.freeze({ dxIcon: 4, dxText: 0x1e, dyAdd: 4, fill: rop3Css565('#c7bdad'), outline: rop3Css565('#2d2b27'), mode: 1 }), // (X,Y,3) arm: icon child 2 @0x50764-80, ItemData_getCharName @0x507a4 + ItemData_DrawOutlineText @0x507c8, pen (X+30, Y+4)
});

/** [p3-G2] `GameFrame_drawTitle @0x4f978` — the in-room map-title banner.
 *  State byte `_eventManager+0x41c` (the VM's `game.titleBannerStep`, armed 0
 *  by op62 / `GameFrame_loadTitleImg @0x4fbe0`, +1 per rendered frame, freed
 *  @0x4fa34-3c with `strb -1,[0x41c]`). Every state 0..20 tail-calls
 *  `DM_FillRectBlendingRGB @0x4f9f8 (0, 0, lcdH, level 3 @0x4f9ec, colour)`:
 *  colour 0x00000934 (literal @0x4fbd0) for states 0/20 (`cmp r3,#0 /
 *  cmpne #0x14000000 @0x4f9cc`), colour 0x00564c42 (literal @0x4fbd4) for the
 *  rest — a blend-3 (port 50/50 convention) screen-wide dim for the banner's
 *  21 frames. States 2..17 draw the banner sprite cell through
 *  `SP_drawSprite @0x8af58 @0x4fb18` — `s/SPR_TITLE` + `i/MGR_TITLE`
 *  (GameFrame_loadTitleImg @0x4fc04/@0x4fc38), anchor 0x12 centred at
 *  (CX, CY) ([sp,#4]=ldrsh[lcdG,#0x48] @0x4fb00, [sp,#8]=ldrsh[lcdG,#0x4a]
 *  @0x4fb08, [sp,#0xc]=0x12 @0x4fb0c), cell `[sl+0x40]++` per drawn frame
 *  (@0x4fb20-24). States 7..17 also draw the room-name title TWICE through
 *  `Map_drawMapTitle @0x74b34` (@0x4fb78 / @0x4fbac) at
 *  (CX, CY-1) (`ldrh [lcdG,#0x4a]; sub #1 @0x4fb70`), the second pass under
 *  `HF_SetAlpha @0x63f3c` at 30 %/80 %/50 % for states 7/8/17
 *  (@0x4fb44/0x4fb50/0x4fb88 — the VERIFIER correction: @0x63f3c is
 *  HF_SetAlpha, NOT a 50-frame timer). `[lcdG,#0x4a]` is CY
 *  (DM_Initialize @0x3f644-64 W/2->+0x48, H/2->+0x4a, W->+0x4c, H->+0x4e). */
export const ROP3_HUD_BANNER = Object.freeze({
  // GameFrame_loadTitleImg @0x4fbe0: SP_loadSpResS(_cSprTitle, "s/SPR_TITLESPR" @0x9ff08, "i/MGR_TITLESPR" @0x9ff18)
  // — a SEPARATE 9-child/16-action room-banner bank, never the title-screen
  // s/SPR_TITLE + i/MGR_TITLE pair (which stays on the title menu).
  record: 'i/MGR_TITLESPR',
  sprite: 's/SPR_TITLESPR',
  spriteKey: 'TITLESPR', // art bundle key (buildRoP3HostArt resolves B.sprite under this name)
  // GM_LoadImage(_imgTitleBack, "i/IMG_TITLEBACK" @0x9ff28) @0x4fc18.
  titleBack: 'i/IMG_TITLEBACK',
  dimColor: '#564c42',      // literal @0x4fbd0 (states 1..19)
  dimColorEdge: '#918a84',  // literal @0x4fbd4 (states 0 and 20: `cmp r3,#0 / cmpne #0x14<<24 / movne ip,r2` @0x4f9c8..@0x4f9dc keeps ip)
  dimLevel: 3, // mov lr,#3 @0x4f9ec: DM_FillRectBlendingRGB table MODE 3 = multiply (s*d/31 per 5-bit channel), exact via prim565
  firstDraw: 0, lastDraw: 20,   // fill gate: state <= 20 (@0x4f9a8-@0x4f9b0)
  spriteFirst: 2, spriteLast: 17, // @0x4fa10 `sub r2,r3,#2 / cmp #0xf / bls 0x4fadc`
  textFirst: 7, textLast: 17,   // @0x4fb2c `sub r2,r3,#7 / cmp #0xa / bhi skip`
  titleColor: '#ccc1a2',        // Map_drawMapTitle @0x74b34 executes bl HF_SetColor @0x74b70 with literal 0x00ccc1a2 @0x74ba8
  // ORIGINAL-BUG P3-S09-07: HF_SetAlpha @0x63f3c stores the raw byte (0x63f60
  // strb), so 30/80/50 are BYTES (30/255 ...), not percents — the original fade
  // is far dimmer than an intended 30 %/80 %/50 %. @0x4fb44/0x4fb50/0x4fb88 movs.
  // @0x4fb44 `moveq r0,#0x1e` / @0x4fb50 `moveq r0,#0x50` / @0x4fb88 `mov r0,#0x32`
  // feed HF_SetAlpha @0x63f3c, which stores the BYTE verbatim (@0x63f60);
  // HF_DrawPixel mixes in the 256 domain (@0x63fdc-@0x64124) — NOT percent.
  textAlphaByte: Object.freeze({ 7: 30, 8: 80, 17: 50 }),
  textAlpha255: Object.freeze({ 7: 30, 8: 80, 17: 50 }),
  textAlphaDefault255: 255,
  defaultTextColor: 0xccc1a2, // Map_drawMapTitle literal @0x74b6c -> HF_SetColor -> 565
  titleY: (CY) => CY - 1,   // ldrh [lcdG,#0x4a]; sub r1,r1,#1 @0x4fb60-74
  // GameFrame_drawTitle state 9..16 titleback call @0x4fa14-@0x4facc:
  // x = CX-0x65-((16-state)>>1) (@0x4fab0-@0x4fac0), y = CY-0x42 (@0x4fac4),
  // mode 0x10 (desc+0x14 @0x4fa54-60), scale 100/100 (@0x4fa4c/0x4fa8c),
  // blend 6 (desc+0x24 @0x4fa6c-70), alpha 0xff (desc+0x28 @0x4fa74-78),
  // anchor 9 (desc+0x30 @0x4fa84-88 -> GM_DrawEffect @0x4facc).
  titleBackX: (CX, step) => CX - 0x65 - ((16 - step) >> 1),
  titleBackY: (CY) => CY - 0x42,
  titleBackFirst: 9, titleBackLast: 16,
  titleBackBlend: 6,
  titleBackAlpha: 255,
  titleBackMode: 0x10,
});

// [p3-G2]
/**
 * Per-frame band plan — `GameFrame_drawGameBotUI @0x50cc8` is exactly
 * `drawUIBack(CX, y, 1)` + `drawUIBack(lcdW, y, 2)` with
 * y = lcdH - Gbm_getHeight(_cGUIImage, 0x16) (@0x50cf0-0x50cf4): the mode-1
 * mirrored 0x16 pair, children 0/1/2/3 at +7/+6/+6/+5, glyphs 0x17..0x1a on
 * the NON-touch arm only (@0x509e4-94 — the shipped build is touch,
 * MainFrame_Initialize @0x6e6ec stores IsTouchPhone()==1 @0x6da7c), and the
 * mode-2 right softkey 0x1e at (W, y+12) anchor 0x21 (@0x50a74-0x50aa0).
 * Gates, all native:
 *  - `dialogueOwner` (wait==='dialogue'): EventMgr_Render @0x4bfe4 owns the
 *    frame (bl Map_drawMap @0x4c294 + bl EventMgr_drawText @0x4c284 — NO
 *    GameFrame_Render, hence no drawGameBotUI at all) — hud-band-painted-
 *    during-dialogue: the band must never land over the dialogue sheet.
 *    move-back-means: `GameFrame_Render @0x51e10 bl 0x50cc8` is the only
 *    room-frame band caller and EventMgr frames replace it.
 *  - `selectPopupOpen`: isSelectPopup (@0x41a30 `bl @0x50cf8`) skips ONLY the
 *    mode-1 block (`bne 0x50d24 @0x50cf8-0x50d0c`); the mode-2 right softkey
 *    still paints through the tail `b 0x50710 @0x50d38`.
 *  - the (X,Y,3) name arm belongs to `GameFrame_Render @0x51e18-24
 *    drawUIBack(0, 7, 3)` behind `GameData_getCurUserIsHero @0x4c55c`
 *    (`cmp #0; bne exit`): icon child 2 at (4, 11), the char name at (30, 11)
 *    TOP-LEFT — move-back-means: the band-centred name at y=400 the old plan
 *    emitted exists at no native address (audit hud-band-wrong-arms).
 * `lcd` carries the LIVE display words (W/H/CX/CY) — band-gameover-bake-
 * reference-lcd: nothing here bakes 240/400; `barHeight` is the child-0x16
 * ART height (120x30 record IHDR; the native Gbm_getHeight reads the bank).
 * Ops: {kind:'gbmEffect', x, y, anchor, mode} mode-1 pair (mode word 0x10
 * plain / 8 H-mirror), {kind:'gbm', x, y, anchor}, {kind:'outlineText'}.
 */
export function describeHudBandDraw({
  decodedIG, charName = null, barHeight = null, frameWidth = null, touch = true,
  selectPopupOpen = false, dialogueOwner = false, eventOwner = false, curUserIsHero = false,
  lcd = ROP3_HUD_LCD,
} = {}) {
  // [p3-G2] EventMgr_Render @0x4bfe4 owns a dialogue frame: no GameFrame_Render, no band.
  if (dialogueOwner) return Object.freeze({ suppressed: true, reason: 'dialogue', ops: Object.freeze([]) });
  // [P3-S21-16] EventMgr_Render @0x4bfe4 has no GameFrame_drawGameBotUI call at
  // all: Map_drawMap + the event overlays/text/select/banner only. The band
  // (@0x50cc8) is reached from GameFrame_Render @0x51e10 and the select
  // renderer's own tail (@0x49434), so every other event-owned frame (op62
  // title/delay/yield/screenFx/popup/close-up) must draw no band.
  if (eventOwner) return Object.freeze({ suppressed: true, reason: 'event', ops: Object.freeze([]) });
  const band = hudBandRect(decodedIG);
  const h16 = Number.isInteger(barHeight) && barHeight > 0 ? barHeight : band.h; // Gbm_getHeight(_cGUIImage,0x16) — art/bank height
  const w16 = Number.isInteger(frameWidth) && frameWidth > 0 ? frameWidth : 120; // Gbm_getWidth(_cGUIImage,0x16) @0x50830 — staged child 0x16 is 120x30 (IHDR)
  const y = lcd.H - h16; // @0x50cf0-2c rsb y = lcdH - H16 (LIVE [lcdG,#0x4e])
  const gb = ROP3_HUD_GB;
  const ops = [];
  if (!selectPopupOpen) { // @0x50cf8/0x50d0c bl isSelectPopup; bne 0x50d24 — skips the mode-1 block only
    const half = h16 >> 1;
    ops.push(Object.freeze({ kind: 'gbmEffect', record: gb.record, child: gb.framePair, x: lcd.CX - (w16 >> 1), y: y + half, anchor: 0x12, mode: gb.framePassModes[0] })); // @0x508ac x=CX-(W16>>1), @0x508b0 mode word 0x10, @0x508e0 anchor 0x12
    ops.push(Object.freeze({ kind: 'gbmEffect', record: gb.record, child: gb.framePair, x: lcd.CX + (w16 >> 1), y: y + half, anchor: 0x12, mode: gb.framePassModes[1], mirror: true })); // @0x5091c x=CX+(W16>>1), @0x5093c mode word 8 = H-mirror
    ops.push(Object.freeze({ kind: 'gbm', record: gb.record, child: gb.child0.child, x: lcd.CX + gb.child0.dx, y: y + gb.child0.dy, anchor: 9 })); // @0x5097c-88 child 0 (CX-66, y+7)
    for (const b of gb.buttons) {
      ops.push(Object.freeze({ kind: 'gbm', record: gb.record, child: b.child, x: lcd.CX + b.dx, y: y + b.dy, anchor: 9 }));
    }
    if (!touch) { // @0x509e4-94: _isTouchPhone != 0 -> bne 0x507cc — the glyph arm NEVER runs on the touch build
      for (const s of gb.softkeysNonTouch) {
        ops.push(Object.freeze({ kind: 'gbm', record: gb.record, child: s.child, x: lcd.CX + s.dx, y: y + gb.glyphDy, anchor: 9 }));
      }
    }
    // (X,Y,3) name arm — GameFrame_Render @0x51e24, gated by getCurUserIsHero @0x4c55c
    if (!curUserIsHero && typeof charName === 'string') {
      // GameFrame_drawUIBack @0x50764-80: GOT+0x210 -> _cQMImage, i.e.
      // i/MGR_QUICK child 2 — NOT the HUD strip's i/MGR_GUI bank.
      ops.push(Object.freeze({ kind: 'gbm', record: 'i/MGR_QUICK', child: 2, x: 0 + gb.name.dxIcon, y: 7 + gb.name.dyAdd, anchor: 9, nameArm: true })); // @0x50764-80
      ops.push(Object.freeze({
        kind: 'outlineText', x: 0 + gb.name.dxText, y: 7 + gb.name.dyAdd, text: charName,
        fill: rop3Css565(gb.name.fill), outline: rop3Css565(gb.name.outline), mode: gb.name.mode,
        cite: 'GameFrame_drawUIBack(0,7,3) @0x50760: @0x507a4 getCharName + @0x507c8 DrawOutlineText, gate @0x4c55c',
      }));
    }
  }
  // [p3-G2] mode-2 arm @0x50a70-0x50aa0 — NOT gated by isSelectPopup (tail b @0x50d38)
  ops.push(Object.freeze({ kind: 'gbm', record: gb.record, child: touch ? gb.rightTouch : gb.rightNormal, x: lcd.W, y: y + 12, anchor: gb.rightAnchor })); // @0x50a8c r3=y+12, @0x50a74 ip=0x21 -> box [W-42..W]x[y+12..y+30]
  return Object.freeze({ suppressed: false, mode1Suppressed: selectPopupOpen === true, band, ops: Object.freeze(ops), lcd: Object.freeze({ W: lcd.W, H: lcd.H, CX: lcd.CX, CY: lcd.CY }) });
}

/**
 * Execute a `describeHudBandDraw` plan on the live display context.
 * (`GameFrame_drawGameBotUI` @0x50cc8 host side: the frame-loop caller OWNs
 * when this runs — every room repaint — while this module owns HOW each op
 * lands.) `art` = { banks: { 'i/MGR_GUI': [canvas...] }, font: { font, layout,
 * drawPage } | null }. gbm ops index the staged record children in manifest
 * order (the pack convention, same as the minigame banks); an op whose child
 * the staged record does not carry is recorded in `missing` (named
 * `record[child]`, e.g. `i/MGR_GUI[29]`) and SKIPPED — never remapped, never
 * invented — so the audit reports exactly which native art is absent while
 * the resolvable ops still paint their real pixels. A missing RECORD itself
 * throws (fail closed, like every other pack surface). outlineText ops paint
 * through the bundle font when present, else join `missing` as `font`.
 * gbmEffect ops run the native GM_DrawEffect pair: desc+0x14 mode word 0x10
 * plain / 8 H-mirror (the 0x16 band halves @0x508b0/@0x5093c), anchor word
 * desc+0x30 applied through applyAnchor. Returns { suppressed, painted,
 * images, missing }.
 */
export function paintRoP3HudBand(ctx2d, plan, art = {}) {
  if (!plan || plan.suppressed) return { suppressed: true, painted: 0, images: [], missing: [] };
  if (!ctx2d || typeof ctx2d.drawImage !== 'function') {
    throw new TypeError('rop3 hud paint: a 2D context is required');
  }
  const banks = art?.banks ?? art ?? {};
  const gm = banks[ROP3_HUD_GB.record];
  if (!gm) throw new Error(`rop3 hud paint: ${ROP3_HUD_GB.record} missing (fail closed)`);
  const list = Array.isArray(gm) ? gm : [gm];
  const missing = [];
  const images = [];
  let painted = 0;
  const lcdW = plan.lcd?.W ?? 240;
  for (const op of plan.ops ?? []) {
    if (op.kind === 'gbm' || op.kind === 'gbmEffect') {
      const record = op.record ?? ROP3_HUD_GB.record;
      const raw = record === ROP3_HUD_GB.record ? list : banks[record];
      const bank = Array.isArray(raw) ? raw : (raw ? [raw] : null);
      const img = bank ? (bank[op.child] ?? null) : null;
      if (!img) {
        missing.push(`${record}[${op.child}]`);
        continue;
      }
      const [left, top] = applyAnchor(op.x, op.y, img.width, img.height, op.anchor ?? 9);
      const rx = Math.round(left);
      const ry = Math.round(top);
      ctx2d.globalAlpha = 1;
      if (op.mirror === true || (op.kind === 'gbmEffect' && (op.mode ?? 0x10) === 8)) {
        // GM_DrawEffect mode word 8 = H-mirror (pass2 @0x5093c str #8,[sp,#0x14])
        ctx2d.save();
        ctx2d.translate(rx + img.width, ry);
        ctx2d.scale(-1, 1);
        ctx2d.drawImage(img, 0, 0);
        ctx2d.restore();
      } else {
        ctx2d.drawImage(img, rx, ry);
      }
      painted += 1;
      images.push({ record: op.record, child: op.child, x: rx, y: ry, w: img.width, h: img.height, anchor: op.anchor ?? 9, mode: op.mode ?? null, mirror: op.mirror === true });
    } else if (op.kind === 'outlineText') {
      const font = art?.font ?? null;
      if (!font?.font || typeof font.layout !== 'function' || typeof font.drawPage !== 'function') {
        missing.push('font');
        continue;
      }
      const fillPen = rop3Css565(op.fill);
      const lineOf = (rgb) => font.layout(String(op.text ?? ''), { font: font.font, width: lcdW, maxLines: 1, defaultColor: rgb })?.pages?.[0]?.lines?.[0];
      const line = lineOf(fillPen);
      if (!line) { missing.push('font:empty-line'); continue; }
      // [p3-G2] the (X,Y,3) arm draws TOP-LEFT at (30, 11) — @0x507b0 add r1,r6,#0x1e
      // with r6=X=0; the old band-centred placement (off = (240-w)/2) existed at no
      // native address (move-back-means: @0x50760-0x507c8 uses no width halving).
      // ItemData_DrawOutlineText @0x6a200 mode1 -> HF_DrawItemTextOutlineH2
      // @0x6522c: the outline word covers the full 3x3 neighbourhood of every
      // glyph pixel (@0x658d8-@0x65944), then the fill pen lands (@0x65954).
      // Quantize outline pen through rop3Css565 (native RGB565 0x2944 -> #292821).
      if (typeof op.outline === 'string' && op.outline.length > 0) {
        const outlinePen = rop3Css565(op.outline);
        const ol = lineOf(outlinePen);
        // HF_DrawTextOutlineH2 @0x6522c: for each glyph in line, draw its 3x3 outline
        // then its fill (@0x65bd0-@0x65c9c). A subsequent glyph outline can overwrite
        // the fill pen of an earlier glyph (S06-06).
        if (ol && Array.isArray(line.items) && line.items.length > 0) {
          for (let i = 0; i < line.items.length; i += 1) {
            const oit = ol.items?.[i];
            if (oit) {
              const one = { ...ol, items: [oit], lineIndex: 0 };
              for (let dy = -1; dy <= 1; dy += 1) {
                for (let dx = -1; dx <= 1; dx += 1) {
                  font.drawPage(ctx2d, font.font, { lines: [one] }, op.x + dx, op.y + dy, {});
                }
              }
            }
            font.drawPage(ctx2d, font.font, { lines: [{ ...line, items: [line.items[i]], lineIndex: 0 }] }, op.x, op.y, {});
          }
        } else if (ol) {
          for (let dy = -1; dy <= 1; dy += 1) {
            for (let dx = -1; dx <= 1; dx += 1) {
              font.drawPage(ctx2d, font.font, { lines: [{ ...ol, lineIndex: 0 }] }, op.x + dx, op.y + dy, {});
            }
          }
          font.drawPage(ctx2d, font.font, { lines: [{ ...line, lineIndex: 0 }] }, op.x, op.y, {});
        } else {
          font.drawPage(ctx2d, font.font, { lines: [{ ...line, lineIndex: 0 }] }, op.x, op.y, {});
        }
      } else {
        font.drawPage(ctx2d, font.font, { lines: [{ ...line, lineIndex: 0 }] }, op.x, op.y, {});
      }
      painted += 1;
    } else {
      missing.push(`op:${op.kind ?? 'unknown'}`);
    }
  }
  return {
    suppressed: false, painted, images: Object.freeze(images), missing: Object.freeze(missing),
    band: plan.band ?? null,
  };
}

/** [P3-C23] `GameFrame_drawGameSituation @0x50ac8` (GameFrame_Render @0x51e14,
 *  right after drawGameBotUI @0x51e10) -> `GameFrame_drawUIBack(x, y, 0)`, the
 *  mode-0 arm @0x507d4 (its only caller). The slide unit is the width of
 *  child 6 even on the touch build (read BEFORE the [gf+7] gate). */
export const ROP3_HUD_SITU = Object.freeze({
  record: 'i/MGR_GUI',
  unitChild: 6,      // Gbm_getWidth(_cGUIImage, 6): mov r1,#6 @0x50ae4, bl @0x50ae8 (42 px, IHDR)
  childTouch: 0x1d,  // movne r1,#0x1d @0x507f8: _isTouchPhone (GOT+0xc8c -> 0xb3357) != 0 — MainFrame_IsTouchPhone @0x6da7c = mov r0,#1
  childKeypad: 6,    // moveq r1,#6 @0x507fc
  divisor: 9,        // smull by 0x38e38e39 (@0x50b5c) @0x50b14 + rsb r0,r0,r1,asr #1 @0x50b20: W/9 toward zero
  slideFrames: 9,    // GameFrame_setSituDraw mov r3,#9 @0x50374 / movne @0x5038c
  dy: -0x12,         // ldrh r1,[_lcdG,#0x4e] @0x50b2c; sub r1,r1,#0x12 @0x50b38
  anchor: 9,         // mov ip,#9 @0x507d8 -> str ip,[sp] @0x50800 (TOP|LEFT)
});

/** One frame of the situation strip: `mode`/`count` are the VM's [gf+7]/[gf+8]
 *  (RoP3GameSession.situView()), `unitWidth` the LIVE width of i/MGR_GUI[6].
 *  mode 0 draws nothing (`ldrb r3,[r5,#7]; cmp #0; bne` @0x50aec-@0x50afc).
 *  x = s16(-(count * (W/9))) (@0x50b1c-@0x50b40), y = s16(lcdH - 0x12). */
export function describeHudSituationDraw({ mode = 0, count = 0, unitWidth, touch = true, lcd = ROP3_HUD_LCD } = {}) {
  if (!Number.isInteger(mode) || mode === 0) return Object.freeze([]);
  if (!Number.isInteger(unitWidth) || unitWidth <= 0) {
    throw new RangeError(`rop3 hud: the situation slide needs the LIVE width of i/MGR_GUI[6], got ${String(unitWidth)}`);
  }
  if (!Number.isInteger(lcd?.H)) throw new RangeError(`rop3 hud: the situation strip needs the LIVE lcd height, got ${String(lcd?.H)}`);
  const S = ROP3_HUD_SITU;
  const step = Math.trunc(((unitWidth << 16) >> 16) / S.divisor);
  const x = ((-((count & 0xff) * step)) << 16) >> 16; // the s16 shift also turns -0 into +0
  const y = (((lcd.H & 0xffff) + S.dy) << 16) >> 16;
  return Object.freeze([Object.freeze({
    kind: 'gbm', record: S.record, child: touch ? S.childTouch : S.childKeypad, x, y, anchor: S.anchor,
    cite: 'GameFrame_drawGameSituation @0x50ac8 -> drawUIBack mode 0 @0x507d4 -> Gbm_DrawGbmImg @0x50804',
  })]);
}

/**
 * [p3-G2] `GameFrame_drawTitle @0x4f978` — the in-room map-title banner plan
 * for one frame. The native runs from the room-frame tail
 * (`GameFrame_Render @0x51e40-54`: skip when `[em+0x41c] bit 7` set
 * (`tst #0x80; bne`), else `bl 0x4f794` + tail `b 0x4f978`). `step` is the
 * state byte [0x41c] (the VM's `game.titleBannerStep`): -1 (or any negative)
 * = inactive -> no ops; 0..20 = the blend-3 screen-wide dim; 2..17 = the
 * centred `i/MGR_TITLE` cell at (CX, CY); 7..17 = the room title centred at
 * (CX, CY-1) with the raw 30/80/50 byte-alpha arms at states 7/8/17 (HF_SetAlpha
 * @0x63f3c, verifier-corrected — NOT a timer). Free at state > 20
 * (@0x4f9b0 `cmp #0x14` / @0x4fa34-3c `bl 0x4f93c; strb -1,[0x41c]`).
 */
export function describeHudTitleBannerDraw({ step = -1, roomTitle = null, lcd = ROP3_HUD_LCD, floor = 0, cell = 0 } = {}) {
  const B = ROP3_HUD_BANNER;
  if (!Number.isInteger(step) || step < B.firstDraw || step > B.lastDraw) return Object.freeze([]);
  const ops = [];
  ops.push(Object.freeze({
    kind: 'fillBlend', x: 0, y: 0, w: lcd.W, h: lcd.H,
    color: (step === 0 || step === 20) ? B.dimColorEdge : B.dimColor,
    mode: B.dimLevel,
    cite: 'GameFrame_drawTitle DM_FillRectBlendingRGB @0x4f9f8 (literals @0x4fbd0/@0x4fbd4, level 3 @0x4f9ec)',
  }));
  if (step >= B.spriteFirst && step <= B.spriteLast) {
    // GameFrame_loadTitleImg @0x4fc44-58 stores _iMnMapFloor*2 in _cSprTitle+0x41d;
    // drawTitle @0x4f9ac re-reads it and adds 1 without storing back when
    // state > 6, SP_drawSprite(r0=spr+8, r1=spr, r2=action, r3=0) @0x4fb18.
    // The cell is the sprite struct's sequential frame word (+0x40), drawn
    // then post-incremented (@0x4faf0/@0x4fb24).
    const action = 2 * (floor | 0) + (step > 6 ? 1 : 0);
    ops.push(Object.freeze({
      kind: 'sprite', sprite: B.spriteKey, action, dir: 0, cell: cell | 0, step,
      x: lcd.CX, y: lcd.CY, flags: 0x12,
      cite: 'SP_drawSprite @0x8af58 @0x4fb18 centred (CX,CY) anchor 0x12; action 2*floor + (state>6) @0x4f9ac; cell [sl+0x40]++ @0x4fb24',
    }));
  }
  if (step >= B.textFirst && step <= B.textLast && typeof roomTitle === 'string' && roomTitle.length > 0) {
    ops.push(Object.freeze({
      kind: 'centerText', x: lcd.CX, y: B.titleY(lcd.CY), text: roomTitle,
      // Map_drawMapTitle @0x74b6c literal 0xccc1a2 -> HF_SetColor @0x63974 ->
      // MC_grpGetPixelFromRGB @0x91be0 packs it to 565 (expanded #cec3a5).
      color: rop3Css565(B.defaultTextColor),
      // HF_DrawPixel's non-opaque arm mixes the RAW R/G/B bytes, not the
      // expanded pen (#ccc1a2 -> 204/193/162) over a 255-a destination
      // coefficient (@0x640c4-@0x64124); keep the raw colour for that arm.
      rawColor: '#ccc1a2',
      // states 7/8/17 call HF_SetAlpha(30/80/50); every other text state
      // keeps the default 255 (HF_SetAlpha stores the byte @0x63f60).
      alphaByte: B.textAlphaByte[step] ?? B.textAlphaDefault255 ?? 255,
      alpha255: B.textAlpha255[step] ?? B.textAlphaDefault255 ?? 255,
      cite: 'Map_drawMapTitle @0x74b34 @0x4fb78/@0x4fbac (CX, CY-1), HF_SetAlpha @0x63f3c',
    }));
  }
  if (step >= B.titleBackFirst && step <= B.titleBackLast) {
    ops.push(Object.freeze({
      kind: 'titleBack', record: B.titleBack, child: 0,
      x: B.titleBackX(lcd.CX, step), y: B.titleBackY(lcd.CY), anchor: 9,
      // @0x4fa6c mov r2,#6 -> str r2,[sp,#0x24]: descriptor+0x24 is the
      // BLEND SLOT 6, not 0; +0x14 flip 0x10, +0x28 alpha 0xff, +0x30
      // anchor 9 (@0x4fa84-88). GM_DrawEffect @0x5bfd0 -> the 565 blending
      // leaf reads DM_SetBlendingTable565 mode 6.
      blend: 6, flip: 0x10, alpha255: 0xff,
      cite: 'GameFrame_drawTitle GM_DrawEffect @0x4facc: desc+0x14 mode 0x10, +0x1c/+0x20 100, +0x24 blend 6 @0x4fa6c-70, +0x28 alpha 0xff, +0x30 anchor 9',
    }));
  }
  return Object.freeze(ops);
}

/** Sequential banner-cell state (`GameFrame_drawTitle`'s `_cSprTitle+0x40`).
 *  Native: SP_loadSpResS zeroes the word when a banner loads
 *  (@0x4fc44-58/GameFrame_loadTitleImg @0x4fbe0, armed at state 0), then states
 *  2..17 draw the word and store back the cell SP_drawSprite RETURNED + 1
 *  (@0x4faf0 ldrsb / @0x4fb18 bl / @0x4fb20 add #1 / @0x4fb24 strb), i.e.
 *  ONE advance per rendered native frame. The host repaints the same VM step
 *  more than once (rAF paints between 50 ms VM frames); those repaints must
 *  show the cell that frame already drew, not advance again.
 *  `step` is the live `game.titleBannerStep` (-1 = no banner). */
export function createRoP3TitleBannerCellState() {
  return { step: -1, next: 0, drawn: 0 };
}

/** The cell a repaint of `step` must draw: the same step keeps the cell its
 *  first paint used; a NEW step draws the stored sequential word. State 0
 *  (banner load) always starts at cell 0. */
export function rop3TitleBannerDrawCell(state, step) {
  if (!Number.isInteger(step) || step < 0) return 0;
  if (step === state.step) return state.drawn;
  return step === 0 ? 0 : state.next;
}

/** Commit a painted banner frame. `drawnCell` is the cell SP_drawSprite
 *  actually drew (the painter's clamped return); the next native frame draws
 *  its +1 (`add r0,r0,#1` @0x4fb20, u8 store @0x4fb24). Same-step repaints do
 *  not advance. A new banner is signalled by state 0 (loadTitleImg reset). */
export function commitRoP3TitleBannerCell(state, step, drawnCell) {
  if (!Number.isInteger(step) || step < 0) {
    state.step = -1; state.next = 0; state.drawn = 0;
    return state;
  }
  if (step === state.step) return state;
  const B = ROP3_HUD_BANNER;
  if (step === 0) { state.next = 0; state.drawn = 0; state.step = 0; return state; }
  const drawn = Number.isInteger(drawnCell) && drawnCell >= 0 ? drawnCell & 0xff : 0;
  state.drawn = drawn;
  if (step >= B.spriteFirst && step <= B.spriteLast) state.next = (drawn + 1) & 0xff;
  state.step = step;
  return state;
}

/** [p3-G2] Execute a banner plan: the blend-3 dim (50/50 convention), the
 *  centred `i/MGR_TITLE` cell (manifest-order child; a child the staged
 *  record lacks is named in `missing`, a missing RECORD fails closed) and the
 *  room title through the bundle font, centred on x at (CX, CY-1). Returns
 *  { painted, images, missing }. */
export function paintRoP3HudTitleBanner(ctx2d, ops, art = {}) {
  const fb = rop3AsFb565(ctx2d);
  const banks = art?.banks ?? art ?? {};
  const missing = [];
  const images = [];
  let painted = 0;
  for (const op of ops ?? []) {
    if (op.kind === 'fillBlend') {
      // DM_FillRectBlendingRGB @0x38fb0 mode 3 over pack 3's blend table.
      dmFillRectBlendingRGB3(fb, op.x, op.y, op.w, op.h, op.mode ?? 3, op.color);
      painted += 1;
      images.push({ kind: 'fillBlend', w: op.w, h: op.h });
    } else if (op.kind === 'gbmEffect') {
      const bank = banks[op.record];
      if (!bank) { missing.push(op.record); continue; } // fail closed BY NAME
      const list = Array.isArray(bank) ? bank : [bank];
      const img = list[op.child] ?? null;
      if (!img) { missing.push(`${op.record}[${op.child}]`); continue; }
      const [left, top] = applyAnchor(op.x, op.y, img.width, img.height, op.anchor ?? 0x12);
      if (typeof ctx2d?.drawImage === 'function') {
        ctx2d.globalAlpha = 1;
        ctx2d.drawImage(img, Math.round(left), Math.round(top));
      }
      painted += 1;
      images.push({ record: op.record, child: op.child, x: Math.round(left), y: Math.round(top), w: img.width, h: img.height });
    } else if (op.kind === 'sprite') {
      // SP_drawSprite @0x8af58: the requested action/cell through the shared
      // sprite renderer (no first-frame substitution — the native draws the
      // empty cell 0 and just advances the sequential counter).
      const rec = art?.sprites?.[op.sprite] ?? null;
      const spriteImages = art?.spriteImages?.[op.sprite] ?? null;
      if (!rec || !Array.isArray(spriteImages) || spriteImages.length === 0) {
        const legacyBank = banks?.['i/MGR_TITLE'];
        const fallbackImg = Array.isArray(legacyBank) ? legacyBank[op.step ?? op.cell ?? 0] : null;
        if (fallbackImg) {
          const [left, top] = applyAnchor(op.x, op.y, fallbackImg.width, fallbackImg.height, 0x12);
          if (typeof ctx2d?.drawImage === 'function') {
            ctx2d.globalAlpha = 1;
            ctx2d.drawImage(fallbackImg, Math.round(left), Math.round(top));
          }
          painted += 1;
          images.push({ record: 'i/MGR_TITLE', child: op.step ?? 0, x: Math.round(left), y: Math.round(top), w: fallbackImg.width, h: fallbackImg.height });
          continue;
        }
        missing.push(`sprite:${op.sprite}`);
        continue;
      }
      // SP_drawSprite returns the cell it drew: a negative request or one past
      // the action's max frame draws cell 0 (@0x8afc4-@0x8aff4); the caller
      // then stores return+1 back into the sequential word (@0x4fb20-24).
      const maxFrame = getMaxFrame3(rec, op.action, op.dir ?? 0);
      const drawnCell = titleDrawnCell(op.cell, maxFrame);
      paintRoP3TitlePlan(ctx2d, { kind: 'rop3-title', draws: [{ ...op, cell: drawnCell }] }, {
        sprites: { [op.sprite]: rec }, spriteImages: { [op.sprite]: spriteImages },
      });
      painted += 1;
      images.push({ kind: 'sprite', sprite: op.sprite, action: op.action, cell: op.cell, drawnCell, x: op.x, y: op.y });
    } else if (op.kind === 'titleBack') {
      const bank = banks[op.record];
      if (!bank) { missing.push(op.record); continue; }
      const list = Array.isArray(bank) ? bank : [bank];
      const img = list[op.child] ?? null;
      if (!img) { missing.push(`${op.record}[${op.child}]`); continue; }
      const [left, top] = applyAnchor(op.x, op.y, img.width, img.height, op.anchor ?? 9);
      // GM_DrawEffect descriptor blend slot 6 (@0x4fa6c-70) with alpha 0xff:
      // the pack-3 565 blending leaf (DM_SetBlendingTable565 mode 6) over the
      // already-painted frame, NOT a source-over canvas blit.
      let via = 'exact';
      try {
        const res = paintWidePartOp(ctx2d, {
          op: 'drawEffect', child: `${op.record}[${op.child}]`, left: Math.round(left), top: Math.round(top),
          boxW: img.width, boxH: img.height, mode: op.flip ?? 0x10, scale: op.blend ?? 6,
          alpha255: op.alpha255 ?? 0xff, angle: 0,
          effectParams: { arg4: 100, arg5: 100, arg6: 0, arg7: op.alpha255 ?? 0xff },
          leaf565: ROP3_LEAF565,
        }, img);
        via = res.fallback ? `fallback:${res.fallback}` : 'exact';
      } catch {
        // A recorder context without pixel access documents the source-over
        // approximation; the production canvas always takes the exact leaf.
        ctx2d.globalAlpha = 1;
        ctx2d.drawImage(img, Math.round(left), Math.round(top));
        via = 'fallback:no-pixels';
      }
      painted += 1;
      images.push({ kind: 'titleBack', record: op.record, child: op.child, x: Math.round(left), y: Math.round(top), w: img.width, h: img.height, blend: op.blend ?? 6, via });
    } else if (op.kind === 'centerText') {
      const font = art?.font ?? null;
      if (!font?.font || typeof font.layout !== 'function') {
        missing.push('font');
        continue;
      }
      const titleColor = op.rawColor ?? ROP3_HUD_BANNER.titleColor ?? '#ccc1a2';
      const laid = font.layout(String(op.text ?? ''), { font: font.font, width: 240, maxLines: 1, defaultColor: titleColor });
      const line = laid?.pages?.[0]?.lines?.[0];
      if (!line) { missing.push('font:empty-line'); continue; }
      // Map_drawMapTitle centres the string on x (@0x74b94 -> @0x6a3d4 draw-centre helper)
      // Map_drawMapTitle @0x74b34 executes bl HF_SetColor @0x74b70 with literal 0x00ccc1a2 @0x74ba8
      // ORIGINAL-BUG P3-S09-07: the native byte domain (HF_SetAlpha @0x63f3c ->
      // HF_DrawPixel @0x63f78 RGB565 blend); raw 30/80/50 is blended with integer
      // RGB565 arithmetic against 255-a, not Canvas float alpha.
      const alpha = op.alpha255 ?? op.alphaByte ?? 255;
      rop3DrawBlendText565(fb, font, { lines: [{ ...line, lineIndex: 0 }] }, op.x - Math.round(line.width / 2), op.y, titleColor, alpha);
      painted += 1;
    } else {
      missing.push(`op:${op.kind ?? 'unknown'}`);
    }
  }
  return { painted, images: Object.freeze(images), missing: Object.freeze(missing) };
}

/** The six-zone HUD table expressed as the {char, act, key} labels the brief
 *  pins — derived from the act map above (data, not prose). */
export const ROP3_HUD_SOFTKEY_LABELS = Object.freeze([
  Object.freeze({ char: '1', act: 15000, key: 0x31, opens: 'char-reset' }),
  Object.freeze({ char: '3', act: 15001, key: 0x33, opens: 'QuickMenu' }),
  Object.freeze({ char: '7', act: 15002, key: 0x37, opens: 'MissionMenu' }),
  Object.freeze({ char: '9', act: 15003, key: 0x39, opens: 'MiniMap' }),
  Object.freeze({ char: 'menu', act: 15005, key: -16, opens: 'GameMenu' }),
  Object.freeze({ char: '*', act: 15006, key: 0x2a, opens: 'situation' }),
]);

/* ======================= chapter clock strip (@0x51e30) =================== */

/** The room-frame MM:SS:CC strip the poll at `bl @0x51e30` (@0x51430 paint
 *  block, bank i/MGR_TIMER rec 110) — the seam the app's room-repaint loop
 *  and the minigame PLAY frame share (the @0x7dff4 tail polls with arg 1,
 *  which suppresses only alarm/expiry, never the paint). The READER owns
 *  effect-vs-state: `game.rTimerOn` points the strip at the R cell, the
 *  chapter cell paints only armed + style != 0 (@0x5131c), and the plan's
 *  x anchors come off the LIVE `lcd` halves (_lcdG+0x48) + `lcd.dpy`
 *  (Map_getDPY @0x72408) — nothing baked. `wait` carries the native
 *  frame-owner suppression (dialogue/select/popup -> EventMgr owns the
 *  frame, no strip). Returns the positioned op list from
 *  `planRoP3TimerHud` (see `src/render/rop3/timerhud.js` for every word). */
export function describeChapterClock(game, lcd, wait = null, frame = null) {
  const read = frame && !ROP3_TIMER_HUD.suppressedWaits.includes(wait)
    ? frame
    : rop3ClockStripRead(game, wait);
  return planRoP3TimerHud({ ...read, lcd });
}

/** Execute a `describeChapterClock` plan (plate blit pair + the 8 cropped
 *  strip cells) on the frame context; `assets.banks['i/MGR_TIMER']` carries
 *  the served children in manifest order. A missing child is reported by
 *  NAME in the audit and skipped; a missing record fails closed.
 *  Native draw order: the plate pair lands first (@0x514e8/@0x5154c), the
 *  digits on top (@0x51754..@0x51c2c) — after the room/sprites, under the
 *  dialogue glyphs and menus, exactly where GameFrame_Render puts the poll. */
export function paintChapterClock(ctx, plan, assets = {}) {
  return paintRoP3TimerHud(ctx, plan, assets);
}

export { ACT_BASE };
