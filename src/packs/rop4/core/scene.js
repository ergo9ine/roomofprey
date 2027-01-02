// @ts-check
/** GAME-PACK 4 (RoP4) scene geography: A-band map files + scene map-record.
 *
 * Native source: `Objects::LoadObject 0xbcf78` (2,952 B; full listing in
 * `.analysis/rop4/spec-scene/disasm-eventload.txt`) driven by
 * `Scene::LoadScene 0xab4bc` (`Map::LoadSceneInfo 0xab44c` consumes the
 * scene asset's 4-byte map record at offset 3; `Map::GetMapFileIdx 0xa70d8`
 * returns byte 3; `UM_LoadRes(idx)` fetches the A-band map file;
 * `Map::LoadMapImage 0xaac30` = `UM_LoadRes(0x1E4 + s8 byte 6)`).
 *
 * Wire grammar (every read below is a native read; `R` = `UM_ByteToInt16
 * 0xd2818`, the s16le reader `ldrb/lo + ldrsb/hi + orr`):
 *
 * ```
 * mapfile := s16 n0(R)          ; 0xbcf78+0x18: count -> Objects+0x26
 *            n0 x s16(R)        ; 0xbd020 loop, +2B each -> Objects+0x14
 *                                (init args id+0x266 / id+0x3AA 0xbd038..44)
 *            s16 n1(R)          ; 0xbd0a0 -> Objects+0x28
 *            n1 x s16(R)        ; 0xbd118 loop -> Objects+0x18
 *                                (init args id+0x4EE / id+0x551 0xbd130..3c)
 *            s16 n2(R)          ; 0xbd198 -> Objects+0x2a
 *            n2 x s16(R)        ; 0xbd248 loop, +2B each -> Objects+0x1c/0x20
 *                                each id also feeds UM_LoadRes(0x5C9+id)
 *                                0xbd260 (E-band image-container handle)
 *            s8 nSec            ; 0xbd304 ldrsb
 *            nSec x section     ; 0xbd328 loop:
 *              u8 X, u8 Y       ; X: 0 -> array at Objects+4 (0xbd3b0),
 *                                1 -> array at Objects+0 (0xbd7f4);
 *                                X>=2 takes no store but shares the reader
 *                                (0xbd76c; NEVER occurs in the corpus:
 *                                X is only ever 0 or 1, 296 sections)
 *              s8(Y) x entry    ; entry = 4 x s16(R) 0xbd480..4d8
 *                                + s8 extra 0xbd4f0 iff v0 < 0
 *                                (0xbd4e0 `cmp sl,#0`, sl = v0<<16)
 *            u8 C1              ; 0xbd5e4 -> map byte +0, array Objects+8
 *            s8(C1) x entry     ; entry = 3 x s16(R) 0xbd6d0..724
 *                                + s8 extra 0xbd74c iff v1 < 0
 *                                (0xbd740 `tst fp,#0x8000`, fp = u16(v1)
 *                                set 0xbd700 — NOT v2; misreading this as
 *                                v2 drifts every multi-entry file)
 *            u8 C2              ; 0xbd80c -> map byte +1, array Objects+0xc
 *            s8(C2) x 3 x s16   ; 0xbd8a0..8ec, fixed 6 B, no conditional
 *            u8 C3              ; 0xbd984 -> map byte +4, array Objects+0x10
 *            s8(C3) x 3 x s16   ; 0xbda1c.., fixed 6 B, no conditional
 *            ; exact EOF
 * ```
 *
 * Proven shape (not just EOF): detail tables are KEYED by the id lists —
 * every Objects+8 entry v0 is in the Objects+0x14 id set (172/172 files),
 * every Objects+0xc entry v0 is in the Objects+0x18 set (172/172), every
 * Objects+0x10 entry v0 is in the image-id set with equal lengths
 * (172/172). Which table is doors vs zones vs objects is UNKNOWN (no
 * consumer is wired in this pack; no field's domain matches the scene
 * 0..171 or map-file 0..163 id spaces, so none is shaped like a
 * scene-link/portal table).
 *
 * Pack-scoped sibling of `./scenario.js`; pure decode, no DOM, no images.
 */
import { backgroundAssetName } from './scenario.js';

