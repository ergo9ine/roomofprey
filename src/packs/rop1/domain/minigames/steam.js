// @ts-check
/**
 * Bounded native ID1 steam visual model (pure, browser-safe, no DOM).
 *
 * Native contract (see .analysis/claude/ref-opencode/
 * minigame1-native-visual-review.md + minigame1-native-visual-disassembly.txt):
 * - MiniGame_Render ID1 path 0x5535c..0x55570 draws i/_IMG_M_1_06 child1
 *   (120x146 mirror) at base (60,127) anchor 9 (0x5537c..0x5539c).
 * - Per region i=0..5 the sequence is MiniGame_Dry_getBackMotion(heat)-1
 *   (0x553e4..0x55434), stored at Dry+0x9e+i; stage<0 draws nothing.
 * - Stage 0..2 draws s/_SPR_M_1_0i sequence=stage direction 1 through
 *   SS_DrawSpriteAlpha at (baseX+1+DRY_FIXED_X[i%2],
 *   baseY-16+DRY_FIXED_Y[i/2]) with DRY_ALPHA[stage] 40/110/180
 *   (0x55438..0x55480; tables VA 0x6e64c/0x6e650/0x6e648).
 * - Tool s/_SPR_M_1_06 seq0 idle / seq1 held (5 frames, advanced every
 *   4th render) at (baseX+FIXED_X[sel%2], baseY+FIXED_Y[sel/2]) via
 *   SS_DrawSpriteColl (0x554c8..0x5556c).
 * - Touch: MiniGame_checkTouchPoint 0x53354..0x533e8 maps a touch inside
 *   the 120x146 picture to region (y-127)/48*2+(x-60)/60 (60x48 cells).
 *
 * Rules (heat, stages, win) stay in session.js and are never duplicated
 * here beyond the dryStage-derived sequence mapping for draw lists.
 */

import { dryStage } from './constants.js';
import { directionParts } from '../../../../resources/sprites.js';
import { getActivePatchPolicy } from '../../../../platform/contracts/patch-policy.js';

/** Logical framebuffer (native 240x400, shared with wall.js). */
export const STEAM_LOGICAL_W = 240;
export const STEAM_LOGICAL_H = 400;

/** Mirror picture geometry (native centered 120x146 at (60,127)). */
export const STEAM_BASE_X = 60;
export const STEAM_BASE_Y = 127;
export const STEAM_BASE_W = 120;
export const STEAM_BASE_H = 146;

/** Native cursor tables reused for steam (DRY_FIXED_X/Y VA 0x6e64c/0x6e650). */
export const STEAM_FIXED_X = Object.freeze([28, 92]);
export const STEAM_FIXED_Y = Object.freeze([35, 80, 126]);

/** Native steam alpha table (DRY_ALPHA VA 0x6e648); stage 0..2 draws 40/110/180. */
export const STEAM_ALPHA = Object.freeze([40, 110, 180]);

// Shared native image primitive; retain the existing steam API.
export { paintNativeAlphaImage as paintSteamImageAlpha } from '../../../../platform/classic/native-alpha.js';

/** Native 60x48 hold-cell geometry over the picture (touch map 0x53354..0x533e8). */
export const STEAM_CELL_W = 60;
export const STEAM_CELL_H = 48;

/** Tool sprite record + mirror/tool child indices. */
export const STEAM_MIRROR_RECORD = 'i/_IMG_M_1_06';
export const STEAM_MIRROR_CHILD = 1;
export const STEAM_TOOL_CHILD = 0;
export const STEAM_TOOL_RECORD = 's/_SPR_M_1_06';
export const STEAM_TOOL_FRAMES = Object.freeze([1, 5]);

/** Steam sprite record prefix per region (s/_SPR_M_1_00 .. _05). @param {number} region */
export function steamSpriteName(region) {
  if (!Number.isInteger(region) || region < 0 || region > 5) {
    throw new RangeError(`steam visual: region must be 0..5, got ${region}`);
  }
  return `s/_SPR_M_1_0${region}`;
}

/** Steam sprite origin for a region (baseX+1+FIXED_X, baseY-16+FIXED_Y). @param {number} region */
export function steamSpriteOrigin(region) {
  if (!Number.isInteger(region) || region < 0 || region > 5) {
    throw new RangeError(`steam visual: region must be 0..5, got ${region}`);
  }
  return {
    x: STEAM_BASE_X + 1 + STEAM_FIXED_X[region % 2],
    y: STEAM_BASE_Y - 16 + STEAM_FIXED_Y[(region / 2) | 0],
  };
}

