// @ts-check
/* RoP4 system-text + table records decoder (P2b: charmap / index / t_en / t_ko).
 *
 *  Guest authority: `libroomofprey4.arm32` (`r4dis.py sym EFont`):
 *  - `EFont::LoadFont 0x7dbc4` does NOT touch these four records. It
 *    `UM_LoadRes 0xd2a80` assets 0x693/0x694 (df533_0/df534_0, 10518 B each)
 *    into `SDKUtils::loadMXFont 0x77698` -> `MXFont::load 0x61210`, then
 *    `SetFont`/`setMXFontProperty(3,1)`. The renderable glyph store is that
 *    MXFont pair, not the records below.
 *  - `EFont` itself (`InitFont 0x7bc78`, `GetWidth 0x7c4d0` (520 B),
 *    `DrawSDKString 0x7c6d8` (2760 B)) is a UTF-16 layout engine over
 *    `SDKString` (`charCodeBufferAt 0x75a00`): `GetRealHanWidth 0x7bd2c`
 *    returns the constant 10; `GetRealEngWidth 0x7bf9c` returns 3 for
 *    U+0020, 7 outside U+0021..U+007E, else `getSubStringSize 0x7833c`.
 *    No EFont path walks a 20-byte entry table.
 *  - None of the four records is referenced by djb2 hash (`charmap` =
 *    0xc2394621 etc. have zero movw/movt sites) or by asset id (no movw of
 *    0x89A/0x89C/0x89D); the loader is Java-side or dead. Consumers below
 *    are therefore marked UNKNOWN where the bytes alone cannot name them.
 *
 *  Layouts (established from the raw record bytes; every record exact-EOF):
 *  - `charmap` (record 0, 256 B): 128 x u16BE codepoints for input bytes
 *    0x80..0xFF. Identity (byte 0x80+i -> U+0080+i) except 8 Latin-Extended
 *    exceptions: A4->U+20AC A6->U+0160 A8->U+0161 B4->U+017D B8->U+017E
 *    BC->U+0152 BD->U+0153 BE->U+0178 (the 8 chars CP1252 adds in 0x80..0x9F,
 *    relocated here). Single-byte 0x00..0x7F is NOT covered (ASCII-implied).
 *  *  - `t_en` / `t_ko` (records 2204/2205): a chain of one or more text
 *    BLOCKS. Block = [(K+1) x u16BE byte-offsets][K strings]: string i =
 *    text[offs[i] .. offs[i+1]], the last string ends at offs[K] (= text
 *    length). Offsets are relative to the text start (block start +
 *    2*(K+1)), start at 0, non-decreasing. t_ko strings are UTF-16BE (all
 *    slices even-length; 7,141 Hangul syllables); t_en strings are
 *    single-byte ASCII (odd offsets occur — e.g. 51 — so UTF-16BE is
 *    impossible; the guest keeps both a `char*` and an `SDKString` text
 *    path, cf. `DrawText 0x7d62c` vs `DrawOutText 0x7d570`).
 *    Blocks chain exactly (block end = next block start; the 8 U+0000
 *    units in t_ko sit exactly on the 8 block starts, never inside text).
 *    After the final block only zero padding may follow (t_en: 334 zeros;
 *    t_ko: none). t_en = 1 block / 237 strings (5 non-empty, all ASCII:
 *    "Page" + 4 page-template lines with 0x3F '?' holders); t_ko = 8
 *    blocks / 397 strings (e.g. block0 "분해 불가능", "아이템 입수",
 *    save-slot lines).
 *  - `index` (record 2202, 52,831 B): [4-byte header `00 99 08 03`]
 *    + a 20-byte entry0 slot holding `04 00 00 d1` (semantics UNKNOWN,
 *    asserted verbatim) + 2,201 x 20-byte entries [00][u8 seq][u16BE f1]
 *    [u16BE f2][14 zero bytes] with seq = entry number & 0xFF (the high
 *    byte is always 0x00, so numbers >255 wrap in the stored field and the
 *    true id is positional), f1 in 0..2300, f2 usually 0xYY00, then
 *    439 all-zero spare entries + 7 zero trailer bytes. Field semantics
 *    UNKNOWN (no EFont consumer; the 2201 count is close to, but not proven
 *    to be, the game's total string census — P1 owns the bank framing).
 *
 *  Deliberately NOT decoded here:
 *  - MXFont glyph bytes (assets 1683/1684, `loadFontChunk 0x70b70` /
 *    `loadMXFont 0x70d98` domain) — needs its own job.
 *  - index f1/f2 semantics and the 4-byte header — UNKNOWN, carried verbatim.
 *  - charmap bytes 0x00..0x7F — absent from the record, not synthesized.
 *
 *  Fail-closed: every entry point THROWS (`RangeError`/`TypeError`) on short
 *  reads, non-monotonic tables, mid-text NUL starts, or trailing residue —
 *  never a partial decode.
 */

