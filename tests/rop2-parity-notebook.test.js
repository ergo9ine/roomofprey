/** Pack-2 (RoP2) notebook keyword leaf — the _iKeywordAccessStatus gate,
 * pinned to the guest (.analysis/rop2/native/assets/guest/libroomofprey2.arm32):
 *   - writer: op17 EventMgr_onFunctions @0x3ed48 → KeywordMenu_changeListStaus
 *     @0x58cec (`strb r1,[_iKeywordAccessStatus, r0]`); new run {0,0,0,2}
 *     (GameData_initSwitch @0x4094c-0x40964);
 *   - KeywordMenu_drawBg @0x59e00-0x59e18: in-game, a tab whose byte is 0
 *     draws no list/scroll bar; its strip caption is T_GM[33] (@0x5a090);
 *   - KeywordMenu_KeyPressedInTab @0x5a9ac (key+0x10 table @0x5a9cc):
 *     OK/DOWN/'5'/'8' enter the list only if (in-game) byte > 1 (@0x5abdc
 *     `cmp #1; bls`) and the list is not empty; UP has no arm (@0x5aa08);
 *   - KeywordMenu_KeyPressed @0x5adfc: the detail opens in-game only for == 2;
 *   - KeywordMenu_checkTouchPoint @0x5a778: a category tap sets the type and
 *     re-inits — the focus byte _keyWordTab is not touched.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP2NativeMenu, KW_ACCESS_NEW_RUN } from '../src/ui/rop2/menu.js';
import { describeRoP2MenuDraw, ROP2_MENU_GEOMETRY } from '../src/render/rop2/menu.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

function content() {
  const keywords = [];
  for (let id = 0; id < 10; id += 1) keywords.push({ id, category: 0, subject: `kw${id}`, roomIdx: 3 });
  for (let id = 10; id < 14; id += 1) keywords.push({ id, category: 1, subject: `kw${id}`, roomIdx: 3 });
  return {
    keywords,
    keywordById: new Map(keywords.map((k) => [k.id, k])),
    roomTitleByMap: new Map([[3, { name: 'room3' }]]),
    textBanks: { 't/T_GM': { entries: Array.from({ length: 41 }, (_, i) => `gm${i}`) }, 't/T_MAINM': { entries: [] } },
  };
}
const earned = new Set([1, 11]);
function owner(kwAccess) {
  const c = content();
  const menu = createRoP2NativeMenu({
    getContent: () => c, getRoster: () => [], getSnapshot: () => ({}),
    isKeywordEnabled: (id) => earned.has(id),
  });
  menu.open(2);
  menu.syncExternal({ inGame: true, kwAccess });
  menu.state.kwTab = 1; // the category strip owns the cursor
  return menu;
}

test('guest words: the access-status writer, the new-run bytes and the three gates', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const w = (a) => BIN.readUInt32LE(a);
  assert.equal(w(0x3ed48), 0xeb0067e7, 'bl KeywordMenu_changeListStaus (op17)');
  assert.equal(w(0x58cfc), 0xe7c21000, 'strb r1,[r2,r0] into _iKeywordAccessStatus');
  assert.equal(w(0x40950), 0xe3a01002, 'mov r1,#2 — byte 3 = 2 on a new run');
  assert.equal(w(0x59e10), 0xe3530000, 'drawBg: cmp access,#0');
  assert.equal(w(0x5abdc), 0xe3520001, 'KeyPressedInTab: cmp access,#1');
  assert.equal(w(0x5abe0), 0x9affffcb, 'bls → no list focus');
  assert.equal(w(0x5adfc), 0xe3520002, 'KeyPressed: cmp access,#2 (detail)');
  assert.deepEqual([...KW_ACCESS_NEW_RUN], [0, 0, 0, 2]);
});

test('strip DOWN/OK: a closed (0) or heard-only (1) tab keeps the focus on the strip; an open (2) tab with entries enters the list', () => {
  let m = owner([0, 0, 0, 2]);
  m.move('down');
  assert.equal(m.state.kwTab, 1, 'byte 0: `bls` @0x5abe0 — no focus change');
  m = owner([1, 0, 0, 2]);
  m.confirm();
  assert.equal(m.state.kwTab, 1, 'byte 1 is still <= 1');
  m = owner([2, 0, 0, 2]);
  const v = m.confirm();
  assert.equal(m.state.kwTab, 0, 'byte 2 + a listed entry: _keyWordTab := 0 (@0x5ac04)');
  assert.deepEqual(v, { type: 'kw-focus-grid' });
  m = owner([0, 0, 2, 2]);
  m.state.cat = 2; // open but empty (no earned keyword of type 2)
  m.move('down');
  assert.equal(m.state.kwTab, 1, 'an empty list never takes the focus (keyWordMenu[1] > 0 @0x5abec)');
});

test('strip UP has no arm; LEFT/RIGHT cycle the type', () => {
  const m = owner([2, 2, 2, 2]);
  m.move('up');
  assert.deepEqual([m.state.cat, m.state.kwTab], [0, 1], 'UP (-1) → @0x5aa08 return');
  m.move('left');
  assert.equal(m.state.cat, 3, 'LEFT: type+3 %4 (@0x5abb0)');
  m.move('right');
  assert.equal(m.state.cat, 0, 'RIGHT: type+1 %4 (@0x5ab80)');
});

test('a category tap changes the type but not the focus (@0x5a778)', () => {
  const m = owner([2, 2, 2, 2]);
  m.touch(84 + 20 * 1 + 2, 129 + 3);
  assert.deepEqual([m.state.cat, m.state.kwTab], [1, 1], 'strip focus survives the tap');
  m.state.kwTab = 0;
  m.touch(84 + 20 * 0 + 2, 129 + 3);
  assert.deepEqual([m.state.cat, m.state.kwTab], [0, 0], 'grid focus survives the tap');
});

test('detail OK in-game needs byte == 2 (@0x5adfc)', () => {
  let m = owner([1, 0, 0, 2]);
  m.state.kwTab = 0;
  m.state.sel = 0;
  assert.equal(m.confirm(), null, 'byte 1: refused');
  m = owner([2, 0, 0, 2]);
  m.state.kwTab = 0;
  m.state.sel = 0;
  assert.equal(m.confirm()?.type, 'open-keyword-dsc');
});

test('painter: a closed in-game tab draws no cells and suppresses footer text', () => {
  const c = content();
  const kwSwitch = new Map(c.keywords.map((k) => [k.id, earned.has(k.id) ? 2 : 0]));
  const kwEnabled = (id) => earned.has(id);
  const base = { open: true, tab: 2, sel: 0, cat: 0, kwTab: 1, sub: null, subSel: 0, dscSel: 0, popupOpen: false, anim: 0 };
  const closed = describeRoP2MenuDraw(base, {}, c, { kwSwitch, kwEnabled, inGame: true, kwAccess: [0, 0, 0, 2], mapIndex: 3 });
  assert.equal(closed.draws.filter((d) => d.kind === 'kw-rect').length, 0);
  assert.ok(closed.draws.some((d) => d.kind === 'dsc-box'), 'draws bottom dsc box');
  assert.ok(!closed.draws.some((d) => d.kind === 'text'), 'closed category suppresses footer text (KeywordMenu_drawBg @0x5a140-0x5a14c)');
  const open = describeRoP2MenuDraw(base, {}, c, { kwSwitch, kwEnabled, inGame: true, kwAccess: [2, 0, 0, 2], mapIndex: 3 });
  assert.equal(open.draws.filter((d) => d.kind === 'kw-rect').length, 1, 'the one earned type-0 keyword');
  assert.ok(open.draws.some((d) => d.kind === 'text' && d.text === 'gm25'), 'caption T_GM[0x19+type] (@0x5a250)');
});

/* ---- short menus ('7'/'9'), the menu over a select popup, leaf pills ---- */

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';

