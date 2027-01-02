// @ts-check
/*
 * RoP3 notebook / collection leaves — the native render routines as call
 * lists, transliterated from guest3.arm32 and replayed against Unicorn
 * (tools/rop-audit/rop3-notebook-cpu.py ->
 * tests/fixtures/rop3-parity-notebook/native-vectors.json,
 * tests/rop3-parity-notebook.test.js).
 *
 * Every describer returns the leaf's native primitive calls in order, in the
 * recorder's vocabulary ([name, ...args]; the LCD buffer argument reads
 * 'BUF'; strings are tokens: 'T<bank>:<id>' for Text_getText, '<Getter>:<id>'
 * for the ItemData_get* catalog getters, 'S:<text>' for MC_knlSprintk
 * buffers; 'sp' rows are SP_drawSprite [sprite, action, dir, cell, x, y,
 * flags, drawnCell]). `rop3NotebookOps` maps a call list onto the shared
 * painter vocabulary (src/render/rop3/mainmenu.js) and
 * `paintRoP3NotebookOps` paints it.
 *
 * Shared state models (struct-exact):
 *  - MenuFrame (MenuFrame_setSelMenu @0x773ec / setPage @0x775f0): cur +0
 *    (s16), count +2, b4 +4, cols +5, perPage +6, pages +7.
 *  - _cEffSprMot (MenuFrame_changeCMCursorEff @0x77258 / drawCMEff @0x78a98):
 *    per slot [action, cell]; every draw advances the slot's cell.
 */
import { paintRoP3MainMenuNative, rop3DmAnchorTopLeft } from './main-menu.js';
import { describeRoP3ScrollBar } from './menu.js';
import { describeRoP3CloseUpImage } from './event-closeup.js';
import { rop3ConstantDrawBorderRectBlending, dmDrawRectRGB, rop3Css565 } from './prim565.js';
import { hasFbBlit, blitRop3Image } from './rop3-draw.js';
import { tokenizeRoP3, rope3CharAdvance, ROPE3_COLOR, rop3HfLineWidth } from './text.js';
import { ROP3_ENG_WIDTHS, ROP3_HF } from './textbox.js';
import { miniMapFloor, miniMapMot } from '../../domain/data/catalogs.js';
import { decodeCp949Lossy } from '../../../../platform/primitives/cp949.js';
import { applyRoP3Patch, fireRoP3Patch, isRoP3PatchEnabled } from '../../domain/patches/policy.js';

const s8 = (/** @type {any} */ v) => (v << 24) >> 24;
const s16 = (/** @type {any} */ v) => (v << 16) >> 16;
const tdiv = (/** @type {any} */ a, /** @type {any} */ b) => Math.trunc(a / b);

export const ROP3_HEIGHT_HAN = 11;
/** _iGmPaperSprMot as read AFTER GameMenu_drawPaper stepped it (a number, or
 *  a getter over the live paper machine). */
const readMot = (/** @type {any} */ m) => (typeof m === 'function' ? m() : m); // _HEIGHT_HAN (HF font line height)

/* ============================== MenuFrame ============================== */

/* MenuFrame_setMenu @0x7745c -> setSelMenu @0x773ec(m, b4, cols, count, cur 0). */
export function nbSetMenu(/** @type {any} */ b4, /** @type {any} */ cols, /** @type {any} */ count, /** @type {any} */ cur = 0) {
  return { cur: s16(cur), count: s16(count), b4: s8(b4), cols: s8(cols), perPage: s8(count), pages: 1, curRow: s8(tdiv(cur, cols)), rows: s8(count % cols > 0 ? tdiv(count, cols) : tdiv(count, cols) - 1) };
}
/* MenuFrame_setPage @0x775f0: +6 perPage, +7 pages = (count-1)/perPage + 1. */
export function nbSetPage(/** @type {any} */ m, /** @type {any} */ perPage) {
  m.perPage = s8(perPage);
  m.pages = s8(tdiv(m.count - 1, perPage) + 1);
  return m;
}
/* MenuFrame_getCurPage @0x77614. */
export function nbGetCurPage(/** @type {any} */ m) {
  return m.perPage <= 1 ? 1 : s8((tdiv(m.cur, m.perPage) + 1) & 0xff);
}
/* MenuFrame_getStartIdxPage @0x779fc. */
export function nbGetStartIdxPage(/** @type {any} */ m, /** @type {any} */ page) { return s16((page - 1) * m.perPage); }
/* MenuFrame_getMaxLine @0x77694. */
export function nbGetMaxLine(/** @type {any} */ m) { return s8(tdiv(m.count + m.cols - 1, m.cols)); }
/* MenuFrame_getLinePerPage @0x77644. */
export function nbGetLinePerPage(/** @type {any} */ m, /** @type {any} */ page) {
  const n = m.pages > page ? m.perPage & 0xff : (((m.count - 1) % m.perPage) + 1) & 0xff;
  return s8(tdiv(m.cols - 1 + s8(n), m.cols));
}
/* MenuFrame_shiftCurSel3 @0x772e8: 0x36 / -4 step +1, everything else -1, both mod count. */
export function nbShiftCurSel3(/** @type {any} */ cur, /** @type {any} */ count, /** @type {any} */ key) {
  const up = key !== 0x34 && (key === 0x36 || key === -4);
  if (count <= 0) return s16((cur + (up ? 1 : -1)) & 0xffff);
  const v = up ? (cur + 1) % count : (cur - 1 + count) % count;
  return s16(v & 0xffff);
}
/* MenuFrame_keyLeftRight @0x77378: -3/0x34 -> shiftCurSel(-3), -4/0x36 -> shiftCurSel(-4). */
export function nbKeyLeftRight(/** @type {any} */ m, /** @type {any} */ key) {
  if (key === -3 || key === 0x34) { m.cur = nbShiftCurSel3(m.cur, m.count, -3); return 1; }
  if (key === -4 || key === 0x36) { m.cur = nbShiftCurSel3(m.cur, m.count, -4); return 1; }
  return 0;
}
/* MenuFrame_shiftRow @0x7784c (code -3 up, -4 down). */
export function nbShiftRow(/** @type {any} */ m, /** @type {any} */ code) {
  const maxLine = nbGetMaxLine(m);
  if (maxLine <= 1) return;
  let cur = m.cur & 0xffff;
  const cols = m.cols;
  if (code === -4) {
    if (m.count - cols > s16(cur)) cur = (cur + cols) & 0xffff;
    else {
      cur = (m.cur + cols * (1 - maxLine)) & 0xffff;
      if (s16(cur) < 0) cur = (m.count - 1) & 0xffff;
    }
  } else if (s16(cur) >= cols) {
    cur = (cur - cols) & 0xffff;
  } else {
    cur = (m.cur + cols * (maxLine - 1)) & 0xffff;
    if (s16(cur) >= m.count) cur = (m.count - 1) & 0xffff;
  }
  m.cur = s16(cur);
}
/* MenuFrame_keyUpDownRow @0x77920: -1/0x32 up, -2/0x38 down. */
export function nbKeyUpDownRow(/** @type {any} */ m, /** @type {any} */ key) {
  if (key === -1 || key === 0x32) { nbShiftRow(m, -3); return 1; }
  if (key === -2 || key === 0x38) { nbShiftRow(m, -4); return 1; }
  return 0;
}

/* ================================ CMEff ================================ */

/** _cEffSprMot (4 slots of [action, cell]). */
export function nbCmEffState() { return [[0, 0], [0, 0], [0, 0], [0, 0]]; }
/* MenuFrame_changeCMCursorEff @0x77258: action, cell 0. */
export function nbChangeCmEff(/** @type {any} */ cm, /** @type {any} */ slot, /** @type {any} */ action) { cm[slot] = [s8(action), 0]; }
/* MenuFrame_drawCMEff @0x78a98(slot, x, y, dir, flags): SP_drawSprite clamps
 *  the cell (out of [0, max] -> 0) and returns it; max > drawn steps it. */
/**
 * @param {any} calls
 * @param {any} cm
 * @param {any} slot
 * @param {any} x
 * @param {any} y
 * @param {any} dir
 * @param {any} flags
 * @param {any} maxFrame
 */
export function nbDrawCmEff(calls, cm, slot, x, y, dir, flags, maxFrame) {
  const [action, cell] = cm[slot];
  const max = s8(maxFrame('CMEFF', action));
  const drawn = s8(cell) < 0 || s8(cell) > max ? 0 : s8(cell);
  calls.push(['sp', 'CMEFF', action, dir, s8(cell), x, y, flags, drawn]);
  cm[slot] = [action, max > drawn ? drawn + 1 : drawn];
}

/* ============================ MissionMenu =============================== */

/* MissionMenu_Init @0x87958: setMenu(_missionMenu, 3, 5, 20) + setPage(15). */
export function nbMissionMenuInit() { return nbSetPage(nbSetMenu(3, 5, 20), 15); }

/* MissionMenu_OnMsgOpen(1) @0x87998 effects on the leaf model: Init,
 *  _iOpenMission = the set count over ids 0..19, CMEff slot 0 action 0xf and
 *  slot 1 action 0x11, paper 0xf in game (@0x87ab8), T_D page 0xa in game /
 *  0xf in the collection. */
export function nbMissionOpen(/** @type {any} */ { getSwitch, inGame }) {
  let open = 0;
  for (let i = 0; i < 20; i += 1) if (getSwitch(i)) open += 1;
  const cm = nbCmEffState();
  nbChangeCmEff(cm, 0, 0x0f);
  nbChangeCmEff(cm, 1, 0x11);
  return { mm: nbMissionMenuInit(), openMission: s8(open), cm, paperOpen: inGame ? 0x0f : null, tdPage: inGame ? 0x0a : 0x0f };
}

/* MissionMenu_KeyPressed @0x86fac. Returns 'swallow' | 'close' | 'move' | 'none'. */
export function nbMissionKey(/** @type {any} */ st, /** @type {any} */ key, /** @type {any} */ { inGame, paperMoving }) {
  if (paperMoving) return 'swallow';
  if (key === -16 || key === 0x37) {
    if (key === 0x37 && !inGame) return 'none';
    return 'close';
  }
  if (key === -4 || key === -3 || key === 0x34 || key === 0x36) { nbKeyLeftRight(st.mm, key); return 'move'; }
  if (key === -2 || key === -1 || key === 0x32 || key === 0x38) { nbKeyUpDownRow(st.mm, key); return 'move'; }
  return 'none';
}

/* MissionMenu_checkTouchPoint @0x866d4: 15003..15017 cells (page offset
 *  perPage when cur >= perPage), 15000 -> -16, 15001 -> -1, 15002 -> -2. */
export function nbMissionTap(/** @type {any} */ st, /** @type {any} */ act) {
  const m = st.mm;
  if (act > 15002 && act <= 15017) {
    const idx = s8(((act - 15003) + (m.cur >= m.perPage ? m.perPage & 0xff : 0)) & 0xff);
    if (m.count > idx) {
      if (idx !== m.cur) { m.cur = idx; return { kind: 'cursor', idx }; }
      return { kind: 'key', key: -5 };
    }
    return { kind: 'none' };
  }
  if (act === 15000) return { kind: 'key', key: -16 };
  if (act === 15001) return { kind: 'key', key: -1 };
  if (act === 15002) return { kind: 'key', key: -2 };
  return { kind: 'none' };
}

/* CollMain_drawPercent @0x8ccc0(x, y, open, total). */
export function nbDrawPercent(/** @type {any} */ calls, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ open, /** @type {any} */ total) {
  const s = `${open}/${total}\n`;
  calls.push(['HF_SetColor', 0x2f2d2a]);
  calls.push(['HF_DrawTextAnchorH', 'BUF', x, y, `S:${s}`, s.length - 1, 0]);
  calls.push(['DM_FillRectRGB', 'BUF', x, s16(y + 0xc), 0x3a, 2, 0x706c65]);
  calls.push(['DM_FillRectRGB', 'BUF', x, s16(y + 0xc), tdiv(0x3a * open, total), 2, 0x39332a]);
}

/* MissionMenu_drawIcon @0x87164(x, y, sw, isCur), for NetMenu_drawSurveyMenu @0x81594. */
/**
 * @param {any} calls
 * @param {any} x
 * @param {any} y
 * @param {any} sw
 * @param {any} isCur
 * @param {any} cm
 * @param {any} maxFrame
 */
export function nbMissionIcon(calls, x, y, sw, isCur, cm, maxFrame) { missionIcon(calls, x, y, sw, isCur, { cm }, maxFrame); }

/* MissionMenu_drawIcon @0x87164(x, y, sw, isCur). */
/**
 * @param {any} calls
 * @param {any} x
 * @param {any} y
 * @param {any} sw
 * @param {any} isCur
 * @param {any} st
 * @param {any} maxFrame
 */
function missionIcon(calls, x, y, sw, isCur, st, maxFrame) {
  if (sw === 1) {
    calls.push(['Constant_drawBorderRectBlending', x, y, 0x22, 0x17, 3, 0xdadada, 3]);
    nbDrawCmEff(calls, st.cm, 1, s16(x + 0xa), s16(y + 5), 0, 0x12, maxFrame);
  } else if (sw === 0) {
    calls.push(['DM_FillRectBlendingRGB', 'BUF', x, y, 0x22, 0x17, 3, 0xdadada]);
    nbDrawCmEff(calls, st.cm, 0, s16(x + 0xb), s16(y + 5), 0, 0x12, maxFrame);
  } else {
    calls.push(['DM_FillRectBlendingRGB', 'BUF', x, y, 0x22, 0x17, 3, 0xdadada]);
    calls.push(['DM_FillRectRGB', 'BUF', x + 0xb, y + 0xa, 0xc, 2, 0x504d49]);
  }
  if (isCur) calls.push(['Constant_drawBorderRect', x, y, 0x22, 0x17, 3, 0xdad5c5, 0x64]);
}

/* MissionMenu_Render @0x8784c (+ drawMission @0x873c4). `st` = {mm, cm,
 *  openMission}; `getSwitch(i)` = GameData_getMissionSwitch. */
export function describeRoP3MissionNative(/** @type {any} */ { st, inGame, paperMot, onPaper = null, getSwitch, maxFrame, lcd }) {
  const { CX, CY } = lcd;
  const /** @type {any} */ calls = [];
  calls.push(inGame ? ['Map_drawMap', 0] : ['GameMenu_drawBg']);
  calls.push(['GameMenu_drawPaper', 0]);
  onPaper?.(0);
  if (inGame && readMot(paperMot) !== 0x11) return calls;
  calls.push(['Gbm_DrawGbmImg', '@_cGUIImage', 0x15, CX - 0x6c, CY - 0x51, 9]);
  if (!inGame) calls.push(['MainMenu_drawSubTitle', 'T5:10', s16(CX - 0x20)]);
  // drawMission
  if (inGame) {
    calls.push(['DM_FillRectBlendingRGB', 'BUF', CX - 0x2e, CY - 0x2d, 0x5c, 0x13, 3, 0xa2a09d]);
    calls.push(['HF_SetColor', 0xffffff]);
    calls.push(['HF_DrawText', 'BUF', CX - 0x22, CY - 0x29, 'T3:1']);
    const s = `${st.openMission}/20`;
    calls.push(['HF_SetColor', 0xccc1a2]);
    calls.push(['HF_DrawTextAnchorH', 'BUF', CX + 0x12, CY - 0x29, `S:${s}`, s.length, 1]);
  } else {
    nbDrawPercent(calls, s16(CX - 0x6b), s16(CY - 0x32), st.openMission, 20);
  }
  const m = st.mm;
  const page = nbGetCurPage(m);
  let idx = nbGetStartIdxPage(m, page) & 0xffff;
  const yEnd = s16(CY + 0x24);
  let y = (CY - 0x12) & 0xffff;
  for (;;) {
    const end = s16(idx + 5);
    let x = (CX - 0x66) & 0xffff;
    while (m.count > s16(idx)) {
      const i = s16(idx);
      missionIcon(calls, s16(x), s16(y), s8(getSwitch(i)), m.cur === i, st, maxFrame);
      idx = (idx + 1) & 0xffff;
      x = (x + 0x28) & 0xffff;
      if (end === s16(idx)) break;
    }
    if (yEnd === s16(y)) break;
    y = (y + 0x1b) & 0xffff;
  }
  if (m.pages > 1) calls.push(['MenuFrame_drawScrollBar', CX + 0x68, CY - 0xb, m.pages, page, 0x3f]);
  calls.push(['DM_FillRectBlendingRGB', 'BUF', CX - 0x6a, CY + 0x44, 0xd4, 0x3c, 3, 0xdfdfdf]);
  calls.push(['DM_FillRectRGB', 'BUF', CX - 0x6a, CY + 0x58, 0xd4, 2, 0x4c4944]);
  calls.push(['HF_SetColor', 0xffffff]);
  calls.push(['ItemData_DrawOutlineTextAnchor', 'BUF', CX, CY + 0x49, `MissionTitle:${m.cur}`, 0x494949, 1, 1]);
  calls.push(['HF_SetColor', 0x32302d]);
  if (m.cur > 4 && getSwitch(m.cur) === 0) {
    calls.push(['HF_DrawTextAnchorH2', 'BUF', CX - 0x61, CY + 0x60, 0xc2, 'T0:24', 0, 0, null, 0]);
  } else {
    calls.push(['ItemData_DrawTextAnchor', 'BUF', CX - 0x61, CY + 0x60, 0xc2, `MissionDsc:${m.cur}`, 0]);
  }
  return calls;
}

/* =============================== MiniMap ================================ */

/* MiniMap_OnMsgOpen(1) @0x86e04 decisions: the shown flag
 *  (_isMipimapOn && _iMiniMapIdx != -1), the T_GAME 2 popup otherwise
 *  (MenuFrame_setPopupMsg(3, 2, 0x50) @0x86f24), the map switch stamp for
 *  idx <= 0x2a (GameData_setMiniMapSwitch + checkAllMiniMapOn ->
 *  setMissionSwitch(15, 1)) and paper 0xf (@0x86e1c, both arms). */
export function nbMiniMapOpen(/** @type {any} */ { on, idx }) {
  const shown = !!on && idx !== -1;
  return { shown, popup: shown ? null : { bank: 3, id: 2, w: 0x50 }, stamp: shown && idx <= 0x2a ? idx : null, paperOpen: 0x0f, tdPage: 0x0c };
}

/* GameData_checkAllMiniMapOn @0x4cb84: AND of ids 0..0x2a except 0x23. */
export function nbCheckAllMiniMapOn(/** @type {any} */ get) {
  let all = 1;
  for (let i = 0; i <= 0x2a; i += 1) if (i !== 0x23) all &= get(i);
  return all;
}

/* [P3-C31] The two MiniMap_loadRes @0x86d54 holders: `_cMiniFloorImg @0xbf250`
 *  (i/MGR_MAP_F) and `_cSprMiniMap @0xbf258` (s/SPR_MAP_%02d + i/MGR_MAP_%02d).
 *  Minimap_freeRes @0x86c8c (only from MiniMap_KeyPressed's close @0x86d20)
 *  releases both: SP_releaseSpResS / Gbm_ReleaseGbmData -> UM_knlFree @0x8f724
 *  `str #0,[holder]`. */
export const /** @type {any} */ ROP3_MINIMAP_RES_HOLDERS = Object.freeze(['@_cMiniFloorImg', '@_cSprMiniMap']);

/* [P3-C31] MiniMap_OnMsgOpen(1) @0x86e04, its state half, over the SIGNED room
 *  index `idx` (ldrsb @0x86e94):
 *   - shown arm (on && idx != -1, @0x86e84/@0x86e98): MiniMap_getCurFloor
 *     @0x86ea0 -> mn.floor (strb @0x86ebc), MiniMap_getCurMapMot @0x86ec0 ->
 *     mn.mot (strb @0x86ecc), MiniMap_loadRes(floor) @0x86ed4 (resLoaded);
 *   - popup arm (MenuFrame_setPopupMsg(3,2,0x50) @0x86f24): mn stays STALE and
 *     nothing loads, so ROP3_MINIMAP_RES_HOLDERS stay released;
 *   - visit stamp (on && idx != -1 && idx <= 0x2a, @0x86efc): a first visit
 *     sets the _switchMiniMap bit in `visit` (6 B, LSB-first, mutated in place,
 *     GameData_setMiniMapSwitch @0x4cb38); then GameData_checkAllMiniMapOn
 *     @0x4cb84 -> award15 (the caller runs setMissionSwitch(15, 1), @0x86f78).
 *  `mn` = {floor, mot}, the persistent twin of _iMnMapFloor @0xbf240 /
 *  _iMnMapMotIdx @0xbf2cc (.bss 0). */
