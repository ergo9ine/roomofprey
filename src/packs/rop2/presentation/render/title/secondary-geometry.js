// @ts-check
/* RoP2 title — split module: secondary-geometry.js. See ../title.js facade for the full native-source notes. */

/**
 * @typedef {{ W: number, H: number, CX: number, CY: number }} TitleLcd - live _lcdG quad.
 * @typedef {Record<string, any>} TitleDrawOp - one frozen draw-plan op.
 * @typedef {Record<string, any>} TitlePlan - a describeRoP2*Draw result.
 * @typedef {Record<string, any>} TitleAssets - banks/sprites/spriteImages/font for the painters.
 * @typedef {Record<string, any>} TitleGeom - a frozen geometry table (ROP2_* consts / rop2*Geom results).
 * @typedef {{ lcdW?: number, lcdH?: number }} TitleLcdWords
 * @typedef {{ lcdW?: number, lcdH?: number, policy?: any }} TitleLcdPolicyWords
 */

import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';

import { ROP2_TITLE_LCD, resolveTitleLcd, ROP2_POPUP_LINE_PITCH } from './geometry.js';
import { pointInZoneRoP2 } from './confirm-hit.js';
// Popup ';' pitch — the native HF row advance HEIGHT_HAN+5 = 16
// (ROP2_POPUP_LINE_PITCH above: @0x55360 / @0x62f40 / @0x6304c). The old 15
// was the MenuFrame_setFramePopupList FRAME-STASH height formula (@0x613d4
// `smulbb` 15xlines + lines>>4 + 4 -> h=19/34 — the _popMsg rect height, NOT
// the drawn step); reading it as the line step is audit
// popup-multiline-pitch-15: a ';' body's 2nd+ line sat 1px/line too high vs
// the ONE HF call the ORIGINAL makes. text.js LINE_HEIGHT is the same 16.
const TITLE_ROW_LINE_STEP = ROP2_POPUP_LINE_PITCH;

/** NetMenu consent/failure popups (states 0/1/60, NetMenu_Render 0x6c32c):
 *  drawSubMenuTitle (subtitle 3 'network') -> drawPopupFrame_XYWH(0,
 *  CY-0x3f=137, W, 0x54=84, style 1, alpha 0x50) 0x6c360 ->
 *  drawPopupOnlyMsgY (white, _popMsg stash, H2 centred CX, W-0x14) 0x6c398
 *  at msgY 158 (state!=1: CY-0x3f+0x15) / 168 (state 1: +0x1f) -> two
 *  sel-rects (CX-0x2d=75 / CX+0x2d=165, CY+0x2e=246, 66, 16, 0x11) with
 *  selected = _isAskConn / 1-_isAskConn 0x6c3d4/0x6c410 -> labels
 *  Text(0,0)='예' / Text(0,1)='아니오' at (75/165, CY+0x31=249), selected
 *  white (mvn #0xff000000) vs 0x4c4c4c (literal 0x6c620) 0x6c45c/0x6c4a0 ->
 *  drawCancel. Touch (checkTouchPoint 0x6a740, selectClear first): LEFT
 *  (CX-0x4e=42, 246, 66, 16) / RIGHT (CX+0xc=132, 246, 66, 16), two-tap on
 *  _isAskConn (0 = cursor on 아니오, default via ChangeNetState(0) 0x6aa30;
 *  1 = cursor on 예). State texts (setPopupMsg 0x6aa30/0x6aa54, bank 4):
 *  0 -> T_MAINM[23] consent, 1 -> T_MAINM[26] retry, 60 -> T_MAINM[38]. */
