// @ts-check
/* GAME-PACK 3 (RoP3) in-game menu LEAVES + the two HUD-softkey leaves —
 *  Char / Keyword / KeywordDsc / **TimeLine (NEW)** / **Mission (NEW)** /
 *  **MiniMap-Goal (NEW)** / Sys / Opt / OptSnd / Help.
 *
 *  FORKED FROM src/render/rop2/{menu,secondary}.js AS STRUCTURE ONLY: every
 *  hit rect here is READ from the decoded td/ bank (`hudZoneMap`-style access
 *  via the page ids in ROP3_LEAF_PAGE_TABLE), never hardcoded. RoP2's zone
 *  constants are explicitly wrong for RoP3 (shell-surfaces.md "Reuse from
 *  RoP2"). The stu runtime semantics are the proven ones in
 *  src/resources/rop3/touch-layout.js: first-hit-wins over attached pages in
 *  attach order, setPage clears-then-attaches-one, attachPage appends,
 *  getActCode is a pure read.
 *
 *  THE BANK RULE (`_ERRATA.md` §3): `_bInGame @0xbe36c` selects the td/ BANK,
 *  not a page variant. 0 -> td/T_D_MM (act base 15000); 1 -> td/T_D_GM inside
 *  the menu (leaf act base **15004** — 15000..15003 belong to the 4-tab
 *  strip) or td/T_D_IG in the room (base 15000). Every leaf carries BOTH
 *  constant sets, offset by exactly 4. Errata §3/§8 correct the spec's census
 *  for three leaves: **MiniMap = T_D_IG page 0xc**, **Mission = T_D_IG 0xa /
 *  T_D_MM 0xf**, **TimeLine = T_D_GM 0xc+0xd** (page T_D_IG 0xb is the
 *  unreferenced `_isTimeQuick` variant and shifts every y by -12).
 *
 *  NATIVE BUGS (ROP3-B10 gated behind src/packs/rop3/domain/patches/policy.js):
 *   1. `TimeLine_timeSetCurPage @0x53f9c..@0x53fa8` reads `_iTimeCharCurIdx`
 *      against 0x1b, making its clamp-to-27 branch unreachable unless ROP3-B10
 *      is enabled (`patched` default clamps; strict original preserves quirk).
 *   2. `TimeLine_checkTouchPoint @0x5616c` calls `changeCMCursorEff` with an
 *      UNINITIALISED slot register on the column-header tap. The port passes
 *      **slot 0** (every other character-axis call site does).
 *
 *  Mission icons are TWO-state (errata §10) — the `state >= 2` dash branch in
 *  `MissionMenu_drawIcon @0x87164` is unreachable dead code over the 1-bit
 *  `_switchMission` bank and is NOT ported.
 */

import { ACT_BASE } from '../../domain/data/touch-layout.js';
import {
  ROP3_FLOOR_MAP_CNT, miniMapFloor, miniMapMot,
} from '../../domain/data/catalogs.js';
import { isRoP3PatchEnabled, fireRoP3Patch } from '../../domain/patches/policy.js';

export const /** @type {any} */ ROP3_LCD = Object.freeze({ W: 240, H: 400, CX: 120, CY: 200 });

/* ============================ page decision table ========================== */

/**
 * `_ERRATA.md` §3 selection table + §8 corrections + `_unk-touch-pages.md` §1.
 * `pages(ctx)` returns the ORDERED attached-page list for the leaf's current
 * context; `actBase` is the leaf-content act base for that bank (the +4
 * offset between T_D_GM and T_D_MM/T_D_IG — errata §3). `runtimePaging`
 * records HOW the leaf flips list pages at runtime: in-game CharMenu uses
 * detach+attach (so the tab strip survives), out-of-game uses setPage.
 * ctx: { inGame, charCur, isKeyImgShow, sndVolOnOffMode, isTimeQuick }.
 */
export const /** @type {any} */ ROP3_LEAF_PAGE_TABLE = Object.freeze({
  CharMenu: Object.freeze({
    inGame: Object.freeze({ bank: 'td/T_D_GM', actBase: ACT_BASE + 4, runtimePaging: 'detach+attach',
      pages: (/** @type {any} */ ctx) => [3, ctx.charCur >= 7 ? 5 : 4] }),
    outGame: Object.freeze({ bank: 'td/T_D_MM', actBase: ACT_BASE, runtimePaging: 'setPage',
      pages: (/** @type {any} */ ctx) => [ctx.charCur >= 7 ? 0x11 : 0x10] }),
  }),
  CharInfoMenu: Object.freeze({
    inGame: Object.freeze({ bank: 'td/T_D_GM', actBase: ACT_BASE + 4, pages: () => [6] }),
    outGame: Object.freeze({ bank: 'td/T_D_MM', actBase: ACT_BASE, pages: () => [0x12] }),
  }),
  CharDscMenu: Object.freeze({
    inGame: Object.freeze({ bank: 'td/T_D_GM', actBase: ACT_BASE + 4, pages: () => [7] }),
    outGame: Object.freeze({ bank: 'td/T_D_MM', actBase: ACT_BASE, pages: () => [0x13] }),
  }),
  KeywordMenu: Object.freeze({
    inGame: Object.freeze({ bank: 'td/T_D_GM', actBase: ACT_BASE + 4, pages: () => [8, 9] }),
    outGame: Object.freeze({ bank: 'td/T_D_MM', actBase: ACT_BASE, pages: () => [0xa] }),
  }),
  KeywordDscMenu: Object.freeze({
    inGame: Object.freeze({ bank: 'td/T_D_GM', actBase: ACT_BASE + 4,
      pages: (/** @type {any} */ ctx) => [ctx.isKeyImgShow ? 0xb : 0xa] }),
    outGame: Object.freeze({ bank: 'td/T_D_MM', actBase: ACT_BASE,
      pages: (/** @type {any} */ ctx) => [ctx.isKeyImgShow ? 0xc : 0xb] }),
  }),
  // THE THREE CORRECTED ROWS (errata §8) — the spec census put these on
  // T_D_GM; they are not:
  MiniMap: Object.freeze({
    inGame: Object.freeze({ bank: 'td/T_D_IG', actBase: ACT_BASE, pages: () => [0xc] }),
    outGame: Object.freeze({ bank: null, actBase: ACT_BASE, pages: () => {
      throw new RangeError('rop3 leaf: MiniMap has no out-of-game context (only caller is GameFrame_KeyProc key 0x39)');
    } }),
  }),
  MissionMenu: Object.freeze({
    inGame: Object.freeze({ bank: 'td/T_D_IG', actBase: ACT_BASE, pages: () => [0xa] }),
    outGame: Object.freeze({ bank: 'td/T_D_MM', actBase: ACT_BASE, pages: () => [0xf] }),
  }),
  TimeLine: Object.freeze({
    inGame: Object.freeze({ bank: 'td/T_D_GM', actBase: ACT_BASE + 4, pages: () => [0xc, 0xd] }),
    quick: Object.freeze({ bank: 'td/T_D_IG', actBase: ACT_BASE, pages: () => [0xb] }),
    // TimeLine switches on _isTimeQuick @0xbcbe2 (first arg of
    // TimeLine_OnMsgOpen), NOT on _bInGame (errata §3 still-open note).
  }),
  SysMenu: Object.freeze({
    inGame: Object.freeze({ bank: 'td/T_D_GM', actBase: ACT_BASE + 4, pages: () => [0x14, 0x15] }),
    outGame: Object.freeze({ bank: null, actBase: ACT_BASE, pages: () => {
      throw new RangeError('rop3 leaf: SysMenu is in-game only (out-of-game entry is QuitMenu)');
    } }),
  }),
  OptMainMenu: Object.freeze({
    inGame: Object.freeze({ bank: 'td/T_D_GM', actBase: ACT_BASE + 4, rows: 4, pages: () => [0xe, 0xf] }),
    outGame: Object.freeze({ bank: 'td/T_D_MM', actBase: ACT_BASE, rows: 5, pages: () => [0x15] }),
  }),
  OptSndMenu: Object.freeze({
    inGame: Object.freeze({ bank: 'td/T_D_GM', actBase: ACT_BASE + 4,
      pages: (/** @type {any} */ ctx) => [ctx.sndVolOnOffMode ? 0x11 : 0x10] }),
    outGame: Object.freeze({ bank: 'td/T_D_MM', actBase: ACT_BASE,
      pages: (/** @type {any} */ ctx) => [ctx.sndVolOnOffMode ? 0x17 : 0x16] }),
  }),
  HelpMenu: Object.freeze({
    inGame: Object.freeze({ bank: 'td/T_D_GM', actBase: ACT_BASE + 4, pages: () => [0x17] }),
    outGame: Object.freeze({ bank: 'td/T_D_MM', actBase: ACT_BASE, pages: () => [0x14] }),
  }),
  // [P3-C50] QuitGame_OnMsgOpen @0x526e8 (SysMenu_select row 3 only): `mov r0,#0x18` @0x52758 +
  // `b stuSetPage` @0x52764 — no _bInGame read; T_D_GM is the bound bank (GameMenu_LoadRes @0x590dc).
  QuitGame: Object.freeze({
    inGame: Object.freeze({ bank: 'td/T_D_GM', actBase: ACT_BASE + 4, pages: () => [0x18] }),
    outGame: Object.freeze({ bank: null, actBase: ACT_BASE, pages: () => {
      throw new RangeError('rop3 leaf: QuitGame is in-game only (SysMenu_select row 3); the out-of-game quit is QuitMenu');
    } }),
  }),
});

