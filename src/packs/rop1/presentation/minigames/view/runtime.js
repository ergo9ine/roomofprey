// @ts-check
/** Per-mount runtime state, DOM construction and controller creation for the minigame view. */
import { MiniGameSession } from '../../../domain/minigames/session.js';
import {
  WALL_LOGICAL_H,
  WALL_LOGICAL_W,
} from '../../../domain/minigames/wall.js';
import { lockHitFromPoint } from '../../../domain/minigames/lock.js';
import { attachRop1Display } from '../../../../../platform/classic/rop1-display.js';
import {
  createEmptySlateState,
  el,
  safe,
  inputLive,
  resolveViewPolicy,
} from './shared.js';
import { isPack1PointerClick } from './frame-adapter.js';
import { STYLE } from './style.js';
import { update } from './labels-sync.js';
import { queueNativeWallHit } from './wall-view.js';
import {
  viewWallHitFromPoint,
  viewSteamHitFromPoint,
} from './hit-points.js';
import { slatePointAction } from './slate-view.js';
import { nativePuzzlePoint } from './puzzle-view.js';
import { onTimerPause } from './fb-paint.js';

/** One mount's live state: session, DOM nodes, art, gesture flags and controller. */
/**
 * @param {any} container
 * @param {any} deps
 * @returns {any}
 */
export function createViewRuntime(container, deps) {
  const doc = globalThis.document;
  if (!container || container.nodeType !== 1) throw new TypeError('minigame view: container element required');
  const session = deps.session instanceof MiniGameSession
    ? deps.session
    : new MiniGameSession({ id: deps.id ?? 0, patchPolicy: deps.patchPolicy ?? null });
  const assets = deps.assets ?? null;
  // Resource-backed Pack1 mounts retain loader ownership until every
  // required image has decoded (LoadFrame_Process 0x4d7ec -> Finalize
  // 0x4d69c). No-asset or non-raster standalone mounts retain their fallback controls.
  const waitForNativeArt = ((deps.nativeKeyRender === true && session.id !== 1)
    || (deps.nativeDryerInput === true && session.id === 1))
    && typeof assets?.groupChildren === 'function'
    && typeof globalThis.fetch === 'function'
    && typeof globalThis.createImageBitmap === 'function'
    && typeof globalThis.Image === 'function';
  let completeFirstPaint = null;
  const firstPaint = waitForNativeArt ? new Promise((/** @type {any} */ resolve) => { completeFirstPaint = resolve; }) : undefined;
  const abort = new AbortController();
  return {
    container,
    deps,
    doc,
    session,
    assets,
    waitForNativeArt,
    nativeArtPublished: !waitForNativeArt,
    completeFirstPaint,
    firstPaint,
    familyArtReady: null,
    arrowArtReady: Promise.resolve(null),
    slateCancelReady: Promise.resolve(null),
    hudUi: deps.hudUi ?? deps.ui ?? null,
    // Shared outer-art (deco/rule) readiness: every family art loader joins
    // this gate (like assets.timerStripReady), so the first art-ready paint
    // already carries the 32 ticks + 2 rules instead of popping them in
    // later (native MiniGame_Initialize 0x55bf8 draws them synchronously).
    // Always a promise, never rejects; resolved until loadOuterArt starts.
    outerArtReady: Promise.resolve(null),
    timerRemainingMs: typeof deps.timerRemainingMs === 'function' ? deps.timerRemainingMs : null,
    onTimerPaint: typeof deps.onTimerPaint === 'function' ? deps.onTimerPaint : null,
    abort,
    signal: abort.signal,
    busyFrame: deps.frame ?? deps.busyFrame ?? null,
    // Per-mount decoded-art cache (shared across this mount's loaders only).
    imageCache: new Map(),
    exited: false,
    nativeAckRetained: false,
    timerPaintConsumed: false,
    // Gesture identity, not a timeout: a long-held overlay press must not
    // become a second native input when its browser click finally arrives.
    nativeWallPointerClicks: new WeakSet(),
    nativeDryerPointerUps: new WeakSet(),
    nativeTimerResumePending: false,
    pack1NativeTouchCoordinates: false,
    phase: null,
    refs: null,
    // ID3 slate art (pieces keep drawable canvas + raster buffer).
    slate: createEmptySlateState(),
    // Shared IDs 1..6 art (cancel arrow for popups, dimmed-bg fallback).
    art12: { bg: null, cancel: null, arrow: null, arrowState: 'missing' },
    // ID1 persistent steam visual/cache.
    steam: null,
    // ID0 persistent wall stage (canvas survives popup changes).
    wall: null,
    puzzleArt: null,
    puzzleLoading: false,
    lockArt: null,
    lockLoading: false,
    // ID4/5/6 held-arrow state ({ kind, index, startMs, paints }).
    lockHold: null,
    lockHoldEndedAt: 0,
    lockHoldEndedRepeated: false,
    // Legacy ID3 canvas drag flag; native ID3 consumes press points only.
    slateDrag: null,
    layout: null,
    ctl: null,
    steamView: null,
    slateView: null,
    lockView: null,
    pointFromFrameEvent: null,
    nativeLogicalCoordinate: null,
    shadow: null,
    text: null,
    body: null,
    note: null,
    footer: null,
    confirmBtn: null,
    exitBtn: null,
    compat: null,
    compatLayerBtns: null,
    compatSelectBtns: null,
    compatArrowBtns: null,
    frame: null,
    hit: null,
    statusState: null,
  };
}

