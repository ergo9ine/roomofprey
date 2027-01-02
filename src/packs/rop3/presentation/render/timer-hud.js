// @ts-check
/* GAME-PACK 3 (RoP3) chapter-countdown HUD strip — `GameFrame_drawTimer
 *  @0x5129c`'s paint block (@0x51430) and its shared digit format, modelled
 *  word-by-word in `.analysis/rop3/timer-hud-build.md`.
 *
 *  THE GATE (which cells decide the strip is painted — every one of these is
 *  a read of a VM cell, never a guess):
 *    frame+0x10 (chapter limit u64): `orrs/moveq r2,#1 @0x51400-@0x51404`
 *      -> limit 0 never paints;
 *    frame+0x58 selector (`GameFrame_RTimerOn @0x4fe5c` `strb #1 @0x4fe74`,
 *      i.e. vm `game.rTimerOn`): chapter pass checks frame+0x29 (`style`,
 *      TimerOn @0x501d8; the op31 handler NORMALIZES the operand —
 *      `cmp r2,#1 / movne r2,#0 / moveq r2,#1 @0x45ba8-@0x45bb0`, so the
 *      cell byte is 1 only for style == 1); R pass skips it and paints on
 *      the loaded byte alone — style 0 is the SILENT chapter clock;
 *    `_cTimerImage @0xbcbb0` record pointer (GOT+0x5d4, `ldr r3,[r3]; cmp;
 *      beq @0x51304-@0x5130c`): the bank (i/MGR_TIMER, `Gbm_CreateGbmData
 *      @0x5a7ac` tail from TimerOn-style!=0 @0x50200-@0x50214 / RTimerOn
 *      @0x4fec4) must exist — port-side it is SERVED (manifest rec 110,
 *      children 50x21 + 99x14) and a missing child fails closed BY NAME;
 *    the poll arg (@0x5132c `cmp fp,#0`/`bne @0x51330`) gates the ALARM
 *      (@0x51334) and EXPIRY (@0x51c34/@0x51ccc) ONLY — the paint block is
 *      ABOVE it, so the strip paints every room-idle frame AND every
 *      minigame PLAY frame (the @0x7dff4 tail). Contexts whose frame is not
 *      the room's (dialogue/select/popup owned by EventMgr, menus host-
 *      enforced like the A4 pins) call no painter at all; that suppression
 *      lives in `core/clock-strip.js` (`rop3ClockStripRead`) as `wait`.
 *
 *  THE STRIP (all DEVICE-DERIVED anchors, never baked): x = (s16)CX (plate,
 *  `_lcdG+0x48`), digits from `CX-0x22` (@0x515a0 `sub ip,ip,#0x22`), y =
 *  `Map_getDPY @0x72408` (the room display-Y the reader passes as
 *  `lcd.dpy`). Format MM : SS : CC — minutes EXCLUDING the (never-painted)
 *  hours, centiseconds floor(ms/10); cell width T = strip width / 11 (magic
 *  `0x2e8ba2e9 @0x51560`, 99 -> 9), digit cell = the digit value, COLON =
 *  cell 10 (crop `10*T` @0x51830-4), x advances +T per digit and +7 after a
 *  colon (`add r3,ip,#7 @0x518f8/@0x51b08`) — the 8 cells span 68 px,
 *  centred on CX. No blink, no colour shift (the only conditional in the
 *  block is the `movlt #0` clamp @0x5165c: a frozen/overspent clock draws
 *  00:00:00 on its last frame).
 *
 *  ORIGINAL BUG (S06-14): the puzzle PLAY arm calls drawTimer(1) before the
 *  expiry test, so a past-due clock draws signed (negative) cell crops; the
 *  port reproduces that instead of clamping the displayed time to zero.
 *
 *  EFFECT VS STATE IS DECIDED BY THE READER: `rop3ClockStripRead`
 *  (`core/clock-strip.js`) picks the
 *  clock cell the native selector points at (rTimer when `game.rTimerOn`,
 *  chapter otherwise) and derives remainingMs = limitMs - elapsedMs per
 *  frame — never stored. `frames` (a MainFrame twin at the 50 ms VM tick)
 *  is accepted where the host counts frames instead of milliseconds.
 */

