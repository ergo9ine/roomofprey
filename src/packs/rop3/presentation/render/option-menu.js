// @ts-check
/*
 * RoP3 option pages — OptMainMenu (the in-game "환경설정" leaf) and its three
 * sub-pages Sound / Graphics / Speed: the page state machine (keys + touch)
 * and the per-frame draw lists, both pinned to guest3.arm32 and replayed
 * against Unicorn vectors (tools/rop-audit/rop3-optmenu-cpu.py ->
 * tests/fixtures/rop3-parity-title-menu/optmenu-vectors.json).
 *
 * The Android build runs with `_isSndVolOnOffMode` = 1 (MainFrame_Initialize
 * @0x6e68c `mov r6,#1` / @0x6e6d8 `strb r6,[_isSndVolOnOffMode]`): the Sound
 * page row 0 ("음량") is an ON/OFF checkbox (OptMainMenu_keyLR @0x53e1c eor
 * arm @0x53e54..0x53e64), the level-slider arm is dead on the phone.
 *
 * `_iOptionSel` cells (OptMainMenu_setValue @0x53cb4 dispatch, setFirst
 * @0x53d50 factory values with the on/off arm @0x53e00 -> row 0 := 1):
 *   0 음량 (SM_SetVolume)  1 배경음 (SM_SetPlayBGM)  2 효과음 (SM_SetPlayEff)
 *   3 전경효과  4 원경효과  5 기타효과 (Graphics page, no setValue arm)
 *   6 게임속도 (MyTimer_changeDefaultFps(_iOptionSpeed[v]))  7 스크롤
 *   8 메뉴 속도  9 진동 (SM_SetVibrator; afterSetValue SM_Vibrator(500)).
 */

import { applyRoP3Patch } from '../../domain/patches/policy.js';

export const /** @type {any} */ ROP3_OPTION_MAX_SEL = Object.freeze([6, 2, 2, 2, 2, 2, 5, 2, 2, 2]); // _iOptionMaxSel @0xa8078
export const /** @type {any} */ ROP3_OPTION_FIRST = Object.freeze([1, 1, 1, 1, 1, 1, 4, 1, 0, 1]); // setFirst @0x53d50 (on/off arm @0x53e00)
export const /** @type {any} */ ROP3_OPTION_SPEED = Object.freeze([7, 10, 13, 16, 19]); // _iOptionSpeed_Set1 @0xa80f8 -> _iOptionSpeed (MainFrame_Initialize @0x6e69c)

/* Rows per page (MenuFrame_setMenu counts: OptMainMenu_OnMsgOpen @0x557d8 4
 *  in game / @0x558b0 5 outside; the sub-pages @0x53acc/@0x52ef0/@0x52de4 3). */
export const /** @type {any} */ ROP3_OPT_ROWS = Object.freeze({ main: 4, snd: 3, grp: 3, spd: 3 });
/** Sub-page header / row / description text ids (bank 0 = t/T_SYS). */
export const /** @type {any} */ ROP3_OPT_TEXT = Object.freeze({
  main: { rows: 2 },
  snd: { head: 2, rows: 7, desc: 0x1c },
  grp: { head: 3, rows: 10, desc: 0x1f },
  spd: { head: 4, rows: 13, desc: 0x22 },
});

const s8 = (/** @type {any} */ v) => (v << 24) >> 24;

/* OptMainMenu_keyLR @0x53e1c: LEFT (-3 / '4') steps -1, anything else +1,
 *  modulo _iOptionMaxSel; with _isSndVolOnOffMode cell 0 toggles (eor 1). */
export function rop3OptKeyLR(/** @type {any} */ sel, /** @type {any} */ idx, /** @type {any} */ key, /** @type {any} */ { onoff = 1 } = {}) {
  const left = key === -3 || key === 0x34;
  if (onoff && idx === 0) return (sel[0] ^ 1) & 0xff;
  const max = ROP3_OPTION_MAX_SEL[idx];
  return left ? (sel[idx] + max - 1) % max : (sel[idx] + 1) % max;
}

/** A fresh option-page state. `sel` = the live _iOptionSel copy (10 cells). */
export function createRoP3OptState(/** @type {any} */ { sel = ROP3_OPTION_FIRST, inGame = true, onoff = 1 } = {}) {
  return {
    page: 'main', inGame, onoff,
    cur: { main: 0, snd: 0, grp: 0, spd: 0 },
    sel: [...sel],
    befSel: [...sel], // _iOptBefSel (OptMainMenu_synch @0x52308)
    cm: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], // _cEffSprMot[0..4] {action, cell}
  };
}

