/** RoP4 (game pack 4) MISSION frame paint — the 9_COLLEC_MISS page ((2,9)/(5,9)).
 *
 *  Pure plan builder + the ONE staged pixel painter (the achievement bar);
 *  no DOM, no VM import, no fs, no image is opened anywhere. The native
 *  counterpart is `Mission` frame 9 (ctor @0x53288, uiScene `9_COLLEC_MISS`,
 *  spec `.analysis/rop4/spec-content/mission-frame.md`):
 *
 *  - 24 missions total (`mov #0xc`-page, div-by-24 magic `0x2aaaaaab`
 *    @0x52b04); 12 cells/page (`mov fp,#0xc @0x517dc`), comps 16..27
 *    (`mov r5,#0x10 @0x517f8`), 2 rows of 6 (row 1 y=-22 comps 16..21,
 *    row 2 y=34 comps 22..27, pitch 38 px: x = -86,-49,-11,27,65,103).
 *  - Per-cell reader `CM_PageComponentSet @0x5171c`: mission id at
 *    `gd+0x167e + ((page-1)*12+idx)*2` (ldrh `@0x51844-0x51854`), switch
 *    `GameData::GetMissionSwitch @0x90f50` (bl @0x5185c) over the 24-bit
 *    bank `gd+0x167a` (3 bytes; `GetBitSwitch @0x8fefc`: byte = id>>3,
 *    bit = id&7, LSB-first) — achieved -> action 1 (`mov r2,#1 @0x51824`),
 *    locked -> action 4 (`mov r2,#4 @0x51890`), cells past the tab total
 *    DEACTIVATED (`mov r2,#0` -> `UI_SetComponentActivated @0x493c8`
 *    @0x51754/@0x5176c). The READER decides: every state derives from the
 *    bank at plan-build time, never a cache across a bank change.
 *  - Tab counts (`+0x92` mirror): `Mission::CM_GetAttainmentCnt @0x51bc0`
 *    resets `[frame,#0x92]` @0x51c5c (`strb r4,[r5,#0x92]`, r4=0), loops
 *    r4 = 0..[frame,#0x90]-1 reading `gd+0x167e + r4*2` (`ldrsh r1,[r3,#6]
 *    @0x51c80`), `bl GetMissionSwitch @0x51c84`, increments on != 0
 *    (`addne r2,r2,#1 @0x51c98`, `strbne r2,[r5,#0x92] @0x51c9c`). Tab
 *    totals 24/6/10/8 (`@0x90f0c` group counts folded by the arms
 *    @0x51ce8/@0x51ccc/@0x51cb0/@0x51c3c); tab buttons 9/10/11/31 ->
 *    `CM_TabInit @0x51d0c` stores tab 0/1/2/3 to `[frame,#0xb2]`
 *    (@0x51e6c/@0x51e50/@0x51e30/@0x51e04) and recounts.
 *  - Achievement bar `CM_DrawAchievement @0x5265c` (wrapper `PostRender
 *    @0x52b20`, BL @0x52b5c, gate `UI_GetComponentAction(2) == 3`
 *    @0x52b40): scalar = `[frame,#0x92]`, pct = floor(s*100/24) (magic
 *    `0x2aaaaaab`), budget = floor(pct*216/100) (magic `0x51eb851f`) —
 *    the gauges job's arithmetic EXACTLY: laid via `buildAchievementBarSegments`
 *    (achievement.js) on the live component-8 anchor (`04_c_box` blob cell
 *    at 7705, baseX -94 / baseY -78 / 50/50 -> (106,42) at 400x240); the
 *    resolver `resolveAchievementFrameState('mission')` stays fail-closed
 *    (pinned by tests/rop4-mission-frame-faithful.test.js — this module
 *    models `+0x92` itself and never calls the throwing resolver).
 *  - Paging `CM_MovePage @0x515c0` (deactivate loop comps 0x10..0x1b
 *    @0x515f0, page re-set through @0xab6fc whose guard `cmp r3,r1 / bxle`
 *    @0xab700 refuses a start past the total): the page lives 0-based in
 *    the [frame,#0x7c] struct, effective page 1-based via @0xab750.
 *    comp 12 next (@0x5209c), comp 13 prev (@0x52158); the arms also clear
 *    the detail flag `[frame,#0x98]` (`strb r6=0` @0x52120/@0x521e0).
 *  - Detail toggle comp 15 (`04_c_boxmore`, arm @0x51f8c flips
 *    `[frame,#0x98]` per spec; when the flag was already set the native
 *    additionally fires ChangeFrame(2,6) CollectDetail @0x523f8 with the
 *    return marker `strh #9,[g,#0xc]` @0x52410).
 *  - Tab title text @0x52b80: `[frame,#0xb2] + 0xcb` (203..206, drawn at
 *    the LIVE W/2-0x56, H/2+0x5a @0x52bb0/@0x52bc0) — the string bank at
 *    @0x77748 is UNDECODED (named-chrome-faithful.md): FAILS CLOSED BY
 *    NAME, the plan carries the id only. Detail popup slots @0x513e4-
 *    @0x51444 (W/2-86,H/2+91 / W/2-69,H/2+90 / W/2+120,H/2+90): title and
 *    description ride the served catalog (`content.json` missions rows),
 *    the category label (0xcc+cat @0x515ac) is the same unread string bank
 *    -> fails closed by name.
 *  - Sibling nav comps 4 -> (5,4) @0x51fdc, 5 -> (5,7) @0x5201c, 6 ->
 *    (5,8) @0x5202c (SFX 0x656=1622 @0x51ff0); comp 7 = self no-op
 *    (@0x51eb4 -> @0x51fcc); close comp 28 -> TopState(4,0) @0x51f5c,
 *    SFX 0x652=1618 @0x51f74.
 *
 *  Component GEOMETRY is the scene-9 blob cell table (record df1882_0,
 *  UISCENE_BLOB_ROP4, `at` = byte offset inside the record, re-walked and
 *  re-pinned by tests/rop4-mission-frame-wired.test.js) resolved at the
 *  LIVE display size the caller passes: X = baseX + dx + trunc(wp*W/100),
 *  Y = baseY + dy + trunc(hp*H/100) (`UI_GetComponentPositionX/Y
 *  @0x49274/@0x49238` family). Never a baked pair — the same rects answer
 *  differently at every display size.
 *
 *  FAIL CLOSED BY NAME: every mission surface draws wire art from the
 *  unreversed UI-auto namespace (`tag_GbmData_for_UI`, uiart.md §5 —
 *  UNRESOLVABLE, staged none): cell sprites (art 53, all states), tab
 *  buttons (37/44/45/171), nav (30..33), close (2), chrome (34/35/36/46/
 *  47/48/49), bgs (54) — the same records the gallery names, same rule.
 *  This module names each and paints NOTHING for it — no restaging
 *  (another job owns staging), no invented pixels. The only staged pixels
 *  on the frame are the achievement bar strips (df2186_0 / df2187_0 via
 *  achievement.js `renderAchievementBar`, expanded through the staged
 *  record path `expandStagedChild`).
 */

