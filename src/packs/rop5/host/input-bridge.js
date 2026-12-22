// @ts-check
/**
 * Pack 5 input bridge: canvas pointer events and document keydown mapped to
 * the boot host's native-shaped touch/key records, plus the BackLog / router /
 * GameMenu / exit-confirm Escape lane.
 *
 * One bridge serves real DOM events and the runtime input port: every event
 * shape is handled once (identity WeakSet + same-task shape Set), so a canvas
 * handler plus the port's bubbling doc subscription never double-enqueue,
 * while a DOM-free harness can drive the same paths through
 * `ports.input.subscribe`.
 */

import { isEditableKeyTarget, isPlainEscapeKey } from '../../../runtime/shell.js';
import { ROP5_INTRO_FORM_ID, ROP5_TITLE_FORM_ID, ROP5_TITLE_FORM_S_ID } from './boot.js';
import { rop5IntroHoverRegAt } from './title-router.js';
import { rop5BacklogWheel } from '../ui/backlog.js';
import { rop5HandleInvenWheel, rop5InvenWheel } from '../ui/inven.js';
import {
  rop5WorldMapDragBegin,
  rop5WorldMapDragEnd,
  rop5WorldMapDragMove,
  rop5WorldMapWheel,
} from '../ui/worldmap.js';
import { rop5InvestigationWheel } from '../ui/inquiry.js';

const ROP5_PRETITLE_CURSOR_RECTS = Object.freeze({
  53: Object.freeze([
    Object.freeze({ x: 220, y: 362, w: 486, h: 120 }),
    Object.freeze({ x: 373, y: 532, w: 197, h: 89 }),
  ]),
  54: Object.freeze([
    Object.freeze({ x: 280, y: 322, w: 392, h: 100 }),
    Object.freeze({ x: 406, y: 551, w: 155, h: 63 }),
  ]),
});

/**
 * @param {any} ctx
 * @param {any} event
 * @returns {boolean}
 */
function tryRouterEscape(ctx, event) {
  if (typeof ctx.onRouterEscape !== 'function') return false;
  const routed = ctx.onRouterEscape();
  if (routed?.handled !== true) return false;
  event.preventDefault?.();
  return true;
}

/**
 * @param {any} ctx
 * @param {any} event
 * @returns {'popup-dismissed' | 'backlog-closed' | null}
 */
function resolveOverlayEscape(ctx, event) {
  if (ctx.popupState && ctx.popupState !== 'none') {
    event.preventDefault?.();
    ctx.onDismissPopup?.();
    return 'popup-dismissed';
  }
  // [P5-UI-10] Form 9 is the focused form while it exists: Escape closes the
  // log (its native BackBtn leg) BEFORE the game-menu lane can open a menu
  // behind/under the veil.
  if (ctx.isBacklogOpen === true) {
    event.preventDefault?.();
    ctx.onCloseBacklog?.();
    return 'backlog-closed';
  }
  return null;
}

/**
 * @param {any} ctx
 * @param {any} event
 * @returns {'game-menu' | 'none'}
 */
function openGameMenuEscape(ctx, event) {
  if (typeof ctx.onOpenGameMenu !== 'function') return 'none';
  event.preventDefault?.();
  ctx.onOpenGameMenu();
  return 'game-menu';
}

/**
 * @param {any} ctx
 * @param {any} event
 * @returns {'exit-confirm' | 'exit'}
 */
function finishIntroEscape(ctx, event) {
  event.preventDefault?.();
  if (typeof ctx.onOpenExitConfirm === 'function' && ctx.onOpenExitConfirm() !== false) {
    return 'exit-confirm';
  }
  ctx.onExit?.();
  return 'exit';
}

/**
 * Handle Escape on Pack 5: BackLog dismiss, router/modal cancel, Field
 * GameMenu, or the F59 exit confirm on Intro/RouteMap.
 *
 * @param {object} ctx
 * @returns {'none' | 'backlog-closed' | 'router' | 'popup-dismissed' | 'game-menu' | 'exit-confirm' | 'exit'}
 */
export function handleRoP5EscapeKey(ctx) {
  const {
    event,
    isHidden,
    isSuspended,
    isPlayActive,
    hasRouterStack,
    formId,
    formState,
    isPlainEscape,
  } = ctx ?? {};
  const plainEscape = typeof isPlainEscape === 'function' ? isPlainEscape(event) : isPlainEscapeKey(event);
  if (!plainEscape || isHidden || isSuspended) return 'none';
  if (tryRouterEscape(ctx, event)) return 'router';
  const overlay = resolveOverlayEscape(ctx, event);
  if (overlay) return overlay;
  if (isPlayActive) return openGameMenuEscape(ctx, event);
  // Idle top-level title surfaces (Intro 44, pre-title 53/54) open the F59
  // exit confirm; the RouteMap stack above handles its own Escape leg.
  const isExitForm = formId === ROP5_INTRO_FORM_ID || formId === ROP5_TITLE_FORM_ID || formId === ROP5_TITLE_FORM_S_ID;
  if (hasRouterStack || !isExitForm || formState === 'closed') return 'none';
  return finishIntroEscape(ctx, event);
}

/**
 * @param {any} canvas
 * @param {{ width: number, height: number }} surface
 * @param {any} event
 * @returns {{ x: number, y: number } | null}
 */
