// @ts-check
/* RoP2 title — split module: secondary-describe.js. See ../title.js facade for the full native-source notes. */

import { layoutRoP2Text, rop2HfGetWidth, ROPE2_COLOR } from '../text.js';

import {
  ROP2_QUIT_APP,
  rop2QuitAppGeom,
  rop2NetPopupGeom,
  ROP2_NET_POPUP,
  TITLE_ROW_LINE_STEP,
  ROP2_CASH_SHOP,
  rop2CashShopGeom,
  rop2CashOfflineGeom,
  ROP2_CASH_OFFLINE,
} from './secondary-geometry.js';
import { requirePlan, ROP2_TITLE_LCD, resolveTitleLcd, rop2TitleLcd } from './geometry.js';
import { subTitleOp } from './describe-core.js';
/**
 * @param {any} opts
 * @returns {any[]}
 */
function rowPairOps(opts) {
  const { rows, labels, selIsYes, yesText, noText, notes, bankName } = opts;
  const pair = [
    { x: rows.x0, text: yesText, selected: selIsYes },
    { x: rows.x1, text: noText, selected: !selIsYes },
  ];
  /** @type {any[]} */ const draws = pair.map(({ x, selected }) => ({
    kind: 'sel-rect', x, y: rows.y, w: rows.w, h: rows.h, anchor: rows.anchor, selected,
  }));
  pair.forEach(({ x, text, selected }, i) => {
    if (String(text ?? '').length === 0) {
      notes.push(`text-missing:${bankName}#${labels.ids[i]} (yes/no row label)`);
      return;
    }
    draws.push({
      kind: 'text', x, y: labels.y, text: String(text),
      color: selected ? labels.colorSelected : labels.colorUnselected, mode: labels.mode,
    });
  });
  return draws;
}

const POPUP_COLOR_ESCAPE = new Map(Object.entries(ROPE2_COLOR).map(([esc, col]) => [col, esc]));

/**
 * @param {ReadonlyArray<any>} items
 * @param {string} defaultColor
 * @returns {string}
 */
function formatPopupLineWithColors(items, defaultColor = '#ffffff') {
  let str = '';
  let curColor = defaultColor;
  for (const it of items) {
    const itemColor = it.color ?? defaultColor;
    if (itemColor !== curColor) {
      const escapeChar = POPUP_COLOR_ESCAPE.get(itemColor);
      if (escapeChar) {
        str += escapeChar;
        curColor = itemColor;
      }
    }
    str += it.char ?? '';
  }
  return str;
}

/**
 * @param {any} msg
 * @param {string} bodyText
 * @param {string} bodyName
 * @param {string[]} notes
 * @returns {any[]}
 */
function popupBodyOps(msg, bodyText, bodyName, notes) {
  const width = msg.strWidth ?? 200;
  const defaultColor = msg.color ?? '#ffffff';
  const laid = layoutRoP2Text(String(bodyText), { width, maxLines: 99, lineHeight: msg.lineHeight ?? 16, defaultColor });
  const lines = (laid?.pages?.[0]?.lines ?? []).map((l) => formatPopupLineWithColors(l.items, defaultColor));
  if (lines.length === 0) notes.push(`text-missing:${bodyName} (popup body)`);
  return lines.map((text, i) => ({
    kind: 'text', x: msg.x, y: msg.y + i * (msg.lineHeight ?? 16), text, color: msg.color, mode: msg.mode,
  }));
}

/** NetMenu consent/failure frame. `netState` 0/1 (60 renders as 0's msg row);
 *  `askConn` = _isAskConn cursor byte (0 cursor on 아니오, 1 on 예);
 *  `bodyText` = raw T_MAINM string; `labels` = [yes, no] strings. */
/**
 * @param {{ netState?: number, askConn?: number, bodyText?: string, labels?: any, subCell?: number, lcdW?: number, lcdH?: number }} opts
 * @returns {any}
 */