export function nbMiniMapOpenNative(/** @type {any} */ { on, idx, mn, visit = null }) {
  const open = nbMiniMapOpen({ on, idx });
  if (open.shown) {
    const floor = miniMapFloor(idx);
    mn.floor = floor;
    mn.mot = miniMapMot(floor, idx);
  }
  let award15 = false;
  if (open.stamp !== null && Array.isArray(visit)) {
    const bit = (/** @type {any} */ i) => ((visit[i >> 3] ?? 0) >>> (i & 7)) & 1;
    if (!bit(open.stamp)) {
      visit[open.stamp >> 3] = ((visit[open.stamp >> 3] ?? 0) | (1 << (open.stamp & 7))) & 0xff;
      award15 = nbCheckAllMiniMapOn(bit) === 1;
    }
  }
  return { ...open, idx, floor: mn.floor, mot: mn.mot, resLoaded: open.shown, award15 };
}

/* MiniMap_KeyPressed @0x86ccc: -5 / 0x35 / 0x39 / -16 close (Minimap_freeRes +
 *  GameFrame_SetElementFunc); with the map shown the keys wait for the paper. */
export function nbMiniMapKey(/** @type {any} */ key, /** @type {any} */ { shown, paperMoving }) {
  if (shown && paperMoving) return 'swallow';
  return key === -5 || key === 0x35 || key === 0x39 || key === -16 ? 'close' : 'none';
}

/* MiniMap_checkTouchPoint @0x86604: shown -> act 15000 sends -16; popup ->
 *  any point of the LCD sends -5. Either way initTouchPoint. */
export function nbMiniMapTap(/** @type {any} */ act, /** @type {any} */ { shown, inLcd = true }) {
  if (shown) return act === 15000 ? { kind: 'key', key: -16 } : { kind: 'none' };
  return inLcd ? { kind: 'key', key: -5 } : { kind: 'none' };
}

/* MiniMap_Render @0x86bd0 (+ drawMinimap @0x86964 / drawOffMinimap @0x86858). */
export function describeRoP3MiniMapNative(/** @type {any} */ { on, idx, paperMot, onPaper = null, floor, mot, goal, lcd, heightHan = ROP3_HEIGHT_HAN }) {
  const { CX, CY } = lcd;
  const /** @type {any} */ calls = [['Map_drawMap', 0]];
  if (on && idx !== -1) {
    calls.push(['GameMenu_drawPaper', 0]);
    onPaper?.(0);
  } else {
    calls.push(['DM_FillRectBlendingRGB', 'BUF', CX - 0x70, CY - 0x17, 0xe1, 0x28, 3, 0x6e685c]);
    calls.push(['MenuFrame_drawPopupOnlyMsgY', 0xb7b7b7, 0x494949, s16(CY - 3 - (heightHan >> 1)), heightHan]);
  }
  if (readMot(paperMot) !== 0x11 || !on) return calls;
  calls.push(['Gbm_DrawGbmImg', '@_cMiniFloorImg', floor, CX - 0x6e, CY - 0x4e, 9]);
  calls.push(['HF_SetColor', 0x3b352c]);
  calls.push(['ItemData_DrawText', 'BUF', CX - 0x54, CY - 0x46, `RoomTitle:${idx < 0 ? 0 : idx}`]); // CSV_getText(row -1) lands on row 0's string (recorded)
  calls.push(['sp', '@_cSprMiniMap', mot, 0, 0, CX, CY + 0x12, 0x12, 0]);
  calls.push(['DM_FillRectBlendingRGB', 'BUF', CX - 0x6d, CY + 0x5b, 0xd7, 0x27, 3, 0xdfdfdf]);
  calls.push(['DM_FillRectRGB', 'BUF', CX - 0x6d, CY + 0x6f, 0xd7, 2, 0x4c4944]);
  calls.push(['Gbm_DrawGbmImg', '@_cGUIImage', 0xf, CX + 0x4e, CY + 0x4f, 9]);
  if (goal !== -1) {
    calls.push(['HF_SetColor', 0xffffff]);
    calls.push(['ItemData_DrawOutlineTextAnchor', 'BUF', CX, CY + 0x5f, `GoalTitle:${goal}`, 0x404040, 1, 1]);
    calls.push(['HF_SetColor', 0x2c2a27]);
    calls.push(['ItemData_DrawTextAnchor', 'BUF', CX, CY + 0x74, 0xd1, `GoalDsc:${goal}`, 1]);
  } else {
    calls.push(['DM_SetFgColor', 0x404040]);
    calls.push(['DM_FillRect', 'BUF', CX - 4, CY + 0x65, 8, 2]);
    calls.push(['DM_FillRect', 'BUF', CX - 4, CY + 0x79, 8, 2]);
  }
  return calls;
}

/* =============================== CharMenu =============================== */

/* GameData_getCountEnableChar(mode) @0x4c98c over chars 0..9: mode 0 = the
 *  pass list (not the current player, getSwitchPassChar); mode 1 = in game
 *  getSwitchChar 1|2, out of game getSwitchListUpChar 1|2 (state 1 counts
 *  into _countOnChar). Returns { ids, onCount }. */
export function nbCountEnableChar(/** @type {any} */ mode, /** @type {any} */ { inGame, getSwitchChar, getListUpChar, getPassChar, curPlayer = -1 }) {
  const /** @type {any} */ ids = [];
  let onCount = 0;
  for (let i = 0; i < 10; i += 1) {
    if (mode === 0) {
      if (curPlayer !== i && (getPassChar(i) & 0xff)) ids.push(i);
      continue;
    }
    const v = s8((inGame ? getSwitchChar(i) : getListUpChar(i)) & 0xff);
    if (v === 1) { ids.push(i); onCount += 1; } else if (v === 2) ids.push(i);
  }
  return { ids, onCount };
}

/* CharMenu_isNotShowHeroChar @0x32b9c: GameData_getShowCharArrayIdx (table
 *  @0x9fec4 {0:0, 2:1, 4:2, 9:3}) -1 -> 0, else _switchShowChar[idx] == 0. */
export const /** @type {any} */ ROP3_SHOW_CHAR_IDX = Object.freeze([0, -1, 1, -1, 2, -1, -1, -1, -1, 3]);
export function nbIsNotShowHeroChar(/** @type {any} */ ch, /** @type {any} */ showCharBytes) {
  const idx = (ch & 0xff) <= 9 ? ROP3_SHOW_CHAR_IDX[ch & 0xff] : -1;
  if (idx === -1) return 0;
  const v = (showCharBytes?.[idx] ?? 0) & 0xff;
  return v === 0 ? 1 : 0;
}

/* CharMenu_loadSprite @0x33350: the record pair i/MGR_CH_%02d (img) +
 *  s/SPR_CH_%02d (spr) behind _sprCharMenu for char `ch`. */
export function nbCharSpriteIds(/** @type {any} */ ch, /** @type {any} */ { sw10, inGame, notShow }) {
  let r8 = ch;
  let r5;
  if (sw10 && ch === 4) { r8 = 10; r5 = 4; } else if (r8 === 10) r5 = 4; else if (r8 === 9) r5 = 3; else r5 = r8 & 0xff;
  if (notShow(r8)) return { img: 0xc, spr: 0xc };
  if (!(r8 === 10 && !inGame)) return { img: s8(r5), spr: r8 };
  if (!notShow(4)) return { img: s8(r5), spr: 10 };
  return { img: 0xc, spr: 0xc };
}

/* CharMenu_init(1) @0x34004 + CharMenu_OnMsgOpen(1) @0x34064: closeMenu,
 *  setMenu(count, 1, count) + setPage(7), selChar(0) (CMEff 0 action 4),
 *  then CMEff 0 action 5; paper 0 (4 when the sheet was 7) in game. */
export function nbCharOpen(/** @type {any} */ { ids, inGame }) {
  const cm = nbCmEffState();
  const m = nbSetPage(nbSetMenu(ids.length & 0xff, 1, ids.length), 7);
  m.cur = 0;
  nbChangeCmEff(cm, 0, 4);
  nbChangeCmEff(cm, 0, 5);
  return { mm: m, ids: [...ids], cm, inGame: !!inGame };
}

/* CharMenu_selChar @0x33460: cur, CMEff 0 action 4, sprite reload. */
export function nbCharSel(/** @type {any} */ st, /** @type {any} */ idx) {
  st.mm.cur = s16(idx);
  nbChangeCmEff(st.cm, 0, 4);
}

/* CharMenu_KeyPressed @0x33e38. Returns 'swallow' | 'tab' | 'close' |
 *  'info' | 'move' | 'none'. */
export function nbCharKey(/** @type {any} */ st, /** @type {any} */ key, /** @type {any} */ { paperMoving }) {
  if (paperMoving) return 'swallow';
  if (key === 0x31 || key === 0x33) return st.inGame ? 'tab' : 'none';
  if (key === -16) return 'close';
  if (key === -5 || key === 0x35) return st.mm.count > 0 ? 'info' : 'none';
  if (st.mm.count <= 1) return 'none';
  if (nbKeyUpDownRow(st.mm, key)) { nbCharSel(st, st.mm.cur); return 'move'; }
  return 'none';
}

/* CharMenu_checkTouchPoint @0x33c0c (in game: T_D_GM page 3 + 4|5; out of
 *  game T_D_MM 0x10|0x11). Returns { kind, ... }. */
export function nbCharTap(/** @type {any} */ st, /** @type {any} */ act) {
  const m = st.mm;
  const [close, c0, cN, nextPg, prevPg] = st.inGame ? [15004, 15005, 15011, 15012, 15013] : [15000, 15001, 15007, 15008, 15009];
  if (st.inGame && act >= 15000 && act <= 15003) return { kind: 'tab', tab: act - 14999 };
  if (act >= c0 && act <= cN) {
    const idx = s16((m.cur >= m.perPage ? m.perPage : 0) + (act - c0));
    if (m.count > idx) {
      if (idx === m.cur) return { kind: 'key', key: -5 };
      nbCharSel(st, idx);
      return { kind: 'cursor', idx };
    }
    return { kind: 'none' };
  }
  if (act === close) return { kind: 'key', key: -16 };
  if (act === nextPg) {
    if (m.pages <= 1) return { kind: 'none' };
    nbCharSel(st, m.perPage);
    return { kind: 'cursor', idx: m.cur, page: 2 };
  }
  if (act === prevPg) {
    if (m.pages <= 1) return { kind: 'none' };
    nbCharSel(st, m.perPage - 1);
    return { kind: 'cursor', idx: m.cur, page: 1 };
  }
  return { kind: 'none' };
}

/**
 * @param {any} arg
 * @returns {any}
 */
function nbCharMenuRow(arg) {
  const { calls, st, m, inGame, getSwitchChar, notShow, maxFrame, CX, CY, nameX, jobX, cmX, idx, y } = arg;
  const ch = s8(st.ids[idx] ?? 0);
  const name = `CharName:${ch}`;
  const job = `CharJob:${ch}`;
  const sw = inGame ? (getSwitchChar(ch) & 0xff) : 1;
  if (m.cur !== idx) {
    calls.push(['HF_SetColor', s8(sw) === 2 ? 0x692c15 : 0x575757]);
    calls.push(['ItemData_DrawText', 'BUF', nameX, s16(y), name]);
    calls.push(['ItemData_DrawText', 'BUF', jobX, s16(y), job]);
  } else {
    let /** @type {any} */ outline;
    if (s8(sw) === 2) { calls.push(['HF_SetColor', 0xe4d4bf]); outline = 0x692c15; } else { calls.push(['HF_SetColor', 0xffffff]); outline = 0x4e4842; }
    calls.push(['ItemData_DrawOutlineText', 'BUF', nameX, s16(y), name, outline, 1]);
    calls.push(['ItemData_DrawOutlineText', 'BUF', jobX, s16(y), job, outline, 1]);
    nbDrawCmEff(calls, st.cm, 0, cmX, s16(y - 8), 0, 0x12, maxFrame);
    let /** @type {any} */ action;
    if (notShow(ch)) action = ch === 4 ? 1 : 0;
    else action = s8(sw) === 1 ? 0x14 : 0x15;
    calls.push(['sp', '@_sprCharMenu', action, 0, 0, s16(CX + 0xf), s16(CY + 0x28 + (inGame ? 0 : 0xb)), 0x12, 0]);
  }
}

/**
 * @param {any} calls
 * @param {any} arg
 * @returns {any}
 */
function nbCharMenuPageArrows(calls, arg) {
  const { CX, CY, dy, m, page } = arg;
  if (m.pages <= 1) return;
  const eff = (/** @type {any} */ child, /** @type {any} */ x, /** @type {any} */ y2, /** @type {any} */ flip) => calls.push(['DM_DrawEffect', x, y2, '_cCMImage', child, flip, 0, 100, 100, 0, 255, 5, 9]);
  if (page !== 1) {
    eff(6, s16(CX - 0x72), s16(CY + 0x7c + dy), 4);
    eff(1, s16(CX - 0x63), s16(CY + 0x7d + dy), 0x10);
  }
  if (page === 1 || page !== m.pages) {
    eff(6, s16(CX - 0xc), s16(CY + 0x7c + dy), 0x10);
    eff(0, s16(CX - 0x27), s16(CY + 0x7d + dy), 0x10);
  }
}

/* CharMenu_Render @0x33f34 (+ drawBg @0x334ac). `getSwitchChar(ch)` (in
 *  game), `notShow(ch)` = isNotShowHeroChar, `charCnt` = _iCharCnt. */
export function describeRoP3CharMenuNative(/** @type {any} */ { st, inGame, paperMot, getSwitchChar, notShow, charCnt = 0, maxFrame, lcd }) {
  const { CX, CY, H } = lcd;
  const /** @type {any} */ calls = [['GameMenu_drawDefaultBg']];
  if (inGame) {
    if (readMot(paperMot) !== 6) return calls;
  } else {
    calls.push(['MainMenu_drawCollTitle', 0xb]);
    calls.push(['MainMenu_drawSubTitle', 'T5:10', s16(CX + 0x1c)]);
    nbDrawPercent(calls, s16(CX - 0x6b), s16(CY - 0x33), charCnt, 0x64);
  }
  const m = st.mm;
  const dy = inGame ? 0 : -12;
  let y = (inGame ? CY - 0xf : CY - 0x1b) & 0xffff;
  const page = nbGetCurPage(m);
  const lpp = nbGetLinePerPage(m, page);
  const start = nbGetStartIdxPage(m, page);
  const nameX = s16(CX - 0x6f);
  const jobX = nameX + 0x2b;
  const cmX = s16(nameX - 9);
  if (lpp > 0 && s8(start & 0xff) <= 0xb) {
    const fp = start & 0xff;
    let r5 = 0;
    let r6 = 0;
    let r8 = fp;
    for (;;) {
      const idx = s8(r8);
      nbCharMenuRow({ calls, st, m, inGame, getSwitchChar, notShow, maxFrame, CX, CY, nameX, jobX, cmX, idx, y });
      r5 = (r5 + 1) & 0xff;
      if (lpp <= s8(r5)) break;
      r6 += 1;
      if (s8((fp + r6) & 0xff) > 0xb) break;
      r8 = (fp + r5) & 0xff;
      y = (y + 0x14) & 0xffff;
    }
  }
  nbCharMenuPageArrows(calls, { CX, CY, dy, m, page });
  if (H > 0x144) calls.push(['DM_FillRectRGB', 'BUF', 0, CY + 0xa2, lcd.W, CY - 0xa2, 0]);
  return calls;
}

/* ============================ CharInfoMenu ============================== */

/** _iRandomNoteX / _iRandomNoteY (s8 tables, guest .data) — the jitter of each
 *  profile note in the 5-wide grid. */
export const /** @type {any} */ ROP3_RANDOM_NOTE_X = Object.freeze([0, 1, 3, 2, 2, 1, 1, 0, 1, 2, 1, 3, 2, 0, 2, 2, 1, 3, 1, 1, 0, 0, 0, 0]);
export const /** @type {any} */ ROP3_RANDOM_NOTE_Y = Object.freeze([1, 2, 0, 1, 0, 2, 2, 2, 0, 2, 3, 2, 1, 3, 0, 0, 3, 1, 2, 2, 1, 0, 0, 0]);

/* GameData_getCountEnableProfile(ch) @0x4cc68: profiles ch*10 .. ch*10+9
 *  whose 2-bit switch is > 0 (s8). */
export function nbCountEnableProfile(/** @type {any} */ ch, /** @type {any} */ getSwitchProfile) {
  const /** @type {any} */ ids = [];
  const lo = (ch * 10) & 0xff;
  const hi = s8((ch * 10 + 10) & 0xff);
  for (let i = lo; s8(i) < hi; i = (i + 1) & 0xff) if (s8(getSwitchProfile(s8(i)) & 0xff) > 0) ids.push(s8(i));
  return ids;
}

/* CharInfoMenu_Init @0x32958 + OnMsgOpen(1) @0x329c4: _charListIdx, the
 *  enabled profiles, setMenu(2, 5, count) + setPage(10), CMEff 0 action 7. */
export function nbCharInfoOpen(/** @type {any} */ { ch, getSwitchProfile }) {
  const ids = nbCountEnableProfile(ch, getSwitchProfile);
  const cm = nbCmEffState();
  nbChangeCmEff(cm, 0, 7);
  return { ch, ids, mm: nbSetPage(nbSetMenu(2, 5, ids.length), 10), cm };
}

/* CharInfoMenu_KeyPressed @0x341ec: 'swallow' | 'back' | 'dsc' | 'move' | 'none'. */
export function nbCharInfoKey(/** @type {any} */ st, /** @type {any} */ key, /** @type {any} */ { paperMoving }) {
  if (paperMoving) return 'swallow';
  if (key === -16) return 'back'; // MenuFrame_isCancelKey -> CharMenu_OnMsgOpen(0)
  const m = st.mm;
  if (m.count <= 0) return 'none';
  if (key === -5 || key === 0x35) return 'dsc';
  if (nbGetMaxLine(m) > 1 && nbKeyUpDownRow(m, key)) { nbChangeCmEff(st.cm, 0, 6); return 'move'; }
  if (m.count > 0 && nbKeyLeftRight(m, key)) { nbChangeCmEff(st.cm, 0, 6); return 'move'; }
  return 'none';
}

/* CharInfoMenu_checkTouchPoint @0x323ec (in game T_D_GM 6: close 15004,
 *  cells 15005..15014; out of game T_D_MM 0x12: 15000 / 15001..15010). */
export function nbCharInfoTap(/** @type {any} */ st, /** @type {any} */ act, /** @type {any} */ inGame) {
  const [close, c0, cN] = inGame ? [15004, 15005, 15014] : [15000, 15001, 15010];
  if (act === close) return { kind: 'key', key: -16 };
  if (act >= c0 && act <= cN && st.mm.count > 0) {
    const idx = s8((act - c0) & 0xff);
    if (st.mm.count > idx) {
      if (st.mm.cur === idx) return { kind: 'key', key: -5 };
      st.mm.cur = idx;
      nbChangeCmEff(st.cm, 0, 6);
      return { kind: 'cursor', idx };
    }
  }
  return { kind: 'none' };
}

/* CharInfoMenu_drawTitle @0x324f8(x, y, num, str, a, b). */
/**
 * @param {any} calls
 * @param {any} x
 * @param {any} y
 * @param {any} num
 * @param {any} str
 * @param {any} a
 * @param {any} b
 * @param {any} textWidth
 */
