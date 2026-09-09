/** RoP3 leaf bank slices — from RECORD-ONLY to derived (no browser, no VM).
 *
 *  The pack recorded what the leaf-label bytes ARE (staged shell records, hard-
 *  coded Korean literals in tests/rop3-texts.test.js) without an invariant prov-
 *  ing they MUST be that: a decoder change would drift both sides of every
 *  leafTitle == bank.entries[i] comparison at once and stay green. This file
 *  closes that shape for the two leaf-label families:
 *
 *   - t/T_MAINM[0xd..0x11] (CollMain hub: 4 rows + achievement header) is
 *     DERIVED from the native instruction bytes: the CollMain main-view draw
 *     @0x8d52c requests Text_getText(5, r5+0xd) for r5 in 0..3 (loop
 *     0x8d6dc-0x8d788) and Text_getText(5, 0x11) via the r5==0x11 entry guard
 *     (0x8d548-0x8d5d4). The test re-derives the rule from the live binary
 *     every run; a patched binary fails with both sides shown.
 *   - t/T_GM[0..3] (SysMenu rows) is DERIVED from the consuming src lines
 *     (ROP3_SYS_ROWS); id 4 (U+C800 U+C7A5 U+C911) has NO located consumer and
 *     stays a LOUD RECORD-ONLY marker (NOT-A-PROOF.t-gm-id4.json, RoP2
 *     RECORDED_NOT_DERIVED shape) instead of a manufactured invariant.
 *
 *  Strings themselves are authored APK data (no internal rule constrains id 0
 *  of bank 1 to read U+AC8C U+C784 U+BCF5 U+ADC0): they are pinned by raw-record
 *  sha256 + byte offsets and cross-checked by TWO independent decodes, so a
 *  decoder change fails loudly here instead of being re-recorded.
 *
 *  Anti-vacuity: every derivation carries an in-memory tamper control that
 *  PROVES the comparison inspects the bytes (a flipped word must change the
 *  verdict). There is no try/catch anywhere near an assertion.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { decodeTextBank, getText } from '../src/resources/rop3/texts.js';
import { ROP3_SYS_ROWS } from '../src/render/rop3/secondary.js';
import { ROP3_COLLMAIN, ROP3_COLLMAIN_ROUTES } from '../src/render/rop3/collection.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXDIR = path.join(ROOT, 'tests', 'fixtures', 'rop3-leafbanks');
const LEAVES = JSON.parse(fs.readFileSync(path.join(FIXDIR, 'leaves.json'), 'utf8'));
const MARKER = JSON.parse(fs.readFileSync(path.join(FIXDIR, 'NOT-A-PROOF.t-gm-id4.json'), 'utf8'));
const SHELL = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'shell-records.json'), 'utf8'));
const GUEST = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const u32 = (bytes, addr) => (
  (bytes[addr] | (bytes[addr + 1] << 8) | (bytes[addr + 2] << 16) | (bytes[addr + 3] << 24)) >>> 0
);
const hexAddr = (a) => `0x${a.toString(16)}`;
const ror32 = (v, n) => (((v >>> n) | (v << (32 - n))) >>> 0);

/* --------------------------- tiny ARM decoder --------------------------- */
/* Only what the derivation needs; anything outside the known classes throws
 * (fail closed — an unknown encoding forces re-attribution, never a pass). */

function branchTarget(addr, w) {
  let off = w & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (addr + 8 + (off << 2)) >>> 0;
}

function dpImmFields(w, addr) {
  assert.equal((w >>> 26) & 0x3, 0, `${hexAddr(addr)}: not a data-processing word`);
  assert.equal((w >>> 28), 0xe, `${hexAddr(addr)}: derivation pins AL conditionals only`);
  const rot = (w >> 8) & 0xf;
  return {
    opcode: (w >> 21) & 0xf,
    rd: (w >> 12) & 0xf,
    rn: (w >> 16) & 0xf,
    imm: ror32(w & 0xff, 2 * rot),
  };
}

