// @ts-check
import { createNativeMenuPress } from '../native-menu-press.js';
import { CHOICE_PHASE_ACTIVE } from './shared.js';

const choiceMountRegistry = new WeakMap();

/**
 * @param {any} container
 * @returns {any}
 */

function liveChoiceGeneration(container) {
  try {
    return choiceMountRegistry.get(container) ?? null;
  } catch {
    return null;
  }
}

/**
 * @param {any} container
 * @returns {void}
 */

function hideChoiceContainer(container) {
  try {
    container.hidden = true;
    if (typeof container.setAttribute === 'function') container.setAttribute('aria-hidden', 'true');
  } catch { /* expected: stub containers may reject metadata writes */ }
}

/**
 * @param {any} container
 * @param {any} mountedId
 * @returns {void}
 */

function showChoiceContainer(container, mountedId) {
  try {
    container.hidden = false;
    if (typeof container.removeAttribute === 'function') container.removeAttribute('aria-hidden');
    if (typeof container.setAttribute === 'function') {
      container.setAttribute('data-choice', 'native-choice');
      container.setAttribute('role', 'dialog');
      container.setAttribute('aria-label', '원작 선택지');
      container.setAttribute('data-choice-id', String(mountedId));
    }
  } catch { /* expected: non-fatal for stub containers */ }
}

/**
 * @param {any} ctx
 * @returns {void}
 */

function choiceTeardown(ctx) {
  ctx.alive = false;
  for (const node of ctx.ownedNodes) {
    try {
      const parent = node?.parentNode;
      if (parent !== undefined && parent !== null && parent !== ctx.container) continue;
      if (typeof ctx.container.removeChild === 'function') ctx.container.removeChild(node);
      else if (typeof node?.remove === 'function' && parent === ctx.container) node.remove();
    } catch { /* expected: already removed or foreign node */ }
  }
  // Shared container metadata belongs to the live mount only. A retired
  // mount must never hide or relabel its replacement.
  if (liveChoiceGeneration(ctx.container) !== ctx.myGeneration) return;
  hideChoiceContainer(ctx.container);
}

/**
 * @param {any} ctx
 * @returns {boolean}
 */

function isChoiceMountLive(ctx) {
  return ctx.alive && liveChoiceGeneration(ctx.container) === ctx.myGeneration && ctx.container.hidden !== true;
}

/**
 * @param {any} ctx
 * @param {any} fn
 * @returns {any}
 */

function makeChoiceGuard(ctx, fn) {
  return (/** @type {any} */ ev) => {
    try {
      if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
    } catch { /* expected: event stubs may reject stopPropagation */ }
    if (!isChoiceMountLive(ctx)) return;
    return fn?.(ev);
  };
}

/**
 * @param {any} ctx
 * @param {number} x
 * @param {number} y
 * @returns {void}
 */

function dispatchChoicePoint(ctx, x, y) {
  const { handlers, mountedId } = ctx;
  if (typeof handlers.onPoint === 'function') {
    if (handlers.onPoint.length === 2) handlers.onPoint(x, y);
    else handlers.onPoint(mountedId, x, y);
  }
  if (typeof handlers.onPointDown === 'function') handlers.onPointDown(mountedId, x, y);
}

/**
 * @param {any} ctx
 * @returns {any}
 */

function createChoicePress(ctx) {
  const { handlers } = ctx;
  const nativePress = handlers.nativePointerPress === true
    || typeof handlers.onPoint === 'function'
    || typeof handlers.onPointDown === 'function';
  if (!nativePress) return null;
  return createNativeMenuPress(ctx.container, (/** @type {number} */ x, /** @type {number} */ y) => dispatchChoicePoint(ctx, x, y), {
    isSuspended: () => !ctx.alive || !ctx.interactive || liveChoiceGeneration(ctx.container) !== ctx.myGeneration || ctx.container.hidden === true,
    onActivate: handlers.onNativePointerPress,
    pointForEvent: handlers.pointForEvent,
  });
}

/**
 * @param {any} ctx
 * @param {any} event
 * @param {number} index
 * @returns {void}
 */

function choiceRowActivated(ctx, event, index) {
  if (ctx.press?.swallowClick(event)) return;
  if (!ctx.interactive) return;
  // Select-then-confirm at mount identity: a tap on a different row
  // selects it, a tap on the already-selected row confirms. The host
  // verifies mountedId before touching its current choice owner.
  const { handlers, mountedId } = ctx;
  if (index !== ctx.snap.selection) {
    if (typeof handlers.onSelect === 'function') handlers.onSelect(mountedId, index);
    else handlers.onTapRow?.(mountedId, index);
  } else {
    if (typeof handlers.onConfirm === 'function') handlers.onConfirm(mountedId, index);
    else handlers.onTapRow?.(mountedId, index);
  }
}

/**
 * @param {number} v
 * @param {number} base
 * @returns {string}
 */

function choicePct(v, base) {
  return `${(v / base) * 100}%`;
}

/**
 * @param {any} ctx
 * @param {any} row
 * @returns {any}
 */