/** Tool origin for the current selection (baseX+FIXED_X, baseY+FIXED_Y). @param {number} selected */
export function steamToolOrigin(selected) {
  if (!Number.isInteger(selected) || selected < 0 || selected > 5) {
    throw new RangeError(`steam visual: selected must be 0..5, got ${selected}`);
  }
  return {
    x: STEAM_BASE_X + STEAM_FIXED_X[selected % 2],
    y: STEAM_BASE_Y + STEAM_FIXED_Y[(selected / 2) | 0],
  };
}

/** Logical bounding rect of one native 60x48 hold cell. @param {number} region */
export function steamCellRect(region) {
  if (!Number.isInteger(region) || region < 0 || region > 5) {
    throw new RangeError(`steam visual: region must be 0..5, got ${region}`);
  }
  const col = region % 2;
  const row = (region / 2) | 0;
  return {
    x: STEAM_BASE_X + col * STEAM_CELL_W,
    y: STEAM_BASE_Y + row * STEAM_CELL_H,
    w: STEAM_CELL_W,
    h: STEAM_CELL_H,
  };
}

/**
 * Topmost drawn Dry cell at (x,y) using the current draw list and decoded
 * steam/tool image alphas. Native draw order (0x553e4..0x5556c): mirror,
 * six steams ascending 0..5, then the tool at the selected cell. The tool
 * wins over every steam and the highest-index steam wins over lower ones,
 * mirroring wallTopmostWallAt. steamPixels[region][part.image] is
 * {w,h,data} RGBA whose F81F key was already made transparent (alpha 0) at
 * load time; a pixel counts as drawn when its alpha is > 0, exactly the
 * set paintSteamImageAlpha draws. Returns the owning cell 0..5 or null.
 */
/**
 * @param {number} x
 * @param {number} y
 * @param {any} drawList
 * @param {any} steamPixels
 */
export function steamTopmostDrawnAt(x, y, drawList, steamPixels) {
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  if (!drawList || !Array.isArray(drawList.steams) || !Array.isArray(steamPixels)) {
    return null;
  }
  const tx = Math.trunc(x);
  const ty = Math.trunc(y);
  // Approved ROP1-B314 (S13-01): the tool is drawn last, so its cell wins
  // over every steam patch. Its cell is the one whose cursor origin the
  // tool origin matches; an unmatched origin is skipped, never guessed.
  const toolCell = steamToolCellAt(drawList.tool, tx, ty, steamPixels);
  if (toolCell !== null) return toolCell;
  for (let i = drawList.steams.length - 1; i >= 0; i -= 1) {
    const region = steamEntryRegionAt(drawList.steams[i], tx, ty, steamPixels);
    if (region !== null) return region;
  }
  return null;
}

/** @param {any} bag */
function steamImageAlphaAt(bag) {
  const { img, dx, dy } = bag;
  if (!img || !Number.isInteger(img.w) || !Number.isInteger(img.h)) return false;
  if (img.w <= 0 || img.h <= 0 || !img.data || img.data.length < img.w * img.h * 4) return false;
  if (dx < 0 || dx >= img.w || dy < 0 || dy >= img.h) return false;
  return img.data[(dy * img.w + dx) * 4 + 3] > 0;
}

/** @param {any} bag */
function steamPartsDrawnAt(bag) {
  const { parts, originX, originY, images, tx, ty } = bag;
  if (!Array.isArray(parts) || !Array.isArray(images)) return false;
  for (const part of parts) {
    const img = images[part.image];
    const dx = tx - (originX + part.x);
    const dy = ty - (originY + part.y);
    if (steamImageAlphaAt({ img, dx, dy })) return true;
  }
  return false;
}

/**
 * @param {any} tool
 * @param {number} tx
 * @param {number} ty
 * @param {any} steamPixels
 * @returns {number | null}
 */
function steamToolCellAt(tool, tx, ty, steamPixels) {
  if (!tool || !Array.isArray(tool.parts) || tool.parts.length === 0) return null;
  const toolImages = steamPixels[6];
  if (!Array.isArray(toolImages)) return null;
  if (!steamPartsDrawnAt({
    parts: tool.parts, originX: tool.x, originY: tool.y, images: toolImages, tx, ty,
  })) return null;
  for (let i = 0; i < 6; i += 1) {
    const origin = steamToolOrigin(i);
    if (origin.x === tool.x && origin.y === tool.y) return i;
  }
  return null;
}

