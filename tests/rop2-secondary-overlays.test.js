/** Pack-2 secondary-menu surface fixes, group 2:
 *  SM-01 quit/help replace the sys leaf element; F-05 help sections 6/7
 *  special layouts. Each behavior test FAILS on the pre-fix port.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { describeRoP2MenuDraw, rop2HelpPageLines } from '../src/render/rop2/menu.js';
import {
  ROP2_HELP_PRODUCT, ROP2_HELP_VERSION, ROP2_HELPMENU,
} from '../src/render/rop2/secondary.js';
import { describeRoP2TitleHelpDraw } from '../src/render/rop2/title.js';
import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';

const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8')));
const BIN = fs.readFileSync(new URL('../.analysis/rop2/native/assets/guest/libroomofprey2.arm32', import.meta.url));
const u32 = (va) => BIN.readUInt32LE(va);
const cstr = (va) => {
  let end = va;
  while (BIN[end] !== 0) end += 1;
  return BIN.subarray(va, end);
};

/* ---------------- SM-01: modal replaces the sys element ---------------- */

test('SM-01 guest words: quit/help render + element install, no leaf draws', () => {
  assert.equal(u32(0x48408), 0xebfffef1, 'bl drawBack @0x48408');
  assert.equal(u32(0x4840c), 0xebfffa85, 'bl drawSubMenuTitle @0x4840c');
  assert.equal(u32(0x485a4), 0xebfffb78, 'bl drawCancel @0x485a4');
  assert.equal(u32(0x45c2c), 0xeb005753, 'bl MainFrame_ElementAt @0x45c2c (quit install)');
  assert.equal(u32(0x461d0), 0xeb0055ea, 'bl MainFrame_ElementAt @0x461d0 (help install)');
});

function sysMenu(extra = {}) {
  return { open: true, tab: 5, installed: 5, sel: 3, ...extra };
}

test('SM-01 quit plan: back + subtitle + overlay + cancel, no leaf chrome or rows', () => {
  const ops = describeRoP2MenuDraw(sysMenu({ quitConfirm: { v: 0 } }), { inventory: [] }, content);
  const kinds = ops.draws.map((d) => d.kind);
  assert.equal(kinds.filter((k) => k === 'up-pill').length, 0, 'no leaf up-pill');
  assert.equal(kinds.filter((k) => k === 'up-tab-icon').length, 0, 'no leaf tab icons');
  // The two popup buttons are the ONLY opt-rows (the 4 sys leaf rows are gone).
  assert.equal(kinds.filter((k) => k === 'opt-row').length, 2);
  assert.ok(kinds.includes('popup-frame'), 'quit frame kept');
  assert.ok(kinds.includes('sub-title'), 'subtitle kept');
  assert.ok(kinds.includes('cancel-band'), 'cancel kept');
  assert.ok(kinds.includes('backdrop-blend'), 'drawBack kept');
});

test('SM-01 help plan: no leaf chrome or rows, modal tabs kept', () => {
  const ops = describeRoP2MenuDraw(sysMenu({ sel: 2, help: { section: 0, page: 0 } }), { inventory: [] }, content);
  const kinds = ops.draws.map((d) => d.kind);
  assert.equal(kinds.filter((k) => k === 'up-pill').length, 0);
  assert.equal(kinds.filter((k) => k === 'up-tab-icon').length, 0);
  assert.equal(kinds.filter((k) => k === 'opt-row').length, 0);
  assert.equal(kinds.filter((k) => k === 'help-tab').length, 8, 'modal keeps its own tabs');
  assert.ok(kinds.includes('sub-title'));
  assert.ok(kinds.includes('cancel-band'));
});

test('SM-01 sys leaf without a modal still draws chrome + 4 rows', () => {
  const ops = describeRoP2MenuDraw(sysMenu(), { inventory: [] }, content);
  const kinds = ops.draws.map((d) => d.kind);
  assert.equal(kinds.filter((k) => k === 'up-pill').length, 1);
  assert.equal(kinds.filter((k) => k === 'up-tab-icon').length, 6);
  assert.equal(kinds.filter((k) => k === 'opt-row').length, 4);
});

test('SM-01 owner path: sys row 3 OK -> quit plan without leaf rows', () => {
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m.open(5);
  m.key('down'); m.key('down'); m.key('down');
  m.key('OK');
  const ops = describeRoP2MenuDraw(m.snapshot(), { inventory: [] }, content);
  const kinds = ops.draws.map((d) => d.kind);
  assert.equal(kinds.filter((k) => k === 'up-pill').length, 0);
  assert.equal(kinds.filter((k) => k === 'opt-row').length, 2);
});

/* ---------------- F-05: section 6/7 special layouts ---------------- */

