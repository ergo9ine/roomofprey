// @ts-check
/**
 * Pack 4 input bridge: the host gesture boundary, the pointer press/move/
 * release/cancel split, the release-edge answer chain, and the keyboard lane
 * (D-pad, OK, skip, cancel, QTE surface keys, QuickSave key-up).
 *
 * Every listener rides `scope.signal` so `dispose()` detaches the whole bridge.
 */

import { createGestureGate, installHostGestureBoundary, observeHostLayout } from '../../../ui/gesture-gate.js';
import { keyFromEvent4 } from '../application/input.js';
import {
  hitIngameControl4, skipRefusedWait4, skipDispatch4, touchInRegion4,
} from '../presentation/render/controls.js';
import { resolveRoP4SelectSlot } from '../presentation/render/dialogue.js';
import { ROP4_GAMEOVER_MISS_DISPATCH } from '../presentation/render/game-over.js';
import {
  pressCursor4, dragCursor4, unlatchCursor4, stepCursorDir4,
} from '../domain/cursor.js';
import { isTimedWait4 } from './boot.js';
import { canvasLogicalPoint4 } from './geometry.js';

export const ROP4_ONLINE_PAUSE_FRAMES = new Set(['BuyCollection', 'Community', 'MiniGamePage', 'Redeem']);
export const ROP4_PLAYTIME_FRAMES = new Set([
  'CharMenu', 'Keyword', 'ColEnd', 'Mission', 'Timeline', 'MiniMap',
  'ProfileBase', 'CollectDetail', 'CostumePageBase', 'CostumePageList',
  'CostumePageIndividually', 'CostumePageBuy',
]);

/** v6 lambda188 0x3cea8: readiness/pause is checked at guest delivery.
 * @param {any} hidden @param {any} ready @param {any} doc @returns {any} */
export function hostKeyDeliveryAllowed(hidden = false, ready = true, doc = null) {
  return ready && !hidden && (doc === null || doc?.hidden !== true);
}

/** @param {any} event @returns {boolean} */
export function rop4IgnoreHostTarget(event) {
  let cur = event?.target;
  if (!cur) return false;
  if (typeof cur.closest === 'function') {
    return Boolean(cur.closest('#account-shell, #rop4-shell, button, a, input, select, textarea'));
  }
  while (cur) {
    const tag = String(cur.tagName ?? '').toLowerCase();
    if (cur.id === 'account-shell' || cur.id === 'rop4-shell'
      || tag === 'button' || tag === 'a' || tag === 'input' || tag === 'select' || tag === 'textarea') {
      return true;
    }
    cur = cur.parentNode ?? cur.parentElement ?? null;
  }
  return false;
}

/** @param {any} host @returns {void} */
export function createRop4InputBridge(host) {
  host.rop4Gesture = createGestureGate();
  installGestureBoundary(host);
  installGestureClassify(host);
  installTapChain(host);
  installCanvasPress(host);
  installCanvasMove(host);
  installCanvasRelease(host);
  installCanvasCancel(host);
  installSurfacePointers(host);
  installWorldActions(host);
  installWorldKeys(host);
  installKeyboardListeners(host);
  installKeyDown(host);
  installKeyUp(host);
  installSurfaceKeys(host);
}

/** @param {any} host @returns {any} */
function installGestureBoundary(host) {
  host.canvasPoint = /** @param {any} event @returns {any} */ (event) => canvasLogicalPoint4(host.canvas, event);
  host.inputLive = () => hostKeyDeliveryAllowed(host.rop4AppHidden,
    host.gate.isCurrent(host.token) && (host.rop4Boot !== null || host.rop4Frontend?.fe != null), host.doc);
  host.deliverTrackedUp = /** @param {any} entry @param {any} event @returns {any} */ (entry, event) => {
    if (host.frontMount?.active) host.frontMount.deliverTouchUp(entry);
    else void host.canvasRelease(event, entry);
  };
  host.bindHostBoundary = () => {
    const controller = new AbortController();
    const { signal } = controller;
    let layout = /** @type {any} */ (null);
    const boundary = installHostGestureBoundary(/** @type {any} */ ({
      owner: host.doc,
      gesture: host.rop4Gesture,
      isLive: host.inputLive,
      release: host.deliverTrackedUp,
      ignore: rop4IgnoreHostTarget,
      signal,
      point: /** @param {any} event @returns {any} */ (event) => {
        layout?.sample();
        return host.canvasPoint(event);
      },
    }));
    if (host.canvas) layout = observeHostLayout(host.canvas, () => boundary.flush(), { signal });
    const blockKey = /** @param {any} event @returns {any} */ (event) => {
      if (host.inputLive()) return;
      event.stopImmediatePropagation?.();
    };
    try { host.doc?.addEventListener?.('keydown', blockKey, { capture: true, signal }); } catch { /* expected: non-DOM harness */ }
    try { host.doc?.addEventListener?.('keyup', blockKey, { capture: true, signal }); } catch { /* expected: non-DOM harness */ }
    return {
      flush: () => boundary.flush(),
      dispose: () => { try { controller.abort(); } catch { /* expected: abort is best-effort */ } },
    };
  };
}

/** @param {any} host @returns {any} */
function installGestureClassify(host) {
  host.gestureFor = /** @param {any} x @param {any} y @returns {any} */ (x, y) => classifyGesture(host, x, y);
  host.paintPressHighlight = /** @param {any} g @returns {any} */ (g) => paintPressHighlight(host, g);
}

