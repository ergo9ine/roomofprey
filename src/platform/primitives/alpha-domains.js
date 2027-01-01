// @ts-check
/**
 * Pack-neutral alpha-domain validation & conversion guards (`E10` §2.2 `DUP-08`,
 * Phase 2B `DUP-07`).
 *
 * Enforces the two native alpha scales verified across Packs 2 & 3 (`FF-08`):
 * - Percent domain (`*Pct`, integer `0..100`): `DM_FillRectAlphaRGB` family
 *   (`a = trunc((pct & 0xff) * 255 / 100) & 0xff`, unclamped — feeding `0xff`
 *   wraps to `138`, scrambling the colour).
 * - Byte domain (`*255`, integer `0..255`): `GM_DrawEffect` family (opaque fast
 *   path `alpha === 0xff`).
 *
 * Pure, browser-global-free primitive.
 */

export const ALPHA_DOMAINS = Object.freeze({
  pct: Object.freeze({ suffix: 'Pct', max: 100, divisor: 100 }),
  byte: Object.freeze({ suffix: '255', max: 255, divisor: 255 }),
});

/**
 * Validate percent `0..100` and return canvas `0..1` fraction.
 * @param {number} value
 * @param {string} [site]
 * @returns {number}
 */
export function assertAlphaPct(value, site = 'alphaPct') {
  if (!Number.isInteger(value) || value < 0 || value > ALPHA_DOMAINS.pct.max) {
    throw new RangeError(
      `alpha guard: ${site} = ${value} is not an integer PERCENT 0..100 — DM_FillRectAlphaRGB takes percent (x255/100, no clamp: 0xff -> 138, 0x80 -> 70 — scrambled, not dimmed)`,
    );
  }
  return value / ALPHA_DOMAINS.pct.divisor;
}

/**
 * Validate byte `0..255` and return canvas `0..1` fraction.
 * @param {number} value
 * @param {string} [site]
 * @returns {number}
 */
export function assertAlpha255(value, site = 'alpha255') {
  if (!Number.isInteger(value) || value < 0 || value > ALPHA_DOMAINS.byte.max) {
    throw new RangeError(
      `alpha guard: ${site} = ${value} is not an integer BYTE 0..255 — GM_DrawEffect alpha is a byte (opaque fast path 0xff)`,
    );
  }
  return value / ALPHA_DOMAINS.byte.divisor;
}

/**
 * Infer alpha domain from field name suffix (`*Pct` vs `*255`), validate the
 * single present alpha field on `op`, and return its `0..1` fraction.
 * @param {Record<string, any>} op
 * @param {string} [site]
 * @returns {number}
 */
export function alphaFraction(op, site = 'draw op') {
  if (!op || typeof op !== 'object') {
    throw new RangeError(`alpha guard: ${site} must be an object carrying one alpha field`);
  }
  const hits = Object.entries(op).filter(
    ([k, v]) => v !== undefined && v !== null && (k.endsWith('Pct') || k.endsWith('255')),
  );
  if (hits.length === 0) {
    throw new RangeError(
      `alpha guard: ${site} carries no alpha field — percent-domain alphas must be named *Pct (0..100), byte-domain *255 (0..255)`,
    );
  }
  if (hits.length > 1) {
    throw new RangeError(
      `alpha guard: ${site} carries ${hits.length} alpha fields (${hits.map(([k]) => k).join(', ')}) — exactly one, named by its domain`,
    );
  }
  const [key, value] = hits[0];
  return key.endsWith('Pct')
    ? assertAlphaPct(value, `${site}.${key}`)
    : assertAlpha255(value, `${site}.${key}`);
}

/**
 * Unsigned native `DM_FillRectAlphaRGB` percent -> wrapping byte (`0xff -> 138`).
 * @param {number} pct
 * @returns {number}
 */
export function pctToAlpha255(pct) {
  return Math.trunc(((pct & 0xff) * 255) / 100) & 0xff;
}

/**
 * Signed native `DM_change255Alpha` (`s8(pct) * 255 / 100 & 0xff`).
 * @param {number} pct
 * @returns {number}
 */
export function signedPctToAlpha255(pct) {
  const s = ((pct & 0xff) << 24) >> 24;
  return Math.trunc((s * 255) / 100) & 0xff;
}
