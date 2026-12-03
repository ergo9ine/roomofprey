// RoP6 (회색도시 2) data-table decoder: `xlsx.png` sheets + the UTF-8 string
// pool. Pack-5 (src/game/rop5/tables.js) is the shape model; every rule below
// is re-proven against pack-6 bytes. No pack-5 address is trusted.
//
// Native ground (guest .analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32, THUMB):
// - Chunk tree: cResourceFile::LoadChunk @0x1c0a0d — u32 header: byte0==1 is a
//   leaf (branch test @0x1c0a36), else u16@+2 = child count (@0x1c0a3e) and
//   count u32 offsets read by LoadChunkOffset @0x1c09e8, seeked SEEK_CUR
//   (@0x1c0a78) => absolute = node + 4 + 4*count + offset (as measured).
// - Leaf prefix: 12 bytes [u8 tag=1][u8 subtype][u16 n][u32 lo][u32 hi];
//   codec = lo&0x7f (only {0 raw, 6 LZMA} present), csize = lo>>>8, hi = raw
//   size. The checksum bit lo&0x80 is set by 0 of 39 xlsx leaves and the XOR
//   fold key is unproven for pack 6 (.analysis/rop6/audit/B-stage.md §3-3) —
//   a bit-set leaf is REFUSED by name, never guessed.
// - SUBTYPE RULE (the shipped over-read, settled): leaves with subtype==1
//   claim csize==hi==actual+4 (raw only, n==1); measured on all 5 subtype-1
//   leaves (/1/0 and /1/34..37). Read as such, every leaf tiles its sibling
//   span EXACTLY — /1/37 @180,768 payload ends at 180,784 == EOF, so the
//   4-byte claim past EOF is a HEADER OVER-CLAIM, not truncated content.
// - Info leaf: cflXlsxSetController::SetInitData @0x1afa71 — u32[0] =
//   setCount+4 (stored at obj+0x18, minus-4 at obj+0x10 @0x1afa7c), u32[1] =
//   pool bytes (@obj+0x1c), pool base = data+8 (@obj+0x20 @0x1afa86).
// - Sheets: cflXlsxSetController::SetReadData @0x1afa2d — per set u32 count,
//   u32 stride (@0x1afa38-3a), memcpy(count*stride) from data+8 (@0x1afa4a);
//   shipped 34 sheets have count*stride == payload-8 EXACTLY (zero slack).
// - Set i leaf path: LoadXlsxData(int) @0x1afaa1 — cXlsxFile("xlsx.png"),
//   GetReadChunkDepth(1) @0x1afac0, child i @0x1afac8 (top child 1, sub i).
//   Registry GameUtilXls::LoadXlsData(s8) @0x192621: `subs #1; cmp #0x19; tbh
//   @0x192632` = 26 slots, enum 2 is the no-op pop case (@0x192666); every
//   live case `movs r1,#SET; LoadXlsxData(SET)` + caches the row ptr at
//   this+FIELD. Enum i -> set i for i in {1,3..26}; sets 27..33 have NO
//   loader in either pack-6 binary (xref census @0x1afaa0: 28 call sites,
//   constants {1,3..26} plus cGameManager::InitOnStartUp's {1,2} @0x13f070/
//   @0x13f094; SetReadData @0x1afa2c has exactly one caller).
// - Text: GameUtilXls::GetXlsString(int) @0x1922ad — `ldr [r3,#0x20];
//   adds r0,r0,r1` => pool + off, NUL-terminated.
// - Sound lane: set 1 SOUND + set 2 SOUND_FILE wired at boot by
//   cGameManager::InitOnStartUp @0x13f040 -> cSoundEngineController::
//   SetSoundInfos @0x13d028: row stride 0x18 (@0x13d094 `adds r4,#0x18`),
//   file index u16@[row+6] (@0x13d096 `ldrh.w r3,[lr,#6]`).
// - Challenge lane: GameUtilXls::GetChallengeCount(int,s8) @0x1922c1 —
//   this+0x48 = enum 19 = set 19 rows, stride 24 (@0x1922d4-1922d8), result
//   sxth(u16) at row+8/0xc/0x10 for kind 0/1/2, else -1 (movw 0xffff/sxth).
//
// Refusals never crash a caller: parse faults throw RoP6TablesError naming the
// leaf/offset/field; getRoP6Text fails closed on out-of-range/unterminated/
// invalid offsets. This module decodes ONLY i < setCount sheets; the 4
// trailing leaves are returned as `sentinels` records, never as rows.

