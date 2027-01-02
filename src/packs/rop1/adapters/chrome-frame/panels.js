// @ts-check
/**
 * Pack-1 panel signature and DOM panel sync: splash/title/game panels, minimap panel, profile and save slots.
 */

import { unlockedEndingIds } from '../../../../storage/profile.js';
import { listSaves } from '../../application/saves.js';
import {
  describeChoice,
  describeCharacters,
  describeInventory,
  describeKeywords,
  describePendingRequest,
  describePopup,
  describeProfile,
  describeSaveSlots,
  describeTransfer,
  mountCharacters,
  mountChoice,
  mountInventory,
  mountKeywords,
  mountPopup,
  mountPendingRequest,
  mountProfile,
  mountSaveSlots,
  mountTransfer,
} from '../../presentation/ui/panels.js';
import { shouldShowEvidencePanels } from '../../presentation/ui/evidence-panels.js';
import { isInspectMode } from '../state.js';
import {
  elementOf,
  docOf,
  searchOf,
  minimapIsOpen,
  minimapPlan,
  closeMinimap,
  nativeMenuSnapshot,
  terminalOwnsCanvas,
  logHostError,
} from './shared.js';

/* ------------------------------------------------------------------ *
 * Panel signature and panel mounting
 * ------------------------------------------------------------------ */

/** @param {any} c @returns {any} */
export function currentProfileSafe(c) {
  try {
    if (typeof c?.api?.currentProfile === 'function') return c.api.currentProfile();
    return c?.state?.session?.profile ?? null;
  } catch {
    return null;
  }
}

/** @param {any} c @returns {any} */
export function safePopupModel(c) {
  try {
    return describePopup(c?.state?.session?.lastSnap ?? null, c?.state?.assets?.catalogs ?? null);
  } catch {
    return null;
  }
}

/** Cheap pre-paint availability gate (manifest + sprite presence, no decode).
 * @param {any} c
 */
export function nativeMenuArtAvailable(c) {
  const assets = c?.state?.assets ?? null;
  const manifest = assets?.manifest ?? null;
  const sprites = assets?.sprites ?? null;
  const recordByName = manifest?.recordByName ?? null;
  if (!recordByName || typeof recordByName.has !== 'function' || !sprites || typeof sprites.has !== 'function') {
    return false;
  }
  for (const name of ['p/RMGM', 'p/RMNI', 'p/RMNT', 'p/RMI', 'p/RMGC', 'c/RPT1', 's/RMNO']) {
    if (!recordByName.has(name)) return false;
  }
  return sprites.has('s/RCNO');
}

/** Snapshot fields of the panel signature (identity-affecting VM mirrors).
 * @param {any} snap
 */
function panelSnapshotSignature(snap) {
  return [
    snap?.mapId ?? null, snap?.wait ?? null, snap?.funcId ?? null, snap?.pc ?? null,
    snap?.popup ?? null, snap?.select ?? null, snap?.pendingRequest ?? null,
    snap?.inventory ?? null, snap?.useData ?? null, snap?.switches ?? null,
  ];
}

/** World/timer fields of the panel signature.
 * @param {any} snap
 */
function panelWorldSignature(snap) {
  return [
    snap?.timer ?? null, snap?.bgImageId ?? null, snap?.bgInvertCount ?? null,
    snap?.doors ?? null, snap?.zones ?? null,
  ];
}

/** Screen/session fields of the panel signature.
 * @param {any} c
 */
function panelScreenSignature(c) {
  const state = c?.state ?? null;
  const screen = state?.screen ?? null;
  const session = state?.session ?? null;
  return [screen?.screen ?? 'loading', session?.paused === true, session?.halt?.message ?? null];
}

/** Minigame fields of the panel signature.
 * @param {any} c
 */
function panelMinigameSignature(c) {
  const mg = c?.state?.minigame?.mg ?? null;
  return [mg?.id ?? null, mg?.miniPaused ?? null];
}

/** Menu/profile fields of the panel signature.
 * @param {any} c
 * @param {any} profile
 */
