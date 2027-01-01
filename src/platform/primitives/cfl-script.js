// @ts-check
/**
 * Generic `cflScript` (`script000.png`) container framer, 8-byte header command
 * walker, and strict NUL-terminated UTF-8 text resolver (Packs 5 & 6,
 * `E10` §2.2 `DUP-07`).
 *
 * Pure, browser-global-free primitive. Every pack-specific constant (`version`,
 * `chunkCookie`, `maxOp`, opcode argument decoder, numeric filemap) is passed
 * explicitly by the caller (`src/game/rop5/script.js` & `src/game/rop6/script.js`).
 */

import { readU16LE, readU32LE } from './binary.js';
import { PackError } from './errors.js';

export const CFL_SCRIPT_MAGIC = 0x00000000;
export const CFL_LZMA_FLAG = 6;

const STRICT_UTF8_DECODER = new TextDecoder('utf-8', { fatal: true });
const UTF8_ENCODER = new TextEncoder();

/**
 * Raw 8-byte-header command handed to `buildCommand` callbacks.
 * @typedef {object} CflRawCommand
 * @property {number} op
 * @property {number} at
 * @property {number} fwd
 * @property {number} bwd
 * @property {number} flags4
 * @property {number} flags5
 * @property {number} rsv6
 * @property {number} argc
 * @property {Uint8Array} stream
 * @property {number} [bank]
 * @property {Record<string, any>} [ctxBase]
 */

/**
 * @param {string} code
 * @param {string} kind
 * @param {string} message
 * @param {Record<string, unknown>} [info]
 */
function cflScriptError(code, kind, message, info = {}) {
  return new PackError(code, `${kind}: ${message}`, { kind, detail: info, info, props: info });
}

/**
 * Resolve one NUL-terminated strict UTF-8 string starting at `stream[abs]`.
 * Never throws: returns `{ text, bytes }` or `{ error: { kind, detail } }`.
 * @param {Uint8Array} stream
 * @param {number} abs
 * @param {number} off
 * @param {{ roundtrip?: boolean }} [options]
 * @returns {{ text: string, bytes: number } | { error: { kind: string, detail: string } }}
 */
export function resolveStrictUtf8Text(stream, abs, off, { roundtrip = false } = {}) {
  if (abs < 0 || abs >= stream.length) {
    return { error: { kind: 'text-oob', detail: `offset ${off} lands at stream+${abs} (len ${stream.length})` } };
  }
  let end = abs;
  while (end < stream.length && stream[end] !== 0) end += 1;
  if (end >= stream.length) {
    return { error: { kind: 'text-unterm', detail: `no NUL terminator from stream+${abs}` } };
  }
  const raw = stream.subarray(abs, end);
  let text;
  try {
    text = STRICT_UTF8_DECODER.decode(raw);
  } catch {
    return { error: { kind: 'text-utf8', detail: `${raw.length} bytes at stream+${abs} are not strict UTF-8` } };
  }
  if (roundtrip) {
    const rt = UTF8_ENCODER.encode(text);
    if (rt.length !== raw.length || !rt.every((v, i) => v === raw[i])) {
      return { error: { kind: 'text-roundtrip', detail: `text at stream+${abs} fails byte-identical re-encode` } };
    }
  }
  return { text, bytes: raw.length };
}

/**
 * @param {Uint8Array} stream
 * @param {number} bank
 * @param {number} count
 * @param {number} chunkIndex
 * @param {string} errorCode
 */
function validateWalkInputs(stream, bank, count, chunkIndex, errorCode) {
  if (!(stream instanceof Uint8Array)) {
    throw cflScriptError(errorCode, 'bad-input', 'stream must be a Uint8Array', { chunkIndex });
  }
  if (!Number.isInteger(bank) || bank < 0 || bank > stream.length) {
    throw cflScriptError(errorCode, 'bad-bank', `bank ${bank} outside stream len ${stream.length}`, { chunkIndex });
  }
  if (!Number.isInteger(count) || count < 0) {
    throw cflScriptError(errorCode, 'bad-count', `count ${count} is not a u32`, { chunkIndex });
  }
}

/** @param {CflRawCommand} raw */
function defaultBuildCommand(raw) {
  return {
    op: raw.op,
    at: raw.at,
    fwd: raw.fwd,
    bwd: raw.bwd,
    flags4: raw.flags4,
    flags5: raw.flags5,
    rsv6: raw.rsv6,
    argc: raw.argc,
    args: raw.stream.subarray(raw.at + 8, raw.at + 8 + raw.fwd),
  };
}

