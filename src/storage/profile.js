/**
 * Independent persistent profile: storage adapter over the real core
 * profile (`src/platform/classic/profile.js`, the single source of truth for ending
 * bits/options). This module owns ONLY browser persistence: the
 * localStorage envelope, first-load defaults, legacy migration, and the
 * immediate-persist unlock helper. All bit logic (LSB-first 24-bit
 * bank, unlock-once, merge-without-relock, new-cycle gating) delegates
 * to the core module — never a parallel implementation.
 *
 * Native contract (progress-save-native-contract.md): profile (`ot`)
 * survives fresh games and older run loads; opcode-54 unlocks persist
 * immediately via the core `profileSave` effect + `exportProfile()`.
 */

import { getActivePatchPolicy } from '../platform/contracts/patch-policy.js';
import {
  DEFAULT_OPTIONS as CORE_DEFAULTS,
  ENDING_BANK_BYTES as CORE_BANK_BYTES,
  ENDING_MAX_ID,
  MAX_RANK_SECONDS,
  PACK1_NATIVE_MAX_RANK_SECONDS,
  canStartNewCycle,
  createProfile as coreCreateProfile,
  createRankData,
  exportProfile as coreExportProfile,
  exportRank,
  formatClearTime,
  getSwitchEnd,
  importProfile as coreImportProfile,
  importRank,
  mergeProfileEndings,
  setSwitchEndOn,
  sortRank,
} from '../platform/classic/profile.js';

export {
  canStartNewCycle,
  createRankData,
  formatClearTime,
  getSwitchEnd as isEndingSet,
  MAX_RANK_SECONDS,
  mergeProfileEndings,
  PACK1_NATIVE_MAX_RANK_SECONDS,
  sortRank,
};

export const PROFILE_FORMAT = 'roomofprey-profile-v1';
export const PROFILE_VERSION = 1;
export const PROFILE_KEY = 'roomofprey.profile';

export const RANK_KEY = 'roomofprey.rank';
export const RANK_FORMAT = 'roomofprey-rank-v1';
export const RANK_VERSION = 1;

// Pack1's _cRankData belongs to the running process, independently of rf
// and of the browser's current Storage handle.
const nativeRanks = new WeakMap();

/** Native first-setting defaults (missing-options-file path). */
export const DEFAULT_OPTIONS = Object.freeze([...CORE_DEFAULTS]);

/**
 * Content ending IDs: the actual catalog rows (i/RDI1, 18 entries).
 * UI enumeration and counts stay on these. The native storage bank is
 * 24 bits (core ENDING_MAX_ID 23); reserved bits 18..23 are preserved
 * in storage but never rendered as content.
 */
export const ENDING_IDS = Object.freeze(
  Array.from({ length: 18 }, (_, id) => id),
);

/** Ending 1 gates the unlocked new-cycle start. */
export const NEW_CYCLE_ENDING = 1;

export const ENDING_BANK_BYTES = CORE_BANK_BYTES;

/** Fresh profile: default options, cleared ending bank (accepts optional data/layout). */
export function createProfile(data = {}, layout = null) {
  return toStored(coreCreateProfile(data, layout));
}

/** Wrap a live core profile in the storage envelope shape. */
function toStored(profile) {
  const exported = coreExportProfile(profile);
  return {
    format: PROFILE_FORMAT,
    version: PROFILE_VERSION,
    options: [...exported.options],
    endings: [...exported.endings],
    didAgreeSmsCnt: exported.didAgreeSmsCnt ?? 0,
  };
}

/** Unwrap a stored envelope (or live core export) to a live core profile. */
function fromStored(data) {
  if (data === null || typeof data !== 'object') throw new TypeError('profile: not a profile object');
  if (data.format === undefined) return coreImportProfile(data);
  if (data.format !== PROFILE_FORMAT) throw new Error(`profile: bad format ${String(data.format)}`);
  if (data.version !== PROFILE_VERSION) throw new Error(`profile: incompatible version ${String(data.version)}`);
  return coreImportProfile({
    version: 1,
    options: data.options,
    endings: data.endings,
    didAgreeSmsCnt: data.didAgreeSmsCnt ?? 0,
  });
}

