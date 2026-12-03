/** GAME-PACK 4 (RoP4) notebook screens: keyword frame (scene 7) + inventory frame (scene 3).
 *
 * NEW module: takes decoded data in, emits screen models out, imports no VM.
 * The state contracts stay where they are committed (`inventory4.js` owns the
 * held set and the keyword bank 11/11; `controls.js` owns the control rects
 * 18/18; the UI overlay pass stays byte-verified): this module only READS
 * through injected accessors and re-exports geometry by cite. Nothing here
 * writes `game`, banks anything, or touches a pixel.
 *
 * KEYWORD FRAME (scene 7) — geometry exists, built now:
 * - 12 key cells are comps `0x11..0x1c` (labels `04_c_key01-12`), one page
 *   control comp `0x10` (`04_c_boxmore`), one close comp `0x1d`
 *   (`00_c_close`): `Keyword::onPressedComponent @0xa4850`
 *   (`sub r1,#0x10 @0xa4850`, `cmp #0xd @0xa4860`, table `@0xa486c`, 14 slots
 *   `0x10..0x1d`; scene-7 bank coherence ships exactly those 14 framed
 *   comps) with rects pinned in `controls.js` (scene 7 blob at 0x17ba).
 * - Cell count per page is therefore 12: `ROP4_KEYWORD_CELLS_PER_PAGE`.
 *   200 ids / 12 per page = 17 host pages (16 full + a tail of 8).
 *   The native page lives in the Menu/Select object at `[keywordFrame+0x7c]`
 *   (reader-decided: paint `@0xa4b48` via `@0xab750`, caller `@0xa5434`,
 *   touch arms; writers via `SetCurSel @0xab6fc`), so `page` here is a
 *   HOST-side index into catalog order, range-checked (out-of-range throws:
 *   no wrap, no clamp — fail closed).
 * - THE BANK IS 2 BITS, NOT A FLAG (`Get2BitSwitch @0x8fe70`: byte
 *   `bank[idx>>2]`, shift `2*(3-(idx&3))`, `and #3`; writer guard id <= 199
 *   `SetSwitchKeyword @0x90494`; init `memset(gd+0x10b,0,0x33) @0x938e8`).
 *   The script distinguishes only ZERO vs NONZERO (cond 7
 *   `keywordSwitchEq @0x8bcdc` takes the `@0x8be88` arm — true iff field !=
 *   0 — when u8(op1) is 1 or 2; corpus op1 is always 1, so every authored
 *   test is "known?"). Corpus op114 byte2 is 1 on all 267 sites: 1 = known
 *   is the ONLY value any script site writes. The native PAGE PAINT,
 *   however, takes four distinct arms per field (`Keyword page paint
 *   @0xa4b48`, reached from `@0xa5434` with 12 cells from comp `0x11
 *   @0xa4bac`, field via `GetSwitchKeyword @0x90474 @0xa4c44`):
 *   field 1 paints the known arm (`@0xa4c58`: Single 1 `@0xa4c6c`, then
 *   Action 1/4/5 conditioned on `[r5+0xa]/[r5+4] @0xa4c74-0xa4d74`);
 *   field 0 paints Single 1 + Action 8 (`@0xa4bc8-0xa4bf0`);
 *   field 2 paints its OWN arm (`@0xa4cd4`: Single 1 `@0xa4ce8`, then
 *   Action 0 `@0xa4d08` or Action 4 `@0xa4d6c` on the same
 *   `[r5+0xa]/[r5+4]` conditions); field 3 paints NOTHING (falls to the
 *   advance `@0xa4bf4` with no Single/Action write). Action selects the
 *   drawn frame, so all four states are visually distinct and states 2
 *   and 3 MUST stay distinct in the model. This module therefore surfaces
 *   four displays (unknown / known / reserved-2 / reserved-3), each row
 *   carrying both `scriptKnown` (the cond-7 sense, field != 0) and
 *   `display` (only field 1 shows strings). That fold is the exact shape
 *   that once put a 1-bit ending constant into the tree for hours.
 * - Locked strings are WITHHELD as null (the `collection.js` locked-branch
 *   precedent: no fake "???"): field != 1 shows no subject/dsc. State 2/3
 *   rows paint their native Action-0/4 / unpainted frames (pixels unserved);
 *   the model records WHICH arm via `display`, never the pixels.
 *
 * - ACHIEVEMENT BAR WIRED: `buildKeywordFrame` plans the bar via `achievement.js`
 *   `planAchievementBarForFrame('keyword', { summary })` — the port call site of the
 *   native wrapper BL @0xa6b68 (per-frame, after chrome, before the 12 cells), keyed to
 *   this frame's own `summary.known` / 200 sweep and the scene-7 component-8 blob cell.
 *
 * INVENTORY FRAME (scene 3) — geometry REVERSED (was UNKNOWN):
 * - The bag is 16 halfword slots at `[inventoryObj+0x2e]`, -1 = free
 *   (`Item::CreateItem @0xa3b0c` cap `mov r1,#0x10`; `FindBlankSlot
 *   @0xa3b14` miss `@0xa3b68` = full). Query cond 6 `haveItem @0x8bcb8`
 *   tail-calls `HaveItem @0xa3d00` (PRESENCE via `@0xa3c6c`, dupes
 *   collapse). Gain op48 (`SetItemScript 0x30 @0x886d0 -> @0x835f4 ->
 *   @0xa3b74`) stores into the first free slot, dupes allowed; loss op47
 *   (`0x2f @0x88698 -> @0x835cc -> @0xa3c84` + `@0xa3bf0` memmove) compacts
 *   out EVERY copy. The use-item cell is s16 `gd+0x1852` (-1 = none),
 *   armed by op15 select (`@0x93790` + cursor-type 1 `@0x5f4d8`), cleared
 *   by deselect (`@0x9371c`).
 * - CELLS: comp 2 `03_i_item_all` carries 8 state frames = the 8 visible
 *   cells (`Inventory::Draw @0xa1f04` positions each item sprite from
 *   `UI_GetComponentPositionX/Y @0x49274/0x49238 @0xa1fbc/@0xa1fd4` and
 *   draws it via `@0xa3f1c @0xa2034`; release `comp - 1 cmp #0x1a` table
 *   `@0xa3284` routes comp 2 to the cell arm `@0xa3398`, which guards the
 *   frame index `cmp r7,#7 @0xa33a0` — 8 cells, 0..7). Rects are blob box
 *   math at scale 400/240 (scene 3 blob at file+0x80b, comp 2 at +0x85f),
 *   pinned in `controls.js` exactly like the keyword cells.
 * - PAGING: 8 cells/page over the 16-slot bag = 2 pages. The cell arm
 *   computes `slot = (page-1)*8 + cell` (`Menu::GetCurSel-ish @0xab750`
 *   on `[frame+0x88]`, `lsl/asr #0xd` = page*8, `sub #8`, `add r7(cell)
 *   @0xa33bc-0xa33d0`, then `Menu::SetCurSel @0xab6fc @0xa33dc`); the draw
 *   loop derives the same `(page-1)*8` base (`@0xab750 @0xa1f50`,
 *   `lsl #0x13 / sub #0x80000 / lsr #0x10 @0xa1f54-0xa1f5c`). Page object
 *   is `[frame+0x88]` (written `strh [r4+0x84]`-adjacent inventory cursor
 *   `@0xa2ac8`; next/pre arms `SelectButton @0xa30f8` buttons 1/2 and
 *   comps `0x1a/0x1b` / `0x18/0x19` toggles `@0xa2fb0-0xa2ffc`).
 * - SELECTION paint: comps `0x0f..0x17` (draw loop `mov r5,#0xf ...
 *   cmp #0x17 @0xa209c-0xa20c4` via `UI_DrawSingleComponent @0x49964
 *   @0xa20bc`) = checks `03_i_check1-8` (comps 15..22, frameless art 88
 *   at their base positions) + `00_c_popb` (comp 23, frameless).
 * - Rows are the held slots IN ORDER (native order = acquisition order via
 *   the `@0xa3b14` first-free allocator, minus op47 compaction); each row
 *   carries its page/cell (`page = slot>>3`, `cell = slot&7`) and its cell
 *   rect. Selection is the use-item cell (id or null) plus cursor-type.
 * - Rows are the held slots IN ORDER (native order = acquisition order via
 *   the `@0xa3b14` first-free allocator, minus op47 compaction); selection
 *   is the use-item cell (id or null) plus cursor-type. A held id with no
 *   catalog row is surfaced as `catalog: null, missing: true` — NEVER
 *   dropped (a join that silently drops a row is a screen that silently
 *   omits an item).
 *
 * SHARED `itemPopup` WAIT (op48 + op114):
 * - op48 always parks: `TickMovie` case 48 `@0x871d0` holds while the
 *   UI-dismiss cell (`[g+0x8c]+0x16` via `@0x7e904`) reads un-dismissed;
 *   skip releases via MovieSkip `@0x8697c/@0x86a30`; the host
 *   `dismissItemPopup()` models dismissal (never self-releases: the
 *   poll-cell writer is unaudited UI code).
 * - op114 parks on the SAME wait iff the popup tail fired (flag == 1 and
 *   value == 1, after `StopSkip @0x7e72c` + `@0x95d6c` appending (2, id)
 *   to the get-list): `TickMovie-114 @0x871ec` polls the same `@0x7e904`
 *   cell (skip releases via MovieSkip-114 `@0x86970 -> @0x86a30`).
 * - FULL BAG is SETTLED BY CODE (was UNKNOWN): `Item::Store @0xa3b74`
 *   returns 0 on a FindBlankSlot miss (`movmi r0,#0 @0xa3b9c`) and 1 on a
 *   store — and the op48 caller `@0x835f4` DISCARDS the return (`mov r0,r4
 *   @0x8361c`, tail `b StopSkip @0x7e72c @0x83624`) while `SetItemScript
 *   0x30 @0x886d0` tails UNCONDITIONALLY to the popup tail (`b @0x95d6c
 *   @0x886fc`, appending (2, id) to the get-list). A full bag therefore
 *   takes the SAME popup path with no stored item: `gainItem4` drops the
 *   write (`stored: false`) and the op48-full wait still parks for host
 *   dismissal (`stillParks: true, dismissRequired: true`). No no-popup
 *   path is invented because the native has none.
 *
 * Browser-safe: no DOM/Audio/Buffer/process/fs. No image is opened anywhere.
 *
 * THE KEYWORD FRAME PATH IS `keyword.js` (ONE PATH, delegated below): the
 * faithful page/detail model with tabs 9..12 (category-filtered gd+0x13e
 * lists), the 12-cell grid with the four bank arms (@0xa4b48), the paging
 * arrows (@0xa5484/@0xa54a8 guards), the info strip at the live halves
 * (@0xa6a70/@0xa6a88/@0xa6ac0) and the CollectDetail (2,6) page (title/room/
 * body/image at the @0x543ec/@0x5446c/@0x544e0 anchors, read mark on open
 * @0x53fa8). `buildKeywordFrame` stays the LEGACY defect-pinned host model
 * (pageCount 17, chrome = pageControl/close, RESERVED_2, no detail/imgRecord
 * — pinned green by rop4-keyword-frame-faithful DEFECT 1..5 and
 * rop4-named-chrome-faithful); it is not the frame's paint path.
 */