/**
 * Read and validate the 8-byte command header at `at`: bounds, opcode range,
 * `bwd`-chain continuity, and `fwd` overrun. Returns the decoded fields.
 * @param {Uint8Array} stream
 * @param {number} at
 * @param {number} bank
 * @param {number} prevFwd
 * @param {{
 *   maxOp: number,
 *   strictBwd: boolean,
 *   rangeLabel: string,
 *   errorCode: string,
 *   ctxBase: Record<string, any>,
 *   cur: { id: number | null, offset: number, commands: any[] } | null,
 * }} ctx
 * @returns {{ op: number, fwd: number, bwd: number }}
 */
function readValidatedCommandHeader(stream, at, bank, prevFwd, ctx) {
  if (at + 8 > bank) {
    throw cflScriptError(ctx.errorCode, 'truncated-header', `8-byte header at ${at} overruns bank ${bank}`, { ...ctx.ctxBase, at });
  }
  const op = readU16LE(stream, at);
  const fwd = stream[at + 2];
  const bwd = stream[at + 3];
  if (op > ctx.maxOp) {
    throw cflScriptError(
      ctx.errorCode,
      'unknown-opcode',
      `op ${op} beyond ${ctx.rangeLabel} 0..${ctx.maxOp}`,
      { ...ctx.ctxBase, op, at, block: ctx.cur?.id ?? null },
    );
  }
  const wantBwd = prevFwd < 0 ? 0 : prevFwd;
  if (ctx.strictBwd && bwd !== wantBwd) {
    throw cflScriptError(
      ctx.errorCode,
      'bwd-chain',
      `op ${op} at ${at}: bwd=${bwd}, want prev-fwd=${wantBwd}`,
      { ...ctx.ctxBase, op, at, block: ctx.cur?.id ?? null },
    );
  }
  if (at + 8 + fwd > bank) {
    throw cflScriptError(
      ctx.errorCode,
      'overrun',
      `op ${op} at ${at}: fwd=${fwd} overruns bank ${bank}`,
      { ...ctx.ctxBase, op, at, block: ctx.cur?.id ?? null },
    );
  }
  return { op, fwd, bwd };
}

/**
 * Walk a post-LZMA `cflScript` command stream (`tSCP_COMMAND` 8-byte headers)
 * into `{ blocks }`, validating opcode bounds, `bwd`-chain continuity, exact
 * bank EOF, and opcode-1 block marker count.
 * @param {Uint8Array} stream
 * @param {{
 *   bank: number,
 *   count: number,
 *   chunkIndex?: number,
 *   maxOp: number,
 *   strictBwd?: boolean,
 *   rangeLabel?: string,
 *   errorCode?: string,
 *   buildCommand?: (raw: CflRawCommand) => any,
 * }} [options]
 * @returns {{ blocks: Array<{ id: number | null, offset: number, commands: any[] }> }}
 */
export function walkCflCommands(stream, {
  bank,
  count,
  chunkIndex = -1,
  maxOp,
  strictBwd = true,
  rangeLabel = 'dispatch range',
  errorCode = 'CFL_SCRIPT',
  buildCommand = defaultBuildCommand,
} = /** @type {any} */ ({})) {
  validateWalkInputs(stream, bank, count, chunkIndex, errorCode);
  const blocks = [];
  let cur = /** @type {{ id: number | null, offset: number, commands: any[] } | null} */ (null);
  let markers = 0;
  let at = 0;
  let prevFwd = -1;
  const ctxBase = { chunkIndex };

  while (at < bank) {
    const { op, fwd, bwd } = readValidatedCommandHeader(stream, at, bank, prevFwd, {
      maxOp,
      strictBwd,
      rangeLabel,
      errorCode,
      ctxBase,
      cur,
    });
    const cmd = buildCommand({
      op,
      at,
      fwd,
      bwd,
      flags4: stream[at + 4],
      flags5: stream[at + 5],
      rsv6: stream[at + 6],
      argc: stream[at + 7],
      stream,
      bank,
      ctxBase,
    });
    if (op === 1) {
      if (cur) blocks.push(cur);
      cur = { id: readU32LE(stream, at + 8), offset: at, commands: [] };
      markers += 1;
    }
    if (!cur) cur = { id: null, offset: 0, commands: [] };
    cur.commands.push(cmd);
    prevFwd = fwd;
    at += 8 + fwd;
  }

  if (at !== bank) {
    throw cflScriptError(errorCode, 'inexact-eof', `walk ended at ${at}, bank ${bank}`, { ...ctxBase, at });
  }
  if (cur) blocks.push(cur);
  if (markers !== count) {
    throw cflScriptError(
      errorCode,
      'marker-count',
      `found ${markers} opcode-1 markers, chunk header says ${count}`,
      { ...ctxBase, markers, count },
    );
  }
  return { blocks };
}

