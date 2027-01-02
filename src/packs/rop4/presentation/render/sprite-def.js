// @ts-check
/** GAME-PACK 4 (RoP4) sprite-definition decoder — the `df1527`..`df1562`
 *  resource records the opcode-effect loaders hand to `SP_LoadSpriteRes`.
 *
 *  Guest authority (`libroomofprey4.arm32`, words pinned green in
 *  `tests/rop4-spritedef-decode.test.js`, format decoded in
 *  `.analysis/rop4/spec-content/spritedef.md`):
 *  - `SP_LoadSpriteRes 0xcb094` -> `SP_LoadSpriteRes_helper 0xcaad0`
 *    loads one definition resource into the slot struct.
 *  - Header: byte 0 flags (`&0xf0 -> [slot+0x18]`, `&0x0f -> [slot+0x2c]`,
 *    `0xcaae4/0xcaaec`, `0xcab00/0xcab04`), byte 1 `relImgCount`
 *    (`0xcab18`), then `relImgCount` s16 LE relative image ids read via the
 *    leaf `0xd2818` (`0xcab68`), then `actionCount` (`0xcaba4`).
 *  - Per action (`0xcac4c`): `subCount`; per sub-action: `seqCount`
 *    (`0xcac80`); per sequence: `frameCount` (`0xcad6c`); per frame
 *    (`0xcad88-9c`): 6 bytes, or 11 bytes when `(int8)actionByte < 0`
 *    (`0xcad94` cmp / `0xcad98` addlt #0xb / `0xcad9c` addge #6).
 *  - Frame layout: `+0 actionByte` (`child = actionByte & 0x1f` 0xca00c;
 *    `0x7f` = blank/skip 0xc9ffc), `+1 subChildIndex` (`-> 0x9ad80 0xca018`),
 *    `+2 extentX` s16, `+4 extentY` s16 (both via leaf `0xd2818` at
 *    `0xca02c`/`0xca03c`), then 5 extended bytes when `actionByte < 0`.
 *  - Extent leaf `0xd2818`: `ldrb` low + `ldrsb` high, `orr r0, r3, r0<<8`
 *    — a little-endian signed 16-bit read (the same reader at
 *    `0xcab68`/`0xca02c`/`0xca03c`).
 *
 *  Every byte is accounted for: a short/truncated read throws naming the
 *  offset, and a complete walk reports `consumed`/`exactEof` so a definition
 *  that does not end exactly on the record boundary is a loud failure, never
 *  a silently-truncated table (the trap this module exists to avoid — the
 *  renderer refuses to place a sprite by guess off a mis-parsed frame).
 *
 *  Pure: bytes in, frozen structured record out. No DOM, no fs, no VM import,
 *  no pixels (this is resource STRUCTURE, not image data — HARD RULE honored:
 *  nothing is ever opened or viewed, only integer bytes).
 */

/** The blank/skip action byte (`0xc9ffc cmp fp, #0x7f0000`). */
export const ROP4_SPRITEDEF_BLANK = 0x7f;

/** Staged sprite-definition byte-asset format tag (written by
 *  `scripts/rop4-stage.mjs` `stageDefs`). */
const SPRITEDEF_ASSET_FORMAT = 'roomofprey4-spritedef-asset-v1';

/**
 * @param {any} bytes
 * @param {any} off
 * @param {any} what
 * @returns {any}
 */
function readU8(bytes, off, what) {
  if (off >= bytes.length) {
    throw new RangeError(`rop4 spritedef: ${what} at offset ${off} past EOF (${bytes.length} B)`);
  }
  return bytes[off];
}

/**
 * @param {any} bytes
 * @param {any} off
 * @param {any} what
 * @returns {any}
 */
function readS16(bytes, off, what) {
  // The `@0xd2818` leaf: ldrb low, ldrsb high, orr -> signed 16-bit LE.
  if (off + 1 >= bytes.length) {
    throw new RangeError(`rop4 spritedef: ${what} (s16 @0xd2818) at offset ${off} past EOF (${bytes.length} B)`);
  }
  const lo = bytes[off];
  const hi = bytes[off + 1] >= 0x80 ? bytes[off + 1] - 0x100 : bytes[off + 1];
  return (hi << 8) | lo;
}

