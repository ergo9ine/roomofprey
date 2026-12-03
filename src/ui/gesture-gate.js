/** Packs 1-4: v6 guest-visible input, with browser-adaptive geometry (2026-10-12).
 * Resize/rotation/DPR/zoom use CURRENT layout, not Android's retained first
 * buffer (159-162/191). Real layout changes may flush touches; notifications
 * without a layout change do not, so responsive rendering and hit targets stay
 * aligned. Android has no DOM buttons: Enter/Space/detail-0 accessibility clicks
 * stay independent of pointer admission. See docs/DEVELOPMENT.md for the policy
 * and the separate retained-buffer DEX oracle. Visible blur is silent
 * (244 @0x3dacc); only real hide pauses.
 *
 * Pure, DOM-free home for the exact v6 words (methods decoded from the
 * pack-1..4 v6 dex; bodies byte-identical across packs except onMeasure's
 * logical constants):
 * - GameSurface.onTouchEvent (mid 197, code_item 0x3c878): ACTION_DOWN
 *   flushes the stale gesture (pc 0x26-0x2b) and opens a new one;
 *   non-DOWN events require an open gesture (pc 0x2e-0x32); DOWN is
 *   admitted only while fewer than two ids are tracked (pc 0x67-0x71);
 *   MOVE/UP for an untracked id are dropped (pc 0x72-0x7c); every
 *   admitted DOWN/MOVE stores its last [x, y] per id (pc 0x9d-0xa1);
 *   final ACTION_UP closes the gesture even for an untracked id (pc 0xae-0xb2).
 *   Browser isPrimary identifies a finger, not the final lift; physical contact
 *   lifetime below includes rejected fingers to distinguish actions 1 and 6.
 * - GameSurface.cancelActiveTouches (mid 181, code_item 0x3cad0): emits
 *   UP(20) per tracked id in ascending-id order with each id's last
 *   coordinates (pc 0x0c-0x22), then clears tracking and closes the
 *   gesture. Called by ACTION_CANCEL, onSizeChanged and
 *   pauseGuestForActivity (which queues the pause lambda after it).
 *
 * Callers pass validated finite coordinates; the gate stores them blindly
 * (last-XY bookkeeping for the per-id UP flush). Pointer ids are arbitrary
 * integers (browser ids; v6 SparseArray int keys). Anything the gate drops
 * must never reach a guest adapter; anything it admits/flushes is delivered
 * exactly once, in order.
 */

/** Create an independent v6 gesture tracker (one per host surface). */
export function createGestureGate() {
  let accepting = false;
  const tracked = new Map();
  const contacts = new Set();
  const events = new WeakMap();
  const flushedAscending = () => [...tracked.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([id, point]) => ({ id, x: point.x, y: point.y }));
  return {
    /** Whether a gesture is currently open (primary DOWN seen, no primary UP/cancel/flush since). */
    get accepting() { return accepting; },
    /** Admitted ids in ascending order (read-only snapshot for tests). */
    get trackedIds() { return [...tracked.keys()].sort((a, b) => a - b); },
    get contactIds() { return [...contacts].sort((a, b) => a - b); },
    /** Last coordinates stored for an admitted id (or null when untracked). */
    lastPoint(id) {
      const point = tracked.get(id);
      return point === undefined ? null : { x: point.x, y: point.y };
    },
    /** Primary or secondary DOWN. Returns admission plus the stale-gesture flush (primary only). */
    down(id, x, y, isPrimary = false) {
      let flushed = [];
      if (isPrimary) {
        // v6 197@0x26-0x2b: a primary DOWN always flushes the stale gesture
        // first (vacuous when empty), then opens (or re-opens) one.
        flushed = flushedAscending();
        tracked.clear();
        accepting = true;
      } else if (!accepting) return { admitted: false, flushed };
      // v6 197@0x67-0x71: admission needs size < 2 with no tracked-id
      // exception (a re-DOWN at size 2 is dropped, like a third finger).
      if (tracked.size >= 2) return { admitted: false, flushed };
      tracked.set(id, { x, y });
      return { admitted: true, flushed };
    },
    /** MOVE delivers only for an admitted id of an open gesture, and refreshes its last point. */
    move(id, x, y) {
      if (!accepting || !tracked.has(id)) return { deliver: false };
      tracked.set(id, { x, y });
      return { deliver: true };
    },
    /** Raw Android UP: action 1 is final; action 6 is not. */
    up(id, isFinal = false) {
      const point = accepting ? tracked.get(id) : null;
      if (point) tracked.delete(id);
      // This tail runs even when the id was rejected by the two-finger cap.
      if (isFinal) accepting = false;
      return point ? { deliver: true, x: point.x, y: point.y }
        : { deliver: false, x: null, y: null };
    },
    /** Browser DOWN; repeated capture/target/bubble observations admit once. */
    pointerDown(event, x, y) {
      const previous = events.get(event);
      if (previous?.kind === 'down') return { ...previous.result, flushed: [] };
      const id = event.pointerId ?? 1;
      const first = event.isPrimary === true || (contacts.size === 0 && event.isPrimary !== false);
      if (first) contacts.clear(); // fresh primary DOWN flushes a stale gesture
      contacts.add(id); // rejected third contacts still determine the final UP
      const result = this.down(id, x, y, first);
      events.set(event, { kind: 'down', result });
      return result;
    },
    pointerMove(event, x, y) {
      return this.move(event.pointerId ?? 1, x, y);
    },
    /** UP is delivered once; lifting the browser primary first keeps the gate open. */
    pointerUp(event) {
      if (events.get(event)?.kind === 'up') return { deliver: false, x: null, y: null };
      const id = event.pointerId ?? 1;
      const wasContact = contacts.delete(id);
      const result = this.up(id, wasContact && contacts.size === 0);
      events.set(event, { kind: 'up', result });
      return result;
    },
    /** v6 cancelActiveTouches: UP per tracked id ascending, then clear and close. */
    cancel() {
      const flushed = flushedAscending();
      tracked.clear();
      contacts.clear();
      accepting = false;
      return flushed;
    },
  };
}