import { applyAnchor } from '../../../../platform/primitives/anchors.js'; // [p3-G2] plate pass anchors (desc+0x30 words 0x21/9)
import { fbClipBounds565 } from '../../../../platform/primitives/rgb565.js';
import { hasFbBlit } from './rop3-draw.js';
import { rop3BlendTableValue } from './prim565.js';
import { applyRoP3Patch } from '../../domain/patches/policy.js';
import { ROP3_CLOCK_STRIP_ALARM_THRESHOLD, ROP3_CLOCK_STRIP_SUPPRESSED_WAITS } from '../../domain/clock-strip.js';

/* The bank drawTimer blits (symbol + GOT: `_cTimerImage @0xbcbb0` =
 *  GOT+0x5d4), the manifest entry that serves it, and the geometry words.
 *  stripWidth/stripHeight are RECORD art dimensions (manifest-pinned), not
 *  device values. */
export const /** @type {any} */ ROP3_TIMER_HUD = Object.freeze({
  record: 'i/MGR_TIMER',
  recordIndex: 110, // public/assets3/manifest.json, sha256 ae9b50fcd30ed5cf...
  plateChild: 0, //   50x21, drawn twice per frame
  stripChild: 1, //   99x14 digit+colon strip
  stripWidth: 99,
  stripHeight: 14,
  cells: 11, // T = stripWidth / 11 (@0x51560 magic; 99 -> 9)
  colonCell: 10, // crop 10*T (@0x51830-@0x51838)
  colonAdvance: 7, // x += 7 after each colon (@0x518f8 / @0x51b08)
  xOff: 0x22, // x0 = CX - 0x22 (@0x515a0)
  platePasses: Object.freeze([
    Object.freeze({ mode: 0x10, code: 0x21, cite: 'bl GM_DrawEffect @0x5bfd0 @0x514e8 (desc+0x14=0x10, desc+0x30=0x21)' }),
    Object.freeze({ mode: 0x08, code: 0x09, cite: 'bl GM_DrawEffect @0x5bfd0 @0x5154c (desc+0x14=8, desc+0x30=9)' }),
  ]),
  alpha: 0xff, // desc+0x28 = 0xff @0x51484 (full opacity both layers)
  scalePercent: 100, // sl = 0x64 @0x51454 -> desc+0x1c/0x20 = 100/100
  alarmThreshold: ROP3_CLOCK_STRIP_ALARM_THRESHOLD, // tick seconds * 1000 (@0x5134c mov r2,#0x3e8)
  /* Contexts whose frame the room does NOT own (EventMgr draws instead of
   *  GameFrame_Render @0x51e00, so drawTimer never runs): the port's seam
   *  mirrors that suppression. 'minigame' is NOT in the set — the @0x7dff4
   *  tail polls drawTimer(1) and the paint block sits ABOVE the arg gate. */
  suppressedWaits: ROP3_CLOCK_STRIP_SUPPRESSED_WAITS,
});

const reqInt = (/** @type {any} */ v, /** @type {any} */ what) => {
  if (!Number.isInteger(v)) throw new RangeError(`rop3 clock strip: ${what} must be an integer, got ${String(v)}`);
};

/* Split a remaining-time (ms) into the painted MM : SS : CC digits —
 *  the @0x9ccc8 ldivmod chain: hours are divided out (@0x5159c) and never
 *  painted, minutes = (rem % 3600000)/60000, seconds = (rem % 60000)/1000,
 *  centiseconds = (rem % 1000)/10, everything clamped at 0 (the @0x5165c
 *  movlt arm of the block). */
export function rop3ClockDigits(/** @type {any} */ remainingMs, /** @type {any} */ policy = null) {
  reqInt(remainingMs, 'remainingMs');
  // ORIGINAL-BUG P3-S06-14: GameFrame_drawTimer's __aeabi_ldivmod chain keeps
  // SIGNED minutes/seconds when the argument-1 puzzle clock runs past zero;
  // only the residual centiseconds are clamped (movlt #0 @0x5165c). The
  // negative cells reach GM_CalcClipLCD as negative source crops.
  let rem = remainingMs;
  if (rem < 0 && applyRoP3Patch(policy, 'ROP3-B24', 'timerhud:clampZero', { remainingMs })) rem = 0;
  const hours = Math.trunc(rem / 3600000);
  rem -= hours * 3600000;
  const minutes = Math.trunc(rem / 60000);
  rem -= minutes * 60000;
  const seconds = Math.trunc(rem / 1000);
  rem -= seconds * 1000;
  let centis = Math.trunc(rem / 10);
  if (centis < 0) centis = 0; // @0x51650-0x51660 movlt r0,#0
  return Object.freeze({
    minTens: Math.trunc(minutes / 10) || 0, minOnes: (minutes % 10) || 0,
    secTens: Math.trunc(seconds / 10) || 0, secOnes: (seconds % 10) || 0,
    csTens: Math.trunc(centis / 10) || 0, csOnes: (centis % 10) || 0,
  });
}

