// @ts-check
/**
 * Snapshot decoding and catalog helpers for secondary openings.
 *
 * Split from `src/packs/rop1/adapters/menus-secondary.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  groupChildren,
} from '../../../../resources/assets.js';
import {
  getRtcm,
} from '../../../../resources/native-menu-text.js';
import {
  getUiText,
} from '../../../../resources/catalogs.js';
import {
  unlockedCharacters,
} from '../../application/player-actions.js';
import {
  catalogsOf,
  stateOf,
  sessionOf,
  lastSnapOf,
  packIdOf,
  nativeMenuOf,
} from './shared.js';

// ---------------------------------------------------------------------------
// Snapshot and catalog helpers
// ---------------------------------------------------------------------------

/**
 * Decode a packed 2-bit MSB-first VM bank (char/keyword) into per-id
 * states 0..3. Sparse VM banks grow, so missing bytes decode as 0.
 * @param {any} packed
 * @param {number} length
 * @returns {Array<number>}
 */
export function decodePacked2(packed, length) {
  const out = new Array(length).fill(0);
  for (let id = 0; id < length; id += 1) {
    const raw = Array.isArray(packed) ? packed[id >> 2] : undefined;
    const byte = Number.isInteger(raw) ? raw & 0xff : 0;
    out[id] = (byte >>> (6 - 2 * (id & 3))) & 3;
  }
  return out;
}

/**
 * Exact t/RTCM bank for plan labels (never invented).
 * @returns {Array<string>}
 */
export function secondaryRtcm() {
  const out = [];
  for (let i = 0; i < 15; i += 1) out.push(getRtcm(i));
  return out;
}

/**
 * Exact catalog RTGM labels for the QuitMenu rows (RTGM0..3).
 * @param {any} c
 * @returns {Array<string>}
 */
export function quitRowLabels(c) {
  const catalogs = catalogsOf(c);
  if (!catalogs) throw new Error('secondary host: catalogs required');
  return [0, 1, 2, 3].map((id) => getUiText(catalogs, id));
}

/**
 * @param {any} c
 * @returns {any}
 */
export function currentProfileLane(c) {
  const fn = c?.api?.currentProfileSafe;
  if (typeof fn === 'function') return fn();
  return stateOf(c)?.session?.profile ?? null;
}

/**
 * @param {any} c
 * @param {any} values
 * @returns {Array<number>}
 */
export function sanitizeProfileOptions(c, values) {
  const fn = c?.api?.sanitizeOptionValues;
  if (typeof fn === 'function') return fn(values);
  const v = Array.isArray(values) ? [...values] : [];
  while (v.length < 5) v.push(0);
  const clamp = /** @param {any} n @param {any} lo @param {any} hi @returns {any} */ (n, lo, hi) => {
    const k = Number.isInteger(n) ? n : lo;
    return Math.min(hi, Math.max(lo, k));
  };
  return [clamp(v[0], 0, 5), v[1] === 0 ? 0 : 1, v[2] === 0 ? 0 : 1, clamp(v[3], 0, 4), v[4] === 1 ? 1 : 0];
}

/**
 * @param {any} c
 * @param {Array<any>} banks
 * @returns {Array<number>}
 */
export function unionEndings(c, ...banks) {
  const fn = c?.api?.unionEndingBytes;
  if (typeof fn === 'function') return fn(...banks);
  const out = [0, 0, 0];
  for (const bank of banks) {
    if (!Array.isArray(bank)) continue;
    for (let i = 0; i < 3; i += 1) {
      const byte = bank[i];
      if (Number.isInteger(byte)) out[i] = (out[i] | (byte & 0xff)) & 0xff;
    }
  }
  return out;
}

/**
 * @param {any} c
 * @returns {Array<number>}
 */
export function liveVmEndings(c) {
  const fn = c?.api?.liveVmEndingBytes;
  if (typeof fn === 'function') return fn();
  try {
    const session = sessionOf(c);
    if (session) return [...(session.getProfile()?.endings ?? [0, 0, 0])];
  } catch {
    /* expected: a halted session may reject profile reads */
  }
  return [0, 0, 0];
}

/**
 * Frozen in-game source banks for one secondary opening.
 * @param {any} c
 * @returns {any}
 */
export function secondarySourceIngame(c) {
  const session = sessionOf(c);
  const snap = session && !stateOf(c)?.session?.halt ? session.snapshot() : lastSnapOf(c);
  if (!snap || !snap.switches) throw new Error('secondary host: no live snapshot');
  const prof = currentProfileLane(c);
  return {
    charStates: Object.freeze(decodePacked2(snap.switches.char, 25)),
    keywordStates: Object.freeze(decodePacked2(snap.switches.keywords, 80)),
    options: Object.freeze(sanitizeProfileOptions(c, prof?.options)),
    endings: Object.freeze(unionEndings(c, prof?.endings, liveVmEndings(c))),
  };
}

/**
 * Fresh keyword plan context (frozen ids, live states for read marks).
 * @param {any} c
 * @returns {any}
 */
export function keywordPlanContext(c) {
  const session = sessionOf(c);
  const snap = session && !stateOf(c)?.session?.halt ? session.snapshot() : lastSnapOf(c);
  return {
    keywordStates: decodePacked2(snap?.switches?.keywords, 80),
    catalogs: catalogsOf(c),
    packId: packIdOf(c),
  };
}

/**
 * @param {any} c
 * @param {string} name
 * @returns {Array<any>}
 */
export function childItemsOf(c, name) {
  const manifest = stateOf(c)?.assets?.manifest;
  if (!manifest) throw new Error(`native secondary art unavailable: manifest (${name})`);
  return groupChildren(manifest, name).map(/** @param {any} image @returns {any} */ (image) => ({ url: image.src, format: image.format }));
}

/**
 * Number of p/RMPF portrait children (index bound for details).
 * @param {any} c
 * @returns {number}
 */
export function portraitChildCount(c) {
  try {
    return childItemsOf(c, 'p/RMPF').length;
  } catch {
    return 0;
  }
}

/**
 * @param {any} c
 * @param {number} id
 * @param {string} fallback
 * @returns {string}
 */
export function menuUiText(c, id, fallback = '') {
  try {
    const catalogs = catalogsOf(c);
    if (!catalogs) return fallback;
    return getUiText(catalogs, id);
  } catch {
    return fallback;
  }
}

/**
 * @param {any} c
 * @returns {Array<any>}
 */
export function menuRecipients(c) {
  try {
    const session = sessionOf(c);
    const snap = session && !stateOf(c)?.session?.halt ? session.snapshot() : lastSnapOf(c);
    const catalogs = catalogsOf(c);
    if (!snap || !catalogs) return [];
    return unlockedCharacters(snap, catalogs);
  } catch {
    return [];
  }
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function menuTransferDisabled(c) {
  const menu = nativeMenuOf(c);
  const session = sessionOf(c);
  if (session?.gamePack?.id === 1 && menu?.isTransferLatched?.() === true) return true;
  return menuRecipients(c).length === 0;
}
