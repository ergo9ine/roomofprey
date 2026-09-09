/** GAME-PACK 4 (RoP4) C-band textbank decoder: assetIDs 344..482 (+483 edge).
 *
 * The C band is the RoP2 `t/T_*` successor: standalone event/system/text banks
 * in the SAME `[w0][w1][w2][map:4][cond][func][text]` framing as the Band-B
 * scene assets. Every field below is cited to the guest
 * (`assets/guest/libroomofprey4.arm32`); nothing is inherited from RoP1/RoP2
 * shapes or from the sibling P1 framing — the decoder walks raw record bytes
 * and throws rather than booting half-decoded.
 *
 * Guest evidence (all addresses are file offsets into libroomofprey4.arm32):
 * - `Scene::LoadScene(s16) @0xab4bc`: `add r0,r8,#0xac` loads `s + 0xAC`, so
 *   scene s lives at assetID 172+s and the C band starts at 344.
 * - `Interpreter::open @0xa0e04`: `ldrb sl,[r5]` / `ldrb sb,[r5,#1]` /
 *   `ldrb fp,[r5,#2]` read the three bank widths from data[0..2]; the
 *   `ldr pc,[r3,#8]` vtable call resolves to `mov r0,#4 @0x7ddbc` for the
 *   EventMgr interpreter, so the 4-byte presentation (map) record sits at
 *   data[3..6] and the three banks start at offset 7.
 * - `Map::LoadSceneInfo @0xab44c` consumes bytes 3..6: A-band map file id
 *   (`map+0xa`, feeds `Objects::LoadObject @0xbcf78`), BGM id, s8 entry,
 *   s8 background id (`ldrsb r1,[r8,#0xb]` in LoadScene, routed to
 *   `Map::LoadMapImage @0xaac30` = asset `0x1E4 + s8`).
 * - `Interpreter::Scripts::init @0xa04f4` (cond/func banks): `ldrb r3,[fp]`
 *   is the u8 chunk count N; per-chunk length is one `ldrb @0xa05c8`
 *   (`w==1`) or two bytes combined little-endian (`ldrb` + `ldrbgt` +
 *   `addgt r2,r2,r1,lsl #8 @0xa05c8..0xa05d8`, i.e. `w==2`); lengths are
 *   DELTAS summed into a cumulative u16 offset table. `w==0` never appears
 *   with N>0 on the wire; the one (0,0,0) bank (df436) carries three zero
 *   counts and is treated as width-1 (zero iterations either way).
 * - `Interpreter::Strings::init @0xa03e8` (text bank): the IDENTICAL
 *   count/length prelude (`ldrb r3,[r8,r4] @0xa044c`, `ldrbgt` + `addgt`
 *   combine `@0xa0454..0xa045c`), then each chunk is `memcpy`'d
 *   (`bl #0x36378 @0xa04c8`) and the runtime cursor advances by
 *   `wire length + 1` (`add r1,r2,#1 @0xa04dc` — the in-memory NUL; the
 *   wire length ALREADY includes the terminating NUL, so exact-EOF needs
 *   no +1 on the walk).
 * - Text encoding: the wire bytes are NUL-terminated 8-bit CP949
 *   (every one of the 4,420 C-band chunks ends 00 with no interior 00 and
 *   decodes strictly under CP949). This is NOT the catalog framing
 *   (`CSVData::Set_Text @0x4e4f0`: `[u8 len]` + bytes, NO NUL) and NOT the
 *   font-bank framing (`t_en`/`t_ko`: UTF-16BE code units, e.g. t_ko opens
 *   `00 00 00 0c 00 18 ...`). Proof is byte-structural (see
 *   `isCp949NulTerminated` + the corpus test), not inherited.
 *
 * Band edges (measured, supersedes PORT_PLAN §3 "344..483 banks"):
 * - 344..482 = 139 banks, all exact-EOF under this grammar (incl. the
 *   degenerate df436 = 10 zero bytes).
 * - df483 is NOT a bank: `[u32 childCount=182][u32 len,bytes]x182` image
 *   container (182,556 B), walked exactly by the image codec.
 *
 * No DOM, no fs: pure over Uint8Array record bytes.
 */

export const ROP4_TEXTBANK_FORMAT = 'roomofprey4-textbanks-v1';