/*
 * `planRoP3TimerHud({lcd, remainingMs|frames, alarm, visible})` -> the
 * positioned glyph ops for ONE poll. `lcd` carries the LIVE display words
 * (_lcdG convention: {CX, CY, W, H}) plus the room display-Y the native
 * reads through `Map_getDPY @0x72408` as `dpy` (default 0). Exactly one of
 * remainingMs / frames (50 ms VM-tick twin) is required. Returns
 * { visible, alarm, mode-less ops } with:
 *   plate: the GM_DrawEffect pass pair at x=CX — [p3-G2] pass 1 (mode 0x10,
 *     code 0x21) lands the plate at [CX-50..CX], pass 2 (mode 8 = H-mirror,
 *     code 9) mirrors it at [CX..CX+50] (@0x514e8/@0x5154c): one ~100 px
 *     plate straddling CX under the CX-0x22 digit chain,
 *   glyphs: the 8 strip cells MM:SS:CC at x = CX-0x22 + k*(T or 7), each
 *     {cell, digit, cropX=cell*T, x, y=dpy, w=T, h=14}.
 * Invisible plans return a ZERO-op plan (never "hidden by empty art").
 */
export function planRoP3TimerHud(/** @type {any} */ { lcd, remainingMs = null, frames = null, alarm = false, visible = false, policy = null } = {}) {
  if (!lcd || typeof lcd !== 'object') throw new TypeError('rop3 clock strip: planRoP3TimerHud needs the live lcd');
  reqInt(lcd.CX, 'lcd.CX');
  reqInt(lcd.CY, 'lcd.CY');
  reqInt(lcd.W, 'lcd.W');
  reqInt(lcd.H, 'lcd.H');
  const dpy = lcd.dpy === undefined ? 0 : lcd.dpy;
  reqInt(dpy, 'lcd.dpy');
  const hasMs = remainingMs !== null && remainingMs !== undefined;
  const hasFrames = frames !== null && frames !== undefined;
  if (hasMs === hasFrames) {
    throw new TypeError('rop3 clock strip: pass EXACTLY ONE of remainingMs / frames');
  }
  let ms;
  if (hasMs) {
    if (!Number.isInteger(remainingMs)) throw new RangeError(`rop3 clock strip: remainingMs must be an integer, got ${String(remainingMs)}`);
    ms = remainingMs; // signed: see rop3ClockDigits (puzzle PLAY arm)
  } else {
    if (!Number.isInteger(frames) || frames < 0) throw new RangeError(`rop3 clock strip: frames must be a non-negative integer, got ${String(frames)}`);
    ms = frames * 50; // ROP3_TICK_MS twin; the native poll runs once per rendered frame
  }
  const hud = ROP3_TIMER_HUD;
  const T = Math.trunc(hud.stripWidth / hud.cells); // @0x51560 magic: 99/11 = 9
  const /** @type {any} */ out = {
    visible: visible === true,
    alarm: alarm === true,
    remainingMs: ms,
    cx: lcd.CX,
    dpy,
    cellWidth: T,
    stripWidth: hud.stripWidth,
    stripHeight: hud.stripHeight,
    plate: null,
    glyphs: Object.freeze([]),
  };
  if (!out.visible) return Object.freeze(out);
  out.plate = Object.freeze({
    record: hud.record,
    child: hud.plateChild,
    x: lcd.CX, // r1 = (s16)CX @0x514e0/@0x5153c
    y: dpy, //  r2 = (s16)Map_getDPY [sp,#0x64] @0x514d4
    passes: hud.platePasses,
  });
  const digits = rop3ClockDigits(ms, policy);
  const /** @type {any} */ sequence = Object.freeze([
    { kind: 'digit', cell: digits.minTens }, { kind: 'digit', cell: digits.minOnes },
    { kind: 'colon', cell: hud.colonCell },
    { kind: 'digit', cell: digits.secTens }, { kind: 'digit', cell: digits.secOnes },
    { kind: 'colon', cell: hud.colonCell },
    { kind: 'digit', cell: digits.csTens }, { kind: 'digit', cell: digits.csOnes },
  ]);
  // the @0x518f8/@0x51b08 chain: +T after each digit, +7 after each colon
  const /** @type {any} */ advances = Object.freeze([T, T, hud.colonAdvance, T, T, hud.colonAdvance, T]);
  const /** @type {any} */ glyphs = [];
  let x = lcd.CX - hud.xOff; // @0x515a0 sub ip,ip,#0x22
  for (let i = 0; i < sequence.length; i += 1) {
    const g = sequence[i];
    glyphs.push(Object.freeze({
      kind: g.kind,
      record: hud.record,
      child: hud.stripChild,
      cell: g.cell, // digit value; 10 = the colon cell
      cropX: g.cell * T, // desc+0x1c = cell*T (@0x51704 chain)
      x,
      y: dpy,
      w: T,
      h: hud.stripHeight, // desc+0 = Gbm_getHeight(global,1) @0x51590
      digit: g.kind === 'digit' ? g.cell : null,
    }));
    x += i < advances.length ? advances[i] : 0;
  }
  return Object.freeze({ ...out, glyphs: Object.freeze(glyphs) });
}