function menuAt(tab, opts = {}) {
  const c = content();
  const menu = createRoP2NativeMenu({
    getContent: () => c, getRoster: () => [0, 1], getSnapshot: () => ({ inventory: [] }),
    isKeywordEnabled: (id) => earned.has(id),
  });
  menu.open(tab, opts);
  menu.syncExternal({ inGame: true, kwAccess: [2, 2, 2, 2] });
  return menu;
}
const PILL = (i) => [41 + 27 * i + 11, 12]; // selectUpSel zones (41+27i, 0, 23, 24)
const STRIP = (i) => [39 + 27 * i + 11, 200]; // GameMenu_checkTouchPoint strip zones

test('guest words: the short-menu routes, _isQuickIn readers, the select-popup filters, the Render clears', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const w = (a) => BIN.readUInt32LE(a);
  const pins = [
    [0x42e1c, 0xe3a00037, "quick cell 2 posts '7'"],
    [0x42e34, 0xe3a00039, "quick cell 3 posts '9'"],
    [0x44eb8, 0xea000001, "KeyProc table['7'] → @0x44ec4 (not the @0x44ef8 default)"],
    [0x44ec0, 0xeaffffff, "KeyProc table['9'] → @0x44ec4"],
    [0x4a0d4, 0xebffee2c, 'OpenShortMenu: bl GameMenu_SetQuick'],
    [0x47118, 0xebfffa23, 'selectUpSel: bl GameMenu_getQuick'],
    [0x4712c, 0xe3a000ff, 'selectUpSel: -1 while quick'],
    [0x594bc, 0xebffb13a, 'KeywordMenu_KeyClear: bl GameMenu_getQuick'],
    [0x594cc, 0xeaffc11b, 'KeyClear quick → b GameMenu_Close'],
    [0x5a9cc, 0xea00005b, 'KeyPressedInTab table[-16] → KeyClear (@0x5ab40)'],
    [0x2fcbc, 0xe8bd4010, "CharMenu '7'/-16 quick arm"],
    [0x2fcc0, 0xea00671e, '… b GameMenu_Close'],
    [0x2fd1c, 0xeb005722, 'CharMenu_Render: bl GameMenu_getQuick'],
    [0x2fd2c, 0x1a000004, '… bne past drawUpSel'],
    [0x5a84c, 0xe5d32000, 'KeywordMenu_Render: ldrb _keyWordTab'],
    [0x5a854, 0x13a02000, 'movne #0'],
    [0x5a858, 0x15c32000, 'strbne — the strip focus is cleared every frame'],
    [0x4a088, 0xe3a03001, 'OnMsgOpen(-1) over a select: elem[0] := 1'],
    [0x49fac, 0x03a02002, 'root L/R over a select: 1 → 2'],
    [0x49fb0, 0x13a02001, '… else 1'],
    [0x472c4, 0xe3530001, 'root strip over a select: cmp zone-1,#1'],
    [0x472c8, 0x9a000002, '… bls (zones 1/2 only)'],
    [0x47c50, 0xe3a00028, 'drawTitleIcon dim: change255Alpha(40)'],
    [0x47ec4, 0xe3a00032, 'drawUpSel dim: change255Alpha(50)'],
    [0x57af4, 0xebffbe4f, 'ItemMenu pill: bl GameMenu_select (one tap)'],
    [0x2f6ec, 0xeb005f51, 'CharMenu pill: bl GameMenu_select (one tap)'],
    [0x5a638, 0xebffb37e, 'KeywordMenu pill: bl GameMenu_select (one tap)'],
    [0x3da9c, 0xe5d333b0, 'drawSelect: ldrb STimer paused byte'],
    [0x3daa4, 0x1a00006a, '… bne → STimerPause(0)'],
    [0x3dc58, 0xebfff17f, 'bl EventMgr_STimerPause (resume)'],
  ];
  for (const [addr, word, why] of pins) assert.equal(w(addr), word, `${addr.toString(16)}: ${why}`);
});

test('short menus: CLR / subtitle / char "7" close the whole menu; the pill is dead; a plain leaf CLR goes to the root', () => {
  let m = menuAt(1, { quick: true });
  assert.deepEqual([m.state.installed, m.state.overview, m.state.quick], [1, false, true]);
  assert.deepEqual(m.touch(...PILL(2)).verdict, 'consume', 'selectUpSel answers -1 (@0x4712c): no install');
  assert.equal(m.state.installed, 1);
  assert.deepEqual(m.cancel(), { type: 'closed' }, 'CharMenu -16 quick → GameMenu_Close');
  assert.equal(m.isOpen(), false);
  assert.equal(m.state.quick, false, 'GameMenu_Close clears _isQuickIn');
  m = menuAt(1, { quick: true });
  assert.equal(m.key('7').verdict, 'short-close');
  assert.equal(m.isOpen(), false);
  m = menuAt(2, { quick: true });
  const r = m.touch(120, 106 + 8); // subtitle band → KeyClear
  assert.equal(r.intent.type, 'closed');
  assert.equal(m.isOpen(), false);
  m = menuAt(2);
  assert.equal(m.cancel().type, 'to-overview', 'non-quick KeyClear → GameMenu_SetElementFunc');
  assert.equal(menuAt(-1, { quick: true }).state.quick, false, 'only a leaf open is quick');
});

test('keyword strip focus: CLR is KeyClear (not a grid hop) and the Render prologue drops it', () => {
  let m = menuAt(2);
  m.state.kwTab = 1;
  assert.equal(m.cancel().type, 'to-overview', 'KeyPressedInTab -16 → KeyClear @0x5ab40');
  m = menuAt(2);
  m.state.sel = 0;
  m.move('up'); // first grid row: _keyWordTab := 1 (@0x5ae34)
  assert.equal(m.state.kwTab, 1);
  m.beginRender(); // KeywordMenu_Render @0x5a84c-0x5a858
  assert.equal(m.state.kwTab, 0, 'no drawn frame ever shows the strip focus');
  m.move('right');
  assert.deepEqual([m.state.cat, m.state.kwTab], [0, 0], 'RIGHT walks the grid (keyLeftRight), never the category');
});