/** A-band asset id range (map files referenced by scene header byte 3). */
export const MAP_FILE_LO_ROP4 = 0;
export const MAP_FILE_HI_ROP4 = 171;
/** Scene-background image base: asset `0x1E4 + s8` (`Map::LoadMapImage 0xaac30`). */
export const SCENE_BG_BASE_ROP4 = 0x1e4;
/** Scene image-table base: asset `0x5C9 + id` (phase-2 `UM_LoadRes 0xbd260`). */
export const MAP_IMAGE_TABLE_BASE_ROP4 = 0x5c9;

/** @param {any} bytes @param {any} offset @param {any} name */
function s16le(bytes, offset, name) {
  if (offset + 2 > bytes.length) {
    throw new RangeError(`rop4 scene: ${name} reads past EOF at ${offset} (len ${bytes.length})`);
  }
  const word = bytes[offset] | (bytes[offset + 1] << 8);
  return word >= 0x8000 ? word - 0x10000 : word;
}

/** @param {any} bytes @param {any} offset @param {any} name */
function s8at(bytes, offset, name) {
  if (offset + 1 > bytes.length) {
    throw new RangeError(`rop4 scene: ${name} reads past EOF at ${offset} (len ${bytes.length})`);
  }
  const v = bytes[offset];
  return v >= 0x80 ? v - 0x100 : v;
}

/** @param {any} bytes @param {any} offset @param {any} name */
function u8at(bytes, offset, name) {
  if (offset + 1 > bytes.length) {
    throw new RangeError(`rop4 scene: ${name} reads past EOF at ${offset} (len ${bytes.length})`);
  }
  return bytes[offset];
}

/**
 * Decode one A-band map file (`df<0..171>_0`) per `Objects::LoadObject 0xbcf78`.
 * Returns a frozen record; `exactEof` is always true (residue throws).
 */
