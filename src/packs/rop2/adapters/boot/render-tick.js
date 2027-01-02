// @ts-check
import { planRoomSprites } from '../../presentation/render/room.js';
import {
  LOGICAL_WIDTH, LOGICAL_HEIGHT,
} from '../../../../resources/maps.js';
import { cameraFxHidesRoom } from '../../presentation/render/effects.js';
import { paintEventSkyAndEffects, prepareTitleBanner, prepareFocusLineOverlay, advanceHeldCursorSession, paintGameFrameChrome, resolveRoomEventFrameFlag, finalizePostChromeOverlays } from './effects.js';
import { paintRoomSceneLayer, paintRoomCameraAndMapEffects } from './room-paint.js';

/** @typedef {Record<string, any>} RoP2BootHostState */

/**
 * @param {RoP2BootHostState} S
 * @returns {Promise<any>}
 */
export async function renderRoomInnerImpl(S, { animate = false, gameFrame = true, ptone = true, frameOwnerHold = false, deferTitleBanner = false } = {}) {
  const { advanceObserved, cameraMoveSig, canvas, childrenOf, clear, content, definitionBytes, effectMoveSig, evtSprResolver, fgiLive, fgiOptionOn, focusLineResolver, fontRenderable, glyphFont, liveSession, loadRecordImage, mainFrameWord, makeHeldSession, makeTempCanvas, mapDrawEffectSig, objectMoveSig, paintActorBadge, paintDrawUI, paintGameSituation, paintRoomPlans, paintSoftkeyBand, planRoomCursor, policy, recordDims, roomCursorPosition, roomObjectShown, roomOrigin, situ, stepFgiFrame, syncSceneFromVm, trackedImage } = S;
  syncSceneFromVm();
  const held = frameOwnerHold && S.preRenderDispatch ? S.preRenderDispatch : null;
  const paintRoom = held ? held.room : S.currentRoom;
  const paintBg = held ? held.bg : S.currentBg;
  let session = held ? makeHeldSession(held, false) : liveSession;
  S.paintedCameraSig = cameraMoveSig(session);
  S.paintedObjectSig = objectMoveSig(session);
  S.paintedEffectSig = frameOwnerHold ? '||' : effectMoveSig(session);
  S.paintedMapEffectSig = frameOwnerHold ? '0,0,0' : mapDrawEffectSig(session);
  const ctx = canvas();
  const dimsFallback = ctx.canvas || {};
  const lcdW = dimsFallback.width ?? LOGICAL_WIDTH;
  const lcdH = dimsFallback.height ?? LOGICAL_HEIGHT;
  /** @type {any[]} */ const order = [];
  const rt = {
    ctx, lcdW, lcdH, clear, loadRecordImage, paintRoomPlans, recordDims, trackedImage, childrenOf,
    definitionBytes, content, fontRenderable, glyphFont, makeTempCanvas, evtSprResolver, focusLineResolver,
    childCanvas: new Map(), order, policy,
  };
  if (animate && !held) S.roomTick += 1;
  const frameCount = mainFrameWord() ?? S.roomTick;
  const mapDeleted = session.mapDelete.on !== 0;
  const camFx = session.camFx;
  const roomHidden = mapDeleted || cameraFxHidesRoom(camFx);
  const sceneOut = await paintRoomSceneLayer(rt, {
    mapDeleted, roomHidden, session, paintBg, held, camFx, roomOrigin, paintRoom,
    definitionBytes, childrenOf, motionStates: S.motionStates, animate, frameCount, advanceObserved, stepFgiFrame,
    roomObjectShown, fgiOptionOn, fgiLive, roomCursorPosition, planRoomCursor, frameOwnerHold, policy,
  });
  session = advanceHeldCursorSession(held, camFx, liveSession, session, makeHeldSession);
  const camEffOut = await paintRoomCameraAndMapEffects(rt, {
    roomHidden, camFx, session, showBox: sceneOut.showBox, camera: sceneOut.camera,
    cameraWords: sceneOut.cameraWords, bgCanvas: sceneOut.bgCanvas, roomOx: sceneOut.roomOx,
    roomOy: sceneOut.roomOy, frameOwnerHold, paintRoom, definitionBytes, childrenOf, held,
    motionStates: S.motionStates, frameCount, roomObjectShown,
  });
  const eventFrame = resolveRoomEventFrameFlag(frameOwnerHold, session);
  const evOut = await paintEventSkyAndEffects(rt, { eventFrame, frameOwnerHold, session });
  const chromeOut = await paintGameFrameChrome({
    gameFrame, frameOwnerHold, session, held, situ, paintDrawUI, paintSoftkeyBand, paintGameSituation, paintActorBadge,
  });
  const bannerStep = Number.isInteger(liveSession.game?.titleBannerStep) ? liveSession.game.titleBannerStep : -1;
  const paintBannerFn = await prepareTitleBanner(rt, bannerStep, paintRoom);
  const paintFocusFn = await prepareFocusLineOverlay(rt, eventFrame, evOut.skyGate, session.focusLine);
  const camState = camFx ? camFx.state : 0;
  const result = {
    mapId: paintRoom.id, spritesDrawn: sceneOut.spritesDrawn, partsDrawn: sceneOut.partsDrawn,
    bgW: sceneOut.dims.w, bgH: sceneOut.dims.h, camera: sceneOut.camera,
    ...chromeOut,
    mapDeleted, mapFade: camEffOut.mapFadeAudit, fx: evOut.fxAudit,
    ptone: { overlay: 'none', alpha: 0 }, mosaic: { overlay: 'none', level: 0 },
    cellsAdvanced: sceneOut.cellsAdvanced,
    camFx: { hidden: roomHidden, state: camState, overlays: camEffOut.camFxOverlays.map(/** @type {(o: any) => any} */ ((o) => o.overlay)) },
    background: sceneOut.bgAudit, showBox: sceneOut.showBox, cursor: sceneOut.cursorAudit,
    flashLight: sceneOut.flashAudit, mapDrawEffect: camEffOut.mapDrawAudit, fgi: sceneOut.fgiAudit,
    sky: evOut.skyAudit, title: null, focus: null, skyGate: evOut.skyGate, order,
    deferredTitleBanner: null,
  };
  return finalizePostChromeOverlays(rt, result, {
    deferTitleBanner, paintBannerFn, paintFocusFn, frameOwnerHold, skyGate: evOut.skyGate, ptone, session,
  });
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} [s]
 * @returns {any}
 */