/** Native LSB-first packing: byteIndex = id >> 3, mask = 1 << (id & 7). */
export function isEndingUnlocked(profile, endingId) {
  const live = profile?.format === PROFILE_FORMAT ? fromStored(profile) : profile;
  return getSwitchEnd(live, endingId) === 1;
}

/**
 * Unlock one ending bit. Returns true only when newly set (the caller
 * persists immediately in exactly that case, mirroring native
 * `setSwitchEndOn` + `OptionMenu_SaveFile`). Accepts a stored envelope
 * (mutated in place) or a live core profile.
 */
export function unlockEnding(profile, endingId) {
  if (profile?.format === PROFILE_FORMAT) {
    const live = fromStored(profile);
    const added = setSwitchEndOn(live, endingId);
    if (added) profile.endings = [...live.endings];
    return added;
  }
  return setSwitchEndOn(profile, endingId);
}

/** All unlocked ending IDs in ascending order. */
export function unlockedEndingIds(profile) {
  const live = profile?.format === PROFILE_FORMAT ? fromStored(profile) : profile;
  return ENDING_IDS.filter((id) => getSwitchEnd(live, id) === 1);
}

/** Validate + normalize stored data (unknown fields dropped). */
export function normalizeProfile(data) {
  return toStored(fromStored(data));
}

/** Merge: union ending bits and keep current options (never relock). */
export function mergeProfile(base, incoming) {
  const left = fromStored(base);
  const right = fromStored(incoming);
  mergeProfileEndings(left, right);
  const merged = coreExportProfile(left);
  return {
    format: PROFILE_FORMAT,
    version: PROFILE_VERSION,
    options: [...merged.options],
    endings: [...merged.endings],
    didAgreeSmsCnt: Math.max(left.didAgreeSmsCnt ?? 0, right.didAgreeSmsCnt ?? 0),
  };
}

function requireStorage(storage) {
  if (!storage || typeof storage.getItem !== 'function'
    || typeof storage.setItem !== 'function' || typeof storage.removeItem !== 'function') {
    throw new TypeError('profile: injected storage with getItem/setItem/removeItem required');
  }
  return storage;
}

/**
 * Load the stored profile, or fresh defaults when absent.
 * Native OptionMenu_ReadFile 0x5b3f0: on read failure (blt 0x5b490),
 * calls OptionMenu_FirstSetting 0x5b370 which resets options to defaults,
 * zeroes _switchEnd and _iDidAgreeSmsCnt, and immediately saves to disk via
 * OptionMenu_SaveFile 0x5b0bc.
 */
export function loadProfile(storage) {
  requireStorage(storage);
  try {
    const raw = storage.getItem(PROFILE_KEY);
    if (raw === null || raw === undefined) return createProfile();
    return normalizeProfile(JSON.parse(raw));
  } catch {
    const clean = createProfile();
    try { storeProfile(storage, clean); } catch { /* FirstSetting ignores failed persistence. */ }
    return clean;
  }
}

/** Persist the profile immediately (ending unlocks never wait for run saves). */
export function storeProfile(storage, profile) {
  requireStorage(storage);
  const clean = normalizeProfile(profile);
  storage.setItem(PROFILE_KEY, JSON.stringify(clean));
  return clean;
}

/**
 * Apply an opcode-54 unlock effect to profile storage immediately.
 * Returns { unlocked: boolean } (`unlocked` true only for a newly set
 * bit). Throws on out-of-range IDs instead of writing blindly.
 */
export function applyEndingUnlock(storage, endingId) {
  if (!Number.isInteger(endingId) || endingId < 0 || endingId > ENDING_MAX_ID) {
    throw new RangeError(`profile: ending id 0..${ENDING_MAX_ID} required, got ${String(endingId)}`);
  }
  const profile = loadProfile(storage);
  const unlocked = unlockEnding(profile, endingId);
  if (unlocked) storeProfile(storage, profile);
  return { unlocked, profile };
}

/**
 * Load ranking data from storage (native rf file, 32 bytes).
 * Self-heals to default empty ranking if corrupt.
 * Pack1 accepts a lazy Storage resolver and an independent process owner.
 */
