/** Pack 2 collection hub vs NATIVE Collection_* — render geometry one-for-one,
 *  touch cell rule, keys, open state, reader gate.
 *
 *  READ-ONLY job: no src/ edits, no browser, no images. Native words read from
 *  the shipped guest binary (VA == file offset, same convention as
 *  menu-skip-faithful.test.js):
 *    .analysis/rop2/native/assets/guest/libroomofprey2.arm32
 *  Disassembly via .analysis/rop2/tools/disasm2.py; full reasoning in
 *  .analysis/rop2/collection-faithful.md.
 *
 *  DEFECT pins were GREEN by design (they asserted the port's wrong values);
 *  D1-D6 are now FIXED (moved forward — each carries a `move back means`
 *  line stating the reverted value that must turn the pin red again).
 *  D5's close band survives ONLY as a legacy shim for the sibling HOLE pin
 *  (tests/keyword-collection-faithful.test.js:286) — no live flow consults it.
 *
 *  NEW vs existing suites: tests/rop2-collection.test.js covers ONLY the grant
 *  (thresholds/bits/percent) — zero geometry/touch/keys overlap.
 *  tests/keyword-collection-faithful.test.js line 286 pins the hole (8 rows,
 *  close zone, window math) as UNCOMPARED port invention; everything else here
 *  (native words, per-value disagreements, touch rule, key/open behaviour,
 *  reader-gate scan, blindness) is NEW.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP2_COLLECTION_MAIN,
  ROP2_COLLECTION_GALLERY,
  ROP2_COLLECTION_CLOSE_ZONE,
  ROP2_COLLECTION_HEADER,
  ROP2_COLLECTION_POPUP,
  collectionMainRowAt,
  collectionGalleryRowAt,
  collectionGalleryWindow,
  describeRoP2CollectionDraw,
} from '../src/render/rop2/collection.js';
import { rop2HostSubTitleDraws } from '../src/ui/rop2/host/backdrop.js';
import { parseSpriteRecord, computeCellExtents, drawSpriteCell } from '../src/render/rop2/sprite.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => P2BIN.readUInt32LE(va);
const hex = (v) => `0x${v.toString(16)}`;
const latin1 = (va, n) => P2BIN.subarray(va, va + n).toString('latin1').split('\0')[0];

/* ================= native entry words ================= */

test('native entries: Collection_Render @0x744c0 / checkTouchPoint @0x73ba4', () => {
  assert.equal(hex(u32(0x744c0)), '0xe92d4ff0', 'push @0x744c0 (Render entry)');
  assert.equal(hex(u32(0x73ba4)), '0xe92d4ff0', 'push @0x73ba4 (touch entry)');
});

/* ================= PC+8 jump tables (applied, not assumed) ================= */

test('PC+8 applied: both dispatch tables start at instr+8, +4 slot is DEFAULT', () => {
  // Touch: addls pc,pc,r3,lsl#2 @0x73bd0 → PC reads 0x73bd8, case0 = [0x73bd8].
  assert.equal(hex(u32(0x73bd0)), '0x908ff103', 'addls @0x73bd0');
  assert.equal(hex(u32(0x73c04)), '0xe59f30cc', 'case0 row scan @0x73c04 (table[0x73bd8])');
  assert.equal(hex(u32(0x73bf0)), '0xe3e00004', 'mvn r0,#4 @0x73bf0 (any-tap OK synth for S=1,2,3,5)');
  // Keys: addls pc,pc,ip,lsl#2 @0x751fc → PC reads 0x75204, case0 = [0x75204].
  assert.equal(hex(u32(0x751fc)), '0x908ff10c', 'addls @0x751fc');
  assert.equal(hex(u32(0x7521c)), '0xe3700005', 'case5 clear arm @0x7521c (cmn r0,#5: -5/0x35 → S=0)');
  assert.equal(hex(u32(0x75234)), '0xe3700005', 'popup-confirm @0x75234 (cmn r0,#5: -5/0x35 → S=4)');
});

/* ================= Render rows: native vs port (DEFECTS) ================= */

