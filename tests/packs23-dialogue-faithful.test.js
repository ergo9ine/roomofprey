/** Packs 2/3 dialogue+audio FAITHFULNESS vs the NATIVE (not vs the registry).
 *
 *  Every native word below was READ from the shipped guest binaries / record
 *  dumps (addresses are file offsets; VA == file offset for the first LOAD
 *  segment of both ELFs, verified from the program headers):
 *    P2  .analysis/rop2/native/assets/guest/libroomofprey2.arm32
 *    P3  .analysis/rop3/native/guest3.arm32
 *    CTT .analysis/rop{2,3}/analysis/records/{1097,1388}-*.bin (pinned copies
 *        in tests/fixtures/packs23-dialogue-faithful/ctt{2,3}.hex)
 *
 *  WHAT IS NEW HERE vs the committed suites (read, never edited):
 *  - tests/rop2-audio / rop3-audio / rop3-save-audio-twin / rop13-audio-parity
 *    assert the port's decision tables and re-derive the SERVED manifest table
 *    (port-side). They never read the guest binaries. The format-string bytes,
 *    bound/loop/sentinel instruction words and SFX-33 proof below are NEW.
 *  - tests/packs23-textaudit asserts served STRING bytes + no-loss paging at
 *    the port's live-derived width (lcdW-0x28 = 200 at 240). It never checks
 *    the width derivation, the per-op line budgets, or the live paint path
 *    against the native. Those are NEW here.
 *  - tests/packs23-*.test.js / mobile-parity* are untouched.
 *
 *  DIFF-1/2 (pack 2) assert the FIXED product values: a move back fails loudly.
 *  DIFF-3/4/5 (pack 3) assert the FIXED product values likewise (ladder widths,
 *  per-op budgets, wrapped markup-aware paint, one-tap-one-page): a DIFF is a
 *  live visual/audible defect, never an edit.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROPE2_COLOR, LINE_HEIGHT as P2_LH, DIALOGUE_WIDTH as P2_W, DIALOGUE_MAX_LINES as P2_ML,
  ROPE2_ASCII_ADVANCE as P2_AA, ROPE2_ASCII_EXTENT as P2_AE,
  ROPE2_KOREAN_ADVANCE as P2_KA, ROPE2_KOREAN_EXTENT as P2_KE,
  layoutRoP2Text, tokenizeRoP2, rop2StandardWrapWidth, ROP2_STANDARD_WRAP_SUB,
} from '../src/render/rop2/text.js';
import {
  ROPE3_COLOR, rope3ColorFromCtt, LINE_HEIGHT as P3_LH, DIALOGUE_WIDTH as P3_W,
  DIALOGUE_MAX_LINES as P3_ML, ROPE3_ASCII_ADVANCE as P3_AA, ROPE3_ASCII_EXTENT as P3_AE,
  ROPE3_KOREAN_ADVANCE as P3_KA, ROPE3_KOREAN_EXTENT as P3_KE,
  ROP3_WRAP_SUB, rop3Mode0WrapWidth, rop3Mode2WrapWidth, rop3Mode9aWrapWidth, rop3Mode4WrapWidth,
  rop3WrapWidthForDialogue, ROP3_DIALOGUE_LINES_PER_OP, rop3DialogueLinesPerPage,
  layoutRoP3Text, tokenizeRoP3,
} from '../src/render/rop3/text.js';
import {
  ROP2_DIALOGUE_LINES_PER_PAGE, ROP2_DIALOGUE_LINES_PER_OP, rop2DialogueLinesPerPage,
  rop2DialoguePageView, rop2DialogueAdvance,
} from '../src/game/rop2/boot.js';
import {
  rop3DialoguePageView, rop3DialogueAdvance, createRoP3Boot,
} from '../src/game/rop3/boot.js';
import { LOGICAL_WIDTH } from '../src/resources/maps.js';
import {
  BGM_RECORD_NAMES as P2_BGMN, SFX_RECORD_NAMES as P2_SFXN,
  BGM_TRACK_COUNT as P2_BGMC, SFX_TRACK_COUNT as P2_SFXC,
  BGM_OP as P2_BOP, SFX_OP as P2_SOP, BGM_RELEASE_OP as P2_ROP, BGM_SCENE_DEFAULT as P2_DEF,
} from '../src/game/rop2/audio.js';
import {
  BGM_RECORD_NAMES as P3_BGMN, SFX_RECORD_NAMES as P3_SFXN,
  BGM_TRACK_COUNT as P3_BGMC, SFX_TRACK_COUNT as P3_SFXC,
  BGM_OP as P3_BOP, SFX_OP as P3_SOP, BGM_RELEASE_OP as P3_ROP, BGM_SCENE_DEFAULT as P3_DEF,
} from '../src/ui/rop3/audio.js';
import { FUNCTION_WIDTHS_ROP2 } from '../src/game/rop2/opcode.js';
import { FUNCTION_WIDTHS_ROP3 } from '../src/game/rop3/opcode.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const P3BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));
const u32 = (buf, va) => buf.readUInt32LE(va);
const latin1 = (buf, va, n) => buf.subarray(va, va + n).toString('latin1');
const hexFile = (name) => fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'packs23-dialogue-faithful', name), 'utf8').trim().split(/\s+/).map((h) => Number.parseInt(h, 16));
function readRecord(pack, index) {
  const dir = path.join(ROOT, '.analysis', `rop${pack}`, 'analysis', 'records');
  const f = fs.readdirSync(dir).find((x) => x.startsWith(`${String(index).padStart(4, '0')}-`));
  return new Uint8Array(fs.readFileSync(path.join(dir, f)));
}

/* ================= PACK 2 native dialogue words ================= */

