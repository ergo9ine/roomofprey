// @ts-check
/**
 * Pack-1 startup splash host, splash-to-title handoff, return-to-title owner, menu ownership repair, and minimap playtime seam.
 */

import {
  groupChildren,
  singleImage,
} from '../../../../resources/assets.js';
import {
  SPLASH_COUNTER_LIMIT,
  createStartupSplash,
  splashReceiptCurrent,
} from '../../presentation/ui/native-startup-splash.js';
import {
  composeStartupSplashFrame,
  validateStartupSplashDecoded,
  validateStartupSplashItems,
} from '../../presentation/render/native-startup-splash.js';
import {
  startupSplashToDrawList,
  executeDrawList,
} from '../../presentation/render/index.js';
import {
  stateOf,
  titleBucket,
  screenBucket,
  sessionBucket,
  timersBucket,
  chromeBucket,
  menuBucket,
  packIdOf,
  patchOn,
  firePatch,
  screenOf,
  gateOf,
  requestOf,
  sessionOf,
  secondaryOf,
  docOf,
  ownerOf,
  titleApi,
  notifyTitle,
  syncChromeTitle,
  reportTitleError,
  titleTouchClock,
  titleNextTickAnchor,
  frameLoopOf,
  paintOwnerOf,
  TITLE_MENU_CADENCE_MS,
  TITLE_INSPECT,
} from './shared.js';
import {
  titleImageItems,
  resolveTitleArt,
} from './art-plans.js';
import {
  resetTitleBlinkTick,
  advanceGameFrameCounter,
  advanceFlashlightPhase,
  resetFlashlightPhase,
  drawTitle,
} from './frame-ops.js';
import { buildTitleMenu } from './lifecycle.js';
import { paintTitleMenuOverlay } from './paint.js';

/**
 * Arm the one-shot boot reservation for a visible pack-1 startup frame.
 * @param {any} c
 * @returns {void}
 */
function armStartupSplashReservation(c) {
  if (packIdOf(c) !== 1 || typeof frameLoopOf(c) !== 'function' || chromeBucket(c)?.appHidden) return;
  const frameLoop = frameLoopOf(c);
  const timer = frameLoop.nativeTimer ??= { epoch: 0, busy: false };
  timer.deadline = Math.trunc(titleTouchClock(c)) + 30;
  timer.showAdmission = true;
  if (typeof timer.period !== 'number') timer.period = 50;
}

/**
 * Original HandsOn startup splash host seam (HandsOnFrame 0x49038..0x491b4).
 *
 * Pack1 starts with the two LoadFrame Process stages and a black loader
 * frame. Finalize installs HandsOn counter0 after both asset stages are
 * ready. Its counter counts only after that accepted presentation, one
 * step per scheduled 50ms-nominal owner tick (re-anchored, no catch-up).
 * At the accepted counter-51 splash paint the existing title owner is
 * installed with its own counter reset and the splash is retired.
 *
 * Every async boundary revalidates the boot token, the splash identity,
 * and the screen: stale/failed preflights never switch owners, clear
 * newer content, leak timers, or forward stale input. Composition happens
 * on a private surface; exactly one drawImage presents the frame.
 * @param {any} c
 * @param {number} token
 * @returns {void}
 */
