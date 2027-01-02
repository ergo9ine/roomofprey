// @ts-check
import { applyLogicalRect, styleLogicalStage, logicalPointForEvent } from '../native-overlay-scale.js';
import { createNativeMenuPress } from '../native-menu-press.js';
import { isPhoneKeyEvent } from '../native-phone-keys.js';
import { TITLE_INPUT_GATE_MS } from './shared.js';
import { selectionSignature, selectedControlId, describeControls } from './describe.js';
import { keyForEvent, isNativeDeleteNoticeKey, isNativeActivatableTarget, isEditingTarget } from './event-keys.js';

/**
 * Mount real accessible positioned controls for the menu. `hooks` are
 * `{ onIntent(intent), onChange(state) }` (both optional). Returns
 * `{ element, refresh, unmount, activateControl }`. Controls are real
 * buttons positioned at their exact logical hit areas inside a
 * 240x400 stage. Enter/Space on a focused button/link keeps NATIVE
 * activation exactly once (the resulting click routes through the
 * control's own select/confirm handler). Pack1 may opt into keyboard
 * Enter on the current selected main control; numeric 5 and other menu
 * keys route the owner action once. Editing targets, modifier chords,
 * and compositions are never routed. Refresh rebuilds preserve keyboard
 * ownership selection-awarely: navigation that changes the selection
 * focuses the newly selected control, while an unchanged selection
 * keeps the existing focus; focus identity is accepted only for
 * elements inside this stage, so outside controls (even with a
 * matching id) never count as stage-owned and outside focus is never
 * stolen. Animation-only refresh never steals focus from outside the stage.
 * Button boxes are normalized (zero padding/border/margin/minimums,
 * border-box) so the measured border box equals the logical hit
 * rectangle; focus indication uses outline only and never widens hits.
 * Unmount invalidates the controller so pending stale paints can never
 * commit. No offscreen direct-start/test-only controls are created.
 */
export function mountNativeTitleMenu(/** @type {any} */ doc, /** @type {any} */ container, /** @type {any} */ controller, /** @type {any} */ hooks = {}) {
  const ctx = createTitleMountContext(doc, container, controller, hooks);
  return {
    element: ctx.stage,
    refresh: ctx.refresh,
    refreshGate: () => syncTitleGateAttr(ctx),
    unmount: () => unmountTitleMenu(ctx),
    activateControl: (/** @type {any} */ id) => activateTitleControl(ctx, id),
  };
}

function createTitleMountContext(/** @type {any} */ doc, /** @type {any} */ container, /** @type {any} */ controller, /** @type {any} */ hooks) {
  if (!doc || typeof doc.createElement !== 'function') throw new TypeError('native-title-menu: document required');
  if (!container) throw new TypeError('native-title-menu: container required');
  if (!controller || typeof controller.touch !== 'function') throw new TypeError('native-title-menu: controller required');
  const {
    onIntent = null,
    onChange = null,
    isSuspended = null,
    nativeMainEnter = false,
    nativeOkKey = false,
    onNativeMainEnter = null,
    pack1DeleteNoticeAnyKey = false,
    pack1CodeKeys = false,
    nativePointerCoordinates = false,
    nativePointerPress = false,
    onNativePointerPress = null,
    pointForEvent = null,
    endingCatalogReader = null,
  } = hooks;
  const ctx = /** @type {any} */ ({
    doc,
    container,
    controller,
    isSuspended,
    nativeMainEnter,
    nativeOkKey,
    onNativeMainEnter,
    pack1DeleteNoticeAnyKey,
    pack1CodeKeys,
    nativePointerCoordinates,
    nativePointerPress,
    onNativePointerPress,
    pointForEvent,
    // S15-02: the ending cells are named from the footer text (the
    // controller's own ending source plus the host catalog reader).
    endingCatalogReader,
    onIntent,
    onChange,
    stage: null,
    press: null,
    titleGateTimer: null,
    lastView: controller.state.view,
    // Selection signature at the last rebuild; drives selection-aware
    // focus in refresh().
    lastSignature: selectionSignature(controller.state),
    refresh: null,
    emit: null,
    onKeyDown: null,
    onStageClick: null,
  });
  ctx.stage = createTitleMountStage(ctx);
  container.append(ctx.stage);
  ctx.refresh = () => refreshTitleMount(ctx);
  ctx.emit = (/** @type {any} */ result, /** @type {any} */ fromKey = false) => emitTitleMountResult(ctx, result, fromKey);
  ctx.onKeyDown = (/** @type {any} */ event) => handleTitleKeyDown(ctx, event);
  ctx.onStageClick = (/** @type {any} */ event) => handleTitleStageClick(ctx, event);
  // Observable gate flag for the host/test drivers
  // (`data-title-gate="open|closed"` on the stage). The wall-clock
  // gate is read from the controller. Pack1's host refreshes this hint
  // after each Process without rebuilding controls; the one-shot timer
  // retains legacy elapsed-time observation for other callers. It never
  // opens a Process-gated controller merely because time elapsed. The
  // controller still drops early title input; drivers wait on this
  // flag with a bounded poll instead of tapping blindly. No shortcut,
  // no oracle change.
  syncTitleGateAttr(ctx);
  initializeTitleGateTimer(ctx);
  ctx.press = ctx.nativePointerPress ? createNativeMenuPress(ctx.stage,
    (/** @type {any} */ x, /** @type {any} */ y) => ctx.emit(controller.touch(x, y)), {
      isSuspended: () => isTitleMountSuspended(ctx), onActivate: ctx.onNativePointerPress,
      // Approved ROP1-B85 (S12-R3-04): the APK keeps a float touch margin above a truncated ending grid; the port draws and hits that grid from the same float margin.
      pointForEvent: ctx.pointForEvent,
    }) : null;
  if (typeof ctx.stage.addEventListener === 'function') {
    ctx.stage.addEventListener('keydown', ctx.onKeyDown);
    ctx.stage.addEventListener('click', ctx.onStageClick);
  }
  if (ctx.press) ctx.stage.addEventListener('pointerdown', ctx.press.down);
  ctx.refresh();
  return ctx;
}