const cmSet = (/** @type {any} */ st, /** @type {any} */ slot, /** @type {any} */ action) => { st.cm[slot] = [s8(action), 0]; }; // MenuFrame_changeCMCursorEff @0x77258

/* MenuFrame_keyUpDown @0x77970 -> MenuFrame_shiftRow @0x7784c (one column):
 *  -1 / '2' step up, -2 / '8' step down, both wrapping over the rows. */
function shiftRow(/** @type {any} */ cur, /** @type {any} */ rows, /** @type {any} */ key) {
  if (key === -1 || key === 0x32) return cur >= 1 ? cur - 1 : rows - 1;
  if (key === -2 || key === 0x38) return cur < rows - 1 ? cur + 1 : 0;
  return cur;
}

/* OptMainMenu_OnMsgOpen(full) @0x557a8: full -> setMenu(4 in game @0x557d8 /
 *  5 outside @0x558b0) + changePaperState(9 in game @0x557ec / 0x0f outside
 *  @0x558c4) + synch; else changeGmUiState(9) in game / changePaperState(0x11)
 *  outside (@0x558a0); both changeCMCursorEff(0, 1) + (1, 2*sel[9]+0xf). */
export function rop3OptOpenMain(/** @type {any} */ st, /** @type {any} */ full, /** @type {any} */ calls = []) {
  st.page = 'main';
  if (full) {
    st.cur.main = 0;
    calls.push(['GameMenu_changePaperState', st.inGame ? 9 : 0x0f]); // in game @0x557ec; out of game @0x558c4 (the opening slide)
    st.befSel = [...st.sel];
  } else if (st.inGame) {
    calls.push(['GameMenu_changeGmUiState', 9]);
  } else {
    calls.push(['GameMenu_changePaperState', 0x11]);
  }
  cmSet(st, 0, 1);
  cmSet(st, 1, 2 * st.sel[9] + 0xf);
  return calls;
}

/* Sub-page OnMsgOpen: OptSndMenu @0x53aac (res_freeBGMSound + SM_StopSound
 *  first, CMEff 2..4 from cells 0..2: on/off (sel?0x11:0xf), 2*v+0xf),
 *  OptGrpMenu @0x52ee4 (CMEff 2..4 = 2*sel[3..5]+0xf), OptSpdMenu @0x52dd8
 *  (CMEff 2 = 0x13, 3/4 = 0xd). setMenu(3) resets the cursor, the paper
 *  opens 0xa (0x11 outside), CMEff 0 = 3, 1 = 0xb. */
export function rop3OptOpenSub(/** @type {any} */ st, /** @type {any} */ page, /** @type {any} */ calls = []) {
  if (page === 'snd') calls.push(['res_freeBGMSound'], ['SM_StopSound']);
  st.page = page;
  st.cur[page] = 0;
  calls.push(['GameMenu_changePaperState', st.inGame ? 0x0a : 0x11]);
  cmSet(st, 0, 3);
  cmSet(st, 1, 0xb);
  if (page === 'snd') {
    cmSet(st, 2, st.onoff ? (st.sel[0] ? 0x11 : 0xf) : 0x13);
    cmSet(st, 3, 2 * st.sel[1] + 0xf);
    cmSet(st, 4, 2 * st.sel[2] + 0xf);
  } else if (page === 'grp') {
    for (let i = 0; i < 3; i += 1) cmSet(st, 2 + i, 2 * st.sel[3 + i] + 0xf);
  } else {
    cmSet(st, 2, 0x13); cmSet(st, 3, 0xd); cmSet(st, 4, 0xd);
  }
  return calls;
}

/**
 * @param {any} idx
 * @param {any} v
 * @returns {any}
 */
function optEditCellValue(idx, v) {
  if (idx === 6) return ROP3_OPTION_SPEED[v];
  if (idx === 0) return v;
  return v ? 1 : 0;
}

