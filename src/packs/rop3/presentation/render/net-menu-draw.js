// @ts-check
/* GAME-PACK 3 (RoP3) NetMenu_Render @0x81808 as a native call list
 *  (replayed by rop3NotebookOps + paintRoP3NotebookOps). Pure: the host
 *  (createRoP3FrontAdapter) runs checkConnTime and the touch tail; this
 *  module only describes one frame's draws, stepping fx.connRect and the
 *  CMEff cells exactly as the native arms do.
 */
import { nbDrawCmEff, nbDrawPopupY, nbCollPopup, nbMissionIcon } from './notebook.js';
import { ROP3_CASH_PRICE } from '../../application/net-packet-codec.js';
import { rop3TimeToChar } from './start-confirm.js';
import { rop3EucKrLength } from './front-menu.js';
import { ROP3_NET_STR_SHORTAGE } from './net-menu.js';
import { applyRoP3Patch } from '../../domain/patches/policy.js';

const s8 = (/** @type {any} */ v) => (v << 24) >> 24;
const s16 = (/** @type {any} */ v) => (v << 16) >> 16;
const u8 = (/** @type {any} */ v) => v & 0xff;
const readMot = (/** @type {any} */ m) => (typeof m === 'function' ? m() : m);
const wrap = (/** @type {any} */ L) => (L.W <= 0xf0 ? L.W - 0x14 : 0xdc); // drawYesNoPop @0x6f1ec-@0x6f208
const tt = (/** @type {any} */ s) => `S:${s}`;

/* Render arm addresses (jump table @0x81900), documentation/test anchor. */
export const ROP3_NET_DRAW_NATIVE = Object.freeze({
  render: 0x81808, gate: 0x81828, surveyTitle: 0x81a8c, ct37Plate: 0x818b8, drawTitle: 0x8185c, subTitle: 0x818e4,
  s0_7: 0x81a94, s6: 0x81b0c, s1_34: 0x81b78, s2: 0x81b28, s3_4: 0x81b1c, s5: 0x81b14, s8: 0x81fec, s9: 0x81f88,
  s10: 0x81ff8, s11: 0x81e88, s12_14: 0x81df4, s16: 0x81db0, s20: 0x81da4, s21: 0x821f4, s22: 0x81d7c, s23: 0x82188,
  s24: 0x820e8, s30: 0x81d1c, s31: 0x82208, s33: 0x82244, s36: 0x81c64, s37: 0x82084,
  rankCommon: 0x8139c, rankDetail: 0x810a8, rankType: 0x80d80, surveyMenu: 0x814b8, allertCash: 0x8d244,
  drawYesNoPop: 0x6f1bc, drawYesNo: 0x6e79c, drawOkPop: 0x6f294, drawSKTYesNoPop: 0x6f0c0,
});

/* Simple okPop states of the 44-state dispatch: state -> [dy from CY, token]
 *  (all at CY+9 except state 35 at CY-0x19). */
const NETMENU_OK_POP = Object.freeze({
  2: [9, 'T8:0'], 8: [9, 'T5:41'], 21: [9, 'T8:2'], 22: [9, 'T8:3'], 23: [9, 'T8:4'],
  24: [9, 'T8:11'], 32: [9, 'T6:7'], 35: [-0x19, 'T6:10'], 38: [9, 'T6:13'],
  40: [9, 'T6:15'], 41: [9, 'T6:16'], 42: [9, 'T6:16'], 43: [9, 'T6:16'],
});

/* Simple yesNoPop states: state -> [dy from CY, body token]
 *  (state 31 at CY-0x19, the rest at CY-8). */
const NETMENU_YESNO_POP = Object.freeze({
  0: [-8, 'T5:40'], 6: [-8, 'T5:39'], 7: [-8, 'T5:40'], 20: [-8, 'T8:1'],
  31: [-0x19, 'T6:6'], 33: [-8, 'T6:8'], 37: [-8, 'T6:12'],
});

/* Header arms of describeRoP3NetMenuCalls (connType title + subtitle). */
function netMenuDrawHeader(/** @type {any} */ { calls, ct, CX, CY }) {
  if (ct === 6) calls.push(['Gbm_DrawGbmImg', '@_cMMImage', 0xa, CX - 0x6e, CY - 0x50, 9]); // @0x81a8c -> @0x6fcfc
  else if (ct === 3 || ct === 7) calls.push(['Gbm_DrawGbmImg', '@_cMMImage', 0xb, CX - 0x6e, CY - 0x50, 9]); // @0x818b8
  else calls.push(['MainMenu_drawTitle']); // @0x8185c
  const sub = (/** @type {any} */ ({ 0: 'T5:25', 1: 'T5:26', 2: 'T6:1', 4: 'T6:2', 5: 'T6:3' }))[ct]; // @0x8186c table
  if (ct !== 3 && ct !== 6 && ct !== 7 && sub) calls.push(['MainMenu_drawSubTitle', sub, s16(CX - 0x2f)]); // @0x818e4
}

