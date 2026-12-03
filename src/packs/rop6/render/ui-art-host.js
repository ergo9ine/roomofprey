/**
 * Pack-6 (회색도시 2) host-side device-art painting helpers.
 *
 * Bridges the host's async sprite/image caches (`ensureSprite`, `ensureImage`,
 * `blitSteady`, `paintCtx`) to real device SpriteGroup/Sprite art across:
 *   - MainMenu (Form 25)
 *   - Episode (Form 28)
 *   - Field HUD & Countdown Timer (Form 1 + EventTimer)
 *   - Talk backdrop & controls (Form 2)
 *   - Inventory (Form 14)
 *   - CommonPop (Form 3), ItemPop (Form 15), Banner (Form 6)
 *   - Action/Tab/Slide QTE (Form 36)
 *   - Standalone Options (Form 22), Recommend/Coupon (Form 37), Theater (Forms 43..56)
 *
 * All painting goes through `drawImage` / `paintRoP6FramePlanned` under active
 * 1280x768 design transforms (zero `getImageData` readbacks on live canvas).
 *
 * @module packs/rop6/render/ui-art-host
 */
import { applyRoP6LinkFx } from './sprite.js';
import { planRoP6Frame, paintRoP6FramePlanned } from './frame.js';
import { roP6CutAtTick, roP6SpriteSlots7 } from './spritestate.js';
import { rop6AdjustFormTree } from '../ui/summary.js';
import { rop6UiFormElements } from '../ui/binder.js';
import { roP6TalkextrasCell, ROP6_TALK_CELLS } from '../ui/talk-extras.js';
import { hudPaintOps, hudTimerOps } from './hud-paint.js';
import { invenPaintOps } from './inventory-painter.js';
import { ROP6_OPT_TAB_OFFSETS, ROP6_OPT_TAB_SPRITES } from './options-paint.js';
import { ROP6_EP_ARROWS, ROP6_EP_LIST_AREA, ROP6_EP_TABS } from '../ui/screens.js';
import { ROP6_OPTION_TABS } from '../ui/options.js';

const ROP6_DESIGN_W = 1280;
const ROP6_DESIGN_H = 768;

/** Fallback MainMenu/Episode BG sprite sets by episode index (SET_15 u32@+8). */
const ROP6_EPISODE_BG_SETS = Object.freeze([247, 569, 570, 571, 572, 573]);

/** Episode (Form 28) Up tab sprites (kind-3 Sprite tails verified on 1_27.bin). */
const ROP6_EP_TAB_SPRITES = Object.freeze({
  0: Object.freeze({ act: { set: 251, data: 4 }, noact: { set: 251, data: 5 } }),
  1: Object.freeze({ act: { set: 255, data: 9 }, noact: { set: 255, data: 5 } }),
  2: Object.freeze({ act: { set: 255, data: 4 }, noact: { set: 255, data: 0 } }),
});

/** Form 37 Recommend/Coupon static SpriteGroups (1_36.bin). */
const ROP6_COUPON_SPRITES = Object.freeze([
  { set: 548, data: 0, x: 126, y: 78 },
  { set: 548, data: 3, x: 150, y: 100 },
  { set: 548, data: 7, x: 1072, y: 103 },
  { set: 548, data: 18, x: 739, y: 104 },
  { set: 548, data: 21, x: 912, y: 104 },
  { set: 549, data: 0, x: 482, y: 179 },
  { set: 549, data: 3, x: 860, y: 182 },
  { set: 548, data: 24, x: 984, y: 331 },
]);

const ROP6_QTE_STATE_IDX = Object.freeze({ appear: 0, current: 1, success: 2, fail: 3 });

const ROP6_QTE_STATE_COLORS = Object.freeze({
  current: '#ffd479',
  success: '#7fd4a8',
  fail: '#e57373',
});

const ROP6_SLIDE_ROLE_COLORS = Object.freeze({
  hit: '#7fd4a8',
  next: '#ffd479',
  wait: '#ffffff',
});

const ROP6_SLIDE_ROLE_DATA = Object.freeze({ hit: 2, next: 0 });

const formCache = new WeakMap();
const prefetchedDatas = new WeakSet();

function prefetchDataImages(host, parsed, sd) {
  if (prefetchedDatas.has(sd)) return;
  prefetchedDatas.add(sd);
  const imageSet = parsed.header.imageSetNo;
  for (const c of sd.cuts) {
    const fr = parsed.frames[c.frame];
    if (!fr || !fr.parts) continue;
    for (const p of fr.parts) host.ensureImage(imageSet, p.image);
  }
}

/** Parse and cache a form's elements, anchored rects, and 7-slot sprite tables. */
export function rop6CachedFormArt(formRec, infoBytes) {
  if (!formRec || formRec.st !== 'ready' || !formRec.form || !formRec.bytes || !infoBytes) return null;
  const cached = formCache.get(formRec.form);
  if (cached && cached.info === infoBytes) return cached;
  let els = [];
  let adj = null;
  try {
    els = rop6UiFormElements(formRec.bytes, infoBytes, formRec.form);
    adj = rop6AdjustFormTree(formRec.form, formRec.bytes);
  } catch { /* expected: unreadable form falls back cleanly */ }
  const byName = new Map();
  const slotsByName = new Map();
  const slotsByOff = new Map();
  for (const el of els) {
    const r = adj?.get(el.offset) || el.rect;
    byName.set(el.name, { ...el, rect: r });
    if (el.kind === 4) {
      try {
        const s7 = roP6SpriteSlots7(formRec.bytes, el.offset);
        slotsByName.set(el.name, s7);
        slotsByOff.set(el.offset, s7);
      } catch { /* expected: skip non-7-slot sprite groups */ }
    }
  }
  const entry = { info: infoBytes, form: formRec.form, bytes: formRec.bytes, adj, byName, slotsByName, slotsByOff };
  formCache.set(formRec.form, entry);
  return entry;
}

function measureCutParts(cutFrame, imageSet, host) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let allReady = true;
  for (const p of cutFrame.parts) {
    const rec = host.ensureImage(imageSet, p.image);
    if (!rec || rec.st !== 'ready' || !rec.im) {
      allReady = false;
      continue;
    }
    const x0 = p.dx | 0;
    const y0 = p.dy | 0;
    const x1 = x0 + (rec.im.w | 0);
    const y1 = y0 + (rec.im.h | 0);
    if (x0 < minX) minX = x0;
    if (y0 < minY) minY = y0;
    if (x1 > maxX) maxX = x1;
    if (y1 > maxY) maxY = y1;
  }
  return { allReady, minX, minY, maxX, maxY };
}