test('p2 native dialogue: initTextBox default budget 3, boxH const 54', () => {
  assert.equal(u32(P2BIN, 0x3a418), 0xe3a03003, 'mov r3,#3 @0x3a418 (maxLinePage default)');
  assert.equal(u32(P2BIN, 0x3a420), 0xe58430a8, 'str r3,[r4,#0xa8] @0x3a420');
  assert.equal(u32(P2BIN, 0x3a40c), 0xe3a03036, 'mov r3,#0x36 @0x3a40c (boxH const 54)');
});

test('p2 native dialogue: per-op line budgets 5 / 3 / 2 / computed', () => {
  assert.equal(u32(P2BIN, 0x3e4cc), 0xe3a02005, 'mov r2,#5 @0x3e4cc (op37/41 standard box)');
  assert.equal(u32(P2BIN, 0x3e4d0), 0xe58420a8, 'str r2,[r4,#0xa8] @0x3e4d0');
  assert.equal(u32(P2BIN, 0x3e58c), 0xe3a03003, 'mov r3,#3 @0x3e58c (op42 popup)');
  assert.equal(u32(P2BIN, 0x3e468), 0xe3a03002, 'mov r3,#2 @0x3e468 (op44 fullscreen-385)');
  assert.equal(u32(P2BIN, 0x3e48c), 0xe2433013, 'sub r3,r3,#0x13 @0x3e48c (op45: H-19)');
  assert.equal(u32(P2BIN, 0x3e4a8), 0xe2811007, 'add r1,r1,#7 @0x3e4a8 (op45: lineH+7)');
  assert.equal(u32(P2BIN, 0x3e4ac) >>> 24, 0xeb, 'bl __aeabi_idiv @0x3e4ac (op45 computed budget)');
});

test('p2 native dialogue: standard wrap is lcdW-0x28 (200 at 240), popup lcdW-0x32', () => {
  assert.equal(u32(P2BIN, 0x3c5f0), 0xe3530029, 'cmp r3,#0x29 @0x3c5f0 (op41 test)');
  assert.equal(u32(P2BIN, 0x3c5f4), 0x13530025, 'cmpne r3,#0x25 @0x3c5f4 (op37 test)');
  assert.equal(u32(P2BIN, 0x3c608), 0xe2422028, 'sub r2,r2,#0x28 @0x3c608 (standard wrap = lcdW-40)');
  assert.equal(u32(P2BIN, 0x3c678), 0xe2422032, 'sub r2,r2,#0x32 @0x3c678 (mode-4 wrap = lcdW-50)');
  assert.equal(u32(P2BIN, 0x61264), 0xe3a0000a, 'MenuFrame_getDscBoxTextXMargin = mov r0,#10 @0x61264');
  assert.equal(u32(P2BIN, 0x6125c), 0xe3a00009, 'MenuFrame_getDscTextYMargin = mov r0,#9 @0x6125c');
});

test('p2 native dialogue: line advance stride+5, ascii advance table+1, HF seeds', () => {
  assert.equal(u32(P2BIN, 0x55360), 0xe2822005, 'add r2,r2,#5 @0x55360 (line advance = stride+5)');
  assert.equal(u32(P2BIN, 0x55718), 0xe2833001, 'add r3,r3,#1 @0x55718 (ascii advance = table+1)');
  assert.equal(u32(P2BIN, 0x2e6dc), 0xe3a01005, 'mov r1,#5 @0x2e6dc (HF seed: ascii 5 -> advance 6)');
  assert.equal(u32(P2BIN, 0x2e6cc), 0xe3a0e00a, 'mov lr,#10 @0x2e6cc (HF stride 10 -> line height 15)');
  assert.equal(u32(P2BIN, 0x2e6c8), 0xe3a0c00b, 'mov ip,#11 @0x2e6c8 (HF rows 11)');
});

