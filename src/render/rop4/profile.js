/** RoP4 (game pack 4) PROFILE page paint — ProfileBase (2,5)/(5,4).
 *
 *  Pure plan builder + the ctx-seam painter (zero staged pixels — see below);
 *  no DOM, no VM import, no fs, no image is opened anywhere. The native
 *  counterpart is `ProfileBase` frame 5 (ctor @0xc4874, alloc 0xa8,
 *  uiScene `5_COLLEC_PRO02`, spec `.analysis/rop4/spec-content/profile-
 *  costume.md`):
 *
 *  - Character: `ProfileBase::Init @0xc446c` reads the CharMenu pointer
 *    `[GameImpl+0xd8] @0xc4524`, calls `CM_GetCharIndex @0x4fb40 @0xc4528`,
 *    stores via `PF_SetCharIndex @0xc3894`, loads art via
 *    `PF_LoadCharProfileImg @0xc4088`: `df(2138+charIdx)_0` (0x85a+c,
 *    `add #0x850 @0xc40d0; add #0xa @0xc40d4`) into [this,#0x80] and
 *    `df(2147+charIdx)_0` (0x863+c, `add #0x860 @0xc40f0; add #3 @0xc40f4`)
 *    into [this,#0x84], both via `LoadGbm @0x9ead8`. The port takes
 *    `charIndex` from the hub selection (CM_GetCharIndex counterpart).
 *  - Unlock reader: `GetSwitchProfile @0x908d0` over gd+0x2ce
 *    (`add #0x2cc @0x908d4; add #2 @0x908dc`), 2-bit MSB-first via
 *    `Get2BitSwitch @0x8fe70` — the SAME worker as the keyword gd+0x10b
 *    bank (byte id>>2, shift 2*(3-(id&3))), guard id <= 0x59 (`cmp #0x59
 *    @0x90984`), 90 ids = 9 chars x 10 items. The port fold is
 *    arithmetically identical to `getRoP4KeywordSwitch` and to state4.js
 *    `field2Get`, over the persisted `profileBytes4` lane (23 B record,
 *    vm-rop4.js import width 0x17; [] is the fresh-run zero state).
 *    Membership iff != 0 (the `GetCountEnableProfile @0x908f0` loop `mov
 *    r3,#0xa`; the CharMenu gate `bl @0x50904` branches on zero/non-zero).
 *  - Text: `LoadCsvData(4) @0xc4794` (df1586_0 CharListData, 16 B RAM rows)
 *    + `LoadCsvData(9) @0xc47a0` (df1591_0 Room, 12 B RAM rows), served via
 *    content.json `profiles[]` (80 rows) / `rooms[]` (75 rows). Item k of
 *    char c = profileId c*10+k -> `profiles[profileId]` (ids 80..89 have NO
 *    served row — the native reads heap past EOF; the port fails closed BY
 *    NAME, disclosed, never invents). Text 1 @ (W/2+55,H/2+20) carries the
 *    row subject (the PROVEN `row+4` read `ldr r1,[r7,#4] @0xc3a50`); the
 *    `knlSprintk @0xdb988 @0xc3a20` format (name/age composition) is
 *    UNDECODED -> `formatFailClosed`. Text 2 @ (W/2+55,H/2+40) carries
 *    `rooms[row.roomIdx].name` (the roomIdx-join FOLD for the table-9 row:
 *    row*12+4 @0xc3a90/@0xc3a94 is proven, the row VALUE is not — the byte
 *    is room-typed and the frame loads the Room table for no other reason).
 *    Colors: text 1 font 0x00260b00 / out 0x00000000, text 2 font
 *    0x004e5a64 / out 0x00222222; drawn iff detail open ([this,#0x7e]).
 *  - PreRender @0xc3840 fills live W x H opaque black 0xff000000
 *    (`mov r1,#0xff000000 @0xc3854`, live W/H `[r4,#0x20]/[#0x24]`);
 *    PostRender anchors text at live halves (`asr W/2 @0xc435c`, `asr H/2
 *    @0xc4360`, +55 @0xc436c/@0xc43a0, +20 @0xc4364, +40 @0xc43a4) and
 *    draws illustration @ comp 9 (`mov r1,#9 @0xc3fac`) + name band @ comp
 *    8 (`mov r1,#8 @0xc3ff8`).
 *  - Touch (`onReleasedComponent @0xc3b98`, `sub #5 @0xc3bb8`, `cmp #0x12
 *    @0xc3bbc`, PC+8 table base @0xc3bc8, DEFAULT @0xc3c18): 5->(5,7)
 *    @0xc3c24, 6->(5,8) @0xc3c40, 7->(5,9) @0xc3c50, 8/9/10->DEFAULT,
 *    11..20 item select @0xc3c60, 21 detail @0xc3de0 (->(2,6) @0xc3e1c iff
 *    GetSwitchProfile @0xc3e08 nonzero), 22 back (3,4) @0xc3e30, 23 close
 *    (4,2) @0xc3e54. Whole-ProfileBase-extent SFX sweep (0xc3800..0xc4a00,
 *    any-Rd 0x650/0x660 bases): ZERO hits — the frame plays NO SFX.
 *
 *  Component GEOMETRY is the scene-5 blob cell table (record df1882_0,
 *  UISCENE_BLOB_ROP4, `at` = byte offset inside the record, re-walked and
 *  re-pinned by tests/rop4-profile-wired.test.js) resolved at the LIVE
 *  display size the caller passes: X = baseX + dx + trunc(wp*W/100),
 *  Y = baseY + dy + trunc(hp*H/100). Never a baked pair.
 *
 *  FAIL CLOSED BY NAME: name band + illustration records (df2138..2146 /
 *  df2147..2155) are manifest kind=data with NO staged pixels; item cells
 *  (art 56), tab buttons (30..33), chrome (34/35/61/58/50/2/54/55) ride the
 *  unreversed UI-auto namespace (uiart.md §5 — UNRESOLVABLE, staged none).
 *  This module names each and paints NOTHING for it — no restaging (another
 *  job owns staging), no invented pixels. `paintRoP4ProfilePage` is the
 *  keyword-detail precedent: a zero-pixel canvas + the named count.
 */

