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
import { roP6CutAtTick } from './spritestate.js';
import { rop6AdjustFormTree } from '../ui/summary.js';
import { rop6UiFormElements } from '../ui/binder.js';
import { createRop6TreePainter } from './tree-painter.js';
import { roP6TalkextrasCell, ROP6_TALK_CELLS } from '../ui/talk-extras.js';
import { hudPaintOps, hudTimerOps, rop6PassFaceRef } from './hud-paint.js';
import { invenPaintOps } from './inventory-painter.js';
import { ROP6_OPT_TAB_OFFSETS, ROP6_OPT_TAB_SPRITES } from './options-paint.js';
import { ROP6_EP_ARROWS, ROP6_EP_LIST_AREA, ROP6_EP_TABS, rop6EpHeaderText, rop6EpisodeOverviewAchievementLine, rop6EpisodeTextBackingOps } from '../ui/screens.js';
import { ROP6_OPTION_TABS } from '../ui/options.js';
import { roP6TheaterBarTwinLive } from '../ui/theater.js';
import { rop6TheaterTitle } from './theater-paint.js';
import { rop6TalkSkipLabelOps } from './talk-extras-painter.js';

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

/** Form 37 Recommend/Coupon SpriteGroups (1_36.bin): cold/mock fallback
 *  `(set, data)` + anchored origin per cell; the live anchored slots/rects
 *  from `rop6CachedFormArt(host.fetchForm(36), …)` win whenever present. */
const ROP6_COUPON_SPRITES = Object.freeze([
  { name: 'm_sgFormSkin', set: 548, data: 0, x: 126, y: 78 },
  { name: 'm_sgCloseBtn', set: 548, data: 3, x: 150, y: 100 },
  { name: 'm_sgHelpBtn', set: 548, data: 7, x: 1072, y: 103 },
  { name: 'm_sgCashPointBG', set: 548, data: 18, x: 739, y: 104 },
  { name: 'm_sgDiscountCouponBG', set: 548, data: 21, x: 912, y: 104 },
  { name: 'm_sgRecommendedID_BG', set: 549, data: 0, x: 482, y: 179 },
  { name: 'm_sgRecommendedID_InputBtn', set: 549, data: 3, x: 860, y: 182 },
  { name: 'm_sgSendToServer_NoAct', set: 549, data: 10, x: 984, y: 182 },
  { name: 'm_sgSendToServer_Act', set: 549, data: 13, x: 984, y: 182 },
  { name: 'm_sgRecommended_PointIcon', set: 549, data: 7, x: 488, y: 267 },
  { name: 'm_sgAlreadyRecommended_Mark', set: 550, data: 0, x: 842, y: 220 },
  { name: 'm_sgRecommendingID_CopyBtn', set: 548, data: 24, x: 984, y: 331 },
  { name: 'm_sgDiscountCouponIcon', set: 548, data: 11, x: 488, y: 417 },
  { name: 'm_sgSendMsg_KakaoTalk_Btn', set: 548, data: 14, x: 479, y: 476 },
]);

/** Form 37 text panels + their `screen.strings` alias keys (runtime text).
 *  `fill`/`cssFill` match each panel's background contrast: crisp light ink
 *  on the dark header/footer/chip panels, high-contrast dark ink on the
 *  cream paper body panels. */
const ROP6_COUPON_TEXT_PANELS = Object.freeze([
  Object.freeze({ name: 'm_pnlTitleTextArea', keys: Object.freeze(['title', 'titleTextArea', 'TitleTextArea']), fill: 0xfff2f4f8, cssFill: '#f2f4f8' }),
  Object.freeze({ name: 'm_pnlRecommendedTitle', keys: Object.freeze(['recommendedTitle', 'RecommendedTitle']), fill: 0xff38332c, cssFill: '#38332c' }),
  Object.freeze({ name: 'm_pnlRecommended_RewardText', keys: Object.freeze(['recommendedRewardText', 'recommended_RewardText', 'RewardText', 'rewardText']), fill: 0xff38332c, cssFill: '#38332c' }),
  Object.freeze({ name: 'm_pnlRecommendingTitle', keys: Object.freeze(['recommendingTitle', 'RecommendingTitle']), fill: 0xff38332c, cssFill: '#38332c' }),
  Object.freeze({ name: 'm_pnlRecommendingID', keys: Object.freeze(['recommendingID', 'RecommendingID', 'myID', 'recommendID']), fill: 0xff38332c, cssFill: '#38332c' }),
  Object.freeze({ name: 'm_pnlRecommending_RewordText', keys: Object.freeze(['recommendingRewardText', 'recommendingRewordText', 'recommending_RewardText', 'Recommending_RewordText']), fill: 0xff38332c, cssFill: '#38332c' }),
  Object.freeze({ name: 'm_pnlBottomNoticeText', keys: Object.freeze(['bottomNoticeText', 'BottomNoticeText', 'noticeText', 'bottomNotice']), fill: 0xfff2f4f8, cssFill: '#f2f4f8' }),
  Object.freeze({ name: 'm_pnlCashPointArea', keys: Object.freeze(['cashPoint', 'cashPointArea', 'cash', 'points', 'point']), fill: 0xfff2f4f8, cssFill: '#f2f4f8' }),
  Object.freeze({ name: 'm_pnlDiscountCouponArea', keys: Object.freeze(['discountCoupon', 'discountCouponArea', 'coupon', 'couponCount', 'coupons']), fill: 0xfff2f4f8, cssFill: '#f2f4f8' }),
]);

/** Form 37 anchored panel rects (cold/mock fallback; live anchors win). */
const ROP6_COUPON_PANEL_RECTS = Object.freeze({
  m_pnlTitleTextArea: Object.freeze({ x: 237, y: 107, w: 402, h: 45 }),
  m_pnlCashPointArea: Object.freeze({ x: 792, y: 117, w: 103, h: 24 }),
  m_pnlDiscountCouponArea: Object.freeze({ x: 974, y: 117, w: 39, h: 24 }),
  m_pnlRecommendedTitle: Object.freeze({ x: 217, y: 201, w: 236, h: 45 }),
  m_pnlRecommendedID: Object.freeze({ x: 508, y: 206, w: 329, h: 35 }),
  m_pnlRecommended_RewardText: Object.freeze({ x: 525, y: 268, w: 584, h: 35 }),
  m_pnlRecommendingTitle: Object.freeze({ x: 207, y: 352, w: 246, h: 45 }),
  m_pnlRecommendingID: Object.freeze({ x: 507, y: 352, w: 438, h: 45 }),
  m_pnlRecommending_RewordText: Object.freeze({ x: 525, y: 418, w: 603, h: 35 }),
  m_pnlBottomNoticeText: Object.freeze({ x: 149, y: 618, w: 970, h: 35 }),
});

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
const UI_ART_TREE_PAINTER = createRop6TreePainter();
const prefetchPainters = new WeakMap();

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

/** [P1-13] Blit state for a cached form cell: kind-3 single sprites
 *  resolve at state 0, kind-4 SpriteGroups at the rest state 1. */
function rop6FormCellState(art, name) {
  return art?.byName.get(name)?.kind === 3 ? 0 : 1;
}

/** Parse and cache a form's elements, anchored rects, and kind-4 slot tables. */
export function rop6CachedFormArt(formRec, infoBytes) {
  if (!formRec || formRec.st !== 'ready' || !formRec.form || !formRec.bytes || !infoBytes) return null;
  const cached = formCache.get(formRec.form);
  if (cached && cached.info === infoBytes && cached.bytes === formRec.bytes) return cached;
  const byName = new Map();
  const slotsByName = new Map();
  const slotsByOff = new Map();
  const adj = new Map();
  let tree = null;
  try {
    tree = UI_ART_TREE_PAINTER.ensureTree(formRec.form, { formBytes: formRec.bytes, infoBytes });
  } catch { /* expected: unreadable form falls back cleanly */ }
  if (tree) {
    const walk = (node) => {
      adj.set(node.offset, { x: node.rect.x, y: node.rect.y, w: node.rect.w, h: node.rect.h });
      if (node.name) {
        byName.set(node.name, {
          offset: node.offset, name: node.name, kind: node.kind, idWord: node.idWord, rect: { ...node.rect }, regIndex: node.regIndex,
        });
      }
      if (node.kind === 4 && node.name) {
        const slots = (node.slots ?? []).map((slot) => (slot.set < 0 || slot.data < 0
          ? { set: 0xffff, data: 0xffff }
          : { set: slot.set, data: slot.data }));
        slotsByName.set(node.name, slots);
        slotsByOff.set(node.offset, slots);
      }
      if (node.kind === 3) {
        // [P1-13] Kind-3 Sprite leaves carry one (set, data) pair, not a
        // SpriteGroup slot table — index them the same way so form-sprite
        // lookups (e.g. `_sprMissionComp`) stop missing the entry entirely.
        const slot = (!Number.isInteger(node.spriteSetId) || node.spriteSetId < 0
          || !Number.isInteger(node.spriteIndex) || node.spriteIndex < 0)
          ? { set: 0xffff, data: 0xffff }
          : { set: node.spriteSetId, data: node.spriteIndex };
        const slots = [slot];
        if (node.name) slotsByName.set(node.name, slots);
        slotsByOff.set(node.offset, slots);
      }
      for (const child of node.children) walk(child);
    };
    for (const root of formRec.form.children ?? []) {
      const node = tree.nodeByOffset(root.offset);
      if (node) walk(node);
    }
  } else {
    let els = [];
    let rawAdj = null;
    try {
      els = rop6UiFormElements(formRec.bytes, infoBytes, formRec.form);
      rawAdj = rop6AdjustFormTree(formRec.form, formRec.bytes);
    } catch { /* expected: unreadable form falls back cleanly */ }
    for (const el of els) {
      const r = rawAdj?.get(el.offset) || el.rect;
      byName.set(el.name, { offset: el.offset, name: el.name, kind: el.kind, idWord: 0, rect: r, regIndex: null });
      if (rawAdj) adj.set(el.offset, { x: r.x, y: r.y, w: r.w, h: r.h });
    }
  }
  const entry = {
    info: infoBytes,
    form: formRec.form,
    bytes: formRec.bytes,
    adj: tree ? adj : (adj.size > 0 ? adj : null),
    byName,
    slotsByName,
    slotsByOff,
    tree,
  };
  formCache.set(formRec.form, entry);
  return entry;
}