/* keyLR + setValue @0x53cb4 + afterSetValue @0x53c64 as a call trace. */
function editCell(/** @type {any} */ st, /** @type {any} */ idx, /** @type {any} */ key, /** @type {any} */ calls) {
  const v = rop3OptKeyLR(st.sel, idx, key, { onoff: st.onoff });
  st.sel[idx] = v;
  const /** @type {any} */ SET = { 0: 'SM_SetVolume', 1: 'SM_SetPlayBGM', 2: 'SM_SetPlayEff', 6: 'MyTimer_changeDefaultFps', 9: 'SM_SetVibrator' };
  if (SET[idx]) calls.push([SET[idx], optEditCellValue(idx, v)]);
  if (idx === 0 || ((idx === 1 || idx === 2) && v === 1)) calls.push(['SM_PlayMenu']);
  if (idx === 9) calls.push(['SM_Vibrator', 0x1f4]);
  return v;
}

/* OptMainMenu_outMenu @0x5343c -> ifChangeThenSave @0x533d4 (GameData_saveType(4)). */
function outMenu(/** @type {any} */ st, /** @type {any} */ calls) {
  if (st.sel.some((/** @type {any} */ v, /** @type {any} */ i) => v !== st.befSel[i])) calls.push(['GameData_saveType', 4]);
}

/* DetailMenu_Close @0x59224 (in game): a settled sheet (6/0xd/0x11) hands
 *  back to the tab strip (GameMenu_OnMsgOpen(tab, 0) + changeGmUiState(3));
 *  every arm then GameMenu_closePaperMot. */
function detailClose(/** @type {any} */ paperMot, /** @type {any} */ calls) {
  if (paperMot === 6 || paperMot === 0x0d || paperMot === 0x11) calls.push(['GameMenu_OnMsgOpen'], ['GameMenu_changeGmUiState', 3]);
  calls.push(['GameMenu_closePaperMot']);
}

/*
 * One key on the current page (the four *_KeyPressed handlers). `paperMot`
 * gates every handler (GameMenu_isMovingPaperMot @0x520b4: a moving sheet
 * drops the key). Returns the native call trace (name + first argument) the
 * host executes; the page state (cursor, cells, CMEff slots) is updated in
 * place.
 */
function rop3OptKeyMain(/** @type {any} */ st, /** @type {any} */ key, /** @type {any} */ paperMot, /** @type {any} */ calls, /** @type {any} */ policy) {
  if (key === -16) {
    outMenu(st, calls);
    if (st.inGame) detailClose(paperMot, calls); else calls.push(['MainMenu_OnMsgOpen']);
  } else if (key === -5 || key === 0x35) {
    return rop3OptSelect(st, st.cur.main, calls, policy ?? null);
  } else if (key === -1 || key === -2 || key === 0x32 || key === 0x38) {
    st.cur.main = shiftRow(st.cur.main, st.inGame ? 4 : 5, key);
    cmSet(st, 0, 0);
  } else if (key === 0x31 || key === 0x33) {
    outMenu(st, calls);
    calls.push(['GameMenu_LeftRight', key]);
  }
  return calls;
}
function rop3OptBack(/** @type {any} */ st, /** @type {any} */ paperMot, /** @type {any} */ calls) {
  if (st.page === 'snd') {
    if (st.inGame) calls.push(['SM_getPlayBgIdx'], ['SM_loadBgSoundClip'], ['SM_PlayBg', 1]);
    calls.push(['SM_getPlayBgIdx'], ['SM_loadBgSoundClip'], ['SM_PlayBg', 1]);
  }
  rop3OptOpenMain(st, false, calls);
  if (st.inGame) detailClose(paperMot, calls);
}
function rop3OptKeySubSnd(/** @type {any} */ st, /** @type {any} */ key, /** @type {any} */ calls) {
  const cur = st.cur.snd;
  if (key === -1 || key === -2 || key === 0x32 || key === 0x38) {
    calls.push(['SM_StopSound']);
    st.cur.snd = shiftRow(cur, 3, key);
    cmSet(st, 0, 2);
  } else if (key === -5 || key === 0x35) {
    if (st.onoff && cur === 0) {
      const v = editCell(st, 0, -4, calls);
      cmSet(st, 2, v ? 0x10 : 0xe);
    } else if (cur > 0) {
      const v = editCell(st, cur, -4, calls);
      cmSet(st, cur + 2, 2 * v + 0xe);
    }
  } else if (key === -3 || key === -4 || key === 0x34 || key === 0x36) {
    if (!st.onoff && cur === 0) {
      calls.push(['SM_StopSound']);
      editCell(st, 0, key, calls);
      cmSet(st, 2, 0x12);
    }
  }
  return calls;
}
function rop3OptKeySubGrpSpd(/** @type {any} */ st, /** @type {any} */ key, /** @type {any} */ page, /** @type {any} */ calls) {
  const ud = key === -1 || key === -2 || key === 0x32 || key === 0x38;
  if (page === 'grp') {
    if (ud) {
      st.cur.grp = shiftRow(st.cur.grp, 3, key);
      cmSet(st, 0, 2);
    } else if (key === -5 || key === 0x35) {
      const cur = st.cur.grp;
      const v = editCell(st, cur + 3, -4, calls);
      cmSet(st, cur + 2, 2 * v + 0xe);
    }
    return calls;
  }
  if (ud) {
    st.cur.spd = shiftRow(st.cur.spd, 3, key);
    cmSet(st, 0, 2);
  } else if (key === -3 || key === -4 || key === 0x34 || key === 0x36) {
    const cur = st.cur.spd;
    editCell(st, cur + 6, key, calls);
    cmSet(st, cur + 2, cur !== 0 ? 0xc : 0x12);
  }
  return calls;
}
export function rop3OptKey(/** @type {any} */ st, /** @type {any} */ key, /** @type {any} */ { paperMot, isMoving, policy = null } = {}) {
  const /** @type {any} */ calls = [];
  if (isMoving(paperMot)) return calls;
  const page = st.page;
  if (page === 'main') return rop3OptKeyMain(st, key, paperMot, calls, policy);
  if (key === -16) {
    rop3OptBack(st, paperMot, calls);
    return calls;
  }
  if (page === 'snd') return rop3OptKeySubSnd(st, key, calls);
  return rop3OptKeySubGrpSpd(st, key, page, calls);
}

