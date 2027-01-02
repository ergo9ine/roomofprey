// @ts-check
/* RoP2 title — split module: resreq-help.js. See ../title.js facade for the full native-source notes. */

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

import { requirePlan, ROP2_TITLE_LCD, resolveTitleLcd, ROP2_START_MENU } from './geometry.js';
import { TITLE_ROW_LINE_STEP } from './secondary-geometry.js';
import { rowPairOps, popupBodyOps } from './secondary-describe.js';
import { subTitleOp } from './describe-core.js';
import { pointInZoneRoP2 } from './confirm-hit.js';
/** ResReQ — the title-side RESTART REQUEST frame the restart confirm hands to
 *  on 예 (NewGame_selectNewGame 0x753bc: _iSubTitleIndex 4 with
 *  _iNewMenuState != 0 -> `b ResReQ_OnMsgOpen` 0x75468). NOT a network
 *  surface: ResReQ_OnMsgOpen 0x73000 zeroes _iResReQState/_isRestart and
 *  installs Render 0x74a34 / KeyPressed 0x752d4 / checkTouchPoint 0x72b74.
 *  Render (after GameMenu_drawBack 0x74a40 + drawSubMenuTitle 0x74a44 —
 *  the subtitle byte stays 4 from Restart_OnMsgOpen 0x74de8):
 *   state 0: drawPopupFrame_XYWH(0, CY-0x23, W, 0x5a, style 1, alpha 0x50)
 *     0x74ad4; body T_MAINM[7] (Text_getText(4,7) 0x74a90) white
 *     (0x74ad8) centred at (CX, CY-0xa) 0x74a80/0x74b24; sel-rects
 *     (CX-0x2d / CX+0x2d, CY+0x59, 0x42, 0x10, anchor 0x11) selected =
 *     _isRestart / !_isRestart 0x74b38-0x74b9c; labels Text(0,0)/Text(0,1)
 *     at (CX∓0x2d, CY+0x5c) white when their rect is selected, else 0x4c4c4c
 *     (0x74ba4-0x74bb4); GameMenu_drawCancel 0x74c3c.
 *   state 1: the same frame; body T_MAINM[36] (Text_getText(4,0x24)
 *     0x74c84) at (CX, CY+5) 0x74cc4; ONE selected rect (CX, CY+0x59)
 *     0x74d24; label Text(0,16) 'OK' white at (CX, CY+0x5c) 0x74d68 — NO
 *     drawCancel on this arm.
 *  Touch (0x72b74): state 1 -> ANY tap posts -5 (0x72bb8); state 0 ->
 *  selectClear first (0x72b98), then 예 (CX-0x4e, CY+0x59, 0x42, 0x10)
 *  0x72bf0 and 아니오 (CX+0xc, CY+0x59, 0x42, 0x10) 0x72c58, two-tap on
 *  _isRestart (a tap on the far side only moves it). */
export const ROP2_RESREQ = Object.freeze({
  subTitle: 4, // _iSubTitleIndex left at 4 by Restart_OnMsgOpen @0x74de8
  band: Object.freeze({ x: 0, y: ROP2_TITLE_LCD.CY - 0x23, w: ROP2_TITLE_LCD.W, h: 0x5a, style: 1, alphaPct: 0x50 }),
  msg: Object.freeze({ x: ROP2_TITLE_LCD.CX, y0: ROP2_TITLE_LCD.CY - 0x0a, y1: ROP2_TITLE_LCD.CY + 5, color: '#ffffff', mode: 'center', lineHeight: TITLE_ROW_LINE_STEP }),
  rows: Object.freeze({ y: ROP2_TITLE_LCD.CY + 0x59, h: 0x10, w: 0x42, x0: ROP2_TITLE_LCD.CX - 0x2d, x1: ROP2_TITLE_LCD.CX + 0x2d, anchor: 0x11 }),
  labels: Object.freeze({ y: ROP2_TITLE_LCD.CY + 0x5c, colorSelected: '#ffffff', colorUnselected: '#4c4c4c', mode: 'center', bank: 't/T_SYS', ids: Object.freeze([0, 1]) }),
  okRow: Object.freeze({ x: ROP2_TITLE_LCD.CX, y: ROP2_TITLE_LCD.CY + 0x59, w: 0x42, h: 0x10, anchor: 0x11 }),
  okLabel: Object.freeze({ bank: 't/T_SYS', id: 16, x: ROP2_TITLE_LCD.CX, y: ROP2_TITLE_LCD.CY + 0x5c, color: '#ffffff', mode: 'center' }),
  zones: Object.freeze({
    yes: Object.freeze({ x: ROP2_TITLE_LCD.CX - 0x4e, y: ROP2_TITLE_LCD.CY + 0x59, w: 0x42, h: 0x10 }),
    no: Object.freeze({ x: ROP2_TITLE_LCD.CX + 0x0c, y: ROP2_TITLE_LCD.CY + 0x59, w: 0x42, h: 0x10 }),
  }),
  bodyBank: 't/T_MAINM',
  bodyIds: Object.freeze({ ask: 7, done: 36 }),
});