/** @param {any} bytes @param {{name?: any}} arg1 */
export function decodeRoP4MapFile(bytes, { name = 'mapfile' } = {}) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError(`rop4 scene: ${name} needs Uint8Array`);
  let cur = 0;
  const readS16List = /** @param {any} count @param {any} what */ (count, what) => {
    const out = [];
    for (let i = 0; i < count; i += 1) {
      out.push(s16le(bytes, cur, `${name} ${what}[${i}]`));
      cur += 2;
    }
    return out;
  };
  const n0 = s16le(bytes, cur, `${name} n0 @0xbcf94`); cur += 2;
  const ids0 = readS16List(n0 > 0 ? n0 : 0, 'ids0 @0xbd020');
  const n1 = s16le(bytes, cur, `${name} n1 @0xbd0a0`); cur += 2;
  const ids1 = readS16List(n1 > 0 ? n1 : 0, 'ids1 @0xbd118');
  const n2 = s16le(bytes, cur, `${name} n2 @0xbd198`); cur += 2;
  const imgIds = readS16List(n2 > 0 ? n2 : 0, 'imgIds @0xbd248');
  const nSec = s8at(bytes, cur, `${name} nSec @0xbd304`); cur += 1;
  const sections = [];
  for (let s = 0; s < nSec; s += 1) {
    const x = u8at(bytes, cur, `${name} section[${s}].X @0xbd328`);
    const y = u8at(bytes, cur + 1, `${name} section[${s}].Y @0xbd338`);
    cur += 2;
    const count = y >= 0x80 ? y - 0x100 : y;
    const entries = [];
    for (let e = 0; e < (count > 0 ? count : 0); e += 1) {
      const f = [
        s16le(bytes, cur, `${name} section[${s}][${e}].v0 @0xbd488`),
        s16le(bytes, cur + 2, `${name} section[${s}][${e}].v1 @0xbd4a0`),
        s16le(bytes, cur + 4, `${name} section[${s}][${e}].v2 @0xbd4bc`),
        s16le(bytes, cur + 6, `${name} section[${s}][${e}].v3 @0xbd4d8`),
      ];
      cur += 8;
      let extra = null;
      if (f[0] < 0) {
        extra = s8at(bytes, cur, `${name} section[${s}][${e}].extra @0xbd4f0`);
        cur += 1;
      }
      entries.push(Object.freeze({ f: Object.freeze(f), extra }));
    }
    sections.push(Object.freeze({ x, y, count, entries: Object.freeze(entries) }));
  }
  const c1 = u8at(bytes, cur, `${name} C1 @0xbd5e4`); cur += 1;
  const keyedA = [];
  for (let e = 0, n = c1 >= 0x80 ? c1 - 0x100 : c1; e < (n > 0 ? n : 0); e += 1) {
    const f = [
      s16le(bytes, cur, `${name} keyedA[${e}].v0 @0xbd6d0`),
      s16le(bytes, cur + 2, `${name} keyedA[${e}].v1 @0xbd6f0`),
      s16le(bytes, cur + 4, `${name} keyedA[${e}].v2 @0xbd724`),
    ];
    cur += 6;
    let extra = null;
    if (f[1] < 0) {
      extra = s8at(bytes, cur, `${name} keyedA[${e}].extra @0xbd74c`);
      cur += 1;
    }
    keyedA.push(Object.freeze({ f: Object.freeze(f), extra }));
  }
  const readTripleList = /** @param {any} count @param {any} what @param {any} base */ (count, what, base) => {
    const out = [];
    for (let e = 0; e < count; e += 1) {
      out.push(Object.freeze([
        s16le(bytes, cur, `${name} ${what}[${e}].v0 @${base}`),
        s16le(bytes, cur + 2, `${name} ${what}[${e}].v1`),
        s16le(bytes, cur + 4, `${name} ${what}[${e}].v2`),
      ]));
      cur += 6;
    }
    return out;
  };
  const c2 = u8at(bytes, cur, `${name} C2 @0xbd80c`); cur += 1;
  const keyedB = readTripleList(c2 >= 0x80 ? 0 : c2, 'keyedB', '0xbd8a0');
  const c3 = u8at(bytes, cur, `${name} C3 @0xbd984`); cur += 1;
  const keyedC = readTripleList(c3 >= 0x80 ? 0 : c3, 'keyedC', '0xbda1c');
  if (cur !== bytes.length) {
    throw new RangeError(`rop4 scene: ${name} residue ${bytes.length - cur} (consumed ${cur} != len ${bytes.length})`);
  }
  return Object.freeze({
    n0, ids0: Object.freeze(ids0),
    n1, ids1: Object.freeze(ids1),
    n2, imgIds: Object.freeze(imgIds),
    nSec, sections: Object.freeze(sections),
    c1, keyedA: Object.freeze(keyedA),
    c2, keyedB: Object.freeze(keyedB),
    c3, keyedC: Object.freeze(keyedC),
    byteLength: bytes.length,
    exactEof: true,
  });
}

/**
 * Decode a scene asset's 4-byte map record (offset 3) per
 * `Map::LoadSceneInfo 0xab44c`:
 * - byte 3 -> `map+0xa` A-band map file id (`ldrb [r1,#3] 0xab458`)
 * - byte 4 -> BGM track id, `0xff` = StopSound (`ldrb [r1,#4] 0xab468`,
 *   `cmp #0xff 0xab474`, stop `0xab4a0`)
 * - byte 5 -> s16 entry parameter (`ldrsb [r1,#5] 0xab488` ->
 *   `strh [global+#4] 0xab48c`); semantics UNKNOWN (see test)
 * - byte 6 -> s8 background id -> asset `0x1E4+s8`
 *   (`ldrsb->ldrb [r1,#6] 0xab490` -> `map+0xb`,
 *   `LoadMapImage 0xaac30` via `ldrsb [r8,#0xb] 0xab548`)
 */
/** @param {any} bytes @param {{name?: any}} arg1 */
export function decodeRoP4MapRecord(bytes, { name = 'map-record' } = {}) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 4) {
    throw new TypeError(`rop4 scene: ${name} needs 4 bytes`);
  }
  const mapFile = bytes[0];
  const bgm = bytes[1];
  const entry = bytes[2] >= 0x80 ? bytes[2] - 0x100 : bytes[2];
  const bgRaw = bytes[3];
  const bg = bgRaw >= 0x80 ? bgRaw - 0x100 : bgRaw;
  return Object.freeze({ mapFile, bgm, entry, bg });
}

/** Background asset for a decoded map record (`0x1E4 + s8 bg`). */
/** @param {any} record */
export function sceneBackgroundAsset(record) {
  return backgroundAssetName(record.bg);
}

