/** RoP2 NATIVE game-menu contract: geometry, anchors, hit zones, tab order,
 *  GMENU/CMENU/GM_T/SPR_GM_T child bindings and the verb plumbing — every
 *  number cited to assets/guest/libroomofprey2.arm32 (symbols
 *  .analysis/rop2/native/guest-symbols2.json; banks/manifest
 *  public/assets2). Mirrors the RoP1 native-menu test discipline. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ROP2_MENU_GEOMETRY,
  ROP2_MENU_LCD,
  ROP2_MENU_BANKS,
  ROP2_MENU_BOTTOM,
  ROP2_TAB_KEYS,
  ROP2_TAB_COUNT,
  describeRoP2MenuDraw,
  validateRoP2MenuAssets,
  paintRoP2Menu,
  roP2MenuText,
  roP2Text,
  roP2MenuBandAudit,
  hfWidth,
  hfAnchorX,
  ROP2_TEXT_BANK_TGM,
  ROP2_TEXT_BANK_TMAINM,
  ROP2_LEAF_GEOMETRY,
} from '../src/render/rop2/menu.js';
import {
  createRoP2NativeMenu,
  resolveRoP2MenuAction,
  topTabAt,
  stripTabAt,
  slotAt,
  popupRowAt,
  keywordCatAt,
  keywordCellAt,
  keywordScrollAt,
  charRowAt,
  profileCellAt,
  dscArrowAt,
  optRowAt,
  inCancel,
  inSubtitle,
  menuQueueEntryValid,
} from '../src/ui/rop2/menu.js';
import { parseSpriteRecord, getMaxFrame } from '../src/render/rop2/sprite.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', import.meta.url), 'utf8'));
const content = JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8'));
const G = ROP2_MENU_GEOMETRY;

function bank(name) {
  const record = manifest.records.find((r) => r.name === name);
  assert.ok(record, `manifest record ${name}`);
  return record.imageIds.map((id) => manifest.images.find((img) => img.id === id));
}

test('_lcdG metrics are cited to DM_Initialize 0x37de8 (W=240 H=400, halves)', () => {
  assert.equal(ROP2_MENU_LCD.W, 240); // strh [r6,#0x4c] @0x37e68
  assert.equal(ROP2_MENU_LCD.H, 400); // strh [r6,#0x4e] @0x37e58
  assert.equal(ROP2_MENU_LCD.CX, 120); // strh [r6,#0x48] @0x37e6c (W>>1)
  assert.equal(ROP2_MENU_LCD.CY, 200); // strh [r6,#0x4a] @0x37e64 (H>>1)
});

test('top pill tab zones are (41+27i, 0, 23, 24) — GameMenu_selectUpSel 0x4716c..0x471c8', () => {
  const z = G.zones.topTabs;
  assert.deepEqual({ x0: z.x0, y: z.y, w: z.w, h: z.h, step: z.step, count: z.count }, { x0: 41, y: 0, w: 23, h: 24, step: 27, count: 6 });
  for (let i = 0; i < 6; i += 1) {
    assert.equal(topTabAt(z.x0 + z.step * i + 11, 12), i, `zone ${i} center hits tab ${i}`);
    assert.equal(topTabAt(z.x0 + z.step * i, 0), i, `zone ${i} corner (inclusive, isPointInZone 0x5ba4c)`);
    assert.equal(topTabAt(z.x0 + z.step * i + z.w, z.y + z.h), i, `zone ${i} far corner inclusive`);
    assert.equal(topTabAt(z.x0 + z.step * i - 1, 12), -1);
    assert.equal(topTabAt(z.x0 + z.step * i + 11, z.y + z.h + 1), -1);
  }
  assert.equal(topTabAt(0, 0), -1);
});

/* Move-back-means: `i === 0 ? -1 : i - 1` + one-step install re-reads the
 * select-popup FILTER (`sub r3,r5,#1` gates r5 in {1,2} while the popup is
 * up, 0x472b4) as an index shift and resurrects the dead-first-icon story
 * (sweep-menu-leaves S8: the call passes r5 to SelectTouchMenuList 0x472e8). */
test('main-strip tab zones are (39+27i, 188, 23, 24), zone i = leaf i, TWO-STEP (cursor then install) — GameMenu_checkTouchPoint 0x47208/0x472e8', () => {
  const z = G.zones.stripTabs;
  assert.deepEqual({ x0: z.x0, y: z.y, w: z.w, h: z.h, step: z.step, count: z.count }, { x0: 39, y: 188, w: 23, h: 24, step: 27, count: 6 });
  for (let i = 0; i < 6; i += 1) assert.equal(stripTabAt(z.x0 + z.step * i + 11, 200), i, `zone ${i} selects leaf ${i} (all six alive, icons at 43+27i)`);
  assert.equal(stripTabAt(39 + 27 * 3 + 11, 200), 3, 'strip tap zone 3 = leaf 3');
  assert.equal(stripTabAt(120, 300), -1);
});

test('subtitle zone (0,106,240,16) and cancel band (0,391,240,9) — selectSubTitle 0x45d88 / KeywordMenu_checkTouchPoint 0x5a5a0', () => {
  assert.deepEqual(G.zones.subtitle, { x: 0, y: 106, w: 240, h: 16 });
  assert.deepEqual(G.zones.cancel, { x: 0, y: 391, w: 240, h: 9 });
  assert.ok(inSubtitle(120, 110));
  assert.ok(!inSubtitle(120, 123));
  assert.ok(inCancel(0, 391));
  assert.ok(inCancel(239, 400));
  assert.ok(!inCancel(120, 390));
});

test('item grid: 6x2 cells, step 24, origin (53,129), 21x21 touch cells — ItemMenu_drawBg 0x58478/0x5841c + checkTouchPoint 0x57c2c..0x57c4c', () => {
  assert.deepEqual(G.grid, {
    ...G.grid,
    x0: 120 - 0x43, y0: 200 - 0x47, step: 0x18, cols: 6, rows: 2, cell: 21, radius: 2, cellRgb: '#1e2217', mergeChild: 2, frameChild: 3, cursorChild: 4,
  });
  // ProcessTouchTable(53,129,24,24) with elem[0xe]/[0x10] = 21 (ItemMenu_
  // OnMsgOpen 0x58b84 setTouchZone): the inclusive cell is 22px wide, then a
  // 2px gap — the old port hit-tested the FULL 24px pitch (invented).
  assert.equal(slotAt(53, 129), 0, 'cell (0,0) corner inclusive');
  assert.equal(slotAt(53 + 21, 129 + 21), 0, 'cell (0,0) far corner inclusive (21 extent)');
  assert.equal(slotAt(53 + 22, 129), -1, '2px inter-cell gap is dead (21 extent, 24 pitch)');
  assert.equal(slotAt(53 + 24, 129 + 24), 7, 'col 1 row 1');
  assert.equal(slotAt(53 + 24 * 5, 129 + 24 + 21), 11, 'last cell (col 5, row 1)');
  assert.equal(slotAt(52, 129), -1);
  assert.equal(slotAt(53, 129 + 48), -1);
  // The grid has NO paging: 12 fixed slots (ItemMenu_init 0x58850 mov r3,#0xc;
  // drawBg 0x5861c cmp #0xc).
  assert.equal(ROP2_LEAF_GEOMETRY.item.slots, 12);
});

