import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { deriveNormalNativeSymbols, NORMAL_NATIVE_FUNCTIONS, NORMAL_NATIVE_GLOBALS } from '../tools/rop-audit/rop1-normal-elf-metadata.mjs';

// Synthetic metadata only: zero instruction/data payloads, never a runnable guest.
function fixture({ secondTable = false, extra = [] } = {}) {
  const b = Buffer.alloc(0x8000), phoff = 52, shoff = 0x7000;
  const u16 = (at, value) => b.writeUInt16LE(value, at);
  const u32 = (at, value) => b.writeUInt32LE(value, at);
  b.set([0x7f, 0x45, 0x4c, 0x46, 1, 1, 1], 0);
  u16(16, 3); u16(18, 40); u32(20, 1); u32(28, phoff); u32(32, shoff);
  u16(40, 52); u16(42, 32); u16(44, 2); u16(46, 40); u16(48, secondTable ? 7 : 6); u16(50, 5);
  const program = (index, values) => values.forEach((value, word) => u32(phoff + index * 32 + word * 4, value));
  program(0, [1, 0x2000, 0x2000, 0, 0x1000, 0x1000, 5, 0x1000]);
  program(1, [1, 0x3000, 0x6000, 0, 0, 0x2000, 6, 0x1000]);
  const records = [null];
  NORMAL_NATIVE_FUNCTIONS.forEach((name, index) => records.push({ name, value: 0x2000 + index * 16, size: 8, info: 0x12, section: 1 }));
  Object.entries(NORMAL_NATIVE_GLOBALS).forEach(([name, minimum], index) => records.push({ name, value: 0x6000 + index * 0x100, size: Math.max(minimum, name === 'mainFrame' ? 64 : minimum), info: 0x11, section: 2 }));
  records.push(...extra);
  let strings = '\0'; const offsets = new Map();
  for (const r of records.filter(Boolean)) if (!offsets.has(r.name)) { offsets.set(r.name, Buffer.byteLength(strings)); strings += r.name + '\0'; }
  b.write(strings, 0x800);
  const recordOffsets = new Map();
  const writeRecords = at => records.forEach((r, index) => {
    if (!r) return;
    const record = at + index * 16;
    u32(record, offsets.get(r.name)); u32(record + 4, r.value); u32(record + 8, r.size);
    b[record + 12] = r.info; b[record + 13] = 0; u16(record + 14, r.section);
    if (at === 0x200 && !recordOffsets.has(r.name)) recordOffsets.set(r.name, record);
  });
  writeRecords(0x200); if (secondTable) writeRecords(0x6100);
  const names = '\0.text\0.bss\0.dynsym\0.dynstr\0.shstrtab\0.symtab\0';
  b.write(names, 0x6000);
  const section = (index, name, values) => {
    u32(shoff + index * 40, name ? names.indexOf(name + '\0') : 0);
    values.forEach((value, word) => u32(shoff + index * 40 + 4 + word * 4, value));
  };
  section(1, '.text', [1, 6, 0x2000, 0x2000, 0x1000, 0, 0, 4, 0]);
  section(2, '.bss', [8, 3, 0x6000, 0x3000, 0x2000, 0, 0, 4, 0]);
  section(3, '.dynsym', [11, 0, 0, 0x200, records.length * 16, 4, 1, 4, 16]);
  section(4, '.dynstr', [3, 0, 0, 0x800, Buffer.byteLength(strings), 0, 0, 1, 0]);
  section(5, '.shstrtab', [3, 0, 0, 0x6000, Buffer.byteLength(names), 0, 0, 1, 0]);
  if (secondTable) section(6, '.symtab', [2, 0, 0, 0x6100, records.length * 16, 4, 1, 4, 16]);
  return { b, phoff, shoff, records, recordOffsets, section: index => shoff + index * 40, u16, u32 };
}

