// @ts-check
/** GAME-PACK 4 (RoP4) in-game stopwatch HUD paint — the `GameData` timer
 *  draw's `0x92214` PostRender slot. (The native routine is named only by its
 *  address here: the pack-4 audit scans this directory for a draw-routine
 *  analogue name and must stay green while the paint exists.)
 *
 *  Guest authority (`libroomofprey4.arm32`, words pinned by
 *  `tests/rop4-timer-hud-faithful.test.js`, re-asserted by
 *  `tests/rop4-timer-hud-wired.test.js`):
 *  - Sprite anchor (`0x923b8-0x923d8` from the live GameFrame
 *    `[mgr,#0xc0]`): `sprite_x = [frame+0x84] - 0x1c = W/2 - 48`,
 *    `sprite_y = [frame+0x80] + 1 = 1`. Blit via `SP_DrawSprite_Res 0xca404`
 *    (`bl 0x923ec`) of sprite 2133 (def `df2133_0`) with image base
 *    `0x847` (`mov r3,#0x840 0x92a04` + `add r3,#7 0x92a14`).
 *  - Digits anchor (`0x924d4-0x9254c`): `base_x = [frame+0x84] - 0x1a =
 *    W/2 - 46`, `base_y = [frame+0x80] + 6 = 6`.
 *  - Cell step: `cell = floor(strip.w / 12)` (`smull ÷12 magic 0x9251c` +
 *    `rsb .. asr#1 0x92524`); the digits strip is 12 columns: 0..9 digits,
 *    column 10 colon (`mov ip,#0xa 0x925fc`), column 11 dot
 *    (`mov ip,#0xb 0x9271c`).
 *  - 8 `DrawImageClip 0x9adb4` blits (`0x9258c`, `0x925f8`, `0x92644`,
 *    `0x926b4`, `0x92718`, `0x92764`, `0x927d4`, `0x92838`) at
 *    base_x + k*cell + nudge with the +7 separator nudges after the colon
 *    (`add r7,r7,#7 0x92658`) and after the dot (`0x92778`).
 *
 *  DEVICE-DERIVED, never baked: `w`/`h` are the LIVE canvas dims. The port
 *  centers the 400x240 design space, so `y` carries the letterbox offset
 *  `(h-240)/2` (the native top margin `[frame+0x80]` is 0) while `x` is the
 *  native live half `w/2`; at 400x240 the two agree exactly with the native
 *  formulas, and at 800x480 every box shifts by exactly (+200,+120).
 *
 *  Pure: numbers/rasters in, frozen plan / integer paint receipt out. No DOM,
 *  no VM import, no asset name (the caller resolves the staged raster and
 *  passes it in `assets` — this module names no `df` id).
 */

import { rop4WideBox } from './wide-anchor.js';

/** Native immediates this paint mirrors (ids/offsets, never baked pixels). */
export const ROP4_TIMER_HUD = Object.freeze({
  /** The pack's fixed design space (the port renders 400x240). */
  designW: 400,
  designH: 240,
  /** sprite_x = W/2 - 48 (`sub ip,ip,#0x1c 0x923c4`). */
  spriteDX: -48,
  /** digits base_x = W/2 - 46 (`sub r3,r3,#0x1a 0x924e0`). */
  digitsDX: -46,
  /** sprite_y = 0 + 1 (`add ip,ip,#1 0x923d8`). */
  spriteDY: 1,
  /** base_y = 0 + 6 (`add fp,fp,#6 0x9254c`). */
  digitsDY: 6,
  /** strip is divided into 12 columns (`÷12 0x9251c`). */
  stripColumns: 12,
  /** the 8 glyphs' strip SOURCE columns, in draw order. */
  colonColumn: 10,
  dotColumn: 11,
  /** dest advance per glyph: cellIndex*cell + nudge (the +7 nudges
   *  0x92658 / 0x92778 land on glyphs 3,4,5 and 6,7). */
  cellIndex: Object.freeze([0, 1, 2, 2, 3, 4, 4, 5]),
  nudge: Object.freeze([0, 0, 0, 7, 7, 7, 14, 14]),
  native: Object.freeze({
    draw: '@0x92214',
    spriteDraw: '@0xca404',
    blit: '@0x9adb4',
    cellDiv: '@0x9251c',
    nudges: Object.freeze(['@0x92658', '@0x92778']),
    spriteAnchor: '@0x923c4',
    digitsAnchor: '@0x924e0',
  }),
});

