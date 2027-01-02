// @ts-check
/**
 * Pack-2 event effect layer (EventMgr_drawEffSprite 0x3be48 + the screen
 * overlays of EventMgr_Render 0x3fb08). Pure planners/painters over the VM's
 * effect cells; native decode in .analysis/rop2/opening-cinematic.md and
 * .analysis/rop2/intro-sprite-fix.md.
 *
 * Slots mirror ev+0x3c8/+0x410 (`loadEvtSpr 0x3e7b4`): { id, mot, mode, pos,
 * frame, loaded }. `loaded` is the Gbm handle check (`0x3be7c`): a record id
 * with no `i/IMG_EVT_%02d` container or no `s/SPR_EVT_%02d` definition still
 * occupies its slot (count++, op12 can match it) but never draws — the
 * fail-closed shape for the corrupt 90:53 `a=43` site.
 *
 * Wide (9-byte) parts are NOT plain blits: SP_drawSprite routes them to
 * DM_DrawEffect 0x3662c (bl 0x721f4) with flip, rotation, scale, blend and
 * alpha args, and the painter below rasterizes that call exactly (565-domain
 * blend table + byte alpha + top-left placement + flip/angle fold). Narrow
 * parts keep the plain centred drawImage path.
 */
import { fbClipBounds565, getBlendTable565 } from '../../../../platform/primitives/rgb565.js';
import {
  EFFECT_WIDE_BLEND_NAMES as PLATFORM_EFFECT_WIDE_BLEND_NAMES,
  effectBlendTableValue as platformEffectBlendTableValue,
  paintMaskShape as platformPaintMaskShape,
  paintOneWidePart as platformPaintOneWidePart,
  paintRoomBackground as platformPaintRoomBackground,
  paintWidePartOp as platformPaintWidePartOp,
} from '../../../../platform/primitives/raster565.js';
import { pctToAlpha255 } from '../../../../platform/primitives/alpha-domains.js';
import { resolveEffectDrawnFrame, rop2Change255Alpha } from '../../domain/effect-math.js';
import { drawSpriteCell, getMaxFrame } from './sprite.js';
import { containerImages } from './room.js';
import { blitRop2SpritePart } from './rop2-draw.js';
import { rop2Css565, dmFillRectAlphaRGB, dmFillRectBlendingRGB, dmFillRectBlendingAlphaRGB, dmFillRectRGB, dmProdLcdMosaic, rop2Fb565 } from './prim565.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../domain/patches/policy.js';

/**
 * @typedef {Record<string, any>} FxCamState - session camFx view (snapshot().camFx).
 * @typedef {Record<string, any>} FxOverlayOp - one planned overlay op.
 * @typedef {{ has: (name: string) => boolean }} FxContainerNames - manifest record-name set.
 * @typedef {(name: string) => any} FxParseDefinition
 * @typedef {{ containerNames: FxContainerNames, parseDefinition: FxParseDefinition }} FxResolverOpts
 * @typedef {(w: number, h: number) => any} FxMakeTemp
 */

/** Two EvtSpr slots (the `ev[0x458] > 1` guard at 0x3e7e8). */
export const EFFECT_SLOT_COUNT = 2;

/** SP_drawSprite anchor on this path (hardcoded 0x12 at 0x3bf08). */
export const EFFECT_ANCHOR = 0x12;

/**
 * @param {number} byte
 * @returns {number}
 */
const toS8 = (byte) => (byte << 24) >> 24;

/**
 * @param {any} id
 * @returns {string}
 */
const pad2 = (id) => String(id).padStart(2, '0');

/**
 * Record pair for an effect id (the `"%s%02d","i/IMG_EVT_"` sprintf at
 * 0x3e7f8-0x3e83c). No range check: unknown ids build names that miss, and
 * the slot stays unloaded — the native missing-file shape.
 */
/**
 * @param {any} id
 * @returns {string}
 */
export function effectImageRecordName(id) {
  return `i/IMG_EVT_${pad2(id)}`;
}

/**
 * @param {any} id
 * @returns {string}
 */
export function effectSpriteRecordName(id) {
  return `s/SPR_EVT_${pad2(id)}`;
}

/**
 * VM resolver over manifest records + sprite definitions. `containerNames`
 * is the manifest record-name set; `parseDefinition(name)` parses a sprite
 * definition by name (null when absent) — injected so this module stays
 * hex/Buffer-free for the browser.
 */
/**
 * @param {FxResolverOpts} opts
 * @returns {any}
 */
export function createEvtSprResolver(opts) {
  const { containerNames, parseDefinition } = opts;
  const parsed = new Map();
  /**
   * @param {any} id
   * @returns {any}
   */
  const definition = (id) => {
    const name = effectSpriteRecordName(id);
    if (parsed.has(name)) return parsed.get(name);
    const record = parseDefinition(name) || null;
    parsed.set(name, record);
    return record;
  };
  return {
    definition,
    /**
     * @param {any} id
     * @returns {boolean}
     */
    loadable(id) {
      return containerNames.has(effectImageRecordName(id)) && definition(id) !== null;
    },
    /** SP_getMaxFrame(mot, dir 0) 0x719b4; -1 when the mot is unusable. */
    /**
     * @param {any} id
     * @param {any} mot
     * @returns {number}
     */
    maxFrame(id, mot) {
      const record = definition(id);
      if (!record) return -1;
      return getMaxFrame(record, mot, 0);
    },
  };
}

/** The op56 focus-line overlay pair (EventMgr_loadFocusLine 0x3bde8 stages
 *  `s/SPR_CCTR` + `i/IMG_CCTR`, 0x86010/0x86020). */
export const FOCUS_LINE_SPRITE = 's/SPR_CCTR';
export const FOCUS_LINE_IMAGE = 'i/IMG_CCTR';

/** SP_drawSprite anchor on the focus-line path (hardcoded 0x12 at 0x3bbd4). */
export const FOCUS_LINE_ANCHOR = 0x12;

/**
 * VM resolver over the fixed CCTR pair, mirroring createEvtSprResolver:
 * `containerNames` is the manifest record-name set; `parseDefinition(name)`
 * parses a sprite definition by name (null when absent) — injected so this
 * module stays hex/Buffer-free for the browser.
 */
/**
 * @param {FxResolverOpts} opts
 * @returns {any}
 */
export function createFocusLineResolver(opts) {
  const { containerNames, parseDefinition } = opts;
  /** @type {any} */ let parsed = null;
  let parsedDone = false;
  const definition = () => {
    if (!parsedDone) {
      parsed = parseDefinition(FOCUS_LINE_SPRITE) || null;
      parsedDone = true;
    }
    return parsed;
  };
  return {
    definition,
    loadable() {
      return containerNames.has(FOCUS_LINE_IMAGE) && definition() !== null;
    },
    /** SP_getMaxFrame(action 0, dir 0) 0x719b4; -1 when unusable. */
    /**
     * @returns {number}
     */
    maxFrame() {
      const record = definition();
      if (!record) return -1;
      return getMaxFrame(record, 0, 0);
    },
  };
}

/**
 * Position mode d = s8(slot+0x02) to screen origin (0x3bea0 table, PC+8):
 * 0=(0,0) 1=(W,0) 2=(0,H) 3=(W,H) 4=(W/2,H/2), default (0,0). LCD words are
 * live-device reads (0x85xx _lcdG); the port passes the live canvas size —
 * never baked.
 */
/**
 * @param {number} pos
 * @param {number} lcdW
 * @param {number} lcdH
 * @returns {{ x: number, y: number }}
 */
export function effectSlotOrigin(pos, lcdW, lcdH) {
  switch (toS8(pos)) {
    case 0: return { x: 0, y: 0 };
    case 1: return { x: lcdW, y: 0 };
    case 2: return { x: 0, y: lcdH };
    case 3: return { x: lcdW, y: lcdH };
    case 4: return { x: Math.trunc(lcdW / 2), y: Math.trunc(lcdH / 2) };
    default: return { x: 0, y: 0 };
  }
}

/**
 * Plan both slots for paint. `childMeta(id)` returns the manifest child
 * metas for the slot's container (or null). Skipped slots report why.
 */
/**
 * @param {any} slots
 * @returns {boolean}
 */
function hasVisibleEffectSlot(slots) {
  return Array.isArray(slots) && slots.some((slot) => slot !== null && slot.loaded !== false && toS8(slot.mode) !== -1);
}

/**
 * @param {any} slots
 * @param {{ definition: (id: any) => any, childMeta: (id: any) => any, lcdW: number, lcdH: number, maxFrame: (id: any, mot: any) => number, passIndex?: number, policy?: any }} opts
 * @returns {any[]}
 */
