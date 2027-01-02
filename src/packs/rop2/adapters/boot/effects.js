// @ts-check
import {
  layoutRoP2Text, drawRoP2Page,
} from '../../presentation/render/text.js';
import {
  LOGICAL_WIDTH, LOGICAL_HEIGHT,
} from '../../../../resources/maps.js';
import {
  rop2HudBandFill, rop2HudMenuLabelAt, rop2HudQuickRow,
} from '../../../../platform/classic/native-hud.js';
import { applyAnchor } from '../../../../platform/primitives/anchors.js';
import {
  effectImageRecordName, FOCUS_LINE_IMAGE, paintEffectSlots, paintFocusLine, paintMosaicOverlay, paintRoP2PTone, planEffectSlots, planFocusLine, planRoP2SkyDraw, paintRoP2SkyOps,
} from '../../presentation/render/effects.js';
import { dmFillRectAlphaRGB } from '../../presentation/render/prim565.js';
import {
  ROP2_TITLE_BANNER, describeRoP2TitleBannerDraw, paintRoP2TitleBanner, rop2TitleBannerVariant,
} from '../../presentation/render/banner.js';
import { blitRop2Image } from '../../presentation/render/index.js';
import { s8 } from './shared.js';

/**
 * @param {any} fxPlans
 * @param {any} childrenOf
 * @param {any} childCanvas
 * @param {any} trackedImage
 * @returns {Promise<any>}
 */
export async function preloadEffectPlans(fxPlans, childrenOf, childCanvas, trackedImage) {
  for (const plan of fxPlans) {
    if (plan.skipped) continue;
    const children = childrenOf(effectImageRecordName(plan.id));
    for (const part of plan.parts) {
      const meta = children[part.child];
      if (!meta || childCanvas.has(meta.id)) continue;
      childCanvas.set(meta.id, await trackedImage(meta.src, meta.format));
    }
  }
}

/**
 * @param {any} rt
 * @param {any} st
 * @returns {Promise<any>}
 */
export async function paintEventSkyAndEffects(rt, st) {
  const { ctx, lcdW, lcdH, loadRecordImage, recordDims, childrenOf, evtSprResolver, trackedImage, childCanvas, order } = rt;
  const { eventFrame, frameOwnerHold, session } = st;
  let skyAudit = null;
  let skyGate = false;
  if (eventFrame && (session.sky?.loaded ?? 0) !== 0 && session.sky.drawn) {
    const sky0 = recordDims('i/IMG_SKY_0');
    const sky1 = recordDims('i/IMG_SKY_1');
    if (sky0 && sky1) {
      const ops = planRoP2SkyDraw(session.sky.drawn, { lcdW, lcdH, sky0, sky1 });
      let images = {};
      try {
        images = {
          sky0: (await loadRecordImage('i/IMG_SKY_0')).canvas,
          sky1: (await loadRecordImage('i/IMG_SKY_1')).canvas,
        };
      } catch { images = {}; }
      skyAudit = { ...paintRoP2SkyOps(ctx, ops, images), phase: session.sky.drawn.phase, counter: session.sky.drawn.counter };
      order.push('sky');
    }
    skyGate = (session.sky.phase & 0xff) <= 2;
  }
  const activePolicy = rt.policy ?? session?.patchPolicy ?? null;
  const makeSlotOpts = /** @type {(passIndex: any) => any} */ ((passIndex) => ({
    definition: /** @param {any} id */ (id) => evtSprResolver.definition(id),
    childMeta: /** @param {any} id */ (id) => childrenOf(effectImageRecordName(id)),
    lcdW, lcdH, maxFrame: /** @param {any} id @param {any} mot */ (id, mot) => evtSprResolver.maxFrame(id, mot), passIndex, policy: activePolicy,
  }));
  const resolveChild = /** @type {(plan: any, child: any) => any} */ ((plan, child) => {
    const meta = childrenOf(effectImageRecordName(plan.id))[child];
    return meta ? (childCanvas.get(meta.id) ?? null) : null;
  });
  const fxPlans = planEffectSlots(frameOwnerHold ? [] : session.evtSpr, makeSlotOpts(0));
  const fxPainted = skyGate ? [] : fxPlans;
  await preloadEffectPlans(fxPainted, childrenOf, childCanvas, trackedImage);
  const fxAudit = paintEffectSlots(ctx, fxPainted, resolveChild);
  const isTalk = !frameOwnerHold && (typeof session.isTalkState === 'function' ? session.isTalkState() : false);
  if (isTalk && !skyGate) {
    const fxPlans1 = planEffectSlots(session.evtSpr, makeSlotOpts(1));
    if (fxPlans1.length > 0) {
      await preloadEffectPlans(fxPlans1, childrenOf, childCanvas, trackedImage);
      paintEffectSlots(ctx, fxPlans1, resolveChild);
    }
  }
  return { skyAudit, skyGate, fxAudit };
}