function resolveCutFrame(host, spec) {
  if (!host || !spec || !Number.isInteger(spec.set) || spec.set < 0) return null;
  const rec = host.ensureSprite(spec.set);
  if (!rec || rec.st !== 'ready' || !rec.parsed) return null;
  const parsed = rec.parsed;
  const dataIdx = Number.isInteger(spec.data) && spec.data >= 0 ? spec.data : 0;
  const sd = parsed.spriteDatas[dataIdx];
  if (!sd || !sd.cuts || !sd.cuts.length) return null;
  prefetchDataImages(host, parsed, sd);
  const tick = Number.isInteger(spec.tick) && spec.tick >= 0 ? spec.tick : 0;
  const cutIdx = Number.isInteger(spec.cutIdx)
    ? Math.max(0, Math.min(sd.cuts.length - 1, spec.cutIdx))
    : roP6CutAtTick(sd.cuts, tick);
  const cutFrame = parsed.frames[sd.cuts[cutIdx].frame];
  if (!cutFrame || !cutFrame.parts || !cutFrame.parts.length) return null;
  return { parsed, sd, dataIdx, cutIdx, cutFrame };
}

function resolveReadyCut(host, resolved) {
  const { parsed, sd, cutIdx } = resolved;
  const bounds = measureCutParts(resolved.cutFrame, parsed.header.imageSetNo, host);
  if (bounds.allReady) return { cutIdx, bounds };
  if (cutIdx !== 0) {
    const fbFrame = parsed.frames[sd.cuts[0].frame];
    if (fbFrame?.parts?.length) {
      const fbBounds = measureCutParts(fbFrame, parsed.header.imageSetNo, host);
      if (fbBounds.allReady) return { cutIdx: 0, bounds: fbBounds };
    }
  }
  return null;
}

function computeSpriteOrigin(spec, bounds) {
  if (!spec.centered || !Number.isFinite(bounds.minX)) {
    return { ox: spec.x | 0, oy: spec.y | 0 };
  }
  const bw = bounds.maxX - bounds.minX;
  const bh = bounds.maxY - bounds.minY;
  return {
    ox: (spec.x | 0) + Math.trunc(((spec.w | 0) - bw) / 2) - bounds.minX,
    oy: (spec.y | 0) + Math.trunc(((spec.h | 0) - bh) / 2) - bounds.minY,
  };
}

/**
 * Blit one `(set, data)` sprite frame under the active design transform.
 * Returns drawn part count (`> 0` when painted, `0` while loading or missing).
 */
export function rop6BlitSpriteData(host, spec) {
  const resolved = resolveCutFrame(host, spec);
  if (!resolved) return 0;
  const ready = resolveReadyCut(host, resolved);
  if (!ready) return 0;
  const { parsed, dataIdx } = resolved;
  const { ox, oy } = computeSpriteOrigin(spec, ready.bounds);
  const plan = planRoP6Frame({
    slots: [{ set: spec.set, data: dataIdx }],
    state: 0,
    cutIdx: ready.cutIdx,
    sets: host.spriteSetsToParsed(),
    dims: (s, i) => {
      const r = host.images.get(`${host.imageSetOfSprite(s)}/${i}`);
      return r && r.st === 'ready' ? { w: r.im.w, h: r.im.h } : { w: 0, h: 0 };
    },
    x: ox,
    y: oy,
  });
  if (!plan) return 0;
  for (const p of plan.frame.parts) {
    if (p.link && parsed.links[p.link]) applyRoP6LinkFx(p.fx, parsed.links[p.link], {});
  }
  const pctx = host.paintCtx();
  const prevAlpha = host.ctx2d.globalAlpha;
  if (Number.isFinite(spec.alpha) && spec.alpha >= 0 && spec.alpha < 1) {
    pctx.globalAlpha = prevAlpha * spec.alpha;
  }
  try {
    return paintRoP6FramePlanned(pctx, plan, {
      image: (s, i) => {
        const r = host.images.get(`${host.imageSetOfSprite(s)}/${i}`);
        return r && r.st === 'ready' ? { width: r.im.w, height: r.im.h, rgba: r.im.rgba } : null;
      },
    });
  } finally {
    pctx.globalAlpha = prevAlpha;
  }
}

/** Blit one decoded image `(set, img)` centered at `(cx, cy)` or clipped to `clipW`. */
export function rop6BlitImage(host, set, img, opts = {}) {
  if (!host || !Number.isInteger(set) || set < 0 || !Number.isInteger(img) || img < 0) return 0;
  const rec = host.ensureImage(set, img);
  if (!rec || rec.st !== 'ready' || !rec.im) return 0;
  const im = rec.im;
  const pctx = host.paintCtx();
  const prevAlpha = host.ctx2d.globalAlpha;
  if (Number.isFinite(opts.alpha) && opts.alpha >= 0 && opts.alpha < 1) {
    pctx.globalAlpha = prevAlpha * opts.alpha;
  }
  try {
    if (Number.isFinite(opts.clipW)) {
      const cw = Math.max(0, Math.min(im.w, opts.clipW | 0));
      if (cw <= 0) return 0;
      host.ctx2d.save();
      host.ctx2d.beginPath();
      host.ctx2d.rect(opts.x | 0, opts.y | 0, cw, opts.h ?? im.h);
      host.ctx2d.clip();
      pctx.drawImage({ width: im.w, height: im.h, rgba: im.rgba }, opts.x | 0, opts.y | 0, im.w, im.h);
      host.ctx2d.restore();
      return cw * (opts.h ?? im.h);
    }
    const pct = Number.isFinite(opts.scalePct) ? opts.scalePct : 100;
    const dw = Math.max(1, Math.trunc((im.w * pct) / 100));
    const dh = Math.max(1, Math.trunc((im.h * pct) / 100));
    const dx = Number.isFinite(opts.cx) ? Math.trunc(opts.cx - dw / 2) : (opts.x | 0);
    const dy = Number.isFinite(opts.cy) ? Math.trunc(opts.cy - dh / 2) : (opts.y | 0);
    pctx.drawImage({ width: im.w, height: im.h, rgba: im.rgba }, dx, dy, dw, dh);
    return dw * dh;
  } finally {
    pctx.globalAlpha = prevAlpha;
  }
}

/** Resolve SET_11 item icon `{ set, img }` (`s16@+18`, `u16@+20`). */
export function rop6ItemIconRef(tables, itemIdx) {
  const s11 = tables?.sheets?.SET_11;
  if (!s11 || !Number.isInteger(itemIdx) || itemIdx < 0 || itemIdx >= s11.count) return null;
  const off = itemIdx * s11.stride;
  if (off + 22 > s11.rows.byteLength) return null;
  const dv = new DataView(s11.rows.buffer, s11.rows.byteOffset + off, s11.stride);
  const set = dv.getInt16(18, true);
  const img = dv.getUint16(20, true);
  return set >= 0 ? { set, img } : null;
}

/** Build the `drawSprite` bridge passed to `paintRoP6MainMenu`. */
export function rop6CreateMainMenuArtBridge(host, tick) {
  return {
    get: () => null,
    drawSprite: (spec) => {
      const rect = spec.rect || { x: 0, y: 0, w: 0, h: 0 };
      const drawn = rop6BlitSpriteData(host, {
        set: spec.set,
        data: spec.data ?? spec.frame ?? 0,
        x: rect.x,
        y: rect.y,
        w: rect.w,
        h: rect.h,
        centered: !!spec.centered,
        tick,
      });
      return drawn > 0 ? Math.max(1, (rect.w | 0) * (rect.h | 0)) : 0;
    },
  };
}