function fallbackProject(canvas, surface, event) {
  if (!canvas || typeof canvas.getBoundingClientRect !== 'function') return null;
  const live = canvas.getBoundingClientRect();
  if (!live) return null;
  const clientW = Number(canvas.clientWidth);
  const clientH = Number(canvas.clientHeight);
  const width = Number.isFinite(clientW) && clientW > 0 ? clientW : Number(live.width);
  const height = Number.isFinite(clientH) && clientH > 0 ? clientH : Number(live.height);
  if (!(width > 0 && height > 0)) return null;
  const x = Number(event?.clientX);
  const y = Number(event?.clientY);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const left = Number(live.left) || 0;
  const top = Number(live.top) || 0;
  const offsetX = Number.isFinite(Number(canvas.clientLeft)) ? Number(canvas.clientLeft) : 0;
  const offsetY = Number.isFinite(Number(canvas.clientTop)) ? Number(canvas.clientTop) : 0;
  const logicalW = Number(surface?.width) > 0 ? Number(surface.width) : 1;
  const logicalH = Number(surface?.height) > 0 ? Number(surface.height) : 1;
  return {
    x: Math.floor(((x - left - offsetX) * logicalW) / Math.max(1, width)),
    y: Math.floor(((y - top - offsetY) * logicalH) / Math.max(1, height)),
  };
}

/**
 * @param {any} ports
 * @param {any} canvas
 * @param {{ width: number, height: number }} surface
 * @param {any} event
 * @returns {{ x: number, y: number } | null}
 */
function projectPoint(ports, canvas, surface, event) {
  const boxed = fallbackProject(canvas, surface, event);
  if (boxed) return boxed;
  let point = null;
  try {
    point = ports.input.projectClientPoint?.(event, surface.width, surface.height) ?? null;
  } catch {
    /* expected: a synthetic event without client coordinates */
    point = null;
  }
  if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
    return { x: Math.floor(point.x), y: Math.floor(point.y) };
  }
  return null;
}

/** @param {any} ports @param {any} event @returns {boolean} */
function isPrimaryPress(ports, event) {
  if (!event || event.isPrimary === false) return false;
  if (typeof ports.input.isPrimaryButton === 'function') return ports.input.isPrimaryButton(event) !== false;
  return event.button === undefined || event.button === 0;
}

/** @param {any} event @returns {string} */
function signatureOf(event) {
  if (!event || typeof event.type !== 'string') return '';
  if (event.type.startsWith('pointer') || event.type === 'lostpointercapture') {
    return `${event.type}:${event.clientX}:${event.clientY}:${event.pointerId}:${event.button}:${event.buttons ?? ''}`;
  }
  return `${event.type}:${event.key}:${event.keyCode}`;
}

/**
 * Build the mutable bridge runtime: listeners, pressed point, dedupe sets.
 * @param {any} args
 * @returns {any}
 */
function createBridge(args) {
  return {
    ...args,
    doc: args.doc ?? null,
    scope: args.scope ?? null,
    pressPoint: null,
    seen: new WeakSet(),
    recent: new Set(),
    bound: [],
    wheelSeen: new WeakSet(),
    tapSeq: 0,
    controller: typeof AbortController === 'function' ? new AbortController() : null,
  };
}

/** @param {any} rt @returns {any} */
const bootOf = (rt) => (rt.isActive() ? rt.getBoot() : null);

/** @param {any} rt @returns {boolean} */
const titleRouterActive = (rt) => !rt.isPlayActive() && ((rt.getRouter()?.stackOf?.()?.length ?? 0) > 0);

/** @param {any} rt @param {(event: any) => void} handler @returns {(event: any) => void} */
function once(rt, handler) {
  return (event) => {
    if (event && typeof event === 'object') {
      if (rt.seen.has(event)) return;
      rt.seen.add(event);
      const signature = signatureOf(event);
      if (signature) {
        if (rt.recent.has(signature)) return;
        rt.recent.add(signature);
        Promise.resolve().then(() => rt.recent.delete(signature));
      }
    }
    handler(event);
  };
}

/** @param {any} rt @param {any} target @param {string} type @param {any} handler @param {any} [options] @returns {void} */
function listen(rt, target, type, handler, options) {
  if (!target || typeof target.addEventListener !== 'function') return;
  const opts = options === undefined
    ? (rt.controller ? { signal: rt.controller.signal } : undefined)
    : { ...options, ...(rt.controller ? { signal: rt.controller.signal } : {}) };
  if (rt.scope && typeof rt.scope.addEventListener === 'function') {
    rt.scope.addEventListener(target, type, handler, opts);
  } else {
    target.addEventListener(type, handler, opts);
  }
  if (Array.isArray(rt.bound)) {
    rt.bound.push({ target, type, handler, capture: Boolean(options?.capture) });
  }
}

function pointInRect(rect, x, y) {
  return Boolean(rect) && Number.isFinite(rect.x) && Number.isFinite(rect.y)
    && Number.isFinite(rect.w) && Number.isFinite(rect.h)
    && x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
}

function surfaceSize(rt) {
  const width = Number(rt.designSurface?.width);
  const height = Number(rt.designSurface?.height);
  return { width: width > 0 ? width : 960, height: height > 0 ? height : 640 };
}

function isBackdropRow(row, width, height) {
  const rect = row?.rect;
  if (!rect || typeof rect !== 'object') return true;
  if (rect.w >= width * 0.9 && rect.h >= height * 0.9) return true;
  const panel = String(row.panel ?? '');
  return panel === 'pnlCard' || panel === 'BGArea' || panel === 'pnlBG'
    || /alltouch/i.test(panel) || panel.startsWith('pnlBG');
}

function rowCursorStyle(row, dragging) {
  const kind = String(row?.kind ?? '');
  const panel = String(row?.panel ?? '');
  if (kind === 'route-scroll' || kind === 'pan' || panel === 'RouteMapArea' || panel === 'HScrollBar') {
    return dragging ? 'grabbing' : 'grab';
  }
  if (row?.disabled === true) return 'default';
  return 'pointer';
}

