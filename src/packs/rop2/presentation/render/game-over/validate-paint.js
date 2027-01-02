// @ts-check
/** game-over validate-paint — split module (see facade for the full native-source header). */
import { drawSpriteCell, resolveDrawnCell, getMaxFrame } from '../sprite.js';
import { paintWidePartOp } from '../effects.js';
import { blitRop2Image, blitRop2SpritePart, hasFbBlit } from '../rop2-draw.js';
import { rop2HfGetWidth } from '../text.js';
import { paintRoP2PopupFrameStyle1 } from '../title.js';
import { alphaFraction } from '../../../../../platform/primitives/alpha-domains.js';
import { dmFillRectRGB, dmFillRectAlphaRGB } from '../prim565.js';
import { applyAnchor } from '../../../../../platform/primitives/anchors.js';
import { ROP2_GAMEOVER_ART, ROP2_GAMEOVER_MOSAIC, ROP2_GAMEOVER_TIMING, require } from './shared.js';
import { maxGameOverFadeAlpha } from './render-plan.js';

/**
 * @typedef {object} GameOverState
 * @property {number} endingId
 * @property {number} active
 * @property {number} state
 * @property {number} counter
 * @property {number} spriteCell
 * @property {number} frame
 * @property {number | null} modalFrame
 * @property {number | null} saveStep
 * @property {boolean} saveFailed
 * @property {boolean} keyAccepted
 * @property {boolean} freed
 *
 * @typedef {object} GameOverTexts
 * @property {string} saving
 * @property {string} saved
 * @property {string} [failed]
 *
 * @typedef {object} GameOverRenderOptions
 * @property {GameOverTexts | null} [texts]
 * @property {Record<string, any> | null} [endingTitle]
 * @property {any} [policy]
 *
 * @typedef {object} GameOverPlanAtOptions
 * @property {number} [gameTickMs]
 * @property {number} [tickPhase]
 * @property {number | null} [keyElapsedMs]
 * @property {GameOverTexts | null} [texts]
 * @property {Record<string, any> | null} [endingTitle]
 * @property {any} [policy]
 *
 * @typedef {object} GameOverPlan
 * @property {string} kind
 * @property {string} phase
 * @property {number} endingId
 * @property {number} state
 * @property {number} counter
 * @property {number} frame
 * @property {number} spriteCell
 * @property {number | null} modalFrame
 * @property {number | null} saveStep
 * @property {boolean} saveFailed
 * @property {Array<Record<string, any>>} draws
 * @property {Record<string, any> | null} endingTitle
 *
 * @typedef {object} GameOverDestination
 * @property {string} kind
 * @property {number} [mapToLoad]
 * @property {number} [loadWhat]
 * @property {any} [wipe]
 * @property {boolean} [rewind]
 * @property {string} cite
 */


/* ------------------------------------------------------------------- validate */

/** Fail closed: a malformed art binding THROWS — the painter never silently
 *  draws nothing. `assets` = {
 *    banks: { GOV: [surface 122x162] },
 *    sprites: { GA_OV: parseSpriteRecord(s/SPR_GA_OV) },
 *    spriteImages: { GA_OV: [7 child surfaces] },
 *    font: { font, layout, drawPage } // required iff the plan carries text ops
 *  } */
/**
 * @param {Record<string, any>} assets
 * @param {string[]} missing
 * @returns {void}
 */
function validateGameOverMosaicAsset(assets, missing) {
  const img = assets.banks?.GOV?.[ROP2_GAMEOVER_ART.mosaic.child];
  const want = ROP2_GAMEOVER_ART.mosaic;
  if (!img) missing.push(`raster ${want.name}[${want.child}]`);
  else if (img.width !== want.width || img.height !== want.height) missing.push(`${want.name} size ${img.width}x${img.height} != ${want.width}x${want.height}`);
}


/**
 * @param {GameOverPlan} plan
 * @param {Record<string, any>} assets
 * @param {string[]} missing
 * @returns {void}
 */
