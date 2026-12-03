/** GAME-PACK 4 (RoP4) in-game HUD menu (GameFrame STATE 3 submenu) overlay:
 *  committed decoders -> layout + tap outcomes (UI job).
 *
 *  This is NOT the CharMenu collection hub (2,4): the native HUD menu strip is
 *  `GameFrame` state 3 (`SelectMenu @0x9727c`), the hub is frame 4 reached
 *  through comp 9 (`ChangeFrame(2,4) @0x97358`). The name `charactermenu.js`
 *  predates the ingame-menu audit (`.analysis/rop4/spec-content/ingame-menu.md`)
 *  and stays for import stability; every entry below carries its state-3 arm.
 *
 *  Guest authority (all `libroomofprey4.arm32`; full reversal in
 *  `.analysis/rop4/spec-controls/character-menu.md` + the state machine in
 *  `ingame-menu.md` §2-§4, blob walk in `.analysis/rop4/spec-scene/uiscene.md`
 *  §5.3):
 *  - Entry: `EventMgr::onReleasedComponent @0x86480` menu comps
 *    (scene1 0x1a / scene2 0x15) gated on `[evmgr+0x7c4] > 0 @0x86528` ->
 *    `GotoCharacterMenu @0x80428`.
 *  - Overlay: scene 0_COMMON comps 4..12, release dispatch
 *    `GameFrame::onReleasedComponent @0x974c8` (`sub r1,#4 / cmp #8
 *    @0x975e0-0x975e4`, table `@0x975f0` PC+8, DEFAULT `@0x97514`); press
 *    `GameFrame::onPressedComponent @0x94628`; drawn set {5,6,8..12}
 *    (`UI_DrawSubMenu @0x94b88` via `UI_DrawSingleComponent @0x49964`);
 *    hover/open sound `0x652` (1618) @0x946cc.
 *  - Comp arms (release table @0x975f0): 4 -> `SelectMenu(5,0) @0x976a4`,
 *    5 -> inert, 6/7 -> `SelectMenu(0,0) @0x97690`, 8 -> `SelectMenu(1,0)
 *    @0x9767c`, 9 -> `SelectMenu(2,0) @0x97668`, 10 -> `SelectMenu(3,0)
 *    @0x97654`, 11 -> `SelectMenu(4,0) @0x97640`, 12 -> `SelectMenu(6,1)
 *    @0x97614`.
 *  - Comp 12 ENTERS THE SYSTEM MENU (state 4), it does NOT dismiss:
 *    `SelectMenu(6,1) @0x972bc` -> tail `@0x97458` = `SoundMgr::StopSound
 *    @0xc9570 @0x97470` + `GameData::AllTimerPause(1) @0x91d88 @0x9747c` +
 *    `SetGFState(4) @0x96d00 @0x97488` (`mov r1,#4 @0x97484`). The old
 *    `CHARMENU_CLOSE_ROP4` model ("back to play") was the audit's CRITICAL
 *    defect (ingame-menu.md §5: player could not reach Save/Option/Help/Title);
 *    move BACK means: re-typing comp 12 as `{kind:'close'}` re-shuts the
 *    system menu out of play.
 *  - The host still owns an overlay exit: state 4's comp 17 back returns the
 *    player to play through `CHARMENU_CLOSE_DISPATCH_ROP4` (app DIFF) —
 *    SelectMenu idx6/7 never dismiss to play natively; the close dispatch is
 *    a HOST affordance, never presented as a native arm.
 *
 *  Served data discipline: this module NEVER hand-authors served data.
 *  Every rect/art/label comes from `controls.js` (`CONTROLS_ROP4`
 *  `submenu-cell`, decoded from record df1882_0 via `UIData::load
 *  @0xcee3c`, fixture `tests/fixtures/rop4-controls/uiscene.json`) and
 *  every dispatch from `SUBMENU_COMP_ROP4` / `SELECT_MENU_ROP4`. Art
 *  pixels ARE staged (`public/assets4/images/ui.json` `controls-wire`
 *  surface: submenu 1 -> df1890_0, 8 -> df1893_0, 9..15 -> df1895_0 via
 *  the UI-auto namespace def = wire + 1945), but no committed UI-sprite
 *  canvas rasterizer exists (uiart test: "UI sprite needs are
 *  unexpressible in [the room draw-call] format — reported, not edited"),
 *  so cells paint as stroke-only host chrome + system-font labels
 *  (the route-select / item-popup precedent), each draw record carrying
 *  its staged art ref. No placeholder screen, no invented pixels.
 *
 *  Per-entry verdict (state 4 system menu + the hub/minimap/cursor/icontalk
 *  routes built by this job): comp 12 opens state 4 (`menu:system-menu-open`,
 *  src/render/rop4/systemmenu.js), comp 9 opens the hub `(2,4)
 *  @0x97358` (`menu:collect-open`, mounted by the charhub lane), comp 11
 *  opens the minimap `(2,15) @0x973b8` (`menu:minimap-open`,
 *  src/render/rop4/minimap.js), comps 6/7 take `SelectMenu(0) @0x972d8`
 *  (`ChangeCursorType @0x949b8` — cursor4.js owns the type write), comp 4
 *  takes `SelectMenu(5) @0x973c4` (`EventMgr::CheckAndDoEvent(-1,4) @0x88eb8
 *  @0x973e4` — the VM's own event gate decides), comp 8 inventory and comp
 *  10 timeline stay as built. Nothing fails closed anymore EXCEPT an
 *  unevaluable gate: a supplied-and-closed gate raises the menu-lock popup
 *  (`SetMenuLockPop @0x95228`, text `GetText(0xc)`/`GetText(0x15)`
 *  @0x9529c/@0x952e8, drawn @0x950ec via @0x7c6d8).
 *
 *  Gates ride the LIVE session cells the host reads (never baked here):
 *  `menuFlags4` (gd+0x1878/0x1879/0x187a via `getMenuFlags4` — state4.js:478),
 *  the map id (`session.mapId` — native `[CSVData+0x3c+ch*12] != 0 @0x973a8`).
 *  `gates === null` (host without cells) routes the native outcome; the
 *  dispatch is safe there (CheckAndDoEvent returns 0 when no event parks).
 *
 *  Pure: layout in, geometry out. No DOM, no VM import, no pixels.
 */

