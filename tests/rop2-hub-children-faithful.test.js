/** Pack-2 collection-hub CHILDREN vs NATIVE — EndMenu (S=9), Char (S=7),
 *  Keyword detail (S=8). Paint + touch, one-for-one against the guest.
 *
 *  READ-ONLY job: no src/ edits, no browser, no images. Native words read from
 *  the shipped guest binary (VA == file offset, same convention as
 *  rop2-collection-faithful.test.js):
 *    .analysis/rop2/native/assets/guest/libroomofprey2.arm32
 *  Disassembly via .analysis/rop2/tools/disasm2.py; full reasoning in
 *  .analysis/rop2/hub-children-faithful.md.
 *
 *  DEFECT pins were GREEN by design (they asserted the port's wrong values);
 *  E1-E7, C1, K1 are now FIXED (moved forward — each carries a
 *  `move back means` line stating the reverted value that must turn the pin
 *  red again). E8 moved with the sibling gameover/terminal landing
 *  (`src/game/registry.js` maxId 29 — read, not edited here); the EndMenu
 *  paint caps at 30 regardless so phantom ids could never paint.
 *
 *  NEW vs existing suites: tests/rop2-collection-faithful.test.js covers the
 *  hub SHELL only (3-row section menu, its touch/keys/open, D1-D6) — nothing
 *  about the three children. tests/keyword-collection-faithful.test.js covers
 *  the keyword LIST gate (+ the gallery HOLE pin) — never the detail paint.
 *  tests/rop2-gameover-endings-faithful.test.js covers the op70 writer + the
 *  bit/count readers — never their paint/touch consumers pinned here.
 *  tests/rop2-collection.test.js covers the grant only. CharMenu/KeywordDscMenu
 *  geometries re-cited from src/render/rop2/menu.js are marked REFERENCE (the
 *  leaves pass pinned them); the hub-routing mismatches are NEW.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP2_COLLECTION_SECTIONS,
  ROP2_COLLECTION_GALLERY,
  ROP2_COLLECTION_ENDMENU,
  ROP2_COLLECTION_DSC,
  ROP2_KW_HUB_HEADER,
  ROP2_SUBTITLE_ZONE,
  ROP2_REWARD_POPUP,
  ROP2_TEXT_POPUP,
  collectionGalleryWindow,
  collectionEndCellAt,
  collectionKeywordCellAt,
  collectionProfileCellAt,
  collectionDetailTouch,
  collectionSubtitleTap,
  collectionPortraitAction,
  describeRoP2CollectionDraw,
} from '../src/render/rop2/collection.js';
import {
  ROP2_MENU_GEOMETRY,
  ROP2_LEAF_GEOMETRY,
} from '../src/render/rop2/menu.js';
import { ROP2_PACK } from '../src/game/registry.js';
import {
  collectionSelectTarget,
  collectionProcTick,
  grantNextCollectionReward,
  markKeywordReadOpen,
  markProfileReadOpen,
} from '../src/game/rop2/collection.js';
import { getSwitchKeyword, setSwitchKeyword } from '../src/game/state.js';
import { getSwitchProfile, setSwitchProfile } from '../src/game/rop2/state2.js';
import { createRoP2CollectionHubAdapter } from '../src/ui/rop2/host/collection-hub.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => P2BIN.readUInt32LE(va);
const hex = (v) => `0x${v.toString(16)}`;
const callees = (lo, hi) => {
  const out = [];
  for (let a = lo; a < hi; a += 4) {
    const w = u32(a);
    if (w >>> 24 === 0xeb) {
      let off = w & 0xffffff;
      if (off & 0x800000) off -= 0x1000000;
      out.push(hex((a + 8 + (off << 2)) >>> 0));
    }
  }
  return out;
};

/** Headless hub: 30 endings / 3 keywords / 2 chars / 2 profiles, empty banks.
 *  No switch banks on the stub game (degraded session: gates list-all). */
function makeHub() {
  const content = {
    endings: Array.from({ length: 30 }, (_, id) => ({ id, title: `e${id}`, outline: `o${id}`, subject: `s${id}` })),
    keywords: [
      { id: 0, category: 0, roomIdx: 0, subject: 'k0', dsc: 'd0' },
      { id: 1, category: 0, roomIdx: 0, subject: 'k1', dsc: 'd1' },
      { id: 2, category: 1, roomIdx: 1, subject: 'k2', dsc: 'd2' },
    ],
    chars: [
      { id: 0, name: 'c0', job: 'j0', age: 20, sex: 0, height: 160 },
      { id: 1, name: 'c1', job: 'j1', age: 21, sex: 1, height: 161 },
    ],
    profiles: [
      { id: 0, char: 0, subject: 'p0', dsc: 'pd0' },
      { id: 1, char: 0, subject: 'p1', dsc: 'pd1' },
    ],
    textBanks: {},
  };
  content.keywordById = new Map(content.keywords.map((r) => [r.id, r]));
  content.charById = new Map(content.chars.map((r) => [r.id, r]));
  content.profileById = new Map(content.profiles.map((r) => [r.id, r]));
  content.itemById = new Map();
  content.roomTitleByMap = new Map();
  const game = { itemSlots: [], collSwitch: 0 };
  const hub = createRoP2CollectionHubAdapter({
    content: () => content,
    session: {
      saveGameState: () => game,
      saveProfileState: () => ({ endings: [0, 0, 0, 0] }),
    },
  });
  assert.equal(hub.mount(), true, 'hub mounts over the stub catalog');
  return hub;
}

/* ================= native entries ================= */

test('native entries: EndMenu x6 / EndDscMenu x6 / Char x5 / KeywordDsc x7 / readers', () => {
  assert.equal(hex(u32(0x73944)), '0xe92d41f0', 'push @0x73944 (EndMenu_Render)');
  assert.equal(hex(u32(0x73424)), '0xe92d4010', 'push @0x73424 (EndMenu_checkTouchPoint)');
  assert.equal(hex(u32(0x73624)), '0xe92d4ff0', 'push @0x73624 (EndMenu_drawBg)');
  assert.equal(hex(u32(0x734f4)), '0xe92d4010', 'push @0x734f4 (EndMenu_OnMsgOpen)');
  assert.equal(hex(u32(0x734b4)), '0xe59fc030', 'ldr ip @0x734b4 (EndMenu_init)');
  assert.equal(hex(u32(0x74384)), '0xe59f3098', 'ldr r3 @0x74384 (EndMenu_KeyPressed)');
  assert.equal(hex(u32(0x731f0)), '0xe92d4010', 'push @0x731f0 (EndDscMenu_OnMsgOpen)');
  assert.equal(hex(u32(0x73254)), '0xe59f312c', 'ldr r3 @0x73254 (EndDscMenu_drawText)');
  assert.equal(hex(u32(0x73394)), '0xe92d4010', 'push @0x73394 (EndDscMenu_checkTouchPoint)');
  assert.equal(hex(u32(0x733dc)), '0xe92d4010', 'push @0x733dc (EndDscMenu_Render)');
  assert.equal(hex(u32(0x73584)), '0xe92d4070', 'push @0x73584 (EndDscMenu_KeyPressed)');
  assert.equal(hex(u32(0x73144)), '0xe59f309c', 'ldr r3 @0x73144 (EndDscMenu_selectKeyword)');
  assert.equal(hex(u32(0x2fe8c)), '0xe92d4070', 'push @0x2fe8c (CharMenu_init, S=7 child)');
  assert.equal(hex(u32(0x2f664)), '0xe92d4ff0', 'push @0x2f664 (CharMenu_checkTouchPoint)');
  assert.equal(hex(u32(0x2f874)), '0xe92d4ff0', 'push @0x2f874 (CharMenu_drawBg)');
  assert.equal(hex(u32(0x2fabc)), '0xe92d4010', 'push @0x2fabc (CharMenu_OnMsgOpen)');
  assert.equal(hex(u32(0x2fd0c)), '0xe92d41f0', 'push @0x2fd0c (CharMenu_Render)');
  assert.equal(hex(u32(0x58ff8)), '0xe92d4ff0', 'push @0x58ff8 (KeywordDscMenu_drawBg)');
  assert.equal(hex(u32(0x59618)), '0xe92d4ff0', 'push @0x59618 (KeywordDscMenu_drawText)');
  assert.equal(hex(u32(0x5980c)), '0xe92d4ff0', 'push @0x5980c (KeywordDscMenu_Render)');
  assert.equal(hex(u32(0x58dd4)), '0xe59f30c8', 'ldr r3 @0x58dd4 (KeywordDscMenu_checkTouchPoint)');
  assert.equal(hex(u32(0x58ebc)), '0xe92d4070', 'push @0x58ebc (KeywordDscMenu_selectKeyword)');
  assert.equal(hex(u32(0x59410)), '0xe92d4070', 'push @0x59410 (KeywordDscMenu_OnMsgOpen)');
  assert.equal(hex(u32(0x5af10)), '0xe92d41f0', 'push @0x5af10 (KeywordDscMenu_KeyPressed)');
  assert.equal(hex(u32(0x40208)), '0xe59f301c', 'ldr r3 @0x40208 (getSwitchEnd)');
  assert.equal(hex(u32(0x40218)), '0xe2002007', 'and r2,r0,#7 @0x40218 (bit = id&7)');
  assert.equal(hex(u32(0x40234)), '0xe59f104c', 'ldr r1 @0x40234 (getOpenEndCnt)');
  assert.equal(hex(u32(0x40274)), '0xe352041e', 'cmp r2,#0x1e000000 @0x40274 (exactly 30)');
});

