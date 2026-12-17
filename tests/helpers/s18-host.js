import { createRop1HostContext } from './rop1-host-test-harness.js';

/**
 * Drop the frame-delivery mirrors the frame-loop lane publishes on
 * `c.runtime`/`c.ports` so the `c.pack1FrameDelivery` API alias is the one
 * live cell later fixture assignments (and the frame loop) observe.
 * @param {any} c
 * @returns {void}
 */
function useApiFrameDelivery(c) {
  for (const holder of [c.runtime, c.ports]) {
    if (holder && Object.prototype.hasOwnProperty.call(holder, 'pack1FrameDelivery')) {
      delete holder.pack1FrameDelivery;
    }
  }
}

/**
 * Production Pack-1 frame pump over a controllable monotonic clock.
 * `poll(raf, wall, samples)` feeds one rAF turn: the monotonic samples become
 * `gameTouchClock()` reads while `paints` records the wall clock each title
 * Render observes.
 * @param {number} [pack]
 * @returns {{ c: any, time: any, paints: number[], poll: (raf: number, wall: number, samples?: number[]) => void }}
 */
export function frameHost(pack = 1) {
  const time = { wall: 100000, raf: 100000, samples: [], reads: [] };
  const paints = [];
  const c = createRop1HostContext({
    GAME_PACK: { id: pack }, screen: 'title', request: 1, lastTick: 100000,
    gameTickMs: 71, TITLE_CADENCE_MS: 50, gameFrame: 0, titleFrame: 0, TITLE_FRAME_COUNT: 41,
    appHidden: false, titleMount: null, rankingOverlay: null, titleMenu: null,
    Date: { now: () => time.wall },
    gameTouchClock() {
      const value = time.samples.length ? time.samples.shift() : time.raf;
      time.reads.push(value);
      return value;
    },
    requestAnimationFrame() {},
    processNativeTitleContinue: () => false, processNativeTitleDismiss() {},
    drawTitle() { paints.push(time.wall); }, resumeTimerAfterAppShow() {},
  });
  // The frame-loop lane captures its delivery on `runtime`/`ports` at install
  // time. These fixtures drive the frame pump directly, so the delivery alias
  // must stay the single live cell (a later `c.pack1FrameDelivery = busy`
  // assignment must be what `frameDeliveryOf(c)` resolves).
  useApiFrameDelivery(c);
  c.pack1FrameDelivery = null;
  c.frameLoop.nativeTimer = { deadline: 100050, period: 71, busy: false, epoch: 0 };
  return { c, time, paints, poll(raf, wall, samples = []) {
    time.raf = raf; time.wall = wall; time.samples = [...samples]; c.frameLoop(raf);
  } };
}
