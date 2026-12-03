/** RoP5 (회색도시) data-table + text-bank decoder: `xlsx.png`.
 *
 * Native ground (guest `libmyst.original.arm32`, THUMB):
 * - `cResourceManager::LoadXlsxBasicInfo` @0x18fdf5 news
 *   `cXlsxFile("xlsx.png")` (@0x27b53a) and loads info + sets 1..N.
 * - Chunk tree: `cResourceFile::LoadChunk` @0x18f623 over `tagCHUNK_HDR`
 *   (byte0==1 leaf, else u16@+2 children + SEEK_CUR u32 offsets;
 *   `cAndFile::Seek` @0x1c7ad9 is POSIX fseek).
 * - Set i resolves to top child 1 -> sub-child i:
 *   `GetReadChunkDepth(i) = (i<<16)|1` @0x10c91f.
 * - Leaves: 8-byte prefix (bit7 checksum flag, bits0-6 codec: 0 raw, 6 LZMA;
 *   `fnDecompress2` @0x1c0b4d -> `LzmaDecode` @0x1d2b01) + u32 raw size.
 * - `cflXlsxSetController::SetInitData` @0x193137: u32[0] = setCount+4,
 *   u32[1] = pool bytes, pool @+8. `SetReadData` @0x1930f5: per set
 *   u32 count, u32 stride, count*stride bytes.
 * - Text: `GameUtilXls::GetXlsString(off) = pool + off` @0x18d465
 *   (151 call sites, none from the script VM).
 *
 * MOVE-BACK NOTE: the container walk below is xlsx-local. When P5-A's
 * `src/render/rop5/ftt.js` lands, the chunk/leaf walk should converge onto it
 * (same tree, same leaf codec); this module keeps the xlsx sheet semantics
 * (info layout, count/stride records, column map). The LZMA core already lives
 * in `./lzma.js` for A/B to reuse.
 */

import { decompressLzmaAlone } from '../../../platform/primitives/lzma.js';

const U32 = (view, off, what) => {
  if (off + 4 > view.byteLength) {
    throw new Error(`rop5 tables: short read for ${what} at offset ${off}`);
  }
  return view.getUint32(off, true);
};

const fail = (msg) => {
  throw new Error(`rop5 tables: ${msg}`);
};

/** Set index -> proven sheet name. Unlisted sets keep `SET_NN`. */
const PROVEN_SET_NAMES = {
  1: 'SOUND', // cSoundEngineController::SetSoundInfos(tagGS_INIT_SOUND*) @0x10e4fd
  2: 'SOUND_FILE', // tagGS_INIT_SOUND_FILE* @0x10e4fd (no GameUtilXls enum)
  3: 'ITEM', // tagGS_INIT_DATA_ITEM_DEF via GetDataInfo(3) @0x153fc4/0x154256
  6: 'CHARACTER', // GameUtilXls::GetCharIndex @0x18d479 (s16 key @+0x1e)
  20: 'TALK_MOTION', // GameUtilXls::GetTalkCharBefMotData @0x18d4ad
  23: 'INSIGHT', // GameUtilXls::GetSpInsightStr/RightIdx @0x18d6af/0x18d727
  24: 'SUBS_NUM', // GameUtilXls::GetSpSubsAns/PointX/PointY @0x18d82b+
  25: 'SUBS_TEXT', // GameUtilXls::GetSpSubsClueStr @0x18d7b1
  32: 'SUBCHAPTER', // GameUtilXls::GetSubChapterOpenCheck @0x18d939
};

/** GameUtilXls::LoadXlsData enum -> { set, field }: the game's table registry
 *  (tbh @0x18ce12; enums 2 and 9 are no-ops). Field = this+off cache slot. */
