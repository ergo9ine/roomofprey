// @ts-check
import {
  clearRop2ScenePaintRetry, isRop2RendererImageError, readRop2ScenePaintRetryGate, recordRop2ScenePaintFailure, syncRop2ScenePaintRetry,
} from '../state.js';
import { paintRop2SceneRetryPopup } from './scene-retry.js';
import { rop2MenuOwnsRepaint, rop2SnapshotOrNull } from './shared.js';

/**
 * The one catch/suppression boundary for every serialized repaint: image
 * failures record backoff + notice; other errors propagate unchanged.
 * @param {any} c @param {any} opts @returns {Promise<any>}
 */
export async function runRop2QueuedRepaint(c, opts) {
  const gate = readRop2ScenePaintRetryGate(c);
  if (!rop2MenuOwnsRepaint(c) && gate.wait) {
    paintRop2SceneRetryPopup(c);
    return rop2SnapshotOrNull(c);
  }
  try {
    const result = await c.rop2RepaintNow(opts);
    if (gate.retry && !rop2MenuOwnsRepaint(c) && syncRop2ScenePaintRetry(c) !== null
      && c.rop2?.isScenePaintPending?.() !== true) clearRop2ScenePaintRetry(c);
    return result;
  } catch (error) {
    if (!isRop2RendererImageError(error)) throw error;
    const snap = rop2SnapshotOrNull(c);
    recordRop2ScenePaintFailure(c, snap, error);
    paintRop2SceneRetryPopup(c, { snap });
    return snap;
  }
}

/** @param {any} c @param {any} opts @returns {Promise<any>} */
export function queueRop2Repaint(c, opts) {
  const run = () => runRop2QueuedRepaint(c, opts);
  const next = c.state.frame.repaintChain.then(run, run);
  c.state.frame.repaintChain = next.catch(() => null);
  return next;
}

/**
 * [p2-F5] ALL repaints (tap paths included) ride ONE chain, so a repaint that
 * snapshotted an older wait can never finish after a newer one and stamp the
 * dialogue mirror back to a transient value.
 * @param {any} c
 * @returns {Promise<any>}
 */
export function rop2RepaintAfterTap(c) {
  const rop2 = c.rop2;
  if (((rop2?.session?.pendingMinigame ?? null) != null && rop2?.session?.skipping === true)
    || rop2?.runLandingInFlight === true) {
    const hold = () => rop2.session.snapshot();
    return c.state.frame.repaintChain.then(hold, hold);
  }
  return queueRop2Repaint(c, undefined);
}

/**
 * @param {any} c
 * @returns {Promise<any>}
 */
export function rop2RepaintScheduled(c) {
  const rop2 = c.rop2;
  if (((rop2?.session?.pendingMinigame ?? null) != null && rop2?.session?.skipping === true)
    || rop2?.runLandingInFlight === true) {
    const hold = () => rop2.session.snapshot();
    return c.state.frame.repaintChain.then(hold, hold);
  }
  return queueRop2Repaint(c, { scheduled: true });
}