test('F-05 guest words: section branches, black fg, fill color, rect, label', () => {
  assert.equal(u32(0x48754), 0x0a00000c, 'beq section-7 skip @0x48754');
  assert.equal(u32(0x48764), 0x0a00014c, 'beq section-6 label @0x48764');
  assert.equal(u32(0x487d0), 0xe3a00000, 'mov r0,#0 @0x487d0');
  assert.equal(u32(0x487d4), 0xebffb3de, 'bl DM_SetFgColor @0x487d4 (rect+grid black)');
  assert.equal(u32(0x490b8), 0x002c5bad, 'FillRectRGB color @0x490b8');
  assert.equal(u32(0x48814), 0xe3a030c5, 'rect w 197 @0x48814');
  assert.equal(u32(0x48804), 0xe3a0c05c, 'rect h 92 @0x48804');
  assert.equal(u32(0x48cd8), 0xe281100a, 'label x 14+10=24 @0x48cd8');
  assert.equal(u32(0x48cdc), 0xe282205d, 'label y 204+93=297 @0x48cdc');
  assert.deepEqual([...cstr(0x85ef8)].map((b) => String.fromCharCode(b)).join(''), 'v.1.0.1');
  assert.deepEqual([...cstr(0x86140)], [0xb0, 0xcb, 0xc0, 0xba, 0xb9, 0xe6, 0x32], 'cp949 검은방2 @0x86140');
  assert.deepEqual([...cstr(0x86128)], [0x5b, 0x38, 0x2e, 0x20, 0xc1, 0xa6, 0xc7, 0xb0, 0xc1, 0xa4, 0xba, 0xb8, 0x5d], 'cp949 [8. 제품정보] @0x86128');
});

test('F-05 shared tables carry the decoded section-7/6 geometry', () => {
  assert.deepEqual({ ...ROP2_HELP_PRODUCT.fill }, { x: 14, y: 204, w: 212, h: 111, color: '#2c5bad' });
  assert.deepEqual({ ...ROP2_HELP_PRODUCT.page0.rect }, { x: 19, y: 224, w: 197, h: 92 });
  assert.equal(ROP2_HELP_PRODUCT.page0.lines.length, 6);
  assert.equal(ROP2_HELP_PRODUCT.page0.items.length, 11);
  assert.deepEqual({ ...ROP2_HELP_PRODUCT.page1.rect }, { x: 19, y: 203, w: 197, h: 55 });
  assert.equal(ROP2_HELP_PRODUCT.page1.lines.length, 1);
  assert.equal(ROP2_HELP_PRODUCT.page1.items.length, 3);
  assert.deepEqual({ ...ROP2_HELP_VERSION }, { x: 24, y: 297, text: 'v.1.0.1', color: '#ffffff' });
});

const P0_ITEMS = [
  [24, 211, '#78a448', '[8. 제품정보]'],
  [24, 228, '#ffffff', '제명'],
  [64, 228, '#ffffff', '검은방2'],
  [24, 244, '#ffffff', '상호'],
  [64, 244, '#ffffff', '일렉트로닉아츠코리아(유)'],
  [24, 260, '#ffffff', '이용등급'],
  [99, 260, '#ffffff', '12세이용가'],
  [24, 276, '#ffffff', '등급분류일자'],
  [99, 276, '#ffffff', '2009.06.03'],
  [24, 297, '#ffffff', '등급분류번호'],
  [99, 297, '#ffffff', 'MO-090603-001호'],
];
const P0_GRID = [
  [54, 224, 54, 256], [94, 257, 94, 315],
  [19, 240, 214, 240], [19, 256, 214, 256], [19, 272, 214, 272], [19, 289, 214, 289],
];
const P1_ITEMS = [
  [24, 214, '#ffffff', '제작,배급업'],
  [99, 214, '#ffffff', '제1999-000001호'],
  [24, 229, '#ffffff', '신고번호'],
];

function lineSet(ops) {
  return ops.draws.filter((d) => d.kind === 'line').map((d) => [d.x1, d.y1, d.x2, d.y2, d.color]);
}

test('F-05 in-game section 7 page 0: fill + border + grid + 11 fixed items', () => {
  const ops = describeRoP2MenuDraw(sysMenu({ sel: 2, help: { section: 7, page: 0 } }), { inventory: [] }, content);
  const fills = ops.draws.filter((d) => d.kind === 'rect');
  assert.equal(fills.length, 1);
  assert.deepEqual([fills[0].x, fills[0].y, fills[0].w, fills[0].h, fills[0].rgb ?? fills[0].color], [14, 204, 212, 111, '#2c5bad']);
  const lines = lineSet(ops);
  // Border (19,224,197,92) as 4 edges + the 6 grid lines, all black.
  for (const e of [[19, 224, 215, 224], [19, 315, 215, 315], [19, 224, 19, 315], [215, 224, 215, 315], ...P0_GRID]) {
    assert.ok(lines.some((l) => l[0] === e[0] && l[1] === e[1] && l[2] === e[2] && l[3] === e[3] && l[4] === '#000000'), `line ${e}`);
  }
  const texts = ops.draws.filter((d) => d.kind === 'desc').map((d) => [d.x, d.y, d.color, d.text]);
  assert.deepEqual(texts, P0_ITEMS, 'fixed 2-col items replace the generic body');
  const titles = ops.draws.filter((d) => d.kind === 'opt-label');
  assert.equal(titles.length, 1, 'modal title (120,156) still drawn for every section');
  assert.deepEqual([titles[0].x, titles[0].y], [120, 156]);
  assert.equal(ops.draws.filter((d) => d.kind === 'scrollbar').length, 1, 'drawScroll iff maxPage>0');
});

