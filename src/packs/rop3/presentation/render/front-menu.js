// @ts-check
/* GAME-PACK 3 (RoP3) FRONT-MENU NETWORK-ADJACENT SURFACES — InqueryMenu
 *  (notice), CommMenu (community hub), CashMain (item purchase), RankMain
 *  (ranking select), SurveyMain (survey consent) and SurveyQ (the questionnaire).
 *
 *  Native map (guest3.arm32, all re-read for PB-N1):
 *    InqueryMenu  open/key/touch/render @0x6f804/0x71550/0x6f474/0x709fc, page 0x1a
 *    CommMenu     open/select/key/touch/render @0x70198/0x70044/0x714b0/0x7049c/0x70824, page 0x2c
 *    CashMain     open/key/touch/render @0x6fbe4/0x7025c/0x6f4f8/0x6ff1c + drawCashMain @0x6ebd4, page 0x20
 *    RankMain     open/select/key/touch/render @0x6ff94/0x6f898/0x70328/0x70394/0x705a4, page 0x2c
 *    SurveyMain   open/key/touch/render @0x700bc/0x7138c/0x6f59c/0x6fd14, page 0x25
 *    SurveyQ      open/key/touch/render @0x809d4/0x828e4/0x80158/0x82978, page 0x27 + attach 0x28
 *  Text banks (via Text_loadText call sites): 5=t/T_MAINM, 6=t/T_SKL,
 *  8=t/T_NET, 9=t/T_SURVEY, 10=t/T_CASH (see ROP3_TEXT_BANKS).
 *
 *  Verdict vocab (executed by createRoP3FrontAdapter, SB-19):
 *    { verdict:'open', target, full } — target in mainmenu/startmenu/inquiry/
 *      comm/cash/rankmain/surveymain/surveyq; full = native OnMsgOpen arg.
 *    { verdict:'net', conn, state:[a,b], connect } — NetMenu_setConnType(conn) +
 *      NetMenu_changeNetState(a,b) (+ Network_Connect(connect) when not null).
 *    { verdict:'move', row } / { verdict:'unhandled' } — key outcomes.
 *    { verdict:'answer', row } — SurveyQ state-0 OK locks the answer.
 *    { outcome:'none'|'move'|'activate'|'cancel', row?, key? } — touch outcomes;
 *      'cancel' carries key:-16 for the host to feed back into the key path.
 *  Draw plans use the mainmenu.js { kind } op dialect and are paintable by
 *  paintRoP3MainMenuNative; every text op also carries bank/id for audit.
 */

import { ROP3_SCREEN } from '../../domain/data/touch-layout.js';
import { isOkKey, isCancelKey, cursorTapOutcome } from '../ui/frames.js';
import { setMenu, keyUpDownRow, setSel } from '../ui/menu.js';
import { createPaperMachine } from './menu.js';
import { applyRoP3Patch } from '../../domain/patches/policy.js';

const s8 = (/** @type {any} */ v) => ((v << 24 >> 24) | 0);
const clampCell = (/** @type {any} */ cell, /** @type {any} */ max) => (s8(cell) < 0 || s8(cell) > s8(max) ? 0 : cell);
/** ROP3_SCREEN carries W/H only; centres derive like the main menu does. */
function xy(/** @type {any} */ lcd) {
  const W = lcd.W; const H = lcd.H;
  return { W, H, CX: W >> 1, CY: H >> 1 };
}

/* Shared HF row palette (StartMenu_Render @0x8ebb8 = CommMenu @0x70824). */
export const ROP3_FRONT_ROW = Object.freeze({
  dim: 0x5f5b54, // HF_SetColor unselected @0x8ec60 / @0x708cc (literal @0x709f4)
  sel: 0xffffff, // mvn r0,#0xff000000 @0x8ecb8 / @0x70930
  outline: 0x4d4942, // outline literal @0x8ecc4 / @0x709f8
  cmEff: Object.freeze({ dx: -0x22, dy: -12, flags: 0x12 }), // MenuFrame_drawCMEff
  descFill: 0xdfdfdf, // DM_FillRectBlendingRGB color @0x6f0b8 / @0x70818
  descText: 0x332f28, // desc/subtitle HF color @0x6f0bc / @0x7081c
  bodyText: 0x37322a, // notice/YesNo-body HF color @0x70af8 / @0x6f290
  titleDx: -0x6e, titleDy: -0x50, // MainMenu_drawTitle/drawSurveyTitle (anchor 9)
});

/* changeCMCursorEff @0x77258: sets the slot action and resets the cell. */
function cmSet(/** @type {any} */ cm, /** @type {any} */ action) { cm.action = s8(action); cm.cell = 0; }

/** Fresh out-of-game background frame state (GameMenu_drawBg, no paper). */
function bgInit() { return { bgCell: 0, frame: 0 }; }

/* ============================ InqueryMenu ============================ */
/* InqueryMenu_OnMsgOpen @0x6f804: paper full=0xf/reopen=0x11, CMEff(0,1), NO
 *  setMenu (static notice, no cursor), stu page 0x1a. */
export const ROP3_INQUERY = Object.freeze({
  page: 0x1a,
  bank: 5, id: 0, // Text_getText(5, 0) @0x70a30 (t/T_MAINM notice)
  fmt: '%s;;%s', // MC_knlSprintk fmt @0xa02a8
  // "%s;;%s" @0xa02a8 over the C-string @0x9fc28 (literal @0x70af0 = 0xffff9328 + GOT 0xa6900) = "v.1.0.2" — PB-N1 read 0x9fbc28.
  head: 'v.1.0.2',
  paperOpen: 0x0f, paperReady: 0x11,
  body: Object.freeze({ dy: -0x17, wSub: 0x14 }), // y=CY-0x17 @0x70a84, w=[lcd,0x4c]-0x14 (W-20)
});

export function createInqueryMenu() {
  return { paper: createPaperMachine({ inGame: () => false }), cm: { action: 0, cell: 0 }, ...bgInit() };
}

export function openInqueryMenu(/** @type {any} */ st, /** @type {any} */ full) {
  st.paper.changePaperState(full ? ROP3_INQUERY.paperOpen : ROP3_INQUERY.paperReady);
  cmSet(st.cm, 1); // MenuFrame_changeCMCursorEff(0, 1) @0x6f80c
  return st;
}

/* InqueryMenu_KeyPressed @0x71550: ONLY -16 (MainMenu(0)); all else ignored. */
export function inqueryMenuKeyPressed(/** @type {any} */ st, /** @type {any} */ key) {
  if (s8(key) === -16) return { verdict: 'open', target: 'mainmenu', full: 0 };
  return { verdict: 'unhandled' };
}

/* InqueryMenu_checkTouchPoint @0x6f474: act 15000 -> key -16; the page-26
 *  act-15001 zone (72,269)-(169,305) is IGNORED (fallthrough return). */
export function inqueryMenuCheckTouchByAct(/** @type {any} */ st, /** @type {any} */ act) {
  if (act === 15000) return { outcome: 'cancel', key: -16 };
  return { outcome: 'none' };
}

export function rop3InqueryInputOpen(/** @type {any} */ paperMot) { return paperMot === ROP3_INQUERY.paperReady; }

/* InqueryMenu_Render @0x709fc: bg + MainMenu_drawTitle + centered notice body
 *  behind the 0x11 gate. `data` = { mainSel, notice } (notice = staged
 *  t/T_MAINM 0). Touch scan (stuExistActCode, then isTouchState) is host-owned. */
