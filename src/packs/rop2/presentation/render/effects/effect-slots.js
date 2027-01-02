// @ts-check
/** effects effect-slots — split module (see facade for the full native-source header). */
import { resolveEffectDrawnFrame } from '../../../domain/effect-math.js';
import { drawSpriteCell, getMaxFrame } from '../sprite.js';
import { containerImages } from '../room.js';
import { blitRop2SpritePart } from '../rop2-draw.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';
import { EFFECT_SLOT_COUNT, EFFECT_ANCHOR, toS8, pad2, FOCUS_LINE_SPRITE, FOCUS_LINE_IMAGE, FOCUS_LINE_ANCHOR, defaultEffectTempFactory, paintOneWidePart } from './shared.js';

/**
 * @typedef {Record<string, any>} FxCamState - session camFx view (snapshot().camFx).
 * @typedef {Record<string, any>} FxOverlayOp - one planned overlay op.
 * @typedef {{ has: (name: string) => boolean }} FxContainerNames - manifest record-name set.
 * @typedef {(name: string) => any} FxParseDefinition
 * @typedef {{ containerNames: FxContainerNames, parseDefinition: FxParseDefinition }} FxResolverOpts
 * @typedef {(w: number, h: number) => any} FxMakeTemp
 */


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
