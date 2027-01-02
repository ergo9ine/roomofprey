// @ts-check
/* RoP2 title — split module: describe-core.js. See ../title.js facade for the full native-source notes. */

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
  ROP2_TITLE_OVERLAYS,
  requirePlan,
  ROP2_TITLE_MOTIONS,
  ROP2_MAIN_MENU_X,
  ROP2_MAIN_MENU_Y,
  ROP2_TITLE_LCD,
  ROP2_MAIN_MENU_ROWS,
  resolveTitleLcd,
  rop2TitleLcd,
  ROP2_CONFIRM_POPUP,
} from './geometry.js';
import { ROP2_SUBTITLE, rop2StartMenuGeom, rop2ConfirmPopupGeom } from './confirm-hit.js';
/** Title frame ops for one rendered frame — EXACTLY the Title_Render 0x3863c
 *  order. BGM latch (0x38684) is a host effect, never a draw op. `{lcdW,lcdH}`
 *  threads the LIVE display words (native reads _lcdG for the clear, the
 *  (CX,CY) sprite origin and every overlay — audit title-lcd-device-baked);
 *  omitted, the plan is the 240x400 reference instance, byte-identical to the
 *  frozen ROP2_TITLE_OVERLAYS ops. */
/**
 * @param {number} frm
 * @returns {number}
 */
function titleIdleFadeAlpha255(frm) {
  const f = Math.max(0, Math.min(21, frm | 0));
  const pct = Math.min(100, 40 + Math.min(f, 21 - f) * 10);
  return Math.trunc((pct * 255) / 100);
}

/**
 * @param {any[]} draws
 * @param {any} state
 * @param {any} lcd
 * @param {any} policy
 * @returns {void}
 */
function appendTitleIdleOverlays(draws, state, lcd, policy) {
  const o = ROP2_TITLE_OVERLAYS;
  const frm = Number.isInteger(state.frm) ? state.frm : 0;
  const fadeAlpha = titleIdleFadeAlpha255(frm);
  const useFade = fadeAlpha !== o.press.alpha
    && applyRoP2Patch(resolveRoP2PatchPolicy(policy ?? state?.policy), 'ROP2-B20', 'Title_Render:apply-prompt-fade-alpha', { frm, alpha: fadeAlpha });
  if (lcd === ROP2_TITLE_LCD && !useFade) {
    draws.push(o.prompt, o.press, o.version, o.grade);
    return;
  }
  const d = o.deltas;
  const isRef = lcd === ROP2_TITLE_LCD;
  const promptY = isRef ? o.prompt.y : lcd.H + d.promptDyFromBottom;
  const pressY = isRef ? o.press.y : lcd.H + d.pressDyFromBottom;
  draws.push(
    useFade
      ? { kind: 'text', text: o.prompt.text, color: o.prompt.color, x: lcd.CX, y: promptY, mode: 'center', alpha: fadeAlpha }
      : { kind: 'text', text: o.prompt.text, color: o.prompt.color, x: lcd.CX, y: promptY, mode: 'center' },
    { kind: 'image', bank: o.press.bank, child: o.press.child, x: lcd.CX, y: pressY, anchor: o.press.anchor, alpha: useFade ? fadeAlpha : o.press.alpha },
    isRef ? o.version : { kind: 'text', text: o.version.text, color: o.version.color, x: lcd.CX, y: d.versionY, mode: 'center' },
    isRef ? o.grade : { kind: 'image', bank: o.grade.bank, child: o.grade.child, x: lcd.W, y: o.grade.y, anchor: o.grade.anchor, alpha: o.grade.alpha },
  );
}

/**
 * @param {any} state
 * @param {TitleLcdPolicyWords} opts
 * @returns {any}
 */
