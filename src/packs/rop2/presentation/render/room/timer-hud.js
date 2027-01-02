// @ts-check
/** room timer-hud — split module (see facade for the full native-source header). */
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';
import { hasFbBlit, blitRop2Image } from '../rop2-draw.js';

/**
 * @typedef {object} RoP2RoomRecord
 * @property {Array<Record<string, any>>} [sprites]
 * @property {Record<string, any>} [objects]
 * @property {any} [imageResources]
 * @property {any} [spriteResources]
 *
 * @typedef {object} RoomPlannerDeps
 * @property {(name: string) => Uint8Array|null} [parseDefinition]
 * @property {(name: string) => Array<{width:number, height:number}>} [containerChildren]
 * @property {Map<string, any>} [motionStates]
 * @property {boolean} [advance]
 * @property {number} [action]
 * @property {number} [dir]
 * @property {number} [ox]
 * @property {number} [oy]
 * @property {number} [frameCount]
 * @property {any} [spriteActions]
 * @property {any} [objectMotion]
 * @property {number} [shakeX]
 * @property {number} [shakeY]
 * @property {number} [reverse]
 * @property {{blend:number, alpha255:number}|null} [effect]
 * @property {boolean} [effectRedraw]
 * @property {any} [cull]
 * @property {any} [shown]
 * @property {any} [policy]
 *
 * @typedef {object} RoomPlannerCtx
 * @property {Map<string, any>} records
 * @property {Map<string, any>} containers
 * @property {(name: string) => any} parseDefinition
 * @property {(name: string) => any} containerChildren
 * @property {Map<string, any>} motionStates
 * @property {any[]} spriteRes
 * @property {any} objectMotion
 * @property {boolean} advance
 * @property {number} dir
 * @property {number} ox
 * @property {number} oy
 * @property {number} frameCount
 * @property {number} action
 * @property {any} policy
 * @property {any} spriteActions
 * @property {any} cull
 * @property {any} shown
 * @property {boolean} effectRedraw
 * @property {any} imageResources
 * @property {Set<string>} seen
 *
 * @typedef {object} RoP2FgiState
 * @property {number} id
 * @property {number} type
 * @property {number} w
 * @property {number} h
 * @property {number} offset
 *
 * @typedef {object} RoP2TimerReadoutValues
 * @property {number} minutes
 * @property {number} minutesTens
 * @property {number} minutesOnes
 * @property {number} seconds
 * @property {number} secondsTens
 * @property {number} secondsOnes
 * @property {number} centis
 * @property {number} centisTens
 * @property {number} centisOnes
 */


/* ------------------------------------------------------------------ timer */
/* GameFrame_drawTimer @0x45108 HUD readout. Spec: .analysis/rop2/spec-port/
 * timer.md; every number cited to assets/guest/libroomofprey2.arm32. */

/* Chapter-timer readout geometry (GameFrame_drawTimer 0x45108). The strip is
 *  `i/IMG_TIMER` (GameFrame_TimerOn 0x431c0 GM_LoadImage, name literal
 *  0x431b4->GOT 0x8c168->string 0x86090 "i/IMG_TIMER"), 99x13 px. frameWidth
 *  = imageWidth/11 via the 0xBA2E8BA3 magic (@0x4518c ldrh[G+0x3e]=width,
 *  umull, @0x451a8 lsr #3) -> 9 px cells; cell height = G+0x40 = 13.
 *  Origin x = _lcdG[0x48]-0x1e = 120-30 = 90 (@0x45174-0x45184), y =
 *  Map_getShowY() - 0x13 (@0x4523c). 8 digit/colon cells at +0,+8,+16,+20,
 *  +28,+36,+40,+48 (per GM_DrawEffectClip call at 0x4533c/0x453dc/0x45460/
 *  0x454fc/0x45594/0x4560c/0x456a8/0x4573c). Cell 10 is the ':' separator
 *  (@0x453e8 srcX = 10*fw); the hours quotient is computed then discarded —
 *  the readout is MM:SS:CC (minutes capped at 59, corpus max 20 min). */
