// @ts-check
/* GAME-PACK 3 (RoP3) START MENU — the StartMenu list (5 rows) plus the
 *  Continue / Restart / RestartQ / GameInit confirm flow. Unlike the main menu,
 *  the StartMenu's row rects ARE from the td/ bank (td/T_D_MM page 4, acts
 *  15001..15005) — proven by StartMenu_OnMsgOpen @0x8efd4 (stuSetPage 4) and the
 *  decoded page. Rows: 처음부터 / 불러오기 / 컬렉션 리스트 / 아이템 구매 / 게임
 *  초기화 (t/T_MAINM 1..5).
 *
 *  CURSOR MODEL (StartMenuCommon_checkTouchPoint @0x8c268): the same tap rule
 *  as the main menu — a tap on a non-cursor row moves the cursor, a tap on the
 *  cursor row resolves (key -5). The confirms below (Restart / Continue /
 *  GameInit) each use the Yes/No CURSOR popup (ui/rop3/popup.js).
 *
 *  PB-N1: row 3 (아이템 구매 -> CashMain) is IMPLEMENTED (./frontmenu.js):
 *  activation OPENS CashMain(1) (StartMenu_select @0x8edac). The host phase
 *  that renders it lands in SB-19. Every confirm's cancel path returns to
 *  StartMenu.
 */

import { ACT_BASE } from '../../domain/data/touch-layout.js';
import {
  ROP3_KEYS, isOkKey, isCancelKey, shiftCodeForUpDownKey, cursorTapOutcome,
} from '../ui/frames.js';
import { setMenu, keyUpDownRow, setSel } from '../ui/menu.js';

/** StartMenu rows (t/T_MAINM 1..5) and their td/T_D_MM page-4 acts. */
export const /** @type {any} */ ROP3_STARTMENU_ROWS = Object.freeze([
  { row: 0, textId: 1, act: 15001, target: 'new-game' }, // 처음부터
  { row: 1, textId: 2, act: 15002, target: 'continue' }, // 불러오기
  { row: 2, textId: 3, act: 15003, target: 'collection' }, // 컬렉션 리스트
  { row: 3, textId: 4, act: 15004, target: 'cash' }, // 아이템 구매 (CashMain)
  { row: 4, textId: 5, act: 15005, target: 'gameinit' }, // 게임 초기화
]);
/** PB-N1: empty — CashMain is implemented. Kept (frozen) for plan-shape/export stability. */
export const /** @type {any} */ ROP3_STARTMENU_EXCLUDED = Object.freeze({});

/** Confirm bodies (t/T_MAINM). */
export const /** @type {any} */ ROP3_STARTMENU_BODIES = Object.freeze({
  restart: 6, // '게임을 처음부터 시작합니다.;(컬렉션 리스트 유지)'
  continue: 7, // '저장한 데이터를 불러옵니다.;로드하시겠습니까?'
  gameinit: 8, // '저장 데이터와 컬렉션을 모두;초기화하고 새로 시작합니다.'
  gameinitResult: 9, // '데이터가 초기화되었습니다.'
  restartQ: 0xb, // the 'first map is auto-saved' warning (RestartMenu -> RestartQ)
});

/** Legacy offline notice (PB-N1: the cash row opens; kept for export stability). */
export const /** @type {any} */ ROP3_STARTMENU_EXCLUDED_NOTICE = Object.freeze({
  bank: 0, width: 0x50, text: '오프라인 빌드에서는 사용할 수 없습니다',
});

function require(/** @type {any} */ cond, /** @type {any} */ msg) { if (!cond) throw new Error(`rop3 startmenu: ${msg}`); }

/** Build the StartMenu menu + attach the td page 4 for hit rects. The page-4
 *  zones drive the tap geometry; the acts 15001..15005 map to rows 0..4. */
export function createStartMenu() {
  return { menu: setMenu({ count: 5, cols: 1, perPage: 5 }), playEff: null };
}

/* act -> row for page 4's list rows (15001..15005 -> 0..4). act 15000 zones on
 *  this page are the three back zones — StartMenu_checkTouchPoint sends them as key -16 (@0x8eba4); see startMenuCheckTouch. */
export function rowFromStartAct(/** @type {any} */ act) {
  if (act < ACT_BASE + 1 || act > ACT_BASE + 5) return -1;
  return act - (ACT_BASE + 1);
}