export function loadRank(storage, {
  retainNativeRank = false,
  reload = false,
  nativeRankOwner = storage,
  persistRepair = true,
} = {}) {
  if (retainNativeRank) {
    if (!reload && nativeRanks.has(nativeRankOwner)) return nativeRanks.get(nativeRankOwner);
    let rank;
    try { rank = loadRank(typeof storage === 'function' ? storage() : storage, { persistRepair }); }
    catch { rank = createRankData(); } // A denied Storage property is also a failed native read.
    nativeRanks.set(nativeRankOwner, rank);
    return rank;
  }
  requireStorage(storage);
  let raw;
  try { raw = storage.getItem(RANK_KEY); }
  catch { return createRankData(); } // Network_ReadMyRank 0x57374: failed reads are empty ranks.
  if (raw === null || raw === undefined) return createRankData();
  try {
    const parsed = JSON.parse(raw);
    if (parsed === null || typeof parsed !== 'object') throw new TypeError('corrupt rank');
    if (parsed.format !== RANK_FORMAT || parsed.version !== RANK_VERSION) throw new Error('incompatible rank');
    return importRank(parsed);
  } catch {
    const fresh = createRankData();
    // Network_ReadMyRank 0x572ec..0x57394 never writes rf; happy-end callers
    // suppress repair persistence so no write runs before PlaytimePause (0x573e8).
    if (persistRepair) {
      try { storeRank(storage, fresh); } catch { /* A failed repair must not block the local menu. */ }
    }
    return fresh;
  }
}

/** Persist ranking data to storage (mirroring Network_WriteMyRank 0x57238). */
export function storeRank(storage, rankData) {
  requireStorage(storage);
  const exported = exportRank(rankData);
  const envelope = {
    format: RANK_FORMAT,
    version: RANK_VERSION,
    isRankFileExist: exported.isRankFileExist,
    records: [...exported.records],
  };
  storage.setItem(RANK_KEY, JSON.stringify(envelope));
  return envelope;
}

/**
 * Signed low-32 view of the native accumulated playtime word.
 * Network_AfterHappyEnd 0x57400 narrows the millisecond accumulator and
 * Network_TimeToC 0x56c98 later prints the signed digits.
 */
function signedLow32(value) {
  return Number.isFinite(value) ? (value | 0) : 0;
}

/**
 * Approved ROP1-B52 (S15-11): The APK ranks signed low32 milliseconds; the
 * port keeps nonnegative safe elapsed time. Strict-original restores the
 * native signed narrowing (and integer truncation) before seconds.
 */
function rankSecondsForPolicy(playtimeMs, nativeRankSlots, policy) {
  const value = Number.isFinite(playtimeMs) ? playtimeMs : 0;
  const nativeSeconds = Math.trunc(signedLow32(value) / 1000);
  if (!policy.isEnabled('ROP1-B52')) return nativeSeconds;
  const patchedSeconds = nativeRankSlots
    ? Math.floor(Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Number.isFinite(playtimeMs) ? playtimeMs : 0)) / 1000)
    : Math.floor(Math.max(0, playtimeMs) / 1000);
  if (patchedSeconds !== nativeSeconds) {
    policy.patchFired({
      id: 'ROP1-B52',
      site: 'storage.profile.recordHappyEndClear.rankSeconds',
      detail: { playtimeMs: value, nativeSeconds, patchedSeconds },
    });
  }
  return patchedSeconds;
}

/** Resolve the storage surface once; null means the native -1 (no handle) arm. */
function rankStorageSurface(storage) {
  try {
    const target = typeof storage === 'function' ? storage() : storage;
    if (!target || typeof target.getItem !== 'function'
      || typeof target.setItem !== 'function' || typeof target.removeItem !== 'function') {
      return null;
    }
    return target;
  } catch {
    return null;
  }
}

/**
 * Strict-original native write arm (ROP1-B57): Network_WriteMyRank
 * 0x57298..0x572ac marks rf present for every MX_sdSaveData result except
 * -1; the -1106 open/header failure (0x2c37c..0x2c398) still presents the
 * file. A missing browser storage handle is the -1 arm (previous flag kept).
 */