function routerCursorAt(rt, router, x, y, dragging) {
  let stack = [];
  try { stack = router?.stackOf?.() ?? []; } catch { stack = []; }
  if (!Array.isArray(stack) || stack.length === 0) return null;
  const screen = stack[stack.length - 1]?.screen ?? null;
  if (!screen) return 'default';
  const surface = surfaceSize(rt);
  let rows = [];
  try { rows = router.rowsOf?.(screen) ?? []; } catch { rows = []; }
  let hit = null;
  for (const row of rows) {
    if (!row || isBackdropRow(row, surface.width, surface.height)) continue;
    if (!pointInRect(row.rect, x, y)) continue;
    if (!hit || (row.reg ?? -1) >= (hit.reg ?? -1)) hit = row;
  }
  if (hit) return rowCursorStyle(hit, dragging);
  if (screen === 'route' || screen === 'worldmap') return dragging ? 'grabbing' : 'grab';
  return 'default';
}

function preTitleCursorHit(rt, formId, boot, x, y) {
  let calls = null;
  try { calls = boot?.drawList?.()?.calls ?? null; } catch { calls = null; }
  if (Array.isArray(calls)) {
    for (const call of calls) {
      if (call?.reg !== 28 && call?.reg !== 29) continue;
      if (pointInRect(call.control ?? call.rect, x, y)) return true;
    }
  }
  const rects = ROP5_PRETITLE_CURSOR_RECTS[formId] ?? [];
  return rects.some((rect) => pointInRect(rect, x, y));
}

function titleCursorAt(rt, boot, x, y) {
  let formId = null;
  try { formId = boot?.formIdOf?.() ?? null; } catch { formId = null; }
  if (!Number.isInteger(formId)) {
    const raw = Number(rt.canvas?.dataset?.rop5Form);
    if (Number.isInteger(raw)) formId = raw;
  }
  if (formId === ROP5_INTRO_FORM_ID || formId === 44) {
    let calls = null;
    try { calls = boot?.drawList?.()?.calls ?? null; } catch { calls = null; }
    if (Array.isArray(calls) && rop5IntroHoverRegAt(calls, x, y, rt.designSurface) !== null) return 'pointer';
    return 'default';
  }
  if (formId === ROP5_TITLE_FORM_ID || formId === ROP5_TITLE_FORM_S_ID || formId === 53 || formId === 54) {
    return preTitleCursorHit(rt, formId, boot, x, y) ? 'pointer' : 'default';
  }
  return 'default';
}

function playOf(rt) {
  const boot = bootOf(rt);
  for (const getter of [rt.getPlay, rt.getPlayLoop, boot?.getPlay]) {
    if (typeof getter !== 'function') continue;
    try {
      const value = getter();
      if (value && typeof value === 'object') return value;
    } catch { /* expected: optional play getter */ }
  }
  for (const value of [rt.play, rt.playLoop, boot?.play, boot?.playLoop]) {
    if (value && typeof value === 'object') return value;
  }
  if (boot && (typeof boot.backlogOpenOf === 'function' || typeof boot.invenOf === 'function' || typeof boot.sceneView === 'function')) {
    return boot;
  }
  return null;
}

function invenCursorAt(model, x, y) {
  const rects = model?.rects;
  if (!rects) return 'default';
  const targets = [rects.useButton, rects.LArrow, rects.RArrow, ...(rects.passButtons ?? []), ...(rects.itemSlots ?? [])];
  return targets.some((rect) => pointInRect(rect, x, y)) ? 'pointer' : 'default';
}

function fieldObjectRect(object, camX, camY) {
  const box = object.box ?? object.rect ?? null;
  if (box) return box;
  const x = Number.isFinite(object.screenX) ? object.screenX : (Number(object.x) || 0) - camX;
  const y = Number.isFinite(object.screenY) ? object.screenY : (Number(object.y) || 0) - camY;
  return { x, y, w: object.w, h: object.h };
}

function fieldObjectsHit(view, x, y) {
  const objects = view?.objects;
  if (!Array.isArray(objects)) return false;
  const camera = view.camera ?? {};
  const camX = Number(camera.x) || 0;
  const camY = Number(camera.y) || 0;
  for (const object of objects) {
    if (!object || object.visible === false) continue;
    const interactive = object.door === true || object.observable === true
      || object.interactive === true || (object.action !== undefined && object.action !== 0);
    if (!interactive) continue;
    if (pointInRect(fieldObjectRect(object, camX, camY), x, y)) return true;
  }
  return false;
}

function sceneFxHit(fx, x, y) {
  if (!Array.isArray(fx)) return false;
  for (const op of fx) {
    if (!op || typeof op !== 'object') continue;
    if (op.kind === 'observe-hotspot' && pointInRect(op.box, x, y)) return true;
    if ((op.door === true || op.observable === true) && pointInRect(op.box ?? op.rect, x, y)) return true;
  }
  return false;
}

function fieldElementsHit(elements, x, y) {
  if (!Array.isArray(elements)) return false;
  for (const element of elements) {
    if (!element || typeof element !== 'object') continue;
    const interactive = element.door === true || element.observable === true
      || element.interactive === true || element.action > 0 || element.kind === 'observe-hotspot';
    if (!interactive) continue;
    const box = element.box ?? element.rect
      ?? (Number.isFinite(element.screenX) && Number.isFinite(element.screenY)
        ? { x: element.screenX, y: element.screenY, w: element.w, h: element.h } : null);
    if (pointInRect(box, x, y)) return true;
  }
  return false;
}

function sceneFieldHit(scene, x, y) {
  if (!scene || typeof scene !== 'object') return false;
  if (sceneFxHit(scene.fx, x, y)) return true;
  const field = scene.field;
  if (!field) return false;
  return fieldObjectsHit(field, x, y) || fieldElementsHit(field.elements, x, y);
}

function playCursorHook(play, x, y) {
  if (typeof play?.cursorAt !== 'function') return null;
  try {
    const value = play.cursorAt(x, y);
    return typeof value === 'string' ? value : null;
  } catch { return null; }
}

