// @ts-check
/**
 * Pack-1 (`검은방`) frame-loop lane — terminal/quicksave/minimap/menu/modal frames and the room tick.
 *
 * Extracted from `../frame-loop.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import {
  MENU_CADENCE_MS,
  NATIVE_TITLE_FRAME_LOAD_OWNER,
  INSPECT,
  hostState,
  laneApi,
  callLane,
  screenBucket,
  sessionBucket,
  timersBucket,
  terminalBucket,
  packIdOf,
  sessionOf,
  requestOf,
  pausedOf,
  haltOf,
  gameTickMsOf,
  paintOwnerOf,
  nativeMenuIsOpen,
  minimapOf,
  minimapIsOpen,
  paintBusy,
  frameLoopOf,
  nextTickAnchor,
} from './shared.js';
import { advanceMainFrame } from './input-gates.js';
import { admitFrame } from './timer-poll.js';
import { reportLaneError } from './frame-dispatch.js';
import { gameStepFor } from './game-step-run.js';

/**
 * @param {any} c
 * @param {any} snap
 * @returns {{ creditsLoader: boolean, gameoverMenuLoader: boolean }}
 */
export function terminalLoaderFlags(c, snap) {
  const session = sessionOf(c);
  const pack1 = session?.gamePack?.id === 1;
  const creditsLoader = pack1 && snap?.wait === 'loader'
    && snap.pendingLoader?.kind === 10 && snap.pendingLoader.reason === 'gameover-credits';
  const gameoverMenuLoader = pack1 && snap?.wait === 'loader'
    && snap.pendingLoader?.kind === 5
    && ((snap.pendingLoader.reason === 'gameover-menu' && snap.pendingLoader.gameOverId === 3)
      || (snap.pendingLoader.reason === 'credits-menu' && snap.pendingLoader.gameOverId === 2));
  return { creditsLoader, gameoverMenuLoader };
}

/**
 * Final GO3/credits Render only reserves loader5. Preserve that surface and
 * MainFrame until this next due Process, then paint MenuFrame once.
 * @param {any} c
 * @param {any} f
 * @param {any} liveSession
 * @returns {void}
 */
export function gameoverMenuLoaderFrame(c, f, liveSession) {
  const timers = timersBucket(c);
  if (pausedOf(c) || (f.timer ? !admitFrame(c, f, timers.lastTick, f.timer.period)
    : f.now - timers.lastTick < gameTickMsOf(c))) return;
  const liveToken = requestOf(c);
  try {
    timers.lastTick = f.timer ? f.now : nextTickAnchor(timers.lastTick, f.now, gameTickMsOf(c));
    advanceMainFrame(c, 'frame-loop:gameover-menu'); // Approved ROP1-B234 (S18-V03): advance with the counter.
    liveSession.tick();
    callLane(c, 'consumeEntryEffects', liveToken);
    if (sessionOf(c) !== liveSession || c?.gate?.isCurrent?.(liveToken) !== true
      || requestOf(c) !== liveToken) return;
    callLane(c, 'backToTitle', { mainMenu: true, scheduledLoader: true });
    const titleLoad = laneApi(c, 'awaitNativeFrameLoad')
      ? callLane(c, 'awaitNativeFrameLoad', NATIVE_TITLE_FRAME_LOAD_OWNER, requestOf(c)) : null;
    const paintTitle = () => callLane(c, 'paintTitleMenuOverlay', requestOf(c));
    const painting = titleLoad ? titleLoad.then(paintTitle) : paintTitle();
    f.paintWork = Promise.resolve(painting).catch((error) => reportLaneError(c, error, requestOf(c)));
  } catch (error) {
    callLane(c, 'pauseWithBoundary', error, liveToken);
  }
}

/**
 * The final GO Render only reserves loader10. Consume it once at the next due
 * Process, then give that same frame to Credits_Render.
 * @param {any} c
 * @param {any} f
 * @param {any} liveSession
 * @returns {void}
 */
export function creditsLoaderFrame(c, f, liveSession) {
  const timers = timersBucket(c);
  if (f.timer ? !admitFrame(c, f, timers.lastTick, f.timer.period)
    : f.now - timers.lastTick < gameTickMsOf(c)) return;
  const liveToken = requestOf(c);
  try {
    liveSession.tick();
    callLane(c, 'consumeEntryEffects', liveToken);
  } catch (error) {
    callLane(c, 'pauseWithBoundary', error, liveToken);
    return;
  }
  if (sessionOf(c) !== liveSession || c?.gate?.isCurrent?.(liveToken) !== true) return;
}

/**
 * @param {any} c
 * @param {any} token
 * @returns {boolean}
 */
