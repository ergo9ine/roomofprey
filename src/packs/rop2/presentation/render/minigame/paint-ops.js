// @ts-check
/** minigame paint-ops — split module (see facade for the full native-source header). */
import { describeSlot } from '../../../application/minigames/index.js';
import { POPUP, DRAW_FLAG_0x12, MINIGAME_SCREEN, displaySeconds, setPopup } from '../../../domain/minigames/contract.js';
import { applyAnchor } from '../../../../../platform/primitives/anchors.js';
import { paintWidePartOp } from '../effects.js';
import { assertAlphaPct, alphaFraction } from '../../../../../platform/primitives/alpha-domains.js';
import { rop2TimerReadout, planTimerHud } from '../room.js';
import { paintRoP2PopupFrameStyle1 } from '../title.js';
import { drawSpriteCell, resolveDrawnCell } from '../sprite.js';
import { rope2TextWidth } from '../text.js';
import { dmFillRectRGB, dmFillRectAlphaRGB, dmFillRoundRectRGB } from '../prim565.js';
import { blitRop2Image, blitRop2SpritePart } from '../rop2-draw.js';
import { alphaOf, rgbHex, ROP2_MINI_POPUP, DIGI_FLAG_FLASH, SPRITE_ATLAS, ROP2_MINI_HUD, blit, canReadPixels, imgOf } from './shared.js';
import { describeMiniPopup } from './plan.js';
import { effectBlit, fillRectBlend, strokeRectNative } from './fb-paint.js';

/**
 * @typedef {Record<string, any>} MiniDrawOp
 * @typedef {Record<string, any>} MiniPlan
 * @typedef {Record<string, any>} MiniAssets
 * @typedef {Record<string, any>} MiniEnv
 * @typedef {Record<string, any>} MiniRun
 *
 * @typedef {object} EffectBlitSpec
 * @property {number} sx
 * @property {number} sy
 * @property {number} w
 * @property {number} h
 * @property {number} left
 * @property {number} top
 * @property {number} blend
 * @property {number} alpha255
 * @property {number} mirror
 * @property {number} rot
 *
 * @typedef {object} EffectBlitOptions
 * @property {number} [sx]
 * @property {number} [sy]
 * @property {number} [w]
 * @property {number} [h]
 * @property {number} left
 * @property {number} top
 * @property {number} [blend]
 * @property {number} [alpha255]
 * @property {number} [mirror]
 * @property {number} [rot]
 */


/** HF text runs of the popup, with RoP2's own bitmap font:
 *   'H'  = HF_DrawTextAnchorH mode 1 0x55f00: x −= width/2 (0x55f84), no wrap;
 *   'H2' = HF_DrawTextAnchorH2 mode 1 0x55188: wrap at `wrap`, each line
 *          centred in the wrap box on x (x − wrap/2 + (wrap − lineW)/2);
 *  row advance HEIGHT_HAN+5 = 16 (0x55360). Degrades silently without the
 *  font (host-owned art).
 * @param {any} assets
 * @param {any} ctx
 * @param {any} t
 * @returns {number} */
function drawHfText(assets, ctx, t) {
  const font = assets?.font?.font;
  const layout = assets?.font?.layout;
  const drawPage = assets?.font?.drawPage;
  if (!t || !font || !layout || !drawPage || typeof t.text !== 'string' || !t.text) return 0;
  const step = ROP2_MINI_POPUP.lineStep;
  if (t.mode === 'H2') {
    const laid = layout(t.text, { font, width: t.wrap, maxLines: 999, lineHeight: step, defaultColor: t.color });
    const lines = laid?.pages?.[0]?.lines ?? [];
    const originX = t.x - (t.wrap >> 1);
    lines.forEach((/** @type {any} */ line, /** @type {number} */ li) => {
      const off = line.width >= t.wrap ? 0 : ((t.wrap - line.width) >> 1);
      drawPage(ctx, font, { lines: [{ ...line, lineIndex: 0 }] }, originX + off, t.y + li * step, { lineHeight: step });
    });
    return lines.length;
  }
  const laid = layout(t.text, { font, width: 1000, maxLines: 999, lineHeight: step, defaultColor: t.color });
  const page = laid?.pages?.[0];
  if (!page) return 0;
  // HF_GetWidth2 @0x523fc starts the width accumulator at 1 for non-empty text;
  // HF_DrawTextAnchorH @0x55f78..0x55f8c subtracts (width >> 1).
  const rawW = rope2TextWidth(t.text);
  const hfWidth = rawW > 0 ? rawW + 1 : 0;
  drawPage(ctx, font, page, t.x - (hfWidth >> 1), t.y, { lineHeight: step });
  return page.lines.length;
}


