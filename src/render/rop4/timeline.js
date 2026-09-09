/** RoP4 (game pack 4) TIMELINE frame paint — the 10_GITA_TIMELINE page (2,14).
 *
 *  Pure plan builder + the staged-record painter (nothing is staged for this
 *  frame yet -> the page paints ZERO pixels; every surface fails closed BY
 *  NAME); no DOM, no VM import, no fs, no image is opened anywhere. The
 *  native counterpart is `Timeline` frame 14 (ctor @0xccba4, 156 bytes =
 *  `mov r0,#0x9c @0x98540`; uiScene 10_GITA_TIMELINE, scene 10 of the
 *  df1882_0 UI record):
 *
 *  - 5 character tabs [1, 2, 0, 4, 6] (`Timeline::Init @0xcc90c` fills
 *    [this+0x84]: `strb r5,[r0] @0xcc924`, `strb r7,[r3,#1] @0xcc934`,
 *    `strb r6,[r3,#2] @0xcc944`, `strb r8,[r3,#3] @0xcc954`,
 *    `strb sl,[r2,#4] @0xcc968`; `GetTimeLineCharIdx @0x9011c` /
 *    `GetCharTimeLineIdx @0x90150`). A tab is unlocked iff the byte at
 *    gd+0x58+tab != 0 (`GetSwitchTimeCharOn @0x901fc`; writer
 *    `SetSwitchTimeCharOn @0x9019c` — only reached through `SetHeroChar
 *    @0x901d8` (op28) tail `b #0x9019c @0x901f8`). THE READER DECIDES:
 *    the plan re-derives every lock from the switch bank each build.
 *  - 33 rows x 5 columns = 165 s16 event words at gd+0x16b8 + (row*5+col)*2
 *    (`GetTimeLineData @0x90f70`); -1 locked, >= 0 an index into
 *    `CSVData::Set_TimeLine` (262 rows x 12 bytes at [CSVData+0x44] —
 *    staged catalog group 8 = df1590_0, rows {id, roomIdx, dsc, link},
 *    already byte-verified through scripts/rop4-stage.mjs — NOTHING moved
 *    or re-staged for this build; see timeline-build.md §2).
 *  - Page = 5 visible rows (`mov r2,#5 @0xcc9ac`), page register [this+0x88]
 *    steps +/-6 with clamps 0..27 (comps 11 `@0xcb80c`/105 `@0xcb948`,
 *    `sub #6 @0xcb824`, `add #6 @0xcb968`, `movle r3,#0 @0xcb838`,
 *    `movgt r3,#0x1b @0xcb97c`); paging also CLEARS the detail flag
 *    (`strb r3=0,[this,#0x8d] @0xcb9c0`) and plays SFX 1622
 *    (`0x650+6 @0xcb9b4/@0xcb9bc -> bl @0xc9574`).
 *  - Layout (TL_DrawTime @0xcbddc): row x = LIVE W/2 - 92
 *    (`ldr fp,[r8,#0x20] @0xcbf10`, `asr fp,fp,#1 @0xcbf1c`,
 *    `sub fp,fp,#0x5c @0xcbf20` — DEVICE-DERIVED); text rows from y = 58
 *    (`mov r6,#0x3a @0xcbea0`), the time/marker column from y = 66
 *    (`mov sl,#0x42 @0xcbe9c`), pitch 23 (`add r6,r6,#0x17 @0xcbf68`,
 *    `add sl,sl,#0x17 @0xcbf6c` — CONSTANT-RAM); the row frame/marker is
 *    blitted via @0x9e63c at (W/2-92, sl) with args 100/4/18 (@0xcc094-
 *    @0xcc0e4). The per-row strings come out of an snprintf (@0xdb988) fed
 *    by RUNTIME pointer tables (@0xcbdf4..@0xcbe94 literals resolve to a
 *    runtime array — the format/source strings are NOT statically
 *    recoverable): the port therefore carries NO invented row text. What IS
 *    proven is the join the detail box does from the same 12-byte CSV rows
 *    (below) and the bank value itself; the row-text columns fail closed
 *    BY NAME with that cite.
 *  - Selection (onReleasedComponent @0xcb658): the row bands are 30 comps
 *    each at the same positions — n01..n30 comps 12..41 (art 96, the
 *    locked data cell), i01..i30 comps 43..72 (art 97, the event data
 *    cell), dot1..dot30 comps 74..103 (art 158, the marker).
 *    `TL_TimeSetPage @0xcb2bc` (called from both paging tails @0xcb988)
 *    re-derives the bands from the bank: [this,#0x8c] := page*5
 *    (`add r6,r6,r6,lsl #2 @0xcb2cc`, `strb @0xcb2d8`), then per slot the
 *    `ldrsh (word @0xcb588/@0xcb5e4)` decides WHICH comp of each band is
 *    activated (word == -1 -> the dot arm @0xcb504/@0xcb2e8; else the data
 *    cell @0xcb594 — the READER is the bank). A tap on a data cell sets the
 *    detail flag ([this,#0x8d] `moveq r3,#1 / strbeq @0xcb768/@0xcb9f4`)
 *    and writes the selection register `Menu::SetCurSel @0xab6fc`:
 *    sel := (comp - bandBase) + [this,#0x8c] = (page+slot)*5 + col
 *    (@0xcb784/@0xcb9e4/@0xcb7c0) — i.e. the native word index row*5+col;
 *    the drawn tab is sel%5 (TL_DrawName `smull` mod-5 @0xcc248-@0xcc270),
 *    the detail box reads bank[sel] directly (@0xcc5ec `ldr r0,[this,#0x7c]`,
 *    `add r3,#0x1680 / add r3,#0x38 @0xcc604`, `ldrh @0xcc60c`).
 *    A dot tap clears the flag (`strb r4=0,[this,#0x8d] @0xcb7bc`).
 *  - Detail box (PostRender @0xcc59c, gated on [this,#0x8d] != 0 @0xcc5dc
 *    and the word != -1 @0xcc614): line 1 at (W/2-100, H/2+77)
 *    (`asr r1,#1 / sub r1,#0x64 @0xcc654/@0xcc66c`, `asr r2,#1 /
 *    add r2,#0x4d @0xcc65c/@0xcc660`) carries the ROOM NAME of the event —
 *    proven by the readers: `smulbb r6,sel-word,#0xc @0xcc63c` (12-byte
 *    row stride), `ldrsb ip,[TimeLine+r6] @0xcc64c` (field +0 = roomIdx
 *    s8), `mla r3,#0xc,ip,RoomBase` @0xcc658 (Room rows are 12 bytes at
 *    [CSVData+0x3c]), `ldr r3,[r3,#4] @0xcc664` (field +4 = the name
 *    string). Line 2 at (W/2-100, H/2+93) (`add r2,#0x5d @0xcc6b4`)
 *    carries `ldr r3,[TimeLine-row,#4] @0xcc6a8` = the event dsc string.
 *    The 12-byte row: +0 roomIdx s8, +4 text ptr, +8 link s16 (the link
 *    field is decoded by the catalog reader; NEITHER drawer touches it —
 *    named here, carried nowhere). Catalog text rides the plan ONLY when
 *    the caller supplies the served rows (`timeline`/`rooms`/`chars`);
 *    without them the lines fail closed by name — no invented event text.
 *  - Close (the spec's "comp 41"): the dispatch constant 0x29 is compared at
 *    `cmp r7,#0x29 @0xcb7f0` as the n-band bound; the arm that HIDES the
 *    bands (`movgt r4,#0xc @0xcb7f4`, loop @0xcb844-@0xcb898 deactivating
 *    comps 12..41 / 43..72 / 74..103 + scrolls + comp 73), sets
 *    `UI_SetComponentAction(comp 8, 0xe)` (@0xcb900 mov r2,#0xe -> @0xcb90c)
 *    and plays SFX 1618 (`mov r1,#0x650 / add r1,#2 @0xcb928-@0xcb92c`,
 *    `bl @0xc9574 @0xcb940`) is reached iff r7 == 0x2a = 42 — the blob
 *    record names comp 42 `00_c_close`. Both words are pinned below; the
 *    close rect is comp 42's state cell.
 *
 *  Component GEOMETRY is the scene-10 blob cell table (record df1882_0,
 *  UISCENE_BLOB_ROP4, `at` = byte offset inside the record) resolved at the
 *  LIVE display size the caller passes: X = baseX + dx + trunc(wp*W/100),
 *  Y = baseY + dy + trunc(hp*H/100) (`UI_GetComponentCollision* @0xd06c8..`
 *  per controls.js LAYOUT_STRUCT_ROP4). The layout constants (W/2-92 etc.)
 *  are recomputed from the passed halves EVERY build — never baked;
 *  tests/rop4-timeline-wired.test.js proves the (+200,+120) shift 400x240 ->
 *  800x480 and re-walks all 106 cited comps against the record byte-exact.
 *
 *  FAIL CLOSED BY NAME: the frame's merger art `df2127_0` (loaded by Init
 *  `mov r1,#0x840 / add r1,#0xf @0xccae4-@0xccaec` -> `b #0x9ea64`) is
 *  UNSTAGED (no public/assets4/images/df2127_0.json, no staging entry), and
 *  every scene-10 wire art (8, 9, 10..15, 91/92/95/96/97/98, 158/159/160,
 *  2, 54) lives in the unreversed UI-auto namespace `tag_GbmData_for_UI`
 *  (uiart.md §5 — UNRESOLVABLE, records unstaged). This module names each
 *  (`artFailClosed` / `chromeFailClosed` / `stagedArtFailClosed`) and paints
 *  NOTHING for it — no restaging (another job owns staging), no invented
 *  pixels. The only pixels this painter can place are children of records
 *  the CALLER hands it through the staged-record path (`assets.records`,
 *  expanded by images.js `expandStagedChild`, the 0xF81F key rule, black
 *  0x0000 opaque) — none exist for this frame today, so a full page scores
 *  exactly 0 painted pixels (proven by the wired suite).
 */