export function planEffectSlots(slots, opts) {
  const { definition, childMeta, lcdW, lcdH, maxFrame, passIndex = 0, policy = null } = opts;
  if (passIndex > 0 && hasVisibleEffectSlot(slots)
    && applyRoP2Patch(resolveRoP2PatchPolicy(policy), 'ROP2-B22', 'EventMgr_Render:suppress-talk-plan-effect-slots', { passIndex })) {
    return [];
  }
  const plans = [];
  for (let index = 0; index < EFFECT_SLOT_COUNT; index += 1) {
    const slot = slots[index];
    if (!slot) {
      plans.push({ slot: index, skipped: 'empty' });
      continue;
    }
    if (slot.loaded === false) {
      plans.push({ slot: index, id: slot.id, skipped: 'unloaded' });
      continue;
    }
    if (toS8(slot.mode) === -1) {
      plans.push({ slot: index, id: slot.id, skipped: 'hidden' });
      continue;
    }
    const record = definition(slot.id);
    const meta = childMeta(slot.id);
    if (!record || !meta) {
      plans.push({ slot: index, id: slot.id, skipped: 'missing-art' });
      continue;
    }
    const max = maxFrame(slot.id, slot.mot);
    // S04-02: use the pre-step snapshot (native draws @0x3bf3c then advances
    // @0x3bf40); fall back to resolveEffectDrawnFrame for held or un-stepped.
    // ORIGINAL-BUG P2-S04-04: passIndex selects pass 0 or talk pass 1.
    const passDrawn = (slot.drawnPasses && slot.drawnPasses.length > passIndex)
      ? slot.drawnPasses[passIndex]
      : slot.drawnFrame;
    const drawn = (passDrawn != null && toS8(slot.mode) !== 2)
      ? passDrawn : resolveEffectDrawnFrame(slot, max);
    const { x, y } = effectSlotOrigin(slot.pos, lcdW, lcdH);
    const cell = drawSpriteCell(record, containerImages(meta), {
      action: slot.mot,
      dir: 0,
      cell: drawn,
      flags: EFFECT_ANCHOR,
      x,
      y,
      firstFrame: false,
      bindings: 'lenient',
    });
    plans.push({
      slot: index,
      id: slot.id,
      mot: slot.mot,
      mode: slot.mode,
      pos: slot.pos,
      frame: slot.frame,
      drawn,
      drawnCell: cell.drawnCell,
      cellSkipped: cell.skipped,
      x,
      y,
      parts: cell.parts,
    });
  }
  return plans;
}

/**
 * Plan the op56 focus-line overlay for paint (EventMgr_drawFocusLine
 * 0x3bb84): action 0, dir 0, the s8 counter as the cell, at the LCD centre
 * (_lcdG+0x48/+0x4a 0x3bbc0/0x3bbd0 — the live canvas halves, never baked)
 * with anchor 0x12. Overrun clamps to cell 0 inside drawSpriteCell
 * (SP_drawSprite 0x72024-0x72058); firstFrame stays off (raw native cell).
 */
/**
 * @param {any} state
 * @param {{ definition: () => any, childMeta: () => any, lcdW: number, lcdH: number }} opts
 * @returns {any}
 */
export function planFocusLine(state, opts) {
  const { definition, childMeta, lcdW, lcdH } = opts;
  if (!state?.active) return { skipped: 'empty' };
  if (state.loaded === false) return { skipped: 'unloaded' };
  const record = definition();
  const meta = childMeta();
  if (!record || !meta) return { skipped: 'missing-art' };
  const drawn = toS8(state.drawnFrame ?? state.frame); // use pre-step snapshot (S04-02)
  const x = Math.trunc(lcdW / 2);
  const y = Math.trunc(lcdH / 2);
  const cell = drawSpriteCell(record, containerImages(meta), {
    action: 0,
    dir: 0,
    cell: drawn,
    flags: FOCUS_LINE_ANCHOR,
    x,
    y,
    firstFrame: false,
    bindings: 'lenient',
  });
  return {
    slot: 'focus',
    frame: state.frame & 0xff,
    drawn,
    drawnCell: cell.drawnCell,
    cellSkipped: cell.skipped,
    x,
    y,
    parts: cell.parts,
  };
}

/**
 * Paint one focus-line plan through the shared sprite leaf (narrow blits +
 * the exact 565 wide-part rasterizer — SPR_CCTR cell 0 is eight wide parts).
 * Rotated/blended numeric-slot wide parts go through the exact wide rasterizer
 * directly (matching GM_DrawEffectClip 0x4bcc0 -> 0x4b51c).
 */
/**
 * @param {any} ctx
 * @param {any} plan
 * @param {any} resolveChild
 * @param {FxMakeTemp} makeTemp
 * @returns {any}
 */
export function paintFocusLine(ctx, plan, resolveChild, makeTemp = defaultEffectTempFactory) {
  if (!plan || plan.skipped) return { painted: false, skipped: plan?.skipped ?? 'empty', parts: 0 };
  const out = paintEffectSlots(ctx, [{ ...plan, slot: 'focus' }], resolveChild, makeTemp);
  return { ...out, painted: true, x: plan.x, y: plan.y, drawn: plan.drawn, drawnCell: plan.drawnCell };
}

/* ------------------------------------------- wide parts: the DM_DrawEffect path
 *
 * A wide part's bytes map to DM_DrawEffect args at SP_drawSprite 0x72114-0x721a0
 * (verified against the disassembly, see intro-sprite-fix.md):
 *   flip   = EFFECT_MODE[p8 & 3]      -> part.mode (0x10 plain, 8 H, 4 V)
 *   angle  = p6 << 1                  -> effectParams.arg6 (rotation, degrees)
 *   scaleX = p4 << 2, scaleY = p5 << 2 -> effectParams.arg4/arg5 (percent)
 *   blend  = p8 >> 2                  -> part.scale (DM blend-mode slot)
 *   alpha  = p7                       -> effectParams.arg7 (ALPHA BYTE 0..255)
 *   mode 5 + anchor 0x12 are hardcoded (0x72180/0x72184).
 *
 * Three port traps, all of which the old painter fell into:
 * 1. `part.scale` is the blend slot, not a scale, and the alpha is the p7
 *    BYTE (part.alpha255; the p7 byte reaches GM_DrawEffectClip as the alpha
 *    arg, 0x72190). Read them here.
 * 2. Placement is uniformly CENTRED (GM_DrawEffectClip dispatch 0x4bcc0 ->
 *    leaves 0x51b04/0x50010 hardcoded anchor 0x12 -> GM_CalcAnchor 0x4ad64:
 *    x -= w>>1, y -= h>>1). Paint at drawSpriteCell's left/top/boxW/boxH —
 *    never re-derive it here.
 * 3. The blend runs in the 565 domain through the DM_SetBlendingTable565 table
 *    (identity slot order, built once by DM_Initialize 0x37fac) with the leaf
 *    alpha quantize (R/B alpha>>3, green (alpha&0xF8)>>2, dst-green LSB
 *    dropped) and the opaque-iff-alpha>=248 rule. Canvas composites
 *    ('multiply' etc.) work in sRGB bytes and miss by rounding, so exact
 *    parts are rasterized per-pixel below.
 */

/** DM blend slots (full 18-slot table; canonical definition in `raster565.js`). */
export const EFFECT_WIDE_BLEND_NAMES = PLATFORM_EFFECT_WIDE_BLEND_NAMES;

/** One blend-table entry T(blend, src5, dst5) for Pack 2 (`mode5Divisor: 32`, `FF-08`). */
/**
 * @param {number} blend
 * @param {number} s
 * @param {number} d
 * @returns {(number|null)}
 */
export function effectBlendTableValue(blend, s, d) {
  return platformEffectBlendTableValue(blend, s, d, 32);
}

const UP5 = new Uint8Array(32);
for (let i = 0; i < 32; i += 1) UP5[i] = (i << 3) | (i >> 2);
const UP6 = new Uint8Array(64);
for (let i = 0; i < 64; i += 1) UP6[i] = (i << 2) | (i >> 4);

/**
 * @param {number} w
 * @param {number} h
 * @returns {any}
 */
function defaultEffectTempFactory(w, h) {
  const doc = typeof document === 'undefined' ? null : document;
  if (!doc) {
    throw new Error('rop2 effects: wide-part raster needs a temp canvas (pass makeTemp; no document in this lane)');
  }
  const canvas = doc.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d', { willReadFrequently: true }) };
}

/**
 * @param {any} ctx
 * @param {any} plan
 * @param {any} part
 * @param {any} image
 * @param {any} makeTemp
 * @returns {any}
 */
function paintOneWidePart(ctx, plan, part, image, makeTemp) {
  return platformPaintOneWidePart(ctx, plan, part, image, makeTemp);
}

/** Shared wide-part paint op (backed by `src/platform/primitives/raster565.js`). */
/**
 * @param {any} ctx
 * @param {any} part
 * @param {any} image
 * @param {FxMakeTemp} makeTemp
 * @param {string} label
 * @returns {any}
 */
export function paintWidePartOp(ctx, part, image, makeTemp = defaultEffectTempFactory, label = 'room') {
  return platformPaintWidePartOp(ctx, part, image, makeTemp, label);
}

/** Map_drawMapImg / Map_EffdrawMap background blit (backed by `raster565.js`). */
/**
 * @param {any} ctx
 * @param {any} image
 * @param {any} opts
 * @returns {any}
 */
export function paintRoomBackground(ctx, image, opts = {}) {
  return platformPaintRoomBackground(ctx, image, { makeTemp: defaultEffectTempFactory, ...opts });
}

/**
 * @param {any} ctx
 * @param {any[]} plans
 * @param {any} resolveChild
 * @param {FxMakeTemp} makeTemp
 * @returns {any}
 */
export function paintEffectSlots(ctx, plans, resolveChild, makeTemp = defaultEffectTempFactory) {
  let parts = 0;
  let images = 0;
  const skipped = [];
  /** @type {any[]} */ const wide = [];
  /** @type {any[]} */ const fallback = [];
  for (const plan of plans) {
    if (plan.skipped) {
      skipped.push(`${plan.slot}:${plan.skipped}`);
      continue;
    }
    for (const part of plan.parts) {
      const image = resolveChild(plan, part.child);
      if (!image) {
        skipped.push(`${plan.slot}:missing-child-${part.child}`);
        continue;
      }
      // blitRop2SpritePart drops the wide painter's return value, so this
      // adapter (over paintOneWidePart with this plan/makeTemp) collects the
      // audit/skip/fallback classification as before; mirror parts keep the
      // SP_drawSprite flip semantics (@0x72274-0x722f0) inside the helper.
      /** @type {(wideCtx: any, widePart: any, wideImage: any) => any} */ const paintWidePart = (wideCtx, widePart, wideImage) => {
        const result = paintOneWidePart(wideCtx, plan, widePart, wideImage, makeTemp);
        if (result.skipped) skipped.push(result.skipped);
        if (result.fallback) fallback.push(result.fallback);
        wide.push(result.audit);
        return result;
      };
      blitRop2SpritePart(ctx, part, image, { paintWidePartOp: paintWidePart, tag: 'effects' });
      parts += 1;
    }
    images += 1;
  }
  return { slots: plans.length, images, parts, skipped, wide, fallback };
}