function validateGameOverLogoAsset(plan, assets, missing) {
  const rec = assets.sprites?.GA_OV;
  if (!rec) { missing.push(`sprite ${ROP2_GAMEOVER_ART.logo.definition}`); return; }
  if (rec.exactEof !== true) missing.push('s/SPR_GA_OV not parsed to exact EOF');
  if (rec.header?.actionCount !== 2) missing.push(`s/SPR_GA_OV actionCount ${rec.header?.actionCount} != 2`);
  if (getMaxFrame(rec, 0, 0) !== ROP2_GAMEOVER_TIMING.logoMaxFrame) missing.push(`SP_getMaxFrame(0,0) ${getMaxFrame(rec, 0, 0)} != 7`);
  if (getMaxFrame(rec, 1, 0) !== 0) missing.push(`SP_getMaxFrame(1,0) ${getMaxFrame(rec, 1, 0)} != 0`);
  const images = assets.spriteImages?.GA_OV;
  if (!Array.isArray(images) || images.length < 7) { missing.push(`container ${ROP2_GAMEOVER_ART.logo.container} needs 7 glyph children`); return; }
  for (const d of plan.draws) {
    if (d.kind !== 'logo') continue;
    const cell = rec.getCell?.(d.action, d.dir, d.cell);
    if (!cell) { missing.push(`s/SPR_GA_OV cell act${d.action}/${d.cell} missing`); continue; }
    for (const p of cell.parts) {
      if (!p.skip && !images[p.child]) missing.push(`${ROP2_GAMEOVER_ART.logo.container}[${p.child}] missing (cell ${d.action}/${d.cell})`);
    }
  }
}


/**
 * @param {GameOverPlan} plan
 * @param {number} maxFade
 * @param {string[]} missing
 * @returns {void}
 */
function validateGameOverDraws(plan, maxFade, missing) {
  for (const d of plan.draws) {
    if (d.kind === 'popup-msg' && typeof d.text !== 'string') missing.push(`popup text must come from the host bank, got ${String(d.text)}`);
    if (d.kind === 'fade' && !(Number.isInteger(d.alphaPct) && d.alphaPct >= 0 && d.alphaPct <= maxFade)) missing.push(`fade alpha ${d.alphaPct} outside 0..${maxFade}`);
  }
}


/**
 * @param {GameOverPlan} plan
 * @param {Record<string, any>} [assets]
 * @param {{policy?: any} | null} [opts]
 * @returns {boolean}
 */
export function validateRoP2GameOverAssets(plan, assets = {}, opts = null) {
  require(plan && plan.kind === 'rop2-native-gameover' && Array.isArray(plan.draws), 'not a rop2 gameover plan');
  const missing = /** @type {string[]} */ ([]);
  const has = { mosaic: false, logo: false, text: false };
  for (const d of plan.draws) {
    if (d.kind === 'mosaic') has.mosaic = true;
    if (d.kind === 'logo') has.logo = true;
    if (d.kind === 'popup-msg' || d.kind === 'ending-title') has.text = true;
  }
  if (has.mosaic) validateGameOverMosaicAsset(assets, missing);
  if (has.logo) validateGameOverLogoAsset(plan, assets, missing);
  if (has.text && !(assets.font?.font && typeof assets.font.layout === 'function' && typeof assets.font.drawPage === 'function')) {
    missing.push('hf-font {font, layout, drawPage} (never substitute a system font)');
  }
  validateGameOverDraws(plan, maxGameOverFadeAlpha(opts?.policy), missing);
  if (missing.length) throw new Error(`rop2 gameover art unavailable: ${missing.join(', ')}`);
  return true;
}


/* -------------------------------------------------------------------- paint */

/** One IMG_GOV mosaic tile (GameFrame_drawGameOver 0x4387c-0x43a18): anchor
 *  offset + mirror flips ride the shared rop2 blitter (fb fast path, or the
 *  save/translate/scale fallback with identical pixel math).
 * @param {Record<string, any>} ctx
 * @param {Record<string, any>} d
 * @param {Record<string, any>} assets
 * @returns {void}
 */
function paintGameOverMosaic(ctx, d, assets) {
  const img = assets.banks.GOV[ROP2_GAMEOVER_ART.mosaic.child];
  const [ax, ay] = applyAnchor(d.x, d.y, img.width, img.height, d.anchor ?? ROP2_GAMEOVER_MOSAIC.anchor);
  if (hasFbBlit(ctx)) {
    blitRop2Image(ctx, img, ax, ay, { flipH: Boolean(d.mirrorX), flipV: Boolean(d.mirrorY) });
    return;
  }
  ctx.save();
  ctx.translate(ax + (d.mirrorX ? img.width : 0), ay + (d.mirrorY ? img.height : 0));
  ctx.scale(d.mirrorX ? -1 : 1, d.mirrorY ? -1 : 1);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}


/** SPR_GA_OV logo cell parts (state0 0x43bb4 / state1-2 0x43c2c): wide parts
 *  ride the shared 565 rasterizer, mirror/plain parts blit straight — all
 *  through blitRop2SpritePart. Returns the drawn cell + part count.
 * @param {Record<string, any>} ctx
 * @param {Record<string, any>} d
 * @param {Record<string, any>} assets
 * @returns {{drawn: number, parts: number}}
 */
