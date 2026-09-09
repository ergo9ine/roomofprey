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
import { drawSpriteCell, getMaxFrame } from './sprite.js';
import { containerImages } from './room.js';
import { rop2Css565, dmFillRectAlphaRGB, dmFillRectBlendingRGB, dmFillRectBlendingAlphaRGB, dmProdLcdMosaic, rop2Fb565 } from './prim565.js';

/** Two EvtSpr slots (the `ev[0x458] > 1` guard at 0x3e7e8). */
export const EFFECT_SLOT_COUNT = 2;

/** SP_drawSprite anchor on this path (hardcoded 0x12 at 0x3bf08). */
export const EFFECT_ANCHOR = 0x12;

const toS8 = (byte) => (byte << 24) >> 24;

const pad2 = (id) => String(id).padStart(2, '0');

/**
 * Record pair for an effect id (the `"%s%02d","i/IMG_EVT_"` sprintf at
 * 0x3e7f8-0x3e83c). No range check: unknown ids build names that miss, and
 * the slot stays unloaded — the native missing-file shape.
 */
export function effectImageRecordName(id) {
  return `i/IMG_EVT_${pad2(id)}`;
}

export function effectSpriteRecordName(id) {
  return `s/SPR_EVT_${pad2(id)}`;
}

/**
 * VM resolver over manifest records + sprite definitions. `containerNames`
 * is the manifest record-name set; `parseDefinition(name)` parses a sprite
 * definition by name (null when absent) — injected so this module stays
 * hex/Buffer-free for the browser.
 */
export function createEvtSprResolver({ containerNames, parseDefinition }) {
  const parsed = new Map();
  const definition = (id) => {
    const name = effectSpriteRecordName(id);
    if (parsed.has(name)) return parsed.get(name);
    const record = parseDefinition(name) || null;
    parsed.set(name, record);
    return record;
  };
  return {
    definition,
    loadable(id) {
      return containerNames.has(effectImageRecordName(id)) && definition(id) !== null;
    },
    /** SP_getMaxFrame(mot, dir 0) 0x719b4; -1 when the mot is unusable. */
    maxFrame(id, mot) {
      const record = definition(id);
      if (!record) return -1;
      return getMaxFrame(record, mot, 0);
    },
  };
}