test('S10-11: keyword category focus window on empty and populated lists (KeywordMenu_KeyPressed 0x5ae18 & KeywordMenu_Render 0x5a84c)', () => {
  // Empty category: category 2 is empty with [0, 0, 2, 2]
  const m = owner([0, 0, 2, 2]);
  m.state.cat = 2; // open but empty
  m.state.kwTab = 0;
  m.state.sel = 0;

  // 1. Up on row 0 in an empty category sets kwTab = 1 (KeywordMenu_KeyPressed @0x5ae18 lacks total > 0 check)
  m.move('up');
  assert.equal(m.state.kwTab, 1, 'empty category Up sets kwTab = 1');

  // 2. In the between-frame window (before scheduled render), Left cycles category 2 -> 1
  m.move('left');
  assert.equal(m.state.cat, 1, 'between-frame Left changes category');

  // 3. Render prologue clears kwTab back to 0 on scheduled render frame (KeywordMenu_Render @0x5a84c)
  m.beginRender({ scheduled: true });
  assert.equal(m.state.kwTab, 0, 'scheduled render clears kwTab to 0');

  // 4. Once kwTab is 0, Left/Right no longer cycles category
  m.move('left');
  assert.equal(m.state.cat, 1, 'cleared kwTab does not cycle category');

  // 5. Populated category with multiple rows: Up from row 2 (sel 16) moves to row 1 (sel 8) and stays in grid (kwTab = 0)
  const mPop = createRoP2NativeMenu({
    getContent: () => ({
      keywords: Array.from({ length: 20 }, (_, i) => ({ id: i, category: 0 })),
    }),
    isKeywordEnabled: () => true,
  });
  mPop.open(2);
  mPop.state.cat = 0;
  mPop.state.kwTab = 0;
  mPop.state.sel = 16;
  mPop.move('up');
  assert.equal(mPop.state.sel, 8, 'Up from sel 16 shifts to row 1 (sel 8)');
  assert.equal(mPop.state.kwTab, 0, 'Up from sel 16 keeps kwTab = 0');

  mPop.move('up');
  assert.equal(mPop.state.sel, 0, 'Up from sel 8 shifts to row 0 (sel 0)');
  assert.equal(mPop.state.kwTab, 0, 'Up from sel 8 keeps kwTab = 0');

  mPop.move('up');
  assert.equal(mPop.state.kwTab, 1, 'Up from row 0 (sel 0) sets kwTab = 1');
});

test('S10-V01: empty keyword list cursor movement and detail entry (KeywordMenu_KeyPressed 0x5ac30 & MenuFrame_keyLeftRight 0x612f4)', () => {
  // New-run keyword access: category 3 has access 2 (GameData_initSwitch @0x40950) with 0 enabled keywords
  const m = owner([0, 0, 0, 2]);
  m.open(2);
  m.syncExternal({ inGame: true, kwAccess: [0, 0, 0, 2] });
  m.state.cat = 3; // empty category with access 2
  m.state.kwTab = 0;
  m.state.sel = 0;

  // 1. Left on empty category wraps sel as unsigned byte (MenuFrame_shiftCurSel3 @0x6126c: -1 & 0xff = 255, then 254)
  m.move('left');
  assert.equal(m.state.sel, 255, 'first Left wraps sel to 255');
  m.move('left');
  assert.equal(m.state.sel, 254, 'second Left wraps sel to 254');
  m.move('right');
  assert.equal(m.state.sel, 255, 'Right from 254 returns to 255');
  m.move('right');
  assert.equal(m.state.sel, 0, 'Right from 255 wraps to 0');

  // 2. Right on empty category steps sel as unsigned byte (MenuFrame_shiftCurSel3 @0x6126c: 0 + 1 = 1, then 2)
  m.move('right');
  assert.equal(m.state.sel, 1, 'first Right steps sel to 1');
  m.move('right');
  assert.equal(m.state.sel, 2, 'second Right steps sel to 2');
  m.move('left');
  assert.equal(m.state.sel, 1, 'Left from 2 returns to 1');
  m.move('left');
  assert.equal(m.state.sel, 0, 'Left from 1 returns to 0');

  // 3. Down on empty category stays at current sel
  m.state.sel = 0;
  m.move('down');
  assert.equal(m.state.sel, 0, 'empty list Down stays at sel 0');

  // 4. OK on empty category with access == 2 enters detail for index 0 (KeywordMenu_KeyPressed @0x5add0)
  m.state.sel = 0;
  const res = m.confirm();
  assert.deepEqual(res, { type: 'open-keyword-dsc', kwId: 0, cat: 3 });
  assert.equal(m.state.sub, 'keyword-dsc');
  assert.equal(m.state.dscIdx, 0);

  // 5. In-game detail render for switch 0 uses empty text (unloaded bank 4, MenuFrame_ReleaseRes @0x63a94)
  const plan = describeRoP2MenuDraw(
    m.snapshot(),
    { inventory: [] },
    content(),
    { kwSwitch: new Map([[0, 0]]), seen: new Set(), inGame: true, kwList: [] },
  );
  const title = plan.draws.find((d) => d.kind === 'num-title');
  assert.ok(title);
  assert.equal(title.text, '', 'unloaded bank 4 produces empty title text');

  // 6. CLR returns to keyword list
  const cancelRes = m.cancel();
  assert.deepEqual(cancelRes, { type: 'close-sub', sub: 'keyword-dsc' });
  assert.equal(m.state.sub, null);
});

test('leaf pills install on ONE tap; the own zone and the sub-pages are inert', () => {
  const m = menuAt(0);
  assert.equal(m.touch(...PILL(0)).verdict, 'consume', 'ItemMenu: own zone 0 (@0x57ad8 ands; beq)');
  let r = m.touch(...PILL(3));
  assert.deepEqual([r.verdict, m.state.installed, m.state.tab], ['tab', 3, 3]);
  r = m.touch(...PILL(1));
  assert.deepEqual([r.verdict, m.state.installed], ['tab', 1]);
  m.state.sub = 'char-info';
  m.state.charId = 0;
  assert.equal(m.touch(...PILL(2)).verdict, 'consume', 'CharInfoMenu_checkTouchPoint never calls selectUpSel');
  assert.equal(m.state.installed, 1);
});

test('over a select popup: root at elem[0] = 1, L/R toggle 1 <-> 2, only zones 1/2 answer', () => {
  const m = menuAt(-1, { selectPopup: true });
  assert.deepEqual([m.state.overview, m.state.tab, m.state.selectPopup], [true, 1, true], 'OnMsgOpen @0x4a088');
  m.key('right');
  assert.equal(m.state.tab, 2);
  m.key('right');
  assert.equal(m.state.tab, 1, 'toggle, never 3');
  m.key('left');
  assert.equal(m.state.tab, 2);
  assert.equal(m.touch(...STRIP(0)).verdict, 'consume', 'zone 0 cleared (@0x472cc)');
  assert.equal(m.touch(...STRIP(4)).verdict, 'consume');
  assert.equal(m.state.overview, true);
  assert.equal(m.touch(...STRIP(1)).verdict, 'strip-tab-move');
  assert.equal(m.touch(...STRIP(1)).verdict, 'strip-tab');
  assert.equal(m.state.installed, 1);
  assert.equal(m.touch(...PILL(0)).verdict, 'consume', 'selectUpSel over a select: zone 0 → -1');
  assert.equal(m.touch(...PILL(2)).verdict, 'tab');
  assert.equal(m.state.installed, 2);
  m.close();
  assert.equal(m.state.selectPopup, false);
  assert.equal(menuAt(-1).state.tab, 0, 'a plain open keeps elem[0] = 0 (@0x4a080)');
});