function episodeBgSetOf(tables, epi) {
  const s15 = tables?.sheets?.SET_15;
  if (s15 && Number.isInteger(epi) && epi >= 0 && epi < s15.count) {
    const off = epi * s15.stride;
    if (off + 12 <= s15.rows.byteLength) {
      const dv = new DataView(s15.rows.buffer, s15.rows.byteOffset + off, s15.stride);
      const v = dv.getUint32(8, true);
      if (v > 0 && v < 2000) return v;
    }
  }
  return ROP6_EPISODE_BG_SETS[epi] ?? 247;
}

function paintEpisodeListRows(host, rows, tick) {
  const { ctx2d, canvas } = host;
  const sx = canvas.width / ROP6_DESIGN_W;
  const sy = canvas.height / ROP6_DESIGN_H;
  ctx2d.save();
  ctx2d.beginPath();
  ctx2d.rect(ROP6_EP_LIST_AREA.x * sx, ROP6_EP_LIST_AREA.y * sy, ROP6_EP_LIST_AREA.w * sx, ROP6_EP_LIST_AREA.h * sy);
  ctx2d.clip();
  ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
  for (const r of rows) {
    const skin = rop6BlitSpriteData(host, { set: 257, data: 9, x: r.rect.x, y: r.rect.y, tick });
    if (!skin) {
      ctx2d.fillStyle = 'rgba(24,28,38,0.78)';
      ctx2d.fillRect(r.rect.x, r.rect.y, r.rect.w, r.rect.h);
    }
    if (r.startTwin) rop6BlitSpriteData(host, { set: 257, data: 1, x: r.startTwin.x, y: r.startTwin.y, tick });
    if (r.detailTwin) rop6BlitSpriteData(host, { set: 257, data: 3, x: r.detailTwin.x, y: r.detailTwin.y, tick });
    if (r.unlockTwin) rop6BlitSpriteData(host, { set: 257, data: 5, x: r.unlockTwin.x, y: r.unlockTwin.y, tick });
  }
  ctx2d.setTransform(1, 0, 0, 1, 0, 0);
  for (const r of rows) {
    const label = r.label || r.title || `epi ${r.epi ?? r.goalIdx ?? '?'}`;
    if (host.fontReady()) {
      host.drawText({ text: label, slot: 1, x: r.rect.x + 28, y: r.rect.y + (r.rect.h >> 1), w: 660, align: 0x11, fill: 0xfff2f4f8 });
    } else {
      host.fallbackText(label, r.rect.x + 28, r.rect.y + r.rect.h / 2, 28, '#f2f4f8', 'left');
    }
  }
  ctx2d.restore();
}

function paintEpisodeTabsAndArrows(host, { counts, sidePage, tabs, scState, tick }) {
  for (const t of ROP6_EP_TABS) {
    if (!(counts[t.page] > 0)) continue;
    const cur = t.page === sidePage;
    const r = cur ? t.actRect : t.noactRect;
    const pair = ROP6_EP_TAB_SPRITES[t.page];
    const sp = cur ? pair.act : pair.noact;
    rop6BlitSpriteData(host, { set: sp.set, data: sp.data, x: r.x, y: r.y, tick });
  }
  if (tabs.length > 1) {
    rop6BlitSpriteData(host, { set: 252, data: 0, x: ROP6_EP_ARROWS.left.rect.x, y: ROP6_EP_ARROWS.left.rect.y, tick });
    rop6BlitSpriteData(host, { set: 252, data: 4, x: ROP6_EP_ARROWS.right.rect.x, y: ROP6_EP_ARROWS.right.rect.y, tick });
  }
  if (scState && scState.max > 0) {
    rop6BlitSpriteData(host, { set: 257, data: 10, x: 1109, y: 244, tick });
    const body = { x: 1119, y: 254, w: 15, h: 484 };
    const th = Math.max(24, Math.round((body.h * scState.viewport) / (scState.viewport + scState.max)));
    const ty = body.y + Math.round(((body.h - th) * scState.value) / scState.max);
    host.ctx2d.fillStyle = '#c9d4e0';
    host.ctx2d.fillRect(body.x, ty, body.w, th);
  }
}

/** Paint Form 28 Episode screen with real device BG, chrome, overview buttons, and mission rows. */
export function rop6PaintEpisodeArt(host, { w, rows, sidePage, tabs, counts, hasContinue, scState, fadeAlpha, tick }) {
  const { ctx2d, canvas } = host;
  const sx = canvas.width / ROP6_DESIGN_W;
  const sy = canvas.height / ROP6_DESIGN_H;
  ctx2d.save();
  ctx2d.setTransform(1, 0, 0, 1, 0, 0);
  ctx2d.fillStyle = '#0c0e14';
  ctx2d.fillRect(0, 0, canvas.width, canvas.height);
  ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
  const epi = w && Number.isInteger(w.selected) ? w.selected : 0;
  rop6BlitSpriteData(host, { set: episodeBgSetOf(host.tables(), epi), data: 0, x: 0, y: 0, w: ROP6_DESIGN_W, h: ROP6_DESIGN_H, centered: true, tick });
  if (rows.length === 0) rop6BlitSpriteData(host, { set: 250, data: 0, x: 0, y: 489, tick });
  rop6BlitSpriteData(host, { set: 253, data: 0, x: 295, y: 0, tick });
  rop6BlitSpriteData(host, { set: 249, data: 0, x: 0, y: 0, tick });
  rop6BlitSpriteData(host, { set: 254, data: 0, x: 1048, y: 4, tick });
  rop6BlitSpriteData(host, { set: 254, data: 3, x: 939, y: 4, tick });
  if (rows.length === 0) {
    rop6BlitSpriteData(host, { set: 256, data: 0, x: 497, y: 301, tick });
    if (hasContinue) rop6BlitSpriteData(host, { set: 256, data: 28, x: 493, y: 407, tick });
  }
  paintEpisodeTabsAndArrows(host, { counts, sidePage, tabs, scState, tick });
  ctx2d.restore();
  if (rows.length > 0) paintEpisodeListRows(host, rows, tick);
  const row = w?.model?.rows ? w.model.rows.find((r) => r.index === w.selected) : null;
  if (row && row.title) {
    if (host.fontReady()) {
      host.drawText({ text: row.title, slot: 0, x: 642, y: 72, w: 620, align: 0x12, fill: 0xfff2f4f8 });
    } else {
      host.fallbackText(row.title, 642, 72, 34, '#f2f4f8');
    }
  }
  if (fadeAlpha < 100) {
    ctx2d.fillStyle = `rgba(0,0,0,${(100 - Math.max(0, fadeAlpha)) / 100})`;
    ctx2d.fillRect(0, 0, canvas.width, canvas.height);
  }
}

function passFaceSetOf(tables, charIdx) {
  const s13 = tables?.sheets?.SET_13;
  if (!s13 || !Number.isInteger(charIdx) || charIdx < 0 || charIdx >= s13.count || s13.stride < 10) return -1;
  const off = charIdx * s13.stride;
  const dv = new DataView(s13.rows.buffer, s13.rows.byteOffset + off, s13.stride);
  const set = dv.getUint16(8, true);
  return set < 0xffff ? set : -1;
}

