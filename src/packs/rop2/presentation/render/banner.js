// @ts-check
/* Pack-2 (검은방 2) op48 map-title banner — GameFrame_drawTitle @0x43d44.
 *
 *  op48 (@0x3ec18) writes step 0 to [event+0x370] and loads the i/IMG_G_T
 *  bank (GameFrame_loadTitleImg @0x442fc, GOT slot 0x680); tickMovie case 48
 *  (@0x3df70) blocks while the byte is non-negative. drawTitle runs from
 *  EventMgr_Render @0x3fc1c (after drawSelect/drawClrMenu, before focusLine/
 *  ptone/mosaic) and from the GameFrame_Render tail @0x458a4, and steps the
 *  counter +1 per RENDERED frame (@0x4405c-0x44060), freeing it with strb -1
 *  at step 25 (@0x43e20-0x43e28).
 *
 *  Per step 0..24 the fullscreen black DM_FillRectAlphaRGB fade paints with
 *  percent 20/40/60../50/40/30/20/10/0 (escalator @0x43dd4-0x43e1c: step 0 ->
 *  0x14, step 1 -> 0x28, steps 2..18 -> 0x3c, else (step*-10-16)&0xff while
 *  bit 7 stays clear). Step 0 paints NOTHING else (@0x43e68 beq) and steps
 *  14..24 are fade-only (@0x44054 ble skips the card past step 13).
 *
 *  Steps 1..13 add the card, in native call order: Gbm_getGbm child 6 twice
 *  through GM_DrawEffect (blend 3 multiply, alpha byte 0xff, scale 100/100)
 *  at (CX,CY-120) flip 0x10 plain and (CX,CY+54) flip 4 V-mirrored, both
 *  anchor 0x11; child 7 at (CX,CY) anchor 0x12 on steps 2..7 only
 *  (@0x44010-0x44018 `sub r2,r3,#2 / cmp #5 / bls`); the four 0x707070
 *  DM_FillRectAlphaRGB rules at band percent 40 (steps 0/13) / 60 (steps
 *  1/12) / 100 (@0x44028-0x4404c); the floor art through Gbm_DrawGbmImg
 *  (child = MiniMap_getFloor(_iMiniMapIdx): first k with _iMapIdx[k] >= idx
 *  else 5, the shared bounds 6/13/20/29/36 @0x8d474) at (CX, artY) anchor
 *  0x11; and the white room title through Map_drawMapTitle (anchor 1 =
 *  centred, menu.js hfAnchorX) at (CX, textY). The art/text slide switch
 *  (@0x44148 `cmp #3` / @0x4414c `addls pc`) lands step 1 at (CY-28,CY+15),
 *  step 2 at (CY-24,CY+10), step 3 at (CY-22,CY+8) and steps 4..13 at
 *  (CY-21,CY+7) — the table starts at pc+8 (0x44154), so table row N serves
 *  step N-1 for N in 1..3.
 *
 *  Geometry reads the LIVE lcd words (W/H/CX/CY, never baked): CX = W>>1,
 *  CY = H>>1, rule gap = (W-86)>>1. GameFrame_drawTitle (@0x43e88..0x43ec8)
 *  passes fp = 100 for every W <= 240, and fp = trunc((W * 100) / 240) + 100
 *  for W > 240 on arg4 (scaleX) with arg5 (scaleY) = 100.
 */
import { applyAnchor } from '../../../../platform/primitives/anchors.js';
import { rop2MiniMapFloor } from './title.js';
import { dmFillRectAlphaRGB } from './prim565.js';
import { paintWidePartOp } from './effects.js';
import { rop2HfGetWidth } from './text.js';

export const ROP2_TITLE_BANNER = Object.freeze({
  record: 'i/IMG_G_T',
  fadeColor: 0,
  bandColor: 0x707070, // literal @0x442f8
  textColor: '#ffffff', // HF_SetColor(~0xff000000) @0x5e610-0x5e614, 565-exact white
  bandChild: 6, // Gbm_getGbm(_,6,_) @0x43efc/@0x43f90, GM_DrawEffect @0x43f74/@0x44004
  bandTopFlip: 0x10, // plain (mov r0,#0x10 @0x43f08)
  bandBottomFlip: 4, // V-mirror (mov r2,#4 @0x43f94)
  bandBlend: 3, // multiply (mov r2,#3 @0x43f18 — EFFECT_WIDE_BLEND_NAMES[3])
  bandAlpha255: 0xff, // alpha byte (mov r0,#0xff @0x43f1c)
  centreChild: 7, // Gbm_getGbm(_,7,_) @0x4416c, GM_DrawEffect @0x441ec
  firstCard: 1, // @0x43e68 beq: step 0 skips the card
  lastCard: 13, // @0x44054 ble: past 13 the card is skipped
  centreFirst: 2, // @0x44010-0x44018: (step-2) <= 5
  centreLast: 7,
  lastPaint: 24, // step 25 terminates (@0x43e20) — 25 painted frames
});