/**
 * @param {number} color
 * @returns {string}
 */
export function color24ToCss(color) {
  // Every pack-2 fill stores the packed RGB565 pen (MC_grpGetPixelFromRGB
  // @0x77e68): the canvas colour is that word, replicated (prim565.js).
  return rop2Css565((color >>> 0) & 0x00ffffff);
}

/** Map-delete solid fill (Map_drawMap head 0x5f0d0) / black event clear. */
/**
 * @param {any} ctx
 * @param {number} color
 * @param {number} w
 * @param {number} h
 * @returns {any}
 */
export function paintMapDeleteFill(ctx, color, w, h) {
  if (ctx?.fb?.words instanceof Uint16Array) {
    dmFillRectRGB(ctx, 0, 0, w, h, color >>> 0);
  } else {
    ctx.fillStyle = color24ToCss(color);
    ctx.fillRect(0, 0, w, h);
  }
  return { fill: 'mapDelete', color: color >>> 0, w, h };
}

/**
 * Device rect for a `ctx.fb.words` fast path: the requested rect clipped to
 * the framebuffer and `fb.clip` (`fbClipBounds565`). Null when the fb cannot
 * be addressed as words (the caller keeps its Canvas2D loop); an empty
 * intersection still returns a rect so the caller's loops no-op in place
 * instead of falling back to a full-frame `getImageData`.
 */
/**
 * @param {any} fb
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @returns {any}
 */
function fbWordsRect(fb, x, y, w, h) {
  if (!(fb?.words instanceof Uint16Array)) return null;
  const width = Number.isInteger(fb.width) && fb.width > 0 ? fb.width : 0;
  const height = Number.isInteger(fb.height) && fb.height > 0 ? fb.height : 0;
  if (!width || !height) return null;
  const [cx0, cy0, cx1, cy1] = fbClipBounds565(fb);
  return {
    words: fb.words,
    width,
    x0: Math.max(0, Math.trunc(x), cx0),
    y0: Math.max(0, Math.trunc(y), cy0),
    x1: Math.min(width, Math.trunc(x + w), cx1),
    y1: Math.min(height, Math.trunc(y + h), cy1),
  };
}

/** `paintFadeOverlay` modes 1..17 straight on `fb.words`: the same
 *  blend-table + quantised-alpha math as the Canvas2D loop below, read and
 *  written as 565 words (the dst fields are the exact inverse of the
 *  replicate-expanded bytes that loop reads). False when not word-addressable. */
/**
 * @param {any} fb
 * @param {number} color
 * @param {number} alpha01
 * @param {number} w
 * @param {number} h
 * @param {number} mode
 * @returns {boolean}
 */
function paintFadeOverlayWords(fb, color, alpha01, w, h, mode) {
  const r = fbWordsRect(fb, 0, 0, w, h);
  if (!r) return false;
  const T = getBlendTable565(32);
  const base = mode << 10;
  const unsigned = color >>> 0; // validated native/mobile word is 0x00RRGGBB
  const sRBase = base + ((((unsigned >>> 16) & 0xff) >> 3) << 5);
  const sGBase = base + ((((unsigned >>> 8) & 0xff) >> 3) << 5);
  const sBBase = base + (((unsigned & 0xff) >> 3) << 5);
  const alpha255 = Math.min(255, Math.max(0, Math.trunc(alpha01 * 255)));
  const a5 = alpha255 >> 3;
  const a6 = (alpha255 & 0xf8) >> 2;
  if (a5 === 31) {
    for (let y = r.y0; y < r.y1; y += 1) {
      let p = y * r.width + r.x0;
      for (let x = r.x0; x < r.x1; x += 1, p += 1) {
        const word = r.words[p];
        const tR = T[sRBase + (word >> 11)];
        const tG = T[sGBase + (((word >> 5) & 0x3f) >> 1)];
        const tB = T[sBBase + (word & 0x1f)];
        r.words[p] = (((tR & 0x1f) << 11) | (((tG << 1) & 0x3f) << 5) | (tB & 0x1f)) & 0xffff;
      }
    }
  } else {
    const a5inv = 31 - a5;
    const a6inv = 62 - a6;
    for (let y = r.y0; y < r.y1; y += 1) {
      let p = y * r.width + r.x0;
      for (let x = r.x0; x < r.x1; x += 1, p += 1) {
        const word = r.words[p];
        const dR = word >> 11;
        const dG5 = ((word >> 5) & 0x3f) >> 1;
        const dB = word & 0x1f;
        const tR = T[sRBase + dR];
        const tG = T[sGBase + dG5];
        const tB = T[sBBase + dB];
        const oR = ((tR * a5 + dR * a5inv) >> 5) & 0x1f;
        const oG = (((tG << 1) * a6 + (dG5 << 1) * a6inv) >> 6) & 0x3f;
        const oB = ((tB * a5 + dB * a5inv) >> 5) & 0x1f;
        r.words[p] = ((oR << 11) | (oG << 5) | oB) & 0xffff;
      }
    }
  }
  return true;
}

/** Fullscreen map-fade / PTone overlay.
 *
 * mode 0 is DM_FillRectAlphaRGB (ordinary source-over). PTone modes 8/10/11
 * are DM_FillRectBlendingAlphaRGB / DM_FillRectBlendingRGB: apply the same
 * 32x32 RGB565 lookup table and quantised alpha lerp as the exact wide-part
 * rasterizer above. In particular, mode 8 is subtractive; painting its
 * purple source as an opaque CSS rectangle used to replace the whole opening
 * frame with #6f19e8 instead of blending it with the picture underneath.
 */
/**
 * @param {any} ctx
 * @param {number} color
 * @param {number} alpha01
 * @param {number} w
 * @param {number} h
 * @param {number} mode
 * @returns {any}
 */
export function paintFadeOverlay(ctx, color, alpha01, w, h, mode = 0) {
  if (!(alpha01 > 0)) return { overlay: 'none', alpha: 0 };
  if (mode !== 0 && Number.isInteger(mode) && mode > 0 && mode <= 17) {
    // Rop2Fb565 lane: same 565 math straight on the words, no readback.
    if (paintFadeOverlayWords(ctx?.fb, color, alpha01, w, h, mode)) {
      return { overlay: 'fade', color: color >>> 0, alpha: alpha01, mode, w, h };
    }
    const dst = ctx.getImageData(0, 0, w, h);
    const dp = dst.data;
    const T = getBlendTable565(32);
    const base = mode << 10;
    const unsigned = color >>> 0; // validated native/mobile word is 0x00RRGGBB
    const sRBase = base + ((((unsigned >>> 16) & 0xff) >> 3) << 5);
    const sGBase = base + ((((unsigned >>> 8) & 0xff) >> 3) << 5);
    const sBBase = base + (((unsigned & 0xff) >> 3) << 5);
    const alpha255 = Math.min(255, Math.max(0, Math.trunc(alpha01 * 255)));
    const a5 = alpha255 >> 3;
    const a5inv = 31 - a5;
    const a6 = (alpha255 & 0xf8) >> 2;
    const a6inv = 62 - a6;
    const opaque = a5 === 31;
    if (opaque) {
      for (let i = 0; i < dp.length; i += 4) {
        const tR = T[sRBase + (dp[i] >> 3)];
        const tG = T[sGBase + (dp[i + 1] >> 3)];
        const tB = T[sBBase + (dp[i + 2] >> 3)];
        dp[i] = UP5[tR & 0x1f];
        dp[i + 1] = UP6[(tG << 1) & 0x3f];
        dp[i + 2] = UP5[tB & 0x1f];
        dp[i + 3] = 255;
      }
    } else {
      for (let i = 0; i < dp.length; i += 4) {
        const dR = dp[i] >> 3;
        const dG5 = dp[i + 1] >> 3;
        const dB = dp[i + 2] >> 3;
        const tR = T[sRBase + dR];
        const tG = T[sGBase + dG5];
        const tB = T[sBBase + dB];
        dp[i] = UP5[((tR * a5 + dR * a5inv) >> 5) & 0x1f];
        dp[i + 1] = UP6[(((tG << 1) * a6 + (dG5 << 1) * a6inv) >> 6) & 0x3f];
        dp[i + 2] = UP5[((tB * a5 + dB * a5inv) >> 5) & 0x1f];
        dp[i + 3] = 255;
      }
    }
    ctx.putImageData(dst, 0, 0);
    return { overlay: 'fade', color: unsigned, alpha: alpha01, mode, w, h };
  }
  // mode 0 = DM_FillRectAlphaRGB (EventMgr_Render @0x3fd64): the 565
  // read-modify-write at the PERCENT, never canvas source-over.
  const pct = Math.round(Math.min(1, Math.max(0, alpha01)) * 100);
  if (fbWordsRect(ctx?.fb, 0, 0, w, h)) {
    // Same PERCENT->byte + lerp math as dmFillRectAlphaRGB, on the words.
    fillRectAlphaRGB565(ctx, 0, 0, w, h, (color >>> 0) & 0xffffff, pct);
  } else {
    dmFillRectAlphaRGB(ctx, 0, 0, w, h, pct, (color >>> 0) & 0xffffff);
  }
  return { overlay: 'fade', color: color >>> 0, alpha: alpha01, mode, w, h };
}

