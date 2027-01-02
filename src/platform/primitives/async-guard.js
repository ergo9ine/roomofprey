// @ts-check
/**
 * Pure lifecycle and concurrency guards: latest-wins generation gate,
 * strictly serial task queue, detached fire-and-forget runner, and a
 * parent-linked abort scope.
 *
 * Zero-dependency and browser-global-free apart from the standard
 * `AbortController` / `AbortSignal` web globals (with a manual
 * event-listener fallback when `AbortSignal.any` is unavailable).
 */

/**
 * @typedef {object} LatestGate
 * @property {() => number} next
 * @property {(token: number) => boolean} isCurrent
 * @property {() => void} invalidate
 * @property {number} current
 */

/**
 * Create a latest-wins generation gate guarding post-await commits:
 * only the most recently issued token is current.
 * @returns {LatestGate}
 */
export function createLatestGate() {
  let issued = 0;
  let currentToken = 0;
  /** @type {LatestGate} */
  const gate = {
    next() {
      issued += 1;
      currentToken = issued;
      return currentToken;
    },
    isCurrent(token) {
      return Number.isInteger(token) && token > 0 && token === currentToken;
    },
    invalidate() {
      currentToken = 0;
    },
    get current() {
      return currentToken;
    },
  };
  return gate;
}

/**
 * @typedef {object} SerialQueue
 * @property {<T>(fn: () => Promise<T> | T) => Promise<T>} enqueue
 * @property {number} size
 */

/**
 * Create a strictly serial queue: each enqueued task starts only after
 * every previously enqueued task has settled (resolved or rejected),
 * while the caller receives that task's own promise.
 * @returns {SerialQueue}
 */
export function createSerialQueue() {
  let tail = Promise.resolve();
  let pending = 0;
  /** @type {SerialQueue} */
  const queue = {
    /**
     * @template T
     * @param {() => Promise<T> | T} fn
     * @returns {Promise<T>}
     */
    enqueue(fn) {
      pending += 1;
      const result = tail.then(() => fn());
      const settle = () => {
        pending -= 1;
      };
      tail = result.then(settle, settle);
      return result;
    },
    get size() {
      return pending;
    },
  };
  return queue;
}

/**
 * Run `fn` detached on a fresh microtask. The returned promise always
 * resolves (never rejects) once `fn` has settled and any rejection has
 * been reported to `onError`; a throwing `onError` is swallowed so no
 * unhandled rejection can leak.
 * @param {() => Promise<unknown> | unknown} fn
 * @param {((err: any) => void)} [onError]
 * @returns {Promise<void>}
 */
export function runDetached(fn, onError) {
  return Promise.resolve().then(fn).then(
    () => undefined,
    (err) => {
      if (typeof onError === 'function') {
        try {
          onError(err);
        } catch {
          /* expected: a throwing error handler must not leak an unhandled rejection */
        }
      }
    },
  );
}

/**
 * @typedef {object} AbortScope
 * @property {AbortSignal} signal
 * @property {(reason?: any) => void} abort
 * @property {() => void} dispose
 * @property {boolean} isAborted
 */

/**
 * Link `controller` to a non-native parent signal by hand.
 * @param {AbortController} controller
 * @param {AbortSignal} parent
 * @returns {(() => void) | null} detach callback, or `null` when no link was made
 */
function linkParentSignal(controller, parent) {
  if (parent.aborted) {
    controller.abort(parent.reason);
    return null;
  }
  if (typeof parent.addEventListener !== 'function') return null;
  const onAbort = () => {
    controller.abort(parent.reason);
  };
  parent.addEventListener('abort', onAbort, { once: true });
  return () => {
    parent.removeEventListener?.('abort', onAbort);
  };
}

/**
 * Create an abort scope optionally linked to a parent signal: aborting
 * either the parent or this scope aborts `signal` (with that reason).
 * `dispose()` detaches the parent link, aborts the scope, and is
 * idempotent.
 * @param {AbortSignal | null} [parentSignal]
 * @returns {AbortScope}
 */
export function createAbortScope(parentSignal) {
  const controller = new AbortController();
  /** @type {AbortSignal} */
  let signal = controller.signal;
  /** @type {(() => void) | null} */
  let detachParent = null;
  if (parentSignal) {
    if (typeof AbortSignal.any === 'function') {
      try {
        signal = AbortSignal.any([parentSignal, controller.signal]);
      } catch {
        /* expected: a non-native parent signal cannot use AbortSignal.any; link it manually instead */
        detachParent = linkParentSignal(controller, parentSignal);
      }
    } else {
      detachParent = linkParentSignal(controller, parentSignal);
    }
  }
  let disposed = false;
  /** @type {AbortScope} */
  const scope = {
    signal,
    abort(reason) {
      controller.abort(reason);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (detachParent) detachParent();
      detachParent = null;
      controller.abort();
    },
    get isAborted() {
      return signal.aborted;
    },
  };
  return scope;
}