/* [P3-C50] QuitGame_checkTouchPoint @0x52388 act map: 15004 -> MainFrame_KeyPressed(-16) @0x523fc;
 *  15005 = the LEFT 예 button (side 0), 15006 = the RIGHT 아니오 button (side 1) — each resolves when its
 *  side is selected (MainFrame_KeyPressed(-5) @0x523f0) and otherwise moves _isQuitGame +
 *  changeCMCursorEff(0, 2) (@0x5241c-@0x52434). Anything else only resets the touch point. */
export const /** @type {any} */ ROP3_QUITGAME_TAP = Object.freeze({ 15004: 'cancel', 15005: 0, 15006: 1 });

/** Resolve one leaf's {bank, pages, actBase} for a context. The page ids are
 *  meaningless without the bank — every call carries both (touch-pages §0). */
export function leafPagePlan(/** @type {any} */ leaf, /** @type {any} */ ctx = {}) {
  const entry = ROP3_LEAF_PAGE_TABLE[leaf];
  if (!entry) throw new RangeError(`rop3 leaf: unknown leaf ${String(leaf)}`);
  if (leaf === 'TimeLine' && ctx.isTimeQuick) return { leaf, ...entry.quick, pages: entry.quick.pages(ctx) };
  const arm = ctx.inGame ? entry.inGame : entry.outGame;
  return { leaf, bank: arm.bank, actBase: arm.actBase, runtimePaging: arm.runtimePaging ?? null, pages: arm.pages(ctx) };
}

/** The CharMenu act-constant PAIRS (errata §3: every leaf carries both sets,
 *  offset by exactly 4): {cancel, row0, next, prev}. */
export const /** @type {any} */ ROP3_CHAR_ACTS = Object.freeze({
  inGame: Object.freeze({ cancel: 15004, row0: 15005, rows: 7, next: 15012, prev: 15013 }),
  outGame: Object.freeze({ cancel: 15000, row0: 15001, rows: 7, next: 15008, prev: 15009 }),
});

/* CharMenu geometry and chrome constants (CharMenu_init @0x34004 + Render @0x33f34).
 *  Reader bounds ids at 10 (cmp #0xa000000 @0x4ca14), table _enAbledCharIdx @0xb2d14.
 *  setMenu(count, 1, count) @0x34040, setPage(7) @0x34050 -> 7-row-per-page list.
 *  Percent: (CX-0x6b, CY-0x33)/100 @0x33f94..0x33fb8.
 */
export const /** @type {any} */ ROP3_CHAR_MENU = Object.freeze({
  total: 10, // reader stops at 10 ids cmp #0xa000000 @0x4ca14, table _enAbledCharIdx @0xb2d14
  rows: 7, // setPage(7) @0x34050
  cols: 1, // mov r2,#1 @0x34040
  perPage: 7,
  pages: 2, // 7 + 3
  grid: Object.freeze({
    xSub: 0x6f, // x0 = CX-0x6f @0x33528
    jobXAdd: 0x2b, // job column +0x2b @0x335b8
    ySubInGame: 0xf, // y0 = CY-0xf in-game @0x334ec
    ySubOutGame: 0x1b, // y0 = CY-0x1b out-of-game @0x33a7c
    rowPitch: 20, // 0x14 @0x33664
    rowCap: 11, // cmp r3,#0xb000000 @0x33574
  }),
  face: Object.freeze({
    xAdd: 0xf, // CX+0xf (add lr,lr,#0xf @0x33834)
    yAdd: 0x28, // CY+0x28 (add ip,ip,#0x28 @0x33808; same idiom as the CharInfo portrait @0x331a4)
    oogYAdd: 0xb, // +0xb when out-of-game (addeq ip,ip,#0xb @0x33818 after cmp r3,#0 @0x33810 — the _bInGame test; OOG face is CY+0x33, NOT CY+0xb)
    actionNorm: 20, // moveq r2,#0x14 @0x33a40
    actionSel: 21, // movne r2,#0x15 @0x33a44
    record: '_sprCharMenu', // GOT+0x988 = 0xb7828
  }),
  percent: Object.freeze({
    xSub: 0x6b, // CX-0x6b @0x33f98
    ySub: 0x33, // CY-0x33 @0x33f94 (NOT 0x32)
    denom: 100, // #0x64 @0x33fb4
    cite: 'CollMain_drawPercent(CX-0x6b, CY-0x33, _iCharCnt, 100) @0x8ccc0',
  }),
  subtitle: Object.freeze({
    bank: 5, id: 0xa, // Text(5,0xa) @0x33f60
    xAdd: 0x1c, // CX+0x1c @0x33f78
  }),
});

/** Char percent origin: (CX-0x6b, CY-0x33) / 100 DEVICE-DERIVED — never baked. */
export function charPercentXY(/** @type {any} */ CX = ROP3_LCD.CX, /** @type {any} */ CY = ROP3_LCD.CY) {
  if (!Number.isInteger(CX) || !Number.isInteger(CY)) {
    throw new RangeError(`rop3 char percent: live CX/CY required, got ${String(CX)}/${String(CY)}`);
  }
  return Object.freeze({
    x: CX - ROP3_CHAR_MENU.percent.xSub,
    y: CY - ROP3_CHAR_MENU.percent.ySub,
  });
}

/* CharMenu tap resolution per @0x33c0c:
 *  - cancel -> -16
 *  - rows 0..6 (15001..15007 / 15005..15011): idx = (cur<7?0:7) + act-row0
 *    idx >= total: ignore
 *    idx != cursor: move-cursor
 *    idx == cursor: key -5 -> CharInfoMenu_OnMsgOpen(1) @0x329c4
 *  - next (15008 / 15012) -> absolute selChar(7) @0x33db0
 *  - prev (15009 / 15013) -> absolute selChar(6) @0x33d10
 */
export function charTapOutcome(/** @type {any} */ act, /** @type {any} */ { cursor = 0, total = 10, inGame = false } = {}) {
  const acts = inGame ? ROP3_CHAR_ACTS.inGame : ROP3_CHAR_ACTS.outGame;
  if (act === acts.cancel) {
    return Object.freeze({
      kind: 'key',
      key: -16,
      to: inGame ? 'DetailMenu_Close @0x33f18' : 'CollMain_OnMsgOpen @0x33f10',
    });
  }
  if (act === acts.next) {
    const target = 7;
    if (target >= total) return Object.freeze({ kind: 'ignore' });
    return Object.freeze({ kind: 'page', to: target, page: inGame ? 5 : 0x11 });
  }
  if (act === acts.prev) {
    const target = Math.min(6, total - 1);
    return Object.freeze({ kind: 'page', to: target, page: inGame ? 4 : 0x10 });
  }
  if (act >= acts.row0 && act < acts.row0 + acts.rows) {
    const row = act - acts.row0;
    const pageStart = cursor < 7 ? 0 : 7;
    const target = pageStart + row;
    if (target >= total) return Object.freeze({ kind: 'ignore' });
    if (target !== cursor) return Object.freeze({ kind: 'move-cursor', to: target });
    return Object.freeze({
      kind: 'key',
      key: -5,
      to: 'CharInfoMenu_OnMsgOpen(1) @0x329c4',
    });
  }
  return Object.freeze({ kind: 'none' });
}

/**
 * @param {any} arg
 * @returns {any}
 */
function charFaceAction(arg) {
  const { curCharId, notShow, getSwitchChar, inGame } = arg;
  if (typeof notShow === 'function' && notShow(curCharId)) {
    return curCharId === 4 ? 1 : 0;
  }
  if (typeof getSwitchChar === 'function') {
    const sw = inGame ? ((getSwitchChar(curCharId) << 24) >> 24) : 1;
    return sw === 1 ? ROP3_CHAR_MENU.face.actionNorm : ROP3_CHAR_MENU.face.actionSel;
  }
  return ROP3_CHAR_MENU.face.actionSel;
}

/* CharMenu draw plan. Modeled from native words @0x334ac..0x33fb8. */
/**
 * @param {any} opts
 */
