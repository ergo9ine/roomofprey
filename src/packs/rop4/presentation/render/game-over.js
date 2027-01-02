// @ts-check
/* GAME-PACK 4 (RoP4) gameover acknowledge surface: parked wait -> chrome (UI job).
 *
 *  Guest authority (all `libroomofprey4.arm32`; reversal re-decoded this
 *  round — see `.analysis/rop4/spec-gameover/split-and-reversal.md` §3):
 *  - Arm: op26 body `0x8b1fc` -> `bl LoadGameOver 0x80f6c` (`0x8b208`,
 *    sole caller binary-wide; argless, width 0) writes busy
 *    `[EventMgr+0x141] := 0` (`0x809e4`, mode r1 = 0 `0x80fa0`), column
 *    `+0x143` := 0 (`0x80fa8`), frame `+0x184` := 0 (`0x809e0`).
 *  - Hold: `TickMovie` case 26 `0x870c0` stays BUSY while `+0x141 != 0xFF`
 *    (`ldrb 0x870c0; cmp #0xff 0x870c4; bne HOLD` via `0x86d88`).
 *  - Pump: `DrawGameOver 0x81864` (draw-table entry `0x8ac8`, 0 BL
 *    callers) paints action `+0x143` (columns 0..3, cells 7/16/40/5,
 *    maxFrames `[6,15,39,4]` = 68 pumps) via `SP_DrawSprite_Res 0xca404`,
 *    bumps frame per call (`0x81904`), rolls past `SP_GetMaxFrame 0xc993c`
 *    (`bl 0x81914`; roll `0x81920-938`).
 *  - Clear: column > 3 tails to `FreeGameOver 0x809a0` (`b 0x809a0`
 *    `0x8196c`/`0x819a4`), the SOLE `0xFF` writer (`+0x141 := 0xFF`
 *    `0x809b8`; clears `+0x143` `0x809bc`). Only other `+0x141` writer is
 *    the mode store `0x809e4`.
 *  - On WHAT INPUT: none. `KeyReleased 0x8626c` swallows every release
 *    while `+0x141 != 0xFF` (`ldrb r2,[r4,#0x141] 0x8626c; cmp #0xff
 *    0x86270; pop-pc return 0x86278`); `EventMgr::KeyPressed 0x847c8`
 *    never reads `+0x141`; `MovieSkip` REFUSES op26 (`mov r0,#0 0x8697c`);
 *    no Touch arm compares on this path. Natively the roll is a
 *    non-interactive cutscene: 68 per-frame pumps, then auto-free.
 *
 *  [rop4-parity-saves] The old 'Parity deviation' (ONE acknowledging tap collapsing the roll) is
 *  GONE: the host now runs the 68-pump roll on its frame pump and frees the hold by itself
 *  (`startRoP4GameOverRoll` / `stepRoP4GameOverRoll` / `resolveRoP4GameOverFrame` /
 *  `paintRoP4GameOverFrame` below; `src/app.js` `rop4GameOverMount/Step/Free`), and a tap on the hold is
 *  swallowed like the native swallows it. The acknowledge layout / hit-test exports stay (their unit
 *  contracts are pinned) but no host path dismisses through them any more.
 *
 *  Art: NEVER hand-authored. Overlay pixels are the staged evt/gameover
 *  pair — `df1499_0` (`public/assets4/images/df1499_0.json`, 9 children,
 *  staged) served via the UI group; `df1535_0` is def-only (sprite def
 *  record, no pixel file — pixels come from the img). The column choice
 *  (`+0x143`) is live-counter data, staged nowhere; the layout takes it as
 *  an optional caller-supplied index and fails closed outside 0..3.
 *
 *  Pure: parked-overlay description in, layout out. No DOM, no VM import,
 *  no pixels. Import from `./endingscreen.js` is binding constants only.
 */

import {
  ROP4_DRAW_GAMEOVER_ADDR,
  ROP4_FREE_GAMEOVER_ADDR,
  ROP4_GAMEOVER_DEF_ASSET,
  ROP4_GAMEOVER_HOLD_OFF,
  ROP4_GAMEOVER_IMG_ASSET,
  ROP4_GAMEOVER_MAX_COLUMN,
  ROP4_LOAD_GAMEOVER_ADDR,
  advanceGameOver,
} from './ending-screen.js';
import { expandStagedChild } from './images.js';
import { rop4WideBox, rop4ScaledExtent } from './wide-anchor.js';
import { procPixelBlending4 } from './prim565.js';
import { effectTransform } from './ui-gfx.js';