export function paintBegin(c, token) {
  const owner = paintOwnerOf(c);
  if (!owner || typeof owner.begin !== 'function') return true;
  return Boolean(owner.begin(token));
}

/**
 * @param {any} c
 * @param {any} token
 * @returns {void}
 */
export function paintFinish(c, token) {
  const owner = paintOwnerOf(c);
  try {
    owner?.finish?.(token);
  } catch {
    /* expected: a detached paint owner may reject a release */
  }
}

/**
 * @param {any} c
 * @param {any} f
 * @param {any} owner
 * @param {boolean} gameover
 * @returns {void}
 */
export function paintTerminalOwner(c, f, owner, gameover) {
  const paint = (deferred = false) => {
    const liveSession = sessionOf(c);
    const ownerRef = gameover ? terminalBucket(c).terminalGo : terminalBucket(c).terminalCredits;
    if (!owner?.ready
      || (deferred && (ownerRef !== owner || liveSession !== owner.sessionRef
        || c?.gate?.isCurrent?.(requestOf(c)) !== true))
      || !paintBegin(c, requestOf(c))) return 'stale';
    try {
      if (gameover) callLane(c, 'stepGameOverOwner', f.now, Boolean(f.timer));
      else callLane(c, 'stepCreditsOwner', f.now, Boolean(f.timer));
    } finally {
      paintFinish(c, requestOf(c));
    }
    try {
      if (gameover) callLane(c, 'drainGameOverCompletion');
      else callLane(c, 'drainCreditsCompletion');
    } catch {
      /* expected: completion drain is best-effort */
    }
    if (c?.gate?.isCurrent?.(requestOf(c)) === true) callLane(c, 'syncChrome');
    return 'painted';
  };
  if (owner && !owner.ready) {
    if (f.nativePack1) f.paintWork = owner.preflight.then(/** @param {any} status */ (status) => (status === 'ready' ? paint(true) : status));
    else void owner.preflight;
    if (c?.gate?.isCurrent?.(requestOf(c)) === true) {
      callLane(c, 'syncChrome');
      if (INSPECT) callLane(c, 'buildInspector');
    }
    return;
  }
  if (owner?.ready) paint();
}

/**
 * @param {any} c
 * @param {any} f
 * @returns {boolean} true when this frame belongs to a terminal owner
 */
export function terminalFrame(c, f) {
  const session = sessionOf(c);
  const snap = sessionBucket(c).lastSnap;
  if (!snap || haltOf(c) || !session) return false;
  const flags = terminalLoaderFlags(c, snap);
  const waiting = snap.wait === 'gameover' || snap.wait === 'credits'
    || flags.creditsLoader || flags.gameoverMenuLoader;
  if (!waiting) return false;
  const timers = timersBucket(c);
  // GO0/1/3 do not call native PlaytimePause/Start: retain the inherited
  // clock through their animations. GO2/credits keep their paused policy.
  if (!f.nativePack1) timers.lastPlaytimeTick = f.now;
  timers.lastMenuTick = f.now;
  if (paintBusy(c)) return true;
  if (flags.gameoverMenuLoader) {
    gameoverMenuLoaderFrame(c, f, session);
    return true;
  }
  if (flags.creditsLoader) {
    creditsLoaderFrame(c, f, session);
  }
  if (f.timer && !f.started && !admitFrame(c, f, timers.lastTick, f.timer.period)) return true;
  timers.lastTick = f.now; // other packs' terminals retain their private cadence
  if (snap.wait === 'gameover') paintTerminalOwner(c, f, callLane(c, 'ensureGameOverOwner', { loaderProcess: true }), true);
  else paintTerminalOwner(c, f, callLane(c, 'ensureCreditsOwner'), false);
  return true;
}

/**
 * MainFrame_Process still advances with QuikSave as its render owner. Its
 * GameFrame_Render animates the room, but never runs the room VM.
 * @param {any} c
 * @param {any} f
 * @returns {boolean}
 */
export function quicksaveFrame(c, f) {
  const quicksave = hostState(c)?.quicksave ?? {};
  const timers = timersBucket(c);
  if (!quicksave.quickSaveState?.nativePack1 || pausedOf(c) || haltOf(c) || !sessionOf(c)
    || nativeMenuIsOpen(c) || minimapIsOpen(c)) return false;
  if (!f.nativePack1) timers.lastPlaytimeTick = f.now;
  timers.lastMenuTick = f.now;
  if (!timers.lastTick) timers.lastTick = f.now;
  if (paintBusy(c) || (f.timer ? !admitFrame(c, f, timers.lastTick, f.timer.period)
    : f.now - timers.lastTick < gameTickMsOf(c))) return true;
  timers.lastTick = f.timer ? f.now : nextTickAnchor(timers.lastTick, f.now, gameTickMsOf(c));
  advanceMainFrame(c, 'frame-loop:quicksave'); // Approved ROP1-B234 (S18-V03): advance with the counter.
  f.paintWork = Promise.resolve(callLane(c, 'renderGame', requestOf(c), null, true))
    .catch((error) => reportLaneError(c, error, requestOf(c)));
  return true;
}