import {
  CONTROLS_ROP4,
  SUBMENU_COMP_ROP4,
  touchInRegion4,
  menuGateOpen4,
} from '../../render/controls.js';

/** Logical playfield (`SCREEN_ROP4`: 400x240 landscape). */
export const ROP4_CHARMENU_LOGICAL = Object.freeze({ w: 400, h: 240 });

/**
 * System-menu entry (comp 12 `01_m_menu` -> `SelectMenu(6,1) @0x97614`
 * (`mov r1,#6 @0x97618` + `mov r2,#1 @0x9761c`, `bl @0x9727c @0x97620`) ->
 * arm `@0x972bc` -> tail `@0x97458`: StopSound `@0x97470`, AllTimerPause(1)
 * `@0x9747c`, `mov r1,#4 @0x97484`, SetGFState(4) `@0x97488`).
 * Replaces the WRONG `CHARMENU_CLOSE_ROP4` (the dismiss-to-play model the
 * ingame-menu audit pinned as the CRITICAL port bug; move BACK means:
 * restoring that constant + the `{kind:'close'}` dest re-hides Save/Option/
 * Help/Title from play). The dispatch word is owned by the systemmenu mount
 * (`src/render/rop4/systemmenu.js`); this alias pins the menu side of the
 * handoff to the same string (never a second word).
 */
export const CHARMENU_SYSTEM_MENU_ROP4 = Object.freeze({
  comp: 12,
  selectMenu: 6,
  r2: 1,
  selectAddr: 0x972bc,
  enterAddr: 0x97458,
  setState4Addr: 0x97484,
  setGFStateAddr: 0x96d00,
  releaseAddr: 0x97614,
});
export const CHARMENU_SYSTEM_MENU_OPEN_DISPATCH_ROP4 = 'menu:system-menu-open';

/**
 * Inventory entry (comp 8 `01_m_inven` -> `SelectMenu(1) @0x9767c` ->
 * `ChangeFrame(2,3)`): served by the inventory frame
 * (`src/render/rop4/inventoryframe.js`; close is comp 25/28 -> verb-3 POP).
 * The dispatch word is owned by the inventory frame; this alias pins the
 * menu side of the handoff to the same string (never a second word).
 */