/* Logical playfield (`ROP4_PACK.logical`: 400x240 landscape). */
export const ROP4_GAMEOVER_LOGICAL = Object.freeze({ w: 400, h: 240 });

/*
 * Host-chrome acknowledge region (title-touch precedent: no native comp
 * compares on the gameover path — `KeyReleased 0x8626c` swallows, `MovieSkip`
 * refuses op26 `0x8697c`, no Touch arm — so the port rect is fullscreen in
 * logical space, exactly like `title-touch` (0,0,400,240)). The hint bar
 * below is label chrome only (mirrors the itempopup bar slot y 196..220 so
 * the chrome language stays consistent); it is NOT a second hit region.
 */
export const ROP4_GAMEOVER_CHROME = Object.freeze({
  acknowledge: Object.freeze({ x: 0, y: 0, w: 400, h: 240 }),
  hintBar: Object.freeze({ x: 60, y: 196, w: 280, h: 24 }),
});

/* Native entry points + hold cell on the gameover path. */
export const ROP4_GAMEOVER_NATIVE = Object.freeze({
  load: ROP4_LOAD_GAMEOVER_ADDR,
  draw: ROP4_DRAW_GAMEOVER_ADDR,
  free: ROP4_FREE_GAMEOVER_ADDR,
  holdCell: ROP4_GAMEOVER_HOLD_OFF,
  maxColumn: ROP4_GAMEOVER_MAX_COLUMN,
  defAsset: ROP4_GAMEOVER_DEF_ASSET,
  imgAsset: ROP4_GAMEOVER_IMG_ASSET,
});

/* Tap echo + dispatch words the canvas branch publishes (sibling
 *  precedent: `CHARMENU_OPEN_DISPATCH_ROP4` lives in its own module, not
 *  in app.js — one spelling, unit-pinned here, consumed by the branch). */
export const ROP4_GAMEOVER_TAP = 'gameover-acknowledge';
export const ROP4_GAMEOVER_DISPATCH = 'resolve-gameover';
export const ROP4_GAMEOVER_MISS_TAP = 'gameover-miss';
export const ROP4_GAMEOVER_MISS_DISPATCH = 'parked:gameover';

/**
 * @param {any} what
 * @param {any} msg
 */
function fail(what, msg) {
  throw new RangeError(`rop4 gameover: ${what} ${msg}`);
}

/**
 * Lay out the parked gameover overlay.
 * @param {any} [hold] `{column}` — optional live `EventMgr+0x143` action
 *   index for the draw record (0..`ROP4_GAMEOVER_MAX_COLUMN`); omitted when
 *   the host does not track the pump counter. Fail-closed outside 0..3.
 * @returns frozen `{overlay, acknowledge:{rect,label}, hint:{rect,label},
 *   binding, chrome}`. `binding` cites the staged sprite pair + native
 *   entry points; `chrome` names the UNKNOWN (column choice is live data).
 */
export function layoutRoP4Gameover(hold = {}) {
  if (!hold || typeof hold !== 'object') fail('layout', 'hold must be an object');
  let { column = null } = hold;
  if (column !== null && column !== undefined) {
    if (!Number.isInteger(column) || column < 0 || column > ROP4_GAMEOVER_MAX_COLUMN) {
      fail('layout', `column ${String(column)} outside the native action range 0..${ROP4_GAMEOVER_MAX_COLUMN} (EventMgr+0x143)`);
    }
  } else {
    column = null;
  }
  const ack = ROP4_GAMEOVER_CHROME.acknowledge;
  if (ack.x + ack.w > ROP4_GAMEOVER_LOGICAL.w || ack.y + ack.h > ROP4_GAMEOVER_LOGICAL.h) {
    fail('layout', 'acknowledge region overflows 400x240');
  }
  return Object.freeze({
    overlay: 'gameover',
    acknowledge: Object.freeze({
      rect: ack,
      label: '터치하여 계속',
    }),
    hint: Object.freeze({
      rect: ROP4_GAMEOVER_CHROME.hintBar,
      label: '검은방 4 — 게임오버',
    }),
    column,
    binding: Object.freeze({
      source: 'sprite',
      defAsset: ROP4_GAMEOVER_DEF_ASSET,
      imgAsset: ROP4_GAMEOVER_IMG_ASSET,
      load: `0x${ROP4_LOAD_GAMEOVER_ADDR.toString(16)}`,
      draw: `0x${ROP4_DRAW_GAMEOVER_ADDR.toString(16)}`,
      free: `0x${ROP4_FREE_GAMEOVER_ADDR.toString(16)}`,
      hold: `[EventMgr+0x${ROP4_GAMEOVER_HOLD_OFF.toString(16)}] != 0xFF`,
      staged: 'df1499_0 (9 children, public/assets4/images); df1535_0 def-only',
    }),
    chrome: 'UNKNOWN: host-chrome acknowledge (no native comp compares on the gameover path: KeyReleased @0x8626c swallows, MovieSkip refuses op26 @0x8697c)',
  });
}

