// @ts-check
/* Rop2 saves adapter — new-game module (split from saves.js; the saves.js facade is the public entrypoint). */
import { initForRestart, initSwitch, defaultOptionSave, RUN_SAVE_BYTES, ITEM_SAVE_BYTES } from '../../../domain/saves.js';
import { callSeam } from '../../../../../platform/shell/surface-contract.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';
import { b19Enabled, RUNTIME_SND_ON_OFF_MODE, LOADER_AUTOSAVE_STAMPS } from './shared.js';
import { foldLiveClock } from './clock.js';
import { buildProfileEnvelopes, resolveStoredOptions, storedSmsOrZero } from './profile.js';
import { applyNewGameItemReset } from './projection.js';
import { readStoredProfileState, readStoredRun } from './envelope.js';
import { applyLoadForMainMenu, loadForMainMenu } from './title-mirror.js';
import { buildRunSaveEnvelope, saveRun } from './operations.js';

/**
 * @typedef {any} Rop2SavesDeps
 */

/**
 * @param {any} game
 * @param {any} storedItem
 * @param {any} ramProfile
 * @param {any} policy
 * @returns {void}
 */
export function applyNewGameRunReset(game, storedItem, ramProfile, policy) {
  // 3b. ia: applyItemLoad(full:false) keeps 130/131/132 and restores _switchColl.
  applyNewGameItemReset(game, storedItem, policy);
  // 3c. at absent: initForRestart + zero clocks + initSwitch.
  initForRestart(game);
  game.playTimeMs = 0;
  game.rankTimeMs = 0;
  // ORIGINAL-BUG P2-S15-05: New game retains the old collection character roster
  initSwitch(game, ramProfile, /** @type {any} */ ({ policy }));
  // Approved ROP2-B15 (S07-02 3차): clear _iClearCnt BEFORE initial auto-save.
  if (game.clearCount !== 0
    && applyRoP2Patch(policy, 'ROP2-B15', 'GameData_LoadGame:newgame-reset-clearCount', { prevClearCount: game.clearCount })) {
    game.clearCount = 0;
  }
}

/**
 * @param {Rop2SavesDeps} deps
 * @param {any} options
 * @param {any} zero
 * @param {number} smsAgreeCount
 * @returns {void}
 */
export function writeNewGameStrictProfile(deps, options, zero, smsAgreeCount) {
  const { publish, sobKey, keys, writeEnvelope } = deps;
  try {
    const { sobEnv, profileEnv } = buildProfileEnvelopes(options, zero, smsAgreeCount, keys.profileFormat);
    writeEnvelope(sobKey, sobEnv);
    writeEnvelope(keys.profileKey, profileEnv);
    publish('rop2SaveProfile', zero.join(','));
  } catch (error) {
    publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
  }
}

/**
 * @param {Rop2SavesDeps} deps
 * @param {any} options
 * @param {any} zero
 * @param {number} smsAgreeCount
 * @param {any} policy
 * @returns {any}
 */
export function buildNewGamePatchedEnvelopes(deps, options, zero, smsAgreeCount, policy) {
  const { publish, keys } = deps;
  try {
    const runEnv = buildRunSaveEnvelope(deps, LOADER_AUTOSAVE_STAMPS, { policy });
    if (!runEnv) return null;
    const { sobEnv, profileEnv } = buildProfileEnvelopes(options, zero, smsAgreeCount, keys.profileFormat);
    return { runEnv, sobEnv, profileEnv };
  } catch (error) {
    publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
    return null;
  }
}

/* NEW GAME — the native sequence from the start-menu 처음부터 confirm to
 *  the first map load, on storage AND the live state:
 *   1. GameData_LoadForMainMenu (above): the lanes the resets below never
 *      touch survive into the new run — `_iClearCnt`, `_switchListUpChar`,
 *      the answer stores — and the stored bag is the one filtered below.
 *   2. NewGame_selectNewGame @0x75400: MX_sdRemove("at").
 *   3. GameData_LoadGame(1) with `_iNewMenuState == 0`: the "sob" record's
 *      ending bytes are ZEROED and rewritten (@0x422f0-0x42318, options/SMS
 *      kept; an absent sob takes OptMenu_setFirst @0x4270c = defaults +
 *      InitEndSwitch + saveFile); "ia": Item_removeAllExceptCollItem
 *      @0x42358 + `_switchColl` from byte 0x18 (@0x4236c; absent → empty
 *      bag + 0 @0x42734-0x42764); "at" absent → initForRestart @0x42884,
 *      `_lPlayTime = _lRankTime = 0` (@0x42888-0x428a4), initSwitch
 *      @0x426b4 (keyword/profile/ending collection wiped — T_MAINM[4]
 *      "저장 데이터와 컬렉션을 모두 초기화"), `_mapToLoad = 0`.
 *   4. GameData_SaveGame @0x42698 — the fresh run's auto-save at map 0,
 *      which sets `_isFileExist = 1` (@0x41a30..0x41a3c).
 *   5. LoadFrame_Process @0x5b7c0..0x5b7c8 tests `_isFileExist` after
 *      GameData_LoadGame returns; because step 4 already set it to 1,
 *      GameFrame_newGame @0x45954 (`GameData_setClearCnt(0)` @0x4597c) is
 *      skipped and the carried live `_iClearCnt` survives.
 *  `profile` is the LIVE session profile (its ending bank is zeroed in place
 *  exactly like `_switchEnd`). Returns the auto-save result. */