/** Decoded source pixels: pure `Image565` word/alpha arrays (zero DOM),
 *  else browser canvases via a temp; test doubles carry `.px` directly. */
const timerSrcCache = new WeakMap();

/* Pure `Image565` source entry (zero DOM/canvas). The 99x14 strip is
 *  padded to stride 100 with word 0 / alpha 0 at column 99, so a
 *  negative-`sx` crop wraps into the preceding row exactly like the
 *  native `GM_DrawImageBlendingClip565 @0x60900`. */
function image565TimerSource(/** @type {any} */ img, /** @type {any} */ w, /** @type {any} */ h) {
  if (w === 99 && h === 14) {
    const stride = 100;
    const words = new Uint16Array(stride * h);
    const alpha = new Uint8Array(stride * h);
    for (let r = 0; r < h; r += 1) {
      words.set(img.words.subarray(r * w, r * w + w), r * stride);
      alpha.set(img.alpha.subarray(r * w, r * w + w), r * stride);
    }
    return { w, h, stride, words, alpha };
  }
  return { w, h, stride: w, words: img.words, alpha: img.alpha };
}

/** Legacy RGBA source entry (`img.px`, else a temp-canvas readback). */
function canvasTimerSource(/** @type {any} */ img, /** @type {any} */ w, /** @type {any} */ h) {
  let rawPx = img.px;
  if (!rawPx) {
    if (typeof document === 'undefined') {
      throw new Error('rop3 clock strip: the 565 leaf needs source pixels (no document for the temp canvas)');
    }
    const temp = document.createElement('canvas');
    temp.width = w; temp.height = h;
    const /** @type {any} */ tctx = temp.getContext('2d', { willReadFrequently: true });
    tctx.drawImage(img, 0, 0);
    const data = tctx.getImageData(0, 0, w, h);
    rawPx = data.data;
  }
  // GM_DrawImageBlendingClip565 @0x60900-0x60934 rounds odd 4-bit widths up:
  // the width-99 timer strip has 50 packed bytes (100 nibbles) per row.
  // The stored pad nibble (low nibble of byte 49 of every row) is 0 = palette index 0
  // = transparent color key 0xf81f. Zero-initialized Uint8ClampedArray keeps column 99 at alpha 0.
  if (w === 99 && h === 14) {
    const stride = 100;
    const paddedPx = new Uint8ClampedArray(stride * h * 4);
    for (let r = 0; r < h; r += 1) {
      const srcOff = r * w * 4;
      const dstOff = r * stride * 4;
      paddedPx.set(rawPx.subarray(srcOff, srcOff + w * 4), dstOff);
    }
    return { w, h, stride, px: paddedPx };
  }
  return { w, h, stride: w, px: rawPx };
}