/**
 * @param {any} s
 * @param {number} tx
 * @param {number} ty
 * @param {any} steamPixels
 * @returns {number | null}
 */
function steamEntryRegionAt(s, tx, ty, steamPixels) {
  if (!s || !Number.isInteger(s.region) || s.region < 0 || s.region > 5) return null;
  if (!Array.isArray(s.parts) || s.parts.length === 0) return null;
  // Approved ROP1-B314 (S13-01): stage<0 draws nothing; s.parts is
  // already empty then, so nothing matches. Higher regions draw later.
  if (steamPartsDrawnAt({
    parts: s.parts, originX: s.x, originY: s.y, images: steamPixels[s.region], tx, ty,
  })) return s.region;
  return null;
}

/** Native inclusive (ROP1-B131 off) or drawn-strict picture gate. @param {number} x @param {number} y @param {boolean} inclusive */
function steamInPicture(x, y, inclusive) {
  if (inclusive) {
    return x >= STEAM_BASE_X && x <= STEAM_BASE_X + STEAM_BASE_W
      && y >= STEAM_BASE_Y && y <= STEAM_BASE_Y + STEAM_BASE_H;
  }
  return x >= STEAM_BASE_X && x < STEAM_BASE_X + STEAM_BASE_W
    && y >= STEAM_BASE_Y && y < STEAM_BASE_Y + STEAM_BASE_H;
}

/** @param {any} policy @returns {any} */
function steamHitFlags(policy) {
  return {
    b03: policy.isEnabled('ROP1-B03'),
    b131: policy.isEnabled('ROP1-B131'),
    b314: policy.isEnabled('ROP1-B314'),
    b329: policy.isEnabled('ROP1-B329'),
  };
}

/** @param {number} x @param {number} y @param {any} flags */
function steamGridHit(x, y, flags) {
  // Approved ROP1-B131 (S14-02, round 14): the APK accepts the extra right column and bottom row (MiniGame_checkTouchRegion 0x52cbc..0x52cf4, x<=origin+w and y<=origin+h on the 120x146 ID1 picture); the port rejects x>=180 and y>=273 so the gate matches the drawn art. B03 still clamps y=271..272.
  if (!steamInPicture(x, y, !flags.b131)) {
    return null;
  }
  const colRaw = ((x - STEAM_BASE_X) / STEAM_CELL_W) | 0;
  // Approved ROP1-B03: the APK accepts y=271..273 as out-of-bounds cells 6/7; the port clamps to the last row cells 4/5.
  const rowRaw = ((y - STEAM_BASE_Y) / STEAM_CELL_H) | 0;
  const col = flags.b131 ? Math.min(1, colRaw) : colRaw;
  const row = flags.b03 ? Math.min(2, rowRaw) : rowRaw;
  return row * 2 + col;
}

/** @param {number} x @param {number} y @param {any} drawCtx @param {any} flags */
function steamDrawnHit(x, y, drawCtx, flags) {
  if (!drawCtx?.drawList || !flags.b314) return null;
  // Approved ROP1-B314 (S13-01): APK MiniGame_checkTouchPoint 0x53354..0x533e8 maps Dry[0] on a fixed 60x48 grid while MiniGame_Render 0x553e4..0x5556c draws overlapping steam patches (0..5 ascending) plus the tool last; port strikes the topmost drawn opaque steam/tool cell on an opaque pixel, otherwise grid with B03/B131.
  // Approved ROP1-B329 (S13-01): APK draws cell 1 stage-2 patch i/_IMG_M_1_01[2] from (127,126), so its top row (x 132..173, y 126) lies above the 120x146 picture that MiniGame_checkTouchRegion 0x52cb4..0x52d98 accepts (y >= 127); port tests the topmost drawn patch before the picture gate, so a tap on any painted patch pixel also outside the picture selects that patch's cell.
  if (!flags.b329 && !steamInPicture(x, y, !flags.b131)) return null;
  try {
    const topmost = steamTopmostDrawnAt(x, y, drawCtx.drawList, drawCtx.steamPixels ?? drawCtx.images);
    if (topmost !== null && Number.isInteger(topmost) && topmost >= 0 && topmost <= 5) return topmost;
  } catch { /* expected: incomplete draw state falls through to the grid */ }
  return null;
}

