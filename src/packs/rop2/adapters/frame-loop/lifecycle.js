// @ts-check
import { shouldSkipVisibleBlurForFocusLoss } from '../../../../runtime/shell.js';
import { rop2OnAppHide } from './hide.js';
import { rop2OnAppShow, rop2VisibilityRoute } from './show-lifecycle.js';

/**
 * Bind the pack-2 lifecycle set on `document`/`window`, plus the inspect-only
 * `#rop2-start` new-game button. All listeners ride `c.sessionSignal`.
 * @param {any} c
 * @returns {any[]} the bound [event, handler] pairs
 */
export function bindRop2DocumentLifecycle(c) {
  if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') return [];
  const lifecycle = [
    ['visibilitychange', () => rop2VisibilityRoute(c)],
    ['pagehide', () => rop2OnAppHide(c)],
    ['pageshow', () => rop2OnAppShow(c)],
  ];
  for (const [evt, fn] of lifecycle) {
    try { document.addEventListener(/** @type {any} */ (evt), /** @type {any} */ (fn), { signal: c.sessionSignal }); } catch { /* expected: non-DOM harness */ }
  }
  return lifecycle;
}

/**
 * @param {any} c
 * @returns {void}
 */
export function bindRop2WindowLifecycle(c) {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  try {
    window.addEventListener('blur', () => {
      if (shouldSkipVisibleBlurForFocusLoss(2, typeof document !== 'undefined' ? document : null)) return;
      rop2OnAppHide(c);
    }, { signal: c.sessionSignal });
    window.addEventListener('focus', () => rop2OnAppShow(c), { signal: c.sessionSignal });
    window.addEventListener('pagehide', () => rop2OnAppHide(c), { signal: c.sessionSignal });
    window.addEventListener('pageshow', () => rop2OnAppShow(c), { signal: c.sessionSignal });
  } catch { /* expected: non-DOM harness */ }
}

/**
 * @param {any} c
 * @returns {void}
 */
export function bindRop2StartButton(c) {
  if (!c.INSPECT) return;
  const begin = typeof c.mkButton === 'function'
    ? c.mkButton('rop2-start', 'newgame', '새 게임')
    : null;
  if (!begin || typeof begin.addEventListener !== 'function') return;
  begin.addEventListener('click', () => {
    if (begin.dataset.started) return;
    begin.dataset.started = '1';
    void c.startRop2Run('new');
  }, { signal: c.sessionSignal });
}

/**
 * Bind every lifecycle listener once per boot.
 * @param {any} c
 * @returns {any[]}
 */
export function installRop2LifecycleListeners(c) {
  const lifecycle = bindRop2DocumentLifecycle(c);
  c.rop2Lifecycle = lifecycle;
  bindRop2WindowLifecycle(c);
  bindRop2StartButton(c);
  return lifecycle;
}
