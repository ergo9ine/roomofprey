// @ts-check
/* RoP2 (game pack 2) SECONDARY SURFACES — the PURE hit / selection model
 *  for every non-leaf menu surface (options / system / save popup / quick
 *  save / help / quit confirms). Mirror of the committed menu frame's split:
 *  geometry + draw ops live in src/render/rop2/secondary.js (imported here —
 *  single source of truth), behaviour lives here. NO state is owned: every
 *  function takes the current cursor/value(s) and returns a verdict; the
 *  host (a later wiring job) drives the reducers in
 *  src/game/rop2/options.js and executes the actions.
 *
 * Cited sources (libroomofprey2.arm32 — spec .analysis/rop2/spec-port/
 * options-secondary.md; the shared key constants are pinned in
 * .analysis/rop2/spec-port/notebook-leaves.md step 3):
 *  - OK = -5 or '5' (0x35) — MenuFrame_isOkKey @0x6132c; CANCEL = -16 —
 *    @0x61340; UP = -1/'2' (0x32); DOWN = -2/'8' (0x38); LEFT = -3/'4'
 *    (0x34); RIGHT = -4/'6' (0x36); tab keys '1'(0x31)/'3'(0x33).
 *  - MenuFrame_isPointInZone @0x5ba4c is INCLUSIVE on the tested edges —
 *    the committed port convention (src/ui/rop2/menu.js inZone,
 *    title.js pointInZoneRoP2) and every test-plan assertion in the spec
 *    ((43,134) hits / (42,134) misses; (190,370) hits / (189,369) misses).
 *  - MenuFrame_selectClear @0x61c28 fires -16 on BOTH cancel zones;
 *    GameMenu_selectSubTitle @0x45d58 fires -16 on (0,CY-0x5e=106,240,16).
 *  - OptMenu_checkTouchPoint @0x474cc: selectClear → subTitle → selectUpSel
 *    (i == 4 consume; else ifChangeThenSave + GameMenu_select(i)) → 8-row
 *    scan — a tap on a NON-cursor row only MOVES the cursor (@0x4761c
 *    strbne r5,[r2]); a tap ON the cursor row: rows 0/3 test the ± zones
 *    ((109,rowY,25,16) @0x47660-0x4767c -> key -3; (155,rowY,25,16)
 *    @0x476c4-0x476dc -> key -4), every other row except 7 fires -4
 *    (@0x47638 mvn r0,#3), row 7 opens NetMenu state 4 (net-manage).
 *  - MenuFrame_SelectTouchMenuList @0x61bfc (SysMenu rows + root strip):
 *    same row -> key -5, else set cursor and return.
 *  - SysMenu @0x49a74/@0x49dc8 + the _saveStep gate @0x49a28: KeyPressForSave
 *    runs FIRST — step > 1 swallows everything, step == 1 acks (select(1)
 *    = close) and swallows, step 0 passes through. select table @0x49990.
 *  - QuitGame_checkTouchPoint @0x45dd0 / QuitApp_checkTouchPoint @0x63138:
 *    예 zone (40,251,66,16): v == 0 -> v = 1 consume, else key -5; 아니오
 *    zone (134,251,66,16): v != 0 -> v = 0 consume, else key -5. QuitGame
 *    has the subTitle band, QuitApp does NOT. Toggle keys -4/-3/'4'/'6':
 *    v = max(0,1-v) (QuitGame_KeyPressed @0x462bc / QuitApp @0x63c9c).
 *  - HelpMenu_checkTouchPoint @0x45fc4: selectClear → touchPageText →
 *    subTitle → 8 tab zones (74+12i,180,9,14): i != _helpMenu[0] -> set +
 *    setText (NO confirm tap). Keys @0x46370: section L/R = MenuFrame_
 *    keyLeftRight (shiftCurSel3 @0x6126c: left (s-1+n)%n, right (s+1)%n),
 *    page keys = MenuFrame_keyPageText @0x61dd4 (WRAPS modulo maxPage+1:
 *    UP at 0 -> maxPage @0x61e10, DOWN at end -> 0 @0x61e48).
 */

