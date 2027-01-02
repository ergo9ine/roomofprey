// @ts-check
import { displayPointForEvent } from './native-overlay-scale.js';

/** The pack-1 GL thread owns Process, synchronous loads, Render and flush as
 * one callback (nativeLoop 0x65354..0x65374, timerCB 0x56894..0x568d0).
 * Browser owners return their asynchronous equivalent of that entire work.
 * Timing samples and timer reservations remain the frame pump's responsibility.
 */
export function createBusyFrame(/** @type {any} */ { ready = () => true } = {}) {
  /** @type {any} */
  let frame = null;
  let draining = false;
  /** @type {any} */
  let delivery = null;
  let pauseRequested = false;
  let guestPaused = false;
  /** @type {any} */
  let pauseTouchFlush = null;
  // Physical key identity captured at Android ingress (dispatchKeyEvent
  // 0x3d574 queues raw keys before the GL thread). A key-up while the guest
  // is paused is dropped by lambda$queueKey$2 0x3cea8, so Hide retires it.
  const physicalKeys = new Set();
  /** @type {any} */
  const queue = [];
  /** @type {any} */
  const shows = [];
  const invoke = (/** @type {any} */ entry) => {
    delivery = entry.kind;
    try { return entry.run(); } finally { delivery = null; }
  };
  const drain = () => {
    if (frame || draining) return;
    draining = true;
    try {
      while (queue.length) {
        const entry = queue.shift();
        // DEX lambda188 0x3ceb8..0x3ceda checks pause REQUEST as well as
        // guest pause. lambda189 0x3cf08..0x3cf22 checks only guest pause.
        // Approved ROP1-B81 (S21-04): APK drops paused key-up and leaves direction held; the host clears it on Hide.
        if (entry.kind === 'key' && (!ready() || guestPaused || pauseRequested)) continue;
        if (entry.kind === 'touch' && (!ready() || guestPaused)) continue;
        if (entry.kind === 'show') { shows.push(entry); continue; }
        invoke(entry);
        if (entry.kind === 'hide') { guestPaused = true; shows.length = 0; }
        // A replayed guest callback may itself start a blocking preparation
        // (PlayBgmSound 0x5c6c4 -> AudioBridge.playMusic prepare 0x3bc84).
        // Native keeps the GL queue behind that callback's midas mutex, so the
        // remaining FIFO waits until the new frame finishes.
        if (frame) break;
      }
    } finally { draining = false; }
  };
  // MainFrame_ShowNotify 0x4e25c..0x4e260 calls the current frame's
  // ShowNotify and only re-arms MyTimer_setTimer afterwards (0x4e264). A
  // Show whose browser form must await work the native call did
  // synchronously (AudioBridge.playMusic prepare, classes.dex 0x3bc84)
  // returns that settlement here: the remaining Show steps, the GL input
  // queue and the next Render stay held until it resolves, exactly like
  // the blocked GL thread.
  const deliverShows = () => {
    // MainActivity$GameSurface.resumeGuestForActivity 0x3d224 sets
    // guestResumeRequested=true without clearing guestPaused or invoking resume.
    // resumeGuestOnGlThreadIfNeeded 0x3d254 is called only by onDrawFrame 0x3cfac
    // after the GL event queue. It clears guestPaused and invokes resume only then.
    drain();
    if (frame || draining) return;
    if (shows.length && !pauseRequested && ready()) {
      const batch = shows.splice(0);
      const owner = {};
      draining = true;
      guestPaused = false;
      const runBatch = (/** @type {any} */ index) => {
        let waiting = false;
        try {
          while (index < batch.length) {
            const pending = invoke(batch[index]);
            index += 1;
            if (pending && typeof pending.then === 'function') {
              waiting = true;
              frame = owner;
              const resumeBatch = () => {
                if (frame !== owner) return;
                draining = true;
                runBatch(index);
              };
              Promise.resolve(pending).then(resumeBatch, resumeBatch);
              return;
            }
          }
        } finally {
          if (!waiting && frame === owner) frame = null;
          draining = false;
        }
        drain();
      };
      runBatch(0);
    }
  };
  return {
    get busy() { return frame !== null; },
    get delivering() { return delivery; },
    get pauseRequested() { return pauseRequested; },
    get guestPaused() { return guestPaused; },
    get physicalKeys() { return physicalKeys; },
    notePhysicalKey(/** @type {any} */ type, /** @type {any} */ token) {
      if (!token) return;
      if (type === 'keydown') physicalKeys.add(token);
      else if (type === 'keyup') physicalKeys.delete(token);
    },
    retirePhysicalKeys() { physicalKeys.clear(); },
    retry() { deliverShows(); },
    begin() {
      if (frame) throw new Error('pack-1 frame already in progress');
      frame = {};
      return frame;
    },
    finish(/** @type {any} */ owner) {
      if (frame !== owner) return;
      frame = null;
      drain();
    },
    input(/** @type {any} */ kind, /** @type {any} */ run) {
      // onTouchEvent 0x3c894..0x3c8b2 rejects new touches immediately on
      // pause request. Already queued touches (including pause's UPs) run.
      if (kind === 'touch' && (!ready() || pauseRequested)) return;
      queue.push({ kind, run });
      drain();
    },
    notify(/** @type {any} */ hidden, /** @type {any} */ run) {
      // pauseGuestForActivity 0x3d1a4 calls cancelActiveTouches 0x3cad0
      // BEFORE setting activityPauseRequested (0x3d1bc) and queueing the
      // pause lambda: the stored UP(20)s are already in the GL queue and
      // lambda189 0x3cf08 delivers them unless guestPaused.
      if (hidden && !pauseRequested && pauseTouchFlush) pauseTouchFlush();
      pauseRequested = hidden;
      if (hidden) shows.length = 0;
      queue.push({ kind: hidden ? 'hide' : 'show', run });
      drain();
    },
    /** queueTouch(20) for the pause's cancelActiveTouches: the DEX ingress
     *  gate is on onTouchEvent (0x3c894), never on the queued touch itself. */
    queuePauseTouch(/** @type {any} */ run) {
      queue.push({ kind: 'touch', run });
      drain();
    },
    setPauseTouchFlush(/** @type {any} */ fn) { pauseTouchFlush = typeof fn === 'function' ? fn : null; },
  };
}