function charInfoTitle(calls, x, y, num, str, a, b, textWidth) {
  const s = `${String(s16(num + 1)).padStart(2, '0')}.`;
  const w = s16(textWidth(`S:${s}`));
  let x0 = x;
  if (b === 1) x0 = s16(x - ((w + s16(textWidth(str))) >> 1));
  calls.push(['HF_SetColor', 0xffffff]);
  calls.push(['HF_DrawTextOutline', 'BUF', x0, y, `S:${s}`, 0x494949, 0]);
  calls.push(['ItemData_DrawOutlineText', 'BUF', s16(x0 + w), y, str, 0x36342c, a]);
}

/* CharInfoMenu_drawIcon @0x3277c(sw, x, y, isCur, k). */
/**
 * @param {any} arg
 */
function charInfoIcon(arg) {
  const { calls, sw, x, y, isCur, k, st, maxFrame } = arg;
  const rx = s16(x + ROP3_RANDOM_NOTE_X[k]);
  const ry = s16(y + ROP3_RANDOM_NOTE_Y[k]);
  const G = (/** @type {any} */ child, /** @type {any} */ gx, /** @type {any} */ gy) => calls.push(['Gbm_DrawGbmImg', '@_cGMImage', child, gx, gy, 9]);
  if (sw === 2) {
    G(isCur ? 0xd : 0xb, rx, ry);
    G(isCur ? 0x10 : 0xf, s16(x - 3), s16(y + 9));
  } else if (sw === 3 || sw === 1) {
    G(isCur ? 0xd : 0xb, rx, ry);
  } else return;
  if (isCur) nbDrawCmEff(calls, st.cm, 0, s16(rx - 7), s16(ry - 5), 0, 0x12, maxFrame);
}

/** The CharMenu sprite under the info / list sheets (drawBg tails). */
function charSprite(/** @type {any} */ calls, /** @type {any} */ { ch, inGame, getSwitchChar, notShow, CX, CY }) {
  const sw = inGame ? getSwitchChar(ch) & 0xff : 1;
  const action = notShow(ch) ? ((ch & 0xff) === 4 ? 1 : 0) : (sw === 1 ? 0x14 : 0x15);
  calls.push(['sp', '@_sprCharMenu', action, 0, 0, s16(CX + 0xf), s16(CY + 0x28 + (inGame ? 0 : 0xb)), 0x12, 0]);
}

/* CharInfoMenu_Render @0x332ac (+ drawBg @0x32bd0). `st` = nbCharInfoOpen
 *  state; `charCh` = _enAbledCharIdx[_charMenu.cur]; `info(ch)` ->
 *  { sex, age, height } (CSV bytes); `textWidth(token)` = HF_GetWidth. */
export function describeRoP3CharInfoNative(/** @type {any} */ { st, inGame, paperMot, charCh, getSwitchChar, getSwitchProfile, notShow, info, textWidth, textOf, maxFrame, lcd }) {
  const { CX, CY, H, W } = lcd;
  const /** @type {any} */ calls = [['GameMenu_drawDefaultBg']];
  if (inGame) {
    if (readMot(paperMot) !== 7) return calls;
  } else {
    calls.push(['MainMenu_drawCollTitle', 0xb]);
    calls.push(['MainMenu_drawSubTitle', 'T5:10', s16(CX + 0x1c)]);
  }
  const dy = inGame ? 0 : -12;
  const ch = st.ch;
  const x0 = s16(CX - 0x70);
  const yb = s16(CY - 0x26 + dy);
  calls.push(['DM_FillRectBlendingRGB', 'BUF', x0, yb, 0x99, 0x27, 3, 0xdfdfdf]);
  const { sex, age, height } = info(ch);
  const x8 = s16(x0 + 7);
  let y6 = s16(yb + 7);
  calls.push(['DM_SetFgColor', 0x474138]);
  calls.push(['DM_FillRect', 'BUF', x8, y6, 1, 0xb]);
  calls.push(['HF_SetColor', 0xffffff]);
  calls.push(['ItemData_DrawOutlineText', 'BUF', x8 + 6, y6, `CharName:${ch}`, 0x36342c, 1]);
  calls.push(['Gbm_DrawGbmImg', '@_cGMImage', s8(sex & 0xff) + 2, x8 + 0x2c, y6, 9]);
  calls.push(['DM_SetFgColor', 0x474138]);
  calls.push(['DM_FillRect', 'BUF', x0 + 0x62, y6, 1, 0xb]);
  calls.push(['HF_SetColor', 0xcbcbcb]);
  calls.push(['HF_DrawTextAnchorH', 'BUF', x0 + 0x90, y6, `S:${s8(age & 0xff)}${textOf('T0:21') ?? ''}`, 0x32, 2]);
  calls.push(['DM_SetFgColor', 0x474138]);
  y6 = s16(yb + 0x17);
  calls.push(['DM_FillRect', 'BUF', x8, y6, 1, 0xb]);
  calls.push(['HF_SetColor', 0xcbcbcb]);
  calls.push(['ItemData_DrawText', 'BUF', x8 + 6, y6, `CharJob:${ch}`]);
  calls.push(['DM_SetFgColor', 0x474138]);
  calls.push(['DM_FillRect', 'BUF', x0 + 0x62, y6, 1, 0xb]);
  calls.push(['HF_SetColor', 0xcbcbcb]);
  calls.push(['HF_DrawTextAnchorH', 'BUF', x0 + 0x90, y6, `S:${height & 0xff}${textOf('T0:22') ?? ''}`, 0x32, 2]);
  const y76 = s16(CY + 0x76 + dy);
  calls.push(['DM_FillRectBlendingRGB', 'BUF', x0, y76, 0x99, 0x14, 3, 0xdfdfdf]);
  const m = st.mm;
  if (m.count > 0) charInfoTitle(calls, s16(x0 + 0xa), s16(y76 + 5), m.cur, `ProfileSubect:${st.ids[m.cur]}`, 1, 0, textWidth);
  const page = nbGetCurPage(m);
  const lpp = nbGetLinePerPage(m, page);
  let idx = nbGetStartIdxPage(m, page) & 0xffff;
  if (lpp > 0) {
    let row = 0;
    let fp = 0;
    let y = s16(CY + 0x10 + dy);
    for (;;) {
      let x = (CX - 0x65) & 0xffff;
      const xEnd = s16(CX + 7);
      let k = fp & 0xff;
      while (m.count > s16(idx)) {
        const sw = s8(getSwitchProfile(s8(st.ids[k] ?? 0)) & 0xff);
        const isCur = s16(idx) === m.cur;
        idx = (idx + 1) & 0xffff;
        charInfoIcon({ calls, sw, x: s16(x), y, isCur, k: s8(k), st, maxFrame });
        k = (k + 1) & 0xff;
        if (s16(x) === xEnd) break;
        x = (x + 0x1b) & 0xffff;
      }
      fp += 5;
      row = (row + 1) & 0xff;
      if (lpp <= s8(row)) break;
      y = s16(y + 0x1e);
    }
  }
  charSprite(calls, { ch: charCh, inGame, getSwitchChar, notShow, CX, CY });
  if (H > 0x144) calls.push(['DM_FillRectRGB', 'BUF', 0, CY + 0xa2, W, CY - 0xa2, 0]);
  return calls;
}

/* ============================= CharDscMenu ============================== */

/* MenuFrame_initPageText @0x781ac: the _pageText block. `lineCount` =
 *  HF_GetLineCount(text, w); `scrollMode` = _iOptionSel[7] (1: a page per step). */
export function nbInitPageText(/** @type {any} */ { x, y, w, h, lines, step, text, sbX, sbY, sbH, pascal, lineCount, scrollMode }) {
  const st = s16(scrollMode === 1 ? lines : step);
  const max = lines >= lineCount ? 0 : s16(tdiv(lineCount - 1 - lines, st) + 1);
  return { x, y, w, h, lineCount, lines, step: st, pos: 0, max, sbX, sbY, sbH, pascal: pascal ? 1 : 0, text };
}
/* MenuFrame_keyPageText @0x77fec: up wraps to the last view, down wraps to 0. */
export function nbKeyPageText(/** @type {any} */ pt, /** @type {any} */ key) {
  if (key === -1 || key === 0x32) pt.pos = pt.pos > 0 ? pt.pos - 1 : pt.max;
  else if (key === -2 || key === 0x38) pt.pos = pt.max > pt.pos ? pt.pos + 1 : 0;
}
const pageTextCall = (/** @type {any} */ pt) => ['pageText', pt.x, pt.y, pt.w, pt.h, pt.lineCount, pt.lines, pt.step, pt.pos, pt.max, pt.sbX, pt.sbY, pt.sbH, pt.pascal, pt.text];

/* CharDscMenu_selectInfo @0x31fb4(idx): _charDscIdx, the page text
 *  (CX-0x6b, CY+0x1d+dy, 0xc6 x 0x5e, 6 lines, step 2, scrollbar (CX+0x6b,
 *  CY+0x25+dy, h 0x4f)), and `read` = the GameData_setSwitchProfileRead
 *  stamp for a profile in state 1 or 2. */
export function nbCharDscSelect(/** @type {any} */ { info, idx, inGame, lineCount, scrollMode, lcd, getSwitchProfile }) {
  const { CX, CY } = lcd;
  const dy = inGame ? 0 : -12;
  const id = s8(info.ids[idx] ?? 0);
  const sw = s8(getSwitchProfile(id) & 0xff);
  const text = `ProfileDsc:${id}`;
  return {
    id, read: sw === 2 || sw === 1 ? id : null,
    pt: nbInitPageText({ x: s16(CX - 0x6b), y: s16(CY + 0x1d + dy), w: 0xc6, h: 0x5e, lines: 6, step: 2, text, sbX: s16(CX + 0x6b), sbY: s16(CY + 0x25 + dy), sbH: 0x4f, pascal: 1, lineCount: lineCount(text, 0xc6), scrollMode }),
  };
}

/* CharDscMenu_KeyPressed @0x32ae4: 'swallow' | 'back' | 'leftright' | 'scroll' | 'none'. */
export function nbCharDscKey(/** @type {any} */ info, /** @type {any} */ pt, /** @type {any} */ key, /** @type {any} */ { paperMoving }) {
  if (paperMoving) return 'swallow';
  if (key === -16 || key === -5 || key === 0x35) return 'back'; // CharInfoMenu_OnMsgOpen(0)
  if (key === 0x34 || key === -4 || key === -3 || key === 0x36) { nbKeyLeftRight(info.mm, key); return 'leftright'; }
  if (key === 0x32 || key === -2 || key === -1 || key === 0x38) { nbKeyPageText(pt, key); return 'scroll'; }
  return 'none';
}

/* CharDscMenu_checkTouchPoint @0x31ebc: in game T_D_GM 7 (15004 -16,
 *  15005 -3, 15006 -4, 15007 -2, 15008 -1); out of game T_D_MM 0x13
 *  (15000 -16, 15001 -3, 15002 -4, 15003 -1, 15004 -2). */
export function nbCharDscTap(/** @type {any} */ act, /** @type {any} */ inGame) {
  const /** @type {any} */ map = inGame ? { 15004: -16, 15005: -3, 15006: -4, 15007: -2, 15008: -1 } : { 15000: -16, 15001: -3, 15002: -4, 15003: -1, 15004: -2 };
  const key = map[act];
  return key === undefined ? { kind: 'none' } : { kind: 'key', key };
}

/* CharDscMenu_Render @0x326e0 (+ drawBg @0x321e0 / drawText @0x32634). */
export function describeRoP3CharDscNative(/** @type {any} */ { info, dsc, inGame, paperMot, textWidth, lcd }) {
  const { CX, CY } = lcd;
  const /** @type {any} */ calls = [['GameMenu_drawDefaultBg']];
  if (inGame) {
    if (readMot(paperMot) !== 8) return calls;
  } else {
    calls.push(['MainMenu_drawCollTitle', 0xb]);
    calls.push(['MainMenu_drawSubTitle', 'T5:10', s16(CX + 0x1c)]);
  }
  const dy = inGame ? 0 : -12;
  calls.push(['Gbm_DrawGbmImg', '@_cGMImage', 0xd, s16(CX - 8), s16(CY - 0x23 + dy), 9]);
  if (info.mm.count > 1) {
    calls.push(['DM_DrawEffect', s16(CX - 0x30), s16(CY - 0x22 + dy), '_cCMImage', 0xb, 0x10, 0, 100, 100, 3, 255, 5, 9]);
    calls.push(['DM_DrawEffect', s16(CX + 0x1b), s16(CY - 0x22 + dy), '_cCMImage', 0xc, 0x10, 0, 100, 100, 3, 255, 5, 9]);
  }
  calls.push(['DM_FillRectBlendingRGB', 'BUF', s16(CX - 0x70), s16(CY - 9 + dy), 0xe0, 0x14, 3, 0xdfdfdf]);
  charInfoTitle(calls, CX, s16(CY - 5 + dy), info.mm.cur, `ProfileSubect:${dsc.id}`, 1, 1, textWidth);
  calls.push(['HF_SetColor', 0x464646]);
  calls.push(pageTextCall(dsc.pt));
  return calls;
}

/* ============================== KeywordMenu ============================= */

/* GameData_getKeywordType @0x4f57c / getCountEnableKeywordType @0x4f634 /
 *  getCountAllKeywordType @0x4f4ec: in game the category's ids in switch
 *  tiers 1, 2, 3; in the collection every id of the category (the enabled
 *  count is _iKeyOpenCnt). */
export function nbKeywordIds(/** @type {any} */ cat, /** @type {any} */ { inGame, getSwitchKeyword, categoryOf }) {
  const tier = (/** @type {any} */ t) => {
    const /** @type {any} */ out = [];
    for (let id = 0; id < 0xd2; id += 1) if (s8(getSwitchKeyword(id) & 0xff) === t && s8(categoryOf(id) & 0xff) === cat) out.push(id);
    return out;
  };
  const /** @type {any} */ enabled = [...tier(1), ...tier(2), ...tier(3)];
  if (inGame) return { ids: enabled, openCnt: enabled.length };
  const /** @type {any} */ all = [];
  for (let id = 0; id < 0xd2; id += 1) if (s8(categoryOf(id) & 0xff) === cat) all.push(id);
  return { ids: all, openCnt: enabled.length };
}

/* KeywordMenu_init @0x6c564: setMenu(_keyWordMenu, 3, 7, count) + setPage(21). */
export function nbKeywordInit(/** @type {any} */ st, /** @type {any} */ { inGame, getSwitchKeyword, categoryOf }) {
  const r = nbKeywordIds(st.cat, { inGame, getSwitchKeyword, categoryOf });
  st.ids = r.ids;
  st.openCnt = r.openCnt;
  st.mm = nbSetPage(nbSetMenu(3, 7, r.ids.length), 0x15);
  return st;
}

/* KeywordMenu_OnMsgOpen(1) @0x6c94c: initTemp (type 0, tab 0 on the touch
 *  phone), init, CMEff (0, 9) + (1, 7); paper 9 (0xb over a 0xe sheet). */
export function nbKeywordOpen(/** @type {any} */ { inGame, getSwitchKeyword, categoryOf }) {
  const cm = nbCmEffState();
  nbChangeCmEff(cm, 0, 9);
  nbChangeCmEff(cm, 1, 7);
  return nbKeywordInit({ cat: 0, tab: 0, cm, inGame: !!inGame }, { inGame, getSwitchKeyword, categoryOf });
}

/* MenuFrame_shiftRowNoLoop @0x776b8 (-3 up, -4 down; no wrap past the ends). */
export function nbShiftRowNoLoop(/** @type {any} */ m, /** @type {any} */ code) {
  const maxLine = nbGetMaxLine(m);
  if (maxLine <= 1) return;
  const cols = m.cols;
  const row = tdiv(m.cur, cols) & 0xff;
  m.curRow = row;
  const down = code === -4;
  if (row >= maxLine - 1 && down) return;
  if (row === 0 && code === -3) return;
  let cur;
  if (!down) {
    if (m.cur >= cols) cur = m.cur - cols;
    else { cur = m.cur + cols * (maxLine - 1); if (s16(cur) >= m.count) cur = m.count - 1; }
  } else if (m.count - cols > m.cur) cur = m.cur + cols;
  else { cur = m.cur + cols * (1 - maxLine); if (s16(cur) < 0) cur = m.count - 1; }
  m.cur = s16(cur & 0xffff);
  m.curRow = tdiv(m.cur, cols);
}

/* KeywordMenu_KeyPressed @0x6b958 -> pressUDLRKey(key, 0) @0x6b834 on the
 *  touch phone (the tab focus arm needs !_isTouchPhone) + the KeyProc arms
 *  @0x6cdfc for OK / CLR / '1' '3'. 'swallow' | 'close' | 'dsc' | 'tab' | 'move' | 'none'.
 *  With `defer`, KeyPressed's direction work (0x6baac -> pressUDLRKey's
 *  row/column move) stays immediate, while CLR/OK/tab answer 'deferred-*'
 *  for KeywordMenu_KeyProc @0x6cdfc: cancel 0x6cff0, OK 0x6cf6c, tab 0x6d028. */
/**
 * @param {any} st
 * @param {any} m
 * @param {any} key
 * @returns {any}
 */
function nbKeywordSpecialSuffix(st, m, key) {
  if (key === -16) return 'close';
  if (key === -5 || key === 0x35) return m.count > 0 ? 'dsc' : 'none';
  if (key === 0x31 || key === 0x33) return st.inGame ? 'tab' : 'none';
  return null;
}

export function nbKeywordKey(/** @type {any} */ st, /** @type {any} */ key, /** @type {any} */ { paperMoving, defer = false } = {}) {
  if (paperMoving) return 'swallow';
  const m = st.mm;
  const special = nbKeywordSpecialSuffix(st, m, key);
  if (special !== null) return defer ? `deferred-${special}` : special;
  if (m.count <= 0) return defer ? 'deferred-none' : 'none';
  if (key === -1 || key === -2 || key === 0x32 || key === 0x38) {
    nbShiftRowNoLoop(m, key === -1 || key === 0x32 ? -3 : -4);
    nbChangeCmEff(st.cm, 1, 6);
    return 'move';
  }
  if (nbKeyLeftRight(m, key)) { nbChangeCmEff(st.cm, 1, 6); return 'move'; }
  return defer ? 'deferred-none' : 'none';
}

/* KeywordMenu_checkTouchPoint @0x6c60c (in game T_D_GM 8 + 9; out of game
 *  T_D_MM 0xa). */
export function nbKeywordTap(/** @type {any} */ st, /** @type {any} */ act, /** @type {any} */ { getSwitchKeyword, categoryOf }) {
  const m = st.mm;
  const g = st.inGame;
  if (g && act === 15000) return { kind: 'tab', tab: 0 };
  if (g && act >= 15001 && act <= 15003) return { kind: 'tab', tab: act - 14999 };
  const [c0, cN, close, up, down, t0] = g ? [15010, 15030, 15004, 15008, 15009, 15005] : [15006, 15026, 15000, 15004, 15005, 15001];
  if (act >= c0 && act <= cN) {
    if (m.count <= 0) return { kind: 'none' };
    const idx = s16(act - c0 + nbGetStartIdxPage(m, nbGetCurPage(m)));
    if (idx >= m.count) return { kind: 'none' };
    if (m.cur === idx) return { kind: 'key', key: -5 };
    m.cur = idx;
    nbChangeCmEff(st.cm, 1, 6);
    return { kind: 'cursor', idx };
  }
  if (act >= t0 && act <= t0 + 2) {
    st.cat = act - t0;
    nbChangeCmEff(st.cm, 0, 8);
    nbKeywordInit(st, { inGame: g, getSwitchKeyword, categoryOf });
    return { kind: 'category', cat: st.cat };
  }
  if (act === close) return { kind: 'key', key: -16 };
  if (act === up) return { kind: 'key', key: -1 };
  if (act === down) return { kind: 'key', key: -2 };
  return { kind: 'none' };
}

/* KeywordMenu_drawIcon @0x6bb3c(sw, x, y, isCur, a, idx, k). */
/**
 * @param {any} calls
 * @param {any} sw
 * @param {any} x
 * @param {any} y
 * @param {any} isCur
 * @param {any} a
 * @param {any} idx
 * @param {any} k
 * @param {any} st
 * @param {any} ctx
 */