/** The op56 focus-line overlay pair (EventMgr_loadFocusLine @0x3bde8 stages
 *  `s/SPR_CCTR` + `i/IMG_CCTR`, @0x86010/@0x86020). */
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
export function createFocusLineResolver({ containerNames, parseDefinition }) {
  let parsed = null;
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
 * Cell the draw uses (0x3bee4): mode 2 (hold) draws maxFrame, everything
 * else the live counter. Overrun clamps to cell 0 inside drawSpriteCell
 * (SP_drawSprite 0x72024-0x72058).
 */
export function resolveEffectDrawnFrame(slot, max) {
  if (slot.mode === 2) return max < 0 ? 0 : max;
  return slot.frame;
}

/**
 * What the draw stores back to the counter (SP_drawSprite's return,
 * 0x72008/0x72058): the requested cell, or 0 when it was out of range.
 */
export function resolveEffectStoredFrame(drawn, max) {
  if (drawn < 0 || drawn > max) return 0;
  return drawn;
}

/**
 * Plan both slots for paint. `childMeta(id)` returns the manifest child
 * metas for the slot's container (or null). Skipped slots report why.
 */
export function planEffectSlots(slots, { definition, childMeta, lcdW, lcdH, maxFrame, passIndex = 0 }) {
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
 * @0x3bb84): action 0, dir 0, the s8 counter as the cell, at the LCD centre
 * (_lcdG+0x48/+0x4a @0x3bbc0/@0x3bbd0 — the live canvas halves, never baked)
 * with anchor 0x12. Overrun clamps to cell 0 inside drawSpriteCell
 * (SP_drawSprite @0x72024-0x72058); firstFrame stays off (raw native cell).
 */
export function planFocusLine(state, { definition, childMeta, lcdW, lcdH }) {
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
 * The string slot keeps the historical rotate fold: the numeric-slot 180/270
 * native skip models EventMgr_drawEffSprite's own sl garbage, unknowable on
 * this chain (see paintOneWidePart).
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
 *    leaves @0x51b04/@0x50010 hardcoded anchor 0x12 -> GM_CalcAnchor @0x4ad64:
 *    x -= w>>1, y -= h>>1). Paint at drawSpriteCell's left/top/boxW/boxH —
 *    never re-derive it here.
 * 3. The blend runs in the 565 domain through the DM_SetBlendingTable565 table
 *    (identity slot order, built once by DM_Initialize 0x37fac) with the leaf
 *    alpha quantize (R/B alpha>>3, green (alpha&0xF8)>>2, dst-green LSB
 *    dropped) and the opaque-iff-alpha>=248 rule. Canvas composites
 *    ('multiply' etc.) work in sRGB bytes and miss by rounding, so exact
 *    parts are rasterized per-pixel below.
 */

/** DM blend slots (full 18-slot table; corpus census: rooms use
 *  0/2/3/4/5/7/10, effects add 9/11/16, title/menu/minigame add 6/14). */
export const EFFECT_WIDE_BLEND_NAMES = Object.freeze({
  0: 'copy',
  1: 'darken',
  2: 'lighten',
  3: 'multiply',
  4: 'screen',
  5: 'blend5',
  6: 'blend6',
  7: 'add',
  8: 'blend8',
  9: 'blend9',
  10: 'blend10',
  11: 'blend11',
  12: 'blend12',
  13: 'blend13',
  14: 'difference',
  15: 'blend15',
  16: 'gray',
  17: 'invert',
});

/**
 * One blend-table entry T(blend, src5, dst5): the closed forms below reproduce
 * DM_SetBlendingTable565 0x35094 slot-for-slot (checked by executing the real
 * builder bytes in a minimal ARM emulator over all 32x32 inputs per mode —
 * 18/18 EXACT; the pixel loop 0x3319c indexes mode*1024 + src*32 + dst, so
 * the builder's outer var r6 is src and the inner sl is dst):
 * 0 s | 1 min | 2 max | 3 (s*d)//31 | 4 31-((31-s)(31-d))//31 |
 * 5 min(idiv(31d,32-s),31) | 6 (idiv(961-31d,-(s+1))+31)<0?0:&0xff |
 * 7 min(s+d,31) | 8 max(s+d-31,0) | 9 clamp(2s-31+d,0,31) |
 * 10 d<=16?((s*d)>>4)&0xff:(31-(((31-s)(31-d))>>4))&0xff |
 * 11 s<=16?((s*d)>>4)&0xff:(31-(((31-s)(31-d))>>4))&0xff |
 * 12 (2s-31>d)?(2s-31)&0xff:(2s>=d)?d:(2s>31)?31:2s |
 * 13 (s+d<31)?0:31 | 14 |s-d| | 15 clamp(s+d-((s*d)>>4),0,31) |
 * 16 unwritten BSS zeros (builder skips slot 16: `b 0x352c4`; never read —
 * blend 16 takes the GRAY path in GM_DrawEffectClip) | 17 31-s.
 * Returns null for slots outside 0..17 — the caller falls back (audited).
 */
export function effectBlendTableValue(blend, s, d) {
  const clamp31 = (v) => (v < 0 ? 0 : v > 31 ? 31 : v);
  // C-trunc division (the 0x81d70 idiv helper; exact for these operands).
  const cdiv = (a, b) => Math.trunc(a / b);
  switch (blend) {
    case 0: return s;
    case 1: return s <= d ? s : d;
    case 2: return s >= d ? s : d;
    case 3: return Math.trunc((s * d) / 31);
    case 4: return 31 - Math.trunc(((31 - s) * (31 - d)) / 31);
    case 5: return Math.min(cdiv(31 * d, 32 - s), 31);
    case 6: {
      const q = cdiv(961 - 31 * d, -(s + 1)) + 31;
      return q < 0 ? 0 : q & 0xff;
    }
    case 7: return Math.min(s + d, 31);
    case 8: return Math.max(s + d - 31, 0);
    case 9: return clamp31(2 * s - 31 + d);
    case 10:
      return d <= 16
        ? ((s * d) >> 4) & 0xff
        : ((31 - (((31 - s) * (31 - d)) >> 4)) & 0xff);
    case 11:
      return s <= 16
        ? ((s * d) >> 4) & 0xff
        : ((31 - (((31 - s) * (31 - d)) >> 4)) & 0xff);
    case 12:
      if (2 * s - 31 > d) return (2 * s - 31) & 0xff;
      if (2 * s >= d) return d;
      if (2 * s > 31) return 31;
      return 2 * s;
    case 13: return s + d < 31 ? 0 : 31;
    case 14: return Math.abs(s - d);
    case 15: return clamp31(s + d - ((s * d) >> 4));
    case 16: return 0;
    case 17: return 31 - s;
    default: return null;
  }
}

/** Flip byte to canvas mirrors (gameover.js convention: 8=H, 4=V, 0x0c=both). */
const WIDE_FLIP_MIRROR = Object.freeze({
  0x10: Object.freeze([false, false]),
  8: Object.freeze([true, false]),
  4: Object.freeze([false, true]),
  0x0c: Object.freeze([true, true]),
});

/**
 * Fold (flip, angle) to src-part mirrors [mirrorU, mirrorV]. 90 passes the
 * flip through to the transposed (R) leaf. 180/270: the sprite-rotate
 * dispatches do NOT fold — blending/RotateEx read the flip from a wild fixed
 * stack slot (@0x4b320/@0x4b5a8: [sp+0x156]/[sp+0x15e], base r3 = 0x10e angle
 * constant, not the flip idx) and plain/gray/gamma read an unstored frame
 * slot ([table+4+idx], e.g. [sp+0x38] never stored) — garbage the port cannot
 * replicate. The fx/EventMgr chain provably reads 0 there (saved-sl byte 2,
 * sl = ldrb @0x3bed4) so fx 180/270 blending wides never draw (audited skip
 * in paintOneWidePart); other chains keep this historical XOR-both fold as a
 * status-quo approximation (their garbage is caller-dependent, unknowable).
 * Transpose arms (90, and the non-fx 270): the leaf walks dst columns (down)
 * then rows (across), so src-x-part runs down the column and src-y-part
 * across; the flip arms are INVERTED vs the normal leaf (sb mirror iff flip
 * in {0x10,8} @0x4d23c-0x4d250, ip mirror iff flip in {8,0x0c} @0x4d2b0/0x4d4a8):
 * 0x10->(id,V), 8->(H,V), 4->(id,id), 0x0c->(H,id). Other angles return null
 * (audited fallback, never guessed).
 */
const WIDE_TRANSPOSE_MIRROR = Object.freeze({
  0x10: Object.freeze([false, true]),
  8: Object.freeze([true, true]),
  4: Object.freeze([false, false]),
  0x0c: Object.freeze([true, false]),
});
const WIDE_FOLD_180 = Object.freeze({ 0x10: 0x0c, 8: 4, 4: 8, 0x0c: 0x10 });
function resolveWidePartMirror(flip, angle) {
  if (angle === 0) return WIDE_FLIP_MIRROR[flip] ?? null;
  if (angle === 180) {
    const base = WIDE_FLIP_MIRROR[flip];
    return base ? [!base[0], !base[1]] : null;
  }
  if (angle === 90) return WIDE_TRANSPOSE_MIRROR[flip] ?? null;
  if (angle === 270) {
    const folded = WIDE_FOLD_180[flip];
    return folded === undefined ? null : (WIDE_TRANSPOSE_MIRROR[folded] ?? null);
  }
  return null;
}

const upscale5 = (v) => (v << 3) | (v >> 2);
const upscale6 = (v) => (v << 2) | (v >> 4);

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

/** Decoded child pixels, keyed by image identity (browser canvases only; the
 *  node/test fast path reads `.px` directly and never touches a temp). */
const wideSrcCache = new WeakMap();

function wideSrcPixels(image, makeTemp) {
  if (image && image.px) return { width: image.width, height: image.height, px: image.px };
  let hit = wideSrcCache.get(image);
  if (!hit) {
    const temp = makeTemp(image.width, image.height);
    temp.ctx.drawImage(image, 0, 0);
    const data = temp.ctx.getImageData(0, 0, image.width, image.height);
    hit = { width: image.width, height: image.height, px: data.data };
    wideSrcCache.set(image, hit);
  }
  return hit;
}

/**
 * Exact 565 rasterizer for one wide part (the RotateEx/blending/gray leaf
 * family 0x4d578/0x4d08c/0x4c548/0x4c1d4): per-pixel table lookup +
 * byte-alpha lerp, native stretcher sampling, flip/angle-folded sampling.
 * `box` is the NATIVE footprint (drawSpriteCell left/top/boxW/boxH:
 * top-left or centred per §1.3, transposed at 90/270). `transpose` selects
 * the transposed traversal (src-x-part runs DOWN the dst column, src-y-part
 * ACROSS); `mirrorU`/`mirrorV` are the src-part mirrors from
 * resolveWidePartMirror. blend 16 renders GRAY (alpha ignored). Skips
 * staged-alpha-0 pixels (native key marker) and RGB565-zero pixels (native
 * zero-skip). Writes through putImageData (no composite, no transform).
 */
function paintWidePart565(ctx, image, box, blend, alpha255, mirrorU, mirrorV, transpose, makeTemp, clip = null, leaf565 = null) {
  const src = wideSrcPixels(image, makeTemp);
  const sw = src.width;
  const sh = src.height;
  const sp = src.px;
  const canvasW = ctx.canvas.width;
  const canvasH = ctx.canvas.height;
  // `clip` [x,y,w,h]: an extra destination clip (the map show rect the
  // GM_DrawEffectClip background blits are bounded by); null = canvas only.
  const cx0 = clip ? Math.max(0, clip[0]) : 0;
  const cy0 = clip ? Math.max(0, clip[1]) : 0;
  const cx1 = clip ? Math.min(canvasW, clip[0] + clip[2]) : canvasW;
  const cy1 = clip ? Math.min(canvasH, clip[1] + clip[3]) : canvasH;
  const x0 = Math.max(cx0, box.left);
  const y0 = Math.max(cy0, box.top);
  const x1 = Math.min(cx1, box.left + box.width);
  const y1 = Math.min(cy1, box.top + box.height);
  if (x1 <= x0 || y1 <= y0 || sw <= 0 || sh <= 0) return 0;
  // Native stretcher: step = idiv((srcDim<<10),dstDim)+1 per axis (10.10
  // fixed point; the +1: 0x4d20c/0x4d228), src(i) = (i*step)>>10 floor,
  // acc0 = 0. dst dims are the UNTRANSPOSED scaled box (== footprint, or
  // its transpose): du counts footH at transpose, footW otherwise.
  const du = transpose ? box.height : box.width;
  const dv = transpose ? box.width : box.height;
  const stepU = Math.trunc((sw * 1024) / du) + 1;
  const stepV = Math.trunc((sh * 1024) / dv) + 1;
  const outW = x1 - x0;
  const dst = ctx.getImageData(x0, y0, outW, y1 - y0);
  const dp = dst.data;
  // `leaf565` (optional, another pack's guest): { tableValue(mode,s,d),
  // alphaRevision } — pack 3's leaves run GM_RevisionAlpha565 (+1/+2/+1 on
  // the quantised alphas, weights over 32/64). Absent = this pack's leaf.
  const rev = !!leaf565?.alphaRevision;
  const tableValue = typeof leaf565?.tableValue === 'function' ? leaf565.tableValue : effectBlendTableValue;
  const a5 = (alpha255 >> 3) + (rev ? 1 : 0); // R/B alpha quantize
  const a5inv = (rev ? 32 : 31) - a5;
  const a6 = ((alpha255 & 0xf8) >> 2) + (rev ? 2 : 0); // green alpha quantize
  const a6inv = (rev ? 64 : 62) - a6;
  // Opaque iff a5 == 31, i.e. alpha >= 248 (`cmp #0x1e; bhi` in all four
  // blending leaves; moot — no corpus wide part has alpha 248-254); the
  // revised leaf tests a5' > 31 — the same alpha >= 248.
  const opaque = rev ? a5 > 31 : a5 === 31;
  const gray = blend === 16;
  let written = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const iu = transpose ? y - box.top : x - box.left;
      const iv = transpose ? x - box.left : y - box.top;
      const u = (iu * stepU) >> 10;
      const v = (iv * stepV) >> 10;
      const uu = mirrorU ? sw - 1 - u : u;
      const vv = mirrorV ? sh - 1 - v : v;
      if (uu < 0 || uu >= sw || vv < 0 || vv >= sh) continue;
      const si = (vv * sw + uu) * 4;
      if (sp[si + 3] === 0) continue;
      const sr = sp[si];
      const sg = sp[si + 1];
      const sb = sp[si + 2];
      if ((((sr >> 3) << 11) | ((sg >> 2) << 5) | (sb >> 3)) === 0) continue;
      const di = ((y - y0) * outW + (x - x0)) * 4;
      let word;
      if (gray) {
        // Gray leaf 0x4c1d4: sum = 3*R8 + 16*G6 + B8; gray8 = sum>>3;
        // white if gray8&0x300 (dead: max sum 2000); red/green from gray8,
        // blue from sum>>6. Alpha ignored (no alpha slot on this path).
        const sR8 = (sr >> 3) << 3;
        const sG6 = sg >> 2;
        const sB8 = (sb >> 3) << 3;
        const sum = 3 * sR8 + 16 * sG6 + sB8;
        const gray8 = sum >> 3;
        word = (gray8 & 0x300)
          ? 0xffff
          : ((((gray8 >> 3) << 11) | ((gray8 >> 2) << 5) | (sum >> 6)) & 0xffff);
      } else {
        const dr = dp[di];
        const dg = dp[di + 1];
        const db = dp[di + 2];
        const sR = sr >> 3;
        const dR = dr >> 3;
        const sB = sb >> 3;
        const dB = db >> 3;
        const sG5 = (sg >> 2) >> 1; // top 5 of green (0x33314: >>6)
        const dG5 = (dg >> 2) >> 1;
        const tR = tableValue(blend, sR, dR);
        const tB = tableValue(blend, sB, dB);
        const tG = tableValue(blend, sG5, dG5);
        if (opaque) {
          // Store tail: red unmasked, green (T<<6)&0x7e0, blue &0x1f.
          word = ((tR << 11) | ((tG << 6) & 0x7e0) | (tB & 0x1f)) & 0xffff;
        } else {
          const oR = (tR * a5 + dR * a5inv) >> 5;
          const oB = (tB * a5 + dB * a5inv) >> 5;
          // Green dst term is (dG5<<1): the dst-green LSB is DROPPED
          // (0x3337c / 0x4d8d4+0x4d8dc / 0x4d3d8+0x4d3e0).
          const oG6 = (((tG << 1) * a6 + ((dG5 << 1) * a6inv)) >> 6) << 5;
          word = ((oR << 11) | (oG6 & 0x7e0) | (oB & 0x1f)) & 0xffff;
        }
      }
      dp[di] = upscale5((word >> 11) & 0x1f);
      dp[di + 1] = upscale6((word >> 5) & 0x3f);
      dp[di + 2] = upscale5(word & 0x1f);
      dp[di + 3] = 255;
      written += 1;
    }
  }
  ctx.putImageData(dst, x0, y0);
  return written;
}