function settleNativeRankWrite(storage, updated, nativeRankOwner) {
  const target = rankStorageSurface(storage);
  if (target === null) return nativeRanks.get(nativeRankOwner) ?? updated;
  try {
    storeRank(target, updated);
  } catch {
    // expected: MX_sdSaveData open/header failure (-1106) still presents rf.
  }
  nativeRanks.set(nativeRankOwner, updated);
  return updated;
}

/**
 * Approved ROP1-B57 (S15-V03): port write arm. Every storage failure throws
 * and leaves the previous rf-existence flag untouched; only a successful
 * storeRank publishes presence.
 */
function commitPatchedRankWrite(storage, updated, { readFailure, nativeRankSlots, nativeRankOwner, policy }) {
  const fail = (error) => {
    if (nativeRankSlots) {
      policy.patchFired({
        id: 'ROP1-B57',
        site: 'storage.profile.recordHappyEndClear.writeFailure',
        detail: { nativeCode: -1106, readFailure: error === readFailure },
      });
    }
    throw error;
  };
  if (readFailure) fail(readFailure);
  try {
    storeRank(storage, updated);
  } catch (error) {
    fail(error);
  }
  if (nativeRankSlots) nativeRanks.set(nativeRankOwner, updated);
  return updated;
}

/** Write the rank file under the active PatchPolicy (B57) arm. */
function commitRankWrite(storage, updated, { readFailure, nativeRankSlots, nativeRankOwner, policy }) {
  if (!nativeRankSlots || policy.isEnabled('ROP1-B57')) {
    return commitPatchedRankWrite(storage, updated, { readFailure, nativeRankSlots, nativeRankOwner, policy });
  }
  return settleNativeRankWrite(storage, updated, nativeRankOwner);
}

/**
 * Native Network_AfterHappyEnd 0x573d8:
 * Reads local rankings first (0x573dc -> Network_ReadMyRank 0x572c8), banks/pauses
 * playtime next (0x573e8 -> GameFrame_PlaytimePause 0x3d6d8), then sorts into the
 * rank table (0x57418) and writes the rank file (0x57420 / 0x57238).
 * Pack1 uses the approved nonnegative elapsed time rather than the signed low word.
 */
export function recordHappyEndClear(storage, playtimeMs, {
  maxRankSeconds = MAX_RANK_SECONDS,
  nativeRankSlots = false,
  nativeRankOwner = storage,
  samplePlaytimeMs = null,
  patchPolicy = null,
  policy = null,
} = {}) {
  const effectivePolicy = patchPolicy ?? policy ?? getActivePatchPolicy();
  let current, readFailure;
  if (nativeRankSlots) {
    try {
      storage = typeof storage === 'function' ? storage() : storage;
      current = loadRank(storage, { persistRepair: false });
    } catch (error) {
      current = createRankData();
      readFailure = error;
    }
  } else {
    current = loadRank(storage, { persistRepair: false });
  }
  if (typeof samplePlaytimeMs === 'function') {
    playtimeMs = samplePlaytimeMs();
  }
  // Approved ROP1-B52 (S15-11): The APK ranks signed low32 milliseconds; the port keeps nonnegative safe elapsed time.
  const seconds = rankSecondsForPolicy(playtimeMs, nativeRankSlots, effectivePolicy);
  const updated = sortRank(current, seconds, maxRankSeconds, { nativeRankSlots });
  if (nativeRankSlots) {
    // Network_AfterHappyEnd 0x57414 publishes RAM before writing rf.
    const isRankFileExist = nativeRanks.get(nativeRankOwner)?.isRankFileExist ?? false;
    nativeRanks.set(nativeRankOwner, { ...updated, isRankFileExist });
  }
  // Approved ROP1-B57 (S15-V03): Network_WriteMyRank 0x57298..0x572ac marks rf present for every result except -1;
  // MX_sdSaveData 0x2c37c..0x2c398 returns -1106 on an open/header failure. The port treats every storage failure
  // as a failure and leaves the previous rf-existence flag untouched; only a successful storeRank sets it.
  return commitRankWrite(storage, updated, {
    readFailure, nativeRankSlots, nativeRankOwner, policy: effectivePolicy,
  });
}
