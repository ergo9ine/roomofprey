// @ts-check
/**
 * Pack-2 host input router — Idle/repaint pen, room paint audit, deferred title banner and movie-skip arm.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { applyRoP2Patch } from '../../domain/patches/policy.js';
import { rop2SkyIgnoresHash } from '../../domain/sky.js';
import {
  isRop2RendererImageError,
  readRop2ScenePaintRetryGate,
  readRop2SceneRetryScope,
  readRop2WallMs,
  recordRop2ScenePaintFailure,
  syncRop2ScenePaintRetry,
} from '../state.js';
import { resetRop2DialoguePaging, syncRoP2DialoguePaging } from './dialogue.js';

/**
 * @param {any} c
 * @returns {void}
 */
export function syncRoP2IdleNavCursor(c) {
  if (c.rop2WorldNavStale()) c.rop2ResetWorldNav();
  const nav = c.state.world.nav;
  if (!nav) return;
  const at = nav.cursor;
  const cam = nav.camera;
  if (c.state.world.navPublished !== `${nav.mapId}:${at.x}:${at.y}:${cam.x}:${cam.y}`) {
    c.rop2PublishNavCursor(nav);
  }
}

/**
 * [p2-F5] renamed rop2RepaintAfterTap -> rop2RepaintNow: the pump-facing name
 * is the chain wrapper (frame-loop); this is the single actual paint body.
 * @param {any} c
 * @param {{ scheduled?: boolean }} [opts]
 * @returns {Promise<any>}
 */
export async function rop2RepaintNow(c, opts = undefined) {
  const scheduled = Boolean(opts && opts.scheduled);
  const rop2 = c.rop2;
  // While the menu owns the screen its frame owns every repaint.
  const enteredEventBeforeMenu = rop2.paintingEnteredEventBeforeMenu === true;
  if (!enteredEventBeforeMenu) {
    if (rop2.menuLoading) return rop2.session.snapshot();
    if (c.state.menu.active.isOpen()) { await c.renderRoP2MenuFrame({ scheduled }); return rop2.session.snapshot(); }
  }
  const snap = rop2.session.snapshot();
  // Direct callers bypassing the serialized queue still honor the backoff;
  // queued callers are gated in frame-loop before this body ever runs.
  if (readRop2ScenePaintRetryGate(c, snap).wait) {
    c.paintRop2SceneRetryPopup?.({ snap });
    return snap;
  }
  // S11-05 / S03-01 / S15-01-RF2: render-owned event and QuikSave trigger
  // frames keep the GameFrame owner and hold the EventMgr layers.
  const renderOwnedEvent = c.state.world.renderOwnedEventPending === true;
  const quikSaveFrameHold = !renderOwnedEvent && c.state.save.worldSavePopupFrame === true;
  const deferEventLayer = renderOwnedEvent || quikSaveFrameHold;
  if (!deferEventLayer && deferRop2RepaintForWait(c, snap)) return snap;
  const room = await paintRop2RepaintRoom(c, snap, deferEventLayer);
  await paintRop2RepaintEventLayer(c, snap, room, deferEventLayer, quikSaveFrameHold);
  if (enteredEventBeforeMenu) rop2.paintingEnteredEventBeforeMenu = false;
  // S04-05: apply held PTone over the full frame (after dialogue/chrome/HUD).
  if (!deferEventLayer && rop2?.paintPTone) rop2.paintPTone();
  return snap;
}

