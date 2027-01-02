// @ts-check
/* GAME-PACK 3 (RoP3) in-game HUD band — `GameFrame_drawUIBack` @0x50710 /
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
  dmFillRectBlendingRGB3, rop3Css565, ROP3_LEAF565, rop3AsFb565, rop3DrawBlendText565, paintWidePartOp,
} from './prim565.js';
import { hasFbBlit, blitRop3Image } from './rop3-draw.js';
import { ACT_BASE } from '../../domain/data/touch-layout.js';
import { applyAnchor } from '../../../../platform/primitives/anchors.js';
import { planRoP3TimerHud, paintRoP3TimerHud, ROP3_TIMER_HUD } from './timer-hud.js';
import { rop3ClockStripRead } from '../../domain/clock-strip.js';
import { paintRoP3TitlePlan, titleDrawnCell } from './title.js';
import { getMaxFrame3 } from './sprite.js';
import {
  ROP3_HUD_LCD,
  ROP3_HUD_PAGE,
  ROP3_HUD_ACT_TO_KEY,
  ROP3_HUD_KEY_SEMANTICS,
  ROP3_HUD_LEGACY_SOFTKEYS,
  ROP3_HUD_GB,
  ROP3_HUD_BANNER,
  ROP3_HUD_SITU,
  ROP3_HUD_SOFTKEY_LABELS,
  rop3SkipZone,
} from '../../domain/data/hud-descriptor.js';
import { applyRoP3Patch } from '../../domain/patches/policy.js';

const rop3Change255Alpha = (/** @type {any} */ p) => Math.trunc((p * 255) / 100);

function hudCenterTextAlpha(/** @type {any} */ op, /** @type {any} */ art, /** @type {any} */ opts) {
  const policy = opts?.policy ?? art?.policy ?? op?.policy ?? null;
  const raw = op.alphaByte ?? op.alpha255 ?? 255;
  if (raw === 255) return 255;
  const already = op.alphaByte !== undefined && op.alpha255 !== undefined && op.alpha255 !== op.alphaByte;
  if (already) return op.alpha255;
  return applyRoP3Patch(policy, 'ROP3-B31', 'hud:hfSetAlphaScale', { alpha: raw }) ? rop3Change255Alpha(raw) : raw;
}

/* _lcdG metrics (DM_Initialize @0x3f5e0): 240x400, CX/CY = 120/200. */
/* The T_D_IG page id the HUD band lives on (page 0 — `GameFrame_SetElementFunc`
 *  @0x50470 `stuInitWithResource("td/T_D_IG")` + `stuSetPage(0)` @0x50480). */
/* `GameFrame_checkTouchPoint` @0x4f808 act -> synthetic key (acts 15000..15006,
 *  index = act - 15000, `cmp r0,#6`; act 15004 inert @0x4f864). */
/* `GameFrame_KeyProc` @0x50ed8 — synthetic key semantics: 0x31 GameData_initUseChar
 *  @0x5112c, 0x33 QuickMenu_OnMsgOpen @0x5111c, 0x37 MissionMenu_OnMsgOpen @0x510f4,
 *  0x39 MiniMap_OnMsgOpen @0x51148, -16 GameMenu_OnMsgOpen @0x511bc, 0x2a situation. */
/* ERRATA §4 — dead `MainFrame_checkPointSoftKey @0x6df20` (0x2a/0x23, 0 refs;
 *  mutual exclusion is by td/ blob lifetime via `stuRelease @0x90198`). */
export {
  ROP3_HUD_LCD,
  ROP3_HUD_PAGE,
  ROP3_HUD_ACT_TO_KEY,
  ROP3_HUD_KEY_SEMANTICS,
  ROP3_HUD_LEGACY_SOFTKEYS,
};

/** Build the HUD zone map straight off a DECODED `td/T_D_IG` resource
 *  (page 0) — every rect is bank data, never a literal. Returns
 *  [{act, key, x1,y1,x2,y2 (absolute, half-open hit)}] in bank order. */
