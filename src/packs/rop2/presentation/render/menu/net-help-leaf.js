// @ts-check
/* RoP2 menu — split module: net-help-leaf.js. See ../menu.js facade for the full native-source notes. */

/**
 * @typedef {Record<string, any>} MenuDrawOp - one frozen draw-plan op.
 * @typedef {Record<string, any>} MenuPlan - a describeRoP2MenuDraw result.
 * @typedef {Record<string, any>} MenuAssets - banks/sprites/spriteImages/font surfaces for paintRoP2Menu.
 * @typedef {Record<string, any>} MenuContent - loadRoP2Content() catalog index.
 * @typedef {Record<string, any>} MenuSnapshot - session snapshot (inventory, mapId, gameFrameCount).
 * @typedef {Record<string, any>} MenuExtra - optional VM-side leaf state.
 * @typedef {Record<string, any>} MenuState - the live UI-model menu snapshot (open/tab/sel/...).
 */

import { layoutRoP2Text, rop2HfGetWidth, rop2HfGetWidthCapped, ROPE2_COLOR } from '../text.js';
import {
  ROP2_HELPMENU,
  ROP2_HELP_PRODUCT,
  ROP2_HELP_VERSION,
  ROP2_NETMANAGE,
  rop2RectEdgeLines,
} from '../secondary.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';
/* NetManage overlay (NetMenu states 4/6/20/23, Options row 7): the
 *  drawBox/drawOkCancel/drawOk screen per ROP2_NETMANAGE. The NetMenu
 *  REPLACES the OptMenu element (OnStateMsgOpen @0x476ac), so while it is
 *  active the leaf rows/chrome — and the sub-title strip, which states
 *  4/6/20/23 never draw — are suppressed by describeRoP2MenuDraw. */
const NET_MANAGE_INHERIT_PEN_STATES = new Set([4, 6, 8, 23]);

/**
 * @param {number} netState
 * @param {string} bodyInk
 * @param {any} policy
 * @returns {string}
 */
function resolveMenuNetFontColor(netState, bodyInk, policy) {
  const inherited = NET_MANAGE_INHERIT_PEN_STATES.has(netState) ? bodyInk : '#ffffff';
  if (inherited !== '#ffffff' && NET_MANAGE_INHERIT_PEN_STATES.has(netState)
    && applyRoP2Patch(policy, 'ROP2-B21', 'NetMenu_draw:explicit-white-body-pen', { netState, inherited })) {
    return '#ffffff';
  }
  return inherited;
}

/**
 * @param {string} line
 * @param {number} netState
 * @param {any} policy
 * @returns {number}
 */
function resolveMenuNetCentreWidth(line, netState, policy) {
  const capped = rop2HfGetWidthCapped(line, 200);
  const full = rop2HfGetWidth(line);
  if (full !== capped
    && applyRoP2Patch(policy, 'ROP2-B20', 'NetMenu_drawOkCancel:full-line-center-width', { netState, capped, full })) {
    return full;
  }
  return capped;
}

const NET_MANAGE_META = Object.freeze({
  4: { frameKey: 'upload', yKey: 'box', bank: 't/T_SKT', id: 0, mode: 'none' },
  5: { frameKey: 'ok', textY: 155, bank: 't/T_SKT', id: 1, mode: 'twosel' },
  6: { frameKey: 'ok', textY: 195, bank: 't/T_SKT', id: 2, mode: 'ok' },
  7: { frameKey: 'ok', textY: 165, bank: 't/T_SKT', id: 3, mode: 'twosel' },
  8: { frameKey: 'upload', yKey: 'upload', bank: 't/T_SKT', id: 4, mode: 'none' },
  20: { frameKey: 'ok', yKey: 'okcancel', bank: 't/T_MAINM', id: 32, mode: 'twosel' },
  23: { frameKey: 'ok', yKey: 'ok', bank: 't/T_MAINM', id: 35, mode: 'ok' },
});

/**
 * @param {any} nm
 * @returns {MenuDrawOp[]}
 */
function netManageConnectingDraws(nm) {
  return [
    { kind: 'popup-frame', x: 0, y: 137, w: 240, h: 106, mode: 1, alphaPct: 0x50, lines: ['#575757', '#292929', '#292929'], body: '#000000', bottom: ['#292929', '#292929', '#898989'] },
    { kind: 'sprite', sprite: 'CONN', action: 0, dir: 0, cell: nm.paintConn?.cell ?? (Number.isInteger(nm.connCell) ? nm.connCell : 0), x: 120, y: 190, flags: 0x12 },
  ];
}

/**
 * @param {any} nm
 * @param {any} meta
 * @param {MenuContent} content
 * @param {any} g
 * @returns {MenuDrawOp[]}
 */