export function describeRoP3Inquery(/** @type {any} */ st, /** @type {any} */ data, /** @type {any} */ maxFrame, /** @type {any} */ lcd = ROP3_SCREEN) {
  const { W, H, CX, CY } = xy(lcd);
  const N = ROP3_INQUERY;
  const R = ROP3_FRONT_ROW;
  /** @type {any[]} */ const draws = [];
  const bgDrawn = clampCell(st.bgCell, maxFrame('TITLE', 6));
  draws.push({ kind: 'clear', x: 0, y: 0, w: W, h: H, color: '#000000' });
  draws.push({ kind: 'sprite', sprite: 'TITLE', action: 6, dir: 0, cell: bgDrawn, x: CX, y: CY, flags: 0x12 });
  draws.push({ kind: 'udgra' });
  const paper = st.paper.drawPaper(1, (/** @type {any} */ mot) => maxFrame('GMP', mot));
  for (const op of paper.ops) {
    if (op.kind === 'sprite') draws.push({ ...op, sprite: 'GMP' });
    else draws.push({ kind: 'clear', x: op.x, y: op.y, w: op.w, h: op.h, color: op.rgb });
  }
  const next = { ...st, bgCell: (bgDrawn + ((st.frame & 1) === 0 ? 1 : 0)) & 0xff };
  if (st.paper.paperMot === N.paperReady) {
    draws.push({ kind: 'gbm', record: 'i/MGR_MM', child: [0, 1, 2, 3, 4][data.mainSel] + 4, x: CX + R.titleDx, y: CY + R.titleDy, anchor: 9 });
    draws.push({ kind: 'nbpage', bank: N.bank, id: N.id, text: `${N.head};;${data.notice}`, x: CX, y: CY + N.body.dy, w: W - N.body.wSub, color: R.bodyText, anchor: 1 }); // HF_DrawTextAnchorH2 @0x70ac0, anchor 1 @0x70ab8
  }
  return { kind: 'rop3-inquery-menu', draws, next, paperEvents: paper.events };
}

/* ============================= CommMenu ============================= */
/* CommMenu_OnMsgOpen @0x70198: full -> setMenu(2,1,2); paper full=0xf /
 *  reopen=0x11 (the full arm's `mov r0,#0xf` @0x70234 is LIVE: `b` @0x70238
 *  lands on the `bl changePaperState` @0x701bc itself, skipping the
 *  `mov r0,#0x11` @0x701b8); SM_ReleaseBgSnd @0x701c0 runs on BOTH arms
 *  (host audio); CMEff(0,1); stu page 0x2c. */
export const ROP3_COMM = Object.freeze({
  page: 0x2c,
  rows: 2, bank: 6, firstId: 0, // Text_getText(6, row) @0x708a0 (t/T_SKL 0/1)
  paperOpen: 0x0f, paperReady: 0x11,
  // Touch rows @0x7049c: x=CX-0x24, w=0x48, y0=CY+9 (+0x19/row), h=0x17.
  touch: Object.freeze({ dx: -0x24, w: 0x48, dy: 9, stride: 0x19, h: 0x17 }),
  // Drawn rows @0x70824: centred on CX at y0=CY+0xf (+0x19/row) — 6px BELOW
  // the touch boxes (original offset, reproduced).
  draw: Object.freeze({ dy: 0xf, stride: 0x19 }),
});

export function createCommMenu() {
  return { menu: null, paper: createPaperMachine({ inGame: () => false }), cm: { action: 0, cell: 0 }, ...bgInit() };
}

export function openCommMenu(/** @type {any} */ st, /** @type {any} */ full) {
  if (full || !st.menu) st.menu = setMenu({ count: ROP3_COMM.rows, cols: 1, perPage: ROP3_COMM.rows });
  st.paper.changePaperState(full ? ROP3_COMM.paperOpen : ROP3_COMM.paperReady);
  cmSet(st.cm, 1);
  return st;
}

/* CommMenu_select @0x70044: 0->RankMain(1), 1->CashMain(1),
 *  2->connType(4)+state(1,0), 3->connType(5)+state(1,0); rows 2/3 are
 *  UNREACHABLE (count 2) but kept as net verbs for SB-19. */
export function commMenuSelect(/** @type {any} */ st, /** @type {any} */ row = st.menu.curSel) {
  if (row === 0) return { verdict: 'open', target: 'rankmain', full: 1 };
  if (row === 1) return { verdict: 'open', target: 'cash', full: 1 };
  if (row === 2) return { verdict: 'net', conn: 4, state: [1, 0], connect: null };
  if (row === 3) return { verdict: 'net', conn: 5, state: [1, 0], connect: null };
  return { verdict: 'unhandled' };
}

/* CommMenu_KeyPressed @0x714b0. Cancel = BGM restore (SM_GetPlayBgIdx ->
 *  SM_LoadBgSoundClip -> SM_PlayBg(1)) + MainMenu(0); the audio half is a
 *  host adapter concern (SB-19). */
export function commMenuKeyPressed(/** @type {any} */ st, /** @type {any} */ key) {
  if (isOkKey(key)) return commMenuSelect(st);
  if (isCancelKey(key)) return { verdict: 'open', target: 'mainmenu', full: 0 };
  if (key === -1 || key === -2 || key === 0x32 || key === 0x38) {
    keyUpDownRow(st.menu, key);
    cmSet(st.cm, 0); // keyUpDownRow returns 1 for any UD key @0x77950/0x77968
    return { verdict: 'move', row: st.menu.curSel };
  }
  return { verdict: 'unhandled' };
}

/* CommMenu_checkTouchPoint @0x7049c: act 15000 -> key -16 FIRST; else the
 *  two computed row rects with the cursor model (+changeCMCursorEff(0,0) on
 *  move, no SM_PlayEff). Page 44 carries ONLY 15000 zones (top strip, right
 *  block, bottom strip) — none overlaps the rows, so row taps never cancel. */
export function commMenuCheckTouch(/** @type {any} */ st, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ act = -1) {
  if (act === 15000) return { outcome: 'cancel', key: -16 };
  const { CX, CY } = xy(ROP3_SCREEN);
  const T = ROP3_COMM.touch;
  let tapRow = -1;
  for (let i = 0; i < ROP3_COMM.rows; i += 1) {
    const x0 = CX + T.dx; const y0 = CY + T.dy + T.stride * i;
    if (x >= x0 && x <= x0 + T.w && y >= y0 && y <= y0 + T.h) { tapRow = i; break; }
  }
  const r = cursorTapOutcome(tapRow, st.menu.curSel);
  if (r.outcome === 'move') { setSel(st.menu, r.row); cmSet(st.cm, 0); }
  return r;
}

export function rop3CommInputOpen(/** @type {any} */ paperMot) { return paperMot === ROP3_COMM.paperReady; }

/* CommMenu_Render @0x70824: bg + drawTitle + 2 centred rows behind the 0x11
 *  gate (no subtitle). `data` = { mainSel, labels[2] } (t/T_SKL 0/1). */
export function describeRoP3Comm(/** @type {any} */ st, /** @type {any} */ data, /** @type {any} */ maxFrame, /** @type {any} */ lcd = ROP3_SCREEN) {
  const { W, H, CX, CY } = xy(lcd);
  const N = ROP3_COMM;
  const R = ROP3_FRONT_ROW;
  /** @type {any[]} */ const draws = [];
  const bgDrawn = clampCell(st.bgCell, maxFrame('TITLE', 6));
  draws.push({ kind: 'clear', x: 0, y: 0, w: W, h: H, color: '#000000' });
  draws.push({ kind: 'sprite', sprite: 'TITLE', action: 6, dir: 0, cell: bgDrawn, x: CX, y: CY, flags: 0x12 });
  draws.push({ kind: 'udgra' });
  const paper = st.paper.drawPaper(1, (/** @type {any} */ mot) => maxFrame('GMP', mot));
  for (const op of paper.ops) {
    if (op.kind === 'sprite') draws.push({ ...op, sprite: 'GMP' });
    else draws.push({ kind: 'clear', x: op.x, y: op.y, w: op.w, h: op.h, color: op.rgb });
  }
  const next = { ...st, bgCell: (bgDrawn + ((st.frame & 1) === 0 ? 1 : 0)) & 0xff, cm: { ...st.cm } };
  if (st.paper.paperMot === N.paperReady) {
    draws.push({ kind: 'gbm', record: 'i/MGR_MM', child: [0, 1, 2, 3, 4][data.mainSel] + 4, x: CX + R.titleDx, y: CY + R.titleDy, anchor: 9 });
    for (let i = 0; i < N.rows; i += 1) {
      const y = CY + N.draw.dy + N.draw.stride * i;
      const text = data.labels[i] ?? '';
      if (i !== st.menu.curSel) {
        draws.push({ kind: 'hftext', bank: N.bank, id: N.firstId + i, text, x: CX, y, color: R.dim, anchor: 1 });
      } else {
        draws.push({ kind: 'hftext', bank: N.bank, id: N.firstId + i, text, x: CX, y, color: R.sel, outline: R.outline, anchor: 1 });
        const max = maxFrame('CMEFF', st.cm.action);
        const drawn = clampCell(st.cm.cell, max);
        draws.push({ kind: 'sprite', sprite: 'CMEFF', action: st.cm.action, dir: 0, cell: drawn, x: CX + R.cmEff.dx, y: y + R.cmEff.dy, flags: R.cmEff.flags });
        next.cm.cell = s8(max) > s8(drawn) ? drawn + 1 : drawn; // HOLD at max @0x78b24
      }
    }
  }
  return { kind: 'rop3-comm-menu', draws, next, paperEvents: paper.events };
}

