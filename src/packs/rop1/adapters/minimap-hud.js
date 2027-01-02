// @ts-check
/**
 * Pack-1 (`용사의 방`) host minimap modal, HUD controls, and room cursor actions.
 *
 * Extracted program slices (former `src/app.js`):
 * - L8190-L8349   live minimap controller wiring and `paintNativeMinimap`
 * - L19490-L19539 HUD buttons (`startBtn`/`titleBtn`/`newcycleBtn`/`nextBtn`/
 *                 `pauseBtn`/`bagBtn`)
 * - L21138-L21563 `createMinimapController`, retained-use/escape helpers, HUD
 *                 dispatcher, numeric reset/cycle and room cursor movement
 * - L22691-L22740 toolbar buttons (`charsBtn`/`keywordsBtn`/`quicksaveBtn`/
 *                 `minimapBtn`/`soundBtn`/`fullBtn`)
 *
 * Contract:
 * - `installRop1MinimapHudLane(c)` owns the minimap singleton and registers
 *   every seam on `c.api`; the controller object is also placed on
 *   `c.ports.minimapController`.
 * - Cross-lane owners (`nativeMenu`, `paintOwner`, `buildSceneState`,
 *   `keyActionFor`, `toggleMinimap`, ...) are resolved through `c.api`,
 *   `c.ports`, or `c.runtime` with optional chaining, so a partially
 *   installed lane set stays inert instead of throwing.
 * - PatchPolicy is gated at this extraction boundary with
 *   `rop1PatchEnabled(c, id)` / `rop1FirePatch(c, id, site, detail, visual)`.
 *   `'patched'` reproduces the shipped app.js behaviour exactly; under
 *   `strict-original` the native ARM32 branch runs and no `patchFired` event
 *   is emitted.
 * - App visibility only reaches this lane through `pack1InputLive`; the
 *   visibility/blur/focus/pagehide/pageshow owners stay in `chrome-frame.js`.
 * - Document `keydown`/`keyup` registration is owned by `keyboard-router.js`;
 *   this lane installs only the HUD/toolbar click listeners.
 *
 * Approved ROP1-B* comments are preserved verbatim at their extraction sites.
 */

import { isUnconfirmedChoiceSnapshot } from '../domain/native-choice-state.js';
import { buildMinimapModel } from '../../../platform/classic/minimap.js';
import {
  clearUse,
  cycleUseItem,
  inspectItem,
  isRoomIdle,
  movePlayerCursor,
  resetUseActor,
  resolveSceneLayout,
} from '../application/player-actions.js';
import { describeCursor } from '../presentation/render/native-cursor.js';
import { groupChildren } from '../../../resources/assets.js';
import { QUICK_SLOT } from '../application/saves.js';
import {
  createRop1HostState,
  registerRop1LaneApi,
  rop1FirePatch,
  rop1PatchEnabled,
  rop1WallNow,
} from './state.js';

/**
 * @param {any} c
 * @returns {any}
 */
function laneState(c) {
  return c?.state ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function laneSession(c) {
  return laneState(c)?.session?.session ?? null;
}

/**
 * @param {any} c
 * @returns {number}
 */
function laneRequest(c) {
  const token = laneState(c)?.session?.request;
  return Number.isInteger(token) ? token : 0;
}

/**
 * @param {any} c
 * @returns {string}
 */
function laneScreen(c) {
  return String(laneState(c)?.screen?.screen ?? 'loading');
}

/**
 * @param {any} session
 * @returns {number}
 */
function lanePackIdOfSession(session) {
  const id = session?.gamePack?.id;
  return Number.isInteger(id) ? id : 1;
}

/**
 * Active Pack id in host order: the boot pack, the live session, then Pack 1.
 * @param {any} c
 * @returns {number}
 */
function lanePackId(c) {
  const pack = c?.runtime?.gamePack ?? c?.ports?.gamePack ?? null;
  if (Number.isInteger(pack?.id)) return pack.id;
  const live = laneSession(c);
  if (live) return lanePackIdOfSession(live);
  return 1;
}

/**
 * Resolve a lane function by API name.
 * @param {any} c
 * @param {string} name
 * @returns {((...args: any[]) => any) | null}
 */
function laneApi(c, name) {
  const budget = [c?.api?.[name], c?.ports?.[name], c?.runtime?.[name], c?.[name]];
  for (const entry of budget) {
    if (typeof entry === 'function') return entry;
  }
  return null;
}

/**
 * Call an optional sibling-lane function; missing lanes stay inert.
 * @param {any} c
 * @param {string} name
 * @param {...any} args
 * @returns {any}
 */
function callLane(c, name, ...args) {
  const fn = laneApi(c, name);
  if (!fn) return undefined;
  try {
    return fn(...args);
  } catch {
    /* expected: a detached lane seam may reject before its owner mounts */
    return undefined;
  }
}

/**
 * Resolve a shared owner handle without invoking callable frame-loop owners.
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
function ownerHandle(c, name) {
  const entry = c?.api?.[name] ?? c?.ports?.[name] ?? c?.runtime?.[name] ?? c?.[name] ?? null;
  return entry ?? null;
}

/**
 * Resolve an owner that may be exposed as a getter function on the API.
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
function ownerCallable(c, name) {
  const entry = ownerHandle(c, name);
  if (typeof entry !== 'function') return entry;
  try {
    return entry();
  } catch {
    /* expected: a detached owner accessor may reject before mount */
    return null;
  }
}

/**
 * @param {any} c
 * @returns {any}
 */
