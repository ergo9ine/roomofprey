// @ts-check
/* GAME-PACK 3 (RoP3) screen-effect LAYER — the Map_drawMap camera/effect
 *  overlay painters (fx-visuals-never-painted, room-tint-layers-bgi-fgi).
 *
 *  Pure planner + thin executor over the VM's `snapshot().mapFx` cells (the
 *  Map struct mirror in `src/game/rop3/state3.js createRoP3MapFx`), mirroring
 *  RoP2's `src/render/rop2/effects.js` but keyed on RoP3's OWN native cells
 *  (`Map_procCamera @0x768f8` / `EventMgr_procEvt @0x41140` / `Map_drawMap
 *  @0x751f4`), never RoP2's `[camera+0x22..0x51]` block.
 *
 *  Map_drawMap paint order (all INSIDE the map layer, UNDER EventMgr_Render's
 *  EvtSpr pass — `rop3EffSpriteLayer` below; boot.renderRoom replays the VM's
 *  drawEffSprite list; the see-time clock (`rop3SeeTimeDraws`) right after the
 *  EvtSpr pass, in the same drawScreenEffect slot — and the text the host
 *  paints after):
 *    bg fill -> Map_drawBgi @0x75330 -> sprites/objects -> particles/cursor/
 *    fire -> Map_drawFgi @0x76394 -> cover/fade/tone/flash overlays
 *    (@0x75d2c-0x75dc8 `DM_FillRectAlphaRGB @0x39260`, the rsb #0x64 black ramp).
 *
 *  `covered` / `mapDelete` are the two room-hiding gates: while set the room
 *  image (bg + sprites) is NOT drawn at all (Map_setMapDelete +0xcc and the
 *  cover terminal +0x76 early-return the Map_drawMap body). Everything else is
 *  a full-screen solid at a computed alpha, so the whole feature is provable by
 *  state (the op list) and only the fills need a canvas. The mid-ramp is a
 *  documented src-over of the native per-line wipe / 565 blend (exact
 *  TERMINALS: cleared -> no overlay, covered -> full black, tone-off -> none) —
 *  the same document-don't-hide rule RoP2's camera overlay layer uses.
 *
 *  No DOM, no baked 240/400: the show box and the LCD dims are passed live.
 */

import { blitRop3Image } from './rop3-draw.js';

/** map+0x76 covered / map+0xcc mapDelete: the room (bg + objects) is not drawn. */
export function mapFxHidesRoom(/** @type {any} */ fx) {
  return !!(fx && (fx.covered !== 0 || fx.mapDelete !== 0));
}

function clamp01(/** @type {any} */ a) {
  return a < 0 ? 0 : a > 1 ? 1 : a;
}

function color24ToCss(/** @type {any} */ color) {
  const unsigned = color >>> 0;
  return `rgb(${unsigned & 0xff},${(unsigned >> 8) & 0xff},${(unsigned >> 16) & 0xff})`;
}

export { color24ToCss };

/**
 * State -> ordered overlay draw ops for one frame. Each op is
 * `{ kind, exact, color, alpha01 }` over the FULL live screen (the native fill
 * is the whole LCD). `fx` is `snapshot().mapFx`.
 */
