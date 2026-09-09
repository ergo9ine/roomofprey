import { hostContext } from './s07-host.js';

export function frameHost(pack = 1) {
  const time = { wall: 100000, raf: 100000, samples: [], reads: [] };
  const paints = [];
  const c = hostContext(['frameLoop', 'nextTickAnchor', 'onAppVisible'], {
    GAME_PACK: { id: pack }, screen: 'title', request: 1, lastTick: 100000,
    gameTickMs: 71, TITLE_CADENCE_MS: 50, gameFrame: 0, titleFrame: 0, TITLE_FRAME_COUNT: 41,
    appHidden: false, titleMount: null, rankingOverlay: null, titleMenu: null,
    Date: { now: () => time.wall },
    gameTouchClock() { const v = time.samples.length ? time.samples.shift() : time.raf; time.reads.push(v); return v; },
    requestAnimationFrame() {},
    processNativeTitleContinue: () => false, processNativeTitleDismiss() {},
    drawTitle() { paints.push(time.wall); }, resumeTimerAfterAppShow() {},
  });
  c.frameLoop.nativeTimer = { deadline: 100050, period: 71, busy: false, epoch: 0 };
  return { c, time, paints, poll(raf, wall, samples = []) {
    time.raf = raf; time.wall = wall; time.samples = [...samples]; c.frameLoop(raf);
  } };
}
