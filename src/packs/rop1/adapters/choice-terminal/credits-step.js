// @ts-check
/**
 * Pack-1 credits stepping: retry, per-tick advance/paint, and completion drain.
 */

import { creditsPlan } from '../../presentation/render/native-credits.js';
import { stageAndCommitTerminalPlan } from '../../presentation/ui/native-terminal-compositor.js';
import { createTerminalReceipt } from '../../presentation/ui/native-terminal-controller.js';
import { getLinkedText } from '../../../../resources/linked-text.js';
import {
  laneSession,
  lanePackId,
  laneGateCurrent,
  laneNotify,
  laneBuildInspector,
  lanePaintBusy,
  nextTickAnchor,
} from './shared-host.js';
import { pushTerminalReceipt } from './terminal-state.js';
import { paintCreditsSurface } from './terminal-paint.js';
import { advanceTerminalGameFrame } from './gameover-step.js';

/**
 * Retry the SAME retained credits frame under the SAME live owner.
 * No controller.step, no receipt, no typed callback, no frame skip.
 * @param {any} h
 * @param {number} now
 * @param {any} owner
 */
export function retryCreditsOwner(h, now, owner) {
  const state = h.c.state;
  if (state.terminal.terminalCredits !== owner) return true;
  if (state.session.session !== owner.sessionRef) return true;
  if (!laneGateCurrent(h, owner.token) || state.session.request !== owner.token) return true;
  if (!owner.ready || owner.completionArmed) return true;
  if (!owner.retainedPlan || !owner.retainedState) return true;
  let live;
  try { live = state.session.session.snapshot(); } catch { /* expected: a halting VM snapshot keeps the frame failed */ return true; }
  if (live.wait !== 'credits' || live.pendingRequest?.type !== 'credits') return true;
  if ((live.mapId ?? null) !== owner.mapId) return true;
  const cur = owner.controller.state;
  if (owner.retainedPlan.owner !== cur.owner || owner.retainedPlan.revision !== cur.revision) return true;
  if (now - owner.lastTick < state.options.gameTickMs) return true;
  owner.lastTick = now;
  const plan = owner.retainedPlan;
  const retained = owner.retainedState;
  const status = stageAndCommitTerminalPlan(
    h.c.renderer,
    {},
    plan,
    /** @type {(facade: any, assets: any, stagedPlan: any) => any} */ ((facade, assets, stagedPlan) => paintCreditsSurface(facade, assets, stagedPlan, lanePackId(h) === 1)),
    () => {
      if (h.c.state.terminal.terminalCredits !== owner) return false;
      if (laneSession(h) !== owner.sessionRef || !laneGateCurrent(h, owner.token) || state.session.request !== owner.token) return false;
      const latest = owner.controller.state;
      if (plan.owner !== latest.owner || plan.revision !== latest.revision) return false;
      return true;
    },
  );
  if (status === 'stale') return true;
  if (status !== 'painted') return true; // silent; first notify already emitted
  owner.paintSerial += 1;
  owner.hasPainted = true;
  try {
    const snap = state.session.session.snapshot();
    pushTerminalReceipt(h, createTerminalReceipt({
      family: 'credits', kind: null, nativeState: null,
      revision: retained.state.revision, generation: retained.state.generation,
      sessionToken: owner.sessionToken, request: owner.token,
      occurrence: owner.occurrenceBound, paintSerial: owner.paintSerial,
      mapId: snap.mapId ?? null, wait: 'credits',
      pending: snap.pendingRequest ? { ...snap.pendingRequest } : { type: 'credits', gameOverId: 2 },
    }));
  } catch { /* expected: terminal receipt is best-effort evidence */ }
  if (retained.pendingComplete === true) {
    try {
      owner.controller.confirmCreditsPainted(retained.state);
    } catch { /* expected: the credits guard rejects stale receipts */ }
  }
  owner.retainedPlan = null;
  owner.retainedState = null;
  owner.failed = false;
  laneBuildInspector(h);
  return true;
}

/**
 * Step the credits owner once per due game frame; staged commit, painted confirm.
 * @param {any} h
 * @param {number} now
 * @param {boolean} [sharedFrame]
 * @returns {void}
 */
