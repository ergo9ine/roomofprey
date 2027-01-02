// @ts-check
/** room fgi — split module (see facade for the full native-source header). */
import { pad2, u16, s16v } from './shared.js';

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


/* -------------------------------------------------------------- Map_drawFgi */

/* The foreground image layer (Map_setFgi @0x5dd6c / Map_drawFgi @0x5d45c):
 *  loaded by Map_eventSceneInfo @0x5de70 from the scene header (byte 5 =
 *  fgi id → "fgi/IMG_FGI_%02d" @0x5dd9c, 0xff = none; byte 6 = type), drawn
 *  by Map_drawMap @0x603f8 right after the object lists — ONLY while the
 *  맵효과 option byte _iOptionSel[4] is set (@0x5f6c0 and again @0x5d47c). */
export const ROP2_FGI = Object.freeze({
  none: 0xff,
  record: (/** @type {number} */ id) => `fgi/IMG_FGI_${pad2(id)}`,
  flip: 0x10, scale: 100, mode: 5, anchor: 9, // every GM_DrawEffect(Clip) call
  optionIndex: 4, // _iOptionSel[4] 맵효과
});


/* Map_setFgi @0x5dd6c: the scroll offset [map+0x38] starts at the image
 *  height for type 2 (@0x5de50), its width for type 4 (@0x5de08), else 0;
 *  Map_setFgiRgbType(1,0,0) (@0x5de24) → blend 0, alpha 0xff. `id` 0xff
 *  (Map_eventSceneInfo @0x5dee0) → no fgi. */
/**
 * @param {{id?:number, type?:number, w?:number, h?:number}} [state]
 * @returns {RoP2FgiState} */
export function createRoP2FgiState({ id = 0xff, type = 0, w = 0, h = 0 } = {}) {
  const t = ((type & 0xff) << 24) >> 24;
  const offset = t === 2 ? u16(h) : t === 4 ? u16(w) : 0;
  return { id: id & 0xffff, type: t, w: u16(w), h: u16(h), offset };
}


/*
 * Second-ribbon test (@0x5d64c / @0x5da54): when the span covers the
 * show extent, the wrap copy hides behind the remaining tail. */
/**
 * @param {number} r8
 * @param {number} off
 * @param {number} showAlong
 * @returns {boolean}
 */
function fgiHasSecondRibbon(r8, off, showAlong) {
  return r8 >= showAlong ? (r8 - off) < showAlong : true;
}


/*
 * Ribbon wrap blits (Map_drawFgi @0x5d64c-0x5dc44): the second copy at
 * W-off (or H-off), plus the third at 2W-off when the remainder overflows. */
/**
 * @param {{draws:any[], clip:(x:number, y:number, cw:number, ch:number, sx:number, sy:number)=>any[], horizontal:boolean, r8:number, offset:number, span:number, showAlong:number, acrossS:number, showX:number, showY:number}} o
 * @returns {void}
 */
function pushFgiWrapBlits(o) {
  const offU = u16(o.offset);
  const rem = s16v(u16(u16(o.showAlong) + offU - o.span)); // @0x5d67c-0x5d698
  const at = o.r8 - s16v(offU);
  if (o.horizontal) o.draws.push(o.clip(at, o.showY, o.r8 >= rem ? rem : o.r8, o.acrossS, 0, 0)); // @0x5d714 movge
  else o.draws.push(o.clip(o.showX, at, o.acrossS, rem <= o.r8 ? rem : o.r8, 0, 0)); // @0x5d8fc strle/strgt
  if (o.r8 < rem) { // @0x5d734 blt / @0x5d974 blt
    const rem3 = s16v(u16(offU - 2 * o.span + u16(o.showAlong))); // @0x5dc24 / @0x5db20
    const at3 = 2 * o.r8 - s16v(offU); // @0x5dc44 / @0x5db7c
    if (o.horizontal) o.draws.push(o.clip(at3, o.showY, rem3, o.acrossS, 0, 0));
    else o.draws.push(o.clip(o.showX, at3, o.acrossS, rem3, 0, 0));
  }
}


/*
 * Ribbon offset walk on even frames only: types 4/2 walk down to 0 then
 * back to span (@0x5d75c); types 3/5 walk up to span then 0 (@0x5d99c). */
/**
 * @param {number} type
 * @param {number} offset
 * @param {number} span
 * @param {boolean} even
 * @returns {number}
 */