/* OptMainMenu_select @0x556d0: rows 0/1/2 open Sound/Graphics/Speed (+
 *  changeGmUiState(7) in game), row 3 toggles 진동 (keyLR(9, -4) +
 *  changeCMCursorEff(1, 2*v+0xe)), row 4 (outside) is the NetMenu. */
export function rop3OptSelect(/** @type {any} */ st, /** @type {any} */ row, /** @type {any} */ calls = [], /** @type {any} */ policy = null) {
  if (row === 0 || row === 1 || row === 2) {
    rop3OptOpenSub(st, row === 0 ? 'snd' : row === 1 ? 'grp' : 'spd', calls);
    if (st.inGame) calls.push(['GameMenu_changeGmUiState', 7]);
  } else if (row === 3) {
    const v = editCell(st, 9, -4, calls);
    cmSet(st, 1, 2 * v + 0xe);
  } else if (row === 4) {
    if (applyRoP3Patch(policy ?? st?.policy ?? null, 'ROP3-B29', 'optmenu:row4SaveOptions', {})) {
      outMenu(st, calls);
    }
    calls.push(['SM_ReleaseMenuSnd'], ['NetMenu_setConnType', 7], ['NetMenu_changeNetState', 1, 0x1e]); // @0x55780-@0x55798 (SM_ReleaseMenuSnd = bx lr @0x8a1a8)
  }
  return calls;
}

/** The act bands of each page's checkTouchPoint (in game). */
export const /** @type {any} */ ROP3_OPT_ACTS = Object.freeze({
  // OptMainMenu_checkTouchPoint @0x55e38: 15000..15003 the other tabs
  // (15003 -> GameMenu_select(4) @0x55f8c), 15004 -> -16, rows 15005..15008.
  main: { tabs: 15000, cancel: 15004, row0: 15005 },
  // OptSndMenu_checkTouchPoint @0x538f0: 15005/15006 the row-0 arrows (-3/-4),
  // 15011 row 0, 15012/15013 rows 1/2, 15004 -> -16.
  snd: { cancel: 15004, left: 15005, right: 15006, row0: 15011, row1: 15012 },
  // OptGrpMenu_checkTouchPoint @0x525f8: rows 15004..15006, 15007 -> -16.
  grp: { cancel: 15007, row0: 15004 },
  // OptSpdMenu_checkTouchPoint @0x52458: 15005/15006 the speed arrows,
  // 15012 row 0, 15013/15014 rows 1/2 (cursor row -> -4), 15004 -> -16.
  spd: { cancel: 15004, left: 15005, right: 15006, row0: 15012, row1: 15013 },
});