/* Connecting arm of describeRoP3NetMenuCalls (states 1/34, @0x81b78). */
function netMenuConnectingArm(/** @type {any} */ { calls, CX, CY, fx, env }) {
  calls.push(['Gbm_DrawGbmImg', '@_cMMImage', 1, CX, s16(CY - 8), 0x11]);
  for (let i = 0; i < 7; i += 1) calls.push(['DM_FillRectRGB', 'BUF', s16(CX - 0x25 + 0xb * i), s16(CY + 0x17), 9, 5, s8(fx.connRect) === i ? 0x39332a : 0x706c65]);
  if ((env.frameNo & 1) === 0) { const c = u8(fx.connRect + 1); fx.connRect = s8(c) > 7 ? 0 : c; }
}

/* Survey arm of describeRoP3NetMenuCalls (state 5, NetMenu_drawSurveyMenu @0x814b8). */
function netMenuSurveyArm(/** @type {any} */ { calls, st, data, CX, CY, fx, env }) {
  for (const r of [0, 1]) for (const c of [0, 1, 2]) {
    const i = 3 * r + c;
    let status = 2;
    if (i !== 5) {
      if (s8(st.surveyAnswer) === i) status = 1;
      else if (s8(st.surveyAnswer) > i) status = 0;
    }
    nbMissionIcon(calls, s16(CX - 0x3a + 0x28 * c), s16(CY - 0x17 + 0x1c * r), status, s16(st.surveyRow) === i, fx.cm, env.maxFrame);
  }
  calls.push(['DM_FillRectBlendingRGB', 'BUF', s16(CX - 0x6c), s16(CY + 0x48), 0xd8, 0x37, 3, 0xdfdfdf]);
  const cur = s16(st.surveyRow);
  const title = cur <= 4 ? `T5:${cur + 0x1e}` : 'S:-';
  calls.push(['HF_SetColor', 0xd2cbbd], ['HF_DrawTextOutline', 'BUF', CX, s16(CY + 0x4c), title, 0x494949, 1]);
  calls.push(['DM_FillRectRGB', 'BUF', s16(CX - 0x6c), s16(CY + 0x5a), 0xd8, 2, 0x4c4944]);
  let desc;
  if (cur === 5) {
    if (s16(data.year) > 2010 || s16(data.month) > 5) desc = s8(st.surveyAnswer) === 5 ? 'T5:38' : 'T5:37';
    else desc = 'T5:36';
  } else if (cur === s8(st.surveyAnswer)) desc = 'T5:35';
  else desc = 'T5:36';
  calls.push(['HF_SetColor', 0x332f28], ['HF_DrawTextAnchorH2', 'BUF', CX, s16(CY + 0x60), 0xc4, desc, 0, 0, 0, 1]);
}

/* Purchase-results arm of describeRoP3NetMenuCalls (states 12-14, @0x81df4). */
function netMenuPurchaseArm(/** @type {any} */ ctx) {
  const { calls, s, data, L, env, W, H, CY, allertCash, okPop } = ctx;
  calls.push(['DM_FillRectAlphaRGB', 'BUF', 0, 0, W, H, 10, 0]);
  const sel = s8(data.cashSel);
  if (s === 12) {
    if (sel === 0 || sel === 4) allertCash();
    else if (sel === 1 || sel === 3) nbCollPopup(calls, 0xa6, L, env.gui16);
    else if (sel === 2) nbCollPopup(calls, 0xa7, L, env.gui16);
  } else if (s === 13) nbCollPopup(calls, sel === 3 ? 0xa7 : sel === 4 ? 0xa6 : -1, L, env.gui16);
  else if (sel === 4) nbCollPopup(calls, 0xa7, L, env.gui16);
  okPop(s16(CY + 0x2d), 'T10:15');
}