function keywordIcon(calls, sw, x, y, isCur, a, idx, k, st, ctx) {
  const id = (st.ids[idx] ?? 0) & 0xff;
  const room = s8(ctx.roomOf(id) & 0xff);
  const rx = s16(x + ROP3_RANDOM_NOTE_X[k]);
  const ry = s16(y + ROP3_RANDOM_NOTE_Y[k]);
  const here = ctx.miniMapIdx === room;
  const child = here ? (isCur ? 0xe : 0xc) : (isCur ? 0xd : 0xb);
  const alpha = a ? 255 : 127;
  if (sw === 0) {
    calls.push(['DM_FillRoundRectRGB', 'BUF', s16(rx + 6), s16(ry + 8), 4, 4, 4, 0x64, 0x565149]);
  } else {
    calls.push(['DM_DrawEffect', rx, ry, '_cGMImage', child, 0x10, 0, 100, 100, 0, alpha, 5, 9]);
    if (sw === 2) calls.push(['DM_DrawEffect', s16(x - 3), s16(y + 0xa), '_cGMImage', isCur ? 0x10 : 0xf, 0x10, 0, 100, 100, 0, alpha, 5, 9]);
  }
  if (a && isCur) nbDrawCmEff(calls, st.cm, 1, s16(rx - 8), s16(ry - 6), 0, 0x12, ctx.maxFrame);
}

/* KeywordMenu_drawTab @0x6b380(type). */
function keywordTabs(/** @type {any} */ calls, /** @type {any} */ st, /** @type {any} */ inGame, /** @type {any} */ { CX, CY }, /** @type {any} */ maxFrame) {
  const y = s16(CY - 0x20 + (inGame ? 0 : -12));
  [0x1a, 0x3a, 0x54].forEach((/** @type {any} */ dx, /** @type {any} */ i) => {
    const x = s16(CX + dx);
    calls.push(['Gbm_DrawGbmImg', '@_cGMImage', s8(4 + 2 * i + (i === st.cat ? 1 : 0)), x, y, 9]);
    if (i === st.cat) nbDrawCmEff(calls, st.cm, 0, s16(x - 4), s16(y - 0x15), 0, 0x12, maxFrame);
  });
}

function resolveKeywordSourceMeta(/** @type {any} */ inGame, /** @type {any} */ policy, /** @type {any} */ src) {
  const str = `${src.textOf(`RoomTitle:${s8(src.room)}`) ?? ''}/${src.textOf(`CharName:${s8(src.ch)}`) ?? ''}`;
  const byteLen = rop3TextByteLen(str);
  const patched = applyRoP3Patch(policy, 'ROP3-B28', 'notebook:keywordFooterColorLen', { id: src.id, len: byteLen });
  return {
    inGame,
    str,
    len: patched ? byteLen : byteLen - 1,
    highlightColor: src.miniMapIdx === s8(src.room) ? 0xcea35d : 0x959595,
    footerCalls: patched ? [] : [['HF_SetColor', 0x353535]],
  };
}
/**
 * @param {any} calls
 * @param {any} arg
 * @returns {any}
 */
function keywordEmptyFooter(calls, arg) {
  const { st, CX, CY, W, ctx } = arg;
  const t = 'T1:23';
  if (st.tab === 0) {
    calls.push(['HF_SetColor', 0xffffff]);
    calls.push(['HF_DrawItemTextOutlineH2', 'BUF', CX, s16(CY + 0x23), W, t, 1, 0, ctx.textLen(t), 0x404038, 1]);
  } else {
    calls.push(['HF_SetColor', 0x646160]);
    calls.push(['HF_DrawItemTextAnchorH2', 'BUF', CX, s16(CY + 0x23), W, t, 0, 0, ctx.textLen(t), 1]);
  }
  return { cur: 0, text: `T1:${st.cat + 0x12}`, flag: 0, mode: 2 };
}

/**
 * @param {any} calls
 * @param {any} arg
 * @returns {any}
 */
function keywordGrid(calls, arg) {
  const { st, m, CX, CY, dy, ctx, page } = arg;
  const lpp = nbGetLinePerPage(m, page);
  let idx = nbGetStartIdxPage(m, page) & 0xffff;
  if (lpp <= 0) return;
  let k = 0;
  let row = 0;
  let y = s16(CY + 1 + dy);
  for (;;) {
    let x = (CX - 0x5f) & 0xffff;
    const xEnd = s16(CX + 0x43);
    let kk = k;
    while (m.count > s16(idx)) {
      const sw = s8(ctx.getSwitchKeyword(st.ids[s16(idx)] ?? 0) & 0xff);
      if (st.tab !== 0) keywordIcon(calls, sw, s16(x), y, 0, 0, s16(idx), s8(kk), st, ctx);
      else keywordIcon(calls, sw, s16(x), y, s16(idx) === m.cur ? 1 : 0, 1, s16(idx), s8(kk), st, ctx);
      idx = (idx + 1) & 0xffff;
      kk = (kk + 1) & 0xff;
      if (xEnd === s16(x)) break;
      x = (x + 0x1b) & 0xffff;
    }
    row += 1;
    k = (k + 7) & 0xff;
    if (lpp <= row) break;
    y = s16(y + 0x1e);
  }
}

/**
 * @param {any} st
 * @param {any} m
 * @param {any} ctx
 * @returns {any}
 */
function keywordFooterMode(st, m, ctx) {
  if (st.tab !== 0) return { text: `T1:${st.cat + 0x12}`, flag: 0, mode: 1 };
  const id = st.ids[m.cur] ?? 0;
  const sw = ctx.getSwitchKeyword(id) & 0xff;
  if (s8(sw) === 1) return { text: 'T1:21', flag: 0, mode: 4 };
  if (sw === 0) return { text: 'T1:21', flag: 0, mode: 0 };
  return { text: `KeywordSubect:${id & 0xff}`, flag: 1, mode: 0 };
}

/**
 * @param {any} arg
 * @returns {any}
 */
function keywordFooter(arg) {
  const { calls, st, m, inGame, mode, text, flag, cur, CX, CY, dy, ctx } = arg;
  const y8 = s16(CY + 0x6f + dy);
  if (mode === 0 || mode === 4) {
    calls.push(['HF_SetColor', 0xffffff]);
    charInfoTitle(calls, s16(CX - 0x68), y8, s16(m.cur), text, flag, 0, ctx.textWidth);
    const id = (st.ids[cur] ?? 0) & 0xff;
    const room = ctx.roomOf(id) & 0xff;
    const ch = ctx.charOf(id) & 0xff;
    const meta = resolveKeywordSourceMeta(inGame, st?.policy ?? ctx.policy ?? null, { id, room, ch, miniMapIdx: ctx.miniMapIdx, textOf: ctx.textOf });
    calls.push(['HF_SetColor', meta.highlightColor], ...meta.footerCalls);
    calls.push(['HF_DrawItemTextAnchorH2', 'BUF', s16(CX + 0x6a), s16(CY + 0x81 + dy), 0xd4, `S:${meta.str}`, 0, 0, meta.len, 2]);
  } else if (mode === 1 || mode === 2) {
    calls.push(['HF_SetColor', 0xffffff]);
    calls.push(['ItemData_DrawOutlineTextAnchor', 'BUF', CX, y8, text, 0x494949, 1, flag]);
  }
}

/* KeywordMenu_Render @0x6c878 (+ drawBg(1) @0x6be3c). `ctx`: getSwitchKeyword,
 *  roomOf(id) (ItemData_getKeywordRoomIdx), charOf(id), miniMapIdx,
 *  keyCnt (_iKeyCnt), textWidth, textOf, maxFrame. */
export function describeRoP3KeywordNative(/** @type {any} */ { st, inGame, paperMot, lcd, ...ctx }) {
  const { CX, CY, W } = lcd;
  const /** @type {any} */ calls = [['GameMenu_drawDefaultBg']];
  if (inGame) {
    if (readMot(paperMot) !== 0xd) return calls;
  } else {
    calls.push(['MainMenu_drawCollTitle', 0xc]);
    calls.push(['MainMenu_drawSubTitle', 'T5:10', s16(CX + 9)]);
    nbDrawPercent(calls, s16(CX - 0x6b), s16(CY - 0x32), ctx.keyCnt ?? 0, 0xd2);
  }
  const dy = inGame ? 0 : -12;
  keywordTabs(calls, st, inGame, lcd, ctx.maxFrame);
  calls.push(['DM_FillRectBlendingRGB', 'BUF', s16(CX - 0x70), s16(CY + 0x69 + dy), 0xe1, 0x27, 3, 0xdfdfdf]);
  const m = st.mm;
  let /** @type {any} */ mode;
  let /** @type {any} */ text;
  let /** @type {any} */ flag;
  let cur = m.cur;
  if (m.count <= 0) {
    ({ cur, text, flag, mode } = keywordEmptyFooter(calls, { st, CX, CY, W, ctx }));
  } else {
    const page = nbGetCurPage(m);
    keywordGrid(calls, { st, m, CX, CY, dy, ctx, page });
    if (m.pages > 1) calls.push(['MenuFrame_drawScrollBar', CX + 0x69, s16(CY + 7 + dy), m.pages, page, 0x4f]);
    ({ text, flag, mode } = keywordFooterMode(st, m, ctx));
  }
  keywordFooter({ calls, st, m, inGame, mode, text, flag, cur, CX, CY, dy, ctx });
  return calls;
}

/* ============================ KeywordDscMenu ============================ */

/* KeywordDscMenu_selectKeyword @0x6ad4c(idx): _keyDscIdx, _keyImgIdx, the
 *  page text (CX-0x65, CY+0x1d+dy, 0xc3 x 0x5e, 6 lines, step 2, scrollbar
 *  (CX+0x69, CY+0x29+dy, h 0x4f)) when the switch is > 0, and `read` (state
 *  2 -> GameData_setSwitchKeywordRead). */
export function nbKeywordDscSelect(/** @type {any} */ { kw, idx, inGame, getSwitchKeyword, imgOf, lineCount, scrollMode, lcd, prevPt = null }) {
  const { CX, CY } = lcd;
  const dy = inGame ? 0 : -12;
  const id = (kw.ids[idx] ?? 0) & 0xff;
  const sw0 = s8(getSwitchKeyword(id) & 0xff);
  const sw = sw0 === 2 ? 3 : sw0;
  const text = `KeywordDsc:${id}`;
  const pt = sw > 0
    ? nbInitPageText({ x: s16(CX - 0x65), y: s16(CY + 0x1d + dy), w: 0xc3, h: 0x5e, lines: 6, step: 2, text, sbX: s16(CX + 0x69), sbY: s16(CY + 0x29 + dy), sbH: 0x4f, pascal: 1, lineCount: lineCount(text, 0xc3), scrollMode })
    : prevPt;
  return { id, img: s8(imgOf(id) & 0xff), read: sw0 === 2 ? id : null, pt };
}

/* KeywordDscMenu_KeyPressed @0x6ca9c: 'swallow' | 'imgclose' | 'back' |
 *  'leftright' | 'scroll' | 'img' | 'none'. */
export function nbKeywordDscKey(/** @type {any} */ kw, /** @type {any} */ dsc, /** @type {any} */ key, /** @type {any} */ { paperMoving, imgShown, getSwitchKeyword }) {
  if (paperMoving) return 'swallow';
  if (imgShown) return key === 0x30 || key === -16 ? 'imgclose' : 'none';
  if (key === -16 || key === -5 || key === 0x35) return 'back'; // KeywordMenu_OnMsgOpen(0)
  if (key === 0x34 || key === -4 || key === -3 || key === 0x36) { nbKeyLeftRight(kw.mm, key); return 'leftright'; }
  if (key === 0x32 || key === -2 || key === -1 || key === 0x38) { if (dsc.pt) nbKeyPageText(dsc.pt, key); return 'scroll'; }
  if (key === 0x30 && dsc.img !== -1 && (getSwitchKeyword(dsc.id) & 0xff)) return 'img';
  return 'none';
}

/* KeywordDscMenu_checkTouchPoint @0x6ab08: in game 15000 -16, 15004 -16,
 *  15005 -3, 15006 -4, 15007 '0', 15008 / 15010 -2, 15009 -1; out of game
 *  15000 -16, 15001 -3, 15002 -4, 15003 '0', 15004 -1, 15005 -2. */
export function nbKeywordDscTap(/** @type {any} */ act, /** @type {any} */ inGame) {
  const k = act - 15000;
  const /** @type {any} */ map = inGame ? { 0: -16, 4: -16, 5: -3, 6: -4, 7: 0x30, 8: -2, 9: -1, 10: -2 } : { 0: -16, 1: -3, 2: -4, 3: 0x30, 4: -1, 5: -2 };
  return map[k] === undefined ? { kind: 'none' } : { kind: 'key', key: map[k] };
}

/* KeywordDscMenu_Render @0x6b514 (+ drawBg @0x6b128 / drawText @0x6aec0). */
export function describeRoP3KeywordDscNative(/** @type {any} */ { kw, dsc, inGame, paperMot, imgShown, getSwitchKeyword, textWidth, textLen, maxFrame, lcd }) {
  const { CX, CY, W, H } = lcd;
  const /** @type {any} */ calls = [['GameMenu_drawDefaultBg']];
  if (inGame) {
    if (readMot(paperMot) !== 0xe) return calls;
  } else {
    calls.push(['MainMenu_drawCollTitle', 0xc]);
    calls.push(['MainMenu_drawSubTitle', 'T5:10', s16(CX + 9)]);
  }
  const dy = inGame ? 0 : -12;
  // drawBg
  if (kw.mm.count > 1) {
    calls.push(['DM_DrawEffect', s16(CX - 0x2a), s16(CY - 0x1b + dy), '_cCMImage', 0xb, 0x10, 0, 100, 100, 3, 255, 5, 9]);
    calls.push(['DM_DrawEffect', s16(CX + 0x21), s16(CY - 0x1b + dy), '_cCMImage', 0xc, 0x10, 0, 100, 100, 3, 255, 5, 9]);
  }
  const yb = s16(CY - 0x1d + dy);
  calls.push(['Gbm_DrawGbmImg', '@_cGMImage', 0xd, CX, yb, 9]);
  nbDrawCmEff(calls, kw.cm, 0, s16(CX - 8), s16(yb - 6), 0, 0x12, maxFrame);
  // drawText
  calls.push(['DM_FillRectBlendingRGB', 'BUF', s16(CX - 0x70), s16(CY - 2 + dy), 0xe1, 0x14, 3, 0xdfdfdf]);
  const yt = s16(CY + 2 + dy);
  const sw = ctxSw(getSwitchKeyword, dsc.id);
  const y29 = s16(CY + 0x29 + dy);
  if (s8(sw) === 1) {
    calls.push(['HF_SetColor', 0x677138]);
    calls.push(['ItemData_DrawOutlineTextAnchor', 'BUF', CX, yt, 'T1:21', textLen('T1:21'), 1, 0]);
    calls.push(['HF_SetColor', 0x464646]);
    calls.push(['HF_DrawTextAnchorH', 'BUF', CX, y29, 'T1:22', textLen('T1:22'), 1]);
  } else if (sw === 0) {
    calls.push(['HF_SetColor', 0xffffff]);
    charInfoTitle(calls, CX, yt, kw.mm.cur, 'T1:21', 0, 1, textWidth);
    calls.push(['HF_SetColor', 0x464646]);
    calls.push(['HF_DrawTextAnchorH', 'BUF', CX, y29, 'T1:21', textLen('T1:21'), 1]);
  } else {
    calls.push(['HF_SetColor', 0xffffff]);
    charInfoTitle(calls, CX, yt, kw.mm.cur, `KeywordSubect:${dsc.id}`, 1, 1, textWidth);
    if (s8(ctxSw(getSwitchKeyword, dsc.id)) > 0) {
      calls.push(['HF_SetColor', 0x464646]);
      if (dsc.pt) calls.push(pageTextCall(dsc.pt));
    }
  }
  if (sw !== 0 && dsc.img !== -1) {
    calls.push(['Gbm_DrawGbmImg', '@_cGMImage', 0xa, s16(CX + 0x56), s16(CY - 0xa + dy), 9]);
  }
  if (imgShown) {
    calls.push(['DM_FillRectBlendingRGB', 'BUF', 0, 0, W, H, 3, 0xbababa]);
    calls.push(['GameFrame_drawCloseUpImage', s16(CX - 0x3b), s16(CY - 0x3b + dy)]);
  }
  return calls;
}
const ctxSw = (/** @type {any} */ get, /** @type {any} */ id) => get(id) & 0xff;

/* =============================== TimeLine =============================== */

export const /** @type {any} */ ROP3_TIME_CHAR_DATA = Object.freeze([0, 2, 4, 9]); // _iTimeCharData @0xa8084

/* TimeLine_charSetCurPage @0x52a0c(init, pageOnly, key) over st.cm (the
 *  _timeCharMenu cursor) and st.charStart. Returns true when the cursor moved. */
export function nbTimeCharSetCurPage(/** @type {any} */ st, /** @type {any} */ init, /** @type {any} */ pageOnly, /** @type {any} */ key) {
  if (init) { st.charStart = st.charCurIdx > 1 ? 1 : 0; return false; }
  const right = key === -4 || key === 0x36;
  const left = key === -3 || key === 0x34;
  if (pageOnly) {
    if (right) { if (st.charStart !== 1) st.charStart += 1; } else if (left) { if (st.charStart !== 0) st.charStart -= 1; }
    return false;
  }
  const m = st.charMenu;
  if (right && m.count - 1 === m.cur) return false;
  if (left && m.cur === 0) return false;
  if (nbKeyLeftRight(m, key)) {
    const c = m.cur;
    if (c === 0) st.charStart = 0;
    else if (c === 3) st.charStart = 1;
    else if (st.charStart + 2 < c) st.charStart = c - 2;
    else if (c < st.charStart) st.charStart = c;
  }
  nbChangeCmEff(st.cm, 0, 2);
  return true;
}

/* TimeLine_timeSetCurPage @0x53f74(init, pageOnly, key) (the init arm reads
 *  _iTimeCharCurIdx against 0x1b, as the native does). Returns 'moved' |
 *  'released' | 'none'. */
export function nbTimeTimeSetCurPage(/** @type {any} */ st, /** @type {any} */ init, /** @type {any} */ pageOnly, /** @type {any} */ key) {
  if (init) {
    if (st.timeCurIdx <= 2) st.timeStart = 0;
    // ORIGINAL-BUG P3-S06-21: TimeLine_timeSetCurPage compares the CHARACTER
    // current byte against 0x1b even though it read the TIME index, allowing
    // viewport starts 28/29 for time 30/31.
    else if (isRoP3PatchEnabled('ROP3-B10', st.policy)) {
      const clamped = Math.min(0x1b, st.timeCurIdx - 2);
      if (st.timeCurIdx - 2 > 0x1b) {
        fireRoP3Patch('ROP3-B10', 'nbTimeTimeSetCurPage', { timeCurIdx: st.timeCurIdx, clamped }, st.policy);
      }
      st.timeStart = clamped;
    } else if (st.charCurIdx <= 0x1b) st.timeStart = st.timeCurIdx - 2;
    else st.timeStart = 0x1b;
    return 'none';
  }
  const down = key === -2 || key === 0x38;
  const up = key === -1 || key === 0x32;
  if (pageOnly) {
    if (down) { if (st.timeStart !== 0x1b) st.timeStart += 1; } else if (up) { if (st.timeStart !== 0) st.timeStart -= 1; }
    return 'none';
  }
  const m = st.timeMenu;
  if (down && m.count - 1 === m.cur) return 'released';
  if (up && m.cur === 0) return 'released';
  if (!nbKeyUpDownRow(m, key)) return 'none';
  const c = m.cur;
  if (c === 0) st.timeStart = 0;
  else if (c === 0x20) st.timeStart = 0x1b;
  else if (st.timeStart + 5 < c) st.timeStart = c - 5;
  else if (c < st.timeStart) st.timeStart = c;
  nbChangeCmEff(st.cm, 1, 0xc);
  return 'moved';
}

