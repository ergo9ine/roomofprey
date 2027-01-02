// @ts-check
/** Pack-1/Pack-2 bottom-band hit tests. */
import { HUD_HIT_RANGES, HUD_TOUCH_Y0, HUD_TOUCH_Y1 } from './constants.js';
import { ROP1_HUD_DESCRIPTOR, ROP2_HUD_DESCRIPTOR } from './descriptors.js';
import { rop2HudIdleZones } from './rop2-hud.js';

/**
 * Bottom hit test for the ordinary GameFrame owner ONLY. Returns
 * `{ key, action }` inside a range, `{ consumed: true }` for native
 * gaps (or off-range x) inside the band — consumed touches MUST NOT
 * move/confirm the world cursor or advance a dialogue — or null
 * outside the band. Pack 1 uses strict upper bounds (Approved ROP1-B145);
 * non-Pack-1 shared-host fallback callers preserve the inclusive bounds. Pure.
 */
// Approved ROP1-B145 (S19-01): the APK's GameFrame_checkTouchPoint 0x3c700 accepts start..start+len via MainFrame_isPointInLine 0x4db1c; Pack 1 uses strict upper bounds while keeping Packs 2-6 unchanged.
/** Inclusive-bound ranges for the non-Pack-1 shared-host fallback (disjoint, as in HUD_HIT_RANGES). */
const HUD_HIT_RANGES_INCLUSIVE = Object.freeze([
  { x0: 0, x1: 40, key: '*', action: 'minimap' },
  { x0: 68, x1: 88, key: '1', action: 'cursor-reset' },
  { x0: 89, x1: 109, key: '3', action: 'cycle-item' },
  { x0: 110, x1: 130, key: '7', action: 'chars' },
  { x0: 131, x1: 151, key: '9', action: 'keywords' },
  { x0: 152, x1: 172, key: '0', action: 'quicksave' },
  { x0: 190, x1: 240, key: 'CLR', action: 'notebook' },
]);

/**
 * @param {any} ranges
 * @param {number} x
 * @returns {{key:string,action:string}|null}
 */
function hitFromRanges(ranges, x) {
  for (const range of ranges) {
    if (x >= range.x0 && x <= range.x1) return { key: range.key, action: range.action };
  }
  return null;
}

/**
 * @param {number} x
 * @param {number} y
 * @param {number} y0
 * @param {number} y1
 * @param {any} ranges
 * @returns {any}
 */
function hitTestBand(x, y, y0, y1, ranges) {
  if (y < y0 || y > y1) return null;
  return hitFromRanges(ranges, x) ?? { consumed: true };
}

/**
 * @param {number} x
 * @param {number} y
 * @param {any} hud
 * @param {any} [opts]
 * @returns {any}
 */
export function hitTestHudBottom(x, y, hud = ROP1_HUD_DESCRIPTOR, opts = {}) {
  const { packId = 1 } = opts;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (hud.id === 2) return hitTestRoP2IdleBottom(x, y, hud);
  // Native order checked the middle range first, then left/right branches;
  // the ranges are disjoint, so the table lookup is observably identical.
  if (packId !== 1) return hitTestBand(x, y, 380, 400, HUD_HIT_RANGES_INCLUSIVE);
  return hitTestBand(x, y, HUD_TOUCH_Y0, HUD_TOUCH_Y1, HUD_HIT_RANGES);
}