/* NetMenu_Render @0x81808 as a native call list (replayed by rop3NotebookOps + paintRoP3NotebookOps).
 *  st   = the netmenu.js state ({ state, connType, menuSel, surveyRow, surveyAnswer }).
 *  data = { records, rankCount, rankFlag, cashSel, isTouchPhone = 1, year, month, textOf }
 *         records/rankCount = _cRankData/_iRankCnt; rankFlag = GameFrame+0x4a; cashSel =
 *         CashMain_getCurSel/getSelIdx (the cash cursor); year/month = _iCurYear/_iCurMonth;
 *         textOf(tok) is the rop3NotebookText contract: 'T<bank>:<id>' through the content banks AND
 *         'S:<literal>' -> the literal (sprintf + Text_getTextSize need the strings; state 11 measures
 *         its 'S:예' token, MainMenu_drawSKTYesNo Text_getTextSize(buf) @0x6eaa8 -> outline @0x6eac8).
 *         The host passes rop3NotebookTextOf, which already does both [R#13].
 *  fx   = per-frame mutable cells the arms step: { cm: nbCmEffState() (the _cEffSprMot slots),
 *         connRect: u8 (_iConnRect) }.
 *  env  = { paperMot, maxFrame, lcd: { W, H, CX, CY }, gui16: [w, h], frameNo }.
 *  Returns calls (array). Mutates fx (CMEff cells, the connecting counter). */