export function enterStartupSplash(c, token) {
  const screenState = screenBucket(c);
  // S24-08: the splash takes over; drop the visible boot text with it.
  try {
    docOf(c)?.getElementById?.('boot-loading')?.remove();
  } catch {
    /* expected: boot node may already be gone */
  }
  // S07-02: native startup begins (LoadFrame type2 0x4d574 draws no text); the boot-fetch sentence ends for pack-1 instead of lingering in #status through the title/menus/opening.
  if (packIdOf(c) === 1 && !sessionBucket(c)?.halt) {
    try {
      if (c?.dom?.status) c.dom.status.textContent = '';
    } catch {
      /* expected: detached status node */
    }
  }
  /** @type {any} */
  const splash = createStartupSplash(/** @type {any} */ ({ token }));
  screenState.splash = splash;
  // onStartApp installs LoadFrame type2. Its next two Process calls load
  // HandsOn (2 -> 3), then the title (3 -> Finalize -> HandsOn counter0).
  splash.loadWhat = packIdOf(c) === 1 ? 2 : 0;
  screenState.splashArt = null;
  screenState.splashTitleReady = false;
  screenState.splashShownThisBoot = true;
  // onStartApp -> MyTimer_setTimer 0x56848: the first callback is in 30ms.
  timersBucket(c).lastSplashTick = packIdOf(c) === 1 ? titleTouchClock(c) - 20 : 0;
  // S18-R32-01: onStartApp tail-calls MyTimer_setTimer 0x56818 (MC_knlSetTimer(node, 30) at 0x56848/0x56858), the same one-shot alarm MainFrame_ShowNotify 0x4e264 re-arms, so MIDASKernelManager::timerLoop 0x6913c admits the boot reservation at now+10>due; give it that strict +10 window instead of the recurring 50 ms lattice rule.
  // S18-R32-01 hidden-boot: MainFrame_ShowNotify 0x4e248..0x4e264 re-arms (+30) on every Show after a Hide; a Hide during the fetches before enterStartupSplash leaves no nativeTimer for onAppHidden to strip, so arming here while appHidden would poison hasReservation at onAppVisible and admit the loader-2 tick 0 ms after Show. Leave the boot reservation to the Show re-arm instead.
  armStartupSplashReservation(c);
  screenState.screen = 'splash';
  screenState.titleFrame = 0;
  resetTitleBlinkTick(c);
  if (c?.dom?.startBtn) c.dom.startBtn.disabled = true;
  chromeBucket(c).lastPanelSig = null;
  c?.renderer?.invalidate?.();
  syncChromeTitle(c);
  if (splash.loadWhat) paintStartupLoader(c, token);
}

/**
 * @param {any} c
 * @param {number} token
 * @returns {boolean}
 */
export function splashLive(c, token) {
  const screenState = screenBucket(c);
  return screenState.splash !== null && !screenState.splash.retired && screenState.screen === 'splash'
    && gateOf(c)?.isCurrent(token) === true
    && splashReceiptCurrent(screenState.splash.token, token);
}

/**
 * LoadFrame_Render paints a black frame for both startup load types.
 * @param {any} c
 * @param {number} token
 * @returns {string}
 */
export function paintStartupLoader(c, token) {
  if (!splashLive(c, token) || !screenBucket(c).splash.loadWhat) return 'stale';
  const canvas = c?.dom?.canvas ?? null;
  const renderer = c?.renderer ?? null;
  const ctx = renderer.ctx;
  ctx.save();
  try {
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  } finally {
    ctx.restore();
  }
  renderer.present();
  return 'painted';
}

/**
 * Resolve the two original p/RMH children through the native pipeline.
 * @param {any} c
 * @param {number} token
 * @returns {Promise<any>}
 */
export async function preflightStartupSplashArt(c, token) {
  const manifest = stateOf(c)?.assets?.manifest ?? null;
  const renderer = c?.renderer ?? null;
  let items = null;
  try {
    items = groupChildren(manifest, 'p/RMH').slice(4, 6)
      .map(/** @type {(image: any) => any} */ ((image) => ({ id: image.id, width: image.width, height: image.height, format: image.format })));
  } catch {
    throw new Error('startup-splash art unavailable: p/RMH[4..5]');
  }
  validateStartupSplashItems(items);
  const full = groupChildren(manifest, 'p/RMH');
  const refs = [full[4], full[5]].map((image) => ({ url: image.src, format: image.format }));
  const [ea, mobile] = await Promise.all(refs.map((item) => renderer.loadImage(item.url, item.format,
    { discardGamma: packIdOf(c) === 1 })));
  if (!splashLive(c, token)) throw new Error('startup-splash superseded');
  validateStartupSplashDecoded(ea, mobile);
  return { ea, mobile, items };
}

/**
 * Resolve title art early so the handoff never exposes partial title.
 * @param {any} c
 * @param {number} token
 * @returns {Promise<boolean>}
 */
