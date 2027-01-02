// @ts-check
/**
 * Pack-1 terminal state seams: session refs, typed GO/credits pending identity, receipts, ranking/exit layers, and ranking art loading.
 */

import {
  docOf,
  laneClearPanelSig,
  laneChildItems,
} from './shared-host.js';

/* ===== GO / credits / ranking / exit terminal ===== */

/**
 * @param {any} h
 * @param {any} ref
 * @returns {number}
 */
export function terminalNoteSessionRef(h, ref) {
  const state = h.c.state.terminal;
  if (ref !== state.terminalSessionRef) {
    state.terminalSessionRef = ref;
    state.terminalSessionToken += 1;
  }
  return state.terminalSessionToken;
}

/**
 * @param {any} h
 * @param {string} reason
 */
export function destroyTerminalGo(h, reason) {
  void reason;
  const state = h.c.state.terminal;
  if (state.terminalGo) {
    try { state.terminalGo.controller.destroy(); } catch { /* expected: terminal teardown is best-effort */ }
    state.terminalGo = null;
  }
}

/**
 * @param {any} h
 * @param {string} reason
 */
export function destroyTerminalCredits(h, reason) {
  void reason;
  const state = h.c.state.terminal;
  if (state.terminalCredits) {
    try { state.terminalCredits.controller.destroy(); } catch { /* expected: terminal teardown is best-effort */ }
    state.terminalCredits = null;
  }
}

/**
 * @param {any} h
 * @param {string} reason
 */
export function destroyTerminalPresentations(h, reason) {
  destroyTerminalGo(h, reason);
  destroyTerminalCredits(h, reason);
}

/** @param {any} h */
export function terminalOwnsCanvas(h) {
  const state = h.c.state;
  if (state.screen.screen !== 'game' || !state.session.session || state.session.halt) return false;
  const wait = state.session.lastSnap?.wait ?? null;
  if (wait !== 'gameover' && wait !== 'credits') return false;
  if (wait === 'gameover') {
    return state.terminal.terminalGo !== null && state.terminal.terminalGo.sessionRef === state.session.session;
  }
  return state.terminal.terminalCredits !== null
    && state.terminal.terminalCredits.sessionRef === state.session.session;
}

/**
 * Loader10/loader5 typed terminal ingress (credits/menu handoffs).
 * @param {any} session
 * @param {any} lastSnap
 * @returns {boolean}
 */
function typedLoaderTerminalPending(session, lastSnap) {
  if (session.gamePack?.id !== 1 || session.wait !== 'loader') return false;
  const pending = lastSnap.pendingLoader;
  const live = session.pendingLoader;
  const credits = pending?.kind === 10 && live?.kind === 10
    && pending.reason === 'gameover-credits' && live.reason === 'gameover-credits'
    && pending.gameOverId === 2 && live.gameOverId === 2;
  const menu = pending?.kind === 5 && live?.kind === 5
    && pending.reason === live.reason && pending.gameOverId === live.gameOverId
    && ((pending.reason === 'gameover-menu' && pending.gameOverId === 3)
      || (pending.reason === 'credits-menu' && pending.gameOverId === 2));
  return (credits || menu)
    && pending.originMapId === session.mapId && live.originMapId === session.mapId
    && lastSnap.mapId === session.mapId;
}

/**
 * @param {any} lastSnap
 * @returns {boolean}
 */
function typedGameOverPending(lastSnap) {
  const pending = lastSnap.pendingRequest;
  return !!pending && pending.type === 'gameover'
    && Number.isInteger(pending.id) && pending.id >= 0 && pending.id <= 3;
}

/**
 * @param {any} lastSnap
 * @returns {boolean}
 */
function typedCreditsPending(lastSnap) {
  const pending = lastSnap.pendingRequest;
  return !!pending && pending.type === 'credits';
}

/** True while the live snapshot carries an actual typed terminal wait,
 *  even before the presentation owner/preflight is published. Narrow:
 *  only exact typed gameover (kind 0..3), credits or its loader10 counts.
 * @param {any} h
 * @returns {boolean}
 */
export function hasTypedTerminalPending(h) {
  const state = h.c.state;
  const session = state.session.session;
  const lastSnap = state.session.lastSnap;
  if (state.screen.screen !== 'game' || !session || state.session.halt || !lastSnap) return false;
  if (lastSnap.wait === 'loader') return typedLoaderTerminalPending(session, lastSnap);
  if (lastSnap.wait === 'gameover') return typedGameOverPending(lastSnap);
  if (lastSnap.wait === 'credits') return typedCreditsPending(lastSnap);
  return false;
}

/**
 * True while a terminal owns the canvas: session-replacement entries must refuse.
 * @param {any} h
 * @returns {boolean}
 */
export function terminalBlocksSessionReplacement(h) {
  if (terminalOwnsCanvas(h)) return true;
  // Cover the actual typed GO/credits ingress before an owner/preflight
  // exists (first synchronous ensure* call observes no owner yet). The
  // legitimate internal typed completion (terminalInternalCompleting) is
  // never a bypass here: it runs while the wait is still terminal, so
  // replacement stays blocked until the resolver actually leaves the wait.
  return hasTypedTerminalPending(h);
}

/**
 * Readonly current terminal identity for receipt validation, captured
 * atomically with the snapshot and receipts in the inspector. Null when
 * no terminal owns the canvas. `paintSerial` is the current successful
 * paint serial (0 before the new owner's first paint, so older receipts
 * with the same map/kind fail).
 * @param {any} h
 * @returns {any}
 */
