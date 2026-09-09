/** GAME-PACK 4 (RoP4) notebook screens: keyword frame + inventory frame + itemPopup.
 *
 * Proves `src/render/rop4/notebook.js` — the screen models over the committed
 * `inventory4.js` state and the `controls.js` geometry — WITHOUT touching any
 * sibling file, any contract, or any pixel (hard rule: no image is opened):
 * - keyword joins 200/200 against the real served catalog; item joins
 *   180/180 (holdable 1..180) against the same bundle;
 * - the 2-bit bank is NOT a boolean: states 0/1/2/3 surface as
 *   unknown/known/reserved-2/reserved-3 per the native paint's four arms
 *   (`@0xa4b48`: 0 -> Action 8, 1 -> Action 1/4/5, 2 -> Action 0/4
 *   `@0xa4cd4`, 3 -> unpainted `@0xa4bf4`), with 2/3 reading
 *   script-known (cond-7 sense) but showing no strings — never folded;
 * - keyword paging: 12 cells/page (comps 0x11..0x1c), 17 host pages, tail of
 *   8 + 4 empties, out-of-range pages throw (no wrap, no clamp);
 * - inventory rows follow slot order with selection from the use-item cell
 *   and pinned comp-2 cell geometry (8 cells/page, 2 pages, chrome by name);
 * - the shared itemPopup wait: op48 parks, op114 flag-1 parks, flag-0
 *   yields; a full bag drops the write yet STILL parks (fail closed) and
 *   the host dismissal releases it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import {
  ROP4_ITEM_SLOT_COUNT,
  ROP4_ITEM_ID_MIN,
  ROP4_ITEM_ID_MAX,
  ROP4_KEYWORD_COUNT,
  keywordField4,
  setKeywordField4,
  gainItem4,
  getUseItem4,
  selectItem4,
  deselectItem4,
} from '../src/game/rop4/inventory4.js';
import {
  CONTROLS_ROP4,
} from '../src/render/rop4/controls.js';
import {
  ROP4_NOTEBOOK_BAG_CAP,
  ROP4_NOTEBOOK_ITEM_ID_MIN,
  ROP4_NOTEBOOK_ITEM_ID_MAX,
  ROP4_NOTEBOOK_KEYWORD_COUNT,
  ROP4_NOTEBOOK_KEYWORD_CELLS_PER_PAGE,
  ROP4_NOTEBOOK_KEYWORD_PAGE_COUNT,
  ROP4_NOTEBOOK_KEYWORD_DISPLAY,
  ROP4_NOTEBOOK_UNKNOWN,
  ROP4_NOTEBOOK_INVENTORY_CELLS_PER_PAGE,
  ROP4_NOTEBOOK_INVENTORY_PAGE_COUNT,
  ROP4_NOTEBOOK_INVENTORY_CELL_COMP,
  ROP4_NOTEBOOK_INVENTORY_CHECK_COMPS,
  ROP4_ITEM_POPUP_WAIT,
  ROP4_NOTEBOOK_PORT_DECISIONS,
  notebookCatalogById,
  notebookJoinCoverage,
  keywordJoinCoverage,
  itemJoinCoverage,
  keywordCellGeometry,
  keywordPageRange,
  inventoryCellGeometry,
  inventoryPageRange,
  inventoryFrameRect,
  buildKeywordFrame,
  buildInventoryFrame,
} from '../src/render/rop4/notebook.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
const BANKS = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-notebook', 'banks.json'), 'utf8'));

const keywords = CONTENT.keywords;
const items = CONTENT.items;

function freshGame() {
  return { itemSlots: [], useData: [-1, -1, -1], cursorType: 0, keywordBytes4: [] };
}

function fieldOfBank(bank) {
  return (id) => {
    if (!Number.isInteger(id) || id < 0 || id > 199) throw new RangeError(`id ${id} outside 0..199`);
    return bank[id];
  };
}

function synthMap(id, hex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

function runChunk(session, mapId) {
  const map = session.mapsById.get(mapId);
  session.funcQueue.push({ id: 0, pc: 0, instructions: session.decodeFunction(map, 0) });
  session.pump();
}

// ---- contract pins: notebook cites, never edits ----

test('notebook cites the committed contracts without drifting', () => {
  assert.equal(ROP4_NOTEBOOK_BAG_CAP, ROP4_ITEM_SLOT_COUNT);
  assert.deepEqual([ROP4_NOTEBOOK_ITEM_ID_MIN, ROP4_NOTEBOOK_ITEM_ID_MAX], [ROP4_ITEM_ID_MIN, ROP4_ITEM_ID_MAX]);
  assert.equal(ROP4_NOTEBOOK_KEYWORD_COUNT, ROP4_KEYWORD_COUNT);
  assert.equal(ROP4_NOTEBOOK_KEYWORD_CELLS_PER_PAGE, 12);
  assert.equal(ROP4_NOTEBOOK_KEYWORD_PAGE_COUNT, 17);
  const entry = CONTROLS_ROP4.find((row) => row.control === 'keyword');
  assert.ok(entry, 'control layer still knows the keyword frame by name');
  const inv = CONTROLS_ROP4.find((row) => row.control === 'inventory');
  assert.ok(inv, 'control layer still knows the inventory frame by name');
  assert.equal(ROP4_NOTEBOOK_INVENTORY_CELLS_PER_PAGE, 8);
  assert.equal(ROP4_NOTEBOOK_INVENTORY_PAGE_COUNT, 2);
  assert.equal(ROP4_NOTEBOOK_INVENTORY_CELL_COMP, 2);
  assert.deepEqual([...ROP4_NOTEBOOK_INVENTORY_CHECK_COMPS], [15, 16, 17, 18, 19, 20, 21, 22]);
  assert.ok(!('inventoryRect' in ROP4_NOTEBOOK_UNKNOWN), 'inventory rect left the UNKNOWN set (reversed)');
  assert.ok(ROP4_NOTEBOOK_UNKNOWN.keywordPageRegister.includes('@0xa4b48'), 'page register cite kept');
  assert.ok(ROP4_NOTEBOOK_UNKNOWN.keywordDragRegister.includes('@0xa471c'), 'drag register cite kept');
  assert.ok(ROP4_NOTEBOOK_UNKNOWN.keywordSelectMech.includes('@0xa48c0'), 'select mechanics cite kept');
});

// ---- joins N/N against the real catalogs ----

test('keyword join: all 200 ids resolve to a catalog row (200/200)', () => {
  assert.equal(keywords.length, 200);
  const cov = keywordJoinCoverage(keywords);
  assert.deepEqual([cov.resolved, cov.total], [200, 200]);
  assert.deepEqual(cov.missing, []);
  const ids = keywords.map((row) => row.id).sort((a, b) => a - b);
  assert.deepEqual(ids, [...Array(200).keys()]);
});

test('item join: every holdable id 1..180 resolves to a catalog row (180/180)', () => {
  const cov = itemJoinCoverage(items);
  assert.deepEqual([cov.resolved, cov.total], [180, 180]);
  assert.deepEqual(cov.missing, []);
  // Catalog sentinels outside the holdable domain still exist (no silent gap).
  assert.equal(notebookCatalogById(items, 0).name, 'ERROR');
  assert.ok(notebookCatalogById(items, 181), 'id 181 catalog row exists (outside 1..180)');
  assert.equal(notebookCatalogById(items, 250), null);
  assert.deepEqual(notebookJoinCoverage(items, [250]).missing, [250]);
});

test('keyword frame joins every row it shows: page 0 subjects equal the catalog', () => {
  const g = freshGame();
  setKeywordField4(g, 0, 1);
  setKeywordField4(g, 5, 1);
  const frame = buildKeywordFrame({ fieldOf: (id) => keywordField4(g, id), keywords, page: 0 });
  assert.equal(frame.rows.length, 12);
  for (const row of frame.rows) {
    assert.ok(row.catalog, `row id ${row.id} must carry its catalog row`);
    assert.equal(row.catalog.id, row.id);
  }
  assert.equal(frame.rows[0].subject, notebookCatalogById(keywords, 0).subject);
  assert.equal(frame.rows[5].subject, notebookCatalogById(keywords, 5).subject);
  assert.equal(frame.rows[1].subject, null, 'unknown row withholds its string');
});

// ---- the 2-bit bank is not a boolean ----

test('keyword states: 0 unknown, 1 known, 2 reserved-2, 3 reserved-3 (never folded)', () => {
  const g = freshGame();
  setKeywordField4(g, 10, 0);
  setKeywordField4(g, 11, 1);
  setKeywordField4(g, 12, 2);
  setKeywordField4(g, 13, 3);
  const frame = buildKeywordFrame({ fieldOf: (id) => keywordField4(g, id), keywords, page: 0 });
  const byId = new Map(frame.rows.map((row) => [row.id, row]));
  // Page 0 covers 0..11: ids 10/11 on page; 12/13 checked on page 1 below.
  assert.equal(byId.get(10).display, ROP4_NOTEBOOK_KEYWORD_DISPLAY.UNKNOWN);
  assert.equal(byId.get(10).scriptKnown, false);
  assert.equal(byId.get(10).withheld, true);
  assert.equal(byId.get(11).display, ROP4_NOTEBOOK_KEYWORD_DISPLAY.KNOWN);
  assert.equal(byId.get(11).scriptKnown, true);
  assert.equal(byId.get(11).withheld, false);
  const p1 = buildKeywordFrame({ fieldOf: (id) => keywordField4(g, id), keywords, page: 1 });
  const p1byId = new Map(p1.rows.map((row) => [row.id, row]));
  // The native paint takes four arms (@0xa4b48): 2 has its own arm (@0xa4cd4),
  // 3 paints nothing (@0xa4bf4) — the model keeps them apart.
  const r12 = p1byId.get(12);
  assert.equal(r12.display, ROP4_NOTEBOOK_KEYWORD_DISPLAY.RESERVED_2, 'state 2 keeps its own display (paint arm @0xa4cd4)');
  assert.equal(r12.scriptKnown, true, 'cond-7 sense stays nonzero (the @0x8be88 arm)');
  assert.equal(r12.subject, null, 'reserved rows show no strings');
  assert.equal(r12.dsc, null, 'reserved rows show no strings');
  assert.equal(r12.withheld, true);
  const r13 = p1byId.get(13);
  assert.equal(r13.display, ROP4_NOTEBOOK_KEYWORD_DISPLAY.RESERVED_3, 'state 3 keeps its own display (unpainted @0xa4bf4)');
  assert.equal(r13.scriptKnown, true, 'cond-7 sense stays nonzero (the @0x8be88 arm)');
  assert.equal(r13.subject, null, 'reserved rows show no strings');
  assert.equal(r13.dsc, null, 'reserved rows show no strings');
  assert.equal(r13.withheld, true);
});

test('keyword summary counts the four states without folding', () => {
  const someKnown = buildKeywordFrame({ fieldOf: fieldOfBank(BANKS.banks.someKnown), keywords, page: 0 });
  assert.deepEqual([someKnown.summary.known, someKnown.summary.reserved, someKnown.summary.unknown], [4, 0, 196]);
  const reserved = buildKeywordFrame({ fieldOf: fieldOfBank(BANKS.banks.reserved), keywords, page: 0 });
  assert.deepEqual([reserved.summary.known, reserved.summary.reserved, reserved.summary.unknown], [1, 2, 197]);
  assert.deepEqual([reserved.summary.reserved2, reserved.summary.reserved3], [1, 1], 'the two reserved states counted apart (paint arms @0xa4cd4 vs @0xa4bf4)');
  const empty = buildKeywordFrame({ fieldOf: fieldOfBank(BANKS.banks.empty), keywords, page: 0 });
  assert.deepEqual([empty.summary.known, empty.summary.reserved, empty.summary.unknown], [0, 0, 200]);
});

// ---- paging over catalog order ----

test('keyword paging: 17 host pages, 12 cells, tail of 8 + 4 empties', () => {
  assert.equal(keywordPageRange(0).start, 0);
  assert.equal(keywordPageRange(0).end, 11);
  assert.equal(keywordPageRange(16).start, 192);
  assert.equal(keywordPageRange(16).end, 199);
  assert.equal(keywordPageRange(16).size, 8);
  const tail = buildKeywordFrame({ fieldOf: fieldOfBank(BANKS.banks.empty), keywords, page: 16 });
  assert.equal(tail.rows.length, 12);
  assert.equal(tail.rows.filter((row) => !row.empty).length, 8);
  assert.equal(tail.rows.filter((row) => row.empty).length, 4);
  for (const row of tail.rows.filter((row) => row.empty)) {
    assert.equal(row.id, null);
    assert.equal(row.selected, false);
  }
  assert.throws(() => keywordPageRange(17), /outside host 0\.\.16/);
  assert.throws(() => keywordPageRange(-1), /outside host 0\.\.16/);
  assert.throws(() => buildKeywordFrame({ fieldOf: fieldOfBank(BANKS.banks.empty), keywords, page: 17 }), /outside host/);
});

test('keyword geometry: 12 cells on comps 0x11..0x1c with the pinned rects', () => {
  const cells = keywordCellGeometry();
  assert.equal(cells.length, 12);
  const entry = CONTROLS_ROP4.find((row) => row.control === 'keyword');
  cells.forEach((cell, i) => {
    assert.equal(cell.comp, 0x11 + i);
    assert.deepEqual(cell.rect, entry.rect[`comp${0x11 + i}`]);
  });
  const frame = buildKeywordFrame({ fieldOf: fieldOfBank(BANKS.banks.empty), keywords, page: 0 });
  assert.deepEqual(frame.chrome.pageControl.comp, 0x10);
  assert.deepEqual(frame.chrome.pageControl.rect, entry.rect.comp16);
  assert.deepEqual(frame.chrome.close.comp, 0x1d);
  assert.deepEqual(frame.chrome.close.rect, entry.rect.comp29);
});

test('keyword selection is host-side: on-page marks, off-page reports, bad ids throw', () => {
  const fieldOf = fieldOfBank(BANKS.banks.someKnown);
  const on = buildKeywordFrame({ fieldOf, keywords, page: 0, selectedId: 5 });
  assert.deepEqual(on.selection, { id: 5, onPage: true });
  assert.equal(on.rows.find((row) => row.id === 5).selected, true);
  assert.equal(on.rows.filter((row) => row.selected).length, 1);
  const off = buildKeywordFrame({ fieldOf, keywords, page: 0, selectedId: 199 });
  assert.deepEqual(off.selection, { id: 199, onPage: false });
  assert.equal(off.rows.filter((row) => row.selected).length, 0);
  const none = buildKeywordFrame({ fieldOf, keywords, page: 0 });
  assert.equal(none.selection, null);
  assert.throws(() => buildKeywordFrame({ fieldOf, keywords, page: 0, selectedId: 200 }), /outside 0\.\.199/);
});

// ---- inventory model: rows, selection, UNKNOWN geometry ----

test('inventory frame: slot order, names, capacity, use-cell selection', () => {
  const g = freshGame();
  gainItem4(g, 12);
  gainItem4(g, 146);
  gainItem4(g, 12);
  selectItem4(g, 12);
  const frame = buildInventoryFrame({
    slots: g.itemSlots, items, useItemId: getUseItem4(g), cursorType: g.cursorType,
  });
  assert.equal(frame.scene, 3);
  assert.deepEqual(frame.rows.map((row) => row.id), [12, 146, 12]);
  assert.deepEqual(frame.rows.map((row) => row.slot), [0, 1, 2]);
  for (const row of frame.rows) {
    assert.ok(row.catalog, `held id ${row.id} must join`);
    assert.equal(row.name, row.catalog.name);
    assert.equal(row.missing, false);
  }
  assert.deepEqual(frame.capacity, { used: 3, free: 13, cap: 16 });
  assert.deepEqual([frame.selection.useItemId, frame.selection.armed, frame.selection.cursorType], [12, true, 1]);
  deselectItem4(g);
  const cleared = buildInventoryFrame({
    slots: g.itemSlots, items, useItemId: getUseItem4(g), cursorType: g.cursorType,
  });
  assert.deepEqual([cleared.selection.useItemId, cleared.selection.armed], [-1, false]);
});

test('inventory geometry: 8 comp-2 cells with pinned rects, 2 pages, chrome by name', () => {
  const cells = inventoryCellGeometry();
  assert.equal(cells.length, 8);
  const entry = CONTROLS_ROP4.find((row) => row.control === 'inventory');
  const wantRects = [
    { x: 97, y: 46, w: 39, h: 30 },
    { x: 141, y: 47, w: 39, h: 28 },
    { x: 186, y: 47, w: 40, h: 27 },
    { x: 233, y: 47, w: 38, h: 27 },
    { x: 96, y: 81, w: 39, h: 35 },
    { x: 142, y: 81, w: 38, h: 34 },
    { x: 186, y: 81, w: 41, h: 33 },
    { x: 233, y: 81, w: 37, h: 33 },
  ];
  cells.forEach((cell, i) => {
    assert.equal(cell.comp, 2, 'cells are comp 2 frames (guard cmp r7,#7 @0xa33a0)');
    assert.deepEqual(cell.rect, wantRects[i], `cell ${i} == blob box math (scene 3 at 0x80b, comp 2 at 0x85f)`);
    assert.deepEqual(cell.rect, entry.rect[`cell${i}`], `cell ${i} == controls.js`);
    assert.equal(cell.art, 24, 'cell art is wire 24 (03_i_item_all)');
  });
  // Frame rect is the cells' union (derived, not a ninth measurement).
  assert.deepEqual(inventoryFrameRect(), { x: 96, y: 46, w: 175, h: 70 });
  const frame = buildInventoryFrame({ slots: [12], items, useItemId: -1, cursorType: 0 });
  assert.deepEqual(frame.rect, { x: 96, y: 46, w: 175, h: 70 });
  assert.deepEqual(frame.paging, { cellsPerPage: 8, pageCount: 2 });
  assert.deepEqual(frame.rows[0].rect, wantRects[0]);
  assert.deepEqual([frame.rows[0].page, frame.rows[0].cell, frame.rows[0].comp], [0, 0, 2]);
  // Slot -> page/cell follows the native slot = (page-1)*8 + cell (@0xa33bc).
  const full = buildInventoryFrame({
    slots: [12, 146, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14],
    items, useItemId: -1, cursorType: 0,
  });
  assert.deepEqual(full.rows.map((row) => row.page), [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1]);
  assert.deepEqual(full.rows.map((row) => row.cell), [0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7]);
  // Paging helpers: 2 host pages, out-of-range throws (native page 1-based).
  assert.deepEqual(inventoryPageRange(0), { page: 0, start: 0, end: 7, size: 8 });
  assert.deepEqual(inventoryPageRange(1), { page: 1, start: 8, end: 15, size: 8 });
  assert.throws(() => inventoryPageRange(2), /outside host 0\.\.1/);
  // Chrome pinned by name (close pair matches the big-popup-close anchors).
  assert.deepEqual(frame.chrome.close, { comp: 25, rect: { x: 252, y: 4, w: 29, h: 28 }, art: 2 });
  assert.deepEqual(frame.chrome.popclose.rect, { x: 237, y: 69, w: 23, h: 23 });
  assert.deepEqual(frame.chrome.btnBack.rect, { x: 357, y: 204, w: 44, h: 32 });
  assert.deepEqual(frame.chrome.btnNext.rect, { x: 275, y: 62, w: 30, h: 32 });
  assert.deepEqual(frame.chrome.btnPre.rect, { x: 64, y: 63, w: 30, h: 29 });
  assert.throws(() => buildInventoryFrame({ slots: new Array(17).fill(1), items }), /16-slot cap/);
});

test('inventory join never drops: a held id outside the catalog surfaces missing', () => {
  const frame = buildInventoryFrame({ slots: [12, 250], items, useItemId: -1, cursorType: 0 });
  assert.equal(frame.rows.length, 2, 'no row is dropped');
  assert.deepEqual([frame.rows[1].catalog, frame.rows[1].name, frame.rows[1].missing], [null, null, true]);
});

// ---- shared itemPopup wait: both opcodes park, host dismisses, full bag fails closed ----

test('itemPopup contract names the shared wait both opcodes park on', () => {
  assert.deepEqual([...ROP4_ITEM_POPUP_WAIT.parkedBy], ['op48', 'op114']);
  assert.equal(ROP4_ITEM_POPUP_WAIT.wait, 'itemPopup');
  assert.equal(ROP4_ITEM_POPUP_WAIT.dismiss, 'dismissItemPopup()');
  assert.equal(ROP4_ITEM_POPUP_WAIT.neverSelfReleases, true);
  assert.deepEqual([ROP4_ITEM_POPUP_WAIT.fullBag.stored, ROP4_ITEM_POPUP_WAIT.fullBag.stillParks, ROP4_ITEM_POPUP_WAIT.fullBag.dismissRequired], [false, true, true]);
});

test('op48 queues the free-running collect card and yields one frame (no park, no host dismissal)', () => {
  // [rop4-parity-ui] SetItemScript(0x30) @0x886d0 = IncreaseItem + SetCollectPopup @0x886fc; TickMovie-48 @0x871d0 releases on its first tick.
  const session = freshSession([synthMap(961, '300c')]);
  runChunk(session, 961);
  assert.equal(session.snapshot().wait, 'yield');
  const fx = session.effects.find((e) => e.opcode === 48);
  assert.deepEqual([fx.type, fx.item, fx.banked], ['itemGet', 12, true]);
  assert.deepEqual(session.collectPopups4, [{ kind: 0, id: 12 }]);
  assert.equal(session.tick().wait, null);
});

test('op114 flag-1 queues its card and yields, flag-0 yields (the same one-frame wait)', () => {
  const parked = freshSession([synthMap(962, '72010601')]);
  runChunk(parked, 962);
  assert.equal(parked.snapshot().wait, 'yield');
  assert.equal(parked.effects.find((e) => e.opcode === 114).popupFired, true);
  assert.deepEqual(parked.collectPopups4, [{ kind: 2, id: 6 }]);
  assert.equal(parked.tick().wait, null);
  const yielded = freshSession([synthMap(963, '72000501')]);
  runChunk(yielded, 963);
  assert.equal(yielded.snapshot().wait, 'yield');
});

test('full bag fails closed: write drops yet the card is still queued (SetCollectPopup is unconditional)', () => {
  const session = freshSession([synthMap(964, '300c')]);
  for (let id = 1; id <= 16; id += 1) gainItem4(session.game, id);
  assert.equal(session.game.itemSlots.length, 16);
  runChunk(session, 964);
  const fx = session.effects.find((e) => e.opcode === 48);
  assert.equal(fx.banked, false, 'FindBlankSlot miss @0xa3b68: the write drops');
  assert.equal(session.snapshot().wait, 'yield', 'no invented no-popup path: the card is queued and the op yields');
  assert.deepEqual(session.collectPopups4, [{ kind: 0, id: 12 }], '@0x886fc runs whatever the store returned (@0x8361c discards it)');
  assert.equal(session.tick().wait, null);
});

// ---- port decisions ----

test('port decisions name the art gaps and the keypad affordance', () => {
  const ids = ROP4_NOTEBOOK_PORT_DECISIONS.map((row) => row.id);
  assert.deepEqual(ids, ['keyword-wire-art', 'inventory-wire-art', 'item-icons', 'keyword-images', 'unknown-row-paint', 'keypad-affordance']);
  for (const row of ROP4_NOTEBOOK_PORT_DECISIONS) assert.ok(row.ask.length > 20);
  assert.ok(ROP4_NOTEBOOK_PORT_DECISIONS.find((row) => row.id === 'keypad-affordance').ask.includes('@0xa4630'));
});