/**
 * @param {any} rt
 * @param {any} bannerStep
 * @param {any} paintRoom
 * @returns {Promise<any>}
 */
export async function prepareTitleBanner(rt, bannerStep, paintRoom) {
  if (bannerStep < 0 || bannerStep > ROP2_TITLE_BANNER.lastPaint) return null;
  const { ctx, lcdW, lcdH, childCanvas, content, childrenOf, trackedImage, fontRenderable, glyphFont, order } = rt;
  const bannerRoomTitle = content?.roomTitleByMap?.get(paintRoom?.id)?.name ?? null;
  const miniMapIdx = s8(paintRoom?.header?.b7 ?? 0);
  const bannerOps = describeRoP2TitleBannerDraw({
    step: bannerStep,
    miniMapIdx,
    roomTitle: bannerRoomTitle,
    lcd: { W: lcdW, H: lcdH },
  });
  const gtMetas = childrenOf(ROP2_TITLE_BANNER.record);
  /** @type {any[]} */ const gtBank = [];
  for (const op of bannerOps) {
    if ((op.kind === 'effect' || op.kind === 'gbm') && gtBank[op.child] === undefined) {
      const meta = gtMetas[op.child] ?? null;
      if (meta && !childCanvas.has(meta.id)) childCanvas.set(meta.id, await trackedImage(meta.src, meta.format));
      gtBank[op.child] = meta ? (childCanvas.get(meta.id) ?? null) : null;
    }
  }
  return () => {
    const bannerOut = paintRoP2TitleBanner(ctx, /** @type {any} */ (bannerOps), {
      banks: { [ROP2_TITLE_BANNER.record]: gtBank },
      font: (fontRenderable && glyphFont) ? { font: glyphFont, layout: layoutRoP2Text, drawPage: drawRoP2Page } : null,
    });
    order.push('title');
    return { step: bannerStep, variant: rop2TitleBannerVariant(miniMapIdx), roomTitle: bannerRoomTitle, ...bannerOut };
  };
}

/**
 * @param {any} rt
 * @param {any} eventFrame
 * @param {any} skyGate
 * @param {any} focusLine
 * @returns {Promise<any>}
 */
export async function prepareFocusLineOverlay(rt, eventFrame, skyGate, focusLine) {
  if (!eventFrame || skyGate || !focusLine?.active) return null;
  const { ctx, lcdW, lcdH, childCanvas, childrenOf, trackedImage, focusLineResolver, order } = rt;
  const focusPlan = planFocusLine(focusLine, {
    definition: () => focusLineResolver.definition(),
    childMeta: () => childrenOf(FOCUS_LINE_IMAGE),
    lcdW, lcdH,
  });
  if (focusPlan.skipped) return () => ({ painted: false, skipped: focusPlan.skipped, parts: 0 });
  const children = childrenOf(FOCUS_LINE_IMAGE);
  for (const part of focusPlan.parts) {
    const meta = children[part.child];
    if (!meta || childCanvas.has(meta.id)) continue;
    childCanvas.set(meta.id, await trackedImage(meta.src, meta.format));
  }
  return () => {
    const audit = paintFocusLine(ctx, focusPlan, /** @type {(_plan: any, child: any) => any} */ ((_plan, child) => {
      const meta = children[child];
      return meta ? (childCanvas.get(meta.id) ?? null) : null;
    }));
    order.push('focusLine');
    return audit;
  };
}

/**
 * @param {any} rt
 * @param {any} st
 * @returns {any}
 */
export function applyPostRoomScreenFx(rt, st) {
  const { ctx, lcdW, lcdH, makeTempCanvas } = rt;
  const { frameOwnerHold, skyGate, ptone, session } = st;
  /** @type {any} */ let ptoneAudit = { overlay: 'none', alpha: 0 };
  if (!frameOwnerHold && session.ptone.on !== 0 && !skyGate) {
    if (ptone) {
      ptoneAudit = paintRoP2PTone(ctx, session.ptone, lcdW, lcdH);
    } else {
      const level = session.ptone.level & 0xff;
      ptoneAudit = { overlay: 'fade', color: session.ptone.color >>> 0, alpha: level / 100, mode: session.ptone.mode & 0xff, w: lcdW, h: lcdH };
    }
  }
  let mosaicAudit = { overlay: 'none', level: 0 };
  const mosaicLevel = (frameOwnerHold || skyGate) ? 0 : session.mosaic.level & 0xff;
  if (mosaicLevel !== 0 && ptone) {
    const exactLcd = typeof ctx.getImageData === 'function' && typeof ctx.putImageData === 'function';
    mosaicAudit = typeof document === 'undefined' && !exactLcd
      ? { overlay: 'mosaic-skipped-no-canvas', level: mosaicLevel }
      : paintMosaicOverlay(ctx, mosaicLevel, lcdW, lcdH, makeTempCanvas, /** @type {(lo: any, hi: any) => any} */ ((lo, hi) => session.rng(lo, hi)));
  }
  return { ptoneAudit, mosaicAudit };
}