/**
 * @param {any} ctx
 * @param {MiniDrawOp} d
 * @param {MiniAssets} assets
 * @param {any} audit
 * @returns {void}
 */
function paintPopupOp(ctx, d, assets, audit) {
  paintRoP2PopupFrameStyle1(ctx, { x: d.x, y: d.y, w: d.w, h: d.h, alphaPct: d.alphaPct });
  drawHfText(assets, ctx, d.title);
  for (const r of d.divider ?? []) dmFillRectRGB(ctx, r.x, r.y, r.w, r.h, r.rgb);
  for (const b of d.bodies ?? []) drawHfText(assets, ctx, b);
  if (d.arrow?.visible) {
    const P = ROP2_MINI_POPUP.arrow;
    for (const [child, dx] of [[P.glowChild, P.glowDx], [P.baseChild, 0]]) {
      const img = imgOf(assets, d.arrow.record, child);
      if (!img) continue;
      const [x, y] = applyAnchor(d.arrow.x + dx, d.arrow.y, img.width, img.height, P.anchor);
      ctx.drawImage(img, x, y);
    }
  }
  audit.text.push({ kind: 'popup', popup: d.kind, titleY: d.titleY, dividerY: d.dividerY, bodies: (d.bodies ?? []).map((/** @type {any} */ b) => b.y), arrow: !!d.arrow?.visible });
}


/*
 * Replay a frozen plan onto a canvas context. `ctx` is any 2D context over the
 * RoP2 display (plan fills cover env.lcdW×env.lcdH — the live `_lcdG` words).
 * The `hud` (GameFrame_drawUI) and play-tail `roomTimer` (GameFrame_drawTimer(1))
 * ops are painted from the plan too; their host-owned rasters (i/IMG_SPACE,
 * i/IMG_TIMER) DEGRADE silently when absent (native @0x45140 null-image return).
 * Returns an audit of what was painted.
 */
/**
 * @param {MiniPlan} plan
 * @param {string} key
 * @returns {any}
 */
function planCallback(plan, key) {
  if (typeof plan[key] === 'function') return plan[key];
  return typeof plan.env?.[key] === 'function' ? plan.env[key] : undefined;
}


/**
 * @param {MiniPlan} plan
 * @param {any} audit
 * @returns {void}
 */
function triggerNonFamilyTimingExpiry(plan, audit) {
  const sampleFn = planCallback(plan, 'sampleNow') ?? (() => Date.now());
  plan.state.nowMs = sampleFn();
  const pauseTimer = planCallback(plan, 'pauseTimer');
  const onPopup = planCallback(plan, 'onPopup')
    ?? (pauseTimer ? (/** @type {any} */ st, /** @type {any} */ name) => pauseTimer(true, st, name) : undefined);
  const onSfx = planCallback(plan, 'onSfx');
  const hadFrameCtx = Boolean(plan.state._frameContext);
  if (!hadFrameCtx && (onPopup || pauseTimer || onSfx)) {
    plan.state._frameContext = { onPopup, pauseTimer, onSfx };
  }
  try {
    setPopup(plan.state, 'failure');
  } finally {
    if (!hadFrameCtx) delete plan.state._frameContext;
  }
  plan.popup = 'failure';
  audit.popup = 'failure';
}


/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintFamilyOp(run, d) {
  /** @type {MiniDrawOp[]} */
  const emitted = [];
  run.plan.state = run.plan.env.renderFamily((/** @type {any} */ op) => {
    const draw = { ...op, ox: run.plan.origin.ox, oy: run.plan.origin.oy };
    emitted.push(draw);
    run.paintDraws([draw]);
  });
  run.renderedDraws.set(d, emitted);
  run.plan.popup = run.plan.state.popup;
  run.audit.popup = run.plan.popup;
}