export function describeRoP2TitleDraw(state = {}, opts = {}) {
  const { lcdW, lcdH, policy } = opts;
  const mot = Number.isInteger(state.mot) ? state.mot : 0;
  const cell = Number.isInteger(state.cell) ? state.cell : 0;
  requirePlan(mot >= 0 && mot <= 3, `bad title motion ${mot}`);
  const lcd = lcdW === undefined && lcdH === undefined ? ROP2_TITLE_LCD : rop2TitleLcd(lcdW ?? ROP2_TITLE_LCD.W, lcdH ?? ROP2_TITLE_LCD.H);
  const draws = [
    { kind: 'clear', x: 0, y: 0, w: lcd.W, h: lcd.H, color: '#000000' }, // 0x38688 DM_FillRectRGB rgb 0
    { kind: 'sprite', sprite: 'TITLE', action: mot, dir: 0, cell, x: lcd.CX, y: lcd.CY, flags: 0x12 }, // 0x386c4/0x386cc
  ];
  if (mot === ROP2_TITLE_OVERLAYS.onlyMotion) {
    appendTitleIdleOverlays(draws, state, lcd, policy);
  }
  return { kind: 'rop2-title', mot, cell, draws };
}

/** Main-menu frame (MenuFrame_Render 0x63e24): black clear + s/SPR_TITLE
 *  action 3 backdrop (cell NOT auto-advanced — drawBack 0x63a7c stores
 *  without +1), then the six label rows. `state`: {backdropCell, rowMots[6],
 *  rowCells[6]}. `{lcdW,lcdH}` = the LIVE display words (MenuFrame_Render
 *  reads _lcdG for the clear and the (CX+X[i], CY+Y[i]) row origins; the
 *  frozen ROP2_MAIN_MENU_ROWS stay the 240x400 reference instance). */
/** MenuFrame_drawBack 0x639f8 alone: the black clear (0x63a30 DM_FillRectRGB)
 *  + the s/SPR_TITLE action-3 backdrop at (CX,CY) flags 0x12 (0x63a6c
 *  `mov r2,#3`, cell stored back WITHOUT +1 0x63a7c). MenuFrame_Render
 *  paints it under the six rows, and GameMenu_drawBack 0x48378 calls it
 *  FIRST under every title-side sub-menu frame (_bInGame == 0) — so a
 *  sub-menu blends over a fresh backdrop each frame, never over its own last
 *  frame, and the rows are NOT part of that base. */
/**
 * @param {{ backdropCell?: number }} opts
 * @param {TitleLcdWords} lcdOpts
 * @returns {any}
 */
export function describeRoP2MenuFrameBackDraw(opts = {}, lcdOpts = {}) {
  const { backdropCell = 0 } = opts;
  const { lcdW, lcdH } = lcdOpts;
  const lcd = lcdW === undefined && lcdH === undefined ? ROP2_TITLE_LCD : rop2TitleLcd(lcdW ?? ROP2_TITLE_LCD.W, lcdH ?? ROP2_TITLE_LCD.H);
  return {
    kind: 'rop2-menu-frame-back',
    draws: [
      { kind: 'clear', x: 0, y: 0, w: lcd.W, h: lcd.H, color: '#000000' }, // drawBack 0x63a30
      { kind: 'sprite', sprite: 'TITLE', action: ROP2_TITLE_MOTIONS.staticBackdrop, dir: 0, cell: backdropCell | 0, x: lcd.CX, y: lcd.CY, flags: 0x12 }, // 0x63a6c mov r2,#3
    ],
  };
}

/**
 * @param {any} state
 * @param {TitleLcdWords} opts
 * @returns {any}
 */