/** Observe current layout, seeding synchronously before any deferred observer.
 * `target` may be an element or a function returning the current owner element
 * (a view can swap its visible canvas while the observer stays installed). */
export function observeHostLayout(target, onChange, { signal } = {}) {
  let last = null;
  let observed = null;
  let observer = null;
  const element = () => (typeof target === 'function' ? target() : target);
  const sample = () => {
    if (signal?.aborted) return;
    const el = element();
    if (observer && el !== observed) {
      if (observed) observer.unobserve?.(observed);
      observed = el;
      if (el) observer.observe(el);
    }
    const r = el?.getBoundingClientRect?.();
    if (!r || !(r.width > 0) || !(r.height > 0)) return;
    const next = [r.left ?? 0, r.top ?? 0, r.width, r.height, globalThis.devicePixelRatio ?? 1];
    const changed = last !== null && next.some((value, i) => value !== last[i]);
    last = next;
    if (changed) onChange();
  };
  if (typeof globalThis.ResizeObserver === 'function') observer = new globalThis.ResizeObserver(sample);
  const targets = [[globalThis.window, 'resize'], [globalThis.window, 'orientationchange'], [globalThis.visualViewport, 'resize']];
  for (const [node, type] of targets) node?.addEventListener?.(type, sample);
  sample();
  const disconnect = () => {
    observer?.disconnect();
    for (const [node, type] of targets) node?.removeEventListener?.(type, sample);
  };
  signal?.addEventListener('abort', disconnect, { once: true });
  return { sample, disconnect };
}

/** One capture boundary for a pack's canvas, margins and DOM guest owners.
 * Callers use the SAME gate in target handlers and minigame mounts. Synthetic
 * UPs take a separate live delivery path, before the owner applies pause effects.
 */
