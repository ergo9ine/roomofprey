// @ts-check
/**
 * Persistent player profile: ending unlocks (and option passthrough).
 *
 * Native separation (see .analysis/opencode/progress-save-native-contract.md):
 * the `ot` file holds options plus ending unlocks and survives fresh games
 * and older run saves; the `xk` file holds one current-run checkpoint.
 * Ending state is a multi-bit bank, never a scalar "last ending".
 *
 * `_switchEnd` at 0x8bce0 is 3 bytes, LSB-first one-bit packing
 * (getSwitchEnd 0x3bb3c, setSwitchEndOn 0x3c020). Unlocking a new bit
 * calls OptionMenu_SaveFile immediately, independently of run saves.
 * The APK corpus uses ending IDs 0..17; the bank holds 24 bits.
 *
 * Browser-safe/pure: no DOM, storage, or fs. Byte persistence (actual
 * file bytes, encryption) is the storage/host owner's concern; this
 * module owns validation, bit semantics, and merge rules.
 */

import { getActivePatchPolicy } from '../contracts/patch-policy.js';

export const PROFILE_VERSION = 1;

/** Ending bank size in bytes (24 bits). */
export const ENDING_BANK_BYTES = 3;

/** Highest supported ending ID (bank bit 23). */
export const ENDING_MAX_ID = 23;

/** Default option values from OptionMenu_FirstSetting 0x5b370. */
export const DEFAULT_OPTIONS = Object.freeze([5, 0, 0, 3, 0]);

/**
 * Game-pack profile-bank layout (docs/MULTI_GAME.md): every core function
 * takes an optional layout ({ bankBytes, maxId[, bits, order] }) supplied
 * from a registry pack's `endings` field (RoP2 needs a 4-byte/30-ending
 * bank; RoP4 needs an 11-byte/40-ending 2-bit MSB bank); omitting it
 * selects the exact RoP1 defaults, so existing callers keep byte-identical
 * validation and semantics. `bits` is 1 (LSB-first one-bit packing, the
 * RoP1 default) or 2 (MSB-first 2-bit fields, `Get2BitSwitch @ 0x8fe70`
 * family); `order` is 'lsb' or 'msb' and must agree with `bits`
 * (1->lsb, 2->msb — bit order is per-bank, never mixed).
 */
export const PROFILE_LAYOUT = Object.freeze({ bankBytes: ENDING_BANK_BYTES, maxId: ENDING_MAX_ID });

/**
 * Pack-4 profile ending layout (pack-4-additive: a new export, no existing
 * caller or default changes — omitting `layout` still selects the exact
 * RoP1 defaults, so packs 1..3 keep byte-identical validation).
 * The native Common record is 11 bytes for a 2-BIT MSB bank
 * (`GetSwitchEnd @ 0x90458` -> `Get2BitSwitch @ 0x8fe70` over gd+0x100;
 * record memcpy len 0xB `@ 0x8e2c4`; writer guard maxId 39 `@ 0x92f84`).
 * Matches `src/game/rop4/state4.js` `ROP4_ENDING_LAYOUT` exactly; the
 * pack-4 save transport (`src/game/rop4/save4.js`) passes this layout to
 * the shared validators below so the ending lane is checked against the
 * native record width, never the 1-bit default.
 */
export const ROP4_PROFILE_LAYOUT = Object.freeze({ bankBytes: 11, maxId: 39, bits: 2, order: 'msb' });

/**
 * @param {any} layout
 * @returns {any}
 */
function normalizeLayout(layout) {
  if (layout === undefined || layout === null) return PROFILE_LAYOUT;
  const bits = layout.bits === undefined ? 1 : layout.bits;
  const order = layout.order === undefined ? 'lsb' : layout.order;
  if (typeof layout !== 'object'
    || !Number.isInteger(layout.bankBytes) || layout.bankBytes < 1
    || !Number.isInteger(layout.maxId) || layout.maxId < 0
    || (bits !== 1 && bits !== 2)
    || (bits === 1 ? order !== 'lsb' : order !== 'msb')
    || layout.maxId > (layout.bankBytes * 8) / bits - 1) {
    throw new TypeError(`profile layout: expected { bankBytes >= 1, maxId < bankBytes*8/bits, bits 1|2, order lsb|msb }, got ${JSON.stringify(layout)}`);
  }
  return Object.freeze({ bankBytes: layout.bankBytes, maxId: layout.maxId, bits, order });
}

/**
 * @param {any} id
 * @param {string} [label]
 * @param {any} [layout]
 * @returns {number}
 */
