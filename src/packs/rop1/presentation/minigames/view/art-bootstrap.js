// @ts-check
/** Outer/shared/arrow art loading and first-paint bootstrap for the minigame view. */
import { miniBackgroundPlan } from '../../../domain/minigames/compose.js';
import {
  HUD_CHILD_DECO,
  HUD_CHILD_RULE,
} from '../../../../../platform/classic/native-hud.js';
import {
  loadPngImage,
  loadPackedImage,
  loadKeyedImage,
} from './image-loaders.js';
import { loadImage } from './shared.js';
import { paintOuterDecorations } from './outer-bands.js';
import {
  drawingContext,
  readFrameContext,
  presentCanvas,
} from './fb-paint.js';
import {
  reportPopupFailure,
  readFamilyArt,
} from './overlay-paint.js';
import { cancelOnViewSize } from './layout-events.js';
import { buildWall } from './wall-view.js';
import { ensureSteamStage } from './steam-view.js';
import { ensurePuzzleArt } from './puzzle-view.js';
import { ensureLockArt } from './lock-view.js';

/**
 * @param {any} rt
 * @returns {any}
 */
export function loadOuterArt(rt) {
  if (rt.hudUi || !rt.assets || typeof rt.assets.groupChildren !== 'function') return;
  let children;
  try { children = rt.assets.groupChildren('p/_IMG_G_UI'); } catch { return; }
  const indices = [HUD_CHILD_DECO, HUD_CHILD_RULE];
  if (indices.some(/** @type {any} */ i => !(children?.[i]?.url ?? children?.[i]?.src))) return;
  rt.outerArtReady = Promise.all(indices.map(/** @type {any} */ i => {
    const child = children[i], url = child.url ?? child.src;
    return child.format === 'png' ? loadPngImage(rt, url) : child.format === 'rgb565-indexed' ? loadPackedImage(rt, child) : loadImage(url);
  })).then(/** @type {any} */ images => {
    if (rt.signal.aborted || rt.exited || rt.ctl.destroyed) return;
    rt.hudUi = [];
    indices.forEach((/** @type {any} */ index, /** @type {any} */ i) => { rt.hudUi[index] = images[i]; });
    // Art may arrive after the ID0 cache. Repair only its static outer
    // artwork and the displayed frame: ctl.sync() would advance animations
    // merely because a network/decode promise completed, not a game frame.
    try {
      paintOuterDecorations(rt.wall?.art?.cache?.getContext('2d'), rt.hudUi);
      const visible = rt.session.id === 0 ? rt.wall?.canvas : rt.frame;
      paintOuterDecorations(rt.session.id === 0 ? drawingContext(rt, visible) : readFrameContext(rt), rt.hudUi);
      presentCanvas(rt, visible);
    } catch { /* expected: canvas-less hosts retain art for their next paint */ }
  }).catch(() => {
    if (!rt.signal.aborted && !rt.exited) rt.note.textContent = '원본 외곽 장식을 불러오지 못했습니다.';
  });
}

/**
 * @param {any} rt
 * @returns {any}
 */
export function loadSharedArt(rt) {
  if (!rt.assets || typeof rt.assets.groupChildren !== 'function') return;
  if (rt.session.id !== 3) return;
  try {
    const bg = rt.assets.groupChildren(miniBackgroundPlan(3).originRecord);
    const url = bg?.[0] ? (bg[0].url ?? bg[0].src ?? null) : null;
    if (!url) return;
    loadKeyedImage(rt, url).then((/** @type {any} */ img) => {
      if (rt.signal.aborted || rt.exited) return;
      rt.art12.bg = img;
    }).catch(() => { /* expected: background is best-effort */ });
  } catch { /* expected: background is best-effort */ }
}

/**
 * @param {any} rt
 * @returns {any}
 */
