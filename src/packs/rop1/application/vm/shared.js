// @ts-check
/** Shared Pack 1 VM helpers: signed conversions, id lookup, policies and loader tables. */
import { GameHaltError, normalizeCharacterData } from '../../../../platform/event-vm/vm-core.js';
import { createPatchPolicy } from '../../../../platform/contracts/patch-policy.js';

export {
  GameHaltError,
  normalizeCharacterData,
};

const BY_ID_CACHE = new WeakMap();
export function findById(/** @type {any} */ list, /** @type {any} */ id) {
  if (!Array.isArray(list)) return undefined;
  let cached = BY_ID_CACHE.get(list);
  if (!cached || cached.len !== list.length) {
    const map = new Map();
    for (let i = 0; i < list.length; i += 1) {
      const item = list[i];
      if (item !== undefined && item !== null && !map.has(item.id)) {
        map.set(item.id, item);
      }
    }
    cached = { len: list.length, map };
    BY_ID_CACHE.set(list, cached);
  }
  return cached.map.get(id);
}

export const toSigned8 = (/** @type {any} */ v) => (v > 127 ? v - 256 : v);
export const toSigned16 = (/** @type {any} */ lo, /** @type {any} */ hi) => {
  const u = (lo & 0xff) | ((hi & 0xff) << 8);
  return u > 32767 ? u - 65536 : u;
};

export function bytesToHex(/** @type {any} */ bytes) {
  let hex = '';
  for (const byte of bytes) hex += byte.toString(16).padStart(2, '0');
  return hex;
}

/** Packed ids held by Approved ROP1-B30 until a pack-1 slot is free. */
export function copyPendingAcquisitions(/** @type {any} */ value, /** @type {any} */ label) {
  if (value == null) return [];
  if (!Array.isArray(value)) throw new TypeError(`${label}: pendingAcquisitions must be an array`);
  const out = [];
  for (const packed of value) {
    if (!Number.isInteger(packed) || packed < 0 || packed > 199) {
      throw new RangeError(`${label}: pending acquisition ${packed} outside 0..199`);
    }
    out.push(packed);
  }
  return out;
}

export function resolveSessionPatchPolicy(/** @type {any} */ { patchMode, policy, onPatchFired } = {}) {
  if (policy !== undefined && policy !== null) return policy;
  if (patchMode !== undefined || onPatchFired !== undefined) {
    return createPatchPolicy({
      mode: patchMode ?? 'patched',
      onPatchFired: onPatchFired ?? null,
    });
  }
  return null;
}

export function normalizeCursorSpriteDefs(/** @type {any} */ spritesInput) {
  if (spritesInput instanceof Map) return spritesInput;
  const list = Array.isArray(spritesInput) ? spritesInput : spritesInput.sprites;
  return new Map(list.map((/** @type {any} */ record) => [record.name, record]));
}

export const SESSION_CORES = new WeakMap();
export const SESSION_POLICIES = new WeakMap();

export const OP31_MAP4_SITES = new Set(['23:21:117:142', '24:17:117:142', '31:0:117:149', '31:40:117:142', '31:74:117:149']);

export const LOADER_ROUTE_KINDS = new Set(['fresh', 'nextcycle']);
export const LOADER_MENU_KINDS = new Set(['credits', 'gameoverMenu', 'creditsMenu']);
export const LOADER_TARGET_KINDS = new Set(['checkpoint', 'map', 'miniExit', 'gameoverRetry']);

/** @param {any} packId @param {any} data @returns {any} */
export function isDeserializeMaplessLoaderOk(packId, data) {
  if (packId !== 1 || data.mapId !== null || data.wait !== 'loader') return false;
  const loader = data.pendingLoader;
  if (loader == null) return false;
  return loader.kind === 6
    || (loader.kind === 10 && loader.reason === 'gameover-credits' && loader.gameOverId === 2)
    || (loader.kind === 5 && loader.reason === 'credits-menu' && loader.gameOverId === 2);
}

export const OP33_SPRITE_HIDE_SITES = new Set([
  '4:0:0:5', '4:3:0:4', '4:3:4:1', '4:4:0:4', '4:4:4:1', '4:17:18:4', '14:0:0:0', '14:11:22:0',
]);

export /** @type {any} */ const SHARED_OBJECT_RESOLVERS = [
  undefined,
  (/** @type {any} */ s, /** @type {any} */ map, /** @type {any} */ index) => map?.objects?.top?.[index],
  (/** @type {any} */ s, /** @type {any} */ map, /** @type {any} */ index) => map?.objects?.bottom?.[index],
  (/** @type {any} */ s, /** @type {any} */ map, /** @type {any} */ index) => map?.objects?.default?.[index],
  (/** @type {any} */ s, /** @type {any} */ map, /** @type {any} */ index) => s.game.doors?.[index] ?? map?.doors?.[index],
  (/** @type {any} */ s, /** @type {any} */ map, /** @type {any} */ index) => map?.sprites?.[index],
  (/** @type {any} */ s, /** @type {any} */ map, /** @type {any} */ index) => s.game.zones?.[index] ?? map?.zones?.[index],
];