export const ROP2_NET_POPUP = Object.freeze({
  subTitle: 3,
  band: Object.freeze({ x: 0, y: ROP2_TITLE_LCD.CY - 0x3f, w: ROP2_TITLE_LCD.W, h: 0x54, style: 1, alphaPct: 0x50 }),
  msg: Object.freeze({ x: ROP2_TITLE_LCD.CX, y0: ROP2_TITLE_LCD.CY - 0x3f + 0x15, y1: ROP2_TITLE_LCD.CY - 0x3f + 0x1f, color: '#ffffff', mode: 'center', lineHeight: TITLE_ROW_LINE_STEP }),
  rows: Object.freeze({ y: ROP2_TITLE_LCD.CY + 0x2e, h: 0x10, w: 0x42, x0: ROP2_TITLE_LCD.CX - 0x2d, x1: ROP2_TITLE_LCD.CX + 0x2d, anchor: 0x11 }),
  labels: Object.freeze({ y: ROP2_TITLE_LCD.CY + 0x31, colorSelected: '#ffffff', colorUnselected: '#4c4c4c', mode: 'center', bank: 't/T_SYS', ids: Object.freeze([0, 1]) }),
  zones: Object.freeze({
    yes: Object.freeze({ x: ROP2_TITLE_LCD.CX - 0x4e, y: ROP2_TITLE_LCD.CY + 0x2e, w: 0x42, h: 0x10 }),
    no: Object.freeze({ x: ROP2_TITLE_LCD.CX + 0x0c, y: ROP2_TITLE_LCD.CY + 0x2e, w: 0x42, h: 0x10 }),
  }),
  bodyBank: 't/T_MAINM',
  bodyIds: Object.freeze({ consent: 23, failed: 26, limit: 38 }),
});

/** ROP2_NET_POPUP re-derived from the LIVE _lcdG quad (same deltas: band
 *  0x6c360, msg 0x6c398, rows/labels/zones as cited on the const). The
 *  connect-prompt words of the OTHER net states (2..: connecting/save/load/
 *  fail notices, drawn via Text_getText(6,..) inside NetMenu_Render
 *  0x6bdf0-0x6bf68) live in bank 6 = t/T_SKT (NetMenu_Init 0x6c7a8
 *  Text_loadText(6,'t/T_SKT' 0x865f0)); the title row-3 route only ever
 *  enters states 0/1/60, which read t/T_MAINM (title-rows-wiring §3). */
export const ROP2_NET_PROMPT_BANK = 't/T_SKT'; // NetMenu_Init bank 6 (record 1109, 1045 B, 14 entries)
/**
 * @param {TitleLcd} lcd
 * @returns {any}
 */
export function rop2NetPopupGeom(lcd = ROP2_TITLE_LCD) {
  const { W, CX, CY } = lcd;
  return Object.freeze({
    ...ROP2_NET_POPUP,
    band: Object.freeze({ x: 0, y: CY - 0x3f, w: W, h: 0x54, style: 1, alphaPct: 0x50 }),
    msg: Object.freeze({ x: CX, y0: CY - 0x3f + 0x15, y1: CY - 0x3f + 0x1f, color: '#ffffff', mode: 'center', lineHeight: ROP2_POPUP_LINE_PITCH }),
    rows: Object.freeze({ y: CY + 0x2e, h: 0x10, w: 0x42, x0: CX - 0x2d, x1: CX + 0x2d, anchor: 0x11 }),
    labels: Object.freeze({ y: CY + 0x31, colorSelected: '#ffffff', colorUnselected: '#4c4c4c', mode: 'center', bank: 't/T_SYS', ids: Object.freeze([0, 1]) }),
    zones: Object.freeze({
      yes: Object.freeze({ x: CX - 0x4e, y: CY + 0x2e, w: 0x42, h: 0x10 }),
      no: Object.freeze({ x: CX + 0x0c, y: CY + 0x2e, w: 0x42, h: 0x10 }),
    }),
  });
}

/** Cash-shop offline/failure popup (NetMenu state 35, drawCash 0x6b788):
 *  Text(7,11)=T_CASH[11] + Text(0,0)/Text(0,1) via NetMenu_drawTwoSel 0x6af3c
 *  with (msgY 197, frame (0, CY-0x2c=156, W, 0x7a=122) style 1 alpha 0x50,
 *  msg at x 20 W-40-width H2 mode 0, rows CX∓0x26=82/158 w 0x40=64 h 0x11=17
 *  anchor 0x11 at y 312, labels at 315, selected white vs 0x4c4c4c literal
 *  0x6b14c, cursor _isCashBuy 0xa33c4) -> drawCancel. The subtitle strip
 *  (action 10, left by the row-4 arm 0x63950) DOES draw: NetMenu_drawCash
 *  calls drawSubMenuTitle BEFORE its state switch (0x6b164), and the
 *  state-35 dispatch slot (0x6ba98) lands in drawCash (0x6bcb8).
 *  Touch (states 31-35 arm 0x6a574, selectClear first): (CX-0x46=50,
 *  CY+0x6f=311, 64, 17) / (CX+6=126, 311, 64, 17), two-tap on _isCashBuy —
 *  NOTE the zones sit 1px ABOVE the drawn rects (311 vs 312), pinned as
 *  the code has it. */
