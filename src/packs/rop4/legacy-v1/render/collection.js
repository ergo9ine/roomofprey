/** RoP4 (game pack 4) COLLECTION HUB model — pure data, no DOM, no VM import.
 *
 *  The gallery is `ColEnd` frame 8 (8_COLLEC_END). Its tabs are servable only
 *  through the runtime `+0 cat` byte — NOT the catalog's `category` column:
 *
 *  - Writer: `CSVData::Set_Ending @0x4ea78` builds one 0x18-byte runtime row
 *    per ending (`smulbb count,0x18 @0x4eab8`) and stores catalog byte 0 at
 *    row+0 (`strb [row+r5] @0x4eafc`, r5 stepping 0x18 per row @0x4ec3c) and
 *    catalog byte 1 at row+1 (`strb [row+1] @0x4eb10`). Served
 *    `public/assets4/content.json` exposes byte 0 as `type` and byte 1 as
 *    `category` (`src/resources/rop4/catalogs4.js` layout 6 `b b t t t t s`).
 *  - Readers: `ColEnd::CE_GetAttainmentCnt @0xd31bc` loops the 40 rows with
 *    stride 0x18 (`add r7,0x18`) and filters on the +0 byte only —
 *    mode 0 keeps `+0 == 0` (`ldrsb/cmp #0 @0xd33bc`), mode 1 keeps `== 1`
 *    (`cmp #1 @0xd347c`), mode 2 keeps `{2,3}` (`sub #2/cmp #1/bls @0xd3308`),
 *    mode 3 is unfiltered (`@0xd320c`). The +1 byte is never consulted.
 *  - Tab index == filter mode: `ReturnFrameLoad @0xd3da0` and
 *    `CE_TabInit @0xd4228` pass `CE_GetTabIndex` straight into
 *    `CE_GetAttainmentCnt` (`bl @0xd31bc` at `@0xd3e54` / `@0xd4284`).
 *    `CE_TabInit` maps press-button 9 -> tab 3, 10 -> 0, 11 -> 1, 12 -> 2
 *    (`sub #9` dispatch `@0xd4228`; arms `@0xd4314/@0xd42fc/@0xd42e4/@0xd4250`);
 *    scene 8_COLLEC_END (df1882_0) orders those buttons as
 *    `04_c_tep_all, 04_c_tep_e01, 04_c_tep_e02, 04_c_tep_e03`, so
 *    tep_all -> tab 3 (all 40), e01 -> tab 0 (cat0 deaths, 32),
 *    e02 -> tab 1 (cat1 clears, 4: ids 6,18,25,35),
 *    e03 -> tab 2 (cat{2,3} special+episodes, 4: ids 36,37,38,39).
 *    Display captions for these tabs are baked into image art (no strings in
 *    df1882_0); only the ASCII component names above are committed data.
 *
 *  Unlock bank: `GameData::SetSwitchEnd @0x92f7c` writes value 1 through
 *  `Set2BitSwitch(gd+0x100,id) @0x8fe70` (byte `id>>2`, shift `(3-(id&3))*2`,
 *  MSB-first); the native record is 11 bytes (`FS_SaveCommonDGameData`
 *  `len 0xB gd+0x100 -> Common+0x01 @0x8e2c4`; cleared `@0x938c8`).
 *  Read-back is `GetSwitchEnd @0x90458`; cond 5 `@0x8bc88` is true iff > 0.
 *  All-40 loop `@0x93000` stamps mission switch 22 (`@0x92a48`); id 36 with
 *  value 1 also stamps byte 1 at `gd+0x192E` (bank-external, host-supplied).
 *
  *  Locked display (no invented placeholder): gallery cells are imageless
 *  sprite buttons (`04_c_end01..12`, 12 per page — `mul r5,0xc` in
 *  `CE_PageSet @0xd3114` / `CE_PageComponentSet @0xd2eb0`); the per-cell
 *  lock bit (`GetSwitchEnd @0x90458`, locked arm `@0xd3038`) selects which
 *  sprite/show call runs — no title string is ever painted on a cell.
 *  Series parity: RoP3 paints the title text op ONLY when unlocked
 *  (`describeEndingGalleryDraw`, src/render/rop3/collection.js). The detail
 *  screen (`CollectDetail::PD_SetInfo @0x5397c`) has its own locked branch
 *  (gated read near `@0x53620` -> `@0x53f80` region) whose exact locked copy
 *  is UNRESOLVED from disasm, so this model withholds locked strings as
 *  null instead of fabricating one (e.g. no fake "???").
 *
 *  CELL ART + SEEN WRITE WIRED (gallery job, 2026-09-19): `roP4EndCellDisplay`
 *  mirrors the `CE_PageComponentSet @0xd2eb0` value->state map (1 -> 1, 2 -> 0,
 *  0/3 -> 4) decided by the READER alone, and `setRoP4EndSwitch` mirrors
 *  `SetSwitchEnd @0x92f7c` (guard @0x92f84, `Set2BitSwitch @0x8fe70` arithmetic)
 *  so the cell tap can write the seen value 2 exactly like `@0xd4c8c`. The
 *  page itself paints in `src/render/rop4/gallery.js`, touched in
 *  `src/ui/rop4/gallery.js`; this model stays read-mostly — the bank write is
 *  the ONE sanctioned mutation.
 *
 *  ACHIEVEMENT BAR WIRED: the native `ColEnd` wrapper @0xd3bac BLs
 *  `CE_DrawAchievement @0xd3600` @0xd3be8 per-frame (draw state 2): frame chrome,
 *  THEN the bar, THEN the 12 cells. The bar reads cells [+0x88] (attainment) /
 *  [+0x9a] (tab total) — exactly the outputs of `CE_GetAttainmentCnt @0xd31bc`
 *  (40-row stride-0x18 loop `cmp #0x28 @0xd327c`, per-member `GetSwitchEnd @0x90458`
 *  `tst r0,#0xff` arms) called from ReturnFrameLoad @0xd3e54 / CE_TabInit @0xd4284.
 *  This model already computes the same pair per tab, so every tab carries its
 *  `achievement` plan (plus the model-level tep_all view) via achievement.js
 *  `planAchievementBarForFrame`, anchored on the scene-8 component-8 blob cell.
 */