function requireEndingId(id, label = 'endingId', layout = null) {
  const maxId = normalizeLayout(layout).maxId;
  if (!Number.isInteger(id) || id < 0 || id > maxId) {
    throw new RangeError(`${label}: expected ending id 0..${maxId}, got ${id}`);
  }
  return id;
}

/**
 * @param {any} endings
 * @param {string} [label]
 * @param {any} [layout]
 * @returns {number[]}
 */
function requireEndingsBytes(endings, label = 'endings', layout = null) {
  const { bankBytes } = normalizeLayout(layout);
  if (!Array.isArray(endings) || endings.length !== bankBytes) {
    throw new TypeError(`${label}: expected exactly ${bankBytes} bytes, got ${Array.isArray(endings) ? endings.length : typeof endings}`);
  }
  for (const byte of endings) {
    if (!Number.isInteger(byte) || byte < 0 || byte > 255) {
      throw new RangeError(`${label}: expected u8 bytes, got ${byte}`);
    }
  }
  return [...endings];
}

/**
 * @param {any} options
 * @returns {number[]|null}
 */
function requireOptions(options) {
  if (options === null || options === undefined) return null;
  if (!Array.isArray(options) || options.length !== DEFAULT_OPTIONS.length) {
    throw new TypeError(`profile options: expected ${DEFAULT_OPTIONS.length} values or null`);
  }
  for (const value of options) {
    if (!Number.isInteger(value)) throw new TypeError(`profile options: expected integer values, got ${value}`);
  }
  return [...options];
}

/**
 * @param {any} byte
 * @param {string} [label]
 * @returns {number}
 */
function requireByte(byte, label = 'byte') {
  if (!Number.isInteger(byte) || byte < 0 || byte > 255) {
    throw new RangeError(`${label}: expected u8 byte (0..255), got ${byte}`);
  }
  return byte;
}

/**
 * Fresh profile (missing-options-file path: defaults, cleared bank).
 * Accepts optional validated { endings, options, didAgreeSmsCnt } construction data.
 * Native ot record: 5 option bytes, 3 ending bytes, 1 SMS agreement byte (0x8f961).
 * @param {any} [data]
 * @param {any} [layout]
 */
export function createProfile(data = {}, layout = null) {
  if (data === null || typeof data !== 'object') throw new TypeError('createProfile: expected an object or nothing');
  const bank = normalizeLayout(layout).bankBytes;
  return {
    version: PROFILE_VERSION,
    endings: data.endings === undefined ? new Array(bank).fill(0) : requireEndingsBytes(data.endings, 'endings', layout),
    options: data.options === undefined ? [...DEFAULT_OPTIONS] : requireOptions(data.options),
    didAgreeSmsCnt: requireByte(data.didAgreeSmsCnt ?? 0, 'didAgreeSmsCnt'),
  };
}

/**
 * Ending field test (getSwitchEnd 0x3bb3c; RoP4: GetSwitchEnd @ 0x90458).
 * @param {any} profile
 * @param {number} id
 * @param {any} [layout]
 * @returns {number}
 */
export function getSwitchEnd(profile, id, layout = null) {
  const normalized = normalizeLayout(layout);
  requireEndingId(id, 'endingId', layout);
  const bytes = requireEndingsBytes(profile?.endings, 'profile.endings', layout);
  if (normalized.bits === 2) {
    return (bytes[id >> 2] >>> (2 * (3 - (id & 3)))) & 3;
  }
  return (bytes[id >> 3] >>> (id & 7)) & 1;
}

/**
 * Ending unlock (setSwitchEndOn 0x3c020; RoP4: SetSwitchEnd @ 0x92f7c).
 * Returns true when the field is newly set (the caller must emit the
 * profile persistence request); returns false when already unlocked
 * (native returns immediately). The 2-bit field is set to 1.
 * @param {any} profile
 * @param {number} id
 * @param {any} [layout]
 * @returns {boolean}
 */
export function setSwitchEndOn(profile, id, layout = null) {
  const normalized = normalizeLayout(layout);
  requireEndingId(id, 'endingId', layout);
  if (profile === null || typeof profile !== 'object') throw new TypeError('setSwitchEndOn: profile required');
  requireEndingsBytes(profile.endings, 'profile.endings', layout);
  if (normalized.bits === 2) {
    const index = id >> 2;
    const shift = 2 * (3 - (id & 3));
    if (((profile.endings[index] >>> shift) & 3) !== 0) return false;
    profile.endings[index] = (profile.endings[index] | (1 << shift)) & 0xff;
    return true;
  }
  const index = id >> 3;
  const mask = 1 << (id & 7);
  if ((profile.endings[index] & mask) !== 0) return false;
  profile.endings[index] = (profile.endings[index] | mask) & 0xff;
  return true;
}