/* TimeLine_Init @0x54e00: the char menu setSelMenu(4, 1, 4, cur) +
 *  setPage(3), the time menu setSelMenu(0x21, 1, 0x21, cur) + setPage(6), both
 *  start pages, CMEff (0, 3) + (1, 0xd). */
export function nbTimeLineOpen(/** @type {any} */ { quick, charCurIdx = 0, timeCurIdx = 0 }) {
  const cm = nbCmEffState();
  const /** @type {any} */ st = {
    quick: !!quick, charCurIdx, timeCurIdx, cm, charStart: 0, timeStart: 0,
    charMenu: nbSetPage(nbSetMenu(4, 1, 4, charCurIdx), 3),
    timeMenu: nbSetPage(nbSetMenu(0x21, 1, 0x21, timeCurIdx), 6),
  };
  st.charMenu.cur = s16(charCurIdx);
  st.timeMenu.cur = s16(timeCurIdx);
  nbTimeCharSetCurPage(st, 1, 0, -9999);
  nbTimeTimeSetCurPage(st, 1, 0, -9999);
  nbChangeCmEff(cm, 0, 3);
  nbChangeCmEff(cm, 1, 0xd);
  return st;
}

function nbTimeLineKeyDeferred(/** @type {any} */ st, /** @type {any} */ key) {
  if (key === -3 || key === -4 || key === 0x34 || key === 0x36) return 'deferred-move';
  if (key === 0x31 || key === 0x33) return st.quick ? 'none' : 'deferred-tab';
  if (key === -16) return 'deferred-close';
  if (key === 0x39) return st.quick ? 'deferred-close' : 'none';
  return 'none';
}
function nbTimeLineKeyImmediate(/** @type {any} */ st, /** @type {any} */ key) {
  if (key === -3 || key === -4 || key === 0x34 || key === 0x36) { nbTimeCharSetCurPage(st, 0, 0, key); return 'move'; }
  if (key === 0x31 || key === 0x33) return st.quick ? 'none' : 'tab';
  if (key === -16) return 'close';
  if (key === 0x39) return st.quick ? 'close' : 'none';
  return 'none';
}
/* TimeLine_KeyPressed @0x54180 (up/down -> timeSetCurPage) + KeyProc
 *  @0x59f6c (left/right -> charSetCurPage, '1'/'3' tab strip in the menu,
 *  -16 close, '9' closes the quick sheet). */
export function nbTimeLineKey(/** @type {any} */ st, /** @type {any} */ key, /** @type {any} */ { paperMoving, defer = false, policy = null } = {}) {
  if (paperMoving) return 'swallow';
  if (key === -1 || key === -2 || key === 0x32 || key === 0x38) return nbTimeTimeSetCurPage(st, 0, 0, key) === 'moved' ? 'move' : 'none';
  // ORIGINAL-BUG P3-S06-R2-10: native TimeLine_KeyPressed latches left/right/tab/CLR and executes them only in KeyProc; KeyReleased clears the latch to -9999, discarding short physical presses
  // ROP3-B28: patched one-shot keys execute immediately when defer is requested.
  if (defer && !applyRoP3Patch(policy ?? st?.policy ?? null, 'ROP3-B28', 'notebook:timeLineImmediateKey', { key })) return nbTimeLineKeyDeferred(st, key);
  return nbTimeLineKeyImmediate(st, key);
}

/* ------------------------- hold-to-repeat (key latch) ------------------------
 * KeywordMenu_KeyPressed @0x6b958 / TimeLine_KeyPressed @0x54180 only accept a
 * key while _iKeyCode is empty (-9999): they latch it and stamp _lMouseCTime;
 * KeywordMenu_KeyReleased @0x6b7ec / TimeLine_KeyReleased @0x53f2c (the
 * physical release) clear both. Every frame the element's KeyProc runs over
 * the latch; a held direction repeats once _lMouseCTime is more than 500 ms
 * old (`cmp r2, #0x1f4` @0x6d058 / @0x5a198), then EVERY frame. The latch is
 * `{ key, t0 }` (null = -9999); t0 0 = _lMouseCTime cleared. */

/* KeywordMenu_pressUDLRKey @0x6b834(key, repeat). Returns 'keep' | 'clear'
 *  ('clear' = _iKeyCode reset: the repeat reached row 0, or KeyReleased(-1)
 *  @0x6b930 at the top/bottom row). The press (repeat 0) restarts CMEff slot
 *  1 with action 6; a repeat leaves it running. */
export function nbKeywordPressUDLR(/** @type {any} */ st, /** @type {any} */ key, /** @type {any} */ repeat) {
  const m = st.mm;
  if (m.count <= 0) return 'keep';
  const up = key === -1 || key === 0x32;
  const down = key === -2 || key === 0x38;
  if (up || down) {
    nbShiftRowNoLoop(m, up ? -3 : -4);
    if (!repeat) nbChangeCmEff(st.cm, 1, 6);
    else if (m.curRow === 0) return 'clear';
    if (up && m.curRow === 0) return 'clear';
    if (down && m.curRow === m.rows) return 'clear';
    return 'keep';
  }
  if (nbKeyLeftRight(m, key) && !repeat) nbChangeCmEff(st.cm, 1, 6);
  return 'keep';
}
const ROP3_KW_REPEAT = new Set([-1, -2, -3, -4, 0x32, 0x34, 0x36, 0x38]);
/* The latch a KeywordMenu press leaves (KeyPressed's pressUDLRKey(key, 0)
 *  + the same frame's KeyProc). `nbKeywordKey` has already moved the cursor.
 *  Non-direction action keys (CLR / OK / tab) or a `deferred-*` outcome latch
 *  until the next KeywordMenu_KeyProc @0x6cdfc frame or a physical release. */
export function nbKeywordLatchAfterPress(/** @type {any} */ st, /** @type {any} */ key, /** @type {any} */ nowMs, /** @type {any} */ outcome = null) {
  if (typeof outcome === 'string' && outcome.startsWith('deferred-')) {
    if (ROP3_KW_REPEAT.has(key) && st.mm.count <= 0) return { key, t0: nowMs };
    return { key, t0: nowMs, deferred: outcome };
  }
  if (outcome) return { key, t0: nowMs, action: outcome };
  if (key === -16) return { key, t0: nowMs, action: 'close' };
  if (key === -5 || key === 0x35) return { key, t0: nowMs, action: st.mm.count > 0 ? 'dsc' : 'none' };
  if (key === 0x31 || key === 0x33) return { key, t0: nowMs, action: st.inGame ? 'tab' : 'none' };
  if (!ROP3_KW_REPEAT.has(key)) return null;
  // S12-06: native pressUDLRKey returns without clearing _iKeyCode at 0x6b850/0x6b8e0
  // when count <= 0. Its KeyProc retains the held key until release.
  if (st.mm.count <= 0) return { key, t0: nowMs };
  const up = key === -1 || key === 0x32;
  const down = key === -2 || key === 0x38;
  if (up && st.mm.curRow === 0) return null;
  if (down && st.mm.curRow === st.mm.rows) return null;
  const /** @type {any} */ latch = { key, t0: nowMs };
  return nbKeywordHoldFrame(st, latch, nowMs);
}
/* One KeywordMenu_KeyProc @0x6cdfc frame over a held latch: -1 / 0x32
 *  drop the latch while cur <= 6; the rest wait for t0 + 500 ms, then
 *  pressUDLRKey(key, 1). A deferred CLR/OK/tab answers its action and the
 *  key is cleared (@0x6cf88 _iKeyCode := -9999). */
export function nbKeywordHoldFrame(/** @type {any} */ st, /** @type {any} */ latch, /** @type {any} */ nowMs) {
  if (!latch) return null;
  if (latch.deferred) {
    if (latch.deferred === 'deferred-close') return { action: 'close', key: latch.key };
    if (latch.deferred === 'deferred-dsc') return { action: 'dsc', key: latch.key };
    if (latch.deferred === 'deferred-tab') return { action: 'tab', key: latch.key };
    return null; // KeyProc @0x6cf88 clears the key with no further action
  }
  if (latch.action) return null; // non-repeat actions (or out-of-game tab no-op) are consumed on the KeyProc frame; _iKeyCode cleared to -9999
  const k = latch.key;
  if ((k === -1 || k === 0x32) && st.mm.cur <= 6) return null;
  if (!ROP3_KW_REPEAT.has(k)) return null;
  if (!latch.t0) return latch;
  if (nowMs - latch.t0 <= 0x1f4) return latch;
  if (st.mm.count <= 0) return latch;
  return nbKeywordPressUDLR(st, k, 1) === 'clear' ? null : latch;
}
/* TimeLine latch after a press (`outcome` = nbTimeLineKey's): up/down stay
 *  latched unless timeSetCurPage hit an end (TimeLine_KeyReleased @0x54114
 *  clears the latch); left/right are consumed by the same frame's KeyProc. */
export function nbTimeLineLatchAfterPress(/** @type {any} */ key, /** @type {any} */ nowMs, /** @type {any} */ outcome) {
  const ud = key === -1 || key === -2 || key === 0x32 || key === 0x38;
  if (ud && outcome === 'move') return { key, t0: nowMs };
  if (typeof outcome === 'string' && outcome.startsWith('deferred-')) return { key, t0: nowMs, deferred: outcome };
  return null;
}
/* One TimeLine_KeyProc @0x59f6c frame over a held up/down latch: past
 *  500 ms, timeSetCurPage(0, 0, key) every frame; an end releases it. */
export function nbTimeLineHoldFrame(/** @type {any} */ st, /** @type {any} */ latch, /** @type {any} */ nowMs) {
  if (!latch) return null;
  if (latch.deferred) {
    // ORIGINAL-BUG P3-S06-R2-10: native TimeLine_KeyPressed latches left/right/tab/CLR and executes them only in KeyProc; KeyReleased clears the latch to -9999, discarding short physical presses
    const def = latch.deferred;
    const key = latch.key;
    if (def === 'deferred-move') {
      nbTimeCharSetCurPage(st, 0, 0, key);
      return { action: 'move', key };
    }
    if (def === 'deferred-close') {
      return { action: 'close', key };
    }
    if (def === 'deferred-tab') {
      return { action: 'tab', key };
    }
    return null;
  }
  if (!latch.t0) return latch;
  if (nowMs - latch.t0 > 0x1f4 && nbTimeTimeSetCurPage(st, 0, 0, latch.key) === 'released') return null;
  return latch;
}

/* TimeLine_KeyReleased @0x53f2c: clears the latch. ROP3-B28: a deferred
 *  one-shot latch is executed instead of discarded, so a short tap that
 *  is released before the KeyProc frame is never lost. Non-deferred
 *  latches are cleared. strict-original keeps the native clear. */
export function nbTimeLineRelease(/** @type {any} */ st, /** @type {any} */ latch, /** @type {any} */ { policy = null } = {}) {
  if (!latch || !latch.deferred) return null;
  if (!applyRoP3Patch(policy ?? st?.policy ?? null, 'ROP3-B28', 'notebook:timeLineImmediateKey', { key: latch.key })) return null;
  return nbTimeLineHoldFrame(st, latch, 0);
}

/* TimeLine_checkTouchPoint @0x55fa4 (menu: T_D_GM 0xc + 0xd; quick: T_D_IG 0xb). */
export function nbTimeLineTap(/** @type {any} */ st, /** @type {any} */ act) {
  const q = st.quick;
  if (!q && act >= 15000 && act <= 15003) {
    const tab = s8((act + 0x68) & 0xff) + (act > 15001 ? 1 : 0);
    return { kind: 'tab', tab };
  }
  const [c0, cN, h0, hN, r0, rN] = q ? [15005, 15022, 15023, 15025, 15026, 15031] : [15009, 15026, 15027, 15029, 15030, 15035];
  const pick = (/** @type {any} */ col, /** @type {any} */ row) => {
    if (row !== null && st.timeStart + row > 32 && isRoP3PatchEnabled('ROP3-B10', st.policy)) {
      fireRoP3Patch('ROP3-B10', 'nbTimeLineTap:overscroll', { col, time: st.timeStart + row }, st.policy);
      return { kind: 'none' };
    }
    if (st.charMenu.cur !== col) { st.charMenu.cur = s16(col); nbChangeCmEff(st.cm, 0, 2); }
    if (row !== null) {
      if (st.timeMenu.cur !== st.timeStart + row) nbChangeCmEff(st.cm, 1, 0xc);
      st.timeMenu.cur = s16(st.timeStart + row);
    }
    return { kind: 'cursor', col: st.charMenu.cur, row: st.timeMenu.cur };
  };
  if (act >= c0 && act <= cN) {
    const i = act - c0;
    return pick(st.charStart + Math.trunc(i / 6), i % 6);
  }
  if (act >= h0 && act <= hN) return pick(st.charStart + (act - h0), null);
  if (act >= r0 && act <= rN) {
    const row = act - r0;
    if (st.timeMenu.cur !== st.timeStart + row) nbChangeCmEff(st.cm, 1, 0xc);
    st.timeMenu.cur = s16(st.timeStart + row);
    return { kind: 'cursor', col: st.charMenu.cur, row: st.timeMenu.cur };
  }
  const b = q ? 15000 : 15004;
  switch (act - b) {
    case 0: return { kind: 'key', key: -16 };
    case 1: nbTimeCharSetCurPage(st, 0, 1, -3); return { kind: 'page' };
    case 2: nbTimeCharSetCurPage(st, 0, 1, -4); return { kind: 'page' };
    case 3: return { kind: 'key', key: q ? -1 : -2 };
    case 4: return { kind: 'key', key: q ? -2 : -1 };
    default: return { kind: 'none' };
  }
}

function resolveTimeLineDescByte(/** @type {any} */ st, /** @type {any} */ data, /** @type {any} */ idx, /** @type {any} */ paperMot) {
  // ORIGINAL-BUG P3-S12-R2-02: TimeLine_drawTimeLine @0x54cbc reads _iTimeLData[char*33+time] without bounds;
  // index 133 aliases _iGmPaperSprMot @0xbcd4d (settled menu paper motion 13 / 0xd), showing description 13.
  if ((idx < 0 || idx > 0x83) && isRoP3PatchEnabled('ROP3-B10', st.policy)) {
    fireRoP3Patch('ROP3-B10', 'describeRoP3TimeLineNative:bounds', { idx }, st.policy);
    return 0xff;
  }
  if (idx === 133) return (data[133] ?? paperMot) & 0xff;
  if (idx === 132) return (data[132] ?? 0) & 0xff;
  const raw = data[idx];
  return raw !== undefined ? (raw & 0xff) : 0xff;
}

/* TimeLine_drawArrow @0x53440(x, y, dir) (fg 0x5e584f). */
export function nbTimeLineArrow(/** @type {any} */ calls, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ dir) {
  const R = (/** @type {any} */ rx, /** @type {any} */ ry, /** @type {any} */ w, /** @type {any} */ h) => calls.push(['DM_FillRect', 'BUF', rx, ry, w, h]);
  calls.push(['DM_SetFgColor', 0x5e584f]);
  if (dir === 0) { for (let i = 0; i < 3; i += 1) R(x + 2 - i, y + i, 2 * i + 1, 1); R(x + 2, y + 4, 1, 1); R(x + 2, y + 6, 1, 1); }
  else if (dir === 1) { R(x + 2, y, 1, 1); R(x + 2, y + 2, 1, 1); for (let i = 0; i < 3; i += 1) R(x + i, y + 4 + i, (2 - i) * 2 + 1, 1); }
  else if (dir === 2) { for (let i = 0; i < 3; i += 1) R(x + 2 - i, y + i, i + 1, 1); for (let i = 0; i < 2; i += 1) { R(x + 1 + i, y + 3 + i, 2 - i, 1); R(x + 4 + 2 * i, y + 2, 1, 1); } }
  else if (dir === 3) { for (let i = 0; i < 2; i += 1) { R(x + 2 * i, y + 2, 1, 1); R(x + 4, y + 3 + i, 2 - i, 1); } for (let i = 0; i < 3; i += 1) R(x + 4, y + i, i + 1, 1); }
}

/**
 * @param {any} calls
 * @param {any} arg
 * @returns {any}
 */
function timelineHeader(calls, arg) {
  const { st, paperMot, onPaper, CX, CY } = arg;
  if (!st.quick) {
    calls.push(['GameMenu_drawDefaultBg']);
    if (readMot(paperMot) !== 0xd) return false;
    return true;
  }
  calls.push(['Map_drawMap', 0]);
  calls.push(['GameMenu_drawPaper', 0]);
  onPaper?.(0);
  if (readMot(paperMot) !== 0x11) return false;
  calls.push(['Gbm_DrawGbmImg', '@_cGUIImage', 0xd, s16(CX - 0x6c), s16(CY - 0x51), 9]);
  return true;
}

/**
 * @param {any} calls
 * @param {any} arg
 * @returns {any}
 */
function timelineVerticalRules(calls, arg) {
  const { st, CX, CY, dy, R, E } = arg;
  const xEnd = s16(CX + 0x57);
  for (let x = s16(CX - 0x57); ; x = s16(x + 0x3a)) {
    R(x, s16(CY - 0x21 + dy), 1, 0xc);
    if (st.timeStart !== 0) calls.push(['Gbm_DrawGbmImg', '@_cCMImage', 0xf, s16(CX + 0x5b), s16(CY - 8 + dy), 9]);
    if (st.timeStart !== 0x1b) E(0xf, s16(CX + 0x5b), s16(CY + 0x4c + dy), 4);
    R(x, s16(CY - 6 + dy), 1, 0x61);
    if (xEnd === x) break;
  }
}

/**
 * @param {any} calls
 * @param {any} arg
 * @returns {any}
 */
function timelineCharHeader(calls, arg) {
  const { st, CX, CY, dy, charOn, textLen, maxFrame } = arg;
  const yName = s16(CY - 0x21 + dy);
  for (let i = 0, x = s16(CX - 0x48); st.charStart + i <= st.charStart + 2; i += 1, x = s16(x + 0x3a)) {
    const col = st.charStart + i;
    calls.push(['HF_SetColor', st.charMenu.cur === col ? 0x3d372e : 0x575249]);
    const ch = s8(ROP3_TIME_CHAR_DATA[col] ?? 0);
    if (charOn(ch)) calls.push(['ItemData_DrawText', 'BUF', x, yName, `CharName:${ch}`]);
    else calls.push(['HF_DrawText3', 'BUF', x, yName, 1000, 'T3:0', 0, 0, textLen('T3:0')]);
    if (st.charMenu.cur === col) nbDrawCmEff(calls, st.cm, 0, s16(x - 0xc), s16(yName - 8), 0, 0x12, maxFrame);
  }
}

/**
 * @param {any} calls
 * @param {any} arg
 * @returns {any}
 */
function timelineTimeRows(calls, arg) {
  const { st, CX, CY, dy, maxFrame, R } = arg;
  const xLab = s16(CX - 0x69);
  let y = s16(CY - 2 + dy);
  for (let t = st.timeStart; t <= st.timeStart + 5; t += 1, y = s16(y + 0x10)) {
    const cur = st.timeMenu.cur === t;
    calls.push(['HF_SetColor', cur ? 0x3d372e : 0x575249]);
    calls.push(['DM_SetFgColor', 0x3d372e]);
    if ((t & 1) === 0) {
      const h = `${(tdiv(t, 2) + 8) % 24}h`;
      calls.push(['HF_DrawTextAnchorH', 'BUF', xLab, y, `S:${h}`, h.length, 1]);
    } else {
      R(xLab - 1, y + 5, 1, 1);
    }
    if (cur) nbDrawCmEff(calls, st.cm, 1, s16(xLab - 0xf), s16(y - 4), 0, 0x12, maxFrame);
  }
}

/**
 * @param {any} calls
 * @param {any} arg
 * @returns {any}
 */