import { touchInRegion4, UISCENE_BLOB_ROP4 } from './controls.js';

/** ProfileBase is frame id 5 (CreateFrame sub 5 @0x97fc8 -> @0x98668);
 *  primary (2,5), reached sibling-replace (5,4) from Keyword/ColEnd/Mission
 *  comp 4 (@0xa5764/@0xd4594/@0x51fe4). */
export const ROP4_PROFILE_FRAME = Object.freeze({
  verb: 5, frame: 5, primary: [2, 5], cls: 'ProfileBase', uiScene: '5_COLLEC_PRO02',
  ctor: '0xc4874', alloc: 0xa8,
  openVia: 'CharMenu (2,4) comps 9/12 @0x508e8 -> GetCountEnableProfile @0x908f0 != 0 -> ChangeFrame(2,5); == 0 -> CM_PopupState(1) locked popup @0x4fd80',
});

/** IMMEDIATE geometry of the profile bank: 10 items/char, 9 chars, 90 ids. */
export const ROP4_PROFILE_ITEMS_PER_CHAR = 10; // `mov r3,#0xa @0x908f0`
export const ROP4_PROFILE_CHAR_COUNT = 9;
export const ROP4_PROFILE_ID_MAX = 0x59; // guard `cmp r1,#0x59 @0x90984` (89)
export const ROP4_PROFILE_BANK_BYTES = 0x17; // 23 B record (vm-rop4.js import width)
/** Served CSV-4 row count (df1586_0 exact-EOF 80 rows; ids 80..89 fail closed). */
export const ROP4_PROFILE_CATALOG_ROWS = 80;
/** Served CSV-9 row count (df1591_0 exact-EOF 75 rows). */
export const ROP4_PROFILE_ROOM_ROWS = 75;
/** Art id bases (PF_LoadCharProfileImg @0xc40d0/@0xc40f4). */
export const ROP4_PROFILE_BAND_BASE = 2138; // 0x85a + charIdx -> comp 8
export const ROP4_PROFILE_ART_BASE = 2147; // 0x863 + charIdx -> comp 9

/** Sibling nav from comps 5/6/7 (`onReleasedComponent @0xc3b98` arms; NO SFX
 *  anywhere in the ProfileBase extent — extent sweep 0xc3800..0xc4a00). */
export const ROP4_PROFILE_NAV = Object.freeze({
  5: Object.freeze({ to: [5, 7], screen: 'Keyword', addr: 0xc3c24, sfx: null }),
  6: Object.freeze({ to: [5, 8], screen: 'ColEnd', addr: 0xc3c40, sfx: null }),
  7: Object.freeze({ to: [5, 9], screen: 'Mission', addr: 0xc3c50, sfx: null }),
});