test('FIXED D1: hub rows at 236 step 25 ([236,261,286])', () => {
  assert.equal(hex(u32(0x74610)), '0xe28aa024', 'add sl,sl,#0x24 @0x74610 (y0 = CY+36 = 236)');
  assert.equal(hex(u32(0x746d0)), '0xe28aa019', 'add sl,sl,#0x19 @0x746d0 (step 25)');
  assert.equal(hex(u32(0x746c4)), '0xe35c0403', 'cmp ip,#0x3000000 @0x746c4 (exactly 3 rows)');
  // Touch loop uses the SAME consts: y0 @0x73c34, step @0x73cac, bound @0x73ca4.
  assert.equal(hex(u32(0x73c34)), '0xe2866024', 'touch y0 CY+36 @0x73c34');
  assert.equal(hex(u32(0x73cac)), '0xe2866019', 'touch step 25 @0x73cac');
  assert.equal(hex(u32(0x73ca4)), '0xe3570403', 'touch bound 3 @0x73ca4');
  // Port (fixed): move back means rowYs [142,170,198], y0 142, step 28.
  assert.deepEqual([...ROP2_COLLECTION_MAIN.rowYs], [236, 261, 286], 'move back means [142,170,198]');
  assert.equal(ROP2_COLLECTION_MAIN.y0, 236, 'move back means 142');
  assert.equal(ROP2_COLLECTION_MAIN.step, 25, 'move back means 28');
  assert.equal(ROP2_COLLECTION_GALLERY.y0, 132, 'LEGACY shim (no native counterpart; sibling HOLE pin owns it)');
  assert.equal(ROP2_COLLECTION_GALLERY.rowsPerPage, 8, 'LEGACY shim (native lists 3 rows, no paging)');
});

test('FIXED D2: rect w selection-dependent (144 sel / 132 unsel), h 16', () => {
  assert.equal(hex(u32(0x74648)), '0x13a02084', 'movne r2,#0x84 @0x74648 (unsel w 132)');
  assert.equal(hex(u32(0x7464c)), '0x3a02090', 'moveq r2,#0x90 @0x7464c (sel w 144)');
  assert.equal(hex(u32(0x74664)), '0xe3a03010', 'mov r3,#0x10 @0x74664 (h 16)');
  assert.equal(hex(u32(0x7466c)), '0xe3a0c011', 'mov ip,#0x11 @0x7466c (anchor)');
  assert.equal(hex(u32(0x746b0)), '0xe2862003', 'add r2,r6,#3 @0x746b0 (label y+3)');
  assert.equal(ROP2_COLLECTION_MAIN.rect.wSelected, 144, 'move back means fixed 144');
  assert.equal(ROP2_COLLECTION_MAIN.rect.wUnselected, 132, 'move back means fixed 144');
  assert.equal(ROP2_COLLECTION_MAIN.rect.h, 16, 'move back means 18');
  assert.equal(ROP2_COLLECTION_GALLERY.rect.w, 168, 'LEGACY shim (native 144/132 selection-dependent)');
  assert.equal(ROP2_COLLECTION_GALLERY.rect.h, 18, 'LEGACY shim (native h 16)');
});

test('FIXED D3: row text colours sel white / unsel grey (Collection_Render @0x7462c)', () => {
  assert.equal(u32(0x7490c), 0x4c4c4c, 'unselected colour literal @0x7490c (kept on neq)');
  assert.equal(hex(u32(0x74644)), '0x3e084ff', 'mvneq r8,#0xff000000 @0x74644 (selected white on eq)');
  const plan = describeRoP2CollectionDraw({ view: 'main', heading: 'H', rows: ['a', 'b', 'c'], sel: 0 });
  const texts = plan.draws.filter((d) => d.kind === 'text' && d.text !== 'H' && d.text !== '닫기');
  assert.equal(texts[0].color, '#ffffff', 'selected row white');
  assert.equal(texts[1].color, '#4c4c4c', 'unselected row grey');
});