/** ROP2_RESREQ re-derived from the LIVE _lcdG quad (0x74a78-0x74d68,
 *  zones 0x72bdc-0x72c58). */
/**
 * @param {any} lcd
 * @returns {any}
 */
export function rop2ResReqGeom(lcd = ROP2_TITLE_LCD) {
  const { W, CX, CY } = lcd;
  return Object.freeze({
    ...ROP2_RESREQ,
    band: Object.freeze({ x: 0, y: CY - 0x23, w: W, h: 0x5a, style: 1, alphaPct: 0x50 }),
    msg: Object.freeze({ ...ROP2_RESREQ.msg, x: CX, y0: CY - 0x0a, y1: CY + 5 }),
    rows: Object.freeze({ ...ROP2_RESREQ.rows, y: CY + 0x59, x0: CX - 0x2d, x1: CX + 0x2d }),
    labels: Object.freeze({ ...ROP2_RESREQ.labels, y: CY + 0x5c }),
    okRow: Object.freeze({ ...ROP2_RESREQ.okRow, x: CX, y: CY + 0x59 }),
    okLabel: Object.freeze({ ...ROP2_RESREQ.okLabel, x: CX, y: CY + 0x5c }),
    zones: Object.freeze({
      yes: Object.freeze({ x: CX - 0x4e, y: CY + 0x59, w: 0x42, h: 0x10 }),
      no: Object.freeze({ x: CX + 0x0c, y: CY + 0x59, w: 0x42, h: 0x10 }),
    }),
  });
}

/** ResReQ state-0 hit test: 'yes' | 'no' | -1 (native scan order 예 then
 *  아니오, 0x72c18 / 0x72c78). */
/**
 * @param {number} x
 * @param {number} y
 * @param {TitleLcdWords} opts
 * @returns {(string|number)}
 */
export function resReqZoneAt(x, y, opts = {}) {
  const { lcdW, lcdH } = opts;
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const g = lcd === ROP2_TITLE_LCD ? ROP2_RESREQ : rop2ResReqGeom(lcd);
  if (pointInZoneRoP2(x, y, g.zones.yes)) return 'yes';
  if (pointInZoneRoP2(x, y, g.zones.no)) return 'no';
  return -1;
}

/**
 * @param {number} resState
 * @param {any} penColor
 * @param {number} frame
 * @param {string} defaultColor
 * @param {any} policy
 * @returns {string}
 */
function resolveResReqMsgColor(resState, penColor, frame, defaultColor, policy) {
  if (resState !== 1) return defaultColor;
  const inherited = penColor ?? (frame === 0 ? '#4c4c4c' : defaultColor);
  if (inherited !== defaultColor
    && applyRoP2Patch(resolveRoP2PatchPolicy(policy), 'ROP2-B21', 'ResReQ_Render:explicit-white-body-pen', { inherited, frame })) {
    return defaultColor;
  }
  return inherited;
}