import {
  buildAchievementBarSegments,
  renderAchievementBar,
  ACHIEVEMENT_BAR_FILL_ASSET,
  ACHIEVEMENT_BAR_TAIL_ASSET,
  ACHIEVEMENT_BAR_HEAD_ASSET,
} from './achievement.js';
import { expandStagedChild } from './images.js';
import { touchInRegion4, UISCENE_BLOB_ROP4 } from './controls.js';

/** Mission is frame id 9 (CreateFrame table @0x97fac sub 9 @0x97fd8); primary
 *  (2,9), reached sibling-replace (5,9) from CharMenu comp 7 @0x508dc and
 *  ColEnd comp 7 @0xd45a0. */
export const ROP4_MISSION_FRAME = Object.freeze({
  verb: 5, frame: 9, primary: [2, 9], cls: 'Mission', uiScene: '9_COLLEC_MISS',
  ctor: '0x53288',
  openVia: 'CharMenu (2,4) comp 7 @0x508dc -> ChangeFrame(5,9); ColEnd (2,8) comp 7 @0xd45a0 -> ChangeFrame(5,9)',
});

/** IMMEDIATE totals (mission-frame.md §4): 24 missions, 12 cells/page, 3-byte bank. */
export const ROP4_MISSION_TOTAL = 24; // div-by-24 magic 0x2aaaaaab @0x52b04
export const ROP4_MISSION_CELLS_PER_PAGE = 12; // `mov fp,#0xc @0x517dc`
export const ROP4_MISSION_BANK_BYTES = 3; // gd+0x167a: 3 bytes = 24 bits
export const ROP4_MISSION_ID_MAX = 23; // guard `#0x17 @0x92a70` (SetMissionSwitch @0x92a48)

/**
 * CM_TabInit @0x51d0c contract: press-button -> `[frame,#0xb2]` tab index,
 * strb pins per the faithful suite; totals are the @0x90f0c group-count arms
 * (@0x51ce8 all / @0x51ccc g0 / @0x51cb0 g1 / @0x51c3c g2) — the tab tap
 * tail @0x52098 shares the nav SFX arm @0x51fe8/@0x51ff0 (SFX 0x656 = 1622).
 */
export const ROP4_CM_TAB_BUTTONS = Object.freeze([
  Object.freeze({ comp: 9, tab: 0, id: 'tep_all', label: '04_c_tep_all', group: null, total: 24, tabAddr: 0x51e6c, body: 0x51e68, sfx: 1622, sfxAddr: 0x51ff0 }),
  Object.freeze({ comp: 10, tab: 1, id: 'tep_m01', label: '04_c_tep_m01', group: 0, total: 6, tabAddr: 0x51e50, body: 0x51e4c, sfx: 1622, sfxAddr: 0x51ff0 }),
  Object.freeze({ comp: 11, tab: 2, id: 'tep_m02', label: '04_c_tep_m02', group: 1, total: 10, tabAddr: 0x51e30, body: 0x51e2c, sfx: 1622, sfxAddr: 0x51ff0 }),
  Object.freeze({ comp: 31, tab: 3, id: 'tep_m03', label: '04_c_tep_m03', group: 2, total: 8, tabAddr: 0x51e04, body: 0x51dfc, sfx: 1622, sfxAddr: 0x51ff0 }),
]);

/** Sibling frames named by the nav comps (`onReleasedComponent @0x51e84`);
 *  comp 7 is the self no-op (@0x51eb4 -> @0x51fcc). SFX 0x656 (1622) @0x51ff0. */
export const ROP4_MISSION_NAV = Object.freeze({
  4: Object.freeze({ to: [5, 4], screen: 'ProfileBase', addr: 0x51fdc, sfx: 1622, sfxAddr: 0x51ff0 }),
  5: Object.freeze({ to: [5, 7], screen: 'Keyword', addr: 0x5201c, sfx: 1622, sfxAddr: 0x51ff0 }),
  6: Object.freeze({ to: [5, 8], screen: 'ColEnd', addr: 0x5202c, sfx: 1622, sfxAddr: 0x51ff0 }),
  7: Object.freeze({ noop: true, addr: 0x51eb4 }),
});