export const CHARMENU_INVENTORY_COMP_ROP4 = 8;
export const CHARMENU_INVENTORY_OPEN_DISPATCH_ROP4 = 'menu:inventory-open';

/**
 * Timeline entry (comp 10 `01_m_time` -> `SelectMenu(3) @0x973ec` ->
 * `ChangeFrame(2,14) @0x97444`, gated on `[gd+0x1879] == 0 @0x97404` — the
 * op33 `menuFlags4[1]` byte — and the `[gd+0x192b]` open-counter write
 * `@0x97420-@0x97438` (refuse past 29 -> @0x974a4; the lock popup else-arm
 * is @0x97318 -> SetMenuLock @0x95228)). Served by the timeline frame
 * (`src/render/rop4/timeline.js` + `src/ui/rop4/timeline.js`; close is the
 * comp-42 arm, state 0xe + SFX 1618 @0xcb900/@0xcb940). The dispatch word is
 * owned by the timeline mount; this alias pins the menu side of the handoff
 * to the same string (never a second word). The gates themselves ride the
 * live session in the host (app.js DIFF, timeline-build.md §3).
 */
export const CHARMENU_TIMELINE_COMP_ROP4 = 10;
export const CHARMENU_TIMELINE_OPEN_DISPATCH_ROP4 = 'menu:timeline-open';

/**
 * Collection-hub entry (comp 9 `01_m_collect` -> `SelectMenu(2) @0x97668` ->
 * arm `@0x97324` -> `ChangeFrame(2,4) @0x97358`), gated on
 * `[gd+0x1878] == 0 @0x97338` (op33 `menuFlags4[0]`). Served by the CharMenu
 * hub mount (frame 4 ctor @0x50fdc, uiScene 4_COLLEC_BASE; app.js owns the
 * landing — charhub-build.md §5). Gate fail -> SetMenuLockPop(1) @0x97318.
 */
export const CHARMENU_COLLECT_COMP_ROP4 = 9;
export const CHARMENU_COLLECT_OPEN_DISPATCH_ROP4 = 'menu:collect-open';

/**
 * MiniMap entry (comp 11 `01_m_map` -> `SelectMenu(4) @0x97640` -> arm
 * `@0x97364` -> `ChangeFrame(2,15) @0x973b8`), gated on `[gd+0x187a] == 0
 * @0x9736c-@0x97378` (op33 `menuFlags4[2]`) AND the Table 9 map row
 * `[CSVData+0x3c+ch*12] != 0 @0x973a8` (port lane: the live `session.mapId`).
 * Served by the minimap frame (src/render/rop4/minimap.js +
 * src/ui/rop4/minimap.js; close is the only touch, minimap-frame.md).
 */
export const CHARMENU_MAP_COMP_ROP4 = 11;
export const CHARMENU_MAP_OPEN_DISPATCH_ROP4 = 'menu:minimap-open';

/**
 * Cursor-mode twins (comps 6/7 `01_m_hand`/`01_m_chang` -> `SelectMenu(0,0)
 * @0x97690` -> arm `@0x972d8`): `ChangeCursorType @0x949b8` (bl @0x972d8),
 * `TimerPause(1) @0x91cd8 @0x972ec`, `InsTimerPause(1) @0x91b28 @0x972f8`.
 * No gate on this arm. The cursor-type write belongs to cursor4.js (the
 * SetCursorType family @0x888ac, vm case 13/15); the host applies it (DIFF).
 * `UI_DrawChangeIcon @0x94b64` swaps comp 7's icon while the mode is on
 * (PostRender state-3 leg @0x963b4 — cursor-build.md owns the icon).
 */
export const CHARMENU_CURSOR_COMPS_ROP4 = Object.freeze([6, 7]);
export const CHARMENU_CURSOR_DISPATCH_ROP4 = 'menu:cursor-type';