import { pointInZoneRoP2 } from '../render/title.js';
import {
  ROP2_OPTMENU,
  ROP2_SYSMENU,
  ROP2_SAVE_POPUP,
  ROP2_QUIT_CONFIRM,
  ROP2_HELPMENU,
  ROP2_SECONDARY_CANCEL_ZONES,
  ROP2_SUBTITLE_ZONE,
  ROP2_LEAF_TAB_ZONES,
  ROP2_OPT_TAB,
  ROP2_SYS_TAB,
  rop2OptRowY,
  rop2HelpBodyHeight,
} from '../render/secondary.js';

/**
 * @typedef {Record<string, any>} SecondaryOutcome
 */

/* ------------------------------------------------------- shared back keys */

/* Key code -> semantic (the whole game shares this table; -16 CLR). */
/**
 * @param {number} key
 * @returns {string}
 */
export function roP2SecondaryKeyCode(key) {
  if (key === -16) return 'cancel';
  if (key === -5 || key === 0x35) return 'ok';
  if (key === -1 || key === 0x32) return 'up';
  if (key === -2 || key === 0x38) return 'down';
  if (key === -3 || key === 0x34) return 'left';
  if (key === -4 || key === 0x36) return 'right';
  if (key === 0x31) return 'tab-left';
  if (key === 0x33) return 'tab-right';
  return 'other';
}

/* MenuFrame_selectClear @0x61c28 — BOTH zones (0,391,240,9) @0x61c64 and
 *  (190,370,50,30) @0x61c94 consume the tap and fire key -16. Every surface
 *  tests this FIRST (spec step 24). */
/**
 * @param {number} x
 * @param {number} y
 * @returns {number}
 */
export function secondaryCancelZoneAt(x, y) {
  for (let i = 0; i < ROP2_SECONDARY_CANCEL_ZONES.length; i += 1) {
    if (pointInZoneRoP2(x, y, ROP2_SECONDARY_CANCEL_ZONES[i])) return i;
  }
  return -1;
}

/* GameMenu_selectSubTitle back band (0, CY-0x5e = 106, 240, 16) -> -16 (0x45d88 sub #0x5e; spec prose "=142" is a hex slip). */
/**
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function secondarySubtitleAt(x, y) {
  return pointInZoneRoP2(x, y, ROP2_SUBTITLE_ZONE);
}

/* Leaf tab strip (GameMenu_selectUpSel @0x47110) — zones (41+27i, 0, 23, 24),
 *  inclusive, first hit wins. */
/**
 * @param {number} x
 * @param {number} y
 * @returns {number}
 */
export function secondaryLeafTabAt(x, y) {
  const z = ROP2_LEAF_TAB_ZONES;
  if (y < z.y || y > z.y + z.h) return -1;
  for (let i = 0; i < z.count; i += 1) {
    const x0 = z.x0 + z.step * i;
    if (x >= x0 && x <= x0 + z.w) return i;
  }
  return -1;
}

/* The owning leaf ignores a tap on its OWN tab (cmp r6,#4 @0x47520 /
 *  cmp r0,#5 @0x49ae0); any other tab switches via ifChangeThenSave +
 *  GameMenu_select(i) + SM_PlayBg(1). */
/**
 * @param {number} tab
 * @param {number} selfTab
 * @returns {SecondaryOutcome}
 */
export function leafTabOutcome(tab, selfTab) {
  if (tab < 0) return { action: 'none' };
  if (tab === selfTab) return { action: 'consume-self' };
  return { action: 'switch-tab', tab };
}

/* ------------------------------------------------------------- OptMenu --- */