function timerSourcePixels(/** @type {any} */ img) {
  let hit = timerSrcCache.get(img);
  if (!hit) {
    const w = img.width ?? img.w;
    const h = img.height ?? img.h;
    hit = (img?.words instanceof Uint16Array && img?.alpha instanceof Uint8Array)
      ? image565TimerSource(img, w, h)
      : canvasTimerSource(img, w, h);
    timerSrcCache.set(img, hit);
  }
  return hit;
}

const up5 = (/** @type {any} */ v) => ((v << 3) | (v >> 2)) & 0xff;
const up6 = (/** @type {any} */ v) => ((v << 2) | (v >> 4)) & 0xff;

/** Intersect the dest rect `(dx,dy,w,h)` with device bounds. */
function clippedDestRect(/** @type {any} */ bx0, /** @type {any} */ by0, /** @type {any} */ bx1, /** @type {any} */ by1, /** @type {any} */ req) {
  const x0 = Math.max(bx0, req.dx); const y0 = Math.max(by0, req.dy);
  const x1 = Math.min(bx1, req.dx + req.w); const y1 = Math.min(by1, req.dy + req.h);
  return [x0, y0, x1, y1];
}

/* Contiguous native source word index for dest offset `(u,v)`, or -1.
 *  A negative `su` is NOT clamped — it lands in the preceding row of the
 *  same map (ORIGINAL-BUG S06-14); stride 100 for the 99-wide strip keeps
 *  column 99 transparent (`GM_DrawImageBlendingClip565 @0x60900`). */
function sourceWordIndex(/** @type {any} */ src, /** @type {any} */ req, /** @type {any} */ u, /** @type {any} */ v) {
  const sv = req.sy + v;
  if (sv < 0 || sv >= src.h) return -1;
  const su = req.mirrorX ? src.w - 1 - (req.sx + u) : req.sx + u;
  const stride = src.stride ?? src.w;
  const siWord = sv * stride + su;
  if (siWord < 0 || siWord >= stride * src.h) return -1;
  return siWord;
}

/** Framebuffer clip bounds, falling back to canvas dims when `fb` omits them. */
function fbDestBounds(/** @type {any} */ ctx, /** @type {any} */ fb) {
  const bounds = fbClipBounds565(fb);
  if (Number.isFinite(bounds[2]) && Number.isFinite(bounds[3])) return bounds;
  const w = fb.width ?? ctx.canvas?.width ?? 0;
  const h = fb.height ?? ctx.canvas?.height ?? 0;
  return fbClipBounds565({ width: w, height: h, clip: fb.clip });
}

/** Direct `ctx.fb.words` blend from an `Image565` source (zero canvas traffic). */
function blitFbFromWords(/** @type {any} */ ctx, /** @type {any} */ src, /** @type {any} */ req) {
  const fb = ctx.fb;
  const [cx0, cy0, cx1, cy1] = fbDestBounds(ctx, fb);
  const dstW = fb.width ?? ctx.canvas?.width ?? cx1;
  const [x0, y0, x1, y1] = clippedDestRect(cx0, cy0, cx1, cy1, req);
  if (x1 <= x0 || y1 <= y0) return { status: 'clipped-out', pixels: 0 };
  let written = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const siWord = sourceWordIndex(src, req, x - req.dx, y - req.dy);
      if (siWord < 0) continue;
      if (src.alpha[siWord] === 0 || src.words[siWord] === 0) continue;
      const swd = src.words[siWord];
      const dwd = fb.words[y * dstW + x];
      const /** @type {any} */ tR = rop3BlendTableValue(req.mode, (swd >> 11) & 0x1f, (dwd >> 11) & 0x1f);
      const /** @type {any} */ tG = rop3BlendTableValue(req.mode, ((swd >> 5) & 0x3f) >> 1, ((dwd >> 5) & 0x3f) >> 1);
      const /** @type {any} */ tB = rop3BlendTableValue(req.mode, swd & 0x1f, dwd & 0x1f);
      fb.words[y * dstW + x] = ((tR << 11) | ((tG << 6) & 0x7e0) | (tB & 0x1f)) & 0xffff;
      written += 1;
    }
  }
  if (written > 0) fb.markDirty?.();
  return { status: 'exact', pixels: written };
}