export function describeCharDraw({
  CX = ROP3_LCD.CX, CY = ROP3_LCD.CY, inGame = false, cursor = 0,
  charIds = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], getCharName = null, getCharJob = null,
  notShow = null, getSwitchChar = null,
} = {}) {
  if (!Number.isInteger(CX) || !Number.isInteger(CY)) {
    throw new RangeError(`rop3 char draw: live CX/CY required, got ${String(CX)}/${String(CY)}`);
  }
  const count = Math.min(charIds.length, ROP3_CHAR_MENU.total);
  const cur = Math.max(0, Math.min(count - 1, cursor | 0));
  const page = cur >= 7 ? 2 : 1;
  const start = (page - 1) * 7;
  const /** @type {any} */ ops = [];

  if (!inGame) {
    ops.push(Object.freeze({
      kind: 'text',
      x: CX + ROP3_CHAR_MENU.subtitle.xAdd,
      text: { bank: ROP3_CHAR_MENU.subtitle.bank, id: ROP3_CHAR_MENU.subtitle.id },
      cite: 'MainMenu_drawCollTitle(0xb) + Text(5,0xa) at CX+0x1c @0x33f78',
    }));
    const pct = charPercentXY(CX, CY);
    ops.push(Object.freeze({
      kind: 'percent',
      x: pct.x,
      y: pct.y,
      denom: ROP3_CHAR_MENU.percent.denom,
      value: 'openChar',
      cite: ROP3_CHAR_MENU.percent.cite,
    }));
  }

  const y0 = inGame ? CY - ROP3_CHAR_MENU.grid.ySubInGame : CY - ROP3_CHAR_MENU.grid.ySubOutGame;
  const x0 = CX - ROP3_CHAR_MENU.grid.xSub;
  const rowsOnPage = Math.min(7, count - start);
  for (let r = 0; r < rowsOnPage; r += 1) {
    const idx = start + r;
    const charId = charIds[idx];
    const y = y0 + r * ROP3_CHAR_MENU.grid.rowPitch;
    const isSel = idx === cur;
    ops.push(Object.freeze({
      kind: 'row',
      idx,
      charId,
      x: x0,
      y,
      name: typeof getCharName === 'function' ? getCharName(charId) : null,
      jobX: x0 + ROP3_CHAR_MENU.grid.jobXAdd,
      job: typeof getCharJob === 'function' ? getCharJob(charId) : null,
      selected: isSel,
    }));
  }

  const curCharId = charIds[cur];
  const faceAction = charFaceAction({ curCharId, notShow, getSwitchChar, inGame });
  const faceY = CY + ROP3_CHAR_MENU.face.yAdd + (inGame ? 0 : ROP3_CHAR_MENU.face.oogYAdd);
  ops.push(Object.freeze({
    kind: 'face',
    record: ROP3_CHAR_MENU.face.record,
    action: faceAction,
    x: CX + ROP3_CHAR_MENU.face.xAdd,
    y: faceY,
    charId: curCharId,
    cite: '_sprCharMenu @0xb7828 action 0/1/20/21 @0x33a30..0x33a44',
  }));

  return Object.freeze({ page, start, cursor: cur, total: count, ops: Object.freeze(ops) });
}

/** Origin-marker execution over a char plan: counts rows + face painted. */
export function paintCharPlan(/** @type {any} */ sink, /** @type {any} */ plan) {
  if (!sink || typeof sink.fillRect !== 'function') {
    throw new RangeError('rop3 char paint: fillRect-shaped sink required');
  }
  const /** @type {any} */ audit = { rows: 0, face: 0 };
  if (!plan || !Array.isArray(plan.ops)) return Object.freeze(audit);
  for (const d of plan.ops) {
    if (d.kind === 'row') {
      sink.fillRect(d.x, d.y, 1, 1);
      audit.rows += 1;
    } else if (d.kind === 'face') {
      sink.fillRect(d.x, d.y, 1, 1);
      audit.face += 1;
    }
  }
  return Object.freeze(audit);
}

/* ============================== CharInfoMenu =============================== */

/* CharInfoMenu acts — the decode that REFUTES "any touch closes"
 *  (CharInfoMenu_checkTouchPoint @0x323ec, base 0x3a80 = 14976): ONLY the
 *  cancel act and the ten profile-slot acts answer; every other act falls
 *  through to MainFrame_initTouchPoint @0x324d0 and does nothing.
 *  OOG: cancel 15000 (@0x3242c add #0x18), buttons 15001..15010
 *  (@0x3243c +0x19 .. @0x32444 +0x22). IG: cancel 15004 (@0x32428 +0x1c),
 *  buttons 15005..15014 (@0x32438 +0x1d .. @0x32440 +0x26). */
export const /** @type {any} */ ROP3_CHARINFO_ACTS = Object.freeze({
  inGame: Object.freeze({ cancel: 15004, button0: 15005, buttons: 10 }),
  outGame: Object.freeze({ cancel: 15000, button0: 15001, buttons: 10 }),
});

/* act -> outcome (CharInfoMenu_checkTouchPoint @0x323ec + the key outputs
 *  mvn r0,#0xf @0x324d4 (-16) / mvn r0,#4 @0x324e0 (-5)):
 *  cancel -> -16 -> CharMenu_OnMsgOpen @0x34064; the profile act on the
 *  SELECTED slot -> -5 -> CharDscMenu_OnMsgOpen @0x320e4; off-selection ->
 *  select `_charInfoMenu[0] = idx` + MenuFrame_changeCMCursorEff(0,6) @0x324c8;
 *  anything else -> 'none' (initTouchPoint tail — NOT a close). */
export function charInfoTapOutcome(/** @type {any} */ act, /** @type {any} */ { inGame = false, selected = 0 } = {}) {
  const A = inGame ? ROP3_CHARINFO_ACTS.inGame : ROP3_CHARINFO_ACTS.outGame;
  if (act === A.cancel) {
    return Object.freeze({ kind: 'key', key: -16, to: 'CharMenu_OnMsgOpen @0x34064', cite: 'mvn r0,#0xf @0x324d4' });
  }
  if (Number.isInteger(act) && act >= A.button0 && act < A.button0 + A.buttons) {
    const idx = act - A.button0;
    if (idx === selected) {
      return Object.freeze({ kind: 'key', key: -5, to: 'CharDscMenu_OnMsgOpen @0x320e4', cite: 'mvn r0,#4 @0x324e0' });
    }
    return Object.freeze({ kind: 'select', to: idx, cursorEff: 'MenuFrame_changeCMCursorEff(0,6) @0x324c8' });
  }
  return Object.freeze({ kind: 'none', cite: 'initTouchPoint tail @0x324d0 — no act, no close (any-touch-close refuted)' });
}

/* CharDscMenu acts (CharDscMenu_checkTouchPoint @0x31ebc, base 0x3a80 = 14976):
 *  inGame T_D_GM page 7: 15004 -> -16, 15005 -> -3, 15006 -> -4, 15007 -> -2, 15008 -> -1;
 *  outGame T_D_MM page 0x13: 15000 -> -16, 15001 -> -3, 15002 -> -4, 15003 -> -1, 15004 -> -2. */
export const /** @type {any} */ ROP3_CHARDSC_ACTS = Object.freeze({
  inGame: Object.freeze({ 15004: -16, 15005: -3, 15006: -4, 15007: -2, 15008: -1 }),
  outGame: Object.freeze({ 15000: -16, 15001: -3, 15002: -4, 15003: -1, 15004: -2 }),
});

export function charDscTapOutcome(/** @type {any} */ act, /** @type {any} */ { inGame = false } = {}) {
  const table = inGame ? ROP3_CHARDSC_ACTS.inGame : ROP3_CHARDSC_ACTS.outGame;
  const key = table[act];
  if (key === undefined) return Object.freeze({ kind: 'none', cite: 'initTouchPoint tail @0x31f6c' });
  return Object.freeze({ kind: 'key', key, cite: 'CharDscMenu_checkTouchPoint @0x31ebc' });
}

/** CharInfoMenu / CharDscMenu detail paint: single owner src/packs/rop3/presentation/render/details.js. */
export { describeCharInfoDraw, paintCharInfoPlan, ROP3_CHARINFO_DETAIL } from './details.js';
export { paintCharInfoPlan as paintCharInfoDetailPlan } from './details.js';
export { describeCharDscDraw, paintCharDscPlan, ROP3_CHAR_DSC_DETAIL } from './details.js';

/** KeywordMenu acts: {cancel, header0(3 icons), arrowUp, arrowDown, cell0..(7x3=21)}. */
export const /** @type {any} */ ROP3_KEYWORD_ACTS = Object.freeze({
  inGame: Object.freeze({ cancel: 15004, header0: 15005, arrows: [15008, 15009], cell0: 15010, cellCount: 21 }),
  outGame: Object.freeze({ cancel: 15000, header0: 15001, arrows: [15004, 15005], cell0: 15006, cellCount: 21 }),
});

/** KeywordDscMenu act -> {key, pageEffect} (touch-pages §1.3; the flag is read
 *  AFTER the key is dispatched — the key handler toggles _isKeyImgShow and the
 *  page swap merely follows it). */