/**
 * Hit-test a logical 400x240 point against the acknowledge region.
 * @returns 'acknowledge' on a hit, null on a miss. Bounds are
 *   [x, x+w) x [y, y+h). Non-integer points never hit (same rule as the
 *   itempopup dismiss test).
  * @param {any} layout
 * @param {any} x
 * @param {any} y
 */
export function gameoverHitAt(layout, x, y) {
  if (!layout || !layout.acknowledge || !layout.acknowledge.rect) fail('hit', 'layout with acknowledge region required');
  if (!Number.isInteger(x) || !Number.isInteger(y)) return null;
  const r = layout.acknowledge.rect;
  if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return 'acknowledge';
  return null;
}

/*
 * Describe the host-chrome draw calls for one layout (assertable records,
 * never pixels): one stroked fullscreen frame + one system-font overlay
 * line (served binding) + one system-font hint line, carrying the staged
 * sprite binding each native draw reads.
 */
/**
 * @param {any} layout
 */
export function describeRoP4GameoverDraw(layout) {
  if (!layout || !layout.acknowledge || !layout.acknowledge.rect) fail('draw', 'layout with acknowledge region required');
  const r = layout.acknowledge.rect;
  const hb = layout.hint.rect;
  return Object.freeze({
    overlay: layout.overlay,
    column: layout.column,
    calls: Object.freeze([
      Object.freeze({
        kind: 'gameover-frame',
        rect: r,
        stroke: '#fff',
        chrome: 'stroke-only host chrome (hotspot-overlay precedent; not room pixels)',
      }),
      Object.freeze({
        kind: 'gameover-label',
        text: `${layout.binding.defAsset} + ${layout.binding.imgAsset}`,
        labelText: 'UNKNOWN: roll copy is sprite-painted (DrawGameOver @0x81864 action EventMgr+0x143); host chrome names the binding, never the pixels',
        font: 'fallback-system-font (staged MXFont has no committed canvas rasterizer)',
        at: Object.freeze({ x: r.x + 8, y: r.y + 16 }),
      }),
      Object.freeze({
        kind: 'gameover-hint-label',
        text: layout.acknowledge.label,
        font: 'fallback-system-font (staged MXFont has no committed canvas rasterizer)',
        at: Object.freeze({ x: hb.x + 8, y: hb.y + 16 }),
      }),
    ]),
    geometry: 'UNKNOWN: host-chrome fullscreen acknowledge (no native comp compares on the gameover path)',
    transparency: 'no staged pixels composited; alpha rule untouched (black 0x0000 stays opaque per decodeChildToRgba)',
  });
}


/* =============================== the 68-pump roll =============================== */

/*
 * The death roll IS a timed cutscene, not an acknowledge prompt (see the header): `DrawGameOver 0x81864`
 * runs once per frame from the draw table, draws action `[+0x143]` sub 0 frame `[+0x184]` at the centre of
 * the display (`SP_DrawSprite_Res 0xca404`, centre anchor `mov lr,#0x12 0x818d8`, x = `[disp+0xa] +
 * [disp+0xe]>>1 0x818b8`, y = `[disp+0xc] + [disp+0x10]>>1 0x818d0`), bumps the frame (`0x81904`) and
 * rolls the column past `SP_GetMaxFrame 0x81914`; past column 3 it tails to `FreeGameOver 0x8196c`,
 * which releases the op26 hold (`TickMovie` 26 `0x870c0`). Sum over the four columns of their
 * sequence counts [7,16,40,5] = 68 pumps = 2244 ms at the fresh profile's 30 fps (33 ms).
 * The frame count stays 68; the elapsed time follows the applied FPS option's trunc(1000/fps) period.
 */