/* ================= PC+8: checked, absent in the children ================= */

test('PC+8 applied: no addls dispatch in any child range — routing is cmp/beq chains', () => {
  const ranges = [
    [0x73424, 0x734b4], [0x734b4, 0x73624], [0x73624, 0x73944],
    [0x73944, 0x73a68], [0x74384, 0x7442c], [0x73144, 0x731f0],
    [0x731f0, 0x73394], [0x73394, 0x73584], [0x73584, 0x73624],
  ];
  for (const [lo, hi] of ranges) {
    for (let a = lo; a < hi; a += 4) {
      assert.notEqual(u32(a) & 0xfff0ff00, 0x908ff100,
        `no addls pc @${hex(a)} (the addls+4-is-DEFAULT rule is applied on the parent tables, verified unneeded here)`);
    }
  }
});

/* ================= E1: 30 cells one page vs 8/page ================= */

test('FIXED E1: grid is setMenu(4,8,30) + setPage(32) = one page, 30 cells (was 8/page)', () => {
  assert.equal(hex(u32(0x734c8)), '0xe3a01004', 'mov r1,#4 @0x734c8 (4 rows)');
  assert.equal(hex(u32(0x734cc)), '0xe3a02008', 'mov r2,#8 @0x734cc (8 cols)');
  assert.equal(hex(u32(0x734d4)), '0xe3a0301e', 'mov r3,#0x1e @0x734d4 (30 total)');
  assert.equal(hex(u32(0x734e0)), '0xe3a01020', 'mov r1,#0x20 @0x734e0 (setPage 32 → pageCount 1)');
  // Port (fixed): move back means rowsPerPage 8 + window math paging.
  assert.equal(ROP2_COLLECTION_ENDMENU.cols, 8, 'move back means paged text rows');
  assert.equal(ROP2_COLLECTION_ENDMENU.rows, 4, 'move back means paged text rows');
  assert.equal(ROP2_COLLECTION_ENDMENU.total, 30, 'move back means 32-cell id space');
  assert.equal(ROP2_COLLECTION_ENDMENU.pageSize, 32, 'move back means 8-per-page');
  // All 30 cells hittable without paging; capacity-32 slots 30/31 are not.
  for (const id of [0, 7, 8, 29]) {
    const col = id % 8;
    const row = Math.floor(id / 8);
    assert.equal(collectionEndCellAt(26 + col * 24 + 10, 167 + row * 23 + 10), id, `cell ${id} hittable, no paging`);
  }
  assert.equal(ROP2_COLLECTION_GALLERY.rowsPerPage, 8, 'LEGACY shim (sibling HOLE pin owns it)');
  assert.deepEqual(collectionGalleryWindow(29, 30), { page: 3, pages: 4, start: 24, per: 8 },
    'LEGACY shim window math (no live flow pages)');
});

/* ================= E2: grid geometry ================= */

test('FIXED E2: icon grid (26,167) pitch 24/23 cell 21x21 (was text rows x36,w168,h18,y132+28i)', () => {
  assert.equal(hex(u32(0x73708)), '0xe245505e', 'sub r5,r5,#0x5e @0x73708 (x0 = CX-94 = 26)');
  assert.equal(hex(u32(0x736c0)), '0xe2422021', 'sub r2,r2,#0x21 @0x736c0 (y0 = CY-33 = 167)');
  assert.equal(hex(u32(0x73784)), '0xe2855018', 'add r5,r5,#0x18 @0x73784 (pitchX 24)');
  assert.equal(hex(u32(0x737c4)), '0xe2812017', 'add r2,r2,#0x17 @0x737c4 (pitchY 23)');
  assert.equal(hex(u32(0x73514)), '0xe3a01015', 'mov r1,#0x15 @0x73514 (cell 21)');
  assert.equal(hex(u32(0x73518)), '0xe1a02001', 'mov r2,r1 @0x73518 (cell 21x21)');
  assert.equal(hex(u32(0x73520)), '0xe3a0c017', 'mov ip,#0x17 @0x73520 (pitchY 23)');
  assert.equal(hex(u32(0x73524)), '0xe3a03018', 'mov r3,#0x18 @0x73524 (pitchX 24)');
  assert.equal(hex(u32(0x7352c)), '0xebffb8b5', 'bl setTouchZone @0x7352c');
  // Port (fixed): move back means the 168x18 text rect / (36,168,18) zone.
  assert.equal(ROP2_COLLECTION_ENDMENU.x0, 26, 'move back means gallery x0');
  assert.equal(ROP2_COLLECTION_ENDMENU.y0, 167, 'move back means gallery y0 132');
  assert.equal(ROP2_COLLECTION_ENDMENU.pitchX, 24, 'move back means step-28 rows');
  assert.equal(ROP2_COLLECTION_ENDMENU.pitchY, 23, 'move back means step-28 rows');
  assert.equal(ROP2_COLLECTION_ENDMENU.cell, 21, 'move back means 168x18 text cells');
  assert.deepEqual({ ...ROP2_COLLECTION_GALLERY.rect }, { centreX: 120, w: 168, h: 18, anchor: 0x11 },
    'LEGACY shim rect (native: 21x21 icon cells)');
  assert.deepEqual({ ...ROP2_COLLECTION_GALLERY.zone }, { x: 36, w: 168, h: 18 },
    'LEGACY shim zone (native touch (26,167,24,23) via ProcessTouchTable)');
});

/* ================= E3: per-cell lock reader ================= */

