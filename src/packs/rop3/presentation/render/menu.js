// @ts-check
/* GAME-PACK 3 (RoP3) in-game GameMenu frame — the 5-tab strip, the blurred
 *  backdrop, and the TWO animation machines (`_ERRATA.md` §5 /
 *  `_unk-gamemenu-paper.md`).
 *
 *  MACHINE 1 — the tab strip (`s/SPR_GM_UP` = `_cSprGMenu` + `i/MGR_GM_UP`,
 *  64 actions). State `_iGmUiState` @0xbcdae (0 = inert, 1..9 live), shared
 *  frame counter `_iGmUiFrm` @0xbcd4c (ticks ONLY in states {1,2,4,5,7,9}),
 *  motion `_iGmUpUiSprMot` @0xbcc6c (s8; -1 = DRAW NOTHING), cell =
 *  `_cSprGMenu[0x40]`. Mutators: `GameMenu_changeGmUiState` @0x55430,
 *  `GameMenu_changeGmUiFrm` @0x56894, `GameMenu_changeGmUiSprMot` @0x55388
 *  (popup remap +0x11 low band / +0x0f high band), per-frame driver
 *  `GameMenu_drawUpMenu` @0x55914 (motion chain @0x559c4).
 *
 *  MACHINE 2 — the paper sheet. A SEPARATE motion-only machine: there is NO
 *  paper "state byte" — `_iGmPaperSprMot` @0xbcd4d IS the state, over
 *  `s/SPR_GM_P` / `s/SPR_GM_P_T` (`_cSprPaper`, 19 actions = motions 0..0x12)
 *  loaded by `LoadFrame_loadCommon` @0x6d658 — NOT by `GameMenu_LoadRes`.
 *  Driver `GameMenu_drawPaper` @0x55118; mutator `GameMenu_changePaperState`
 *  @0x52184 (fast-settle routing via `GameMenu_getFastPaperMot` @0x520fc when
 *  the skip-animation option is on); `GameMenu_isMovingPaperMot` @0x520b4
 *  indexes the rodata table @0x9ff88 = settled set {6,7,8,0xd,0xe,0x11,0x12}.
 *
 *  The machines interact ONLY through the per-frame draw order of
 *  `GameMenu_drawDefaultBg` @0x56a3c (1 drawBg, 2 drawPaper(1), 3 drawUpMenu
 *  (in-game), 4 caption, 5 changeGmUiFrm LAST) and the input gates
 *  (`isMovingPaperMot` swallows leaf keys; a leaf's OnMsgOpen restarts the
 *  paper). A tab activation NEVER replays the strip's open animation
 *  (`changeGmUiState(1)` has exactly one call site, @0x5917c) but ALWAYS
 *  restarts the paper (every leaf calls `GameMenu_changePaperState(n)`).
 *
 *  THE TAB STRIP ZONES ARE BANK DATA: `td/T_D_GM` page 0's five 38x38 zones
 *  at x=20,60,105,144,183 y=2 (acts 15000..15004) — see
 *  `tabStripHitMap(decodedGM)`. The per-leaf 4-tab variants (pages 3, 8, 0xc,
 *  0xe, 0x14 each drop the tab you are standing in) keep acts 15000..15003
 *  and that is WHY every T_D_GM leaf's own content acts start at 15004
 *  (errata §3); T_D_MM/T_D_IG leaf acts start at 15000.
 */

import { ACT_BASE, TOUCH_PRESS } from '../../domain/data/touch-layout.js';
import { describeRoP3OptMain, describeRoP3OptSub } from './option-menu.js';

export const ROP3_LCD = Object.freeze({ W: 240, H: 400, CX: 120, CY: 200 });

/* The five tabs, LEFT to RIGHT (GameMenu_select @0x55c68 jump table). */
export const ROP3_GM_TABS = Object.freeze([
  Object.freeze({ index: 0, leaf: 'CharMenu', open: 'CharMenu_OnMsgOpen(1) @0x55c98' }),
  Object.freeze({ index: 1, leaf: 'KeywordMenu', open: 'KeywordMenu_OnMsgOpen(1) @0x55c9c' }),
  Object.freeze({ index: 2, leaf: 'TimeLine', open: 'TimeLine_OnMsgOpen(0,1) @0x55ca0' }),
  Object.freeze({ index: 3, leaf: 'OptMainMenu', open: 'OptMainMenu_OnMsgOpen(1) @0x55ca4' }),
  Object.freeze({ index: 4, leaf: 'SysMenu', open: 'SysMenu_OnMsgOpen(1) @0x55ca8' }),
]);

/** Mission / MiniMap-Goal / QuickMenu are NOT tabs — HUD softkeys '7'/'9'/'3'
 *  (errata: MissionMenu, MiniMap and QuickMenu never appear in T_D_GM page 0
 *  and have no tab motion in `s/SPR_GM_UP`). */
export const ROP3_NOT_TABS = Object.freeze(['MissionMenu', 'MiniMap/Goal', 'QuickMenu']);

/** Tab-strip hit map straight off the decoded `td/T_D_GM` bank page 0. */
export function tabStripHitMap(/** @type {any} */ decodedGM) {
  const page = decodedGM?.pages?.[0];
  if (!page) throw new RangeError('rop3 menu: decoded T_D_GM has no page 0');
  return page.zones.map((/** @type {any} */ z, /** @type {any} */ i) => Object.freeze({
    tab: z.act - ACT_BASE, // 15000+k -> k
    act: z.act,
    leaf: ROP3_GM_TABS[i]?.leaf ?? null,
    x1: z.absX1, y1: z.absY1, x2: z.absX2, y2: z.absY2,
  }));
}

/* The 4-tab variants each leaf stands on (each drops the leaf's own tab and
 *  renumbers 15000..15003 left-to-right — `GameMenu_checkTouchPoint` maps
 *  them back; OptMainMenu's act 15003 is the FIFTH tab, @0x55f8c `mov r0,#4`). */
export const ROP3_TAB_VARIANTS = Object.freeze({
  CharMenu: Object.freeze({ page: 3, dropTab: 0, tabOfAct: Object.freeze({ 15000: 1, 15001: 2, 15002: 3, 15003: 4 }) }),
  KeywordMenu: Object.freeze({ page: 8, dropTab: 1, tabOfAct: Object.freeze({ 15000: 0, 15001: 2, 15002: 3, 15003: 4 }) }),
  TimeLine: Object.freeze({ page: 0xc, dropTab: 2, tabOfAct: Object.freeze({ 15000: 0, 15001: 1, 15002: 3, 15003: 4 }) }),
  OptMainMenu: Object.freeze({ page: 0xe, dropTab: 3, tabOfAct: Object.freeze({ 15000: 0, 15001: 1, 15002: 2, 15003: 4 }) }),
  SysMenu: Object.freeze({ page: 0x14, dropTab: 4, tabOfAct: Object.freeze({ 15000: 0, 15001: 1, 15002: 2, 15003: 3 }) }),
});