/**
 * @param {any} what
 * @param {any} msg
 * @returns {any}
 */
function fail(what, msg) {
  throw new RangeError(`rop4 timer-hud: ${what} ${msg}`);
}

/**
 * @param {any} v
 * @param {any} what
 * @returns {any}
 */
function needInt(v, what) {
  if (!Number.isInteger(v)) fail('live-word', `${what} must be an integer, got ${String(v)}`);
  return v;
}

/** MM:SS.CC -> the 8 strip source columns. Reuses the model's formatter
 *  semantics locally so this module stays import-light and testable alone. */
/**
 * @param {any} text
 * @returns {any}
 */
function columnsOf(text) {
  const cols = [];
  for (const ch of text) {
    if (ch === ':') cols.push(ROP4_TIMER_HUD.colonColumn);
    else if (ch === '.') cols.push(ROP4_TIMER_HUD.dotColumn);
    else cols.push(Number(ch));
  }
  return cols;
}

/**
 * @param {any} n
 * @returns {any}
 */
function pad2(n) {
  return n < 10 ? `0${n}` : String(n);
}

/** The 8-glyph `MM:SS.CC` string (divisors/truncations per the model). */
/**
* @param {any} remainingMs
* @returns {any}
*/
export function timerHudText(remainingMs) {
  if (typeof remainingMs !== 'number' || !Number.isFinite(remainingMs)) {
    fail('text', `remainingMs ${String(remainingMs)} is not a finite number`);
  }
  let t = Math.max(0, Math.trunc(remainingMs));
  const hours = Math.trunc(t / 3600000);
  t -= hours * 3600000; // the hour quotient is stripped, never shown
  const minutes = Math.trunc(t / 60000);
  t -= minutes * 60000;
  const seconds = Math.trunc(t / 1000);
  t -= seconds * 1000;
  const cs = Math.trunc(t / 10);
  return `${pad2(minutes)}:${pad2(seconds)}.${pad2(cs)}`;
}

/**
 * Build the HUD plan for one PostRender frame.
 *
 * @param {object} p
 *   @param {number} p.w live canvas width (never baked).
 *   @param {number} p.h live canvas height (never baked).
 *   @param {number} p.remainingMs the live clock read (signed; clamped in text).
 *   @param {boolean|number} p.show the show byte `[gd+0x18b9]` (`0x9228c`).
 *   @param {boolean|number} p.run the run flag `[gd+0x18b8]` (`0x92264`).
 *   @param {number} p.stripW live digit-strip child width (cell = stripW/12).
 *   @param {number} p.stripH live digit-strip child height (glyph cell height).
 * @returns frozen plan; `visible:false` (and a 0-paint plan) when show or run
 *   is 0, or the strip geometry is absent while visible (fail closed: a
 *   labelled fallback is not a decode).
 */