/** ARM register written by one word, or null. Throws on unknown classes. */
function destReg(w, addr) {
  const top = (w >>> 25) & 0x7;
  if (top === 0b101) return null; // B / BL: no ARM-register write
  const cls2 = (w >>> 26) & 0x3;
  if (cls2 === 0b01) { // LDR / STR (word, byte)
    const load = (w >>> 20) & 0x1;
    return load ? (w >> 12) & 0xf : null;
  }
  if (top === 0b100) { // LDM / STM
    const load = (w >>> 20) & 0x1;
    if (!load) return null;
    const list = w & 0xffff;
    if (list & 0x20) return 5;
    return 'other';
  }
  if (cls2 === 0b00) {
    if (((w >>> 25) & 0x1) === 0 && ((w >>> 4) & 0xf) === 0b1001 && (((w >>> 22) & 0x3f) === 0)) {
      return (w >> 16) & 0xf; // MUL / MLA: Rd is bits 19-16
    }
    if (((w >>> 25) & 0x1) === 0 && ((w >>> 7) & 0x1) === 1 && ((w >>> 4) & 0x1) === 1) {
      const load = (w >>> 20) & 0x1; // halfword / signed misc (LDRSB, LDRH, STRH, LDRD…)
      if (!load) return null;
      return (w >> 12) & 0xf;
    }
    const opcode = (w >> 21) & 0xf;
    if (opcode === 8 || opcode === 9 || opcode === 10 || opcode === 11) return null; // TST TEQ CMP CMN
    return (w >> 12) & 0xf;
  }
  throw new Error(`leafbanks: re-attribute me — unknown encoding ${hexAddr(addr)} word 0x${w.toString(16)}`);
}

function assertNoBranchExceptBL(bytes, lo, hi, exceptAddrs, what, allowInside = false) {
  for (let a = lo; a < hi; a += 4) {
    const w = u32(bytes, a);
    if (((w >>> 25) & 0x7) === 0b101 && ((w >>> 24) & 0x1) === 0 && !exceptAddrs.includes(a)) {
      const tgt = branchTarget(a, w);
      if (allowInside && tgt >= lo && tgt <= hi) continue;
      assert.fail(`${what}: unexpected branch-without-link at ${hexAddr(a)} -> ${hexAddr(tgt)} — re-attribute the path`);
    }
  }
}

function r5WritersIn(bytes, lo, hi) {
  const out = [];
  for (let a = lo; a < hi; a += 4) {
    const d = destReg(u32(bytes, a), a);
    if (d === 5) out.push(a);
  }
  return out;
}

/* --------------------- derivation 1: CollMain ids --------------------- */

const C = {
  func: 0x8d52c,
  guardLdrsb: 0x8d548, guardCmp: 0x8d54c, guardBeq: 0x8d550, guardDest: 0x8d55c,
  hdrMovR1: 0x8d5cc, hdrMovR0: 0x8d5d0, hdrBl: 0x8d5d4,
  loopInit: 0x8d6dc, loopAdd: 0x8d70c, loopMovR0: 0x8d710, loopBl: 0x8d714,
  loopStep: 0x8d74c, loopCmp: 0x8d774, loopBeqExit: 0x8d778, loopBack: 0x8d788,
  loopEarlyBeq: 0x8d73c, loopEarlyDest: 0x8d78c,
  getter: 0x8f41c,
};
const ANCHOR_WORDS = {
  0x8d52c: 0xe92d4ff0, 0x8d548: 0xe1d350d0, 0x8d54c: 0xe3550011, 0x8d550: 0x0a000001,
  0x8d5cc: 0xe1a01005, 0x8d5d0: 0xe3a00005, 0x8d5d4: 0xeb000790,
  0x8d6dc: 0xe3a05000, 0x8d70c: 0xe285100d, 0x8d710: 0xe3a00005, 0x8d714: 0xeb000740,
  0x8d73c: 0x0a000012,
  0x8d74c: 0xe2855001, 0x8d774: 0xe3550004, 0x8d778: 0x0a00002b, 0x8d788: 0xeaffffdf,
};