/* Move-back-means: the stacked-row reading (rowH 29 as a ROW pitch,
 * popupRowAt testing y-down the dsc box) is exactly the S4 misread —
 * @0x57b34..0x57b6c loops 4 with tx = elem.x + 29i, ty = elem.y + 3. */
test('ItemPop rows are HORIZONTAL columns (63+29i, 260, 26, 16) — ItemPop_initItemPopupList 0x577e0 / checkTouchPoint 0x57b34..0x57b6c', () => {
  assert.equal(G.popup.x, ((240 - 0x75) >> 1) + 2);
  assert.equal(G.popup.y, 400 - 0x8f);
  assert.equal(G.popup.rowH, 29); // kept as the column pitch under its old name (S4 note)
  assert.equal(G.popup.colW, 29);
  assert.equal(G.popup.boxW, 26);
  assert.equal(G.popup.boxH, 16);
  for (let i = 0; i < 4; i += 1) {
    const x0 = 63 + 29 * i;
    assert.equal(popupRowAt(x0 + 10, 268), i, `column ${i} centre`);
    assert.equal(popupRowAt(x0, 260), i, `column ${i} near corner inclusive`);
    assert.equal(popupRowAt(x0 + 26, 276), i, `column ${i} far corner inclusive`);
    assert.equal(popupRowAt(x0 + 27, 268), -1, 'inter-column gap dead (zone w 26, pitch 29)');
    assert.equal(popupRowAt(x0 + 10, 259), -1, 'above the band');
    assert.equal(popupRowAt(x0 + 10, 277), -1, 'below the band');
  }
  assert.equal(popupRowAt(63 + 29 * 4, 268), -1, 'past column 3');
});

test('char rows: (43|50,150+19i,154|141,15) — CharMenu_checkTouchPoint 0x2f770..0x2f824', () => {
  assert.deepEqual(
    { y0: G.charRows.y0, step: G.charRows.step, xs: G.charRows.xSelected, xn: G.charRows.xNormal, ws: G.charRows.wSelected, wn: G.charRows.wNormal, h: G.charRows.h },
    { y0: 200 - 50, step: 0x13, xs: 120 - 0x4d, xn: 120 - 0x46, ws: 0x9a, wn: 0x8d, h: 0xf },
  );
  assert.equal(charRowAt(60, 155, 3, 0), 0, 'current row wide box');
  assert.equal(charRowAt(44, 155, 3, 0), 0);
  assert.equal(charRowAt(44, 155, 3, 1), -1, 'plain row box starts at x=50');
  assert.equal(charRowAt(50, 174, 3, 0), 1);
  assert.equal(charRowAt(50, 193, 3, 0), 2);
  assert.equal(charRowAt(50, 212, 3, 0), -1, 'beyond count');
});

test('keyword leaf: horizontal category tabs (84+20i,129,14|16,15), 8x4 cells 21x21 pitch 24/23 from (26,167), scrollbar (222,160,89) — KeywordMenu_checkTouchPoint 0x5a6dc..0x5a80c', () => {
  assert.deepEqual(G.keyword.cats, { x: 84, y0: 129, step: 20, wNormal: 0xe, wSelected: 0x10, h: 0xf, count: 4 });
  assert.deepEqual({ x0: G.keyword.cells.x0, y0: G.keyword.cells.y0, pitchX: G.keyword.cells.pitchX, pitchY: G.keyword.cells.pitchY, cellW: G.keyword.cells.cellW, cellH: G.keyword.cells.cellH }, { x0: 120 - 0x5e, y0: 200 - 0x21, pitchX: 0x18, pitchY: 0x17, cellW: 21, cellH: 21 });
  assert.deepEqual({ x: G.keyword.scrollbar.x, y: G.keyword.scrollbar.y, len: G.keyword.scrollbar.len }, { x: 120 + 0x66, y: 200 - 0x28, len: 0x59 });
  // tabs are horizontal, hit before the grid; curCat widens to 16.
  assert.equal(keywordCatAt(84 + 3, 135, 0), 0);
  assert.equal(keywordCatAt(84 + 20 + 3, 135, 0), 1);
  assert.equal(keywordCatAt(84 + 20 * 3 + 3, 135, 3), 3);
  assert.equal(keywordCellAt(26, 167, 32), 0);
  assert.equal(keywordCellAt(26 + 24 * 2 + 5, 167 + 23 + 5, 32), 10, 'col 2 row 1 = 8*1+2 (pitch 24/23)');
  assert.equal(keywordCellAt(26 + 24 * 7 + 10, 167, 32), 7, 'last col x=194');
  assert.equal(keywordCellAt(26, 167, 5), 0);
  assert.equal(keywordCellAt(26 + 24, 167, 1), -1, 'beyond onPage (page 2 tail)');
});

test('option rows: (54,170+20i,140,16) — OptMenu_Render 0x491d4 (x 120-0x42), 0x49220 rect 0x8c x 0x10, step 0x14 @0x49354, y0 200-0x1e @0x49c28', () => {
  // y0 moved 166 -> 170 when the sys-row ladder was re-read against the
  // native (sub r6,#0x1e @0x49c28; the earlier 200-0x22 was the port's own
  // guess). rop2-menu-leaves-faithful D2 pins the same word. A move back to
  // 166 means the ladder was re-guessed, not re-read.
  assert.deepEqual({ x0: G.optRows.x0, y0: G.optRows.y0, step: G.optRows.step, w: G.optRows.w, h: G.optRows.h }, { x0: 120 - 0x42, y0: 200 - 0x1e, step: 0x14, w: 0x8c, h: 0x10 });
  assert.equal(optRowAt(100, 170, 4), 0);
  assert.equal(optRowAt(100, 230, 4), 3);
  assert.equal(optRowAt(100, 250, 4), -1);
});

test('tab order binds GameMenu_select 0x47438 case-table (PC+8 = 0x4744c: -1 overview root via SetElementFunc 0x45ce4, 0 ItemMenu_OnMsgOpen 0x58b4c, 1 CharMenu 0x2fabc, 2 KeywordMenu 0x5ae68, 3 MiniMap 0x46fd0, 4 OptMenu 0x46d60, 5 SysMenu 0x46204)', () => {
  // Renumbered with the D1 fix: the old keys parked an overview tab at 0
  // (read off the +4 default slot 0x47448 instead of PC+8) and dropped the
  // sys leaf. Move back = strip taps land one leaf left (faithful D1).
  assert.deepEqual([...ROP2_TAB_KEYS], ['item', 'char', 'keyword', 'map', 'opt', 'sys']);
  assert.equal(ROP2_TAB_COUNT, 6, '_gameMenu[1]=6 written by GameMenu_OnMsgOpen 0x49ff4 in every path (mov r3,#6 @0x4a03c, strb @0x4a040); the overview is OnMsgOpen(-1), not a 7th tab');
});