export async function preflightStartupTitleArt(c, token) {
  const manifest = stateOf(c)?.assets?.manifest ?? null;
  const renderer = c?.renderer ?? null;
  const background = singleImage(manifest, 'i/RTBP');
  const corner = singleImage(manifest, 's/RPA');
  // Pack 1 LoadFrame_Process 0x4d6d4 loads common + title art in cases 2/3
  // (loadCommon 0x5bf24, LoadFrame_loadtitleBack 0x4d4a0, TitleFrame_Initialize
  // 0x5e23c); MenuFrame_Initialize 0x521fc loads s/RMM at 0x52234 in case 4.
  const nativeStartupOnly = packIdOf(c) === 1;
  await Promise.all([
    resolveTitleArt(c, nativeStartupOnly ? { includeMainSprite: false } : undefined),
    // S20-01: LoadFrame case 3 decodes title art with native-PNG gamma ignore before splash
    renderer.loadImage(background.src, background.format, { discardGamma: nativeStartupOnly }),
    renderer.loadImage(corner.src, corner.format, { discardGamma: nativeStartupOnly }),
    ...titleImageItems(c, 's/RMT').map((item) => renderer.loadImage(item.url, item.format, { discardGamma: nativeStartupOnly })),
  ]);
  if (!splashLive(c, token)) throw new Error('startup-splash superseded');
  return true;
}

/**
 * S07-V01: loadCommon 0x5bf24 (LoadFrame_Process state 2 0x4d808) loads c/RPT_Touch on the boot tick via GM_LoadImage 0x40ecc; the first room HUD needs it before the first frame.
 * @param {any} c
 * @param {number} token
 * @returns {Promise<boolean | null>}
 */
export async function preflightStartupCommon(c, token) {
  if (packIdOf(c) !== 1) return null;
  const manifest = stateOf(c)?.assets?.manifest ?? null;
  const renderer = c?.renderer ?? null;
  // S07-V01: exactly the HUD strip key/options (renderer.js:1126 loadImage(url,format)); separate from title preflight's three loadImage calls.
  const record = singleImage(manifest, 'c/RPT_Touch');
  // S19-01: loadCommon 0x5bf24 also decodes p/RMGC at boot (literal 0x5bfc8); EventMgr_drawDnArrow 0x36114 draws child 4, so preload it with the plain loadImage keys its consumers use (renderer.js:1144, resolveAcquisitionArt).
  const rmgcItems = groupChildren(manifest, 'p/RMGC').map(/** @type {(image: any) => any} */ ((image) => ({ url: image.src, format: image.format })));
  // S07-01 (round 2): p/RMI is deliberately NOT part of this Promise.all.
  // loadCommon 0x5bf24 decodes it at boot, but the port runs those loads as
  // a fire-and-forget batch (preflightStartupRmiIcons) that starts only after
  // the title art preflight resolves, so one failed icon never rejects this
  // boot preflight (its caller would raise the frame error over the title)
  // and the 66 fetches never compete with the title art for connections.
  await Promise.all([
    renderer.loadImage(record.src, record.format),
    ...rmgcItems.map(/** @type {(item: any) => any} */ ((item) => renderer.loadImage(item.url, item.format))),
  ]);
  if (gateOf(c)?.isCurrent(token) !== true) return null;
  return true;
}

/**
 * S07-01: loadCommon 0x5bf24 also decodes p/RMI at boot (MI_LoadImageAll 0x52400 with 'p/RMI' at 0x6e8b8, bl at 0x5bfe8); notebook/item-list (resolveNativeMenuAssets) and acquisition (resolveAcquisitionArt) draw those icons with plain loadImage keys, so every p/RMI child is preloaded with the same keys. Round 2: fire-and-forget, started only after the title art preflight resolves; every rejection is swallowed and the renderer evicts failures, so a failed icon is simply fetched again by its consumer and no boot error is raised.
 * @param {any} c
 * @returns {boolean | null}
 */
