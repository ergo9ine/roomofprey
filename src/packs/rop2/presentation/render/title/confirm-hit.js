// @ts-check
/* RoP2 title — split module: confirm-hit.js. See ../title.js facade for the full native-source notes. */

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

import {
  ROP2_TITLE_TICK,
  ROP2_TITLE_MOTIONS,
  ROP2_MAIN_MENU_X,
  ROP2_MAIN_MENU_Y,
  ROP2_TITLE_LCD,
  ROP2_MAIN_MENU_ROWS,
  resolveTitleLcd,
  ROP2_POPUP_LINE_PITCH,
  ROP2_START_MENU,
  ROP2_CONFIRM_POPUP,
} from './geometry.js';
/** The confirm geometry RE-DERIVED from the LIVE _lcdG quad (every derived
 *  field above is the same CX/CY/W delta the native painter reads — e.g.
 *  drawPopupFrame_XYWH(0, CY+1, W, 0x35) 0x75840, msg y=CY+0x0e 0x7588c,
 *  rows CX-0x4b/CX+9 0x73d7c/0x73d78). At the reference instance the result
 *  is numerically the frozen ROP2_CONFIRM_POPUP (pinned by
 *  tests/rop2-audit-F2-render.test.js). */
/**
 * @param {TitleLcd} lcd
 * @returns {any}
 */
export function rop2ConfirmPopupGeom(lcd = ROP2_TITLE_LCD) {
  const { W, CX, CY } = lcd;
  return Object.freeze({
    ...ROP2_CONFIRM_POPUP,
    info: Object.freeze({ x: CX - 0x52, y: CY - 0x3f, w: 0xa4, h: 0x2c }),
    infoLines: Object.freeze({ x: CX, y0: CY - 0x35, y1: CY + 11 - 0x32, color: '#fdff9a', mode: 'center' }),
    band: Object.freeze({ x: 0, y: CY + 1, w: W, h: 0x35, style: 1, alphaPct: 0x50 }),
    msg: Object.freeze({ x: CX, y: CY + 0x0e, color: '#b2c899', mode: 'center', lineHeight: ROP2_POPUP_LINE_PITCH }),
    noticeMsgY: CY + 0x1b - (11 >> 1),
    rows: Object.freeze({
      y: CY + 0x4b, h: 0x10, w: 0x42,
      entry0x: CX - 0x4b, entry1x: CX + 9,
      deleteNotice: Object.freeze({ x: CX - 0x21, y: CY + 0x4b, w: 0x42, h: 0x10 }),
    }),
    rowLabels: Object.freeze({
      bank: 0, ids: Object.freeze([0, 1]), x0: CX - 0x2a, x1: CX + 0x2a,
      y: CY + 0x4e, colorSelected: '#ffffff', colorUnselected: '#4c4c4c', mode: 'center',
    }),
    noticeLabel: Object.freeze({ bank: 0, id: 16, x: CX, y: CY + 0x4e, color: '#ffffff', mode: 'center' }),
  });
}

/** NewGame_Render's save-info lines (0x756c0-0x75838), printed from the
 *  globals GameData_LoadForMainMenu 0x40df4 loaded from "at":
 *   line 0 = sprintf("%s %s", sprintf("%d%s", MiniMap_getFloor(
 *     _iMiniMapIdx) + 1, T_MAINM[8]), ItemData_getRoomTitle(_iMapTitleIdx)+1)
 *     (0x75718 / 0x75750 — the +1 skips the CSV length byte of d/DI_7
 *     column 2, i.e. the plain room title);
 *   line 1 = sprintf("%s %s", T_MAINM[10 + _iCurTeamIdx] (0x757a4),
 *     StartMenu_TimeToChar(_lPlayTime / 1000) (0x757c8-0x757d8)).
 *  MiniMap_getFloor 0x459cc: the first k with _iMapIdx[k] >= idx (the five
 *  s8 bounds at .data 0x8d474 = 6,13,20,29,36), else 5.
 *  StartMenu_TimeToChar 0x73a80: "%d%d:%d%d:%d%d" of h/10, h%10, m/10,
 *  m%10, s/10, s%10 (h = sec/3600, m = rest/60). */
export const ROP2_MINIMAP_FLOOR_BOUNDS = Object.freeze([6, 13, 20, 29, 36]);

/**
 * @param {any} miniMapIdx
 * @returns {number}
 */
export function rop2MiniMapFloor(miniMapIdx) {
  const idx = ((miniMapIdx & 0xff) << 24) >> 24; // ldrsb _iMiniMapIdx @0x756e4
  for (let k = 0; k < ROP2_MINIMAP_FLOOR_BOUNDS.length; k += 1) {
    if (ROP2_MINIMAP_FLOOR_BOUNDS[k] >= idx) return k; // cmp / movge @0x459e0..0x45a24
  }
  return 5; // movlt r0,#5 @0x45a28
}

