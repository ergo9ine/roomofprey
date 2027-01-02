// @ts-check
/** Composed scene, minimap and status draw-list planning. */
import { pack565Rgb } from '../../primitives/rgb565.js';
import { NAMEBOX_FILL_ALPHA } from '../scene.js';
import { ROP1_HUD_DESCRIPTOR, TIMER_DIGIT_H, TIMER_DIGIT_W, TIMER_Y, timerDigitDraws } from '../native-hud.js';
import { VIEWPORT, viewportGeometry } from '../viewport.js';
import { MINIMAP_DIMMER_ALPHA } from '../minimap.js';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH, MINIMAP_CANCEL_ART, clamp01, firePatch, opacityToAlpha255, resolvePaintPolicy, rgbTriple, toAlpha255, validateMinimapCancelArt } from './shared.js';
import { anchoredImageOps, callbackOps, isImageLike, makeList, opBlit, opClear, opFillAlphaRect, opFillRect565, opStrokeRect, opTextLineRaw, opTextPage, spritePartOps, textLineOp } from './ops.js';
import { firstDefined, pick, planHudFullBottomDrawList, planHudOuterDrawList, planHudTextRightDrawList } from './hud-plan.js';
import { mapOps } from './map-plan.js';
import { popupOps, titleBannerOps } from './banner-popup-plan.js';

/**
 * @param {any} showMap
 * @returns {any}
 */
function sceneGeometryFor(showMap) {
  if (!Number.isFinite(showMap?.mapW) || !Number.isFinite(showMap?.mapH)) {
    const displayedW = showMap?.displayedW ?? Math.min(showMap?.mapW ?? VIEWPORT.w, VIEWPORT.w);
    const displayedH = showMap?.displayedH ?? Math.min(showMap?.mapH ?? VIEWPORT.h, VIEWPORT.h);
    return {
      mapW: showMap?.mapW ?? displayedW,
      mapH: showMap?.mapH ?? displayedH,
      camX: 0,
      camY: 0,
      originX: VIEWPORT.x + ((VIEWPORT.w - displayedW) >> 1),
      originY: VIEWPORT.y + ((VIEWPORT.h - displayedH) >> 1),
      displayedW,
      displayedH,
    };
  }
  const geometry = viewportGeometry(showMap.mapW, showMap.mapH, showMap.camera?.x, showMap.camera?.y);
  // Only the Pack1 host supplies nativeShake. Other packs/callers keep
  // their existing geometry; the still show-box clip is not displaced.
  if (showMap.nativeShake) {
    geometry.originX += Number.isInteger(showMap.nativeShake.dx) ? showMap.nativeShake.dx : 0;
    geometry.originY += Number.isInteger(showMap.nativeShake.dy) ? showMap.nativeShake.dy : 0;
  }
  return geometry;
}

/**
 * @param {any} value
 * @returns {any}
 */
function imageLikeOrNull(value) {
  return isImageLike(value) ? value : null;
}

/**
 * @param {any} resolved
 * @param {any} state
 * @returns {any}
 */
function resolveSceneShowMap(resolved, state) {
  if (resolved && 'showMap' in resolved) return resolved.showMap;
  if (pick(state, 'map') && !pick(state, 'skipMap')) return state.map;
  return null;
}

/**
 * @param {any} resolved
 * @param {any} opts
 * @returns {any}
 */