import {
  ROP4_TIMELINE_TOTAL,
  ROP4_TIMELINE_ROWS,
  ROP4_TIMELINE_COLS,
  ROP4_TIMELINE_ROWS_PER_PAGE,
  ROP4_TIMELINE_LOCKED,
  ROP4_TIMELINE_PAGE_MIN,
  ROP4_TIMELINE_PAGE_MAX,
  ROP4_TIMELINE_CHAR_IDS,
  getTimeLineData,
  getTimeLineCharIdx,
  isTimeCharOn,
} from '../../game/rop4/timeline4.js';
import { touchInRegion4, UISCENE_BLOB_ROP4 } from './controls.js';
import { expandStagedChild } from './images.js';

/** Timeline is frame id 14 (CreateFrame @0x97f88, table base 0x97fb4 = PC+8,
 *  slot 14 @0x97fec -> @0x98538: `mov r0,#0x9c @0x98540`, `bl Timeline @0xccba4`).
 *  Opened from the in-game SelectMenu idx 3 arm @0x973ec (`01_m_time`, comp 10):
 *  gate `ldrb [gd+0x1879] == 0 @0x97400/@0x97404` and `[frame+0xf] == 0
 *  @0x9740c`, open-counter `ldrb [gd+0x192b]` incremented @0x97434 (refuse
 *  past 29 @0xcb97c-sibling @0x97430 -> @0x974a4 clamps the byte to 30 and
 *  sets mission bit 7 @0x92a48), then `ChangeFrame(2,14) @0x97444`
 *  (`mov r0,#2 / mov r1,#0xe @0x9743c-@0x97440`; verb 2 = CallFrame PUSH
 *  @0x4a728; lock-popup else-arm @0x97318 -> SetMenuLock @0x95228). */
export const ROP4_TIMELINE_FRAME = Object.freeze({
  verb: 2, frame: 14, cls: 'Timeline', uiScene: '10_GITA_TIMELINE',
  ctor: '0xccba4', tableSlot: '0x97fec -> @0x98538',
  openVia: 'in-game CharMenu comp 10 01_m_time: SelectMenu idx3 @0x973ec, gate [gd+0x1879]==0 (menuFlags4[1], op33 banked) @0x97404 + open-counter [gd+0x192b] @0x97420, ChangeFrame(2,14) @0x97444 (PUSH @0x4a728); close is state 0xe @0xcb900 + SFX 1618',
});

/** Layout words (IMMEDIATE constants; the two W/2 anchors are DEVICE-DERIVED
 *  and recomputed live — never baked). */
export const ROP4_TIMELINE_LAYOUT = Object.freeze({
  rowXOffset: 92,        // x = trunc(W/2) - 92 (@0xcbf10/@0xcbf1c/@0xcbf20) — DEVICE-DERIVED
  textY0: 0x3a,          // 58 (mov r6,#0x3a @0xcbea0) — CONSTANT-RAM
  markerY0: 0x42,        // 66 (mov sl,#0x42 @0xcbe9c) — CONSTANT-RAM
  pitch: 0x17,           // 23 px (add #0x17 @0xcbf68/@0xcbf6c) — CONSTANT-RAM
  rowsPerPage: ROP4_TIMELINE_ROWS_PER_PAGE, // 5 (mov r2,#5 @0xcc9ac)
  detailXOffset: 100,    // x = trunc(W/2) - 100 (@0xcc66c) — DEVICE-DERIVED
  detailY1: 77,          // y = trunc(H/2) + 77 (add #0x4d @0xcc660) — DEVICE-DERIVED
  detailY2: 93,          // y = trunc(H/2) + 93 (add #0x5d @0xcc6b4) — DEVICE-DERIVED
  markerW: 0xb4,         // row marker/frame blit args 100/0x64, 180/0xb4, 4, 18 (@0xcc094-@0xcc0d4 via @0x9e63c @0xcc0e8)
  pageMin: ROP4_TIMELINE_PAGE_MIN,
  pageMax: ROP4_TIMELINE_PAGE_MAX,
  pageStep: 6,           // sub/add #6 @0xcb824/@0xcb968
});

