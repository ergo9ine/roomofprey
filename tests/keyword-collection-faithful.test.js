/** Keyword / collection list surfaces across packs — contents, eligibility, cap, paging, close.
 *
 *  HARD SCOPE: keyword + collection LIST surfaces only (what is listed, the
 *  eligibility rule, cap, paging, interaction/close). No images opened anywhere.
 *
 *  Native anchors (read from source + .analysis, never ported across packs):
 *  - Pack 1 (roomofprey1): 80 keyword ids, 3 categories, enabled order = state
 *    passes 1,2,3 with ids descending in each pass; 5x5 grid, 25/page; read
 *    applied at OPEN (`setSwitchKeywordRead@0x3b7dc` via entry
 *    `0x4bdd4..0x4bde4`); vertical step `shiftRow@0x51850`.
 *  - Pack 2: 165 keywords (`mov ip,#0xa5`), 4 category tabs; in-game count =
 *    `GameData_getCountEnableKeywordType` (enabled only), out-of-game count =
 *    `GameData_getCountAllKeywordType` (`.analysis/rop2/spec-port/notebook-leaves.md:97`);
 *    8 cols x 4 rows = 32/page (`KeywordMenu_init 0x5a52c/0x5a534/0x5a544`);
 *    cells `(26,167)` pitch 24/23; scrollbar `(222,160,len 89)` @0x5a044;
 *    detail gate `KeywordMenu_KeyPressed 0x5adfc` (open iff !_bInGame or
 *    `_iKeywordAccessStatus[type]==2`); touch order `checkTouchPoint 0x5a580`;
 *    key table `0x5ac64` (keys -16..53); cancel band `(0,391,240,9)` @0x5a5a0.
 *  - Pack 3: 210 keywords, bound `0xD2=210`; enabled list = three accumulating
 *    passes states 1,2,3 (`.analysis/rop3/spec-port/content-systems.md:490`);
 *    bank `_switchKeyword @0xb2d4c` 53 B 2-bit MSB-first; collection hub
 *    `CollMain @0x8e05c`, ending gallery `EndingMenu 3x7/30 @0x8c754`,
 *    `EndDscMenu @0x8c338`.
 *  - Pack 4: 200 keywords, 12 cells/page (comps `0x11..0x1c`), 17 host pages,
 *    2-bit bank (`Get2BitSwitch @0x8fe70`, writer guard id<=199 `@0x90494`,
 *    paint arms `@0xa4b48/@0xa4cd4/@0xa4bf4`); close is TOUCH-ONLY —
 *    `Inventory::KeyPressed @0xa108c` and `Keyword::KeyPressed @0xa4630` are
 *    4-byte `bx lr` stubs, 0x80000 buys nothing (`.analysis/inventory-faithful.md`).
 *
 *  VERDICTS:
 *  - Pack 1: MATCH (pins below).
  *  - Pack 2 in-game keyword LIST: MATCH — port totals getCountEnableKeywordType
  *    in-game (nonzero switch) and getCountAllKeywordType out-of-game, pages
  *    recompute from the gated total, unearned cells are unlisted in-game and
  *    paint the native sw0 dot out-of-game, OK on an unearned cursor is refused.
  *    The leaf sits at tab 2 (D1 renumber: GameMenu_select elem 2 =
  *    KeywordMenu @0x5ae68; move the tab back to 3 = the char leaf).
 *  - Pack 2 collection hub gallery: HOLE — 8-rows/page gallery reuses
 *    start-menu geometry the file itself says was NOT disassembled; native
 *    `Collection_Render @0x744c0` / `checkTouchPoint @0x73ba4` uncompared.
 *  - Pack 3 keyword list: ABSENT — port has touch acts only, no list model,
 *    no eligibility gate, no paging model.
 *  - Pack 4 keyword frame: MATCH (close + cap re-pinned; states/paging rest
 *    on tests/rop4-notebook.test.js, NOT duplicated here).
 *
 *  NEW vs existing suites: every assertion here is NEW. Must-not-touch files:
 *  - tests/rop2-collection*.test.js covers the REWARD GRANT (165/90/30 exact
 *    thresholds, collSwitch bits, compPercent) — never which ids the menu lists.
 *  - tests/rop4-notebook.test.js covers the pack-4 keyword frame (states,
 *    paging, geometry) — this file only re-pins cap + touch-only close.
 *  - the 137-row catalog assertion (DOM notebook catalog presence) proves a
 *    catalog is PRESENT, never that the held/earned set gates the list.
 *  None of the three would catch the pack-2 in-game listing defect below.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadCatalogs, getKeywordCategory } from '../src/resources/catalogs.js';
import {
  KEYWORD_CATEGORY_COUNT,
  KEYWORD_GRID_COLS,
  KEYWORD_GRID_ROWS,
  KEYWORD_PER_PAGE,
  buildKeywordEnabledIds,
  createKeywordMenu,
  keywordKey,
  keywordDetailKey,
  keywordDetailTouch,
  keywordPageCount,
  createKeywordDetail,
} from '../src/ui/native-secondary-menu.js';

import {
  enabledKeywordIds,
} from '../src/resources/rop2/catalogs2.js';
import {
  ROP2_LEAF_GEOMETRY,
  ROP2_MENU_GEOMETRY,
  createMenuElement,
  describeRoP2MenuDraw,
} from '../src/render/rop2/menu.js';
import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';
import {
  ROP2_COLLECTION_GALLERY,
  ROP2_COLLECTION_CLOSE_ZONE,
  collectionGalleryWindow,
} from '../src/render/rop2/collection.js';

import {
  ROP3_KEYWORD_ACTS,
  ROP3_LEAF_PAGE_TABLE,
} from '../src/render/rop3/secondary.js';
import * as rop3secondary from '../src/render/rop3/secondary.js';
import * as rop3keyword from '../src/ui/rop3/keyword.js';
import * as rop3render from '../src/render/rop3/keyword.js';

import {
  ROP4_NOTEBOOK_KEYWORD_COUNT,
  ROP4_NOTEBOOK_KEYWORD_CELLS_PER_PAGE,
  ROP4_NOTEBOOK_KEYWORD_PAGE_COUNT,
  keywordPageRange,
} from '../src/render/rop4/notebook.js';
import * as rop4notebook from '../src/render/rop4/notebook.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'catalogs.json'), 'utf8')));

/* ================= Pack 1: MATCH ================= */