export const /** @type {any} */ ROP3_KEYWORD_DSC_ACTS = Object.freeze({
  inGame: Object.freeze({
    15000: Object.freeze({ key: -16, pageEffect: 'if !isKeyImgShow -> setPage(0xa)' }),
    15001: Object.freeze({ ignored: true }),
    15002: Object.freeze({ ignored: true }),
    15003: Object.freeze({ ignored: true }),
    15004: Object.freeze({ key: -16 }),
    15005: Object.freeze({ key: -3 }),
    15006: Object.freeze({ key: -4 }),
    15007: Object.freeze({ key: 0x30, pageEffect: 'if isKeyImgShow -> setPage(0xb)' }),
    15008: Object.freeze({ key: -2 }),
    15009: Object.freeze({ key: -1 }),
    15010: Object.freeze({ key: -2 }),
  }),
  outGame: Object.freeze({
    15000: Object.freeze({ key: -16, pageEffect: 'if !isKeyImgShow && stuGetPage()==0xc -> setPage(0xb)' }),
    15001: Object.freeze({ key: -3 }),
    15002: Object.freeze({ key: -4 }),
    15003: Object.freeze({ key: 0x30, pageEffect: 'if isKeyImgShow -> setPage(0xc)' }),
    15004: Object.freeze({ key: -1 }),
    15005: Object.freeze({ key: -2 }),
  }),
});

/** OptMainMenu rows: in-game 4 (T_D_GM page 0xf act 15009 has NO handler —
 *  dead for this leaf), out-of-game 5 (T_D_MM page 0x15). */
export const /** @type {any} */ ROP3_OPT_ACTS = Object.freeze({
  inGame: Object.freeze({ cancel: 15004, row0: 15005, rows: 4, deadAct: 15009 }),
  outGame: Object.freeze({ cancel: 15000, row0: 15001, rows: 5 }),
});

/** HelpMenu 8 chapter cells + pane arrows (touch-pages §2.3 zone cross-check). */
export const /** @type {any} */ ROP3_HELP_ACTS = Object.freeze({
  inGame: Object.freeze({ cancel: 15004, up: 15006, down: 15005, cell0: 15007, cells: 8 }),
  outGame: Object.freeze({ cancel: 15000, up: 15001, down: 15002, cell0: 15003, cells: 8 }),
});

/* SysMenu — the four rows of t/T_GM 0..3 on T_D_GM page 0x15 (act base
 *  15004). Rows 2/3 descend into a SUB-LEAF -> tab-strip state 7
 *  (`OptMainMenu_select @0x55738` / `SysMenu_select @0x567b4/@0x567c8`). */
export const /** @type {any} */ ROP3_SYS_ROWS = Object.freeze([
  Object.freeze({ id: 0, label: { bank: 1, id: 0 }, action: 'resume' }),   // 게임복귀
  Object.freeze({ id: 1, label: { bank: 1, id: 1 }, action: 'save' }),     // 저장하기 -> SysMenu_select row 1 @0x56774 (_isNoSave gate @0x5677c)
  Object.freeze({ id: 2, label: { bank: 1, id: 2 }, action: 'help', subLeaf: true }),   // 도움말 @0x567c8
  Object.freeze({ id: 3, label: { bank: 1, id: 3 }, action: 'quit', subLeaf: true }),   // 게임종료 @0x567b4
]);

/** Generic cursor model shared by the tab strip / mission grid / keyword grid
 *  (RoP3 keeps RoP2's): tap on a NON-cursor cell moves the cursor and STOPS;
 *  only a tap on the CURRENT cell emits key -5. */
export function cursorTapOutcome(/** @type {any} */ cellIdx, /** @type {any} */ cursorIdx) {
  if (cellIdx !== cursorIdx) return Object.freeze({ kind: 'move-cursor', to: cellIdx });
  return Object.freeze({ kind: 'key', key: -5 });
}

/* ================================= Mission ================================= */

/* `MissionMenu_Init @0x87958`: setMenu(_missionMenu, 3 rows, 5 cols, 20
 *  total) + setPage(15) -> 2 pages of 15 (page 2 holds 5). `MenuFrame_
 *  getCurPage @0x77614` is cur/15+1, `getStartIdxPage @0x779fc` (page-1)*15.
 *  Grid origin (18,182), stride (40,27), cell 34x23 — the DRAW rects; the
 *  TOUCH rects are the bank zones (they differ by ~2px and that is native). */
export const /** @type {any} */ ROP3_MISSION = Object.freeze({
  cols: 5, rows: 3, perPage: 15, total: 20, pages: 2,
  origin: Object.freeze({ x: 18, y: 182 }),   // CX-0x66 / CY-0x12
  stride: Object.freeze({ x: 40, y: 27 }),    // +0x28 / +0x1b
  cell: Object.freeze({ w: 34, h: 23 }),      // 0x22 / 0x17
  rowSentinelY: ROP3_LCD.CY + 0x24,           // 236 = last row start + h (@0x87524 cmp)
  titlePlate: Object.freeze({ child: 0x15, xSub: 0x6c, ySub: 0x51 }), // i/MGR_GUI (_cGUIImage @0xbcba8, name literal @0x9ff50, rec 82), anchor 9, at (CX-0x6c @0x878cc, CY-0x51 @0x878d4) — the old baked (54,149) matched no decode
  headerBar: Object.freeze({ x: 74, y: 155, w: 92, h: 19, rgb: '#a2a09d', blend: 3 }), // in-game only
  headerLabel: Object.freeze({ x: 98, y: 171, text: { bank: 3, id: 1 }, fill: '#ffffff' }), // t/T_GAME 1
  headerCount: Object.freeze({ x: 138, y: 171, fill: '#ccc1a2', fmt: '%d/%d', denom: 20 }), // _iOpenMission/20, anchored H
  subTitle: Object.freeze({ x: 88, text: { bank: 5, id: 0xa } }), // out-of-game only, t/T_MAINM 0xa
  // CollMain_drawPercent(CX-0x6b, CY-0x32, _iOpenMission, 20) @0x8ccc0
  // (out-of-game) — DEVICE-DERIVED halves, never the baked (13,150).
  percent: Object.freeze({ xSub: 0x6b, ySub: 0x32 }),
  scrollbar: Object.freeze({ x: 188, y: 189, len: 63 }), // only when pages > 1
  detail: Object.freeze({
    bg: Object.freeze({ x: 14, y: 268, w: 212, h: 60, rgb: '#dfdfdf', blend: 3 }),
    divider: Object.freeze({ x: 14, y: 288, w: 212, h: 2, rgb: '#4c4944' }),
    title: Object.freeze({ x: 120, y: 273, fill: '#ffffff', outline: '#494949', mode: 1, clip: 240 }),
    dsc: Object.freeze({ x: 23, y: 296, w: 194, fill: '#32302d' }),
    redacted: Object.freeze({ x: 23, y: 296, w: 194, fill: '#32302d', text: { bank: 0, id: 0x18 } }), // t/T_SYS 0x18 — NOT t/T_GAME 0
  }),
  /* ERRATA §10: TWO states, not three. 0 = locked, 1 = cleared; the
   *  `state >= 2` 12x2-dash branch @0x87198 is DEAD over the 1-bit bank and
   *  is deliberately absent. Cursor border is independent of state. */
  iconStates: Object.freeze([
    Object.freeze({ name: 'locked', body: Object.freeze({ kind: 'fillBlend', w: 34, h: 23, level: 3, rgb: '#dadada' }),
      eff: Object.freeze({ slot: 0, motion: 0x0f, dx: 11, dy: 5 }) }),
    Object.freeze({ name: 'cleared', body: Object.freeze({ kind: 'borderRectBlend', w: 34, h: 23, level: 3, rgb: '#dadada', borderLevel: 3 }),
      eff: Object.freeze({ slot: 1, motion: 0x11, dx: 10, dy: 5 }) }),
  ]),
  cursorBorder: Object.freeze({ kind: 'borderRect', w: 34, h: 23, level: 3, rgb: '#dad5c5', alphaPct: 0x64 }),
  paperMot: 0x0f, paperSettle: 0x11, // GameMenu_changePaperState(0xf) @0x87ab8
});

/** Mission percent origin: (CX-0x6b, CY-0x32) DEVICE-DERIVED — never (13,150).
 *  Defaults are the ROP3_LCD halves (120/200 -> 13/150); pass live halves. */
export function missionPercentXY(/** @type {any} */ CX = ROP3_LCD.CX, /** @type {any} */ CY = ROP3_LCD.CY) {
  if (!Number.isInteger(CX) || !Number.isInteger(CY)) {
    throw new RangeError(`rop3 mission percent: live CX/CY required, got ${String(CX)}/${String(CY)}`);
  }
  return Object.freeze({ x: CX - ROP3_MISSION.percent.xSub, y: CY - ROP3_MISSION.percent.ySub });
}

/** Mission cell index for a tap act on either bank (both pages carry the SAME
 *  act numbering — one handler covers in-game and collection):
 *  cellIdx = act - 15003; newIdx = cellIdx + pageStart (pageStart = cur<15?0:15);
 *  >=20 ignored; !=cur moves the cursor only; ==cur emits -5. */