export function cameraMoveSigImpl(S, s = S.session) {
  const f = s.camFx;
  const c = s.cursorBlock;
  if (!f) return '';
  // Map_drawMap's udada tail @0x5f9b0-0x5fa78 paints the [camera+0x3d]
  // value it read (udadaDrawn) and increments it in the same render; every
  // phase (including the colourless clearing ones) is a base-room repaint
  // boundary, so the drawn flash byte is part of the frame signature.
  return [
    f.camX, f.camY, f.state, f.count, f.phase, f.zoomHold, f.flashLight, f.flashRadius,
    f.reverse, f.shakeX, f.shakeY, f.udada, f.udadaDrawn,
    s.mapDelete?.on, s.mapDelete?.color, s.mapFade?.level, c?.x, c?.y,
  ].join(',');
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} [s]
 * @returns {any}
 */
export function objectMoveSigImpl(S, s = S.session) {
  const g = s.game;
  const sm = g?.spriteMotions
    ? Object.entries(g.spriteMotions).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}:${v}`).join(',')
    : '';
  const om = g?.objMotion
    ? Object.entries(g.objMotion).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => (v ? `${k}:${v.action}:${v.hold}:${v.gen}` : k)).join(',')
    : '';
  const sh = s.objShow
    ? Object.entries(s.objShow).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}:${v}`).join(',')
    : '';
  return `${g?.bgImageId ?? ''}|${sm}|${om}|${sh}`;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} [s]
 * @returns {any}
 */
export function effectMoveSigImpl(S, s = S.session) {
  const fx = s.evtSpr
    ? s.evtSpr.map(/** @type {(slot: any) => any} */ ((slot) => (slot ? `${slot.id}:${slot.mot}:${slot.mode}:${slot.drawnFrame ?? slot.frame}:${slot.pos}:${slot.loaded}:${slot.drawnPasses?.join(',') ?? ''}` : 'null'))).join(';')
    : '';
  const fl = s.focusLine
    ? `${s.focusLine.active}:${s.focusLine.loaded}:${s.focusLine.drawnFrame ?? s.focusLine.frame}`
    : '';
  const sk = s.sky
    ? `${s.sky.loaded}:${s.sky.phase}:${s.sky.drawnPhase ?? s.sky.phase}`
    : '';
  return `${fx}|${fl}|${sk}`;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} fn
 * @returns {any}
 */
export function setMenuOpenGateImpl(S, fn) {
  S.menuOpenGate = typeof fn === 'function' ? fn : null;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} [s]
 * @returns {any}
 */