test('child bindings against the pack manifest: GMENU tabs 1..12, current mark 4, arrows 18/19; CMENU covers 0/1 + cells 2/3/4 + cancel 6; IMG_I 137; GM_T 25 strips', () => {
  assert.equal(ROP2_MENU_BANKS.gmenu, 'i/IMG_GMENU');
  assert.equal(ROP2_MENU_BANKS.cmenu, 'i/IMG_CMENU');
  assert.equal(ROP2_MENU_BANKS.item, 'i/IMG_I');
  assert.equal(ROP2_MENU_BANKS.gmTitle, 'i/IMG_GM_T');
  const gmenu = bank('i/IMG_GMENU');
  assert.equal(gmenu.length, 20);
  for (let i = 1; i <= 12; i += 1) assert.deepEqual({ w: gmenu[i].width, h: gmenu[i].height }, { w: 15, h: 13 }, `GMEM[${i}] 15x13 tab icon`);
  assert.deepEqual({ w: gmenu[18].width, h: gmenu[18].height }, { w: 9, h: 11 }, 'GMEM[18] left arrow');
  assert.deepEqual({ w: gmenu[19].width, h: gmenu[19].height }, { w: 9, h: 11 }, 'GMEM[19] right arrow');
  assert.equal(ROP2_MENU_GEOMETRY.arrows.left.x, 120 - 0x48); // drawLeftRight 0x460f4
  assert.equal(ROP2_MENU_GEOMETRY.arrows.left.y, 3);
  assert.equal(ROP2_MENU_GEOMETRY.arrows.right.x, 120 + 0x42); // 0x46118..0x46124
  assert.equal(ROP2_MENU_GEOMETRY.arrows.right.y, 3);
  const cmenu = bank('i/IMG_CMENU');
  assert.deepEqual({ w: cmenu[0].width, h: cmenu[0].height }, { w: 123, h: 127 });
  assert.deepEqual({ w: cmenu[1].width, h: cmenu[1].height }, { w: 125, h: 119 });
  assert.deepEqual({ w: cmenu[2].width, h: cmenu[2].height }, { w: 19, h: 19 });
  assert.deepEqual({ w: cmenu[3].width, h: cmenu[3].height }, { w: 21, h: 21 });
  assert.deepEqual({ w: cmenu[4].width, h: cmenu[4].height }, { w: 6, h: 7 });
  assert.deepEqual({ w: cmenu[6].width, h: cmenu[6].height }, { w: 18, h: 5 });
  const gm = bank('i/IMG_GM_T');
  assert.equal(gm.length, 25);
  assert.equal(bank('i/IMG_I').length, 137, 'i/IMG_I holds one icon per catalog item (iconIdx)');
});

test('s/SPR_GM_T + s/SPR_M_SUB parse with the RoP2 sprite grammar: 6/11 actions of 15 frames, GM_T actions use the 4-band label strips', () => {
  const payloadOf = (name) => {
    const s = spritesJson.sprites.find((x) => x.name === name);
    assert.ok(s && s.payloadHex, `sprites.json payload ${name}`);
    return Uint8Array.from(s.payloadHex.match(/../g), (h) => Number.parseInt(h, 16));
  };
  const gmt = parseSpriteRecord(payloadOf('s/SPR_GM_T'), 's/SPR_GM_T');
  assert.equal(gmt.actions.length, 6, 'one animated title per tab');
  assert.deepEqual(gmt.actions.map((a, i) => getMaxFrame(gmt, i, 0)), [15, 15, 15, 15, 15, 15]);
  const msub = parseSpriteRecord(payloadOf('s/SPR_M_SUB'), 's/SPR_M_SUB');
  assert.equal(msub.actions.length, 11);
  const gmImages = bank('i/IMG_GM_T');
  const used = new Set();
  for (const action of gmt.actions) {
    for (const part of action.dirs[0].cells[0].parts) used.add(part.child);
  }
  for (const child of used) {
    const widths = new Set(gmt.actions.flatMap((a) => a.dirs[0].cells[0].parts.filter((p) => p.child === child).map((p) => gmImages[p.child].width)));
    assert.ok([...widths].every((wv) => wv > 0), `GM_T child ${child} resolves to a label strip`);
  }
});

test('text banks: bank 1 = t/T_GM (GameMenu_LoadRes 0x4a1e0 mov r0,#1), bank 4 = t/T_MAINM (MenuFrame_LoadMenuRes 0x63b64 mov r0,#4)', () => {
  assert.equal(ROP2_TEXT_BANK_TGM, 1);
  assert.equal(ROP2_TEXT_BANK_TMAINM, 4);
  // The leaves previously routed EVERYTHING through T_GM (bank 1); these are
  // the bank-4 strings the leaves now resolve via roP2Text(content, 4, id).
  assert.equal(roP2Text(content, ROP2_TEXT_BANK_TMAINM, 19), '미입수 키워드');
  assert.equal(roP2Text(content, ROP2_TEXT_BANK_TMAINM, 13), '달성도');
  assert.equal(roP2Text(content, ROP2_TEXT_BANK_TMAINM, 21), '/');
  // bank 1 (T_GM) — the empty-slot label, popup verbs, options
  assert.equal(roP2MenuText(content, G.tgm.emptySlot), '빈 슬롯');
  assert.deepEqual([1, 2, 3, 4].map((i) => roP2MenuText(content, i)), ['사용', '조합', '분해', '전달']);
  assert.deepEqual([14, 15, 16, 17].map((i) => roP2MenuText(content, i)), ['게임복귀', '저장하기', '도움말', '게임종료']);
  assert.equal(roP2MenuText(content, G.tgm.lockedKeyword), '[미입수 키워드]');
  // the bank-4 keyword label must NOT resolve through the old bank-1 route
  assert.notEqual(roP2MenuText(content, 19), '미입수 키워드');
});

function emptySnap() {
  return { inventory: [] };
}
function fakeContent() {
  // Partner rows for the S9.2 combine gate: item 7 + item 8 are listed
  // partners through recipe 50 (mix bytes single-sided, U1); item 9 is not.
  const recipes = [
    { id: 50, in0: 7, in1: 8, result0: 9 },
  ];
  return {
    items: [],
    itemById: new Map([
      [7, { id: 7, name: '가', dsc: '', iconIdx: 1, mix: [50] }],
      [8, { id: 8, name: '나', dsc: '', iconIdx: 2, mix: [50] }],
      [9, { id: 9, name: '다', dsc: '', iconIdx: 3, mix: [] }],
    ]),
    recipes,
    recipeById: new Map(recipes.map((r) => [r.id, r])),
    keywords: [],
    charById: new Map(),
    textBanks: content.textBanks,
    roomTitleByMap: new Map([[0, { name: '식당' }]]),
  };
}