test('F-05 in-game section 7 page 1: border + vline + 3 items, with blue fill', () => {
  const { maxPage } = rop2HelpPageLines(content, 7, 0);
  assert.equal(maxPage, 1, 'T_HELP[8] paginates to 2 pages (pager only — never drawn)');
  const ops = describeRoP2MenuDraw(sysMenu({ sel: 2, help: { section: 7, page: 1 } }), { inventory: [] }, content);
  const fills = ops.draws.filter((d) => d.kind === 'rect');
  assert.equal(fills.length, 1, 'HelpMenu_Render 0x487a4 emits fill before PageText_CurPage test at 0x487ec');
  assert.deepEqual([fills[0].x, fills[0].y, fills[0].w, fills[0].h, fills[0].rgb ?? fills[0].color], [14, 204, 212, 111, '#2c5bad']);
  const lines = lineSet(ops);
  assert.equal(lines.length, 5);
  for (const e of [[19, 203, 215, 203], [19, 257, 215, 257], [19, 203, 19, 257], [215, 203, 215, 257], [94, 204, 94, 257]]) {
    assert.ok(lines.some((l) => l[0] === e[0] && l[1] === e[1] && l[2] === e[2] && l[3] === e[3]), `line ${e}`);
  }
  const texts = ops.draws.filter((d) => d.kind === 'desc').map((d) => [d.x, d.y, d.color, d.text]);
  assert.deepEqual(texts, P1_ITEMS);
});

test('F-05 in-game section 6: generic body plus the white version label', () => {
  const ops = describeRoP2MenuDraw(sysMenu({ sel: 2, help: { section: 6, page: 0 } }), { inventory: [] }, content);
  const texts = ops.draws.filter((d) => d.kind === 'desc');
  assert.ok(texts.length >= 5, 'generic body kept');
  const last = texts[texts.length - 1];
  assert.deepEqual([last.x, last.y, last.color, last.text], [24, 297, '#ffffff', 'v.1.0.1']);
  assert.ok(ops.draws.indexOf(last) > ops.draws.indexOf(texts[0]), 'label paints after the body');
});

const TITLE_SPECIAL = { product: ROP2_HELP_PRODUCT, version: ROP2_HELP_VERSION };

test('F-05 title section 7 page 0: fill + border + grid + 11 fixed items', () => {
  const ops = describeRoP2TitleHelpDraw({
    section: 7, page: 0, maxPage: 1, header: 'h', lines: ['generic'],
    geom: ROP2_HELPMENU, special: TITLE_SPECIAL,
  });
  const fills = ops.draws.filter((d) => d.kind === 'clear');
  assert.equal(fills.length, 1);
  assert.deepEqual([fills[0].x, fills[0].y, fills[0].w, fills[0].h, fills[0].color], [14, 204, 212, 111, '#2c5bad']);
  const lines = lineSet(ops);
  assert.equal(lines.length, 10);
  const fixed = ops.draws.filter((d) => d.kind === 'text' && d.text !== 'h').map((d) => [d.x, d.y, d.color, d.text]);
  assert.deepEqual(fixed, P0_ITEMS);
});

test('F-05 title section 7 page 1 and section 6 version label', () => {
  const base = {
    section: 7, page: 1, maxPage: 1, header: 'h', lines: ['x'],
    geom: ROP2_HELPMENU, special: TITLE_SPECIAL,
  };
  const p1 = describeRoP2TitleHelpDraw(base);
  const clears = p1.draws.filter((d) => d.kind === 'clear');
  assert.equal(clears.length, 1, 'HelpMenu_Render 0x487a4 emits fill before PageText_CurPage test');
  assert.deepEqual([clears[0].x, clears[0].y, clears[0].w, clears[0].h, clears[0].color], [14, 204, 212, 111, '#2c5bad']);
  assert.equal(lineSet(p1).length, 5);
  assert.deepEqual(p1.draws.filter((d) => d.kind === 'text' && d.text !== 'h').map((d) => [d.x, d.y, d.color, d.text]), P1_ITEMS);
  const s6 = describeRoP2TitleHelpDraw({ ...base, section: 6, page: 0, lines: ['a', 'b'] });
  const fixed = s6.draws.filter((d) => d.kind === 'text');
  assert.deepEqual([fixed[fixed.length - 1].x, fixed[fixed.length - 1].y, fixed[fixed.length - 1].color, fixed[fixed.length - 1].text], [24, 297, '#ffffff', 'v.1.0.1']);
});