/* ============================= CashMain ============================= */
/* CashMain_OnMsgOpen @0x6fbe4: full -> setMenu(5,1,5) + MenuFrame_setPage(5)
 *  (setPage writes perPage@6=5/maxPage@7=1 @0x775f0, NOT the current page);
 *  CMEff (0,0x11),(1,0xf); paper 0x11; stu page 0x20; bank 10 (t/T_CASH).
 *  Purchase completion (OK on an unpurchased row) is D1-OPEN: the module
 *  returns the net verb as data; SB-19 owns the UI. */
export const ROP3_CASH = Object.freeze({
  page: 0x20,
  rows: 5, bank: 10, titleBank: 6, titleId: 1, // rows t/T_CASH 0..4, title t/T_SKL 1
  descFirstId: 5, // T_CASH 5..9 descriptions @0x6efe8
  paperReady: 0x11,
  prices: Object.freeze([500, 500, 500, 700, 1200]), // CASH_PRICE @0xa8020 (5x u16)
  row: Object.freeze({ dy: -0x29, stride: 0x16 }), // y=CY-0x29 @0x6ecb8, +=0x16 @0x6edd0
  box: Object.freeze({ dx: -0x64, dy: -2, w: 0x11, h: 0x11, t: 2, color: 0x5b5b5b, pct: 0x64 }), // border @0x6edd4 (color @0x6f0b4)
  fill: Object.freeze({ dx: -0x50, dy: -4, w: 0xb0, h: 0x15, mode: 3 }), // fillBlend @0x6ee14 (color descFill @0x6f0b8)
  titleX: Object.freeze({ dx: -0x50, add: 0xd, dy: 1 }), // x=CX-0x50+0xd=53 @0x6ecb0, y=sb+5=rowY+1 @0x6ee50, anchor 0
  statusX: Object.freeze({ dx: -0x50, add: 0x97 }), // x=CX-0x50+0x97=191 @0x6eca8, y=sb=rowY+1 (same as the title), anchor 1
  outline: 0x332f28, // selected-row outline @0x6f0bc (NOT 0x4d4942)
  cmEff: Object.freeze({ dx: -0x64, add: 2, flags: 0x12 }), // x=CX-0x64+2=58 @0x6ef4c, slot = switch?1:0
  desc: Object.freeze({ dx: -0x6a, dy: 0x51, w: 0xd4, h: 0x2a, mode: 3, tx: 0xd, ty: 8, tw: 0xba }), // fill(14,281,212,42) + text(27,289,w186)
  subtitle: Object.freeze({ dx: -0x2f, dy: -0x44 }), // drawSubTitle("- %s") at (73,132) @0x6ff6c (y=CY-0x44 @0x6eb98)
});

export function createCashMain() {
  return {
    menu: null, paper: createPaperMachine({ inGame: () => false }),
    cm: [{ action: 0, cell: 0 }, { action: 0, cell: 0 }], ...bgInit(),
  };
}

export function openCashMain(/** @type {any} */ st, /** @type {any} */ full) {
  if (full || !st.menu) st.menu = setMenu({ count: ROP3_CASH.rows, cols: 1, perPage: ROP3_CASH.rows });
  st.paper.changePaperState(ROP3_CASH.paperReady);
  cmSet(st.cm[0], 0x11); cmSet(st.cm[1], 0xf); // @0x6fc34/@0x6fc40
  return st;
}

/* getCashSwitch = bits2Get(_switchCash @0xb3328, id) (GameData_getSwitch
 *  @0x4c5e8 is 2-bit MSB-first). `switches` is host GameData (default all 0). */
function cashSwitchAt(/** @type {any} */ switches, /** @type {any} */ id) { return (switches[id] | 0) & 3; }

/* CashMain status text: switch 0 -> "<price>원" (sprintf("%d%s", price,
 *  T_CASH 21) @0x6ed04, fmt @0x9fb60); switch != 0 -> T_CASH (sw+9) verbatim
 *  (getText(10, sw+9) @0x6ee94 through fmt "%s" @0x9f348: sw1 -> 10 구매완료,
 *  sw2 -> 11 구매불가, sw3 -> 12). `texts` = { won, purchased[3] } (staged
 *  T_CASH 21 / 10..12; the host supplies them). */
export function rop3CashStatusText(/** @type {any} */ row, /** @type {any} */ switches, /** @type {any} */ texts = {}) {
  const sw = cashSwitchAt(switches, row);
  if (sw === 0) return `${ROP3_CASH.prices[row]}${texts.won ?? '원'}`;
  return texts.purchased?.[sw - 1] ?? '';
}

/* CashMain_KeyPressed @0x7025c. OK on an unpurchased row frees the surfaces
 *  and returns the purchase net verb (connType 2 + state(1,9)); cancel reads
 *  the MAIN-menu cursor (GOT 0x2c4 @0x7029c — NOT the cash menu 0x208), so it
 *  returns to StartMenu(0) when the main cursor is 0 else CommMenu(0), then
 *  CollMain_freeRes @0x8dd2c + CashMain_freeRes (host verbs). `mainSel` is
 *  the live main-menu cursor (0 via StartMenu row 3, 4 via CommMenu row 1). */
export function cashMainKeyPressed(/** @type {any} */ st, /** @type {any} */ key, /** @type {any} */ switches = [0, 0, 0, 0, 0], /** @type {any} */ mainSel = 0) {
  if (isOkKey(key)) {
    if (cashSwitchAt(switches, st.menu.curSel) !== 0) return { verdict: 'unhandled' }; // @0x70274 tst
    return { verdict: 'net', conn: 2, state: [1, 9], connect: null };
  }
  if (isCancelKey(key)) {
    return mainSel === 0
      ? { verdict: 'open', target: 'startmenu', full: 0 } // @0x702f8
      : { verdict: 'open', target: 'comm', full: 0 }; // @0x702b4
  }
  if (key === -1 || key === -2 || key === 0x32 || key === 0x38) {
    keyUpDownRow(st.menu, key);
    cmSet(st.cm[0], 0x10); cmSet(st.cm[1], 0xe); // @0x702cc/@0x702d8
    return { verdict: 'move', row: st.menu.curSel };
  }
  return { verdict: 'unhandled' };
}

/* CashMain_checkTouchPoint @0x6f4f8: act 15000 -> key -16 (cancel).
 *  Row acts 15001..15005 map to rows 0..4 (row = act - 15001).
 *  Touching a different row updates curSel and resets CMEFF slots to 16/14 (@0x6f558-@0x6f570);
 *  touching the currently-selected row dispatches key -5 (OK) to activate (@0x6f57c). */
export function cashMainCheckTouchByAct(/** @type {any} */ st, /** @type {any} */ act) {
  if (act === 15000) return { outcome: 'cancel', key: -16 };
  if (act >= 15001 && act <= 15005) {
    const row = act - 15001;
    if (st.menu.curSel === row) return { outcome: 'activate', row, key: -5 };
    st.menu.curSel = row;
    cmSet(st.cm[0], 0x10); cmSet(st.cm[1], 0xe); // @0x6f558-@0x6f570
    return { outcome: 'move', row };
  }
  return { outcome: 'none' };
}