/** Cached form art or null when the host cannot fetch/parse it (mock-safe). */
function rop6SafeCachedFormArt(host, formIdx) {
  try {
    if (!host || typeof host.fetchForm !== 'function' || typeof host.infoBytes !== 'function') return null;
    return rop6CachedFormArt(host.fetchForm(formIdx), host.infoBytes());
  } catch { return null; /* expected: a cold/unreadable form simply yields no anchored art */ }
}

/** Host tables or null when the host exposes none (mock-safe). */
function rop6HostTables(host) {
  try {
    return host && typeof host.tables === 'function' ? host.tables() : null;
  } catch { return null; /* expected: a tables refusal keeps painters on their fallback lanes */ }
}

/**
 * Prefetch every sprite set one form's retained tree needs, coalescing loads
 * through the shared `AsyncFormPrefetchGate`.
 */
export function rop6PrefetchFormArt(formRec, infoBytes, prefetchGate, opts = {}) {
  const form = formRec && formRec.st === 'ready' ? formRec.form : null;
  if (!form || !formRec.bytes || !infoBytes) {
    return Promise.resolve({ formKey: String(form?.formId ?? 'unknown'), ready: false, loaded: [], failed: [] });
  }
  let painter = null;
  if (prefetchGate && typeof prefetchGate === 'object' && prefetchPainters.has(prefetchGate)) {
    painter = prefetchPainters.get(prefetchGate) ?? null;
  } else if (prefetchGate && typeof prefetchGate === 'object') {
    painter = createRop6TreePainter({ prefetchGate });
    prefetchPainters.set(prefetchGate, painter);
  } else {
    painter = UI_ART_TREE_PAINTER;
  }
  return painter.prefetchForm(form, { ...opts, formBytes: formRec.bytes, infoBytes });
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

const bannerImageCache = new Map();

/**
 * Load/cache one staged APK banner (`banners/<name>.png`) as an `Image`.
 * Browser-safe: no `Image` constructor (headless/unit) -> null. The URL is
 * always the relative `'assets6/' + rel` (never root-absolute, so a
 * sub-path deploy keeps working). A failed URL is latched in the cache
 * entry and never retried per frame; the cached `Image` is returned only
 * once `complete && naturalWidth > 0`, otherwise null.
 */
export function rop6GetBannerImage(rel) {
  if (typeof rel !== 'string' || !rel || rel.startsWith('/')) return null;
  if (typeof Image !== 'function') return null;
  let entry = bannerImageCache.get(rel);
  if (entry && entry.ctor !== Image) entry = null;
  if (!entry) {
    const img = new Image();
    entry = { img, ctor: Image, failed: false };
    bannerImageCache.set(rel, entry);
    img.onerror = () => { entry.failed = true; };
    img.onload = () => { entry.failed = false; };
    img.src = 'assets6/' + rel;
  }
  if (entry.failed) return null;
  const img = entry.img;
  if (img.complete && img.naturalWidth > 0) return img;
  if (img.complete && img.naturalWidth === 0) entry.failed = true;
  return null;
}

/** Build the `drawSprite` bridge passed to `paintRoP6MainMenu`. */
export function rop6CreateMainMenuArtBridge(host, tick) {
  return {
    get: () => null,
    drawBanner: (banner) => {
      const img = banner?.rel ? rop6GetBannerImage(banner.rel) : null;
      const rect = banner?.rect;
      if (!img || !rect || !host?.ctx2d || typeof host.ctx2d.drawImage !== 'function') return 0;
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      if (!img.complete || !(iw > 0) || !(ih > 0) || !(rect.w > 0) || !(rect.h > 0)) return 0;
      const s = Math.min(1, rect.w / iw, rect.h / ih);
      const dw = Math.max(1, Math.round(iw * s));
      const dh = Math.max(1, Math.round(ih * s));
      const dx = Math.round(rect.x);
      const dy = Math.round(rect.y);
      try {
        host.ctx2d.drawImage(img, dx, dy, dw, dh);
      } catch { /* expected: an incomplete/hostile image draws nothing this frame */ return 0; }
      return Math.max(1, Math.round(dw * dh));
    },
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

function paintEpisodeListRows(host, rows, tick, sidePage = 0) {
  const { ctx2d, canvas } = host;
  const sx = canvas.width / ROP6_DESIGN_W;
  const sy = canvas.height / ROP6_DESIGN_H;
  ctx2d.save();
  ctx2d.beginPath();
  ctx2d.rect(ROP6_EP_LIST_AREA.x * sx, ROP6_EP_LIST_AREA.y * sy, ROP6_EP_LIST_AREA.w * sx, ROP6_EP_LIST_AREA.h * sy);
  ctx2d.clip();
  ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
  for (const r of rows) {
    // [P6-UI-33] Short Theater rows carry yellow/olive `[보상: ...]`
    // subtitles over the sky art: a dark plate under every row keeps them
    // >=4.5:1 (the native list skin may not have landed yet).
    if (sidePage !== 0) {
      ctx2d.fillStyle = 'rgba(14,18,26,0.78)';
      ctx2d.fillRect(r.rect.x, r.rect.y, r.rect.w, r.rect.h);
    }
    const skin = rop6BlitSpriteData(host, { set: 257, data: 9, x: r.rect.x, y: r.rect.y, tick });
    if (!skin && sidePage === 0) {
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

/** [P1-22] Episode list scrollbar track: the anchored Form-28 kind-3 skin
 *  when its form art is ready; the legacy set-257 sprite lane only while cold. */
function paintEpisodeScrollTrack(host, tick) {
  const name = 'm_sprMissionList_ScrollBar_Skin';
  const f28 = rop6SafeCachedFormArt(host, 27);
  const slots = f28?.slotsByName.get(name);
  const rect = f28?.byName.get(name)?.rect;
  if (slots && rect && typeof host.blitSteady === 'function') {
    return host.blitSteady(slots, rop6FormCellState(f28, name), rect, tick) === 'ready';
  }
  return rop6BlitSpriteData(host, { set: 257, data: 10, x: 1109, y: 244, tick }) > 0;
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
    paintEpisodeScrollTrack(host, tick);
    const body = { x: 1119, y: 254, w: 15, h: 484 };
    const th = Math.max(24, Math.round((body.h * scState.viewport) / (scState.viewport + scState.max)));
    const ty = body.y + Math.round(((body.h - th) * scState.value) / scState.max);
    host.ctx2d.fillStyle = '#c9d4e0';
    host.ctx2d.fillRect(body.x, ty, body.w, th);
  }
  // [P6-UI-33] Short Theater (`sidePage !== 0`) paints a clear `본편` return
  // tab in the main-tab hit zone exactly under the `<` back arrow area; the
  // label sits inside the page-0 Up twin so a tap returns to the overview.
  if (sidePage !== 0) {
    const r = ROP6_EP_TABS[0].rect;
    host.ctx2d.fillStyle = 'rgba(10,14,22,0.88)';
    host.ctx2d.fillRect(r.x, r.y, r.w, r.h);
    host.ctx2d.strokeStyle = '#7fb2d9';
    host.ctx2d.lineWidth = 2;
    host.ctx2d.strokeRect(r.x + 1, r.y + 1, Math.max(0, r.w - 2), Math.max(0, r.h - 2));
    if (host.fontReady()) {
      // [P1-12] `drawText` paints in device coords with its own sx/sy scale:
      // reset to the identity transform first or the design transform the
      // caller installed double-scales the label.
      host.ctx2d.save();
      host.ctx2d.setTransform(1, 0, 0, 1, 0, 0);
      try {
        host.drawText({ text: '본편', slot: 0, x: r.x + (r.w >> 1), y: r.y + (r.h >> 1), w: r.w, align: 0x12, fill: 0xffe8f2ff });
      } finally {
        host.ctx2d.restore();
      }
    } else {
      host.fallbackText('본편', r.x + r.w / 2, r.y + r.h / 2, 28, '#e8f2ff', 'center');
    }
  }
}

/** [P6-UI-24/33] Paint the dark plate behind a sky-overlaid Episode string
 *  under the active design transform (the caller's scrim layer). */
function paintEpisodeTextScrim(ctx2d, kind, rect) {
  const [back] = rop6EpisodeTextBackingOps(kind, rect);
  ctx2d.fillStyle = back.fill;
  ctx2d.fillRect(back.rect.x, back.rect.y, back.rect.w, back.rect.h);
}

/** Paint Form 28 Episode screen with real device BG, chrome, overview buttons, and mission rows. */
export function rop6PaintEpisodeArt(host, { w, rows, sidePage, tabs, counts, hasContinue, scState, fadeAlpha, tick }) {
  const { ctx2d, canvas } = host;
  const sx = canvas.width / ROP6_DESIGN_W;
  const sy = canvas.height / ROP6_DESIGN_H;
  const row = w?.model?.rows ? w.model.rows.find((r) => r.index === w.selected) : null;
  const headerTitle = rop6EpHeaderText(w?.model, w?.selected, sidePage) || row?.title || '';
  // [P6-UI-24/33] The overview always carries its numeric line: a row whose
  // completion tables have not resolved still shows `음성 있음 / ... 0%`.
  const achLine = rows.length === 0 && row ? rop6EpisodeOverviewAchievementLine(row) : '';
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
  if (headerTitle) paintEpisodeTextScrim(ctx2d, 'header', { x: 332, y: 48, w: 620, h: 48 });
  if (achLine) paintEpisodeTextScrim(ctx2d, 'progress', { x: 360, y: 112, w: 560, h: 36 });
  ctx2d.restore();
  if (rows.length > 0) paintEpisodeListRows(host, rows, tick, sidePage);
  if (headerTitle) {
    if (host.fontReady()) {
      host.drawText({ text: headerTitle, slot: 0, x: 642, y: 72, w: 620, align: 0x12, fill: 0xfff4f8fc });
    } else {
      host.fallbackText(headerTitle, 642, 72, 34, '#f4f8fc');
    }
  }
  if (achLine) {
    if (host.fontReady()) {
      host.drawText({ text: achLine, slot: 1, x: 642, y: 130, w: 560, align: 0x12, fill: 0xffeef6ff });
    } else {
      host.fallbackText(achLine, 642, 130, 24, '#eef6ff');
    }
  }
  if (fadeAlpha < 100) {
    ctx2d.fillStyle = `rgba(0,0,0,${(100 - Math.max(0, fadeAlpha)) / 100})`;
    ctx2d.fillRect(0, 0, canvas.width, canvas.height);
  }
}

function passFaceSetOf(tables, charIdx) {
  const ref = rop6PassFaceRef(tables, charIdx); // [P6-G14/passface] shared SET_13 staged-face lane
  return ref ? ref.set : -1;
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

/** [P6-G14/passface] Blit one HUD passface: the staged op ref first, then
 *  the host-tables SET_13 fallback; returns 1 when pixels landed. The
 *  expression is always rest index 0 — `st.mot` is the close-menu motion
 *  (0/2/4), never a face. With no staged set, the host costume hook paints
 *  the portrait instead, and without it the face is skipped cleanly. */
function paintHudPassFace(host, op, st, tick) {
  const faceSet = Number.isInteger(op.set) && op.set >= 0 ? op.set : passFaceSetOf(rop6HostTables(host), op.char);
  if (faceSet < 0) {
    if (typeof host.paintPassCosChar === 'function') return host.paintPassCosChar(op) ? 1 : 0;
    return 0;
  }
  return rop6BlitSpriteData(host, { set: faceSet, data: 0, x: op.x, y: op.y, tick }) > 0 ? 1 : 0;
}

/** Paint Form 1 Field HUD sprites (`2, 5, 6, 13, 15`), item icon (`SET_11`),
 *  pass character face (`SET_13` @+8), and clamped count digits (`num`). */
export function rop6PaintHudArt(host, { st, tick }) {
  const faceRef = rop6PassFaceRef(rop6HostTables(host), st?.passChar, 0); // [P0-05] rest expression 0 (never st.mot)
  const ops = hudPaintOps(st, st?.mount?.cells, st?.origin, 0, faceRef);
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
      drawn += paintHudPassFace(host, op, st, tick);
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

/** [P6-UI-24/P1-12] The `건너뛰기` label run over the Talk-2 skip plate:
 *  device-text draws reset to the identity transform first (their lane
 *  carries its own sx/sy scale) and forward the op's shadow ink. */
function paintTalkSkipLabelRun(host, ctx2d, ops) {
  for (const op of ops) {
    if (host.fontReady()) {
      ctx2d.save();
      ctx2d.setTransform(1, 0, 0, 1, 0, 0);
      try {
        host.drawText({ text: op.str, slot: op.slot, x: op.x, y: op.y, w: op.maxW, align: op.align, fill: 0xffeef4f8, shadow: op.shadow });
      } finally {
        ctx2d.restore();
      }
    } else {
      host.fallbackText(op.str, op.x, op.y, 24, '#eef4f8', 'center');
    }
  }
}

/** Paint Form 2 Skip / Auto / Backlog buttons (`18:0`, `19:0/4`, `20:0`). */
export function rop6PaintTalkControls(host, { mount, autoOn, tick }) {
  const f2 = rop6CachedFormArt(host.fetchForm(1), host.infoBytes());
  const { ctx2d, canvas } = host;
  const sx = canvas.width / ROP6_DESIGN_W;
  const sy = canvas.height / ROP6_DESIGN_H;
  const specs = [
    { cell: ROP6_TALK_CELLS.skip, set: 18, data: 0, fallback: { x: 1190, y: 729, w: 90, h: 52 } },
    { cell: ROP6_TALK_CELLS.auto, set: 19, data: autoOn ? 4 : 0, fallback: { x: 44, y: 715, w: 90, h: 52 } },
    { cell: ROP6_TALK_CELLS.backlog, set: 20, data: 0, fallback: { x: 301, y: 715, w: 190, h: 52 } },
  ];
  let drawn = 0;
  ctx2d.save();
  ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
  for (const sp of specs) {
    const c = (mount ? roP6TalkextrasCell(mount, sp.cell) : null) || f2?.byName.get(sp.cell);
    const r = c?.rect || sp.fallback;
    drawn += rop6BlitSpriteData(host, { set: sp.set, data: sp.data, x: r.x, y: r.y, tick });
    if (sp.cell === '_sgSkipBut') {
      // [P6-UI-24] Talk 2's skip art bakes a dark-on-dark `건너뛰기`; layer a
      // subtle plate + crisp light label so the caption stays >=4.5:1. The
      // pill and its text stay inside the 1272 px right edge (never clips `기`).
      const sr = { ...r, w: Math.max(1, Math.min(r.w, 1272 - r.x)) };
      const padX = 6;
      const padY = Math.max(4, sr.h >> 3);
      ctx2d.fillStyle = 'rgba(10,14,20,0.82)';
      ctx2d.fillRect(sr.x + padX, sr.y + padY, Math.max(1, sr.w - padX * 2), Math.max(1, sr.h - padY * 2));
      const ops = rop6TalkSkipLabelOps({ [sp.cell]: sr });
      paintTalkSkipLabelRun(host, ctx2d, ops);
    }
  }
  ctx2d.restore();
  return drawn;
}

/** [P1-22] Form-14 pass card rect (`_sgPassBack0/1`, y >= 259): the op's
 *  staged card first, then the anchored Form-14 cell for this slot. */
function invenPassCardRect(host, op) {
  const card = op.cardRect || op.card || null;
  if (card && Number.isFinite(card.x) && Number.isFinite(card.y) && card.w > 0 && card.h > 0) return card;
  const f14 = rop6SafeCachedFormArt(host, 13);
  if (!f14?.byName) return null;
  for (const name of [`_sgPassBack${op.char}`, '_sgPassBack0', '_sgPassBack1']) {
    const rect = f14.byName.get(name)?.rect;
    if (rect && rect.y >= 259) return rect;
  }
  return f14.byName.get(`_sgPassBack${op.char}`)?.rect ?? null;
}

/** [P1-22] Paint one Form-14 passface: the host costume hook first, else the
 *  staged sprite clipped into and centred on its pass card (never floating
 *  at the op's raw y). */
function paintInvenPassFace(host, op, tick) {
  if (typeof host.paintPassCosChar === 'function' && host.paintPassCosChar(op)) return;
  if (!Number.isInteger(op.set) || op.set < 0) return;
  const card = invenPassCardRect(host, op);
  if (!card) {
    rop6BlitSpriteData(host, { set: op.set, data: op.data ?? 0, x: op.x, y: op.y, tick });
    return;
  }
  const { ctx2d } = host;
  const canClip = Boolean(ctx2d && typeof ctx2d.beginPath === 'function' && typeof ctx2d.rect === 'function' && typeof ctx2d.clip === 'function');
  if (canClip) {
    ctx2d.save();
    ctx2d.beginPath();
    ctx2d.rect(card.x, card.y, card.w, card.h);
    ctx2d.clip();
  }
  try {
    rop6BlitSpriteData(host, { set: op.set, data: op.data ?? 0, x: card.x, y: card.y, w: card.w, h: card.h, centered: true, tick });
  } finally {
    if (canClip) ctx2d.restore();
  }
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
    } else if (op.t === 'passface') {
      paintInvenPassFace(host, op, tick); // [P1-22] costume hook first, else staged sprite clipped/centred on its pass card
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
  for (const o of ops) {
    if (o.t === 'marker') {
      const cellName = String(o.label || '').split(' ')[0];
      const slots = fm?.slotsByName.get(cellName);
      const st = slots ? host.blitSteady(slots, rop6FormCellState(fm, cellName), { x: o.x, y: o.y }, tick) : 'loading';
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
  // [P1-19] Extra sprites (`_sgNew`, `_sgUpStr`, banner `_sprMissionComp`)
  // paint AFTER the pop/banner ops so they ride on top, never buried under
  // the marker background or icon.
  for (const sp of extraSprites) {
    const slots = fm?.slotsByName.get(sp.name);
    const rect = fm?.byName.get(sp.name)?.rect;
    if (slots && rect) host.blitSteady(slots, rop6FormCellState(fm, sp.name), rect, tick);
  }
  ctx2d.restore();
  const out = [];
  for (const o of ops) {
    if (o.t !== 'text' || !o.str) continue;
    const rr = host.drawText({
      text: o.str, slot: o.slot === 1 ? 1 : 0, x: o.x, y: o.y, w: o.maxW,
      align: o.align, fill: o.color, alpha: o.alpha, shadow: o.shadow,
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
    const drew = rop6BlitSpriteData(host, { set: 29, data, cutIdx: Number.isInteger(o.cut) ? o.cut : undefined, x: o.x, y: o.y, w: 0, h: 0, centered: true, tick });
    if (!drew) {
      const col = ROP6_QTE_STATE_COLORS[o.state] || 'rgba(255,255,255,0.45)';
      drawQteArc(ctx2d, { x: o.x, y: o.y, r: o.radius, col, lw: 4 });
    }
    if (!drew && o.state === 'current' && Number.isFinite(o.left) && o.budget > 0) {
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
  const drew = rop6BlitSpriteData(host, { set: isRel ? 27 : 28, data, cutIdx: Number.isInteger(o.cut) ? o.cut : undefined, x: o.x, y: o.y, w: 0, h: 0, centered: true, tick });
  if (!drew) {
    const col = ROP6_QTE_STATE_COLORS[o.state] || 'rgba(255,255,255,0.45)';
    drawQteArc(ctx2d, { x: o.x, y: o.y, r: o.radius, col, lw: 4 });
  }
  if (o.state === 'current') {
    drawQteArc(ctx2d, { x: o.x, y: o.y, r: o.radius - 14, col: '#7fd4a8', lw: 8, frac: (o.bar || 0) / 100 });
  }
  if (!drew && Number.isFinite(o.left) && o.budget > 0) {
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
  if (o.op === 'slideTimer' && (o.state === 0 || o.state === 1)) {
    const timerData = o.state === 0 ? 7 : 6;
    if (!rop6BlitSpriteData(host, { set: 224, data: timerData, cutIdx: o.cut, x: o.x, y: o.y, w: 0, h: 0, centered: true, tick })) {
      drawQteArc(ctx2d, { x: o.x, y: o.y, r: 140, col: '#e5e7eb', lw: 6, frac: (o.cuts - 1 - o.cut) / Math.max(1, o.cuts - 1) });
    }
  }
}

function paintSlideBannerAndResult(host, qteState, tick) {
  if (!qteState || qteState.kind !== 'slide') return;
  if (qteState.banner && qteState.banner.state >= 0 && qteState.banner.state <= 2) {
    rop6BlitSpriteData(host, { set: 224, data: 15 + qteState.banner.state, cutIdx: qteState.banner.cut, x: 640, y: 112, w: 0, h: 0, centered: true, tick });
  }
  if (qteState.result && qteState.result.state >= 0 && qteState.result.state <= 2) {
    rop6BlitSpriteData(host, { set: 224, data: (qteState.elName === 'fail' ? 21 : 18) + qteState.result.state, cutIdx: qteState.result.cut, x: 640, y: 384, w: 0, h: 0, centered: true, tick });
  }
}

/** Paint Rush / Release / Slide QTE sprites (`27`, `28`, `224`) + feedback arcs. */
export function rop6PaintActionQteArt(host, plan, tick, qteState = null) {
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
  paintSlideBannerAndResult(host, qteState, tick);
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
      host.drawText({ text: op.str, slot: op.slot, x: op.cx, y: op.cy, w: op.w ?? 0, align: op.align === 'left' ? 0x11 : (op.align === 'right' ? 0x14 : 0x12), fill: op.color });
    } else if (op.t === 'text') {
      host.fallbackText(op.str, op.cx, op.cy, op.size, op.color, op.align);
    } else if (op.t === 'marker' && !artReady) {
      host.fallbackRect(op, host.cssOf(op.color), false);
    }
  }
}

/** First non-empty string for `keys` on `source`, stringified, or null. */
function couponTextValue(source, keys) {
  if (!source || typeof source !== 'object') return null;
  for (const key of keys) {
    const value = source[key];
    if (value != null && String(value).length > 0) return String(value);
  }
  return null;
}

/** [P1-20] Runtime string for one Form-37 panel: `screen.strings` first,
 *  then mount/texts holders, direct fields, and finally host tables. */
function couponPanelText(screen, host, panel) {
  const keys = [panel.name, ...panel.keys];
  const holders = [screen?.strings, screen?.mount?.strings, screen?.texts, screen?.mount?.texts, screen, screen?.mount];
  for (const holder of holders) {
    const value = couponTextValue(holder, keys);
    if (value) return value;
  }
  const tables = rop6HostTables(host);
  for (const holder of [tables?.strings, tables?.texts, tables]) {
    const value = couponTextValue(holder, keys);
    if (value) return value;
  }
  return null;
}

/** [P1-20] True when the recommend flow already completed (mark sprite). */
function couponAlreadyRecommended(screen) {
  for (const holder of [screen, screen?.mount]) {
    if (!holder || typeof holder !== 'object') continue;
    for (const key of ['alreadyRecommended', 'isRecommended', 'alreadyRecommend', 'recommendedDone', 'recommendCompleted']) {
      if (holder[key] === true) return true;
    }
    if (holder.state === 'recommended' || holder.state === 'alreadyRecommended' || holder.status === 'recommended') return true;
  }
  return false;
}

/** [P1-20] Paint one Form-37 sprite: anchored slots via `blitSteady` first,
 *  then the anchored slot pair, then the cold fallback coordinate. */
function paintCouponSprite(host, f37, entry, tick) {
  const row = f37?.byName.get(entry.name);
  const slots = f37?.slotsByName.get(entry.name);
  const rect = row?.rect;
  if (slots && rect) {
    const state = rop6FormCellState(f37, entry.name);
    if (typeof host.blitSteady === 'function') {
      return host.blitSteady(slots, state, rect, tick) === 'ready' ? 1 : 0;
    }
    const slot = slots[state] || slots[1] || slots[0];
    if (slot && Number.isInteger(slot.set) && slot.set >= 0 && slot.set < 0xffff) {
      return rop6BlitSpriteData(host, { set: slot.set, data: slot.data, x: rect.x, y: rect.y, tick }) > 0 ? 1 : 0;
    }
  }
  return rop6BlitSpriteData(host, { set: entry.set, data: entry.data, x: entry.x, y: entry.y, tick }) > 0 ? 1 : 0;
}

/** [P1-20] One Form-37 text run inside its panel rect (`rect.w` wide).
 *  `fill` (packed ARGB) drives both the device-text lane and the CSS
 *  fallback lane, so cream-panel ink stays dark on either path. */
function paintCouponPanelText(host, text, rect, alignMode, fill = 0xfff2f4f8) {
  if (!text || !rect) return 0;
  const centered = alignMode !== 'left';
  const x = centered ? rect.x + (rect.w >> 1) : rect.x + 8;
  const y = rect.y + (rect.h >> 1);
  const cssFill = typeof fill === 'string' ? fill : `#${(fill & 0xffffff).toString(16).padStart(6, '0')}`;
  const canFont = typeof host.fontReady === 'function' ? host.fontReady() : typeof host.drawText === 'function';
  if (canFont && typeof host.drawText === 'function') {
    host.drawText({ text, slot: 1, x, y, w: rect.w, align: centered ? 0x12 : 0x11, fill });
    return 1;
  }
  if (typeof host.fallbackText === 'function') {
    host.fallbackText(text, x, y, 24, cssFill, centered ? 'center' : 'left');
    return 1;
  }
  return 0;
}

/** Paint Form 37 Recommend / Coupon dialog: anchored skin/buttons/icons,
 *  the Act/NoAct submit by field text, the already-recommended mark, the
 *  seven native text panels, the cash/coupon counters, and the input ID. */
export function rop6PaintCouponArt(host, { screen, tick }) {
  const { ctx2d, canvas } = host;
  const tw = screen.mount.twins;
  const sx = canvas.width / ROP6_DESIGN_W;
  const sy = canvas.height / ROP6_DESIGN_H;
  const f37 = rop6SafeCachedFormArt(host, 36);
  const fieldRaw = String(screen.mount.field.text || '');
  const submitName = fieldRaw.trim().length > 0 ? 'm_sgSendToServer_Act' : 'm_sgSendToServer_NoAct';
  const fallbackByName = new Map(ROP6_COUPON_SPRITES.map((entry) => [entry.name, entry]));
  const names = [
    'm_sgFormSkin', 'm_sgCloseBtn', 'm_sgHelpBtn', 'm_sgCashPointBG', 'm_sgDiscountCouponBG',
    'm_sgRecommendedID_BG', 'm_sgRecommendedID_InputBtn', submitName, 'm_sgRecommended_PointIcon',
    'm_sgRecommendingID_CopyBtn', 'm_sgDiscountCouponIcon', 'm_sgSendMsg_KakaoTalk_Btn',
  ];
  if (couponAlreadyRecommended(screen)) names.push('m_sgAlreadyRecommended_Mark');
  ctx2d.save();
  ctx2d.setTransform(1, 0, 0, 1, 0, 0);
  ctx2d.fillStyle = 'rgba(0,0,0,0.45)';
  ctx2d.fillRect(0, 0, canvas.width, canvas.height);
  ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
  let skinDrawn = 0;
  for (const name of names) {
    const entry = fallbackByName.get(name);
    if (entry) skinDrawn += paintCouponSprite(host, f37, entry, tick);
  }
  if (!skinDrawn) {
    const skin = f37?.byName.get('m_sgFormSkin')?.rect || { x: 127, y: 79, w: 1019, h: 590 };
    ctx2d.fillStyle = '#1c2030';
    ctx2d.fillRect(skin.x, skin.y, skin.w, skin.h);
    ctx2d.strokeStyle = '#3a4356';
    ctx2d.lineWidth = 2;
    ctx2d.strokeRect(skin.x, skin.y, skin.w, skin.h);
  }
  ctx2d.restore();
  for (const panel of ROP6_COUPON_TEXT_PANELS) {
    const text = couponPanelText(screen, host, panel);
    if (!text) continue;
    const rect = f37?.byName.get(panel.name)?.rect || ROP6_COUPON_PANEL_RECTS[panel.name];
    paintCouponPanelText(host, text, rect, 'center', panel.fill);
  }
  const fieldText = fieldRaw.slice(0, 40);
  if (fieldText) {
    const rect = tw.field || f37?.byName.get('m_pnlRecommendedID')?.rect || ROP6_COUPON_PANEL_RECTS.m_pnlRecommendedID;
    // Entered ID sits in the dark `m_sgRecommendedID_BG` well: light ink.
    paintCouponPanelText(host, fieldText, rect, 'left', 0xfff2f4f8);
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

/** Form 54's seven category toolbar buttons (__BottomBar_Normal_Direction). */
const ROP6_THEATER_BAR54 = Object.freeze([
  Object.freeze({ cat: 1, label: '배경', act: 'm_sgBottomBar_BGBtn_Act', noact: 'm_sgBottomBar_BGBtn_NoAct' }),
  Object.freeze({ cat: 2, label: '화면 효과', act: 'm_sgBottomBar_ScreenEffBtn_Act', noact: 'm_sgBottomBar_ScreenEffBtn_NoAct' }),
  Object.freeze({ cat: 3, label: '카메라', act: 'm_sgBottomBar_CameraBtn_Act', noact: 'm_sgBottomBar_CameraBtn_NoAct' }),
  Object.freeze({ cat: 4, label: '사운드', act: 'm_sgBottomBar_SoundBtn_Act', noact: 'm_sgBottomBar_SoundBtn_NoAct' }),
  Object.freeze({ cat: 5, label: '딜레이', act: 'm_sgBottomBar_DelayBtn_Act', noact: 'm_sgBottomBar_DelayBtn_NoAct' }),
  Object.freeze({ cat: 6, label: '인물', act: 'm_sgBottomBar_CharBtn_Act', noact: 'm_sgBottomBar_CharBtn_NoAct' }),
  Object.freeze({ cat: 7, label: '대사', act: 'm_sgBottomBar_TalkBtn_Act', noact: 'm_sgBottomBar_TalkBtn_NoAct' }),
]);

/** Form 46's five board tabs (hit rects at y=94). */
const ROP6_THEATER_BOARD_TABS = Object.freeze([
  Object.freeze(['AllView', '전체']),
  Object.freeze(['MyStory', '내 스토리']),
  Object.freeze(['TopDown', '최신순']),
  Object.freeze(['Event', '이벤트']),
  Object.freeze(['Search', '검색']),
]);

function resolveTheaterPanelSlots(fm, popFm, name) {
  if (!name) return null;
  const alias = ROP6_THEATER_PANEL_SPRITE_ALIAS[name] || name.replace(/_Touch_/, '_');
  const findIn = (art) => art?.slotsByName.get(name)
    || art?.slotsByName.get(alias)
    || art?.slotsByName.get(name.replace(/^m_pnl/, 'm_sg'))
    || null;
  return findIn(fm) || findIn(popFm);
}

function blitTheaterFormSprite(host, art, name, rectOverride, tick, stateOverride = null) {
  if (!art) return false;
  const row = art.byName.get(name);
  const r = rectOverride || row?.rect;
  let slots = art.slotsByName.get(name);
  // [P1-13] kind-3 rows are now indexed in slotsByName too; their single
  // sprite resolves at state 0 (the indexed fallback below kept state 0).
  let state = Number.isInteger(stateOverride) ? stateOverride : rop6FormCellState(art, name);
  if (!slots && row?.kind === 3) {
    const node = art.tree?.nodeByOffset(row.offset);
    if (!node || node.spriteSetId < 0 || node.spriteIndex < 0) return false;
    slots = [{ set: node.spriteSetId, data: node.spriteIndex }];
    state = 0;
  }
  if (!slots || !r) return false;
  if (Number.isInteger(stateOverride)) {
    const requested = slots[stateOverride];
    if (!requested || requested.set === 0xffff) state = rop6FormCellState(art, name);
  }
  return host.blitSteady(slots, state, r, tick) === 'ready';
}

function blitTheaterImage(host, setNo, imgIdx, rect) {
  if (!Number.isInteger(setNo) || setNo < 0) return false;
  if (!Number.isInteger(imgIdx) || imgIdx < 0 || !rect) return false;
  const rec = host.ensureImage?.(setNo, imgIdx);
  if (rec?.st !== 'ready' || !rec.im) return false;
  const pctx = host.paintCtx?.();
  if (typeof pctx?.drawImage !== 'function') return false;
  pctx.drawImage({ width: rec.im.w, height: rec.im.h, rgba: rec.im.rgba }, rect.x, rect.y, rect.w, rect.h);
  return true;
}

export function theaterChromeNames(state) {
  const edit = !!state?.editMode;
  const names = [
    'm_sgBGSkin', 'm_sprTopBannerFrame', 'm_sgListColumeBar',
    'm_sgTopBar_Skin', 'm_sgTopBar_CancelBtn', 'm_sgTopBar_ConfirmBtn', 'm_sgCancelBtn',
    edit ? 'm_sgTopBar_EditConfirmBtn' : 'm_sgTopBar_EditBtn',
    'm_sgSkin', 'm_sgCloseBtn', 'm_sgPointAreaBG',
  ];
  if (edit) {
    // [P6-G27] the `?` help twin is edit-mode only (theater.js listIdWordOf
    // hides m_pnlTopBar_Touch_HelpBtn outside edit mode); never paint it in
    // normal mode.
    names.push('m_sgTopBar_HelpBtn', 'm_sgBottomBar_Edit_Skin', 'm_sgBottomBar_Edit_DeleteBtn', 'm_sgBottomBar_Edit_MoveUpBtn',
      'm_sgBottomBar_Edit_MoveTopBtn', 'm_sgBottomBar_Edit_MoveBottomBtn', 'm_sgBottomBar_Edit_MoveDownBtn',
      'm_sgBottomBar_Edit_SelAllBtn', 'm_sgBottomBar_Edit_CopyBtn', 'm_sgBottomBar_Edit_Move10UpBtn',
      'm_sgBottomBar_Edit_Move10DownBtn');
  } else {
    names.push('m_sgBottomBar_Skin', 'm_sgBottomBar_StoryBtn', 'm_sgBottomBar_SceneBtn',
      'm_sgBottomBar_StorageBtn', 'm_sgBottomBar_BoardBtn', 'm_sgBottomBar_OtherBtn',
      'm_sgBottomBar_HelpBtn', 'm_sgBottomBar_SelMark', 'm_sgBottomBar_ConfirmBtn');
  }
  return names;
}

function paintTheaterBar54(host, fm, state, tick) {
  const mode = Number(state?.itemEditMode ?? 0);
  for (const C of ROP6_THEATER_BAR54) {
    const live = roP6TheaterBarTwinLive(C.cat, mode);
    // [P6-UI-14] BGBtn is centered behind Sound/Delay (modes 0/2..8) and
    // hidden natively via Show(0) (theater.js:1564); skip it instead of drawing
    // its NoAct fallback underneath the live toolbar chips.
    if (C.cat === 1 ? !live : mode === 1) continue;
    const first = live ? C.act : C.noact;
    const second = live ? C.noact : C.act;
    if (!blitTheaterFormSprite(host, fm, first, null, tick)) blitTheaterFormSprite(host, fm, second, null, tick);
  }
}

function paintTheaterBoardTabs(host, fm, state, tick) {
  const active = String(state?.boardTab ?? 'AllView');
  for (const [name] of ROP6_THEATER_BOARD_TABS) {
    const act = name === active;
    blitTheaterFormSprite(host, fm, `m_sgTab${name}_${act ? 'Act' : 'NoAct'}`, null, tick);
  }
}

function paintTheaterChrome(host, fm, tick, state) {
  if (!fm) {
    rop6BlitSpriteData(host, { set: 808, data: 0, x: -2, y: -2, tick });
    rop6BlitSpriteData(host, { set: 812, data: 0, x: -4, y: 0, tick });
    rop6BlitSpriteData(host, { set: 812, data: 3, x: -2, y: 0, tick });
    rop6BlitSpriteData(host, { set: 813, data: 0, x: -4, y: 675, tick });
    return;
  }
  for (const name of theaterChromeNames(state)) blitTheaterFormSprite(host, fm, name, null, tick);
  if (state?.screen === 54 && !state.editMode) paintTheaterBar54(host, fm, state, tick);
  if (state?.screen === 46) paintTheaterBoardTabs(host, fm, state, tick);
  if (state?.screen === 46) {
    for (const name of ['m_sgPageSelBG', 'm_sgPageBtn_First', 'm_sgPageBtn_Prev', 'm_sgPageBtn_Next', 'm_sgPageBtn_Last']) {
      blitTheaterFormSprite(host, fm, name, null, tick);
    }
  }
}

function drawTheaterText(host, text, x, y, w, opts = {}) {
  if (!text) return;
  const slot = Number.isInteger(opts.slot) ? opts.slot : 1;
  const size = opts.size ?? 24;
  const fillNum = opts.fill ?? opts.fillNum ?? 0xffe8e8f0;
  const fillCss = opts.fillCss ?? (opts.fill === undefined ? '#e8e8f0' : `#${(opts.fill & 0xffffff).toString(16).padStart(6, '0')}`);
  const align = opts.align ?? 'left';
  // [P6-UI-14] `x` is the ALIGN ANCHOR: left edge / horizontal centre /
  // right edge. host.drawText (0x11/0x12/0x14) and fallbackText take the same
  // anchor, so every caller passes the coordinate the device would.
  if (host.fontReady()) {
    const devAlign = align === 'center' ? 0x12 : align === 'right' ? 0x14 : 0x11;
    host.drawText({ text, slot, x, y, w, align: devAlign, fill: fillNum });
  } else {
    host.fallbackText(text, x, y, size, fillCss, align);
  }
}

function fetchTheaterFormArt(host, id) {
  if (!Number.isInteger(id) || id < 1) return null;
  return rop6CachedFormArt(host.fetchForm(id - 1), host.infoBytes());
}

function theaterArtFor(c, formId) {
  if (!formId || formId === c.screen) return c.fm;
  let art = c.art.get(formId);
  if (art === undefined) {
    art = fetchTheaterFormArt(c.host, formId);
    c.art.set(formId, art);
  }
  return art;
}

function theaterImageRef(source) {
  if (!source || typeof source !== 'object') return null;
  if (Array.isArray(source)) return { set: source[0], img: source[1] };
  if (source.set !== undefined || source.img !== undefined) return { set: source.set, img: source.img };
  if (source.imgSet !== undefined || source.imgIdx !== undefined) return { set: source.imgSet, img: source.imgIdx };
  if (source.thumb && typeof source.thumb === 'object') return theaterImageRef(source.thumb);
  return null;
}

function fillTheaterRect(host, rect, fill) {
  if (!rect || !host?.ctx2d || typeof host.ctx2d.fillRect !== 'function') return false;
  host.ctx2d.fillStyle = fill;
  host.ctx2d.fillRect(rect.x, rect.y, rect.w, rect.h);
  return true;
}

function strokeTheaterOutline(ctx2d, rect) {
  if (!ctx2d || !rect) return false;
  if (typeof ctx2d.strokeRect === 'function') {
    ctx2d.strokeRect(rect.x, rect.y, rect.w, rect.h);
    return true;
  }
  strokeTheaterPanel(ctx2d, rect);
  return true;
}

const ROP6_THEATER_ROW_SKINS = Object.freeze({
  43: Object.freeze({ name: 'm_sgStoryItem_Skin', set: 815, data: 0, sel: 'm_sprStoryItem_SelectSkin' }),
  44: Object.freeze({ name: 'm_sgSceneItem_Skin', set: 816, data: 0, sel: 'm_sprSceneItem_SelectSkin' }),
  45: Object.freeze({ name: 'm_sgStorageItem_Skin', set: 815, data: 0, sel: 'm_sprStorageItem_SelectSkin' }),
  46: Object.freeze({ name: 'm_sgBoardItem_Skin', set: 823, data: 3, sel: null }),
  48: Object.freeze({ name: 'm_sgSceneItem_Skin', set: 816, data: 0, sel: 'm_sprSceneItem_SelectSkin' }),
  49: Object.freeze({ name: 'm_sgSceneItem_Skin', set: 816, data: 0, sel: 'm_sprSceneItem_SelectSkin' }),
  54: Object.freeze({ name: 'm_sgNormalItem_SkinNormal', set: 817, data: 0, sel: 'm_sprNormalItem_SkinSelected' }),
});

function theaterRowSkin(o) {
  if (o.form === 54 && o.kind === 'talk') {
    return { name: 'm_sgTalkItem_SkinNormal', set: 828, data: 0, sel: 'm_sprTalkItem_SkinSelected' };
  }
  return ROP6_THEATER_ROW_SKINS[o.form] ?? ROP6_THEATER_ROW_SKINS[43];
}

function paintTheaterRow(c, o) {
  const { host, tick } = c;
  const art = theaterArtFor(c, o.form);
  const skin = theaterRowSkin(o);
  let drew = blitTheaterFormSprite(host, art, skin.name, o.rect, tick);
  if (!drew) drew = rop6BlitSpriteData(host, { set: skin.set, data: skin.data, x: o.rect.x, y: o.rect.y, tick }) > 0;
  let selDrew = false;
  if (o.selected && skin.sel) selDrew = blitTheaterFormSprite(host, art, skin.sel, o.rect, tick);
  let thumbDrew = false;
  if (o.thumb && o.thumbRect) {
    const ref = theaterImageRef(o.thumb);
    if (ref) thumbDrew = blitTheaterImage(host, ref.set, ref.img, o.thumbRect);
  }
  for (const a of o.actions ?? []) blitTheaterFormSprite(host, art, a.name, a.rect, tick);
  return drew || selDrew || thumbDrew || (o.actions?.length ?? 0) > 0;
}

/** [P6-G27] Clean styled-panel outline: a rounded path stroke when the host
 *  canvas supports paths (real staged-sprite panels never reach this lane),
 *  falling back to a plain rect stroke on path-less harness contexts. */
function strokeTheaterPanel(ctx2d, rect) {
  if (typeof ctx2d.beginPath === 'function' && typeof ctx2d.rect === 'function' && typeof ctx2d.stroke === 'function') {
    ctx2d.beginPath();
    if (typeof ctx2d.roundRect === 'function') ctx2d.roundRect(rect.x, rect.y, rect.w, rect.h, 6);
    else ctx2d.rect(rect.x, rect.y, rect.w, rect.h);
    ctx2d.stroke();
    return;
  }
  ctx2d.strokeRect(rect.x, rect.y, rect.w, rect.h);
}

function paintTheaterPanel(c, o) {
  const art = theaterArtFor(c, o.form);
  const slots = resolveTheaterPanelSlots(art, c.popFm, o.name);
  if (slots && c.host.blitSteady(slots, 1, o.rect, c.tick) === 'ready') return true;
  if (o.rect && o.transparent !== true) {
    c.host.ctx2d.fillStyle = '#1c2030';
    c.host.ctx2d.fillRect(o.rect.x, o.rect.y, o.rect.w, o.rect.h);
    c.host.ctx2d.strokeStyle = '#4a4a55';
    c.host.ctx2d.lineWidth = 2;
    strokeTheaterPanel(c.host.ctx2d, o.rect);
  }
  return true;
}

function paintTheaterCardThumb(c, o) {
  const rect = o.thumbRect ?? o.rect;
  const ref = theaterImageRef(o);
  const drew = ref ? blitTheaterImage(c.host, ref.set, ref.img, rect) : false;
  if (drew) c.bakedThumbs?.add(o);
  if (!drew) fillTheaterRect(c.host, rect, '#1d232c');
  if (!drew && o.labelRect) fillTheaterRect(c.host, o.labelRect, 'rgba(10,14,22,0.72)');
  if (o.state === 2 && o.buyRect) {
    blitTheaterFormSprite(c.host, theaterArtFor(c, o.form), 'm_sgItemBuyBtn', o.buyRect, c.tick);
  } else if (o.state === 1) {
    fillTheaterRect(c.host, o.rect, 'rgba(0,0,0,0.45)');
  }
  return drew;
}

function paintTheaterCardText(c, o) {
  const rect = o.textBgRect ?? o.rect;
  const drew = blitTheaterFormSprite(c.host, theaterArtFor(c, o.form), 'm_sprTextAreaBG', rect, c.tick);
  if (!drew) fillTheaterRect(c.host, rect, '#1d232c');
  return drew;
}

function paintTheaterCard(c, o) {
  if (o.thumb) paintTheaterCardThumb(c, o);
  else paintTheaterCardText(c, o);
  const ctx2d = c.host?.ctx2d;
  if (o.selected && o.rect && ctx2d) {
    ctx2d.strokeStyle = '#7fb2d9';
    ctx2d.lineWidth = 3;
    strokeTheaterOutline(ctx2d, o.rect);
  }
  return true;
}

function paintTheaterTabTile(c, o) {
  const art = theaterArtFor(c, o.form);
  const name = o.op === 'tab' && !o.active ? String(o.name).replace(/_Act$/, '_NoAct') : o.name;
  if (name && blitTheaterFormSprite(c.host, art, name, o.art ?? o.rect, c.tick)) return true;
  c.host.ctx2d.fillStyle = o.active === false ? '#20262e' : '#2c3a4e';
  c.host.ctx2d.fillRect(o.rect.x, o.rect.y, o.rect.w, o.rect.h);
  return true;
}

function paintTheaterBoxOp(c, o) {
  const { ctx2d } = c.host;
  if (o.op === 'scrim' && o.rect) {
    ctx2d.fillStyle = o.fill ?? 'rgba(6,9,14,0.55)';
    ctx2d.fillRect(o.rect.x, o.rect.y, o.rect.w, o.rect.h);
    return true;
  }
  if (o.op === 'panelBox' && o.rect) {
    ctx2d.fillStyle = o.fill ?? '#171b22';
    ctx2d.fillRect(o.rect.x, o.rect.y, o.rect.w, o.rect.h);
    ctx2d.strokeStyle = o.stroke ?? '#3a4356';
    ctx2d.lineWidth = 2;
    strokeTheaterPanel(ctx2d, o.rect); // [P6-G27] styled outline instead of a crude rect stroke
    return true;
  }
  if (o.op === 'keyBadge' && o.rect) {
    const art = theaterArtFor(c, o.form);
    if (c.fm?.byName?.has('m_sgPointAreaBG') || art?.byName?.has('m_sgPointAreaBG')) return true;
    ctx2d.fillStyle = '#20262e';
    ctx2d.fillRect(o.rect.x, o.rect.y, o.rect.w, o.rect.h);
    ctx2d.strokeStyle = '#7a6a3c';
    strokeTheaterPanel(ctx2d, o.rect);
    return true;
  }
  if (o.op === 'playControl' && o.rect) {
    ctx2d.fillStyle = '#242b36';
    ctx2d.fillRect(o.rect.x, o.rect.y, o.rect.w, o.rect.h);
    ctx2d.strokeStyle = '#5b6475';
    ctx2d.lineWidth = 2;
    strokeTheaterPanel(ctx2d, o.rect);
    return true;
  }
  return false;
}

function cssFromArgb(argb) {
  return `#${(argb & 0xffffff).toString(16).padStart(6, '0')}`;
}

function fillTheaterScrollbarThumb(host, o) {
  const rect = o.thumb?.rect;
  if (!rect || !(rect.w > 0) || !(rect.h > 0)) return false;
  if (!host?.ctx2d || typeof host.ctx2d.fillRect !== 'function') return false;
  host.ctx2d.fillStyle = cssFromArgb(o.thumb.argb ?? 0xff8cb7c8);
  host.ctx2d.fillRect(rect.x, rect.y, rect.w, rect.h);
  return true;
}

function paintTheaterScrollbar(c, o) {
  const art = theaterArtFor(c, o.form);
  for (const name of ['m_sprScrollbar_Top', 'm_sprScrollbar_Bottom', 'm_sgScrollBtn_Top', 'm_sgScrollBtn_Up', 'm_sgScrollBtn_Down', 'm_sgScrollBtn_Bottom']) {
    blitTheaterFormSprite(c.host, art, name, null, c.tick);
  }
  if (o.shown !== false) fillTheaterScrollbarThumb(c.host, o);
  return true;
}

function paintTheaterHScrollbar(c, o) {
  fillTheaterRect(c.host, o.rect, 'rgba(18,24,34,0.65)');
  const art = theaterArtFor(c, o.form);
  for (const name of ['m_sprScrollbar_Left', 'm_sprScrollbar_Right']) {
    blitTheaterFormSprite(c.host, art, name, null, c.tick);
  }
  fillTheaterScrollbarThumb(c.host, o);
  return true;
}

function paintTheaterSpriteOp(c, o) {
  const art = theaterArtFor(c, o.form);
  const drew = blitTheaterFormSprite(c.host, art, o.name, o.rect, c.tick, o.selected ? 3 : null);
  const isReason = o.selected && String(o.name).startsWith('m_sgReasonAreaBG');
  const hasReasonArt = c.fm?.byName?.has(o.name) || art?.byName?.has(o.name);
  if (isReason && hasReasonArt && o.rect) {
    const ctx2d = c.host?.ctx2d;
    if (ctx2d) {
      ctx2d.strokeStyle = '#e8b85a';
      ctx2d.lineWidth = 2;
      strokeTheaterOutline(ctx2d, o.rect);
    }
  }
  return drew;
}

function paintTheaterThumbOp(c, o) {
  const ref = theaterImageRef(o);
  if (!ref) return false;
  return blitTheaterImage(c.host, ref.set, ref.img, o.rect);
}

const THEATER_STAGE_FULL_RECT = Object.freeze({ x: 0, y: 0, w: 1280, h: 768 });
const THEATER_STAGE_RECT = Object.freeze({ x: 0, y: 78, w: 1280, h: 610 });
const ROP6_THEATER_PLAY_SLOTS = Object.freeze([20, 35, 50, 65, 80]);

function applyTheaterPlayCamera(c, camera) {
  if (!camera || typeof camera !== 'object') return false;
  const ctx2d = c.host?.ctx2d;
  if (!ctx2d) return false;
  const zoomPct = Number.isFinite(camera.zoom) ? camera.zoom : 100;
  const zoom = zoomPct > 0 ? zoomPct / 100 : 1;
  const ox = Number.isFinite(camera.x) ? camera.x : 0;
  const oy = Number.isFinite(camera.y) ? camera.y : 0;
  if (zoom === 1 && ox === 0 && oy === 0) return false;
  if (typeof ctx2d.save !== 'function') return false;
  ctx2d.save();
  if (typeof ctx2d.translate === 'function' && typeof ctx2d.scale === 'function') {
    ctx2d.translate(640, 384);
    ctx2d.scale(zoom, zoom);
    ctx2d.translate(-640 + ox, -384 + oy);
    return true;
  }
  if (typeof ctx2d.setTransform === 'function') {
    const sx = Number.isFinite(c.sx) ? c.sx : 1;
    const sy = Number.isFinite(c.sy) ? c.sy : 1;
    ctx2d.setTransform(sx * zoom, 0, 0, sy * zoom, sx * (640 + zoom * (ox - 640)), sy * (384 + zoom * (oy - 384)));
  }
  return true;
}

function restoreTheaterPlayCamera(c, applied) {
  if (!applied) return;
  const ctx2d = c.host?.ctx2d;
  if (typeof ctx2d?.restore === 'function') ctx2d.restore();
}

function paintTheaterPlayBackground(c, st) {
  const drawn = Boolean(c.host.paintTheaterField?.(st.bg?.mapId, st.camera, c.tick));
  if (drawn) return true;
  fillTheaterRect(c.host, THEATER_STAGE_FULL_RECT, '#161a24');
  const ref = theaterImageRef(st.bg?.thumb);
  if (ref) blitTheaterImage(c.host, ref.set, ref.img, THEATER_STAGE_FULL_RECT);
  if (st.bg?.overlaySet > 0) blitTheaterImage(c.host, st.bg.overlaySet, st.bg.overlayImg ?? 0, THEATER_STAGE_FULL_RECT);
  return false;
}

function paintTheaterPlayChar(c, ch) {
  const ref = theaterImageRef(ch);
  if (!ref) return false;
  const pct = ROP6_THEATER_PLAY_SLOTS[ch.slot] ?? 50;
  const centerX = Math.round((1280 * pct) / 100);
  const w = Number.isFinite(ch.w) ? ch.w : 260;
  const h = Number.isFinite(ch.h) ? ch.h : 420;
  const rect = { x: Math.round(centerX - w / 2), y: 688 - h, w, h };
  return blitTheaterImage(c.host, ref.set, ref.img, rect);
}

function paintTheaterPlayCharacters(c, st) {
  const drawn = Boolean(c.host.paintTheaterPortraits?.(st.chars, c.tick));
  if (drawn) return true;
  if (!st.chars?.length) return false;
  let any = false;
  for (const ch of st.chars) {
    if (ch && paintTheaterPlayChar(c, ch)) any = true;
  }
  return any;
}

function theaterFadeFill(fade) {
  const alpha = Number.isFinite(fade?.alpha) ? Math.max(0, Math.min(1, fade.alpha)) : 0;
  if (!(alpha > 0)) return null;
  if (typeof fade.css === 'string') return fade.css;
  if (typeof fade.fill === 'string') return fade.fill;
  const rgb = Array.isArray(fade.color) ? fade.color : (Array.isArray(fade.rgb) ? fade.rgb : null);
  if (rgb) return `rgba(${rgb[0] ?? 0},${rgb[1] ?? 0},${rgb[2] ?? 0},${alpha})`;
  if (Number.isInteger(fade.argb)) {
    return `rgba(${(fade.argb >> 16) & 255},${(fade.argb >> 8) & 255},${fade.argb & 255},${alpha})`;
  }
  const r = Number.isFinite(fade.r) ? fade.r : 0;
  const g = Number.isFinite(fade.g) ? fade.g : 0;
  const b = Number.isFinite(fade.b) ? fade.b : 0;
  return `rgba(${r},${g},${b},${alpha})`;
}

function paintTheaterPlayFade(host, st) {
  const fill = theaterFadeFill(st.fade);
  if (!fill) return false;
  return fillTheaterRect(host, THEATER_STAGE_RECT, fill);
}

function paintTheaterPlayFx(c, st) {
  const fx = st.fx ?? {};
  if (fx.gray) fillTheaterRect(c.host, THEATER_STAGE_RECT, 'rgba(128,128,128,0.32)');
  if (fx.negative) fillTheaterRect(c.host, THEATER_STAGE_RECT, 'rgba(255,255,255,0.16)');
  if (fx.flashback) fillTheaterRect(c.host, THEATER_STAGE_RECT, 'rgba(255,214,150,0.20)');
  if (st.cover === true || st.cover?.active || fx.frame) {
    fillTheaterRect(c.host, { x: 0, y: 0, w: 1280, h: 78 }, '#000000');
    fillTheaterRect(c.host, { x: 0, y: 690, w: 1280, h: 78 }, '#000000');
  }
  paintTheaterPlayFade(c.host, st);
}

function paintTheaterPlate(host, rect, fill) {
  fillTheaterRect(host, rect, fill);
  const ctx2d = host?.ctx2d;
  if (!ctx2d) return;
  ctx2d.strokeStyle = '#607288';
  ctx2d.lineWidth = 2;
  strokeTheaterOutline(ctx2d, rect);
}

function paintTheaterPlayBackdrop(host, st) {
  if (st.talk) {
    paintTheaterPlate(host, { x: 40, y: 500, w: 1200, h: 174 }, 'rgba(12,16,26,0.88)');
    if (st.talk.speakerName) paintTheaterPlate(host, { x: 56, y: 468, w: 260, h: 42 }, 'rgba(12,16,26,0.88)');
    return;
  }
  if (st.mono) paintTheaterPlate(host, { x: 180, y: 210, w: 920, h: 200 }, 'rgba(10,14,22,0.86)');
}

function paintTheaterPlayStage(c, o) {
  const st = o?.stage;
  if (!st) {
    fillTheaterRect(c.host, THEATER_STAGE_FULL_RECT, '#101018');
    return true;
  }
  const applied = applyTheaterPlayCamera(c, st.camera);
  paintTheaterPlayBackground(c, st);
  paintTheaterPlayCharacters(c, st);
  restoreTheaterPlayCamera(c, applied);
  paintTheaterPlayFx(c, st);
  paintTheaterPlayBackdrop(c.host, st);
  return true;
}

function drawTheaterPlayStageText(host, o) {
  const st = o?.stage;
  if (!st) return false;
  if (st.talk) {
    let drew = false;
    if (st.talk.speakerName) {
      drawTheaterText(host, st.talk.speakerName, 72, 489, 236, { align: 'left', size: 22, fillNum: 0xffe8c870, fillCss: '#e8c870' });
      drew = true;
    }
    if (st.talk.text) {
      drawTheaterText(host, st.talk.text, 72, 578, 1136, { align: 'left', size: st.talk.size || 26 });
      drew = true;
    }
    return drew;
  }
  if (st.mono?.text) {
    drawTheaterText(host, st.mono.text, 640, 310, 860, { align: 'center', size: 28 });
    return true;
  }
  return false;
}

function paintTheaterOpSprite(c, o) {
  const { host, tick } = c;
  if (paintTheaterBoxOp(c, o)) return true;
  if (o.op === 'row' && o.rect) return paintTheaterRow(c, o);
  if (o.op === 'storyName') {
    const art = theaterArtFor(c, o.form);
    const drew = blitTheaterFormSprite(host, art, 'm_sgStoryNameItem_Skin', null, tick);
    blitTheaterFormSprite(host, art, 'm_sgStoryNameItem_EditBtn', o.editRect ?? null, tick);
    return drew;
  }
  if (o.op === 'slotBuy') {
    const art = theaterArtFor(c, o.form);
    blitTheaterFormSprite(host, art, 'm_sgSlotBuyBtn', null, tick);
    blitTheaterFormSprite(host, art, 'm_sprCashIcon', null, tick);
    return blitTheaterFormSprite(host, art, 'm_sprSlotBuyMark', null, tick);
  }
  if (o.op === 'testPlay') {
    return blitTheaterFormSprite(host, theaterArtFor(c, o.form), 'm_sgTestPlayBtn', o.hitRect ?? o.full ?? o.rect, tick);
  }
  if (o.op === 'scrollbar') return paintTheaterScrollbar(c, o);
  if (o.op === 'hscrollbar') return paintTheaterHScrollbar(c, o);
  if (o.op === 'thumb' && o.rect) return paintTheaterThumbOp(c, o);
  if (o.op === 'playStage') return paintTheaterPlayStage(c, o);
  if (o.op === 'panel' && o.rect) return paintTheaterPanel(c, o);
  if (o.op === 'sprite' && o.rect) return paintTheaterSpriteOp(c, o);
  if (o.op === 'tab' || o.op === 'tile') return paintTheaterTabTile(c, o);
  if (o.op === 'pickCard') return paintTheaterCard(c, o);
  return false;
}

function paintTheaterOpsLoop(c, ops) {
  const { ctx2d } = c.host;
  let ink = 0;
  for (const o of ops) {
    if (!o) continue;
    if (paintTheaterOpSprite(c, o)) ink += 1;
    else if (o.op === 'row' && o.rect) {
      ctx2d.fillStyle = o.selected ? '#3a5a8c' : '#232330';
      ctx2d.fillRect(o.rect.x, o.rect.y, o.rect.w, o.rect.h);
      ink += 1;
    }
  }
  return ink;
}

function drawTheaterRowText(host, o) {
  const idxR = o.indexRect ?? o.rect;
  const titleR = o.titleRect ?? o.rect;
  const subR = o.subRect ?? null;
  if (o.index) drawTheaterText(host, o.index, idxR.x + idxR.w - 8, idxR.y + (idxR.h >> 1), Math.max(0, idxR.w - 16), { align: 'right', size: 22 });
  if (o.title) drawTheaterText(host, o.title, titleR.x + 8, titleR.y + (titleR.h >> 1), Math.max(0, titleR.w - 16), { size: 24 });
  if (o.sub && subR) drawTheaterText(host, o.sub, subR.x + 8, subR.y + (subR.h >> 1), Math.max(0, subR.w - 16), { size: 20, fillNum: 0xffc8c8d4, fillCss: '#c8c8d4' });
}

function drawTheaterSlotText(host, o) {
  if (!o.rect || !o.text) return false;
  const r = o.rect;
  // [P6-UI-14] Right-aligned counters anchor at the rect's right edge; the
  // old left-edge x pushed `0/100` / `0/500` half a box into the clip.
  const slotOpts = o.op === 'slot'
    ? { align: 'right', size: 22, fillNum: 0xff1c2026, fillCss: '#1c2026' }
    : { align: 'right', size: 24 };
  drawTheaterText(host, o.text, r.x + r.w - 22, r.y + (r.h >> 1), Math.max(0, r.w - 30), slotOpts);
  return true;
}

function theaterAnchorX(rect, align) {
  if (align === 'center') return rect.x + (rect.w >> 1);
  if (align === 'right') return rect.x + rect.w;
  return rect.x;
}

function drawTheaterControlText(host, o, bakedThumbs) {
  if (o.op === 'text' && o.rect && o.text) {
    const align = o.align ?? 'left';
    drawTheaterText(host, o.text, theaterAnchorX(o.rect, align), o.rect.y + (o.rect.h >> 1), o.rect.w, {
      align, size: o.size ?? 24, fillNum: o.fillNum, fillCss: o.fillCss,
    });
    return true;
  }
  if ((o.op === 'tab' || o.op === 'tile' || (o.op === 'pickCard' && !bakedThumbs?.has(o))) && o.rect && o.label) {
    const lr = o.labelRect ?? o.rect;
    drawTheaterText(host, o.label, lr.x + (lr.w >> 1), lr.y + (lr.h >> 1), lr.w, { align: 'center', size: o.op === 'tab' ? 22 : 20 });
    return true;
  }
  if (o.op === 'keyBadge' && o.rect) {
    const r = o.textRect ?? o.rect;
    drawTheaterText(host, String(o.count ?? 0), r.x + r.w - 8, r.y + (r.h >> 1), Math.max(0, r.w - 16), {
      align: 'right', size: 22, fillNum: 0xfff4f6fa, fillCss: '#f4f6fa',
    });
    return true;
  }
  if (o.op === 'playControl' && o.rect) {
    const lr = o.labelRect ?? o.rect;
    drawTheaterText(host, `${o.icon ?? ''} ${o.label ?? ''}`.trim(), lr.x + (lr.w >> 1), lr.y + (lr.h >> 1), lr.w, { align: 'center', size: 22 });
    return true;
  }
  return false;
}

function drawTheaterOpsTextLoop(host, ops, bakedThumbs) {
  let ink = 0;
  for (const o of ops) {
    if (!o) continue;
    if (o.op === 'playStage') {
      if (drawTheaterPlayStageText(host, o)) ink += 1;
      continue;
    }
    if (o.op === 'header' && o.rect && o.text) {
      drawTheaterText(host, o.text, o.rect.x + 12, o.rect.y + (o.rect.h >> 1), Math.max(0, o.rect.w - 24), {
        align: 'left', size: 22, fillNum: 0xff1c2026, fillCss: '#1c2026',
      });
      ink += 1;
      continue;
    }
    if (o.op === 'row' && o.rect) {
      drawTheaterRowText(host, o);
      ink += 1;
    } else if (o.op === 'storyName' && o.rect && o.text) {
      drawTheaterText(host, o.text, o.rect.x + 8, o.rect.y + (o.rect.h >> 1), Math.max(0, o.rect.w - 16), { size: 24 });
      ink += 1;
    } else if ((o.op === 'slot' || o.op === 'selcount') && drawTheaterSlotText(host, o)) {
      ink += 1;
    } else if (drawTheaterControlText(host, o, bakedThumbs)) {
      ink += 1;
    }
  }
  return ink;
}

function drawTheaterHeaderLabel(host, fm, state) {
  const id = state?.screen;
  if (id === 51) return 0;
  const r = fm.byName.get('m_pnlTopBar_TitleText')?.rect
    ?? fm.byName.get('m_pnlTopBannerArea')?.rect
    ?? fm.byName.get('m_pnlTitleArea')?.rect;
  if (!r) return 0;
  const title = rop6TheaterTitle(state, id);
  if (!title) return 0;
  // [P6-UI-14] The top-left `<` back arrow owns x < 96: never stamp the
  // banner title over it (form 46's banner rect starts at -2). Form 46's
  // cream banner needs the dark charcoal ink to stay legible.
  drawTheaterText(host, title, Math.max(104, r.x), r.y + (r.h >> 1), r.w, { align: 'left', size: 28, ...(id === 46 ? { fill: 0xff1c2026 } : {}) });
  return 1;
}

const ROP6_THEATER_BAR54_X = Object.freeze([512, -1, 224, 433, 641, 849, 1057]);

function drawTheaterFallbackChrome(host, state) {
  const id = state?.screen;
  if (id === 55 || id === 56 || id === 'play' || id === 47) return 0;
  let ink = 0;
  // [P6-UI-14] The header title always clears the top-left `<` back arrow.
  const titleRect = { x: 104, y: 14, w: 1045, h: 45 };
  if (id !== 51) {
    const title = rop6TheaterTitle(state, id);
    if (title) {
      drawTheaterText(host, title, Math.max(104, titleRect.x), titleRect.y + (titleRect.h >> 1), titleRect.w, { align: 'left', size: 28 });
      ink += 1;
    }
  }
  if (id === 54 && !state.editMode) {
    ROP6_THEATER_BAR54.forEach((C, i) => {
      drawTheaterText(host, C.label, ROP6_THEATER_BAR54_X[i] + (252 >> 1), 691 + 77 / 2, 252, { align: 'center', size: 20 });
    });
    ink += ROP6_THEATER_BAR54.length;
  }
  return ink;
}

function drawTheaterChromeLabels(host, fm, state) {
  if (!fm) return drawTheaterFallbackChrome(host, state);
  const id = state?.screen;
  if (id === 55 || id === 56 || id === 'play' || id === 47) return 0;
  const ink = drawTheaterHeaderLabel(host, fm, state);
  // Form 46's tabs / Form 49's 결정 are baked into the native sprites: no
  // duplicate labels are stamped across them.
  return ink;
}

/** Paint Theater screens (Forms 43..56 + Play) with anchored form sprites &
 *  `host.drawText`. No debug/telemetry strings are ever emitted. */
export function rop6PaintTheaterArt(host, { state, ops, tick }) {
  const screen = state?.screen;
  const backdropId = screen === 55 || screen === 56 ? 54 : screen;
  const fm = fetchTheaterFormArt(host, screen);
  const backdrop = backdropId === screen ? fm : fetchTheaterFormArt(host, backdropId);
  const popFm = fetchTheaterFormArt(host, state?.popup?.form);
  const { ctx2d, canvas } = host;
  const sx = canvas.width / ROP6_DESIGN_W;
  const sy = canvas.height / ROP6_DESIGN_H;
  ctx2d.save();
  ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
  ctx2d.fillStyle = '#101018';
  ctx2d.fillRect(0, 0, ROP6_DESIGN_W, ROP6_DESIGN_H);
  paintTheaterChrome(host, backdrop, tick, state);
  const bakedThumbs = new Set();
  const c = { host, fm, popFm, screen, tick, sx, sy, art: new Map(), bakedThumbs };
  const spriteInk = paintTheaterOpsLoop(c, ops);
  ctx2d.restore();
  const chromeInk = drawTheaterChromeLabels(host, backdrop, state);
  const textInk = drawTheaterOpsTextLoop(host, ops, bakedThumbs);
  return 1 + spriteInk + chromeInk + textInk;
}