/**
 * Parse one `df<id>_0` sprite-definition resource exactly as the native
 * loader walks it (`SpriteMgr::SP_LoadSprite 0xcaad0`, run under Unicorn
 * over all 688 definition records of the VFS - tests/rop4-parity-resources
 * .test.js pins consumed length, the per-action/sub/sequence tables and the
 * trailer values of every one):
 *  - byte0 `(b&0xf0)==0xf0` -> `hiFlag` ([slot+0x18] 0xcaaec), `(b&0xf)==0xf`
 *    -> `loFlag` ([slot+0x2c] 0xcab14); byte1 `relImgCount` is a SIGNED byte
 *    (`asr r6,sl,#0x18` 0xcab20; <= 0 reads no ids and actionCount sits at
 *    offset 2, `movle r3,#2` 0xcab44); subCount / frameCount are signed bytes
 *    too (`asr r3,r3,#0x18` 0xcac64 / 0xcad78: <= 0 reads nothing), seqCount
 *    is unsigned (`cmp sl,#0` 0xcaca4).
 *  - every sequence with the hi flag set is followed by an s16 `v` 0xcadc8
 *    and, unless `v == 0x7fff` (0xcae58), three more s16 (0xcae6c.. /
 *    0xcaecc..): 6 trailer bytes - 324 of the 329 flag-0xf0 definitions (the
 *    colAni room-object defs df938..df1261) end exactly this way.
 * Returns the frozen structure plus the accounting fields the caller uses
 * to prove the decode consumed the record:
 * `{flags:{byte0,hi,lo,hiFlag,loFlag}, relImages:[s16...], actionCount,
 *  actions:[{subCount, subs:[{seqCount, seqs:[{offset, frameCount, frames:
 *  [{actionByte, child, sub, extentX, extentY, extended, extra}], trailer}]}]}],
 *  consumed, exactEof}`.
 * Throws naming the offending offset on any short/inconsistent read.
 */
/**
 * @param {any} st
 * @param {any} idx
 * @returns {any}
 */
function readSpriteFrame(st, idx) {
  const { bytes } = st;
  const { a, s, q, f } = idx;
  const rawByte = readU8(bytes, st.off, `action[${a}].sub[${s}].seq[${q}].frame[${f}].actionByte @0xcad88`);
  const signed = rawByte >= 0x80 ? rawByte - 0x100 : rawByte;
  const extended = signed < 0;
  const frameAt = st.off;
  st.off += 1;
  const sub = readU8(bytes, st.off, `...frame[${f}].subChildIndex @0xca010 (+1)`);
  st.off += 1;
  const extentX = readS16(bytes, st.off, `...frame[${f}].extentX @0xca02c (+2)`);
  st.off += 2;
  const extentY = readS16(bytes, st.off, `...frame[${f}].extentY @0xca03c (+4)`);
  st.off += 2;
  let extra = null;
  if (extended) {
    if (st.off + 5 > bytes.length) {
      throw new RangeError(`rop4 spritedef: extended frame @${frameAt} (+6..+10) needs 5 bytes, ${bytes.length - st.off} left`);
    }
    extra = Object.freeze([bytes[st.off], bytes[st.off + 1], bytes[st.off + 2], bytes[st.off + 3], bytes[st.off + 4]]);
    st.off += 5;
  }
  return Object.freeze({
    offset: frameAt,
    actionByte: rawByte,
    child: rawByte & 0x1f,
    mode: (rawByte >> 5) & 3,
    sub,
    extentX,
    extentY,
    extended,
    blank: rawByte === ROP4_SPRITEDEF_BLANK,
    extra,
  });
}

/**
 * @param {any} st
 * @returns {any}
 */
