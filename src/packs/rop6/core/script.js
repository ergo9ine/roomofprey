// RoP6 (회색도시 2) cflScript bytecode decoder: script000.png framing + tSCP_COMMAND
// streams + chunk-1 numeric filemap (`cflScriptBase::MapScriptToFile @0x200784`).
//
// Shares container framing, 8-byte header walking, and strict UTF-8 text
// resolution with Pack 5 via `src/platform/primitives/cfl-script.js` (`DUP-07`)
// while preserving Pack 6's version (`0x01000001`), chunk cookie (`0x55900a02`),
// corpus opcode ceiling (`252`), and Pack 6's numeric block-to-file routing table.

import { readU32LE } from '../../../platform/primitives/binary.js';
import { PackError } from '../../../platform/primitives/errors.js';
import {
  CFL_SCRIPT_MAGIC,
  CFL_LZMA_FLAG,
  resolveStrictUtf8Text,
  walkCflCommands,
  parseCflScriptFile,
  decodeCflScriptFile,
} from '../../../platform/primitives/cfl-script.js';

export const ROP6_SCRIPT_MAGIC = CFL_SCRIPT_MAGIC;
export const ROP6_SCRIPT_VERSION = 0x01000001;
export const ROP6_CHUNK_COOKIE = 0x55900a02;
export const ROP6_LZMA_FLAG = CFL_LZMA_FLAG;
export const ROP6_MAX_OP = 252;

function rop6ScriptError(kind, message, info = {}) {
  return new PackError('ROP6_SCRIPT', `${kind}: ${message}`, { kind, detail: info, info, props: info });
}

export const ROP6_FILEMAP_ID_SHORTCUT = 1000;
export const ROP6_FILEMAP_COUNT_OFF = 6;
export const ROP6_FILEMAP_RECORD_AT = 8;
export const ROP6_FILEMAP_STRIDE = 12;

export function parseRoP6ScriptFileMap(lane, { chunkIndex = 1 } = {}) {
  if (!(lane instanceof Uint8Array)) {
    throw rop6ScriptError('bad-input', 'filemap lane must be a Uint8Array', { chunkIndex });
  }
  if (lane.length < ROP6_FILEMAP_RECORD_AT) {
    throw rop6ScriptError('filemap-short', `lane ${lane.length} B < ${ROP6_FILEMAP_RECORD_AT}-byte header`, { chunkIndex });
  }
  const sizeField = readU32LE(lane, 0);
  const stride = lane[4] | (lane[5] << 8);
  const count = lane[6] | (lane[7] << 8);
  if (stride !== ROP6_FILEMAP_STRIDE) {
    throw rop6ScriptError('filemap-stride', `u16@4 = ${stride}, want 12`, { chunkIndex });
  }
  if (count === 0 || ROP6_FILEMAP_RECORD_AT + count * ROP6_FILEMAP_STRIDE > lane.length) {
    throw rop6ScriptError('filemap-count', `count ${count} does not fit lane ${lane.length}`, { chunkIndex });
  }
  const records = [];
  for (let k = 0; k < count; k += 1) {
    const at = ROP6_FILEMAP_RECORD_AT + k * ROP6_FILEMAP_STRIDE;
    const n = readU32LE(lane, at);
    const lo = readU32LE(lane, at + 4);
    const hi = readU32LE(lane, at + 8);
    if (hi < lo) {
      throw rop6ScriptError('filemap-record', `record ${k} @${at}: hi ${hi} < lo ${lo}`, { chunkIndex, at });
    }
    records.push({ at, lo, hi, n });
  }
  const end = ROP6_FILEMAP_RECORD_AT + count * ROP6_FILEMAP_STRIDE;
  const dead = [];
  let p = end;
  let prevHi = records[count - 1].hi;
  while (p + ROP6_FILEMAP_STRIDE <= lane.length) {
    const n = readU32LE(lane, p);
    const lo = readU32LE(lane, p + 4);
    const hi = readU32LE(lane, p + 8);
    if (hi !== lo + 999 || lo !== prevHi + 1 || n !== dead.length + count) break;
    dead.push({ at: p, kind: 'record', lo, hi, n });
    prevHi = hi;
    p += ROP6_FILEMAP_STRIDE;
  }
  if (p + 8 <= lane.length && readU32LE(lane, p + 4) === readU32LE(lane, p) + 999) {
    dead.push({ at: p, kind: 'truncated', lo: readU32LE(lane, p), hi: readU32LE(lane, p + 4) });
    p += 8;
  }
  return {
    chunkIndex,
    sizeField,
    stride,
    count,
    records,
    recordsEnd: end,
    dead,
    textAt: p,
    bytes: lane.length,
  };
}

export function mapRoP6FileOfBlock(map, id) {
  if (!Number.isInteger(id) || id < 0) {
    return { file: -1, why: `id ${JSON.stringify(id)} is not a non-negative integer` };
  }
  if (id < ROP6_FILEMAP_ID_SHORTCUT) return { file: 0, shortcut: true };
  for (const r of map.records) {
    if (id >= r.lo && id <= r.hi) return { file: r.n, record: r };
  }
  return { file: -1, why: `id ${id} matches none of the ${map.records.length} counted records (range gap)` };
}