/* Row zones WITH the selected/unselected switch (0x475cc/0x475d0 — the
 *  committed ui/rop2/menu.js optRowAt ignores this; do not reuse it).
 *  Returns the row index or -1; scan order 0..7, first hit wins (0x47618). */
/**
 * @param {number} x
 * @param {number} y
 * @param {number} cursor
 * @returns {number}
 */
export function optMenuRowAt(x, y, cursor) {
  const o = ROP2_OPTMENU;
  for (let r = 0; r < o.rows; r += 1) {
    const sel = r === cursor;
    if (pointInZoneRoP2(x, y, {
      x: sel ? o.zones.xSelected : o.zones.xUnselected,
      y: rop2OptRowY(r),
      w: sel ? o.zones.wSelected : o.zones.wUnselected,
      h: o.zones.h,
    })) return r;
  }
  return -1;
}

/* ± arrow zones on the SELECTED row for rows {0,3} (0x47624/0x47628).
 *  Cited zones: LEFT (109, rowY, 25, 16), RIGHT (155, rowY, 25, 16),
 *  inclusive edges (isPointInZone 0x5ba4c). */
/**
 * @param {number} x
 * @param {number} y
 * @param {number} row
 * @returns {string}
 */
export function optMenuArrowAt(x, y, row) {
  if (!ROP2_OPTMENU.zones.arrowRows.includes(row)) return 'none';
  const o = ROP2_OPTMENU;
  const rowY = rop2OptRowY(row);
  if (pointInZoneRoP2(x, y, { x: o.zones.arrowLeft.x, y: rowY + o.zones.arrowLeft.dy, w: o.zones.arrowLeft.w, h: o.zones.arrowLeft.h })) return 'left';
  if (pointInZoneRoP2(x, y, { x: o.zones.arrowRight.x, y: rowY + o.zones.arrowRight.dy, w: o.zones.arrowRight.w, h: o.zones.arrowRight.h })) return 'right';
  return 'none';
}

/* OptMenu tap verdict under cursor `sel`:
 *  none            — no row hit
 *  move-cursor     — tap on a non-cursor row (cursor only, value untouched)
 *  cycle-left      — cursor row 0/3, inside the LEFT arrow zone
 *  cycle-right     — cursor row 0/3 right zone, OR cursor row 1/2/4/5/6
 *                    anywhere (0x47638 mvn r0,#3)
 *  none-on-arrow-gap — cursor row 0/3 outside both arrow zones (consumed)
 *  net-manage      — cursor row 7 (NetMenu state 4 @0x476ac)
 *  The host feeds 'cycle-*' into options.cycleOption(state,row,direction). */
/**
 * @param {number} x
 * @param {number} y
 * @param {number} sel
 * @returns {SecondaryOutcome}
 */
export function optMenuTapOutcome(x, y, sel) {
  const row = optMenuRowAt(x, y, sel);
  if (row < 0) return { row: -1, action: 'none' };
  if (row !== sel) return { row, action: 'move-cursor' };
  // Row 7 opens NetMenu state 4 (_iFromDsp=1 @0x47690, state 4 @0x476a8,
  // OnStateMsgOpen @0x476ac) — both by OK and by tapping the selected row.
  if (row === ROP2_OPTMENU.zones.inertRow) return { row, action: 'net-manage' };
  if (ROP2_OPTMENU.zones.arrowRows.includes(row)) {
    const arrow = optMenuArrowAt(x, y, row);
    return { row, action: arrow === 'none' ? 'none-on-arrow-gap' : `cycle-${arrow}` };
  }
  return { row, action: 'cycle-right' };
}

/* OptMenu_KeyPressed @0x47804 (table @0x47824) row-verdict: which keys do
 *  what for the CURRENT cursor row (return codes for the host):
 *  'clr'    -16  ifChangeThenSave + leave (in-game -> root / title -> main menu)
 *  'noop'   -5/'5' on rows 0..6 (OK on row 7 -> 'net-manage')
 *  'cycle'  -4/-3/'4'/'6' — cycle (left when -3/'4') — host must skip for row 7
 *  'cursor' -2/-1/'2'/'8' — MenuFrame_keyUpDown (SM_StopSound per native)
 *  'tab'    '1'/'3' — GameMenu_LeftRight, in-game only
 *  'ignore' anything else. */
