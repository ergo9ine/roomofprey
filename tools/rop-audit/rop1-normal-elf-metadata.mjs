// ELF metadata only. Never load, relocate, import or execute a guest/runtime.
// NativePack1 keeps exact defined symbol names and BASE + raw st_value, without
// demangling or stripping Thumb tags; this independent parser preserves that ABI.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const BASE = 0x10000000, MAP_BYTES = 0x100000, MAX_BYTES = 4 * 1024 * 1024;
export const NORMAL_NATIVE_FUNCTIONS = Object.freeze([
  'AndroidInit_initGlobal', 'DM_Initialize', 'HF_Initialize', 'MainFrame_Initialize', 'loadCommon',
  'LoadFrame_loadtitleBack', 'TitleFrame_Initialize', 'TitleFrame_SetElementFunc',
  'MainFrame_Null', 'TitleFrame_Render', 'TitleFrame_KeyPressed', 'MenuFrame_Render', 'MenuFrame_KeyPressed',
  'NewGame_Render', 'NewGame_KeyPressed', 'NewGameSub_Render', 'NewGameSub_KeyPressed',
  'LoadFrame_Process', 'LoadFrame_Render', 'MainFrame_NullKey',
  'EventMgr_Render', 'EventMgr_KeyPressed', 'GameFrame_Process', 'GameFrame_Render', 'GameFrame_KeyPressed',
  'MainFrame_Process', 'MainFrame_Render', 'MainFrame_KeyPressed', 'MainFrame_KeyReleased',
  'EventMgr_isSelectPopup', 'EventMgr_isTalkState', 'EventMgr_isNtPopup', 'getCameraState',
  'MenuFrame_Finalize', 'MI_LoadImageAll', 'onMsgLoadMap', 'onMsgMapLoaded', 'LoadFrame_setLoadWhat',
  '_ZN14AndroidService17startFullScreenAdEv',
]);
// Minimum named-read extents, not fabricated declarations or an ELF size oracle.
export const NORMAL_NATIVE_GLOBALS = Object.freeze({
  _bInGame: 1, _curMapNum: 1, _mapToLoad: 1, _loadWhat: 4, _loadStep: 4, mainFrame: 4,
  _imgNoteTitle: 8, _bSkipEvent: 1, _curScrToken: 12, _queue: 16, _iSubSel: 1, _iMaxSel: 1,
  _isFileExist: 1, nBASE_Process: 4, nBASE_Render: 4, nBASE_KeyPressed: 4,
  _mainMenu: 4, _subMenu: 4, _switchChar: 7, _switchKeyword: 21, _switchQuest: 14,
  _switchEvent: 27, _switchMap: 60, _switchUnder: 3, _switchNPC: 143,
  _switchEnd: 3, _useData: 3, _bag: 15, _cntClear: 1, _idxEdgeMap: 4,
});
const required = new Set([...NORMAL_NATIVE_FUNCTIONS, ...Object.keys(NORMAL_NATIVE_GLOBALS)]);
const decoder = new TextDecoder('utf-8', { fatal: true });
const powerOfTwo = n => n === 0 || n > 0 && (n & (n - 1)) === 0;

/** Input must be the already admitted, saved original ELF Buffer, not a path.
 * Caller binds guest_sha256 to its immutable original inventory/GUEST_SHA.
 * This function reads ELF32 LE ARM section/program/symbol metadata only.
 */