// ===========================================================================
// GAME-PACK 2 (RoP2) softkey/HUD descriptor — disassembly-only provenance.
//
// All values read from libroomofprey2.arm32 (C .dynsym names; GOT base
// 0x8bd58; _lcdG @ 0xa0d08 with W>>1 at +0x48, W at +0x4c, H at +0x4e per
// DM_Initialize 0x37de8: strh [r6,#0x4e]=H, strh [r6,#0x4c]=W,
// strh [r6,#0x48]=W>>1). Screen model: 240x400 logical, same as RoP1.
//
// Art bank: i/IMG_GUI (GameMenu_LoadRes 0x4a17c GM_LoadImage literal
// 0x4a1b4 'i/IMG_GUI' → _cGUIImage @ 0xa1794, GOT slot [0x8bd58+0x514]
// = 0x8c26c). Gbm_DrawGbmImg 0x4a424 signature (bank, idx, x, y,
// [sp]=anchor) — idx bounds-checked against the record count at 0x4a448.
// There is NO RoP2 touch-strip record (no c/RPT_Touch analogue): the
// center icons are i/IMG_GUI CHILDREN 0..4 drawn by
// GameFrame_drawQuickIcon 0x44324 via Gbm_getGbm(_cGUIImage, idx) @ 0x44398.
// i/IMG_G_T belongs to _cGTitleImage (GameFrame_loadTitleImg 0x442fc) and
// is title-banner art used by GameFrame_drawTitle 0x43d44 only; i/IMG_GM_T
// is GameMenu (notebook) art. Neither draws the bottom band.
//
// Bottom band draw (GameFrame_Render 0x45850 → GameFrame_drawGameBotUI
// 0x44bb0 → GameFrame_drawUIBack 0x44424):
//   kind2 (0x4446c..0x444c4, called at (0, H-9) from the drawGameBotUI
//     tail 0x44c0c): DM_FillRectAlphaRGB(display, 0, H-9, w=W, h=9,
//     alpha=0x50, rgb=0x0e110c) @ 0x444a0, then Gbm_DrawGbmImg(bank,
//     idx=0xc, x=W-2, y=H-8, anchor=0x21 right-top) @ 0x444c4 — child 12
//     (36x7) is the right-corner softkey label (MENU during GameFrame
//     idle / EventMgr select popup).
//   kind1 (0x44608, called at ((W>>1)-68, H-28) @ 0x44c08 ONLY while
//     EventMgr_isSelectPopup()==0, 0x44bd8..0x44be0): GameFrame state
//     byte [GameFrame,#6]==2 (GameFrame_InitValue 0x4354c: strb #2,[r0,#6])
//     draws the five quick icons via GameFrame_drawQuickIcon(idx,
//     x+0x1e*k, y, alpha=0x64) @ 0x44624..0x446b8; each icon draws a
//     30x30 rounded (r=4) DM_FillRoundRectRGB backing at (x-7, y-7) with
//     rgb 0xe1000+0x10c=0x0e110c @ 0x44344..0x44384, then the gbm child at
//     (x+2, y+2) @ 0x443f4..0x4440c, alpha 0x64 through DM_change255Alpha
//     0x34b04.
//   Event-framed right label (EventMgr owner): EventMgr_drawTextFrame
//     0x3ca88..0x3cab4 — when the framed text is NOT a select popup:
//     Gbm_DrawGbmImg(bank, idx=0x10, x=W-0x1d, y=H-8, anchor=9) — child
//     16 (28x7) is the SKIP label; when it IS a select popup, 0x3ca38
//     calls GameFrame_drawGameBotUI instead (band fill + child 12 MENU).
//     Same idle(MENU)-vs-event(SKIP) selection rule as RoP1, different
//     children/anchors.
//   Letterbox bars: GameFrame_drawUI 0x42b0c, taken only when [0x4e]>300
//     (0x42b2c): two DM_FillRectRGB 0x32(50)-tall full-width black bars
//     (bottom at y=H-50 @ 0x42b60, top at y=0 @ 0x42b7c). MiniGame_Render
//     0x686f0 and GameFrame_Render 0x4585c are its ONLY callers —
//     EventMgr owners never draw it.
//
// Touch (GameFrame_checkTouchPoint 0x42e5c, dispatched from
// GameFrame_Process 0x45934 while MainFrame_isTouchState):
//   1) GameFrame_selectQuickMenu 0x42cbc FIRST (only while [GameFrame,#6]
//      ==2): five zones of 30x30 with inclusive MainFrame_isPointInZone
//      0x5ba4c semantics, x0=(W>>1)-68-7=45+0x1e*k, y0=(H-28)-7=365 →
//      slot k ∈ [45+30k..75+30k]×[365..395]; dispatched keys '1'(0x31
//      @ 0x42ddc), '3'(0x33 @ 0x42e04), '7'(0x37 @ 0x42e1c), '9'(0x39
//      @ 0x42e2c→0x42e34), '0'(0x30 @ 0x42d9c). A consumed quick-slot tap
//      returns 1 and touches nothing else.
//   2) '*' zone when the _isSituOn byte ([0x8c41c]→0xa16bc; set by
//      GameFrame_setSituDraw 0x43298 from GameData_setEachSituSwitch
//      0x41adc / GameData_checkSituSwOn 0x41b70 per-map situ switch) is
//      NONZERO: x0=0, y0=H-16, w=27, h=16 → [0..27]×[384..400] →
//      KeyPressed(0x2a '*') @ 0x42f3c (KeyProc slot 42 → 0x44f94 →
//      EventMgr_checkAndDoEvent(-1, 11) situ dispatch).
//   3) Right softkey zone: x0=W-0x28=200, y0=H-16=384, w=0x28, h=0x10 →
//      [200..240]×[384..400] → KeyPressed(-16) @ 0x42f48;
//      GameFrame_KeyProc 0x44d3c jump-table slot (key+0x10)=0 → 0x44ec4:
//      TimerPause(1)+PlaytimePause(1), key==-16 → GameMenu_OnMsgOpen(-1)
//      @ 0x45048 (full notebook). NOT-in-zone taps fall through to the
//      world cursor (Cursor_forTouchMoveY 0x315fc / Cursor_forTouchMoveX
//      0x321a4 + -5 OK @ 0x42f6c) — RoP2 has no consuming gaps: the band
//      table returns null outside its zones.
// Event-owner touch (EventMgr_checkTouchPoint 0x39b04 → 0x39b4c →
// MainFrame_checkPointSoftKey 0x5bb2c):
//   right  MainFrame_checkPointSoftKey2 0x5ba88: x0=W-42, y0=H-17, w=40,
//          h=15 → [198..238]×[383..398] → KeyPressed(0x23 '#') @ 0x5bb80
//          (SKIP: EventMgr _bSkipEvent fast-forward — numeric IDENTICAL
//          to RoP1's zones, RoP1 MainFrame_checkPointSoftKey2 0x4db78).
//   left   MainFrame_checkPointSoftKey1 0x5badc: x0=0, y0=H-17, w=40,
//          h=15 → [0..40]×[383..398] → KeyPressed(0x2a '*') @ 0x5bb64.
//   else   KeyPressed(-5) OK tap-advance @ 0x39b74.
// ===========================================================================