function sceneParts(resolved, opts) {
  const state = firstDefined(pick(resolved, 'state'), resolved, {});
  const showMap = resolveSceneShowMap(resolved, state);
  const hud = firstDefined(pick(resolved, 'hud'), pick(state, 'hud'));
  const rawPolicy = firstDefined(
    pick(opts, 'policy'),
    pick(opts, 'patchPolicy'),
    pick(state, 'patchPolicy'),
    pick(showMap, 'patchPolicy'),
    pick(resolved, 'patchPolicy'),
  );
  const badge = pick(state, 'badge');
  const title = pick(state, 'title');
  return {
    state,
    showMap,
    geometry: pick(resolved, 'geometry') ?? (showMap ? sceneGeometryFor(showMap) : null),
    background: firstDefined(
      pick(resolved, 'background'),
      imageLikeOrNull(pick(showMap, 'background')),
      imageLikeOrNull(pick(state, 'background')),
    ),
    mapImages: firstDefined(
      pick(resolved, 'mapImages'),
      pick(resolved, 'spriteImages'),
      pick(showMap, 'spriteImages'),
      [],
    ),
    fxImages: firstDefined(pick(resolved, 'fxImages'), pick(resolved, 'effectSpriteImages')),
    fxImage: pick(resolved, 'fxImage') ?? null,
    closeupImage: pick(resolved, 'closeupImage') ?? null,
    faceImages: pick(resolved, 'faceImages') ?? null,
    iconImages: pick(resolved, 'iconImages') ?? null,
    mapCursor: firstDefined(pick(resolved, 'mapCursor'), pick(resolved, 'cursor'), pick(showMap, 'cursor')),
    hud,
    hudGeo: firstDefined(pick(hud, 'descriptor'), pick(resolved, 'hudDescriptor'), ROP1_HUD_DESCRIPTOR),
    hudUi: firstDefined(
      pick(resolved, 'hudUi'),
      pick(resolved, 'hudImages'),
      pick(hud, 'uiImages'),
      pick(hud, 'ui'),
      [],
    ),
    hudTouch: firstDefined(pick(resolved, 'hudTouch'), pick(hud, 'touch'), pick(hud, 'touchImage')),
    timerStrip: firstDefined(pick(resolved, 'timerStrip'), pick(state, 'timerStrip')),
    arrowImage: pick(resolved, 'arrowImage') ?? null,
    badgeImage: firstDefined(pick(resolved, 'badgeImage'), imageLikeOrNull(pick(badge, 'image'))),
    floorBadgeImage: firstDefined(
      pick(resolved, 'floorBadgeImage'),
      imageLikeOrNull(pick(title, 'badgeImage')),
      imageLikeOrNull(pick(title, 'badge')),
    ),
    font: firstDefined(pick(opts, 'font'), pick(resolved, 'font'), pick(state, 'font')),
    policy: resolvePaintPolicy(rawPolicy),
  };
}

/**
 * @param {any} ctx
 * @returns {any}
 */
function badgeOpsFor(ctx) {
  const badge = ctx.state.badge;
  if (!badge || !ctx.badgeImage) return [];
  return [
    ...anchoredImageOps(ctx.badgeImage, 4, 55, 9),
    textLineOp(ctx.font, badge.name, 17, 56, 'rgb(220,220,220)', 'left'),
  ];
}

/**
 * @param {any} ctx
 * @returns {any}
 */
function composedMapOptions(ctx) {
  const showMap = ctx.showMap;
  return {
    flipH: showMap.bgTransform?.flipH === true,
    flipV: showMap.bgTransform?.flipV === true,
    flashlight: showMap.flashlight ?? null,
    cursor: ctx.mapCursor,
    mapEffect: showMap.mapEffect ?? null,
    focusSpot: showMap.focusSpot ?? null,
    nativeFocusLcdClip: showMap.nativeFocusLcdClip === true,
    nativeCursorBoundary: showMap.nativeCursorBoundary === true,
    nativeCursorPaint: showMap.nativeCursorPaint,
    nativeBadgePaint: () => badgeOpsFor(ctx),
    nativeShake: showMap.nativeShake ?? null,
    nativeShakeActive: showMap.nativeShakeActive === true,
    approvedB410: showMap.approvedB410 === true,
    patchPolicy: ctx.policy,
    covered: showMap.covered === true,
  };
}

/**
 * @param {any} ctx
 * @returns {any}
 */
