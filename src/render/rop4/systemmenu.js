/** GAME-PACK 4 (RoP4) SYSTEM MENU (GameFrame STATE 4, SelectSystemMenu
 *  @0x97128): the `06_system` four-row panel + `03_i_btn_back`, laid on the
 *  LIVE display halves. Pure plan builder + hit-test + host-chrome records;
 *  no DOM, no VM import, no fs, no image opened anywhere.
 *
 *  Native ground (all `libroomofprey4.arm32`; ingame-menu.md §3.2 arm 6,
 *  §3.3, §4):
 *  - Entry: state-3 comp 12 -> `SelectMenu(6,1) @0x972bc` -> tail `@0x97458`
 *    (StopSound @0xc9570 @0x97470, AllTimerPause(1) @0x91d88 @0x9747c,
 *    `mov r1,#4 @0x97484`, SetGFState(4) @0x96d00 @0x97488).
 *  - Dispatch: `GameFrame::SelectSystemMenu @0x97128`, `cmp r1,#4 @0x97140`,
 *    table `@0x97144`, PC+8 base `0x9714c`, DEFAULT `@0x971bc`.
 *    case 0 @0x9714c->@0x971d0 Save: gate `[gd+0x187b] == 0 @0x971e4`; pass ->
 *      `ChangeFrame(2,28) @0x97258` (SelSaveSlotFrame); fail -> `@0x971f8`
 *      `SetMenuLockPop @0x95228` (false-arg custom-slot tail @0x952f8 loads
 *      GetText(0x10) into [r4+0xd4] @0x95310; texts GetText(0x15) @0x9529c
 *      '저장 불가능' / GetText(0xc) @0x952e8 '사용 불가능 메뉴', drawn @0x950ec
 *      through @0x7c6d8).
 *    case 1 @0x97150->@0x971fc Option: `ChangeFrame(2,27) @0x97204` (+ clears
 *      [GameApp+9]). case 2 @0x97154->@0x9721c Help: `ChangeFrame(2,25) @0x97228`.
 *      case 3 @0x97158->@0x9722c Title: StopSound @0xc9570 @0x97238 +
 *      `ChangeFrame(1,0) @0x97244` (MenuFrame). case 4 @0x9715c->@0x97160 Back:
 *      SetGFState(3) @0x96d00 @0x97190 (`mov r1,#3 @0x97184`).
 *  - Touch: comp 13 (`06_system`) release dispatches `SelectSystemMenu(row)`
 *    (@0x976cc, row = sub-frame) + SFX 1618 (0x652) @0x97578; comp 17
 *    (`03_i_btn_back`) release -> `SelectSystemMenu(4)` @0x975b0 + SFX 1622
 *    (0x656) @0x975b8 + BGM resume.
 *  - Paint (`PostRender @0x96294`, state-4 leg): draws comps 5, 17 (@0x96364
 *    `mov r2,#5`, @0x9637c `mov r2,#0x11`) and comp 13 with the header text at
 *    `(X + 0x2e, Y + 0x32)` (add words @0x96450/@0x96430, position getters
 *    @0x49274/@0x49238 bl @0x964ac/@0x96494), foreground 0x00948b7f (@0x965c8)
 *    over the 0x00222222 shadow (@0x965c4). `PreRender @0x965d0` paints the
 *    room WITHOUT dimming — only letterbox rects when the live size exceeds
 *    400x240 (black @0x96678, rects @0x96674/@0x966b8).
 *
 *  Geometry: scene-0 blob cells (record df1882_0, `UISCENE_BLOB_ROP4` framing;
 *  `at` = byte offset inside the record, re-walked by
 *  tests/rop4-system-menu-wired.test.js). Runtime rect = (baseX + dx +
 *  trunc(wp*W/100), baseY + dy + trunc(hp*H/100), frameW, frameH) — the LIVE
 *  halves the host passes (getGraphics @0x97c1c family), NEVER baked: the
 *  400x240 rows sit at (103,43)/(191,48)/(100,91)/(174,95) and shift by
 *  (+wp*(W-400)/100, +hp*(H-240)/100) per size.
 *
 *  Art: row panel wire 87 -> UI-auto defs 2032 table[0]=35/table[1]=3 ->
 *  STAGED df1921_0 + df1889_0 (ui.json controls-wire); back wire 20 ->
 *  df1896_0; bg wire 8 -> df1893_0 — cited per draw record, never composited
 *  (no committed UI-sprite canvas rasterizer; the route-select / item-popup /
 *  charactermenu precedent). The header TEXT is UI-runtime copy (PostRender
 *  leg loads it through the @0x7c6d8 sink from a runtime field — not a blob
 *  string, not decoded): the plan carries the sink + offsets and fails the
 *  string CLOSED BY NAME (no invented text).
 */