/** The act bands out of game (_bInGame 0; td/T_D_MM pages ROP3_OPT_TD_PAGES_OUT) — Unicorn over
 *  the same four checkTouchPoint routines: no tab acts, cancel 15000 on every page, the main page's
 *  five rows from 15001. */
export const /** @type {any} */ ROP3_OPT_ACTS_OUT = Object.freeze({
  main: { cancel: 15000, row0: 15001 },
  snd: { cancel: 15000, left: 15001, right: 15002, row0: 15007, row1: 15008 },
  grp: { cancel: 15000, row0: 15001 },
  spd: { cancel: 15000, left: 15001, right: 15002, row0: 15008, row1: 15009 },
});
/* stuSetPage out of game: OptMainMenu @0x55890, OptSndMenu (on/off build) @0x53c28,
 *  OptGrpMenu @0x52fd8, OptSpdMenu @0x52ea0. */
export const /** @type {any} */ ROP3_OPT_TD_PAGES_OUT = Object.freeze({ main: 0x15, snd: 0x17, grp: 0x18, spd: 0x19 });

/**
 * @param {any} arg
 * @returns {any}
 */
function rop3OptTapMain(arg) {
  const { st, act, A, calls, move } = arg;
  const rows = st.inGame ? 4 : 5;
  if (st.inGame && act >= 15000 && act <= 15003) {
    // ORIGINAL-BUG P3-S15-08: a top-tab touch calls GameMenu_select directly; OptMainMenu_outMenu/ifChangeThenSave never runs, so changed options are not saved.
    calls.push(['GameMenu_select', act === 15003 ? 4 : act - 15000]);
  } else if (act >= A.row0 && act <= A.row0 + rows - 1) {
    const r = act - A.row0;
    if (r !== st.cur.main) move(r, 0); else calls.push(['MainFrame_KeyPressed', -5]);
  } else if (act === A.cancel) {
    calls.push(['MainFrame_KeyPressed', -16]);
  }
  return calls;
}

/**
 * @param {any} arg
 * @returns {any}
 */
function rop3OptTapSndSpd(arg) {
  const { st, act, A, calls, move } = arg;
  const page = st.page;
  const arrow = act === A.left || act === A.right;
  if (arrow || act === A.row0) {
    if (st.cur[page] !== 0) {
      move(0, 2); // @0x53a64 / @0x525bc: no SM_StopSound on this arm
    } else if (act === A.left) {
      calls.push(['MainFrame_KeyPressed', -3]);
    } else if (act === A.right) {
      calls.push(['MainFrame_KeyPressed', -4]);
    } else if (page === 'snd') {
      calls.push(['MainFrame_KeyPressed', -5]);
    }
  } else if (act === A.row1 || act === A.row1 + 1) {
    const r = act - A.row1 + 1;
    if (r !== st.cur[page]) move(r, 2, page === 'snd');
    else calls.push(['MainFrame_KeyPressed', page === 'snd' ? -5 : -4]);
  } else if (act === A.cancel) {
    calls.push(['MainFrame_KeyPressed', -16]);
  }
  return calls;
}

/**
 * @param {any} arg
 * @returns {any}
 */
function rop3OptTapGrp(arg) {
  const { st, act, A, calls, move } = arg;
  if (act >= A.row0 && act <= A.row0 + 2) {
    const r = act - A.row0;
    if (r !== st.cur.grp) move(r, 2); else calls.push(['MainFrame_KeyPressed', -5]);
  } else if (act === A.cancel) {
    calls.push(['MainFrame_KeyPressed', -16]);
  }
  return calls;
}

/** One tap act on the current page. Returns the native trace: a cursor move
 *  (+ its CMEff reset) or ['MainFrame_KeyPressed', key] / ['GameMenu_select',
 *  tab] for the host to dispatch. */
