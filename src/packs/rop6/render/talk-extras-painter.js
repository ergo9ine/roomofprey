/** Pack-6 (회색도시 2) G10 paint: narration / banner / item-pop draw ops.
 *
 * Pure op builders over the `talkextras.js` states: every op carries the
 * device's geometry (blob rects), strings (host-resolved), style (size /
 * color / alpha from the OnDraw bodies) and image refs (proven joins).
 * Op shapes:
 * - {t:'img', set, img, x, y, alpha, cite} — a real art blit; executed by
 *   `blitRoP6ImageOps` through `deps.image(set, img)` (sync, host-preloaded,
 *   the `paint.js` convention). Pixels land or the op refuses BY NAME.
 * - {t:'text', str, x, y, maxW, color, alpha, align, cite} — a text run:
 *   the exact `DrawString(x, y, maxW, align, str)` registers. Geometry +
 *   style asserted exactly; RASTERIZATION belongs to the host font path
 *   (`text.js` contract: layout pure, paint per-line fillText), so the
 *   raster executor records runs without faking glyphs. Glyph size is the
 *   shared font state (refused: `rop6-talkextras-font-size`).
 * - {t:'marker', x, y, w, h, color, label} — a GEOMETRY marker proving a
 *   proven rect hit the buffer. Explicitly not device art: per-cell sprite
 *   frames refuse (`rop6-talkextras-sprite-frame`); the host paints frames
 *   via the sprite path (`paintRoP6Frame`).
 *
 * Provenance: main binary; record `.analysis/rop6/audit/CF-small-surfaces.md`.
 */
import {
  ROP6_HUD_CONTRAST_MIN,
  ROP6_HUD_DARK_BG,
  ROP6_HUD_INK_SHADOW,
  ROP6_HUD_LIGHT_INK,
} from './hud-paint.js';

/** DrawString align words (`EFont::DrawString(i,i,i,a,str) @0x1930a0`;
 *  the 4th arg `a` is the ALIGN, not a size — h bit1 centre / bit2 right,
 *  v bit4 centre / bit5 bottom per `text.js`). [p6-TXT] RC2-04 closes
 *  `rop6-talkextras-font-size`: the glyph size is the SetNOLFontColor SLOT
 *  each OnDraw selects (text.js ROP6_FONT_SLOTS: slot 0 = 38 px, slot 1 =
 *  28 px at the 1280 frame, CreateGraphics @0x18f45c); every style below
 *  carries its slot, read on the theater build. */
export const ROP6_TEXT_ALIGN = Object.freeze({
  CENTRE: 0x12,
  RIGHT_VCENTRE: 0x14,
  MONO: 0x0a,
});

/** Mission-label style (`_pnlMissionName__OnDraw @0x15efd8`: slot 0;
 *  [p6-TXT] theater @0x1afe50: SetNOLFontColor(0, 0xffd9e7ed) @0x1afe78-86). */
export const ROP6_BANNER_MISSION_STYLE = Object.freeze({ color: 0xffd9e7ed, align: 0x12, slot: 0 });

/** Map-name style (`DrawMapName @0x1632c4`). [p6-TXT] slot 1 (theater
 *  @0x1b43c8: SetNOLFontColor(1, 0xff1c299c) @0x1b440e-1a; DrawString(w>>1,
 *  h>>1, w, 0x12) @0x1b442c-3c).
 *  [P6-UI-24] The port lacks the native light lower-bar plate behind
 *  `_pnlMapName`, so the native indigo `0xff1c299c` measures ~1.2:1 over the
 *  fallback `#1c1e22` strip. Re-ink the location line with the shared
 *  >=4.5:1 light tint + dark shadow so `정은창의 숙소` stays crisp. */
export const ROP6_BANNER_MAP_STYLE = Object.freeze({
  color: ROP6_HUD_LIGHT_INK,
  shadow: ROP6_HUD_INK_SHADOW,
  background: ROP6_HUD_DARK_BG,
  minContrast: ROP6_HUD_CONTRAST_MIN,
  align: 0x12,
  slot: 1,
});

/** Talk-2 skip cell (`_sgSkipBut`) + its light label ink. [P6-UI-24] The
 *  sprite art ships a dark label over the dark button plate; the port layers
 *  this high-contrast text run on the same button rect instead.
 *  [wave-4b] The native cell runs to x=1306 (26 px off the 1280 viewport), so
 *  the label/pill are clamped to the 1272 safe edge and the run is sized from
 *  the slot-1 Hangul advance (25.98 px) instead of the raw cell width. */