export const ROP2_CASH_OFFLINE = Object.freeze({
  subTitle: 10,
  band: Object.freeze({ x: 0, y: ROP2_TITLE_LCD.CY - 0x2c, w: ROP2_TITLE_LCD.W, h: 0x7a, style: 1, alphaPct: 0x50 }),
  msg: Object.freeze({ x: 20, y: ROP2_TITLE_LCD.CY - 0x03, color: '#ffffff', mode: 'left', lineHeight: TITLE_ROW_LINE_STEP }),
  rows: Object.freeze({ y: 312, h: 0x11, w: 0x40, x0: ROP2_TITLE_LCD.CX - 0x26, x1: ROP2_TITLE_LCD.CX + 0x26, anchor: 0x11 }),
  labels: Object.freeze({ y: 315, colorSelected: '#ffffff', colorUnselected: '#4c4c4c', mode: 'center', bank: 't/T_SYS', ids: Object.freeze([0, 1]) }),
  // ORIGINAL-BUG P2-S07-30: NetMenu_checkTouchPoint @0x6a5a4 uses CY+111=311 for states 31..35, accepting row 311 above painted confirmations 33/34 at 312
  // ORIGINAL-BUG P2-S23-13: the inclusive h=17 hit boxes cover Y311..328 while states 33..35 paint 17 rows at Y312..328; row 311 is interactive, Y329 is not
  zones: Object.freeze({
    yes: Object.freeze({ x: ROP2_TITLE_LCD.CX - 0x46, y: ROP2_TITLE_LCD.CY + 0x6f, w: 0x40, h: 0x11 }),
    no: Object.freeze({ x: ROP2_TITLE_LCD.CX + 0x06, y: ROP2_TITLE_LCD.CY + 0x6f, w: 0x40, h: 0x11 }),
  }),
  bodyBank: 't/T_CASH',
  bodyId: 11,
});

/** ROP2_CASH_OFFLINE re-derived from the LIVE _lcdG quad (band 0x6bd84 arm,
 *  rows 312=CY+0x70/labels 315=CY+0x73, zones 0x6a574 — msg x 20 is the
 *  literal drawCash left margin, its strWidth W-40 follows the live W). */
/**
 * @param {TitleLcd} lcd
 * @returns {any}
 */
export function rop2CashOfflineGeom(lcd = ROP2_TITLE_LCD) {
  const { W, CX, CY } = lcd;
  return Object.freeze({
    ...ROP2_CASH_OFFLINE,
    band: Object.freeze({ x: 0, y: CY - 0x2c, w: W, h: 0x7a, style: 1, alphaPct: 0x50 }),
    msg: Object.freeze({ x: 20, y: CY - 0x03, color: '#ffffff', mode: 'left', lineHeight: ROP2_POPUP_LINE_PITCH, strWidth: W - 40 }),
    rows: Object.freeze({ y: CY + 0x70, h: 0x11, w: 0x40, x0: CX - 0x26, x1: CX + 0x26, anchor: 0x11 }),
    labels: Object.freeze({ y: CY + 0x73, colorSelected: '#ffffff', colorUnselected: '#4c4c4c', mode: 'center', bank: 't/T_SYS', ids: Object.freeze([0, 1]) }),
    zones: Object.freeze({
      yes: Object.freeze({ x: CX - 0x46, y: CY + 0x6f, w: 0x40, h: 0x11 }),
      no: Object.freeze({ x: CX + 0x06, y: CY + 0x6f, w: 0x40, h: 0x11 }),
    }),
  });
}

/** NetMenu state 30, the real cash-shop landing rendered by drawCash
 *  0x6b30c.  The two rows are local catalog purchases; only the subsequent
 * network purchase attempt is unavailable in the web build. */
