/** RoP2 notebook LEAF contract tests (notebook-leaves.md): every grid origin,
 *  cell size, pitch, icon anchor, cursor rule, page size and text anchor is
 *  pinned to a cited native address in assets/guest/libroomofprey2.arm32
 *  (symbols .analysis/rop2/native/guest-symbols2.json). Absence assertions
 *  follow the frame discipline (a leaf must NEVER draw stale/invented art).
 *
 *  TAB NUMBERING (D1 renumber): tabs are the native GameMenu_select elem
 *  0..5 = item/char/keyword/map/opt/sys (PC+8 = 0x4744c; the overview is the
 *  root element, not tab 0). Every tab literal below moved one down from the
 *  old off-by-one keys; move any of them back up = strip taps land one leaf
 *  left again (faithful D1). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ROP2_MENU_GEOMETRY,
  ROP2_LEAF_GEOMETRY,
  describeRoP2MenuDraw,
  validateRoP2MenuAssets,
  paintRoP2Menu,
  roP2Text,
  hfWidth,
  createMenuElement,
  setMenuPage,
  menuCurPage,
  menuStartIdx,
  menuLinePerPage,
  menuEntriesOnPage,
  menuMaxLine,
  menuShiftRow,
  menuShiftCurSel,
} from '../src/render/rop2/menu.js';
import { rop2AlphaPct, rop2AlphaByte, rop2AlphaFraction } from '../src/render/rop2/alpha-domains.js';
import {
  slotAt,
  keywordCellAt,
  keywordCatAt,
  profileCellAt,
  charRowAt,
  inCancel,
  createRoP2NativeMenu,
} from '../src/ui/rop2/menu.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';
import { rop2Css565 } from '../src/render/rop2/prim565.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', import.meta.url), 'utf8'));
const contentJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8'));
const content = loadRoP2Content(contentJson);
const G = ROP2_MENU_GEOMETRY;
const L = ROP2_LEAF_GEOMETRY;

function bankDims(name) {
  const record = manifest.records.find((r) => r.name === name);
  return record.imageIds.map((id) => {
    const img = manifest.images.find((i) => i.id === id);
    return { width: img.width, height: img.height };
  });
}
const CMENU = bankDims('i/IMG_CMENU');
const GMEM = bankDims('i/IMG_GMENU');
const IMG_I = bankDims('i/IMG_I');
const emptySnap = (inv = []) => ({ inventory: inv });

/** 12-slot plan helper for the item leaf. */
function itemPlan(sel, inv, menu = {}) {
  return describeRoP2MenuDraw({ open: true, tab: 0, sel, popupOpen: false, ...menu }, emptySnap(inv), content, {}).draws;
}

test('item leaf: exactly 12 cell-family ops at x in {53,77,101,125,149,173} y in {129,153}, radius 2 #1e2217 — ItemMenu_drawBg 0x58478/0x5841c/0x584c4', () => {
  const draws = itemPlan(0, []);
  const cells = draws.filter((d) => d.kind === 'cell' || d.kind === 'cell-sel-art');
  assert.equal(cells.length, 12);
  const xs = [...new Set(cells.map((d) => d.x))].sort((a, b) => a - b);
  const ys = [...new Set(cells.map((d) => d.y))].sort((a, b) => a - b);
  assert.deepEqual(xs, [53, 77, 101, 125, 149, 173], '6 cols pitch 24 from x=120-0x43');
  assert.deepEqual(ys, [129, 153], '2 rows pitch 24 from y=200-0x47');
  for (const d of draws.filter((x) => x.kind === 'cell')) {
    assert.equal(d.size, 21); assert.equal(d.radius, 2); assert.equal(d.rgb, '#1e2217');
  }
});

test('item leaf: the SELECTED slot emits a CMENU child-3 op at (x,y) anchor 9 INSTEAD of the round rect (never both) — 0x584f0 beq 0x58648', () => {
  const draws = itemPlan(7, []);
  const sel = draws.filter((d) => d.kind === 'cell-sel-art');
  assert.equal(sel.length, 1);
  assert.deepEqual({ child: sel[0].child, x: sel[0].x, y: sel[0].y, anchor: sel[0].anchor }, { child: 3, x: 53 + 24, y: 153, anchor: 9 }, 'slot 7 = col 1 row 1 → (77,153)');
  assert.equal(draws.find((d) => d.kind === 'cell' && d.x === sel[0].x && d.y === sel[0].y), undefined, 'no round rect under the selected cell');
});

test('item icon anchor: item slot carries cx=cell+10, cy=cell+10, anchor 0x12; painter blits the 19x16 IMG_I at (cellX+1, cellY+2) — 0x58548 / Item_DrawItemIcon 0x578c8', () => {
  const withItem = describeRoP2MenuDraw({ open: true, tab: 0, sel: 0 }, emptySnap([content.items[3].id]), content, {}).draws;
  const icon = withItem.find((d) => d.kind === 'slot-icon' && d.bank === 'I');
  assert.equal(icon.cx, 53 + 10);
  assert.equal(icon.cy, 129 + 10);
  assert.equal(icon.anchor, 0x12);
  assert.equal(CMENU.length, 25);
  const child = icon.child;
  assert.equal(IMG_I[child].width, 19);
  assert.equal(IMG_I[child].height, 16);
  // paint it and assert the resolved box (applyAnchor 0x12: x-w/2, y-h/2)
  const audit = paintItem(withItem, { I: IMG_I, CMENU, GMEM });
  const painted = audit.icons.find((i) => i.bank === 'I');
  assert.deepEqual([painted.x, painted.y], [63 - (19 >> 1), 139 - (16 >> 1)]);
});

function paintItem(draws, banksOverride) {
  const ops = { tab: 0, tabKey: 'item', leafMeta: {}, draws: [
    { kind: 'cancel-band', ...G.cancel.band }, { kind: 'cancel-label', ...G.cancel.label, bank: 'CMENU' }, ...draws,
  ] };
  const assets = {
    banks: { CMENU, GMEM, I: banksOverride.I, GUI: [] },
    sprites: {},
    spriteImages: {},
    font: { font: {}, layout: () => ({ pages: [{ lines: [] }] }), drawPage: () => 1 },
  };
  const calls = [];
  const ctx = new Proxy({
    drawImage(img, x, y) { calls.push([x, y]); },
    fillRect() {}, fillText() {}, save() {}, restore() {}, beginPath() {}, rect() {}, roundRect() {}, fill() {}, clip() {}, translate() {}, scale() {},
    set fillStyle(v) {}, set globalAlpha(v) {}, set strokeStyle(v) {}, set font(v) {}, measureText: () => ({ width: 0 }),
  }, { get(t, p) { return p in t ? t[p] : () => {}; }, set() { return true; } });
  const audit = paintRoP2Menu(ctx, ops, assets);
  audit.icons.forEach((i) => { i.x = Math.round(i.x); i.y = Math.round(i.y); });
  return audit;
}

test('empty slot ABSENCE guard: a negative slot draws the GMEM[0] 5x5 placeholder and NO IMG_I icon at that cell (never a stale icon) — Item_DrawItemIcon2 0x579c0', () => {
  const draws = itemPlan(0, [-1]);
  const icons = draws.filter((d) => d.kind === 'slot-icon' && d.cx === 63 && d.cy === 139);
  assert.equal(icons.length, 1);
  assert.deepEqual([icons[0].bank, icons[0].child], ['GMEM', 0], 'empty = _cGMImage child 0');
  assert.equal(icons[0].bank === 'I', false, 'an empty slot must NOT emit an I-bank icon');
  assert.deepEqual(GMEM[0], { width: 5, height: 5 });
});

test('item cursor: exactly ONE CMENU child-4 per frame at (51+24*(sel%6), 130+24*floor(sel/6)) for sel 0/5/6/11; ZERO while the popup is open — ItemMenu_Render 0x58700..0x5876c', () => {
  for (const sel of [0, 5, 6, 11]) {
    const draws = itemPlan(sel, [1, 2, 3]);
    const cursors = draws.filter((d) => d.child === 4 && ['cell-cursor', 'merge-glow', 'cell-sel-art'].includes(d.kind));
    assert.equal(cursors.length, 1, `exactly one cursor op for sel=${sel} (no per-cell dot spam)`);
    const c = cursors[0];
    assert.equal(c.kind, 'cell-cursor');
    assert.equal(c.bank, 'CMENU');
    assert.equal(c.x, 51 + 24 * (sel % 6));
    assert.equal(c.y, 130 + 24 * Math.floor(sel / 6));
    assert.equal(c.anchor, 9);
  }
  const open = itemPlan(3, [1], { popupOpen: true });
  assert.equal(open.filter((d) => d.kind === 'cell-cursor').length, 0, 'cursor skipped while the item popup is open (state 1)');
  assert.deepEqual(CMENU[4], { width: 6, height: 7 });
});

