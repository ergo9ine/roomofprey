// @ts-check
/** Pack-4 boot storage seams: the stored-record installs `boot.js` runs at
 *  boot time (Common overlay, Cash default, costume bank). */

import { PROFILE_VERSION } from '../../../platform/classic/profile.js';
import { safeBrowserStorage } from '../../../storage/safe-storage.js';
import {
  loadRoP4Profile, loadRoP4KGame, loadRoP4Cash, loadRoP4CashHave, saveRoP4Cash, loadRoP4Costume,
} from '../application/save.js';

/** @param {any} store @returns {any} */
export function storageOf(store) {
  return safeBrowserStorage(store);
}

/** @param {any} ctx @param {any} store @returns {any} */
export function applyStoredCommon(ctx, store) {
  const session = ctx.session;
  let prof = null;
  try {
    prof = loadRoP4Profile(store);
  } catch { return false; }
  if (!prof || prof.via !== 'profile') return false;
  try {
    if (prof.common !== null) {
      session.installRoP4Common(prof.common);
      return true;
    }
    if (prof.endings.some((v) => v !== 0)) {
      session.importRoP4Profile({ version: PROFILE_VERSION, options: [...session.profile.options], endings: prof.endings });
      return true;
    }
  } catch { return false; }
  return false;
}

/** @param {any} ctx @param {any} store @param {any} slot @param {any} _ @returns {any} */
export function applyStoredKGame(ctx, store, slot, { keepEmbedded = false } = {}) {
  const session = ctx.session;
  let rec = null;
  try { rec = loadRoP4KGame(store, { slot }); } catch { rec = null; }
  if (rec === null && keepEmbedded) return false;
  session.installKGame4Record(rec);
  return rec !== null;
}

/** @param {any} ctx @param {any} store @returns {any} */
export function applyStoredCash(ctx, store) {
  const session = ctx.session;
  let rec = null;
  let have = null;
  try { rec = store ? loadRoP4Cash(store) : null; } catch { rec = null; }
  try { have = rec !== null && store ? loadRoP4CashHave(store) : null; } catch { have = null; }
  const fresh = session.installCash4(rec, rec === null ? null : (have ?? new Array(35).fill(0)));
  if (fresh && store) {
    try { saveRoP4Cash(store, session.cashBytes4(), { have: session.cashHave4() }); } catch { /* expected: an unwritable device keeps the in-memory default */ }
  }
  return fresh;
}

/** @param {any} ctx @param {any} store @returns {any} */
export function applyStoredCostume(ctx, store) {
  const session = ctx.session;
  let rec = null;
  try { rec = store ? loadRoP4Costume(store) : null; } catch { rec = null; }
  session.installCostume4(rec);
  return rec !== null;
}

/** @param {any} ctx @returns {any} */
export function initStorageSeams(ctx) {
  try {
    const bootStore = storageOf(ctx.storage);
    if (bootStore) applyStoredCommon(ctx, bootStore);
  } catch { /* expected: a fresh device keeps the zero record */ }
  try {
    applyStoredCash(ctx, storageOf(ctx.storage));
  } catch { /* expected: a device without storage keeps the in-memory default */ }
}