test('p2 native dialogue: page advance = cursor += page span, close at string end', () => {
  assert.equal(u32(P2BIN, 0x3d158), 0xe594c0a8, 'ldr ip,[r4,#0xa8] @0x3d158 (maxLinePage feeds the pager)');
  assert.equal(u32(P2BIN, 0x3d178), 0xe584008c, 'str r0,[r4,#0x8c] @0x3d178 (page byte span stored)');
  assert.equal(u32(P2BIN, 0x3d23c), 0xe5941088, 'ldr r1,[r4,#0x88] @0x3d23c (page span read)');
  assert.equal(u32(P2BIN, 0x3d248), 0xe0813003, 'add r3,r1,r3 @0x3d248 (cursor += span)');
  assert.equal(u32(P2BIN, 0x3d24c), 0xe1530002, 'cmp r3,r2 @0x3d24c (vs string end +0x84)');
  assert.equal(u32(P2BIN, 0x3d250), 0xaa00000c, 'bge close @0x3d250 (initTextBox only at the end)');
  assert.equal(u32(P2BIN, 0x3d258), 0xe5843080, 'str r3,[r4,#0x80] @0x3d258 (cursor advance)');
});

test('p2 native t/CTT: 33 bytes, 8 escapes, palette (record + fixture agree)', () => {
  const raw = readRecord(2, 1097);
  assert.equal(raw.length, 33);
  assert.equal(raw[0], 8);
  const fix = hexFile('ctt2.hex');
  assert.deepEqual([...raw], fix, 'record bytes == pinned fixture');
  const chars = [...raw.subarray(1, 9)].map((b) => String.fromCharCode(b));
  assert.deepEqual(chars, ['&', '|', '$', '{', '}', "'", '\\', '"']);
  const rgb = (at) => `#${[raw[at], raw[at + 1], raw[at + 2]].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
  const map = {};
  chars.forEach((ch, i) => { map[ch] = rgb(9 + 3 * i); });
  assert.deepEqual({ ...ROPE2_COLOR }, map, 'port palette == native record');
});

/* ================= PACK 3 native dialogue words (separate fingerprint) ================= */

test('p3 native dialogue: wrap ladder lcdW-0x14 / -0x28 / -0x3c / -0x32 (NOT a copy of p2)', () => {
  assert.equal(u32(P3BIN, 0x41cf0), 0xe2422014, 'sub r2,r2,#0x14 @0x41cf0 (mode-0 standard = lcdW-20 = 220)');
  assert.equal(u32(P3BIN, 0x41d0c), 0xe2422028, 'sub r2,r2,#0x28 @0x41d0c (ops 48/54/59 kind = lcdW-40 = 200)');
  assert.equal(u32(P3BIN, 0x41d80), 0xe242203c, 'sub r2,r2,#0x3c @0x41d80 (modes 9/a = lcdW-60 = 180)');
  assert.equal(u32(P3BIN, 0x41d98), 0xe2422032, 'sub r2,r2,#0x32 @0x41d98 (mode 4 = lcdW-50 = 190)');
  assert.equal(u32(P3BIN, 0x41cbc), 0xe3520036, 'cmp r2,#0x36 @0x41cbc (op54 test)');
  assert.equal(u32(P3BIN, 0x41cc0), 0x13520030, 'cmpne r2,#0x30 @0x41cc0 (op48 test)');
});

test('p3 native dialogue: line advance +5, HF seeds r1=7 / stride 10 / rows 11', () => {
  assert.equal(u32(P3BIN, 0x6810c), 0xe2833005, 'add r3,r3,#5 @0x6810c (line advance = stride+5)');
  assert.equal(u32(P3BIN, 0x84edc), 0xe3a01007, 'mov r1,#7 @0x84edc (HF seed 7, cf p2 seed 5: fingerprinted, not assumed)');
  assert.equal(u32(P3BIN, 0x84ecc), 0xe3a0e00a, 'mov lr,#10 @0x84ecc (Korean extent 10; the row pitch is HEIGHT_HAN 11 + 5 = 16 @0x6810c)');
  assert.equal(u32(P3BIN, 0x84ec8), 0xe3a0c00b, 'mov ip,#11 @0x84ec8 (rows 11)');
});

test('p3 native t/CTT: 25 bytes, 6 escapes, remapped palette (record + fixture agree)', () => {
  const raw = readRecord(3, 1388);
  assert.equal(raw.length, 25);
  assert.equal(raw[0], 6);
  const fix = hexFile('ctt3.hex');
  assert.deepEqual([...raw], fix, 'record bytes == pinned fixture');
  const map = rope3ColorFromCtt(raw);
  assert.deepEqual({ ...ROPE3_COLOR }, { ...map }, 'port palette == native record');
  assert.equal(map['&'], '#c7c1b8');
  assert.equal(map['|'], '#ab5636');
});

/* ================= native audio words (both packs, own namespaces) ================= */

test('native audio filenames: snd/S_BG_%02d + snd/S_EFF_%02d in BOTH guests (no underscore)', () => {
  assert.equal(latin1(P2BIN, 0x86670, 17), 'snd/S_BG_%02d.ogg', 'p2 BGM fmt @0x86670');
  assert.equal(latin1(P2BIN, 0x86648, 18), 'snd/S_EFF_%02d.ogg', 'p2 SFX fmt @0x86648');
  assert.equal(latin1(P3BIN, 0xa08f8, 17), 'snd/S_BG_%02d.ogg', 'p3 BGM fmt @0xa08f8');
  assert.equal(latin1(P3BIN, 0xa08d0, 18), 'snd/S_EFF_%02d.ogg', 'p3 SFX fmt @0xa08d0');
  assert.deepEqual([...P2_BGMN], Array.from({ length: 16 }, (_, i) => `snd/S_BG_${String(i).padStart(2, '0')}.ogg`));
  assert.deepEqual([...P3_BGMN], Array.from({ length: 16 }, (_, i) => `snd/S_BG_${String(i).padStart(2, '0')}.ogg`));
  assert.equal(P2_SFXN.length, 28);
  assert.equal(P3_SFXN.length, 33);
});

test('p2 native audio: scene-default 100, BGM loop 1, bounds 16/28, SFX loop 0', () => {
  assert.equal(u32(P2BIN, 0x3aa58), 0xe3500064, 'cmp r0,#0x64 @0x3aa58 (100 -> scene default)');
  assert.equal(u32(P2BIN, 0x3aabc), 0xe3a00001, 'mov r0,#1 @0x3aabc (BGM always loops)');
  assert.equal(u32(P2BIN, 0x717dc), 0xe355000f, 'cmp r5,#0xf @0x717dc (BGM 0..15)');
  assert.equal(u32(P2BIN, 0x716e8), 0xe358001c, 'cmp r8,#0x1c @0x716e8 (SFX 28 entries)');
  assert.equal(u32(P2BIN, 0x3b0f8), 0xe3a01000, 'mov r1,#0 @0x3b0f8 (SFX never loops)');
  assert.equal(P2_BOP, 0x42);
  assert.equal(P2_SOP, 0x43);
  assert.equal(P2_ROP, 0x18);
  assert.equal(P2_DEF, 100);
  assert.equal(FUNCTION_WIDTHS_ROP2[0x42], 1);
  assert.equal(FUNCTION_WIDTHS_ROP2[0x43], 1);
  assert.equal(FUNCTION_WIDTHS_ROP2[0x18], 0);
  assert.equal(P2_BGMC, 16);
  assert.equal(P2_SFXC, 28);
});

test('p3 native audio: scene-default 100, BGM loop 1, bounds 16/33, SFX loop 0', () => {
  assert.equal(u32(P3BIN, 0x45170), 0xe3500064, 'cmp r0,#0x64 @0x45170 (100 -> scene default)');
  assert.equal(u32(P3BIN, 0x4519c), 0xe3a00001, 'mov r0,#1 @0x4519c (BGM always loops)');
  assert.equal(u32(P3BIN, 0x8a728), 0xe355000f, 'cmp r5,#0xf @0x8a728 (BGM 0..15)');
  assert.equal(u32(P3BIN, 0x8a4a0), 0xe3500020, 'cmp r0,#0x20 @0x8a4a0 (SFX ids 0..32, bxgt rejects above)');
  assert.equal(u32(P3BIN, 0x45c10), 0xe1d600de, 'ldrsb r0,[r6,#0xe] @0x45c10 (op91 signed id)');
  assert.equal(u32(P3BIN, 0x45c34), 0xe1d600de, 'ldrsb r0,[r6,#0xe] @0x45c34 (op92 signed id)');
  assert.equal(u32(P3BIN, 0x45c38), 0xe3a01000, 'mov r1,#0 @0x45c38 (SFX never loops)');
  assert.equal(P3_BOP, 91);
  assert.equal(P3_SOP, 92);
  assert.equal(P3_ROP, 28);
  assert.equal(P3_DEF, 100);
  assert.equal(FUNCTION_WIDTHS_ROP3[91], 1);
  assert.equal(FUNCTION_WIDTHS_ROP3[92], 1);
  assert.equal(FUNCTION_WIDTHS_ROP3[28], 0);
  assert.equal(P3_BGMC, 16);
  assert.equal(P3_SFXC, 33);
});

/* ================= port agreements (numbers match) ================= */

test('port agreements: line heights (p2 16 / p3 16), default budget 3, metrics, op widths', () => {
  assert.equal(P2_LH, 16, 'pack 2 HF advance is HEIGHT_HAN+5 = 16 (GOT[0x6e0] @0x55348-0x55364; .analysis/rop2/sweep-dialogue-select.md F2) — 15 was the RoP1 value');
  assert.equal(P3_LH, 16, 'pack 3 HF advance = HEIGHT_HAN+5 = 16 (@0x6810c / @0x66524; HEIGHT_HAN 11 @0x84ec8) — 15 was the RoP1 value');
  assert.equal(P2_ML, 3);
  assert.equal(P3_ML, 3);
  assert.equal(ROP2_DIALOGUE_LINES_PER_PAGE, 3, 'host page budget is the native initTextBox default');
  assert.equal(P2_AA, 6);
  assert.equal(P2_AE, 5);
  assert.equal(P2_KA, 11);
  assert.equal(P2_KE, 10);
  assert.equal(P3_AA, 7);
  assert.equal(P3_AE, 6);
  assert.equal(P3_KA, 11);
  assert.equal(P3_KE, 10);
});

/* ================= DIFFs 1-5 FIXED (product carries the native numbers) ================= */

test('DIFF-1 p2 wrap FIXED: port derives lcdW-0x28 live, matching native @0x3c608', () => {
  assert.equal(ROP2_STANDARD_WRAP_SUB, 0x28, 'native immediate sub r2,r2,#0x28 @0x3c608');
  assert.equal(rop2StandardWrapWidth(240), 200, 'derivation evaluated at the 240-wide LCD');
  assert.equal(rop2StandardWrapWidth(), rop2StandardWrapWidth(LOGICAL_WIDTH), 'default reads the live device width, never a baked 240');
  assert.equal(P2_W, rop2StandardWrapWidth(), 'port width follows the derivation');
  assert.equal(P2_W, 200, 'value at the shipped display');
  assert.notEqual(P2_W, 218, 'moving P2_W back to the old baked 218 reopens the defect: player lines break at different words than the native box');
});

test('DIFF-2 p2 op37/41 budget FIXED: resolver carries native 5, other arms untouched', () => {
  assert.deepEqual({ ...ROP2_DIALOGUE_LINES_PER_OP }, { 37: 5, 41: 5, 42: 3, 44: 2 }, 'per-op table keeps separate arms (never one collapsed number)');
  assert.equal(rop2DialogueLinesPerPage(37), 5, 'mov r2,#5 @0x3e4cc');
  assert.equal(rop2DialogueLinesPerPage(41), 5, 'op41 shares the @0x3e4b8 standard arm');
  assert.equal(rop2DialogueLinesPerPage(42), 3, 'mov r3,#3 @0x3e58c');
  assert.equal(rop2DialogueLinesPerPage(44), 2, 'mov r3,#2 @0x3e468');
  /* Move-back-means: pinning 22 re-feeds the RoP1 15px pitch into the op45
   * divisor — HEIGHT_HAN+5 = 16 (@0x2e6cc mov ip,#0xb → HF row advance
   * @0x55360, sweep-dialogue-select F2) gives stride 11, divisor 18, and the
   * native 21 @400 / 25 @480 (F9/D6: the CALLER moved with the pitch). */
  assert.equal(rop2DialogueLinesPerPage(45), 21, 'op45 (400-19)/((16-5)+7): H-19 @0x3e48c, stride+7 @0x3e4a8, idiv @0x3e4ac at the 16px RoP2 pitch');
  assert.equal(rop2DialogueLinesPerPage(45, { lcdH: 480 }), 25, '320x480 device: (480-19)/18 = 25 — the budget reads the LIVE height');
  assert.equal(rop2DialogueLinesPerPage(), 3, 'unknown op inherits the initTextBox default');
  assert.equal(ROP2_DIALOGUE_LINES_PER_PAGE, 3, 'mov r3,#3 @0x3a418: named default untouched');
  // A 4-line standard-box string pages once at the op37 budget, twice at default.
  const s = `${'가'.repeat(18)};${'나'.repeat(18)};${'다'.repeat(18)};${'라'.repeat(18)}`;
  assert.equal(layoutRoP2Text(s, { width: P2_W, maxLines: 999 }).pages[0].lines.length, 4, 'synthetic string is exactly 4 native lines at the live width');
  assert.equal(rop2DialoguePageView(s, 0, { op: 37 }).pageCount, 1, 'op37 budget 5 serves it in one page');
  assert.equal(rop2DialoguePageView(s, 0).pageCount, 2, 'default budget 3 still turns the page (untouched path)');
  assert.notEqual(rop2DialogueLinesPerPage(37), 3, 'collapsing op37/41 back to a single 3 reopens the defect: extra OK taps on 4-and-5-line boxes');
});

test('DIFF-3/4 p3 wraps FIXED: four-arm ladder derived live, never one number', () => {
  assert.deepEqual({ ...ROP3_WRAP_SUB }, { mode0: 0x14, mode2: 0x28, mode9a: 0x3c, mode4: 0x32 }, 'native immediates sub #0x14 @0x41cf0 / #0x28 @0x41d0c / #0x3c @0x41d80 / #0x32 @0x41d98');
  assert.equal(rop3Mode0WrapWidth(240), 220, 'mode-0 standard arm at the 240-wide LCD');
  assert.equal(rop3Mode2WrapWidth(240), 200, 'ops 48/54/59 arm at the 240-wide LCD');
  assert.equal(rop3Mode9aWrapWidth(240), 180, 'modes 9/a arm at the 240-wide LCD');
  assert.equal(rop3Mode4WrapWidth(240), 190, 'mode-4 arm at the 240-wide LCD');
  assert.equal(rop3Mode0WrapWidth(), rop3Mode0WrapWidth(LOGICAL_WIDTH), 'default reads the live device width, never a baked 240');
  assert.equal(P3_W, rop3Mode0WrapWidth(), 'port default width follows the mode-0 derivation');
  assert.equal(P3_W, 220, 'value at the shipped display');
  assert.notEqual(P3_W, 218, 'moving P3_W back to the old baked 218 reopens the defect: every arm wraps at the wrong width');
  // Resolver keeps native branch order: mode-4 first, then the 48/54 opcode arm, then modes 9/a, else mode-0.
  assert.equal(rop3WrapWidthForDialogue({ mode: 4, opcode: 57 }, 240), 190, 'mode-4 wins over the opcode');
  assert.equal(rop3WrapWidthForDialogue({ mode: 2, opcode: 48 }, 240), 200, 'cmp #0x36/#0x30 @0x41cbc/@0x41cc0 arm');
  assert.equal(rop3WrapWidthForDialogue({ mode: 2, opcode: 54 }, 240), 200, 'op54 shares the 200 arm');
  assert.equal(rop3WrapWidthForDialogue({ mode: 0, opcode: 56 }, 240), 220, 'dominant op56 (mode 0) takes the default arm');
  assert.equal(rop3WrapWidthForDialogue({ mode: 9 }, 240), 180, 'mode 9 takes the 180 arm');
  assert.equal(rop3WrapWidthForDialogue({ mode: 10 }, 240), 180, 'mode 0xa takes the 180 arm');
  // Per-op page budgets kept as separate arms (never one collapsed number).
  assert.deepEqual({ ...ROP3_DIALOGUE_LINES_PER_OP }, { 48: 5, 54: 5, 59: 5, 55: 3 }, 'interp[0xb8] arms per opcodes.md');
  assert.equal(rop3DialogueLinesPerPage(48), 5, 'ops 48/54/59 five-line box');
  assert.equal(rop3DialogueLinesPerPage(54), 5, 'op54 five-line box');
  assert.equal(rop3DialogueLinesPerPage(59), 5, 'op59 prep five-line box');
  assert.equal(rop3DialogueLinesPerPage(55), 3, 'op55 gameover text three lines');
  assert.equal(rop3DialogueLinesPerPage(60), 21, 'op60 (400-19)/((16-5)+7) = 381/18 fullscreen');
  assert.equal(rop3DialogueLinesPerPage(), 3, 'unknown op inherits the port default');
});

test('DIFF-5 p3 live dialogue path FIXED: wrapped markup-aware paint, one tap turns one page', () => {
  const bootSrc = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop3', 'boot.js'), 'utf8');
  assert.ok(!bootSrc.includes('let x = 16;'), 'invented paint origin x=16 is gone');
  assert.ok(!bootSrc.includes('const y = 340;'), 'invented paint origin y=340 is gone');
  assert.ok(bootSrc.includes('layoutRoP3Text'), 'paint path wraps/pages through the committed layout engine');
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.ok(appSrc.includes('rop3AdvanceDialogueTap'), 'rop3 OK tap goes through the host page-turn gate');
  // EventMgr_keyPressedInTextBox @0x48c94: a revealed non-last page stores
  // page+1 at [em+0xd4] and does not tail-call initTextBox @0x48c84.
  // Touch DOWN only latches (MainFrame_setTouchPoint @0x6e0f4, bxgt while
  // pending X>0). EventMgr_Proc @0x49924 delivers one -5 next Process via
  // EventMgr_checkTouchPoint @0x49878 (mvn r0,#4 @0x49900).
  assert.ok(
    appSrc.includes("return step === 'page' ? 'advance-page' : step === 'close' ? 'advance' : `advance:${step}`;"),
    'a non-last OK returns advance-page; only the last page returns advance (close)',
  );
  assert.ok(appSrc.includes('rop3DialoguePaging.pageIndex += 1'), 'that page step advances the host page cursor by one');
  assert.ok(appSrc.includes("verdict = 'dialogue:latched';"), 'a dialogue touch latches the point; the -5 page turn is the next Process frame');
  // Markup renders as markup: escapes/newlines/pauses never surface as glyph items.
  const laid = layoutRoP3Text('A&BC;D`E{|}$\\F', { width: P3_W, maxLines: 999 });
  const glyphs = laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items.map((it) => it.char)).join('');
  assert.equal(glyphs, 'ABCDEF', 'colour escapes, ; and backtick are consumed, never drawn as glyphs');
  const colors = {};
  for (const p of laid.pages) for (const l of p.lines) for (const it of l.items) colors[it.char] = it.color;
  assert.equal(colors.B, '#c7c1b8', 't/CTT & palette colour lands on the glyph after the escape');
  assert.equal(colors.F, '#3b352c', 't/CTT \\ palette colour lands on the glyph after the escape chain');
  // Paging loses nothing: a multi-page string walks page-by-page to close-only-at-last.
  const s = `${'가'.repeat(20)};${'나'.repeat(20)};${'다'.repeat(20)};${'라'.repeat(20)}`;
  const whole = layoutRoP3Text(s, { width: P3_W, maxLines: 999 });
  assert.ok(whole.pages[0].lines.length > 3, 'synthetic string spans several pages at the live width');
  const glyphOf = (t) => [...t].filter((ch) => ch !== ';' && ch !== ' ' && ch !== '`').join('');
  const expected = glyphOf(s);
  let view = rop3DialoguePageView(s, 0, { mode: 0, opcode: 56 });
  assert.ok(view.pageCount > 1);
  let seen = '';
  for (let i = 0; i < view.pageCount; i += 1) {
    view = rop3DialoguePageView(s, i, { mode: 0, opcode: 56 });
    assert.equal(rop3DialogueAdvance(view), i < view.pageCount - 1 ? 'page' : 'close', `page ${i}: turn until the last, close only there`);
    for (const l of view.page.lines) for (const it of l.items) seen += it.char;
  }
  assert.equal(seen, expected, 'page walk reproduces the string exactly once (tail intact)');
  assert.notEqual(rop3DialogueAdvance(rop3DialoguePageView(s, 0, { mode: 0, opcode: 56 })), 'close', 'a first-page tap no longer dismisses the whole string');
});

