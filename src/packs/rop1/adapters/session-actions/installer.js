// @ts-check
/**
 * Session-actions lane installer.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { selectedControlId } from '../../presentation/ui/native-title-menu.js';
import { createRop1HostState, registerRop1LaneApi } from '../state.js';
import { createSessionActionsHost } from './shared.js';
import { ensureNativeMenu, ensureNativeMenuLayer, nativeMenuIsOpen, nativeMenuOf, nativeMenuSnapshotOf } from './native-menu.js';
import { armUseSlotAction, chooseOptionAction, dismissPopupOfTypeAction, showItemDetailAction } from './popup-actions.js';
import { cancelTransferAction, clearLocalArmingAction, confirmTransferAction, probeRoomEdgeAction, selectCharUseAction, startTransferAction } from './transfer-actions.js';
import { combineStepAction, disassembleSlotAction, stampMenuPaintIdentityAction } from './combine-actions.js';
import { paintSessionAcquisitionOverlayAction } from './acquisition.js';
import { saveToSlotAction, swapSessionAction } from './saves.js';

/* ===== Installer ===== */

/**
 * Browser-safe default warning sink (hosts may override via `c.ports.warn`).
 * @param {...any} args
 * @returns {void}
 */
function defaultWarn(...args) {
  const target = globalThis.console;
  if (!target || typeof target.warn !== 'function') return;
  target.warn(...args);
}

/**
 * Install the Pack-1 session-actions lane on the shared host context.
 * @param {any} c
 * @returns {any}
 */
export function installRop1SessionActionsLane(c) {
  if (!c || typeof c !== 'object') return null;
  if (!c.state) {
    c.state = createRop1HostState({ dom: c.dom, patchPolicy: c.patchPolicy ?? c.policy ?? null });
  }
  if (!c.dom) c.dom = c.state.dom;
  if (!c.ports || typeof c.ports !== 'object') c.ports = {};
  if (!c.api || typeof c.api !== 'object') c.api = Object.create(null);
  const host = createSessionActionsHost(c);
  ensureNativeMenu(c);
  registerRop1LaneApi(c, {
    nativeMenu: () => nativeMenuOf(c),
    ensureNativeMenuLayer: () => ensureNativeMenuLayer(c),
    nativeMenuIsOpen: () => nativeMenuIsOpen(c),
    nativeMenuSnapshot: () => nativeMenuSnapshotOf(c),
    chooseOption: /** @param {any} index */ (index) => chooseOptionAction(host, index),
    dismissPopupOfType: /** @param {any} type */ (type) => dismissPopupOfTypeAction(host, type),
    showItemDetail: /** @param {any} slot */ (slot) => showItemDetailAction(host, slot),
    armUseSlot: /** @param {any} slot */ (slot) => armUseSlotAction(host, slot),
    startTransfer: /** @param {any} slot */ (slot) => startTransferAction(host, slot),
    confirmTransfer: /** @param {any} row */ (row) => confirmTransferAction(host, row),
    cancelTransfer: () => cancelTransferAction(host),
    clearLocalArming: () => clearLocalArmingAction(host),
    selectCharUse: /** @param {any} row */ (row) => selectCharUseAction(host, row),
    probeRoomEdge: () => probeRoomEdgeAction(host),
    combineStep: /** @param {any} slot */ (slot) => combineStepAction(host, slot),
    disassembleSlot: /** @param {any} slot */ (slot) => disassembleSlotAction(host, slot),
    stampMenuPaintIdentity: () => stampMenuPaintIdentityAction(host),
    paintSessionAcquisitionOverlay: /** @param {any} token */ (token) => paintSessionAcquisitionOverlayAction(host, token),
    saveToSlot: /** @param {any} slot @param {any} options @param {any} keyEvent */ (slot, options, keyEvent) => saveToSlotAction(host, slot, options, keyEvent),
    swapSession: /** @param {any} next @param {any} options */ (next, options) => swapSessionAction(host, next, options),
    selectedControlId,
    warn: /** @param {...any} args */ (...args) => {
      const sink = c?.ports?.warn;
      (typeof sink === 'function' ? sink : defaultWarn)(...args);
    },
  });
  return c.api ?? null;
}