/**
 * MiniMap retains the default game cadence. MainFrame_Null freezes gameplay,
 * but MainFrame_Process and drawMap still animate each frame. The '*'
 * KeyProcess branch pauses gas only; PlaytimePause is not called.
 * @param {any} c
 * @param {any} f
 * @returns {boolean}
 */
export function minimapFrame(c, f) {
  const timers = timersBucket(c);
  if (sessionOf(c)?.gamePack?.id !== 1 || !minimapIsOpen(c) || pausedOf(c) || haltOf(c)) return false;
  if (!f.nativePack1) timers.lastPlaytimeTick = f.now;
  timers.lastMenuTick = f.now;
  if (!timers.lastTick) timers.lastTick = f.now;
  const controller = minimapOf(c);
  if (paintBusy(c) || controller?.isPainting?.() === true
    || (f.timer ? !admitFrame(c, f, timers.lastTick, f.timer.period)
      : f.now - timers.lastTick < gameTickMsOf(c))) return true;
  timers.lastTick = f.timer ? f.now : nextTickAnchor(timers.lastTick, f.now, gameTickMsOf(c));
  advanceMainFrame(c, 'frame-loop:minimap'); // Approved ROP1-B234 (S18-V03): advance with the counter.
  f.paintWork = Promise.resolve(controller?.repaint?.());
  return true;
}

/**
 * @param {any} c
 * @param {any} f
 * @returns {void}
 */
export function menuCadenceTick(c, f) {
  const timers = timersBucket(c);
  const session = sessionOf(c);
  const due = f.timer ? (!paintBusy(c) && admitFrame(c, f, timers.lastMenuTick, f.timer.period))
    : f.now - timers.lastMenuTick >= MENU_CADENCE_MS;
  if (!due) return;
  timers.lastMenuTick = f.timer ? f.now : nextTickAnchor(timers.lastMenuTick, f.now, MENU_CADENCE_MS);
  if (session?.gamePack?.id === 1) {
    advanceMainFrame(c, 'frame-loop:menu'); // Approved ROP1-B234 (S18-V03): advance with the counter.
  } else {
    screenBucket(c).gameFrame += 1;
  }
  timers.menuTickCount += 1;
  if (!paintBusy(c)) {
    f.paintWork = Promise.resolve(callLane(c, 'renderGame', requestOf(c), null, true))
      .catch((error) => reportLaneError(c, error, requestOf(c)));
  }
  // Revalidate keyboard/old-control ownership while real menu frames run.
  if (timers.menuTickCount % 4 === 0) callLane(c, 'revalidateMenuOwnership');
}

/**
 * Pack-1 pause freezes the clock at the toggle, so this tick is a no-op
 * there; other packs keep counting through the host pause.
 * @param {any} c
 * @param {any} f
 * @returns {boolean} true when a modal/error owner consumed the frame
 */
export function modalFrame(c, f) {
  const timers = timersBucket(c);
  const quickSaveOwns = callLane(c, 'quickSaveOwnsInput') === true;
  const frameErrorOwns = callLane(c, 'frameErrorOwnsGameplay') === true;
  if (!pausedOf(c) && !minimapIsOpen(c) && !nativeMenuIsOpen(c) && !quickSaveOwns && !frameErrorOwns) {
    timers.lastMenuTick = 0;
    timers.lastQuickRetry = 0;
    return false;
  }
  if (pausedOf(c)) callLane(c, 'tickTimer', requestOf(c));
  // EventMgr's choice notebook inherits its running playtime segment
  // (0x37a2c -> 0x3b2b8); ordinary GameFrame entry paused it at 0x3d900.
  // Modal owners freeze gas and session progress. Close restores.
  timers.lastTick = f.now; // re-anchor so resume never bursts catchup ticks
  if (!f.nativePack1) timers.lastPlaytimeTick = f.now;
  if (nativeMenuIsOpen(c) && !pausedOf(c) && !minimapIsOpen(c) && !haltOf(c) && sessionOf(c)) {
    if (!timers.lastMenuTick) timers.lastMenuTick = f.now;
    menuCadenceTick(c, f);
  } else {
    timers.lastMenuTick = f.now;
  }
  // Genuine same-plan quicksave retry: while the CURRENT quicksave owner
  // holds input (including post-write DONE with a late paint fault and no
  // receipt yet), schedule the same plan's render on a bounded cadence.
  if (quickSaveOwns && !nativeMenuIsOpen(c) && !pausedOf(c) && !haltOf(c) && sessionOf(c)) {
    if (!timers.lastQuickRetry) timers.lastQuickRetry = f.now;
    const due = laneApi(c, 'quickSaveRetryDue')
      ? callLane(c, 'quickSaveRetryDue', f.now, timers.lastQuickRetry)
      : f.now - timers.lastQuickRetry >= 120;
    if (due) {
      timers.lastQuickRetry = f.now;
      if (!paintBusy(c)) {
        Promise.resolve(callLane(c, 'renderGame', requestOf(c)))
          .catch((error) => reportLaneError(c, error, requestOf(c)));
      }
    }
  } else if (!quickSaveOwns) {
    timers.lastQuickRetry = 0;
  }
  return true;
}