/**
 * Situation/talk icon (comp 4 `00_c_icontalk` -> `SelectMenu(5,0) @0x976a4`
 * -> arm `@0x973c4`): gate `[GameFrame+0xd0] != 0 @0x973c4`, pass ->
 * `EventMgr::CheckAndDoEvent(-1, 4) @0x88eb8 @0x973e4`, fail -> return 0
 * (@0x972d0). The port has NO [GF+0xd0] cell (the situ-draw flag is
 * unaudited — disclosed, not invented): with `gates.situDraw` supplied the
 * arm follows the native gate exactly; without it the dispatch rides the
 * VM's own CheckAndDoEvent decision (trigger-4 with nothing parked returns
 * 0 natively — events4.js), which is the same observable no-op. Never baked.
 */
export const CHARMENU_ICONTALK_COMP_ROP4 = 4;
export const CHARMENU_ICONTALK_DISPATCH_ROP4 = 'menu:icontalk-event';
export const CHARMENU_ICONTALK_REFUSED_DISPATCH_ROP4 = 'menu:icontalk-refused';

/** Menu-lock popup dispatch (gates CLOSED, `SetMenuLockPop @0x95228`:
 *  [frame+0xa9]:=1 @0x95248, text GetText(0xc) '사용 불가능 메뉴' @0x952e8 /
 *  GetText(0x15) '저장 불가능' @0x9529c, drawn @0x950ec via @0x7c6d8,
 *  dismissed FreeMenuLockPop @0x94bec). */
export const CHARMENU_LOCK_POPUP_DISPATCH_ROP4 = 'menu:lock-popup';
/** Lock-popup text ids the native raises (t_ko bank strings, staged
 *  `public/assets4/data/t_ko.json`): 12 generic menu lock, 21 save lock. */
export const CHARMENU_LOCK_POPUP_TEXT_IDS_ROP4 = Object.freeze({ generic: 0xc, save: 0x15 });

/** Overlay open/close dispatch words (the state the app changes). */
export const CHARMENU_OPEN_DISPATCH_ROP4 = 'menu:character-menu-open';
export const CHARMENU_CLOSE_DISPATCH_ROP4 = 'menu:character-menu-close';
export const CHARMENU_INERT_DISPATCH_ROP4 = 'menu:character-menu-inert';
export const CHARMENU_MISS_DISPATCH_ROP4 = 'parked:character-menu';

/**
 * Per-entry fail-closed reasons. ALL entries are served now (state 4 system
 * menu, hub, minimap, cursor type and icontalk joined with the system-menu
 * build; timeline joined with cbe8543), so the map is EMPTY. Move BACK means:
 * restoring any `comp: 'menu:unbuilt-*'` line here re-breaks that live route
 * in `layoutCharacterMenu4`/`selectCharacterMenuAt` (the old owners were
 * 4/6/7 'menu:unbuilt-talk-confirm'/'menu:unbuilt-hand-change', 9
 * 'menu:unbuilt-collection', 11 'menu:unbuilt-map', 10 'menu:unbuilt-timeline').
 * SelectMenu arms: idx0 `@0x972d8`, idx1 `@0x97304`, idx2 `@0x97324`,
 * idx3 `@0x973ec`, idx4 `0x97364`, idx5 `0x973c4`, idx6 `@0x972bc`
 * (all `libroomofprey4.arm32`).
 */
export const CHARMENU_FAIL_CLOSED_ROP4 = Object.freeze({});

/**
 * The per-comp native gate (cell + read site + pass rule) laid on the
 * entries; `gates` (see `selectCharacterMenuAt`) carries the LIVE values the
 * host reads from the session cells — this module never reads a VM itself.
 */
const CHARMENU_GATES_ROP4 = Object.freeze({
  9: Object.freeze({ cell: 'gd+0x1878', lane: 'menuFlags4[0]', addr: 0x97338, passWhen: 'zero', failArm: 0x9731c }),
  10: Object.freeze({ cell: 'gd+0x1879', lane: 'menuFlags4[1]', addr: 0x97400, passWhen: 'zero', failArm: 0x97318 }),
  11: Object.freeze({
    cells: Object.freeze([
      Object.freeze({ cell: 'gd+0x187a', lane: 'menuFlags4[2]', addr: 0x97378, passWhen: 'zero' }),
      Object.freeze({ cell: '[CSVData+0x3c+ch*12] (Table 9 mapId row)', lane: 'mapId', addr: 0x973a8, passWhen: 'nonzero' }),
    ]),
    failArm: 0x97318,
  }),
  4: Object.freeze({ cell: 'GameFrame+0xd0 (SetSituDraw flag — NO port cell)', lane: 'situDraw', addr: 0x973c4, passWhen: 'nonzero' }),
});