export function describeRoP2NetPopupDraw(opts = {}) {
  const { netState = 0, askConn = 0, bodyText = '', labels = null, subCell = 0, lcdW, lcdH } = opts;
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const p = lcd === ROP2_TITLE_LCD ? ROP2_NET_POPUP : rop2NetPopupGeom(lcd);
  requirePlan(netState === 0 || netState === 1 || netState === 60, `net popup state ${netState}`);
  requirePlan(askConn === 0 || askConn === 1, `net popup cursor ${askConn}`);
  /** @type {string[]} */ const notes = [];
  const draws = [{ kind: 'menu-backdrop' }];
  draws.push(subTitleOp(p.subTitle, subCell, lcd));
  draws.push({ kind: 'popup-frame', ...p.band });
  const msg = { ...p.msg, y: netState === 1 ? p.msg.y1 : p.msg.y0 };
  const bodyId = netState === 1 ? p.bodyIds.failed : (netState === 60 ? p.bodyIds.limit : p.bodyIds.consent);
  draws.push(...popupBodyOps(msg, bodyText, `${p.bodyBank}#${bodyId}`, notes));
  const [yesText, noText] = Array.isArray(labels) ? labels : [];
  draws.push(...rowPairOps({ rows: p.rows, labels: p.labels, selIsYes: askConn === 1, yesText, noText, notes, bankName: p.labels.bank }));
  return { kind: 'rop2-net-popup', netState, askConn, draws, notes };
}

/** Native ownership byte for one cash-shop row (drawCash 0x6b370). */
/**
 * @param {any[]} own
 * @param {number} i
 * @returns {boolean}
 */
function cashShopOwnedRow(own, i) {
  return own[i] === true || own[i] === 1;
}

/** Price/owned-label text op for one cash-shop row, or its missing note. */
/**
 * @param {any} ctx
 * @returns {void}
 */
function appendCashShopPriceOp(ctx) {
  const { draws, notes, p, y, selected, ownedRow, price, ownedLabel } = ctx;
  const priceText = ownedRow ? String(ownedLabel ?? '') : String(price ?? '');
  if (priceText.length === 0) {
    notes.push(`text-missing:t/T_CASH#${ownedRow ? 3 : 2} (cash price/owned)`);
    return;
  }
  // NetMenu_drawCash @0x6b448-0x6b4ac: an owned row's T_CASH[3] 보유
  // uses HF_SetColor(0x7b986b); unowned uses selected white / plain #565656.
  const priceColor = ownedRow
    ? (p.price.owned ?? '#7b986b')
    : (selected ? p.price.selected : p.price.plain);
  draws.push({ kind: 'text', x: p.price.x, y: y + p.price.dy, text: priceText, color: priceColor, mode: p.price.mode });
}

/** All ops for one cash-shop row (alpha-rect + icon + name + price). */
/**
 * @param {any} ctx
 * @returns {void}
 */
function appendCashShopRow(ctx) {
  const { draws, notes, p, i, sel, names, own, price, ownedLabel } = ctx;
  const selected = i === sel;
  const ownedRow = cashShopOwnedRow(own, i);
  const y = p.rows.y + p.rows.step * i;
  draws.push({
    kind: 'alpha-rect', x: p.rows.x, y, w: p.rows.w, h: p.rows.h,
    alphaPct: p.rows.alphaPct, rgb: selected ? '#7a7d6d' : (ownedRow ? '#333333' : '#383c32'),
  });
  draws.push({ kind: 'image', bank: p.icon.bank, child: p.icon.child0 + i, x: p.icon.x, y: y + p.icon.dy, anchor: p.icon.anchor, alpha: 0xff });
  if (String(names[i] ?? '').length > 0) {
    draws.push({ kind: 'text', x: p.name.x, y: y + p.name.dy, text: String(names[i]), color: selected ? p.name.selected : p.name.plain, mode: p.name.mode });
  } else notes.push(`text-missing:t/T_CASH#${i} (cash item)`);
  appendCashShopPriceOp({ draws, notes, p, y, selected, ownedRow, price, ownedLabel });
}

/** The cash-shop description box for the selected row; suppressed when sel < 0. */
/**
 * @param {any} ctx
 * @returns {void}
 */
function appendCashShopDescription(ctx) {
  const { draws, notes, p, sel, dsc } = ctx;
  if (sel < 0) return;
  draws.push({ kind: 'dsc-box', x: p.dsc.x, y: p.dsc.y, w: p.dsc.w, h: p.dsc.h });
  const body = String(dsc[sel] ?? '');
  if (body.length === 0) {
    notes.push(`text-missing:t/T_CASH#${4 + sel} (cash description)`);
    return;
  }
  body.split(';').forEach((text, i) => {
    if (text.length > 0) draws.push({ kind: 'text', x: p.dsc.textX, y: p.dsc.textY + i * TITLE_ROW_LINE_STEP, text, color: '#ffffff', mode: 'left' });
  });
}