function drawHudTextOp(host, text, op) {
  const cx = op.x + (op.w >> 1);
  const cy = op.y + (op.h >> 1);
  if (host.fontReady()) {
    host.drawText({ text, slot: 1, x: cx, y: cy, w: op.w, align: 0x12, fill: 0xffffffff });
  } else {
    host.fallbackText(text, op.x + op.w / 2, op.y + op.h / 2, 24, '#ffffff');
  }
}

/** Paint Form 1 Field HUD sprites (`2, 5, 6, 13, 15`), item icon (`SET_11`),
 *  pass character face (`SET_13` @+8), and clamped count digits (`num`). */
export function rop6PaintHudArt(host, { st, tick }) {
  const ops = hudPaintOps(st);
  const { ctx2d, canvas } = host;
  const sx = canvas.width / ROP6_DESIGN_W;
  const sy = canvas.height / ROP6_DESIGN_H;
  let total = 0;
  let drawn = 0;
  ctx2d.save();
  ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
  for (const op of ops) {
    if (op.t === 'frame') {
      total += 1;
      if (rop6BlitSpriteData(host, { set: op.set, data: op.data, x: op.x, y: op.y, tick }) > 0) drawn += 1;
    } else if (op.t === 'icon') {
      const ref = rop6ItemIconRef(host.tables(), op.item);
      if (ref) {
        rop6BlitImage(host, ref.set, ref.img, {
          cx: op.cx,
          cy: op.cy,
          scalePct: op.size,
          alpha: Number.isFinite(op.alpha) ? op.alpha / 100 : 1,
        });
      }
    } else if (op.t === 'passface') {
      total += 1;
      const faceSet = passFaceSetOf(host.tables(), op.char);
      if (faceSet >= 0 && rop6BlitSpriteData(host, { set: faceSet, data: st?.mot ?? 0, x: op.x, y: op.y, tick }) > 0) drawn += 1;
    }
  }
  ctx2d.restore();
  for (const op of ops) {
    if (op.t === 'passname' && op.text) drawHudTextOp(host, op.text, op);
    else if (op.t === 'num' && Number.isFinite(op.value)) {
      drawHudTextOp(host, String(Math.min(9, Math.max(0, Math.trunc(op.value)))), op);
    }
  }
  return { drawn, total };
}

function paintTimerDigitField(host, op, f) {
  const scale = Number.isFinite(op.scale) ? op.scale : 100;
  const gap = Number.isFinite(op.spacing) ? op.spacing : 0;
  const align = Number.isInteger(op.align) ? op.align : 0x11;
  const ready = [];
  for (const gKey of f.glyphs) {
    const [gs, gi] = String(gKey).split('/').map(Number);
    const rec = host.ensureImage(gs, gi);
    if (!rec || rec.st !== 'ready' || !rec.im) continue;
    ready.push({
      gs,
      gi,
      w: Math.max(1, Math.trunc((rec.im.w * scale) / 100)),
      h: Math.max(1, Math.trunc((rec.im.h * scale) / 100)),
    });
  }
  if (!ready.length) return 0;
  const totalW = ready.reduce((sum, g) => sum + g.w, 0) + (ready.length > 1 ? gap * (ready.length - 1) : 0);
  const lineH = ready.reduce((hi, g) => Math.max(hi, g.h), 0);
  let curX = f.box.x;
  if ((align & 0x02) !== 0) curX = f.box.x + Math.trunc((f.box.w - totalW) / 2);
  else if ((align & 0x04) !== 0) curX = f.box.x + f.box.w - totalW;
  let y0 = f.box.y;
  if ((align & 0x10) !== 0) y0 = f.box.y + Math.trunc((f.box.h - lineH) / 2);
  else if ((align & 0x20) !== 0) y0 = f.box.y + f.box.h - lineH;
  let imgDrawn = 0;
  for (const g of ready) {
    imgDrawn += rop6BlitImage(host, g.gs, g.gi, { x: Math.round(curX), y: y0, scalePct: scale });
    curX += g.w + gap;
  }
  return imgDrawn;
}

/** Paint EventTimer countdown sprites (set 8 / 258 + gauge 327/1 + digit images). */
export function rop6PaintTimerArt(host, { slots, tick }) {
  const ops = hudTimerOps(slots);
  if (!ops.length) return 0;
  const { ctx2d, canvas } = host;
  const sx = canvas.width / ROP6_DESIGN_W;
  const sy = canvas.height / ROP6_DESIGN_H;
  ctx2d.save();
  ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
  for (const op of ops) {
    if (op.t === 'frame') {
      rop6BlitSpriteData(host, { set: op.set, data: op.data, x: op.x, y: op.y, tick });
    } else if (op.t === 'timer-gauge' && op.clipW > 0) {
      const px = rop6BlitImage(host, op.set, op.image, { x: op.x, y: op.y, clipW: op.clipW, h: op.h });
      if (!px) {
        ctx2d.fillStyle = '#ffd479';
        ctx2d.fillRect(op.x, op.y, op.clipW, op.h);
      }
    } else if (op.t === 'timer-digits') {
      for (const f of op.fields) {
        if (!paintTimerDigitField(host, op, f)) {
          ctx2d.fillStyle = '#ffd479';
          ctx2d.font = '38px sans-serif';
          ctx2d.textAlign = 'center';
          ctx2d.textBaseline = 'middle';
          ctx2d.fillText(f.text, f.box.x + f.box.w / 2, f.box.y + f.box.h / 2);
        }
      }
    }
  }
  ctx2d.restore();
  return ops.length;
}

/** Paint Form 2 `_sgTalkBack` and `_sgNameTag` BEFORE dialogue text. */
export function rop6PaintTalkBackdrop(host, { hasText, hasNameTag, tick }) {
  if (!hasText && !hasNameTag) return 0;
  const f2 = rop6CachedFormArt(host.fetchForm(1), host.infoBytes());
  const { ctx2d, canvas } = host;
  const sx = canvas.width / ROP6_DESIGN_W;
  const sy = canvas.height / ROP6_DESIGN_H;
  let drawn = 0;
  ctx2d.save();
  ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
  if (hasText) {
    const tb = f2?.byName.get('_sgTalkBack')?.rect || { x: -49, y: 518 };
    drawn += rop6BlitSpriteData(host, { set: 4, data: 0, x: tb.x, y: tb.y, tick });
  }
  if (hasNameTag) {
    const nt = f2?.byName.get('_sgNameTag')?.rect || { x: -2, y: 511 };
    drawn += rop6BlitSpriteData(host, { set: 4, data: 10, x: nt.x, y: nt.y, tick });
  }
  ctx2d.restore();
  return drawn;
}