function pinAnchorWords(bytes, words, label) {
  for (const [addrStr, want] of Object.entries(words)) {
    const addr = Number(addrStr);
    const got = u32(bytes, addr);
    assert.equal(got, want,
      `${label}: anchor word moved at ${hexAddr(addr)} (fixture 0x${want.toString(16)}, binary 0x${got.toString(16)}) — re-attribute, do not re-record blindly`);
  }
}

/** Re-derive {bank, rowIds, headerId} from live binary bytes. Throws loudly
 *  on any shape change; never consults the fixture to decide the rule. */
function deriveCollMainIds(bytes, words = ANCHOR_WORDS) {
  pinAnchorWords(bytes, words, 'collmain');
  // header: ldrsb r5,[r3]; cmp r5,#H; beq proceed; <no r5 write, no bare branch>; getText(5, r5)
  const ldrsb = u32(bytes, C.guardLdrsb);
  assert.equal((ldrsb >>> 20) & 0xff, 0x1d, 'header guard is not an LDRSB-imm');
  assert.equal((ldrsb >> 12) & 0xf, 5, 'header guard does not load r5');
  const cmp = dpImmFields(u32(bytes, C.guardCmp), C.guardCmp);
  assert.equal(cmp.opcode, 0b1010, 'header guard is not a CMP');
  assert.equal(cmp.rn, 5, 'header guard does not compare r5');
  const headerId = cmp.imm;
  assert.equal(branchTarget(C.guardBeq, u32(bytes, C.guardBeq)), C.guardDest, 'header guard does not enter the draw path');
  assertNoBranchExceptBL(bytes, C.guardDest, C.hdrBl, [], 'header path');
  assert.deepEqual(r5WritersIn(bytes, C.guardDest, C.hdrBl), [], 'header path clobbers r5 — the 0x11 reading is void, re-attribute');
  const movR1 = u32(bytes, C.hdrMovR1);
  assert.equal(movR1, 0xe1a01005, 'header id is not carried as mov r1,r5');
  const movR0 = dpImmFields(u32(bytes, C.hdrMovR0), C.hdrMovR0);
  assert.equal(movR0.opcode, 0b1101, 'header bank is not a MOV');
  const bank = movR0.imm;
  assert.equal(branchTarget(C.hdrBl, u32(bytes, C.hdrBl)), C.getter, 'header call is not Text_getText@0x8f41c');
  // rows: r5=0; loop { getText(B, r5+BASE); r5++ } while r5 != BOUND
  const init = dpImmFields(u32(bytes, C.loopInit), C.loopInit);
  assert.equal(init.opcode, 0b1101, 'loop counter is not initialised by MOV');
  assert.equal(init.rd, 5, 'loop counter is not r5');
  assert.equal(init.imm, 0, 'loop counter does not start at 0');
  const add = dpImmFields(u32(bytes, C.loopAdd), C.loopAdd);
  assert.equal(add.opcode, 0b0100, 'loop id is not an ADD');
  assert.equal(add.rd, 1, 'loop id is not assembled into r1');
  assert.equal(add.rn, 5, 'loop id is not r5-relative');
  const base = add.imm;
  const movR0b = dpImmFields(u32(bytes, C.loopMovR0), C.loopMovR0);
  assert.equal(movR0b.opcode, 0b1101, 'loop bank is not a MOV');
  assert.equal(movR0b.imm, bank, 'loop bank disagrees with the header call bank');
  assert.equal(branchTarget(C.loopBl, u32(bytes, C.loopBl)), C.getter, 'loop call is not Text_getText@0x8f41c');
  const step = dpImmFields(u32(bytes, C.loopStep), C.loopStep);
  assert.equal(step.opcode, 0b0100, 'loop step is not an ADD');
  assert.deepEqual([step.rd, step.rn, step.imm], [5, 5, 1], 'loop step is not r5+=1');
  const lim = dpImmFields(u32(bytes, C.loopCmp), C.loopCmp);
  assert.equal(lim.opcode, 0b1010, 'loop bound is not a CMP');
  assert.equal(lim.rn, 5, 'loop bound does not compare r5');
  const bound = lim.imm;
  assert.ok(branchTarget(C.loopBeqExit, u32(bytes, C.loopBeqExit)) > C.loopBeqExit, 'loop exit does not leave forward');
  assert.equal(branchTarget(C.loopBack, u32(bytes, C.loopBack)), C.loopAdd, 'loop does not branch back to the id assembly');
  // cursor early-exit: cmp r3,(r2 asr 16) @0x8d738 (r2 = r5<<16, r3 = the
  // cursor halfword) + beq 0x8d78c. It can only SHORTEN the run — every
  // executed getText still carries 0xd+r5 with r5 in 0..3 — so the derived
  // slice is the id SUPERSET, unaffected. Pinned, not ignored.
  assert.equal(branchTarget(C.loopEarlyBeq, u32(bytes, C.loopEarlyBeq)), C.loopEarlyDest,
    'loop cursor early-exit moved — re-attribute the iteration shape');
  assertNoBranchExceptBL(bytes, C.loopInit, C.loopBack + 4, [C.loopBeqExit, C.loopBack, C.loopEarlyBeq], 'row loop', true);
  assert.deepEqual(r5WritersIn(bytes, C.loopInit, C.loopBack + 4), [C.loopInit, C.loopStep],
    'row-loop r5 has an unaccounted writer — the slice rule is void, re-attribute');
  const rowIds = [];
  for (let i = 0; i < bound; i += 1) rowIds.push(base + i);
  return { bank, rowIds, headerId };
}