export const ROP2_TIMER_HUD = Object.freeze({
  record: 'i/IMG_TIMER',
  width: 99, height: 13, cells: 11, frameWidth: 9,
  colonCell: 10,
  originX: 90, // REFERENCE value only: timerHudOriginX(240). Never read this
  // constant for paint — native derives x live as _lcdG+0x48 (W>>1) minus
  // 0x1e (@0x45174-0x45184), so the planner takes the live lcd width.
  originYdy: 19, // y = Map_getShowY() - 0x13 (@0x4523c)
  cellXOffsets: Object.freeze([0, 8, 16, 20, 28, 36, 40, 48]), // 8 GM_DrawEffectClip call sites above
  layout: Object.freeze(['MM/10', 'MM%10', ':', 'SS/10', 'SS%10', ':', 'CS/10', 'CS%10']),
  msPerMinute: 60000, // mov r2,#0xea00; add #0x60 @0x451cc-0x451d8
  msPerSecond: 1000, // mov r2,#0x3e8 @0x45200
  csDivisor: 10, // mov r2,#0xa @0x4525c
  alpha: 255, // @0x4530c-0x45310 mov lr,#0xff / str lr,[sp,#0x30]
});


/*
 * Readout values for one frame given a signed remaining-ms count.
 * Mirrors GameFrame_drawTimer exactly: signed divisions (@0x451b0, @0x451e8,
 * @0x45218) for hours/minutes/seconds, centiseconds = (ms remainder clamped
 * to >=0)/10 (movlt #0 @0x45254). remain=0 is all zeros; remain=-1000 keeps
 * seconds=-1 so the seconds-ones cell selects srcX=-9 (native overdue draw). */
/**
 * @param {number} remainMs
 * @returns {Readonly<RoP2TimerReadoutValues>}
 */
export function rop2TimerReadout(remainMs) {
  let remain = Number(remainMs);
  if (!Number.isFinite(remain)) throw new RangeError('rop2 timer: remain must be finite');
  const policy = arguments.length > 1 ? arguments[1]?.policy : null;
  // ORIGINAL-BUG P2-S18-V02 (gated under Approved ROP2-B24): the overdue countdown draws a negative sprite column (garbled last frame) before expiry
  if (remain < 0 && applyRoP2Patch(resolveRoP2PatchPolicy(policy), 'ROP2-B24', 'GameFrame_drawTimer:clamp-negative-remain', { remainMs: remain })) {
    remain = 0;
  }
  // @0x45198-0x451ac: drop whole hours (hours*3600000), keep the <60-min tail.
  const hours = Math.trunc(remain / 3600000);
  const minuteTail = remain - hours * 3600000;
  let minutes = Math.trunc(minuteTail / ROP2_TIMER_HUD.msPerMinute);
  if (minutes > 59) minutes = 59;
  const secondTail = minuteTail - minutes * ROP2_TIMER_HUD.msPerMinute;
  const seconds = Math.trunc(secondTail / ROP2_TIMER_HUD.msPerSecond);
  let ms = secondTail - seconds * ROP2_TIMER_HUD.msPerSecond;
  if (ms < 0) ms = 0; // @0x45254 movlt r0,#0
  const centis = Math.trunc(ms / ROP2_TIMER_HUD.csDivisor);
  const minutesOut = minutes === 0 ? 0 : minutes;
  const secondsOut = seconds === 0 ? 0 : seconds;
  const centisOut = centis === 0 ? 0 : centis;
  /** @type {(v: number) => number} */
  const tens = (v) => { const q = Math.trunc(v / 10); return q === 0 ? 0 : q; };
  /** @type {(v: number) => number} */
  const ones = (v) => { const r = v % 10; return r === 0 ? 0 : r; };
  return Object.freeze({
    minutes: minutesOut,
    minutesTens: tens(minutesOut), minutesOnes: ones(minutesOut),
    seconds: secondsOut,
    secondsTens: tens(secondsOut), secondsOnes: ones(secondsOut),
    centis: centisOut,
    centisTens: tens(centisOut), centisOnes: ones(centisOut),
  });
}


/*
 * Live HUD x-origin from the lcd width. Native GameFrame_drawTimer reads the
 * pre-halved half-width word _lcdG+0x48 (W>>1: 120 at the 240-wide reference,
 * DM_Initialize @0x37de8 strh W>>1) and subtracts 0x1e (@0x45174-0x45184).
 * The port takes the FULL live canvas width and halves it here, so 240 still
 * yields the 90 reference value but no device-derived constant is baked. */
/**
 * @param {number} lcdW
 * @returns {number}
 */
export function timerHudOriginX(lcdW) {
  if (!Number.isFinite(lcdW) || lcdW <= 0) throw new RangeError('rop2 timer: lcdW must be a positive width');
  return Math.floor(lcdW / 2) - 0x1e;
}


/*
 * Ordered draw ops for the chapter-timer HUD at a given map show-origin Y.
 * `readout` from rop2TimerReadout(remain). The host resolves the
 * `i/IMG_TIMER` frame cells (index*9, 9x13). Returns [] when the timer is
 * off/absent: GameFrame_drawTimer returns at @0x45140 when the HUD image
 * pointer G+0x44 is null, and at @0x4515c when limit==0.
 * `lcdW` is the LIVE canvas width (default 240 = the reference device, which
 * yields the 90 reference origin); callers must pass the live width. */
