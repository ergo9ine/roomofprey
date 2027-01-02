// @ts-check
import {
  planRoomSprites, planRoP2FgiFrame, ROP2_FGI,
} from '../../presentation/render/room.js';
import {
  paintCameraFxOverlay, paintMapDeleteFill, paintMaskShape, paintRoomBackground, planCameraFxOverlays, paintRoP2FgiDraws,
} from '../../presentation/render/effects.js';
import { s8 } from './shared.js';

/**
 * @param {any} st
 * @param {any} origin
 * @returns {any}
 */
export function buildSceneSpritePlanOpts(st, origin) {
  const { camFx, definitionBytes, childrenOf, held, motionStates, animate, frameCount, session, roomObjectShown, policy } = st;
  const { ox, oy, view } = origin;
  return {
    parseDefinition: /** @param {any} name @returns {any} */ (name) => definitionBytes.get(name) || null,
    containerChildren: /** @param {any} name */ (name) => childrenOf(name).map(/** @param {any} c */ (c) => ({ width: c.width, height: c.height })),
    motionStates: held ? held.motionStates : motionStates, advance: animate && !held, ox, oy, frameCount,
    spriteActions: session.game.spriteMotions ?? null,
    objectMotion: /** @param {any} kind @param {any} i */ (kind, i) => session.game.objMotion?.[`${kind}:${i}`] ?? null,
    reverse: camFx?.reverse ?? 0,
    shakeX: camFx?.shakeX ?? 0,
    shakeY: camFx?.shakeY ?? 0,
    cull: { camX: origin.camX, camY: origin.camY, showW: view.showW, showH: view.showH },
    shown: held ? (held.mapId === held.sceneId ? held.objShow : null) : roomObjectShown(),
    policy: policy ?? session?.patchPolicy ?? null,
  };
}

/**
 * @param {any} rt
 * @param {any} st
 * @param {any} out
 * @returns {Promise<any>}
 */
export async function paintRoomBgAndObjects(rt, st, out) {
  const { ctx, clear, loadRecordImage, paintRoomPlans, childCanvas, order } = rt;
  const { paintBg, held, camFx, roomOrigin, paintRoom, animate, frameCount, advanceObserved, stepFgiFrame } = st;
  const bg = await loadRecordImage(paintBg);
  out.bgCanvas = bg.canvas;
  out.dims = { w: bg.canvas.width, h: bg.canvas.height };
  const useHeldCam = held && camFx && held.mapId === held.sceneId && Number.isFinite(camFx.camX);
  const heldCam = held ? (useHeldCam ? camFx : null) : undefined;
  const origin = roomOrigin(out.dims, heldCam);
  const { ox, oy, view } = origin;
  out.roomOx = ox;
  out.roomOy = oy;
  out.camera = { x: origin.camX, y: origin.camY };
  out.showBox = [view.showX, view.showY, view.showW, view.showH];
  out.cameraWords = { x: origin.camX, y: origin.camY, maxX: view.maxCamX, maxY: view.maxCamY };
  clear();
  const reverseOn = Number(Boolean(camFx?.reverse)) !== 0;
  out.bgAudit = paintRoomBackground(ctx, bg.canvas, {
    left: ox + s8(camFx?.shakeX ?? 0), top: oy + s8(camFx?.shakeY ?? 0), clip: out.showBox,
    blend: reverseOn ? 0x11 : null, alpha255: 0xff, whiteFill: reverseOn,
  });
  const plans = planRoomSprites(paintRoom, buildSceneSpritePlanOpts(st, origin));
  if (animate && !held) {
    out.cellsAdvanced = advanceObserved(plans);
    stepFgiFrame(frameCount);
  }
  order.push('mapImg');
  const drawn = await paintRoomPlans(ctx, plans, childCanvas);
  for (const plan of plans) order.push(`obj:${plan.key}`);
  out.spritesDrawn = drawn.spritesDrawn;
  out.partsDrawn = drawn.partsDrawn;
  return origin;
}