test('painter: no pill on the sub-pages or a short-menu char list; select-popup icons dim 40% / 50%', () => {
  const c = content();
  const base = { open: true, tab: 1, installed: 1, overview: false, sel: 0, cat: 0, kwTab: 0, sub: null, subSel: 0, dscSel: 0, popupOpen: false, anim: 0 };
  const pills = (menu) => describeRoP2MenuDraw(menu, { inventory: [] }, c, { rosterIds: [0, 1], inGame: true }).draws.filter((d) => d.kind === 'up-pill' || d.kind === 'up-tab-icon');
  assert.equal(pills(base).length, 7, 'CharMenu_Render draws drawUpSel (pill + 6 icons)');
  assert.equal(pills({ ...base, quick: true }).length, 0, 'CharMenu_Render skips it while quick (@0x2fd2c)');
  assert.equal(pills({ ...base, tab: 2, installed: 2, quick: true }).length, 7, 'KeywordMenu_Render @0x5a864 draws it regardless');
  assert.equal(pills({ ...base, sub: 'char-info' }).length, 0, 'CharInfoMenu_Render @0x2f438 has no drawUpSel');
  assert.equal(pills({ ...base, tab: 2, installed: 2, sub: 'keyword-dsc' }).length, 0, 'KeywordDscMenu_Render @0x5980c has no drawUpSel');
  const leafIcons = pills({ ...base, selectPopup: true }).filter((d) => d.kind === 'up-tab-icon');
  assert.deepEqual(leafIcons.map((d) => d.alpha255 ?? 255), [127, 255, 255, 127, 127, 127], 'drawUpSel: DM_change255Alpha(50) = 127');
  const root = describeRoP2MenuDraw({ ...base, overview: true, selectPopup: true }, { inventory: [] }, c, { inGame: true }).draws.filter((d) => d.kind === 'tab-icon');
  assert.deepEqual(root.map((d) => d.alpha255 ?? 255), [102, 255, 255, 102, 102, 102], 'drawTitleIcon: DM_change255Alpha(40) = 102');
  assert.ok(pills(base).every((d) => d.alpha255 === undefined), 'no dim without a select popup');
});

test('select STimer: the first frame that draws the select again resumes a menu pause, charging nothing', () => {
  const s = new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP2_PACK, clearCount: 0 });
  s.funcQueue = [{ id: 0, pc: 0, instructions: [{ opcode: 64, operands: Uint8Array.from([15, 0, 1, 2, 3, 40, 41, 42]), offset: 0 }] }];
  s.pump();
  assert.equal(s.wait, 'select');
  s.advanceGameTime(2000);
  assert.equal(s.select.timerElapsedMs, 2000);
  assert.equal(s.setSelectTimerPaused(true), true); // the menu opened over it (@0x3d330)
  // (no VM frames while the menu owns the screen) — then any close: CLR, short-menu close
  assert.equal(s.advanceGameTime(50), null);
  assert.equal(s.select.timerPaused, false, 'drawSelect @0x3daa4 → STimerPause(0)');
  assert.equal(s.select.timerElapsedMs, 2000, 'the resumed base charges this frame nothing');
  s.advanceGameTime(50);
  assert.equal(s.select.timerElapsedMs, 2050);
});

/* ---- notebook keyword order, numbering, portraits, touch (NMM-001, F-E, F-F, F-G, F-H, F-M, F-O; F-K REFUTED) ----
 * In-game _enAbledKeywordIdx order (F-E): GameData_getCountEnableKeywordType
 * @0x41f8c runs three passes of GameData_getKeywordType @0x41ed4 with states
 * 1,2,3 (@0x41f98/@0x41fac/@0x41fc4), each scanning ids 164->0 descending
 * (r7=0xa4 @0x41ef0, sub @0x41f00/@0x41f5c, strh @0x41f58): net
 * [sw1 desc][sw2 desc][sw3 desc]. The hub (getCountAllKeywordType @0x41e44:
 * r4=0 @0x41e4c, add @0x41e84, strh @0x41ea8) scans 0->164 ascending.
 * Detail number (F-F): both KeywordDscMenu_drawText branches pass
 * ldrb [_keyWordMenu] (@0x59698/@0x5973c; GOT @0x8c334 -> 0xa2ca8), the list
 * cursor, and KeywordMenu_drawTitle adds 1 (@0x59504): number = sel+1.
 * Same-room (NMM-001): Map_eventSceneInfo @0x5de70 stores header byte 3 as
 * map+0x20 (@0x5de94 ldrb / @0x5de98 strb); Map_getMapIndex @0x5d204 returns
 * it (@0x5d234 ldrsb); drawIcon (@0x59b64) and the footer (@0x5a2dc-0x5a2fc)
 * compare it to ItemData_getKeywordRoomIdx @0x56a58.
 * Portrait action (F-H): CharInfoMenu_drawBg @0x2ee84: 23 iff _bInGame!=0 and
 * getSwitchChar==2 (@0x2eec4-0x2eecc), else 22 (@0x2eed4); ids 0/4 with
 * getSwitchShowHero==0 overwrite 24 (@0x2f3fc-0x2f404). The getter
 * (@0x40be8) reads bank[id==4] (@0x40c14), 0 for other ids.
 * Strip/grid focus (F-G): the enter-list arm (@0x5abf8-0x5ac04) and the grid
 * UP arm (@0x5ae18-0x5ae34) write ONLY the _keyWordTab focus byte; the grid
 * cursor is untouched (strip L/R re-run KeywordMenu_init @0x5aba8 instead).
 * Grid tap (F-O): ProcessTouchTable @0x618d8 writes the cursor only when the
 * cell differs (@0x61ac8 strbne) and posts -5 on the equal tap (@0x61adc);
 * KeywordMenu_KeyPressed forwards -5 by focus (@0x5ad80 b InTab): strip
 * focus runs the enter-list arm, grid focus opens the detail.
 * Detail touch (F-M): KeywordDscMenu_checkTouchPoint tests the illustration
 * latch (@0x58dd4-0x58df4) and the img corner (0,H-14,27,14: w @0x58e28,
 * h @0x58e38, zone @0x58e44) BEFORE selectClear (@0x58e50).
 * F-K is REFUTED below (no edge-box / box-0x21 for closed tabs) and needs
 * no code change; the closed+empty grid case is pinned as already-correct.
 */