export const ROP2_CASH_SHOP = Object.freeze({
  subTitle: 10,
  count: 2,
  rows: Object.freeze({ x: ROP2_TITLE_LCD.CX - 0x47, y: ROP2_TITLE_LCD.CY - 0x33, w: 0x8e, h: 0x16, step: 0x1c, alphaPct: 0x46 }),
  icon: Object.freeze({ bank: 'I', child0: 130, x: ROP2_TITLE_LCD.CX - 0x34, dy: 0x0b, anchor: 0x12 }),
  name: Object.freeze({ x: ROP2_TITLE_LCD.CX - 7, dy: 6, mode: 'center', selected: '#fdff9a', plain: '#565656' }),
  price: Object.freeze({ x: ROP2_TITLE_LCD.CX + 0x2d, dy: 6, mode: 'center', selected: '#ffffff', plain: '#565656', owned: '#7b986b' }),
  dsc: Object.freeze({ x: 0, y: ROP2_TITLE_LCD.H - 0x3b, w: ROP2_TITLE_LCD.W, h: 0x3b, textX: 10, textY: ROP2_TITLE_LCD.H - 0x32 }),
});

/**
 * @param {TitleLcd} lcd
 * @returns {any}
 */
export function rop2CashShopGeom(lcd = ROP2_TITLE_LCD) {
  const { W, H, CX, CY } = lcd;
  return Object.freeze({
    ...ROP2_CASH_SHOP,
    rows: Object.freeze({ x: CX - 0x47, y: CY - 0x33, w: 0x8e, h: 0x16, step: 0x1c, alphaPct: 0x46 }),
    icon: Object.freeze({ ...ROP2_CASH_SHOP.icon, x: CX - 0x34 }),
    name: Object.freeze({ ...ROP2_CASH_SHOP.name, x: CX - 7 }),
    price: Object.freeze({ ...ROP2_CASH_SHOP.price, x: CX + 0x2d }),
    dsc: Object.freeze({ x: 0, y: H - 0x3b, w: W, h: 0x3b, textX: 10, textY: H - 0x32 }),
  });
}

/** Title quit popup (QuitApp_Render 0x636c0): drawBack + drawSubMenuTitle
 *  (subtitle byte is -1 on the menu, so NO strip) -> drawPopupFrame_XYWH(0,
 *  CY-0x1b=173, W, 0x38=56, style 1, alpha 0x50) 0x63710 -> Text(4,0x25)=
 *  T_MAINM[37] white H1 centred (CX, CY-0xb=189, strWidth 1000) 0x6374c ->
 *  sel-rects (CX-0x2f=73 / CX+0x2f=167, CY+0x33=251, 66, 16, 0x11) selected =
 *  _isQuitGame / 1-_isQuitGame 0x6378c/0x637c8 -> labels Text(0,0)/Text(0,1)
 *  at (73/167, CY+0x36=254) white vs 0x5c6050 (literal 0x63898) 0x63820/
 *  0x63864 -> drawCancel. Touch (0x63138, selectClear first, NO subtitle
 *  band): (CX-0x50=40, 251, 66, 16) / (CX+0xe=134, 251, 66, 16), two-tap on
 *  _isQuitGame (0 = cursor on 아니오, default via OnMsgOpen 0x63350).
 *  NOTE: ROP2_QUIT_CONFIRM.buttons (secondary.js) carries 91/149 — that is a
 *  0x2f-read-as-29 misdecode; BOTH QuitGame_Render 0x4849c/0x484d8 and
 *  QuitApp_Render 0x63760/0x6379c use CX∓0x2f = 73/167, and the zones match
 *  the drawn rects exactly. This const pins the true words (sibling-owned
 *  model flagged in .analysis/rop2/title-rows-wiring.md, not touched). */
export const ROP2_QUIT_APP = Object.freeze({
  subTitle: null,
  band: Object.freeze({ x: 0, y: ROP2_TITLE_LCD.CY - 0x1b, w: ROP2_TITLE_LCD.W, h: 0x38, style: 1, alphaPct: 0x50 }),
  msg: Object.freeze({ x: ROP2_TITLE_LCD.CX, y: ROP2_TITLE_LCD.CY - 0x0b, color: '#ffffff', mode: 'center', lineHeight: TITLE_ROW_LINE_STEP }),
  rows: Object.freeze({ y: ROP2_TITLE_LCD.CY + 0x33, h: 0x10, w: 0x42, x0: ROP2_TITLE_LCD.CX - 0x2f, x1: ROP2_TITLE_LCD.CX + 0x2f, anchor: 0x11 }),
  labels: Object.freeze({ y: ROP2_TITLE_LCD.CY + 0x36, colorSelected: '#ffffff', colorUnselected: '#5c6050', mode: 'center', bank: 't/T_SYS', ids: Object.freeze([0, 1]) }),
  zones: Object.freeze({
    yes: Object.freeze({ x: ROP2_TITLE_LCD.CX - 0x50, y: ROP2_TITLE_LCD.CY + 0x33, w: 0x42, h: 0x10 }),
    no: Object.freeze({ x: ROP2_TITLE_LCD.CX + 0x0e, y: ROP2_TITLE_LCD.CY + 0x33, w: 0x42, h: 0x10 }),
  }),
  bodyBank: 't/T_MAINM',
  bodyId: 37,
});