/** C band: 139 banks (344..482); 483 is the image-container edge. */
export const ROP4_C_BAND_LO = 344;
export const ROP4_C_BAND_HI = 482;
export const ROP4_C_BAND_IMAGE_EDGE = 483;
export const ROP4_C_BAND_COUNT = 139;

/** VFS asset name for a C-band record (`df<assetId>_0`). */
export function cBandAssetName(assetId) {
  return `df${assetId}_0`;
}

/* ----------------------------- CP949 decoding ---------------------------- */

/** WHATWG `euc-kr` IS windows-949/CP949 (codebase convention:
 *  scripts/extract_catalogs.mjs, src/render/rop2/font.js). fatal:true so a
 *  corrupt string throws instead of silently yielding U+FFFD. */
let CP949 = null;
export function decodeCP949(bytes, what) {
  if (!CP949) CP949 = new TextDecoder('euc-kr', { fatal: true });
  try {
    return CP949.decode(bytes);
  } catch (err) {
    throw new Error(`rop4 textbanks: CP949 decode failed for ${what}: ${err.message}`);
  }
}

/**
 * Byte-structural encoding verdict for one text-bank wire chunk: exactly one
 * trailing NUL, no interior NUL, strict-CP949 body. UTF-16BE is excluded by
 * construction (ASCII would interleave 00 bytes; none exist) and the catalog
 * `[u8 len]` framing is excluded (no length prefix; the NUL terminates).
 */
export function isCp949NulTerminated(chunk) {
  if (!(chunk instanceof Uint8Array)) return false;
  if (chunk.length < 1 || chunk[chunk.length - 1] !== 0x00) return false;
  for (let i = 0; i < chunk.length - 1; i += 1) {
    if (chunk[i] === 0x00) return false;
  }
  try {
    decodeCP949(chunk.subarray(0, chunk.length - 1), 'probe');
  } catch {
    return false;
  }
  return true;
}

/* ------------------------------- bank walk ------------------------------- */

function asBytes(raw, what) {
  if (raw instanceof Uint8Array) return raw;
  if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
  throw new TypeError(`rop4 textbanks: ${what} must be a Uint8Array`);
}

function bytesToHex(u8) {
  const HEX = '0123456789abcdef';
  let s = '';
  for (let i = 0; i < u8.length; i += 1) s += HEX[u8[i] >> 4] + HEX[u8[i] & 15];
  return s;
}

/** Read one bank prelude+blob at `off` under width `w` (Scripts::init). */
function walkBank(bytes, off, w, bankName, assetId) {
  const what = `df${assetId} ${bankName}`;
  if (off + 1 > bytes.length) {
    throw new Error(`rop4 textbanks: ${what} count past EOF at ${off}`);
  }
  const count = bytes[off];
  off += 1;
  const wide = w === 2; // w==0 behaves as 1 (only df436 carries 0s, all counts 0)
  const lengths = [];
  for (let i = 0; i < count; i += 1) {
    if (!wide) {
      if (off + 1 > bytes.length) {
        throw new Error(`rop4 textbanks: ${what} u8 length #${i} past EOF`);
      }
      lengths.push(bytes[off]);
      off += 1;
    } else {
      if (off + 2 > bytes.length) {
        throw new Error(`rop4 textbanks: ${what} u16 length #${i} past EOF`);
      }
      lengths.push(bytes[off] | (bytes[off + 1] << 8));
      off += 2;
    }
  }
  const chunks = [];
  for (let i = 0; i < count; i += 1) {
    const len = lengths[i];
    if (off + len > bytes.length) {
      throw new Error(`rop4 textbanks: ${what} chunk #${i} len ${len} past EOF`);
    }
    chunks.push({ id: i, position: off, length: len, hex: bytesToHex(bytes.subarray(off, off + len)) });
    off += len;
  }
  return { count, wide, lengths, chunks, next: off };
}

/**
 * Decode one raw C-band record (assetID 344..482) to exact-EOF banks.
 * Text entries carry `hex` (wire bytes incl. NUL), `bodyHex`, `text`
 * (strict CP949 of the body) and assert the NUL-terminated shape — any
 * deviation throws instead of yielding a partial bank.
 */
