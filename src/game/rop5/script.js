// RoP5 cflScript bytecode decoder: script000.png framing + tSCP_COMMAND streams.
//
// Provenance (guest binary .analysis/rop5/native/assets/guest/libmyst.original.arm32):
// - Command walk: cflScriptBase::ForwardCommand @0x1d7439 (cursor += 8 + u8[2]),
//   BackwardCommand @0x1d744d (cursor -= 8 + u8[3]), NextCommand @0x1d8025.
// - Header: u16 opcode @0, u8 fwd @2, u8 bwd @3, u8 var-flags @4 (bit N = arg N
//   from variable), u8 bank-flags @5 (bit N = arg N from LOCAL bank), u8 @6
//   (bit N = arg N textbank-relative; honored by op3's loop @0x1d924e only),
//   u8 argc @7. @6 is 0 for all 193004 corpus commands; no other reader found.
// - File framing: cResourceManager::LoadScript @0x18fced (always opens
//   "script%03d.png" % 0, seeks to 12, reads count, reads 16-byte headers,
//   loads chunk fileNo+1) + LoadScriptSub @0x18fbe7 (8-byte chunk header:
//   flag byte 0 = raw else LZMA-Alone via fnDecompress2 @0x1c0b4c requiring
//   flag&0x7f == 6; u24@1 = src len; u32@4 = dst len).
// - The 16-byte file table + LZMA container header is P5-A's territory
//   (src/render/rop5/ftt.js); that module does not exist yet, so the framing
//   below is parsed locally (see report B-script.md "container handoff").
// - Dispatch: RunRunning @0x1d8325 (op <= 59 -> vtable+8 Reserved;
//   op >= 60 -> vtable+0x18 Game); SetThreadFunc jump table @0x110918
//   (ops 61..259); Reserved_0 tbh table @0x1d8aca (ops 2..57); router
//   cflScript::RunRunningReserved @0x10c39d (ops 14/15/37/38).
// - Opcode layouts/handlers: ./opcodes.js (per-op case addrs + reads).
//
// This module is a pure decoder: no host, no VM runner, no var-bank state.
// Indirect (var-sourced) args and var-pointer texts expose their raw index
// bytes and are marked needsVm: resolving them requires VM state this job
// does not build.

import { ROP5_OPCODES, ROP5_MAX_OP } from './opcodes.js';

export const ROP5_SCRIPT_MAGIC = 0x00000000;
export const ROP5_SCRIPT_VERSION = 0x05000001;
export const ROP5_CHUNK_CONST = 0x70d22702;
export const ROP5_LZMA_FLAG = 6;

const WW = { u8: 1, i8: 1, u16: 2, i16: 2, u32: 4 };

export class RoP5ScriptError extends Error {
  constructor(kind, message, info = {}) {
    super(`${kind}: ${message}`);
    this.name = 'RoP5ScriptError';
    this.kind = kind;
    Object.assign(this, info);
  }
}

function u16le(b, o) {
  return b[o] | (b[o + 1] << 8);
}

function u32le(b, o) {
  return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
}

function readWidthed(b, o, w) {
  switch (w) {
    case 'u8': return b[o];
    case 'i8': return (b[o] << 24) >> 24;
    case 'u16': return u16le(b, o);
    case 'i16': return (u16le(b, o) << 16) >> 16;
    case 'u32': return u32le(b, o);
    default: throw new RoP5ScriptError('bad-width', `unknown arg width ${w}`);
  }
}

// Which @4 bit gates arg N (null = never indirect)? Engine rule, proven per op:
// explicit fm override > positional bit N in b4 > shared bit 0 > never.
function honoredFlagBit(row, n, argCount) {
  if (row.fm && Object.hasOwn(row.fm, String(n))) return row.fm[String(n)];
  if (row.b4.includes(n)) return n;
  if (row.shared) return 0;
  void argCount;
  return null;
}

function honoredBankBit(row, n) {
  if (row.b5.includes(n)) return n;
  if (row.b5.includes(0)) return 0;
  return null;
}