/* `_bInGame` @0xbe36c BANK selector (errata §3): 0 -> td/T_D_MM
 *  (MainMenu_initVal @0x6f730), 1 -> td/T_D_GM in the menu / td/T_D_IG in
 *  the room (MainMenu_freeRes @0x7116c). T_D_GM leaf acts start at 15004;
 *  T_D_MM and T_D_IG leaf acts start at 15000. */
export const ROP3_ACT_BASE = Object.freeze({
  'td/T_D_GM': ACT_BASE + 4, // 15004 — the 4-tab strip owns 15000..15003
  'td/T_D_MM': ACT_BASE,     // 15000
  'td/T_D_IG': ACT_BASE,     // 15000
});

/* ========================= machine 1: the tab strip ======================= */

/* s/SPR_GM_UP action map (`_unk-gamemenu-paper.md` §4): state -> base.
 *  Bases 0 and 1 are ABSOLUTE; all others are `tab + base`. -1 is NOT a base:
 *  it is `mvn r0,#0` = DRAW NOTHING (drawUpMenu @0x55950 `cmn r2,#1/beq`). */
export const GM_UI_BASES = Object.freeze({
  1: 0, 2: 1, 3: 2, 4: 2, 5: 7, 6: 0x0c, 7: 0x22, 8: 0x27, 9: 0x2c,
});

/** Frame budgets (rendered frames): state 1 -> 6, state 2 -> 5, states
 *  4/5/7/9 -> 3. The "9" of the old brief is the `cmp r2,#9` range guard. */
export const GM_UI_BUDGETS = Object.freeze({ 1: 6, 2: 5, 4: 3, 5: 3, 7: 3, 9: 3 });

/* The state transition each counting state takes when its budget expires
 *  (`changeGmUiFrm` @0x56894). State 2 tails into GameMenu_Close. */
export const GM_UI_TRANSITIONS = Object.freeze({ 1: 3, 2: 0, 4: 3, 5: 6, 7: 8, 9: 6 });

/* States in which `_iGmUiFrm` increments (@0x568b8..@0x568d8). */
export const GM_UI_COUNTING = Object.freeze([1, 2, 4, 5, 7, 9]);

/** Resting states (counter frozen; leave only via an external changeGmUiState). */
export const GM_UI_RESTING = Object.freeze([3, 6, 8]);

/*
 * The 9-state machine. `opts`:
 *  - tab: () => number (0..4)      — _gameMenu[0]
 *  - skipAnim: () => boolean       — _iOptionSel[8] @0xbcdd8 (OptGrpMenu row)
 *  - selectPopup: () => boolean    — EventMgr_isSelectPopup @0x41a30
 *  - record: parsed s/SPR_GM_UP    — for cell counts (getMaxFrame3 consumers)
 *  - onClose: () => void           — GameMenu_Close @0x5671c tail of state 2
 * All state lives in the plain fields below (errata §7 model):
 *   gmUiState / gmUiFrm / upMot / upCell.
 */
export function createGmUiMachine(/** @type {any} */ { tab = () => 0, skipAnim = () => false, selectPopup = () => false, onClose = () => {} } = {}) {
  /** @type {any} */ const m = {
    gmUiState: 0,   // _iGmUiState @0xbcdae (s8)
    gmUiFrm: 0,     // _iGmUiFrm @0xbcd4c
    upMot: -1,      // _iGmUpUiSprMot @0xbcc6c (s8; -1 = draw nothing)
    upCell: 0,      // _cSprGMenu[0x40]
    tab, skipAnim, selectPopup, onClose,
  };

  /* GameMenu_changeGmUiSprMot @0x55388 + the select-popup remap. */
  m.changeGmUiSprMot = (/** @type {any} */ mot) => {
    let v = mot | 0;
    if (m.selectPopup()) {
      const b = v & 0xff;
      if (b <= 0x10) v = v + 0x11;
      else if (b >= 0x22 && b <= 0x30) v = v + 0x0f;
    }
    m.upMot = ((v + 0x80) & 0xff) - 0x80 | 0; // s8 wrap
    m.upCell = 0;                              // strb r2,[r3,#0x40] (cell reset)
    return m.upMot;
  };

  const baseFor = (/** @type {any} */ st) => {
    if (st === 1) return 0;                    // absolute (mov r0,#0 @0x5554c)
    if (st === 2) return m.skipAnim() ? -1 : 1; // absolute, or mvn r0,#0
    if (st === 3 || st === 4) return m.tab() + 2;
    if (st === 5) return m.tab() + 7;
    if (st === 6) return m.tab() + 0x0c;
    if (st === 7) return m.tab() + 0x22;
    if (st === 8) return m.tab() + 0x27;
    if (st === 9) return m.tab() + 0x2c;
    return null;                               // 0 or >9: default slot, motion untouched
  };

  /* GameMenu_changeGmUiState @0x55430 — the prologue (frm=0, state=st) runs
   *  for EVERY state including 0; the skip-animation alt path (@0x554a0)
   *  short-circuits states 1/5/9 -> tab+0xc, 2 -> -1, 7 -> tab+0x27. */
  m.changeGmUiState = (/** @type {any} */ st) => {
    m.gmUiFrm = 0;
    m.gmUiState = st;
    if (st > 9) return;                        // bhi ret (range guard)
    if (m.skipAnim()) {
      if (st === 1 || st === 5 || st === 9) { m.changeGmUiSprMot(m.tab() + 0x0c); return; }
      if (st === 2) { m.changeGmUiSprMot(-1); return; }
      if (st === 7) { m.changeGmUiSprMot(m.tab() + 0x27); return; }
      // any other state falls back to the normal table (@0x554c0 b #0x5546c)
    }
    const base = baseFor(st);
    if (base !== null) m.changeGmUiSprMot(base);
  };

  /* GameMenu_drawUpMenu @0x55914 — one rendered frame of the strip. `maxFrame`
   *  is SP_getMaxFrame(upMot, 0) from the parsed s/SPR_GM_UP record. Returns
   *  {draw: false} when the motion is -1 (the DRAW NOTHING terminus). */
  m.drawUpMenu = (/** @type {any} */ maxFrameOf) => {
    if (m.upMot === -1) return Object.freeze({ draw: false, mot: -1, cell: m.upCell });
    const maxFrame = maxFrameOf(m.upMot);
    let cell = m.upCell;
    // SP_drawSprite clamp: out-of-range/negative draws cell 0 and RETURNS it;
    // the caller stores returned+1 (@0x5599c..@0x559a0).
    const drawn = cell < 0 || cell > maxFrame ? 0 : cell;
    m.upCell = drawn + 1;
    const res = { draw: true, mot: m.upMot, cell: drawn, chained: false };
    if (m.upCell > maxFrame) {                 // action exhausted -> motion chain
      const sl = m.selectPopup() ? 0x11 : 0;
      const sb = m.selectPopup() ? 0x0f : 0;
      const t = m.tab();
      if (m.upMot === sl) { m.changeGmUiSprMot(t + 2); res.chained = true; }
      else if (m.upMot === wrap8(t + 7 + sl)) { m.changeGmUiSprMot(t + 0x0c + sl); res.chained = true; }
      else if (m.upMot === wrap8(sl + 1)) { m.changeGmUiSprMot(-1); res.chained = true; }
      else if (m.upMot === wrap8(t + 0x22 + sb)) { m.changeGmUiSprMot(t + 0x27 + sb); res.chained = true; }
      else if (m.upMot === wrap8(t + 0x2c + sb)) { m.changeGmUiSprMot(t + 0x0c + sl); res.chained = true; }
    }
    return Object.freeze(res);
  };

  /* GameMenu_changeGmUiFrm @0x56894 — ALWAYS the last step of a menu frame
   *  (it can overwrite the drawUpMenu chain's result by re-entering
   *  changeGmUiState). Returns an event list for the host. */
  m.changeGmUiFrm = () => {
    /** @type {any[]} */ const events = [];
    const st = m.gmUiState;
    const counting = GM_UI_COUNTING.includes(st);
    if (counting) {
      if (m.skipAnim()) {
        if (st > 9) return events;
        if (st === 4 || st === 5 || st === 7 || st === 9) m.gmUiFrm = 3;
        else if (st === 2) {
          m.gmUiFrm = 5;
          m.changeGmUiState(0);
          m.onClose();
          events.push('closed');
          return events;
        } else if (st === 1) {
          m.gmUiFrm = 6;
          m.changeGmUiState(3);
          events.push('opened');
          return events;
        }
      } else {
        m.gmUiFrm = (m.gmUiFrm + 1) & 0xff;
      }
    }
    if (st > 9) return events;
    if (st === 4 || st === 5 || st === 7 || st === 9) {
      if (s8(m.gmUiFrm) === (/** @type {any} */ (GM_UI_BUDGETS))[st]) {
        m.changeGmUiState((/** @type {any} */ (GM_UI_TRANSITIONS))[st]);
        events.push(`to-${(/** @type {any} */ (GM_UI_TRANSITIONS))[st]}`);
      }
    } else if (st === 2) {
      if (s8(m.gmUiFrm) === 5) {
        m.changeGmUiState(0);
        m.onClose();
        events.push('closed');
      }
    } else if (st === 1) {
      if (s8(m.gmUiFrm) === 6) {
        m.changeGmUiState(3);
        events.push('opened');
      }
    }
    return events;
  };

  /* The complete rendered-frame step (GameMenu_drawDefaultBg @0x56a3c order
   *  without the paper — the paper is its own machine). `maxFrameOf(mot)`
   *  consults the parsed s/SPR_GM_UP (0-based cell index per action). */
  m.tickFrame = (/** @type {any} */ maxFrameOf) => {
    const strip = m.drawUpMenu(maxFrameOf);
    const events = m.changeGmUiFrm();
    return { strip, events, state: m.gmUiState, frm: m.gmUiFrm, mot: m.upMot, cell: m.upCell };
  };

  return m;
}