/** Close comp 28 (0x1c): arm @0x51f18 -> ChangeFrame(4,0) TopState @0x51f5c,
 *  SFX 0x652 (1618) @0x51f74. The in-game context arms exist (@0x51f40 reads
 *  a global byte 0x1c -> @0x5244c; @0x51f54 reads global +0xa -> @0x5238c
 *  ChangeFrame(4,2)) — the title-side mount takes the (4,0) path the spec names. */
export const ROP4_MISSION_BACK = Object.freeze({
  comp: 28, verb: 4, sub: 0,
  via: 'ChangeFrame(4,0) TopState @0x51f5c (mov r0,#4 @0x51f5c, bl @0x97bc8), SFX 0x652 @0x51f74',
  altArms: Object.freeze({ gameContext: { to: [4, 2], addr: 0x5238c, gate: 'ldrb [g,#0xa] @0x51f50 != 0 -> @0x5238c' }, other: { addr: 0x5244c, gate: 'ldrsb [g,#0x1c] == 1 @0x51f40 -> @0x5244c' } }),
});

/** Page comps: 12 next (@0x5209c), 13 prev (@0x52158), both through
 *  `CM_MovePage @0x515c0` and both clearing the detail flag (@0x52120/@0x521e0). */
export const ROP4_MISSION_PAGE_COMPS = Object.freeze({ next: 12, prev: 13 });

/** Detail toggle comp 15 flips `[frame,#0x98]` (mission-frame.md §1/§3). */
export const ROP4_MISSION_DETAIL_COMP = 15;
export const ROP4_MISSION_DETAIL_FLAG = 0x98;

/** Cell tap -> selection + `CM_SetMissionInfo @0x514a8`; the tap tail plays
 *  SFX 0x66a (1642) @0x52350/@0x52354 (`mov r1,#0x660; add r1,r1,#0xa`). */
export const ROP4_MISSION_CELL_SFX = Object.freeze({ id: 1642, addr: 0x52354 });

/** Tab title text ids: `[frame,#0xb2] + 0xcb` @0x52b80 — 203..206. */
export const ROP4_MISSION_TAB_TEXT_BASE = 0xcb;

/** Category label text ids in detail: `cat + 0xcc` @0x515ac — 204..206. */
export const ROP4_MISSION_CATEGORY_TEXT_BASE = 0xcc;

/** Fail-closed registry (uiart.md §5: UI-auto namespace UNRESOLVABLE — the
 *  same records the gallery names, same rule). */
const MISSION_ART_REASON
  = 'wire art UNRESOLVABLE in the UI-auto namespace tag_GbmData_for_UI (uiart.md §5) — records unstaged; no invented pixels, no restaging (staging is another job\'s)';

/** Undecoded UI string bank (named-chrome-faithful.md): the ids are decoded,
 *  the STRINGS are not — fail closed by name, host text pass paints nothing. */
const MISSION_TEXT_REASON
  = 'UI string bank @0x77748 UNDECODED for this id (named-chrome-faithful.md) — id carried, no invented string';

function fail(msg) {
  throw new Error(`rop4 mission: ${msg}`);
}

/** `liveSize` guard: the halves are DEVICE-DERIVED, read fresh per paint
 *  (PostRender ldr [r7,#0x20]/[#0x24], asr #1 @0x52ba0/@0x52bb0). */
function requireDisplay(w, h) {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) {
    throw new Error('rop4 mission: live display {w,h} required — DEVICE-DERIVED halves (@0x52bb0 asr r8,r8,#1), never baked');
  }
  return { w, h };
}

/** Runtime rect from a blob cell at the LIVE display size (LAYOUT_STRUCT_ROP4). */
function blobRect(cell, display) {
  const f = cell.frame ?? { dx: 0, dy: 0, w: 0, h: 0 };
  return Object.freeze({
    x: cell.x + f.dx + Math.trunc(cell.wp * display.w / 100),
    y: cell.y + f.dy + Math.trunc(cell.hp * display.h / 100),
    w: f.w,
    h: f.h,
    blobAt: cell.at,
    art: cell.art,
  });
}

/** Anchored position (no state cell): UI_GetComponentPositionX/Y arms. */
function blobPos(cell, display) {
  return Object.freeze({
    x: cell.x + Math.trunc(cell.wp * display.w / 100),
    y: cell.y + Math.trunc(cell.hp * display.h / 100),
  });
}

/**
 * Scene-9 (9_COLLEC_MISS) blob cell table — record df1882_0 (manifest index
 * 980, UISCENE_BLOB_ROP4), byte offsets 7496..8424, 32 components (indices
 * 0..31). CONSTANT-RAM values re-walked byte-exact from the record and
 * re-pinned by tests/rop4-mission-frame-wired.test.js; `frame` is the single
 * 8-byte state cell (dx, dy, w, h) where the blob ships one (nf 1).
 */
