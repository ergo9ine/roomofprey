// Consolidated unit suite (1 source file): tests/unit/rop3/rop3-keyword-list-model.test.js
import { ROP3_COLLMAIN_ROUTES } from '../../../src/packs/rop3/presentation/render/collection.js';
import { acquireKeywordSwitch, bits2Get, bits2Set, keywordIdsByStateTier } from '../../../src/packs/rop3/domain/data/catalogs.js';
import { rop3MenuEntryAllows } from '../../../src/packs/rop3/presentation/ui/menu.js';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

/** RoP3 keyword-list native model pins (READ-ONLY decode job, no src/ edit).
 *
 *  Pack 3's keyword list has NO port surface (the menu entry exists natively,
 *  the port has touch-act constants only). This file pins the NATIVE words a
 *  sibling build needs, decoded from guest3.arm32 (VA == file offset for
 *  .text; .got VA-0x1000 for slot contents) plus the d/DI_06 record bytes.
 *  No image was opened anywhere.
 *
 *  Address book (all verified by disassembly this job):
 *  - Banks: _switchKeyword @0xb2d4c 53B 2-bit MSB-first (GOT 0xa7228);
 *    _enAbledKeywordIdx @0xb2d84 420B = 210x u16 LE id (GOT 0xa715c).
 *    NOTE: @0xb2d4c is the SWITCH bank, not an id table; the id list is
 *    @0xb2d84, built at runtime by the enumerators below.
 *  - Enumerators: getCountAllKeywordType @0x4f4ec (bound 0xD2=210, cat filter
 *    via getKeywordCategory @0x6a720), getKeywordType @0x4f57c (switch==state
 *    via getSwitchKeyword @0x4cd48 AND category), getCountEnableKeywordType
 *    @0x4f634 (passes state 1,2,3 accumulating, ids ascending in-tier).
 *  - READER (effect-vs-state decided here): KeywordMenu_drawBg @0x6be3c calls
 *    getSwitchKeyword(id) per cell (@0x6c054..0x6c058) and passes the value
 *    as drawIcon arg0; KeywordMenu_drawIcon @0x6bb3c renders switch==0 as the
 *    4x4 #565149 dot (@0x6bbd4 arm) and switch!=0 as art, with an extra
 *    overlay for switch==2 (@0x6bd64 cmp r7,#2).
 *  - Writers: op99/op100 share body @0x44f98+@0x45118 (inner-table slots
 *    @0x44f78/@0x44f7c): skip when cur>1 or val==cur, else setSwitchKeyword
 *    @0x4cd78; popup/arm("{kind:2}") for op99 ONLY when val==2. Keywords do
 *    NOT share the item path: items ride @0x45a98->@0x45a40/@0x45a54 with an
 *    explicit `cmp r0,#0xc7` (>199) guard; the keyword writer has NO id
 *    guard (u8 id, state guard only).
 *  - Menu entry: StartMenu row2 -> CollMain_OnMsgOpen @0x8e05c;
 *    CollMain_select @0x8cc68 row1 -> KeywordMenu_OnMsgOpen(1) @0x6c94c;
 *    GameMenu_select @0x55c68 tab1 -> KeywordMenu_OnMsgOpen(1) (b @0x55ccc).
 *    PC+8 applied on all three jump tables (the +4 slot is the DEFAULT).
 *
 *  Fixture: tests/fixtures/rop3-keyword-list-model/table.json — 210 catalog
 *  rows parsed from the record bytes (cp949) + static jitter tables from
 *  .data, never hand-typed.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const FIXDIR = path.join(ROOT, 'tests', 'fixtures', 'rop3-keyword-list-model');
const TABLE = JSON.parse(fs.readFileSync(path.join(FIXDIR, 'table.json'), 'utf8'));

const TABLE_SHA256 = 'ff86037227a092d7da46e3456c2d777013e00d5d10a8e71e4889cb4977eb27fe';
const RECORD_SHA256 = '388ba11861a7857981bdbf9316235e8802148823f36352206c71acedbc1198fe';

/* ================= table fixture: straight from the binary ================= */