export const ROP4_GAMEOVER_PUMPS = 68;

/* `SP_GetMaxFrame 0xc993c` per column = (sequence count of action c sub 0) - 1: [6,15,39,4]. */
/**
 * @param {any} def
 */
export function rop4GameOverMaxFrames(def) {
  if (!def || !Array.isArray(def.actions) || def.actions.length !== ROP4_GAMEOVER_MAX_COLUMN + 1) {
    fail('roll', `def ${ROP4_GAMEOVER_DEF_ASSET} with ${ROP4_GAMEOVER_MAX_COLUMN + 1} actions required`);
  }
  return def.actions.map(/** @param {any} action */ (action) => {
    const n = action?.subs?.[0]?.seqs?.length;
    if (!Number.isInteger(n) || n < 1) fail('roll', `action ${action?.actionIdx} has no sequences`);
    return n - 1;
  });
}

/* One pump: the draw record at (column, frame) then the counter step (`0x818ec-0x81938`). */
/**
 * @param {any} roll
 * @param {any} maxFrames
 */
export function stepRoP4GameOverRoll(roll, maxFrames) {
  const next = advanceGameOver({ column: roll.column, frame: roll.frame, maxFrame: maxFrames[roll.column] });
  return Object.freeze({ column: next.column, frame: next.frame, released: next.released, pumps: roll.pumps + 1 });
}

/* The initial counters `LoadGameOver 0x80f6c` / `ChangeStateGameOver 0x809d8` store (column 0, frame 0). */
export function startRoP4GameOverRoll() {
  return Object.freeze({ column: 0, frame: 0, released: false, pumps: 0 });
}

/*
 * Resolve one roll frame to its part blits. `anchor` is the display centre; each part is `anchor + extent`
 * (`SP_DrawSpriteEff 0xca150/0xca170`), centred by the 0x12 leaf (`rop4WideBox`), with the def extras
 * `[scaleX, scaleY, angle/2, alpha, mode]` (a part without extras draws at 100 / 100 / 0 / 255).
 */
/**
 * @param {any} def
 */
export function resolveRoP4GameOverFrame({ def, children, column, frame, w = 400, h = 240 } = {}) {
  if (!Array.isArray(children) || children.length === 0) fail('roll', `staged ${ROP4_GAMEOVER_IMG_ASSET} children required`);
  const seq = def?.actions?.[column]?.subs?.[0]?.seqs?.[frame];
  if (!seq) fail('roll', `def has no sequence at column ${String(column)} frame ${String(frame)}`);
  const anchor = Object.freeze({ x: w >> 1, y: h >> 1 });
  const blits = [];
  for (const part of seq.frames ?? []) {
    if (part.blank || part.actionByte === 0x7f) continue;
    if (part.child !== 0) fail('roll', `part entry ${part.child} is past entry 0 of the single-image def`);
    const staged = children[part.sub];
    if (!staged) continue; // 0x9ad80 returns 0: no blit
    const extra = Array.isArray(part.extra) && part.extra.length >= 5 ? part.extra : [100, 100, 0, 255, 0];
    const angle = (extra[2] & 0xff) * 2;
    const scaleW = extra[0];
    const scaleH = extra[1];
    const mode = extra[4];
    const blendMode = (mode & 0xff) >> 2;
    const mirror = mode & 3;
    const box = rop4WideBox(anchor.x + part.extentX, anchor.y + part.extentY, { w: staged.w, h: staged.h, angle, scaleW, scaleH });
    blits.push(Object.freeze({ sub: part.sub, x: box.x, y: box.y, w: box.w, h: box.h, angle, scaleW, scaleH, alpha: extra[3] & 0xff, mode, blendMode, mirror }));
  }
  return Object.freeze({ column, frame, anchor, blits: Object.freeze(blits) });
}

/* Nearest-neighbour scale + 90/270 rotation + mirror of an RGBA sprite into its footprint (box w x h). */
/**
 * @param {any} sprite
 * @param {any} blit
 */