const s8 = (/** @type {any} */ v) => (((v + 0x80) & 0xff) - 0x80) | 0;
const wrap8 = (/** @type {any} */ v) => (((v + 0x80) & 0xff) - 0x80) | 0;

/* Backdrop alpha schedule (GameMenu_drawBg @0x55adc): the DM_BoxBlurLCD
 *  snapshot is restored (@0x55b38) then a full-screen black
 *  DM_FillRectAlphaRGB whose PERCENT alpha is state/frame dependent:
 *  state 1: frm 0 -> 20 else 40; state 2: 40 - 5*frm (40,35,30,25,20);
 *  every other state: 40. */
export function gmBackdropAlphaPct(/** @type {any} */ state, /** @type {any} */ frm) {
  if (state === 1) return frm === 0 ? 20 : 40;
  if (state === 2) return 40 - 5 * (frm | 0);
  return 40;
}

/* Caption art: tab -> `i/MGR_GM` gbm child (GameMenu_drawTitle @0x53744..
 *  0x53754), drawn at (CX-0x6e, H-0x3e) = (10, 338) anchor 9. Opaque in states
 *  3/5/6/8, cross-faded in state 4 at PERCENT min(50*frm, 100)
 *  (DM_change255Alpha 0,50,100 over frm 0,1,2), NO caption in 0/1/2/7/9. */
export const ROP3_GM_CAPTION_CHILD = Object.freeze({ 0: 0xb, 1: 0xc, 2: 0xd, 3: 0x11, 4: 0x12 });
export function gmCaption(/** @type {any} */ { tab, state, frm } = {}) {
  if (!(tab >= 0 && tab <= 4)) return null;
  if (state === 3 || state === 5 || state === 6 || state === 8) {
    return Object.freeze({ kind: 'gbm', record: 'i/MGR_GM', child: (/** @type {any} */ (ROP3_GM_CAPTION_CHILD))[tab], x: 10, y: 338, anchor: 9, alphaPct: 100 });
  }
  if (state === 4) {
    return Object.freeze({ kind: 'gbm', record: 'i/MGR_GM', child: (/** @type {any} */ (ROP3_GM_CAPTION_CHILD))[tab], x: 10, y: 338, anchor: 9, alphaPct: Math.min(50 * (frm | 0), 100) });
  }
  return null;
}

/* =========================== machine 2: the paper ========================== */

/* Paper settle chain (GameMenu_drawPaper table @0x55204 == the independently
 *  compiled GameMenu_getFastPaperMot @0x52104): motion -> settled motion,
 *  -1 = vanish. Fixed points (settled): {6,7,8,0xd,0xe,0x11,0x12} — exactly
 *  the zeros of the rodata table @0x9ff88 read by isMovingPaperMot. */
export const PAPER_CHAIN = Object.freeze({
  0: 6, 1: 7, 2: 8, 3: 7, 4: 6, 5: -1, 6: 6, 7: 7, 8: 8,
  9: 0xd, 0x0a: 0xe, 0x0b: 0xd, 0x0c: -1, 0x0d: 0xd, 0x0e: 0xe,
  0x0f: 0x11, 0x10: -1, 0x11: 0x11, 0x12: 0x12,
});

/* GameMenu_isMovingPaperMot @0x520b4: 1 for ANY motion outside 6..0x12,
 *  else the rodata byte table @0x9ff88 (0 = settled) indexed mot-6. */
export const PAPER_MOVING_TABLE = Object.freeze([0, 0, 0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0]); // motions 6..0x12
export function isMovingPaperMot(/** @type {any} */ mot) {
  if (!(mot >= 6 && mot <= 0x12)) return true; // includes -1 (hidden)
  return PAPER_MOVING_TABLE[mot - 6] === 1;
}

/** Which motion each surface opens the paper with (`_unk-gamemenu-paper.md`
 *  §4a "who sets it"). 9 = in-game leaf sheet, 0xf = overlay sheet (MiniMap /
 *  Mission / TimeLine-quick / Help / Opt), 0x11 = out-of-game settled sheet. */
export const PAPER_OPEN_MOTIONS = Object.freeze({
  CharMenu: 0, CharInfoMenu: 1, CharDscMenu: 2,
  KeywordMenu: 9, KeywordDscMenu: 0x0a, TimeLine: 9, TimeLineQuick: 0x0f,
  OptMainMenu: 9, OptSubInGame: 0x0a, SysMenu: 9, QuitGame: 0x0a, HelpMenu: 0x0a,
  MiniMap: 0x0f, MissionMenu: 0x0f, StartMenu: 0x11, OutGameOpt: 0x11,
});

