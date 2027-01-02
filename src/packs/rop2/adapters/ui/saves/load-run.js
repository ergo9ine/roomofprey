// @ts-check
/* Rop2 saves adapter — load-run module (split from saves.js; the saves.js facade is the public entrypoint). */
import { decodeRunSave, applyLoad, decodeItemSave, applyItemLoad, initForRestart, RUN_SAVE_BYTES, ITEM_SAVE_BYTES } from '../../../domain/saves.js';
import { callSeam } from '../../../../../platform/shell/surface-contract.js';
import { resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';
import { NATIVE_RUN_FORMAT, PENDING_BAG_PICKUPS_FIELD, validatedPendingBagPickups, LOADER_AUTOSAVE_STAMPS, fromHex } from './shared.js';
import { saveRun } from './operations.js';

/**
 * @typedef {any} Rop2SavesDeps
 */

/* Native GameData_LoadGame r0 branch: full (Continue) vs carry-over
 *  (Restart). Installs BOTH record halves onto the live game state —
 *  applyLoad for "at", applyItemLoad for "ia" (bag + collSwitch land
 *  before the map handoff) — then returns the decoded record; null (with
 *  rop2SaveError published) on any corrupt/foreign envelope, having
 *  mutated nothing. `handoff: false` runs the LoadGame body only (no
 *  installRunSave map load): ResReQ's second 예 calls GameData_LoadGame(0)
 *  @0x75374 — the Restart reset + its map-0 auto-save — while the run
 *  itself starts only on the '저장했습니다.' OK (LoadFrame lw3, which
 *  runs LoadGame(0) a second time @0x5b7ec).
 *  `deferLoaderAutosave: true` (title-confirmation ROP2-B19 arm only)
 *  still runs the @0x426f8 initForRestart reset but skips the @0x42698
 *  save; the caller then performs that ONE stamped save itself so a
 *  denied write can refuse the confirm without a second, unstamped
 *  write clobbering it. Every other caller keeps the default: the
 *  loader owns its stamped auto-save exactly as before. */
/**
 * @param {Rop2SavesDeps} deps
 * @param {{full?: boolean, handoff?: boolean, policy?: any, deferLoaderAutosave?: boolean}} [options]
 * @returns {any}
 */
export function loadStoredRun(deps, { full = true, handoff = true, policy = null, deferLoaderAutosave = false } = {}) {
  const { ctx, publish, runKey, readEnvelope } = deps;
  const env = readEnvelope(runKey);
  if (!env) return null;
  if (env.corrupt || env.format !== NATIVE_RUN_FORMAT) {
    publish('rop2SaveError', 'rop2 saves: run envelope corrupt/foreign format');
    return null;
  }
  try {
    const activePolicy = resolveRoP2PatchPolicy(policy ?? ctx.policy);
    const at = fromHex(env.at);
    if (typeof env.ia !== 'string' || env.ia.length !== ITEM_SAVE_BYTES * 2) {
      throw new RangeError(`rop2 saves: run envelope carries no ${ITEM_SAVE_BYTES}-byte "ia" bag record — refusing a load that would silently empty the inventory`);
    }
    const ia = fromHex(env.ia);
    // Decode BOTH records BEFORE mutating anything: a malformed "ia" (or
    // "at") fails closed here, so the live state is never left with a
    // half-installed run / silently empty bag.
    const decoded = { run: decodeRunSave(at, /** @type {any} */ ({ policy: activePolicy })), item: decodeItemSave(ia) };
    const game = callSeam(ctx.session, 'saveGameState');
    if (game) {
      // [p2-F1] p2c-restart-no-reset: Restart (full === false) runs the
      // GameData_initForRestart @0x42098 bank reset FIRST, then overlays the
      // six carry-over fields — otherwise the abandoned run's switches/items
      // (session.game is still live after quit-to-menu) leak into the new
      // run. Continue (full === true) restores everything and must NOT reset.
      if (!full) initForRestart(game);
      applyLoad(game, at, /** @type {any} */ ({ full, policy: activePolicy })); // "at" onto live state (codec-owned)
      applyItemLoad(game, ia, { full });     // "ia" beside it: full = Item_setSaveData @0x57828, restart = Item_removeAllExceptCollItem @0x57074
      // ROP2-B18: Continue (full) installs the STORED validated queue
      // (patched runs only) — an unsaved live queue from another run
      // never leaks in, and a legacy envelope clears it. Restart
      // (non-full) abandons the run: the queue dies with it, so the
      // slots freed by the coll-item filter deliver nothing.
      game.pendingBagPickups = full
        ? validatedPendingBagPickups(env[PENDING_BAG_PICKUPS_FIELD], activePolicy)
        : [];
      if (!full) {
        // _iNewMenuState == 2 takes @0x42834-0x4287c: `_lPlayTime` and
        // `_lRankTime` come back from record+0x1ea/+0x1f2 (only New Game,
        // state 0, zeroes them @0x4260c).
        game.playTimeMs = decoded.run.playTimeMs;
        game.rankTimeMs = decoded.run.rankTimeMs;
      }
    }
    publish('rop2SaveLoaded', `${full ? 'full' : 'restart'}:${RUN_SAVE_BYTES}B`);
    if (!full && game) {
      // @0x426f8 initForRestart again, then @0x42698 GameData_SaveGame:
      // "다시하기로 게임을 시작하면 첫 맵이 자동 저장됩니다" (T_MAINM[7]) —
      // the record lands on the zeroed `_curMapNum`, before map 0 loads.
      // The title-confirmation B19 arm defers that write to its own
      // single stamped saveRun (see the doc comment above); the reset
      // still runs here so the deferred projection is identical.
      initForRestart(game);
      if (!deferLoaderAutosave) saveRun(deps, LOADER_AUTOSAVE_STAMPS, { policy: activePolicy });
    }
    if (handoff !== false) callSeam(ctx.session, 'installRunSave', /** @type {any} */ (decoded), /** @type {any} */ ({ full }));
    return decoded;
  } catch (error) {
    publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
    return null;
  }
}