test('FIXED E3: per-cell getSwitchEnd → drawIcon switch 3/0 (was bare titles, no lock art)', () => {
  assert.equal(hex(u32(0x73738)), '0xebff32b2', 'bl getSwitchEnd @0x73738 (per cell)');
  assert.equal(hex(u32(0x73760)), '0x13a03000', 'movne r3,#0 @0x73760 (not selected)');
  assert.equal(hex(u32(0x73764)), '0x3a03001', 'moveq r3,#1 @0x73764 (selected)');
  assert.equal(hex(u32(0x7376c)), '0x3a00003', 'moveq r0,#3 @0x7376c (open → drawIcon switch 3)');
  assert.equal(hex(u32(0x73770)), '0x13a00000', 'movne r0,#0 @0x73770 (locked → drawIcon switch 0)');
  assert.equal(hex(u32(0x73788)), '0xebff98e2', 'bl drawIcon @0x73788 (KeywordMenu_drawIcon)');
  assert.deepEqual(callees(0x73624, 0x73944), [
    '0x6152c', '0x6155c', '0x6176c', '0x40208', '0x59b18', '0x62270', '0x40208',
    '0x41e08', '0x628cc', '0x52c50', '0x6125c', '0x62c28', '0x594e8', '0x52c50',
    '0x41df4', '0x56858', '0x75c38',
  ], 'exact drawBg callee set (any new bl = a new reader to vet)');
  // r0=3/0 is drawIcon's SWITCH VALUE, not an art child (sweep re-decode):
  // sw0 → GMEM-0 dot @cell+(4,6); sw3 → roundRect bg + CMENU 15 + cursor.
  const cells = Array.from({ length: 30 }, (_, i) => ({ title: `e${i}`, open: i < 7 }));
  const plan = describeRoP2CollectionDraw({ view: 'endmenu', heading: 'H', cells, sel: 0 });
  const icons = plan.draws.filter((d) => d.kind === 'kw-icon');
  assert.equal(icons.length, 30, 'move back means bare title rows (no per-cell art)');
  const dots = icons.filter((d) => d.bank === 'GMEM' && d.child === 0);
  assert.equal(dots.length, 23, 'move back means locked cells draw icon art instead of the dot');
  assert.deepEqual([dots[0].x, dots[0].y], [26 + 7 * 24 + 4, 167 + 6], 'move back means dot off cell+(4,6)');
  const acquired = icons.filter((d) => d.bank === 'CMENU' && d.child === 15);
  assert.equal(acquired.length, 7, 'move back means open cells draw the locked dot');
  assert.ok(plan.draws.some((d) => d.kind === 'kw-cursor' && d.cell === 0 && d.x === 26 - 4 && d.y === 167 - 1),
    'move back means no CMENU-4 cursor on the selected cell');
  assert.equal(plan.draws.filter((d) => d.kind === 'kw-rect').length, 30, 'move back means no cell bg tint');
  assert.ok(!plan.draws.some((d) => d.kind === 'kw-badge'), 'move back means endings badge (badge needs sw==2)');
});

/* ================= E4: header ================= */

test('FIXED E4: header Text(4,13)+Text(4,21)+count/30 at y142 + frame (was caller-string at y106)', () => {
  assert.equal(hex(u32(0x739b8)), '0xe3a0100d', 'mov r1,#0xd @0x739b8 (Text bank4 id 13)');
  assert.equal(hex(u32(0x739c4)), '0xe3a01015', 'mov r1,#0x15 @0x739c4 (id 21)');
  assert.equal(hex(u32(0x739d8)), '0xebff3215', 'bl getOpenEndCnt @0x739d8');
  assert.equal(hex(u32(0x739ec)), '0xe3a0c01e', 'mov ip,#0x1e @0x739ec (header total 30)');
  assert.equal(hex(u32(0x73a04)), '0xeb00249b', 'bl sprintk @0x73a04');
  assert.equal(hex(u32(0x73a1c)), '0xe247703a', 'sub r7,r7,#0x3a @0x73a1c (header y CY-58=142)');
  assert.equal(hex(u32(0x7397c)), '0xe2400052', 'sub r0,r0,#0x52 @0x7397c (frame x CX-82=38)');
  assert.equal(hex(u32(0x73984)), '0xe241103f', 'sub r1,r1,#0x3f @0x73984 (frame y CY-63=137)');
  assert.equal(hex(u32(0x7396c)), '0xe3a020a4', 'mov r2,#0xa4 @0x7396c (frame w 164)');
  assert.equal(hex(u32(0x73990)), '0xe3a03014', 'mov r3,#0x14 @0x73990 (frame h 20)');
  assert.deepEqual(callees(0x73944, 0x73a68), [
    '0x47fd4', '0x46e28', '0x627bc', '0x52c50', '0x75c38', '0x75c38', '0x40234',
    '0x7cc78', '0x75c64', '0x55f00', '0x73624', '0x4738c', '0x5bf60',
  ], 'exact Render callee set (no audio callee anywhere)');
  const cells = Array.from({ length: 30 }, (_, i) => ({ title: `e${i}`, open: i < 7 }));
  const plan = describeRoP2CollectionDraw({ view: 'endmenu', heading: 'H', cells, sel: 0 });
  const head = plan.draws.find((d) => d.kind === 'text' && d.text === 'H 7/30');
  assert.equal(head.y, 142, 'move back means caller-string header at y106 with no count');
  assert.ok(plan.draws.some((d) => d.kind === 'frame' && d.x === 38 && d.y === 137 && d.w === 164 && d.h === 20),
    'move back means no (38,137,164,20) header frame');
  assert.deepEqual([...ROP2_COLLECTION_ENDMENU.header.bankIds], [13, 21], 'move back means no bank-4 header ids');
});

/* ================= E5: footer + scrollbar ================= */

test('FIXED E5: selected-cell footer dscBox+edgeBox+title@281+subject@355, NO scrollbar on one page (was y167 text over the grid + a phantom bar)', () => {
  assert.equal(hex(u32(0x73828)), '0xebff3276', 'bl getSwitchEnd @0x73828 (selected cell)');
  assert.equal(hex(u32(0x7391c)), '0xe3a00004', 'mov r0,#4 @0x7391c (locked: bank 4)');
  assert.equal(hex(u32(0x73920)), '0xe3a01014', 'mov r1,#0x14 @0x73920 (locked: id 20)');
  assert.equal(hex(u32(0x73924)), '0xeb0008c3', 'bl Text_getText @0x73924 (→0x75c38)');
  assert.equal(hex(u32(0x73838)), '0xebff3972', 'bl getEndTitle @0x73838 (open footer)');
  assert.equal(hex(u32(0x738d4)), '0xebff9703', 'bl drawTitle @0x738d4');
  assert.equal(hex(u32(0x738e4)), '0xebff3942', 'bl getEndSubject @0x738e4');
  assert.equal(hex(u32(0x73910)), '0xebff8bd0', 'bl DrawTextAnchor @0x73910');
  assert.equal(hex(u32(0x737f4)), '0xe2830066', 'add r0,r3,#0x66 @0x737f4 (scrollbar x CX+102=222)');
  assert.equal(hex(u32(0x737f8)), '0xe24c1028', 'sub r1,ip,#0x28 @0x737f8 (scrollbar y CY-40=160)');
  assert.equal(hex(u32(0x73810)), '0xe3a0c059', 'mov ip,#0x59 @0x73810 (scrollbar len 89)');
  assert.equal(hex(u32(0x737e4)), '0xe3520001', 'cmp r2,#1 @0x737e4 (scrollbar iff pageCount > 1)');
  assert.equal(hex(u32(0x737e8)), '0xda00000c', 'ble @0x737e8 (one page skips the bar)');
  const cells = Array.from({ length: 30 }, (_, i) => ({ title: `e${i}`, subject: `s${i}`, open: i !== 3 }));
  const locked = describeRoP2CollectionDraw({ view: 'endmenu', heading: 'H', cells, sel: 3, lockedLabel: 'L' });
  const lockedTitle = locked.draws.find((d) => d.kind === 'num-title');
  assert.equal(lockedTitle.text, 'L', 'move back means no locked Text(4,20) footer on the selected locked cell');
  assert.equal(lockedTitle.y, 281, 'move back means locked footer scribbled over grid row 0');
  assert.deepEqual([locked.draws.find((d) => d.kind === 'edge-box').x, locked.draws.find((d) => d.kind === 'edge-box').y], [120, 277], 'move back means no (52,277,136,18) edge box');
  assert.equal(locked.draws.find((d) => d.kind === 'text' && d.y === 355).text, 's3', 'move back means locked cells hide the subject (native draws it @0x738e4)');
  assert.ok(locked.draws.some((d) => d.kind === 'dsc-box' && d.y === 346), 'move back means no dscBox(346)');
  const openPlan = describeRoP2CollectionDraw({ view: 'endmenu', heading: 'H', cells, sel: 0 });
  const openTitle = openPlan.draws.find((d) => d.kind === 'num-title');
  assert.equal(openTitle.text, 'e0', 'move back means no open title footer on the selected open cell');
  assert.equal(openTitle.y, 281, 'move back means open footer scribbled over grid row 0');
  assert.ok(!openPlan.draws.some((d) => d.kind === 'scrollbar'), 'move back means a phantom scrollbar on the single page');
  assert.deepEqual({ ...ROP2_COLLECTION_ENDMENU.scrollbar }, { x: 222, y: 160, len: 89 },
    'scrollbar geometry stays for the >1-page gate (unused here)');
});