export function planMapFxOverlays(/** @type {any} */ fx, /** @type {any} */ { lcdW, lcdH } = {}) {
  /** @type {any[]} */ const overlays = [];
  if (!fx) return overlays;
  void lcdW; void lcdH;
  // Black room (op71 Map_setMapDelete +0xcc): the delete colour word (+0xdc) is
  // a solid fill of the whole screen (exact; the room image never draws).
  if (fx.mapDelete !== 0) {
    overlays.push({ kind: 'mapDelete', exact: true, color: fx.deleteColor >>> 0, alpha01: 1 });
  }
  // Cover (op70): the +0x76 polarity is set by Map_drawMap @0x75298
  // (`ldrb +0x76; cmp #0; bne RETURN`) — +0x76 != 0 hides the room, so a full
  // black "covered" fill is the +0x76 != 0 terminal. procCamera's cover arm
  // ends {5,7} -> +0x76=1 (Map_SetEffCoverOut @0x74238 — the sheet COVERS) and
  // {6,8} -> +0x76=0 (Map_SetEffCoverIn @0x7417c — the sheet LIFTS, a reveal)
  // @0x76984-@0x769b0. The mid-ramp is the documented src-over of the
  // per-line wipe (+0x6f px/frame, kind +0x74 axis).
  if (fx.covered !== 0) {
    overlays.push({ kind: 'covered', exact: true, color: 0x000000, alpha01: 1 });
  } else if (fx.state === 6 || fx.state === 5 || fx.state === 7 || fx.state === 8) {
    const denom = fx.count > 0 ? fx.count : 1;
    const growing = fx.state === 5 || fx.state === 7; // toward covered (+0x76 = 1)
    const frac = clamp01(growing ? fx.coverProgress / denom : 1 - fx.coverProgress / denom);
    if (frac > 0) overlays.push({ kind: 'cover', exact: false, color: 0x000000, alpha01: frac });
  }
  // Fade (op72 Map_setFadeInOUt @0x71eec): +0xe0 is the IMAGE visibility
  // (on-ramp 100 -> down, reveal 1 -> up), so the overlay alpha is
  // (100 - level)/100. Colour +0xdc black (a==0) or white; the ramp terminal
  // lands on the +0xcc mapDelete fill (procCamera @0x76c1c), not this lane.
  if (fx.fade && fx.fade.on !== 0) {
    const alpha = clamp01((100 - fx.fade.level) / 100);
    if (alpha > 0) overlays.push({ kind: 'fade', exact: false, color: fx.fade.color >>> 0, alpha01: alpha });
  }
  // Tone (op80 pTone / op83 sTone / op86 toneAlpha / op66/67/68 ramps): the
  // colour word at a 0..100 alpha byte / 100. Native walks the 565 blend
  // ladder; the port uses the documented src-over tint — alpha 0 reproduces the
  // cleared terminal, alpha 1 the full tint.
  if (fx.tone && fx.tone.on !== 0) {
    const alpha = clamp01((fx.tone.alpha & 0xff) / 100);
    if (alpha > 0) overlays.push({ kind: 'tone', exact: false, color: fx.tone.color >>> 0, alpha01: alpha });
  }
  // Flash (op73 Map_SetEffFlash): a solid white/red flash fill while state 3.
  if (fx.state === 3) {
    const color = fx.flash.mode === 1 ? 0xffffff : fx.flash.mode === 2 ? 0xff0000 : 0xffffff;
    overlays.push({ kind: 'flash', exact: true, color, alpha01: (fx.count & 1) === 0 ? 1 : 0.35 });
  }
  return overlays;
}

/** Execute one planned overlay op (a solid full-screen fill at an alpha). A
 *  no-op (alpha 0) paints nothing and reports it. */
export function paintMapFxOverlay(/** @type {any} */ ctx, /** @type {any} */ op, /** @type {any} */ lcdW, /** @type {any} */ lcdH) {
  if (!op || !(op.alpha01 > 0)) return { overlay: 'none', kind: op?.kind ?? null, exact: op?.exact ?? false, alpha: 0 };
  ctx.save();
  ctx.globalAlpha = clamp01(op.alpha01);
  ctx.fillStyle = color24ToCss(op.color);
  ctx.fillRect(0, 0, lcdW, lcdH);
  ctx.restore();
  return { overlay: op.kind, exact: op.exact, color: op.color >>> 0, alpha: op.alpha01 };
}

/* [P3-C05] Where EventMgr_Render's single drawScreenEffect pass (drawEffSprite
 *  @0x44ed4, then drawEvtEffSeeTime @0x44edc) falls: BEFORE drawCloseUp at
 *  @0x4c340 while the battle byte [em+0x74] is 0 and !isTalkState
 *  (@0x4c0f0/@0x4c0f8, @0x4c334/@0x4c33c); otherwise AFTER drawCloseUp and
 *  drawParEff at @0x4c28c (@0x4c124-@0x4c138). Both sit under drawText
 *  (@0x4c284), the popup, the select, the title, pTone and mosaic. */
export function rop3EffSpriteLayer(/** @type {any} */ { talk = false, battle = false } = {}) {
  return talk || battle ? 'postCloseUp' : 'preCloseUp';
}

/*
 * BGI (cond 13 setBgiType) full-room tint. Native Map_drawBgi @0x75330 blits the
 * `bgi/IMG_BGI_%02d` bank child; the port paints a colour tone from the cond-13
 * `tint` word at the map-wide alpha (the BGI layer IS content-live: 13 decoded
 * sites / 5 tuples per the cond-sources fingerprint). Returns the audit; a
 * null/undefined bgi paints nothing (fail closed, never invented geometry).
 */
export function paintBgiLayer(/** @type {any} */ ctx, /** @type {any} */ mapBgi, /** @type {any} */ lcdW, /** @type {any} */ lcdH) {
  if (!mapBgi || !Number.isInteger(mapBgi.tint)) return { overlay: 'none' };
  const alpha = clamp01(((mapBgi.mode & 0xff) ? Math.abs(mapBgi.mode) : 60) / 100);
  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  ctx.fillStyle = color24ToCss(mapBgi.tint);
  ctx.fillRect(0, 0, lcdW, lcdH);
  ctx.restore();
  return { overlay: 'bgi', tint: mapBgi.tint >>> 0, file: mapBgi.file ?? null, alpha };
}