function readSpriteTrailer(st) {
  if (!st.hiFlag) return null;
  const { bytes } = st;
  const q = st.q;
  const v = readS16(bytes, st.off, `...seq[${q}].trailer v @0xcadc8`);
  st.off += 2;
  const vals = [v];
  if (v !== 0x7fff) {
    for (let k = 0; k < 3; k += 1) {
      vals.push(readS16(bytes, st.off, `...seq[${q}].trailer[${k + 1}] @0xcae78`));
      st.off += 2;
    }
  }
  return Object.freeze(vals);
}

/**
 * @param {any} st
 * @param {any} idx
 * @returns {any}
 */
function readSpriteSeq(st, idx) {
  const { bytes } = st;
  const seqOffset = st.off;
  const frameCountByte = readU8(bytes, st.off, `action[${idx.a}].sub[${idx.s}].seq[${idx.q}].frameCount @0xcad6c`);
  st.off += 1;
  const frames = [];
  st.q = idx.q;
  for (let f = 0; f < spriteS8(frameCountByte); f += 1) {
    frames.push(readSpriteFrame(st, { a: idx.a, s: idx.s, q: idx.q, f }));
  }
  const trailer = readSpriteTrailer(st);
  return Object.freeze({ offset: seqOffset, frameCount: spriteS8(frameCountByte), frames, trailer });
}

/**
 * @param {any} st
 * @param {any} idx
 * @returns {any}
 */
function readSpriteSub(st, idx) {
  const { bytes } = st;
  const seqCount = readU8(bytes, st.off, `action[${idx.a}].sub[${idx.s}].seqCount @0xcac80`);
  st.off += 1;
  const seqs = [];
  for (let q = 0; q < seqCount; q += 1) seqs.push(readSpriteSeq(st, { a: idx.a, s: idx.s, q }));
  return Object.freeze({ seqCount, seqs });
}

/**
 * @param {any} st
 * @param {any} a
 * @returns {any}
 */
function readSpriteAction(st, a) {
  const { bytes } = st;
  const subCount = readU8(bytes, st.off, `action[${a}].subCount @0xcac4c`);
  st.off += 1;
  const subs = [];
  for (let s = 0; s < spriteS8(subCount); s += 1) subs.push(readSpriteSub(st, { a, s }));
  return Object.freeze({ actionIdx: a, subCount, subs });
}

/**
 * @param {any} v
 * @returns {any}
 */
function spriteS8(v) {
  return v >= 0x80 ? v - 0x100 : v;
}

/**
* @param {any} bytes
* @returns {any}
*/
export function parseRoP4SpriteDef(bytes) {
  if (!bytes || typeof bytes.length !== 'number') {
    throw new TypeError('rop4 spritedef: bytes required (Uint8Array/array of byte values)');
  }
  const st = { bytes, off: 0, hiFlag: false, q: 0 };
  const byte0 = readU8(bytes, st.off, 'flags byte 0 @0xcaae4');
  st.off += 1;
  const hiFlag = (byte0 & 0xf0) === 0xf0;
  st.hiFlag = hiFlag;
  const loFlag = (byte0 & 0x0f) === 0x0f;
  const flags = Object.freeze({
    byte0,
    hi: (byte0 & 0xf0) >> 4,
    lo: byte0 & 0x0f,
    hiFlag,
    loFlag,
  });
  const relImgCount = spriteS8(readU8(bytes, st.off, 'relImgCount byte 1 @0xcab18'));
  st.off += 1;
  const relImages = [];
  for (let i = 0; i < relImgCount; i += 1) {
    relImages.push(readS16(bytes, st.off, `relImages[${i}] @0xcab68`));
    st.off += 2;
  }
  const actionCount = readU8(bytes, st.off, `actionCount @offset ${st.off} (@0xcaba4)`);
  st.off += 1;
  const actions = [];
  for (let a = 0; a < actionCount; a += 1) actions.push(readSpriteAction(st, a));
  if (st.off > bytes.length) {
    throw new RangeError(`rop4 spritedef: walk ran to ${st.off}, past EOF (${bytes.length} B)`);
  }
  return Object.freeze({
    flags,
    relImgCount,
    relImages: Object.freeze(relImages),
    actionCount,
    actions: Object.freeze(actions),
    consumed: st.off,
    exactEof: st.off === bytes.length,
  });
}