export function missionTapOutcome(/** @type {any} */ act, /** @type {any} */ { cursor } = {}) {
  if (act === 15000) return Object.freeze({ kind: 'key', key: -16 });
  if (act === 15001) return Object.freeze({ kind: 'key', key: -1 });
  if (act === 15002) return Object.freeze({ kind: 'key', key: -2 });
  if (act >= 15003 && act <= 15017) {
    const cellIdx = act - 15003;
    const pageStart = cursor < ROP3_MISSION.perPage ? 0 : ROP3_MISSION.perPage;
    const newIdx = cellIdx + pageStart;
    if (newIdx >= ROP3_MISSION.total) return Object.freeze({ kind: 'ignore' });
    if (newIdx !== cursor) return Object.freeze({ kind: 'move-cursor', to: newIdx });
    return Object.freeze({ kind: 'key', key: -5, note: 'Mission -5 resolves NOTHING (@0x87004->0x870fc) — commit is via the cursor model only' });
  }
  return Object.freeze({ kind: 'none' });
}

/* Mission key table (`MissionMenu_KeyPressed @0x86fac`, index = key+0x10,
 *  table base 0x86fd8 = key -16). While the paper moves EVERYTHING is
 *  swallowed; key 0x37 out-of-game is ignored (@0x87120). */
export function missionKeyOutcome(/** @type {any} */ key, /** @type {any} */ { inGame, paperMoving } = {}) {
  if (paperMoving) return Object.freeze({ kind: 'swallow' });
  if (key === -16 || key === 0x37) {
    if (key === 0x37 && !inGame) return Object.freeze({ kind: 'ignore' });
    return Object.freeze({ kind: 'close', to: inGame ? 'GameFrame_SetElementFunc' : 'CollMain_OnMsgOpen(0)' });
  }
  if (key === -4 || key === -3 || key === 0x34 || key === 0x36) return Object.freeze({ kind: 'keyLeftRight' });
  if (key === -2 || key === -1 || key === 0x32 || key === 0x38) return Object.freeze({ kind: 'keyUpDownRow' });
  if (key === -5 || key === 0x35) return Object.freeze({ kind: 'nothing' });
  return Object.freeze({ kind: 'none' });
}

/* Mission window: page = floor(cursor/15)+1 (1-based), start = (page-1)*15,
 *  walk 5x3 and BREAK THE ROW as soon as idx >= 20 (so page 2 draws 5 in
 *  row 0 and nothing else). `getLinePerPage @0x77644` is called at @0x874f8
 *  but its result is DISCARDED — dead, not ported. */
export function missionWindow(/** @type {any} */ cursor) {
  const page = Math.floor(cursor / ROP3_MISSION.perPage) + 1;
  const start = (page - 1) * ROP3_MISSION.perPage;
  const /** @type {any} */ cells = [];
  for (let j = 0; j < ROP3_MISSION.rows; j += 1) {
    for (let i = 0; i < ROP3_MISSION.cols; i += 1) {
      const idx = start + j * ROP3_MISSION.cols + i;
      if (idx >= ROP3_MISSION.total) break; // row-break at count sentinel
      cells.push(Object.freeze({
        idx, col: i, row: j,
        x: ROP3_MISSION.origin.x + ROP3_MISSION.stride.x * i,
        y: ROP3_MISSION.origin.y + ROP3_MISSION.stride.y * j,
      }));
    }
  }
  return Object.freeze({ page, start, cells: Object.freeze(cells) });
}

/** Mission draw plan. `getSwitch(id)` -> 0|1 (1-bit bank; values >1 are a bug
 *  and throw so no tri-state can creep in), `getMissionTitle/getMissionDsc`
 *  from catalogs3, `texts(bank,id)` from the staged banks. */
export function describeMissionDraw(/** @type {any} */ { inGame, cursor = 0, getSwitch, texts, titleOf = null, dscOf = null, CX = ROP3_LCD.CX, CY = ROP3_LCD.CY } = {}) {
  if (!Number.isInteger(CX) || !Number.isInteger(CY)) {
    throw new RangeError(`rop3 mission draw: live CX/CY required, got ${String(CX)}/${String(CY)}`);
  }
  const /** @type {any} */ ops = [];
  ops.push(Object.freeze({
    kind: 'gbm', record: 'i/MGR_GUI', child: ROP3_MISSION.titlePlate.child,
    x: CX - ROP3_MISSION.titlePlate.xSub, y: CY - ROP3_MISSION.titlePlate.ySub, anchor: 9,
    cite: 'title plate child 0x15 @0x878b4 at (CX-0x6c @0x878cc, CY-0x51 @0x878d4)',
  }));
  if (!inGame) {
    ops.push(Object.freeze({ kind: 'text', x: ROP3_MISSION.subTitle.x, mode: 'anchorH', anchor: null,
      text: texts(ROP3_MISSION.subTitle.text.bank, ROP3_MISSION.subTitle.text.id), cite: 'MainMenu_drawSubTitle @0x8792c t/T_MAINM 0xa' }));
    const pct = missionPercentXY(CX, CY);
    ops.push(Object.freeze({ kind: 'percent', x: pct.x, y: pct.y, value: 'openMission', denom: 20, cite: 'CollMain_drawPercent(CX-0x6b, CY-0x32) @0x8ccc0' }));
  } else {
    const h = ROP3_MISSION.headerBar;
    ops.push(Object.freeze({ kind: 'fillBlend', x: h.x, y: h.y, w: h.w, h: h.h, level: h.blend, rgb: h.rgb }));
    ops.push(Object.freeze({ kind: 'text', x: ROP3_MISSION.headerLabel.x, y: ROP3_MISSION.headerLabel.y, fill: ROP3_MISSION.headerLabel.fill, text: texts(3, 1), cite: 't/T_GAME (bank 3) id 1 @0x87444/0x8745c' }));
    ops.push(Object.freeze({ kind: 'countText', x: ROP3_MISSION.headerCount.x, y: ROP3_MISSION.headerCount.y, fill: ROP3_MISSION.headerCount.fill, mode: 'anchorH', anchor: null, fmt: ROP3_MISSION.headerCount.fmt, value: 'openMission', denom: ROP3_MISSION.headerCount.denom, cite: 'MC_knlSprintk("%d/%d") @0x87480, HF_DrawTextAnchorH @0x874c4 (anchor value UNPROVEN)' }));
  }
  const win = missionWindow(cursor);
  for (const cell of win.cells) {
    const state = getSwitch(cell.idx);
    if (!(state === 0 || state === 1)) throw new RangeError(`rop3 mission: switch ${cell.idx} = ${state} is not 0/1 — the tri-state dash branch is dead code and will not be drawn`);
    const icon = ROP3_MISSION.iconStates[state];
    ops.push(Object.freeze({ ...icon.body, x: cell.x, y: cell.y }));
    ops.push(Object.freeze({ kind: 'cmEff', slot: icon.eff.slot, motion: icon.eff.motion, x: cell.x + icon.eff.dx, y: cell.y + icon.eff.dy, flags: 0x12, record: 's/SPR_CM_EFF' }));
    if (cursor === cell.idx) {
      ops.push(Object.freeze({ ...ROP3_MISSION.cursorBorder, x: cell.x, y: cell.y }));
    }
  }
  if (win.page >= 1 && ROP3_MISSION.pages > 1) {
    ops.push(Object.freeze({ kind: 'scrollbar', x: ROP3_MISSION.scrollbar.x, y: ROP3_MISSION.scrollbar.y, len: ROP3_MISSION.scrollbar.len, pages: ROP3_MISSION.pages, cur: win.page, cite: 'MenuFrame_drawScrollBar @0x78304 (thumb geometry UNPROVEN)' }));
  }
  const d = ROP3_MISSION.detail;
  ops.push(Object.freeze({ kind: 'fillBlend', ...d.bg, level: d.bg.blend }));
  ops.push(Object.freeze({ kind: 'fill', x: d.divider.x, y: d.divider.y, w: d.divider.w, h: d.divider.h, rgb: d.divider.rgb }));
  if (typeof titleOf === 'function') {
    ops.push(Object.freeze({ kind: 'outlineText', x: d.title.x, y: d.title.y, clip: d.title.clip, mode: d.title.mode, fill: d.title.fill, outline: d.title.outline, text: titleOf(cursor) }));
  }
  const readable = cursor <= 4 || !!getSwitch(cursor); // redaction rule @0x87700
  if (readable && typeof dscOf === 'function') {
    ops.push(Object.freeze({ kind: 'textAnchor', x: d.dsc.x, y: d.dsc.y, w: d.dsc.w, fill: d.dsc.fill, text: dscOf(cursor), mode: 'center' }));
  } else {
    ops.push(Object.freeze({ kind: 'textAnchor', x: d.redacted.x, y: d.redacted.y, w: d.redacted.w, fill: d.redacted.fill, text: texts(d.redacted.text.bank, d.redacted.text.id), mode: 'center', cite: 't/T_SYS 0x18 redacted desc' }));
  }
  return Object.freeze({ window: win, ops: Object.freeze(ops) });
}

