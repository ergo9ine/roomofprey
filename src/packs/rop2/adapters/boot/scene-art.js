// @ts-check
import { releaseDrawable } from '../../../../platform/adapters/resource-scope.js';
import { backgroundName } from '../../domain/scenario.js';
import {
  LOGICAL_WIDTH, LOGICAL_HEIGHT,
} from '../../../../resources/maps.js';
import {
  rop2MapViewRect, rop2DpRect,
} from '../../domain/cursor.js';
import { parseSpriteRecord } from '../../presentation/render/sprite.js';
import {
  Rop2Fb565, createRop2Fb565ContextShim,
} from '../../presentation/render/rop2-fb565.js';
import {
  effectImageRecordName, FOCUS_LINE_IMAGE,
} from '../../presentation/render/effects.js';
import { rop2CloseUpRecordName } from '../../presentation/render/closeup.js';
import { ROP2_TITLE_BANNER } from '../../presentation/render/banner.js';
import { rop2SceneBackdropId } from './shared.js';

/** @typedef {Record<string, any>} RoP2BootHostState */

/**
 * @param {any} renderer
 * @returns {any}
 */
export function createMosaicTempFactory(renderer) {
  // One reused temp canvas for the mosaic down/up scale (DM_ProdLcdMosaic
  // reads the LCD; the port scales through here instead). On the fb565
  // renderer the temp is an Rop2Fb565 (zero DOM canvas); other renderers
  // keep the DOM canvas. DOM-guarded: node lanes never paint, so they
  // never reach for document.
  /** @type {any} */ let mosaicTemp = null;
  /** @type {any} */ let mosaicFb = null;
  /** @type {any} */ let mosaicFbCtx = null;
  /**
   * @param {number} w
   * @param {number} h
   * @returns {any}
   */
  function makeTempCanvas(w, h) {
    if (renderer?.fb?.kind === 'rop2-fb565') {
      if (!mosaicFb || mosaicFb.width !== w || mosaicFb.height !== h) {
        mosaicFb = new Rop2Fb565(w, h);
        mosaicFbCtx = createRop2Fb565ContextShim(mosaicFb);
      }
      return { canvas: mosaicFb, ctx: mosaicFbCtx };
    }
    if (typeof document === 'undefined') throw new Error('rop2 boot: mosaic needs a DOM canvas');
    if (!mosaicTemp) mosaicTemp = document.createElement('canvas');
    mosaicTemp.width = w;
    mosaicTemp.height = h;
    return { canvas: mosaicTemp, ctx: mosaicTemp.getContext('2d', { willReadFrequently: true }) };
  }
  makeTempCanvas.dispose = () => {
    if (mosaicTemp) {
      releaseDrawable(mosaicTemp);
      mosaicTemp = null;
    }
  };
  return makeTempCanvas;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} containerName
 * @returns {any}
 */
export function childrenOfImpl(S, containerName) {
  const { containerChildren, manifest } = S;
  if (containerChildren.has(containerName)) return containerChildren.get(containerName);
  const record = manifest.recordByName.get(containerName);
  const list = (record?.imageIds || []).map(/** @type {(id: any) => any} */ ((id) => {
    const img = manifest.imageById.get(id);
    return img ? { id, src: img.src, width: img.width, height: img.height, format: img.format } : null;
  })).filter(Boolean);
  containerChildren.set(containerName, list);
  return list;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} name
 * @returns {any}
 */
export function parseEvtDefinitionImpl(S, name) {
  const { definitionBytes, parsedEvtDefs } = S;
  if (parsedEvtDefs.has(name)) return parsedEvtDefs.get(name);
  const bytes = definitionBytes.get(name);
  const record = bytes ? parseSpriteRecord(bytes, name) : null;
  parsedEvtDefs.set(name, record);
  return record;
}

/**
 * @param {RoP2BootHostState} S
 * @param {string} name
 * @returns {{ w: number, h: number } | null}
 */
export function recordDimsImpl(S, name) {
  const { manifest } = S;
  const rec = manifest.recordByName.get(name);
  const img = rec ? manifest.imageById.get((rec.imageIds || [])[0]) : null;
  return img ? { w: img.width, h: img.height } : null;
}

