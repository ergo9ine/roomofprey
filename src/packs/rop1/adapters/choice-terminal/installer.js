// @ts-check
/**
 * Pack-1 choice-terminal lane installer: builds choice/terminal/acquire APIs and disposes host state.
 */

import { registerRop1LaneApi } from '../state.js';
import { createChoiceTerminalHost } from './shared-host.js';
import {
  ensureNativeChoiceLayer,
  choiceResumeDue,
  detachChoiceOwner,
  syncChoiceOwner,
  syncNativeChoiceLayer,
} from './choice-owner.js';
import {
  choiceOwnerLive,
  choiceSelectRow,
  choiceConfirmRow,
  queueNativeChoicePoint,
  queueNativeChoiceRow,
  consumeNativeChoicePoint,
  handleChoiceKey,
  choiceTapRow,
  resolveChoiceArt,
  probeChoiceDrawable,
  choiceReceiptCurrent,
} from './choice-input.js';
import {
  terminalNoteSessionRef,
  destroyTerminalGo,
  destroyTerminalCredits,
  destroyTerminalPresentations,
  terminalOwnsCanvas,
  hasTypedTerminalPending,
  terminalBlocksSessionReplacement,
  currentTerminalIdentity,
  pushTerminalReceipt,
  closeRankingOverlay,
  closeExitOverlay,
} from './terminal-state.js';
import {
  resolveGameOverAssets,
  ensureGameOverOwner,
  ensureCreditsOwner,
} from './terminal-owners.js';
import {
  retryGameOverOwner,
  stepGameOverOwner,
  drainGameOverCompletion,
} from './gameover-step.js';
import {
  retryCreditsOwner,
  stepCreditsOwner,
  drainCreditsCompletion,
} from './credits-step.js';
import {
  openRankingOverlay,
  paintRankingOverlay,
  routeRankingKey,
} from './ranking.js';
import { openExitOverlay } from './exit.js';
import {
  ensureAcquireLayer,
  sessionAcquireModel,
  acquireModelForPopup,
  acquireModelKey,
  retireAcquireMount,
  syncAcquireLayer,
  ackMenuAcquire,
} from './acquire.js';

/* ===== Installer ===== */

/** @param {any} h */
function disposeChoiceTerminalHost(h) {
  detachChoiceOwner(h);
  destroyTerminalPresentations(h, 'dispose');
  closeRankingOverlay(h, 'dispose');
  closeExitOverlay(h, 'dispose');
  retireAcquireMount(h);
  const state = h.c.state;
  state.acquire.menuAcquireQueue = [];
  state.acquire.menuAcquireGen += 1;
  state.terminal.terminalInternalCompleting = false;
}

/** @param {any} h */
function buildChoiceLaneApi(h) {
  return {
    ensureNativeChoiceLayer: () => ensureNativeChoiceLayer(h),
    choiceResumeDue: /** @type {(tick: any, phase: any, ownerId: any, packId: any) => any} */ ((tick, phase, ownerId, packId) => choiceResumeDue(tick, phase, ownerId, packId)),
    detachChoiceOwner: () => detachChoiceOwner(h),
    choiceOwnerLive: () => choiceOwnerLive(h),
    syncChoiceOwner: () => syncChoiceOwner(h),
    syncNativeChoiceLayer: () => syncNativeChoiceLayer(h),
    choiceSelectRow: /** @type {(index: any, expectedId: any) => any} */ ((index, expectedId) => choiceSelectRow(h, index, expectedId)),
    choiceConfirmRow: /** @type {(index: any, expectedId: any) => any} */ ((index, expectedId) => choiceConfirmRow(h, index, expectedId)),
    queueNativeChoicePoint: /** @type {(x: any, y: any) => any} */ ((x, y) => queueNativeChoicePoint(h, x, y)),
    queueNativeChoiceRow: /** @type {(index: any, expectedId: any) => any} */ ((index, expectedId) => queueNativeChoiceRow(h, index, expectedId)),
    consumeNativeChoicePoint: () => consumeNativeChoicePoint(h),
    handleChoiceKey: /** @type {(action: any) => any} */ ((action) => handleChoiceKey(h, action)),
    choiceTapRow: /** @type {(ctrlSnap: any, x: any, y: any, policy: any) => any} */ ((ctrlSnap, x, y, policy) => choiceTapRow(ctrlSnap, x, y, policy)),
    resolveChoiceArt: () => resolveChoiceArt(h),
    probeChoiceDrawable: /** @type {(targetRenderer: any, assets: any) => any} */ ((targetRenderer, assets) => probeChoiceDrawable(targetRenderer, assets)),
    choiceReceiptCurrent: /** @type {(owner: any, phase: any, selection: any, token: any) => any} */ ((owner, phase, selection, token) => choiceReceiptCurrent(h, owner, phase, selection, token)),
  };
}