/* ================= E6+E7: touch / keys / 30-vs-32 ================= */

test('FIXED E6: touch = subtitle→CLR synth + ProcessTouchTable(26,167,24,23), no close band', () => {
  assert.equal(hex(u32(0x7342c)), '0xebff4a49', 'bl selectSubTitle @0x7342c (tested FIRST)');
  assert.equal(hex(u32(0x73440)), '0xebffb9f8', 'bl selectClear @0x73440');
  assert.equal(hex(u32(0x73474)), '0xe2422021', 'sub r2,r2,#0x21 @0x73474 (y0 167)');
  assert.equal(hex(u32(0x73478)), '0xe241105e', 'sub r1,r1,#0x5e @0x73478 (x0 26)');
  assert.equal(hex(u32(0x7345c)), '0xe3a0c017', 'mov ip,#0x17 @0x7345c (pitchY 23)');
  assert.equal(hex(u32(0x73484)), '0xe3a03018', 'mov r3,#0x18 @0x73484 (pitchX 24)');
  assert.equal(hex(u32(0x73494)), '0xebffb90f', 'bl ProcessTouchTable @0x73494 (→0x618d8)');
  assert.equal(hex(u32(0x7349c)), '0xe3e0000f', 'mvn r0,#0xf @0x7349c (subtitle tap synthesises key −16)');
  assert.equal(hex(u32(0x734a0)), '0xebffa0e3', 'bl KeyPressed @0x734a0');
  assert.deepEqual(callees(0x73424, 0x734a8), ['0x45d58', '0x61c28', '0x618d8', '0x5b834'],
    'touch callees: no cancel-band test exists');
  // Port (fixed): move back means gallery-zone hits here.
  assert.equal(collectionEndCellAt(26 + 10, 167 + 10), 0, 'move back means cell 0 unreachable');
  assert.equal(collectionEndCellAt(26 + 5 * 24 + 10, 167 + 3 * 23 + 10), 29, 'move back means last cell unreachable');
  assert.equal(collectionEndCellAt(26 + 7 * 24 + 10, 167 + 3 * 23 + 10), -1, 'move back means phantom slot 31 hittable');
  assert.equal(collectionEndCellAt(26 + 7 * 24 + 22, 167 + 10), -1, 'move back means pitch gutter hits a cell');
  assert.equal(collectionEndCellAt(26 + 10, 167 + 4 * 23), -1, 'move back means phantom row 4 (ids 30/31) hittable');
});

test('FIXED E7: keys — OK ungated to EndDsc detail, CLR straight back to the hub', () => {
  assert.equal(hex(u32(0x74388)), '0xe3700001', 'cmn r0,#1 @0x74388 (UP −1)');
  assert.equal(hex(u32(0x743ec)), '0xe3700005', 'cmn r0,#5 @0x743ec (OK −5)');
  assert.equal(hex(u32(0x743e4)), '0xe3700010', 'cmn r0,#0x10 @0x743e4 (CLR −16)');
  assert.equal(hex(u32(0x743c0)), '0xebffb4b2', 'bl keyUpDownRow @0x743c0 (→0x61690)');
  assert.equal(hex(u32(0x74414)), '0xeaffb3b6', 'b keyLeftRight @0x74414 (→0x612f4)');
  assert.equal(hex(u32(0x74404)), '0xeafffb79', 'b EndDscMenu_OnMsgOpen @0x74404 (no lock gate on OK)');
  assert.equal(hex(u32(0x74420)), '0xeaffffa4', 'b Collection_OnMsgOpen @0x74420 (CLR → hub, not StartMenu)');
  // Port (fixed): move back means the gallery/detail cascade here.
  assert.deepEqual(collectionSelectTarget(0), { cursor: 0, state: 9, menu: 'endmenu' }, 'move back means cursor 0 misses EndMenu');
  assert.deepEqual(collectionSelectTarget(1), { cursor: 1, state: 7, menu: 'char' }, 'move back means cursor 1 misses CharMenu');
  assert.deepEqual(collectionSelectTarget(2), { cursor: 2, state: 8, menu: 'keyword' }, 'move back means cursor 2 misses KeywordMenu');
  const hub = makeHub();
  assert.equal(hub.status().view, 'main', 'open lands on the hub list');
  assert.equal(hub.handleKey('OK'), 'endmenu:open', 'cursor-0 OK opens EndMenu (S=9)');
  assert.equal(hub.handleKey('OK'), 'detail:open', 'EndMenu OK opens EndDsc UNGATED');
  assert.equal(hub.handleKey('CLR'), 'dismiss', 'detail CLR steps back to EndMenu');
  assert.equal(hub.status().view, 'endmenu', 'CLR lands on the hub child, not StartMenu');
  assert.equal(hub.handleKey('CLR'), 'dismiss', 'EndMenu CLR steps back to the hub');
  assert.equal(hub.status().view, 'main', 'hub list restored');
});

test('FIXED E8 (30-vs-32): every native reader stops at 30; the port id space holds 30', () => {
  assert.equal(hex(u32(0x40274)), '0xe352041e', 'getOpenEndCnt bound: exactly ids 0..29');
  assert.equal(hex(u32(0x739ec)), '0xe3a0c01e', 'header total 30 re-cited');
  assert.equal(hex(u32(0x734d4)), '0xe3a0301e', 'grid population 30 re-cited');
  // Port (was pinned wrong → GREEN; fixed with the registry): maxId 29 (ids 0..29).
  // Move-back-means line: if maxId ever reads 31 again, phantom ids 30/31
  // are back — fix src/game/registry.js, not this assertion.
  assert.equal(ROP2_PACK.endings.maxId, 29, 'FIXED: ids 0..29, no phantom 30/31');
  assert.equal(ROP2_PACK.endings.count, 30, 'count agrees; the id space does not');
});

/* ================= Char (S=7): routing + init vs hub text-gallery ================= */

test('char routing: Collection_select(1) → CharMenu_init + CharMenu_OnMsgOpen (S=7)', () => {
  assert.equal(hex(u32(0x744a0)), '0xe3a02007', 'mov r2,#7 @0x744a0 (state S=7)');
  assert.equal(hex(u32(0x744a8)), '0xebfeee77', 'bl CharMenu_init @0x744a8 (→0x2fe8c)');
  assert.equal(hex(u32(0x744b0)), '0xebfeed81', 'bl CharMenu_OnMsgOpen @0x744b0 (→0x2fabc)');
  assert.equal(hex(u32(0x2fec0)), '0xeb0042d6', 'bl getCountEnableChar @0x2fec0 (→0x40a20: enabled-only rows)');
  assert.equal(hex(u32(0x2fed4)), '0xe3a02001', 'mov r2,#1 @0x2fed4 (1 col)');
  assert.equal(hex(u32(0x2fee0)), '0xe3a01009', 'mov r1,#9 @0x2fee0 (setPage 9)');
});