export function rop3OptTap(/** @type {any} */ st, /** @type {any} */ act) {
  const /** @type {any} */ calls = [];
  const page = st.page;
  const A = (st.inGame ? ROP3_OPT_ACTS : ROP3_OPT_ACTS_OUT)[page];
  const move = (/** @type {any} */ row, /** @type {any} */ slot0Action, /** @type {any} */ stop = false) => {
    if (stop) calls.push(['SM_StopSound']);
    st.cur[page] = row;
    cmSet(st, 0, slot0Action);
  };
  if (page === 'main') return rop3OptTapMain({ st, act, A, calls, move });
  if (page === 'snd' || page === 'spd') return rop3OptTapSndSpd({ st, act, A, calls, move });
  return rop3OptTapGrp({ st, act, A, calls, move });
}

/* ------------------------------------------------------------- drawing -- */

/* MenuFrame_drawCMEff @0x78a98: SP_drawSprite(_SprCMEff, _cEffSprMot[slot])
 *  draws cell 0 when the cell is < 0 or > maxFrame, stores the drawn cell,
 *  then steps it while below maxFrame. */
function cmEff(/** @type {any} */ st, /** @type {any} */ slot, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ maxFrame, /** @type {any} */ draws) {
  const [action, cell] = st.cm[slot];
  const max = s8(maxFrame('CMEFF', action));
  const drawn = s8(cell) < 0 || s8(cell) > max ? 0 : cell;
  draws.push({ kind: 'sprite', sprite: 'CMEFF', action, dir: 0, cell: drawn, x, y, flags: 0x12, slot });
  st.cm[slot] = [action, max > s8(drawn) ? drawn + 1 : drawn];
}

const BULLET = 0x5b5b5b;
const DIM = 0x5f5b54;
const OUTLINE = 0x4e4842;

/*
 * OptMainMenu_Render @0x58b94 content (after GameMenu_drawDefaultBg; paper
 * gate 0xd in game / 0x11 outside @0x58bf4; dy = 0 / -12 @0x58bc4):
 *   x0 = CX-0x5f; row y = CY-0xd+dy+0x14*i, row 3 at CY+0x39+dy (@0x58d60),
 *   further rows +0x14; per row DM_FillRectRGB(x0-0xd, y-2, 3, 0xd, 0x5b5b5b)
 *   @0x58cd8 then t/T_SYS (i+2): the cursor row HF_DrawTextOutline white /
 *   0x4e4842 (@0x58da0), the others HF_DrawText 0x5f5b54 (@0x58d08); row 3
 *   adds Constant_drawBorderRect(x0+0x26, y-3, 0x11, 0x11, 2, 0x5b5b5b, 100)
 *   (@0x58de0) + drawCMEff(1, x0+0x28, y-1) (@0x58e50); finally drawCMEff(0,
 *   x0-6, rowY(cur)-0xb) (@0x58f0c; rows > 2 use the CY-3 base @0x58f5c).
 * `text(id)` resolves bank-0 strings. Mutates st.cm (the drawn cells).
 */
export function describeRoP3OptMain(/** @type {any} */ { st, paperMot, maxFrame, lcd, text }) {
  const /** @type {any} */ draws = [];
  const inGame = st.inGame;
  if (paperMot !== (inGame ? 0x0d : 0x11)) return draws;
  const { CX, CY } = lcd;
  const dy = inGame ? 0 : -12;
  const x0 = CX - 0x5f;
  const rows = inGame ? 4 : 5;
  const cur = st.cur.main;
  const rowY = (/** @type {any} */ i) => (i < 3 ? CY - 0xd + dy + 0x14 * i : CY + 0x39 + dy + 0x14 * (i - 3));
  for (let i = 0; i < rows; i += 1) {
    const y = rowY(i);
    draws.push({ kind: 'rect', x: x0 - 0xd, y: y - 2, w: 3, h: 0xd, color: BULLET });
    if (i === cur) draws.push({ kind: 'hftext', text: text(i + 2), x: x0, y, color: 0xffffff, outline: OUTLINE, anchor: 0 });
    else draws.push({ kind: 'hftext', text: text(i + 2), x: x0, y, color: DIM, anchor: 0 });
    if (i === 3) {
      draws.push({ kind: 'border', x: x0 + 0x26, y: y - 3, w: 0x11, h: 0x11, t: 2, color: BULLET, pct: 100 });
      cmEff(st, 1, x0 + 0x28, y - 1, maxFrame, draws);
    }
  }
  const cy = (cur > 2 ? CY - 3 : CY - 0xd) + 0x14 * cur + dy - 0xb;
  cmEff(st, 0, x0 - 6, cy, maxFrame, draws);
  return draws;
}