import {
  CONTROLS_ROP4,
} from '../../render/controls.js';
import { planAchievementBarForFrame } from './achievement.js';

// One keyword-frame path: the faithful builders/painters live in keyword.js
// and are re-exported here (notebook.js stays the module hosts import).
export {
  buildRoP4KeywordPage,
  paintRoP4KeywordPage,
  buildRoP4KeywordDetail,
  paintRoP4KeywordDetail,
  hitRoP4Keyword,
  hitRoP4KeywordDetail,
  getRoP4KeywordSwitch,
  setRoP4KeywordSwitch,
  roP4KeywordTabList,
  roP4KeywordCounts,
  roP4KeywordNumberText,
  KEYWORD_SCENE7_BLOBS,
  KEYWORD_SCENE6_BLOBS,
  ROP4_KEYWORD_FRAME,
  ROP4_KEYWORD_TOTAL,
  ROP4_KEYWORD_ID_MAX,
  ROP4_KEYWORD_CELLS_PER_PAGE,
  ROP4_KEYWORD_BANK_BYTES,
  ROP4_KEYWORD_READ_MARK,
  ROP4_KEYWORD_IMAGE_BASE,
  ROP4_KEYWORD_IMAGE_ABSENT,
  ROP4_KW_TAB_BUTTONS,
  ROP4_KW_NAV,
  ROP4_KW_NOOP_COMPS,
  ROP4_KW_PAGE_COMPS,
  ROP4_KW_DETAIL_COMP,
  ROP4_KW_CELL_SFX,
  ROP4_KW_DETAIL_SFX,
  ROP4_KW_BACK,
  ROP4_KW_STRIP_COLORS,
  ROP4_KEYWORD_DETAIL_COLORS,
} from './keyword.js';