test('item name plate: drawEdgeDrawBox(120,323,123,18,anchor 0x12,a0x3c,edge 0x383838,fill 0) with anchor-1 text at (120,318); empty uses T_GM[0]; desc at (10,355) w220 — 0x58304 / 0x62c28 / 0x63064', () => {
  assert.deepEqual(
    { x: G.nameBox.x, y: G.nameBox.y, w: G.nameBox.w, h: G.nameBox.h, anchor: G.nameBox.anchor, textY: G.nameBox.textY, textX: G.nameBox.textX },
    { x: 120, y: 323, w: 0x7b, h: 0x12, anchor: 0x12, textY: 318, textX: 120 },
  );
  assert.equal(G.nameBox.edge, '#383838');
  assert.equal(G.nameBox.fill, '#000000');
  assert.equal(G.nameBox.alphaPct, 0x3c, "name plate PERCENT 60 (0x5830c), not 0x3c/255=23");
  const empty = itemPlan(0, [-1]).find((d) => d.kind === 'name-plate');
  assert.equal(empty.text, '빈 슬롯');
  const held = itemPlan(0, [content.items[2].id]).find((d) => d.kind === 'name-plate');
  assert.equal(held.text, content.items[2].name);
  const desc = itemPlan(0, [content.items[2].id]).find((d) => d.kind === 'desc');
  assert.deepEqual({ x: desc.x, y: desc.y, width: desc.width }, { x: 10, y: 355, width: 220 });
});

test('keyword grid shape: cat 0 (55 entries) page 1 = 32 cells at x 26..194 step 24, y 167..236 step 23; page 2 = 23 — KeywordMenu_init 0x5a52c..0x5a54c + drawBg 0x59f34/0x59fe8', () => {
  const ids = content.keywords.filter((k) => k.category === 0);
  assert.equal(ids.length, 55);
  const plan = (sel) => describeRoP2MenuDraw({ open: true, tab: 2, sel, cat: 0 }, emptySnap(), content, { mapIndex: 99 }).draws;
  const rects1 = plan(0).filter((d) => d.kind === 'kw-rect');
  assert.equal(rects1.length, 32);
  // rect x/y = CELL - 4 / CELL - 2 (drawIcon 0x59b98/0x59bb0): cells are the
  // 26+24c / 167+23r lattice, the art hangs 4px left and 2px up.
  assert.deepEqual([...new Set(rects1.map((d) => d.x + 4))].sort((a, b) => a - b), [26, 50, 74, 98, 122, 146, 170, 194]);
  assert.deepEqual([...new Set(rects1.map((d) => d.y + 2))].sort((a, b) => a - b), [167, 190, 213, 236]);
  const rects2 = plan(32).filter((d) => d.kind === 'kw-rect');
  assert.equal(rects2.length, 23, '55 - 32 = 23 on page 2');
  assert.equal(rects2[0].y + 2, 167, 'page 2 restarts at row 0');
  // the drawn rect sits at (cell-4, cell-2) (drawIcon 0x59b98/0x59bb0)
  assert.deepEqual({ dx: L.keyword.rect.dx, dy: L.keyword.rect.dy, size: L.keyword.rect.size, radius: L.keyword.rect.radius }, { dx: -4, dy: -2, size: 21, radius: 4 });
});

test('keyword cell-art table: cross product sw{0..3} x sel x sameRoom x focus pins rect colour/icon/badge/cursor — KeywordMenu_drawIcon 0x59b18', () => {
  const ids = content.keywords.filter((k) => k.category === 0);
  const kw = ids[0];
  const planFor = ({ sel = 0, sw = 0, mapIndex = 99, kwTab = 0 }) => describeRoP2MenuDraw(
    { open: true, tab: 2, sel, cat: 0, kwTab },
    emptySnap(),
    content,
    { mapIndex, kwSwitch: (id) => (id === kw.id ? sw : 0) },
  ).draws;
  const at = (draws) => ({
    rgb: draws.find((d) => d.kind === 'kw-rect')?.rgb,
    iconBank: draws.find((d) => d.kind === 'kw-icon')?.bank,
    iconChild: draws.find((d) => d.kind === 'kw-icon')?.child,
    badge: draws.some((d) => d.kind === 'kw-badge'),
    cursor: draws.some((d) => d.kind === 'kw-cursor'),
    tabCursor: draws.some((d) => d.kind === 'kw-tab-cursor'),
  });
  assert.deepEqual(at(planFor({ sw: 0 })), { rgb: '#959595', iconBank: 'GMEM', iconChild: 0, badge: false, cursor: true, tabCursor: false }, 'selected+unseen on foreign room: dot icon, no badge, grid cursor, 0x959595');
  assert.equal(at(planFor({ sw: 0, mapIndex: kw.roomIdx })).rgb, '#cea35d', 'sameRoom SELECTED -> 0xCEA35D (gridSelSame)');
  const unselected = planFor({ sel: 1, sw: 0, mapIndex: kw.roomIdx });
  const rects = unselected.filter((d) => d.kind === 'kw-rect');
  assert.equal(rects[0].rgb, '#342917', 'sameRoom unselected -> 0x342917');
  assert.equal(unselected.find((d) => d.kind === 'kw-cursor').x, 50 - 4, 'cursor follows the selected cell (col 1)');
  assert.equal(at(planFor({ sw: 1 })).iconChild, 15, 'selected override: even heard -> 15 (jump table + selected)');
  assert.equal(at(planFor({ sw: 1, sel: 1 })).iconChild, 14, 'heard unselected -> CMENU 14 (12x14)');
  assert.equal(at(planFor({ sw: 1 })).rgb, '#959595', 'selected foreign -> 0x959595');
  assert.equal(at(planFor({ sw: 2 })).iconChild, 15, 'new -> 15 (selected override)');
  assert.equal(at(planFor({ sw: 2 })).badge, true, 'switch 2 adds the 9/10 badge');
  assert.equal(at(planFor({ sw: 3 })).iconChild, 15, 'read -> 15 (13x17)');
  assert.equal(at(planFor({ sw: 3, sel: 1 })).iconChild, 15, 'unselected sw>=2 -> 15 as well');
  assert.equal(at(planFor({ sw: 1, sel: 1 })).badge, false);
  const strip = at(planFor({ sw: 3, kwTab: 1 }));
  assert.deepEqual({ rgb: strip.rgb, cursor: strip.cursor, tabCursor: strip.tabCursor }, { rgb: '#1e2217', cursor: false, tabCursor: true }, 'strip focus: selection colour/cursor ignored, tab cursor owns focus');
  assert.equal(at(planFor({ sw: 3, mapIndex: kw.roomIdx, kwTab: 1 })).rgb, '#342917', 'strip focus same-room -> 0x342917 even when selected');
});

test('keyword cell-art strip focus: selected colour is ignored (same 0x342917/0x1E2217), cursor moves to the tab strip', () => {
  const ids = content.keywords.filter((k) => k.category === 0);
  const kw = ids[0];
  const draw = (mapIndex, kwTab, sel) => describeRoP2MenuDraw(
    { open: true, tab: 2, sel, cat: 0, kwTab },
    emptySnap(),
    content,
    { mapIndex, kwSwitch: (id) => (id === kw.id ? 3 : 0) },
  ).draws;
  // selection under strip focus keeps the unselected colouring
  assert.equal(draw(99, 1, 0).find((d) => d.kind === 'kw-rect').rgb, '#1e2217');
  assert.equal(draw(kw.roomIdx, 1, 0).find((d) => d.kind === 'kw-rect').rgb, '#342917');
  assert.equal(draw(99, 1, 0).some((d) => d.kind === 'kw-cursor'), false, 'no grid cursor while the strip owns focus');
  assert.equal(draw(99, 1, 0).some((d) => d.kind === 'kw-tab-cursor'), true);
  // tab icons: 84+20i, current uses child 19 at x-1, anchor 12 (bottom-left)
  const tabs = draw(99, 1, 0).filter((d) => d.kind === 'kw-tab');
  assert.deepEqual(tabs.map((t) => [t.child, t.x, t.y, t.anchor]), [[19, 83, 144, 12], [18, 104, 144, 12], [18, 124, 144, 12], [18, 144, 144, 12]]);
  const cur = draw(99, 1, 0).find((d) => d.kind === 'kw-tab-cursor');
  assert.deepEqual([cur.child, cur.x, cur.y], [4, 80, 129]);
});