/**
 * @param {Uint8Array} bytes
 * @param {number} expectedVersion
 * @param {string} errorCode
 * @returns {{ magic: number, version: number, total: number, count: number }}
 */
function validateFileHeader(bytes, expectedVersion, errorCode) {
  if (!(bytes instanceof Uint8Array)) throw cflScriptError(errorCode, 'bad-input', 'file bytes must be a Uint8Array');
  if (bytes.length < 16) throw cflScriptError(errorCode, 'short-file', `file len ${bytes.length} < 16`);
  const magic = readU32LE(bytes, 0);
  const version = readU32LE(bytes, 4);
  const total = readU32LE(bytes, 8);
  const count = readU32LE(bytes, 12);
  if (magic !== CFL_SCRIPT_MAGIC) {
    throw cflScriptError(errorCode, 'bad-magic', `u32@0 = 0x${magic.toString(16)}, want 0x0 (script container)`, { magic });
  }
  if (version !== expectedVersion) {
    throw cflScriptError(errorCode, 'bad-version', `u32@4 = 0x${version.toString(16)}, want 0x${expectedVersion.toString(16)}`, { version });
  }
  if (total !== bytes.length) {
    throw cflScriptError(errorCode, 'bad-total', `u32@8 = ${total}, file len ${bytes.length}`, { total });
  }
  if (count < 1 || count > 10000 || 16 + 16 * count > bytes.length) {
    throw cflScriptError(errorCode, 'bad-count', `chunk count ${count} implausible for len ${bytes.length}`, { count });
  }
  return { magic, version, total, count };
}

/**
 * @param {Uint8Array} bytes
 * @param {number} i
 * @param {number} prevOff
 * @param {{ chunkCookie: number, cookieErrorKind: string, cookieLabel: string, includeCookie: boolean, lzmaFlag: number, flagHint: string, decompress: ((payload: Uint8Array, dstLen: number) => Uint8Array) | null, errorCode: string }} opts
 */
function parseChunkEntry(bytes, i, prevOff, opts) {
  const {
    chunkCookie,
    cookieErrorKind,
    cookieLabel,
    includeCookie,
    lzmaFlag,
    flagHint,
    decompress,
    errorCode,
  } = opts;
  const o = 16 + 16 * i;
  const fileOff = readU32LE(bytes, o);
  const cookie = readU32LE(bytes, o + 4);
  const hdrA = readU32LE(bytes, o + 8);
  const hdrB = readU32LE(bytes, o + 12);
  if (cookie !== chunkCookie) {
    throw cflScriptError(
      errorCode,
      cookieErrorKind,
      `chunk ${i}: ${cookieLabel} 0x${cookie.toString(16)}, want 0x${chunkCookie.toString(16)}`,
      { chunkIndex: i },
    );
  }
  if (fileOff < prevOff || fileOff + 8 > bytes.length) {
    throw cflScriptError(errorCode, 'bad-offset', `chunk ${i}: offset ${fileOff} unordered/out-of-bounds`, { chunkIndex: i });
  }
  const flag = bytes[fileOff];
  let srcLen;
  let dstLen;
  if (flag === 0) {
    dstLen = readU32LE(bytes, fileOff + 4);
    srcLen = dstLen;
  } else if (flag === lzmaFlag) {
    srcLen = readU32LE(bytes, fileOff) >>> 8;
    dstLen = readU32LE(bytes, fileOff + 4);
  } else {
    throw cflScriptError(errorCode, 'bad-flag', `chunk ${i}: flag ${flag}, want 0 or ${lzmaFlag}${flagHint}`, { chunkIndex: i });
  }
  if (fileOff + 8 + srcLen > bytes.length) {
    throw cflScriptError(errorCode, 'chunk-overrun', `chunk ${i}: payload overruns file`, { chunkIndex: i });
  }
  const payload = bytes.subarray(fileOff + 8, fileOff + 8 + srcLen);
  let stream = null;
  if (flag === 0) {
    stream = payload;
  } else if (decompress) {
    stream = decompress(payload, dstLen);
    if (!(stream instanceof Uint8Array) || stream.length !== dstLen) {
      throw cflScriptError(errorCode, 'lzma-length', `chunk ${i}: want ${dstLen} bytes`, { chunkIndex: i });
    }
  }
  const chunk = includeCookie
    ? { index: i, fileOff, cookie, hdrA, hdrB, flag, srcLen, dstLen, payload, stream }
    : { index: i, fileOff, hdrA, hdrB, flag, srcLen, dstLen, payload, stream };
  return { chunk, nextOff: fileOff + 8 + srcLen };
}