/**
 * EventMgr_Render's PTone arm (0x3fc34..0x3fdd8, [+0x4a4] on): mode 0 ->
 * DM_FillRectAlphaRGB(0, 0, W, H, level, colour) (0x3fd64, the level byte
 * [+0x4a6] as a PERCENT); any other mode -> s8(target [+0x4ae]) > 100 ?
 * DM_FillRectBlendingRGB(mode, colour) (0x3fc84, opaque) :
 * DM_FillRectBlendingAlphaRGB(mode, DM_change255Alpha(s8(level)), colour)
 * (0x3fdd8) — every one 565-exact (prim565.js). `ptone` = the session block
 * ({ mode, level, target, color }). The audit keeps paintFadeOverlay's shape.
 */
/**
 * @param {any} ctx
 * @param {any} ptone
 * @param {number} w
 * @param {number} h
 * @returns {any}
 */
export function paintRoP2PTone(ctx, ptone, w, h) {
  const mode = ptone.mode & 0xff;
  const level = ptone.level & 0xff;
  const color = (ptone.color >>> 0) & 0xffffff;
  const audit = { overlay: 'fade', color: ptone.color >>> 0, alpha: level / 100, mode, w, h };
  if (mode === 0) {
    if (level === 0) return { overlay: 'none', alpha: 0 };
    dmFillRectAlphaRGB(ctx, 0, 0, w, h, level, color);
    return audit;
  }
  if (mode > 17) return { ...audit, overlay: 'fade-unmodelled-mode' };
  const target = ((ptone.target ?? 0) << 24) >> 24;
  if (target > 100) {
    dmFillRectBlendingRGB(ctx, 0, 0, w, h, mode, color);
    return { ...audit, opaque: true };
  }
  dmFillRectBlendingAlphaRGB(ctx, 0, 0, w, h, mode, rop2Change255Alpha(level), color);
  return audit;
}

/**
 * Mosaic overlay: level = block size in px (DM_ProdLcdMosaic 0x37920
 * idivmods w/h by level). Nearest down/up scale through a caller-provided
 * temp canvas (browser: document canvas; tests: software factory).
 */
/**
 * @param {any} ctx
 * @param {number} level
 * @param {number} w
 * @param {number} h
 * @param {any} makeTemp
 * @param {any} rand
 * @returns {any}
 */
export function paintMosaicOverlay(ctx, level, w, h, makeTemp, rand = null) {
  if (!(level > 0)) return { overlay: 'none', level: 0 };
  // EventMgr_Render @0x3fd30: DM_ProdLcdMosaic(0, 0, W, H, level) — the exact
  // 565 block sampler (prim565.js) over the caller's UM_Rand stream.
  if (typeof rand === 'function' && rop2Fb565(ctx).exact) {
    const how = dmProdLcdMosaic(ctx, 0, 0, w, h, level, rand);
    if (how === 'exact') return { overlay: 'mosaic', level, w, h, exact: true };
  }
  const smallW = Math.max(1, Math.trunc(w / level));
  const smallH = Math.max(1, Math.trunc(h / level));
  const temp = makeTemp(smallW, smallH);
  temp.ctx.save();
  temp.ctx.imageSmoothingEnabled = false;
  temp.ctx.drawImage(ctx.canvas, 0, 0, w, h, 0, 0, smallW, smallH);
  temp.ctx.restore();
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(temp.canvas, 0, 0, smallW, smallH, 0, 0, w, h);
  ctx.restore();
  return { overlay: 'mosaic', level, w, h };
}

/* ---------------------------------------------- camera-effect overlay layer
 *
 * `Map_procCamera 0x60698` advances the `[camera+0x22..0x51]` cells the
 * op49..62 setters arm (mirrored into the VM's `session.camFx`), and
 * `Map_drawMap 0x5f0a8` paints them AFTER the objects (and the cursor,
 * 0x5f6e4), in this order: the camera-state switch 0x5f6f4 (flash 3,
 * shake bars 4/19, cover 5/6, blind 7/8, iris 14/15, map fade 16, pinlight
 * 20), then the tone tint 0x5f954 (gated by [camera+0x3c] ONLY — a tint that
 * finished its ramp stays painted until op62 turns it off). Everything here is
 * a PURE planner (`planCameraFxOverlays`, state → geometry) plus a thin
 * executor (`paintCameraFxOverlay`); every op is byte-decoded (`exact`):
 *   - flash 0x5ff2c: DM_FillRectRGB of the MAP SHOW RECT [camera+8..0xe]
 *     (never the DP box) on even [camera+0x27] frames;
 *   - blind 0x5fd4c: (showH/20) black stripes at showY+20i, each
 *     (state 7 ? [+0x29] : [+0x27]) * [+0x26] tall, full show width;
 *   - cover 0x5fe18: ONE black region of extent step*(state 5 ? [+0x29] :
 *     [+0x27]) growing from the edge [camera+0x2b] names (0 top, 1 bottom,
 *     2 left, 3 right, >3 nothing); step = idiv(dir>1 ? showW : showH, arm
 *     count) 0x5c9f4-0x5ca18. The 3-band soft edge has width [camera+0x25],
 *     which nothing ever writes in the calloc'd block (Map_loadMap 0x60fa8),
 *     so it paints nothing;
 *   - iris 0x5fc60: DM_ProcLcdShape(W>>1, H>>1, 0, [+0x2a], frame) 0x3785c
 *     → DM_MaskShape 0x37410 (black outside a feathered circle);
 *   - shake bars 0x5fe6c: the black slivers the shaken background uncovers
 *     at a map edge (camera at 0 / at maxCam);
 *   - tone 0x5f954-0x5f9a4/0x60400/0x6045c: full LCD, PERCENT alpha
 *     ([camera+0x3e]) through DM_FillRectAlphaRGB when [+0x4f]==0, else the
 *     565 blend table ([+0x4f] = slot) with DM_change255Alpha (target <= 100)
 *     or opaque (target > 100).
 * The pinlight art (state 20) and the zoom/flashlight spots ([+0x2e]/[+0x2f],
 * states 9..12) belong to the camera-move machinery the VM does not run; they
 * are not emitted.
 */

/* ------------------------------------------------------------ op25 sky */

/**
 * EventMgr_drawSkyImg 0x3c1b0 — the draw calls of ONE frame for the
 * `drawn` {phase, counter} the sky walk recorded (src/game/rop2/sky.js), in
 * the golden-vector format (tests/fixtures/rop2-parity-room-visuals):
 *   ['fill', [0, 0, W, H, 0]]                       DM_FillRectRGB 0x3c1ec
 *   phase 0 0x3c2ac: ['clip', {sky 0}] + ['alphaFill', [0,0,W,H,pct,0xffffff]]
 *     pct = u8(100 - 5*counter) while s8(counter)*-5 >= -100 else 0
 *     (0x3c330-0x3c378 — the white fade-in over sky 0);
 *   phase 1 0x3c3f0: ['clip', {sky 0}]            (the hold);
 *   phase 2 0x3c474: ['effect', {sky 1}] + ['effect', {sky 0, alpha =
 *     DM_change255Alpha(100 - 5*counter)}]          (the cross-fade);
 *   phase 3 0x3c380: ['effect', {sky 1}].
 * Every blit is centred (anchor 0x12) on (_lcdG+0x48, _lcdG+0x4a) = (W>>1,
 * H>>1); the sky-0 clip box is W x sky-0 height from src (0,0), flip 0x10,
 * 100/100, blend 0, mode 5. `sky0`/`sky1` = { w, h } of the staged images.
 */
/**
 * @param {any} drawn
 * @param {{ lcdW: number, lcdH: number, sky0: any, sky1: any }} opts
 * @returns {any}
 */
export function planRoP2SkyDraw(drawn, opts) {
  const { lcdW, lcdH, sky0, sky1 } = opts;
  if (!drawn) return [];
  /** @type {any[]} */ const ops = [['fill', [0, 0, lcdW, lcdH, 0]]];
  const cx = lcdW >> 1;
  const cy = lcdH >> 1;
  const phase = s8(drawn.phase);
  const counter = drawn.counter & 0xff;
  /** @type {(img: any, alpha: number) => any} */ const eff = (img, alpha) => ['effect', {
    x: cx, y: cy, img: [img.w, img.h], flip: 0x10, angle: 0, scaleX: 100, scaleY: 100, blend: 0, alpha, mode: 5, anchor: 0x12,
  }];
  const clip0 = ['clip', {
    x: cx, y: cy, clipW: lcdW, clipH: sky0.h & 0xffff, img: [sky0.w, sky0.h], srcX: 0, srcY: 0,
    flip: 0x10, angle: 0, scaleX: 100, scaleY: 100, blend: 0, alpha: 0xff, mode: 5, anchor: 0x12,
  }];
  const fadePct = () => ((s8(counter) * -5) >= -100 ? ((counter * -5) + 100) & 0xff : 0); // @0x3c33c-0x3c364
  if ((drawn.phase & 0xff) === 0) {
    ops.push(clip0);
    ops.push(['alphaFill', [0, 0, lcdW, lcdH, fadePct(), 0x00ffffff]]);
  } else if (phase === 1) {
    ops.push(clip0);
  } else if (phase === 2) {
    ops.push(eff(sky1, 0xff));
    // @0x3c4e0-0x3c524: s16 of the s8 byte → DM_change255Alpha.
    const pct = (s8(counter) * -5) >= -100 ? s8((counter * -5) + 100) : 0;
    ops.push(eff(sky0, rop2Change255Alpha(pct)));
  } else if (phase === 3) {
    ops.push(eff(sky1, 0xff));
  }
  return ops;
}

/** Execute planRoP2SkyDraw ops. GM_CalcAnchor 0x12 centres the blit box
 *  (x - (w>>1), y - (h>>1)); the clip box is the sky-0 window, the effect
 *  box the whole image. blend 0 / alpha 0xff take the plain leaf; a lower
 *  alpha the blending leaf (the same 565 rasterizer the room uses). */
/**
 * @param {any} ctx
 * @param {any[]} ops
 * @param {any} images
 * @param {FxMakeTemp} makeTemp
 * @returns {any}
 */