export function deriveNormalNativeSymbols(bytes) {
  assert.ok(Buffer.isBuffer(bytes), 'Saved guest Buffer required');
  assert.ok(!(typeof SharedArrayBuffer !== 'undefined' && bytes.buffer instanceof SharedArrayBuffer), 'No concurrently mutable shared guest');
  assert.ok(bytes.length >= 52 && bytes.length <= MAX_BYTES, 'Bounded ELF byte length');
  const span = (at, size, what) => { assert.ok(Number.isSafeInteger(at) && Number.isSafeInteger(size)
    && at >= 0 && size >= 0 && at + size <= bytes.length, 'ELF bounded ' + what); };
  const u16 = at => { span(at, 2, 'u16'); return bytes.readUInt16LE(at); };
  const u32 = at => { span(at, 4, 'u32'); return bytes.readUInt32LE(at); };
  assert.equal(bytes.subarray(0, 4).toString('hex'), '7f454c46', 'ELF magic');
  assert.equal(bytes[4], 1, 'ELF32'); assert.equal(bytes[5], 1, 'Little-endian ELF'); assert.equal(bytes[6], 1, 'ELF identification version');
  assert.ok([0, 3, 97].includes(bytes[7]), 'Recognized ARM ELF OS ABI');
  assert.equal(u16(16), 3, 'Original shared ET_DYN guest'); assert.equal(u16(18), 40, 'EM_ARM'); assert.equal(u32(20), 1, 'ELF header version');
  assert.equal(u16(40), 52, 'ELF32 header extent');
  const phoff = u32(28), shoff = u32(32), phsize = u16(42), phnum = u16(44), shsize = u16(46), shnum = u16(48), shstrings = u16(50);
  assert.equal(phsize, 32, 'ELF32 program header extent'); assert.ok(phnum > 0 && phnum <= 128, 'No absent/extended/unbounded program headers');
  assert.equal(shsize, 40, 'ELF32 section header extent'); assert.ok(shnum > 0 && shnum <= 1024, 'No absent/extended/unbounded section headers');
  assert.ok(shstrings > 0 && shstrings < shnum, 'Bounded section-name table');
  assert.ok(phoff >= 52 && shoff >= 52, 'Header tables outside ELF header');
  span(phoff, phsize * phnum, 'program headers'); span(shoff, shsize * shnum, 'section headers');
  const sections = Array.from({ length: shnum }, (_, index) => {
    const at = shoff + index * 40;
    const s = { index, name_offset: u32(at), type: u32(at + 4), flags: u32(at + 8), address: u32(at + 12),
      offset: u32(at + 16), size: u32(at + 20), link: u32(at + 24), info: u32(at + 28), alignment: u32(at + 32), entry_size: u32(at + 36) };
    assert.ok(powerOfTwo(s.alignment), 'ELF section alignment');
    if (s.type !== 8) span(s.offset, s.size, 'section bytes');
    else assert.ok(s.offset <= bytes.length, 'ELF NOBITS file anchor');
    if (s.flags & 2) assert.ok(s.address + s.size <= MAP_BYTES, 'ALLOC section within existing guest map');
    return s;
  });
  assert.deepEqual(Object.values(sections[0]), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'Ordinary zero NULL section/no extended indexes');
  const loads = [];
  for (let index = 0; index < phnum; index++) {
    const at = phoff + index * 32, p = { type: u32(at), offset: u32(at + 4), address: u32(at + 8),
      file_size: u32(at + 16), memory_size: u32(at + 20), flags: u32(at + 24), alignment: u32(at + 28) };
    span(p.offset, p.file_size, 'program bytes'); assert.ok(powerOfTwo(p.alignment), 'ELF program alignment');
    if (p.type === 1) {
      assert.ok(p.file_size <= p.memory_size && p.address + p.memory_size <= MAP_BYTES, 'PT_LOAD guest map extent');
      if (p.alignment > 1) assert.equal(p.offset % p.alignment, p.address % p.alignment, 'PT_LOAD file/virtual alignment');
      loads.push(p);
    }
  }
  assert.ok(loads.length > 0, 'Original mapped PT_LOAD required');
  const cstring = (table, offset, cap = 2048) => {
    assert.equal(table.type, 3, 'Linked STRTAB'); assert.ok(offset >= 0 && offset < table.size, 'String offset inside table');
    const start = table.offset + offset, end = bytes.indexOf(0, start);
    assert.ok(end >= start && end < table.offset + table.size && end - start <= cap, 'Bounded terminated ELF string');
    return decoder.decode(bytes.subarray(start, end));
  };
  assert.equal(sections[shstrings].type, 3, 'Section names STRTAB');
  for (const section of sections) section.name = cstring(sections[shstrings], section.name_offset, 512);
  const dynamic = sections.filter(s => s.name === '.dynsym');
  assert.equal(dynamic.length, 1, 'One exact .dynsym section as NativePack1'); assert.equal(dynamic[0].type, 11, '.dynsym type');
  const definitions = new Map(); let symbol_records = 0, symbol_tables = 0;
  for (const table of sections.filter(s => s.type === 2 || s.type === 11)) {
    symbol_tables++; assert.ok(symbol_tables <= 8, 'Bounded symbol table count');
    assert.equal(table.entry_size, 16, 'ELF32 symbol record extent'); assert.equal(table.size % 16, 0, 'Complete symbol records');
    assert.ok(table.link > 0 && table.link < sections.length && sections[table.link].type === 3, 'Symbol table linked STRTAB');
    const seen = new Set(); const count = table.size / 16;
    assert.ok(count > 0 && symbol_records + count <= 50000, 'Bounded symbol census'); symbol_records += count;
    for (let index = 0; index < count; index++) {
      const at = table.offset + index * 16, name = cstring(sections[table.link], u32(at));
      const value = u32(at + 4), size = u32(at + 8), info = bytes[at + 12], other = bytes[at + 13], section_index = u16(at + 14);
      if (!name || section_index === 0 || section_index >= 0xff00) continue; // Same defined-name rule as pyelftools NativePack1; exclude special SHN strings.
      assert.ok(section_index < sections.length, 'Defined symbol section index');
      if (!required.has(name)) continue;
      assert.ok(!seen.has(name), 'Duplicate required symbol within one table'); seen.add(name);
      const record = { name, offset: value, size, type: info & 15, binding: info >>> 4, visibility: other, section_index };
      const previous = definitions.get(name);
      if (previous) assert.deepEqual(record, previous, 'Conflicting required symbol across tables');
      else definitions.set(name, record);
    }
  }
  const extent = (record, code) => {
    const s = sections[record.section_index], offset = code ? record.offset - (record.offset & 1) : record.offset;
    assert.ok(record.size > 0 && offset >= s.address && offset + record.size <= s.address + s.size, 'Required symbol inside declared section extent');
    assert.ok(s.flags & 2, 'Required symbol in ALLOC section');
    assert.ok(loads.some(p => offset >= p.address && offset + record.size <= p.address + p.memory_size
      && (code ? (p.flags & 1) : (p.flags & 2))), 'Required function/state inside executable/writable PT_LOAD');
    if (s.type === 1) assert.ok(loads.some(p => offset >= p.address && offset + record.size <= p.address + p.file_size
      && s.offset + offset - s.address === p.offset + offset - p.address
      && (code ? (p.flags & 1) : (p.flags & 2))), 'Required PROGBITS bytes match mapped PT_LOAD file range');
    if (code) { assert.equal(s.type, 1, 'Function PROGBITS'); assert.ok(s.flags & 4, 'Function executable section');
      assert.equal(offset % (record.offset & 1 ? 2 : 4), 0, 'ARM/Thumb code address alignment'); }
    else assert.ok(s.type === 1 || s.type === 8, 'State PROGBITS/NOBITS');
    assert.ok(BASE + record.offset <= 0xffffffff, 'BASE plus raw st_value address');
    return offset;
  };
  const functions = {}, globals = {}, symbols = {};
  for (const name of NORMAL_NATIVE_FUNCTIONS) {
    const r = definitions.get(name); assert.ok(r, 'Missing exact required function: ' + name); assert.equal(r.type, 2, 'Required STT_FUNC: ' + name);
    const code_offset = extent(r, true);
    functions[name] = { address: BASE + r.offset, offset: r.offset, code_address: BASE + code_offset, code_offset,
      size: r.size, thumb: Boolean(r.offset & 1), section_index: r.section_index };
    symbols[name] = BASE + r.offset;
  }
  for (const [name, minimum] of Object.entries(NORMAL_NATIVE_GLOBALS)) {
    const r = definitions.get(name); assert.ok(r, 'Missing exact required global: ' + name); assert.equal(r.type, 1, 'Required STT_OBJECT: ' + name);
    assert.ok(r.size >= minimum, 'Declared global supports all named reads: ' + name); extent(r, false);
    globals[name] = { address: BASE + r.offset, offset: r.offset, size: r.size, section_index: r.section_index };
    symbols[name] = BASE + r.offset;
  }
  return { schema: 'rop1-normal-native-elf-symbols-v1', guest_sha256: createHash('sha256').update(bytes).digest('hex'),
    guest_bytes: bytes.length, base: BASE, map_bytes: MAP_BYTES, elf_class: 32, little_endian: true, machine: 'EM_ARM',
    section_count: sections.length, program_count: phnum, symbol_tables, symbol_records, functions, globals, symbols,
    symbol_policy: 'exact defined names; identical cross-table definitions only; raw Thumb-tagged st_value preserved; no demangle/alias/loader execution' };
}