import { decompressLzmaAlone } from '../../../platform/primitives/lzma.js';
import { PackError } from '../../../platform/primitives/errors.js';

export const ROP6_XLSX_MAGIC = 0x00000000;
export const ROP6_XLSX_FLAGS = 0x01000001; // u32@4 as shipped; loader gates only magic+size (recorded)
export const ROP6_SENTINEL_VALUE = 0xfffffffc; // the 4-byte payload of trailing leaves

function rop6TablesError(kind, message, info = {}) {
  return new PackError('ROP6_TABLES', `${kind}: ${message}`, { pack: 'rop6', kind, detail: info, info, props: info });
}

/** Enum -> {set, field}: dumped case-by-case from GameUtilXls::LoadXlsData
 *  tbh @0x192632 (26 slots; enum 2 = no-op pop @0x192666). `field` is the
 *  `str r3,[r4,#f]` cache slot of each case; the row-pointer load offset is
 *  always 4*set (sanity: matches at all 25 live cases). Enums 20/21 store
 *  out of field order (@0x192724/+0x50 and @0x192708/+0x4c — as dumped). */
export const ROP6_XLSX_ENUM_FIELDS = {
  1: { set: 1, field: 0x04 },
  3: { set: 3, field: 0x08 },
  4: { set: 4, field: 0x0c },
  5: { set: 5, field: 0x10 },
  6: { set: 6, field: 0x14 },
  7: { set: 7, field: 0x18 },
  8: { set: 8, field: 0x1c },
  9: { set: 9, field: 0x20 },
  10: { set: 10, field: 0x24 },
  11: { set: 11, field: 0x28 },
  12: { set: 12, field: 0x2c },
  13: { set: 13, field: 0x30 },
  14: { set: 14, field: 0x34 },
  15: { set: 15, field: 0x38 },
  16: { set: 16, field: 0x3c },
  17: { set: 17, field: 0x40 },
  18: { set: 18, field: 0x44 },
  19: { set: 19, field: 0x48 },
  20: { set: 20, field: 0x50 },
  21: { set: 21, field: 0x4c },
  22: { set: 22, field: 0x54 },
  23: { set: 23, field: 0x58 },
  24: { set: 24, field: 0x5c },
  25: { set: 25, field: 0x60 },
  26: { set: 26, field: 0x64 },
};

/** Proven sheet names (address-cited in the file header). Others stay SET_NN. */
export const ROP6_SHEET_NAMES = {
  1: 'SOUND', // SetSoundInfos @0x13d028 + InitOnStartUp @0x13f070
  2: 'SOUND_FILE', // @0x13f094; all 13,455 rows resolve to `^[a-z0-9]+\.mp3$` (measured)
  19: 'CHALLENGE', // GetChallengeCount @0x1922c1 reads this+0x48 = enum 19's cache slot
};

/** u32 slots (every row) verified to land on pool string STARTS.
 *  Measured over all 34 shipped sheets; rule as pack 5's POOL_OFFSET_SLOTS. */
export const ROP6_POOL_STRING_COLUMNS = {
  1: [4], 2: [0], 3: [0], 4: [0], 5: [0], 6: [1], 7: [0], 11: [0, 1, 6],
  13: [0], 14: [1, 2], 15: [3, 4], 16: [0], 17: [1], 18: [1, 2, 3],
  19: [0, 1], 20: [1, 2, 3], 21: [1], 22: [1], 26: [1, 2], 27: [1, 4],
  28: [0, 1], 29: [1], 30: [0], 31: [1, 4], 32: [2, 4], 33: [0],
};

const u16le = (b, o) => b[o] | (b[o + 1] << 8);
const UTF8_DECODER = new TextDecoder('utf-8', { fatal: true });
const SHEET_VIEW_CACHE = new WeakMap();

function sheetView(sheet) {
  let cached = SHEET_VIEW_CACHE.get(sheet);
  if (!cached || cached.rows !== sheet.rows) {
    cached = {
      rows: sheet.rows,
      view: new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength),
    };
    SHEET_VIEW_CACHE.set(sheet, cached);
  }
  return cached.view;
}

const fail = (kind, msg, info) => {
  throw rop6TablesError(kind, msg, info);
};