export function decodeRoP4TextBank(raw, assetId) {
  const what = `df${assetId}`;
  const bytes = asBytes(raw, what);
  if (!Number.isInteger(assetId) || assetId < ROP4_C_BAND_LO || assetId > ROP4_C_BAND_HI) {
    throw new RangeError(`rop4 textbanks: asset ${assetId} outside C band 344..482`);
  }
  if (bytes.length < 7) {
    throw new Error(`rop4 textbanks: ${what} too short for a 7-byte prelude (${bytes.length} B)`);
  }
  const widths = [bytes[0], bytes[1], bytes[2]];
  for (const w of widths) {
    if (w !== 0 && w !== 1 && w !== 2) {
      throw new Error(`rop4 textbanks: ${what} has non-native width ${w}`);
    }
  }
  // Map::LoadSceneInfo @0xab44c fields: map file id, BGM id, s8 entry, s8 bg.
  const mapFile = bytes[3];
  const bgm = bytes[4];
  const entry = bytes[5] > 127 ? bytes[5] - 256 : bytes[5];
  const bg = bytes[6] > 127 ? bytes[6] - 256 : bytes[6];
  let off = 7;
  const cond = walkBank(bytes, off, widths[0], 'cond', assetId);
  off = cond.next;
  const func = walkBank(bytes, off, widths[1], 'func', assetId);
  off = func.next;
  const textRaw = walkBank(bytes, off, widths[2], 'text', assetId);
  off = textRaw.next;
  const entries = textRaw.chunks.map((c) => {
    const wire = bytes.subarray(c.position, c.position + c.length);
    if (!isCp949NulTerminated(wire)) {
      throw new Error(`rop4 textbanks: ${what} text #${c.id} is not NUL-terminated CP949`);
    }
    const body = wire.subarray(0, wire.length - 1);
    return {
      id: c.id,
      position: c.position,
      length: c.length,
      hex: c.hex,
      bodyHex: bytesToHex(body),
      text: decodeCP949(body, `${what} text #${c.id}`),
    };
  });
  return {
    format: ROP4_TEXTBANK_FORMAT,
    id: assetId,
    assetId,
    assetName: cBandAssetName(assetId),
    header: { widths, mapFile, bgm, entry, bg },
    conditions: { count: cond.count, lengths: cond.lengths, chunks: cond.chunks },
    functions: { count: func.count, lengths: func.lengths, chunks: func.chunks },
    strings: { count: textRaw.count, entries },
    byteLength: bytes.length,
    consumedBytes: off,
    exactEof: off === bytes.length,
  };
}

/* -------------------------------- families ------------------------------- */

/**
 * Measured C-band families (139 banks; assignment from wire signals —
 * chunk counts, average text length, leading-sigil/markup profile, and the
 * `$IMPRISON 4(TM)&;2011 (C)Electronic Arts Inc.` credit tail that closes 53
 * banks — plus decoded-content sampling; see the corpus test for the census).
 *
 * RoP2 t/T_* role mapping (RoP2 names from its VFS catalog
 * `0450-bc909d54.bin`; RoP4 carries NO names, so this is role-similarity,
 * strongest first):
 * - staff-roll -> RoP2 `t/T_S` (same `|`/`&`/`;` credit markup; RoP2 T_S
 *   opens `|STAFF&;;;|Director&;...`).
 * - credits-page -> `t/T_S` tail block (`$CAST&`, homage names,
 *   `$IMPRISON...Electronic Arts Inc.` legal line).
 * - qte -> NEW (no RoP2 analogue; QTE is a RoP4-only system, 12 `qte ...`
 *   rows; nearest neighbor is `t/T_MINI`).
 * - menu-labels -> `t/T_SYS` / `t/T_GM` (short label rows).
 * - system-note -> `t/T_SYS` / `t/T_HELP` (1-2 script chunks, <=10 short
 *   strings incl. a bare `SYSTEM` bank).
 * - uniform-event (45x c=6/f=7, every one closed by the $IMPRISON legal
 *   line) -> per-item epilogue/message banks; no single RoP2 analogue
 *   (closest: ms scene scripts). Exact consumer (which EventMgr site opens
 *   383..427) is UNKNOWN.
 * - text-heavy -> menu/notebook/gallery-leaf candidate (minimal script,
 *   35-254 strings; nearest: `t/T_HELP` + RoP2 `d/DI_*` leaves). Exact
 *   consumer is UNKNOWN.
 * - twin-dialogue / dialogue-event -> scene-event banks (cond+func scripts
 *   with `}`/`{`/`$`/`|`-sigiled CP949 dialogue, RoP2 `&`/`;|`/` `` ` ``
 *   markup family survives).
 * - script-only -> NO RoP2 t/T analogue (t/T always carried text); bare
 *   event/system scripts, 0 strings.
 */