export function paintRoP2SkyOps(ctx, ops, images = {}, makeTemp = defaultEffectTempFactory) {
  let blits = 0;
  let effectIndex = 0;
  for (const [kind, a] of ops) {
    if (kind === 'fill') {
      const [x, y, w, h, color] = a;
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.fillStyle = color24ToCss(color);
      ctx.fillRect(x, y, w, h);
      ctx.restore();
    } else if (kind === 'alphaFill') {
      const [x, y, w, h, pct, color] = a;
      fillRectAlphaRGB565(ctx, x, y, w, h, color, pct);
    } else if (kind === 'clip' || kind === 'effect') {
      // the clip arm always blits sky 0; the effect arm blits sky 1 then (in
      // phase 2) sky 0 — matched by size, the call order breaks a tie.
      const image = kind === 'clip' ? images.sky0 : pickSkyImage(images, a.img, effectIndex);
      if (kind === 'effect') effectIndex += 1;
      if (!image || a.alpha === 0) continue; // alpha 0: the blending leaf leaves the frame
      const bw = kind === 'clip' ? a.clipW : a.img[0];
      const bh = kind === 'clip' ? a.clipH : a.img[1];
      const left = a.x - (bw >> 1);
      const top = a.y - (bh >> 1);
      paintRoomBackground(ctx, image, {
        left: left - (a.srcX ?? 0), top: top - (a.srcY ?? 0), clip: [left, top, bw, bh],
        blend: a.blend === 0 && a.alpha === 0xff ? null : a.blend, alpha255: a.alpha, makeTemp,
      });
      blits += 1;
    }
  }
  return { sky: ops.length > 0 ? 'drawn' : 'none', blits, ops: ops.length };
}

/**
 * @param {any} images
 * @param {number[]} size
 * @param {number} order
 * @returns {any}
 */
function pickSkyImage(images, size, order) {
  const [w, h] = size;
  const fits = ['sky0', 'sky1'].filter((k) => images[k] && images[k].width === w && images[k].height === h);
  if (fits.length === 1) return images[fits[0]];
  return order === 0 ? (images.sky1 ?? null) : (images.sky0 ?? null);
}

/** Execute planRoP2FgiFrame draws (src/render/rop2/room.js) with the loaded
 *  fgi image: GM_DrawEffectClip anchor 9 = the clip box's top-left, the
 *  image placed at (x - srcX, y - srcY) and clipped to the box (the
 *  Map_drawMapImg equivalence paintRoomBackground already carries); blend 0
 *  + alpha 0xff take the plain leaf, anything else the 565 blending leaf. */
/**
 * @param {any} ctx
 * @param {any[]} draws
 * @param {any} image
 * @param {FxMakeTemp} makeTemp
 * @returns {any}
 */
export function paintRoP2FgiDraws(ctx, draws, image, makeTemp = defaultEffectTempFactory) {
  let blits = 0;
  if (!image) return { fgi: draws.length > 0 ? 'missing-image' : 'none', blits };
  for (const d of draws) {
    let x; let y; let w; let h; let sx = 0; let sy = 0; let blend; let alpha;
    if (d[0] === 'clip') {
      [, x, y, w, h, sx, sy, , , , , blend, alpha] = d;
    } else if (d[0] === 'effect') {
      [, x, y, w, h, , , , , blend, alpha] = d;
    } else continue;
    if (!(w > 0) || !(h > 0)) continue; // an empty clip box draws nothing
    paintRoomBackground(ctx, image, {
      left: x - sx, top: y - sy, clip: [x, y, w, h],
      blend: blend === 0 && alpha === 0xff ? null : blend, alpha255: alpha, makeTemp,
    });
    blits += 1;
  }
  return { fgi: blits > 0 ? 'drawn' : 'none', blits };
}

/** [camera+0x2d] covered/blind terminal: Map_drawMap 0x5f13c early-returns
 *  while set, so the room (bg + objects + overlays) is NOT painted. */
/**
 * @param {any} camFx
 * @returns {boolean}
 */
export function cameraFxHidesRoom(camFx) {
  return !!(camFx && camFx.covered !== 0);
}

/** Show box fallback: the full live device (never a baked 240/400/296). */
/**
 * @param {any} showBox
 * @param {any} lcdW
 * @param {any} lcdH
 * @returns {any[]}
 */
function cameraFxShowBox(showBox, lcdW, lcdH) {
  if (Array.isArray(showBox) && showBox.length === 4) return showBox.slice();
  if (showBox && Number.isFinite(showBox.x)) return [showBox.x | 0, showBox.y | 0, showBox.w | 0, showBox.h | 0];
  return [0, 0, lcdW, lcdH];
}

/**
 * @param {number} v
 * @returns {number}
 */
const s8 = (v) => ((v & 0xff) << 24) >> 24;
/**
 * @param {number} a
 * @param {number} b
 * @returns {number}
 */
const cdiv = (a, b) => (b === 0 ? 0 : Math.trunc(a / b));

/** DM_FillRectAlphaRGB 0x33d14 percent -> byte (`alpha-domains.js`). */
/**
 * @param {number} pct
 * @returns {number}
 */
export function rop2PercentToAlpha255(pct) {
  return pctToAlpha255(pct);
}

/** Map_drawMap 0x5fe6c-0x5ff28 (+ tails 0x604c4-0x605cc): the black bars a
 *  shake offset uncovers at a map edge. X: sx>0 with camX-sx<0 → a bar sx
 *  wide at showX; sx<0 with camX-sx>maxCamX → a bar -sx wide at
 *  showX+showW+sx. Y likewise with camY/maxCamY/showY/showH. */
/**
 * @param {{ shakeX?: number, shakeY?: number, camera?: any, box: any }} opts
 * @returns {any[]}
 */
export function planShakeBars(opts) {
  const { shakeX = 0, shakeY = 0, camera = {}, box } = opts;
  const [showX, showY, showW, showH] = box;
  const camX = camera.x ?? 0;
  const camY = camera.y ?? 0;
  const maxX = camera.maxX ?? 0;
  const maxY = camera.maxY ?? 0;
  const sx = s8(shakeX);
  const sy = s8(shakeY);
  const bars = [];
  if (sx > 0 && camX - sx < 0) {
    bars.push([Math.max(s8(showX - sx), showX), showY, sx, showH]); // @0x6053c-0x60574
  }
  if (camX - sx > maxX && sx < 0) {
    bars.push([showX + showW + sx, showY, -sx, showH]); // @0x60594-0x605c0
  }
  if (sy > 0 && camY - sy < 0) {
    bars.push([showX, Math.max(s8(showY - sy), showY), showW, sy]); // @0x604dc-0x60518
  }
  if (camY - sy > maxY && sy < 0) {
    bars.push([showX, showY + showH + sy, showW, -sy]); // @0x5feec-0x5ff1c
  }
  return bars;
}

/** State-3 flash op (even count frames only), or null. */
/**
 * @param {FxCamState} camFx
 * @param {any[]} box
 * @returns {any}
 */
function planCameraFxFlashOp(camFx, box) {
  if ((camFx.count & 1) !== 0) return null;
  // @0x5ff40-0x5ff78: mode 0 → 0 (black), 1 → 0x00ffffff, else 0x00ff0000.
  const flashWord = camFx.flashMode === 0 ? 0x00000000 : camFx.flashMode === 1 ? 0x00ffffff : 0x00ff0000;
  return { kind: 'flash', exact: true, box, color: flashWord, alpha01: 1 };
}

/** Shake-bar op for states 4/19, or null when no bar is uncovered. */
/**
 * @param {FxCamState} camFx
 * @param {any[]} box
 * @param {any} camera
 * @returns {any}
 */
function planCameraFxShakeOp(camFx, box, camera) {
  const bars = planShakeBars({ shakeX: camFx.shakeX, shakeY: camFx.shakeY, camera, box });
  if (bars.length === 0) return null;
  return { kind: 'shakeBar', exact: true, box, rects: bars, color: 0x00000000, alpha01: 1 };
}

/** Cover/wipe op for states 5/6, or null for an unknown direction or empty extent. */
/**
 * @param {FxCamState} camFx
 * @param {any[]} box
 * @param {number} state
 * @returns {any}
 */
function planCameraFxCoverOp(camFx, box, state) {
  const [showX, showY, showW, showH] = box;
  // S03-03: Map_drawMap @0x5fe30 draws with pre-increment camera+0x29 (progressDrawn)
  const frames = state === 5 ? ((camFx.progressDrawn ?? camFx.progress) & 0xff) : (camFx.count & 0xff); // @0x5fe30/@0x5fe34
  const dir = camFx.coverSpeed & 0xff; // [camera+0x2b]
  const armCount = camFx.coverArmCount ?? null;
  const span = dir > 1 ? showW : showH; // @0x5c9f4 bls: dir<=1 -> showH
  const step = Number.isInteger(armCount) ? (cdiv(span, armCount) & 0xff) : (camFx.step & 0xff);
  const extent = frames * step;
  let rect = null;
  if (dir === 0) rect = [showX, showY, showW, extent]; // @0x600e8 → top
  else if (dir === 1) rect = [showX, showY + showH - extent, showW, extent]; // @0x601e0 → bottom
  else if (dir === 2) rect = [showX, showY, extent, showH]; // @0x60058 → left
  else if (dir === 3) rect = [showX + showW - extent, showY, extent, showH]; // @0x5ff88 → right
  if (!rect || !(rect[2] > 0) || !(rect[3] > 0)) return null;
  return { kind: 'cover', exact: true, box: rect, color: 0x00000000, alpha01: 1 };
}

/** Blind-stripes op for states 7/8, or null when no stripe is painted. */
/**
 * @param {FxCamState} camFx
 * @param {any[]} box
 * @param {number} state
 * @returns {any}
 */