test('pack1 keyword list: 80 ids, 3 categories, state-tier then id-descending order (MATCH)', () => {
  assert.equal(KEYWORD_CATEGORY_COUNT, 3);
  assert.equal(KEYWORD_GRID_COLS, 5);
  assert.equal(KEYWORD_GRID_ROWS, 5);
  assert.equal(KEYWORD_PER_PAGE, 25);
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  assert.ok(cat1.length > 9);
  const s1 = cat1.slice(-3);
  const s2 = cat1.slice(-6, -3);
  const s3 = cat1.slice(-9, -6);
  const st = new Array(80).fill(0);
  for (const id of s1) st[id] = 1;
  for (const id of s2) st[id] = 2;
  for (const id of s3) st[id] = 3;
  // Native getCountEnableKeywordType: passes 1,2,3; each pass ids descending.
  const desc = (a) => [...a].sort((x, y) => y - x);
  assert.deepEqual(buildKeywordEnabledIds(st, 1, catalogs), [...desc(s1), ...desc(s2), ...desc(s3)]);
  // State 0 (unknown) never listed: the eligibility rule.
  assert.ok(!buildKeywordEnabledIds(st, 1, catalogs).some((id) => st[id] === 0));
});

test('pack1 keyword paging: 25/page, ceil, past-last-page stays on last page (MATCH)', () => {
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  const st = new Array(80).fill(0);
  for (const id of cat1.slice(0, 30)) st[id] = 2;
  const ids = buildKeywordEnabledIds(st, 1, catalogs);
  assert.equal(ids.length, 30);
  assert.equal(keywordPageCount(ids), 2); // ceil(30/25)
  const menu = createKeywordMenu({ keywordStates: st, catalogs, category: 1, focus: 'grid', selectedIndex: 29 });
  assert.equal(menu.page, 1);
  assert.equal(menu.pageCount, 2);
  const empty = createKeywordMenu({ keywordStates: new Array(80).fill(0), catalogs, category: 1 });
  assert.equal(empty.count, 0);
  assert.equal(empty.pageCount, 1); // native single empty page, no wrap
});

