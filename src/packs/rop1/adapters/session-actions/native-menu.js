// @ts-check
/**
 * Native notebook owner creation, layer, and open/snapshot seams.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { createNativeMenu } from '../../presentation/ui/native-menu.js';
import { unlockedCharacters } from '../../application/player-actions.js';
import { rop1PolicyOf } from '../state.js';
import { docOf, minimapOf } from './shared.js';

/**
 * True when the notebook or minimap modal owns input.
 * @param {any} c
 * @returns {boolean}
 */
export function menuOrMinimapOpen(c) {
  return nativeMenuIsOpen(c) || minimapOf(c)?.isOpen?.() === true;
}

/* ===== Native notebook owner + layer ===== */

/**
 * Latest snapshot read by the native notebook owner (live unless halted).
 * @param {any} c
 * @returns {any}
 */
function menuSnapshotFor(c) {
  const state = c.state;
  return state.session.session && !state.session.halt
    ? state.session.session.snapshot()
    : state.session.lastSnap;
}

/** @param {any} c */
function menuPack1(c) {
  return c.state.session.session?.gamePack?.id === 1;
}

/**
 * Transfer recipients for the native notebook owner (empty on halt).
 * @param {any} c
 * @returns {any}
 */
function menuRecipientsOf(c) {
  try {
    const snap = menuSnapshotFor(c);
    const catalogs = c.state.assets.catalogs;
    if (!snap || !catalogs) return [];
    return unlockedCharacters(snap, catalogs);
  } catch {
    /* expected: a halting snapshot has no transfer recipients */
    return [];
  }
}

/**
 * A menu open/close/change invalidates the cached status panel signature.
 * @param {any} c
 * @returns {void}
 */
function markMenuUiDirty(c) {
  c.state.chrome.lastPanelSig = null;
  if (typeof c.api?.syncChrome === 'function') c.api.syncChrome();
}

/**
 * Live PatchPolicy facade for the native notebook owner. The menu keeps the
 * facade for its lifetime, so notebook gating follows the host policy exactly
 * like `rop1PatchEnabled` / `rop1FirePatch` at the other lane seams.
 * @param {any} c
 * @returns {any}
 */
function menuPolicyOf(c) {
  return {
    get mode() {
      return rop1PolicyOf(c)?.mode ?? 'patched';
    },
    isEnabled: /** @param {any} id @returns {boolean} */ (id) => rop1PolicyOf(c)?.isEnabled?.(id) === true,
    patchFired: /** @param {any} detail @returns {void} */ (detail) => {
      const policy = rop1PolicyOf(c);
      if (policy && typeof policy.patchFired === 'function') policy.patchFired(detail);
    },
  };
}

/**
 * Create the one native notebook owner for this host context and publish it on
 * `c.ports.nativeMenu` (the writer state for other lanes).
 * @param {any} c
 * @returns {any}
 */
export function ensureNativeMenu(c) {
  const existing = c?.ports?.nativeMenu;
  if (existing && typeof existing.isOpen === 'function' && typeof existing.snapshot === 'function') {
    return existing;
  }
  const menu = createNativeMenu({
    getSnapshot: () => menuSnapshotFor(c),
    isPack1: () => menuPack1(c),
    allowIngredientReselect: () => menuPack1(c),
    getCatalogs: () => c.state.assets.catalogs,
    getTransferRecipients: () => menuRecipientsOf(c),
    transferDraft: () => c.state.menu.transferDraft,
    onItemInitTemp: () => {
      c.state.menu.armedCombineSlot = null;
    },
    onOpen: () => markMenuUiDirty(c),
    onClose: () => markMenuUiDirty(c),
    onChange: () => markMenuUiDirty(c),
    patchPolicy: menuPolicyOf(c),
  });
  if (!c.ports || typeof c.ports !== 'object') c.ports = {};
  c.ports.nativeMenu = menu;
  return menu;
}

/** @param {any} c */
export function nativeMenuOf(c) {
  return ensureNativeMenu(c);
}

/** @param {any} c */
export function nativeMenuIsOpen(c) {
  return nativeMenuOf(c).isOpen() === true;
}

/** @param {any} c */
export function nativeMenuSnapshotOf(c) {
  return nativeMenuOf(c).snapshot();
}

/** @param {any} c */
export function ensureNativeMenuLayer(c) {
  const state = c.state.menu;
  if (state.nativeMenuLayer) return state.nativeMenuLayer;
  const frameWrap = c.dom?.frameWrap ?? c.state.dom?.frameWrap ?? null;
  const doc = docOf(c);
  if (!doc || !frameWrap) return null;
  const layer = doc.createElement('div');
  layer.id = 'native-menu-layer';
  layer.hidden = true;
  frameWrap.append(layer);
  state.nativeMenuLayer = layer;
  return layer;
}