export const ROP5_SET_FIELDS = {
  1: { set: 1, field: 0x00 }, 3: { set: 3, field: 0x04 },
  4: { set: 4, field: 0x08 }, 5: { set: 5, field: 0x0c },
  6: { set: 6, field: 0x10 }, 20: { set: 20, field: 0x14 },
  7: { set: 7, field: 0x18 }, 8: { set: 8, field: 0x1c },
  17: { set: 17, field: 0x20 }, 16: { set: 16, field: 0x24 },
  19: { set: 19, field: 0x28 }, 18: { set: 18, field: 0x2c },
  10: { set: 10, field: 0x30 }, 11: { set: 11, field: 0x34 },
  12: { set: 12, field: 0x38 }, 13: { set: 13, field: 0x3c },
  21: { set: 21, field: 0x40 }, 22: { set: 22, field: 0x44 },
  23: { set: 23, field: 0x48 }, 24: { set: 24, field: 0x4c },
  25: { set: 25, field: 0x50 }, 26: { set: 26, field: 0x54 },
  14: { set: 14, field: 0x58 }, 15: { set: 15, field: 0x5c },
  27: { set: 27, field: 0x60 }, 28: { set: 28, field: 0x64 },
  29: { set: 29, field: 0x68 }, 30: { set: 30, field: 0x6c },
  31: { set: 31, field: 0x70 }, 32: { set: 32, field: 0x74 },
  33: { set: 33, field: 0x78 }, 34: { set: 34, field: 0x7c },
  35: { set: 35, field: 0x80 }, 36: { set: 36, field: 0x84 },
  37: { set: 37, field: 0x88 }, 38: { set: 38, field: 0x8c },
  39: { set: 39, field: 0x90 }, 40: { set: 40, field: 0x94 },
};

/** u32 slots verified (every row) to land on pool string starts.
 *  Keyed by set; validated at parse time (value < pool size, else throw). */
const POOL_OFFSET_SLOTS = {
  1: [4], 2: [0],
  3: [0, 1],
  6: [0, 1, 2, 3, 4, 5],
  7: [0, 1], 8: [0], 9: [1, 2], 10: [0, 2], 11: [2, 3], 12: [0, 5],
  13: [1, 2], 15: [0], 16: [1, 2, 4, 5], 17: [1, 2], 18: [1, 2, 3],
  19: [1, 2, 3],
  23: [3, 4, 5, 6, 7, 8], // = GetSpInsightStr @+0xc..+0x20
  25: [1, 2, 3, 4, 5], // = GetSpSubsClueStr @+0x4..+0x14
  26: [1], 30: [0, 2], 32: [5, 7, 8], 33: [3, 7], 34: [2], 35: [2, 3],
  36: [3], 37: [1], 38: [0], 39: [0],
};

/** Proven sub-word fields: { name, off, type }. Types: s8/u8/s16/u16/u32. */
const PROVEN_SUBFIELDS = {
  1: [{ name: 'FILE_INDEX', off: 6, type: 'u16' }], // SetSoundInfos -> set02 idx
  6: [{ name: 'CHAR_KEY', off: 0x1e, type: 's16' }], // GetCharIndex match key
  20: [{ name: 'MOTION', off: 0, type: 's8', count: 34 }], // GetTalkCharBefMotData
  23: [{ name: 'RIGHT_IDX', off: 0, type: 's8', count: 6, stride: 2 }], // GetSpInsightRightIdx
  24: [
    { name: 'ANS', off: 4, type: 'u16', count: 5, stride: 12 }, // GetSpSubsAns
    { name: 'POINT_X', off: 8, type: 'u16', count: 5, stride: 12 }, // ...PointX
    { name: 'POINT_Y', off: 12, type: 'u16', count: 5, stride: 12 }, // ...PointY
  ],
  32: [{ name: 'OPEN_CHECK', off: 0x24, type: 'u16', count: 2, stride: 2 }], // GetSubChapterOpenCheck
};

const CHECKSUM_SEED = 0xca953de7; // informational: native verify constant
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

function readLeaf(bytes, at, what) {
  if (at + 4 > bytes.length) fail(`short chunk header for ${what} at ${at}`);
  if (bytes[at] !== 1) {
    fail(`${what} at ${at}: not a leaf (byte0=${bytes[at]})`);
  }
  if (at + 12 > bytes.length) fail(`short leaf prefix for ${what} at ${at}`);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const hdr = view.getUint32(at + 4, true);
  const size = view.getUint32(at + 8, true);
  const codec = hdr & 0x7f;
  if (hdr & 0x80) {
    // The game verifies XOR-words ^ CHECKSUM_SEED here; no xlsx leaf sets the
    // bit, so there is no fixture to prove an implementation against.
    fail(`${what} at ${at}: checksum-bit leaves are not supported (hdr=${hdr.toString(16)})`);
  }
  const csize = hdr >>> 8;
  if (codec === 0) {
    if (at + 12 + size > bytes.length) fail(`short raw leaf ${what} at ${at}`);
    return {
      data: bytes.slice(at + 12, at + 12 + size),
      codec, csize: size, claimedSize: size, actualSize: size,
    };
  }
  if (codec !== 6) fail(`${what} at ${at}: unknown leaf codec ${codec}`);
  if (at + 12 + csize > bytes.length) fail(`short LZMA leaf ${what} at ${at}`);
  const payload = bytes.slice(at + 12, at + 12 + csize);
  let data;
  try {
    data = decompressLzmaAlone(payload);
  } catch (err) {
    fail(`${what} at ${at}: LZMA decode failed: ${err.message}`);
  }
  if (data.length > size) {
    fail(`${what} at ${at}: decoded ${data.length} exceeds claimed ${size}`);
  }
  return { data, codec, csize, claimedSize: size, actualSize: data.length };
}