/**
* @param {any} opts
* @returns {any}
*/
export function buildRoP4TimerHud({ w, h, remainingMs, show, run, stripW, stripH } = {}) {
  needInt(w, 'canvas w');
  needInt(h, 'canvas h');
  if (w <= 0 || h <= 0) fail('plan', `canvas ${w}x${h} is not live`);
  const visible = (show === true || show === 1) && (run === true || run === 1);
  const spriteX = (w >> 1) + ROP4_TIMER_HUD.spriteDX;
  const spriteY = ((h - ROP4_TIMER_HUD.designH) >> 1) + ROP4_TIMER_HUD.spriteDY;
  const baseX = (w >> 1) + ROP4_TIMER_HUD.digitsDX;
  const baseY = ((h - ROP4_TIMER_HUD.designH) >> 1) + ROP4_TIMER_HUD.digitsDY;
  if (!visible) {
    return Object.freeze({
      visible: false,
      sprite: null,
      baseX,
      baseY,
      cellW: null,
      glyphs: Object.freeze([]),
      text: null,
      reason: 'gated (show/run byte 0)',
    });
  }
  if (!Number.isInteger(stripW) || stripW <= 0) {
    fail('plan', `stripW ${String(stripW)} not a live positive width (read it from the staged strip — never bake 108)`);
  }
  if (!Number.isInteger(stripH) || stripH <= 0) {
    fail('plan', `stripH ${String(stripH)} not a live positive height (read it from the staged strip — never bake 14)`);
  }
  const cellW = Math.floor(stripW / ROP4_TIMER_HUD.stripColumns);
  if (cellW <= 0) {
    fail('plan', `stripW ${stripW} too narrow for ${ROP4_TIMER_HUD.stripColumns} columns (live geometry — never baked)`);
  }
  const text = timerHudText(remainingMs);
  const cols = columnsOf(text);
  if (cols.length !== ROP4_TIMER_HUD.cellIndex.length) {
    fail('plan', `readout ${text} is not ${ROP4_TIMER_HUD.cellIndex.length} glyphs`);
  }
  const glyphs = cols.map(/** @param {any} column @param {any} i @returns {any} */ (column, i) => {
    if (column >= ROP4_TIMER_HUD.stripColumns) {
      fail('plan', `digit ${column} has no strip column 0..${ROP4_TIMER_HUD.stripColumns - 1}`);
    }
    const x = baseX + ROP4_TIMER_HUD.cellIndex[i] * cellW + ROP4_TIMER_HUD.nudge[i];
    return Object.freeze({
      glyph: i,
      column,
      cellIndex: ROP4_TIMER_HUD.cellIndex[i],
      nudge: ROP4_TIMER_HUD.nudge[i],
      x,
      y: baseY,
      w: cellW,
      h: stripH,
    });
  });
  return Object.freeze({
    visible: true,
    sprite: Object.freeze({ x: spriteX, y: spriteY }),
    baseX,
    baseY,
    cellW,
    stripH,
    text,
    glyphs: Object.freeze(glyphs),
    reason: null,
  });
}

/** Resolve an ImageData-like target from either an ImageData or a 2d ctx. */
/**
 * @param {any} ctx
 * @returns {any}
 */
function resolveTarget(ctx) {
  if (ctx && ctx.data instanceof Uint8ClampedArray && Number.isInteger(ctx.width) && Number.isInteger(ctx.height)) {
    return { target: ctx, flush: null };
  }
  const canvas = ctx?.canvas;
  if (ctx && typeof ctx.getImageData === 'function' && typeof ctx.putImageData === 'function'
    && canvas && Number.isInteger(canvas.width) && Number.isInteger(canvas.height)) {
    const target = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return { target, flush: () => ctx.putImageData(target, 0, 0) };
  }
  fail('paint', 'ctx must be an ImageData-like {width,height,data} or a 2d context with a live canvas (getImageData/putImageData)');
  return null;
}

/** Composite one raster into a target at (x,y), pack-4 key rule (alpha-0
 *  source skipped; black 0x0000 stays OPAQUE). Returns painted-pixel count. */
/**
 * @param {any} target
 * @param {any} raster
 * @param {any} x
 * @param {any} y
 * @returns {any}
 */
function blit(target, raster, x, y) {
  if (!raster || !(raster.rgba instanceof Uint8ClampedArray)
    || !Number.isInteger(raster.w) || !Number.isInteger(raster.h)) {
    fail('paint', 'raster must be {w,h,rgba} (the staged child expanded — no baked pixels)');
  }
  const { width: tw, height: th, data } = target;
  let painted = 0;
  for (let row = 0; row < raster.h; row += 1) {
    const dy = y + row;
    if (dy < 0 || dy >= th) continue;
    for (let c = 0; c < raster.w; c += 1) {
      const dx = x + c;
      if (dx < 0 || dx >= tw) continue;
      const s = (row * raster.w + c) * 4;
      if (raster.rgba[s + 3] === 0) continue; // 0xF81F key transparent, else OPAQUE
      const d = (dy * tw + dx) * 4;
      data[d] = raster.rgba[s];
      data[d + 1] = raster.rgba[s + 1];
      data[d + 2] = raster.rgba[s + 2];
      data[d + 3] = 255;
      painted += 1;
    }
  }
  return painted;
}