/* The shared sub-page head (OptSnd/Grp/Spd_Render): drawCMEff(1, CX-0x6b,
 *  CY-0xc+dy) + the white/0x4e4842 outlined title (CX-0x61, CY-0x11+dy) + its
 *  bullet (CX-0x6c, CY-0x13+dy, 3, 0xd) + the divider DM_FillRectRGB(CX-6,
 *  CY-0x15+dy, 1, 0x6a, 0x5d5952) (@0x5822c..0x582c4). */
/**
 * @param {any} st
 * @param {any} page
 * @param {any} opts3
 * @param {any} dy
 * @param {any} maxFrame
 * @param {any} text
 * @param {any} draws
 */
function subHead(st, page, { CX, CY }, dy, maxFrame, text, draws) {
  const hx = CX - 0x61; const hy = CY - 0x11 + dy;
  cmEff(st, 1, hx - 0xa, hy + 5, maxFrame, draws);
  draws.push({ kind: 'hftext', text: text(ROP3_OPT_TEXT[page].head), x: hx, y: hy, color: 0xffffff, outline: OUTLINE, anchor: 0 });
  draws.push({ kind: 'rect', x: hx - 0xb, y: hy - 2, w: 3, h: 0xd, color: BULLET });
  draws.push({ kind: 'rect', x: CX - 6, y: CY - 0x15 + dy, w: 1, h: 0x6a, color: 0x5d5952 });
}

/* The shared description box: DM_FillRectBlendingRGB(CX-0x70, CY+0x63+dy,
 *  0xe0, 0x27, 3, 0xdfdfdf) + HF_DrawText2(CX-0x66, CY+0x69+dy, 0xcc, the
 *  cursor row's description) in 0x2f2f2f (@0x58800..0x58854). */
function subDesc(/** @type {any} */ page, /** @type {any} */ cur, /** @type {any} */ { CX, CY }, /** @type {any} */ dy, /** @type {any} */ text, /** @type {any} */ draws) {
  const y = CY + 0x63 + dy;
  draws.push({ kind: 'fillBlend', x: CX - 0x70, y, w: 0xe0, h: 0x27, mode: 3, color: 0xdfdfdf });
  draws.push({ kind: 'hfpage', text: text(ROP3_OPT_TEXT[page].desc + cur), x: CX - 0x66, y: y + 6, w: 0xcc, from: 0, lines: 99, color: 0x2f2f2f });
}

/*
 * OptSndMenu_Render @0x5810c / OptGrpMenu_Render @0x57b0c / OptSpdMenu_Render
 * @0x5729c content (paper gate 0xe in game, ungated outside):
 *  - rows at (CX+0xd, CY-0xc+dy+0x16*i) (the Speed page's rows 1/2 at
 *    CY+0x26+dy+0x16*(i-1)), bullet (x-0xd, y-2, 3, 0xd), the cursor row
 *    white outlined, others 0x5f5b54; the row cursor drawCMEff(0): Sound
 *    after the rows at (CX-2, y-6), Graphics/Speed right after the cursor
 *    row's text at (CX+2, y-6);
 *  - Sound (on/off): three checkboxes Constant_drawBorderRect(CX+0x3b, y-3,
 *    0x11, 0x11, 2, 0x5b5b5b, 100) + drawCMEff(2+i, CX+0x3d, y-1);
 *  - Graphics: the same at CX+0x45 / CX+0x47;
 *  - Speed: the slider bar DM_FillRect(CX+9, CY+7+dy, 0x4d, 2) in fg
 *    0x4f4f4f, i/MGR_CM child 0xe at (CX+8, CY+3+dy) anchor 0x21, five ticks
 *    (CX+9+0x13*i, CY+5+dy, 1, 6) with drawCMEff(2, tick-7, CY+2+dy) after
 *    the selected one, the mirrored cap DM_DrawEffect(child 0xe, CX+0x57,
 *    CY+3+dy, flip 8, alpha 255, anchor 9); rows 1/2: children 4 / 2 at
 *    CX+0x48 / CX+0x65 (anchor 9) and drawCMEff(3/4, (v ? CX+0x65 :
 *    CX+0x48)-8, y-3);
 *  - the description box.
 */