/** @param {number} x @param {number} y @param {any} drawCtx @param {any} flags */
function steamHitResult(x, y, drawCtx, flags) {
  const drawn = steamDrawnHit(x, y, drawCtx, flags);
  return drawn !== null ? drawn : steamGridHit(x, y, flags);
}

const STEAM_HIT_SITES = Object.freeze([
  Object.freeze(['ROP1-B03', 'b03', 'minigames.steam.hitGridRow']),
  Object.freeze(['ROP1-B131', 'b131', 'minigames.steam.hitGridBounds']),
  Object.freeze(['ROP1-B314', 'b314', 'minigames.steam.hitTopmostCell']),
  Object.freeze(['ROP1-B329', 'b329', 'minigames.steam.hitOutsidePicture']),
]);

/**
 * Map one logical-screen point to a steam region. With no draw context
 * this is the native 60x48 grid (0x53354..0x533e8): inside the 120x146
 * picture, index = ((y-127)/48)*2+((x-60)/60). Returns null outside the
 * picture. With a draw context the topmost drawn steam/tool cell wins
 * first, otherwise the grid. Optional PatchPolicy replays the native
 * geometry for disabled approved IDs.
 */
/**
 * @param {number} x
 * @param {number} y
 * @param {any} [drawCtx]
 * @param {any} [policy]
 */
export function steamHitFromPoint(x, y, drawCtx = null, policy = null) {
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  const effectivePolicy = /** @type {any} */ (policy ?? drawCtx?.patchPolicy ?? getActivePatchPolicy());
  const flags = steamHitFlags(effectivePolicy);
  const hit = steamHitResult(x, y, drawCtx, flags);
  for (const [id, flag, site] of STEAM_HIT_SITES) {
    if (!flags[flag]) continue;
    const nativeHit = steamHitResult(x, y, drawCtx, { ...flags, [flag]: false });
    if (nativeHit !== hit) effectivePolicy.patchFired({ id, site, detail: { x, y, hit } });
  }
  return hit;
}

/** Per-session tracker for the steam minigame / cursor motion counter (`_iPlayMotCnt` 0x870b4). */
export class SteamMotionTracker {
  #count = 0;

  /** @returns {number} */
  get() {
    return this.#count;
  }

  /** @param {number} count */
  set(count) {
    this.#count = Number.isInteger(count) && count >= 0 ? count : 0;
  }
}

const DEFAULT_STEAM_TRACKER = new SteamMotionTracker();

/** Current shared cursor / minigame motion counter (_iPlayMotCnt 0x870b4). @param {SteamMotionTracker} [tracker] */
export function getCursorDryMotCount(tracker = DEFAULT_STEAM_TRACKER) {
  return tracker.get();
}

/** Set or reset shared cursor / minigame motion counter. @param {number} count @param {SteamMotionTracker} [tracker] */
export function setCursorDryMotCount(count, tracker = DEFAULT_STEAM_TRACKER) {
  tracker.set(count);
}

/** Fresh per-session steam visual state (tool frame + render counter). @param {any} [optionsOrCount] @param {SteamMotionTracker} [tracker] */
export function createSteamVisual(optionsOrCount, tracker = DEFAULT_STEAM_TRACKER) {
  let renderCount = tracker.get();
  let toolFrame = 0;
  if (typeof optionsOrCount === 'number') {
    renderCount = Number.isInteger(optionsOrCount) && optionsOrCount >= 0 ? optionsOrCount : 0;
  } else if (optionsOrCount && typeof optionsOrCount === 'object') {
    if (Number.isInteger(optionsOrCount.renderCount) && optionsOrCount.renderCount >= 0) {
      renderCount = optionsOrCount.renderCount;
    }
    if (Number.isInteger(optionsOrCount.toolFrame) && optionsOrCount.toolFrame >= 0) {
      toolFrame = optionsOrCount.toolFrame;
    }
  }
  return { toolFrame, renderCount };
}

/** Native frame normalization: negative or out-of-range stored draws frame 0. @param {number} stored @param {number} frameCount */
export function steamNormalizeFrame(stored, frameCount) {
  if (!Number.isInteger(frameCount) || frameCount <= 0) return null;
  if (!Number.isInteger(stored) || stored < 0 || stored >= frameCount) return 0;
  return stored;
}

/**
 * Advance the tool frame AFTER one actual successful paint (native
 * 0x5553c..0x5556c): SS_DrawSpriteColl returns the normalized frame
 * and MiniGame_Render ALWAYS stores it (str r0, [r7, #0x15c] at 0x55544)
 * before the counter increment. Only every 4th paint then increments
 * the stored frame by 1 (0x55560..0x5556c). Immutable.
 */