function sceneMapSceneOps(ctx) {
  const options = composedMapOptions(ctx);
  const ops = mapOps(
    ctx.geometry,
    ctx.background,
    ctx.mapImages,
    ctx.showMap.sprites ?? [],
    ctx.showMap.markers ?? [],
    options,
  );
  // Transfer-target badge (Map_drawImgSelPerson 0x4f5bc via drawMap
  // 0x4fb3c..0x4fb60: after Cursor_drawCursor, before the outer HUD):
  // p/_IMG_G_UI child 0 (10x12) at (DPX+4, DPY+3) = (4,55) anchor 9
  // plus the CharInfo_getName 0x4a8a4 recipient name (CSV bank 4 col 5)
  // in RGB(220,220,220) at (DPX+10+7, DPY+4) = (17,56), bitmap font.
  // drawMap's covered early return also precedes this badge branch
  // (0x4f7b0 -> 0x4fa9c); the separately composed outer HUD still runs.
  // With the native cursor boundary the badge already painted through
  // the nativeBadgePaint callback inside the map.
  if (ctx.showMap.covered !== true && ctx.showMap.nativeCursorBoundary !== true) {
    ops.push(...badgeOpsFor(ctx));
  }
  return ops;
}

/**
 * @param {any} state
 * @param {any} timerStrip
 * @param {any} policy
 * @returns {any}
 */
function timerOps(state, timerStrip, policy) {
  if (!state.timer || !timerStrip) return [];
  const remainingMs = typeof state.timer.sample === 'function'
    ? state.timer.sample()
    : state.timer.remainingMs;
  if (remainingMs === null) return [];
  const ops = [];
  for (const draw of timerDigitDraws(remainingMs, policy)) {
    // internalGrpCopyFrameBuffer 0x5f144..0x5f15c/0x5f1e8: a negative
    // whole-digit source crop has no intersection with the strip.
    if (draw.srcX < 0) continue;
    ops.push(opBlit(timerStrip, draw.x, TIMER_Y, {
      sx: draw.srcX,
      sy: 0,
      sw: TIMER_DIGIT_W,
      sh: TIMER_DIGIT_H,
      dw: TIMER_DIGIT_W,
      dh: TIMER_DIGIT_H,
    }));
  }
  return ops;
}

/**
 * EventMgr_drawAlpha 0x35844 overlay paint. Native 565 mode uses the exact
 * held-colour fill for stored alpha 0 (Approved ROP1-B161); when the policy
 * disables that ID the held colour is blended at alpha 255 like the APK.
 * @param {any} overlay
 * @param {any} policy
 * @returns {any}
 */
function sceneOverlayOps(overlay, policy) {
  if (!overlay || !(overlay.opacity > 0)) return [];
  if (!overlay.nativeRgb565) {
    const alpha = opacityToAlpha255(overlay.opacity);
    return [opFillAlphaRect(
      0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, alpha, rgbTriple(overlay.color || '#000'),
    )];
  }
  const opacity = clamp01(overlay.opacity);
  const effectivePolicy = resolvePaintPolicy(policy);
  const held = overlay.storedAlpha === 0 || opacity === 1;
  const color = rgbTriple(overlay.nativeRgb565);
  // Approved ROP1-B161 (S04-01): the APK's EventMgr_drawAlpha 0x35844 blends a held opaque colour (stored alpha 0) at alpha 255 over the exact DM_FillRectRGB, so a non-zero multiple of 8 lands one RGB565 step darker; the port fills that held colour at exact RGB565 truncation and keeps the /256 mix for stored alpha 1..254.
  if (!held) {
    return [opFillAlphaRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, Math.round(opacity * 255), color)];
  }
  if (!effectivePolicy.isEnabled('ROP1-B161')) {
    return [opFillAlphaRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, 255, color)];
  }
  firePatch(effectivePolicy, 'ROP1-B161', 'renderer.paintSceneOverlay.exactFill', {
    storedAlpha: overlay.storedAlpha,
    opacity,
  });
  return [opFillRect565(
    0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, pack565Rgb(color[0], color[1], color[2]),
  )];
}

