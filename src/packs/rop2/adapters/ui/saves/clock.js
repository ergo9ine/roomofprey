// @ts-check
/* Rop2 saves adapter — clock module (split from saves.js; the saves.js facade is the public entrypoint). */
import { encodeRunSave, decodeRunSave, encodeItemSave, hasValidRunSaveData, RUN_SAVE_BYTES, PLAYTIME_CLAMP_MS } from '../../../domain/saves.js';
import { computeCompPercent, countCollections } from '../../../application/collection.js';
import { applyRoP2Patch } from '../../../domain/patches/policy.js';
import { NATIVE_RUN_FORMAT, validatedPendingBagPickups, pendingBagPickupsField, NATIVE_INIT_RANK_TIME_MS, toHex } from './shared.js';

/**
 * @param {string} fieldName
 * @param {number} value
 * @param {any} policy
 * @param {string} site
 * @returns {number}
 */
export function clampNonNegativeClock(fieldName, value, policy, site) {
  if (value < 0 && applyRoP2Patch(policy, 'ROP2-B24', site, { field: fieldName, value })) {
    return 0;
  }
  return value;
}

/* `GameFrame_PlaytimeForRank @0x42ad0` on the live `_lPlayTime` word. */
/**
 * @param {any} value
 * @param {any} policy
 * @returns {number}
 */
export function clampLivePlaytime(value, policy = null) {
  // ORIGINAL-BUG P2-S18-R4-01: ForRank clamps only above 359999000 (the negative-high-word arm @0x42af4 keeps the value), so the @0x419b0/@0x41600 strd-back keeps a negative live word
  const n = clampNonNegativeClock(
    'playTimeMs',
    Number.isFinite(value) ? Math.trunc(value) : 0,
    policy,
    'GameFrame_PlaytimeForRank:clamp-negative-playtime',
  );
  return n > PLAYTIME_CLAMP_MS ? PLAYTIME_CLAMP_MS : n;
}

/* The two RAM writes both native savers make BEFORE serialising the clock
 *  lanes: the clamped playtime is stored back into `_lPlayTime`
 *  (GameData_SaveGame @0x419b0 / GameData_SaveEndSwitch @0x41600 `strd`) and,
 *  when `GameData_getClearCnt` reads 1, `_lRankTime := _lPlayTime`
 *  (@0x41a50-0x41a5c / @0x41680-0x4168c). Returns the {play, rank} pair the
 *  record carries. A live game without a playtime word (stub seam) is left
 *  untouched. */
/**
 * @param {any} live
 * @param {any} policy
 * @returns {any}
 */
export function foldLiveClock(live, policy = null) {
  if (!live || typeof live !== 'object') return null;
  if ('_op70Clock' in live) delete live._op70Clock;
  if (!Number.isFinite(live.playTimeMs)) return null;
  const play = clampLivePlaytime(live.playTimeMs, policy);
  live.playTimeMs = play;
  if (live.clearCount === 1) live.rankTimeMs = play;
  // ORIGINAL-BUG P2-S18-R4-01: the rank slot carries _lRankTime raw (only clearCount==1 copies play, @0x41a50), so a negative rank word is kept
  const rawRank = Number.isFinite(live.rankTimeMs) ? Math.trunc(live.rankTimeMs) : 0;
  const rank = clampNonNegativeClock('rankTimeMs', rawRank, policy, 'GameData_SaveGame:clamp-negative-ranktime');
  if (rank !== rawRank) live.rankTimeMs = rank;
  return { play, rank };
}

/**
 * @param {any} live
 * @param {any} op70Clock
 * @param {any} policy
 * @returns {any}
 */
export function computeEndSwitchOp70Clock(live, op70Clock, policy) {
  const play = clampLivePlaytime(op70Clock.playTimeMs, policy);
  const unfolded = Number.isFinite(live.playTimeMs)
    ? Math.max(0, Math.trunc(live.playTimeMs) - Math.trunc(op70Clock.playTimeMs))
    : 0;
  live.playTimeMs = op70Clock.menuReturn ? play : clampLivePlaytime(play + unfolded, policy);
  if (live.clearCount === 1) live.rankTimeMs = play;
  const rawRank = Number.isFinite(live.rankTimeMs) ? Math.trunc(live.rankTimeMs) : 0;
  const rank = clampNonNegativeClock('rankTimeMs', rawRank, policy, 'GameData_SaveEndSwitch:clamp-negative-ranktime');
  if (rank !== rawRank) live.rankTimeMs = rank;
  return { play, rank };
}

/**
 * @param {any} rec
 * @param {any} live
 * @param {any} op70Clock
 * @param {any} endings
 * @param {any} policy
 * @returns {void}
 */