/** ResReQ frame. `resState` = _iResReQState (0 ask / 1 done); `isRestart` =
 *  the _isRestart cursor byte (0 = cursor on 아니오, the OnMsgOpen seed);
 *  `bodyText` = raw T_MAINM[7] (state 0) or T_MAINM[36] (state 1);
 *  `labels` = [예, 아니오] (state 0) or ['OK'] (state 1). */
/**
 * @param {{ resState?: number, isRestart?: number, bodyText?: string, labels?: any, subCell?: number, frame?: number, penColor?: string, policy?: any, lcdW?: number, lcdH?: number }} opts
 * @returns {any}
 */
export function describeRoP2ResReqDraw(opts = {}) {
  const { resState = 0, isRestart = 0, bodyText = '', labels = null, subCell = 0, frame = 0, penColor = undefined, policy = null, lcdW, lcdH } = opts;
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const p = lcd === ROP2_TITLE_LCD ? ROP2_RESREQ : rop2ResReqGeom(lcd);
  requirePlan(resState === 0 || resState === 1, `resreq state ${resState}`);
  requirePlan(isRestart === 0 || isRestart === 1, `resreq cursor ${isRestart}`);
  /** @type {string[]} */ const notes = [];
  const draws = [{ kind: 'menu-backdrop' }, subTitleOp(p.subTitle, subCell, lcd)];
  draws.push({ kind: 'popup-frame', ...p.band });
  // ORIGINAL-BUG P2-S15-13: ResReQ_Render 0x74cb4-0x74cf8 draws state-1 body before HF_SetColor inheriting grey #4c4c4c on frame 0
  // ORIGINAL-BUG P2-S08-11: ResReQ completion draws its first frame with the inherited unselected (grey) pen colour (816779519)
  // ORIGINAL-BUG P2-S09-13: ResReQ_Render 0x74cb4-0x74cf8 draws the state-1 body before any HF_SetColor
  const msgColor = resolveResReqMsgColor(resState, penColor, frame, p.msg.color, policy);
  const msg = { ...p.msg, y: resState === 1 ? p.msg.y1 : p.msg.y0, color: msgColor };
  const bodyId = resState === 1 ? p.bodyIds.done : p.bodyIds.ask;
  draws.push(...popupBodyOps(msg, bodyText, `${p.bodyBank}#${bodyId}`, notes));
  const texts = Array.isArray(labels) ? labels : [];
  if (resState === 0) {
    draws.push(...rowPairOps({ rows: p.rows, labels: p.labels, selIsYes: isRestart === 1, yesText: texts[0], noText: texts[1], notes, bankName: p.labels.bank }));
  } else {
    draws.push({ kind: 'sel-rect', x: p.okRow.x, y: p.okRow.y, w: p.okRow.w, h: p.okRow.h, anchor: p.okRow.anchor, selected: true }); // @0x74d24 (r5 = 1)
    if (String(texts[0] ?? '').length > 0) {
      draws.push({ kind: 'text', x: p.okLabel.x, y: p.okLabel.y, text: String(texts[0]), color: p.okLabel.color, mode: p.okLabel.mode });
    } else notes.push(`text-missing:${p.okLabel.bank}#${p.okLabel.id} (OK label)`);
  }
  return { kind: 'rop2-resreq', resState, isRestart, frame, cancel: resState === 0, draws, notes };
}

/** MenuFrame_keyUpDown 0x616e0 -> MenuFrame_shiftRow 0x615d0 over the
 *  one-column _startMenu (setMenu(_startMenu, 4, 1, 4) 0x75184: total 4,
 *  cols 1, maxLine 4), WITHOUT the clamp the notebook helper adds — the
 *  phantom touch cursor 4/5 (0x73ebc) survives the arithmetic exactly as on
 *  the device: UP from 5 lands on 4, DOWN from 4/5 wraps to 1/2. */
/**
 * @param {number} sel
 * @param {string} dir
 * @returns {number}
 */