/** Blob labels in comp order 4..12 (uiscene fixture, `UISCENE_BLOB_ROP4`). */
const CHARMENU_LABELS_ROP4 = Object.freeze({
  4: '00_c_icontalk',
  5: '01_m_bg',
  6: '01_m_hand',
  7: '01_m_chang',
  8: '01_m_inven',
  9: '01_m_collect',
  10: '01_m_time',
  11: '01_m_map',
  12: '01_m_menu',
});

/** Staged-art refs per wire id (ui.json `controls-wire` surface). */
const CHARMENU_STAGED_ART_ROP4 = Object.freeze({
  1: 'df1890_0 (def = wire 1 + 1945)',
  8: 'df1893_0 (def = wire 8 + 1945)',
  9: 'df1895_0 (def = wire 9 + 1945)',
  10: 'df1895_0 (def = wire 10 + 1945)',
  11: 'df1895_0 (def = wire 11 + 1945)',
  12: 'df1895_0 (def = wire 12 + 1945)',
  13: 'df1895_0 (def = wire 13 + 1945)',
  14: 'df1895_0 (def = wire 14 + 1945)',
  15: 'df1895_0 (def = wire 15 + 1945)',
});

function fail(what, msg) {
  throw new RangeError(`rop4 charactermenu: ${what} ${msg}`);
}

function submenuCellControl() {
  const found = CONTROLS_ROP4.find((c) => c.control === 'submenu-cell');
  if (!found) fail('layout', 'controls.js has no submenu-cell control');
  return found;
}

/** True when the LIVE gate value passes (`passWhen` per CHARMENU_GATES_ROP4). */
function gateValuePasses(rule, value) {
  if (value === undefined || value === null || !Number.isInteger(value)) return null; // unevaluable
  return rule === 'zero' ? value === 0 : value !== 0;
}

/**
 * Lay out the overlay from the committed decoders (never hand-authored).
 * @returns frozen `{entries: [{comp, label, rect, art, staged, selectMenu,
 *   releaseAddr, dest, gate}], chrome}` where `dest` is
 *   `{kind:'system-menu'|'inventory'|'timeline'|'collect'|'map'|'cursor'|
 *   'icontalk'|'inert'}`. Fail-closed when the committed shape drifts
 *   (missing comp, bad rect).
 */
export function layoutCharacterMenu4() {
  const cell = submenuCellControl();
  const byRelease = new Map(SUBMENU_COMP_ROP4.release.map((r) => [r.comp, r]));
  const entries = [4, 5, 6, 7, 8, 9, 10, 11, 12].map((comp) => {
    const key = `comp${comp}`;
    const rect = cell.rect?.[key] ?? null;
    if (!rect || !Number.isInteger(rect.x) || !Number.isInteger(rect.y)
      || !Number.isInteger(rect.w) || !Number.isInteger(rect.h)) {
      fail('layout', `submenu-cell rect comp${comp} missing or malformed`);
    }
    const art = cell.art?.[key];
    if (!Number.isInteger(art)) fail('layout', `submenu-cell art comp${comp} missing`);
    const rel = byRelease.get(comp);
    if (!rel) fail('layout', `SUBMENU_COMP_ROP4 has no release arm for comp ${comp}`);
    const label = CHARMENU_LABELS_ROP4[comp];
    if (typeof label !== 'string') fail('layout', `blob label comp${comp} missing`);
    const staged = CHARMENU_STAGED_ART_ROP4[art];
    if (typeof staged !== 'string') fail('layout', `wire art ${art} (comp${comp}) has no staged ref`);
    let dest;
    if (rel.selectMenu === null) dest = Object.freeze({ kind: 'inert' });
    else if (comp === CHARMENU_SYSTEM_MENU_ROP4.comp) dest = Object.freeze({ kind: 'system-menu' });
    else if (comp === CHARMENU_INVENTORY_COMP_ROP4) dest = Object.freeze({ kind: 'inventory' });
    else if (comp === CHARMENU_TIMELINE_COMP_ROP4) dest = Object.freeze({ kind: 'timeline' });
    else if (comp === CHARMENU_COLLECT_COMP_ROP4) dest = Object.freeze({ kind: 'collect' });
    else if (comp === CHARMENU_MAP_COMP_ROP4) dest = Object.freeze({ kind: 'map' });
    else if (CHARMENU_CURSOR_COMPS_ROP4.includes(comp)) dest = Object.freeze({ kind: 'cursor' });
    else if (comp === CHARMENU_ICONTALK_COMP_ROP4) dest = Object.freeze({ kind: 'icontalk' });
    else {
      const reason = CHARMENU_FAIL_CLOSED_ROP4[comp];
      if (typeof reason !== 'string') fail('layout', `comp${comp} has no fail-closed reason`);
      dest = Object.freeze({ kind: 'fail-closed', reason });
    }
    return Object.freeze({
      comp, label,
      rect: Object.freeze({ ...rect }),
      art, staged,
      selectMenu: rel.selectMenu,
      releaseAddr: rel.addr,
      dest,
      gate: CHARMENU_GATES_ROP4[comp] ?? null,
    });
  });
  return Object.freeze({
    entries: Object.freeze(entries),
    chrome: 'UNKNOWN: host-chrome stroke cells (no committed UI-sprite canvas rasterizer; staged pixels cited per cell, never composited)',
  });
}