export const ROP6_TALK_SKIP_CELL = '_sgSkipBut';
export const ROP6_TALK_SKIP_LABEL = '건너뛰기';
export const ROP6_TALK_SKIP_RIGHT_MARGIN = 8;
export const ROP6_TALK_SKIP_LABEL_ADVANCE = 26;
export const ROP6_TALK_SKIP_PAD_X = 6;
export const ROP6_TALK_SKIP_STYLE = Object.freeze({
  color: ROP6_HUD_LIGHT_INK,
  shadow: ROP6_HUD_INK_SHADOW,
  background: ROP6_HUD_DARK_BG,
  minContrast: ROP6_HUD_CONTRAST_MIN,
  align: 0x12,
  slot: 1,
});

function talkSkipLabelWidth(str) {
  let units = 0;
  for (const ch of String(str)) units += (ch.codePointAt(0) ?? 0) > 0x2e80 ? 1 : 0.56;
  return Math.max(1, Math.ceil(units * ROP6_TALK_SKIP_LABEL_ADVANCE));
}

/** [P6-UI-24 wave-4b] Pill rect clamped to the 1272 px safe right edge so the
 *  final `'기'` can never sit against the 1280 viewport edge. */
export function rop6TalkSkipPillRects(cell, label = ROP6_TALK_SKIP_LABEL) {
  if (!cell) return null;
  const x = Number.isFinite(cell.x) ? cell.x : 0;
  const y = Number.isFinite(cell.y) ? cell.y : 0;
  const w = Number.isFinite(cell.w) ? cell.w : 0;
  const h = Number.isFinite(cell.h) ? cell.h : 0;
  const labelW = talkSkipLabelWidth(label);
  const rightLimit = Math.max(1, Math.min(x + w, 1280 - ROP6_TALK_SKIP_RIGHT_MARGIN));
  const pillW = Math.max(1, Math.min(Math.max(w, labelW + ROP6_TALK_SKIP_PAD_X * 2), rightLimit));
  const pillX = Math.max(0, rightLimit - pillW);
  const pill = { x: pillX, y, w: Math.min(pillW, rightLimit - pillX), h };
  const half = labelW >> 1;
  const textX = Math.min(pill.x + (pill.w >> 1), rightLimit - half);
  return { pill, textX: Math.max(pill.x, textX), maxW: Math.min(pill.w, labelW), rightLimit };
}


/** Item-name style (`_pnlItemName__OnDraw @0x18df4c`: slot 0; [p6-TXT]
 *  theater @0x1df9e8: SetNOLFontColor(0, 0xff2e3435) @0x1df9f2-a04; align
 *  0x14 @0x1dfa36). EFont registers (oracle choke point): SetNOLFontColor
 *  sets ONLY the outline word (stored AABBGGRR at font+0x30, recorded
 *  channel-swapped #35342e); the glyph fill (`color`) is SetFontInColor's
 *  register, never written by this panel, so it rests at the font default
 *  white 0xffffffff. `outlineWord` is the raw SetNOLFontColor argument;
 *  `shadow` is its channel-swapped form (`rop6SwapRgbChannels`) for hosts
 *  that stroke an outline pass. */
export const ROP6_ITEMPOP_NAME_STYLE = Object.freeze({
  color: 0xffffffff, outlineWord: 0xff2e3435, shadow: 0xff35342e, align: 0x14, slot: 0,
});

/** Channel-swap an ARGB word (R<->B): the device font outline store layout. */
export function rop6SwapRgbChannels(argb) {
  const v = argb >>> 0;
  return ((v & 0xff000000) | ((v & 0x000000ff) << 16) | (v & 0x0000ff00) | ((v & 0x00ff0000) >>> 16)) >>> 0;
}

/** Narration text style (`DrawMonoFade @0x1610f4`: color -1, align 0xa).
 *  [p6-TXT] slot 0 (theater @0x1b2014: SetNOLFontColor(0, -1) @0x1b2038-50;
 *  DrawString(GetViewBoxHW, s16[slot+0x24], GetViewBoxW, 0x0a) @0x1b20dc-
 *  @0x1b2108; the y is SetMono's GetViewBoxHH - GetTxtLineHeightPixel>>1
 *  @0x1b4bac-d2). */
export const ROP6_MONO_STYLE = Object.freeze({ color: 0xffffffff, align: 0x0a, slot: 0 });

