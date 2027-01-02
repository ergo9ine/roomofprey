// @ts-check
/**
 * Pack-1 (`검은방`) room-paint lane — scene-state assembly and room-paint entry resolution.
 *
 * Extracted from `../room-paint.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { dialogueLayout, overlayForSnapshot } from '../../../../platform/classic/scene.js';
import { createRop1HostState } from '../state.js';
import { placedDrawsForScene } from '../dialogue-reveal.js';
import {
  ROOM_PAINT_LANES,
  sceneContext,
  hostState,
  packIdOf,
  hostOwner,
  seamFn,
  callLane,
  inspectOn,
  paintOwnerOf,
  placedSpritesOf,
  cursorForSnapshot,
} from './shared.js';
import { nativeFrameLoadBarrierVia } from './frame-load.js';
import {
  menuSuspendSnapshot,
  menuChoiceRefUnderlay,
  resolveSceneBase,
  sceneTextboxFlags,
  sceneSkipsMap,
  planSceneHud,
  sceneHudPayload,
  sceneEffectSprite,
  sceneEffectImage,
  sceneDialogue,
  sceneFace,
  scenePopup,
  sceneMarkers,
  sceneCloseup,
  sceneFlashlight,
  sceneTimerParts,
  sceneBadge,
  sceneTitle,
  placedClipContextFor,
  sceneMapPayload,
} from './scene-base.js';

/**
 * Standalone exported-helper host: a fresh state with no assets (the first
 * required record resolves as the usual diagnosed boundary).
 * @param {any} source
 * @returns {any}
 */
export function buildSceneContext(source) {
  const c = sceneContext(source);
  if (c) return c;
  const policy = source && typeof source.isEnabled === 'function'
    ? source : (source && typeof source === 'object' ? source.policy ?? null : null);
  return {
    state: createRop1HostState(policy ? { patchPolicy: policy } : {}),
    dom: {},
    ports: {},
    runtime: {},
    api: {},
    gate: { isCurrent: () => true },
  };
}

/**
 * Build the renderer scene model for a session snapshot. Throws a diagnosed
 * boundary error when required art is missing (caller pauses).
 * @param {any} snap
 * @param {{ nativeEventMap?: boolean, deferTimerSample?: boolean }} [options]
 * @param {any} [source]
 * @returns {any}
 */
export function buildSceneState(snap, options = {}, source = ROOM_PAINT_LANES.current()) {
  const c = buildSceneContext(source);
  const state = hostState(c);
  const menu = hostOwner(c, 'nativeMenu');
  const menuOpenRaw = menu?.isOpen?.() === true;
  const menuOpen = packIdOf(c) === 1 && menuOpenRaw;
  const choiceRefUnderlay = menuChoiceRefUnderlay(c, menu, menuOpen, snap);
  const sceneSnap = menuSuspendSnapshot(snap, menuOpen, choiceRefUnderlay);
  const base = resolveSceneBase(c, sceneSnap);
  const flags = sceneTextboxFlags(c, sceneSnap);
  const layout = flags.retiredChoiceTextbox ? null : dialogueLayout(sceneSnap, sceneSnap.effectSprite !== null);
  const skipMap = sceneSkipsMap(c, sceneSnap, options.nativeEventMap === true, layout, choiceRefUnderlay);
  const hudPlan = planSceneHud(c, sceneSnap, { layout, flags, menuOpen: menuOpenRaw, choiceRefUnderlay });
  const hud = sceneHudPayload(c, sceneSnap, hudPlan);
  const placed = placedDrawsForScene(skipMap, base.sceneLayout, [], placedSpritesOf(c), c, /** @type {any} */ (placedClipContextFor(sceneSnap, base)));
  const dialogue = sceneDialogue(c, sceneSnap, layout, base);
  const cursor = sceneSnap.cursor ?? null;
  const roomCursor = cursorForSnapshot(sceneSnap, base.sceneLayout, c);
  const timerParts = sceneTimerParts(c, sceneSnap, options.deferTimerSample === true, menuOpenRaw);
  return {
    screen: 'scene',
    bgm: null,
    map: skipMap ? null : sceneMapPayload(c, sceneSnap, base, {
      skipMap,
      draws: placed.draws,
      markers: sceneMarkers(base.sceneLayout, inspectOn(c)),
      cursor: roomCursor,
      flashlight: sceneFlashlight(c, sceneSnap, cursor),
    }),
    overlay: overlayForSnapshot(sceneSnap, { nativeRgb565: true }),
    effectSprite: sceneEffectSprite(c, sceneSnap),
    effectImage: sceneEffectImage(c, sceneSnap, base.showStill),
    closeup: sceneCloseup(c, sceneSnap, flags.retiredChoiceTextbox),
    face: sceneFace(c, sceneSnap, flags.retiredChoiceTextbox, dialogue.pageFullyRevealed),
    frame: dialogue.frame,
    name: dialogue.name,
    text: dialogue.text,
    arrow: dialogue.arrow,
    title: sceneTitle(c, sceneSnap, base),
    badge: sceneBadge(c, sceneSnap, layout),
    timer: timerParts.timer,
    timerStrip: timerParts.timerStrip,
    popup: scenePopup(c, sceneSnap),
    icons: state.assets.iconItems,
    hud,
    // Native placed-sprite draw-phase plan; committed by renderGame ONLY after
    // an actual owned paint (the renderer ignores this field).
    placedAdvances: placed.placedAdvances,
  };
}

