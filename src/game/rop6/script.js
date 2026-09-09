// RoP6 (회색도시 2) cflScript bytecode decoder: script000.png framing + tSCP_COMMAND
// streams. WALK ONLY: per-opcode argument layout/dispatch meaning is P6-F's
// (src/game/rop6/opcodes.js); this module exposes header fields, the command
// chain, block markers, ids, offsets and the strict text bank — nothing needs
// an opcode table. Pack-5 (src/game/rop5/script.js) is the shape model; every
// rule below is re-proven against the pack-6 guest binary and the shipped
// bytes. Nothing here trusts a pack-5 address.
//
// Provenance (guest .analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32):
// - Command walk: cflScriptBase::ForwardCommand @0x2000d1 — cursor(+4) +=
//   8 + u8[cmd+2] (the p5 formula @0x1d7439, re-verified in p6 by .analysis/
//   rop6/audit/C-main.md §2). Header: u16 op @0, u8 fwd @2, u8 bwd @3,
//   u8 arg-gate @4, u8 bank @5, u8 @6, u8 argc @7. Corpus-wide: @6 is 0 for all
//   303,665 commands and @5 is 0 for all of them (measured on the shipped
//   bytes; p5's @5 bank bits exist as bytes, never set here).
// - File framing: cResourceManager::LoadScript @0x1b7c5d — seek c+0xc, read
//   u32 chunk count, read 16-byte entry table (lsls r0,#4 @0x1b7ce6);
//   LoadScriptSub @0x1b7b71 — entry u32@0 = fileOff (read @0x1b7b7e), seek,
//   read the 8-byte chunk header (flag u8@0, u24 src len = u32@0>>>8, u32 dst
//   len @4 @0x1b7b9c-be), raw path reads dstLen bytes at mem+0xc (@0x1b7bbc),
//   LZMA path srcLen bytes + fnDecompress2. The entry +4 cookie 0x55900a02 is
//   a writer marker the loader NEVER reads (no little-endian instance of it
//   exists in either pack-6 guest binary — scanned); recorded, not gated on
//   semantics. Entry +8/+12 (hdrA/hdrB) are memcpy'd to mem+4/mem+8 by
//   LoadScriptSub @0x1b7c32.
// - Chunk payload codec gate: fnDecompress2 @0x1e7a8d — `and r3,r3,#0x7f;
//   cmp #6` @0x1e7a9c; payload is LZMA-Alone: 13-byte header (props + dict +
//   size), stream at src+0xd (@0x1e7acc).
// - Command-region end + text bank: cflScriptBase::MapScriptMem @0x200614
//   indexes block markers by scanning halfword==1 from mem+0xc up to hdrB
//   entries (@0x200652-88: node = {u32 id @cmd+8, u32 offset}); the cursor
//   advance (8 + u8@2) matches this module's walk exactly. Empirically (all
//   366 command streams of the shipped script000.png): the walk ends at
//   hdrA-8 EXACTLY, and strict NUL-terminated UTF-8 texts start at that bank.
// - Dispatch bounds for the unknown-opcode gate: GameScript::SetThreadFunc
//   @0x148b71 two-stage tbh @0x148bca (ops 61..249) + u32 table @0x148e78
//   (ops 62..249, `bhi default` @0x148e62); reserved router
//   RunRunningReserved_0 tbh @0x201622 (ops 2..57). The shipped corpus uses
//   ops 1..252; 250/251/252 (22/449/2 commands) exceed stage-2 bounds and
//   dispatch to the default advance — they are data the p6 table ignores.
//   ROP6_MAX_OP below is therefore the OBSERVED corpus ceiling, named.
//
// Refusals never crash a caller: every structural fault throws RoP6ScriptError
// with kind + (chunkIndex, op, at, block) context; text resolution returns
// { text } | { error: { kind, detail } } and never throws.