/**
 * @param {any} seconds
 * @returns {string}
 */
export function rop2TimeToChar(seconds) {
  const sec = Math.trunc(Number(seconds) || 0) | 0;
  const h = Math.trunc(sec / 3600); // smull 0x91a2b3c5, asr #11 @0x73a90-0x73a9c
  const rest = sec - h * 3600;
  const m = Math.trunc(rest / 60); // smull 0x88888889, asr #5 @0x73abc-0x73ac8
  const s = rest - m * 60;
  /** @type {(v: number) => string} */ const d = (v) => `${Math.trunc(v / 10)}${v % 10}`; // /10 via 0x66666667 @0x73af4-0x73b30
  return `${d(h)}:${d(m)}:${d(s)}`; // '%d%d:%d%d:%d%d' @0x86688
}

/**
 * @param {string} str
 * @returns {string}
 */
function rop2TruncatePreviewLine(str) {
  let totalBytes = 0;
  for (const ch of str) {
    totalBytes += (ch.codePointAt(0) ?? 0) > 0x7f ? 2 : 1;
  }
  if (totalBytes <= 1) return '';
  const limit = totalBytes - 1;
  let off = 0;
  let out = '';
  for (const ch of str) {
    if (off >= limit) break;
    out += ch;
    off += (ch.codePointAt(0) ?? 0) > 0x7f ? 2 : 1;
  }
  return out;
}

/** The two info lines from a decoded "at" record (saves.js codec lanes
 *  miniMapIdx / mapTitleIdx / teamIdx / playTimeMs) and the content banks.
 *  Returns null when there is no record; a missing bank entry leaves that
 *  part empty (never invented). */
/**
 * @param {any} run
 * @param {any} content
 * @param {{ policy?: any }} opts
 * @returns {(string[]|null)}
 */
export function rop2ConfirmInfoLines(run, content, opts = {}) {
  const { policy = null } = opts;
  if (!run || typeof run !== 'object') return null;
  const mainm = content?.textBanks?.['t/T_MAINM']?.entries ?? {};
  const titles = content?.roomTitleByMap ?? null;
  const titleIdx = ((Number(run.mapTitleIdx) & 0xff) << 24) >> 24; // ldrsb @0x75728
  const room = titles && typeof titles.get === 'function' ? titles.get(titleIdx) : null;
  const floorWord = String(mainm[8] ?? '');
  const team = String(mainm[10 + (((Number(run.teamIdx) & 0xff) << 24) >> 24)] ?? '');
  const time = rop2TimeToChar(Math.trunc((Number(run.playTimeMs) || 0) / 1000)); // __aeabi_ldivmod by 1000 @0x757c8
  const rawLine0 = `${rop2MiniMapFloor(run.miniMapIdx) + 1}${floorWord} ${String(room?.name ?? '')}`;
  // ORIGINAL-BUG P2-S07-08: NewGame_Render @0x75774 subtracts 1 from Text_getTextSize of line 0, truncating a trailing ASCII character
  // ORIGINAL-BUG P2-S09-06: the same 0x7576c-0x7578c byte budget drops the last ASCII room-title digit
  const line0 = applyRoP2Patch(resolveRoP2PatchPolicy(policy), 'ROP2-B20', 'NewGame_Render:full-room-title-len', { rawLine0 })
    ? rawLine0
    : rop2TruncatePreviewLine(rawLine0);
  return [
    line0,
    `${team} ${time}`,
  ];
}

/** Sub-title heading strip (step 14), drawn by the sub-menu Renders that call
 *  drawSubMenuTitle 0x46e28 (start/confirm/help/net-0-1-60; quit's byte is -1
 *  and cash state-35 never calls it): 11 actions x 16 cells, cell = drawn+1
 *  every frame (0x46eac, host-owned counter, overruns draw cell 0). */
export const ROP2_SUBTITLE = Object.freeze({
  origin: Object.freeze({ x: 120, y: 122 }), // 0x46e4c sub ip,ip,#0x4e
  flags: 0x11, // 0x46ea0 mov ip,#0x11 — centre-X / top-Y
  actions: 11, // s/SPR_M_SUB (manifest 758, 7329 B): 11 actions x 16 cells each
  cells: 16,
  labels: Object.freeze(['start-menu', 'options', 'help', 'network', 'new-game', 'continue', 'collection', 'characters', 'keywords', 'endings', 'cash-shop']),
});

