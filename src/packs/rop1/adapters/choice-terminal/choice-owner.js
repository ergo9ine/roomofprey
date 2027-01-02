// @ts-check
/**
 * Pack-1 blocking-choice owner lifecycle: DOM layer, owner sync/detach, and accessible row-layer mounting.
 */

import { choiceRequestFor } from '../../domain/native-choice-state.js';
import {
  createNativeChoice,
  mountNativeChoiceLayer,
} from '../../presentation/ui/native-choice.js';
import {
  docOf,
  laneSession,
  laneScreen,
  laneInspect,
  laneMenuOpen,
  laneReportError,
} from './shared-host.js';
import {
  choiceSelectRow,
  choiceConfirmRow,
  queueNativeChoicePoint,
  queueNativeChoiceRow,
} from './choice-input.js';

/* ===== Blocking choice owner ===== */

/** @param {any} h */
export function ensureNativeChoiceLayer(h) {
  const state = h.c.state.choice;
  if (state.nativeChoiceLayer) return state.nativeChoiceLayer;
  const frameWrap = h.c.dom?.frameWrap ?? h.c.state.dom?.frameWrap ?? null;
  const doc = docOf(h.c);
  if (!doc || !frameWrap) return null;
  const layer = doc.createElement('div');
  layer.id = 'native-choice-layer';
  layer.hidden = true;
  try {
    layer.setAttribute('data-choice', 'native-choice');
  } catch { /* expected: detached DOM shims may reject attributes */ }
  frameWrap.append(layer);
  state.nativeChoiceLayer = layer;
  return layer;
}

/**
 * Pack1 tickEvent (EventMgr_Render 0x396a8) sees phase1 before drawSelect
 * decrements it to zero at 0x35bf4. Its NEXT scheduled event tick owns
 * resume, before painting; no paint receipt may pump the continuation.
 * Other packs retain their phase-0 post-paint close.
 * @param {any} tick
 * @param {number} _phaseAtPaint
 * @param {string} ownerId
 * @param {number} packId
 * @returns {boolean}
 */
export function choiceResumeDue(tick, _phaseAtPaint, ownerId, packId) {
  if (!tick || tick.id !== ownerId) return false;
  return packId !== 1 && tick.effect === 'close';
}

/**
 * Detach the choice owner: teardown controller + layer, reset receipts.
 * @param {any} h
 * @returns {void}
 */
export function detachChoiceOwner(h) {
  const state = h.c.state.choice;
  try {
    state.choiceOwner?.controller?.teardown?.();
  } catch { /* expected: teardown must stay best-effort */ }
  try {
    state.choiceOwner?.mount?.teardown?.();
  } catch { /* expected: teardown must stay best-effort */ }
  state.choiceOwner = null;
  state.choicePaintTracker.reset(null);
  state.choiceLayerKey = null;
  // Never leave keyboard focus on a detached node: return it to canvas.
  try {
    const layer = state.nativeChoiceLayer;
    const doc = docOf(h.c);
    const active = doc ? doc.activeElement : null;
    if (layer && active && layer.contains(active)) {
      if (typeof active.blur === 'function') active.blur();
      h.c.api?.focusCanvas?.();
    }
  } catch { /* expected: detached focus repair is best-effort */ }
  const layer = state.nativeChoiceLayer;
  if (layer) {
    try {
      while (layer.firstChild) layer.removeChild(layer.firstChild);
      layer.hidden = true;
      if (typeof layer.setAttribute === 'function') layer.setAttribute('aria-hidden', 'true');
      layer.removeAttribute('data-choice-id');
    } catch { /* expected: teardown must stay best-effort */ }
  }
}

/**
 * Sync the immutable choice owner from the live VM snapshot. Creates the
 * controller on a new pending id, keeps it across notebook open/return
 * (same session + id preserves selection/body/quest), and detaches on
 * session swap, wait change, or id replacement (identical labels get a
 * new id, so stale intents drop via the id check).
 * @param {any} h
 * @returns {any}
 */
export function syncChoiceOwner(h) {
  const state = h.c.state.choice;
  const session = laneSession(h);
  if (laneScreen(h) !== 'game' || !session || h.c.state.session.halt) {
    if (state.choiceOwner) detachChoiceOwner(h);
    return null;
  }
  let live = null;
  try {
    live = session.snapshot();
  } catch {
    /* expected: a halting VM snapshot drops the native owner */
    if (state.choiceOwner) detachChoiceOwner(h);
    return null;
  }
  if (!live || live.wait !== 'select' || !live.select || typeof live.select.id !== 'string') {
    if (state.choiceOwner) detachChoiceOwner(h);
    return null;
  }
  if (state.choiceOwner && (state.choiceOwner.session !== session || state.choiceOwner.id !== live.select.id)) {
    detachChoiceOwner(h);
  }
  if (!state.choiceOwner) {
    let req = null;
    try {
      req = choiceRequestFor(live);
    } catch {
      /* expected: unrenderable choice art keeps no owner */
      return null;
    }
    let controller = null;
    try {
      controller = createNativeChoice({
        id: req.id,
        opcode: req.opcode,
        labels: req.labels,
        body: req.body,
        quests: req.quests,
        W: req.W,
        H: req.H,
      });
    } catch {
      /* expected: the native choice controller rejects invalid art */
      return null;
    }
    state.choiceOwner = { session, id: req.id, controller, mount: null, pendingPoint: null };
    state.choicePaintTracker.reset(req.id);
  }
  return state.choiceOwner;
}