function createTitleMountStage(/** @type {any} */ ctx) {
  const stage = ctx.doc.createElement('div');
  stage.setAttribute('data-native-title-menu', 'stage');
  // S07-01: pack-1 exposes no menu role/label sentence (native frames draw no such heading); packs 2-6 keep role=menu aria-label='타이틀 메뉴'.
  if ((ctx.controller.state?.packId ?? 1) !== 1) {
    stage.setAttribute('role', 'menu');
    stage.setAttribute('aria-label', '타이틀 메뉴');
  }
  if (stage.style) {
    // Shared logical 240x400 projection: the stage fills the stretched
    // layer (100%) so children track the displayed canvas on
    // resize/fullscreen/mobile. Native art coordinates are untouched.
    styleLogicalStage(stage);
    if (ctx.nativePointerCoordinates) stage.style.pointerEvents = 'auto';
  }
  return stage;
}

function initializeTitleGateTimer(/** @type {any} */ ctx) {
  try {
    ctx.titleGateTimer = setTimeout(() => syncTitleGateAttr(ctx), TITLE_INPUT_GATE_MS);
  } catch {
    /* expected: host may forbid timers on Node/test stubs */
    ctx.titleGateTimer = null;
  }
}

function syncTitleGateAttr(/** @type {any} */ ctx) {
  let open = true;
  try {
    open = typeof ctx.controller.isTitleInputOpen === 'function'
      ? ctx.controller.isTitleInputOpen() === true
      : true;
  } catch {
    open = true;
  }
  try {
    ctx.stage.setAttribute('data-title-gate', open ? 'open' : 'closed');
  } catch {
    /* expected: attribute hint is best-effort on stubs */
  }
}

function isTitleMountSuspended(/** @type {any} */ ctx) {
  return typeof ctx.isSuspended === 'function' ? ctx.isSuspended() === true : false;
}

function titleControlsFor(/** @type {any} */ ctx, /** @type {any} */ state) {
  return describeControls(
    state, ctx.controller.endings ?? null, ctx.endingCatalogReader ?? null, ctx.controller.policy ?? null,
  );
}

function emitTitleMountResult(/** @type {any} */ ctx, /** @type {any} */ result, /** @type {any} */ fromKey = false) {
  const previousView = ctx.lastView;
  if (result.intent && typeof ctx.onIntent === 'function') ctx.onIntent(result.intent);
  if (result.changed && typeof ctx.onChange === 'function') ctx.onChange(result.next, previousView, fromKey);
  ctx.refresh();
}