/** @param {any} h */
function buildTerminalLaneApi(h) {
  return {
    terminalNoteSessionRef: /** @type {(ref: any) => any} */ ((ref) => terminalNoteSessionRef(h, ref)),
    destroyTerminalGo: /** @type {(reason: any) => any} */ ((reason) => destroyTerminalGo(h, reason)),
    destroyTerminalCredits: /** @type {(reason: any) => any} */ ((reason) => destroyTerminalCredits(h, reason)),
    destroyTerminalPresentations: /** @type {(reason: any) => any} */ ((reason) => destroyTerminalPresentations(h, reason)),
    terminalOwnsCanvas: () => terminalOwnsCanvas(h),
    hasTypedTerminalPending: () => hasTypedTerminalPending(h),
    terminalBlocksSessionReplacement: () => terminalBlocksSessionReplacement(h),
    currentTerminalIdentity: () => currentTerminalIdentity(h),
    pushTerminalReceipt: /** @type {(receipt: any) => any} */ ((receipt) => pushTerminalReceipt(h, receipt)),
    closeRankingOverlay: /** @type {(reason: any) => any} */ ((reason) => closeRankingOverlay(h, reason)),
    closeExitOverlay: /** @type {(reason: any) => any} */ ((reason) => closeExitOverlay(h, reason)),
    resolveGameOverAssets: /** @type {(kind: any) => any} */ ((kind) => resolveGameOverAssets(h, kind)),
    ensureGameOverOwner: /** @type {(options: any) => any} */ ((options) => ensureGameOverOwner(h, options)),
    ensureCreditsOwner: () => ensureCreditsOwner(h),
    retryGameOverOwner: /** @type {(now: any, owner: any) => any} */ ((now, owner) => retryGameOverOwner(h, now, owner)),
    stepGameOverOwner: /** @type {(now: any, sharedFrame: any) => any} */ ((now, sharedFrame) => stepGameOverOwner(h, now, sharedFrame)),
    drainGameOverCompletion: () => drainGameOverCompletion(h),
    retryCreditsOwner: /** @type {(now: any, owner: any) => any} */ ((now, owner) => retryCreditsOwner(h, now, owner)),
    stepCreditsOwner: /** @type {(now: any, sharedFrame: any) => any} */ ((now, sharedFrame) => stepCreditsOwner(h, now, sharedFrame)),
    drainCreditsCompletion: () => drainCreditsCompletion(h),
    openRankingOverlay: () => openRankingOverlay(h),
    paintRankingOverlay: /** @type {(token: any) => any} */ ((token) => paintRankingOverlay(h, token)),
    openExitOverlay: () => openExitOverlay(h),
    routeRankingKey: /** @type {(event: any) => any} */ ((event) => routeRankingKey(h, event)),
  };
}

/** @param {any} h */
function buildAcquireLaneApi(h) {
  return {
    ensureAcquireLayer: () => ensureAcquireLayer(h),
    sessionAcquireModel: () => sessionAcquireModel(h),
    acquireModelForPopup: /** @type {(popup: any) => any} */ ((popup) => acquireModelForPopup(h, popup)),
    acquireModelKey: /** @type {(model: any) => any} */ ((model) => acquireModelKey(model)),
    retireAcquireMount: () => retireAcquireMount(h),
    syncAcquireLayer: () => syncAcquireLayer(h),
    ackMenuAcquire: /** @type {(expectedGen: any, expectedItem: any) => any} */ ((expectedGen, expectedItem) => ackMenuAcquire(h, expectedGen, expectedItem)),
  };
}

/** @param {any} h */
function buildChoiceTerminalApi(h) {
  return Object.assign(buildChoiceLaneApi(h), buildTerminalLaneApi(h), buildAcquireLaneApi(h));
}

/**
 * Install the Pack-1 choice/terminal lane on the shared host context.
 * Registers the original app.js seam names on `c.api` and one cleanup that
 * detaches every owner/layer this lane created.
 * @param {any} c
 * @returns {any}
 */
export function installRop1ChoiceTerminalLane(c) {
  if (!c || typeof c !== 'object') return null;
  const host = createChoiceTerminalHost(c);
  registerRop1LaneApi(c, buildChoiceTerminalApi(host));
  if (typeof c.addCleanup === 'function') c.addCleanup(() => disposeChoiceTerminalHost(host));
  return c.api ?? null;
}