export const ROP6_SCRIPT_MAGIC = 0x00000000;
export const ROP6_SCRIPT_VERSION = 0x01000001; // u32@4 of script000.png (p5: 0x05000001)
export const ROP6_CHUNK_COOKIE = 0x55900a02; // chunk-table entry +4 (p5: 0x70d22702); unchecked by the loader
export const ROP6_LZMA_FLAG = 6;
export const ROP6_MAX_OP = 252; // corpus-observed ceiling; dispatch covers 0..249 (§ header)

export class RoP6ScriptError extends Error {
  constructor(kind, message, info = {}) {
    super(`${kind}: ${message}`);
    this.name = 'RoP6ScriptError';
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

const STRICT_TEXT = new TextDecoder('utf-8', { fatal: true });

// ---------------------------------------------------------------------------
// THE NUMERIC LANE (chunk 1's databank, stream+712..): the block-id → script-
// file routing table. Reader (pack-6 guest, THUMB): cflScriptBase::MapScriptToFile
// @0x200784. Byte-faithful semantics, read this round:
// - shortcut: `cmp r1,#0x3e8; bge` @0x200784 — id < 1000 returns 0 BEFORE any
//   scan (trap #1 pass: the compare's successor is a plain `bge` to the scan;
//   the `movs r0,#0` @0x200792 is the return value, not a remap).
// - table base = [cflScriptBase+0x44] @0x200798 (`ldr r6,[r0,#0x44]`).
// - count = u16 AT TABLE+6, memcpy'd to this+0x70 @0x20079e-@0x2007a4
//   (`adds r1,r6,#6; movs r2,#2; blx #0x10e1d0`); zero count → -1 @0x2007b0.
// - records start at TABLE+12 (`adds r6,#0xc` @0x2007b2), each 12 bytes,
//   scanned LINEARLY `count` times: the 8-byte head of the record is copied
//   to the stack @0x2007c0-@0x2007c6; match test `id >= [sp,#4] (lo) &&
//   id <= [sp,#8] (hi)` @0x2007ca-@0x2007d4; on hit the third u32 (n) is
//   copied from r6-4 @0x2007d6-@0x2007dc and returned. No hit after count
//   iterations → -1 @0x2007e4.
// - provenance of [this+0x44] itself: MapScriptMem @0x200614 stores
//   mem + align4([mem]) into [+0x50/+0x54] (@0x200622-@0x200630) and
//   mem + [mem+4](hdrA) + 4 into the [+0x2c] slot (@0x20063e-@0x200642) —
//   with ChangeControl(1) active (InitScriptEngine @0x142e92 `bl #0x200130`
//   with r1=1) [+0x2c] = &+0x44 (@0x20015c) and [+0x40] = [+0x44]
//   (@0x200644-@0x20064a): the TABLE BASE AND THE TEXT BASE ARE THE SAME
//   POINTER — stream[bank]. GetText(off) @0x200030 is
//   `ldr r0,[r0,#0x40]; adds r0,r0,r1` — one base, two readers.
// - which bank: LoadScript @0x1b7c5c maps entry r5+1 (@0x1b7d06
//   `adds r3,r5,#1` → LoadScriptSub @0x1b7b70): fileNo 0 → CHUNK 1. Boot's
//   InitScriptEngine tails `b.w #0x1b7c5c` @0x142ea8 with r2=0 — so +0x44 is
//   chunk 1's bank from boot, and only chunk 1's bank carries a table (the
//   routing scan on any other bank reads its text bytes as records — the
//   engine consults the table only while the boot mapping is live; named
//   observation, not a port rule).
// Consumers of the records (this round's xrefs on @0x200784):
// IsLoadedScript @0x2007ec (bl @0x200800), ScriptAutoJump @0x200978
// (bl @0x2009b8 — reached from the reserved-band router @0x201ae0, op4/op5
// JumpBlock), ScriptCall @0x2009f5 (bl @0x200a46 — reached from
// cflScriptEngine::FireScript @0x142db8 and ::ExecScript @0x142df0),
// ScriptAutoBranch @0x200a58 (bl @0x200a8e — reached from the router
// @0x201c70, op3 CallBlock cs @0x201908). Control transfers into those
// helpers carry the u32@+8 block id of op3/op4/op5 (walk-level, G-tables §1).
// The shipped content (proved in tests/rop6-script.test.js over the real
// bytes): header [u32 6008][u16 stride 12][u16 count 500][u32 0]; 500 records
// (lo,hi,n) with hi = lo+999 and n = k+1 exactly, lo stepping 1000 with two
// range gaps (k=131: 131000..139999 absent; k=139: 148000..168000 absent);
// EVERY one of the 39,223 corpus block ids with id >= 1000 outside the gaps
// routes to its own chunk index (n === chunk), 387 ids in the 161000 gap are
// un-routable (local-only), and the 8 ids < 1000 are the boot shortcut.
// Past-count dead tail @6012..@6044: records (530000,530999,501) +
// (531000,531999,502) + the truncated (532000,532999) — the loop is capped at
// count=500 @0x2007ba (@0x2007b0 `ldr r5,[r5,#0x70]`, @0x2007ba
// `adds r5,r5,#-1; beq`), so the engine NEVER reads them. Text resumes at
// lane+6044 (the 9 monologue lines of boot blocks 11/40..43, op64 u32@+12 =
// 6044/6116/6183/6234/6314/6365/6442/6490/6547 — matched exactly).
export const ROP6_FILEMAP_ID_SHORTCUT = 1000; // cmp #0x3e8 @0x200784
export const ROP6_FILEMAP_COUNT_OFF = 6; // u16 the reader actually takes
export const ROP6_FILEMAP_RECORD_AT = 12; // first record offset
export const ROP6_FILEMAP_STRIDE = 12; // the reader hardcodes `adds r6,#0xc`

// Decode a numeric lane (a chunk bank, e.g. stream.subarray(bank) of chunk 1)
// EXACTLY as MapScriptToFile reads it, plus a NAMED accounting of every other
// byte of the lane: the dead tail past `count` and where plain text resumes.
// Throws RoP6ScriptError(kind 'filemap-*') on a lane that cannot be a table;
// a text bank simply throws — callers gate on chunk index / try-catch, and
// refusals here never crash a resolveRoP6Text caller.
export function parseRoP6ScriptFileMap(lane, { chunkIndex = 1 } = {}) {
  if (!(lane instanceof Uint8Array)) {
    throw new RoP6ScriptError('bad-input', 'filemap lane must be a Uint8Array', { chunkIndex });
  }
  if (lane.length < ROP6_FILEMAP_RECORD_AT) {
    throw new RoP6ScriptError('filemap-short', `lane ${lane.length} B < ${ROP6_FILEMAP_RECORD_AT}-byte header`, { chunkIndex });
  }
  const sizeField = u32le(lane, 0);
  const stride = lane[4] | (lane[5] << 8);
  const count = lane[6] | (lane[7] << 8);
  const zero = u32le(lane, 8);
  if (stride !== ROP6_FILEMAP_STRIDE) {
    throw new RoP6ScriptError('filemap-stride', `u16@4 = ${stride}, want 12`, { chunkIndex });
  }
  if (count === 0 || ROP6_FILEMAP_RECORD_AT + count * ROP6_FILEMAP_STRIDE > lane.length) {
    throw new RoP6ScriptError('filemap-count', `count ${count} does not fit lane ${lane.length}`, { chunkIndex });
  }
  const records = [];
  for (let k = 0; k < count; k++) {
    const at = ROP6_FILEMAP_RECORD_AT + k * ROP6_FILEMAP_STRIDE;
    const lo = u32le(lane, at);
    const hi = u32le(lane, at + 4);
    const n = u32le(lane, at + 8);
    if (hi < lo) {
      throw new RoP6ScriptError('filemap-record', `record ${k} @${at}: hi ${hi} < lo ${lo}`, { chunkIndex, at });
    }
    records.push({ at, lo, hi, n });
  }
  const end = ROP6_FILEMAP_RECORD_AT + count * ROP6_FILEMAP_STRIDE;
  // Dead tail: full (lo,hi,n) records continuing the band, then an optional
  // truncated (lo,hi) pair — the reader never reaches any of it (count cap
  // @0x2007ba). Where the pattern breaks, plain text resumes.
  const dead = [];
  let p = end;
  let prevHi = records[count - 1].hi;
  while (p + ROP6_FILEMAP_STRIDE <= lane.length) {
    const lo = u32le(lane, p);
    const hi = u32le(lane, p + 4);
    const n = u32le(lane, p + 8);
    if (hi !== lo + 999 || lo !== prevHi + 1 || n !== dead.length + count + 1) break;
    dead.push({ at: p, kind: 'record', lo, hi, n });
    prevHi = hi;
    p += ROP6_FILEMAP_STRIDE;
  }
  if (p + 8 <= lane.length && u32le(lane, p + 4) === u32le(lane, p) + 999) {
    dead.push({ at: p, kind: 'truncated', lo: u32le(lane, p), hi: u32le(lane, p + 4) });
    p += 8;
  }
  return {
    chunkIndex,
    sizeField, // u32@0 — NOT read by MapScriptToFile (pinned value 6008 on chunk 1)
    stride, //  u16@4 — NOT read either (the reader hardcodes 0xc)
    count, //   u16@6 — the only header field the reader consumes
    zeroField: zero, // u32@8 — NOT read
    records,
    recordsEnd: end,
    dead, //    past-count bytes, individually classified
    textAt: p, // plain text resumes here (chunk 1: 6044)
    bytes: lane.length,
  };
}

// MapScriptToFile's answer for one block id, @0x200784 semantics to the byte:
// id < 1000 -> 0; linear scan, inclusive bounds, first hit wins -> n; no hit
// -> -1. id must be a non-negative integer; anything else returns -1 named.
export function mapRoP6FileOfBlock(map, id) {
  if (!Number.isInteger(id) || id < 0) {
    return { file: -1, why: `id ${JSON.stringify(id)} is not a non-negative integer` };
  }
  if (id < ROP6_FILEMAP_ID_SHORTCUT) return { file: 0, shortcut: true }; // cmp #0x3e8 @0x200784
  for (const r of map.records) {
    if (id >= r.lo && id <= r.hi) return { file: r.n, record: r };
  }
  return { file: -1, why: `id ${id} matches none of the ${map.records.length} counted records (range gap)` };
}

// Strict NUL-terminated UTF-8 text at bank+off (text base = stream[bank],
// proven on every shipped chunk, § header). Never throws; never emits
// U+FFFD: invalid bytes come back as { error: { kind: 'text-utf8', ... } }.
//
// PASS `filemap` (the lane's parseRoP6ScriptFileMap result) and every run
// that starts inside the numeric table region [0, filemap.textAt) returns a
// TYPED record view instead of a text result or the old blanket 'text-utf8'
// refusal (P6-AB: the 975 chunk-1 runs round 2 refused by name are table
// bytes, not broken text). Runs at or past textAt, and every call without a
// filemap, behave byte-for-byte as before.
export function resolveRoP6Text(stream, bank, off, filemap = null) {
  const abs = bank + off;
  if (abs < 0 || abs >= stream.length) {
    return { error: { kind: 'text-oob', detail: `offset ${off} lands at stream+${abs} (len ${stream.length})` } };
  }
  let end = abs;
  while (end < stream.length && stream[end] !== 0) end++;
  const unterminated = end >= stream.length;
  // Filemap offsets are LANE-relative = exactly `off` (the lane is the bank:
  // stream[bank] == lane[0], the GetText @0x200030 / MapScriptToFile @0x200784
  // base identity proven in MapScriptMem @0x20063e-@0x20064a).
  if (filemap && off >= 0 && off < filemap.textAt) {
    const where = off < ROP6_FILEMAP_RECORD_AT ? 'header'
      : off < filemap.recordsEnd ? 'record' : 'dead-tail';
    const records = [];
    if (where === 'record') {
      const k = Math.floor((off - ROP6_FILEMAP_RECORD_AT) / ROP6_FILEMAP_STRIDE);
      for (let j = k; j < filemap.records.length; j++) {
        const r = filemap.records[j];
        if (r.at >= end - bank) break;
        records.push(r);
      }
    } else if (where === 'dead-tail') {
      for (const d of filemap.dead) if (d.at + 12 > off && d.at < end - bank) records.push(d);
    }
    return {
      numeric: {
        at: off,
        streamAt: abs,
        len: end - abs,
        where, // 'header' | 'record' | 'dead-tail' — every byte of the lane is one of these, or text at/after textAt
        records, // records the run's bytes overlap (may be split by NUL: a record yields up to 3 runs)
      },
    };
  }
  if (unterminated) {
    return { error: { kind: 'text-unterm', detail: `no NUL terminator from stream+${abs}` } };
  }
  const raw = stream.subarray(abs, end);
  let text;
  try {
    text = STRICT_TEXT.decode(raw);
  } catch {
    return { error: { kind: 'text-utf8', detail: `${raw.length} bytes at stream+${abs} are not strict UTF-8` } };
  }
  return { text, bytes: raw.length };
}

// Decode one mapped command stream (post-LZMA bytes) into blocks by walking
// the 8-byte headers only. bank: command-region end (chunk hdrA - 8);
// count: expected opcode-1 marker count (chunk hdrB; the MapScriptMem @0x200614
// bound). Commands carry {op, at, fwd, bwd, flags4, flags5, rsv6, argc, args}
// — args is the raw fwd-byte view; interpreting it needs the P6-F opcode table.
export function parseRoP6Script(stream, { bank, count, chunkIndex = -1, strictBwd = true, maxOp = ROP6_MAX_OP } = {}) {
  if (!(stream instanceof Uint8Array)) {
    throw new RoP6ScriptError('bad-input', 'stream must be a Uint8Array', { chunkIndex });
  }
  if (!Number.isInteger(bank) || bank < 0 || bank > stream.length) {
    throw new RoP6ScriptError('bad-bank', `bank ${bank} outside stream len ${stream.length}`, { chunkIndex });
  }
  if (!Number.isInteger(count) || count < 0) {
    throw new RoP6ScriptError('bad-count', `count ${count} is not a u32`, { chunkIndex });
  }
  const blocks = [];
  let cur = null;
  let markers = 0;
  let at = 0;
  let prevFwd = -1;
  const ctx = { chunkIndex };
  while (at < bank) {
    if (at + 8 > bank) {
      throw new RoP6ScriptError('truncated-header', `8-byte header at ${at} overruns bank ${bank}`, { ...ctx, at });
    }
    const op = u16le(stream, at);
    const fwd = stream[at + 2];
    const bwd = stream[at + 3];
    if (op > maxOp) {
      throw new RoP6ScriptError(
        'unknown-opcode',
        `op ${op} beyond pack-6 ceiling 0..${maxOp}`,
        { ...ctx, op, at, block: cur?.id ?? null },
      );
    }
    if (strictBwd && bwd !== (prevFwd < 0 ? 0 : prevFwd)) {
      throw new RoP6ScriptError(
        'bwd-chain',
        `op ${op} at ${at}: bwd=${bwd}, want prev-fwd=${prevFwd < 0 ? 0 : prevFwd}`,
        { ...ctx, op, at, block: cur?.id ?? null },
      );
    }
    if (at + 8 + fwd > bank) {
      throw new RoP6ScriptError(
        'overrun',
        `op ${op} at ${at}: fwd=${fwd} overruns bank ${bank}`,
        { ...ctx, op, at, block: cur?.id ?? null },
      );
    }
    const cmd = {
      op,
      at,
      fwd,
      bwd,
      flags4: stream[at + 4], // arg-gate byte (@0x148722 ldrb [r3,#4])
      flags5: stream[at + 5], // bank byte — 0 corpus-wide (measured)
      rsv6: stream[at + 6], // 0 corpus-wide (measured)
      argc: stream[at + 7],
      args: stream.subarray(at + 8, at + 8 + fwd),
    };
    if (op === 1) {
      if (cur) blocks.push(cur);
      cur = { id: u32le(stream, at + 8), offset: at, commands: [] }; // MapScriptMem node: id @cmd+8
      markers++;
    }
    if (!cur) cur = { id: null, offset: 0, commands: [] };
    cur.commands.push(cmd);
    prevFwd = fwd;
    at += 8 + fwd;
  }
  if (at !== bank) {
    throw new RoP6ScriptError('inexact-eof', `walk ended at ${at}, bank ${bank}`, { ...ctx, at });
  }
  if (cur) blocks.push(cur);
  if (markers !== count) {
    throw new RoP6ScriptError(
      'marker-count',
      `found ${markers} opcode-1 markers, chunk header says ${count}`,
      { ...ctx, markers, count },
    );
  }
  return { blocks };
}

// Frame a script000.png container: 16-byte file header + 367x16-byte chunk
// table + 8-byte chunk headers + payloads (codecs {0 raw, 6 LZMA-Alone} only).
// LZMA payloads need an injected decompress(payload, expectedLen) ->
// Uint8Array; without one the framed chunk exposes stream=null and file
// decoding fails closed with 'no-stream'.
export function parseRoP6ScriptFile(bytes, { decompress = null } = {}) {
  if (!(bytes instanceof Uint8Array)) throw new RoP6ScriptError('bad-input', 'file bytes must be a Uint8Array');
  if (bytes.length < 16) throw new RoP6ScriptError('short-file', `file len ${bytes.length} < 16`);
  const magic = u32le(bytes, 0);
  const version = u32le(bytes, 4);
  const total = u32le(bytes, 8);
  const count = u32le(bytes, 12);
  if (magic !== ROP6_SCRIPT_MAGIC) {
    throw new RoP6ScriptError('bad-magic', `u32@0 = 0x${magic.toString(16)}, want 0x0 (script container)`, { magic });
  }
  if (version !== ROP6_SCRIPT_VERSION) {
    throw new RoP6ScriptError('bad-version', `u32@4 = 0x${version.toString(16)}, want 0x1000001`, { version });
  }
  if (total !== bytes.length) {
    throw new RoP6ScriptError('bad-total', `u32@8 = ${total}, file len ${bytes.length}`, { total });
  }
  if (count < 1 || count > 10000 || 16 + 16 * count > bytes.length) {
    throw new RoP6ScriptError('bad-count', `chunk count ${count} implausible for len ${bytes.length}`, { count });
  }
  const chunks = [];
  let prevOff = 16 + 16 * count;
  for (let i = 0; i < count; i++) {
    const o = 16 + 16 * i;
    const fileOff = u32le(bytes, o);
    const cookie = u32le(bytes, o + 4);
    const hdrA = u32le(bytes, o + 8);
    const hdrB = u32le(bytes, o + 12);
    if (cookie !== ROP6_CHUNK_COOKIE) {
      throw new RoP6ScriptError('bad-cookie', `chunk ${i}: cookie 0x${cookie.toString(16)}, want 0x55900a02`, { chunkIndex: i });
    }
    if (fileOff < prevOff || fileOff + 8 > bytes.length) {
      throw new RoP6ScriptError('bad-offset', `chunk ${i}: offset ${fileOff} unordered/out-of-bounds`, { chunkIndex: i });
    }
    const flag = bytes[fileOff];
    let srcLen;
    let dstLen;
    if (flag === 0) {
      dstLen = u32le(bytes, fileOff + 4);
      srcLen = dstLen;
    } else if (flag === ROP6_LZMA_FLAG) {
      srcLen = u32le(bytes, fileOff) >>> 8;
      dstLen = u32le(bytes, fileOff + 4);
    } else {
      throw new RoP6ScriptError('bad-flag', `chunk ${i}: flag ${flag}, want 0 or 6 (fnDecompress2 gate @0x1e7a9c)`, { chunkIndex: i });
    }
    if (fileOff + 8 + srcLen > bytes.length) {
      throw new RoP6ScriptError('chunk-overrun', `chunk ${i}: payload overruns file`, { chunkIndex: i });
    }
    prevOff = fileOff + 8 + srcLen;
    const payload = bytes.subarray(fileOff + 8, fileOff + 8 + srcLen);
    let stream = null;
    if (flag === 0) {
      stream = payload;
    } else if (decompress) {
      stream = decompress(payload, dstLen);
      if (!(stream instanceof Uint8Array) || stream.length !== dstLen) {
        throw new RoP6ScriptError('lzma-length', `chunk ${i}: want ${dstLen} bytes`, { chunkIndex: i });
      }
    }
    chunks.push({ index: i, fileOff, cookie, hdrA, hdrB, flag, srcLen, dstLen, payload, stream });
  }
  // Inter-chunk gaps must be zero padding (verified over all 147 gaps of the
  // shipped file); bytes after the last chunk are an uninterpreted footer.
  for (let i = 0; i < chunks.length; i++) {
    const end = chunks[i].fileOff + 8 + chunks[i].srcLen;
    const next = i + 1 < chunks.length ? chunks[i + 1].fileOff : bytes.length;
    for (let p = end; p < next; p++) {
      if (bytes[p] !== 0 && i + 1 < chunks.length) {
        throw new RoP6ScriptError('gap-nonzero', `nonzero pad byte ${p} after chunk ${i}`, { chunkIndex: i, at: p });
      }
    }
  }
  const lastEnd = chunks[chunks.length - 1].fileOff + 8 + chunks[chunks.length - 1].srcLen;
  const footer = bytes.subarray(lastEnd);
  return { magic, version, total, count, chunks, footer };
}

// Full-file decode: frame + walk every command chunk. Chunk 0 is the 4-byte
// info chunk (u32 = 32 in the shipped file); chunks >= 1 are command streams
// with bank = hdrA - 8 (MapScriptMem/ForwardCommand contract, § header).
export function decodeRoP6File(bytes, { decompress = null, ...streamOpts } = {}) {
  const file = parseRoP6ScriptFile(bytes, { decompress });
  const out = [];
  for (const c of file.chunks) {
    if (c.index === 0) {
      if (c.flag !== 0 || c.dstLen !== 4 || c.hdrB !== 0) {
        throw new RoP6ScriptError('bad-info-chunk', 'chunk 0 must be the 4-byte info chunk', { chunkIndex: 0 });
      }
      out.push({ index: 0, info: u32le(c.payload, 0), blocks: [] });
      continue;
    }
    if (!c.stream) {
      throw new RoP6ScriptError('no-stream', `chunk ${c.index}: LZMA with no decompress fn`, { chunkIndex: c.index });
    }
    const bank = c.hdrA - 8;
    const { blocks } = parseRoP6Script(c.stream, { bank, count: c.hdrB, chunkIndex: c.index, ...streamOpts });
    out.push({ index: c.index, bank, textLen: c.stream.length - bank, blocks });
  }
  return { file: { magic: file.magic, version: file.version, total: file.total, count: file.count }, chunks: out };
}