export const MISSION_SCENE9_BLOBS = Object.freeze({
  record: UISCENE_BLOB_ROP4.record,
  recordIndex: UISCENE_BLOB_ROP4.recordIndex,
  range: Object.freeze([7496, 8424]),
  comps: Object.freeze([
    Object.freeze({ comp: 0, at: 7496, label: '01_m_bg', x: 0, y: 0, wp: 0, hp: 0, art: 54, frame: null, role: 'bg' }),
    Object.freeze({ comp: 1, at: 7515, label: '03_i_btn_back', x: 0, y: 0, wp: 0, hp: 0, art: 54, frame: null, role: 'bg' }),
    Object.freeze({ comp: 2, at: 7540, label: '04_c_misbg', x: -128, y: -120, wp: 50, hp: 50, art: 35, frame: null, role: 'chrome', barGate: { action: 3, addr: 0x52b40 } }),
    Object.freeze({ comp: 3, at: 7562, label: '04_c_chain', x: -155, y: -191, wp: 50, hp: 50, art: 34, frame: null, role: 'chrome' }),
    Object.freeze({ comp: 4, at: 7584, label: '04_c_m_pro', x: -160, y: -65, wp: 50, hp: 50, art: 30, frame: { dx: 3, dy: 1, w: 44, h: 26 }, role: 'nav' }),
    Object.freeze({ comp: 5, at: 7614, label: '04_c_m_key', x: -160, y: -37, wp: 50, hp: 50, art: 31, frame: { dx: 2, dy: 7, w: 46, h: 25 }, role: 'nav' }),
    Object.freeze({ comp: 6, at: 7644, label: '04_c_m_end', x: -160, y: 2, wp: 50, hp: 50, art: 32, frame: { dx: 2, dy: 3, w: 46, h: 27 }, role: 'nav' }),
    Object.freeze({ comp: 7, at: 7674, label: '04_c_m_miss', x: -160, y: 38, wp: 50, hp: 50, art: 33, frame: { dx: 4, dy: 4, w: 43, h: 25 }, role: 'nav-self' }),
    Object.freeze({ comp: 8, at: 7705, label: '04_c_box', x: -94, y: -78, wp: 50, hp: 50, art: 36, frame: null, role: 'bar-anchor' }),
    Object.freeze({ comp: 9, at: 7725, label: '04_c_tep_all', x: -82, y: -72, wp: 50, hp: 50, art: 37, frame: { dx: -9, dy: -4, w: 55, h: 28 }, role: 'tab' }),
    Object.freeze({ comp: 10, at: 7757, label: '04_c_tep_m01', x: -22, y: -72, wp: 50, hp: 50, art: 44, frame: { dx: -11, dy: -4, w: 55, h: 28 }, role: 'tab' }),
    Object.freeze({ comp: 11, at: 7789, label: '04_c_tep_m02', x: 34, y: -72, wp: 50, hp: 50, art: 45, frame: { dx: -11, dy: -3, w: 55, h: 27 }, role: 'tab' }),
    Object.freeze({ comp: 12, at: 7821, label: '04_c_box_nex', x: 139, y: 14, wp: 50, hp: 50, art: 46, frame: { dx: -2, dy: -15, w: 23, h: 63 }, role: 'page-next' }),
    Object.freeze({ comp: 13, at: 7853, label: '04_c_box_pre', x: -107, y: 16, wp: 50, hp: 50, art: 47, frame: { dx: -1, dy: -21, w: 22, h: 68 }, role: 'page-prev' }),
    Object.freeze({ comp: 14, at: 7885, label: '04_c_scrollbar', x: -84, y: 78, wp: 50, hp: 50, art: 48, frame: null, role: 'chrome' }),
    Object.freeze({ comp: 15, at: 7911, label: '04_c_boxmore', x: 121, y: 84, wp: 50, hp: 50, art: 49, frame: { dx: -57, dy: -1, w: 81, h: 28 }, role: 'detail-toggle' }),
    Object.freeze({ comp: 16, at: 7943, label: '04_c_miss01', x: -86, y: -22, wp: 50, hp: 50, art: 53, frame: { dx: 1, dy: 0, w: 31, h: 44 }, role: 'cell' }),
    Object.freeze({ comp: 17, at: 7974, label: '04_c_miss02', x: -49, y: -22, wp: 50, hp: 50, art: 53, frame: { dx: 0, dy: 0, w: 32, h: 44 }, role: 'cell' }),
    Object.freeze({ comp: 18, at: 8005, label: '04_c_miss03', x: -11, y: -22, wp: 50, hp: 50, art: 53, frame: { dx: 0, dy: 0, w: 33, h: 44 }, role: 'cell' }),
    Object.freeze({ comp: 19, at: 8036, label: '04_c_miss04', x: 27, y: -22, wp: 50, hp: 50, art: 53, frame: { dx: 0, dy: 0, w: 32, h: 44 }, role: 'cell' }),
    Object.freeze({ comp: 20, at: 8067, label: '04_c_miss05', x: 65, y: -22, wp: 50, hp: 50, art: 53, frame: { dx: 0, dy: 0, w: 32, h: 44 }, role: 'cell' }),
    Object.freeze({ comp: 21, at: 8098, label: '04_c_miss06', x: 103, y: -22, wp: 50, hp: 50, art: 53, frame: { dx: 0, dy: 0, w: 31, h: 44 }, role: 'cell' }),
    Object.freeze({ comp: 22, at: 8129, label: '04_c_miss07', x: -86, y: 34, wp: 50, hp: 50, art: 53, frame: { dx: 2, dy: 0, w: 30, h: 44 }, role: 'cell' }),
    Object.freeze({ comp: 23, at: 8160, label: '04_c_miss08', x: -49, y: 34, wp: 50, hp: 50, art: 53, frame: { dx: 0, dy: 0, w: 32, h: 44 }, role: 'cell' }),
    Object.freeze({ comp: 24, at: 8191, label: '04_c_miss09', x: -11, y: 34, wp: 50, hp: 50, art: 53, frame: { dx: 0, dy: 0, w: 33, h: 43 }, role: 'cell' }),
    Object.freeze({ comp: 25, at: 8222, label: '04_c_miss10', x: 27, y: 34, wp: 50, hp: 50, art: 53, frame: { dx: 0, dy: 0, w: 32, h: 44 }, role: 'cell' }),
    Object.freeze({ comp: 26, at: 8253, label: '04_c_miss11', x: 65, y: 34, wp: 50, hp: 50, art: 53, frame: { dx: 0, dy: 0, w: 32, h: 44 }, role: 'cell' }),
    Object.freeze({ comp: 27, at: 8284, label: '04_c_miss12', x: 103, y: 34, wp: 50, hp: 50, art: 53, frame: { dx: 0, dy: 0, w: 32, h: 44 }, role: 'cell' }),
    Object.freeze({ comp: 28, at: 8315, label: '00_c_close', x: 138, y: -117, wp: 50, hp: 50, art: 2, frame: { dx: -7, dy: -3, w: 30, h: 31 }, role: 'back' }),
    Object.freeze({ comp: 29, at: 8345, label: '03_i_btn_next', x: 0, y: 0, wp: 0, hp: 0, art: 54, frame: null, role: 'bg' }),
    Object.freeze({ comp: 30, at: 8370, label: '03_i_btn_pre', x: 0, y: 0, wp: 0, hp: 0, art: 54, frame: null, role: 'bg' }),
    Object.freeze({ comp: 31, at: 8394, label: '04_c_tep_m03', x: 91, y: -72, wp: 50, hp: 50, art: 171, frame: { dx: -11, dy: -3, w: 55, h: 27 }, role: 'tab' }),
  ]),
});

