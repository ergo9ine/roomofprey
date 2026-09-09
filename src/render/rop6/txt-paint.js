/** [p6-TXT] TXT1 - the production glyph passes for pack-6 (회색도시 2) text.
 *
 * Every surface lays its RAW shipped bytes out through the device tag
 * dispatch (`text.js layoutRoP6DeviceText` = cflTagString::CalculateLine
 * theater @0x23ba58 + the line draw @0x23ac48) at the device font slot
 * (`ROP6_FONT_SLOTS`, CreateGraphics @0x18f45c) and paints glyph by glyph in
 * DESIGN units through the design->canvas scale. Geometry is the anchored
 * runtime rect of the device control (gameui form bytes + the anchor model,
 * `rop6AdjustFormTree`); the DrawString anchor + align byte per surface are
 * read on the THEATER build (record `.analysis/rop6/audit/TXT1-text-render.md`).
 *
 * Absent code points are never skipped: the canvas font stack keeps a
 * generic fallback (`ROP6_FONT_STACK`) the way the device keeps its ALTER
 * font (cflFont::CreateAlterFont @0x298138 on both flCompleteInit paths).
 * @module render/rop6/txt-paint
 */
import { parseRoP6Form } from '../../ui/rop6/forms.js';
import { rop6UiFormElements } from '../../ui/rop6/binder.js';
import { rop6AdjustFormTree } from '../../ui/rop6/summary.js';
import {
  ROP6_FONT_STACK,
  layoutRoP6DeviceText,
  paintRoP6DeviceText,
  roP6DeviceAdvance,
  roP6DeviceBlockHeight,
  roP6DeviceTextString,
  roP6FontSlot,
  roP6SpaceAdvance,
} from './text.js';

/** Select-answer ink (EventSelect::DrawSelectAns theater @0x1b3c20): an
 *  answer not chosen before = 0xffd5e1e3, chosen before (GameSwitch::
 *  GetSwitchSelectBef @0x1a3148 == 1) = 0xff77888b (`itete eq` @0x1b3c6a-78),
 *  a pressed row = white (@0x1b3cb4-c0). The port has no select-before
 *  store: the grey leg is refused by name (`txt-select-bef-colour`). */
export const ROP6_TXT_ANSWER_COLOR = 0xffd5e1e3;
export const ROP6_TXT_ANSWER_COLOR_SELECTED_BEFORE = 0xff77888b;

/** Talk-window text panels (form 2, `cBaseFormTalk`). */
export const ROP6_TXT_TALK_PANEL = '_pnlText';
export const ROP6_TXT_NAMETAG_PANEL = '_pnlNameTag';

/**
 * Anchored runtime rects of a gameui form's NAMED controls (the device
 * hit-tests and draws the anchored values, `fnUiAdjustAreaByAnchor
 * @0x1b387c`; an unanchorable form falls back to the authored rects).
 * @returns {Map<string,{x:number,y:number,w:number,h:number}>}
 */
export function roP6TxtFormRects(formBytes, infoBytes, formId) {
  const form = parseRoP6Form(formBytes, { formIndex: formId - 1 });
  const els = rop6UiFormElements(formBytes, infoBytes, form);
  let adj = null;
  try { adj = rop6AdjustFormTree(form, formBytes); } catch { adj = null; }
  const out = new Map();
  for (const el of els) {
    if (!el || typeof el.name !== 'string' || out.has(el.name)) continue;
    const a = adj ? adj.get(el.offset) : null;
    const r = a || el.rect;
    out.set(el.name, { x: r.x, y: r.y, w: r.w, h: r.h });
  }
  return out;
}

/**
 * `PrintTalk::ConvertAlignTypeForEvt @0x1b1994` (op63's type t, 0..8, a 3x3
 * grid): h = t<3 -> 1 (left), t<6 -> 4 (right), else 2 (centre)
 * (`tst #0x1c0 / #0x38 / lsls #0x1d` @0x1b19a6-@0x1b19fc); v = t%3 == 0 ->
 * 8 (top), 1 -> 0x10 (centre), 2 -> 0x20 (bottom) (`tst #0x124/#0x92/#0x49`
 * @0x1b19ba-@0x1b19da). t > 8 -> 0.
 */
export function roP6PrintAlign(type) {
  const t = type & 0xffff;
  if (t > 8) return 0;
  const bit = 1 << t;
  let f = 0;
  if (bit & 0x1c0) f = 2;
  else if (bit & 0x38) f = 4;
  else if (bit & 0x07) f = 1;
  if (bit & 0x124) f |= 0x20;
  else if (bit & 0x92) f |= 0x10;
  else if (bit & 0x49) f |= 8;
  return f;
}

/**
 * `PrintTalk::CalcPrintTxtPos @0x1b1a00`: the DrawTypingString anchor inside
 * the panel: x = bit0 -> 0, bit1 -> w>>1, bit2 -> w; y = bit3 -> 0, bit4 ->
 * h>>1, bit5 -> h-50 (`subs #0x32` @0x1b1a1a). Absolute = panel origin +.
 */