/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintFamilyTailOp(run, d) {
  let tail;
  if (run.plan.popup === POPUP.PLAY) {
    tail = { op: 'roomTimer', record: 'i/IMG_TIMER', cells: [], showY: run.plan.env.roomTimer?.showY ?? 20 };
  } else {
    tail = describeMiniPopup(run.plan.popup, run.plan.meta, run.plan.origin, run.plan.lcdW,
      run.plan.texts?.entries, run.plan.gameFrameCount ?? run.plan.state.frameCount);
  }
  run.paintDraws([tail]);
  run.renderedDraws.set(d, [tail]);
}


/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintFillRectOp(run, d) {
  dmFillRectRGB(run.ctx, d.x, d.y, d.w, d.h, d.rgb || rgbHex(d.color)); // MiniGame_Render 0x68690 DM_FillRectRGB
  run.audit.painted += 1;
}


/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintRectOp(run, d) {
  // Balance/Timing rects are the opaque DM_FillRectRGB (@0x672ac..,
  // @0x64e20/0x64e6c); an alpha-carrying rect is DM_FillRectAlphaRGB.
  alphaOf(d);
  if (d.alphaPct !== undefined && d.alphaPct !== null) dmFillRectAlphaRGB(run.ctx, d.ox + d.x, d.oy + d.y, d.w, d.h, d.alphaPct, d.rgb || rgbHex(d.color));
  else dmFillRectRGB(run.ctx, d.ox + d.x, d.oy + d.y, d.w, d.h, d.rgb || rgbHex(d.color));
  run.audit.painted += 1;
}


/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintStrokeRectOp(run, d) { // DM_DrawRectRGB @0x36a1c
  strokeRectNative(run.ctx, d.ox + d.x, d.oy + d.y, d.w, d.h, d.color);
  run.audit.painted += 1;
}


/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintFillBlendOp(run, d) { // DM_FillRectBlendingRGB @0x33a68
  const how = fillRectBlend(run.ctx, { x: d.ox + d.x, y: d.oy + d.y, w: d.w, h: d.h }, d.mode, d.rgb);
  run.audit.painted += 1;
  if (how !== 'exact') run.audit.placeholders.push(`fillBlend-${d.mode}-${how}`);
}


/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @param {number} i
 * @returns {void}
 */
function paintRoundRectOp(run, d, i) {
  const x = (d.ox ?? d.x0 ?? 0) + d.x, y = (d.oy ?? d.y0 ?? 0) + d.y;
  alphaOf(d);
  // DM_FillRoundRectRGB @0x36fb8 (Balance @0x6726c/0x6741c, Timing @0x65da0)
  dmFillRoundRectRGB(run.ctx, x, y, d.w, d.h, d.r ?? 4, d.alphaPct ?? 100, d.rgb || rgbHex(d.color));
  run.audit.painted += 1;
  sampleTimingAfterRoundRect(run, d, i);
}


/**
 * @param {MiniPlan} plan
 * @param {MiniDrawOp} d
 * @returns {boolean}
 */
function isTimingSamplingRoundRect(plan, d) {
  return !plan.env?.renderFamily && (plan.family === 'Timing' || plan.family === 'timing') && plan.popup === 'play' && d.w === 22 && d.h === 17;
}


/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @param {number} i
 * @returns {void}
 */
function sampleTimingAfterRoundRect(run, d, i) {
  // S13-V02: MiniGame_Timing_drawTimer @0x65d2c paints the timer box at 0x65da0,
  // then takes two samples of MC_knlCurrentTime at 0x660b8 (remaining) and 0x660dc
  // (elapsed). If second-read elapsed >= duration, seconds are forced to 0; otherwise
  // derived from first-read remaining. All three clips are drawn, and only afterwards
  // SetPop(2) @0x660a0 takes a fresh sample at 0x64d18 to pause.
  const { plan } = run;
  if (!isTimingSamplingRoundRect(plan, d)) return;
  const sampleFn = planCallback(plan, 'sampleNow') ?? (() => Date.now());
  const read1 = sampleFn();
  const read2 = sampleFn();
  if (!Number.isFinite(read1) || !Number.isFinite(read2) || !plan.state?.timer) return;
  const timer = plan.state.timer;
  const elapsed2 = timer.accumMs + (timer.paused ? 0 : read2 - timer.startMs);
  if (timer.durationMs <= elapsed2) {
    run.timingSampledSecs = 0;
  } else {
    run.timingSampledSecs = displaySeconds(timer, read1);
  }
  run.timingDigitsRemaining = 3;
  const w = 7; // STIMER_CELL.w
  const tens = Math.trunc(run.timingSampledSecs / 10);
  const ones = run.timingSampledSecs - tens * 10;
  const clipXs = [w * tens, w * ones, 70];
  let clipIdx = 0;
  for (let j = i + 1; j < plan.draws.length && clipIdx < 3; j += 1) {
    const nextOp = plan.draws[j];
    if (nextOp.op === 'effectClip' && nextOp.src === 'i/IMG_STIMER') {
      nextOp.clipX = clipXs[clipIdx];
      nextOp.secs = run.timingSampledSecs;
      clipIdx += 1;
    }
  }
}