export function rop3CashInputOpen(/** @type {any} */ paperMot) { return paperMot === ROP3_CASH.paperReady; }

/* CashMain_Render @0x6ff1c + drawCashMain @0x6ebd4 behind the 0x11 gate.
 *  `data` = { mainSel, title, labels[5], descs[5], switches[5], won,
 *  purchased[3] } (title = staged t/T_SKL 1, labels = t/T_CASH 0..4, descs =
 *  t/T_CASH 5..9, purchased = t/T_CASH 10..12 for switch 1..3). */
export function describeRoP3Cash(/** @type {any} */ st, /** @type {any} */ data, /** @type {any} */ maxFrame, /** @type {any} */ lcd = ROP3_SCREEN) {
  const { W, H, CX, CY } = xy(lcd);
  const N = ROP3_CASH;
  const R = ROP3_FRONT_ROW;
  /** @type {any[]} */ const draws = [];
  const bgDrawn = clampCell(st.bgCell, maxFrame('TITLE', 6));
  draws.push({ kind: 'clear', x: 0, y: 0, w: W, h: H, color: '#000000' });
  draws.push({ kind: 'sprite', sprite: 'TITLE', action: 6, dir: 0, cell: bgDrawn, x: CX, y: CY, flags: 0x12 });
  draws.push({ kind: 'udgra' });
  const paper = st.paper.drawPaper(1, (/** @type {any} */ mot) => maxFrame('GMP', mot));
  for (const op of paper.ops) {
    if (op.kind === 'sprite') draws.push({ ...op, sprite: 'GMP' });
    else draws.push({ kind: 'clear', x: op.x, y: op.y, w: op.w, h: op.h, color: op.rgb });
  }
  const next = { ...st, bgCell: (bgDrawn + ((st.frame & 1) === 0 ? 1 : 0)) & 0xff, cm: [{ ...st.cm[0] }, { ...st.cm[1] }] };
  if (st.paper.paperMot === N.paperReady) {
    draws.push({ kind: 'gbm', record: 'i/MGR_MM', child: [0, 1, 2, 3, 4][data.mainSel] + 4, x: CX + R.titleDx, y: CY + R.titleDy, anchor: 9 });
    draws.push({ kind: 'hftext', bank: N.titleBank, id: N.titleId, text: `- ${data.title}`, x: CX + N.subtitle.dx, y: CY + N.subtitle.dy, color: R.descText, anchor: 0 });
    for (let i = 0; i < N.rows; i += 1) {
      const y = CY + N.row.dy + N.row.stride * i;
      draws.push({ kind: 'border', x: CX + N.box.dx, y: y + N.box.dy, w: N.box.w, h: N.box.h, t: N.box.t, color: N.box.color, pct: N.box.pct });
      draws.push({ kind: 'fillBlend', x: CX + N.fill.dx, y: y + N.fill.dy, w: N.fill.w, h: N.fill.h, mode: N.fill.mode, color: R.descFill });
      const title = data.labels[i] ?? '';
      const sw = cashSwitchAt(data.switches, i);
      const status = rop3CashStatusText(i, data.switches, { won: data.won, purchased: data.purchased });
      const tx = CX + N.titleX.dx + N.titleX.add;
      const sx = CX + N.statusX.dx + N.statusX.add;
      // Status = sprintf("%d%s", price, T_CASH 21) when switch 0, else
      // getText(10, sw+9) verbatim through "%s" @0x9f348.
      const statusBank = N.bank;
      const statusId = sw === 0 ? 21 : sw + 9;
      if (i !== st.menu.curSel) {
        draws.push({ kind: 'hftext', bank: N.bank, id: i, text: title, x: tx, y: y + N.titleX.dy, color: R.dim, anchor: 0 });
        // CashMain_drawCashMain @0x6ed54/@0x6ed80 use the SAME sb for title and
        // status; the old rowY-4 (fill pen) put the price five pixels high.
        draws.push({ kind: 'hftext', bank: statusBank, id: statusId, text: status, x: sx, y: y + N.titleX.dy, color: R.dim, anchor: 1 });
      } else {
        draws.push({ kind: 'hftext', bank: N.bank, id: i, text: title, x: tx, y: y + N.titleX.dy, color: R.sel, outline: N.outline, anchor: 0 });
        draws.push({ kind: 'hftext', bank: statusBank, id: statusId, text: status, x: sx, y: y + N.titleX.dy, color: R.sel, outline: N.outline, anchor: 1 });
        const slot = sw === 0 ? 0 : 1; // [sp,#0x34] @0x6ef60/@0x6f05c
        const cm = st.cm[slot];
        const max = maxFrame('CMEFF', cm.action);
        const drawn = clampCell(cm.cell, max);
        draws.push({ kind: 'sprite', sprite: 'CMEFF', action: cm.action, dir: 0, cell: drawn, x: CX + N.cmEff.dx + N.cmEff.add, y, flags: N.cmEff.flags });
        next.cm[slot].cell = s8(max) > s8(drawn) ? drawn + 1 : drawn;
      }
    }
    const sel = st.menu.curSel;
    draws.push({ kind: 'fillBlend', x: CX + N.desc.dx, y: CY + N.desc.dy, w: N.desc.w, h: N.desc.h, mode: N.desc.mode, color: R.descFill });
    draws.push({ kind: 'hfpage', bank: N.bank, id: N.descFirstId + sel, text: data.descs[sel] ?? '', x: CX + N.desc.dx + N.desc.tx, y: CY + N.desc.dy + N.desc.ty, w: N.desc.tw, color: R.descText, from: 0, lines: 99 });
  }
  return { kind: 'rop3-cash-main', draws, next, paperEvents: paper.events };
}

/* ============================= RankMain ============================= */
/* RankMain_OnMsgOpen @0x6ff94: full -> loadKGameData + loadCashData +
 *  setMenu(2,1,2); CMEff(0,1); NO paper call; stu page 0x2c. */
export const ROP3_RANK = Object.freeze({
  page: 0x2c,
  rows: 2, bank: 5, firstId: 0x19, // Text_getText(5, row+0x19) @0x70638 (t/T_MAINM 25/26)
  descFirstId: 0x1b, // T_MAINM 27/28 @0x70700
  titleBank: 6, titleId: 0, // "- 랭킹보기" via drawSubTitle @0x705c8
  touch: Object.freeze({ dx: -0x24, w: 0x48, dy: -0xb, stride: 0x1d, h: 0x17 }), // @0x70394: y0=CY-0xb
  draw: Object.freeze({ dy: -0xb, stride: 0x1d }), // rows at (CX,189/218) @0x7062c
  subtitle: Object.freeze({ dx: -0x2f, dy: -0x44 }), // (73,132)
  desc: Object.freeze({ dx: -0x6a, dy: 0x52, w: 0xd4, h: 0x2a, mode: 3, tx: 5, ty: 8, tw: 0xca }), // fill(14,282,212,42) + text(19,290,w202)
});

export function createRankMain(/** @type {any} */ paper = null) {
  // _iGmPaperSprMot is ONE global RankMain never writes: the host (SB-19)
  // injects the shared machine; the default (-1) is a fresh machine.
  return { menu: null, paper: paper ?? createPaperMachine({ inGame: () => false }), cm: { action: 0, cell: 0 }, ...bgInit() };
}

/* MainMenu_drawTitle @0x6fe70 draws only when mot is -1/0x11/0x12
 *  (cmn #1 / cmpne #0x11 / cmp #0x12 @0x6fe8c-0x6fe9c). */
export function rop3PaperTitleOn(/** @type {any} */ paperMot) {
  return paperMot === -1 || paperMot === 0x11 || paperMot === 0x12;
}

