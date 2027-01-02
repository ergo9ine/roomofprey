// @ts-check
/* Rop2 saves adapter — profile-ops module (split from saves.js; the saves.js facade is the public entrypoint). */
import { encodeItemSave, applyItemLoad, hasValidRunSaveData, defaultOptionSave, ITEM_SAVE_BYTES } from '../../../domain/saves.js';
import { callSeam } from '../../../../../platform/shell/surface-contract.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';
import { NATIVE_RUN_FORMAT, pendingBagPickupsField, b19Enabled, RUNTIME_SND_ON_OFF_MODE, toHex, installPendingBagPickups } from './shared.js';
import { buildProfileEnvelopes, formatLoadedSob, resolveStoredOptions, resolveStoredEndings } from './profile.js';
import { livePendingBagPickups, readStoredSobResult, readStoredProfileState, readStoredRun, commitProfilePair } from './envelope.js';
import { saveEndSwitch } from './operations.js';

/**
 * @typedef {any} Rop2SavesDeps
 */

/* GameData_SaveItemData @0x40cfc: write ONLY the 25-byte "ia" record from
 *  the live bag + `_switchColl`, leaving any stored "at" untouched (the
 *  purchase success path GameData_SaveItemData @0x40d4c). */
/**
 * @param {Rop2SavesDeps} deps
 * @param {any} opts
 * @returns {any}
 */
export function saveItemRecord(deps, opts = null) {
  const { ctx, publish, runKey, readEnvelopeResult, writeEnvelope } = deps;
  const policy = resolveRoP2PatchPolicy(opts?.policy ?? ctx.policy);
  const item = callSeam(ctx.session, 'saveItemState');
  if (!item) { publish('rop2SaveError', 'rop2 saves: saveItemState seam missing'); return false; }
  try {
    const read = readEnvelopeResult(runKey);
    // P2-10: a refused read (patched) blocks the rewrite — proceeding would
    // drop the stored "at" (no-at envelope) and report a false purchase
    // success. Absence, ia-only and corrupt envelopes keep their existing
    // paths below; strict-original keeps the native overwrite.
    if (read.status === 'error' && b19Enabled(policy)) {
      return { ok: false, reason: 'storage-read-failed' };
    }
    const env = read.env;
    /** @type {any} */ const next = { format: NATIVE_RUN_FORMAT, savedAtMs: Date.now(), ia: toHex(encodeItemSave(item)) };
    if (env && !env.corrupt && env.format === NATIVE_RUN_FORMAT && typeof env.at === 'string') next.at = env.at;
    // ROP2-B18: "ia" and the queue only coexist with a real active "at" run
    // (never persist stale queue entries onto ia-only or at:'' envelopes).
    if (hasValidRunSaveData(next.at)) {
      Object.assign(next, pendingBagPickupsField(livePendingBagPickups(deps, item, policy), policy));
    }
    const ok = writeEnvelope(runKey, next);
    if (ok) publish('rop2SaveItem', `${ITEM_SAVE_BYTES}B`);
    return ok;
  } catch (error) {
    publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
    return false;
  }
}

/* GameData_LoadItemData @0x40d64: read the stored 25-byte "ia" and install
 *  it on the live bag + `_switchColl` (Item_setSaveData @0x40da8); a missing
 *  record runs Item_createItem @0x40dcc (empty bag, collSwitch 0). NetMenu
 *  state 30 entry @0x6c988 calls this on every shop open. */
/**
 * @param {Rop2SavesDeps} deps
 * @returns {any}
 */
export function loadItemRecord(deps) {
  const { ctx, publish } = deps;
  const game = callSeam(ctx.session, 'saveGameState');
  if (!game || typeof game !== 'object') return false;
  const stored = readStoredRun(deps);
  // P2-10: a refused read (patched) must not clear the live bag into the
  // empty-bag arm — the stored bag is unread, not absent; retry replays.
  // The tagged refusal lets the shop-entry caller block entry instead of
  // buying against a stale/empty live bag (a missing seam is not this).
  if (stored.readStatus === 'error' && b19Enabled(ctx.policy)) return { ok: false, reason: 'storage-read-failed' };
  try {
    if (stored.item) {
      applyItemLoad(game, encodeItemSave(stored.item), { full: true });
      // ROP2-B18: stored.pendingBagPickups is [] unless a real "at" exists.
      installPendingBagPickups(game, stored.pendingBagPickups, ctx.policy);
    } else {
      game.itemSlots = [];
      game.collSwitch = 0;
      installPendingBagPickups(game, [], ctx.policy);
    }
    return true;
  } catch (error) {
    publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
    return false;
  }
}

/* `_iDidAgreeSmsCnt @0xa33cb` as stored in "sob" byte 11
 *  (OptMenu_ReadFile @0x468c4 / OptMenu_saveFile @0x466ec). */
/**
 * @param {Rop2SavesDeps} deps
 * @param {any} opts
 * @returns {any}
 */