/** Touch comps (`onReleasedComponent @0xcb658`). */
export const ROP4_TIMELINE_TOUCH = Object.freeze({
  pageUpComp: 11,        // 05_time_scroll @0xcb80c: page -6 clamp 0, SFX 1622
  pageDownComp: 105,     // 05_time_scroll03 @0xcb948: page +6 clamp 27, SFX 1622
  nBandFirst: 12,        // 05_time_data_n01..n30 (locked cell, art 96) — arm @0xcb9d4 (12..41, bound cmp #0x29 @0xcb7f0)
  iBandFirst: 43,        // 05_time_data_i01..i30 (event cell, art 97) — arm @0xcb758 (43..72)
  dotFirst: 74,          // dot1..dot30 (marker, art 158) — arm @0xcb7ac (74..103): sel write, detail flag := 0
  slotStride: 5,         // comp - bandFirst = slot*5 + col (x = column, y = slot row)
  slotsPerPage: 6,       // 30 comps = 6 slots x 5 columns (the drawn page is 5 rows; slot 5 makes row 32 reachable at page 27)
  scrollThumbComp: 104,  // 05_time_scroll02: no arm (> 0x67 and != 0x69 -> @0xcb7a8 return)
  backComp: 73,          // 03_i_btn_back: no arm (0x48 < 73 < 0x4a -> return @0xcb7a8)
  close: Object.freeze({
    specComp: 41,        // the spec's "comp 41" = the dispatch constant cmp r7,#0x29 @0xcb7f0 (the n-band bound)
    comp: 42,            // the arm matching the spec effect (hide bands, state 0xe, SFX 1618) runs iff r7 == 0x2a
    label: '00_c_close',
    state: 0xe,
    via: 'cmp r7,#0x29 @0xcb7f0 -> movgt r4,#0xc @0xcb7f4 / bgt @0xcb844 (r7==42): deactivate loop comps 12..41/43..72/74..103 @0xcb844-@0xcb8d8, UI_SetComponentAction(8, 0xe) @0xcb900/@0xcb90c, SFX 0x652 @0xcb928-@0xcb940 (bl @0xc9574)',
  }),
  selWrite: 'sel := (comp - bandFirst) + page*5 (TL_TimeSetPage [this,#0x8c] := page*5 @0xcb2cc/@0xcb2d8; SetCurSel @0xab6fc from @0xcb794/@0xcbd... @0xcba04) = (page+slot)*5 + col — the native word index row*5+col',
  sfx: Object.freeze({ page: 1622, close: 1618 }),
});

/**
 * Scene-10 (10_GITA_TIMELINE) blob cell table — record df1882_0 (manifest
 * index 980, sha pinned in controls.js UISCENE_BLOB_ROP4; components at byte
 * offsets 8446..11836, 106 comps). CONSTANT-RAM values re-walked byte-exact
 * from the record and re-pinned by tests/rop4-timeline-wired.test.js;
 * `frame` is the single 8-byte state cell (dx, dy, w, h) where the blob ships
 * one. The runtime rect is DERIVED at the LIVE display size (never a baked
 * pair).
 */