function isGuestPointerTarget(/** @type {any} */ event, /** @type {any} */ surface) {
  const target = event.target;
  if (!target) return false;
  if (target === surface) return true;
  // The mounted guest's hit layer and buttons cover its canvas. They share
  // nativeTouchHandleEvent's frame lock (0x653a8..0x653c8), unlike shell UI.
  const guest = surface?.closest?.('#panel-minigame .mg-root[data-native-key-render="true"]');
  if (guest?.contains(target)) return true;
  // S07/S10/S11 mirror guest PointXY owners. Their press latches must
  // wait for nativeLoop's mutex just like a press on the canvas.
  if (target.closest?.('#title-layer, #native-menu-layer, #secondary-menu-layer,'
    + ' #native-ranking-layer, #native-choice-layer, #acquire-layer')) return true;
  const tag = String(target.tagName ?? '').toUpperCase();
  if (['BUTTON', 'A', 'INPUT', 'TEXTAREA', 'SELECT', 'CANVAS'].includes(tag)
    || target.isContentEditable === true) return false;
  // Remaining shell controls and other DOM mirrors keep their own handlers;
  // only the surface and bezel feed touch.
  if (typeof target.closest === 'function') {
    return target.closest('button, a, input, textarea, select, canvas, #frame-error,'
      + ' #panels, #panel-minigame, [data-choice], [data-acquire-pending],'
      + ' [role="alert"], [role="dialog"]') === null;
  }
  return ['BODY', 'MAIN', 'DIV', 'HTML', 'DOCUMENT'].includes(tag);
}

function isBezelPointerTarget(/** @type {any} */ event, /** @type {any} */ surface) {
  if (event.type !== 'pointerdown') return false;
  const target = event.target;
  if (!target || target.isConnected !== true || target === surface) return false;
  const tag = String(target.tagName ?? '').toUpperCase();
  if (['BUTTON', 'A', 'INPUT', 'TEXTAREA', 'SELECT', 'CANVAS'].includes(tag)
    || target.isContentEditable === true) return false;
  if (typeof target.closest !== 'function') return false;
  return target.closest('#title-layer, #native-menu-layer, #secondary-menu-layer,'
    + ' #native-ranking-layer, #native-choice-layer, #acquire-layer,'
    + ' button, a, input, textarea, select, canvas, #frame-error,'
    + ' #panels, #panel-minigame, [data-choice], [data-acquire-pending],'
    + ' [role="alert"], [role="dialog"]') === null;
}