/**
 * @param {number} key
 * @param {number} cursor
 * @param {boolean} [inGame]
 * @returns {SecondaryOutcome}
 */
export function optMenuKeyVerdict(key, cursor, inGame = true) {
  const k = roP2SecondaryKeyCode(key);
  if (k === 'cancel') return { action: 'clr' };
  // OK on row 7 opens NetMenu state 4 (@0x47a28..0x47a4c state-4 arm);
  // every other row is a no-op (OptMenu_KeyPressed @0x47804 table).
  if (k === 'ok') return cursor === 7 ? { action: 'net-manage' } : { action: 'noop' };
  if (k === 'left' || k === 'right') {
    if (cursor === 7) return { action: 'noop' }; // @0x47a28 return when _optMenu[0]==7
    return { action: 'cycle', direction: k };
  }
  if (k === 'up' || k === 'down') return { action: 'cursor', stopSound: true };
  if (k === 'tab-left' || k === 'tab-right') {
    return inGame ? { action: 'tab', key } : { action: 'ignore' };
  }
  return { action: 'ignore' };
}

/* MenuFrame_keyUpDown @0x616e0 over a single-column list of `count` rows:
 *  UP (-1/'2') -> shiftRow(-3), DOWN (-2/'8') -> shiftRow(-4); with cols = 1
 *  both are ±1 WRAPPING the list (MenuFrame_shiftRow @0x615d0: sel>=cols ?
 *  sel-=cols : sel += cols*(maxLine-1) clamped total-1, and the down mirror).
 *  Returns the new cursor. */
/**
 * @param {number} cursor
 * @param {number} key
 * @param {number} count
 * @returns {number}
 */
export function secondaryCursorShift(cursor, key, count) {
  if (!Number.isInteger(count) || count < 1) throw new RangeError(`rop2 secondary: count ${count}`);
  const k = roP2SecondaryKeyCode(key);
  /** @type {Record<string, number>} */
  const shiftBy = { up: -1, down: 1, left: -1, right: 1 };
  const d = shiftBy[k] ?? 0;
  if (d === 0) return cursor;
  return ((cursor + d) % count + count) % count;
}

/* ------------------------------------------------------------- SysMenu --- */

/* Row zones (0x49b4c moveq #0x4d / movne #0x46). */
/**
 * @param {number} x
 * @param {number} y
 * @param {number} cursor
 * @returns {number}
 */
export function sysMenuRowAt(x, y, cursor) {
  const m = ROP2_SYSMENU;
  for (let r = 0; r < m.rows; r += 1) {
    const sel = r === cursor;
    if (pointInZoneRoP2(x, y, {
      x: sel ? m.zones.xSelected : m.zones.xUnselected,
      y: m.y0 + m.step * r,
      w: sel ? m.zones.wSelected : m.zones.wUnselected,
      h: m.zones.h,
    })) return r;
  }
  return -1;
}

/* MenuFrame_SelectTouchMenuList @0x61bfc two-tap: non-cursor row MOVES,
 *  cursor row ACTIVATEs (key -5 -> SysMenu_select). */
/**
 * @param {number} x
 * @param {number} y
 * @param {number} cursor
 * @returns {SecondaryOutcome}
 */
export function sysMenuTapOutcome(x, y, cursor) {
  const row = sysMenuRowAt(x, y, cursor);
  if (row < 0) return { row: -1, action: 'none' };
  return row === cursor ? { row, action: 'activate' } : { row, action: 'move-cursor' };
}

/* SysMenu_select @0x49990 jump table @0x499a8 (default @0x499a4 = return). */
/**
 * @param {number} row
 * @returns {string | null}
 */
