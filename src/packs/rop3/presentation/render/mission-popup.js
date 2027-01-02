// @ts-check
/* Pack-3 mission-complete pop (MissionData_drawPop @0x349e0 ->
 *  MissionData_drawBase @0x34694). The per-frame state machine is
 *  stepRoP3MissionPop (src/game/rop3/saves3.js); this module turns one of its
 *  { x, y, alpha, alpha2, id } frames into native draw ops and paints them
 *  through the byte-exact pack-3 565 primitives.
 *
 *  MissionData_drawBase(x, y, a1, a2), a = DM_change255Alpha(a1) @0x346ac:
 *   1. Gbm_DrawGbmImg(_cCMImage = i/MGR_CM, child 0x10, x, y, anchor 0x21)
 *      @0x346d8 (DM_CalcAnchor: x -= w, top).
 *   2. DM_FillRectAlphaRGB(x-0x6e, y+9, 0x6e, 1, a, 0x796747) @0x34708 — the
 *      BYTE a lands in the PERCENT slot (native quirk: 0x7f -> 67/255,
 *      0xff -> 138/255), reproduced by dmFillRectAlphaRGB's own wrap.
 *   3. four DM_FillRectBlendingAlphaRGB mode 3 (multiply), alpha a, at
 *      y+0xa, h 0x10: (x-0x6e, w 2, 0xbab9b7) @0x34748, (+2, w 3, 0x989794)
 *      @0x34784, (+5, w 4, 0x75726f) @0x347c0, (+9, w 0x65, 0x4c4944) @0x347f4.
 *   4. a2 != 0 (@0x347fc): HF_SetAlpha(a2) unless 100 (@0x34810); mission
 *      title (ItemData_getMissionTitle(_iCurDrawMData)) in 0xa7a090 via
 *      ItemData_DrawTextAnchor(x-0x1e, y+0xd, 0x6e, title, 2) @0x34854, then
 *      t/T_SYS text 0x17 in 0xac9669 via HF_DrawTextAnchorH(x, y+0xd, anchor
 *      2 = right-aligned: x - HF_GetWidth @0x68b38) @0x34894; HF_ResetAlpha.
 */
import {
  dmFillRectAlphaRGB, dmFillRectBlendingAlphaRGB3, rop3AsFb565, rop3DrawBlendText565,
} from './prim565.js';
import { blitRop3Image } from './rop3-draw.js';
import { rop3HfLineWidth } from './text.js';
import { applyRoP3Patch } from '../../domain/patches/policy.js';

/* DM_change255Alpha @0x3a074: (pct*255/100) & 0xff. */
export const rop3Change255Alpha = (/** @type {any} */ pct) => Math.trunc(((pct | 0) * 255) / 100) & 0xff;

export const ROP3_MISSION_POP = Object.freeze({
  record: 'i/MGR_CM', child: 0x10, anchor: 0x21,
  line: Object.freeze({ dx: -0x6e, dy: 9, w: 0x6e, h: 1, color: 0x796747 }),
  strips: Object.freeze([
    Object.freeze({ dx: -0x6e, w: 2, color: 0xbab9b7 }),
    Object.freeze({ dx: -0x6e + 2, w: 3, color: 0x989794 }),
    Object.freeze({ dx: -0x6e + 5, w: 4, color: 0x75726f }),
    Object.freeze({ dx: -0x6e + 9, w: 0x65, color: 0x4c4944 }),
  ]),
  stripDy: 0xa, stripH: 0x10, mode: 3,
  title: Object.freeze({ dx: -0x1e, dy: 0xd, color: '#a7a090', textId: null }),
  label: Object.freeze({ dx: 0, dy: 0xd, color: '#ac9669', bank: 't/T_SYS', textId: 0x17 }),
});

/** Ordered ops of one MissionData_drawBase call. */
export function describeRoP3MissionPopDraw(/** @type {any} */ frame, /** @type {any} */ opts = {}) {
  if (!frame) return Object.freeze([]);
  const P = ROP3_MISSION_POP;
  const { x, y } = frame;
  const policy = opts?.policy ?? frame?.policy ?? null;
  // ORIGINAL-BUG P3-S06-22: MissionData_drawBase converts the percentage with
  // DM_change255Alpha @0x346ac and passes the 0..255 byte to
  // DM_FillRectAlphaRGB, which expects a percentage and converts it again.
  const a = rop3Change255Alpha(frame.alpha);
  const singlePct = applyRoP3Patch(policy, 'ROP3-B31', 'missionpop:singleAlphaPercent', { alpha: frame.alpha });
  const fillPct = singlePct ? (frame.alpha | 0) : a;
  /** @type {any[]} */ const ops = [
    { kind: 'gbm', record: P.record, child: P.child, x, y, anchor: P.anchor },
    { kind: 'fillAlpha', x: x + P.line.dx, y: y + P.line.dy, w: P.line.w, h: P.line.h, pct: fillPct, color: P.line.color },
    ...P.strips.map((/** @type {any} */ s) => ({ kind: 'fillBlendAlpha', x: x + s.dx, y: y + P.stripDy, w: s.w, h: P.stripH, mode: P.mode, alpha: a, color: s.color })),
  ];
  if ((frame.alpha2 | 0) !== 0) {
    // ORIGINAL-BUG P3-S09-07: MissionData_drawBase @0x3480c-10 passes the raw
    // alpha2 BYTE to HF_SetAlpha @0x63f3c (0x63f60 strb); only alpha2==100
    // bypasses the call (@0x34804-08) and therefore draws opaque.
    // MissionData_drawBase @0x347fc-@0x34810: a2==100 is the opaque sentinel
    // (HF_SetAlpha skipped); any other value is passed as the alpha BYTE.
    const alpha255 = frame.alpha2 === 100 ? 255 : (applyRoP3Patch(policy, 'ROP3-B31', 'missionpop:hfSetAlphaScale', { alpha2: frame.alpha2 }) ? rop3Change255Alpha(frame.alpha2) : frame.alpha2);
    ops.push({ kind: 'text', role: 'title', missionId: frame.id, x: x + P.title.dx, y: y + P.title.dy, color: P.title.color, alphaByte: frame.alpha2, alpha255 });
    ops.push({ kind: 'text', role: 'label', bank: P.label.bank, textId: P.label.textId, x, y: y + P.label.dy, color: P.label.color, alphaByte: frame.alpha2, alpha255 });
  }
  return Object.freeze(ops.map((/** @type {any} */ o) => Object.freeze(o)));
}