import { planAchievementBarForFrame } from './achievement.js';

export const ROP4_ENDING_MAX_ID = 39; // writer guard `cmp #0x270000 @0x92f84`
export const ROP4_ENDING_TOTAL = 40; // all-40 loop bound `cmp != 0x28 @0x93000`
export const ROP4_ENDING_BANK_BYTES = 11; // native record `len 0xB @0x8e2c4`
export const ROP4_GALLERY_CELLS_PER_PAGE = 12; // `mul ..,0xc @0xd3178/@0xd2ef4`

/** Tab-content source: the served `type` field (catalog byte 0 == runtime +0).
 *  The served `category` field (catalog byte 1 == runtime +1) NEVER tabs. */
export const ROP4_TAB_SOURCE = 'type';

/** Gallery tabs in native tab-index order. `cats` are runtime +0 values. */
export const ROP4_GALLERY_TABS = Object.freeze([
  Object.freeze({ index: 0, id: 'e01', cats: Object.freeze([0]), total: 32 }),
  Object.freeze({ index: 1, id: 'e02', cats: Object.freeze([1]), total: 4 }),
  Object.freeze({ index: 2, id: 'e03', cats: Object.freeze([2, 3]), total: 4 }),
  Object.freeze({ index: 3, id: 'tep_all', cats: Object.freeze([0, 1, 2, 3]), total: 40 }),
]);

function fail(msg) {
  throw new Error(`rop4 collection: ${msg}`);
}

/** 2-bit MSB read of the ending bank (`Get2BitSwitch @0x8fe70`). No VM import. */
export function getRoP4EndSwitch(bank, id) {
  if (!Number.isInteger(id) || id < 0 || id > ROP4_ENDING_MAX_ID) {
    fail(`ending id ${id} outside 0..${ROP4_ENDING_MAX_ID} (guard @0x92f84)`);
  }
  const byte = bank[id >> 2];
  if (!Number.isInteger(byte) || byte < 0 || byte > 255) fail(`bank byte ${id >> 2} is not a u8`);
  return (byte >> ((3 - (id & 3)) * 2)) & 3;
}