export function preflightStartupRmiIcons(c) {
  if (packIdOf(c) !== 1) return null;
  const manifest = stateOf(c)?.assets?.manifest ?? null;
  const renderer = c?.renderer ?? null;
  if (typeof renderer === 'undefined' || !renderer || typeof renderer.loadImage !== 'function'
    || !manifest?.recordByName) return null;
  let items = null;
  try {
    items = groupChildren(manifest, 'p/RMI').map(/** @type {(image: any) => any} */ ((image) => ({ url: image.src, format: image.format })));
  } catch {
    return null;
  }
  for (const item of items) {
    try {
      renderer.loadImage(item.url, item.format).catch(() => null);
    } catch {
      /* expected: one failed icon never breaks the batch */
    }
  }
  return true;
}

/**
 * S07-V01: MenuFrame_Initialize 0x521fc decodes s/RMM (SS_LoadSprite 0x5dacc
 *  at 0x52234) synchronously from the local VFS in loader4's Process, so
 *  the first main-menu frame never waits on a fetch; preflightStartupTitleArt
 *  excludes the 31 children (includeMainSprite: false), so they are fetched
 *  as a fire-and-forget batch only after the title art resolves, with the
 *  same cache keys resolveTitleArt uses ({ discardGamma: true } for pack 1),
 *  and every rejection swallowed.
 * @param {any} c
 * @returns {boolean | null}
 */
export function preflightStartupMainSprites(c) {
  if (packIdOf(c) !== 1) return null;
  const manifest = stateOf(c)?.assets?.manifest ?? null;
  const renderer = c?.renderer ?? null;
  if (typeof renderer === 'undefined' || !renderer || typeof renderer.loadImage !== 'function'
    || !manifest?.recordByName) return null;
  let items = null;
  try {
    items = groupChildren(manifest, 's/RMM').map(/** @type {(image: any) => any} */ ((image) => ({ url: image.src, format: image.format })));
  } catch {
    return null;
  }
  for (const item of items) {
    try {
      renderer.loadImage(item.url, item.format, { discardGamma: true }).catch(() => null);
    } catch {
      /* expected: one failed sprite never breaks the batch */
    }
  }
  return true;
}

/**
 * Paint one splash frame onto the live renderer. The RGB565 framebuffer
 * path stages privately, then commits atomically; the legacy Canvas2D
 * path composes a frame and presents it with a single drawImage. Both
 * re-check liveness after staging. Returns false when stale.
 * @param {any} c
 * @param {number} token
 * @param {any} renderer
 * @param {any} screenState
 * @returns {boolean}
 */
function paintSplashFrame(c, token, renderer, screenState) {
  if (renderer?.fb?.kind === 'rop1-fb565' && typeof renderer.fb.clone === 'function'
    && typeof renderer.fb.copyFrom === 'function') {
    let stageFb = null;
    try {
      stageFb = renderer.fb.clone();
      executeDrawList(stageFb, startupSplashToDrawList(screenState.splashArt.ea, screenState.splashArt.mobile));
    } catch {
      return false;
    }
    if (!splashLive(c, token) || !screenState.splashArt) return false;
    try {
      renderer.fb.copyFrom(stageFb);
    } catch {
      return false;
    }
    renderer.present?.();
    return true;
  }
  let frame = null;
  try {
    frame = composeStartupSplashFrame(docOf(c), screenState.splashArt.ea, screenState.splashArt.mobile);
  } catch {
    return false;
  }
  if (!splashLive(c, token) || !screenState.splashArt) return false;
  try {
    const ctx = renderer.ctx;
    ctx.save();
    try {
      ctx.globalAlpha = 1;
      ctx.drawImage(frame, 0, 0);
    } finally {
      try {
        ctx.restore();
      } catch {
        /* expected: present is best-effort after successful composition */
      }
    }
  } catch {
    return false;
  }
  c?.renderer?.present?.();
  return true;
}

/**
 * Commit one splash frame for the current counter: paint privately via
 * `paintSplashFrame`, then record the accepted presentation. Returns
 * 'painted' | 'stale' | 'not-ready' (art still resolving: the previous
 * complete frame stands, nothing counts).
 * @param {any} c
 * @param {number} token
 * @returns {string}
 */