import {
  SELECT_SYSTEM_MENU_ROP4,
  SUBMENU_COMP_ROP4,
  UISCENE_BLOB_ROP4,
  touchInRegion4,
} from './controls.js';

/** The state itself: `GameFrame::SetGFState(4)` — m_GFState lives at
 *  [frame+0x99]; entered at @0x97488 (bl @0x96d00), left through comp 17 ->
 *  SetGFState(3) @0x97190. */
export const ROP4_SYSTEM_MENU_STATE = Object.freeze({
  gfState: 4,
  gfStateField: 0x99,
  enterTail: 0x97458,
  enterSetAddr: 0x97488,
  backSetAddr: 0x97190,
  setGfState: 0x96d00,
  selectSystemMenu: 0x97128,
  dispatchCmp: 0x97140,
  tableAddls: 0x97144,
  tableBase: 0x9714c, // PC+8
  defaultArm: 0x971bc,
});

/** Scene-0 blob cells for the state-4 panel (offsets inside df1882_0; the
 *  faithful pins re-derive the 400x240 rects below from the record). */
export const SYSTEM_MENU_SCENE0_BLOBS = Object.freeze({
  record: UISCENE_BLOB_ROP4.record,
  bg: Object.freeze({ at: 0x0a4, comp: 5, label: '01_m_bg', x: -49, y: -119, wp: 100, hp: 50, art: 8, frame: Object.freeze({ dx: 0, dy: 0, w: 0, h: 0 }) }),
  system: Object.freeze({
    at: 0x18e, comp: 13, label: '06_system', x: -140, y: -118, wp: 50, hp: 50, art: 87,
    frames: Object.freeze([
      Object.freeze({ dx: 43, dy: 41, w: 77, h: 37 }),
      Object.freeze({ dx: 131, dy: 46, w: 77, h: 36 }),
      Object.freeze({ dx: 40, dy: 89, w: 67, h: 34 }),
      Object.freeze({ dx: 114, dy: 93, w: 95, h: 37 }),
    ]),
  }),
  back: Object.freeze({ at: 0x220, comp: 17, label: '03_i_btn_back', x: -52, y: -137, wp: 100, hp: 50, art: 20, frame: Object.freeze({ dx: 9, dy: 220, w: 45, h: 34 }) }),
});

/** Staged-art refs for the state-4 comps (ui.json `controls-wire` surface). */
export const SYSTEM_MENU_STAGED_ART_ROP4 = Object.freeze({
  5: 'df1893_0 (def = wire 8 + 1945)',
  13: 'df1921_0 + df1889_0 (def = wire 87 + 1945 = 2032, tables [35,3])',
  17: 'df1896_0 (def = wire 20 + 1945)',
});

/**
 * The four `06_system` frames -> SelectSystemMenu arms (§3.3). `gate` names
 * the LIVE VM cell the HOST reads (port lane `menuByte4` == gd+0x187B, the
 * fourth checkpoint `menuBytes` byte, op36 writer vm-rop4 @0x8b7c0 arm);
 * a closed gate raises the menu-lock popup instead of opening the frame.
 */
export const SYSTEM_MENU_ROWS_ROP4 = Object.freeze([
  Object.freeze({
    row: 0, label: 'Save', frame: 0, selIndex: 0, target: 0x971d0,
    changeFrame: Object.freeze([2, 28]), changeAddr: 0x97258,
    gate: Object.freeze({ cell: 'gd+0x187b', lane: 'menuByte4', passWhen: 'zero', readAddr: 0x971e4, failArm: 0x971f8 }),
    lockTextIds: Object.freeze({ custom: 0x10, save: 0x15 }),
  }),
  Object.freeze({
    row: 1, label: 'Option', frame: 1, selIndex: 1, target: 0x971fc,
    changeFrame: Object.freeze([2, 27]), changeAddr: 0x97204,
    extra: '[GameApp+9] := 0 (arm @0x971fc)', gate: null,
  }),
  Object.freeze({
    row: 2, label: 'Help', frame: 2, selIndex: 2, target: 0x9721c,
    changeFrame: Object.freeze([2, 25]), changeAddr: 0x97228, gate: null,
  }),
  Object.freeze({
    row: 3, label: 'Title', frame: 3, selIndex: 3, target: 0x9722c,
    changeFrame: Object.freeze([1, 0]), changeAddr: 0x97244,
    extra: 'SoundMgr::StopSound @0xc9570 @0x97238 (arm @0x9722c)', gate: null,
  }),
]);

