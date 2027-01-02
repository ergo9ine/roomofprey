// @ts-check
/**
 * Native-style run checkpoints over the real core APIs.
 *
 * The original keeps ONE current-run checkpoint (`xk`, overwritten by
 * both quick and manual saves) separate from the profile (`ot`). Run
 * data capture and strict validation live in the core
 * (`GameSession.exportCheckpoint` / `GameSession.importCheckpoint`);
 * this module owns ONLY the browser envelope: slot management, the
 * resource-hash fingerprint binding, host playtime/map-title wrapping,
 * and storage failure honesty. No transplant logic, no parallel bank
 * handling, no mid-event PC — restore always runs the saved map's
 * entry flow inside the core.
 *
 * Eligibility: stable room idle only (the core throws otherwise).
 * Storage is injected (localStorage-like), so roundtrips are
 * unit-testable; there is no cloud/upload path and no autosave.
 *
 * Browser-safe: no DOM, Audio, Buffer, process, or fs.
 */
import { CHECKPOINT_VERSION as CORE_CHECKPOINT_VERSION, GameSession } from './vm.js';
import { CATALOG_FORMAT } from '../../../resources/catalogs.js';

export const CHECKPOINT_FORMAT = 'roomofprey-checkpoint-v1';
export const CHECKPOINT_VERSION = 1;

/** Native compact inventory slots (core store; UI capacity display). */
export const CHECKPOINT_SLOTS = 15;

export const MANUAL_SLOTS = Object.freeze(['manual:0', 'manual:1', 'manual:2']);
export const QUICK_SLOT = 'quick:0';
export const SAVE_KEY_PREFIX = 'roomofprey.save.';

/**
 * Native single current-run checkpoint (`xk`, overwritten by both quick
 * and manual saves: GameData_SaveGame 0x3be64 has the single caller
 * QuitMenu_ProcessSave 0x5b8d4; deleted by NewGameSub_keyPressDelete
 * 0x596fc with _isFileExist 0x8f968 driving the no-data continue view).
 * The canonical browser key is QUICK_SLOT: quicksave and the Quit-tab
 * save both write it. MANUAL_SLOTS survive only as legacy read/migration
 * material and for the explicit ?inspect diagnostic manager
 * (listSaves); nothing else writes them.
 */
export const RUN_SLOT = QUICK_SLOT;
/** Every storage key that can hold a run checkpoint (canonical first). */
export const RUN_SLOTS = Object.freeze([QUICK_SLOT, ...MANUAL_SLOTS]);

/**
 * @param {any} slot
 */
export function slotKey(slot) {
  if (slot !== QUICK_SLOT && !MANUAL_SLOTS.includes(slot)) {
    throw new RangeError(`saves: unknown slot ${String(slot)}`);
  }
  return `${SAVE_KEY_PREFIX}${slot}`;
}

/**
 * Genuine resource fingerprint: cyrb53 over the ordered manifest record
 * identities (index, name, size, per-record sha256). Count-only
 * bindings are insufficient — different source bytes with identical
 * counts must not validate.
  * @param {any} manifestJson
 */
export function fingerprintOf(manifestJson) {
  const records = manifestJson?.records;
  if (!Array.isArray(records)) throw new TypeError('saves: manifest records required');
  const parts = [`schema:${manifestJson.schemaVersion ?? '?'}`];
  for (const record of records) {
    parts.push(`${record.index ?? '?'}|${record.name ?? ''}|${record.size ?? '?'}|${record.sha256 ?? '?'}`);
  }
  return `h53:${cyrb53(parts.join('\n')).toString(16)}`;
}

/**
 * cyrb53 hash (public-domain): deterministic hex string, pure JS.
 * @param {any} str
 */
export function cyrb53(str, seed = 0) {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0) * 4294967296 + (h1 >>> 0);
}

/**
 * Stable-room gate: error-free, no wait of any kind, empty queue, no
 * pending handoff or transition. Camera/minigame/loading/dialogue/
 * popup/select states all refuse. Mirrors the core export gate so the
 * UI can explain before calling (the core still validates).
  * @param {any} snapshot
 */
export function canSaveAt(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return { ok: false, reason: 'empty snapshot' };
  if (snapshot.error !== null) return { ok: false, reason: 'blocked session cannot be saved' };
  if (snapshot.wait !== null) return { ok: false, reason: `cannot save while ${snapshot.wait} waits` };
  if (Array.isArray(snapshot.queue) && snapshot.queue.length > 0) {
    return { ok: false, reason: 'cannot save while an event is in flight' };
  }
  if (snapshot.pendingRequest !== null && snapshot.pendingRequest !== undefined) {
    return { ok: false, reason: 'cannot save with a pending handoff' };
  }
  if (snapshot.pendingMapId !== null && snapshot.pendingMapId !== undefined) {
    return { ok: false, reason: 'cannot save during a map transition' };
  }
  return { ok: true, reason: null };
}

