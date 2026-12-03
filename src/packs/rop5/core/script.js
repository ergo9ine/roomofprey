// RoP5 cflScript bytecode decoder: script000.png framing + tSCP_COMMAND streams.
//
// Shares container framing, 8-byte header walking, and strict UTF-8 text
// resolution with Pack 6 via `src/platform/primitives/cfl-script.js` (`DUP-07`)
// while preserving Pack 5's exact opcode table (`./opcodes.js`), `splitArgv`
// flag/bank decoding, version `0x05000001`, and chunk tag `0x70d22702`.

import { ROP5_OPCODES, ROP5_MAX_OP } from './opcodes.js';
import { readU16LE, readU32LE } from '../../../platform/primitives/binary.js';
import { PackError } from '../../../platform/primitives/errors.js';
import {
  CFL_SCRIPT_MAGIC,
  CFL_LZMA_FLAG,
  resolveStrictUtf8Text,
  walkCflCommands,
  parseCflScriptFile,
  decodeCflScriptFile,
} from '../../../platform/primitives/cfl-script.js';

export const ROP5_SCRIPT_MAGIC = CFL_SCRIPT_MAGIC;
export const ROP5_SCRIPT_VERSION = 0x05000001;
export const ROP5_CHUNK_CONST = 0x70d22702;
export const ROP5_LZMA_FLAG = CFL_LZMA_FLAG;

const WW = { u8: 1, i8: 1, u16: 2, i16: 2, u32: 4 };

function rop5ScriptError(kind, message, info = {}) {
  return new PackError('ROP5_SCRIPT', `${kind}: ${message}`, { kind, detail: info, info, props: info });
}

function readWidthed(b, o, w) {
  switch (w) {
    case 'u8': return b[o];
    case 'i8': return (b[o] << 24) >> 24;
    case 'u16': return readU16LE(b, o);
    case 'i16': return (readU16LE(b, o) << 16) >> 16;
    case 'u32': return readU32LE(b, o);
    default: throw rop5ScriptError('bad-width', `unknown arg width ${w}`);
  }
}

function honoredFlagBit(row, n) {
  if (row.fm && Object.hasOwn(row.fm, String(n))) return row.fm[String(n)];
  if (row.b4.includes(n)) return n;
  if (row.shared) return 0;
  return null;
}

function honoredBankBit(row, n) {
  if (row.b5.includes(n)) return n;
  if (row.shared && row.b5.includes(0)) return 0;
  return null;
}

function splitArgv(cmd, at, fwd, flags4, flags5, row, bank, stream, ctxBase) {
  const argv = [];
  const covered = new Array(fwd).fill(false);
  const positions = row.av ?? [];
  for (let i = 0; i < positions.length; i += 1) {
    const [w, off, opts = {}] = positions[i];
    const span = WW[w];
    if (off < 8 || off + span > 8 + fwd) {
      throw rop5ScriptError(
        'truncated-arg',
        `op ${cmd.op} arg ${i} [${w}@${off}] exceeds fwd=${fwd}`,
        { ...ctxBase, op: cmd.op, at, arg: i },
      );
    }
    for (let k = off; k < off + span; k += 1) covered[k - 8] = true;
    const raw = readWidthed(cmd.bytes, at + off, w);
    const flagBit = honoredFlagBit(row, i);
    const indirect = flagBit !== null && ((flags4 >>> flagBit) & 1) === 1;
    const bankBit = honoredBankBit(row, i);
    const bankName = bankBit !== null && ((flags5 >>> bankBit) & 1) === 1 ? 'local' : 'global';
    let index = null;
    if (indirect) {
      const iw = opts.i ?? w;
      const io = opts.io ?? off;
      if (io < 8 || io + WW[iw] > 8 + fwd) {
        throw rop5ScriptError(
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
        const r = resolveStrictUtf8Text(stream, bank + raw, raw, { roundtrip: true });
        if (r.text !== undefined) text = r.text;
        else textError = r.error;
      } else {
        needsVm = true;
      }
    }
    argv.push({
      i,
      w,
      off,
      raw,
      indirect,
      flagBit,
      bank: bankName,
      index,
      needsVm,
      text,
      textError,
      unread: opts.u ?? false,
      dest: opts.d ?? false,
    });
  }
  const extra = [];
  for (let k = 0; k < fwd; k += 1) {
    if (!covered[k]) extra.push(cmd.bytes[at + 8 + k]);
  }
  return { argv, extra };
}

export function parseRoP5Script(stream, { bank, count, chunkIndex = -1, resolveText = true, strictBwd = true } = {}) {
  return walkCflCommands(stream, {
    bank,
    count,
    chunkIndex,
    maxOp: ROP5_MAX_OP,
    strictBwd,
    rangeLabel: 'dispatch range',
    errorCode: 'ROP5_SCRIPT',
    buildCommand({ op, at, fwd, flags4, flags5, rsv6, argc, stream: buf, bank: b, ctxBase }) {
      const row = ROP5_OPCODES[op];
      const argBytes = Array.from(buf.subarray(at + 8, at + 8 + fwd));
      const { argv, extra } = splitArgv({ op, bytes: buf, at }, at, fwd, flags4, flags5, row, b, buf, ctxBase);
      if (!resolveText) {
        for (const a of argv) {
          if (a.text !== null || a.textError !== null) {
            a.text = null;
            a.textError = null;
            a.needsVm = true;
          }
        }
      }
      return {
        op,
        opName: row.n,
        args: { bytes: argBytes, flags: flags4, bank: flags5, rsv6, argc, argv, extra },
        at,
      };
    },
  });
}

export function parseRoP5ScriptFile(bytes, { decompress = null } = {}) {
  return parseCflScriptFile(bytes, {
    version: ROP5_SCRIPT_VERSION,
    chunkCookie: ROP5_CHUNK_CONST,
    cookieErrorKind: 'bad-entry',
    cookieLabel: 'tag',
    includeCookie: false,
    lzmaFlag: ROP5_LZMA_FLAG,
    decompress,
    errorCode: 'ROP5_SCRIPT',
  });
}

export function decodeRoP5File(bytes, { decompress = null, ...streamOpts } = {}) {
  return decodeCflScriptFile(bytes, {
    parseFile: parseRoP5ScriptFile,
    parseStream: parseRoP5Script,
    includeBankMeta: false,
    decompress,
    errorCode: 'ROP5_SCRIPT',
    streamOpts,
  });
}
