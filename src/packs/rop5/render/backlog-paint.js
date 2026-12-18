/** RoP5 form 9 backlog painter: turns `roP5BacklogView` into canvas ops.
 *
 * Draw order = form tree order: BG dim (FillFullAlphaRect @0x13ce84),
 * line/deco/title sprites (set 15), scrollbar (up sprite, native
 * `DrawImgEx` track/thumb from `SET_40` defaults 16:11 / 16:12, down sprite),
 * then the text area (voice blits, names, bodies @0x13d564) clipped strictly
 * to the `1_8.bin` `pnlTalkLog` panel and the rule lines @0x13e06a-118.
 * Every panel clips to its anchored rect (`cflUiContainer::Draw`
 * @0x19d0b2-0f6). Missing assets silent-skip through paintRoP5Scene, never
 * throw.
 * @module render/rop5/backlog-paint
 */
import { paintRoP5Scene } from './scene.js';
import { freshRoP5Fx } from './sprite.js';
import { paintRoP5Dialogue, ROP5_HIGHLIGHT_COLORS, isRoP5SmallUi } from '../ui/dialogue.js';
import { ROP5_BACKLOG_APPEAR_TICKS, ROP5_BACKLOG_LINE_GAP } from '../ui/backlog.js';
import { ROP5_FONT_SLOTS, formatRop5CssFont } from './typography.js';

const blit = (setNo, imgNo, x, y, fx) => ({
  op: { kind: 'blit', el: { setNo, imgNo, box: { x, y, w: 0, h: 0 }, align: 9, ...(fx ? { fx } : {}) } },
});
const sprite = (s) => ({ op: { kind: 'sprite', x: s.x, y: s.y, sprite: { setNo: s.setNo, dataIdx: s.dataIdx, cutIdx: s.cutIdx ?? 0 } } });

/** Retired back-pill crop sentinel: the native tab now rests flush at y=640. */
export const ROP5_BACKLOG_BACK_BOTTOM = 640;

/** Native `1_8.bin` `pnlTalkLog` (reg 25) viewport at the 960x640 design size. */
export const ROP5_BACKLOG_PANEL_RECT = Object.freeze({ x: 65, y: 23, w: 833, h: 559 });

function backlogPanelClip(view, panelRect) {
  const candidate = panelRect && typeof panelRect === 'object' ? panelRect : view?.area?.clip;
  if (candidate && Number.isFinite(candidate.x) && Number.isFinite(candidate.y)
    && Number.isFinite(candidate.w) && Number.isFinite(candidate.h)) return candidate;
  const surface = view?.surface ?? {};
  const w = Number.isFinite(surface.w) ? surface.w : 960;
  const h = Number.isFinite(surface.h) ? surface.h : 640;
  if (w === 960 && h === 640) return ROP5_BACKLOG_PANEL_RECT;
  return { x: 65, y: 23, w: Math.max(0, w - 127), h: Math.max(0, h - 81) };
}

/**
 * BackLog-only highlight table (`P5-UI-15`): `SET_39` escapes use index 2,
 * which is a dark blue on the normal talk box but nearly invisible over the
 * 80%-black BackLog veil. Brighten the low-contrast indices without touching
 * the native talk-box `ROP5_HIGHLIGHT_COLORS` table.
 */
export const ROP5_BACKLOG_HIGHLIGHT_COLORS = Object.freeze(ROP5_HIGHLIGHT_COLORS.map((argb, idx) => {
  if (idx === 1) return 0xffc3ccda; // black -> light slate (shadow text)
  if (idx === 2) return 0xff7cc9ff; // #0f6edf -> readable sky blue
  if (idx === 3) return 0xff7aa8ff; // #1043e8 -> periwinkle
  if (idx === 4) return 0xff6fe1ff; // #14b5e3 -> bright cyan
  return argb;
}));