export function commitSplashPaint(c, token) {
  const screenState = screenBucket(c);
  const splash = screenState.splash;
  if (!splashLive(c, token) || !screenState.splashArt || splash.loadWhat) return 'not-ready';
  const counter = splash.counter;
  const renderer = c?.renderer ?? null;
  if (!paintSplashFrame(c, token, renderer, screenState)) return 'stale';
  const firstPaint = !splash.presented;
  if (splash.notePaintSuccess(counter) && firstPaint && packIdOf(c) === 1) {
    // The first accepted frame starts the cadence, not the following RAF.
    const timers = timersBucket(c);
    timers.lastSplashTick = titleTouchClock(c);
    const frameLoop = frameLoopOf(c);
    if (typeof frameLoop === 'function' && frameLoop.nativeTimer && !frameLoop.nativeTimer.busy
      && !chromeBucket(c)?.appHidden) {
      frameLoop.nativeTimer.deadline = Math.trunc(timers.lastSplashTick) + Math.max(30, frameLoop.nativeTimer.period);
      frameLoop.nativeTimer.showAdmission = false;
    }
  }
  return 'painted';
}

/**
 * One scheduled splash owner tick: advance once, paint, maybe hand off.
 * @param {any} c
 * @param {number} token
 * @returns {string}
 */
export function splashOwnerTick(c, token) {
  const screenState = screenBucket(c);
  const splash = screenState.splash;
  if (!splashLive(c, token)) return 'stale';
  if (!screenState.splashArt) return 'not-ready'; // art slow: keep frame, count nothing
  if (splash.loadWhat === 2) {
    advanceGameFrameCounter(c);
    // Approved ROP1-B234 (S18-V03): advance with the counter.
    advanceFlashlightPhase(c);
    splash.loadWhat = 3;
    return paintStartupLoader(c, token);
  }
  if (splash.loadWhat === 3) {
    if (!screenState.splashTitleReady) return 'not-ready';
    splash.loadWhat = 0;
    screenState.gameFrame = 0;
    // Approved ROP1-B234 (S18-V03): reset with the counter.
    resetFlashlightPhase(c);
    return commitSplashPaint(c, token); // Finalize's first HandsOn Render is counter0.
  }
  splash.advance();
  const status = commitSplashPaint(c, token);
  if (status !== 'painted') return status;
  if (splash.shouldFinishAfterPaint(splash.counter) && screenState.splashTitleReady) {
    handoffSplashToTitle(c, token);
  }
  return status;
}

/**
 * Accepted counter-51 splash paint + resolved title preflight: install the
 * existing title owner, reset its counter, retire the splash terminally.
 * Early input is never replayed: the fresh title menu starts in its
 * initial view and waits for a NEW actual input.
 * @param {any} c
 * @param {number} token
 * @returns {boolean}
 */
