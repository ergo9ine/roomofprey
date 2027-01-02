// @ts-check
/* Rop2 saves adapter — envelope module (split from saves.js; the saves.js facade is the public entrypoint). */
import { decodeRunSave, decodeItemSave, decodeOptionSave, RUN_SAVE_BYTES, ITEM_SAVE_BYTES, OPTION_SAVE_BYTES } from '../../../domain/saves.js';
import { callSeam } from '../../../../../platform/shell/surface-contract.js';
import { resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';
import { NATIVE_RUN_FORMAT, NATIVE_OPTION_FORMAT, PENDING_BAG_PICKUPS_FIELD, validatedPendingBagPickups, b19Enabled, fromHex } from './shared.js';
import { checkExistKGDataEnv } from './clock.js';
import { parseValidProfileEnvelope } from './profile.js';

/**
 * @typedef {any} Rop2SavesDeps
 */

/**
 * @param {any} storageOf
 * @param {any} publish
 * @returns {any}
 */
export function createEnvelopeIO(storageOf, publish) {
  /* Shared storage-read semantics (P2-10): distinguishes a getItem that
   *  THREW ('error' — transient refusal; the record may still exist) from a
   *  truly absent key ('absent'), unparseable bytes ('corrupt') and a parsed
   *  envelope ('ok'). No storage resolves as 'absent' exactly as before:
   *  writes then fail through writeEnvelope as before. The throw publishes
   *  the same rop2SaveError the old readEnvelope did, exactly once. */
  /**
   * @param {string} key
   * @returns {any}
   */
  function readEnvelopeResult(key) {
    const storage = storageOf();
    if (!storage) return { status: 'absent', env: null, raw: null };
    let raw = null;
    // P2-10: ask the storage port to RETHROW a refused read (opt-in flag;
    // raw/native stores either throw themselves or ignore the extra arg) —
    // the local port otherwise degrades every failure to null, which would
    // masquerade as absence here. Default callers keep the null degrade.
    try { raw = storage.getItem(key, { throwOnError: true }); }
    catch (error) {
      publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
      return { status: 'error', env: null, raw: null, error };
    }
    if (!raw) return { status: 'absent', env: null, raw: null };
    try { return { status: 'ok', env: JSON.parse(raw), raw }; }
    catch { return { status: 'corrupt', env: { corrupt: true }, raw }; }
  }

  /**
   * @param {string} key
   * @returns {any}
   */
  function readEnvelope(key) {
    return readEnvelopeResult(key).env;
  }

  /**
   * @param {string} key
   * @param {any} envelope
   * @returns {boolean}
   */
  function writeEnvelope(key, envelope) {
    const storage = storageOf();
    if (!storage) { publish('rop2SaveError', 'rop2 saves: no storage available'); return false; }
    try {
      const wrote = storage.setItem(key, JSON.stringify(envelope));
      if (wrote === false) {
        publish('rop2SaveError', `rop2 saves: storage write refused (${key})`);
        return false;
      }
      return true;
    } catch (error) {
      publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
      return false;
    }
  }

  /* Best-effort reverse rollback of raw snapshots for keys already written
   *  during a multi-key patched operation. */
  /**
   * @param {any} written
   * @returns {void}
   */
  function rollbackWrittenRaw(written) {
    const storage = storageOf();
    if (!storage) return;
    for (let i = written.length - 1; i >= 0; i -= 1) {
      const [key, prevRaw] = written[i];
      try {
        if (typeof prevRaw === 'string') {
          if (storage.setItem(key, prevRaw) === false) {
            publish('rop2SaveError', `rop2 saves: rollback write refused (${key})`);
          }
        } else {
          storage.removeItem(key);
        }
      } catch (error) {
        publish('rop2SaveError', String((/** @type {any} */ (error))?.message ?? error));
      }
    }
  }

  /* Write `[key, envelope, prevRaw]` entries sequentially; stop on the first
   *  refused write and roll back only keys already written, in reverse order. */
  /**
   * @param {any} entries
   * @returns {boolean}
   */
  function writeEnvelopesWithRollback(entries) {
    const written = [];
    for (const [key, envelope, prevRaw] of entries) {
      if (!writeEnvelope(key, envelope)) {
        rollbackWrittenRaw(written);
        return false;
      }
      written.push([key, prevRaw]);
    }
    return true;
  }

  return { readEnvelopeResult, readEnvelope, writeEnvelope, writeEnvelopesWithRollback };
}

/**
 * @param {any} env
 * @returns {boolean}
 */
export function isValidRunEnvelope(env) {
  return !!env && env.format === NATIVE_RUN_FORMAT
    && typeof env.at === 'string' && env.at.length === RUN_SAVE_BYTES * 2
    // Native GameData_LoadForMainMenu @0x40df4 reads sob+ia+at as ONE unit;
    // a run envelope without its 25-byte "ia" bag can never be continued
    // honestly (that is the empty-bag defect), so the probe refuses it too.
    && typeof env.ia === 'string' && env.ia.length === ITEM_SAVE_BYTES * 2;
}

/* The live ROP2-B18 queue as a validated snapshot: the item seam's copy
 *  when it carries one, else the live game's queue (stub sessions). */
/**
 * @param {Rop2SavesDeps} deps
 * @param {any} itemState
 * @param {any} policy
 * @returns {any[]}
 */
export function livePendingBagPickups(deps, itemState, policy) {
  const { ctx } = deps;
  const carried = itemState && typeof itemState === 'object' && 'pendingBagPickups' in itemState
    ? itemState.pendingBagPickups
    : undefined;
  const raw = carried !== undefined ? carried : callSeam(ctx.session, 'saveGameState')?.pendingBagPickups;
  return validatedPendingBagPickups(raw, policy);
}

/**
 * @param {Rop2SavesDeps} deps
 * @param {any} opts
 * @returns {boolean | null}
 */
export function hasRunSave(deps, opts = null) {
  const { ctx, runKey, readEnvelopeResult } = deps;
  const read = readEnvelopeResult(runKey);
  if (read.status === 'error') {
    const policy = resolveRoP2PatchPolicy(opts?.policy ?? ctx.policy);
    if (opts?.reportReadFailure === true && b19Enabled(policy)) return null;
    return false;
  }
  return isValidRunEnvelope(read.env);
}

// ORIGINAL-BUG P2-S07-R4-V01: GameData_isExistKGData @0x40cd0 tests MX_sdGetSize("at") >= 0; interrupted new-game deletion leaves zero-length header

/**
 * @param {Rop2SavesDeps} deps
 * @param {any} opts
 * @returns {boolean}
 */
export function isExistKGData(deps, opts = null) {
  const { ctx, runKey, readEnvelope } = deps;
  return checkExistKGDataEnv(readEnvelope(runKey), resolveRoP2PatchPolicy(opts?.policy ?? ctx.policy));
}

/**
 * @param {Rop2SavesDeps} deps
 * @returns {any}
 */
export function savesAdapterStatus(deps) {
  const { state, runKey, sobKey, keys } = deps;
  return {
    mounted: state.mounted,
    hasRun: hasRunSave(deps),
    keys: { runKey, sobKey, profileKey: keys.profileKey },
    sizes: { at: RUN_SAVE_BYTES, ia: ITEM_SAVE_BYTES, sob: OPTION_SAVE_BYTES },
  };
}

/* The stored "sob" option bytes + SMS byte with its read status, or a
 *  null sob when the record is absent/corrupt/unreadable. `raw` is the raw
 *  storage string (the rollback snapshot — one shared read). */
/**
 * @param {Rop2SavesDeps} deps
 * @returns {any}
 */
export function readStoredSobResult(deps) {
  const { sobKey, readEnvelopeResult } = deps;
  const read = readEnvelopeResult(sobKey);
  if (read.status !== 'ok') return { sob: null, status: read.status, env: read.env, raw: read.raw, decodeError: null };
  const env = read.env;
  if (!env || env.corrupt || env.format !== NATIVE_OPTION_FORMAT) {
    return { sob: null, status: 'corrupt', env, raw: read.raw, decodeError: null };
  }
  try { return { sob: decodeOptionSave(fromHex(env.sob)), status: 'ok', env, raw: read.raw, decodeError: null }; }
  catch (decodeError) { return { sob: null, status: 'corrupt', env, raw: read.raw, decodeError }; }
}

/* Shared stored profile+SOB read: under patched (`b19Enabled`), always reads
 *  both `profileKey` and `sobKey` so a transient throw on either store is
 *  never misclassified as absent. */
/**
 * @param {Rop2SavesDeps} deps
 * @param {any} policy
 * @returns {any}
 */
export function readStoredProfileState(deps, policy = deps.ctx.policy) {
  const { keys, readEnvelopeResult } = deps;
  const patched = b19Enabled(policy);
  const profileRead = patched ? readEnvelopeResult(keys.profileKey) : { status: 'absent', env: null, raw: null };
  const sobRead = readStoredSobResult(deps);
  const profile = patched ? parseValidProfileEnvelope(profileRead.env, keys.profileFormat) : null;
  const readError = sobRead.status === 'error' || (patched && profileRead.status === 'error');
  return {
    profileRead,
    profile,
    sobRead,
    sob: sobRead.sob,
    readError,
  };
}

/* The stored run envelope decoded — `{run, item}` halves each null when
 *  absent/unreadable (separate native files "at" / "ia"). */
/**
 * @param {Rop2SavesDeps} deps
 * @param {any} policy
 * @returns {any}
 */
export function readStoredRun(deps, policy = deps.ctx.policy) {
  const { runKey, readEnvelopeResult } = deps;
  const read = readEnvelopeResult(runKey);
  /** @type {any} */ const out = { run: null, item: null, pendingBagPickups: [], readStatus: read.status, env: read.env, raw: read.raw };
  if (read.status !== 'ok') return out;
  const env = read.env;
  if (!env || env.corrupt || env.format !== NATIVE_RUN_FORMAT) { out.readStatus = 'corrupt'; out.env = null; return out; }
  const activePolicy = resolveRoP2PatchPolicy(policy);
  try { if (typeof env.at === 'string' && env.at.length === RUN_SAVE_BYTES * 2) out.run = decodeRunSave(fromHex(env.at), /** @type {any} */ ({ policy: activePolicy })); } catch { out.run = null; }
  try { if (typeof env.ia === 'string' && env.ia.length === ITEM_SAVE_BYTES * 2) out.item = decodeItemSave(fromHex(env.ia)); } catch { out.item = null; }
  // ROP2-B18: web-only pending pickups only belong to a real active "at" run.
  out.pendingBagPickups = out.run ? validatedPendingBagPickups(env[PENDING_BAG_PICKUPS_FIELD], activePolicy) : [];
  return out;
}

/**
 * @param {Rop2SavesDeps} deps
 * @param {any} profileState
 * @param {any} sobEnv
 * @param {any} profileEnv
 * @param {boolean} patched
 * @returns {boolean}
 */
export function commitProfilePair(deps, profileState, sobEnv, profileEnv, patched) {
  const { sobKey, keys, writeEnvelopesWithRollback, writeEnvelope } = deps;
  if (patched) {
    return writeEnvelopesWithRollback([
      [sobKey, sobEnv, profileState.sobRead.raw],
      [keys.profileKey, profileEnv, profileState.profileRead.raw],
    ]);
  }
  return writeEnvelope(sobKey, sobEnv) && writeEnvelope(keys.profileKey, profileEnv);
}