export function sysMenuSelectAction(row) {
  return ROP2_SYSMENU.select[row] ?? null;
}

/* ----------------------------------------------- the two-phase save flow -- */

const SP = ROP2_SAVE_POPUP.steps;
const SP_BUSY_NORMAL = ROP2_SAVE_POPUP.busyIds.normal;
const SP_BUSY_COLLECTION = ROP2_SAVE_POPUP.busyIds.collection;

/* SysMenu row 1 activation (0x46148-family select case 1):
 *  step 0 -> open 저장중 popup, step 3 (save NOT yet run);
 *  step 1 (완료 popup up) -> close it, back to idle;
 *  otherwise ignored. `collection` switches T_SYS ids 14/15 -> 18/19. */
/**
 * @param {number} step
 * @param {boolean} [collection]
 * @returns {SecondaryOutcome}
 */
export function saveFlowSelect(step, collection = false) {
  if (step === SP.idle) {
    return { step: SP.pending, popup: { bank: 't/T_SYS', id: collection ? SP_BUSY_COLLECTION : SP_BUSY_NORMAL, width: 0x50, dismiss: false } };
  }
  if (step === SP.done) return { step: SP.idle, closePopup: true };
  return { step, ignored: true };
}

/* SysMenu_ProcessSave @0x46514, run at the TOP of every rendered frame:
 *  3 -> 2 (one frame with the 저장중 popup visible, NO save yet);
 *  2 -> 1 + save effect (GameData_SaveGame / SaveEndSwitch for the
 *      collection variant) + 완료 popup; anything else -> nothing.
 *  Returns {step, effect:null|'save'|'saveCollection', popup:null|{…}}. */
/**
 * @param {number} step
 * @param {boolean} [collection]
 * @returns {SecondaryOutcome}
 */
export function saveFlowTick(step, collection = false) {
  if (step === SP.pending) return { step: SP.saving, effect: null, popup: null };
  if (step === SP.saving) {
    return {
      step: SP.done,
      effect: collection ? 'saveCollection' : 'save',
      popup: { bank: 't/T_SYS', id: collection ? 19 : 15, width: ROP2_SAVE_POPUP.frame.w, dismiss: true },
    };
  }
  return { step, effect: null, popup: null };
}

/* SysMenu_KeyPressForSave @0x49a28 — called FIRST by both the key and the
 *  touch handler: step > 1 (PENDING or SAVING) SWALLOWS everything — the
 *  save popup is modal (spec: `cmp r?,#1` — "every key and tap is swallowed
 *  while step >= 1"); step == 1 (완료 up) swallows AND acks; step 0 passes. */
/**
 * @param {number} step
 * @returns {SecondaryOutcome}
 */
export function saveFlowGate(step) {
  if (step > SP.done) return { swallow: true, ack: false };
  if (step === SP.done) return { swallow: true, ack: true };
  return { swallow: false, ack: false };
}

/* QuikSave_KeyPressed @0x45a8c: acts ONLY while step == 1 (완료 popup up).
 *  quickSaveState 0 -> back to the game (GameFrame_SetElementFunc); 1 ->
 *  hand back to the event manager (_eventManager[0x45c] = 4); the popup
 *  closes either way. Returns null while step != 1 (all input ignored). */
/**
 * @param {number} step
 * @param {number} quickSaveState
 * @returns {{ closePopup: boolean, resume: string } | null}
 */
export function quikSaveKeyOutcome(step, quickSaveState) {
  if (step !== SP.done) return null;
  const target = quickSaveState === 0 ? 'game' : quickSaveState === 1 ? 'event' : 'none';
  return { closePopup: true, resume: target };
}

/* QuikSave_checkTouchPoint @0x45a78: a tap anywhere (that the frame sees)
 *  posts key -5 — same outcome as the OK key. */