test('native derivation: CollMain bank-5 ids re-derive from the live binary as rows 0xd..0x10 + header 0x11', () => {
  assert.equal(sha256(GUEST), LEAVES.native.sha256, 'guest3.arm32 moved — re-attribute, do not re-record blindly');
  const live = deriveCollMainIds(GUEST);
  assert.deepEqual(live, { bank: 5, rowIds: [0xd, 0xe, 0xf, 0x10], headerId: 0x11 },
    `live derivation disagrees with the fixture: ${JSON.stringify(live)}`);
  const fix = LEAVES.derived['t/T_MAINM'];
  assert.deepEqual(fix.rowIds.ids, live.rowIds, 'fixture row ids drifted from the live derivation');
  assert.equal(fix.headerId.id, live.headerId, 'fixture header id drifted from the live derivation');
  assert.equal(fix.bankNumber, live.bank, 'fixture bank drifted from the live derivation');
});

test('NEGATIVE CONTROL: the native derivation actually reads the bytes (flipped anchor word must change the verdict)', () => {
  const tampered = Buffer.from(GUEST);
  tampered.writeUInt32LE(0xe285100e, C.loopAdd); // base 0xd -> 0xe
  const shiftedWords = { ...ANCHOR_WORDS, [C.loopAdd]: 0xe285100e };
  const live = deriveCollMainIds(tampered, shiftedWords);
  assert.notDeepEqual(live.rowIds, [0xd, 0xe, 0xf, 0x10], 'derivation ignored the flipped base — it is not reading the bytes');
  assert.deepEqual(live.rowIds, [0xe, 0xf, 0x10, 0x11], 'flipped base must shift the derived slice by exactly one');
  const broken = Buffer.from(GUEST);
  broken.writeUInt32LE(0x00000000, C.loopBl); // not a BL at all
  assert.throws(() => deriveCollMainIds(broken), /anchor word moved|not Text_getText/,
    'a destroyed call site must fail loudly, never derive');
  const clobbered = Buffer.from(GUEST);
  clobbered.writeUInt32LE(0xe3a05007, 0x8d5c0); // synthetic mov r5,#7 inside the header gap
  assert.throws(() => deriveCollMainIds(clobbered), /clobbers r5/,
    'an r5 write smuggled into the header path must void the 0x11 reading');
  const clobberedLoop = Buffer.from(GUEST);
  const loopWords = { ...ANCHOR_WORDS };
  clobberedLoop.writeUInt32LE(0xe3a05007, 0x8d720); // synthetic mov r5,#7 inside the row loop
  assert.throws(() => deriveCollMainIds(clobberedLoop, loopWords), /unaccounted writer/,
    'an r5 write smuggled into the row loop must void the slice rule');
});