/**
 * @param {any} value
 * @param {any} label
 */
function checkMs(value, label, signed = false) {
  if (!Number.isFinite(value) || (!signed && value < 0)) {
    throw new TypeError(`saves: ${label} must be a ${signed ? 'finite' : 'non-negative'} ms number`);
  }
  return value;
}

export const NATIVE_FALLBACK_MAP_ID = 105;

/**
 * @param {Record<string, any>} options
 */
export function createEnvelope({ slot, kind, checkpoint, fingerprint = null, savedAt, playtimeMs = 0, mapTitle = null, gamePackId = 1 }) {
  if (!slot || !kind) throw new TypeError('saves: slot and kind required');
  if (!checkpoint || typeof checkpoint !== 'object' || checkpoint.kind !== 'room-checkpoint') {
    throw new TypeError('saves: core room checkpoint required');
  }
  return {
    format: CHECKPOINT_FORMAT,
    version: CHECKPOINT_VERSION,
    kind,
    slot,
    savedAt: savedAt ?? new Date().toISOString(),
    fingerprint: typeof fingerprint === 'string' ? fingerprint : null,
    catalogFormat: CATALOG_FORMAT,
    checkpointVersion: checkpoint.version ?? CHECKPOINT_VERSION,
    checkpoint,
    // GameData_SaveGame 0x3bf80..0x3bf94 retains signed PlaytimeForRank output.
    // Legacy envelopes are Pack1; keep other callers' unsigned validation.
    ...(gamePackId !== 1 ? { gamePackId } : {}),
    playtimeMs: checkMs(playtimeMs, 'playtimeMs', gamePackId === 1),
    mapTitle,
  };
}

/**
 * Validate an envelope without touching the live session.
 * Native GameData_LoadGame 0x3bcdc has no asset/manifest hash or catalogFormat check:
 * only a short read rejects. The port retains fingerprint/catalogFormat on the
 * envelope for provenance, but NEVER invalidates a save on asset-hash change.
  * @param {any} envelope
  * @param {Record<string, any>} [options]
 */
export function validateEnvelope(envelope, { fingerprint: _fingerprint } = {}) {
  if (envelope === null || typeof envelope !== 'object') {
    return { ok: false, reason: 'not a save object' };
  }
  if (envelope.format === 'roomofprey-save-v1') {
    return { ok: false, reason: 'older snapshot format is not restored; checkpoints resume via map entry' };
  }
  if (envelope.format !== CHECKPOINT_FORMAT) {
    return { ok: false, reason: `bad format ${String(envelope.format)}` };
  }
  if (envelope.version !== CHECKPOINT_VERSION) {
    return { ok: false, reason: `incompatible checkpoint version ${String(envelope.version)}` };
  }
  const reason = checkpointPayloadProblem(envelope);
  if (reason !== null) return { ok: false, reason };
  return { ok: true, reason: null };
}

/** @param {any} envelope @returns {string | null} */
function checkpointPayloadProblem(envelope) {
  const checkpoint = envelope.checkpoint;
  if (!checkpoint || typeof checkpoint !== 'object' || checkpoint.kind !== 'room-checkpoint') {
    return 'checkpoint payload corrupt';
  }
  if (checkpoint.version !== CORE_CHECKPOINT_VERSION) {
    return `incompatible core checkpoint version ${String(checkpoint.version)}`;
  }
  if (!Number.isInteger(checkpoint.mapId) || !Number.isInteger(checkpoint.route)) {
    return 'checkpoint payload corrupt';
  }
  if (!Number.isFinite(envelope.playtimeMs)
    || ((envelope.gamePackId ?? 1) !== 1 && envelope.playtimeMs < 0)) {
    return 'checkpoint playtime corrupt';
  }
  return null;
}

/**
 * Migrate an existing checkpoint envelope (e.g. from older formats or asset revisions).
 * Normalizes format, catalogFormat, and fingerprint without invalidating the player's run.
 */
/** @param {any} rawEnvelope @returns {number} */
function migratedPlaytimeMs(rawEnvelope) {
  if (typeof rawEnvelope.playtimeMs !== 'number') return 0;
  return (rawEnvelope.gamePackId ?? 1) === 1
    ? rawEnvelope.playtimeMs
    : Math.max(0, rawEnvelope.playtimeMs);
}

/**
 * @param {any} rawEnvelope
 */