/**
 * @param {number} step
 * @param {number} quickSaveState
 * @returns {{ closePopup: boolean, resume: string } | null}
 */
export function quikSaveTapOutcome(step, quickSaveState) {
  return quikSaveKeyOutcome(step, quickSaveState);
}

/* ---------------------------------------------------------- quit confirm -- */

/* Toggle keys (-4/-3/'4'/'6): v = max(0, 1-v) — QuitGame_KeyPressed
 *  @0x462bc / QuitApp @0x63c9c. Returns the NEW _isQuitGame (0/1). */
/**
 * @param {number} v
 * @returns {number}
 */
export function quitConfirmToggle(v) {
  return Math.max(0, 1 - v);
}

/* QuitGame_checkTouchPoint @0x45dd0 / QuitApp @0x63138 — the TOUCH zones
 *  are (40,251,66,16) 예 and (134,251,66,16) 아니오, NOT the drawn button
 *  rects (91/149 centres). First tap on the non-selected side selects it;
 *  a tap on the already-selected side confirms (key -5). */
/**
 * @param {number} x
 * @param {number} y
 * @param {number} v
 * @returns {SecondaryOutcome}
 */
export function quitConfirmTapOutcome(x, y, v) {
  const q = ROP2_QUIT_CONFIRM.zones;
  if (pointInZoneRoP2(x, y, q.yes)) {
    if (v === 0) return { action: 'select', v: 1 };
    return { action: 'confirm' };
  }
  if (pointInZoneRoP2(x, y, q.no)) {
    if (v !== 0) return { action: 'select', v: 0 };
    return { action: 'confirm' };
  }
  return { action: 'none' };
}

/* OK (-5/'5'): v == 0 (아니오) -> cancel to `targets[variant].cancel`;
 *  v != 0 (예) -> `targets[variant].confirm` ('main-menu' for QuitGame =
 *  _isMustRead + setLoadWhat(5) @0x46354; 'app-exit-policy' for QuitApp =
 *  MC_knlExit(0x1b) @0x63ce8, browser-substituted by the host).
 *  CLR (-16) == OK-with-아니오. QuitGame ALSO maps CLR via the subTitle
 *  band (hasBackBand); QuitApp has no band (0x63138). */
/**
 * @param {'quit-game' | 'quit-app'} variant
 * @param {number} v
 * @returns {SecondaryOutcome}
 */
export function quitConfirmOkOutcome(variant, v) {
  const t = ROP2_QUIT_CONFIRM.targets[variant];
  if (!t) throw new RangeError(`rop2 secondary: quit variant ${variant}`);
  return v === 0 ? { action: t.cancel } : { action: t.confirm };
}

/* -------------------------------------------------------------- HelpMenu -- */

/* Section tab zones (74+12i, 180, 9, 14) — HelpMenu_checkTouchPoint
 *  @0x46044. A hit switches IMMEDIATELY (no confirm tap); setText(row)
 *  re-paginates (caller clamps its page to 0). */
/**
 * @param {number} x
 * @param {number} y
 * @returns {number}
 */
export function helpTabAt(x, y) {
  const t = ROP2_HELPMENU.tabs;
  for (let i = 0; i < t.count; i += 1) {
    if (pointInZoneRoP2(x, y, { x: t.x0 + t.step * i, y: t.y, w: t.zone.w, h: t.zone.h })) return i;
  }
  return -1;
}

/* helpTabOutcome: i != current -> {action:'switch', tab}; same -> {action:
 *  'none'} (native only writes when the row differs). */
/**
 * @param {number} i
 * @param {number} current
 * @returns {SecondaryOutcome}
 */
export function helpTabOutcome(i, current) {
  if (i < 0 || i === current) return { action: 'none' };
  return { action: 'switch', tab: i };
}

/* helpBodyHit: check HelpMenu body touch zone (24,212,190,62 native; 24,212,190,90 covering line 6 under ROP2-B20). */
/**
 * @param {number} x
 * @param {number} y
 * @param {{ policy?: any }} [options]
 * @returns {boolean}
 */
