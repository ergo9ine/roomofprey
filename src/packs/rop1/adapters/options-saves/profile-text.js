// @ts-check
/**
 * Title/room text and stored profile helpers.
 *
 * Split from `src/packs/rop1/adapters/options-saves.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  minimapAddress,
} from '../../../../platform/classic/minimap.js';
import {
  applyEndingUnlock,
  createProfile as createStoredProfile,
  loadProfile,
} from '../../../../storage/profile.js';
import {
  hostState,
  storageOf,
  packIdOf,
} from './shared.js';

// ===== Title text, profile and playtime (app.js L10801-11311) =====

/**
 * Map save title (`floor name`, or `name` for the room banner).
 * @param {any} c
 * @param {any} mapId
 * @param {{ roomBanner?: boolean }} [options]
 * @returns {string | null}
 */
export function mapTitleText(c, mapId, { roomBanner = false } = {}) {
  const maps = hostState(c)?.assets?.maps;
  const map = mapId === null || mapId === undefined ? null : maps?.get?.(mapId);
  if (!map) return null;
  // Map_drawMapTitle(1, x, y, 0) selects name (+0x10), not save-title
  // floor+name. The floor is the separately loaded p/RMFL image.
  return roomBanner ? map.name : `${map.floor} ${map.name}`;
}

/**
 * Native room floor for the title banner badge (getFloor 0x3b9c4 over
 * FLOOR_IDX 0x6e460 = [34,29,24,15,7,0]; loadRoomFloor 0x5bccc loads
 * p/RMFL<floor>). Maps 0..33 use the minimap ranges; getFloor yields 0 for
 * 34..99, so RMFL0. Maps >99 load nothing and keep the previous badge.
 * @param {any} mapId
 * @returns {number | null}
 */
export function roomFloorForMap(mapId) {
  if (!Number.isInteger(mapId) || mapId < 0 || mapId > 99) return null;
  const address = minimapAddress(mapId);
  if (address !== null) return address.floor;
  return 0;
}

/**
 * Current profile, loading (and migrating) on demand.
 * @param {any} c
 * @returns {any}
 */
export function currentProfile(c) {
  const sessionState = c.state.session;
  if (!sessionState.profile) {
    try {
      sessionState.profile = loadProfile(storageOf(c));
    } catch (error) {
      if (packIdOf(c) !== 1) throw error;
      // Accessing window.localStorage itself can fail before a read starts.
      sessionState.profile = createStoredProfile();
    }
    migrateLegacyEndings(c);
  }
  return sessionState.profile;
}

/**
 * One-time migration from the previous batch's plain ending list.
 * @param {any} c
 * @returns {void}
 */
export function migrateLegacyEndings(c) {
  const sessionState = c.state.session;
  try {
    const storage = storageOf(c);
    const raw = storage?.getItem?.('roomofprey.endings');
    if (!raw) return;
    const list = JSON.parse(raw);
    let changed = false;
    for (const id of Array.isArray(list) ? list : []) {
      if (migrateLegacyEndingId(storage, id)) changed = true;
    }
    sessionState.profile = loadProfile(storage);
    storage.removeItem('roomofprey.endings');
    void changed;
  } catch {
    /* expected: storage failures must never break the game loop */
  }
}

/**
 * @param {any} storage
 * @param {any} id
 * @returns {boolean}
 */
function migrateLegacyEndingId(storage, id) {
  if (!Number.isInteger(id) || id < 0 || id >= 18) return false;
  try {
    return applyEndingUnlock(storage, id).unlocked;
  } catch {
    /* expected: out-of-range legacy entries are dropped */
    return false;
  }
}

/**
 * @param {any} c
 * @returns {any | null}
 */
export function currentProfileSafe(c) {
  try {
    return currentProfile(c);
  } catch {
    /* expected: profile reads are best-effort on the save/options seam */
    return null;
  }
}