/** Direct `ctx.fb.words` blend from a legacy RGBA (`src.px`) source. */
function blitFbFromPx(/** @type {any} */ ctx, /** @type {any} */ src, /** @type {any} */ req) {
  const fb = ctx.fb;
  const sp = src.px;
  const [cx0, cy0, cx1, cy1] = fbDestBounds(ctx, fb);
  const dstW = fb.width ?? ctx.canvas?.width ?? cx1;
  const [x0, y0, x1, y1] = clippedDestRect(cx0, cy0, cx1, cy1, req);
  if (x1 <= x0 || y1 <= y0) return { status: 'clipped-out', pixels: 0 };
  let written = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const siWord = sourceWordIndex(src, req, x - req.dx, y - req.dy);
      if (siWord < 0) continue;
      const si = siWord * 4;
      if (sp[si + 3] === 0) continue;
      const sr = sp[si]; const sg = sp[si + 1]; const sb = sp[si + 2];
      if ((((sr >> 3) << 11) | ((sg >> 2) << 5) | (sb >> 3)) === 0) continue;
      const dwd = fb.words[y * dstW + x];
      const /** @type {any} */ tR = rop3BlendTableValue(req.mode, sr >> 3, (dwd >> 11) & 0x1f);
      const /** @type {any} */ tG = rop3BlendTableValue(req.mode, (sg >> 2) >> 1, ((dwd >> 5) & 0x3f) >> 1);
      const /** @type {any} */ tB = rop3BlendTableValue(req.mode, sb >> 3, dwd & 0x1f);
      fb.words[y * dstW + x] = ((tR << 11) | ((tG << 6) & 0x7e0) | (tB & 0x1f)) & 0xffff;
      written += 1;
    }
  }
  if (written > 0) fb.markDirty?.();
  return { status: 'exact', pixels: written };
}

/** Canvas2D `getImageData` blend from an `Image565` source. */
function blitCanvasFromWords(/** @type {any} */ ctx, /** @type {any} */ src, /** @type {any} */ req) {
  const [x0, y0, x1, y1] = clippedDestRect(0, 0, ctx.canvas.width, ctx.canvas.height, req);
  if (x1 <= x0 || y1 <= y0) return { status: 'clipped-out', pixels: 0 };
  if (typeof ctx.getImageData !== 'function' || typeof ctx.putImageData !== 'function') {
    return { status: 'fallback', pixels: 0 };
  }
  const dst = ctx.getImageData(x0, y0, x1 - x0, y1 - y0);
  const dp = dst.data;
  let written = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const siWord = sourceWordIndex(src, req, x - req.dx, y - req.dy);
      if (siWord < 0) continue;
      if (src.alpha[siWord] === 0 || src.words[siWord] === 0) continue;
      const swd = src.words[siWord];
      const di = ((y - y0) * (x1 - x0) + (x - x0)) * 4;
      const dr = dp[di]; const dg = dp[di + 1]; const db = dp[di + 2];
      const /** @type {any} */ tR = rop3BlendTableValue(req.mode, (swd >> 11) & 0x1f, dr >> 3);
      const /** @type {any} */ tG = rop3BlendTableValue(req.mode, ((swd >> 5) & 0x3f) >> 1, (dg >> 2) >> 1);
      const /** @type {any} */ tB = rop3BlendTableValue(req.mode, swd & 0x1f, db >> 3);
      const word = ((tR << 11) | ((tG << 6) & 0x7e0) | (tB & 0x1f)) & 0xffff;
      dp[di] = up5((word >> 11) & 0x1f);
      dp[di + 1] = up6((word >> 5) & 0x3f);
      dp[di + 2] = up5(word & 0x1f);
      dp[di + 3] = 255;
      written += 1;
    }
  }
  ctx.putImageData(dst, x0, y0);
  return { status: 'exact', pixels: written };
}