/** ROP2_QUIT_APP re-derived from the LIVE _lcdG quad (band 0x63710, msg
 *  0x6374c, rows/labels 0x63760-0x63864, zones 0x63138). */
/**
 * @param {TitleLcd} lcd
 * @returns {any}
 */
export function rop2QuitAppGeom(lcd = ROP2_TITLE_LCD) {
  const { W, CX, CY } = lcd;
  return Object.freeze({
    ...ROP2_QUIT_APP,
    band: Object.freeze({ x: 0, y: CY - 0x1b, w: W, h: 0x38, style: 1, alphaPct: 0x50 }),
    msg: Object.freeze({ x: CX, y: CY - 0x0b, color: '#ffffff', mode: 'center', lineHeight: ROP2_POPUP_LINE_PITCH }),
    rows: Object.freeze({ y: CY + 0x33, h: 0x10, w: 0x42, x0: CX - 0x2f, x1: CX + 0x2f, anchor: 0x11 }),
    labels: Object.freeze({ y: CY + 0x36, colorSelected: '#ffffff', colorUnselected: '#5c6050', mode: 'center', bank: 't/T_SYS', ids: Object.freeze([0, 1]) }),
    zones: Object.freeze({
      yes: Object.freeze({ x: CX - 0x50, y: CY + 0x33, w: 0x42, h: 0x10 }),
      no: Object.freeze({ x: CX + 0x0e, y: CY + 0x33, w: 0x42, h: 0x10 }),
    }),
  });
}

/** Title-help page-touch zones (MenuFrame_touchPageText 0x61e60 over the
 *  initPageText 0x61f94 struct HelpMenu_setText 0x45f28 installs, scroll
 *  triple (222, 222, 80)):
 *  body box (24, 212, 190, 62) -> next page (0x38); up arrow ([0x28]-4,
 *  [0x2a]-9 = 218, 213, 10, 20) -> prev page (0x32); down arrow (218,
 *  [0x2c]+[0x2a]-11 = 80+222-11 = 291, 10, 20) -> next page. Checked
 *  body -> up -> down, AFTER selectClear, BEFORE selectSubTitle
 *  (0x45fc4 order). */
export const ROP2_TITLE_HELP_TOUCH = Object.freeze({
  // ORIGINAL-BUG P2-S08-R2-05: body hit box is 62px tall while drawPageText paints six
  // 16px lines (the sixth at y 292..302), so the visible last line is not tappable.
  body: Object.freeze({ x: 24, y: 212, w: 190, h: 62 }),
  up: Object.freeze({ x: 218, y: 213, w: 10, h: 20 }),
  down: Object.freeze({ x: 218, y: 291, w: 10, h: 20 }),
});

/**
 * @param {TitleLcd} lcd
 * @returns {any}
 */
export function rop2TitleHelpTouchGeom(lcd = ROP2_TITLE_LCD) {
  if (lcd === ROP2_TITLE_LCD) return ROP2_TITLE_HELP_TOUCH;
  const { CX, CY } = lcd;
  return Object.freeze({
    body: Object.freeze({ x: CX - 0x60, y: CY + 0x0c, w: 190, h: 62 }),
    up: Object.freeze({ x: CX + 0x62, y: CY + 0x0d, w: 10, h: 20 }),
    down: Object.freeze({ x: CX + 0x62, y: CY + 0x5b, w: 10, h: 20 }),
  });
}

/** Net-popup hit test: 'yes' | 'no' | -1 (QuitApp/NetMenu two-tap shape —
 *  the cursor byte lives in the host, like the confirm cursor). */