/** ONE `_cSprMSubTitle+0x40` frame byte per process (GameMenu_drawSubMenuTitle
 *  0x46e88 draws the stored cell and 0x46eac stores returned+1). Every
 *  title-chain owner that calls drawSubMenuTitle — the title/start/confirm/
 *  help/network/cash frames, the host OptMenu overlay and the Collection hub
 *  — must advance THIS byte, so Settings renders move the phase the shop then
 *  draws (S23-20). Hosts pass the object through `ctx.subTitlePhase`; a
 *  headless adapter with no ctx gets a private one. */
export const ROP2_SUBTITLE_PHASE = { cell: 0 };

/** MenuFrame_drawPopupFrame_XYWH 0x62520 style-1 branch 0x62618: seven
 *  full-width bands #898989/#575757/#292929/#000000(h-6)/#292929/#575757/
 *  #898989 (literals 0x62778/0x6277c/0x62780). Shared by the confirm popup
 *  and the acquisition popups. */
export const ROP2_POPUP_BANDS = Object.freeze(['#898989', '#575757', '#292929', '#000000', '#292929', '#575757', '#898989']);

/* ---------------------------------------------------------------- helpers */

/** Inclusive MainFrame_isPointInZone 0x5ba4c test (both far edges included). */
/**
 * @param {number} x
 * @param {number} y
 * @param {{ x: number, y: number, w: number, h: number }} zone
 * @returns {boolean}
 */
export function pointInZoneRoP2(x, y, zone) {
  return x >= zone.x && x <= zone.x + zone.w && y >= zone.y && y <= zone.y + zone.h;
}

/**
 * @param {TitleLcd} lcd
 * @returns {any}
 */
export function rop2StartMenuGeom(lcd = ROP2_TITLE_LCD) {
  if (lcd === ROP2_TITLE_LCD) return ROP2_START_MENU;
  const { CX, CY } = lcd;
  const y0 = CY - 0x3a;
  return Object.freeze({
    ...ROP2_START_MENU,
    y0,
    rowYs: Object.freeze([0, 1, 2, 3].map((i) => y0 + ROP2_START_MENU.step * i)),
    rect: Object.freeze({ ...ROP2_START_MENU.rect, centreX: CX }),
    text: Object.freeze({ ...ROP2_START_MENU.text, x: CX }),
    zoneXSelected: CX - 0x48,
    zoneXUnselected: CX - 0x42,
  });
}

/** Main-menu hit test (native scans 0..5, first hit wins — 0x63268 loop). */
/**
 * @param {number} x
 * @param {number} y
 * @param {TitleLcdWords} opts
 * @returns {number}
 */
export function titleRowAt(x, y, opts = {}) {
  const { lcdW, lcdH } = opts;
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  for (let i = 0; i < ROP2_MAIN_MENU_ROWS.length; i += 1) {
    const zone = lcd === ROP2_TITLE_LCD
      ? ROP2_MAIN_MENU_ROWS[i].zone
      : { x: lcd.CX + ROP2_MAIN_MENU_X[i] - 27, y: lcd.CY + ROP2_MAIN_MENU_Y[i] - 7, w: 54, h: 14 };
    if (pointInZoneRoP2(x, y, zone)) return i;
  }
  return -1;
}

/** Start-menu hit test with the selection-dependent zone geometry. Scans the
 *  native SIX zones (ROP2_START_MENU.touchRows, 0x73ebc) — rows 4/5 are the
 *  phantom zones below the four labels; the caller decides what a phantom
 *  cursor does (selectStartMenu's default arm: nothing). */
// ORIGINAL-BUG P2-S07-03: StartMenu_checkTouchPoint @0x73e54 scans 6 touch rows, accepting invisible rows 4 and 5
/**
 * @param {number} x
 * @param {number} y
 * @param {number} selectedRow
 * @param {TitleLcdPolicyWords} opts
 * @returns {number}
 */
export function startMenuRowAt(x, y, selectedRow, opts = {}) {
  const { lcdW, lcdH, policy } = opts;
  const g = rop2StartMenuGeom(resolveTitleLcd(null, lcdW, lcdH));
  for (let i = 0; i < g.touchRows; i += 1) {
    const sel = i === selectedRow;
    const hit = pointInZoneRoP2(x, y, {
      x: sel ? g.zoneXSelected : g.zoneXUnselected,
      y: g.y0 + g.step * i, // CY-0x3a + 0x1c*i (@0x73e9c / @0x73ec4)
      w: sel ? g.rect.wSelected : g.rect.wUnselected,
      h: g.rect.h,
    });
    if (!hit) continue;
    if (i >= g.count && applyRoP2Patch(resolveRoP2PatchPolicy(policy), 'ROP2-B20', 'StartMenu_checkTouchPoint:ignore-phantom-rows', { row: i })) {
      return -1;
    }
    return i;
  }
  return -1;
}

/** Confirm-popup hit test; the delete notice replaces both rows with one OK
 *  zone and swallows all other input (NewGame_KeyPressed 0x754a8 gate). */