export function mapDrawEffectSigImpl(S, s = S.session) {
  const fx = s.game?.mapDrawEffect;
  if (!fx) return '';
  return `${fx.on ? 1 : 0},${fx.kind & 0xff},${fx.param & 0xff}`;
}

/** True when the shared _iSpaceFrm byte is still fading on an idle frame
 *  the GameFrame owns (strip alpha changes per drawUI frame).
 *  @param {RoP2BootHostState} S @returns {boolean} */
export function isSpaceFadingForTick(S) {
  const { session } = S;
  return S.spaceFrm > 0 && session.wait === null
    && session.selectRetiredThisFrame !== true
    && !(Array.isArray(session.funcQueue) && session.funcQueue.length > 0);
}

/** Whether this slice moved anything the painted room shows: the dialogue
 *  typing tick plus the camera/object/effect/op18 signatures.
 *  @param {RoP2BootHostState} S @param {boolean} isMenu @returns {boolean} */
export function computeAdvanceRoomTickReveal(S, isMenu) {
  const { objectMoveSig, effectMoveSig, mapDrawEffectSig, cameraMoveSig, tickDialogueReveal } = S;
  const objectMoved = S.paintedObjectSig !== null && objectMoveSig() !== S.paintedObjectSig;
  const effectMoved = S.paintedEffectSig !== null && effectMoveSig() !== S.paintedEffectSig;
  // op18 Map_EffdrawMap: see the fenced note above advanceRoomTick. The
  // latch [ev+0x3b1] with its kind/param is part of the frame's picture.
  const mapEffectMoved = S.paintedMapEffectSig !== null && mapDrawEffectSig() !== S.paintedMapEffectSig;
  // S10-R4-02: GameMenu_Process @0x45988 is a bare `bx lr` and GameMenu_Render @0x49918
  // draws Map_drawMap without servicing EventMgr textboxes. While the notebook is open,
  // suppress tickDialogueReveal so the question body cursor, pause state and description
  // fade stay frozen.
  const revealMoved = (isMenu ? false : tickDialogueReveal())
    || (S.paintedCameraSig !== null && cameraMoveSig() !== S.paintedCameraSig)
    || objectMoved
    || effectMoved
    || mapEffectMoved;
  return revealMoved;
}

/** The room cell walk for one advanceRoomTick slice (the plan is discarded;
 *  only motion states mutate), composed with the repaint verdict.
 *  @param {RoP2BootHostState} S @param {boolean} revealMoved @returns {boolean} */
export function walkRoomCellsForTick(S, revealMoved) {
  const { session, definitionBytes, childrenOf, mainFrameWord, roomCullWindow, roomObjectShown, stepFgiFrame, advanceRoomCursor, advanceObserved } = S;
  // The drawn frame uses the already-stepped process word (MainFrame_Process
  // @0x5bf9c runs at the frame head, then Map_drawMap/Objects_drawObject read
  // it @0x6d97c before their draw-then-increment cell walk).
  const frameCount = mainFrameWord();
  if (frameCount === null) S.roomTick += 1;
  const frame = frameCount === null ? S.roomTick : frameCount;
  const plans = planRoomSprites(S.currentRoom, {
    parseDefinition: (name) => definitionBytes.get(name) || null,
    containerChildren: /** @param {any} name */ (name) => childrenOf(name).map(/** @param {any} c */ (c) => ({ width: c.width, height: c.height })),
    motionStates: S.motionStates, advance: true, ox: 0, oy: 0,
    frameCount: frame,
    spriteActions: session.game.spriteMotions ?? null,
    objectMotion: /** @param {any} kind @param {any} i */ (kind, i) => session.game.objMotion?.[`${kind}:${i}`] ?? null,
    // a culled or hidden object is not walked (Objects_drawObject is not
    // reached / returns before the cell advance)
    cull: roomCullWindow(),
    shown: roomObjectShown(),
  });
  // Map_drawMap @0x603f8: the fgi walk (option on) right after the lists.
  const fgiMoved = stepFgiFrame(frame);
  // Cursor_drawCursor @0x5f6e4 walks the cursor cells in the same frame.
  const cursorMoved = advanceRoomCursor();
  // The op18 second object pass paints on every native render frame while
  // the latch stands, so the frame owes a repaint even when the BASE walk
  // left every drawn cell where it was (the ghost cell moved instead:
  // Objects_drawObject reads the post-walk counter @0x6d7cc/@0x6d948).
  const effectOn = session.game.mapDrawEffect?.on === true;
  if (cursorMoved || fgiMoved) return advanceObserved(plans) || true;
  // A pending _iSpaceFrm fade changes the strip alpha on every idle drawUI
  // frame (@0x42ba0 / @0x42c8c): the idle frame owes a repaint until it
  // reaches 0 (only the GameFrame calls drawUI, so events never burn it).
  if (isSpaceFadingForTick(S)) return advanceObserved(plans) || true; // the cell walk still runs first
  return advanceObserved(plans) || effectOn || revealMoved;
}