test('FIXED C1: hub cursor-1 routes to the notebook CharMenu leaf (was an 8/page name gallery)', () => {
  // REFERENCE (leaves pass pinned these; re-cited, not new): the leaf the hub must route to.
  assert.equal(ROP2_LEAF_GEOMETRY.char.perPage, 9, 'REFERENCE: CharMenu 9/page');
  assert.deepEqual(
    [ROP2_MENU_GEOMETRY.charRows.y0, ROP2_MENU_GEOMETRY.charRows.step,
      ROP2_MENU_GEOMETRY.charRows.xNormal, ROP2_MENU_GEOMETRY.charRows.wNormal,
      ROP2_MENU_GEOMETRY.charRows.h],
    [150, 19, 50, 141, 15], 'REFERENCE: pill rows (150+19i, x50 w141)');
  assert.deepEqual([...ROP2_COLLECTION_SECTIONS], ['chars', 'keywords', 'endings'],
    'hub section order (row-0 label order unverified: bank-4 15/16/17 unread)');
  // Port (fixed): move back means the char text-gallery here.
  const hub = makeHub();
  hub.handleKey('down'); // cursor 0 → 1
  assert.equal(hub.handleKey('OK'), 'char:open', 'move back means cursor-1 misses the CharMenu leaf');
  assert.equal(hub.status().view, 'char', 'move back means gallery view');
  assert.equal(hub.handleKey('OK'), 'profile:open', 'move back means no OK→CharInfo profile page');
  assert.equal(hub.status().view, 'profile', 'move back means generic detail view');
});

/* ================= Keyword detail (S=8): furniture + read-mark ================= */

test('keyword detail gate + read-mark words (list gate itself already compared)', () => {
  assert.equal(hex(u32(0x5adfc)), '0xe3520002', 'cmp r2,#2 @0x5adfc (detail iff access==2)');
  assert.equal(hex(u32(0x58fa4)), '0xe5d60000', 'ldrb @0x58fa4 (read-mark: switch 2→3)');
  assert.equal(hex(u32(0x58fa8)), '0xebff9c72', 'bl setSwitchKeywordRead @0x58fa8 (→0x40178)');
  // Same grid init words as EndMenu (same 8x4 icon grid family).
  assert.equal(hex(u32(0x5a52c)), '0xe3a01004', 'mov r1,#4 @0x5a52c (KeywordMenu_init rows)');
  assert.equal(hex(u32(0x5a534)), '0xe3a02008', 'mov r2,#8 @0x5a534 (cols)');
  assert.equal(hex(u32(0x5a544)), '0xe3a01020', 'mov r1,#0x20 @0x5a544 (setPage 32)');
});

test('EndDsc detail shares the KeywordDsc page-text layout, minus the read-mark, plus title/subject', () => {
  assert.equal(hex(u32(0x7316c)), '0xebff3425', 'bl getSwitchEnd @0x7316c (detail gated on the bit)');
  assert.equal(hex(u32(0x7317c)), '0xebff3b17', 'bl getEndDsc @0x7317c (paged text source)');
  assert.equal(hex(u32(0x731a8)), '0xe3a0c059', 'mov ip,#0x59 @0x731a8 (scroll len 89, same as KwDsc)');
  assert.equal(hex(u32(0x731b4)), '0xe3a04006', 'mov r4,#6 @0x731b4 (6 lines, same as KwDsc)');
  assert.equal(hex(u32(0x731c8)), '0xe3a020bc', 'mov r2,#0xbc @0x731c8 (w 188, same as KwDsc)');
  assert.equal(hex(u32(0x731cc)), '0xe3a0305e', 'mov r3,#0x5e @0x731cc (h 94, same as KwDsc)');
  assert.deepEqual(callees(0x73144, 0x731e4), ['0x40208', '0x41de0', '0x61f94'],
    'EndDsc selectKeyword: NO read-mark call (keyword detail has one @0x58fa8)');
  assert.equal(hex(u32(0x73278)), '0xe2477009', 'sub r7,r7,#9 @0x73278 (title y CY-9=191)');
  assert.equal(hex(u32(0x73294)), '0xe3a01014', 'mov r1,#0x14 @0x73294 (locked: Text id 20)');
  assert.equal(hex(u32(0x73298)), '0xe3a00004', 'mov r0,#4 @0x73298 (locked: bank 4)');
  assert.equal(hex(u32(0x7332c)), '0xebff3ab5', 'bl getEndTitle @0x7332c (open title)');
  assert.equal(hex(u32(0x732f0)), '0xe2866019', 'add r6,r6,#0x19 @0x732f0 (subject y +25)');
  assert.equal(hex(u32(0x73368)), '0xebff33a6', 'bl getSwitchEnd @0x73368 (second check before paging dsc)');
  assert.equal(hex(u32(0x73384)), '0xeaffbc2a', 'b drawPageText @0x73384 (→0x62434)');
  assert.deepEqual(callees(0x73254, 0x73388), [
    '0x40208', '0x75c38', '0x52c50', '0x594e8', '0x52c50', '0x75c38', '0x75c64',
    '0x55f00', '0x41e08', '0x52c50', '0x594e8', '0x52c50', '0x40208', '0x52c50',
  ], 'exact drawText callee set (no audio callee)');
});

test('EndDsc touch + keys: page-text first, subtitle-only key synth, cancel/OK back to EndMenu', () => {
  assert.deepEqual(callees(0x73394, 0x733d8), ['0x61c28', '0x61e60', '0x58d0c', '0x45d58', '0x5b834'],
    'touch order: selectClear → touchPageText → selectLeftRight → subtitle → synth');
  assert.equal(hex(u32(0x733ac)), '0xebffbaab', 'bl touchPageText @0x733ac (→0x61e60)');
  assert.equal(hex(u32(0x733b8)), '0xebff9653', 'bl selectLeftRight @0x733b8');
  assert.equal(hex(u32(0x733c4)), '0xebff4a63', 'bl selectSubTitle @0x733c4');
  assert.equal(hex(u32(0x733d0)), '0xe3e0000f', 'mvn r0,#0xf @0x733d0 (subtitle tap = key −16 again)');
  assert.equal(hex(u32(0x733d4)), '0xebffa116', 'bl KeyPressed @0x733d4 (→0x5b834)');
  assert.equal(hex(u32(0x7360c)), '0xebffb738', 'bl keyLeftRight @0x7360c (→0x612f4, then selectKeyword re-reads)');
});

test('FIXED K1: details page with furniture (was title + 48-char body at y340, any-tap back)', () => {
  const kw = describeRoP2CollectionDraw({
    view: 'detail', detail: { title: 'sometitle', body: 'x'.repeat(200), sw: 2 }, dscKind: 'keyword',
  });
  // Port (fixed): move back means the 48-char slice at y340 with no furniture.
  assert.ok(!kw.draws.some((d) => d.kind === 'text' && d.y === 340),
    'move back means a 48-char body slice at y340');
  assert.ok(kw.draws.some((d) => d.kind === 'popup-frame' && d.y === 137 && d.h === 196),
    'move back means no (0,137,240,196) detail frame');
  assert.ok(kw.draws.some((d) => d.kind === 'dsc-arrow' && d.child === 21 && d.x === 25 && d.y === 155),
    'move back means no dsc arrows');
  assert.ok(kw.draws.some((d) => d.kind === 'dsc-dot'),
    'move back means no page dots');
  assert.ok(kw.draws.some((d) => d.kind === 'rect' && d.x === 15 && d.y === 205 && d.w === 210),
    'move back means no (15,205,210,1) divider');
  const title = kw.draws.find((d) => d.kind === 'num-title');
  assert.equal(title.y, 191, 'move back means title anywhere but y191');
  const body = kw.draws.find((d) => d.kind === 'desc');
  assert.deepEqual([body.x, body.y, body.width, body.maxLines], [26, 225, 188, 6],
    'move back means the 60/219 body (re-decoded: initPageText arithmetic on the LCD struct = 26/225)');
  assert.equal(kw.readMark, true, 'move back means no keyword read-mark (switch 2→3 @0x58fa8)');
  assert.deepEqual({ ...ROP2_COLLECTION_DSC.scrollbar }, { x: 216, y: 224, len: 89 },
    'move back means the 180/218 scrollbar (re-decoded: CX+0x60/CY+0x18 = 216/224)');
  // EndDsc shares the layout, swaps the source, has no mark, adds subject + locked label.
  const end = describeRoP2CollectionDraw({
    view: 'detail',
    detail: { title: 'et', subject: 'es', body: 'y'.repeat(200), number: 5, sw: 1 },
    dscKind: 'end',
  });
  assert.equal(end.readMark, false, 'move back means EndDsc marks a read (it has no mark call)');
  assert.ok(!end.draws.some((d) => d.kind === 'text' && d.text === 'es'),
    'EndDsc detail has no subject at title+25 (EndDscMenu_drawText @0x73254)');
  const locked = describeRoP2CollectionDraw({
    view: 'detail', detail: { title: 'et', body: '', sw: 0 }, dscKind: 'end', lockedLabel: 'L',
  });
  const lockedTitle = locked.draws.find((d) => d.kind === 'num-title');
  assert.equal(lockedTitle.text, 'L', 'move back means no locked Text(4,20) title for EndDsc');
  assert.equal(lockedTitle.y, 191, 'move back means locked title off y191');
  assert.ok(locked.draws.some((d) => d.kind === 'text' && d.text === 'L' && d.y === 225),
    'move back means locked second line on the 216 open-subject row (native: CY+25=225)');
  assert.ok(!locked.draws.some((d) => d.kind === 'desc'), 'move back means locked EndDsc pages a body (selectKeyword skips initPageText @0x731e0)');
});