// Best-effort text resolution. Structurally valid commands CAN carry wild text
// offsets (dead code the engine never runs: e.g. chunk 29 op243 @892 has
// u32@8 = 123456 in a 6996-byte stream). So resolution never throws: it
// returns { text } or { error: { kind, detail } } and the caller records it.
function tryResolveText(stream, abs, off) {
  if (abs < 0 || abs >= stream.length) {
    return { error: { kind: 'text-oob', detail: `offset ${off} lands at stream+${abs} (len ${stream.length})` } };
  }
  let end = abs;
  while (end < stream.length && stream[end] !== 0) end++;
  if (end >= stream.length) {
    return { error: { kind: 'text-unterm', detail: `no NUL terminator from stream+${abs}` } };
  }
  const raw = stream.subarray(abs, end);
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(raw);
  } catch {
    return { error: { kind: 'text-utf8', detail: `${raw.length} bytes at stream+${abs} are not strict UTF-8` } };
  }
  const rt = new TextEncoder().encode(text);
  if (rt.length !== raw.length || !rt.every((v, i) => v === raw[i])) {
    return { error: { kind: 'text-roundtrip', detail: `text at stream+${abs} fails byte-identical re-encode` } };
  }
  return { text };
}

function splitArgv(cmd, at, fwd, flags4, flags5, row, bank, stream, ctxBase) {
  const argv = [];
  const covered = new Array(fwd).fill(false);
  const positions = row.av ?? [];
  for (let i = 0; i < positions.length; i++) {
    const [w, off, opts = {}] = positions[i];
    const span = WW[w];
    if (off < 8 || off + span > 8 + fwd) {
      throw new RoP5ScriptError(
        'truncated-arg',
        `op ${cmd.op} arg ${i} [${w}@${off}] exceeds fwd=${fwd}`,
        { ...ctxBase, op: cmd.op, at, arg: i },
      );
    }
    for (let k = off; k < off + span; k++) covered[k - 8] = true;
    const raw = readWidthed(cmd.bytes, at + off, w);
    const flagBit = honoredFlagBit(row, i, positions.length);
    const indirect = flagBit !== null && ((flags4 >>> flagBit) & 1) === 1;
    const bankBit = honoredBankBit(row, i);
    const bankName = bankBit !== null && ((flags5 >>> bankBit) & 1) === 1 ? 'local' : 'global';
    let index = null;
    if (indirect) {
      // The var-slot index: same bytes at width i?, or split bytes at io.
      const iw = opts.i ?? w;
      const io = opts.io ?? off;
      if (io < 8 || io + WW[iw] > 8 + fwd) {
        throw new RoP5ScriptError(
          'truncated-index',
          `op ${cmd.op} arg ${i} index [${iw}@${io}] exceeds fwd=${fwd}`,
          { ...ctxBase, op: cmd.op, at, arg: i },
        );
      }
      index = readWidthed(cmd.bytes, at + io, iw);
    }
    let text = null;
    let textError = null;
    let needsVm = indirect;
    if (opts.t) {
      const tm = opts.tm ?? 0;
      if ((flags4 & tm) === 0) {
        const r = tryResolveText(stream, bank + raw, raw);
        if (r.text !== undefined) text = r.text;
        else textError = r.error;
      } else {
        needsVm = true;
      }
    }
    argv.push({ i, w, off, raw, indirect, flagBit, bank: bankName, index, needsVm, text, textError, unread: opts.u ?? false, dest: opts.d ?? false });
  }
  const extra = [];
  for (let k = 0; k < fwd; k++) if (!covered[k]) extra.push(cmd.bytes[at + 8 + k]);
  return { argv, extra };
}

