// @ts-check
/**
 * Pack-1 (`검은방`) input-router lane — wrapper margin helpers and ghost compatibility-click filter.
 *
 * Extracted from `../input-router.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { clampTouchToFrame } from '../state.js';
import {
  stateOf,
  mgOf,
  inputStateOf,
  packIdOf,
  addCleanupFn,
  docOf,
  winOf,
  shouldSwallowGhostClick,
  gameTouchClock,
  MARGIN_SKIP_TAGS,
  MARGIN_CONTROL_SELECTOR,
  MARGIN_CONTAINER_TAGS,
} from './shared.js';

/** Install (or clear with null) the bezel-clamp tap router seam used by
 *  multi-pack hosts (canonical, pack-agnostic setter).
 * @param {any} c
 * @param {any} fn
 * @returns {void}
 */
export function setMarginTapHandler(c, fn) {
  const input = inputStateOf(c);
  if (input) input.marginTapHandler = typeof fn === 'function' ? fn : null;
}

/** @param {any} c @returns {any} */
export function marginTapHandlerOf(c) {
  return inputStateOf(c)?.marginTapHandler ?? null;
}

/**
 * The canvas currently under the native surface (minigame view or room).
 * @param {any} c
 * @returns {any}
 */
export function marginActiveCanvas(c) {
  const view = packIdOf(c) === 1 ? mgOf(c)?.view ?? null : null;
  if (view && typeof view.currentCanvas === 'function') {
    const current = view.currentCanvas();
    if (current) return current;
  }
  return c?.dom?.canvas ?? stateOf(c)?.dom?.canvas ?? null;
}

/**
 * DOM-control exclusion for the document-level margin clamp.
 * @param {any} c
 * @param {any} event
 * @returns {any}
 */
export function marginTargetEligible(c, event) {
  const target = event.target;
  if (!target || target === (c?.dom?.canvas ?? stateOf(c)?.dom?.canvas)) return false;
  const tag = String(target.tagName ?? '').toUpperCase();
  if (MARGIN_SKIP_TAGS.has(tag)) return false;
  if (target.isContentEditable === true) return false;
  if (typeof target.closest === 'function') return !closestMarginControl(target);
  return MARGIN_CONTAINER_TAGS.has(tag);
}

/**
 * True when the target sits inside a DOM control/overlay (best-effort).
 * @param {any} target
 * @returns {any}
 */
export function closestMarginControl(target) {
  try {
    return target.closest(MARGIN_CONTROL_SELECTOR) !== null;
  } catch {
    /* expected: detached nodes may reject closest() */
    return false;
  }
}

/**
 * Clamp a margin contact into the active native frame.
 * @param {any} c
 * @param {any} event
 * @returns {any}
 */
export function marginClampedPoint(c, event) {
  const activeCanvas = marginActiveCanvas(c);
  if (!activeCanvas || typeof activeCanvas.getBoundingClientRect !== 'function') return null;
  const rect = activeCanvas.getBoundingClientRect();
  if (!rect || !(rect.width > 0) || !(rect.height > 0)) return null;
  if (packIdOf(c) === 1) {
    const adapter = activeCanvas.rop1DisplayPoint
      ?? (c?.dom?.canvas ?? stateOf(c)?.dom?.canvas)?.rop1DisplayPoint;
    if (adapter) {
      // GameSurface.onTouchEvent DEX0x3c992/0x3c9aa projects margin
      // contacts through the same float32 touchX/Y as in-frame contacts.
      const adapted = event.rop1GuestPoint ?? adapter(event);
      if (adapted) return adapted;
    }
  }
  const rawX = ((event.clientX - rect.left) / rect.width) * 240;
  const rawY = ((event.clientY - rect.top) / rect.height) * 400;
  return clampTouchToFrame(rawX, rawY);
}

/** @param {any} c @returns {any} */
export function ghostRecordOf(c) {
  return inputStateOf(c)?.ghostTouchRecord ?? null;
}