export function roP6PrintAnchor(flags, panel) {
  let x = 0;
  let y = 0;
  if (flags & 1) x = 0;
  else if (flags & 2) x = panel.w >> 1;
  else if (flags & 4) x = panel.w;
  if (flags & 8) y = 0;
  else if (flags & 0x10) y = panel.h >> 1;
  else if (flags & 0x20) y = panel.h - 50;
  return { x: panel.x + x, y: panel.y + y };
}

/**
 * Device advances measured once per (slot, code point) on a canvas 2d
 * context at the slot's DESIGN size (unscaled), then rounded the device
 * way (text.js). `clear()` after the face finishes loading.
 */
export function createRoP6TxtMeasurer(ctx, faceMetrics = null) {
  const caches = [new Map(), new Map()];
  let metrics = faceMetrics;
  const canvasAdv = (slot, ch) => {
    ctx.save();
    try {
      ctx.font = `${roP6FontSlot(slot).size}px ${ROP6_FONT_STACK}`;
      return ctx.measureText(ch).width;
    } finally {
      ctx.restore();
    }
  };
  // The staged face's hmtx when parsed (device-exact, independent of which
  // face the canvas resolves); the canvas measure only for code points the
  // face lacks and the alter table does not cover (the fallback draws them).
  const face = (slot) => (ch) => {
    if (metrics) {
      const w = metrics.faceAdvance(slot)(ch);
      if (Number.isFinite(w)) return w;
    }
    return canvasAdv(slot, ch);
  };
  const idx = (slot) => (slot === 1 ? 1 : 0);
  return {
    /** Swap in the parsed face metrics (clears the caches). */
    setFace(m) {
      metrics = m || null;
      caches[0].clear();
      caches[1].clear();
    },
    hasFace: () => !!metrics,
    advance(slot) {
      const c = caches[idx(slot)];
      return (cp) => {
        let v = c.get(cp);
        if (v === undefined) {
          v = roP6DeviceAdvance(cp, idx(slot), face(idx(slot)));
          c.set(cp, v);
        }
        return v;
      };
    },
    space(slot) {
      const c = caches[idx(slot)];
      let v = c.get(-1);
      if (v === undefined) {
        v = roP6SpaceAdvance(idx(slot), face(idx(slot)));
        c.set(-1, v);
      }
      return v;
    },
    clear() {
      caches[0].clear();
      caches[1].clear();
    },
  };
}

/**
 * Lay out + paint one device DrawString.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{advance:Function, space:Function}} measurer
 * @param {{text?:string, bytes?:Uint8Array, slot:number, x:number, y:number,
 *   w?:number, align?:number, fill?:number, alpha?:number, maxLines?:number,
 *   sx:number, sy:number}} d  x/y = the DrawString anchor (design), w = the
 *   wrap width (0 = none), align = the device align byte.
 */
export function drawRoP6Text(ctx, measurer, d) {
  const slot = d.slot === 1 ? 1 : 0;
  const bytes = d.bytes instanceof Uint8Array ? d.bytes : new globalThis.TextEncoder().encode(String(d.text ?? ''));
  const plan = layoutRoP6DeviceText(bytes, {
    slot, maxWidth: d.w || 0, maxLines: d.maxLines, advance: measurer.advance(slot), space: measurer.space(slot),
  });
  const r = paintRoP6DeviceText(ctx, plan, {
    slot, x: d.x, y: d.y, align: d.align, fill: d.fill, alpha: d.alpha, sx: d.sx, sy: d.sy,
  });
  return {
    glyphs: r.glyphs, lines: r.lines, box: r.box, pages: plan.pages, oob: plan.oob,
    text: roP6DeviceTextString(plan),
    colors: plan.lines.flatMap((ln) => ln.glyphs.map((g) => (g.color === null ? -1 : g.color))),
  };
}

/** The narration anchor (EventTalkMono::SetMono theater @0x1b4ac8 + DrawMonoFade
 *  @0x1b2014): x = GetViewBoxHW @0x1f3ee4 (640), y = GetViewBoxHH @0x1f3f0c
 *  (384) - (GetTxtLineHeightPixel(text, GetViewBoxW) >> 1) (@0x1b4bac-d2);
 *  wrap = GetViewBoxW (1280), align 0x0a, slot 0, white. */
export function roP6MonoPlace(lineCount) {
  return { x: 640, y: 384 - (roP6DeviceBlockHeight(lineCount, 0) >> 1), w: 1280, align: 0x0a, slot: 0, fill: 0xffffffff };
}

/** Line count of a text at a slot/width (GetTxtLineHeightPixel's lines). */
export function roP6TxtLineCount(measurer, text, slot, width) {
  const bytes = new globalThis.TextEncoder().encode(String(text ?? ''));
  return layoutRoP6DeviceText(bytes, { slot, maxWidth: width, advance: measurer.advance(slot), space: measurer.space(slot) }).totalLines;
}