export function loadArrowArt(rt) {
  if (!rt.assets || typeof rt.assets.groupChildren !== 'function') return;
  // Popup continue arrow: p/RMGC child 4 (EventMgr_drawDnArrow).
  try {
    const kids = rt.assets.groupChildren('p/RMGC');
    const child4 = kids?.[4] ?? null;
    const entry = child4 ? (child4.url ?? child4.src ?? null) : null;
    if (entry) {
      rt.art12.arrowState = 'loading';
      rt.arrowArtReady = loadPackedImage(rt, child4).then((/** @type {any} */ img) => {
        if (rt.signal.aborted || rt.exited) return;
        rt.art12.arrow = img;
        rt.art12.arrowState = 'ready';
      }).catch(() => {
        rt.art12.arrowState = 'failed';
        reportPopupFailure(rt, '원본 팝업 화살표를 불러오지 못했습니다.');
      });
    }
  } catch { rt.art12.arrowState = 'failed'; }
  // Slate cancel art: c/RPT1 child 9 (GMenuFrame_drawCancel 0x55720).
  try {
    const kids = rt.assets.groupChildren('c/RPT1');
    const child9 = kids?.[9] ?? null;
    const entry = child9 ? (child9.url ?? child9.src ?? null) : null;
    if (!entry) return;
    rt.slateCancelReady = loadPackedImage(rt, child9).then((/** @type {any} */ img) => {
      if (rt.signal.aborted || rt.exited) return;
      rt.art12.cancel = img;
    }).catch(() => { /* expected: cancel art is best-effort */ });
  } catch { /* expected: cancel art is best-effort */ }
}

/**
 * @param {any} rt
 * @param {any} loaded
 * @returns {any}
 */
export function isFirstPaintReady(rt, loaded) {
  let familyReady = readFamilyArt(rt);
  // Slate additionally needs its background before the first full frame.
  if (rt.session.id === 3) familyReady = rt.slate.loaded && rt.slate.bg;
  if (!familyReady || !rt.art12.arrow || (rt.session.id === 3 && !rt.art12.cancel)
    || !rt.hudUi?.[HUD_CHILD_DECO] || !rt.hudUi?.[HUD_CHILD_RULE]
    || (rt.assets?.timerStripReady && !loaded[4])) return false;
  return true;
}

// MiniGame_LoadRes 0x56434..0x56440 / 0x56270..0x56278: art
// loading and initialization precede BGM, then this callback's Render.
// PlayBgmSound 0x5c6c4 -> MC_mdaPlay 0x62b5c -> clipPlayMusic 0x65ef4 ->
// AudioBridge.playMusic (classes.dex 0x3bbd4: prepare 0x3bc84, start 0x3bc8a)
// runs before the JNI call returns, so the first screen waits for prepare.
/**
 * @param {any} rt
 * @returns {any}
 */
export function publishFirstPaint(rt) {
  if (rt.signal.aborted || rt.exited || rt.ctl.destroyed) return;
  rt.ctl.setReady();
  // Seed the live surface size now that the controller is live; a real
  // GameSurface.onSizeChanged after this point must flush tracked touches.
  rt.layout?.sample();
  cancelOnViewSize(rt);
  rt.ctl.sync(); // Publish the complete picture before inputLive can open.
  if (rt.nativeArtPublished) rt.completeFirstPaint?.('painted');
}

/**
 * @param {any} rt
 * @param {any} loaded
 * @returns {any}
 */
export function settleFirstPaint(rt, loaded) {
  if (rt.signal.aborted || rt.exited || rt.ctl.destroyed) return;
  if (!isFirstPaintReady(rt, loaded)) return;
  const publish = () => publishFirstPaint(rt);
  const prepared = rt.deps.onResourcesReady?.();
  if (prepared && typeof prepared.then === 'function') return prepared.then(publish, publish);
  publish();
  return undefined;
}

/**
 * @param {any} rt
 * @returns {any}
 */
export function bootstrapNativeArt(rt) {
  if (!rt.waitForNativeArt) return;
  if (rt.session.id === 0) buildWall(rt, rt.session.snapshot());
  else if (rt.session.id === 1) ensureSteamStage(rt);
  else if (rt.session.id === 2) ensurePuzzleArt(rt);
  else if (rt.session.id === 3) rt.slateView.loadSlateArt();
  else ensureLockArt(rt);
  // Only ID3's MiniGame_Render branch draws cancel (0x55720 -> 0x3acc0).
  Promise.all([
    rt.familyArtReady, rt.outerArtReady, rt.arrowArtReady,
    rt.session.id === 3 ? rt.slateCancelReady : null, rt.assets?.timerStripReady,
  ]).then((/** @type {any} */ loaded) => settleFirstPaint(rt, loaded))
    .catch(() => { /* expected: failed required art retains loader ownership */ });
}
