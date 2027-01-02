// @ts-check
/** Map geometry, placed-sprite and cursor ops. */
import { VIEWPORT, worldToScreen } from '../viewport.js';
import { firePatch } from './shared.js';
import { anchoredImageOps, opBlit, spritePartOps, withClip } from './ops.js';

/**
 * @param {any} geometry
 * @returns {any}
 */
export function showRectFor(geometry) {
  const displayedW = geometry?.displayedW ?? VIEWPORT.w;
  const displayedH = geometry?.displayedH ?? VIEWPORT.h;
  const showX = geometry?.mapW >= VIEWPORT.w
    ? VIEWPORT.x
    : VIEWPORT.x + ((VIEWPORT.w - displayedW) >> 1);
  const showY = geometry?.mapH >= VIEWPORT.h
    ? VIEWPORT.y
    : VIEWPORT.y + ((VIEWPORT.h - displayedH) >> 1);
  return { x: showX, y: showY, w: displayedW, h: displayedH };
}

/**
 * @param {any} geometry
 * @param {any} nativeShake
 * @returns {any}
 */
export function maskGeometryFor(geometry, nativeShake) {
  if (!nativeShake) return geometry;
  return {
    ...geometry,
    originX: geometry.originX - (Number.isInteger(nativeShake.dx) ? nativeShake.dx : 0),
    originY: geometry.originY - (Number.isInteger(nativeShake.dy) ? nativeShake.dy : 0),
  };
}

/** True when a native-shake payload denotes a live shake effect. An explicit
 *  active marker wins, so zero-displacement shake ticks count; a legacy
 *  payload with real offsets is active; zero offsets without a marker are
 *  inert metadata (rest), never a shake. */
/**
 * @param {any} nativeShake
 * @param {any} active
 * @returns {any}
 */
export function shakeIsActive(nativeShake, active) {
  if (!nativeShake) return false;
  if (active === true || nativeShake.active === true) return true;
  const dx = Number.isInteger(nativeShake.dx) ? nativeShake.dx : 0;
  const dy = Number.isInteger(nativeShake.dy) ? nativeShake.dy : 0;
  return dx !== 0 || dy !== 0;
}

/** True when any placed sprite part paints outside the room show rect. */
/**
 * @param {any} geometry
 * @param {any} spriteImages
 * @param {any} sprites
 * @param {any} show
 * @returns {any}
 */
export function placedSpriteOverhang(geometry, spriteImages, sprites, show) {
  const right = show.x + show.w;
  const bottom = show.y + show.h;
  for (let index = 0; index < sprites.length; index += 1) {
    const sprite = sprites[index];
    const images = spriteImages[index] ?? [];
    const at = worldToScreen(sprite.x, sprite.y, geometry);
    for (const part of sprite.parts ?? []) {
      const image = images[part.image];
      if (!image || !Number.isFinite(image.width) || !Number.isFinite(image.height)) continue;
      const x = Math.round(at.x + part.x);
      const y = Math.round(at.y + part.y);
      if (x < show.x || y < show.y || x + image.width > right || y + image.height > bottom) return true;
    }
  }
  return false;
}

/**
 * @param {any} nativeShake
 * @param {any} nativeShakeActive
 * @param {any} geometry
 * @param {any} spriteImages
 * @param {any} sprites
 * @param {any} show
 * @returns {any}
 */
export function placedSpriteOverhangFor(nativeShake, nativeShakeActive, geometry, spriteImages, sprites, show) {
  if (!shakeIsActive(nativeShake, nativeShakeActive)) return false;
  return placedSpriteOverhang(geometry, spriteImages, sprites, show);
}

/** Placed-sprite clip decision for one paintMap frame.
 *
 * Native drawMap paints placed sprites with the LCD clip only, so overhang
 * stays visible. Approved Pack 1 layers clip per context:
 * - ROP1-B286: clip while a coverIn/coverOut wipe runs
 * - ROP1-B347: clip while the native shake effect is active (explicit marker, or legacy nonzero offsets)
 * - ROP1-B380: clip at rest (including inert zero-offset shake metadata) and during the remaining effects
 * Each ID is honoured only while the effective policy enables it; with every
 * ID disabled the native (unclipped) overhang is drawn. ROP1-B347 reports
 * only frames whose overhang actually changes pixels under the clip.
 * @param {any} ctx
 * @param {any} spriteCount
 * @param {any} overhang
 * @returns {any}
 */