export function handoffSplashToTitle(c, token) {
  const screenState = screenBucket(c);
  let splash = screenState.splash;
  if (!splashLive(c, token)) return false;
  if (!splash.presented) return false;
  if (splash.counter <= SPLASH_COUNTER_LIMIT || !screenState.splashTitleReady) return false;
  if (!splash.markFinished()) return false;
  splash.retire();
  screenState.splash = null; // retired terminally; same-page title returns never replay
  screenState.splashArt = null;
  screenState.screen = 'title';
  screenState.titleFrame = 0;
  resetTitleBlinkTick(c);
  // Approved ROP1-B234 (S18-V03): reset with the counter.
  if (packIdOf(c) === 1) { screenState.gameFrame = 0; resetFlashlightPhase(c); } // HandsOnFrame_Finalize stores zero in MainFrame
  timersBucket(c).lastTick = packIdOf(c) === 1 ? titleTouchClock(c) : 0;
  c?.renderer?.invalidate?.();
  // S06-V02/S15-01/S17-01: HandsOnFrame_Finalize 0x49098 (TitleFrame_SetElementFunc 0x5dd44) shows no text; pack 1 writes no #status sentence, packs 2-6 keep it.
  if (packIdOf(c) !== 1) notifyTitle(c, '타이틀 화면입니다. 시작하면 이야기가 재생됩니다.');
  // [audit-J4] Native Title_Render 0x39a10 / TitleFrame_KeyPressed 0x5e1e8:
  // the title controller exists at state entrance (input opens at counter 10).
  // Anchor it here rather than after the banner animation, so the inert
  // window is the native 10-tick gate, not drawTitle's asset latency.
  buildTitleMenu(c);
  // HandsOnFrame_Finalize0x4909c installs/loads clip8. timerCB0x568c8
  // services CheckPlayBGM0x5cabc after that final splash Render, so the
  // first request precedes TitleFrame's own first-Render play call.
  if (packIdOf(c) === 1 && typeof c?.api?.ensureTrack === 'function') c.api.ensureTrack('bgm:8', token);
  const titleReady = () => {
    if (gateOf(c)?.isCurrent(token) !== true || screenOf(c) !== 'title') return;
    if (c?.dom?.startBtn) c.dom.startBtn.disabled = false;
    chromeBucket(c).lastPanelSig = null;
    syncChromeTitle(c);
    if (TITLE_INSPECT) c?.api?.buildInspector?.();
  };
  if (packIdOf(c) === 1) {
    // HandsOn's final Render retains its picture; Title paints next tick.
    titleReady();
  } else {
    drawTitle(c, token).then(titleReady).catch((error) => reportTitleError(c, error, token));
  }
  screenState.splash = null; // retired terminally; same-page title returns never replay
  chromeBucket(c).lastPanelSig = null;
  syncChromeTitle(c);
  splash = null;
  return true;
}

// ---------------------------------------------------------------------------
// Return-to-title owner and notebook ownership repair
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @returns {boolean}
 */
export function nativeTitleReturnOwnsInput(c) {
  const title = titleBucket(c);
  const owner = title?.pendingNativeTitleReturn;
  const session = sessionOf(c);
  const nativeMenu = ownerOf(c, 'nativeMenu');
  const menuOpen = nativeMenu && typeof nativeMenu.isOpen === 'function' && nativeMenu.isOpen() === true;
  const menuEpoch = menuOpen && typeof nativeMenu.snapshot === 'function' ? nativeMenu.snapshot().epoch : null;
  return !!owner && owner.session === session && owner.request === requestOf(c)
    && gateOf(c)?.isCurrent(owner.request) === true && screenOf(c) === 'game'
    && session?.gamePack?.id === 1
    && owner.mapId === session.snapshot().mapId && owner.secondary === secondaryOf(c)
    && menuOpen && owner.menuEpoch === menuEpoch;
}

/**
 * Loader5 keeps Quit's 20fps cadence and completes in its next Process.
 * @param {any} c
 * @param {number} now
 * @param {any} [admit]
 * @param {any} [paint]
 * @returns {boolean}
 */
export function processNativeTitleReturn(c, now, admit = null, paint = null) {
  const title = titleBucket(c);
  if (!title?.pendingNativeTitleReturn) return false;
  if (!nativeTitleReturnOwnsInput(c)) {
    title.pendingNativeTitleReturn = null;
    return false;
  }
  const owner = title.pendingNativeTitleReturn;
  const timers = timersBucket(c);
  const session = sessionBucket(c);
  const screenState = screenBucket(c);
  timers.lastPlaytimeTick = packIdOf(c) === 1 ? Math.trunc(titleTouchClock(c)) : now;
  if (session.halt || session.paused || paintOwnerOf(c)?.busy?.()
    || (admit ? !admit(owner.anchor, TITLE_MENU_CADENCE_MS) : now - owner.anchor < TITLE_MENU_CADENCE_MS)) return true;
  timers.lastTick = titleNextTickAnchor(owner.anchor, now, TITLE_MENU_CADENCE_MS);
  screenState.gameFrame = screenState.gameFrame > 1000 ? 0 : screenState.gameFrame + 1;
  // Approved ROP1-B234 (S18-V03): advance with the counter.
  advanceFlashlightPhase(c);
  title.pendingNativeTitleReturn = null;
  c?.api?.backToTitle?.({ mainMenu: true, scheduledLoader: true });
  const awaitFrameLoad = titleApi(c, 'awaitNativeFrameLoad');
  const frameLoadOwnerOf = titleApi(c, 'nativeTitleFrameLoadOwner');
  const titleLoad = awaitFrameLoad ? awaitFrameLoad(frameLoadOwnerOf ? frameLoadOwnerOf() : null, requestOf(c)) : null;
  const paintTitle = () => paintTitleMenuOverlay(c, requestOf(c));
  const rendering = (titleLoad ? titleLoad.then(paintTitle) : paintTitle())
    .catch(/** @type {(error: any) => any} */ ((error) => reportTitleError(c, error, requestOf(c))));
  paint?.(rendering);
  return true;
}