export const TIMELINE_SCENE10_BLOBS = Object.freeze({
  record: UISCENE_BLOB_ROP4.record,
  recordIndex: UISCENE_BLOB_ROP4.recordIndex,
  scene: 10,
  comps: Object.freeze([
    Object.freeze({ comp: 0, at: 8446, label: '01_m_bg', x: -49, y: -119, wp: 100, hp: 50, art: 8, frame: Object.freeze({ dx: 0, dy: 0, w: 0, h: 0 }) }),
    Object.freeze({ comp: 1, at: 8473, label: '01_m_hand', x: -39, y: -116, wp: 100, hp: 50, art: 9, frame: null }),
    Object.freeze({ comp: 2, at: 8494, label: '01_m_chang', x: -26, y: -88, wp: 100, hp: 50, art: 10, frame: null }),
    Object.freeze({ comp: 3, at: 8516, label: '01_m_inven', x: -32, y: -60, wp: 100, hp: 50, art: 11, frame: null }),
    Object.freeze({ comp: 4, at: 8538, label: '01_m_collect', x: -34, y: -17, wp: 100, hp: 50, art: 12, frame: null }),
    Object.freeze({ comp: 5, at: 8562, label: '01_m_time', x: -31, y: 59, wp: 100, hp: 50, art: 13, frame: null }),
    Object.freeze({ comp: 6, at: 8583, label: '01_m_map', x: -33, y: 23, wp: 100, hp: 50, art: 14, frame: null }),
    Object.freeze({ comp: 7, at: 8603, label: '01_m_menu', x: -34, y: 102, wp: 100, hp: 50, art: 15, frame: null }),
    Object.freeze({ comp: 8, at: 8624, label: '05_time_bg', x: -131, y: -119, wp: 50, hp: 50, art: 91, frame: null }),
    Object.freeze({ comp: 9, at: 8646, label: '05_time_line', x: -108, y: -85, wp: 50, hp: 50, art: 95, frame: null }),
    Object.freeze({ comp: 10, at: 8670, label: '05_time_chain', x: -170, y: -245, wp: 50, hp: 50, art: 92, frame: null }),
    Object.freeze({ comp: 11, at: 8695, label: '05_time_scroll', x: 121, y: -65, wp: 50, hp: 50, art: 160, frame: Object.freeze({ dx: 0, dy: -2, w: 24, h: 26 }) }),
    Object.freeze({ comp: 12, at: 8729, label: '05_time_data_n01', x: -69, y: -65, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 22 }) }),
    Object.freeze({ comp: 13, at: 8765, label: '05_time_data_n02', x: -31, y: -65, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 22 }) }),
    Object.freeze({ comp: 14, at: 8801, label: '05_time_data_n03', x: 8, y: -65, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 22 }) }),
    Object.freeze({ comp: 15, at: 8837, label: '05_time_data_n04', x: 47, y: -65, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 22 }) }),
    Object.freeze({ comp: 16, at: 8873, label: '05_time_data_n05', x: 84, y: -65, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 22 }) }),
    Object.freeze({ comp: 17, at: 8909, label: '05_time_data_n06', x: -69, y: -42, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 22 }) }),
    Object.freeze({ comp: 18, at: 8945, label: '05_time_data_n07', x: -31, y: -42, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 22 }) }),
    Object.freeze({ comp: 19, at: 8981, label: '05_time_data_n08', x: 8, y: -42, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 22 }) }),
    Object.freeze({ comp: 20, at: 9017, label: '05_time_data_n09', x: 47, y: -42, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 22 }) }),
    Object.freeze({ comp: 21, at: 9053, label: '05_time_data_n10', x: 84, y: -42, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 22 }) }),
    Object.freeze({ comp: 22, at: 9089, label: '05_time_data_n11', x: -69, y: -19, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 22 }) }),
    Object.freeze({ comp: 23, at: 9125, label: '05_time_data_n12', x: -31, y: -19, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 22 }) }),
    Object.freeze({ comp: 24, at: 9161, label: '05_time_data_n13', x: 8, y: -19, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 22 }) }),
    Object.freeze({ comp: 25, at: 9197, label: '05_time_data_n14', x: 47, y: -19, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 22 }) }),
    Object.freeze({ comp: 26, at: 9233, label: '05_time_data_n15', x: 84, y: -19, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 22 }) }),
    Object.freeze({ comp: 27, at: 9269, label: '05_time_data_n16', x: -69, y: 4, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 22 }) }),
    Object.freeze({ comp: 28, at: 9305, label: '05_time_data_n17', x: -31, y: 4, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 22 }) }),
    Object.freeze({ comp: 29, at: 9341, label: '05_time_data_n18', x: 8, y: 4, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 22 }) }),
    Object.freeze({ comp: 30, at: 9377, label: '05_time_data_n19', x: 47, y: 4, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 22 }) }),
    Object.freeze({ comp: 31, at: 9413, label: '05_time_data_n20', x: 84, y: 4, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 22 }) }),
    Object.freeze({ comp: 32, at: 9449, label: '05_time_data_n21', x: -69, y: 27, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 22 }) }),
    Object.freeze({ comp: 33, at: 9485, label: '05_time_data_n22', x: -31, y: 27, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 21 }) }),
    Object.freeze({ comp: 34, at: 9521, label: '05_time_data_n23', x: 8, y: 27, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 21 }) }),
    Object.freeze({ comp: 35, at: 9557, label: '05_time_data_n24', x: 47, y: 27, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 22 }) }),
    Object.freeze({ comp: 36, at: 9593, label: '05_time_data_n25', x: 84, y: 27, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 22 }) }),
    Object.freeze({ comp: 37, at: 9629, label: '05_time_data_n26', x: -69, y: 50, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 22 }) }),
    Object.freeze({ comp: 38, at: 9665, label: '05_time_data_n27', x: -31, y: 50, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 22 }) }),
    Object.freeze({ comp: 39, at: 9701, label: '05_time_data_n28', x: 8, y: 50, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 23 }) }),
    Object.freeze({ comp: 40, at: 9737, label: '05_time_data_n29', x: 47, y: 50, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 23 }) }),
    Object.freeze({ comp: 41, at: 9773, label: '05_time_data_n30', x: 84, y: 50, wp: 50, hp: 50, art: 96, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 23 }) }),
    Object.freeze({ comp: 42, at: 9809, label: '00_c_close', x: 118, y: -117, wp: 50, hp: 50, art: 2, frame: Object.freeze({ dx: -7, dy: -3, w: 29, h: 29 }) }),
    Object.freeze({ comp: 43, at: 9839, label: '05_time_data_i01', x: -69, y: -65, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 33, h: 21 }) }),
    Object.freeze({ comp: 44, at: 9875, label: '05_time_data_i02', x: -31, y: -65, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 21 }) }),
    Object.freeze({ comp: 45, at: 9911, label: '05_time_data_i03', x: 8, y: -65, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 21 }) }),
    Object.freeze({ comp: 46, at: 9947, label: '05_time_data_i04', x: 47, y: -65, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 33, h: 21 }) }),
    Object.freeze({ comp: 47, at: 9983, label: '05_time_data_i05', x: 84, y: -65, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 33, h: 21 }) }),
    Object.freeze({ comp: 48, at: 10019, label: '05_time_data_i06', x: -69, y: -42, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 33, h: 21 }) }),
    Object.freeze({ comp: 49, at: 10055, label: '05_time_data_i07', x: -31, y: -42, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 21 }) }),
    Object.freeze({ comp: 50, at: 10091, label: '05_time_data_i08', x: 8, y: -42, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 21 }) }),
    Object.freeze({ comp: 51, at: 10127, label: '05_time_data_i09', x: 47, y: -42, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 21 }) }),
    Object.freeze({ comp: 52, at: 10163, label: '05_time_data_i10', x: 84, y: -42, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 33, h: 21 }) }),
    Object.freeze({ comp: 53, at: 10199, label: '05_time_data_i11', x: -69, y: -19, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 21 }) }),
    Object.freeze({ comp: 54, at: 10235, label: '05_time_data_i12', x: -31, y: -19, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 21 }) }),
    Object.freeze({ comp: 55, at: 10271, label: '05_time_data_i13', x: 8, y: -19, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 21 }) }),
    Object.freeze({ comp: 56, at: 10307, label: '05_time_data_i14', x: 47, y: -19, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 21 }) }),
    Object.freeze({ comp: 57, at: 10343, label: '05_time_data_i15', x: 84, y: -19, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 33, h: 21 }) }),
    Object.freeze({ comp: 58, at: 10379, label: '05_time_data_i16', x: -69, y: 4, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 21 }) }),
    Object.freeze({ comp: 59, at: 10415, label: '05_time_data_i17', x: -31, y: 4, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 21 }) }),
    Object.freeze({ comp: 60, at: 10451, label: '05_time_data_i18', x: 8, y: 4, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 21 }) }),
    Object.freeze({ comp: 61, at: 10487, label: '05_time_data_i19', x: 47, y: 4, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 21 }) }),
    Object.freeze({ comp: 62, at: 10523, label: '05_time_data_i20', x: 84, y: 4, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 33, h: 21 }) }),
    Object.freeze({ comp: 63, at: 10559, label: '05_time_data_i21', x: -69, y: 27, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 31, h: 21 }) }),
    Object.freeze({ comp: 64, at: 10595, label: '05_time_data_i22', x: -31, y: 27, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 21 }) }),
    Object.freeze({ comp: 65, at: 10631, label: '05_time_data_i23', x: 8, y: 27, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 21 }) }),
    Object.freeze({ comp: 66, at: 10667, label: '05_time_data_i24', x: 47, y: 27, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 21 }) }),
    Object.freeze({ comp: 67, at: 10703, label: '05_time_data_i25', x: 84, y: 27, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 33, h: 21 }) }),
    Object.freeze({ comp: 68, at: 10739, label: '05_time_data_i26', x: -69, y: 50, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 31, h: 22 }) }),
    Object.freeze({ comp: 69, at: 10775, label: '05_time_data_i27', x: -31, y: 50, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 21 }) }),
    Object.freeze({ comp: 70, at: 10811, label: '05_time_data_i28', x: 8, y: 50, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 21 }) }),
    Object.freeze({ comp: 71, at: 10847, label: '05_time_data_i29', x: 47, y: 50, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 32, h: 21 }) }),
    Object.freeze({ comp: 72, at: 10883, label: '05_time_data_i30', x: 84, y: 50, wp: 50, hp: 50, art: 97, frame: Object.freeze({ dx: 0, dy: 0, w: 33, h: 21 }) }),
    Object.freeze({ comp: 73, at: 10919, label: '03_i_btn_back', x: 0, y: 0, wp: 0, hp: 0, art: 54, frame: null }),
    Object.freeze({ comp: 74, at: 10944, label: '05_dot1', x: -56, y: -58, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -13, dy: -6, w: 33, h: 20 }) }),
    Object.freeze({ comp: 75, at: 10971, label: '05_dot2', x: -18, y: -58, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -5, w: 33, h: 18 }) }),
    Object.freeze({ comp: 76, at: 10998, label: '05_dot3', x: 21, y: -58, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -13, dy: -6, w: 34, h: 19 }) }),
    Object.freeze({ comp: 77, at: 11025, label: '05_dot4', x: 60, y: -58, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -13, dy: -5, w: 33, h: 18 }) }),
    Object.freeze({ comp: 78, at: 11052, label: '05_dot5', x: 97, y: -58, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -6, w: 32, h: 19 }) }),
    Object.freeze({ comp: 79, at: 11079, label: '05_dot6', x: -56, y: -35, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -6, w: 32, h: 19 }) }),
    Object.freeze({ comp: 80, at: 11106, label: '05_dot7', x: -18, y: -35, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -6, w: 32, h: 19 }) }),
    Object.freeze({ comp: 81, at: 11133, label: '05_dot8', x: 21, y: -35, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -6, w: 32, h: 19 }) }),
    Object.freeze({ comp: 82, at: 11160, label: '05_dot9', x: 60, y: -35, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -6, w: 32, h: 19 }) }),
    Object.freeze({ comp: 83, at: 11187, label: '05_dot10', x: 97, y: -35, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -6, w: 32, h: 19 }) }),
    Object.freeze({ comp: 84, at: 11215, label: '05_dot11', x: -56, y: -12, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -6, w: 32, h: 19 }) }),
    Object.freeze({ comp: 85, at: 11243, label: '05_dot12', x: -18, y: -12, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -6, w: 32, h: 19 }) }),
    Object.freeze({ comp: 86, at: 11271, label: '05_dot13', x: 21, y: -12, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -6, w: 32, h: 19 }) }),
    Object.freeze({ comp: 87, at: 11299, label: '05_dot14', x: 60, y: -12, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -6, w: 32, h: 19 }) }),
    Object.freeze({ comp: 88, at: 11327, label: '05_dot15', x: 97, y: -12, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -6, w: 32, h: 19 }) }),
    Object.freeze({ comp: 89, at: 11355, label: '05_dot16', x: -56, y: 11, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -6, w: 32, h: 19 }) }),
    Object.freeze({ comp: 90, at: 11383, label: '05_dot17', x: -18, y: 11, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -6, w: 32, h: 19 }) }),
    Object.freeze({ comp: 91, at: 11411, label: '05_dot18', x: 21, y: 11, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -6, w: 32, h: 19 }) }),
    Object.freeze({ comp: 92, at: 11439, label: '05_dot19', x: 60, y: 11, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -6, w: 32, h: 19 }) }),
    Object.freeze({ comp: 93, at: 11467, label: '05_dot20', x: 97, y: 11, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -6, w: 32, h: 19 }) }),
    Object.freeze({ comp: 94, at: 11495, label: '05_dot21', x: -56, y: 34, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -6, w: 32, h: 19 }) }),
    Object.freeze({ comp: 95, at: 11523, label: '05_dot22', x: -18, y: 34, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -6, w: 32, h: 19 }) }),
    Object.freeze({ comp: 96, at: 11551, label: '05_dot23', x: 22, y: 34, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -6, w: 32, h: 19 }) }),
    Object.freeze({ comp: 97, at: 11579, label: '05_dot24', x: 60, y: 34, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -6, w: 32, h: 19 }) }),
    Object.freeze({ comp: 98, at: 11607, label: '05_dot25', x: 97, y: 34, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -6, w: 32, h: 19 }) }),
    Object.freeze({ comp: 99, at: 11635, label: '05_dot26', x: -55, y: 57, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -6, w: 32, h: 19 }) }),
    Object.freeze({ comp: 100, at: 11663, label: '05_dot27', x: -18, y: 57, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -6, w: 32, h: 19 }) }),
    Object.freeze({ comp: 101, at: 11691, label: '05_dot28', x: 22, y: 57, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -6, w: 32, h: 19 }) }),
    Object.freeze({ comp: 102, at: 11719, label: '05_dot29', x: 61, y: 57, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -6, w: 32, h: 19 }) }),
    Object.freeze({ comp: 103, at: 11747, label: '05_dot30', x: 97, y: 57, wp: 50, hp: 50, art: 158, frame: Object.freeze({ dx: -12, dy: -6, w: 32, h: 19 }) }),
    Object.freeze({ comp: 104, at: 11775, label: '05_time_scroll02', x: 121, y: -41, wp: 50, hp: 50, art: 159, frame: Object.freeze({ dx: 0, dy: -2, w: 24, h: 26 }) }),
    Object.freeze({ comp: 105, at: 11811, label: '05_time_scroll03', x: 121, y: 50, wp: 50, hp: 50, art: 98, frame: Object.freeze({ dx: 0, dy: -2, w: 24, h: 26 }) }),
  ]),
});