test('keyword footer modes: strip focus = dsc band + 0x00CEA35D category line; grid sw0 = bank-4 미입수 키워드 numbered panel; sw1 = ?-mode; sw>=2 = catalog subject + room + category lines — 0x5a048..0x5a480', () => {
  const ids = content.keywords.filter((k) => k.category === 0);
  const kw = ids[1];
  const plan = (sel, sw, kwTab = 0) => describeRoP2MenuDraw(
    { open: true, tab: 2, sel: 0, cat: 0, kwTab },
    emptySnap(),
    content,
    { mapIndex: kw.roomIdx, kwSwitch: (id) => (id === kw.id ? sw : 3), seen: null },
  ).draws;
  // NOTE: the FOOTER always renders the cell at elem[0] (sel 0 here). Point
  // the cursor AT the probe keyword by counting: kw is ids[1].
  const planAt = (sw) => describeRoP2MenuDraw(
    { open: true, tab: 2, sel: 1, cat: 0 },
    emptySnap(),
    content,
    { mapIndex: kw.roomIdx, kwSwitch: (id) => (id === kw.id ? sw : 3) },
  ).draws;
  const strip = plan(0, 3, 1);
  const stripText = strip.filter((d) => d.kind === 'text');
  assert.deepEqual(stripText.map((t) => [t.x, t.y, t.color, t.text]), [[120, 355, '#cea35d', content.textBanks['t/T_GM'].entries[25]]], 'strip footer: T_GM[25+cat] at (120,355) anchor 1 in #cea35d (0x5a130)');
  assert.ok(strip.some((d) => d.kind === 'dsc-box'));
  assert.equal(strip.some((d) => d.kind === 'edge-box'), false, 'no numbered panel box for strip focus');
  const unseen = planAt(0).filter((d) => d.kind === 'num-title')[0];
  assert.deepEqual({ text: unseen.text, y: unseen.y, cx: unseen.cx, catalog: unseen.catalog, number: unseen.number }, { text: '미입수 키워드', y: 281, cx: 120, catalog: false, number: 1 }, 'bank-4 label (0x5a220 Text_getText(4, 0x13))');
  const box = planAt(0).find((d) => d.kind === 'edge-box');
  assert.deepEqual({ x: box.x, y: box.y, w: box.w, h: box.h, anchor: box.anchor }, { x: 120, y: 277, w: 136, h: 18, anchor: 0x11 });
  const heard = planAt(1).filter((d) => d.kind === 'text');
  assert.ok(heard.some((t) => t.text === '[미입수 키워드]' && t.y === 355 && t.color === '#677138'), '?-mode T_GM[32] centred at (120,355) in 0x677138');
  assert.equal(planAt(1).some((d) => d.kind === 'num-title'), false, '?-mode has NO numbered title');
  const known = planAt(3).filter((d) => d.kind === 'num-title')[0];
  assert.equal(known.text, kw.subject);
  assert.equal(known.catalog, true);
  const lines = planAt(3).filter((d) => d.kind === 'text');
  assert.deepEqual(lines.map((t) => [t.x, t.y, t.color]).slice(0, 2), [[120, 355, '#cea35d'], [120, 371, '#ffffff']], 'room line same-room #CEA35D at 355, category line white at 355+HEIGHT_HAN(11)+5=371');
  const foreign = describeRoP2MenuDraw({ open: true, tab: 2, sel: 1, cat: 0 }, emptySnap(), content, { mapIndex: 99, kwSwitch: () => 3 }).draws.filter((d) => d.kind === 'text');
  assert.equal(foreign[0].color, '#959595', 'foreign-room line #959595 (0x5a300)');
});

test('keyword scrollbar: NO ops for pageCount 1; track/thumb/arrows pinned for 2..6 pages — drawBg 0x5a014 + drawScrollBar 0x62270', () => {
  const cat3 = content.keywords.filter((k) => k.category === 3).length; // 13 <= 32 -> one page
  assert.ok(cat3 <= 32);
  const plan = (sel, cat) => describeRoP2MenuDraw({ open: true, tab: 2, sel, cat }, emptySnap(), content, { mapIndex: 99 }).draws;
  assert.equal(plan(0, 3).filter((d) => d.kind === 'scrollbar').length, 0, 'single page: no scrollbar (elem[5] <= 1)');
  const bars = plan(0, 0).filter((d) => d.kind === 'scrollbar');
  assert.equal(bars.length, 1);
  assert.deepEqual({ x: bars[0].x, y: bars[0].y, len: bars[0].len, total: bars[0].total, cur: bars[0].cur }, { x: 222, y: 160, len: 89, total: 2, cur: 1 });
  // Pixel math (paintRoP2Menu 'scrollbar'): track (222,160,2,89) #3c3c3c,
  // thumb #999999 at y+(cur-1)*step (or y+len-step on the last page), stepped
  // arrows #9c9a9c.
  const rects = [];
  const ctx = {
    save() {}, restore() {}, beginPath() {}, rect() {}, roundRect() {}, fill() {}, drawImage() {},
    fillRect(x, y, w, h) { rects.push([x, y, w, h, this._fill, this._alpha]); },
    set fillStyle(v) { this._fill = v; }, set globalAlpha(v) { this._alpha = v; },
  };
  const mkPlan = (total, cur) => ({ tab: 2, tabKey: 'keyword', leafMeta: {}, draws: [{ kind: 'scrollbar', x: 222, y: 160, len: 89, total, cur }] });
  const paint = (total, cur) => { rects.length = 0; const a = paintRoP2Menu(ctx, mkPlan(total, cur), { banks: { CMENU, GMEM, I: IMG_I }, sprites: {}, spriteImages: {}, font: null }); return a; };
  // MenuFrame_drawScrollBar @0x62270 paints in guest order — the three
  // up-arrow rows (fg 0x9c9a9c @0x622c8), the 0x3c3c3c track (@0x62350), the
  // 0x999999 thumb (@0x62374), then the down arrow — each in its packed 565
  // pen (0x999999 and 0x9c9a9c share the word 0x9cd3; tests/rop2-parity-
  // primitives.test.js pins the pack).
  paint(6, 1);
  assert.deepEqual(rects[3].slice(0, 5), [222, 160, 2, 89, rop2Css565(0x3c3c3c)], 'track');
  assert.deepEqual(rects[4].slice(0, 5), [222, 160, 2, 14, rop2Css565(0x999999)], 'thumb page1 y = 160 + 0*step');
  paint(6, 3);
  assert.equal(rects[4][1], 188, 'thumb page3');
  paint(6, 6);
  assert.equal(rects[4][1], 160 + 89 - 14, 'last page thumb bottom-anchored');
  assert.ok(rects.some((r) => r[0] === 220 && r[1] === 156 && r[2] === 6 && r[3] === 2 && r[4] === rop2Css565(0x9c9a9c)), 'up arrow base row (x-2, y-4, 6x2)');
  assert.ok(rects.some((r) => r[0] === 220 && r[1] === 251 && r[2] === 6 && r[3] === 2 && r[4] === rop2Css565(0x9c9a9c)), 'down arrow mirrored at y+len+2');
});

test('char list paging: 10 roster -> page1 = 9 rows y 150..302 step 19 + scrollbar (203,150,148); page2 = 1 row; unselected rows are VISIBLE pills — CharMenu_init 0x2fee0 + drawBg 0x2fa58', () => {
  const roster = content.chars.map((c) => c.id); // 10
  const p1 = describeRoP2MenuDraw({ open: true, tab: 1, sel: 0 }, emptySnap(), content, { rosterIds: roster }).draws;
  const rows1 = p1.filter((d) => d.kind === 'char-row');
  assert.equal(rows1.length, 9);
  assert.deepEqual([...new Set(rows1.map((r) => r.y))], [150, 169, 188, 207, 226, 245, 264, 283, 302]);
  assert.equal(p1.find((d) => d.kind === 'scrollbar' && d.x === 203 && d.y === 150 && d.len === 148).cur, 1);
  const p2 = describeRoP2MenuDraw({ open: true, tab: 1, sel: 9 }, emptySnap(), content, { rosterIds: roster }).draws;
  assert.equal(p2.filter((d) => d.kind === 'char-row').length, 1);
  assert.equal(p2.find((d) => d.kind === 'scrollbar').cur, 2);
});