/** Pure paint plan: ordered clip groups of scene ops / text items. */
export function planRoP5Backlog(view, panelRect = null) {
  const groups = [];
  groups.push({
    clip: null,
    items: [{ op: { kind: 'rect', el: { color: view.dim.color, alpha: view.dim.alpha / 100, box: { x: view.dim.x, y: view.dim.y, w: view.dim.w, h: view.dim.h } } } }],
  });
  for (const s of view.sprites) {
    groups.push({ clip: s.clip, items: [sprite(s)] });
  }
  if (scrollbarVisible(view)) {
    const sb = view.scrollbar;
    groups.push({ clip: sb.up.clip, items: [sprite(sb.up)] });
    groups.push({
      clip: sb.body,
      items: [
        blit(sb.track.setNo, sb.track.imgNo, sb.track.x, sb.track.y, { ...freshRoP5Fx(), flags: 0x100, scaleX: 100, scaleY: sb.track.scaleY }),
        blit(sb.thumb.setNo, sb.thumb.imgNo, sb.thumb.x, sb.thumb.y),
      ],
    });
    groups.push({ clip: sb.down.clip, items: [sprite(sb.down)] });
  }
  if (view.area && backlogRevealed(view)) {
    const items = [];
    for (const row of view.area.rows) {
      if (row.voice) {
        const pressed = row.voice.pressed === true || view.pressedVoiceEntryIndex === row.index;
        const imgNo = pressed && Number.isFinite(view.voicePressedImgNo) ? view.voicePressedImgNo : row.voice.imgNo;
        items.push(blit(row.voice.setNo, imgNo, row.voice.x, row.voice.y));
      }
      if (row.name) items.push({ text: row.name });
      if (row.body) items.push({ text: row.body });
    }
    const rule = view.area.rule;
    for (const y of view.area.rules) {
      items.push(blit(rule.setNo, rule.left, rule.xLeft, y));
      items.push(blit(rule.setNo, rule.mid, rule.xMid, y, { ...freshRoP5Fx(), flags: 0x100, scaleX: rule.midScaleX, scaleY: 100 }));
      items.push(blit(rule.setNo, rule.right, rule.xRight, y));
    }
    groups.push({ clip: backlogPanelClip(view, panelRect), items });
  }
  return { groups, mask: null };
}

/** Native little-endian ABGR word -> ARGB (`0xff748790` -> `#908774`):
 *  the backlog name literals (@0x13d758/@0x13d75c) are ABGR, while
 *  `paintRoP5Dialogue` consumes ARGB (the DrawNameTag lane swaps the same
 *  way). CSS-string styles pass through untouched. */
function backlogStyleArgb(style) {
  const swap = (word) => {
    if (typeof word !== 'number') return word;
    const n = word >>> 0;
    return (((n & 0xff) << 16) | (n & 0xff00) | ((n >>> 16) & 0xff) | (n & 0xff000000)) >>> 0;
  };
  return { fill: swap(style.fill), outline: swap(style.outline) };
}

/** The dialogue painter clips each line to its laid-out width; when the
 *  host measure ran at a smaller scale than the entry font, that clip
 *  would shear glyphs (P5-UI-12). Widen line widths to the rendered glyph
 *  measure so the clip always contains the glyphs; the panel clip applied
 *  by this painter still bounds the row. Left-aligned anchors are
 *  unaffected (x does not depend on width). */
function backlogGlyphLayout(ctx, layout, t, entryFont) {
  if (!layout || !Array.isArray(layout.lines) || typeof ctx?.measureText !== 'function') return layout;
  const dec = new TextDecoder();
  const prevFont = ctx.font;
  if (entryFont?.cssFont) ctx.font = entryFont.cssFont;
  let changed = false;
  const lines = layout.lines.map((ln) => {
    const slice = t.bytes && ln.end > ln.start ? t.bytes.subarray(ln.start, ln.end) : null;
    if (!slice) return ln;
    const text = dec.decode(slice).replace(/[\u0007\u000b\f\u0008\u0009]/g, '');
    if (!text) return ln;
    const glyphCount = Array.from(text).length;
    const glyphW = (Number(ctx.measureText(text).width) || 0)
      + (Number(entryFont?.letterSpace) || 0) * Math.max(0, glyphCount - 1);
    if (!(glyphW > ln.width)) return ln;
    changed = true;
    return { ...ln, width: glyphW };
  });
  if (prevFont !== undefined) ctx.font = prevFont;
  return changed ? { ...layout, lines } : layout;
}