function planCameraFxBlindOp(camFx, box, state) {
  const [showX, showY, showW, showH] = box;
  // S03-03: Map_drawMap @0x5fd6c draws with pre-increment camera+0x29 (progressDrawn)
  const frames = state === 7 ? ((camFx.progressDrawn ?? camFx.progress) & 0xff) : (camFx.count & 0xff); // @0x5fd6c/@0x5fd70
  const h = frames * (camFx.step & 0xff); // @0x5fdb4 mul
  const stripes = cdiv(showH, 20) & 0xff; // @0x5fd78 smull 0x66666667 asr#3
  const rects = [];
  if (h > 0) for (let i = 0; i < stripes; i += 1) rects.push([showX, showY + 20 * i, showW, h]);
  if (rects.length === 0) return null;
  return { kind: 'blind', exact: true, box, rects, color: 0x00000000, alpha01: 1 };
}

/** Iris/circle mask op for states 14/15. */
/**
 * @param {FxCamState} camFx
 * @param {any[]} lcd
 * @param {number} lcdW
 * @param {number} lcdH
 * @param {number} state
 * @returns {any}
 */
function planCameraFxCircleOp(camFx, lcd, lcdW, lcdH, state) {
  // ORIGINAL-BUG P2-S04-09: Map_procCamera @0x609bc ends circle close at count 10 with radius 100 left, abruptly jumping to covered
  // DM_ProcLcdShape @0x3785c: centre (W>>1, H>>1), step [camera+0x2a].
  const frame = state === 14 ? (camFx.progress & 0xff) : (camFx.count & 0xff); // @0x5fc84/@0x5fc88
  const cx = lcdW >> 1;
  const cy = lcdH >> 1;
  const step = camFx.circleRadius & 0xff;
  const maxDist = Math.max(lcdW - cx, cy, cx, lcdH - cy); // @0x3788c-0x378ac
  const left = cdiv(maxDist, step) - frame; // @0x378b4-0x378bc
  const mask = left < 0
    ? { full: true }
    : { cx, cy, shape: 1, radius: left * Math.max(step, 1) }; // DM_ProcLcdRevShape @0x37848 — shape r2=1 @0x5fc8c (hard edge)
  return { kind: 'circle', exact: true, box: lcd, mask, color: 0x00000000, alpha01: 1 };
}

/**
 * Zoom spotlight op: states 9..11 paint only in phase [+0x28] == 1
 * (0x5fcf8-0x5fd40, the zoom-in squeeze); state 12 paints every frame
 * (0x5fcb0-0x5fcec, the zoom-out widening). Null when the phase gate bites.
 */
/**
 * @param {FxCamState} camFx
 * @param {any[]} box
 * @param {any} camera
 * @param {any[]} lcd
 * @param {number} state
 * @returns {any}
 */
function planCameraFxZoomOp(camFx, box, camera, lcd, state) {
  if (state >= 9 && state <= 11 && (camFx.phase & 0xff) !== 1) return null;
  return zoomSpotlight(camFx, box, camera, lcd, (camFx.count & 0xff) * s16(camFx.zoomRadius ?? 0) + 60);
}

/** State-16 map-fade op, or null without a fade or above level 100. */
/**
 * @param {any} mapFade
 * @param {any[]} lcd
 * @returns {any}
 */
function planCameraFxFadeOp(mapFade, lcd) {
  if (!mapFade) return null;
  // @0x5fc0c-0x5fc54: level (u8) <= 100 → DM_FillRectAlphaRGB(0,0,W,H,
  // 100-level %, [camera+0x48]).
  const level = mapFade.level & 0xff;
  if (level > 100) return null;
  return { kind: 'fade', exact: true, box: lcd, color: (mapFade.color ?? 0) >>> 0, alphaPct: (100 - level) & 0xff, mode: 0 };
}

/** Tone tint op ([camera+0x3c] gate, independent of the camera state), or null. */
/**
 * @param {FxCamState} camFx
 * @param {any[]} lcd
 * @returns {any}
 */
function planCameraFxToneOp(camFx, lcd) {
  const tone = camFx.tone;
  if (!tone || tone.on === 0) return null;
  const mode = tone.tail & 0xff; // [camera+0x4f]
  const color = (tone.color ?? 0) >>> 0;
  if (mode === 0) {
    return { kind: 'tone', exact: true, box: lcd, color, alphaPct: tone.alpha & 0xff, mode: 0 }; // @0x6045c
  }
  if (s8(tone.target ?? 0) <= 100) {
    return { kind: 'tone', exact: true, box: lcd, color, alpha255: rop2Change255Alpha(tone.alpha), mode }; // @0x60400
  }
  return { kind: 'tone', exact: true, box: lcd, color, alpha255: 0xff, mode }; // @0x5f978 DM_FillRectBlendingRGB
}

/**
 * Op63 udada flash op (0x5f9b0-0x5faa8, after the tone): the value the
 * frame's drawMap pass painted (before its 0x5fa28 increment) picks an
 * opaque full-LCD DM_FillRectBlendingRGB — 1/2: mode 0xe (|s-d|) colour
 * 0x16585f (0x5faac, literal 0x60050); 4: mode 1 (min) 0x300e04
 * (0x5fa7c, 0x6004c); 5: mode 2 (max) 0x004b55 (0x5f9e4 mov ip,#0x4b00;
 * add #0x55); 0/3/6: nothing.
 */
/**
 * @param {FxCamState} camFx
 * @param {any[]} lcd
 * @returns {any}
 */
function planCameraFxUdadaOp(camFx, lcd) {
  const ud = s8(camFx.udadaDrawn ?? -1);
  if (ud === 1 || ud === 2) return { kind: 'udada', exact: true, box: lcd, color: 0x16585f, alpha255: 0xff, mode: 0xe };
  if (ud === 4) return { kind: 'udada', exact: true, box: lcd, color: 0x300e04, alpha255: 0xff, mode: 1 };
  if (ud === 5) return { kind: 'udada', exact: true, box: lcd, color: 0x004b55, alpha255: 0xff, mode: 2 };
  return null;
}

/** The camera-state switch arm (0x5f6f4) as one op or null. */
/**
 * @param {any} opts
 * @returns {any}
 */
function planCameraFxStateOp(opts) {
  const { camFx, state, box, camera, lcd, lcdW, lcdH, mapFade, pinLight } = opts;
  if (state >= 9 && state <= 12) return planCameraFxZoomOp(camFx, box, camera, lcd, state);
  switch (state) {
    case 3: return planCameraFxFlashOp(camFx, box);
    case 4:
    case 19: return planCameraFxShakeOp(camFx, box, camera);
    case 5:
    case 6: return planCameraFxCoverOp(camFx, box, state);
    case 7:
    case 8: return planCameraFxBlindOp(camFx, box, state);
    case 14:
    case 15: return planCameraFxCircleOp(camFx, lcd, lcdW, lcdH, state);
    case 20: return planPinLight(camFx.progress & 0xff, { lcdW, lcdH, pinLight }); // @0x5fadc: the pinlight
    case 16: return planCameraFxFadeOp(mapFade, lcd);
    default: return null;
  }
}

/**
 * State → ordered overlay draw ops (Map_drawMap order). `camFx` is the
 * renderer view (`snapshot().camFx` / `session.camFx`). Options:
 *  - `showBox` the map show rect [camera+8..0xe] (Map_initVar; live);
 *  - `camera` { x, y, maxX, maxY } the live camera words (shake bars);
 *  - `mapFade` { level, color } the state-16 cells ([camera+0x4c]/[+0x48]).
 * Ops: `{ kind, exact, box, color, alpha01 }` solid fills, plus `rects`
 * (several fills), `mask` (DM_MaskShape) or `alphaPct`/`mode` (tone/fade).
 */
/**
 * @param {FxCamState} camFx
 * @param {{ lcdW?: number, lcdH?: number, showBox?: any, camera?: any, mapFade?: any, pinLight?: any }} opts
 * @returns {any[]}
 */
export function planCameraFxOverlays(camFx, opts = {}) {
  const { lcdW, lcdH, showBox, camera, mapFade, pinLight } = opts;
  /** @type {any[]} */ const overlays = [];
  if (!camFx) return overlays;
  const box = cameraFxShowBox(showBox, lcdW, lcdH);
  const lcd = [0, 0, lcdW, lcdH];
  // Covered terminal: DM_FillRectRGB(0,0,W,H, black) @0x5f188 then the
  // @0x5f144 early return — nothing below is ever reached.
  if (camFx.covered !== 0) {
    overlays.push({ kind: 'covered', exact: true, box: lcd, color: 0x00000000, alpha01: 1 });
    return overlays;
  }
  const state = s8(camFx.state ?? 0);
  const stateOp = planCameraFxStateOp({ camFx, state, box, camera, lcd, lcdW, lcdH, mapFade, pinLight });
  if (stateOp) overlays.push(stateOp);
  // @0x5f948-0x5f950 → @0x60374: the zoomed-in spotlight latch [camera+0x2e]
  // (set by the zoom-in terminal, dropped by zoom-out) holds a radius-60
  // DM_MaskShape on the zoom centre after the state switch, before the tone.
  if ((camFx.zoomHold ?? 0) & 0xff) overlays.push(zoomSpotlight(camFx, box, camera, lcd, 60, 'zoomHold'));
  // Tone @0x5f954: [camera+0x3c] gates it — NOT the camera state.
  const toneOp = planCameraFxToneOp(camFx, lcd);
  if (toneOp) overlays.push(toneOp);
  // op63 udada flash @0x5f9b0-0x5faa8 (after the tone): see planCameraFxUdadaOp.
  const udadaOp = planCameraFxUdadaOp(camFx, lcd);
  if (udadaOp) overlays.push(udadaOp);
  return overlays;
}

/**
 * @param {number} v
 * @returns {number}
 */