export function migrateCheckpointEnvelope(rawEnvelope, { targetFingerprint = null } = {}) {
  if (!rawEnvelope || typeof rawEnvelope !== 'object') return null;
  const checkpoint = rawEnvelope.checkpoint;
  if (!checkpoint || typeof checkpoint !== 'object') return null;
  return {
    format: CHECKPOINT_FORMAT,
    version: CHECKPOINT_VERSION,
    kind: rawEnvelope.kind ?? 'quick',
    slot: rawEnvelope.slot ?? RUN_SLOT,
    savedAt: rawEnvelope.savedAt ?? new Date().toISOString(),
    fingerprint: targetFingerprint ?? rawEnvelope.fingerprint ?? null,
    catalogFormat: CATALOG_FORMAT,
    checkpointVersion: checkpoint.version ?? CHECKPOINT_VERSION,
    checkpoint: { ...checkpoint },
    ...(rawEnvelope.gamePackId != null && rawEnvelope.gamePackId !== 1 ? { gamePackId: rawEnvelope.gamePackId } : {}),
    playtimeMs: migratedPlaytimeMs(rawEnvelope),
    mapTitle: rawEnvelope.mapTitle ?? null,
  };
}

/**
 * Persist a run checkpoint. The core captures and gates the run data;
 * `timerRemainingMs` is the host clock's remaining duration (never a
 * wall-clock deadline). Returns { envelope, key }.
  * @param {any} storage
  * @param {any} slot
  * @param {any} session
  * @param {Record<string, any>} [options]
 */
export function saveGame(storage, slot, session, { fingerprint, kind, timerRemainingMs = 0, playtimeMs = 0, mapTitle = null } = {}) {
  requireStorage(storage);
  const key = slotKey(slot);
  if (!session || typeof session.exportCheckpoint !== 'function') {
    throw new TypeError('saves: GameSession required');
  }
  const gate = canSaveAt(session.snapshot());
  if (!gate.ok) throw new Error(`saves: ${gate.reason}`);
  const checkpoint = session.exportCheckpoint({ timerRemainingMs: checkMs(timerRemainingMs, 'timerRemainingMs') });
  const envelope = createEnvelope({
    slot,
    kind: kind ?? (slot.startsWith('quick') ? 'quick' : 'manual'),
    checkpoint,
    fingerprint,
    gamePackId: session.gamePack?.id ?? 1,
    playtimeMs,
    mapTitle: mapTitle ?? null,
  });
  try {
    storage.setItem(key, JSON.stringify(envelope));
  } catch (error) {
    throw new Error(`saves: storage write failed, prior checkpoint kept: ${/** @type {any} */ (error).message}`, { cause: error });
  }
  return { envelope, key };
}

/**
 * Read + validate a slot without touching the live session (null when empty).
 * @param {any} storage
 * @param {any} slot
 * @param {Record<string, any>} [options]
 */
export function peekSave(storage, slot, { fingerprint } = {}) {
  requireStorage(storage);
  const key = slotKey(slot);
  const raw = storage.getItem(key);
  if (raw === null || raw === undefined) return null;
  let envelope;
  try {
    envelope = JSON.parse(raw);
  } catch {
    /* expected: corrupt non-JSON save payloads report invalid envelope */
    return { ok: false, reason: 'checkpoint data corrupt (not JSON)', key, envelope: null };
  }
  const check = validateEnvelope(envelope, { fingerprint });
  return { ...check, key, envelope: check.ok ? envelope : null, raw: check.ok ? null : envelope };
}

/**
 * Restore a checkpoint into a NEW session. Strict core validation runs
 * first (malformed payloads throw and the live session is untouched);
 * the saved map then reloads through its normal entry flow. Returns
 * { session, timerRemainingMs, playtimeMs, mapTitle, routeFlag, mapId }.
 * If fallbackToNewGame is true and the slot is corrupt/empty, mirrors native
 * GameData_LoadGame 0x3bcdc failure branch (0x3be20: _mapToLoad = 105,
 * LoadFrame_Process case 6 zeroes banks and enters opening map 105).
  * @param {any} storage
  * @param {any} slot
  * @param {any} context
  * @param {Record<string, any>} [options]
 */
export function loadGame(storage, slot, context, { fingerprint, fallbackToNewGame = false, deferLoader = false } = {}) {
  requireStorage(storage);
  const peeked = peekSave(storage, slot, { fingerprint });
  if (peeked === null || !peeked.ok) {
    if (fallbackToNewGame) {
      const session = new GameSession({ ...context, clearCount: 0 });
      session.startNewGame({ deferLoader });
      return {
        session,
        timerRemainingMs: 0,
        playtimeMs: 0,
        mapTitle: null,
        routeFlag: 0,
        mapId: NATIVE_FALLBACK_MAP_ID,
        fallback: true,
      };
    }
    if (peeked === null) throw new Error(`saves: slot ${slot} is empty`);
    throw new Error(`saves: ${peeked.reason}`);
  }
  const envelope = peeked.envelope;
  const session = GameSession.importCheckpoint(envelope.checkpoint, { ...context, deferLoader });
  return {
    session,
    timerRemainingMs: envelope.checkpoint.timerRemainingMs ?? 0,
    playtimeMs: envelope.playtimeMs ?? 0,
    mapTitle: envelope.mapTitle ?? null,
    routeFlag: envelope.checkpoint.route,
    mapId: envelope.checkpoint.mapId,
  };
}