export function resolvePlacedSpriteClip(ctx, spriteCount, overhang) {
  const { policy, options } = ctx;
  const effect = options.mapEffect;
  const wiping = effect?.kind === 'coverIn' || effect?.kind === 'coverOut';
  if (wiping) {
    const enabled = policy.isEnabled('ROP1-B286');
    if (enabled && spriteCount > 0) {
      firePatch(policy, 'ROP1-B286', 'renderer.paintMap.placedSpriteClip', {
        kind: effect.kind,
        sprites: spriteCount,
      });
    }
    return enabled;
  }
  if (shakeIsActive(options.nativeShake, options.nativeShakeActive === true)) {
    const enabled = policy.isEnabled('ROP1-B347');
    // Approved ROP1-B347 telemetry only when the clip actually alters pixels
    // this frame: a shake that leaves every placed sprite inside the show
    // rect must not report the clip as fired.
    if (enabled && spriteCount > 0 && overhang) {
      firePatch(policy, 'ROP1-B347', 'renderer.paintMap.placedSpriteClip', {
        dx: Number.isInteger(options.nativeShake.dx) ? options.nativeShake.dx : 0,
        dy: Number.isInteger(options.nativeShake.dy) ? options.nativeShake.dy : 0,
        sprites: spriteCount,
      });
    }
    return enabled;
  }
  return policy.isEnabled('ROP1-B380');
}

/**
 * @param {any} geometry
 * @param {any} background
 * @param {any} show
 * @param {any} options
 * @returns {any}
 */
export function backgroundOps(geometry, background, show, options) {
  if (!background) return [];
  const topLeft = worldToScreen(0, 0, geometry);
  const blit = opBlit(background, Math.round(topLeft.x), Math.round(topLeft.y), {
    flipH: options.flipH === true,
    flipV: options.flipV === true,
  });
  return withClip(show, [blit]);
}

/**
 * @param {any} ctx
 * @param {any} spriteImages
 * @param {any} sprites
 * @returns {any}
 */
export function placedSpriteOps(ctx, spriteImages, sprites) {
  const overhang = placedSpriteOverhangFor(
    ctx.options.nativeShake,
    ctx.options.nativeShakeActive === true,
    ctx.geometry,
    spriteImages,
    sprites,
    ctx.show,
  );
  const clip = resolvePlacedSpriteClip(ctx, sprites.length, overhang);
  /** @type {any[]} */
  const ops = [];
  sprites.forEach((/** @type {any} */ sprite, /** @type {any} */ index) => {
    const at = worldToScreen(sprite.x, sprite.y, ctx.geometry);
    const partOps = spritePartOps(spriteImages[index] ?? [], sprite.parts ?? [], at.x, at.y);
    // Native ordinary MI sprite parts may overhang a small room into
    // its black margin. Keep the clip for all other owners/packs.
    // Approved ROP1-B286 (S04-02): the APK draws placed sprites unclipped (drawMap 0x4f9e4..0x4fa0c) while the cover body (0x4fe00..0x50258) stays inside the show rect, so overhanging pixels stay lit beside the black cover; pack 1 clips placed sprites to the room rect while a coverIn/coverOut wipe runs so the wipe covers the whole room, normal play/shake/blind/flash keep the overhang.
    // Approved ROP1-B347 (S04-V03): the APK clips the shaken background to the show rect (drawMap 0x4f7b4..0x4f870) but draws shake-shifted sprites unclipped (0x4f9e4..0x4fa0c), so flush sprites protrude into the margins; the port clips placed sprites while shake is active, keeping the rest overhang native.
    // S04-V02: Approved ROP1-B99's symmetric shakeX (dx +1..+5) pushes M20 sp2 past the right edge; the same shake-active clip keeps the pillarbox black.
    // Approved ROP1-B380 (S03-01): APK paints placed sprites with only the LCD clip so 8 sprites overhang into the margin; pack 1 clips them to the room picture at rest too. Delta is exactly the 11 rest rows [91,91,24,24,32,45,124,124,15,15,45] at show (17,97,206,206) for maps 17/3, 20/1, 20/4, 20/6, 21/1, 114/1, 115/0 (see tests/rop-audit-fast-rop1-room-visibility.test.js B380_ROWS).
    if (clip && partOps.length > 0) ops.push(...withClip(ctx.show, partOps));
    else ops.push(...partOps);
  });
  return ops;
}

/**
 * @param {any} geometry
 * @param {any} cursor
 * @returns {any}
 */
export function cursorOps(geometry, cursor) {
  if (!cursor || typeof cursor !== 'object') return [];
  if (!Number.isFinite(cursor.x) || !Number.isFinite(cursor.y)) return [];
  if (cursor.kind === 'sprite') {
    if (!Array.isArray(cursor.images) || !Array.isArray(cursor.parts) || cursor.parts.length === 0) return [];
    const at = worldToScreen(cursor.x, cursor.y, geometry);
    return spritePartOps(cursor.images, cursor.parts, at.x, at.y);
  }
  if (cursor.kind === 'icon') {
    if (!cursor.image) return [];
    const at = worldToScreen(cursor.x, cursor.y, geometry);
    return anchoredImageOps(cursor.image, at.x, at.y, cursor.anchor ?? 8);
  }
  return [];
}