/** Paint Form 2 Skip / Auto / Backlog buttons (`18:0`, `19:0/4`, `20:0`). */
export function rop6PaintTalkControls(host, { mount, autoOn, tick }) {
  const f2 = rop6CachedFormArt(host.fetchForm(1), host.infoBytes());
  const { ctx2d, canvas } = host;
  const sx = canvas.width / ROP6_DESIGN_W;
  const sy = canvas.height / ROP6_DESIGN_H;
  const specs = [
    { cell: ROP6_TALK_CELLS.skip, set: 18, data: 0, fallback: { x: 1190, y: 729 } },
    { cell: ROP6_TALK_CELLS.auto, set: 19, data: autoOn ? 4 : 0, fallback: { x: 44, y: 715 } },
    { cell: ROP6_TALK_CELLS.backlog, set: 20, data: 0, fallback: { x: 301, y: 715 } },
  ];
  let drawn = 0;
  ctx2d.save();
  ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
  for (const sp of specs) {
    const c = (mount ? roP6TalkextrasCell(mount, sp.cell) : null) || f2?.byName.get(sp.cell);
    const r = c?.rect || sp.fallback;
    drawn += rop6BlitSpriteData(host, { set: sp.set, data: sp.data, x: r.x, y: r.y, tick });
  }
  ctx2d.restore();
  return drawn;
}

/** Paint Form 14 Inventory sprites (`35..46`), item icons (`SET_11`), and texts. */
export function rop6PaintInvenArt(host, { st, detail, tick }) {
  const ops = invenPaintOps({ ...st, detail: st.detail || detail });
  const { ctx2d, canvas } = host;
  const sx = canvas.width / ROP6_DESIGN_W;
  const sy = canvas.height / ROP6_DESIGN_H;
  ctx2d.save();
  ctx2d.setTransform(1, 0, 0, 1, 0, 0);
  ctx2d.fillStyle = 'rgba(10,12,16,0.72)';
  ctx2d.fillRect(0, 0, canvas.width, canvas.height);
  ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
  for (const op of ops) {
    if (op.t === 'frame') {
      rop6BlitSpriteData(host, { set: op.set, data: op.data, x: op.x, y: op.y, tick });
    } else if (op.t === 'icon') {
      rop6BlitImage(host, op.set, op.img, { cx: op.cx, cy: op.cy, scalePct: op.size });
    }
  }
  ctx2d.restore();
  const drawnTexts = [];
  for (const op of ops) {
    if (op.t !== 'text' || !op.str) continue;
    const rr = host.drawText({ text: op.str, slot: 1, x: op.cx, y: op.cy, w: op.w, align: 0x12, fill: op.color });
    if (rr) drawnTexts.push({ p: op.panel, g: rr.glyphs, box: rr.box, s: rr.text.slice(0, 24) });
  }
  return drawnTexts;
}

/** Paint Form 3 CommonPop sprites (`12` / `390`) + dim + text/num runs. */
export function rop6PaintCommonPopArt(host, { pop, ops, tick }) {
  const f3 = rop6CachedFormArt(host.fetchForm(2), host.infoBytes());
  const { ctx2d, canvas } = host;
  const sx = canvas.width / ROP6_DESIGN_W;
  const sy = canvas.height / ROP6_DESIGN_H;
  const alphaFrac = Math.max(0, Math.min(1, (pop.fade ?? 100) / 100));
  const out = [];
  ctx2d.save();
  ctx2d.setTransform(1, 0, 0, 1, 0, 0);
  for (const o of ops) {
    if (o.t === 'dim') {
      ctx2d.fillStyle = `rgba(0,0,0,${Math.round((o.alpha / 255) * 1000) / 1000})`;
      ctx2d.fillRect(o.x * sx, o.y * sy, o.w * sx, o.h * sy);
    }
  }
  ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
  for (const o of ops) {
    if (o.t !== 'marker') continue;
    const cellName = String(o.label || '').split(' ')[0];
    const slots = f3?.slotsByName.get(cellName);
    const st = slots ? host.blitSteady(slots, 1, { x: o.x, y: o.y }, tick) : 'loading';
    if (st !== 'ready' && cellName === '_sgPopBack') {
      ctx2d.fillStyle = `rgba(34,38,48,${0.92 * alphaFrac})`;
      ctx2d.fillRect(o.x, o.y, Math.max(1, o.w), Math.max(1, o.h));
    }
  }
  ctx2d.restore();
  if (pop.phase !== 'closing') {
    for (const o of ops) {
      if ((o.t === 'text' || o.t === 'num') && o.str) {
        const rect = { x: o.cx - (o.w >> 1), y: o.cy - (o.h >> 1), w: o.w, h: o.h };
        const rr = host.drawText({
          text: o.str, slot: o.slot === 0 ? 0 : 1, x: o.cx, y: o.cy, w: o.w,
          align: 0x12, fill: o.color ?? 0xffffffff, alpha: o.alpha,
        });
        if (rr) out.push({ p: o.panel, g: rr.glyphs, box: rr.box, rect, s: rr.text.slice(0, 40) });
      }
    }
  }
  return out;
}

/** Paint Form 15 ItemPop or Form 6 Banner sprites, icons, and texts. */
export function rop6PaintTalkExtraOverlay(host, { formIdx, ops, tick, extraSprites = [] }) {
  const fm = rop6CachedFormArt(host.fetchForm(formIdx), host.infoBytes());
  const { ctx2d, canvas } = host;
  const sx = canvas.width / ROP6_DESIGN_W;
  const sy = canvas.height / ROP6_DESIGN_H;
  ctx2d.save();
  ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
  for (const sp of extraSprites) {
    const slots = fm?.slotsByName.get(sp.name);
    const rect = fm?.byName.get(sp.name)?.rect;
    if (slots && rect) host.blitSteady(slots, 1, rect, tick);
  }
  for (const o of ops) {
    if (o.t === 'marker') {
      const cellName = String(o.label || '').split(' ')[0];
      const slots = fm?.slotsByName.get(cellName);
      const st = slots ? host.blitSteady(slots, 1, { x: o.x, y: o.y }, tick) : 'loading';
      if (st !== 'ready') {
        ctx2d.fillStyle = 'rgba(34,38,48,0.88)';
        ctx2d.fillRect(o.x, o.y, Math.max(1, o.w), Math.max(1, o.h));
      }
    } else if (o.t === 'img' && o.box) {
      rop6BlitImage(host, o.set, o.img, {
        cx: o.box.x + (o.box.w >> 1),
        cy: o.box.y + (o.box.h >> 1),
        scalePct: o.box.size ?? 100,
        alpha: (o.alpha ?? 100) / 100,
      });
    }
  }
  ctx2d.restore();
  const out = [];
  for (const o of ops) {
    if (o.t !== 'text' || !o.str) continue;
    const rr = host.drawText({
      text: o.str, slot: o.slot === 1 ? 1 : 0, x: o.x, y: o.y, w: o.maxW,
      align: o.align, fill: o.color, alpha: o.alpha,
    });
    if (rr) out.push({ g: rr.glyphs, box: rr.box, s: rr.text.slice(0, 40), slot: o.slot });
  }
  return out;
}

function drawQteArc(ctx2d, spec) {
  const frac = spec.frac === undefined ? 1 : spec.frac;
  ctx2d.strokeStyle = spec.col;
  ctx2d.lineWidth = Math.max(1, spec.lw);
  ctx2d.beginPath();
  ctx2d.arc(spec.x, spec.y, Math.max(1, spec.r), -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, frac)));
  ctx2d.stroke();
}