test('FIXED D4: percent header "%s %d%s" at y142 + frame (38,137,164,20)', () => {
  assert.equal(hex(u32(0x7453c)), '0xe3a0100d', 'mov r1,#0xd @0x7453c (Text bank4 id 13)');
  assert.equal(hex(u32(0x74548)), '0xe3a01012', 'mov r1,#0x12 @0x74548 (id 18)');
  assert.equal(latin1(0x86698, 7), '%s %d%s', 'sprintf fmt @0x86698');
  assert.equal(hex(u32(0x74598)), '0xe247703a', 'sub r7,r7,#0x3a @0x74598 (header y CY-58=142)');
  assert.equal(hex(u32(0x74500)), '0xe2400052', 'sub r0,r0,#0x52 @0x74500 (frame x CX-82=38)');
  assert.equal(hex(u32(0x74508)), '0xe241103f', 'sub r1,r1,#0x3f @0x74508 (frame y CY-63=137)');
  assert.equal(hex(u32(0x744f0)), '0xe3a020a4', 'mov r2,#0xa4 @0x744f0 (frame w 164)');
  assert.equal(hex(u32(0x74514)), '0xe3a03014', 'mov r3,#0x14 @0x74514 (frame h 20)');
  const plan = describeRoP2CollectionDraw({ view: 'main', heading: 'H', rows: ['a', 'b', 'c'], sel: 0 });
  const head = plan.draws.find((d) => d.kind === 'text' && d.text === 'H');
  assert.equal(head.y, 142, 'move back means caller-string header at y106');
  assert.deepEqual({ ...ROP2_COLLECTION_HEADER.frame }, { x: 38, y: 137, w: 164, h: 20 },
    'move back means no header frame op');
  assert.ok(plan.draws.some((d) => d.kind === 'frame' && d.x === 38 && d.y === 137 && d.w === 164 && d.h === 20),
    'move back means the (38,137,164,20) frame op goes away');
  assert.equal(ROP2_COLLECTION_HEADER.fmt, '%s %d%s', 'header sprintf fmt @0x86698');
});

test('native list popup band (0,171,240,53) + msg colour — port has nothing', () => {
  assert.equal(hex(u32(0x745c8)), '0xe241101d', 'sub r1,r1,#0x1d @0x745c8 (popup y CY-29=171)');
  assert.equal(hex(u32(0x745d0)), '0xe3a03035', 'mov r3,#0x35 @0x745d0 (h 53, w=[ctx+0x4c]=240)');
  assert.equal(u32(0x74904), 0xb2c899, 'msg colour literal @0x74904');
  assert.equal(hex(u32(0x745f0)), '0xe2411010', 'sub r1,r1,#0x10 @0x745f0 (msg y CY-16=184)');
});

/* ================= touch cell rule vs port (DEFECTS) ================= */

test('FIXED D6: touch zones y236+25i x48/54 (sel-dependent, inclusive, last-wins)', () => {
  assert.equal(hex(u32(0x73c54)), '0x3a03048', 'moveq r3,#0x48 @0x73c54 (sel x CX-72=48)');
  assert.equal(hex(u32(0x73c58)), '0x13a03042', 'movne r3,#0x42 @0x73c58 (unsel x CX-66=54)');
  assert.equal(hex(u32(0x73c68)), '0x3a0c090', 'moveq ip,#0x90 @0x73c68 (sel w 144)');
  assert.equal(hex(u32(0x73c6c)), '0x13a0c084', 'movne ip,#0x84 @0x73c6c (unsel w 132)');
  assert.equal(hex(u32(0x73c84)), '0xe3a0c010', 'mov ip,#0x10 @0x73c84 (h 16, inclusive isPointInZone @0x5ba4c)');
  // Native row-0 centre (120,244) hits row 0 (zone y236..252, sel x48 w144).
  assert.equal(collectionMainRowAt(120, 244), 0, 'move back means -1 (dead space, rows ended at 214)');
  // Old port row-0 centre (120,150) hits nothing native (first zone y236).
  assert.equal(collectionMainRowAt(120, 150), -1, 'move back means 0 (port claimed row 0 in the header dead zone)');
  // 9px dead gaps: y253..260 between row 0 (ends 252) and row 1 (starts 261).
  assert.equal(collectionMainRowAt(120, 256), -1, 'move back means a row hit (no dead gaps)');
  // Row 2 with cursor elsewhere uses the unselected zone (x54 w132).
  assert.equal(collectionMainRowAt(60, 290, 0), 2, 'move back means -1 (fixed x48 zone)');
  // Gallery hit-test is a LEGACY shim (8/page invention, x36 w168 h18).
  assert.equal(collectionGalleryRowAt(120, 244, 30), 4, 'LEGACY shim (no native counterpart)');
});