/** Native owner order: outer → full idle bottom → timer → overlay. */
/**
 * @param {any} ctx
 * @returns {any}
 */
function sceneStatusOps(ctx) {
  const ops = [];
  if (ctx.hud && ctx.hud.outer) ops.push(...planHudOuterDrawList(ctx.hudUi, ctx.hudGeo).ops);
  if (ctx.hud && ctx.hud.bottom === 'full') {
    ops.push(...planHudFullBottomDrawList(ctx.hudUi, ctx.hudTouch, ctx.hudGeo, ctx.hud.mapId ?? null).ops);
  }
  // Countdown readout (GameFrame_drawTimer 0x3d240) after the bottom HUD.
  ops.push(...timerOps(ctx.state, ctx.timerStrip, ctx.policy));
  ops.push(...sceneOverlayOps(ctx.state.overlay, ctx.policy));
  return ops;
}

/** Transient effect sprite/image plus the opcode-36 closeup clue. */
/**
 * @param {any} ctx
 * @returns {any}
 */
function sceneEffectsOps(ctx) {
  const { state } = ctx;
  const ops = [];
  if (state.effectSprite) {
    ops.push(...spritePartOps(ctx.fxImages ?? [], state.effectSprite.parts ?? [], state.effectSprite.x, state.effectSprite.y, {
      skipOutOfRange: state.effectSprite.nativeGbm === true,
    }));
  }
  if (state.effectImage && ctx.fxImage) {
    ops.push(...anchoredImageOps(
      ctx.fxImage, state.effectImage.x, state.effectImage.y, state.effectImage.anchor ?? 9,
    ));
  }
  // Opcode-36 closeup clue (EventMgr_drawCloseUp): black200 full
  // screen, then the source image at its screen position, before
  // face/text. It clears with the native text/closeup state.
  if (state.closeup) {
    ops.push(opFillAlphaRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, 200, [0, 0, 0]));
    if (ctx.closeupImage) {
      ops.push(opBlit(ctx.closeupImage, Math.round(state.closeup.x), Math.round(state.closeup.y)));
    }
  }
  return ops;
}

/**
 * @param {any} ctx
 * @returns {any}
 */
function sceneFaceOps(ctx) {
  const face = ctx.state.face;
  if (!face) return [];
  const base = face.partsBase ?? face.partsStatic ?? [];
  const expr = face.partsExpr ?? [];
  return [
    ...spritePartOps(ctx.faceImages ?? [], base, face.x, face.y),
    ...spritePartOps(ctx.faceImages ?? [], expr, face.x, face.y),
  ];
}

/**
 * @param {any} ctx
 * @returns {any}
 */
function sceneFrameOps(ctx) {
  const frame = ctx.state.frame;
  if (!frame) return [];
  // GMenuFrame_drawDscBoxFrame 0x3ac70..0x3ac88: black alpha150.
  return [
    opFillAlphaRect(
      frame.x, frame.y, frame.w, frame.h,
      toAlpha255(frame.fillAlpha ?? 150 / 255), [0, 0, 0],
    ),
    opStrokeRect(frame.x, frame.y, frame.w, frame.h, frame.border ?? '#aaa'),
  ];
}

/**
 * @param {any} ctx
 * @returns {any}
 */