/** The fullscreen-fade percent for a painted step, else null (terminate).
 * @param {number} step
 * @returns {number | null}
 */
export function rop2TitleBannerPct(step) {
  if (!Number.isInteger(step) || step < 0 || step > ROP2_TITLE_BANNER.lastPaint) return null;
  if (step === 0) return 20; // moveq r8,#0x14 @0x43ddc
  if (step === 1) return 40; // moveq r8,#0x28 @0x43df0
  if (step <= 18) return 60; // movle r8,#0x3c @0x43dfc
  return (step * -10 - 16) & 0xff; // mvn/mul/sub/and @0x43e04-0x43e10: 50/40/30/20/10/0
}

/** The 0x707070 rule percent (the sb arms 0x44028-0x4404c).
 * @param {number} step
 * @returns {number}
 */
export function rop2TitleBandPct(step) {
  if (step === 0 || step === 13) return 40; // moveq sb,#0x28 @0x44034 (+ beq @0x4403c)
  if (step === 1 || step === 12) return 60; // moveq sb,#0x3c @0x4404c
  return 100; // movne sb,#0x64 @0x44048
}

/** Floor-art anchor y for a card step (base CY-0x23 0x44088 + slide).
 * @param {number} step
 * @param {number} cy
 * @returns {number}
 */
export function rop2TitleArtY(step, cy) {
  if (step === 1) return cy - 28; // +7 @0x4428c
  if (step === 2) return cy - 24; // +11 @0x44268
  if (step === 3) return cy - 22; // +13 @0x441fc
  return cy - 21; // +14 default @0x442bc
}

/** Room-title baseline y for a card step (base CY+0x15 0x4408c + slide).
 * @param {number} step
 * @param {number} cy
 * @returns {number}
 */
export function rop2TitleTextY(step, cy) {
  if (step === 1) return cy + 15; // -6 @0x4428c
  if (step === 2) return cy + 10; // -11 @0x44268
  if (step === 3) return cy + 8; // -13 @0x441fc
  return cy + 7; // -14 default @0x442bc
}

/** The G_T floor-art child: MiniMap_getFloor(s8(miniMapIdx)).
 * @param {number} miniMapIdx
 * @returns {number}
 */
export function rop2TitleBannerVariant(miniMapIdx) {
  return rop2MiniMapFloor(Number.isInteger(miniMapIdx) ? miniMapIdx : 0);
}

/**
 * One frame's banner plan in native call order. `step` is [event+0x370]
 * (the VM's game.titleBannerStep): < 0 or > 24 = no ops; 0 and 14..24 =
 * the fade alone; 1..13 = fade + bands + rules + art + title (child 7 on
 * 2..7). `miniMapIdx` is the scene header b7 (s8, like ldrsb
 * _iMiniMapIdx); `roomTitle` the map's room-title string (no text op
 * without one — never invented). `lcd` carries the LIVE W/H words.
 * @param {{step?: number, miniMapIdx?: number, roomTitle?: string | null, lcd?: {W?: number, H?: number} | null}} step
 * @returns {ReadonlyArray<Record<string, any>>}
 */