function nativeMenuOf(c) {
  return ownerCallable(c, 'nativeMenu');
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function nativeMenuOpen(c) {
  const menu = nativeMenuOf(c);
  if (menu && typeof menu.isOpen === 'function') return menu.isOpen() === true;
  return callLane(c, 'nativeMenuIsOpen') === true;
}

/**
 * @param {any} c
 * @returns {any}
 */
function paintOwnerOf(c) {
  return ownerCallable(c, 'paintOwner');
}

/**
 * @param {any} c
 * @returns {any}
 */
function rendererOf(c) {
  return ownerCallable(c, 'renderer');
}

/**
 * @param {any} c
 * @returns {any}
 */
function minimapControllerOf(c) {
  const direct = c?.api?.minimapController ?? c?.ports?.minimapController ?? null;
  if (direct && typeof direct === 'object') return direct;
  if (typeof direct === 'function') {
    try {
      return direct();
    } catch {
      /* expected: a detached controller accessor may reject before mount */
      return null;
    }
  }
  return null;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function minimapIsOpen(c) {
  return minimapControllerOf(c)?.isOpen?.() === true;
}

/**
 * @param {any} c
 * @param {string} text
 * @returns {void}
 */
function notifyLane(c, text) {
  callLane(c, 'notify', text);
}

/**
 * @param {any} c
 * @returns {void}
 */
function syncChromeLane(c) {
  callLane(c, 'syncChrome');
}

/**
 * @param {any} c
 * @returns {void}
 */
function resetPanelSig(c) {
  const chrome = laneState(c)?.chrome;
  if (chrome) chrome.lastPanelSig = null;
}

/**
 * @param {any} c
 * @returns {void}
 */
function unlockAudioLane(c) {
  callLane(c, 'unlockAudio');
}

/**
 * Monotonic touch clock (`MC_knlCurrentTime` host mirror).
 * @param {any} c
 * @returns {number}
 */
function laneTouchClock(c) {
  const clock = callLane(c, 'gameTouchClock');
  if (typeof clock === 'number' && Number.isFinite(clock)) return clock;
  return rop1WallNow(c);
}

/**
 * Accepted direction stamp / hold clock. ROP1-B123 keeps the monotonic clock;
 * strict-original reads the native ftime wall clock instead.
 * @param {any} c
 * @returns {() => number}
 */
function directionClockProvider(c) {
  if (rop1PatchEnabled(c, 'ROP1-B123')) {
    return () => Math.trunc(laneTouchClock(c));
  }
  return () => rop1WallNow(c);
}

/**
 * @param {any} keyEvent
 * @returns {{ code?: string, keyChar?: string } | null}
 */
function keyIdentityOf(keyEvent) {
  if (!keyEvent || typeof keyEvent !== 'object') return null;
  return { code: keyEvent.code, keyChar: keyEvent.key };
}

/**
 * S05-V01: the key-down stores the physical identity its key-up carries.
 * @param {any} keyEvent
 * @returns {{ code?: string, keyChar?: string }}
 */
function queueKeyIdentityOf(keyEvent) {
  const identity = {};
  if (!keyEvent || typeof keyEvent !== 'object') return identity;
  if (typeof keyEvent.code === 'string' && keyEvent.code !== '') identity.code = keyEvent.code;
  if (typeof keyEvent.key === 'string' && keyEvent.key !== '' && keyEvent.key !== 'Unidentified') {
    identity.keyChar = keyEvent.key;
  }
  return identity;
}

/**
 * @param {any} c
 * @returns {any}
 */
function domOf(c) {
  return c?.dom ?? laneState(c)?.dom ?? {};
}

/**
 * @param {any} c
 * @returns {any}
 */
function docOf(c) {
  const dom = domOf(c);
  const node = dom?.canvas ?? dom?.frameWrap ?? dom?.status ?? null;
  const owner = node && typeof node === 'object' ? node.ownerDocument : null;
  if (owner) return owner;
  try {
    return typeof document !== 'undefined' ? document : null;
  } catch {
    /* expected: headless harnesses have no global document */
    return null;
  }
}

/**
 * @param {any} c
 * @param {string} key
 * @param {string} id
 * @returns {any}
 */
function elementOf(c, key, id) {
  const dom = domOf(c);
  const direct = dom ? dom[key] : null;
  if (direct) return direct;
  const doc = docOf(c);
  if (!doc || typeof doc.getElementById !== 'function') return null;
  return doc.getElementById(id);
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function quickSaveOwnsInputLane(c) {
  return callLane(c, 'quickSaveOwnsInput') === true;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function terminalOwnsInput(c) {
  return Boolean(callLane(c, 'terminalOwnsCanvas') || callLane(c, 'hasTypedTerminalPending'));
}

// ---------------------------------------------------------------------------
// Minimap controller (native MiniMap_OnMsgMiniMap 0x3da00)
// ---------------------------------------------------------------------------

/**
 * Minimap modal controller (native MiniMap_OnMsgMiniMap 0x3da00,
 * MiniMap_KeyPressed 0x566d4, GameFrame_TimerPause ownership). Opening
 * pauses the host countdown and freezes game ticks; closing restores the
 * prior timer state and repaints the scene. Viewing is strictly read-only:
 * open/close never write visits, quest, inventory, or selections and never
 * create a session. Each opening captures its plan/session/token plus a
 * monotonic epoch; ownership is checked BEFORE starting paint and again
 * immediately BEFORE canvas paint (validity callback + generation
 * cancellation), so a late overlay resolving after close/new scene paints
 * nothing and repairs nothing; a stale paint means a newer scene already
 * won. close/forceClose invalidate the pending overlay without relying on
 * a later repaint. Unsupported floors (address null: 34+,
 * opening 105/106) open no modal and freeze no timer.
 *
 * Testable factory: session/timer/paint/focus travel through injected deps;
 * the module singleton below wires the live game.
 * @param {any} deps
 * @returns {any}
 */
export function createMinimapController(deps) {
  const ctx = {
    deps: deps ?? {},
    open: false,
    plan: null,
    sessionAtOpen: null,
    tokenAtOpen: 0,
    timerWasRunning: false,
    epoch: 0,
    activeEpoch: 0,
    pendingPaint: null,
  };
  return {
    isOpen: () => ctx.open,
    getPlan: () => ctx.plan,
    isPainting: () => minimapIsPainting(ctx),
    repaint: () => repaintMinimap(ctx),
    open: (/** @type {any} */ options) => openMinimapModal(ctx, options),
    close: (/** @type {any} */ options) => closeMinimapModal(ctx, options),
    toggle: () => (ctx.open ? closeMinimapModal(ctx) : openMinimapModal(ctx)),
    forceClose: (/** @type {any} */ options) => forceCloseMinimap(ctx, options),
  };
}

/**
 * @param {any} ctx
 * @returns {boolean}
 */
function minimapIsPainting(ctx) {
  return ctx.pendingPaint !== null && ctx.pendingPaint.epoch === ctx.activeEpoch;
}

/**
 * Owned-opening identity: still the open modal for this epoch, session, and
 * request token.
 * @param {any} ctx
 * @param {number} myEpoch
 * @param {any} mySession
 * @param {number} myToken
 * @returns {boolean}
 */
function minimapIsLive(ctx, myEpoch, mySession, myToken) {
  return ctx.open
    && ctx.activeEpoch === myEpoch
    && ctx.deps.getSession() === mySession
    && ctx.deps.isCurrent(myToken) === true;
}

/**
 * @param {any} ctx
 * @returns {void}
 */
function invalidateMinimapPending(ctx) {
  if (typeof ctx.deps.invalidateOverlay !== 'function') return;
  try {
    ctx.deps.invalidateOverlay();
  } catch {
    /* expected: invalidation is best-effort; epoch checks still guard ownership */
  }
}

/**
 * @param {any} ctx
 * @param {{ paint?: boolean }} [options]
 * @returns {boolean}
 */
function openMinimapModal(ctx, { paint = true } = {}) {
  const deps = ctx.deps;
  if (ctx.open) return true;
  if (typeof deps.isSceneBusy === 'function' && deps.isSceneBusy()) return false;
  const liveSession = deps.getSession();
  const snap = liveSession ? deps.getSnapshot(liveSession) : null;
  if (!snap || snap.error) return false;
  let next = null;
  try {
    next = deps.buildPlan(snap);
  } catch (error) {
    deps.notify(`미니맵을 볼 수 없습니다: ${/** @type {any} */ (error).message}`);
    return false;
  }
  if (!next || next.available !== true) return false;
  ctx.open = true;
  ctx.plan = next;
  ctx.sessionAtOpen = liveSession;
  ctx.tokenAtOpen = deps.getToken();
  ctx.timerWasRunning = deps.timerRunning();
  ctx.epoch += 1;
  ctx.activeEpoch = ctx.epoch;
  deps.onPauseTimer();
  deps.syncChrome();
  deps.focusClose();
  if (paint) repaintMinimap(ctx);
  return true;
}

/**
 * @param {any} ctx
 * @returns {any}
 */
function repaintMinimap(ctx) {
  const deps = ctx.deps;
  if (!ctx.open || minimapIsPainting(ctx)) return false;
  if (typeof deps.isSceneBusy === 'function' && deps.isSceneBusy()) return false;
  // Frozen captures: never read the mutable `plan` closure later, so a
  // synchronous open-close cannot paint(null) and a close-reopen cannot
  // paint a later plan twice.
  const myEpoch = ctx.activeEpoch;
  const myPlan = ctx.plan;
  const mySession = ctx.sessionAtOpen;
  const myToken = ctx.tokenAtOpen;
  const isValid = () => minimapIsLive(ctx, myEpoch, mySession, myToken);
  const paintOwner = { epoch: myEpoch };
  ctx.pendingPaint = paintOwner;
  // timerCB 0x56894..0x568d0 rearms only after the entire Render completes.
  return Promise.resolve()
    .then(() => {
      // Ownership BEFORE starting: a synchronous close before the scheduled
      // paint never invokes paint at all.
      if (!isValid()) return 'stale';
      return deps.paint(myPlan, { isValid });
    })
    .then((status) => {
      // Stale old-open completions repair nothing and close nothing.
      return status;
    })
    .catch((error) => {
      // A stale old-open rejection must not close a new opening.
      if (!isValid()) return;
      deps.notify(`미니맵 표시 실패: ${error.message}`);
      if (ctx.open && ctx.activeEpoch === myEpoch) closeMinimapModal(ctx);
    })
    .finally(() => {
      if (ctx.pendingPaint === paintOwner) ctx.pendingPaint = null;
    });
}

/**
 * @param {any} ctx
 * @param {{ restoreTimer?: boolean }} [options]
 * @returns {boolean}
 */
function closeMinimapModal(ctx, { restoreTimer = true } = {}) {
  const deps = ctx.deps;
  if (!ctx.open) return false;
  // Invalidate the pending overlay without relying on a later repaint:
  // deferred assets resolving after close go stale with ZERO canvas
  // mutations even when the repair paint is skipped (busy) or absent.
  invalidateMinimapPending(ctx);
  ctx.open = false;
  ctx.plan = null;
  ctx.sessionAtOpen = null;
  ctx.activeEpoch = 0;
  if (restoreTimer) deps.onRestoreFrameRate?.();
  if (restoreTimer && ctx.timerWasRunning) deps.onResumeTimer();
  ctx.timerWasRunning = false;
  deps.syncChrome();
  deps.focusGame();
  deps.repaintScene();
  return true;
}

/**
 * @param {any} ctx
 * @param {{ returnToRoom?: boolean }} [options]
 * @returns {boolean}
 */
function forceCloseMinimap(ctx, { returnToRoom = false } = {}) {
  const deps = ctx.deps;
  if (!ctx.open) return false;
  // Same generation cancellation as close: a pending overlay must die
  // even though no repaint follows here.
  invalidateMinimapPending(ctx);
  ctx.open = false;
  ctx.plan = null;
  ctx.sessionAtOpen = null;
  ctx.activeEpoch = 0;
  ctx.timerWasRunning = false;
  if (returnToRoom) deps.onRestoreFrameRate?.();
  deps.syncChrome();
  return true;
}

// ---------------------------------------------------------------------------
// Live minimap wiring + native paint
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @returns {any}
 */
function minimapDeps(c) {
  const assets = laneState(c)?.assets ?? {};
  return {
    getSession: () => laneSession(c),
    getSnapshot: (/** @type {any} */ live) => live.snapshot(),
    buildPlan: (/** @type {any} */ snap) => buildMinimapModel({
      mapId: snap.mapId,
      mapsById: assets.maps,
      minimapBytes: snap.switches.minimap,
      spriteDefinitions: assets.sprites,
      manifest: assets.manifest,
    }),
    getToken: () => laneRequest(c),
    isCurrent: (/** @type {any} */ token) => c?.gate?.isCurrent?.(token) === true,
    timerRunning: () => laneState(c)?.timers?.timerRun?.running === true,
    onPauseTimer: () => pauseMinimapTimer(c),
    onResumeTimer: () => resumeMinimapTimer(c),
    onRestoreFrameRate: () => restoreMinimapFrameRate(c),
    notify: (/** @type {any} */ text) => notifyLane(c, text),
    syncChrome: () => syncChromeLane(c),
    focusClose: () => callLane(c, 'focusMinimapClose'),
    focusGame: () => callLane(c, 'focusCanvas'),
    paint: (/** @type {any} */ plan, /** @type {any} */ options) => paintMinimapPlan(c, plan, options),
    repaintScene: () => repaintMinimapScene(c),
    isSceneBusy: () => paintOwnerOf(c)?.busy?.() === true,
    invalidateOverlay: () => {
      rendererOf(c)?.invalidate?.();
    },
  };
}

/**
 * @param {any} c
 * @returns {void}
 */
function pauseMinimapTimer(c) {
  callLane(c, 'pauseTimer');
  // Approved ROP1-B132 (S18-01, round 14): the APK omitted GameFrame_PlaytimePause on '*'; the port pauses playtime while the minimap is open so minimap dwell is excluded.
  if (laneApi(c, 'noteMinimapPlaytimePause')) {
    callLane(c, 'noteMinimapPlaytimePause');
    return;
  }
  if (!rop1PatchEnabled(c, 'ROP1-B132')) return;
  if (lanePackId(c) !== 1) return;
  const timers = laneState(c)?.timers;
  if (!timers) return;
  const wall = Math.trunc(laneTouchClock(c));
  if (!timers.retainedNativePlaytimePaused && typeof timers.lastPlaytimeTick === 'number' && timers.lastPlaytimeTick) {
    timers.playtimeMs += Math.max(0, wall - timers.lastPlaytimeTick);
  }
  timers.lastPlaytimeTick = wall;
  timers.retainedNativePlaytimePaused = true;
  rop1FirePatch(c, 'ROP1-B132', 'minimap.onPauseTimer', { wall }, true);
}

/**
 * MiniMap only restores GameFrame's callbacks. Its next Process resumes the
 * native gas timer, without charging the closing interval.
 * @param {any} c
 * @returns {void}
 */
function resumeMinimapTimer(c) {
  if (lanePackId(c) !== 1) callLane(c, 'resumeTimer');
}

/**
 * MiniMap_KeyPressed 0x566e0 -> GameFrame_SetElementFunc 0x3dbcc restores the
 * selected default independently of the gas timer.
 * @param {any} c
 * @returns {void}
 */
function restoreMinimapFrameRate(c) {
  if (lanePackId(c) !== 1) return;
  const live = laneSession(c);
  if (!live) return;
  // SetFirstDraw 0x3dbc4 and initTouchPoint 0x4df60..0x4df68:
  // discard the old point and check contact on the next room Process.
  if (live.nativeCursorInput) live.nativeCursorInput.point = null;
  live.nativeCursorNeedsCheck = true;
  const frameLoop = ownerHandle(c, 'frameLoop');
  if (frameLoop?.nativeTimer) frameLoop.nativeTimer.period = laneState(c)?.options?.gameTickMs;
}

/**
 * @param {any} c
 * @param {any} plan
 * @param {any} options
 * @returns {any}
 */
function paintMinimapPlan(c, plan, options) {
  if (lanePackId(c) === 1) return paintNativeMinimap(c, plan, options);
  // GMenuFrame_drawMap 0x3afe0 underlay (R42): repaint black + drawMap + outer
  // bands only (no bottom UI, no timer) BEFORE the alpha-0xc8 dim, so dimmed
  // softkey labels never bleed through the minimap.
  return paintLegacyMinimap(c, plan, options);
}

/**
 * @param {any} c
 * @param {any} plan
 * @param {any} options
 * @returns {Promise<any>}
 */
async function paintLegacyMinimap(c, plan, options) {
  await minimapUnderlay(c);
  const renderer = rendererOf(c);
  // Original cancel glyph through the existing manifest pipeline:
  // c/RPT1 child9 (20x20) anchored at (240,400)/0x24 -> top-left (220,380).
  return renderer?.renderMinimapOverlay?.(plan, { ...(options ?? {}), cancel: minimapCancelArt(c) });
}

/**
 * @param {any} c
 * @returns {Promise<void>}
 */
async function minimapUnderlay(c) {
  try {
    const paintOwner = paintOwnerOf(c);
    if (laneState(c)?.session?.lastSnap && !paintOwner?.busy?.()) {
      const buildScene = laneApi(c, 'buildSceneState');
      if (buildScene) await rendererOf(c)?.render?.(buildScene(laneState(c).session.lastSnap));
    }
  } catch {
    /* expected: the dimmer below still paints over the last complete frame */
  }
}

/**
 * @param {any} c
 * @returns {any}
 */
function minimapCancelArt(c) {
  try {
    const ninth = groupChildren(laneState(c)?.assets?.manifest, 'c/RPT1')?.[9] ?? null;
    if (ninth) return { url: ninth.src, format: ninth.format };
  } catch {
    /* expected: renderer fails loudly with prior frame preserved */
  }
  return null;
}

/**
 * @param {any} c
 * @returns {void}
 */
function repaintMinimapScene(c) {
  // MiniMap_KeyPressed restores GameFrame's callbacks without painting.
  // Keep the completed overlay until the next scheduled room Render.
  if (lanePackId(c) !== 1 && paintOwnerOf(c)?.busy?.() !== true) {
    callLane(c, 'renderGame', laneRequest(c));
  }
}

/**
 * @param {any} c
 * @param {any} paintedSession
 * @param {number} token
 * @param {any} options
 * @returns {() => boolean}
 */
function minimapCurrentCheck(c, paintedSession, token, options) {
  return () => c?.gate?.isCurrent?.(token) === true
    && token === laneRequest(c)
    && laneSession(c) === paintedSession
    && options.isValid?.() !== false;
}

/**
 * @param {any} sceneState
 * @returns {any}
 */
function sceneMapEffectOf(sceneState) {
  if (!sceneState.map) return null;
  if (sceneState.map.covered) return null;
  return sceneState.map.mapEffect ?? null;
}

/**
 * @param {any} paintedSession
 * @param {number} token
 * @param {any} sceneState
 * @param {() => boolean} isCurrent
 * @param {any} paintOwner
 * @returns {any}
 */
function createMinimapPaintContext(paintedSession, token, sceneState, isCurrent, paintOwner) {
  return {
    token,
    paintedSession,
    sceneState,
    isCurrent,
    paintOwner,
    cursorPaint: null,
    cursorPainted: false,
    cursorDispatched: false,
    paintedMapEffect: sceneMapEffectOf(sceneState),
  };
}

/**
 * @param {any} ctx
 * @param {any} result
 * @returns {boolean}
 */
function minimapPaintStillOwned(ctx, result) {
  return ctx.isCurrent() && ctx.paintOwner.isOwner?.(ctx.token) === true
    && result?.status === 'painted';
}

/**
 * @param {any} ctx
 * @param {any} status
 * @returns {boolean}
 */
function minimapOverlayStillOwned(ctx, status) {
  return status === 'painted' && ctx.isCurrent() && ctx.paintOwner.isOwner?.(ctx.token) === true;
}

/**
 * @param {any} ctx
 * @param {boolean} roomIdleNow
 * @returns {boolean}
 */
function dispatchedOkTookOver(ctx, roomIdleNow) {
  if (!ctx.cursorDispatched) return false;
  return ctx.cursorPaint?.dispatched === true || !roomIdleNow;
}

/**
 * S21-03: the APK replaces the MiniMap callbacks inside this Render whenever
 * Cursor_doingOkKey dispatched, so the minimap is gone even when the room is
 * already idle again. Only an OK that found no event keeps it.
 * @param {any} c
 * @param {any} ctx
 * @returns {void}
 */
function closeMinimapAfterDispatch(c, ctx) {
  const roomIdleNow = isRoomIdle(laneState(c).session.lastSnap);
  if (!dispatchedOkTookOver(ctx, roomIdleNow)) return;
  finishMinimapPlaytimePause(c, ctx, roomIdleNow);
  // GameFrame_SetElementFunc 0x3dbc4/0x3dbcc/0x4df7c runs when the event
  // already handed the frame back to the idle room.
  minimapControllerOf(c)?.forceClose?.({ returnToRoom: roomIdleNow });
}

/**
 * @param {any} c
 * @param {any} plan
 * @param {any} options
 * @returns {Promise<any>}
 */
async function paintNativeMinimap(c, plan, options = {}) {
  const token = laneRequest(c);
  const paintedSession = laneSession(c);
  const isCurrent = minimapCurrentCheck(c, paintedSession, token, options);
  const paintOwner = paintOwnerOf(c);
  if (!paintedSession) return 'stale';
  if (!isCurrent()) return 'stale';
  if (!paintOwner?.begin?.(token)) return 'stale';
  try {
    const buildScene = laneApi(c, 'buildSceneState');
    if (!buildScene) return 'stale';
    const sceneState = buildScene(paintedSession.snapshot());
    const ctx = createMinimapPaintContext(paintedSession, token, sceneState, isCurrent, paintOwner);
    bindMinimapCursorPaint(c, ctx);
    const result = await rendererOf(c)?.render?.(sceneState);
    if (!minimapPaintStillOwned(ctx, result)) return 'stale';
    commitMinimapPaint(c, ctx, result);
    const status = await rendererOf(c)?.renderMinimapOverlay?.(plan, {
      ...options,
      cancel: minimapCancelArt(c),
      isValid: isCurrent,
    });
    if (!minimapOverlayStillOwned(ctx, status)) return 'stale';
    closeMinimapAfterDispatch(c, ctx);
    return status;
  } finally {
    paintOwner.finish?.(token);
  }
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {void}
 */
function bindMinimapCursorPaint(c, ctx) {
  const receipt = laneApi(c, 'nativeCursorPaintReceipt')?.(ctx.sceneState, true);
  if (!receipt || !ctx.sceneState.map) return;
  ctx.cursorPaint = receipt;
  ctx.sceneState.map.nativeCursorPaint = () => {
    if (!ctx.isCurrent() || !ctx.paintOwner.isOwner?.(ctx.token) || ctx.cursorPainted) return null;
    ctx.cursorPainted = true;
    ctx.cursorDispatched = laneApi(c, 'finishNativeCursorPaint')?.(receipt, ctx.token, { deferMenuClose: true });
    if (!ctx.cursorDispatched) return null;
    const live = ctx.paintedSession.snapshot();
    ctx.paintedMapEffect = live.mapEffect ?? null;
    return {
      mapEffect: live.mapEffect ?? null,
      focusSpot: ['spot', 'hold', 'cancel'].includes(live.focus?.phase) ? { ...live.focus } : null,
    };
  };
}

/**
 * @param {any} c
 * @param {any} ctx
 * @param {any} result
 * @returns {void}
 */
function commitMinimapPaint(c, ctx, result) {
  const state = laneState(c);
  if (result?.geometry) state.screen.lastGeometry = result.geometry;
  // MiniMap calls drawMap, so its rendered sprites/cursor advance. It never
  // calls EventMgr_Render, didRender, or portrait/choice servicing.
  if (ctx.sceneState.map && !ctx.sceneState.map.covered) {
    const placed = ownerCallable(c, 'placedSprites');
    for (const advance of ctx.sceneState.placedAdvances ?? []) {
      placed?.commit?.(advance.resourceId, advance.rendered);
    }
    if (ctx.paintedMapEffect) ctx.paintedSession.commitMapEffectDraw?.(ctx.paintedMapEffect);
  }
  state.session.lastSnap = ctx.paintedSession.snapshot();
}

/**
 * @param {any} c
 * @param {any} ctx
 * @param {boolean} roomIdleNow
 * @returns {void}
 */
function finishMinimapPlaytimePause(c, ctx, roomIdleNow) {
  // S21-01: the dispatched OK replaced the minimap with EventMgr; the APK
  // never paused play time on this path (GameFrame_KeyProcess 0x3da00 ->
  // TimerPause + MiniMap_OnMsgMiniMap only), so end the B132 pause here
  // instead of leaving it until the room is idle after the whole event.
  if (laneApi(c, 'noteMinimapPlaytimeResume')) {
    callLane(c, 'noteMinimapPlaytimeResume', {
      cursorDispatched: ctx.cursorDispatched,
      cursorPaintDispatched: ctx.cursorPaint?.dispatched === true,
      roomIdleNow,
    });
    return;
  }
  if (!rop1PatchEnabled(c, 'ROP1-B132')) return;
  if (lanePackIdOfSession(ctx.paintedSession) !== 1) return;
  if (!ctx.cursorDispatched || (ctx.cursorPaint?.dispatched === true || !roomIdleNow)) return;
  const timers = laneState(c)?.timers;
  if (!timers || timers.retainedNativePlaytimePaused !== true) return;
  const wall = Math.trunc(laneTouchClock(c));
  timers.retainedNativePlaytimeAnchor = wall;
  timers.retainedNativePlaytimePaused = false;
  timers.lastPlaytimeTick = wall;
  rop1FirePatch(c, 'ROP1-B132', 'paintNativeMinimap.playtime-resume', { wall }, true);
}

// ---------------------------------------------------------------------------
// Retained use tuple + escape cancellation
// ---------------------------------------------------------------------------

/**
 * Retained VM use tuple: native [-1,-1,-1] means no selection.
 * @param {any} useData
 * @returns {boolean}
 */
export function hasRetainedUseTuple(useData) {
  if (!Array.isArray(useData) || useData.length !== 3) return false;
  return useData[0] !== -1 || useData[1] !== -1 || useData[2] !== -1;
}

/**
 * Escape availability from authoritative live state + legitimate host
 * draft (never stale lastSnap/host-only flags alone). Transfer draft
 * keeps nested-cancel priority; busy rooms refuse; otherwise any armed
 * host slot or any retained VM tuple may clear via the clearUse facade.
 * Pure over inputs for host regressions.
 * @param {any} [input]
 * @returns {string | null}
 */
export function escapeCancelDecision({
  transferOpen = false, idle = false, armedUseSlot: armedSlot = null,
  armedCombineSlot: armedCombine = null, useData = null,
} = {}) {
  if (transferOpen) return 'transfer-cancel';
  if (!idle) return null;
  if (armedSlot !== null || armedCombine !== null) return 'clear';
  if (hasRetainedUseTuple(useData)) return 'clear';
  return null;
}

/**
 * Escape path: host draft first, then the Pack-1 notebook, else the
 * retained VM tuple via legal clear when idle (packs 2..6 only).
 * @param {any} c
 * @param {any} [keyEvent]
 * @returns {void}
 */
function escapeArming(c, keyEvent = null) {
  const menu = laneState(c)?.menu ?? {};
  if (menu.transferDraft) {
    callLane(c, 'cancelTransfer');
    return;
  }
  const live = laneSession(c);
  if (!live) return;
  const snap = live.snapshot();
  if (!isRoomIdle(snap)) return; // never bypass a busy VM wait
  if (lanePackId(c) === 1) {
    // Native GameFrame_KeyProcess case 0 (key -16/CLR) @0x3d7cc opens the
    // notebook tab 0 with no arming check: an armed use tuple survives.
    // Same queued menu path as the CLR softkey and the I key.
    unlockAudioLane(c);
    callLane(c, 'openNativeMenu', 0, { keyboard: true }, keyEvent);
    return;
  }
  const decision = escapeCancelDecision({
    transferOpen: false,
    idle: true,
    armedUseSlot: menu.armedUseSlot,
    armedCombineSlot: menu.armedCombineSlot,
    useData: snap.useData,
  });
  if (decision === null) return;
  const target = live;
  const draftAtQueue = menu.transferDraft;
  callLane(c, 'runAction', 'cancel', () => runEscapeClear(c, target, draftAtQueue));
}

/**
 * @param {any} c
 * @param {any} target
 * @param {any} draftAtQueue
 * @returns {void}
 */
function runEscapeClear(c, target, draftAtQueue) {
  const state = laneState(c);
  if (!state || laneSession(c) !== target) return; // replaced session: never clear a new owner
  // A new/different transfer chooser opened after queueing owns input now;
  // never call its cancel handler from this stale ordinary-room request.
  if (state.menu.transferDraft !== draftAtQueue) return;
  if (state.minigame.mg || minimapIsOpen(c) || state.session.paused) return;
  const live = laneSession(c);
  if (!live) return;
  const now = live.snapshot();
  if (!isRoomIdle(now)) return;
  if (escapeCancelDecision({
    transferOpen: false,
    idle: true,
    armedUseSlot: state.menu.armedUseSlot,
    armedCombineSlot: state.menu.armedCombineSlot,
    useData: now.useData,
  }) === null) return;
  clearUse(live);
  state.menu.armedUseSlot = null;
  state.menu.armedCombineSlot = null;
  state.menu.useCursorArmed = false;
  notifyLane(c, '선택을 해제했습니다.');
  resetPanelSig(c);
  syncChromeLane(c);
}

// ---------------------------------------------------------------------------
// HUD dispatcher + numeric actor actions
// ---------------------------------------------------------------------------

/**
 * Native bottom softkey dispatcher (GameFrame_checkTouchPoint 0x3c700,
 * ordinary room-idle owner only). Semantic owned actions through the
 * existing minimap/notebook/character/keyword/reset/cycle/save entry
 * helpers, keeping their guards and owner state: no fabricated
 * KeyboardEvent, no direct core game events.
 * @param {any} c
 * @param {string} action
 * @returns {void}
 */
function dispatchHudAction(c, action) {
  switch (action) {
    case 'minimap':
      callLane(c, 'toggleMinimap');
      return;
    case 'cursor-reset':
      resetActorAction(c);
      return;
    case 'cycle-item':
      cycleItemAction(c);
      return;
    case 'chars':
      unlockAudioLane(c);
      callLane(c, 'openReferenceShortcut', 'chars');
      return;
    case 'keywords':
      unlockAudioLane(c);
      callLane(c, 'openReferenceShortcut', 'keywords');
      return;
    case 'quicksave':
      callLane(c, 'saveToSlot', QUICK_SLOT);
      return;
    case 'notebook':
      unlockAudioLane(c);
      callLane(c, 'openNativeMenu', 0);
      return;
    default:
      break;
  }
}

/**
 * Queue one HUD room key with the B88 native/patched slot rule. Patched
 * replaces the stored key; strict-original keeps the first stored key.
 * @param {any} c
 * @param {any} input
 * @param {any} payload
 * @param {string} site
 * @returns {boolean}
 */
function queueHudRoomKey(c, input, payload, site) {
  if (!input?.queueKey) return false;
  const patched = rop1PatchEnabled(c, 'ROP1-B88');
  const replaced = input.key !== null;
  if (!patched && replaced) return false;
  if (!input.queueKey(payload)) return false;
  if (patched && replaced) rop1FirePatch(c, 'ROP1-B88', site, { kind: payload.kind });
  return true;
}

/**
 * Numeric key 1 queue path (GameFrame_KeyPressed -> next Process).
 * @param {any} c
 * @param {any} keyEvent
 * @returns {boolean}
 */
function queueResetKey(c, keyEvent) {
  const live = laneSession(c);
  const state = laneState(c);
  if (!live || !isRoomIdle(live.snapshot()) || state.session.paused || state.session.halt || nativeMenuOpen(c)) {
    return false;
  }
  // Approved ROP1-B88 (S05-01, round 8): the APK keeps the first stored key (GameFrame_KeyPressed 0x3dc70..0x3dc80); key 1 replaces it.
  if (!queueHudRoomKey(c, callLane(c, 'currentNativeCursorOwner', true)?.input, { kind: 'reset', ...keyIdentityOf(keyEvent) }, 'resetActorAction.nativeKey')) return false;
  const cursorKey = live.nativeCursorInput?.key?.kind;
  if (cursorKey !== 'menu') state.menu.pendingNativeMenuOpen = null;
  if (cursorKey !== 'quicksave') state.quicksave.pendingNativeQuickSave = null;
  return true;
}

/**
 * Numeric key 1 path: clear only the actor, keep the selected item memory.
 * Use mode disarms with it: the next hotspot tap is an ordinary inspect
 * honoring cursorType 0 (tapUsesItem), while slot/type stay selected for a
 * later key-3 re-arm. Never destroys the selection.
 * @param {any} c
 * @param {boolean} [fromProcess]
 * @param {any} [keyEvent]
 * @returns {void}
 */
function resetActorAction(c, fromProcess = false, keyEvent = null) {
  const live = laneSession(c);
  const catalogs = laneState(c)?.assets?.catalogs;
  if (!live || !catalogs) return;
  if (lanePackId(c) === 1 && !fromProcess) {
    queueResetKey(c, keyEvent);
    return;
  }
  callLane(c, 'runAction', 'cursor-reset', () => resetActorCore(c, catalogs));
}

/**
 * @param {any} c
 * @param {any} before
 * @returns {boolean}
 */
function resetFootMode(c, before) {
  if (lanePackId(c) !== 1) return false;
  const layout = resolveSceneLayout(laneState(c).assets.maps.get(before.mapId), before);
  const plan = describeCursor(before, /** @type {any} */ ({ layout, spriteDefs: laneState(c).assets.sprites }));
  return plan.mode === 'foot';
}

/**
 * @param {any} c
 * @param {any} live
 * @param {any} input
 * @param {any} before
 * @param {boolean} foot
 * @returns {any}
 */
function resetActorOrdinary(c, live, input, before, foot) {
  const snap = resetUseActor(live);
  if (foot) {
    live.setCursorType(before.cursor.type);
    return live.snapshot();
  }
  const hasItem = (live.game.useCursorIdx ?? -1) !== -1;
  if (!input) return snap;
  if (before.cursor?.visible === false) return snap;
  if (!hasItem) return snap;
  // Cursor_changeCursor 0x2fdf8..0x2fe08 resets the selected bank to
  // motion0/direction1/frame0, retaining the last direction and OK latch.
  input.setMovement(0, 1, snap.cursor?.type === 1 ? 'item' : 'examine');
  if (!input.confirmation) return snap;
  // Approved ROP1-B18 (S05-R4-05): Key 1 cancels OK animation to motion0 in APK retaining latch; port clears confirmation latch.
  if (rop1PatchEnabled(c, 'ROP1-B18')) {
    input.confirmation = null;
    rop1FirePatch(c, 'ROP1-B18', 'resetActorAction.confirmation');
  }
  return snap;
}

/**
 * @param {any} c
 * @param {any} live
 * @param {any} snap
 * @param {any} catalogs
 * @returns {void}
 */
function applyResetArmedState(c, live, snap, catalogs) {
  const menu = laneState(c)?.menu;
  if (!menu) return;
  const pack1 = lanePackId(c) === 1;
  menu.useCursorArmed = (pack1 ? snap?.cursor?.type : snap?.cursorType) === 1;
  if (menu.useCursorArmed && snap?.useData?.[0] >= 0) {
    // Pack1's native cursor index is the item type, not its inventory slot.
    const slot = pack1 ? snap.useData[1] : live.game?.useCursorIdx;
    const detail = inspectItem(live, slot, catalogs);
    // S06-R30-01/S10-02/S11-R30-01/S05-V01: GameFrame_KeyProcess 0x3da40
    // (GameData_initOtherUser 0x3b5b4 + Cursor_changeCursor 0x2fd94) is silent;
    // pack 1 writes no #status sentence, packs 2-6 keep it.
    if (!pack1) notifyLane(c, `${detail.name} 사용 선택: 조사 지점을 터치하세요.`);
    return;
  }
  if (!pack1) notifyLane(c, '커서를 되돌렸습니다.');
}

/**
 * @param {any} c
 * @param {any} catalogs
 * @returns {void}
 */
function resetActorCore(c, catalogs) {
  const live = laneSession(c);
  const menu = laneState(c)?.menu;
  if (!live || !menu) return;
  const input = lanePackId(c) === 1 ? live.nativeCursorInput : null;
  const before = live.snapshot();
  const foot = resetFootMode(c, before);
  const doorSnap = resetOnPassableDoor(c, live, input);
  const snap = doorSnap ?? resetActorOrdinary(c, live, input, before, foot);
  applyResetArmedState(c, live, snap, catalogs);
  resetPanelSig(c);
  syncChromeLane(c);
}

/**
 * @param {any} live
 * @param {any} input
 * @returns {any | null}
 */
function passableDoorContact(live, input) {
  const contact = input?.contact;
  if (!contact) return null;
  if (contact.hit?.kind !== 'door') return null;
  const doorIndex = contact.doorIndex ?? contact.hit?.index ?? null;
  const door = doorIndex === null ? null : live.game.doors?.[doorIndex];
  if ((door?.imageIndex ?? -1) !== -1) return null;
  if ((door?.state ?? 0) === 0) return null;
  if ((contact.edge ?? 0) !== 0) return null;
  return contact;
}

/**
 * @param {any} live
 * @param {any} input
 * @param {any} contact
 * @returns {void}
 */
function applyPassableDoorCursor(live, input, contact) {
  const shownMode = contact?.mode ?? input?.visualMode;
  const target = shownMode === 'item' ? 0 : 1;
  live.setCursorType(target);
  if (Array.isArray(live.game.useData)) live.game.useData[2] = -1;
}

/**
 * @param {any} live
 * @returns {void}
 */
function clearDoorUseData(live) {
  if (Array.isArray(live.game.useData)) live.game.useData[2] = -1;
}

/**
 * @param {any} c
 * @param {any} live
 * @param {any} input
 * @returns {any}
 */
function resetOnPassableDoor(c, live, input) {
  // Approved ROP1-B282 (S02-07): on a passable (open) door key 1 toggles
  // the item cursor with the walk cursor, so the reset is not reverted
  // there; elsewhere the foot revert is kept. On the door the toggle
  // decides from the shown cursor, not from game.cursorType: the walk
  // cursor can cover an armed item type with the item type saved
  // underneath (Cursor_ChangeFootCursor 0x2fd2c..0x2fd3c), where the
  // Cursor_changeCursor type toggle (0x2fdb8..0x2fdc0 returns for type 2)
  // would store 0 under the walk cursor and disarm the item. With no
  // item selected key 1 keeps the APK no-op there (no foot re-entry).
  const doorContact = passableDoorContact(live, input);
  if (!doorContact) return null;
  if (!rop1PatchEnabled(c, 'ROP1-B282')) {
    // Strict original: the pre-patch path keeps the hand cursor on an open
    // door, so later owner returns break exactly like the APK.
    return null;
  }
  const hasItem = (live.game.useCursorIdx ?? -1) !== -1;
  // [audit-J1] Native Cursor_changeCursor @0x2fdd0 cycles cursorType backwards mod N
  // R28-S05-01: Cursor_changeCursor 0x2fdb8..0x2fdc0 returns for the walk type 2, so the running walk OK motion is kept; key 1 must not toggle B282 mid-motion (same gate as Approved ROP1-B262 for key 3).
  const okMotionRunning = Boolean(input?.confirmation && input.confirmation.motion !== 0);
  if (hasItem && !okMotionRunning) {
    applyPassableDoorCursor(live, input, doorContact);
  } else {
    // R28-S05-01: gated mid-motion key 1 still runs GameData_initOtherUser 0x3b5b4 (useData[2] = -1) while Cursor_changeCursor keeps the walk cursor.
    clearDoorUseData(live);
  }
  rop1FirePatch(c, 'ROP1-B282', 'resetActorAction.passableDoor', { hasItem, okMotionRunning });
  return live.snapshot();
}

/**
 * Numeric key 3 queue path (GameFrame_KeyPressed -> next Process).
 * @param {any} c
 * @param {any} keyEvent
 * @returns {boolean}
 */
function queueCycleKey(c, keyEvent) {
  const live = laneSession(c);
  const state = laneState(c);
  if (!live || !isRoomIdle(live.snapshot()) || state.session.paused || state.session.halt || nativeMenuOpen(c)) {
    return false;
  }
  // Approved ROP1-B88 (S05-01, round 8): the APK keeps the first stored key (GameFrame_KeyPressed 0x3dc70..0x3dc80); key 3 replaces it.
  if (!queueHudRoomKey(c, callLane(c, 'currentNativeCursorOwner', true)?.input, { kind: 'cycle', ...keyIdentityOf(keyEvent) }, 'cycleItemAction.nativeKey')) return false;
  const cursorKey = live.nativeCursorInput?.key?.kind;
  if (cursorKey !== 'menu') state.menu.pendingNativeMenuOpen = null;
  if (cursorKey !== 'quicksave') state.quicksave.pendingNativeQuickSave = null;
  return true;
}

/**
 * Numeric key 3 path: cycle the item cursor with native wrap semantics.
 * @param {any} c
 * @param {boolean} [fromProcess]
 * @param {any} [keyEvent]
 * @returns {void}
 */
function cycleItemAction(c, fromProcess = false, keyEvent = null) {
  const live = laneSession(c);
  const catalogs = laneState(c)?.assets?.catalogs;
  if (!live || !catalogs) return;
  if (lanePackId(c) === 1 && !fromProcess) {
    queueCycleKey(c, keyEvent);
    return;
  }
  callLane(c, 'runAction', 'cycle-item', () => cycleItemCore(c, catalogs));
}

/**
 * @param {any} c
 * @param {any} catalogs
 * @returns {void}
 */
function cycleItemCore(c, catalogs) {
  const live = laneSession(c);
  const menu = laneState(c)?.menu;
  if (!live || !menu) return;
  const before = live.snapshot();
  if (lanePackId(c) === 1
    && describeCursor(before, /** @type {any} */ ({ layout: resolveSceneLayout(laneState(c).assets.maps.get(before.mapId), before), spriteDefs: laneState(c).assets.sprites })).mode === 'foot') return;
  // Approved ROP1-B262 (S05-01): the APK keeps the running OK motion but Cursor_drawCursor then dispatches it as an item use at once (Cursor_changeItem 0x30c84 sets type 1); the port ignores key 3 while the room OK motion runs, so the examine finishes as started.
  const nativeInput = lanePackId(c) === 1 ? live.nativeCursorInput : null;
  if (nativeInput?.confirmation && nativeInput.confirmation.motion !== 0 && rop1PatchEnabled(c, 'ROP1-B262')) {
    rop1FirePatch(c, 'ROP1-B262', 'cycleItemAction.okMotion');
    return;
  }
  // [audit-J1] Preserve armed item when cursorType is 0 (Cursor_changeItem @0x30c84)
  const moved = cycleUseItem(live);
  // Pack-1 empty bag: native return 0 changes nothing (INV-001), so the
  // null no-op returns before armedUseSlot/notify. Only Pack 1 yields null.
  if (moved === null) return;
  menu.armedUseSlot = moved.slot;
  menu.armedCombineSlot = null;
  menu.transferDraft = null;
  menu.useCursorArmed = true;
  const detail = inspectItem(live, moved.slot, catalogs);
  // S06-R30-01/S10-02/S11-R30-01/S05-V01: GameFrame_KeyProcess 0x3da58
  // (Cursor_changeItem 0x30c84 -> GameData_changeNextUseItem 0x3c2e0) is
  // silent; pack 1 writes no #status sentence, packs 2-6 keep it.
  if (lanePackId(c) !== 1) notifyLane(c, `${detail.name} 사용 선택: 조사 지점을 터치하세요.`);
  resetPanelSig(c);
  syncChromeLane(c);
}

// ---------------------------------------------------------------------------
// Direction movement
// ---------------------------------------------------------------------------

/**
 * Player direction step through the session's native deadzone-follow
 * movement (Cursor_MoveAndCheck, ordinary option 0; speeds 5/9 from the
 * live cursor bank). Native Cursor_CheckMapEdge only selects the
 * eligible edge and advertises it with the foot cursor: directional
 * movement NEVER transitions rooms.
 * @param {any} c
 * @param {number} dirX
 * @param {number} dirY
 * @param {boolean} fast
 * @param {number | null} [nativeKey]
 * @param {any} [keyEvent]
 * @returns {void}
 */
function moveSessionCursor(c, dirX, dirY, fast, nativeKey = null, keyEvent = null) {
  if (lanePackId(c) === 1) {
    queueDirectionKey(c, dirX, dirY, fast, nativeKey, keyEvent);
    return;
  }
  callLane(c, 'runAction', 'cursor', (/** @type {any} */ token) => moveLegacyCursor(c, dirX, dirY, fast, token));
}

/**
 * @param {any} c
 * @param {number} dirX
 * @param {number} dirY
 * @param {boolean} fast
 * @param {number | null} nativeKey
 * @param {any} keyEvent
 * @returns {void}
 */
function queueDirectionKey(c, dirX, dirY, fast, nativeKey, keyEvent) {
  const live = laneSession(c);
  const state = laneState(c);
  if (!live || !state) return;
  const snap = live.snapshot();
  if (state.session.paused || state.session.halt || state.minigame.mg || nativeMenuOpen(c)
    || quickSaveOwnsInputLane(c) || !isRoomIdle(snap)) return;
  const owner = callLane(c, 'currentNativeCursorOwner', true);
  if (!owner?.input?.queueKey) return;
  // GameFrame_KeyPressed 0x3dc84 stamps _lMouseCTime from MC_knlCurrentTime
  // (wall clock); the 500ms hold check shares that domain.
  // Approved ROP1-B123 (S18-03): the APK's accepted DOWN stamps and double-tap gap read ftime (negative gaps qualify); the port stamps the monotonic clock and requires 0<=gap<=199.
  // Approved ROP1-B88 (S05-01, round 8): the APK keeps the first stored key (GameFrame_KeyPressed 0x3dc70..0x3dc80); a different direction replaces it.
  if (rop1PatchEnabled(c, 'ROP1-B123')) rop1FirePatch(c, 'ROP1-B123', 'moveSessionCursor.clock');
  const clock = directionClockProvider(c);
  // Derive the PC Shift+Arrow intent from the real key event this queue
  // already receives: a shift-held arrow (nativeKey null, unlike the
  // numeric phone keys) queues `pcShiftFast` so the short native queue
  // lifetime steps 9px instead of 6px. The legacy `fast` flag alone
  // never sets it, so existing native callers keep the native step.
  const shiftFast = nativeKey === null && keyEvent?.shiftKey === true;
  const queued = queueHudRoomKey(c, owner.input, {
    kind: 'direction',
    dx: dirX,
    dy: dirY,
    fast: fast === true,
    ...(shiftFast ? { pcShiftFast: true } : {}),
    ...(nativeKey !== null ? { nativeKey } : {}),
    ...queueKeyIdentityOf(keyEvent),
    clock,
  }, 'moveSessionCursor.nativeKey');
  if (!queued) return;
  const cursorKey = live.nativeCursorInput?.key?.kind;
  if (cursorKey !== 'menu') state.menu.pendingNativeMenuOpen = null;
  if (cursorKey !== 'quicksave') state.quicksave.pendingNativeQuickSave = null;
}

/**
 * @param {any} c
 * @param {number} dirX
 * @param {number} dirY
 * @param {boolean} fast
 * @param {number} token
 * @returns {void}
 */
function moveLegacyCursor(c, dirX, dirY, fast, token) {
  const live = laneSession(c);
  if (!live) return;
  const { snapshot } = movePlayerCursor(live, live.snapshot(), dirX, dirY, { fast });
  laneState(c).session.lastSnap = snapshot;
  resetPanelSig(c);
  syncChromeLane(c);
  if (paintOwnerOf(c)?.busy?.() !== true) callLane(c, 'renderGame', token);
}

// ---------------------------------------------------------------------------
// HUD + toolbar buttons
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @param {any} target
 * @param {string} type
 * @param {any} handler
 * @returns {void}
 */
function listenLane(c, target, type, handler) {
  if (!target || typeof target.addEventListener !== 'function') return;
  target.addEventListener(type, handler);
  if (typeof c?.addCleanup === 'function') {
    c.addCleanup(() => {
      try {
        target.removeEventListener(type, handler);
      } catch {
        /* expected: a detached owner drops its listeners with the node */
      }
    });
  }
}

/**
 * @param {any} c
 * @returns {void}
 */
function onStartClick(c) {
  if (terminalOwnsInput(c)) return;
  unlockAudioLane(c);
  callLane(c, 'enterGame', 0);
}

/**
 * @param {any} c
 * @returns {void}
 */
function onTitleClick(c) {
  if (terminalOwnsInput(c)) return;
  callLane(c, 'menuFromGame');
}

/**
 * @param {any} c
 * @returns {void}
 */
function onNewCycleClick(c) {
  if (terminalOwnsInput(c)) return;
  unlockAudioLane(c);
  callLane(c, 'enterGame', 1);
}

/**
 * @param {any} c
 * @returns {void}
 */
function onNextClick(c) {
  unlockAudioLane(c);
  callLane(c, 'advanceInput');
}

/**
 * @param {any} c
 * @returns {void}
 */
function onPauseClick(c) {
  const state = laneState(c);
  if (laneScreen(c) !== 'game') return;
  if (quickSaveOwnsInputLane(c)) return;
  // Global pause never stacks over the notebook: the menu owns the
  // timer/playtime itself (runAction rejects under paused=true).
  if (nativeMenuOpen(c)) {
    notifyLane(c, '수첩 메뉴를 먼저 닫으세요.');
    return;
  }
  if (minimapIsOpen(c)) {
    notifyLane(c, '미니맵을 먼저 닫으세요.');
    return;
  }
  state.session.paused = !state.session.paused;
  const mini = state.minigame.mg;
  // Packs 2-6 do not route this control through GameFrame_HideNotify.
  if (state.session.paused) {
    if (mini?.controller) mini.controller.setActive(false, { appNotification: false });
  } else {
    if (mini?.controller) mini.controller.setActive(true, { appNotification: false });
    state.timers.lastTick = 0;
  }
  notifyLane(c, state.session.paused ? '일시정지 중입니다.' : '게임을 계속합니다.');
  resetPanelSig(c);
  syncChromeLane(c);
}

/**
 * @param {any} c
 * @param {any} panel
 * @param {string} action
 * @returns {void}
 */
function onReferenceClick(c, panel, action) {
  if (laneScreen(c) !== 'game') return;
  if (quickSaveOwnsInputLane(c)) return;
  try {
    const live = laneSession(c);
    const snap = live && !laneState(c)?.session?.halt && !laneState(c)?.minigame?.mg ? live.snapshot() : null;
    // Real bottom shortcut control: ordinary room opens the overview
    // tab 1/2 (never the leaf directly); unconfirmed choice enters the
    // leaf directly (context split inside openReferenceShortcut); never
    // a legacy focus steal.
    if (snap && (isRoomIdle(snap) || isUnconfirmedChoiceSnapshot(snap))) {
      unlockAudioLane(c);
      callLane(c, 'openReferenceShortcut', action);
      return;
    }
  } catch {
    /* expected: fall through to reference focus */
  }
  callLane(c, 'focusPanelButton', panel);
}

/**
 * @param {any} c
 * @returns {void}
 */
function onQuicksaveClick(c) {
  if (quickSaveOwnsInputLane(c)) return;
  unlockAudioLane(c);
  callLane(c, 'saveToSlot', QUICK_SLOT);
}

/**
 * @param {any} c
 * @returns {void}
 */
function onMinimapClick(c) {
  if (callLane(c, 'terminalOwnsCanvas') === true) return;
  callLane(c, 'toggleMinimap');
}

/**
 * @param {any} c
 * @returns {void}
 */
function onBagClick(c) {
  if (laneScreen(c) !== 'game') return;
  if (terminalOwnsInput(c)) return;
  if (quickSaveOwnsInputLane(c)) return;
  // Original choice gate covers DOM controls too: the bag stays
  // unreachable while an unconfirmed choice pends (reference mode is
  // tabs 1/2 only).
  try {
    const live = laneSession(c);
    if (live && !laneState(c)?.session?.halt && isUnconfirmedChoiceSnapshot(live.snapshot())) return;
  } catch {
    /* expected: fall through to the ordinary path */
  }
  unlockAudioLane(c);
  if (nativeMenuOpen(c)) {
    callLane(c, 'closeNativeMenu');
    return;
  }
  callLane(c, 'openNativeMenu', 0);
}

/**
 * @param {any} c
 * @returns {void}
 */
function installToolbarListeners(c) {
  const dom = domOf(c);
  listenLane(c, elementOf(c, 'startBtn', 'btn-start'), 'click', () => onStartClick(c));
  listenLane(c, elementOf(c, 'titleBtn', 'btn-title'), 'click', () => onTitleClick(c));
  listenLane(c, elementOf(c, 'newcycleBtn', 'btn-newcycle'), 'click', () => onNewCycleClick(c));
  listenLane(c, elementOf(c, 'nextBtn', 'btn-next'), 'click', () => onNextClick(c));
  listenLane(c, elementOf(c, 'bagBtn', 'btn-bag'), 'click', () => onBagClick(c));
  listenLane(c, elementOf(c, 'charsBtn', 'btn-chars'), 'click', () => onReferenceClick(c, dom.panelChars, 'chars'));
  listenLane(c, elementOf(c, 'keywordsBtn', 'btn-keywords'), 'click', () => onReferenceClick(c, dom.panelKeywords, 'keywords'));
  listenLane(c, elementOf(c, 'quicksaveBtn', 'btn-quicksave'), 'click', () => onQuicksaveClick(c));
  listenLane(c, elementOf(c, 'minimapBtn', 'btn-minimap'), 'click', () => onMinimapClick(c));
  listenLane(c, elementOf(c, 'soundBtn', 'btn-sound'), 'click', () => callLane(c, 'toggleSoundMuted'));
  listenLane(c, elementOf(c, 'fullBtn', 'btn-full'), 'click', () => callLane(c, 'toggleFullscreen'));
  installPauseButton(c);
}

/**
 * Pack 1 has no host pause button; packs 2-6 keep this control.
 * @param {any} c
 * @returns {void}
 */
function installPauseButton(c) {
  const pauseBtn = elementOf(c, 'pauseBtn', 'btn-pause');
  if (!pauseBtn) return;
  if (lanePackId(c) === 1) {
    pauseBtn.hidden = true;
    try {
      pauseBtn.remove();
    } catch {
      /* expected: already detached */
    }
    return;
  }
  listenLane(c, pauseBtn, 'click', () => onPauseClick(c));
}

/**
 * Install every HUD/toolbar click listener exactly once. Document
 * `keydown`/`keyup` stay in `keyboard-router.js`; this lane never registers
 * document key listeners. All listeners are registered on `c.addCleanup`.
 * @param {any} c
 * @returns {any}
 */
function installKeyboardAndToolbarListeners(c) {
  if (!c || typeof c !== 'object') return null;
  const state = laneState(c);
  if (state?.input?.keyboardToolbarInstalled === true) return c.api ?? null;
  installToolbarListeners(c);
  if (state?.input) state.input.keyboardToolbarInstalled = true;
  return c.api ?? null;
}

// ---------------------------------------------------------------------------
// Installer
// ---------------------------------------------------------------------------

/**
 * Install the minimap/HUD lane on the shared host context `c`.
 * @param {any} c
 * @returns {any} the installed API record
 */
export function installRop1MinimapHudLane(c) {
  if (!c || typeof c !== 'object') return null;
  if (!c.state) {
    const patchPolicy = c.patchPolicy ?? c.runtime?.patchPolicy ?? c.policy ?? null;
    c.state = createRop1HostState(patchPolicy ? { patchPolicy } : {});
  }
  if (!c.dom) c.dom = c.state.dom;
  if (!c.api || typeof c.api !== 'object') c.api = Object.create(null);
  if (!c.ports || typeof c.ports !== 'object') c.ports = {};
  if (c.state.chrome?.minimapHudLaneInstalled === true) return c.api;
  const controller = createMinimapController(minimapDeps(c));
  c.api.minimapController = controller;
  c.ports.minimapController = controller;
  registerRop1LaneApi(c, {
    createMinimapController,
    minimapController: controller,
    paintNativeMinimap: (/** @type {any} */ plan, /** @type {any} */ options) => paintNativeMinimap(c, plan, options),
    minimapIsOpen: () => minimapIsOpen(c),
    closeMinimap: () => minimapControllerOf(c)?.close?.() === true,
    minimapPlan: () => minimapControllerOf(c)?.getPlan?.() ?? null,
    hasRetainedUseTuple,
    escapeCancelDecision,
    escapeArming: (/** @type {any} */ keyEvent) => escapeArming(c, keyEvent),
    dispatchHudAction: (/** @type {any} */ action) => dispatchHudAction(c, action),
    resetActorAction: (/** @type {any} */ fromProcess, /** @type {any} */ keyEvent) => resetActorAction(c, fromProcess, keyEvent),
    cycleItemAction: (/** @type {any} */ fromProcess, /** @type {any} */ keyEvent) => cycleItemAction(c, fromProcess, keyEvent),
    moveSessionCursor: (/** @type {any} */ dirX, /** @type {any} */ dirY, /** @type {any} */ fast, /** @type {any} */ nativeKey, /** @type {any} */ keyEvent) => moveSessionCursor(c, dirX, dirY, fast, nativeKey, keyEvent),
    installKeyboardAndToolbarListeners: () => installKeyboardAndToolbarListeners(c),
  });
  installKeyboardAndToolbarListeners(c);
  if (c.state.chrome) c.state.chrome.minimapHudLaneInstalled = true;
  return c.api;
}