/**
 * @param {Rop2SavesDeps} deps
 * @param {any} profile
 * @param {any} opts
 * @returns {boolean}
 */
export function beginNewGame(deps, profile, opts = null) {
  const {
    ctx, state, publish, runKey, sobKey, keys, storageOf,
    writeEnvelopesWithRollback,
  } = deps;
  const policy = resolveRoP2PatchPolicy(opts?.policy ?? ctx.policy);
  const patched = b19Enabled(policy);
  const game = callSeam(ctx.session, 'saveGameState');
  if (!game || typeof game !== 'object') {
    publish('rop2SaveError', 'rop2 saves: beginNewGame needs the live game (saveGameState seam)');
    return false;
  }
  const stored = readStoredRun(deps, policy);
  const profileState = readStoredProfileState(deps, policy);
  // P2-10: a refused run/profile/sob read (patched) aborts before
  // LoadForMainMenu mutates the live game or any key is rewritten.
  if (patched && (stored.readStatus === 'error' || profileState.readError)) {
    return false;
  }
  if (patched) {
    applyLoadForMainMenu(state, game, stored, policy);
    state.isFileExist = false; // NewGame_selectNewGame @0x7542c strb #0, [_isFileExist]
    applyRoP2Patch(policy, 'ROP2-B19', 'GameData_LoadGame:newgame-preserve-ia', {
      hasStoredItem: stored.item !== null,
      hasStoredRun: stored.run !== null,
    });
  } else {
    loadForMainMenu(deps);
    state.isFileExist = false; // NewGame_selectNewGame @0x7542c strb #0, [_isFileExist]
    try { storageOf()?.removeItem(runKey); } catch { /* expected: strict-only removeItem refusal is ignored; the auto-save below rewrites it */ }
  }
  const options = resolveStoredOptions(
    profileState,
    defaultOptionSave(ctx.isSndVolOnOffMode ?? RUNTIME_SND_ON_OFF_MODE).options,
  );
  const zero = [0, 0, 0, 0];
  const smsAgreeCount = storedSmsOrZero(profileState);
  if (!patched) {
    writeNewGameStrictProfile(deps, options, zero, smsAgreeCount);
    applyNewGameRunReset(game, stored.item, profile, policy);
    const saved = saveRun(deps, LOADER_AUTOSAVE_STAMPS, { policy });
    // ORIGINAL-BUG P2-S07-R3-02: GameData_LoadGame @0x42698 runs GameData_SaveGame @0x41750 (setting _isFileExist=1 @0x41a3c) before LoadFrame_Process @0x5b7c0..0x5b7c8 tests _isFileExist, skipping GameFrame_newGame @0x45954 and retaining _iClearCnt.
    if (!state.isFileExist) game.clearCount = 0;
    return saved;
  }
  applyNewGameRunReset(game, stored.item, null, policy);
  const built = buildNewGamePatchedEnvelopes(deps, options, zero, smsAgreeCount, policy);
  if (!built) {
    state.isFileExist = Boolean(stored.run);
    state.isMustRead = true;
    return false;
  }
  const { runEnv, sobEnv, profileEnv } = built;
  const ok = writeEnvelopesWithRollback([
    [runKey, runEnv, stored.raw],
    [sobKey, sobEnv, profileState.sobRead.raw],
    [keys.profileKey, profileEnv, profileState.profileRead.raw],
  ]);
  if (!ok) {
    state.isFileExist = Boolean(stored.run);
    state.isMustRead = true;
    return false;
  }
  foldLiveClock(game, policy);
  if (profile && Array.isArray(profile.endings)) profile.endings.fill(0);
  state.isFileExist = true;
  state.isMustRead = true;
  publish('rop2SaveProfile', zero.join(','));
  publish('rop2SaveStored', `${RUN_SAVE_BYTES}+${ITEM_SAVE_BYTES}B@${runKey}`);
  publish('rop2SaveHasRun', '1');
  return true;
}