/**
 * Menu gating helper: ending 1 unlocks the explicit new-cycle choice.
 * @param {any} profile
 * @returns {boolean}
 */
export function canStartNewCycle(profile) {
  return getSwitchEnd(profile, 1) === 1;
}

/**
 * Validated JSON-safe export for host persistence.
 * @param {any} profile
 * @param {any} [layout]
 */
export function exportProfile(profile, layout = null) {
  if (profile === null || typeof profile !== 'object') throw new TypeError('exportProfile: profile required');
  return {
    version: PROFILE_VERSION,
    endings: requireEndingsBytes(profile.endings, 'profile.endings', layout),
    options: requireOptions(profile.options),
    didAgreeSmsCnt: requireByte(profile.didAgreeSmsCnt ?? 0, 'didAgreeSmsCnt'),
  };
}

/**
 * Validated import of host-persisted data (never mutates the input).
 * @param {any} data
 * @param {any} [layout]
 */
export function importProfile(data, layout = null) {
  if (data === null || typeof data !== 'object' || data.version !== PROFILE_VERSION) {
    throw new TypeError(`importProfile: unsupported profile version ${data?.version ?? 'missing'}`);
  }
  return createProfile({
    endings: data.endings,
    options: data.options,
    didAgreeSmsCnt: data.didAgreeSmsCnt ?? 0,
  }, layout);
}

/**
 * Merge imported endings into a live profile. Bits only ever turn on:
 * loading an older run/profile snapshot must not relock endings.
 * Returns the list of newly unlocked ids.
 * @param {any} profile
 * @param {any} imported
 * @param {any} [layout]
 * @returns {number[]}
 */
export function mergeProfileEndings(profile, imported, layout = null) {
  if (profile === null || typeof profile !== 'object') throw new TypeError('mergeProfileEndings: profile required');
  const bytes = requireEndingsBytes(imported?.endings, 'imported.endings', layout);
  const normalized = normalizeLayout(layout);
  const added = [];
  for (let id = 0; id <= normalized.maxId; id++) {
    const field = normalized.bits === 2
      ? (bytes[id >> 2] >>> (2 * (3 - (id & 3)))) & 3
      : ((bytes[id >> 3] >>> (id & 7)) & 1);
    if (field !== 0 && setSwitchEndOn(profile, id, layout)) {
      added.push(id);
    }
  }
  return added;
}

/** Existing shared rank ceiling; Pack 2-6 callers retain this default. */
export const MAX_RANK_SECONDS = 359999;

/**
 * Pack 1 clear-record ceiling in the unit Network_AfterHappyEnd
 * 0x57400..0x57414 stores (seconds). GameFrame_PlaytimeForRank 0x3c4c0
 * compares its argument with 359999000 ms, but Network_SortMyRank
 * 0x57180..0x57188 passes seconds, so the APK's limit never applies.
 * Approved ROP1-B239 (S15-06): the port applies the intended 99:59:59
 * record ceiling (359999 s).
 */
export const PACK1_NATIVE_MAX_RANK_SECONDS = 359999;

/**
 * Fresh ranking data matching native _cRankData 0x8f724 (4 records of 24 bytes).
 * In native rf file (32 bytes): 4 records of 8 bytes (s64 seconds).
 * records[0]: latest run clear seconds
 * records[1]: Rank 1 (best clear seconds, -1 when unrecorded)
 * records[2]: Rank 2 clear seconds (-1 when unrecorded)
 * records[3]: Rank 3 clear seconds (-1 when unrecorded)
 * @param {number[]} [records]
 * @param {boolean} [isRankFileExist]
 */
export function createRankData(records = [-1, -1, -1, -1], isRankFileExist = false) {
  if (!Array.isArray(records) || records.length !== 4) {
    throw new TypeError('createRankData: records must be an array of 4 integers');
  }
  for (const r of records) {
    if (!Number.isInteger(r)) throw new TypeError('createRankData: record must be an integer');
  }
  return {
    isRankFileExist: Boolean(isRankFileExist),
    records: [...records],
  };
}