/** Detail comp 21 (04_c_more02): gate + push (reader @0xc3e08, push @0xc3e1c). */
export const ROP4_PROFILE_DETAIL = Object.freeze({
  comp: 21, verb: 2, sub: 6, screen: 'CollectDetail',
  gate: 'GetSwitchProfile(selected profileId) @0x908d0 via @0xc3e08 != 0',
  via: 'ChangeFrame(2,6) @0xc3e1c/@0xc3e20 (mov r0,#2; mov r1,#6); paint reuses buildRoP4KeywordDetail (caller-7 wording disclosed)',
  sfx: null,
});

/** Back comp 22 -> (3,4) CharMenu hub; close comp 23 -> (4,2) TopState. */
export const ROP4_PROFILE_BACK = Object.freeze({
  comp: 22, verb: 3, sub: 4, screen: 'CharMenu',
  via: 'ChangeFrame(3,4) @0xc3e30/@0xc3e34 (mov r1,#4; mov r0,#3)', sfx: null,
});
export const ROP4_PROFILE_CLOSE = Object.freeze({
  comp: 23, verb: 4, sub: 2, screen: 'TopState',
  via: 'ChangeFrame(4,2) @0xc3e54/@0xc3e58 (mov r1,#2; mov r0,#4)', sfx: null,
});

/** Detail text geometry + colors (PostRender @0xc42e0 arms). */
export const ROP4_PROFILE_TEXTS = Object.freeze({
  title: Object.freeze({
    dx: 55, dy: 20, // W/2+55 @0xc436c/@0xc43a0, H/2+20 @0xc4364
    font: 0x00260b00, out: 0x00000000,
    gate: 'drawn iff [this,#0x7e] != 0 (PostRender @0xc42e0)',
  }),
  room: Object.freeze({
    dx: 55, dy: 40, // W/2+55, H/2+40 @0xc43a4
    font: 0x004e5a64, out: 0x00222222,
    gate: 'drawn iff [this,#0x7e] != 0 (PostRender @0xc42e0)',
  }),
});

/** Fail-closed registry (UI-auto namespace UNRESOLVABLE — the same records
 *  the gallery/mission/keyword jobs name, same rule). */
const PROFILE_ART_REASON
  = 'wire art UNRESOLVABLE in the UI-auto namespace tag_GbmData_for_UI (uiart.md §5) — records unstaged; no invented pixels, no restaging (staging is another job\'s)';

function fail(msg) {
  throw new Error(`rop4 profile: ${msg}`);
}

/** `liveSize` guard: the halves are DEVICE-DERIVED, read fresh per paint
 *  (PostRender asr W/2 @0xc435c / asr H/2 @0xc4360). */