/** Held-bag capacity (`mov r1,#0x10 Item::CreateItem @0xa3b0c`). */
export const ROP4_NOTEBOOK_BAG_CAP = 16;
/** Catalog id domain the model can hold (sparse u8 1..180; see joins). */
export const ROP4_NOTEBOOK_ITEM_ID_MIN = 1;
export const ROP4_NOTEBOOK_ITEM_ID_MAX = 180;
/** Keyword bank size (writer guard `<= 199 @0x90494`). */
export const ROP4_NOTEBOOK_KEYWORD_COUNT = 200;
export const ROP4_NOTEBOOK_KEYWORD_ID_MAX = 199;
/**
 * Key cells per keyword page: comps `0x11..0x1c` (labels `04_c_key01-12`,
 * the `GetComponentSingle` ladder arm `@0xa48c0` of `KEYWORD_PRESS_ROP4`).
 */
export const ROP4_NOTEBOOK_KEYWORD_CELLS_PER_PAGE = 12;
/** Host pages over catalog order: ceil(200/12) = 17 (16 full + tail of 8). */
export const ROP4_NOTEBOOK_KEYWORD_PAGE_COUNT = 17;

/** Display states. Only `known` shows strings; 0/2/3 stay withheld, each
 *  on its own native paint arm (`@0xa4b48`: 0 -> Action 8, 2 -> Action
 *  0/4, 3 -> unpainted, 1 -> Action 1/4/5). */