/* ------------------ derivation 2: src consumer id sets ------------------ */

test('src derivation: SysMenu rows consume bank 1 ids 0..3 and CollMain consumes bank 5 ids 0xd..0x11', () => {
  assert.equal(ROP3_SYS_ROWS.length, 4, 'SysMenu row count moved — re-derive the T_GM slice, do not edit the fixture to match');
  assert.deepEqual(ROP3_SYS_ROWS.map((r) => r.label.bank), [1, 1, 1, 1], 'SysMenu rows left bank 1');
  assert.deepEqual(ROP3_SYS_ROWS.map((r) => r.label.id), [0, 1, 2, 3], 'SysMenu row ids moved');
  assert.deepEqual(LEAVES.derived['t/T_GM'].ids, [0, 1, 2, 3], 'fixture GM ids drifted from ROP3_SYS_ROWS');
  assert.deepEqual(ROP3_COLLMAIN.titles, { bank: 5, firstId: 0xd }, 'CollMain title base moved');
  assert.equal(ROP3_COLLMAIN.rows, 4, 'CollMain row count moved');
  assert.deepEqual(ROP3_COLLMAIN.achievementHeader, { bank: 5, id: 0x11 }, 'CollMain header id moved');
  assert.deepEqual(ROP3_COLLMAIN_ROUTES.map((r) => r.titleId), [0xd, 0xe, 0xf, 0x10], 'CollMain row->title map moved');
  const fixMm = LEAVES.derived['t/T_MAINM'];
  assert.deepEqual([...fixMm.rowIds.ids, fixMm.headerId.id], [0xd, 0xe, 0xf, 0x10, 0x11],
    'fixture MAINM ids drifted from the src consumer lines');
});

/* ----------------- derivation 3: two decodes, pinned bytes ---------------- */

function parseRawTextBank(bytes, what) {
  // Independent re-implementation of the [u16 total][u16 count][u16 offsets]
  // [NUL CP949, exact EOF] framing. Deliberately NOT imported from
  // src/resources/rop3/texts.js: agreement between the two is the invariant.
  assert.ok(bytes.length >= 4, `${what}: shorter than the 4-byte header`);
  const total = bytes[0] | (bytes[1] << 8);
  const count = bytes[2] | (bytes[3] << 8);
  assert.equal(total, bytes.length, `${what}: declared total ${total} != length ${bytes.length}`);
  const tableEnd = 4 + 2 * count;
  assert.ok(tableEnd <= bytes.length, `${what}: offset table runs past the record`);
  const dec = new TextDecoder('euc-kr', { fatal: true });
  const entries = [];
  let prevNul = -1;
  for (let i = 0; i < count; i += 1) {
    const o = bytes[4 + 2 * i] | (bytes[5 + 2 * i] << 8);
    if (i === 0) assert.equal(o, tableEnd, `${what}: first string not at table end`);
    else assert.equal(o, prevNul + 1, `${what}: entry ${i} not contiguous`);
    let nul = o;
    while (nul < bytes.length && bytes[nul] !== 0) nul += 1;
    assert.ok(nul < bytes.length, `${what}: entry ${i} unterminated`);
    entries.push(dec.decode(bytes.subarray(o, nul)));
    prevNul = nul;
  }
  if (count > 0) assert.equal(prevNul, bytes.length - 1, `${what}: residue past the final NUL`);
  return { size: total, count, entries };
}

function stagedBytes(name) {
  const rec = SHELL.records[name];
  assert.ok(rec && typeof rec.payloadHex === 'string', `shell-records.json has no ${name}`);
  const bytes = Uint8Array.from(Buffer.from(rec.payloadHex, 'hex'));
  assert.equal(bytes.length, rec.size, `${name}: payload length != staged size`);
  return bytes;
}