/** Resolve a StartMenu tap given the td/T_D_MM page-4 act code (from stu
 *  getActCode). CURSOR MODEL: move on a non-cursor row, activate on the cursor
 *  row. Returns { outcome, row, key }. */
export function startMenuCheckTouch(/** @type {any} */ state, /** @type {any} */ act) {
  // StartMenu_checkTouchPoint @0x8eb14: act 15000 (three zones) -> MainFrame_KeyPressed(-16) @0x8eba4/@0x8eba8.
  if (act === ACT_BASE) return { outcome: 'cancel', row: -1, key: ROP3_KEYS.CANCEL };
  const row = rowFromStartAct(act);
  const r = cursorTapOutcome(row, state.menu.curSel);
  if (r.outcome === 'none') return { outcome: 'none', row: -1, key: null };
  if (r.outcome === 'move') {
    setSel(state.menu, row);
    state.playEff = { id: 0, sub: 0 }; // SM_PlayEff(0, 0) @0x8eb74-@0x8eb7c, then strh @0x8eb88 + changeCMCursorEff(0,0) @0x8eb8c
    return { outcome: 'move', row, key: null };
  }
  return { outcome: 'activate', row, key: ROP3_KEYS.OK };
}

/* StartMenu_select @0x8ed88 (row 0..4 -> target). Row 0 has the save branch;
 *  row 3 OPENS CashMain(1) @0x8edac. Returns one of:
 *   { op:'new-game-direct' }  row 0, no save -> GameData_loadDataType + LoadFrame_setLoadWhat(3)
 *   { op:'confirm', confirm:'restart' } row 0 with an existing save -> RestartMenu_OnMsgOpen(1)
 *   { op:'confirm', confirm:'continue' } row 1
 *   { op:'open', target:'collection' } row 2 (CollMain)
 *   { op:'open', target:'cash', full:1 } row 3 (CashMain)
 *   { op:'confirm', confirm:'gameinit' } row 4 */
export function startMenuActivate(/** @type {any} */ state, /** @type {any} */ { hasSave = false } = {}) {
  const row = ROP3_STARTMENU_ROWS[state.menu.curSel];
  require(!!row, `bad curSel ${state.menu.curSel}`);
  if (row.target === 'cash') return { op: 'open', target: 'cash', full: 1 };
  if (row.target === 'new-game') {
    // GameData_isExistDGData() || GameData_isExistKGData() -> RestartMenu confirm; else straight in.
    if (hasSave) return { op: 'confirm', confirm: 'restart', bodyId: ROP3_STARTMENU_BODIES.restart };
    return { op: 'new-game-direct', loadWhat: 3 }; // GameData_loadDataType + LoadFrame_setLoadWhat(3)
  }
  if (row.target === 'continue') return { op: 'confirm', confirm: 'continue', bodyId: ROP3_STARTMENU_BODIES.continue };
  if (row.target === 'collection') return { op: 'open', target: 'collection' };
  if (row.target === 'gameinit') return { op: 'confirm', confirm: 'gameinit', bodyId: ROP3_STARTMENU_BODIES.gameinit };
  return { op: 'none' };
}

/** StartMenu_KeyPressed: -16 -> cancel (back to main menu), -5/0x35 -> activate,
 *  UP/DOWN -> keyUpDownRow. */
export function startMenuKeyPressed(/** @type {any} */ state, /** @type {any} */ key, /** @type {any} */ opts = {}) {
  if (isCancelKey(key)) return { verdict: 'cancel', target: 'mainmenu' };
  if (isOkKey(key)) {
    const act = startMenuActivate(state, opts);
    return act.op === 'refuse' ? { verdict: 'refuse', ...act } : { verdict: 'activate', ...act };
  }
  const code = shiftCodeForUpDownKey(key);
  if (code !== null) { keyUpDownRow(state.menu, key); return { verdict: 'move', sel: state.menu.curSel }; }
  return { verdict: 'unhandled' };
}

/* ---- confirm resolution (Yes/No cursor result -> host op), td page 5/6/8 ---- */
/** RestartMenu / ContinueMenu / GameInit each confirm with the Yes/No cursor.
 *  On 예 (choice 0) the host performs the action; on 아니오 / cancel it returns
 *  to StartMenu (StartMenu_OnMsgOpen). `confirm` names which body. Returns a
 *  plain verb object; every cancel path -> { verdict:'back', to:'startmenu' }. */