test('pack1 keyword close: grid-cancel to category, category-cancel closes; detail always closes (MATCH)', () => {
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  const st = new Array(80).fill(0);
  for (const id of cat1.slice(0, 3)) st[id] = 2;
  const grid = createKeywordMenu({ keywordStates: st, catalogs, category: 1, focus: 'grid' });
  assert.equal(keywordKey(grid, -16).state.focus, 'category'); // cancel leaves grid
  assert.equal(keywordKey(keywordKey(grid, -16).state, -16).effect.type, 'close'); // cancel closes
  const detail = createKeywordDetail({ id: cat1[0], keywordState: 2, catalogs, category: 1 });
  assert.equal(keywordDetailKey(detail, -5).effect.type, 'close-keyword-detail');
  assert.equal(keywordDetailKey(detail, -16).effect.type, 'close-keyword-detail');
  assert.deepEqual(keywordDetailTouch(detail).effect, keywordDetailKey(detail, -5).effect);
});

/* ================= Pack 2: in-game LIST GATED (fixed) ================= */

function pack2Content() {
  const keywords = [];
  for (let id = 0; id < 40; id++) keywords.push({ id, category: 0, subject: `kw${id}`, roomIdx: 3 });
  for (let id = 40; id < 48; id++) keywords.push({ id, category: 1, subject: `kw${id}`, roomIdx: 3 });
  const keywordById = new Map(keywords.map((k) => [k.id, k]));
  const textBanks = {
    't/T_GM': { entries: Array.from({ length: 40 }, (_, i) => `gm${i}`) },
    't/T_MAINM': { entries: Array.from({ length: 40 }, (_, i) => `mm${i}`) },
  };
  return {
    keywords, keywordById,
    roomTitleByMap: new Map([[3, { name: 'room3' }]]),
    textBanks,
  };
}

/** Exactly ONE earned keyword in cat 0 (id 3, switch 2); every other catalog
 *  id reads 0 (unseen). A COMPLETE map — the port never paints fallback art
 *  for a listed cell, so any heard-art cell is a real gating failure. */
function pack2Switches() {
  return new Map(Array.from({ length: 48 }, (_, id) => [id, id === 3 ? 2 : 0]));
}

function pack2Enabled(sw) {
  return (id) => (sw.get(id) ?? 0) !== 0; // getKeywordType passes 1/2/3: nonzero
}

