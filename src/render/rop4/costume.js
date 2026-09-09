/* SUPERSEDED (kept only for the tests that pin its native arm words): the costume pages are the native frames of the frame host now -
 * src/ui/rop4/frames/costume.js (CostumePageBase / List / Individually) and costume-buy.js (CostumePageBuy), replayed frame by frame
 * against the shipped classes under Unicorn (tests/rop4-parity-notebook-costume*.test.js) and mounted by src/ui/rop4/frontmount.js.
 * Nothing in the page imports this module; do not wire it. */
/** RoP4 (game pack 4) COSTUME page paint — CostumePageList (2,17).
 *
 *  Pure plan builder + the ctx-seam painter (zero staged pixels — see below);
 *  no DOM, no VM import, no fs, no image is opened anywhere. The native
 *  counterpart is `CostumePageList` frame 17 (ctor @0x5e100, alloc 0x75c,
 *  uiScene `18_COSTUME02`, spec `.analysis/rop4/spec-content/profile-
 *  costume.md` — NOT `CostumePageBase` frame 16, ctor @0x59208, scene
 *  `17_COSTUME01`):
 *
 *  - Rows: `CSVData::LoadCsvData(12)` (df1594_0) via `Set_Costume @0x4e554`
 *    (20 B RAM rows @0x4e570), served via content.json `costumes[]` (54
 *    rows = 9 chars x 6 slots; slot 0 = 'default' names, slots 1..5 = the
 *    named sets). Buttons set01..set05 (comps 7..11) select setIdx = comp-7
 *    (0..4) -> slots 1..5 (have-gated display); `set06` (comp 12) is NOT a
 *    select — its arm @0x5d7c8 pushes ChangeFrame(2,18) (a frame with no
 *    port module — the nav landing fails closed BY NAME); `default` (comp
 *    13) zeroes the selection cells (all-default values, slot-0 text).
 *  - Unlock reader: `GetHaveCostume @0x9136c` over gd+0x1802 (bitIndex =
 *    charIdx*30 + setIdx*6 + partIdx, 1-bit LSB-first via `GetBitSwitch
 *    @0x8fefc`), 35 B record. Every row SHOWS its 6 part-bits from the
 *    bank; the rollup `owned` (all-6) is the port fold (the select-gate
 *    threshold is undecoded). The equip path itself (@0x5d898 -> @0x5d190)
 *    is unconditional — no invented refusals.
 *  - Equip write: `CPL_ChangeCostume @0x5d190` stores 4 u8 parts at
 *    gd+0x2c+charIdx*4+part (`SetUserCostume @0x91020`), 36 B; the port
 *    fold resolves slot s -> [s,s,s,s] (slot 0 -> zeros, DECODED from the
 *    default arm @0x5d814-@0x5d81c; the per-set value protocol is the
 *    named gap in game/rop4/costume4.js). Mission 6 iff any part != 0
 *    (head-gate negation @0x5d1a8/@0x5d1b4 vs the all-default main path).
 *    Readers: `LoadRouteChr @0x82b2c` / `LoadFace @0x82e6c` /
 *    `LoadCharSpr @0x502f8` via `GetCostume @0x9110c` (no port loader yet
 *    — named gap, profile-costume-build.md §1.5).
 *  - Touch (`onReleasedComponent @0x5d508`, `sub #3 @0x5d510`, `cmp #0x1f
 *    @0x5d524`, PC+8 table base @0x5d530, DEFAULT @0x5d5f0): 3 back (3,16)
 *    @0x5d5b0 SFX 0x652 @0x5d5d4; 4/5/6 menu tabs -> DEFAULT (inert);
 *    7..11 set select @0x5d680 SFX 0x656 @0x5d7b8/@0x5d7c0; 12 -> (2,18)
 *    @0x5d7c8 SFX 0x656 @0x5d7e8/@0x5d7ec; 13 default @0x5d810 SFX 0x652
 *    @0x5d874/@0x5d878; 14..31 badges -> DEFAULT (display-only); 32 equip
 *    @0x5d898 (-> CPL_ChangeCostume @0x5d190) SFX 0x652 @0x5d8b0; 33 hfb ->
 *    DEFAULT; 34 close (4,2) @0x5d628 SFX 0x652 @0x5d660. Whole-table slot
 *    sweep re-verified (every comp 3..34 target pinned).
 *  - Badges 14..31 (`set_on01..18`, art 118): 6 rows x 3 (y = -68,-43,-18,
 *    7,32,58; x = -45,-31,-17). Lit mapping = layout FOLD (badge arms
 *    undecoded): (slot 0, *) always lit (default definitionally owned);
 *    (slots 1..5, pair b) = have(char,slot-1,2b) || have(char,slot-1,2b+1).
 *
 *  Component GEOMETRY is the scene-18 blob cell table (record df1882_0,
 *  UISCENE_BLOB_ROP4, `at` = byte offset inside the record, re-walked and
 *  re-pinned by tests/rop4-costume-wired.test.js) resolved at the LIVE
 *  display size the caller passes: X = baseX + dx + trunc(wp*W/100),
 *  Y = baseY + dy + trunc(hp*H/100). Never a baked pair. Note comp 26
 *  (`set_on13`) ships a ZERO state cell (nf 1, {0,0,0,0} — carried as-is).
 *
 *  FAIL CLOSED BY NAME: set buttons (art 117), badges (118), equip (119),
 *  default (120), tabs (123..125), header (128), back (50), close (2),
 *  chrome (91/92/3/54/165/172) ride the unreversed UI-auto namespace
 *  (uiart.md §5 — UNRESOLVABLE, staged none). This module names each and
 *  paints NOTHING for it — no restaging (another job owns staging), no
 *  invented pixels. `paintRoP4CostumePage` is the keyword-detail precedent:
 *  a zero-pixel canvas + the named count.
 */