function panelMenuSignature(c, profile) {
  const menu = c?.state?.menu ?? null;
  return [profile ? unlockedEndingIds(profile) : null, menu?.transferDraft ?? null, menu?.useCursorArmed === true];
}

/** Minimap/native-menu fields of the panel signature.
 * @param {any} c
 */
function panelLayerSignature(c) {
  const api = c?.api ?? null;
  const acquire = c?.state?.acquire ?? null;
  return [
    minimapIsOpen(c), minimapPlan(c)?.titles ?? null,
    nativeMenuSnapshot(c), api?.secondarySignature?.() ?? null,
    acquire?.menuAcquireQueue?.length ?? 0,
  ];
}

/** Panel signature: remount DOM panels only when visible state changes.
 * @param {any} [c]
 * @returns {string | null}
 */
export function panelSignature(c = null) {
  if (!c?.state?.assets?.catalogs) return null;
  const snap = c?.state?.session?.lastSnap ?? null;
  const profile = c?.state?.session?.profile ?? null;
  return JSON.stringify([
    ...panelScreenSignature(c),
    ...panelMinigameSignature(c),
    ...panelMenuSignature(c, profile),
    ...panelLayerSignature(c),
    ...panelSnapshotSignature(snap),
    ...panelWorldSignature(snap),
  ]);
}

/**
 * Minimap modal DOM (read-only view): exact floor/room titles from the
 * controller plan plus an accessible close control.
 * @param {any} doc
 * @param {any} el
 * @param {any} [c]
 */
export function mountMinimapPanel(doc, el, c = null) {
  if (!doc || !el) return;
  while (el.firstChild) el.removeChild(el.firstChild);
  const plan = minimapPlan(c);
  if (!plan) return;
  const heading = doc.createElement('h2');
  heading.textContent = '미니맵';
  el.append(heading);
  const title = doc.createElement('p');
  title.textContent = `${plan.title.floorText} ${plan.title.roomText}`;
  el.append(title);
  const close = doc.createElement('button');
  close.type = 'button';
  close.setAttribute('data-action', 'minimap-close');
  close.textContent = '닫기';
  close.addEventListener('click', () => closeMinimap(c));
  el.append(close);
}

/** @param {any} c @returns {any[]} */
function panelHandles(c) {
  return [
    elementOf(c, 'panelChoice', 'panel-choice'),
    elementOf(c, 'panelPopup', 'panel-popup'),
    elementOf(c, 'panelNotice', 'panel-notice'),
    elementOf(c, 'panelMinigame', 'panel-minigame'),
    elementOf(c, 'panelProfile', 'panel-profile'),
    elementOf(c, 'panelInventory', 'panel-inventory'),
    elementOf(c, 'panelTransfer', 'panel-transfer'),
    elementOf(c, 'panelChars', 'panel-chars'),
    elementOf(c, 'panelKeywords', 'panel-keywords'),
    elementOf(c, 'panelSaves', 'panel-saves'),
    elementOf(c, 'panelMinimap', 'panel-minimap'),
  ];
}

/** Exclusive splash owner: no panel content is mounted or shown early.
 * @param {any} c
 */
function syncSplashPanels(c) {
  for (const panel of panelHandles(c)) {
    if (panel) panel.hidden = true;
  }
  c?.api?.syncTitleLayer?.();
}

/** Title screen: the original rows own every title entry path.
 * @param {any} c
 * @param {any} doc
 * @param {any} showEvidence
 */