/** u8 3-byte bank guard (CONSTANT-RAM reader input, gd+0x167a @0x90f54/@0x90f58). */
function checkBank(bank) {
  if (!Array.isArray(bank) || bank.length !== ROP4_MISSION_BANK_BYTES) {
    fail(`need the live ${ROP4_MISSION_BANK_BYTES}-byte gd+0x167a bank (24-bit switch record), got ${Array.isArray(bank) ? bank.length : typeof bank}`);
  }
  for (const b of bank) {
    if (!Number.isInteger(b) || b < 0 || b > 255) fail('gd+0x167a bytes must be u8');
  }
  return bank;
}

/**
 * Port fold of `GameData::GetMissionSwitch @0x90f50` -> `GetBitSwitch @0x8fefc`:
 * bank = gd+0x167a (3 bytes), byte = id>>3, bit = id&7 (LSB-first — the
 * @0x8fefc idiom `ldrb r0,[r1,r0,asr #3]` / `and r2,r2,#7` / `asr r0,r0,r3`),
 * value 0/1. Guard id <= 23 (mission-frame.md §4 `#0x17 @0x92a70`).
 */
export function getRoP4MissionSwitch(bank, id) {
  checkBank(bank);
  if (!Number.isInteger(id) || id < 0 || id > ROP4_MISSION_ID_MAX) {
    fail(`mission id ${String(id)} outside 0..${ROP4_MISSION_ID_MAX} (guard #0x17 @0x92a70)`);
  }
  return (bank[id >> 3] >> (id & 7)) & 1;
}

/**
 * Port fold of `GameData::SetMissionSwitch @0x92a48` (guard @0x92a70, the
 * `@0x92b00` silent drop replicated as a throw — the port never writes
 * outside the 24-id bank). In place — gd IS the bank. Tests and the host
 * build the synthetic/live bank through it, never by hand-baked bytes.
 */
export function setRoP4MissionSwitch(bank, id, value) {
  checkBank(bank);
  if (!Number.isInteger(id) || id < 0 || id > ROP4_MISSION_ID_MAX) {
    fail(`mission id ${String(id)} outside 0..${ROP4_MISSION_ID_MAX} (guard @0x92a70; native silent-drops @0x92b00, the port fails closed)`);
  }
  if (!Number.isInteger(value) || value < 0 || value > 1) fail(`switch value ${String(value)} outside 1-bit 0..1 (@0x8fefc)`);
  const mask = 1 << (id & 7);
  bank[id >> 3] = value === 1 ? (bank[id >> 3] | mask) & 0xff : (bank[id >> 3] & ~mask) & 0xff;
  return bank[id >> 3];
}

/**
 * Port fold of the filtered id list `gd+0x167e` (u16 halfwords; built by the
 * @0x90f0c group-count arms @0x51ce8/@0x51ccc/@0x51cb0/@0x51c3c, read by the
 * `ldrsh r1,[r3,#6] @0x51c80` loop): mission ids in catalog order, tab 0 =
 * all 24, tab 1..3 = group 0..2. `missions` is the served catalog rows
 * ({id, group}) — the order is data, never invented; a mismatch against the
 * pinned totals (24/6/10/8) fails closed.
 */
export function roP4MissionTabList(missions, tab) {
  const spec = ROP4_CM_TAB_BUTTONS.find((t) => t.tab === tab);
  if (!spec) fail(`tab ${String(tab)} outside CM_TabInit modes 0..3`);
  if (!Array.isArray(missions) || missions.length === 0) {
    fail('missions catalog rows required ({id, group}) — the id list is gd+0x167e data, never invented');
  }
  const list = spec.group === null
    ? missions.map((m) => m.id)
    : missions.filter((m) => m.group === spec.group).map((m) => m.id);
  if (list.length !== spec.total) {
    fail(`tab ${spec.id} lists ${list.length} missions, native total is ${spec.total} (@0x90f0c arm) — catalog does not match the frame`);
  }
  return list;
}

/**
 * Port fold of `CM_GetAttainmentCnt @0x51bc0` (the ONLY writer of `[frame,#0x92]`
 * besides the ctor zero @0x532d0): reset @0x51c5c, count ids with
 * GetMissionSwitch != 0 @0x51c9c. The READER is the bank — recompute per call,
 * never cache across a bank change.
 */
export function roP4MissionAttainment(bank, list) {
  let n = 0;
  for (const id of list) {
    if (getRoP4MissionSwitch(bank, id) !== 0) n += 1; // `cmp r0,#0 @0x51c88`, addne @0x51c98
  }
  return n;
}