export function resolveConfirm(/** @type {any} */ confirm, /** @type {any} */ choice) {
  if (choice === 'cancel' || choice === 1) return { verdict: 'back', to: 'startmenu' }; // 아니오 / cancel
  switch (confirm) {
    case 'restart': return { verdict: 'do', op: 'restart-load', loadWhat: 3, bodyId: ROP3_STARTMENU_BODIES.restart };
    case 'continue': return { verdict: 'do', op: 'continue-load' };
    case 'gameinit': return { verdict: 'do', op: 'gameinit', resultBodyId: ROP3_STARTMENU_BODIES.gameinitResult };
    default: return { verdict: 'do', op: confirm };
  }
}

/** RestartMenu_KeyPressed additionally opens RestartQ (page 6, the auto-save
 *  warning body). The yes-path chain: Restart -> RestartQ -> load. */
export function restartNeedsQueue(/** @type {any} */ confirm) { return confirm === 'restart'; }

/** Draw plan. Row rects come from the DECODED td/T_D_MM page 4 zones (acts
 *  15001..15005), so a host that swaps the bank sees the geometry move too. */
export function describeRoP3StartMenuDraw(/** @type {any} */ page4, /** @type {any} */ { labels = [], sel = 0 } = {}) {
  require(page4 && Array.isArray(page4.zones), 'start menu needs a decoded td page 4');
  const /** @type {any} */ draws = [{ kind: 'menu-bg' }];
  for (const row of ROP3_STARTMENU_ROWS) {
    const z = page4.zones.find((/** @type {any} */ zn) => zn.act === row.act);
    require(!!z, `td/T_D_MM page 4 has no act ${row.act} (row ${row.row})`);
    draws.push({
      kind: 'sm-row', row: row.row, selected: row.row === sel,
      x: z.absX1, y: z.absY1, w: z.absX2 - z.absX1, h: z.absY2 - z.absY1,
      textId: row.textId, label: labels[row.row] ?? null,
      excluded: !!ROP3_STARTMENU_EXCLUDED[row.target],
    });
  }
  return { kind: 'rop3-start-menu', sel, draws };
}

/* ===================== native StartMenu_Render @0x8ebb8 ===================== */
// Rows are t/T_MAINM 1..5 HF text on the settled paper — never boxes.
export const /** @type {any} */ ROP3_STARTMENU_NATIVE = Object.freeze({
  rowY0: -0x19, rowStride: 0x18,           // y = CY-0x19 @0x8ec08, += 0x18 @0x8eca4
  dim: 0x5f5b54,                           // HF_SetColor @0x8ec60/@0x8ec68 (unselected)
  sel: 0xffffff, outline: 0x4d4942,        // mvn r0,#0xff000000 @0x8ecb8; outline lit @0x8ecc4
  cmEff: Object.freeze({ dx: -0x22, dy: -12, flags: 0x12 }), // MenuFrame_drawCMEff @0x8ed48 (CX-0x22 @0x8ec0c, y-12 @0x8ecf0)
  titleDx: -0x6e, titleDy: -0x50,          // MainMenu_drawTitle @0x6fe70 (anchor 9)
  paperOpen: 0x0f, paperReady: 0x11,       // StartMenu_OnMsgOpen @0x8f058 / Render gate @0x8ebd8
});

/* One StartMenu_Render frame.
 *   1. GameMenu_drawDefaultBg @0x56a3c (_bInGame 0): the title backdrop
 *      (GameMenu_drawBg: black, SPR_TITLE action 6, Title_drawUDGra, cell+1 on
 *      even MainFrame frames), GameMenu_drawPaper(1) @0x55118 (s/SPR_GM_P_T,
 *      y = CY-12, letterboxes, settle chain), changeGmUiFrm (inert out of game).
 *   2. Only when the paper motion is 0x11 (@0x8ebd8): MainMenu_drawTitle
 *      (Gbm _cMMImage order[mainSel]+4 at (CX-0x6e, CY-0x50), anchor 9) and the
 *      five rows: unselected HF_DrawTextAnchorH colour 0x5f5b54 centred;
 *      selected HF_DrawTextOutline white / 0x4d4942 centred, then
 *      MenuFrame_drawCMEff(_SprCMEff = s/SPR_CM_EFF, slot 0, CX-0x22, y-12,
 *      0x12): SP_drawSprite with _cEffSprMot[0] = {action, cell}; the cell
 *      HOLDS on the last frame (@0x78b24 `cmp max,cell / addgt`).
 * `st` = { curSel, mainSel, bgCell, frame, paper (createPaperMachine), cm:
 * { action, cell } }; `maxFrame(key, action)`; labels[5] from t/T_MAINM. */