/* ================= sweep S-series: keyword list / profile / chardsc / popups / input ================= */

test('S1 hub keyword list: tab strip + hub fill/header + 32-paged countAll grid + footer (was a 30-cell endmenu slice)', () => {
  assert.equal(hex(u32(0x5a958)), '0xe3a0c014', 'mov ip,#0x14 @0x5a958 (hub fill h 20)');
  assert.equal(hex(u32(0x5a960)), '0xe3a03054', 'mov r3,#0x54 @0x5a960 (hub fill w 84)');
  assert.equal(hex(u32(0x5a974)), '0xe28cc87b', 'add ip,#0x7b0000 @0x5a974 (hub fill colour 0x7b7e6e build)');
  assert.deepEqual({ ...ROP2_KW_HUB_HEADER.fill }, { x: 80, y: 140, w: 84, h: 20, rgb: '#7b7e6e' },
    'hub fill (80,140,84,20) FillRectRGB @0x5a954 — move back means no fill');
  assert.equal(ROP2_KW_HUB_HEADER.textY, 145, 'hub count text at y145 (sub #0x37 @0x5a920)');
  const hub = makeHub();
  hub.handleKey('down'); hub.handleKey('down');
  assert.equal(hub.handleKey('OK'), 'keyword:open', 'cursor-2 OK opens the keyword list (S=8)');
  assert.equal(hub.status().view, 'keyword');
  assert.equal(hub.status().cat, 0, 'opens on tab 0');
  // Keyword detail opens UNGATED in the hub (beq @0x5ae04 skips the access gate when _bInGame==0).
  assert.equal(hub.handleKey('OK'), 'detail:open', 'move back means a gated/refused detail open');
  assert.equal(hub.status().detailKind, 'keyword');
  assert.equal(hub.handleKey('CLR'), 'dismiss', 'detail CLR steps back to the list');
  assert.equal(hub.status().view, 'keyword', 'cursor preserved (r0=0 back edge @0x5affc)');
  // Tab mode: up from the top row enters it (@0x5ae18); left/right switch tabs mod 4 + init.
  assert.equal(hub.handleKey('up'), 'move', 'top-row up enters tab mode');
  assert.equal(hub.status().gridFocus, false);
  assert.equal(hub.handleKey('right'), 'move', 'tab right wraps the type');
  assert.equal(hub.status().cat, 1, 'tab 1 selected, cursor re-inited');
  assert.equal(hub.status().sel, 0);
  assert.equal(hub.handleKey('OK'), 'move', 'tab OK returns to the grid');
  assert.equal(hub.status().gridFocus, true);
  // CLR from the list returns to the hub (KeyClear hub arm → Collection_OnMsgOpen @0x594d4).
  assert.equal(hub.handleKey('CLR'), 'dismiss');
  assert.equal(hub.status().view, 'main');
  assert.equal(hub.status().cursor, 2, 'hub cursor preserved (OnMsgOpen(0) skips setMenu via the beq @0x742e8)');
});

test('S2 keyword touch: cancel band + subtitle → hub, scrollbar up-zone pages up, tabs switch, grid two-tap', () => {
  const hub = makeHub();
  hub.handleKey('down'); hub.handleKey('down'); hub.handleKey('OK');
  assert.equal(hub.handlePointer(120, 395), 'dismiss', 'cancel band (0,391,240,9) → hub @0x5a5a0');
  assert.equal(hub.status().view, 'main');
  hub.tick(50); // MainFrame_initTouchPoint @0x5be94 clears the pending point at the next render
  hub.handleKey('OK'); // cursor 2 preserved (beq @0x742e8): straight back to the keyword list
  assert.equal(hub.handlePointer(120, 110), 'dismiss', 'subtitle (0,106,240,16) → hub @0x5a5c8');
  hub.tick(50);
  hub.handleKey('OK');
  assert.equal(hub.status().view, 'keyword');
  // Tab 1 tap (84+20,129,14,15): switches the type, re-inits the cursor.
  assert.equal(hub.handlePointer(110, 136), 'move', 'tab tap switches the type');
  assert.equal(hub.status().cat, 1);
  assert.equal(hub.status().sel, 0);
  // Grid two-tap over the paged 8-col grid (26,167,24,23): move then ungated open.
  hub.tick(50); // one pending point per rendered frame (MainFrame_setTouchPoint @0x5be18)
  assert.equal(hub.handlePointer(36, 177), 'detail:open', 'single tap opens (cursor preset 0)');
  assert.equal(hub.status().detailKind, 'keyword');
});

test('S3 profile page: band + portrait action + labels/fields + 5x2 enabled-only grid + footer; OK → CharDsc', () => {
  assert.equal(collectionPortraitAction(3, { showHero: 1 }), 22, 'hub portraits use action 22 (@0x2eed4 hub arm)');
  assert.equal(collectionPortraitAction(0, { showHero: 0 }), 24, 'char 0 + showHero==0 → action 24 (@0x2f3fc)');
  assert.equal(collectionPortraitAction(4, { showHero: 0 }), 24, 'char 4 + showHero==0 → action 24');
  assert.equal(collectionPortraitAction(0, { showHero: 1 }), 22, 'shown hero keeps 22');
  // S02-04: GameData_getSwitchShowHero @0x40be8 - char0 is byte 0, char4 is byte 1.
  // When showHero is 0x0100 (char0=0, char4=1), char 0 is hidden (24) and char 4 is shown (22).
  assert.equal(collectionPortraitAction(0, { showHero: 0x0100 }), 24, 'char 0 with [0,1] bank uses hidden action 24');
  assert.equal(collectionPortraitAction(4, { showHero: 0x0100 }), 22, 'char 4 with [0,1] bank uses revealed action 22');
  const hub = makeHub();
  hub.handleKey('down'); hub.handleKey('OK'); // char
  assert.equal(hub.handleKey('OK'), 'profile:open', 'char OK opens the profile page (@0x2f53c)');
  assert.equal(hub.status().view, 'profile');
  assert.equal(hub.handleKey('OK'), 'detail:open', 'profile OK opens CharDsc (@0x2fb48 — was a no-op)');
  assert.equal(hub.status().detailKind, 'profile');
  assert.equal(hub.handleKey('CLR'), 'dismiss', 'CharDsc CLR steps back to the grid');
  assert.equal(hub.status().view, 'profile', 'cursor preserved (r0=0 back edge @0x2f63c)');
  assert.equal(hub.handleKey('CLR'), 'dismiss', 'profile CLR steps back to the char list');
  assert.equal(hub.status().view, 'char');
  // CharDsc is ungated (drawText has no switch branch) and marks 2→3 (selectInfo @0x2e840).
  const prof = describeRoP2CollectionDraw({
    view: 'detail', dscKind: 'profile', page: 0, pages: 1,
    detail: { title: 'subj', body: 'x'.repeat(50), sw: 1, number: 0 },
  });
  assert.equal(prof.readMark, true, 'CharDsc carries the profile read-mark');
  assert.ok(prof.draws.some((d) => d.kind === 'desc'), 'sw1 profile still pages its body (ungated)');
});

