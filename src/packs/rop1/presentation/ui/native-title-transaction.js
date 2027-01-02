// @ts-check
/** Pure native title-transaction decisions (fresh/continue checkpoint identity).
 *
 * Contract input: `.analysis/opencode/native-title-main-menu-contract.md`
 * §§4-5 and `progress-save-native-contract.md` (loader6/-1/-2/-4, the
 * `xk` deletion boundary, the no-readable-checkpoint fresh fallback).
 * This module owns ONLY the pre-commit decisions of the title
 * fresh/continue transaction; the host owns loaders, session install,
 * painting, and notices. No DOM, no VM import, no storage writes except
 * through the injected `deleteSave` inside `planFreshReplacement` (the
 * single destructive boundary, executed only after staging + recheck).
 *
 * Represented identity is the exact serialized storage value (`raw`),
 * frozen at preview and rechecked byte-for-byte immediately before any
 * destructive commit and after any preparation. A payload change with
 * an equal slot AND an equal `savedAt` (same-millisecond rewrite)
 * still mismatches, so it can never be deleted under the old
 * confirmation. `savedAt` remains as a legacy fallback when `raw` was
 * not captured.
 */

import {
  MANUAL_SLOTS,
  QUICK_SLOT,
  deleteRunSlots,
  peekSave,
  slotKey,
} from '../../application/saves.js';

function requireStorage(/** @type {any} */ storage) {
  if (!storage || typeof storage.getItem !== 'function'
    || typeof storage.setItem !== 'function' || typeof storage.removeItem !== 'function') {
    throw new TypeError('native-title-transaction: injected storage with getItem/setItem/removeItem required');
  }
  return storage;
}

function requireFrozen(/** @type {any} */ frozen) {
  if (!frozen || typeof frozen !== 'object' || typeof frozen.slot !== 'string') {
    throw new TypeError('native-title-transaction: frozen checkpoint { slot, raw?, savedAt? } required');
  }
  return frozen;
}

/**
 * Exact serialized bytes currently stored for a slot (`null` when the
 * slot is empty). This is the collision-resistant identity material:
 * any payload rewrite changes these bytes even when `savedAt` collides.
 */
export function readSlotRaw(/** @type {any} */ storage, /** @type {any} */ slot) {
  requireStorage(storage);
  return storage.getItem(slotKey(slot));
}

/**
 * Revalidate a frozen represented checkpoint against live storage.
 * Returns `{ intact: true }` only when the live bytes are identical to
 * the frozen `raw`. Otherwise `{ intact: false, reason }` with
 * `missing` (slot now empty/unreadable), `changed` (bytes differ), or
 * `unreadable` (storage threw). A frozen record without `raw` falls
 * back to the legacy `savedAt` comparison.
 */
export function checkRepresentedIdentity(/** @type {any} */ frozen, /** @type {any} */ storage, /** @type {any} */ { fingerprint } = {}) {
  requireFrozen(frozen);
  requireStorage(storage);
  if (typeof frozen.raw === 'string') {
    let live = null;
    try {
      live = storage.getItem(slotKey(frozen.slot));
    } catch (error) {
      return { intact: false, reason: `unreadable: ${(/** @type {any} */ (error)).message}` };
    }
    if (live === null || live === undefined) return { intact: false, reason: 'missing' };
    if (live !== frozen.raw) return { intact: false, reason: 'changed' };
    return { intact: true };
  }
  let peeked = null;
  try {
    peeked = peekSave(storage, frozen.slot, { fingerprint });
  } catch (error) {
    return { intact: false, reason: `unreadable: ${(/** @type {any} */ (error)).message}` };
  }
  if (!peeked || !peeked.envelope || String(peeked.envelope.savedAt) !== String(frozen.savedAt ?? '')) {
    return { intact: false, reason: 'changed' };
  }
  return { intact: true };
}

/**
 * Continue decision for a frozen represented checkpoint.
 * `{ type: 'load', slot }` on full identity intactness, otherwise
 * `{ type: 'refresh', reason }` (host rebuilds the preview and requires
 * a renewed confirmation; nothing is deleted or loaded). Pack1 reports
 * an unreadable result without loading. A lazy
 * Storage resolver includes failure of the browser's Storage property.
 */
export function decideCheckpointContinue(/** @type {any} */ frozen, /** @type {any} */ storage, /** @type {any} */ { fingerprint, nativeReadFailure = false } = {}) {
  requireFrozen(frozen);
  let check;
  try {
    check = checkRepresentedIdentity(frozen, typeof storage === 'function' ? storage() : storage, { fingerprint });
  } catch (error) {
    if (!nativeReadFailure) throw error;
    check = { intact: false, reason: `unreadable: ${(/** @type {any} */ (error)).message}` };
  }
  // Approved ROP1-B56 (S15-V02): The APK loads the opening after a failed saved read; the port rejects it for retry.
  // NewGameSub_KeyPressed 0x5a268 and GameData_LoadGame 0x3bd08 -> 0x3be20.
  if (!check.intact) return { type: 'refresh', reason: check.reason };
  return { type: 'load', slot: frozen.slot };
}

