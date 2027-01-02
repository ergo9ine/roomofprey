// @ts-check
/**
 * Pack-2 host input router.
 *
 * The dialogue page walk, the single repaint body, softkey/logical tap
 * routing, the deferred load-gate input FIFO, the main keydown/keyup owners,
 * the blur key release and the notebook DOM controls. Extracted from
 * `src/packs/rop2/index.js` lines 7666-9168; every ARM `@ 0x...` provenance
 * comment and `canvas.dataset.rop2*` key is preserved.
 */

import { ROP2_HUD_DESCRIPTOR, hitTestRoP2IdleBottom, isPointInRoP2Zone } from '../../../platform/classic/native-hud.js';
import { isEditableKeyTarget } from '../../../runtime/shell.js';
import { installRoP2DefaultFrameRate } from '../domain/cadence.js';
import { applyRoP2Patch } from '../domain/patches/policy.js';
import { rop2SkyIgnoresHash } from '../domain/sky.js';
import { rop2TextBoxWrapWidth } from '../presentation/render/text.js';
import { rop2QuickMenuTap } from '../presentation/ui/quick-menu.js';
import {
  rop2GameFrameKeyPressed,
  rop2GameFrameKeyProcTail,
  rop2MiniGameKeyPressed,
  rop2SetTouchPoint,
  rop2TakeTouchPoint,
} from '../presentation/ui/key-latch.js';
import {
  ROP2_KEY,
  ROP2_NOKEY,
  rop2KeyIntent,
  rop2NativeKeyForBrowserKey,
} from '../presentation/ui/keys.js';
import { rop2DialoguePageView } from './boot.js';
import { closeRoP2Notebook, openRoP2Notebook } from './inspect-console.js';
import {
  isRop2RendererImageError,
  readRop2ScenePaintRetryGate,
  readRop2SceneRetryScope,
  readRop2WallMs,
  recordRop2ScenePaintFailure,
  releaseRop2MenuSndCue,
  shouldSkipKeyReleaseOnBlur,
  syncRop2ScenePaintRetry,
} from './state.js';

/**
 * @param {any} c
 * @returns {any}
 */
function readRop2Hud(c) {
  return c.rop2Hud ?? c.GAME_PACK?.hud ?? ROP2_HUD_DESCRIPTOR;
}

/**
 * @param {any} c
 * @returns {any}
 */
function readRop2InputPolicy(c) {
  return c.patchPolicy ?? { isEnabled: () => false, patchFired: () => {} };
}

/**
 * MainFrame_setTouchPoint @ 0x5be18 through the DI seam: a host may replace
 * `c.setTouchPoint` (drop/observe presses); otherwise the production latch.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @param {any} opts
 * @returns {boolean}
 */
function latchRop2TouchPoint(c, lx, ly, opts) {
  return (c.setTouchPoint ?? rop2SetTouchPoint)(c.state.input.keyLatch, lx, ly, opts);
}

/**
 * The VM publishes ONE dialogue wait per string and knows nothing of pages;
 * the host owns the page turn, keyed to the live dialogue text.
 * @param {any} snap
 * @returns {string | null}
 */
function rop2DialogueKey(snap) {
  const d = snap?.dialogue;
  return d ? `${snap.mapId}:${d.mode}:${d.textId}` : null;
}

/**
 * @param {any} c
 * @returns {void}
 */
function resetRop2DialoguePaging(c) {
  c.state.dialogue.key = null;
  c.state.dialogue.pageIndex = 0;
  c.state.dialogue.pageCount = 0;
  c.state.dialogue.hasMore = false;
}

/**
 * Resolve (and cache) the live dialogue's page view; a null view means no
 * pageable text (the painter draws its textMissing diagnostic).
 * @param {any} c
 * @param {any} snap
 * @returns {any}
 */
function syncRoP2DialoguePaging(c, snap) {
  const key = rop2DialogueKey(snap);
  if (!key) { resetRop2DialoguePaging(c); return null; }
  if (c.state.dialogue.key !== key) {
    c.state.dialogue.key = key;
    c.state.dialogue.pageIndex = 0;
    c.state.dialogue.pageCount = 0;
    c.state.dialogue.hasMore = false;
  }
  // D3 (sweep-dialogue-select): the page walk must match the PAINTER's
  // paging — thread the live opcode + mode and the LIVE device width through
  // the +0xa8 budget / +0xa0 wrap ladder.
  const view = rop2DialoguePageView(snap.dialogue.rawText, c.state.dialogue.pageIndex, {
    op: snap.dialogue.opcode,
    mode: snap.dialogue.mode,
    width: rop2TextBoxWrapWidth(snap.dialogue.opcode, { mode: snap.dialogue.mode, lcdW: c.canvas.width }),
  });
  if (!view) return null;
  // The live native box (boot) owns the page walk (+0x80/+0xbf); the layout
  // view is only the fallback observation before it is armed.
  const st = c.rop2.dialogueRevealState();
  c.state.dialogue.pageIndex = st.armed ? st.page : view.pageIndex;
  c.state.dialogue.pageCount = st.armed ? st.pageCount : view.pageCount;
  c.state.dialogue.hasMore = st.armed ? st.page < st.pageCount - 1 : view.hasMore;
  return view;
}

/**
 * One OK tap over a dialogue: turn the page while one remains, else ask the
 * VM to advance (native EventMgr_keyPressedInTextBox closes only at the whole
 * string). Never skips to the end, never closes early.
 * @param {any} c
 * @returns {'none'|'skipping'|'reveal'|'page'|'close'}
 */
function rop2AdvanceDialogueTap(c) {
  const session = c.rop2.session;
  const live = session.snapshot();
  if (live.wait !== 'dialogue' || !live.dialogue) return 'none';
  if (live.skipping === true) return 'skipping'; // keys ignored while skip holds
  // [p2-F5] F2 hunk — OK-to-complete the typing (EventMgr_keyPressedInTextBox
  // @ 0x3d230: while isProceedTalk @ 0x39598 == (+0x88 < +0x8c) the FIRST OK
  // jumps +0x88 to +0x8c and is SWALLOWED — no page turn, no close).
  if (c.rop2.completeDialogueReveal() === 'reveal') {
    c.canvas.dataset.rop2DialogueKey = String(c.rop2.dialogueRevealState().lastKey);
    c.canvas.dataset.rop2DialogueReveal = 'completed';
    return 'reveal';
  }
  const view = syncRoP2DialoguePaging(c, live);
  // EventMgr_keyPressedInTextBox @ 0x3d23c-@ 0x3d28c: +0x80 += +0x88 and
  // re-measure ('page'), or initTextBox at the string end ('close').
  if (c.rop2.turnDialoguePage() === 'page') {
    const st = c.rop2.dialogueRevealState();
    c.state.dialogue.pageIndex = st.page;
    c.state.dialogue.pageCount = st.pageCount ?? view?.pageCount ?? 0;
    c.state.dialogue.hasMore = st.page < (st.pageCount ?? 0) - 1;
    c.canvas.dataset.rop2DialogueKey = 'page';
    c.canvas.dataset.rop2DialogueTurn = `${c.state.dialogue.pageIndex + 1}/${c.state.dialogue.pageCount}`;
    return 'page';
  }
  c.canvas.dataset.rop2DialogueKey = 'close';
  // [S01-01] EventMgr_keyPressedInTextBox @ 0x3d1f8 -> initTextBox @ 0x3a3b8
  // clears the manual textbox only; script continuation resumes on the
  // scheduled event frame.
  if (typeof session.requestDialogueAdvance === 'function') session.requestDialogueAdvance(() => true);
  else session.advanceDialogue();
  // S21-13: EventMgr_setTextScript op38 calls EventMgr_loadImage @ 0x3e4f8
  // synchronously before installing the textbox @ 0x3e51c.
  try { c.rop2.noteDialogueArt?.(session.snapshot()); } catch { /* expected: art bookkeeping */ }
  try { c.rop2.primeFrameArt?.(); } catch { /* expected: art bookkeeping */ }
  if (session.wait === 'delay') c.state.frame.prevWait = null;
  resetRop2DialoguePaging(c);
  return 'close';
}

/**
 * @param {any} c
 * @returns {void}
 */