function createChoiceRowButton(ctx, row) {
  const { doc, snap, mountedId, interactive } = ctx;
  const b = doc.createElement('button');
  b.type = 'button';
  try {
    b.setAttribute('data-choice-action', 'row');
    b.setAttribute('data-index', String(row.index));
    b.setAttribute('data-choice-id', String(mountedId));
    b.setAttribute('aria-pressed', String(row.index === snap.selection));
    if (typeof snap.labels?.[row.index] === 'string' && snap.labels[row.index].length > 0) {
      b.setAttribute('aria-label', `선택 ${row.index + 1}: ${snap.labels[row.index]}`);
    } else {
      b.setAttribute('aria-label', `선택 ${row.index + 1}`);
    }
    if (!interactive) {
      b.disabled = true;
      b.setAttribute('aria-disabled', 'true');
    }
    b.textContent = '';
    b.style.position = 'absolute';
    b.style.left = choicePct(row.x, snap.W);
    b.style.top = choicePct(row.y, snap.H);
    b.style.width = choicePct(row.w, snap.W);
    b.style.height = choicePct(row.h, snap.H);
    b.style.background = 'transparent';
    b.style.border = '0';
    b.style.padding = '0';
  } catch { /* expected: keep usable stub */ }
  return b;
}

/**
 * @param {any} ctx
 * @param {any} row
 * @param {any} b
 * @returns {void}
 */

function wireChoiceRowButton(ctx, row, b) {
  const index = row.index;
  try {
    if (ctx.press) {
      b.addEventListener('pointerdown', makeChoiceGuard(ctx, (/** @type {any} */ ev) => {
        ctx.press.down(ev);
      }));
    }
    b.addEventListener('click', makeChoiceGuard(ctx, (/** @type {any} */ ev) => {
      choiceRowActivated(ctx, ev, index);
    }));
  } catch { /* expected: stub without events */ }
}

/**
 * @param {any} ctx
 * @param {any} b
 * @returns {void}
 */

function appendChoiceButton(ctx, b) {
  try {
    ctx.container.append(b);
  } catch {
    if (typeof ctx.container.appendChild === 'function') ctx.container.appendChild(b);
    else throw new TypeError('native-choice: container cannot append');
  }
  ctx.ownedNodes.push(b);
}

/**
 * @param {any} ctx
 * @returns {any}
 */

function focusChoiceRow(ctx) {
  const focusSel = `button[data-choice-action="row"][data-index="${ctx.snap.selection}"]`;
  try {
    const el = typeof ctx.container.querySelector === 'function' ? ctx.container.querySelector(focusSel) : null;
    if (el && typeof el.focus === 'function' && !el.disabled) {
      el.focus({ preventScroll: true });
      const active = ctx.doc.activeElement ?? null;
      if (!active || active === el) return focusSel;
    }
  } catch { /* expected: focus is best-effort on stub containers */ }
  return null;
}

/**
 * @param {any} snap
 * @returns {boolean}
 */

function isInactiveChoiceSnap(snap) {
  return !snap || snap.detached === true || snap.closed === true || snap.phase === 0;
}

/**
 * @param {any} snap
 * @returns {void}
 */

function assertChoiceRows(snap) {
  if (!Array.isArray(snap.rows) || (snap.rows.length !== 2 && snap.rows.length !== 3)) {
    throw new TypeError('native-choice: snapshot rows required');
  }
}

/**
 * @param {any} doc
 * @param {any} container
 * @param {any} snap
 * @param {any} [handlers]
 * @returns {any}
 */

/**
 * Transparent accessible layer over the exact native rows.
 *
 * Buttons never paint fills or text (the canvas owns visible art); names
 * ride on aria-labels. The host mounts this inside its logical frame.
 *
 * Live ownership: every mount takes the next generation for its container
 * (module state, never a document global), even with an identical request
 * id/owner/labels. A replacement mount retires the previous mount's button
 * callbacks immediately — a saved detached button stays inert even before
 * the old teardown runs. No global/document listeners are ever attached;
 * each button carries exactly one listener.
 *
 * Teardown removes only its own buttons and touches shared container
 * metadata (hidden/aria-hidden) only while still the live generation, so
 * an old teardown can never clear, hide, or relabel a replacement mount.
 * Teardown is idempotent; the live mount's own teardown still clears and
 * hides normally.
 *
 * Focus moves to the selected row only in phase 9 and is truthfully
 * reported. Callbacks always carry the mounted immutable id so the host
 * can drop stale confirmations for a replacement choice.
 */
/**
 * @param {any} doc
 * @param {any} container
 * @param {any} snap
 * @param {any} [handlers]
 */
export function mountNativeChoiceLayer(doc, container, snap, handlers = {}) {
  if (!doc || typeof doc.createElement !== 'function') throw new TypeError('native-choice: document required');
  if (!container) throw new TypeError('native-choice: container required');
  while (container.firstChild) container.removeChild(container.firstChild);
  const mountedId = snap?.id ?? null;
  // Take live ownership first: this retires any previous mount's callbacks
  // in this container immediately, before that mount's teardown runs.
  const myGeneration = Symbol('choice-mount');
  try {
    choiceMountRegistry.set(container, myGeneration);
  } catch { /* expected: container is always an object in practice */ }
  const ctx = {
    doc, container, snap, handlers, mountedId, myGeneration,
    ownedNodes: [], alive: true, press: null,
    interactive: snap?.phase === CHOICE_PHASE_ACTIVE,
  };
  const teardown = () => choiceTeardown(ctx);
  if (isInactiveChoiceSnap(snap)) {
    hideChoiceContainer(container);
    return { focused: null, teardown, id: mountedId };
  }
  assertChoiceRows(snap);
  showChoiceContainer(container, mountedId);
  ctx.press = createChoicePress(ctx);
  for (const row of snap.rows) {
    const b = createChoiceRowButton(ctx, row);
    wireChoiceRowButton(ctx, row, b);
    appendChoiceButton(ctx, b);
  }
  const focused = ctx.interactive ? focusChoiceRow(ctx) : null;
  return { focused, teardown, id: mountedId };
}