/** @param {any} host @param {any} x @param {any} y @returns {any} */
function classifyGesture(host, x, y) {
  const s = host.rop4Boot?.session ?? null;
  if (!s) return { owner: 'none', element: null, rect: null };
  const d = host.canvas.dataset;
  if (host.rop4QuickSave !== null) return { owner: 'quicksave', element: null, rect: null };
  if (d.rop4EndingPrompt !== undefined) return { owner: 'ending', element: null, rect: null };
  if (s.wait === 'credits') return { owner: 'credits', element: null, rect: null };
  if (s.wait === 'minigame') return { owner: 'minigame', element: null, rect: null };
  if (s.wait === 'battle') return { owner: 'battle', element: null, rect: null };
  if (s.wait === 'dialogue') {
    return { owner: 'dialogue', element: hitIngameControl4(x, y) === 'skip' ? 'skip-region' : 'textbox', rect: null };
  }
  if (s.wait === 'select') {
    try {
      const slot = resolveRoP4SelectSlot(s.select?.opcode ?? -1, x, y, Number(host.canvas.width), Number(host.canvas.height));
      return { owner: 'select', element: slot < 0 ? 'miss' : `bar${slot}`, rect: null };
    } catch { return { owner: 'select', element: null, rect: null }; }
  }
  const ingameHit = hitIngameControl4(x, y);
  if (ingameHit === 'skip') return { owner: 'skip', element: 'skip', rect: null };
  if (s.wait === 'route') return { owner: 'route', element: null, rect: null };
  if (s.wait === 'gameover') return { owner: 'gameover', element: null, rect: null };
  if (s.wait === 'qte') return { owner: 'qte', element: null, rect: null };
  if (isTimedWait4(s.wait)) return { owner: 'script', element: null, rect: null };
  return { owner: 'world', element: null, rect: null };
}

/** @param {any} host @param {any} g @returns {any} */
function paintPressHighlight(host, g) {
  // [P4-G08] the shipped game never strokes a synthetic #fff rect over its
  // art: the press highlight exists only in the `?inspect=1` debug chrome.
  if (host.inspect !== true) return;
  if (!g || !g.rect) return;
  try {
    const ctx = host.canvasCtx();
    if (!ctx) return;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.strokeRect(g.rect.x + 1.5, g.rect.y + 1.5, Math.max(1, g.rect.w - 3), Math.max(1, g.rect.h - 3));
    ctx.lineWidth = 1;
  } catch { /* expected: highlight is best-effort */ }
}

/** @param {any} host @returns {any} */
function installTapChain(host) {
  host.tapChainCommit = /** @param {any} x @param {any} y @returns {any} */ (x, y) => tapChainCommit(host, x, y);
}

/** @param {any} host @param {any} x @param {any} y @returns {Promise<any>} */
async function tapChainCommit(host, x, y) {
  if (!host.gate.isCurrent(host.token) || !host.rop4Boot) return;
  if (host.canvas.dataset.rop4Phase !== 'game' && host.canvas.dataset.rop4Phase !== 'funnel') return;
  const phase = host.rop4Boot.tapPhase('release', true);
  if (phase.kind !== 'confirm-tap') return;
  try {
    if (await commitTopFrame(host, x, y)) return;
    if (await commitDialogue(host, x, y)) return;
    if (commitSelectLoading(host, x, y)) return;
    if (await commitSkip(host, x, y)) return;
    commitSimplePark(host, x, y);
  } catch (error) {
    host.canvas.dataset.rop4TapError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 300);
  }
}

/** @param {any} host @param {any} x @param {any} y @returns {Promise<any>} */
async function commitTopFrame(host, x, y) {
  if (host.rop4QuickSave !== null) {
    delete host.canvas.dataset.rop4TapError;
    host.canvas.dataset.rop4Tap = `${x},${y}:quicksave-release`;
    host.quickSaveRelease('touch');
    return true;
  }
  if (host.canvas.dataset.rop4EndingPrompt !== undefined) {
    delete host.canvas.dataset.rop4TapError;
    const endingId = host.canvas.dataset.rop4EndingPrompt;
    const cont = host.endingDismissTap(x, y);
    host.canvas.dataset.rop4Tap = `${x},${y}:ending-quicksave-dismiss`;
    host.canvas.dataset.rop4TapDispatch = `ending:${endingId}:${cont.route ?? 'dismiss'}`;
    await host.surfaceTail();
    return true;
  }
  if (host.rop4Boot.session.wait === 'credits') {
    if (host.rop4Credits === null) await host.creditsMount();
    host.creditsKey();
    delete host.canvas.dataset.rop4TapError;
    host.canvas.dataset.rop4Tap = `${x},${y}:credits-keystaff`;
    host.canvas.dataset.rop4TapDispatch = 'keystaff:43';
    return true;
  }
  return false;
}

/** @param {any} host @param {any} x @param {any} y @returns {Promise<any>} */
async function commitDialogue(host, x, y) {
  if (host.rop4Boot.session.wait !== 'dialogue') return false;
  try {
    const dlg = host.rop4Boot.session.dialogue;
    const dlgSkipHit = hitIngameControl4(x, y) === 'skip';
    const key = `${host.rop4Boot.session.mapId}:${dlg?.textId ?? '?'}`;
    if (host.dialoguePaging.key !== key) host.dialoguePaging = { key, pageIndex: 0, pageCount: 0 };
    const fx = [...host.rop4Boot.session.effects].reverse().find((e) => e?.type === 'dialogue' && e?.hex);
    if (!fx) throw new Error('rop4 dialogue: parked with no parking effect');
    const tapW = Number(host.canvas.width);
    const laid = host.rop4Boot.layoutDialogueHex(fx.hex, 'dialogue-tap', Number.isInteger(tapW) && tapW > 0 ? tapW : undefined);
    host.dialoguePaging.pageCount = laid.stats.pageCount;
    delete host.canvas.dataset.rop4TapError;
    const liveW = Number(host.canvas.width);
    const liveH = Number(host.canvas.height);
    const liveSize = (Number.isInteger(liveW) && liveW > 0 && Number.isInteger(liveH) && liveH > 0)
      ? { displayW: liveW, displayH: liveH } : {};
    if (host.dialoguePaging.pageIndex < laid.stats.pageCount - 1) {
      await dialoguePage(host, x, y, laid, liveSize, dlgSkipHit);
      return true;
    }
    await dialogueAdvance(host, x, y, liveSize, dlgSkipHit);
    return true;
  } catch (error) {
    host.canvas.dataset.rop4TapError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 300);
  }
  return true;
}