/**
 * Per-cell art state per `CE_PageComponentSet @0xd2eb0`, decided ONLY by the
 * READER `GetSwitchEnd @0x90458` (effect vs state by the reader):
 * value 1 -> comp state 1 (`cmp #1 @0xd2f9c`), value 2 -> state 0
 * (`cmp 0x2000000 @0xd2f28` -> @0xd3038), values 0/3 -> state 4
 * (r2=#4 prepared `@0xd2f34`, applied `@0xd2f40`).
 */
export const ROP4_END_CELL_ART_STATE = Object.freeze({ 0: 4, 1: 1, 2: 0, 3: 4 });

/**
 * Pure per-cell display of the ending bank — the port mirror of
 * `CE_PageComponentSet @0xd2eb0`: membership iff value != 0
 * (`tst r0,#0xff @0xd3244`, the filtered list `[this,#0x80]` source) plus the
 * 1/0/4 art state above. No title, no placeholder: locked cells are HIDDEN
 * sprites (`cmn #1 @0xd2e64` in `CE_MovePage @0xd2dc8`).
 */
export function roP4EndCellDisplay(bank, id) {
  const bytes = checkBank(bank);
  const value = getRoP4EndSwitch(bytes, id);
  return Object.freeze({
    id,
    value,
    member: value !== 0, // list membership iff != 0 (@0xd3244)
    state: ROP4_END_CELL_ART_STATE[value], // 1/0/4 map (@0xd2f9c/@0xd2f28/@0xd2f40)
    display: value === 0 ? 'unseen' : value === 1 ? 'new' : value === 2 ? 'seen' : 'reserved3',
  });
}

/**
 * 2-bit bank write mirroring `GameData::SetSwitchEnd @0x92f7c` (writer guard
 * `cmp #0x270000 @0x92f84` == id <= 39) through `Set2BitSwitch @0x8fe70`
 * (byte `id>>2`, shift `(3-(id&3))*2`, MSB-first). In place — gd IS the
 * bank. The gallery seen-transition calls it with value 2 on a value-1 cell
 * (`SetSwitchEnd(id,2) @0xd4c8c`, tap gate `GetSwitchEnd==1 @0xd48f4`).
 */
export function setRoP4EndSwitch(bank, id, value) {
  const bytes = checkBank(bank);
  if (!Number.isInteger(id) || id < 0 || id > ROP4_ENDING_MAX_ID) {
    fail(`ending id ${id} outside 0..${ROP4_ENDING_MAX_ID} (guard @0x92f84)`);
  }
  if (!Number.isInteger(value) || value < 0 || value > 3) {
    fail(`switch value ${value} outside 2-bit 0..3 (@0x8fe70)`);
  }
  const shift = (3 - (id & 3)) * 2;
  const prev = bytes[id >> 2];
  if (!Number.isInteger(prev) || prev < 0 || prev > 255) fail(`bank byte ${id >> 2} is not a u8`);
  const next = ((prev & ~(3 << shift)) | ((value & 3) << shift)) & 0xff;
  bytes[id >> 2] = next;
  return next;
}

/** Native tab index for a runtime +0 cat value (filter arms @0xd3398/@0xd3458/@0xd32e0). */
export function tabForCat(cat) {
  if (cat === 0) return 0;
  if (cat === 1) return 1;
  if (cat === 2 || cat === 3) return 2;
  fail(`runtime +0 cat ${cat} has no gallery arm (want 0..3)`);
  return -1;
}

function checkEndings(endings) {
  if (!Array.isArray(endings) || endings.length !== ROP4_ENDING_TOTAL) {
    fail(`need exactly ${ROP4_ENDING_TOTAL} served endings, got ${Array.isArray(endings) ? endings.length : typeof endings}`);
  }
  const seen = new Set();
  for (const row of endings) {
    if (!row || row.id === undefined || seen.has(row.id)) fail('ending ids must be 0..39 exactly once');
    seen.add(row.id);
  }
  for (let id = 0; id < ROP4_ENDING_TOTAL; id += 1) {
    if (!seen.has(id)) fail(`served endings miss id ${id}`);
  }
}