test('FIXED D5: close is CLR-key only (cancel art, no touch zone) — band survives as LEGACY shim only', () => {
  assert.equal(hex(u32(0x746e0)), '0xebff4b29', 'bl GameMenu_drawCancel @0x746e0 (art only)');
  // checkTouchPoint bl targets are exactly {selectClear, KeyPressed, isPointInZone,
  // SelectTouchMenuList} — no cancel-band test exists.
  const targets = [];
  for (let a = 0x73ba4; a < 0x73cd0; a += 4) {
    const w = u32(a);
    if (w >>> 24 === 0xeb) {
      let off = w & 0xffffff;
      if (off & 0x800000) off -= 0x1000000;
      targets.push(hex((a + 8 + (off << 2)) >>> 0));
    }
  }
  assert.deepEqual(targets, ['0x61c28', '0x5b834', '0x5ba4c', '0x61bfc'], 'touch callees: no cancel zone');
  assert.deepEqual({ ...ROP2_COLLECTION_CLOSE_ZONE }, { x: 0, y: 391, w: 240, h: 9 },
    'LEGACY shim only (sibling HOLE pin owns it) — move back means a live tap-to-close consulting it');
  assert.deepEqual({ ...ROP2_COLLECTION_POPUP.band }, { x: 0, y: 171, w: 240, h: 53, style: 1, alphaPct: 0x50 },
    'move back means no popup band (0,171,240,53)');
  assert.equal(ROP2_COLLECTION_POPUP.msgY, 184, 'move back means no msg row at y184');
});

/* ================= keys + open ================= */

test('KeyPressed: confirm −5/0x35 → select; CLR −16 → freeRes → StartMenu (no page keys)', () => {
  assert.equal(hex(u32(0x752b0)), '0xebfffb75', 'bl Collection_freeRes @0x7408c from the CLR arm @0x752b0');
  assert.equal(hex(u32(0x74460)), '0xe3a02009', 'mov r2,#9 @0x74460 (cursor0 → EndMenu, S=9)');
  assert.equal(hex(u32(0x74484)), '0xe3a02008', 'mov r2,#8 @0x74484 (cursor2 → KeywordMenu, S=8)');
  assert.equal(hex(u32(0x744a0)), '0xe3a02007', 'mov r2,#7 @0x744a0 (cursor1 → CharMenu, S=7)');
  // Reward-popup icon follows STATE, not earned reads: 1→132 / 2→131 / 3→130.
  assert.equal(hex(u32(0x74788)), '0x3a03084', 'moveq r3,#0x84 @0x74788 (state1 → item 132)');
  assert.equal(hex(u32(0x74770)), '0x3a03083', 'moveq r3,#0x83 @0x74770 (state2 → item 131)');
  assert.equal(hex(u32(0x7477c)), '0x3a03082', 'moveq r3,#0x82 @0x7477c (state3 → item 130)');
});

test('OnMsgOpen: S=0, 3-row menu, percent recomputed, popupMsg(4,14,80)', () => {
  assert.equal(hex(u32(0x742d4)), '0xe3a05006', 'mov r5,#6 @0x742d4 (mode byte)');
  assert.equal(hex(u32(0x742d8)), '0xe3a06000', 'mov r6,#0 @0x742d8 (state S=0 list mode)');
  assert.equal(hex(u32(0x742f0)), '0xe3a01003', 'mov r1,#3 @0x742f0 (setMenu: 3 rows)');
  assert.equal(hex(u32(0x7434c)), '0xebffff66', 'bl Collection_checkCompPercent @0x7434c (percent at open)');
  assert.equal(hex(u32(0x74350)), '0xe3a00004', 'mov r0,#4 @0x74350 (setPopupMsg w/h class)');
  assert.equal(hex(u32(0x74354)), '0xe3a0100e', 'mov r1,#0xe @0x74354 (14)');
  assert.equal(hex(u32(0x74358)), '0xe3a02050', 'mov r2,#0x50 @0x74358 (80)');
});

/* ================= reader gate: Render performs NO earned test ================= */

test('reader gate: Render bl callees are draw/text/item/popup only — no switch/counter reads', () => {
  const targets = [];
  for (let a = 0x744c0; a < 0x748ec; a += 4) {
    const w = u32(a);
    if (w >>> 24 === 0xeb) {
      let off = w & 0xffffff;
      if (off & 0x800000) off -= 0x1000000;
      targets.push(hex((a + 8 + (off << 2)) >>> 0));
    }
  }
  for (const c of ['0x4019c', '0x402c0', '0x40234']) {
    assert.ok(!targets.includes(c), `no counter ${c} read in Render (earned test lives in KeywordMenu via select(2))`);
  }
  assert.deepEqual(targets, [
    '0x47fd4', '0x46e28', '0x627bc', '0x52c50', '0x75c38', '0x75c38', '0x7cc78',
    '0x75c64', '0x55f00', '0x62520', '0x62ebc', '0x62e60', '0x52c50', '0x75c38',
    '0x55f00', '0x4738c', '0x5bf60', '0x62520', '0x56794', '0x569fc', '0x52c50',
    '0x5681c', '0x52c50', '0x75c38', '0x55ec4', '0x39ec4', '0x75c38', '0x62520',
    '0x52c50', '0x55f00',
  ], 'exact Render callee set (any new bl = a new reader to vet)');
});

