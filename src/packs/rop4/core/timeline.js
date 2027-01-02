// @ts-check
/** GAME-PACK 4 (RoP4) TIMELINE model — the 165-word event bank and the 5 tab
 *  switches of `Timeline` frame (2,14) as a PURE module. No DOM, no VM import,
 *  no fs, no pixels; every word cites `libroomofprey4.arm32` (VA == file
 *  offset) through `.analysis/rop4/spec-content/timeline-qte-faithful.md` §1.
 *
 *  GameData cells (the native's, mirrored 1:1 in shape — never re-typed
 *  anywhere else):
 *  - `GameData::GetTimeLineData 0x90f70` reads s16 LE at
 *    `gd + 0x16b8 + (row*5 + col)*2`
 *    (`add r2,r2,r2,lsl#2 0x90f70` row*5, `add r2,r2,r1 0x90f74` +col,
 *    `add r2,r2,#0xb50 0x90f78` + `add r2,r2,#0xc 0x90f7c` = word 0xb5c,
 *    `lsl r2,r2,#1`, `ldrsh r0,[r0,r2] 0x90f84`). 33 rows x 5 columns =
 *    165 words = 330 bytes (`mov r3,#0xa5 0xcc9a8`).
 *  - `GameData::SetTimeLineData 0x90fa4` (sole caller binary-wide: the op120
 *    worker `0x87cac` tail `b #0x90fa4 0x87cf4`) writes the short and then
 *    tails `b #0x90f8c` — the `SetTimeLineSelect` latch:
 *    `strb r1,[gd,#0x187c] 0x90f9c`, `strb r2,[gd,#0x187d] 0x90f98` (the
 *    last-written (col, row) bytes).
 *  - `GameData::ResetTimeLineData 0x90fc0` fills the 330 bytes (0x14a) with
 *    0xffff — every slot -1 (`mvn ip,#0 0x90fdc`, `strh 0x90fe4`); reached
 *    only from the op40/op41 SetSwitch tier-2 slot `0x87d34` tail
 *    `b #0x90fc0 0x87d44`. THAT IS THE SAME MEMORY the port already banks
 *    as `passChar4` (vm-rop4.js case 40 "330 bytes at gd+0x16B8, 165 s16,
 *    save DGame +0x140A"); this module is the reader-side view of it.
 *  - Value semantics: -1 (`0xffff`) = locked/unvisited slot; >= 0 = index
 *    into `CSVData::Set_TimeLine` (262 rows, 12-byte records at
 *    `[CSVData+0x44]`; staged as catalog group 8 = df1590_0, decoded by
 *    `catalogs4.js` rows {id, roomIdx, dsc, link} — the row text is served
 *    data, never invented).
 *  - Tab switches: one byte per tab at `gd + 0x58 + tab` —
 *    `GameData::GetSwitchTimeCharOn 0x901fc` (guard `and r3,r1,#0xff /
 *    cmp r3,#4 0x90200`, `ldrbls r0,[r1,#0x58] 0x9020c`: tab > 4 reads as
 *    locked) and `GameData::SetSwitchTimeCharOn 0x9019c` (sets the byte to
 *    1; its only caller is the `SetHeroChar 0x901d8` tail `b #0x9019c
 *    0x901f8` — op28).
 *  - Tab <-> character maps: `GetTimeLineCharIdx 0x9011c` tab 0..4 ->
 *    char [1, 2, 0, 4, 6] (`moveq/movne` arms, else 6); `GetCharTimeLineIdx
 *    0x90150` char -> tab, chars outside the five -> -1 (the 0x9019c guard
 *    `cmn 0x901b0 / cmp r3,#4 0x901bc` never writes a byte for them).
 *
 *  Paging (touch truth, mirrored by the controller, pinned here as numbers):
 *  5 rows per page (`mov r2,#5 0xcc9ac`), page register [frame,#0x88] steps
 *  +/-6 with clamps 0 / 27 (`sub r3,r3,#6 0xcb824`, `add r3,r3,#6 0xcb968`,
 *  `movgt r3,#0x1b 0xcb97c`).
 */