/** Canvas2D `getImageData` blend from a legacy RGBA (`src.px`) source. */
function blitCanvasFromPx(/** @type {any} */ ctx, /** @type {any} */ src, /** @type {any} */ req) {
  const sp = src.px;
  const [x0, y0, x1, y1] = clippedDestRect(0, 0, ctx.canvas.width, ctx.canvas.height, req);
  if (x1 <= x0 || y1 <= y0) return { status: 'clipped-out', pixels: 0 };
  if (typeof ctx.getImageData !== 'function' || typeof ctx.putImageData !== 'function') {
    return { status: 'fallback', pixels: 0 };
  }
  const dst = ctx.getImageData(x0, y0, x1 - x0, y1 - y0);
  const dp = dst.data;
  let written = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const siWord = sourceWordIndex(src, req, x - req.dx, y - req.dy);
      if (siWord < 0) continue;
      const si = siWord * 4;
      if (sp[si + 3] === 0) continue; // staged transparency marker
      const sr = sp[si]; const sg = sp[si + 1]; const sb = sp[si + 2];
      if ((((sr >> 3) << 11) | ((sg >> 2) << 5) | (sb >> 3)) === 0) continue; // native zero-skip
      const di = ((y - y0) * (x1 - x0) + (x - x0)) * 4;
      const dr = dp[di]; const dg = dp[di + 1]; const db = dp[di + 2];
      const /** @type {any} */ tR = rop3BlendTableValue(req.mode, sr >> 3, dr >> 3);
      const /** @type {any} */ tG = rop3BlendTableValue(req.mode, (sg >> 2) >> 1, (dg >> 2) >> 1);
      const /** @type {any} */ tB = rop3BlendTableValue(req.mode, sb >> 3, db >> 3);
      const word = ((tR << 11) | ((tG << 6) & 0x7e0) | (tB & 0x1f)) & 0xffff;
      dp[di] = up5((word >> 11) & 0x1f);
      dp[di + 1] = up6((word >> 5) & 0x3f);
      dp[di + 2] = up5(word & 0x1f);
      dp[di + 3] = 255;
      written += 1;
    }
  }
  ctx.putImageData(dst, x0, y0);
  return { status: 'exact', pixels: written };
}

/* GM_DrawImageBlendingClip565 @0x607b0, 565 leaf: crop (sx,sy,w,h) of the
 *  source map to (dx,dy), blend slot `mode` through DM_SetBlendingTable565
 *  with alpha 0xff (the timer descriptors' +0x28 word). The source index is
 *  the native contiguous map index `sy*width + sx`; a NEGATIVE sx is NOT
 *  clamped — it reads the tail of the preceding source row (the ORIGINAL-BUG
 *  S06-14 render), which is why Canvas drawImage (which clips it away) cannot
 *  stand in for this leaf. Source pixels are skipped when the staged alpha is
 *  0 or the packed 565 word is 0, like the other pack-3 leaves. Direct
 *  `ctx.fb.words` destinations blend without canvas readback; Canvas2D
 *  destinations keep the `getImageData`/`putImageData` leaf. */
function blitClip565(/** @type {any} */ ctx, /** @type {any} */ img, /** @type {any} */ req) {
  const src = timerSourcePixels(img);
  if (ctx?.fb?.words instanceof Uint16Array) {
    return src.words instanceof Uint16Array ? blitFbFromWords(ctx, src, req) : blitFbFromPx(ctx, src, req);
  }
  return src.words instanceof Uint16Array ? blitCanvasFromWords(ctx, src, req) : blitCanvasFromPx(ctx, src, req);
}

/** `{w,h}` of a bank child (`width`/`height` or `w`/`h` doubles). */
const dimsOf = (/** @type {any} */ img) => ({
  w: img?.width ?? img?.w ?? 0,
  h: img?.height ?? img?.h ?? 0,
});

/** Paint one plan onto the 2D context: plate (twice) + the 8 strip cells
 *  cropped at cropX from the served digit strip. Bank children resolve in
 *  MANIFEST ORDER (`assets.banks['i/MGR_TIMER']` or the bare array, the pack
 *  convention from paintRoP3HudBand). A missing RECORD throws by name (fail
 *  closed); a missing CHILD joins `missing` as `i/MGR_TIMER[n]` and its op
 *  is skipped — never remapped, never invented. Foreign-sized strip art is
 *  refused by name too (the cells are cropped AT T from it; wrong width =
 *  wrong digits). Returns { visible, painted, images, missing }. */