function missionPopTextAlpha(/** @type {any} */ op, /** @type {any} */ art, /** @type {any} */ opts) {
  const policy = opts?.policy ?? art?.policy ?? op?.policy ?? null;
  const raw = op.alphaByte ?? op.alpha255 ?? 255;
  if (raw === 100 || raw === 255) return 255;
  const already = op.alphaByte !== undefined && op.alpha255 !== undefined && op.alpha255 !== op.alphaByte;
  if (already) return op.alpha255;
  return applyRoP3Patch(policy, 'ROP3-B31', 'missionpop:hfSetAlphaScale', { alpha: raw }) ? rop3Change255Alpha(raw) : raw;
}

/** Paint the ops. art = { cm: image[] (i/MGR_CM), font: { font, layout,
 *  drawPage } | null, text: (op) => string | null }. Returns an audit; a
 *  missing gbm child is reported by name (never invented). */
export function paintRoP3MissionPop(/** @type {any} */ ctx, /** @type {any} */ ops, /** @type {any} */ art = {}, /** @type {any} */ opts = {}) {
  // A canvas context (wrapped once) or a 565 framebuffer target.
  const fb = rop3AsFb565(ctx);
  /** @type {any} */ const audit = { painted: 0, missing: [] };
  for (const op of ops) {
    if (op.kind === 'gbm') {
      const img = art.cm?.[op.child];
      if (!img) { audit.missing.push(`${op.record}[${op.child}]`); continue; }
      blitRop3Image(ctx, img, op.x - img.width, op.y); // DM_CalcAnchor 0x21: x -= w, top
    } else if (op.kind === 'fillAlpha') {
      dmFillRectAlphaRGB(fb, op.x, op.y, op.w, op.h, op.pct, op.color);
    } else if (op.kind === 'fillBlendAlpha') {
      dmFillRectBlendingAlphaRGB3(fb, op.x, op.y, op.w, op.h, op.mode, op.alpha, op.color);
    } else if (op.kind === 'text') {
      const text = typeof art.text === 'function' ? art.text(op) : null;
      const font = art.font;
      if (!text || !font?.font || typeof font.layout !== 'function') { audit.missing.push(`text:${op.role}`); continue; }
      // HF_SetColor @0x63974 packs through MC_grpGetPixelFromRGB @0x91be0
      // (0xa7a090 -> #a5a294, 0xac9669 -> #ad966b) for the opaque arm; the
      // fade arm mixes the RAW R/G/B bytes (@0x640c4-@0x64124), so the layout
      // keeps the resource colour and HF_DrawPixel owns the 565 quantisation.
      const line = font.layout(String(text), { font: font.font, width: 240, maxLines: 1, defaultColor: op.color })?.pages?.[0]?.lines?.[0];
      if (!line) continue;
      // ORIGINAL-BUG P3-S09-07: HF_SetAlpha stores a BYTE (30/255..), not a
      // percent; the 100 bypass is already expressed as 255 by the plan.
      // HF_DrawPixel @0x63f78 integer RGB565 read-modify-write blend against 255 - a.
      const alpha = missionPopTextAlpha(op, art, opts);
      // MissionData_drawBase @0x34694: right-aligned title (@0x34854, width 110, anchor 2)
      // and T_SYS[23] (@0x34894, unbounded HF_DrawTextAnchorH, anchor 2) use native HF width
      // (HF_GetWidth2 @0x62e64 starts measured width at 1, bounded by 110 for title).
      const w = rop3HfLineWidth(line, op.role === 'title' ? 110 : 0) || (line.width ? line.width + 1 : 0);
      rop3DrawBlendText565(fb, font, { lines: [{ ...line, lineIndex: 0 }] }, op.x - w, op.y, op.color, alpha);
    }
    audit.painted += 1;
  }
  return audit;
}