/** Cash shop (NetMenu state 30).  `labels` are T_CASH[0..1], `price` is
 * T_CASH[2], and descriptions are T_CASH[4..5]. `owned` is the per-row
 * native ownership byte (drawCash 0x6b370 reads it; zero branches to
 * 0x6b984): an owned unselected row fills #333333 (0x6b9c8), a
 * clear-owned (unowned) one #383c32 (0x6b9dc); selected is #7a7d6d
 * (0x6b9d4) either way. An owned row prints T_CASH[3] (보유) in place of
 * the price (0x6b454..0x6b468); `sel === -1` is the native both-owned state
 * (NetMenu_OnStateMsgOpen 0x6c9c8..0x6c9f4 stores -1): no row is selected
 * and the description box is suppressed (0x6b8e4..0x6b908). */
/**
 * @param {{ sel?: number, labels?: any, price?: string, ownedLabel?: string, descriptions?: any, owned?: any, subCell?: number, lcdW?: number, lcdH?: number }} opts
 * @returns {any}
 */
export function describeRoP2CashShopDraw(opts = {}) {
  const { sel = 0, labels = null, price = '', ownedLabel = '', descriptions = null, owned = null, subCell = 0, lcdW, lcdH } = opts;
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const p = lcd === ROP2_TITLE_LCD ? ROP2_CASH_SHOP : rop2CashShopGeom(lcd);
  requirePlan(Number.isInteger(sel) && sel >= -1 && sel < p.count, `cash shop cursor ${sel}`);
  const names = Array.isArray(labels) ? labels : [];
  const dsc = Array.isArray(descriptions) ? descriptions : [];
  const own = Array.isArray(owned) ? owned : [];
  /** @type {string[]} */ const notes = [];
  const draws = [{ kind: 'menu-backdrop' }, subTitleOp(p.subTitle, subCell, lcd)];
  for (let i = 0; i < p.count; i += 1) {
    appendCashShopRow({ draws, notes, p, i, sel, names, own, price, ownedLabel });
  }
  appendCashShopDescription({ draws, notes, p, sel, dsc });
  return { kind: 'rop2-cash-shop', cashState: 30, sel, owned: [cashShopOwnedRow(own, 0), cashShopOwnedRow(own, 1)], draws, notes };
}

/** Cash-shop offline frame (NetMenu state 35). `cashBuy` = _isCashBuy cursor
 *  byte (native always arrives 1 — the attempt needed 예; 0 cursor on 아니오);
 *  `bodyText` = raw T_CASH[11] string; `labels` = [yes, no] strings. */
/**
 * @param {{ cashBuy?: number, bodyText?: string, labels?: any, subCell?: number, lcdW?: number, lcdH?: number }} opts
 * @returns {any}
 */
export function describeRoP2CashOfflineDraw(opts = {}) {
  const { cashBuy = 1, bodyText = '', labels = null, subCell = 0, lcdW, lcdH } = opts;
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const p = lcd === ROP2_TITLE_LCD ? ROP2_CASH_OFFLINE : rop2CashOfflineGeom(lcd);
  requirePlan(cashBuy === 0 || cashBuy === 1, `cash offline cursor ${cashBuy}`);
  /** @type {string[]} */ const notes = [];
  const draws = [{ kind: 'menu-backdrop' }, subTitleOp(p.subTitle, subCell, lcd)];
  draws.push({ kind: 'popup-frame', ...p.band });
  draws.push(...popupBodyOps(p.msg, bodyText, `${p.bodyBank}#${p.bodyId}`, notes));
  const [yesText, noText] = Array.isArray(labels) ? labels : [];
  draws.push(...rowPairOps({ rows: p.rows, labels: p.labels, selIsYes: cashBuy === 1, yesText, noText, notes, bankName: p.labels.bank }));
  return { kind: 'rop2-cash-offline', cashBuy, draws, notes };
}

/** NetMenu_buySuc 0x6ab28 success screens (states 37/38, drawCash
 *  0x6b1a4): frame (0,CY-0x27=161,W,0x31=49) style 1 alpha 0x50; the bought
 *  item icon ItemData_DrawItemIcon(130+item) centred at (CX-0x35=67,
 *  161+0x15=182); its T_CASH[0/1] name centred at (CX+0xa=130, 172); the
 *  T_CASH[9] line at (130,188); a black 80% band (0,CY+0x6d=309,W,0x1c=28);
 *  and T_CASH[10] centred at (CX,318). No cancel band (the 0x6b304 tail
 *  returns without drawCancel). */