const s16 = (v) => ((v & 0xffff) << 16) >> 16;

/** The i/IMG_PL half's x offset from _lcdG+0x48 per [+0x29] (0x5fb04 switch
 *  arms: -0x27 0x602c4, -0x22 0x5f754, -0x1c 0x60314, 7 0x60300, 0xb
 *  0x602ec..0x60364) and the closing white fill percent (0x602d8 0x14 ..
 *  0x60328 0x64; 0xff = none). Black frames 0-2/7-8/23-24/27-28 (0x60284). */
const PINLIGHT_BLACK = new Set([0, 1, 2, 7, 8, 23, 24, 27, 28]);
/**
 * @param {number} p
 * @returns {{ off: number, pct: number }}
 */
function pinLightStep(p) {
  if (p <= 19) return { off: -0x27, pct: 0xff };
  if (p <= 34) return { off: -0x22, pct: 0xff };
  if (p <= 40) return { off: -0x1c, pct: 0xff };
  if (p <= 45) return { off: 7, pct: 0xff };
  if (p <= 50) return { off: 0xb, pct: 0xff };
  if (p <= 53) return { off: 0xb, pct: 0x14 };
  if (p <= 56) return { off: 0xb, pct: 0x28 };
  if (p <= 59) return { off: 0xb, pct: 0x3c };
  if (p <= 62) return { off: 0xb, pct: 0x50 };
  return { off: 0xb, pct: 0x64 };
}

/**
 * Map_drawMap state-20 arm 0x5fadc (op58 Map_setPinLight; emulated guest,
 * tests/rop2-parity-camera-moves): progress [+0x29]
 *  - 0-2/7-8/23-24/27-28: DM_FillRectBlendingRGB(0,0,W,H, mode 0, black)
 *  - <= 0x41: GM_DrawEffect(i/IMG_PL, cx+off, (H-h)>>1, flip 0x10, 100/100,
 *    blend 3, alpha 0xff, anchor 9) and the H-mirrored twin (flip 8, anchor
 *    0x21) at cx-off (0x5f800/0x5f86c); black side bars when r8 = (W-w) -
 *    (cx+off) > 0 (0x5f894/0x5f8b8); DM_FillRectBlendingRGB(0,0,W,H, 3,
 *    0xa37c66) (0x5f8ec); a white DM_FillRectAlphaRGB of the step's percent
 *    unless 0xff (0x5f924)
 *  - 0x42: Map_freePinLight only (0x5f93c).
 * `pinLight` carries the loaded image ({ image, width, height }).
 */
/**
 * @param {number} progress
 * @param {{ lcdW?: number, lcdH?: number, pinLight?: any }} opts
 * @returns {any}
 */
export function planPinLight(progress, opts = {}) {
  const { lcdW, lcdH, pinLight } = opts;
  const lcdWpx = /** @type {number} */ (lcdW);
  const lcdHpx = /** @type {number} */ (lcdH);
  const lcd = [0, 0, lcdWpx, lcdHpx];
  if (PINLIGHT_BLACK.has(progress)) return { kind: 'pinlight', exact: true, box: lcd, progress, steps: [{ prim: 'DM_FillRectBlendingRGB', fill: lcd, mode: 0, color: 0 }] };
  if (progress > 0x41) return null;
  if (!pinLight || !Number.isInteger(pinLight.width) || !Number.isInteger(pinLight.height)) {
    return { kind: 'pinlight', exact: false, box: lcd, progress, steps: [], missing: 'i/IMG_PL' };
  }
  const { off, pct } = pinLightStep(progress);
  const cx = lcdWpx >> 1; // _lcdG+0x48
  const y = (lcdHpx - pinLight.height) >> 1; // @0x5f7c0
  const x1 = off + cx; // anchor 9: top-left
  const x2 = cx - off; // anchor 0x21: right edge
  const bar = (lcdWpx - pinLight.width) - x1; // @0x5f7fc
  /** @type {any[]} */ const steps = [
    { prim: 'GM_DrawEffect', x: x1, y, anchor: 9, blit: { left: x1, top: y, flip: 0x10 } },
    { prim: 'GM_DrawEffect', x: x2, y, anchor: 0x21, blit: { left: x2 - pinLight.width, top: y, flip: 0x08 } },
  ];
  if (bar > 0) {
    steps.push({ prim: 'DM_FillRectRGB', fill: [0, 0, bar, lcdHpx], mode: 0, color: 0 });
    steps.push({ prim: 'DM_FillRectRGB', fill: [lcdWpx - bar, 0, bar, lcdHpx], mode: 0, color: 0 });
  }
  steps.push({ prim: 'DM_FillRectBlendingRGB', fill: lcd, mode: 3, color: 0xa37c66 });
  if (pct !== 0xff) steps.push({ prim: 'DM_FillRectAlphaRGB', alphaFill: lcd, pct, color: 0x00ffffff });
  return { kind: 'pinlight', exact: true, box: lcd, progress, image: pinLight.image ?? null, width: pinLight.width, height: pinLight.height, steps };
}

/**
 * @param {any} ctx
 * @param {any} op
 * @returns {any}
 */
function paintPinLight(ctx, op) {
  let blits = 0;
  for (const step of op.steps) {
    if (step.blit) {
      if (!op.image) continue;
      const res = paintWidePartOp(ctx, {
        op: 'drawEffect', child: 'pinlight', left: step.blit.left, top: step.blit.top, boxW: op.width, boxH: op.height,
        mode: step.blit.flip, scale: 3, alpha255: 0xff, angle: 0,
        effectParams: { arg4: 100, arg5: 100, arg6: 0, arg7: 0xff },
      }, op.image, defaultEffectTempFactory, 'pinlight');
      if (!res.skipped) blits += 1;
    } else if (step.fill) {
      const [x, y, w, h] = step.fill;
      if (step.mode === 0 && ctx?.fb?.words instanceof Uint16Array) {
        dmFillRectRGB(ctx, x, y, w, h, step.color); // black bars straight on the words
      } else if (step.mode === 0) {
        ctx.save();
        ctx.globalAlpha = 1;
        ctx.fillStyle = color24ToCss(step.color);
        ctx.fillRect(x, y, w, h);
        ctx.restore();
      } else {
        paintFadeOverlay(ctx, step.color, 1, w, h, step.mode);
      }
    } else if (step.alphaFill) {
      const [x, y, w, h] = step.alphaFill;
      fillRectAlphaRGB565(ctx, x, y, w, h, step.color, step.pct);
    }
  }
  return { overlay: 'pinlight', exact: op.exact, progress: op.progress, blits, steps: op.steps.length };
}

/** The zoom spotlight DM_MaskShape op: centre = [+0x1c]/[+0x1e] + the
 *  unshaken s16(showX - camX)/(showY - camY) (Map_drawMap sp+0x48/+0x44,
 *  0x5f194/0x5f198), shape 0 (feathered), over the whole LCD. */
/**
 * @param {any} camFx
 * @param {any} box
 * @param {any} camera
 * @param {any} lcd
 * @param {number} radius
 * @param {string} kind
 * @returns {any}
 */
function zoomSpotlight(camFx, box, camera, lcd, radius, kind = 'zoom') {
  const ox = s16(box[0] - (camera?.x ?? 0));
  const oy = s16(box[1] - (camera?.y ?? 0));
  return {
    kind, exact: true, box: lcd,
    mask: { cx: s16(camFx.zoomX ?? 0) + ox, cy: s16(camFx.zoomY ?? 0) + oy, shape: 0, radius },
    color: 0x00000000, alpha01: 1,
  };
}

/** DM_FillRectAlphaRGB 0x33d14, 565 arm 0x33ecc-0x33f54: a = pct*255/100,
 *  out R5 = (inv*R8d + a*R8s)>>11, G6 = (inv*G8d + a*G8s)>>10, B5 likewise,
 *  with d8 = d5<<3 / g6<<2 and inv = 255-a. pct 0 draws nothing (0x33d28). */
/**
 * @param {any} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {...number} tail
 * @returns {number}
 */
export function fillRectAlphaRGB565(ctx, x, y, w, h, ...tail) {
  const [color, pct] = tail;
  const a = rop2PercentToAlpha255(pct);
  if ((pct & 0xff) === 0) return 0;
  // Rop2Fb565 lane: identical percent lerp on the words (dst fields are the
  // exact inverse of the expanded bytes read below), `fb.clip` honoured.
  const rect = fbWordsRect(ctx?.fb, x, y, w, h);
  if (rect) {
    const inv = 255 - a;
    const unsigned = color >>> 0;
    const sR = (unsigned >>> 16) & 0xff;
    const sG = (unsigned >>> 8) & 0xff;
    const sB = unsigned & 0xff;
    for (let yy = rect.y0; yy < rect.y1; yy += 1) {
      let p = yy * rect.width + rect.x0;
      for (let xx = rect.x0; xx < rect.x1; xx += 1, p += 1) {
        const word = rect.words[p];
        const r5 = ((inv * (((word >> 11) & 0x1f) << 3) + a * sR) >> 11) & 0x1f;
        const g6 = ((inv * (((word >> 5) & 0x3f) << 2) + a * sG) >> 10) & 0x3f;
        const b5 = ((inv * ((word & 0x1f) << 3) + a * sB) >> 11) & 0x1f;
        rect.words[p] = ((r5 << 11) | (g6 << 5) | b5) & 0xffff;
      }
    }
    return (rect.x1 - rect.x0) * (rect.y1 - rect.y0);
  }
  const cw = ctx.canvas.width;
  const ch = ctx.canvas.height;
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(cw, x + w);
  const y1 = Math.min(ch, y + h);
  if (x1 <= x0 || y1 <= y0) return 0;
  const inv = 255 - a;
  const unsigned = color >>> 0;
  const sR = (unsigned >>> 16) & 0xff;
  const sG = (unsigned >>> 8) & 0xff;
  const sB = unsigned & 0xff;
  const img = ctx.getImageData(x0, y0, x1 - x0, y1 - y0);
  const dp = img.data;
  for (let i = 0; i < dp.length; i += 4) {
    const r5 = ((inv * ((dp[i] >> 3) << 3) + a * sR) >> 11) & 0x1f;
    const g6 = ((inv * ((dp[i + 1] >> 2) << 2) + a * sG) >> 10) & 0x3f;
    const b5 = ((inv * ((dp[i + 2] >> 3) << 3) + a * sB) >> 11) & 0x1f;
    dp[i] = UP5[r5];
    dp[i + 1] = UP6[g6];
    dp[i + 2] = UP5[b5];
    dp[i + 3] = 255;
  }
  ctx.putImageData(img, x0, y0);
  return (x1 - x0) * (y1 - y0);
}