/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintWashOp(run, d) {
  assertAlphaPct(d.alphaPct, 'MiniGame_Render 0x686e0 wash');
  dmFillRectAlphaRGB(run.ctx, d.x, d.y, d.w, d.h, d.alphaPct, d.rgb || '#000000'); // DM_FillRectAlphaRGB @0x686ec, 565-exact
  run.audit.painted += 1;
}


/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintBackdropOp(run, d) {
  // Centre-anchored backdrop (GM_DrawImage flag 0x12 = HCENTER|VCENTER,
  // GM_CalcAnchor @0x4ad64; §ctx-geometry): (ox,oy) is the image CENTRE,
  // top-left falls out of the image's own w/h — imb 174×206 → (33,97).
  const img = imgOf(run.assets, d.src, 0);
  if (img) {
    const [x, y] = applyAnchor(d.ax, d.ay, img.width, img.height, d.anchor ?? DRAW_FLAG_0x12);
    if (blit(run.ctx, img, x, y)) run.audit.images.push({ src: d.src, role: d.op, x, y });
  }
}


/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintImageOp(run, d) {
  const img = imgOf(run.assets, d.src, d.child ?? 0);
  const [x, y] = img ? applyAnchor(d.ox + d.x, d.oy + d.y, img.width, img.height, d.anchor ?? 0x09) : [0, 0];
  if (blit(run.ctx, img, x, y)) run.audit.images.push({ src: d.src, child: d.child ?? 0, x, y });
}


/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintClipOp(run, d) {
  // DM_DrawImageClip / GM_DrawEffectClip: the clip box (w×h) is anchored
  // (all minigame clips are anchor 9 top-left), blend byte honoured.
  const img = imgOf(run.assets, d.src, d.child ?? 0);
  if (img && d.w > 0 && d.h > 0) {
    const [left, top] = applyAnchor(d.ox + d.x, d.oy + d.y, d.w, d.h, d.anchor ?? 0x09);
    const how = effectBlit(run.ctx, img, { sx: d.clipX ?? 0, sy: d.clipY ?? 0, w: d.w, h: d.h, left, top, blend: d.blendMode ?? 0, alpha255: d.alpha255 ?? 0xff, mirror: d.mirror ?? 0x10, rot: d.rot ?? 0 });
    run.audit.images.push({ src: d.src, child: d.child ?? 0, clipX: d.clipX, x: left, y: top, blend: d.blendMode ?? 0, how });
  }
  if (run.timingDigitsRemaining > 0 && d.src === 'i/IMG_STIMER') {
    run.timingDigitsRemaining -= 1;
    if (run.timingDigitsRemaining === 0 && run.timingSampledSecs === 0) {
      run.timingExpired = true;
      triggerNonFamilyTimingExpiry(run.plan, run.audit);
    }
  }
}


/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintEffectImageOp(run, d) {
  const img = imgOf(run.assets, d.src, d.child ?? 0);
  if (img) {
    const [left, top] = applyAnchor(d.ox + d.x, d.oy + d.y, img.width, img.height, d.anchor ?? 0x09);
    const how = effectBlit(run.ctx, img, { left, top, blend: d.blendMode ?? 0, alpha255: d.alpha255 ?? 0xff, mirror: d.mirror ?? 0x10, rot: d.rot ?? 0 });
    run.audit.images.push({ src: d.src, child: d.child ?? 0, effect: true, x: left, y: top, blend: d.blendMode ?? 0, how });
  }
}