export function describeRoP2TitleBannerDraw({ step = -1, miniMapIdx = 0, roomTitle = null, lcd = null } = {}) {
  const B = ROP2_TITLE_BANNER;
  if (!Number.isInteger(step) || step < 0 || step > B.lastPaint) return Object.freeze([]);
  const lcdW = lcd?.W;
  const lcdH = lcd?.H;
  const W = Number.isInteger(lcdW) && /** @type {number} */ (lcdW) > 0 ? /** @type {number} */ (lcdW) : 240;
  const H = Number.isInteger(lcdH) && /** @type {number} */ (lcdH) > 0 ? /** @type {number} */ (lcdH) : 400;
  const cx = W >> 1; // ldrsh [lcdG,#0x48] (DM_Initialize W>>1 @0x37e50)
  const cy = H >> 1; // ldrsh [lcdG,#0x4a] (H>>1 @0x37e4c)
  // GameFrame_drawTitle @0x43e88..0x43ec8: fp = W > 240 ? trunc(W*100/240)+100 : 100
  const scaleX = W > 240 ? Math.trunc((W * 100) / 240) + 100 : 100;
  const scaleY = 100;
  const ops = [];
  ops.push(Object.freeze({
    kind: 'fill', x: 0, y: 0, w: W, h: H, pct: rop2TitleBannerPct(step), color: B.fadeColor,
    cite: 'DM_FillRectAlphaRGB @0x43e54 (0,0,W,H) pct r8',
  }));
  if (step < B.firstCard || step > B.lastPaint) return Object.freeze(ops);
  ops.push(Object.freeze({
    kind: 'effect', record: B.record, child: B.bandChild, x: cx, y: cy - 120, anchor: 0x11,
    flip: B.bandTopFlip, blend: B.bandBlend, alpha255: B.bandAlpha255, scaleX, scaleY,
    cite: 'GM_DrawEffect child 6 (CX,CY-0x78) flip 0x10 @0x43f74',
  }));
  ops.push(Object.freeze({
    kind: 'effect', record: B.record, child: B.bandChild, x: cx, y: cy + 54, anchor: 0x11,
    flip: B.bandBottomFlip, blend: B.bandBlend, alpha255: B.bandAlpha255, scaleX, scaleY,
    cite: 'GM_DrawEffect child 6 (CX,CY+0x36) flip 4 @0x44004',
  }));
  if (step > B.lastCard) return Object.freeze(ops);
  const sb = rop2TitleBandPct(step);
  if (step >= B.centreFirst && step <= B.centreLast) {
    ops.push(Object.freeze({
      kind: 'effect', record: B.record, child: B.centreChild, x: cx, y: cy, anchor: 0x12,
      flip: B.bandTopFlip, blend: B.bandBlend, alpha255: B.bandAlpha255, scaleX, scaleY,
      cite: 'GM_DrawEffect child 7 (CX,CY) anchor 0x12 @0x441ec (steps 2..7)',
    }));
  }
  const gap = (W - 86) >> 1; // ([lcdG+0x4c]-0x56)>>1 @0x44080
  ops.push(Object.freeze({
    kind: 'fill', x: 0, y: cy, w: gap, h: 1, pct: sb, color: B.bandColor,
    cite: 'rule (0,CY,gap,1) @0x440c0',
  }));
  ops.push(Object.freeze({
    kind: 'fill', x: W - gap, y: cy, w: gap, h: 1, pct: sb, color: B.bandColor,
    cite: 'rule (W-gap,CY,gap,1) @0x440e0',
  }));
  ops.push(Object.freeze({
    kind: 'fill', x: gap, y: cy - 2, w: 1, h: 5, pct: sb, color: B.bandColor,
    cite: 'tick (gap,CY-2,1,5) @0x44108',
  }));
  ops.push(Object.freeze({
    kind: 'fill', x: W - 1 - gap, y: cy - 2, w: 1, h: 5, pct: sb, color: B.bandColor,
    cite: 'tick (W-1-gap,CY-2,1,5) @0x44134',
  }));
  ops.push(Object.freeze({
    kind: 'gbm', record: B.record, child: rop2TitleBannerVariant(miniMapIdx),
    x: cx, y: rop2TitleArtY(step, cy), anchor: 0x11,
    cite: 'Gbm_DrawGbmImg(variant,CX,artY,0x11) @0x44240',
  }));
  if (typeof roomTitle === 'string' && roomTitle.length > 0) {
    ops.push(Object.freeze({
      kind: 'text', x: cx, y: rop2TitleTextY(step, cy), text: roomTitle, anchor: 1, color: B.textColor,
      cite: 'Map_drawMapTitle(1,CX,textY,1) @0x44258 (white, anchor 1)',
    }));
  }
  return Object.freeze(ops);
}

// Flip byte -> canvas mirrors (WIDE_FLIP_MIRROR, effects.js:276).
const BANNER_FLIP_MIRROR = Object.freeze({
  0x10: Object.freeze([false, false]),
  8: Object.freeze([true, false]),
  4: Object.freeze([false, true]),
  0x0c: Object.freeze([true, true]),
});

/*
 * Execute a banner plan. `art` = { banks: { 'i/IMG_G_T': [canvas...] },
 * font: { font, layout, drawPage } | null }. Fills run the 565-exact
 * dmFillRectAlphaRGB (pct 0 draws nothing, like the native @0x33d28 bne);
 * effect ops run the exact wide-part leaf (blend 3 multiply, flip, byte
 * alpha — the pinlight precedent) on pixel lanes and a mirror-preserving
 * src-over drawImage on recorder lanes (documented approximation, audited
 * in `fallback`); art runs a plain anchored DM_DrawImage blit; text runs
 * the bundle font centred on x (anchor 1, menu.js hfAnchorX). A child the
 * staged bank lacks is named in `missing` (never remapped), a missing
 * font joins it as `font`, and the resolvable ops still paint. Returns
 * { painted, images, missing }.
 */