export function stepCreditsOwner(h, now, sharedFrame = false) {
  const state = h.c.state;
  const owner = state.terminal.terminalCredits;
  if (!owner || !owner.ready || owner.completionArmed) return;
  if (owner.failed) {
    retryCreditsOwner(h, now, owner);
    return;
  }
  if (owner.sessionRef !== state.session.session) return;
  if (!sharedFrame && now - owner.lastTick < state.options.gameTickMs) return;
  owner.lastTick = nextTickAnchor(owner.lastTick, now, state.options.gameTickMs);
  // Credits_Render has the same outer MainFrame_Process as GameOver.
  // A retained paint retry above is not a second Process.
  advanceTerminalGameFrame(h);
  let result;
  try {
    result = owner.controller.step(`tick-${String(state.options.gameTickMs)}ms`);
  } catch (error) {
    laneNotify(h, `엔딩 크레딧 오류: ${/** @type {any} */ (error).message}`);
    return;
  }
  if (!result || result.drew !== true) return;
  const nextState = result.next ?? owner.controller.state;
  let plan;
  try {
    const linked = state.assets.linkedText;
    plan = creditsPlan(nextState, {
      roll: getLinkedText(linked, 'credits', 0),
      end: getLinkedText(linked, 'credits', 1),
    });
  } catch (error) {
    owner.failed = true;
    owner.retainedPlan = null;
    owner.retainedState = null;
    laneNotify(h, `엔딩 크레딧 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
    return;
  }
  const status = stageAndCommitTerminalPlan(
    h.c.renderer,
    {},
    plan,
    /** @type {(facade: any, assets: any, stagedPlan: any) => any} */ ((facade, assets, stagedPlan) => paintCreditsSurface(facade, assets, stagedPlan, lanePackId(h) === 1)),
    () => {
      if (h.c.state.terminal.terminalCredits !== owner) return false;
      if (laneSession(h) !== owner.sessionRef || !laneGateCurrent(h, owner.token)) return false;
      const cur = owner.controller.state;
      if (plan.owner !== cur.owner || plan.revision !== cur.revision) return false;
      return true;
    },
  );
  if (status === 'stale') return;
  if (status !== 'painted') {
    owner.failed = true;
    owner.retainedPlan = plan;
    owner.retainedState = { state: nextState, pendingComplete: result.pendingComplete === true };
    laneNotify(h, '엔딩 크레딧 자료가 부족합니다: terminal paint failed');
    return;
  }
  owner.paintSerial += 1;
  owner.hasPainted = true;
  try {
    const snap = state.session.session.snapshot();
    pushTerminalReceipt(h, createTerminalReceipt({
      family: 'credits', kind: null, nativeState: null,
      revision: nextState.revision, generation: nextState.generation,
      sessionToken: owner.sessionToken, request: owner.token,
      occurrence: owner.occurrenceBound, paintSerial: owner.paintSerial,
      mapId: snap.mapId ?? null, wait: 'credits',
      pending: snap.pendingRequest ? { ...snap.pendingRequest } : { type: 'credits', gameOverId: 2 },
    }));
  } catch { /* expected: terminal receipt is best-effort evidence */ }
  if (result.pendingComplete === true) {
    // Native paints the counter10 fade BEFORE release: confirm only
    // after this successful staged commit, exactly once.
    try {
      owner.controller.confirmCreditsPainted(nextState);
    } catch { /* expected: the credits guard rejects stale receipts */ }
  }
  laneBuildInspector(h);
}

/**
 * Deferred credits completion: same busy-ownership boundary as GO. The
 * onComplete arms; this drain calls the existing menuFromGame once after
 * release with the owner still held, then retires it. Exactly once.
 * @param {any} h
 * @returns {boolean}
 */
export function drainCreditsCompletion(h) {
  const state = h.c.state;
  const owner = state.terminal.terminalCredits;
  if (!owner || !owner.completionArmed || owner.failed) return false;
  const armed = owner.completionArmed;
  if (lanePaintBusy(h)) return false;
  if (state.terminal.terminalCredits !== owner || state.session.session !== armed.sessionRef) return false;
  if (!laneGateCurrent(h, armed.token) || state.session.request !== armed.token) return false;
  if (owner.occurrenceBound !== armed.occurrence) return false;
  if (!owner.hasPainted || owner.paintSerial < 1) return false;
  let live;
  try { live = state.session.session.snapshot(); } catch { /* expected: a halting VM snapshot cannot complete */ return false; }
  if (live.wait !== 'credits') return false;
  owner.completionArmed = null;
  state.terminal.terminalInternalCompleting = true;
  try {
    const done = owner;
    state.terminal.terminalCredits = null;
    try { done.controller.destroy(); } catch { /* expected: terminal teardown is best-effort */ }
    if (state.session.session.gamePack?.id === 1) {
      // StepRelease installs loader5. MenuFrame owns the next Process.
      state.session.session.resolveCredits();
      h.c.api?.afterCoreResume?.();
    } else {
      h.c.api?.menuFromGame?.();
    }
  } finally {
    state.terminal.terminalInternalCompleting = false;
  }
  return true;
}