test('char pill widths/colours: selected w=154 x=43 fill #444738 edge #e1bd76, unselected w=141 x=50 fill #1e2217 edge #505342, alpha 0x64 — drawMenuSelRect 0x62e60', () => {
  const roster = content.chars.map((c) => c.id);
  const draws = describeRoP2MenuDraw({ open: true, tab: 1, sel: 2 }, emptySnap(), content, { rosterIds: roster }).draws;
  const rows = draws.filter((d) => d.kind === 'char-row');
  const sel = rows[2]; const unsel = rows[0];
  assert.equal(sel.w, 0x9a); assert.equal(sel.selected, true);
  assert.equal(unsel.w, 0x8d); assert.equal(unsel.selected, false);
  assert.equal(unsel.alpha, undefined, 'kind has no alpha=0 — the pill always renders (0x2f950)');
  // painter resolves the 0x11 anchor: sel x = 120-77 = 43, unsel 120-70 = 50
  const { audit } = paintLeaf(draws, {});
  assert.deepEqual([audit.pills[0].x, audit.pills[0].w], [50, 141]);
  assert.deepEqual([audit.pills[2].x, audit.pills[2].w], [43, 154]);
});

function paintLeaf(draws, extraAssets) {
  const assets = {
    banks: { CMENU, GMEM, I: IMG_I, GUI: [] },
    sprites: extraAssets.sprites ?? {},
    spriteImages: extraAssets.spriteImages ?? {},
    font: { font: {}, layout: () => ({ pages: [{ lines: [] }] }), drawPage: () => 1 },
  };
  const ctx = new Proxy({}, {
    get(t, p) {
      if (p === 'measureText') return () => ({ width: 0 });
      return () => {};
    },
    set() { return true; },
  });
  const audit = paintRoP2Menu(ctx, { tab: 1, tabKey: 'char', leafMeta: {}, draws }, assets);
  return { audit };
}

test('char text anchor: name x=87 job x=153 both anchor 1 (CENTER) at y=rowY+2, colours sel #ffffff unsel #888888 (or #ff0000 when charSwitch==2 in-game) — drawChar 0x2ede4 + 0x2fab0', () => {
  const roster = [0, 1, 2];
  const draws = describeRoP2MenuDraw({ open: true, tab: 1, sel: 1 }, emptySnap(), content, { rosterIds: roster }).draws;
  const names = draws.filter((d) => d.kind === 'char-name');
  const jobs = draws.filter((d) => d.kind === 'char-job');
  assert.equal(names[1].x, 87); assert.equal(names[1].anchor, 1); assert.equal(names[1].y, 150 + 19 + 2);
  assert.equal(jobs[1].x, 153); assert.equal(jobs[1].anchor, 1);
  assert.equal(names[1].color, '#ffffff', 'selected white');
  assert.equal(names[0].color, '#888888', 'unselected #888888 (NOT the old #ff0000)');
  assert.notEqual(names[1].anchor, 2, 'right-align (anchor 2) is gone');
  const known = describeRoP2MenuDraw({ open: true, tab: 1, sel: 1 }, emptySnap(), content, { rosterIds: roster, inGame: true, charSwitch: () => 2 }).draws.filter((d) => d.kind === 'char-name');
  assert.equal(known[1].color, '#ff0000', 'charSwitch==2 in-game selected -> #ff0000 (CharMenu_drawChar @0x2ee08..0x2ee18)');
  assert.equal(known[0].color, '#ff0000', 'charSwitch==2 in-game unselected -> #ff0000 (CharMenu_drawChar @0x2ee08..0x2ee18)');
});

test('char colours stay 0xFFFFFF/0x888888 out of game even with charSwitch==2 (the ff0000 branch is inGame-gated)', () => {
  const roster = [0, 1];
  const draws = describeRoP2MenuDraw({ open: true, tab: 1, sel: 1 }, emptySnap(), content, { rosterIds: roster, charSwitch: () => 2 }).draws.filter((d) => d.kind === 'char-name');
  assert.equal(draws[1].color, '#ffffff');
  assert.equal(draws[0].color, '#888888');
});

test('PROFILE leaf (char-info) smoke: band 154..239, portrait (120,206) a0x12, 5 GMEM labels (33,159+13k), 41x1 separators (21,166+13k), sex icon (67,158), fields x=67 y 171/184/197/210, 5-col grid x 21..117 y 248/271, footer (21,336,117,18) + title (79,340) — 0x2ee84/0x2f1f4', () => {
  const draws = describeRoP2MenuDraw(
    { open: true, tab: 1, sel: 0, sub: 'char-info', charId: 0, subSel: 3 },
    emptySnap(),
    content,
    { rosterIds: [0, 1] },
  ).draws;
  const band = draws.find((d) => d.kind === 'ci-band');
  assert.deepEqual({ x: band.x, y: band.y, w: band.w, h: band.h, alphaPct: band.alphaPct }, { x: 0, y: 154, w: 240, h: 85, alphaPct: 0x46 });
  assert.equal(band.y + band.h, 239);
  const portrait = draws.find((d) => d.kind === 'ci-portrait');
  assert.deepEqual({ sprite: portrait.sprite, x: portrait.x, y: portrait.y, anchor: portrait.anchor }, { sprite: 'CH_00', x: 120, y: 206, anchor: 0x12 });
  const labels = draws.filter((d) => d.kind === 'ci-label');
  assert.deepEqual(labels.map((l) => [l.bank, l.child, l.x, l.y]), [[ 'GMEM', 13, 33, 159], ['GMEM', 14, 33, 172], ['GMEM', 15, 33, 185], ['GMEM', 16, 33, 198], ['GMEM', 17, 33, 211]]);
  const seps = draws.filter((d) => d.kind === 'ci-sep');
  assert.deepEqual(seps.map((s) => [s.x, s.y, s.w, s.h, s.rgb]), [[21, 166, 41, 1, '#374430'], [21, 179, 41, 1, '#374430'], [21, 192, 41, 1, '#374430'], [21, 205, 41, 1, '#374430'], [21, 218, 41, 1, '#374430']]);
  const sex = draws.find((d) => d.kind === 'ci-icon');
  assert.deepEqual([sex.bank, sex.child, sex.x, sex.y], ['CMENU', 7 + content.chars[0].sex, 67, 158]);
  const fields = draws.filter((d) => d.kind === 'ci-field');
  assert.deepEqual(fields.map((f) => [f.x, f.y, f.anchor]), [[67, 171, 0], [67, 184, 0], [67, 197, 0], [67, 210, 0]]);
  assert.deepEqual(fields.map((f) => f.text), ['양수연', '24세', '166cm', '대학생'], "'%d%s' + T_GM[30] 세 / T_GM[31] cm (fmt @0x85e18)");
  const cells = draws.filter((d) => d.kind === 'ci-cell');
  assert.equal(cells.length, 10, 'one char pages exactly 10 profiles (setPage 0x2f50c)');
  assert.deepEqual([...new Set(cells.map((c) => c.x))].sort((a, b) => a - b), [21, 45, 69, 93, 117]);
  assert.deepEqual([...new Set(cells.map((c) => c.y))].sort((a, b) => a - b), [248, 271]);
  const sel = cells.find((c) => c.rgb === '#7a7d6d');
  assert.deepEqual([sel.x, sel.y], [93, 248], "subSel 3 = col 3 row 0 (21+24*3)");
  const cur = draws.find((d) => d.kind === 'ci-cursor');
  assert.deepEqual([cur.child, cur.x, cur.y], [4, 93, 249]);
  const box = draws.filter((d) => d.kind === 'edge-box').find((d) => d.anchor === 9);
  assert.deepEqual({ x: box.x, y: box.y, w: box.w, h: box.h }, { x: 21, y: 336, w: 117, h: 18 });
  const title = draws.find((d) => d.kind === 'num-title');
  assert.deepEqual([title.cx, title.y, title.number, title.catalog], [79, 340, 3, true]);
  assert.equal(title.text, content.profiles[3].subject);
});

test('profile empty state: with no unlocked switch a cell shows ONLY the dark rect (no CMENU icon/badge) and the footer falls back to "? ? ?"', () => {
  const draws = describeRoP2MenuDraw(
    { open: true, tab: 1, sel: 0, sub: 'char-info', charId: 1, subSel: 0 },
    emptySnap(),
    content,
    { rosterIds: [1], profileSwitch: () => 0 },
  ).draws;
  assert.equal(draws.some((d) => d.kind === 'ci-grid-icon'), false, 'locked profiles draw no acquired icon (no stale art)');
  assert.equal(draws.find((d) => d.kind === 'num-title').text, '? ? ?');
});

