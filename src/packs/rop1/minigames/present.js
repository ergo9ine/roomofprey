// @ts-check
/**
 * Bounded host presentation (pure over passed DOM nodes, no app here).
 *
 * Every active minigame owns the primary in-frame surface while mounted:
 * its panel section moves into `.frame-wrap` and the frozen room canvas
 * hides; the original canvas element is never removed (renderer ownership
 * untouched) and everything is restored exactly once on
 * exit/destroy. `presentMini(env)` works for every pack id (ID0 and
 * IDs1..5 alike); `presentId0Mini` stays as the ID0 alias used by older
 * callers. Both are idempotent and safe to call with partial nodes
 * (no-op, never throw on missing).
 */

/** @param {any} env */
export function presentMini(env) {
  return presentId0Mini(env);
}

/** @param {any} env @param {any} token */
export function restoreMini(env, token) {
  return restoreId0Mini(env, token);
}

/** @param {any} env */
export function presentId0Mini(env) {
  const nodes = envNodes(env);
  if (!nodes) return null;
  const { frameWrap, gameCanvas, panels, miniPanel } = nodes;
  if (miniPanel.parentNode === frameWrap) return null; // already presented
  const token = {
    parent: miniPanel.parentNode,
    next: miniPanel.nextSibling,
    gameWasHidden: gameCanvas.hidden === true,
    panelStyle: snapshotPanelStyle(miniPanel),
  };
  try {
    if (typeof frameWrap.insertBefore === 'function') {
      frameWrap.insertBefore(miniPanel, frameWrap.firstChild ?? null);
    } else {
      frameWrap.append(miniPanel);
    }
    gameCanvas.hidden = true;
    // The minigame panel must fill the 240:400 frame box (native
    // MiniGame_Render owns the whole logical frame): absolute fill so
    // nothing spills below the frame on phones. Restored on exit.
    fillFrame(miniPanel);
  } catch {
    return null;
  }
  // If the panel had no recorded home (detached), restore keeps it where
  // the host panels list expects it only when a parent was recorded.
  if (!token.parent) token.parent = panels;
  return token;
}

/** @param {any} env @param {any} token */
export function restoreId0Mini(env, token) {
  const nodes = envNodes(env);
  if (!nodes || !token || typeof token !== 'object') return false;
  const { gameCanvas, panels, miniPanel } = nodes;
  try {
    restorePanelStyle(miniPanel, token.panelStyle);
    const parent = token.parent ?? panels;
    if (parent && miniPanel.parentNode !== parent) {
      if (token.next && token.next.parentNode === parent
        && typeof parent.insertBefore === 'function') {
        parent.insertBefore(miniPanel, token.next);
      } else if (typeof parent.append === 'function') {
        parent.append(miniPanel);
      }
    } else if (!miniPanel.parentNode && typeof parent?.append === 'function') {
      parent.append(miniPanel);
    }
    if (token.gameWasHidden !== true) gameCanvas.hidden = false;
  } catch {
    return false;
  }
  return true;
}

/** @param {any} env */
function envNodes(env) {
  if (!env || typeof env !== 'object') return null;
  const { frameWrap, gameCanvas, panels, miniPanel } = env;
  if (!frameWrap || !gameCanvas || !panels || !miniPanel) return null;
  return { frameWrap, gameCanvas, panels, miniPanel };
}

/**
 * Absolute-fill the 240:400 frame box (native surface owns the whole
 * logical frame). Host DOM doubles without a style bag (unit tests)
 * still get plain marker fields; real panels get the fill rules and
 * have them restored exactly once by restorePanelStyle.
 */
/** @param {any} miniPanel */
function fillFrame(miniPanel) {
  const style = miniPanel.style;
  if (!style || typeof style !== 'object') {
    miniPanel.__mgFilled = true;
    return;
  }
  for (const [k, v] of [
    ['position', 'absolute'],
    ['inset', '0'],
    ['width', '100%'],
    ['height', '100%'],
    ['margin', '0'],
    ['padding', '0'],
    ['border', 'none'],
    ['background', 'transparent'],
    ['overflow', 'hidden'],
  ]) {
    try {
      style[k] = v;
    } catch { /* expected: style assignment is best-effort */ }
  }
}

/** @param {any} miniPanel */
function snapshotPanelStyle(miniPanel) {
  const style = miniPanel.style;
  if (!style || typeof style !== 'object') {
    return { filled: Boolean(miniPanel.__mgFilled) };
  }
  /** @type {any} */
  const snap = {};
  for (const k of ['position', 'inset', 'width', 'height', 'margin', 'padding', 'border', 'background', 'overflow']) {
    try {
      snap[k] = style[k];
    } catch { snap[k] = undefined; }
  }
  return snap;
}

/** @param {any} miniPanel @param {any} snap */
function restorePanelStyle(miniPanel, snap) {
  if (!snap || typeof snap !== 'object') return;
  if ('filled' in snap && (!miniPanel.style || typeof miniPanel.style !== 'object')) {
    if (snap.filled !== true) return;
    try {
      delete miniPanel.__mgFilled;
    } catch {
      try { miniPanel.__mgFilled = false; } catch { /* expected: restore is best-effort */ }
    }
    return;
  }
  const style = miniPanel.style;
  if (!style || typeof style !== 'object') return;
  for (const k of ['position', 'inset', 'width', 'height', 'margin', 'padding', 'border', 'background', 'overflow']) {
    try {
      style[k] = snap[k];
    } catch { /* expected: restore is best-effort */ }
  }
}