/**
 * Hit-test a logical 400x240 point against the laid-out entries.
 * Native test is the inclusive AABB (`Touch_IsInRegion @0x97e24`).
 * @returns the hit entry, or null on a miss. Non-integer points miss.
 *   Note comp 6/7 share one rect AND one dispatch (twins); comp 5's 0x0
 *   box hits only its exact anchor point and resolves inert.
 */
export function characterMenuHitAt(layout, x, y) {
  if (!layout || !Array.isArray(layout.entries)) fail('hit', 'layout with entries required');
  if (!Number.isInteger(x) || !Number.isInteger(y)) return null;
  for (const entry of layout.entries) {
    const r = entry.rect;
    if (touchInRegion4(x, y, r.x, r.y, r.w, r.h)) return entry;
  }
  return null;
}

/** Read the LIVE gate value for one gate cell from the host-supplied gates
 *  (`menuFlags4[i]` for gd+0x1878+i, `mapId` for the Table 9 row cell).
 *  Returns true/false when evaluable, null when the host supplied no value. */
function gateValueFor(gate, gates) {
  if (!gate) return null;
  const valueForCell = (sub) => {
    if (sub.lane === 'mapId') return gates.mapId;
    if (sub.lane === 'situDraw') return gates.situDraw;
    const idx = Number(sub.lane.match(/\[(\d)\]$/)[1]); // 'menuFlags4[i]'
    return gates.menuFlags4?.[idx];
  };
  if (gate.cells) {
    // comp 11: BOTH cells must pass (gd+0x187a zero, map row non-zero).
    let evaluable = true;
    for (const sub of gate.cells) {
      const v = gateValuePasses(sub.passWhen, valueForCell(sub));
      if (v === null) evaluable = false;
      else if (!v) return false;
    }
    return evaluable ? true : null;
  }
  return gateValuePasses(gate.passWhen, valueForCell(gate));
}

/**
 * Resolve a tap on the overlay to its outcome (pure; the host applies it).
 * `gates` (optional) carries the LIVE cell values the host read:
 * `{ menuFlags4: [gd+0x1878, gd+0x1879, gd+0x187a], mapId, situDraw? }`.
 * A supplied-and-closed gate yields `{outcome:'lock-popup'}` (SetMenuLockPop
 * @0x95228 @0x97318/@0x9731c — comp 10's own counter arm @0x97400/@0x97420 is
 * host-applied, timeline-build.md §3); an unsupplied gate routes the native
 * outcome (the host/VM decides — never a baked open, see the header).
 * @returns frozen `{outcome, comp, selectMenu, dispatch}` where outcome is
 *   'system-menu' | 'inventory' | 'timeline' | 'collect' | 'map' | 'cursor' |
 *   'icontalk' | 'icontalk-refused' | 'lock-popup' | 'inert' | 'miss' |
 *   'fail-closed' (empty map today).
 */