/* ================================= TimeLine ================================= */

/* `TimeLine_Init @0x54e00` constants for the two independent axes:
 *  (visible, total, maxStart, context) = (3,4,1,2) chars and (6,33,27,5) time. */
export const /** @type {any} */ ROP3_TIMELINE = Object.freeze({
  char: Object.freeze({ visible: 3, total: 4, maxStart: 1, ctx: 2, effSlot: 0, idleMotion: 3, moveMotion: 2 }),
  time: Object.freeze({ visible: 6, total: 33, maxStart: 27, ctx: 5, effSlot: 1, idleMotion: 0x0d, moveMotion: 0x0c }),
  bankBytes: 132, // _iTimeLData @0xbccc8 = 4*33
  bankGuard: 0x83, // `cmp r3,#0x83 / bgt skip` @0x54b04/@0x54bac — bounds the BYTE, not 4x33 logically
  paperMotMenu: 9, paperSettleMenu: 0x0d,
  paperMotQuick: 0x0f, paperSettleQuick: 0x11,
  cols: Object.freeze([0, 2, 4, 9]), // _iTimeCharData @0xa8084
  cell: Object.freeze({ x0: 47, dx: 58, y0: 196, dy: 16, w: 55, h: 15 }), // draw origins (touch zones 55x15 at x=35)
  headerX: Object.freeze([48, 106, 164]),
  labelX: 15, labelY0: 198, labelDy: 16,
  ruleColor: '#5e584f', selColor: '#3d372e', normalColor: '#575249',
  fillChild: 9, selChild: 0x0a, // i/MGR_GM
  descPanel: Object.freeze({ x: 14, y: 303, w: 215, h: 39, rgb: '#dfdfdf', blend: 3 }),
  descText: Object.freeze({ x: 19, y: 308, w: 205, fill: '#3a362f' }),
  lockedLabel: Object.freeze({ bank: 3, id: 0 }), // t/T_GAME 0 — confirms catalogs3's ROP3_TIMELINE_LOCKED_LABEL
});

/** The shared `setCurPage(init, pageOnly, key)` shape for BOTH axes (the two
 *  native functions are the same shape with different constants).
 *  axis: 'char' | 'time'. Returns {start, sel, latch} updates. */
function timelineWindowForSel(/** @type {any} */ sel, /** @type {any} */ start, /** @type {any} */ A) {
  if (sel === 0) return 0;
  if (sel === A.total - 1) return A.maxStart;
  if (start + A.visible - 1 < sel) return sel - (A.visible - 1);
  if (sel < start) return sel;
  return start;
}

function timelineInitStart(/** @type {any} */ axis, /** @type {any} */ sel, /** @type {any} */ A, /** @type {any} */ charCurIdx, /** @type {any} */ policy) {
  if (axis === 'char') return sel <= 1 ? 0 : 1;
  if (sel <= 2) return 0;
  if (isRoP3PatchEnabled('ROP3-B10', policy)) {
    const clamped = Math.min(A.maxStart, sel - 2);
    if (sel - 2 > A.maxStart) fireRoP3Patch('ROP3-B10', 'timelineSetCurPage', { timeCurIdx: sel, clamped }, policy);
    return clamped;
  }
  // ORIGINAL-BUG P3-S06-21: TimeLine_timeSetCurPage @0x53f9c..@0x53fa8
  // compares _iTimeCharCurIdx against 0x1b instead of _iTimeTimeCurIdx.
  return charCurIdx <= A.maxStart ? sel - 2 : A.maxStart;
}

function timelinePageScroll(/** @type {any} */ axis, /** @type {any} */ start, /** @type {any} */ key, /** @type {any} */ A) {
  const isDown = axis === 'time' ? (key === -2 || key === 0x38) : (key === -4 || key === 0x36);
  const isUp = axis === 'time' ? (key === -1 || key === 0x32) : (key === -3 || key === 0x34);
  if (isDown && start < A.maxStart) return start + 1;
  if (isUp && start > 0) return start - 1;
  return start;
}

function timelineCharStep(/** @type {any} */ st, /** @type {any} */ key, /** @type {any} */ A) {
  const left = key === -3 || key === 0x34;
  const right = key === -4 || key === 0x36;
  if (left && st.sel > 0) st.sel -= 1; // guard at ends, NO wrap (@0x52aec)
  else if (right && st.sel < A.total - 1) st.sel += 1;
  st.start = timelineWindowForSel(st.sel, st.start, A);
  st.effChar = A.moveMotion;
  return st;
}

export function timelineSetCurPage(/** @type {any} */ axis, /** @type {any} */ state, /** @type {any} */ { init = false, pageOnly = false, key = -9999, charCurIdx = 0, policy = null } = {}) {
  const A = axis === 'char' ? ROP3_TIMELINE.char : ROP3_TIMELINE.time;
  const /** @type {any} */ st = { ...state };
  if (init) { st.start = timelineInitStart(axis, st.sel, A, charCurIdx, policy); return st; }
  if (pageOnly) { st.start = timelinePageScroll(axis, st.start, key, A); return st; }
  if (axis === 'char') return timelineCharStep(st, key, A);
  const up = key === -1 || key === 0x32;
  const down = key === -2 || key === 0x38;
  if ((up && st.sel === 0) || (down && st.sel === A.total - 1)) {
    st.latchRelease = -2;                              // TimeLine_KeyReleased(-2) at either end
    return st;
  }
  if (up) st.sel -= 1;
  else if (down) st.sel += 1;
  st.start = timelineWindowForSel(st.sel, st.start, A);
  st.effTime = A.moveMotion;
  return st;
}

/** The guarded bank read (grid reads the WINDOW, panel reads the CURSOR):
 *  bankIdx = (charStart+i)*33 + (timeStart+j), skip when > 0x83. */
export function timelineBankIdx(/** @type {any} */ bank, /** @type {any} */ charStart, /** @type {any} */ timeStart, /** @type {any} */ i, /** @type {any} */ j) {
  const idx = (charStart + i) * ROP3_TIMELINE.time.total + (timeStart + j);
  if (idx > ROP3_TIMELINE.bankGuard) return null; // skipped, exactly like @0x54b04
  return bank[idx];
}

/** TimeLine act -> outcome. Menu variant (T_D_GM page 0xd, base 15004) and
 *  quick variant (T_D_IG page 0xb, base 15000, UP/DOWN numbering SWAPPED). */
export function timelineTapOutcome(/** @type {any} */ { quick, act, charStart, timeStart }) {
  const tabs = !quick && act >= 15000 && act <= 15003;
  if (tabs) {
    const /** @type {any} */ map = { 15000: 0, 15001: 1, 15002: 3, 15003: 4 }; // page 0xc drops the TimeLine tab
    return Object.freeze({ kind: 'tab', tab: map[act], via: 'GameMenu_select + TimeLine_ReleaseRes @0x56200/@0x56210' });
  }
  const A = quick
    ? { close: 15000, left: 15001, right: 15002, up: 15003, down: 15004, cell0: 15005, header0: 15023, label0: 15026 }
    : { close: 15004, left: 15005, right: 15006, up: 15008, down: 15007, cell0: 15009, header0: 15027, label0: 15030 };
  if (act === A.close) return Object.freeze({ kind: 'key', key: -16 });
  if (act === A.left) return Object.freeze({ kind: 'scroll', axis: 'char', key: -3 });
  if (act === A.right) return Object.freeze({ kind: 'scroll', axis: 'char', key: -4 });
  if (act === A.up) return Object.freeze({ kind: 'key', key: -1 });
  if (act === A.down) return Object.freeze({ kind: 'key', key: -2 });
  if (act >= A.cell0 && act <= A.cell0 + 17) {
    const k = act - A.cell0;
    // cells are COLUMN-major in both banks (15009..15014 = column 0, rows 0..5)
    return Object.freeze({ kind: 'cell', charSel: charStart + Math.floor(k / 6), timeSel: timeStart + (k % 6), ok: false });
  }
  if (act >= A.header0 && act <= A.header0 + 2) {
    // PORT FIX (errata §9): pass eff SLOT 0 for the char axis — native passes
    // an uninitialised register here. No row change.
    return Object.freeze({ kind: 'header', charSel: charStart + (act - A.header0), effSlot: 0, ok: false });
  }
  const labelEnd = A.label0 + 5;
  if (act >= A.label0 && act <= labelEnd) {
    return Object.freeze({ kind: 'label', timeSel: timeStart + (act - A.label0), ok: false });
  }
  return Object.freeze({ kind: 'none' });
}