/**
 * @param {number} x
 * @param {number} y
 * @param {{ deleteNotice?: boolean, lcdW?: number, lcdH?: number }} opts
 * @returns {(string|number)}
 */
export function confirmRowAt(x, y, opts = {}) {
  const { deleteNotice = false, lcdW, lcdH } = opts;
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const rows = lcd === ROP2_TITLE_LCD ? ROP2_CONFIRM_POPUP.rows : rop2ConfirmPopupGeom(lcd).rows;
  if (deleteNotice) return pointInZoneRoP2(x, y, rows.deleteNotice) ? 'delete-ok' : -1;
  if (pointInZoneRoP2(x, y, { x: rows.entry0x, y: rows.y, w: rows.w, h: rows.h })) return 0;
  if (pointInZoneRoP2(x, y, { x: rows.entry1x, y: rows.y, w: rows.w, h: rows.h })) return 1;
  return -1;
}

/** Native two-tap rule for every menu list (0x632f8-0x63328 and
 *  MenuFrame_SelectTouchMenuList): a tap on a NON-selected row only moves
 *  the cursor; a tap on the ALREADY-selected row activates. */
/**
 * @param {number} row
 * @param {number} currentSel
 * @returns {string}
 */
export function rop2TapOutcome(row, currentSel) {
  if (row < 0) return 'none';
  return row === currentSel ? 'activate' : 'move';
}

/** Title_changeSprMot 0x38040: mot=m, frm=0, cell=0 (sole writers besides
 *  the Render ++). */
/**
 * @param {any} state
 * @param {number} mot
 * @returns {any}
 */
export function changeRoP2TitleMot(state, mot) {
  if (!Number.isInteger(mot) || mot < 0 || mot > 3) throw new RangeError(`rop2 title: bad motion ${mot}`);
  return { mot, frm: 0, cell: 0 };
}

/** Title_KeyPressed 0x385e4 verbatim — ignores the key code: idle -> exit,
 *  intro -> skip to idle, exit/anything -> main menu NOW. */
/**
 * @param {any} state
 * @returns {any}
 */
export function rop2TitleTap(state) {
  if (state.mot === ROP2_TITLE_MOTIONS.idle) return { state: changeRoP2TitleMot(state, ROP2_TITLE_MOTIONS.exit), event: null };
  if (state.mot === ROP2_TITLE_MOTIONS.intro) return { state: changeRoP2TitleMot(state, ROP2_TITLE_MOTIONS.idle), event: null };
  return { state, event: 'to-menu' };
}

/** Pure per-tick title step (Title_Render 0x38718-0x38788 + MainFrame_Process
 *  0x5bfa4 tick++). `tick` is the MainFrame counter. Mirrors the draw ->
 *  store-returned-cell -> ++ cycle: an idle(1) overrun cell clamps to 0 so
 *  mot 1 loops 0..39 forever (0x38764 SP_drawSprite return 0 + 0x38730 ++),
 *  an intro(0) overrun calls changeSprMot(1) (cell/frm reset), an exit(2)
 *  overrun raises 'to-menu' EXACTLY ONCE (native LoadFrame_setLoadWhat(5)
 *  swaps the frame; the loop must not keep stepping a dead title).
 *  Returns {state, event:null|'to-menu'}. */
/**
 * @param {any} state
 * @param {number} tick
 * @returns {any}
 */
export function stepRoP2Title(state, tick) {
  if (state.exitDone) return { state, event: null }; // handoff consumed — a dead title never re-steps
  let { mot, frm = 0, cell } = state;
  let event = null;
  if ((tick & ROP2_TITLE_TICK.advanceGate) === 0) {
    cell += 1; // 0x38730 _cSprTitle[0x40]++
    frm += 1;
    const s8cell = ((cell & 0xff) << 24) >> 24; // u8 store + s8 compare (0x38754-0x38764)
    if (s8cell > ROP2_TITLE_MOTIONS.maxFrames[mot]) {
      if (mot === ROP2_TITLE_MOTIONS.intro) ({ mot, frm, cell } = changeRoP2TitleMot({ mot, frm, cell }, ROP2_TITLE_MOTIONS.idle));
      else if (mot === ROP2_TITLE_MOTIONS.exit) { event = 'to-menu'; return { state: { mot, frm, cell, exitDone: true }, event }; } // LoadFrame_setLoadWhat(5) swaps the frame — once
      else cell = 0; // idle loops: SP_drawSprite clamped the draw to cell 0
    }
    if (((frm & 0xff) << 24 >> 24) > ROP2_TITLE_TICK.frmWrap) frm = 0; // 0x38784 cmp #0x15 / 0x38788 movgt 0
  }
  return { state: { mot, frm, cell }, event };
}

/* ------------------------------------------------------------- draw plans */
