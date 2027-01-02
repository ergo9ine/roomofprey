// @ts-check
/* Rop2 saves adapter — adapter module (split from saves.js; the saves.js facade is the public entrypoint). */
import { RECORD_NAMES } from '../../../domain/saves.js';
import { ROP2_PACK } from '../../../../../game/packs/rop2-pack.js';
import { safeBrowserStorage } from '../../../../../storage/safe-storage.js';
import { makePublisher, jsonCap } from '../../../../../platform/shell/surface-contract.js';
import { b19Enabled } from './shared.js';
import { createEnvelopeIO, hasRunSave, isExistKGData, savesAdapterStatus, readStoredRun } from './envelope.js';
import { loadForMainMenu, markMustRead, reloadTitleRun } from './title-mirror.js';
import { saveRun } from './operations.js';
import { loadStoredRun } from './load-run.js';
import { beginNewGame } from './new-game.js';
import { saveItemRecord, loadItemRecord, readSmsAgreeCount, saveSmsAgreeCount, saveProfile, clearRunRecord, removeSavesRunRecord, flushCollectionSave, loadProfile, clearSavesAll } from './profile-ops.js';

/**
 * @typedef {any} Rop2SavesCtx
 */

/**
 * @param {Rop2SavesCtx} [ctx]
 * @returns {any}
 */
export function createRoP2SavesAdapter(ctx = {}) {
  const publish = makePublisher(ctx);
  const keys = { ...ROP2_PACK.storage, ...(ctx.storageKeys ?? {}) };
  const runKey = `${keys.savePrefix}${RECORD_NAMES.at}`; // roomofprey2.save.at
  const sobKey = `${keys.savePrefix}${RECORD_NAMES.sob}`; // roomofprey2.save.sob
  const storageOf = () => safeBrowserStorage(ctx.storage);
  // `_isMustRead` mirror (.data @0x8d2d8, init 1): StartMenu_OnMsgOpen
  // @0x751b8 runs GameData_LoadForMainMenu only while set; every
  // GameData_SaveGame @0x41a3c, SaveEndSwitch @0x41674 and QuitGame
  // re-arms it.
  const state = { mounted: false, isMustRead: true, isFileExist: false };
  const { readEnvelopeResult, readEnvelope, writeEnvelope, writeEnvelopesWithRollback } =
    createEnvelopeIO(storageOf, publish);
  const savesDeps = {
    ctx, state, publish, keys, runKey, sobKey, storageOf,
    readEnvelope, readEnvelopeResult, writeEnvelope, writeEnvelopesWithRollback,
  };
  return Object.freeze({
    surface: 'saves',
    /** @returns {boolean} */
    mount() {
      state.mounted = true;
      publish('rop2SaveHasRun', hasRunSave(savesDeps) ? '1' : '0');
      return true;
    },
    /** @param {any} [overrides] @param {any} [opts] @returns {boolean} */
    saveRun: (overrides, opts) => saveRun(savesDeps, overrides, opts),
    /** @returns {any} */
    loadForMainMenu: () => loadForMainMenu(savesDeps),
    /** @param {any} session @returns {boolean | null} */
    reloadTitleRun(session) { return reloadTitleRun(savesDeps, session); },
    /** @returns {boolean} */
    markMustRead: () => markMustRead(savesDeps),
    /** @param {any} profile @param {any} [opts] @returns {boolean} */
    beginNewGame: (profile, opts) => beginNewGame(savesDeps, profile, opts),
    /** @param {any} [opts] @returns {boolean | null} */
    hasRunSave: (opts) => hasRunSave(savesDeps, opts),
    /** @param {any} [opts] @returns {boolean} */
    isExistKGData: (opts) => isExistKGData(savesDeps, opts),
    /* Read-only decode of the stored "at" record (null when absent or
     *  unreadable) — what GameData_LoadForMainMenu @0x40df4 leaves in the
     *  globals the start-menu popups print (NewGame_Render @0x756d8-0x757d8:
     *  _iMiniMapIdx / _iMapTitleIdx / _iCurTeamIdx / _lPlayTime). Never
     *  touches the live state. */
    /** @param {any} [opts] @returns {any} */
    peekRun: (opts) => readStoredRun(savesDeps, opts?.policy ?? ctx.policy).run,
    /** @param {any} [opts] @returns {any} */
    loadRun: /** @type {(opts?: any) => any} */ (({ full = true, handoff = true, policy = null, deferLoaderAutosave = false } = {}) => loadStoredRun(savesDeps, { full, handoff, policy, deferLoaderAutosave })),
    /** @returns {boolean} */
    clearRun: () => clearRunRecord(savesDeps),
    /** @returns {boolean} */
    removeRunRecord: () => removeSavesRunRecord(savesDeps),
    /** @param {any} profile @param {any} [opts] @returns {boolean} */
    saveProfile: (profile, opts) => saveProfile(savesDeps, profile, opts),
    /** @param {any} [opts] @returns {any} */
    saveItemRecord: (opts) => saveItemRecord(savesDeps, opts),
    /** @returns {any} */
    loadItemRecord: () => loadItemRecord(savesDeps),
    /** @param {any} [opts] @returns {any} */
    readSmsAgreeCount: (opts) => readSmsAgreeCount(savesDeps, opts),
    /** @param {number} count @param {any} [profile] @param {any} [opts] @returns {boolean} */
    saveSmsAgreeCount: (count, profile, opts) => saveSmsAgreeCount(savesDeps, count, profile, opts),
    /* Patched mode atomically rolls back/aborts collection flushes on any
     *  read/write refusal, so the host skips its legacy profile-only fallback. */
    /** @returns {boolean} */
    get handlesCollectionFailure() {
      return b19Enabled(ctx.policy);
    },
    /* The collection save QuikSave(1) runs (gameover modal @0x43c48, op70
     *  unlock tail @0x3a97c → ProcessSave step 2): the whole
     *  GameData_SaveEndSwitch @0x414d4 unit — sob (+profile JSON) with the
     *  stored options preserved, the `at` patch (always written) and the `ia`
     *  live-bag restore + re-save. Host seam 'gameoverFlushEndings' must call
     *  THIS, not saveProfile alone. */
    /** @param {any} profile @param {any} [opts] @returns {boolean} */
    flushCollectionSave: (profile, opts) => flushCollectionSave(savesDeps, profile, opts),
    /* JSON envelope first, native "sob" mirror second, OptMenu_setFirst
     *  defaults last (never a throw on a fresh device). */
    /** @param {any} [opts] @returns {any} */
    loadProfile: (opts) => loadProfile(savesDeps, opts),
    /** @returns {boolean} */
    clearAll: () => clearSavesAll(savesDeps),
    /** @returns {number} */
    tick() { return 0; },
    /** @returns {null} */
    paint() { return null; },
    /** @returns {null} */
    handlePointer() { return null; },
    /** @returns {null} */
    handleClientPointer() { return null; },
    /** @returns {null} */
    handleKey() { return null; },
    /** @returns {boolean} */
    dismiss() { return false; },
    /** @returns {boolean} */
    unmount() { state.mounted = false; return true; },
    /** @returns {any} */
    status: () => savesAdapterStatus(savesDeps),
    // Pure codec mirror for the harness:
    envelopeKeys: Object.freeze({ runKey, sobKey, profileKey: keys.profileKey }),
    /** @returns {any} */
    json() { return jsonCap(savesAdapterStatus(savesDeps)); },
  });
}