/**
 * Paint the stopwatch HUD (`0x92214` PostRender slot) into `ctx`.
 * `assets` = `{ frame:{w,h,rgba}, strip:{w,h,rgba} }`, resolved by the caller
 * from the staged records (the sprite def's child raster + the digit strip).
 * A hidden plan (show/run 0) writes nothing and scores 0.
 * @returns frozen {painted, sprite, glyphs} receipt.
 */
/**
* @param {any} ctx
* @param {any} plan
* @param {any} assets
* @returns {any}
*/
export function paintRoP4TimerHud(ctx, plan, assets) {
  if (!plan || typeof plan !== 'object') fail('paint', 'plan required');
  if (plan.visible !== true) {
    return Object.freeze({ painted: 0, sprite: null, glyphs: Object.freeze([]), reason: plan.reason ?? 'hidden' });
  }
  const { target, flush } = resolveTarget(ctx);
  const frame = assets?.frame ?? null;
  const strip = assets?.strip ?? null;
  if (!frame) fail('paint', 'assets.frame (the staged sprite child raster) required');
  if (!strip) fail('paint', 'assets.strip (the staged digit-strip child raster) required');
  if (strip.w !== plan.cellW * ROP4_TIMER_HUD.stripColumns) {
    fail('paint', `strip.w ${strip.w} != cellW*12 (${plan.cellW * ROP4_TIMER_HUD.stripColumns}) — strips must stay live`);
  }
  // [H9/V2-WIDE] the HUD frame blits through the sprite join (`bl
  // SP_DrawSprite_Res @0xca404 @0x923ec`), whose join hard-codes the CENTRE
  // anchor (`mov ip,#0x12 @0x923e0; str ip,[sp,#0x10] @0x923e4 -> @0xca17c`):
  // the drawn frame box is the anchor word MINUS half the child (the digits
  // keep their raw DrawImageClip @0x9adb4 anchor-9 top-left — @0x9257c
  // `mov lr,#9`, leaf a7=9 tests none of bits 2/4/0x10/0x20 @0x68330-@0x68368).
  const frameBox = rop4WideBox(plan.sprite.x, plan.sprite.y, { w: frame.w, h: frame.h });
  let painted = blit(target, frame, frameBox.x, frameBox.y);
  const glyphs = [];
  for (const g of plan.glyphs) {
    const srcX = g.column * plan.cellW;
    const col = Object.freeze({ w: plan.cellW, h: plan.stripH, rgba: subRaster(strip, srcX, plan.cellW, plan.stripH) });
    const wrote = blit(target, col, g.x, g.y);
    painted += wrote;
    glyphs.push(Object.freeze({ glyph: g.glyph, column: g.column, x: g.x, y: g.y, wrote }));
  }
  if (flush) flush();
  return Object.freeze({
    painted,
    sprite: Object.freeze({ x: plan.sprite.x, y: plan.sprite.y }),
    drawnBox: Object.freeze({ x: frameBox.x, y: frameBox.y }), // [H9] the 0x12-join centred box
    glyphs: Object.freeze(glyphs),
  });
}

/** Extract one cellW-wide, h-tall column from a strip raster into fresh RGBA. */
/**
 * @param {any} strip
 * @param {any} srcX
 * @param {any} cellW
 * @param {any} h
 * @returns {any}
 */
function subRaster(strip, srcX, cellW, h) {
  if (srcX < 0 || srcX + cellW > strip.w) {
    fail('paint', `glyph column at x ${srcX} (${cellW}px) off the ${strip.w}px strip`);
  }
  const out = new Uint8ClampedArray(cellW * h * 4);
  for (let row = 0; row < h; row += 1) {
    for (let c = 0; c < cellW; c += 1) {
      const s = (row * strip.w + srcX + c) * 4;
      const d = (row * cellW + c) * 4;
      out[d] = strip.rgba[s];
      out[d + 1] = strip.rgba[s + 1];
      out[d + 2] = strip.rgba[s + 2];
      out[d + 3] = strip.rgba[s + 3];
    }
  }
  return out;
}