export const ROP4_C_FAMILIES = Object.freeze({
  'script-only': 'bare event/system script, 0 text strings (no RoP2 t/T analogue)',
  'staff-roll': 'pipe-led credit roll, RoP2 t/T_S successor',
  'credits-page': 'full $CAST&/homage/$IMPRISON credit block (t/T_S tail family)',
  qte: 'QTE system strings (new in RoP4; nearest t/T_MINI)',
  'menu-labels': 'short label rows (t/T_SYS / t/T_GM adjacent)',
  'system-note': '1-2 script chunks, few short strings (t/T_SYS / t/T_HELP adjacent)',
  'uniform-event': '45x c=6/f=7 epilogue/message banks, all $IMPRISON-tailed',
  'text-heavy': 'minimal script + 35-254 strings (menu/notebook/gallery candidate)',
  'twin-dialogue': 'same bank under two mapFiles (368/369 differ only in map byte)',
  'dialogue-event': 'cond+func script with sigiled CP949 dialogue',
});

const DIALOGUE_EVENT = [
  346, 349, 350, 351, 352, 353, 354, 355, 356, 357, 358, 359, 360, 361, 362,
  363, 364, 365, 366, 367, 370, 371, 372, 373, 374, 376, 379, 380, 381, 462,
  466, 467, 469, 470, 471, 472, 473, 474, 475, 476, 477, 478, 479, 480, 481, 482,
];
const SCRIPT_ONLY = [
  344, 345, 428, 429, 430, 431, 432, 433, 434, 436, 437,
  442, 443, 444, 445, 446, 447, 448, 449, 450, 451,
];
const SYSTEM_NOTE = [347, 435, 438, 439, 440, 441, 452, 453, 465, 468];
const UNIFORM_EVENT = [];
for (let a = 383; a <= 427; a += 1) UNIFORM_EVENT.push(a);
const TEXT_HEAVY = [375, 377, 454, 456, 457, 458, 460, 461, 463];

/** Measured assetID -> family for all 139 C-band banks. */
export const ROP4_C_BAND_FAMILY = (() => {
  const m = new Map();
  for (const a of SCRIPT_ONLY) m.set(a, 'script-only');
  for (const a of DIALOGUE_EVENT) m.set(a, 'dialogue-event');
  for (const a of SYSTEM_NOTE) m.set(a, 'system-note');
  for (const a of UNIFORM_EVENT) m.set(a, 'uniform-event');
  for (const a of TEXT_HEAVY) m.set(a, 'text-heavy');
  m.set(348, 'staff-roll');
  m.set(455, 'credits-page');
  m.set(459, 'credits-page');
  m.set(464, 'credits-page');
  m.set(378, 'qte');
  m.set(382, 'menu-labels');
  m.set(368, 'twin-dialogue');
  m.set(369, 'twin-dialogue');
  return m;
})();

/** Family census { family -> count }; sums to 139. */
export function cBandFamilyCensus() {
  const census = new Map();
  for (const fam of ROP4_C_BAND_FAMILY.values()) census.set(fam, (census.get(fam) ?? 0) + 1);
  return census;
}

/* ------------------------- served-bundle builders ------------------------ */

/**
 * Served-bundle envelope: mirrors `wrapRoP4Bundle` in
 * `src/resources/rop4/catalogs4.js` (format/schemaVersion/source/
 * verification/counts header, then the data arrays). The C band is NOT
 * folded into `public/assets4/content.json` — it ships as the separate
 * `public/assets4/textbanks.json` bundle built here.
 *
 * `decoded` is an array of `decodeRoP4TextBank` results (one per C-band
 * asset, any order; sorted by assetId on build). Fail-closed: a missing
 * bank, a non-exact-EOF bank, or a census mismatch throws — a served
 * bundle is never a partial decode.
 */