export function selectCharacterMenuAt(layout, x, y, gates = null) {
  const hit = characterMenuHitAt(layout, x, y);
  if (hit === null) {
    return Object.freeze({
      outcome: 'miss', comp: null, selectMenu: null,
      dispatch: CHARMENU_MISS_DISPATCH_ROP4,
    });
  }
  if (hit.dest.kind === 'system-menu') {
    return Object.freeze({
      outcome: 'system-menu', comp: hit.comp, selectMenu: hit.selectMenu,
      dispatch: CHARMENU_SYSTEM_MENU_OPEN_DISPATCH_ROP4,
      via: `SelectMenu(6,1) @0x972bc -> SetGFState(4) @0x97488 (state-4 entry tail @0x97458)`,
    });
  }
  if (hit.dest.kind === 'inventory') {
    return Object.freeze({
      outcome: 'inventory', comp: hit.comp, selectMenu: hit.selectMenu,
      dispatch: CHARMENU_INVENTORY_OPEN_DISPATCH_ROP4,
    });
  }
  if (hit.dest.kind === 'timeline') {
    if (gates) {
      const passed = gateValueFor(hit.gate, gates);
      if (passed === false) {
        return Object.freeze({
          outcome: 'lock-popup', comp: hit.comp, selectMenu: hit.selectMenu,
          dispatch: CHARMENU_LOCK_POPUP_DISPATCH_ROP4,
          gate: { cell: hit.gate.cell, addr: hit.gate.addr, value: gates.menuFlags4?.[1] },
          textId: CHARMENU_LOCK_POPUP_TEXT_IDS_ROP4.generic,
          via: 'SelectMenu(3) gate fail @0x97318 -> SetMenuLockPop @0x95228',
        });
      }
    }
    return Object.freeze({
      outcome: 'timeline', comp: hit.comp, selectMenu: hit.selectMenu,
      dispatch: CHARMENU_TIMELINE_OPEN_DISPATCH_ROP4,
    });
  }
  if (hit.dest.kind === 'collect') {
    if (gates) {
      const passed = gateValueFor(hit.gate, gates);
      if (passed === false) {
        return Object.freeze({
          outcome: 'lock-popup', comp: hit.comp, selectMenu: hit.selectMenu,
          dispatch: CHARMENU_LOCK_POPUP_DISPATCH_ROP4,
          gate: { cell: hit.gate.cell, addr: hit.gate.addr, value: gates.menuFlags4?.[0] },
          textId: CHARMENU_LOCK_POPUP_TEXT_IDS_ROP4.generic,
          via: 'SelectMenu(2) gate fail @0x9731c -> SetMenuLockPop @0x95228',
        });
      }
    }
    return Object.freeze({
      outcome: 'collect', comp: hit.comp, selectMenu: hit.selectMenu,
      dispatch: CHARMENU_COLLECT_OPEN_DISPATCH_ROP4,
      via: 'SelectMenu(2) @0x97324 -> ChangeFrame(2,4) @0x97358 (hub)',
    });
  }
  if (hit.dest.kind === 'map') {
    if (gates) {
      const passed = gateValueFor(hit.gate, gates);
      if (passed === false) {
        return Object.freeze({
          outcome: 'lock-popup', comp: hit.comp, selectMenu: hit.selectMenu,
          dispatch: CHARMENU_LOCK_POPUP_DISPATCH_ROP4,
          gate: { cells: hit.gate.cells.map((c) => ({ cell: c.cell, addr: c.addr })) },
          textId: CHARMENU_LOCK_POPUP_TEXT_IDS_ROP4.generic,
          via: 'SelectMenu(4) gate fail @0x97318 -> SetMenuLockPop @0x95228',
        });
      }
    }
    return Object.freeze({
      outcome: 'map', comp: hit.comp, selectMenu: hit.selectMenu,
      dispatch: CHARMENU_MAP_OPEN_DISPATCH_ROP4,
      via: 'SelectMenu(4) @0x97364 -> ChangeFrame(2,15) @0x973b8 (minimap)',
    });
  }
  if (hit.dest.kind === 'cursor') {
    return Object.freeze({
      outcome: 'cursor', comp: hit.comp, selectMenu: hit.selectMenu,
      dispatch: CHARMENU_CURSOR_DISPATCH_ROP4,
      via: 'SelectMenu(0) @0x972d8 -> ChangeCursorType @0x949b8 + TimerPause(1) @0x91cd8 + InsTimerPause(1) @0x91b28',
    });
  }
  if (hit.dest.kind === 'icontalk') {
    if (gates && typeof gates.situDraw === 'number' && gates.situDraw === 0) {
      return Object.freeze({
        outcome: 'icontalk-refused', comp: hit.comp, selectMenu: hit.selectMenu,
        dispatch: CHARMENU_ICONTALK_REFUSED_DISPATCH_ROP4,
        via: 'SelectMenu(5) gate fail [GF+0xd0]==0 @0x973c4 -> return 0 @0x972d0 (inert)',
      });
    }
    return Object.freeze({
      outcome: 'icontalk', comp: hit.comp, selectMenu: hit.selectMenu,
      dispatch: CHARMENU_ICONTALK_DISPATCH_ROP4,
      via: 'SelectMenu(5) @0x973c4 -> CheckAndDoEvent(-1, 4) @0x88eb8 @0x973e4 (VM decides when no [GF+0xd0] cell)',
    });
  }
  if (hit.dest.kind === 'fail-closed') {
    return Object.freeze({
      outcome: 'fail-closed', comp: hit.comp, selectMenu: hit.selectMenu,
      dispatch: hit.dest.reason,
    });
  }
  return Object.freeze({
    outcome: 'inert', comp: hit.comp, selectMenu: null,
    dispatch: CHARMENU_INERT_DISPATCH_ROP4,
  });
}