function timelineCells(calls, arg) {
  const { st, data, CX, CY, dy } = arg;
  let yc = s16(CY - 4 + dy);
  for (let t = st.timeStart; t <= st.timeStart + 5; t += 1, yc = s16(yc + 0x10)) {
    let x = s16(CX - 0x49);
    for (let col = st.charStart; col <= st.charStart + 2; col += 1, x = s16(x + 0x3a)) {
      const at = col * 33 + t;
      if (at <= 0x83) {
        const v = data[at] & 0xff;
        if (v === 0xff) calls.push(['DM_FillRectRGB', 'BUF', s16(x + 0xe), s16(yc + 7), 8, 2, 0x5e584f]);
        else calls.push(['Gbm_DrawGbmImg', '@_cGUIImage', 9, x, yc, 9]);
      }
      if (col === st.charMenu.cur && st.timeMenu.cur === t) calls.push(['Gbm_DrawGbmImg', '@_cGUIImage', 0xa, s16(x - 2), s16(yc - 2), 9]);
    }
  }
}

/* TimeLine_Render @0x58fa0 (+ drawTimeLine @0x54214). `data` = _iTimeLData
 *  (132 bytes, 0xff empty), `charOn(ch)` = GameData_getSwitchTimeCharOn. */
export function describeRoP3TimeLineNative(/** @type {any} */ { st, paperMot, onPaper = null, data, charOn, textLen, maxFrame, lcd }) {
  const { CX, CY } = lcd;
  const /** @type {any} */ calls = [];
  if (!timelineHeader(calls, { st, paperMot, onPaper, CX, CY })) return calls;
  const dy = st.quick ? -12 : 0;
  const R = (/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ w, /** @type {any} */ h) => calls.push(['DM_FillRect', 'BUF', x, y, w, h]);
  const E = (/** @type {any} */ child, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ flip) => calls.push(['DM_DrawEffect', x, y, '_cCMImage', child, flip, 0, 100, 100, 0, 255, 5, 9]);
  calls.push(['DM_SetFgColor', 0x5e584f]);
  timelineVerticalRules(calls, { st, CX, CY, dy, R, E });
  if (st.charStart !== 0) calls.push(['Gbm_DrawGbmImg', '@_cCMImage', 0xe, s16(CX - 0x66), s16(CY - 0x20 + dy), 9]);
  if (st.charStart !== 1) E(0xe, s16(CX + 0x5a), s16(CY - 0x20 + dy), 8);
  const y7 = s16(CY - 0x11 + dy);
  R(s16(CX - 0x6a), y7, 0xd, 1);
  R(s16(CX + 0x5a), y7, 0xc, 1);
  for (let x = s16(CX - 0x54); x !== s16(CX + 0x5a); x = s16(x + 0x3a)) R(x, y7, 0x31, 1);
  calls.push(['DM_FillRectBlendingRGB', 'BUF', s16(CX - 0x6a), s16(CY + 0x67 + dy), 0xd7, 0x27, 3, 0xdfdfdf]);
  timelineCharHeader(calls, { st, CX, CY, dy, charOn, textLen, maxFrame });
  timelineTimeRows(calls, { st, CX, CY, dy, maxFrame, R });
  timelineCells(calls, { st, data, CX, CY, dy });
  const idx = st.charMenu.cur * 33 + st.timeMenu.cur;
  const v = resolveTimeLineDescByte(st, data, idx, paperMot);
  if (v !== 0xff) {
    calls.push(['HF_SetColor', 0x3a362f]);
    calls.push(['ItemData_DrawTextAnchor', 'BUF', s16(CX - 0x65), s16(CY + 0x6c + dy), 0xcd, `TimeLineDsc:${v}`, 0]);
  }
  return calls;
}

/* ============================== CollMain ================================ */

/* _iCollAllCnt (CollMain_checkCompPercent @0x8ddac): 100 profiles + 210
 *  keywords + 30 endings + 20 missions. */
export const ROP3_COLL_ALL = 0x168;
/** The reward flags (CollMain_checkCompPercent / CollMain_Proc order). */
export const /** @type {any} */ ROP3_COLL_FLAGS = Object.freeze(['compChar', 'compKey', 'compEnd', 'compMission', 'missionChar', 'missionKey', 'missionEnd']);

/* The collection globals (CollMain_initGlobal @0x8bac4 zeroes them at boot; _collMenu is 0 count until CollMain_OnMsgOpen(1)). */
export function nbCollCreate(/** @type {any} */ { cold = false } = {}) {
  return {
    mm: cold ? nbSetMenu(0, 1, 0, 0) : nbSetMenu(4, 1, 4), state: 0, cm: nbCmEffState(),
    flags: Object.fromEntries(ROP3_COLL_FLAGS.map((/** @type {any} */ k) => [k, 0])),
    cnt: { char: 0, key: 0, end: 0, mission: 0, cur: 0, all: 0 }, pct: 0,
  };
}

/* CollMain_checkCompPercent @0x8dd94: the four counters (char and ending
 *  read as s8, mission as s8 of its low byte), the 0..100 percent of
 *  _iCollCurCnt over 0x168, the four comp flags (a full category whose
 *  _switchCollItem bit is still clear) — RE-WRITTEN every call — and the
 *  three mission flags (a full category, comp flag clear, mission 16/17/18
 *  still off) — only ever SET here (CollMain_Proc clears them). */
export function nbCheckCompPercent(/** @type {any} */ coll, /** @type {any} */ { charCnt, keyCnt, endCnt, missionCnt, collItem, mission }) {
  const c = coll.cnt;
  c.all = ROP3_COLL_ALL;
  c.char = s8(charCnt & 0xff);
  c.key = s16(keyCnt);
  c.end = s8(endCnt & 0xff);
  c.mission = s16(s8(missionCnt & 0xff) & 0xffff);
  c.cur = s16(((c.char & 0xffff) + (c.end & 0xffff) + (c.key & 0xffff) + (c.mission & 0xffff)) & 0xffff);
  coll.pct = s8(tdiv(c.cur * 100, c.all) & 0xff);
  const f = coll.flags;
  f.compChar = c.char === 100 && !collItem(0) ? 1 : 0;
  f.compKey = c.key === 0xd2 && !collItem(1) ? 1 : 0;
  f.compEnd = c.end === 0x1e && !collItem(2) ? 1 : 0;
  f.compMission = c.mission === 0x14 && !collItem(3) ? 1 : 0;
  if (c.char === 100 && !f.compChar && !mission(0x10)) f.missionChar = 1;
  if (c.key === 0xd2 && !f.compKey && !mission(0x11)) f.missionKey = 1;
  if (c.end === 0x1e && !f.compEnd && !mission(0x12)) f.missionEnd = 1;
  return coll;
}

/* CollMain_OnMsgOpen @0x8e05c: state 0; a fresh open (r0 != 0) re-inits
 *  the menu (setMenu(4, 1, 4)) and runs checkCompPercent(1); both arms set
 *  CMEff slot 0 to action 1. T_D_MM page 9. */
export function nbCollOpen(/** @type {any} */ coll, /** @type {any} */ fresh, /** @type {any} */ counts) {
  coll.state = 0;
  if (fresh) {
    coll.mm = nbSetMenu(4, 1, 4);
    nbCheckCompPercent(coll, counts);
  }
  nbChangeCmEff(coll.cm, 0, 1);
  return coll;
}

/* CollMain_Proc @0x8da30 (every frame). Returns the side effects in native
 *  order: ['item', id] (Item_insertItem, only when !Item_haveItem),
 *  ['mission', id] (setMissionSwitch(id, 1)), ['collItem', k]
 *  (setCollItemSwitch(k, 1)), ['cash', k] (setCashSwitch(k, 2)), ['save', 2]
 *  (GameData_saveType(2) @0x4f168: cash + item + kg_h records). */
/**
 * @param {any} arg
 * @returns {any}
 */
function nbCollReward(arg) {
  const { coll, out, f, haveItem, bagCount, policy, state, item, mission, k, cash, flag } = arg;
  const fullBag = Number.isInteger(bagCount) && bagCount >= 16 && !haveItem(item);
  if (fullBag && applyRoP3Patch(policy ?? coll?.policy ?? null, 'ROP3-B29', 'notebook:collFullBagGuard', { item, k, bagCount })) return;
  coll.state = state;
  if (!haveItem(item)) out.push(['item', item]);
  if (mission !== null) out.push(['mission', mission]);
  out.push(['collItem', k]);
  if (cash !== null) out.push(['cash', cash]);
  f[flag] = 0;
}

export function nbCollProc(/** @type {any} */ coll, /** @type {any} */ { haveItem, bagCount = null, policy = null }) {
  const /** @type {any} */ out = [];
  const f = coll.flags;
  if (coll.state === 5) {
    out.push(['save', 2]);
    coll.state = 6;
    return out;
  }
  if (coll.state !== 0) return out;
  const /** @type {any} */ rewards = [
    ['compChar', 1, 0xa6, 0x10, 0, 1],
    ['compKey', 2, 0xa7, 0x11, 1, 2],
    ['compEnd', 3, 0xa8, 0x12, 2, null],
    ['compMission', 4, 0xa9, null, 3, null],
  ];
  for (const [flag, state, item, mission, k, cash] of rewards) {
    if (!f[flag]) continue;
    nbCollReward({ coll, out, f, haveItem, bagCount, policy, state, item, mission, k, cash, flag });
    return out;
  }
  const /** @type {any} */ missions = [['missionChar', 0x10], ['missionKey', 0x11], ['missionEnd', 0x12]];
  for (const [flag, mission] of missions) {
    if (!f[flag]) continue;
    out.push(['mission', mission]);
    coll.state = 5;
    f[flag] = 0;
    break;
  }
  return out;
}

/* CollMain_KeyPressed @0x8f07c. Returns 'swallow' | 'select' | 'close' |
 *  'move' | 'popup-ok' | 'none' (select: CollMain_select(cur) -> 0 CharMenu,
 *  1 KeywordMenu, 2 EndingMenu, 3 MissionMenu, each OnMsgOpen(1); close:
 *  CollMain_freeRes + StartMenu_OnMsgOpen(0)). */
export function nbCollKey(/** @type {any} */ coll, /** @type {any} */ key, /** @type {any} */ { paperMoving }) {
  if (paperMoving) return 'swallow';
  const ok = key === -5 || key === 0x35;
  if (coll.state === 0) {
    if (ok) return 'select';
    if (key === -16) return 'close';
    if (nbKeyUpDownRow(coll.mm, key)) { nbChangeCmEff(coll.cm, 0, 0); return 'move'; }
    return 'none';
  }
  if (coll.state >= 1 && coll.state <= 4) { if (ok) { coll.state = 5; return 'popup-ok'; } return 'none'; }
  if (coll.state === 6) { if (ok) { coll.state = 0; return 'popup-ok'; } return 'none'; }
  return 'none';
}

/* CollMain_checkTouchPoint @0x8c1bc (from Render, after the paper gate):
 *  any act over a popup state injects -5; state 0: 15000 -> -16, rows
 *  15001..15004 move the cursor (+ CMEff(0, 0)) or inject -5 on the cursor
 *  row. */
export function nbCollTap(/** @type {any} */ coll, /** @type {any} */ act) {
  if (coll.state !== 0) return { kind: 'key', key: -5 };
  if (act === 15000) return { kind: 'key', key: -16 };
  if (act >= 15001 && act <= 15004) {
    const idx = act - 15001;
    if (coll.mm.cur !== idx) { coll.mm.cur = idx; nbChangeCmEff(coll.cm, 0, 0); return { kind: 'cursor', idx }; }
    return { kind: 'key', key: -5 };
  }
  return { kind: 'none' };
}

/* MenuFrame_DrawPopupY @0x784ec(y): GUI child 0x16 (w x h) four times —
 *  plain, H-mirror (8), V-mirror (4), rotated 180 — anchor 0x12. */
export function nbDrawPopupY(/** @type {any} */ calls, /** @type {any} */ y, /** @type {any} */ { CX }, /** @type {any} */ gui16) {
  const [w, h] = gui16;
  const hw = s16(w) >> 1;
  const hh = s16(h) >> 1;
  const y1 = s16(y + hh);
  const y2 = s16(y + h + hh);
  const q = (/** @type {any} */ x, /** @type {any} */ yy, /** @type {any} */ flip, /** @type {any} */ angle) => calls.push(['GM_DrawEffect', s16(x), yy, '_cGUIImage', 0x16, flip, angle, 100, 100, 0, 255, 5, 0x12]);
  q(CX - hw, y1, 0x10, 0);
  q(CX + hw, y1, 8, 0);
  q(CX - hw, y2, 4, 0);
  q(CX + hw, y2, 0x10, 180);
}

/* CollMain_drawPopup @0x8d3dc, for NetMenu states 12-14. */
export function nbCollPopup(/** @type {any} */ calls, /** @type {any} */ item, /** @type {any} */ lcd, /** @type {any} */ gui16) { collPopup(calls, item, lcd, gui16); }

/* CollMain_drawPopup @0x8d3dc(item): the reward card. */
function collPopup(/** @type {any} */ calls, /** @type {any} */ item, /** @type {any} */ lcd, /** @type {any} */ gui16) {
  const { CX, CY, W } = lcd;
  const y = s16(CY - gui16[1]);
  nbDrawPopupY(calls, y, lcd, gui16);
  calls.push(['Item_drawItemIcon', s16(CX - 0x2d), s16(y + 0x19), item, 100]);
  calls.push(['DM_FillRectRGB', 'BUF', s16(CX - 0x16), s16(y + 0xf), 2, 0x1d, 0x3b352c]);
  calls.push(['HF_SetColor', 0xffffff]);
  calls.push(['ItemData_DrawOutlineText', 'BUF', s16(CX - 0xc), s16(y + 0x10), `Name:${item}`, 0x36342c, 1]);
  calls.push(['HF_SetColor', 0x3b352c]);
  calls.push(['HF_DrawText3', 'BUF', s16(CX - 0xd), s16(y + 0x21), 1000, 'T1:11', 0, 0, 1000]);
  calls.push(['EventMgr_drawDnArrow', s16(W - 0x1d), s16(y + 0x2a)]);
}

/* CollMain_Render @0x8d52c (after GameMenu_drawDefaultBg; the 0x11 paper
 *  gate). `textOf(token)` resolves the percent line's two strings;
 *  `gui16` = [w, h] of i/MGR_GUI child 0x16; `heightHan` = HEIGHT_HAN. */
export function describeRoP3CollMainNative(/** @type {any} */ { coll, paperMot, textOf, maxFrame, lcd, gui16, heightHan = ROP3_HEIGHT_HAN }) {
  const { CX, CY, W, H } = lcd;
  const /** @type {any} */ calls = [['GameMenu_drawDefaultBg']];
  if (readMot(paperMot) !== 0x11) return calls;
  calls.push(['MainMenu_drawTitle']);
  calls.push(['MainMenu_drawSubTitle', 'T5:10', s16(CX - 0x2e)]);
  calls.push(['DM_FillRectBlendingRGB', 'BUF', CX - 0x4c, CY - 0x29, 0x98, 0x21, 3, 0xdfdfdf]);
  const s = `${textOf('T5:17') ?? ''} ${String(coll.pct).padStart(2, '0')}${textOf('T5:45') ?? ''}`;
  calls.push(['HF_SetColor', 0x332f28]);
  calls.push(['HF_DrawTextAnchorH', 'BUF', CX, CY - 0x23, `S:${s}`, rop3TextByteLen(s), 1]);
  calls.push(['DM_FillRectRGB', 'BUF', CX - 0x3a, CY - 0x13, 0x75, 4, 0x706c65]);
  calls.push(['DM_FillRectRGB', 'BUF', CX - 0x3a, CY - 0x13, tdiv(s16(coll.cnt.cur) * 0x75, coll.cnt.all || ROP3_COLL_ALL), 4, 0x39332a]);
  for (let i = 0; i < 4; i += 1) {
    const y = s16(CY + 8 + 0x18 * i);
    const tok = `T5:${0xd + i}`;
    if (coll.mm.cur === i) {
      calls.push(['HF_SetColor', 0xffffff]);
      calls.push(['HF_DrawTextOutline', 'BUF', CX, y, tok, 0x4d4942, 1]);
      nbDrawCmEff(calls, coll.cm, 0, s16(CX - 0x22), s16(y - 0xc), 0, 0x12, maxFrame);
    } else {
      calls.push(['HF_SetColor', 0x5f5b54]);
      calls.push(['HF_DrawTextAnchorH', 'BUF', CX, y, tok, rop3TextByteLen(textOf(tok) ?? ''), 1]);
    }
  }
  const st = coll.state;
  if (st >= 1 && st <= 4) {
    calls.push(['DM_FillRectAlphaRGB', 'BUF', 0, 0, W, H, 0x3c, 0]);
    collPopup(calls, 0xa5 + st, lcd, gui16);
  } else if (st === 5 || st === 6) {
    calls.push(['DM_FillRectAlphaRGB', 'BUF', 0, 0, W, H, 0x3c, 0]);
    nbDrawPopupY(calls, s16(CY - gui16[1]), lcd, gui16);
    calls.push(['HF_SetColor', 0xffffff]);
    const notice = st === 5 ? 'T0:18' : coll.saveFailed ? 'S:저장에 실패했습니다.' : 'T0:19';
    calls.push(['HF_DrawTextAnchorH', 'BUF', CX, s16(CY - (heightHan >> 1)), notice, 1000, 1]);
  }
  return calls;
}

/* ============================ EndingMenu ================================ */

/* EndingMenu_Init @0x8c714: setMenu(_endMenu, 3, 7, 30) + setPage(21). */
export function nbEndingInit() { return nbSetPage(nbSetMenu(3, 7, 30), 21); }
/* EndingMenu_OnMsgOpen @0x8c754: Init on a fresh open; CMEff slot 1 -> 7;
 *  T_D_MM page 0xd. */
export function nbEndingOpen(/** @type {any} */ st, /** @type {any} */ fresh) {
  if (fresh || !st.mm) st.mm = nbEndingInit();
  if (!st.cm) st.cm = nbCmEffState();
  nbChangeCmEff(st.cm, 1, 7);
  return st;
}
/* EndingMenu_KeyPressed @0x8e128: 'swallow' | 'back' (CollMain_OnMsgOpen(0))
 *  | 'detail' (EndDscMenu_OnMsgOpen(cur)) | 'move' | 'none'. -1 / 0x32 move
 *  the row WITHOUT the CMEff change; every other move sets CMEff(1, 6). */
export function nbEndingKey(/** @type {any} */ st, /** @type {any} */ key, /** @type {any} */ { paperMoving }) {
  if (paperMoving) return 'swallow';
  if (key === -1 || key === 0x32) { nbKeyUpDownRow(st.mm, key); return 'move'; }
  if (key === -16) return 'back';
  if (key === -5 || key === 0x35) return 'detail';
  if (nbKeyUpDownRow(st.mm, key) || nbKeyLeftRight(st.mm, key)) { nbChangeCmEff(st.cm, 1, 6); return 'move'; }
  return 'none';
}
/* EndingMenu_checkTouchPoint @0x8c614: cells 15003..15023 (+ the page's
 *  start idx) move the cursor (no CMEff change) or inject -5 on the cursor;
 *  15001 -> -1, 15002 -> -2, 15000 -> -16. */
export function nbEndingTap(/** @type {any} */ st, /** @type {any} */ act) {
  const m = st.mm;
  if (act >= 15003 && act <= 15023) {
    const start = nbGetStartIdxPage(m, nbGetCurPage(m));
    if (m.count <= 0) return { kind: 'none' };
    const idx = s16(s8((act + 0x65 + start) & 0xff));
    if (m.count <= idx) return { kind: 'none' };
    if (m.cur !== idx) { m.cur = idx; return { kind: 'cursor', idx }; }
    return { kind: 'key', key: -5 };
  }
  if (act === 15001) return { kind: 'key', key: -1 };
  if (act === 15002) return { kind: 'key', key: -2 };
  if (act === 15000) return { kind: 'key', key: -16 };
  return { kind: 'none' };
}

/* EndingMenu_drawIcon @0x8c880(kind, x, y, isCur, enabled, idx, k). */
/**
 * @param {any} calls
 * @param {any} kind
 * @param {any} x
 * @param {any} y
 * @param {any} isCur
 * @param {any} enabled
 * @param {any} k
 * @param {any} st
 * @param {any} maxFrame
 */
