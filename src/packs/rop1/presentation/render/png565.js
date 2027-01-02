// @ts-check
/**
 * Thin Pack 1 wrapper over the pack-agnostic PNG -> Image565 decoder in
 * `src/platform/render565/png565.js` (browser-safe, zero Node/DOM).
 *
 * The platform decoder owns PNG parsing/inflate/filtering and the
 * RGBA -> RGB565 conversion; this module owns only Pack 1 alpha gating:
 * conversion to frozen `rop1-image565` words preserves tRNS alpha only
 * under Approved ROP1-B143 and restores genuine opaque black only under
 * Approved ROP1-B142 (see `decodePngToImage565`). Export names and error
 * messages (`png565: ...`) match the original Pack 1 decoder exactly.
 */

import { fireRop1Patch, isRop1PatchEnabled, resolveRop1Policy } from '../../domain/patches/host-policy.js';
import { applyInvertCount, validateInvertCount } from '../../../../platform/classic/background.js';
import {
  decodePngBytes,
  decodePngToImage565WithMeta,
  image565FromRgba as platformImage565FromRgba,
  isImage565 as platformIsImage565,
  packRgb565,
} from '../../../../platform/render565/png565.js';

export { decodePngBytes, packRgb565 };

/**
 * @typedef {object} Rop1Image565
 * @property {string} kind
 * @property {number} width
 * @property {number} height
 * @property {Uint16Array} words
 * @property {Uint8Array} alpha
 * @property {string} id
 */

/**
 * Throw the canonical png565 error.
 *
 * @param {string} message
 * @returns {never}
 */
function fail(message) {
  throw new Error(`png565: ${message}`);
}

/**
 * True iff `value` is an Image565 branded for Pack 1
 * (`kind === 'rop1-image565'`; the generic `'image565'` brand accepted by
 * the platform decoder is not a Pack 1 image).
 *
 * @param {unknown} value
 * @returns {boolean}
 */
export function isImage565(value) {
  const candidate = /** @type {any} */ (value);
  return candidate?.kind === 'rop1-image565' && platformIsImage565(candidate);
}

/**
 * Convert RGBA bytes to a frozen Pack 1 Image565 (`kind` is always
 * `'rop1-image565'`). `preserveAlpha` keeps source alpha (0xf81f magenta
 * still transparent); `restoreOpaqueBlack` restores genuine [0,0,0,0]
 * pixels to opaque black; otherwise alpha is 255 except 0xf81f -> 0.
 * `policy`/`url` are accepted for API symmetry with
 * `decodePngToImage565` (conversion flags are explicit) and ignored.
 *
 * @param {number} width
 * @param {number} height
 * @param {Uint8Array | ArrayLike<number>} rgba
 * @param {{ id?: string, preserveAlpha?: boolean, restoreOpaqueBlack?: boolean, policy?: unknown, url?: string }} [opts]
 * @returns {Rop1Image565} frozen Image565
 */
export function image565FromRgba(width, height, rgba, opts = {}) {
  const { id = '', preserveAlpha = false, restoreOpaqueBlack = false } = opts;
  return /** @type {Rop1Image565} */ (platformImage565FromRgba(width, height, rgba, {
    id, preserveAlpha, restoreOpaqueBlack, kind: 'rop1-image565',
  }));
}

/**
 * Fire one ROP1-B142/B143 decode telemetry event through the host-policy
 * seam while keeping this decoder's legacy `{ id, site, detail }`
 * payload: `fireRop1Patch` adds channel/path banks, so the adapter
 * below forwards only the three legacy fields to the real policy.
 *
 * @param {any} policy
 * @param {string} id
 * @param {any} detail
 * @returns {void}
 */
function fireDecodePatch(policy, id, detail) {
  fireRop1Patch({
    isEnabled: (/** @type {any} */ candidate) => policy?.isEnabled?.(candidate),
    patchFired: (/** @type {any} */ event) => policy?.patchFired?.({ id: event.id, site: event.site, detail: event.detail }),
  }, id, 'png565.decodePngToImage565', detail);
}

/**
 * Decode PNG bytes to a frozen Pack 1 Image565, gating alpha behaviour
 * by format and the effective PatchPolicy (`policy` option, else the
 * active policy): `png` preserves tRNS alpha only under ROP1-B143
 * (firing that telemetry once per decode), `rgb565-indexed` always
 * preserves alpha and restores opaque black only under ROP1-B142
 * (firing that telemetry with the restored count when nonzero).
 * Unknown formats throw `png565: unknown format <format>`.
 *
 * @param {Uint8Array | ArrayLike<number>} bytes
 * @param {{ format?: string, url?: string, policy?: unknown, pack1?: boolean }} [opts]
 * @returns {Rop1Image565} frozen Image565
 */
export function decodePngToImage565(bytes, opts = {}) {
  const { format = 'png', url = '', policy = null, pack1 = true } = opts;
  const effectivePolicy = resolveRop1Policy(policy);
  const keepTrns = format === 'png' && Boolean(pack1) && isRop1PatchEnabled(effectivePolicy, 'ROP1-B143');
  const restoreBlack = format === 'rgb565-indexed' && Boolean(pack1) && isRop1PatchEnabled(effectivePolicy, 'ROP1-B142');
  const preserveAlpha = format === 'rgb565-indexed' ? true : keepTrns;
  const { image, restored } = decodePngToImage565WithMeta(bytes, {
    format, url, preserveAlpha, restoreOpaqueBlack: restoreBlack, kind: 'rop1-image565',
  });
  const decoded = /** @type {Rop1Image565} */ (image);
  // Approved ROP1-B143 (S20-02): the APK's _knlGrpCreateImagePNG 0x633b8 discards tRNS (0x63600-0x63628) and internalGrpCopyFrameBuffer 0x5f10c skips only 0xF81F; for Pack 1 (preserveAlpha: true) the port preserves decoded tRNS alpha while still keying 0xF81F magenta transparent.
  if (keepTrns) {
    fireDecodePatch(effectivePolicy, 'ROP1-B143', { url });
  }
  // Approved ROP1-B142 (S20-01): the APK's GM_LoadImageResID 0x40d18 + GM_DrawImageMirrorClip565 0x467dc treat every 0x0000 palette word as transparent; the port keeps only the first 0xF81F magenta key transparent and draws genuine 0x0000 entries opaque black.
  if (restoreBlack && restored > 0) {
    fireDecodePatch(effectivePolicy, 'ROP1-B142', { restored, width: decoded.width, height: decoded.height });
  }
  return decoded;
}

/**
 * Derive a native-inverted copy of an Image565 (alpha copied unchanged).
 * `count === 0` returns the input unchanged.
 *
 * @param {Rop1Image565} img565
 * @param {number} count
 * @returns {Rop1Image565} frozen Image565
 */
export function deriveInvertedImage565(img565, count) {
  validateInvertCount(count);
  if (!isImage565(img565)) fail('deriveInvertedImage565 expects an Image565');
  if (count === 0) return img565;
  const words = new Uint16Array(img565.words.length);
  for (let i = 0; i < words.length; i += 1) {
    words[i] = applyInvertCount(img565.words[i], count);
  }
  return Object.freeze({
    kind: 'rop1-image565',
    width: img565.width,
    height: img565.height,
    words,
    alpha: new Uint8Array(img565.alpha),
    id: `${img565.id}::inv${count}`,
  });
}