function syncTitlePanels(c, doc, showEvidence) {
  const panelSaves = elementOf(c, 'panelSaves', 'panel-saves');
  const panelProfile = elementOf(c, 'panelProfile', 'panel-profile');
  if (panelSaves) panelSaves.hidden = true;
  if (panelProfile) panelProfile.hidden = true;
  if (!showEvidence) {
    for (const [key, id] of [['panelInventory', 'panel-inventory'], ['panelTransfer', 'panel-transfer'],
      ['panelChars', 'panel-chars'], ['panelKeywords', 'panel-keywords']]) {
      const panel = elementOf(c, key, id);
      if (panel) panel.hidden = true;
    }
  }
  const panelNotice = elementOf(c, 'panelNotice', 'panel-notice');
  if (panelNotice) {
    mountPendingRequest(doc, panelNotice, null);
    panelNotice.hidden = true;
  }
  c?.api?.syncTitleLayer?.();
  c?.api?.syncSecondaryLayer?.();
  c?.api?.syncAcquireLayer?.();
}

/** Choice panel: native owner hides the legacy list; otherwise keep fallback.
 * @param {any} c
 * @param {any} doc
 * @param {any} lastSnap
 */
function syncChoicePanel(c, doc, lastSnap) {
  c?.api?.syncChoiceOwner?.();
  const panelChoice = elementOf(c, 'panelChoice', 'panel-choice');
  if (!panelChoice) return;
  const nativeChoiceLive = typeof c?.api?.choiceOwnerLive === 'function' && c.api.choiceOwnerLive() === true;
  if (nativeChoiceLive) {
    // Native owner runs inside the game canvas with transparent row
    // controls: hide/remove the redundant visible legacy list.
    try {
      mountChoice(doc, panelChoice, null, {});
    } catch {
      /* expected: teardown is best-effort */
    }
    panelChoice.hidden = true;
    return;
  }
  const model = lastSnap.wait === 'select' ? describeChoice(lastSnap) : null;
  mountChoice(doc, panelChoice, model, {
    /** @param {any} index */
    onChoose: (index) => {
      c?.api?.unlockAudio?.();
      c?.api?.chooseOption?.(index);
    },
  });
  panelChoice.hidden = model === null;
}

/** @param {any} popup @returns {boolean} */
function isNativePopupType(popup) {
  return Boolean(popup) && (popup.type === 0 || popup.type === 1 || popup.type === 2);
}

/** Popup panel: original acquisition frames hide the legacy duplicate.
 * @param {any} c
 * @param {any} doc
 * @param {any} lastSnap
 */
function syncPopupPanel(c, doc, lastSnap) {
  const panelPopup = elementOf(c, 'panelPopup', 'panel-popup');
  if (!panelPopup) return;
  const waitingNative = lastSnap.wait === 'popup' && isNativePopupType(lastSnap.popup)
    && (c?.api?.acquireModelForPopup?.(lastSnap.popup) ?? null) !== null;
  if (waitingNative) {
    // Original acquisition frames own all three genuine presentations;
    // the legacy panel stays hidden so no duplicate acknowledgment appears.
    panelPopup.hidden = true;
    return;
  }
  const model = lastSnap.wait === 'popup' ? safePopupModel(c) : null;
  mountPopup(doc, panelPopup, model, {
    /** @param {any} type */
    onDismiss: (type) => {
      c?.api?.unlockAudio?.();
      c?.api?.dismissPopupOfType?.(type);
    },
  });
  panelPopup.hidden = model === null;
}

/** @param {any} c @param {any} doc */
function syncGameChoicePopupPanels(c, doc) {
  const lastSnap = c?.state?.session?.lastSnap ?? null;
  if (!lastSnap) return;
  syncChoicePanel(c, doc, lastSnap);
  syncPopupPanel(c, doc, lastSnap);
}

/** @param {any} c @param {any} doc */
function syncGameNoticePanel(c, doc) {
  const lastSnap = c?.state?.session?.lastSnap ?? null;
  const mg = c?.state?.minigame?.mg ?? null;
  const panelNotice = elementOf(c, 'panelNotice', 'panel-notice');
  if (!panelNotice) return;
  if (lastSnap.wait === 'gameover') {
    // Native canvas owns the GO screen: the obsolete generic HTML panel stays hidden.
    mountPendingRequest(doc, panelNotice, null);
    panelNotice.hidden = true;
    c?.api?.ensureGameOverOwner?.({ loaderProcess: false });
    return;
  }
  if (lastSnap.wait === 'credits') {
    // Native canvas owns credits: hide the obsolete HTML list/button.
    mountPendingRequest(doc, panelNotice, null);
    panelNotice.hidden = true;
    c?.api?.ensureCreditsOwner?.();
    return;
  }
  const pending = mg ? null : describePendingRequest(lastSnap);
  mountPendingRequest(doc, panelNotice, pending);
  panelNotice.hidden = pending === null;
}