/** @param {RoP2BootHostState} S @returns {number | null} */
export function mainFrameWordImpl(S) {
  const { session } = S;
  return Number.isInteger(session?.gameFrameCount) ? (session.gameFrameCount | 0) : null;
}

/** @param {RoP2BootHostState} S @returns {any} */
export function canvasImpl(S) {
  return S.renderer.ctx;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} plans
 * @returns {any}
 */
export function advanceObservedImpl(S, plans) {
  let advanced = false;
  const next = new Map();
  for (const plan of plans) {
    next.set(plan.key, plan.drawnCell);
    if (S.roomDrawnCells.get(plan.key) !== plan.drawnCell) advanced = true;
  }
  S.roomDrawnCells = next;
  return advanced;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} src
 * @param {any} format
 * @returns {any}
 */
export function trackedImageImpl(S, src, format) {
  const { renderer, trackedArtLoads } = S;
  // A cached entry is either resolved or already tracked by this set.
  let cached = null;
  try { cached = renderer.cache?.get?.(`${src}`) ?? null; } catch { cached = null; }
  if (cached) return cached;
  const load = renderer.loadImage(src, format);
  trackedArtLoads.add(load);
  load.then(() => trackedArtLoads.delete(load), () => trackedArtLoads.delete(load));
  return load;
}

/** True while the loaded scene has no completed room paint (P2HL-1) or a
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  render-required image of the current in-scene phase is still loading. */
export function isScenePaintPendingImpl(S) {
  const { session, trackedArtLoads } = S;
  return session.mapId !== S.paintedSceneId || trackedArtLoads.size > 0;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} [sceneId]
 * @returns {any}
 */
export function hasPaintedSceneImpl(S, sceneId = S.session.mapId) {
  return S.paintedSceneId === sceneId;
}

// Stale-completion guard: capture the LIVE scene scope before an async
// paint/prime wait and recheck it on settle. Comparing live-before vs
// live-after (not the held paintId vs the live map) preserves
// frameOwnerHold semantics for a held paint of an earlier scene.
/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
export function capturePaintScopeImpl(S) {
  const { session } = S;
  return { mapId: session.mapId, gen: session.loaderGeneration ?? null, sceneId: S.currentSceneId };
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} scope
 * @returns {any}
 */
export function paintScopeIsCurrentImpl(S, scope) {
  const { session } = S;
  return scope.mapId === session.mapId
    && scope.gen === (session.loaderGeneration ?? null)
    && scope.sceneId === S.currentSceneId;
}

/** Start the image loads the CURRENT event/camera phase needs (idempotent:
 *  the renderer cache returns the same promise). Called by the host right
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  after a VM tick so the gate closes before the next logical frame. */
export function primeFrameArtImpl(S) {
  const { childrenOf, manifest, session, trackedImage } = S;
  const image = /** @type {(meta: any) => any} */ ((meta) => { if (meta) void trackedImage(meta.src, meta.format).catch(() => null); });
  const recordImage = /** @type {(name: any) => any} */ ((name) => {
    const rec = manifest.recordByName.get(name);
    const img = rec ? manifest.imageById.get((rec.imageIds || [])[0]) : null;
    if (img) image(img);
  });
  // EventMgr_loadSkyImg @0x3e288: both sky images finish before loaded=1.
  if ((session.sky?.loaded ?? 0) !== 0) { recordImage('i/IMG_SKY_0'); recordImage('i/IMG_SKY_1'); }
  // Map_setPinLight @0x5d398 -> Map_loadPinLight @0x5d368 (i/IMG_PL).
  if ((session.camFx?.state ?? 0) === 20 && session.camFx?.pinArt) recordImage('i/IMG_PL');
  // EventMgr_loadFocusLine @0x3bde8: SP_loadSpResS stages i/IMG_CCTR first.
  if (session.focusLine?.active) for (const meta of childrenOf(FOCUS_LINE_IMAGE)) image(meta);
  // EventMgr_loadEvtSpr @0x3e7b4: Gbm_CreateImage/SP_loadSprite before the
  // slot bytes and the loaded count are published.
  for (const slot of session.evtSpr ?? []) {
    if (!slot?.loaded) continue;
    for (const meta of childrenOf(effectImageRecordName(slot.id))) image(meta);
  }
  // GameFrame_loadTitleImg @0x442fc: the op48 bank exists before the
  // banner frame loop starts.
  if ((session.game?.titleBannerStep ?? -1) >= 0) for (const meta of childrenOf(ROP2_TITLE_BANNER.record)) image(meta);
}