function sceneNameOps(ctx) {
  const name = ctx.state.name;
  if (!name) return [];
  if (!Number.isFinite(name.x) || !Number.isFinite(name.y)) {
    throw new TypeError('scene-plan: name x/y must be finite');
  }
  const ops = [];
  // Exact native namebox first (white 180/255 + slant strips), then name.
  if (name.box) {
    const alpha = Math.round(NAMEBOX_FILL_ALPHA * 255);
    ops.push(opFillAlphaRect(name.box.x, name.box.y, name.box.w, name.box.h, alpha, [255, 255, 255]));
    for (const slant of name.slants || []) {
      ops.push(opFillAlphaRect(slant.x, slant.y, slant.w, slant.h, alpha, [255, 255, 255]));
    }
  }
  ops.push(textLineOp(
    ctx.font,
    name.text,
    name.x,
    name.y,
    name.color || (name.box ? '#000' : '#fff'),
    name.align || 'left',
  ));
  return ops;
}

/**
 * @param {any} ctx
 * @returns {any}
 */
function sceneTextOps(ctx) {
  const text = ctx.state.text;
  if (!text) return [];
  if (!Number.isFinite(text.x) || !Number.isFinite(text.y)) {
    throw new TypeError('scene-plan: text x/y must be finite');
  }
  // Icon art draws at the text.js `drawX` pen (the native pixelPen - 3
  // offset already lives in text.js); never subtract 3 a second time.
  return [opTextPage(text.page, text.x, text.y, {
    defaultColor: text.defaultColor ?? '#ffffff',
    colorOverride: text.colorOverride ?? null,
    lineHeight: text.lineHeight ?? 15,
    icons: ctx.iconImages ?? text.icons ?? null,
  })];
}

/** Face/frame/name, then the framed-text right label, then the text page. */
/**
 * @param {any} ctx
 * @returns {any}
 */
function planSceneDialogueOps(ctx) {
  const ops = [
    ...sceneFaceOps(ctx),
    ...sceneFrameOps(ctx),
    ...sceneNameOps(ctx),
  ];
  // Original frame/name→right-label→text order (EventMgr_drawTextFrame):
  // the framed-text right softkey paints after the namebox/name and
  // before the text/dn-arrow. Mode 2/3 never reaches this branch.
  if (ctx.hud && (ctx.hud.textRight === 'menu' || ctx.hud.textRight === 'skip')) {
    ops.push(...planHudTextRightDrawList(ctx.hud.textRight, ctx.hudUi, ctx.hudGeo).ops);
  }
  ops.push(...sceneTextOps(ctx));
  return ops;
}

/** Authentic opening composition in native EventMgr_Render order:
 *  clear -> map (skipped when skipMap/mode 2) -> badge -> HUD outer ->
 *  full bottom -> timer -> overlay -> effect sprite -> effect image ->
 *  closeup -> face + frame + name -> HUD textRight -> text -> popup ->
 *  arrow -> optional extraOps (choice/acquire) -> map title banner. */
/**
 * @param {any} resolved
 * @param {any} opts
 * @returns {any}
 */
export function planSceneDrawList(resolved, opts = {}) {
  const options = opts ?? {};
  const ctx = sceneParts(resolved, options);
  const { state } = ctx;
  const ops = [opClear(0)];
  if (ctx.showMap) ops.push(...sceneMapSceneOps(ctx));
  ops.push(...sceneStatusOps(ctx));
  ops.push(...sceneEffectsOps(ctx));
  ops.push(...planSceneDialogueOps(ctx));
  if (state.popup) ops.push(...popupOps(state.popup, ctx.font));
  // Dn-arrow (EventMgr_drawTextFrame 0x36f34..0x36f68 via
  // EventMgr_drawDnArrow 0x36114): p/RMGC child 4 (9x7) at
  // (frame.x+218, frame.y+frame.h-8) anchor 9 once the page is fully
  // revealed, 1px up when MainFrame%6==1. Painted after the text.
  if (state.arrow && ctx.arrowImage) {
    const arrowY = state.arrow.up ? state.arrow.y - 1 : state.arrow.y;
    ops.push(...anchoredImageOps(ctx.arrowImage, state.arrow.x, arrowY, 9));
  }
  // Native EventMgr_Render order (0x39798->0x3979c->0x39724): the genuine
  // acquisition popup paints after arrow/choice and before the title.
  ops.push(...callbackOps(options.choice));
  ops.push(...callbackOps(options.acquire));
  ops.push(...callbackOps(options.extraOps));
  if (state.title) {
    ops.push(...titleBannerOps(state.title, ctx.floorBadgeImage, ctx.policy, ctx.font));
  }
  return makeList('rop1', 'planSceneDrawList', ops);
}

