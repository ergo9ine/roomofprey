// @ts-check
/**
 * Pack-1 game-over stepping: retry, per-tick commit, phase advance, completion arm/drain, and frame counters.
 */

import { gameOverPlan } from '../../presentation/render/native-game-over.js';
import { stageAndCommitTerminalPlan } from '../../presentation/ui/native-terminal-compositor.js';
import { createTerminalReceipt } from '../../presentation/ui/native-terminal-controller.js';
import {
  rop1FirePatch,
  rop1PatchEnabled,
} from '../state.js';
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
import {
  gameOverRetryDue,
  paintGameOverSurface,
} from './terminal-paint.js';

/**
 * Retry the SAME retained GO frame under the SAME live owner.
 * No controller.step, no receipt, no typed callback, no frame skip.
 * Returns true when the failed branch was handled (caller returns).
 * @param {any} h
 * @param {number} now
 * @param {any} owner
 */
export function retryGameOverOwner(h, now, owner) {
  const state = h.c.state;
  if (!gameOverRetryDue(h, owner, now)) return true;
  owner.lastTick = now;
  const plan = owner.retainedPlan;
  const retained = owner.retainedDisplay;
  const status = stageAndCommitTerminalPlan(
    h.c.renderer,
    owner.assets,
    plan,
    /** @type {(facade: any, assets: any, stagedPlan: any) => any} */ ((facade, assets, stagedPlan) => paintGameOverSurface(facade, assets, stagedPlan, lanePackId(h) === 1)),
    () => {
      if (h.c.state.terminal.terminalGo !== owner) return false;
      if (laneSession(h) !== owner.sessionRef || !laneGateCurrent(h, owner.token) || state.session.request !== owner.token) return false;
      const latest = owner.controller.state;
      if (plan.owner !== latest.owner || plan.revision !== latest.revision) return false;
      return true;
    },
  );
  if (status === 'stale') return true; // superseded: keep retained, zero writes
  if (status !== 'painted') return true; // still failing: keep failed, silent (no notify storm)
  owner.paintSerial += 1;
  owner.hasPainted = true;
  try {
    const snap = state.session.session.snapshot();
    pushTerminalReceipt(h, createTerminalReceipt({
      family: 'gameover', kind: owner.kind, nativeState: retained.display.nativeState,
      revision: retained.display.revision, generation: retained.display.generation,
      sessionToken: owner.sessionToken, request: owner.token,
      occurrence: owner.occurrenceBound, paintSerial: owner.paintSerial,
      mapId: snap.mapId ?? null, wait: 'gameover',
      pending: snap.pendingRequest ? { ...snap.pendingRequest } : { type: 'gameover', id: owner.kind },
    }));
  } catch { /* expected: terminal receipt is best-effort evidence */ }
  if (retained.completed === true && !owner.completionArmed) {
    owner.completionArmed = {
      kind: owner.kind, sessionRef: owner.sessionRef,
      token: owner.token, occurrence: owner.occurrenceBound,
    };
  }
  owner.retainedPlan = null;
  owner.retainedDisplay = null;
  owner.failed = false;
  laneBuildInspector(h);
  return true;
}

/**
 * Advance the shared native frame counter; the separate flashlight phase is
 * the Approved ROP1-B234 correction and is skipped in strict-original.
 * @param {any} h
 */
export function advanceTerminalGameFrame(h) {
  if (laneSession(h)?.gamePack?.id !== 1) return;
  const screen = h.c.state.screen;
  const wrapped = screen.gameFrame > 1000;
  screen.gameFrame = wrapped ? 0 : screen.gameFrame + 1;
  if (!rop1PatchEnabled(h.c, 'ROP1-B234')) return;
  screen.flashlightPhase = ((typeof screen.flashlightPhase === 'number' ? screen.flashlightPhase : 0) + 1) & 3; // Approved ROP1-B234 (S18-V03): advance with the counter.
  if (wrapped) {
    rop1FirePatch(h.c, 'ROP1-B234', 'terminal.advanceGameFrame.wrap', {
      gameFrame: screen.gameFrame,
      flashlightPhase: screen.flashlightPhase,
    }, true);
  }
}