export function describeRoP3NetMenuCalls(/** @type {any} */ st, /** @type {any} */ data, /** @type {any} */ fx, /** @type {any} */ env) {
  const textOf = data.textOf;
  /** @type {any[]} */ const calls = [['GameMenu_drawDefaultBg']]; // @0x81814
  if (!((((u8(readMot(env.paperMot)) - 0x11) & 0xff) <= 1))) return calls; // @0x81828
  const L = env.lcd; const { CX, CY, W, H } = L; const ct = s8(st.connType);
  netMenuDrawHeader({ calls, ct, CX, CY });
  const s = s8(st.state);

  const yesNo = (/** @type {any} */ { lx, rx, yesTok, cmLeft }) => {
    const y = CY + 0x54; const sel = u8(st.menuSel);
    const yesLen = rop3EucKrLength(textOf(yesTok) ?? ''); const noLen = rop3EucKrLength(textOf('T0:1') ?? '');
    const patched = applyRoP3Patch(env?.policy ?? data?.policy ?? null, 'ROP3-B31', 'netmenuDraw:yesNoOutlineRgb', { state: s, sel });
    const yesOutline = patched ? 0x37322a : yesLen; const noOutline = patched ? 0x37322a : noLen;
    if (sel === 0) {
      calls.push(['HF_SetColor', 0x5f5b54], ['HF_DrawTextAnchorH', 'BUF', lx, y, yesTok, undefined, 1]);
      calls.push(['HF_SetColor', 0xffffff], ['HF_DrawTextOutline', 'BUF', rx, y, 'T0:1', noOutline, 1]);
      nbDrawCmEff(calls, fx.cm, 0, s16(rx - 0x23), s16(y - 0xb), 0, 0x12, env.maxFrame);
    } else {
      calls.push(['HF_SetColor', 0xffffff], ['HF_DrawTextOutline', 'BUF', lx, y, yesTok, yesOutline, 1]);
      calls.push(['HF_SetColor', 0x5f5b54], ['HF_DrawTextAnchorH', 'BUF', rx, y, 'T0:1', undefined, 1]);
      nbDrawCmEff(calls, fx.cm, 0, s16(lx - cmLeft), s16(y - 0xb), 0, 0x12, env.maxFrame);
    }
  };
  const yesNoPop = (/** @type {any} */ bodyY, /** @type {any} */ bodyTok) => {
    calls.push(['HF_SetColor', 0x37322a], ['HF_DrawTextAnchorH2', 'BUF', CX, bodyY, wrap(L), bodyTok, 0, 0, 0, 1]);
    yesNo({ lx: CX - 0x29, rx: CX + 0x29, yesTok: 'T0:0', cmLeft: 0x23 });
  };
  const okPop = (/** @type {any} */ bodyY, /** @type {any} */ bodyTok) => {
    calls.push(['HF_SetColor', 0x37322a], ['HF_DrawTextAnchorH2', 'BUF', CX, bodyY, wrap(L), bodyTok, 0, 0, 0, 1]);
    calls.push(['HF_SetColor', 0xffffff], ['HF_DrawTextOutline', 'BUF', CX, s16(CY + 0x54), 'T0:25', 0x37322a, 1]);
    nbDrawCmEff(calls, fx.cm, 0, s16(CX - 0x23), s16(CY + 0x54 - 0xb), 0, 0x12, env.maxFrame);
  };

  const zero = { rankNum: 0, playTime: 0, percent: 0, clearCnt: 0, phone: '', timer: 0 };
  const rankCommon = () => { // NetMenu_drawRankCommon @0x8139c
    for (const y of [CY - 0x2d, CY - 0x11, CY + 0xb]) calls.push(['DM_FillRectBlendingRGB', 'BUF', s16(CX - 0x62), s16(y), 0xc0, 0x17, 3, 0xdfdfdf]);
    calls.push(['DM_FillRectRGB', 'BUF', s16(CX - 0x61), s16(CY + 0x2c), 0xbe, 2, 0x37322a]);
    calls.push(['DM_FillRectBlendingRGB', 'BUF', s16(CX - 0x62), s16(CY + 0x3f), 0xc0, 0x32, 3, 0xdfdfdf]);
    calls.push(['DM_DrawRectRGB', 'BUF', s16(CX - 0x61), s16(CY + 0x40), 0xbe, 0x30, 0x969087]);
  };
  const rankType = (/** @type {any} */ i, /** @type {any} */ y0) => { // NetMenu_drawRankType @0x80d80
    const y = s16(y0 + 7); const r = data.records[i + 1] ?? zero;
    if (s !== 3) calls.push(['DM_FillRectRGB', 'BUF', s16(CX + 4), s16(y - 1), 1, 0xd, 0xa29c94]);
    else {
      calls.push(['DM_FillRectRGB', 'BUF', s16(CX - 0x11), s16(y - 1), 1, 0xd, 0xa29c94]);
      calls.push(['DM_FillRectRGB', 'BUF', s16(CX + 0x1c), s16(y - 1), 1, 0xd, 0xa29c94]);
    }
    calls.push(['HF_SetColor', 0xffffff], ['HF_DrawTextOutline', 'BUF', s16(CX - 0x53), y, `T8:${i + 5}`, 0x332f28, 0], ['HF_SetColor', 0x332f28]);
    if (s !== 3) {
      calls.push(['HF_DrawText', 'BUF', s16(CX - 0x22), y, tt(r.phone)]);
      const tok = (r.timer | 0) === 0x258 ? 'T8:10' : tt(rop3TimeToChar((r.timer | 0) * 1000));
      calls.push(['HF_DrawTextAnchorH', 'BUF', s16(CX + 0x30), y, tok, undefined, 1]);
    } else {
      calls.push(['HF_DrawText', 'BUF', s16(CX - 0x32), y, tt(r.phone)]);
      calls.push(['HF_DrawTextAnchorH', 'BUF', s16(CX + 0x10), y, tt(`${s8(u8(r.percent))}${textOf('T5:45') ?? ''}`), undefined, 2]);
      const tok = u8(r.clearCnt) === 0 ? 'T8:9' : tt(rop3TimeToChar((r.playTime | 0) * 1000));
      calls.push(['HF_DrawTextAnchorH', 'BUF', s16(CX + 0x3d), y, tok, undefined, 1]);
    }
  };
  const rankDetail = () => { // NetMenu_drawRankDetail @0x810a8
    for (let i = 0; i < 3 && s8(data.rankCount) > i; i += 1) rankType(i, s16(CY - 0x2d + 0x1c * i));
    const r0 = data.records[0] ?? zero;
    // Unconditional personal footer: every path through the zero-to-three board
    // loop lands on HF_SetColor(0xd2cbbd) @0x8113c, Network_getRankNum(0)
    // @0x81144 and the sprintf("%d%s") @0x81150-@0x81178. There is NO
    // zero-rank test — an empty local answer still draws 0위 and its 0%/미해결
    // (state 3) or 기록없음 (state 4) cells.
    calls.push(['HF_SetColor', 0xd2cbbd]);
    const buf = `${(r0.rankNum | 0)}${textOf('T8:8') ?? ''}`;
    const y = s16(CY + 0x53);
    if (s === 3) {
      calls.push(['DM_FillRectRGB', 'BUF', s16(CX + 0x11), s16(y - 1), 1, 0xd, 0xa29c94]);
      calls.push(['HF_DrawText', 'BUF', s16(CX - 0x55), y, tt(buf)]);
      calls.push(['HF_SetColor', 0x332f28]);
      calls.push(['HF_DrawTextAnchorH', 'BUF', s16(CX + 4), y, tt(`${s8(u8(r0.percent))}${textOf('T5:45') ?? ''}`), undefined, 2]);
      const tok = u8(r0.clearCnt) === 0 ? 'T8:9' : tt(rop3TimeToChar((r0.playTime | 0) * 1000));
      calls.push(['HF_DrawTextAnchorH', 'BUF', s16(CX + 0x36), y, tok, undefined, 1]);
    } else {
      calls.push(['HF_DrawTextAnchorH', 'BUF', s16(CX - 0x27), y, tt(buf), undefined, 2]);
      calls.push(['HF_SetColor', 0x332f28]);
      const tok = u8(data.rankFlag) === 0 ? 'T8:10' : tt(rop3TimeToChar((r0.timer | 0) * 1000));
      calls.push(['HF_DrawTextAnchorH', 'BUF', s16(CX + 0x16), y, tok, undefined, 1]);
    }
  };
  const allertCash = () => { // CollMain_drawEvtAllertCash @0x8d244
    const h = s16(env.gui16[1]); const y = s16(CY - h);
    nbDrawPopupY(calls, y, L, env.gui16);
    calls.push(['DM_FillRectRGB', 'BUF', s16(CX - 0x42), s16(y + 0x1e), 0x86, 1, 0x3b352c]);
    calls.push(['HF_SetColor', 0xffffff], ['HF_DrawItemTextOutlineH2', 'BUF', CX, s16(y + 0xf), s16(W - 0x14), 'T10:0', 0, 0, 1000, 0x3b352c, 1]);
    calls.push(['HF_SetColor', 0xc6beaf], ['HF_DrawItemTextOutlineH2', 'BUF', CX, s16(y + 0x22), s16(W - 0x14), 'T10:38', 0, 0, 1000, 0x3b352c, 1]);
    calls.push(['EventMgr_drawDnArrow', s16(W - 0x1d), s16(CY + 0x2a - h)]);
  };

  // 44-state dispatch (@0x81900): the arms are mutually exclusive on `s`, so
  // sequential guards replace the switch; unlisted states draw header only.
  if (s === 1 || s === 34) netMenuConnectingArm({ calls, CX, CY, fx, env });
  if (s === 3 || s === 4) { rankCommon(); rankDetail(); }
  if (s === 5) netMenuSurveyArm({ calls, st, data, CX, CY, fx, env });
  if (s === 9) yesNoPop(s16(CY - 0xf), (u8(data.isTouchPhone) !== 0 && s16(data.cashSel) === 0) ? 'T10:31' : `T10:${s8(data.cashSel) + 0x1a}`);
  if (s === 10) yesNoPop(s16(CY - 0xf), tt((textOf('T10:12') ?? '').replace('%d', String(s16(ROP3_CASH_PRICE[s8(data.cashSel)] ?? 0)))));
  if (s === 11) { // @0x81e88: GM_DrawEffect(_imgWon) + drawSKTYesNoPop
    calls.push(['GM_DrawEffect', s16(CX - 0x41), s16(CY + 0x54), '_imgWon', 0, 0x10, 0, 100, 100, 0, 0xff, 5, 9]);
    calls.push(['HF_SetColor', 0x37322a], ['HF_DrawTextAnchorH2', 'BUF', CX, s16(CY - 8), wrap(L), 'T10:13', 0, 0, 0, 1]);
    yesNo({ lx: s16(CX - 2 - 0x29), rx: CX + 0x29, yesTok: tt(textOf('T0:0') ?? ''), cmLeft: 0x27 });
  }
  if (s === 12 || s === 13 || s === 14) netMenuPurchaseArm({ calls, s, data, L, env, W, H, CY, allertCash, okPop });
  if (s === 16) okPop(s16(CY + 9), tt(ROP3_NET_STR_SHORTAGE.text));
  if (s === 30) calls.push(['HF_SetColor', 0xffffff], ['HF_DrawTextOutline', 'BUF', CX, s16(CY + 0x14), 'T6:5', 0x494949, 1]);
  if (s === 36) calls.push(['HF_SetColor', 0x37322a], ['HF_DrawTextAnchorH2', 'BUF', CX, s16(CY + 0xf), wrap(L), 'T6:11', 0, 0, 0, 1]);
  const okSpec = (/** @type {any} */ (NETMENU_OK_POP))[s];
  if (okSpec) okPop(s16(CY + okSpec[0]), okSpec[1]);
  const yesSpec = (/** @type {any} */ (NETMENU_YESNO_POP))[s];
  if (yesSpec) yesNoPop(s16(CY + yesSpec[0]), yesSpec[1]);
  return calls;
}