test('describeRoP2MenuDraw: closed plan is null; the OVERVIEW (root element, OnMsgOpen(-1)) draws the native op order (GameMenu_Render 0x49918)', () => {
  assert.equal(describeRoP2MenuDraw({ open: false }, emptySnap(), fakeContent()), null);
  const ops = describeRoP2MenuDraw({ open: true, overview: true, tab: 0, sel: 0 }, emptySnap(), fakeContent());
  const kinds = ops.draws.map((d) => d.kind);
  assert.equal(kinds[0], 'backdrop-blend', 'GameMenu_drawBack 0x4807c = DM_FillRectBlendingRGB blend MODE 3 (NOT an alpha fill)');
  assert.equal(kinds[1], 'backdrop-scanlines', 'the 0x480b8..0x480dc white scanline pass follows the blend fill immediately');
  assert.deepEqual(kinds.slice(2, 5), ['backdrop-scanlines2', 'backdrop-sweep', 'backdrop-wave'],
    'then the 2px flicker pass (0x48104..0x48180), the _iSlowLineY bands (0x48184..0x4820c) and the _iWaveLineY lines (0x48210..0x48374) — all BEFORE the covers');
  assert.deepEqual(kinds.slice(5, 7), ['cover', 'cover'], 'covers close drawBack (0x482d0..0x4830c)');
  assert.equal(kinds[7], 'title-motion', 'GameMenu_drawTitleIcon 0x47ad8 draws GM_T title first');
  assert.equal(kinds[8], 'strip');
  assert.ok(!kinds.includes('sub-title'), 'overview has no sub-title (GameMenu_Render 0x49918 calls only drawBack, drawTitleIcon, drawCancel)');
  assert.ok(!kinds.includes('arrow'), 'overview has no top arrows (drawLeftRight has no caller)');
  assert.equal(kinds.filter((k) => k === 'strip-edge').length, 6, 'three edge lines above (0x47b5c) + below (0x47b8c) the strip');
  assert.deepEqual(ops.draws.filter((d) => d.kind === 'tab-icon').map((d) => [d.child, d.x, d.y]), [
    [7, 43, 193], [2, 70, 193], [3, 97, 193], [4, 124, 193], [5, 151, 193], [6, 178, 193],
  ]);
  const mark = ops.draws.find((d) => d.kind === 'tab-mark');
  assert.equal(mark.bank, 'CMENU', 'GameMenu_drawTitleIcon 0x47bd0 loads _cCMImage (CMENU) for the child 4 selection mark');
  assert.deepEqual([mark.child, mark.x, mark.y], [4, 41, 192], 'current-tab mark child 4 at (x-2, CY-8) — drawTitleIcon 0x47d90 `sub r3,r3,#8` off LCD CY (=192, ONE row above the icon at 193; the old pin floated it 8 rows above the icon)');
  assert.deepEqual(kinds.slice(-2), ['cancel-band', 'cancel-label'], 'drawCancel 0x4738c last');
  const title = ops.draws.find((d) => d.kind === 'title-motion');
  assert.deepEqual([title.sprite, title.anchor.x, title.anchor.y], ['GM_T', 120, 200 - 0x18]);
});

test('describeRoP2MenuDraw: leaf pages swap the strip for the top pill (drawUpSel 0x47de0) and route the leaf content', () => {
  for (const [tab, key] of [[0, 'item'], [1, 'char'], [2, 'keyword'], [3, 'map'], [4, 'opt'], [5, 'sys']]) {
    const ops = describeRoP2MenuDraw({ open: true, tab, sel: 0 }, emptySnap(), fakeContent(), { rosterIds: [0, 1] });
    assert.equal(ops.tabKey, key);
    const kinds = ops.draws.map((d) => d.kind);
    assert.ok(kinds.includes('up-pill'));
    assert.ok(!kinds.includes('strip'), 'leaves never repaint the main strip');
    assert.ok(!kinds.includes('up-tab-mark'), 'the leaf pill has NO current-tab mark: drawUpSel 0x47de0..0x47fb8 selects by child alone (0x47f64 moveq #7 / 0x47f68 movne #1); move back = the copied strip mark returns (it floated at y=-7, off-screen)');
    assert.deepEqual(ops.draws.filter((d) => d.kind === 'up-tab-icon').map((d) => [d.child, d.x]), [1, 2, 3, 4, 5, 6].map((c, i) => [i === tab ? c + 6 : c, 45 + 27 * i]),
      'six leaf icons (drawTitleIcon count 6): normal 1+i, selected 7+i at the cursor leaf — move back = the off-by-one icons');
    const sub = ops.draws.find((d) => d.kind === 'sub-title');
    assert.equal(sub.sprite, 'GM_T', 'leaf subtitle = GM_T with action=tab (drawSubMenuTitle 0x46ebc)');
    assert.equal(sub.action, tab);
  }
});