/* ================= viewport + blindness ================= */

test('viewport (0,50,240,300) is Map_initVar in-game — does NOT apply to this menu surface', () => {
  // Menu geometry is CX/CY-relative (ldrsh [r4,#0x48/#0x4a] @0x7463c/0x745f?/0x74688),
  // full 240x400 LCD. Porting pack-3 DP (0,45,240,280) or pack-2 map DP here is wrong.
  assert.ok(ROP2_COLLECTION_MAIN.rowYs.every((y) => y < 400), 'menu rows live in LCD space, not DP space');
});

test('blindness CLOSED for the phone case (it now cites the surface); the grant suite still cannot catch §D1–D6', () => {
  const casesSrc = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');
  const grantSrc = fs.readFileSync(path.join(ROOT, 'tests', 'rop2-collection.test.js'), 'utf8');
  // Same day: rop2-collection-hub was rewritten onto the native 3-row hub
  // (rows 236/261/286, Collection_Render @0x744c0 / select @0x7442c) by the
  // pack-2 headless job. Move-back-means: a case that stops citing the
  // surface was reverted to the invented gallery.
  assert.ok(['0x744c0', '0x7442c', '0x73ba4'].some((a) => casesSrc.includes(a)),
    'the hub case cites the native surface');
  for (const a of ['0x744c0', '0x73ba4', '0x742b8', '0x751e0', '0x7442c']) {
    assert.ok(!grantSrc.includes(a), `rop2-collection.test.js never cites ${a} (grant only)`);
  }
  const win = collectionGalleryWindow(9, 30);
  assert.deepEqual([win.page, win.pages, win.start], [1, 4, 8], 'hole baseline re-cited (port window math, uncompared)');
});

test('S12-16: Collection and notebook title sprites include native vertical extent alignment (GameMenu_drawSubMenuTitle @0x46e28, SP_drawSprite @0x71fc4)', () => {
  const spritesJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'sprites.json'), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'manifest.json'), 'utf8'));
  const msubEntry = spritesJson.sprites.find((x) => x.name === 's/SPR_M_SUB');
  const msub = parseSpriteRecord(Uint8Array.from(msubEntry.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), 's/SPR_M_SUB');
  const imgRec = manifest.records.find((r) => r.name === 'i/IMG_M_SUB');
  const msubImages = imgRec.imageIds.map((id) => manifest.images.find((img) => img.id === id));
  const containers = [{ children: msubImages }];

  // 1. M_SUB action 6 cell 0 extents computed per SP_loadSprite: extentY = 34
  const extents = computeCellExtents(msub, containers, 6, 0, 0);
  assert.equal(extents.extentY, 34, 'M_SUB action 6 cell 0 extentY is 34');

  // 2. Subtitle plan emits flags 0x11 at (120, 122)
  const draws = rop2HostSubTitleDraws(6, 0);
  assert.equal(draws[0].flags, 0x11, 'GameMenu_drawSubMenuTitle @0x46ea0 passes flags 0x11');
  assert.equal(draws[0].y, 122, 'base subtitle origin y is 122');

  // 3. drawSpriteCell with flags 0x11 shifts origin by extentY >> 1 (34 >> 1 = 17) to y=139,
  // producing native effect anchors at y=110, 114, 118, 121, 122
  const frame = drawSpriteCell(msub, containers, {
    action: draws[0].action,
    dir: draws[0].dir,
    cell: draws[0].cell,
    x: draws[0].x,
    y: draws[0].y,
    flags: draws[0].flags,
  });
  const anchors = frame.parts.map((p) => [p.x, p.y]);
  assert.deepEqual(anchors, [
    [118, 110],
    [118, 114],
    [118, 118],
    [118, 121],
    [171, 122],
  ], 'effect anchors match native 110, 114, 118, 121, 122');
});