export function helpBodyTouchAt(x, y, { policy = null } = {}) {
  const b = ROP2_HELPMENU.body;
  if (pointInZoneRoP2(x, y, b)) return true;
  if (!pointInZoneRoP2(x, y, { x: b.x, y: b.y, w: b.w, h: 90 })) return false;
  return rop2HelpBodyHeight(policy) >= 90;
}

/* Section L/R keys: MenuFrame_keyLeftRight @0x612f4 -> shiftCurSel3 @0x6126c
 *  over 8 sections: LEFT (s-1+8)%8, RIGHT (s+1)%8 — the host re-runs
 *  setText after the change. Page keys: MenuFrame_keyPageText @0x61dd4
 *  WRAPS modulo maxPage+1 — UP at page 0 loads maxPage (@0x61e10), DOWN
 *  at the end stores 0 (@0x61e48); touch body/down/up route through the
 *  same arms via 0x38/0x32 (@0x61f68/@0x61f78).
 *  CLR: freeRes + leave (in game -> SysMenu_OnMsgOpen(0), title -> main
 *  menu) — reported as 'cancel'. */
/**
 * @param {number} key
 * @param {number} section
 * @param {number} page
 * @param {number} maxPage
 * @returns {Record<string, any>}
 */
export function helpKeyOutcome(key, section, page, maxPage) {
  const k = roP2SecondaryKeyCode(key);
  if (k === 'left') return { action: 'section', section: (section - 1 + ROP2_HELPMENU.sections) % ROP2_HELPMENU.sections, page: 0 };
  if (k === 'right') return { action: 'section', section: (section + 1) % ROP2_HELPMENU.sections, page: 0 };
  if (k === 'up') return { action: 'page', page: page <= 0 ? maxPage : page - 1 };
  if (k === 'down') return { action: 'page', page: page >= maxPage ? 0 : page + 1 };
  if (k === 'cancel') return { action: 'cancel', freeRes: true };
  return { action: 'none' };
}

/* ------------------------------------------------- tab -> surface routing -- */

/* GameMenu_select @0x47438 corrected leaf map (root frame is NOT a tab —
 *  GameMenu_OnMsgOpen(-1) stays on GameMenu_Render @0x49918). item/char/
 *  keyword/map belong to the committed menu leaves; opt/sys are here. */
export const ROP2_LEAF_SURFACE_BY_TAB = Object.freeze({
  0: 'item-menu',
  1: 'char-menu',
  2: 'keyword-menu',
  3: 'minimap',
  4: 'opt-menu',
  5: 'sys-menu',
});

/* The self-ignore tab of each secondary leaf (independent native proof of
 *  the numbering: OptMenu `cmp r6,#4` @0x47520, SysMenu `cmp r0,#5` @0x49ae0). */
export const ROP2_SELF_TAB = Object.freeze({ 'opt-menu': ROP2_OPT_TAB, 'sys-menu': ROP2_SYS_TAB });

/* Title-side entries (MenuFrame_selectMainMenu @0x6389c): row 1 ->
 *  SM_StopSound + OptMenu_OnMsgOpen(1,0) (subTitle 1, _bInGame == 0 — no
 *  leaf strip); row 2 -> HelpMenu_OnMsgOpen(1); row 5 -> QuitApp. Rows 3/4
 *  are the EXCLUDED network/cash entries — listed null so a host assert
 *  catches any wiring that routes them. */
export const ROP2_TITLE_SECONDARY_TARGETS = Object.freeze([
  null,                    // 0 start
  'opt-menu',              // 1 options
  'help-menu',             // 2 help
  null,                    // 3 network    — EXCLUDED BY POLICY
  null,                    // 4 cash-shop  — EXCLUDED BY POLICY
  'quit-app',              // 5 quit
]);