test('table fixture: 210 rows, ids 0..209, required columns', () => {
  assert.equal(TABLE.keywords.length, 210);
  assert.deepEqual(TABLE.keywords.map((k) => k.id), Array.from({ length: 210 }, (_, i) => i));
  for (const k of TABLE.keywords) {
    for (const f of ['category', 'getChar', 'roomIdx', 'imgIdx', 'subject', 'dsc']) {
      assert.ok(k[f] !== undefined, `id ${k.id} missing ${f}`);
    }
    assert.ok(k.subject.length > 0 && k.dsc.length > 0, `id ${k.id} empty text`);
  }
});

test('table fixture hash is pinned (any re-dump drift fails closed)', () => {
  const bytes = fs.readFileSync(path.join(FIXDIR, 'table.json'));
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), TABLE_SHA256);
});

test('table source: d/DI_06 record hash/size/framing pinned', () => {
  assert.equal(TABLE.meta.recordSha256, RECORD_SHA256);
  assert.equal(TABLE.meta.recordSize, 24600);
  assert.equal(TABLE.meta.rows, 210);
});

test('table banks: switch bank 53B @0xb2d4c, id list 420B @0xb2d84', () => {
  assert.deepEqual(TABLE.banks.switchKeyword, {
    addr: '0xb2d4c', size: 53, slots: 212, usedIds: 210,
    packing: 'byte=id>>2, shift=(3-(id&3))*2, 2-bit MSB-first (GameData_getSwitch @0x4c5e8)',
    got: '0xa7228',
  });
  assert.equal(TABLE.banks.enAbledKeywordIdx.addr, '0xb2d84');
  assert.equal(TABLE.banks.enAbledKeywordIdx.size, 420);
  assert.equal(TABLE.banks.enAbledKeywordIdx.entry, 'u16 LE keyword id');
  assert.equal(TABLE.banks.enAbledKeywordIdx.capacity, 210);
});

test('table catalog value spaces (native bound checks stay inside them)', () => {
  const cats = new Set(TABLE.keywords.map((k) => k.category));
  assert.deepEqual([...cats].sort(), [0, 1, 2]); // 3 tabs, _keyWordType 0..2
  const counts = [0, 1, 2].map((c) => TABLE.keywords.filter((k) => k.category === c).length);
  assert.deepEqual(counts, [148, 41, 21]);
  assert.deepEqual([...new Set(TABLE.keywords.map((k) => k.getChar))].sort(), [0, 2, 4, 8, 9]);
  const rooms = TABLE.keywords.map((k) => k.roomIdx);
  assert.ok(Math.min(...rooms) >= 0 && Math.max(...rooms) <= 44); // minimap space (_iMiniMapIdx)
  const imgs = TABLE.keywords.map((k) => k.imgIdx);
  assert.ok(Math.min(...imgs) >= -1 && Math.max(...imgs) <= 59); // -1 = no image
});

test('table jitter: static 21B s8 tables @0xa802c/@0xa8044, values 0..3', () => {
  const { noteX, noteY } = TABLE.jitter;
  assert.equal(noteX.addr, '0xa802c');
  assert.equal(noteY.addr, '0xa8044');
  assert.deepEqual(noteX.values, [0, 1, 3, 2, 2, 1, 1, 0, 1, 2, 1, 3, 2, 0, 2, 2, 1, 3, 1, 1, 0]);
  assert.deepEqual(noteY.values, [1, 2, 0, 1, 0, 2, 2, 2, 0, 2, 3, 2, 1, 3, 0, 0, 3, 1, 2, 2, 1]);
  for (const v of [...noteX.values, ...noteY.values]) assert.ok(v >= 0 && v <= 3);
});

/* ================= gate: 2-bit MSB-first, decided by the reader ================= */

test('gate packing: GameData_getSwitch @0x4c5e8 MSB-first vectors', () => {
  // byte 0xE4 = 11_10_01_00 -> ids 0..3 read 3,2,1,0 (rsb shift = (3-(id&3))*2).
  const bank = [0xe4];
  assert.deepEqual([bits2Get(bank, 0), bits2Get(bank, 1), bits2Get(bank, 2), bits2Get(bank, 3)], [3, 2, 1, 0]);
  const big = new Array(53).fill(0);
  bits2Set(big, 209, 2); // last listed id: byte 52, shift 4
  assert.equal(bits2Get(big, 209), 2);
  assert.equal(big[52], 0x20);
  bits2Set(big, 211, 3); // top slot of the 53B bank (never listed: bound 210)
  assert.equal(bits2Get(big, 211), 3);
  assert.equal(big.length, 53); // no growth past the native bank
});