/**
 * @param {number} x
 * @param {number} y
 * @param {TitleLcdWords} opts
 * @returns {(string|number)}
 */
export function netPopupZoneAt(x, y, opts = {}) {
  const { lcdW, lcdH } = opts;
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const g = lcd === ROP2_TITLE_LCD ? ROP2_NET_POPUP : rop2NetPopupGeom(lcd);
  if (pointInZoneRoP2(x, y, g.zones.yes)) return 'yes';
  if (pointInZoneRoP2(x, y, g.zones.no)) return 'no';
  return -1;
}

/** Cash-offline hit test: 'yes' | 'no' | -1. The ROP2-B20 correction
 *  applies only to the confirm/offline screens (states 33/34/35, the
 *  caller's current `screen`): their drawn rows span rows.y..rows.y+rows.h-1
 *  inclusive, so the patched zone keeps the native x bounds, starts at
 *  rows.y, and uses h-1 so its inclusive far edge ends on the last drawn
 *  row. Detail states 31/32 draw from y=311 and keep the native
 *  zone unshifted; callers pass the current screen so the shared host
 *  zone stays exact per screen. */
/**
 * @param {number} x
 * @param {number} y
 * @param {{ lcdW?: number, lcdH?: number, policy?: any, screen?: string }} opts
 * @returns {(string|number)}
 */
export function cashOfflineZoneAt(x, y, opts = {}) {
  const { lcdW, lcdH, policy, screen } = opts;
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const g = lcd === ROP2_TITLE_LCD ? ROP2_CASH_OFFLINE : rop2CashOfflineGeom(lcd);
  const nativeHit = pointInZoneRoP2(x, y, g.zones.yes) ? 'yes' : (pointInZoneRoP2(x, y, g.zones.no) ? 'no' : -1);
  const patchedYes = { ...g.zones.yes, y: g.rows.y, h: g.rows.h - 1 };
  const patchedNo = { ...g.zones.no, y: g.rows.y, h: g.rows.h - 1 };
  const patchedHit = pointInZoneRoP2(x, y, patchedYes) ? 'yes' : (pointInZoneRoP2(x, y, patchedNo) ? 'no' : -1);
  if (screen !== 'detail' && nativeHit !== patchedHit
    && applyRoP2Patch(resolveRoP2PatchPolicy(policy), 'ROP2-B20', 'NetMenu_checkTouchPoint:cash-offline-y312', { y, nativeHit, patchedHit, screen: screen ?? null })) {
    return patchedHit;
  }
  return nativeHit;
}

/** State-30 item row hit test (NetMenu_checkTouchPoint 0x6a778): two
 *  142x22 rows at (CX-71,CY-51+28*i). */
/**
 * @param {number} x
 * @param {number} y
 * @param {any} lcd
 * @returns {number}
 */
export function cashShopRowAt(x, y, lcd = ROP2_TITLE_LCD) {
  const g = rop2CashShopGeom(resolveTitleLcd(lcd));
  for (let i = 0; i < g.count; i += 1) {
    if (pointInZoneRoP2(x, y, { x: g.rows.x, y: g.rows.y + g.rows.step * i, w: g.rows.w, h: g.rows.h })) return i;
  }
  return -1;
}

/** Title-help page-touch hit test: 'body' | 'up' | 'down' | -1 (native
 *  check order body -> up -> down). */
/**
 * @param {number} x
 * @param {number} y
 * @param {TitleLcdPolicyWords} opts
 * @returns {(string|number)}
 */
export function titleHelpPageAt(x, y, opts = {}) {
  const { lcdW, lcdH, policy } = opts;
  const t = rop2TitleHelpTouchGeom(resolveTitleLcd(null, lcdW, lcdH));
  if (pointInZoneRoP2(x, y, t.body)) return 'body';
  if (pointInZoneRoP2(x, y, { ...t.body, h: 90 })
    && applyRoP2Patch(resolveRoP2PatchPolicy(policy), 'ROP2-B20', 'HelpMenu_setText:body-hit-height-90', { x, y })) {
    return 'body';
  }
  if (pointInZoneRoP2(x, y, t.up)) return 'up';
  if (pointInZoneRoP2(x, y, t.down)) return 'down';
  return -1;
}

export { TITLE_ROW_LINE_STEP };