import { touchInRegion4, UISCENE_BLOB_ROP4 } from './controls.js';
import {
  getRoP4HaveCostume,
  roP4CostumeSlotOwned,
  roP4CostumeSlotParts,
  ROP4_COSTUME_CHAR_COUNT,
  ROP4_COSTUME_EQUIP_BYTES,
  ROP4_COSTUME_HAVE_BYTES,
  ROP4_COSTUME_HAVE_PART_SLOTS,
  ROP4_COSTUME_PART_COUNT,
  ROP4_COSTUME_SLOT_COUNT,
} from '../../game/rop4/costume4.js';

/** CostumePageList is frame id 17 (CreateFrame sub 17 @0x97ff8 -> @0x984bc);
 *  primary (2,17), opened from CharMenu comp 8 @0x50848 via ClosePage. */
export const ROP4_COSTUME_FRAME = Object.freeze({
  verb: 2, frame: 17, primary: [2, 17], cls: 'CostumePageList', uiScene: '18_COSTUME02',
  ctor: '0x5e100', alloc: 0x75c,
  openVia: 'CharMenu (2,4) comp 8 @0x50848 -> ClosePage @0x4fd64 -> ChangeFrame(2,17)',
});

/** Served CSV-12 row count (df1594_0 exact-EOF 54 rows = 9x6). */
export const ROP4_COSTUME_CATALOG_ROWS = 54;

/** Set buttons comps 7..11 -> setIdx 0..4 -> slots 1..5 (SFX 0x656 = 1622). */
export const ROP4_COSTUME_SET_BUTTONS = Object.freeze([7, 8, 9, 10, 11].map((comp) => Object.freeze({
  comp,
  setIdx: comp - 7, // `sub r1,r1,#7 @0x5d680`
  slot: comp - 6, // slots 1..5
  arm: 0x5d680,
  sfx: 1622, // 0x656: `mov r1,#0x650 @0x5d7b8; add r1,#6 @0x5d7c0`
})));

/** Comp 12 (set06): NOT a select — pushes frame (2,18), SFX 0x656. */
export const ROP4_COSTUME_SET06 = Object.freeze({
  comp: 12, verb: 2, sub: 18,
  via: 'ChangeFrame(2,18) @0x5d7c8/@0x5d7cc/@0x5d7d0 (mov r1,#0x12; mov r0,#2; bl @0x97bc8)',
  sfx: 1622, // 0x656 @0x5d7e8/@0x5d7ec
  landing: 'placeholder',
  absentInPort: 'frame (2,18) — no port module (reached only from CostumePageList comp 12 @0x5d7c8); the nav record carries the native transition, paint fails closed by name',
});

