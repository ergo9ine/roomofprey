// @ts-check
import { getActivePatchPolicy } from '../../../../../platform/contracts/patch-policy.js';
import { applyLogicalRect, styleLogicalStage, logicalPointForEvent } from '../native-overlay-scale.js';
import { createNativeMenuPress } from '../native-menu-press.js';
import { keyForEvent, isNativeActivatableTarget, isEditingTarget } from './input.js';
import { selectionSignature, selectedControlId, describeControls, describeExitPanel, exitReturnIntent } from './describe.js';

// ---------------------------------------------------------------------------
// Accessible mounts (injected document only)
// ---------------------------------------------------------------------------

function clearNode(/** @type {any} */ node) {
  if (typeof node.replaceChildren === 'function') { node.replaceChildren(); return; }
  while (node.firstChild) node.removeChild(node.firstChild);
}

/**
 * Mount real accessible positioned controls for the network menu.
 * `hooks` are `{ onIntent(intent), onChange(state) }` (both optional).
 * Returns `{ element, refresh, unmount, activateControl }`. Buttons are
 * normalized hit boxes over the 240x400 stage; Enter/Space on a focused
 * button keeps native activation exactly once (click path only).
 * Unmount invalidates the controller so stale paints never commit.
 */

export function mountNativeNetworkMenu(/** @type {any} */ doc, /** @type {any} */ container, /** @type {any} */ controller, /** @type {any} */ hooks = {}) {
  const ctx = createNetworkMountContext(doc, container, controller, hooks);
  return {
    element: ctx.stage,
    refresh: ctx.refresh,
    unmount: () => unmountNetworkMenu(ctx),
    activateControl: (/** @type {any} */ id) => activateNetworkControl(ctx, id),
  };
}

function createNetworkMountContext(/** @type {any} */ doc, /** @type {any} */ container, /** @type {any} */ controller, /** @type {any} */ hooks) {
  if (!doc || typeof doc.createElement !== 'function') throw new TypeError('native-network-menu: document required');
  if (!container) throw new TypeError('native-network-menu: container required');
  if (!controller || typeof controller.touch !== 'function') throw new TypeError('native-network-menu: controller required');
  const {
    onIntent = null,
    onChange = null,
    isSuspended = null,
    onNativePointerPress = null,
    pointForEvent = null,
    patchPolicy = null,
    policy = null,
  } = hooks;
  /** @type {any} */
  const ctx = {
    doc,
    container,
    controller,
    disposed: false,
    isSuspended,
    lastSignature: selectionSignature(controller.state),
    onIntent,
    onChange,
    onNativePointerPress,
    pointForEvent,
    policy: patchPolicy ?? policy ?? controller.policy ?? getActivePatchPolicy(),
    press: null,
    stage: null,
    refresh: null,
    emit: null,
    onKeyDown: null,
    onStageClick: null,
  };
  ctx.stage = createNetworkMountStage(ctx);
  container.append(ctx.stage);
  ctx.refresh = () => refreshNetworkMenuMount(ctx);
  ctx.emit = (/** @type {any} */ result) => emitNetworkMountResult(ctx, result);
  ctx.onKeyDown = (/** @type {any} */ event) => handleNetworkKeyDown(ctx, event);
  ctx.onStageClick = (/** @type {any} */ event) => handleNetworkStageClick(ctx, event);
  ctx.press = controller.state.owner.packId === 1
    ? createNativeMenuPress(ctx.stage, (/** @type {any} */ x, /** @type {any} */ y) => ctx.emit(controller.touch(x, y)), {
      isSuspended: () => ctx.disposed || isNetworkMountSuspended(ctx),
      onActivate: onNativePointerPress,
      // Strict-original keeps the native float touch margin through the shared
      // inverse viewport transform instead of the draw-origin projection.
      pointForEvent: networkMountPolicyPointForEvent(ctx),
    })
    : null;
  if (typeof ctx.stage.addEventListener === 'function') {
    ctx.stage.addEventListener('keydown', ctx.onKeyDown);
    ctx.stage.addEventListener('click', ctx.onStageClick);
  }
  if (ctx.press) ctx.stage.addEventListener('pointerdown', ctx.press.down);
  ctx.refresh();
  return ctx;
}