export function currentTerminalIdentity(h) {
  const state = h.c.state;
  if (!terminalOwnsCanvas(h)) return null;
  if (state.session.lastSnap?.wait === 'gameover' && state.terminal.terminalGo) {
    const owner = state.terminal.terminalGo;
    const st = owner.controller.state;
    return Object.freeze({
      family: 'gameover',
      kind: owner.kind,
      mapId: owner.mapId,
      wait: 'gameover',
      pending: state.session.lastSnap?.pendingRequest ? { ...state.session.lastSnap.pendingRequest } : null,
      sessionToken: owner.sessionToken,
      request: owner.token,
      occurrence: owner.occurrenceBound,
      revision: st.revision,
      generation: st.generation,
      paintSerial: owner.paintSerial,
    });
  }
  if (state.session.lastSnap?.wait === 'credits' && state.terminal.terminalCredits) {
    const owner = state.terminal.terminalCredits;
    const st = owner.controller.state;
    return Object.freeze({
      family: 'credits',
      kind: null,
      mapId: owner.mapId,
      wait: 'credits',
      pending: state.session.lastSnap?.pendingRequest ? { ...state.session.lastSnap.pendingRequest } : null,
      sessionToken: owner.sessionToken,
      request: owner.token,
      occurrence: owner.occurrenceBound,
      revision: st.revision,
      generation: st.generation,
      paintSerial: owner.paintSerial,
      // Readonly inspector-only diagnostics (phase/y/counter): never a
      // visual proof substitute; the receipt + snapshot stay normative.
      phase: st.phase,
      y: st.y,
      counter: st.counter,
    });
  }
  return null;
}

/** @param {any} h @param {any} receipt */
export function pushTerminalReceipt(h, receipt) {
  const state = h.c.state.terminal;
  state.lastTerminalReceipts = [...state.lastTerminalReceipts.slice(-19), receipt];
}

/** @param {any} c @param {any} frameWrap */
export function ensureRankingLayer(c, frameWrap) {
  const doc = docOf(c);
  if (!doc || !frameWrap) return null;
  let layer = doc.getElementById('native-ranking-layer');
  if (!layer) {
    layer = doc.createElement('div');
    layer.id = 'native-ranking-layer';
    layer.hidden = true;
    frameWrap.append(layer);
  }
  return layer;
}

/** @param {any} c @param {any} frameWrap */
export function ensureExitLayer(c, frameWrap) {
  const doc = docOf(c);
  if (!doc || !frameWrap) return null;
  let layer = doc.getElementById('native-exit-layer');
  if (!layer) {
    layer = doc.createElement('div');
    layer.id = 'native-exit-layer';
    layer.hidden = true;
    frameWrap.append(layer);
  }
  return layer;
}

/**
 * @param {any} h
 * @param {string} reason
 */
export function closeRankingOverlay(h, reason) {
  void reason;
  const state = h.c.state.terminal;
  if (state.rankingOverlay) {
    try { state.rankingOverlay.mount.unmount(); } catch { /* expected: overlay teardown is best-effort */ }
    try {
      const layer = ensureRankingLayer(h.c, h.c.dom?.frameWrap ?? null);
      if (layer) layer.hidden = true;
    } catch { /* expected: overlay teardown is best-effort */ }
    state.rankingOverlay = null;
    laneClearPanelSig(h);
  }
}

/**
 * @param {any} h
 * @param {string} reason
 */
export function closeExitOverlay(h, reason) {
  void reason;
  const state = h.c.state.terminal;
  if (state.exitOverlay) {
    try { state.exitOverlay.mount.unmount(); } catch { /* expected: overlay teardown is best-effort */ }
    try {
      const layer = ensureExitLayer(h.c, h.c.dom?.frameWrap ?? null);
      if (layer) layer.hidden = true;
    } catch { /* expected: overlay teardown is best-effort */ }
    state.exitOverlay = null;
    laneClearPanelSig(h);
  }
}

/**
 * Resolve the exact ranking art banks.
 * @param {any} h
 * @returns {Promise<any>}
 */
export async function rankingArt(h) {
  const renderer = h.c.renderer;
  const sprites = h.c.state.assets.sprites;
  /** @type {(name: string) => Promise<any>} */
  const loadGroup = async (name) => {
    const items = laneChildItems(h, name);
    const out = await h.c.api?.loadMenuImagesBounded?.(items ?? [], /** @type {(item: any) => any} */ ((item) => renderer.loadImage(item.url, item.format)));
    for (const img of out ?? []) {
      if (!img) throw new Error(`native ranking art unavailable: ${name}`);
    }
    return out ?? [];
  };
  const [rcnoImages, rmmt, rmgm] = await Promise.all([
    (async () => {
      // Provenance: s/RCNO holds the sprite PARTS; its images resolve
      // against s/RMNO (19 children; s/RCNO itself carries 0 imageIds).
      // Matches the accepted component probe AND the notebook host.
      const entry = sprites?.get('s/RCNO');
      if (!entry || !entry.parsed) throw new Error('native ranking art unavailable: s/RCNO');
      const items = laneChildItems(h, 's/RMNO');
      const out = await h.c.api?.loadMenuImagesBounded?.(items ?? [], /** @type {(item: any) => any} */ ((item) => renderer.loadImage(item.url, item.format)));
      for (const img of out ?? []) {
        if (!img) throw new Error('native ranking art unavailable: s/RMNO');
      }
      return out ?? [];
    })(),
    loadGroup('p/RMMT'),
    loadGroup('p/RMGM'),
  ]);
  return { rcnoImages, rcno: rcnoImages, rmmt, rmgm };
}