export function describeRoP3StartMenuNative(/** @type {any} */ st, /** @type {any} */ maxFrame, /** @type {any} */ labels = [], /** @type {any} */ lcd = { W: 240, H: 400, CX: 120, CY: 200 }) {
  const { W, H, CX, CY } = lcd;
  const N = ROP3_STARTMENU_NATIVE;
  const clamp = (/** @type {any} */ cell, /** @type {any} */ max) => ((cell << 24 >> 24) < 0 || (cell << 24 >> 24) > (max << 24 >> 24) ? 0 : cell);
  const /** @type {any} */ draws = [];
  const bgDrawn = clamp(st.bgCell, maxFrame('TITLE', 6));
  draws.push({ kind: 'clear', x: 0, y: 0, w: W, h: H, color: '#000000' });
  draws.push({ kind: 'sprite', sprite: 'TITLE', action: 6, dir: 0, cell: bgDrawn, x: CX, y: CY, flags: 0x12 });
  draws.push({ kind: 'udgra' });
  const paper = st.paper.drawPaper(1, (/** @type {any} */ mot) => maxFrame('GMP', mot));
  for (const op of paper.ops) {
    if (op.kind === 'sprite') draws.push({ ...op, sprite: 'GMP' });
    else draws.push({ kind: 'clear', x: op.x, y: op.y, w: op.w, h: op.h, color: op.rgb });
  }
  const /** @type {any} */ next = { ...st, bgCell: (bgDrawn + ((st.frame & 1) === 0 ? 1 : 0)) & 0xff, cm: { ...st.cm } };
  if (st.paper.paperMot === N.paperReady) {
    draws.push({ kind: 'gbm', record: 'i/MGR_MM', child: [0, 1, 2, 3, 4][st.mainSel] + 4, x: CX + N.titleDx, y: CY + N.titleDy, anchor: 9 });
    for (let i = 0; i < 5; i += 1) {
      const y = CY + N.rowY0 + N.rowStride * i;
      const text = labels[i] ?? '';
      if (i !== st.curSel) {
        draws.push({ kind: 'hftext', text, x: CX, y, color: N.dim, anchor: 1 });
      } else {
        draws.push({ kind: 'hftext', text, x: CX, y, color: N.sel, outline: N.outline, anchor: 1 });
        const max = maxFrame('CMEFF', st.cm.action);
        const drawn = clamp(st.cm.cell, max);
        draws.push({ kind: 'sprite', sprite: 'CMEFF', action: st.cm.action, dir: 0, cell: drawn, x: CX + N.cmEff.dx, y: y + N.cmEff.dy, flags: N.cmEff.flags });
        next.cm.cell = (max << 24 >> 24) > (drawn << 24 >> 24) ? drawn + 1 : drawn;
      }
    }
  }
  return { kind: 'rop3-start-menu-native', draws, next, paperEvents: paper.events };
}

/* StartMenu_KeyPressed @0x8ee40: every key is ignored while the paper moves
 *  (GameMenu_isMovingPaperMot != 0); touches are only scanned from Render
 *  after the 0x11 gate (@0x8ebd8 -> @0x8ed68). */
export function rop3StartMenuInputOpen(/** @type {any} */ paperMot) {
  return paperMot === ROP3_STARTMENU_NATIVE.paperReady;
}

/* Native QuitMenu parameters: QuitMenu_Render @0x6f8fc, prompt literal @0xa0280. */
export const /** @type {any} */ ROP3_QUITMENU_NATIVE = Object.freeze({
  paperReady: 0x11,
  subTitle: 0x332f28, // MainMenu_drawSubTitle HF color @0x6ebcc
  dim: 0x4d4942,      // QuitMenu_Render dim answer @0x6fb94
  sel: 0xffffff,      // QuitMenu_Render sel answer MVN #0xff000000 @0x6fa24/@0x6fb34
  outline: 0x494949,  // QuitMenu_Render sel outline @0x6fb9c
  prompt: '종료하시겠습니까?', // ELF rodata @0xa0280
  yesX: 120 - 0x37,   // CX - 0x37 = 65
  noX: 120 + 0x29,    // CX + 0x29 = 161
  rowY: 200 + 0x40,   // CY + 0x40 = 264
  cmEff: Object.freeze({ dx: -0x1b, dy: -6, flags: 0x12 }), // selX - 0x1b, y - 6
});