/* ------------------------------------------------------------------ minimap */

/**
 * @param {any} loaded
 * @param {any} index
 * @param {any} entry
 * @returns {any}
 */
function loadedImagesFor(loaded, index, entry) {
  if (Array.isArray(loaded)) {
    const value = loaded[index];
    if (Array.isArray(value)) return value;
    if (value && typeof value === 'object') return [value];
  }
  return entry.images ?? [];
}

/** Native minimap overlay (MiniMap_Render 0x56598..66b8) paint plan:
 *  full-screen black dimmer, note skin, every visited sequence (dir 1),
 *  current room (dir 2), then floor/name titles right-aligned, then the
 *  cancel icon. Unavailable plans paint nothing. */
/**
 * @param {any} plan
 * @param {any} loaded
 * @param {any} cancelImage
 * @param {any} options
 * @returns {any}
 */
export function planMinimapDrawList(plan, loaded, cancelImage = null, options = {}) {
  if (!plan || typeof plan !== 'object' || plan.available !== true) {
    return makeList('rop1', 'planMinimapDrawList', []);
  }
  const font = options?.font ?? (typeof options?.measureLine === 'function' ? options : null);
  const cancel = cancelImage ?? options?.cancelImage ?? null;
  // Pack1 MiniMap_Render uses DM_FillRectAlphaRGB black200: integer
  // /256 over truncated RGB565 channels. The legacy Canvas path uses
  // MINIMAP_DIMMER_ALPHA (200/255), which converts back to alpha 200.
  const dimmerAlpha = options?.nativeRgb565 === false
    ? Math.round(MINIMAP_DIMMER_ALPHA * 255)
    : 200;
  const ops = [opFillAlphaRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, dimmerAlpha, [0, 0, 0])];
  const entries = [plan.note, ...(plan.drawList ?? []), plan.currentRoomDraw].filter(Boolean);
  entries.forEach((entry, index) => {
    const images = loadedImagesFor(loaded, index, entry);
    ops.push(...spritePartOps(images, entry.parts ?? [], entry.x ?? 120, entry.y ?? 200));
  });
  for (const title of plan.titles || []) {
    ops.push(textLineOp(font, title.text, title.x, title.y, title.color || '#000', title.align || 'right'));
  }
  if (cancel) {
    if (Number.isFinite(cancel.width) && Number.isFinite(cancel.height)) {
      validateMinimapCancelArt(cancel);
    }
    ops.push(...anchoredImageOps(cancel, MINIMAP_CANCEL_ART.x, MINIMAP_CANCEL_ART.y, MINIMAP_CANCEL_ART.anchor, {
      fallbackW: MINIMAP_CANCEL_ART.w,
      fallbackH: MINIMAP_CANCEL_ART.h,
    }));
  }
  return makeList('rop1', 'planMinimapDrawList', ops);
}

/** Product status text on black (renderer renderStatus). */
/**
 * @param {any} state
 * @returns {any}
 */
export function planStatusDrawList(state) {
  const lines = Array.isArray(state) ? state : (state?.lines ?? []);
  const ops = [opClear(0)];
  lines.forEach((/** @type {any} */ line, /** @type {any} */ index) => {
    ops.push(opTextLineRaw(String(line), LOGICAL_WIDTH / 2, 150 + index * 22, '#fff', 'center', null));
  });
  return makeList('rop1', 'planStatusDrawList', ops);
}