export function openRankMain(/** @type {any} */ st, /** @type {any} */ full) {
  if (full || !st.menu) st.menu = setMenu({ count: ROP3_RANK.rows, cols: 1, perPage: ROP3_RANK.rows });
  cmSet(st.cm, 1); // @0x6ffc0 (no changePaperState anywhere in RankMain)
  return st;
}

/* RankMain_select @0x6f898: 0->connType(0)+state(1,0) (종합랭킹),
 *  1->connType(1)+state(1,0) (타임어택랭킹). */
export function rankMainSelect(/** @type {any} */ st, /** @type {any} */ row = st.menu.curSel) {
  if (row === 0) return { verdict: 'net', conn: 0, state: [1, 0], connect: null };
  if (row === 1) return { verdict: 'net', conn: 1, state: [1, 0], connect: null };
  return { verdict: 'unhandled' };
}

/* RankMain_KeyPressed @0x70328. */
export function rankMainKeyPressed(/** @type {any} */ st, /** @type {any} */ key) {
  if (isOkKey(key)) return rankMainSelect(st);
  if (isCancelKey(key)) return { verdict: 'open', target: 'comm', full: 0 }; // CommMenu(0) @0x70370
  if (key === -1 || key === -2 || key === 0x32 || key === 0x38) {
    keyUpDownRow(st.menu, key);
    cmSet(st.cm, 0); // @0x7035c
    return { verdict: 'move', row: st.menu.curSel };
  }
  return { verdict: 'unhandled' };
}

/* RankMain_checkTouchPoint @0x70394: act 15000 -> key -16 first; else rows
 *  (84,189/218,72,23), cursor model + changeCMCursorEff(0,0). Page 44 carries
 *  ONLY 15000 zones, none over the rows, so row taps never cancel. */
export function rankMainCheckTouch(/** @type {any} */ st, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ act = -1) {
  if (act === 15000) return { outcome: 'cancel', key: -16 };
  const { CX, CY } = xy(ROP3_SCREEN);
  const T = ROP3_RANK.touch;
  let tapRow = -1;
  for (let i = 0; i < ROP3_RANK.rows; i += 1) {
    const x0 = CX + T.dx; const y0 = CY + T.dy + T.stride * i;
    if (x >= x0 && x <= x0 + T.w && y >= y0 && y <= y0 + T.h) { tapRow = i; break; }
  }
  const r = cursorTapOutcome(tapRow, st.menu.curSel);
  if (r.outcome === 'move') { setSel(st.menu, r.row); cmSet(st.cm, 0); }
  return r;
}

/* RankMain has NO paper gate (Render @0x705a4 draws unconditionally) and no
 *  paper setup: input is always open; the paper keeps the previous mot. */
export function rop3RankInputOpen() { return true; }

/* RankMain_Render @0x705a4 (ungated except the drawTitle plate, which keeps
 *  the native -1/0x11/0x12 gate). `data` = { mainSel, title, labels[2],
 *  descs[2] } (title = t/T_SKL 0, labels = t/T_MAINM 25/26, descs = 27/28). */
export function describeRoP3Rank(/** @type {any} */ st, /** @type {any} */ data, /** @type {any} */ maxFrame, /** @type {any} */ lcd = ROP3_SCREEN) {
  const { W, H, CX, CY } = xy(lcd);
  const N = ROP3_RANK;
  const R = ROP3_FRONT_ROW;
  /** @type {any[]} */ const draws = [];
  const bgDrawn = clampCell(st.bgCell, maxFrame('TITLE', 6));
  draws.push({ kind: 'clear', x: 0, y: 0, w: W, h: H, color: '#000000' });
  draws.push({ kind: 'sprite', sprite: 'TITLE', action: 6, dir: 0, cell: bgDrawn, x: CX, y: CY, flags: 0x12 });
  draws.push({ kind: 'udgra' });
  const paper = st.paper.drawPaper(1, (/** @type {any} */ mot) => maxFrame('GMP', mot));
  for (const op of paper.ops) {
    if (op.kind === 'sprite') draws.push({ ...op, sprite: 'GMP' });
    else draws.push({ kind: 'clear', x: op.x, y: op.y, w: op.w, h: op.h, color: op.rgb });
  }
  const next = { ...st, bgCell: (bgDrawn + ((st.frame & 1) === 0 ? 1 : 0)) & 0xff, cm: { ...st.cm } };
  if (rop3PaperTitleOn(st.paper.paperMot)) {
    draws.push({ kind: 'gbm', record: 'i/MGR_MM', child: [0, 1, 2, 3, 4][data.mainSel] + 4, x: CX + R.titleDx, y: CY + R.titleDy, anchor: 9 });
  }
  draws.push({ kind: 'hftext', bank: N.titleBank, id: N.titleId, text: `- ${data.title}`, x: CX + N.subtitle.dx, y: CY + N.subtitle.dy, color: R.descText, anchor: 0 });
  for (let i = 0; i < N.rows; i += 1) {
    const y = CY + N.draw.dy + N.draw.stride * i;
    const text = data.labels[i] ?? '';
    if (i !== st.menu.curSel) {
      draws.push({ kind: 'hftext', bank: N.bank, id: N.firstId + i, text, x: CX, y, color: R.dim, anchor: 1 });
    } else {
      draws.push({ kind: 'hftext', bank: N.bank, id: N.firstId + i, text, x: CX, y, color: R.sel, outline: R.outline, anchor: 1 });
      const max = maxFrame('CMEFF', st.cm.action);
      const drawn = clampCell(st.cm.cell, max);
      draws.push({ kind: 'sprite', sprite: 'CMEFF', action: st.cm.action, dir: 0, cell: drawn, x: CX + R.cmEff.dx, y: y + R.cmEff.dy, flags: R.cmEff.flags });
      next.cm.cell = s8(max) > s8(drawn) ? drawn + 1 : drawn;
    }
  }
  const sel = st.menu.curSel;
  draws.push({ kind: 'fillBlend', x: CX + N.desc.dx, y: CY + N.desc.dy, w: N.desc.w, h: N.desc.h, mode: N.desc.mode, color: R.descFill });
  draws.push({ kind: 'hfpage', bank: N.bank, id: N.descFirstId + sel, text: data.descs[sel] ?? '', x: CX + N.desc.dx + N.desc.tx, y: CY + N.desc.dy + N.desc.ty, w: N.desc.tw, color: R.descText, from: 0, lines: 99 });
  return { kind: 'rop3-rank-main', draws, next, paperEvents: paper.events };
}

/* ============================ SurveyMain ============================ */
/* SurveyMain_OnMsgOpen @0x700bc: flag _isYesNoLSel=1 (both arms @0x700e0 /
 *  @0x7015c); SM_ReleaseBgSnd on both arms (@0x700e4 / @0x70160; host audio);
 *  full -> loadKGameData + loadCashData; CMEff(0,1); paper full=0xf /
 *  reopen=0x11 (the full arm's `mov r0,#0xf` @0x70170 is LIVE: `b` @0x70174
 *  lands on the `bl changePaperState` @0x700f8, past the `mov r0,#0x11`
 *  @0x700f4); stu page 0x25. */
export const ROP3_SURVEY = Object.freeze({
  page: 0x25,
  paperOpen: 0x0f, paperReady: 0x11,
  // Yes/No choice row: MainMenu_drawYesNo(280, 50, "예", "아니오", flag) @0x6e79c.
  yesNo: Object.freeze({ y: 280, dx: 50, cmDx: -0x23, cmDy: -0xb }),
  body: Object.freeze({ y: 190, w: 220 }), // drawYesNoPop(190, 280, 50, ...) @0x6fd9c
  titleChild: 0xa, // drawSurveyTitle: Gbm child 0xa @0x6fcd0 (anchor 9)
});

/** EUC-KR byte length (MainMenu text encoding): ASCII 1, else 2. Exact for
 *  the Yes/No labels ("예"->2, "아니오"->6). */
export function rop3EucKrLength(/** @type {any} */ text) {
  let n = 0;
  for (const ch of String(text)) n += (/** @type {any} */ (ch)).codePointAt(0) < 0x80 ? 1 : 2;
  return n;
}