/**
 * @param {any} bytes
 * @param {any} offset
 * @param {any} length
 * @param {any} what
 */
function need(bytes, offset, length, what) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError(`rop4 font: ${what} needs Uint8Array`);
  if (offset < 0 || length < 0 || offset + length > bytes.length) {
    throw new RangeError(`rop4 font: ${what} past EOF (off=${offset} len=${length} size=${bytes.length})`);
  }
}

/**
 * @param {any} bytes
 * @param {any} offset
 */
function u16be(bytes, offset) {
  need(bytes, offset, 2, 'u16be');
  return (bytes[offset] << 8) | bytes[offset + 1];
}

/* High-byte (0x80..0xFF) -> Unicode codepoint table. Exact size 256. */
/**
 * @param {any} bytes
 * @param {any} name
 */
export function decodeCharmap(bytes, { name = 'charmap' } = {}) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError(`rop4 font: ${name} needs Uint8Array`);
  if (bytes.length !== 256) {
    throw new RangeError(`rop4 font: ${name} bad size ${bytes.length} (want 256)`);
  }
  const table = new Array(128);
  for (let i = 0; i < 128; i += 1) table[i] = u16be(bytes, 2 * i);
  return Object.freeze({
    kind: 'charmap',
    byteLength: 256,
    exactEof: true,
    /* Codepoint for a high byte 0x80..0xFF. */
    /**
     * @param {any} byte
     */
    at(byte) {
      if (byte < 0x80 || byte > 0xff) throw new RangeError(`rop4 font: ${name} byte out of range ${byte}`);
      return table[byte - 0x80];
    },
    table: Object.freeze(table),
  });
}

/*
 * Decode one text block at `pos`: [(K+1) u16BE offsets][UTF-16BE text].
 * Greedy largest-K parse: the table is the longest non-decreasing u16 run
 * whose end (pos + 2*(K+1) + offs[K]) lands on EOF, zero padding, or the
 * next block's leading 00 00. Returns {count, textLength, strings, byteLength}.
 */
/**
 * @param {any} bytes
 * @param {any} pos
 */
function readTextBlockOffsets(bytes, pos) {
  const offs = [];
  let cursor = pos;
  while (cursor + 2 <= bytes.length && offs.length <= 4096) {
    const v = (bytes[cursor] << 8) | bytes[cursor + 1];
    if (offs.length > 0 && v < offs[offs.length - 1]) break;
    offs.push(v);
    cursor += 2;
  }
  return offs;
}

/**
 * @param {any} bytes
 * @param {any} q
 */
function fontIsZeroPad(bytes, q) {
  for (let i = q; i < bytes.length; i += 1) {
    if (bytes[i] !== 0) return false;
  }
  return true;
}

/**
 * @param {any} raw
 */
function fontDecodeUtf16be(raw) {
  let out = '';
  for (let j = 0; j < raw.length; j += 2) out += String.fromCharCode((raw[j] << 8) | raw[j + 1]);
  return out;
}

/**
 * @param {any} raw
 * @param {any} ctx
 * @param {any} i
 */
function fontDecodeAscii(raw, ctx, i) {
  let out = '';
  for (let j = 0; j < raw.length; j += 1) {
    if (raw[j] >= 0x80) {
      throw new RangeError(`rop4 font: ${ctx.name} block@${ctx.pos} string ${i} non-ASCII byte`);
    }
    out += String.fromCharCode(raw[j]);
  }
  return out;
}