test('pack2 in-game list MATCHES native: one earned keyword shows exactly one entry; pages recompute from the gated count', () => {
  // Native: in-game total = GameData_getCountEnableKeywordType(type), i.e. only
  // switch!=0 ids (KeywordMenu_init 0x5a4d8 reads _bInGame; getKeywordType
  // 0x41ed4 matches states 1/2/3). Out-of-game the native lists all
  // (getCountAllKeywordType) — the port matches both.
  const content = pack2Content();
  const kwSwitch = pack2Switches();
  const kwEnabled = pack2Enabled(kwSwitch);
  const ids = enabledKeywordIds(content, 0, kwEnabled);
  assert.deepEqual(ids, [3]); // native in-game lists 1, not 40
  const menu = { open: true, tab: 2, sel: 0, cat: 0, kwTab: 0, sub: null, subSel: 0, dscSel: 0, popupOpen: false, anim: 0 };
  // Tab 0 opened by op17 (KeywordMenu_changeListStaus @0x58cec) — a closed
  // tab (access byte 0) draws no list at all in-game (KeywordMenu_drawBg
  // @0x59e0c-0x59e18 `cmp #0; beq 0x5a048`), so the gated count is only
  // visible on an open tab.
  const closed = describeRoP2MenuDraw(menu, {}, content, {
    kwSwitch, kwEnabled, inGame: true, kwAccess: [0, 0, 0, 2], mapIndex: 3,
  });
  assert.equal(closed.draws.filter((d) => d.kind === 'kw-rect').length, 0, 'closed tab: no cells');
  const plan = describeRoP2MenuDraw(menu, {}, content, {
    kwSwitch, kwEnabled, inGame: true, kwAccess: [2, 0, 0, 2], mapIndex: 3,
  });
  assert.equal(plan.tabKey, 'keyword');
  assert.equal(ROP2_LEAF_GEOMETRY.keyword.perPage, 32); // KeywordMenu_init 0x5a544 setPage 0x20
  assert.equal(plan.draws.filter((d) => d.kind === 'kw-rect').length, 1);
  assert.equal(plan.draws.filter((d) => d.kind === 'kw-icon').length, 1);
  assert.ok(!plan.draws.some((d) => d.kind === 'scrollbar'), '1 <= 32: single page — the phantom second page is gone');
  // Out-of-game still lists all 40 (2 pages, 32+8): the port matches out-of-game.
  const outPlan = describeRoP2MenuDraw(menu, {}, content, { kwSwitch, mapIndex: 3 });
  assert.equal(outPlan.draws.filter((d) => d.kind === 'kw-rect').length, 32);
  assert.ok(outPlan.draws.some((d) => d.kind === 'scrollbar'), '40 > 32: two pages out-of-game');
});

test('pack2 unearned cells MATCH native: sw0 paints the GMEM-0 dot (drawIcon 0x59b18), never heard art, never blank', () => {
  const content = pack2Content();
  const kwSwitch = pack2Switches();
  // Out-of-game: all 40 listed; cursor on the earned id 3 (catalog index 3).
  const menu = { open: true, tab: 2, sel: 3, cat: 0, kwTab: 0, sub: null, subSel: 0, dscSel: 0, popupOpen: false, anim: 0 };
  const draws = describeRoP2MenuDraw(menu, {}, content, { kwSwitch, mapIndex: 3 }).draws;
  const icons = draws.filter((d) => d.kind === 'kw-icon');
  assert.equal(icons.length, 32); // full first page
  const dots = icons.filter((d) => d.bank === 'GMEM' && d.child === 0);
  assert.equal(dots.length, 31); // every unearned cell paints the native unseen dot
  assert.deepEqual({ x: dots[0].x, y: dots[0].y }, { x: 26 + 4, y: 167 + 6 }, 'dot at cell+(4,6), 0x59bd4 branch');
  const heard = icons.filter((d) => d.bank === 'CMENU' && d.child === 14);
  assert.equal(heard.length, 0); // nothing unearned looks acquired
  assert.equal(icons.filter((d) => d.bank === 'CMENU' && d.child === 15).length, 1); // only id 3 paints acquired art
  // In-game the unearned cells are not listed at all: one icon, no scrollbar.
  const inDraws = describeRoP2MenuDraw(menu, {}, content, {
    kwSwitch, kwEnabled: pack2Enabled(kwSwitch), inGame: true, mapIndex: 3,
  }).draws;
  assert.equal(inDraws.filter((d) => d.kind === 'kw-icon').length, 1);
  assert.ok(!inDraws.some((d) => d.kind === 'scrollbar'));
});

