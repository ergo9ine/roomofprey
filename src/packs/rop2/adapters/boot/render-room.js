// @ts-check
import {
  createRoP2FgiState, planRoP2FgiFrame, ROP2_FGI,
} from '../../presentation/render/room.js';
import {
  cameraFxHidesRoom, paintWidePartOp,
} from '../../presentation/render/effects.js';
import { blitRop2SpritePart } from '../../presentation/render/index.js';
import { isRop2RendererImageError } from '../state.js';
import { rop2SceneBackdropId } from './shared.js';

/** @typedef {Record<string, any>} RoP2BootHostState */

/** Blit planned room parts (Objects_drawObject → SP_drawSprite(Eff) →
 *  DM_DrawImage / DM_DrawImageMirror / DM_DrawEffect). Shared by the
 * @param {RoP2BootHostState} S
 * @param {any} ctx
 * @param {any} plans
 * @param {any} childCanvas
 * @returns {Promise<any>}
 *  Map_drawMap object walk and the op18 Map_EffdrawMap redraw. */
export async function paintRoomPlansImpl(S, ctx, plans, childCanvas) {
  const { childrenOf, trackedImage } = S;
  let spritesDrawn = 0;
  let partsDrawn = 0;
  for (const plan of plans) {
    const children = childrenOf(plan.container);
    let any = false;
    for (const part of plan.parts) {
      const meta = children[part.child];
      if (!meta) continue;
      let surface = childCanvas.get(meta.id);
      if (surface === undefined) {
        // Staged RoP2 child art carries BAKED alpha (RGBA PNGs, native
        // zero-skip already applied); the 'png' re-key path would turn
        // every alpha-0 pixel opaque black. Keep the alpha.
        surface = await trackedImage(meta.src, meta.format);
        childCanvas.set(meta.id, surface);
      }
      // part.left/top is the NATIVE draw box: narrow parts centred
      // (GM_CalcAnchor 0x12), 100/100 non-gray WIDE parts TOP-LEFT,
      // scaled/gray wide parts centred on the scaled box, 90/270
      // transposed footprint (room-paint §1.3 — the old comment claimed
      // "anchor 0x12 on every part path so the box is always centred",
      // which the R-anchor no-op at @0x4adc8 refutes for the wide path).
      // An unresolved box skips the part (fail closed — the `?? part.x`
      // fallback silently anchored wide parts on the wrong box).
      if (!Number.isInteger(part.left) || !Number.isInteger(part.top)) continue;
      blitRop2SpritePart(ctx, part, surface, { paintWidePartOp, tag: 'room' });
      partsDrawn += 1;
      any = true;
    }
    if (any) spritesDrawn += 1;
  }
  return { spritesDrawn, partsDrawn };
}

// ---- Map_drawMap's visibility inputs (tests/rop2-parity-room-visuals) ----
/** The live cull window: [camera+0x14]/[+0x16] + the show size (Map_drawMap
 *  0x5f2e8/@ 0x5f308 compare the object box against them). */