/*
 * The paper machine — SEPARATE state from the strip on purpose (errata §5).
 * `opts`:
 *  - inGame: () => boolean         — draw y = CY when in-room, CY-12 outside
 *  - skipAnim: () => boolean       — _iOptionSel[8]; fast-settle routing
 *  - touchBuild: () => boolean     — _isSndVolOnOffMode @0xb3356 selects
 *                                    s/SPR_GM_P_T over s/SPR_GM_P (@0x6d658)
 *  - isClrNonePaper: () => boolean — _isClrNonePaper @0xbcdad one-shot upgrade
 */
export function createPaperMachine(/** @type {any} */ { inGame = () => true, skipAnim = () => false, touchBuild = () => true, isClrNonePaper = () => false, clearClrNonePaper = () => {} } = {}) {
  /** @type {any} */ const p = {
    paperMot: -1,   // _iGmPaperSprMot @0xbcd4d (-1 = hidden; GameMenu_OnMsgOpen starts it hidden)
    paperCell: 0,   // _cSprPaper[0x40]
    inGame, skipAnim, touchBuild, isClrNonePaper, clearClrNonePaper,
  };

  /* GameMenu_changePaperState @0x52184: writes the motion and RESETS the cell
   *  (this is what makes the paper restart on every leaf activation). The
   *  skip-animation route substitutes the settled end motion (@0x521c4 ->
   *  getFastPaperMot @0x520fc). */
  p.changePaperState = (/** @type {any} */ mot) => {
    let v = s8(mot | 0);
    if (v !== -1 && p.skipAnim() && isMovingPaperMot(v)) v = s8((/** @type {any} */ (PAPER_CHAIN))[v] ?? v);
    p.paperMot = v;
    p.paperCell = 0;
    return v;
  };

  /* GameMenu_drawPaper @0x55118 (arg 1 => y follows _bInGame; arg 0 => CY-12).
   *  `maxFrameOf(mot)` consults the parsed SPR_GM_P record. Returns the ops
   *  and the settle event. Motion -1 skips EVERYTHING — even letterboxes. */
  p.drawPaper = (/** @type {any} */ arg = 1, /** @type {any} */ maxFrameOf = () => 0) => {
    /** @type {any[]} */ const ops = [];
    /** @type {any[]} */ const events = [];
    if (p.paperMot === -1) return Object.freeze({ ops: Object.freeze(ops), events: Object.freeze(events), hidden: true });
    const y = (arg !== 0 && p.inGame()) ? ROP3_LCD.CY : ROP3_LCD.CY - 12;
    const maxFrame = maxFrameOf(p.paperMot);
    const drawn = p.paperCell < 0 || p.paperCell > maxFrame ? 0 : p.paperCell;
    p.paperCell = drawn + 1;
    ops.push(Object.freeze({
      kind: 'sprite', sprite: p.touchBuild() ? 's/SPR_GM_P_T' : 's/SPR_GM_P',
      action: p.paperMot, dir: 0, cell: drawn, x: ROP3_LCD.CX, y, flags: 0x12,
    }));
    // Letterboxes (@0x551ac/@0x552d4): top rows y<45 and y>=362 are filled 0.
    ops.push(Object.freeze({ kind: 'fill', x: 0, y: 0, w: 240, h: 45, rgb: '#000000', cite: '@0x552ac' }));
    ops.push(Object.freeze({ kind: 'fill', x: 0, y: 362, w: 240, h: 38, rgb: '#000000', cite: '@0x551b4' }));
    if (p.isClrNonePaper() && p.paperMot === 0x0f) {
      p.clearClrNonePaper(); // consumed once (@0x551bc read, cleared @0x55270)
    }
    if (p.paperCell > maxFrame) {
      // Chain-table settle (@0x55204). The `_isClrNonePaper` flag upgrades the
      // 0xf settle target from 0x11 to 0x12 (§4a: motion 12 is set by
      // drawPaper @0x55270 only when the flag is up and the motion is 0xf).
      const upgrade = p.isClrNonePaper() && p.paperMot === 0x0f;
      const next = upgrade ? 0x12 : (/** @type {any} */ (PAPER_CHAIN))[p.paperMot];
      if (next === undefined) { /* motions >0x12: default return, holds */ }
      else {
        if (upgrade) p.clearClrNonePaper();
        p.changePaperState(next);
        events.push(next === p.paperMot ? 'settled' : `settle-${next}`);
      }
    }
    return Object.freeze({ ops: Object.freeze(ops), events: Object.freeze(events), hidden: false });
  };

  p.isMoving = () => isMovingPaperMot(p.paperMot);
  return p;
}

/* ======================= frame glue: open / input / close ================= */

/* GameMenu_checkTouchPoint @0x565d8 — act -> outcome, INCLUDING the input
 *  gates: taps are DROPPED while gmUiState === 2 (closing); while a select
 *  popup is open acts above 15002 (tabs 3/4) are dropped outright; act 15007
 *  emits key -5 UNLESS gmUiState === 1 (errata §5: the polarity of
 *  0x566ac/0x566b0 SUPPRESSES the key during the open animation, fixing the
 *  spec's inverted sentence). */
export function gameMenuActOutcome(/** @type {any} */ act, /** @type {any} */ { state, selectPopup = false, currentTab = 0 } = {}) {
  if (act >= 15000 && act <= 15004) {
    // GameMenu_checkTouchPoint 0x56638: the closing-state gate (0x56644..
    // 0x56648) sits only on the tab-strip arm. Act 15007 follows 0x566a0,
    // which rejects state 1 only, and 15005/15006 (0x566c0) have no gate.
    if (state === 2) return Object.freeze({ kind: 'drop' });
    if (selectPopup && act > 15002) return Object.freeze({ kind: 'drop' });
    const tab = act - 15000;
    if (tab === currentTab) return Object.freeze({ kind: 'key', key: -5, via: 'GameMenu_select @0x55c80' });
    return Object.freeze({ kind: 'cursor', tab, state: 4 });
  }
  if (act === 15005 || act === 15006) return Object.freeze({ kind: 'key', key: -16 });
  if (act === 15007) {
    if (state === 1) return Object.freeze({ kind: 'drop' });
    return Object.freeze({ kind: 'key', key: -5 });
  }
  return Object.freeze({ kind: 'none' });
}

/* GameMenu_OnMsgOpen @0x591dc-@0x591f8: stuSetPage(0) + stuAttachPage(1) + stuAttachPage(2) over the
 *  td/T_D_GM bank GameMenu_LoadRes binds (@0x590c8-@0x590dc); DetailMenu_Close @0x59268 re-runs it on
 *  every leaf return. Page 0 = the tab strip, page 1 = 15005 (1,99)-(240,264), page 2 = 15006
 *  (192,312)-(240,349) + 15007 (5,315)-(191,400)/(192,351)-(239,400) — the strip under the HUD band. */
export const ROP3_GM_TD_PAGES = Object.freeze([0, 1, 2]);