export const ROP2_CASH_SUCCESS = Object.freeze({
  subTitle: 10,
  band: Object.freeze({ x: 0, y: ROP2_TITLE_LCD.CY - 0x27, w: ROP2_TITLE_LCD.W, h: 0x31, style: 1, alphaPct: 0x50 }),
  icon: Object.freeze({ bank: 'I', base: 130, x: ROP2_TITLE_LCD.CX - 0x35, y: ROP2_TITLE_LCD.CY - 0x27 + 0x15, anchor: 0x12 }),
  name: Object.freeze({ x: ROP2_TITLE_LCD.CX + 0xa, y: ROP2_TITLE_LCD.CY - 0x27 + 0xb, color: '#e8ad4a', mode: 'center' }),
  line: Object.freeze({ x: ROP2_TITLE_LCD.CX + 0xa, y: ROP2_TITLE_LCD.CY - 0x27 + 0x1b, color: '#ffffff', mode: 'center' }),
  noticeBand: Object.freeze({ x: 0, y: ROP2_TITLE_LCD.CY + 0x6d, w: ROP2_TITLE_LCD.W, h: 0x1c, alphaPct: 0x50, rgb: '#000000' }),
  note: Object.freeze({ x: ROP2_TITLE_LCD.CX, y: ROP2_TITLE_LCD.CY + 0x76, color: '#ffffff', mode: 'center' }),
});

/**
 * @param {any} lcd
 * @returns {any}
 */
function rop2CashSuccessGeom(lcd = ROP2_TITLE_LCD) {
  if (lcd === ROP2_TITLE_LCD) return ROP2_CASH_SUCCESS;
  const { W, CX, CY } = lcd;
  return Object.freeze({
    ...ROP2_CASH_SUCCESS,
    band: Object.freeze({ ...ROP2_CASH_SUCCESS.band, y: CY - 0x27, w: W }),
    icon: Object.freeze({ ...ROP2_CASH_SUCCESS.icon, x: CX - 0x35, y: CY - 0x27 + 0x15 }),
    name: Object.freeze({ ...ROP2_CASH_SUCCESS.name, x: CX + 0x0a, y: CY - 0x27 + 0x0b }),
    line: Object.freeze({ ...ROP2_CASH_SUCCESS.line, x: CX + 0x0a, y: CY - 0x27 + 0x1b }),
    noticeBand: Object.freeze({ ...ROP2_CASH_SUCCESS.noticeBand, y: CY + 0x6d, w: W }),
    note: Object.freeze({ ...ROP2_CASH_SUCCESS.note, x: CX, y: CY + 0x76 }),
  });
}

/**
 * @param {{ item?: number, name?: string, lineText?: string, noteText?: string, subCell?: number, lcdW?: number, lcdH?: number }} opts
 * @returns {any}
 */
export function describeRoP2CashSuccessDraw(opts = {}) {
  const { item = 0, name = '', lineText = '', noteText = '', subCell = 0, lcdW, lcdH } = opts;
  requirePlan(item === 0 || item === 1, `cash success item ${item}`);
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const p = rop2CashSuccessGeom(lcd);
  /** @type {string[]} */ const notes = [];
  const draws = [{ kind: 'menu-backdrop' }, subTitleOp(p.subTitle, subCell, lcd)];
  draws.push({ kind: 'popup-frame', ...p.band });
  draws.push({ kind: 'image', bank: p.icon.bank, child: p.icon.base + item, x: p.icon.x, y: p.icon.y, anchor: p.icon.anchor });
  if (String(name).length > 0) draws.push({ kind: 'text', ...p.name, text: String(name) });
  else notes.push(`text-missing:t/T_CASH#${item} (bought key name)`);
  if (String(lineText).length > 0) draws.push({ kind: 'text', ...p.line, text: String(lineText) });
  else notes.push('text-missing:t/T_CASH#9 (owned line)');
  draws.push({ kind: 'alpha-rect', ...p.noticeBand });
  if (String(noteText).length > 0) draws.push({ kind: 'text', ...p.note, text: String(noteText) });
  else notes.push('text-missing:t/T_CASH#10 (success note)');
  return { kind: 'rop2-cash-success', cashState: 37 + item, item, draws, notes };
}