/** @param {any} visual @param {number} drawnFrame @param {SteamMotionTracker} [tracker] */
export function steamVisualAdvanceAfterPaint(visual, drawnFrame, tracker = DEFAULT_STEAM_TRACKER) {
  if (!visual || typeof visual !== 'object') throw new TypeError('steam visual: visual state required');
  if (!Number.isInteger(drawnFrame) || drawnFrame < 0) {
    throw new TypeError('steam visual: drawnFrame must be a non-negative integer');
  }
  // Native 0x55544: always write back the normalized frame returned by SS_DrawSpriteColl
  let toolFrame = drawnFrame;
  const renderCount = (Number.isInteger(visual.renderCount) ? visual.renderCount : 0) + 1;
  tracker.set(renderCount);
  // Native 0x55554..0x5556c: only every 4th paint increments the stored frame
  if (renderCount % 4 === 0) toolFrame += 1;
  return { toolFrame, renderCount };
}

/** @param {any} bag */
function validateSteamDrawListArgs(bag) {
  const { heat, selected, visual, steamEntries, toolEntry } = bag;
  if (!Array.isArray(heat) || heat.length !== 6
    || !heat.every((h) => typeof h === 'number' && Number.isFinite(h) && h >= 0)) {
    throw new TypeError('steam visual: heat must be 6x finite ms >= 0');
  }
  if (!Number.isInteger(selected) || selected < 0 || selected > 5) {
    throw new RangeError(`steam visual: selected must be 0..5, got ${selected}`);
  }
  if (!visual || typeof visual !== 'object') throw new TypeError('steam visual: visual state required');
  if (!Array.isArray(steamEntries) || steamEntries.length !== 6 || steamEntries.some((e) => !e)) {
    throw new TypeError('steam visual: 6 steam sprite entries required');
  }
  if (!toolEntry) throw new TypeError('steam visual: tool sprite entry required');
}

/** @param {any[]} heat @param {any[]} steamEntries */
function buildSteamEntries(heat, steamEntries) {
  const steams = [];
  for (let i = 0; i < 6; i += 1) {
    const stage = dryStage(heat[i]);
    if (stage < 0) {
      steams.push({ region: i, stage, asset: steamSpriteName(i), seq: null, parts: [], x: 0, y: 0, alpha: 0 });
      continue;
    }
    const origin = steamSpriteOrigin(i);
    steams.push({
      region: i,
      stage,
      asset: steamSpriteName(i),
      seq: stage,
      parts: directionParts(steamEntries[i], stage, 0, 1),
      x: origin.x,
      y: origin.y,
      alpha: STEAM_ALPHA[stage],
    });
  }
  return steams;
}

/**
 * Ordered pure draw list for one ID1 frame (native 0x5535c..0x55570):
 * mirror child1, six steam entries in ascending region order
 * (sequence = dryStage(heat)-mapped motion-1; stage<0 draws nothing),
 * then the tool at the current selection cursor origin (seq0 idle when
 * not held, seq1 held). `steamEntries` are s/_SPR_M_1_00..05 sprite
 * definitions, `toolEntry` is s/_SPR_M_1_06. Part arrays are borrowed
 * read-only (never copied, never mutated).
 */
/** @param {any} args */
export function buildSteamDrawList({ heat, selected, holding, visual, steamEntries, toolEntry }) {
  validateSteamDrawListArgs({ heat, selected, visual, steamEntries, toolEntry });
  const held = holding === true || (holding !== null && holding !== undefined && holding !== false);
  const steams = buildSteamEntries(heat, steamEntries);
  const toolSeq = held ? 1 : 0;
  const frameCount = STEAM_TOOL_FRAMES[toolSeq] ?? 0;
  const frame = steamNormalizeFrame(visual.toolFrame, frameCount) ?? 0;
  const toolOrigin = steamToolOrigin(selected);
  const tool = {
    asset: STEAM_TOOL_RECORD,
    child: STEAM_TOOL_CHILD,
    seq: toolSeq,
    frame,
    parts: directionParts(toolEntry, toolSeq, visual.toolFrame, 1),
    x: toolOrigin.x,
    y: toolOrigin.y,
  };
  return {
    mirror: { asset: STEAM_MIRROR_RECORD, child: STEAM_MIRROR_CHILD, x: STEAM_BASE_X, y: STEAM_BASE_Y },
    steams,
    tool,
  };
}