function sheetName(index) {
  return PROVEN_SET_NAMES[index] ?? `SET_${String(index).padStart(2, '0')}`;
}

function columnName(set, slot, kind) {
  if (set === 2 && slot === 0) return 'FILE_NAME_OFF'; // SetSoundInfos pool use
  if (set === 25 && slot >= 1 && slot <= 5) return 'CLUE_OFF'; // GetSpSubsClueStr
  if (kind === 'pool-offset') {
    return `UNKNOWN_SET${String(set).padStart(2, '0')}_C${slot}_STR`;
  }
  return `UNKNOWN_SET${String(set).padStart(2, '0')}_C${slot}`;
}

/**
 * Parse raw `xlsx.png` bytes into sheets + the string pool.
 * @param {Uint8Array} bytes entire xlsx.png file bytes
 * @returns {{ file, setCount, pool, poolText, sheets }}
 */
export function parseRoP5Tables(bytes) {
  if (!(bytes instanceof Uint8Array)) fail('input must be a Uint8Array');
  if (bytes.length < 24) fail(`file too short (${bytes.length} bytes)`);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = view.getUint32(0, true);
  if (magic !== 0) fail(`unexpected magic ${magic.toString(16)} (want 0 for xlsx)`);
  const flags = view.getUint32(4, true);
  const totalSize = view.getUint32(8, true);
  if (totalSize !== bytes.length) {
    fail(`total-size field ${totalSize} != actual ${bytes.length}`);
  }
  void CHECKSUM_SEED;

  // Top chunk @12: branch with >= 2 children; [0] = info, [1] = sets branch.
  const topHdr = view.getUint32(12, true);
  if ((topHdr & 0xff) === 1) fail('top chunk is a leaf, want a branch');
  const topCount = (topHdr >>> 16) & 0xffff;
  if (topCount < 2) fail(`top chunk has ${topCount} children, need >= 2`);
  const topOffs = [];
  for (let i = 0; i < topCount; i += 1) {
    topOffs.push(U32(view, 16 + i * 4, 'top offset'));
  }
  const topBase = 16 + topCount * 4;

  // Info leaf -> setCount + pool (SetInitData @0x193137).
  const info = readLeaf(bytes, topBase + topOffs[0], 'info');
  if (info.data.length < 8) fail(`info leaf too short (${info.data.length})`);
  const iview = new DataView(info.data.buffer, info.data.byteOffset, info.data.byteLength);
  const setCount = iview.getUint32(0, true) - 4;
  const poolSize = iview.getUint32(4, true);
  if (setCount < 1) fail(`info setCount+4 field gives ${setCount} sets`);
  if (poolSize !== info.data.length - 8) {
    fail(`info pool-size field ${poolSize} != ${info.data.length - 8}`);
  }
  const pool = info.data.slice(8);

  // Sets branch -> one leaf per set (GetReadChunkDepth: top 1, sub i).
  const branchAt = topBase + topOffs[1];
  if (branchAt + 4 > bytes.length) fail(`sets branch outside file at ${branchAt}`);
  const branchHdr = view.getUint32(branchAt, true);
  if ((branchHdr & 0xff) === 1) fail('sets node is a leaf, want a branch');
  const branchCount = (branchHdr >>> 16) & 0xffff;
  if (branchCount < setCount) {
    fail(`sets branch has ${branchCount} children for ${setCount} sets`);
  }
  const branchOffs = [];
  for (let i = 0; i < branchCount; i += 1) {
    branchOffs.push(U32(view, branchAt + 4 + i * 4, 'branch offset'));
  }
  const branchBase = branchAt + 4 + branchCount * 4;

  let poolText;
  try {
    poolText = UTF8_DECODER.decode(pool);
  } catch (err) {
    fail(`pool is not strict UTF-8: ${err.message}`);
  }

  const sheets = {};
  for (let i = 0; i < setCount; i += 1) {
    const at = branchBase + branchOffs[i];
    const leaf = readLeaf(bytes, at, `set ${i}`);
    if (leaf.data.length < 8) fail(`set ${i} at ${at}: shorter than count+stride`);
    const sview = new DataView(leaf.data.buffer, leaf.data.byteOffset, leaf.data.byteLength);
    const count = sview.getUint32(0, true);
    const stride = sview.getUint32(4, true);
    const payloadLen = leaf.data.length - 8;
    if (stride === 0 && count !== 0) fail(`set ${i} at ${at}: stride 0 with count ${count}`);
    // The game memcpys exactly count*stride bytes (SetReadData @0x1930f5) and
    // ignores the rest: set 0 (count 0) carries 4 slack bytes. Mirror that,
    // but fail closed on a SHORT record.
    if (count * stride > payloadLen) {
      fail(`set ${i} at ${at}: short record: count ${count} * stride ${stride} > payload ${payloadLen}`);
    }
    const rows = leaf.data.slice(8, 8 + count * stride);
    const slack = leaf.data.slice(8 + count * stride);
    const slots = stride === 0 ? 0 : stride / 4;
    if (!Number.isInteger(slots)) fail(`set ${i} at ${at}: stride ${stride} not u32-aligned`);
    const poolSlots = new Set(POOL_OFFSET_SLOTS[i] ?? []);
    const columns = [];
    for (let s = 0; s < slots; s += 1) {
      const kind = poolSlots.has(s) ? 'pool-offset' : 'u32';
      columns.push({ slot: s, kind, name: columnName(i, s, kind) });
    }
    // Fail-closed: every claimed pool offset must land inside the pool.
    if (poolSlots.size > 0) {
      const rview = new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
      for (let r = 0; r < count; r += 1) {
        for (const s of poolSlots) {
          const v = rview.getUint32(r * stride + s * 4, true);
          if (v >= pool.length) {
            fail(`set ${i} row ${r} slot ${s}: pool offset ${v} >= ${pool.length}`);
          }
        }
      }
    }
    sheets[`SET_${String(i).padStart(2, '0')}`] = {
      index: i,
      name: sheetName(i),
      count,
      stride,
      rows,
      columns,
      subfields: PROVEN_SUBFIELDS[i] ?? [],
      slackBytes: slack.length,
      slack,
      fileOffset: at,
      codec: leaf.codec,
      csize: leaf.csize,
      claimedSize: leaf.claimedSize,
      actualSize: leaf.actualSize,
    };
  }

  return {
    file: { magic, flags, totalSize, topChildren: topCount, branchChildren: branchCount },
    setCount,
    pool,
    poolText,
    sheets,
  };
}