/**
 * The MISSION page at the LIVE display size. `bank` = the live 3-byte
 * gd+0x167a record (the READER decides +0x92 and every cell state per call);
 * `tab` = 0..3 (CM_TabInit modes), `page` = 1-based (clamped @0xab750
 * `movle r0,#1` + the @0xab700 past-total guard — no invented pages),
 * `detail` = the `[frame,#0x98]` flag, `selected` = selected list index or
 * null, `missions` = catalog rows for the id list + popup text.
 */
export function buildRoP4MissionPage({ w, h, bank, tab = 0, page = 1, detail = false, missions = null, selected = null } = {}) {
  const display = requireDisplay(w, h);
  checkBank(bank);
  if (!Number.isInteger(tab) || tab < 0 || tab > 3) fail(`tab ${String(tab)} outside CM_TabInit modes 0..3 (@0x51d9c table)`);
  if (!Number.isInteger(page) || page < 1) fail(`page ${String(page)} below the @0xab750 clamp (movle r0,#1)`);
  if (detail !== true && detail !== false) fail('detail must be the [frame,#0x98] boolean flag');
  const spec = ROP4_CM_TAB_BUTTONS.find((t) => t.tab === tab);
  const list = roP4MissionListFor(missions, tab);
  const total = list.length; // [frame,#0x90]
  const attained = roP4MissionAttainment(bank, list); // [frame,#0x92] — from the bank, NOW
  const pageCount = Math.max(1, Math.ceil(total / ROP4_MISSION_CELLS_PER_PAGE));
  const pageClamped = Math.min(page, pageCount); // @0xab6fc guard refuses a start past the total

  const byComp = Object.fromEntries(MISSION_SCENE9_BLOBS.comps.map((c) => [c.comp, c]));
  const comps = MISSION_SCENE9_BLOBS.comps.map((c) => {
    const pos = blobPos(c, display);
    return Object.freeze({
      comp: c.comp,
      label: c.label,
      role: c.role,
      blobRecord: MISSION_SCENE9_BLOBS.record,
      blobAt: c.at,
      art: c.art,
      anchored: c.wp !== 0 || c.hp !== 0,
      x: pos.x,
      y: pos.y,
      rect: c.frame === null ? null : blobRect(c, display),
      artFailClosed: `${c.label}: ${MISSION_ART_REASON}`,
    });
  });

  const cells = [];
  for (let k = 0; k < ROP4_MISSION_CELLS_PER_PAGE; k += 1) {
    const c = byComp[16 + k];
    const listIndex = (pageClamped - 1) * ROP4_MISSION_CELLS_PER_PAGE + k;
    const inRange = listIndex < total;
    const id = inRange ? list[listIndex] : null;
    const achieved = inRange ? getRoP4MissionSwitch(bank, id) !== 0 : null;
    const row = inRange && Array.isArray(missions) ? missions.find((m) => m.id === id) ?? null : null;
    cells.push(Object.freeze({
      cell: k,
      comp: 16 + k,
      label: c.label,
      blobAt: c.at,
      rect: blobRect(c, display),
      listIndex: inRange ? listIndex : null,
      id,
      achieved,
      action: !inRange ? null : achieved ? 1 : 4, // @0x51824 mov r2,#1 / @0x51890 mov r2,#4
      activated: inRange, // past-total cells: UI_SetComponentActivated(0) @0x51754/@0x5176c
      selected: inRange && selected === listIndex,
      title: row ? row.title : null, // catalog text rides the row; nothing invented
      dsc: row ? row.dsc : null,
      group: row ? row.group : null,
      artFailClosed: inRange
        ? `${c.label} (art 53, state ${achieved ? '1' : '4'}): ${MISSION_ART_REASON}`
        : `comp ${16 + k} ${c.label} deactivated — nothing to draw`,
    }));
  }

  const tabs = ROP4_CM_TAB_BUTTONS.map((t) => Object.freeze({
    comp: t.comp,
    tab: t.tab,
    id: t.id,
    label: t.label,
    total: t.total,
    sfx: t.sfx,
    active: t.tab === tab,
    rect: blobRect(byComp[t.comp], display),
    x: blobPos(byComp[t.comp], display).x,
    y: blobPos(byComp[t.comp], display).y,
    art: byComp[t.comp].art,
    textId: ROP4_MISSION_TAB_TEXT_BASE + t.tab,
    title: null,
    titleFailClosed: `tab title text ${ROP4_MISSION_TAB_TEXT_BASE + t.tab} (0x${(ROP4_MISSION_TAB_TEXT_BASE + t.tab).toString(16)}): ${MISSION_TEXT_REASON} (@0x52b80 add r0,r0,#0xcb -> bl @0x77748)`,
    artFailClosed: `${t.label}: ${MISSION_ART_REASON}`,
  }));

  const nav = Object.keys(ROP4_MISSION_NAV).map((comp) => Object.freeze({
    comp: Number(comp),
    ...ROP4_MISSION_NAV[Number(comp)],
    label: byComp[Number(comp)].label,
    rect: blobRect(byComp[Number(comp)], display),
    artFailClosed: `${byComp[Number(comp)].label}: ${MISSION_ART_REASON}`,
  }));

  const anchor = blobPos(byComp[8], display); // UI_GetComponentPositionX/Y on comp 8 @0x49274/@0x49238
  const achievement = Object.freeze({
    ...buildAchievementBarSegments({ scalar: attained, total: ROP4_MISSION_TOTAL, anchorX: anchor.x, anchorY: anchor.y, head: true }),
    frame: 'mission',
    scalar: attained,
    total: ROP4_MISSION_TOTAL,
    anchorX: anchor.x,
    anchorY: anchor.y,
    blobAt: byComp[8].at,
    anchorLabel: byComp[8].label,
    fillAsset: ACHIEVEMENT_BAR_FILL_ASSET,
    tailAsset: ACHIEVEMENT_BAR_TAIL_ASSET,
    via: 'gauges-job arithmetic: buildAchievementBarSegments/calculateAchievementBudget (achievement.js @0x52664-@0x526a8 magics); resolver planAchievementBarForFrame("mission") stays fail-closed by name',
    drawOrder: `after chrome panel 2 (04_c_misbg), before detail popup + page text — PostRender @0x52b20 gate action(2)==3 @0x52b40, BL @0x52b5c`,
  });

  const liveHalfW = Math.trunc(display.w / 2);
  const liveHalfH = Math.trunc(display.h / 2);
  const tabTitleText = Object.freeze({
    textId: ROP4_MISSION_TAB_TEXT_BASE + tab,
    string: null,
    x: liveHalfW - 0x56, // W/2 - 86 (@0x52bb4 sub r8,r8,#0x56)
    y: liveHalfH + 0x5a, // H/2 + 90 (@0x52bc0 add r6,r6,#0x5a)
    gate: "drawn iff [frame,#0x98]==0 && [frame,#0xb0]==0 (PostRender @0x52b60-@0x52b74)",
    paintedBy: 'host text pass (staged MXFont faces); the id is decoded, the string is NOT — plan carries id + live position only',
    failClosed: `tab title text ${ROP4_MISSION_TAB_TEXT_BASE + tab} @0x52b80: ${MISSION_TEXT_REASON}`,
  });
  const detailPopup = Object.freeze({
    flag: detail,
    flagCell: '+0x98',
    gate: 'PostRender @0x52b60 (ldrb [r5,#0x98]; bne @0x52c04 -> CM_DrawMissionInfo @0x513e4-@0x51444)',
    selected: selected !== null && selected >= 0 && selected < total
      ? Object.freeze({
        listIndex: selected,
        id: list[selected],
        title: missions.find((m) => m.id === list[selected])?.title ?? null,
        dsc: missions.find((m) => m.id === list[selected])?.dsc ?? null,
      })
      : null,
    slots: Object.freeze([
      Object.freeze({ slot: 'title', text: detail && selected !== null && list[selected] !== undefined ? missions.find((m) => m.id === list[selected])?.title ?? null : null, x: liveHalfW - 86, y: liveHalfH + 91, addr: '@0x513f0/@0x513f4 (asr W/2,#1; sub #0x56 / add #0x5b)' }),
      Object.freeze({ slot: 'dsc', text: detail && selected !== null && list[selected] !== undefined ? missions.find((m) => m.id === list[selected])?.dsc ?? null : null, x: liveHalfW - 69, y: liveHalfH + 90, addr: 'W/2-69,H/2+90 (@0x513e4-@0x51444 second slot)' }),
      Object.freeze({
        slot: 'category',
        text: null,
        textId: selected !== null && list[selected] !== undefined
          ? ROP4_MISSION_CATEGORY_TEXT_BASE + (missions.find((m) => m.id === list[selected])?.group ?? 0)
          : null,
        x: liveHalfW + 120,
        y: liveHalfH + 90,
        failClosed: `category label text (0xcc+cat @0x515ac): ${MISSION_TEXT_REASON}`,
      }),
    ]),
  });

  const pageComps = Object.freeze({
    next: Object.freeze({
      comp: ROP4_MISSION_PAGE_COMPS.next, label: byComp[12].label,
      rect: blobRect(byComp[12], display),
      via: 'next-page arm @0x5209c (effective page @0xab750; @0xab6fc guarded; CM_MovePage @0x515c0 @0x520ec)',
      artFailClosed: `${byComp[12].label}: ${MISSION_ART_REASON}`,
    }),
    prev: Object.freeze({
      comp: ROP4_MISSION_PAGE_COMPS.prev, label: byComp[13].label,
      rect: blobRect(byComp[13], display),
      via: 'prev-page arm @0x52158 (<=1 -> @0x52418 last-page set; CM_MovePage @0x521a0)',
      artFailClosed: `${byComp[13].label}: ${MISSION_ART_REASON}`,
    }),
  });

  const detailToggle = Object.freeze({
    comp: ROP4_MISSION_DETAIL_COMP,
    label: byComp[15].label,
    rect: blobRect(byComp[15], display),
    flag: detail,
    via: 'arm @0x51f8c flips [frame,#0x98] (mission-frame.md §1/§3); already-set path @0x523f8 ChangeFrame(2,6) + strh #9 return marker @0x52410',
    artFailClosed: `${byComp[15].label}: ${MISSION_ART_REASON}`,
  });

  const back = Object.freeze({
    ...ROP4_MISSION_BACK,
    label: byComp[28].label,
    rect: blobRect(byComp[28], display),
    artFailClosed: `${byComp[28].label}: ${MISSION_ART_REASON}`,
  });

  return Object.freeze({
    kind: 'rop4-mission',
    frame: 'mission',
    ...ROP4_MISSION_FRAME,
    display: Object.freeze({ w: display.w, h: display.h, live: 'read per paint (@0x52bb0 asr r8,r8,#1 / @0x52ba0 asr r6,r2,#1) — never baked' }),
    tab,
    tabId: spec.id,
    tabComp: spec.comp,
    total,
    attained, // [frame,#0x92] mirror — derived from the bank at THIS call
    bankBytes: [...bank],
    page: pageClamped,
    pageRequested: page,
    pageCount,
    cellsPerPage: ROP4_MISSION_CELLS_PER_PAGE,
    list: Object.freeze([...list]),
    detail,
    selected,
    comps: Object.freeze(comps),
    cells: Object.freeze(cells),
    tabs: Object.freeze(tabs),
    nav: Object.freeze(nav),
    pageComps,
    detailToggle,
    back,
    tabTitleText,
    detailPopup,
    achievement,
    barGate: Object.freeze({ comp: 2, label: byComp[2].label, needAction: 3, addr: 0x52b40, via: 'UI_GetComponentAction(2)==3 (mov r1,#2 @0x52b2c, bl @0x492b0 @0x52b34, cmp #0x3000000 @0x52b40)' }),
    chromeFailClosed: Object.freeze([0, 1, 2, 3, 8, 14, 29, 30].map((comp) => Object.freeze({
      comp,
      label: byComp[comp].label,
      rect: byComp[comp].frame === null ? null : blobRect(byComp[comp], display),
      art: byComp[comp].art,
      reason: MISSION_ART_REASON,
    }))),
    textFailClosed: Object.freeze([tabTitleText.failClosed, ...detailPopup.slots.filter((s) => s.failClosed).map((s) => s.failClosed)]),
  });
}