export function hudZoneMap(/** @type {any} */ decodedIG) {
  const page = decodedIG?.pages?.[ROP3_HUD_PAGE];
  if (!page) throw new RangeError('rop3 hud: decoded T_D_IG has no page 0');
  return page.zones.map((/** @type {any} */ z) => Object.freeze({
    act: z.act,
    key: Object.prototype.hasOwnProperty.call(ROP3_HUD_ACT_TO_KEY, z.act) ? (/** @type {any} */ (ROP3_HUD_ACT_TO_KEY))[z.act] : null,
    x1: z.absX1, y1: z.absY1, x2: z.absX2, y2: z.absY2,
  }));
}

/* ================================ the draw plan =========================== */

/** The band's vertical extent, derived from the BANK: the four centre zones
 *  start at y=370 and the side softkeys at y=374, all run to 400 — so
 *  bandTop = min(zone.absY1) over page 0. No magic number. */
export function hudBandRect(/** @type {any} */ decodedIG) {
  const zones = hudZoneMap(decodedIG);
  const top = Math.min(...zones.map((/** @type {any} */ z) => z.y1));
  const bottom = Math.max(...zones.map((/** @type {any} */ z) => z.y2));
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
 *  @0x50ac8` (see `ROP3_HUD_SITU`): a separate plan, never part of the band.
 *  Canonical constants live in `src/packs/rop3/domain/data/hud-descriptor.js`:
 *  rightAnchor 0x21 (@0x50a74), child 0 @0x50988, buttons 1/2/3 (@0x50998/@0x50990,
 *  @0x509b8, @0x509cc/@0x509d8), non-touch glyphDy 0x10 (@0x509fc/@0x509f4),
 *  name arm (icon child 2 @0x50764-80, ItemData_getCharName @0x507a4 +
 *  ItemData_DrawOutlineText @0x507c8, HF_SetColor @0x63974 -> MC_grpGetPixelFromRGB
 *  @0x91be0: #c7bdad -> #c6bead, #2d2b27 -> #292821). */
export { ROP3_HUD_GB };

/* [p3-G2] `GameFrame_drawTitle @0x4f978` — the in-room map-title banner.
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
 *  (DM_Initialize @0x3f644-64 W/2->+0x48, H/2->+0x4a, W->+0x4c, H->+0x4e).
 *  Canonical constants live in `src/packs/rop3/domain/data/hud-descriptor.js`:
 *  GameFrame_loadTitleImg @0x4fbe0 ("s/SPR_TITLESPR" @0x9ff08, "i/MGR_TITLESPR"
 *  @0x9ff18, "i/IMG_TITLEBACK" @0x9ff28 @0x4fc18); dimColor @0x4fbd0/@0x4fbd4
 *  (@0x4f9c8..@0x4f9dc, mode 3 @0x4f9ec); gates @0x4f9a8-@0x4f9b0, @0x4fa10,
 *  @0x4fb2c; Map_drawMapTitle @0x74b34 HF_SetColor @0x74b70 literal @0x74ba8 /
 *  @0x74b6c; ORIGINAL-BUG P3-S09-07 HF_SetAlpha @0x63f3c (@0x63f60 strb,
 *  HF_DrawPixel @0x63fdc-@0x64124, @0x4fb44/@0x4fb50/@0x4fb88); titleY @0x4fb60-74;
 *  titleback @0x4fa14-@0x4facc (@0x4fab0-@0x4fac0, @0x4fac4, @0x4fa54-60,
 *  @0x4fa4c/@0x4fa8c, @0x4fa6c-70, @0x4fa74-78, @0x4fa84-88 -> GM_DrawEffect @0x4facc). */
export { ROP3_HUD_BANNER };

// [p3-G2]
/*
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
export function describeHudBandDraw(/** @type {any} */ {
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
  /** @type {any[]} */ const ops = [];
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

/*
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
function drawHudOutlineGrid3x3(/** @type {any} */ ctx2d, /** @type {any} */ font, /** @type {any} */ linePayload, /** @type {any} */ x, /** @type {any} */ y) {
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      font.drawPage(ctx2d, font.font, { lines: [linePayload] }, x + dx, y + dy, {});
    }
  }
}

function paintHudGbmOp(/** @type {any} */ ctx2d, /** @type {any} */ op, /** @type {any} */ banks, /** @type {any} */ list, /** @type {any} */ images, /** @type {any} */ missing) {
  const record = op.record ?? ROP3_HUD_GB.record;
  const raw = record === ROP3_HUD_GB.record ? list : banks[record];
  const bank = Array.isArray(raw) ? raw : (raw ? [raw] : null);
  const img = bank ? (bank[op.child] ?? null) : null;
  if (!img) {
    missing.push(`${record}[${op.child}]`);
    return 0;
  }
  const [left, top] = applyAnchor(op.x, op.y, img.width, img.height, op.anchor ?? 9);
  const rx = Math.round(left);
  const ry = Math.round(top);
  ctx2d.globalAlpha = 1;
  // GM_DrawEffect mode word 8 = H-mirror (pass2 @0x5093c str #8,[sp,#0x14])
  const mirrored = op.mirror === true || (op.kind === 'gbmEffect' && (op.mode ?? 0x10) === 8);
  blitRop3Image(ctx2d, img, rx, ry, { flipH: mirrored });
  images.push({ record: op.record, child: op.child, x: rx, y: ry, w: img.width, h: img.height, anchor: op.anchor ?? 9, mode: op.mode ?? null, mirror: op.mirror === true });
  return 1;
}

function paintHudOutlineTextOp(/** @type {any} */ ctx2d, /** @type {any} */ op, /** @type {any} */ font, /** @type {any} */ lcdW, /** @type {any} */ missing) {
  if (!font?.font || typeof font.layout !== 'function' || typeof font.drawPage !== 'function') {
    missing.push('font');
    return 0;
  }
  const fillPen = rop3Css565(op.fill);
  const lineOf = (/** @type {any} */ rgb) => font.layout(String(op.text ?? ''), { font: font.font, width: lcdW, maxLines: 1, defaultColor: rgb })?.pages?.[0]?.lines?.[0];
  const line = lineOf(fillPen);
  if (!line) {
    missing.push('font:empty-line');
    return 0;
  }
  // [p3-G2] the (X,Y,3) arm draws TOP-LEFT at (30, 11) — @0x507b0 add r1,r6,#0x1e
  // with r6=X=0; the old band-centred placement (off = (240-w)/2) existed at no
  // native address (move-back-means: @0x50760-0x507c8 uses no width halving).
  // ItemData_DrawOutlineText @0x6a200 mode1 -> HF_DrawItemTextOutlineH2
  // @0x6522c: the outline word covers the full 3x3 neighbourhood of every
  // glyph pixel (@0x658d8-@0x65944), then the fill pen lands (@0x65954).
  // Quantize outline pen through rop3Css565 (native RGB565 0x2944 -> #292821).
  if (typeof op.outline !== 'string' || op.outline.length === 0) {
    font.drawPage(ctx2d, font.font, { lines: [{ ...line, lineIndex: 0 }] }, op.x, op.y, {});
    return 1;
  }
  const ol = lineOf(rop3Css565(op.outline));
  // HF_DrawTextOutlineH2 @0x6522c: for each glyph in line, draw its 3x3 outline
  // then its fill (@0x65bd0-@0x65c9c). A subsequent glyph outline can overwrite
  // the fill pen of an earlier glyph (S06-06).
  if (!ol) {
    font.drawPage(ctx2d, font.font, { lines: [{ ...line, lineIndex: 0 }] }, op.x, op.y, {});
    return 1;
  }
  if (Array.isArray(line.items) && line.items.length > 0) {
    for (let i = 0; i < line.items.length; i += 1) {
      const oit = ol.items?.[i];
      if (oit) drawHudOutlineGrid3x3(ctx2d, font, { ...ol, items: [oit], lineIndex: 0 }, op.x, op.y);
      font.drawPage(ctx2d, font.font, { lines: [{ ...line, items: [line.items[i]], lineIndex: 0 }] }, op.x, op.y, {});
    }
    return 1;
  }
  drawHudOutlineGrid3x3(ctx2d, font, { ...ol, lineIndex: 0 }, op.x, op.y);
  font.drawPage(ctx2d, font.font, { lines: [{ ...line, lineIndex: 0 }] }, op.x, op.y, {});
  return 1;
}

export function paintRoP3HudBand(/** @type {any} */ ctx2d, /** @type {any} */ plan, /** @type {any} */ art = {}) {
  if (!plan || plan.suppressed) return { suppressed: true, painted: 0, images: [], missing: [] };
  if (!ctx2d || (!hasFbBlit(ctx2d) && typeof ctx2d.drawImage !== 'function')) {
    throw new TypeError('rop3 hud paint: a 2D context is required');
  }
  const banks = art?.banks ?? art ?? {};
  const gm = banks[ROP3_HUD_GB.record];
  if (!gm) throw new Error(`rop3 hud paint: ${ROP3_HUD_GB.record} missing (fail closed)`);
  const list = Array.isArray(gm) ? gm : [gm];
  /** @type {any[]} */ const missing = [];
  /** @type {any[]} */ const images = [];
  let painted = 0;
  const lcdW = plan.lcd?.W ?? 240;
  for (const op of plan.ops ?? []) {
    if (op.kind === 'gbm' || op.kind === 'gbmEffect') {
      painted += paintHudGbmOp(ctx2d, op, banks, list, images, missing);
    } else if (op.kind === 'outlineText') {
      painted += paintHudOutlineTextOp(ctx2d, op, art?.font ?? null, lcdW, missing);
    } else {
      missing.push(`op:${op.kind ?? 'unknown'}`);
    }
  }
  return {
    suppressed: false, painted, images: Object.freeze(images), missing: Object.freeze(missing),
    band: plan.band ?? null,
  };
}

/* [P3-C23] `GameFrame_drawGameSituation @0x50ac8` (GameFrame_Render @0x51e14,
 *  right after drawGameBotUI @0x51e10) -> `GameFrame_drawUIBack(x, y, 0)`, the
 *  mode-0 arm @0x507d4 (its only caller). The slide unit is the width of
 *  child 6 even on the touch build (read BEFORE the [gf+7] gate).
 *  Canonical constants live in `src/packs/rop3/domain/data/hud-descriptor.js`:
 *  unitChild 6 (@0x50ae4/@0x50ae8), childTouch 0x1d (@0x507f8, MainFrame_IsTouchPhone
 *  @0x6da7c), childKeypad 6 (@0x507fc), divisor 9 (@0x50b5c/@0x50b14/@0x50b20),
 *  slideFrames 9 (@0x50374/@0x5038c), dy -0x12 (@0x50b2c/@0x50b38), anchor 9
 *  (@0x507d8/@0x50800). */
export { ROP3_HUD_SITU };

/* One frame of the situation strip: `mode`/`count` are the VM's [gf+7]/[gf+8]
 *  (RoP3GameSession.situView()), `unitWidth` the LIVE width of i/MGR_GUI[6].
 *  mode 0 draws nothing (`ldrb r3,[r5,#7]; cmp #0; bne` @0x50aec-@0x50afc).
 *  x = s16(-(count * (W/9))) (@0x50b1c-@0x50b40), y = s16(lcdH - 0x12). */
export function describeHudSituationDraw(/** @type {any} */ { mode = 0, count = 0, unitWidth, touch = true, lcd = ROP3_HUD_LCD } = {}) {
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

/*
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
function buildBannerFillOp(/** @type {any} */ B, /** @type {any} */ step, /** @type {any} */ lcd) {
  return Object.freeze({
    kind: 'fillBlend', x: 0, y: 0, w: lcd.W, h: lcd.H,
    color: (step === 0 || step === 20) ? B.dimColorEdge : B.dimColor,
    mode: B.dimLevel,
    cite: 'GameFrame_drawTitle DM_FillRectBlendingRGB @0x4f9f8 (literals @0x4fbd0/@0x4fbd4, level 3 @0x4f9ec)',
  });
}

function buildBannerSpriteOp(/** @type {any} */ B, /** @type {any} */ step, /** @type {any} */ lcd, /** @type {any} */ floor, /** @type {any} */ cell) {
  if (step < B.spriteFirst || step > B.spriteLast) return null;
  // GameFrame_loadTitleImg @0x4fc44-58 stores _iMnMapFloor*2 in _cSprTitle+0x41d;
  // drawTitle @0x4f9ac re-reads it and adds 1 without storing back when
  // state > 6, SP_drawSprite(r0=spr+8, r1=spr, r2=action, r3=0) @0x4fb18.
  // The cell is the sprite struct's sequential frame word (+0x40), drawn
  // then post-incremented (@0x4faf0/@0x4fb24).
  const action = 2 * (floor | 0) + (step > 6 ? 1 : 0);
  return Object.freeze({
    kind: 'sprite', sprite: B.spriteKey, action, dir: 0, cell: cell | 0, step,
    x: lcd.CX, y: lcd.CY, flags: 0x12,
    cite: 'SP_drawSprite @0x8af58 @0x4fb18 centred (CX,CY) anchor 0x12; action 2*floor + (state>6) @0x4f9ac; cell [sl+0x40]++ @0x4fb24',
  });
}

function buildBannerTextOp(/** @type {any} */ B, /** @type {any} */ step, /** @type {any} */ roomTitle, /** @type {any} */ lcd, /** @type {any} */ policy) {
  if (step < B.textFirst || step > B.textLast) return null;
  if (typeof roomTitle !== 'string' || roomTitle.length === 0) return null;
  const rawAlpha = B.textAlpha255[step] ?? B.textAlphaDefault255 ?? 255;
  const hfScaled = rawAlpha !== 255 && applyRoP3Patch(policy, 'ROP3-B31', 'hud:hfSetAlphaScale', { step, alpha: rawAlpha });
  const alpha255 = hfScaled ? rop3Change255Alpha(rawAlpha) : rawAlpha;
  return Object.freeze({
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
    alpha255,
    cite: 'Map_drawMapTitle @0x74b34 @0x4fb78/@0x4fbac (CX, CY-1), HF_SetAlpha @0x63f3c',
  });
}

function buildBannerTitleBackOp(/** @type {any} */ B, /** @type {any} */ step, /** @type {any} */ lcd) {
  if (step < B.titleBackFirst || step > B.titleBackLast) return null;
  return Object.freeze({
    kind: 'titleBack', record: B.titleBack, child: 0,
    x: B.titleBackX(lcd.CX, step), y: B.titleBackY(lcd.CY), anchor: 9,
    // @0x4fa6c mov r2,#6 -> str r2,[sp,#0x24]: descriptor+0x24 is the
    // BLEND SLOT 6, not 0; +0x14 flip 0x10, +0x28 alpha 0xff, +0x30
    // anchor 9 (@0x4fa84-88). GM_DrawEffect @0x5bfd0 -> the 565 blending
    // leaf reads DM_SetBlendingTable565 mode 6.
    blend: 6, flip: 0x10, alpha255: 0xff,
    cite: 'GameFrame_drawTitle GM_DrawEffect @0x4facc: desc+0x14 mode 0x10, +0x1c/+0x20 100, +0x24 blend 6 @0x4fa6c-70, +0x28 alpha 0xff, +0x30 anchor 9',
  });
}

export function describeHudTitleBannerDraw(/** @type {any} */ { step = -1, roomTitle = null, lcd = ROP3_HUD_LCD, floor = 0, cell = 0, policy = null } = {}) {
  const B = ROP3_HUD_BANNER;
  if (!Number.isInteger(step) || step < B.firstDraw || step > B.lastDraw) return Object.freeze([]);
  /** @type {any[]} */ const ops = [];
  ops.push(buildBannerFillOp(B, step, lcd));
  const sprite = buildBannerSpriteOp(B, step, lcd, floor, cell);
  if (sprite) ops.push(sprite);
  const text = buildBannerTextOp(B, step, roomTitle, lcd, policy);
  if (text) ops.push(text);
  const back = buildBannerTitleBackOp(B, step, lcd);
  if (back) ops.push(back);
  return Object.freeze(ops);
}

/* Sequential banner-cell state (`GameFrame_drawTitle`'s `_cSprTitle+0x40`).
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
export function rop3TitleBannerDrawCell(/** @type {any} */ state, /** @type {any} */ step) {
  if (!Number.isInteger(step) || step < 0) return 0;
  if (step === state.step) return state.drawn;
  return step === 0 ? 0 : state.next;
}

/* Commit a painted banner frame. `drawnCell` is the cell SP_drawSprite
 *  actually drew (the painter's clamped return); the next native frame draws
 *  its +1 (`add r0,r0,#1` @0x4fb20, u8 store @0x4fb24). Same-step repaints do
 *  not advance. A new banner is signalled by state 0 (loadTitleImg reset). */
export function commitRoP3TitleBannerCell(/** @type {any} */ state, /** @type {any} */ step, /** @type {any} */ drawnCell) {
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
function bannerBanksOf(/** @type {any} */ art) {
  return art?.banks ?? art ?? {};
}

function bannerBankImage(/** @type {any} */ banks, /** @type {any} */ op, /** @type {any} */ missing) {
  const bank = banks[op.record];
  if (!bank) { missing.push(op.record); return null; } // fail closed BY NAME
  const list = Array.isArray(bank) ? bank : [bank];
  const img = list[op.child] ?? null;
  if (!img) { missing.push(`${op.record}[${op.child}]`); return null; }
  return img;
}

function paintBannerFillBlend(/** @type {any} */ fb, /** @type {any} */ op, /** @type {any} */ images) {
  // DM_FillRectBlendingRGB @0x38fb0 mode 3 over pack 3's blend table.
  dmFillRectBlendingRGB3(fb, op.x, op.y, op.w, op.h, op.mode ?? 3, op.color);
  images.push({ kind: 'fillBlend', w: op.w, h: op.h });
  return 1;
}

function paintBannerGbmEffect(/** @type {any} */ ctx2d, /** @type {any} */ banks, /** @type {any} */ op, /** @type {any} */ missing, /** @type {any} */ images) {
  const img = bannerBankImage(banks, op, missing);
  if (!img) return 0;
  const [left, top] = applyAnchor(op.x, op.y, img.width, img.height, op.anchor ?? 0x12);
  if (hasFbBlit(ctx2d) || typeof ctx2d?.drawImage === 'function') {
    ctx2d.globalAlpha = 1;
    blitRop3Image(ctx2d, img, left, top);
  }
  images.push({ record: op.record, child: op.child, x: Math.round(left), y: Math.round(top), w: img.width, h: img.height });
  return 1;
}

function bannerSpriteAssets(/** @type {any} */ art, /** @type {any} */ op) {
  return {
    rec: art?.sprites?.[op.sprite] ?? null,
    spriteImages: art?.spriteImages?.[op.sprite] ?? null,
  };
}

function paintBannerSpriteFallback(/** @type {any} */ ctx2d, /** @type {any} */ banks, /** @type {any} */ op, /** @type {any} */ images) {
  const legacyBank = banks?.['i/MGR_TITLE'];
  const fallbackImg = Array.isArray(legacyBank) ? legacyBank[op.step ?? op.cell ?? 0] : null;
  if (!fallbackImg) return 0;
  const [left, top] = applyAnchor(op.x, op.y, fallbackImg.width, fallbackImg.height, 0x12);
  if (hasFbBlit(ctx2d) || typeof ctx2d?.drawImage === 'function') {
    ctx2d.globalAlpha = 1;
    blitRop3Image(ctx2d, fallbackImg, left, top);
  }
  images.push({ record: 'i/MGR_TITLE', child: op.step ?? 0, x: Math.round(left), y: Math.round(top), w: fallbackImg.width, h: fallbackImg.height });
  return 1;
}

function paintBannerSprite(/** @type {any} */ ctx2d, /** @type {any} */ banks, /** @type {any} */ art, /** @type {any} */ op, /** @type {any} */ missing, /** @type {any} */ images) {
  // SP_drawSprite @0x8af58: the requested action/cell through the shared
  // sprite renderer (no first-frame substitution — the native draws the
  // empty cell 0 and just advances the sequential counter).
  const assets = bannerSpriteAssets(art, op);
  if (!assets.rec || !Array.isArray(assets.spriteImages) || assets.spriteImages.length === 0) {
    if (paintBannerSpriteFallback(ctx2d, banks, op, images)) return 1;
    missing.push(`sprite:${op.sprite}`);
    return 0;
  }
  // SP_drawSprite returns the cell it drew: a negative request or one past
  // the action's max frame draws cell 0 (@0x8afc4-@0x8aff4); the caller
  // then stores return+1 back into the sequential word (@0x4fb20-24).
  const maxFrame = getMaxFrame3(assets.rec, op.action, op.dir ?? 0);
  const drawnCell = titleDrawnCell(op.cell, maxFrame);
  paintRoP3TitlePlan(ctx2d, { kind: 'rop3-title', draws: [{ ...op, cell: drawnCell }] }, {
    sprites: { [op.sprite]: assets.rec }, spriteImages: { [op.sprite]: assets.spriteImages },
  });
  images.push({ kind: 'sprite', sprite: op.sprite, action: op.action, cell: op.cell, drawnCell, x: op.x, y: op.y });
  return 1;
}

function paintBannerTitleBackLeaf(/** @type {any} */ ctx2d, /** @type {any} */ op, /** @type {any} */ img, /** @type {any} */ left, /** @type {any} */ top) {
  // GM_DrawEffect descriptor blend slot 6 (@0x4fa6c-70) with alpha 0xff:
  // the pack-3 565 blending leaf (DM_SetBlendingTable565 mode 6) over the
  // already-painted frame, NOT a source-over canvas blit.
  try {
    const res = paintWidePartOp(ctx2d, {
      op: 'drawEffect', child: `${op.record}[${op.child}]`, left: Math.round(left), top: Math.round(top),
      boxW: img.width, boxH: img.height, mode: op.flip ?? 0x10, scale: op.blend ?? 6,
      alpha255: op.alpha255 ?? 0xff, angle: 0,
      effectParams: { arg4: 100, arg5: 100, arg6: 0, arg7: op.alpha255 ?? 0xff },
      leaf565: ROP3_LEAF565,
    }, img);
    return res.fallback ? `fallback:${res.fallback}` : 'exact';
  } catch {
    // A recorder context without pixel access documents the source-over
    // approximation; the production canvas always takes the exact leaf.
    ctx2d.globalAlpha = 1;
    blitRop3Image(ctx2d, img, left, top);
    return 'fallback:no-pixels';
  }
}

function paintBannerTitleBack(/** @type {any} */ ctx2d, /** @type {any} */ banks, /** @type {any} */ op, /** @type {any} */ missing, /** @type {any} */ images) {
  const img = bannerBankImage(banks, op, missing);
  if (!img) return 0;
  const [left, top] = applyAnchor(op.x, op.y, img.width, img.height, op.anchor ?? 9);
  const via = paintBannerTitleBackLeaf(ctx2d, op, img, left, top);
  images.push({ kind: 'titleBack', record: op.record, child: op.child, x: Math.round(left), y: Math.round(top), w: img.width, h: img.height, blend: op.blend ?? 6, via });
  return 1;
}

function bannerCenterLine(/** @type {any} */ laid) {
  return laid?.pages?.[0]?.lines?.[0];
}

function paintBannerCenterText(/** @type {any} */ fb, /** @type {any} */ art, /** @type {any} */ opts, /** @type {any} */ op, /** @type {any} */ images) {
  void images; // centre text paints through the 565 leaf, not the image audit
  const font = art?.font ?? null;
  if (!font?.font || typeof font.layout !== 'function') return { painted: 0, missing: 'font' };
  const titleColor = op.rawColor ?? ROP3_HUD_BANNER.titleColor ?? '#ccc1a2';
  const laid = font.layout(String(op.text ?? ''), { font: font.font, width: 240, maxLines: 1, defaultColor: titleColor });
  const line = bannerCenterLine(laid);
  if (!line) return { painted: 0, missing: 'font:empty-line' };
  // Map_drawMapTitle centres the string on x (@0x74b94 -> @0x6a3d4 draw-centre helper)
  // Map_drawMapTitle @0x74b34 executes bl HF_SetColor @0x74b70 with literal 0x00ccc1a2 @0x74ba8
  // ORIGINAL-BUG P3-S09-07: the native byte domain (HF_SetAlpha @0x63f3c ->
  // HF_DrawPixel @0x63f78 RGB565 blend); raw 30/80/50 is blended with integer
  // RGB565 arithmetic against 255-a, not Canvas float alpha.
  const alpha = hudCenterTextAlpha(op, art, opts);
  rop3DrawBlendText565(fb, font, { lines: [{ ...line, lineIndex: 0 }] }, op.x - Math.round(line.width / 2), op.y, titleColor, alpha);
  return { painted: 1, missing: null };
}

function paintBannerCenterTextOp(/** @type {any} */ env, /** @type {any} */ op) {
  const res = paintBannerCenterText(env.fb, env.art, env.opts, op, env.images);
  if (res.missing) { env.missing.push(res.missing); return 0; }
  return res.painted;
}

const paintBannerDispatch = Object.freeze(Object.assign(Object.create(null), {
  fillBlend: (/** @type {any} */ env, /** @type {any} */ op) => paintBannerFillBlend(env.fb, op, env.images),
  gbmEffect: (/** @type {any} */ env, /** @type {any} */ op) => paintBannerGbmEffect(env.ctx2d, env.banks, op, env.missing, env.images),
  sprite: (/** @type {any} */ env, /** @type {any} */ op) => paintBannerSprite(env.ctx2d, env.banks, env.art, op, env.missing, env.images),
  titleBack: (/** @type {any} */ env, /** @type {any} */ op) => paintBannerTitleBack(env.ctx2d, env.banks, op, env.missing, env.images),
  centerText: (/** @type {any} */ env, /** @type {any} */ op) => paintBannerCenterTextOp(env, op),
}));

function paintBannerOp(/** @type {any} */ env, /** @type {any} */ op) {
  const paint = paintBannerDispatch[op.kind];
  if (!paint) { env.missing.push(`op:${op.kind ?? 'unknown'}`); return 0; }
  return paint(env, op);
}

export function paintRoP3HudTitleBanner(/** @type {any} */ ctx2d, /** @type {any} */ ops, /** @type {any} */ art = {}, /** @type {any} */ opts = {}) {
  const env = {
    ctx2d, fb: rop3AsFb565(ctx2d), banks: bannerBanksOf(art), art, opts,
    missing: [], images: [],
  };
  let painted = 0;
  for (const op of ops ?? []) {
    painted += paintBannerOp(env, op);
  }
  return { painted, images: Object.freeze(env.images), missing: Object.freeze(env.missing) };
}

/** The six-zone HUD table expressed as the {char, act, key} labels the brief
 *  pins — derived from the act map above (data, not prose). */
export { ROP3_HUD_SOFTKEY_LABELS };

/* ======================= chapter clock strip (@0x51e30) =================== */

/* The room-frame MM:SS:CC strip the poll at `bl @0x51e30` (@0x51430 paint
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
export function describeChapterClock(/** @type {any} */ game, /** @type {any} */ lcd, /** @type {any} */ wait = null, /** @type {any} */ frame = null, /** @type {any} */ opts = {}) {
  const read = frame && !ROP3_TIMER_HUD.suppressedWaits.includes(wait)
    ? frame
    : rop3ClockStripRead(game, wait);
  const policy = opts?.policy ?? frame?.policy ?? game?.policy ?? null;
  return planRoP3TimerHud({ ...read, lcd, policy });
}

/* Execute a `describeChapterClock` plan (plate blit pair + the 8 cropped
 *  strip cells) on the frame context; `assets.banks['i/MGR_TIMER']` carries
 *  the served children in manifest order. A missing child is reported by
 *  NAME in the audit and skipped; a missing record fails closed.
 *  Native draw order: the plate pair lands first (@0x514e8/@0x5154c), the
 *  digits on top (@0x51754..@0x51c2c) — after the room/sprites, under the
 *  dialogue glyphs and menus, exactly where GameFrame_Render puts the poll. */
export function paintChapterClock(/** @type {any} */ ctx, /** @type {any} */ plan, /** @type {any} */ assets = {}) {
  return paintRoP3TimerHud(ctx, plan, assets);
}

/* In-event left-softkey SKIP zone on the live LCD framebuffer
 *  (EventMgr_checkTouchPoint @0x49878, inclusive on all four edges @0x6dd80:
 *  x 0..51, y lcdH-20..lcdH-2 — derived from live LCD height, never baked). */
export { rop3SkipZone, ACT_BASE };