/** Cash purchase detail (NetMenu states 31/32, drawCash 0x6b4fc): the
 *  selected-row header redrawn 5px up — FillRectAlphaRGB
 *  (CX-0x47=49, CY-0x38=144, 0x8e=142, 0x16=22, 0x46, #7a7d6d 0x6b9d4),
 *  the item icon (ItemData_DrawItemIcon 0x56794 at CX-0x34=68, 144+11),
 *  the name Text(7,item) #fdff9a centred at CX-7=113, the price Text(7,2)
 *  white centred at CX+0x2d=165 (both y 144+6=150) — then drawTwoSel with
 *  msg T_CASH[6], 예/아니오, msgY CY-3=197, frame (0, CY-0x13=181, W,
 *  0x6c=108), and the state-30 subtitle 10 (drawCash 0x6b164). `item` is
 *  the chosen shop row (state 31+item). */
export const ROP2_CASH_DETAIL = Object.freeze({
  subTitle: 10,
  headBox: Object.freeze({ x: 49, y: 144, w: 142, h: 22, alphaPct: 0x46, rgb: '#7a7d6d' }),
  icon: Object.freeze({ bank: 'I', base: 130, x: 68, y: 155 }),
  name: Object.freeze({ x: 113, y: 150, color: '#fdff9a', mode: 'center' }),
  price: Object.freeze({ x: 165, y: 150, color: '#ffffff', mode: 'center' }),
  band: Object.freeze({ x: 0, y: 181, w: 240, h: 108, style: 1, alphaPct: 0x50 }),
  msg: Object.freeze({ x: 20, y: 197, color: '#ffffff', mode: 'left', lineHeight: TITLE_ROW_LINE_STEP }),
  rows: Object.freeze({ x0: 82, x1: 158, y: 311, w: 64, h: 17, anchor: 0x11 }),
  labels: Object.freeze({ y: 314, colorSelected: '#ffffff', colorUnselected: '#4c4c4c', mode: 'center', bank: 't/T_SYS', ids: Object.freeze([0, 1]) }),
});

/**
 * @param {any} lcd
 * @returns {any}
 */
function rop2CashDetailGeom(lcd = ROP2_TITLE_LCD) {
  if (lcd === ROP2_TITLE_LCD) return ROP2_CASH_DETAIL;
  const { W, CX, CY } = lcd;
  return Object.freeze({
    ...ROP2_CASH_DETAIL,
    headBox: Object.freeze({ ...ROP2_CASH_DETAIL.headBox, x: CX - 0x47, y: CY - 0x38 }),
    icon: Object.freeze({ ...ROP2_CASH_DETAIL.icon, x: CX - 0x34, y: CY - 0x2d }),
    name: Object.freeze({ ...ROP2_CASH_DETAIL.name, x: CX - 7, y: CY - 0x32 }),
    price: Object.freeze({ ...ROP2_CASH_DETAIL.price, x: CX + 0x2d, y: CY - 0x32 }),
    band: Object.freeze({ ...ROP2_CASH_DETAIL.band, y: CY - 0x13, w: W }),
    msg: Object.freeze({ ...ROP2_CASH_DETAIL.msg, y: CY - 3, strWidth: W - 40 }),
    rows: Object.freeze({ ...ROP2_CASH_DETAIL.rows, x0: CX - 0x26, x1: CX + 0x26, y: CY + 0x6f }),
    labels: Object.freeze({ ...ROP2_CASH_DETAIL.labels, y: CY + 0x72 }),
  });
}

/**
 * @param {{ item?: number, name?: string, price?: string, msgText?: string, labels?: any, cashBuy?: number, subCell?: number, lcdW?: number, lcdH?: number }} opts
 * @returns {any}
 */