function activateTitleMountRect(/** @type {any} */ ctx, /** @type {any} */ rect, /** @type {any} */ event = null) {
  if (ctx.press?.swallowClick(event)) return;
  if (isTitleMountSuspended(ctx)) return; // inert leaf ownership: no background action
  // Approved ROP1-B136 (S08-01): strict upper bounds give shared x=120 to option 1 (No).
  const point = ctx.nativePointerCoordinates ? logicalPointForEvent(event, ctx.stage) : null;
  const cx = point?.x ?? rect[0] + rect[2] / 2;
  const cy = point?.y ?? rect[1] + rect[3] / 2;
  ctx.emit(ctx.controller.touch(cx, cy));
}

function handleTitleStageClick(/** @type {any} */ ctx, /** @type {any} */ event) {
  if (ctx.press?.swallowClick(event)) return;
  if (!ctx.nativePointerCoordinates || isTitleMountSuspended(ctx) || event.target !== ctx.stage) return;
  // Approved ROP1-B136 (S08-01): strict upper bounds reject each row's bottom edge.
  const point = logicalPointForEvent(event, ctx.stage);
  if (point) ctx.emit(ctx.controller.touch(point.x, point.y));
}

/** True when a mounted title key event must be ignored entirely. */
function titleKeyDownBlocked(/** @type {any} */ ctx, /** @type {any} */ event) {
  // Suspended (a nogame secondary leaf owns input): the underlying
  // title controls handle nothing and stop nothing, so the host
  // routes the key to the topmost secondary exactly once. Consuming
  // here first would both move the background selection AND fire the
  // leaf action for the same key.
  if (isTitleMountSuspended(ctx)) return true;
  if (!event || event.defaultPrevented === true) return true;
  if (event.isComposing === true) return true;
  if (event.ctrlKey === true || event.metaKey === true || event.altKey === true) return true;
  if (isEditingTarget(event.target)) return true;
  return false;
}

function handleTitleKeyDown(/** @type {any} */ ctx, /** @type {any} */ event) {
  if (titleKeyDownBlocked(ctx, event)) return;
  const action = keyForEvent(event, ctx.pack1CodeKeys);
  if (action === null) return; // modifiers only; chords/editing/composition guarded above
  if (ctx.nativeOkKey === true && action === 'ok') {
    handleTitleNativeOkKey(ctx, event);
    return;
  }
  if (ctx.controller.isConfirmRenderActive) {
    handleTitleConfirmRenderKey(ctx, event, action);
    return;
  }
  if (ctx.controller.state.view === 'delete-notice') {
    handleTitleDeleteNoticeMountKey(ctx, event);
    return;
  }
  // Title wildcard: only the title view consumes 'any' (any-key
  // dismiss per TitleFrame_KeyPressed 0x5e1e8). Everywhere else the
  // key stays untouched (no prevent, no routing), exactly like the
  // old null drop. Pack 1 still drops browser-only aliases: toWipiKey
  // 0x3d634 never forwards them, so they must not dismiss the splash.
  // Phone keys that map to 'any' (0/1/3/7/9/*/#) still do. Packs 2-6
  // keep the wildcard (pack1DeleteNoticeAnyKey stays false).
  if (action === 'any' && ctx.controller.state.view !== 'title') return;
  if (ctx.pack1DeleteNoticeAnyKey === true && action === 'any' && !isPhoneKeyEvent(event)) return;
  handleTitleMenuMountAction(ctx, event, action);
}

function handleTitleNativeOkKey(/** @type {any} */ ctx, /** @type {any} */ event) {
  // NewGame_KeyPressed 0x5a300..0x5a360 installs the confirmation in
  // this key event. Focus, Space and repeats must not turn OK into touch.
  event.preventDefault?.();
  event.stopPropagation?.();
  ctx.onNativeMainEnter?.(event);
  ctx.emit(ctx.controller.pressKey('ok'), true);
}