/** @param {any} host @param {any} x @param {any} y @param {any} laid @param {any} liveSize @param {any} dlgSkipHit @returns {Promise<any>} */
async function dialoguePage(host, x, y, laid, liveSize, dlgSkipHit) {
  host.dialoguePaging.pageIndex += 1;
  host.canvas.dataset.rop4Tap = `${x},${y}:${dlgSkipHit ? 'skip-dialogue-page' : 'dialogue-page'}`;
  host.canvas.dataset.rop4TapDispatch = dlgSkipHit
    ? skipDispatch4('released', 'dialogue')
    : `dialogue:page-${host.dialoguePaging.pageIndex + 1}-of-${laid.stats.pageCount}`;
  const page = laid.pages[host.dialoguePaging.pageIndex];
  const pageText = page.lines.map(/** @param {any} l @returns {any} */ (l) => l.text).join('\n');
  const frame = await host.paintFrame({
    caption: pageText,
    ...liveSize,
    dialogueRuns: page.lines.map(/** @param {any} l @returns {any} */ (l) => (l.runs?.length ? l.runs : (l.text ?? ''))),
  });
  if (host.tailGone()) return;
  host.publishDrain({
    sceneId: host.rop4Boot.currentSceneId, mapId: host.rop4Boot.session.mapId,
    wait: host.rop4Boot.session.wait ?? null, parked: null,
    dialogue: { caption: pageText, layout: laid }, transitions: [],
  }, frame);
  host.drainAudio();
}

/** @param {any} host @param {any} x @param {any} y @param {any} liveSize @param {any} dlgSkipHit @returns {Promise<any>} */
async function dialogueAdvance(host, x, y, liveSize, dlgSkipHit) {
  host.rop4Boot.session.advanceDialogue();
  host.dialoguePaging = { key: null, pageIndex: 0, pageCount: 0 };
  host.canvas.dataset.rop4Tap = `${x},${y}:${dlgSkipHit ? 'skip-dialogue-advance' : 'dialogue-advance'}`;
  host.canvas.dataset.rop4TapDispatch = dlgSkipHit ? skipDispatch4('released', 'dialogue') : 'dialogue:advance';
  const after = host.rop4Boot.runToIdle(host.rop4LiveDrain);
  host.rop4Boot.syncSceneFromVm();
  const frame = await host.paintFrame({ caption: after.dialogue?.caption ?? null, ...liveSize });
  if (host.tailGone()) return;
  host.publishDrain({ ...after, sceneId: host.rop4Boot.currentSceneId }, frame);
  host.drainAudio();
}

/** @param {any} host @param {any} x @param {any} y @returns {any} */
function commitSelectLoading(host, x, y) {
  if (host.rop4Boot.session.wait !== 'select') return false;
  delete host.canvas.dataset.rop4TapError;
  host.canvas.dataset.rop4Tap = `${x},${y}:select-unmounted`;
  host.canvas.dataset.rop4TapDispatch = 'parked:select';
  void host.eventSync();
  return true;
}

/** @param {any} host @param {any} x @param {any} y @returns {Promise<any>} */
async function commitSkip(host, x, y) {
  if (hitIngameControl4(x, y) !== 'skip') return false;
  const skipBefore = host.rop4Boot.session.wait ?? null;
  if (skipBefore === 'credits') {
    if (host.rop4Credits === null) await host.creditsMount();
    host.creditsKey();
    delete host.canvas.dataset.rop4TapError;
    host.canvas.dataset.rop4Tap = `${x},${y}:credits-keystaff`;
    host.canvas.dataset.rop4TapDispatch = 'keystaff:43';
    return true;
  }
  if (skipRefusedWait4(skipBefore)) {
    delete host.canvas.dataset.rop4TapError;
    host.canvas.dataset.rop4Tap = `${x},${y}:skip-refused`;
    host.canvas.dataset.rop4TapDispatch = skipDispatch4('refused', skipBefore);
    return true;
  }
  host.rop4Boot.session.setSkipEvent(true);
  host.rop4Boot.session.tick();
  host.rop4Boot.session.setSkipEvent(false);
  host.rop4Boot.syncSceneFromVm();
  delete host.canvas.dataset.rop4TapError;
  const skipAfter = host.rop4Boot.session.wait ?? null;
  const skipReleased = skipAfter === null || skipAfter !== skipBefore;
  host.canvas.dataset.rop4Tap = `${x},${y}:${skipBefore === null ? 'skip-idle' : 'skip'}`;
  host.canvas.dataset.rop4TapDispatch = skipBefore === null
    ? skipDispatch4('idle')
    : skipDispatch4(skipReleased ? 'released' : 'refused', skipBefore);
  const skipDrain = host.rop4Boot.runToIdle(host.rop4LiveDrain);
  host.rop4Boot.syncSceneFromVm();
  const skipFrame = await host.paintFrame({ caption: skipDrain.dialogue?.caption ?? null });
  if (host.tailGone()) return true;
  if (host.canvas.dataset.rop4Phase === 'game') host.publishDrain({ ...skipDrain, sceneId: host.rop4Boot.currentSceneId }, skipFrame);
  host.drainAudio();
  return true;
}