test('S4 detail input: up/down page with wrap, left/right step entries with wrap + page reset, touch zones', () => {
  // Key words (KwDsc @0x5af10 / EndDsc @0x73584 / CharDsc @0x2f5e4 share the shape).
  assert.equal(hex(u32(0x5b004)), '0xeaffff97', 'b KeywordMenu_OnMsgOpen @0x5b004 (→0x5ae68: OK/CLR → parent list)');
  assert.equal(hex(u32(0x61e0c)), '0xe3510000', 'cmp cur,#0 @0x61e0c (up at page 0 …)');
  assert.equal(hex(u32(0x61e10)), '0xd1d321b4', 'ldrhle max @0x61e10 (… wraps to last: keyPageText @0x61dd4)');
  assert.equal(hex(u32(0x61e24)), '0xe3700002', 'cmn r0,#2 @0x61e24 (down-key test)');
  // Touch zones (selectLeftRight @0x58d0c / touchPageText @0x61e60 / selectSubTitle @0x45d58).
  assert.deepEqual({ ...ROP2_SUBTITLE_ZONE }, { x: 0, y: 106, w: 240, h: 16 }, 'subtitle zone (0,106,240,16)');
  assert.equal(collectionSubtitleTap(120, 110), true, 'subtitle hit');
  assert.equal(collectionSubtitleTap(120, 130), false, 'subtitle miss');
  assert.equal(collectionDetailTouch(100, 250, { pages: 3 }), 'page-down', 'body → page+1');
  assert.equal(collectionDetailTouch(215, 220, { pages: 3 }), 'page-up', 'scroll-up zone → page-1');
  assert.equal(collectionDetailTouch(215, 305, { pages: 3 }), 'page-down', 'scroll-down zone → page+1');
  assert.equal(collectionDetailTouch(100, 250, { pages: 1 }), 'none', 'body dead on one page (maxPage<=0 @0x61e70)');
  assert.equal(collectionDetailTouch(25, 160, { pages: 1 }), 'prev-entry', 'left arrow steps entries even on one page');
  assert.equal(collectionDetailTouch(215, 160, { pages: 1 }), 'next-entry', 'right arrow → next entry');
  assert.equal(collectionDetailTouch(120, 110, { pages: 3 }), 'back', 'subtitle → back');
  // Adapter: paging wraps, entry steps wrap + reset the page.
  const hub = makeHub();
  hub.handleKey('OK'); // endmenu
  hub.handleKey('OK'); // end detail (locked: 1 page)
  assert.equal(hub.status().detailPage, 0);
  assert.equal(hub.handleKey('right'), 'move', 'entry step wraps the 30 endings');
  assert.equal(hub.status().sel, 1, 'list cursor follows the step (DscLeftRight shifts the list element)');
  assert.equal(hub.status().detailPage, 0, 'page reset by the re-read');
  assert.equal(hub.handleKey('left'), 'move');
  assert.equal(hub.status().sel, 0);
  assert.equal(hub.handleKey('left'), 'move', 'wraps to the last entry');
  assert.equal(hub.status().sel, 29);
  assert.equal(hub.handleKey('OK'), 'back', 'OK → parent list (native isOkKey arm)');
  assert.equal(hub.status().view, 'endmenu');
  assert.equal(hub.status().sel, 29, 'stepped cursor preserved on back');
});

test('S5 read marks: keyword/profile 2→3 on open (key AND tap) and on entry step; EndDsc never; sw≠2 untouched', () => {
  assert.equal(hex(u32(0x58ef0)), '0xe3500402', 'cmp r0,#0x2000000 @0x58ef0 (switch==2 test)');
  assert.equal(hex(u32(0x58ef4)), '0xa00002a', 'beq @0x58ef4 (mark iff 2, →0x58fa4)');
  assert.equal(hex(u32(0x4018c)), '0xe3a02003', 'mov r2,#3 @0x4018c (setSwitchKeywordRead writes 3)');
  assert.equal(hex(u32(0x40418)), '0xe3a02003', 'mov r2,#3 @0x40418 (setSwitchProfileRead writes 3)');
  const game = { itemSlots: [], collSwitch: 0, keywordBytes: new Uint8Array(64), profileSwitchBytes: new Uint8Array(64) };
  setSwitchKeyword(game, 5, 2);
  setSwitchKeyword(game, 6, 1);
  setSwitchProfile(game, 3, 2);
  assert.equal(markKeywordReadOpen(game, 5), true, 'keyword 2→3 writes');
  assert.equal(getSwitchKeyword(game, 5), 3);
  assert.equal(markKeywordReadOpen(game, 6), false, 'keyword sw1 untouched');
  assert.equal(markKeywordReadOpen(game, 7), false, 'keyword sw0 untouched');
  assert.equal(markKeywordReadOpen(game, 5), false, 'second open is a no-op (already 3)');
  assert.equal(markProfileReadOpen(game, 3), true, 'profile 2→3 writes');
  assert.equal(getSwitchProfile(game, 3), 3);
  assert.equal(markKeywordReadOpen(null, 5), false, 'degraded game never throws');
  assert.equal(markKeywordReadOpen({}, 5), false, 'missing bank never throws');
  // Adapter: tap-open marks too (the old code only marked the tap path — and never wrote).
  const content = {
    endings: Array.from({ length: 30 }, (_, id) => ({ id, title: `e${id}`, outline: '', dsc: '' })),
    keywords: [{ id: 0, category: 0, roomIdx: 0, subject: 'k0', dsc: 'd0' }],
    chars: [{ id: 0, name: 'c0', job: 'j0', age: 1, sex: 0, height: 1 }],
    profiles: [],
    textBanks: {},
  };
  content.keywordById = new Map([[0, content.keywords[0]]]);
  content.charById = new Map([[0, content.chars[0]]]);
  content.profileById = new Map();
  content.itemById = new Map();
  content.roomTitleByMap = new Map();
  const g2 = { itemSlots: [], collSwitch: 0, keywordBytes: new Uint8Array(64), profileSwitchBytes: new Uint8Array(64) };
  setSwitchKeyword(g2, 0, 2);
  const hub = createRoP2CollectionHubAdapter({
    content: () => content,
    session: { saveGameState: () => g2, saveProfileState: () => ({ endings: [0, 0, 0, 0] }) },
  });
  assert.equal(hub.mount(), true);
  hub.handleKey('down'); hub.handleKey('down'); hub.handleKey('OK'); // keyword list
  hub.handleKey('OK'); // key-open (the old code never marked this path)
  assert.equal(getSwitchKeyword(g2, 0), 3, 'key-open writes the mark');
});