export function describeRoP2MainMenuDraw(state = {}, opts = {}) {
  const { lcdW, lcdH } = opts;
  const mots = state.rowMots ?? [];
  const cells = state.rowCells ?? [];
  requirePlan(mots.length === 6 && cells.length === 6, 'main menu needs 6 row mots + 6 row cells');
  const lcd = lcdW === undefined && lcdH === undefined ? ROP2_TITLE_LCD : rop2TitleLcd(lcdW ?? ROP2_TITLE_LCD.W, lcdH ?? ROP2_TITLE_LCD.H);
  const draws = describeRoP2MenuFrameBackDraw({ backdropCell: state.backdropCell ?? 0 }, { lcdW, lcdH }).draws; // MenuFrame_drawBack 0x639f8
  for (let i = 0; i < 6; i += 1) {
    const r = ROP2_MAIN_MENU_ROWS[i];
    const x = lcd === ROP2_TITLE_LCD ? r.origin.x : lcd.CX + ROP2_MAIN_MENU_X[i];
    const y = lcd === ROP2_TITLE_LCD ? r.origin.y : lcd.CY + ROP2_MAIN_MENU_Y[i];
    draws.push({ kind: 'sprite', sprite: 'MAIN', action: mots[i] | 0, dir: 0, cell: cells[i] | 0, x, y, flags: 0x12 });
  }
  return { kind: 'rop2-main-menu', draws };
}

/** Start-menu frame. `subTitle` = _iSubTitleIndex (null -> no strip).
 *  Backdrop is the notebook `menu-backdrop` MARKER (GameMenu_drawBack
 *  0x47fd4) — the title painter audits it but never paints it; the host
 *  paints the proven menu-frame ops (backdrop-blend + backdrop-scanlines +
 *  covers) underneath via paintRoP2HostBackdrop (host/backdrop.js). */
/**
 * @param {{ sel?: number, texts?: string[], subTitle?: (number|null), subCell?: number, lcdW?: number, lcdH?: number }} opts
 * @returns {any}
 */
export function describeRoP2StartMenuDraw(opts = {}) {
  const { sel = 0, texts = [], subTitle = 0, subCell = 0, lcdW, lcdH } = opts;
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const g = rop2StartMenuGeom(lcd);
  requirePlan(texts.length === g.count, 'start menu needs 4 labels');
  /** @type {any[]} */ const draws = [{ kind: 'menu-backdrop' }];
  if (subTitle !== null) draws.push(subTitleOp(subTitle, subCell, lcd));
  for (let i = 0; i < g.count; i += 1) {
    const y = g.rowYs[i];
    const s = i === sel;
    draws.push({ kind: 'sel-rect', x: g.rect.centreX, y, w: s ? g.rect.wSelected : g.rect.wUnselected, h: g.rect.h, anchor: g.rect.anchor, selected: s }); // 0x73fec drawMenuSelRect
    draws.push({ kind: 'text', x: g.text.x, y: y + g.text.dy, text: texts[i], color: s ? g.text.colorSelected : g.text.colorUnselected, mode: g.text.mode }); // 0x7403c HF_DrawTextAnchorH
  }
  return { kind: 'rop2-start-menu', sel, draws };
}

/** Confirm popup frame (NewGame_Render 0x75650 order). `bodyText` is the raw
 *  t/T_MAINM string (';' breaks lines). `rowLabels` = caller [yes, no]
 *  strings (t/T_SYS 0/1; delete-notice: ['OK']). `infoLines` = caller
 *  [floor/room, hero/time] strings, or null when the pre-game save readers
 *  cannot supply them (the frame still paints; the plan notes
 *  'save-info-unavailable' BY NAME instead of inventing the values). */
/** `{lcdW,lcdH}` threads the LIVE display words (native NewGame_Render reads
 *  _lcdG for every rect); omitted = the 240x400 reference geometry. */
/**
 * @param {{ sel?: number, bodyText?: string, deleteNotice?: boolean, subTitle?: (number|null), subCell?: number, rowLabels?: any, infoLines?: any, lcdW?: number, lcdH?: number }} opts
 * @returns {any}
 */