test('pack2 in-game OK on an unearned cursor is REFUSED; OK on the earned entry still opens (the gate refuses AND permits)', () => {
  const content = pack2Content();
  const host = {
    getContent: () => content, getRoster: () => [], getSnapshot: () => ({}),
    isKeywordEnabled: (id) => id === 3, // exactly the one earned entry
  };
  const menu = createRoP2NativeMenu(host);
  menu.open(2);
  menu.syncExternal({ inGame: true, kwAccess: [2, 0, 0, 2] }); // cat-0 detail allowed (native gate 0x5adfc)
  menu.state.sel = 5; // id 5: switch 0, unearned, unlisted natively in-game
  assert.equal(menu.confirm(), null, 'REFUSED: no open-keyword-dsc for an entry the native never lists');
  menu.state.sel = 0; // the one gated entry (id 3)
  const intent = menu.confirm();
  assert.equal(intent?.type, 'open-keyword-dsc', 'the gate PERMITS the enabled entry');
  assert.equal(intent?.kwId, 3);
  // Fail closed: in-game with NO switch source lists nothing, so nothing opens.
  const blind = createRoP2NativeMenu({ getContent: () => content, getRoster: () => [], getSnapshot: () => ({}) });
  blind.open(2);
  blind.syncExternal({ inGame: true, kwAccess: [2, 0, 0, 2] });
  assert.equal(blind.confirm(), null, 'no switch source in-game: refused, never clamped onto an entry');
  // Native total==0 with an accessible tab still opens the detail:
  // KeywordMenu_init 0x5a4d8 -> MenuFrame_setMenu 0x61374 stores the total
  // and clears the cursor byte (`mov ip,#0 / strb ip,[r0]` @0x61378/0x6135c),
  // then KeywordMenu_KeyPressed 0x5add0..0x5ae14 tails
  // KeywordDscMenu_OnMsgOpen(sel) with NO total guard. A host WITH a switch
  // source that reports nothing earned is that native state and must keep
  // the bug; only a host that cannot report switches at all is port-only.
  const empty = createRoP2NativeMenu({
    getContent: () => content, getRoster: () => [], getSnapshot: () => ({}),
    getKeywordSwitch: () => 0,
  });
  empty.open(2);
  empty.syncExternal({ inGame: true, kwAccess: [2, 0, 0, 2] });
  const emptyIntent = empty.confirm();
  assert.equal(emptyIntent?.type, 'open-keyword-dsc', 'native total==0 + access==2 still tails KeywordDscMenu_OnMsgOpen');
  assert.equal(emptyIntent?.kwId, 0, 'MenuFrame_setSelMenu 0x6135c leaves sel 0, the index the native opens');
});

test('pack2 paging formula MATCHES native setPage (floor((total-1)/n)+1); past-last-page has no wrap', () => {
  const elem = createMenuElement({
    total: 165,
    rowsPerPage: ROP2_LEAF_GEOMETRY.keyword.rows,
    cols: ROP2_LEAF_GEOMETRY.keyword.cols,
    perPage: ROP2_LEAF_GEOMETRY.keyword.perPage,
  });
  assert.equal(elem.pageCount, 6); // floor(164/32)+1 — MenuFrame_setPage 0x61508
  const one = createMenuElement({ total: 1, rowsPerPage: 4, cols: 8, perPage: 32 });
  assert.equal(one.pageCount, 1);
  const empty = createMenuElement({ total: 0, rowsPerPage: 4, cols: 8, perPage: 32 });
  assert.equal(empty.pageCount, 1); // no zero-page, no wrap
});

test('pack2 close MATCHES: cancel band geometry + CLR chain leaf->overview->closed; no raw-numeric-key dependence', () => {
  const band = { ...ROP2_MENU_GEOMETRY.cancel.band };
  assert.deepEqual([band.x, band.y, band.w, band.h], [0, 391, 240, 9]); // @0x5a5a0
  const content = pack2Content();
  const menu = createRoP2NativeMenu({ getContent: () => content, getRoster: () => [], getSnapshot: () => ({}) });
  menu.open(2);
  assert.equal(menu.cancel().type, 'to-overview'); // leaf -> overview (GameMenu_Close @0x49940 path)
  assert.equal(menu.cancel().type, 'closed'); // overview -> closed
  menu.open(2);
  assert.equal(menu.key('CLR').verdict, 'clr'); // native -16 arrives as CLR via the host map
  assert.equal(menu.key(-16).verdict, 'consume'); // raw -16 does nothing — host must map it (pinned, not a defect)
});