/* ================= p2 paging-fix regression hold (no-loss page walk) ================= */

test('p2 paging fix holds: multi-page string pages to close-only-at-last, nothing lost', () => {
  const s = '가'.repeat(19) + ';' + '나'.repeat(19) + ';' + '다'.repeat(19) + ';' + '라'.repeat(19);
  const whole = layoutRoP2Text(s, { width: P2_W, maxLines: 999 });
  assert.ok(whole.pages[0].lines.length > 3, 'synthetic string spans several pages');
  const glyphs = (t) => [...t].filter((ch) => ch !== ';' && ch !== ' ');
  const expected = glyphs(s).join('');
  let view = rop2DialoguePageView(s, 0);
  assert.ok(view.pageCount > 1);
  let seen = '';
  for (let i = 0; i < view.pageCount; i += 1) {
    view = rop2DialoguePageView(s, i);
    assert.equal(rop2DialogueAdvance(view), i < view.pageCount - 1 ? 'page' : 'close', `page ${i}: turn until the last, close only there`);
    for (const l of view.page.lines) for (const it of l.items) seen += it.char;
  }
  assert.equal(seen, expected, 'page walk reproduces the string exactly once (tail intact)');
  assert.deepEqual(tokenizeRoP2('a;`&').map((t) => t.type), ['glyph', 'newline', 'pause', 'color'], 'tokenizer: glyph/newline/pause/color');
});