/**
 * @param {Record<string, any>} op
 * @param {{width: number, height: number}} img
 * @param {{record: string}} B
 * @returns {{record: string, child: any, anchor: number, scaleX: number, scaleY: number, dstW: number, dstH: number, rx: number, ry: number, flip: any, blend: any, alpha255: any}}
 */
function normalizeBannerRasterMeta(op, img, B) {
  const scaleX = op.scaleX !== undefined ? op.scaleX : 100;
  const scaleY = op.scaleY !== undefined ? op.scaleY : 100;
  const dstW = scaleX === 100 ? img.width : Math.trunc((img.width * scaleX) / 100);
  const dstH = scaleY === 100 ? img.height : Math.trunc((img.height * scaleY) / 100);
  const anchor = op.anchor !== undefined ? op.anchor : 9;
  const [boxW, boxH] = op.kind === 'gbm' ? [img.width, img.height] : [dstW, dstH];
  const [left, top] = applyAnchor(op.x, op.y, boxW, boxH, anchor);
  return {
    record: op.record || B.record,
    child: op.child,
    anchor,
    scaleX,
    scaleY,
    dstW,
    dstH,
    rx: Math.round(left),
    ry: Math.round(top),
    flip: op.flip !== undefined ? op.flip : 0x10,
    blend: op.blend !== undefined ? op.blend : 0,
    alpha255: op.alpha255 !== undefined ? op.alpha255 : 0xff,
  };
}

/**
 * @param {Record<string, any>} ctx2d
 * @param {ReturnType<typeof normalizeBannerRasterMeta>} meta
 * @param {{width: number, height: number}} img
 * @param {Array<Record<string, any>>} images
 * @returns {void}
 */
function paintBannerEffectWide(ctx2d, meta, img, images) {
  const res = paintWidePartOp(ctx2d, {
    op: 'drawEffect', child: `${meta.record}[${meta.child}]`, left: meta.rx, top: meta.ry,
    boxW: meta.dstW, boxH: meta.dstH, mode: meta.flip, scale: meta.blend, alpha255: meta.alpha255, angle: 0,
    effectParams: { arg4: meta.scaleX, arg5: meta.scaleY, arg6: 0, arg7: meta.alpha255 },
  }, img);
  const auditFallback = res.audit ? res.audit.fallback : null;
  images.push({
    kind: 'effect', record: meta.record, child: meta.child, x: meta.rx, y: meta.ry, w: meta.dstW, h: meta.dstH,
    anchor: meta.anchor, flip: meta.flip, blend: meta.blend, alpha255: meta.alpha255,
    scaleX: meta.scaleX, scaleY: meta.scaleY, pixels: res.pixels || 0,
    fallback: res.fallback !== undefined ? res.fallback : (auditFallback || null),
  });
}

/**
 * @param {Record<string, any>} ctx2d
 * @param {ReturnType<typeof normalizeBannerRasterMeta>} meta
 * @param {{width: number, height: number}} img
 * @param {Array<Record<string, any>>} images
 * @returns {void}
 */
function paintBannerEffectFallback(ctx2d, meta, img, images) {
  const pair = (/** @type {Record<number, any>} */ (BANNER_FLIP_MIRROR))[meta.flip];
  const mirrorX = pair ? pair[0] : false;
  const mirrorY = pair ? pair[1] : false;
  ctx2d.save();
  ctx2d.globalAlpha = Math.min(1, Math.max(0, meta.alpha255 / 255));
  ctx2d.translate(meta.rx + (mirrorX ? meta.dstW : 0), meta.ry + (mirrorY ? meta.dstH : 0));
  ctx2d.scale(mirrorX ? -1 : 1, mirrorY ? -1 : 1);
  ctx2d.drawImage(img, 0, 0, img.width, img.height, 0, 0, meta.dstW, meta.dstH);
  ctx2d.restore();
  images.push({
    kind: 'effect', record: meta.record, child: meta.child, x: meta.rx, y: meta.ry, w: meta.dstW, h: meta.dstH,
    anchor: meta.anchor, flip: meta.flip, blend: meta.blend, alpha255: meta.alpha255,
    scaleX: meta.scaleX, scaleY: meta.scaleY, fallback: 'recorder-src-over',
  });
}

