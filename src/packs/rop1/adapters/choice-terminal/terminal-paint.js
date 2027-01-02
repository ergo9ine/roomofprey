// @ts-check
/**
 * Pack-1 terminal paint surfaces: game-over/credits surface painters, retry due gate, network surface, and title menu surface.
 */

import { paintGameOverPlan } from '../../presentation/render/native-game-over.js';
import { paintCreditsPlan } from '../../presentation/render/native-credits.js';
import { paintMenuPlan } from '../../presentation/render/native-title-menu.js';
import {
  gameOverPlanToDrawList,
  creditsPlanToDrawList,
  menuPlanToDrawList,
  networkPlanToDrawList,
} from '../../presentation/render/index.js';
import { stageAndCommitTerminalPlan } from '../../presentation/ui/native-terminal-compositor.js';
import { prepareAndPaintNetwork } from '../../presentation/render/native-network-menu.js';
import {
  laneGateCurrent,
  lanePackId,
} from './shared-host.js';
import { rankingArt } from './terminal-state.js';

/**
 * All identity/retained/cadence guards for one GO retry.
 * @param {any} h
 * @param {any} owner
 * @param {number} now
 * @returns {boolean}
 */
export function gameOverRetryDue(h, owner, now) {
  const state = h.c.state;
  if (state.terminal.terminalGo !== owner) return false; // destroyed/replaced: zero effects
  if (state.session.session !== owner.sessionRef) return false;
  if (!laneGateCurrent(h, owner.token) || state.session.request !== owner.token) return false;
  if (!owner.ready || owner.completionArmed) return false;
  if (!owner.retainedPlan || !owner.retainedDisplay) return false; // plan-build fault: stay failed
  let live;
  try { live = state.session.session.snapshot(); } catch { /* expected: a halting VM snapshot keeps the frame failed */ return false; }
  if (live.wait !== 'gameover' || live.pendingRequest?.type !== 'gameover'
    || live.pendingRequest?.id !== owner.kind) return false;
  if ((live.mapId ?? null) !== owner.mapId) return false;
  const cur = owner.controller.state;
  if (owner.retainedPlan.owner !== cur.owner || owner.retainedPlan.revision !== cur.revision) return false;
  if (now - owner.lastTick < state.options.gameTickMs) return false; // bounded cadence, never hot loop
  return true;
}

/**
 * Game-over paint via the Draw-List IR on fb565, legacy painter otherwise.
 * @param {any} facade
 * @param {any} assets
 * @param {any} stagedPlan
 * @param {boolean} nativeAlpha
 * @returns {string}
 */
export function paintGameOverSurface(facade, assets, stagedPlan, nativeAlpha) {
  if (facade?.fb?.kind === 'rop1-fb565' && typeof facade.executeUiDrawList === 'function') {
    facade.executeUiDrawList(gameOverPlanToDrawList(stagedPlan, assets, facade.font));
    return 'painted';
  }
  return paintGameOverPlan(facade, assets, stagedPlan, { nativeAlpha });
}

/**
 * Credits paint via the Draw-List IR on fb565, legacy painter otherwise.
 * @param {any} facade
 * @param {any} assets
 * @param {any} stagedPlan
 * @param {boolean} nativeAlpha
 * @returns {string}
 */
export function paintCreditsSurface(facade, assets, stagedPlan, nativeAlpha) {
  if (facade?.fb?.kind === 'rop1-fb565' && typeof facade.executeUiDrawList === 'function') {
    facade.executeUiDrawList(creditsPlanToDrawList(stagedPlan, facade.font));
    return 'painted';
  }
  return paintCreditsPlan(facade, assets, stagedPlan, { nativeAlpha });
}

/**
 * Title-menu paint via the Draw-List IR on fb565, legacy painter otherwise.
 * @param {any} renderer
 * @param {any} assets
 * @param {any} plan
 * @param {any} [opts]
 * @returns {string}
 */
export function paintTitleMenuSurface(renderer, assets, plan, opts = {}) {
  if (renderer?.fb?.kind === 'rop1-fb565' && typeof renderer.executeUiDrawList === 'function') {
    renderer.executeUiDrawList(menuPlanToDrawList(plan, assets, renderer.font, opts));
    return 'painted';
  }
  return paintMenuPlan(renderer, assets, plan, opts);
}

/**
 * Network paint via a staged Draw-List on fb565, legacy guarded paint
 * otherwise. Mirrors `prepareAndPaintNetwork`: assets resolve first,
 * then the LIVE owner/plan is rechecked before any write. A staged
 * failure is rethrown (with its original error) so
 * `paintRankingOverlay` keeps its exact `laneNotify`/stale handling
 * instead of silently returning `'failed'`.
 * @param {any} h
 * @param {any} overlay
 * @param {any} plan
 * @param {() => boolean} ownerCurrent
 * @returns {Promise<string>}
 */
export async function prepareAndPaintNetworkSurface(h, overlay, plan, ownerCurrent) {
  const renderer = h.c.renderer;
  const pack1 = lanePackId(h) === 1;
  const controller = overlay?.controller;
  const getCurrent = () => (!pack1 || ownerCurrent() ? controller?.state ?? null : null);
  if (!(renderer?.fb?.kind === 'rop1-fb565' && typeof renderer.executeDrawListOn === 'function')) {
    return prepareAndPaintNetwork(renderer, () => rankingArt(h), plan, getCurrent);
  }
  const assets = await rankingArt(h);
  const current = getCurrent();
  if (!plan || typeof plan.owner !== 'object' || !current
    || plan.owner !== current.owner || plan.revision !== current.revision) return 'stale';
  let paintError = null;
  const status = stageAndCommitTerminalPlan(
    renderer,
    assets,
    plan,
    /** @type {(facade: any, a: any, p: any) => any} */ ((facade, a, p) => {
      try {
        return facade.executeUiDrawList(networkPlanToDrawList(p, a, facade.font));
      } catch (error) {
        paintError = error;
        throw error;
      }
    }),
    () => ownerCurrent(),
  );
  if (status === 'failed') throw paintError ?? new Error('native-network-render: terminal paint failed');
  return status;
}