function roP4MissionListFor(missions, tab) {
  if (!Array.isArray(missions) || missions.length === 0) {
    fail('missions catalog rows required ({id, group}) — gd+0x167e order is catalog data, never invented');
  }
  return roP4MissionTabList(missions, tab);
}

/**
 * Paint the page's STAGED pixels through a 2D context: the achievement bar
 * columns only (renderAchievementBar @0x5265c tiling, fill df2186_0 / tail
 * df2187_0). Art resolves through the staged-record path the gallery uses:
 * `assets.records` maps record name -> staged image JSON ({children:[..]}),
 * expanded by `expandStagedChild` (the 0xF81F key rule; black 0x0000 opaque).
 * Everything else fails closed by name (`artFailClosed` / `chromeFailClosed`
 * / `textFailClosed`) — zero invented pixels; an empty bank (budget 0) or an
 * asset-less call at budget 0 paints nothing and the canvas stays 0-scored.
 */
export function paintRoP4MissionPage(ctx, plan, assets = null) {
  if (!plan || plan.kind !== 'rop4-mission' || plan.cls !== 'Mission') fail('paint requires a buildRoP4MissionPage plan');
  if (!ctx || typeof ctx.putImageData !== 'function') {
    fail('paint requires a 2D context with putImageData (renderAchievementBar ctx seam)');
  }
  let fillRgba = assets?.fillRgba ?? null;
  let tailRgba = assets?.tailRgba ?? null;
  let headRgba = assets?.headRgba ?? null;
  const records = assets?.records ?? null;
  if ((!fillRgba || !tailRgba || !headRgba) && records) {
    const doc = (name) => records.get ? records.get(name) : records[name];
    if (!fillRgba) { const d = doc(ACHIEVEMENT_BAR_FILL_ASSET); if (d?.children?.[0]) fillRgba = expandStagedChild(d.children[0]); }
    if (!tailRgba) { const d = doc(ACHIEVEMENT_BAR_TAIL_ASSET); if (d?.children?.[0]) tailRgba = expandStagedChild(d.children[0]); }
    if (!headRgba) { const d = doc(ACHIEVEMENT_BAR_HEAD_ASSET); if (d?.children?.[0]) headRgba = expandStagedChild(d.children[0]); }
  }
  const receipt = renderAchievementBar({
    ctx,
    scalar: plan.achievement.scalar,
    total: plan.achievement.total,
    anchorX: plan.achievement.anchorX,
    anchorY: plan.achievement.anchorY,
    fillRgba,
    tailRgba,
    headRgba,
    head: true, // segment 0 is the df2185_0 head cap (CM_DrawAchievement @0x5278c)
  });
  return Object.freeze({
    bar: receipt,
    paintedPixels: receipt.paintedPixels,
    failClosedByCount: plan.cells.filter((c) => c.activated).length
      + plan.tabs.length + plan.nav.length + 2 + 1 + 1 + plan.chromeFailClosed.length
      + plan.textFailClosed.length,
  });
}