test('describeRoP2MenuDraw: item leaf emits 12 cell-family ops (selected=CMENU[3], rest=round rect), icons centre-anchored, ItemPop list T_GM 1..4', () => {
  const c = fakeContent();
  c.itemById.set(5, { id: 5, name: '망치', dsc: '단단하다', iconIdx: 9 });
  const snap = { inventory: [5, -1] };
  const menu = { open: true, tab: 0, sel: 0, page: 0, popupOpen: true, popupSel: 1, mergeFirst: null };
  const ops = describeRoP2MenuDraw(menu, snap, c);
  const cells = ops.draws.filter((d) => d.kind === 'cell');
  const sel = ops.draws.filter((d) => d.kind === 'cell-sel-art');
  assert.equal(cells.length + sel.length, 12, 'exactly 12 cell-family ops, ONE page (0x5861c stop at 12)');
  assert.deepEqual(sel[0], { kind: 'cell-sel-art', bank: 'CMENU', child: 3, x: 53, y: 129, anchor: 9 }, 'selected slot = CMENU child 3 INSTEAD of the rect (0x584f0 beq 0x58648)');
  assert.equal(cells.find((d) => d.x === 53 && d.y === 129), undefined, 'the selected cell does NOT also draw a round rect');
  assert.deepEqual({ ...cells.find((d) => d.x === 77) }, { kind: 'cell', x: 77, y: 129, size: 21, radius: 2, rgb: '#1e2217', alphaPct: 100 }, 'cell PERCENT 0x64=100 (0x58514), NOT 0x64/255=39%');
  const icon = ops.draws.find((d) => d.kind === 'slot-icon' && d.bank === 'I');
  assert.deepEqual([icon.child, icon.cx, icon.cy, icon.anchor], [9, 63, 139, 0x12], 'icon = IMG_I[9] centred at cell+10,+10 anchor 0x12 (0x58548)');
  assert.equal(icon.alphaPct, 100, 'selected slot icon PERCENT 0x64 (0x58668, DM_change255Alpha converts)');
  const empty = ops.draws.find((d) => d.kind === 'slot-icon' && d.bank === 'GMEM');
  assert.deepEqual([empty.child, empty.cx, empty.cy, empty.anchor], [0, 53 + 24 + 10, 139, 0x12], 'empty slot draws the GMEM[0] dot at the SAME centre (0x579c0)');
  assert.equal(empty.alphaPct, 50, 'unselected icon PERCENT 0x32 (0x58524)');
  const labels = ops.draws.filter((d) => d.kind === 'popup-label');
  assert.deepEqual(labels.map((l) => l.text), ['사용', '조합', '분해', '전달']);
  assert.deepEqual(labels.map((l) => [l.x, l.y]), [[63, 263], [92, 263], [121, 263], [150, 263]],
    'the action band is HORIZONTAL: left-anchored at elem.x + 29i, y = elem.y + 6 (0x57554/0x575b0) — the old vertical stack painted the labels down the dsc box');
  assert.deepEqual(ops.draws.filter((d) => d.kind === 'popup-cursor').map((c) => [c.x, c.y, c.w, c.h]), [[92 - 2, 260, 26, 16]],
    'selected cursor 26x16 at (elem.x-2 + 29i, elem.y+3) (0x5762c..0x57670)');
  assert.ok(labels[0].color === '#6e6e6e' && labels[1].color === '#ffffff', 'selected white, others #6e6e6e (0x5755c/0x5762c)');
  assert.equal(ops.draws.find((d) => d.kind === 'name-plate').text, '망치');
  assert.equal(ops.draws.find((d) => d.kind === 'dsc-box').y, 346);
  const disabled = describeRoP2MenuDraw({ ...menu, transferDisabled: true, popupSel: 3 }, snap, c);
  // drawItemPopup @0x5754c tests `i == 3` FIRST and, while
  // _itemPopupEnable[3] == -2 (@0x575d4 cmn #2), paints 0x2f2f2f with no
  // cursor box (@0x575e0) — the selection colour never reaches the dead
  // column (the old pin painted it white, a non-native branch order).
  assert.equal(disabled.draws.filter((d) => d.kind === 'popup-label')[3].color, '#2f2f2f');
  assert.equal(disabled.draws.filter((d) => d.kind === 'popup-cursor').length, 0);
});

test('painter records native anchors (covers anchor 0x24 → (115,281); cancel label → (212,390))', () => {
  const gmenu = bank('i/IMG_GMENU').map((img) => ({ width: img.width, height: img.height }));
  const cmenu = bank('i/IMG_CMENU').map((img) => ({ width: img.width, height: img.height }));
  const assets = {
    banks: { GMEM: gmenu, CMENU: cmenu, I: [], GM_T_IMAGES: [] },
    sprites: {},
    spriteImages: { GM_T: [], M_SUB: [] },
    font: { font: {}, layout: () => ({ pages: [{ lines: [] }] }), drawPage: () => 1 },
  };
  const ops = describeRoP2MenuDraw({ open: true, overview: true, tab: 0 }, emptySnap(), fakeContent());
  const calls = [];
  const ctx = {
    save() {}, restore() {}, beginPath() {}, fill() {}, rect() {}, fillRect() {},
    drawImage(img, x, y) { calls.push([img, x, y]); },
    set fillStyle(v) { this._f = v; }, get fillStyle() { return this._f; },
    set globalAlpha(v) {}, set strokeStyle(v) {},
  };
  const audit = paintRoP2Menu(ctx, ops, assets);
  assert.deepEqual(audit.covers, [{ child: 0, x: 0, y: 0 }, { child: 1, x: 115, y: 281 }]);
  assert.deepEqual([audit.cancel.label.child, audit.cancel.label.x, audit.cancel.label.y, audit.cancel.label.w, audit.cancel.label.h], [6, 212, 390, 18, 5]);
  assert.deepEqual(audit.tabs.map((t) => [t.child, t.x, t.y]), [
    [7, 43, 193], [2, 70, 193], [3, 97, 193], [4, 124, 193], [5, 151, 193], [6, 178, 193],
  ]);
});

test('painter paints the GM_T title effect parts (sprite cells are DM_DrawEffect mode 0x10 records)', () => {
  const gmt = parseSpriteRecord(Uint8Array.from(spritesJson.sprites.find((x) => x.name === 's/SPR_GM_T').payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), 's/SPR_GM_T');
  // .px surfaces: the wide parts run the shared canvas-free 565 rasterizer
  // (paintWidePartOp), the same convention as the title/menu-depth lanes.
  const gmImages = bank('i/IMG_GM_T').map((img) => ({ width: img.width, height: img.height, px: new Uint8ClampedArray(img.width * img.height * 4) }));
  const assets = {
    banks: { GMEM: [], CMENU: [{ width: 123, height: 127 }, { width: 125, height: 119 }, { width: 19, height: 19 }, { width: 21, height: 21 }, { width: 6, height: 7 }, {}, { width: 18, height: 5 }], I: [] },
    sprites: { GM_T: gmt, M_SUB: gmt },
    spriteImages: { GM_T: gmImages, M_SUB: gmImages },
    font: { font: {}, layout: () => ({ pages: [{ lines: [] }] }), drawPage: () => 1 },
    tick: 0,
  };
  const ops = describeRoP2MenuDraw({ open: true, overview: true, tab: 0 }, emptySnap(), fakeContent());
  let drawn = 0;
  let rasterized = 0;
  const ctx = {
    save() {}, restore() {}, beginPath() {}, fill() {}, rect() {}, fillRect() {}, translate() {}, scale() {},
    get canvas() { return { width: 240, height: 400 }; }, // the rasterizer clips to ctx.canvas (the live LCD)
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }; },
    putImageData(d, x, y) { rasterized += 1; assert.ok(x >= 0 && x <= 240 && y >= 0 && y <= 400, `wide part raster inside LCD: ${x},${y}`); },
    drawImage(img, x, y) {
      drawn += 1;
      assert.ok(x >= 0 && x <= 240 && y >= 0 && y <= 400, `title part inside LCD: ${x},${y}`);
    },
    set fillStyle(v) {}, set globalAlpha(v) {},
  };
  const audit = paintRoP2Menu(ctx, ops, assets);
  assert.ok(audit.title && audit.title.parts >= 4, 'GM_T main title draws its 4 label bands');
  assert.equal(audit.subTitle, null, 'GameMenu_Render 0x49918 overview has no M_SUB subtitle');
  assert.equal(audit.title.cell, 0);
  assert.ok(drawn + rasterized >= 4, `title parts paint (drawn=${drawn} rasterized=${rasterized})`);

  const leafOps = describeRoP2MenuDraw({ open: true, tab: 0, sel: 0 }, emptySnap(), fakeContent(), { rosterIds: [0, 1] });
  const leafAudit = paintRoP2Menu(ctx, leafOps, assets);
  assert.ok(leafAudit.subTitle && leafAudit.subTitle.parts >= 1, 'leaf subtitle row draws (drawSubMenuTitle 0x46e28)');
});