/**
 * @param {any} held
 * @param {any} camFx
 * @param {any} liveSession
 * @param {any} session
 * @param {any} makeHeldSession
 * @returns {any}
 */
export function advanceHeldCursorSession(held, camFx, liveSession, session, makeHeldSession) {
  if (held?.phase !== 'cursor') return session;
  const postSnap = held.postCursor;
  if (postSnap && postSnap.mapId === held.mapId) {
    if (camFx && postSnap.camFx) Object.assign(camFx, postSnap.camFx);
    return makeHeldSession(postSnap, true);
  }
  if (!postSnap && liveSession.mapId === held.mapId) {
    if (camFx && liveSession.camFx) Object.assign(camFx, liveSession.camFx);
    return liveSession;
  }
  return session;
}

/**
 * @param {any} deps
 * @returns {Promise<any>}
 */
export async function paintGameFrameChrome(deps) {
  const { gameFrame, frameOwnerHold, session, held, situ, paintDrawUI, paintSoftkeyBand, paintGameSituation, paintActorBadge } = deps;
  const queueEmpty = !(Array.isArray(session.funcQueue) && session.funcQueue.length > 0);
  const idleSession = session.wait === null && session.selectRetiredThisFrame !== true && queueEmpty;
  const idleOwner = gameFrame && (frameOwnerHold || idleSession);
  const drawUI = idleOwner ? await paintDrawUI() : null;
  const hudBand = gameFrame ? await paintSoftkeyBand(frameOwnerHold, session) : { owner: 'quickmenu-none' };
  const situVal = held?.phase === 'timer' ? held.situ : (held?.postCursor?.situ ?? situ);
  const situation = idleOwner ? await paintGameSituation(situVal) : null;
  const actorBadge = idleOwner ? await paintActorBadge(session.game) : null;
  return { drawUI, hudBand, situation, actorBadge };
}

/** EventMgr_drawTextFrame SKIP soft label (mode <= 1 flag box @ 0x3cc58,
 *  painted after the DSC sheet @ 0x3ca88..0x3cab4; position LIVE:
 *  (_lcdG[0x4c]-29, _lcdG[0x4e]-8) @ 0x3ca94-0x3cab4). The room pass defers
 *  it to paintDialogue; only the textFrame pass blits here. */
/**
 * @param {any} ctx
 * @param {any} art
 * @param {any} dialogue
 * @param {any} phase
 * @param {any} descriptor
 * @returns {any}
 */
export function paintDialogueSkipLabel(ctx, art, dialogue, phase, descriptor) {
  const mode = Number.isInteger(dialogue.mode) ? dialogue.mode : 0;
  if (mode > 1) return { owner: 'event-none', skipLabel: null, gated: 'flag-0' };
  const label = descriptor.skipLabel;
  const pos = typeof label.at === 'function'
    ? label.at(ctx.canvas?.width ?? LOGICAL_WIDTH, ctx.canvas?.height ?? LOGICAL_HEIGHT)
    : { x: label.x, y: label.y };
  const image = art.get(label.child);
  const [x, y] = applyAnchor(pos.x, pos.y, image.width, image.height, label.anchor);
  if (phase === 'textFrame') blitRop2Image(ctx, image, x, y);
  return {
    owner: 'event-skip',
    skipLabel: { child: label.child, x: Math.round(x), y: Math.round(y), w: image.width, h: image.height },
    painted: phase === 'textFrame' ? 'textFrame' : 'deferred',
  };
}