function createNetworkMountStage(/** @type {any} */ ctx) {
  const { doc, controller } = ctx;
  const stage = doc.createElement('div');
  stage.setAttribute('data-native-network-menu', 'stage');
  stage.setAttribute('role', 'menu');
  // S23-V01: NetMenu_Render 0x587e8 draws only bank strings on these pages, so the pack-1 stage is named '순위 메뉴' only and the offline explanation is never exposed; packs 2-6 keep the explanation in the label.
  try {
    stage.setAttribute('aria-label', controller.state.owner.packId === 1
      ? '순위 메뉴'
      : `순위 메뉴. ${controller.offlineExplanation}`);
  } catch {
    stage.setAttribute('aria-label', '순위 메뉴');
  }
  if (stage.style) {
    styleLogicalStage(stage);
    stage.style.background = 'transparent';
    stage.style.backgroundColor = 'transparent';
    if (controller.state.owner.packId === 1) stage.style.pointerEvents = 'auto';
  }
  return stage;
}

function isNetworkMountSuspended(/** @type {any} */ ctx) {
  return typeof ctx.isSuspended === 'function' ? ctx.isSuspended() === true : false;
}

// Approved ROP1-B86 (S22-R3-01-net): the APK truncates the draw margin but keeps a float touch margin; the port projects every ranking row through the draw origin.
function networkMountPolicyPointForEvent(/** @type {any} */ ctx) {
  if (typeof ctx.pointForEvent !== 'function' || !ctx.policy.isEnabled('ROP1-B86')) return null;
  return (/** @type {any} */ event) => {
    const point = ctx.pointForEvent(event);
    if (point) {
      ctx.policy.patchFired({
        id: 'ROP1-B86',
        site: 'nativeNetworkMenu.mount.pointerdown',
        detail: { x: point.x, y: point.y },
      });
    }
    return point;
  };
}

function emitNetworkMountResult(/** @type {any} */ ctx, /** @type {any} */ result) {
  if (ctx.disposed) return;
  if (result.intent && typeof ctx.onIntent === 'function') ctx.onIntent(result.intent);
  if (result.changed && typeof ctx.onChange === 'function') ctx.onChange(result.next);
  ctx.refresh();
}

function activateNetworkMountRect(/** @type {any} */ ctx, /** @type {any} */ rect, /** @type {any} */ event = null) {
  if (ctx.press?.swallowClick(event)) return;
  if (ctx.disposed) return;
  if (isNetworkMountSuspended(ctx)) return;
  // Approved ROP1-B136 (S08-01): strict upper bounds give shared x=120 to option 1 (No).
  const point = ctx.controller.state.owner.packId === 1 ? logicalPointForEvent(event, ctx.stage) : null;
  const cx = point?.x ?? rect[0] + rect[2] / 2;
  const cy = point?.y ?? rect[1] + rect[3] / 2;
  ctx.emit(ctx.controller.touch(cx, cy));
}

function handleNetworkStageClick(/** @type {any} */ ctx, /** @type {any} */ event) {
  if (ctx.press?.swallowClick(event)) return;
  if (ctx.disposed || isNetworkMountSuspended(ctx) || ctx.controller.state.owner.packId !== 1 || event.target !== ctx.stage) return;
  // Approved ROP1-B136 (S08-01): the APK's MainFrame_isPointInZone 0x4db48..0x4db68 includes the CSS-excluded edges; Pack 1 uses strict upper bounds.
  const point = logicalPointForEvent(event, ctx.stage);
  if (point) ctx.emit(ctx.controller.touch(point.x, point.y));
}

function isOwnedNetworkControlTarget(/** @type {any} */ ctx, /** @type {any} */ target) {
  if (!isNativeActivatableTarget(target)) return false;
  if (target?.isConnected === false || target?.disabled === true) return false;
  if (typeof ctx.stage.contains === 'function') {
    try {
      if (ctx.stage.contains(target) === true) return true;
    } catch {
      /* expected: injected document stubs may omit a working contains() */
    }
  }
  if (Array.isArray(ctx.stage.children) && ctx.stage.children.includes(target)) return true;
  for (let node = target; node; node = node.parent ?? node.parentNode ?? null) {
    if (node === ctx.stage) return true;
  }
  return false;
}