/* QuitMenu_Render @0x6f8fc: GameMenu_drawDefaultBg @0x56a3c (animated TITLE
 *  sprite, udgra, GMP paper), MainMenu_drawSubTitle("- 게임종료") @0x6eb4c,
 *  then paper gate 0x11: prompt @0xa0280 (wrap 0xaa), dim unselected and
 *  outlined white selected answer, and CMEff cursor. */
export function describeRoP3QuitMenuNative(/** @type {any} */ st, /** @type {any} */ maxFrame, /** @type {any} */ { prompt = ROP3_QUITMENU_NATIVE.prompt, yes = '예', no = '아니오' } = {}, /** @type {any} */ lcd = { W: 240, H: 400, CX: 120, CY: 200 }) {
  const { W, H, CX, CY } = lcd;
  const N = ROP3_QUITMENU_NATIVE;
  const clamp = (/** @type {any} */ cell, /** @type {any} */ max) => ((cell << 24 >> 24) < 0 || (cell << 24 >> 24) > (max << 24 >> 24) ? 0 : cell);
  const /** @type {any} */ draws = [];
  const bgDrawn = clamp(st.bgCell, maxFrame('TITLE', 6));
  draws.push({ kind: 'clear', x: 0, y: 0, w: W, h: H, color: '#000000' });
  draws.push({ kind: 'sprite', sprite: 'TITLE', action: 6, dir: 0, cell: bgDrawn, x: CX, y: CY, flags: 0x12 });
  draws.push({ kind: 'udgra' });
  const paper = st.paper.drawPaper(1, (/** @type {any} */ mot) => maxFrame('GMP', mot));
  for (const op of paper.ops) {
    if (op.kind === 'sprite') draws.push({ ...op, sprite: 'GMP' });
    else draws.push({ kind: 'clear', x: op.x, y: op.y, w: op.w, h: op.h, color: op.rgb });
  }
  const /** @type {any} */ next = { ...st, bgCell: (bgDrawn + ((st.frame & 1) === 0 ? 1 : 0)) & 0xff, cm: { ...st.cm } };
  draws.push({ kind: 'hftext', text: '- 게임종료', x: CX - 0x57, y: CY - 0x44, color: N.subTitle, anchor: 0 });
  if (st.paper.paperMot === N.paperReady) {
    draws.push({ kind: 'hfpage', text: prompt, x: CX - 7, y: CY + 6, w: 0xaa, from: 0, lines: 99, color: N.dim, anchor: 1 });
    const yesSel = (st.yesNoSel ?? 0) !== 0;
    const yesX = CX - 0x37;
    const noX = CX + 0x29;
    const optY = CY + 0x40;
    const selX = yesSel ? yesX : noX;
    if (yesSel) {
      draws.push({ kind: 'hftext', text: no, x: noX, y: optY, color: N.dim, anchor: 1 });
      draws.push({ kind: 'hftext', text: yes, x: yesX, y: optY, color: N.sel, outline: N.outline, anchor: 1 });
    } else {
      draws.push({ kind: 'hftext', text: yes, x: yesX, y: optY, color: N.dim, anchor: 1 });
      draws.push({ kind: 'hftext', text: no, x: noX, y: optY, color: N.sel, outline: N.outline, anchor: 1 });
    }
    const max = maxFrame('CMEFF', st.cm.action);
    const drawn = clamp(st.cm.cell, max);
    draws.push({ kind: 'sprite', sprite: 'CMEFF', action: st.cm.action, dir: 0, cell: drawn, x: selX + N.cmEff.dx, y: optY + N.cmEff.dy, flags: N.cmEff.flags });
    next.cm.cell = (max << 24 >> 24) > (drawn << 24 >> 24) ? drawn + 1 : drawn;
  }
  return { kind: 'rop3-quit-menu-native', draws, next, paperEvents: paper.events };
}

