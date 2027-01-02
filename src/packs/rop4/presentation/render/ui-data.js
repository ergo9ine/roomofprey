// @ts-check
/**
 * Pack-4 (검은방 4) UI scene data: `df1882_0` (VFS record index 980), the blob
 * `UIData::load 0xcee3c` parses into pages (UI scenes) -> components ->
 * collision frames. `GameImpl::dynamic_ctor 0x98b50` loads it once
 * (`UM_LoadRes(0x75a)` 0x98c98, `UIData::load` 0x98cc4) and every frame builds
 * its scene from it (`BaseFrame::UI_CreateUIScene 0x4a2d0`).
 *
 * Layout, from the loader (words pinned in tests/rop4-parity-ui-data.test.js):
 *   u8 nameLen, name[nameLen] ('panicroom.xml\0'), u8 (skipped), u8 nTexts,
 *   nTexts x { u8 len1, u8 skipped, str1[len1], u8 len2, str2[len2] },
 *   u8 nPages, nPages x page.
 *   page:  u8 nameLen, name[nameLen], u8 flag (-> page+0x14), u8 nComps,
 *          nComps x comp.
 *   comp:  u8 nameLen, name[nameLen], s16 x, s16 y, u8 wp, u8 hp, u8 art
 *          (wire id), u8 act, u8 nFrames, nFrames x { s16 dx, dy, w, h },
 *          u8 nSubs, nSubs x { s16, s16, u8, u8 len, str[len], u8 len, str[len] }.
 * (The `getFromBuffer<short>` leaf 0xcea50 reads the s16s little-endian.)
 *
 * No DOM, no fs: bytes in, frozen structure out.
 */

export const ROP4_UIDATA_RECORD = 'df1882_0';
/** UM_LoadRes id: `mov r0,#0x750 / add r0,r0,#0xa` 0x98c90/0x98c94 = 0x75a = 1882. */
export const ROP4_UIDATA_ID = 1882;

/**
 * @param {any} bytes
 * @returns {any}
 */
function reader(bytes) {
  let p = 0;
  const need = /** @param {any} n @param {any} what @returns {any} */ (n, what) => {
    if (p + n > bytes.length) throw new RangeError(`rop4 uidata: ${what} past EOF at ${p} (+${n}, ${bytes.length} B)`);
  };
  return {
    get pos() { return p; },
    /** @param {any} what @returns {any} */ u8(what = 'u8') { need(1, what); const v = bytes[p]; p += 1; return v; },
    /** @param {any} what @returns {any} */ s16(what = 's16') { need(2, what); const v = bytes[p] | (bytes[p + 1] << 8); p += 2; return (v << 16) >> 16; },
    /** @param {any} n @param {any} what @returns {any} */ str(n, what = 'string') {
      need(n, what);
      let s = '';
      for (let i = 0; i < n; i += 1) { const c = bytes[p + i]; if (c === 0) break; s += String.fromCharCode(c); }
      p += n;
      return s;
    },
    /** @param {any} n @returns {any} */ skip(n) { need(n, 'skip'); p += n; },
  };
}

/** Parse the whole record; throws on any short read; `exactEof` reports whether the walk ended on the last byte. */
/**
* @param {any} bytes
* @returns {any}
*/
export function parseRoP4UiData(bytes) {
  const r = reader(bytes);
  const nameLen = r.u8('name length');
  const name = r.str(nameLen, 'name');
  r.skip(1);
  const nTexts = r.u8('text count');
  const texts = [];
  for (let i = 0; i < nTexts; i += 1) {
    const len1 = r.u8('text len1');
    r.skip(1);
    const a = r.str(len1, 'text key');
    const len2 = r.u8('text len2');
    const b = r.str(len2, 'text value');
    texts.push(Object.freeze([a, b]));
  }
  const nPages = r.u8('page count');
  const pages = [];
  let comps = 0; let frames = 0; let subs = 0;
  for (let pi = 0; pi < nPages; pi += 1) {
    const pLen = r.u8('page name length');
    const pName = r.str(pLen, 'page name');
    const flag = r.u8('page flag');
    const nComps = r.u8('component count');
    const list = [];
    for (let ci = 0; ci < nComps; ci += 1) {
      const cLen = r.u8('comp name length');
      const cName = r.str(cLen, 'comp name');
      const x = r.s16('x');
      const y = r.s16('y');
      const wp = r.u8('wp');
      const hp = r.u8('hp');
      const art = r.u8('art');
      const act = r.u8('act');
      const nFrames = r.u8('frame count');
      const fr = [];
      for (let fi = 0; fi < nFrames; fi += 1) {
        fr.push(Object.freeze({ dx: r.s16(), dy: r.s16(), w: r.s16(), h: r.s16() }));
      }
      const nSubs = r.u8('sub count');
      const sub = [];
      for (let si = 0; si < nSubs; si += 1) {
        const s0 = r.s16(); const s1 = r.s16(); const s2 = r.u8();
        const l1 = r.u8(); const t1 = r.str(l1);
        const l2 = r.u8(); const t2 = r.str(l2);
        sub.push(Object.freeze({ s0, s1, s2, t1, t2 }));
      }
      comps += 1; frames += nFrames; subs += nSubs;
      list.push(Object.freeze({ index: ci, name: cName, x, y, wp, hp, art, act, frames: Object.freeze(fr), subs: Object.freeze(sub) }));
    }
    pages.push(Object.freeze({ index: pi, name: pName, flag, comps: Object.freeze(list) }));
  }
  return Object.freeze({
    name, texts: Object.freeze(texts), pages: Object.freeze(pages),
    counts: Object.freeze({ pages: nPages, comps, frames, subs }),
    consumed: r.pos, exactEof: r.pos === bytes.length,
  });
}

/** Scene (page) lookup by its index (the UI scene number frames create). */
/**
* @param {any} data
* @param {any} sceneIndex
* @returns {any}
*/
export function uiPage(data, sceneIndex) {
  const p = data.pages[sceneIndex];
  if (!p) throw new RangeError(`rop4 uidata: UI scene ${sceneIndex} (of ${data.pages.length}) does not exist`);
  return p;
}