test('synthetic exact-name census is pure and preserves extents', () => {
  const f = fixture(), before = Buffer.from(f.b), out = deriveNormalNativeSymbols(f.b);
  assert.deepEqual(f.b, before);
  assert.equal(out.schema, 'rop1-normal-native-elf-symbols-v1');
  assert.equal(out.guest_sha256, createHash('sha256').update(before).digest('hex'));
  assert.equal(out.guest_bytes, before.length); assert.equal(out.base, 0x10000000);
  assert.equal(out.map_bytes, 0x100000); assert.equal(out.machine, 'EM_ARM');
  assert.equal(out.elf_class, 32); assert.equal(out.little_endian, true);
  assert.deepEqual(Object.keys(out.functions), [...NORMAL_NATIVE_FUNCTIONS]);
  assert.deepEqual(Object.keys(out.globals), Object.keys(NORMAL_NATIVE_GLOBALS));
  assert.equal(out.globals.mainFrame.size, 64);
  assert.equal(out.functions.GameFrame_Render.size, 8);
  assert.equal(out.symbol_tables, 1); assert.equal(out.symbol_records, f.records.length);
});

test('Thumb code tag is retained for pointers but removed for trace PC', () => {
  const f = fixture(), at = f.recordOffsets.get('GameFrame_Render'), offset = f.b.readUInt32LE(at + 4);
  f.u32(at + 4, offset | 1);
  const r = deriveNormalNativeSymbols(f.b).functions.GameFrame_Render;
  assert.equal(r.offset, offset | 1); assert.equal(r.address, 0x10000000 + (offset | 1));
  assert.equal(r.code_offset, offset); assert.equal(r.code_address, 0x10000000 + offset);
  assert.equal(r.thumb, true);
});

test('odd object addresses are not mistaken for Thumb tags', () => {
  const f = fixture(), at = f.recordOffsets.get('_bInGame'); f.u32(at + 4, 0x6001);
  const out = deriveNormalNativeSymbols(f.b);
  assert.equal(out.globals._bInGame.offset, 0x6001); assert.equal(out.symbols._bInGame, 0x10006001);
});

test('identical definitions across dynsym and symtab are accepted', () => {
  const f = fixture({ secondTable: true }); const out = deriveNormalNativeSymbols(f.b);
  assert.equal(out.symbol_tables, 2); assert.equal(out.symbol_records, f.records.length * 2);
});

test('conflicting cross-table definitions are rejected instead of overwrite', () => {
  const f = fixture({ secondTable: true }), first = f.recordOffsets.get('GameFrame_Render');
  f.u32(0x6100 + first - 0x200 + 4, f.b.readUInt32LE(first + 4) + 4);
  assert.throws(() => deriveNormalNativeSymbols(f.b), /Conflicting required symbol/);
});

test('duplicate required name within a table is rejected', () => {
  const f = fixture({ extra: [{ name: 'GameFrame_Render', value: 0x2000, size: 8, info: 0x12, section: 1 }] });
  assert.throws(() => deriveNormalNativeSymbols(f.b), /Duplicate required symbol/);
});

test('different exact names may share an address, with no invented aliases', () => {
  const f = fixture(), a = f.recordOffsets.get('MainFrame_Null'), b = f.recordOffsets.get('MainFrame_NullKey');
  f.u32(b + 4, f.b.readUInt32LE(a + 4));
  const out = deriveNormalNativeSymbols(f.b);
  assert.equal(out.symbols.MainFrame_Null, out.symbols.MainFrame_NullKey);
  assert.equal(out.symbols.startFullScreenAd, undefined);
});

test('required symbol declarations reject undefined, special and out-of-range indexes', () => {
  for (const [index, pattern] of [[0, /Missing exact required function/], [0xfff1, /Missing exact required function/], [100, /Defined symbol section index/]]) {
    const f = fixture(); f.u16(f.recordOffsets.get('GameFrame_Render') + 14, index);
    assert.throws(() => deriveNormalNativeSymbols(f.b), pattern);
  }
});