function handleTitleConfirmRenderKey(/** @type {any} */ ctx, /** @type {any} */ event, /** @type {any} */ action) {
  // MainActivity.dispatchKeyEvent 0x3d574 pc0x11..0x19 (0x3d5a6..
  // 0x3d5b4) queues only a key whose toWipiKey 0x3d634 result is
  // nonzero. A browser-only key resolves to the 'any' wildcard; it must
  // not enter the confirm-render FIFO, because that FIFO replays after
  // NewGameSub_Render and the freshly painted delete notice consumes the
  // next delivered key (NewGameSub_keyPressDelete 0x596fc, no key test).
  if (ctx.pack1DeleteNoticeAnyKey === true && action === 'any'
    && !isPhoneKeyEvent(event)) return;
  event.preventDefault?.();
  event.stopPropagation?.();
  ctx.emit(ctx.controller.pressKey(action), true);
}

function handleTitleDeleteNoticeMountKey(/** @type {any} */ ctx, /** @type {any} */ event) {
  // Pack 1's native delete helper runs before the key switch, so every
  // forwarded phone key acknowledges the armed notice. MainActivity
  // dispatchKeyEvent 0x3d574 queues only keys whose toWipiKey 0x3d634 is
  // nonzero; an unmapped browser key never reaches this owner.
  if (ctx.pack1DeleteNoticeAnyKey === true) {
    if (!isPhoneKeyEvent(event)) return;
    if (event.repeat === true) return;
    if ((event.key === 'Enter' || event.key === ' ') && isNativeActivatableTarget(event.target)) return;
  } else if (!isNativeDeleteNoticeKey(event)) return;
  if (typeof event.preventDefault === 'function') event.preventDefault();
  if (typeof event.stopPropagation === 'function') event.stopPropagation();
  ctx.emit(ctx.controller.pressKey('ok'), true);
}

function handleTitleMenuMountAction(/** @type {any} */ ctx, /** @type {any} */ event, /** @type {any} */ action) {
  const isEnterSpace = event.key === 'Enter' || event.key === ' ';
  if (action === 'ok' && isEnterSpace && isNativeActivatableTarget(event.target)) {
    if (tryTitleFocusedMainEnter(ctx, event)) return;
    // Focused real control: keep native activation exactly once. The
    // browser fires click, which routes through the control's own
    // select/confirm handler below. Routing here as well would both
    // suppress the focused control AND fire the unrelated selected
    // row a second time.
    return;
  }
  if (typeof event.preventDefault === 'function') event.preventDefault();
  if (typeof event.stopPropagation === 'function') event.stopPropagation();
  ctx.emit(ctx.controller.pressKey(action), true);
}

function tryTitleFocusedMainEnter(/** @type {any} */ ctx, /** @type {any} */ event) {
  if (ctx.nativeMainEnter !== true) return false;
  const focusedId = focusedTitleControlId(ctx);
  const state = ctx.controller.state;
  const target = event.target;
  if (!(event.key === 'Enter' && event.repeat !== true
    && state.view === 'main' && target === ctx.doc.activeElement
    && target.disabled !== true && target.isConnected !== false
    && Array.from(ctx.stage.children ?? []).includes(target)
    && focusedId === selectedControlId(state)
    && titleControlsFor(ctx, state).some((/** @type {any} */ control) => control.id === focusedId))) return false;
  // MenuFrame_KeyPressed installs the selected owner before Render.
  // Its focused Enter must not become a stored MainFrame point.
  if (typeof event.preventDefault === 'function') event.preventDefault();
  if (typeof event.stopPropagation === 'function') event.stopPropagation();
  if (typeof ctx.onNativeMainEnter === 'function') ctx.onNativeMainEnter(event);
  ctx.emit(ctx.controller.pressKey('ok'), true);
  return true;
}

function clearTitleNode(/** @type {any} */ node) {
  if (typeof node.replaceChildren === 'function') { node.replaceChildren(); return; }
  while (node.firstChild) node.removeChild(node.firstChild);
}

function styleTitleControlButton(/** @type {any} */ button, /** @type {any} */ rect) {
  // Normalized box with the shared logical projection: percentage
  // placement over 240x400 keeps the exact native hit extents and
  // gaps while tracking the displayed canvas scale. Focus stays
  // visible through outline only.
  applyLogicalRect(button, rect);
  button.style.padding = '0';
  button.style.margin = '0';
  button.style.border = '0';
  button.style.minWidth = '0';
  button.style.minHeight = '0';
  button.style.boxSizing = 'border-box';
  button.style.overflow = 'hidden';
}