function endingIcon(calls, kind, x, y, isCur, enabled, k, st, maxFrame) {
  const rx = s16(x + ROP3_RANDOM_NOTE_X[k]);
  const ry = s16(y + ROP3_RANDOM_NOTE_Y[k]);
  if (kind === 0) {
    calls.push(['DM_FillRoundRectRGB', 'BUF', s16(rx + 6), s16(ry + 8), 4, 4, 4, 100, 0x565149]);
  } else {
    const alpha = enabled ? 255 : 127;
    calls.push(['DM_DrawEffect', rx, ry, '_cGMImage', isCur ? 0xd : 0xb, 0x10, 0, 100, 100, 0, alpha, 5, 9]);
    if (kind === 2) calls.push(['DM_DrawEffect', s16(x - 3), s16(y + 0xa), '_cGMImage', isCur ? 0x10 : 0xf, 0x10, 0, 100, 100, 0, alpha, 5, 9]);
  }
  if (enabled && isCur) nbDrawCmEff(calls, st.cm, 1, s16(rx - 8), s16(ry - 6), 0, 0x12, maxFrame);
}

/* EndingMenu_Render @0x8d198 (+ drawBg @0x8cdb8). `getSwitchEnd(i)`;
 *  `endCnt` = _iEndingCnt; `section(i)` = ItemData_getEndSection;
 *  `textOf(token)`. */
export function describeRoP3EndingNative(/** @type {any} */ { st, paperMot, getSwitchEnd, endCnt, section, textOf, textWidth, maxFrame, lcd }) {
  const { CX, CY } = lcd;
  const /** @type {any} */ calls = [['GameMenu_drawDefaultBg']];
  if (readMot(paperMot) !== 0x11) return calls;
  calls.push(['Gbm_DrawGbmImg', '@_cMMImage', 2, CX - 0x6e, CY - 0x50, 9]);
  calls.push(['MainMenu_drawSubTitle', 'T5:10', s16(CX - 0x11)]);
  const m = st.mm;
  const page = nbGetCurPage(m);
  const lpp = nbGetLinePerPage(m, page);
  let idx = nbGetStartIdxPage(m, page) & 0xffff;
  nbDrawPercent(calls, s16(CX - 0x6b), s16(CY - 0x32), s16(endCnt), 0x1e);
  let k0 = 0;
  for (let row = 0; row < lpp; row += 1) {
    const y = s16(CY - 0x12 + 0x1e * row);
    let x = s16(CX - 0x61);
    const xEnd = s16(CX + 0x41);
    let k = k0;
    while (m.count > s16(idx)) {
      const i = s16(idx);
      const sw = getSwitchEnd(i & 0xff) & 0xff;
      idx = (idx + 1) & 0xffff;
      endingIcon(calls, sw === 1 ? 3 : 0, x, y, m.cur === i, 1, s8(k & 0xff), st, maxFrame);
      k = (k + 1) & 0xff;
      if (x === xEnd) break;
      x = s16(x + 0x1b);
    }
    k0 = (k0 + 7) & 0xff;
  }
  if (m.pages > 1) calls.push(['MenuFrame_drawScrollBar', s16(CX + 0x69), s16(CY - 0xc), m.pages, page, 0x51]);
  const on = getSwitchEnd(m.cur) & 0xff;
  calls.push(['DM_FillRectBlendingRGB', 'BUF', CX - 0x70, CY + 0x56, 0xe1, 0x27, 3, 0xdfdfdf]);
  calls.push(['HF_SetColor', 0xffffff]);
  charInfoTitle(calls, s16(CX - 0x68), s16(CY + 0x5b), m.cur, on ? `EndTitle:${m.cur}` : 'T5:18', on ? 1 : 0, 0, textWidth);
  calls.push(['HF_SetColor', 0x353535]);
  const s = `${textOf(`EndSummary:${m.cur}`) ?? ''}/${textOf(`T5:${s8(section(m.cur) & 0xff) + 0x14}`) ?? ''}`;
  calls.push(['HF_DrawTextAnchorH', 'BUF', s16(CX + 0x68), s16(CY + 0x6d), `S:${s}`, rop3TextByteLen(s), 2]);
  return calls;
}

/* ============================ EndDscMenu ================================ */

/* EndDscMenu_selectEnding @0x8bc58(idx): a set ending re-inits the page
 *  text (CX-0x65, CY+0xf, 0xc3 x 0x5e, 4 lines, step 2, scrollbar
 *  (CX+0x64, CY+0x1a, h 0x2f)); a locked one keeps the previous block. */
export function nbEndDscSelect(/** @type {any} */ { idx, getSwitchEnd, lineCount, scrollMode, lcd, prevPt = null }) {
  const { CX, CY } = lcd;
  if (!getSwitchEnd(idx)) return prevPt;
  const text = `EndDsc:${idx}`;
  return nbInitPageText({ x: s16(CX - 0x65), y: s16(CY + 0xf), w: 0xc3, h: 0x5e, lines: 4, step: 2, text, sbX: s16(CX + 0x64), sbY: s16(CY + 0x1a), sbH: 0x2f, pascal: 1, lineCount: lineCount(text, 0xc3), scrollMode });
}
/* EndDscMenu_KeyPressed @0x8c7d0: cancel/OK -> 'back' (EndingMenu_OnMsgOpen(0));
 *  left/right move _endMenu (wrapping) + selectEnding; up/down scroll. */
export function nbEndDscKey(/** @type {any} */ st, /** @type {any} */ key, /** @type {any} */ { paperMoving, reselect }) {
  if (paperMoving) return 'swallow';
  if (key === -16 || key === -5 || key === 0x35) return 'back';
  if (key === 0x34 || key === -4 || key === -3 || key === 0x36) { nbKeyLeftRight(st.mm, key); reselect(st.mm.cur); return 'leftright'; }
  if (key === 0x32 || key === -2 || key === -1 || key === 0x38) { if (st.pt) nbKeyPageText(st.pt, key); return 'scroll'; }
  return 'none';
}
/* EndDscMenu_checkTouchPoint @0x8bbec: 15000 -> -16, 15001 -> -3, 15002 -> -4. */
export function nbEndDscTap(/** @type {any} */ act) {
  const /** @type {any} */ endDscMap = { 15000: -16, 15001: -3, 15002: -4 };
  const key = endDscMap[act];
  return key === undefined ? { kind: 'none' } : { kind: 'key', key };
}
/* EndDscMenu_Render @0x8c110 (+ drawText @0x8bd08). */
export function describeRoP3EndDscNative(/** @type {any} */ { st, paperMot, getSwitchEnd, textOf, textWidth, maxFrame, lcd }) {
  const { CX, CY } = lcd;
  const /** @type {any} */ calls = [['GameMenu_drawDefaultBg']];
  if (readMot(paperMot) !== 0x11) return calls;
  calls.push(['Gbm_DrawGbmImg', '@_cMMImage', 2, CX - 0x6e, CY - 0x50, 9]);
  calls.push(['MainMenu_drawSubTitle', 'T5:10', s16(CX - 0x11)]);
  const m = st.mm;
  if (m.count > 1) {
    calls.push(['DM_DrawEffect', s16(CX - 0x2a), s16(CY - 0x27), '_cCMImage', 0xb, 0x10, 0, 100, 100, 3, 255, 5, 9]);
    calls.push(['DM_DrawEffect', s16(CX + 0x21), s16(CY - 0x27), '_cCMImage', 0xc, 0x10, 0, 100, 100, 3, 255, 5, 9]);
  }
  calls.push(['Gbm_DrawGbmImg', '@_cGMImage', 0xd, CX, s16(CY - 0x29), 9]);
  nbDrawCmEff(calls, st.cm, 1, s16(CX - 8), s16(CY - 0x29 - 6), 0, 0x12, maxFrame);
  calls.push(['DM_FillRectBlendingRGB', 'BUF', CX - 0x70, s16(CY - 0xe), 0xe1, 0x14, 3, 0xdfdfdf]);
  const sw = getSwitchEnd(m.cur) & 0xff;
  calls.push(['HF_SetColor', 0xffffff]);
  if (!sw) {
    charInfoTitle(calls, CX, s16(CY - 0xa), m.cur, 'T5:18', 0, 1, textWidth);
    calls.push(['HF_SetColor', 0x37322a]);
    calls.push(['HF_DrawTextAnchorH', 'BUF', s16(CX - 0x65), s16(CY + 0xf), 'T5:18', rop3TextByteLen(textOf('T5:18') ?? ''), 0]);
  } else {
    charInfoTitle(calls, CX, s16(CY - 0xa), m.cur, `EndTitle:${m.cur}`, 1, 1, textWidth);
    if (s8(sw) > 0 && st.pt) {
      calls.push(['HF_SetColor', 0x37322a]);
      calls.push(pageTextCall(st.pt));
    }
  }
  calls.push(['DM_FillRectBlendingRGB', 'BUF', s16(CX - 0x71), s16(CY + 0x5d), 0xe2, 0x28, 3, 0xdfdfdf]);
  calls.push(['Gbm_DrawGbmImg', '@_cMMImage', 3, s16(CX - 0x6f), s16(CY + 0x53), 9]);
  calls.push(['HF_SetColor', 0xffffff]);
  calls.push(['ItemData_DrawTextAnchor', 'BUF', s16(CX - 0x69), s16(CY + 0x62), 0xd2, `EndHint:${m.cur}`, 0]);
  return calls;
}

/* ============================ ops + painter ============================= */

/* DM_FillRoundRectRGB @0x3e7b0(x, y, w, h, r) pixel set (the opaque arm).
 *  The corner pass walks rows y-1 .. y-2+2r and cols x-1 .. x-2+2r with
 *  (dx, dy) from -r and keeps dx*dx + dy*dy < r*r; a column past x+r-1 is
 *  shifted by w+1-2r and a row past y+r-1 by h+1-2r (the mid split is taken
 *  ONCE from the first row/col). Then three DM_FillRectRGB bands:
 *  (x+r, y, w+1-2r, r), (x, y+r, w, h+1-2r), (x+r, y+1+h-r, w+1-2r, r-1)
 *  (non-positive sizes draw nothing). Unicorn-pinned:
 *  tests/fixtures/rop3-parity-notebook/roundrect-native.json. */
export function rop3RoundRectPixels(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ w, /** @type {any} */ h, /** @type {any} */ r) {
  const seen = new Set();
  const /** @type {any} */ out = [];
  const add = (/** @type {any} */ px, /** @type {any} */ py) => { const k = `${px},${py}`; if (!seen.has(k)) { seen.add(k); out.push([px, py]); } };
  const rq = r * r;
  const colMid = r + x - 1;
  const rowMid = r + y - 1;
  const mc = w + 1 - 2 * r;
  const mr = h + 1 - 2 * r;
  for (let row = y - 1, dy = -r; row < y - 1 + 2 * r; row += 1, dy += 1) {
    for (let col = x - 1, dx = -r; col < x - 1 + 2 * r; col += 1, dx += 1) {
      if (dx * dx + dy * dy < rq) add(colMid >= col ? col : col + mc, rowMid >= row ? row : row + mr);
    }
  }
  for (const [rx, ry, rw, rh] of [[x + r, y, mc, r], [x, y + r, w, mr], [x + r, y + 1 + h - r, mc, r - 1]]) {
    for (let j = 0; j < rh; j += 1) for (let i = 0; i < rw; i += 1) add(rx + i, ry + j);
  }
  return out;
}

/* HF_GetWidth @0x62f44 -> HF_GetWidth2 @0x62e3c: the pen starts at 1, every
 *  glyph adds its advance (ASCII real width + 1, Korean WIDTH_HAN + 1),
 *  escapes add nothing, ';' or NUL ends the measure; a bare 1 reads 0. */
export function rop3HfGetWidth(/** @type {any} */ text) {
  let w = 1;
  for (const tok of tokenizeRoP3(String(text ?? ''))) {
    if (tok.type === 'newline') break;
    if (tok.type !== 'glyph') continue;
    w += rope3CharAdvance(tok.char);
  }
  return w === 1 ? 0 : w;
}

/* ---------------------- native HF line breaking ------------------------ */

const ROP3_HF_ESCAPE_BYTES = new Set([0x3b, ...Object.keys(ROPE3_COLOR).map((/** @type {any} */ c) => c.charCodeAt(0))]);
/* HF_getRealEngWidth @0x62d40 over a byte: _iWidthEng[b - 0x20] for
 *  0x20..0x7d, WIDTH_ENG 7 otherwise. */
const hfEngWidth = (/** @type {any} */ b) => ((b - 0x20) >>> 0 <= 0x5d ? ROP3_ENG_WIDTHS[b - 0x20] : ROP3_HF.engFallback);
/* HF_GetByteLenPrintable @0x63138(str, len, start, width, maxLines): the
 *  byte span of the next `maxLines` lines from `start` — a leading space at
 *  pen 0 is skipped, ';' / the CTT colour chars are zero-width (';' ends the
 *  line), NUL stops, a Hangul pair (REAL_WIDTH_HAN 10, pen +11) or an ASCII
 *  glyph (pen + w + 1) that would pass `width` breaks the line unconsumed. */
export function rop3HfByteLenPrintable(/** @type {any} */ bytes, /** @type {any} */ len, /** @type {any} */ start, /** @type {any} */ width, /** @type {any} */ maxLines = 1) {
  let i = start;
  let pen = 0;
  let lines = 0;
  while (i < len && lines < maxLines) {
    const c = bytes[i] ?? 0;
    if (c === 0x20 && pen === 0) { i += 1; continue; }
    if (c & 0x80) {
      if (pen + ROP3_HF.hanExtent <= width) { pen += ROP3_HF.hanExtent + 1; i += 2; } else { lines += 1; pen = 0; }
      continue;
    }
    if (ROP3_HF_ESCAPE_BYTES.has(c)) {
      if (c === 0x3b) { lines += 1; pen = 0; }
      i += 1;
      continue;
    }
    if (c === 0) break;
    const w = hfEngWidth(c);
    if (width < pen + w) { lines += 1; pen = 0; continue; }
    pen += w + 1;
    i += 1;
  }
  return i - start;
}
/* HF_GetLineCount @0x63250(str, len, width). */
export function rop3HfLineCountBytes(/** @type {any} */ bytes, /** @type {any} */ len, /** @type {any} */ width) {
  let n = 0;
  let pos = 0;
  for (;;) {
    const k = rop3HfByteLenPrintable(bytes, len, pos, width, 1);
    if (k === 0) return n;
    n += 1;
    pos += k;
  }
}
/** The d/DI string behind each ItemData getter: [group, col, skip]
 *  (src/resources/rop3/catalogs3.js csvText spelling). */
export const /** @type {any} */ ROP3_CATALOG_TEXT = Object.freeze({
  CharName: [0, 5, 0], CharJob: [0, 5, 1], ProfileSubect: [1, 2, 0], ProfileDsc: [1, 2, 1], Name: [2, 7, 0], ItemDsc: [2, 7, 1],
  EndTitle: [5, 3, 0], EndSummary: [5, 3, 1], EndDsc: [5, 3, 2], EndHint: [5, 3, 3], KeywordSubect: [6, 6, 0], KeywordDsc: [6, 6, 1],
  GoalTitle: [7, 2, 0], GoalDsc: [7, 2, 1], RoomTitle: [8, 2, 0], MissionTitle: [9, 2, 0], MissionDsc: [9, 2, 1], TimeLineDsc: [10, 2, 0],
});
/** The raw pascal string behind a '<Getter>:<id>' token in the loaded d/DI
 *  blob ([u16 size][row]...): `bytes` = the string, `next` = the byte the
 *  blob holds right after it (the next pascal length, the reserved byte or
 *  the next row's size low byte; 0 past the last row). */
export function rop3CatalogTextBytes(/** @type {any} */ cat, /** @type {any} */ tok) {
  const m = /^(\w+):(\d+)$/.exec(String(tok ?? ''));
  const spec = m ? ROP3_CATALOG_TEXT[m[1]] : null;
  const rows = spec ? cat?.groups?.[spec[0]]?.rows : null;
  const id = m ? Number(m[2]) : -1;
  const body = rows?.[id];
  if (!body) return null;
  let p = spec[1] - 2;
  for (let k = 0; k < spec[2]; k += 1) p += 1 + body[p];
  const len = body[p];
  const end = p + 1 + len;
  const next = end < body.length ? body[end] : (rows[id + 1] ? rows[id + 1].length & 0xff : 0);
  return { bytes: body.subarray(p + 1, end), next };
}
/** The native wrap of a catalog string at `width`: the byte spans
 *  HF_DrawItemTextAnchorH2 / MenuFrame_setPageText walk, and the
 *  MenuFrame_initPageText line count (HF_GetLineCount over len + 1 bytes —
 *  one byte past the string). */
// ORIGINAL-BUG P3-S10-R2-13: MenuFrame_initPageText @0x7820c-0x78220 passes length+1 to HF_GetLineCount reading one byte beyond the Pascal string payload
export function rop3NativeWrap(/** @type {any} */ raw, /** @type {any} */ width, /** @type {any} */ { pascal = true, policy = null } = {}) {
  const len = raw.bytes.length;
  const buf = new Uint8Array(len + 3);
  buf.set(raw.bytes, 0);
  buf[len] = raw.next;
  const /** @type {any} */ spans = [];
  for (let pos = 0; ;) {
    const k = rop3HfByteLenPrintable(buf, len, pos, width, 1);
    if (k === 0) break;
    spans.push([pos, k]);
    pos += k;
  }
  const exactLen = pascal && applyRoP3Patch(policy, 'ROP3-B28', 'notebook:pascalExactLen', { width });
  return { spans, pageLineCount: rop3HfLineCountBytes(buf, exactLen ? len : len + 1, width) };
}

/** cp949 bytes -> string (WHATWG euc-kr = windows-949). */
export function rop3DecodeCp949(/** @type {any} */ bytes) {
  return decodeCp949Lossy(bytes);
}
/** Text_getTextSize: the cp949 byte length (Hangul 2, ASCII 1). */
export function rop3TextByteLen(/** @type {any} */ text) {
  let n = 0;
  for (const ch of String(text ?? '')) n += (ch.codePointAt(0) ?? 0) > 0x7f ? 2 : 1;
  return n;
}
/** The HF drawers walk glyphs while the glyph's START byte is < len (a
 *  Hangul pair straddling len still draws). */
export function rop3SliceByBytes(/** @type {any} */ text, /** @type {any} */ len) {
  let off = 0;
  let out = '';
  for (const ch of String(text ?? '')) {
    if (off >= len) break;
    out += ch;
    off += (ch.codePointAt(0) ?? 0) > 0x7f ? 2 : 1;
  }
  return out;
}

/** Resolve a recorder text token: 'S:<text>' literal, 'T<bank>:<id>'
 *  through `bankText(bank, id)`, '<Getter>:<id>' through the catalog getter
 *  `fns['get' + Getter]` (ItemData_getName -> getRoP3ItemName). */
export function rop3NotebookText(/** @type {any} */ tok, /** @type {any} */ { cat = null, fns = {}, bankText = () => null } = {}) {
  if (typeof tok !== 'string') return null;
  if (tok.startsWith('S:')) return tok.slice(2);
  let m = /^T(\d+):(-?\d+)$/.exec(tok);
  if (m) return bankText(Number(m[1]), Number(m[2]));
  m = /^(\w+):(-?\d+)$/.exec(tok);
  if (!m) return null;
  const fn = fns[m[1] === 'Name' ? 'getRoP3ItemName' : `get${m[1]}`];
  try { return typeof fn === 'function' && cat ? fn(cat, Number(m[2])) ?? null : null; } catch { return null; }
}