/**
 * Read one NUL-terminated string from the pool (cf. GetXlsString @0x18d465,
 * hardened: the game adds blindly; the port throws on out-of-range indices).
 * @param {ReturnType<parseRoP5Tables>} tables
 * @param {string} bank must be 'pool'
 * @param {number} id pool byte offset
 */
export function getRoP5Text(tables, bank, id) {
  if (bank !== 'pool') fail(`unknown text bank '${bank}' (want 'pool')`);
  if (!Number.isInteger(id) || id < 0 || id >= tables.pool.length) {
    fail(`pool offset ${id} out of range (pool ${tables.pool.length})`);
  }
  const end = tables.pool.indexOf(0, id);
  if (end < 0) fail(`pool offset ${id}: unterminated string`);
  try {
    return UTF8_DECODER.decode(
      tables.pool.subarray(id, end),
    );
  } catch (err) {
    fail(`pool offset ${id}: invalid UTF-8: ${err.message}`);
  }
}

function sheetOf(tables, index) {
  const key = `SET_${String(index).padStart(2, '0')}`;
  const sheet = tables.sheets[key];
  if (!sheet) fail(`no sheet for set ${index}`);
  return sheet;
}

function rowBase(sheet, row) {
  if (!Number.isInteger(row) || row < 0 || row >= sheet.count) {
    fail(`set ${sheet.index}: row ${row} out of range (${sheet.count})`);
  }
  return row * sheet.stride;
}