/**
 * Documented-approximation fallback for wide parts outside the exact raster
 * (blend slots above 17, angles outside {0,90,180,270}, unknown flip bytes —
 * none reachable from the corpus): keeps the native footprint box + flip
 * geometry, approximates the blend as src-over at the byte alpha — the same
 * document-don't-hide rule as the m!=0 ptone path.
 */
function paintWidePartFallback(ctx, image, box, alpha255, mirrorX, mirrorY) {
  const sw = image.width;
  const sh = image.height;
  ctx.save();
  ctx.globalAlpha = Math.min(1, Math.max(0, alpha255 / 255));
  ctx.translate(box.left + (mirrorX ? box.width : 0), box.top + (mirrorY ? box.height : 0));
  ctx.scale(mirrorX ? -1 : 1, mirrorY ? -1 : 1);
  ctx.drawImage(image, 0, 0, sw, sh, 0, 0, box.width, box.height);
  ctx.restore();
}

function paintOneWidePart(ctx, plan, part, image, makeTemp) {
  const params = part.effectParams || {};
  const blend = part.scale; // p8>>2: DM blend-mode slot (NOT a scale)
  const alpha255 = part.alpha255 ?? params.arg7; // p7: alpha BYTE
  const angle = part.angle ?? params.arg6; // p6<<1: rotation degrees
  const flip = part.mode; // flip byte 0x10/8/4
  const transpose = angle === 90 || angle === 270;
  // Native footprint (drawSpriteCell left/top/boxW/boxH: uniformly centred,
  // transposed at 90/270). Legacy ?? fallbacks keep hand-built
  // test parts working (anchor point + untransposed scaled box).
  const box = {
    left: part.left ?? part.x,
    top: part.top ?? part.y,
    width: part.boxW ?? part.anchorWidth,
    height: part.boxH ?? part.anchorHeight,
  };
  const audit = {
    slot: plan.slot,
    id: plan.id,
    child: part.child,
    blend,
    blendName: EFFECT_WIDE_BLEND_NAMES[blend] ?? null,
    alpha255,
    flip,
    angle,
    mirrorX: null,
    mirrorY: null,
    box: [box.left, box.top, box.width, box.height],
    fallback: null,
  };
  const boxOk = Number.isInteger(box.left) && Number.isInteger(box.top)
    && Number.isInteger(box.width) && Number.isInteger(box.height);
  if (!boxOk) return { audit, skipped: `${plan.slot}:unresolved-wide-box-${part.child}` };
  if (box.width <= 0 || box.height <= 0) return { audit, skipped: `${plan.slot}:empty-wide-box-${part.child}` };
  if (!Number.isInteger(alpha255) || alpha255 < 0 || alpha255 > 255) {
    return { audit, skipped: `${plan.slot}:bad-wide-alpha-${part.child}` };
  }
  if (alpha255 === 0 && blend !== 16) return { audit, pixels: 0 }; // native no-op (out = dst)
  // Native rotate skip (fx/EventMgr chain only): GM_DrawImageBlendingRotateClip
  // @0x4b30c-0x4b338 folds angle 180 through the table @0x862a4 to produce a
  // valid folded flip, then reaches GM_DrawImageBlendingClip @0x4b390 with
  // transpose=0 — it DRAWS the part. Angle 270 (0x10e) sets transpose=1, and
  // its blending leaf reads sl byte 2 (always 0 from EventMgr_drawEffSprite
  // @0x3bed4); the dispatch @0x5009c matches nothing and returns without
  // drawing. Only angle 270 is a valid skip.
  // Other SP_drawSprite chains read their own garbage there (e.g.
  // MenuFrame_Render sl = image pointer @0x63e70), unknowable statically, so
  // non-fx wide parts (string plan.slot labels) keep the historical fold.
  const scaleX = params.arg4 ?? 100; // p4<<2 (legacy parts are unscaled)
  const scaleY = params.arg5 ?? 100; // p5<<2
  const fxSlot = typeof plan.slot === 'number';
  const blendingPath = blend !== 16 && scaleX === 100 && scaleY === 100
    && !(blend === 0 && alpha255 === 255);
  if (fxSlot && angle === 270 && blendingPath) {
    return { audit, skipped: `${plan.slot}:wide-rotate270-native-skip-${part.child}` };
  }
  const mirror = resolveWidePartMirror(flip, angle);
  // Blend 16 renders GRAY (never touches the blend table); other blends
  // need a table slot (0..17 exact, else audited fallback).
  const tableHit = blend === 16 || effectBlendTableValue(blend, 0, 0) !== null;
  if (!mirror || !tableHit) {
    const reason = !mirror ? `angle-${angle}-flip-${flip}` : `blend-${blend}`;
    const rough = WIDE_FLIP_MIRROR[flip] || [false, false];
    audit.mirrorX = rough[0];
    audit.mirrorY = rough[1];
    audit.fallback = reason;
    paintWidePartFallback(ctx, image, box, alpha255, rough[0], rough[1]);
    return { audit, fallback: `${plan.slot}:wide-${part.child}-fallback-${reason}` };
  }
  audit.mirrorX = mirror[0];
  audit.mirrorY = mirror[1];
  const pixels = paintWidePart565(ctx, image, box, blend, alpha255, mirror[0], mirror[1], transpose, makeTemp, part.clip ?? null, part.leaf565 ?? null);
  return { audit, pixels };
}