function createTitleControlButton(/** @type {any} */ ctx, /** @type {any} */ control, /** @type {any} */ byId) {
  const button = ctx.doc.createElement('button');
  button.setAttribute('type', 'button');
  button.setAttribute('data-control', control.id);
  button.setAttribute('aria-label', control.label);
  if (typeof button.textContent === 'string' || 'textContent' in button) button.textContent = control.label;
  if (button.style) styleTitleControlButton(button, control.rect);
  const rect = control.rect;
  button.addEventListener('click', (/** @type {any} */ event) => activateTitleMountRect(ctx, rect, event));
  byId.set(control.id, button);
  return button;
}

function restoreTitleStageFocus(/** @type {any} */ ctx, /** @type {any} */ state, /** @type {any} */ byId, /** @type {any} */ focusedId, /** @type {any} */ selectionChanged) {
  // Preserve keyboard ownership across the rebuild. Navigation
  // that changed the selection focuses the newly selected control;
  // otherwise the previously focused control keeps focus. Focus
  // outside the stage is untouched.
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

function refreshTitleMount(/** @type {any} */ ctx) {
  // Inert while suspended: background title controls can neither take
  // focus nor natively activate (Enter/Space on a retained focused
  // main button must not fire the underlying row while the leaf owns
  // input). The retained main selection stays intact underneath.
  try {
    if (isTitleMountSuspended(ctx)) ctx.stage.setAttribute('inert', '');
    else ctx.stage.removeAttribute('inert');
  } catch {
    /* expected: inert hint is best-effort on stubs */
  }
  syncTitleGateAttr(ctx);
  const state = ctx.controller.state;
  ctx.lastView = state.view;
  // Selection-aware focus: menu navigation that changes the
  // selection/view moves stage-owned focus to the newly selected
  // control; an unchanged selection/view (animation refresh, or a
  // user merely tabbing to a different control) preserves focus.
  const signature = selectionSignature(state);
  const selectionChanged = signature !== ctx.lastSignature;
  ctx.lastSignature = signature;
  const focusedId = focusedTitleControlId(ctx);
  const stageHadFocus = focusedId !== null || ctx.doc.activeElement === ctx.stage;
  clearTitleNode(ctx.stage);
  const byId = new Map();
  for (const control of titleControlsFor(ctx, state)) {
    ctx.stage.append(createTitleControlButton(ctx, control, byId));
  }
  if (stageHadFocus) restoreTitleStageFocus(ctx, state, byId, focusedId, selectionChanged);
}

function focusedTitleControlId(/** @type {any} */ ctx) {
  const active = ctx.doc.activeElement;
  if (!active || typeof active !== 'object') return null;
  // Accept a data-control id only when ancestry reaches THIS stage:
  // an outside control carrying the same id is never stage-owned.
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

function activateTitleControl(/** @type {any} */ ctx, /** @type {any} */ id) {
  const control = titleControlsFor(ctx, ctx.controller.state).find((/** @type {any} */ entry) => entry.id === id);
  if (!control) throw new RangeError(`native-title-menu: no control ${String(id)}`);
  activateTitleMountRect(ctx, control.rect);
}

function unmountTitleMenu(/** @type {any} */ ctx) {
  const { stage } = ctx;
  if (typeof stage.removeEventListener === 'function') {
    stage.removeEventListener('keydown', ctx.onKeyDown);
    stage.removeEventListener('click', ctx.onStageClick);
  }
  if (ctx.press) stage.removeEventListener('pointerdown', ctx.press.down);
  if (ctx.titleGateTimer !== null) {
    try {
      clearTimeout(ctx.titleGateTimer);
    } catch {
      /* expected: timer teardown on a stubbed host clock */
    }
    ctx.titleGateTimer = null;
  }
  clearTitleNode(stage);
  // Closing the menu invalidates its paint identity: plans captured
  // before this point are stale even if a replacement controller
  // restarts the same numeric revision.
  ctx.controller.invalidate();
  if (stage.parent === ctx.container || (typeof ctx.container.contains === 'function' && ctx.container.contains(stage))) {
    ctx.container.removeChild(stage);
  } else if (stage.parentNode === ctx.container) {
    ctx.container.removeChild(stage);
  } else {
    try {
      ctx.container.removeChild(stage);
    } catch {
      /* expected: stage may already be detached from the host container */
    }
  }
}