test('required symbols must retain function/object type and named read extents', () => {
  let f = fixture(); f.b[f.recordOffsets.get('GameFrame_Render') + 12] = 0x11;
  assert.throws(() => deriveNormalNativeSymbols(f.b), /Required STT_FUNC/);
  f = fixture(); f.b[f.recordOffsets.get('_bInGame') + 12] = 0x12;
  assert.throws(() => deriveNormalNativeSymbols(f.b), /Required STT_OBJECT/);
  f = fixture(); f.u32(f.recordOffsets.get('_switchNPC') + 8, 142);
  assert.throws(() => deriveNormalNativeSymbols(f.b), /Declared global supports all named reads/);
});

test('required functions must be aligned, sized and inside executable mapped sections', () => {
  const mutations = [
    [f => f.u32(f.recordOffsets.get('GameFrame_Render') + 4, 0x2002), /ARM\/Thumb code address alignment/],
    [f => f.u32(f.recordOffsets.get('GameFrame_Render') + 8, 0), /Required symbol inside declared section extent/],
    [f => f.u32(f.recordOffsets.get('GameFrame_Render') + 4, 0x2ffc), /Required symbol inside declared section extent/],
    [f => f.u32(f.section(1) + 8, 2), /Function executable section/],
    [f => f.u32(f.phoff + 24, 4), /executable\/writable PT_LOAD/],
  ];
  for (const [mutate, pattern] of mutations) { const f = fixture(); mutate(f); assert.throws(() => deriveNormalNativeSymbols(f.b), pattern); }
});

test('required state must be writable mapped PROGBITS or NOBITS', () => {
  let f = fixture(); f.u32(f.phoff + 32 + 24, 4);
  assert.throws(() => deriveNormalNativeSymbols(f.b), /executable\/writable PT_LOAD/);
  f = fixture(); f.u32(f.recordOffsets.get('_bInGame') + 4, 0x9000);
  assert.throws(() => deriveNormalNativeSymbols(f.b), /Required symbol inside declared section extent/);
});

test('PROGBITS code bytes must exist in the matching PT_LOAD file mapping', () => {
  let f = fixture(); f.u32(f.phoff + 16, 16);
  assert.throws(() => deriveNormalNativeSymbols(f.b), /PROGBITS bytes match mapped PT_LOAD file range/);
  f = fixture(); f.u32(f.section(1) + 16, 0x3000);
  assert.throws(() => deriveNormalNativeSymbols(f.b), /PROGBITS bytes match mapped PT_LOAD file range/);
});

test('strict input types and file bounds reject malformed bytes', () => {
  for (const bytes of [null, new Uint8Array(52), Buffer.alloc(51), Buffer.alloc(4 * 1024 * 1024 + 1)]) assert.throws(() => deriveNormalNativeSymbols(bytes));
  if (typeof SharedArrayBuffer !== 'undefined') assert.throws(() => deriveNormalNativeSymbols(Buffer.from(new SharedArrayBuffer(100))), /shared guest/);
  let f = fixture(); f.u32(32, 0xfffffff0); assert.throws(() => deriveNormalNativeSymbols(f.b), /bounded section headers/);
  f = fixture(); f.u32(f.section(4) + 16, f.b.length - 1); assert.throws(() => deriveNormalNativeSymbols(f.b), /bounded section bytes/);
  f = fixture(); f.u32(f.phoff + 16, 0xffffffff); assert.throws(() => deriveNormalNativeSymbols(f.b), /bounded program bytes/);
});