/** @param {any} host @param {any} x @param {any} y @returns {any} */
function commitSimplePark(host, x, y) {
  const wait = host.rop4Boot.session.wait;
  if (wait === 'minigame') return parkMark(host, x, y, 'parked:minigame', 'minigame-loading');
  if (wait === 'battle') return parkMark(host, x, y, 'parked:battle', 'battle-loading');
  if (wait === 'route') {
    parkMark(host, x, y, 'parked:route', 'route-loading');
    host.syncSurfaces(null);
    return true;
  }
  if (wait === 'gameover') {
    delete host.canvas.dataset.rop4TapError;
    host.canvas.dataset.rop4Tap = `${x},${y}:gameover-swallow`;
    host.canvas.dataset.rop4TapDispatch = ROP4_GAMEOVER_MISS_DISPATCH;
    return true;
  }
  if (wait === 'qte') return parkMark(host, x, y, 'parked:qte', 'qte-loading');
  return false;
}

/** @param {any} host @param {any} x @param {any} y @param {any} dispatch @param {any} label @returns {any} */
function parkMark(host, x, y, dispatch, label) {
  delete host.canvas.dataset.rop4TapError;
  host.canvas.dataset.rop4Tap = `${x},${y}:${label}`;
  host.canvas.dataset.rop4TapDispatch = dispatch;
  return true;
}

/** @param {any} host @returns {any} */
function installCanvasPress(host) {
  host.canvasPress = /** @param {any} event @returns {any} */ (event) => {
    if (!host.inputLive()) return;
    if (!host.gate.isCurrent(host.token) || !host.rop4Boot) return;
    if (host.canvas.dataset.rop4Phase !== 'game' && host.canvas.dataset.rop4Phase !== 'funnel') return;
    try { canvasPress(host, event); } catch (error) {
      host.canvas.dataset.rop4TapError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 300);
    }
  };
}

/** @param {any} host @param {any} event @returns {any} */
function canvasPress(host, event) {
  const { x, y } = host.canvasPoint(event);
  const admission = host.rop4Gesture.pointerDown(event, x, y);
  for (const entry of admission.flushed) void host.canvasRelease(null, entry);
  if (!admission.admitted) return;
  if (host.rop4Mini !== null && host.rop4Mini.ready) {
    try { host.audioPlayer.retryBlocked(); } catch { /* expected: retry is best-effort */ }
    host.miniPointer('press', x, y);
    return;
  }
  if (host.rop4Event !== null) {
    try { host.audioPlayer.retryBlocked(); } catch { /* expected: retry is best-effort */ }
    host.eventPointer('press', x, y);
    return;
  }
  if (host.hudInput('press', x, y)) { host.rop4Press = null; host.worldGesture = false; return; }
  const phase = host.rop4Boot.tapPhase('press', true);
  if (phase.kind !== 'cursor-track') return;
  host.rop4Press = { ...host.gestureFor(x, y), x, y };
  if (host.rop4Press.rect) {
    void host.uiSfx(0x652, `press:${host.rop4Press.owner}:${host.rop4Press.element ?? '-'}`);
    host.paintPressHighlight(host.rop4Press);
  }
  host.canvas.dataset.rop4Press = `${x},${y}:${host.rop4Press.owner}:${host.rop4Press.element ?? '-'}`;
  if (host.rop4Press.owner !== 'world') { host.worldGesture = false; return; }
  if (host.canvas.dataset.rop4MenuPause !== undefined) delete host.canvas.dataset.rop4MenuPause;
  if (!host.rop4Cursor) return;
  host.maybeReanchorCursor();
  const press = pressCursor4(host.rop4Cursor, { x, y });
  host.worldGesture = press.kind === 'tracked';
}

/** @param {any} host @returns {any} */
function installCanvasMove(host) {
  host.canvasMove = /** @param {any} event @returns {any} */ (event) => {
    if (!host.inputLive()) return;
    if (!host.gate.isCurrent(host.token) || !host.rop4Boot) return;
    if (host.canvas.dataset.rop4Phase !== 'game' && host.canvas.dataset.rop4Phase !== 'funnel') return;
    const { x, y } = host.canvasPoint(event);
    if (!host.rop4Gesture.pointerMove(event, x, y).deliver) return;
    if (host.rop4Mini !== null && host.rop4Mini.ready) { host.miniPointer('drag', x, y); return; }
    if (host.rop4Event !== null) { host.eventPointer('drag', x, y); return; }
    if (host.rop4QuickSave !== null) return;
    if (host.hudGesture) { host.hudInput('drag', x, y); return; }
    if (!host.rop4Cursor || !host.worldGesture) return;
    if (host.rop4Cursor.touch.pressX === -1) return;
    const tracked = dragCursor4(host.rop4Cursor, { x, y });
    if (tracked.kind === 'tracked') requestCursorPaint(host);
  };
}

/** @param {any} host @returns {any} */
function installCanvasRelease(host) {
  host.canvasRelease = /** @param {any} event @param {any} releaseXY @returns {any} */ (event, releaseXY = null) => canvasRelease(host, event, releaseXY);
}