/**
 * @param {any} raw
 * @param {any} ctx
 * @param {any} i
 */
function fontDecodeBlockString(raw, ctx, i) {
  if (ctx.encoding === 'utf16be') {
    if (raw.length % 2 !== 0) {
      throw new RangeError(`rop4 font: ${ctx.name} block@${ctx.pos} string ${i} odd length`);
    }
    return fontDecodeUtf16be(raw);
  }
  return fontDecodeAscii(raw, ctx, i);
}

/**
 * @param {any} bytes
 * @param {any} base
 * @param {any} offs
 * @param {any} count
 * @param {any} encoding
 */
function collectTextBlockStrings(bytes, base, offs, count, encoding) {
  const strings = [];
  for (let i = 0; i < count; i += 1) {
    const s = base + offs[i];
    const e = base + offs[i + 1];
    if (s > e) return null;
    if (encoding === 'utf16be' && ((s - base) % 2 !== 0 || (e - base) % 2 !== 0)) return null;
    strings.push(bytes.slice(s, e));
  }
  return strings;
}

/**
 * @param {any} ctx
 * @param {any} offs
 * @param {any} count
 */
function tryTextBlockCandidate(ctx, offs, count) {
  const { bytes, pos } = ctx;
  const base = pos + 2 * (count + 1);
  const end = base + offs[count];
  if (end > bytes.length || (end - base) % 2 !== 0) return null;
  const landsOnNextTable = end < bytes.length && bytes[end] === 0 && bytes[end + 1] === 0;
  if (end !== bytes.length && !landsOnNextTable && !fontIsZeroPad(bytes, end)) return null;
  const strings = collectTextBlockStrings(bytes, base, offs, count, ctx.encoding);
  if (strings === null) return null;
  const text = strings.map(/** @param {any} raw @param {any} i */ (raw, i) => fontDecodeBlockString(raw, ctx, i));
  return Object.freeze({
    offset: pos,
    count,
    textOffset: base,
    textLength: offs[count],
    byteLength: end - pos,
    end,
    offsets: Object.freeze(offs.slice(0, count + 1)),
    strings: Object.freeze(text),
  });
}

/**
 * @param {any} bytes
 * @param {any} pos
 * @param {any} name
 */
export function parseTextBlock(bytes, pos, { name = 'textbank', encoding = 'utf16be' } = {}) {
  if (encoding !== 'utf16be' && encoding !== 'ascii') {
    throw new TypeError(`rop4 font: ${name} bad encoding ${encoding}`);
  }
  need(bytes, pos, 2, `${name} block@${pos} table`);
  const offs = readTextBlockOffsets(bytes, pos);
  if (offs.length < 2 || offs[0] !== 0) {
    throw new RangeError(`rop4 font: ${name} block@${pos} bad table head`);
  }
  const ctx = { bytes, pos, name, encoding };
  for (let count = offs.length - 1; count >= 1; count -= 1) {
    const block = tryTextBlockCandidate(ctx, offs, count);
    if (block !== null) return block;
  }
  throw new RangeError(`rop4 font: ${name} block@${pos} no exact-EOF chaining`);
}

/* Decode a whole t_en/t_ko bank: chained blocks + optional zero padding. */
/**
 * @param {any} bytes
 * @param {any} name
 */