export function startMenuShiftRow(sel, dir) {
  const total = ROP2_START_MENU.count;
  const maxLine = total; // (total + cols - 1) / cols with cols 1 (@0x615ac)
  if (dir === 'up') {
    if (sel >= 1) return sel - 1; // @0x61600 cur >= [3] -> cur -= [3]
    const wrapped = (maxLine - 1) + sel; // @0x61628 mla
    return wrapped >= total ? total - 1 : wrapped; // @0x61634 cmp [1] / subge
  }
  if (total - 1 > sel) return sel + 1; // @0x61660 ([1]-[3]) > cur -> cur += [3]
  const wrapped = (1 - maxLine) + sel; // @0x61678 mla (1-maxLine)
  return (wrapped & 0x80) !== 0 || wrapped < 0 ? total - 1 : wrapped; // @0x61680 tst #0x80 -> [1]-1
}

/** Title-side HelpMenu frame (HelpMenu_Render 0x485d8 order: drawBack ->
 *  drawSubMenuTitle(2) -> frame (0,145,240,180) -> header T_HELP[0] at
 *  (120,156) -> 8 CMENU tab glyphs (74+12i, 180) -> body page -> drawCancel).
 *  `geom` = the committed ROP2_HELPMENU slices (passed by the host — this
 *  module cannot import secondary.js, it imports this module); `header` =
 *  T_HELP[0]; `lines` = the current page's laid lines. `special` carries
 *  the section-6/7 tables ({ product, version }) the same way: section 7
 *  skips drawPageText for the fixed product table (0x48754 beq) and
 *  section 6 appends the white version label (0x48764 beq). */
/**
 * @param {any} page
 * @param {number} dx
 * @param {number} dy
 * @returns {any}
 */
function shiftHelpProductPage(page, dx, dy) {
  return {
    ...page,
    rect: { ...page.rect, x: page.rect.x + dx, y: page.rect.y + dy },
    lines: page.lines.map((/** @type {any} */ seg) => { const [x1, y1, x2, y2] = seg; return [x1 + dx, y1 + dy, x2 + dx, y2 + dy]; }),
    items: page.items.map((/** @type {any} */ item) => { const [x, y, color, text] = item; return [x + dx, y + dy, color, text]; }),
  };
}

/**
 * @param {any} geom
 * @param {any} special
 * @param {any} lcd
 * @returns {any}
 */
function resolveTitleHelpContext(geom, special, lcd) {
  if (lcd === ROP2_TITLE_LCD) return { g: geom, sp: special };
  const dx = lcd.CX - ROP2_TITLE_LCD.CX;
  const dy = lcd.CY - ROP2_TITLE_LCD.CY;
  const g = {
    ...geom,
    frame: { ...geom.frame, x: 0, y: lcd.CY - 0x37, w: lcd.W },
    header: { ...geom.header, x: lcd.CX, y: lcd.CY - 0x2c },
    tabs: { ...geom.tabs, x0: lcd.CX - 0x2e, y: lcd.CY - 0x14 },
    body: { ...geom.body, x: lcd.CX - 0x60, y: lcd.CY + 0x0c },
    scrollbar: geom.scrollbar ? { ...geom.scrollbar, x: lcd.CX + 0x66, y: lcd.CY + 0x16 } : geom.scrollbar,
  };
  const sp = !special ? special : {
    ...special,
    product: special.product ? {
      ...special.product,
      fill: { ...special.product.fill, x: special.product.fill.x + dx, y: special.product.fill.y + dy },
      page0: shiftHelpProductPage(special.product.page0, dx, dy),
      page1: shiftHelpProductPage(special.product.page1, dx, dy),
    } : special.product,
    version: special.version ? { ...special.version, x: special.version.x + dx, y: special.version.y + dy } : special.version,
  };
  return { g, sp };
}

/**
 * @param {any[]} draws
 * @param {any} sp
 * @param {number} page
 * @returns {void}
 */