function requireDisplay(w, h) {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) {
    throw new Error('rop4 profile: live display {w,h} required — DEVICE-DERIVED halves (@0xc435c asr r1,r1,#1 / @0xc4360 asr r2,r2,#1), never baked');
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
 * Scene-5 (5_COLLEC_PRO02) blob cell table — record df1882_0 (manifest index
 * 980, UISCENE_BLOB_ROP4), byte offsets 4258..5040, 26 components (indices
 * 0..25). CONSTANT-RAM values re-walked byte-exact from the record and
 * re-pinned by tests/rop4-profile-wired.test.js; `frame` is the single
 * 8-byte state cell (dx, dy, w, h) where the blob ships one (nf 1). Note
 * comp 20's label is the TRUNCATED `04_c_prolis10` (blob bytes, not a typo).
 */
export const PROFILE_SCENE5_BLOBS = Object.freeze({
  record: UISCENE_BLOB_ROP4.record,
  recordIndex: UISCENE_BLOB_ROP4.recordIndex,
  range: Object.freeze([4258, 5040]),
  comps: Object.freeze([
    Object.freeze({ comp: 0, at: 4276, label: '01_m_bg', x: 0, y: 0, wp: 0, hp: 0, art: 54, frame: null, role: 'bg' }),
    Object.freeze({ comp: 1, at: 4295, label: '03_i_btn_back', x: 0, y: 0, wp: 0, hp: 0, art: 54, frame: null, role: 'bg' }),
    Object.freeze({ comp: 2, at: 4320, label: '04_c_pro2bg', x: -128, y: -120, wp: 50, hp: 50, art: 35, frame: null, role: 'chrome' }),
    Object.freeze({ comp: 3, at: 4343, label: '04_c_chain', x: -155, y: -191, wp: 50, hp: 50, art: 34, frame: null, role: 'chrome' }),
    Object.freeze({ comp: 4, at: 4365, label: '04_c_m_pro', x: -160, y: -65, wp: 50, hp: 50, art: 30, frame: { dx: 4, dy: 2, w: 43, h: 26 }, role: 'nav-self' }),
    Object.freeze({ comp: 5, at: 4395, label: '04_c_m_key', x: -160, y: -37, wp: 50, hp: 50, art: 31, frame: { dx: 4, dy: 8, w: 43, h: 25 }, role: 'nav' }),
    Object.freeze({ comp: 6, at: 4425, label: '04_c_m_end', x: -160, y: 2, wp: 50, hp: 50, art: 32, frame: { dx: 4, dy: 4, w: 43, h: 24 }, role: 'nav' }),
    Object.freeze({ comp: 7, at: 4455, label: '04_c_m_miss', x: -160, y: 38, wp: 50, hp: 50, art: 33, frame: { dx: 4, dy: 3, w: 44, h: 25 }, role: 'nav' }),
    Object.freeze({ comp: 8, at: 4486, label: '04_c_profile', x: -105, y: -57, wp: 50, hp: 50, art: 54, frame: null, role: 'art-band' }),
    Object.freeze({ comp: 9, at: 4510, label: '04_c_profilepic', x: 15, y: -120, wp: 50, hp: 50, art: 55, frame: null, role: 'art-pic' }),
    Object.freeze({ comp: 10, at: 4537, label: '04_c_prolistbg', x: -106, y: -1, wp: 50, hp: 50, art: 61, frame: { dx: 0, dy: 0, w: 0, h: 0 }, role: 'chrome' }),
    Object.freeze({ comp: 11, at: 4571, label: '04_c_prolist1', x: -100, y: 27, wp: 50, hp: 50, art: 56, frame: { dx: 1, dy: 1, w: 25, h: 28 }, role: 'item' }),
    Object.freeze({ comp: 12, at: 4604, label: '04_c_prolist2', x: -72, y: 27, wp: 50, hp: 50, art: 56, frame: { dx: 1, dy: 1, w: 25, h: 28 }, role: 'item' }),
    Object.freeze({ comp: 13, at: 4637, label: '04_c_prolist3', x: -44, y: 27, wp: 50, hp: 50, art: 56, frame: { dx: 1, dy: 1, w: 25, h: 28 }, role: 'item' }),
    Object.freeze({ comp: 14, at: 4670, label: '04_c_prolist4', x: -15, y: 27, wp: 50, hp: 50, art: 56, frame: { dx: 1, dy: 1, w: 25, h: 28 }, role: 'item' }),
    Object.freeze({ comp: 15, at: 4703, label: '04_c_prolist5', x: 14, y: 27, wp: 50, hp: 50, art: 56, frame: { dx: 2, dy: 1, w: 24, h: 28 }, role: 'item' }),
    Object.freeze({ comp: 16, at: 4736, label: '04_c_prolist6', x: -101, y: 65, wp: 50, hp: 50, art: 56, frame: { dx: 1, dy: 1, w: 25, h: 28 }, role: 'item' }),
    Object.freeze({ comp: 17, at: 4769, label: '04_c_prolist7', x: -72, y: 65, wp: 50, hp: 50, art: 56, frame: { dx: 1, dy: 1, w: 25, h: 28 }, role: 'item' }),
    Object.freeze({ comp: 18, at: 4802, label: '04_c_prolist8', x: -43, y: 65, wp: 50, hp: 50, art: 56, frame: { dx: 1, dy: 1, w: 25, h: 28 }, role: 'item' }),
    Object.freeze({ comp: 19, at: 4835, label: '04_c_prolist9', x: -14, y: 65, wp: 50, hp: 50, art: 56, frame: { dx: 1, dy: 1, w: 25, h: 28 }, role: 'item' }),
    Object.freeze({ comp: 20, at: 4868, label: '04_c_prolis10', x: 15, y: 65, wp: 50, hp: 50, art: 56, frame: { dx: 1, dy: 1, w: 25, h: 28 }, role: 'item' }),
    Object.freeze({ comp: 21, at: 4901, label: '04_c_more02', x: 53, y: 72, wp: 50, hp: 50, art: 58, frame: { dx: 0, dy: -1, w: 65, h: 21 }, role: 'detail' }),
    Object.freeze({ comp: 22, at: 4932, label: '04_c_back', x: 111, y: 93, wp: 50, hp: 50, art: 50, frame: { dx: 1, dy: 0, w: 48, h: 21 }, role: 'back' }),
    Object.freeze({ comp: 23, at: 4961, label: '00_c_close', x: 138, y: -117, wp: 50, hp: 50, art: 2, frame: { dx: -7, dy: -3, w: 29, h: 30 }, role: 'close' }),
    Object.freeze({ comp: 24, at: 4991, label: '03_i_btn_next', x: 0, y: 0, wp: 0, hp: 0, art: 54, frame: null, role: 'bg' }),
    Object.freeze({ comp: 25, at: 5016, label: '03_i_btn_pre', x: 0, y: 0, wp: 0, hp: 0, art: 54, frame: null, role: 'bg' }),
  ]),
});

/** u8 2-bit bank guard (lane input, gd+0x2ce record span 0x17; an empty lane
 *  is the fresh-run state — every field reads 0). */
function checkBank(bank) {
  if (!Array.isArray(bank) || bank.length > ROP4_PROFILE_BANK_BYTES) {
    fail(`need the live profileBytes4 lane (<= 0x17 = ${ROP4_PROFILE_BANK_BYTES} B, the gd+0x2ce record span; vm-rop4.js import width), got ${Array.isArray(bank) ? bank.length : typeof bank}`);
  }
  for (const b of bank) {
    if (!Number.isInteger(b) || b < 0 || b > 255) fail('profileBytes4 bytes must be u8');
  }
  return bank;
}

function checkChar(charIndex) {
  if (!Number.isInteger(charIndex) || charIndex < 0 || charIndex >= ROP4_PROFILE_CHAR_COUNT) {
    fail(`charIndex ${String(charIndex)} outside 0..${ROP4_PROFILE_CHAR_COUNT - 1} (CM_GetCharIndex @0x4fb40 over the 9-char roster)`);
  }
  return charIndex;
}

/**
 * Port fold of `GameData::GetSwitchProfile @0x908d0` -> `Get2BitSwitch
 * @0x8fe70` over the gd+0x2ce bank: byte = id>>2, shift = 2*(3-(id&3)) —
 * MSB-FIRST, guard id <= 0x59 (`cmp r1,#0x59 @0x90984`). Identical
 * arithmetic to `getRoP4KeywordSwitch` (the shared worker).
 */
export function getRoP4ProfileSwitch(bank, id) {
  checkBank(bank);
  if (!Number.isInteger(id) || id < 0 || id > ROP4_PROFILE_ID_MAX) {
    fail(`profile id ${String(id)} outside 0..${ROP4_PROFILE_ID_MAX} (guard @0x90984)`);
  }
  return ((bank[id >> 2] ?? 0) >>> (2 * (3 - (id & 3)))) & 3;
}

/**
 * Port fold of `SetSwitchProfile @0x90984` / `Set2BitSwitch @0x8fea8` (the
 * @0x8fea8 byte-mask arithmetic). In place; tests build the synthetic/live
 * bank through it, never by hand-baked bytes. Out-of-guard writes throw
 * (native bxgt-drop @0x90984 becomes a fail-closed, same choice as the
 * mission/keyword folds).
 */
export function setRoP4ProfileSwitch(bank, id, value) {
  checkBank(bank);
  if (!Number.isInteger(id) || id < 0 || id > ROP4_PROFILE_ID_MAX) {
    fail(`profile id ${String(id)} outside 0..${ROP4_PROFILE_ID_MAX} (guard @0x90984; native bxgt-drops, the port fails closed)`);
  }
  if (!Number.isInteger(value) || value < 0 || value > 3) fail(`value ${String(value)} outside the 2-bit field 0..3 (@0x8fe70)`);
  const index = id >> 2;
  while (bank.length <= index) bank.push(0);
  if (bank.length > ROP4_PROFILE_BANK_BYTES) fail(`write would grow the lane past the 0x17 record span (id ${String(id)})`);
  const shift = 2 * (3 - (id & 3));
  bank[index] = (bank[index] & ~(3 << shift) & 0xff) | ((value & 3) << shift);
  return bank[index];
}

/**
 * Port fold of `GameData::GetCountEnableProfile @0x908f0`: the 10 ids
 * charIdx*10..charIdx*10+9 (`mov r3,#0xa`), counted iff the field != 0.
 * Returns `{count, ids}` (the native also records ids at gd+0x2e0+..).
 * The READER is the bank — recompute per call, never cache.
 */
export function getRoP4CountEnableProfile(bank, charIdx) {
  checkBank(bank);
  checkChar(charIdx);
  const ids = [];
  for (let k = 0; k < ROP4_PROFILE_ITEMS_PER_CHAR; k += 1) {
    const id = charIdx * ROP4_PROFILE_ITEMS_PER_CHAR + k;
    if (getRoP4ProfileSwitch(bank, id) !== 0) ids.push(id); // addne @0x908f0 loop
  }
  return Object.freeze({ count: ids.length, ids: Object.freeze([...ids]) });
}

function requireTables(tables) {
  if (!tables || !Array.isArray(tables.profiles) || tables.profiles.length !== ROP4_PROFILE_CATALOG_ROWS) {
    fail(`need the served ${ROP4_PROFILE_CATALOG_ROWS}-row profiles catalog (CSV 4 df1586_0 via content.json), got ${Array.isArray(tables?.profiles) ? tables.profiles.length : typeof tables?.profiles}`);
  }
  if (!Array.isArray(tables.rooms) || tables.rooms.length !== ROP4_PROFILE_ROOM_ROWS) {
    fail(`need the served ${ROP4_PROFILE_ROOM_ROWS}-row rooms catalog (CSV 9 df1591_0 via content.json), got ${Array.isArray(tables?.rooms) ? tables.rooms.length : typeof tables?.rooms}`);
  }
  return tables;
}

/**
 * The PROFILE page at the LIVE display size. `bank` = the live profileBytes4
 * lane (READER input — gd+0x2ce); `charIndex` = the CharMenu selection
 * (CM_GetCharIndex @0x4fb40 counterpart); `tables` = served CSV 4/9 rows;
 * `selected` = selected item index 0..9 or null (host cursor).
 */
export function buildRoP4ProfilePage({ w, h, charIndex, bank, tables, selected = null } = {}) {
  const display = requireDisplay(w, h);
  checkBank(bank);
  checkChar(charIndex);
  requireTables(tables);
  if (selected !== null && (!Number.isInteger(selected) || selected < 0 || selected >= ROP4_PROFILE_ITEMS_PER_CHAR)) {
    fail(`selected ${String(selected)} outside item cells 0..${ROP4_PROFILE_ITEMS_PER_CHAR - 1} (comps 11..20)`);
  }
  const { profiles, rooms } = tables;
  const enabled = getRoP4CountEnableProfile(bank, charIndex); // [this,#0x7d] mirror

  const byComp = Object.fromEntries(PROFILE_SCENE5_BLOBS.comps.map((c) => [c.comp, c]));
  const comps = PROFILE_SCENE5_BLOBS.comps.map((c) => {
    const pos = blobPos(c, display);
    return Object.freeze({
      comp: c.comp,
      label: c.label,
      role: c.role,
      blobRecord: PROFILE_SCENE5_BLOBS.record,
      blobAt: c.at,
      art: c.art,
      anchored: c.wp !== 0 || c.hp !== 0,
      x: pos.x,
      y: pos.y,
      rect: c.frame === null ? null : blobRect(c, display),
      artFailClosed: `${c.label}: ${PROFILE_ART_REASON}`,
    });
  });

  const items = [];
  for (let k = 0; k < ROP4_PROFILE_ITEMS_PER_CHAR; k += 1) {
    const c = byComp[11 + k];
    const profileId = charIndex * ROP4_PROFILE_ITEMS_PER_CHAR + k;
    const field = getRoP4ProfileSwitch(bank, profileId);
    const row = profileId < profiles.length ? profiles[profileId] : null;
    const room = row && Number.isInteger(row.roomIdx) && row.roomIdx >= 0 && row.roomIdx < rooms.length
      ? rooms[row.roomIdx]
      : null;
    items.push(Object.freeze({
      item: k,
      comp: 11 + k,
      label: c.label,
      blobAt: c.at,
      rect: blobRect(c, display),
      profileId,
      field,
      unlocked: field !== 0, // membership iff != 0 (@0x908f0 loop / @0x50904 gate)
      selected: selected === k,
      subject: row ? row.subject : null,
      dsc: row ? row.dsc : null,
      roomIdx: row ? row.roomIdx : null,
      roomName: room ? room.name : null,
      rowFailClosed: row
        ? null
        : `CSV 4 row ${profileId} past the served ${ROP4_PROFILE_CATALOG_ROWS}-row table (df1586_0 exact-EOF ${ROP4_PROFILE_CATALOG_ROWS} rows; the native reads heap past EOF — the port fails closed by name)`,
      roomFailClosed: !row ? null : room
        ? null
        : `CSV 9 row ${row.roomIdx} outside the served ${ROP4_PROFILE_ROOM_ROWS}-row table (df1591_0) — the port fails closed by name`,
      artFailClosed: `${c.label} (art 56, state ${field !== 0 ? 'unlocked' : 'locked'}): ${PROFILE_ART_REASON}`,
    }));
  }

  const nav = Object.keys(ROP4_PROFILE_NAV).map((comp) => Object.freeze({
    comp: Number(comp),
    ...ROP4_PROFILE_NAV[Number(comp)],
    label: byComp[Number(comp)].label,
    rect: blobRect(byComp[Number(comp)], display),
    artFailClosed: `${byComp[Number(comp)].label}: ${PROFILE_ART_REASON}`,
  }));

  const liveHalfW = Math.trunc(display.w / 2);
  const liveHalfH = Math.trunc(display.h / 2);
  const selItem = selected !== null ? items[selected] : null;
  const detailTexts = Object.freeze({
    // Text 1: [this,#0x89] — knlSprintk @0xc3a20 + CSV-4 row+4 (subject proven @0xc3a50)
    title: Object.freeze({
      text: selItem ? selItem.subject : null,
      x: liveHalfW + ROP4_PROFILE_TEXTS.title.dx,
      y: liveHalfH + ROP4_PROFILE_TEXTS.title.dy,
      colors: Object.freeze({ font: ROP4_PROFILE_TEXTS.title.font, out: ROP4_PROFILE_TEXTS.title.out }),
      source: 'CSVData+0x20 row+4 (df1586_0)',
      gate: ROP4_PROFILE_TEXTS.title.gate,
      paintedBy: 'host text pass (staged MXFont faces); the position + colors are decoded, the string rides the served row',
      formatFailClosed: 'knlSprintk @0xdb988 format @0xc3a20 (name/age composition) UNDECODED — plan carries the served subject; no invented format',
    }),
    // Text 2: [this,#0xa0] — CSV-9 row+4 (roomIdx-join fold for the row value)
    room: Object.freeze({
      text: selItem ? selItem.roomName : null,
      x: liveHalfW + ROP4_PROFILE_TEXTS.room.dx,
      y: liveHalfH + ROP4_PROFILE_TEXTS.room.dy,
      colors: Object.freeze({ font: ROP4_PROFILE_TEXTS.room.font, out: ROP4_PROFILE_TEXTS.room.out }),
      source: 'CSVData+0x3c row+4 (df1591_0 stride 12); row = profiles[profileId].roomIdx (roomIdx-join FOLD — the row*12+4 read @0xc3a90/@0xc3a94 is proven, the row value is not)',
      gate: ROP4_PROFILE_TEXTS.room.gate,
      paintedBy: 'host text pass (staged MXFont faces)',
    }),
  });

  const bandRecord = `df${ROP4_PROFILE_BAND_BASE + charIndex}_0`;
  const artRecord = `df${ROP4_PROFILE_ART_BASE + charIndex}_0`;
  const art = Object.freeze({
    band: Object.freeze({
      record: bandRecord, comp: 8, label: byComp[8].label,
      x: blobPos(byComp[8], display).x, y: blobPos(byComp[8], display).y,
      via: 'PF_LoadCharProfileImg: LoadGbm(0x85a+charIdx) @0xc40d8 -> [this,#0x80]; drawn @ comp 8 (mov r1,#8 @0xc3ff8)',
      pixelsFailClosed: `${bandRecord}: manifest kind=data, no staged pixels (LoadGbm record unstaged) — no invented portrait`,
    }),
    pic: Object.freeze({
      record: artRecord, comp: 9, label: byComp[9].label,
      x: blobPos(byComp[9], display).x, y: blobPos(byComp[9], display).y,
      via: 'PF_LoadCharProfileImg: LoadGbm(0x863+charIdx) @0xc40f8 -> [this,#0x84]; drawn @ comp 9 (mov r1,#9 @0xc3fac)',
      pixelsFailClosed: `${artRecord}: manifest kind=data, no staged pixels (LoadGbm record unstaged) — no invented portrait`,
    }),
  });

  const detail = Object.freeze({
    ...ROP4_PROFILE_DETAIL,
    label: byComp[21].label,
    rect: blobRect(byComp[21], display),
    selected,
    selectedProfileId: selItem ? selItem.profileId : null,
    gateOpen: selItem ? selItem.unlocked : false,
    artFailClosed: `${byComp[21].label}: ${PROFILE_ART_REASON}`,
  });
  const back = Object.freeze({
    ...ROP4_PROFILE_BACK,
    label: byComp[22].label,
    rect: blobRect(byComp[22], display),
    artFailClosed: `${byComp[22].label}: ${PROFILE_ART_REASON}`,
  });
  const close = Object.freeze({
    ...ROP4_PROFILE_CLOSE,
    label: byComp[23].label,
    rect: blobRect(byComp[23], display),
    artFailClosed: `${byComp[23].label}: ${PROFILE_ART_REASON}`,
  });

  return Object.freeze({
    kind: 'rop4-profile',
    frame: 'profile',
    ...ROP4_PROFILE_FRAME,
    display: Object.freeze({ w: display.w, h: display.h, live: 'read per paint (PostRender @0xc435c/@0xc4360 asr halves) — never baked' }),
    charIndex,
    enabledCount: enabled.count, // [this,#0x7d] mirror — derived from the bank at THIS call
    enabledIds: enabled.ids,
    bankBytes: [...bank],
    selected,
    items: Object.freeze(items),
    nav: Object.freeze(nav),
    detail,
    back,
    close,
    detailTexts,
    art,
    comps: Object.freeze(comps),
    prerender: Object.freeze({ fill: 0xff000000, addr: '@0xc3854 SetColor(0xff000000) FillRect — OPAQUE black, live W/H @0xc3860/@0xc3864' }),
    chromeFailClosed: Object.freeze([0, 1, 2, 3, 10, 24, 25].map((comp) => Object.freeze({
      comp,
      label: byComp[comp].label,
      rect: byComp[comp].frame === null ? null : blobRect(byComp[comp], display),
      art: byComp[comp].art,
      reason: PROFILE_ART_REASON,
    }))),
  });
}

/**
 * Paint the PROFILE page: NOTHING is staged on it (no bar; the portrait
 * records are unstaged and the scene-5 art is UI-auto) — a zero-pixel
 * canvas, every surface named by the plan. The ctx seam mirrors the
 * keyword-detail painter.
 */
export function paintRoP4ProfilePage(ctx, plan) {
  if (!plan || plan.kind !== 'rop4-profile' || plan.cls !== 'ProfileBase') fail('paint requires a buildRoP4ProfilePage plan');
  if (!ctx || typeof ctx.putImageData !== 'function') {
    fail('paint requires a 2D context with putImageData (ctx seam)');
  }
  const named = plan.comps.length + plan.chromeFailClosed.length + 2; // comps + chrome + 2 portrait records
  return Object.freeze({ paintedPixels: 0, failClosedByCount: named });
}

/**
 * Inclusive-AABB comp hit over the live profile page plan
 * (`Touch_IsInRegion @0x97e24`). Framed but armless comps (4 self tab, 8/9
 * art anchors, 10 list panel — slots -> DEFAULT @0xc3c18) report `noop`.
 */
export function hitRoP4Profile(plan, x, y) {
  for (const n of plan.nav) {
    if (touchInRegion4(x, y, n.rect.x, n.rect.y, n.rect.w, n.rect.h)) return Object.freeze({ kind: 'nav', comp: n.comp });
  }
  if (touchInRegion4(x, y, plan.back.rect.x, plan.back.rect.y, plan.back.rect.w, plan.back.rect.h)) {
    return Object.freeze({ kind: 'back', comp: plan.back.comp });
  }
  if (touchInRegion4(x, y, plan.close.rect.x, plan.close.rect.y, plan.close.rect.w, plan.close.rect.h)) {
    return Object.freeze({ kind: 'close', comp: plan.close.comp });
  }
  if (touchInRegion4(x, y, plan.detail.rect.x, plan.detail.rect.y, plan.detail.rect.w, plan.detail.rect.h)) {
    return Object.freeze({ kind: 'detail', comp: plan.detail.comp });
  }
  for (const it of plan.items) {
    if (touchInRegion4(x, y, it.rect.x, it.rect.y, it.rect.w, it.rect.h)) {
      return Object.freeze({ kind: 'item', item: it.item, comp: it.comp, profileId: it.profileId });
    }
  }
  // framed no-op comps -> DEFAULT @0xc3c18 (resets [this,#0x7c] = -1)
  for (const comp of [4, 8, 9, 10]) {
    const c = plan.comps.find((k) => k.comp === comp);
    if (c?.rect && touchInRegion4(x, y, c.rect.x, c.rect.y, c.rect.w, c.rect.h)) {
      return Object.freeze({ kind: 'noop', comp });
    }
  }
  return null;
}
