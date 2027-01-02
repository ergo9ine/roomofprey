// @ts-check
/**
 * Pack-4 `UtilMgr::UM_Rand(lo, hi)` 0xd286c: the engine's one random source, a 32-bit LCG kept in `_cVar[0]`
 * (UM_RandSeed 0xd284c stores it; GameImpl boots it with `GameImpl::getAppTime()` 0x98c88):
 *   seed = seed * 0x41c64e6d + 0x3039 (mod 2^32);  result = (seed >>> 16) % (hi - lo + 1) + lo
 * (`mla r2, lr, 0x41c64e6d, 0x3039`; `lsr r0, r2, #0x10`; `__aeabi_uidivmod(r0, hi - lo + 1)`; `add r0, r1, lo`).
 * Replayed against the shipped routine under Unicorn by tests/rop4-parity-minigames.test.js (every minigame draws
 * its boards / answers through it).
 */
/** @param {any} seed */
export function createUmRand(seed = 0) {
  let s = seed >>> 0;
  const fn = /** @param {any} lo @param {any} hi */ (lo, hi) => {
    s = (Math.imul(s, 0x41c64e6d) + 0x3039) >>> 0;
    const range = (hi - lo + 1) >>> 0;
    return ((s >>> 16) % range) + lo;
  };
  fn.seed = /** @param {any} v */ (v) => { s = v >>> 0; };
  fn.state = () => s;
  return fn;
}

/** The shared generator of a session (seeded with the boot clock like GameImpl). */
export const umRand4 = createUmRand(Date.now() >>> 0);