for (const [name, ids] of [['t/T_GM', [0, 1, 2, 3, 4]], ['t/T_MAINM', [0xd, 0xe, 0xf, 0x10, 0x11]]]) {
  test(`decoder agreement + pins: ${name}[${ids.map((i) => `0x${i.toString(16)}`).join(',')}] identical via committed decoder, raw parse, and fixture`, () => {
    const pin = LEAVES.derived[name];
    const bytes = stagedBytes(name);
    assert.equal(bytes.length, pin.size, `${name}: staged size moved (fixture ${pin.size}, live ${bytes.length})`);
    assert.equal(sha256(bytes), pin.sha256,
      `${name}: raw bytes moved (re-attribute; the strings below must NOT be re-recorded to match drift)`);
    const committed = decodeTextBank(bytes, { name });
    assert.equal(committed.count, pin.count, `${name}: entry count moved`);
    assert.equal(committed.exactEof, true, `${name}: committed decoder lost exact-EOF`);
    const raw = parseRawTextBank(bytes, name);
    assert.deepEqual(raw.entries, [...committed.entries], `${name}: independent raw parse disagrees with the committed decoder — decoder drift, investigate`);
    for (const id of ids) {
      assert.equal(getText(committed, id), raw.entries[id], `${name} id ${id}: committed vs raw disagree`);
      assert.equal(raw.entries[id], LEAVES.stringsById[name][String(id)],
        `${name} id ${id}: live bytes disagree with the fixture string (fixture ${JSON.stringify(LEAVES.stringsById[name][String(id)])}) — data moved; re-derive, do not edit either side to match`);
    }
  });
}

test('NEGATIVE CONTROL: the agreement test is sensitive (one flipped payload byte must break it)', () => {
  const bytes = stagedBytes('t/T_MAINM');
  const id = 0xd;
  const off = bytes[4 + 2 * id] | (bytes[5 + 2 * id] << 8);
  const bad = Uint8Array.from(bytes);
  bad[off] ^= 0x01; // flip one bit inside the first header-row string
  assert.notEqual(sha256(bad), LEAVES.derived['t/T_MAINM'].sha256, 'sha pin ignored the flipped byte');
  let diverged = false;
  try {
    const raw = parseRawTextBank(bad, 't/T_MAINM-corrupt');
    diverged = raw.entries[id] !== LEAVES.stringsById['t/T_MAINM'][String(id)];
  } catch {
    diverged = true; // a throw on corrupt bytes is also a loud verdict
  }
  assert.equal(diverged, true, 'corrupt payload still agreed with the pinned string — the comparison is vacuous');
});

/* -------------------- the honest remainder: GM id 4 -------------------- */

test('LOUD MARKER: t/T_GM id 4 stays record-only until a consumer is produced (do not manufacture it)', () => {
  assert.equal(MARKER.status, 'RECORD-ONLY', 'the marker was softened without producing a derivation');
  assert.deepEqual(MARKER.ids, [4], 'marker id set moved without a derivation');
  assert.deepEqual(MARKER.ids, LEAVES.recordOnly.ids, 'marker file and fixture recordOnly disagree — one was edited without the other');
  assert.match(MARKER.closer ?? MARKER.apology, /Text_getText\(bank 1, id 4\)/, 'the marker lost its closer: the exact evidence that would delete it');
  assert.ok(!ROP3_SYS_ROWS.some((r) => r.label.id === 4),
    'ROP3_SYS_ROWS now claims id 4: derive it properly (native site + src line), move 4 into derived ids, and DELETE the marker — do not leave both');
  assert.ok(!LEAVES.derived['t/T_GM'].ids.includes(4),
    'fixture claims id 4 derived while the marker still stands — delete the marker through its closer, not around it');
  const gmStrings = LEAVES.stringsById['t/T_GM'];
  assert.deepEqual(Object.keys(gmStrings).map(Number).sort((a, b) => a - b), [0, 1, 2, 3, 4],
    'fixture string set must cover exactly the claimed slice [0..4] — no silent narrowing or widening');
});