export function buildRoP4TextBanks(decoded) {
  const byId = new Map();
  for (const rec of decoded || []) {
    if (!rec || !Number.isInteger(rec.assetId)) {
      throw new Error('rop4 textbanks: build needs decodeRoP4TextBank results');
    }
    if (byId.has(rec.assetId)) throw new Error(`rop4 textbanks: duplicate bank df${rec.assetId}`);
    byId.set(rec.assetId, rec);
  }
  const banks = [];
  let cond = 0;
  let func = 0;
  let text = 0;
  for (let assetId = ROP4_C_BAND_LO; assetId <= ROP4_C_BAND_HI; assetId += 1) {
    const rec = byId.get(assetId);
    if (!rec) throw new Error(`rop4 textbanks: bank df${assetId} is missing — FAILURE, never a silent skip`);
    if (rec.exactEof !== true || rec.consumedBytes !== rec.byteLength) {
      throw new Error(`rop4 textbanks: bank df${assetId} is not exact-EOF`);
    }
    const family = ROP4_C_BAND_FAMILY.get(assetId);
    if (!family) throw new Error(`rop4 textbanks: bank df${assetId} has no family`);
    cond += rec.conditions.count;
    func += rec.functions.count;
    text += rec.strings.count;
    banks.push({
      id: rec.assetId,
      assetId: rec.assetId,
      assetName: rec.assetName,
      family,
      header: rec.header,
      conditions: rec.conditions,
      functions: rec.functions,
      strings: rec.strings,
      byteLength: rec.byteLength,
      exactEof: rec.exactEof,
    });
  }
  if (cond !== 1027 || func !== 1400 || text !== 4420) {
    throw new Error(`rop4 textbanks: chunk census drift (cond ${cond}/1027, func ${func}/1400, text ${text}/4420)`);
  }
  const families = {};
  for (const [fam, n] of [...cBandFamilyCensus().entries()].sort()) families[fam] = n;
  return {
    banks,
    counts: { banks: banks.length, conditions: cond, functions: func, strings: text },
    families,
  };
}

/** Wrap built banks in the served `textbanks.json` envelope. */
export function wrapRoP4TextBanksBundle(built, opts = {}) {
  if (!built || !Array.isArray(built.banks) || !built.counts) {
    throw new Error('rop4 textbanks: wrap needs buildRoP4TextBanks output');
  }
  return {
    format: ROP4_TEXTBANK_FORMAT,
    schemaVersion: 1,
    source: opts.source || {},
    bankScheme: {
      lo: ROP4_C_BAND_LO,
      hi: ROP4_C_BAND_HI,
      imageEdge: ROP4_C_BAND_IMAGE_EDGE,
      framing: '[w0][w1][w2][map:4][cond][func][text]; widths from Interpreter::open @0xa0e04, map from Map::LoadSceneInfo @0xab44c, banks from Interpreter::Scripts::init @0xa04f4 / Strings::init @0xa03e8',
      assetIdScheme: `Scene::LoadScene(s16) @0xab4bc loads s + 0xAC, so scene s lives at assetID 172+s and the C band (344..482) follows the B band; names df<id>_0`,
    },
    verification: opts.verification || {},
    counts: built.counts,
    families: { ...ROP4_C_FAMILIES },
    familyCensus: built.families,
    banks: built.banks,
  };
}

/* ------------------------------ served loader ---------------------------- */

const asArray = (v) => (Array.isArray(v) ? v : []);

/** Validate + index a served textbanks.json. Throws on a malformed shape. */
export function loadRoP4TextBanks(bundle) {
  if (!bundle || bundle.format !== ROP4_TEXTBANK_FORMAT || !Array.isArray(bundle.banks)) {
    throw new Error('rop4 textbanks: unexpected textbanks.json');
  }
  const bankById = new Map(asArray(bundle.banks).map((b) => [b.id, b]));
  return {
    raw: bundle,
    counts: { ...(bundle.counts || {}) },
    banks: asArray(bundle.banks),
    bankById,
  };
}

/** One bank's decoded strings by id (CP949 text + wire hex). */
export function getRoP4BankStrings(content, assetId) {
  return content?.bankById.get(assetId)?.strings?.entries ?? null;
}