/**
 * Describe the host-chrome draw calls for one layout (assertable records,
 * never pixels): one stroked cell + one system-font label per entry, in
 * comp order, each carrying its staged art ref.
 */
export function describeCharacterMenuDraw(layout) {
  if (!layout || !Array.isArray(layout.entries)) fail('draw', 'layout with entries required');
  const calls = [];
  for (const entry of layout.entries) {
    calls.push(Object.freeze({
      kind: 'char-menu-cell',
      comp: entry.comp,
      rect: entry.rect,
      stroke: '#fff',
      art: entry.art,
      staged: `STAGED:${entry.staged} (ui.json controls-wire; host chrome, not native art)`,
      label: entry.label,
      chrome: 'stroke-only host chrome (hotspot-overlay precedent; not room pixels)',
    }));
    calls.push(Object.freeze({
      kind: 'char-menu-label',
      comp: entry.comp,
      text: entry.label,
      font: 'fallback-system-font (staged MXFont has no committed canvas rasterizer)',
      at: Object.freeze({ x: entry.rect.x + 4, y: entry.rect.y + 12 }),
    }));
  }
  return Object.freeze({
    calls: Object.freeze(calls),
    geometry: 'NATIVE: scene-0 state-0 blob rects at 400x240 (controls.js submenu-cell)',
    transparency: 'no staged pixels composited; alpha rule untouched (black 0x0000 stays opaque per decodeChildToRgba)',
  });
}

/**
 * Overlay open gate: the native menu gate (`[evmgr+0x7c4] > 0 @0x86528`,
 * writer unaudited) stays conservative and fail-closed — the overlay opens
 * only at room idle. Re-exports the committed gate (no new mechanism).
 */
export function characterMenuGateOpen4(wait) {
  return menuGateOpen4(wait);
}

/**
 * Overlay open/close latch (host-owned; one overlay at a time).
 * `open(wait)` fails closed (returns false, stays shut) unless the gate
 * is open; `close()` always shuts; `isOpen()` reports. Close is the HOST
 * affordance behind `CHARMENU_CLOSE_DISPATCH_ROP4` (state-4 back to play) —
 * no state-3 comp dismisses natively (comp 12 enters state 4).
 */
export function createCharacterMenu4() {
  let open = false;
  return Object.freeze({
    isOpen: () => open,
    open(wait) {
      if (!characterMenuGateOpen4(wait)) return false;
      open = true;
      return true;
    },
    close() {
      open = false;
      return true;
    },
  });
}