export function paintRoP3TimerHud(/** @type {any} */ ctx, /** @type {any} */ plan, /** @type {any} */ assets = {}) {
  if (!plan) throw new TypeError('rop3 clock strip: paint needs a plan');
  if (!plan.visible) return Object.freeze({ visible: false, painted: 0, images: Object.freeze([]), missing: Object.freeze([]) });
  if (!ctx || (!hasFbBlit(ctx) && typeof ctx.drawImage !== 'function')) {
    throw new TypeError('rop3 clock strip paint: a 2D context is required');
  }
  const hud = ROP3_TIMER_HUD;
  const banks = assets?.banks ?? assets ?? {};
  const bank = banks[hud.record];
  if (!bank) throw new Error(`rop3 clock strip paint: ${hud.record} missing (fail closed)`);
  const list = Array.isArray(bank) ? bank : [bank];
  const plate = list[hud.plateChild] ?? null;
  const strip = list[hud.stripChild] ?? null;
  const plateDim = dimsOf(plate);
  const stripDim = dimsOf(strip);
  const /** @type {any} */ missing = [];
  const /** @type {any} */ images = [];
  let painted = 0;
  // GameFrame_drawTimer stores blend=3 in BOTH plate descriptors @0x51498/
  // @0x5151c and blend=4 in every digit/colon GM_DrawEffectClip descriptor
  // @0x5172c onward. GM_DrawEffect/GM_DrawEffectClip forward those to the
  // pack-3 blending leaves (GM_DrawImageBlendingRotateClip @0x5b27c), i.e.
  // table mode 3 = multiply for the plate halves and mode 4 = screen for the
  // glyphs, both at alpha 255 — not an ordinary source-over blit.
  const /** @type {any} */ blendFor = { plate: 3, glyph: 4 };
  if (!plate) {
    missing.push(`${hud.record}[${hud.plateChild}]`);
  } else {
    // [p3-G2] audit timer-plate-passes-not-mirrored: the two GM_DrawEffect
    // passes are NOT identical top-left blits. Pass 1 runs with desc+0x14 =
    // 0x10 (plain, @0x5146c-0x51470) and desc+0x30 = 0x21 RIGHT|TOP
    // (@0x51474-0x51478) -> applyAnchor puts the 50x21 plate at
    // [CX-50..CX]; pass 2 runs with desc+0x14 = 8 (H-MIRROR, @0x514ec-
    // 0x514f0) and desc+0x30 = 9 LEFT|TOP (@0x51508-0x51520) -> [CX..CX+50]
    // mirrored — the mirrored pair forms the ONE ~100 px plate straddling CX
    // that the CX-0x22..+0x34 digit chain rides (@0x515a0). Execute the
    // recorded words: anchor = applyAnchor(code), mirror = (mode & 8).
    for (const pass of plan.plate.passes) {
      const [left, top] = applyAnchor(plan.plate.x, plan.plate.y, plateDim.w, plateDim.h, pass.code);
      const rx = Math.round(left); const ry = Math.round(top);
      const res = blitClip565(ctx, plate, {
        sx: 0, sy: 0, w: plateDim.w, h: plateDim.h, dx: rx, dy: ry,
        mode: blendFor.plate, mirrorX: (pass.mode & 8) !== 0,
      });
      painted += 1;
      images.push({
        record: hud.record, child: hud.plateChild, x: rx, y: ry,
        mode: pass.mode, code: pass.code, mirror: (pass.mode & 8) !== 0,
        w: plateDim.w, h: plateDim.h, blend: blendFor.plate, via: res.status, pixels: res.pixels,
      });
    }
  }
  if (!strip) {
    missing.push(`${hud.record}[${hud.stripChild}]`);
  } else if (stripDim.w !== plan.stripWidth || stripDim.h !== plan.stripHeight) {
    missing.push(`${hud.record}[${hud.stripChild}]@${stripDim.w}x${stripDim.h}`);
  } else {
    for (const g of plan.glyphs) {
      const res = blitClip565(ctx, strip, {
        sx: g.cropX, sy: 0, w: g.w, h: g.h, dx: g.x, dy: g.y,
        mode: blendFor.glyph, mirrorX: false,
      });
      painted += 1;
      images.push({
        record: hud.record, child: hud.stripChild, kind: g.kind, cell: g.cell, cropX: g.cropX,
        srcX: g.cropX, srcY: 0, x: g.x, y: g.y, w: g.w, h: g.h,
        blend: blendFor.glyph, via: res.status, pixels: res.pixels,
      });
    }
  }
  return Object.freeze({ visible: true, painted, images: Object.freeze(images), missing: Object.freeze(missing) });
}