/**
 * Advance one 50 ms room-animation frame WITHOUT painting. The pump calls
 * this every game slice while the room layer owns the screen: the native
 * Map_drawMap @ 0x5fc0c walks every loaded object's cell each render frame
 * (kind 3 full rate, kind 1 overlays half rate on the MainFrame bit —
 * 0x6d97c-0x6d9a8, both looping: the loader seeds hold=1 @ 0x6de0c/0x6e1cc).
 * Returns true only when a DRAWN CELL actually moved (1-cell hold loops
 * tick frames WITHOUT changing pixels: the caller chains a repaint only for
 * that frame — a static room never thrashes the canvas),
 * false while map-delete owns the screen (Map_drawMap returns before the
 * object walks @ 0x5f0d0-0x5f154). The plan is discarded: positions never
 * enter the cell walk, only the motion states mutate.
 *
 * op18 Map_EffdrawMap is the exception: while the [ev+0x3b1] latch is set
 * EventMgr_Render @ 0x3fbbc/@ 0x3fd84 runs the second object pass on EVERY
 * render frame, and that pass draws the counter the base walk just left
 * behind (@ 0x6d7cc/@ 0x6d948) — the ghost cell can change on a frame whose
 * BASE cell did not — so every tick of the window owes a repaint. The
 * frame that changes the latch (op19's clear, EventMgr_onFunctions
 * 0x3ecb8 strb 0 → [ev+0x3b1], or a new kind/param @ 0x3ecfc/@ 0x3ecf8)
 * owes one too, or the last inverted picture stays on screen.
 * @param {RoP2BootHostState} S @param {any} [options] @returns {boolean}
 */
export function advanceRoomTickImpl(S, options = {}) {
  const { session, syncDialogueBox, faceView } = S;
  const isMenu = options?.menu === true || options?.skipDialogueReveal === true || S.menuOpenGate?.() === true;
  // S01-02: EventMgr_Render @0x3fb6c-@0x3fb74 exits immediately when
  // [ev+0x17] is set, so a skipped op20 parse frame neither walks Map_drawMap
  // nor advances room/HUD frame serials.
  if (session.pendingMinigame != null && session.skipping === true) {
    return false;
  }
  // One scheduled 50 ms game slice = one MainFrame frame (timerCB @0x68c60
  // runs MainFrame_Process @0x5bf9c + MainFrame_Render @0x5b80c once per
  // tick). The drawUI fade is charged per OWNER frame, so this is the id
  // paintDrawUI compares to decide whether a repaint is a new frame.
  S.roomFrameSerial += 1;
  if (session.op21HandoffFrame === true) {
    // S01-V01: EventMgr_tickEvent @0x3fa4c-0x3fa68 ran initTemp +
    // checkAndDoEvent (installing the child's textbox if any) and returned 0,
    // so EventMgr_Render @0x3fb60-@0x3fb64 skips Map_drawMap and drawText on
    // this frame. Arm the box now (cursor 0) so the NEXT frame ticks and draws it.
    const { tb } = syncDialogueBox();
    if (!tb) {
      faceView.draws = [];
      faceView.owner = null;
    }
    return false;
  }
  // The 50 ms slice also owns the dialogue typing tick (the tickMovie →
  // tickTextBox @0x3dc94 arm runs on every game frame, over the room or
  // under the box): when a glyph landed, the host owes the dialogue one
  // repaint — the box types one glyph per tick exactly like the phone
  // (audit dialogue-typewriter-reveal-missing).
  // S04-08: EventMgr_Render @0x3fb08 draws screen effects on EVERY normal
  // render, even when mapDelete.on is set. Track effect moves so animated
  // effect slots continue animating during delays with hidden map.
  const revealMoved = computeAdvanceRoomTickReveal(S, isMenu);
  if (session.mapDelete.on !== 0) return revealMoved;
  // [p2-F5] F4 wiring (a) twin: Map_drawMap @0x5f13c early-returns BEFORE the
  // object cell walk (@0x5fc0c) while the covered terminal stands — the cells
  // do not advance under a black screen either.
  if (cameraFxHidesRoom(session.camFx)) return revealMoved;
  return walkRoomCellsForTick(S, revealMoved);
}
