// @ts-check
/**
 * Canonical cross-pack save storage key contract (`E5` §2.3,
 * `PORT_COMPLETION_PLAN` §3.1).
 *
 * Pure, browser-global-free contract module. Preserves byte-exact compatibility
 * with all existing `localStorage` keys across Packs 1–6 and the cloud-save
 * allowlist (`isCloudSaveKey`).
 */

export const CLOUD_CACHE_PREFIX = 'roomofprey.cloud-cache.';

export const PACK_STORAGE_PREFIXES = Object.freeze({
  1: 'roomofprey.',
  2: 'roomofprey2.',
  3: 'roomofprey3.',
  4: 'roomofprey4.',
  5: 'roomofprey5.',
  6: 'roomofprey6.',
});

const CLOUD_SAVE_KEY_RE = /^(?:roomofprey\.(?:profile|rank|endings|save\.(?:quick:0|manual:[0-2]))|roomofprey2\.(?:profile|save\.(?:at|sob))|roomofprey3\.(?:profile|save\.(?:run|o_g))|roomofprey4\.(?:profile|save\.(?:run|slot[0-2]|slotEvent[0-2]|kgame[0-2]|first|cash|costume))|roomofprey5\.(?:sfa|agree|pos|(?:b|dg)\.(?:0|[1-9]\d{0,2}))|roomofprey6\.(?:save|pos|files\.(?:moderncity_state_v1\.dat|roomofprey6\.(?:port|pos)\.json))|rop6\.theater\.dat\.v1)$/;

/**
 * Canonical allowlist of player save keys eligible for persistence/sync across
 * Packs 1–6. Chooser state, debug mirrors, and storage probes stay local.
 * @param {unknown} key
 * @returns {boolean}
 */
export function isCloudSaveKey(key) {
  if (typeof key !== 'string') return false;
  return CLOUD_SAVE_KEY_RE.test(key);
}

/**
 * Scoped local cache key for an account user id and optional namespace.
 * @param {string | number} userId
 * @param {string | null} [namespace]
 * @returns {string}
 */
export function cloudSaveCacheKey(userId, namespace = '') {
  const base = `${CLOUD_CACHE_PREFIX}${encodeURIComponent(String(userId))}`;
  const ns = namespace === undefined || namespace === null ? '' : String(namespace);
  if (!ns) return base;
  if (!/^[a-z0-9-]{1,40}$/.test(ns)) {
    throw new TypeError(`save-keys: invalid cache namespace '${ns}'`);
  }
  return `${base}.scope.${ns}`;
}

/**
 * Identify which pack (1..6) owns a known save key, or `null` if unknown.
 * @param {unknown} key
 * @returns {1 | 2 | 3 | 4 | 5 | 6 | null}
 */
export function packIdForSaveKey(key) {
  if (typeof key !== 'string') return null;
  if (key === 'rop6.theater.dat.v1') return 6;
  for (const id of /** @type {const} */ ([6, 5, 4, 3, 2, 1])) {
    if (key.startsWith(PACK_STORAGE_PREFIXES[id])) return id;
  }
  return null;
}