function readLeaf(bytes, at, view, what, nextLimit, decompress) {
  if (at + 12 > bytes.length) fail('leaf-short', `${what}: 12-byte prefix past EOF at ${at}`, { at });
  if (bytes[at] !== 1) fail('not-leaf', `${what} at ${at}: byte0=${bytes[at]}, want leaf tag 1`, { at });
  const subtype = bytes[at + 1];
  const n16 = u16le(bytes, at + 2);
  const lo = view.getUint32(at + 4, true);
  const hi = view.getUint32(at + 8, true);
  if (lo & 0x80) {
    fail('checksum-bit', `${what} at ${at}: lo&0x80 set — the pack-6 XOR fold is unproven (0 of 39 shipped leaves carry the bit); refusing by name`, { at, lo });
  }
  const codec = lo & 0x7f;
  const csize = lo >>> 8;
  let actual = csize;
  if (subtype === 1) {
    if (codec !== 0 || hi !== csize || csize < 4) {
      fail('subtype-shape', `${what} at ${at}: subtype 1 but codec=${codec} lo=0x${lo.toString(16)} hi=${hi} (shipped rule: raw, hi==csize, actual=csize-4)`, { at });
    }
    actual = csize - 4;
  } else if (subtype !== 0) {
    fail('subtype-unknown', `${what} at ${at}: subtype ${subtype}`, { at });
  }
  if (codec === 0) {
    if (at + 12 + actual > nextLimit) fail('leaf-spill', `${what} at ${at}: raw payload ${actual} runs past sibling limit ${nextLimit}`, { at });
    return { at, subtype, n16, codec, csize, claimed: hi, data: bytes.subarray(at + 12, at + 12 + actual), claimOver: csize - actual };
  }
  if (codec !== 6) fail('leaf-codec', `${what} at ${at}: codec ${codec}, want 0 or 6 (fnDecompress2 gate @0x1e7a9c)`, { at });
  if (at + 12 + csize > bytes.length) fail('leaf-overrun', `${what} at ${at}: LZMA payload past EOF`, { at });
  if (at + 12 + csize > nextLimit) fail('leaf-spill', `${what} at ${at}: LZMA payload runs past sibling limit ${nextLimit}`, { at });
  const data = decompress(bytes.subarray(at + 12, at + 12 + csize));
  if (!(data instanceof Uint8Array)) fail('lzma-result', `${what} at ${at}: decompress returned no bytes`, { at });
  if (data.length > hi) fail('lzma-size', `${what} at ${at}: decoded ${data.length} exceeds claimed ${hi}`, { at });
  return { at, subtype, n16, codec, csize, claimed: hi, data, claimOver: 0 };
}

function walkBranch(bytes, view, at, what) {
  if (at + 4 > bytes.length) fail('branch-short', `${what} outside file at ${at}`, { at });
  const hdr = view.getUint32(at, true);
  if ((hdr & 0xff) === 1) fail('not-branch', `${what} at ${at} is a leaf, want branch`, { at });
  const count = (hdr >>> 16) & 0xffff;
  if (count < 1) fail('branch-empty', `${what} at ${at} has ${count} children`, { at });
  const offs = [];
  for (let i = 0; i < count; i++) offs.push(view.getUint32(at + 4 + i * 4, true));
  return { count, offs, base: at + 4 + 4 * count };
}

/**
 * Parse raw `xlsx.png` bytes: file header + chunk tree + info leaf (setCount +
 * pool) + 34 sheet leaves + the 4 trailing subtype-1 sentinel leaves.
 * @param {Uint8Array} bytes entire xlsx.png container bytes
 * @returns {{file, setCount, pool, poolText, sheets, sentinels}}
 */