/**
 * Continue decision for an empty origin (no checkpoint at preview).
 * Rescans live storage at confirm time:
 * - a newly present VALID record → `{ type: 'refresh', reason }`
 *   (truthful refresh + reconfirmation, never the stale fallback);
 * - no readable record → `{ type: 'fallback-fresh', reason? }` (native
 *   loader6/-2 fallback after explicit confirmation). Other packs can
 *   retain invalid-record rejection with nativeReadFailure:false.
 */
function scanCheckpointSlot(/** @type {any} */ args) {
  const { storage, slot, fingerprint } = args;
  let raw = null;
  try {
    raw = storage.getItem(slotKey(slot));
  } catch (error) {
    return { unreadable: true, reason: (/** @type {any} */ (error)).message, invalidReason: null, sawValid: false };
  }
  if (raw === null || raw === undefined) return { unreadable: false, reason: null, invalidReason: null, sawValid: false };
  let peeked = null;
  try {
    peeked = peekSave(storage, slot, { fingerprint });
  } catch (error) {
    return { unreadable: true, reason: (/** @type {any} */ (error)).message, invalidReason: null, sawValid: false };
  }
  if (!peeked || !peeked.ok || !peeked.envelope) {
    return { unreadable: false, reason: null, invalidReason: peeked?.reason ?? 'checkpoint data corrupt', sawValid: false };
  }
  return { unreadable: false, reason: null, invalidReason: null, sawValid: true };
}

export function decideNoCheckpointContinue(/** @type {any} */ storage, /** @type {any} */ { fingerprint, nativeReadFailure = true } = {}) {
  requireStorage(storage);
  let invalidReason = null;
  let sawValid = false;
  for (const slot of [...MANUAL_SLOTS, QUICK_SLOT]) {
    const scanned = scanCheckpointSlot({ storage, slot, fingerprint });
    if (scanned.unreadable) {
      return { type: nativeReadFailure ? 'fallback-fresh' : 'reject', reason: scanned.reason };
    }
    if (invalidReason === null && scanned.invalidReason !== null) invalidReason = scanned.invalidReason;
    if (scanned.sawValid) sawValid = true;
  }
  // NewGameSub_LoadFile 0x59da0 and GameData_LoadGame 0x3be20:
  // an unreadable record is no data, and explicit Continue selects map 105.
  if (invalidReason !== null && (!nativeReadFailure || !sawValid)) {
    return { type: nativeReadFailure ? 'fallback-fresh' : 'reject', reason: invalidReason };
  }
  if (sawValid) return { type: 'refresh', reason: 'new-checkpoint' };
  return { type: 'fallback-fresh' };
}

/**
 * Execute the staged fresh-replacement decision sequence with injected
 * dependencies: identity gate → `stageFreshSession()` (must validate a
 * replacement run WITHOUT touching live host state) → identity recheck
 * after preparation → delete of EVERY run slot.
 *
 * The delete covers all run slots, not just the represented one: native
 * keeps ONE `xk` checkpoint (GameData_SaveGame 0x3be64 sole caller
 * QuitMenu_ProcessSave 0x5b8d4), so NewGameSub_keyPressDelete 0x596fc
 * leaves no checkpoint behind (Continue shows 'no data',
 * NewGame_SetElementFunc(-1) defaults to row 0, _isFileExist 0x8f968).
 *
 * Returns `{ type: 'ready', stagedSession, slot }` after attempting the
 * delete; Pack1 also returns `deleteFailed: true` when it throws.
 * Otherwise returns `{ type: 'refresh', reason }`,
 * `{ type: 'prepare-failed', message }`, or
 * `{ type: 'delete-failed', message }`. Non-ready results guarantee no
 * destructive write ran inside this call (a throwing `deleteRunSlots`
 * leaves prior bytes to the throwing storage). The caller publishes
 * `stagedSession` only through the explicit deletion-acknowledgement
 * path, never automatically.
 */
export async function planFreshReplacement(/** @type {any} */ { frozen, storage, fingerprint, stageFreshSession, packId = 1 }) {
  requireFrozen(frozen);
  requireStorage(storage);
  if (typeof stageFreshSession !== 'function') {
    throw new TypeError('native-title-transaction: stageFreshSession() factory required');
  }
  const first = checkRepresentedIdentity(frozen, storage, { fingerprint });
  if (!first.intact) return { type: 'refresh', reason: first.reason };
  let stagedSession = null;
  try {
    stagedSession = await stageFreshSession();
  } catch (error) {
    return { type: 'prepare-failed', message: (/** @type {any} */ (error)).message };
  }
  if (!stagedSession || typeof stagedSession.snapshot !== 'function') {
    return { type: 'prepare-failed', message: 'staged session invalid' };
  }
  const second = checkRepresentedIdentity(frozen, storage, { fingerprint });
  if (!second.intact) return { type: 'refresh', reason: second.reason };
  try {
    deleteRunSlots(storage);
  } catch (error) {
    // Approved ROP1-B11: Pack1 still starts after acknowledgement, with a truthful deletion-failure popup.
    if (packId === 1) return { type: 'ready', stagedSession, slot: frozen.slot, deleteFailed: true };
    return { type: 'delete-failed', message: (/** @type {any} */ (error)).message };
  }
  return { type: 'ready', stagedSession, slot: frozen.slot };
}