export function createSurveyMain() {
  return { flag: 1, paper: createPaperMachine({ inGame: () => false }), cm: { action: 0, cell: 0 }, ...bgInit() };
}

export function openSurveyMain(/** @type {any} */ st, /** @type {any} */ full) {
  st.flag = 1; // strb 1,[_isYesNoLSel] @0x700e0/@0x7015c
  st.paper.changePaperState(full ? ROP3_SURVEY.paperOpen : ROP3_SURVEY.paperReady);
  cmSet(st.cm, 1);
  return st;
}

/* MainMenu_KeyYesNoLR @0x6f4a0: {-4, -3, 0x34, 0x36} flip the flag
 *  (+CMEff(0,0)) and consume (r3=key+4; key -4 -> r3=0 <= 1 unsigned -> LS
 *  -> toggle @0x6f4bc); else 0. */
export function surveyKeyYesNoLR(/** @type {any} */ st, /** @type {any} */ key) {
  if (key === -4 || key === -3 || key === 0x34 || key === 0x36) {
    st.flag = st.flag === 0 ? 1 : 0; // eor r3,r3,#1 @0x6f4dc
    cmSet(st.cm, 0);
    return 1;
  }
  return 0;
}

/* SurveyMain_KeyPressed @0x7138c. Cancel and OK-with-아니오 restore the BGM
 *  (host adapter) + MainMenu(0); OK-with-예 starts the survey connect. */
export function surveyMainKeyPressed(/** @type {any} */ st, /** @type {any} */ key) {
  if (surveyKeyYesNoLR(st, key) !== 0) return { verdict: 'move', row: st.flag };
  if (isCancelKey(key)) return { verdict: 'open', target: 'mainmenu', full: 0 }; // @0x713cc
  if (isOkKey(key)) { // @0x713a8
    if (st.flag === 0) return { verdict: 'open', target: 'mainmenu', full: 0 }; // 아니오
    return { verdict: 'net', conn: 6, state: [1, 1], connect: 5 }; // 예 @0x713b4
  }
  return { verdict: 'unhandled' };
}

/* SurveyMain_checkTouchPoint @0x6f59c: 15000 -> key -16; the Yes/No
 *  buttons CONFIRM when the tapped side is already selected, else toggle:
 *  15001 (left, 예) -> flag!=0 ? key -5 @0x6f60c : toggle @0x6f62c;
 *  15002 (right, 아니오) -> flag!=0 ? toggle @0x6f62c : key -5 @0x6f60c;
 *  else touch-point init only. */
export function surveyMainCheckTouchByAct(/** @type {any} */ st, /** @type {any} */ act) {
  if (act === 15000) return { outcome: 'cancel', key: -16 };
  if (act === 15001 || act === 15002) {
    const selectedSide = (act === 15001) === (st.flag !== 0);
    if (selectedSide) return { outcome: 'activate', row: 0, key: -5 };
    surveyKeyYesNoLR(st, -3);
    return { outcome: 'move', row: st.flag };
  }
  return { outcome: 'none' };
}

export function rop3SurveyInputOpen(/** @type {any} */ paperMot) { return paperMot === ROP3_SURVEY.paperReady; }

/* SurveyMain_Render @0x6fd14 behind the 0x11 gate: bg + survey title plate +
 *  MainMenu_drawYesNoPop. Body = T_MAINM 40 verbatim (getText(5,40) @0x6fd50
 *  through fmt "%s" @0x9f348 — the consent question). Selected choice: white
 *  + outline (drawYesNo @0x6e79c passes getTextSize AS the outline color:
 *  "예"->2, "아니오"->6) + CMEff(0) at (selX-0x23, 269); unselected dim
 *  0x5f5b54. `data` = { body, yes, no } (body = staged t/T_MAINM 40, yes/no
 *  = staged t/T_SYS 0/1). Touch scan: stuExistActCode ONLY (no isTouchState
 *  fallback @0x6fd9c). */
export function describeRoP3Survey(/** @type {any} */ st, /** @type {any} */ data, /** @type {any} */ maxFrame, /** @type {any} */ lcd = ROP3_SCREEN) {
  const { W, H, CX, CY } = xy(lcd);
  const N = ROP3_SURVEY;
  const R = ROP3_FRONT_ROW;
  /** @type {any[]} */ const draws = [];
  const bgDrawn = clampCell(st.bgCell, maxFrame('TITLE', 6));
  draws.push({ kind: 'clear', x: 0, y: 0, w: W, h: H, color: '#000000' });
  draws.push({ kind: 'sprite', sprite: 'TITLE', action: 6, dir: 0, cell: bgDrawn, x: CX, y: CY, flags: 0x12 });
  draws.push({ kind: 'udgra' });
  const paper = st.paper.drawPaper(1, (/** @type {any} */ mot) => maxFrame('GMP', mot));
  for (const op of paper.ops) {
    if (op.kind === 'sprite') draws.push({ ...op, sprite: 'GMP' });
    else draws.push({ kind: 'clear', x: op.x, y: op.y, w: op.w, h: op.h, color: op.rgb });
  }
  const next = { ...st, bgCell: (bgDrawn + ((st.frame & 1) === 0 ? 1 : 0)) & 0xff, cm: { ...st.cm } };
  // SurveyMain_drawSurveyTitle @0x6fd24 runs before the 0x11 gate @0x6fd38.
  draws.push({ kind: 'gbm', record: 'i/MGR_MM', child: N.titleChild, x: CX + R.titleDx, y: CY + R.titleDy, anchor: 9 });
  if (st.paper.paperMot === N.paperReady) {
    draws.push({ kind: 'nbpage', bank: 5, id: 40, text: data.body, x: CX, y: N.body.y, w: W <= 0xf0 ? W - 0x14 : 0xdc, color: R.bodyText, anchor: 1 }); // drawYesNoPop @0x6f1bc wrap @0x6f1ec-@0x6f208
    const left = { text: data.yes, x: CX - N.yesNo.dx };
    const right = { text: data.no, x: CX + N.yesNo.dx };
    const selSide = st.flag === 0 ? right : left; // flag0 -> 아니오 @0x6e7c8, flag1 -> 예 @0x6e8cc
    const unsSide = st.flag === 0 ? left : right;
    draws.push({ kind: 'hftext', bank: 0, id: st.flag === 0 ? 0 : 1, text: unsSide.text, x: unsSide.x, y: N.yesNo.y, color: R.dim, anchor: 1 });
    // ORIGINAL-BUG P3-S07-16: MainMenu_drawYesNo passes string byte length as outline color (2 for 예, 6 for 아니오)
    draws.push({ kind: 'hftext', bank: 0, id: st.flag === 0 ? 1 : 0, text: selSide.text, x: selSide.x, y: N.yesNo.y, color: R.sel, outline: rop3EucKrLength(selSide.text), anchor: 1 });
    const max = maxFrame('CMEFF', st.cm.action);
    const drawn = clampCell(st.cm.cell, max);
    draws.push({ kind: 'sprite', sprite: 'CMEFF', action: st.cm.action, dir: 0, cell: drawn, x: selSide.x + N.yesNo.cmDx, y: N.yesNo.y + N.yesNo.cmDy, flags: 0x12 });
    next.cm.cell = s8(max) > s8(drawn) ? drawn + 1 : drawn;
  }
  return { kind: 'rop3-survey-main', draws, next, paperEvents: paper.events };
}

/* ============================= SurveyQ ============================= */
/* SurveyQ_OnMsgOpen @0x809d4: full -> loadRes (bank 9 + sprites) + num=0 +
 *  2x setSelMenu(3,1,3) (one MenuFrame per question); setState(0) =
 *  (state 0, frm 0, _cSprSvOk cell 0); NO paper/CMEff/BGM calls; stu page
 *  0x27 + stuAttachPage(0x28). Entered ONLY from NetMenu_KeyPressed @0x83058
 *  (entry wired by createRoP3FrontAdapter, SB-19). */