/** Paint Tab / TabRush QTE rings using real set-29 sprites (fallback arc while loading). */
export function rop6PaintTabQteArt(host, plan, tick) {
  const { ctx2d, canvas } = host;
  ctx2d.save();
  ctx2d.setTransform(canvas.width / ROP6_DESIGN_W, 0, 0, canvas.height / ROP6_DESIGN_H, 0, 0);
  for (const o of plan) {
    if (!o || o.op !== 'sprite' || o.set !== 29) continue;
    const data = ROP6_QTE_STATE_IDX[o.state] ?? 1;
    const drew = rop6BlitSpriteData(host, { set: 29, data, x: o.x, y: o.y, w: 0, h: 0, centered: true, tick });
    if (!drew) {
      const col = ROP6_QTE_STATE_COLORS[o.state] || 'rgba(255,255,255,0.45)';
      drawQteArc(ctx2d, { x: o.x, y: o.y, r: o.radius, col, lw: 4 });
    }
    if (o.state === 'current' && Number.isFinite(o.left) && o.budget > 0) {
      drawQteArc(ctx2d, { x: o.x, y: o.y, r: Math.max(2, o.radius * (o.left / o.budget)), col: '#ffd479', lw: 2 });
    }
  }
  ctx2d.restore();
}

function paintActionQteSprite(host, o, tick) {
  const { ctx2d } = host;
  // Release @T 0x1f7728: set 27, data 0..3; Rush @T 0x1f7764: set 28, data 4..7.
  const isRel = o.kind === 'release';
  const data = (isRel ? 0 : 4) + (ROP6_QTE_STATE_IDX[o.state] ?? 1);
  const drew = rop6BlitSpriteData(host, { set: isRel ? 27 : 28, data, x: o.x, y: o.y, w: 0, h: 0, centered: true, tick });
  if (!drew) {
    const col = ROP6_QTE_STATE_COLORS[o.state] || 'rgba(255,255,255,0.45)';
    drawQteArc(ctx2d, { x: o.x, y: o.y, r: o.radius, col, lw: 4 });
  }
  drawQteArc(ctx2d, { x: o.x, y: o.y, r: o.radius - 14, col: '#7fd4a8', lw: 8, frac: (o.bar || 0) / 100 });
  if (Number.isFinite(o.left) && o.budget > 0) {
    drawQteArc(ctx2d, { x: o.x, y: o.y, r: o.radius + 14, col: '#e5e7eb', lw: 4, frac: o.left / o.budget });
  }
}

function paintSlideQteNode(host, o, tick) {
  const { ctx2d } = host;
  const data = ROP6_SLIDE_ROLE_DATA[o.role] ?? 1;
  const drew = rop6BlitSpriteData(host, { set: 224, data, x: o.x, y: o.y, w: 0, h: 0, centered: true, tick });
  if (!drew) {
    const col = ROP6_SLIDE_ROLE_COLORS[o.role] || 'rgba(255,255,255,0.25)';
    drawQteArc(ctx2d, { x: o.x, y: o.y, r: o.radius, col, lw: o.role === 'idle' ? 2 : 5 });
  }
  if (o.order >= 0) {
    ctx2d.fillStyle = o.role === 'next' ? '#ffd479' : '#ffffff';
    ctx2d.font = 'bold 34px sans-serif';
    ctx2d.textAlign = 'center';
    ctx2d.textBaseline = 'middle';
    ctx2d.fillText(String(o.order + 1), o.x, o.y);
  }
}

function paintSlideQteOp(host, o, tick) {
  const { ctx2d } = host;
  if (o.op === 'slideLine') {
    ctx2d.strokeStyle = o.live ? '#ffd479' : 'rgba(255,255,255,0.75)';
    ctx2d.lineWidth = 6;
    ctx2d.beginPath();
    ctx2d.moveTo(o.x0, o.y0);
    ctx2d.lineTo(o.x1, o.y1);
    ctx2d.stroke();
    return;
  }
  if (o.op === 'slideNode') { paintSlideQteNode(host, o, tick); return; }
  if (o.op === 'slideGuide') {
    if (!rop6BlitSpriteData(host, { set: 224, data: 24, x: o.x, y: o.y, w: 0, h: 0, centered: true, tick })) {
      ctx2d.fillStyle = '#ffd479';
      ctx2d.beginPath();
      ctx2d.arc(o.x, o.y, 18, 0, Math.PI * 2);
      ctx2d.fill();
    }
    return;
  }
  if (o.op === 'slideTimer' && o.state === 1) {
    if (!rop6BlitSpriteData(host, { set: 224, data: 6, cutIdx: o.cut, x: o.x, y: o.y, w: 0, h: 0, centered: true, tick })) {
      drawQteArc(ctx2d, { x: o.x, y: o.y, r: 140, col: '#e5e7eb', lw: 6, frac: (o.cuts - 1 - o.cut) / Math.max(1, o.cuts - 1) });
    }
  }
}

/** Paint Rush / Release / Slide QTE sprites (`27`, `28`, `224`) + feedback arcs. */
export function rop6PaintActionQteArt(host, plan, tick) {
  const { ctx2d, canvas } = host;
  ctx2d.save();
  ctx2d.setTransform(canvas.width / ROP6_DESIGN_W, 0, 0, canvas.height / ROP6_DESIGN_H, 0, 0);
  for (const o of plan) {
    if (!o) continue;
    if (o.op === 'sprite' && (o.kind === 'rush' || o.kind === 'release') && Number.isFinite(o.radius)) {
      paintActionQteSprite(host, o, tick);
    } else {
      paintSlideQteOp(host, o, tick);
    }
  }
  ctx2d.restore();
}

function drawOptionFormSprites(host, f22, tab, ops, tick) {
  let artReady = false;
  const blitOff = (off, rectOverride) => {
    const slots = f22.slotsByOff.get(off);
    const r = rectOverride || f22.adj?.get(off);
    if (slots && r && host.blitSteady(slots, 1, r, tick) === 'ready') artReady = true;
  };
  const spriteOps = Array.isArray(ops) ? ops.filter((o) => o && o.t === 'sprite') : [];
  if (spriteOps.length > 0) {
    for (const sp of spriteOps) blitOff(sp.blob, sp.rect);
    return artReady;
  }
  blitOff(140);
  blitOff(224);
  for (let i = 0; i < 4; i += 1) {
    const tOff = ROP6_OPT_TAB_OFFSETS[i];
    blitOff(i === tab ? tOff.act : tOff.noAct, ROP6_OPTION_TABS[i].rect);
    if (i === tab) {
      blitOff(tOff.selEff);
      blitOff(tOff.selFrame);
    }
  }
  for (const off of ROP6_OPT_TAB_SPRITES[tab] || ROP6_OPT_TAB_SPRITES[3]) blitOff(off);
  blitOff(6988);
  return artReady;
}