export const ROP4_NOTEBOOK_KEYWORD_DISPLAY = Object.freeze({
  UNKNOWN: 'unknown',
  KNOWN: 'known',
  RESERVED_2: 'reserved-2',
  RESERVED_3: 'reserved-3',
});

/** Inventory paging: 8 cells per page over the 16-slot bag = 2 pages.
 *  Cells are comp 2 `03_i_item_all` frames 0..7 (the `cmp r7,#7 @0xa33a0`
 *  guard); slot = (page-1)*8 + cell with the 1-based native page
 *  (`@0xab750 @0xa33bc`, `sub #8 @0xa33cc`). */
export const ROP4_NOTEBOOK_INVENTORY_CELLS_PER_PAGE = 8;
export const ROP4_NOTEBOOK_INVENTORY_PAGE_COUNT = 2;
/** Inventory cell comp (frames 0..7 are the cells). */
export const ROP4_NOTEBOOK_INVENTORY_CELL_COMP = 2;
/** Inventory selection-check comps (frameless, drawn `@0xa20bc` loop). */
export const ROP4_NOTEBOOK_INVENTORY_CHECK_COMPS = Object.freeze([15, 16, 17, 18, 19, 20, 21, 22]);

/** Every ungrounded fact on these two screens, named so hosts cannot guess. */
export const ROP4_NOTEBOOK_UNKNOWN = Object.freeze({
  keywordPageRegister:
    'REVERSED (reader-decided): the native page lives in the Menu/Select object at [keywordFrame+0x7c] — read by the page-paint `@0xa4b48` (via `GetCurSel-ish @0xab750 @0xa4b54`, 12 cells from comp 0x11 `@0xa4bac`, caller `@0xa5434` guards page*12 < max `@0xa53f4-0xa5420`) and by the touch page arms (`@0xa5d1c/@0xa5d50/@0xa5da4` bound checks via `@0xab750/@0xab784`, writeback `strh [r5+0x88] @0xa54b8`); written by the touch/select arms via `Menu::SetCurSel @0xab6fc` (e.g. `@0xa5cd0`, init `@0xa5a4c/@0xa5a94`). The host `page` here stays a host-side index (no wrap, no clamp).',
  keywordDragRegister:
    'REVERSED (reader-decided): s16 [keywordFrame+0xb2], read by the getter `@0xa471c` (`ldrh [r0+0xb2]`) and inline 5x in the drag/press fn `@0xa4720` (`ldrsh [r4+0xb2] @0xa475c/0xa4774/0xa478c/0xa47a4/0xa47bc`, each feeding `SetComponentAction @0x492e4` with 8/1/0/4/5 per the pressed comp Single state, then cleared to -1 `@0xa47e8`); read once more via the getter `@0xa46ec` at `@0xa5cb0` to drive the highlight `SetComponentAction(comp,1)`. Writers clear to -1 only (both BL callers of the setter `@0xa46e4` pass mvn r1,#0: `@0xa5c58` close arm, `@0xa6e9c` teardown; the touch default arm `@0xa5c18` tail-calls it) — the press path that arms a comp id rides virtual dispatch and is not BL-pinned, so the arming writer stays open while every reader is closed.',
  keywordSelectMech:
    'REVERSED (reader-decided): the `GetComponentSingle` ladder `@0xa48c0` over the pressed comp (from the press dispatch `@0xa4850` table `@0xa486c`): Single low byte 0 -> Action(comp,2) `@0xa494c`; 1 -> Action(comp,3) `@0xa4960`; 4 -> Action(comp,6) `@0xa4978`; 5 -> Action(comp,7) `@0xa4990`; 8 -> Action(comp,9) `@0xa4934`; else fall through to the drag-clear tail `@0xa48b0 -> @0xa46e4`. Its Single states are written by the page-paint `@0xa4b48` loop (`SetComponentSingle @0x493c8` per bank field); selection here stays host-side only.',
  keywordUnknownPaint:
    'SETTLED: the paint `@0xa4b48` distinguishes all four fields (0 -> Single 1 + Action 8 `@0xa4bc8`; 1 -> known arm `@0xa4c58`; 2 -> own arm `@0xa4cd4` Action 0/4; 3 -> no paint, advance `@0xa4bf4`), so the model carries four displays and withholds strings for 0/2/3.',
  fullBagPopup:
    'SETTLED: store return discarded (`mov r0,r4 @0x8361c`), popup tail unconditional (`b @0x95d6c @0x886fc`) — full bag parks exactly like a stored gain, minus the write.',
  itemIconPixels:
    'UNKNOWN: item iconIdx -> pixels (UI-auto namespace tag_GbmData_for_UI unreversed; wire ids unresolvable per uiart.md)',
  keywordArtPixels:
    'UNKNOWN: keyword wire art 49/51/2 -> pixels (same UI-auto namespace; staged none)',
});