test('guest words: tiered-descending in-game list, ascending hub list, cursor-numbered detail, room-id compare, portrait arms, focus-only writes, touch order', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const w = (a) => BIN.readUInt32LE(a);
  const pins = [
    [0x41ef0, 0xe3a070a4, 'getKeywordType: mov r7,#0xa4 (scan 164->0)'],
    [0x41f98, 0xe3a02001, 'getCountEnable: pass state 1'],
    [0x41fac, 0xe3a02002, 'getCountEnable: pass state 2'],
    [0x41fc4, 0xe3a02003, 'getCountEnable: pass state 3'],
    [0x41e4c, 0xe3a04000, 'hub getCountAll: mov r4,#0 (scan 0->164)'],
    [0x5973c, 0xe5d32000, 'drawText: ldrb r2,[r3] (list cursor into drawTitle)'],
    [0x59504, 0xe2822001, 'drawTitle: add r2,r2,#1 (number = sel+1)'],
    [0x5de94, 0xe5d03003, 'eventSceneInfo: ldrb header byte 3'],
    [0x5de98, 0xe5c13020, 'eventSceneInfo: strb map+0x20'],
    [0x5d234, 0xe1d302d0, 'getMapIndex: ldrsb [r3,#0x20]'],
    [0x59b64, 0xe1500c49, 'drawIcon: cmp mapIndex,roomIdx'],
    [0x2eecc, 0x03a06017, 'drawBg: moveq r6,#0x17 (23, sw==2 in-game)'],
    [0x2eed4, 0xe3a06016, 'drawBg: mov r6,#0x16 (22 default)'],
    [0x2f404, 0x03a06018, 'drawBg: moveq r6,#0x18 (24, unseen hero)'],
    [0x40c14, 0xe7d30000, 'getSwitchShowHero: ldrb [bank,id==4]'],
    [0x5ac00, 0xe3a02000, 'enter-list: mov r2,#0'],
    [0x5ac04, 0xe5c32000, 'enter-list: strb focus (only write)'],
    [0x5ae30, 0xe3a02001, 'grid UP: mov r2,#1'],
    [0x5ae34, 0xe5c32000, 'grid UP: strb focus (only write)'],
    [0x61ac8, 0x15c46000, 'touchTable: strbne cursor (unequal tap only)'],
    [0x61adc, 0xe3e00004, 'touchTable: mvn r0,#4 (equal tap posts -5)'],
    [0x5ad80, 0xeaffff09, 'KeyPressed: focus!=0 b KeyPressedInTab'],
    [0x58e28, 0xe3a0c01b, 'dscTouch: img corner w 0x1b'],
    [0x58e38, 0xe3a0c00e, 'dscTouch: img corner h 0x0e'],
    [0x58e44, 0xeb000b00, 'dscTouch: bl isPointInZone (img, BEFORE cancel)'],
    [0x58e50, 0xeb002374, 'dscTouch: bl selectClear (cancel, AFTER img)'],
  ];
  for (const [addr, word, why] of pins) assert.equal(w(addr), word, `${addr.toString(16)}: ${why}`);
});

function tieredContent() {
  // Category 3 with mixed switch tiers; rooms spread so the painted order is
  // observable through the same-room rect colours.
  const keywords = [];
  for (let id = 0; id <= 6; id += 1) {
    keywords.push({ id, category: 3, subject: `kw${id}`, roomIdx: id, imgIdx: -1 });
  }
  return {
    keywords,
    keywordById: new Map(keywords.map((k) => [k.id, k])),
    roomTitleByMap: new Map(),
    textBanks: { 't/T_GM': { entries: Array.from({ length: 41 }, (_, i) => `gm${i}`) }, 't/T_MAINM': { entries: [] } },
  };
}

function tieredMenu(swById, cat = 3) {
  const c = tieredContent();
  const menu = createRoP2NativeMenu({
    getContent: () => c, getRoster: () => [], getSnapshot: () => ({}),
    isKeywordEnabled: (id) => (swById.get(id) ?? 0) !== 0,
    getKeywordSwitch: (id) => swById.get(id) ?? 0,
  });
  menu.open(2);
  menu.syncExternal({ inGame: true, kwAccess: [2, 2, 2, 2] });
  menu.state.cat = cat;
  return menu;
}

function kwIdAt(menu, pos) {
  // Read list position `pos` through the native OK path (confirm opens
  // KeywordDscMenu for the cursor entry): no access to the private list.
  menu.state.sel = pos;
  menu.state.kwTab = 0;
  menu.state.sub = null;
  menu.state.dscIdx = null;
  const intent = menu.confirm();
  assert.equal(intent?.type, 'open-keyword-dsc', `position ${pos} opens`);
  return intent.kwId;
}

test('F-E: the in-game list is [sw1 desc][sw2 desc][sw3 desc]; the hub stays catalog-ascending', async () => {
  const { orderInGameKeywordIds } = await import('../src/game/rop2/collection.js');
  const sw = new Map([[0, 3], [1, 2], [2, 3], [3, 2], [4, 3], [5, 1], [6, 0]]);
  assert.deepEqual(orderInGameKeywordIds([0, 1, 2, 3, 4, 5, 6], (id) => sw.get(id) ?? 0), [5, 3, 1, 4, 2, 0]);
  assert.deepEqual(orderInGameKeywordIds([0, 1, 2, 3, 4, 5, 6], () => 2), [6, 5, 4, 3, 2, 1, 0], 'one tier: pure descending (@0x41ef0 r7=0xa4)');
  // A fresh run: scene-0 chunks 25/26 acquire cat-3 ids 0-6 at state 2 —
  // position 0 is id 6 natively, id 0 in the ascending port.
  const m = tieredMenu(new Map([[0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2]]));
  m.state.sel = 0;
  m.state.kwTab = 0;
  assert.equal(m.confirm()?.kwId, 6, 'OK opens the wrong entry while ascending');
  // Mixed tiers through the model.
  const m2 = tieredMenu(sw);
  assert.deepEqual([kwIdAt(m2, 0), kwIdAt(m2, 1), kwIdAt(m2, 2), kwIdAt(m2, 3), kwIdAt(m2, 4), kwIdAt(m2, 5)], [5, 3, 1, 4, 2, 0]);
  // Out-of-game keeps catalog ascending (hub getCountAllKeywordType @0x41e44).
  const hub = tieredMenu(sw);
  hub.syncExternal({ inGame: false });
  hub.state.sel = 0;
  hub.state.kwTab = 0;
  assert.equal(hub.confirm()?.kwId, 0, 'hub position 0 is catalog id 0');
});

test('F-E painter: in-game rect order follows the tiers (same-room colours); hub order untouched', () => {
  const c = {
    keywords: [
      { id: 0, category: 0, subject: 'k0', roomIdx: 0, imgIdx: -1 },
      { id: 1, category: 0, subject: 'k1', roomIdx: 0, imgIdx: -1 },
      { id: 2, category: 0, subject: 'k2', roomIdx: 1, imgIdx: -1 },
    ],
    keywordById: new Map(),
    roomTitleByMap: new Map(),
    textBanks: { 't/T_GM': { entries: Array.from({ length: 41 }, (_, i) => `gm${i}`) }, 't/T_MAINM': { entries: [] } },
  };
  c.keywordById = new Map(c.keywords.map((k) => [k.id, k]));
  const kwSwitch = new Map([[0, 2], [1, 2], [2, 2]]);
  const base = { open: true, tab: 2, sel: 0, cat: 0, kwTab: 0, sub: null, subSel: 0, dscSel: 0, popupOpen: false, anim: 0 };
  const game = describeRoP2MenuDraw(base, {}, c, { kwSwitch, kwEnabled: () => true, inGame: true, kwAccess: [2, 2, 2, 2], mapIndex: 1 });
  assert.deepEqual(game.draws.filter((d) => d.kind === 'kw-rect').map((d) => d.rgb), ['#cea35d', '#1e2217', '#1e2217'], 'descending [2,1,0]: selected same-room first');
  const hub = describeRoP2MenuDraw(base, {}, c, { kwSwitch, mapIndex: 1 });
  assert.deepEqual(hub.draws.filter((d) => d.kind === 'kw-rect').map((d) => d.rgb), ['#959595', '#1e2217', '#342917'], 'hub keeps catalog [0,1,2]');
});