/** Read-only evidence panels (never mounted visible in ordinary play).
 * @param {any} c
 * @param {any} doc
 * @param {any} showEvidence
 */
function syncGameEvidencePanels(c, doc, showEvidence) {
  const lastSnap = c?.state?.session?.lastSnap ?? null;
  const catalogs = c?.state?.assets?.catalogs ?? null;
  const panelInventory = elementOf(c, 'panelInventory', 'panel-inventory');
  if (panelInventory) {
    mountInventory(doc, panelInventory, describeInventory(lastSnap, catalogs), { catalogs, readOnly: true });
    panelInventory.hidden = !showEvidence;
  }
  const panelTransfer = elementOf(c, 'panelTransfer', 'panel-transfer');
  if (panelTransfer) {
    const draft = c?.state?.menu?.transferDraft ?? null;
    const model = catalogs && lastSnap ? describeTransfer(lastSnap, catalogs, draft) : null;
    mountTransfer(doc, panelTransfer, model, { catalogs, readOnly: true });
    panelTransfer.hidden = model === null || !showEvidence;
  }
  const panelChars = elementOf(c, 'panelChars', 'panel-chars');
  if (panelChars) {
    mountCharacters(doc, panelChars, describeCharacters(lastSnap, catalogs), { readOnly: true });
    panelChars.hidden = !showEvidence;
  }
  const panelKeywords = elementOf(c, 'panelKeywords', 'panel-keywords');
  if (panelKeywords) {
    mountKeywords(doc, panelKeywords, describeKeywords(lastSnap, catalogs));
    panelKeywords.hidden = !showEvidence;
  }
}

/** @param {any} c
 * @param {any} doc
 */
function syncMinimapPanel(c, doc) {
  const panelMinimap = elementOf(c, 'panelMinimap', 'panel-minimap');
  if (!panelMinimap) return;
  if (!isInspectMode(searchOf(c))) {
    // Normal play closes the minimap through the original in-frame
    // common-cancel zone / native CLR + * keys (canvas overlay owns the map art).
    panelMinimap.hidden = true;
    return;
  }
  mountMinimapPanel(doc, panelMinimap, c);
  panelMinimap.hidden = !minimapIsOpen(c);
}

/** @param {any} c @param {any} doc */
function syncProfilePanel(c, doc) {
  const panelProfile = elementOf(c, 'panelProfile', 'panel-profile');
  const catalogs = c?.state?.assets?.catalogs ?? null;
  if (!panelProfile) return;
  const terminalHeld = terminalOwnsCanvas(c);
  const prof = terminalHeld ? null : currentProfileSafe(c);
  mountProfile(doc, panelProfile, prof ? describeProfile(prof, catalogs) : null, {
    onNewCycle: () => { c?.api?.unlockAudio?.(); c?.api?.enterGame?.(1); },
  });
  // During terminal ownership the profile/save action bank is inert.
  panelProfile.hidden = terminalHeld;
  if (terminalHeld) {
    try {
      for (const btn of panelProfile.querySelectorAll('button')) {
        btn.disabled = true;
        btn.setAttribute('aria-disabled', 'true');
      }
    } catch {
      /* expected: inert is best-effort */
    }
  }
}

/** @param {any} c @returns {any} */
function storageOf(c) {
  try {
    return c?.ports?.storage ?? globalThis.localStorage ?? null;
  } catch {
    return c?.ports?.storage ?? null;
  }
}