function fail(msg) {
  throw new Error(`rop4 notebook: ${msg}`);
}

function requireFieldOf(fieldOf) {
  if (typeof fieldOf !== 'function') fail('fieldOf(id) 0..3 reader is required (wire keywordField4 from inventory4.js)');
  return fieldOf;
}

function requireKeywords(keywords) {
  if (!Array.isArray(keywords) || keywords.length !== ROP4_NOTEBOOK_KEYWORD_COUNT) {
    fail(`need exactly ${ROP4_NOTEBOOK_KEYWORD_COUNT} served keywords, got ${Array.isArray(keywords) ? keywords.length : typeof keywords}`);
  }
  return keywords;
}

function requireItems(items) {
  if (!Array.isArray(items)) fail('need the served items array (public/assets4/content.json read-only)');
  return items;
}

/** Served-catalog lookup by id (namespaces overlap: ids are catalog-local). */
export function notebookCatalogById(rows, id) {
  return rows.find((row) => row && row.id === id) ?? null;
}

/**
 * Join coverage of a catalog against an id domain: every id must resolve.
 * Returns `{ resolved, total, missing }`; missing lists the holes (a join
 * that silently drops a row is a screen that silently omits an item, so
 * the holes are returned, never swallowed).
 */
export function notebookJoinCoverage(rows, ids) {
  const byId = new Map(rows.map((row) => [row && row.id, row]));
  const missing = [];
  for (const id of ids) {
    if (!byId.has(id)) missing.push(id);
  }
  return Object.freeze({
    resolved: ids.length - missing.length,
    total: ids.length,
    missing: Object.freeze([...missing]),
  });
}

/** Coverage of the full keyword domain 0..199 against the served catalog. */
export function keywordJoinCoverage(keywords) {
  requireKeywords(keywords);
  const ids = [];
  for (let id = 0; id < ROP4_NOTEBOOK_KEYWORD_COUNT; id += 1) ids.push(id);
  return notebookJoinCoverage(keywords, ids);
}

/** Coverage of the holdable item domain 1..180 against the served catalog. */
export function itemJoinCoverage(items) {
  requireItems(items);
  const ids = [];
  for (let id = ROP4_NOTEBOOK_ITEM_ID_MIN; id <= ROP4_NOTEBOOK_ITEM_ID_MAX; id += 1) ids.push(id);
  return notebookJoinCoverage(items, ids);
}

/** The keyword control entry (`controls.js` knows the frame by name). */
function keywordControl() {
  const entry = CONTROLS_ROP4.find((row) => row.control === 'keyword');
  if (!entry) fail('controls.js no longer carries the keyword frame by name (contract drift — report, do not edit)');
  return entry;
}

/** Cell geometry 0..11: comp, rect, art from the pinned keyword control. */
export function keywordCellGeometry() {
  const entry = keywordControl();
  const cells = [];
  for (let cell = 0; cell < ROP4_NOTEBOOK_KEYWORD_CELLS_PER_PAGE; cell += 1) {
    const comp = 0x11 + cell;
    const key = `comp${comp.toString(10)}`;
    const rect = entry.rect?.[key];
    if (!rect) fail(`keyword control lost rect for comp 0x${comp.toString(16)} (contract drift — report, do not edit)`);
    cells.push(Object.freeze({
      cell,
      comp,
      rect: Object.freeze({ ...rect }),
      art: entry.art?.[key] ?? null,
    }));
  }
  return Object.freeze(cells);
}

/** The inventory control entry (`controls.js` knows the frame by name). */
function inventoryControl() {
  const entry = CONTROLS_ROP4.find((row) => row.control === 'inventory');
  if (!entry) fail('controls.js no longer carries the inventory frame by name (contract drift — report, do not edit)');
  return entry;
}

/** Cell geometry 0..7: comp 2 frame rects from the pinned inventory control. */
export function inventoryCellGeometry() {
  const entry = inventoryControl();
  const cells = [];
  for (let cell = 0; cell < ROP4_NOTEBOOK_INVENTORY_CELLS_PER_PAGE; cell += 1) {
    const key = `cell${cell}`;
    const rect = entry.rect?.[key];
    if (!rect) fail(`inventory control lost rect for cell ${cell} (contract drift — report, do not edit)`);
    cells.push(Object.freeze({
      cell,
      comp: ROP4_NOTEBOOK_INVENTORY_CELL_COMP,
      rect: Object.freeze({ ...rect }),
      art: entry.art?.cell ?? null,
    }));
  }
  return Object.freeze(cells);
}

/** Union of the 8 cell rects: the frame's interactive surface (derived from
 *  the pinned cells, not a ninth measurement). */