export function describeRoP2CashDetailDraw(opts = {}) {
  const { item = 0, name = '', price = '', msgText = '', labels = null, cashBuy = 1, subCell = 0, lcdW, lcdH } = opts;
  requirePlan(item === 0 || item === 1, `cash detail item ${item}`);
  requirePlan(cashBuy === 0 || cashBuy === 1, `cash detail cursor ${cashBuy}`);
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const p = rop2CashDetailGeom(lcd);
  /** @type {string[]} */ const notes = [];
  const draws = [{ kind: 'menu-backdrop' }, subTitleOp(p.subTitle, subCell, lcd)];
  draws.push({ kind: 'alpha-rect', ...p.headBox });
  // ItemData_DrawItemIcon @0x56794 passes anchor 0x12 to Gbm_DrawGbmImg
  // (@0x567c0..0x567c8): GM_CalcAnchor @0x4ad64 subtracts w>>1/h>>1.
  draws.push({ kind: 'image', bank: p.icon.bank, child: p.icon.base + item, x: p.icon.x, y: p.icon.y, anchor: 0x12 });
  draws.push({ kind: 'text', ...p.name, text: name });
  draws.push({ kind: 'text', ...p.price, text: price });
  draws.push({ kind: 'popup-frame', ...p.band });
  draws.push(...popupBodyOps(p.msg, msgText, 't/T_CASH#6', notes));
  const [yesText, noText] = Array.isArray(labels) ? labels : [];
  draws.push(...rowPairOps({ rows: p.rows, labels: p.labels, selIsYes: cashBuy === 1, yesText, noText, notes, bankName: p.labels.bank }));
  return { kind: 'rop2-cash-detail', cashState: 31 + item, item, cashBuy, draws, notes };
}

/** Cash purchase confirms (NetMenu states 33/34): drawTwoSel over the
 *  state-35 frame (0, CY-0x2c=156, W, 0x7a=122 — the shared tail 0x6b6fc)
 *  with per-state msg rows: 33 = msg T_CASH[7], 확인/취소, msgY CY-0xf=185
 *  (0x6b6f8); 34 = msg T_CASH[8], *확인/취소, msgY CY-9=191 (0x6b780).
 *  Rows/labels/cancel match state 35; subtitle 10 draws (0x6b164). */
export const ROP2_CASH_CONFIRM = Object.freeze({
  subTitle: 10,
  band: Object.freeze({ x: 0, y: 156, w: 240, h: 122, style: 1, alphaPct: 0x50 }),
  msgY: Object.freeze({ 33: 185, 34: 191 }),
  rows: Object.freeze({ x0: 82, x1: 158, y: 312, w: 64, h: 17, anchor: 0x11 }),
  // Same shared drawTwoSel tail as state 35 (@0x6b67c): same rows/labels
  // geometry and colors; only the T_CASH label ids differ per variant
  // (33: 12/13, 34: 28/13 — set by the describe from `variant`).
  labels: Object.freeze({ y: 315, colorSelected: '#ffffff', colorUnselected: '#4c4c4c', mode: 'center', bank: 't/T_CASH' }),
});

/**
 * @param {any} lcd
 * @returns {any}
 */
function rop2CashConfirmGeom(lcd = ROP2_TITLE_LCD) {
  if (lcd === ROP2_TITLE_LCD) return ROP2_CASH_CONFIRM;
  const { W, CX, CY } = lcd;
  return Object.freeze({
    ...ROP2_CASH_CONFIRM,
    band: Object.freeze({ ...ROP2_CASH_CONFIRM.band, y: CY - 0x2c, w: W }),
    msgY: Object.freeze({ 33: CY - 0x0f, 34: CY - 9 }),
    msgStrWidth: W - 40,
    rows: Object.freeze({ ...ROP2_CASH_CONFIRM.rows, x0: CX - 0x26, x1: CX + 0x26, y: CY + 0x70 }),
    labels: Object.freeze({ ...ROP2_CASH_CONFIRM.labels, y: CY + 0x73 }),
  });
}

/**
 * @param {{ variant?: number, msgText?: string, labels?: any, cashBuy?: number, subCell?: number, lcdW?: number, lcdH?: number }} opts
 * @returns {any}
 */
export function describeRoP2CashConfirmDraw(opts = {}) {
  const { variant = 33, msgText = '', labels = null, cashBuy = 1, subCell = 0, lcdW, lcdH } = opts;
  requirePlan(variant === 33 || variant === 34, `cash confirm state ${variant}`);
  requirePlan(cashBuy === 0 || cashBuy === 1, `cash confirm cursor ${cashBuy}`);
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const p = rop2CashConfirmGeom(lcd);
  /** @type {string[]} */ const notes = [];
  const draws = [{ kind: 'menu-backdrop' }, subTitleOp(p.subTitle, subCell, lcd)];
  draws.push({ kind: 'popup-frame', ...p.band });
  draws.push(...popupBodyOps({ x: 20, y: p.msgY[variant], color: '#ffffff', mode: 'left', lineHeight: TITLE_ROW_LINE_STEP, strWidth: p.msgStrWidth }, msgText, `t/T_CASH#${variant === 33 ? 7 : 8}`, notes));
  const [yesText, noText] = Array.isArray(labels) ? labels : [];
  const rowLabels = { ...p.labels, ids: variant === 33 ? [12, 13] : [28, 13] };
  draws.push(...rowPairOps({ rows: p.rows, labels: rowLabels, selIsYes: cashBuy === 1, yesText, noText, notes, bankName: p.labels.bank }));
  return { kind: 'rop2-cash-confirm', cashState: variant, cashBuy, draws, notes };
}