/* GameMenu_KeyPressed @0x563a8 LEFT/RIGHT arm: while a select popup is up a
 *  cursor of 3 snaps to 0 and a cursor of 4 snaps to 2 (@0x5657c..@0x56594)
 *  before state 4 runs. */
export function gameMenuTabSnap(/** @type {any} */ cursor, /** @type {any} */ selectPopup) {
  if (!selectPopup) return cursor;
  if (cursor === 3) return 0;
  if (cursor === 4) return 2;
  return cursor;
}

/* GameMenu_isMovableSelect @0x55ab0: 1 when no select popup, else `tab <= 2`. */
export function isMovableSelect(/** @type {any} */ tab, /** @type {any} */ selectPopup) {
  return selectPopup ? tab <= 2 : true;
}

/* One full rendered GameMenu frame plan (drawDefaultBg @0x56a3c):
 *  1 drawBg (blur snapshot + state/frame-dependent black wash)
 *  2 drawPaper(1)                                  [machine 2]
 *  3 drawUpMenu (in-game only)                     [machine 1]
 *  4 drawTitle caption (states 3/4/5/6/8)
 *  5 changeGmUiFrm LAST                            [machine 1 tick]
 * The paper and the strip each keep their own motion/cell pair — this glue
 * never copies state between them. */
export function describeGameMenuFrameDraw(/** @type {any} */ { ui, paper, maxFrameOfUp, maxFrameOfPaper, inGame = true } = {}) {
  /** @type {any[]} */ const ops = [];
  ops.push(Object.freeze({ kind: 'blurSnapshotRestore', cite: 'DM_BoxBlurLCD snapshot @0x55b38' }));
  ops.push(Object.freeze({
    kind: 'fillAlpha', x: 0, y: 0, w: ROP3_LCD.W, h: ROP3_LCD.H, rgb: '#000000',
    alphaPct: gmBackdropAlphaPct(ui.gmUiState, ui.gmUiFrm),
  }));
  const paperRes = paper.drawPaper(1, maxFrameOfPaper);
  ops.push(...paperRes.ops);
  if (inGame) {
    const strip = ui.drawUpMenu(maxFrameOfUp);
    if (strip.draw) {
      ops.push(Object.freeze({ kind: 'sprite', sprite: 's/SPR_GM_UP', action: strip.mot, dir: 0, cell: strip.cell, x: ROP3_LCD.CX, y: 0, flags: 0x12, cite: 'drawUpMenu @0x55964..@0x55998 (y=CY from _lcdG+0x48 slot pair, flags 0x12)' }));
    }
    const caption = gmCaption({ tab: ui.tab(), state: ui.gmUiState, frm: ui.gmUiFrm });
    if (caption) ops.push(caption);
  }
  const events = ui.changeGmUiFrm(); // ALWAYS LAST — may overwrite the chain result
  return Object.freeze({ ops: Object.freeze(ops), events: Object.freeze(events), paperEvents: paperRes.events, stripHidden: !inGame || ui.upMot === -1 });
}

/* GameMenu_OnMsgOpen @0x59108 contract (what the host must do, in order):
 *  _isGameMenuMain=1; r1==0 -> RESTORE tail only; else setSelMenu(_gameMenu,
 *  5,1,5,tab), Cursor_setShow(0), GameMenu_LoadRes @0x59088 (i/MGR_GM,
 *  s/SPR_GM_UP+i/MGR_GM_UP, stuInitWithResource td/T_D_GM, DM_makeOffScreen
 *  Buffer — the PAPER sprite is NOT loaded here), Map_drawMap(0) +
 *  DM_BoxBlurLCD(canvas,2), changeGmUiState(1), changePaperState(-1),
 *  TimerPause/RTimerPause/PlaytimePause(1), ElementAt(...), then
 *  stuSetPage(0)+attachPage(1)+attachPage(2). */
export const GAME_MENU_OPEN_SEQUENCE = Object.freeze([
  '_isGameMenuMain = 1 (@0x59128)',
  'MenuFrame_setSelMenu(_gameMenu, 5, 1, 5, tab) (@0x5914c)',
  'Cursor_setShow(0) (@0x59154)',
  'GameMenu_LoadRes @0x59088 (i/MGR_GM; s/SPR_GM_UP + i/MGR_GM_UP; stuInitWithResource("td/T_D_GM"))',
  'Map_drawMap(0) (@0x59160)',
  'DM_BoxBlurLCD(canvas, 2) (@0x59174)',
  'GameMenu_changeGmUiState(1) (@0x5917c)  <- the ONLY call site of state 1',
  'GameMenu_changePaperState(-1) (@0x59184) <- paper starts HIDDEN',
  'GameFrame_TimerPause(1)/RTimerPause(1)/PlaytimePause(1) (@0x5918c..)',
  'MainFrame_ElementAt(GameMenu_*) (@0x591d8)',
  'stuSetPage(0) + stuAttachPage(1) + stuAttachPage(2) (@0x591e0/@0x591e8/@0x591f8)',
]);

/* GameMenu_Close @0x5671c contract: ReleaseRes; unless a select popup is up,
 *  GameFrame_loadFromGameMenu @0x4f90c RE-INITIALISES td/T_D_IG (the HUD
 *  zones come back), Cursor_setShow(1), GameFrame_SetElementFunc. */
export const GAME_MENU_CLOSE_SEQUENCE = Object.freeze([
  'GameMenu_ReleaseRes',
  'if (!EventMgr_isSelectPopup()) GameFrame_loadFromGameMenu @0x4f90c (stuInitWithResource("td/T_D_IG"))',
  'Cursor_setShow(1)',
  'GameFrame_SetElementFunc (back to the room)',
]);

/* Keys 0x31/0x33 remap to -3/-4 ONLY in the non-touch build
 *  (`_isSndVolOnOffMode @0xb3356 == 0`, @0x563c0..@0x563d4). */
export function gameMenuKeyRemap(/** @type {any} */ key, /** @type {any} */ sndVolOnOffMode = 0) {
  if (sndVolOnOffMode !== 0) return key;
  if (key === 0x31) return -3;
  if (key === 0x33) return -4;
  return key;
}

/* The per-frame strip/pump gate: GameMenu_Process @0x520b0 is a bare `bx lr`
 *  — NOTHING is driven from Process. changeGmUiFrm ticks from
 *  GameMenu_drawDefaultBg @0x56a6c, which EVERY menu surface's Render calls,
 *  in-game and out (the tick is shared; the strip DRAWS only in-game). */
export const GM_UI_TICK_OWNERSHIP = Object.freeze({
  driver: 'GameMenu_drawDefaultBg @0x56a6c (called by every leaf Render)',
  process: 'GameMenu_Process @0x520b0 = bx lr (inert)',
});

export { ACT_BASE, TOUCH_PRESS };

/* ================= native in-game frame (GameMenu_drawDefaultBg) ========== */