test('F-F: the keyword detail number is the list position (sel+1), the subject still the catalog id', () => {
  const c = tieredContent();
  const kwSwitch = new Map([[0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2]]);
  const dsc = (sel, dscIdx) => describeRoP2MenuDraw(
    { open: true, tab: 2, installed: 2, sel, cat: 3, kwTab: 0, sub: 'keyword-dsc', dscIdx, subSel: 0, dscSel: 0, popupOpen: false, anim: 0 },
    {}, c, { kwSwitch, kwEnabled: () => true, inGame: true, kwAccess: [2, 2, 2, 2], mapIndex: 3 },
  ).draws.find((d) => d.kind === 'num-title');
  const first = dsc(0, 6);
  assert.equal(first.number, 0, 'id 6 at position 0 paints 01. (@0x5973c cursor, @0x59504 +1)');
  assert.equal(first.text, 'kw6', 'subject/body lookup keeps the catalog id');
  assert.equal(dsc(2, 4).number, 2, 'position wins over the catalog id');
});

test('NMM-001: the same-room indicator compares the ROOM id; the host passes Map_getMapIndex, not the scene id', () => {
  const keywords = [{ id: 39, category: 1, subject: 'kw39', roomIdx: 3, imgIdx: -1 }];
  const c = {
    keywords, keywordById: new Map(keywords.map((k) => [k.id, k])),
    roomTitleByMap: new Map([[3, { name: 'room3' }]]),
    textBanks: { 't/T_GM': { entries: Array.from({ length: 41 }, (_, i) => `gm${i}`) }, 't/T_MAINM': { entries: [] } },
  };
  const base = { open: true, tab: 2, sel: 0, cat: 1, kwTab: 0, sub: null, subSel: 0, dscSel: 0, popupOpen: false, anim: 0 };
  const extra = { kwSwitch: new Map([[39, 2]]), kwEnabled: () => true, inGame: true, kwAccess: [2, 2, 2, 2] };
  const room = describeRoP2MenuDraw(base, {}, c, { ...extra, mapIndex: 3 }).draws.find((d) => d.kind === 'kw-rect');
  const scene = describeRoP2MenuDraw(base, {}, c, { ...extra, mapIndex: 7 }).draws.find((d) => d.kind === 'kw-rect');
  assert.equal(room.rgb, '#cea35d', 'room 3 == roomIdx 3: same-room');
  assert.equal(scene.rgb, '#959595', 'scene 7 != roomIdx 3: other-room styling (the shipped bug)');
  const app = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(app, /mapIndex: rop2\.session\.rop2RoomId \?\? sessionSnap\?\.mapId/, 'the notebook passes the scene-header room id (Map_getMapIndex @0x5d204), keeping scene ids for scene-keyed lookups');
  assert.ok(!/mapIndex: sessionSnap\?\.mapId/.test(app), 'no scene-keyed mapIndex remains on the notebook path');
});