/** @param {any} h @param {any} layer */
function hideChoiceLayer(h, layer) {
  const state = h.c.state.choice;
  try {
    layer.hidden = true;
    if (typeof layer.setAttribute === 'function') layer.setAttribute('aria-hidden', 'true');
  } catch { /* expected: detached DOM shims reject attributes */ }
  state.choiceLayerKey = null;
}

/**
 * @param {any} h
 * @param {any} layer
 * @param {any} owner
 * @param {any} snap
 * @param {string} key
 */
function mountChoiceLayerControl(h, layer, owner, snap, key) {
  const state = h.c.state.choice;
  const session = laneSession(h);
  try {
    owner.mount?.teardown?.();
  } catch { /* expected: remount clears first */ }
  owner.mount = null;
  state.choiceLayerKey = key;
  const mountedId = owner.id;
  const mountedSession = owner.session;
  try {
    owner.mount = mountNativeChoiceLayer(docOf(h.c), layer, snap, {
      nativePointerPress: session?.gamePack?.id === 1,
      pointForEvent: session?.gamePack?.id === 1 ? /** @type {(event: any) => any} */ ((event) => h.c.api?.eventLogicalPoint?.(event)) : undefined,
      onNativePointerPress: session?.gamePack?.id === 1 ? () => h.c.api?.unlockAudio?.() : null,
      onPoint: /** @type {(first: any, second: any, third: any) => void} */ ((first, second, third) => {
        const [id, x, y] = third !== undefined ? [first, second, third] : [mountedId, first, second];
        if (id !== mountedId || mountedSession !== laneSession(h)) return;
        if (laneSession(h)?.gamePack?.id === 1) queueNativeChoicePoint(h, x, y);
      }),
      onSelect: /** @type {(id: any, index: any) => void} */ ((id, index) => {
        if (id !== mountedId || mountedSession !== laneSession(h)) return;
        if (laneSession(h)?.gamePack?.id === 1) { queueNativeChoiceRow(h, index, mountedId); return; }
        choiceSelectRow(h, index, mountedId);
      }),
      onConfirm: /** @type {(id: any, index: any) => void} */ ((id, index) => {
        if (id !== mountedId || mountedSession !== laneSession(h)) return;
        if (laneSession(h)?.gamePack?.id === 1) { queueNativeChoiceRow(h, index, mountedId); return; }
        choiceConfirmRow(h, index, mountedId);
      }),
    });
    try {
      layer.setAttribute('data-choice-id', String(mountedId));
    } catch { /* expected: detached DOM shims reject attributes */ }
  } catch (error) {
    laneReportError(h, error);
  }
}

/**
 * Sync the transparent accessible row layer over the exact native rows.
 * @param {any} h
 * @returns {void}
 */
export function syncNativeChoiceLayer(h) {
  const layer = ensureNativeChoiceLayer(h);
  if (!layer) return;
  const state = h.c.state.choice;
  // [audit-B] dom-row-layer-extra-input: the transparent DOM row buttons add
  // a focus/Tab/Enter input path the original never had (and re-focus on every
  // cursor move). The visible/accessible choice surface is the canvas, owned
  // by the host document keymap; keep the transparent layer only behind the
  // documented `?inspect=1` harness.
  if (!laneInspect(h)) {
    const owner = state.choiceOwner;
    try { owner?.mount?.teardown?.(); } catch { /* expected: remount clears first */ }
    if (owner) owner.mount = null;
    hideChoiceLayer(h, layer);
    return;
  }
  // Menu holds choice animation frozen: keep the controller (selection/body
  // preserved) but hide the row controls beneath the modal. The mount key
  // resets so ordinary return remounts the SAME controller state fresh.
  if (laneMenuOpen(h)) {
    hideChoiceLayer(h, layer);
    return;
  }
  const owner = syncChoiceOwner(h);
  if (!owner) return;
  let snap = null;
  try {
    snap = owner.controller.snapshot();
  } catch {
    /* expected: a detached controller cannot remount */
    return;
  }
  // Remount only on owner/state change: repeated syncs must not churn
  // controls, steal focus, or disturb a replacement mount. The key covers
  // the exact controller identity + presentation state.
  const key = `${owner.id}:${snap.phase}:${snap.selection}:${snap.confirmed === true ? 1 : 0}:${snap.closed === true ? 1 : 0}`;
  if (owner.mount && state.choiceLayerKey === key) return;
  mountChoiceLayerControl(h, layer, owner, snap, key);
}