/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintSpriteOp(run, d) {
  const rec = run.assets?.sprites?.[d.src];
  const images = run.assets?.spriteImages?.[(/** @type {Record<string, any>} */ (SPRITE_ATLAS))[d.src]];
  if (!rec || !Array.isArray(rec.actions) || !images) return;
  const cell = Number.isInteger(d.cell) ? d.cell : resolveDrawnCell(rec, d.action, 0, 0).drawnCell;
  const containers = [{ children: images.map((/** @type {any} */ c) => ({ width: c?.width ?? null, height: c?.height ?? null })) }];
  // firstFrame:false — SP_drawSprite draws the clamped cell it is given
  // (0x7202c..0x72058), never a substituted "first non-empty" one.
  const frame = drawSpriteCell(rec, containers, { action: d.action, dir: 0, cell, x: d.ox + d.x, y: d.oy + d.y, firstFrame: false });
  // part.left/top is the NATIVE draw box (room-paint §1.3 — SP_drawSpriteEff/
  // SP_drawSprite marshal the one DM_DrawEffect @0x3662c); blitRop2SpritePart
  // routes drawEffect/drawImageMirror/plain parts to the shared lanes.
  for (const part of frame?.parts ?? []) {
    const surface = images[part.child];
    if (!surface) continue;
    if (!Number.isInteger(part.left) || !Number.isInteger(part.top)) continue; // box unresolved
    blitRop2SpritePart(run.ctx, part, surface, { paintWidePartOp, tag: 'minigame' });
  }
  run.audit.sprites += 1;
}


/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintCursorOp(run, d) {
  const img = imgOf(run.assets, d.src, d.child ?? 0);
  // balance cursor = GM_DrawEffect in drawTimer @0x66d78 (blend 0, alpha
  // byte 0xff, opaque); the op carries alpha255 so the domain stays explicit.
  if (img) { const [x, y] = applyAnchor(d.ox + d.x, d.oy + d.y, img.width, img.height, d.anchor ?? 0x09); run.ctx.globalAlpha = alphaOf(d); blit(run.ctx, img, x, y); run.ctx.globalAlpha = 1; run.audit.images.push({ src: d.src, child: d.child ?? 0, cursor: true, x, y }); }
}


/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintPressFlashOp(run, d) {
  // Resolved DIGI_PRESS_GEOMETRY: the module carries child/anchor/mirror/rot
  // and the blend byte 4 (Digi_Press `mov r1,#4 / str r1,[sp,#0x1c]`
  // @0x651cc/0x65268/0x652cc → screen through the 565 blending leaf).
  const f = Number.isInteger(d.child) ? d : (/** @type {Record<string, any>} */ (DIGI_FLAG_FLASH))[d.digit];
  if (f && f.src) {
    const img = imgOf(run.assets, f.src, f.child ?? 0);
    if (img) {
      const ax = d.ox + (Number.isInteger(d.child) ? d.x : f.x);
      const ay = d.oy + (Number.isInteger(d.child) ? d.y : f.y);
      const [left, top] = applyAnchor(ax, ay, img.width, img.height, d.anchor ?? f.anchor);
      const how = effectBlit(run.ctx, img, { left, top, blend: d.blendMode ?? 4, alpha255: d.alpha255 ?? 0xff, mirror: d.mirror ?? f.mirror, rot: d.rot ?? f.rot });
      run.audit.images.push({ src: f.src, flash: d.digit ?? 'cell', x: left, y: top, blend: d.blendMode ?? 4, how });
    }
  }
}


/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintFingerOp(run, d) {
  // Resolved DIGI_FINGER_GEOMETRY: child = d%3, CENTER anchor, per-row
  // mirror/rot — row 1 mirrored, row 2 rotated 90°; blend 0xb
  // (Digi_Finger `mov r1,#0xb / str r1,[sp,#0x1c]` @0x6540c).
  const img = imgOf(run.assets, d.src, d.child ?? 0);
  if (img) {
    const [left, top] = applyAnchor(d.ox + d.x, d.oy + d.y, img.width, img.height, d.anchor ?? 0x12);
    const how = effectBlit(run.ctx, img, { left, top, blend: d.blendMode ?? 0x0b, alpha255: d.alpha255 ?? 0xff, mirror: d.mirror ?? 0x10, rot: d.rot === 0x5a ? 90 : (d.rot ?? 0) });
    run.audit.images.push({ src: d.src, child: d.child ?? 0, hint: true, x: left, y: top, blend: d.blendMode ?? 0x0b, how });
  }
}