/* GameMenu_drawTitle @0x536a4 (arg = _isGameMenuMain): drawn only while the
 *  paper motion is one of {-1, 6, 7, 8, 0xd, 0xe, 0x11} (@0x536c0..0x536f0);
 *  y = H-0x3e on the tab strip (arg 1, @0x53768) else CY-0x46 (@0x5370c);
 *  x = CX-0x6e, anchor 9; tabs 0..2 read _cGUIImage = i/MGR_GUI, tabs 3/4
 *  _cGMImage = i/MGR_GM (`cmp #0x20000 / bls` @0x53724); child by tab
 *  {0xb, 0xc, 0xd, 0x11, 0x12}; states 3/5/6/8 opaque Gbm_DrawGbmImg
 *  (@0x537f4), state 4 DM_DrawEffect blend 0 alpha DM_change255Alpha(
 *  min(50*frm, 100)) (@0x5382c..0x538c8), every other state nothing. */
export function describeGameMenuTitleNative(/** @type {any} */ { tab, state, frm, paperMot, isMain, lcd }) {
  const gate = [-1, 6, 7, 8, 0x0d, 0x0e, 0x11];
  if (!gate.includes(paperMot)) return null;
  if (!(tab >= 0 && tab <= 4)) return null;
  const y = isMain ? lcd.H - 0x3e : lcd.CY - 0x46;
  const base = { kind: 'gbm', record: tab > 2 ? 'i/MGR_GM' : 'i/MGR_GUI', child: (/** @type {any} */ (ROP3_GM_CAPTION_CHILD))[tab], x: lcd.CX - 0x6e, y, anchor: 9 };
  if (state === 3 || state === 5 || state === 6 || state === 8) return base;
  if (state === 4) {
    const pct = Math.min(50 * s8(frm), 100) & 0xff;
    return { ...base, blend: 0, alpha255: Math.trunc((s8(pct) * 255) / 100) & 0xff };
  }
  return null;
}

/* One native in-game GameMenu frame: GameMenu_drawBg (snapshot restored by
 *  the caller, then the black DM_FillRectAlphaRGB wash @0x55b80 at
 *  gmBackdropAlphaPct), GameMenu_drawPaper(1) at CY, GameMenu_drawUpMenu
 *  (s/SPR_GM_UP at (CX, 0) 0x12), GameMenu_drawNum13 (returns at once on the
 *  touch phone, @0x52c00), then drawMainPaper (paper action 0x11 cell 0 at
 *  (CX, H+7), @0x550b0) + drawTitle(1) on the tab strip, or drawTitle(0),
 *  and LAST changeGmUiFrm. Returns { kind, draws, events }. */
export function describeRoP3GameMenuFrame(/** @type {any} */ { ui, paper, tab, isMain, maxFrame, lcd }) {
  /** @type {any[]} */ const draws = [];
  draws.push({ kind: 'fillAlpha', x: 0, y: 0, w: lcd.W, h: lcd.H, pct: gmBackdropAlphaPct(ui.gmUiState, ui.gmUiFrm), color: 0 });
  const paperRes = paper.drawPaper(1, (/** @type {any} */ mot) => maxFrame('GMP', mot));
  for (const op of paperRes.ops) {
    if (op.kind === 'sprite') draws.push({ ...op, sprite: 'GMP' });
    else draws.push({ kind: 'clear', x: op.x, y: op.y, w: op.w, h: op.h, color: op.rgb });
  }
  const strip = ui.drawUpMenu((/** @type {any} */ mot) => maxFrame('GMUP', mot));
  if (strip.draw) draws.push({ kind: 'sprite', sprite: 'GMUP', action: strip.mot, dir: 0, cell: strip.cell, x: lcd.CX, y: 0, flags: 0x12 });
  if (isMain) draws.push({ kind: 'sprite', sprite: 'GMP', action: 0x11, dir: 0, cell: 0, x: lcd.CX, y: lcd.H + 7, flags: 0x12 });
  const title = describeGameMenuTitleNative({ tab, state: ui.gmUiState, frm: ui.gmUiFrm, paperMot: paper.paperMot, isMain, lcd });
  if (title) draws.push(title);
  const events = ui.changeGmUiFrm();
  return { kind: 'rop3-gamemenu-native', draws, events, paperEvents: paperRes.events };
}

/* SysMenu_Render @0x5700c content (after GameMenu_drawDefaultBg), drawn only
 *  while the paper motion is 0xd (@0x5702c):
 *   _iSaveStep == 0 (@0x5704c): four t/T_GM rows (Text bank 1 = t/T_GM,
 *   GameFrame_loadRes @0x50e58) at y = CY+1 + 0x16*i (@0x57078/@0x57118);
 *   unselected HF_DrawTextAnchorH colour 0x5f5b54 centred on CX; the cursor
 *   row white HF_DrawTextOutlineH2 outline 0x4e4842 (@0x571dc) then
 *   MenuFrame_drawCMEff(slot 0, CX-0x25, y-12, 0x12) (@0x5707c/@0x5720c).
 *   _iSaveStep != 0: DM_FillRectBlendingRGB(CX-0x70, CY+0x11, 0xe1, 0x27,
 *   mode 3, 0xdfdfdf) @0x57160 + MenuFrame_drawPopupOnlyMsgY(0xb7b7b7,
 *   outline 0x494949, y = CY+0x24 - HEIGHT_HAN/2) @0x5718c.
 * Returns { draws, cm } (cm = the next _cEffSprMot[0] {action, cell}). */
export function describeRoP3SysLeaf(/** @type {any} */ { paperMot, curSel, labels = [], cm, saving = null, maxFrame, lcd, heightHan = 11 }) {
  /** @type {any[]} */ const draws = [];
  if (paperMot !== 0x0d) return { draws, cm };
  const { CX, CY } = lcd;
  if (saving) {
    draws.push({ kind: 'fillBlend', x: CX - 0x70, y: CY + 0x11, w: 0xe1, h: 0x27, mode: 3, color: 0xdfdfdf });
    draws.push({ kind: 'hftext', text: saving.text ?? '', x: CX, y: CY + 0x24 - (heightHan >> 1), color: 0xb7b7b7, outline: 0x494949, anchor: 1 });
    return { draws, cm };
  }
  let next = { ...cm };
  for (let i = 0; i < 4; i += 1) {
    const y = CY + 1 + 0x16 * i;
    if (i !== curSel) {
      draws.push({ kind: 'hftext', text: labels[i] ?? '', x: CX, y, color: 0x5f5b54, anchor: 1 });
    } else {
      draws.push({ kind: 'hftext', text: labels[i] ?? '', x: CX, y, color: 0xffffff, outline: 0x4e4842, anchor: 1 });
      const max = maxFrame('CMEFF', cm.action);
      const drawn = (cm.cell << 24 >> 24) < 0 || (cm.cell << 24 >> 24) > (max << 24 >> 24) ? 0 : cm.cell;
      draws.push({ kind: 'sprite', sprite: 'CMEFF', action: cm.action, dir: 0, cell: drawn, x: CX - 0x25, y: y - 12, flags: 0x12 });
      next = { action: cm.action, cell: (max << 24 >> 24) > (drawn << 24 >> 24) ? drawn + 1 : drawn };
    }
  }
  return { draws, cm: next };
}