const byComp = new Map(TIMELINE_SCENE10_BLOBS.comps.map((c) => [c.comp, c]));

/** Art fail-closed registry (df2127_0 unstaged merger + UI-auto namespace). */
const TIMELINE_ART_REASON
  = 'wire art UNRESOLVABLE in the UI-auto namespace tag_GbmData_for_UI (uiart.md §5) — records unstaged; frame merger df2127_0 (Init @0xccae4-@0xccaf4 -> LoadGbmMerger @0x9ea64) is also UNSTAGED; no invented pixels, no restaging (staging is another job\'s)';

/** Row-text columns (snprintf @0xdb988 fed by runtime pointer tables — the
 *  format/source strings are not statically recoverable). */
const TIMELINE_ROW_TEXT_REASON
  = 'TL_DrawTime row text: snprintf @0xdb988 arms @0xcbf9c/@0xcbeb4 format from RUNTIME pointer tables (literals @0xcbdf4-@0xcbe94) — source strings NOT statically decodable; port carries the bank value + the proven detail join only (no invented row text)';

function fail(msg) {
  throw new Error(`rop4 timeline: ${msg}`);
}

/** Live display guard (DEVICE-DERIVED halves read fresh per build). */
function requireDisplay(w, h) {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) {
    throw new Error('rop4 timeline: live display {w,h} required — DEVICE-DERIVED halves (@0xcbf10 ldr [r8,#0x20] / @0xcc648/@0xcc650), never baked');
  }
  return { w, h };
}