/** @param {any} host @param {any} event @param {any} releaseXY @returns {Promise<any>} */
async function canvasRelease(host, event, releaseXY) {
  if (!host.gate.isCurrent(host.token) || !host.rop4Boot) return;
  if (host.canvas.dataset.rop4Phase !== 'game' && host.canvas.dataset.rop4Phase !== 'funnel') return;
  if (releaseXY === null) {
    if (!host.inputLive() || !host.rop4Gesture.pointerUp(event).deliver) return;
  }
  const press = host.rop4Press;
  host.rop4Press = null;
  const { x, y } = releaseXY ?? host.canvasPoint(event);
  if (host.rop4Mini !== null && host.rop4Mini.ready) { host.worldGesture = false; host.miniPointer('release', x, y); return; }
  if (host.rop4Event !== null) { host.worldGesture = false; host.eventPointer('release', x, y); return; }
  if (host.rop4QuickSave !== null) {
    host.worldGesture = false;
    delete host.canvas.dataset.rop4TapError;
    host.canvas.dataset.rop4Tap = `${x},${y}:quicksave-${host.quickSaveTouch()}`;
    return;
  }
  if (host.hudGesture) { host.worldGesture = false; host.hudInput('release', x, y); return; }
  if (host.hudLift()) { host.worldGesture = false; host.canvas.dataset.rop4Tap = `${x},${y}:ring-cancel`; return; }
  if (press && press.owner !== 'world') {
    if (!releaseMatchesPress(host, press, x, y)) return;
    try { host.audioPlayer.retryBlocked(); } catch { /* expected: retry is best-effort */ }
    await host.tapChainCommit(x, y);
    return;
  }
  if (!host.rop4Cursor || !host.worldGesture) return;
  host.worldGesture = false;
  await worldRelease(host, x, y);
}

/** @param {any} host @param {any} press @param {any} x @param {any} y @returns {any} */
function releaseMatchesPress(host, press, x, y) {
  const now = host.gestureFor(x, y);
  const same = now.owner === press.owner && now.element === press.element;
  if (!same || press.element === 'miss') {
    host.canvas.dataset.rop4Tap = `${x},${y}:press-drop`;
    host.canvas.dataset.rop4TapDispatch = `drop:${press.owner}:${press.element ?? 'miss'}`;
    return false;
  }
  if (press.rect && !touchInRegion4(x, y, press.rect.x, press.rect.y, press.rect.w, press.rect.h)) {
    host.canvas.dataset.rop4Tap = `${x},${y}:press-drop`;
    host.canvas.dataset.rop4TapDispatch = `drop:${press.owner}:outside-rect`;
    return false;
  }
  return true;
}

// Dragging moves the camera even when the release cancels the tap. Keep the
// rendered room in sync with hit testing, including when no animation is live.
/** @param {any} host @returns {any} */
function requestCursorPaint(host) {
  host.cursorPaintPending = true;
  host.pumpEnsure();
}

/** @param {any} host @param {any} x @param {any} y @returns {Promise<any>} */
async function worldRelease(host, x, y) {
  try {
    const tap = host.rop4Boot.cursorTapAt(host.rop4Cursor, x, y);
    delete host.canvas.dataset.rop4TapError;
    host.canvas.dataset.rop4Tap = `${x},${y}:${tap.tap?.kind ?? (tap.kind === 'dropped' ? `drop:${tap.why}` : tap.kind === 'edge' ? `edge:${tap.dir}` : 'latched')}`;
    if (tap.kind === 'edge') { await host.edgeMove(tap.dir); return; }
    if (tap.tap?.kind === 'hit' && tap.resolution?.status === 'chunk') { await dispatchWorldTap(host, tap); return; }
    // Type 2 (walk) dispatches from ProcCursor after the press animation.
    if (tap.kind === 'pending') { host.pumpEnsure(); return; }
    if (tap.tap?.kind === 'miss') unlatchCursor4(host.rop4Cursor);
  } catch (error) {
    host.canvas.dataset.rop4TapError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 300);
  }
}

/** @param {any} host @param {any} tap @returns {Promise<any>} */
async function dispatchWorldTap(host, tap) {
  host.rop4Boot.session.dispatchEvent(2, tap.resolution.condId);
  host.canvas.dataset.rop4TapDispatch = `2:${tap.resolution.condId}`;
  const after = host.rop4Boot.runToIdle(host.rop4LiveDrain);
  host.rop4Boot.syncSceneFromVm();
  const frame = await host.paintFrame({ caption: after.dialogue?.caption ?? null });
  if (host.tailGone()) return;
  host.publishDrain({ ...after, sceneId: host.rop4Boot.currentSceneId }, frame);
  host.drainAudio();
  unlatchCursor4(host.rop4Cursor);
}

/** @param {any} host @returns {any} */
function installCanvasCancel(host) {
  host.canvasCancel = /** @param {any} event @returns {any} */ (event) => {
    if (!host.gate.isCurrent(host.token)) return;
    if (!host.inputLive()) { host.rop4Gesture.cancel(); return; }
    for (const entry of host.rop4Gesture.cancel()) void host.canvasRelease(event, entry);
  };
}

/** @param {any} host @returns {any} */
function installSurfacePointers(host) {
  host.installSurfacePointers = () => installSurfacePointersNow(host);
  host.onCanvasPress = /** @param {any} event @returns {any} */ (event) => host.canvasPress(event);
  host.onCanvasMove = /** @param {any} event @returns {any} */ (event) => host.canvasMove(event);
  host.onCanvasRelease = /** @param {any} event @returns {any} */ (event) => host.canvasRelease(event);
  host.onCanvasCancel = /** @param {any} event @returns {any} */ (event) => host.canvasCancel(event);
  host.listenerOpts = () => (host.scope?.signal ? { signal: host.scope.signal } : undefined);
}