function playOverlayCursor(play, x, y) {
  const inven = (typeof play.invenOf === 'function' ? play.invenOf() : null) ?? play.invenDrawer ?? play.inven ?? null;
  if (inven && inven.open !== false && (inven.open === true || inven.rects)) return invenCursorAt(inven, x, y);
  let backlogOpen = Boolean(play.backlogOpen);
  if (typeof play.backlogOpenOf === 'function') {
    try { backlogOpen = Boolean(play.backlogOpenOf()); } catch { backlogOpen = false; }
  }
  return backlogOpen ? 'default' : null;
}

function playFieldHookHit(play, x, y) {
  for (const name of ['fieldTouchTargetAt', 'fieldObjectAt', 'fieldTargetAt', 'hitField', 'fieldHitAt']) {
    if (typeof play[name] !== 'function') continue;
    try { if (play[name](x, y)) return true; } catch { /* expected: optional field hit hook */ }
  }
  return false;
}

function playFieldViews(play) {
  let scene = null;
  try { if (typeof play.sceneView === 'function') scene = play.sceneView(); } catch { scene = null; }
  let rawField = play.fieldView ?? play.fieldState ?? null;
  if (!rawField && typeof play.fieldOf === 'function') {
    try { rawField = play.fieldOf(); } catch { rawField = null; }
  }
  return { scene, rawField };
}

function playCursorAt(rt, play, x, y, dragging) {
  if (!play || typeof play !== 'object') return 'default';
  const hooked = playCursorHook(play, x, y);
  if (hooked) return hooked;
  const overlay = playOverlayCursor(play, x, y);
  if (overlay) return overlay;
  if (playFieldHookHit(play, x, y)) return 'pointer';
  const { scene, rawField } = playFieldViews(play);
  if (sceneFieldHit(scene, x, y) || fieldObjectsHit(rawField, x, y)) return 'pointer';
  const hasField = Boolean(rawField || scene?.slm
    || (scene?.field && Array.isArray(scene.field.elements) && scene.field.elements.length > 0));
  if (!hasField) return 'default';
  return dragging ? 'grabbing' : 'grab';
}

function cursorAt(rt, x, y, dragging) {
  let router = null;
  try { router = rt.getRouter?.() ?? null; } catch { router = null; }
  if (router && (router.stackOf?.()?.length ?? 0) > 0) return routerCursorAt(rt, router, x, y, dragging);
  let playActive = false;
  try { playActive = Boolean(rt.isPlayActive?.()); } catch { playActive = false; }
  if (playActive) {
    const play = playOf(rt);
    return play ? playCursorAt(rt, play, x, y, dragging) : 'default';
  }
  const boot = bootOf(rt);
  return boot ? titleCursorAt(rt, boot, x, y) : 'default';
}

function updateCanvasCursor(rt, x, y, dragging) {
  const style = rt.canvas?.style;
  if (!style || typeof style !== 'object') return;
  let cursor = 'default';
  try { cursor = cursorAt(rt, x, y, dragging) ?? 'default'; } catch { cursor = 'default'; }
  if (style.cursor === cursor) return;
  try { style.cursor = cursor; } catch { /* expected: read-only style mock */ }
}

function wheelDelta(event) {
  const mode = Number(event?.deltaMode ?? 0);
  const scale = mode === 1 ? 16 : (mode === 2 ? 480 : 1);
  const dx = Number(event?.deltaX ?? 0);
  const dy = Number(event?.deltaY ?? 0);
  return { x: (Number.isFinite(dx) ? dx : 0) * scale, y: (Number.isFinite(dy) ? dy : 0) * scale };
}

function callRouterWheel(router, screen, event) {
  for (const name of ['wheel', 'handleWheel', 'wheelOf']) {
    if (typeof router?.[name] !== 'function') continue;
    try {
      const result = router[name](screen, event);
      if (result === true || (result && typeof result === 'object' && result.handled === true)) return true;
    } catch { /* expected: optional router wheel hook */ }
  }
  return false;
}

function routeWheel(rt, router, event, delta) {
  if (callRouterWheel(router, 'route', event)) return true;
  let metrics = null;
  let rows = [];
  try {
    metrics = router.routeMetricsOf?.('route') ?? null;
    rows = router.rowsOf?.('route') ?? [];
  } catch { rows = []; }
  const track = rows.find((row) => row?.kind === 'route-scroll' || row?.panel === 'HScrollBar')?.rect ?? null;
  const maxScroll = Number(metrics?.maxScroll) || 0;
  if (!track || !(maxScroll > 0) || typeof router.feed !== 'function') return false;
  const value = Math.abs(delta.x) > Math.abs(delta.y) ? delta.x : delta.y;
  if (!value) return false;
  const steps = Math.max(1, Math.round(Math.abs(value) / 100)) * (value > 0 ? 1 : -1);
  const current = Number(metrics?.scrollX) || 0;
  const span = Math.max(1, Math.round(track.w / 8));
  const next = Math.max(0, Math.min(maxScroll, current + steps * span));
  const x = track.x + (next / maxScroll) * track.w;
  const y = track.y + track.h / 2;
  try {
    router.feed('press', x, y);
    const out = router.feed('release', x, y);
    return out?.handled !== false;
  } catch { return false; }
}