/**
 * @param {any} c
 * @param {any} f
 * @param {any} session
 * @param {boolean} terminalWait
 * @returns {void}
 */
export function accrueRoomPlaytime(c, f, session, terminalWait) {
  const timers = timersBucket(c);
  const saveReturn = timers.pendingRoomTimerResume;
  if (saveReturn?.playtime === true && saveReturn.session === session
    && saveReturn.request === requestOf(c) && saveReturn.timer === timers.timerRun
    && !f.nativePack1) timers.lastPlaytimeTick = f.now;
  const checkpointResume = timers.pendingCheckpointPlaytimeResume;
  if (checkpointResume) {
    const current = checkpointResume.session === session && checkpointResume.request === requestOf(c)
      && c?.gate?.isCurrent?.(requestOf(c)) === true && session?.gamePack?.id === 1;
    if (!current) timers.pendingCheckpointPlaytimeResume = null;
    /* GameFrame Process owns the resume. */
  }
  if (f.nativePack1) return;
  if (!timers.lastPlaytimeTick) timers.lastPlaytimeTick = f.now;
  if (session && !haltOf(c) && !terminalWait) timers.playtimeMs += Math.max(0, f.now - timers.lastPlaytimeTick);
  timers.lastPlaytimeTick = f.now;
}

/**
 * @param {any} c
 * @param {any} f
 * @returns {void}
 */
export function roomMiniFrame(c, f) {
  const timers = timersBucket(c);
  // Minigame owns this frame (controller clock/paint/input): the room
  // stays frozen; only playtime and the room-expiry conversion run here.
  callLane(c, 'checkMiniRoomExpiry');
  const loop = frameLoopOf(c);
  if (f.timer && loop && loop.miniFrame && admitFrame(c, f, timers.lastTick, f.timer.period)) {
    const callback = loop.miniFrame;
    loop.miniFrame = null;
    callback(f.now);
  }
  timers.lastTick = f.now;
}

/**
 * @param {any} c
 * @param {any} f
 * @param {any} session
 * @returns {void}
 */
export function roomTick(c, f, session) {
  const timers = timersBucket(c);
  const freshTitleLoader = packIdOf(c) === 1 && session?.pendingLoader?.kind === 6
    && session.pendingLoader.reason === 'new-game';
  if (!timers.lastTick && !freshTitleLoader) timers.lastTick = f.now;
  const pendingPeriod = freshTitleLoader ? MENU_CADENCE_MS : gameTickMsOf(c);
  if (f.timer
    ? (paintBusy(c) || haltOf(c) || !session || !admitFrame(c, f, timers.lastTick, f.timer.period))
    : f.now - timers.lastTick < pendingPeriod) return;
  // [audit-J2] tick-dropped-while-paint-in-flight: never advance lastTick if
  // paint is in flight or engine halted; otherwise the tick is lost without stepping.
  if (paintBusy(c) || haltOf(c) || !session) return;
  // LoadFrame_Finalize 0x4d694 changes the rate inside this callback.
  if (f.timer || freshTitleLoader) timers.lastTick = f.now;
  else timers.lastTick = nextTickAnchor(timers.lastTick, f.now, gameTickMsOf(c));
  callLane(c, 'tickTimer', requestOf(c));
  if (haltOf(c) || paintBusy(c)) return;
  f.paintWork = gameStepFor(c, requestOf(c));
}

/**
 * @param {any} c
 * @param {any} f
 * @returns {void}
 */
export function roomFrame(c, f) {
  const session = sessionOf(c);
  const snap = session?.snapshot?.();
  const terminalWait = snap && (snap.wait === 'gameover' || snap.wait === 'credits');
  accrueRoomPlaytime(c, f, session, terminalWait);
  if (hostState(c)?.minigame?.mg) {
    roomMiniFrame(c, f);
    return;
  }
  roomTick(c, f, session);
}