test('minimap leaf: frame (0,129,240,187) (frameW 240 not 60), title centred (120,145), 5 floor buttons (10,174+17k,20,15) current #7d846a/#1e2217 rest #1e2217/#374430 — MiniMap_Render 0x495a8/0x49694', () => {
  const draws = describeRoP2MenuDraw({ open: true, tab: 3, sel: 0 }, { inventory: [], mapId: 7 }, content, { miniMapIdx: 7 }).draws;
  const frame = draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual({ x: frame.x, y: frame.y, w: frame.w, h: frame.h, mode: frame.mode, alphaPct: frame.alphaPct }, { x: 0, y: 129, w: 240, h: 187, mode: 1, alphaPct: 0x3c });
  assert.equal(G.map.frameW, 240);
  const title = draws.find((d) => d.kind === 'text' && d.y === 145);
  assert.deepEqual([title.x, title.y, title.anchor, title.color], [120, 145, 1, '#ffffff']);
  const rects = draws.filter((d) => d.kind === 'round-rect');
  assert.equal(rects.length, 5);
  assert.deepEqual(rects.map((r) => [r.x, r.y, r.w, r.h]), [[10, 174, 20, 15], [10, 191, 20, 15], [10, 208, 20, 15], [10, 225, 20, 15], [10, 242, 20, 15]]);
  assert.deepEqual(rects[1].rgb, '#7d846a', 'miniMapIdx 7 -> first bound >= 7 is 13 (floor 1)');
  const labels = draws.filter((d) => d.kind === 'text' && d.y >= 177);
  assert.deepEqual(labels.map((l) => [l.x, l.text, l.color]), [[20, '1F', '#374430'], [20, '2F', '#1e2217'], [20, '3F', '#374430'], [20, '4F', '#374430'], [20, '5F', '#374430']]);
});

test('minimap floor table + rect tables extracted from .data: floors {6,13,20,29,36}, 37 int16 entries, index 36 -> floor 4 boundary', () => {
  assert.deepEqual(L.map.floors, [6, 13, 20, 29, 36]);
  assert.equal(L.map.rectX.length, 37);
  assert.equal(L.map.rectY.length, 37);
  assert.equal(L.map.rectW.length, 37);
  assert.equal(L.map.rectH.length, 37);
  // highlight = (135 + X[i], 232 + Y[i], W, H) — MiniMap_Render 0x4985c/0x49858
  const draws = describeRoP2MenuDraw({ open: true, tab: 3 }, { inventory: [], mapId: 0 }, content, { miniMapIdx: 5, mapSprite: true }).draws;
  const hl = draws.find((d) => d.kind === 'rect');
  assert.deepEqual([hl.x, hl.y, hl.w, hl.h, hl.rgb], [135 + L.map.rectX[5], 232 + L.map.rectY[5], L.map.rectW[5], L.map.rectH[5], '#7d846a'], 'room 5 highlight from the .data tables');
  assert.deepEqual([L.map.rectX[5], L.map.rectY[5], L.map.rectW[5], L.map.rectH[5]], [-41, 13, 55, 36], 'int16 entry 5 dumped from 0x8d344/0x8d390/0x8d3dc/0x8d428');
  const sprite = draws.find((d) => d.kind === 'sprite-anchor');
  assert.deepEqual([sprite.sprite, sprite.x, sprite.y, sprite.anchor], ['MAP_0', 135, 232, 0x12], 'miniMapIdx 5 -> floor 0 (6>=5)');
});

test('minimap skip rule: no sprite ops without the host mapSprite flag; floor 5 (beyond the table) skips both (0x497fc..0x49820)', () => {
  const draws = describeRoP2MenuDraw({ open: true, tab: 3 }, { inventory: [], mapId: 44 }, content, {}).draws;
  assert.equal(draws.some((d) => d.kind === 'rect'), false, 'no highlight without the loaded sprite bank');
  assert.equal(draws.some((d) => d.kind === 'sprite-anchor'), false);
});

test('touch round-trip: every drawn item/keyword/profile cell centre hit-tests back to that cell; cancel band beats everything', () => {
  for (let n = 0; n < 12; n += 1) {
    const x = 53 + 24 * (n % 6) + 10;
    const y = 129 + 24 * Math.floor(n / 6) + 10;
    assert.equal(slotAt(x, y), n, `item cell ${n} centre`);
  }
  for (let i = 0; i < 32; i += 1) {
    const x = 26 + 24 * (i % 8) + 10;
    const y = 167 + 23 * Math.floor(i / 8) + 10;
    assert.equal(keywordCellAt(x, y, 32), i, `keyword cell ${i} centre`);
  }
  for (let i = 0; i < 10; i += 1) {
    const x = 21 + 24 * (i % 5) + 10;
    const y = 248 + 23 * Math.floor(i / 5) + 10;
    assert.equal(profileCellAt(x, y, 10), i, `profile cell ${i} centre`);
  }
  assert.equal(inCancel(120, 391), true);
  // category zones sit at (84+20i,129..144) ABOVE the grid (167+): no overlap
  assert.equal(keywordCatAt(85, 136, 1), 0);
  assert.equal(keywordCatAt(85 + 20, 136, 1), 1, 'current cat widened to 16px');
});

test('validator fail-closed: removing CMENU[14]/[19], GMEM[0]/[15] (etc.) one at a time throws NAMING the missing child', () => {
  const kwDraws = describeRoP2MenuDraw({ open: true, tab: 2, sel: 0, cat: 0 }, emptySnap(), content, {}).draws;
  const profDraws = describeRoP2MenuDraw({ open: true, tab: 1, sel: 0, sub: 'char-info', charId: 0 }, emptySnap(), content, {}).draws.filter((d) => ['ci-label', 'ci-portrait', 'ci-grid-icon', 'ci-icon'].includes(d.kind));
  const itemDraws = itemPlan(0, [1, 2]);
  const dscDraws = describeRoP2MenuDraw({ open: true, tab: 2, sel: 0, cat: 0, sub: 'keyword-dsc', dscIdx: content.keywords[0].id }, emptySnap(), content, {}).draws;
  const baseAssets = (cm, gm) => ({
    banks: { CMENU: cm, GMEM: gm, I: IMG_I },
    sprites: { GM_T: {}, M_SUB: {}, CH_00: {} },
    spriteImages: { GM_T: [], M_SUB: [], CH_00: [] },
    font: { font: {} },
  });
  const clone = (a) => a.map((x) => ({ ...x }));
  assert.equal(validateRoP2MenuAssets({ draws: [...kwDraws, ...itemDraws, ...profDraws, ...dscDraws, { kind: 'cancel-band' }, { kind: 'cancel-label', bank: 'CMENU', child: 6 }] }, baseAssets(clone(CMENU), clone(GMEM))), true, 'full bank validates');
  const dropC = (child) => { const cm = clone(CMENU); delete cm[child]; return baseAssets(cm, clone(GMEM)); };
  const dropG = (child) => { const gm = clone(GMEM); delete gm[child]; return baseAssets(clone(CMENU), gm); };
  const plan = { draws: [...kwDraws, ...itemDraws, ...profDraws, ...dscDraws, { kind: 'cancel-band' }, { kind: 'cancel-label', bank: 'CMENU', child: 6 }] };
  assert.throws(() => validateRoP2MenuAssets(plan, dropC(14)), /CMENU\[14\]/);
  assert.throws(() => validateRoP2MenuAssets(plan, dropC(19)), /CMENU\[19\]/);
  assert.throws(() => validateRoP2MenuAssets(plan, dropG(0)), /GMEM\[0\]/);
  assert.throws(() => validateRoP2MenuAssets(plan, dropG(15)), /GMEM\[15\]/);
  assert.throws(() => validateRoP2MenuAssets(plan, dropC(3)), /CMENU\[3\]/);
  assert.throws(() => validateRoP2MenuAssets(plan, dropC(4)), /CMENU\[4\]/);
  assert.throws(() => validateRoP2MenuAssets(plan, dropC(16)), /CMENU\[16\]/);
  assert.throws(() => validateRoP2MenuAssets(plan, dropC(21)), /CMENU\[21\]/);
  const noPortrait = baseAssets(clone(CMENU), clone(GMEM));
  delete noPortrait.sprites.CH_00;
  assert.throws(() => validateRoP2MenuAssets({ draws: [...profDraws, { kind: 'cancel-band' }, { kind: 'cancel-label', bank: 'CMENU', child: 6 }] }, noPortrait), /s\/SPR_CH_00/);
});