test('gate reader: drawBg tests switch per cell, drawIcon dots switch==0', () => {
  // KeywordMenu_drawBg @0x6be3c: `ldrsh r0,[r8]` (id = table[global]) @0x6c054
  // then `bl getSwitchKeyword` @0x6c058; the value becomes drawIcon arg0.
  // KeywordMenu_drawIcon @0x6bb3c: `cmp r7,#0; bne 0x6bca0` — the 0 arm draws
  // the DM_FillRoundRectRGB dot (@0x6bbd4); `cmp r7,#2` @0x6bd64 adds the
  // overlay for state 2. Same test both contexts; in-game the LIST is
  // pre-filtered (init @0x6c564), out-of-game every cell is drawn.
  const swOf = (id, bank) => bits2Get(bank, id);
  const bank = new Array(53).fill(0);
  bits2Set(bank, 4, 0);
  bits2Set(bank, 5, 1);
  bits2Set(bank, 6, 2);
  assert.equal(swOf(4, bank), 0); // -> dot arm
  assert.equal(swOf(5, bank), 1); // -> art arm
  assert.equal(swOf(6, bank), 2); // -> art + overlay arm
});

test('writer contract: op99/op100 @0x44f98+@0x45118 guards (port helper matches)', () => {
  const bank = new Array(53).fill(0);
  bits2Set(bank, 7, 1);
  assert.equal(acquireKeywordSwitch(bank, 7, 1), false); // val==cur: no write
  assert.equal(acquireKeywordSwitch(bank, 7, 2), true); // 1->2 writes (+popup on op99)
  assert.equal(bits2Get(bank, 7), 2);
  assert.equal(acquireKeywordSwitch(bank, 7, 3), false); // cur>1: silent skip
  bits2Set(bank, 8, 0);
  assert.equal(acquireKeywordSwitch(bank, 8, 2), true); // 0->2 writes
});

test('enumerator order: getCountEnableKeywordType @0x4f634 tiers 1,2,3 ascending', () => {
  const content = { keywords: TABLE.keywords.filter((k) => k.category === 2) };
  const sw = new Map([[1, 2], [3, 1], [5, 3], [7, 1]]);
  const ids = keywordIdsByStateTier(content, 2, (id) => sw.get(id) ?? 0);
  const cat2 = content.keywords.map((k) => k.id);
  const want = [3, 7].filter((id) => cat2.includes(id))
    .concat([1].filter((id) => cat2.includes(id)))
    .concat([5].filter((id) => cat2.includes(id)));
  assert.deepEqual(ids, want); // state-1 asc, then state-2, then state-3; 0 excluded
  const full = keywordIdsByStateTier({ keywords: TABLE.keywords }, 0, () => 0);
  assert.deepEqual(full, []); // all-unknown lists nothing (never an empty-page wrap)
});

/* ================= layout words (IMMEDIATE vs DEVICE-DERIVED) ================= */

test('layout: 7x3 grid, 21/page; absolutes recompute from CX=120/CY=200', () => {
  const CX = 120; const CY = 200;
  const x0 = CX - 0x5f; // @0x6bfd0 sub
  assert.equal(x0, 25);
  assert.equal(x0 + 6 * 0x1b, CX + 0x43); // 6 pitches land on the row-break sentinel @0x6c008
  assert.equal(CX + 0x43, 187);
  // y0 = (CY+1) + (0 in-game | -12 out-of-game from [sp,#0x44]=0xFFF4)
  assert.equal((CY + 1 + 0xffff4) & 0xffff, CY - 11); // out-of-game 189 @0x6bf64..0x6bf83
  assert.equal(CY + 1, 201); // in-game
  // setMenu(_keyWordMenu, rows 3, cols 7, total) @0x6c5b8..0x6c5c8 + setPage(21) @0x6c5cc..0x6c5d8
  assert.equal(3 * 7, 21);
});