/** Runtime rect from a blob cell at the LIVE display size (LAYOUT_STRUCT_ROP4). */
function blobRect(cell, display, stateIndex = 0) {
  const f = cell?.frame ?? { dx: 0, dy: 0, w: 0, h: 0 };
  return Object.freeze({
    x: cell.x + f.dx + Math.trunc(cell.wp * display.w / 100),
    y: cell.y + f.dy + Math.trunc(cell.hp * display.h / 100),
    w: f.w,
    h: f.h,
    blobAt: cell.at,
    art: cell.art,
    state: stateIndex,
  });
}

function blobPos(cell, display) {
  return Object.freeze({
    x: cell.x + Math.trunc(cell.wp * display.w / 100),
    y: cell.y + Math.trunc(cell.hp * display.h / 100),
  });
}

/** CSV row join by event id (served Set_TimeLine rows; null without catalog). */
function eventFor(timelineRows, id) {
  if (!Array.isArray(timelineRows) || id === null || id < 0) return null;
  return timelineRows.find((r) => r && r.id === id) ?? null;
}

/** Room name join (the proven detail-1 reader path @0xcc64c/@0xcc658/@0xcc664). */
function roomNameFor(roomsRows, roomIdx) {
  if (!Array.isArray(roomsRows) || !Number.isInteger(roomIdx) || roomIdx < 0) return null;
  return roomsRows.find((r) => r && r.id === roomIdx)?.name ?? null;
}

/** Character-name join (TL_DrawName @0xcc28c/@0xcc29c: CharData row +0xc). */
function charNameFor(charsRows, charId) {
  if (!Array.isArray(charsRows) || !Number.isInteger(charId)) return null;
  return charsRows.find((c) => c && c.id === charId)?.name ?? null;
}

/**
 * The TIMELINE page at the LIVE display size. `bank` = the 165-word
 * gd+0x16b8 table (the same memory the checkpoint already banks as
 * `passChar4` — the READER decides every row/dot state); `switches` = the 5
 * gd+0x58 bytes (the READER decides every tab lock); `tab` = current column
 * 0..4 (the native derives it from sel%5 — @0xcc248-@0xcc270, callers pass
 * the controller's tab); `page` = top-row offset 0..27 ([this,#0x88]);
 * `selected` = the selection register [this,#0x7c] (a word index row*5+col,
 * null = nothing selected) — the detail lines ride it exactly like PostRender
 * @0xcc5ec-@0xcc60c. `timeline`/`rooms`/`chars` = served catalog rows
 * (content.json arrays; absent -> text fails closed BY NAME).
 */