export function decodeTextBank(bytes, { name = 'textbank', encoding = 'utf16be' } = {}) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError(`rop4 font: ${name} needs Uint8Array`);
  if (bytes.length < 4) throw new RangeError(`rop4 font: ${name} too short`);
  const blocks = [];
  let pos = 0;
  while (pos < bytes.length) {
    // A new block always opens with u16BE 0; anything else must be zero pad.
    if (bytes[pos] !== 0 || bytes[pos + 1] !== 0) {
      throw new RangeError(`rop4 font: ${name} residue at ${pos} (not a block, not zero pad)`);
    }
    // Distinguish a real block from trailing zero padding: padding to EOF
    // must be ALL zeros; otherwise parse a block.
    let allZero = true;
    for (let i = pos; i < bytes.length; i += 1) {
      if (bytes[i] !== 0) {
        allZero = false;
        break;
      }
    }
    if (allZero) {
      const pad = bytes.length - pos;
      if (blocks.length === 0) throw new RangeError(`rop4 font: ${name} all-zero bank`);
      blocks.push(Object.freeze({
        offset: pos, count: 0, textOffset: pos, textLength: 0,
        byteLength: pad, end: bytes.length, padding: pad,
        offsets: Object.freeze([]), strings: Object.freeze([]),
      }));
      pos = bytes.length;
      break;
    }
    const block = parseTextBlock(bytes, pos, { name, encoding });
    blocks.push(block);
    pos = block.end;
  }
  const strings = blocks.flatMap(/** @param {any} b */ (b) => b.strings);
  return Object.freeze({
    kind: 'textbank',
    name,
    encoding,
    blocks: Object.freeze(blocks),
    stringCount: strings.length,
    strings: Object.freeze(strings),
    byteLength: bytes.length,
    exactEof: true,
  });
}

/*
 * Decode the `index` record: 4-byte header + 20-byte entries
 * [u16BE id][u16BE f1][u16BE f2][14 zero bytes], trailing spares + 7 zeros.
 * f1/f2 semantics UNKNOWN — carried verbatim.
 */
/**
 * @param {any} bytes
 * @param {any} name
 */
export function decodeIndex(bytes, { name = 'index', dataEntries = 2201, spareEntries = 439 } = {}) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError(`rop4 font: ${name} needs Uint8Array`);
  const want = 4 + 20 * (dataEntries + 1 + spareEntries) + 7;
  if (bytes.length !== want) {
    throw new RangeError(`rop4 font: ${name} bad size ${bytes.length} (want ${want})`);
  }
  const header = bytes.slice(0, 4);
  const wantHeader = [0x00, 0x99, 0x08, 0x03];
  for (let i = 0; i < 4; i += 1) {
    if (header[i] !== wantHeader[i]) {
      throw new RangeError(`rop4 font: ${name} bad header byte ${i} (${header[i]})`);
    }
  }
  // Entry0 slot: asserted verbatim, semantics UNKNOWN.
  const wantEntry0 = [0x04, 0x00, 0x00, 0xd1];
  for (let i = 0; i < 4; i += 1) {
    if (bytes[4 + i] !== wantEntry0[i]) {
      throw new RangeError(`rop4 font: ${name} bad entry0 byte ${i}`);
    }
  }
  for (let j = 4 + 4; j < 4 + 20; j += 1) {
    if (bytes[j] !== 0) throw new RangeError(`rop4 font: ${name} nonzero entry0 tail @${j}`);
  }
  const entries = [];
  for (let j = 1; j <= dataEntries; j += 1) {
    const o = 4 + 20 * j;
    const hi = bytes[o];
    const seq = bytes[o + 1];
    const f1 = u16be(bytes, o + 2);
    const f2 = u16be(bytes, o + 4);
    for (let k = o + 6; k < o + 20; k += 1) {
      if (bytes[k] !== 0) throw new RangeError(`rop4 font: ${name} entry ${j} nonzero tail @${k}`);
    }
    if (hi !== 0 || seq !== (j & 0xff)) {
      throw new RangeError(`rop4 font: ${name} entry ${j} seq [${hi},${seq}] != [0,${j & 0xff}]`);
    }
    entries.push(Object.freeze({ id: j, f1, f2 }));
  }
  const spareStart = 4 + 20 * (dataEntries + 1);
  for (let j = spareStart; j < bytes.length; j += 1) {
    if (bytes[j] !== 0) {
      throw new RangeError(`rop4 font: ${name} nonzero spare/trailer @${j}`);
    }
  }
  return Object.freeze({
    kind: 'index',
    header: Object.freeze(Array.from(header)),
    dataEntries,
    spareEntries,
    entries: Object.freeze(entries),
    byteLength: bytes.length,
    exactEof: true,
  });
}