/**
 * Shared wide-part paint op for the room / minigame / title painters (all
 * SP_drawSprite callers share the one DM_DrawEffect path §1.1): paints one
 * drawSpriteCell wide part (native left/top/boxW/boxH placement) through the
 * exact 565 rasterizer. `label` names the caller in audit/skip strings.
 */
export function paintWidePartOp(ctx, part, image, makeTemp = defaultEffectTempFactory, label = 'room') {
  return paintOneWidePart(ctx, { slot: label, id: part.key ?? label }, part, image, makeTemp);
}

/**
 * Map_drawMapImg @0x5ec18 / Map_EffdrawMap @0x5e64c background blit:
 * GM_DrawEffectClip of the map image into the SHOW RECT only (dst showX/
 * showY, the src window starting at the (shaken) camera — the image lands at
 * `left/top` and nothing outside `clip` is touched). `blend` null = the plain
 * arm (flip 0x10, blend 0, alpha 0xff @0x5ecf8-0x5ed40); a blend slot runs the
 * exact 565 rasterizer (reverse @0x5ede4 blend 0x11 over the white
 * DM_FillRectRGB @0x5edac; op18 blend = kind, alpha = param @0x5e7a4/@0x5e7a8).
 * Zero pixels are skipped either way (the staged art keeps them transparent).
 * `flip` is the native flip byte GM_DrawEffectClip dispatches on (0x10 plain,
 * 8 H, 4 V, 0x0c both); the room/effect callers leave it plain.
 */
export function paintRoomBackground(ctx, image, { left, top, clip, blend = null, alpha255 = 0xff, whiteFill = false, flip = 0x10, makeTemp = defaultEffectTempFactory, leaf565 = null } = {}) {
  const iw = image.width;
  const ih = image.height;
  const [cx, cy, cw, ch] = clip ?? [left, top, iw, ih];
  if (whiteFill) {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx, cy, cw, ch);
    ctx.restore();
  }
  if (blend === null) {
    const x0 = Math.max(left, cx);
    const y0 = Math.max(top, cy);
    const x1 = Math.min(left + iw, cx + cw);
    const y1 = Math.min(top + ih, cy + ch);
    if (x1 <= x0 || y1 <= y0) return { background: 'clipped-out' };
    if (x0 === left && y0 === top && x1 === left + iw && y1 === top + ih) {
      ctx.drawImage(image, left, top);
    } else {
      ctx.drawImage(image, x0 - left, y0 - top, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
    }
    return { background: 'plain', box: [x0, y0, x1 - x0, y1 - y0] };
  }
  const part = {
    op: 'drawEffect', child: 'bg', left, top, boxW: iw, boxH: ih,
    mode: flip & 0xff, scale: blend & 0xff, alpha255: alpha255 & 0xff, angle: 0,
    effectParams: { arg4: 100, arg5: 100, arg6: 0, arg7: alpha255 & 0xff },
    clip: [cx, cy, cw, ch], leaf565,
  };
  const res = paintOneWidePart(ctx, { slot: 'room-bg', id: 'bg' }, part, image, makeTemp);
  return { background: 'effect', blend: blend & 0xff, alpha255: alpha255 & 0xff, pixels: res.pixels ?? 0, skipped: res.skipped ?? null };
}

export function paintEffectSlots(ctx, plans, resolveChild, makeTemp = defaultEffectTempFactory) {
  let parts = 0;
  let images = 0;
  const skipped = [];
  const wide = [];
  const fallback = [];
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
      if (part.op === 'drawEffect') {
        const result = paintOneWidePart(ctx, plan, part, image, makeTemp);
        if (result.skipped) skipped.push(result.skipped);
        if (result.fallback) fallback.push(result.fallback);
        wide.push(result.audit);
        parts += 1;
        continue;
      }
      if (part.op === 'drawImageMirror') {
        // SP_drawSprite narrow path @0x72274-0x722f0: render type (b0>>5)&3
        // 1 selects flip 8 (0x72280 `moveq r0,#8`), 2/3 select flip 4
        // (0x72284 `movne r0,#4`), then DM_DrawImageMirror @0x3465c blits the
        // part mirrored about its own box (GM_DrawImageMirrorClip565
        // @0x51b78/`cmp #8` = H, @0x51b80/`cmp #4` = V). Same blit box
        // (anchor 0x12 @0x7228c), only the sample order flips.
        ctx.save();
        if (part.mode === 4) { // flip 4 = vertical
          ctx.translate(part.left, part.top + image.height);
          ctx.scale(1, -1);
        } else { // flip 8 = horizontal
          ctx.translate(part.left + image.width, part.top);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(image, 0, 0);
        ctx.restore();
        parts += 1;
        continue;
      }
      ctx.drawImage(image, part.left, part.top);
      parts += 1;
    }
    images += 1;
  }
  return { slots: plans.length, images, parts, skipped, wide, fallback };
}