function pageRowsWheel(router, screen, delta, event) {
  if (callRouterWheel(router, screen, event)) return true;
  let rows = [];
  try { rows = router.rowsOf?.(screen) ?? []; } catch { rows = []; }
  const value = Math.abs(delta.y) >= Math.abs(delta.x) ? delta.y : delta.x;
  if (!value) return false;
  const wantNext = value > 0;
  const match = (row, next) => {
    const kind = String(row?.kind ?? '');
    const panel = String(row?.panel ?? '');
    return next ? (kind === 'next' || /next/i.test(panel)) : (kind === 'prev' || /prev/i.test(panel));
  };
  const row = rows.find((item) => match(item, wantNext));
  if (!row || row.disabled === true || !row.rect || typeof router.feed !== 'function') return false;
  const x = Math.floor(row.rect.x + row.rect.w / 2);
  const y = Math.floor(row.rect.y + row.rect.h / 2);
  try {
    router.feed('press', x, y);
    const out = router.feed('release', x, y);
    return out?.handled !== false;
  } catch { return false; }
}

/** Live worldmap view when (and only when) it tops the router stack. */
function worldmapTopView(rt) {
  let router = null;
  try { router = rt.getRouter?.() ?? null; } catch { router = null; }
  if (!router) return null;
  let stack = [];
  try { stack = router.stackOf?.() ?? []; } catch { stack = []; }
  if (!Array.isArray(stack) || stack.length === 0 || stack[stack.length - 1]?.screen !== 'worldmap') return null;
  let view = null;
  try { view = router.vmViewOf?.('worldmap') ?? null; } catch { view = null; }
  if (!view || typeof view !== 'object' || view.closed === true) return null;
  return { router, view };
}

function worldmapSetView(router, view) {
  try { router.vmSetView?.('worldmap', view); } catch { /* expected: optional vm view setter */ }
}

/** Begin a worldmap drag in the live view (the press still forwards to the
 *  boot/router lane, which owns tap activation). Select-pan / exit
 *  transitions (state >= 3) own the camera, so drags stay out of them. */
function worldmapDragBegin(rt, x, y) {
  const ctx = worldmapTopView(rt);
  if (!ctx) return false;
  if (Number.isInteger(ctx.view.state) && ctx.view.state >= 3) return false;
  const surface = surfaceSize(rt);
  try {
    rop5WorldMapDragBegin(ctx.view, x, y, { viewW: surface.width, viewH: surface.height });
  } catch { return false; }
  worldmapSetView(ctx.router, ctx.view);
  return true;
}

function worldmapDragMove(rt, x, y) {
  const ctx = worldmapTopView(rt);
  if (!ctx || !ctx.view.drag) return false;
  const surface = surfaceSize(rt);
  let step = null;
  try { step = rop5WorldMapDragMove(ctx.view, x, y, { viewW: surface.width, viewH: surface.height }); } catch { step = null; }
  if (!step) return false;
  worldmapSetView(ctx.router, ctx.view);
  return true;
}

/** Finish a worldmap drag at release: 'moved' (a pan — the release is
 *  swallowed so it can never tap a pin), 'tap' (below the drag threshold
 *  — the release forwards to the router's release-inside activation), or
 *  null (no live drag was running). */
function worldmapDragEnd(rt, x, y) {
  const ctx = worldmapTopView(rt);
  if (!ctx || !ctx.view.drag) return null;
  const surface = surfaceSize(rt);
  const opts = { viewW: surface.width, viewH: surface.height };
  let step = null;
  try { step = rop5WorldMapDragMove(ctx.view, x, y, opts); } catch { step = null; }
  if (step?.moved === true) {
    try { rop5WorldMapDragEnd(ctx.view, x, y, opts); } catch { ctx.view.drag = null; }
    worldmapSetView(ctx.router, ctx.view);
    return 'moved';
  }
  ctx.view.drag = null;
  worldmapSetView(ctx.router, ctx.view);
  return 'tap';
}

function worldmapDragCancel(rt) {
  const ctx = worldmapTopView(rt);
  if (!ctx || !ctx.view.drag) return false;
  ctx.view.drag = null;
  worldmapSetView(ctx.router, ctx.view);
  return true;
}

function worldmapWheel(router, event) {
  let view = null;
  try { view = router.vmViewOf?.('worldmap') ?? null; } catch { view = null; }
  if (!view || typeof view !== 'object') return false;
  let moved = false;
  try { moved = rop5WorldMapWheel(view, event) === true; } catch { moved = false; }
  if (!moved) return false;
  try { router.vmSetView?.('worldmap', view); } catch { /* expected: optional vm view setter */ }
  return true;
}

function investigationWheel(router, screen, event, point, surface) {
  let view = null;
  try { view = router.vmViewOf?.(screen) ?? null; } catch { view = null; }
  if (!view || typeof view !== 'object') return false;
  const carrierData = { vmView: view };
  if (Number.isFinite(point?.x)) carrierData.x = point.x;
  if (Number.isFinite(surface?.width)) carrierData.width = surface.width;
  if (Number.isFinite(surface?.height)) carrierData.height = surface.height;
  const carrier = Object.freeze(carrierData);
  let result = null;
  try { result = rop5InvestigationWheel(carrier, event); } catch { result = null; }
  if (!result || result === carrier) return false;
  const next = result.vmView ?? view;
  if (next && next !== view) {
    try { router.vmSetView?.(screen, next); } catch { /* expected: optional vm view setter */ }
  }
  if (Array.isArray(result.fx) && typeof router.applyVmFx === 'function') {
    try { router.applyVmFx(screen, result.fx); } catch { /* expected: optional vm fx hook */ }
  }
  return next !== view || result.handled === true;
}

function routerWheel(rt, router, event, point) {
  if (!router) return false;
  let stack = [];
  try { stack = router.stackOf?.() ?? []; } catch { stack = []; }
  if (!Array.isArray(stack) || stack.length === 0) return false;
  const screen = stack[stack.length - 1]?.screen ?? null;
  if (!screen) return false;
  if (callRouterWheel(router, screen, event)) return true;
  const delta = wheelDelta(event);
  if (!delta.x && !delta.y) return false;
  if (screen === 'route') return routeWheel(rt, router, event, delta);
  if (screen === 'collection' || screen === 'extra') return pageRowsWheel(router, screen, delta, event);
  if (screen === 'worldmap') return worldmapWheel(router, event);
  if (screen === 'inquiry' || screen === 'subs' || screen === 'insight') {
    return investigationWheel(router, screen, event, point, surfaceSize(rt));
  }
  return false;
}