/** Comp 17 (SelectSystemMenu 4): back to state 3 @0x97190, SFX 1622 @0x975b8. */
export const SYSTEM_MENU_BACK_ROP4 = Object.freeze({
  comp: 17, selIndex: 4, target: 0x97160, releaseAddr: 0x975b0,
  setGFState3Addr: 0x97190, sfx: 1622, sfxAddr: 0x975b8,
  via: 'comp 17 release @0x975b0 -> SelectSystemMenu(4) @0x9715c -> SetGFState(3) @0x97190 (SFX 0x656 @0x975b8, BGM resume)',
});

/** Release sounds: row 1618 (0x652) @0x97578, back 1622 (0x656) @0x975b8. */
export const SYSTEM_MENU_SFX_ROP4 = Object.freeze({
  row: 1618, rowAddr: 0x97578, back: 1622, backAddr: 0x975b8,
});

/** Header text paint contract (PostRender state-4 leg). */
export const SYSTEM_MENU_TEXT_ROP4 = Object.freeze({
  shadow: 0x00222222, shadowAddr: 0x965c4,
  fg: 0x00948b7f, fgAddr: 0x965c8,
  headerDx: 0x2e, headerDy: 0x32,
  headerDxAddr: 0x96450, headerDyAddr: 0x96430, // add words over @0x49274/@0x49238 position getters
  sink: 0x7c6d8,
  textSource: 'UNKNOWN (runtime UI text field loaded @0x963f4-@0x96408 before the @0x7c6d8 sink — NOT a blob string, NOT a decoded @0x77748 id): FAILS CLOSED BY NAME, the plan carries offsets + colours only, never invented text',
});

/** PreRender @0x965d0 contract: room painted undimmed; letterbox rects only. */
export const SYSTEM_MENU_PRERENDER_ROP4 = Object.freeze({
  addr: 0x965d0,
  dimming: 'NONE (no alpha-dim rect in state 3 or 4; the room draws via @0xa9dfc @0x96700 + DrawMapSetBack @0x94a64)',
  letterbox: Object.freeze({ black: 0xff000000, colorAddr: 0x96678, rects: Object.freeze([0x96674, 0x966b8]) }),
});

function fail(what, msg) {
  throw new RangeError(`rop4 systemmenu: ${what} ${msg}`);
}

/** Runtime rect from one blob cell at the LIVE halves (never baked). */
function blobRect(cell, frame, display) {
  const { w, h } = display;
  return Object.freeze({
    x: cell.x + (frame ? frame.dx : 0) + Math.trunc((cell.wp * w) / 100),
    y: cell.y + (frame ? frame.dy : 0) + Math.trunc((cell.hp * h) / 100),
    w: frame ? frame.w : 0,
    h: frame ? frame.h : 0,
  });
}

/**
 * Lay out the state-4 panel. `display` MUST be the LIVE halves ({w,h}
 * integers > 0 — the [graphics+0x20]/[+0x24] pattern): no default size, no
 * baking; a missing/foreign display fails closed. `gates` (optional) carries
 * the LIVE cell values the host read: `{ menuByte4 }` (gd+0x187B).
 * @returns frozen {display, comps:{bg,system,back}, rows:[{row,label,rect,
 *   selIndex,changeFrame,gate,locked,lock-popup meta}], header, sfx}
 */
export function buildRoP4SystemMenuPage({ w, h, gates = null } = {}) {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) {
    fail('layout', `LIVE display halves {w,h} required (DEVICE-DERIVED [graphics+0x20]/[+0x24] — never baked), got ${JSON.stringify({ w, h })}`);
  }
  const display = Object.freeze({ w, h });
  const b = SYSTEM_MENU_SCENE0_BLOBS;
  const rows = SYSTEM_MENU_ROWS_ROP4.map((row, i) => {
    const rect = blobRect(b.system, b.system.frames[i], display);
    let locked = null;
    if (row.gate) {
      const v = gates && Number.isInteger(gates[row.gate.lane]) ? gates[row.gate.lane] : null;
      if (v !== null) locked = !(row.gate.passWhen === 'zero' ? v === 0 : v !== 0);
    }
    return Object.freeze({
      row: row.row,
      label: row.label,
      rect,
      selIndex: row.selIndex,
      target: row.target,
      changeFrame: row.changeFrame,
      changeAddr: row.changeAddr,
      extra: row.extra ?? null,
      gate: row.gate ?? null,
      locked,
    });
  });
  const sysPos = blobRect(b.system, null, display);
  return Object.freeze({
    display,
    state: ROP4_SYSTEM_MENU_STATE.gfState,
    comps: Object.freeze({
      bg: Object.freeze({ comp: 5, label: b.bg.label, rect: blobRect(b.bg, b.bg.frame, display), art: b.bg.art, staged: SYSTEM_MENU_STAGED_ART_ROP4[5] }),
      system: Object.freeze({ comp: 13, label: b.system.label, art: b.system.art, staged: SYSTEM_MENU_STAGED_ART_ROP4[13], pos: sysPos }),
      back: Object.freeze({ comp: 17, label: b.back.label, rect: blobRect(b.back, b.back.frame, display), art: b.back.art, staged: SYSTEM_MENU_STAGED_ART_ROP4[17] }),
    }),
    rows: Object.freeze(rows),
    header: Object.freeze({
      at: Object.freeze({ x: sysPos.x + SYSTEM_MENU_TEXT_ROP4.headerDx, y: sysPos.y + SYSTEM_MENU_TEXT_ROP4.headerDy }),
      fg: SYSTEM_MENU_TEXT_ROP4.fg,
      shadow: SYSTEM_MENU_TEXT_ROP4.shadow,
      text: SYSTEM_MENU_TEXT_ROP4.textSource,
      sink: SYSTEM_MENU_TEXT_ROP4.sink,
    }),
    sfx: SYSTEM_MENU_SFX_ROP4,
    selectTable: SELECT_SYSTEM_MENU_ROP4,
    releaseArms: SUBMENU_COMP_ROP4.openButtons,
  });
}