export function parseRoP6Tables(bytes, { decompress = decompressLzmaAlone } = {}) {
  if (!(bytes instanceof Uint8Array)) fail('bad-input', 'input must be a Uint8Array');
  if (bytes.length < 24) fail('short-file', `file too short (${bytes.length} bytes)`);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = view.getUint32(0, true);
  if (magic !== ROP6_XLSX_MAGIC) fail('bad-magic', `u32@0 = 0x${magic.toString(16)}, want 0 for xlsx`, { magic });
  const flags = view.getUint32(4, true);
  const totalSize = view.getUint32(8, true);
  if (totalSize !== bytes.length) fail('bad-total', `total-size ${totalSize} != actual ${bytes.length}`, { totalSize });

  const top = walkBranch(bytes, view, 12, 'top chunk');
  if (top.count !== 2) fail('top-shape', `top chunk has ${top.count} children, want 2`, {});

  // Child limits for spill checks (leaves tile their branch exactly).
  const info = readLeaf(bytes, top.base + top.offs[0], view, 'info', top.offs[1] + top.base, decompress);
  if (info.data.length < 8) fail('info-short', `info leaf too short (${info.data.length})`);
  const iv = new DataView(info.data.buffer, info.data.byteOffset, info.data.byteLength);
  const setCountField = iv.getUint32(0, true);
  const setCount = setCountField - 4; // SetInitData @0x1afa7c
  const poolSize = iv.getUint32(4, true);
  if (setCount < 1) fail('info-count', `info u32[0]=${setCountField} gives ${setCount} sets`);
  if (poolSize !== info.data.length - 8) fail('info-pool', `pool field ${poolSize} != ${info.data.length - 8}`);
  const pool = info.data.slice(8);

  const branch = walkBranch(bytes, view, top.base + top.offs[1], 'sets branch');
  if (branch.count < setCount) fail('branch-shape', `${branch.count} children for ${setCount} sets`, {});

  let poolText;
  try {
    poolText = UTF8_DECODER.decode(pool);
  } catch (err) {
    fail('pool-utf8', `pool is not strict UTF-8: ${err.message}`);
  }

  const sheets = {};
  const sentinels = [];
  for (let i = 0; i < branch.count; i++) {
    const at = branch.base + branch.offs[i];
    const limit = i + 1 < branch.count ? branch.base + branch.offs[i + 1] : bytes.length;
    const leaf = readLeaf(bytes, at, view, `set ${i}`, limit, decompress);
    if (i >= setCount) {
      // Trailing leaf: must be the measured sentinel shape (4 bytes, u32 = -4).
      const dv = new DataView(leaf.data.buffer, leaf.data.byteOffset, leaf.data.byteLength);
      const value = dv.byteLength >= 4 ? dv.getUint32(0, true) : null;
      if (leaf.subtype !== 1 || leaf.data.length !== 4 || value !== ROP6_SENTINEL_VALUE) {
        fail('sentinel-shape', `branch child ${i} at ${at} is outside setCount ${setCount} but is not the shipped sentinel (subtype 1, 4 bytes, u32 0xfffffffc)`, { at, i });
      }
      sentinels.push({ index: i, fileOffset: at, payload: leaf.data.slice(), value, claimOver: leaf.claimOver, codec: leaf.codec, csize: leaf.csize, claimed: leaf.claimed });
      continue;
    }
    if (leaf.data.length < 8) fail('sheet-short', `set ${i} at ${at}: shorter than count+stride (${leaf.data.length})`, { at });
    const sv = new DataView(leaf.data.buffer, leaf.data.byteOffset, leaf.data.byteLength);
    const count = sv.getUint32(0, true);
    const stride = sv.getUint32(4, true);
    const payloadLen = leaf.data.length - 8;
    if (stride === 0 && count !== 0) fail('sheet-shape', `set ${i} at ${at}: stride 0 with count ${count}`, { at });
    if (count * stride > payloadLen) fail('sheet-record', `set ${i} at ${at}: count ${count} * stride ${stride} > payload ${payloadLen}`, { at });
    const rows = leaf.data.subarray(8, 8 + count * stride);
    const slack = leaf.data.subarray(8 + count * stride);
    const slots = stride === 0 ? 0 : stride / 4;
    if (!Number.isInteger(slots)) fail('sheet-stride', `set ${i} at ${at}: stride ${stride} not u32-aligned`, { at });
    const poolSlots = new Set(ROP6_POOL_STRING_COLUMNS[i] ?? []);
    const columns = [];
    for (let s = 0; s < slots; s++) {
      const kind = poolSlots.has(s) ? 'pool-offset' : 'u32';
      columns.push({ slot: s, kind, name: `UNKNOWN_SET${String(i).padStart(2, '0')}_C${s}${kind === 'pool-offset' ? '_STR' : ''}` });
    }
    // Fail-closed: every claimed pool offset must land on a pool string START.
    if (poolSlots.size > 0) {
      const rv = new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
      for (let r = 0; r < count; r++) {
        for (const s of poolSlots) {
          const v = rv.getUint32(r * stride + s * 4, true);
          if (v >= pool.length || (v > 0 && pool[v - 1] !== 0)) {
            fail('pool-offset', `set ${i} row ${r} slot ${s}: pool offset ${v} is not a string start (pool ${pool.length})`, { set: i, row: r, slot: s, off: v });
          }
          try {
            const end = pool.indexOf(0, v);
            UTF8_DECODER.decode(pool.subarray(v, end < 0 ? pool.length : end));
          } catch {
            fail('pool-utf8-row', `set ${i} row ${r} slot ${s}: string at pool+${v} is not strict UTF-8`, { set: i, row: r, slot: s, off: v });
          }
        }
      }
    }
    sheets[`SET_${String(i).padStart(2, '0')}`] = {
      index: i,
      name: ROP6_SHEET_NAMES[i] ?? `SET_${String(i).padStart(2, '0')}`,
      count,
      stride,
      rows,
      columns,
      slackBytes: slack.length,
      slack,
      fileOffset: at,
      subtype: leaf.subtype,
      codec: leaf.codec,
      csize: leaf.csize,
      claimedSize: leaf.claimed,
      actualSize: leaf.data.length,
      claimOver: leaf.claimOver,
      registered: Object.values(ROP6_XLSX_ENUM_FIELDS).some((e) => e.set === i) || i === 2, // 2 via InitOnStartUp @0x13f094
    };
  }

  return {
    file: { magic, flags, totalSize, topChildren: top.count, branchChildren: branch.count, setCountField, branchAt: branch.base },
    setCount,
    pool,
    poolText,
    sheets,
    sentinels,
  };
}