/**
 * @param {any} rt
 * @param {any} label
 * @param {any} ariaLabel
 * @param {any} action
 * @returns {any}
 */
export function makeCompatButton(rt, label, ariaLabel, action) {
  const button = el('button', 'mg-btn mg-ghost', label);
  button.type = 'button';
  if (ariaLabel && typeof button.setAttribute === 'function') {
    button.setAttribute('aria-label', ariaLabel);
  }
  button.addEventListener('click', (/** @type {any} */ event) => {
    if (isPack1PointerClick(rt, event)) return;
    safe(rt, () => {
      if (!inputLive(rt)) return;
      action();
      rt.ctl.sync();
    });
  }, { signal: rt.signal });
  return button;
}

/**
 * @param {any} rt
 * @returns {any}
 */
export function buildViewDom(rt) {
  const { doc, session } = rt;
  rt.container.innerHTML = '';
  const shadow = el('div', 'mg-root');
  if (rt.waitForNativeArt) shadow.setAttribute('aria-busy', 'true');
  if (rt.deps.nativeKeyRender === true || rt.deps.nativeDryerInput === true) shadow.setAttribute('data-native-key-render', 'true');
  const style = doc.createElement('style');
  style.textContent = STYLE;
  shadow.append(style);
  // No .mg-title/.mg-state elements: native MiniGame_Render draws only
  // cache, picture, sprites, popup and timer (0x55000..0x55038). Popup
  // lines + notes below are aria-only mirrors for screen readers and
  // existing UI tests, never visible chrome.
  const text = el('div', 'mg-text mg-aria', '');
  const body = el('div', 'mg-body');
  const note = el('div', 'mg-note mg-aria', '');
  // Ghost footer: real in-frame inputs (observer counts them, route
  // drivers click them) with transparent colors so no chrome is visible.
  // Top dead band, never over the picture or native zones.
  const footer = el('div', 'mg-ghostbar');
  const confirmBtn = el('button', 'mg-btn mg-ghost', '확인');
  const exitBtn = el('button', 'mg-btn mg-ghost', '나가기');
  confirmBtn.type = 'button';
  exitBtn.type = 'button';
  footer.append(confirmBtn, exitBtn);
  // Per-ID ghost mirror rows (transparent, real boxes, top dead band):
  // - ID3 slate: frozen tests + route drivers use '네모 N' selection and
  //   arrow steps; the native box cells + canvas taps stay the primary
  //   inputs and these mirrors dispatch the same session actions.
  // - ID4/5/6 lock: route drivers use '선택 N' to pick a digit; the
  //   native digit-zone cells stay primary and dispatch the same action.
  const compat = el('div', '');
  const compatLayerBtns = [0, 1, 2].map((/** @type {any} */ layer) => makeCompatButton(rt, `네모 ${layer + 1}`, null, () => {
    rt.session.dispatch({ type: 'selectLayer', layer });
  }));
  const compatSelectBtns = [0, 1, 2].map((/** @type {any} */ index) => makeCompatButton(rt, `선택 ${index + 1}`, null, () => {
    rt.session.dispatch({ type: 'selectDigit', index });
  }));
  const compatArrowBtns = [
    ['left', '←'], ['up', '↑'], ['down', '↓'], ['right', '→'],
  ].map(([direction, label]) => makeCompatButton(rt, label, `슬레이트 ${direction} 이동`, () => {
    rt.session.dispatch({ type: 'slateMove', direction });
  }));
  if (session.id === 3) {
    const layerRow = el('div', 'mg-ghostbar mg-ghostbar-row2');
    layerRow.append(...compatLayerBtns);
    const arrowRow = el('div', 'mg-ghostbar mg-ghostbar-row3');
    arrowRow.append(...compatArrowBtns);
    compat.append(layerRow, arrowRow);
  } else if (session.id >= 4) {
    const selRow = el('div', 'mg-ghostbar mg-ghostbar-row2');
    selRow.append(...compatSelectBtns);
    compat.append(selRow);
  }
  // Shared 240x400 frame canvas + transparent hit layer (IDs 1..6; ID0
  // owns its persistent .mg-wall stage at identical geometry, so the
  // shared canvas stays unsized and detached for ID0).
  const frame = doc.createElement('canvas');
  frame.className = session.id === 3 ? 'mg-frame mg-slate' : 'mg-frame';
  if (session.id !== 0) {
    frame.width = WALL_LOGICAL_W;
    frame.height = WALL_LOGICAL_H;
    attachRop1Display(frame);
  }
  if (typeof frame.setAttribute === 'function') {
    frame.setAttribute('role', 'img');
    frame.setAttribute('aria-label', '미니게임 화면');
  }
  const hit = el('div', 'mg-hit');
  // Aria-only pause/timer status (R26 keeps an aria-only status element).
  const statusState = el('div', 'mg-aria mg-status', '');
  if (session.id === 0) {
    shadow.append(text, body, note, footer, compat, statusState);
  } else {
    body.append(frame, hit);
    shadow.append(text, body, note, footer, compat, statusState);
  }
  rt.container.append(shadow);
  rt.shadow = shadow;
  rt.text = text;
  rt.body = body;
  rt.note = note;
  rt.footer = footer;
  rt.confirmBtn = confirmBtn;
  rt.exitBtn = exitBtn;
  rt.compat = compat;
  rt.compatLayerBtns = compatLayerBtns;
  rt.compatSelectBtns = compatSelectBtns;
  rt.compatArrowBtns = compatArrowBtns;
  rt.frame = frame;
  rt.hit = hit;
  rt.statusState = statusState;
}