/** DM_MaskShape 0x37410 (backed by `src/platform/primitives/raster565.js`). */
/**
 * @param {any} ctx
 * @param {any} opts
 * @param {number} lcdW
 * @param {number} lcdH
 * @returns {any}
 */
export function paintMaskShape(ctx, opts, lcdW, lcdH) {
  return platformPaintMaskShape(ctx, opts, lcdW, lcdH);
}

/** Execute one planned overlay op. Returns a small audit record; a no-op
 *  paints nothing and reports it. */
/**
 * @param {any} ctx
 * @param {any} op
 * @param {any} opts
 * @returns {any}
 */
export function paintCameraFxOverlay(ctx, op, opts = null) {
  if (!op) return { overlay: 'none', kind: null, exact: false };
  if (op.kind === 'pinlight') return paintPinLight(ctx, op);
  if (op.mask) {
    const [, , w, h] = op.box;
    const res = paintMaskShape(ctx, op.mask, w, h);
    return { overlay: op.kind, exact: op.exact, ...res };
  }
  if (op.kind === 'tone' || op.kind === 'fade' || op.kind === 'udada') {
    const [x, y, w, h] = op.box;
    if (op.mode === 0) {
      const pixels = fillRectAlphaRGB565(ctx, x, y, w, h, op.color, op.alphaPct);
      return { overlay: pixels > 0 ? op.kind : 'none', exact: op.exact, color: op.color >>> 0, alphaPct: op.alphaPct, mode: 0, box: [x, y, w, h] };
    }
    // ORIGINAL-BUG P2-S04-06 (gated under Approved ROP2-B22): Map_drawMap @0x60400 passes tone alpha directly to
    // DM_FillRectBlendingAlphaRGB without a zero-alpha guard. Fixed-point weights 31/62
    // still darken the framebuffer at alpha=0. Route through dmFillRectBlendingAlphaRGB.
    const alphaByte = op.alpha255 ?? Math.round((op.alphaPct ?? 0) * 2.55);
    if (alphaByte === 0
      && applyRoP2Patch(resolveRoP2PatchPolicy(opts?.policy), 'ROP2-B22', 'Map_drawMap:skip-zero-alpha-tone-blend', { kind: op.kind, mode: op.mode })) {
      return {
        overlay: 'none',
        exact: op.exact,
        color: op.color >>> 0,
        alpha: 0,
        alpha255: 0,
        mode: op.mode,
        box: [x, y, w, h],
      };
    }
    dmFillRectBlendingAlphaRGB(ctx, x, y, w, h, op.mode, alphaByte, op.color);
    return {
      overlay: op.kind,
      exact: op.exact,
      color: op.color >>> 0,
      alpha: alphaByte / 255,
      alpha255: alphaByte,
      mode: op.mode,
      box: [x, y, w, h],
    };
  }
  if (!(op.alpha01 > 0)) return { overlay: 'none', kind: op.kind ?? null, exact: op.exact ?? false };
  const rects = op.rects ?? [op.box];
  ctx.save();
  ctx.globalAlpha = Math.min(1, Math.max(0, op.alpha01));
  ctx.fillStyle = color24ToCss(op.color);
  for (const [x, y, w, h] of rects) ctx.fillRect(x, y, w, h);
  ctx.restore();
  return { overlay: op.kind, exact: op.exact, color: op.color >>> 0, alpha: op.alpha01, box: op.box.slice(), rects: rects.length };
}

/**
 * op18 `Map_EffdrawMap 0x5e64c` mirror (p2a-op18-effdrawmap-state-only).
 * `EventMgr_Render 0x3fbbc` marshals kind = [em+0x3b4] and alpha =
 * [em+0x3b2]&0xff through GM_DrawEffectClip 0x4bcc0 (DM blend #0x2c, alpha
 * #0x30 — sweep-room-paint §1.2). Corpus: the only live site is kind 17
 * (=0x11, the DM INVERT blend) at armed alpha 0x00ff=255 → an OPAQUE 565-domain
 * INVERT of the whole map. The guards the native applies are checked by the
 * caller (covered [camera+0x2d] / deleted [camera+0x3b] suppress the draw).
 * Returns an audit; a non-invert kind or alpha 0 is a documented no-op.
 */
/**
 * @param {any} px
 * @param {number} i
 * @param {number} alpha255
 * @returns {boolean}
 */
function paintMapDrawInvertPixel(px, i, alpha255) {
  const dR = px[i] >> 3;
  const g6 = px[i + 1] >> 2;
  const dB = px[i + 2] >> 3;
  // RGB565 black (0x0000) is the transparent color key in Map_EffdrawMap (@0x5e64c).
  if ((dR | g6 | dB) === 0) return false;
  if (alpha255 === 255) {
    px[i] = 255 - px[i];
    px[i + 1] = 255 - px[i + 1];
    px[i + 2] = 255 - px[i + 2];
    return true;
  }
  const tR = 31 - dR;
  const dG5 = g6 >> 1;
  const tG = 31 - dG5;
  const tB = 31 - dB;
  const a5 = alpha255 >> 3;
  if (a5 > 30) {
    px[i] = UP5[tR & 0x1f];
    px[i + 1] = UP6[(tG << 1) & 0x3f];
    px[i + 2] = UP5[tB & 0x1f];
    return true;
  }
  const a5inv = 31 - a5;
  const a6 = alpha255 >> 2;
  const a6inv = 62 - a6;
  px[i] = UP5[((tR * a5 + dR * a5inv) >> 5) & 0x1f];
  px[i + 1] = UP6[(((tG << 1) * a6 + (dG5 << 1) * a6inv) >> 6) & 0x3f];
  px[i + 2] = UP5[((tB * a5 + dB * a5inv) >> 5) & 0x1f];
  return true;
}

/** Word-domain twin of paintMapDrawInvertPixel: at alpha 255 the byte-wise
 *  `255 - byte` invert of replicate-expanded channels is exactly `~word`;
 *  below it the same mode-17 lerp on the extracted fields. */
/**
 * @param {any} words
 * @param {number} p
 * @param {number} alpha255
 * @returns {boolean}
 */
function paintMapDrawInvertWord(words, p, alpha255) {
  const word = words[p];
  // RGB565 black (0x0000) is the transparent color key (@0x5e64c).
  if (word === 0) return false;
  if (alpha255 === 255) {
    words[p] = ~word & 0xffff;
    return true;
  }
  const dR = word >> 11;
  const g6 = (word >> 5) & 0x3f;
  const dB = word & 0x1f;
  const tR = 31 - dR;
  const dG5 = g6 >> 1;
  const tG = 31 - dG5;
  const tB = 31 - dB;
  const a5 = alpha255 >> 3;
  if (a5 > 30) {
    words[p] = (((tR & 0x1f) << 11) | (((tG << 1) & 0x3f) << 5) | (tB & 0x1f)) & 0xffff;
    return true;
  }
  const a5inv = 31 - a5;
  const a6 = alpha255 >> 2;
  const a6inv = 62 - a6;
  const r5 = ((tR * a5 + dR * a5inv) >> 5) & 0x1f;
  const oG6 = (((tG << 1) * a6 + (dG5 << 1) * a6inv) >> 6) & 0x3f;
  const b5 = ((tB * a5 + dB * a5inv) >> 5) & 0x1f;
  words[p] = ((r5 << 11) | (oG6 << 5) | b5) & 0xffff;
  return true;
}

/**
 * @param {any} ctx
 * @param {any} effect
 * @param {number} w
 * @param {number} h
 * @returns {any}
 */
export function paintMapDrawEffect(ctx, effect, w, h) {
  if (!effect || !effect.on) return { overlay: 'none', kind: 0, alpha: 0 };
  const kind = effect.kind | 0;
  const alpha255 = (effect.param & 0xff);
  if (alpha255 === 0) return { overlay: 'mapDrawEffect-off', kind, alpha: 0 };
  if (kind !== 17) {
    // Only invert is byte-decoded; any other kind is documented, not guessed.
    return { overlay: 'mapDrawEffect-unmodelled', kind, alpha: alpha255 };
  }
  // Rop2Fb565 lane: identical invert math word-by-word (opaque = ~word).
  const rect = fbWordsRect(ctx?.fb, 0, 0, w, h);
  if (rect) {
    let pixels = 0;
    for (let y = rect.y0; y < rect.y1; y += 1) {
      let p = y * rect.width + rect.x0;
      for (let x = rect.x0; x < rect.x1; x += 1, p += 1) {
        if (paintMapDrawInvertWord(rect.words, p, alpha255)) pixels += 1;
      }
    }
    return { overlay: 'mapDrawEffect-invert', kind, alpha: alpha255, pixels };
  }
  const img = ctx.getImageData(0, 0, w, h);
  const px = img.data;
  let pixels = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (paintMapDrawInvertPixel(px, i, alpha255)) pixels += 1;
  }
  ctx.putImageData(img, 0, 0);
  return { overlay: 'mapDrawEffect-invert', kind, alpha: alpha255, pixels };
}