function paintGameOverLogo(ctx, d, assets) {
  const rec = assets.sprites.GA_OV;
  const children = assets.spriteImages.GA_OV;
  const images = [{ children: children.map((/** @type {any} */ c) => ({ width: c.width, height: c.height })) }];
  const drawn = resolveDrawnCell(rec, d.action, d.dir, d.cell).drawnCell;
  const frame = drawSpriteCell(rec, images, { action: d.action, dir: d.dir, cell: drawn, x: d.x, y: d.y, flags: d.flags, firstFrame: false });
  let n = 0;
  for (const part of frame.parts) {
    const surface = children[part.child];
    if (!surface) throw new Error(`rop2 gameover paint: i/IMG_GA_OV child ${part.child} missing`);
    // part.left/top is the NATIVE draw box (room-paint §1.3): the
    // Unknowns #5 note ("p5/p7 size/alpha semantics unresolved") is
    // RESOLVED — p5 = the Y scale and p7 = the alpha BYTE, and the
    // placement rule is 100/100 top-left, centred when scaled/gray,
    // transposed at 90/270. SPR_GA_OV carries 80 wide parts; they now
    // ride the shared 565 rasterizer (DM_DrawEffect @0x3662c), not an
    // anchored box blit.
    if (!Number.isInteger(part.left) || !Number.isInteger(part.top)) {
      throw new Error(`rop2 gameover paint: i/IMG_GA_OV child ${part.child} part box unresolved (no child w/h)`);
    }
    blitRop2SpritePart(ctx, part, surface, { paintWidePartOp, tag: 'gameover' });
    n += 1;
  }
  return { drawn, parts: n };
}


/** Execute a frozen plan on a 240x400 logical 2D context. Validates EVERY op
 *  before touching the context. Mirror convention: flip 0x08 = horizontal,
 *  0x04 = vertical, 0x0c = both (ROP2_GAMEOVER_MOSAIC header comment).
 * @param {Record<string, any>} ctx
 * @param {GameOverPlan} plan
 * @param {Record<string, any>} [assets]
 * @returns {{kind: string, phase: string, endingId: number, frame: number, ops: Array<Record<string, any>>}}
 */
export function paintRoP2GameOverPlan(ctx, plan, assets = {}) {
  validateRoP2GameOverAssets(plan, assets);
  const audit = /** @type {{kind: string, phase: string, endingId: number, frame: number, ops: Array<Record<string, any>>}} */ ({ kind: plan.kind, phase: plan.phase, endingId: plan.endingId, frame: plan.frame, ops: [] });
  ctx.save();
  for (const d of plan.draws) {
    switch (d.kind) {
      case 'fill':
      case 'black': {
        dmFillRectRGB(ctx, d.x, d.y, d.w, d.h, d.color); // DM_FillRectRGB 0x43830/0x43a74, 565-exact colour
        audit.ops.push({ kind: d.kind });
        break;
      }
      case 'fade': {
        alphaFraction(d, 'GameFrame_drawGameOver 0x43b50 DM_FillRectAlphaRGB percent'); // 3*counter 0..90 PERCENT
        dmFillRectAlphaRGB(ctx, d.x, d.y, d.w, d.h, d.alphaPct, d.color); // 565-exact
        audit.ops.push({ kind: 'fade', alphaPct: d.alphaPct });
        break;
      }
      case 'mosaic': {
        paintGameOverMosaic(ctx, d, assets);
        audit.ops.push({ kind: 'mosaic', x: d.x, y: d.y, flip: d.flip });
        break;
      }
      case 'logo': {
        const { drawn, parts } = paintGameOverLogo(ctx, d, assets);
        audit.ops.push({ kind: 'logo', action: d.action, cell: drawn, parts });
        break;
      }
      case 'popup-frame': {
        paintRoP2PopupFrameStyle1(ctx, /** @type {any} */ (d)); // drawPopupFrame_XYWH 0x62618 style-1 bands, alphaPct 0x50
        audit.ops.push({ kind: 'popup-frame', x: d.x, y: d.y, w: d.w, h: d.h });
        break;
      }
      case 'popup-msg': {
        const w = rop2HfGetWidth(d.text);
        const drawX = d.x - (w >> 1); // HF_DrawTextAnchorH mode 1 centre (0x55f84)
        const { font, layout, drawPage } = assets.font;
        const laid = layout(d.text, { font, width: 1000, maxLines: 1, lineHeight: 15, defaultColor: d.color });
        const page = laid?.pages?.[0];
        if (!page) throw new Error('rop2 gameover paint: popup text laid out to no page');
        drawPage(ctx, font, page, drawX, d.y, { lineHeight: 15 });
        audit.ops.push({ kind: 'popup-msg', x: drawX, y: d.y, text: d.text });
        break;
      }
      default:
        throw new Error(`rop2 gameover paint: unknown op ${d.kind}`);
    }
  }
  ctx.restore();
  return audit;
}