/** 33 rows x 5 character columns (Init 0xcc9b4: `mov r1,#0x21`; 0xcc9a8 `mov r3,#0xa5`). */
export const ROP4_TIMELINE_ROWS = 33;
export const ROP4_TIMELINE_COLS = 5;
export const ROP4_TIMELINE_TOTAL = 165;
/** `mov r2,#5 0xcc9ac` — visible rows per page. */
export const ROP4_TIMELINE_ROWS_PER_PAGE = 5;
/** Reset fill value (`mvn ip,#0` strh — 0xffff s16 = -1, locked). */
export const ROP4_TIMELINE_LOCKED = -1;
/** Word index of the bank inside GameData (`0xb5c` words == byte 0x16b8). */
export const ROP4_TIMELINE_BANK_WORD = 0xb5c;
/** Byte offset of the tab-switch bytes inside GameData. */
export const ROP4_TIMELINE_SWITCH_OFFSET = 0x58;
/** Page register clamps of the paging arms (comp 11 / comp 105). */
export const ROP4_TIMELINE_PAGE_MIN = 0;
export const ROP4_TIMELINE_PAGE_MAX = 27; // `movgt r3,#0x1b @0xcb97c`
export const ROP4_TIMELINE_PAGE_STEP = 6; // `sub #6 @0xcb824` / `add #6 @0xcb968`
/** `Set_TimeLine` row count (s16 header of csv group 8; spec §1.2 "262 rows x 12 bytes"). */
export const ROP4_TIMELINE_CSV_ROWS = 262;

/** The tab -> character map (`GetTimeLineCharIdx 0x9011c`, Init 0xcc90c [this+0x84]). */
export const ROP4_TIMELINE_CHAR_IDS = Object.freeze([1, 2, 0, 4, 6]);

/** @param {any} msg */
function fail(msg) {
  throw new RangeError(`rop4 timeline: ${msg}`);
}

/** tab 0..4 -> character id (GetTimeLineCharIdx 0x9011c); out of range -> -1. */
/** @param {any} tab */
export function getTimeLineCharIdx(tab) {
  if (!Number.isInteger(tab) || tab < 0 || tab > 4) return -1; // @0x901bc cmp #4 guard family
  return ROP4_TIMELINE_CHAR_IDS[tab];
}

/** character id -> tab 0..4 (GetCharTimeLineIdx 0x90150); other chars -> -1. */
/** @param {any} charId */
export function getCharTimeLineIdx(charId) {
  if (!Number.isInteger(charId)) return -1;
  const tab = ROP4_TIMELINE_CHAR_IDS.indexOf(charId);
  return tab; // -1 when the char is not one of the five (@0x9019c guard never writes)
}

/** The 165-word bank as ResetTimeLineData 0x90fc0 leaves it: all -1 (locked). */
export function makeTimelineBank() {
  return new Array(ROP4_TIMELINE_TOTAL).fill(ROP4_TIMELINE_LOCKED);
}

/** The 5 tab-switch bytes as the zero-filled DGame base leaves them (0x901d8.. never run). */
export function makeTimelineSwitches() {
  return new Array(ROP4_TIMELINE_COLS).fill(0);
}

/** @param {any} row @param {any} col */
function checkIndex(row, col) {
  if (!Number.isInteger(row) || row < 0 || row >= ROP4_TIMELINE_ROWS) {
    fail(`row ${String(row)} outside 0..${ROP4_TIMELINE_ROWS - 1} (33 rows @0xcc9b4)`);
  }
  if (!Number.isInteger(col) || col < 0 || col >= ROP4_TIMELINE_COLS) {
    fail(`col ${String(col)} outside 0..${ROP4_TIMELINE_COLS - 1} (5 character columns @0xcc914)`);
  }
}

/** The native word index of (row, col): `row*5 + col` (0x90f70/0x90f74). */
/** @param {any} row @param {any} col */
export function timelineBankIndex(row, col) {
  checkIndex(row, col);
  return row * ROP4_TIMELINE_COLS + col;
}

/** GetTimeLineData 0x90f70 fold: s16 bank word at (row, col). */
/** @param {any} bank @param {any} row @param {any} col */
export function getTimeLineData(bank, row, col) {
  if (!Array.isArray(bank) || bank.length !== ROP4_TIMELINE_TOTAL) {
    fail(`bank must hold exactly ${ROP4_TIMELINE_TOTAL} words, got ${Array.isArray(bank) ? bank.length : typeof bank}`);
  }
  return bank[timelineBankIndex(row, col)] | 0;
}

/**
 * SetTimeLineData 0x90fa4 fold: write the s16 short AND latch
 * `SetTimeLineSelect` (0x90f8c — [gd+0x187c] := col, [gd+0x187d] := row).
 * The latch rides the bank as the non-index property `timelineSelect4`
 * (the checkpoint export serializes the 165 indexed words; the latch is
 * run-state, see the vm/save DIFF in timeline-build.md §4).
 */
