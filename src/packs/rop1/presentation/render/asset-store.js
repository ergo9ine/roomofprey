// @ts-check
/**
 * Thin Pack 1 wrapper over the generic LRU asset store in
 * `src/platform/render565/asset-store.js`.
 *
 * The platform store owns entry/byte budgeting, in-flight deduplication,
 * settled-byte tracking, timeout aborts, and the bounded
 * derived-background cache. This module owns only Pack 1 concerns:
 * `isPack1AssetUrl` origin detection, the `::strict-b143` /
 * `::strict-b142` policy cache-key suffixes, the active PatchPolicy
 * default, and the legacy `Rop1AssetStore: ...` error messages (the
 * platform `renderer: ...` messages are translated here; injected
 * fetch/decode failures propagate unchanged, as before).
 */

import { getActivePatchPolicy } from '../../domain/patches/policy.js';
import { isRop1PatchEnabled } from '../../domain/patches/host-policy.js';
import { isPack1AssetUrl } from '../../../../resources/assets.js';
import {
  AssetStore565,
  MAX_DERIVED_BACKGROUNDS,
  MAX_IMAGE_CACHE_BYTES,
  MAX_IMAGE_CACHE_ENTRIES,
  buildAssetCacheKey,
  image565ByteWeight,
} from '../../../../platform/render565/asset-store.js';

export {
  MAX_DERIVED_BACKGROUNDS,
  MAX_IMAGE_CACHE_BYTES,
  MAX_IMAGE_CACHE_ENTRIES,
  buildAssetCacheKey,
  image565ByteWeight,
};

/**
 * Strict-mode cache suffix: only the disabled Pack 1 policy adds one.
 * @param {{ usePack1: any, format: string, keepTrns: any, restoreBlack: any }} options
 * @returns {string}
 */
function strictPolicySuffix({ usePack1, format, keepTrns, restoreBlack }) {
  if (!usePack1) return '';
  const strictTrns = format === 'png' && !keepTrns;
  const strictBlack = format === 'rgb565-indexed' && !restoreBlack;
  return `${strictTrns ? '::strict-b143' : ''}${strictBlack ? '::strict-b142' : ''}`;
}

/**
 * Pack-origin suffix, added only when the explicit flag differs from the URL.
 * @param {boolean | undefined} usePack1
 * @param {boolean | undefined} defaultPack1
 * @returns {string}
 */
function packSuffixFor(usePack1, defaultPack1) {
  if (usePack1 === defaultPack1) return '';
  return usePack1 ? '::pack1' : '::legacy-pack';
}

/**
 * Pack 1 cache-key suffixes for one load, mirroring the renderer exactly.
 * The ROP1-B142/B143 checks route through the host-policy seam
 * (`isRop1PatchEnabled`), which resolves the effective policy first.
 * @param {string} _url
 * @param {string} format
 * @param {{ defaultPack1?: boolean | undefined, pack1?: boolean | undefined, policy?: any }} options
 * @returns {{ packSuffix: string, policySuffix: string }}
 */
function rop1CacheSuffixes(_url, format, { defaultPack1, pack1: usePack1, policy }) {
  const keepTrns = usePack1 && format === 'png' && isRop1PatchEnabled(policy, 'ROP1-B143');
  const restoreBlack = usePack1 && format === 'rgb565-indexed' && isRop1PatchEnabled(policy, 'ROP1-B142');
  return {
    packSuffix: packSuffixFor(usePack1, defaultPack1),
    policySuffix: strictPolicySuffix({ usePack1, format, keepTrns, restoreBlack }),
  };
}

/**
 * Pack 1 LRU store for decoded `Image565` surfaces plus derived
 * (inverted) backgrounds. `fetchBytes`, `decodePng`, and
 * `deriveInverted` are injected; `resolvePolicy` may supply the active
 * patch policy (falling back to `getActivePatchPolicy()`).
 */
export class Rop1AssetStore extends AssetStore565 {
  /**
   * @param {any} [opts]
   */
  constructor(opts = {}) {
    super({ isPack1AssetUrl, resolveCacheSuffixes: rop1CacheSuffixes, ...opts });
  }

  /**
   * Effective policy: explicit argument, then the injected resolver, then the active policy.
   * @param {any} policy
   * @returns {any}
   */
  resolveEffectivePolicy(policy) {
    if (policy !== null && policy !== undefined) return policy;
    if (typeof this.resolvePolicy === 'function') {
      const resolved = this.resolvePolicy();
      if (resolved !== null && resolved !== undefined) return resolved;
    }
    return getActivePatchPolicy();
  }

  /**
   * Legacy fetch errors: translate the platform non-ok message, pass the rest through.
   * @param {string} url
   * @param {any} cause
   * @param {any} _signal
   * @returns {any}
   */
  createFetchError(url, cause, _signal) {
    if (cause?.name === 'TimeoutError') return cause;
    if (typeof cause?.message === 'string' && cause.message.startsWith('renderer: cannot fetch ')) {
      return new Error(`Rop1AssetStore: cannot fetch ${url}`);
    }
    return cause;
  }

  /**
   * Legacy decode errors propagate unchanged.
   * @param {string} _url
   * @param {any} cause
   * @param {any} _signal
   * @returns {any}
   */
  createDecodeError(_url, cause, _signal) {
    return cause;
  }

  /**
   * Legacy abort errors propagate unchanged.
   * @param {string} url
   * @param {any} cause
   * @returns {any}
   */
  createAbortError(url, cause) {
    if (cause !== undefined) return cause;
    const error = new Error(`Rop1AssetStore: image load aborted: ${url}`);
    error.name = 'AbortError';
    return error;
  }

  /**
   * Legacy timeout error (also used as the abort signal reason).
   * @param {string} url
   * @param {number} timeoutMs
   * @returns {any}
   */
  createTimeoutError(url, timeoutMs) {
    const error = new Error(`Rop1AssetStore: image load timed out after ${timeoutMs} ms: ${url}`);
    error.name = 'TimeoutError';
    return error;
  }
}