/** Item icon draw box (`_pnlItemIcon__OnDraw @0x18dfb0`: size 0x64). */
export const ROP6_ITEMPOP_ICON_BOX = 100;

export function createRoP6Raster(w, h) {
  return { w, h, rgba: new Uint8ClampedArray(w * h * 4) };
}

export function countRoP6RasterPx(raster) {
  let n = 0;
  const a = raster.rgba;
  for (let i = 3; i < a.length; i += 4) if (a[i] !== 0) n += 1;
  return n;
}

function asrHalf(v) {
  return v >> 1;
}

/**
 * Narration text ops (`DrawMonoFade @0x1610f4`).
 * `[mono+4] == 0` → the typing reveal (`DrawTypingString @0x1934d8`),
 * else the full string (`DrawString @0x1930a0`). The exact anchor composes
 * the viewbox centre (`@0x19fa84`) with s16@[slot+0x24]; the composition is
 * refused (`rop6-talkextras-mono-pos`) and the op carries the raw inputs.
 */
export function monoOps(mono, viewBox) {
  if (!mono || mono.win === -1 || !mono.text) return [];
  const vw = viewBox?.w ?? 1280;
  const vh = viewBox?.h ?? 768;
  return [{
    t: 'text',
    str: mono.text,
    cx: asrHalf(vw),
    cy: asrHalf(vh),
    params: [...(mono.params || [])],
    color: ROP6_MONO_STYLE.color,
    alpha: monoAlpha(mono),
    align: ROP6_MONO_STYLE.align,
    slot: ROP6_MONO_STYLE.slot,
    typing: mono.win === 0,
    posRefusal: 'rop6-talkextras-mono-pos (anchor = viewbox @0x19fa84 + s16@[slot+0x24] @0x161182; composition + op-u16 mapping unproven)',
    cite: 'DrawMonoFade @0x1610f4',
  }];
}

function monoAlpha(mono) {
  // Per-slot fades chase 0..100; hidden slots contribute nothing.
  const vis = mono.slots.some((s) => s !== -1);
  return vis ? 100 : 0;
}

/**
 * Banner ops: the back-sprite marker + the two centred size-18 labels
 * (alpha `[0xc0]`), + the completion-sprite marker in state 3 iff flag.
 * `cells` = name→rect (from the mount); `content` = {label, mapName}.
 */
/** Form 6/15 `_pnlBlack` veil (`FillAlphaRect @0x1a057c`, 80% -> trace 204). */
export const ROP6_TALKEXTRA_DIM_ALPHA = 80;

export function bannerOps(banner, cells, content = {}) {
  if (!banner || banner.state === -1) return [];
  const ops = [{ t: 'dim', x: 0, y: 0, w: 1280, h: 768, alpha: ROP6_TALKEXTRA_DIM_ALPHA, cite: '_pnlBlack FillAlphaRect @0x1a057c (form 6)' }];
  const back = cells[ROP6_BANNER_BACK] || cells.back;
  if (back) {
    ops.push({
      t: 'marker', x: back.x, y: back.y, w: back.w, h: back.h,
      color: 0x2a2a2a, label: `_sgMissionBack state=${banner.state}`,
      frameRefusal: 'rop6-talkextras-sprite-frame (_sgMissionBack frames via the sprite path)',
    });
  }
  const label = content.label ?? '';
  const mapName = content.mapName ?? '';
  const mission = cells[ROP6_BANNER_MISSION] || cells.missionName;
  if (mission && label) {
    ops.push({
      t: 'text', str: label,
      x: mission.x + asrHalf(mission.w), y: mission.y + asrHalf(mission.h),
      maxW: mission.w,
      color: ROP6_BANNER_MISSION_STYLE.color,
      alpha: banner.alpha, align: ROP6_BANNER_MISSION_STYLE.align, slot: ROP6_BANNER_MISSION_STYLE.slot,
      cite: '_pnlMissionName__OnDraw @0x15efd8',
    });
  }
  const map = cells[ROP6_BANNER_MAP] || cells.mapName;
  if (map && mapName) {
    ops.push({
      t: 'text', str: mapName,
      x: map.x + asrHalf(map.w), y: map.y + asrHalf(map.h),
      maxW: map.w,
      color: ROP6_BANNER_MAP_STYLE.color,
      shadow: ROP6_BANNER_MAP_STYLE.shadow,
      minContrast: ROP6_BANNER_MAP_STYLE.minContrast,
      alpha: banner.alpha, align: ROP6_BANNER_MAP_STYLE.align, slot: ROP6_BANNER_MAP_STYLE.slot,
      cite: 'DrawMapName @0x1632c4',
    });
  }
  const compShown = typeof banner.compShown === 'function'
    ? banner.compShown()
    : banner.flag !== 0 && banner.state >= 0 && banner.state < 3;
  if (compShown) {
    const comp = cells[ROP6_BANNER_COMP] || cells.missionComp;
    if (comp) {
      ops.push({
        t: 'marker', x: comp.x, y: comp.y, w: comp.w, h: comp.h,
        color: 0x3a3a3a, label: '_sprMissionComp shown (flag 1, state 0..2)',
        frameRefusal: 'rop6-talkextras-sprite-frame (_sprMissionComp frames via the sprite path)',
      });
    }
  }
  return ops;
}