/* TimeLine key table (_unk-leaves §3). KeyPressed only latches UP/DOWN while
 *  `_iKeyCode == -9999` and the paper is settled; KeyProc runs per frame:
 *  -16 close; L/R -> charSetCurPage(0,0,key) ONCE (fires once per press, the
 *  latch is cleared); UP/DOWN -> AUTO-REPEAT when held > 500 ms
 *  (`cmp r2,#0x1f4` @0x5a198), time axis only; 0x31/0x33 -> tab jump (menu);
 *  0x39 -> quick close; anything else clears the latch. */
export function timelineKeyProcOutcome(/** @type {any} */ key, /** @type {any} */ { quick, heldMs, latched } = {}) {
  if (key === -16) return Object.freeze({ kind: 'close', to: quick ? 'GameFrame_SetElementFunc' : 'DetailMenu_Close' });
  if (key === -4 || key === -3 || key === 0x34 || key === 0x36) return Object.freeze({ kind: 'charMove', repeat: false });
  if (key === -1 || key === -2 || key === 0x32 || key === 0x38) {
    if (latched && Number.isFinite(heldMs) && heldMs > 500) return Object.freeze({ kind: 'timeMove', repeat: true });
    return Object.freeze({ kind: 'timeMove', repeat: false });
  }
  if (key === 0x31 || key === 0x33) {
    if (quick) return Object.freeze({ kind: 'none' });
    return Object.freeze({ kind: 'tabJump', key });
  }
  if (key === 0x39 && quick) return Object.freeze({ kind: 'close', to: 'GameFrame_SetElementFunc' });
  return Object.freeze({ kind: 'clear-latch' });
}

const tlTimeLabel = (/** @type {any} */ rowIdx) => `${(Math.floor(rowIdx / 2) + 8) % 24}h`; // even rows only (@0x54894..@0x548c0)

function resolveTimeLineDescIdx(/** @type {any} */ bank, /** @type {any} */ idx, /** @type {any} */ paperMot, /** @type {any} */ policy) {
  // ORIGINAL-BUG P3-S12-R2-02: TimeLine_drawTimeLine @0x54cbc reads _iTimeLData[char*33+time]
  // without bounds; index 133 aliases _iGmPaperSprMot (13 / 0xd settled menu).
  if ((idx < 0 || idx > ROP3_TIMELINE.bankGuard) && isRoP3PatchEnabled('ROP3-B10', policy)) {
    fireRoP3Patch('ROP3-B10', 'describeTimeLineDraw:bounds', { idx }, policy);
    return 0xff;
  }
  if (idx === 133) return (bank[133] ?? paperMot) & 0xff;
  if (idx === 132) return (bank[132] ?? 0) & 0xff;
  const raw = bank[idx];
  return raw !== undefined ? (raw & 0xff) : 0xff;
}

function pushTimeLineChrome(/** @type {any} */ ops, /** @type {any} */ T, /** @type {any} */ charStart, /** @type {any} */ timeStart, /** @type {any} */ at) {
  for (let i = 0; i < 4; i += 1) {
    ops.push(Object.freeze({ kind: 'fill', x: 33 + 58 * i, y: at(167), w: 1, h: 12, rgb: T.ruleColor }));
    ops.push(Object.freeze({ kind: 'fill', x: 33 + 58 * i, y: at(194), w: 1, h: 97, rgb: T.ruleColor }));
  }
  if (timeStart !== 0) ops.push(Object.freeze({ kind: 'gbm', record: 'i/MGR_CM', child: 0x0f, x: 211, y: at(192), anchor: 9 }));
  if (timeStart !== T.time.maxStart) ops.push(Object.freeze({ kind: 'gbm', record: 'i/MGR_CM', child: 0x0f, x: 211, y: at(276), anchor: 9, flip: 4, via: 'DM_DrawEffect vertical mirror @0x54354' }));
  if (charStart !== 0) ops.push(Object.freeze({ kind: 'gbm', record: 'i/MGR_CM', child: 0x0e, x: 18, y: at(168), anchor: 9 }));
  if (charStart === 0) ops.push(Object.freeze({ kind: 'gbm', record: 'i/MGR_CM', child: 0x0e, x: 210, y: at(168), anchor: 9, flip: 8, via: 'DM_DrawEffect horizontal mirror @0x54488' }));
  ops.push(Object.freeze({ kind: 'fill', x: 14, y: at(183), w: 13, h: 1, rgb: T.ruleColor }));
  for (let i = 0; i < 3; i += 1) ops.push(Object.freeze({ kind: 'fill', x: 36 + 58 * i, y: at(183), w: 49, h: 1, rgb: T.ruleColor }));
  ops.push(Object.freeze({ kind: 'fill', x: 210, y: at(183), w: 12, h: 1, rgb: T.ruleColor }));
  ops.push(Object.freeze({ kind: 'fillBlend', ...T.descPanel, level: T.descPanel.blend, y: at(T.descPanel.y) }));
}

function pushTimeLineHeaders(/** @type {any} */ ops, /** @type {any} */ T, /** @type {any} */ ctx, /** @type {any} */ at) {
  const { charStart, charSel, isTabUnlocked, getCharName, texts } = ctx;
  for (let i = 0; i < 3; i += 1) {
    const col = charStart + i;
    const locked = !isTabUnlocked(col);
    const sel = col === charSel;
    const label = locked ? texts(T.lockedLabel.bank, T.lockedLabel.id) : getCharName(T.cols[col]);
    ops.push(Object.freeze({ kind: 'text', x: T.headerX[i], y: at(167), text: label, fill: sel ? T.selColor : T.normalColor, mode: 'left', width: 1000 }));
    if (sel) ops.push(Object.freeze({ kind: 'cmEff', slot: T.char.effSlot, x: T.headerX[i] - 12, y: at(159), flags: 0x12, record: 's/SPR_CM_EFF', sel }));
  }
}

function pushTimeLineCell(/** @type {any} */ ops, /** @type {any} */ T, /** @type {any} */ ctx, /** @type {any} */ cell) {
  const { bank, charStart, timeStart, charSel, timeSel, at } = ctx;
  const { i, j } = cell;
  const v = timelineBankIdx(bank, charStart, timeStart, i, j);
  if (v === null) return; // bankIdx > 0x83 guard
  const cx = T.cell.x0 + T.cell.dx * i;
  const cy = at(T.cell.y0 + T.cell.dy * j);
  if (v === 0xFF) {
    ops.push(Object.freeze({ kind: 'fill', x: cx + 14, y: cy + 7, w: 8, h: 2, rgb: T.ruleColor }));
    return;
  }
  ops.push(Object.freeze({ kind: 'gbm', record: 'i/MGR_GM', child: T.fillChild, x: cx, y: cy, anchor: 9 }));
  if (charStart + i === charSel && timeStart + j === timeSel) {
    ops.push(Object.freeze({ kind: 'gbm', record: 'i/MGR_GM', child: T.selChild, x: cx - 2, y: cy - 2, anchor: 9 }));
  }
}

/* TimeLine draw plan (`TimeLine_drawTimeLine @0x54214`, 19-element table).
 *  dy = 0 menu / -12 quick. `bank` is the 132-byte array, `getCharName`,
 *  `isTabUnlocked(tab)`, `getDsc(rowId)`, `texts(bank,id)` injected. */
export function describeTimeLineDraw(/** @type {any} */ { quick = false, charStart = 0, timeStart = 0, charSel = 0, timeSel = 0, bank, getCharName, isTabUnlocked, getDsc, texts, paperMot = 0, policy = null }) {
  const dy = quick ? -12 : 0;
  const T = ROP3_TIMELINE;
  const /** @type {any} */ ops = [];
  const at = (/** @type {any} */ y) => y + dy;
  const /** @type {any} */ ctx = { bank, charStart, timeStart, charSel, timeSel, isTabUnlocked, getCharName, texts, at };
  pushTimeLineChrome(ops, T, charStart, timeStart, at);
  pushTimeLineHeaders(ops, T, ctx, at);
  for (let j = 0; j < T.time.visible; j += 1) {
    const row = timeStart + j;
    const rowY = at(T.labelY0 + T.labelDy * j);
    if (row % 2 === 0) {
      ops.push(Object.freeze({ kind: 'text', x: T.labelX, y: rowY, text: tlTimeLabel(row), fill: row === timeSel ? T.selColor : T.normalColor, mode: 'anchorH', anchor: null, cite: 'HF_DrawTextAnchorH @0x548fc (anchor value UNPROVEN)' }));
    } else {
      ops.push(Object.freeze({ kind: 'fill', x: 14, y: rowY + 5, w: 1, h: 1, rgb: T.selColor }));
    }
    if (row === timeSel) {
      ops.push(Object.freeze({ kind: 'cmEff', slot: T.time.effSlot, x: 0, y: rowY - 4, flags: 0x12, record: 's/SPR_CM_EFF', sel: true }));
    }
    for (let i = 0; i < T.char.visible; i += 1) pushTimeLineCell(ops, T, ctx, { i, j });
  }
  const cur = resolveTimeLineDescIdx(bank, charSel * T.time.total + timeSel, paperMot, policy);
  if (cur !== 0xFF && typeof getDsc === 'function') {
    ops.push(Object.freeze({ kind: 'textAnchor', x: T.descText.x, y: at(T.descText.y), w: T.descText.w, fill: T.descText.fill, text: getDsc(cur), mode: 'center', cite: 'bank[cursor*33+slot] @0x54cbc — the CURSOR, not the window' }));
  }
  return Object.freeze({ ops: Object.freeze(ops) });
}