/**
 * SpriteMgr accessors over a parsed definition, exactly as the guest reads the loaded slot
 * (all verified against the native routines over the 688 definitions in
 * tests/rop4-parity-resources.test.js):
 *  - `SP_GetActionCnt 0xc996c`: `ldrsb r0,[r1,#8]` - the action count as a SIGNED byte.
 *  - `SP_GetMaxFrame 0xc993c`: `seqCount(action, sub) - 1` as a signed byte (the guest calls a
 *    sequence a "frame"; a sub that does not exist reads the zero-filled table byte -> -1).
 *  - `SP_GetColX/Y/W/H 0xc9974/0xc9994/0xc99b4/0xc99d4` (hi flag set, lo flag clear - the only
 *    shape in the corpus): the per-action collision cell, i.e. the trailer of the first
 *    sequence of the LAST sub that holds a sequence (`cae3c` stores it for q == 0 of every sub,
 *    the last store wins); the trailer is `[x]` alone when x == 0x7fff and the three other words
 *    stay zero (IMem_Allocate 0x614e0 memsets every table).
 */
/**
* @param {any} def
* @returns {any}
*/
export function spriteActionCount(def) {
  return def.actionCount >= 0x80 ? def.actionCount - 0x100 : def.actionCount;
}

/**
* @param {any} def
* @param {any} action
* @param {any} sub
* @returns {any}
*/
export function spriteMaxFrame(def, action, sub) {
  const seqCount = def.actions[action]?.subs[sub]?.seqCount ?? 0;
  const v = (seqCount - 1) & 0xff;
  return v >= 0x80 ? v - 0x100 : v;
}

/**
 * The frame an action presents, as the Draw-side consumer reads it: the
 * first NON-BLANK frame of the action (in sub/sequence/frame walk order),
 * since the EvtSpr blit skips a `0x7f` frame (`0xc9ffc: cmp fp, #0x7f0000;
 * beq 0xca198` — no blit issued). Returns `null` when the action holds no
 * presentable frame (an all-blank action, e.g. the 1-frame `0x7f` action 0 of
 * def 1527 / 1530): the caller then fails closed by NAME on the action-index
 * word (`mov lr,#0 0x812c8`), never by absence, and never places a sprite by
 * guess. Under EvtSpr's default `actionIdx = 0` this is exactly the frame the
 * native would blit first.
 */
/**
* @param {any} def
* @param {any} actionIdx
* @returns {any}
*/
export function spriteDefPresentableFrame(def, actionIdx = 0) {
  const action = def?.actions?.[actionIdx];
  if (!action) {
    throw new RangeError(`rop4 spritedef: no action ${actionIdx} (actionCount ${def?.actionCount})`);
  }
  for (const sub of action.subs) {
    for (const seq of sub.seqs) {
      for (const f of seq.frames) {
        if (!f.blank) {
          return Object.freeze({
            actionByte: f.actionByte,
            child: f.child,
            sub: f.sub,
            extentX: f.extentX,
            extentY: f.extentY,
            extended: f.extended,
          });
        }
      }
    }
  }
  return null;
}

/**
 * The active-sequence census for one action (used to prove the two
 * blank-action definitions really do carry a drawable action 1): counts the
 * sequences that hold at least one non-blank frame.
 */
/**
* @param {any} def
* @param {any} actionIdx
* @returns {any}
*/
export function spriteDefActionActiveSeqs(def, actionIdx = 0) {
  const action = def?.actions?.[actionIdx];
  if (!action) return 0;
  let n = 0;
  for (const sub of action.subs) {
    for (const seq of sub.seqs) {
      if (seq.frames.some(/** @param {any} f @returns {any} */ (f) => !f.blank)) n += 1;
    }
  }
  return n;
}