/** Inclusive-AABB comp hit over the live page plan (`Touch_IsInRegion @0x97e24`). */
export function hitRoP4Mission(plan, x, y) {
  for (const t of plan.tabs) {
    if (touchInRegion4(x, y, t.rect.x, t.rect.y, t.rect.w, t.rect.h)) return Object.freeze({ kind: 'tab', comp: t.comp, tab: t.tab });
  }
  for (const n of plan.nav) {
    if (n.rect && touchInRegion4(x, y, n.rect.x, n.rect.y, n.rect.w, n.rect.h)) return Object.freeze({ kind: 'nav', comp: n.comp });
  }
  if (touchInRegion4(x, y, plan.back.rect.x, plan.back.rect.y, plan.back.rect.w, plan.back.rect.h)) {
    return Object.freeze({ kind: 'back', comp: plan.back.comp });
  }
  for (const side of [plan.pageComps.next, plan.pageComps.prev]) {
    if (touchInRegion4(x, y, side.rect.x, side.rect.y, side.rect.w, side.rect.h)) {
      return Object.freeze({ kind: 'page', comp: side.comp });
    }
  }
  if (touchInRegion4(x, y, plan.detailToggle.rect.x, plan.detailToggle.rect.y, plan.detailToggle.rect.w, plan.detailToggle.rect.h)) {
    return Object.freeze({ kind: 'detail', comp: plan.detailToggle.comp });
  }
  for (const c of plan.cells) {
    if (!c.activated) continue; // deactivated past-total cells take no tap (@0x51754/@0x5176c)
    if (touchInRegion4(x, y, c.rect.x, c.rect.y, c.rect.w, c.rect.h)) {
      return Object.freeze({ kind: 'cell', cell: c.cell, comp: c.comp, id: c.id, listIndex: c.listIndex });
    }
  }
  return null;
}