/** set02[i]: sound filename pool offset (SetSoundInfos @0x10e584). */
export function getRoP5SoundFileOffset(tables, i) {
  const sheet = sheetOf(tables, 2);
  return sheetView(sheet).getUint32(rowBase(sheet, i), true);
}

/** set01[i] -> set02 -> filename (SetSoundInfos @0x10e546..0x10e588). */
export function getRoP5SoundFileName(tables, i) {
  const s1 = sheetOf(tables, 1);
  const fileIdx = sheetView(s1).getUint16(rowBase(s1, i) + 6, true);
  const s2 = sheetOf(tables, 2);
  if (fileIdx >= s2.count) fail(`set 1 row ${i}: fileIdx ${fileIdx} >= ${s2.count}`);
  return getRoP5Text(tables, 'pool', sheetView(s2).getUint32(rowBase(s2, fileIdx), true));
}

/** Mirror of GetCharIndex @0x18d479: scan set06 s16@+0x1e; -1 if absent. */
export function getRoP5CharIndex(tables, code) {
  const sheet = sheetOf(tables, 6);
  const view = sheetView(sheet);
  const stride = sheet.stride;
  for (let r = 0; r < sheet.count; r += 1) {
    if (view.getInt16(r * stride + 0x1e, true) === code) return r;
  }
  return -1;
}

/** Mirror of GetTalkCharBefMotData @0x18d4ad: s8[row+mot], mot 0..33, else -1. */
export function getRoP5TalkMot(tables, row, mot) {
  const sheet = sheetOf(tables, 20);
  if (row < 0 || row >= sheet.count || mot < 0 || mot > 33) return -1;
  return sheetView(sheet).getInt8(rowBase(sheet, row) + mot);
}

/** Mirror of GetSpInsightStr @0x18d727: string @+0xc+col*4, col 0..5. */
export function getRoP5InsightStr(tables, row, col) {
  const sheet = sheetOf(tables, 23);
  if (row < 0 || row >= sheet.count || col < 0 || col > 5) return null;
  return getRoP5Text(tables, 'pool', sheetView(sheet).getUint32(rowBase(sheet, row) + 0x0c + col * 4, true));
}

/** Mirror of GetSpInsightRightIdx @0x18d6af: s8 @col*2, col 0..5, else -1. */
export function getRoP5InsightRightIdx(tables, row, col) {
  const sheet = sheetOf(tables, 23);
  if (row < 0 || row >= sheet.count || col < 0 || col > 5) return -1;
  return sheetView(sheet).getInt8(rowBase(sheet, row) + col * 2);
}

/** Mirror of GetSpSubsClueStr @0x18d7b1: string @+0x4+col*4, col 0..4. */
export function getRoP5SubsClue(tables, row, col) {
  const sheet = sheetOf(tables, 25);
  if (row < 0 || row >= sheet.count || col < 0 || col > 4) return null;
  return getRoP5Text(tables, 'pool', sheetView(sheet).getUint32(rowBase(sheet, row) + 0x04 + col * 4, true));
}

function subsNum(sheet, row, col, base) {
  if (row < 0 || row >= sheet.count || col < 0 || col > 4) return -1;
  return sheetView(sheet).getInt16(rowBase(sheet, row) + base + col * 12, true);
}

/** Mirror of GetSpSubsAns @0x18d82b: u16 @4+col*12. */
export function getRoP5SubsAns(tables, row, col) {
  return subsNum(sheetOf(tables, 24), row, col, 4);
}

/** Mirror of GetSpSubsPointX @0x18d885: u16 @8+col*12. */
export function getRoP5SubsPointX(tables, row, col) {
  return subsNum(sheetOf(tables, 24), row, col, 8);
}

/** Mirror of GetSpSubsPointY @0x18d8df: u16 @12+col*12. */
export function getRoP5SubsPointY(tables, row, col) {
  return subsNum(sheetOf(tables, 24), row, col, 12);
}

/** Mirror of GetSubChapterOpenCheck @0x18d939: u16 @0x24+col*2, col 0..1. */
export function getRoP5SubChapterOpen(tables, row, col) {
  const sheet = sheetOf(tables, 32);
  if (row < 0 || row >= sheet.count || col < 0 || col > 1) return -1;
  return sheetView(sheet).getInt16(rowBase(sheet, row) + 0x24 + col * 2, true);
}