/** Read one NUL-terminated strict-UTF-8 string at pool+off
 *  (mirror of GetXlsString @0x1922ad, hardened: never replaces bad bytes). */
export function getRoP6Text(tables, off) {
  if (!Number.isInteger(off) || off < 0 || off >= tables.pool.length) {
    fail('text-oob', `pool offset ${off} out of range (pool ${tables.pool.length})`, { off });
  }
  const end = tables.pool.indexOf(0, off);
  if (end < 0) fail('text-unterm', `pool offset ${off}: unterminated string`, { off });
  try {
    return UTF8_DECODER.decode(tables.pool.subarray(off, end));
  } catch (err) {
    fail('text-utf8', `pool offset ${off}: invalid UTF-8: ${err.message}`, { off });
  }
}

function sheetOf(tables, index) {
  const sheet = tables.sheets[`SET_${String(index).padStart(2, '0')}`];
  if (!sheet) fail('no-sheet', `no sheet for set ${index}`, { set: index });
  return sheet;
}

function rowBase(sheet, row) {
  if (!Number.isInteger(row) || row < 0 || row >= sheet.count) {
    fail('row-oob', `set ${sheet.index}: row ${row} out of range (${sheet.count})`, { set: sheet.index, row });
  }
  return row * sheet.stride;
}

/** Typed u32 cell: set/row/slot (no interpretation — just width-correct reads). */
export function getRoP6Cell(tables, set, row, slot) {
  const sheet = sheetOf(tables, set);
  if (sheet.stride === 0) fail('no-cells', `set ${set}: stride 0`, { set });
  if (!Number.isInteger(slot) || slot < 0 || (slot + 1) * 4 > sheet.stride) {
    fail('slot-oob', `set ${set}: slot ${slot} outside stride ${sheet.stride}`, { set, slot });
  }
  return sheetView(sheet).getUint32(rowBase(sheet, row) + slot * 4, true);
}

/** set02[i]: sound filename pool offset (SetSoundInfos @0x13d028 file lane). */
export function getRoP6SoundFileOffset(tables, i) {
  const sheet = sheetOf(tables, 2);
  return sheetView(sheet).getUint32(rowBase(sheet, i), true);
}

/** set01[i] -> u16@+6 -> set02 -> pool filename (@0x13d096 `ldrh [lr,#6]`). */
export function getRoP6SoundFileName(tables, i) {
  const s1 = sheetOf(tables, 1);
  const fileIdx = sheetView(s1).getUint16(rowBase(s1, i) + 6, true);
  const s2 = sheetOf(tables, 2);
  if (fileIdx >= s2.count) fail('sound-fileidx', `set 1 row ${i}: fileIdx ${fileIdx} >= ${s2.count}`, { row: i, fileIdx });
  return getRoP6Text(tables, sheetView(s2).getUint32(rowBase(s2, fileIdx), true));
}

/** Mirror of GameUtilXls::GetChallengeCount @0x1922c1: set 19 rows, stride 24,
 *  sxth(u16) @ +8/+0xc/+0x10 for kind 0/1/2; any out-of-range input -> -1
 *  (the engine's own fall-through `movw 0xffff; sxth` path). */
export function getRoP6ChallengeCount(tables, row, kind) {
  const sheet = tables.sheets.SET_19;
  if (kind < 0 || kind > 2) return -1;
  if (!Number.isInteger(row) || row < 0 || row >= sheet.count) return -1;
  return sheetView(sheet).getInt16(rowBase(sheet, row) + 8 + kind * 4, true);
}