test('validateRoP2MenuAssets fails closed on missing banks / sizes (never a DOM fallback)', () => {
  const okAssets = {
    banks: {
      GMEM: Array.from({ length: 20 }, (_x, i) => ({ width: i === 0 ? 5 : (i >= 1 && i <= 12 ? 15 : (i >= 18 ? 9 : 25)), height: i >= 18 ? 11 : (i >= 13 && i <= 17 ? 5 : (i === 0 ? 5 : 13)) })),
      CMENU: [{ width: 123, height: 127 }, { width: 125, height: 119 }, { width: 19, height: 19 }, { width: 21, height: 21 }, { width: 6, height: 7 }, {}, { width: 18, height: 5 }],
      I: [{ width: 13, height: 17 }],
    },
    sprites: { GM_T: {}, M_SUB: {} },
    spriteImages: { GM_T: [{ width: 32, height: 3 }] },
    font: { font: {}, layout: () => ({ pages: [{}] }), drawPage: () => 0 },
  };
  const ops = describeRoP2MenuDraw({ open: true, overview: true, tab: 0 }, emptySnap(), fakeContent());
  assert.equal(validateRoP2MenuAssets(ops, okAssets), true);
  assert.throws(() => validateRoP2MenuAssets(ops, { ...okAssets, banks: { ...okAssets.banks, CMENU: [] } }), /rop2 native menu art unavailable/);
  assert.throws(() => validateRoP2MenuAssets(ops, { ...okAssets, sprites: {} }), /s\/SPR_GM_T/);
});

test('owner: opens on the overview root, root cursor wraps mod 6 without installing, OK installs, cancel chain leaf→overview→close', () => {
  const hostSnap = { inventory: [] };
  const m = createRoP2NativeMenu({ getSnapshot: () => hostSnap, getRoster: () => [0, 1, 2], getContent: () => fakeContent() });
  assert.equal(m.isOpen(), false);
  const epoch = m.open();
  assert.equal(m.isOpen(), true);
  assert.equal(m.snapshot().overview, true, 'MENU opens the root (OnMsgOpen(-1): mvn r0,#0 @0x3d45c/@0x45048)');
  assert.equal(m.snapshot().tab, 0, 'root holds elem[0]=0 (@0x4a080)');
  m.key('right');
  assert.equal(m.snapshot().tab, 1, 'root right steps the strip cursor (GameMenu_LeftRight = keyLeftRight 0x612f4)');
  assert.equal(m.snapshot().overview, true, 'the cursor move does NOT install a leaf');
  m.key('left');
  m.key('left');
  assert.equal(m.snapshot().tab, 5, 'root cursor wraps mod 6 (shiftCurSel3 0x6126c)');
  assert.deepEqual(m.confirm(), { type: 'enter-tab', tab: 5 }, 'OK on the root tails GameMenu_select(elem[0]) @0x49fbc');
  assert.equal(m.snapshot().overview, false);
  m.cancel();
  assert.equal(m.snapshot().overview, true, 'leaf CLR re-installs the root (GameMenu_SetElementFunc); elem[0] stands');
  assert.equal(m.isOpen(), true);
  m.cancel();
  assert.equal(m.isOpen(), false, 'root CLR closes (GameMenu_Close 0x49940 via KeyPressed -16 @0x49fd0)');
  assert.notEqual(m.open(), epoch, 'epoch bumps on open/close (queue staleness guard)');
});

test('owner: single taps — strip moves the cursor then the equal re-tap installs, slot re-tap opens the popup, popup COLUMN taps pick rows, band closes', () => {
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [7, 8, -1, -1] }),
    getRoster: () => [0, 1],
    getContent: () => fakeContent(),
  });
  m.open();
  let res = m.touch(39 + 27 * 1 + 11, 200);
  assert.equal(res.verdict, 'strip-tab-move', 'SelectTouchMenuList @0x61bfc unequal branch: cursor move only');
  assert.equal(res.tab, 1, 'zone 1 = leaf 1 = char (S8 — zone i selects leaf i)');
  assert.equal(m.snapshot().overview, true, 'a cursor move never installs the leaf');
  res = m.touch(39 + 27 * 1 + 11, 200);
  assert.equal(res.verdict, 'strip-tab');
  assert.equal(res.tab, 1, 'the EQUAL second tap injects key -5 = GameMenu_select(1)');
  assert.equal(m.snapshot().overview, false);
  assert.equal(m.snapshot().installed, 1);
  // The strip only exists on the root: once a leaf is installed, tabs move
  // through the top pill (selectUpSel 0x47110) — and the LEAF installs the
  // tapped zone at once (CharMenu_checkTouchPoint @0x2f6bc-0x2f6ec `strb
  // r5,[_gameMenu]; bl GameMenu_select`; no SelectTouchMenuList two-step).
  res = m.touch(41 + 27 * 1 + 11, 12);
  assert.equal(res.verdict, 'consume', 'the leaf\'s own zone does nothing (@0x2f6d4 cmp #1)');
  res = m.touch(41 + 27 * 2 + 11, 12);
  assert.equal(res.verdict, 'tab');
  assert.equal(res.tab, 2, 'ONE tap installs leaf 2 = keyword');
  assert.equal(m.snapshot().installed, 2);
  m.selectTab(0);
  // MenuFrame_ProcessTouchTable @0x61ac0: a tap on the CURSOR cell posts OK
  // (nBASE_KeyPressed(-5) @0x61adc) — ItemMenu_init homed the cursor on
  // slot 0 (@0x58870), so the first tap on it opens the ItemPop
  // (existItem @0x57da8). A tap on another cell only moves the cursor.
  res = m.touch(65 + 24, 141);
  assert.equal(res.verdict, 'slot');
  assert.equal(m.snapshot().popupOpen, false, 'a new cell: cursor move only (@0x61ac8 strbne)');
  res = m.touch(65, 141);
  assert.equal(m.snapshot().sel, 0);
  res = m.touch(65, 141);
  assert.equal(res.verdict, 'slot');
  assert.equal(m.snapshot().popupOpen, true, 'the tap on the cursor cell = OK = ItemPop opens');
  res = m.touch(63 + 29 * 2 + 10, 268);
  assert.equal(m.snapshot().popupSel, 2, 'disassemble COLUMN picked (S4 — (63+29i, 260, 26, 16))');
  assert.equal(m.snapshot().popupOpen, true, 'a column tap only moves the cursor; select needs OK/second tap');
  res = m.touch(63 + 29 * 2 + 10, 268);
  // Item 7 has no DI_4 row: processItemDisAsm @0x57f24 → state 4, the
  // 분해가 불가능 band; the next tap anywhere closes it (@0x57b28 -5).
  assert.deepEqual(res.intent, { type: 'disassemble-refused', slot: 0, initUseData: true });
  assert.equal(m.snapshot().popupOpen, false);
  assert.equal(m.snapshot().itemState, 4);
  res = m.touch(120, 300);
  assert.equal(m.snapshot().itemState, 0, 'band closed by a tap (ItemPop_close @0x572c8)');
  res = m.touch(120, 395);
  assert.equal(res.verdict, 'cancel');
  assert.equal(res.intent.type, 'to-overview');
  assert.equal(m.snapshot().overview, true, 'leaf cancel re-installs the root (elem[0] stands)');
  m.touch(120, 395);
  assert.equal(m.isOpen(), false);
});