function netManageChoiceDraws(nm, meta, content, g) {
  /** @type {MenuDrawOp[]} */ const draws = [];
  if (meta.mode === 'none') return draws;
  const isOk = meta.mode === 'ok';
  const labels = isOk
    ? [content?.textBanks?.['t/T_SYS']?.entries?.[16] ?? 'OK']
    : [content?.textBanks?.['t/T_SYS']?.entries?.[0] ?? '예', content?.textBanks?.['t/T_SYS']?.entries?.[1] ?? '아니오'];
  const xs = isOk ? [120] : [g.rows.x0, g.rows.x1];
  xs.forEach((cx, i) => {
    const selected = isOk ? true : (i === 0) === (nm.cursor === 1);
    draws.push({ kind: 'opt-row', x: cx - (g.rows.w >> 1), y: g.rows.y, w: g.rows.w, h: g.rows.h, selected, alphaPct: 0x64 });
    draws.push({ kind: 'opt-label', x: cx, y: g.rows.y + g.rows.labelDy, text: String(labels[i] ?? ''), color: selected ? g.rows.colorSelected : g.rows.colorUnselected });
  });
  return draws;
}

/**
 * @param {any} nm
 * @param {any} meta
 * @param {MenuContent} content
 * @param {number} textY
 * @param {any} activePolicy
 * @returns {MenuDrawOp[]}
 */
function netManageBodyDraws(nm, meta, content, textY, activePolicy) {
  const isTwoSel = meta.mode === 'twosel';
  const body = content?.textBanks?.[meta.bank]?.entries?.[meta.id] ?? '';
  const lines = isTwoSel
    ? (layoutRoP2Text(String(body), { width: 200, maxLines: 99, lineHeight: 16 })?.pages?.[0]?.lines ?? []).map((l) => l.items.map((it) => it.char).join(''))
    : String(body).split(';').filter((line) => line.length > 0);
  // ORIGINAL-BUG P2-S08-28 / P2-S09-37: drawBox & drawOk inherit live HF pen before explicit white HF_SetColor.
  const bodyInk = nm.paintPen ?? nm.pen ?? nm.fontColor ?? '#ffffff';
  const fontColor = resolveMenuNetFontColor(nm.netState, bodyInk, activePolicy);
  return lines.map((line, i) => ({
    kind: 'opt-label', x: 120, y: textY + i * 16, text: line, color: fontColor,
    ...(isTwoSel ? { centreWidth: resolveMenuNetCentreWidth(line, nm.netState, activePolicy) } : {}),
  }));
}

/**
 * @param {MenuState} menu
 * @param {MenuContent} content
 * @param {MenuExtra} [extra]
 * @returns {MenuDrawOp[]}
 */
function netManageDraws(menu, content, extra = {}) {
  const nm = menu?.netmanage;
  if (!nm) return [];
  if (nm.netState === 24 || nm.paintConn) return netManageConnectingDraws(nm);
  const meta = (/** @type {Record<number, any>} */ (NET_MANAGE_META))[nm.netState];
  if (!meta) return [];
  const g = /** @type {any} */ (ROP2_NETMANAGE);
  const frame = g[meta.frameKey].frame;
  const textY = meta.textY ?? g[meta.yKey].text?.y ?? g[meta.yKey].msgY;
  const activePolicy = resolveRoP2PatchPolicy(extra?.policy ?? menu?.policy);
  return [
    { kind: 'popup-frame', x: frame.x, y: frame.y, w: frame.w, h: frame.h, mode: 1, alphaPct: 0x50, lines: ['#575757', '#292929', '#292929'], body: '#000000', bottom: ['#292929', '#292929', '#898989'] },
    ...netManageBodyDraws(nm, meta, content, textY, activePolicy),
    ...netManageChoiceDraws(nm, meta, content, g),
  ];
}

/**
 * @param {readonly any[]} items
 * @param {string} [defaultColor]
 * @returns {string}
 */
function formatHelpLineWithColors(items, defaultColor = '#ffffff') {
  let str = '';
  let curColor = defaultColor;
  for (const it of items) {
    const itemColor = it.color ?? defaultColor;
    if (itemColor !== curColor) {
      const escapeChar = Object.entries(ROPE2_COLOR).find(([, col]) => col === itemColor)?.[0];
      if (escapeChar) {
        str += escapeChar;
        curColor = itemColor;
      }
    }
    str += it.char ?? '';
  }
  return str;
}

/* One help body page: T_HELP[section+1] (';'-separated native lines) wrapped
 *  at the body width (190 @0x45f60) into pages of 6 (@0x45f88). Shared with
 *  the menu owner (key clamping) so paint and input paginate identically. */
/**
 * @param {MenuContent} content
 * @param {number} section
 * @param {number} page
 * @returns {any}
 */