/** @param {any} bank @param {any} row @param {any} col @param {any} value */
export function setTimeLineData(bank, row, col, value) {
  if (!Array.isArray(bank) || bank.length !== ROP4_TIMELINE_TOTAL) {
    fail(`bank must hold exactly ${ROP4_TIMELINE_TOTAL} words, got ${Array.isArray(bank) ? bank.length : typeof bank}`);
  }
  checkIndex(row, col);
  if (!Number.isInteger(value) || value < -32768 || value > 32767) {
    fail(`value ${String(value)} outside s16 (strh @0x90fb8)`);
  }
  const index = timelineBankIndex(row, col);
  bank[index] = value;
  bank.timelineSelect4 = Object.freeze({ row, col }); // @0x90f9c/@0x90f98
  return index;
}

/** ResetTimeLineData 0x90fc0 fold: fill all 165 words with -1 (0xffff). */
/** @param {any} bank */
export function resetTimeLineData(bank) {
  if (!Array.isArray(bank) || bank.length !== ROP4_TIMELINE_TOTAL) {
    fail(`bank must hold exactly ${ROP4_TIMELINE_TOTAL} words, got ${Array.isArray(bank) ? bank.length : typeof bank}`);
  }
  for (let i = 0; i < ROP4_TIMELINE_TOTAL; i += 1) bank[i] = ROP4_TIMELINE_LOCKED;
  bank.timelineSelect4 = null;
  return bank;
}

/**
 * GetSwitchTimeCharOn 0x901fc fold: a tab is UNLOCKED iff its byte != 0;
 * tab outside 0..4 reads as locked (the `and #0xff / cmp #4 0x90200` guard).
 */
/** @param {any} switches @param {any} tab */
export function getTimeCharOn(switches, tab) {
  if (!Array.isArray(switches) || switches.length !== ROP4_TIMELINE_COLS) {
    fail(`switches must hold the 5 gd+0x58..0x5c bytes, got ${Array.isArray(switches) ? switches.length : typeof switches}`);
  }
  if (!Number.isInteger(tab) || tab < 0 || tab > 4) return 0; // @0x90200 guard (locked)
  return switches[tab] & 0xff;
}

/** True iff the tab is selectable (0x901fc byte != 0 — the spec's unlock rule). */
/** @param {any} switches @param {any} tab */
export function isTimeCharOn(switches, tab) {
  return getTimeCharOn(switches, tab) !== 0;
}

/**
 * SetSwitchTimeCharOn 0x9019c fold — the byte write keyed on the CHARACTER id
 * (GetCharTimeLineIdx 0x90150 maps it, the `cmn r3,#1 0x901b0` /
 * `cmp r3,#4 0x901bc` guards drop anything outside tabs 0..4 — chars not in
 * [1,2,0,4,6] NEVER open a tab). The native only ever SETS the byte to 1
 * (its single writer is `SetHeroChar 0x901d8` -> op28); a repeat call is a
 * no-op write of 1. Returns {wrote, tab, value}.
 */
/** @param {any} switches @param {any} charId */
export function setTimeCharOn(switches, charId) {
  if (!Array.isArray(switches) || switches.length !== ROP4_TIMELINE_COLS) {
    fail(`switches must hold the 5 gd+0x58..0x5c bytes, got ${Array.isArray(switches) ? switches.length : typeof switches}`);
  }
  const tab = getCharTimeLineIdx(charId);
  if (tab < 0) return Object.freeze({ wrote: false, tab: null, value: null }); // @0x901b0/@0x901bc guard: no byte written
  switches[tab] = 1; // @0x9019c sets the switch byte
  return Object.freeze({ wrote: true, tab, value: 1 });
}

/** Page clamp shared by the touch arms: `sub #6 -> clamp 0` / `add #6 -> clamp 27`. */
/** @param {any} page */
export function clampTimelinePage(page) {
  let p = page | 0;
  if (p < ROP4_TIMELINE_PAGE_MIN) p = ROP4_TIMELINE_PAGE_MIN; // movle r3,#0 @0xcb838
  if (p > ROP4_TIMELINE_PAGE_MAX) p = ROP4_TIMELINE_PAGE_MAX; // movgt r3,#0x1b @0xcb97c
  return p;
}