export function installHostGestureBoundary({ owner, gesture, frame, isLive, point, release, ignore = null, signal }) {
  const rejectedClicks = new Set();
  const ignored = event => typeof ignore === 'function' && Boolean(ignore(event));
  const stop = event => { event.preventDefault?.(); event.stopImmediatePropagation?.(); };
  const deliverRelease = (entry, event) => {
    // DEX GameSurface.onSizeChanged (0x3d070) -> cancelActiveTouches (0x3cad0):
    // tracking and acceptingGesture clear at UI-thread ingress (pc 0x25..0x28),
    // while queueTouch (pc 0x1f) -> lambda$queueTouch$3 (0x3cef8 pc 0x00..0x0d)
    // only delivers touch20 (UP) on the GL FIFO without mutating gesture state.
    if (frame?.busy) {
      frame.input('touch', () => {
        release(entry, event);
      });
    } else {
      release(entry, event);
    }
  };
  const flush = () => {
    for (const entry of gesture.cancel()) deliverRelease(entry);
  };
  const down = event => {
    if (ignored(event)) return;
    if (!isLive()) { rejectedClicks.add(event.pointerId ?? 1); stop(event); return; }
    if (event.button > 0) return;
    if (event.rop1GestureOutcome) {
      if (!event.rop1GestureOutcome.admitted) {
        rejectedClicks.add(event.pointerId ?? 1);
        stop(event);
      } else {
        rejectedClicks.delete(event.pointerId ?? 1);
      }
      return;
    }
    const p = point(event);
    if (!p) return;
    const result = gesture.pointerDown(event, p.x, p.y);
    for (const entry of result.flushed) deliverRelease(entry);
    if (!result.admitted) { rejectedClicks.add(event.pointerId ?? 1); stop(event); }
    else rejectedClicks.delete(event.pointerId ?? 1);
  };
  const move = event => {
    if (ignored(event)) return;
    if (!isLive()) { stop(event); return; }
    if (event.rop1MoveOutcome) {
      if (!event.rop1MoveOutcome.deliver) stop(event);
      return;
    }
    // DEX GameSurface.onTouchEvent 0x3c8e4..0x3c8ec & 0x3c974..0x3c980:
    // non-gesture or untracked MOVE returns before touchX/touchY (0x3c992/0x3c9aa).
    if (!gesture.accepting || !gesture.lastPoint(event.pointerId ?? 1)) { stop(event); return; }
    const p = point(event);
    if (!p || !gesture.pointerMove(event, p.x, p.y).deliver) stop(event);
  };
  const up = event => {
    if (ignored(event)) {
      if (!isLive() && !(event.rop1PauseRelease === true && frame?.guestPaused !== true)) return;
      if (event.rop1UpOutcome) {
        const outcome = event.rop1UpOutcome;
        if (!outcome.deliver || outcome.delivered || event.rop1UpDelivered) return;
        outcome.delivered = true;
        event.rop1UpDelivered = true;
        deliverRelease({ id: event.pointerId ?? 1, x: outcome.x, y: outcome.y }, event);
        return;
      }
      const result = gesture.pointerUp(event);
      if (!result.deliver || event.rop1UpDelivered) return;
      event.rop1UpDelivered = true;
      deliverRelease({ id: event.pointerId ?? 1, x: result.x, y: result.y }, event);
      return;
    }
    // Visibility can change before the lifecycle callback. Preserve tracking
    // for its stored-coordinate flush; a late lift after that flush is empty.
    if (!isLive()) {
      // DEX pauseGuestForActivity 0x3d1a4 runs cancelActiveTouches 0x3cad0
      // BEFORE activityPauseRequested=1 (0x3d1bc): the queued UP(20)s are
      // delivered by lambda$queueTouch$3 0x3cef8..0x3cf22, which checks only
      // started/failed/guestPaused. Admit exactly that reserved release while
      // the pause is requested; ordinary paused input stays rejected and a
      // delivered Hide (guestPaused) still drops it.
      if (!(event.rop1PauseRelease === true && frame?.guestPaused !== true)) {
        stop(event);
        return;
      }
    }
    if (event.rop1UpOutcome) {
      const outcome = event.rop1UpOutcome;
      if (!outcome.deliver || outcome.delivered || event.rop1UpDelivered) { stop(event); return; }
      outcome.delivered = true;
      event.rop1UpDelivered = true;
      const p = point(event);
      deliverRelease({ id: event.pointerId ?? 1, x: p?.x ?? outcome.x, y: p?.y ?? outcome.y }, event);
      return;
    }
    const result = gesture.pointerUp(event);
    if (!result.deliver || event.rop1UpDelivered) { stop(event); return; }
    event.rop1UpDelivered = true;
    const p = point(event);
    deliverRelease({ id: event.pointerId ?? 1, x: p?.x ?? result.x, y: p?.y ?? result.y }, event);
  };
  const cancel = event => {
    if (ignored(event)) {
      const result = gesture.pointerUp(event);
      if (result.deliver && !event.rop1UpDelivered) {
        event.rop1UpDelivered = true;
        deliverRelease({ id: event.pointerId ?? 1, x: result.x, y: result.y }, event);
      }
      return;
    }
    // Synthetic UP delivery has its own pre-pause path. An already-paused
    // owner has flushed the map, so subsequent cancels remain silent.
    flush();
    stop(event);
  };
  const click = event => {
    // Enter/Space and assistive activation do not belong to a pointer gesture.
    if (event.detail === 0) return;
    if (ignored(event)) return;
    if (rejectedClicks.delete(event.pointerId ?? 1)) stop(event);
  };
  const listeners = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', cancel], ['click', click]];
  for (const [type, fn] of listeners) owner?.addEventListener?.(type, fn, { capture: true, signal });
  return { flush };
}