/**
 * Mirror the sky sprite counter into the title blink tick (ROP1-B242).
 * @param {any} h
 * @param {any} owner
 */
function syncHappyEndTitleFrame(h, owner) {
  if (lanePackId(h) !== 1 || owner.kind !== 2) return;
  const screen = h.c.state.screen;
  const nextFrame = owner.controller.state.skyFrameREM2;
  screen.titleFrame = nextFrame;
  if (!rop1PatchEnabled(h.c, 'ROP1-B242')) return;
  // Approved ROP1-B242 (S07-01): the prompt tick follows the shared title/sky counter when it is restored mid-cycle.
  if (screen.titleBlinkTick !== nextFrame) {
    rop1FirePatch(h.c, 'ROP1-B242', 'terminal.stepGameOverOwner.blinkTick', { titleBlinkTick: nextFrame }, true);
  }
  screen.titleBlinkTick = nextFrame;
}

/** @param {any} owner */
function armGameOverCompletion(owner) {
  if (owner.completionArmed) return;
  owner.completionArmed = {
    kind: owner.kind, sessionRef: owner.sessionRef,
    token: owner.token, occurrence: owner.occurrenceBound,
  };
}

/**
 * @param {any} h
 * @param {any} owner
 * @param {number} now
 * @param {boolean} sharedFrame
 * @returns {boolean}
 */
function gameOverStepDue(h, owner, now, sharedFrame) {
  const state = h.c.state;
  if (owner.sessionRef !== state.session.session) return false;
  if (sharedFrame) return true;
  return now - owner.lastTick >= state.options.gameTickMs;
}

/**
 * Commit one drawn GO frame and its receipt.
 * @param {any} h
 * @param {any} owner
 * @param {any} result
 */