/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintPopupPlanOp(run, d) {
  const postFn = typeof run.plan.onPostFamilyResult === 'function' ? run.plan.onPostFamilyResult : run.plan.env?.onPostFamilyResult;
  if (typeof postFn === 'function') postFn();
  paintPopupOp(run.ctx, d, run.assets, run.audit);
}


/**
 * @param {MiniRun} run
 * @param {any} icon
 * @returns {void}
 */
function paintHudIcon(run, icon) {
  const img = imgOf(run.assets, icon.src, icon.child ?? 0);
  if (!img) return; // host bank not loaded — degrades like the font
  // @0x42bf8: top icon y = 0x32 − the art's own height (rsb of the
  // u16 height word the loader stored at GF+4 @0x44ce8/0x4bfd8).
  const iy = icon.top ? ROP2_MINI_HUD.bandH - img.height : icon.y;
  const [x, y] = applyAnchor(icon.x, iy, img.width, img.height, icon.anchor);
  const alpha255 = icon.alpha255 ?? 0xff;
  if (alpha255 !== 0xff && canReadPixels(run.ctx)) {
    // The shared drawUI's fading blits: blend slot 0 + byte alpha
    // through the 565 blending leaf (@0x4bd48 bne) — the same exact
    // rasterizer as every other effect blit (effectBlit).
    effectBlit(run.ctx, img, { left: x, top: y, blend: 0, alpha255, mirror: icon.mirror ?? ROP2_MINI_HUD.iconMirrorTop, rot: 0 });
  } else {
    // alpha 255 is the native plain copy leaf (@0x4bd4c b #0x4afb4),
    // a drawImage; without pixel access the same blit is the audited
    // fallback (P2-MINI-HUD-FADE pins this lane). alphaFraction still
    // validates the icon's alpha field (invalid values throw).
    blitRop2Image(run.ctx, img, x, y, { flipV: icon.mirror === ROP2_MINI_HUD.iconMirrorBottom, alpha255: Math.round(alphaFraction(icon, 'rop2 minigame hud icon') * 255) });
  }
  run.ctx.globalAlpha = 1;
  run.audit.images.push({ src: icon.src, child: icon.child ?? 0, hud: true, x, y });
}


/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintHudOp(run, d) {
  // GameFrame_drawUI @0x42b0c (MiniGame_Render step 4 @0x686f0).
  if (d.skipped) return; // lcdH ≤ 300 @0x42b2c — drawUI paints nothing
  for (const bar of d.bars) {
    dmFillRectRGB(run.ctx, bar.x, bar.y, bar.w, bar.h, bar.rgb); // drawUI 0x42b60/0x42b7c DM_FillRectRGB
    run.audit.painted += 1;
  }
  for (const icon of d.icons) paintHudIcon(run, icon);
}


/**
 * @param {MiniRun} run
 * @returns {void}
 */
function paintTimingFailurePopup(run) {
  const popupOp = describeMiniPopup(
    'failure',
    run.plan.meta || describeSlot(run.plan.slot),
    run.plan.origin,
    run.plan.lcdW || MINIGAME_SCREEN.W,
    run.plan.texts?.entries || run.plan.env?.texts?.entries,
    Number.isInteger(run.plan.gameFrameCount) ? run.plan.gameFrameCount : (run.plan.state?.frameCount ?? 0)
  );
  paintPopupOp(run.ctx, popupOp, run.assets, run.audit);
}


/**
 * @param {MiniRun} run
 * @param {MiniDrawOp} d
 * @returns {void}
 */