function fgiNextOffset(type, offset, span, even) {
  if (!even) return offset;
  if (type === 4 || type === 2) return s16v(offset) > 0 ? u16(offset - 1) : u16(span);
  return s16v(span) > s16v(offset) ? u16(offset + 1) : 0;
}


/*
 * One Map_drawFgi call (@0x5d45c), verbatim: the GM_DrawEffect(Clip) calls it
 * makes — tuples in the golden-vector format ['clip', x, y, clipW, clipH,
 * srcX, srcY, flip, angle, scaleX, scaleY, blend, alpha, mode, anchor] /
 * ['effect', x, y, imgW, imgH, flip, angle, scaleX, scaleY, blend, alpha,
 * mode, anchor] — and the offset after the walk. `show` = [showX, showY,
 * showW, showH]; `counter` = the MainFrame counter (the walk only runs on
 * even frames, @0x5d738-0x5d744 `ands #1; bne`).
 *   type 0: one GM_DrawEffect at the show origin (@0x5d9b8);
 *   types 4/5: a horizontal ribbon — the tail [off, W) at showX, then the
 *     wrap copies at W-off and 2W-off (@0x5d654/@0x5dbb0: NO showX there,
 *     native quirk kept); type 4 walks off down to 0 then back to W
 *     (@0x5d75c), type 5 up to W then 0 (@0x5d99c);
 *   types 2/3: the vertical twin (@0x5d77c; the wrap copies at H-off/2H-off
 *     without showY); type 2 walks down (@0x5d75c), type 3 up;
 *   types 1/6: SP_drawSprite "s/SPR_FGI_%02d" arms — no such record is
 *     staged (the corpus uses fgi 0 with types 4/5 only): reported, not drawn. */
/**
 * @param {RoP2FgiState} fgi
 * @param {{optionOn?:boolean, counter?:number, show?:number[], blend?:number, alpha?:number}} [opts]
 * @returns {{draws:any[][], offset:number, unstaged?:string}}
 */
export function planRoP2FgiFrame(fgi, { optionOn = false, counter = 0, show = [0, 0, 0, 0], blend = 0, alpha = 0xff } = {}) {
  /** @type {any[][]} */
  const draws = [];
  if (!optionOn || !fgi || s16v(fgi.id) === 0xff) return { draws, offset: fgi?.offset ?? 0 };
  const type = fgi.type;
  if (type < 0 || type > 6) return { draws, offset: fgi.offset }; // `cmp r3,#6; addls` @0x5d49c
  const [showX, showY, showW, showH] = show.map((v) => s16v(v));
  const b = blend & 0xff;
  const a = alpha & 0xff;
  /** @type {(x:number, y:number, cw:number, ch:number, sx:number, sy:number) => any[]} */
  const clip = (x, y, cw, ch, sx, sy) => ['clip', x, y, cw, ch, sx, sy, ROP2_FGI.flip, 0, 100, 100, b, a, ROP2_FGI.mode, ROP2_FGI.anchor];
  let offset = fgi.offset;
  if (type === 0) {
    draws.push(['effect', showX, showY, fgi.w, fgi.h, ROP2_FGI.flip, 0, 100, 100, b, a, ROP2_FGI.mode, ROP2_FGI.anchor]);
    return { draws, offset };
  }
  if (type === 1 || type === 6) return { draws, offset, unstaged: `s/SPR_FGI_${pad2(fgi.id)}` };
  const horizontal = type === 4 || type === 5;
  const span = horizontal ? fgi.w : fgi.h; // [sp+0x54]
  const r8 = s16v(span);
  let across = horizontal ? fgi.h : fgi.w; // clipped to the show extent (@0x5d574 / @0x5d798)
  const showAcross = horizontal ? showH : showW;
  if (across > showAcross) across = u16(showAcross);
  const acrossS = s16v(across);
  const off = s16v(fgi.offset);
  const showAlong = horizontal ? showW : showH;
  // Blit A — the tail of the strip at the show origin.
  if (horizontal) draws.push(clip(showX, showY, r8 - off, acrossS, off, 0));
  else draws.push(clip(showX, showY, acrossS, r8 - off, 0, off));
  if (fgiHasSecondRibbon(r8, off, showAlong)) { // @0x5d64c / @0x5da54
    pushFgiWrapBlits({
      draws, clip, horizontal, r8, offset: fgi.offset, span, showAlong, acrossS, showX, showY,
    });
  }
  offset = fgiNextOffset(type, fgi.offset, span, (counter & 1) === 0);
  return { draws, offset };
}