/**
 * @param {Uint8Array} bytes
 * @param {Array<{ fileOff: number, srcLen: number }>} chunks
 * @param {string} errorCode
 */
function verifyZeroGaps(bytes, chunks, errorCode) {
  for (let i = 0; i + 1 < chunks.length; i += 1) {
    const end = chunks[i].fileOff + 8 + chunks[i].srcLen;
    const next = chunks[i + 1].fileOff;
    for (let p = end; p < next; p += 1) {
      if (bytes[p] !== 0) {
        throw cflScriptError(errorCode, 'gap-nonzero', `nonzero pad byte ${p} after chunk ${i}`, { chunkIndex: i, at: p });
      }
    }
  }
}

/**
 * Frame a `script000.png` container: 16-byte header, 16-byte chunk entries,
 * 8-byte chunk headers (`flag 0` raw or `flag 6` LZMA-Alone), zero inter-chunk
 * padding, and trailing footer slice.
 * @param {Uint8Array} bytes
 * @param {{
 *   version: number,
 *   chunkCookie: number,
 *   cookieErrorKind?: string,
 *   cookieLabel?: string,
 *   includeCookie?: boolean,
 *   lzmaFlag?: number,
 *   flagHint?: string,
 *   decompress?: ((payload: Uint8Array, dstLen: number) => Uint8Array) | null,
 *   errorCode?: string,
 * }} [options]
 */
export function parseCflScriptFile(bytes, {
  version,
  chunkCookie,
  cookieErrorKind = 'bad-cookie',
  cookieLabel = 'cookie',
  includeCookie = true,
  lzmaFlag = CFL_LZMA_FLAG,
  flagHint = '',
  decompress = null,
  errorCode = 'CFL_SCRIPT',
} = /** @type {any} */ ({})) {
  const header = validateFileHeader(bytes, version, errorCode);
  const chunks = [];
  let prevOff = 16 + 16 * header.count;
  const entryOpts = {
    chunkCookie,
    cookieErrorKind,
    cookieLabel,
    includeCookie,
    lzmaFlag,
    flagHint,
    decompress,
    errorCode,
  };
  for (let i = 0; i < header.count; i += 1) {
    const res = parseChunkEntry(bytes, i, prevOff, entryOpts);
    prevOff = res.nextOff;
    chunks.push(res.chunk);
  }
  verifyZeroGaps(bytes, chunks, errorCode);
  const last = chunks[chunks.length - 1];
  const footer = bytes.subarray(last.fileOff + 8 + last.srcLen);
  return { ...header, chunks, footer };
}

/**
 * Full-file decode driver: validates chunk 0 info word and walks chunks `>= 1`.
 * @param {Uint8Array} bytes
 * @param {{
 *   parseFile: (bytes: Uint8Array, opts?: { decompress?: any }) => any,
 *   parseStream: (stream: Uint8Array, opts: any) => { blocks: any[] },
 *   includeBankMeta?: boolean,
 *   decompress?: ((payload: Uint8Array, dstLen: number) => Uint8Array) | null,
 *   errorCode?: string,
 *   streamOpts?: Record<string, any>,
 * }} [options]
 */
export function decodeCflScriptFile(bytes, {
  parseFile,
  parseStream,
  includeBankMeta = false,
  decompress = null,
  errorCode = 'CFL_SCRIPT',
  streamOpts = {},
} = /** @type {any} */ ({})) {
  const file = parseFile(bytes, { decompress });
  const out = [];
  for (const c of file.chunks) {
    if (c.index === 0) {
      if (c.flag !== 0 || c.dstLen !== 4 || c.hdrB !== 0) {
        throw cflScriptError(errorCode, 'bad-info-chunk', 'chunk 0 must be the 4-byte info chunk', { chunkIndex: 0 });
      }
      out.push({ index: 0, info: readU32LE(c.payload, 0), blocks: [] });
      continue;
    }
    if (!c.stream) {
      throw cflScriptError(errorCode, 'no-stream', `chunk ${c.index}: LZMA with no decompress fn`, { chunkIndex: c.index });
    }
    const bank = c.hdrA - 8;
    const { blocks } = parseStream(c.stream, { bank, count: c.hdrB, chunkIndex: c.index, ...streamOpts });
    if (includeBankMeta) {
      out.push({ index: c.index, bank, textLen: c.stream.length - bank, blocks });
    } else {
      out.push({ index: c.index, blocks });
    }
  }
  return {
    file: { magic: file.magic, version: file.version, total: file.total, count: file.count },
    chunks: out,
  };
}