const BUSY_CAPTURE_TYPES = ['keydown', 'keyup', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel'];
const BUSY_REPLAY_FIELDS = ['key', 'code', 'repeat', 'location', 'ctrlKey', 'altKey', 'metaKey',
  'shiftKey', 'isComposing', 'clientX', 'clientY', 'button', 'buttons',
  'pointerId', 'pointerType', 'isPrimary', 'pressure', 'width', 'height'];

function busyBlockEvent(/** @type {any} */ event) {
  event.preventDefault?.();
  event.stopImmediatePropagation?.();
}

function busyMakeSyntheticUp(/** @type {any} */ ctx, /** @type {any} */ entry, /** @type {any} */ pauseRelease) {
  const realm = ctx.owner.defaultView ?? globalThis;
  const Constructor = realm.PointerEvent ?? realm.Event;
  const syntheticUp = new Constructor('pointerup', {
    bubbles: true, cancelable: true, composed: true,
    pointerId: entry.id, clientX: entry.x, clientY: entry.y,
    button: 0, buttons: 0, isPrimary: true,
  });
  Object.defineProperty(syntheticUp, 'pointerId', { value: entry.id });
  Object.defineProperty(syntheticUp, 'clientX', { value: entry.x });
  Object.defineProperty(syntheticUp, 'clientY', { value: entry.y });
  Object.defineProperty(syntheticUp, 'rop1GuestPoint', { value: { x: entry.x, y: entry.y } });
  Object.defineProperty(syntheticUp, 'rop1UpOutcome', { value: { deliver: true, x: entry.x, y: entry.y } });
  if (pauseRelease) Object.defineProperty(syntheticUp, 'rop1PauseRelease', { value: true });
  ctx.replayed.add(syntheticUp);
  return syntheticUp;
}

function busyQueueSyntheticUp(/** @type {any} */ ctx, /** @type {any} */ entry, /** @type {any} */ event) {
  ctx.frame.input('touch', () => {
    const syntheticUp = busyMakeSyntheticUp(ctx, entry, false);
    ctx.pointerTarget(event)?.dispatchEvent(syntheticUp);
  });
}

function busyDispatchPauseUp(/** @type {any} */ ctx, /** @type {any} */ entry) {
  const syntheticUp = busyMakeSyntheticUp(ctx, entry, true);
  ctx.pointerTarget()?.dispatchEvent(syntheticUp);
}

function busyIsNativeKeyActivation(/** @type {any} */ ctx, /** @type {any} */ event, /** @type {any} */ key) {
  if (!key || event.type !== 'keydown') return false;
  if (event.key !== 'Enter' && event.key !== ' ') return false;
  if (!['BUTTON', 'A'].includes(String(event.target?.tagName ?? '').toUpperCase())) return false;
  return !isGuestPointerTarget(event, ctx.pointerTarget(event));
}

function busyKeyGateBlocked(/** @type {any} */ ctx, /** @type {any} */ event, /** @type {any} */ key) {
  if (key && !ctx.isGuestKey(event)) return true;
  return busyIsNativeKeyActivation(ctx, event, key);
}

function busyPointerGateBlocked(/** @type {any} */ ctx, /** @type {any} */ event, /** @type {any} */ pointerId) {
  const deferred = ctx.deferredPointers.get(pointerId);
  const continuing = event.type !== 'pointerdown' && deferred?.active;
  // A cancellation or fresh gesture cannot inherit an old click debt.
  if (event.type === 'pointerdown' || event.type === 'pointercancel') ctx.deferredPointers.delete(pointerId);
  if ((event.type === 'pointerdown' || event.type === 'pointerup')
    && event.button != null && event.button !== 0) return true;
  if (event.type === 'pointerup' && deferred) deferred.active = false;
  return !isGuestPointerTarget(event, ctx.pointerTarget(event)) && !continuing;
}

function busyGesturePre(/** @type {any} */ ctx, /** @type {any} */ event, /** @type {any} */ pointerId) {
  // DEX GameSurface.onTouchEvent 0x3c8e4..0x3c8ec & 0x3c974..0x3c980:
  // non-gesture or untracked MOVE/UP returns before touchX/touchY (0x3c992/0x3c9aa).
  if (event.type === 'pointermove' && (!ctx.gesture.accepting || !ctx.gesture.lastPoint(pointerId))) {
    return { blocked: true, outcome: null };
  }
  if (event.type === 'pointerup') {
    const upResult = ctx.gesture.pointerUp(event);
    if (!upResult.deliver) return { blocked: true, outcome: null };
    return { blocked: false, outcome: { kind: 'up', result: upResult } };
  }
  if (event.type === 'pointercancel') {
    for (const flushedEntry of ctx.gesture.cancel()) busyQueueSyntheticUp(ctx, flushedEntry, event);
    return { blocked: true, outcome: null };
  }
  return { blocked: false, outcome: null };
}

function busyCapturePoint(/** @type {any} */ ctx, /** @type {any} */ event, /** @type {any} */ key, /** @type {any} */ surface) {
  if (key) return null;
  // Match eventLogicalPoint (src/app.js): the active minigame canvas owns
  // physical DOWN projection, while MOVE/UP share #game's identical DEX layout.
  const hostGame = event.type !== 'pointerdown' && surface?.closest?.('#panel-minigame')
    ? ctx.owner.getElementById?.('game') : null;
  const projectionSurface = typeof hostGame?.rop1DisplayPoint === 'function' ? hostGame : surface;
  const projected = displayPointForEvent(event, projectionSurface);
  if (projected) return Object.freeze(projected);
  const rect = surface?.getBoundingClientRect?.();
  if (!(rect?.width > 0 && rect?.height > 0
    && Number.isFinite(event.clientX) && Number.isFinite(event.clientY))) return null;
  return Object.freeze({
    x: Math.max(0, Math.min(239, Math.floor((event.clientX - rect.left) * 240 / rect.width))),
    y: Math.max(0, Math.min(399, Math.floor((event.clientY - rect.top) * 400 / rect.height))),
  });
}

function busyGestureDown(/** @type {any} */ ctx, /** @type {any} */ event, /** @type {any} */ point) {
  // GameSurface.onTouchEvent (0x3c878 pc0x9d..0xa1): pointer admitted
  // in activeTouches before queueTouch at pc0xa4 queues touch19.
  const admission = ctx.gesture.pointerDown(event, point.x, point.y);
  if (!admission.admitted) return { blocked: true, outcome: null };
  // method194 invokes 181 to queue stored-coordinate UPs after DOWN
  for (const flushed of admission.flushed) busyQueueSyntheticUp(ctx, flushed, event);
  return { blocked: false, outcome: { kind: 'down', result: admission } };
}

function busyGestureMove(/** @type {any} */ ctx, /** @type {any} */ event, /** @type {any} */ point) {
  const moveResult = ctx.gesture.pointerMove(event, point.x, point.y);
  if (!moveResult.deliver) return { blocked: true, outcome: null };
  return { blocked: false, outcome: { kind: 'move', result: moveResult } };
}

function busyGesturePoint(/** @type {any} */ ctx, /** @type {any} */ event, /** @type {any} */ point) {
  if (event.type === 'pointerdown' && point) return busyGestureDown(ctx, event, point);
  if (event.type === 'pointermove' && point) return busyGestureMove(ctx, event, point);
  return { blocked: false, outcome: null };
}

function busyReplayInit(/** @type {any} */ event) {
  /** @type {any} */
  const init = { bubbles: true, cancelable: true, composed: true };
  for (const field of BUSY_REPLAY_FIELDS) if (event[field] !== undefined) init[field] = event[field];
  return init;
}

function busyStampGestureOutcome(/** @type {any} */ replay, /** @type {any} */ gestureOutcome) {
  if (gestureOutcome?.kind === 'down') {
    Object.defineProperty(replay, 'rop1GestureOutcome', { value: gestureOutcome.result });
  } else if (gestureOutcome?.kind === 'up') {
    Object.defineProperty(replay, 'rop1UpOutcome', { value: gestureOutcome.result });
  } else if (gestureOutcome?.kind === 'move') {
    Object.defineProperty(replay, 'rop1MoveOutcome', { value: gestureOutcome.result });
  }
}

function busyMakeReplay(/** @type {any} */ ctx, /** @type {any} */ args) {
  const { event, key, point, gestureOutcome, init } = args;
  const realm = ctx.owner.defaultView ?? globalThis;
  const Constructor = key ? (realm.KeyboardEvent ?? realm.Event) : (realm.PointerEvent ?? realm.Event);
  const replay = new Constructor(event.type, init);
  for (const field of BUSY_REPLAY_FIELDS) {
    if (init[field] !== undefined && replay[field] === undefined) {
      Object.defineProperty(replay, field, { value: init[field] });
    }
  }
  if (point) Object.defineProperty(replay, 'rop1GuestPoint', { value: point });
  busyStampGestureOutcome(replay, gestureOutcome);
  // The original key's default button activation was prevented at
  // ingress; send raw OK to the current guest owner on delivery.
  if (key) Object.defineProperty(replay, 'activeElement', { value: { tagName: '' } });
  ctx.replayed.add(replay);
  return replay;
}

function busyReplayTarget(/** @type {any} */ ctx, /** @type {any} */ event, /** @type {any} */ key) {
  const deliverySurface = key ? ctx.owner : ctx.pointerTarget(event);
  if (key) return deliverySurface;
  // Letterbox margin pointerdowns while a minigame owns the frame must
  // replay onto the bezel target so installMarginTouchClamp routes the
  // latched DEX point through mg.view.pointerDown (MiniGame_checkTouchPoint 0x53064).
  if (deliverySurface?.closest?.('#panel-minigame') && isBezelPointerTarget(event, deliverySurface)) return event.target;
  return deliverySurface;
}

function busyQueueReplay(/** @type {any} */ ctx, /** @type {any} */ args) {
  const { event, key } = args;
  ctx.frame.input(key ? 'key' : 'touch', () => {
    const replay = busyMakeReplay(ctx, args);
    busyReplayTarget(ctx, event, key)?.dispatchEvent(replay);
  });
}

function busyCaptureGate(/** @type {any} */ ctx, /** @type {any} */ args) {
  const { event, key, pointerId } = args;
  // MainActivity.dispatchKeyEvent 0x3d574 captures the physical Android
  // key before the GL queue runs. Record it even when this frame is busy
  // and the event is about to be queued. A replayed event is transport,
  // not a new physical key, so it is skipped above.
  if (key && !ctx.frame.pauseRequested && !ctx.frame.guestPaused) {
    ctx.frame.notePhysicalKey?.(event.type, event.code || event.key || '');
  }
  if (!key && ctx.frame.pauseRequested) {
    // GameSurface.onTouchEvent 0x3c894..0x3c8b2 tests activityPauseRequested
    // before the action switch: every later MotionEvent (DOWN/MOVE/UP/
    // CANCEL) is rejected, so an OS cancel cannot erase the pause's queued
    // UPs. The queue itself is already empty from cancelActiveTouches.
    busyBlockEvent(event);
    return true;
  }
  if (!key && busyPointerGateBlocked(ctx, event, pointerId)) return true;
  return !ctx.frame.busy && !ctx.frame.pauseRequested && !ctx.frame.guestPaused;
}

function busyCaptureTail(/** @type {any} */ ctx, /** @type {any} */ args) {
  const { event, key, pointerId, gestureOutcome: preOutcome } = args;
  const surface = key ? null : ctx.pointerTarget(event);
  const point = busyCapturePoint(ctx, event, key, surface);
  let gestureOutcome = preOutcome;
  if (ctx.gesture && !key) {
    const staged = busyGesturePoint(ctx, event, point);
    if (staged.blocked) { busyBlockEvent(event); return; }
    if (staged.outcome) gestureOutcome = staged.outcome;
  }
  if (event.type === 'pointerdown') ctx.deferredPointers.set(pointerId, { active: true });
  busyBlockEvent(event);
  // GameSurface.onTouchEvent computes integer guest XY (DEX 0x3c992,
  // 0x3c9aa) before queueTouch captures it at 0x3c9d0. The frame may
  // replace the owner or resize its canvas before this input is delivered.
  // Snapshot through the same display adapter as immediate input
  // (FixedRenderGeometry.touchX 0x3c4f8 / touchY 0x3c548: float32 margin,
  // then truncation); the visible-rect formula would move boundaries
  // such as EventMgr_checkTouchPoint 0x35788's OK / softkey split.
  // Only surfaces without that adapter keep the rectangle fallback.
  // Approved ROP1-B85 (S10-R3-01): the APK queues a fractional touch against a truncated quad; the port captures the shared float margin before the wait.
  // queueTouch 0x3c9d0 hands the later GL delivery the integers captured
  // before the wait; a fallback rectangle point is still that ingress
  // snapshot, never a delivery-time reprojection.
  busyQueueReplay(ctx, { event, key, point, gestureOutcome, init: busyReplayInit(event) });
}

function busyCapture(/** @type {any} */ ctx, /** @type {any} */ event) {
  if (ctx.replayed.has(event)) return;
  const key = event.type === 'keydown' || event.type === 'keyup';
  if (busyKeyGateBlocked(ctx, event, key)) return;
  const pointerId = event.pointerId ?? 1;
  if (busyCaptureGate(ctx, { event, key, pointerId })) return;
  let gestureOutcome = null;
  if (ctx.gesture && !key) {
    const pre = busyGesturePre(ctx, event, pointerId);
    if (pre.blocked) { busyBlockEvent(event); return; }
    gestureOutcome = pre.outcome;
  }
  busyCaptureTail(ctx, { event, key, pointerId, gestureOutcome });
}

function busyDispose(/** @type {any} */ ctx, /** @type {any} */ capture, /** @type {any} */ onClick) {
  if (ctx.disposed) return;
  ctx.disposed = true;
  for (const type of BUSY_CAPTURE_TYPES) {
    try { ctx.owner.removeEventListener?.(type, capture, { capture: true }); } catch { /* expected: removeEventListener may throw on detached or shim owners */ }
  }
  try { ctx.owner.removeEventListener?.('click', onClick, { capture: true }); } catch { /* expected: removeEventListener may throw on detached or shim owners */ }
  ctx.deferredPointers.clear();
  if (ctx.installedFlush && typeof ctx.frame.setPauseTouchFlush === 'function') {
    ctx.frame.setPauseTouchFlush(null);
    ctx.installedFlush = null;
  }
}

/** Capture before any guest DOM owner, then route to the owner installed by
 * the completed frame. The replay is transport only: guest handlers sample
 * their own clocks on delivery, like nativeKeyHandleEvent 0x653f8..0x6540c.
 */
export function installBusyFrameInput(/** @type {any} */ { owner, frame, isGuestKey, pointerTarget, gesture, signal = null }) {
  /** @type {any} */
  const ctx = {
    owner, frame, isGuestKey, pointerTarget, gesture,
    replayed: new WeakSet(),
    deferredPointers: new Map(),
    disposed: false,
    installedFlush: null,
  };
  // One stored-coordinate synthetic UP. A physical cancellation resolves its
  // target from that event; the pause's cancelActiveTouches (queued before
  // activityPauseRequested, DEX 0x3d1b4/0x3d1bc) delivers to whatever owner
  // the completed callback installed, like the GL queue. rop1PauseRelease
  // marks it as already queued before the pause request (DEX lambda189
  // 0x3cf08..0x3cf22 delivers those unless the guest is paused).
  const capture = (/** @type {any} */ event) => busyCapture(ctx, event);
  const listenerOpts = signal ? { capture: true, signal } : { capture: true };
  for (const type of BUSY_CAPTURE_TYPES) owner.addEventListener(type, capture, listenerOpts);
  const onClick = (/** @type {any} */ event) => {
    // A browser compatibility click is not a second Android touch callback.
    if (event.detail > 0 && ctx.deferredPointers.delete(event.pointerId ?? 1)) {
      event.preventDefault?.(); event.stopImmediatePropagation?.();
    }
  };
  owner.addEventListener('click', onClick, listenerOpts);
  if (gesture && typeof frame.setPauseTouchFlush === 'function') {
    // pauseGuestForActivity 0x3d1a4: cancelActiveTouches first, inside the
    // pause request, before HideNotify. The releases are queued behind the
    // current callback (or delivered at once when no callback is running).
    ctx.installedFlush = () => {
      for (const entry of gesture.cancel()) {
        if (typeof frame.queuePauseTouch === 'function') {
          frame.queuePauseTouch(() => busyDispatchPauseUp(ctx, entry));
        }
      }
    };
    frame.setPauseTouchFlush(ctx.installedFlush);
  }
  const dispose = () => busyDispose(ctx, capture, onClick);
  if (signal) {
    if (signal.aborted) dispose();
    else signal.addEventListener?.('abort', dispose, { once: true });
  }
  return dispose;
}