function sampleSprite(sprite, blit) {
  const out = new Uint8ClampedArray(blit.w * blit.h * 4);
  const sw = rop4ScaledExtent(sprite.w, blit.scaleW);
  const sh = rop4ScaledExtent(sprite.h, blit.scaleH);
  const transposed = blit.angle === 90 || blit.angle === 270;
  const mirror = (blit.mirror ?? ((blit.mode ?? 0) & 3)) & 3;
  const code = mirror === 0 ? 0 : (mirror === 1 ? 2 : 1);
  const t = effectTransform(code, blit.angle);
  const flipU = (t & 2) !== 0;
  const flipV = (t & 1) !== 0;
  for (let y = 0; y < blit.h; y += 1) {
    for (let x = 0; x < blit.w; x += 1) {
      // box -> scaled-unrotated coordinates
      let ux;
      let uy;
      if (transposed) {
        ux = flipU ? sw - 1 - y : y;
        uy = flipV ? x : sh - 1 - x;
      } else {
        ux = flipU ? sw - 1 - x : x;
        uy = flipV ? sh - 1 - y : y;
      }
      if (ux < 0 || uy < 0 || ux >= sw || uy >= sh) continue;
      const sx = Math.min(sprite.w - 1, Math.floor((ux * sprite.w) / sw));
      const sy = Math.min(sprite.h - 1, Math.floor((uy * sprite.h) / sh));
      const si = (sy * sprite.w + sx) * 4;
      const di = (y * blit.w + x) * 4;
      out[di] = sprite.rgba[si]; out[di + 1] = sprite.rgba[si + 1]; out[di + 2] = sprite.rgba[si + 2]; out[di + 3] = sprite.rgba[si + 3];
    }
  }
  return out;
}

const to565 = /** @param {any} r @param {any} g @param {any} b */ (r, g, b) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
const from565 = /** @param {any} v */ (v) => {
  const r = (v >> 11) & 31; const g = (v >> 5) & 63; const b = v & 31;
  return [(r << 3) | (r >> 2), (g << 2) | (g >> 4), (b << 3) | (b >> 2)];
};

/*
 * Paint a resolved roll frame onto an ImageData-like target (`{data, width, height}`). Key-transparent
 * pixels (alpha 0) are skipped; a part alpha < 255 goes through the engine's table blend
 * (`GrpMgr::ProcPixelBlending 0x9bd18`, mode 0). Scale / 90-degree rotation use nearest sampling:
 * the exact `DrawImageRotateExClip 0x9e2f0` resampler is NOT ported (named gap — only the def's 40 %
 * and 45x2 = 90 degree parts reach it).
 */
/**
 * @param {any} target
 * @param {any} resolved
 * @param {any} children
 */
export function paintRoP4GameOverFrame(target, resolved, children) {
  let painted = 0;
  const cache = new Map();
  for (const blit of resolved.blits) {
    let sprite = cache.get(blit.sub);
    if (!sprite) {
      const staged = children[blit.sub];
      sprite = { w: staged.w, h: staged.h, rgba: expandStagedChild(staged) };
      cache.set(blit.sub, sprite);
    }
    const px = sampleSprite(sprite, blit);
    const blendMode = blit.blendMode ?? (((blit.mode ?? 0) & 0xff) >> 2);
    for (let y = 0; y < blit.h; y += 1) {
      const dy = blit.y + y;
      if (dy < 0 || dy >= target.height) continue;
      for (let x = 0; x < blit.w; x += 1) {
        const dx = blit.x + x;
        if (dx < 0 || dx >= target.width) continue;
        const si = (y * blit.w + x) * 4;
        if (px[si + 3] === 0) continue;
        const di = (dy * target.width + dx) * 4;
        if (blit.alpha === 255 && blendMode === 0) {
          target.data[di] = px[si]; target.data[di + 1] = px[si + 1]; target.data[di + 2] = px[si + 2]; target.data[di + 3] = 255;
        } else {
          const mixed = procPixelBlending4(
            to565(px[si], px[si + 1], px[si + 2]),
            to565(target.data[di], target.data[di + 1], target.data[di + 2]),
            blendMode, blit.alpha,
          );
          const [r, g, b] = from565(mixed);
          target.data[di] = r; target.data[di + 1] = g; target.data[di + 2] = b; target.data[di + 3] = 255;
        }
        painted += 1;
      }
    }
  }
  return Object.freeze({ painted, blits: resolved.blits.length });
}