/**
 * @param {Record<string, any>} ctx2d
 * @param {Record<string, any>} op
 * @param {any} bank
 * @param {boolean} canPixels
 * @param {Array<Record<string, any>>} images
 * @param {string[]} missing
 * @returns {number}
 */
function paintBannerRasterOp(ctx2d, op, bank, canPixels, images, missing) {
  const B = ROP2_TITLE_BANNER;
  const list = Array.isArray(bank) ? bank : (bank ? [bank] : []);
  const img = list[op.child] || null;
  if (!img) {
    missing.push(`${op.record || B.record}[${op.child}]`);
    return 0;
  }
  const meta = normalizeBannerRasterMeta(op, img, B);
  if (op.kind === 'gbm') {
    ctx2d.globalAlpha = 1;
    ctx2d.drawImage(img, meta.rx, meta.ry);
    images.push({ kind: 'gbm', record: meta.record, child: meta.child, x: meta.rx, y: meta.ry, w: img.width, h: img.height, anchor: meta.anchor });
    return 1;
  }
  if (canPixels) paintBannerEffectWide(ctx2d, meta, img, images);
  else paintBannerEffectFallback(ctx2d, meta, img, images);
  return 1;
}

/** One text op (lifted out of paintRoP2TitleBanner): the bundle-font centred
 *  draw; returns 1 painted, 0 when the font/line is missing (named).
 * @param {Record<string, any>} ctx2d
 * @param {Record<string, any>} op
 * @param {any} font
 * @param {Array<Record<string, any>>} images
 * @param {string[]} missing
 * @returns {number}
 */
function paintBannerTextOp(ctx2d, op, font, images, missing) {
  const B = ROP2_TITLE_BANNER;
  if (!font?.font || typeof font.layout !== 'function' || typeof font.drawPage !== 'function') {
    missing.push('font');
    return 0;
  }
  const text = String(op.text ?? '');
  const laid = font.layout(text, { font: font.font, width: 1000, maxLines: 1, defaultColor: op.color ?? B.textColor });
  const line = laid?.pages?.[0]?.lines?.[0];
  if (!line) { missing.push('font:empty-line'); return 0; }
  const left = op.anchor === 1 ? op.x - (rop2HfGetWidth(text) >> 1) : op.x; // HF_DrawItemTextAnchorH2 @0x547c4..0x547e4 + HF_GetWidth2 @0x523cc
  font.drawPage(ctx2d, font.font, { lines: [{ ...line, lineIndex: 0 }] }, left, op.y, {});
  images.push({ kind: 'text', text, x: op.x, y: op.y, left, anchor: op.anchor ?? 1, color: op.color ?? B.textColor });
  return 1;
}

/**
 * @param {Record<string, any>} ctx2d
 * @param {Array<Record<string, any>>} ops
 * @param {Record<string, any>} [art]
 * @returns {{painted: number, images: ReadonlyArray<Record<string, any>>, missing: ReadonlyArray<string>}}
 */
export function paintRoP2TitleBanner(ctx2d, ops, art = {}) {
  if (!ctx2d || typeof ctx2d.fillRect !== 'function') {
    throw new TypeError('rop2 banner paint: a 2D context is required');
  }
  const B = ROP2_TITLE_BANNER;
  const banks = art?.banks ?? {};
  const bank = banks[B.record] ?? null;
  const font = art?.font ?? null;
  const missing = /** @type {string[]} */ ([]);
  const images = /** @type {Array<Record<string, any>>} */ ([]);
  let painted = 0;
  const canPixels = typeof ctx2d.getImageData === 'function' && typeof ctx2d.putImageData === 'function';
  for (const op of ops ?? []) {
    if (op.kind === 'fill') {
      const via = dmFillRectAlphaRGB(ctx2d, op.x, op.y, op.w, op.h, op.pct & 0xff, op.color);
      painted += 1;
      images.push({ kind: 'fill', x: op.x, y: op.y, w: op.w, h: op.h, pct: op.pct & 0xff, color: op.color, via });
    } else if (op.kind === 'effect' || op.kind === 'gbm') {
      painted += paintBannerRasterOp(ctx2d, op, bank, canPixels, images, missing);
    } else if (op.kind === 'text') {
      painted += paintBannerTextOp(ctx2d, op, font, images, missing);
    } else {
      missing.push(`op:${op.kind ?? 'unknown'}`);
    }
  }
  return { painted, images: Object.freeze(images), missing: Object.freeze(missing) };
}