export function describeRoP3OptSub(/** @type {any} */ { st, paperMot, maxFrame, lcd, text }) {
  const /** @type {any} */ draws = [];
  const inGame = st.inGame;
  // In game the page waits for the settled 0xe sheet (@0x58158); outside it
  // draws over MainMenu_drawTitle with no paper gate (@0x58168..0x58174).
  if (inGame && paperMot !== 0x0e) return draws;
  const page = st.page;
  const { CX, CY } = lcd;
  const dy = inGame ? 0 : -12;
  const cur = st.cur[page];
  // OptSndMenu_Render @0x5810c: row 0 is CY-0xc (@0x588ac), but the two lower
  // rows reserve the volume-slider gap: row 1 = CY+0x26 (@0x58afc) and row 2 =
  // CY+0x3c (@0x5888c), not the uniform +0x16. The speed page shares the same
  // gapped ladder; the graphics page keeps its uniform 0x16 rows.
  // OptSndMenu_Render @0x5810c: 0x58304..0x58330 tests _isSndVolOnOffMode (st.onoff);
  // when 1, sound rows use the uniform CY - 12 + 22*i pitch. The gapped ladder
  // belongs only to the speed page and the unused sound-slider branch (st.onoff === 0).
  const gapped = page === 'spd' || (page === 'snd' && !st.onoff);
  const rowY = (/** @type {any} */ i) => (gapped && i > 0 ? CY + 0x26 + dy + 0x16 * (i - 1) : CY - 0xc + dy + 0x16 * i);
  subHead(st, page, lcd, dy, maxFrame, text, draws);
  const rx = CX + 0xd;
  for (let i = 0; i < 3; i += 1) {
    const y = rowY(i);
    const id = ROP3_OPT_TEXT[page].rows + i;
    if (i === cur) {
      draws.push({ kind: 'hftext', text: text(id), x: rx, y, color: 0xffffff, outline: OUTLINE, anchor: 0 });
      if (page !== 'snd') cmEff(st, 0, CX + 2, y - 6, maxFrame, draws);
    } else {
      draws.push({ kind: 'hftext', text: text(id), x: rx, y, color: DIM, anchor: 0 });
    }
    draws.push({ kind: 'rect', x: rx - 0xd, y: y - 2, w: 3, h: 0xd, color: BULLET });
  }
  if (page === 'snd') cmEff(st, 0, CX - 2, rowY(cur) - 6, maxFrame, draws);
  if (page === 'snd' || page === 'grp') {
    const bx = page === 'snd' ? CX + 0x3b : CX + 0x45;
    for (let i = 0; i < 3; i += 1) {
      const y = rowY(i);
      draws.push({ kind: 'border', x: bx, y: y - 3, w: 0x11, h: 0x11, t: 2, color: BULLET, pct: 100 });
      cmEff(st, 2 + i, bx + 2, y - 1, maxFrame, draws);
    }
  } else {
    const fg = 0x4f4f4f;
    draws.push({ kind: 'rect', x: CX + 9, y: CY + 7 + dy, w: 0x4d, h: 2, color: fg, fg: true });
    draws.push({ kind: 'gbm', record: 'i/MGR_CM', child: 0xe, x: CX + 8, y: CY + 3 + dy, anchor: 0x21 });
    for (let i = 0; i < 5; i += 1) {
      const tx = CX + 9 + 0x13 * i;
      draws.push({ kind: 'rect', x: tx, y: CY + 5 + dy, w: 1, h: 6, color: fg, fg: true });
      if (i === st.sel[6]) cmEff(st, 2, tx - 7, CY + 2 + dy, maxFrame, draws);
    }
    draws.push({ kind: 'gbm', record: 'i/MGR_CM', child: 0xe, x: CX + 0x57, y: CY + 3 + dy, anchor: 9, flip: 8, alpha255: 0xff });
    for (let i = 1; i < 3; i += 1) {
      const y = rowY(i);
      draws.push({ kind: 'gbm', record: 'i/MGR_CM', child: 4, x: CX + 0x48, y, anchor: 9 });
      draws.push({ kind: 'gbm', record: 'i/MGR_CM', child: 2, x: CX + 0x65, y, anchor: 9 });
      cmEff(st, 2 + i, (st.sel[6 + i] ? CX + 0x65 : CX + 0x48) - 8, y - 3, maxFrame, draws);
    }
  }
  subDesc(page, cur, lcd, dy, text, draws);
  return draws;
}