/* QuickSave_Render @0x532c8 overlay (after GameFrame_Render / EventMgr_Render
 *  repaint the frame): DM_FillRectBlendingRGB(CX-0x70, CY-0x17, 0xe1, 0x28,
 *  mode 3, 0x6e685c) @0x53338 + MenuFrame_drawPopupOnlyMsgY(0xdbd6cf, outline
 *  0x494949, y = CY-3 - HEIGHT_HAN/2) @0x53364 (HF_DrawTextOutline centred). */
export function describeRoP3QuickSaveBand(/** @type {any} */ { text = '', lcd, heightHan = 11 }) {
  const { CX, CY } = lcd;
  return [
    { kind: 'fillBlend', x: CX - 0x70, y: CY - 0x17, w: 0xe1, h: 0x28, mode: 3, color: 0x6e685c },
    { kind: 'hftext', text, x: CX, y: CY - 3 - (heightHan >> 1), color: 0xdbd6cf, outline: 0x494949, anchor: 1 },
  ];
}

/* MenuFrame_drawScrollBar @0x78304 (x, y, count, index, h), i/MGR_CM
 *  (_cCMImage) art: child 0xd at (x-6, y-0xb), the DM_FillRectRGB track
 *  (x, y, 2, h, 0x4a4640), the thumb child 9 at (x-7, ty) and child 0xa at
 *  (x-6, y-2+h), all anchor 9; ty = count == index ? y-0x18+h :
 *  y + (index-1) * ((h-0x18) / (count-1)) (@0x78338..0x78360). */
export function describeRoP3ScrollBar(/** @type {any} */ { x, y, count, index, h }) {
  const ty = count === index ? y - 0x18 + h : y + (index - 1) * Math.trunc((h - 0x18) / (count - 1));
  return [
    { kind: 'gbm', record: 'i/MGR_CM', child: 0x0d, x: x - 6, y: y - 0x0b, anchor: 9 },
    { kind: 'rect', x, y, w: 2, h, color: 0x4a4640 },
    { kind: 'gbm', record: 'i/MGR_CM', child: 9, x: x - 7, y: ty, anchor: 9 },
    { kind: 'gbm', record: 'i/MGR_CM', child: 0x0a, x: x - 6, y: y - 2 + h, anchor: 9 },
  ];
}

/* HelpMenu page-text state (HelpMenu_setText @0x527fc -> MenuFrame_initPageText
 *  @0x781ac): 6 lines per view, scroll step 2 (6 when _iOptionSel[7] == 1,
 *  @0x7824c), scroll positions = lines > 6 ? (lines-1-6)/step + 1 : 0. */
export function rop3HelpPageScroll(/** @type {any} */ lineCount, /** @type {any} */ { step = 2 } = {}) {
  return lineCount > 6 ? Math.trunc((lineCount - 1 - 6) / step) + 1 : 0;
}

/* HelpMenu_Render @0x56d30 content (in game: paper gate 0xe, dy 0):
 *  title t/T_HELP_Android 0 white outlined 0x555555 centred at (CX-7, CY-0x23)
 *  (@0x56e08); 8 page dots i/MGR_CM child (page ? 8 : 7) at (CX-0x50+0x14*i,
 *  CY-0xc) anchor 9 (@0x56e58/@0x56ea8); page 7 -> i/IMG_GAMEINFO_HELP at
 *  (CX, CY+0x20) anchor 0x11 (@0x56f84), else MenuFrame_drawPageText (text
 *  box (CX-0x6a, CY+0x12) w 0xc6, 6 lines from the scroll, scrollbar at
 *  (CX+0x67, CY+0x25) h 0x4f when scrollable); page 6 adds "v.1.0.2" in
 *  0x383428 at (CX-0x64, CY+0x62) (@0x56fdc). */
export function describeRoP3HelpLeaf(/** @type {any} */ { paperMot, page, scroll = 0, title = '', pageText = '', lineCount = 0, step = 2, lcd, inGame = true }) {
  /** @type {any[]} */ const draws = [];
  if (paperMot !== (inGame ? 0x0e : 0x11)) return draws;
  const { CX, CY } = lcd;
  const dy = inGame ? 0 : -12;
  draws.push({ kind: 'hftext', text: title, x: CX - 7, y: CY - 0x23 + dy, color: 0xffffff, outline: 0x555555, anchor: 1 });
  for (let i = 0; i < 8; i += 1) {
    draws.push({ kind: 'gbm', record: 'i/MGR_CM', child: i === page ? 8 : 7, x: CX - 0x50 + 0x14 * i, y: CY - 0x0c + dy, anchor: 9 });
  }
  if (page === 7) {
    draws.push({ kind: 'gbm', record: 'i/IMG_GAMEINFO_HELP', child: 0, x: CX, y: CY + 0x20 + dy, anchor: 0x11 });
  } else {
    draws.push({ kind: 'hfpage', text: pageText, x: CX - 0x6a, y: CY + 0x12 + dy, w: 0xc6, from: scroll * step, lines: 6, color: 0xffffff });
    const pages = rop3HelpPageScroll(lineCount, { step });
    if (pages > 0) draws.push(...describeRoP3ScrollBar({ x: CX + 0x67, y: CY + 0x25 + dy, count: pages + 1, index: scroll + 1, h: 0x4f }));
  }
  if (page === 6) draws.push({ kind: 'hftext', text: 'v.1.0.2', x: CX - 0x64, y: CY + 0x62 + dy, color: 0x383428, anchor: 0 });
  return draws;
}

/* HelpMenu_OnMsgOpen @0x52cdc stuSetPage out of game (0x14 @0x52d5c; in game 0x17 @0x52d78). */
export const ROP3_HELP_TD_PAGE_OUT = 0x14;

/* HelpMenu_KeyPressed @0x59444 page/scroll arms (the paper gate and -16 are the caller's):
 *  -4/0x36 -> MenuFrame_keyLeftRight +1 over 8 + HelpMenu_setText (scroll 0); -3/0x34 -> -1;
 *  -1/0x32 and -2/0x38 -> MenuFrame_keyPageText @0x77fec (up: cur>0 ? cur-1 : max @0x7801c-@0x78034;
 *  down: max>cur ? cur+1 : 0 @0x7804c-@0x78068). Mutates h = { page, scroll }. */
export function rop3HelpKey(/** @type {any} */ h, /** @type {any} */ key, /** @type {any} */ { lines = h?.lines ?? 0, step = 2, setText = null } = {}) {
  if (key === -4 || key === 0x36) {
    h.page = (h.page + 1) % 8; h.scroll = 0;
    if (typeof setText === 'function') setText(h, h.page);
    return { kind: 'page', page: h.page };
  }
  if (key === -3 || key === 0x34) {
    h.page = (h.page + 7) % 8; h.scroll = 0;
    if (typeof setText === 'function') setText(h, h.page);
    return { kind: 'page', page: h.page };
  }
  if (key === -1 || key === 0x32 || key === -2 || key === 0x38) {
    const max = rop3HelpPageScroll(lines, { step });
    const up = key === -1 || key === 0x32;
    h.scroll = up ? (h.scroll > 0 ? h.scroll - 1 : max) : (max > h.scroll ? h.scroll + 1 : 0);
    return { kind: 'scroll', scroll: h.scroll };
  }
  return { kind: 'none' };
}