// ---------------------------------------------------------------------------
// renderGame state-machine (app.js L17152-17988)
// ---------------------------------------------------------------------------

/**
 * Await the pack-1 synchronous-load barrier before any continuation.
 * @param {any} c
 * @param {number} token
 * @returns {Promise<boolean>}
 */
export async function roomPaintBarrierReady(c, token) {
  if (packIdOf(c) !== 1) return true;
  const load = nativeFrameLoadBarrierVia(c, hostState(c).session.session, token);
  if (!load) return true;
  try { await load; } catch { /* expected: the scene preflight below reports the failure */ }
  return c.gate?.isCurrent?.(token) === true;
}

/**
 * Build this frame's scene snapshot (native menu drawMap reads live useData).
 * @param {any} c
 * @param {boolean} scheduledCursorRender
 * @param {boolean} nativeQuickSaveFrame
 * @returns {any}
 */
export function buildSceneForPaint(c, scheduledCursorRender, nativeQuickSaveFrame) {
  const state = hostState(c);
  const session = state.session.session;
  const menuOpen = hostOwner(c, 'nativeMenu')?.isOpen?.() === true;
  const sceneSnap = packIdOf(c) === 1 && scheduledCursorRender && menuOpen
    ? session?.snapshot?.() : state.session.lastSnap;
  return buildSceneState(sceneSnap, {
    // The retiring EventMgr frame returns in gameStep before reaching this
    // paint; a live waiting event owns this remaining world draw.
    nativeEventMap: packIdOf(c) === 1 && sceneSnap?.status === 'waiting'
      && !menuOpen && !nativeQuickSaveFrame,
    deferTimerSample: packIdOf(c) === 1 && scheduledCursorRender,
  }, c);
}

/**
 * Menu-return ordering: KeyPressed changes menu state but does not call
 * native Render, so only a scheduled callback may paint it.
 * @param {any} c
 * @param {number} token
 * @param {boolean} scheduledCursorRender
 * @param {any} nativeMenu
 * @returns {{ proceed: boolean, menuReturnPaint: any }}
 */
export function resolveMenuEntry(c, token, scheduledCursorRender, nativeMenu) {
  const state = hostState(c);
  if (packIdOf(c) !== 1) return { proceed: true, menuReturnPaint: null };
  const wanted = state.menu.menuRepaintWanted;
  const returned = wanted?.returnToRoom === true;
  const currentReturn = returned && wanted.session === state.session.session && wanted.request === state.session.request;
  if (returned && !currentReturn) state.menu.menuRepaintWanted = null;
  if (nativeMenu?.isOpen?.() !== true && !currentReturn) return { proceed: true, menuReturnPaint: null };
  if (!scheduledCursorRender || token !== state.session.request || c.gate?.isCurrent?.(token) !== true) {
    return { proceed: false, menuReturnPaint: null };
  }
  return { proceed: true, menuReturnPaint: currentReturn ? state.menu.menuRepaintWanted : null };
}

/**
 * A single-use birth/textbox paint receipt must still own the wait.
 * @param {any} c
 * @param {number} token
 * @param {any} session
 * @param {any} receipt
 * @returns {boolean}
 */