export function readSmsAgreeCount(deps, opts = null) {
  const { ctx } = deps;
  const policy = resolveRoP2PatchPolicy(opts?.policy ?? ctx.policy);
  const patched = b19Enabled(policy);
  const profileState = readStoredProfileState(deps, policy);
  if (profileState.sob) return profileState.sob.smsAgreeCount & 0xff;
  if (patched && profileState.profile && profileState.profile.hasSms) {
    return profileState.profile.smsAgreeCount & 0xff;
  }
  const p = callSeam(ctx.session, 'saveProfileState');
  const liveCount = p?.smsAgreeCount ?? (patched ? p?.didAgreeSmsCnt : undefined);
  if (Number.isInteger(liveCount)) return (liveCount | 0) & 0xff;
  if (patched && profileState.readError) return null;
  return 0;
}

/* OptMenu_saveFile @0x46690: rewrite "sob" preserving its 7 option bytes
 *  and 4 ending bytes, storing the acknowledged SMS count at offset 11. */
/**
 * @param {Rop2SavesDeps} deps
 * @param {number} count
 * @param {any} profile
 * @param {any} opts
 * @returns {boolean}
 */
export function saveSmsAgreeCount(deps, count, profile = null, opts = null) {
  const { ctx, publish, sobKey, keys, writeEnvelope } = deps;
  if (!Number.isInteger(count) || count < 0 || count > 255) {
    publish('rop2SaveError', `rop2 saves: smsAgreeCount ${String(count)} outside u8`);
    return false;
  }
  const policy = resolveRoP2PatchPolicy(opts?.policy ?? ctx.policy);
  const patched = b19Enabled(policy);
  try {
    const profileState = readStoredProfileState(deps, policy);
    // P2-10: a refused "sob" or "profile" read (patched) aborts before rewrite.
    if (patched && profileState.readError) return false;
    const p = profile ?? callSeam(ctx.session, 'saveProfileState');
    const options = resolveStoredOptions(
      profileState,
      Array.isArray(p?.options) ? [...p.options] : defaultOptionSave(ctx.isSndVolOnOffMode ?? RUNTIME_SND_ON_OFF_MODE).options,
    );
    const endings = resolveStoredEndings(profileState, p);
    const { sobEnv, profileEnv } = buildProfileEnvelopes(options, endings, count, keys.profileFormat);
    return patched ? commitProfilePair(deps, profileState, sobEnv, profileEnv, true) : writeEnvelope(sobKey, sobEnv);
  } catch (error) {
    publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
    return false;
  }
}

/* Native OptMenu_saveFile / GameData_SaveEndSwitch ("sob") PLUS the
 *  JSON profile envelope the harness mirrors (roomofprey2.profile). */
/**
 * @param {Rop2SavesDeps} deps
 * @param {any} profile
 * @param {any} opts
 * @returns {boolean}
 */
export function saveProfile(deps, profile, opts = null) {
  const { ctx, publish, keys } = deps;
  const p = profile ?? callSeam(ctx.session, 'saveProfileState');
  if (!p) { publish('rop2SaveError', 'rop2 saves: profile object required'); return false; }
  const policy = resolveRoP2PatchPolicy(opts?.policy ?? ctx.policy);
  const patched = b19Enabled(policy);
  try {
    // P2-10: ONE shared read feeds SMS fallback and rollback snapshots.
    const profileState = readStoredProfileState(deps, policy);
    if (patched && profileState.readError) return false;
    const rawSms = p.smsAgreeCount ?? p.didAgreeSmsCnt;
    const fallbackSms = patched
      ? (profileState.sob?.smsAgreeCount ?? profileState.profile?.smsAgreeCount ?? 0)
      : (profileState.sob?.smsAgreeCount ?? 0);
    const smsAgreeCount = Number.isInteger(rawSms) ? ((rawSms | 0) & 0xff) : fallbackSms;
    const { sobEnv, profileEnv } = buildProfileEnvelopes(p.options, p.endings, smsAgreeCount, keys.profileFormat);
    const ok = commitProfilePair(deps, profileState, sobEnv, profileEnv, patched);
    if (!ok && patched) {
      applyRoP2Patch(policy, 'ROP2-B19', 'OptMenu_saveFile:option-save-failure', {});
      return false;
    }
    publish('rop2SaveProfile', [...p.endings].join(','));
    return ok;
  } catch (error) {
    publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
    return false;
  }
}

/**
 * @param {Rop2SavesDeps} deps
 * @returns {boolean}
 */
export function clearRunRecord(deps) {
  const { state, publish, runKey, storageOf } = deps;
  const storage = storageOf();
  if (!storage) return false;
  try { storage.removeItem(runKey); } catch { return false; }
  state.isFileExist = false;
  publish('rop2SaveHasRun', '0');
  return true;
}

/* `MX_sdRemove("at")` — NewGame_selectNewGame @0x75400 on the 처음부터
 *  예, BEFORE the '삭제되었습니다.' notice (@0x7543c): the "at" file goes,
 *  the "ia" file stays on disk (New Game's LoadGame later filters it).
 *  The envelope keeps its `ia` half; hasRunSave() then reads false. */
// ORIGINAL-BUG P2-S07-R4-V01: GameData_isExistKGData @0x40cd0 tests MX_sdGetSize("at") >= 0; interrupted new-game deletion leaves zero-length header