test('layout: chrome rects recompute from display halves (never baked)', () => {
  const CX = 120; const CY = 200;
  assert.deepEqual({ x: CX - 0x70, y: CY + 0x69, w: 0xe1, h: 0x27 }, // bottom panel @0x6bed0..0x6bee4
    { x: 8, y: 305, w: 225, h: 39 });
  assert.deepEqual({ x: CX - 0x6b, y: CY - 0x32 }, // percent @0x6c8d8..0x6c8dc
    { x: 13, y: 150 });
  assert.deepEqual({ x: CX + 0x69, y: CY + 7 }, // scrollbar @0x6c130..0x6c144
    { x: 225, y: 207 });
  assert.deepEqual([CX + 0x1a, CX + 0x3a, CX + 0x54], [146, 178, 204]); // tab x @0x6b3fc array
});

/* ================= GOT arithmetic + PC+8 slot checks ================= */

test('decode arithmetic: GOT base+offset == resolved slot for every cited ref', () => {
  const GOT = 0xa6900;
  assert.equal(GOT + 0x928, 0xa7228); // getSwitchKeyword -> _switchKeyword
  assert.equal(GOT + 0x85c, 0xa715c); // enumerators -> _enAbledKeywordIdx
  assert.equal(GOT + 0x1dc, 0xa6adc); // _bInGame
  assert.equal(GOT + 0xb80, 0xa7480); // _keyWordType
  assert.equal(GOT + 0x690, 0xa6f90); // _keyWordMenu
  assert.equal(GOT + 0x28c, 0xa6b8c); // _keyWordTab
  assert.equal(GOT + 0x934, 0xa7234); // _lcdG
});

test('jump tables: PC+8 applied, +4 slot is the DEFAULT', () => {
  // KeyProc @0x6cdfc: `add r3,r0,#0x10; cmp #0x48; addls pc,pc,r3,lsl#2` @0x6ce40.
  const keyProcPC = 0x6ce40 + 8; // = 0x6ce48 table base
  assert.equal(keyProcPC + (-16 + 16) * 4, 0x6ce48); // CANCEL arm (b 0x6cff0)
  assert.equal(keyProcPC + (-5 + 16) * 4, 0x6ce74); // OK arm (detail @0x6cf6c)
  assert.equal(keyProcPC - 4, 0x6ce44); // DEFAULT (ignore), not case 0
  // CollMain_select @0x8cc68: `cmp r0,#3; addls` @0x8cc70.
  assert.equal(0x8cc70 + 8 + 1 * 4, 0x8cc7c); // row1 -> KeywordMenu arm @0x8cca8
  assert.equal(0x8cc70 + 8 - 4, 0x8cc74); // DEFAULT
  // GameMenu_select @0x55c68: `cmp r4,#4; addls` @0x55c90.
  assert.equal(0x55c90 + 8 + 1 * 4, 0x55c9c); // tab1 -> KeywordMenu (b 0x6c94c @0x55ccc)
});

/* ================= menu entry + port gate ================= */

test('menu entry: native row1/tab1 open KeywordMenu; port routes row1 there', () => {
  // CollMain_select arms: row0 CharMenu @0x34064, row1 KeywordMenu @0x6c94c,
  // row2 EndingMenu @0x8c754, row3 MissionMenu @0x87998; titles Text(5,0xd+row).
  assert.equal(ROP3_COLLMAIN_ROUTES[1].leaf, 'KeywordMenu');
  assert.ok(ROP3_COLLMAIN_ROUTES[1].native.includes('0x8ccac'));
});

test('menu gate: rop3MenuEntryAllows fails closed, knows the keyword row', () => {
  assert.equal(rop3MenuEntryAllows(null), false);
  assert.equal(rop3MenuEntryAllows({ error: 'x', queue: [] }), false);
  const idle = { error: null, skipping: false, wait: null, queue: [] };
  assert.equal(rop3MenuEntryAllows(idle), true);
  assert.equal(rop3MenuEntryAllows(idle, { collectionOpen: true }), false);
  assert.equal(rop3MenuEntryAllows(idle, { miniMounted: true }), false);
  // LIST BUILD moved this pin forward: CollMain row1 opens KeywordMenu over
  // the hub (CollMain_select @0x8cc68 row1 arm @0x8cca8), so the gate takes
  // { keywordRow: true } past the collectionOpen refusal — every other
  // refusal unchanged. Move back means the list has no row behind it again.
  assert.equal(rop3MenuEntryAllows(idle, { collectionOpen: true, keywordRow: true }), true);
  assert.equal(rop3MenuEntryAllows(idle, { miniMounted: true, keywordRow: true }), false);
});