/**
 * @param {{readout:RoP2TimerReadoutValues, showY:number, visible?:boolean, lcdW?:number}} o
 * @returns {Array<Record<string, any>>}
 */
export function planTimerHud({ readout, showY, visible = true, lcdW = 240 }) {
  if (!visible) return [];
  const originX = timerHudOriginX(lcdW); // @0x45174-0x45184, never the baked 90
  const y = showY - ROP2_TIMER_HUD.originYdy; // @0x4523c
  const t = ROP2_TIMER_HUD;
  const srcX = (/** @type {number} */ cell) => cell * t.frameWidth;
  const cells = [
    readout.minutesTens, readout.minutesOnes, t.colonCell,
    readout.secondsTens, readout.secondsOnes, t.colonCell,
    readout.centisTens, readout.centisOnes,
  ];
  return cells.map((cell, i) => ({
    record: t.record,
    srcX: srcX(cell),
    x: originX + t.cellXOffsets[i],
    y,
    w: t.frameWidth,
    h: t.height,
    alpha255: t.alpha,
  }));
}


/*
 * Paint planned timer cells onto a canvas context (the room-canvas half of
 * the native drawTimer(0) call @0x45880: 8 GM_DrawEffectClip blits through
 * the one draw routine @0x4bcc0, alpha 255, plain 100/100 scale). `strip`
 * is the loaded `i/IMG_TIMER` image (99x13). Returns { painted } — 0 when
 * the plan is empty, so a blank/off timer scores 0. */
/**
 * @param {any} ctx
 * @param {Array<Record<string, any>>} ops
 * @param {any} strip
 * @returns {{painted:number}}
 */
export function paintRoP2TimerHud(ctx, ops, strip) {
  if (!Array.isArray(ops) || ops.length === 0) return { painted: 0 };
  if (!ctx || (!hasFbBlit(ctx) && typeof ctx.drawImage !== 'function')) throw new TypeError('rop2 timer: ctx with drawImage required');
  if (!strip) throw new TypeError('rop2 timer: i/IMG_TIMER strip required');
  let painted = 0;
  for (const o of ops) {
    if (o.srcX < 0) {
      // ORIGINAL-BUG P2-S18-R4-03: overdue timer negative column wraps into previous strip row
      // GM_DrawImageMirrorClip565 @0x51c58..0x5231c: packed 4-bit row addressing
      // reads previous row's end (stride 50 bytes = 100 nibbles). For srcX = -9,
      // rows 1..12 read columns 91..98 of previous rows (strip rows 0..11),
      // painting deterministic 0xd000 colon pixels at destination (x, y).
      const prevX = (strip.width > 99 ? strip.width : 100) + o.srcX;
      const w = Math.min(o.w, strip.width - prevX);
      const h = o.h - 1;
      if (w > 0 && h > 0) {
        blitRop2Image(ctx, strip, Math.round(o.x), Math.round(o.y + 1), { sx: prevX, sy: 0, sw: w, sh: h });
        painted += 1;
      }
      continue;
    }
    const sx = o.srcX;
    const sw = o.w;
    blitRop2Image(ctx, strip, Math.round(o.x), Math.round(o.y), { sx, sy: 0, sw, sh: o.h });
    painted += 1;
  }
  return { painted };
}


/*
 * ME-1 room-timer owner gate: GameFrame_drawTimer @0x45108 runs ONLY on
 * GameFrame-owned frames — GameFrame_Render @0x45880 (arg 0, this room feed)
 * and the MiniGame PLAY tail @0x687a8 (arg 1, its own feed in the minigame
 * painter). EventMgr_Render @0x3fb08 has no drawTimer call, so dialogue,
 * select, popup and script frames paint no chapter digits. Same idle test
 * as the drawUI/situation gating (boot.js renderRoom idleOwner): no wait
 * and an empty function queue. Fail-closed without a session. */
/**
 * @param {any} session
 * @returns {boolean}
 */
export function isRoP2IdleRoomOwner(session) {
  if (!session || session.wait !== null || session.selectRetiredThisFrame === true) return false;
  return !(Array.isArray(session.funcQueue) && session.funcQueue.length > 0);
}

/** RoP2 map view wrapper (Map_initVar 0x5c334 DP rect 0,50,240,300) so the
 *  room renderer and the hit test share ONE world<->screen transform — the
 *  same invariant src/render/viewport.js enforces for RoP1. */