function isNativeConfirmKey(/** @type {any} */ event) {
  return event.key === 'Enter' || event.key === ' '
    || event.code === 'Enter' || event.code === 'NumpadEnter' || event.code === 'Space';
}

function networkKeyDownBlocked(/** @type {any} */ ctx, /** @type {any} */ event) {
  if (ctx.disposed) return true;
  if (isNetworkMountSuspended(ctx)) return true;
  if (!event || event.defaultPrevented === true) return true;
  if (event.isComposing === true) return true;
  if (event.ctrlKey === true || event.metaKey === true || event.altKey === true) return true;
  return isEditingTarget(event.target);
}

function networkKeyDownAction(/** @type {any} */ ctx, /** @type {any} */ event) {
  // MainActivity.dispatchKeyEvent 0x3d574 / toWipiKey 0x3d634 maps
  // KEYCODE_ENTER to -5 and delivers each key-down directly to
  // NetMenu_KeyPressed 0x5939c without MainFrame_setTouchPoint 0x4df0c.
  const pack1 = ctx.controller.state.owner.packId === 1;
  const pack1ButtonConfirm = pack1 && isNativeConfirmKey(event) && isOwnedNetworkControlTarget(ctx, event.target);
  const action = keyForEvent(event, pack1) ?? (pack1ButtonConfirm ? 'ok' : null);
  if (action === null) return null;
  const isEnterSpace = event.key === 'Enter' || event.key === ' ';
  if (action === 'ok' && isEnterSpace && isNativeActivatableTarget(event.target) && !pack1ButtonConfirm) return null;
  return action;
}

function handleNetworkKeyDown(/** @type {any} */ ctx, /** @type {any} */ event) {
  if (networkKeyDownBlocked(ctx, event)) return;
  const action = networkKeyDownAction(ctx, event);
  if (action === null) return;
  if (typeof event.preventDefault === 'function') event.preventDefault();
  if (typeof event.stopPropagation === 'function') event.stopPropagation();
  ctx.emit(ctx.controller.pressKey(action));
}

function styleNetworkControlButton(/** @type {any} */ button, /** @type {any} */ rect) {
  applyLogicalRect(button, rect);
  button.style.padding = '0';
  button.style.margin = '0';
  button.style.border = '0';
  button.style.minWidth = '0';
  button.style.minHeight = '0';
  button.style.boxSizing = 'border-box';
  button.style.overflow = 'hidden';
  // Visually transparent hit area: original art stays visible.
  // Accessible names stay via aria-label/textContent; exact rects kept.
  button.style.background = 'transparent';
  button.style.backgroundColor = 'transparent';
  button.style.color = 'transparent';
  button.style.boxShadow = 'none';
  button.style.textShadow = 'none';
  button.style.outline = 'none';
}

function createNetworkControlButton(/** @type {any} */ ctx, /** @type {any} */ control, /** @type {any} */ byId) {
  const button = ctx.doc.createElement('button');
  button.setAttribute('type', 'button');
  button.setAttribute('data-control', control.id);
  button.setAttribute('aria-label', control.label);
  if (typeof button.textContent === 'string' || 'textContent' in button) button.textContent = control.label;
  if (button.style) styleNetworkControlButton(button, control.rect);
  const rect = control.rect;
  button.addEventListener('click', (/** @type {any} */ event) => activateNetworkMountRect(ctx, rect, event));
  byId.set(control.id, button);
  return button;
}

function restoreNetworkStageFocus(/** @type {any} */ ctx, /** @type {any} */ state, /** @type {any} */ byId, /** @type {any} */ focusedId, /** @type {any} */ selectionChanged) {
  const targetId = selectionChanged ? selectedControlId(state) : focusedId;
  const restore = (targetId !== null && byId.get(targetId)) || byId.get(selectedControlId(state));
  if (restore && typeof restore.focus === 'function') {
    try {
      restore.focus();
    } catch {
      /* expected: focus is best-effort on detached or stubbed hosts */
    }
  }
}

