// @ts-check
/** Pack-5 sprite ANIMATION state (`cGameSprite` NextCut) — pure core model.
 *
 * Provenance: guest `.analysis/rop5/native/assets/guest/libmyst.original.arm32`.
 * - animation: `cGameSprite::NextCut 0x192977` (cut u8[8] = duration ticks),
 *   `SetAction 0x1928a5`, `SetCutIdx 0x192909`.
 *
 * Extracted from `render/sprite.js` (Rewrite Wave 2) so the pack's core lane
 * (minigames, qte-engine) can walk sprite animations without importing render.
 */

/**
 * @typedef {object} Rop5Anim
 * @property {number} dataIdx
 * @property {number} cutIdx
 * @property {number} tick
 * @property {number} countA
 * @property {number} prevCut
 * @property {number} prevCount
 * @property {number} prevTick
 * @property {number} endFlag
 * @property {number} fxArmed
 * @property {number} fxLimit
 * @property {number} fxTick
 */

/**
 * @typedef {object} Rop5NextCutResult
 * @property {Rop5Anim} state
 * @property {boolean} advanced
 * @property {boolean} wrapped
 * @property {boolean} ended
 * @property {boolean} [fxCleared]
 */

/**
 * Fresh `cGameSprite` animation state (field map from `NextCut 0x192977`).
 * `fxArmed/fxLimit/fxTick` = +0x1c/+0x40/+0x42 secondary timer (mechanics
 * exact, role unknown — it clears sprite FX on expiry).
 * @param {number} dataIdx
 * @returns {Rop5Anim}
 */
export function freshRoP5Anim(dataIdx) {
  return { dataIdx, cutIdx: 0, tick: 0, countA: 0, prevCut: 0, prevCount: 0, prevTick: 0, endFlag: 0, fxArmed: 0, fxLimit: 0, fxTick: 0 };
}

/**
 * One animation step (`NextCut 0x192977`, pure on (data, state)).
 * Cut advances iff ++tick > duration (u8); cut list wraps with endFlag=1.
 * @param {{cuts: ArrayLike<{duration: number}>, cutCount: number} | null | undefined} data
 * @param {Rop5Anim} st
 * @returns {Rop5NextCutResult} `ended` mirrors the u8 return
 *   (1 = wrapped or data missing, 0 = same cut).
 */
export function describeRoP5NextCut(data, st) {
  if (!data) return { state: st, advanced: false, wrapped: false, ended: true };
  const s = { ...st };
  let fxCleared = false;
  if (s.fxArmed !== 0) { // 0x19298e
    s.fxTick = (s.fxTick + 1) & 0xffff;
    const a = s.fxTick >= 0x8000 ? s.fxTick - 0x10000 : s.fxTick;
    const b = s.fxLimit >= 0x8000 ? s.fxLimit - 0x10000 : s.fxLimit;
    if (a >= b) { s.fxTick = 0; s.fxLimit = 0; fxCleared = true; }
  }
  const cut = data.cuts[s.cutIdx];
  if (!cut) return { state: s, advanced: false, wrapped: false, ended: true, fxCleared };
  s.prevCount = s.countA; // 0x1929c4
  s.countA = (s.countA + 1) & 0xffff;
  s.prevTick = s.tick; // 0x1929ce
  s.tick = (s.tick + 1) & 0xffff;
  const tickS = s.tick >= 0x8000 ? s.tick - 0x10000 : s.tick;
  if (tickS <= cut.duration) { // 0x1929da: stay
    return { state: s, advanced: false, wrapped: false, ended: false, fxCleared };
  }
  s.prevCut = s.cutIdx; // 0x1929de: advance
  s.cutIdx = (s.cutIdx + 1) & 0xffff;
  s.tick = 0;
  if (((s.cutIdx >= 0x8000 ? s.cutIdx - 0x10000 : s.cutIdx)) < data.cutCount) {
    return { state: s, advanced: true, wrapped: false, ended: false, fxCleared };
  }
  s.cutIdx = 0; // 0x1929f2: wrap
  s.countA = 0;
  s.endFlag = 1;
  return { state: s, advanced: true, wrapped: true, ended: true, fxCleared };
}