/** Bottom softkey band repaint: drawUIBack kind2 fill (@ 0x444a0) + the five
 *  kind1 quick icons with rounded backings (@ 0x44624..0x446b8, alpha 0x64) +
 *  child 12 MENU label (@ 0x444c4). The band/row/label words are LIVE
 *  (_lcdG[0x4c]/[0x4e]/[0x48] via GameFrame_drawUIBack kind2
 *  0x4446c-@ 0x444c4 and drawGameBotUI @ 0x44be4-@ 0x44bf4) — the canvas device
 *  IS _lcdG here; the descriptor's numbers are the 240x400 reference instance
 *  (audit hud-band-device-baked, D4's pattern). `paintRoundedBacking` is the
 *  createRoP2Boot-scoped DM_FillRoundRectRGB wrapper, passed in. */
/**
 * @param {any} ctx
 * @param {any} art
 * @param {any} isSelect
 * @param {any} paint
 * @param {any} phase
 * @param {any} paintRoundedBacking
 * @returns {any}
 */
export function paintSoftkeyBandHud(ctx, art, isSelect, paint, phase, paintRoundedBacking) {
  const bandW = ctx.canvas?.width ?? LOGICAL_WIDTH;
  const bandH = ctx.canvas?.height ?? LOGICAL_HEIGHT;
  const fill = rop2HudBandFill(bandW, bandH);
  if (paint) {
    // drawUIBack kind2 @0x444a0: DM_FillRectAlphaRGB PERCENT 0x50, 565-exact
    dmFillRectAlphaRGB(ctx, fill.x, fill.y, fill.w, fill.h, Math.round(fill.alpha * 100), fill.rgb);
  }
  const icons = [];
  if (!isSelect) {
    const row = rop2HudQuickRow(bandW, bandH);
    for (let k = 0; k < row.count; k += 1) {
      const x = row.x0 + row.pitch * k;
      const b = row.backing;
      paintRoundedBacking(ctx, { x: x + b.dx, y: row.y + b.dy, size: b.size, radius: b.radius, alpha: b.alpha, rgb: b.rgb });
      const image = art.get(row.childFirst + k);
      blitRop2Image(ctx, image, x + row.icon.dx, row.y + row.icon.dy, { alpha255: Math.round(row.icon.alpha * 255) });
      icons.push({ child: row.childFirst + k, x: x + row.icon.dx, y: row.y + row.icon.dy, w: image.width, h: image.height });
    }
  }
  const label = rop2HudMenuLabelAt(bandW, bandH);
  const image = art.get(label.child);
  const [mx, my] = applyAnchor(label.x, label.y, image.width, image.height, label.anchor);
  if (paint) blitRop2Image(ctx, image, mx, my);
  return {
    owner: isSelect ? 'select-menu' : 'idle',
    fill: { x: fill.x, y: fill.y, w: fill.w, h: fill.h },
    icons,
    menuLabel: { child: label.child, x: Math.round(mx), y: Math.round(my), w: image.width, h: image.height },
    painted: paint ? phase : 'deferred',
  };
}

/**
 * @param {any} frameOwnerHold
 * @param {any} session
 * @returns {any}
 */
export function resolveRoomEventFrameFlag(frameOwnerHold, session) {
  if (frameOwnerHold) return false;
  return session.wait !== null || (Array.isArray(session.funcQueue) && session.funcQueue.length > 0);
}

/**
 * @param {any} rt
 * @param {any} result
 * @param {any} opts
 * @returns {any}
 */
export function finalizePostChromeOverlays(rt, result, opts) {
  const { deferTitleBanner, paintBannerFn, paintFocusFn, frameOwnerHold, skyGate, ptone, session } = opts;
  const deferringBanner = deferTitleBanner && paintBannerFn !== null;
  if (!deferringBanner) {
    if (paintBannerFn) result.title = paintBannerFn();
    if (paintFocusFn) result.focus = paintFocusFn();
    const post = applyPostRoomScreenFx(rt, { frameOwnerHold, skyGate, ptone, session });
    result.ptone = post.ptoneAudit;
    result.mosaic = post.mosaicAudit;
    return result;
  }
  if (!ptone) {
    result.ptone = applyPostRoomScreenFx(rt, { frameOwnerHold, skyGate, ptone: false, session }).ptoneAudit;
  }
  let deferredRan = false;
  /** @type {any} */ let deferredOut = null;
  result.deferredTitleBanner = () => {
    if (deferredRan) return deferredOut;
    deferredRan = true;
    result.title = paintBannerFn();
    if (paintFocusFn) result.focus = paintFocusFn();
    if (ptone) {
      const post = applyPostRoomScreenFx(rt, { frameOwnerHold, skyGate, ptone: true, session });
      result.ptone = post.ptoneAudit;
      result.mosaic = post.mosaicAudit;
    }
    deferredOut = { title: result.title, focus: result.focus, ptone: result.ptone, mosaic: result.mosaic };
    return deferredOut;
  };
  return result;
}
