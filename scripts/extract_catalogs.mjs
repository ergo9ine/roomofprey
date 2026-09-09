/** Build public/assets/catalogs.json from exact native catalog records.
 *
 * Native CSV framing (ARM, verified):
 * - CSV_getOffset (0x4a744): row start = sum_{k<rowId} (u16LE rowSize[k] + 2).
 *   RowId 0 returns 0. Every i/RDI* record is a concatenation of
 *   [u16LE rowSize][rowSize bytes] with exact EOF and zero trailing bytes.
 * - CSV_getText(group,row,byteOffset,stringIndex): base = CSV table[group];
 *   pointer = base + rowStart + byteOffset, then skip stringIndex
 *   length-prefixed strings (each skip adds u8 length + 1). The returned
 *   pointer addresses the length byte of the selected string.
 * - CSV_getByte(group,row,byteOffset): signed byte (ldrsb) at
 *   base + rowStart + byteOffset.
 *
 * Proven group callers (all ARM, this APK):
 * - group 0 i/RDI0 (71 rows): ItemData_getName (0,id,4,0),
 *   ItemData_getDsc (0,id,4,1), ItemData_getMixIdx byte 2,
 *   ItemData_getDisAsmIdx byte 3.
 *   Layout: [u16 len][i8 mixIdx @2][i8 disAsmIdx @3][u8 nameLen @4]
 *   [name][u8 dscLen][dsc].
 * - group 1 i/RDI1 (18 rows): EndData_getTitle (1,id,2,0),
 *   EndData_getOutline (1,id,2,1), EndData_getDsc (1,id,2,2).
 *   Layout: [u16 len][u8 titleLen @2][title][u8 outlineLen][outline]
 *   [u8 dscLen][dsc].
 * - group 2 i/RDI2 (12 rows): ItemData_getMixedItemIdx(slot) byte slot+2,
 *   ItemData_getMixedResultIdx byte 4.
 *   Layout: [u16 len][i8 in0 @2][i8 in1 @3][i8 result @4][i8 raw3 @5].
 *   raw3 is preserved verbatim (11x 0xFF, 1x 0x34); role unidentified.
 * - group 3 i/RDI3 (12 rows): ItemData_getItemIdxDisAsm(slot) byte slot+2.
 *   Layout: [u16 len][i8 slot0 @2][i8 slot1 @3][u8 raw2 @5? base+4].
 *   raw byte at base+4 preserved verbatim (all 0xFF here); role unidentified.
 * - group 4 i/RDI4 (11 rows): CharInfo_getName (4,id,5,0),
 *   CharInfo_getJob (4,id,5,1), CharInfo_getSkill (4,id,5,2),
 *   CharInfo_getSex byte 2 (signed), CharInfo_getHeight byte 3 (&0xff),
 *   CharInfo_getWeight byte 4 (&0xff).
 *   Layout: [u16 len][i8 sex @2][u8 height @3][u8 weight @4][u8 nameLen @5]
 *   [name][u8 jobLen][job][u8 skillLen][skill].
 * - group 5 i/RDI5 (25 rows, NOT truncated to 11 names):
 *   CharListInfo_getDsc (5,id,3,0), CharListInfo_getProfile byte 2.
 *   Layout: [u16 len][i8 profile @2][u8 dscLen @3][dsc].
 * - group 6 native selection is i/RDI6_touch (80 rows):
 *   ItemData_loadItemData (0x4aa40) formats "i/RDI%d" for 0..5 via "%s%d"
 *   with base "i/RDI", then unconditionally loads "i/RDI6_touch" into slot 6.
 *   KeywordData_getSubject (6,id,3,0), KeywordData_getDsc (6,id,3,1),
 *   KeywordData_getCategory byte 2.
 *   Layout: [u16 len][i8 category @2][u8 subjectLen @3][subject]
 *   [u8 dscLen][dsc]. i/RDI6 (non-touch, 80 rows) is preserved in
 *   provenance as the unselected original variant.
 * - t/RTGM (487B, 34 entries): [u16 totalSize][u16 count][u16 offsets[count]]
 *   [NUL-terminated CP949 strings]. Entry 28 at offset 405 is "키워드 입수".
 *
 * Defaults read .analysis/records/*.bin plus public/assets/manifest.json
 * for provenance. Exact sizes, SHA256, row counts, offsets and EOF are
 * verified before anything is written. CP949 strings are decoded with
 * TextDecoder('euc-kr', fatal) (WHATWG euc-kr is windows-949/CP949) and
 * stored verbatim with no rewriting. Unknown columns are preserved as
 * raw fields, never discarded. No network, no dependencies beyond
 * node:fs/path/crypto. Raw binaries never ship; only derived JSON ships.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FORMAT = 'roomofprey-catalogs-v1';

const EXPECTED = {
  0: { file: '0008-004d506c.bin', recordIndex: 8, name: 'i/RDI0', size: 2497, sha256: '3e26fe25e4ab0dacf4cfa774927cfce04aad5a8bf140d4cf7d51e8cf67e80ebd', headerOffset: 4858, payloadOffset: 4866, rows: 71 },
  1: { file: '0009-004d506d.bin', recordIndex: 9, name: 'i/RDI1', size: 2173, sha256: '5ff127a46d63adb52718af2a43eebbce12819ab74851839d3ed3f3518e3cb527', headerOffset: 7363, payloadOffset: 7371, rows: 18 },
  2: { file: '0010-004d506e.bin', recordIndex: 10, name: 'i/RDI2', size: 72, sha256: '43d60a03a095a500c73d43fc459d473da10fad0618054939708ee632affacb33', headerOffset: 9544, payloadOffset: 9552, rows: 12 },
  3: { file: '0011-004d506f.bin', recordIndex: 11, name: 'i/RDI3', size: 60, sha256: '66ce6790f5ee479fc6e3a2bde3caa4dc8ed1daa88b771cf7353ce76542ae5c9c', headerOffset: 9624, payloadOffset: 9632, rows: 12 },
  4: { file: '0012-004d5070.bin', recordIndex: 12, name: 'i/RDI4', size: 267, sha256: '46ffa09ba17ed6769173804c34f25d7dcd74902e92588f9732c92bdd74eaeac8', headerOffset: 9692, payloadOffset: 9700, rows: 11 },
  5: { file: '0013-004d5071.bin', recordIndex: 13, name: 'i/RDI5', size: 1091, sha256: 'f18044a97880d11c23f6eeef796864959b867e6ccc801d3845928a19dbc73217', headerOffset: 9967, payloadOffset: 9975, rows: 25 },
  6: { file: '0015-a6846914.bin', recordIndex: 15, name: 'i/RDI6_touch', size: 12742, sha256: '6327f44e6b7c7e62e602529cc51aa2a953befff42e2789a940095a77c027a9f5', headerOffset: 23808, payloadOffset: 23816, rows: 80 },
  '6base': { file: '0014-004d5072.bin', recordIndex: 14, name: 'i/RDI6', size: 12734, sha256: '2bb30d1176d1c2d399a13ff527052007c2de4fd13389b172be1ba631a19cb34b', headerOffset: 11066, payloadOffset: 11074, rows: 80 },
  rtgm: { file: '0466-19f65342.bin', recordIndex: 466, name: 't/RTGM', size: 487, sha256: 'f969a15f1bf55a176a3fb4b9e3bb0bbe4ad4311fc3db4b135e8966eb84643624', headerOffset: 3795564, payloadOffset: 3795572, count: 34 },
};

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function toSigned(b) {
  return b > 127 ? b - 256 : b;
}

function parseArgs(argv) {
  const opts = { recordsDir: null, manifest: null, output: 'public/assets/catalogs.json' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--records-dir') opts.recordsDir = argv[++i];
    else if (a === '--manifest') opts.manifest = argv[++i];
    else if (a === '--output') opts.output = argv[++i];
    else if (a === '--help' || a === '-h') {
      console.log('usage: node scripts/extract_catalogs.mjs [--records-dir DIR] [--manifest FILE] [--output FILE]');
      process.exit(0);
    } else throw new Error(`catalogs: unknown argument ${a}`);
  }
  const here = path.dirname(fileURLToPath(import.meta.url));
  if (!opts.recordsDir) opts.recordsDir = path.resolve(here, '..', '.analysis', 'records');
  if (!opts.manifest) opts.manifest = path.resolve(here, '..', 'public', 'assets', 'manifest.json');
  return opts;
}

function loadExact(recordsDir, key) {
  const exp = EXPECTED[key];
  const filePath = path.join(recordsDir, exp.file);
  let bytes;
  try {
    bytes = readFileSync(filePath);
  } catch (err) {
    throw new Error(`catalogs: cannot read ${exp.name} at ${filePath}: ${err.message}`);
  }
  if (bytes.length !== exp.size) {
    throw new Error(`catalogs: ${exp.name} length ${bytes.length} != ${exp.size}`);
  }
  const digest = sha256(bytes);
  if (digest !== exp.sha256) throw new Error(`catalogs: ${exp.name} sha256 mismatch`);
  return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.length);
}

function checkManifest(manifestPath) {
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf-8'));
  } catch (err) {
    throw new Error(`catalogs: cannot read manifest at ${manifestPath}: ${err.message}`);
  }
  const byName = new Map((manifest.records || []).map((r) => [r.name, r]));
  for (const key of ['0', '1', '2', '3', '4', '5', '6', '6base', 'rtgm']) {
    const exp = EXPECTED[key];
    const rec = byName.get(exp.name);
    if (!rec) throw new Error(`catalogs: manifest missing ${exp.name}`);
    if (rec.size !== exp.size || rec.sha256 !== exp.sha256 || rec.index !== exp.recordIndex) {
      throw new Error(`catalogs: manifest mismatch for ${exp.name}`);
    }
    if (rec.headerOffset !== exp.headerOffset || rec.payloadOffset !== exp.payloadOffset) {
      throw new Error(`catalogs: manifest offset mismatch for ${exp.name}`);
    }
  }
  return manifest;
}

function splitRows(bytes, what) {
  const rows = [];
  let off = 0;
  let id = 0;
  while (off < bytes.length) {
    if (off + 2 > bytes.length) throw new Error(`catalogs: ${what} truncated length at row ${id}`);
    const size = bytes[off] | (bytes[off + 1] << 8);
    if (off + 2 + size > bytes.length) {
      throw new Error(`catalogs: ${what} row ${id} overruns EOF (off ${off} size ${size})`);
    }
    rows.push({ id, byteOffset: off, size, base: off });
    off += 2 + size;
    id += 1;
  }
  if (off !== bytes.length) throw new Error(`catalogs: ${what} trailing bytes`);
  return rows;
}

export function buildCatalogs({ recordsDir, manifestPath } = {}) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const dir = recordsDir || path.resolve(here, '..', '.analysis', 'records');
  const manifestFile = manifestPath || path.resolve(here, '..', 'public', 'assets', 'manifest.json');
  checkManifest(manifestFile);
  const decoder = new TextDecoder('euc-kr', { fatal: true });
  const decode = (slice, what) => {
    try {
      return decoder.decode(slice);
    } catch (err) {
      throw new Error(`catalogs: CP949 decode failed for ${what}: ${err.message}`);
    }
  };

  const raw = {};
  for (const key of ['0', '1', '2', '3', '4', '5', '6', '6base', 'rtgm']) {
    raw[key] = loadExact(dir, key);
  }

  const groups = {};
  const sources = {};

  // Group 0: items.
  {
    const bytes = raw['0'];
    const frames = splitRows(bytes, 'i/RDI0');
    if (frames.length !== 71) throw new Error(`catalogs: i/RDI0 rows ${frames.length} != 71`);
    const rows = frames.map((f) => {
      const base = f.base;
      const mixIdx = toSigned(bytes[base + 2]);
      const disAsmIdx = toSigned(bytes[base + 3]);
      const nameLen = bytes[base + 4];
      const nameEnd = base + 5 + nameLen;
      if (nameEnd + 1 > base + 2 + f.size) throw new Error(`catalogs: RDI0 row ${f.id} name overrun`);
      const name = decode(bytes.slice(base + 5, nameEnd), `RDI0[${f.id}].name`);
      const dscLen = bytes[nameEnd];
      const dscEnd = nameEnd + 1 + dscLen;
      if (dscEnd !== base + 2 + f.size) throw new Error(`catalogs: RDI0 row ${f.id} trailing bytes`);
      const dsc = decode(bytes.slice(nameEnd + 1, dscEnd), `RDI0[${f.id}].dsc`);
      return { id: f.id, byteOffset: f.byteOffset, size: f.size, mixIdx, disAsmIdx, name, dsc };
    });
    groups['0'] = { groupId: 0, source: 'i/RDI0', rowCount: rows.length, rows };
    sources['0'] = { ...EXPECTED['0'], hash: '004d506c' };
  }

  // Group 1: endings.
  {
    const bytes = raw['1'];
    const frames = splitRows(bytes, 'i/RDI1');
    if (frames.length !== 18) throw new Error(`catalogs: i/RDI1 rows ${frames.length} != 18`);
    const rows = frames.map((f) => {
      const base = f.base;
      let p = base + 2;
      const parts = [];
      for (let k = 0; k < 3; k++) {
        const ln = bytes[p];
        const text = decode(bytes.slice(p + 1, p + 1 + ln), `RDI1[${f.id}].part${k}`);
        parts.push(text);
        p += 1 + ln;
      }
      if (p !== base + 2 + f.size) throw new Error(`catalogs: RDI1 row ${f.id} trailing bytes`);
      return { id: f.id, byteOffset: f.byteOffset, size: f.size, title: parts[0], outline: parts[1], dsc: parts[2] };
    });
    groups['1'] = { groupId: 1, source: 'i/RDI1', rowCount: rows.length, rows };
    sources['1'] = { ...EXPECTED['1'], hash: '004d506d' };
  }

  // Group 2: combinations.
  {
    const bytes = raw['2'];
    const frames = splitRows(bytes, 'i/RDI2');
    if (frames.length !== 12) throw new Error(`catalogs: i/RDI2 rows ${frames.length} != 12`);
    const rows = frames.map((f) => {
      const base = f.base;
      if (f.size !== 4) throw new Error(`catalogs: RDI2 row ${f.id} size ${f.size} != 4`);
      return {
        id: f.id, byteOffset: f.byteOffset, size: f.size,
        in0: toSigned(bytes[base + 2]), in1: toSigned(bytes[base + 3]),
        result: toSigned(bytes[base + 4]), raw3: toSigned(bytes[base + 5]),
      };
    });
    groups['2'] = { groupId: 2, source: 'i/RDI2', rowCount: rows.length, rows };
    sources['2'] = { ...EXPECTED['2'], hash: '004d506e' };
  }

  // Group 3: disassembly pairs.
  {
    const bytes = raw['3'];
    const frames = splitRows(bytes, 'i/RDI3');
    if (frames.length !== 12) throw new Error(`catalogs: i/RDI3 rows ${frames.length} != 12`);
    const rows = frames.map((f) => {
      const base = f.base;
      if (f.size !== 3) throw new Error(`catalogs: RDI3 row ${f.id} size ${f.size} != 3`);
      return {
        id: f.id, byteOffset: f.byteOffset, size: f.size,
        slot0: toSigned(bytes[base + 2]), slot1: toSigned(bytes[base + 3]),
        raw2: toSigned(bytes[base + 4]),
      };
    });
    groups['3'] = { groupId: 3, source: 'i/RDI3', rowCount: rows.length, rows };
    sources['3'] = { ...EXPECTED['3'], hash: '004d506f' };
  }

  // Group 4: profiles.
  {
    const bytes = raw['4'];
    const frames = splitRows(bytes, 'i/RDI4');
    if (frames.length !== 11) throw new Error(`catalogs: i/RDI4 rows ${frames.length} != 11`);
    const rows = frames.map((f) => {
      const base = f.base;
      const sex = toSigned(bytes[base + 2]);
      const height = bytes[base + 3];
      const weight = bytes[base + 4];
      let p = base + 5;
      const parts = [];
      for (let k = 0; k < 3; k++) {
        const ln = bytes[p];
        parts.push(decode(bytes.slice(p + 1, p + 1 + ln), `RDI4[${f.id}].part${k}`));
        p += 1 + ln;
      }
      if (p !== base + 2 + f.size) throw new Error(`catalogs: RDI4 row ${f.id} trailing bytes`);
      return { id: f.id, byteOffset: f.byteOffset, size: f.size, sex, height, weight, name: parts[0], job: parts[1], skill: parts[2] };
    });
    groups['4'] = { groupId: 4, source: 'i/RDI4', rowCount: rows.length, rows };
    sources['4'] = { ...EXPECTED['4'], hash: '004d5070' };
  }

  // Group 5: character status/story (25 rows, not truncated).
  {
    const bytes = raw['5'];
    const frames = splitRows(bytes, 'i/RDI5');
    if (frames.length !== 25) throw new Error(`catalogs: i/RDI5 rows ${frames.length} != 25`);
    const rows = frames.map((f) => {
      const base = f.base;
      const profile = toSigned(bytes[base + 2]);
      const dscLen = bytes[base + 3];
      if (2 + 1 + 1 + dscLen !== 2 + f.size) throw new Error(`catalogs: RDI5 row ${f.id} size mismatch`);
      const dsc = decode(bytes.slice(base + 4, base + 4 + dscLen), `RDI5[${f.id}].dsc`);
      return { id: f.id, byteOffset: f.byteOffset, size: f.size, profile, dsc };
    });
    groups['5'] = { groupId: 5, source: 'i/RDI5', rowCount: rows.length, rows };
    sources['5'] = { ...EXPECTED['5'], hash: '004d5071' };
  }

  // Group 6: keywords (native selects touch variant).
  const parseKeywords = (bytes, what, expectedRows) => {
    const frames = splitRows(bytes, what);
    if (frames.length !== expectedRows) throw new Error(`catalogs: ${what} rows ${frames.length} != ${expectedRows}`);
    return frames.map((f) => {
      const base = f.base;
      const category = toSigned(bytes[base + 2]);
      const subjectLen = bytes[base + 3];
      const subjectEnd = base + 4 + subjectLen;
      if (subjectEnd + 1 > base + 2 + f.size) throw new Error(`catalogs: ${what} row ${f.id} subject overrun`);
      const subject = decode(bytes.slice(base + 4, subjectEnd), `${what}[${f.id}].subject`);
      const dscLen = bytes[subjectEnd];
      const dscEnd = subjectEnd + 1 + dscLen;
      if (dscEnd !== base + 2 + f.size) throw new Error(`catalogs: ${what} row ${f.id} trailing bytes`);
      const dsc = decode(bytes.slice(subjectEnd + 1, dscEnd), `${what}[${f.id}].dsc`);
      return { id: f.id, byteOffset: f.byteOffset, size: f.size, category, subject, dsc };
    });
  };
  const touchRows = parseKeywords(raw['6'], 'i/RDI6_touch', 80);
  // Verify the unselected variant parses identically (structure only; not served as group 6).
  parseKeywords(raw['6base'], 'i/RDI6', 80);
  // Spot-check native-known anchors.
  if (touchRows[0].subject !== '의문의 초대') throw new Error('catalogs: RDI6_touch row 0 subject mismatch');
  if (touchRows[1].subject !== '각자의 사연') throw new Error('catalogs: RDI6_touch row 1 subject mismatch');
  if (touchRows[2].subject !== '키워드 파일') throw new Error('catalogs: RDI6_touch row 2 subject mismatch');
  if (touchRows[79].subject !== '퀵세이브') throw new Error('catalogs: RDI6_touch row 79 subject mismatch');
  if (touchRows[0].byteOffset !== 0 || touchRows[1].byteOffset !== 169 || touchRows[2].byteOffset !== 331) {
    throw new Error('catalogs: RDI6_touch anchor offsets mismatch');
  }
  if (touchRows[79].byteOffset !== 12635) throw new Error('catalogs: RDI6_touch row 79 offset mismatch');
  groups['6'] = { groupId: 6, source: 'i/RDI6_touch', rowCount: touchRows.length, rows: touchRows };
  sources['6'] = {
    recordIndex: 15, name: 'i/RDI6_touch', file: EXPECTED['6'].file, size: 12742,
    sha256: EXPECTED['6'].sha256, headerOffset: 23808, payloadOffset: 23816, hash: 'a6846914',
    alternate: {
      recordIndex: 14, name: 'i/RDI6', file: EXPECTED['6base'].file, size: 12734,
      sha256: EXPECTED['6base'].sha256, headerOffset: 11066, payloadOffset: 11074, hash: '004d5072',
    },
  };

  // t/RTGM generic UI table.
  const rtgmBytes = raw['rtgm'];
  const totalSize = rtgmBytes[0] | (rtgmBytes[1] << 8);
  const count = rtgmBytes[2] | (rtgmBytes[3] << 8);
  if (totalSize !== 487 || count !== 34 || rtgmBytes.length !== 487) {
    throw new Error(`catalogs: t/RTGM header ${totalSize}/${count}/${rtgmBytes.length} mismatch`);
  }
  const offsets = [];
  for (let i = 0; i < count; i++) offsets.push(rtgmBytes[4 + i * 2] | (rtgmBytes[4 + i * 2 + 1] << 8));
  if (offsets[0] !== 4 + count * 2) throw new Error('catalogs: t/RTGM first offset mismatch');
  const entries = offsets.map((start, id) => {
    const end = id + 1 < count ? offsets[id + 1] : totalSize;
    if (!(start < end && end <= totalSize)) throw new Error(`catalogs: t/RTGM entry ${id} bounds`);
    if (rtgmBytes[end - 1] !== 0) throw new Error(`catalogs: t/RTGM entry ${id} missing NUL`);
    const text = decode(rtgmBytes.slice(start, end - 1), `RTGM[${id}]`);
    return { id, byteOffset: start, size: end - start, text };
  });
  if (entries[28].text !== '키워드 입수') throw new Error('catalogs: t/RTGM entry 28 mismatch');
  if (entries[28].byteOffset !== 405) throw new Error('catalogs: t/RTGM entry 28 offset mismatch');
  const rtgm = { size: totalSize, count, offsets, entries };
  sources['rtgm'] = { ...EXPECTED['rtgm'], hash: '19f65342' };

  const catalogJson = {
    format: FORMAT,
    schemaVersion: 1,
    sources,
    groups,
    rtgm,
    diagnostics: {
      decoder: "TextDecoder('euc-kr', fatal) (WHATWG euc-kr = windows-949/CP949)",
      framing: '[u16LE rowSize][rowSize bytes] exact EOF for every i/RDI* group',
      group6Selection: 'native ItemData_loadItemData serves i/RDI6_touch; i/RDI6 preserved as sources.6.alternate',
      allBytesConsumed: true,
      nativeCallers: {
        0: ['ItemData_getName(0,id,4,0)', 'ItemData_getDsc(0,id,4,1)', 'ItemData_getMixIdx byte2', 'ItemData_getDisAsmIdx byte3'],
        1: ['EndData_getTitle(1,id,2,0)', 'EndData_getOutline(1,id,2,1)', 'EndData_getDsc(1,id,2,2)'],
        2: ['ItemData_getMixedItemIdx(slot) byte slot+2', 'ItemData_getMixedResultIdx byte4', 'raw3 at base+5 unidentified'],
        3: ['ItemData_getItemIdxDisAsm(slot) byte slot+2', 'raw byte at base+4 unidentified'],
        4: ['CharInfo_getName(4,id,5,0)', 'CharInfo_getJob(4,id,5,1)', 'CharInfo_getSkill(4,id,5,2)', 'CharInfo_getSex byte2 signed', 'CharInfo_getHeight byte3 u8', 'CharInfo_getWeight byte4 u8'],
        5: ['CharListInfo_getDsc(5,id,3,0)', 'CharListInfo_getProfile byte2'],
        6: ['KeywordData_getSubject(6,id,3,0)', 'KeywordData_getDsc(6,id,3,1)', 'KeywordData_getCategory byte2'],
      },
    },
  };
  return { catalogJson, provenance: { format: FORMAT, groups: Object.fromEntries(Object.entries(groups).map(([k, g]) => [k, g.rowCount])), rtgmCount: count } };
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const { catalogJson, provenance } = buildCatalogs({ recordsDir: path.resolve(opts.recordsDir), manifestPath: path.resolve(opts.manifest) });
  const output = path.resolve(opts.output);
  mkdirSync(path.dirname(output), { recursive: true });
  writeFileSync(output, JSON.stringify(catalogJson, null, 2) + '\n', 'utf-8');
  console.log(JSON.stringify({ output, ...provenance }, null, 2));
}

const invoked = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  try {
    main();
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