function checkBank(bank) {
  const bytes = Array.isArray(bank) ? bank : Array.from(bank ?? []);
  if (bytes.length !== ROP4_ENDING_BANK_BYTES) {
    fail(`need the ${ROP4_ENDING_BANK_BYTES}-byte native record (@0x8e2c4), got ${bytes.length}`);
  }
  return bytes;
}

/**
 * Hub model from served endings + the 11-byte unlock bank.
 * `flag192E` / `mission22` are bank-external native bytes the host supplies
 * (`strb [gd+0x192E]` on id-36 unlock; `SetMissionSwitch(22,1)` on all-40);
 * `cleared` is derived from the bank itself (same all-40 loop `@0x93000`).
 */
export function buildRoP4CollectionModel({ endings, endingBank, flag192E = null, mission22 = null } = {}) {
  checkEndings(endings);
  const bank = checkBank(endingBank);
  const byId = new Map(endings.map((row) => [row.id, row]));
  const entries = [];
  for (let id = 0; id < ROP4_ENDING_TOTAL; id += 1) {
    const row = byId.get(id);
    const cat = row[ROP4_TAB_SOURCE];
    if (!Number.isInteger(cat)) fail(`ending ${id} has no integer \`${ROP4_TAB_SOURCE}\` (tab source)`);
    const tab = tabForCat(cat); // throws on unknown cat: fail closed
    const unlocked = getRoP4EndSwitch(bank, id) > 0; // cond 5 `@0x8bc88`
    const shown = unlocked
      ? {
        showsTitle: true, title: row.title, categoryLabel: row.categoryLabel,
        dsc: row.dsc, hint: row.hint ?? null, scene: row.scene,
      }
      : {
        // Locked: cell sprite only, no title (RoP3 parity + RoP4 imageless
        // cells; exact locked sprite index UNPROVEN, locked copy UNKNOWN).
        showsTitle: false, title: null, categoryLabel: null,
        dsc: null, hint: null, scene: null,
      };
    entries.push(Object.freeze({
      id, tab, cat, unlocked,
      title: row.title, categoryLabel: row.categoryLabel,
      dsc: row.dsc, hint: row.hint ?? null, scene: row.scene,
      lockedDisplay: Object.freeze(shown),
    }));
  }
  const tabs = ROP4_GALLERY_TABS.map((spec) => {
    const members = entries.filter((e) => spec.cats.includes(e.cat)).map((e) => e.id);
    const unlocked = members.filter((id) => entries[id].unlocked).length;
    if (members.length !== spec.total) {
      fail(`tab ${spec.id} holds ${members.length} endings, native ${spec.total}`);
    }
    return Object.freeze({
      index: spec.index, id: spec.id, cats: spec.cats,
      total: members.length, unlocked,
      // CE_GetAttainmentCnt mode==tab: [frame,#0x88]=unlocked-in-tab / [frame,#0x9a]=tab
      // total; the native bar (wrapper BL @0xd3be8) reads exactly this pair.
      achievement: planAchievementBarForFrame('colend', { unlocked, total: members.length }),
      members: Object.freeze(members),
    });
  });
  const unlockedCount = entries.filter((e) => e.unlocked).length;
  const cleared = unlockedCount === ROP4_ENDING_TOTAL; // all-40 loop `@0x93000`
  return Object.freeze({
    kind: 'rop4-collection',
    tabSource: ROP4_TAB_SOURCE,
    // Model-level bar = the tep_all (unfiltered, mode 3) reading; each tab also
    // carries its own plan above.
    achievement: planAchievementBarForFrame('colend', {
      summary: Object.freeze({ total: ROP4_ENDING_TOTAL, unlocked: unlockedCount }),
    }),
    tabs,
    entries: Object.freeze(entries),
    summary: Object.freeze({
      total: ROP4_ENDING_TOTAL,
      unlocked: unlockedCount,
      locked: ROP4_ENDING_TOTAL - unlockedCount,
      cleared, // -> mission switch 22 `@0x92a48` when true
      mission22: mission22 ?? cleared,
      flag192E, // id-36 side byte: host-supplied, never derived here
    }),
  });
}