export function applyEndSwitchLiveFields(rec, live, op70Clock, endings, policy) {
  const u8 = /** @type {(v: any, dflt: any) => any} */ ((v, dflt) => (Number.isInteger(v) && v >= 0 && v <= 255 ? v : dflt));
  const slice = /** @type {(v: any, n: number, keep: any) => any} */ ((v, n, keep) => (Array.isArray(v) ? v.slice(0, n) : keep));
  rec.clearCount = u8(live.clearCount, rec.clearCount); // @0x41578 strb (_iClearCnt)
  try {
    // @0x4157c bl Collection_checkCompPercent(0) — pure, no item grants
    const percent = computeCompPercent(countCollections(live, /** @type {any} */ ({ endings })));
    if (Number.isInteger(percent) && percent >= 0 && percent <= 255) rec.compPercent = percent; // @0x4159c
  } catch { /* expected: catalog lookup can fail on partial stub games; keep stored percent */ }
  rec.keywordBytes = slice(live.keywordBytes, 42, rec.keywordBytes); // @0x415a0 memcpy 0x2a
  rec.profileSwitchBytes = slice(live.profileSwitchBytes, 23, rec.profileSwitchBytes); // @0x415b4 memcpy 0x17
  rec.listUpCharBytes = slice(live.listUpCharBytes, 3, rec.listUpCharBytes); // @0x415c0-0x415ec
  const prevShowHero = Number.isInteger(rec.showHero) ? (rec.showHero & 0xffff) : 0;
  const liveShowHero = Number.isInteger(live.showHero) ? (live.showHero & 0xffff) : 0;
  const mergedShowHero = (prevShowHero | liveShowHero) & 0xffff;
  if (mergedShowHero !== prevShowHero
    && applyRoP2Patch(policy, 'ROP2-B19', 'GameData_SaveEndSwitch:persist-showHero', {
      prevShowHero, liveShowHero, mergedShowHero,
    })) {
    rec.showHero = mergedShowHero;
  }
  const clock = op70Clock && Number.isFinite(op70Clock.playTimeMs)
    ? computeEndSwitchOp70Clock(live, op70Clock, policy)
    : foldLiveClock(live, policy); // @0x415f0-0x41600 + @0x41680-0x4168c
  if (clock) {
    rec.playTimeMs = clock.play; // @0x41604 UM_Int64ToByte record+0x1ea
    rec.rankTimeMs = clock.rank; // @0x41630 (the codec repeats the clearCnt==1 copy)
  }
}

/**
 * @param {any} saved
 * @param {any} live
 * @param {any} op70Clock
 * @param {any} endings
 * @param {any} policy
 * @returns {any}
 */
export function prepareEndSwitchRun(saved, live, op70Clock, endings, policy) {
  // (b) at — patch the stored record (or the zeroed buffer).
  const rec = saved.run ?? decodeRunSave(new Uint8Array(RUN_SAVE_BYTES), /** @type {any} */ ({ policy }));
  if (!saved.run) rec.rankTimeMs = NATIVE_INIT_RANK_TIME_MS;
  if (live) applyEndSwitchLiveFields(rec, live, op70Clock, endings, policy);
  // (c) ia — stored bag + validated stored queue (empty if no active "at").
  const item = saved.item ?? { itemSlots: [], collSwitch: 0 };
  const pending = validatedPendingBagPickups(saved.pendingBagPickups, policy);
  return {
    item,
    pending,
    runEnv: {
      format: NATIVE_RUN_FORMAT, savedAtMs: Date.now(),
      at: toHex(encodeRunSave(rec, /** @type {any} */ ({ policy }))), ia: toHex(encodeItemSave(item)),
      ...pendingBagPickupsField(saved.pendingBagPickups, policy),
    },
  };
}

/**
 * @param {any} live
 * @param {any} item
 * @param {any} pending
 * @returns {void}
 */
export function applyEndSwitchLiveBag(live, item, pending) {
  if (!live) return;
  live.itemSlots = [...item.itemSlots];
  live.collSwitch = item.collSwitch;
  // ROP2-B18: re-saves the stored checkpoint so live queue matches disk.
  live.pendingBagPickups = pending;
}

/**
 * @param {any} env
 * @param {any} policy
 * @returns {boolean}
 */
export function checkExistKGDataEnv(env, policy) {
  if (!env || env.corrupt || env.format !== NATIVE_RUN_FORMAT || typeof env.at !== 'string') {
    return false;
  }
  if (hasValidRunSaveData(env.at)) return true;
  return !applyRoP2Patch(policy, 'ROP2-B19', 'GameData_isExistKGData:require-valid-at-data', {
    atLength: env.at.length,
  });
}

/**
 * @param {any} live
 * @returns {any}
 */
export function snapshotLiveClock(live) {
  if (!live) return null;
  return {
    hasOp70: '_op70Clock' in live, op70Clock: live._op70Clock,
    hasPlay: 'playTimeMs' in live, playTimeMs: live.playTimeMs,
    hasRank: 'rankTimeMs' in live, rankTimeMs: live.rankTimeMs,
  };
}

/**
 * @param {any} live
 * @param {any} clockSnap
 * @returns {void}
 */
export function restoreLiveClockSnap(live, clockSnap) {
  if (!live || !clockSnap) return;
  if (clockSnap.hasOp70) live._op70Clock = clockSnap.op70Clock;
  else delete live._op70Clock;
  if (clockSnap.hasPlay) live.playTimeMs = clockSnap.playTimeMs;
  else delete live.playTimeMs;
  if (clockSnap.hasRank) live.rankTimeMs = clockSnap.rankTimeMs;
  else delete live.rankTimeMs;
}