export function textboxAckAllowsPaint(c, token, session, receipt) {
  const state = hostState(c);
  const ack = session.nativeWaitAck;
  const service = receipt?.service;
  const current = receipt?.session === session && receipt.request === token
    && state.session.request === token && c.gate?.isCurrent?.(token) === true
    && service === session.nativeDialoguePaintReceipt && Boolean(service) && !service.consumed;
  const matches = current && service.textbox === session.dialogue && service.ack === ack
    && service.sequence === session.nativeDialogueServiceCount
    && ack.kind === 'dialogue' && ack.service !== null && session.nativeWaitAckIsCurrent() === true;
  if (!matches) return false;
  service.consumed = true;
  return true;
}

/**
 * GameOver_OnMsgOpen only reserves loader9; prepare its async art now.
 * @param {any} c
 * @param {number} token
 * @param {any} lastSnap
 * @returns {void}
 */
export function prepareTerminalEntry(c, token, lastSnap) {
  const state = hostState(c);
  if (packIdOf(c) !== 1 || lastSnap.wait !== 'gameover') return;
  if (token !== state.session.request || c.gate?.isCurrent?.(token) !== true) return;
  const previousOwner = state.terminal.terminalGo;
  const owner = callLane(c, 'ensureGameOverOwner', { loaderProcess: false });
  if (owner && owner !== previousOwner) owner.lastTick = state.timers.lastTick;
}

/**
 * QuikSave_Render owns its native frame before the ordinary room path.
 * @param {any} c
 * @param {number} token
 * @param {boolean} scheduledCursorRender
 * @param {any} menuReturnPaint
 * @returns {{ proceed: boolean, menuReturnPaint: any, nativeQuickSaveFrame: boolean }}
 */
export function resolveQuickSaveEntry(c, token, scheduledCursorRender, menuReturnPaint) {
  const state = hostState(c);
  const nativeQuickSaveFrame = state.quicksave.quickSaveState?.nativePack1 === true;
  if (!nativeQuickSaveFrame) return { proceed: true, menuReturnPaint, nativeQuickSaveFrame };
  if (!scheduledCursorRender || paintOwnerOf(c).busy() || callLane(c, 'processQuickSaveRender', token) !== true) {
    return { proceed: false, menuReturnPaint, nativeQuickSaveFrame };
  }
  const nextReturn = state.quicksave.quickSaveState ? menuReturnPaint : state.menu.menuRepaintWanted;
  return { proceed: true, menuReturnPaint: nextReturn, nativeQuickSaveFrame };
}

/**
 * PointPressed does not move the cursor; only its next GameFrame_Render
 * consumes that raw coordinate. Incidental redraws never consume input.
 * @param {any} c
 * @param {any} session
 * @param {boolean} scheduledCursorRender
 * @param {boolean} nativeQuickSaveFrame
 * @returns {void}
 */
export function consumeNativeWorldPointEntry(c, session, scheduledCursorRender, nativeQuickSaveFrame) {
  if (!scheduledCursorRender || nativeQuickSaveFrame || !session?.nativeCursorInput) return;
  if (callLane(c, 'quickSaveOwnsInput') === true || paintOwnerOf(c).busy()) return;
  seamFn(c, 'consumeNativeWorldPoint')?.();
}

/**
 * @param {any} c
 * @param {any} session
 * @param {boolean} scheduledCursorRender
 * @returns {void}
 */
export function syncNativeCursorEntry(c, session, scheduledCursorRender) {
  if (!scheduledCursorRender || !session?.nativeCursorInput || paintOwnerOf(c).busy()) return;
  seamFn(c, 'syncNativeCursorMovementMode')?.();
  const state = hostState(c);
  state.session.lastSnap = { ...state.session.lastSnap, nativeCursorInput: session.nativeCursorInput.snapshot() };
}

/**
 * @param {any} c
 * @param {boolean} pack1
 * @param {any} minimap
 * @returns {boolean}
 */
export function titleOrMinimapEntryBlocks(c, pack1, minimap) {
  if (callLane(c, 'nativeTitleReturnOwnsInput') === true) return true;
  return pack1 && minimap?.isOpen?.() === true;
}

/**
 * Incidental callbacks cannot repaint a logically closed acquisition or
 * queued final textbox before its owning scheduled event tick consumes it.
 * @param {any} c
 * @param {number} token
 * @param {any} session
 * @param {any} receipt
 * @param {boolean} pack1
 * @returns {boolean}
 */