/* ================= P3-C46: op59 automatic text ================= */

test('P3-C46 native: op59 installs a live auto textbox that only initTextBox retires', () => {
  const W = (va) => u32(P3BIN, va) >>> 0;
  for (const [va, word, why] of [
    [0x4ad70, 0xea00008b, 'slot 58 -> b 0x4afa4'], [0x4ad74, 0xea00007c, 'slot 59 -> b 0x4af6c'],
    [0x4af80, 0xe3a03001, 'mov r3,#1'], [0x4af84, 0xe5c630bc, 'strb r3,[r6,#0xbc] (auto := 1)'],
    [0x4af90, 0xebffdb36, 'bl EventMgr_setTextBox(b0, 2)'], [0x4af94, 0xe3a03005, 'mov r3,#5'],
    [0x4af98, 0xe58630b8, 'str r3,[r6,#0xb8] (5 lines)'], [0x4af9c, 0xebfff4a6, 'bl EventMgr_setCurLineLength'],
    [0x4afa0, 0xeaffffa7, 'b 0x4ae44 (skip epilogue)'],
    [0x41c9c, 0xe1c478b6, 'setTextBox strh r7,[r4,#0x86] (text id)'], [0x41cc8, 0xe5d420bc, 'ldrb r2,[r4,#0xbc]'],
    [0x41d0c, 0xe2422028, 'sub r2,r2,#0x28 (auto width lcdW-0x28)'],
    [0x482c8, 0xe5d330bc, 'setCurLineLength ldrb [em+0xbc]'], [0x482d8, 0xe593209c, 'ldr r2,[r3,#0x9c]'],
    [0x482dc, 0xe5832098, 'str r2,[r3,#0x98] (whole page revealed)'],
    [0x417a4, 0xe1d208b6, 'isTalkState ldrh [em+0x86]'], [0x417a8, 0xe2200902, 'eor #0x8000'], [0x417ac, 0xe1a007a0, 'lsr #15'],
    [0x4c024, 0xebffffaa, 'Render bl EventMgr_tickEvent'], [0x4c034, 0xe5d63017, 'ldrb r3,[r6,#0x17] (skip byte)'],
    [0x4c03c, 0x1a000081, 'bne 0x4c248 (no draw while skipping)'], [0x4c15c, 0xebffd58c, 'bl EventMgr_isTalkState'],
    [0x4c164, 0x1a000046, 'bne 0x4c284'], [0x4c284, 0xebfff17a, 'bl EventMgr_drawText'],
    [0x4afa8, 0xe3a05000, 'op58 mov r5,#0'], [0x4afac, 0xe5c350bc, 'strb r5,[r3,#0xbc] (auto := 0)'],
    [0x4afb0, 0xebfff6f5, 'bl EventMgr_initTextBox'], [0x4afb4, 0xeaffffa6, 'b 0x4ae54 (hard yield)'],
    [0x48bb4, 0xe1c478b6, 'initTextBox strh r7(-1),[r4,#0x86]'],
    [0x4891c, 0xe3520001, 'drawText cmp mode,#1'], [0x48920, 0xc3a02000, 'movgt r2,#0 (mode 2: no sheet)'], [0x48924, 0xd3a02001, 'movle r2,#1'],
  ]) assert.equal(W(va), word >>> 0, `@0x${va.toString(16)}: ${why}`);
});

