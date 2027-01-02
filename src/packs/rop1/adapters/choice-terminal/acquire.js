// @ts-check
/**
 * Pack-1 menu acquisition queue: layer, popup/session models, head/ack handling, mounting, and sync.
 */

import {
  getCharacterProfile,
  getItemName,
  getKeywordSubject,
  getProfileName,
  getUiText,
} from '../../../../resources/catalogs.js';
import {
  describeAcquisitionDraw,
  mountNativeAcquisitionLayer,
} from '../../presentation/ui/native-acquisition.js';
import {
  docOf,
  lanePackId,
  laneMenuOpen,
  laneReportError,
  laneSyncChrome,
  laneClearPanelSig,
} from './shared-host.js';

/* ===== Menu acquisition queue ===== */

/** @param {any} h */
export function ensureAcquireLayer(h) {
  const state = h.c.state.acquire;
  if (state.acquireLayer) return state.acquireLayer;
  const frameWrap = h.c.dom?.frameWrap ?? h.c.state.dom?.frameWrap ?? null;
  const doc = docOf(h.c);
  if (!doc || !frameWrap) return null;
  const layer = doc.createElement('div');
  layer.id = 'acquire-layer';
  layer.hidden = true;
  frameWrap.append(layer);
  state.acquireLayer = layer;
  return layer;
}

/**
 * Current session acquisition popup model, or null (pure over inputs).
 * @param {any} h
 * @returns {any}
 */
export function sessionAcquireModel(h) {
  try {
    const state = h.c.state;
    if (state.screen.screen !== 'game' || !state.session.session || state.session.halt || !state.session.lastSnap) return null;
    if (state.session.lastSnap.wait !== 'popup' || !state.session.lastSnap.popup) return null;
    return acquireModelForPopup(h, state.session.lastSnap.popup);
  } catch {
    /* expected: malformed popup payloads have no acquisition model */
    return null;
  }
}

/**
 * Pure acquisition draw plan for a live session popup object (any of
 * the three genuine types), or null. Caller-owned catalog text:
 * type 0 item name + RTGM26, type 1 CharListInfo_getProfile(row) then
 * CharInfo_getName + RTGM27 (never the row as a profile), type 2
 * KeywordData_getSubject + RTGM28. Reused by the session overlay
 * model, the scene-state suppression check and the paint preflight so
 * all three agree on what counts as native-owned.
 * @param {any} h
 * @param {any} popup
 */
export function acquireModelForPopup(h, popup) {
  try {
    const catalogs = h.c.state.assets.catalogs;
    if (!popup || !catalogs) return null;
    if (popup.type === 0) {
      const itemId = popup.itemId;
      if (!Number.isInteger(itemId) || itemId < 0) return null;
      return describeAcquisitionDraw({
        type: 0,
        itemId,
        name: getItemName(catalogs, itemId),
        common: getUiText(catalogs, 26),
      });
    }
    if (popup.type === 1) {
      const row = popup.characterRow;
      if (!Number.isInteger(row) || row < 0) return null;
      const profile = getCharacterProfile(catalogs, row);
      return describeAcquisitionDraw({
        type: 1,
        characterRow: row,
        name: getProfileName(catalogs, profile),
        common: getUiText(catalogs, 27),
      });
    }
    if (popup.type === 2) {
      const id = popup.keywordId;
      if (!Number.isInteger(id) || id < 0) return null;
      return describeAcquisitionDraw({
        type: 2,
        keywordId: id,
        name: getKeywordSubject(catalogs, id),
        common: getUiText(catalogs, 28),
      });
    }
    return null;
  } catch {
    /* expected: bad catalog rows have no acquisition model */
    return null;
  }
}

/**
 * Signature key for a session acquisition plan (type + identity id).
 * @param {any} model
 * @returns {any}
 */
export function acquireModelKey(model) {
  if (model.type === 1) return model.characterRow;
  if (model.type === 2) return model.keywordId;
  return model.itemId;
}

/**
 * Retire the mounted acquisition control so its callbacks go inert.
 * @param {any} h
 * @returns {void}
 */
export function retireAcquireMount(h) {
  const state = h.c.state.acquire;
  if (state.acquireMount) {
    try {
      state.acquireMount.unmount();
    } catch { /* expected: acquisition teardown is best-effort */ }
    state.acquireMount = null;
  }
  state.acquireMountSig = null;
}

/**
 * Model head for the current producer: the menu-owned queue while the bag is
 * open, else the genuine session popup.
 * @param {any} h
 * @param {boolean} menuOpen
 */
function acquireHeadModel(h, menuOpen) {
  if (!menuOpen) return sessionAcquireModel(h);
  const state = h.c.state;
  const catalogs = state.assets.catalogs;
  const queue = state.acquire.menuAcquireQueue;
  if (!(queue.length > 0 && catalogs)) return null;
  return describeAcquisitionDraw({
    type: 0,
    itemId: queue[0].itemId,
    name: getItemName(catalogs, queue[0].itemId),
    common: getUiText(catalogs, 26),
  });
}

/**
 * @param {any} h
 * @param {any} captured
 * @param {{ x: number, y: number }} point
 * @param {any} event
 */
function acquirePointDown(h, captured, point, event) {
  const state = h.c.state;
  if (captured.session !== state.session.session || captured.request !== state.session.request
    || captured.sig !== state.acquire.acquireMountSig || captured.menuOpen !== laneMenuOpen(h)) return;
  if (captured.menuOpen) {
    if (captured.gen !== state.acquire.menuAcquireGen || captured.item !== state.acquire.menuAcquireQueue[0]?.itemId) return;
  } else if (captured.seq !== state.session.sessionPopupSeq) return;
  h.c.api?.routeCanvasPointer?.(point, event);
}