/**
 * @param {any} storage
 * @param {any} slot
 */
export function deleteSave(storage, slot) {
  requireStorage(storage);
  storage.removeItem(slotKey(slot));
}

/**
 * Delete EVERY run checkpoint slot (native NewGameSub_keyPressDelete
 * 0x596fc leaves no checkpoint: Continue shows 'no data' and
 * NewGame_SetElementFunc(-1) defaults to row 0). Used by the
 * fresh-replacement commit; invalid/corrupt run records are removed
 * just like valid ones (the confirmed deletion owns the boundary).
 * Returns the removed storage keys.
  * @param {any} storage
 */
export function deleteRunSlots(storage) {
  requireStorage(storage);
  const removed = [];
  for (const slot of RUN_SLOTS) {
    storage.removeItem(slotKey(slot));
    removed.push(slotKey(slot));
  }
  return removed;
}

/**
 * One-time legacy adoption toward the single `xk` slot. The newest
 * valid record across all run slots (canonical + legacy manual:*) is
 * adopted verbatim as the canonical RUN_SLOT bytes; legacy manual keys
 * are then removed. Later calls are no-ops (no legacy keys remain).
 * Invalid/corrupt legacy records are never adopted (and never deleted
 * here: corruption still rejects loudly at confirm time). Returns
 * `{ migrated, slot }` with `slot` always RUN_SLOT, or
 * `{ migrated: false, slot: null }` when no valid run record exists.
 */
/** @param {any} storage @param {any} slot @param {any} fingerprint @returns {any} */
function legacySlotCandidate(storage, slot, fingerprint) {
  let raw = null;
  try {
    raw = storage.getItem(slotKey(slot));
  } catch {
    return null;
  }
  if (raw === null || raw === undefined) return null;
  let peeked = null;
  try {
    peeked = peekSave(storage, slot, { fingerprint });
  } catch {
    return null;
  }
  if (!peeked || !peeked.ok || !peeked.envelope) return null;
  return { slot, savedAt: String(peeked.envelope.savedAt ?? ''), raw };
}

/** @param {any} storage @returns {void} */
function removeManualSlotKeys(storage) {
  for (const slot of MANUAL_SLOTS) {
    try {
      storage.removeItem(slotKey(slot));
    } catch {
      /* expected: removal is best-effort per key; the adopted canonical bytes above already decide the single checkpoint */
    }
  }
}

/**
 * @param {any} storage
 * @param {Record<string, any>} [options]
 */
export function migrateLegacyRunSlots(storage, { fingerprint } = {}) {
  requireStorage(storage);
  let best = null;
  for (const slot of RUN_SLOTS) {
    const candidate = legacySlotCandidate(storage, slot, fingerprint);
    if (!candidate) continue;
    if (!best || candidate.savedAt > best.savedAt) best = candidate;
  }
  if (!best) return { migrated: false, slot: null };
  if (best.slot !== RUN_SLOT) {
    storage.setItem(slotKey(RUN_SLOT), best.raw);
  }
  removeManualSlotKeys(storage);
  return { migrated: best.slot !== RUN_SLOT, slot: RUN_SLOT };
}

/**
 * Slot overview for the load menu (never throws on corrupt entries).
 * @param {any} storage
 * @param {Record<string, any>} [options]
 */
export function listSaves(storage, { fingerprint } = {}) {
  requireStorage(storage);
  return [...MANUAL_SLOTS, QUICK_SLOT].map((slot) => {
    const peeked = peekSave(storage, slot, { fingerprint });
    if (peeked === null) return { slot, state: 'empty' };
    if (!peeked.ok) return { slot, state: 'invalid', reason: peeked.reason };
    return {
      slot,
      state: 'ready',
      kind: peeked.envelope.kind,
      savedAt: peeked.envelope.savedAt,
      mapId: peeked.envelope.checkpoint.mapId,
      mapTitle: peeked.envelope.mapTitle ?? null,
    };
  });
}

/**
 * @param {any} storage
 */
function requireStorage(storage) {
  if (!storage || typeof storage.getItem !== 'function'
    || typeof storage.setItem !== 'function' || typeof storage.removeItem !== 'function') {
    throw new TypeError('saves: injected storage with getItem/setItem/removeItem required');
  }
  return storage;
}