/**
 * Hit-test a point at the LIVE halves against the laid-out panel. Native
 * test is the inclusive AABB (`Touch_IsInRegion @0x97e24`). Back wins ties
 * with nothing (the panel rows and the back button rects are disjoint at
 * every display size — 06_system lives inside (base -140..-45 scaled),
 * btn_back at x = W/2-scale + ... rows never reach it).
 * @returns {kind:'row', row} | {kind:'back'} | null.
 */
export function hitRoP4SystemMenu(plan, x, y) {
  if (!plan || !Array.isArray(plan.rows)) fail('hit', 'plan from buildRoP4SystemMenuPage required');
  if (!Number.isInteger(x) || !Number.isInteger(y)) return null;
  for (const row of plan.rows) {
    if (touchInRegion4(x, y, row.rect.x, row.rect.y, row.rect.w, row.rect.h)) {
      return Object.freeze({ kind: 'row', row: row.row, entry: row });
    }
  }
  const back = plan.comps.back.rect;
  if (touchInRegion4(x, y, back.x, back.y, back.w, back.h)) {
    return Object.freeze({ kind: 'back' });
  }
  return null;
}

/**
 * Host-chrome draw records (assertable, never pixels): stroked rows +
 * staged refs + the header text record with the native colors/offsets.
 */
export function describeRoP4SystemMenuDraw(plan) {
  if (!plan || !Array.isArray(plan.rows)) fail('draw', 'plan from buildRoP4SystemMenuPage required');
  const calls = [];
  calls.push(Object.freeze({
    kind: 'system-menu-bg',
    comp: 5,
    rect: { ...plan.comps.bg.rect },
    staged: `STAGED:${plan.comps.bg.staged} (ui.json controls-wire; host chrome, not native art)`,
  }));
  for (const row of plan.rows) {
    calls.push(Object.freeze({
      kind: 'system-menu-row',
      row: row.row,
      label: row.label,
      rect: { ...row.rect },
      art: 87,
      staged: `STAGED:${plan.comps.system.staged} (06_system panel rows)`,
      locked: row.locked,
    }));
  }
  calls.push(Object.freeze({
    kind: 'system-menu-back',
    comp: 17,
    rect: { ...plan.comps.back.rect },
    staged: `STAGED:${plan.comps.back.staged} (03_i_btn_back)`,
  }));
  calls.push(Object.freeze({
    kind: 'system-menu-header',
    text: 'UNKNOWN — fails closed by name (see SYSTEM_MENU_TEXT_ROP4.textSource)',
    at: { ...plan.header.at },
    fg: plan.header.fg,
    shadow: plan.header.shadow,
    font: 'fallback-system-font (staged MXFont has no committed canvas rasterizer)',
  }));
  return Object.freeze({
    calls: Object.freeze(calls),
    geometry: `NATIVE: scene-0 blob cells (06_system @0x${SYSTEM_MENU_SCENE0_BLOBS.system.at.toString(16)}, btn_back @0x${SYSTEM_MENU_SCENE0_BLOBS.back.at.toString(16)}, bg @0x${SYSTEM_MENU_SCENE0_BLOBS.bg.at.toString(16)}) at the LIVE ${plan.display.w}x${plan.display.h} halves`,
    paint: 'PostRender @0x96294 state-4 leg: comps 5/17 + 06_system rows, header at (X+0x2e,Y+0x32) 0x00948b7f over 0x00222222; PreRender @0x965d0 paints the room UNDIMMED (letterbox rects only)',
    transparency: 'no staged pixels composited; black 0x0000 stays opaque per decodeChildToRgba',
  });
}