function applyInvenResult(play, result) {
  if (!result) return false;
  const next = result.model ?? result;
  for (const name of ['setInvenDrawer', 'setInvenOf', 'replaceInven', 'updateInven', 'setInven']) {
    if (typeof play[name] !== 'function') continue;
    try { play[name](next); return true; } catch { /* expected: optional inven setter */ }
  }
  for (const prop of ['invenDrawer', 'inven']) {
    if (!(prop in play) || play[prop] === undefined) continue;
    try { play[prop] = next; return true; } catch { /* expected: read-only play shim */ }
  }
  return false;
}

function tapPlayRect(rt, play, rect) {
  if (!play || typeof play.handleTouch !== 'function' || !rect) return false;
  const x = Math.floor(rect.x + rect.w / 2);
  const y = Math.floor(rect.y + rect.h / 2);
  rt.tapSeq = (Number(rt.tapSeq) || 0) + 1;
  const seq = 1e9 + rt.tapSeq * 2;
  try {
    const press = play.handleTouch(Object.freeze({ seq, kind: 'touch', phase: 'press', x, y }));
    const release = play.handleTouch(Object.freeze({ seq: seq + 1, kind: 'touch', phase: 'release', x, y }));
    return press != null && release != null;
  } catch { return false; }
}

function invenWheelHook(play, event) {
  for (const name of ['invenWheel', 'handleInvenWheel']) {
    if (typeof play[name] !== 'function') continue;
    try { if (play[name](event)) return true; } catch { /* expected: optional inven wheel hook */ }
  }
  return false;
}

function invenWheelApply(rt, play, model, moved, delta) {
  if (moved?.model && applyInvenResult(play, moved.model)) return true;
  if (!Object.isFrozen(model) && Number.isInteger(moved?.selected)) {
    try { model.selected = moved.selected; return true; } catch { /* expected: frozen model */ }
  }
  const direction = Number.isFinite(moved?.direction) ? moved.direction : delta;
  const arrow = direction > 0 ? model?.rects?.RArrow : model?.rects?.LArrow;
  tapPlayRect(rt, play, arrow);
  return true;
}

function invenWheel(rt, play, event) {
  if (!play || invenWheelHook(play, event)) return Boolean(play);
  const model = (typeof play.invenOf === 'function' ? play.invenOf() : null) ?? play.invenDrawer ?? play.inven ?? null;
  if (!model || model.open === false) return false;
  const delta = Number(event?.deltaY ?? 0) || 0;
  if (!delta) return false;
  if (model.rects) {
    try {
      const result = rop5HandleInvenWheel(model, event);
      if (result) return invenWheelApply(rt, play, model, result, delta);
    } catch { /* expected: malformed model falls through */ }
  }
  let moved = null;
  try { moved = rop5InvenWheel(model, delta); } catch { moved = null; }
  if (moved === true) return true;
  if (!moved || typeof moved !== 'object') return false;
  return invenWheelApply(rt, play, model, moved, delta);
}

function backlogWheel(play, event) {
  if (!play) return false;
  for (const name of ['backlogWheel', 'handleBacklogWheel']) {
    if (typeof play[name] !== 'function') continue;
    try { if (play[name](event)) return true; } catch { /* expected: optional backlog wheel hook */ }
  }
  let state = (typeof play.backlogStateOf === 'function' ? play.backlogStateOf() : null)
    ?? (typeof play.backlogOf === 'function' ? play.backlogOf() : null)
    ?? play.backlogState ?? play.backlog ?? null;
  if ((!state || typeof state !== 'object') && typeof play.backlogView === 'function') {
    try { state = play.backlogView(); } catch { state = null; }
  }
  if (!state || typeof state !== 'object') return false;
  let consumed = false;
  try { consumed = rop5BacklogWheel(state, event) === true; } catch { consumed = false; }
  if (consumed && typeof play.repaint === 'function') {
    try { play.repaint(); } catch { /* expected: optional repaint hook */ }
  }
  return consumed;
}

function playWheel(rt, play, event) {
  if (!play) return false;
  for (const name of ['handleWheel', 'onWheel', 'wheel']) {
    if (typeof play[name] !== 'function') continue;
    try { if (play[name](event)) return true; } catch { /* expected: optional play wheel hook */ }
  }
  return backlogWheel(play, event) || invenWheel(rt, play, event);
}

function onWheel(rt, event) {
  if (!event || rt.isHidden?.() === true) return;
  if (typeof rt.isActive === 'function' && !rt.isActive()) return;
  if (rt.wheelSeen?.has?.(event)) return;
  try { rt.wheelSeen?.add?.(event); } catch { /* expected: primitive event */ }
  const point = projectPoint(rt.ports, rt.canvas, rt.designSurface, event);
  let handled = false;
  if (typeof rt.onWheel === 'function') {
    try { handled = Boolean(rt.onWheel(event, point)); } catch { handled = false; }
  }
  if (!handled) {
    let router = null;
    try { router = rt.getRouter?.() ?? null; } catch { router = null; }
    handled = routerWheel(rt, router, event, point);
  }
  if (!handled) handled = playWheel(rt, playOf(rt), event);
  if (!handled) return;
  event.preventDefault?.();
  try { rt.afterInput?.(); } catch { /* expected: status paint teardown */ }
}

/** @param {any} rt @param {any} event @returns {boolean} */
function isCanvasPointer(rt, event) {
  if (!event || typeof event.type !== 'string') return false;
  const isPointer = event.type.startsWith('pointer') || event.type === 'lostpointercapture';
  if (!isPointer) return false;
  return !event.target || event.target === rt.canvas || Boolean(rt.canvas?.contains?.(event.target));
}