function appendHelpSection7Draws(draws, sp, page) {
  requirePlan(sp?.product, 'title help section 7 needs the ROP2_HELP_PRODUCT table');
  // HelpMenu_Render 0x487a4: DM_FillRectRGB is emitted before PageText_CurPage test at 0x487ec
  draws.push({ kind: 'clear', ...sp.product.fill });
  const t = page <= 0 ? sp.product.page0 : sp.product.page1;
  const { x: rx, y: ry, w: rw, h: rh } = t.rect;
  const edges = [[rx, ry, rx + rw - 1, ry], [rx, ry + rh - 1, rx + rw - 1, ry + rh - 1], [rx, ry, rx, ry + rh - 1], [rx + rw - 1, ry, rx + rw - 1, ry + rh - 1]];
  for (const /** @type {any} */ seg of [...edges, ...t.lines]) {
    const [x1, y1, x2, y2] = seg;
    draws.push({ kind: 'line', x1, y1, x2, y2, color: sp.product.fg });
  }
  for (const /** @type {any} */ item of t.items) {
    const [x, y, color, text] = item;
    draws.push({ kind: 'text', x, y, color, text, mode: 'left' });
  }
}

/**
 * @param {any[]} draws
 * @param {any} g
 * @param {any} sp
 * @param {number} section
 * @param {any} lines
 * @param {string[]} notes
 * @returns {void}
 */
function appendHelpBodyDraws(draws, g, sp, section, lines, notes) {
  const bodyLines = Array.isArray(lines) ? lines : [];
  if (!bodyLines.some((s) => String(s ?? '').length > 0)) notes.push(`text-missing:t/T_HELP#${section + 1} (help section body)`);
  // Blank source rows consume their native 16px pitch.  Filtering before the
  // y calculation collapsed the separator after the fourth opening-help row.
  bodyLines.forEach((text, i) => {
    if (String(text ?? '').length === 0) return;
    draws.push({
      kind: 'text', x: g.body.x, y: g.body.y + i * g.body.lineHeight,
      text: String(text), color: '#ffffff', mode: 'left',
    });
  });
  if (section === 6) {
    requirePlan(sp?.version, 'title help section 6 needs the ROP2_HELP_VERSION label');
    draws.push({ kind: 'text', ...sp.version, mode: 'left' });
  }
}

/**
 * @param {{ section?: number, page?: number, maxPage?: number, header?: string, lines?: any, geom?: any, special?: any, subCell?: number, lcdW?: number, lcdH?: number }} opts
 * @returns {any}
 */
export function describeRoP2TitleHelpDraw(opts = {}) {
  const { section = 0, page = 0, maxPage = 0, header = '', lines = [], geom = null, special = null, subCell = 0, lcdW, lcdH } = opts;
  requirePlan(geom && geom.frame && geom.header && geom.tabs && geom.body, 'title help needs the ROP2_HELPMENU geometry');
  const lcd = resolveTitleLcd(null, lcdW, lcdH);
  const { g, sp } = resolveTitleHelpContext(geom, special, lcd);
  requirePlan(Number.isInteger(section) && section >= 0 && section < g.sections, `help section ${section}`);
  requirePlan(Number.isInteger(page) && page >= 0, `help page ${page}`);
  /** @type {string[]} */ const notes = [];
  const draws = [{ kind: 'menu-backdrop' }, subTitleOp(g.subTitle, subCell, lcd), { kind: 'popup-frame', ...g.frame }];
  if (String(header ?? '').length === 0) notes.push('text-missing:t/T_HELP#0 (help header)');
  else {
    draws.push({
      kind: 'text', x: g.header.x, y: g.header.y, text: String(header),
      color: g.header.color, mode: g.header.mode,
    });
  }
  for (let i = 0; i < g.sections; i += 1) {
    draws.push({
      kind: 'image', bank: g.tabs.bank, child: i === section ? g.tabs.selectedChild : g.tabs.plainChild,
      x: g.tabs.x0 + g.tabs.step * i, y: g.tabs.y, anchor: g.tabs.anchor, alpha: 0xff,
    });
  }
  if (section === 7) appendHelpSection7Draws(draws, sp, page);
  else appendHelpBodyDraws(draws, g, sp, section, lines, notes);
  if (g.scrollbar && maxPage > 0) draws.push({ kind: 'scrollbar', ...g.scrollbar, page, maxPage });
  return { kind: 'rop2-title-help', section, page, draws, notes };
}