/** @param {any} h @param {any} captured */
function acquireAck(h, captured) {
  const state = h.c.state;
  if (captured.menuOpen) {
    ackMenuAcquire(h, captured.gen, captured.item);
    return;
  }
  if (captured.session !== state.session.session) return;
  if (captured.seq !== state.session.sessionPopupSeq) return;
  if (captured.sig !== state.acquire.acquireMountSig) return;
  h.c.api?.dismissPopupOfType?.(captured.type);
}

/**
 * @param {any} h
 * @param {any} layer
 * @param {any} model
 * @param {boolean} menuOpen
 * @param {string} sig
 */
function mountAcquireControl(h, layer, model, menuOpen, sig) {
  const state = h.c.state;
  retireAcquireMount(h);
  const captured = {
    gen: state.acquire.menuAcquireGen,
    item: menuOpen ? state.acquire.menuAcquireQueue[0].itemId : null,
    menuOpen,
    type: model.type,
    session: state.session.session,
    seq: state.session.sessionPopupSeq,
    sig,
    request: state.session.session?.gamePack?.id === 1 ? state.session.request : null,
  };
  const pack1 = captured.session?.gamePack?.id === 1;
  try {
    state.acquire.acquireMount = mountNativeAcquisitionLayer(docOf(h.c), layer, model, {
      pointForEvent: pack1 ? /** @type {(event: any) => any} */ ((event) => h.c.api?.eventLogicalPoint?.(event)) : undefined,
      // PointXY input shares the canvas owner's raw latch and Render
      // consumption; the transparent frame must not wait for release.
      onPointDown: pack1 ? /** @type {(point: any, event: any) => any} */ ((point, event) => acquirePointDown(h, captured, point, event)) : null,
      onAck: () => acquireAck(h, captured),
    });
    state.acquire.acquireMountSig = sig;
  } catch (error) {
    laneReportError(h, error);
  }
}

/**
 * Sync the positioned acquisition acknowledgment control.
 * @param {any} h
 * @returns {void}
 */
export function syncAcquireLayer(h) {
  const state = h.c.state;
  const layer = ensureAcquireLayer(h);
  if (!layer) return;
  const menuOpen = laneMenuOpen(h);
  const model = acquireHeadModel(h, menuOpen);
  if (!model) {
    retireAcquireMount(h);
    try {
      if (typeof layer.replaceChildren === 'function') layer.replaceChildren();
      else while (layer.firstChild) layer.removeChild(layer.firstChild);
    } catch { /* expected: acquisition teardown is best-effort */ }
    layer.hidden = true;
    try { layer.removeAttribute('data-acquire-pending'); } catch { /* expected: detached DOM shims reject attributes */ }
    if (lanePackId(h) === 1) h.c.api?.syncFrameErrorOwnership?.();
    return;
  }
  layer.hidden = false;
  if (lanePackId(h) === 1) h.c.api?.syncFrameErrorOwnership?.();
  // Truthful queue depth for readers: menu-owned pending outputs, or
  // exactly one genuine session popup. DOM presence alone never proves
  // the canvas frame; the ack control works regardless of paint state.
  try {
    layer.setAttribute('data-acquire-pending', String(menuOpen ? state.acquire.menuAcquireQueue.length : 1));
  } catch { /* expected: detached DOM shims reject attributes */ }
  const sig = menuOpen
    ? `menu:${state.acquire.menuAcquireGen}:${state.acquire.menuAcquireQueue[0].itemId}`
    : `session:${model.type}:${acquireModelKey(model)}:${state.session.sessionPopupSeq}`;
  if (sig !== state.acquire.acquireMountSig) mountAcquireControl(h, layer, model, menuOpen, sig);
  // The current OK owns focus while the queue/popup is visible and
  // no recovery panel covers it.
  if (layer.inert) return;
  const doc = docOf(h.c);
  if (!doc) return;
  try {
    const active = doc.activeElement;
    if (!active || !layer.contains(active)) {
      const ok = layer.querySelector('button[data-menu-action="acquire-ok"]');
      if (ok && typeof ok.focus === 'function') ok.focus();
    }
  } catch { /* expected: focus repair is best-effort */ }
}

/**
 * Acknowledge one menu-owned acquisition output (no VM effects).
 * Identity-guarded: only the currently mounted head (generation +
 * item) advances the queue, so a key and its native button click, a
 * refresh, a later menu tick, or a detached old OK can never
 * acknowledge twice or reach into the next output.
 * @param {any} h
 * @param {number} [expectedGen]
 * @param {number} [expectedItem]
 */
export function ackMenuAcquire(h, expectedGen = h.c.state.acquire.menuAcquireGen, expectedItem = h.c.state.acquire.menuAcquireQueue[0]?.itemId) {
  const state = h.c.state;
  const gen = expectedGen;
  const item = expectedItem;
  if (!laneMenuOpen(h) || state.acquire.menuAcquireQueue.length === 0) return;
  if (lanePackId(h) === 1 && h.c.api?.isFrameErrorVisible?.() === true) return;
  if (gen !== state.acquire.menuAcquireGen) return;
  if (state.acquire.menuAcquireQueue[0].itemId !== item) return;
  state.acquire.menuAcquireQueue = state.acquire.menuAcquireQueue.slice(1);
  state.acquire.menuAcquireGen += 1;
  retireAcquireMount(h);
  laneClearPanelSig(h);
  laneSyncChrome(h);
  h.c.api?.requestMenuPaint?.(state.session.request);
}