/** Comp 13 (default): zeroes the selection cells, SFX 0x652 = 1618. */
export const ROP4_COSTUME_DEFAULT = Object.freeze({
  comp: 13, slot: 0,
  via: 'default arm @0x5d810: strb r6=0,[r0,#0x758/#0x757/#0x756] @0x5d814-@0x5d81c',
  sfx: 1618, // 0x652 @0x5d874/@0x5d878
});

/** Back comp 3 -> (3,16) CostumePageBase; close comp 34 -> (4,2) TopState. */
export const ROP4_COSTUME_BACK = Object.freeze({
  comp: 3, verb: 3, sub: 16, screen: 'CostumePageBase',
  via: 'ChangeFrame(3,16) @0x5d5b0/@0x5d5b4 (mov r1,#0x10; mov r0,#3)',
  sfx: 1618, // 0x652 @0x5d5d4
});
export const ROP4_COSTUME_CLOSE = Object.freeze({
  comp: 34, verb: 4, sub: 2, screen: 'TopState',
  via: 'ChangeFrame(4,2) @0x5d63c/@0x5d640 (mov r0,#4; mov r1,#2)',
  sfx: 1618, // 0x652 @0x5d660
});

/** Equip comp 32 (changed): CPL_ChangeCostume + SFX 0x652 = 1618. */
export const ROP4_COSTUME_EQUIP = Object.freeze({
  comp: 32,
  via: 'bl CPL_ChangeCostume @0x5d190 @0x5d898 (4 part writes @0x5d1e8-@0x5d28c + mission-6 gate paths)',
  sfx: 1618, // 0x652 @0x5d8b0/@0x5d8b4
});

/** Fail-closed registry (UI-auto namespace UNRESOLVABLE — same rule). */
const COSTUME_ART_REASON
  = 'wire art UNRESOLVABLE in the UI-auto namespace tag_GbmData_for_UI (uiart.md §5) — records unstaged; no invented pixels, no restaging (staging is another job\'s)';

function fail(msg) {
  throw new Error(`rop4 costume: ${msg}`);
}

