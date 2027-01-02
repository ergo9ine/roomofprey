// @ts-check
/** Hit-test draw contexts and logical point resolution for wall/steam points. */
import {
  buildWallDrawList,
  wallHitFromPoint,
} from '../../../domain/minigames/wall.js';
import { steamHitFromPoint } from '../../../domain/minigames/steam.js';
import { buildHitImages } from './image-loaders.js';
import { resolveViewPolicy } from './shared.js';
import { readFrameContext } from './fb-paint.js';

/** Native ID0 render context for the topmost-wall/hammer hit test. */
/**
 * @param {any} rt
 * @param {any} policy
 * @returns {any}
 */
export function wallHitDrawContext(rt, policy) {
  const wall = rt.wall;
  if (!(wall && wall.art && wall.art.wallEntry && wall.art.hammerEntry && wall.visual)) return null;
  try {
    let images = wall.art._hitImages;
    if (images === undefined) {
      images = buildHitImages(wall.art.wallImgs);
      wall.art._hitImages = images;
    }
    // Approved ROP1-B392 (S13-V01): APK MiniGame_Render 0x551b8..0x55228 draws the hammer LAST; port tests its painted opaque pixel first and strikes its own painted cell (MiniGame check 0x532a4..0x5334c grid, advance 0x55230..0x5527c).
    let hammerImages = wall.art._hitHammerImages;
    if (hammerImages === undefined) {
      hammerImages = buildHitImages(wall.art.hamImgs);
      wall.art._hitHammerImages = hammerImages;
    }
    const wallImages = Array.isArray(images) ? images : null;
    const painted = wall.lastDraw;
    const hamImages = painted && Array.isArray(hammerImages) ? hammerImages : null;
    if (painted) {
      if (wallImages === null && hamImages === null) return null;
      return { drawList: painted, wallImages, hammerImages: hamImages };
    }
    if (wallImages === null) return null;
    const snap = rt.session.snapshot();
    const drawList = buildWallDrawList({
      counters: snap.counters,
      selected: snap.selected,
      visual: wall.visual,
      wallEntry: wall.art.wallEntry,
      hammerEntry: wall.art.hammerEntry,
      policy,
    });
    return { drawList, wallImages, hammerImages: null };
  } catch { return null; }
}

/** Approved ROP1-B290 (S13-01): APK MiniGame_checkTouchPoint 0x532a4..0x53350 maps Break[1] on a 60x48 grid while MiniGame_Render 0x55140..0x551a4 draws overlapping walls in ORDER_DRAW [1,0,2,3,5,4]; port strikes the topmost drawn opaque wall if any, else the grid. */
/**
 * @param {any} rt
 * @param {any} x
 * @param {any} y
 * @returns {any}
 */
export function viewWallHitFromPoint(rt, x, y) {
  const policy = resolveViewPolicy(rt.deps);
  if (!policy.isEnabled('ROP1-B290') && !policy.isEnabled('ROP1-B392')) {
    return wallHitFromPoint(x, y, null, policy);
  }
  const ctx = wallHitDrawContext(rt, policy);
  if (!ctx) return wallHitFromPoint(x, y, null, policy);
  return wallHitFromPoint(x, y, {
    drawList: ctx.drawList,
    images: ctx.wallImages,
    hammerImages: ctx.hammerImages,
  }, policy);
}

/** Approved ROP1-B314 (S13-01): APK MiniGame_checkTouchPoint 0x53354..0x533e8 maps Dry[0] on a 60x48 grid while MiniGame_Render 0x553e4..0x5556c draws steam patches ascending 0..5 plus the dryer last; port strikes the topmost drawn opaque steam/dryer cell if any, else the grid. */
/**
 * @param {any} rt
 * @param {any} x
 * @param {any} y
 * @returns {any}
 */
export function viewSteamHitFromPoint(rt, x, y) {
  const policy = resolveViewPolicy(rt.deps);
  const steam = rt.steam;
  if (!policy.isEnabled('ROP1-B314')) return steamHitFromPoint(x, y, null, policy);
  if (!(steam && steam.art && steam.art.steamPixels && steam.lastDraw)) {
    return steamHitFromPoint(x, y, null, policy);
  }
  try {
    return steamHitFromPoint(x, y, {
      drawList: steam.lastDraw,
      steamPixels: steam.art.steamPixels,
    }, policy);
  } catch { return steamHitFromPoint(x, y, null, policy); }
}

/**
 * @param {any} rt
 * @returns {any}
 */
export function publishNativeArtFrame(rt) {
  if (rt.waitForNativeArt && rt.ctl.ready && readFrameContext(rt) && !rt.signal.aborted && !rt.ctl.destroyed) {
    rt.nativeArtPublished = true;
    // Reveal the completed canvas and controls together, after painting.
    rt.shadow.setAttribute('aria-busy', 'false');
  }
}