function backlogEntryFont(view, passed) {
  const surface = view?.surface ?? {};
  const w = Number.isFinite(surface.w) ? surface.w : 960;
  const h = Number.isFinite(surface.h) ? surface.h : 640;
  const slot = isRoP5SmallUi(w, h) ? ROP5_FONT_SLOTS.slot0.small : ROP5_FONT_SLOTS.slot0.big;
  const font = {
    family: slot.family,
    cssFamily: slot.cssFamily,
    cssFont: formatRop5CssFont(slot),
    size: slot.size,
    height: slot.height,
    baselineOffset: slot.baselineOffset,
    letterSpace: slot.letterSpace,
    lineHeight: ROP5_BACKLOG_LINE_GAP,
    bold: false,
    boldStrength: 100,
  };
  if (passed && typeof passed.measure === 'function') font.measure = passed.measure;
  return font;
}

function safeBacklogAssets(assets) {
  if (assets && typeof assets.imageAt === 'function' && typeof assets.spriteSet === 'function'
    && typeof assets.spriteImage === 'function' && typeof assets.imageSize === 'function') return assets;
  const src = assets && typeof assets === 'object' ? assets : {};
  const method = (name) => (typeof src[name] === 'function' ? src[name].bind(src) : () => null);
  return {
    ...src,
    imageAt: method('imageAt'),
    spriteSet: method('spriteSet'),
    spriteImage: method('spriteImage'),
    imageSize: method('imageSize'),
  };
}

function backlogRevealed(view) {
  if (!Number.isFinite(view?.appearTick)) return true;
  return view.appearTick >= ROP5_BACKLOG_APPEAR_TICKS.title;
}

function scrollbarVisible(view) {
  if (!backlogRevealed(view) || !view?.scrollbar) return false;
  const total = Number.isFinite(view.totalLines) ? view.totalLines : (Number.isFinite(view.total) ? view.total : null);
  const visible = Number.isFinite(view.visibleLines) ? view.visibleLines : (Number.isFinite(view.visible) ? view.visible : null);
  if (total != null && visible != null) return total > visible;
  return true;
}

/** Paint one backlog view. `font` = Slot 0 source; entry typography is always
 * canonical `RoP5Yba` (38/50 baseline40 ls1 big, 28/36 baseline29 ls1 small). */
export function paintRoP5Backlog(ctx, view, assets, opts = {}) {
  const options = opts && typeof opts === 'object' ? opts : {};
  const { groups } = planRoP5Backlog(view, options.panelRect ?? null);
  const entryFont = backlogEntryFont(view, options.font);
  const safeAssets = safeBacklogAssets(assets);
  let painted = 0;
  for (const g of groups) {
    ctx.save();
    try {
      if (g.clip) {
        ctx.beginPath();
        ctx.rect(g.clip.x, g.clip.y, g.clip.w, g.clip.h);
        ctx.clip();
      }
      for (const item of g.items) {
        if (item.op) {
          painted += paintRoP5Scene(ctx, { ops: [item.op], viewW: view.surface.w, viewH: view.surface.h }, safeAssets);
        } else if (item.text) {
          const t = item.text;
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          painted += paintRoP5Dialogue(ctx, {
            bytes: t.bytes, layout: backlogGlyphLayout(ctx, t.layout, t, entryFont),
            anchor: { x: t.x, y: t.y, align: 9 },
            font: entryFont,
            style: backlogStyleArgb(t.style),
            highlightColors: ROP5_BACKLOG_HIGHLIGHT_COLORS,
          });
        }
      }
    } finally {
      ctx.restore();
    }
  }
  return painted;
}