const ROP6_BANNER_BACK = '_sgMissionBack';
const ROP6_BANNER_MISSION = '_pnlMissionName';
const ROP6_BANNER_MAP = '_pnlMapName';
const ROP6_BANNER_COMP = '_sprMissionComp';

/**
 * ItemPop ops: the back-variant marker + name (size 20) + desc + the icon
 * blit centred in the icon cell (`DrawItemIdx @0x14dcac`, alpha `[0xd0]`).
 * `item` = {name, desc, set, img}.
 */
export function itemPopOps(pop, cells, item = {}) {
  if (!pop || pop.state === -1) return [];
  const ops = [{ t: 'dim', x: 0, y: 0, w: 1280, h: 768, alpha: ROP6_TALKEXTRA_DIM_ALPHA, cite: '_pnlBlack FillAlphaRect @0x1a057c (form 15)' }];
  const backName = pop.variant === 1 ? '_sgPopBack1' : '_sgPopBack0';
  const back = cells[backName];
  if (back) {
    ops.push({
      t: 'marker', x: back.x, y: back.y, w: back.w, h: back.h,
      color: 0x2e2e2e, label: `${backName} (op${pop.variant === 1 ? 107 : 108})`,
      frameRefusal: 'rop6-talkextras-sprite-frame (PopBack frames via the sprite path)',
    });
  }
  const name = cells._pnlItemName || cells.name;
  if (pop.state !== 2 && name && item.name) {
    ops.push({
      t: 'text', str: item.name,
      x: name.x + name.w, y: name.y + asrHalf(name.h),
      maxW: name.w,
      color: ROP6_ITEMPOP_NAME_STYLE.color,
      shadow: ROP6_ITEMPOP_NAME_STYLE.shadow,
      alpha: pop.alpha, align: ROP6_ITEMPOP_NAME_STYLE.align, slot: ROP6_ITEMPOP_NAME_STYLE.slot,
      cite: '_pnlItemName__OnDraw @0x18df4c',
    });
  }
  const desc = cells._pnlItemDsc || cells.desc;
  if (pop.state !== 2 && desc && item.desc) {
    ops.push({
      t: 'text', str: item.desc,
      x: desc.x + desc.w, y: desc.y + asrHalf(desc.h),
      maxW: desc.w,
      color: ROP6_ITEMPOP_DESC_STYLE.color,
      shadow: ROP6_ITEMPOP_DESC_STYLE.shadow,
      alpha: pop.alpha, align: ROP6_ITEMPOP_DESC_STYLE.align, slot: ROP6_ITEMPOP_DESC_STYLE.slot,
      cite: '_pnlItemDsc__OnDraw @0x18dee8',
    });
  }
  const icon = cells._pnlItemIcon || cells.icon;
  if (icon && Number.isInteger(item.set) && Number.isInteger(item.img)) {
    ops.push({
      t: 'img', set: item.set, img: item.img,
      box: { x: icon.x, y: icon.y, w: icon.w, h: icon.h, size: ROP6_ITEMPOP_ICON_BOX },
      alpha: pop.alpha,
      cite: 'DrawItemIdx @0x14dcac via _pnlItemIcon__OnDraw @0x18dfb0',
    });
  }
  return ops;
}

/** Item-desc style (`_pnlItemDsc__OnDraw @0x18dee8`: slot 1; [p6-TXT]
 *  theater @0x1df984: SetNOLFontColor(1, 0xff8c999b) @0x1df98e-a0). Same
 *  register split as the name style: fill rests at the font default white,
 *  the SetNOLFontColor word is the outline (recorded #9b998c). */