export function describeRoP2ConfirmDraw(opts = {}) {
  const { sel = 1, bodyText = '', deleteNotice = false, subTitle = null, subCell = 0, rowLabels = null, infoLines = null, lcdW, lcdH } = opts;
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const c = lcd === ROP2_TITLE_LCD ? ROP2_CONFIRM_POPUP : rop2ConfirmPopupGeom(lcd);
  /** @type {any[]} */ const draws = [{ kind: 'menu-backdrop' }]; // GameMenu_drawBack @0x75664 — host paints it (see start-menu note)
  if (subTitle !== null) draws.push(subTitleOp(subTitle, subCell, lcd)); // 0x75668
  draws.push({ kind: 'round-frame', x: c.info.x, y: c.info.y, w: c.info.w, h: c.info.h }); // 0x7566c
  /** @type {string[]} */ const notes = [];
  const info = Array.isArray(infoLines) ? infoLines.filter((s) => String(s ?? '').length > 0) : [];
  if (info.length === 0) notes.push('save-info-unavailable:floor/room/time (pre-game save readers)');
  else {
    info.slice(0, 2).forEach((text, i) => draws.push({
      kind: 'text', x: c.infoLines.x, y: i === 0 ? c.infoLines.y0 : c.infoLines.y1,
      text: String(text), color: c.infoLines.color, mode: c.infoLines.mode,
    })); // 0x7575c / 0x75830 HF_DrawTextAnchorH mode 1
  }
  draws.push({ kind: 'popup-frame', ...c.band }); // 0x75840 drawPopupFrame_XYWH
  const lines = String(bodyText).split(';').filter((s) => s.length > 0);
  const msgY = deleteNotice ? c.noticeMsgY : c.msg.y;
  lines.forEach((text, i) => draws.push({ kind: 'text', x: c.msg.x, y: msgY + i * c.msg.lineHeight, text, color: c.msg.color, mode: c.msg.mode })); // 0x75864 drawPopupOnlyMsgY
  const zone = deleteNotice ? c.rows.deleteNotice : null;
  const rowXs = deleteNotice ? [zone.x] : [c.rows.entry0x, c.rows.entry1x];
  rowXs.forEach((x, i) => draws.push({
    kind: 'sel-rect',
    x: x + c.rows.w / 2,
    y: c.rows.y,
    w: c.rows.w,
    h: c.rows.h,
    anchor: 0x11,
    // NewGame_Render @0x75a20 passes selected=1 to MenuFrame_drawMenuSelRect (0x75a3c)
    selected: Boolean(deleteNotice || i === sel),
  }));
  const labels = Array.isArray(rowLabels) ? rowLabels : [];
  if (deleteNotice) {
    if (String(labels[0] ?? '').length > 0) {
      draws.push({ kind: 'text', x: c.noticeLabel.x, y: c.noticeLabel.y, text: String(labels[0]), color: c.noticeLabel.color, mode: c.noticeLabel.mode }); // 0x75a50 Text(0,16)
    }
  } else {
    const xs = [c.rowLabels.x0, c.rowLabels.x1];
    labels.slice(0, 2).forEach((label, i) => {
      if (String(label ?? '').length === 0) return;
      draws.push({
        kind: 'text', x: xs[i], y: c.rowLabels.y, text: String(label),
        color: i === sel ? c.rowLabels.colorSelected : c.rowLabels.colorUnselected, mode: c.rowLabels.mode,
      }); // 0x75950 HF_DrawTextAnchorH mode 1
    });
  }
  return { kind: 'rop2-confirm', sel, deleteNotice, draws, notes };
}

/**
 * @param {number} action
 * @param {number} cell
 * @param {TitleLcd} lcd
 * @returns {any}
 */
function subTitleOp(action, cell = 0, lcd = ROP2_TITLE_LCD) {
  requirePlan(Number.isInteger(action) && action >= 0 && action < ROP2_SUBTITLE.actions, `bad sub-title index ${action}`);
  requirePlan(Number.isInteger(cell) && cell >= 0 && cell < ROP2_SUBTITLE.cells, `bad sub-title cell ${cell}`);
  return {
    kind: 'sprite',
    sprite: 'M_SUB',
    action,
    dir: 0,
    cell,
    x: lcd.CX,
    y: lcd.CY - 0x4e,
    flags: ROP2_SUBTITLE.flags,
  };
}

/* --------------------------------------------------------------- validate */

export { subTitleOp };
