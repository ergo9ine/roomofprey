// @ts-check
/* Rop2 saves adapter — operations module (split from saves.js; the saves.js facade is the public entrypoint). */
import { encodeRunSave, encodeItemSave, defaultOptionSave, RUN_SAVE_BYTES, ITEM_SAVE_BYTES } from '../../../domain/saves.js';
import { callSeam } from '../../../../../platform/shell/surface-contract.js';
import { resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';
import { NATIVE_RUN_FORMAT, pendingBagPickupsField, b19Enabled, RUNTIME_SND_ON_OFF_MODE, toHex } from './shared.js';
import { foldLiveClock, prepareEndSwitchRun, applyEndSwitchLiveBag, snapshotLiveClock, restoreLiveClockSnap } from './clock.js';
import { buildProfileEnvelopes, resolveStoredOptions, endSwitchSmsAgreeCount } from './profile.js';
import { livePendingBagPickups, hasRunSave, readStoredProfileState, readStoredRun, commitProfilePair } from './envelope.js';

/**
 * @typedef {any} Rop2SavesDeps
 */

/* Native GameData_SaveEndSwitch @0x414d4 — the collection save QuikSave(1)
 *  runs at SysMenu_ProcessSave step 2 (gameover modal frame, op70 unlock). */
/**
 * @param {Rop2SavesDeps} deps
 * @param {any} profile
 * @param {any} opts
 * @returns {boolean}
 */
export function saveEndSwitch(deps, profile, opts = null) {
  const { ctx, state, publish, keys, runKey, sobKey, writeEnvelope, writeEnvelopesWithRollback } = deps;
  const policy = resolveRoP2PatchPolicy(opts?.policy ?? ctx.policy);
  const patched = b19Enabled(policy);
  const game = callSeam(ctx.session, 'saveGameState');
  const live = game && typeof game === 'object' ? game : null;
  const op70Clock = live && typeof live._op70Clock === 'object' ? live._op70Clock : null;
  const endings = [...profile.endings];
  // P2-10: read profile+sob and run records before modifying any key.
  const profileState = readStoredProfileState(deps, policy);
  const saved = readStoredRun(deps, policy);
  if (patched && (profileState.readError || saved.readStatus === 'error')) {
    state.isMustRead = true;
    return false;
  }
  const options = resolveStoredOptions(
    profileState,
    defaultOptionSave(ctx.isSndVolOnOffMode ?? RUNTIME_SND_ON_OFF_MODE).options,
  );
  const liveProfile = patched ? callSeam(ctx.session, 'saveProfileState') : null;
  const smsAgreeCount = endSwitchSmsAgreeCount(profileState, profile, liveProfile);
  const { sobEnv, profileEnv } = buildProfileEnvelopes(options, endings, smsAgreeCount, keys.profileFormat);
  if (!patched) {
    if (live && '_op70Clock' in live) delete live._op70Clock;
    const sobOk = commitProfilePair(deps, profileState, sobEnv, profileEnv, false);
    publish('rop2SaveProfile', endings.join(','));
    const { item, pending, runEnv } = prepareEndSwitchRun(saved, live, op70Clock, endings, policy);
    applyEndSwitchLiveBag(live, item, pending);
    const ok = writeEnvelope(runKey, runEnv);
    state.isFileExist = true; // GameData_SaveEndSwitch @0x4166c sets _isFileExist = 1
    state.isMustRead = true; // GameData_SaveEndSwitch @0x41674 re-arms _isMustRead
    return sobOk && ok;
  }
  const clockSnap = snapshotLiveClock(live);
  let prepared;
  try {
    prepared = prepareEndSwitchRun(saved, live, op70Clock, endings, policy);
  } catch (error) {
    restoreLiveClockSnap(live, clockSnap);
    state.isMustRead = true;
    throw error;
  }
  const ok = writeEnvelopesWithRollback([
    [sobKey, sobEnv, profileState.sobRead.raw],
    [keys.profileKey, profileEnv, profileState.profileRead.raw],
    [runKey, prepared.runEnv, saved.raw],
  ]);
  if (!ok) {
    restoreLiveClockSnap(live, clockSnap);
    state.isMustRead = true;
    return false;
  }
  applyEndSwitchLiveBag(live, prepared.item, prepared.pending);
  publish('rop2SaveProfile', endings.join(','));
  state.isFileExist = true;
  state.isMustRead = true;
  return true;
}

/**
 * @param {Rop2SavesDeps} deps
 * @param {any} overrides
 * @param {any} opts
 * @returns {any}
 */
export function buildRunSaveEnvelope(deps, overrides = null, opts = null) {
  const { ctx, publish } = deps;
  const policy = resolveRoP2PatchPolicy(opts?.policy ?? ctx.policy);
  // The codec-shaped projection (mapId, recomputed compPercent, renamed
  // door bank, timer2 remaining + s8 tick alarms); the live game is the
  // fallback so stub sessions without the seam keep their old behaviour.
  const projected = callSeam(ctx.session, 'saveRunRecord') ?? callSeam(ctx.session, 'saveGameState');
  if (!projected) { publish('rop2SaveError', 'rop2 saves: saveGameState seam missing'); return null; }
  const game = overrides && typeof overrides === 'object' ? { ...projected, ...overrides } : projected;
  const item = callSeam(ctx.session, 'saveItemState') ?? { itemSlots: game.itemSlots ?? [], collSwitch: game.collSwitch ?? 0 };
  // ROP2-B18: the validated live queue rides THIS envelope only on a
  // successful write below (one setItem of the whole envelope, so a
  // refused write retains the prior disk contents byte-for-byte, queue
  // included). Loader auto-saves reach here after initForRestart/
  // initSwitch already cleared the queue, so they write no field.
  const pending = livePendingBagPickups(deps, item, policy);
  const at = encodeRunSave(game, /** @type {any} */ ({ policy }));
  const ia = encodeItemSave(item);
  return {
    format: NATIVE_RUN_FORMAT, savedAtMs: Date.now(),
    at: toHex(at), ia: toHex(ia),
    ...pendingBagPickupsField(pending, policy),
  };
}

/* Native GameData_SaveGame + GameData_SaveItemData: "at" + "ia".
 *  `overrides` replaces projected record lanes for the loader auto-saves
 *  (GameData_LoadGame @0x42698 runs SaveGame right after
 *  initForRestart/initSwitch zeroed `_curMapNum`/`_iMapTitleIdx`/
 *  `_iMiniMapIdx`, before the map-0 load stamps anything). */
/**
 * @param {Rop2SavesDeps} deps
 * @param {any} overrides
 * @param {any} opts
 * @returns {boolean}
 */
export function saveRun(deps, overrides = null, opts = null) {
  const { ctx, state, publish, runKey, writeEnvelope } = deps;
  const policy = resolveRoP2PatchPolicy(opts?.policy ?? ctx.policy);
  const patched = b19Enabled(policy);
  try {
    const envelope = buildRunSaveEnvelope(deps, overrides, { policy });
    if (!envelope) return false;
    const live = callSeam(ctx.session, 'saveGameState');
    // @0x419b0 strd: the clamped playtime goes back into `_lPlayTime`;
    // @0x41a50-0x41a5c: clearCnt==1 copies it into `_lRankTime` (the
    // codec already wrote the same values into the record).
    if (!patched) foldLiveClock(live, policy);
    const ok = writeEnvelope(runKey, envelope);
    if (ok) {
      if (patched) foldLiveClock(live, policy);
      state.isFileExist = true; // GameData_SaveGame @0x41a30..0x41a3c sets _isFileExist = 1
      state.isMustRead = true; // GameData_SaveGame @0x41a3c..0x41a44 re-arms _isMustRead
      publish('rop2SaveStored', `${RUN_SAVE_BYTES}+${ITEM_SAVE_BYTES}B@${runKey}`);
      publish('rop2SaveHasRun', '1');
      return true;
    }
    if (!patched) {
      state.isFileExist = true;
      state.isMustRead = true;
    }
    const hasPrior = hasRunSave(deps, { policy, reportReadFailure: patched });
    if (hasPrior === true) publish('rop2SaveHasRun', '1');
    else if (hasPrior === false) publish('rop2SaveHasRun', '0');
    return false;
  } catch (error) {
    publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
    return false;
  }
}