function syncRoP2IdleNavCursor(c) {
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
async function rop2RepaintNow(c, opts = undefined) {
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
function runRop2PrimeLoadedScene(c, snap) {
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
function deferRop2RepaintForWait(c, snap) {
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
function rop2SkipHolding(c, snap) {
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
async function paintRop2RepaintRoom(c, snap, deferEventLayer) {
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
function publishRop2RoomPaintAudit(c, room) {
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
function syncRop2RoomPen(c, target) {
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
async function paintRop2RepaintEventLayer(c, snap, room, deferEventLayer, quikSaveFrameHold) {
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
async function paintRop2DialogueHold(c, snap) {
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
function paintRop2DialogueIdleOrSelect(c, snap, deferEventLayer) {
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
function paintRop2SelectBody(c, snap) {
  const body = c.rop2.paintDialogue(snap.dialogue.rawText);
  applyRop2EventTextPenBoundary(c, body);
  c.canvas.dataset.rop2SelectBody = JSON.stringify({ drawn: body.drawn, flag: body.flag, chrome: body.chrome?.owner ?? null });
}

/**
 * @param {any} c
 * @param {any} drawnObj
 * @returns {void}
 */
function applyRop2EventTextPenBoundary(c, drawnObj) {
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
function flushRop2DeferredTitleBanner(c, room, deferEventLayer) {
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
async function rop2MovieSkipArm(c, snap) {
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

/**
 * @param {any} c
 * @param {PointerEvent} event
 * @returns {Promise<void>}
 */
async function handleRoP2SoftkeyTap(c, event) {
  const p = c.eventLogicalPoint(event);
  if (!p) return;
  await routeRoP2LogicalTap(c, p.x, p.y);
}

/**
 * An EventMgr-owned tap on the frame that consumes it: the press only stored
 * the point (MainFrame_setTouchPoint @ 0x5be18) and EventMgr_Render's
 * EventMgr_checkTouchPoint @ 0x3fcb8 reads it at the head of the NEXT frame.
 * @param {any} c
 * @param {any} snap
 * @returns {boolean}
 */
function rop2EventOwnsTouch(c, snap) {
  if (!snap || snap.error) return false;
  if (snap.wait === 'select' || snap.wait === 'popup' || snap.selectRetiredThisFrame === true) return true;
  if (snap.wait === 'loader'
    && (snap.pendingLoader?.reason ?? c.rop2.session?.pendingLoader?.reason) === 'minigame-exit') {
    return false;
  }
  if (snap.wait === 'minigame') return false;
  if (snap.wait === 'credits' || snap.wait === 'gameover') {
    return rop2TerminalOwnsTouch(c, snap);
  }
  return snap.skipping === true || snap.wait !== null || (snap.queue?.length ?? 0) > 0;
}

/**
 * S17-R3-02: the terminal adapters stage the logical resolve one frame; the
 * painted retirement frame still belongs to EventMgr (game-over ids 3..9 are
 * the exception: LoadFrame_SetElementFunc installs MainFrame_Null).
 * @param {any} c
 * @param {any} snap
 * @returns {boolean}
 */
function rop2TerminalOwnsTouch(c, snap) {
  if (snap.wait === 'credits') {
    const status = c.state.session.host?.credits?.status?.();
    return status?.inputRetired === true;
  }
  if (snap.wait !== 'gameover') return false;
  const st = c.state.session.host?.gameover?.status?.();
  if (st?.inputRetired !== true) return false;
  const id = st?.endingId;
  return !(Number.isInteger(id) && id >= 3 && id <= 9);
}

/**
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {Promise<string>}
 */
async function rop2EventTouchFrame(c, lx, ly) {
  const session = c.rop2.session;
  let snap;
  try { snap = session.snapshot(); } catch { return 'event:touch-stale'; }
  // The frame is no longer an EventMgr frame (the event ended between the
  // press and this frame): the point is spent.
  if (!rop2EventOwnsTouch(c, snap)) return 'event:touch-stale';
  if (snap.wait === 'select') {
    // The op64/65 SELECT BOX owns input: real row hit-test + two-tap confirm
    // + back zone through the select adapter.
    return `select:${c.state.session.host.select.handlePointer(lx, ly) ?? 'none'}`;
  }
  if (snap.wait === 'popup') return touchRop2EventPopup(c, snap, lx, ly);
  if (snap.skipping === true) return 'consume-skipping';
  return touchRop2EventOwner(c, snap, lx, ly);
}

/**
 * ACQUISITION popup: its own gate dismisses; the left '*' softkey stays
 * rejected while it owns input (EventMgr 0x37914).
 * @param {any} c
 * @param {any} snap
 * @param {number} lx
 * @param {number} ly
 * @returns {Promise<string>}
 */
async function touchRop2EventPopup(c, snap, lx, ly) {
  const hudEvent = readRop2EventHud(c);
  if (isPointInRoP2Zone(hudEvent.left, lx, ly)) return 'consume-left';
  const verdict = `popup:${c.state.session.host.acquisition.handlePointer(lx, ly) ?? 'none'}`;
  await c.rop2RepaintAfterTap();
  return verdict;
}

/**
 * @param {any} c
 * @returns {any}
 */
function readRop2EventHud(c) {
  const rop2Hud = readRop2Hud(c);
  return typeof rop2Hud.eventZonesOf === 'function'
    ? rop2Hud.eventZonesOf(c.canvas.width, c.canvas.height)
    : rop2Hud.eventZones;
}

/**
 * A queued-script frame (wait===null, funcQueue non-empty) still belongs to
 * the EventMgr owner (EventMgr_tickEvent @ 0x3fa3c returns BUSY).
 * @param {any} c
 * @param {any} snap
 * @param {number} lx
 * @param {number} ly
 * @returns {Promise<string>}
 */
async function touchRop2EventOwner(c, snap, lx, ly) {
  const hudEvent = readRop2EventHud(c);
  const eventOwned = snap.wait !== null || (snap.queue?.length ?? 0) > 0 || snap.selectRetiredThisFrame === true;
  if (!eventOwned) return 'consume-fade';
  if (isPointInRoP2Zone(hudEvent.right, lx, ly)) {
    // MainFrame_checkPointSoftKey2 @ 0x5bb80 posts '#' (0x23) — the same
    // EventMgr_KeyPressed arm the '#' phone key takes.
    return c.rop2MovieSkipArm(snap);
  }
  if (isPointInRoP2Zone(hudEvent.left, lx, ly)) return 'consume-left'; // '*' rejected under an event
  return touchRop2EventCenter(c, snap, lx, ly);
}

/**
 * OK tap outside both zones (-5 @ 0x39b74): advance ONE dialogue PAGE.
 * @param {any} c
 * @param {any} snap
 * @param {number} lx
 * @param {number} ly
 * @returns {Promise<string>}
 */
async function touchRop2EventCenter(c, snap, lx, ly) {
  const session = c.rop2.session;
  if (snap.wait === 'dialogue') {
    // [p2-F5] F2 hunk: 'reveal' = the OK was swallowed by the typing.
    const verdict = mapRop2DialogueTapVerdict(c.rop2AdvanceDialogueTap());
    await c.rop2RepaintAfterTap();
    return verdict;
  }
  if (snap.dialogue?.fromSelect === true && snap.dialogue?.closed !== true) {
    const verdict = mapRop2DialogueTapVerdict(c.rop2.keyRetainedSelectBox?.({ afterProcess: true }));
    await c.rop2RepaintAfterTap();
    return verdict;
  }
  if (snap.wait === 'delay') {
    // EventMgr_KeyPressed @ 0x3d3f8-0x3d410 zeroes a running op10 delay.
    session.cutDelay();
    return 'cut-delay';
  }
  if (snap.wait === 'title') {
    // [S05-07] During the op48 title wait a tap off the softkeys posts OK (-5),
    // which does nothing in EventMgr_KeyPressed; record the refusal.
    c.rop2PublishWorldGate('banner');
    c.canvas.dataset.rop2WorldTap = JSON.stringify({ x: lx, y: ly, type: 'consume-gated', reason: 'banner', mapId: session.mapId });
    c.canvas.dataset.rop2WorldVerb = 'refused:banner';
    return 'consume-gated:banner';
  }
  // Any other event wait (fade/camera/queued frame): the posted OK finds no
  // talk box, popup or delay — nothing changes; the pump drives the fade.
  return 'consume-fade';
}

/**
 * @param {string} tap
 * @returns {string}
 */
function mapRop2DialogueTapVerdict(tap) {
  if (tap === 'page') return 'advance-page';
  if (tap === 'reveal') return 'advance-reveal';
  return 'advance';
}

/**
 * The pump's frame head: consume the pending EventMgr touch.
 * @param {any} c
 * @returns {void}
 */
function rop2EventTouchFrameHead(c) {
  // S17-R3-04: QuikSave_Render @ 0x465e4 runs ProcessSave @ 0x465f0 BEFORE its
  // EventMgr_Render @ 0x4667c head consumes the parked point (@ 0x3fcb8), so a
  // collection-save point must survive this generic head.
  if (!c.state.session.gameStarted || c.state.mini.active || c.state.menu.active.isOpen()) return;
  if (c.state.qm.active?.open || c.state.save.worldSaveStep !== 0 || c.state.save.collSaveStep !== 0) return;
  if (c.rop2.menuLoading) return;
  let snap;
  try { snap = c.rop2.session.snapshot(); } catch { return; }
  if (!rop2EventOwnsTouch(c, snap)) return;
  if (syncRop2ScenePaintRetry(c, snap)) return;
  const t = rop2TakeTouchPoint(c.state.input.keyLatch);
  if (!t) return;
  // S21-V02: timerCB @ 0x68c80 runs MainFrame_Process @ 0x5bf9c before
  // EventMgr_Render consumes pending touches @ 0x3fcb8.
  try { c.rop2.session?.preStepMainFrameForEventSlice?.(); } catch { /* expected: observation-only counter */ }
  void c.rop2EventTouchFrame(t.x, t.y)
    .then(/** @param {any} v */ (v) => {
      c.canvas.dataset.rop2SoftkeyTap = `${t.x},${t.y}:${v}`;
      c.canvas.dataset.rop2TapSeq = String((Number(c.canvas.dataset.rop2TapSeq) || 0) + 1);
    })
    .catch(/** @param {any} error */ (error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); });
}

/**
 * The pump's frame head: consume the pending GameFrame world touch (S05-01).
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {any}
 */
function rop2WorldTouchFrame(c, lx, ly) {
  const lcd = { lcdW: c.canvas?.width || 240, lcdH: c.canvas?.height || 400 };
  const hit = hitTestRoP2IdleBottom(lx, ly, readRop2Hud(c), { situOn: c.rop2SituOn(), ...lcd });
  if (!hit) return c.handleRop2WorldTap(lx, ly);
  // Native GameFrame_selectQuickMenu @ 0x42cbc and checkTouchPoint @ 0x42e5c:
  // bottom-row touches post native keys through MainFrame_KeyPressed.
  const nativeKey = hit.key === 'CLR'
    ? ROP2_KEY.CLR
    : (hit.key === '*' ? ROP2_KEY.STAR : (0x30 + Number(hit.key)));
  const latched = rop2GameFrameKeyPressed(c.state.input.keyLatch, nativeKey, readRop2WallMs(c), readRop2WallMs(c));
  const verdict = latched ? `touch-key:${hit.key}` : 'consume-latch-busy';
  c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${verdict}`;
  c.canvas.dataset.rop2TapSeq = String((Number(c.canvas.dataset.rop2TapSeq) || 0) + 1);
  return verdict;
}

/**
 * @param {any} c
 * @returns {void}
 */
function rop2WorldTouchFrameHead(c) {
  // S21-19 / S22-11: QuikSave_Render @ 0x465e4 owns touch while collection save
  // stands (even when EventMgr wait is null), so parked points reach rop2SaveTouchFrameHead.
  if (!c.state.session.gameStarted || c.state.mini.active || c.state.menu.active.isOpen()) return;
  if (c.state.qm.active?.open || c.state.save.worldSaveStep !== 0 || c.state.save.collSaveStep !== 0 || c.rop2.menuLoading) return;
  let snap;
  try { snap = c.rop2.session.snapshot(); } catch { return; }
  if (snap.wait !== null || (snap.queue?.length ?? 0) > 0) return;
  if (c.rop2.isScenePaintPending?.() === true || syncRop2ScenePaintRetry(c, snap)) return;
  const t = rop2TakeTouchPoint(c.state.input.keyLatch);
  if (!t) return;
  try {
    const wasIdleLatch = c.state.input.keyLatch.code === ROP2_NOKEY;
    const res = c.rop2WorldTouchFrame(t.x, t.y);
    if (!res || typeof res.then !== 'function') return;
    // Spend touch-posted -5 immediately; leaving -5 latched would trigger a
    // duplicate rop2IdlePressOk() -> 'key:OK:world:ok-latched' in this same
    // frame's KeyProc.
    if (wasIdleLatch && c.state.input.keyLatch.code === ROP2_KEY.OK) rop2GameFrameKeyProcTail(c.state.input.keyLatch);
    res.then(
      /** @param {any} verdict */ (verdict) => {
        if (typeof verdict !== 'string' || verdict.length === 0) return;
        c.canvas.dataset.rop2SoftkeyTap = `${t.x},${t.y}:${verdict}`;
        c.canvas.dataset.rop2TapSeq = String((Number(c.canvas.dataset.rop2TapSeq) || 0) + 1);
      },
      /** @param {any} error */ (error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); },
    );
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2HostError = String(error?.message ?? error);
  }
}

/**
 * S10-05: the Render tail of a notebook frame — MainFrame_isTouchState
 * at 0x49928 reads the stored tap and GameMenu_checkTouchPoint @ 0x4993c applies it.
 * @param {any} c
 * @returns {Promise<void>}
 */
async function rop2MenuRenderTailTouch(c) {
  if (!c.state.menu.active.isOpen() || c.state.menu.touchBusy) return;
  const parked = rop2TakeTouchPoint(c.state.input.keyLatch);
  if (parked) await rop2MenuTouchFrame(c, parked.x, parked.y);
}

/**
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {Promise<void>}
 */
async function rop2MenuTouchFrame(c, lx, ly) {
  const menu = c.state.menu.active;
  if (!menu.isOpen() || c.state.menu.touchBusy) return;
  c.state.menu.touchBusy = true;
  try {
    const menuOwnedInput = menu.isOpen();
    const overSelect = menu.snapshot?.()?.selectPopup === true;
    const res = menu.touch(lx, ly, { policy: readRop2InputPolicy(c) });
    if (res?.releaseMenuSnd) {
      releaseRop2MenuSndCue(c.state.session.host, c.canvas);
      c.canvas.dataset.rop2MenuSndReleased = '1';
    }
    await c.executeRoP2MenuIntent(res.intent ?? null);
    c.rop2SyncMenuOptLeaf?.();
    // ORIGINAL-BUG P2-S10-R2-01: same isSelectPopup split of GameMenu_Close
    // @ 0x49940/@ 0x4996c; over a pending choice the live rate is kept.
    if (menuOwnedInput && !menu.isOpen() && c.state.session.gameStarted && !overSelect) {
      installRoP2DefaultFrameRate();
      try { c.state.session.host.audio.handle({ type: 'gameFrameSetElement' }); } catch { /* expected: reducer */ }
    }
    // S10-05: the tap's new selection first paints on the NEXT owner frame.
    if (!menu.isOpen()) await c.renderRoP2MenuFrame();
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:menu-${res.verdict}`;
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2HostError = String(error?.message ?? error);
  } finally {
    c.state.menu.touchBusy = false;
  }
}

/**
 * Pre-game MenuFrame / sub-menu owner touch dispatch:
 *  - menuHead: MenuFrame_Render @ 0x63e24 consumes _tPoint at its HEAD;
 *  - renderTail: StartMenu/NewGame/ResReQ/HelpMenu/OptMenu/Collection Render
 *    consume _tPoint at their scheduled Render tail;
 *  - loaderHead: unmounted loader frame (MainFrame_NullPoint).
 * @param {any} c
 * @param {{ renderTail?: boolean, menuHead?: boolean, loaderHead?: boolean }} [opts]
 * @returns {void}
 */
function rop2PreGameTouchFrameHead(c, opts) {
  if (c.state.session.gameStarted || c.state.session.host?.pendingLoadWhat3 || c.state.session.host?.pendingLoadWhat5) return;
  const mode = (opts && (opts.renderTail ? 'renderTail' : (opts.menuHead ? 'menuHead' : 'loaderHead'))) || 'menuHead';
  const hubMounted = Boolean(c.state.session.collectionHub?.status?.()?.mounted);
  const titleBefore = c.state.session.host.title.status();
  if (mode === 'menuHead') { preGameMenuHeadTouch(c, hubMounted, titleBefore); return; }
  if (mode === 'loaderHead') { preGameLoaderHeadTouch(c, hubMounted, titleBefore); return; }
  preGameRenderTailTouch(c, hubMounted, titleBefore);
}

/**
 * @param {any} c
 * @param {boolean} hubMounted
 * @param {any} titleBefore
 * @returns {void}
 */
function preGameMenuHeadTouch(c, hubMounted, titleBefore) {
  if (c.state.menu.optOverlay || hubMounted || !titleBefore.mounted || titleBefore.phase !== 'menu') return;
  const t = rop2TakeTouchPoint(c.state.input.keyLatch);
  if (!t) return;
  const verdict = `title:${c.state.session.host.title.handlePointer(t.x, t.y, true) ?? 'none'}`;
  if (c.state.menu.optOverlay) c.state.menu.optOverlay.activationFramePending = true;
  publishRop2TapVerdict(c, t, verdict);
}

/**
 * @param {any} c
 * @param {boolean} hubMounted
 * @param {any} titleBefore
 * @returns {void}
 */
function preGameLoaderHeadTouch(c, hubMounted, titleBefore) {
  if (c.state.menu.optOverlay || hubMounted || titleBefore.mounted) return;
  const t = rop2TakeTouchPoint(c.state.input.keyLatch);
  if (!t) return;
  publishRop2TapVerdict(c, t, 'consume-no-owner');
}

/**
 * @param {any} c
 * @param {boolean} hubMounted
 * @param {any} titleBefore
 * @returns {void}
 */
function preGameRenderTailTouch(c, hubMounted, titleBefore) {
  const subMenuOwned = !c.state.menu.optOverlay && !hubMounted && titleBefore.mounted
    && !['menu', 'gameinfo', 'logo', 'title'].includes(titleBefore.phase);
  if (!c.state.menu.optOverlay && !hubMounted && !subMenuOwned) return;
  const t = rop2TakeTouchPoint(c.state.input.keyLatch);
  if (!t) return;
  publishRop2TapVerdict(c, t, readRop2PreGameTailVerdict(c, t, hubMounted));
}

/**
 * @param {any} c
 * @param {{ x: number, y: number }} t
 * @param {boolean} hubMounted
 * @returns {string}
 */
function readRop2PreGameTailVerdict(c, t, hubMounted) {
  if (hubMounted) {
    const verdict = `collection:${c.state.session.collectionHub.handlePointer(t.x, t.y) ?? 'none'}`;
    c.state.session.collectionHub.clearTouchLatch?.();
    return verdict;
  }
  if (c.state.menu.optOverlay) return c.rop2TitleOptionsTap(t.x, t.y);
  const raw = typeof c.state.session.host.title.consumeRenderTailTouch === 'function'
    ? c.state.session.host.title.consumeRenderTailTouch(t.x, t.y)
    : c.state.session.host.title.handlePointer(t.x, t.y, true);
  return `title:${raw ?? 'none'}`;
}

/**
 * @param {any} c
 * @param {any} t
 * @param {string} verdict
 * @returns {void}
 */
function publishRop2TapVerdict(c, t, verdict) {
  c.canvas.dataset.rop2SoftkeyTap = `${t.x},${t.y}:${verdict}`;
  c.canvas.dataset.rop2TapSeq = String((Number(c.canvas.dataset.rop2TapSeq) || 0) + 1);
}

/**
 * Collection / EndMenu / KeywordMenu / CharMenu / CharInfoMenu / Dsc Render
 * tail (EndMenu_Render @ 0x73944 draws at 0x73a44 before testing touch).
 * @param {any} c
 * @returns {void}
 */
function rop2CollectionTouchRenderTail(c) {
  if (c.state.session.gameStarted || !c.state.session.collectionHub?.status?.()?.mounted) return;
  const t = rop2TakeTouchPoint(c.state.input.keyLatch);
  if (!t) return;
  const verdict = `collection:${c.state.session.collectionHub.handlePointer(t.x, t.y) ?? 'none'}`;
  c.state.session.collectionHub.clearTouchLatch?.();
  publishRop2TapVerdict(c, t, verdict);
}

/**
 * QuikSave_Render @ 0x465e4 consumes the pending point AFTER ProcessSave
 * at 0x465f0 (QuikSave_checkTouchPoint @ 0x45a78 posts OK -5).
 * @param {any} c
 * @returns {void}
 */
function rop2SaveTouchFrameHead(c) {
  if (c.state.save.worldSaveStep === 0 && c.state.save.collSaveStep === 0) return;
  const t = rop2TakeTouchPoint(c.state.input.keyLatch);
  if (!t) return;
  if (ignoreRop2PreSavedSaveTouch(c)) {
    publishRop2TapVerdict(c, t, 'quicksave:pre-saved-ignored');
    return;
  }
  if (c.state.save.worldSaveStep === 1 && c.canvas.dataset.rop2WorldSave
    && c.canvas.dataset.rop2WorldSave !== 'idle') {
    c.canvas.dataset.rop2WorldSaveRetained = c.canvas.dataset.rop2WorldSave;
  }
  // ORIGINAL-BUG P2-S22-11: a tap received while the save is still running is
  // kept and acknowledges the completion popup on the very next frame.
  c.rop2WorldSaveModalInput();
  publishRop2TapVerdict(c, t, 'quicksave-frame');
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function ignoreRop2PreSavedSaveTouch(c) {
  const wActive = c.state.save.worldSaveStep !== 0;
  const cActive = c.state.save.collSaveStep !== 0;
  const wPrev = c.rop2?.worldSavePrevStep !== undefined ? c.rop2.worldSavePrevStep : c.state.save.worldSaveStep;
  const cPrev = c.rop2?.collSavePrevStep !== undefined ? c.rop2.collSavePrevStep : c.state.save.collSaveStep;
  const preSaved = (wActive && wPrev !== 1) || (cActive && cPrev !== 1);
  if (!preSaved) return false;
  const pol = c.patchPolicy;
  if (!pol) return false;
  return applyRop2SaveTouchPatch(pol, { worldStep: c.state.save.worldSaveStep, worldPrev: wPrev, collPrev: cPrev });
}

/**
 * @param {any} pol
 * @param {any} detail
 * @returns {boolean}
 */
function applyRop2SaveTouchPatch(pol, detail) {
  return applyRoP2Patch(pol, 'ROP2-B19', 'QuikSave_Render:ignore-pre-saved-touch', detail);
}

/**
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {boolean}
 */
function latchRop2QuikSaveTap(c, lx, ly) {
  const tapPolicyOpt = readRop2InputPolicy(c);
  const wSaving = c.state.save.worldSaveStep !== 0 && c.state.save.worldSaveStep !== 1;
  const cSaving = c.state.save.collSaveStep !== 0 && c.state.save.collSaveStep !== 1;
  if (wSaving || cSaving) {
    const ignoreSaving = applyRoP2Patch(tapPolicyOpt, 'ROP2-B19', 'QuikSave_checkTouchPoint:ignore-saving-touch', {
      worldStep: c.state.save.worldSaveStep, collStep: c.state.save.collSaveStep,
    });
    if (ignoreSaving) return false;
  }
  return latchRop2TouchPoint(c, lx, ly, { policy: tapPolicyOpt });
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function hasRop2ScenePaintRetryAlternateOwner(c) {
  if (!c.state.session?.gameStarted || c.state.mini?.active || c.rop2?.miniMounting) return true;
  if (c.rop2?.menuLoading || c.state.menu?.active?.isOpen?.()) return true;
  return false;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function hasRop2ScenePaintRetryAlternateWait(c) {
  const wait = c.rop2?.session?.wait;
  if (wait === 'minigame' || wait === 'gameover' || wait === 'credits') return true;
  return wait === 'loader' && c.rop2?.session?.pendingLoader?.reason === 'minigame-exit';
}

/**
 * A matching scene-paint retry (the WEB 'cannot load' notice) owns failure
 * handling, unlike a merely pending healthy paint: only NEW gameplay taps /
 * keydowns aimed at it are inert and must not replay after the repaint.
 * Key-ups keep the S21-03 FIFO order behind already-accepted presses (see
 * handleRop2Keyup). Menu, minigame and pre-game owners keep their inputs;
 * stale retry scopes are discarded by syncRop2ScenePaintRetry.
 * @param {any} c
 * @returns {boolean}
 */
function hasActiveRop2ScenePaintRetry(c) {
  if (!c.state.frame?.scenePaintRetry) return false; // fast path: no failure notice
  if (syncRop2ScenePaintRetry(c) === null) return false;
  if (hasRop2ScenePaintRetryAlternateOwner(c)) return false;
  return !hasRop2ScenePaintRetryAlternateWait(c);
}

/**
 * The shared logical tap router (canvas pointer, margin clamp and deferred
 * replay all land here). Returns after the first owner answers.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {Promise<void>}
 */
async function routeRoP2LogicalTap(c, lx, ly) {
  try { c.state.session.host.audio.noteGesture(); } catch { /* expected: autoplay retry is best-effort */ }
  if (hasActiveRop2ScenePaintRetry(c)) {
    // Aimed at the retry notice: inert now and after the repaint, never queued
    // (checked before the resume/dialogue deferrals so it cannot park ahead).
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:consume-scene-retry`;
    return;
  }
  if (c.state.frame.resumeFrameActive) {
    // S23-R4-02: MainActivity$GameSurface.queueTouch queues on GLSurfaceView FIFO.
    c.rop2DeferInput({ kind: 'tap', x: lx, y: ly });
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:defer-resume-frame`;
    return;
  }
  if (c.state.session.gameStarted && c.rop2.dialogueInputBlocked?.() === true) {
    // S21-13: the close-up art load still owns the frame; S05-09: park and
    // replay when the gate opens instead of dropping the press.
    c.rop2DeferInput({ kind: 'tap', x: lx, y: ly });
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:defer-dialogue-loading`;
    return;
  }
  const panel = typeof document !== 'undefined' && typeof document.getElementById === 'function'
    ? document.getElementById('rop2-notebook-panel') : null;
  if (panel && !panel.hidden) return; // inspect harness mirror
  if (routeRop2SavedInputTap(c, lx, ly)) return;
  if (routeRop2MenuTap(c, lx, ly)) return;
  let snap;
  try { snap = c.rop2.session.snapshot(); } catch { return; }
  if (snap.error) return;
  if (!c.state.session.gameStarted) { routeRop2PreGameTap(c, snap, lx, ly); return; }
  if (routeRop2TerminalTap(c, snap, lx, ly)) return;
  routeRop2WorldTap(c, snap, lx, ly);
}

/**
 * QuikSave modal and QuickMenu element input.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {boolean} true when answered
 */
function routeRop2SavedInputTap(c, lx, ly) {
  if (c.state.save.worldSaveStep !== 0 || c.state.save.collSaveStep !== 0) {
    const latched = latchRop2QuikSaveTap(c, lx, ly);
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${latched ? 'quicksave:touch-pending' : 'quicksave:touch-dropped'}`;
    return true;
  }
  if (!c.state.qm.active?.open) return false;
  const parked = rop2QuickMenuTap(c.state.qm.active, lx, ly, /** @type {any} */ ({ policy: readRop2InputPolicy(c) }));
  c.rop2QmPublish({ verdict: parked ? 'touch-parked' : 'touch-pending' });
  c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:quickmenu:${parked ? 'parked' : 'dropped'}`;
  return true;
}

/**
 * Notebook owners / cold menu loading.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {boolean} true when answered
 */
function routeRop2MenuTap(c, lx, ly) {
  const tapPolicyOpt = readRop2InputPolicy(c);
  if (c.rop2?.menuLoading?.origin === 'room') {
    c.rop2DeferInput({ kind: 'tap', x: lx, y: ly });
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:defer-menu-first-frame`;
    return true;
  }
  if (c.state.menu.active.isOpen()) {
    const verdict = latchRop2TouchPoint(c, lx, ly, { policy: tapPolicyOpt })
      ? 'menu:touch-pending' : 'menu:touch-dropped';
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${verdict}`;
    c.canvas.dataset.rop2TapSeq = String((Number(c.canvas.dataset.rop2TapSeq) || 0) + 1);
    return true;
  }
  if (!c.rop2.menuLoading) return false;
  // S21-04 / S05-09: queue the remaining asynchronous menu-loading input
  // interval when GameMenu is not yet open.
  c.rop2DeferInput({ kind: 'tap', x: lx, y: ly });
  c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:defer-menu-loading`;
  return true;
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {number} lx
 * @param {number} ly
 * @returns {void}
 */
function routeRop2PreGameTap(c, snap, lx, ly) {
  if (c.state.session.host?.pendingLoadWhat3 || c.state.session.host?.pendingLoadWhat5) {
    // S07-04 / S08-V02: LoadFrame_SetElementFunc @ 0x5b53c -> MainFrame_NullPoint.
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:consume-no-owner`;
    return;
  }
  // S22-07: the MenuFrame owners install MainFrame_ElementPointXY, so the
  // press is only stored and their next frame consumes it.
  const hubMounted = c.state.session.collectionHub.status().mounted;
  const titleStatus = c.state.session.host.title.status();
  const immediate = !hubMounted && !c.state.menu.optOverlay
    && titleStatus.mounted && ['gameinfo', 'logo', 'title'].includes(titleStatus.phase);
  if (!immediate && (hubMounted || c.state.menu.optOverlay || titleStatus.mounted)) {
    const latched = latchRop2TouchPoint(c, lx, ly, { policy: readRop2InputPolicy(c) });
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${latched ? 'title:touch-pending' : 'title:touch-dropped'}`;
    c.canvas.dataset.rop2TapSeq = String((Number(c.canvas.dataset.rop2TapSeq) || 0) + 1);
    return;
  }
  if (hubMounted) {
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:collection:${c.state.session.collectionHub.handlePointer(lx, ly) ?? 'none'}`;
    return;
  }
  if (c.state.menu.optOverlay) {
    // The title-side OptMenu owns pre-game input while mounted
    // (OptMenu_checkTouchPoint @ 0x474cc zones).
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${c.rop2TitleOptionsTap(lx, ly)}`;
    return;
  }
  c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:title:${c.state.session.host.title.handlePointer(lx, ly) ?? 'none'}`;
  void snap;
}

/**
 * Terminal waits own their surfaces; each has its own press rule.
 * @param {any} c
 * @param {any} snap
 * @param {number} lx
 * @param {number} ly
 * @returns {boolean} true when answered
 */
function routeRop2TerminalTap(c, snap, lx, ly) {
  if (snap.wait === 'gameover' || c.canvas.dataset.rop2State === 'gameover') {
    routeRop2GameOverTap(c, lx, ly);
    return true;
  }
  if (snap.wait === 'credits') {
    routeRop2CreditsTap(c, lx, ly);
    return true;
  }
  if (snap.wait === 'minigame') {
    routeRop2MinigameTap(c, snap, lx, ly);
    return true;
  }
  if (snap.wait === 'loader'
    && (snap.pendingLoader?.reason ?? c.rop2.session?.pendingLoader?.reason) === 'minigame-exit') {
    // S21-06: LoadFrame_SetElementFunc @ 0x5b53c installs MainFrame_NullPoint.
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:loader:null-touch`;
    return true;
  }
  return false;
}

/**
 * Native GAMEOVER: QuikSave_OnMsgOpen @ 0x45b9c (and EventMgr_OnMsgEvent before
 * it) installs MainFrame_setTouchPoint @ 0x5be18.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {void}
 */
function routeRop2GameOverTap(c, lx, ly) {
  c.ensureRop2GameOverMount();
  const goSt = c.state.session.host.gameover.status?.() ?? null;
  const goId = goSt?.endingId;
  const goLoadFrame = Number.isInteger(goId) && goId >= 3 && goId <= 9;
  let verdict;
  if (goSt?.inputRetired !== true) {
    verdict = `gameover:${c.state.session.host.gameover.handlePointer(lx, ly) ?? 'none'}`;
  } else if (goLoadFrame) {
    // S17-R3-02: the rewind arm of GameFrame_freeGameOver @ 0x43770 installs
    // MainFrame_Null for PointPress (@ 0x5b568-@ 0x5b578): the tap is dropped.
    verdict = 'gameover:null-input';
  } else {
    // S17-R3-02: every other id leaves the EventMgr element installed; the
    // press is stored and consumed by EventMgr_checkTouchPoint @ 0x39b04.
    verdict = latchRop2TouchPoint(c, lx, ly, { policy: readRop2InputPolicy(c) })
      ? 'gameover:touch-pending' : 'gameover:touch-dropped';
  }
  c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${verdict}`;
}

/**
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {void}
 */
function routeRop2CreditsTap(c, lx, ly) {
  c.ensureRop2CreditsMount();
  const retired = c.state.session.host.credits.status?.()?.inputRetired === true;
  const verdict = retired
    ? (latchRop2TouchPoint(c, lx, ly, { policy: readRop2InputPolicy(c) })
      ? 'credits:touch-pending' : 'credits:touch-dropped')
    : `credits:${c.state.session.host.credits.handlePointer(lx, ly) ?? 'none'}`;
  c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${verdict}`;
}

/**
 * S14-01 / S13-R2-03: LoadFrame's touch callback owns input only until the
 * loadWhat-6 timerCB finishes its first MiniGame_Render.
 * @param {any} c
 * @param {any} snap
 * @param {number} lx
 * @param {number} ly
 * @returns {void}
 */
function routeRop2MinigameTap(c, snap, lx, ly) {
  if (!c.state.mini.active && c.rop2.miniMounting) {
    if (c.rop2.appHidden) return;
    // S14-01: GameSurface.queueTouch waits behind the synchronous frame and
    // executes after LoadFrame_Finalize installs MiniGame_SetElementFunc.
    (c.rop2.miniLoadInputs ??= []).push({ kind: 'tap', x: lx, y: ly });
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:defer-minigame-loading`;
    return;
  }
  if (!c.state.mini.active || (c.state.mini.active.slices === 0 && !c.state.mini.active.firstRenderDone)) {
    // Pre-loading LoadFrame interval: MainFrame_NullPoint @ 0x5b88c drops touches.
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:minigame-load:null-touch`;
    return;
  }
  // MiniGame_SetElementFunc @ 0x67d94 -> MainFrame_ElementPointXY; the next
  // MiniGame_Process @ 0x68604 runs MiniGame_checkTouchPoint @ 0x643e8.
  const verdict = latchRop2TouchPoint(c, lx, ly, { policy: readRop2InputPolicy(c) })
    ? 'minigame:touch-pending' : 'minigame:touch-dropped';
  c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${verdict}`;
  void snap;
}

/**
 * The idle world frame: P2HL-1 scene paint, EventMgr touch storage, or the
 * GameFrame world cursor's stored point.
 * @param {any} c
 * @param {any} snap
 * @param {number} lx
 * @param {number} ly
 * @returns {void}
 */
function routeRop2WorldTap(c, snap, lx, ly) {
  if (c.rop2.isScenePaintPending?.() === true || syncRop2ScenePaintRetry(c, snap)) {
    // P2HL-1 loading state: park and replay after the paint instead of
    // consuming it inertly.
    c.rop2DeferInput({ kind: 'tap', x: lx, y: ly });
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:defer-loading`;
    return;
  }
  const policy = readRop2InputPolicy(c);
  let verdict;
  if (rop2EventOwnsTouch(c, snap)) {
    // EventMgr owns the frame: the press is STORED and the next frame's
    // EventMgr_checkTouchPoint consumes it (rop2EventTouchFrameHead).
    verdict = latchRop2TouchPoint(c, lx, ly, { policy }) ? 'event:touch-pending' : 'event:touch-dropped';
  } else {
    // [S05-01] MainFrame_setTouchPoint @ 0x5be18: GameFrame_Process @ 0x458b4
    // consumes it on the next GameFrame.
    verdict = latchRop2TouchPoint(c, lx, ly, { policy }) ? 'room:touch-pending' : 'room:touch-dropped';
  }
  c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${verdict}`;
  // Swallowed OKs repeat their verdict; the sequence tells an observer each
  // tap WAS taken (EventMgr_keyPressedInTextBox @ 0x3d214/@ 0x3d228).
  c.canvas.dataset.rop2TapSeq = String((Number(c.canvas.dataset.rop2TapSeq) || 0) + 1);
}

/**
 * Shared tap-run wrapper (single serialized dispatch): busy gate + primary
 * button filter + error surface.
 * @param {any} c
 * @param {PointerEvent} event
 * @returns {void}
 */
function runRoP2SoftkeyTap(c, event) {
  if (!c.rop2InputLive()) return;
  if (typeof c.isPrimaryPointerButton === 'function' && !c.isPrimaryPointerButton(event)) return;
  const p = c.eventLogicalPoint(event);
  if (!p || !c.state.input.gesture.pointerDown(event, p.x, p.y).admitted) return;
  if (c.state.input.softkeyTapBusy) return;
  c.state.input.softkeyTapBusy = true;
  handleRoP2SoftkeyTap(c, event)
    .catch((error) => {
      c.canvas.dataset.rop2SoftkeyError = String(error?.message ?? error);
      c.rop2Status?.(`검은방 2 — 터치 입력 오류: ${String(error?.message ?? error)}`);
    })
    .finally(() => { c.state.input.softkeyTapBusy = false; });
}

/**
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {number | null}
 */
function rop2MiniKeyForEvent(c, event) {
  const fam = c.state.mini.active?.state?.family;
  return rop2NativeKeyForBrowserKey(event.key, { numpad: fam === 'Ana' || fam === 'Puzzle' });
}

/**
 * MainActivity$GameSurface.queueKey/queueTouch only wrap the input in
 * GLSurfaceView.queueEvent; the runnable cannot run until the current GL
 * frame returns, so accepted inputs wait here (FIFO) and replay in order.
 * @param {any} c
 * @param {any} entry
 * @returns {void}
 */
function rop2DeferInput(c, entry) {
  if (c.state.input.inDeferredReplay) { c.state.input.deferredRedeferred = true; return; }
  c.state.input.deferredInputs.push(entry);
}

/**
 * @param {any} c
 * @returns {string | null}
 */
function rop2PendingLoadGate(c) {
  if (c.state.frame.resumeFrameActive) return 'resume';
  if (!c.state.session.gameStarted) return null;
  if (c.rop2.dialogueInputBlocked?.() === true) return 'dialogue';
  // A cold room-origin menu open holds every accepted input until its first
  // Render/flush (GameFrame_KeyProc's timerCB paints GameMenu_Render @ 0x49918).
  if (c.rop2.menuLoading) return 'menu';
  // A minigame owns its own loading/input gates (miniMounting /
  // firstRenderDone): skip the room scene-paint gate while it owns the
  // frame, or its keys deadlock behind a room that was never painted.
  const minigameOwnsFrame = c.state.mini.active || c.rop2.session?.wait === 'minigame';
  if (!minigameOwnsFrame && (c.rop2.isScenePaintPending?.() === true || syncRop2ScenePaintRetry(c))) return 'scene';
  return null;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function rop2FlushDeferredInputs(c) {
  if (c.state.input.deferredInputs.length === 0 || rop2PendingLoadGate(c) !== null) return false;
  let delivered = false;
  while (c.state.input.deferredInputs.length > 0) {
    const entry = c.state.input.deferredInputs.shift();
    c.state.input.inDeferredReplay = true;
    c.state.input.deferredRedeferred = false;
    try {
      replayRop2DeferredEntry(c, entry);
    } finally {
      c.state.input.inDeferredReplay = false;
    }
    if (c.state.input.deferredRedeferred) { c.state.input.deferredInputs.unshift(entry); break; }
    delivered = true;
  }
  return delivered;
}

/**
 * @param {any} c
 * @param {any} entry
 * @returns {void}
 */
function replayRop2DeferredEntry(c, entry) {
  if (entry.kind === 'key') {
    // S21-03: re-enter the real listener as a fresh DOM event of the SAME
    // type — a queued UP must stay an UP.
    replayRop2DeferredKey(c, entry);
    return;
  }
  if (entry.kind !== 'tap') return;
  void routeRoP2LogicalTap(c, entry.x, entry.y).catch((error) => {
    c.canvas.dataset.rop2HostError = String(error?.message ?? error);
  });
}

/**
 * @param {any} c
 * @param {any} entry
 * @returns {void}
 */
function replayRop2DeferredKey(c, entry) {
  const type = entry.event?.type === 'keyup' ? 'keyup' : 'keydown';
  if (typeof document?.dispatchEvent !== 'function') return;
  const evt = typeof KeyboardEvent === 'function'
    ? new KeyboardEvent(type, { key: entry.event.key, bubbles: true, cancelable: true })
    : { type, key: entry.event.key, target: null, preventDefault() {}, stopPropagation() {} };
  document.dispatchEvent(/** @type {any} */ (evt));
}

/**
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {boolean} true when a load gate consumed (and deferred) the key
 */
function handleRop2KeyGateDeferrals(c, event) {
  const nativeKey = rop2NativeKeyForBrowserKey(event.key, { numpad: true });
  if (nativeKey !== null && hasActiveRop2ScenePaintRetry(c)) {
    // Mapped press aimed at the retry notice: inert, never queued/latched
    // (checked before the resume/dialogue deferrals so it cannot park ahead).
    event.preventDefault();
    event.stopPropagation();
    c.canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:consume-scene-retry`;
    return true;
  }
  if (c.state.frame.resumeFrameActive) return deferRop2Key(c, event, nativeKey, 'defer-resume-loading');
  if (c.state.session.gameStarted && c.rop2.dialogueInputBlocked?.() === true) {
    // S21-13 / S05-09: the close-up art load still owns the frame.
    return deferRop2Key(c, event, nativeKey, 'defer-dialogue-loading');
  }
  if (c.rop2.menuLoading) return deferRop2Key(c, event, nativeKey, 'defer-menu-loading');
  // S21-25: the freshly loaded scene's paint is still pending. A minigame
  // owns its own loading gates, so the room paint gate skips its frame.
  if (c.state.session.gameStarted
    && !(c.state.mini.active || c.rop2.session?.wait === 'minigame')
    && (c.rop2.isScenePaintPending?.() === true || syncRop2ScenePaintRetry(c))) {
    return deferRop2Key(c, event, nativeKey, 'defer-loading');
  }
  return false;
}

/**
 * @param {any} c
 * @param {KeyboardEvent} event
 * @param {number | null} nativeKey
 * @param {string} reason
 * @returns {boolean}
 */
function deferRop2Key(c, event, nativeKey, reason) {
  if (nativeKey === null) return true; // toWipiKey 0: never reaches the guest
  event.preventDefault();
  event.stopPropagation();
  c.rop2DeferInput({ kind: 'key', event });
  c.canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:${reason}`;
  return true;
}

/**
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {boolean} true when consumed
 */
function handleRop2SaveModalKey(c, event) {
  // [p2-F1] p2c-world-quicksave-no-modal: the world QuikSave modal swallows
  // every key until the 완료 popup acks (QuikSave_KeyPressed @ 0x45a8c).
  if (c.state.save.worldSaveStep === 0 && c.state.save.collSaveStep === 0) return false;
  // S05-01: unmapped browser keys never reach the guest (toWipiKey returns 0)
  // and must not dismiss save-complete notices.
  if (rop2NativeKeyForBrowserKey(event.key, { numpad: true }) === null) return true;
  if (!c.rop2WorldSaveModalInput()) return false;
  event.preventDefault();
  event.stopPropagation();
  c.canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:quicksave-modal`;
  return true;
}

/**
 * [p2-F5] F1 deferred-1: while the QuickMenu element owns the frame,
 * QuickMenu_KeyPressed @ 0x70a84 eats the keypad.
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {boolean} true when consumed
 */
function handleRop2QuickMenuKey(c, event) {
  if (!c.state.qm.active?.open) return false;
  event.preventDefault();
  event.stopPropagation();
  const nativeKey = c.rop2QmNativeKeyForEvent(event);
  if (nativeKey === null) {
    c.canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:quickmenu:consume`;
    return true;
  }
  c.canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:quickmenu:pending`;
  void c.rop2QmKey(nativeKey)
    .then(/** @param {any} v */ (v) => { c.canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:${v}`; })
    .catch(/** @param {any} error */ (error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); });
  return true;
}

/**
 * op20 -> LoadFrame_setLoadWhat: the LOAD element owns the frames until the
 * loadWhat-6 callback installs MiniGame_SetElementFunc @ 0x67d40.
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {boolean} true when consumed
 */
function handleRop2MinigameKey(c, event) {
  if (c.state.mini.active) return handleRop2ActiveMinigameKey(c, event);
  if (!c.state.session.gameStarted) return false;
  const wait = c.rop2.session.wait;
  if (wait === 'minigame') return handleRop2MinigameLoadingKey(c, event);
  if (wait === 'loader' && c.rop2.session.pendingLoader?.reason === 'minigame-exit') {
    if (rop2NativeKeyForBrowserKey(event.key, { numpad: true }) === null) return true;
    event.preventDefault();
    event.stopPropagation();
    c.canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:loader:null-key`;
    return true;
  }
  return false;
}

/**
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {boolean}
 */
function handleRop2MinigameLoadingKey(c, event) {
  if (c.rop2.appHidden) return true;
  if (rop2NativeKeyForBrowserKey(event.key, { numpad: true }) === null) return true;
  event.preventDefault();
  event.stopPropagation();
  if (!c.rop2.miniMounting) {
    c.canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:minigame-load:null-key`;
    return true;
  }
  (c.rop2.miniLoadInputs ??= []).push({
    kind: 'keydown',
    key: String(event.key),
    codeNumpad: rop2NativeKeyForBrowserKey(event.key, { numpad: true }),
    codeDigit: rop2NativeKeyForBrowserKey(event.key, { numpad: false }),
  });
  c.canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:defer-minigame-loading`;
  return true;
}

/**
 * S13-R2-03 / S13-R3-02: the loader keeps the keypad until the scheduled
 * callback installs MiniGame_SetElementFunc AND draws the first intro frame.
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {boolean}
 */
function handleRop2ActiveMinigameKey(c, event) {
  if (c.state.mini.active.slices === 0 && !c.state.mini.active.firstRenderDone && c.state.session.gameStarted) {
    if (rop2NativeKeyForBrowserKey(event.key, { numpad: true }) === null) return true;
    event.preventDefault();
    event.stopPropagation();
    c.canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:minigame-load:null-key`;
    return true;
  }
  const mgKey = rop2MiniKeyForEvent(c, event);
  if (mgKey === null) return false;
  event.preventDefault();
  event.stopPropagation();
  // MiniGame_KeyPressed @ 0x640d4: latch only while no key is pending; the
  // next frame's KeyProc consumes it.
  const latched = rop2MiniGameKeyPressed(c.state.input.keyLatch, mgKey);
  c.canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:minigame${latched ? '' : ':latch-busy'}`;
  return true;
}

/**
 * The GameFrame element (room idle): GameFrame_KeyPressed @ 0x43430 latches
 * `_iKeyCode` only while it is empty.
 * @param {any} c
 * @param {KeyboardEvent} event
 * @param {number} nativeKey
 * @param {string | null} mapped
 * @returns {boolean} true when the frame owned the key
 */
function handleRop2GameFrameKeydown(c, event, nativeKey, mapped) {
  if (!c.state.session.gameStarted || c.state.mini.active) return false;
  let gfSnap = null;
  try { gfSnap = c.rop2.session.snapshot(); } catch { gfSnap = null; }
  if (!c.rop2GameFrameOwnsKeys(gfSnap)) return false;
  if (c.state.input.keyLatch.code !== ROP2_NOKEY) {
    event.preventDefault();
    event.stopPropagation();
    c.canvas.dataset.rop2SoftkeyTap = `key:${mapped}:latch-busy`;
    return true;
  }
  rop2GameFrameKeyPressed(c.state.input.keyLatch, nativeKey, readRop2WallMs(c), readRop2WallMs(c));
  if (mapped === 'up' || mapped === 'down' || mapped === 'left' || mapped === 'right') {
    // Cursor_moveAndCheck runs from the pump's GameFrame_KeyProc on every
    // idle frame while the key is held (rop2GameFrameKeyProcFrame).
    event.preventDefault();
    event.stopPropagation();
    c.canvas.dataset.rop2SoftkeyTap = `key:${mapped}:world:latched`;
    return true;
  }
  // CLR / '0' / '1' / '3' / '*' / '7' / '9' / OK / '#': the KeyProc arm runs
  // on the NEXT GameFrame and waits there while the camera/banner gate is
  // shut (@ 0x44d84), until the gate opens or KeyReleased drops it.
  event.preventDefault();
  event.stopPropagation();
  c.canvas.dataset.rop2SoftkeyTap = `key:${mapped ?? event.key}:world:latched`;
  return true;
}

/**
 * @param {any} c
 * @param {KeyboardEvent} event
 * @param {string} key
 * @param {string | null} mapped
 * @returns {boolean} true when consumed
 */
function handleRop2WorldShortcutKeydown(c, event, key, mapped) {
  if (!c.state.session.gameStarted || c.state.mini.active) return false;
  if (key === '0') return handleRop2QuikSaveKey(c, event);
  if (key === '7' || key === '9') return handleRop2ShortMenuKey(c, event, key);
  if (key === '1' || key === '3' || key === '*') return handleRop2IdleCommandKey(c, event, key, mapped);
  return false;
}

/**
 * World QuikSave(0) by KEY: GameFrame_KeyProc table[0x40] @ 0x44e9c reaches
 * QuikSave_OnMsgOpen(0) @ 0x44f7c on a room-idle GameFrame only.
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {boolean}
 */
function handleRop2QuikSaveKey(c, event) {
  let idleSnap = null;
  try { idleSnap = c.rop2.session.snapshot(); } catch { idleSnap = null; }
  if (!idleSnap || idleSnap.error || idleSnap.wait !== null) return false;
  event.preventDefault();
  const qv = c.rop2WorldQuikSave();
  c.canvas.dataset.rop2SoftkeyTap = `key:0:${qv}`;
  return true;
}

/**
 * '7' / '9' short menus: GameFrame_KeyProc @ 0x44eb8/@ 0x44ec0 at a room-idle
 * frame, EventMgr_KeyPressed @ 0x3d310-0x3d348 over a select popup.
 * @param {any} c
 * @param {KeyboardEvent} event
 * @param {string} key
 * @returns {boolean}
 */
function handleRop2ShortMenuKey(c, event, key) {
  let shortSnap = null;
  try { shortSnap = c.rop2.session.snapshot(); } catch { shortSnap = null; }
  const idleOk = shortSnap && !shortSnap.error && shortSnap.wait === null && c.rop2WorldInputOpenAtIdle();
  const selectOk = shortSnap && !shortSnap.error && shortSnap.wait === 'select' && shortSnap.skipping !== true;
  if (!idleOk && !selectOk) return false;
  event.preventDefault();
  event.stopPropagation();
  c.canvas.dataset.rop2SoftkeyTap = `key:${key}:short-menu-pending`;
  void c.openRoP2ShortMenu(key)
    .then(/** @param {any} v */ (v) => { c.canvas.dataset.rop2SoftkeyTap = `key:${key}:${v}`; })
    .catch(/** @param {any} error */ (error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); });
  return true;
}

/**
 * @param {any} c
 * @param {KeyboardEvent} event
 * @param {string} key
 * @param {string | null} mapped
 * @returns {boolean}
 */
function handleRop2IdleCommandKey(c, event, key, mapped) {
  let idleSnap = null;
  try { idleSnap = c.rop2.session.snapshot(); } catch { idleSnap = null; }
  if (!idleSnap || idleSnap.error || idleSnap.wait !== null || !c.rop2WorldInputOpenAtIdle()) return false;
  if (key === '*') {
    // p2c-situ-zone-never-armed: the '*' key arm, same situOn gate as the
    // touch zone; runs checkAndDoEvent(-1, 11) when armed.
    event.preventDefault();
    event.stopPropagation();
    c.canvas.dataset.rop2SoftkeyTap = `key:*:${c.rop2SituOn() ? 'world:situ-pending' : 'consume-situ-off'}`;
    void c.rop2IdleSituEvent()
      .then(/** @param {any} v */ (v) => { c.canvas.dataset.rop2SoftkeyTap = `key:*:${v}`; })
      .catch(/** @param {any} error */ (error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); });
    return true;
  }
  const idleVerdict = readRop2IdleCommandVerdict(c, key);
  if (idleVerdict === null) return false;
  event.preventDefault();
  event.stopPropagation();
  c.canvas.dataset.rop2SoftkeyTap = `key:${mapped ?? key}:${idleVerdict}`;
  return true;
}

/**
 * @param {any} c
 * @param {string} key
 * @returns {any}
 */
function readRop2IdleCommandVerdict(c, key) {
  try {
    if (key === '1') return c.rop2IdleCursorReset();
    return c.rop2OpenQuickMenu();
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2HostError = String(error?.message ?? error);
    return null;
  }
}

/**
 * EventMgr_KeyPressed '#' (@ 0x3d378): over an acquisition popup it closes it,
 * on any other event wait it raises the movie skip ([em+0x17] := 1 @ 0x3d398).
 * @param {any} c
 * @param {KeyboardEvent} event
 * @param {string} intent
 * @returns {boolean}
 */
function handleRop2HashKey(c, event, intent) {
  if (intent !== '#' || !c.state.session.gameStarted || c.state.mini.active) return false;
  let hashSnap = null;
  try { hashSnap = c.rop2.session.snapshot(); } catch { hashSnap = null; }
  if (!hashSnap || hashSnap.error || hashSnap.skipping === true) return false;
  // EventMgr_closeEvtPopup @ 0x39780 retires the descriptor at key time, so a
  // second '#' before the next Process/Render finds isNtPopup false.
  const livePopup = hashSnap.wait === 'popup'
    && (hashSnap.popup != null || (c.rop2.session?.gamePack?.id ?? 0) !== 2);
  if (livePopup) {
    event.preventDefault();
    event.stopPropagation();
    c.canvas.dataset.rop2SoftkeyTap = `key:#:${c.state.session.host.acquisition.handleKey('#') ?? 'none'}`;
    return true;
  }
  if (!isRop2HashSkippable(c, hashSnap)) return false;
  event.preventDefault();
  event.stopPropagation();
  c.canvas.dataset.rop2SoftkeyTap = 'key:#:skip-pending';
  void c.rop2MovieSkipArm(hashSnap)
    .then(/** @param {any} v */ (v) => { c.canvas.dataset.rop2SoftkeyTap = `key:#:${v}`; })
    .catch(/** @param {any} error */ (error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); });
  return true;
}

/**
 * S17-R3-02: Game-over ids 3..9 are the exception — freeGameOver's rewind arm
 * installs MainFrame_NullKey @ 0x5b888, so '#' leaves the event skip clear.
 * @param {any} c
 * @param {any} snap
 * @returns {boolean}
 */
function isRop2HashSkippable(c, snap) {
  const eventOwns = snap.wait !== null || (snap.queue?.length ?? 0) > 0;
  if (!eventOwns) return false;
  const gameoverRetired = snap.wait === 'gameover' ? c.state.session.host?.gameover?.status?.() ?? null : null;
  const gameoverLoadFrame = Number.isInteger(gameoverRetired?.endingId)
    && gameoverRetired.endingId >= 3 && gameoverRetired.endingId <= 9;
  const terminalInputRetired = snap.wait === 'credits'
    ? c.state.session.host?.credits?.status?.()?.inputRetired === true
    : (gameoverRetired !== null ? gameoverRetired.inputRetired === true && !gameoverLoadFrame : false);
  const blocked = ['select', 'minigame', 'gameover', 'credits'].includes(snap.wait);
  return !blocked || terminalInputRetired;
}

/**
 * The non-GameFrame owner surfaces (title/menu/terminal/select/popup/dialogue).
 * @param {any} c
 * @param {any} snap
 * @param {string | null} mapped
 * @param {string | null} intent
 * @returns {string | null}
 */
function readRop2SurfaceKeyVerdict(c, snap, mapped, intent) {
  if (!c.state.session.gameStarted) return readRop2PreGameKeyVerdict(c, mapped, intent);
  if (snap.wait === 'gameover') return readRop2GameOverKeyVerdict(c, mapped, intent);
  if (snap.wait === 'credits') return readRop2CreditsKeyVerdict(c, mapped, intent);
  if (snap.wait === 'select') return mapped ? c.state.session.host.select.handleKey(mapped) : null;
  if (snap.wait === 'popup') return readRop2PopupKeyVerdict(c, mapped);
  return readRop2EventKeyVerdict(c, snap, mapped);
}

/**
 * @param {any} c
 * @param {string | null} mapped
 * @param {string | null} intent
 * @returns {any}
 */
function readRop2PreGameKeyVerdict(c, mapped, intent) {
  if (c.state.session.host?.pendingLoadWhat3 || c.state.session.host?.pendingLoadWhat5) {
    // S07-04 / S08-V02: LoadFrame_SetElementFunc @ 0x5b53c -> MainFrame_NullKey.
    return 'none';
  }
  // While the Collection hub is mounted it owns the pre-game keys (CLR closes
  // it); the title-side OptMenu owns them while IT is mounted; otherwise the
  // title adapter owns them — Title_KeyPressed @ 0x385e4 never reads the code.
  // NetMenu_KeyPressed state 4/6 accepts the literal ASCII '1' (0x31) as OK.
  const optionsKey = mapped ?? (c.state.menu.optOverlay?.netmanage ? intent : null);
  if (c.state.menu.optOverlay) return optionsKey ? c.rop2TitleOptionsKey(optionsKey) : null;
  if (c.state.session.collectionHub.status().mounted) {
    return (mapped || intent === '0') ? c.state.session.collectionHub.handleKey(mapped ?? intent) : null;
  }
  return c.state.session.host.title.handleKey(mapped ?? intent);
}

/**
 * @param {any} c
 * @param {string | null} mapped
 * @param {string | null} intent
 * @returns {any}
 */
function readRop2GameOverKeyVerdict(c, mapped, intent) {
  // QuikSave_KeyPressed @ 0x45a8c takes ANY key.
  c.ensureRop2GameOverMount();
  return c.state.session.host.gameover.handleKey(mapped ?? intent);
}

/**
 * @param {any} c
 * @param {string | null} mapped
 * @param {string | null} intent
 * @returns {any}
 */
function readRop2CreditsKeyVerdict(c, mapped, intent) {
  // EventMgr_keyStaff @ 0x395e8 takes ANY key.
  c.ensureRop2CreditsMount();
  return c.state.session.host.credits.handleKey(mapped ?? intent);
}

/**
 * EventMgr_KeyPressed over an acquisition popup: OK/'5' and '#' close it; CLR
 * and the arrows fall out of the table (@ 0x3d37c) — inert.
 * @param {any} c
 * @param {string | null} mapped
 * @returns {any}
 */
function readRop2PopupKeyVerdict(c, mapped) {
  if (mapped === 'OK') return c.state.session.host.acquisition.handleKey(mapped);
  return 'consume-popup';
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {string | null} mapped
 * @returns {any}
 */
function readRop2EventKeyVerdict(c, snap, mapped) {
  if (mapped === 'OK' && snap.skipping !== true && snap.wait === 'dialogue') {
    // EventMgr_KeyPressed @ 0x3d368/@ 0x3d3e0: OK on a talk state goes to
    // EventMgr_keyPressedInTextBox — the same arm the tap posts.
    const verdict = mapRop2DialogueTapVerdict(c.rop2AdvanceDialogueTap());
    void c.rop2RepaintAfterTap().catch(/** @param {any} error */ (error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); });
    return verdict;
  }
  if (mapped === 'OK' && snap.skipping !== true
    && snap.dialogue?.fromSelect === true && snap.dialogue?.closed !== true) {
    const verdict = mapRop2DialogueTapVerdict(c.rop2.keyRetainedSelectBox?.({ afterProcess: false }));
    void c.rop2RepaintAfterTap().catch(/** @param {any} error */ (error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); });
    return verdict;
  }
  if (mapped !== 'OK' || snap.skipping === true || snap.wait !== 'delay') return null;
  c.rop2.session.cutDelay(); // EventMgr_KeyPressed @ 0x3d3f8-0x3d410
  return 'cut-delay';
}

/**
 * The main capture-phase keydown owner.
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {void}
 */
function handleRop2Keydown(c, event) {
  // v6 lambda188 (@ 0x3cea8) drops key DOWN/UP while a pause is requested:
  // hidden keys never gesture, unlock, or dispatch.
  if (!c.rop2InputLive()) return;
  // keydown unlocks autoplay too (sweep-audio D-F).
  try { c.state.session.host.audio.noteGesture(); } catch { /* expected: autoplay retry is best-effort */ }
  if (c.state.menu.keyConsumed) {
    // F9c: the menu owner above already took this exact keypress into a
    // handoff (quit-yes -> loadWhat 5 -> title mount).
    c.state.menu.keyConsumed = false;
    return;
  }
  if (!c.gate.isCurrent(c.token)) return;
  if (c.state.menu.active.isOpen()) return; // the native game menu key owner above
  if (isEditableKeyTarget(event.target)) return;
  if (handleRop2KeyGateDeferrals(c, event)) return;
  if (handleRop2SaveModalKey(c, event)) return;
  if (handleRop2QuickMenuKey(c, event)) return;
  if (handleRop2MinigameKey(c, event)) return;
  const nativeKey = rop2NativeKeyForBrowserKey(event.key, { numpad: true });
  if (nativeKey === null) return;
  const intent = rop2KeyIntent(nativeKey);
  const mapped = intent === 'up' || intent === 'down' || intent === 'left' || intent === 'right'
    || intent === 'OK' || intent === 'CLR' ? intent : null;
  if (handleRop2GameFrameKeydown(c, event, nativeKey, mapped)) return;
  if (handleRop2WorldShortcutKeydown(c, event, event.key, mapped)) return;
  if (handleRop2HashKey(c, event, /** @type {any} */ (intent))) return;
  finishRop2SurfaceKeydown(c, event, mapped, intent);
}

/**
 * @param {any} c
 * @param {KeyboardEvent} event
 * @param {string | null} mapped
 * @param {string | null} intent
 * @returns {void}
 */
function finishRop2SurfaceKeydown(c, event, mapped, intent) {
  let snap;
  try { snap = c.rop2.session.snapshot(); } catch { return; }
  if (snap.error) return;
  let verdict = null;
  try {
    verdict = readRop2SurfaceKeyVerdict(c, snap, mapped, intent);
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2HostError = String(error?.message ?? error);
    c.rop2Status?.(`검은방 2 — 키 입력 처리 실패: ${String(error?.message ?? error)}`);
    return;
  }
  if (verdict === null) return;
  event.preventDefault();
  event.stopPropagation();
  c.canvas.dataset.rop2SoftkeyTap = `key:${mapped}:${verdict}`;
}

/**
 * Phone-key RELEASE (MainActivity.dispatchKeyEvent ACTION_UP -> NativeBridge
 * .key(3, …) -> onHandleEvent @ 0x2e664 -> MainFrame_KeyReleased @ 0x5b85c).
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {void}
 */
function handleRop2Keyup(c, event) {
  if (!c.gate.isCurrent(c.token)) return;
  // v6 lambda188 (@ 0x3cea8): a hidden key UP is dropped, never delivered.
  // ORIGINAL-BUG P2-S21-V01: the latch is retained across the hide.
  if (!c.rop2InputLive()) return;
  if (isEditableKeyTarget(event.target)) return;
  if (rop2NativeKeyForBrowserKey(event.key) === null) return; // toWipiKey 0
  // S21-03: the release is queued on the SAME GL-thread FIFO as the press.
  if (c.rop2PendingLoadGate() !== null) {
    event.preventDefault();
    event.stopPropagation();
    c.rop2DeferInput({ kind: 'key', event });
    c.canvas.dataset.rop2KeyRelease = 'defer-loading';
    return;
  }
  c.rop2KeyReleaseRoute();
}

/**
 * v6 delivers no key event on window focus loss (mid 244 @ 0x3dacc) and
 * lambda188 drops key UPs while a pause is requested.
 * @param {any} c
 * @returns {void}
 */
function handleRop2WindowBlur(c) {
  if (shouldSkipKeyReleaseOnBlur()) return;
  if (!c.gate.isCurrent(c.token) || c.state.input.keyLatch.code === ROP2_NOKEY) return;
  c.rop2KeyReleaseRoute();
}

/**
 * Notebook panel navigation (tab row + close) by real DOM controls.
 * @param {any} c
 * @param {MouseEvent} event
 * @returns {void}
 */
function handleRop2NotebookClick(c, event) {
  const target = typeof Element !== 'undefined' && event.target instanceof Element ? event.target : null;
  const b = target?.closest?.('#rop2-notebook-panel [data-rop2-notebook-control]');
  if (!b) return;
  if (b.getAttribute('data-rop2-notebook-control') === 'close') closeRoP2Notebook(c.canvas);
  else openRoP2Notebook(c.rop2, c.canvas, { tab: /** @type {any} */ (b.getAttribute('data-tab')), inspect: c.INSPECT });
}

/**
 * Install the input lane listeners on the shared host context.
 * @param {any} c
 * @returns {any}
 */
export function createRop2InputRouterHost(c) {
  const api = {
    rop2DialogueKey,
    syncRoP2DialoguePaging: /** @param {any} snap */ (snap) => syncRoP2DialoguePaging(c, snap),
    rop2AdvanceDialogueTap: () => rop2AdvanceDialogueTap(c),
    syncRoP2IdleNavCursor: () => syncRoP2IdleNavCursor(c),
    rop2RepaintNow: /** @param {any} opts */ (opts) => rop2RepaintNow(c, opts),
    rop2MovieSkipArm: /** @param {any} snap */ (snap) => rop2MovieSkipArm(c, snap),
    handleRop2SoftkeyTap: /** @param {any} event */ (event) => handleRoP2SoftkeyTap(c, event),
    rop2EventOwnsTouch: /** @param {any} snap */ (snap) => rop2EventOwnsTouch(c, snap),
    rop2EventTouchFrame: /** @param {any} lx @param {any} ly */ (lx, ly) => rop2EventTouchFrame(c, lx, ly),
    rop2EventTouchFrameHead: () => rop2EventTouchFrameHead(c),
    rop2WorldTouchFrame: /** @param {any} lx @param {any} ly */ (lx, ly) => rop2WorldTouchFrame(c, lx, ly),
    rop2WorldTouchFrameHead: () => rop2WorldTouchFrameHead(c),
    rop2MenuRenderTailTouch: () => rop2MenuRenderTailTouch(c),
    rop2MenuTouchFrame: /** @param {any} lx @param {any} ly */ (lx, ly) => rop2MenuTouchFrame(c, lx, ly),
    rop2PreGameTouchFrameHead: /** @param {any} opts */ (opts) => rop2PreGameTouchFrameHead(c, opts),
    rop2CollectionTouchRenderTail: () => rop2CollectionTouchRenderTail(c),
    rop2SaveTouchFrameHead: () => rop2SaveTouchFrameHead(c),
    routeRoP2LogicalTap: /** @param {any} lx @param {any} ly */ (lx, ly) => routeRoP2LogicalTap(c, lx, ly),
    runRoP2SoftkeyTap: /** @param {any} event */ (event) => runRoP2SoftkeyTap(c, event),
    rop2MiniKeyForEvent: /** @param {any} event */ (event) => rop2MiniKeyForEvent(c, event),
    rop2DeferInput: /** @param {any} entry */ (entry) => rop2DeferInput(c, entry),
    rop2PendingLoadGate: () => rop2PendingLoadGate(c),
    rop2FlushDeferredInputs: () => rop2FlushDeferredInputs(c),
    installRop2InputListeners: () => installRop2InputListeners(c),
    handleRop2Keydown: /** @param {any} event */ (event) => handleRop2Keydown(c, event),
    handleRop2Keyup: /** @param {any} event */ (event) => handleRop2Keyup(c, event),
  };
  Object.assign(c, api);
  return api;
}

/**
 * @param {any} target
 * @param {string} type
 * @param {(event: any) => void} handler
 * @param {any} options
 * @returns {void}
 */
function bindRop2Listener(target, type, handler, options) {
  try {
    target.addEventListener(type, handler, options);
  } catch {
    /* expected: non-browser host */
  }
}

/**
 * @param {any} c
 * @returns {void}
 */
function installRop2InputListeners(c) {
  if (c.canvas && typeof c.canvas.addEventListener === 'function') {
    bindRop2Listener(c.canvas, 'pointerdown', (event) => runRoP2SoftkeyTap(c, event), { signal: c.sessionSignal });
  }
  // FACT 3 (RoP2 letterbox clamp): the pack branch never calls boot(), so the
  // margin clamp gets the SAME wrapper (the event carries the out-of-frame
  // point; handleRoP2SoftkeyTap folds it onto the native frame edge).
  if (typeof c.setMarginTapHandler === 'function') {
    try {
      c.setMarginTapHandler(/** @param {any} clamped @param {any} event */ (clamped, event) => {
        if (!clamped) return;
        runRoP2SoftkeyTap(c, event);
      });
    } catch {
      /* expected: non-browser host */
    }
  }
  const doc = typeof document !== 'undefined' && typeof document.addEventListener === 'function' ? document : null;
  if (doc) {
    bindRop2Listener(doc, 'keydown', (event) => handleRop2Keydown(c, event), { capture: true, signal: c.sessionSignal });
    bindRop2Listener(doc, 'keyup', (event) => handleRop2Keyup(c, event), { capture: true, signal: c.sessionSignal });
    bindRop2Listener(doc, 'click', (event) => handleRop2NotebookClick(c, event), { signal: c.sessionSignal });
  }
  const win = typeof window !== 'undefined' && typeof window.addEventListener === 'function' ? window : null;
  if (win) bindRop2Listener(win, 'blur', () => handleRop2WindowBlur(c), { signal: c.sessionSignal });
}

export { rop2DialogueKey, syncRoP2DialoguePaging, rop2AdvanceDialogueTap, syncRoP2IdleNavCursor };
export { rop2RepaintNow, rop2MovieSkipArm, handleRoP2SoftkeyTap, rop2EventOwnsTouch, rop2EventTouchFrame };
export { rop2EventTouchFrameHead, rop2WorldTouchFrame, rop2WorldTouchFrameHead, rop2MenuRenderTailTouch, rop2MenuTouchFrame };
export { rop2PreGameTouchFrameHead, rop2CollectionTouchRenderTail, rop2SaveTouchFrameHead, routeRoP2LogicalTap };
export { runRoP2SoftkeyTap, rop2MiniKeyForEvent, rop2DeferInput, rop2PendingLoadGate, rop2FlushDeferredInputs };
export { handleRop2Keydown, handleRop2Keyup };
export { installRop2InputListeners };
export { handleRop2WindowBlur };