export const ROP3_SURVEYQ = Object.freeze({
  page: 0x27, attachPage: 0x28,
  bank: 9, // t/T_SURVEY (answers @0x802e0, quest @0x80878)
  rows: 3,
  // Question text: getText(9, qid) at (x, r8+0x22=117, w=0xc8) @0x808a8,
  // color 0xd2cbbd @0x808f4, alpha-gated (0 -> skip @0x8084c).
  // SurveyQ_drawQuestRect @0x80370 loads GOT[0x934] = _lcdG and stores it at
  // [sp, #0x64] (@0x80394), reloading it at @0x8087c..@0x80884 so
  // HF_DrawTextAnchorH2 @0x808c0 uses _lcdG, default HF font, and x = CX-100
  // (the 200px box centred on CX; no guest abort exists).
  questBox: Object.freeze({
    record: 'i/MGR_MINI_POP', w0: 7, h0: 72, w1: 113, h1: 7,
    fillColor: 0x736d64, bodyW: 0xd8,
  }),
  quest: Object.freeze({ dx: -0x64, dy: -0x75, yAdd: 0x22, w: 0xc8, color: 0xd2cbbd }),
  // Q-number badge: Gbm(i/MGR_MM, num+13, (15,92), anchor 9) @0x80820.
  badge: Object.freeze({ dx: -0x71, xAdd: 8, dy: -0x75, yAdd: 9, firstChild: 0xd }),
  // 1px rule: FillRectRGB(37,107,179,1,0x39342d) @0x80848 (color @0x808f0).
  rule: Object.freeze({ dx: -0x71, xAdd: 0x1e, dy: -0x75, yAdd: 0x18, w: 0xb3, h: 1, color: 0x39342d }),
  // Answer rows @0x82a78: x=24, y=205+31i; drawAnswerRect @0x801fc: w=0xc1,
  // h=0x17; checkbox (x+5,y+3,17,17); text at (x+0x1d,y+6) color 0x48423f.
  answer: Object.freeze({
    x: 24, y0: 205, stride: 0x1f, w: 0xc1, h: 0x17,
    text: Object.freeze({ dx: 0x1d, dy: 6, color: 0x48423f }), // @0x80358
    check: Object.freeze({ dx: 5, dy: 3, w: 0x11, h: 0x11 }),
    sel: Object.freeze({ blend: 0x5a554e, alpha: 0xa69d90, border: 0x5b5b5b }), // @0x8034c/@0x80350/@0x80354
    uns: Object.freeze({ alpha: 0x32302d, border: 0x404040 }), // @0x8035c/@0x80360
  }),
  cursor: Object.freeze({ dx: 5, dy: 3, flags: 0x12 }), // SP_drawSprite(_cGUIImage, cell=_gameMenu+0x4, (29,rowY+3)) @0x82c1c
  plate: Object.freeze({ anchor: 0x24, childNo: 5, childYes: 0x1c }), // Gbm(_cGUIImage, num?0x1c:5, (W,H)) @0x82b24
  // State-2 frame table @0xa077c (indexed by frm 0..4): quest text alpha,
  // answer fill pct, answer text alpha (0 = text skipped), cursor always off.
  state2: Object.freeze([
    Object.freeze({ questAlpha: 0x64, pct: 0x3c, answerAlpha: 0x64 }),
    Object.freeze({ questAlpha: 0x64, pct: 0x1e, answerAlpha: 0x64 }),
    Object.freeze({ questAlpha: 0x64, pct: 0x00, answerAlpha: 0x00 }),
    Object.freeze({ questAlpha: 0x32, pct: 0x00, answerAlpha: 0x00 }),
    Object.freeze({ questAlpha: 0x00, pct: 0x00, answerAlpha: 0x00 }),
  ]),
  full: Object.freeze({ questAlpha: 0x64, pct: 0x64, answerAlpha: 0x64 }), // states 0/1 @0x82b10
});

export function createSurveyQ() {
  return {
    menus: [null, null], num: 0, state: 0, frm: 0, okCell: 0, cursorCell: 0,
    surveySel: 0, ...bgInit(),
  };
}

export function openSurveyQ(/** @type {any} */ st, /** @type {any} */ full) {
  if (full || !st.menus[0] || !st.menus[1]) {
    st.menus = [setMenu({ count: 3, cols: 1, perPage: 3 }), setMenu({ count: 3, cols: 1, perPage: 3 })];
  }
  surveyQSetState(st, 0);
  return st;
}

/* SurveyQ_setState @0x800b8: state=s, _iSurveyFrm=0, _cSprSvOk cell=0. */
export function surveyQSetState(/** @type {any} */ st, /** @type {any} */ s) {
  st.state = s8(s); st.frm = 0; st.okCell = 0;
  return st;
}

/* Question id: (surveySel + num) * 4 (Render r6 @0x829b8: T_SURVEY layout
 *  q*4 / q*4+1..3); surveySel = _surveyMenu.curSel (NetMenu-owned, host data,
 *  default 0). Answers = qid+1..3. Under ROP3-B29 (S07-R4-01) each survey
 *  period has 2 questions, so the stride is surveySel * 2. */
export function surveyQIds(/** @type {any} */ st, /** @type {any} */ policy = null) {
  const patched = applyRoP3Patch(policy ?? st?.policy ?? null, 'ROP3-B29', 'frontmenu:surveyQStride2', { surveySel: s8(st.surveySel), num: s8(st.num) });
  const qid = patched
    ? (s8(st.surveySel) * 2 + s8(st.num)) * 4
    : (s8(st.surveySel) + s8(st.num)) * 4;
  return { qid, aids: [qid + 1, qid + 2, qid + 3] };
}

/* SurveyQ_KeyPressed @0x828e4. Cancel frees + state(0,5) in ANY state (then
 *  falls through to a harmless keyUpDownRow(menu[num], -16) = 0); state!=0
 *  ignores the rest; state 0: OK -> setState(1), else keyUpDownRow(menu[num]).
 *  Returns { verdict, ... } with the SAME shapes as the other surfaces. */
export function surveyQKeyPressed(/** @type {any} */ st, /** @type {any} */ key) {
  if (isCancelKey(key)) return { verdict: 'net', conn: null, state: [0, 5], connect: null, free: true }; // @0x828e8
  if (s8(st.state) !== 0) return { verdict: 'unhandled' }; // @0x82904
  if (isOkKey(key)) { const row = st.menus[s8(st.num)].curSel; surveyQSetState(st, 1); return { verdict: 'answer', row }; }
  keyUpDownRow(st.menus[s8(st.num)], key);
  return { verdict: key === -1 || key === -2 || key === 0x32 || key === 0x38 ? 'move' : 'unhandled', row: st.menus[s8(st.num)].curSel };
}

/* SurveyQ_checkTouchPoint @0x80158: act 15003 (attached page 40
 *  (180,372)-(240,400)) -> key -16; acts 15000..15002 -> rows 0..2
 *  (row=(act+0x68)&0xff @0x8019c) with the cursor model on menu[num] but NO
 *  changeCMCursorEff on move; else touch-point init only. */
export function surveyQCheckTouchByAct(/** @type {any} */ st, /** @type {any} */ act) {
  if (act === 15003) return { outcome: 'cancel', key: -16 };
  if (act === 15000 || act === 15001 || act === 15002) {
    const menu = st.menus[s8(st.num)];
    const r = cursorTapOutcome(act - 15000, menu.curSel);
    if (r.outcome === 'move') setSel(menu, r.row);
    if (r.outcome === 'activate') return { outcome: 'activate', row: r.row, key: -5 };
    return r;
  }
  return { outcome: 'none' };
}

/* SurveyQ has NO paper (Render calls GameMenu_drawBg @0x55adc directly, not
 *  drawDefaultBg) and no title: input is always open. */
export function rop3SurveyQInputOpen() { return true; }