/** @param {any} rt @param {any} error @returns {void} */
function touchError(rt, error) {
  rt.canvas.dataset.rop5TouchError = String(error?.message ?? error).slice(0, 300);
}

/** @param {any} rt @param {any} event @returns {void} */
function onPress(rt, event) {
  const boot = bootOf(rt);
  if (!boot || rt.isHidden() || !isPrimaryPress(rt.ports, event)) return;
  try { if (Number.isInteger(event.pointerId)) rt.canvas.setPointerCapture?.(event.pointerId); } catch { /* expected: synthetic event has no pointer capture */ }
  const point = projectPoint(rt.ports, rt.canvas, rt.designSurface, event);
  if (!point) return;
  // Live worldmap: anchor the camera drag now (vmViewOf/vmSetView); the
  // press still forwards below so a plain tap keeps the router lane.
  if (rt.onFormPointer?.('press', point.x, point.y)) {
    rt.formContact = true;
    rt.unlockAudio();
    return;
  }
  worldmapDragBegin(rt, point.x, point.y);
  if (titleRouterActive(rt)) {
    rt.onRouteTitle('press', point.x, point.y);
    rt.repaintTitle();
    rt.unlockAudio();
    return;
  }
  try {
    const record = boot.touchPress(point.x, point.y);
    rt.onTouch(record);
    rt.pressPoint = { x: point.x, y: point.y };
  } catch (error) {
    touchError(rt, error);
  }
  rt.unlockAudio();
}

/** @param {any} rt @param {any} event @returns {void} */
function onMove(rt, event) {
  const boot = bootOf(rt);
  if (!boot || rt.isHidden() || event?.isPrimary === false) return;
  const point = projectPoint(rt.ports, rt.canvas, rt.designSurface, event);
  if (!point) return;
  if (rt.formContact) {
    rt.onFormPointer?.('move', point.x, point.y);
    return;
  }
  const dragging = event.buttons === 1 || (event.buttons === undefined && rt.pressPoint != null);
  updateCanvasCursor(rt, point.x, point.y, dragging);
  if (titleRouterActive(rt)) {
    if (event.buttons === undefined || event.buttons === 1) {
      rt.onRouteTitle('move', point.x, point.y);
      rt.repaintTitle();
      rt.unlockAudio();
    }
    return;
  }
  if (event.buttons !== undefined && event.buttons !== 1) {
    if (!rt.isPlayActive()) rt.updateIntroHover(point.x, point.y);
    return;
  }
  // Live worldmap drag pans the camera immediately; the moved record
  // still forwards below (the router move lane is a no-op there).
  worldmapDragMove(rt, point.x, point.y);
  try {
    const record = boot.touchMoved(point.x, point.y);
    rt.onTouch(record);
    if (rt.pressPoint) rt.pressPoint = { x: point.x, y: point.y };
  } catch (error) {
    touchError(rt, error);
  }
  rt.unlockAudio();
}

/** @param {any} rt @param {any} event @returns {void} */
function onRelease(rt, event) {
  const boot = bootOf(rt);
  if (!boot || rt.isHidden() || event?.isPrimary === false) return;
  const point = projectPoint(rt.ports, rt.canvas, rt.designSurface, event);
  if (!point) return;
  if (rt.formContact) {
    rt.formContact = false;
    rt.onFormPointer?.('release', point.x, point.y);
    return;
  }
  if (titleRouterActive(rt)) {
    rt.pressPoint = null;
    rt.onRouteTitle('release', point.x, point.y);
    rt.repaintTitle();
    rt.afterInput();
    return;
  }
  // Live worldmap: a release that travelled past the drag threshold is a
  // pan, never a tap — swallow it (and clear any stale router press) so
  // it cannot select the pin it ends over. A sub-threshold release is a
  // tap and forwards to the router's release-inside activation below.
  if (worldmapDragEnd(rt, point.x, point.y) === 'moved') {
    rt.pressPoint = null;
    try { rt.getRouter?.()?.cancel?.(); } catch { /* expected: optional router cancel hook */ }
    rt.afterInput();
    return;
  }
  rt.pressPoint = null;
  try {
    const record = boot.touchRelease(point.x, point.y);
    rt.onTouch(record);
  } catch (error) {
    touchError(rt, error);
  }
  rt.afterInput();
}

/**
 * Release the tracked contact at its last point (cancelActiveTouches).
 * @param {any} rt
 * @param {{ route?: boolean, after?: boolean }} [opts]
 * @returns {boolean}
 */
function cancelTrackedContact(rt, { route = false, after = false } = {}) {
  if (rt.formContact) {
    rt.formContact = false;
    rt.onFormPointer?.('cancel', 0, 0);
    return true;
  }
  worldmapDragCancel(rt);
  const boot = bootOf(rt);
  if (route && titleRouterActive(rt)) {
    rt.onRouteTitle('cancelled', 0, 0);
    rt.syncRouterDataset();
  }
  if (!boot || !rt.pressPoint) return false;
  rt.pressPoint = null;
  try {
    const record = boot.touchCancel();
    rt.onTouch(record);
  } catch (error) {
    touchError(rt, error);
  }
  if (after) rt.afterInput();
  return true;
}

/** @param {any} rt @param {any} event @returns {void} */
function onCancel(rt, event) {
  const boot = bootOf(rt);
  if (!boot || rt.isHidden() || event?.isPrimary === false) return;
  if (rt.formContact) {
    cancelTrackedContact(rt);
    return;
  }
  if (titleRouterActive(rt)) {
    rt.onRouteTitle('cancelled', 0, 0);
    rt.syncRouterDataset();
  }
  if (!rt.pressPoint) return;
  cancelTrackedContact(rt, { after: true });
}