/** Paint Form 22 standalone Options screen chrome, arrows, SelEffect, bottom bar & texts. */
export function rop6PaintStandaloneOptionsArt(host, { tab, ops, tick }) {
  const f22 = rop6CachedFormArt(host.fetchForm(21), host.infoBytes());
  const { ctx2d, canvas } = host;
  const sx = canvas.width / ROP6_DESIGN_W;
  const sy = canvas.height / ROP6_DESIGN_H;
  let artReady = false;
  ctx2d.save();
  ctx2d.setTransform(1, 0, 0, 1, 0, 0);
  ctx2d.fillStyle = '#14161c';
  ctx2d.fillRect(0, 0, canvas.width, canvas.height);
  if (f22) {
    ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
    artReady = drawOptionFormSprites(host, f22, tab, ops, tick);
  }
  ctx2d.restore();
  for (const op of ops) {
    if (op.t === 'text' && host.fontReady() && Number.isInteger(op.slot)) {
      host.drawText({ text: op.str, slot: op.slot, x: op.cx, y: op.cy, w: 0, align: op.align === 'right' ? 0x14 : 0x12, fill: op.color });
    } else if (op.t === 'text') {
      host.fallbackText(op.str, op.cx, op.cy, op.size, op.color, op.align);
    } else if (op.t === 'marker' && !artReady) {
      host.fallbackRect(op, host.cssOf(op.color), false);
    }
  }
}

/** Paint Form 37 Recommend / Coupon dialog using real sprites (`548`, `549`). */
export function rop6PaintCouponArt(host, { screen, tick }) {
  const { ctx2d, canvas } = host;
  const tw = screen.mount.twins;
  const sx = canvas.width / ROP6_DESIGN_W;
  const sy = canvas.height / ROP6_DESIGN_H;
  ctx2d.save();
  ctx2d.setTransform(1, 0, 0, 1, 0, 0);
  ctx2d.fillStyle = 'rgba(0,0,0,0.45)';
  ctx2d.fillRect(0, 0, canvas.width, canvas.height);
  ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
  let skinDrawn = 0;
  for (const sp of ROP6_COUPON_SPRITES) {
    skinDrawn += rop6BlitSpriteData(host, { set: sp.set, data: sp.data, x: sp.x, y: sp.y, tick });
  }
  const hasText = String(screen.mount.field.text || '').trim().length > 0;
  rop6BlitSpriteData(host, { set: 549, data: hasText ? 13 : 10, x: 984, y: 182, tick });
  if (!skinDrawn) {
    ctx2d.fillStyle = '#1c2030';
    ctx2d.fillRect(127, 79, 1019, 590);
    ctx2d.strokeStyle = '#3a4356';
    ctx2d.lineWidth = 2;
    ctx2d.strokeRect(127, 79, 1019, 590);
  }
  ctx2d.restore();
  const text = String(screen.mount.field.text || '').slice(0, 40);
  if (text) {
    if (host.fontReady()) {
      host.drawText({ text, slot: 1, x: tw.field.x + 8, y: tw.field.y + (tw.field.h >> 1), w: tw.field.w, align: 0x11, fill: 0xfff2f4f8 });
    } else {
      host.fallbackText(text, tw.field.x + 8, tw.field.y + 28, 28, '#f2f4f8', 'left');
    }
  }
}

const ROP6_THEATER_PANEL_SPRITE_ALIAS = Object.freeze({
  m_pnlTopBar_Touch_CancelBtn: 'm_sgTopBar_CancelBtn',
  m_pnlTopBar_Touch_EditBtn: 'm_sgTopBar_EditBtn',
  m_pnlTopBar_Touch_EditConfirmBtn: 'm_sgTopBar_EditConfirmBtn',
  m_pnlTopBar_Touch_HelpBtn: 'm_sgTopBar_HelpBtn',
  m_pnlBottomBar_Touch_StartBtn: 'm_sgBottomBar_StoryBtn',
  m_pnlBottomBar_Touch_SceneBtn: 'm_sgBottomBar_SceneBtn',
  m_pnlBottomBar_Touch_StorageBtn: 'm_sgBottomBar_StorageBtn',
  m_pnlBottomBar_Touch_BoardBtn: 'm_sgBottomBar_BoardBtn',
  m_pnlBottomBar_Touch_OtherBtn: 'm_sgBottomBar_OtherBtn',
  m_pnlBottomBar_Touch_HelpBtn: 'm_sgBottomBar_HelpBtn',
  m_pnlBottomBar_Touch_ConfirmBtn: 'm_sgBottomBar_ConfirmBtn',
  m_pnlTouch_CloseBtn: 'm_sgCloseBtn',
  m_pnlTouch_CancelBtn: 'm_sgCancelBtn',
  m_pnlTouch_SlotBuyBtn: 'm_sgSlotBuyBtn',
  m_pnlTouch_TestPlayBtn: 'm_sgTestPlayBtn',
  m_pnlTouch_PointShopBtn: 'm_sgPointShopBtn',
  m_pnlTouch_PostBoxBtn: 'm_sgPostBoxBtn',
  m_pnlTouch_OptionBtn: 'm_sgOptionBtn',
  m_pnlTouch_MainMenuBtn: 'm_sgMainMenuBtn',
  m_pnlTouch_ScrollBtn_Top: 'm_sgScrollBtn_Top',
  m_pnlTouch_ScrollBtn_Up: 'm_sgScrollBtn_Up',
  m_pnlTouch_ScrollBtn_Down: 'm_sgScrollBtn_Down',
  m_pnlTouch_ScrollBtn_Bottom: 'm_sgScrollBtn_Bottom',
  m_pnlTouch_TabAllView: 'm_sgTabAllView_NoAct',
  m_pnlTouch_TabMyStory: 'm_sgTabMyStory_NoAct',
  m_pnlTouch_TabTopDown: 'm_sgTabTopDown_NoAct',
  m_pnlTouch_TabEvent: 'm_sgTabEvent_NoAct',
  m_pnlTouch_TabSearch: 'm_sgTabSearch_NoAct',
});

function resolveTheaterPanelSlots(fm, popFm, name) {
  if (!name) return null;
  const alias = ROP6_THEATER_PANEL_SPRITE_ALIAS[name] || name.replace(/_Touch_/, '_');
  const findIn = (art) => art?.slotsByName.get(name)
    || art?.slotsByName.get(alias)
    || art?.slotsByName.get(name.replace(/^m_pnl/, 'm_sg'))
    || null;
  return findIn(fm) || findIn(popFm);
}

function blitTheaterFormSprite(host, art, name, rectOverride, tick) {
  if (!art) return false;
  const slots = art.slotsByName.get(name);
  const r = rectOverride || art.byName.get(name)?.rect;
  if (!slots || !r) return false;
  return host.blitSteady(slots, 1, r, tick) === 'ready';
}

function paintTheaterChrome(host, fm, tick) {
  if (!fm) {
    rop6BlitSpriteData(host, { set: 808, data: 0, x: -2, y: -2, tick });
    rop6BlitSpriteData(host, { set: 812, data: 0, x: -4, y: 0, tick });
    rop6BlitSpriteData(host, { set: 812, data: 3, x: -2, y: 0, tick });
    rop6BlitSpriteData(host, { set: 813, data: 0, x: -4, y: 675, tick });
    return;
  }
  const chromeNames = [
    'm_sgBGSkin', 'm_sprTopBannerFrame', 'm_sgListColumeBar',
    'm_sgTopBar_Skin', 'm_sgTopBar_CancelBtn', 'm_sgTopBar_HelpBtn',
    'm_sgBottomBar_Skin', 'm_sgBottomBar_StoryBtn', 'm_sgBottomBar_SceneBtn',
    'm_sgBottomBar_StorageBtn', 'm_sgBottomBar_BoardBtn', 'm_sgBottomBar_OtherBtn',
    'm_sgBottomBar_HelpBtn', 'm_sgBottomBar_SelMark', 'm_sgBottomBar_ConfirmBtn',
    'm_sgPointAreaBG',
  ];
  for (const name of chromeNames) blitTheaterFormSprite(host, fm, name, null, tick);
}