/* TimeLine surface render gate: menu variant draws once the paper settled at
 *  _iGmPaperSprMot == 0xd; quick variant at 0x11 (@0x58fd4/@0x58fe4). Backdrops:
 *  menu -> GameMenu_drawDefaultBg, quick -> Map_drawMap(0) + GameMenu_drawPaper(0)
 *  + title plate i/MGR_GM child 0xd at (54,149). */
export const /** @type {any} */ ROP3_TIMELINE_RENDER_GATES = Object.freeze({
  menu: Object.freeze({ paperSettle: 0x0d, backdrop: 'GameMenu_drawDefaultBg @0x58fc4' }),
  quick: Object.freeze({ paperSettle: 0x11, backdrop: 'Map_drawMap(0) + GameMenu_drawPaper(0) + gbm child 0xd @0x58fe8..@0x59034', dyShift: -12 }),
});

/* ================================= MiniMap ================================= */

/* The floor partition (errata §11) lives in catalogs3.js — shared with the
 * d/DI_08 45-row room-title space. Re-exported for the leaf API. */
export { ROP3_FLOOR_MAP_CNT, miniMapFloor, miniMapMot };

export const /** @type {any} */ ROP3_MINIMAP = Object.freeze({
  floors: 8, // i/MGR_MAP_F images 0..7, s/SPR_MAP_%02d = 949+floor
  mapFloor: Object.freeze({ x: 10, y: 122 }),   // (CX-0x6e, CY-0x4e) i/MGR_MAP_F (rec 92) image=_iMnMapFloor anchor 9
  roomTitle: Object.freeze({ x: 36, y: 130, fill: '#3b352c', height: 11, width: 1000 }), // d/DI_08 row _iMiniMapIdx
  hereSprite: Object.freeze({ x: 120, y: 218, flags: 0x12 }), // (CX, CY+0x12 @0x86a1c = 218) action = _iMnMapMotIdx
  goalPanel: Object.freeze({ bg: Object.freeze({ x: 11, y: 291, w: 215, h: 39, rgb: '#dfdfdf', blend: 3 }),
    divider: Object.freeze({ x: 11, y: 311, w: 215, h: 2, rgb: '#4c4944' }),
    title: Object.freeze({ x: 120, y: 295, fill: '#ffffff', outline: '#404040', mode: 1, clip: 240 }),
    dsc: Object.freeze({ x: 120, y: 316, w: 209, fill: '#2c2a27' }) }),
  close: Object.freeze({ child: 0x0f, x: 198, y: 279, record: 'i/MGR_GUI' }), // _cGUIImage (GOT+0x5a4 @0x86a9c = i/MGR_GUI) child 0xf, anchor 9
  offBand: Object.freeze({ x: 8, y: 177, w: 225, h: 40, rgb: '#6e685c', blend: 3 }),
  offMsg: Object.freeze({ x: 120, y: 192, text: { bank: 3, id: 2 }, width: 0x50, fill: '#b7b7b7', outline: '#494949', mode: 1 }), // t/T_GAME 2 via MenuFrame_setPopupMsg(3,2,0x50) @0x86f24
  paperMot: 0x0f, paperSettle: 0x11, // render gated on _iGmPaperSprMot == 0x11 (@0x86c20)
  missionAward: 15, // opening stamps the switch bank and checkAllMiniMapOn -> setMissionSwitch(15,1) @0x86f70
});

/** Mission/room bank constants live with the goal model in catalogs3.js —
 *  the panel is chrome-always; `getGoalPanel` there is the render contract. */
export { getGoalPanel, ROP3_GOAL_PLACEHOLDER_DASHES, setGoalIdx } from '../../domain/data/catalogs.js';

/** MiniMap input model (T_D_IG page 0xc, three zones ALL act 15000): every
 *  zone closes via -16; anything else only runs MainFrame_initTouchPoint;
 *  while the popup is up (_isMipimapOn==0 || idx==-1) the WHOLE screen is a
 *  dismiss (-5). No cursor model at all. */
export function miniMapTapOutcome(/** @type {any} */ hitAct, /** @type {any} */ { popup } = {}) {
  if (popup) return Object.freeze({ kind: 'key', key: -5, cite: 'isPointInZone(0,0,240,400) -> -16->-5 dismiss @0x86698' });
  if (hitAct === 15000) return Object.freeze({ kind: 'key', key: -16, to: 'Minimap_freeRes + GameFrame_SetElementFunc' });
  return Object.freeze({ kind: 'touchpoint-init-only' });
}

/** MiniMap draw plan. `miniMapOn` = _isMipimapOn && _iMiniMapIdx != -1;
 *  `goalPanel` is the getGoalPanel(cat, _iGoalIdx) result — chrome-always. */
export function describeMiniMapDraw(/** @type {any} */ { miniMapOn, floor, mot, roomTitle, goalPanel }) {
  const M = ROP3_MINIMAP;
  if (!miniMapOn) {
    return Object.freeze({ popup: true, ops: Object.freeze([
      Object.freeze({ kind: 'fillBlend', ...M.offBand, level: M.offBand.blend }),
      Object.freeze({ kind: 'popupMsg', x: M.offMsg.x, y: M.offMsg.y, width: M.offMsg.width, fill: M.offMsg.fill, outline: M.offMsg.outline, mode: M.offMsg.mode, text: M.offMsg.text, cite: 'MenuFrame_drawPopupOnlyMsgY @0x868d4 — t/T_GAME(3) id 2' }),
    ]) });
  }
  const /** @type {any} */ ops = [];
  ops.push(Object.freeze({ kind: 'gbm', record: 'i/MGR_MAP_F', child: floor, ...M.mapFloor, anchor: 9 }));
  if (roomTitle) ops.push(Object.freeze({ kind: 'text', x: M.roomTitle.x, y: M.roomTitle.y, width: M.roomTitle.width, fill: M.roomTitle.fill, text: roomTitle, cite: 'ItemData_getRoomTitle(d/DI_08 row _iMiniMapIdx) @0x869cc' }));
  ops.push(Object.freeze({ kind: 'sprite', sprite: `s/SPR_MAP_${String(floor).padStart(2, '0')}`, action: mot, dir: 0, cell: 0, ...M.hereSprite, flags: 0x12 }));
  // CHROME FIRST, UNCONDITIONALLY (errata §7: bg @0x86a3c + divider @0x86a70
  // run BEFORE the cmn r0,#1 test at @0x86ac4 — -1 never hides the panel):
  ops.push(Object.freeze({ kind: 'fillBlend', ...M.goalPanel.bg, level: M.goalPanel.bg.blend }));
  ops.push(Object.freeze({ kind: 'fill', ...M.goalPanel.divider }));
  if (goalPanel.placeholder) {
    for (const dash of goalPanel.dashes) ops.push(Object.freeze({ kind: 'fill', ...dash }));
  } else {
    ops.push(Object.freeze({ kind: 'outlineText', x: M.goalPanel.title.x, y: M.goalPanel.title.y, clip: M.goalPanel.title.clip, mode: M.goalPanel.title.mode, fill: M.goalPanel.title.fill, outline: M.goalPanel.title.outline, text: goalPanel.title }));
    ops.push(Object.freeze({ kind: 'textAnchor', x: M.goalPanel.dsc.x, y: M.goalPanel.dsc.y, w: M.goalPanel.dsc.w, fill: M.goalPanel.dsc.fill, mode: 'center', text: goalPanel.dsc }));
  }
  ops.push(Object.freeze({ kind: 'gbm', record: M.close.record, child: M.close.child, x: M.close.x, y: M.close.y, anchor: 9 }));
  return Object.freeze({ popup: false, ops: Object.freeze(ops) });
}

/* ====================== excluded surfaces (browser-local) ================== */

/** EXCLUDED by browser-local policy. PB-N1 implements CashMain/RankMain/
 *  CommMenu/SurveyMain/SurveyQ/InqueryMenu (./frontmenu.js), so only NetMenu
 *  (C29/PB-N2) still refuses here. */
// SB-19: the NetMenu is wired (createRoP3FrontAdapter); nothing refuses by policy
export const /** @type {any} */ ROP3_EXCLUDED_SURFACES = Object.freeze([]);
export function refuseActivation(/** @type {any} */ surface) {
  const hit = ROP3_EXCLUDED_SURFACES.find((/** @type {any} */ e) => e.surface === surface);
  return Object.freeze({ activated: false, surface, reason: hit ? hit.reason : 'not an excluded surface (route unknown)' });
}