/**
 * @param {Rop2SavesDeps} deps
 * @returns {boolean}
 */
export function removeSavesRunRecord(deps) {
  const { ctx, state, publish, runKey, readEnvelope, writeEnvelope } = deps;
  const env = readEnvelope(runKey);
  if (!env || env.corrupt || env.format !== NATIVE_RUN_FORMAT) return false;
  // ROP2-B18: the web-only queue field dies with the deleted "at" (not
  // copied into this ia-only envelope), exactly like the run record.
  /** @type {any} */ const next = { format: NATIVE_RUN_FORMAT, savedAtMs: env.savedAtMs, at: '' };
  if (typeof env.ia === 'string') next.ia = env.ia;
  const ok = writeEnvelope(runKey, next);
  if (ok) {
    const game = callSeam(ctx.session, 'saveGameState');
    if (game && typeof game === 'object' && 'pendingBagPickups' in game) {
      game.pendingBagPickups = [];
    }
    state.isFileExist = false; // NewGame_selectNewGame @0x7542c strb #0, [_isFileExist]
    state.isMustRead = true; // NewGame_selectNewGame @0x75434 strb #1, [_isMustRead]
    publish('rop2SaveHasRun', '0');
  }
  return ok;
}

/* Patched mode atomically rolls back/aborts collection flushes on any
 *  read/write refusal, so the host skips its legacy profile-only fallback. */
/**
 * @param {Rop2SavesDeps} deps
 * @param {any} profile
 * @param {any} opts
 * @returns {boolean}
 */
export function flushCollectionSave(deps, profile, opts = null) {
  const { ctx, state, publish } = deps;
  const policy = resolveRoP2PatchPolicy(opts?.policy ?? ctx.policy);
  const p = profile ?? callSeam(ctx.session, 'saveProfileState');
  if (!p || !Array.isArray(p.endings)) {
    if (b19Enabled(policy)) state.isMustRead = true;
    publish('rop2SaveError', 'rop2 saves: profile object required');
    return false;
  }
  try {
    return saveEndSwitch(deps, p, opts);
  } catch (error) {
    if (b19Enabled(policy)) state.isMustRead = true;
    publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
    return false;
  }
}

/* JSON envelope first, native "sob" mirror second, OptMenu_setFirst
 *  defaults last (never a throw on a fresh device). */
/**
 * @param {Rop2SavesDeps} deps
 * @param {any} opts
 * @returns {any}
 */
export function loadProfile(deps, opts = null) {
  const { ctx, publish, keys, readEnvelope } = deps;
  const policy = resolveRoP2PatchPolicy(opts?.policy ?? ctx.policy);
  const defaultResult = () => ({
    ...defaultOptionSave(ctx.isSndVolOnOffMode === true),
    endings: [0, 0, 0, 0],
    smsAgreeCount: 0,
    didAgreeSmsCnt: 0,
    via: 'default',
  });
  if (b19Enabled(policy)) {
    const stored = readStoredProfileState(deps, policy);
    if (stored.readError) return { ...defaultResult(), via: 'error', readFailed: true };
    if (stored.profile) {
      const smsAgreeCount = stored.profile.hasSms
        ? stored.profile.smsAgreeCount
        : (stored.sob ? (stored.sob.smsAgreeCount & 0xff) : 0);
      return {
        options: [...stored.profile.options],
        endings: [...stored.profile.endings],
        smsAgreeCount,
        didAgreeSmsCnt: smsAgreeCount,
        via: 'profile',
      };
    }
    if (stored.sob) return formatLoadedSob(stored.sob);
    if (stored.sobRead.decodeError) {
      publish('rop2SaveError', `sob decode: ${String(stored.sobRead.decodeError?.message ?? stored.sobRead.decodeError)}`);
    }
    return defaultResult();
  }
  const env = readEnvelope(keys.profileKey);
  if (env && !env.corrupt && env.format === keys.profileFormat
    && Array.isArray(env.options) && Array.isArray(env.endings)) {
    const smsAgreeCount = ((env.smsAgreeCount ?? env.didAgreeSmsCnt ?? 0) | 0) & 0xff;
    return { options: [...env.options], endings: [...env.endings], smsAgreeCount, didAgreeSmsCnt: smsAgreeCount, via: 'profile' };
  }
  const sobRead = readStoredSobResult(deps);
  if (sobRead.sob) return formatLoadedSob(sobRead.sob);
  if (sobRead.decodeError) {
    publish('rop2SaveError', `sob decode: ${String(sobRead.decodeError?.message ?? sobRead.decodeError)}`);
  }
  return defaultResult();
}

/**
 * @param {Rop2SavesDeps} deps
 * @returns {boolean}
 */
export function clearSavesAll(deps) {
  const { state, publish, runKey, sobKey, keys, storageOf } = deps;
  const storage = storageOf();
  if (!storage) return false;
  try {
    storage.removeItem(runKey);
    storage.removeItem(sobKey);
    storage.removeItem(keys.profileKey);
  } catch { return false; }
  state.isFileExist = false;
  publish('rop2SaveHasRun', '0');
  publish('rop2SaveProfile', '');
  return true;
}