export function buildRoP4TimelinePage({ w, h, bank, switches, tab = 0, page = 0, selected = null, timeline = null, rooms = null, chars = null } = {}) {
  const display = requireDisplay(w, h);
  if (!Array.isArray(bank) || bank.length !== ROP4_TIMELINE_TOTAL) {
    fail(`bank must hold exactly ${ROP4_TIMELINE_TOTAL} words (@0x90fc0 fill size), got ${Array.isArray(bank) ? bank.length : typeof bank}`);
  }
  if (!Array.isArray(switches) || switches.length !== ROP4_TIMELINE_COLS) {
    fail(`switches must hold the 5 gd+0x58..0x5c bytes, got ${Array.isArray(switches) ? switches.length : typeof switches}`);
  }
  if (!Number.isInteger(tab) || tab < 0 || tab > 4) fail(`tab ${String(tab)} outside 0..4 (GetTimeLineCharIdx @0x9011c guard @0x901bc)`);
  if (!Number.isInteger(page) || page < ROP4_TIMELINE_PAGE_MIN || page > ROP4_TIMELINE_PAGE_MAX) {
    fail(`page ${String(page)} outside [this,#0x88] clamps ${ROP4_TIMELINE_PAGE_MIN}..${ROP4_TIMELINE_PAGE_MAX} (@0xcb838/@0xcb97c — no wrap, no invented page)`);
  }
  if (selected !== null && (!Number.isInteger(selected) || selected < 0 || selected >= ROP4_TIMELINE_TOTAL)) {
    fail(`selected ${String(selected)} outside the 165-word index (@0xab6fc sel register [this,#0x7c])`);
  }

  const liveHalfW = Math.trunc(display.w / 2);
  const liveHalfH = Math.trunc(display.h / 2);
  const rowX = liveHalfW - ROP4_TIMELINE_LAYOUT.rowXOffset;

  // ---- tabs (TL_DrawName @0xcc1f0): char id + NAME join + lock from the READER
  const tabs = ROP4_TIMELINE_CHAR_IDS.map((charId, k) => Object.freeze({
    tab: k,
    charId: getTimeLineCharIdx(k),
    name: charNameFor(chars, charId),
    nameFailClosed: charNameFor(chars, charId) === null
      ? `tab ${k} char ${charId} name (CharData row +0xc @0xcc2b4): served chars rows not supplied — no invented label`
      : null,
    locked: !isTimeCharOn(switches, k),
    unlocked: isTimeCharOn(switches, k),
    active: k === tab,
    // TL_DrawName x = W/2 + a RUNTIME per-tab offset table ([sl,#0x4c0] deref
    // @0xcc288/@0xcc2a0 — the bytes are RAM, not file data): no baked pair.
    nameX: null,
    nameY: liveHalfH - 81, // @0xcc2a8-@0xcc2ac (asr H/2; sub #0x51) — DEVICE-DERIVED
    nameXFailClosed: 'TL_DrawName tab x = W/2 + s8 runtime table (@0xcc288 ldr [sl,#0x4c0], @0xcc2a0 ldrsb) — RAM-resident, not statically recoverable; the port aligns the tap surface on the column strip below and names this',
    // Port-side tap surface for the tab: the column strip above row 0 (the
    // native has NO tab comp — selection rides the column of the tapped cell,
    // sel%5 highlight @0xcc264-@0xcc270).
    rect: Object.freeze({
      x: blobRect(byComp.get(12 + k), display).x,
      y: liveHalfH - 91,
      w: blobRect(byComp.get(12 + k), display).w,
      h: 20,
    }),
    artFailClosed: `tab name text (CharData join) + per-tab x: ${TIMELINE_ROW_TEXT_REASON}`,
  }));

  // ---- 5-row visible page at the LIVE anchors (TL_DrawTime @0xcbddc)
  const rows = [];
  for (let k = 0; k < ROP4_TIMELINE_LAYOUT.rowsPerPage; k += 1) {
    const row = page + k;
    const value = row < ROP4_TIMELINE_ROWS ? getTimeLineData(bank, row, tab) : ROP4_TIMELINE_LOCKED;
    const locked = value === ROP4_TIMELINE_LOCKED;
    const event = locked ? null : eventFor(timeline, value);
    const roomName = event ? roomNameFor(rooms, event.roomIdx) : null;
    rows.push(Object.freeze({
      row,
      col: tab,
      charId: getTimeLineCharIdx(tab),
      value,
      locked,
      x: rowX,
      textY: ROP4_TIMELINE_LAYOUT.textY0 + ROP4_TIMELINE_LAYOUT.pitch * k, // 58 + 23k — CONSTANT-RAM start, live halves never touch it
      markerY: ROP4_TIMELINE_LAYOUT.markerY0 + ROP4_TIMELINE_LAYOUT.pitch * k, // 66 + 23k (@0xcbe9c/@0xcbf6c)
      text: roomName, // the ONLY row string with a proven reader (detail-1 join @0xcc64c/@0xcc664); the native row-text arms stay named-fail-closed
      textFailClosed: roomName === null
        ? (locked ? 'locked slot (@0x90f70 word == -1) — no event row' : `event ${value}: ${TIMELINE_ROW_TEXT_REASON}; room name needs the served rooms rows`)
        : null,
      markerText: locked ? null : String(value), // the bank value itself (index into CSVData::Set_TimeLine @0xcc63c)
      eventId: locked ? null : value,
      event: event ? Object.freeze({ ...event }) : null,
      artFailClosed: `row cell art (n cell 96 / i cell 97 / marker 158 via @0x9e63c @0xcc0e8): ${TIMELINE_ART_REASON}`,
    }));
  }

  // ---- the 30+30+30 touch grid (bands at identical positions; TL_TimeSetPage
  // @0xcb2bc/@0xcb504 reader decides which band of each cell answers)
  const cells = [];
  for (let slot = 0; slot < ROP4_TIMELINE_TOUCH.slotsPerPage; slot += 1) {
    for (let col = 0; col < ROP4_TIMELINE_COLS; col += 1) {
      const row = page + slot;
      const inRange = row < ROP4_TIMELINE_ROWS;
      const value = inRange ? getTimeLineData(bank, row, col) : ROP4_TIMELINE_LOCKED;
      const locked = value === ROP4_TIMELINE_LOCKED;
      const iCell = byComp.get(ROP4_TIMELINE_TOUCH.iBandFirst + slot * 5 + col);
      const nCell = byComp.get(ROP4_TIMELINE_TOUCH.nBandFirst + slot * 5 + col);
      const dotCell = byComp.get(ROP4_TIMELINE_TOUCH.dotFirst + slot * 5 + col);
      cells.push(Object.freeze({
        slot, col, row: inRange ? row : null,
        comp: iCell.comp, nComp: nCell.comp, dotComp: dotCell.comp,
        bandFirst: ROP4_TIMELINE_TOUCH.iBandFirst,
        rect: blobRect(iCell, display),
        nRect: blobRect(nCell, display),
        dotRect: blobRect(dotCell, display),
        value,
        locked,
        selected: selected !== null && selected === row * 5 + col,
        // @0xcb588/@0xcb5e4 `cmn r3,#1` arms: -1 -> the dot/marker answers,
        // >= 0 -> the data cell answers (the READER is the bank word).
        answeringComp: locked ? dotCell.comp : iCell.comp,
        event: locked ? null : (eventFor(timeline, value) ? Object.freeze({ ...eventFor(timeline, value) }) : null),
        artFailClosed: locked
          ? `comp ${dotCell.comp} ${dotCell.label} (marker art 158): ${TIMELINE_ART_REASON}`
          : `comp ${iCell.comp} ${iCell.label} (event art 97): ${TIMELINE_ART_REASON}`,
      }));
    }
  }

  // ---- detail box (PostRender @0xcc59c, gated [this,#0x8d] and word != -1)
  let detail = null;
  if (selected !== null) {
    const word = bank[selected] | 0;
    const col = selected % ROP4_TIMELINE_COLS;
    const rowIdx = Math.trunc(selected / ROP4_TIMELINE_COLS);
    const event = word === ROP4_TIMELINE_LOCKED ? null : eventFor(timeline, word);
    detail = Object.freeze({
      sel: selected,
      row: rowIdx,
      col,
      value: word,
      shown: word !== ROP4_TIMELINE_LOCKED, // @0xcc614 cmn #1 -> beq return: locked word draws NOTHING
      line1: Object.freeze({
        text: event ? roomNameFor(rooms, event.roomIdx) : null, // room name via [CSVData+0x3c]+12*roomIdx, +4 (@0xcc658/@0xcc664)
        x: liveHalfW - ROP4_TIMELINE_LAYOUT.detailXOffset, // W/2 - 100 (@0xcc66c) — DEVICE-DERIVED
        y: liveHalfH + ROP4_TIMELINE_LAYOUT.detailY1,       // H/2 + 77 (@0xcc660) — DEVICE-DERIVED
        reader: 'ldrsb roomIdx [row] @0xcc64c; mla Room+12*idx @0xcc658; ldr name [row,#4] @0xcc664',
        failClosed: word === ROP4_TIMELINE_LOCKED
          ? 'no event selected (locked word -1 @0xcc614) — no line'
          : event === null
            ? `Set_TimeLine row ${word} not supplied (served catalog group 8 required) — fail closed by name, no invented room`
            : (roomNameFor(rooms, event.roomIdx) === null ? 'served rooms row missing — fail closed by name, no invented room' : null),
      }),
      line2: Object.freeze({
        text: event ? event.dsc ?? null : null, // ldr [row,#4] @0xcc6a8 — the Set_TimeLine dsc text field
        x: liveHalfW - ROP4_TIMELINE_LAYOUT.detailXOffset, // W/2 - 100 (@0xcc6b0)
        y: liveHalfH + ROP4_TIMELINE_LAYOUT.detailY2,       // H/2 + 93 (@0xcc6b4)
        reader: 'smulbb #0xc @0xcc63c (12-byte row stride); ldr [TimeLine+row,#4] @0xcc6a8',
        failClosed: word === ROP4_TIMELINE_LOCKED
          ? 'no event selected (locked word -1 @0xcc614) — no line'
          : event === null
            ? `Set_TimeLine row ${word} not supplied (served catalog group 8 required) — fail closed by name, no invented text`
            : (event.dsc === undefined ? 'served timeline row has no dsc — fail closed by name' : null),
      }),
      via: 'PostRender @0xcc59c: gate comp-8 flag @0xcc5ac, [this,#0x8d] @0xcc5dc, sel [this,#0x7c] @0xcc5ec, word ldrh gd+0x16b8+2*sel @0xcc60c',
    });
  }

  // ---- chrome (panel 8, line 9, chain 10, scrollbar 11/104/105, back 73)
  const chromeComps = [8, 9, 10, 11, 104, 105, 42, 73];
  const chrome = chromeComps.map((comp) => Object.freeze({
    comp,
    label: byComp.get(comp).label,
    blobAt: byComp.get(comp).at,
    anchored: blobPos(byComp.get(comp), display),
    rect: byComp.get(comp).frame ? blobRect(byComp.get(comp), display) : null,
    artFailClosed: `${byComp.get(comp).label}: ${TIMELINE_ART_REASON}`,
  }));

  return Object.freeze({
    kind: 'rop4-timeline',
    frame: 'timeline',
    ...ROP4_TIMELINE_FRAME,
    display: Object.freeze({ w: display.w, h: display.h, live: 'read per build (@0xcbf10 [r8,#0x20] / @0xcc648/@0xcc650 [#0x20]/[#0x24]) — never baked' }),
    tab,
    tabCharId: getTimeLineCharIdx(tab),
    tabUnlocked: isTimeCharOn(switches, tab),
    page,
    pageMin: ROP4_TIMELINE_PAGE_MIN,
    pageMax: ROP4_TIMELINE_PAGE_MAX,
    selected,
    rows: Object.freeze(rows),
    cells: Object.freeze(cells),
    tabs: Object.freeze(tabs),
    detail,
    rowX: Object.freeze({ x: rowX, expr: 'trunc(W/2) - 92', cite: '@0xcbf10 ldr fp,[r8,#0x20] / @0xcbf1c asr / @0xcbf20 sub #0x5c — DEVICE-DERIVED' }),
    markerArgs: Object.freeze({ w: 100, panelW: 0xb4, h: 4, tail: 18, cite: '@0xcc094-@0xcc0d4 -> bl @0x9e63c @0xcc0e8 (row marker blit)' }),
    chrome: Object.freeze(chrome),
    stagedArt: Object.freeze([]), // empty while every timeline record is unstaged (header) — the paint path stays real
    closeComp: ROP4_TIMELINE_TOUCH.close.comp,
    closeRect: byComp.get(42) ? blobRect(byComp.get(42), display) : null,
    pageUpRect: blobRect(byComp.get(11), display),
    pageDownRect: blobRect(byComp.get(105), display),
    stagedArtFailClosed: Object.freeze([`merger df2127_0 (Init @0xccae4-@0xccaf4) UNSTAGED: ${TIMELINE_ART_REASON}`]),
    textFailClosed: Object.freeze([
      ...rows.filter((r) => r.textFailClosed).map((r) => `row ${r.row} (y ${r.textY}): ${r.textFailClosed}`),
      ...tabs.filter((t) => t.nameFailClosed).map((t) => `tab ${t.tab}: ${t.nameFailClosed}`),
    ]),
  });
}