// Decode one mapped script stream (post-LZMA bytes) into blocks.
// bank: databank offset in stream (chunk hdrA - 8; text base = stream[bank]).
// count: expected opcode-1 marker count (chunk hdrB; MapScriptMem contract).
// Throws on structural faults only: unknown opcode (> 259), truncation/overrun,
// bwd-chain break (strictBwd), marker-count mismatch. Text resolution never
// throws (wild offsets exist in dead code); failures land in arg.textError.
// Every refusal names op/offset/block.
export function parseRoP5Script(stream, { bank, count, chunkIndex = -1, resolveText = true, strictBwd = true } = {}) {
  if (!(stream instanceof Uint8Array)) {
    throw new RoP5ScriptError('bad-input', 'stream must be a Uint8Array', { chunkIndex });
  }
  if (!Number.isInteger(bank) || bank < 0 || bank > stream.length) {
    throw new RoP5ScriptError('bad-bank', `bank ${bank} outside stream len ${stream.length}`, { chunkIndex });
  }
  if (!Number.isInteger(count) || count < 0) {
    throw new RoP5ScriptError('bad-count', `count ${count} is not a u32`, { chunkIndex });
  }
  const blocks = [];
  let cur = null;
  let markers = 0;
  let at = 0;
  let prevFwd = -1;
  const ctxBase = { chunkIndex };
  while (at < bank) {
    if (at + 8 > bank) {
      throw new RoP5ScriptError('truncated-header', `8-byte header at ${at} overruns bank ${bank}`, { ...ctxBase, at });
    }
    const op = u16le(stream, at);
    const fwd = stream[at + 2];
    const bwd = stream[at + 3];
    if (op > ROP5_MAX_OP) {
      throw new RoP5ScriptError(
        'unknown-opcode',
        `op ${op} beyond dispatch range 0..${ROP5_MAX_OP}`,
        { ...ctxBase, op, at, block: cur?.id ?? null },
      );
    }
    if (strictBwd) {
      const want = prevFwd < 0 ? 0 : prevFwd;
      if (bwd !== want) {
        throw new RoP5ScriptError(
          'bwd-chain',
          `op ${op} at ${at}: bwd=${bwd}, want prev-fwd=${want}`,
          { ...ctxBase, op, at, block: cur?.id ?? null },
        );
      }
    }
    if (at + 8 + fwd > bank) {
      throw new RoP5ScriptError(
        'overrun',
        `op ${op} at ${at}: fwd=${fwd} overruns bank ${bank}`,
        { ...ctxBase, op, at, block: cur?.id ?? null },
      );
    }
    const row = ROP5_OPCODES[op];
    const flags4 = stream[at + 4];
    const flags5 = stream[at + 5];
    const rsv6 = stream[at + 6];
    const argc = stream[at + 7];
    const cmd = { op, bytes: stream, at };
    const argBytes = Array.from(stream.subarray(at + 8, at + 8 + fwd));
    const { argv, extra } = splitArgv(cmd, at, fwd, flags4, flags5, row, bank, stream, ctxBase);
    const full = {
      op,
      opName: row.n,
      args: { bytes: argBytes, flags: flags4, bank: flags5, rsv6, argc, argv, extra },
      at,
    };
    if (!resolveText) {
      for (const a of argv) {
        if (a.text !== null || a.textError !== null) {
          a.text = null;
          a.textError = null;
          a.needsVm = true;
        }
      }
    }
    if (op === 1) {
      if (cur) blocks.push(cur);
      cur = { id: u32le(stream, at + 8), offset: at, commands: [] };
      markers++;
    }
    if (!cur) cur = { id: null, offset: 0, commands: [] };
    cur.commands.push(full);
    prevFwd = fwd;
    at += 8 + fwd;
  }
  if (at !== bank) {
    throw new RoP5ScriptError('inexact-eof', `walk ended at ${at}, bank ${bank}`, { ...ctxBase, at });
  }
  if (cur) blocks.push(cur);
  if (markers !== count) {
    throw new RoP5ScriptError(
      'marker-count',
      `found ${markers} opcode-1 markers, chunk header says ${count}`,
      { ...ctxBase, markers, count },
    );
  }
  return { blocks };
}