/* One SurveyQ_Render @0x82978 frame: bg + (unless this frame finishes) quest
 *  badge + rule + quest text + 3 answers + bottom plate + selected-row
 *  cursor. State machine: state 1 exits when okCell(0 — never advanced) >
 *  maxFrame(leftover action); the shipped game completes surveys, so the
 *  invalid-action arm (max < 0) applies and state 1 lasts exactly 1 frame
 *  (derived, see report). State 2: frm++ per frame; frm<=4 animates (state2
 *  table: quest alpha / answer pct / answer alpha); frm>4 finishes: num!=0 ?
 *  freeRes+state(0,6) : (num=1, setState(0)). The finish frame draws bg ONLY.
 *  `data` = { quest, answers[3] } (staged t/T_SURVEY texts for surveyQIds).
 *  Cursor cell: SP_drawSprite's return + 1 @0x82c58; the return is the drawn
 *  cell (clamp>max->0 @0x8afc4..0x8afe0 — the rule describeRoP3MainMenuNative
 *  already proves), so the port advances drawn+1 mod 256.
 *  Returns { kind, draws, next, event } (event = finish net verb or null).
 *  Emits the decoded _cGbmSvPop (GOT+0x44c -> 'i/MGR_MINI_POP') quest-box
 *  border tiles + #736d64 body fill (@0x80428..@0x807e8) whenever the quest
 *  box renders (kept off the early-return finish frames @0x82bdc/@0x82cc0). */
export function describeRoP3SurveyQ(/** @type {any} */ st, /** @type {any} */ data, /** @type {any} */ maxFrame, /** @type {any} */ lcd = ROP3_SCREEN, /** @type {any} */ opts = {}) {
  const { W, H, CX, CY } = xy(lcd);
  const N = ROP3_SURVEYQ;
  /** @type {any[]} */ const draws = [];
  const bgDrawn = clampCell(st.bgCell, maxFrame('TITLE', 6));
  draws.push({ kind: 'clear', x: 0, y: 0, w: W, h: H, color: '#000000' });
  draws.push({ kind: 'sprite', sprite: 'TITLE', action: 6, dir: 0, cell: bgDrawn, x: CX, y: CY, flags: 0x12 });
  draws.push({ kind: 'udgra' });
  const next = {
    ...st, bgCell: (bgDrawn + ((st.frame & 1) === 0 ? 1 : 0)) & 0xff,
    menus: [{ ...st.menus[0] }, { ...st.menus[1] }],
  };
  /** @type {any} */ let event = null;
  /** @type {any} */ let args = N.full;
  let cursor = true;
  if (s8(st.state) === 1) {
    surveyQSetState(next, 2); // 1-frame state (see doc comment)
  } else if (s8(st.state) === 2) {
    next.frm = (s8(st.frm) + 1) & 0xff; // @0x82ba4
    if (s8(next.frm) > 4) {
      if (s8(st.num) !== 0) {
        event = { verdict: 'net', conn: null, state: [0, 6], connect: null, free: true }; // @0x82cc0
        return { kind: 'rop3-survey-q', draws, next, event };
      }
      next.num = 1; surveyQSetState(next, 0); // @0x82bdc second question
      return { kind: 'rop3-survey-q', draws, next, event };
    }
    args = N.state2[s8(next.frm)];
    cursor = false; // r7=0xff skips the cursor @0x82ac8
  }
  const { qid, aids } = surveyQIds(st, opts?.policy ?? st?.policy ?? null);
  const menu = st.menus[s8(st.num)];
  const QB = N.questBox;
  const qx = CX - 0x71;
  const qy = CY + N.quest.dy;
  draws.push({ kind: 'gbm', record: QB.record, child: 1, x: qx, y: qy, anchor: 9, flip: 0x10 });
  draws.push({ kind: 'gbm', record: QB.record, child: 1, x: qx + QB.w1, y: qy, anchor: 9, flip: 8 });
  draws.push({ kind: 'gbm', record: QB.record, child: 1, x: qx, y: qy + QB.h0 + QB.h1, anchor: 9, flip: 4 });
  draws.push({ kind: 'gbm', record: QB.record, child: 1, x: qx + QB.w1 + (QB.w1 >> 1), y: qy + QB.h0 + QB.h1 + (QB.h1 >> 1), anchor: 0x12, flip: 0x0c });
  draws.push({ kind: 'rect', x: CX - 0x72 + QB.w0, y: qy + QB.h1, w: QB.bodyW, h: QB.h0, color: QB.fillColor });
  draws.push({ kind: 'gbm', record: QB.record, child: 0, x: CX - 0x72, y: qy + QB.h1, anchor: 9, flip: 0x10 });
  draws.push({ kind: 'gbm', record: QB.record, child: 0, x: CX + 0x6d, y: qy + QB.h1, anchor: 9, flip: 8 });
  draws.push({ kind: 'gbm', record: 'i/MGR_MM', child: N.badge.firstChild + s8(st.num), x: CX + N.badge.dx + N.badge.xAdd, y: CY + N.badge.dy + N.badge.yAdd, anchor: 9 });
  draws.push({ kind: 'rect', x: CX + N.rule.dx + N.rule.xAdd, y: CY + N.rule.dy + N.rule.yAdd, w: N.rule.w, h: N.rule.h, color: N.rule.color });
  if (args.questAlpha !== 0) {
    draws.push({
      kind: 'hfpage', bank: N.bank, id: qid, text: data.quest, alpha: args.questAlpha,
      x: CX + N.quest.dx, y: CY + N.quest.dy + N.quest.yAdd, w: N.quest.w,
      color: N.quest.color, from: 0, lines: 99,
    });
  }
  for (let i = 0; i < N.rows; i += 1) {
    const y = N.answer.y0 + N.answer.stride * i;
    const x = N.answer.x;
    const selected = menu.curSel === i;
    /** @type {any} */ const pal = selected ? N.answer.sel : N.answer.uns;
    if (selected) {
      // DM_DrawRectAlphaRGB @0x394c8 = four DM_FillRectAlphaRGB edges (hollow rect).
      draws.push({ kind: 'fillAlpha', x, y, w: N.answer.w, h: 1, pct: args.pct, color: pal.blend });
      draws.push({ kind: 'fillAlpha', x, y: y + N.answer.h - 1, w: N.answer.w, h: 1, pct: args.pct, color: pal.blend });
      draws.push({ kind: 'fillAlpha', x, y, w: 1, h: N.answer.h, pct: args.pct, color: pal.blend });
      draws.push({ kind: 'fillAlpha', x: x + N.answer.w - 1, y, w: 1, h: N.answer.h, pct: args.pct, color: pal.blend });
      draws.push({ kind: 'fillAlpha', x: x + 1, y: y + 1, w: N.answer.w - 2, h: N.answer.h - 2, pct: args.pct, color: pal.alpha });
    } else {
      draws.push({ kind: 'fillAlpha', x, y, w: N.answer.w, h: N.answer.h, pct: args.pct, color: pal.alpha });
    }
    draws.push({ kind: 'border', x: x + N.answer.check.dx, y: y + N.answer.check.dy, w: N.answer.check.w, h: N.answer.check.h, t: 2, color: pal.border, pct: args.pct });
    if (args.answerAlpha !== 0) {
      draws.push({
        kind: 'hftext', bank: N.bank, id: aids[i], text: data.answers[i] ?? '',
        x: x + N.answer.text.dx, y: y + N.answer.text.dy, color: N.answer.text.color, anchor: 0,
      });
    }
    if (cursor && selected) {
      const max = maxFrame('GUI', 0);
      const drawn = clampCell(st.cursorCell, max);
      draws.push({ kind: 'sprite', sprite: 'GUI', action: 0, dir: 0, cell: drawn, x: x + N.cursor.dx, y: y + N.cursor.dy, flags: N.cursor.flags });
      next.cursorCell = (drawn + 1) & 0xff;
    }
  }
  draws.push({ kind: 'gbm', record: 'i/MGR_GUI', child: s8(st.num) !== 0 ? N.plate.childYes : N.plate.childNo, x: W, y: H, anchor: N.plate.anchor });
  return { kind: 'rop3-survey-q', draws, next, event };
}