function commitGameOverStep(h, owner, result) {
  const state = h.c.state;
  let plan;
  try {
    plan = gameOverPlan(result.display, {
      rec0: state.assets.sprites?.get('s/REC0') ?? undefined,
      rec1: state.assets.sprites?.get('s/REC1') ?? undefined,
    });
  } catch (error) {
    owner.failed = true; // bounded freeze: never skip to later frames
    owner.retainedPlan = null;
    owner.retainedDisplay = null;
    laneNotify(h, `게임 오버 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
    return;
  }
  const status = stageAndCommitTerminalPlan(
    h.c.renderer,
    owner.assets,
    plan,
    /** @type {(facade: any, assets: any, stagedPlan: any) => any} */ ((facade, assets, stagedPlan) => paintGameOverSurface(facade, assets, stagedPlan, lanePackId(h) === 1)),
    () => {
      if (h.c.state.terminal.terminalGo !== owner) return false;
      if (laneSession(h) !== owner.sessionRef || !laneGateCurrent(h, owner.token)) return false;
      const cur = owner.controller.state;
      if (plan.owner !== cur.owner || plan.revision !== cur.revision) return false;
      return true;
    },
  );
  if (status === 'stale') return; // superseded: commit nothing, advance nothing
  if (status !== 'painted') {
    owner.failed = true; // late throw: visible frame untouched, retain SAME frame
    owner.retainedPlan = plan;
    owner.retainedDisplay = { display: result.display, completed: result.completed === true };
    laneNotify(h, '게임 오버 자료가 부족합니다: terminal paint failed');
    return;
  }
  owner.paintSerial += 1;
  owner.hasPainted = true;
  try {
    const snap = state.session.session.snapshot();
    pushTerminalReceipt(h, createTerminalReceipt({
      family: 'gameover', kind: owner.kind, nativeState: result.display.nativeState,
      revision: result.display.revision, generation: result.display.generation,
      sessionToken: owner.sessionToken, request: owner.token,
      occurrence: owner.occurrenceBound, paintSerial: owner.paintSerial,
      mapId: snap.mapId ?? null, wait: 'gameover',
      pending: snap.pendingRequest ? { ...snap.pendingRequest } : { type: 'gameover', id: owner.kind },
    }));
  } catch { /* expected: terminal receipt is best-effort evidence */ }
  if (result.completed === true) armGameOverCompletion(owner);
  laneBuildInspector(h);
}

/**
 * Step the GO owner once per due game frame; stages offscreen, commits once.
 * @param {any} h
 * @param {number} now
 * @param {boolean} [sharedFrame]
 * @returns {void}
 */
export function stepGameOverOwner(h, now, sharedFrame = false) {
  const state = h.c.state;
  const owner = state.terminal.terminalGo;
  if (!owner || !owner.ready || owner.completionArmed) return;
  if (owner.failed) {
    retryGameOverOwner(h, now, owner);
    return;
  }
  if (!gameOverStepDue(h, owner, now, sharedFrame)) return;
  owner.lastTick = nextTickAnchor(owner.lastTick, now, state.options.gameTickMs);
  // MainFrame_Process precedes every native terminal Render, including
  // its no-draw loader handoff. Retrying a failed paint is not a new tick.
  advanceTerminalGameFrame(h);
  let result;
  try {
    result = owner.controller.step(`tick-${String(state.options.gameTickMs)}ms`);
  } catch (error) {
    laneNotify(h, `게임 오버 연출 오류: ${/** @type {any} */ (error).message}`);
    return;
  }
  if (!result) return;
  syncHappyEndTitleFrame(h, owner);
  // Native no-draw completion transition: arm only when a successful last
  // frame was already committed; the drain resolves after paint release.
  if (result.drew !== true || !result.display) {
    if (result.completed === true && owner.hasPainted) armGameOverCompletion(owner);
    return; // transition ticks draw nothing and mint no receipts
  }
  commitGameOverStep(h, owner, result);
}

/**
 * @param {any} h
 * @returns {{ owner: any, armed: any } | null}
 */
function gameOverCompletionArmed(h) {
  const state = h.c.state;
  const owner = state.terminal.terminalGo;
  if (!owner || !owner.completionArmed || owner.failed) return null;
  const armed = owner.completionArmed;
  if (lanePaintBusy(h)) return null; // only after the boundary released
  if (state.terminal.terminalGo !== owner || state.session.session !== armed.sessionRef) return null;
  if (!laneGateCurrent(h, armed.token) || state.session.request !== armed.token) return null;
  if (owner.occurrenceBound !== armed.occurrence) return null;
  if (!owner.hasPainted || owner.paintSerial < 1) return null;
  let live;
  try { live = state.session.session.snapshot(); } catch { /* expected: a halting VM snapshot cannot complete */ return null; }
  if (live.wait !== 'gameover' || live.pendingRequest?.type !== 'gameover' || live.pendingRequest?.id !== armed.kind) return null;
  return { owner, armed };
}

/**
 * Deferred typed GO completion: runs AFTER the paint boundary released,
 * bound to session/request/kind/occurrence plus a successful native last
 * frame. Holds the owner until commit; exactly once; uses the existing
 * typed resolver + afterCoreResume/effects. No generic queued-action
 * drain and no paintOwner bypass.
 * @param {any} h
 * @returns {boolean}
 */
export function drainGameOverCompletion(h) {
  const state = h.c.state;
  const current = gameOverCompletionArmed(h);
  if (!current) return false;
  const { owner, armed } = current;
  const kind = armed.kind;
  owner.completionArmed = null; // single-shot before resolver side effects
  state.terminal.terminalInternalCompleting = true;
  try {
    h.c.api?.confirmGameOver?.(); // typed session.resolveGameOver + afterCoreResume
  } finally {
    state.terminal.terminalInternalCompleting = false;
  }
  // Resolver left the terminal wait (or nulled the session): retire owner.
  if (state.terminal.terminalGo === owner) {
    try { owner.controller.destroy(); } catch { /* expected: terminal teardown is best-effort */ }
    state.terminal.terminalGo = null;
  }
  if (kind === 3 && armed.sessionRef.gamePack?.id !== 1) {
    try { h.c.api?.backToTitle?.({ mainMenu: true }); } catch { /* expected: title boundary stays best-effort */ }
  }
  return true;
}