export function resolveRoP6Text(stream, bank, off, filemap = null) {
  const abs = bank + off;
  if (abs < 0 || abs >= stream.length) {
    return { error: { kind: 'text-oob', detail: `offset ${off} lands at stream+${abs} (len ${stream.length})` } };
  }
  if (filemap && off >= 0 && off < filemap.textAt) {
    let end = abs;
    while (end < stream.length && stream[end] !== 0) end += 1;
    const where = off < ROP6_FILEMAP_RECORD_AT
      ? 'header'
      : (off < filemap.recordsEnd ? 'record' : 'dead-tail');
    const records = [];
    if (where === 'record') {
      const k = Math.floor((off - ROP6_FILEMAP_RECORD_AT) / ROP6_FILEMAP_STRIDE);
      for (let j = k; j < filemap.records.length; j += 1) {
        const r = filemap.records[j];
        if (r.at >= end - bank) break;
        records.push(r);
      }
    } else if (where === 'dead-tail') {
      for (const d of filemap.dead) {
        if (d.at + 12 > off && d.at < end - bank) records.push(d);
      }
    }
    return { numeric: { at: off, streamAt: abs, len: end - abs, where, records } };
  }
  return resolveStrictUtf8Text(stream, abs, off, { roundtrip: false });
}

export function parseRoP6Script(stream, { bank, count, chunkIndex = -1, strictBwd = true, maxOp = ROP6_MAX_OP } = {}) {
  return walkCflCommands(stream, {
    bank,
    count,
    chunkIndex,
    maxOp,
    strictBwd,
    rangeLabel: 'pack-6 ceiling',
    errorCode: 'ROP6_SCRIPT',
  });
}

/**
 * Zero-allocation command/block census & validator for one RoP6 script chunk
 * (`PERF-18`): runs the exact same header, opcode-bound, `bwd`-chain, exact
 * bank EOF, and opcode-1 marker-count validations as `parseRoP6Script` without
 * allocating and discarding 39,618 block objects + 303,665 command objects.
 */
export function countRoP6Script(stream, { bank, count, chunkIndex = -1, strictBwd = true, maxOp = ROP6_MAX_OP } = {}) {
  if (!(stream instanceof Uint8Array)) {
    throw rop6ScriptError('bad-input', 'stream must be a Uint8Array', { chunkIndex });
  }
  if (!Number.isInteger(bank) || bank < 0 || bank > stream.length) {
    throw rop6ScriptError('bad-bank', `bank ${bank} outside stream len ${stream.length}`, { chunkIndex });
  }
  if (!Number.isInteger(count) || count < 0) {
    throw rop6ScriptError('bad-count', `count ${count} is not a u32`, { chunkIndex });
  }
  let markers = 0;
  let commands = 0;
  let at = 0;
  let prevFwd = -1;
  let curBlockId = null;

  while (at < bank) {
    if (at + 8 > bank) {
      throw rop6ScriptError('truncated-header', `8-byte header at ${at} overruns bank ${bank}`, { chunkIndex, at });
    }
    const op = stream[at] | (stream[at + 1] << 8);
    const fwd = stream[at + 2];
    const bwd = stream[at + 3];
    if (op > maxOp) {
      throw rop6ScriptError(
        'unknown-opcode',
        `op ${op} beyond pack-6 ceiling 0..${maxOp}`,
        { chunkIndex, op, at, block: curBlockId },
      );
    }
    const wantBwd = prevFwd < 0 ? 0 : prevFwd;
    if (strictBwd && bwd !== wantBwd) {
      throw rop6ScriptError(
        'bwd-chain',
        `op ${op} at ${at}: bwd=${bwd}, want prev-fwd=${wantBwd}`,
        { chunkIndex, op, at, block: curBlockId },
      );
    }
    if (at + 8 + fwd > bank) {
      throw rop6ScriptError(
        'overrun',
        `op ${op} at ${at}: fwd=${fwd} overruns bank ${bank}`,
        { chunkIndex, op, at, block: curBlockId },
      );
    }
    if (op === 1) {
      curBlockId = at + 12 <= stream.length ? readU32LE(stream, at + 8) : 0;
      markers += 1;
    }
    commands += 1;
    prevFwd = fwd;
    at += 8 + fwd;
  }

  if (at !== bank) {
    throw rop6ScriptError('inexact-eof', `walk ended at ${at}, bank ${bank}`, { chunkIndex, at });
  }
  if (markers !== count) {
    throw rop6ScriptError(
      'marker-count',
      `found ${markers} opcode-1 markers, chunk header says ${count}`,
      { chunkIndex, markers, count },
    );
  }
  return { blocks: markers, commands };
}

export function parseRoP6ScriptFile(bytes, { decompress = null } = {}) {
  return parseCflScriptFile(bytes, {
    version: ROP6_SCRIPT_VERSION,
    chunkCookie: ROP6_CHUNK_COOKIE,
    cookieErrorKind: 'bad-cookie',
    cookieLabel: 'cookie',
    includeCookie: true,
    lzmaFlag: ROP6_LZMA_FLAG,
    flagHint: ' (fnDecompress2 gate @0x1e7a9c)',
    decompress,
    errorCode: 'ROP6_SCRIPT',
  });
}

export function decodeRoP6File(bytes, { decompress = null, ...streamOpts } = {}) {
  return decodeCflScriptFile(bytes, {
    parseFile: parseRoP6ScriptFile,
    parseStream: parseRoP6Script,
    includeBankMeta: true,
    decompress,
    errorCode: 'ROP6_SCRIPT',
    streamOpts,
  });
}