test('MenuFrame element math: setPage/getCurPage/getLinePerPage/getMaxLine/shiftRow/shiftCurSel — 0x61508..0x6176c', () => {
  const e = createMenuElement({ total: 55, rowsPerPage: 4, cols: 8, perPage: 32 });
  assert.equal(e.pageCount, 2);
  assert.equal(menuCurPage(e), 1);
  assert.equal(menuStartIdx(e), 0);
  assert.equal(menuEntriesOnPage(e), 32);
  assert.equal(menuLinePerPage(e), 4);
  assert.equal(menuMaxLine(e), 7);
  e.sel = 40;
  assert.equal(menuCurPage(e), 2);
  assert.equal(menuEntriesOnPage(e), 23);
  assert.equal(menuLinePerPage(e), 3);
  const c = createMenuElement({ total: 12, rowsPerPage: 2, cols: 6 });
  c.sel = 2; menuShiftRow(c, 'up');
  assert.equal(c.sel, 8, 'row wrap: sel 2 up -> 8 (sel + 6*(maxLine-1) when < cols)');
  menuShiftRow(c, 'up');
  assert.equal(c.sel, 2);
  c.sel = 0; menuShiftRow(c, 'down');
  assert.equal(c.sel, 6);
  c.sel = 11; menuShiftCurSel(c, 'right');
  assert.equal(c.sel, 0, 'mod 12 wrap');
  menuShiftCurSel(c, 'left');
  assert.equal(c.sel, 11);
  const k = createMenuElement({ total: 13, rowsPerPage: 4, cols: 8, perPage: 32 });
  assert.equal(k.pageCount, 1);
  assert.equal(menuEntriesOnPage(k), 13);
  assert.equal(menuLinePerPage(k), 2, 'ceil(13/8)');
  const zero = createMenuElement({ total: 0, cols: 8, rowsPerPage: 4, perPage: 32 });
  assert.equal(menuEntriesOnPage(zero), 0);
  assert.equal(menuLinePerPage(zero), 0);
  assert.equal(setMenuPage(zero, 1).pageCount, 1);
});

// Round-2 parity: the dot/arrow numbers below were re-derived from the
// Unicorn run of KeywordDscMenu_drawBg (tests/fixtures/rop2-parity-items-
// menus/dsc-vectors.json): dots from CX-0x34=68 (@0x590c4) pitch 5+7
// (@0x59118/@0x5913c), separator at the 5th x (116,152) (@0x59178), the right
// arrow at CX+0x60=216 (@0x591b0 add #0x60), both arrows only while the LIST
// element holds > 1 entry (@0x590ac/@0x591b4 `cmp #1; ble`) — the old pins
// (91.., sep 143, arrow x 180, page-driven visibility) were not native.
test('keyword-dsc page furniture: frame (0,137,240,196) a0x3c mode 1, divider (15,205,210,1) #4c4c4c, arrows (25,155)/(216,155), 8 dots + CMENU[16] separator 4|sep|4 — KeywordDscMenu_drawBg 0x58ff8', () => {
  const kw = content.keywords[0]; // id 0, dsc spans 2 pages (7 wrapped lines at width 188)
  assert.ok(kw.id === 0);
  const draws = describeRoP2MenuDraw({ open: true, tab: 2, sel: 0, cat: 3, sub: 'keyword-dsc', dscIdx: kw.id, dscSel: 0 }, emptySnap(), content, { kwSwitch: (id) => (id === kw.id ? 3 : 0) }).draws;
  const frame = draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual({ x: frame.x, y: frame.y, w: frame.w, h: frame.h }, { x: 0, y: 137, w: 240, h: 196 });
  assert.equal(frame.alphaPct, 0x3c, "dsc popup frame PERCENT 60, not 0x3c/255");
  const divider = draws.find((d) => d.kind === 'rect');
  assert.deepEqual([divider.x, divider.y, divider.w, divider.h, divider.rgb], [15, 205, 210, 1, '#4c4c4c'], 'y = (200-0x2d)+0x32 = 205 (0x59208)');
  const dots = draws.filter((d) => d.kind === 'dsc-dot');
  assert.deepEqual(dots.map((dd) => dd.x), [68, 80, 92, 104, 132, 144, 156, 168]);
  assert.equal(dots[0].bank, 'GMEM');
  const sep = draws.find((d) => d.kind === 'dsc-dot-sep');
  assert.deepEqual([sep.bank, sep.child, sep.x, sep.y], ['CMENU', 16, 116, 152]);
  const arrows = draws.filter((d) => d.kind === 'dsc-arrow');
  assert.deepEqual(arrows.map((a) => [a.child, a.x, a.y, a.visible]), [[21, 25, 155, true], [22, 216, 155, true]], 'the (not in-game) list counts every category-3 entry → > 1 → both entry arrows');
  const title = draws.find((d) => d.kind === 'num-title');
  assert.deepEqual([title.number, title.y, title.cx, title.text], [kw.id, 191, 120, kw.subject]);
  assert.ok(GMEM[0].width === 5 && CMENU[16].width === 9 && CMENU[21].width === 8 && CMENU[22].width === 8);
});

test('state machine: keyword UP on row 0 moves focus to the category strip, DOWN returns, strip left/right change the category, OK opens the detail sub-page', () => {
  const host = {
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => content.chars.map((c) => c.id),
    getContent: () => content,
  };
  const m = createRoP2NativeMenu(host);
  m.open(2);
  assert.equal(m.state.kwTab, 0);
  m.state.sel = 3;
  m.move('up'); // row 0 -> strip focus
  assert.equal(m.state.kwTab, 1, 'UP on first row moves the cursor to the tab strip (KeywordMenu_KeyPressed 0x5ae18)');
  m.move('left'); // strip focus -> category change
  assert.equal(m.state.cat, 3, 'strip left wraps category 0 -> 3');
  m.move('right');
  assert.equal(m.state.cat, 0);
  m.move('down');
  assert.equal(m.state.kwTab, 0, 'DOWN returns focus to the grid');
  assert.equal(m.state.cat, 0);
  m.state.sel = 0;
  const ok = m.confirm();
  assert.equal(ok.type, 'open-keyword-dsc', 'OK opens the detail page (KeywordDscMenu_OnMsgOpen 0x59410)');
  assert.equal(m.state.sub, 'keyword-dsc');
  const firstKw = content.keywords.filter((k) => k.category === 0)[0];
  assert.equal(ok.kwId, firstKw.id);
  m.cancel();
  assert.equal(m.state.sub, null, 'cancel pops the detail back to the grid');
});

test('state machine: grid LEFT/RIGHT/UP/DOWN move sel mod total with native row wrap', () => {
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getRoster: () => content.chars.map((c) => c.id), getContent: () => content });
  m.open(2);
  const total = content.keywords.filter((k) => k.category === 0).length; // 55
  m.state.sel = total - 1;
  m.move('right');
  assert.equal(m.state.sel, 0, 'right wraps mod total');
  m.move('left');
  assert.equal(m.state.sel, total - 1, 'left wraps mod total');
  m.state.sel = 40; // page 2
  m.move('up');
  assert.equal(m.state.sel, 32, 'up by 8 stays on page');
  m.move('up');
  // sel 32 - 8 = 24, but row-wrap: 32>=8 so -8 = 24
  assert.equal(m.state.sel, 24);
  m.state.sel = 3;
  m.move('up');
  assert.equal(m.state.kwTab, 1, 'row 0 up -> strip (not a wrap)');
});

test('state machine: char OK opens the profile sub-page, profile grid navigates by row-wrap, cancel returns to the list', () => {
  const roster = content.chars.map((c) => c.id);
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getRoster: () => roster, getContent: () => content });
  m.open(1);
  m.state.sel = 2;
  const ok = m.confirm();
  assert.deepEqual({ type: ok.type, charId: ok.charId }, { type: 'open-char-info', charId: 2 }, 'CharMenu OK -> CharInfoMenu (0x2fc74)');
  assert.equal(m.state.sub, 'char-info');
  assert.equal(m.state.charId, 2);
  m.state.subSel = 0;
  m.move('down');
  assert.equal(m.state.subSel, 5, 'profile grid down = +5 cols');
  m.move('right');
  assert.equal(m.state.subSel, 6);
  m.state.subSel = 0;
  m.move('left');
  assert.equal(m.state.subSel, 9, 'profile left wraps mod 10');
  m.cancel();
  assert.equal(m.state.sub, null);
  assert.equal(m.state.tab, 1, 'cancel from profile lands back on the char list (elem 1)');
});