export function rop2HelpPageLines(content, section, page) {
  const h = ROP2_HELPMENU;
  const entries = content?.textBanks?.['t/T_HELP']?.entries ?? [];
  const entry = entries[(section | 0) + 1] ?? '';
  const laid = layoutRoP2Text(String(entry), { width: h.body.w, maxLines: h.body.linesPerPage, lineHeight: h.body.lineHeight });
  const pages = (laid.pages ?? []).filter((p) => (p.lines ?? []).length > 0);
  const maxPage = Math.max(0, pages.length - 1);
  const cur = pages[Math.max(0, Math.min(maxPage, page | 0))] ?? null;
  return {
    lines: (cur?.lines ?? []).map((line) => formatHelpLineWithColors(line.items)),
    maxPage,
  };
}

/* HelpMenu overlay (HelpMenu_Render @0x485d8): the (0,145,240,180) frame,
 *  the T_HELP[0] header, the 8 CMENU tab glyphs (selected child 0x10, plain
 *  0x11, 9x14, at (CX-0x2e)+12i, CY-0x14 — 0x486f4/0x48708/0x48720) and the
 *  current body page. Section 7 skips drawPageText for the fixed product
 *  table (@0x48754 beq); section 6 appends the white version label
 *  (@0x48764 beq). */
/**
 * @param {MenuState} menu
 * @param {MenuContent} content
 * @returns {MenuDrawOp[]}
 */
function helpDraws(menu, content) {
  if (!menu?.help) return [];
  const h = ROP2_HELPMENU;
  const section = menu.help.section | 0;
  const page = menu.help.page | 0;
  /** @type {MenuDrawOp[]} */ const draws = [
    { kind: 'popup-frame', x: h.frame.x, y: h.frame.y, w: h.frame.w, h: h.frame.h, mode: 1, alphaPct: h.frame.alphaPct, lines: ['#575757', '#292929', '#292929'], body: '#000000', bottom: ['#292929', '#292929', '#898989'] },
  ];
  const header = content?.textBanks?.['t/T_HELP']?.entries?.[0] ?? null;
  if (typeof header === 'string' && header.length > 0) {
    draws.push({ kind: 'opt-label', x: h.header.x, y: h.header.y, text: header, color: h.header.color });
  }
  for (let i = 0; i < h.tabs.count; i += 1) {
    draws.push({
      kind: 'help-tab', bank: h.tabs.bank, child: i === section ? h.tabs.selectedChild : h.tabs.plainChild,
      x: h.tabs.x0 + h.tabs.step * i, y: h.tabs.y, anchor: h.tabs.anchor,
    });
  }
  const { lines, maxPage } = rop2HelpPageLines(content, section, page);
  if (section === 7) {
    // HelpMenu_Render 0x487a4-0x487cc: DM_FillRectRGB(fb, 14, 204, 212, 111, 0x2c5bad) is unconditional before 0x487ec PageText_CurPage test
    const f = ROP2_HELP_PRODUCT.fill;
    draws.push({ kind: 'rect', x: f.x, y: f.y, w: f.w, h: f.h, rgb: f.color });
    const t = page <= 0 ? ROP2_HELP_PRODUCT.page0 : ROP2_HELP_PRODUCT.page1;
    for (const [x1, y1, x2, y2] of [...rop2RectEdgeLines(t.rect), ...t.lines]) {
      draws.push({ kind: 'line', x1, y1, x2, y2, color: ROP2_HELP_PRODUCT.fg });
    }
    for (const [x, y, color, text, width] of t.items) {
      draws.push({ kind: 'desc', x, y, width, maxLines: 1, color, text });
    }
  } else {
    lines.forEach((/** @type {any} */ line, /** @type {number} */ i) => {
      draws.push({ kind: 'desc', x: h.body.x, y: h.body.y + i * h.body.lineHeight, width: h.body.w, maxLines: 1, color: '#ffffff', text: line });
    });
    if (section === 6) {
      const v = ROP2_HELP_VERSION;
      draws.push({ kind: 'desc', x: v.x, y: v.y, width: 0x66, maxLines: 1, color: v.color, text: v.text });
    }
  }
  // MenuFrame_drawPageText @0x62434 draws the scrollbar iff maxPage > 0
  // (@0x624a0/@0x624a4), one-based total/cur (@0x624b8/@0x624bc), at the
  // (222, 222, 80) triple HelpMenu_setText @0x45f28 installs; the
  // section-7 arms call drawScroll with the same gate (@0x623e0 ble).
  if (maxPage > 0) draws.push({ kind: 'scrollbar', x: h.scrollbar.x, y: h.scrollbar.y, len: h.scrollbar.len, total: maxPage + 1, cur: page + 1 });
  return draws;
}

export { netManageDraws, helpDraws };