test('P3-C46 live: the opening op59 quote paints on every event frame until op58 (isTalkState gate, never under skip)', async () => {
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, fill() {}, stroke() {}, rect() {}, roundRect() {}, strokeRect() {}, clearRect() {},
    fillRect() {}, putImageData() {}, drawImage() {},
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  };
  const renderer = { ctx, async loadImage(src) { return { __src: String(src), width: 16, height: 16 }; } };
  const fetchJson = async (name) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', name), 'utf8'));
  const boot = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/' });
  const s = boot.session;
  s.enterMap(0); // scene 0 F0: op59[1] @62, op80 @64, op13[20] @73, op80 @75, op58 @84
  for (let i = 0; i < 400 && !s.autoText; i += 1) { if (s.wait === 'dialogue') s.advanceDialogue(); else s.tick(); }
  assert.deepEqual(s.snapshot().autoText, { textId: 1, rawText: '괴물과 싸우는 사람은', mode: 2, opcode: 59 });
  assert.deepEqual([s.game.textAuto, s.game.textLines, s.game.latchedOpcode, s.wait, s.dialogue], [1, 5, 59, 'yield', null],
    'no dialogue wait: the box lives under the op59 skip-epilogue yield');
  let r = await boot.renderRoom({ animate: true, closeUp: true });
  const v = r.autoText;
  // mode-2 arm @0x48958: boxY = CY - (((n-1)*5 + n*11) >> 1), n = 1 -> 195; pen (CX, boxY+5);
  // flag (mode <= 1) = 0 -> no sheet / marker; the whole page on op59's own frame (@0x482dc)
  assert.deepEqual([v.drawn, v.origin, v.arms.boxY, v.arms.align, v.backdrop, v.marker, v.revealed, v.revealComplete],
    [11, { x: 120, y: 200 }, 195, 'center', null, null, 20, true]);
  s.skipping = true;
  r = await boot.renderRoom({ animate: true });
  assert.equal(r.autoText, null, 'Render draws nothing while the skip byte holds (@0x4c034/@0x4c03c)');
  s.skipping = false;
  r = await boot.renderRoom({ animate: true, eventTop: false });
  assert.equal(r.autoText, null, 'a caller that paints its own text owns the text layer');
  const waits = [];
  while (s.autoText && waits.length < 200) {
    waits.push(s.wait);
    s.tick();
    r = await boot.renderRoom({ animate: true });
    if (s.autoText) assert.equal(r.autoText.drawn, 11, `frame ${waits.length}: the box is drawn under ${s.wait}`);
  }
  assert.equal(waits.includes('dialogue'), false);
  assert.equal(waits.filter((w) => w === 'delay').length, 20, 'op13[20] @73 ([em+4] = 20 frames, tickMovie @0x4a08c)');
  assert.ok(waits.includes('screenFx'), 'the op80 tone waits own frames too');
  assert.deepEqual([s.game.latchedOpcode, s.game.textAuto, r.autoText], [58, 0, null], 'op58 initTextBox retired it');
});
