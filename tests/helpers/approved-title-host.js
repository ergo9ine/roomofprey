import vm from 'node:vm';
import { frameHost } from './s18-host.js';
import { hostFunctions } from './s07-host.js';

export function titleReturnHost(pack = 1, period = 166) {
  const h = frameHost(pack);
  const noop = () => {};
  Object.assign(h.c, {
    session: { snapshot: () => ({ clearCount: 0, useData: [] }) },
    gate: { issue: () => 2 }, quickSaveGen: 0, quickSaveState: null,
    detachChoiceOwner: noop, halt: null, lastSnap: null, hideFrameError: noop,
    paintOwner: { reset: noop }, pendingActions: [], menuRepaintWanted: null,
    portraits: { reset: noop }, placedSprites: { reset: noop },
    lastPlacedMapId: null, lastDialogueKey: null, revealShown: 0, paused: false,
    stopTimer: noop, destroyMinigame: noop, closeNativeMenuSilent: noop,
    armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false,
    minimapController: { forceClose: noop }, lastPanelSig: null,
    titleBtn: {}, startBtn: {}, nextBtn: {}, pauseBtn: {}, liveEl: {},
    notify: noop, ensureTrack: noop, syncChrome: noop, buildTitleMenu: noop,
    titleMenu: null, INSPECT: false, retainedLiveRoute: 0, retainedNativeUseData: [],
  });
  h.c.frameLoop.nativeTimer.period = period;
  vm.runInContext(hostFunctions(['backToTitle']), h.c);
  return h;
}
