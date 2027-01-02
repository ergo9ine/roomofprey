// @ts-check
/** RoP4 character sprite ids (costume pages, CharMenu, profile frames).
 *
 *  Native (`libroomofprey4.arm32`), verified over the whole signed-char argument domain by
 *  tests/rop4-parity-resources.test.js (tools/rop-audit/rop4-resources-cpu.py `chars`):
 *  - `SpriteMgr::SP_GetCharSprIdx 0xc978c`: `c & 0xff > 8 -> -1`, else the sprite DEFINITION id
 *    `0x690+6 = 1686 + c` when the global byte `[G+0x16] == 1` (`ldrsb`/`cmp #1` 0xc97bc..c4),
 *    otherwise `0x690+0xf = 1695 + c` (two sets of nine definitions, df1686..df1703).
 *  - `SpriteMgr::SP_GetCharGbmIdx 0xc97d8`: character `c` (0..8, jump table 0xc97e4) and
 *    variant `v & 0xff <= 3` select the image CONTAINER id from a 9x4 table (36 ids below);
 *    anything else answers -1. Every character definition lists the relative image ids
 *    `[0, 1, 2, 3]` (parseRoP4SpriteDef relImages), so a loaded sprite draws from the four
 *    containers `base + 0..3` of its variant: 117 of the 172 sheets df1704..df1875 are reached
 *    that way (the remainder through the costume equip path, `SP_ChangeCharEquip 0xcaa90`).
 *  The sheets and definitions are served under `public/assets4/rest/` (see
 *  scripts/rop4-stage-rest.mjs, `restPixelAssetUrl`, `restSpriteDefUrl`).
 */

/** 9 characters x 4 variants -> image container resource id (`SP_GetCharGbmIdx`). */
export const ROP4_CHAR_GBM_IDS = Object.freeze([
  Object.freeze([1704, 1705, 1711, 1717]),
  Object.freeze([1724, 1725, 1731, 1737]),
  Object.freeze([1743, 1744, 1750, 1756]),
  Object.freeze([1762, 1763, 1769, 1775]),
  Object.freeze([1781, 1782, 1788, 1794]),
  Object.freeze([1800, 1801, 1807, 1813]),
  Object.freeze([1819, 1820, 1826, 1832]),
  Object.freeze([1838, 1839, 1845, 1851]),
  Object.freeze([1857, 1858, 1864, 1870]),
]);

export const ROP4_CHAR_DEF_BASE_A = 1686; // [G+0x16] == 1
export const ROP4_CHAR_DEF_BASE_B = 1695; // otherwise

/** `SP_GetCharSprIdx(c)`: `c` is a signed char (any integer is masked to a byte first). */
export function rop4CharSpriteDef(/** @type {any} */ c, /** @type {any} */ setA) {
  if ((c & 0xff) > 8) return -1;
  return (setA ? ROP4_CHAR_DEF_BASE_A : ROP4_CHAR_DEF_BASE_B) + (c & 0xff);
}

/** `SP_GetCharGbmIdx(c, v)` for signed-char arguments (the register arrives sign-extended: a
 *  negative `c` is a huge unsigned value and misses the jump table; `v` is masked to a byte). */
export function rop4CharGbmIdx(/** @type {any} */ c, /** @type {any} */ v) {
  if (c < 0 || c > 8) return -1;
  if ((v & 0xff) > 3) return -1;
  return ROP4_CHAR_GBM_IDS[c][v & 0xff];
}