/** @param {any} host @returns {any} */
function installSurfacePointersNow(host) {
  if (!host.canvasTouch) {
    host.canvasTouch = true;
    host.canvas.addEventListener('pointerdown', host.onCanvasPress, host.listenerOpts());
    host.canvas.addEventListener('pointermove', host.onCanvasMove, host.listenerOpts());
    host.canvas.addEventListener('pointerup', host.onCanvasRelease, host.listenerOpts());
    host.canvas.addEventListener('pointercancel', host.onCanvasCancel, host.listenerOpts());
  }
  if (!host.barTouch) {
    host.barTouch = true;
    const onBar = /** @param {any} handler @returns {any} */ (handler) => /** @param {any} event @returns {any} */ (event) => {
      const t = event.target;
      if (t === host.canvas || !(t === host.doc.body || t === host.doc.documentElement || t?.classList?.contains?.('stage'))) return;
      handler(event);
    };
    host.doc.addEventListener('pointerdown', onBar(host.onCanvasPress), host.listenerOpts());
    host.doc.addEventListener('pointermove', onBar(host.onCanvasMove), host.listenerOpts());
    host.doc.addEventListener('pointerup', onBar(host.onCanvasRelease), host.listenerOpts());
    host.doc.addEventListener('pointercancel', onBar(host.onCanvasCancel), host.listenerOpts());
  }
}

/** @param {any} host @returns {any} */
function installWorldActions(host) {
  host.edgeMove = /** @param {any} dir @returns {any} */ (dir) => edgeMove(host, dir);
  host.worldPendingDispatch = /** @param {any} tap @returns {any} */ (tap) => worldPendingDispatch(host, tap);
}

/** @param {any} host @param {any} dir @returns {Promise<any>} */
async function edgeMove(host, dir) {
  const g = host.rop4Boot.session.game;
  const eventId = ((g.edgeMap?.[dir] ?? 0) << 24) >> 24;
  if (!(eventId > 0)) return false;
  if (!host.rop4Boot.session.dispatchDynamicEvent(255, eventId)) return false;
  host.canvas.dataset.rop4TapDispatch = `255:${eventId}:edge${dir}`;
  const after = host.rop4Boot.runToIdle(host.rop4LiveDrain);
  host.rop4Boot.syncSceneFromVm();
  const frame = await host.paintFrame({ caption: after.dialogue?.caption ?? null });
  if (host.tailGone()) return true;
  host.publishDrain({ ...after, sceneId: host.rop4Boot.currentSceneId }, frame);
  host.drainAudio();
  return true;
}

/** @param {any} host @param {any} tap @returns {Promise<any>} */
async function worldPendingDispatch(host, tap) {
  if (host.pendingOk) return;
  host.pendingOk = true;
  try {
    if (tap.kind === 'edge') { await host.edgeMove(tap.dir); return; }
    if (tap.tap?.kind === 'hit' && tap.resolution?.status === 'chunk') {
      host.rop4Boot.session.dispatchEvent(2, tap.resolution.condId);
      host.canvas.dataset.rop4TapDispatch = `2:${tap.resolution.condId}:item-cursor`;
      const after = host.rop4Boot.runToIdle(host.rop4LiveDrain);
      host.rop4Boot.syncSceneFromVm();
      const frame = await host.paintFrame({ caption: after.dialogue?.caption ?? null });
      if (host.tailGone()) return;
      host.publishDrain({ ...after, sceneId: host.rop4Boot.currentSceneId }, frame);
      host.drainAudio();
      unlatchCursor4(host.rop4Cursor);
    }
  } catch (error) {
    host.canvas.dataset.rop4TapError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 300);
  } finally {
    host.pendingOk = false;
  }
}

/** @param {any} host @returns {any} */
function installWorldKeys(host) {
  host.keyOk = () => keyOk(host);
  host.keyOkWorld = () => keyOkWorld(host);
  host.keyDirection = /** @param {any} dir @returns {any} */ (dir) => keyDirection(host, dir);
  host.keySkipRelease = () => keySkipRelease(host);
  host.keyCancel = () => keyCancel(host);
}

/** @param {any} host @returns {Promise<any>} */
async function keyOk(host) {
  const s = host.rop4Boot?.session ?? null;
  const d = host.canvas.dataset;
  if (!s) return null;
  if (d.rop4EndingPrompt !== undefined) { await host.tapChainCommit(0, 0); return 'ending:ok-release'; }
  if (s.wait === 'dialogue') return 'dialogue:press-ignored';
  if (s.plate4 !== null) return 'plate:press-ignored';
  if (s.wait === 'select') return 'select:press-ignored';
  if (s.wait === 'credits') { await host.tapChainCommit(0, 0); return 'credits:ok'; }
  if (s.wait === null && host.rop4Cursor) { await host.keyOkWorld(); return 'world:ok'; }
  return null;
}

/** @param {any} host @returns {Promise<any>} */
async function keyOkWorld(host) {
  if (!host.rop4Cursor) return;
  const { x, y } = host.rop4Cursor.cursor;
  const tap = host.rop4Cursor.world ? host.rop4Boot.cursorConfirm(host.rop4Cursor) : host.rop4Boot.tapAt(x, y);
  if (tap.kind === 'edge') { await host.edgeMove(tap.dir); return; }
  host.canvas.dataset.rop4Tap = `${x},${y}:key-${tap.tap?.kind ?? 'miss'}`;
  if (tap.kind === 'pending') { host.pumpEnsure(); return; }
  if (tap.tap?.kind === 'hit' && tap.resolution?.status === 'chunk') await dispatchWorldTap(host, tap);
}