/** NetMenu connecting screen (state 2, NetMenu_Render 0x6c2a4): the popup
 *  frame (0, CY-0x3f=137, W, 0x6a=106) style 1 alpha 0x50 (0x6c2bc/
 *  0x6c2cc) plus the SPR_CONN action-0 cell at (CX, CY) anchor 0x12
 *  (SP_drawSprite 0x71fc4; Network_CheckConnTime 0x6978c drives the
 *  async timeout/error path). No subtitle strip on this state; the cancel
 *  corner paints (drawCancel tail 0x6c324). Natively the state-2 touch arm
 *  (0x6a868) runs selectClear only and the key arm (0x6cd78) ignores every
 *  code; owner-approved ROP2-B04 makes that drawn control cancel. `connCell`
 *  cycles 0..3 (SPR_CONN action-0 maxFrame; Render bumps the cell byte every
 *  frame 0x6c31c, drawSprite wraps). */
export const ROP2_NET_CONNECTING = Object.freeze({
  band: Object.freeze({ x: 0, y: ROP2_TITLE_LCD.CY - 0x3f, w: ROP2_TITLE_LCD.W, h: 106, style: 1, alphaPct: 0x50 }),
  sprite: Object.freeze({ sprite: 'CONN', action: 0, dir: 0, x: ROP2_TITLE_LCD.CX, y: ROP2_TITLE_LCD.CY, flags: 0x12 }),
  cells: 4,
  /** Network_CheckConnTime 0x6978c: elapsed > 60000 ms (0xEA60) selects
   *  Network_Error; MyTimer_setFrameRateNet 0x68b58 makes the network menus
   *  run at 5 fps (200 ms per rendered frame, 0x68af8 1000/FPS). */
  offlineTimeoutMs: 60000,
  frameMs: 200,
  // S23 name for the same 5 fps network frame (MyTimer_setFrameRateNet @0x68b58).
  nativeFrameMs: 200,
});

/** NetMenu Render state 2 (0x6c2a4) — ranking and purchase pending share
 *  this frame: popup (0,CY-0x3f,W,0x6a), SPR_CONN action 0 at (CX,CY)
 *  anchor 0x12, then drawCancel. The cell is drawn before the byte is
 *  advanced (`bl SP_drawSprite` 0x6c318, `add r0,#1` 0x6c31c). */
/**
 * @param {{ connCell?: number, lcdW?: number, lcdH?: number }} opts
 * @returns {any}
 */
export function describeRoP2NetConnectingDraw(opts = {}) {
  const { connCell = 0, lcdW, lcdH } = opts;
  requirePlan(Number.isInteger(connCell) && connCell >= 0 && connCell < ROP2_NET_CONNECTING.cells, `conn cell ${connCell}`);
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const p = ROP2_NET_CONNECTING;
  const band = lcd === ROP2_TITLE_LCD ? p.band : { ...p.band, y: lcd.CY - 0x3f, w: lcd.W };
  const sx = lcd === ROP2_TITLE_LCD ? p.sprite.x : lcd.CX;
  const sy = lcd === ROP2_TITLE_LCD ? p.sprite.y : lcd.CY;
  return {
    kind: 'rop2-net-connecting',
    draws: [
      { kind: 'menu-backdrop' },
      { kind: 'popup-frame', ...band },
      { kind: 'sprite', sprite: p.sprite.sprite, action: p.sprite.action, dir: p.sprite.dir, cell: connCell, x: sx, y: sy, flags: p.sprite.flags },
    ],
    notes: [],
  };
}

/** NetMenu Render state 24 (0x6bcc0) — the SMS upload attempt: the SAME
 *  (0,CY-0x3f,W,0x6a) frame but SPR_CONN centred at (CX,CY-0x0a=190), and NO
 *  drawCancel (0x6bd4c jumps straight to the touch tail). Network_CheckConnTime
 *  is the only way out offline (>60000 ms -> Network_Error state 23). */