// Frame a script000.png container: header + 16-byte chunk table + payloads.
// P5-A owns container decoding; their ftt.js does not exist yet, so the header
// is parsed locally (see file doc comment). LZMA-Alone payloads (flag 6) need
// an injected decompress(payload, expectedLen) -> Uint8Array; without one the
// framer throws fail-closed instead of guessing.
export function parseRoP5ScriptFile(bytes, { decompress = null } = {}) {
  if (!(bytes instanceof Uint8Array)) throw new RoP5ScriptError('bad-input', 'file bytes must be a Uint8Array');
  if (bytes.length < 16) throw new RoP5ScriptError('short-file', `file len ${bytes.length} < 16`);
  const magic = u32le(bytes, 0);
  const version = u32le(bytes, 4);
  const total = u32le(bytes, 8);
  const count = u32le(bytes, 12);
  if (magic !== ROP5_SCRIPT_MAGIC) {
    throw new RoP5ScriptError('bad-magic', `u32@0 = 0x${magic.toString(16)}, want 0x0 (script container)`, { magic });
  }
  if (version !== ROP5_SCRIPT_VERSION) {
    throw new RoP5ScriptError('bad-version', `u32@4 = 0x${version.toString(16)}, want 0x5000001`, { version });
  }
  if (total !== bytes.length) {
    throw new RoP5ScriptError('bad-total', `u32@8 = ${total}, file len ${bytes.length}`, { total });
  }
  if (count < 1 || count > 10000 || 16 + 16 * count > bytes.length) {
    throw new RoP5ScriptError('bad-count', `chunk count ${count} implausible for len ${bytes.length}`, { count });
  }
  const chunks = [];
  let prevOff = 16 + 16 * count;
  for (let i = 0; i < count; i++) {
    const o = 16 + 16 * i;
    const fileOff = u32le(bytes, o);
    const constA = u32le(bytes, o + 4);
    const hdrA = u32le(bytes, o + 8);
    const hdrB = u32le(bytes, o + 12);
    if (constA !== ROP5_CHUNK_CONST) {
      throw new RoP5ScriptError('bad-entry', `chunk ${i}: tag 0x${constA.toString(16)}, want 0x70d22702`, { chunkIndex: i });
    }
    if (fileOff < prevOff || fileOff + 8 > bytes.length) {
      throw new RoP5ScriptError('bad-offset', `chunk ${i}: offset ${fileOff} unordered/out-of-bounds`, { chunkIndex: i });
    }
    const flag = bytes[fileOff];
    let srcLen;
    let dstLen;
    if (flag === 0) {
      dstLen = u32le(bytes, fileOff + 4);
      srcLen = dstLen;
    } else if (flag === ROP5_LZMA_FLAG) {
      srcLen = u32le(bytes, fileOff) >>> 8;
      dstLen = u32le(bytes, fileOff + 4);
    } else {
      throw new RoP5ScriptError('bad-flag', `chunk ${i}: flag ${flag}, want 0 or 6`, { chunkIndex: i });
    }
    if (fileOff + 8 + srcLen > bytes.length) {
      throw new RoP5ScriptError('chunk-overrun', `chunk ${i}: payload overruns file`, { chunkIndex: i });
    }
    prevOff = fileOff + 8 + srcLen;
    const payload = bytes.subarray(fileOff + 8, fileOff + 8 + srcLen);
    let stream = null;
    if (flag === 0) {
      stream = payload;
    } else if (decompress) {
      stream = decompress(payload, dstLen);
      if (!(stream instanceof Uint8Array) || stream.length !== dstLen) {
        throw new RoP5ScriptError('lzma-length', `chunk ${i}: want ${dstLen} bytes`, { chunkIndex: i });
      }
    }
    chunks.push({ index: i, fileOff, hdrA, hdrB, flag, srcLen, dstLen, payload, stream });
  }
  // Inter-chunk gaps must be zero padding; trailing bytes after the last chunk
  // are an uninterpreted footer (script000: 42 bytes incl. an ASCII fragment).
  for (let i = 0; i < chunks.length; i++) {
    const end = chunks[i].fileOff + 8 + chunks[i].srcLen;
    const next = i + 1 < chunks.length ? chunks[i + 1].fileOff : bytes.length;
    for (let p = end; p < next; p++) {
      if (bytes[p] !== 0 && i + 1 < chunks.length) {
        throw new RoP5ScriptError('gap-nonzero', `nonzero pad byte ${p} after chunk ${i}`, { chunkIndex: i, at: p });
      }
    }
  }
  const lastEnd = chunks[chunks.length - 1].fileOff + 8 + chunks[chunks.length - 1].srcLen;
  const footer = bytes.subarray(lastEnd);
  return { magic, version, total, count, chunks, footer };
}

// Full-file decode: frame + decode every script chunk (chunk 0 is a 4-byte
// info chunk, not commands). Returns per-chunk block lists.
export function decodeRoP5File(bytes, { decompress = null, ...streamOpts } = {}) {
  const file = parseRoP5ScriptFile(bytes, { decompress });
  const out = [];
  for (const c of file.chunks) {
    if (c.index === 0) {
      if (c.flag !== 0 || c.dstLen !== 4 || c.hdrB !== 0) {
        throw new RoP5ScriptError('bad-info-chunk', 'chunk 0 must be the 4-byte info chunk', { chunkIndex: 0 });
      }
      out.push({ index: 0, info: u32le(c.payload, 0), blocks: [] });
      continue;
    }
    if (!c.stream) {
      throw new RoP5ScriptError('no-stream', `chunk ${c.index}: LZMA with no decompress fn`, { chunkIndex: c.index });
    }
    const bank = c.hdrA - 8;
    const { blocks } = parseRoP5Script(c.stream, { bank, count: c.hdrB, chunkIndex: c.index, ...streamOpts });
    out.push({ index: c.index, blocks });
  }
  return { file: { magic: file.magic, version: file.version, total: file.total, count: file.count }, chunks: out };
}