/**
 * @param {any} rt
 * @param {any} result
 * @param {any} receipt
 * @returns {any}
 */
export function handleControllerExit(rt, result, receipt) {
  if (rt.exited) return;
  rt.exited = true;
  const nativeAck = receipt?.kind === 'native-key-render-exit'
    && receipt.session === rt.session && receipt.controller === rt.ctl && (rt.ctl.nativeKeyRender || rt.ctl.nativeDryerInput);
  rt.nativeAckRetained = nativeAck;
  // KeyProc's ACK (or ID3 CLR return) finalizes before Process/draw.
  // Retain the actual last completed family canvas, not ID0's unused
  // shared frame: a callback must not synthesize the exit picture.
  if (!nativeAck) update(rt, rt.session.snapshot());
  if (typeof rt.deps.onExit === 'function') {
    rt.deps.onExit(result, nativeAck
      ? { ...receipt, canvas: rt.session.id === 0 ? rt.wall?.canvas ?? null : rt.frame }
      : receipt);
  }
}

/**
 * @param {any} rt
 * @returns {any}
 */
export function createViewController(rt) {
  return rt._createController(rt.session, {
    now: rt.deps.now,
    scheduler: rt.deps.scheduler,
    onFrame: rt.deps.onFrame,
    nativeKeyRender: rt.deps.nativeKeyRender,
    nativeDryerInput: rt.deps.nativeDryerInput,
    gesture: rt.deps.gesture, patchPolicy: resolveViewPolicy(rt.deps),
    frame: rt.busyFrame,
    autoStart: true,
    ready: !rt.waitForNativeArt,
    onPaint: (/** @type {any} */ snap, /** @type {any} */ paintContext) => update(rt, snap, paintContext),
    onNativeWallHit: (/** @type {any} */ hitInfo) => queueNativeWallHit(rt, hitInfo),
    onNativeWallPoint: (/** @type {any} */ p) => viewWallHitFromPoint(rt, p.x, p.y),
    onNativeDryerPoint: (/** @type {any} */ p) => viewSteamHitFromPoint(rt, p.x, p.y),
    onNativeSlatePoint: (/** @type {any} */ p) => slatePointAction(rt, p, { deferred: true }),
    onNativePuzzlePoint: (/** @type {any} */ p) => nativePuzzlePoint(rt, p),
    onNativeLockPoint: (/** @type {any} */ p) => lockHitFromPoint(p.x, p.y, rt.session.snapshot().selectedDigit ?? 0),
    onTimerPause: (/** @type {any} */ p) => onTimerPause(rt, p),
    onEffects: typeof rt.deps.onEffects === 'function' ? rt.deps.onEffects : () => {},
    onExit: (/** @type {any} */ result, /** @type {any} */ receipt) => handleControllerExit(rt, result, receipt),
  });
}