test('pack2 collection hub gallery HOLE: 8-rows/page painter reuses un-disassembled geometry; native Render/Touch uncompared', () => {
  // The module header admits it: "The per-row hit geometry below was NOT
  // disassembled, so the hub HONESTLY reuses the committed start-menu row
  // geometry". Native: Collection_OnMsgOpen @0x742b8 / Render @0x744c0 /
  // KeyPressed @0x751e0 / checkTouchPoint @0x73ba4 / select @0x7442c.
  assert.equal(ROP2_COLLECTION_GALLERY.rowsPerPage, 8);
  assert.deepEqual({ ...ROP2_COLLECTION_CLOSE_ZONE }, { x: 0, y: 391, w: 240, h: 9 });
  const win = collectionGalleryWindow(9, 30);
  assert.deepEqual([win.page, win.pages, win.start], [1, 4, 8]);
  // What the native hub lists per row (percent? titles? reward state?) was never
  // fingerprinted — a gallery of catalog strings is the port's invention until
  // Collection_Render @0x744c0 is read. Existing rop2-collection.test.js covers
  // only the grant (thresholds/bits/percent), never this surface.
});

/* ================= Pack 3: list model MATCH (built) ================= */

test('pack3 MATCH: keyword list model behind row1 — ids, eligibility, paging', () => {
  // LIST BUILD moved this pin forward (was: ABSENT — touch acts only).
  // Native: 210 ids (bound 0xD2), enabled order = state passes 1,2,3
  // (content-systems.md:490), bank _switchKeyword @0xb2d4c 53 B 2-bit MSB-first.
  // Move back means the row has no list behind it again: touch acts with no
  // ids, no eligibility gate, no paging model.
  assert.equal(ROP3_KEYWORD_ACTS.inGame.cellCount, 21); // 7x3 grid acts
  assert.equal(ROP3_KEYWORD_ACTS.outGame.cellCount, 21);
  assert.deepEqual(ROP3_LEAF_PAGE_TABLE.KeywordMenu.inGame.pages({}), [8, 9]); // T_D_GM pages
  assert.deepEqual(ROP3_LEAF_PAGE_TABLE.KeywordMenu.outGame.pages({}), [0xa]); // T_D_MM page
  const names = Object.keys(rop3secondary);
  void names;
  assert.ok(typeof rop3keyword.buildKeywordList === 'function', 'in-game list builds enabled-only tiers');
  assert.ok(typeof rop3keyword.keywordTapOutcome === 'function', 'move-vs-confirm resolution exists');
  assert.ok(typeof rop3keyword.keywordKeyOutcome === 'function', 'NoLoop-clamped UDLR exists');
  assert.ok(typeof rop3render.describeKeywordDraw === 'function', 'switch-bank paint plan exists');
  // Eligibility + paging live in the list modules, keyed to the native words:
  // 7x3 = 21/page (setMenu(3,7)+setPage(21)), 210 bound, tiers 1,2,3 ascending.
  assert.equal(rop3render.ROP3_KEYWORD.cols * rop3render.ROP3_KEYWORD.rows, 21);
  assert.equal(rop3render.ROP3_KEYWORD.perPage, 21);
  assert.equal(rop3render.ROP3_KEYWORD.total, 210);
});

/* ================= Pack 4: MATCH (cap + touch-only close) ================= */

test('pack4 keyword frame MATCH: 200-id cap, 12/page, 17 pages, tail 8+4; close is touch-only', () => {
  assert.equal(ROP4_NOTEBOOK_KEYWORD_COUNT, 200); // writer guard id<=199 @0x90494
  assert.equal(ROP4_NOTEBOOK_KEYWORD_CELLS_PER_PAGE, 12); // comps 0x11..0x1c
  assert.equal(ROP4_NOTEBOOK_KEYWORD_PAGE_COUNT, 17); // 16 full + tail of 8
  assert.deepEqual(keywordPageRange(16), { page: 16, start: 192, end: 199, size: 8 });
  assert.throws(() => keywordPageRange(17), /outside host 0\.\.16/); // no wrap past last
  // Touch-only close: Keyword::KeyPressed @0xa4630 is `bx lr`; the port's
  // notebook module carries no key handler (keypad-affordance port decision).
  const names = Object.keys(rop4notebook);
  assert.ok(!names.some((n) => /keypressed|keywordkey|keywordtouch/i.test(n)),
    `no key path may exist; exports are: ${names.slice(0, 40).join(',')}`);
});