/** Deferred primeLoadedScene: always caught. @param {any} c @param {any} snap @returns {void} */
export function runRop2PrimeLoadedScene(c, snap) {
  const scope = readRop2SceneRetryScope(c, snap);
  const gate = c.gate ?? null;
  const token = c.token;
  const prime = c.rop2?.primeLoadedScene?.();
  if (!prime || typeof prime.then !== 'function') return;
  const isCurrentPrimeScope = () => {
    if (gate && !gate.isCurrent(token)) return false;
    if (c.gate && !c.gate.isCurrent(c.token)) return false;
    const live = readRop2SceneRetryScope(c);
    return live.session === scope.session && live.gameStarted === scope.gameStarted
      && (scope.sceneId === null || live.sceneId === null || live.sceneId === scope.sceneId)
      && (scope.loaderGen === null || live.loaderGen === null || live.loaderGen === scope.loaderGen);
  };
  void prime.then(
    // Art is back: retry due now; host error clears after actual paint.
    () => { if (!isCurrentPrimeScope()) return; const cur = syncRop2ScenePaintRetry(c, snap); if (cur) cur.nextRetryAt = readRop2WallMs(c); },
    /** @param {any} error */ (error) => {
      if (!isCurrentPrimeScope()) return;
      if (isRop2RendererImageError(error)) {
        recordRop2ScenePaintFailure(c, snap, error);
        c.paintRop2SceneRetryPopup?.({ snap });
      } else if (c.canvas?.dataset) c.canvas.dataset.rop2HostError = String(error?.message ?? error);
    },
  );
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {boolean}
 */
export function deferRop2RepaintForWait(c, snap) {
  if (snap.wait === 'minigame') return true;
  if (rop2SkipHolding(c, snap)) return true;
  if (snap.wait === 'loader' && (snap.pendingLoader?.reason ?? c.rop2.session?.pendingLoader?.reason) === 'minigame-exit') return true;
  if (snap.op21HandoffFrame === true) {
    // S01-V01 / S07-V02: EventMgr_Render @ 0x3fb64 exits before DM_FillRect /
    // Map_drawMap (@ 0x3fbb4..@ 0x3fbb8), preserving the preceding picture.
    if (!snap.error) runRop2PrimeLoadedScene(c, snap);
    return true;
  }
  if (!(c.rop2.eventRetiredToIdleThisSlice === true && !snap.error && snap.wait === null
    && (snap.queue?.length ?? 0) === 0)) return false;
  // S21-11: the returning slice keeps the previous EventMgr framebuffer.
  runRop2PrimeLoadedScene(c, snap);
  return true;
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {boolean}
 */
export function rop2SkipHolding(c, snap) {
  if ((snap.pendingMinigame ?? c.rop2.session?.pendingMinigame) == null) return false;
  return snap.skipping === true || c.rop2.session?.skipping === true;
}

/**
 * QuickMenu_Render @ 0x70bfc REPLACES GameFrame_Render: while the element owns
 * the frame the room paints the map underlay with no HUD layers.
 * @param {any} c
 * @param {any} snap
 * @param {boolean} deferEventLayer
 * @returns {Promise<any>}
 */
export async function paintRop2RepaintRoom(c, snap, deferEventLayer) {
  if (snap.error) return null;
  const shouldDeferBanner = () => {
    if (deferEventLayer || snap.error) return false;
    if (snap.wait === 'dialogue' && snap.dialogue) return true;
    const isSelect = snap.wait === 'select' || (snap.dialogue?.fromSelect === true && snap.dialogue?.closed !== true);
    return Boolean(isSelect && snap.dialogue && typeof snap.dialogue.rawText === 'string');
  };
  const room = await c.rop2.renderRoom({
    gameFrame: !c.state.qm.active?.open,
    ptone: false,
    frameOwnerHold: deferEventLayer,
    deferTitleBanner: shouldDeferBanner(),
  });
  if (!room) return room;
  syncRop2RoomPen(c, room);
  c.state.session.host?.select?.invalidate();
  c.state.session.host?.acquisition?.invalidate?.();
  c.publishRop2BandAudit(room);
  // The drain used to publish these once; live play republishes them every
  // repaint (the first-room case reads markers + map).
  c.canvas.dataset.rop2Markers = String(room.spritesDrawn);
  c.canvas.dataset.rop2Sprites = String(room.spritesDrawn);
  c.canvas.dataset.rop2Parts = String(room.partsDrawn);
  c.canvas.dataset.rop2Map = String(snap.mapId);
  publishRop2RoomPaintAudit(c, room);
  return room;
}

/**
 * @param {any} c
 * @param {any} room
 * @returns {void}
 */
export function publishRop2RoomPaintAudit(c, room) {
  try {
    // [tick-fix] inspect-only audit of what the room pass painted.
    c.canvas.dataset.rop2RoomPaint = JSON.stringify({
      mapId: room.mapId, sprites: room.spritesDrawn, parts: room.partsDrawn, bgW: room.bgW, bgH: room.bgH,
      mapDeleted: room.mapDeleted, mapFade: room.mapFade, camFx: room.camFx, fx: room.fx, cells: room.cellsAdvanced,
      cursor: room.cursor ?? null,
    });
  } catch { /* expected: inspect only */ }
}

/**
 * GameFrame_drawUIBack @ 0x444fc (non-hero actor badge) / Map_drawMapTitle
 * at 0x5e614 leave white (_fontColor @ 0xa18ac).
 * @param {any} c
 * @param {any} target
 * @returns {void}
 */
export function syncRop2RoomPen(c, target) {
  const pen = c.state.session.hfPen;
  if (!pen || !target) return;
  if (!target.actorBadge && !target.title?.images?.some(/** @param {any} img */ (img) => img.kind === 'text')) return;
  pen.color = '#ffffff';
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {any} room
 * @param {boolean} deferEventLayer
 * @param {boolean} quikSaveFrameHold
 * @returns {Promise<void>}
 */
export async function paintRop2RepaintEventLayer(c, snap, room, deferEventLayer, quikSaveFrameHold) {
  if (!deferEventLayer && !snap.error && snap.wait === 'dialogue' && snap.dialogue) {
    await paintRop2DialogueHold(c, snap);
  } else {
    paintRop2DialogueIdleOrSelect(c, snap, deferEventLayer);
  }
  if (snap.wait === null && snap.selectRetiredThisFrame !== true && !snap.error && (snap.queue?.length ?? 0) === 0) {
    if (typeof syncRoP2IdleNavCursor === 'function') syncRoP2IdleNavCursor(c);
    c.canvas.dataset.rop2State = 'idle';
  }
  flushRop2DeferredTitleBanner(c, room, deferEventLayer);
  if (c.state.session.gameStarted && !c.state.mini.active && (!c.state.menu.active.isOpen() || c.rop2.paintingEnteredEventBeforeMenu)) {
    // The GameFrame pass still owns drawTimer @ 0x45880; select/popup/quicksave/
    // quickmenu belong to the EventMgr layer installed by the dispatch.
    if (deferEventLayer) {
      c.paintRop2RoomTimerHud(true);
      if (quikSaveFrameHold) c.paintRop2WorldSavePopupHud();
    } else {
      c.paintRop2Overlays();
    }
  }
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {Promise<void>}
 */
export async function paintRop2DialogueHold(c, snap) {
  syncRoP2DialoguePaging(c, snap);
  await c.rop2.ensureDialogueArt(snap.dialogue);
  const painted = c.rop2.paintDialogue(snap.dialogue.rawText, { page: c.state.dialogue.pageIndex });
  // ORIGINAL-BUG P2-S01-R4-01: HF text draw does not reset the global HF pen
  // (_fontColor @ 0xa18ac), leaking dialogue escapes to later unpainted menus.
  applyRop2EventTextPenBoundary(c, painted);
  c.canvas.dataset.rop2DialogueState = 'held';
  try { c.canvas.dataset.rop2DialogueRevealState = JSON.stringify(c.rop2.dialogueRevealState?.() ?? null); } catch { /* expected: observation only */ }
  c.canvas.dataset.rop2DialogueText = String(snap.dialogue.rawText ?? '');
  c.canvas.dataset.rop2DialoguePage = String(painted.pageIndex ?? 0);
  c.canvas.dataset.rop2DialoguePages = String(painted.pageCount ?? 1);
  c.canvas.dataset.rop2DialogueHasMore = painted.hasMore ? '1' : '0';
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {boolean} deferEventLayer
 * @returns {void}
 */
export function paintRop2DialogueIdleOrSelect(c, snap, deferEventLayer) {
  resetRop2DialoguePaging(c);
  c.canvas.dataset.rop2DialogueState = snap.wait === null ? 'idle' : `wait:${snap.wait}`;
  // EventMgr_Render @ 0x3fbec-0x3fc04: a select popup keeps its BODY textbox
  // (EventMgr_setSelect @ 0x3c710 setTextBox(op[1], 0)); drawText runs BEFORE
  // drawSelect — the question box sits under the bars painted next.
  const selectBody = !deferEventLayer && !snap.error
    && (snap.wait === 'select' || (snap.dialogue?.fromSelect === true && snap.dialogue?.closed !== true))
    && snap.dialogue && typeof snap.dialogue.rawText === 'string';
  if (selectBody) {
    paintRop2SelectBody(c, snap);
    return;
  }
  if (snap.wait !== 'select') c.canvas.dataset.rop2SelectBody = '';
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {void}
 */
export function paintRop2SelectBody(c, snap) {
  const body = c.rop2.paintDialogue(snap.dialogue.rawText);
  applyRop2EventTextPenBoundary(c, body);
  c.canvas.dataset.rop2SelectBody = JSON.stringify({ drawn: body.drawn, flag: body.flag, chrome: body.chrome?.owner ?? null });
}

/**
 * @param {any} c
 * @param {any} drawnObj
 * @returns {void}
 */
export function applyRop2EventTextPenBoundary(c, drawnObj) {
  const pen = c.state.session.hfPen;
  if (!pen || !drawnObj) return;
  if (!(drawnObj.drawn > 0 || drawnObj.penColor)) return;
  const penColor = drawnObj.penColor ?? '#ffffff';
  const resetPen = penColor !== '#ffffff' && Boolean(c.patchPolicy)
    && applyRoP2Patch(c.patchPolicy, 'ROP2-B21', 'EventMgr_drawText:reset-global-pen-boundary', { prevPen: penColor });
  pen.color = resetPen ? '#ffffff' : penColor;
}

/**
 * @param {any} c
 * @param {any} room
 * @param {boolean} deferEventLayer
 * @returns {void}
 */
export function flushRop2DeferredTitleBanner(c, room, deferEventLayer) {
  if (deferEventLayer || !room?.deferredTitleBanner) return;
  const bannerRes = room.deferredTitleBanner();
  if (bannerRes?.title) syncRop2RoomPen(c, { title: bannerRes.title });
}

/**
 * EventMgr_KeyPressed '#' arm (@ 0x3d378-@ 0x3d398): over a popup
 * closeEvtPopup, else `[em+0x17] := 1`, the movie skip.
 * @param {any} c
 * @param {any} snap
 * @returns {Promise<string>}
 */
export async function rop2MovieSkipArm(c, snap) {
  // EventMgr_KeyPressed: '#' while the op25 sky is loaded never sets the movie
  // skip — phases 0..2 return from the head gate (@ 0x3d2d0-0x3d358), and at
  // phase 3 the '#' arm's own [ev+0x4e0] check refuses the store.
  if (rop2SkyIgnoresHash(c.rop2.session?.sky)) return 'consume-sky';
  if (snap.wait === 'dialogue') resetRop2DialoguePaging(c);
  // Native '#' arms _bSkipEvent (@ 0x3d398) without ticking opcodes; each
  // scheduled 50ms frame services one movie batch.
  c.rop2.session.setSkipEvent(true);
  c.canvas.dataset.rop2SkipDrain = JSON.stringify({ steps: 0, wait: snap.wait, idle: false });
  c.canvas.dataset.rop2DialogueState = 'skipping';
  return 'start-skip';
}