test('S6 Proc delivery: ONE grant per tick in ending→profile→keyword order; S=4 → save + S=5', () => {
  assert.equal(hex(u32(0x74990)), '0xe3540004', 'cmp r4,#4 @0x74990 (S=4 arm)');
  assert.equal(hex(u32(0x74998)), '0xebff336c', 'bl SaveGame @0x74998 (→0x41750: S=4 → S=5 edge)');
  assert.equal(hex(u32(0x7499c)), '0xe3a03005', 'mov r3,#5 @0x7499c (advance to S=5)');
  assert.equal(hex(u32(0x749ac)), '0xe3a00084', 'mov r0,#0x84 @0x749ac (ending insert item 132)');
  assert.equal(hex(u32(0x749dc)), '0xe3a00083', 'mov r0,#0x83 @0x749dc (profile insert item 131)');
  assert.equal(hex(u32(0x74a00)), '0xe3a00082', 'mov r0,#0x82 @0x74a00 (keyword insert item 130)');
  assert.deepEqual(collectionProcTick(4), { state: 5, saved: true }, 'Proc tick advances 4→5 with a save request');
  assert.deepEqual(collectionProcTick(1), { state: 1, saved: false }, 'other states untouched');
  const full = [0xff, 0xff, 0xff, 0x3f];
  const game = { itemSlots: [], collSwitch: 0, keywordBytes: new Uint8Array(64), profileSwitchBytes: new Uint8Array(64) };
  const first = grantNextCollectionReward(game, { endings: full });
  assert.equal(first.state, 1, 'ending grant first (Proc checks the ending flag @0x7494c)');
  assert.equal(first.granted.type, 132);
  assert.equal(game.itemSlots.length, 1, 'ONE insert per Proc cycle (was all-at-once)');
  assert.equal(grantNextCollectionReward(game, { endings: full }).granted, null, 'bit set: no repeat grant');
  // Reward popup paint (frame/icon/name/Text(4,31)/arrow over the rows).
  assert.deepEqual([ROP2_REWARD_POPUP.frame.x, ROP2_REWARD_POPUP.frame.y, ROP2_REWARD_POPUP.frame.w, ROP2_REWARD_POPUP.frame.h], [0, 150, 240, 50], 'reward frame @0x74700');
  assert.deepEqual([ROP2_REWARD_POPUP.icon.x, ROP2_REWARD_POPUP.icon.y], [77, 169], 'reward icon @0x74758/98');
  assert.deepEqual([ROP2_TEXT_POPUP.frame.y, ROP2_TEXT_POPUP.frame.h, ROP2_TEXT_POPUP.text.x, ROP2_TEXT_POPUP.text.y], [177, 40, 120, 192], 'text popup @0x74848/c0');
  const plan = describeRoP2CollectionDraw({
    view: 'main', heading: 'H', rows: ['a', 'b', 'c'], sel: 0, percent: 0, popup: 'm1;m2',
    popupState: 2, reward: { iconIdx: 131, name: 'n', line: 'l' },
  });
  assert.ok(plan.draws.some((d) => d.kind === 'popup-frame' && d.y === 150 && d.h === 50), 'S=2 paints the reward frame');
  assert.ok(plan.draws.some((d) => d.kind === 'slot-icon' && d.child === 131), 'reward item icon blits');
  assert.ok(plan.draws.some((d) => d.kind === 'sel-rect'), 'rows paint under the popup (S-dispatch after the list loop)');
  assert.equal(plan.draws.filter((d) => d.kind === 'text' && (d.y === 184 || d.y === 200)).length, 2, 'Text(4,14) splits into two msg lines at y184 and y200 (step 16 @0x62ebc/0x745e4)');
});

test('S7 back/close cursors: children → hub cursor preserved; detail/profile → parent cursor; main CLR closes', () => {
  const hub = makeHub();
  hub.handleKey('down'); // cursor 1
  hub.handleKey('OK'); // char
  hub.handleKey('down'); // sel 1
  hub.handleKey('OK'); // profile
  assert.equal(hub.status().charSel, 1, 'profile remembers its roster row');
  hub.handleKey('CLR');
  assert.equal(hub.status().view, 'char');
  assert.equal(hub.status().sel, 1, 'profile CLR restores the roster cursor');
  hub.handleKey('CLR');
  assert.equal(hub.status().view, 'main');
  assert.equal(hub.status().cursor, 1, 'child CLR preserves the hub cursor (OnMsgOpen(0) skips setMenu @0x742e8)');
  assert.equal(hub.handleKey('CLR'), 'dismiss', 'main CLR closes (→ StartMenu)');
  assert.equal(hub.status().view, 'closed');
});

test('S8 grid nav parity: endmenu/char/keyword/profile move through the shared MenuFrame shifters', () => {
  const hub = makeHub();
  hub.handleKey('OK'); // endmenu (30, 8 cols)
  hub.handleKey('up'); // 0 → (maxLine-1)*8+0 = 24 (ceil(30/8)=4 lines)
  assert.equal(hub.status().sel, 24, 'endmenu up wraps the column (shiftRow @0x615d0)');
  hub.handleKey('down');
  assert.equal(hub.status().sel, 0, 'endmenu down returns');
  hub.handleKey('left');
  assert.equal(hub.status().sel, 29, 'endmenu left wraps (shiftCurSel @0x6126c)');
  hub.handleKey('CLR');
  hub.handleKey('down'); hub.handleKey('OK'); // char (2 rows, 1 col)
  hub.handleKey('up');
  assert.equal(hub.status().sel, 1, 'char up wraps ±1 (keyUpDown @0x616e0)');
  hub.handleKey('CLR'); hub.handleKey('down'); hub.handleKey('OK'); // keyword tab 0 (2 ids; cursor 1 preserved)
  hub.handleKey('right');
  assert.equal(hub.status().sel, 1, 'keyword right steps +1');
  hub.handleKey('right');
  assert.equal(hub.status().sel, 0, 'keyword right wraps the type total');
});

/* ================= blindness ================= */

test('blindness CLOSED for the phone case; the grant suite still cites none of the child addresses', () => {
  const casesSrc = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');
  const grantSrc = fs.readFileSync(path.join(ROOT, 'tests', 'rop2-collection.test.js'), 'utf8');
  // Same day: the pack-2 headless job rewrote rop2-collection-hub onto the
  // native flow (main -> endmenu -> detail -> endmenu -> main -> closed over
  // rows 236/261/286 and the (26,167) grid) and it now cites the child words.
  // Move-back-means: if the case stops citing getSwitchEnd / the select, it
  // was reverted to the invented gallery, not "simplified".
  assert.ok(casesSrc.includes('rop2-collection-hub'), 'hub case exists');
  assert.ok(casesSrc.includes('0x40208') || casesSrc.includes('0x7442c'),
    'the hub case cites a child address (getSwitchEnd @0x40208 / Collection_select @0x7442c)');
  for (const a of ['0x73624', '0x73944', '0x73424', '0x74384', '0x73254', '0x73144',
    '0x40208', '0x40234', '0x2fe8c', '0x58ebc', '0x58fa8']) {
    assert.ok(!grantSrc.includes(a), `rop2-collection.test.js never cites ${a} (grant only)`);
  }
});

test('S02-04: describeRoP2CollectionDraw with showHero 0x0100 renders hidden portrait 24 for char 0 and 22 for char 4', () => {
  // GameData_getSwitchShowHero @0x40be8: char0 is byte 0, char4 is byte 1
  // CharInfoMenu_drawBg @0x2ee84: uses action 24 when char's own byte is 0, else 22
  const showHero = 0x0100;
  const content = {
    charById: new Map([
      [0, { id: 0, name: 'c0', job: 'j0', sex: 0 }],
      [4, { id: 4, name: 'c4', job: 'j4', sex: 1 }],
    ]),
  };
  const draw0 = describeRoP2CollectionDraw({
    view: 'profile',
    charId: 0,
    content,
    profileSwitch: () => 0,
    charAction: collectionPortraitAction(0, { showHero }),
  });
  const p0 = draw0.draws.find((d) => d.kind === 'ci-portrait');
  assert.equal(p0.action, 24, 'char 0 with showHero=0x0100 has hidden portrait action 24');

  const draw4 = describeRoP2CollectionDraw({
    view: 'profile',
    charId: 4,
    content,
    profileSwitch: () => 0,
    charAction: collectionPortraitAction(4, { showHero }),
  });
  const p4 = draw4.draws.find((d) => d.kind === 'ci-portrait');
  assert.equal(p4.action, 22, 'char 4 with showHero=0x0100 has normal portrait action 22');
});