test('ELF ABI and nonextended header layout are explicitly checked', () => {
  const mutations = [
    f => { f.b[0] = 0; }, f => { f.b[4] = 2; }, f => { f.b[5] = 2; }, f => { f.b[6] = 2; },
    f => { f.b[7] = 99; }, f => f.u16(16, 2), f => f.u16(18, 183), f => f.u32(20, 2),
    f => f.u16(40, 64), f => f.u16(42, 64), f => f.u16(44, 0xffff), f => f.u16(46, 64),
    f => f.u16(48, 0), f => f.u16(50, 0xffff), f => f.u32(f.shoff + 20, 6),
    f => f.u32(f.section(1) + 32, 3), f => f.u32(f.phoff + 28, 3),
    f => f.u32(f.phoff + 4, 0x2004), f => f.u32(f.phoff + 20, 0x200000),
  ];
  for (const mutate of mutations) { const f = fixture(); mutate(f); assert.throws(() => deriveNormalNativeSymbols(f.b)); }
});

test('symbol tables and bounded strings cannot supply ambiguous metadata', () => {
  const mutations = [
    f => f.u32(f.section(3) + 36, 24), f => f.u32(f.section(3) + 20, 17),
    f => f.u32(f.section(3) + 24, 1), f => f.u32(f.section(3) + 4, 2),
    f => f.u32(f.recordOffsets.get('GameFrame_Render'), 0xffffffff),
    f => { f.b[0x800 + f.b.readUInt32LE(f.recordOffsets.get('GameFrame_Render'))] = 0xff; },
    f => { f.b.fill(65, 0x800, 0x800 + f.b.readUInt32LE(f.section(4) + 20)); },
  ];
  for (const mutate of mutations) { const f = fixture(); mutate(f); assert.throws(() => deriveNormalNativeSymbols(f.b)); }
});

test('parser imports only assertion and hash primitives, never a runtime or filesystem', () => {
  const source = fs.readFileSync(new URL('../tools/rop-audit/rop1-normal-elf-metadata.mjs', import.meta.url), 'utf8');
  const imports = [...source.matchAll(/^import .* from '([^']+)';$/gm)].map(match => match[1]);
  assert.deepEqual(imports, ['node:assert/strict', 'node:crypto']);
  assert.doesNotMatch(source, /\b(?:exec|spawn|Worker|Unicorn|NativePack1|import)\s*\(/);
});

test('original saved guest metadata has exact defined owners, paint and ad-service symbols', context => {
  const file = new URL('../.analysis/rop4/native/libroomofprey1.arm32', import.meta.url);
  if (!fs.existsSync(file)) { context.skip('Original saved guest absent; synthetic metadata checks still run'); return; }
  const bytes = fs.readFileSync(file), before = Buffer.from(bytes), out = deriveNormalNativeSymbols(bytes);
  assert.equal(out.guest_sha256, 'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930');
  assert.equal(out.guest_bytes, 951498); assert.deepEqual(bytes, before);
  assert.equal(out.section_count, 30); assert.equal(out.program_count, 5);
  assert.equal(out.symbol_tables, 2); assert.equal(out.symbol_records, 5442);
  assert.deepEqual(out.functions.GameFrame_Render, { address: 0x1003dad4, offset: 0x3dad4, code_address: 0x1003dad4, code_offset: 0x3dad4, size: 68, thumb: false, section_index: 7 });
  assert.equal(out.functions._ZN14AndroidService17startFullScreenAdEv.offset, 416084);
  assert.equal(out.functions._ZN14AndroidService17startFullScreenAdEv.size, 60);
  assert.equal(out.globals.nBASE_Process.offset, 587136);
  assert.equal(out.globals.nBASE_Render.offset, 587152);
  assert.equal(out.globals.nBASE_KeyPressed.offset, 587112);
  for (const name of ['nBASE_Process', 'nBASE_Render', 'nBASE_KeyPressed']) assert.equal(out.globals[name].size, 4);
  assert.equal(out.globals._bInGame.offset, 535007); // An odd object, not a Thumb-tagged code pointer.
  assert.equal(out.symbols._bInGame, 0x100829df);
});