/**
 * @param {any} rt
 * @param {any} st
 * @param {any} origin
 * @param {any} out
 * @returns {Promise<any>}
 */
export async function paintRoomSceneOverlays(rt, st, origin, out) {
  const { ctx, lcdW, lcdH, loadRecordImage, paintRoomPlans, childCanvas, order } = rt;
  const { session, held, camFx, fgiOptionOn, fgiLive, roomCursorPosition, planRoomCursor, frameOwnerHold } = st;
  const { ox, oy, view } = origin;
  if (fgiOptionOn(session)) {
    order.push('fgi');
    const fgiSt = held ? (held.fgiState ?? fgiLive()) : fgiLive();
    const draws = fgiSt.drawn ?? planRoP2FgiFrame(fgiSt.fgi, {
      optionOn: true, counter: 1, show: out.showBox, blend: session.fgiRgb?.blend ?? 0, alpha: session.fgiRgb?.alpha ?? 0xff,
    }).draws;
    let image = null;
    if (draws.length > 0) {
      try { image = (await loadRecordImage(ROP2_FGI.record(fgiSt.fgi.id))).canvas; } catch { image = null; }
    }
    out.fgiAudit = { ...paintRoP2FgiDraws(ctx, draws, image), id: fgiSt.fgi.id, type: fgiSt.fgi.type, offset: fgiSt.fgi.offset, draws: draws.length };
  }
  if (camFx && (camFx.flashLight & 0xff) !== 0) {
    const pos = roomCursorPosition(held);
    const mask = { cx: pos.x + ox, cy: pos.y + oy, shape: 0, radius: camFx.flashRadius | 0 };
    out.flashAudit = { ...paintMaskShape(ctx, mask, lcdW, lcdH), cx: mask.cx, cy: mask.cy, radius: mask.radius };
    order.push('mask');
  }
  const cursorPlan = planRoomCursor(view, out.camera, camFx, frameOwnerHold, held);
  order.push('cursor');
  if (cursorPlan) {
    const cursorDrawn = await paintRoomPlans(ctx, [cursorPlan], childCanvas);
    out.cursorAudit = {
      bank: cursorPlan.bank, action: cursorPlan.action, dir: cursorPlan.dir, cell: cursorPlan.cell,
      x: cursorPlan.x, y: cursorPlan.y, parts: cursorDrawn.partsDrawn,
    };
  }
}

/**
 * @param {any} rt
 * @param {any} st
 * @returns {Promise<any>}
 */
export async function paintRoomSceneLayer(rt, st) {
  const { ctx, lcdW, lcdH, clear } = rt;
  const { mapDeleted, roomHidden, session } = st;
  const out = {
    spritesDrawn: 0, partsDrawn: 0, cellsAdvanced: false, dims: { w: lcdW, h: lcdH },
    camera: null, showBox: null, cameraWords: null, bgCanvas: null, roomOx: 0, roomOy: 0,
    bgAudit: null, cursorAudit: null, flashAudit: null, fgiAudit: null,
  };
  if (mapDeleted) {
    clear();
    paintMapDeleteFill(ctx, session.mapDelete.color, lcdW, lcdH);
    return out;
  }
  if (roomHidden) {
    clear();
    return out;
  }
  const origin = await paintRoomBgAndObjects(rt, st, out);
  await paintRoomSceneOverlays(rt, st, origin, out);
  return out;
}

/** @param {any} rt @param {any} st @returns {Promise<any>} */
export async function loadPinLightImage(rt, st) {
  const { loadRecordImage } = rt;
  const { roomHidden, camFx } = st;
  if (roomHidden || (camFx?.state ?? 0) !== 20 || !camFx?.pinArt) return null;
  try {
    const pl = await loadRecordImage('i/IMG_PL');
    return { image: pl.canvas, width: pl.canvas.width, height: pl.canvas.height };
  } catch { /* expected: a missing pin-light record paints no pin light */ return null; }
}