/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
export function roomCullWindowImpl(S) {
  const { imageDimensions, roomOrigin, scenario } = S;
  const dims = imageDimensions.get(rop2SceneBackdropId(scenario.byScene.get(S.currentSceneId)) ?? S.currentRoom?.imageId);
  if (!dims) return null;
  const { view, camX, camY } = roomOrigin(dims);
  return { camX, camY, showW: view.showW, showH: view.showH };
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
export function fgiLiveImpl(S) {
  const { recordDims, scenario, session } = S;
  const block = session.camFx ?? null;
  if (S.fgiState && S.fgiState.block === block && S.fgiState.sceneId === S.currentSceneId) return S.fgiState;
  const header = scenario.byScene.get(S.currentSceneId)?.header ?? {};
  const id = Number.isInteger(header.b5) ? header.b5 & 0xff : ROP2_FGI.none;
  const dims = id !== ROP2_FGI.none ? recordDims(ROP2_FGI.record(id)) : null;
  S.fgiState = {
    block, sceneId: S.currentSceneId, drawn: null, drawnKey: null,
    fgi: createRoP2FgiState({ id, type: header.b6 ?? 0, w: dims?.w ?? 0, h: dims?.h ?? 0 }),
  };
  return S.fgiState;
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
export function fgiShowRectImpl(S) {
  const { imageDimensions, roomOrigin, scenario } = S;
  const dims = imageDimensions.get(rop2SceneBackdropId(scenario.byScene.get(S.currentSceneId)) ?? S.currentRoom?.imageId);
  if (!dims) return null;
  const { view } = roomOrigin(dims);
  return [view.showX, view.showY, view.showW, view.showH];
}

/** One Map_drawFgi call on a Map_drawMap frame (draw + the even-frame
 * @param {RoP2BootHostState} S
 * @param {any} [frameCount]
 * @returns {any}
 *  walk). Returns true when this frame's draw calls changed. */
export function stepFgiFrameImpl(S, frameCount = S.roomTick) {
  const { fgiLive, fgiOptionOn, fgiShowRect, session } = S;
  const st = fgiLive();
  if (!fgiOptionOn()) {
    const had = st.drawn !== null;
    st.drawn = null;
    st.drawnKey = null;
    return had;
  }
  const show = fgiShowRect();
  if (!show) return false;
  const r = planRoP2FgiFrame(st.fgi, {
    optionOn: true, counter: frameCount, show, blend: session.fgiRgb?.blend ?? 0, alpha: session.fgiRgb?.alpha ?? 0xff,
  });
  st.fgi = { ...st.fgi, offset: r.offset };
  const key = JSON.stringify(r.draws);
  const moved = key !== st.drawnKey;
  st.drawn = r.draws;
  st.drawnKey = key;
  return moved;
}

/** @param {any} fgiState @returns {any} */
export function cloneFgiStateForSnapshot(fgiState) {
  return fgiState ? {
    ...fgiState,
    fgi: { ...fgiState.fgi },
    drawn: fgiState.drawn ? fgiState.drawn.map(/** @type {(d: any) => any} */ ((d) => d.slice())) : null,
  } : null;
}

/** @param {Map<any, any>} motionStates @returns {Map<any, any>} */
export function cloneMotionStatesForSnapshot(motionStates) {
  return new Map(Array.from(motionStates.entries(), ([k, v]) => [k, v ? { ...v } : v]));
}

/** @param {any} visual @returns {any} */
export function cloneRoomCursorVisual(visual) {
  if (!visual) return null;
  return {
    ...visual,
    cells: Array.isArray(visual.cells) ? visual.cells.slice() : visual.cells,
  };
}

/** @param {any} roomCursor @returns {any} */
export function cloneRoomCursorForSnapshot(roomCursor) {
  if (!roomCursor) return null;
  return {
    ...roomCursor,
    visual: cloneRoomCursorVisual(roomCursor.visual),
    draw: roomCursor.draw ? { ...roomCursor.draw } : null,
    drawOverlay: roomCursor.drawOverlay ? { ...roomCursor.drawOverlay } : null,
  };
}

/** @param {any} game @returns {any} */
export function snapshotGameBlock(game) {
  const cloneObjMotion = game.objMotion
    ? Object.fromEntries(Object.entries(game.objMotion).map(([k, v]) => [k, v ? { ...v } : v]))
    : {};
  return {
    bgImageId: game.bgImageId ?? null,
    cursorType: game.cursorType ?? 0,
    liveCursorType: game.liveCursorType ?? 0,
    useData: Array.isArray(game.useData) ? game.useData.slice() : [-1, -1],
    useDataChar: game.useDataChar ?? 0,
    spriteMotions: game.spriteMotions ? { ...game.spriteMotions } : {},
    objMotion: cloneObjMotion,
    mapDrawEffect: { on: false, kind: 0, param: 0 },
    titleBannerStep: game.titleBannerStep ?? -1,
  };
}

/** @param {RoP2BootHostState} S @param {any} phase @returns {any} */
export function buildRenderDispatchSnapshotImpl(S, phase) {
  const { session, syncSceneFromVm, situ } = S;
  syncSceneFromVm();
  const game = session.game ?? {};
  return {
    phase,
    sceneId: S.currentSceneId,
    room: S.currentRoom,
    bg: S.currentBg,
    wait: session.wait ?? null,
    selectRetiredThisFrame: session.selectRetiredThisFrame === true,
    funcQueue: Array.isArray(session.funcQueue) ? session.funcQueue.slice() : [],
    dialogue: session.dialogue ? { ...session.dialogue } : null,
    mapId: session.mapId,
    mapDelete: { ...session.mapDelete },
    mapFade: { ...session.mapFade },
    camFx: session.camFx ? { ...session.camFx } : null,
    camFxRef: session.camFx ?? null,
    cursorBlock: session.cursorBlock ? { ...session.cursorBlock } : null,
    cursorItem: session.cursorItem,
    rop2Options: Array.isArray(session.rop2Options) ? session.rop2Options.slice() : session.rop2Options,
    fgiRgb: session.fgiRgb ? { ...session.fgiRgb } : null,
    fgiState: cloneFgiStateForSnapshot(S.fgiState),
    objShow: session.objShow ? { ...session.objShow } : null,
    motionStates: cloneMotionStatesForSnapshot(S.motionStates),
    roomCursor: cloneRoomCursorForSnapshot(S.roomCursor),
    lastSyncArmed: S.lastSyncArmed,
    situ: { ...situ },
    game: snapshotGameBlock(game),
    postCursor: null,
  };
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} [phase]
 * @returns {any}
 */
export function capturePreRenderDispatchImpl(S, phase = 'timer') {
  const { buildRenderDispatchSnapshot } = S;
  if (phase === 'timer') {
    if (S.preRenderDispatch?.phase === 'cursor') {
      if (!S.preRenderDispatch.postCursor) {
        S.preRenderDispatch.postCursor = buildRenderDispatchSnapshot('post-cursor');
      }
      return S.preRenderDispatch;
    }
    if (S.preRenderDispatch) return S.preRenderDispatch;
  }
  S.preRenderDispatch = buildRenderDispatchSnapshot(phase);
  return S.preRenderDispatch;
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
export function clearPreRenderDispatchImpl(S) {
  S.preRenderDispatch = null;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} snap
 * @param {any} [keepOwnerState]
 * @returns {any}
 */
export function makeHeldSessionImpl(S, snap, keepOwnerState = false) {
  const { liveSession } = S;
  return {
    ...liveSession,
    wait: keepOwnerState ? snap.wait : null,
    selectRetiredThisFrame: keepOwnerState ? snap.selectRetiredThisFrame : false,
    funcQueue: keepOwnerState ? snap.funcQueue : [],
    dialogue: keepOwnerState ? snap.dialogue : null,
    mapId: snap.mapId,
    mapDelete: snap.mapDelete,
    mapFade: snap.mapFade,
    camFx: snap.camFx ? { ...snap.camFx } : null,
    cursorBlock: snap.cursorBlock,
    cursorItem: snap.cursorItem,
    rop2Options: snap.rop2Options,
    fgiRgb: snap.fgiRgb,
    objShow: snap.objShow,
    evtSpr: [],
    focusLine: null,
    sky: null,
    ptone: { on: 0, level: 0, color: 0, mode: 0 },
    mosaic: { level: 0 },
    isTalkState: () => false,
    rng: /** @type {(lo: any, hi: any) => any} */ ((lo, hi) => liveSession.rng(lo, hi)),
    game: snap.game,
  };
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} options
 * @returns {Promise<any>}
 */
export async function renderRoomImpl(S, options) {
  const { capturePaintScope, paintScopeIsCurrent, renderRoomInner, syncSceneFromVm } = S;
  syncSceneFromVm();
  const heldId = options?.frameOwnerHold && S.preRenderDispatch ? S.preRenderDispatch.sceneId : null;
  const paintId = heldId ?? S.currentSceneId;
  const scope = capturePaintScope();
  try {
    const result = await renderRoomInner(options);
    if (paintScopeIsCurrent(scope)) S.paintedSceneId = paintId;
    return result;
  } catch (error) {
    // Image failure leaves the scene unpainted so the host gate stays closed.
    if (paintScopeIsCurrent(scope)) {
      S.paintedSceneId = isRop2RendererImageError(error)
        ? (S.paintedSceneId === paintId ? null : S.paintedSceneId) : paintId;
    }
    throw error;
  }
}

/** S07-V02: LoadFrame_Process(3) @ 0x5b7d4 -> GameFrame_loadRes @ 0x44cc8 ->
 *  Map_loadMap @ 0x60f60 loads the room image synchronously in native, while
 *  EventMgr_Render @ 0x3fb5c-@ 0x3fb64 may early-return on an op21 handoff
 *  (or event retirement) without drawing. Prime the loaded scene's room/frame
 * @param {RoP2BootHostState} S
 * @returns {Promise<any>}
 *  art and open the P2HL-1 scene gate without touching the canvas. */
export async function primeLoadedSceneImpl(S) {
  const { capturePaintScope, loadRecordImage, paintScopeIsCurrent, primeFrameArt, session, syncSceneFromVm } = S;
  syncSceneFromVm();
  const primeId = S.currentSceneId;
  const scope = capturePaintScope();
  try {
    const mapDeleted = session.mapDelete.on !== 0;
    const roomHidden = mapDeleted || cameraFxHidesRoom(session.camFx);
    if (!roomHidden && S.currentBg) {
      await loadRecordImage(S.currentBg);
    }
    if (!paintScopeIsCurrent(scope)) return;
    primeFrameArt();
    S.paintedSceneId = primeId;
  } catch (error) {
    if (paintScopeIsCurrent(scope)) {
      S.paintedSceneId = isRop2RendererImageError(error)
        ? (S.paintedSceneId === primeId ? null : S.paintedSceneId) : primeId;
    }
    throw error;
  }
}

/** @param {RoP2BootHostState} S @returns {any} */
export function roomFgiStateImpl(S) {
  const { fgiLive, fgiOptionOn } = S;
  const st = fgiLive();
  return { ...st.fgi, drawn: st.drawn ? st.drawn.map(/** @type {(d: any) => any} */ ((d) => d.slice())) : null, optionOn: fgiOptionOn() };
}