function drawTheaterText(host, text, x, y, w, opts = {}) {
  if (!text) return;
  const slot = Number.isInteger(opts.slot) ? opts.slot : 1;
  const size = opts.size ?? 24;
  const fillNum = opts.fillNum ?? 0xffe8e8f0;
  const fillCss = opts.fillCss ?? '#e8e8f0';
  const align = opts.align ?? 'left';
  if (host.fontReady()) {
    const devAlign = align === 'center' ? 0x12 : align === 'right' ? 0x14 : 0x11;
    host.drawText({ text, slot, x, y, w, align: devAlign, fill: fillNum });
  } else {
    host.fallbackText(text, x, y, size, fillCss, align);
  }
}

function paintTheaterOpSprite(host, fm, popFm, o, screen, tick) {
  if (o.op === 'row' && o.rect) {
    const rowSet = screen === 44 ? 816 : 815;
    if (o.selected && blitTheaterFormSprite(host, fm, 'm_sprStoryItem_SelectSkin', o.rect, tick)) return true;
    if (o.selected && blitTheaterFormSprite(host, fm, 'm_sprSceneItem_SelectSkin', o.rect, tick)) return true;
    return rop6BlitSpriteData(host, { set: rowSet, data: 0, x: o.rect.x, y: o.rect.y, tick }) > 0;
  }
  if (o.op === 'storyName') {
    const drew = blitTheaterFormSprite(host, fm, 'm_sgStoryNameItem_Skin', o.rect, tick);
    blitTheaterFormSprite(host, fm, 'm_sgStoryNameItem_EditBtn', null, tick);
    return drew;
  }
  if (o.op === 'slotBuy') {
    blitTheaterFormSprite(host, fm, 'm_sgSlotBuyBtn', null, tick);
    blitTheaterFormSprite(host, fm, 'm_sprCashIcon', null, tick);
    return blitTheaterFormSprite(host, fm, 'm_sprSlotBuyMark', null, tick);
  }
  if (o.op === 'testPlay') return blitTheaterFormSprite(host, fm, 'm_sgTestPlayBtn', null, tick);
  if (o.op === 'scrollbar') {
    blitTheaterFormSprite(host, fm, 'm_sprScrollbar_Top', null, tick);
    blitTheaterFormSprite(host, fm, 'm_sprScrollbar_Bottom', null, tick);
    blitTheaterFormSprite(host, fm, 'm_sgScrollBtn_Top', null, tick);
    blitTheaterFormSprite(host, fm, 'm_sgScrollBtn_Up', null, tick);
    blitTheaterFormSprite(host, fm, 'm_sgScrollBtn_Down', null, tick);
    return blitTheaterFormSprite(host, fm, 'm_sgScrollBtn_Bottom', null, tick);
  }
  if (o.op === 'panel' && o.rect) {
    const slots = resolveTheaterPanelSlots(fm, popFm, o.name);
    if (slots && host.blitSteady(slots, 1, o.rect, tick) === 'ready') return true;
    return false;
  }
  if (o.op === 'popup' && popFm) {
    for (const [name, slots] of popFm.slotsByName.entries()) {
      const r = popFm.byName.get(name)?.rect;
      if (r && (name.startsWith('m_sgSkin') || name.includes('BG') || name.includes('Close'))) {
        host.blitSteady(slots, 1, r, tick);
      }
    }
    return true;
  }
  return false;
}

function fetchTheaterFormArt(host, id) {
  if (!Number.isInteger(id) || id < 1) return null;
  return rop6CachedFormArt(host.fetchForm(id - 1), host.infoBytes());
}

function paintTheaterOpsLoop(host, fm, popFm, ops, screen, tick) {
  const { ctx2d } = host;
  let ink = 0;
  for (const o of ops) {
    if (!o) continue;
    if (paintTheaterOpSprite(host, fm, popFm, o, screen, tick)) ink += 1;
    else if (o.op === 'row' && o.rect) {
      ctx2d.fillStyle = o.selected ? '#3a5a8c' : '#232330';
      ctx2d.fillRect(o.rect.x, o.rect.y, o.rect.w, o.rect.h);
      ink += 1;
    } else if (o.op === 'panel' && o.rect) {
      ctx2d.strokeStyle = '#4a4a55';
      ctx2d.lineWidth = 2;
      ctx2d.strokeRect(o.rect.x, o.rect.y, o.rect.w, o.rect.h);
      ink += 1;
    }
  }
  return ink;
}

function drawTheaterOpsTextLoop(host, ops) {
  let ink = 0;
  for (const o of ops) {
    if (!o) continue;
    if (o.op === 'row' && o.rect) {
      drawTheaterText(host, `${o.index} ${o.title}`, o.rect.x + 16, o.rect.y + (o.rect.h >> 1), Math.max(0, o.rect.w - 32));
      ink += 1;
    } else if (o.op === 'slot' && o.rect && o.text) {
      drawTheaterText(host, o.text, o.rect.x, o.rect.y + (o.rect.h >> 1), o.rect.w);
      ink += 1;
    } else if (o.op === 'selcount' && o.rect && o.text) {
      drawTheaterText(host, o.text, o.rect.x + o.rect.w, o.rect.y + (o.rect.h >> 1), o.rect.w, { align: 'right' });
      ink += 1;
    } else if (o.op === 'draft') {
      drawTheaterText(host, `ci ${o.ci}: ${o.params.join(',')}`.slice(0, 60), 60, 700, 600);
      ink += 1;
    }
  }
  return ink;
}

/** Paint Theater screens (Forms 43..56) with real form sprites & `host.drawText`. */
export function rop6PaintTheaterArt(host, { state, ops, tick }) {
  const fm = fetchTheaterFormArt(host, state?.screen);
  const popFm = fetchTheaterFormArt(host, state?.popup?.form);
  const { ctx2d, canvas } = host;
  const sx = canvas.width / ROP6_DESIGN_W;
  const sy = canvas.height / ROP6_DESIGN_H;
  ctx2d.save();
  ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
  ctx2d.fillStyle = '#101018';
  ctx2d.fillRect(0, 0, ROP6_DESIGN_W, ROP6_DESIGN_H);
  paintTheaterChrome(host, fm, tick);
  const spriteInk = paintTheaterOpsLoop(host, fm, popFm, ops, state?.screen, tick);
  ctx2d.restore();
  const textInk = drawTheaterOpsTextLoop(host, ops);
  drawTheaterText(host, `theater ${state?.screen ?? 0}${state?.popup ? ` +${state.popup.form}` : ''}`, 96, 36, 400, { fillNum: 0xff9a9ab0, fillCss: '#9a9ab0', size: 20 });
  return 1 + spriteInk + textInk;
}