/** @param {any} host @param {any} dir @returns {any} */
function keyDirection(host, dir) {
  const s = host.rop4Boot.session;
  if (s.wait !== null && s.wait !== undefined) return null;
  if (!host.rop4Cursor) return null;
  // keypad-dpad-throws: Cursor::MoveAndCheck @0x5feac takes the native r1 code 0..3.
  const dirCode4 = (/** @type {any} */ ({ right: 0, up: 1, down: 2, left: 3 }))[dir];
  if (dirCode4 === undefined) return null;
  const out = stepCursorDir4(host.rop4Cursor, dirCode4);
  requestCursorPaint(host);
  return `cursor:${dir}:${out.cursor.x},${out.cursor.y}`;
}

/** @param {any} host @returns {Promise<any>} */
async function keySkipRelease(host) {
  const before = host.rop4Boot.session.wait ?? null;
  if (before === 'dialogue') { await host.tapChainCommit(380, 220); return 'skip:released-dialogue'; }
  if (before === 'credits') {
    if (host.rop4Credits === null) await host.creditsMount();
    host.creditsKey();
    host.canvas.dataset.rop4TapDispatch = 'keystaff:43';
    return 'skip:keystaff-credits';
  }
  if (skipRefusedWait4(before)) {
    host.canvas.dataset.rop4TapDispatch = skipDispatch4('refused', before);
    return `skip:refused-${before}`;
  }
  return releaseSkip(host, before);
}

/** @param {any} host @param {any} before @returns {Promise<any>} */
async function releaseSkip(host, before) {
  host.rop4Boot.session.setSkipEvent(true);
  host.rop4Boot.session.tick();
  host.rop4Boot.session.setSkipEvent(false);
  host.rop4Boot.syncSceneFromVm();
  const after = host.rop4Boot.runToIdle(host.rop4LiveDrain);
  host.rop4Boot.syncSceneFromVm();
  const frame = await host.paintFrame({ caption: after.dialogue?.caption ?? null });
  const label = `skip:${before === null ? 'idle' : 'released'}-${before ?? 'idle'}`;
  if (host.tailGone()) return label;
  if (host.canvas.dataset.rop4Phase === 'game') host.publishDrain({ ...after, sceneId: host.rop4Boot.currentSceneId }, frame);
  host.drainAudio();
  return label;
}

/** @param {any} host @returns {Promise<any>} */
async function keyCancel(host) {
  if (host.canvas.dataset.rop4EndingPrompt !== undefined) {
    await host.tapChainCommit(0, 0);
    return 'cancel:quicksave-release';
  }
  return null;
}

/** @param {any} host @returns {any} */
function installKeyboardListeners(host) {
  host.installKeyboardListeners = () => {
    const opts = host.listenerOpts();
    try { host.doc.addEventListener('keydown', host.onKeyDown, opts); } catch { /* expected: non-DOM harness */ }
    try { host.doc.addEventListener('keyup', host.onKeyUp, opts); } catch { /* expected: non-DOM harness */ }
    try { host.doc.addEventListener('keydown', host.onSurfaceKey, opts); } catch { /* expected: non-DOM harness */ }
    try { host.doc.addEventListener('keyup', host.onQuickSaveKeyUp, opts); } catch { /* expected: non-DOM harness */ }
  };
}

/** @param {any} host @returns {any} */
function installKeyDown(host) {
  host.onKeyDown = /** @param {any} event @returns {any} */ (event) => onKeyDown(host, event);
}

/** @param {any} host @param {any} event @returns {any} */
function onKeyDown(host, event) {
  if (!host.inputLive()) return;
  if (!host.gate.isCurrent(host.token) || !host.rop4Boot) return;
  if (host.canvas.dataset.rop4Phase !== 'game' && host.canvas.dataset.rop4Phase !== 'funnel') return;
  if (typeof host.isEditableKeyTarget === 'function' && host.isEditableKeyTarget(event.target)) return;
  const mapped = keyFromEvent4(event);
  if (mapped === null) return;
  if (eventKeyDown(host, event, mapped)) return;
  const wait = host.rop4Boot.session?.wait ?? null;
  if (wait === 'minigame' || wait === 'qte' || wait === 'battle') return;
  const verdict = runMappedKey(host, mapped);
  if (verdict === null || verdict === undefined) return;
  event.preventDefault?.();
  event.stopPropagation?.();
  host.canvas.dataset.rop4SoftkeyTap = `key:${String(event.key)}:mask0x${mapped.mask.toString(16)}`;
  void Promise.resolve(verdict)
    .then((v) => {
      if (v !== null && v !== undefined) host.canvas.dataset.rop4SoftkeyTap = `key:${String(event.key)}:mask0x${mapped.mask.toString(16)}:${v}`;
    })
    .catch((error) => { host.canvas.dataset.rop4TapError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 300); });
}

/** @param {any} host @param {any} event @param {any} mapped @returns {any} */
function eventKeyDown(host, event, mapped) {
  const hud = host.frontMount?.hud?.live ? host.frontMount.hud.frame : null;
  if (hud && (hud.state === 4 || hud.lock)) { event.preventDefault?.(); return true; }
  if (host.rop4Event === null) return false;
  if (mapped.kind === 'ok' || mapped.kind === 'skip') {
    event.preventDefault?.(); event.stopPropagation?.(); host.rop4Event.presenter.key('press', mapped.mask); return true;
  }
  if (host.rop4Event.kind === 'route' && mapped.kind === 'direction' && (mapped.dir === 'left' || mapped.dir === 'right')) {
    event.preventDefault?.(); event.stopPropagation?.(); host.rop4Event.presenter.key('press', mapped.dir === 'left' ? 4 : 8); return true;
  }
  return false;
}

/** @param {any} host @param {any} mapped @returns {any} */
function runMappedKey(host, mapped) {
  if (mapped.kind === 'direction') return Promise.resolve(host.keyDirection(mapped.dir));
  if (mapped.kind === 'ok') return host.keyOk();
  if (mapped.kind === 'cancel') return host.keyCancel();
  return null;
}