/** `liveSize` guard: the halves are DEVICE-DERIVED, read fresh per paint. */
function requireDisplay(w, h) {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) {
    throw new Error('rop4 costume: live display {w,h} required — DEVICE-DERIVED halves, never baked');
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
 * Scene-18 (18_COSTUME02) blob cell table — record df1882_0 (manifest index
 * 980, UISCENE_BLOB_ROP4), byte offsets 15937..16915, 41 components (indices
 * 0..40). CONSTANT-RAM values re-walked byte-exact from the record and
 * re-pinned by tests/rop4-costume-wired.test.js; `frame` is the single
 * 8-byte state cell (dx, dy, w, h) where the blob ships one (nf 1).
 */
export const COSTUME_SCENE18_BLOBS = Object.freeze({
  record: UISCENE_BLOB_ROP4.record,
  recordIndex: UISCENE_BLOB_ROP4.recordIndex,
  range: Object.freeze([15937, 16915]),
  comps: Object.freeze([
    Object.freeze({ comp: 0, at: 15953, label: '01_m_bg', x: 0, y: 0, wp: 0, hp: 0, art: 54, frame: null, role: 'bg' }),
    Object.freeze({ comp: 1, at: 15972, label: '05_time_bg', x: -131, y: -119, wp: 50, hp: 50, art: 91, frame: null, role: 'chrome' }),
    Object.freeze({ comp: 2, at: 15994, label: '05_time_chain', x: -171, y: -245, wp: 50, hp: 50, art: 92, frame: null, role: 'chrome' }),
    Object.freeze({ comp: 3, at: 16019, label: '04_c_back', x: 92, y: 93, wp: 50, hp: 50, art: 50, frame: { dx: 1, dy: -1, w: 50, h: 24 }, role: 'back' }),
    Object.freeze({ comp: 4, at: 16048, label: 'menu_slot', x: -158, y: -109, wp: 50, hp: 50, art: 123, frame: { dx: 0, dy: 0, w: 47, h: 42 }, role: 'tab-inert' }),
    Object.freeze({ comp: 5, at: 16077, label: 'menu_key', x: -158, y: -63, wp: 50, hp: 50, art: 124, frame: { dx: 0, dy: 0, w: 46, h: 40 }, role: 'tab-inert' }),
    Object.freeze({ comp: 6, at: 16105, label: 'menu_costu', x: -158, y: -20, wp: 50, hp: 50, art: 125, frame: { dx: 0, dy: 0, w: 46, h: 39 }, role: 'tab-inert' }),
    Object.freeze({ comp: 7, at: 16135, label: 'set01', x: -108, y: -76, wp: 50, hp: 50, art: 117, frame: { dx: 0, dy: 0, w: 107, h: 23 }, role: 'set' }),
    Object.freeze({ comp: 8, at: 16160, label: 'set02', x: -108, y: -51, wp: 50, hp: 50, art: 117, frame: { dx: 1, dy: 0, w: 106, h: 23 }, role: 'set' }),
    Object.freeze({ comp: 9, at: 16185, label: 'set03', x: -108, y: -26, wp: 50, hp: 50, art: 117, frame: { dx: 0, dy: 0, w: 107, h: 23 }, role: 'set' }),
    Object.freeze({ comp: 10, at: 16210, label: 'set04', x: -108, y: -1, wp: 50, hp: 50, art: 117, frame: { dx: 0, dy: 0, w: 107, h: 23 }, role: 'set' }),
    Object.freeze({ comp: 11, at: 16235, label: 'set05', x: -108, y: 24, wp: 50, hp: 50, art: 117, frame: { dx: 1, dy: 0, w: 106, h: 23 }, role: 'set' }),
    Object.freeze({ comp: 12, at: 16260, label: 'set06', x: -108, y: 50, wp: 50, hp: 50, art: 117, frame: { dx: 0, dy: 0, w: 107, h: 23 }, role: 'set06-nav' }),
    Object.freeze({ comp: 13, at: 16285, label: 'default', x: -99, y: 78, wp: 50, hp: 50, art: 120, frame: { dx: 0, dy: 0, w: 82, h: 35 }, role: 'default' }),
    Object.freeze({ comp: 14, at: 16312, label: 'set_on01', x: -45, y: -68, wp: 50, hp: 50, art: 118, frame: null, role: 'badge' }),
    Object.freeze({ comp: 15, at: 16332, label: 'set_on02', x: -31, y: -68, wp: 50, hp: 50, art: 118, frame: null, role: 'badge' }),
    Object.freeze({ comp: 16, at: 16352, label: 'set_on03', x: -17, y: -68, wp: 50, hp: 50, art: 118, frame: null, role: 'badge' }),
    Object.freeze({ comp: 17, at: 16372, label: 'set_on04', x: -45, y: -43, wp: 50, hp: 50, art: 118, frame: null, role: 'badge' }),
    Object.freeze({ comp: 18, at: 16392, label: 'set_on05', x: -31, y: -43, wp: 50, hp: 50, art: 118, frame: null, role: 'badge' }),
    Object.freeze({ comp: 19, at: 16412, label: 'set_on06', x: -17, y: -43, wp: 50, hp: 50, art: 118, frame: null, role: 'badge' }),
    Object.freeze({ comp: 20, at: 16432, label: 'set_on07', x: -45, y: -18, wp: 50, hp: 50, art: 118, frame: null, role: 'badge' }),
    Object.freeze({ comp: 21, at: 16452, label: 'set_on08', x: -31, y: -18, wp: 50, hp: 50, art: 118, frame: null, role: 'badge' }),
    Object.freeze({ comp: 22, at: 16472, label: 'set_on09', x: -17, y: -18, wp: 50, hp: 50, art: 118, frame: null, role: 'badge' }),
    Object.freeze({ comp: 23, at: 16492, label: 'set_on10', x: -45, y: 7, wp: 50, hp: 50, art: 118, frame: null, role: 'badge' }),
    Object.freeze({ comp: 24, at: 16512, label: 'set_on11', x: -31, y: 7, wp: 50, hp: 50, art: 118, frame: null, role: 'badge' }),
    Object.freeze({ comp: 25, at: 16532, label: 'set_on12', x: -17, y: 7, wp: 50, hp: 50, art: 118, frame: null, role: 'badge' }),
    Object.freeze({ comp: 26, at: 16552, label: 'set_on13', x: -45, y: 32, wp: 50, hp: 50, art: 118, frame: { dx: 0, dy: 0, w: 0, h: 0 }, role: 'badge' }),
    Object.freeze({ comp: 27, at: 16580, label: 'set_on14', x: -31, y: 32, wp: 50, hp: 50, art: 118, frame: null, role: 'badge' }),
    Object.freeze({ comp: 28, at: 16600, label: 'set_on15', x: -17, y: 32, wp: 50, hp: 50, art: 118, frame: null, role: 'badge' }),
    Object.freeze({ comp: 29, at: 16620, label: 'set_on16', x: -45, y: 58, wp: 50, hp: 50, art: 118, frame: null, role: 'badge' }),
    Object.freeze({ comp: 30, at: 16640, label: 'set_on17', x: -31, y: 58, wp: 50, hp: 50, art: 118, frame: null, role: 'badge' }),
    Object.freeze({ comp: 31, at: 16660, label: 'set_on18', x: -17, y: 58, wp: 50, hp: 50, art: 118, frame: null, role: 'badge' }),
    Object.freeze({ comp: 32, at: 16680, label: 'changed', x: 96, y: 51, wp: 50, hp: 50, art: 119, frame: { dx: -8, dy: -6, w: 49, h: 44 }, role: 'equip' }),
    Object.freeze({ comp: 33, at: 16707, label: 'hfb', x: -45, y: -86, wp: 50, hp: 50, art: 128, frame: null, role: 'chrome' }),
    Object.freeze({ comp: 34, at: 16722, label: '00_c_close', x: 118, y: -117, wp: 50, hp: 50, art: 2, frame: { dx: -7, dy: -3, w: 31, h: 32 }, role: 'close' }),
    Object.freeze({ comp: 35, at: 16752, label: '03_i_btn_next', x: 0, y: 0, wp: 0, hp: 0, art: 54, frame: null, role: 'bg' }),
    Object.freeze({ comp: 36, at: 16777, label: '03_i_btn_pre', x: 0, y: 0, wp: 0, hp: 0, art: 54, frame: null, role: 'bg' }),
    Object.freeze({ comp: 37, at: 16801, label: 'menu_episode', x: -158, y: 23, wp: 50, hp: 50, art: 165, frame: { dx: 0, dy: 0, w: 44, h: 40 }, role: 'tab-inert' }),
    Object.freeze({ comp: 38, at: 16833, label: '00_c_popb', x: -83, y: -55, wp: 50, hp: 50, art: 3, frame: null, role: 'chrome' }),
    Object.freeze({ comp: 39, at: 16854, label: '00_c_popclos', x: 64, y: -47, wp: 50, hp: 50, art: 2, frame: { dx: -5, dy: -6, w: 26, h: 27 }, role: 'chrome' }),
    Object.freeze({ comp: 40, at: 16886, label: 'menu_gift', x: -158, y: 67, wp: 50, hp: 50, art: 172, frame: { dx: 0, dy: 0, w: 46, h: 43 }, role: 'tab-inert' }),
  ]),
});

function checkChar(charIndex) {
  if (!Number.isInteger(charIndex) || charIndex < 0 || charIndex >= ROP4_COSTUME_CHAR_COUNT) {
    fail(`charIndex ${String(charIndex)} outside 0..${ROP4_COSTUME_CHAR_COUNT - 1} (CM_GetCharIndex @0x4fb40 over the 9-char roster)`);
  }
  return charIndex;
}

function checkBanks(haveBank, equipBank) {
  if (!Array.isArray(haveBank) || haveBank.length !== ROP4_COSTUME_HAVE_BYTES) {
    fail(`need the 35-byte gd+0x1802 have record (mov r2,#0x23 @0x8d014/@0x8e77c), got ${Array.isArray(haveBank) ? haveBank.length : typeof haveBank}`);
  }
  if (!Array.isArray(equipBank) || equipBank.length !== ROP4_COSTUME_EQUIP_BYTES) {
    fail(`need the 36-byte gd+0x2c equip bank (9x4 u8 @0x91020), got ${Array.isArray(equipBank) ? equipBank.length : typeof equipBank}`);
  }
  for (const v of [...haveBank, ...equipBank]) {
    if (!Number.isInteger(v) || v < 0 || v > 255) fail('costume banks must be u8');
  }
}

function requireTables(tables) {
  if (!tables || !Array.isArray(tables.costumes) || tables.costumes.length !== ROP4_COSTUME_CATALOG_ROWS) {
    fail(`need the served ${ROP4_COSTUME_CATALOG_ROWS}-row costumes catalog (CSV 12 df1594_0 via content.json: 9x6 slots), got ${Array.isArray(tables?.costumes) ? tables.costumes.length : typeof tables?.costumes}`);
  }
  return tables;
}

/**
 * The COSTUME page at the LIVE display size. `haveBank` = the 35-byte
 * gd+0x1802 have record (READER input for rows/badges); `equipBank` = the
 * 36-byte gd+0x2c equip bank (READER input for the equipped markers);
 * `charIndex` = the CharMenu selection; `tables` = served CSV 12 rows;
 * `selected` = selected slot 0..5 or null (host cursor).
 */
export function buildRoP4CostumePage({ w, h, charIndex, haveBank, equipBank, tables, selected = null } = {}) {
  const display = requireDisplay(w, h);
  checkChar(charIndex);
  checkBanks(haveBank, equipBank);
  requireTables(tables);
  if (selected !== null && (!Number.isInteger(selected) || selected < 0 || selected >= ROP4_COSTUME_SLOT_COUNT)) {
    fail(`selected ${String(selected)} outside CSV-12 slots 0..${ROP4_COSTUME_SLOT_COUNT - 1}`);
  }
  const { costumes } = tables;
  const rowsFor = (slot) => costumes.find((r) => r.char === charIndex && r.slot === slot) ?? null;

  const byComp = Object.fromEntries(COSTUME_SCENE18_BLOBS.comps.map((c) => [c.comp, c]));
  const comps = COSTUME_SCENE18_BLOBS.comps.map((c) => {
    const pos = blobPos(c, display);
    return Object.freeze({
      comp: c.comp,
      label: c.label,
      role: c.role,
      blobRecord: COSTUME_SCENE18_BLOBS.record,
      blobAt: c.at,
      art: c.art,
      anchored: c.wp !== 0 || c.hp !== 0,
      x: pos.x,
      y: pos.y,
      rect: c.frame === null ? null : blobRect(c, display),
      artFailClosed: `${c.label}: ${COSTUME_ART_REASON}`,
    });
  });

  const equipped = [0, 1, 2, 3].map((p) => equipBank[charIndex * ROP4_COSTUME_PART_COUNT + p]);
  const rows = [];
  for (let slot = 0; slot < ROP4_COSTUME_SLOT_COUNT; slot += 1) {
    const row = rowsFor(slot);
    const setIdx = slot === 0 ? null : slot - 1;
    // Slots 1..5 ride buttons comps 7..11 (comp = slot+6); slot 0 rides comp 13 (default).
    const comp = slot === 0 ? ROP4_COSTUME_DEFAULT.comp : slot + 6;
    const c = byComp[comp];
    const partBits = setIdx === null
      ? null
      : Object.freeze(Array.from(
        { length: ROP4_COSTUME_HAVE_PART_SLOTS },
        (_, p) => getRoP4HaveCostume(haveBank, charIndex, setIdx, p),
      ));
    const parts = roP4CostumeSlotParts(slot);
    rows.push(Object.freeze({
      slot,
      setIdx,
      comp,
      label: c.label,
      blobAt: c.at,
      rect: blobRect(c, display),
      setName: row ? row.setName : null,
      body: row ? row.body : null,
      accessory: row ? row.accessory : null,
      head: row ? row.head : null,
      rowFailClosed: row ? null : `CSV 12 row (char ${charIndex}, slot ${slot}) missing from the served ${ROP4_COSTUME_CATALOG_ROWS}-row table (df1594_0) — the port fails closed by name`,
      partBits, // exact have-bits from the bank (READER), null for slot 0 (no bits)
      owned: setIdx === null ? true : roP4CostumeSlotOwned(haveBank, charIndex, slot), // all-6 rollup FOLD
      parts: Object.freeze([...parts]), // equip bytes this slot writes (slot-0 zeros DECODED, uniform-slot FOLD)
      equipped: parts.every((v, i) => v === equipped[i]),
      selected: selected === slot,
      artFailClosed: `${c.label} (art ${c.art}, ${setIdx === null || roP4CostumeSlotOwned(haveBank, charIndex, slot) ? 'owned' : 'locked'}): ${COSTUME_ART_REASON}`,
    }));
  }

  // Badges 14..31: 6 slots x 3 (slot-major rows). Lit = layout FOLD (arms undecoded).
  const badges = [];
  for (let i = 0; i < 18; i += 1) {
    const comp = 14 + i;
    const c = byComp[comp];
    const slot = Math.trunc(i / 3);
    const pair = i % 3;
    const lit = slot === 0
      ? true // default definitionally owned (no have-bits, no have-check on the default arm)
      : (getRoP4HaveCostume(haveBank, charIndex, slot - 1, pair * 2) === 1
        || getRoP4HaveCostume(haveBank, charIndex, slot - 1, pair * 2 + 1) === 1);
    const pos = blobPos(c, display);
    badges.push(Object.freeze({
      badge: i, comp, label: c.label, blobAt: c.at, x: pos.x, y: pos.y,
      rect: c.frame === null ? null : blobRect(c, display),
      slot, pair,
      lit,
      litFold: 'badge lit mapping UNDECODED (badge arms unread) — layout fold: slot-major rows x part-bit pairs; remap when decoded',
      artFailClosed: `${c.label} (art 118): ${COSTUME_ART_REASON}`,
    }));
  }

  const sets = ROP4_COSTUME_SET_BUTTONS.map((t) => Object.freeze({
    ...t,
    label: byComp[t.comp].label,
    rect: blobRect(byComp[t.comp], display),
    artFailClosed: `${byComp[t.comp].label}: ${COSTUME_ART_REASON}`,
  }));
  const set06 = Object.freeze({
    ...ROP4_COSTUME_SET06,
    label: byComp[12].label,
    rect: blobRect(byComp[12], display),
    artFailClosed: `${byComp[12].label}: ${COSTUME_ART_REASON}`,
  });
  const def = Object.freeze({
    ...ROP4_COSTUME_DEFAULT,
    label: byComp[13].label,
    rect: blobRect(byComp[13], display),
    artFailClosed: `${byComp[13].label}: ${COSTUME_ART_REASON}`,
  });
  const equip = Object.freeze({
    ...ROP4_COSTUME_EQUIP,
    label: byComp[32].label,
    rect: blobRect(byComp[32], display),
    selected,
    parts: selected === null ? null : Object.freeze([...roP4CostumeSlotParts(selected)]),
    artFailClosed: `${byComp[32].label}: ${COSTUME_ART_REASON}`,
  });
  const back = Object.freeze({
    ...ROP4_COSTUME_BACK,
    label: byComp[3].label,
    rect: blobRect(byComp[3], display),
    artFailClosed: `${byComp[3].label}: ${COSTUME_ART_REASON}`,
  });
  const close = Object.freeze({
    ...ROP4_COSTUME_CLOSE,
    label: byComp[34].label,
    rect: blobRect(byComp[34], display),
    artFailClosed: `${byComp[34].label}: ${COSTUME_ART_REASON}`,
  });

  return Object.freeze({
    kind: 'rop4-costume',
    frame: 'costume',
    ...ROP4_COSTUME_FRAME,
    display: Object.freeze({ w: display.w, h: display.h, live: 'read per paint — never baked' }),
    charIndex,
    equippedParts: Object.freeze([...equipped]), // gd+0x2c slice — derived from the bank at THIS call
    haveBytes: [...haveBank],
    equipBytes: [...equipBank],
    selected,
    rows: Object.freeze(rows),
    badges: Object.freeze(badges),
    sets: Object.freeze(sets),
    set06,
    defaultSel: def,
    equip,
    back,
    close,
    comps: Object.freeze(comps),
    prerender: Object.freeze({ fill: 0xff000000, addr: 'SetColor(0xff000000) FillRect — OPAQUE black over the live display (the @0x5d130 fill idiom)' }),
    chromeFailClosed: Object.freeze([0, 1, 2, 33, 35, 36, 38, 39].map((comp) => Object.freeze({
      comp,
      label: byComp[comp].label,
      rect: byComp[comp].frame === null ? null : blobRect(byComp[comp], display),
      art: byComp[comp].art,
      reason: COSTUME_ART_REASON,
    }))),
  });
}

/**
 * Paint the COSTUME page: NOTHING is staged on it (all scene-18 art is
 * UI-auto) — a zero-pixel canvas, every surface named by the plan. The ctx
 * seam mirrors the keyword-detail painter.
 */
export function paintRoP4CostumePage(ctx, plan) {
  if (!plan || plan.kind !== 'rop4-costume' || plan.cls !== 'CostumePageList') fail('paint requires a buildRoP4CostumePage plan');
  if (!ctx || typeof ctx.putImageData !== 'function') {
    fail('paint requires a 2D context with putImageData (ctx seam)');
  }
  const named = plan.comps.length + plan.chromeFailClosed.length;
  return Object.freeze({ paintedPixels: 0, failClosedByCount: named });
}

/**
 * Inclusive-AABB comp hit over the live costume page plan
 * (`Touch_IsInRegion @0x97e24`). In-window but armless comps (4/5/6 menu
 * tabs, 14..31 badges, 33 hfb — slots -> DEFAULT @0x5d5f0; out-of-window
 * 37/40 tabs likewise) report `noop`.
 */
export function hitRoP4Costume(plan, x, y) {
  for (const t of plan.sets) {
    if (touchInRegion4(x, y, t.rect.x, t.rect.y, t.rect.w, t.rect.h)) return Object.freeze({ kind: 'set', comp: t.comp, setIdx: t.setIdx, slot: t.slot });
  }
  if (touchInRegion4(x, y, plan.set06.rect.x, plan.set06.rect.y, plan.set06.rect.w, plan.set06.rect.h)) {
    return Object.freeze({ kind: 'set06', comp: plan.set06.comp });
  }
  if (touchInRegion4(x, y, plan.defaultSel.rect.x, plan.defaultSel.rect.y, plan.defaultSel.rect.w, plan.defaultSel.rect.h)) {
    return Object.freeze({ kind: 'default', comp: plan.defaultSel.comp });
  }
  if (touchInRegion4(x, y, plan.equip.rect.x, plan.equip.rect.y, plan.equip.rect.w, plan.equip.rect.h)) {
    return Object.freeze({ kind: 'equip', comp: plan.equip.comp });
  }
  if (touchInRegion4(x, y, plan.back.rect.x, plan.back.rect.y, plan.back.rect.w, plan.back.rect.h)) {
    return Object.freeze({ kind: 'back', comp: plan.back.comp });
  }
  if (touchInRegion4(x, y, plan.close.rect.x, plan.close.rect.y, plan.close.rect.w, plan.close.rect.h)) {
    return Object.freeze({ kind: 'close', comp: plan.close.comp });
  }
  // framed no-op comps -> DEFAULT @0x5d5f0 (badges are frameless but for comp 26's zero cell)
  for (const comp of [4, 5, 6, 26, 33, 37, 40]) {
    const c = plan.comps.find((k) => k.comp === comp);
    if (c?.rect && touchInRegion4(x, y, c.rect.x, c.rect.y, c.rect.w, c.rect.h)) {
      return Object.freeze({ kind: 'noop', comp });
    }
  }
  return null;
}