test('state machine: char list pages by 9 (row-wrap uses maxLine of the 1-col element)', () => {
  const roster = content.chars.map((c) => c.id); // 10
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getRoster: () => roster, getContent: () => content });
  m.open(1);
  m.state.sel = 8;
  m.move('down');
  assert.equal(m.state.sel, 9, 'down to last (total-cols=9 > 8)');
  m.move('down');
  assert.equal(m.state.sel, 0, 'down from 9 wraps to 0 (1 col maxLine 10)');
  m.state.sel = 9;
  const page2 = describeRoP2MenuDraw(m.snapshot(), { inventory: [] }, content, { rosterIds: roster }).draws;
  assert.equal(page2.filter((d) => d.kind === 'char-row').length, 1, 'row 9 alone on page 2');
  assert.equal(page2.filter((d) => d.kind === 'char-row')[0].selected, true);
});

/* ---------- alpha domains (_alpha-scales.md, guard src/render/rop2/alpha-domains.js) ---------- */

function paintAlphaProbe(draws) {
  const seen = [];
  let alpha = 1;
  const ctx = {
    get globalAlpha() { return alpha; },
    set globalAlpha(v) { alpha = v; },
    set fillStyle(v) {}, get fillStyle() { return '#000'; },
    set strokeStyle(v) {}, set font(v) {},
    save() {}, restore() {}, beginPath() {}, closePath() {}, clip() {}, translate() {}, scale() {}, rotate() {},
    rect() { seen.push(alpha); }, roundRect() {}, fill() { seen.push(alpha); }, stroke() {},
    fillRect() { seen.push(alpha); },
    drawImage() { seen.push(alpha); return true; },
    measureText: () => ({ width: 0 }),
  };
  const assets = {
    banks: { CMENU, GMEM, I: IMG_I },
    sprites: {}, spriteImages: {},
    font: { font: {}, layout: () => ({ pages: [] }), drawPage: () => 0 },
  };
  paintRoP2Menu(ctx, { tab: 0, tabKey: 'item', leafMeta: {}, draws }, assets);
  return seen;
}

test('ALPHA DOMAINS: geometry constants are integer PERCENTS (0x50=80, 0x64=100, 0x3c=60, 0x46=70) — the old percent/0xff fractions are gone', () => {
  assert.equal(G.strip.alphaPct, 0x50); assert.equal(G.strip.alpha, undefined);
  assert.equal(G.upPill.alphaPct, 0x64); assert.equal(G.upPill.alpha, undefined);
  assert.equal(G.cancel.band.alphaPct, 0x50);
  assert.equal(G.grid.cellAlphaPct, 0x64); assert.equal(G.grid.cellAlpha, undefined);
  assert.equal(G.nameBox.alphaPct, 0x3c);
  assert.equal(L.keyword.rect.alphaPct, 0x50);
  assert.equal(L.keyword.strip.fill.alphaPct, 0x50);
  assert.equal(L.keyword.footer.box.alphaPct, 0x64);
  assert.equal(L.char.pill.alphaPct, 0x64);
  assert.equal(L.profile.band.alphaPct, 0x46);
  assert.equal(L.profile.grid.alphaPct, 0x50);
  assert.equal(L.profile.footer.box.alphaPct, 0x64);
  assert.equal(L.map.frame.alphaPct, 0x3c);
  assert.equal(L.map.buttons.alphaPct, 0x64);
  assert.equal(L.dscBox.alphaPct, 0x3c);
  assert.equal(L.item.icon.alphaNormalPct, 0x32);
  assert.equal(L.item.icon.alphaSelectedPct, 0x64);
  // every percent constant must be a legal PERCENT (0 draws nothing, 100 opaque,
  // NO clamp: a 0..255 byte in this slot scrambles non-monotonically).
  for (const v of [80, 100, 60, 70, 50, 10]) assert.doesNotThrow(() => rop2AlphaPct(v));
  for (const old of [0x50 / 0xff, 0x64 / 0xff]) assert.throws(() => rop2AlphaPct(old), /PERCENT/); // the old fractions cannot pass
  // rop2AlphaFraction picks the divisor FROM THE FIELD NAME and rejects the old bare `alpha`.
  assert.equal(rop2AlphaFraction({ alphaPct: 100 }), 1);
  assert.equal(rop2AlphaFraction({ alpha255: 255 }), 1);
  assert.throws(() => rop2AlphaFraction({ alpha: 0x64 / 0xff }), /no alpha field/);
  assert.throws(() => rop2AlphaFraction({ alphaPct: 0x64 / 0xff, alpha255: 0x64 }), /carries 2 alpha fields|exactly one/);
});

test('ALPHA DOMAINS: effective canvas opacity per corrected site is the PERCENT (x/100), NOT the old x/0xff', () => {
  const one = (draw) => paintAlphaProbe([draw]);
  // The probe has no pixel access, so the 565 primitives (src/render/rop2/
  // prim565.js) take their canvas fallback: the SAME native coverage (a round
  // rect = its integer arc pixels + three bands; a MenuFrame box = its own
  // fills) painted at the PERCENT opacity. Every recorded fill must carry it.
  const at = (seen, v, msg) => {
    assert.ok(seen.length > 0, `${msg}: painted`);
    assert.deepEqual([...new Set(seen)], [v], msg);
    return seen;
  };
  assert.deepEqual(one({ kind: 'strip', x: 0, y: 190, w: 240, h: 20, rgb: '#151611', alphaPct: 0x50 }), [0.8], 'strip 0x50 -> 0.80 (old /0xff gave 0.314)');
  at(one({ kind: 'up-pill', x: 40, y: -3, w: 160, h: 24, radius: 6, rgb: '#000000', alphaPct: 0x64 }), 1, 'up-pill 0x64 -> 1.00 (old gave 0.392)');
  assert.deepEqual(one({ kind: 'cancel-band', x: 0, y: 391, w: 240, h: 9, rgb: '#0e110c', alphaPct: 0x50 }), [0.8], 'cancel band -> 0.80');
  at(one({ kind: 'cell', x: 53, y: 129, size: 21, radius: 2, rgb: '#1e2217', alphaPct: 0x64 }), 1, 'grid cell -> 1.00 (old 0.392)');
  at(one({ kind: 'kw-rect', x: 22, y: 165, size: 21, radius: 4, alphaPct: 0x50, rgb: '#1e2217' }), 0.8, 'keyword cell rect -> 0.80');
  assert.deepEqual(one({ kind: 'ci-band', x: 0, y: 154, w: 240, h: 85, rgb: '#000000', alphaPct: 0x46 }), [0.7], 'profile band -> 0.70 (old 0.275)');
  at(one({ kind: 'ci-cell', x: 21, y: 248, size: 21, radius: 4, alphaPct: 0x50, rgb: '#1e2217' }), 0.8, 'profile grid cell -> 0.80');
  at(one({ kind: 'round-rect', x: 10, y: 174, w: 20, h: 15, radius: 4, alphaPct: 0x64, rgb: '#7d846a' }), 1, 'floor button -> 1.00');
  assert.deepEqual(one({ kind: 'strip-edge', y: 189, color: '#0e0e0e', alphaPct: 0x50 }), [0.8], 'strip edge lines -> 0.80');
  assert.deepEqual(at(one({ kind: 'dsc-box', y: 346 }), 0.6, 'dsc box -> 0.60 (old 0.235)').length, 7, 'drawItemDscBox = seven fills');
  // move-back-means: opt-row was 1 flat fill; now the 5 drawMenuSelRect fills (body + 4 edges), all 1.00
  assert.deepEqual(one({ kind: 'opt-row', x: 54, y: 166, w: 140, h: 16, alphaPct: 0x64 }), [1, 1, 1, 1, 1], 'opt row -> 1.00');
  assert.deepEqual(one({ kind: 'popup-frame', x: 0, y: 257, w: 240, h: 22, mode: 2, alphaPct: 0x64, edge: '#383838', body: '#000000' }).slice(0, 1), [1], 'item popup frame -> 1.00');
  assert.deepEqual(one({ kind: 'edge-box', x: 120, y: 277, w: 136, h: 18, anchor: 0x11, alphaPct: 0x64, edge: '#383838', fill: '#000000' }).slice(0, 1), [1], 'kw footer box -> 1.00 (old 0.392)');
  assert.deepEqual(one({ kind: 'name-plate', ...ROP2_MENU_GEOMETRY.nameBox, text: 'x' }).slice(0, 1), [0.6], 'name plate box -> 0.60 (old 0.235)');
  // RESTORE GUARD: an op carrying the old bare `alpha` fraction carries no
  // *Pct/*255 field and no legal domain — the guard must refuse to paint it.
  assert.throws(() => one({ kind: 'cell', x: 53, y: 129, size: 21, radius: 2, rgb: '#1e2217', alpha: 0x64 / 0xff }), /rop2 alpha guard/);
  assert.throws(() => one({ kind: 'strip', x: 0, y: 190, w: 240, h: 20, rgb: '#151611', alphaPct: 0x50 / 0xff }), /PERCENT/);
});