/** Pack-local URL of one staged sprite-definition byte asset. */
/**
* @param {any} assetName
* @returns {any}
*/
export function spriteDefUrl(assetName) {
  if (typeof assetName !== 'string' || !/^df\d+_0$/.test(assetName)) {
    throw new TypeError(`rop4 spritedef: def name must look like df<id>_0, got ${assetName}`);
  }
  return `/assets4/defs/${assetName}.json`;
}

/** Pack-local URL of one definition staged by `scripts/rop4-stage-rest.mjs`
 *  (the 646 definitions `assets4/defs/` does not carry: colAni/ncolAni/par room
 *  objects, character defs, UI-auto wires). Same asset format as `spriteDefUrl`. */
/**
* @param {any} assetName
* @returns {any}
*/
export function restSpriteDefUrl(assetName) {
  if (typeof assetName !== 'string' || !/^df\d+_0$/.test(assetName)) {
    throw new TypeError(`rop4 spritedef: def name must look like df<id>_0, got ${assetName}`);
  }
  return `/assets4/rest/defs/${assetName}.json`;
}

/** base64 -> bytes without DOM helpers (ASCII-only input, the images.js idiom). */
/**
 * @param {any} b64
 * @returns {any}
 */
function b64ToBytes(b64) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const rev = new Map();
  for (let i = 0; i < alphabet.length; i += 1) rev.set(alphabet[i], i);
  let padding = 0;
  if (b64.endsWith('==')) padding = 2;
  else if (b64.endsWith('=')) padding = 1;
  const out = new Uint8Array(((b64.length * 3) >> 2) - padding);
  let o = 0;
  for (let i = 0; i < b64.length; i += 4) {
    const a = rev.get(b64[i]) ?? 0;
    const b = rev.get(b64[i + 1]) ?? 0;
    const c = rev.get(b64[i + 2]) ?? 0;
    const d = rev.get(b64[i + 3]) ?? 0;
    const triple = (a << 18) | (b << 12) | (c << 6) | d;
    if (o < out.length) { out[o] = (triple >> 16) & 0xff; o += 1; }
    if (o < out.length) { out[o] = (triple >> 8) & 0xff; o += 1; }
    if (o < out.length) { out[o] = triple & 0xff; o += 1; }
  }
  return out;
}

/**
 * Load + parse one staged definition byte asset (`fetchJson` caller-supplied,
 * so this module never touches fs/network). Proves the served payload size
 * matches the record (`doc.record.size`) — the bytes the parser is handed are
 * exactly the record's byte count — and that the walk is exact-EOF, then
 * returns `{ def, bytes, name, record }`. A byte-exact codec proves nothing
 * about what is handed to it: the caller re-checks the frame values, not just
 * that parse succeeded.
 */
/**
 * @param {any} fetchJson
 * @param {any} assetName
 * @param {any} opts
 * @returns {Promise<any>}
 */
export async function loadRoP4SpriteDef(fetchJson, assetName, { rest = false } = {}) {
  if (typeof fetchJson !== 'function') throw new TypeError('rop4 spritedef: fetchJson must be a function');
  const doc = await fetchJson(rest ? restSpriteDefUrl(assetName) : spriteDefUrl(assetName));
  if (!doc || doc.format !== SPRITEDEF_ASSET_FORMAT) {
    throw new Error(`rop4 spritedef: ${assetName} def doc format ${doc?.format} != ${SPRITEDEF_ASSET_FORMAT}`);
  }
  if (doc.asset !== assetName) throw new Error(`rop4 spritedef: def doc answers ${doc.asset} for ${assetName}`);
  const bytes = b64ToBytes(doc.payloadB64);
  if (typeof doc.record?.size === 'number' && bytes.length !== doc.record.size) {
    throw new Error(`rop4 spritedef: ${assetName} payload ${bytes.length} != record size ${doc.record.size}`);
  }
  const def = parseRoP4SpriteDef(bytes);
  if (def.exactEof !== true) {
    throw new Error(`rop4 spritedef: ${assetName} did not consume exactly (consumed ${def.consumed}/${bytes.length})`);
  }
  return Object.freeze({ def, bytes, name: assetName, record: doc.record });
}