/** @param {any} rt @param {any} st @param {any} pinLight @returns {any} */
export function paintCameraFxOverlaysPass(rt, st, pinLight) {
  const { ctx, lcdW, lcdH, order } = rt;
  const { roomHidden, camFx, session, showBox, cameraWords } = st;
  let camFxOverlays = [];
  /** @type {any} */
  let mapFadeAudit = { overlay: 'none', alpha: 0 };
  if (!roomHidden) {
    const activePolicy = rt.policy ?? session?.patchPolicy ?? null;
    const overlayOps = planCameraFxOverlays(camFx, {
      lcdW, lcdH, showBox, camera: cameraWords,
      mapFade: { level: session.mapFade.level, color: session.mapDelete.color },
      pinLight,
    });
    camFxOverlays = overlayOps.map((op) => paintCameraFxOverlay(ctx, op, { policy: activePolicy }));
    for (const op of overlayOps) order.push(`camFx:${op.kind}`);
    mapFadeAudit = camFxOverlays.find((o) => o.overlay === 'fade') ?? mapFadeAudit;
  }
  return { camFxOverlays, mapFadeAudit };
}

/** @param {any} rt @param {any} st @returns {Promise<any>} */
export async function paintMapDrawEffectPass(rt, st) {
  const { ctx, paintRoomPlans, childCanvas, order } = rt;
  const { roomHidden, camFx, session, showBox, camera, bgCanvas, roomOx, roomOy, frameOwnerHold, paintRoom, definitionBytes, childrenOf, held, motionStates, frameCount, roomObjectShown } = st;
  /** @type {any} */ let mapDrawAudit = { overlay: 'none', kind: 0, alpha: 0 };
  const mapDrawEffect = frameOwnerHold ? null : session.game.mapDrawEffect;
  if (!roomHidden && mapDrawEffect?.on && bgCanvas) {
    const kind = mapDrawEffect.kind & 0xff;
    const alpha255 = mapDrawEffect.param & 0xff;
    const bgRes = paintRoomBackground(ctx, bgCanvas, { left: roomOx, top: roomOy, clip: showBox, blend: kind, alpha255 });
    const effectPlans = planRoomSprites(paintRoom, {
      parseDefinition: (name) => definitionBytes.get(name) || null,
      containerChildren: /** @param {any} name */ (name) => childrenOf(name).map(/** @param {any} c */ (c) => ({ width: c.width, height: c.height })),
      motionStates: held ? held.motionStates : motionStates, advance: false, ox: roomOx, oy: roomOy,
      frameCount, spriteActions: session.game.spriteMotions ?? null,
      objectMotion: /** @param {any} k @param {any} i */ (k, i) => session.game.objMotion?.[`${k}:${i}`] ?? null,
      shakeX: camFx?.shakeX ?? 0, shakeY: camFx?.shakeY ?? 0, effect: { blend: kind, alpha255 }, effectRedraw: true,
      cull: camera && showBox ? { camX: camera.x, camY: camera.y, showW: showBox[2], showH: showBox[3] } : null,
      shown: held ? (held.mapId === held.sceneId ? held.objShow : null) : roomObjectShown(),
      policy: rt.policy ?? session?.patchPolicy ?? null,
    });
    order.push('mapEffDraw');
    const redrawn = await paintRoomPlans(ctx, effectPlans, childCanvas);
    mapDrawAudit = { overlay: 'mapEffDraw', kind, alpha: alpha255, background: bgRes.background, parts: redrawn.partsDrawn };
  }
  return mapDrawAudit;
}

/** @param {any} rt @param {any} st @returns {Promise<any>} */
export async function paintRoomCameraAndMapEffects(rt, st) {
  const pinLight = await loadPinLightImage(rt, st);
  const overlays = paintCameraFxOverlaysPass(rt, st, pinLight);
  const mapDrawAudit = await paintMapDrawEffectPass(rt, st);
  return { camFxOverlays: overlays.camFxOverlays, mapFadeAudit: overlays.mapFadeAudit, mapDrawAudit };
}