/**
 * FGI (cond 14 setFgiRgbType) model-only layer: the decoded corpus has ZERO cond-
 * 14 sites (COND_DEAD_CODES), so Map_drawFgi in the shipped scripts always takes
 * the -1 early exit. The port models the cell but paints NOTHING unless a real
 * fgi alpha arrives — never invents the layer (room-tint-layers FGI half).
 */
export function paintFgiLayer(/** @type {any} */ ctx, /** @type {any} */ mapFgi, /** @type {any} */ lcdW, /** @type {any} */ lcdH) {
  if (!mapFgi || !(mapFgi.alpha > 0)) return { overlay: 'none' };
  ctx.save();
  ctx.globalAlpha = clamp01((mapFgi.alpha & 0xff) / 255);
  ctx.fillStyle = color24ToCss(((mapFgi.a & 0xff) | ((mapFgi.b & 0xff) << 8) | ((mapFgi.c & 0xff) << 16)) >>> 0);
  ctx.fillRect(0, 0, lcdW, lcdH);
  ctx.restore();
  return { overlay: 'fgi', alpha: mapFgi.alpha & 0xff };
}

/* -------------------------------- world cursor (Cursor_drawCursor @0x35e10)
 *
 * The native Map_drawMap tail blits the cursor sprite at the tap point, HIDDEN
 * while cursor+0x22 == 0 (early-return gate @0x35e2c-34 — during entry events /
 * while the banner owns input). The cursor is host-owned (app.js rop3WorldNav
 * .cursor), so `renderRoom` receives it as `deps.cursor`; a null / invisible
 * cursor plans nothing (fail closed, never a guessed reticle).
 */

/** Plan the world cursor sprite: `i/MGR_CUR_%02d` cell `mot`, screen box.
 *  `cursor` = { x, y, mot, visible } (world x/y + the +0x13 motion byte). */
export function planWorldCursor(/** @type {any} */ cursor, /** @type {any} */ { ox = 0, oy = 0 } = {}) {
  if (!cursor || cursor.visible === 0) return null; // +0x22 gate
  const child = Number.isInteger(cursor.mot) ? cursor.mot : 0;
  return {
    record: `i/MGR_P_CUR_0`,
    child,
    x: ox + (Number.isInteger(cursor.x) ? cursor.x : 0),
    y: oy + (Number.isInteger(cursor.y) ? cursor.y : 0),
  };
}

export function paintWorldCursor(/** @type {any} */ ctx, /** @type {any} */ plan, /** @type {any} */ surface) {
  if (!plan || !surface) return { overlay: 'none' };
  blitRop3Image(ctx, surface, plan.x, plan.y);
  return { overlay: 'cursor', child: plan.child };
}

/* -------------------------------- the fire effect (Map_drawFireEffect @0x7638c,
 *      op81 43 sites): spawn-driven, the VM models the fire flag (op81 ->
 *      mapFx.fire). The kind-5 par particles are NOT painted here: the VM runs
 *      Objects_drawObject's kind-5 arm (particle3 parObjDraw, [P3-C10]) and boot
 *      paints its 'parParticle' ops in the room op loop.
 */

/* Fire-effect flicker overlay (Map_drawFireEffect @0x7638c): a warm ember wash
 *  over the lower screen while `mapFx.fire` is set. The exact ember art is a
 *  per-palette blit; the port paints the documented additive glow so the effect
 *  is VISIBLE (never silent) and states it is an approximation. */
export function paintFireLayer(/** @type {any} */ ctx, /** @type {any} */ fire, /** @type {any} */ frameParity, /** @type {any} */ lcdW, /** @type {any} */ lcdH) {
  if (!fire) return { overlay: 'none' };
  const flicker = 0.18 + ((frameParity & 1) === 0 ? 0.06 : 0);
  ctx.save();
  ctx.globalAlpha = clamp01(flicker);
  ctx.fillStyle = 'rgb(200,90,20)';
  ctx.fillRect(0, Math.trunc(lcdH * 0.6), lcdW, Math.trunc(lcdH * 0.4));
  ctx.restore();
  return { overlay: 'fire', alpha: flicker };
}

/* ---------------------------------------------- [P3-C07] see-time clock */