export const ROP6_ITEMPOP_DESC_STYLE = Object.freeze({
  color: 0xffffffff, outlineWord: 0xff8c999b, shadow: 0xff9b998c, align: 0x14, slot: 1,
});

/**
 * Talk indicator ops: the auto/skip/backlog sprite STATE words the device
 * arms (`ChangeState(1|3|4|5)` legs in `_pnlTAuto__OnKeypress @0x15f0f0`
 * and `_sgAutoBut__OnSpriteEnd @0x15f5c8`). The host applies them through
 * the sprite path; the port never invents frames. Rest visual, three
 * agreeing witnesses (`ite eq` each): auto OFF → 1, auto ON → 4
 * (`@0x15f118`, `@0x15f5e8`, `@0x15f60e`).
 */
export function talkIndicatorOps(skipAuto) {
  if (!skipAuto) return [];
  // Auto rest state 4 applies ONLY to _sgAutoBut; _sgSkipBut and _sgBacklogBut
  // remain at rest state 1 (no auto-driven rest visual on skip/backlog).
  const autoState = skipAuto.auto ? 4 : 1;
  return [
    { t: 'sprite-state', cell: '_sgAutoBut', state: autoState, cite: '_pnlTAuto__OnKeypress @0x15f0f0 + _sgAutoBut__OnSpriteEnd @0x15f5c8' },
    { t: 'sprite-state', cell: '_sgSkipBut', state: 1, cite: 'rest word 1 (no byte-driven skip visual @0x15f380)' },
    { t: 'sprite-state', cell: '_sgBacklogBut', state: 1, cite: '_sgBacklogBut__OnAction @0x15f65c (rest state 1)' },
  ];
}

/** [P6-UI-24] High-contrast `건너뛰기` label run over the Talk-2 skip button.
 *  The dark ink baked into the sprite art loses its Edge against the button
 *  plate; this op keeps the device cell geometry and swaps only the ink. */
export function rop6TalkSkipLabelOps(cells, opts = {}) {
  const cell = cells ? (cells[ROP6_TALK_SKIP_CELL] || cells.skip) : null;
  if (!cell) return [];
  const label = typeof opts.label === 'string' && opts.label ? opts.label : ROP6_TALK_SKIP_LABEL;
  const geo = rop6TalkSkipPillRects(cell, label);
  if (!geo) return [];
  return [{
    t: 'text',
    str: label,
    x: geo.textX,
    y: cell.y + ((Number.isFinite(cell.h) ? cell.h : 0) >> 1),
    maxW: geo.maxW,
    pill: geo.pill,
    rightLimit: geo.rightLimit,
    color: ROP6_TALK_SKIP_STYLE.color,
    shadow: ROP6_TALK_SKIP_STYLE.shadow,
    background: ROP6_TALK_SKIP_STYLE.background,
    minContrast: ROP6_TALK_SKIP_STYLE.minContrast,
    align: ROP6_TALK_SKIP_STYLE.align,
    slot: ROP6_TALK_SKIP_STYLE.slot,
    alpha: 100,
    cite: '_sgSkipBut label over the Talk-2 button plate ([P6-UI-24 wave-4b] legibility + 1272 edge clamp)',
  }];
}

/**
 * Execute `img` + `marker` ops into an RGBA raster.
 * - `img`: `deps.image(set, img)` → {w,h,rgba}|null (sync, host-preloaded).
 *   Centred in `op.box` (the device centres icons: halves via asr), scaled
 *   by `op.box.size` when present (icon box 100: scale = size/max(w,h) —
 *   the DrawItemIdx size lane; refused when absent → 1:1 + note), blended
 *   ONE / ONE_MINUS_SRC_ALPHA (`K-draw`) times op.alpha/100. A null image
 *   refuses BY NAME (never a throw, never phantom pixels).
 * - `marker`: solid fill of the proven rect (GEOMETRY proof, not art).
 * - `text` / `sprite-state` / `dim`: recorded, never rasterized (host
 *   font / sprite / veil paths own those pixels; a `dim` veil neither
 *   refuses nor alters the marker geometry proof).
 * @returns {{imgPx, markerPx, texts, sprites, dims, refused}}.
 */