test('F-H: the profile portrait action is 23 for sw==2 in-game, 24 for the unseen hero (wins), else 22', async () => {
  const { roP2ProfilePortraitAction } = await import('../src/ui/rop2/menu.js');
  const act = (o) => roP2ProfilePortraitAction(o);
  assert.equal(act({ inGame: true, charId: 3, switchChar: 2, showHero: 0 }), 23, 'known in-game char (@0x2eecc)');
  assert.equal(act({ inGame: true, charId: 3, switchChar: 1, showHero: 0 }), 22, 'default (@0x2eed4)');
  assert.equal(act({ inGame: true, charId: 0, switchChar: 2, showHero: 0 }), 24, 'unseen hero wins over 23 (@0x2f404)');
  assert.equal(act({ inGame: true, charId: 0, switchChar: 2, showHero: 1 }), 23, 'seen hero keeps 23');
  assert.equal(act({ inGame: true, charId: 4, switchChar: 1, showHero: 0 }), 24, 'id 4 unseen');
  assert.equal(act({ inGame: false, charId: 0, switchChar: 2, showHero: 0 }), 24, 'hub: 22 except the 24 arm');
  assert.equal(act({ inGame: false, charId: 3, switchChar: 2, showHero: 0 }), 22, 'hub never 23');
  // The painter honors the host action.
  const c = content();
  c.chars = [{ id: 0, name: 'n', job: 'j', sex: 0, age: 1, height: 1 }];
  c.charById = new Map(c.chars.map((ch) => [ch.id, ch]));
  const portrait = (charAction) => describeRoP2MenuDraw(
    { open: true, tab: 1, installed: 1, sel: 0, sub: 'char-info', charId: 0, subSel: 0, dscSel: 0, popupOpen: false, anim: 0 },
    {}, c, { rosterIds: [0], inGame: true, charAction },
  ).draws.find((d) => d.kind === 'ci-portrait');
  assert.equal(portrait(23).action, 23);
  assert.equal(portrait(24).action, 24);
  assert.equal(portrait(undefined).action, 22, 'unset stays 22 (hub default)');
  const app = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(app, /roP2ProfilePortraitAction\(\{ inGame: true, charId/, 'the host computes the in-game action and passes extra.charAction');
});

test('F-G: strip->grid entry keeps the grid cursor; strip L/R and category taps still reset it', () => {
  const c = content();
  const menu = createRoP2NativeMenu({
    getContent: () => c, getRoster: () => [], getSnapshot: () => ({}),
    isKeywordEnabled: () => true,
  });
  menu.open(2);
  menu.syncExternal({ inGame: true, kwAccess: [2, 2, 2, 2] });
  menu.state.sel = 5;
  menu.move('up'); // first grid row -> strip focus (@0x5ae34)
  assert.deepEqual([menu.state.sel, menu.state.kwTab], [5, 1], 'UP writes the focus byte only');
  menu.move('down'); // no render between: the enter-list arm (@0x5abf8-0x5ac04)
  assert.deepEqual([menu.state.sel, menu.state.kwTab], [5, 0], 'DOWN writes the focus byte only (no sel reset)');
  menu.state.sel = 5;
  menu.state.kwTab = 1;
  menu.move('left'); // strip L/R re-run KeywordMenu_init (@0x5aba8)
  assert.equal(menu.state.sel, 0, 'category change resets the cursor');
  menu.state.sel = 5;
  menu.touch(84 + 20 * 1 + 2, 129 + 3); // category tap: type + init (@0x5a778)
  assert.equal(menu.state.sel, 0, 'category tap resets the cursor');
});

test('F-O: a grid tap writes the cursor only; the re-tap posts OK through the focus dispatch', () => {
  const c = content();
  const fresh = () => {
    const menu = createRoP2NativeMenu({
      getContent: () => c, getRoster: () => [], getSnapshot: () => ({}),
      isKeywordEnabled: () => true,
    });
    menu.open(2);
    menu.syncExternal({ inGame: true, kwAccess: [2, 2, 2, 2] });
    return menu;
  };
  // UP to the strip, then tap the SELECTED cell with no paint between:
  // native posts -5 (equal tap @0x61adc) into the focus dispatch (@0x5ad80),
  // i.e. the enter-list arm — focus to the grid, never a bare focus write.
  let m = fresh();
  m.state.sel = 5;
  m.state.kwTab = 1;
  let r = m.touch(26 + 24 * 5 + 10, 167 + 10);
  assert.equal(r.verdict, 'kw-cell');
  assert.deepEqual([m.state.sel, m.state.kwTab], [5, 0]);
  assert.deepEqual(r.intent, { type: 'kw-focus-grid' }, 'equal tap = OK through the strip dispatch (not a silent focus move)');
  // An unequal tap moves the cursor and leaves the strip focus standing.
  m = fresh();
  m.state.sel = 5;
  m.state.kwTab = 1;
  r = m.touch(26 + 24 * 3 + 10, 167 + 10);
  assert.equal(r.verdict, 'kw-cell');
  assert.deepEqual([m.state.sel, m.state.kwTab], [3, 1], 'ProcessTouchTable touches the cursor only (@0x61ac8 strbne)');
  assert.equal(r.intent, null);
  // Grid focus re-tap still opens the detail.
  m = fresh();
  m.state.sel = 5;
  m.state.kwTab = 0;
  r = m.touch(26 + 24 * 5 + 10, 167 + 10);
  assert.equal(r.intent?.type, 'open-keyword-dsc');
});

test('F-M: the keyword-dsc illustration corner wins over the cancel band (img checks run before selectClear)', () => {
  const keywords = [{ id: 9, category: 0, subject: 'kw9', roomIdx: 3, imgIdx: 4 }];
  const c = {
    keywords, keywordById: new Map(keywords.map((k) => [k.id, k])),
    roomTitleByMap: new Map(), textBanks: { 't/T_GM': { entries: [] }, 't/T_MAINM': { entries: [] } },
  };
  const fresh = () => {
    const menu = createRoP2NativeMenu({
      getContent: () => c, getRoster: () => [], getSnapshot: () => ({}),
      isKeywordEnabled: () => true,
    });
    menu.open(2);
    menu.syncExternal({ inGame: true, kwAccess: [2, 2, 2, 2] });
    menu.state.kwTab = 0;
    menu.state.sel = 0;
    assert.equal(menu.confirm()?.type, 'open-keyword-dsc');
    return menu;
  };
  // (10,395) sits in BOTH the img corner (0,386,27,14) and the cancel band
  // (0,391,240,9): native opens the illustration (@0x58e44 before @0x58e50).
  let m = fresh();
  let r = m.touch(10, 395);
  assert.equal(r.verdict, 'kw-img');
  assert.deepEqual(r.intent, { type: 'kw-img', img: 4 });
  // While the illustration stands any tap posts '0' (@0x58dd4-0x58df4) —
  // even on the cancel band.
  r = m.touch(10, 395);
  assert.equal(r.verdict, 'kw-img');
  assert.deepEqual(r.intent, { type: 'kw-img', img: null }, 'the latch releases, the menu does not cancel');
  // Off-corner cancel taps still cancel.
  m = fresh();
  r = m.touch(120, 395);
  assert.equal(r.verdict, 'cancel');
});

test('F-K REFUTED: a closed+empty grid-focus tab draws the bare dsc-box natively (no edge-box, no box-0x21)', () => {
  // KeywordMenu_drawBg is called only by Render (@0x5a87c, the sole xref),
  // after the focus clear (@0x5a84c-0x5a858): the footer always takes the
  // grid path. Closed+empty reaches @0x5a238 -> @0x5a0a4 -> @0x5a0f8, which
  // draws MenuFrame_drawItemDscBox (@0x5a114 bl 0x628cc — the dsc-box, NOT
  // an edge-box), then the access gate (@0x5a140-0x5a14c) returns with no
  // text. @0x5a0cc is a type load and @0x5a090 is T_GM[33] text on the
  // paint-dead strip path — there is no edge-box and no box-0x21 here, so
  // the port's bare dsc-box already matches. Pinned against future "fixes".
  const c = content();
  const kwSwitch = new Map(c.keywords.map((k) => [k.id, 0]));
  const base = { open: true, tab: 2, sel: 0, cat: 1, kwTab: 0, sub: null, subSel: 0, dscSel: 0, popupOpen: false, anim: 0 };
  const draws = describeRoP2MenuDraw(base, {}, c, { kwSwitch, kwEnabled: () => false, inGame: true, kwAccess: [0, 0, 0, 2], mapIndex: 3 }).draws;
  assert.equal(draws.filter((d) => d.kind === 'kw-rect').length, 0);
  assert.equal(draws.filter((d) => d.kind === 'dsc-box').length, 1);
  assert.equal(draws.some((d) => d.kind === 'edge-box'), false, 'no edge-box on a closed tab');
  assert.equal(draws.filter((d) => d.kind === 'text' || d.kind === 'num-title').length, 0, 'the access gate (@0x5a14c) returns before any footer text');
});

test('host wiring (source): quick cells and 7/9 keys open the short menus; the menu over a select carries the popup flag', () => {
  const app = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(app, /if \(code === 0x37 \|\| code === 0x39\) return later\([\s\S]{0,100}?openRoP2ShortMenu/, 'quick cells 7/9 open short menus via KeyProc');
  assert.match(app, /\(key === '7' \|\| key === '9'\)\)[\s\S]{0,700}?openRoP2ShortMenu\(key\)/, "'7'/'9' keys, idle and over a select");
  assert.match(app, /async function openRoP2ShortMenu\(key\)[\s\S]{0,1400}?setSelectTimerPaused'\)\.call\(rop2\.session, true\)[\s\S]{0,200}?openRoP2SelectMenuOverSelect\(tab, \{ quick: true \}\)/);
  assert.match(app, /rop2Menu\.open\(tab, \{ quick, selectPopup: true \}\)/, 'the menu over a select knows it (isSelectPopup)');
  assert.match(app, /rop2Menu\.beginRender\(\{ scheduled \}\);[\s\S]{0,2000}?const ops = describeRoP2MenuDraw\(/, 'the Render prologue runs before every drawn menu frame');
});

test('host wiring: [S03-05] in-game menu advances room tick on each frame (GameMenu_drawBack @0x4803c-0x48048)', () => {
  const app = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(
    app,
    /if\s*\(\s*rop2Menu\.isOpen\(\)\s*\)\s*\{[\s\S]{0,900}?if\s*\(\s*rop2GameStarted\s*\)\s*rop2\.advanceRoomTick\(\)/,
    'menu frame advances room tick under in-game flag (Map_drawMap @0x48048)',
  );
});

test('S12-02: Keyword scrollbar hit zones and page movement differ (MenuFrame_touchScrollBar @0x61820 & KeywordMenu_checkTouchPoint @0x5a580)', () => {
  const keywords = [];
  for (let id = 0; id < 50; id += 1) keywords.push({ id, category: 0, subject: `kw${id}`, roomIdx: 3 });
  const c = {
    keywords,
    keywordById: new Map(keywords.map((k) => [k.id, k])),
    roomTitleByMap: new Map([[3, { name: 'room3' }]]),
    textBanks: { 't/T_GM': { entries: [] }, 't/T_MAINM': { entries: [] } },
  };
  const menu = createRoP2NativeMenu({
    getContent: () => c,
    getRoster: () => [],
    getSnapshot: () => ({}),
    isKeywordEnabled: () => true,
  });
  menu.open(2);
  menu.syncExternal({ inGame: true, kwAccess: [2, 2, 2, 2] });
  assert.equal(menu.state.sel, 0);

  // Track tap at (222, 200) should be inert in native MenuFrame_touchScrollBar @0x61820
  const trackHit = menu.touch(222, 200);
  assert.equal(trackHit.verdict, 'consume', 'track tap is inert');
  assert.equal(menu.state.sel, 0, 'track tap leaves selection unchanged');

  // Lower arrow tap at (222, 240) in [y+len-11..y+len+9] pages with wrap: 0 -> 32
  const lowerHit = menu.touch(222, 240);
  assert.equal(lowerHit.verdict, 'kw-scroll');
  assert.equal(menu.state.sel, 32, 'lower arrow advances page');

  // Lower arrow tap again wraps from page 2 (index 40) -> 0
  menu.state.sel = 40;
  menu.touch(222, 240);
  assert.equal(menu.state.sel, 0, 'lower arrow wraps to first page');

  // Upper arrow tap at (222, 160) wraps from page 1 (sel 0) -> page 2 (sel 32)
  menu.state.sel = 0;
  menu.touch(222, 160);
  assert.equal(menu.state.sel, 32, 'upper arrow wraps to last page');
});

test('S12-20: Notebook top tab pill is black #000000 (GameMenu_drawUpSel @0x47de0, 0x47e28/0x47e4c stack arg 0)', () => {
  assert.equal(ROP2_MENU_GEOMETRY.upPill.rgb, '#000000', 'upPill.rgb is black #000000');
});

test('S12-25: Reading a keyword preserves enabled keyword ID array on DscLeftRight and detail return (KeywordMenu_OnMsgOpen @0x5ae68, KeywordDscMenu_selectKeyword @0x58ebc, KeywordDscMenu_DscLeftRight @0x58fc4)', () => {
  const switches = new Map([
    [9, 2], // unread tier 2
    [7, 2], // unread tier 2
  ]);
  const fakeContent = {
    keywords: [
      { id: 7, category: 0, subject: 'kw7' },
      { id: 9, category: 0, subject: 'kw9' },
    ],
    keywordById: new Map([
      [7, { id: 7, category: 0, subject: 'kw7' }],
      [9, { id: 9, category: 0, subject: 'kw9' }],
    ]),
  };
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => [0],
    getContent: () => fakeContent,
    isKeywordEnabled: (id) => switches.has(id),
    getKeywordSwitch: (id) => switches.get(id) ?? 0,
  });
  m.syncExternal({ inGame: true, kwAccess: [2, 2, 2, 2] });
  m.open(2);
  // Initial order is [9, 7] (both sw 2, descending)
  assert.deepEqual(m.snapshot().kwList, [9, 7], 'initial enabled keyword array is [9, 7]');
  assert.equal(m.snapshot().sel, 0, 'sel starts at 0 (kw 9)');

  // Open keyword 9 detail
  const opened = m.key('OK');
  assert.equal(opened.intent?.type, 'open-keyword-dsc');
  assert.equal(m.snapshot().dscIdx, 9, 'detail opens kw 9');

  // Reading kw 9 sets its switch to 3 (read tier 3)
  switches.set(9, 3);

  // Stepping right moves cursor from 0 to 1; native reads _enAbledKeywordIdx[1] which is 7
  m.move('right');
  assert.equal(m.snapshot().sel, 1, 'sel advances to 1');
  assert.equal(m.snapshot().dscIdx, 7, 'Right opens kw 7, not kw 9 again (KeywordDscMenu_DscLeftRight @0x58fc4)');

  // Returning from detail to list preserves the snapshot [9, 7]
  m.key('CLR');
  assert.deepEqual(m.snapshot().kwList, [9, 7], 'returning to list preserves snapshot array [9, 7] (KeywordMenu_OnMsgOpen @0x5ae68)');
});

test('S12-V01: Category focus dims grid icons to CMENU 14 and badge to CMENU 10 (KeywordMenu_drawBg @0x59d58, KeywordMenu_drawIcon @0x59b18)', () => {
  const fakeContent = {
    keywords: [{ id: 7, category: 0, subject: 'kw7' }],
    keywordById: new Map([[7, { id: 7, category: 0, subject: 'kw7' }]]),
  };
  const extra = {
    inGame: true,
    kwEnabled: () => true,
    kwSwitch: () => 2,
    kwAccess: [2, 2, 2, 2],
  };
  // Grid focus (kwTab = 0): selected cell uses icon 15, badge 9, and has cursor
  const gridPlan = describeRoP2MenuDraw({ open: true, tab: 2, sel: 0, cat: 0, kwTab: 0 }, { inventory: [] }, fakeContent, extra);
  const gridIcon = gridPlan.draws.find((d) => d.kind === 'kw-icon');
  const gridBadge = gridPlan.draws.find((d) => d.kind === 'kw-badge');
  const gridCursor = gridPlan.draws.find((d) => d.kind === 'kw-cursor');
  assert.equal(gridIcon.child, 15, 'grid focus selected cell icon is CMENU 15');
  assert.equal(gridBadge.child, 9, 'grid focus selected badge is CMENU 9');
  assert.ok(gridCursor, 'grid focus selected cell has cursor');

  // Category focus (kwTab = 1): cell dims to icon 14, unread badge dims to 10, no cursor
  const catPlan = describeRoP2MenuDraw({ open: true, tab: 2, sel: 0, cat: 0, kwTab: 1 }, { inventory: [] }, fakeContent, extra);
  const catIcon = catPlan.draws.find((d) => d.kind === 'kw-icon');
  const catBadge = catPlan.draws.find((d) => d.kind === 'kw-badge');
  const catCursor = catPlan.draws.find((d) => d.kind === 'kw-cursor');
  assert.equal(catIcon.child, 14, 'category focus dims cell icon to CMENU 14 (KeywordMenu_drawIcon @0x59bc4)');
  assert.equal(catBadge.child, 10, 'category focus dims badge to CMENU 10 (KeywordMenu_drawIcon @0x59c1c)');
  assert.equal(catCursor, undefined, 'category focus has no cursor');
});

test('S12-V02: Closed keyword category suppresses footer text (KeywordMenu_drawBg @0x5a140-0x5a14c)', () => {
  const fakeContent = {
    keywords: [],
    keywordById: new Map(),
  };
  const extra = {
    inGame: true,
    kwEnabled: () => false,
    kwAccess: [0, 0, 0, 0],
  };
  const plan = describeRoP2MenuDraw({ open: true, tab: 2, sel: 0, cat: 1, kwTab: 1 }, { inventory: [] }, fakeContent, extra);
  assert.ok(plan.draws.some((d) => d.kind === 'dsc-box'), 'bottom description box is drawn (@0x5a114)');
  assert.ok(!plan.draws.some((d) => d.kind === 'text'), 'footer text is suppressed when access byte is 0 (@0x5a148-0x5a14c beq 0x5a0b0)');
});

test('S12-V03: Focused keyword category caption uses opaque gold #cea35d (KeywordMenu_drawBg @0x59d58, 0x5a130)', () => {
  const fakeContent = {
    keywords: [{ id: 7, category: 0, subject: 'kw7' }],
    keywordById: new Map([[7, { id: 7, category: 0, subject: 'kw7' }]]),
    textBanks: {
      't/T_GM': { entries: { 25: 'category0' } },
    },
  };
  const extra = {
    inGame: true,
    kwEnabled: () => true,
    kwAccess: [2, 0, 0, 0],
  };
  const plan = describeRoP2MenuDraw({ open: true, tab: 2, sel: 0, cat: 0, kwTab: 1 }, { inventory: [] }, fakeContent, extra);
  const caption = plan.draws.find((d) => d.kind === 'text' && d.y === 355);
  assert.ok(caption, 'caption text is drawn at y 355');
  assert.equal(caption.color, '#cea35d', 'caption uses opaque gold #cea35d (KeywordMenu_drawBg @0x5a130 literal 0xcea35d)');
});