test('owner: the merge pick — a non-partner confirm is the processItemMerge FAILURE (state 3, 조합에 실패 band), the partner fires the native bag verb', () => {
  const inv = [7, 8, 9];
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: inv }),
    getRoster: () => [0],
    getContent: () => fakeContent(),
  });
  m.open(0);
  const opened = m.confirm();
  assert.equal(opened.type, 'open-popup', 'ONE OK on an occupied cursor slot opens the ItemPop (existItem @0x57da8)');
  m.state.popupSel = 1;
  const arm = m.confirm();
  assert.equal(arm.type, 'combine-arm');
  assert.equal(m.snapshot().mergeFirst, 0);
  // Slot 2 (item 9) is NOT a listed partner of item 7. ItemPop_keyPressed_
  // SelectMerger refuses only the HELD slot (@0x581b0 isSelectedMergeItem);
  // anything else runs processItemMerge @0x57f4c, whose table miss is
  // setState(3) @0x57fa4 — the failure band, never a silent caret move.
  m.touch(65 + 24 * 2, 141);
  assert.equal(m.snapshot().sel, 2, 'the caret moved to the tapped slot');
  const miss = m.confirm();
  assert.equal(miss, null, 'no bag verb');
  assert.equal(m.snapshot().itemState, 3, 'state 3 = T_GM[7] band (@0x58828)');
  assert.equal(m.snapshot().mergeFirst, null, 'the merge pick is over');
  m.confirm(); // any key closes the band (@0x58ac0 ItemPop_close): cursor back on the held slot
  assert.equal(m.snapshot().sel, 0);
  // Re-arm and pick the listed partner (recipe 50).
  m.confirm();
  m.state.popupSel = 1;
  m.confirm();
  m.touch(65 + 24, 141);
  assert.equal(m.snapshot().sel, 1);
  const hit = m.confirm();
  assert.equal(hit.type, 'combine');
  assert.deepEqual([hit.held, hit.partner, hit.results], [0, 1, [9, -1]]);
  assert.deepEqual(hit.bag.slice(0, 3), [9, 9, -1], 'Item_removeItem(1), (0) shift the spare 9 down, then Item_insertItem(9) fills the first hole (@0x5804c/@0x58064/@0x5807c)');
});

test('owner: the ItemPop merge row arms the pick; the partner tap fires (ItemPop_setMergedItem 0x57300 path)', () => {
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [7, 8] }),
    getRoster: () => [0],
    getContent: () => fakeContent(),
  });
  m.open(0);
  const opened = m.confirm();
  assert.equal(opened.type, 'open-popup', 'ItemMenu_keyPressed_SelectItem OK @0x57da8 opens at once (the old two-OK gate was port-only)');
  assert.equal(m.snapshot().popupOpen, true);
  m.state.popupSel = 1;
  const arm = m.confirm();
  assert.equal(arm.type, 'combine-arm');
  assert.equal(m.snapshot().mergeFirst, 0);
  assert.equal(m.snapshot().popupOpen, false);
  m.touch(65 + 24, 141);
  assert.equal(m.snapshot().sel, 1);
  const second = m.confirm();
  assert.equal(second.type, 'combine');
  assert.deepEqual([second.held, second.partner], [0, 1]);
});

test('owner: transfer enters the char picker and the pick carries the source slot (ItemPop_select case 3 → CharSelMenu_OnMsgOpen 0x2fef8)', () => {
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [7, 8] }),
    getRoster: () => [1, 2],
    getContent: () => fakeContent(),
  });
  m.open(0);
  m.confirm();
  m.state.popupSel = 3;
  const enter = m.confirm();
  assert.equal(enter.type, 'enter-transfer-char');
  // The picker is CharSelMenu over _charMenu: CharMenu_Render draws the list
  // (installed 1) while _gameMenu[0] — the pill cursor / subtitle action —
  // stays on the item leaf (CharSelMenu_OnMsgOpen writes no _gameMenu byte).
  assert.equal(m.snapshot().installed, 1, 'the picker shows the char list (elem 1)');
  assert.equal(m.snapshot().tab, 0);
  m.state.sel = 1;
  const pick = m.confirm();
  assert.deepEqual(pick, { type: 'transfer-char', charId: 2, slot: 0, itemType: 7 });
});

test('resolveRoP2MenuAction maps intents to the EXISTING verbs with close semantics', () => {
  assert.deepEqual(resolveRoP2MenuAction({ type: 'use', slot: 3 }), { op: 'facade', facade: 'selectUseSlot', args: [3], closeMenu: true });
  assert.deepEqual(resolveRoP2MenuAction({ type: 'combine', held: 0, partner: 1 }), { op: 'facade', facade: 'combineSlots', args: [0, 1] },
    'U9: ItemPop_setMergedItem @0x57300 emits no notify tail, so the menu layer carries no merge notice (the old noticeText is dropped); move back = an unnative merge notice');
  assert.deepEqual(resolveRoP2MenuAction({ type: 'disassemble', slot: 2 }), { op: 'facade', facade: 'disassembleSlot', args: [2] });
  const transfer = resolveRoP2MenuAction({ type: 'transfer-char', charId: 2, slot: 0 });
  assert.equal(transfer.facade, 'transferItem');
  assert.deepEqual(transfer.args, [0, 2]);
  assert.equal(transfer.closeMenu, true);
  assert.deepEqual(resolveRoP2MenuAction({ type: 'opt-row', row: 'save' }), { op: 'facade', facade: 'saveProfile' });
  assert.equal(resolveRoP2MenuAction({ type: 'opt-row', row: 'help' }).op, 'facade');
  assert.deepEqual(resolveRoP2MenuAction({ type: 'keyword-view', cat: 1, index: 4 }), { op: 'facade', facade: 'keywordView', args: [1, 4] });
  assert.deepEqual(resolveRoP2MenuAction({ type: 'open-char-info', charId: 2 }), { op: 'sync' });
  assert.deepEqual(resolveRoP2MenuAction({ type: 'open-keyword-dsc', kwId: 7, cat: 1 }), { op: 'sync', markKeywordRead: 7 });
  assert.equal(resolveRoP2MenuAction(null).op, 'none');
  assert.equal(resolveRoP2MenuAction({ type: 'ack-notice' }).op, 'sync');
});