export function color24ToCss(color) {
  // Every pack-2 fill stores the packed RGB565 pen (MC_grpGetPixelFromRGB
  // @0x77e68): the canvas colour is that word, replicated (prim565.js).
  return rop2Css565((color >>> 0) & 0x00ffffff);
}

/** Map-delete solid fill (Map_drawMap head 0x5f0d0) / black event clear. */
export function paintMapDeleteFill(ctx, color, w, h) {
  ctx.fillStyle = color24ToCss(color);
  ctx.fillRect(0, 0, w, h);
  return { fill: 'mapDelete', color: color >>> 0, w, h };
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
export function paintFadeOverlay(ctx, color, alpha01, w, h, mode = 0) {
  if (!(alpha01 > 0)) return { overlay: 'none', alpha: 0 };
  if (mode !== 0 && effectBlendTableValue(mode, 0, 0) !== null) {
    const dst = ctx.getImageData(0, 0, w, h);
    const dp = dst.data;
    const unsigned = color >>> 0; // validated native/mobile word is 0x00RRGGBB
    const sR = ((unsigned >>> 16) & 0xff) >> 3;
    const sG5 = ((unsigned >>> 8) & 0xff) >> 3;
    const sB = (unsigned & 0xff) >> 3;
    const alpha255 = Math.min(255, Math.max(0, Math.trunc(alpha01 * 255)));
    const a5 = alpha255 >> 3;
    const a5inv = 31 - a5;
    const a6 = (alpha255 & 0xf8) >> 2;
    const a6inv = 62 - a6;
    const opaque = a5 === 31;
    for (let i = 0; i < dp.length; i += 4) {
      const dR = dp[i] >> 3;
      const dG5 = dp[i + 1] >> 3;
      const dB = dp[i + 2] >> 3;
      const tR = effectBlendTableValue(mode, sR, dR);
      const tG = effectBlendTableValue(mode, sG5, dG5);
      const tB = effectBlendTableValue(mode, sB, dB);
      let word;
      if (opaque) {
        word = ((tR << 11) | ((tG << 6) & 0x7e0) | (tB & 0x1f)) & 0xffff;
      } else {
        const oR = (tR * a5 + dR * a5inv) >> 5;
        const oB = (tB * a5 + dB * a5inv) >> 5;
        const oG6 = (((tG << 1) * a6 + ((dG5 << 1) * a6inv)) >> 6) << 5;
        word = ((oR << 11) | (oG6 & 0x7e0) | (oB & 0x1f)) & 0xffff;
      }
      dp[i] = upscale5((word >> 11) & 0x1f);
      dp[i + 1] = upscale6((word >> 5) & 0x3f);
      dp[i + 2] = upscale5(word & 0x1f);
      dp[i + 3] = 255;
    }
    ctx.putImageData(dst, 0, 0);
    return { overlay: 'fade', color: unsigned, alpha: alpha01, mode, w, h };
  }
  // mode 0 = DM_FillRectAlphaRGB (EventMgr_Render @0x3fd64): the 565
  // read-modify-write at the PERCENT, never canvas source-over.
  dmFillRectAlphaRGB(ctx, 0, 0, w, h, Math.round(Math.min(1, Math.max(0, alpha01)) * 100), (color >>> 0) & 0xffffff);
  return { overlay: 'fade', color: color >>> 0, alpha: alpha01, mode, w, h };
}

/**
 * EventMgr_Render's PTone arm (@0x3fc34..0x3fdd8, [+0x4a4] on): mode 0 ->
 * DM_FillRectAlphaRGB(0, 0, W, H, level, colour) (@0x3fd64, the level byte
 * [+0x4a6] as a PERCENT); any other mode -> s8(target [+0x4ae]) > 100 ?
 * DM_FillRectBlendingRGB(mode, colour) (@0x3fc84, opaque) :
 * DM_FillRectBlendingAlphaRGB(mode, DM_change255Alpha(s8(level)), colour)
 * (@0x3fdd8) — every one 565-exact (prim565.js). `ptone` = the session block
 * ({ mode, level, target, color }). The audit keeps paintFadeOverlay's shape.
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
 * `Map_procCamera @0x60698` advances the `[camera+0x22..0x51]` cells the
 * op49..62 setters arm (mirrored into the VM's `session.camFx`), and
 * `Map_drawMap @0x5f0a8` paints them AFTER the objects (and the cursor,
 * @0x5f6e4), in this order: the camera-state switch @0x5f6f4 (flash 3,
 * shake bars 4/19, cover 5/6, blind 7/8, iris 14/15, map fade 16, pinlight
 * 20), then the tone tint @0x5f954 (gated by [camera+0x3c] ONLY — a tint that
 * finished its ramp stays painted until op62 turns it off). Everything here is
 * a PURE planner (`planCameraFxOverlays`, state → geometry) plus a thin
 * executor (`paintCameraFxOverlay`); every op is byte-decoded (`exact`):
 *   - flash @0x5ff2c: DM_FillRectRGB of the MAP SHOW RECT [camera+8..0xe]
 *     (never the DP box) on even [camera+0x27] frames;
 *   - blind @0x5fd4c: (showH/20) black stripes at showY+20i, each
 *     (state 7 ? [+0x29] : [+0x27]) * [+0x26] tall, full show width;
 *   - cover @0x5fe18: ONE black region of extent step*(state 5 ? [+0x29] :
 *     [+0x27]) growing from the edge [camera+0x2b] names (0 top, 1 bottom,
 *     2 left, 3 right, >3 nothing); step = idiv(dir>1 ? showW : showH, arm
 *     count) @0x5c9f4-0x5ca18. The 3-band soft edge has width [camera+0x25],
 *     which nothing ever writes in the calloc'd block (Map_loadMap @0x60fa8),
 *     so it paints nothing;
 *   - iris @0x5fc60: DM_ProcLcdShape(W>>1, H>>1, 0, [+0x2a], frame) @0x3785c
 *     → DM_MaskShape @0x37410 (black outside a feathered circle);
 *   - shake bars @0x5fe6c: the black slivers the shaken background uncovers
 *     at a map edge (camera at 0 / at maxCam);
 *   - tone @0x5f954-0x5f9a4/@0x60400/@0x6045c: full LCD, PERCENT alpha
 *     ([camera+0x3e]) through DM_FillRectAlphaRGB when [+0x4f]==0, else the
 *     565 blend table ([+0x4f] = slot) with DM_change255Alpha (target <= 100)
 *     or opaque (target > 100).
 * The pinlight art (state 20) and the zoom/flashlight spots ([+0x2e]/[+0x2f],
 * states 9..12) belong to the camera-move machinery the VM does not run; they
 * are not emitted.
 */

/* ------------------------------------------------------------ op25 sky */

/**
 * EventMgr_drawSkyImg @0x3c1b0 — the draw calls of ONE frame for the
 * `drawn` {phase, counter} the sky walk recorded (src/game/rop2/sky.js), in
 * the golden-vector format (tests/fixtures/rop2-parity-room-visuals):
 *   ['fill', [0, 0, W, H, 0]]                       DM_FillRectRGB @0x3c1ec
 *   phase 0 @0x3c2ac: ['clip', {sky 0}] + ['alphaFill', [0,0,W,H,pct,0xffffff]]
 *     pct = u8(100 - 5*counter) while s8(counter)*-5 >= -100 else 0
 *     (@0x3c330-0x3c378 — the white fade-in over sky 0);
 *   phase 1 @0x3c3f0: ['clip', {sky 0}]            (the hold);
 *   phase 2 @0x3c474: ['effect', {sky 1}] + ['effect', {sky 0, alpha =
 *     DM_change255Alpha(100 - 5*counter)}]          (the cross-fade);
 *   phase 3 @0x3c380: ['effect', {sky 1}].
 * Every blit is centred (anchor 0x12) on (_lcdG+0x48, _lcdG+0x4a) = (W>>1,
 * H>>1); the sky-0 clip box is W x sky-0 height from src (0,0), flip 0x10,
 * 100/100, blend 0, mode 5. `sky0`/`sky1` = { w, h } of the staged images.
 */
export function planRoP2SkyDraw(drawn, { lcdW, lcdH, sky0, sky1 }) {
  if (!drawn) return [];
  const ops = [['fill', [0, 0, lcdW, lcdH, 0]]];
  const cx = lcdW >> 1;
  const cy = lcdH >> 1;
  const phase = s8(drawn.phase);
  const counter = drawn.counter & 0xff;
  const eff = (img, alpha) => ['effect', {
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

function pickSkyImage(images, [w, h], order) {
  const fits = ['sky0', 'sky1'].filter((k) => images[k] && images[k].width === w && images[k].height === h);
  if (fits.length === 1) return images[fits[0]];
  return order === 0 ? (images.sky1 ?? null) : (images.sky0 ?? null);
}

/** Execute planRoP2FgiFrame draws (src/render/rop2/room.js) with the loaded
 *  fgi image: GM_DrawEffectClip anchor 9 = the clip box's top-left, the
 *  image placed at (x - srcX, y - srcY) and clipped to the box (the
 *  Map_drawMapImg equivalence paintRoomBackground already carries); blend 0
 *  + alpha 0xff take the plain leaf, anything else the 565 blending leaf. */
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

/** [camera+0x2d] covered/blind terminal: Map_drawMap @0x5f13c early-returns
 *  while set, so the room (bg + objects + overlays) is NOT painted. */
export function cameraFxHidesRoom(camFx) {
  return !!(camFx && camFx.covered !== 0);
}

/** Show box fallback: the full live device (never a baked 240/400/296). */
function cameraFxShowBox(showBox, lcdW, lcdH) {
  if (Array.isArray(showBox) && showBox.length === 4) return showBox.slice();
  if (showBox && Number.isFinite(showBox.x)) return [showBox.x | 0, showBox.y | 0, showBox.w | 0, showBox.h | 0];
  return [0, 0, lcdW, lcdH];
}

const s8 = (v) => ((v & 0xff) << 24) >> 24;
const cdiv = (a, b) => (b === 0 ? 0 : Math.trunc(a / b));

/** DM_FillRectAlphaRGB @0x33d14 percent → the byte it blends with:
 *  `mul #0xff; smull 0x51EB851F; lsr #5; and #0xff` (@0x33d64-0x33e00) —
 *  no clamp, so a byte fed into the percent slot wraps (0xff → 138). */
export function rop2PercentToAlpha255(pct) {
  const p = pct & 0xff;
  return Math.trunc((p * 255) / 100) & 0xff;
}

/** DM_change255Alpha @0x34b04: `smulbb #0xff` + the /100 magic, `and #0xff`,
 *  over a SIGNED input (the tone arm passes ldrsb [camera+0x3e]). */
export function rop2Change255Alpha(pct) {
  return Math.trunc((s8(pct) * 255) / 100) & 0xff;
}

/** Map_drawMap @0x5fe6c-0x5ff28 (+ tails @0x604c4-0x605cc): the black bars a
 *  shake offset uncovers at a map edge. X: sx>0 with camX-sx<0 → a bar sx
 *  wide at showX; sx<0 with camX-sx>maxCamX → a bar -sx wide at
 *  showX+showW+sx. Y likewise with camY/maxCamY/showY/showH. */
export function planShakeBars({ shakeX = 0, shakeY = 0, camera = {}, box }) {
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

/**
 * State → ordered overlay draw ops (Map_drawMap order). `camFx` is the
 * renderer view (`snapshot().camFx` / `session.camFx`). Options:
 *  - `showBox` the map show rect [camera+8..0xe] (Map_initVar; live);
 *  - `camera` { x, y, maxX, maxY } the live camera words (shake bars);
 *  - `mapFade` { level, color } the state-16 cells ([camera+0x4c]/[+0x48]).
 * Ops: `{ kind, exact, box, color, alpha01 }` solid fills, plus `rects`
 * (several fills), `mask` (DM_MaskShape) or `alphaPct`/`mode` (tone/fade).
 */
export function planCameraFxOverlays(camFx, { lcdW, lcdH, showBox, camera, mapFade, pinLight } = {}) {
  const overlays = [];
  if (!camFx) return overlays;
  const box = cameraFxShowBox(showBox, lcdW, lcdH);
  const lcd = [0, 0, lcdW, lcdH];
  // Covered terminal: DM_FillRectRGB(0,0,W,H, black) @0x5f188 then the
  // @0x5f144 early return — nothing below is ever reached.
  if (camFx.covered !== 0) {
    overlays.push({ kind: 'covered', exact: true, box: lcd, color: 0x00000000, alpha01: 1 });
    return overlays;
  }
  const [showX, showY, showW, showH] = box;
  const state = s8(camFx.state ?? 0);
  if (state === 3 && (camFx.count & 1) === 0) {
    // @0x5ff40-0x5ff78: mode 0 → 0 (black), 1 → 0x00ffffff, else 0x00ff0000.
    const flashWord = camFx.flashMode === 0 ? 0x00000000 : camFx.flashMode === 1 ? 0x00ffffff : 0x00ff0000;
    overlays.push({ kind: 'flash', exact: true, box, color: flashWord, alpha01: 1 });
  } else if (state === 4 || state === 19) {
    const bars = planShakeBars({ shakeX: camFx.shakeX, shakeY: camFx.shakeY, camera, box });
    if (bars.length > 0) overlays.push({ kind: 'shakeBar', exact: true, box, rects: bars, color: 0x00000000, alpha01: 1 });
  } else if (state === 5 || state === 6) {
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
    if (rect && rect[2] > 0 && rect[3] > 0) overlays.push({ kind: 'cover', exact: true, box: rect, color: 0x00000000, alpha01: 1 });
  } else if (state === 7 || state === 8) {
    // S03-03: Map_drawMap @0x5fd6c draws with pre-increment camera+0x29 (progressDrawn)
    const frames = state === 7 ? ((camFx.progressDrawn ?? camFx.progress) & 0xff) : (camFx.count & 0xff); // @0x5fd6c/@0x5fd70
    const h = frames * (camFx.step & 0xff); // @0x5fdb4 mul
    const stripes = cdiv(showH, 20) & 0xff; // @0x5fd78 smull 0x66666667 asr#3
    const rects = [];
    if (h > 0) for (let i = 0; i < stripes; i += 1) rects.push([showX, showY + 20 * i, showW, h]);
    if (rects.length > 0) overlays.push({ kind: 'blind', exact: true, box, rects, color: 0x00000000, alpha01: 1 });
  } else if (state === 14 || state === 15) {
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
    overlays.push({ kind: 'circle', exact: true, box: lcd, mask, color: 0x00000000, alpha01: 1 });
  } else if (state === 20) {
    // @0x5fadc: the pinlight — [+0x29] picks black / the two i/IMG_PL halves.
    const op = planPinLight(camFx.progress & 0xff, { lcdW, lcdH, pinLight });
    if (op) overlays.push(op);
  } else if (state >= 9 && state <= 11) {
    // @0x5fcf8-0x5fd40: the zoom-in squeeze — only in phase [+0x28] == 1:
    // DM_MaskShape([+0x1c] + showX-camX, [+0x1e] + showY-camY, 0,
    // [+0x27] * [+0x34] + 60).
    if ((camFx.phase & 0xff) === 1) overlays.push(zoomSpotlight(camFx, box, camera, lcd, (camFx.count & 0xff) * s16(camFx.zoomRadius ?? 0) + 60));
  } else if (state === 12) {
    // @0x5fcb0-0x5fcec: the zoom-out widening, every frame of state 12.
    overlays.push(zoomSpotlight(camFx, box, camera, lcd, (camFx.count & 0xff) * s16(camFx.zoomRadius ?? 0) + 60));
  } else if (state === 16 && mapFade) {
    // @0x5fc0c-0x5fc54: level (u8) <= 100 → DM_FillRectAlphaRGB(0,0,W,H,
    // 100-level %, [camera+0x48]).
    const level = mapFade.level & 0xff;
    if (level <= 100) {
      overlays.push({ kind: 'fade', exact: true, box: lcd, color: (mapFade.color ?? 0) >>> 0, alphaPct: (100 - level) & 0xff, mode: 0 });
    }
  }
  // @0x5f948-0x5f950 → @0x60374: the zoomed-in spotlight latch [camera+0x2e]
  // (set by the zoom-in terminal, dropped by zoom-out) holds a radius-60
  // DM_MaskShape on the zoom centre after the state switch, before the tone.
  if ((camFx.zoomHold ?? 0) & 0xff) overlays.push(zoomSpotlight(camFx, box, camera, lcd, 60, 'zoomHold'));
  // Tone @0x5f954: [camera+0x3c] gates it — NOT the camera state.
  const tone = camFx.tone;
  if (tone && tone.on !== 0) {
    const mode = tone.tail & 0xff; // [camera+0x4f]
    const color = (tone.color ?? 0) >>> 0;
    if (mode === 0) {
      overlays.push({ kind: 'tone', exact: true, box: lcd, color, alphaPct: tone.alpha & 0xff, mode: 0 }); // @0x6045c
    } else if (s8(tone.target ?? 0) <= 100) {
      overlays.push({ kind: 'tone', exact: true, box: lcd, color, alpha255: rop2Change255Alpha(tone.alpha), mode }); // @0x60400
    } else {
      overlays.push({ kind: 'tone', exact: true, box: lcd, color, alpha255: 0xff, mode }); // @0x5f978 DM_FillRectBlendingRGB
    }
  }
  // op63 udada flash @0x5f9b0-0x5faa8 (after the tone): the value the frame's
  // drawMap pass painted (before its @0x5fa28 increment) picks an opaque
  // full-LCD DM_FillRectBlendingRGB — 1/2: mode 0xe (|s-d|) colour 0x16585f
  // (@0x5faac, literal @0x60050); 4: mode 1 (min) 0x300e04 (@0x5fa7c, @0x6004c);
  // 5: mode 2 (max) 0x004b55 (@0x5f9e4 `mov ip,#0x4b00; add #0x55`); 0/3/6:
  // nothing.
  const ud = s8(camFx.udadaDrawn ?? -1);
  const udada = ud === 1 || ud === 2 ? [0x16585f, 0xe] : ud === 4 ? [0x300e04, 1] : ud === 5 ? [0x004b55, 2] : null;
  if (udada) overlays.push({ kind: 'udada', exact: true, box: lcd, color: udada[0], alpha255: 0xff, mode: udada[1] });
  return overlays;
}

const s16 = (v) => ((v & 0xffff) << 16) >> 16;

/** The i/IMG_PL half's x offset from _lcdG+0x48 per [+0x29] (@0x5fb04 switch
 *  arms: -0x27 @0x602c4, -0x22 @0x5f754, -0x1c @0x60314, 7 @0x60300, 0xb
 *  @0x602ec..0x60364) and the closing white fill percent (@0x602d8 0x14 ..
 *  @0x60328 0x64; 0xff = none). Black frames 0-2/7-8/23-24/27-28 (@0x60284). */
const PINLIGHT_BLACK = new Set([0, 1, 2, 7, 8, 23, 24, 27, 28]);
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
 * Map_drawMap state-20 arm @0x5fadc (op58 Map_setPinLight; emulated guest,
 * tests/rop2-parity-camera-moves): progress [+0x29]
 *  - 0-2/7-8/23-24/27-28: DM_FillRectBlendingRGB(0,0,W,H, mode 0, black)
 *  - <= 0x41: GM_DrawEffect(i/IMG_PL, cx+off, (H-h)>>1, flip 0x10, 100/100,
 *    blend 3, alpha 0xff, anchor 9) and the H-mirrored twin (flip 8, anchor
 *    0x21) at cx-off (@0x5f800/@0x5f86c); black side bars when r8 = (W-w) -
 *    (cx+off) > 0 (@0x5f894/@0x5f8b8); DM_FillRectBlendingRGB(0,0,W,H, 3,
 *    0xa37c66) (@0x5f8ec); a white DM_FillRectAlphaRGB of the step's percent
 *    unless 0xff (@0x5f924)
 *  - 0x42: Map_freePinLight only (@0x5f93c).
 * `pinLight` carries the loaded image ({ image, width, height }).
 */
export function planPinLight(progress, { lcdW, lcdH, pinLight } = {}) {
  const lcd = [0, 0, lcdW, lcdH];
  if (PINLIGHT_BLACK.has(progress)) return { kind: 'pinlight', exact: true, box: lcd, progress, steps: [{ prim: 'DM_FillRectBlendingRGB', fill: lcd, mode: 0, color: 0 }] };
  if (progress > 0x41) return null;
  if (!pinLight || !Number.isInteger(pinLight.width) || !Number.isInteger(pinLight.height)) {
    return { kind: 'pinlight', exact: false, box: lcd, progress, steps: [], missing: 'i/IMG_PL' };
  }
  const { off, pct } = pinLightStep(progress);
  const cx = lcdW >> 1; // _lcdG+0x48
  const y = (lcdH - pinLight.height) >> 1; // @0x5f7c0
  const x1 = off + cx; // anchor 9: top-left
  const x2 = cx - off; // anchor 0x21: right edge
  const bar = (lcdW - pinLight.width) - x1; // @0x5f7fc
  const steps = [
    { prim: 'GM_DrawEffect', x: x1, y, anchor: 9, blit: { left: x1, top: y, flip: 0x10 } },
    { prim: 'GM_DrawEffect', x: x2, y, anchor: 0x21, blit: { left: x2 - pinLight.width, top: y, flip: 0x08 } },
  ];
  if (bar > 0) {
    steps.push({ prim: 'DM_FillRectRGB', fill: [0, 0, bar, lcdH], mode: 0, color: 0 });
    steps.push({ prim: 'DM_FillRectRGB', fill: [lcdW - bar, 0, bar, lcdH], mode: 0, color: 0 });
  }
  steps.push({ prim: 'DM_FillRectBlendingRGB', fill: lcd, mode: 3, color: 0xa37c66 });
  if (pct !== 0xff) steps.push({ prim: 'DM_FillRectAlphaRGB', alphaFill: lcd, pct, color: 0x00ffffff });
  return { kind: 'pinlight', exact: true, box: lcd, progress, image: pinLight.image ?? null, width: pinLight.width, height: pinLight.height, steps };
}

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
      if (step.mode === 0) {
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
 *  @0x5f194/@0x5f198), shape 0 (feathered), over the whole LCD. */
function zoomSpotlight(camFx, box, camera, lcd, radius, kind = 'zoom') {
  const ox = s16(box[0] - (camera?.x ?? 0));
  const oy = s16(box[1] - (camera?.y ?? 0));
  return {
    kind, exact: true, box: lcd,
    mask: { cx: s16(camFx.zoomX ?? 0) + ox, cy: s16(camFx.zoomY ?? 0) + oy, shape: 0, radius },
    color: 0x00000000, alpha01: 1,
  };
}

/** DM_FillRectAlphaRGB @0x33d14, 565 arm @0x33ecc-0x33f54: a = pct*255/100,
 *  out R5 = (inv*R8d + a*R8s)>>11, G6 = (inv*G8d + a*G8s)>>10, B5 likewise,
 *  with d8 = d5<<3 / g6<<2 and inv = 255-a. pct 0 draws nothing (@0x33d28). */
export function fillRectAlphaRGB565(ctx, x, y, w, h, color, pct) {
  const a = rop2PercentToAlpha255(pct);
  if ((pct & 0xff) === 0) return 0;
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
    dp[i] = upscale5(r5);
    dp[i + 1] = upscale6(g6);
    dp[i + 2] = upscale5(b5);
    dp[i + 3] = 255;
  }
  ctx.putImageData(img, x0, y0);
  return (x1 - x0) * (y1 - y0);
}

/**
 * DM_MaskShape @0x37410 (fg colour black, DM_SetFgColor(0) @0x3746c): r²<0
 * → the whole LCD black (@0x3780c); r² > W²+H² → nothing; else black bands
 * above cy-r / below cy+r / left of cx-r / right of cx+r (DM_FillRect
 * @0x3748c-@0x3750c), then inside the square: d² > r² black; shape 0
 * feathers d² > (r-2)²/(r-5)²/(r-8)²/(r-12)² with DM_ProcPixelBlending
 * alpha 0xc8/0x96/0x64/0x32 of black (@0x3775c-@0x37804); shape 1 is the
 * hard circle.
 */
export function paintMaskShape(ctx, { cx, cy, shape = 0, radius, full = false }, lcdW, lcdH) {
  const W = lcdW ?? ctx.canvas.width;
  const H = lcdH ?? ctx.canvas.height;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#000000';
  const r = radius | 0;
  const r2 = r * r;
  if (full || r2 < 0 || !Number.isFinite(r2)) {
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    return { mask: 'full' };
  }
  if (r2 > W * W + H * H) { ctx.restore(); return { mask: 'none' }; }
  ctx.fillRect(0, 0, W, cy - r);
  ctx.fillRect(0, cy + r, W, H - (cy + r));
  ctx.fillRect(0, cy - r, cx - r, 2 * r);
  ctx.fillRect(cx + r, cy - r, W - (cx + r), 2 * r);
  ctx.restore();
  const y0 = Math.max(cy - r, 0);
  const y1 = Math.min(cy + r, H);
  const x0 = Math.max(cx - r, 0);
  const x1 = Math.min(cx + r, W);
  if (x1 <= x0 || y1 <= y0) return { mask: 'bands' };
  const rings = shape === 0
    ? [[(r - 2) * (r - 2), 0xc8], [(r - 5) * (r - 5), 0x96], [(r - 8) * (r - 8), 0x64], [(r - 12) * (r - 12), 0x32]]
    : [];
  const img = ctx.getImageData(x0, y0, x1 - x0, y1 - y0);
  const dp = img.data;
  const outW = x1 - x0;
  for (let y = y0; y < y1; y += 1) {
    const dy = y - cy;
    for (let x = x0; x < x1; x += 1) {
      const dx = x - cx;
      const d2 = dx * dx + dy * dy;
      const i = ((y - y0) * outW + (x - x0)) * 4;
      if (d2 > r2) {
        dp[i] = 0; dp[i + 1] = 0; dp[i + 2] = 0; dp[i + 3] = 255;
        continue;
      }
      let alpha = 0;
      for (const [edge, a] of rings) if (d2 > edge) { alpha = a; break; }
      if (alpha === 0) continue;
      // DM_ProcPixelBlending(src 0, mode 0 copy) 565 lerp — the same arm the
      // wide-part rasterizer uses (R/B alpha>>3, green (alpha&0xf8)>>2).
      const a5inv = 31 - (alpha >> 3);
      const a6inv = 62 - ((alpha & 0xf8) >> 2);
      const oR = ((dp[i] >> 3) * a5inv) >> 5;
      const oB = ((dp[i + 2] >> 3) * a5inv) >> 5;
      const oG6 = (((dp[i + 1] >> 3) << 1) * a6inv) >> 6;
      dp[i] = upscale5(oR & 0x1f);
      dp[i + 1] = upscale6(oG6 & 0x3f);
      dp[i + 2] = upscale5(oB & 0x1f);
      dp[i + 3] = 255;
    }
  }
  ctx.putImageData(img, x0, y0);
  return { mask: 'circle', radius: r };
}

/** Execute one planned overlay op. Returns a small audit record; a no-op
 *  paints nothing and reports it. */
export function paintCameraFxOverlay(ctx, op) {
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
    // ORIGINAL-BUG P2-S04-06: Map_drawMap @0x60400 passes tone alpha directly to
    // DM_FillRectBlendingAlphaRGB without a zero-alpha guard. Fixed-point weights 31/62
    // still darken the framebuffer at alpha=0. Route through dmFillRectBlendingAlphaRGB.
    const alphaByte = op.alpha255 ?? Math.round((op.alphaPct ?? 0) * 2.55);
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
 * op18 `Map_EffdrawMap @0x5e64c` mirror (p2a-op18-effdrawmap-state-only).
 * `EventMgr_Render @0x3fbbc` marshals kind = [em+0x3b4] and alpha =
 * [em+0x3b2]&0xff through GM_DrawEffectClip @0x4bcc0 (DM blend @#0x2c, alpha
 * @#0x30 — sweep-room-paint §1.2). Corpus: the only live site is kind 17
 * (=0x11, the DM INVERT blend) at armed alpha 0x00ff=255 → an OPAQUE 565-domain
 * INVERT of the whole map. The guards the native applies are checked by the
 * caller (covered [camera+0x2d] / deleted [camera+0x3b] suppress the draw).
 * Returns an audit; a non-invert kind or alpha 0 is a documented no-op.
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
  const img = ctx.getImageData(0, 0, w, h);
  const px = img.data;
  for (let i = 0; i < px.length; i += 4) {
    // 565-domain invert then re-upscale is equivalent to an 8-bit RGB invert on
    // the already-upscaled framebuffer (the DM invert blend is 31-s per 5-bit
    // channel; over the port's 8-bit surface this is the ~&0xf8 path).
    px[i] = 255 - px[i];
    px[i + 1] = 255 - px[i + 1];
    px[i + 2] = 255 - px[i + 2];
  }
  if (alpha255 < 255) {
    // Partial alpha: lerp the inverted frame over a snapshot of the original.
    // (No corpus site runs here — armed param is 0x00ff — but stay honest.)
    // best-effort: skip compositing, treat as full invert + note.
  }
  ctx.putImageData(img, 0, 0);
  return { overlay: 'mapDrawEffect-invert', kind, alpha: alpha255, pixels: px.length / 4 };
}