function blitSingleImgOp(op, deps, raster, out) {
  let im = null;
  try {
    im = deps?.image?.(op.set, op.img) ?? null;
  } catch (err) {
    out.refused.push(`rop6-talkextras-img-threw (set ${op.set} img ${op.img}: ${err?.message ?? err})`);
    return;
  }
  if (!im || !im.rgba || !im.w || !im.h) {
    out.refused.push(`rop6-talkextras-img-null (set ${op.set} img ${op.img} unavailable; ${op.cite ?? 'unproven join'})`);
    return;
  }
  const box = op.box || { x: op.x | 0, y: op.y | 0, w: im.w, h: im.h };
  let dw = im.w;
  let dh = im.h;
  if (op.fit === 'aspect' && (box.w | 0) > 0 && (box.h | 0) > 0) {
    const s = Math.min((box.w | 0) / im.w, (box.h | 0) / im.h);
    dw = Math.max(1, Math.round(im.w * s));
    dh = Math.max(1, Math.round(im.h * s));
  } else if (box.size) {
    const s = box.size / Math.max(im.w, im.h);
    dw = Math.max(1, Math.round(im.w * s));
    dh = Math.max(1, Math.round(im.h * s));
  }
  const dx = (box.x | 0) + (((box.w | 0) - dw) >> 1);
  const dy = (box.y | 0) + (((box.h | 0) - dh) >> 1);
  out.imgPx += blitNearest({ raster, im, dx, dy, dw, dh, alphaMul: (op.alpha ?? 100) / 100 });
}

export function blitRoP6ImageOps(ops, deps, raster) {
  const out = { imgPx: 0, markerPx: 0, texts: [], sprites: [], dims: [], refused: [] };
  if (!raster || !raster.rgba) {
    out.refused.push('rop6-talkextras-no-raster (executor needs a raster)');
    return out;
  }
  for (const op of ops || []) {
    if (!op || typeof op !== 'object') continue;
    if (op.t === 'dim') { out.dims.push(op); continue; }
    if (op.t === 'text') { out.texts.push(op); continue; }
    if (op.t === 'sprite-state' || op.t === 'sprite') { out.sprites.push(op); continue; }
    if (op.t === 'marker') { out.markerPx += fillRect(raster, op.x | 0, op.y | 0, op.w | 0, op.h | 0, op.color); continue; }
    if (op.t === 'img') { blitSingleImgOp(op, deps, raster, out); continue; }
    out.refused.push(`rop6-talkextras-bad-op (unknown op '${op.t}')`);
  }
  return out;
}

function fillRect(raster, x, y, w, h, color) {
  const r = (color >>> 16) & 0xff;
  const g = (color >>> 8) & 0xff;
  const b = color & 0xff;
  let n = 0;
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(raster.w, x + w);
  const y1 = Math.min(raster.h, y + h);
  for (let yy = y0; yy < y1; yy += 1) {
    for (let xx = x0; xx < x1; xx += 1) {
      const o = (yy * raster.w + xx) * 4;
      raster.rgba[o] = r;
      raster.rgba[o + 1] = g;
      raster.rgba[o + 2] = b;
      raster.rgba[o + 3] = 255;
      n += 1;
    }
  }
  return n;
}

function blitNearest({ raster, im, dx, dy, dw, dh, alphaMul }) {
  let n = 0;
  for (let yy = 0; yy < dh; yy += 1) {
    const sy = Math.min(im.h - 1, (yy * im.h / dh) | 0);
    const ty = dy + yy;
    if (ty < 0 || ty >= raster.h) continue;
    for (let xx = 0; xx < dw; xx += 1) {
      const sx = Math.min(im.w - 1, (xx * im.w / dw) | 0);
      const tx = dx + xx;
      if (tx < 0 || tx >= raster.w) continue;
      const so = (sy * im.w + sx) * 4;
      const sa = (im.rgba[so + 3] / 255) * alphaMul;
      if (sa <= 0) continue;
      const to = (ty * raster.w + tx) * 4;
      const da = raster.rgba[to + 3] / 255;
      const oa = sa + da * (1 - sa);
      if (oa <= 0) continue;
      raster.rgba[to] = Math.round((im.rgba[so] * sa + raster.rgba[to] * da * (1 - sa)) / oa);
      raster.rgba[to + 1] = Math.round((im.rgba[so + 1] * sa + raster.rgba[to + 1] * da * (1 - sa)) / oa);
      raster.rgba[to + 2] = Math.round((im.rgba[so + 2] * sa + raster.rgba[to + 2] * da * (1 - sa)) / oa);
      raster.rgba[to + 3] = Math.round(oa * 255);
      n += 1;
    }
  }
  return n;
}