function refreshNetworkMenuMount(/** @type {any} */ ctx) {
  if (ctx.disposed) return;
  const { controller, doc, stage } = ctx;
  const state = controller.state;
  const signature = selectionSignature(state);
  const selectionChanged = signature !== ctx.lastSignature;
  ctx.lastSignature = signature;
  const focusedId = focusedNetworkControlId(ctx);
  const stageHadFocus = focusedId !== null || doc.activeElement === stage;
  clearNode(stage);
  const byId = new Map();
  for (const control of describeControls(state)) {
    stage.append(createNetworkControlButton(ctx, control, byId));
  }
  if (stageHadFocus) restoreNetworkStageFocus(ctx, state, byId, focusedId, selectionChanged);
}

function focusedNetworkControlId(/** @type {any} */ ctx) {
  const active = ctx.doc.activeElement;
  if (!active || typeof active !== 'object') return null;
  let node = active;
  let found = null;
  while (node) {
    if (node === ctx.stage) return found;
    if (found === null && typeof node.getAttribute === 'function') {
      try {
        const id = node.getAttribute('data-control');
        if (typeof id === 'string' && id.length > 0) found = id;
      } catch {
        return null;
      }
    }
    node = node.parent ?? node.parentNode ?? null;
  }
  return null;
}

function activateNetworkControl(/** @type {any} */ ctx, /** @type {any} */ id) {
  if (ctx.disposed) return null;
  // NetMenu_KeyPressed 0x593cc/0x59408 keeps retired Yes/No inputs locked on page 3.
  if (ctx.controller.state.owner.packId === 1 && ctx.controller.state.netState === 3
    && (id === 'network-opt-0' || id === 'network-opt-1')) return null;
  const control = describeControls(ctx.controller.state).find((/** @type {any} */ entry) => entry.id === id);
  if (!control) throw new RangeError(`native-network-menu: no control ${String(id)}`);
  activateNetworkMountRect(ctx, control.rect);
  return id;
}

function unmountNetworkMenu(/** @type {any} */ ctx) {
  if (ctx.disposed) return;
  ctx.disposed = true;
  const { stage } = ctx;
  if (typeof stage.removeEventListener === 'function') {
    stage.removeEventListener('keydown', ctx.onKeyDown);
    stage.removeEventListener('click', ctx.onStageClick);
  }
  if (ctx.press) stage.removeEventListener('pointerdown', ctx.press.down);
  clearNode(stage);
  ctx.controller.invalidate();
  try {
    ctx.container.removeChild(stage);
  } catch {
    /* expected: stage may already be detached from the host container */
  }
}

/**
 * Mount the explicit local exit adapter: one instruction plus one
 * return control. The panel never closes the tab, deletes saves, or
 * calls a service; activation emits the truthful local return intent.
 */

export function mountNativeExitAdapter(/** @type {any} */ doc, /** @type {any} */ container, /** @type {any} */ hooks = {}) {
  if (!doc || typeof doc.createElement !== 'function') throw new TypeError('native-network-menu: document required');
  if (!container) throw new TypeError('native-network-menu: container required');
  const { onIntent = null } = hooks;
  const panel = describeExitPanel();

  const stage = doc.createElement('div');
  stage.setAttribute('data-native-exit-adapter', 'stage');
  stage.setAttribute('role', 'dialog');
  stage.setAttribute('aria-label', '게임 종료 안내');
  if (stage.style) styleLogicalStage(stage);
  container.append(stage);
  let disposed = false;

  const note = doc.createElement('p');
  if (typeof note.textContent === 'string' || 'textContent' in note) note.textContent = panel.instruction;
  stage.append(note);

  const button = doc.createElement('button');
  button.setAttribute('type', 'button');
  button.setAttribute('data-control', 'exit-return');
  button.setAttribute('aria-label', panel.returnLabel);
  if (typeof button.textContent === 'string' || 'textContent' in button) button.textContent = panel.returnLabel;
  button.addEventListener('click', () => {
    if (disposed) return;
    if (typeof onIntent === 'function') onIntent(exitReturnIntent());
  });
  stage.append(button);

  const unmount = () => {
    if (disposed) return;
    disposed = true;
    clearNode(stage);
    try { container.removeChild(stage); } catch { /* expected: adapter stage already detached */ }
  };

  return { element: stage, unmount, panel };
}