/**
 * RoP2 idle bottom hit test (GameFrame_checkTouchPoint 0x42e5c order):
 * quick row (selectQuickMenu 0x42cbc) first, then the situ-gated '*'
 * zone, then the right softkey; every zone inclusive on all four edges
 * (MainFrame_isPointInZone 0x5ba4c). `situOn` mirrors the native
 * _isSituOn byte (0 = the '*' zone is inert and taps fall through).
 * Outside all zones null — RoP2 never consumes band gaps. Pure.
 */
/**
 * @param {any} hud
 * @param {any} lcdW
 * @param {any} lcdH
 * @returns {any}
 */
function rop2IdleZonesFor(hud, lcdW, lcdH) {
  if (lcdW === undefined && lcdH === undefined) return hud.idleZones;
  if (typeof hud?.idleZonesOf === 'function') return hud.idleZonesOf(lcdW ?? 240, lcdH ?? 400);
  return rop2HudIdleZones(lcdW ?? 240, lcdH ?? 400);
}

/**
 * @param {any} zones
 * @param {number} x
 * @param {number} y
 * @param {any} situOn
 * @returns {{key:string,action:string}|null}
 */
function hitRoP2IdleZone(zones, x, y, situOn) {
  for (const zone of zones) {
    if (zone.situGated && situOn !== true) continue;
    if (x >= zone.x0 && x <= zone.x1 && y >= zone.y0 && y <= zone.y1) {
      return { key: zone.key, action: zone.action };
    }
  }
  return null;
}

/**
 * @param {number} x
 * @param {number} y
 * @param {any} hud
 * @param {any} [opts]
 * @returns {any}
 */
export function hitTestRoP2IdleBottom(x, y, hud = ROP2_HUD_DESCRIPTOR, opts = {}) {
  const { situOn = false, lcdW, lcdH } = opts;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const zones = rop2IdleZonesFor(hud, lcdW, lcdH);
  if (y < zones[0].y0 || y > zones[zones.length - 1].y1) return null;
  return hitRoP2IdleZone(zones, x, y, situOn);
}

/**
 * True for an inclusive-roP2-point inside one event-owner zone.
 * @param {any} zone
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function isPointInRoP2Zone(zone, x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  return x >= zone.x0 && x <= zone.x1 && y >= zone.y0 && y <= zone.y1;
}