test('ALPHA DOMAINS: merge-glow is the BYTE path (GM_DrawEffect) — alpha255 0xc8 stays 200/255; a /100 route would THROW, not mis-draw', () => {
  const seen = paintAlphaProbe([{ kind: 'merge-glow', bank: 'CMENU', child: 2, x: 53, y: 129, anchor: 9, alpha255: 0xc8 }]);
  assert.equal(seen[0], 0xc8 / 255, 'effect path keeps the cited byte 0xc8');
  assert.throws(() => rop2AlphaPct(0xc8), /PERCENT/, '0xc8=200 is itself proof it is not a percent');
  assert.equal(rop2AlphaByte(0xc8), 0xc8 / 255);
  // ItemMenu_drawBg @0x58558 asks ItemPop_isSelectedMergeItem @0x5723c per
  // cell: `ldrsb _itemMenuState; cmp r2,#2; movne r0,#0` (@0x5724c..0x57254),
  // then `ldrsh _itemPopupEnable[0]` (the ItemPop slot) == cell @0x57264 —
  // the glow exists ONLY in state 2 (merge
  // pick) on that slot. _itemMenuState is one byte, so the ItemPop (state 1)
  // and the merge pick (state 2) can never stand together.
  const glows = (menu) => itemPlan(0, [1, 2], menu).filter((d) => d.kind === 'merge-glow');
  const glowOp = glows({ itemState: 2, mergeFirst: 0 });
  assert.equal(glowOp.length, 1);
  assert.deepEqual({ x: glowOp[0].x, y: glowOp[0].y }, { x: 53, y: 129 }, 'on the ItemPop slot (cell 0)');
  assert.equal(glowOp[0].alpha255, 0xc8);
  assert.equal(glowOp[0].alpha, undefined);
  assert.deepEqual(glows({ itemState: 2, mergeFirst: 1 }).map((d) => d.x), [77], 'state 2 glows the picked slot, not the cursor');
  for (const itemState of [0, 1, 3, 4]) {
    assert.deepEqual(glows({ itemState, mergeFirst: 0 }), [], `state ${itemState} draws no merge glow (cmp #2 @0x57250)`);
  }
  assert.deepEqual(glows({ mergeFirst: 0, popupOpen: true }), [], 'the open ItemPop (state 1) is not the merge pick');
});

test('ALPHA DOMAINS: sprite effect parts stay BYTE (/255 via the guard); opaque DM_FillRectRGB / Gbm_DrawGbmImg ops carry NO alpha field at all', () => {
  const rect = paintAlphaProbe([{ kind: 'rect', x: 15, y: 205, w: 210, h: 1, rgb: '#4c4c4c' }]);
  assert.deepEqual(rect, [1], 'divider rect (DM_FillRectRGB) has no alpha argument');
  const hl = describeRoP2MenuDraw({ open: true, tab: 3, sel: 0 }, { inventory: [], mapId: 7 }, content, { miniMapIdx: 7, mapSprite: true, floor: 1 }).draws.filter((d) => d.kind === 'rect');
  assert.ok(hl.every((d) => d.alpha === undefined && d.alphaPct === undefined && d.alpha255 === undefined), 'highlight rect opaque, no alpha field');
  const cur = paintAlphaProbe([{ kind: 'cell-cursor', bank: 'CMENU', child: 4, x: 51, y: 130, anchor: 9 }]);
  assert.deepEqual(cur, [1], 'Gbm_DrawGbmImg cursor is fully opaque');
});

test('BACKDROP: GameMenu_drawBack is a FULL-COVERAGE blend-MODE-3 fill (no alpha field, colour 0x3B5E41 @0x483dc) + 133 white scanlines every 3px at PERCENT 10 — 0x4807c + 0x480b8..0x480dc', () => {
  const plan = describeRoP2MenuDraw({ open: true, tab: 0, sel: 0 }, emptySnap(), content, {});
  const [blend, scan, ...rest] = plan.draws;
  assert.equal(blend.kind, 'backdrop-blend');
  assert.deepEqual({ x: blend.x, y: blend.y, w: blend.w, h: blend.h, rgb: blend.rgb }, { x: 0, y: 0, w: 240, h: 400, rgb: '#3b5e41' }, 'full LCD coverage, colour literal 0x003B5E41 @0x483dc');
  assert.equal(blend.blendMode, 3, '[sp,#4]=#3 at 0x48070 — DM_FillRectBlendingRGB mode index, NOT an alpha');
  assert.equal(blend.alpha, undefined, 'the invented 0x50/0xff alpha is GONE from the backdrop');
  assert.equal(blend.alphaPct, undefined); assert.equal(blend.alpha255, undefined);
  assert.equal(scan.kind, 'backdrop-scanlines');
  assert.deepEqual({ x: scan.x, y: scan.y, w: scan.w, h: scan.h, step: scan.step, count: scan.count, rgb: scan.rgb, alphaPct: scan.alphaPct }, { x: 0, y: 0, w: 240, h: 1, step: 3, count: 133, rgb: '#ffffff', alphaPct: 10 }, 'DM_FillRectAlphaRGB(0,3k,240,1, PERCENT 10 (sb=0xa @0x480b4), 0x00FFFFFF @0x480b8); floor(H/3)=133');
  assert.deepEqual(rest.slice(0, 3).map((d) => d.kind), ['backdrop-scanlines2', 'backdrop-sweep', 'backdrop-wave'], 'the 2px flicker pass, the _iSlowLineY bands and the _iWaveLineY lines sit between the first pass and the covers (0x48104..0x48374)');
  assert.deepEqual(rest.slice(3, 5).map((d) => d.kind), ['cover', 'cover'], 'covers follow (0x482d0..)');
  // effective canvas behaviour: 133 scanline fillRects at globalAlpha 0.1 in
  // white on y = 0,3,...,396 + ONE 0.5-mix backdrop pass (no 0.314 anywhere).
  const seen = [];
  let alpha = 1; let fill = '';
  const ctx = {
    get globalAlpha() { return alpha; }, set globalAlpha(v) { alpha = v; },
    set fillStyle(v) { fill = v; }, get fillStyle() { return fill; },
    save() {}, restore() {}, beginPath() {}, rect() {}, roundRect() {}, fill() {}, stroke() {}, clip() {}, translate() {}, scale() {}, rotate() {},
    drawImage() { return true; }, measureText: () => ({ width: 0 }),
    fillRect(x, y, w, h) { seen.push([x, y, w, h, fill, alpha]); },
  };
  const assets = { banks: { CMENU, GMEM, I: IMG_I }, sprites: {}, spriteImages: {}, font: { font: {}, layout: () => ({ pages: [] }), drawPage: () => 0 } };
  const audit = paintRoP2Menu(ctx, plan, assets);
  // paint order = native order: the 133 rows of the 3px pass come first, then
  // the 200 rows of the 2px pass (phase 0 at frame 0: even rows 0..398).
  const whiteFills = seen.filter((c) => c[4] === '#ffffff' && c[3] === 1 && c[0] === 0 && c[2] === 240);
  assert.equal(whiteFills.length, 333, '133 + 200 white scanline rows painted');
  const scanFills = whiteFills.slice(0, 133);
  assert.ok(scanFills.every((c, i) => c[1] === 3 * i), 'the first pass is y = 0,3,...,396');
  assert.ok(whiteFills.slice(133).every((c, i) => c[1] === 2 * i), 'the second pass is y = 0,2,...,398 (0x48150 loop, offset 0 at frame 0)');
  assert.ok(whiteFills.every((c) => c[5] === 0.1), 'every scanline at 10 percent (0.1), never 0xa/0xff=0.039');
  assert.equal(scanFills[0][1], 0); assert.equal(scanFills[132][1], 396);
  const bd = seen.find((c) => c[4] === '#3b5e41');
  assert.deepEqual(bd.slice(0, 4), [0, 0, 240, 400], 'full-coverage');
  // Recorder stub ctx lacks getImageData, so painter takes the documented fallback (exact: false);
  // live path is the mode-3 565 table, covered by rop2-apk-title-opening-regression.test.js.
  assert.deepEqual(audit.backdrop, { blendMode: 3, rgb: '#3b5e41', w: 240, h: 400, blendPct: 50, exact: false });
  assert.deepEqual(audit.scanlines, { count: 133, step: 3, rgb: '#ffffff', alphaPct: 10 });
  // restore guard: the old kind must not come back
  assert.ok(!plan.draws.some((d) => d.kind === 'dim'), 'the invented 0x50/0xff dim op is gone');
});
