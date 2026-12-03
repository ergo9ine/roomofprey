// @ts-check
/**
 * Shared page-lifecycle coordinator (`E5` §2.3, `PORT_COMPLETION_PLAN` §3.2).
 *
 * Unifies `visibilitychange`, `pagehide`, `resize`, `online`, and `offline`
 * listeners behind one `AbortSignal` / `ResourceScope` with deduplicated
 * hidden/visible transitions and idempotent disposal.
 */

/**
 * Bind page lifecycle hooks onto `win` / `doc` and return `{ isHidden, dispose }`.
 * @param {{
 *   win?: EventTarget | null,
 *   doc?: (EventTarget & { visibilityState?: string, hidden?: boolean }) | null,
 *   onHidden?: () => void,
 *   onVisible?: () => void,
 *   onResize?: () => void,
 *   onPageHide?: () => void,
 *   onOnline?: () => void,
 *   onOffline?: () => void,
 *   scope?: { addEventListener?: Function, addCleanup?: Function } | null,
 * }} [options]
 */
export function bindShellLifecycle(options = {}) {
  const win = options.win ?? (typeof window !== 'undefined' ? window : null);
  const doc = options.doc ?? (typeof document !== 'undefined' ? document : null);
  const controller = new AbortController();
  const { signal } = controller;
  let disposed = false;

  const readHidden = () => {
    if (!doc) return false;
    return doc.hidden === true || doc.visibilityState === 'hidden';
  };
  let hidden = readHidden();

  const listen = (target, type, handler) => {
    if (!target || typeof target.addEventListener !== 'function') return;
    if (options.scope && typeof options.scope.addEventListener === 'function') {
      options.scope.addEventListener(target, type, handler);
    } else {
      target.addEventListener(type, handler, { signal });
    }
  };

  const handleVisibility = () => {
    if (disposed) return;
    const nextHidden = readHidden();
    if (nextHidden === hidden) return;
    hidden = nextHidden;
    if (hidden) options.onHidden?.();
    else options.onVisible?.();
  };

  const handlePageHide = () => {
    if (disposed) return;
    if (!hidden) {
      hidden = true;
      options.onHidden?.();
    }
    options.onPageHide?.();
  };

  const handleResize = () => {
    if (!disposed) options.onResize?.();
  };

  const handleOnline = () => {
    if (!disposed) options.onOnline?.();
  };

  const handleOffline = () => {
    if (!disposed) options.onOffline?.();
  };

  listen(doc, 'visibilitychange', handleVisibility);
  listen(win, 'pagehide', handlePageHide);
  listen(win, 'resize', handleResize);
  listen(win, 'online', handleOnline);
  listen(win, 'offline', handleOffline);

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    controller.abort();
  };

  if (options.scope && typeof options.scope.addCleanup === 'function') {
    options.scope.addCleanup(dispose);
  }

  return Object.freeze({
    isHidden: () => hidden,
    dispose,
  });
}