/** G1: follow an IN-ENGINE transition (op46 @ 0x3f084 → base postDrain →
 *  enterMap): the VM owns the map change; the renderer re-anchors to the
 *  new scene's room core + background and re-allocates motion banks (the
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  loader frame `GameFrame_changeLoadRes @ 0x44c2c` counterpart). */
export function syncSceneFromVmImpl(S) {
  const { scenario, session } = S;
  const id = session.mapId;
  if (!Number.isInteger(id)) return;
  // S03-04: Map_loadMap @0x60f60 / Objects_loadObject @0x6dbb4 resets object
  // animation cells even for same-scene reloads. Invalidate on camFx / loaderGeneration.
  const sameScene = id === S.currentSceneId;
  const sameCamFx = session.camFx && session.camFx === S.currentCamFx;
  const sameGen = session.loaderGeneration != null && session.loaderGeneration === S.currentLoaderGen;
  if (sameScene && sameCamFx && (session.loaderGeneration == null || sameGen)) return;
  const scene = scenario.byScene.get(id);
  if (!scene) return;
  S.currentSceneId = id;
  S.currentCamFx = session.camFx ?? null;
  S.currentLoaderGen = session.loaderGeneration ?? null;
  S.currentRoom = scene;
  S.currentBg = backgroundName(/** @type {any} */ (rop2SceneBackdropId(scene)));
  S.motionStates = new Map();
  S.roomDrawnCells = new Map(); // placements/keys are per-map; the drawn-cell ledger starts fresh
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} closeupId
 * @returns {Promise<any>}
 */
export async function ensureDialogueCloseUpArtImpl(S, closeupId) {
  const { childrenOf, dialogueCloseUpArt, dialogueCloseUpLoads, renderer } = S;
  if (!Number.isInteger(closeupId)) return null;
  if (dialogueCloseUpArt.has(closeupId)) return dialogueCloseUpArt.get(closeupId);
  if (dialogueCloseUpLoads.has(closeupId)) return dialogueCloseUpLoads.get(closeupId);
  const load = (async () => {
    const child = childrenOf(rop2CloseUpRecordName(closeupId))[0];
    if (!child) return null; // no record: native GM_LoadImage fails, guard stays 0
    const img = await renderer.loadImage(child.src, child.format);
    dialogueCloseUpArt.set(closeupId, img);
    dialogueCloseUpLoads.delete(closeupId);
    return img;
  })().catch((error) => {
    dialogueCloseUpLoads.delete(closeupId);
    throw error;
  });
  dialogueCloseUpLoads.set(closeupId, load);
  return load;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} [dialogue]
 * @returns {Promise<any>}
 */
export async function ensureDialogueArtImpl(S, dialogue = S.session.dialogue) {
  const { ensureDialogueCloseUpArt, ensureDialogueFaceArt } = S;
  // The host awaits this before paintDialogue (natively loadImage runs
  // synchronously at dispatch, before the first render): faces for op39,
  // the close-up for op38 — mutually exclusive in the corpus, awaited
  // together so neither paints a frame late.
  const [face] = await Promise.all([
    ensureDialogueFaceArt(dialogue),
    ensureDialogueCloseUpArt(dialogue?.closeupId),
  ]);
  return face;
}

/** True when the dialogue's face/close-up art is already resident. The host
 *  uses this to hold the event owner and input until the on-demand art has
 *  loaded (EventMgr_setTextScript op38 @ 0x3e4ec calls EventMgr_loadImage
 *  0x3e4f8 synchronously before installing the textbox at 0x3e51c; the
 *  guest loop and key entry share one mutex, Java_co_kr_eamobile_CletEntry
 * @param {RoP2BootHostState} S
 * @param {any} [dialogue]
 * @returns {any}
 *  nativeLoop @ 0x7ce04 / nativeKeyHandleEvent @ 0x7cea8). */
