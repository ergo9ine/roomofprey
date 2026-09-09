/** RoP6 (회색도시 2) audio + net proofs, and the round-2 completion gate.
 *  Everything is driven by shipped bytes: the guest ELFs (the original
 *  libmyst2.original.4a6c17d3.arm32, file offset == vaddr, PT_LOAD @0, via
 *  at(); the theater libmyst2.theater.5579f076.arm32 via PT_LOAD-mapped
 *  Tat()), the staged xlsx/script containers and the staged audio tree.
 *  vaddr citations: .analysis/rop6/audit/L-audio.md (re-derived this round;
 *  no pack-5 address trusted). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP6_BUSES, ROP6_BUS_BGM, ROP6_BUS_FX, ROP6_BUS_VOICE, ROP6_OPT_VIB,
  ROP6_SOUND_SHEET, ROP6_SOUND_OPS, ROP6_AUDIO_REFUSALS, RoP6AudioError,
  ROP6_ROW_LOOP, ROP6_LOOP_OPERAND, ROP6_DUCK, ROP6_FIRST_BGM, ROP6_CORPUS_PLAY,
  ROP6_UI_SOUND_SHEET, ROP6_UI_SOUNDS, ROP6_SOUNDMODE,
  rop6ClampVol, rop6MixVol, rop6SoundAction, rop6SoundActionFromBytes, rop6ChannelOk,
  rop6LoopFromOperand, rop6DuckDown,
  createRoP6AudioController,
} from '../src/game/rop6/audio.js';
import { getRoP6SoundFileName, getRoP6Text } from '../src/game/rop6/tables.js';
import {
  ROP6_NETCBS, ROP6_NET_BYTE_OFF, ROP6_NET_BYTE_SITES, ROP6_SCRIPT_NET,
  ROP6_NET_REFUSALS, RoP6NetError, answerRoP6Net,
} from '../src/game/rop6/net.js';
import { parseRoP6Tables } from '../src/game/rop6/tables.js';
import { decodeRoP6File } from '../src/game/rop6/script.js';
import { decompressLzmaAlone } from '../src/game/rop5/lzma.js';
import { rop6EventBitLoc } from '../src/game/rop6/save.js';
import { ROP6_OPCODES } from '../src/game/rop6/opcodes.js';
import { ROP5_OPCODES } from '../src/game/rop5/opcodes.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = new Uint8Array(fs.readFileSync(path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32')));
const at = (va, n) => Buffer.from(BIN.subarray(va, va + n));
const hex = (b) => b.toString('hex');
// Theater blob: VA != file offset, so reads go through a PT_LOAD map.
const TBIN = new Uint8Array(fs.readFileSync(path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.theater.5579f076.arm32')));
const TSEGS = (() => {
  const dv = new DataView(TBIN.buffer, TBIN.byteOffset, TBIN.byteLength);
  const phoff = dv.getUint32(0x1c, true);
  const phentsize = dv.getUint16(0x2a, true);
  const phnum = dv.getUint16(0x2c, true);
  const segs = [];
  for (let i = 0; i < phnum; i++) {
    const o = phoff + i * phentsize;
    if (dv.getUint32(o, true) !== 1) continue; // PT_LOAD only
    segs.push([dv.getUint32(o + 0x8, true), dv.getUint32(o + 0x10, true), dv.getUint32(o + 0x4, true)]);
  }
  return segs;
})();
const Tat = (va, n) => {
  for (const [v, m, o] of TSEGS) {
    if (va >= v && va + n <= v + m) return Buffer.from(TBIN.subarray(o + (va - v), o + (va - v) + n));
  }
  throw new Error(`T VA ${va.toString(16)}+${n} unmapped`);
};

const XLSX = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(ROOT, 'public/assets6/blobs/xlsx.png/container.bin'))));
const AUDIO_FILES = new Set(fs.readdirSync(path.join(ROOT, 'public/assets6/audio')));
const SCRIPT_BYTES = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public/assets6/blobs/script000.png/container.bin')));

// ---- ELF helpers: .dynsym map + .rel.plt order-based name map ----
function elfSections(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const shoff = dv.getUint32(0x20, true);
  const shentsize = dv.getUint16(0x2e, true);
  const shnum = dv.getUint16(0x30, true);
  const shstrndx = dv.getUint16(0x32, true);
  const shstrOff = dv.getUint32(shoff + shstrndx * shentsize + 0x10, true);
  const secs = [];
  for (let i = 0; i < shnum; i++) {
    const o = shoff + i * shentsize;
    let e = shstrOff + dv.getUint32(o, true);
    while (buf[e]) e++;
    secs.push({
      name: Buffer.from(buf.subarray(shstrOff + dv.getUint32(o, true), e)).toString('latin1'),
      addr: dv.getUint32(o + 0xc, true),
      off: dv.getUint32(o + 0x10, true),
      size: dv.getUint32(o + 0x14, true),
    });
  }
  return secs;
}
const SECS = elfSections(BIN);
const secOf = (n) => SECS.find((s) => s.name === n);
const BIN_DV = new DataView(BIN.buffer, BIN.byteOffset, BIN.byteLength);
const u32le = (o) => BIN_DV.getUint32(o, true);
const strAt = (strOff, off) => {
  let e = strOff + off;
  while (BIN[e]) e++;
  return Buffer.from(BIN.subarray(strOff + off, e)).toString();
};
function symMap() {
  if (symMap._m) return symMap._m;
  const s = secOf('.dynsym');
  const str = secOf('.dynstr').off;
  const m = new Map();
  for (let i = 0; i * 16 < s.size; i++) {
    const o = s.off + i * 16;
    const name = strAt(str, u32le(o));
    if (name && !m.has(name)) m.set(name, { value: u32le(o + 4), size: u32le(o + 8) });
  }
  symMap._m = m;
  return m;
}
function symByMangled(name) {
  return symMap().get(name) || null;
}
function pltNameMap() {
  const rel = secOf('.rel.plt');
  const plt = secOf('.plt');
  const ds = secOf('.dynsym');
  const str = secOf('.dynstr').off;
  const out = new Map();
  for (let i = 0; i * 8 < rel.size; i++) {
    const sym = u32le(rel.off + 8 * i + 4) >> 8;
    const name = strAt(str, u32le(ds.off + sym * 16));
    out.set(plt.addr + 20 + 12 * i, name);
  }
  return out;
}

// ================= AUDIO =================

test('rop6 audio: buses/slots — BGM 1, FX 3, VOICE 2 (the THEATER gates); option stores are s8 unclamped', () => {
  // [p6-AUA] pin moved: [1,2,3] -> [1,3,2], (1,2) false -> true, (2,2) true -> false. THEATER IsNotUseChannel @T 0x18daa8
  // returns (bus==0 && slot>0) || (bus==2 && slot>1): its second term is `sub r0,r1,#2; rsbs r1,r0,#0; adc r1,r1,r0`
  // (= bus==2, carry of 0-x) then `cmp r2,#1; ite le; movs r0,#0; and r0,r1,#1` (@T 0x18dabc-0x18dacc — the ==1 idiom
  // read with its next two instructions, a plain select). FX is never restricted there; EvtPlaySound and ChStopSound
  // add `bus==1 && slot>2` inline (@T 0x18e5ee-0x18e606 / @T 0x18e148-0x18e15c). The old table gave the bus-2 term to bus 1.
  assert.deepEqual(ROP6_BUSES.map((b) => [b.id, b.name, b.slots]), [[0, 'BGM', 1], [1, 'FX', 3], [2, 'VOICE', 2]],
    'IsNotUseChannel @T 0x18daa8 + the inline FX gate of EvtPlaySound @T 0x18e5ee: BGM{0} FX{0,1,2} VOICE{0,1}');
  assert.equal(rop6ChannelOk(0, 0), true);
  assert.equal(rop6ChannelOk(0, 1), false);
  assert.equal(rop6ChannelOk(1, 1), true);
  assert.equal(rop6ChannelOk(1, 2), true, 'FX slot 2 is legal (the slot>2 gate @T 0x18e5fa-0x18e606)');
  assert.equal(rop6ChannelOk(1, 3), false, 'FX slot 3 is refused (EvtPlaySound bne @T 0x18e606)');
  assert.equal(rop6ChannelOk(2, 1), true);
  assert.equal(rop6ChannelOk(2, 2), false, 'VOICE slot 2 is refused (IsNotUseChannel bus==2 && slot>1)');
  assert.equal(hex(Tat(0x18daa8, 8)), 'd1f1010338bf0023', 'T predicate head @0x18daa8 (byte-identical to O @0x13d474)');
  assert.equal(hex(Tat(0x18dabc, 20)), 'a1f10200414241eb0001012ad4bf002001f00100', 'T bus==2 && slot>1 term @0x18dabc-0x18dacc');
  assert.equal(hex(Tat(0x18e5ee, 26)), 'a1f10103d3f1000c4ceb030c022ad4bf00230cf00103002b35d1', 'T EvtPlaySound FX gate bus==1 && slot>2 @0x18e5ee-0x18e606');
  assert.equal(hex(Tat(0x18e148, 22)), 'a1f10100474247eb0007022ad4bf002307f001031bbb', 'T ChStopSound FX gate @0x18e148-0x18e15c');
  assert.equal(hex(at(0x13d474, 8)), 'd1f1010338bf0023', 'rsbs r3,r1,#1 / it lo / movs r3,#0 — predicate head @0x13d474');
  // option bytes: BG @GS+0x329de, EFF @GS+0x329df, VOICE @GS+0x32800+0x1e0
  // (movt #3 sets the HIGH halfword 0x0003 — the old 0x30029dx misread the
  // movt; CE step b, settled on the bytes: PlayVib @0x13d33a-40).
  assert.equal(hex(at(0x1530f4, 12)), '70b542f6de14c0f20304 0546'.replace(' ', ''), 'SetBGSndVol prologue + movw/movt #0x329de');
  assert.equal(hex(at(0x153100, 2)), '0155', 'strb r1,[r0,r4] — UNCLAMPED option store @0x153100');
  assert.equal(hex(at(0x153144, 2)), 'c154', 'SetEffSndVol strb @0x153144 (GS+0x329df)');
  assert.equal(hex(at(0x153196, 8)), '00f54a3484f8e011', 'SetVoiceSndVol: add.w r4,r0,#0x32800 @0x153196 + strb.w r1,[r4,#0x1e0] @0x15319a (GS+0x329e0)');
  assert.equal(ROP6_OPT_VIB, 0x329da, 'PlayVib movw #0x29da @0x13d33a + movt #3 @0x13d340');
  assert.equal(hex(at(0x13d33a, 4)), '42f6da15', 'PlayVib movw #0x29da gate byte @0x13d33a');
  assert.equal(ROP6_BUS_BGM + ROP6_BUS_FX + ROP6_BUS_VOICE, 3);
});

test('rop6 audio: mix = trunc(s8opt * vol / 100) — full grid against exact integer division; clamp [0,100]', () => {
  assert.equal(hex(at(0x13d58e, 8)), '48f21f50c5f2eb10', 'reciprocal magic 0x51eb851f @0x13d58e-0x13d595 (ChCalcOptVolAndRealVol)');
  for (let opt = -128; opt < 128; opt++) {
    for (const vol of [0, 1, 5, 33, 64, 99, 100, 127]) {
      assert.equal(rop6MixVol(opt, vol), Math.trunc((((opt << 24) >> 24) * vol) / 100), `opt ${opt} vol ${vol}`);
    }
  }
  assert.equal(rop6MixVol(33, 70), 23);
  assert.equal(rop6ClampVol(101), 100);
  assert.equal(rop6ClampVol(-2), 0);
  assert.equal(rop6ClampVol(55), 55);
  assert.equal(hex(at(0x13d7f0, 8)), '0b68642b05dc002b', 'CorrectVolValue cmp #0x64/bgt + cmp #0/blt @0x13d7f0');
});

test('rop6 audio: id→file lane on REAL bytes — 13,455 ids == row index; row 0 is the fileIdx-0 null-sound; 473 download-lane names refused; 12,981 playable (12,982 shipped − s0.mp3)', () => {
  const ctl = createRoP6AudioController({ tables: XLSX, soundExists: (n) => AUDIO_FILES.has(n) });
  assert.equal(XLSX.sheets.SET_01.count, ROP6_SOUND_SHEET.rows);
  assert.equal(XLSX.sheets.SET_01.stride, ROP6_SOUND_SHEET.stride);
  const rows = XLSX.sheets.SET_01.rows;
  const rv = new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
  for (let r = 0; r < 13455; r++) assert.equal(rv.getUint16(r * 24, true), r, `row ${r}: id field == index`);
  let idx0 = 0, idx0Row = -1, download = 0, idx0Refused = 0, playable = 0;
  for (let r = 0; r < 13455; r++) {
    if (rv.getUint16(r * 24 + 6, true) === 0) { idx0++; idx0Row = r; }
    try { ctl.resolveSound(r); playable++; } catch (e) {
      assert.ok(e instanceof RoP6AudioError);
      if (e.kind === 'download-lane') download++;
      else if (e.kind === 'sound-fileidx0') idx0Refused++;
      else throw e;
    }
  }
  assert.equal(idx0, 1, 'exactly one fileIdx==0 row (ChPlaySound guard @0x13dcb8)');
  assert.equal(idx0Row, 0, 'row 0 ("s0.mp3") is the null-sound sentinel — shipped but never playable via ChPlaySound');
  assert.equal(idx0Refused, 1);
  assert.equal(download, 473, '472 v*.mp3 rows + ybd32574c03.mp3 (G-tables prose "473 v*" off by one)');
  assert.equal(playable, 12981);
  assert.equal(playable + download + idx0Refused, 13455);
  assert.equal(AUDIO_FILES.size, 12982, 'shipped mp3s = playable 12,981 + s0.mp3');
  assert.throws(() => ctl.resolveSound(13455), (e) => e.kind === 'sound-id-oob');
  assert.throws(() => ctl.resolveSound(-3), (e) => e.kind === 'sound-id-oob');
  assert.equal(hex(at(0x13d094, 2)), '1834', 'adds r4,#0x18 row stride @0x13d094');
  assert.equal(hex(at(0x13d096, 4)), 'bef80630', 'ldrh.w r3,[lr,#6] file index @0x13d096');
  assert.equal(hex(at(0x13ceae, 2)), '4263', 'str r2,[r0,#0x34] loop flag into record @0x13ceae');
});

test('rop6 audio: rop6SoundAction on REAL shipped commands (ops 94/95/96/99) and the stop form', () => {
  assert.deepEqual(Object.keys(ROP6_SOUND_OPS).map(Number), [37, 38, 93, 94, 95, 96, 97, 98, 99]);
  const FILE = decodeRoP6File(SCRIPT_BYTES, { decompress: (p) => decompressLzmaAlone(p) });
  const found = {};
  for (const c of FILE.chunks) for (const b of c.blocks) for (const cmd of b.commands) {
    if ([93, 94, 95, 96, 99].includes(cmd.op) && !found[cmd.op]) found[cmd.op] = cmd;
  }
  for (const op of [93, 94, 95, 96, 99]) assert.ok(found[op], `op ${op} must exist in shipped scripts`);
  assert.equal(ROP6_OPCODES[97].cnt, 0, 'op97 is a table slot no shipped script uses (F zero-count list)');
  assert.equal(ROP6_OPCODES[98].cnt, 0, 'op98 likewise unused in the corpus (voice CH0 change-vol)');
  const mk = (cmd) => { const a = new Uint8Array(24); a.set(cmd.args.subarray(0, 16), 8); return a; };
  assert.equal(rop6SoundAction(95, mk(found[95])).bus, ROP6_BUS_FX, 'op95 stage-2 block @0x14b788->0x149510 forces r1=1 (FX)');
  assert.equal(rop6SoundAction(99, mk(found[99])).slot, 1, 'op99 = VOICE slot 1 — legal ONLY in pack 6');
  assert.equal(rop6SoundAction(97, new Uint8Array(24)).slot, 0);
  assert.equal(rop6SoundAction(98, new Uint8Array(24)).bus, ROP6_BUS_VOICE);
  assert.equal(rop6SoundAction(93, mk(found[93])).bus, ROP6_BUS_BGM);
  assert.equal(rop6SoundAction(94, mk(found[94])).k, 'EvtChangeVol');
  assert.equal(rop6SoundAction(96, mk(found[96])).bus, ROP6_BUS_FX);
  const a95 = rop6SoundAction(95, mk(found[95]));
  assert.equal(rop6ChannelOk(a95.bus, a95.slot), true, 'real FX command lands on a legal slot');
  // stop form: id == -1 via crafted arg (bytes 8,9 = 0xff) — engine lane @0x13df9c/0x13e01e
  const stop = new Uint8Array(24); stop[8] = 0xff; stop[9] = 0xff;
  assert.equal(rop6SoundAction(95, stop).id, 0xffff, 'raw u16 — the engine sees -1 after sxth (id==0xFFFF); stop lane @0x13df9c/0x13e01e');
  assert.throws(() => rop6SoundAction(100, new Uint8Array(24)), (e) => e.kind === 'not-a-sound-op');
  assert.equal(rop6SoundAction(37, new Uint8Array(24)).start, 1);
  assert.equal(rop6SoundAction(38, new Uint8Array(24)).start, 0);
});

test('rop6 audio: refusals named; controller option/mix; nothing throws at load', () => {
  // MOVE-BACK (this round): round-2 count was 6. Two retired with addresses:
  // (a) "byte@3 UNREAD" and (b) "byte@5" — both are UNIFORM columns
  // (byte@3=3, byte@5=0 for 13,455/13,455, measured in the new loop-census test)
  // so they carry no per-sound data; and the "duck numeric rule" refusal became a
  // derived ROP6_DUCK (0.7x, latch -1). Kept: download-lane files, PlayVib, media
  // Play internals, record+0x13 runtime flag. 6 - 2 = 4. Round 9 (P6-CE H-CF3
  // neighbors: byIndex, ForOption, banner-show/screenrate-open, backlog) adds
  // four: 4 + 4 = 8.
  assert.equal(ROP6_AUDIO_REFUSALS.length, 8);
  for (const r of ROP6_AUDIO_REFUSALS) assert.match(r.cite, /0x[0-9a-f]+|@0x/);
  const ctl = createRoP6AudioController({ tables: XLSX, soundExists: () => true });
  ctl.setBusOption(ROP6_BUS_FX, 60);
  assert.equal(ctl.getBusOption(ROP6_BUS_FX), 60);
  assert.equal(ctl.mixVol(ROP6_BUS_FX, 50), 30);
  assert.throws(() => ctl.setBusOption(3, 1), (e) => e.kind === 'bad-bus');
  assert.throws(() => createRoP6AudioController({}), (e) => e.kind === 'no-sheet');
});

// ================= AUDIO: ROUND-3 (P6-AA) DEEPENING =================

test('P6-AA loop: row byte@4 -> record+0x34 is a UNIFORM load default (13,454 set / 1 clear); the audible loop is the command operand', () => {
  const rows = XLSX.sheets.SET_01.rows;
  const rv = new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
  // counts over ALL 13,455 rows (not a sample)
  let set = 0, clear = 0, clearRow = -1;
  const b2 = new Map(), b3 = new Map(), b5 = new Map();
  for (let r = 0; r < 13455; r++) {
    const l = rv.getUint8(r * 24 + 4); if (l) set++; else { clear++; clearRow = r; }
    b2.set(rv.getUint8(r * 24 + 2), 1); b3.set(rv.getUint8(r * 24 + 3), 1); b5.set(rv.getUint8(r * 24 + 5), 1);
  }
  assert.deepEqual([set, clear, clearRow], [ROP6_ROW_LOOP.set, ROP6_ROW_LOOP.clear, ROP6_ROW_LOOP.clearRow], 'row loop default is 1 for every playable row, 0 only for the row-0 null sentinel');
  assert.deepEqual([...b2.keys()], [2], 'byte@2 (record+0x12) is uniformly 2 across the whole sheet');
  assert.deepEqual([...b3.keys()], [3], 'byte@3 (record+0x10) is uniformly 3 -> no per-sound data (round-2 "UNREAD" refusal retired)');
  assert.deepEqual([...b5.keys()], [0], 'byte@5 is uniformly 0 -> dead/never consumed');
  // the two loop byte-windows: Init store + playSoundImpl read (trap #1 — read the compare)
  assert.equal(hex(at(0x13ceae, 2)), '4263', 'Init: str r2,[r0,#0x34] stores byte@4 into the record @0x13ceae');
  assert.equal(hex(at(0x13d462, 4)), '426b002a', 'playSoundImpl: ldr r2,[r0,#0x34]; cmp r2,#0 @0x13d462 — returns (r2!=0)');
  assert.equal(rop6LoopFromOperand(ROP6_LOOP_OPERAND.oneShot), false, 'operand 1 = one-shot');
  assert.equal(rop6LoopFromOperand(ROP6_LOOP_OPERAND.infinite), true, 'operand -1 = infinite loop');
  assert.equal(rop6LoopFromOperand(ROP6_LOOP_OPERAND.bgm), true, 'operand 255 (BGM) = loop');
});

test('P6-AA mapping: rows->files is EXACT and bijective (12,982 hit / 473 miss / 0 orphan); the name is a VERBATIM pool string', () => {
  const s1 = XLSX.sheets.SET_01;
  const names = []; for (let r = 0; r < s1.count; r++) names.push(getRoP6SoundFileName(XLSX, r));
  assert.equal(new Set(names).size, 13455, 'distinct row names == row count (no duplicate -> unique file per row)');
  let hit = 0, miss = 0; const missPref = new Map();
  for (const n of names) { if (AUDIO_FILES.has(n)) hit++; else { miss++; missPref.set(n.replace(/\d+.*$/, ''), (missPref.get(n.replace(/\d+.*$/, '')) || 0) + 1); } }
  assert.equal(hit, 12982, 'rows whose name is staged == the shipped mp3 count');
  assert.equal(miss, 473);
  assert.deepEqual([...missPref.entries()].sort(), [['v', 472], ['ybd', 1]].sort(), 'the 473 misses are the download-lane v*.mp3 (472) + ybd32574c03.mp3');
  // 0 orphans: every staged file is named by exactly one sheet row (the stager used the engine's names)
  const nameSet = new Set(names);
  let orphan = 0; for (const f of AUDIO_FILES) if (!nameSet.has(f)) orphan++;
  assert.equal(orphan, 0, 'no staged mp3 is unnamed by the SOUND sheet');
  // the name lane @0x13d0ba is `add r7,lr` (pool + SOUND_FILE[idx] off), NOT string concatenation
  assert.equal(hex(at(0x13d0ba, 2)), '7744', 'add r7,lr @0x13d0ba — pool+off VERBATIM: the v/s/wb prefixes ARE the pool bytes');
});

test('P6-AA mapping: every sound-opcode operand in the 303,665-command corpus -> row -> file (79 channel-gate rejects, 9,122 file hits, 0 miss)', () => {
  const FILE = decodeRoP6File(SCRIPT_BYTES, { decompress: (p) => decompressLzmaAlone(p) });
  const mk = (cmd) => { const a = new Uint8Array(24); a.set(cmd.args.subarray(0, 16), 8); return a; };
  const slotsByBus = { 0: {}, 1: {}, 2: {} }; let total = 0, illegal = 0, hit = 0, miss = 0; const ids = new Set();
  for (const c of FILE.chunks) for (const b of c.blocks) for (const cmd of b.commands) {
    if (![93, 95, 99].includes(cmd.op)) continue;
    total++; const a = rop6SoundAction(cmd.op, mk(cmd)); ids.add(a.id);
    if (a.bus in slotsByBus) slotsByBus[a.bus][a.slot] = (slotsByBus[a.bus][a.slot] || 0) + 1;
    if (!rop6ChannelOk(a.bus, a.slot)) { illegal++; continue; } // IsNotUseChannel @0x13d474 rejects (engine @0x13dfe1)
    const name = getRoP6SoundFileName(XLSX, a.id); if (AUDIO_FILES.has(name)) hit++; else miss++;
  }
  assert.deepEqual([total, ROP6_CORPUS_PLAY.total], [9201, 9201], 'play commands (ops 93/95/99; op97 ships 0)');
  assert.equal(illegal, ROP6_CORPUS_PLAY.channelRejected, '79 plays ask for FX slots the bus lacks (slot2 x78, slot3 x1) -> engine rejects');
  assert.deepEqual([slotsByBus[1][2] || 0, slotsByBus[1][3] || 0], [78, 1], 'the rejects are all on FX (bus1) slot 2/3');
  assert.equal(hit, ROP6_CORPUS_PLAY.fileHits, 'every legal play id resolves to a staged file');
  assert.equal(miss, 0, 'no legal play id points at a missing (download-lane) file');
  assert.equal(ids.size, ROP6_CORPUS_PLAY.distinctIds, '542 distinct played ids');
  let inBand = 0; for (const id of ids) if (id >= 12874 && id <= 13454) inBand++;
  assert.equal(inBand, 0, 'no played id falls in the 12874..13454 download band -> the 473 missing rows cost the port nothing');
});

test('P6-AA first chapter BGM: block 2009 op93 starts id 472 (s472.mp3, 2,982,096 B) — a SCRIPT opcode, no engine BGM writer exists', () => {
  const FILE = decodeRoP6File(SCRIPT_BYTES, { decompress: (p) => decompressLzmaAlone(p) });
  const mk = (cmd) => { const a = new Uint8Array(24); a.set(cmd.args.subarray(0, 16), 8); return a; };
  let blk = null; for (const c of FILE.chunks) for (const b of c.blocks) if (b.id === 2009 && !blk) blk = b;
  const plays = blk.commands.filter((cmd) => [93, 95, 99].includes(cmd.op));
  const firstBgm = blk.commands.find((cmd) => cmd.op === 93);
  const act = rop6SoundAction(93, mk(firstBgm));
  assert.equal(act.bus, ROP6_BUS_BGM, 'op93 is the BGM bus');
  assert.deepEqual([act.id, getRoP6SoundFileName(XLSX, act.id)], [ROP6_FIRST_BGM.id, ROP6_FIRST_BGM.file], 'the first BGM id is 472 -> s472.mp3');
  assert.ok(firstBgm.at < plays[0].at + 100, 'op93 is the 2nd sound command (after an FX) in block 2009');
  // it is genuinely a music-length file, not a click
  assert.equal(fs.statSync(path.join(ROOT, 'public/assets6/audio', ROP6_FIRST_BGM.file)).size, ROP6_FIRST_BGM.bytes, 's472.mp3 = 2.84 MB (a track)');
  // later stretch blocks (2013/2006) carry NO op93, so 472 is the whole-chapter first BGM
  let later = 0; for (const bid of [2013, 2006]) { let bb = null; for (const c of FILE.chunks) for (const b of c.blocks) if (b.id === bid && !bb) bb = b; for (const cmd of bb.commands) if (cmd.op === 93) later++; }
  assert.equal(later, 0, '2013 and 2006 restart no BGM (id 472 plays on through)');
  // TRAP #3: look for an engine BGM writer (scene/map/episode) BEFORE trusting a name
  const sym = symMap();
  assert.ok(![...sym.keys()].some((n) => /PlayBgm|SetBgmId|MapBgm|BgmFile|BackMusic/i.test(n)), 'no PlayBgm/SetBgmId/MapBgm symbol exists in .dynsym');
  const bgmSyms = [...sym.keys()].filter((n) => /Bgm/i.test(n) && n.includes('cSoundEngineController')).map((n) => (n.match(/Controller\d+([A-Za-z]+)Ev/) || [, '?'])[1]).sort();
  assert.deepEqual(bgmSyms, ['GetIsPlayingBgm', 'InitBgmFxVoice', 'SetBgmOriginVol', 'SetBgmVolDown'], 'the only controller Bgm methods are a getter, an init and the two duck setters — NONE plays a BGM id');
});

test('P6-AA duck: numeric rule derived — voice play latches BGM engine+0x34 (idle -1) and drops it to trunc(orig*70/100)=0.7x', () => {
  assert.equal(hex(at(0x13d73c, 8)), '4ff0ff33c9f83430', 'InitBgmFxVoice: mov.w r3,#-1; str.w r3,[sb,#0x34] @0x13d740 — engine latch starts at -1');
  assert.equal(hex(at(0x13dc58, 6)), '636b013301d0', 'SetBgmVolDown: ldr r3,[r4,#0x34]; adds r3,#1; beq @0x13dc58 — runs only while latch==-1');
  assert.equal(hex(at(0x13dc6a, 2)), '6563', 'str r5,[r4,#0x34] @0x13dc6a — save the current BGM volume into the latch');
  assert.equal(hex(at(0x13dc6c, 8)), '48f21f52c5f2eb12', 'the /100 magic 0x51eb851f @0x13dc6c-0x13dc73 (same constant as the mix)');
  assert.equal(hex(at(0x13da0c, 2)), '6363', 'SetBgmOriginVol: str r3(=-1),[r4,#0x34] @0x13da0c — reset the latch to -1');
  assert.equal(hex(at(0x13dcf0, 2)), '022e', 'ChPlaySound: cmp r6,#2 (bus==2 VOICE) @0x13dcf0 -> SetBgmVolDown @0x13dd8d — the duck trigger');
  // derived arithmetic (0x13dc74-81: *5, *8-*, <<1 => *70, then /100)
  assert.equal(rop6DuckDown(100), 70); assert.equal(rop6DuckDown(80), 56);
  assert.equal(rop6DuckDown(30), 21); assert.equal(rop6DuckDown(1), 0, 'trunc(1*70/100)=0');
  assert.equal(ROP6_DUCK.factorNum * 1 / ROP6_DUCK.factorDen, 0.7);
});

test('P6-AA recording adapter: the first playable stretch (2009->2013->2006) drives an ORDERED play/stop/loop/volume/duck sequence', async () => {
  const fixture = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/rop6-audio/stretch.json'), 'utf8'));
  const FILE = decodeRoP6File(SCRIPT_BYTES, { decompress: (p) => decompressLzmaAlone(p) });
  const mk = (cmd) => { const a = new Uint8Array(24); a.set(cmd.args.subarray(0, 16), 8); return a; };
  const byId = new Map(); for (const c of FILE.chunks) for (const b of c.blocks) if (b.id != null && !byId.has(b.id)) byId.set(b.id, b);
  const elementLog = [];
  const recEl = (meta) => new Proxy({ set: {}, calls: [] }, {
    get(t, p) { if (p === 'play') return () => t.calls.push({ key: meta.key, call: 'play' }); if (p === 'pause') return () => t.calls.push({ key: meta.key, call: 'pause' }); return t.set[p]; },
    set(t, p, v) { t.set[p] = v; elementLog.push({ key: meta.key, set: p, value: v }); return true; },
  });
  const ctl = createRoP6AudioController({ tables: XLSX, soundExists: (n) => AUDIO_FILES.has(n), createAudioElement: recEl });
  for (const bid of fixture.path) { const blk = byId.get(bid); for (const cmd of blk.commands) { if (![93, 94, 95, 96, 97, 98, 99].includes(cmd.op)) continue; ctl.execute(rop6SoundAction(cmd.op, mk(cmd))); } }
  const calls = ctl.callsOf();
  assert.deepEqual(calls, fixture.calls, 'the ordered executor log matches the shipped-bytes fixture exactly');
  // independent order facts (not just fixture equality):
  // [p6-AUA] pins moved (THEATER device order): 19 -> 20 plays and 1 -> 0 play-refused (FX slot 2 legal, IsNotUseChannel
  // @T 0x18daa8 + the FX gate slot>2 @T 0x18e5ee-0x18e606); every play is now 'stop' -> 'volume' -> 'play' (EvtPlaySound
  // @T 0x18e5b4: ChStopSound @T 0x18e638, EvtChangeVol @T 0x18e648, tail ChPlaySound @T 0x18e670).
  assert.equal(calls.filter((c) => c.op === 'play').length, 20, '20 legal plays across the stretch (the 2006 FX slot-2 s3 sounds)');
  assert.equal(calls.filter((c) => c.op === 'play-refused').length, 0, 'no play is engine-rejected on this stretch');
  assert.equal(calls.filter((c) => c.op === 'stop').length, 20, 'one ChStopSound leg per EvtPlaySound');
  const plays = calls.filter((c) => c.op === 'play');
  assert.deepEqual([plays[0].id, plays[1].id], [255, 472], 'first play is FX s255, second is BGM s472 (the chapter BGM)');
  assert.equal(plays[1].loop, true, 'the BGM play loops (operand 255); the first FX play (operand 1) does not');
  assert.equal(plays[0].loop, false);
  // device order: every play is immediately preceded by its EvtChangeVol leg, and that by its ChStopSound leg (same bus/slot)
  for (let i = 2; i < calls.length; i++) {
    if (calls[i].op !== 'play') continue;
    assert.equal(calls[i - 1].op, 'volume', `play @${i} is preceded by its fade leg`);
    assert.equal(calls[i - 2].op, 'stop', `play @${i} starts with its ChStopSound leg`);
    assert.deepEqual([calls[i - 2].bus, calls[i - 2].slot, calls[i - 1].bus, calls[i - 1].slot], [calls[i].bus, calls[i].slot, calls[i].bus, calls[i].slot]);
  }
  // op93 carries its fade (s16@12 -> EvtPlaySound param6 @T 0x19a8ba/0x19a8ce): the 2009 BGM fades in over 6 guest frames
  assert.equal(calls.find((c) => c.op === 'volume' && c.bus === 0).frames, 6, 'op93 frames = s16@12 (was a constant 0)');
  // the s3 FX slot-2 play now programs its element (FX slot 2 is a real channel)
  assert.ok(elementLog.some((e) => e.key === '1:2' && e.set === 'src' && e.value.includes('audio/s3.mp3')), 'the s3 slot-2 FX takes a src on element 1:2');
  // element src set == plays (each legal play set a src, in order)
  assert.equal(elementLog.filter((e) => e.set === 'src').length, 20, 'one src set per legal play');
  // the handoff helper (vm.js emits sound events without raw bytes; the boot loop will
  // call rop6SoundActionFromBytes on cmd.bytes/cmd.at) reads op@header + args@+8
  const stream = new Uint8Array(24);
  stream[0] = 93; stream[1] = 0; stream[2] = 8; // op93 header, len 8
  stream[8] = 216; stream[9] = 1; stream[10] = 255; stream[14] = 100; // id472, loop0xFF, target100
  const { op: hOp, action: hAct } = rop6SoundActionFromBytes(stream, 0);
  assert.equal(hOp, 93);
  assert.deepEqual([hAct.bus, hAct.id, hAct.target, hAct.loop], [ROP6_BUS_BGM, 472, 100, 255], 'helper == rop6SoundAction(op, mk) on the same window');
  assert.deepEqual(hAct, rop6SoundAction(93, mk({ args: stream.subarray(8) })), 'helper agrees with the corpus byte path');
});

test('P6-AA refusals: the download-lane refusal names the exact reader and the corpus proof that nothing plays it', () => {
  const dl = ROP6_AUDIO_REFUSALS.find((r) => r.name.includes('download-lane'));
  assert.ok(dl && dl.cite.includes('0x192390'), 'the download-lane refusal cites GetUISndData @0x192390');
  assert.ok(dl.cite.includes('9,201') || dl.cite.includes('0 of'), 'and records that 0 shipped play commands name it');
  // the controller refuses a download-lane id by name (row 12874 v12874.mp3), and execute() does not crash
  const ctl = createRoP6AudioController({ tables: XLSX, soundExists: (n) => AUDIO_FILES.has(n) });
  assert.throws(() => ctl.resolveSound(12874), (e) => e.kind === 'download-lane');
  assert.throws(() => ctl.execute({ k: 'EvtPlaySound', bus: 1, slot: 1, id: 12874, target: 100, loop: 1, frames: 0 }), (e) => e.kind === 'download-lane');
  assert.equal(ctl.callsOf().length, 0, 'a refused play records nothing (no partial element) — @0x13dfe1 reject path');
});

// ================= NETWORK =================

test('rop6 net: 47-callback registry — every row resolved in .dynsym by exact mangled name (addr+size)', () => {
  assert.equal(ROP6_NETCBS.length, 47);
  for (const row of ROP6_NETCBS) {
    const cls = row.name.split('::')[0];
    const meth = row.name.split('::')[1];
    const mangled = `_ZN${cls.length}${cls}${meth.length}${meth}EPviii`;
    const sym = symByMangled(mangled);
    assert.ok(sym, `${row.name} (${mangled}) present in .dynsym`);
    assert.equal('0x' + sym.value.toString(16), row.at, `${row.name} addr`);
    assert.equal(sym.size, row.size, `${row.name} size`);
  }
});

test('rop6 net: the script-net lane — byte sites pinned; the 9-site [eng+0x36d] census', () => {
  assert.equal(ROP6_NET_BYTE_OFF, 0x36d);
  assert.equal(Object.keys(ROP6_NET_BYTE_SITES).length, 9);
  assert.equal(hex(at(0x148518, 4)), '80f86d23', 'strb r2 (=0) @0x148518: StartScriptNetwork CLEARS the byte');
  assert.equal(hex(at(0x147f62, 4)), '90f86d93', 'ldrb sb @0x147f62: op197 poll case');
  assert.equal(hex(at(0x147fc8, 4)), '90f86d33', 'ldrb r3 @0x147fc8: op198 poll case');
  assert.equal(hex(at(0x148568, 4)), '80f86d33', 'strb r3 (=1) @0x148568: NetCB releases');
  assert.equal(hex(at(0x14855e, 2)), '2229', 'cmp r1,#0x22 @0x14855e (retry lane: req 34 -> StartScriptNetwork(31) @0x14857a-80)');
  assert.equal(ROP6_SCRIPT_NET.reqScriptLane, 0x22);
  assert.equal(ROP6_SCRIPT_NET.retryRenum, 31);
  assert.equal(hex(at(0x14857a, 2)), '1f21', 'movs r1,#0x1f @0x14857a (re-issue id 31)');
});

test('rop6 net: the completion path is exactly op197 x6 + op198 x131 parks, both gated on [eng+0x36d]', () => {
  const FILE = decodeRoP6File(SCRIPT_BYTES, { decompress: (p) => decompressLzmaAlone(p) });
  const seen = { 197: 0, 198: 0 };
  for (const c of FILE.chunks) for (const b of c.blocks) for (const cmd of b.commands) if (cmd.op in seen) seen[cmd.op]++;
  assert.deepEqual(seen, { 197: 6, 198: 131 });
  assert.equal(ROP6_OPCODES[197].park, 1);
  assert.equal(ROP6_OPCODES[198].park, 1);
  assert.equal(hex(at(0x7b0960 + (197 - 64), 1)), '01');
  assert.equal(hex(at(0x7b0960 + (198 - 64), 1)), '01');
});

test('rop6 net: answer policy — unknown throws by name; script lane answers the release; ads are pack-5-only', () => {
  assert.throws(() => answerRoP6Net('Nobody::Nope'), (e) => e instanceof RoP6NetError && e.kind === 'unknown-cb');
  assert.equal(answerRoP6Net('GameScript::GameScript_NetCB').result, 4);
  assert.equal(answerRoP6Net('CashShopMenu::NetCB_IAP_Transaction').owned, true);
  assert.equal(ROP6_NET_REFUSALS.length, 6);
  // no ad SDK survived into this build:
  assert.equal(symByMangled('_ZN18AdPOPcornHandlerD2Ev'), null);
});

// ================= THE GATE =================

test('GATE: save bit order MSB-first — 1<<(7-(id&7)) re-read at BOTH lanes', () => {
  assert.equal(hex(at(0x1501da, 8)), 'c3f1070312fa03f3', 'rsb #7 + lsls 1,r3 @0x1501da (SetBitSwitch mask build)');
  assert.equal(hex(at(0x1501aa, 4)), 'c0f10700', 'rsb #7 @0x1501aa (GetBitSwitch lane)');
  assert.deepEqual([rop6EventBitLoc(47).byte, rop6EventBitLoc(47).mask], [5, 0x01]);
  assert.deepEqual([rop6EventBitLoc(48).byte, rop6EventBitLoc(48).mask], [6, 0x80]);
});

test('GATE: theater bitmap @0x85954c = 84 parked ops (ops 64..250) and every ROP6_OPCODES row agrees byte-for-byte', () => {
  const raw = Tat(0x85954c, 187);
  assert.deepEqual([...new Set(raw)].sort(), [0, 1], 'bytes are strictly 0/1');
  const nonzero = raw.filter((b) => b).length;
  assert.equal(nonzero, 84);
  assert.equal(Object.entries(ROP6_OPCODES).filter(([, r]) => r.park === 1).length, 84);
  for (let op = 64; op <= 250; op++) {
    const r = ROP6_OPCODES[op];
    if (r) assert.equal(r.park, raw[op - 64] ? 1 : 0, `op ${op}`);
  }
});

test('GATE: corpus — independent walk of every chunk: 303,665 / 39,618 / 153 ops; ops 250..252 = 22/449/2', () => {
  const FILE = decodeRoP6File(SCRIPT_BYTES, { decompress: (p) => decompressLzmaAlone(p) });
  let cmds = 0, markerBlocks = 0;
  const hist = {};
  for (const c of FILE.chunks) {
    for (const b of c.blocks) {
      if (b.commands[0] && b.commands[0].op === 1) markerBlocks++;
      for (const cmd of b.commands) { cmds++; hist[cmd.op] = (hist[cmd.op] || 0) + 1; }
    }
  }
  assert.equal(cmds, 303665);
  assert.equal(markerBlocks, 39618, 'op-1 marker blocks == the round-2 figure');
  assert.equal(Object.keys(hist).length, 153);
  assert.equal(Math.max(...Object.keys(hist).map(Number)), 252);
  assert.equal(hist[250], 22);
  assert.equal(hist[251], 449, 'F-dispatch prose said x35 — WRONG; the rows/tests said 449 (G) — bytes confirm 449');
  assert.equal(hist[252], 2, 'F prose said x14 — WRONG; the pinned chunk-5 pair is the only op252 (bytes confirm 2)');
});

test('GATE: the 25 EXACT joins re-compared live — 23 fully clean; 108/110 cite swapped p5 numbers (true: 108->113, 110->115; T237 LoadPreSprite downgraded: 4 args vs p5-249\'s 3)', () => {
  const normW = (w) => ({ i16: 'u16', i8: 'u8', i32: 'u32' }[w] || w);
  const shape = (av) => (av || []).map((x) => `${normW(x[0])}@${x[1]}`).join(',');
  const fails = [];
  let exact = 0;
  for (const [op, r] of Object.entries(ROP6_OPCODES)) {
    if (!r.p5 || !r.p5.exact) continue;
    exact++;
    const p5 = ROP5_OPCODES[r.p5.op];
    if (!p5) { fails.push([Number(op), 'missing']); continue; }
    if (shape(r.av) !== shape(p5.av)) fails.push([Number(op), 'SHAPE', shape(r.av), shape(p5.av)]);
    const p5meths = (p5.calls || []).map((c) => String(c[1]).split('.').pop());
    for (const v of r.p5.via || []) if (!p5meths.includes(v)) fails.push([Number(op), 'P5CALLEE', v]);
  }
  assert.equal(exact, 25);
  assert.deepEqual(fails.map((f) => f[0]), [108, 110], 'only the two Item rows fail the strict callee check');
  // the true pairings, byte-side unchanged (both p5 113/114/115 fetch the same u16@8):
  assert.equal(ROP5_OPCODES[115].n, 'RemoveItemIdx', 'p5 op115 IS RemoveItemIdx — p6 110 should cite it');
  assert.ok(ROP5_OPCODES[113].calls.some((c) => String(c[1]).endsWith('InsertItem')), 'p5 op113 IS the InsertItem+SetShowPopup lane — p6 108 should cite it');
  assert.equal(ROP5_OPCODES[114].n, 'InsertItem');
  assert.equal(shape(ROP6_OPCODES[108].av), shape(ROP5_OPCODES[113].av), 'join 108->113 keeps the shape');
  assert.equal(shape(ROP6_OPCODES[110].av), shape(ROP5_OPCODES[115].av), 'join 110->115 keeps the shape');
});

test('GATE: join fwd claims — callee+shape hold for 231/234 but the strides drift (p6 12 vs p5 4; p6 4 vs p5 8)', () => {
  const FILE = decodeRoP6File(SCRIPT_BYTES, { decompress: (p) => decompressLzmaAlone(p) });
  const f231 = new Set(), f234 = new Set();
  for (const c of FILE.chunks) for (const b of c.blocks) for (const cmd of b.commands) {
    if (cmd.op === 231) f231.add(cmd.fwd);
    if (cmd.op === 234) f234.add(cmd.fwd);
  }
  assert.deepEqual([...f231], [12], 'every shipped op231 is 12-wide (p5 op246: 4)');
  assert.deepEqual([...f234], [4], 'every shipped op234 is 4-wide although its stub fetches a 3rd u16@12 (p5 op249: 8)');
  assert.equal(ROP6_OPCODES[231].fwd, 12);
  assert.equal(ROP6_OPCODES[234].fwd, 4);
});

test('GATE: fold PRESENT as movw/movt immediates — 7 paired sites this binary; LE-u32 really 0 (round-1 artifact; tables.js refusal rationale stale)', () => {
  assert.equal(hex(at(0x1e7db4, 8)), '43f6e752ccf69522', 'movw r2,#0x3de7 + movt r2,#0xca95 @0x1e7db4 (fnReadAndDecodeForRes)');
  const s = Buffer.from(BIN).toString('latin1');
  const mvw = [...s.matchAll(/[\x40-\x4f]\xf6\xe7[\x50-\x5f]/g)].map((m) => m.index);
  const mvt = [...s.matchAll(/\xcc\xf6\x95[\x20-\x2f]/g)].map((m) => m.index);
  const pairs = mvw.filter((w) => mvt.some((t) => t - w >= 0 && t - w <= 8));
  assert.equal(mvw.length, 7);
  assert.equal(mvt.length, 7);
  assert.equal(pairs.length, 7);
  assert.ok(!s.includes('\xe7\x3d\x95\xca'), 'the LE u32 never occurs — which is all round 1 measured');
});

test('GATE: /1/37 +4 over-claim — byte-exact; 5/5 subtype-1 leaves; sentinel payload ends at EOF', () => {
  assert.equal(XLSX.sentinels.length, 4);
  for (const s of XLSX.sentinels) assert.equal(s.claimOver, 4, `sentinel ${s.index}`);
  assert.equal(XLSX.sheets.SET_00.claimOver, 4);
  const last = XLSX.sentinels[3];
  assert.equal(last.index, 37);
  const f = fs.readFileSync(path.join(ROOT, 'public/assets6/blobs/xlsx.png/container.bin'));
  assert.equal(last.fileOffset + 12 + 4, f.length, 'claim runs 4 past EOF but the 4 real bytes end exactly at EOF');
  assert.equal(Buffer.from(f.subarray(last.fileOffset, last.fileOffset + 16)).toString('hex'), '0101010000080000080000 00fcffffff'.replace(' ', ''), 'the 16-byte sentinel record verbatim');
});

test('GATE: PLT refusal RETIRED — order-based .rel.plt map: 0x10e1b8=memset, 0x10e1d0=memcpy; a real blx site proves it', () => {
  const names = pltNameMap();
  assert.equal(names.size, 278, 'PLT0 20 B + 278 x 12 B entries == .plt size');
  assert.equal(secOf('.plt').size, 20 + 12 * 278);
  assert.equal(names.get(0x10e1b8), 'memset');
  assert.equal(names.get(0x10e1d0), 'memcpy');
  assert.equal((0x10e1c0 - (0x10e1a0 - 0)) % 12, 8, '0x10e1c0 is 8 bytes INSIDE memset entry 2 — the round-1 vote decoded mid-entry (hence "btowc")');
  assert.equal(hex(at(0x153570, 4)), 'baf722ee', 'blx #0x10e1b8 @0x153570: InitSaveDGameData really calls memset');
});

test('GATE: the sound sheet + shipped audio agree to the file (12,982); first file is a real mp3', () => {
  const ctl = createRoP6AudioController({ tables: XLSX, soundExists: (n) => AUDIO_FILES.has(n) });
  const r = ctl.resolveSound(1);
  assert.match(r.file, /^audio\/[a-z0-9]+\.mp3$/);
  assert.equal(hex(at(0x13d0ae, 4)), 'd7f8 20e0'.replace(' ', ''), 'ldr r7,[r7,#0x20] — pool base read at @0x13d0ae (SetSoundInfos name lane)');
  const head = fs.readFileSync(path.join(ROOT, 'public/assets6', r.file)).subarray(0, 3);
  assert.equal(Buffer.from(head).toString('hex'), Buffer.from('ID3').toString('hex'));
});

// ================= ROUND 9 (P6-CE): H-CC3 + H-CF3 =================
// Retaining element double: elements are kept by key so the sound-mode and
// UI tests can assert pause/play/src/volume per slot.
function makeRetainingElements() {
  const byKey = new Map();
  const sets = [];
  const calls = [];
  const factory = (meta) => {
    const el = new Proxy({ set: {} }, {
      get(t, p) {
        if (p === 'set') return t.set;
        if (p === 'play') return () => calls.push({ key: meta.key, call: 'play' });
        if (p === 'pause') return () => calls.push({ key: meta.key, call: 'pause' });
        return t.set[p];
      },
      set(t, p, v) { t.set[p] = v; sets.push({ key: meta.key, set: p, value: v }); return true; },
    });
    byKey.set(meta.key, el);
    return el;
  };
  const callsFor = (key, call) => calls.filter((c) => c.key === key && c.call === call);
  return { factory, byKey, sets, callsFor };
}
function cstr(va) {
  let e = va;
  while (BIN[e]) e++;
  return Buffer.from(BIN.subarray(va, e)).toString('latin1');
}

test('P6-CE H-CC3: enterSoundMode snapshots BGM0/FX0 then ChStopAlls — the VOICE stops release the duck, FX2 stops ([p6-AUA])', () => {
  const rec = makeRetainingElements();
  const ctl = createRoP6AudioController({ tables: XLSX, soundExists: (n) => AUDIO_FILES.has(n), createAudioElement: rec.factory });
  ctl.setBusOption(ROP6_BUS_BGM, 50);
  ctl.execute({ k: 'EvtPlaySound', bus: 0, slot: 0, id: 472, target: 100, loop: 255, frames: 0 });
  ctl.execute({ k: 'EvtPlaySound', bus: 1, slot: 0, id: 255, target: 80, loop: 1, frames: 0 });
  ctl.execute({ k: 'EvtPlaySound', bus: 2, slot: 0, id: 472, target: 100, loop: 1, frames: 0 }); // ducks BGM to 70
  ctl.playUISound('event_press_auto_btn'); // phantom FX slot 2 keeps ticking
  assert.equal(rec.callsFor('1:2', 'play').length, 1);
  const snap = ctl.enterSoundMode();
  assert.deepEqual(snap, { bgmId: 472, bgmVol: 70, fxId: 255 }, 'BGM id + ChGetVol(0,0)=70 (ducked stored vol) + FX0 id');
  // [p6-AUA] pins moved (THEATER ChStopAll @T 0x18e25c = ChStopSound @T 0x18e124 over the LEGAL channels): the 6 stops are
  // BGM0, FX0, FX1, FX2, VOICE0, VOICE1 (was ... VOICE2), and each VOICE stop tail-calls SetBgmOriginVol (@T 0x18e1c4):
  // FX slot 1 was just stopped ([+0xfc] = 0 @T 0x18e1ce) and ChFreeSound(2,0) cleared IsPlayingVoice (@T 0x18dc4e), so the
  // VOICE0 stop RELEASES the duck (latch 100 -> stored 100, latch -1 @T 0x18e02c-0x18e034). Old: "the duck latch survives".
  const ops = ctl.callsOf().slice(-8).map((c) => c.op);
  assert.deepEqual(ops, ['soundmode-backup', 'stop', 'stop', 'stop', 'stop', 'stop', 'unduck', 'stop'], 'backup + the 6 legal stops; the VOICE0 stop releases the duck');
  const stops = ctl.callsOf().slice(-7).filter((c) => c.op === 'stop');
  assert.deepEqual(stops.map((c) => [c.bus, c.slot]), [[0, 0], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1]]);
  for (const slots of ctl.channelState()) for (const c of slots) assert.equal(c.id, -1);
  assert.equal(ctl.channelState()[0][0].vol, 100, 'the BGM stored vol is the RESTORED latch (was 70: the duck no longer survives)');
  assert.equal(ctl.channelState()[1][0].vol, 80, 'other stored vols survive the stop-all');
  assert.equal(rec.callsFor('1:2', 'pause').length, 1, 'FX slot 2 is a real channel: ChStopAll stops the UI sound too (was 0)');
  assert.deepEqual(ctl.uiChannelState()[2], { id: -1, loop: false, vol: 100 }, 'the FX2 id cell is freed by its ChStopSound (ChFreeSound @T 0x18dc3e-0x18dc44)');
  assert.equal(ctl.unduckBgm().op, 'unduck-skipped', 'the latch is idle after enter (was: unduck)');
  assert.equal(hex(at(0x168d82, 4)), 'b0f98030', 'ldrsh r3,[r0,#0x80] @0x168d82 — BGM0 id backup read');
  assert.equal(hex(at(0x168d8a, 4)), 'd4f723fc', 'bl ChGetVol @0x168d8a (r6==0: BGM0 vol)');
  assert.equal(hex(at(0x168d96, 4)), 'b2f98630', 'ldrsh r3,[r2,#0x86] @0x168d96 — FX0 id backup read');
  assert.equal(hex(at(0x168d9e, 4)), 'd4f71bff', 'bl ChStopAll @0x168d9e — silence after the snapshot');
});

test('P6-CE H-CC3: previewSound plays looped at the live BGM opt; silent ids stop+re-volume but never throw', () => {
  const rec = makeRetainingElements();
  const ctl = createRoP6AudioController({ tables: XLSX, soundExists: (n) => AUDIO_FILES.has(n), createAudioElement: rec.factory });
  ctl.setBusOption(ROP6_BUS_BGM, 50);
  ctl.enterSoundMode();
  const base = ctl.callsOf().length;
  const played = ctl.previewSound(472);
  assert.equal(played.op, 'play');
  assert.deepEqual([played.bus, played.slot, played.id, played.loop, played.loopOperand, played.volume], [0, 0, 472, true, -1, 50]);
  const seg = ctl.callsOf().slice(base).map((c) => c.op);
  assert.deepEqual(seg, ['stop', 'volume', 'play'], 'ChStopSound(0,0) + ChSetVol(opt) + ChPlaySound(loop -1)');
  assert.equal(ctl.callsOf()[base + 1].target, 50, 'the preview volume is the LIVE BGM option byte (s8 @0x329de)');
  const bgm = rec.byKey.get('bgm');
  assert.equal(bgm.set.loop, true);
  assert.ok(bgm.set.src.includes('audio/s472.mp3'));
  assert.equal(rec.callsFor('bgm', 'play').length, 1);
  // silent ids: the id<0 guard runs NO verbs; engine-rejected ids still ran stop+volume (device order)
  const n0 = ctl.callsOf().length;
  assert.equal(ctl.previewSound(-1).op, 'preview-silent');
  assert.equal(ctl.callsOf().length, n0 + 1, 'guard @0x169ce6-ec returns before any verb');
  for (const [bad, kind] of [[13455, 'sound-id-oob'], [0, 'sound-fileidx0'], [12874, 'download-lane']]) {
    const n1 = ctl.callsOf().length;
    const r = ctl.previewSound(bad);
    assert.equal(r.op, 'preview-silent');
    assert.ok(r.why.includes(kind), `${bad} silences as ${kind}`);
    assert.deepEqual(ctl.callsOf().slice(n1).map((c) => c.op), ['stop', 'volume', 'preview-silent'], 'setvol runs BEFORE the play checks (device order, unlike execute)');
  }
  assert.equal(hex(at(0x169d00, 4)), 'd3f7e6fe', 'bl ChStopSound @0x169d00 — single-slot (0,0), not "all"');
  assert.equal(hex(at(0x169d22, 4)), 'd3f771fd', 'bl ChSetVol @0x169d22');
  assert.equal(hex(at(0x169d3c, 4)), 'd3f7aaff', 'bl ChPlaySound @0x169d3c');
  assert.equal(hex(at(0x169f58, 4)), 'd3f7bafd', 'bl ChStopSound @0x169f58 — OnBtnAction_SoundStop, the CC §7 unread leg');
  assert.equal(hex(at(0x16a002, 4)), 'd3f7e9fd', 'bl ChStopAll @0x16a002 — restore entry');
});

test('P6-CE H-CC3: stopPreview stops BGM0 only; leaveSoundMode restores BGM (setvol+looped) and FX (looped, no setvol)', () => {
  const rec = makeRetainingElements();
  const ctl = createRoP6AudioController({ tables: XLSX, soundExists: (n) => AUDIO_FILES.has(n), createAudioElement: rec.factory });
  ctl.execute({ k: 'EvtPlaySound', bus: 0, slot: 0, id: 472, target: 100, loop: 255, frames: 0 });
  ctl.execute({ k: 'EvtPlaySound', bus: 1, slot: 0, id: 255, target: 80, loop: 1, frames: 0 });
  ctl.enterSoundMode();
  ctl.previewSound(472);
  const n1 = ctl.callsOf().length;
  assert.equal(ctl.stopPreview().op, 'stop', 'stop = ChStopSound(0,0) only, no restore');
  assert.equal(ctl.callsOf().length, n1 + 1);
  assert.equal(ctl.channelState()[0][0].id, -1);
  const n2 = ctl.callsOf().length;
  const back = ctl.leaveSoundMode();
  assert.deepEqual(back, { bgmId: 472, bgmVol: 100, fxId: 255 });
  const seg = ctl.callsOf().slice(n2);
  assert.deepEqual(seg.map((c) => c.op), ['stop', 'stop', 'stop', 'stop', 'stop', 'stop', 'volume', 'play', 'play'], 'ChStopAll + BGM setvol/play + FX play');
  const [bgmPlay, fxPlay] = seg.slice(-2);
  assert.deepEqual([bgmPlay.bus, bgmPlay.id, bgmPlay.loop, bgmPlay.loopOperand, bgmPlay.volume], [0, 472, true, -1, 100]);
  assert.deepEqual([fxPlay.bus, fxPlay.slot, fxPlay.id, fxPlay.loop, fxPlay.loopOperand, fxPlay.volume], [1, 0, 255, true, -1, 80], 'FX restores looped with NO setvol (device quirk, mirrored)');
  assert.ok(!seg.some((c) => c.op === 'volume' && c.bus === 1), 'no FX volume leg in the restore');
  assert.equal(rec.byKey.get('1:0').set.loop, true);
  // leave without enter: ctor-inited (-1,0,-1) backup — stops + two skips
  const fresh = createRoP6AudioController({ tables: XLSX, soundExists: (n) => AUDIO_FILES.has(n) });
  fresh.leaveSoundMode();
  assert.deepEqual(fresh.callsOf().map((c) => c.op), ['stop', 'stop', 'stop', 'stop', 'stop', 'stop', 'restore-skip', 'restore-skip']);
  assert.deepEqual(ROP6_SOUNDMODE.ctorInit, { bgmId: -1, bgmVol: 0, fxId: -1 });
  assert.equal(hex(at(0x16a00a, 4)), '002b10db', 'cmp r3,#0 / blt @0x16a00a — the [0x7e8]>=0 restore guard');
  assert.equal(hex(at(0x16a8fc, 4)), 'fff77afb', 'bl __PlayBackupedSound @0x16a8fc — hide-while-mode-3 site');
});

test('P6-CE H-CF3: SET_03 census + the three settled talk-extras names, each from its guest literal', () => {
  const s = XLSX.sheets.SET_03;
  assert.equal(s.count, ROP6_UI_SOUND_SHEET.count);
  assert.equal(s.stride, ROP6_UI_SOUND_SHEET.stride);
  const rv = new DataView(s.rows.buffer, s.rows.byteOffset, s.rows.byteLength);
  const cell = (r, at, w) => (w === 8 ? rv.getInt8(r * 12 + at) : w === 'u16' ? rv.getUint16(r * 12 + at, true) : rv.getInt16(r * 12 + at, true));
  const seen = new Map(); const dups = []; let empty = 0, filt = 0;
  const slotH = {}; const loopH = {}; const volH = {}; const neg = [];
  for (let r = 0; r < s.count; r++) {
    const name = getRoP6Text(XLSX, rv.getUint32(r * 12, true));
    if (name.length === 0) { empty++; continue; }
    if (name === ROP6_UI_SOUND_SHEET.filter) { filt++; continue; }
    if (seen.has(name)) { dups.push(r); continue; }
    seen.set(name, r);
  }
  assert.equal(empty, 0);
  assert.equal(filt, 0, 'no shipped row is named the "oryStream" filter');
  assert.deepEqual([seen.get('.'), ...dups], [10, 18, 19, 20], 'the 4x "." dup: row 10 wins (std::map first-wins)');
  assert.equal(seen.size, ROP6_UI_SOUND_SHEET.mapped);
  for (let r = 0; r < s.count; r++) { // histograms over ALL rows (dups included, like the sheet)
    const slot = cell(r, 6, 8); const loop = cell(r, 8, 'u16'); const vol = cell(r, 10, 16); const id = cell(r, 4, 16);
    slotH[slot] = (slotH[slot] || 0) + 1; loopH[loop] = (loopH[loop] || 0) + 1; volH[vol] = (volH[vol] || 0) + 1;
    if (id < 0) neg.push(r);
  }
  assert.deepEqual(slotH, { 2: 202, 3: 1 }, 'UI sounds live on the phantom FX slot 2 (+1 slot-3 row)');
  assert.deepEqual(loopH, { 0: 203 }, 'every row is loop 0 -> one-shot via the 0->1 rule');
  assert.deepEqual(volH, { 60: 2, 100: 201 }, 'vol 60 x2 (rows 156/157) + 100 elsewhere');
  assert.deepEqual(neg, [2, 13, 173, 189], 'id<0 rows: silent via the ChPlaySound blt-return');
  // the three settled names: sheet row + guest literal + string bytes
  const pins = [
    [ROP6_UI_SOUNDS.skipOn, 0x15f3a0, false], // add r1,pc @0x15f39c
    [ROP6_UI_SOUNDS.autoToggle, 0x15f5b8, true], // add r1,pc @0x15f5b4
    [ROP6_UI_SOUNDS.itempopShow, 0x18ef66, true], // add r1,pc @0x18ef62
  ];
  for (const [pin, addPc, staged] of pins) {
    const lit = new DataView(BIN.buffer, BIN.byteOffset + pin.literalAt, 4).getUint32(0, true);
    assert.equal(lit, pin.literal, `${pin.name}: literal u32 @0x${pin.literalAt.toString(16)}`);
    assert.equal(addPc + lit, pin.stringAt, `${pin.name}: pc + literal == string address`);
    assert.equal(cstr(pin.stringAt), pin.name, `${pin.name}: NUL-terminated bytes @0x${pin.stringAt.toString(16)}`);
    const r = pin.row;
    assert.equal(getRoP6Text(XLSX, rv.getUint32(r * 12, true)), pin.name);
    assert.deepEqual([cell(r, 4, 16), cell(r, 6, 8), cell(r, 8, 'u16'), cell(r, 10, 16)], [pin.id, pin.slot, pin.loop, pin.vol]);
    if (staged) assert.ok(AUDIO_FILES.has(pin.file), `${pin.name}: ${pin.file} is staged (audible)`);
    else assert.equal(pin.audible, false, `${pin.name}: id -1 is device-silent`);
  }
  assert.equal(hex(at(0x13e0ec, 2)), 'd8b1', 'cbz r0 @0x13e0ec — NULL record returns silently (ui-unknown)');
  assert.equal(hex(at(0x13dc98, 2)), '002a', 'cmp r2,#0 @0x13dc98 — the id<0 silent guard');
  assert.equal(hex(at(0x13dca8, 2)), '39db', 'blt @0x13dca8 — negative ids never reach the media lane');
  assert.equal(hex(at(0x15f386, 2)), '61b1', 'cbz r1 @0x15f386 — SetSkip(0) is silent');
  assert.equal(hex(at(0x15f5a8, 2)), '04b9', 'cbnz r4 @0x15f5a8 — the auto-toggle arg gates only the tick sound');
});

test('P6-CE H-CF3: playUISound — auto ticks on FX2 (a real channel, [p6-AUA]), skip stores-but-silences, unknown is silent, scripts play FX2 too', () => {
  const rec = makeRetainingElements();
  const ctl = createRoP6AudioController({ tables: XLSX, soundExists: (n) => AUDIO_FILES.has(n), createAudioElement: rec.factory });
  ctl.setBusOption(ROP6_BUS_FX, 60);
  const tick = ctl.playUISound('event_press_auto_btn');
  assert.equal(tick.op, 'ui-play');
  assert.deepEqual([tick.id, tick.slot, tick.file, tick.loop, tick.loopOperand, tick.volume], [450, 2, 'audio/s450.mp3', false, 1, 100]);
  // [p6-AUA] pin moved 'stop-void' -> 'stop': FX slot 2 passes ChStopSound's gates (FX gate is slot>2 @T 0x18e148-0x18e15c).
  assert.deepEqual(ctl.callsOf().map((c) => c.op), ['stop', 'ui-volume', 'ui-play'], 'ChStopSound(1,2) is a real stop + ChSetVol store + one-shot play');
  assert.equal(ctl.callsOf()[1].real, 60, 'mix(FX opt 60, vol 100)');
  const ui = rec.byKey.get('1:2');
  assert.equal(ui.set.volume, 0.6);
  assert.equal(ui.set.loop, false);
  assert.ok(ui.set.src.includes('audio/s450.mp3'));
  assert.deepEqual(ctl.uiChannelState()[2], { id: 450, loop: false, vol: 100 });
  assert.ok(!ctl.callsOf().some((c) => c.op === 'duck'), 'bus-1 UI plays never duck');
  const n1 = ctl.callsOf().length;
  const skip = ctl.playUISound('event_press_skip_btn');
  assert.equal(skip.op, 'ui-silent');
  assert.ok(skip.why.includes('id<0'));
  assert.deepEqual(ctl.callsOf().slice(n1).map((c) => c.op), ['stop', 'ui-volume', 'ui-silent'], 'the stop+volume legs run before the silent play check');
  // [p6-AUA] pin moved id 450 -> -1: the real ChStopSound(1,2) frees the FX2 id cell (FX leg tail ChFreeSound @T 0x18e1de ->
  // id cell -1 @T 0x18dc3e-0x18dc44); the silent ChPlaySound (id<0 @T 0x18e31c) writes none.
  assert.deepEqual(ctl.uiChannelState()[2], { id: -1, loop: false, vol: 100 }, 'vol re-stored, id cell freed by the stop (no id write on the silent play)');
  assert.equal(rec.callsFor('1:2', 'play').length, 1, 'skip adds no play call');
  const n2 = ctl.callsOf().length;
  assert.equal(ctl.playUISound('nope-missing').op, 'ui-unknown');
  assert.equal(ctl.callsOf().length, n2 + 1, 'unknown names log one record and touch nothing');
  const pop = ctl.playUISound('popup_item_show');
  assert.deepEqual([pop.op, pop.id, pop.file], ['ui-play', 449, 'audio/s449.mp3']);
  // [p6-AUA] pin moved 'play-refused' -> 'play': the script path plays FX slot 2 too (EvtPlaySound's FX gate is slot>2 @T 0x18e5ee-0x18e606)
  assert.equal(ctl.execute({ k: 'EvtPlaySound', bus: 1, slot: 2, id: 450, target: 100, loop: 1, frames: 0 }).op, 'play', 'the SCRIPT path plays FX slot 2 (78 shipped commands)');
  assert.equal(ctl.execute({ k: 'EvtPlaySound', bus: 1, slot: 3, id: 450, target: 100, loop: 1, frames: 0 }).op, 'play-refused', 'FX slot 3 stays refused (the lone shipped slot-3 command)');
});

test('P6-CE H-CF3: stopChannel mirrors ChStopSound validation — skip cuts VOICE0, illegal slots void ([p6-AUA] FX3/VOICE2), untouched slots stay element-free', () => {
  const rec = makeRetainingElements();
  const ctl = createRoP6AudioController({ tables: XLSX, soundExists: (n) => AUDIO_FILES.has(n), createAudioElement: rec.factory });
  ctl.execute({ k: 'EvtPlaySound', bus: 2, slot: 0, id: 472, target: 100, loop: 1, frames: 0 });
  assert.equal(rec.callsFor('2:0', 'play').length, 1);
  assert.deepEqual(ctl.stopChannel(2, 0), { op: 'stop', bus: 2, slot: 0 }, "skip's ChStopSound(2,0) VOICE cut @0x15f38a-94");
  assert.equal(ctl.channelState()[2][0].id, -1);
  assert.equal(rec.callsFor('2:0', 'pause').length, 1);
  // [p6-AUA] pin moved 'stop-void' -> 'stop' for FX slot 2 (ChStopSound's FX gate is slot>2 @T 0x18e148-0x18e15c); slot 3 voids
  assert.equal(ctl.stopChannel(1, 2).op, 'stop', 'FX slot 2 is a real channel: the UI stop leg stops it');
  assert.equal(ctl.stopChannel(1, 3).op, 'stop-void', 'FX slot 3 returns silently (bne @T 0x18e15c)');
  assert.equal(ctl.stopChannel(2, 2).op, 'stop-void', 'VOICE slot 2 returns silently (@T 0x18e15e-0x18e172)');
  assert.equal(ctl.stopChannel(0, 9).op, 'stop-void');
  assert.equal(ctl.stopChannel(-1, 0).op, 'stop-void', 'negative args return silently too (orrs/bmi @0x13dad0-de)');
  assert.ok(!rec.byKey.has('1:1'), 'no element created yet for FX slot 1');
  assert.equal(ctl.stopChannel(1, 1).op, 'stop');
  assert.ok(!rec.byKey.has('1:1'), 'stopping a NULL-object slot creates no element (cbz @0x13db2e)');
});