function paintRoomTimerOp(run, d) {
  const preFn = typeof run.plan.onPreRoomTimer === 'function' ? run.plan.onPreRoomTimer : run.plan.env?.onPreRoomTimer;
  if (typeof preFn === 'function') {
    const freshRemainMs = preFn(d);
    if (Number.isFinite(freshRemainMs)) {
      d.cells = planTimerHud({
        readout: rop2TimerReadout(freshRemainMs),
        showY: d.showY ?? 20,
        lcdW: run.plan.lcdW ?? MINIGAME_SCREEN.W,
      });
    }
  }
  if (run.timingExpired) {
    paintTimingFailurePopup(run);
    run.failurePopupPainted = true;
    return;
  }
  // GameFrame_drawTimer(1) @0x45108 via MiniGame_Render @0x6879c..0x687a8:
  // the SAME eight i/IMG_TIMER cells the room HUD blits (planTimerHud).
  const strip = imgOf(run.assets, d.record, 0);
  for (const c of strip ? d.cells : []) {
    blitRop2Image(run.ctx, strip, Math.round(c.x), Math.round(c.y), { sx: c.srcX, sy: 0, sw: c.w, sh: c.h });
    run.audit.painted += 1;
  }
  if (d.cells.length) run.audit.text.push({ kind: 'roomTimer', cells: d.cells.length });
  // The expiry comparison 0x457c0/0x45824 uses the saved pre-digit
  // sample only after all eight GameFrame_drawTimer clips.
  run.plan.env?.onPostRoomTimer?.();
}


/**
 * @param {MiniRun} run
 * @param {MiniDrawOp[]} draws
 * @returns {void}
 */
function paintMinigameDraws(run, draws) {
  for (let i = 0; i < draws.length; i += 1) {
    const d = draws[i];
    if (Object.hasOwn(MINIGAME_OP_HANDLERS, d.op)) (/** @type {Record<string, any>} */ (MINIGAME_OP_HANDLERS))[d.op](run, d, i);
  }
}


/** Per-op painters for `paintRoP2Minigame`, dispatched by `d.op` (unknown
 *  ops fall through as no-ops, as the old switch's `default` did). */
const MINIGAME_OP_HANDLERS = Object.freeze({
  family: paintFamilyOp,
  familyTail: paintFamilyTailOp,
  blackFill: paintFillRectOp,
  fillRect: paintFillRectOp,
  rect: paintRectOp,
  strokeRect: paintStrokeRectOp,
  fillBlend: paintFillBlendOp,
  roundRect: paintRoundRectOp,
  wash: paintWashOp,
  roomBack: paintBackdropOp,
  imb: paintBackdropOp,
  image: paintImageOp,
  imageClip: paintClipOp,
  effectClip: paintClipOp,
  effectImage: paintEffectImageOp,
  sprite: paintSpriteOp,
  cursor: paintCursorOp,
  pressFlash: paintPressFlashOp,
  finger: paintFingerOp,
  popup: paintPopupPlanOp,
  hud: paintHudOp,
  roomTimer: paintRoomTimerOp,
});


/**
 * @param {any} ctx
 * @param {MiniPlan} plan
 * @param {MiniAssets} assets
 * @returns {Record<string, any>}
 */
export function paintRoP2Minigame(ctx, plan, assets) {
  const audit = { slot: plan.slot, family: plan.family, popup: plan.popup, origin: plan.origin, painted: 0, images: [], sprites: 0, text: [], placeholders: [] };
  ctx.save();
  ctx.globalAlpha = 1;
  /** @type {MiniRun} */
  const run = {
    ctx, plan, assets, audit,
    renderedDraws: new Map(),
    timingExpired: false,
    failurePopupPainted: false,
    timingSampledSecs: null,
    timingDigitsRemaining: 0,
    paintDraws: null,
  };
  run.paintDraws = (/** @type {any} */ draws) => paintMinigameDraws(run, draws);
  paintMinigameDraws(run, plan.draws);
  // Retain the actual emitted operations for inspection/replay after painting.
  // Replace deferred nodes only after iteration, so no operation paints twice.
  if (run.renderedDraws.size) plan.draws = plan.draws.flatMap((/** @type {any} */ draw) => run.renderedDraws.get(draw) ?? [draw]);
  if (run.timingExpired && !run.failurePopupPainted) paintTimingFailurePopup(run);
  const postFn = typeof plan.onPostFamilyResult === 'function' ? plan.onPostFamilyResult : plan.env?.onPostFamilyResult;
  if (typeof postFn === 'function') postFn();
  ctx.restore();
  return audit;
}