export function dialogueArtCachedImpl(S, dialogue = S.session.dialogue) {
  const { dialogueCloseUpArt, dialogueFaceArt } = S;
  if (!dialogue) return true;
  const faceId = dialogue.face?.faceId;
  if (Number.isInteger(faceId) && faceId >= 0 && faceId <= 9 && !dialogueFaceArt.has(faceId)) return false;
  const closeupId = dialogue.closeupId;
  if (Number.isInteger(closeupId) && !dialogueCloseUpArt.has(closeupId)) return false;
  return true;
}

/** @param {RoP2BootHostState} S @param {any} snap */
export function noteDialogueArtImpl(S, snap) {
  const { dialogueArtCached, ensureDialogueArt } = S;
  if (!snap || snap.wait !== 'dialogue' || !snap.dialogue) { S.dialogueArtGate = null; return; }
  if (S.dialogueArtGate?.dialogue === snap.dialogue) return;
  if (dialogueArtCached(snap.dialogue)) { S.dialogueArtGate = null; return; }
  const dialogue = snap.dialogue;
  const promise = ensureDialogueArt(dialogue).then(
    () => { if (S.dialogueArtGate?.promise === promise) S.dialogueArtGate = null; },
    () => { if (S.dialogueArtGate?.promise === promise) S.dialogueArtGate = null; },
  );
  S.dialogueArtGate = { dialogue, promise };
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
export function dialogueInputBlockedImpl(S) {
  return S.dialogueArtGate !== null;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} [dialogue]
 * @returns {Promise<any>}
 */
export async function ensureDialogueFaceArtImpl(S, dialogue = S.session.dialogue) {
  const { childrenOf, definitionBytes, dialogueFaceArt, dialogueFaceLoads, renderer } = S;
  const faceId = dialogue?.face?.faceId;
  if (!Number.isInteger(faceId) || faceId < 0 || faceId > 9) return null;
  if (dialogueFaceArt.has(faceId)) return dialogueFaceArt.get(faceId);
  if (dialogueFaceLoads.has(faceId)) return dialogueFaceLoads.get(faceId);
  const load = (async () => {
    const suffix = String(faceId).padStart(2, '0');
    const definition = `s/SPR_CH_${suffix}`;
    const container = `i/IMG_CH_${suffix}`;
    const bytes = definitionBytes.get(definition);
    if (!bytes) throw new Error(`rop2 dialogue face: missing ${definition}`);
    const record = parseSpriteRecord(bytes, definition);
    const metas = childrenOf(container);
    if (metas.length === 0) throw new Error(`rop2 dialogue face: missing ${container} children`);
    const children = await Promise.all(metas.map(/** @type {(meta: any) => any} */ ((meta) => renderer.loadImage(meta.src, meta.format))));
    const art = Object.freeze({ faceId, definition, container, record, images: Object.freeze([Object.freeze(children)]) });
    dialogueFaceArt.set(faceId, art);
    dialogueFaceLoads.delete(faceId);
    return art;
  })().catch((error) => {
    dialogueFaceLoads.delete(faceId);
    throw error;
  });
  dialogueFaceLoads.set(faceId, load);
  return load;
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
export function clearImpl(S) {
  const { canvas } = S;
  const ctx = canvas();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} name
 * @returns {Promise<any>}
 */
export async function loadRecordImageImpl(S, name) {
  const { manifest, trackedImage } = S;
  const record = manifest.recordByName.get(name);
  if (!record) throw new Error(`rop2 boot: missing manifest record ${name}`);
  const image = manifest.imageById.get((record.imageIds || [])[0]);
  if (!image) throw new Error(`rop2 boot: ${name} has no image`);
  return { canvas: await trackedImage(image.src, image.format), image };
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
export function preloadTimerArtImpl(S) {
  const { manifest, trackedImage } = S;
  if (!S.timerArtPreload) {
    const record = manifest.recordByName.get('i/IMG_TIMER');
    const image = record ? manifest.imageById.get((record.imageIds || [])[0]) : null;
    S.timerArtPreload = image ? trackedImage(image.src, image.format).catch(() => null) : Promise.resolve(null);
  }
  return S.timerArtPreload;
}

/**
 * Room draw origin — the SAME transform the hit test uses (the RoP1
 * viewport.js invariant): screen = world + show - camera, with show/cam
 * derived per axis by Map_initVar @ 0x5c334 (arithmetic >>1 centring for
 * SMALLER-than-view axes, DPX/DPY + camera-scroll for larger ones; the old
 * Math.round always-centre ignored the camera case entirely). The camera is
 * the Map_initVar INITIAL value until cursor-driven scroll lands with the
 * host wiring.
 * @param {RoP2BootHostState} S
 * @param {any} bgDims
 * @param {any} [camOverride]
 * @returns {any}
 */
export function roomOriginImpl(S, bgDims, camOverride = undefined) {
  const { canvas, liveCameraBlock } = S;
  // Map_initVar reads the display LIVE: DPW=_lcdG[0x4c], DPH=_lcdG[0x4e]-
  // 0x64 (@0x5c36c-@0x5c38c) — the DP box is derived from the canvas words
  // (audit rop2-dp-viewport-device-baked), never the baked 240x300.
  const ctx = canvas();
  const dp = rop2DpRect(ctx.canvas?.width ?? LOGICAL_WIDTH, ctx.canvas?.height ?? LOGICAL_HEIGHT);
  const view = rop2MapViewRect(bgDims.w, bgDims.h, /** @type {any} */ (dp));
  // Map_drawMap @0x5f190-0x5f198 reads the LIVE camera words [+0x14]/[+0x16]
  // every frame (showX - camX / showY - camY). They live in the VM's camera
  // block (session.camFx): Map_initVar seeds them on every map load, the
  // scripted moves (ops 1-4/7/8, Map_procCamera states 1/2/11) and the
  // host's world cursor (Cursor_moveX/Y's Map_moveCameraX/Y @0x31774/
  // @0x31428, published through setRoomCamera) move them. A block that does
  // not belong to the painted scene leaves the view's seed. Clamped to
  // [0, maxCam] like Map_moveCameraX @0x5c5b0-0x5c5d4.
  const live = liveCameraBlock();
  const activeCam = camOverride !== undefined ? camOverride : live;
  const camX = activeCam ? Math.min(Math.max(activeCam.camX | 0, 0), view.maxCamX) : view.camX;
  const camY = activeCam ? Math.min(Math.max(activeCam.camY | 0, 0), view.maxCamY) : view.camY;
  return { ox: view.showX - camX, oy: view.showY - camY, view, camX, camY };
}

/** The VM camera block when it belongs to the painted scene (the session
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  loaded it: enterMap = Map_loadMap + Map_initVar). */
export function liveCameraBlockImpl(S) {
  const { session } = S;
  const cam = session.camFx;
  if (!cam || session.mapId !== S.currentSceneId || !Number.isFinite(cam.camX)) return null;
  return cam;
}

// The live Map camera is the VM camera block's [+0x14]/[+0x16]
// (session.camFx.camX/camY). The host's world cursor publishes the camera
// its Cursor_moveX/Y dead band left behind; it lands in the SAME words
// through Map_moveCameraX/Y (session.setRoomCamera). The VM replaces the
// block on every map load (Map_loadMap calloc + Map_initVar re-seed), so a
// camera published before a load — even of the same map id — never leaks
// into the new room, and one for another scene is ignored.
/** Publish the live camera for `sceneId` (the host nav camera). Returns the
 *  resulting camera words, or null when the scene is not the loaded one. */
/**
 * @param {RoP2BootHostState} S
 * @param {any} camera
 * @returns {any}
 */
export function setRoomCameraImpl(S, camera) {
  const { session } = S;
  if (!camera || !Number.isInteger(camera.sceneId) || !Number.isFinite(camera.x) || !Number.isFinite(camera.y)) return null;
  if (camera.sceneId !== session.mapId || typeof session.setRoomCamera !== 'function') return null;
  const at = session.setRoomCamera(camera.x | 0, camera.y | 0);
  return Object.freeze({ sceneId: camera.sceneId, block: session.camFx ?? null, x: at.x, y: at.y });
}