/* _iMainMenuOrder @0xa8108 (Unicorn-read: the identity order). */
export const /** @type {any} */ ROP3_MAIN_MENU_ORDER = Object.freeze([0, 1, 2, 3, 4]);
/** Gbm record behind each data symbol (GameFrame_loadRes / MiniMap_loadRes). */
export const /** @type {any} */ ROP3_NOTEBOOK_GBM = Object.freeze({
  '@_cGUIImage': 'i/MGR_GUI', '@_cGMImage': 'i/MGR_GM', '@_cMMImage': 'i/MGR_MM', '@_cCMImage': 'i/MGR_CM', '@_cItemImage': 'i/MGR_I',
  '@_cMiniFloorImg': 'i/MGR_MAP_F', '@_cCloseUpFrame': 'ic/MGR_CU',
  '@_imgWon': 'i/IMG_WON', // NetMenu_init GM_LoadImage(i/IMG_WON) -> _imgWon 0xbe8b4; state 11 GM_DrawEffect @0x81f24
});
/** Sprite keys behind each SP_drawSprite owner. */
export const /** @type {any} */ ROP3_NOTEBOOK_SPRITE = Object.freeze({ CMEFF: 'CMEFF', '@_cSprMiniMap': 'MINIMAP', '@_sprCharMenu': 'CHAR' });

/**
 * @param {any} entry
 * @returns {any}
 */
function notebookOpsBackground(entry) {
  const { name, a, ops, state, ctx } = entry;
  switch (name) {
    case 'Map_drawMap': return true;
    case 'GameMenu_drawPaper': ops.push(...(ctx.paper?.(a[0]) ?? [])); return true;
    case 'GameMenu_drawBg': ops.push(...(ctx.bg?.() ?? [])); return true;
    // [P3-C31] a released holder draws nothing: Gbm_DrawGbmImg @0x5a420-@0x5a43c
    // (`ldr r4,[r0]; cmp r4,#0; beq ret`), SP_drawSprite @0x8af60-@0x8af84.
    case 'Gbm_DrawGbmImg': if (ctx.released?.includes(a[0])) return true; ops.push({ kind: 'gbm', record: ROP3_NOTEBOOK_GBM[a[0]] ?? a[0], child: a[1], x: a[2], y: a[3], anchor: a[4] }); return true;
    case 'DM_FillRectBlendingRGB': ops.push({ kind: 'fillBlend', x: a[1], y: a[2], w: a[3], h: a[4], mode: a[5], color: a[6] }); return true;
    case 'DM_FillRectRGB': ops.push({ kind: 'rect', x: a[1], y: a[2], w: a[3], h: a[4], color: a[5] }); return true;
    case 'DM_DrawRectRGB': ops.push({ kind: 'drawRect', x: a[1], y: a[2], w: a[3], h: a[4], color: a[5] }); return true; // @0x3de8c (MC_grpDrawRect w-1,h-1)
    case 'DM_SetFgColor': state.fg = a[0]; return true;
    case 'DM_FillRect': ops.push({ kind: 'rect', x: a[1], y: a[2], w: a[3], h: a[4], color: state.fg }); return true;
    case 'Constant_drawBorderRect': ops.push({ kind: 'border', x: a[0], y: a[1], w: a[2], h: a[3], t: a[4], color: a[5], pct: a[6] }); return true;
    case 'Constant_drawBorderRectBlending': ops.push({ kind: 'borderBlend', x: a[0], y: a[1], w: a[2], h: a[3], t: a[4], color: a[5], mode: a[6] }); return true;
    case 'DM_FillRectAlphaRGB': ops.push({ kind: 'fillAlpha', x: a[1], y: a[2], w: a[3], h: a[4], pct: a[5], color: a[6] }); return true;
    // in game the GameMenu frame (boot.paintGameMenuFrame) owns it; out of
    // game the host supplies drawBg + drawPaper(1) (GameMenu_drawDefaultBg @0x56a3c)
    case 'GameMenu_drawDefaultBg': ops.push(...(ctx.defaultBg?.() ?? [])); return true;
    default: return false;
  }
}

/**
 * @param {any} entry
 * @returns {any}
 */
function notebookOpsText(entry) {
  const { name, a, ops, state, ctx, T, nativeLines } = entry;
  const pen = state.pen;
  switch (name) {
    case 'HF_SetColor': state.pen = a[0]; return true;
    case 'HF_DrawText': ops.push({ kind: 'hftext', text: T(a[3]), x: a[1], y: a[2], color: pen, anchor: 0 }); return true;
    case 'ItemData_DrawText': ops.push({ kind: 'hftext', text: T(a[3]), x: a[1], y: a[2], color: pen, anchor: 0 }); return true;
    case 'HF_DrawTextAnchorH': {
      const s = T(a[3]);
      ops.push({ kind: 'hftext', text: Number.isInteger(a[4]) ? rop3SliceByBytes(s, a[4]) : s, x: a[1], y: a[2], color: pen, anchor: a[5] });
      return true;
    }
    case 'ItemData_DrawOutlineTextAnchor': ops.push({ kind: 'hftext', text: T(a[3]), x: a[1], y: a[2], color: pen, outline: a[4], anchor: a[5] }); return true;
    case 'ItemData_DrawTextAnchor': ops.push({ kind: 'nbpage', text: T(a[4]), x: a[1], y: a[2], w: a[3], color: pen, anchor: a[5], split: nativeLines(a[4], a[3]) }); return true;
    case 'HF_DrawTextAnchorH2': ops.push({ kind: 'nbpage', text: T(a[4]), x: a[1], y: a[2], w: a[3], color: pen, anchor: a[8] ?? 0 }); return true;
    case 'HF_DrawItemTextAnchorH2': ops.push({ kind: 'nbpage', text: rop3SliceByBytes(T(a[4]), a[7]), x: a[1], y: a[2], w: a[3], color: pen, anchor: a[8] }); return true;
    case 'MenuFrame_drawScrollBar': ops.push(...describeRoP3ScrollBar({ x: a[0], y: a[1], count: a[2], index: a[3], h: a[4] })); return true;
    case 'MenuFrame_drawPopupOnlyMsgY': ops.push({ kind: 'hftext', text: ctx.popupText?.() ?? '', x: ctx.lcd.CX, y: a[2], color: a[0], outline: a[1], anchor: 1 }); return true;
    case 'HF_DrawTextOutline': ops.push({ kind: 'hftext', text: T(a[3]), x: a[1], y: a[2], color: pen, outline: a[4], anchor: a[5] }); return true;
    case 'ItemData_DrawOutlineText': ops.push({ kind: 'hftext', text: T(a[3]), x: a[1], y: a[2], color: pen, outline: a[4], anchor: 0 }); return true;
    case 'HF_DrawText3': ops.push({ kind: 'hftext', text: rop3SliceByBytes(T(a[4]), a[7]), x: a[1], y: a[2], color: pen, anchor: 0 }); return true;
    case 'HF_DrawItemTextOutlineH2': ops.push({ kind: 'nbpage', text: rop3SliceByBytes(T(a[4]), a[7]), x: a[1], y: a[2], w: a[3], color: pen, outline: a[8], anchor: a[9] }); return true;
    default: return false;
  }
}

/**
 * @param {any} entry
 * @returns {any}
 */
function notebookOpsEffects(entry) {
  const { name, a, ops, ctx, T } = entry;
  switch (name) {
    case 'MainMenu_drawSubTitle': { // @0x6eb4c: sprintk("- %s"), pen 0x332f28, (x, CY-0x44), anchor 0
      const s = `- ${T(a[0])}`;
      ops.push({ kind: 'hftext', text: s, x: a[1], y: ctx.lcd.CY - 0x44, color: 0x332f28, anchor: 0 });
      return true;
    }
    case 'MainMenu_drawTitle': { // @0x6fe70: paper -1 / 0x11 / 0x12 -> i/MGR_MM child _iMainMenuOrder[sel]+4
      const mot = readMot(ctx.paperMot);
      if (mot === -1 || mot === 0x11 || mot === 0x12) {
        ops.push({ kind: 'gbm', record: 'i/MGR_MM', child: ROP3_MAIN_MENU_ORDER[ctx.mainSel ?? 0] + 4, x: ctx.lcd.CX - 0x6e, y: ctx.lcd.CY - 0x50, anchor: 9 });
      }
      return true;
    }
    case 'Item_drawItemIcon': ops.push({ kind: 'gbm', record: 'i/MGR_I', child: a[2], x: a[0], y: a[1], anchor: 0x12 }); return true;
    case 'EventMgr_drawDnArrow': { // @0x42204: GUI 0x11 at (x+3, y), 0x12 at (x, y) while frame % 10 <= 4
      const f = readMot(ctx.frameNo);
      if (Number.isFinite(f) && Math.trunc(f) % 10 <= 4) {
        ops.push({ kind: 'gbm', record: 'i/MGR_GUI', child: 0x11, x: a[0] + 3, y: a[1], anchor: 9, flip: 0x10, blend: 4, alpha255: 0xff });
        ops.push({ kind: 'gbm', record: 'i/MGR_GUI', child: 0x12, x: a[0], y: a[1], anchor: 9, flip: 0x10, blend: 4, alpha255: 0xff });
      }
      return true;
    }
    case 'sp': if (ctx.released?.includes(a[0])) return true; ops.push({ kind: 'sprite', sprite: ROP3_NOTEBOOK_SPRITE[a[0]] ?? a[0], action: a[1], dir: a[2], cell: a[7], x: a[4], y: a[5], flags: a[6] }); return true;
    case 'MainMenu_drawCollTitle': { // @0x6fdf8: paper -1 / 0x11 -> i/MGR_GUI child at (CX-0x6e, CY-0x51)
      const mot = readMot(ctx.paperMot);
      if (mot === -1 || mot === 0x11) ops.push({ kind: 'gbm', record: 'i/MGR_GUI', child: a[0], x: ctx.lcd.CX - 0x6e, y: ctx.lcd.CY - 0x51, anchor: 9 });
      return true;
    }
    case 'DM_DrawEffect': case 'GM_DrawEffect': {
      const /** @type {any} */ op = { kind: 'gbm', record: ROP3_NOTEBOOK_GBM[`@${a[2]}`] ?? a[2], child: a[3], x: a[0], y: a[1], anchor: a[11], flip: a[4], blend: a[8], alpha255: a[9] };
      if (a[5] === 180 || a[4] === 4) { op.kind = 'gbmTurn'; op.angle = a[5]; }
      ops.push(op);
      return true;
    }
    default: return false;
  }
}

/**
 * @param {any} entry
 * @returns {any}
 */
function notebookOpsMisc(entry) {
  const { name, a, ops, state, T, nativeLines } = entry;
  switch (name) {
    case 'DM_FillRoundRectRGB': ops.push({ kind: 'dot', x: a[1], y: a[2], w: a[3], h: a[4], r: a[5], alpha: a[6], color: a[7] }); return true;
    case 'GameFrame_drawCloseUpImage': {
      // One transcription shared with the event close-up (@0x50b64).
      const [x, y] = a;
      ops.push(...describeRoP3CloseUpImage(x, y));
      return true;
    }
    case 'pageText': {
      const [x, y, w, , , lines, step, pos, max, sbX, sbY, sbH, , tok] = a;
      ops.push({ kind: 'nbpage', text: T(tok), x, y, w, color: state.pen, anchor: 0, from: pos * step, lines, split: nativeLines(tok, w) });
      if (max > 0) ops.push(...describeRoP3ScrollBar({ x: sbX, y: sbY, count: max + 1, index: pos + 1, h: sbH }));
      return true;
    }
    default: return false;
  }
}

/* Map a native call list onto painter ops. `ctx`:
 *   text(token) -> string            (the token resolver)
 *   paper(arg) -> ops[]              (GameMenu_drawPaper: the paper machine)
 *   bg() -> ops[]                    (GameMenu_drawBg, out of game)
 *   popupText() -> string            (MenuFrame_drawPopupOnlyMsgY's message)
 *   subTitle(text, x) -> ops[]       (MainMenu_drawSubTitle)
 *   released [holder…]             (released / never-loaded holders: their draws are no-ops)
 *   lcd {W, H, CX, CY}
 * Map_drawMap is the host's room repaint and maps to nothing. */
export function rop3NotebookOps(/** @type {any} */ calls, /** @type {any} */ ctx) {
  const /** @type {any} */ ops = [];
  const /** @type {any} */ state = { pen: 0xffffff, fg: 0 };
  const T = (/** @type {any} */ tok) => (typeof tok === 'string' ? ctx.text(tok) ?? '' : '');
  // the native line spans of a catalog string (rop3NativeWrap), decoded
  // line by line; null -> the painter's own wrap (bank / sprintk text).
  const nativeLines = (/** @type {any} */ tok, /** @type {any} */ w) => {
    const raw = ctx.cat ? rop3CatalogTextBytes(ctx.cat, tok) : null;
    if (!raw) return null;
    return rop3NativeWrap(raw, w).spans.map((/** @type {any} */ [p, k]) => rop3DecodeCp949(raw.bytes.subarray(p, p + k)));
  };
  for (const c of calls) {
    if (c && typeof c === 'object' && !Array.isArray(c)) {
      ops.push(c);
      continue;
    }
    const [name, ...a] = c;
    const /** @type {any} */ entry = { name, a, ops, state, ctx, T, nativeLines };
    if (notebookOpsBackground(entry) || notebookOpsText(entry) || notebookOpsEffects(entry) || notebookOpsMisc(entry)) continue;
    throw new Error();
  }
  return ops;
}

/** GM_DrawEffect mode 4 (V-mirror) / angle 180 (H+V): the MenuFrame_DrawPopupY quads. */
function paintNotebookGbmTurn(/** @type {any} */ target, /** @type {any} */ op, /** @type {any} */ art) {
  const img = art?.gbm?.[op.record]?.[op.child];
  if (!img) throw new Error(`rop3 notebook: ${op.record} child ${op.child} missing (fail closed)`);
  const [l, t] = rop3DmAnchorTopLeft(op.x, op.y, img.width, img.height, op.anchor);
  const flipH = op.flip === 8 || op.angle === 180;
  const flipV = op.flip === 4 || op.angle === 180;
  if (hasFbBlit(target)) {
    blitRop3Image(target, img, l, t, { flipH, flipV });
  } else {
    const sx = flipH ? -1 : 1;
    const sy = flipV ? -1 : 1;
    target.save?.();
    target.translate?.(l + (sx < 0 ? img.width : 0), t + (sy < 0 ? img.height : 0));
    target.scale?.(sx, sy);
    target.drawImage(img, 0, 0);
    target.restore?.();
  }
  return { kind: 'gbmTurn', child: op.child, x: l, y: t, flip: op.flip, angle: op.angle };
}

/** Paint notebook ops: the leaf-only kinds here, the rest through the shared
 *  painter (sprites, gbm, fills, borders, HF text). */
export function paintRoP3NotebookOps(/** @type {any} */ target, /** @type {any} */ ops, /** @type {any} */ art) {
  const /** @type {any} */ audit = [];
  let /** @type {any} */ batch = [];
  const flush = () => {
    if (batch.length) audit.push(...paintRoP3MainMenuNative(target, { kind: 'rop3-notebook', draws: batch }, art).audit);
    batch = [];
  };
  for (const op of ops) {
    if (op.kind === 'borderBlend') {
      flush();
      rop3ConstantDrawBorderRectBlending(target, op.x, op.y, op.w, op.h, op.t, op.color, op.mode);
      audit.push({ kind: 'borderBlend', x: op.x, y: op.y });
    } else if (op.kind === 'drawRect') { flush(); dmDrawRectRGB(target, op.x, op.y, op.w, op.h, op.color); audit.push({ kind: 'drawRect', x: op.x, y: op.y });
    } else if (op.kind === 'dot') {
      // DM_FillRoundRectRGB @0x3e7b0 (alpha 100 -> the plain 565 store arm):
      // the exact pixel set of rop3RoundRectPixels.
      flush();
      if (op.alpha !== 100) throw new Error(`rop3 notebook dot: alpha ${op.alpha} (only the opaque arm is used/ported; fail closed)`);
      const px = rop3RoundRectPixels(op.x, op.y, op.w, op.h, op.r).map((/** @type {any} */ [x, y]) => ({ kind: 'rect', x, y, w: 1, h: 1, color: op.color }));
      audit.push(...paintRoP3MainMenuNative(target, { kind: 'rop3-notebook', draws: px }, art).audit);
    } else if (op.kind === 'gbmTurn') {
      flush();
      audit.push(paintNotebookGbmTurn(target, op, art));
    } else if (op.kind === 'nbpage') {
      flush();
      paintNbPage(target, op, art?.font ?? null);
      audit.push({ kind: 'nbpage', x: op.x, y: op.y, anchor: op.anchor });
    } else {
      batch.push(op);
    }
  }
  flush();
  return audit;
}

/**
 * @param {any} target
 * @param {any} font
 * @param {any} line
 * @param {any} ol
 * @param {any} x
 * @param {any} y
 * @returns {any}
 */
function paintNbPageOutlineLine(target, font, line, ol, x, y) {
  for (let k = 0; k < line.items.length; k += 1) {
    const oit = ol.items[k];
    if (oit) {
      const /** @type {any} */ one = { ...ol, items: [oit], lineIndex: 0 };
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) font.drawPage(target, font.font, { lines: [one] }, x + dx, y + dy, {});
    }
    font.drawPage(target, font.font, { lines: [{ ...line, items: [line.items[k]], lineIndex: 0 }] }, x, y, {});
  }
}

/* HF_DrawItemTextAnchorH2 @0x670c8 page: wrapped at w, lines HEIGHT_HAN+5
 *  apart; anchor 1 centres each line on x, 2 right-aligns, else left. */
function paintNbPage(/** @type {any} */ target, /** @type {any} */ op, /** @type {any} */ font) {
  if (!op.text) return;
  if (!font?.font || typeof font.layout !== 'function') throw new Error('rop3 notebook page: font missing (fail closed)');
  const css = rop3Css565(op.color);
  const lay = (/** @type {any} */ text, /** @type {any} */ width, /** @type {any} */ color) => (font.layout(String(text), { font: font.font, width, maxLines: 999, defaultColor: color })?.pages ?? []).flatMap((/** @type {any} */ p) => p.lines ?? []);
  // native spans (op.split): each line laid out unwrapped; a CTT colour
  // escape carries into the following lines (one HF draw call).
  const carry = (/** @type {any} */ lines) => {
    let esc = '';
    return lines.map((/** @type {any} */ t) => {
      const body = esc + String(t).replace(/;$/, '');
      for (const ch of String(t)) if (ROPE3_COLOR[ch]) esc = ch;
      return body;
    });
  };
  const all = Array.isArray(op.split)
    ? carry(op.split).map((/** @type {any} */ t) => lay(t, 0x7fff, css)[0] ?? { items: [], width: 0 })
    : lay(op.text, op.w, css);
  const from = Number.isInteger(op.from) ? op.from : 0;
  const lines = all.slice(from, Number.isInteger(op.lines) ? from + op.lines : undefined);
  const ocss = Number.isInteger(op.outline) ? rop3Css565(op.outline) : null;
  const olines = ocss ? (Array.isArray(op.split)
    ? carry(op.split).map((/** @type {any} */ t) => lay(t, 0x7fff, ocss)[0] ?? { items: [], width: 0 })
    : lay(op.text, op.w, ocss)).slice(from, from + lines.length) : [];
  lines.forEach((/** @type {any} */ line, /** @type {any} */ i) => {
    // HF_DrawTextAnchorH2 @0x670c8 recomputes HF_GetWidth2 at every line (1 + pen sum,
    // @0x68154..@0x68170 / @0x68904..@0x68928) and subtracts width>>1 (anchor 1) or
    // width (anchor 2, @0x67a20 / @0x67ccc).
    // HF_GetWidth2 @0x62e3c bounds the measurement by op.w; an advance that
    // exceeds the bound returns the prior width (@0x62ea4 -> @0x62f24).
    const w = rop3HfLineWidth(line, op.w);
    const x = op.anchor === 1 ? op.x - (w >> 1) : op.anchor === 2 ? op.x - w : op.x;
    const y = op.y + i * (ROP3_HEIGHT_HAN + 5);
    if (olines[i]) {
      // HF_DrawItemTextOutlineH2 @0x66270 -> HF_DrawTextOutlineH2 @0x6522c:
      // each glyph's outline completes before its fill, so a later glyph's
      // outline overwrites the previous glyph's edge ink (S09-10).
      paintNbPageOutlineLine(target, font, line, olines[i], x, y);
      return;
    }
    font.drawPage(target, font.font, { lines: [{ ...line, lineIndex: 0 }] }, x, y, {});
  });
}

export { rop3DmAnchorTopLeft };