/** @param {any} rt @returns {void} */
function onLeave(rt) {
  if (!rt.isActive() || !rt.getBoot() || rt.isHidden()) return;
  if (rt.canvas?.style && typeof rt.canvas.style === 'object') {
    try { rt.canvas.style.cursor = 'default'; } catch { /* expected: read-only style mock */ }
  }
  if (rt.clearHover() !== true) return;
  if (rt.isPlayActive() || rt.getBoot()?.suspendedOf?.()) return;
  rt.repaintTitle();
}

/** @param {any} rt @param {any} event @returns {void} */
function onKeyDown(rt, event) {
  const boot = bootOf(rt);
  if (!boot || rt.isHidden() || event.repeat) return;
  // [P5-UI-26] Keep Tab on the game surface without re-showing the shell.
  if (event.key === 'Tab' && (event.target === rt.canvas || event.target === rt.doc?.body)) {
    event.preventDefault?.();
    try { rt.canvas.focus?.({ preventScroll: true }); } catch { /* expected: non-DOM harness has no focus */ }
    return;
  }
  if (rt.onEscape(event)) return;
  // [P5-G23] M quick-mute (the #btn-sound toggle's keyboard twin): only on a
  // plain M press outside editable targets — typing in an input/textarea on
  // the shell must never mute (isEditableKeyTarget @ runtime/shell.js).
  const isMuteKey = event.key === 'm' || event.key === 'M' || event.keyCode === 77;
  if (isMuteKey && typeof rt.onMuteKey === 'function') {
    const editable = typeof rt.ports?.input?.isEditableTarget === 'function'
      ? rt.ports.input.isEditableTarget(event.target)
      : isEditableKeyTarget(event.target);
    if (!editable) {
      event.preventDefault?.();
      rt.onMuteKey();
      rt.afterInput();
      return;
    }
  }
  try {
    const record = boot.keyPress(Number(event.keyCode ?? 0));
    rt.onKey(record);
  } catch (error) {
    rt.canvas.dataset.rop5KeyError = String(error?.message ?? error).slice(0, 300);
  }
  rt.afterInput();
}

/** @param {any} rt @returns {(event: any) => void} */
function createPointerDispatch(rt) {
  const press = once(rt, (event) => onPress(rt, event));
  const move = once(rt, (event) => onMove(rt, event));
  const release = once(rt, (event) => onRelease(rt, event));
  const cancel = once(rt, (event) => onCancel(rt, event));
  const leave = once(rt, () => onLeave(rt));
  return (event) => {
    if (!isCanvasPointer(rt, event)) return;
    if (event.type === 'pointerdown') press(event);
    else if (event.type === 'pointermove') move(event);
    else if (event.type === 'pointerup') release(event);
    else if (event.type === 'pointercancel' || event.type === 'lostpointercapture') cancel(event);
    else if (event.type === 'pointerleave') leave(event);
  };
}

/**
 * Create the Pack 5 input bridge.
 * @param {{
 *   ports: import('../../../runtime/ports.js').RuntimePorts,
 *   doc?: any,
 *   canvas: any,
 *   scope?: any,
 *   designSurface: { width: number, height: number },
 *   isActive: () => boolean,
 *   isHidden: () => boolean,
 *   getBoot: () => any,
 *   getRouter: () => any,
 *   isPlayActive: () => boolean,
 *   onFormPointer?: (phase: string, x: number, y: number) => boolean,
 *   onRouteTitle: (phase: string, x: number, y: number) => void,
 *   repaintTitle: () => void,
 *   syncRouterDataset: () => void,
 *   unlockAudio: () => void,
 *   afterInput: () => void,
 *   updateIntroHover: (x: number, y: number) => void,
 *   clearHover: () => boolean,
 *   onTouch: (record: any) => void,
 *   onKey: (record: any) => void,
 *   onMuteKey?: () => void,
 *   onEscape: (event: any) => boolean,
 * }} args
 * @returns {{ cancelTracked: (opts?: { route?: boolean, after?: boolean }) => boolean, trackPress: (point: any) => void, dispose: () => void }}
 */export function bindRoP5InputBridge(args) {
  const rt = createBridge(args);
  const dispatch = createPointerDispatch(rt);
  const keyDown = once(rt, (event) => onKeyDown(rt, event));
  const keyDispatch = (event) => {
    if (event?.type === 'keydown') keyDown(event);
  };

  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture', 'pointerleave']) {
    listen(rt, rt.canvas, type, dispatch);
  }
  listen(rt, rt.doc, 'keydown', keyDispatch);
  const wheel = (event) => onWheel(rt, event);
  listen(rt, rt.canvas, 'wheel', wheel, { passive: false });
  const unsubscribe = typeof rt.ports.input.subscribe === 'function'
    ? rt.ports.input.subscribe((event) => {
      if (event?.type === 'keydown') keyDispatch(event);
      else if (event?.type === 'wheel') wheel(event);
      else dispatch(event);
    })
    : () => {};

  return Object.freeze({
    cancelTracked(opts = {}) {
      return cancelTrackedContact(rt, opts);
    },
    trackPress(point) {
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
      rt.pressPoint = { x: Math.floor(point.x), y: Math.floor(point.y) };
    },
    dispose() {
      for (const item of rt.bound ?? []) {
        try { item.target?.removeEventListener?.(item.type, item.handler, item.capture); } catch { /* expected: non-DOM listener teardown */ }
        try { rt.scope?.removeEventListener?.(item.target, item.type, item.handler, item.capture); } catch { /* expected: scope listener teardown */ }
      }
      rt.bound.length = 0;
      try { unsubscribe(); } catch { /* expected: input port teardown */ }
      try { rt.controller?.abort(); } catch { /* expected: abort teardown */ }
    },
  });
}