/**
 * Native Network_TimeToC 0x56c98 formats decimal hour digits with `%d%d`,
 * so the hour field grows past two characters. maxRankSeconds selects the
 * pack's rank ceiling; the shared default keeps the previous other-pack range.
 * @param {number} seconds
 * @param {number} [maxRankSeconds]
 * @returns {string}
 */
export function formatClearTime(seconds, maxRankSeconds = MAX_RANK_SECONDS) {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00:00';
  const clamped = Math.min(maxRankSeconds, Math.floor(seconds));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Native Network_SortMyRank 0x5716c:
 * records[0] = newSeconds
 * GameFrame_PlaytimeForRank saturates above the supplied ceiling; default
 * ceiling preserves the shared non-Pack1 behavior.
 * Ties use <=, so the latest equal result shifts ahead of the old value.
 */
/**
 * @param {any} ctx
 * @returns {number}
 */
function clampedRankSeconds(ctx) {
  // GameFrame_PlaytimeForRank 0x3c4c0 leaves signed negative inputs intact.
  return Math.min(ctx.maxRankSeconds, ctx.nativeRankSlots
    ? Math.trunc(ctx.newSeconds) : Math.max(0, Math.floor(ctx.newSeconds)));
}

/**
 * @param {any} ctx
 * @returns {number[]}
 */
function cappedRankRecords(ctx) {
  // Approved ROP1-B239 (S15-06): the APK passes seconds into the millisecond ceiling, so an already stored record above 99:59:59 survives every later write; the port caps carried slots too, so a write can never persist a record above the ceiling.
  return ctx.current.records.map((/** @type {number} */ value, /** @type {number} */ index) => (ctx.nativeRankSlots && index > 0 && value !== -1
    ? Math.min(ctx.maxRankSeconds, value) : value));
}

/**
 * @param {any} ctx
 */
function fireRankFillPatch(ctx) {
  ctx.policy.patchFired({
    id: 'ROP1-B49',
    site: 'profile.sortRank',
    detail: Object.freeze({ rank: ctx.rank, seconds: ctx.clamped }),
  });
}

/**
 * @param {any} ctx
 */
function insertRankRecord(ctx) {
  const { records, clamped, fillRank2, fillRank3, policy } = ctx;
  if (records[1] === -1 || clamped <= records[1]) {
    records[3] = records[2];
    records[2] = records[1];
    records[1] = clamped;
    return;
  }
  if (fillRank2 || clamped <= records[2]) {
    if (fillRank2 && clamped > records[2]) fireRankFillPatch({ policy, rank: 2, clamped });
    records[3] = records[2];
    records[2] = clamped;
    return;
  }
  if (fillRank3 || clamped <= records[3]) {
    if (fillRank3 && clamped > records[3]) fireRankFillPatch({ policy, rank: 3, clamped });
    records[3] = clamped;
  }
}

/**
 * @param {any} rankData
 * @param {number} newSeconds
 * @param {number} [maxRankSeconds]
 * @param {{nativeRankSlots?:boolean,policy?:any,patchPolicy?:any}} [opts]
 */
export function sortRank(
  rankData,
  newSeconds,
  maxRankSeconds = MAX_RANK_SECONDS,
  { nativeRankSlots = false, policy = null, patchPolicy = null } = {},
) {
  const current = rankData ?? createRankData();
  const effectivePolicy = policy ?? patchPolicy ?? getActivePatchPolicy();
  const ctx = { current, newSeconds, maxRankSeconds, nativeRankSlots };
  const clamped = clampedRankSeconds(ctx);
  const records = cappedRankRecords(ctx);
  records[0] = clamped;
  // Approved ROP1-B49 (S15-02): The APK drops slower clears at empty lower ranks; the port fills those slots.
  const fillEmptySlots = effectivePolicy.isEnabled('ROP1-B49');
  insertRankRecord({
    records,
    clamped,
    fillRank2: fillEmptySlots && records[2] === -1,
    fillRank3: fillEmptySlots && records[3] === -1,
    policy: effectivePolicy,
  });
  return {
    isRankFileExist: true,
    records,
  };
}

/**
 * @param {any} rankData
 */
export function exportRank(rankData) {
  if (!rankData || typeof rankData !== 'object') throw new TypeError('exportRank: rankData required');
  return {
    isRankFileExist: Boolean(rankData.isRankFileExist),
    records: [...rankData.records],
  };
}

/**
 * @param {any} data
 */
export function importRank(data) {
  if (!data || typeof data !== 'object') throw new TypeError('importRank: data required');
  return createRankData(data.records, data.isRankFileExist);
}