export function pendingTextboxEntryBlocks(c, token, session, receipt, pack1) {
  if (!pack1 || session?.hasPendingNativeWaitAck?.() !== true) return false;
  return !textboxAckAllowsPaint(c, token, session, receipt);
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} lastSnap
 * @returns {boolean}
 */
export function terminalEntryBlocks(c, token, lastSnap) {
  if (!lastSnap || (lastSnap.wait !== 'gameover' && lastSnap.wait !== 'credits')) return false;
  prepareTerminalEntry(c, token, lastSnap);
  return true; // terminal owns canvas; preflight never paints
}

/**
 * @param {boolean} pack1
 * @param {any} lastSnap
 * @returns {boolean}
 */
export function loaderOrSkipEntryBlocks(pack1, lastSnap) {
  if (pack1 && lastSnap?.wait === 'loader') return true;
  return lastSnap?.skipping === true;
}

/**
 * @param {any} c
 * @param {number} token
 * @param {boolean} scheduledCursorRender
 * @param {any} nativeMenu
 * @param {boolean} pack1
 * @returns {boolean}
 */
export function quitSaveEntryBlocks(c, token, scheduledCursorRender, nativeMenu, pack1) {
  if (!pack1 || nativeMenu?.isOpen?.() !== true) return false;
  if (!scheduledCursorRender || paintOwnerOf(c).busy()) return true;
  return callLane(c, 'processNativeQuitSaveRender', token) !== true;
}

/**
 * Early frame ownership checks (title/minimap/menu/terminal/quicksave input).
 * @param {any} c
 * @param {number} token
 * @param {any} textboxServiceReceipt
 * @param {boolean} scheduledCursorRender
 * @returns {{ proceed: boolean, menuReturnPaint?: any, nativeQuickSaveFrame?: boolean }}
 */
export function resolveRoomPaintEntry(c, token, textboxServiceReceipt, scheduledCursorRender) {
  const state = hostState(c);
  const nativeMenu = hostOwner(c, 'nativeMenu');
  const pack1 = packIdOf(c) === 1;
  if (titleOrMinimapEntryBlocks(c, pack1, hostOwner(c, 'minimapController'))) return { proceed: false };
  const menuEntry = resolveMenuEntry(c, token, scheduledCursorRender, nativeMenu);
  if (!menuEntry.proceed) return { proceed: false };
  const session = state.session.session;
  if (pendingTextboxEntryBlocks(c, token, session, textboxServiceReceipt, pack1)) return { proceed: false };
  const lastSnap = state.session.lastSnap;
  if (terminalEntryBlocks(c, token, lastSnap)) return { proceed: false };
  if (loaderOrSkipEntryBlocks(pack1, lastSnap)) return { proceed: false };
  const quick = resolveQuickSaveEntry(c, token, scheduledCursorRender, menuEntry.menuReturnPaint);
  if (!quick.proceed) return { proceed: false };
  if (quitSaveEntryBlocks(c, token, scheduledCursorRender, nativeMenu, pack1)) return { proceed: false };
  consumeNativeWorldPointEntry(c, session, scheduledCursorRender, quick.nativeQuickSaveFrame);
  syncNativeCursorEntry(c, session, scheduledCursorRender);
  return { proceed: true, menuReturnPaint: quick.menuReturnPaint, nativeQuickSaveFrame: quick.nativeQuickSaveFrame };
}

/**
 * @param {any} c
 * @param {any} options
 * @returns {any}
 */
export function createRoomPaintContext(c, options) {
  return {
    c,
    token: options.token,
    scheduledCursorRender: options.scheduledCursorRender,
    menuHolds: options.menuHolds,
    menuReturnPaint: options.menuReturnPaint,
    nativeQuickSaveFrame: options.nativeQuickSaveFrame,
    paintedSession: options.paintedSession,
    sceneState: options.sceneState,
    roomTimerPaint: options.roomTimerPaint,
    quickHolds: options.quickHolds,
    quickAtPaint: options.quickAtPaint,
    cursorPaint: options.cursorPaint,
    paintedFace: options.paintedFace,
    paintedAdvances: options.paintedAdvances,
    paintedMapEffect: options.paintedMapEffect,
    cursorDispatchedInMap: false,
    cursorMenuCloseEpoch: null,
    cursorMenuDispatchedEvent: false,
    cursorDispatchedQuickSave: false,
    cursorHeldQuickSaveConfirm: false,
    acquireCommittedInCommit: false,
  };
}