/**
 * Revalidate modal keyboard ownership after real menu frames run: if the
 * acquisition queue owns input but focus escaped to an underlying control,
 * return it to the current OK. Never acknowledges, never touches VM state.
 * @param {any} c
 * @returns {void}
 */
export function revalidateMenuOwnership(c) {
  try {
    const nativeMenu = ownerOf(c, 'nativeMenu');
    if (!nativeMenu || typeof nativeMenu.isOpen !== 'function' || !nativeMenu.isOpen()) return;
    if ((menuBucket(c)?.menuAcquireQueue?.length ?? 0) === 0) return;
    const ensureAcquireLayer = titleApi(c, 'ensureAcquireLayer');
    const layer = ensureAcquireLayer ? ensureAcquireLayer() : (c?.ports?.acquireLayer ?? c?.runtime?.acquireLayer ?? null);
    if (!layer || layer.hidden || layer.inert) return;
    const doc = docOf(c);
    if (!doc) return;
    const active = doc.activeElement;
    if (active && layer.contains(active)) return;
    const ok = layer.querySelector('button[data-menu-action="acquire-ok"]');
    if (ok && typeof ok.focus === 'function') ok.focus();
  } catch {
    /* expected: ownership repair is best-effort */
  }
}

// ---------------------------------------------------------------------------
// ROP1-B132 minimap playtime seam (title/timers lane owns the clock)
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @returns {boolean}
 */
export function noteMinimapPlaytimePause(c) {
  if (!patchOn(c, 'ROP1-B132')) return false;
  if (sessionOf(c)?.gamePack?.id !== 1) return false;
  const timers = timersBucket(c);
  if (!timers) return false;
  // Approved ROP1-B132 (S18-01, round 14): the APK omitted GameFrame_PlaytimePause on '*'; the port pauses playtime while the minimap is open so minimap dwell is excluded.
  const wall = Math.trunc(titleTouchClock(c));
  if (!timers.retainedNativePlaytimePaused && typeof timers.lastPlaytimeTick === 'number' && timers.lastPlaytimeTick) {
    timers.playtimeMs += Math.max(0, wall - timers.lastPlaytimeTick);
  }
  timers.lastPlaytimeTick = wall;
  timers.retainedNativePlaytimePaused = true;
  firePatch(c, 'ROP1-B132', 'title-front:minimap-playtime-pause', { wall }, true);
  return true;
}

/**
 * @param {any} c
 * @param {any} [detail]
 * @returns {boolean}
 */
export function noteMinimapPlaytimeResume(c, detail = {}) {
  if (!patchOn(c, 'ROP1-B132')) return false;
  const { cursorDispatched = false, cursorPaintDispatched = false, roomIdleNow = false } = detail ?? {};
  if (!cursorDispatched || (cursorPaintDispatched !== true && roomIdleNow)) return false;
  if (sessionOf(c)?.gamePack?.id !== 1) return false;
  const timers = timersBucket(c);
  if (!timers || timers.retainedNativePlaytimePaused !== true) return false;
  // S21-01: the dispatched OK replaced the minimap with EventMgr; end the
  // B132 pause here instead of leaving it until the room is idle later.
  const wall = Math.trunc(titleTouchClock(c));
  timers.retainedNativePlaytimeAnchor = wall;
  timers.retainedNativePlaytimePaused = false;
  timers.lastPlaytimeTick = wall;
  firePatch(c, 'ROP1-B132', 'title-front:minimap-playtime-resume', { wall }, true);
  return true;
}