/* The art EventMgr_setEvtEffSeeTime (@0x42b2c) / setEvtEffWrapTime (@0x42ad4)
 *  GM_LoadImage into [em+0x5dc] ("i/IMG_SEETIME_NUM" @0x9fdb8): an 88x14 strip
 *  of eleven 8-px cells — digits 0..9, then the colon (cell 10). */
export const ROP3_SEETIME_IMAGE = 'i/IMG_SEETIME_NUM';

const seS8 = (/** @type {any} */ v) => ((v & 0xff) << 24) >> 24;
const seS16 = (/** @type {any} */ v) => ((v & 0xffff) << 16) >> 16;

/*
 * One EventMgr_drawEvtEffSeeTime @0x445a8 frame as draw ops, from the bytes the
 * routine reads after its pre-draw arm (the VM's `seeTimeFrame`: state +0x5d4,
 * hour +0x5d6, min +0x5d7, sec +0x5d8). `imgW`/`imgH` are the loaded image's
 * +0x5de/+0x5e0 (0 when unstaged — native: GM_LoadImage failed). Ops:
 *   { op: 'fill', x: 0, y: 0, w: W, h: H, color: 0 }  DM_FillRectRGB @0x44d24 (states > 9)
 *   { op: 'clip', x, y, w, h, sx, sy: 0 }            GM_DrawEffectClip(lcd, x, y, w, h, img, sx, 0,
 *       0x10, 0, 100, 100, 0, 0xff, 5, 9) @0x447b4..@0x44c00 -> GM_DrawImageRotateClip @0x5afcc: a
 *       plain clipped blit (palette index 0 transparent), top-left anchor.
 * Unicorn-verified frame by frame (2541 frames, two LCD heights, all corpus times, odd states).
 */
export function rop3SeeTimeDraws(/** @type {any} */ f, /** @type {any} */ { lcdW, lcdH, cx = lcdW >> 1, cy = lcdH >> 1, imgW = 0, imgH = 0 } = {}) {
  if (!f) return [];
  const s = seS8(f.state);                                  // ldrb [em+0x5d4] @0x445dc
  if (s === -1) return [];                                  // cmn r1,#1; beq return @0x445e8/@0x445ec
  const dW = Math.floor((imgW & 0xffff) / 11);              // ldrh +0x5de * 0xba2e8ba3 >> 35 @0x445f8-@0x4460c
  const h = imgH & 0xffff;                                  // ldrh +0x5e0 @0x44610
  const sec = seS8(f.sec);
  /** @type {any[]} */ const out = [];
  /** @type {any} */ let y; /** @type {any} */ let secT; /** @type {any} */ let secO;
  if (s > 9) {                                              // bgt @0x44618 -> y = CY - (h >> 1) @0x44c58
    out.push({ op: 'fill', x: 0, y: 0, w: seS16(lcdW), h: seS16(lcdH), color: 0 }); // @0x44d24
    y = cy - (h >> 1) + (s === 10 || s === 12 ? sec : 0);  // state 10 @0x44dcc, state 12 @0x446a0
    secT = Math.trunc(sec / 10) * dW;                       // [sp+0x64] @0x44d28-@0x44d64
    secO = seS8(sec - Math.trunc(sec / 10) * 10) * dW;      // [sp+0x60]
  } else {
    y = cy + 0x45 + (s === 1 ? 1 : s === 2 ? 2 : 0);        // @0x44624/@0x44628; +1 @0x44e0c, +2 @0x44de4
    secT = 0;                                               // @0x44dfc / @0x446c8
    secO = (s >= 0 && s <= 2 ? s + 1 : 0) * dW;             // 1/2/3 @0x44e20/@0x44e14/@0x44dec, else 0
  }
  const hr = seS8(f.hour);
  const mn = seS8(f.min);
  const sx = [
    hr > 9 ? Math.trunc(hr / 10) * dW : 0,                  // cmp r3,#9 @0x446f0, movle #0 @0x44730
    seS8(hr - Math.trunc(hr / 10) * 10) * dW,
    10 * dW,                                                // the colon [sp+0x5c] @0x448a8
    seS8(Math.trunc(mn / 10)) * dW,
    seS8(mn - Math.trunc(mn / 10) * 10) * dW,
    10 * dW,
    secT, secO,
  ];
  const steps = [0, dW + 4, dW, dW, dW + 4, dW, dW, dW + 4]; // add r1,r1,#4 @0x447f0 ([sp+0x58] = dW + 4)
  let x = seS16(cx - 0x26);                                 // sub r8,r8,#0x26 @0x446d4
  for (let i = 0; i < 8; i += 1) {
    x = seS16(x + steps[i]);
    out.push({ op: 'clip', x, y: seS16(y), w: dW, h, sx: sx[i] | 0, sy: 0 });
  }
  return out;
}