/** @param {any} host @returns {any} */
function installKeyUp(host) {
  host.onKeyUp = /** @param {any} event @returns {any} */ (event) => onKeyUp(host, event);
}

/** @param {any} host @param {any} event @returns {any} */
function onKeyUp(host, event) {
  if (!host.inputLive()) return;
  if (!host.gate.isCurrent(host.token) || !host.rop4Boot) return;
  if (host.canvas.dataset.rop4Phase !== 'game' && host.canvas.dataset.rop4Phase !== 'funnel') return;
  const mapped = keyFromEvent4(event);
  const hud = host.frontMount?.hud?.live ? host.frontMount.hud.frame : null;
  if (hud && (hud.pressed !== -1 || hud.lock)) { hud.keyReleased(mapped?.mask ?? 0); host.hudTick(); }
  if (eventKeyUp(host, event, mapped)) return;
  const waitKey = keyUpWaitLane(host, event, mapped);
  if (waitKey !== null) { if (waitKey) event.preventDefault?.(); return; }
  if (mapped === null || mapped.kind !== 'skip') return;
  event.preventDefault?.();
  host.canvas.dataset.rop4SoftkeyTap = 'keyup:#:skip:0x40000';
  void Promise.resolve(host.keySkipRelease())
    .then((v) => { host.canvas.dataset.rop4SoftkeyTap = `keyup:#:skip:0x40000:${v}`; })
    .catch((error) => { host.canvas.dataset.rop4TapError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 300); });
}

/** @param {any} host @param {any} event @param {any} mapped @returns {any} */
function eventKeyUp(host, event, mapped) {
  const cutinLive = host.rop4Event !== null && host.rop4Event.kind === 'cutin' && !host.rop4Event.released;
  if (mapped !== null && host.rop4Event !== null && !cutinLive && (mapped.kind === 'ok' || mapped.kind === 'skip')) {
    event.preventDefault?.(); host.rop4Event.presenter.key('release', mapped.mask); return true;
  }
  if (mapped !== null && host.rop4Event !== null && host.rop4Event.kind === 'route' && mapped.kind === 'direction' && (mapped.dir === 'left' || mapped.dir === 'right')) {
    event.preventDefault?.(); host.rop4Event.presenter.key('release', mapped.dir === 'left' ? 4 : 8); return true;
  }
  return false;
}

/** @param {any} host @param {any} event @param {any} mapped @returns {any} */
function keyUpWaitLane(host, event, mapped) {
  if (mapped === null || mapped.kind !== 'ok') return null;
  const session = host.rop4Boot.session;
  if (session?.wait === 'dialogue') {
    event.preventDefault?.();
    host.canvas.dataset.rop4SoftkeyTap = `keyup:${String(event.key)}:mask0x${mapped.mask.toString(16)}:dialogue:ok`;
    void Promise.resolve(host.tapChainCommit(0, 0))
      .catch((error) => { host.canvas.dataset.rop4TapError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 300); });
    return true;
  }
  if (session?.plate4 !== null) {
    event.preventDefault?.();
    host.canvas.dataset.rop4SoftkeyTap = `keyup:${String(event.key)}:mask0x${mapped.mask.toString(16)}:plate:ok-ignored`;
    return true;
  }
  if (session?.wait === 'cutin') {
    event.preventDefault?.();
    const held = session.cutinKey4();
    host.canvas.dataset.rop4SoftkeyTap = `keyup:${String(event.key)}:mask0x${mapped.mask.toString(16)}:cutin:${held ? 'hold-released' : 'ignored'}`;
    return true;
  }
  if (session?.wait === 'select') {
    event.preventDefault?.();
    host.canvas.dataset.rop4SoftkeyTap = `keyup:${String(event.key)}:mask0x${mapped.mask.toString(16)}:select:ok-ignored`;
    void host.eventSync();
    return true;
  }
  return null;
}

/** @param {any} host @returns {any} */
function installSurfaceKeys(host) {
  host.onSurfaceKey = /** @param {any} event @returns {any} */ (event) => onSurfaceKey(host, event);
  host.onQuickSaveKeyUp = /** @param {any} event @returns {any} */ (event) => onQuickSaveKeyUp(host, event);
}

/** @param {any} host @param {any} event @returns {any} */
function onSurfaceKey(host, event) {
  try {
    if (!host.inputLive()) return;
    if (!host.gate.isCurrent(host.token) || !host.rop4Boot) return;
    if (host.canvas.dataset.rop4Phase !== 'game') return;
    const wait = host.rop4Boot.session?.wait ?? null;
    if (wait !== 'minigame' && wait !== 'qte') return;
    if (wait === 'minigame') return;
    const mask = host.qteKeyMask(event);
    if (mask === null || mask === 0x10 || mask === 0x40000 || host.rop4Event === null) return;
    event.preventDefault?.();
    host.rop4Event.presenter.key('press', mask);
    host.publishSurface('rop4QteKey', `${event.key}:0x${mask.toString(16)}`);
  } catch { /* expected: the surface key feed never breaks the page */ }
}

/** @param {any} host @param {any} event @returns {any} */
function onQuickSaveKeyUp(host, event) {
  try {
    if (!host.inputLive()) return;
    if (!host.gate.isCurrent(host.token) || !host.rop4Boot || host.rop4QuickSave === null) return;
    const k = event.key;
    if (k === 'Enter' || k === ' ' || k === 'Escape' || k === 'Backspace') {
      event.preventDefault?.();
      host.quickSaveRelease('key');
    }
  } catch { /* expected: the key feed never breaks the page */ }
}