/** @param {any} c @param {any} record @returns {void} */
export function setGhostRecord(c, record) {
  const input = inputStateOf(c);
  if (input) input.ghostTouchRecord = record;
}

/**
 * Arm the filter from routeCanvasPointer (a touch the routing consumed).
 * @param {any} c
 * @param {any} event
 * @returns {any}
 */
export function noteGameTouchForGhostClick(c, event) {
  try {
    if (!event || event.pointerType !== 'touch' || event.isPrimary === false) return;
    if (!Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
    setGhostRecord(c, { x: event.clientX, y: event.clientY, t: gameTouchClock(c) });
  } catch {
    /* expected: ghost record clearing is best-effort */
    setGhostRecord(c, null);
  }
}

/**
 * Capture-phase compatibility-click swallow for the recorded gesture.
 * @param {any} c
 * @param {any} event
 * @returns {any}
 */
export function swallowGhostClick(c, event) {
  try {
    const record = ghostRecordOf(c);
    if (!record) return;
    // A real mouse click (hybrid devices) is never the synthesized tap.
    if (event.pointerType != null && event.pointerType !== '' && event.pointerType !== 'touch') return;
    if (!shouldSwallowGhostClick(record, { x: event.clientX, y: event.clientY }, gameTouchClock(c))) return;
    setGhostRecord(c, null); // one swallowed click per handled gesture
    event.stopPropagation();
    event.stopImmediatePropagation();
  } catch {
    /* expected: ghost filtering is best-effort */
  }
}

/** @param {any} c @returns {any} */
export function ghostListenerOwner(c) {
  const win = winOf(c);
  if (win && typeof win.addEventListener === 'function') return win;
  const doc = docOf(c);
  return doc && typeof doc.addEventListener === 'function' ? doc : null;
}

/**
 * Ghost compatibility-click filter (native single-dispatch parity).
 *
 * Native basis: the original is canvas-only (MainActivity$GameSurface
 * .onTouchEvent -> Java VM MainFrame/EventMgr onHandleEvent 0x56964,
 * press/release only), so ONE touch produces EXACTLY ONE input event.
 * Chromium nevertheless synthesizes a compatibility `click` (pointerType
 * 'touch') after touchend. Recording the handled touch point and swallowing
 * only that same gesture's click keeps overlay controls from closing a menu
 * the pointerdown just opened.
 * @param {any} c
 * @returns {any}
 */
export function installGhostClickFilter(c) {
  const input = inputStateOf(c);
  if (input?.ghostClickFilterInstalled === true) return;
  const owner = ghostListenerOwner(c);
  if (!owner) return; // unit sandboxes without a dispatching DOM
  if (input) input.ghostClickFilterInstalled = true;
  // Every new primary touch pointerdown starts a fresh gesture: clear the
  // previous record first (the routing re-arms via routeCanvasPointer when
  // the press was a game/title touch), so at most the ONE compatibility
  // click of the handled gesture can ever match.
  const onPointerDown = /** @param {any} event @returns {void} */ (event) => {
    try {
      if (event && event.pointerType === 'touch' && event.isPrimary !== false) setGhostRecord(c, null);
    } catch {
      /* expected: ghost record clearing is best-effort */
    }
  };
  const onClick = /** @param {any} event @returns {void} */ (event) => swallowGhostClick(c, event);
  // The AbortController signal tears these capture listeners down on host
  // cleanup; removeEventListener stays as the fallback for signal-ignoring hosts.
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const signal = controller ? controller.signal : undefined;
  owner.addEventListener('pointerdown', onPointerDown, { capture: true, signal });
  owner.addEventListener('click', onClick, { capture: true, signal });
  addCleanupFn(c, () => {
    try { controller?.abort(); } catch { /* expected: listener teardown is best-effort */ }
    try {
      owner.removeEventListener('pointerdown', onPointerDown, true);
      owner.removeEventListener('click', onClick, true);
    } catch {
      /* expected: listener teardown is best-effort */
    }
  });
}

/* ------------------------------------------------------------------ *
 * Shared canvas/margin pointer routing
 * ------------------------------------------------------------------ */