export const ROP2_NET_SMS_CONNECTING = Object.freeze({
  band: Object.freeze({ x: 0, y: ROP2_TITLE_LCD.CY - 0x3f, w: ROP2_TITLE_LCD.W, h: 106, style: 1, alphaPct: 0x50 }),
  sprite: Object.freeze({ sprite: 'CONN', action: 0, dir: 0, x: ROP2_TITLE_LCD.CX, y: ROP2_TITLE_LCD.CY - 10, flags: 0x12 }),
  cells: 4,
});

/**
 * @param {{ connCell?: number, lcdW?: number, lcdH?: number }} opts
 * @returns {any}
 */
export function describeRoP2SmsConnectingDraw(opts = {}) {
  const { connCell = 0, lcdW, lcdH } = opts;
  requirePlan(Number.isInteger(connCell) && connCell >= 0 && connCell < ROP2_NET_SMS_CONNECTING.cells, `sms conn cell ${connCell}`);
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const p = ROP2_NET_SMS_CONNECTING;
  const band = lcd === ROP2_TITLE_LCD ? p.band : { ...p.band, y: lcd.CY - 0x3f, w: lcd.W };
  const sx = lcd === ROP2_TITLE_LCD ? p.sprite.x : lcd.CX;
  const sy = lcd === ROP2_TITLE_LCD ? p.sprite.y : lcd.CY - 10;
  return {
    kind: 'rop2-net-sms-connecting',
    draws: [
      { kind: 'menu-backdrop' },
      { kind: 'popup-frame', ...band },
      { kind: 'sprite', sprite: p.sprite.sprite, action: p.sprite.action, dir: p.sprite.dir, cell: connCell, x: sx, y: sy, flags: p.sprite.flags },
    ],
    notes: [],
  };
}

/** Title quit frame (QuitApp; subTitle null — the subtitle byte is -1 on the
 *  menu so drawSubMenuTitle draws nothing). `quitV` = _isQuitGame cursor byte
 *  (0 cursor on 아니오 = default, 1 on 예); `bodyText` = raw T_MAINM[37];
 *  `labels` = [yes, no] strings. */
/**
 * @param {{ quitV?: number, bodyText?: string, labels?: any, lcdW?: number, lcdH?: number }} opts
 * @returns {any}
 */
export function describeRoP2QuitAppDraw(opts = {}) {
  const { quitV = 0, bodyText = '', labels = null, lcdW, lcdH } = opts;
  const p = lcdW === undefined && lcdH === undefined
    ? ROP2_QUIT_APP
    : rop2QuitAppGeom(rop2TitleLcd(lcdW ?? ROP2_TITLE_LCD.W, lcdH ?? ROP2_TITLE_LCD.H));
  requirePlan(quitV === 0 || quitV === 1, `quit cursor ${quitV}`);
  /** @type {string[]} */ const notes = [];
  /** @type {any[]} */ const draws = [{ kind: 'menu-backdrop' }];
  draws.push({ kind: 'popup-frame', ...p.band });
  // QuitApp_Render @0x6371c (0x6371c-0x6374c) calls HF_DrawTextAnchorH @0x55f00 once
  // for the entire question at CX=120, Y=189 with anchor 1. Line 0 measures paragraph
  // originX (120 - (w>>1) = 70). Semicolon advances y by 16 and retains paragraph originX.
  const lines = String(bodyText).split(';').filter((s) => s.length > 0);
  if (lines.length === 0) notes.push(`text-missing:${p.bodyBank}#${p.bodyId} (popup body)`);
  const originX = p.msg.x - (rop2HfGetWidth(lines[0] ?? '') >> 1);
  lines.forEach((text, i) => {
    draws.push({
      kind: 'text', x: originX, y: p.msg.y + i * p.msg.lineHeight, text, color: p.msg.color, mode: 'left',
    });
  });
  const [yesText, noText] = Array.isArray(labels) ? labels : [];
  draws.push(...rowPairOps({ rows: p.rows, labels: p.labels, selIsYes: quitV === 1, yesText, noText, notes, bankName: p.labels.bank }));
  return { kind: 'rop2-quit-app', quitV, draws, notes };
}

/* ------------------------------------------------ ResReQ (restart request) */

export { rowPairOps, popupBodyOps };