test('menuQueueEntryValid keeps only the live menu owner', () => {
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getRoster: () => [], getContent: () => fakeContent() });
  const epoch = m.open(0);
  const session = {};
  const snap = m.snapshot();
  assert.equal(menuQueueEntryValid({ menuOwned: true, session, epoch, rev: snap.rev }, session, epoch, snap.rev), true);
  assert.equal(menuQueueEntryValid({ menuOwned: true, session, epoch, rev: snap.rev }, session, epoch + 1, snap.rev), false);
  assert.equal(menuQueueEntryValid({ menuOwned: true, session, epoch, rev: snap.rev }, session, epoch, snap.rev + 1), false);
  assert.equal(menuQueueEntryValid(null, session, 0, 0), true);
  assert.equal(menuQueueEntryValid({ menuOwned: false, session, epoch: 9, rev: 9 }, session, epoch, snap.rev), true);
});

test('hfWidth uses the real RoP2 native advance + initial 1 unit per HF_GetWidth @0x524dc / HF_GetWidth2 @0x523cc (Korean 11, ASCII 6)', () => {
  // S06-V02: HF_GetWidth2 @0x523cc starts with width 1 (@0x523fc), then adds
  // glyph advances (Korean 11, ASCII 6) for displayed glyphs, returning 0 if empty.
  assert.equal(hfWidth('아이템'), 34);
  assert.equal(hfWidth('OK'), 13);
  assert.equal(hfWidth(''), 0);
  assert.equal(hfWidth('|도움말&'), 34, 'escapes consume no width');
  assert.equal(hfAnchorX(120, '|도움말&', 1), 103, 'HelpMenu header centered at 103 per 0x55f78-0x55f88');
  assert.notEqual(hfWidth('아이템'), 48, 'the old 16px/char estimate is gone');
});

test('band ownership: while the menu owns the frame the idle MENU/CLR label and quick-row icons are ABSENT (single-owner dispatch)', () => {
  // Native proof: MainFrame_Render 0x5b80c tail-calls ONE element Render slot
  // (GOT 0x968); the band painters (drawUIBack 0x44424 quick kind1 + fill
  // kind2 + MENU 0x444c4, drawGameBotUI 0x44bb0, drawQuickIcon 0x44324) are
  // ONLY called from GameFrame_Render 0x45850 — never from any menu Render.
  // GameMenu_Close 0x49940 re-arms GameFrame at 0x4997c -> 0x432f4.
  const roomAudit = {
    owner: 'idle',
    fill: { x: 0, y: 391, w: 240, h: 9 },
    icons: [{ child: 0, x: 54, y: 374, w: 15, h: 13 }],
    menuLabel: { child: 12, x: 202, y: 392, w: 36, h: 7 },
  };
  const menu = roP2MenuBandAudit(true, roomAudit);
  assert.equal(menu.owner, 'menu');
  assert.ok(!('menuLabel' in menu), 'the idle HUD MENU/CLR label op is NOT part of the menu-open band audit');
  assert.ok(!('icons' in menu), 'the quick-row children 0..4 are NOT part of the menu-open band audit');
  assert.ok(!('skipLabel' in menu));
  assert.ok(!('fill' in menu), 'the band fill comes from GameMenu_drawCancel 0x4738c, not GameFrame_drawUIBack');
  assert.deepEqual(menu.band, { x: 0, y: 391, w: 240, h: 9 }); // drawCancel 0x473ac..0x473d4
  assert.deepEqual(menu.cancelLabel, { child: 6, x: 212, y: 390, w: 18, h: 5 }); // 0x473d8..0x473fc anchor 0x24
  assert.equal(roP2MenuBandAudit(false, roomAudit), roomAudit, 'closed menu: the GameFrame band owner is restored (GameFrame_SetElementFunc 0x432f4)');
  assert.equal(roP2MenuBandAudit(false, null), null);
});

test('every menu-owned paint has EXACTLY ONE band fill + ONE band label, and the erase covers the full idle footprint', () => {
  for (const tab of [0, 1, 2, 3, 4, 5]) {
    for (const menu of [
      { open: true, tab, sel: 0, overview: tab === 0 },
      { open: true, tab, sel: 1, popupOpen: true, popupSel: 0 },
      { open: true, tab, sel: 0, notice: { text: '테스트' } },
    ]) {
      const ops = describeRoP2MenuDraw(menu, { inventory: [5, 7] }, fakeContent2(), { rosterIds: [0, 1] });
      const kinds = ops.draws.map((d) => d.kind);
      assert.equal(kinds.filter((k) => k === 'cancel-band').length, 1, `tab ${tab}: one band fill`);
      assert.equal(kinds.filter((k) => k === 'cancel-label').length, 1, `tab ${tab}: one band label`);
      assert.ok(!kinds.some((k) => k !== 'cancel-label' && /hud|idle|quick|menu-label/i.test(k)), `tab ${tab}: no HUD band ops`);
      const tail = kinds.slice(-2);
      assert.deepEqual(tail, ['cancel-band', 'cancel-label'], `tab ${tab}: the cancel band is painted last (GameMenu_Render 0x49924)`);
    }
  }
  function fakeContent2() {
    return {
      items: [], itemById: new Map([[5, { name: 'a', dsc: 'b', iconIdx: 1 }], [7, { name: 'c', dsc: 'd', iconIdx: 2 }]]),
      keywords: [], charById: new Map(), textBanks: content.textBanks, roomTitleByMap: new Map([[0, { name: '식당' }]]),
    };
  }
  // The erase strip must cover every idle footprint: quick backings/icons from
  // y=372 (ROP2_HUD quickRow), the MENU label to y=399 (202,392,36,7), and
  // the fill 391..400 (GameFrame_drawUIBack 0x444a0/0x444c4 / drawQuickIcon
  // 0x443f4) — and must stop at the viewport floor (350) so the room stays.
  const e = ROP2_MENU_BOTTOM.eraseBottom;
  assert.deepEqual(e, { x: 0, y: 350, w: 240, h: 50 }); // ROP2_HUD_LETTERBOX_BANDS[1]
  assert.ok(e.y <= 372 && e.y + e.h >= 400, 'erase covers quick row + label + fill entirely');
  assert.ok(e.y >= 52 + 296, 'erase stays below the room viewport (boot VIEWPORT_Y+H = 348)');
});