export function inventoryFrameRect() {
  const cells = inventoryCellGeometry();
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const cell of cells) {
    x0 = Math.min(x0, cell.rect.x);
    y0 = Math.min(y0, cell.rect.y);
    x1 = Math.max(x1, cell.rect.x + cell.rect.w);
    y1 = Math.max(y1, cell.rect.y + cell.rect.h);
  }
  return Object.freeze({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
}

/** Slot range a host inventory page covers (page 0: slots 0..7, page 1: 8..15). */
export function inventoryPageRange(page) {
  if (!Number.isInteger(page) || page < 0 || page >= ROP4_NOTEBOOK_INVENTORY_PAGE_COUNT) {
    fail(`page ${String(page)} outside host 0..${ROP4_NOTEBOOK_INVENTORY_PAGE_COUNT - 1} (native page is 1-based @0xab750: no wrap, no clamp)`);
  }
  const start = page * ROP4_NOTEBOOK_INVENTORY_CELLS_PER_PAGE;
  const end = start + ROP4_NOTEBOOK_INVENTORY_CELLS_PER_PAGE - 1;
  return Object.freeze({ page, start, end, size: end - start + 1 });
}
/** Id range a host page covers in catalog order (tail page holds 8). */
export function keywordPageRange(page) {
  if (!Number.isInteger(page) || page < 0 || page >= ROP4_NOTEBOOK_KEYWORD_PAGE_COUNT) {
    fail(`page ${String(page)} outside host 0..${ROP4_NOTEBOOK_KEYWORD_PAGE_COUNT - 1} (native @0xa4b48 unreversed: no wrap, no clamp)`);
  }
  const start = page * ROP4_NOTEBOOK_KEYWORD_CELLS_PER_PAGE;
  const end = Math.min(start + ROP4_NOTEBOOK_KEYWORD_CELLS_PER_PAGE, ROP4_NOTEBOOK_KEYWORD_COUNT) - 1;
  return Object.freeze({ page, start, end, size: end - start + 1 });
}

/**
 * Keyword screen model. `fieldOf(id)` is the 2-bit field reader (wire
 * `keywordField4` from `inventory4.js`); `keywords` is the served 200-row
 * catalog; `page` is the host page index; `selectedId` is the host-side
 * selection (native select is the `@0xa48c0` Single->Action ladder, closed
 * by reader; selection here is host-side only).
 */
export function buildKeywordFrame({ fieldOf, keywords, page = 0, selectedId = null } = {}) {
  requireFieldOf(fieldOf);
  requireKeywords(keywords);
  const range = keywordPageRange(page);
  const cells = keywordCellGeometry();
  const entry = keywordControl();
  const rows = [];
  for (let cell = 0; cell < ROP4_NOTEBOOK_KEYWORD_CELLS_PER_PAGE; cell += 1) {
    const id = range.start + cell;
    const geo = cells[cell];
    if (id > range.end) {
      rows.push(Object.freeze({
        ...geo, id: null, field: null, scriptKnown: false,
        display: ROP4_NOTEBOOK_KEYWORD_DISPLAY.UNKNOWN,
        catalog: null, subject: null, dsc: null, withheld: false,
        empty: true, selected: false,
      }));
      continue;
    }
    const field = fieldOf(id);
    if (!Number.isInteger(field) || field < 0 || field > 3) {
      fail(`keyword field ${String(field)} for id ${id} outside 0..3 (2-bit field @0x8fe70)`);
    }
    const catalog = notebookCatalogById(keywords, id);
    if (!catalog) fail(`keyword id ${id} has no catalog row (join hole — report, do not drop)`);
    const display = field === 1
      ? ROP4_NOTEBOOK_KEYWORD_DISPLAY.KNOWN
      : field === 0
        ? ROP4_NOTEBOOK_KEYWORD_DISPLAY.UNKNOWN
        : field === 2
          ? ROP4_NOTEBOOK_KEYWORD_DISPLAY.RESERVED_2
          : ROP4_NOTEBOOK_KEYWORD_DISPLAY.RESERVED_3;
    const known = field === 1;
    rows.push(Object.freeze({
      ...geo, id, field,
      scriptKnown: field !== 0,
      display,
      catalog: Object.freeze({ ...catalog }),
      subject: known ? catalog.subject : null,
      dsc: known ? catalog.dsc : null,
      withheld: !known,
      empty: false,
      selected: selectedId !== null && selectedId !== undefined && selectedId === id,
    }));
  }
  let knownCount = 0;
  let reserved2Count = 0;
  let reserved3Count = 0;
  let unknownCount = 0;
  for (let id = 0; id < ROP4_NOTEBOOK_KEYWORD_COUNT; id += 1) {
    const field = fieldOf(id);
    if (!Number.isInteger(field) || field < 0 || field > 3) {
      fail(`keyword field ${String(field)} for id ${id} outside 0..3 (2-bit field @0x8fe70)`);
    }
    if (field === 1) knownCount += 1;
    else if (field === 0) unknownCount += 1;
    else if (field === 2) reserved2Count += 1;
    else reserved3Count += 1;
  }
  let selection = null;
  if (selectedId !== null && selectedId !== undefined) {
    if (!Number.isInteger(selectedId) || selectedId < 0 || selectedId > ROP4_NOTEBOOK_KEYWORD_ID_MAX) {
      fail(`selected keyword ${String(selectedId)} outside 0..${ROP4_NOTEBOOK_KEYWORD_ID_MAX} (guard @0x90494)`);
    }
    selection = (selectedId >= range.start && selectedId <= range.end)
      ? Object.freeze({ id: selectedId, onPage: true })
      : Object.freeze({ id: selectedId, onPage: false });
  }
  const summary = Object.freeze({
    total: ROP4_NOTEBOOK_KEYWORD_COUNT,
    known: knownCount,
    reserved: reserved2Count + reserved3Count,
    reserved2: reserved2Count,
    reserved3: reserved3Count,
    unknown: unknownCount,
  });
  // ACHIEVEMENT BAR (native `Keyword` wrapper @0xa6b24 BLs KW_DrawAchievement @0xa6b68
  // per-frame while draw state 1 is live — after the frame chrome, before the 12 cells).
  // The scalar is THIS frame's own sweep of the 2-bit bank (summary.known / 200, the same
  // gd+0x10b bits the native page paint reads); the anchor derives from the frame UI list's
  // component 8 (`04_c_box`, scene 7 blob cell cited in achievement.js). ACHIEVEMENT_BAR_*
  // never bakes a pixel pair; Mission-style fail-closed applies to unknown sources.
  // `KW_DrawAchievement @0xa6348` reads [+0xaa] = the OPEN count (`GetCountAllOpenKeyword @0x90838`: `tst r2,#3` —
  // ANY non-zero field, i.e. known + read-marked 2/3 too; Unicorn: tests/rop4-parity-saves-achievement.test.js).
  const achievement = planAchievementBarForFrame('keyword', { known: knownCount + reserved2Count + reserved3Count, total: ROP4_NOTEBOOK_KEYWORD_COUNT });
  return Object.freeze({
    frame: 'keyword',
    scene: 7,
    page: range.page,
    pageCount: ROP4_NOTEBOOK_KEYWORD_PAGE_COUNT,
    cellsPerPage: ROP4_NOTEBOOK_KEYWORD_CELLS_PER_PAGE,
    range,
    rows: Object.freeze(rows),
    selection,
    summary,
    chrome: Object.freeze({
      pageControl: Object.freeze({ comp: 0x10, rect: Object.freeze({ ...entry.rect.comp16 }), art: entry.art.comp16 }),
      close: Object.freeze({ comp: 0x1d, rect: Object.freeze({ ...entry.rect.comp29 }), art: entry.art.comp29 }),
    }),
    achievement,
    unknown: ROP4_NOTEBOOK_UNKNOWN.keywordPageRegister,
  });
}

/**
 * Inventory screen model. `slots` is the ordered held-id array (wire
 * `game.itemSlots`); `useItemId` is the use-item cell (wire `getUseItem4`,
 * -1 = none); `cursorType` rides along for the cond-14 gate. Geometry is
 * the pinned comp-2 cells: each row carries its page (`slot>>3`), its
 * cell (`slot&7`) and its cell rect; the frame rect is the cells' union.
 */
export function buildInventoryFrame({ slots = [], items, useItemId = -1, cursorType = 0 } = {}) {
  requireItems(items);
  if (!Array.isArray(slots)) fail('slots must be the ordered held-id array (wire game.itemSlots)');
  if (slots.length > ROP4_NOTEBOOK_BAG_CAP) {
    fail(`held ${slots.length} exceeds the native 16-slot cap (@0xa3b0c)`);
  }
  const cells = inventoryCellGeometry();
  const rows = slots.map((id, slot) => {
    const catalog = notebookCatalogById(items, id);
    const page = slot >> 3;
    const cell = slot & 7;
    return Object.freeze({
      slot,
      page,
      cell,
      comp: ROP4_NOTEBOOK_INVENTORY_CELL_COMP,
      id,
      catalog: catalog ? Object.freeze({ ...catalog }) : null,
      missing: catalog === null,
      name: catalog ? catalog.name : null,
      iconIdx: catalog ? catalog.iconIdx : null,
      selected: useItemId === id,
      rect: Object.freeze({ ...cells[cell].rect }),
      art: cells[cell].art,
    });
  });
  const entry = inventoryControl();
  return Object.freeze({
    frame: 'inventory',
    scene: 3,
    rows: Object.freeze(rows),
    selection: Object.freeze({
      useItemId,
      armed: useItemId !== -1,
      cursorType,
    }),
    capacity: Object.freeze({
      used: slots.length,
      free: ROP4_NOTEBOOK_BAG_CAP - slots.length,
      cap: ROP4_NOTEBOOK_BAG_CAP,
    }),
    paging: Object.freeze({
      cellsPerPage: ROP4_NOTEBOOK_INVENTORY_CELLS_PER_PAGE,
      pageCount: ROP4_NOTEBOOK_INVENTORY_PAGE_COUNT,
    }),
    rect: inventoryFrameRect(),
    chrome: Object.freeze({
      list3btn: Object.freeze({ comp: 1, rects: Object.freeze(entry.rect.cellChrome1.map((r) => Object.freeze({ ...r }))), art: entry.art.cellChrome1 }),
      prolist: Object.freeze({ comp: 3, rect: Object.freeze({ ...entry.rect.cellChrome3 }), art: entry.art.cellChrome3 }),
      next: Object.freeze({ comp: 5, rect: Object.freeze({ ...entry.rect.cellChrome5 }), art: entry.art.cellChrome5 }),
      pre: Object.freeze({ comp: 6, rect: Object.freeze({ ...entry.rect.cellChrome6 }), art: entry.art.cellChrome6 }),
      popclose: Object.freeze({ comp: 24, rect: Object.freeze({ ...entry.rect.cellChrome24 }), art: entry.art.cellChrome24 }),
      close: Object.freeze({ comp: 25, rect: Object.freeze({ ...entry.rect.cellChrome25 }), art: entry.art.cellChrome25 }),
      btnNext: Object.freeze({ comp: 26, rect: Object.freeze({ ...entry.rect.cellChrome26 }), art: entry.art.cellChrome26 }),
      btnPre: Object.freeze({ comp: 27, rect: Object.freeze({ ...entry.rect.cellChrome27 }), art: entry.art.cellChrome27 }),
      btnBack: Object.freeze({ comp: 28, rect: Object.freeze({ ...entry.rect.cellChrome28 }), art: entry.art.cellChrome28 }),
    }),
  });
}

/**
 * The shared `itemPopup` wait both opcodes park on and the host must
 * dismiss. Data only: the dismissal itself lives on the VM sibling
 * (`dismissItemPopup()`), which this module never imports.
 */
export const ROP4_ITEM_POPUP_WAIT = Object.freeze({
  wait: 'itemPopup',
  parkedBy: Object.freeze(['op48', 'op114']),
  dismiss: 'dismissItemPopup()',
  neverSelfReleases: true,
  skipReleases: true,
  addrs: Object.freeze({
    tick48: 0x871d0,
    tick114: 0x871ec,
    dismissCell: 0x7e904,
    skipRelease48: 0x8697c,
    skipRelease114: 0x86970,
    popupTail: 0x95d6c,
    stopSkip: 0x7e72c,
  }),
  fullBag: Object.freeze({
    stored: false,
    stillParks: true,
    dismissRequired: true,
    status: ROP4_NOTEBOOK_UNKNOWN.fullBagPopup,
  }),
});

/**
 * What the port must decide before these screens can open a bag:
 * artwork the frames reference that the blobs do not contain, and the
 * keypad-phone affordance with no modern counterpart.
 */
export const ROP4_NOTEBOOK_PORT_DECISIONS = Object.freeze([
  Object.freeze({
    id: 'keyword-wire-art',
    ask: 'Provide placeholder art for keyword wire ids 49 (boxmore), 51 (x12 key cells), 2 (close): UI-auto namespace tag_GbmData_for_UI is unreversed, so no blob maps them (uiart.md: UNRESOLVABLE).',
  }),
  Object.freeze({
    id: 'inventory-wire-art',
    ask: 'Provide placeholder art for inventory wire ids 24/104/105/106/20/2: same unreversed namespace, plus cell rects still UNKNOWN — art and rect land together.',
  }),
  Object.freeze({
    id: 'item-icons',
    ask: 'Map item iconIdx (0..181 incl. ERROR 0 and ??? 181) to pixels or placeholders: icon indices are catalog data, icon pixels are not in any blob.',
  }),
  Object.freeze({
    id: 'keyword-images',
    ask: 'Decide the keyword imgIdx illustration (only 24/200 rows carry non-null imgIdx; mapping imgIdx -> pixels is unreversed) or ship text-only rows.',
  }),
  Object.freeze({
    id: 'unknown-row-paint',
    ask: 'Decide what unknown/reserved keyword rows paint (withheld null here): the native locked-row paint is unreversed — placeholder, blank, or hidden are all port choices.',
  }),
  Object.freeze({
    id: 'keypad-affordance',
    ask: 'Replace the keypad-phone input that only made sense on hardware keys: Inventory::KeyPressed @0xa108c and Keyword::KeyPressed @0xa4630 are 4-byte bx-lr stubs (no OK/direction/cancel handling in these frames); paging is drag @0xa471c + boxmore comp 0x10 and close is touch comp 0x1d. The port must bind mouse/touch click, wheel-or-button paging, and keyboard shortcuts (e.g. Esc close, PgUp/PgDn page) with no native counterpart.',
  }),
]);