/* HelpMenu_checkTouchPoint @0x528d0 (scanned from HelpMenu_Render @0x56efc past the paper gate).
 *  Out of game (td/T_D_MM 0x14): 15000 -> key -16, 15001 -> -1, 15002 -> -2, 15003..15010 -> page.
 *  In game (td/T_D_GM 0x17): 15004 -> -16, 15005 -> -2, 15006 -> -1, 15007..15014 -> page.
 *  A page act on another page stores the cursor (@0x52968) and resets the text (@0x5296c); on
 *  the current page nothing happens. */
export function rop3HelpTap(/** @type {any} */ act, /** @type {any} */ { page = 0, inGame = false } = {}) {
  const base = inGame ? 15007 : 15003;
  if (act >= base && act <= base + 7) return act - base === page ? { kind: 'none' } : { kind: 'page', page: act - base };
  if (act === (inGame ? 15004 : 15000)) return { kind: 'key', key: -16 };
  if (act === (inGame ? 15006 : 15001)) return { kind: 'key', key: -1 };
  if (act === (inGame ? 15005 : 15002)) return { kind: 'key', key: -2 };
  return { kind: 'none' };
}

/* [P3-C27] One out-of-game Help / Options frame (_bInGame 0): HelpMenu_Render @0x56d30,
 *  OptMainMenu_Render @0x58b94, OptSnd|Grp|SpdMenu_Render @0x5810c/@0x57b0c/@0x5729c.
 *  1. GameMenu_drawDefaultBg's out-of-game arm (GameMenu_drawBg: black, SPR_TITLE action 6 at
 *     (CX, CY), UDGra; the cell steps +1 on even MainFrame frames), GameMenu_drawPaper(1) at CY-12.
 *  2. MainMenu_drawTitle @0x6fe70 — only on paper -1 / 0x11 / 0x12 (@0x6fe8c-@0x6fe9c):
 *     i/MGR_MM child _iMainMenuOrder[mainSel]+4 at (CX-0x6e, CY-0x50), anchor 9.
 *  3. The page content with inGame false (its own 0x11 gate / the ungated sub-pages).
 *  The paper motion is read AFTER drawDefaultBg stepped it. `leaf` = { kind:'help', page, scroll,
 *  title, pageText, step } | { kind:'opt', st, text }. */
export function describeRoP3TitleLeafFrame(/** @type {any} */ { leaf, paper, mainSel = 0, bgCell = 0, frameNo = 0, maxFrame, lcd, helpLines = 0 }) {
  const { W, H, CX, CY } = lcd;
  const clamp = (/** @type {any} */ cell, /** @type {any} */ max) => ((cell << 24 >> 24) < 0 || (cell << 24 >> 24) > (max << 24 >> 24) ? 0 : cell);
  const drawn = clamp(bgCell, maxFrame('TITLE', 6));
  /** @type {any[]} */ const draws = [
    { kind: 'clear', x: 0, y: 0, w: W, h: H, color: '#000000' },
    { kind: 'sprite', sprite: 'TITLE', action: 6, dir: 0, cell: drawn, x: CX, y: CY, flags: 0x12 },
    { kind: 'udgra' },
  ];
  const pp = paper.drawPaper(1, (/** @type {any} */ mot) => maxFrame('GMP', mot));
  for (const op of pp.ops) {
    draws.push(op.kind === 'sprite' ? { ...op, sprite: 'GMP' } : { kind: 'clear', x: op.x, y: op.y, w: op.w, h: op.h, color: op.rgb });
  }
  const mot = paper.paperMot;
  if (mot === -1 || mot === 0x11 || mot === 0x12) {
    draws.push({ kind: 'gbm', record: 'i/MGR_MM', child: [0, 1, 2, 3, 4][mainSel] + 4, x: CX - 0x6e, y: CY - 0x50, anchor: 9 }); // _iMainMenuOrder @0xa8108
  }
  if (leaf.kind === 'help') {
    draws.push(...describeRoP3HelpLeaf({ paperMot: mot, page: leaf.page, scroll: leaf.scroll, title: leaf.title, pageText: leaf.pageText, lineCount: helpLines, step: leaf.step ?? 2, lcd, inGame: false }));
  } else if (leaf.kind === 'opt' && leaf.st) {
    const args = { st: leaf.st, paperMot: mot, maxFrame, lcd, text: leaf.text };
    draws.push(...(leaf.st.page === 'main' ? describeRoP3OptMain(args) : describeRoP3OptSub(args)));
  }
  return { kind: `rop3-title-leaf-${leaf.kind}`, draws, next: { bgCell: (drawn + ((frameNo & 1) === 0 ? 1 : 0)) & 0xff }, paperEvents: pp.events };
}

/* QuitGame_Render @0x56ab0 content (paper gate 0xe): the t/T_GM 6 body in
 *  0x4d4942 wrapped at width 0xaa from (CX-7-0x55, CY+6) (@0x56b54); 예/아니오
 *  (t/T_SYS 0/1) at (CX-7 -/+ 0x30, CY+0x40): the selected answer white
 *  HF_DrawTextOutline 0x494949 centred, the other HF_DrawTextAnchorH 0x4d4942
 *  centred, then MenuFrame_drawCMEff(slot 0, x_sel-0x1b, y-6) (@0x56c6c).
 *  `yesSel` = _isYesNoLSel (QuitGame_OnMsgOpen @0x52708 stores 0: 아니오). */
export function describeRoP3QuitLeaf(/** @type {any} */ { paperMot, yesSel, body = '', yes = '', no = '', cm, maxFrame, lcd }) {
  if (paperMot !== 0x0e) return { draws: [], cm };
  const { CX, CY } = lcd;
  const x0 = CX - 7; const y = CY + 0x40;
  /** @type {any[]} */ const draws = [{ kind: 'hfpage', text: body, x: x0 - 0x55, y: CY + 6, w: 0xaa, from: 0, lines: 99, color: 0x4d4942 }];
  const selX = yesSel ? x0 - 0x30 : x0 + 0x30;
  draws.push({ kind: 'hftext', text: yesSel ? no : yes, x: yesSel ? x0 + 0x30 : x0 - 0x30, y, color: 0x4d4942, anchor: 1 });
  draws.push({ kind: 'hftext', text: yesSel ? yes : no, x: selX, y, color: 0xffffff, outline: 0x494949, anchor: 1 });
  const max = maxFrame('CMEFF', cm.action);
  const drawn = (cm.cell << 24 >> 24) < 0 || (cm.cell << 24 >> 24) > (max << 24 >> 24) ? 0 : cm.cell;
  draws.push({ kind: 'sprite', sprite: 'CMEFF', action: cm.action, dir: 0, cell: drawn, x: selX - 0x1b, y: y - 6, flags: 0x12 });
  return { draws, cm: { action: cm.action, cell: (max << 24 >> 24) > (drawn << 24 >> 24) ? drawn + 1 : drawn } };
}