/** @param {any} c @param {any} doc */
function syncSaveSlotsPanel(c, doc) {
  const panelSaves = elementOf(c, 'panelSaves', 'panel-saves');
  if (!panelSaves) return;
  if (terminalOwnsCanvas(c)) {
    mountSaveSlots(doc, panelSaves, [], { onSave: () => {}, onLoad: () => {} });
    panelSaves.hidden = true;
    return;
  }
  if (!isInspectMode(searchOf(c))) {
    // Normal play saves through the original quicksave HUD/0 and the
    // notebook Quit row + title Continue; the mult-slot manager is diagnostic only.
    panelSaves.hidden = true;
    return;
  }
  mountSaveSlots(doc, panelSaves, describeSaveSlots(listSaves(storageOf(c), {
    fingerprint: c?.state?.assets?.fingerprint ?? null,
  })), {
    /** @param {any} slot */
    onSave: (slot) => { c?.api?.saveToSlot?.(slot); },
    /** @param {any} slot */
    onLoad: (slot) => { c?.api?.loadFromSlot?.(slot); },
  });
  panelSaves.hidden = false;
}

/** Game screen evidence/tool panels and the native layer syncs.
 * @param {any} c
 * @param {any} doc
 * @param {any} showEvidence
 */
function syncGameToolPanels(c, doc, showEvidence) {
  syncMinimapPanel(c, doc);
  syncProfilePanel(c, doc);
  syncSaveSlotsPanel(c, doc);
  const panelProfile = elementOf(c, 'panelProfile', 'panel-profile');
  if (panelProfile) panelProfile.hidden = !showEvidence;
  c?.api?.syncNativeMenuLayer?.();
  c?.api?.syncSecondaryLayer?.();
  c?.api?.syncAcquireLayer?.();
  c?.api?.syncNativeChoiceLayer?.();
}

/** Screen-signature gate: splash/title/game only, visible changes only.
 * @param {any} c
 */
function panelsShouldSync(c) {
  if (!c?.state?.assets?.catalogs) return false;
  const screenName = c?.state?.screen?.screen ?? 'loading';
  if (screenName === 'splash') return true;
  if (screenName !== 'game' && screenName !== 'title') return false;
  const sig = panelSignature(c);
  if (sig === (c.state.chrome?.lastPanelSig ?? null)) return false;
  if (c.state.chrome) c.state.chrome.lastPanelSig = sig;
  return true;
}

/** Mount every panel that belongs to the current non-splash screen.
 * @param {any} c
 * @param {any} doc
 */
function syncScreenPanels(c, doc) {
  const screenName = c?.state?.screen?.screen;
  const panelMinigame = elementOf(c, 'panelMinigame', 'panel-minigame');
  if (panelMinigame) panelMinigame.hidden = (c?.state?.minigame?.mg ?? null) === null;
  // Evidence-only panels stay mounted read-only but hidden during ordinary
  // public play once the native notebook owns input. Explicit test overrides
  // on c.api remain authoritative without re-entering the lane registration.
  const artAvailable = typeof c?.api?.nativeMenuArtAvailable === 'function'
    ? c.api.nativeMenuArtAvailable() === true
    : nativeMenuArtAvailable(c);
  const showEvidence = shouldShowEvidencePanels(searchOf(c), artAvailable);
  if (screenName === 'title') {
    syncTitlePanels(c, doc, showEvidence);
    return;
  }
  if (!c?.state?.session?.lastSnap) return;
  syncGameChoicePopupPanels(c, doc);
  syncGameNoticePanel(c, doc);
  syncGameEvidencePanels(c, doc, showEvidence);
  syncGameToolPanels(c, doc, showEvidence);
}

/** Update panels from the latest snapshot (visible state changes only).
 * @param {any} [c]
 * @returns {void}
 */
export function syncPanels(c = null) {
  if (!panelsShouldSync(c)) return;
  if (c?.state?.screen?.screen === 'splash') {
    syncSplashPanels(c);
    return;
  }
  const doc = docOf(c);
  if (!doc) return;
  try {
    syncScreenPanels(c, doc);
  } catch (error) {
    logHostError(error);
  }
}
