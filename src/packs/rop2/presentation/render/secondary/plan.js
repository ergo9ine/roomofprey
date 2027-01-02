// @ts-check
/** secondary plan — split module (see facade for the full native-source header). */
import { layoutRoP2Text, rop2HfGetWidth } from '../text.js';
import { resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';
import { optionWidgetKind } from '../../../domain/options.js';
import { leafHeadOps, ROP2_OPT_TAB, ROP2_SYS_TAB, ROP2_OPTMENU, rop2OptRowY, rop2LevelSegments, rop2OptValueText, ROP2_SYSMENU, ROP2_SAVE_POPUP, rop2PopupMsgFrame, ROP2_QUIT_CONFIRM, ROP2_NETMANAGE, ROP2_HELPMENU, resolveNetManageBodyColor, resolveNetManageCentreWidth, requirePlan, selRectOp, CANCEL_OP, CX } from './shared.js';


/** OptMenu frame (OptMenu_Render 0x49110 order: drawBack -> drawSubMenuTitle
 *  -> drawUpSel -> rows -> drawCancel). `state`: { sel, values:[8], labels:
 *  [8 strings T_SYS 2..9], valueStrings:{on,off,basic,word}, head:{…} }.
 *  Rows 0..6: sel-rect + label centre (86,rowY+4) + value text (149,rowY+4);
 *  row 3 swaps the text for the 5-segment bar; row 7: label at (120,rowY+4),
 *  NO widget; arrows (CMENU 23/24) ONLY on the selected row and never on 7. */
/**
 * @param {any} state
 * @returns {any}
 */
export function describeRoP2OptMenuDraw(state = {}) {
  const o = ROP2_OPTMENU;
  const sel = Number.isInteger(state.sel) ? state.sel : 0;
  requirePlan(sel >= 0 && sel < o.rows, `opt cursor ${sel} outside 0..7`);
  const labels = state.labels ?? [];
  requirePlan(labels.length === o.rows, 'opt plan needs 8 row labels');
  const values = state.values ?? [];
  requirePlan(values.length === o.rows, 'opt plan needs 8 values');
  const draws = [...leafHeadOps('opt-menu', { tab: ROP2_OPT_TAB, subTitle: o.subTitle, ...(state.head ?? {}) })];
  for (let r = 0; r < o.rows; r += 1) {
    const s = r === sel;
    const rowY = rop2OptRowY(r);
    draws.push(selRectOp(o.rect.x, rowY, s ? o.rect.wSelected : o.rect.wUnselected, o.rect.h, o.rect.anchor, s));
    const color = s ? o.label.colorSelected : o.label.colorUnselected;
    draws.push(Object.freeze({
      kind: 'text',
      x: r === 7 ? o.label.xRow7 : o.label.x,      // 120 for the network row, else 86
      y: rowY + o.label.dy,
      text: String(labels[r] ?? ''),
      color, mode: 'center', cite: r === 7 ? '0x49110 row-7 tail' : '0x49140',
    }));
    if (r === 7) continue;                          // no widget, no arrows (0x493e0 gate `cmp #7`)
    const kind = optionWidgetKind(r);
    if (kind === 'level') {
      const bar = rop2LevelSegments({ x: o.value.x, y: rowY + o.value.dyBar, value: values[r], hilite: s });
      for (const seg of bar) draws.push(Object.freeze({ kind: 'rect', ...seg })); // opaque DM_FillRect (no alpha slot @0x46c38)
    } else {
      draws.push(Object.freeze({
        kind: 'text', x: o.value.x, y: rowY + o.value.dyText,
        text: rop2OptValueText(r, values[r], state.valueStrings),
        color, mode: 'center',
      }));
    }
    if (s) {
      const a = o.arrows;
      draws.push(Object.freeze({ kind: 'image', bank: a.bank, child: a.left.child, x: a.left.x, y: rowY + a.left.dy, anchor: a.left.anchor, alpha: 0xff }));
      draws.push(Object.freeze({ kind: 'image', bank: a.bank, child: a.right.child, x: a.right.x, y: rowY + a.right.dy, anchor: a.right.anchor, alpha: 0xff }));
    }
  }
  draws.push(CANCEL_OP);
  return Object.freeze({ kind: 'rop2-opt-menu', sel, draws: Object.freeze(draws) });
}


/** SysMenu frame (SysMenu_Render 0x49be0): ProcessSave overlay is a
 *  SEPARATE plan op-list emitted BEFORE rows only when step != 0 — pass
 *  `saveStep` + `saveText` to include the (0,177,240,40) overlay. */
/**
 * @param {any} state
 * @returns {any}
 */
export function describeRoP2SysMenuDraw(state = {}) {
  const m = ROP2_SYSMENU;
  const sel = Number.isInteger(state.sel) ? state.sel : 0;
  requirePlan(sel >= 0 && sel < m.rows, `sys cursor ${sel} outside 0..3`);
  const labels = state.labels ?? [];
  requirePlan(labels.length === m.rows, 'sys plan needs 4 row labels');
  const draws = [...leafHeadOps('sys-menu', { tab: ROP2_SYS_TAB, subTitle: null, ...(state.head ?? {}) })];
  for (let r = 0; r < m.rows; r += 1) {
    const s = r === sel;
    const rowY = m.y0 + m.step * r;                 // 170 / 190 / 210 / 230
    draws.push(selRectOp(m.rect.x, rowY, s ? m.rect.wSelected : m.rect.wUnselected, m.rect.h, m.rect.anchor, s));
    draws.push(Object.freeze({
      kind: 'text', x: m.label.x, y: rowY + m.label.dy, text: String(labels[r] ?? ''),
      color: s ? m.label.colorSelected : m.label.colorUnselected, mode: 'center',
      cite: `t/T_GM[${m.label.idBase + r}] @0x49c3c`,
    }));
  }
  const sp = ROP2_SAVE_POPUP;
  if (Number.isInteger(state.saveStep) && state.saveStep !== sp.steps.idle) {
    requirePlan(typeof state.saveText === 'string' && state.saveText.length > 0, 'saveStep != 0 needs the popup text');
    draws.push({ kind: 'popup-frame', ...sp.frame });
    draws.push(Object.freeze({ kind: 'text', ...sp.text, text: state.saveText }));
  }
  draws.push(CANCEL_OP);
  return Object.freeze({ kind: 'rop2-sys-menu', sel, draws: Object.freeze(draws) });
}


/** QuikSave standalone frame (QuikSave_Render 0x465e4): underlay is the
 *  GAME or EVENT render (host-owned, emitted as a placeholder op), then the
 *  SAME (0,177,240,40) popup + message; tap anywhere = OK
 *  (QuikSave_checkTouchPoint 0x45a74 -> KeyPressed(-5)). */
/**
 * @param {{ text?: string, quickSaveState?: number }} opts
 * @returns {any}
 */
export function describeRoP2QuikSaveDraw(opts = {}) {
  const { text = '', quickSaveState = 0 } = opts;
  const sp = ROP2_SAVE_POPUP;
  requirePlan(typeof text === 'string' && text.length > 0, 'quik-save needs the popup text');
  const underlay = quickSaveState === 0 ? 'game' : quickSaveState === 1 ? 'event' : 'none'; // 0x465e4 branch
  return Object.freeze({
    kind: 'rop2-quik-save', quickSaveState,
    draws: Object.freeze([
      Object.freeze({ kind: 'underlay', layer: underlay }),
      { kind: 'popup-frame', ...sp.frame },
      Object.freeze({ kind: 'text', ...sp.text, text }),
    ]),
  });
}


/** Generic 1-line popup (setPopupMsg 0x61424 + drawPopupOnlyMsg): frame from
 *  rop2PopupMsgFrame(w), text centred (CX, y+4) #ffffff strWidth 1000. */
/**
 * @param {{ text?: string, width?: number }} opts
 * @returns {any}
 */
export function describeRoP2PopupMsgDraw(opts = {}) {
  const { text = '', width = 0x50 } = opts;
  requirePlan(typeof text === 'string' && text.length > 0, 'popup-msg needs text');
  const f = rop2PopupMsgFrame(width);
  return Object.freeze({
    kind: 'rop2-popup-msg', width,
    draws: Object.freeze([
      { kind: 'popup-frame', ...f },
      Object.freeze({ kind: 'text', x: CX, y: f.y + 4, color: '#ffffff', mode: 'center', strWidth: 0x3e8, text }),
    ]),
  });
}


/** QuitGame / QuitApp confirm — ONE painter (spec step 16). `sel` mirrors
 *  _isQuitGame: 0 = 아니오 selected (DEFAULT), 1 = 예. Question is pre-split
 *  on ';' (strWidth 1000 — no soft wrap). Drawn buttons at CENTRES 73/167
 *  (CX∓0x2f — the 91/149 pair read 0x2f as 29); anchor 0x11 bodies 40..106 /
 *  134..200 are the TOUCH zones in ROP2_QUIT_CONFIRM.zones EXACTLY. */
/**
 * @param {{ variant?: string, sel?: number, question?: any, head?: any }} opts
 * @returns {any}
 */
export function describeRoP2QuitConfirmDraw(opts = {}) {
  const { variant = 'quit-game', sel = 0, question = null, head } = opts;
  const q = ROP2_QUIT_CONFIRM;
  requirePlan(variant === 'quit-game' || variant === 'quit-app', `quit variant ${variant}`);
  requirePlan(sel === 0 || sel === 1, `quit cursor ${sel} (_isQuitGame is 0/1)`);
  const questions = /** @type {any} */ (q.questions);
  const text = question ?? questions[variant].text;
  const draws = [...leafHeadOps(variant, { inGame: variant === 'quit-game', tab: ROP2_SYS_TAB, ...(head ?? {}) })];
  draws.push({ kind: 'popup-frame', ...q.frame });
  const lines = String(text).split(';').filter((line) => line.length > 0);
  const originX = q.question.x - (rop2HfGetWidth(lines[0] ?? '') >> 1);
  lines.forEach((line, i) => draws.push(Object.freeze({
    kind: 'text', x: originX, y: q.question.y + i * 16, color: q.question.color, mode: 'left', strWidth: q.question.strWidth, text: line, // HF_DrawTextAnchorH @0x55f00 (0x55f78-0x55f88): originX computed from line 0
  })));
  const b = q.buttons;
  draws.push(selRectOp(b.yesX, b.y, b.w, b.h, b.anchor, sel === 1));                 // drawMenuSelRect(73, 251, sel = v)
  draws.push(selRectOp(b.noX, b.y, b.w, b.h, b.anchor, Math.max(0, 1 - sel) === 1)); // drawMenuSelRect(167, 251, sel = 1-v)
  draws.push(Object.freeze({ kind: 'text', x: b.yesX, y: b.y + b.labelDy, text: '예', color: sel === 1 ? b.colorSelected : b.colorUnselected, mode: 'center', cite: 'T_SYS[0]' }));
  draws.push(Object.freeze({ kind: 'text', x: b.noX, y: b.y + b.labelDy, text: '아니오', color: sel === 0 ? b.colorSelected : b.colorUnselected, mode: 'center', cite: 'T_SYS[1]' }));
  draws.push(CANCEL_OP);
  return Object.freeze({ kind: 'rop2-quit-confirm', variant, sel, draws: Object.freeze(draws) });
}


/** NetManage frame (NetMenu states 4/6/20/23, Options row 7): the
 *  drawBox/drawOkCancel/drawOk screen per ROP2_NETMANAGE. `bodyText` is
 *  the ';'-separated native text (T_SKT[0/2], T_MAINM[32/35]), laid at the
 *  16px HF pitch; `labels` are the row texts (T_SYS[0/1], or T_SYS[16] for
 *  the OK-only state 23); `cursor` selects (state 20: 1 = row 0). No
 *  subtitle strip on any of these states; `hasCancel` is true only for
 *  the box states 4/6. The host paints backdrop/cancel around the plan. */
/** @type {Record<number, number>} */
const SECONDARY_NETMANAGE_TEXT_Y = Object.freeze({
  4: ROP2_NETMANAGE.box.text.y,
  5: 155,
  6: 195,
  7: 165,
  8: ROP2_NETMANAGE.upload.text.y,
  20: ROP2_NETMANAGE.okcancel.msgY,
  23: ROP2_NETMANAGE.ok.text.y,
});


/**
 * @param {any} opts
 * @returns {any[]}
 */
function buildSecondaryNetManageBodyDraws(opts) {
  const { netState, isTwoSel, bodyText, fontColor, bodyPen, activePolicy, textY } = opts;
  const lines = isTwoSel
    ? (layoutRoP2Text(String(bodyText), { width: 200, maxLines: 99, lineHeight: 16 })?.pages?.[0]?.lines ?? []).map((/** @type {any} */ l) => l.items.map((/** @type {any} */ it) => it.char).join(''))
    : String(bodyText).split(';').filter((line) => line.length > 0);
  const inheritBodyPen = netState === 6 || netState === 8 || netState === 23;
  const inherited = netState === 4 ? (fontColor || '#ffffff') : (inheritBodyPen ? bodyPen : '#ffffff');
  const color = resolveNetManageBodyColor(netState, inherited, activePolicy);
  return lines.map((/** @type {any} */ line, /** @type {number} */ i) => Object.freeze({
    kind: 'text', x: 120, y: textY + i * 16, color, mode: 'center', text: line,
    ...(isTwoSel ? { centreWidth: resolveNetManageCentreWidth(line, activePolicy, netState) } : {}),
  }));
}


/**
 * @param {any} opts
 * @returns {any[]}
 */
function buildSecondaryNetManageChoiceDraws(opts) {
  const { netState, isTwoSel, cursor, labels, g } = opts;
  const draws = [];
  const names = Array.isArray(labels) ? labels : [];
  if (isTwoSel) {
    const xs = [g.rows.x0, g.rows.x1];
    for (let i = 0; i < 2; i += 1) {
      const selected = (i === 0) === (cursor === 1);
      draws.push(selRectOp(xs[i], g.rows.y, g.rows.w, g.rows.h, g.rows.anchor, selected));
      draws.push(Object.freeze({
        kind: 'text', x: xs[i], y: g.rows.y + g.rows.labelDy, mode: 'center',
        color: selected ? g.rows.colorSelected : g.rows.colorUnselected, text: String(names[i] ?? ''),
      }));
    }
  } else if (netState === 23 || netState === 6) {
    draws.push(selRectOp(120, g.rows.y, g.rows.w, g.rows.h, g.rows.anchor, true));
    draws.push(Object.freeze({
      kind: 'text', x: 120, y: g.rows.y + g.rows.labelDy, mode: 'center', color: '#ffffff', text: String(names[0] ?? 'OK'),
    }));
  }
  return draws;
}


/**
 * @param {{ netState?: number, cursor?: number, connCell?: number, bodyText?: string, labels?: any, fontColor?: string, bodyPen?: string, policy?: any }} opts
 * @returns {any}
 */
export function describeRoP2NetManageDraw(opts = {}) {
  const { netState = 4, cursor = 1, connCell = 0, bodyText = '', labels = [], fontColor = '#ffffff', bodyPen = '#ffffff', policy = null } = opts;
  requirePlan(netState === 4 || netState === 5 || netState === 6 || netState === 7 || netState === 8 || netState === 20 || netState === 23 || netState === 24, `net-manage state ${netState} outside 4/5/6/7/8/20/23/24`);
  if (netState === 24) {
    return {
      kind: 'rop2-net-manage', netState,
      draws: [
        Object.freeze({ kind: 'popup-frame', x: 0, y: 137, w: 240, h: 106, style: 1, alphaPct: 0x50 }),
        Object.freeze({ kind: 'sprite', sprite: 'CONN', action: 0, dir: 0, cell: Number.isInteger(connCell) ? connCell : 0, x: 120, y: 190, flags: 0x12 }),
      ],
      hasCancel: false,
    };
  }
  requirePlan(cursor === 0 || cursor === 1, `net-manage cursor ${cursor} outside 0/1`);
  const g = ROP2_NETMANAGE;
  const frame = netState === 4 || netState === 8 ? { ...g.upload.frame } : { ...g.ok.frame };
  const textY = SECONDARY_NETMANAGE_TEXT_Y[netState];
  const isTwoSel = netState === 5 || netState === 7 || netState === 20;
  const activePolicy = resolveRoP2PatchPolicy(policy);
  const draws = [
    Object.freeze({ kind: 'popup-frame', ...frame }),
    ...buildSecondaryNetManageBodyDraws({ netState, isTwoSel, bodyText, fontColor, bodyPen, activePolicy, textY }),
    ...buildSecondaryNetManageChoiceDraws({ netState, isTwoSel, cursor, labels, g }),
  ];
  return { kind: 'rop2-net-manage', netState, draws, hasCancel: netState === 4 || netState === 6 };
}


/** HelpMenu frame (HelpMenu_Render 0x485d8): backdrop/head -> (0,145,240,
 *  180) frame -> header T_HELP[0] -> 8 tab glyphs -> paged body -> cancel.
 *  `lines`: the CURRENT page's already-wrapped lines (<= 6; the host wraps
 *  with rope2LineCount at width 190 — MenuFrame_drawPageText geometry is the
 *  spec's open unknown, so plain paged text is the documented stand-in).
 *  Sections 6/7 (게임 문의 / 제품 정보) render as plain paged text too —
 *  their hand-drawn branches (0x48754/0x48764, decoded in
 *  ROP2_HELP_PRODUCT/ROP2_HELP_VERSION) are honoured by the live
 *  menu/title help planners, not this legacy one. */
/**
 * @param {any} state
 * @returns {any}
 */
export function describeRoP2HelpMenuDraw(state = {}) {
  const h = ROP2_HELPMENU;
  const tab = Number.isInteger(state.tab) ? state.tab : 0;
  requirePlan(tab >= 0 && tab < h.sections, `help tab ${tab} outside 0..7`);
  const lines = state.lines ?? [];
  requirePlan(Array.isArray(lines) && lines.length <= h.body.linesPerPage, `help page lines ${lines.length} > ${h.body.linesPerPage}`);
  requirePlan(typeof state.header === 'string' && state.header.length > 0, 'help plan needs the T_HELP[0] header');
  const draws = [...leafHeadOps('help-menu', { inGame: state.inGame ?? true, tab: ROP2_SYS_TAB, subTitle: h.subTitle, ...(state.head ?? {}) })];
  draws.push({ kind: 'popup-frame', ...h.frame });
  draws.push(Object.freeze({ kind: 'text', x: h.header.x, y: h.header.y, color: h.header.color, mode: 'center', text: state.header }));
  for (let i = 0; i < h.tabs.count; i += 1) {
    draws.push(Object.freeze({
      kind: 'image', bank: h.tabs.bank, child: i === tab ? h.tabs.selectedChild : h.tabs.plainChild,
      x: h.tabs.x0 + h.tabs.step * i, y: h.tabs.y, anchor: h.tabs.anchor, alpha: 0xff,
    }));
  }
  lines.forEach((/** @type {any} */ line, /** @type {number} */ i) => draws.push(Object.freeze({
    kind: 'text', x: h.body.x, y: h.body.y + i * h.body.lineHeight, text: String(line), color: '#ffffff', mode: 'left', page: state.page ?? 0,
  })));
  draws.push(Object.freeze({ kind: 'scrollbar', ...h.scrollbar, page: state.page ?? 0, maxPage: Number.isInteger(state.maxPage) ? state.maxPage : 0 }));
  draws.push(CANCEL_OP);
  return Object.freeze({ kind: 'rop2-help-menu', tab, page: state.page ?? 0, draws: Object.freeze(draws) });
}