/**
 * Paint the page through the staged-record path: a comp is only painted when
 * the caller hands the matching staged image JSON in `assets.records`
 * (Map or object: record name -> {children:[..]}, expanded by
 * `expandStagedChild` — the 0xF81F key rule, black 0x0000 opaque) AND the
 * plan entry carries a resolvable record. Today NO timeline surface has a
 * staged record (df2127_0 unstaged, UI-auto namespace unreversed), so a full
 * page paints ZERO pixels and everything fails closed by name — proven by
 * tests/rop4-timeline-wired.test.js (blank canvas scores 0). No pixels are
 * ever invented; an unresolvable record name throws, a missing one is simply
 * not painted (its `artFailClosed` already names it).
 */
export function paintRoP4TimelinePage(ctx, plan, assets = null) {
  if (!plan || plan.kind !== 'rop4-timeline' || plan.cls !== 'Timeline') fail('paint requires a buildRoP4TimelinePage plan');
  if (!ctx || typeof ctx.putImageData !== 'function') {
    fail('paint requires a 2D context with putImageData (the mission/gallery ctx seam)');
  }
  const records = assets?.records ?? null;
  const doc = (name) => (records ? (records.get ? records.get(name) : records[name]) : null);
  let paintedPixels = 0;
  const painted = [];
  // The drawable entries: every one names its record; the plan ships the
  // list EMPTY while all timeline art is unstaged (see the header). When the
  // merger is staged, entries appear here and this loop blits them — no
  // second rule is needed.
  for (const spec of plan.stagedArt ?? []) {
    const d = doc(spec.record);
    if (!d?.children?.[spec.child ?? 0]) continue; // unstaged: already named fail-closed in the plan
    const rgba = expandStagedChild(d.children[spec.child ?? 0]);
    const cw = d.children[spec.child ?? 0].w;
    const ch = d.children[spec.child ?? 0].h;
    let img = null;
    if (typeof ctx.createImageData === 'function') {
      img = ctx.createImageData(cw, ch);
      img.data.set(rgba);
    } else {
      img = { width: cw, height: ch, data: rgba };
    }
    ctx.putImageData(img, spec.rect.x, spec.rect.y);
    for (let i = 0; i < rgba.length; i += 4) if (rgba[i + 3] > 127) paintedPixels += 1;
    painted.push(Object.freeze({ record: spec.record, at: Object.freeze({ x: spec.rect.x, y: spec.rect.y }) }));
  }
  return Object.freeze({
    paintedPixels,
    painted: Object.freeze(painted),
    failClosedByCount: (plan.chrome?.length ?? 0) + plan.tabs.length + plan.rows.length + plan.cells.length
      + (plan.detail ? 2 : 0) + (plan.stagedArtFailClosed?.length ?? 0),
    note: 'zero timeline records are staged today — the page paints nothing (blank canvas scores 0, pinned by the wired suite)',
  });
}

/** Inclusive-AABB comp hit over the live page plan (`Touch_IsInRegion @0x97e24`). */
export function hitRoP4Timeline(plan, x, y) {
  if (touchInRegion4(x, y, plan.pageDownRect.x, plan.pageDownRect.y, plan.pageDownRect.w, plan.pageDownRect.h)) {
    return Object.freeze({ kind: 'page', comp: ROP4_TIMELINE_TOUCH.pageDownComp });
  }
  if (touchInRegion4(x, y, plan.pageUpRect.x, plan.pageUpRect.y, plan.pageUpRect.w, plan.pageUpRect.h)) {
    return Object.freeze({ kind: 'page', comp: ROP4_TIMELINE_TOUCH.pageUpComp });
  }
  if (plan.closeRect && touchInRegion4(x, y, plan.closeRect.x, plan.closeRect.y, plan.closeRect.w, plan.closeRect.h)) {
    return Object.freeze({ kind: 'close', comp: ROP4_TIMELINE_TOUCH.close.comp });
  }
  for (const t of plan.tabs) {
    if (touchInRegion4(x, y, t.rect.x, t.rect.y, t.rect.w, t.rect.h)) {
      return Object.freeze({ kind: 'tab', tab: t.tab });
    }
  }
  for (const c of plan.cells) {
    // the band that ANSWERS follows the READER (TL_TimeSetPage @0xcb2bc
    // deactivates all three, then the locked arm @0xcb2e8 activates the DOT
    // and the unlocked arm @0xcb39c activates the n CELL — the touch pre-loop
    // @0xcb6cc only dispatches activated comps, so exactly one band answers).
    if (c.locked
      ? touchInRegion4(x, y, c.dotRect.x, c.dotRect.y, c.dotRect.w, c.dotRect.h)
      : (touchInRegion4(x, y, c.nRect.x, c.nRect.y, c.nRect.w, c.nRect.h)
        || touchInRegion4(x, y, c.rect.x, c.rect.y, c.rect.w, c.rect.h))) {
      return Object.freeze({ kind: 'cell', comp: c.answeringComp, slot: c.slot, col: c.col, row: c.row, value: c.value, locked: c.locked });
    }
  }
  return null;
}
