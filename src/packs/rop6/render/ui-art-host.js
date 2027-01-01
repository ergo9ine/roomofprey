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
import { planRoP6Frame, paintRoP6FramePlanned, withRoP6Clip } from './frame.js';
import { roP6CutAtTick, rop6CutPeriodTicks, rop6SettledSteady, rop6SlotCuts } from './spritestate.js';
import { rop6AdjustFormTree } from '../ui/summary.js';
import { rop6UiFormElements } from '../ui/binder.js';
import { ROP6_CONTAINER_KINDS } from '../ui/forms.js';
import { rop6FormDrawClip } from '../ui/form-tree.js';
import { createRop6TreePainter } from './tree-painter.js';
import { roP6TalkextrasCell, ROP6_TALK_CELLS } from '../ui/talk-extras.js';
import { hudPaintOps, hudTimerOps, rop6PassFaceRef } from './hud-paint.js';
import { invenPaintOps, rop6InvenFadeAlpha } from './inventory-painter.js';
import { ROP6_OPT_TAB_OFFSETS, ROP6_OPT_TAB_SPRITES } from './options-paint.js';
import { ROP6_EP_ARROWS, ROP6_EP_OVERVIEW_TWINS, ROP6_EP_LIST_AREA, ROP6_EP_TABS, rop6EpHeaderText, rop6EpisodeOverviewAchievementLine, rop6EpisodePercentage, rop6EpisodeTextBackingOps } from '../ui/screens.js';
import { ROP6_OPTION_TABS } from '../ui/options.js';
import { roP6TheaterBarTwinLive } from '../ui/theater.js';
import { rop6TheaterTitle, ROP6_THEATER_THUMB_ARGB } from './theater-paint.js';
import { rop6TalkSkipLabelOps, rop6SwapRgbChannels } from './talk-extras-painter.js';

const ROP6_DESIGN_W = 1280;
const ROP6_DESIGN_H = 768;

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
const dataImageIds = new WeakMap();
const UI_ART_TREE_PAINTER = createRop6TreePainter();
const prefetchPainters = new WeakMap();

/**
 * Distinct non-negative integer part images across every cut of one
 * sprite data, cached per sprite-data object.
 * @param {any} parsed
 * @param {any} sd
 * @returns {number[]}
 */
function distinctDataImageIds(parsed, sd) {
  const cached = dataImageIds.get(sd);
  if (cached) return cached;
  const seen = new Set();
  for (const c of sd.cuts ?? []) {
    const fr = parsed.frames?.[c?.frame];
    if (!fr || !Array.isArray(fr.parts)) continue;
    for (const p of fr.parts) {
      if (Number.isInteger(p?.image) && p.image >= 0) seen.add(p.image);
    }
  }
  const ids = [...seen];
  dataImageIds.set(sd, ids);
  return ids;
}

function prefetchDataImages(host, parsed, sd) {
  const imageSet = parsed.header.imageSetNo;
  // Ensure every cut on each draw so the frame image cache keeps the
  // whole animation pinned and re-warms images evicted since last draw.
  for (const imgIdx of distinctDataImageIds(parsed, sd)) host.ensureImage(imageSet, imgIdx);
}

/** [P1-13] Blit state for a cached form cell: kind-3 single sprites
 *  resolve at state 0, kind-4 SpriteGroups at the rest state 1. */
function rop6FormCellState(art, name) {
  return art?.byName.get(name)?.kind === 3 ? 0 : 1;
}

/**
 * Parsed-set lookup for the settle helper over the host's sprite cache
 * (sync-ready lanes; a loading set yields no slot cuts, so the settle
 * keeps the driver's requested state at the full tick).
 * @param {any} host
 * @returns {(setNo: number) => any}
 */
function rop6ParsedFor(host) {
  return (setNo) => {
    const rec = typeof host?.ensureSprite === 'function' ? host.ensureSprite(setNo) : null;
    return rec && rec.st === 'ready' ? rec.parsed : null;
  };
}

/**
 * Steady blit with genuine state-0 -> state-1 settle
 * (`cflUiSpriteGroup::ProcessTick @0x246e14`): the settled (state, tick)
 * pair from `rop6SettledSteady` rides the host blit, and `clip` (the
 * control/panel rect) rides the canvas clip. Returns the host result.
 * @param {any} host
 * @param {any} slots record slot pairs.
 * @param {number} state driver-held state.
 * @param {any} origin blit origin/rect (host resolves x/y).
 * @param {number} tick guest ticks since the form went live.
 * @param {any} [clip] panel/control clip rect.
 * @returns {string}
 */
function blitSettled(host, slots, state, origin, tick, clip = null) {
  if (typeof host?.blitSteady !== 'function') return 'loading';
  const settled = rop6SettledSteady(slots, state, tick, rop6ParsedFor(host));
  if (!settled.slot) return 'refused:rop6-spritestate-none-slot';
  return withRoP6Clip(host.ctx2d, clip, () => host.blitSteady(slots, settled.state, origin, settled.tick));
}

/**
 * Steady blit at the driver-held state with NO settle conversion for
 * lanes whose driver re-asserts the state every frame. The full guest
 * tick rides and `clip` still applies.
 * @param {any} host
 * @param {any} slots record slot pairs.
 * @param {number} state driver-held state.
 * @param {any} origin blit origin/rect.
 * @param {number} tick guest ticks.
 * @param {any} [clip] panel/control clip rect.
 * @returns {string}
 */
function blitHeldState(host, slots, state, origin, tick, clip = null) {
  if (typeof host?.blitSteady !== 'function') return 'loading';
  return withRoP6Clip(host.ctx2d, clip, () => host.blitSteady(slots, state, origin, tick));
}

/** Parse and cache a form's elements, anchored rects, and kind-4 slot tables. */
export function rop6CachedFormArt(formRec, infoBytes) {
  if (!formRec || formRec.st !== 'ready' || !formRec.form || !formRec.bytes || !infoBytes) return null;
  const cached = formCache.get(formRec.form);
  if (cached && cached.info === infoBytes && cached.bytes === formRec.bytes) return cached;
  const byName = new Map();
  const slotsByName = new Map();
  const slotsByOff = new Map();
  const clipByOff = new Map();
  const adj = new Map();
  let tree = null;
  try {
    tree = UI_ART_TREE_PAINTER.ensureTree(formRec.form, { formBytes: formRec.bytes, infoBytes });
  } catch { /* expected: unreadable form falls back cleanly */ }
  if (tree) {
    // Native container draw pushes the inherited clip through container ancestors only.
    // The shared form-tree helper keeps cached rows aligned with sprite ops.
    const viewportClip = { x: 0, y: 0, w: ROP6_DESIGN_W, h: ROP6_DESIGN_H };
    const walk = (node, ancestorClip, isRoot) => {
      const rect = { x: node.rect.x, y: node.rect.y, w: node.rect.w, h: node.rect.h };
      adj.set(node.offset, { ...rect });
      const inheritedClip = ancestorClip ?? viewportClip;
      const clipRect = rop6FormDrawClip(node.kind, rect, inheritedClip);
      clipByOff.set(node.offset, { ...clipRect });
      if (node.name) {
        byName.set(node.name, {
          offset: node.offset,
          name: node.name,
          kind: node.kind,
          idWord: node.idWord,
          rect: { ...rect },
          regIndex: node.regIndex,
          clipRect: { ...clipRect },
          parentClip: isRoot ? null : { ...inheritedClip },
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
      const isContainer = Object.prototype.hasOwnProperty.call(ROP6_CONTAINER_KINDS, node.kind);
      const childClip = isContainer ? clipRect : inheritedClip;
      for (const child of node.children) walk(child, childClip, false);
    };
    for (const root of formRec.form.children ?? []) {
      const node = tree.nodeByOffset(root.offset);
      if (node) walk(node, null, true);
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
      byName.set(el.name, { offset: el.offset, name: el.name, kind: el.kind, idWord: 0, rect: r, regIndex: null, parentClip: null });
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
    clipByOff,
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
  // Genuine settle (ProcessTick @0x246e14): when the caller names the
  // record slots + driver state, the settled (set, data, cut) at the
  // remaining tick wins over the raw (set, data, tick) triple.
  let effSet = spec.set;
  let effData = Number.isInteger(spec.data) && spec.data >= 0 ? spec.data : 0;
  let effCut = Number.isInteger(spec.cutIdx) ? spec.cutIdx : null;
  let effTick = Number.isInteger(spec.tick) && spec.tick >= 0 ? spec.tick : 0;
  if (Array.isArray(spec.slots) && spec.slots.length > 0 && effCut === null) {
    const settled = rop6SettledSteady(spec.slots, Number.isInteger(spec.state) ? spec.state : 1, effTick, rop6ParsedFor(host));
    if (settled.slot) {
      effSet = settled.slot.set;
      effData = settled.slot.data;
      effCut = settled.cutIdx;
      effTick = settled.tick;
    }
  }
  const rec = host.ensureSprite(effSet);
  if (!rec || rec.st !== 'ready' || !rec.parsed) return null;
  const parsed = rec.parsed;
  const sd = parsed.spriteDatas[effData];
  if (!sd || !sd.cuts || !sd.cuts.length) return null;
  prefetchDataImages(host, parsed, sd);
  const cutIdx = effCut !== null
    ? Math.max(0, Math.min(sd.cuts.length - 1, effCut))
    : roP6CutAtTick(sd.cuts, effTick);
  const cutFrame = parsed.frames[sd.cuts[cutIdx].frame];
  if (!cutFrame || !cutFrame.parts || !cutFrame.parts.length) return null;
  return { parsed, sd, dataIdx: effData, cutIdx, cutFrame, set: effSet };
}

/**
 * Bounds of one cut when every part image is ready, else null.
 * Missing/empty frames are never ready candidates.
 * @param {any} host
 * @param {any} parsed
 * @param {any} sd
 * @param {number} idx
 * @returns {any}
 */
function readyCutBounds(host, parsed, sd, idx) {
  const frame = parsed.frames[sd.cuts[idx]?.frame];
  if (!frame?.parts?.length) return null;
  const bounds = measureCutParts(frame, parsed.header.imageSetNo, host);
  return bounds.allReady ? bounds : null;
}

function resolveReadyCut(host, resolved) {
  const { parsed, sd, cutIdx } = resolved;
  const bounds = readyCutBounds(host, parsed, sd, cutIdx);
  if (bounds) return { cutIdx, bounds };
  for (let i = cutIdx - 1; i >= 0; i -= 1) {
    const fbBounds = readyCutBounds(host, parsed, sd, i);
    if (fbBounds) return { cutIdx: i, bounds: fbBounds };
  }
  for (let i = cutIdx + 1; i < sd.cuts.length; i += 1) {
    const fbBounds = readyCutBounds(host, parsed, sd, i);
    if (fbBounds) return { cutIdx: i, bounds: fbBounds };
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
  const { dataIdx } = resolved;
  const effSet = Number.isInteger(resolved.set) ? resolved.set : spec.set;
  const { ox, oy } = computeSpriteOrigin(spec, ready.bounds);
  const plan = planRoP6Frame({
    slots: [{ set: effSet, data: dataIdx }],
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
  // Frame/part links already applied canonically by describeRoP6Frame
  // inside planRoP6Frame; never re-apply them here.
  const pctx = host.paintCtx();
  const prevAlpha = host.ctx2d.globalAlpha;
  if (Number.isFinite(spec.alpha) && spec.alpha >= 0 && spec.alpha < 1) {
    pctx.globalAlpha = prevAlpha * spec.alpha;
  }
  try {
    return paintRoP6FramePlanned(pctx, plan, {
      clip: spec.clip ?? null,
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

/** Native MainMenu `UIHelper_ImageBanner::Init` default fallback images
 *  (blitted while the async web banner is still loading or offline). */
export const ROP6_MAINMENU_BANNER_DEFAULTS = Object.freeze({
  0: Object.freeze({ set: 301, img: 6 }),
  1: Object.freeze({ set: 302, img: 6 }),
  2: Object.freeze({ set: 303, img: 7 }),
});

const ROP6_MAINMENU_BANNER_DEFAULTS_BY_REL = Object.freeze({
  'banners/epi_0.png': ROP6_MAINMENU_BANNER_DEFAULTS[0],
  'banners/shop_0.png': ROP6_MAINMENU_BANNER_DEFAULTS[1],
  'banners/movie_0.png': ROP6_MAINMENU_BANNER_DEFAULTS[2],
});

/**
 * Extract ready pixel dimensions from a browser `Image` or host-supplied
 * banner surface (`{ naturalWidth/Height }`, `{ width/height }`, or `{ w/h }`).
 * Returns null when incomplete or zero-sized.
 * @param {any} img
 * @returns {{ iw: number, ih: number } | null}
 */
function bannerImageDims(img) {
  if (!img || typeof img !== 'object' || img.complete === false) return null;
  const iw = Number(img.naturalWidth ?? img.width ?? img.w);
  const ih = Number(img.naturalHeight ?? img.height ?? img.h);
  if (!(iw > 0) || !(ih > 0)) return null;
  return { iw, ih };
}

/**
 * Browser `Image` cache lane for staged APK banners (`assets6/banners/<name>.png`).
 * @param {string} rel
 * @returns {any}
 */
function loadBannerImageFromBrowser(rel) {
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

/**
 * Load/cache one staged APK banner (`banners/<name>.png`) through an optional
 * host loader seam (`loader(rel)`) or the browser `Image` cache.
 * Browser-safe: no `loader` and no `Image` constructor (headless/unit) -> null.
 * The browser URL is always relative `'assets6/' + rel` (never root-absolute).
 * A failed browser URL is latched and never retried per frame; the image is
 * returned only once ready (`complete !== false` and positive dimensions).
 * @param {string} rel
 * @param {((rel: string) => any) | null} [loader]
 * @returns {any}
 */
export function rop6GetBannerImage(rel, loader = null) {
  if (typeof rel !== 'string' || !rel || rel.startsWith('/')) return null;
  if (typeof loader === 'function') {
    try {
      const loaded = loader(rel);
      return bannerImageDims(loaded) ? loaded : null;
    } catch { /* expected: a failing host banner loader falls back to the native default image */ return null; }
  }
  return loadBannerImageFromBrowser(rel);
}

/**
 * Resolve the native default `(set, img)` fallback for a MainMenu banner slot.
 * @param {any} banner
 * @returns {{ set: number, img: number } | null}
 */
function resolveBannerDefaultRef(banner) {
  if (Number.isInteger(banner?.idx) && Object.hasOwn(ROP6_MAINMENU_BANNER_DEFAULTS, banner.idx)) {
    return ROP6_MAINMENU_BANNER_DEFAULTS[banner.idx];
  }
  if (typeof banner?.rel === 'string' && Object.hasOwn(ROP6_MAINMENU_BANNER_DEFAULTS_BY_REL, banner.rel)) {
    return ROP6_MAINMENU_BANNER_DEFAULTS_BY_REL[banner.rel];
  }
  return null;
}

/**
 * Blit one ready web banner surface unscaled (`s = min(1, w/iw, h/ih)`) at the
 * banner panel's top-left corner under the native panel clip.
 * @param {any} host
 * @param {any} img
 * @param {{ iw: number, ih: number }} dims
 * @param {{ x: number, y: number, w: number, h: number }} rect
 * @returns {number}
 */
function blitWebBannerImage(host, img, dims, rect) {
  const target = img.rgba && typeof host.paintCtx === 'function' ? host.paintCtx() : host.ctx2d;
  if (!target || typeof target.drawImage !== 'function') return 0;
  const s = Math.min(1, rect.w / dims.iw, rect.h / dims.ih);
  const dw = Math.max(1, Math.round(dims.iw * s));
  const dh = Math.max(1, Math.round(dims.ih * s));
  const dx = Math.round(rect.x);
  const dy = Math.round(rect.y);
  return withRoP6Clip(host.ctx2d, rect, () => {
    try {
      target.drawImage(img, dx, dy, dw, dh);
    } catch { /* expected: an incomplete/hostile image draws nothing this frame */ return 0; }
    return Math.max(1, Math.round(dw * dh));
  });
}

/**
 * Draw one MainMenu banner (`UIHelper_ImageBanner::Draw` 1-blit lane): blits
 * the loaded web banner PNG when ready (via `host.loadBannerImage` or browser
 * `Image`), or falls back to the native `UIHelper_ImageBanner::Init` default
 * image (`301/6`, `302/6`, `303/7`) while offline/loading, clipped to `rect`.
 * @param {any} host
 * @param {any} banner
 * @returns {number}
 */
function drawMainMenuBanner(host, banner) {
  const rect = banner?.rect;
  if (!rect || !(rect.w > 0) || !(rect.h > 0) || !host?.ctx2d) return 0;
  const loader = typeof host.loadBannerImage === 'function' ? host.loadBannerImage : null;
  const img = banner?.rel ? rop6GetBannerImage(banner.rel, loader) : null;
  const dims = bannerImageDims(img);
  if (dims) return blitWebBannerImage(host, img, dims, rect);
  const fallback = resolveBannerDefaultRef(banner);
  if (!fallback || typeof host.ensureImage !== 'function' || typeof host.paintCtx !== 'function') return 0;
  return withRoP6Clip(host.ctx2d, rect, () => (
    rop6BlitImage(host, fallback.set, fallback.img, { x: Math.round(rect.x), y: Math.round(rect.y) })
  ));
}

/** Build the `drawSprite` bridge passed to `paintRoP6MainMenu`. */
export function rop6CreateMainMenuArtBridge(host, tick) {
  return {
    get: () => null,
    drawBanner: (banner) => drawMainMenuBanner(host, banner),
    drawImageNumber: (spec) => {
      // CashPointViewer digit images (image set from the spec): one
      // glyph image per digit, right-aligned at the panel's right edge
      // (the device DrawImageNumber anchor), clipped by nothing extra.
      if (!host || !spec || !spec.rect) return 0;
      const set = Number.isInteger(spec.set) ? spec.set : 112;
      const baseImg = Number.isInteger(spec.baseImg) ? spec.baseImg : 2;
      const digits = String(spec.str ?? '').replace(/\D/g, '') || '0';
      let x = (spec.rect.x | 0) + (spec.rect.w | 0);
      let px = 0;
      for (let i = digits.length - 1; i >= 0; i -= 1) {
        const img = baseImg + Number(digits[i]);
        const rec = typeof host.ensureImage === 'function' ? host.ensureImage(set, img) : null;
        const w = rec?.im?.w ?? 15;
        x -= w;
        px += rop6BlitImage(host, set, img, { x, y: spec.rect.y | 0 });
      }
      return px;
    },
    drawSprite: (spec) => {
      const rect = spec.rect || { x: 0, y: 0, w: 0, h: 0 };
      // Genuine settle + panel clip: the painter names the Form-25 control
      // (`spec.name`) and its touch/panel clip; the record slots settle the
      // steady cut at the remaining tick (ProcessTick @0x246e14). Named
      // controls ride the host's steady blit lane (tagged sprite parts,
      // never the planned-lane image fallback).
      const cached25 = spec.name ? rop6SafeCachedFormArt(host, 24) : null;
      const slots = cached25?.slotsByName.get(spec.name) ?? null;
      // Device container clip: the named control's panel ancestor (e.g.
      // point-buy crops to its [909,701,66,67] element panel, postbox to
      // [10,700,208,68]) — the painter's touch rect only where the tree
      // carries no panel ancestor for the named control.
      const clip = (spec.name ? formParentPanelClip(cached25, spec.name) : null)
        ?? spec.clip ?? cached25?.byName.get(spec.name)?.clipRect ?? null;
      if (slots && typeof host.blitSteady === 'function') {
        if (blitSettled(host, slots, 1, rect, tick, clip) === 'ready') {
          return Math.max(1, (rect.w | 0) * (rect.h | 0));
        }
      }
      const drawn = rop6BlitSpriteData(host, {
        set: spec.set,
        data: spec.data ?? spec.frame ?? 0,
        x: rect.x,
        y: rect.y,
        w: rect.w,
        h: rect.h,
        centered: !!spec.centered,
        tick,
        slots,
        state: 1,
        clip,
      });
      return drawn > 0 ? Math.max(1, (rect.w | 0) * (rect.h | 0)) : 0;
    },
  };
}

function paintEpisodeListRows(host, rows, tick, sidePage = 0, listY = 0) {
  const { ctx2d, canvas } = host;
  const sx = canvas.width / ROP6_DESIGN_W;
  const sy = canvas.height / ROP6_DESIGN_H;
  ctx2d.save();
  ctx2d.beginPath();
  ctx2d.rect(ROP6_EP_LIST_AREA.x * sx, (ROP6_EP_LIST_AREA.y + listY) * sy, ROP6_EP_LIST_AREA.w * sx, ROP6_EP_LIST_AREA.h * sy);
  ctx2d.clip();
  ctx2d.setTransform(sx, 0, 0, sy, 0, listY * sy);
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
      host.drawText({ text: label, slot: 1, x: r.rect.x + 28, y: r.rect.y + listY + (r.rect.h >> 1), w: 660, align: 0x11, fill: 0xfff2f4f8 });
    } else {
      host.fallbackText(label, r.rect.x + 28, r.rect.y + listY + r.rect.h / 2, 28, '#f2f4f8', 'left');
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
    return blitSettled(host, slots, rop6FormCellState(f28, name), rect, tick, f28.byName.get(name)?.clipRect ?? rect) === 'ready';
  }
  return rop6BlitSpriteData(host, { set: 257, data: 10, x: 1109, y: 244, tick }) > 0;
}

function paintEpisodeDownButtons(host, f28, counts, tick, appearTick) {
  let ready = true;
  for (const t of ROP6_EP_OVERVIEW_TWINS) {
    if (t.kind !== 'down' || !(counts[t.page] > 0)) continue;
    const slots = f28?.slotsByName.get(t.art);
    if (!slots) { ready = false; continue; }
    const clip = f28.byName.get(t.art)?.clipRect ?? t.artRect;
    if (appearTick === null) {
      blitSettled(host, slots, 1, t.artRect, tick, clip);
      continue;
    }
    const state = rop6SettledSteady(slots, 1, appearTick, rop6ParsedFor(host));
    const result = blitHeldState(host, slots, state.state, t.artRect, state.tick, clip);
    if (result !== 'ready' || state.state === 0) ready = false;
  }
  return ready;
}

function paintEpisodeTabs(host, { counts, sidePage, scState, tick, listY }) {
  for (const t of ROP6_EP_TABS) {
    if (!(counts[t.page] > 0)) continue;
    if (sidePage !== 0 && t.page === 0) continue; // the full Main label below occupies this twin
    const cur = t.page === sidePage;
    const r = cur ? t.actRect : t.noactRect;
    const pair = ROP6_EP_TAB_SPRITES[t.page];
    const sp = cur ? pair.act : pair.noact;
    rop6BlitSpriteData(host, { set: sp.set, data: sp.data, x: r.x, y: r.y, tick });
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
  // label sits inside the page-0 Up twin to return to the main list.
  if (sidePage !== 0 && counts[0] > 0) {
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
        host.drawText({ text: '본편', slot: 0, x: r.x + (r.w >> 1), y: r.y + listY + (r.h >> 1), w: r.w, align: 0x12, fill: 0xffe8f2ff });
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

/** One Form-28 chrome sprite through the steady lane (tagged sprite
 *  parts under its control clip). Named controls resolve their record
 *  slots + anchored rect from the cached form art; the explicit
 *  `(set, data)` lane is the cold fallback.
 *  The optional fallback rect preserves the cold origin.
 * @param {any} spec */
function paintEpisodeChromeSprite(host, f28, name, spec) {
  const { set, data, tick, fallbackRect = null } = spec;
  const slots = name ? f28?.slotsByName.get(name) : null;
  const rect = name ? f28?.byName.get(name)?.rect : null;
  // Device container clip: the immediate panel ancestor ∩ viewport
  // (e.g. the voice-buy panel h81 crops differently than the h67
  // control rect).
  const clip = (name ? formParentPanelClip(f28, name) : null) ?? rect;
  if (slots && rect && typeof host.blitSteady === 'function') {
    return blitSettled(host, slots, 1, rect, tick, clip) === 'ready';
  }
  if (typeof host.blitSteady === 'function') {
    const origin = rect ?? fallbackRect ?? { x: 0, y: 0 };
    if (blitSettled(host, [{ set, data }], 0, origin, tick, clip) === 'ready') return true;
  }
  return rop6BlitSpriteData(host, { set, data, x: rect?.x ?? fallbackRect?.x ?? 0, y: rect?.y ?? fallbackRect?.y ?? 0, tick, clip: clip ?? null }) > 0;
}

/**
 * Paints the overview voice buy button and New mark for the selected episode.
 * Native theater EpisodeMenu::__ChangeCurrentEpisode @0x1dc6be selects the initialized suffix.
 * The Center leg sits at @0x1dc96a in that build.
 * A bare pre-init show paints only the Left button.
 * @param {any} host
 * @param {any} f28
 * @param {any} opts
 */
function paintEpisodeVoiceBuy(host, f28, opts) {
  if (opts.showList || !f28) return;
  if (!opts.scene) {
    paintEpisodeChromeSprite(host, f28, 'm_sgVoiceBuyBtn_Left', { set: 255, data: 10, tick: opts.artTick });
    return;
  }
  const suffix = opts.counts?.[0] > 0 ? 'Left' : 'Center';
  paintEpisodeChromeSprite(host, f28, `m_sgVoiceBuyBtn_${suffix}`, { set: 255, data: 10, tick: opts.artTick });
  paintEpisodeChromeSprite(host, f28, `m_sgVoiceBuy_NewMark_${suffix}`, { set: 98, data: 0, tick: opts.artTick });
}

/** Form-28 overview buttons + banner draw area (overview row-empty lane). */
function paintEpisodeOverviewButtons(host, f28, { row, rows, hasContinue, fadeAlpha, artTick }) {
  // The NewStart/continue buttons belong to a selected episode's
  // detail view; with no selected row there is nothing to start.
  if (rows.length === 0 && row) {
    paintEpisodeChromeSprite(host, f28, 'm_sgNewStartBtn', { set: 256, data: 0, tick: artTick, fallbackRect: { x: 497, y: 301 } });
    if (hasContinue) paintEpisodeChromeSprite(host, f28, 'm_sgContinueBtn', { set: 256, data: 28, tick: artTick, fallbackRect: { x: 493, y: 407 } });
  }
  // Banner draw area (m_pnlBannerDrawArea2): with no selected row the
  // banner image index stays at its bare default 0, drawn under the
  // DeltaFrame fade alpha (0 on a bare show, so the surface records
  // at alpha 0 ahead of the fade veil).
  if (rows.length === 0 && !row && typeof host.ensureImage === 'function') {
    rop6BlitImage(host, 1055, 0, {
      cx: 1104 + 88, cy: 114 + 49, scalePct: 100,
      alpha: Math.max(0, Math.min(1, (Number(fadeAlpha) || 0) / 100)),
    });
  }
}

/** THEATER uses SET_15 +4 (title) and +6 (background) for the selected
 * episode. The title plays 5 on exit, 4 on entry and loops 3. The backdrop
 * uses 3/4 on exit, 2/1 on entry and loops 0. Use the same guest ticks as
 * __EpisodeTransration and switch back on the last cut, including cold loads. */
function paintEpisodeScenePart(host, set, title, rect, tick, transition) {
  if (!Number.isInteger(set) || set < 0) return false;
  const sprite = host.ensureSprite(set);
  if (sprite?.st !== 'ready') return false;
  const resting = title ? 3 : 0;
  const outgoing = transition?.active && transition.to === 0;
  const entering = transition?.active && transition.to === 100;
  const right = transition?.dir > 0;
  let data = resting;
  let time = tick;
  if (outgoing) {
    data = title ? 5 : (right ? 3 : 4);
    time = transition.ticks;
  } else if (entering || (title && !transition?.ticks)) {
    data = title ? 4 : (right ? 2 : 1);
  }
  if (data !== resting) {
    const cuts = sprite.parsed?.spriteDatas?.[data]?.cuts;
    const duration = cuts?.length ? rop6CutPeriodTicks(cuts) : 0;
    if (time >= duration) {
      if (outgoing) return true;
      time -= duration;
      data = resting;
    }
  }
  return rop6BlitSpriteData(host, { set, data, x: rect.x, y: rect.y, clip: rect, tick: time }) > 0;
}

function paintEpisodeSummary(host, form, row, sx, sy) {
  const r = form?.byName.get('m_pnlSummaryText')?.rect;
  if (!r || !row?.summary || !host.fontReady()) return;
  // m_pnlSummaryText__OnDraw @0x1d8c8e..0x1d8cd2: SET_15 +0x10,
  // EFont centred in the panel, keeping the original line breaks.
  const clip = { x: r.x * sx, y: r.y * sy, w: r.w * sx, h: r.h * sy };
  withRoP6Clip(host.ctx2d, clip, () => host.drawText({
    text: row.summary,
    slot: 0,
    x: r.x + (r.w >> 1),
    y: r.y + (r.h >> 1),
    w: r.w,
    align: 0x12,
    fill: 0xffffffff,
    shadow: 0xff9e9485,
  }));
}

/**
 * Ready set 323 glyphs for a percentage string or null when any glyph is unavailable.
 * @param {any} host
 * @param {string} text
 * @returns {{img: number, w: number}[] | null}
 */
function episodePercentageGlyphs(host, text) {
  if (typeof host?.ensureImage !== 'function' || !text) return null;
  const glyphs = [...text].map((ch) => {
    const img = ch === '%' ? 1 : 2 + Number(ch);
    const rec = Number.isInteger(img) ? host.ensureImage(323, img) : null;
    const w = rec?.st === 'ready' ? rec.im?.w : null;
    return Number.isFinite(w) && w > 0 ? { img, w } : null;
  });
  return glyphs.every(Boolean) ? glyphs : null;
}

/**
 * Draw ready set 323 percentage glyphs right aligned in the panel rect.
 * @param {any} host
 * @param {any} r
 * @param {{img: number, w: number}[]} glyphs
 */
function paintEpisodePercentageGlyphs(host, r, glyphs) {
  const sx = host.canvas.width / ROP6_DESIGN_W;
  const sy = host.canvas.height / ROP6_DESIGN_H;
  let x = r.x + r.w - glyphs.reduce((sum, glyph) => sum + glyph.w, 0);
  const { ctx2d } = host;
  ctx2d.save();
  try {
    ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
    withRoP6Clip(ctx2d, r, () => {
      for (const glyph of glyphs) {
        rop6BlitImage(host, 323, glyph.img, { x, y: r.y });
        x += glyph.w;
      }
    });
  } finally {
    ctx2d.restore();
  }
}

function paintEpisodePercentage(host, form, row) {
  const r = form?.byName.get('m_pnlEpisodeCompRate_Text')?.rect;
  if (!r || !row) return;
  const text = rop6EpisodePercentage(row.completion);
  const glyphs = episodePercentageGlyphs(host, text);
  if (glyphs) {
    // EpisodeMenu::m_pnlEpisodeCompRate_Text__OnDraw @0x1d8c04 draws set 323 glyph images.
    paintEpisodePercentageGlyphs(host, r, glyphs);
    return;
  }
  const x = r.x + r.w, y = r.y + (r.h >> 1);
  if (host.fontReady()) host.drawText({ text, slot: 1, x, y, w: r.w, align: 0x14, fill: 0xffeef6ff });
  else host.fallbackText(text, x, y, 24, '#eef6ff', 'right');
}

function paintEpisodeChrome(host, f28, { row, w, tick, artTick, transition, showList, short, scene }) {
  const { ctx2d } = host;
  // Form 28 is transparent before selection. A selected episode owns the
  // backdrop, including the frames spent loading its sprite after a switch.
  if (scene) {
    // Native graphics init clears opaque black in both builds at theater 0x2824fc and original 0x1e62ac.
    ctx2d.fillStyle = '#000000';
    ctx2d.fillRect(0, 0, ROP6_DESIGN_W, ROP6_DESIGN_H);
    const bg = f28?.byName.get('m_pnlBGArea')?.rect;
    if (bg) paintEpisodeScenePart(host, row.backgroundSet, false, bg, artTick, transition);
  }
  if (!showList) paintEpisodeChromeSprite(host, f28, 'm_sgCloseBtn', { set: 249, data: 0, tick: artTick });
  if (!showList) paintEpisodeChromeSprite(host, f28, 'm_sgSummaryTextBG', { set: 250, data: 0, tick: artTick });
  paintEpisodeChromeSprite(host, f28, 'm_sgTitleBG', { set: 253, data: 0, tick: artTick });
  const title = f28?.byName.get('m_pnlTitleArea')?.rect;
  const titlePainted = !short && title && paintEpisodeScenePart(host, row?.titleSet, true, title, artTick, transition);
  const headerTitle = titlePainted ? '' : rop6EpHeaderText(w?.model, w?.selected, short ? 1 : 0) || row?.title || '';
  paintEpisodeChromeSprite(host, f28, 'm_sgEpisodeCompRate', { set: 254, data: 0, tick: artTick });
  // Fresh GS voice state is OFF (the 254/6 mark); the port has no
  // episode-screen voice toggle, so the off mark is the resting face.
  paintEpisodeChromeSprite(host, f28, 'm_sgVoiceOff_Mark', { set: 254, data: 6, tick: artTick });
  return headerTitle;
}

function paintEpisodeLabels(host, headerTitle, achLine) {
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
}

/**
 * Paints the episode tab list or the overview down buttons.
 * @param {any} host
 * @param {any} f28
 * @param {any} opts
 * @returns {boolean}
 */
function paintEpisodeListSection(host, f28, opts) {
  const { ctx2d } = host;
  if (opts.showList || !opts.vis) {
    ctx2d.save();
    ctx2d.setTransform(opts.sx, 0, 0, opts.sy, 0, opts.listY * opts.sy);
    paintEpisodeTabs(host, { counts: opts.counts, sidePage: opts.sidePage, scState: opts.scState, tick: opts.tick, listY: opts.listY });
    ctx2d.restore();
    return false;
  }
  return paintEpisodeDownButtons(host, f28, opts.counts, opts.artTick, opts.downTick);
}

/**
 * @param {any} ctx2d
 * @param {string} headerTitle
 * @param {string} achLine
 */
function paintEpisodeTextScrims(ctx2d, headerTitle, achLine) {
  if (headerTitle) paintEpisodeTextScrim(ctx2d, 'header', { x: 332, y: 48, w: 620, h: 48 });
  if (achLine) paintEpisodeTextScrim(ctx2d, 'progress', { x: 360, y: 112, w: 560, h: 36 });
}

/**
 * Paints episode texts placed after the design transform restore.
 * @param {any} host
 * @param {any} f28
 * @param {any} opts
 */
function paintEpisodeAfterChrome(host, f28, opts) {
  if (opts.scene) paintEpisodePercentage(host, f28, opts.row);
  if (!opts.showList) paintEpisodeSummary(host, f28, opts.row, opts.sx, opts.sy);
  if (opts.rows.length > 0) paintEpisodeListRows(host, opts.rows, opts.tick, opts.sidePage, opts.listY);
}

/** Repaint the selected episode throughout the list's opening and closing slides. */
export function rop6PaintEpisodeArt(host, { w, rows, sidePage, tabs, counts, hasContinue, scState, fadeAlpha, tick, artTick = tick, transition = null, vis = null, downTick = null }) {
  const showList = vis ? vis.listShown : rows.length > 0;
  const listY = vis?.listY ?? 0;
  let downReady = false;
  const { ctx2d, canvas } = host;
  const sx = canvas.width / ROP6_DESIGN_W;
  const sy = canvas.height / ROP6_DESIGN_H;
  const row = w?.model?.rows ? w.model.rows.find((r) => r.index === w.selected) : null;
  const scene = Number.isInteger(row?.backgroundSet) && row.backgroundSet >= 0;
  const short = (vis && !showList ? 0 : sidePage) === 1;
  const achLine = !scene && !showList && row ? rop6EpisodeOverviewAchievementLine(row) : '';
  const f28 = rop6SafeCachedFormArt(host, 27);
  ctx2d.save();
  ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
  const headerTitle = paintEpisodeChrome(host, f28, { row, w, tick, artTick, transition, showList, short, scene });
  paintEpisodeVoiceBuy(host, f28, { showList, scene, counts, artTick });
  if (!showList) paintEpisodeOverviewButtons(host, f28, { row, rows, hasContinue, fadeAlpha, artTick });
  if (tabs.length > 1) {
    paintEpisodeChromeSprite(host, f28, ROP6_EP_ARROWS.left.sprite, { set: 252, data: 0, tick: artTick, fallbackRect: ROP6_EP_ARROWS.left.rect });
    paintEpisodeChromeSprite(host, f28, ROP6_EP_ARROWS.right.sprite, { set: 252, data: 4, tick: artTick, fallbackRect: ROP6_EP_ARROWS.right.rect });
  }
  downReady = paintEpisodeListSection(host, f28, { showList, vis, counts, sidePage, scState, tick, listY, downTick, sx, sy, artTick });
  paintEpisodeTextScrims(ctx2d, headerTitle, achLine);
  ctx2d.restore();
  paintEpisodeAfterChrome(host, f28, { row, scene, showList, rows, tick, sidePage, listY, sx, sy });
  paintEpisodeLabels(host, headerTitle, achLine);
  if (fadeAlpha < 100) {
    ctx2d.fillStyle = `rgba(0,0,0,${(100 - Math.max(0, fadeAlpha)) / 100})`;
    ctx2d.fillRect(0, 0, canvas.width, canvas.height);
  }
  return downReady;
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
  // Form-1 record slots settle each frame op at the remaining tick under
  // its panel clip (e.g. _sgMenuBut clips to [0,0,115,114]).
  const f1 = rop6SafeCachedFormArt(host, 0);
  let total = 0;
  let drawn = 0;
  ctx2d.save();
  ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
  for (const op of ops) {
    if (op.t === 'frame') {
      total += 1;
      const clip = f1?.byName.get(op.panel)?.clipRect ?? { x: op.x, y: op.y, w: op.w, h: op.h };
      const slots = f1?.slotsByName.get(op.panel);
      const hit = slots
        ? blitSettled(host, slots, Number.isInteger(op.state) ? op.state : 1, { x: op.x, y: op.y }, tick, clip) === 'ready'
        : rop6BlitSpriteData(host, { set: op.set, data: op.data, x: op.x, y: op.y, tick, clip }) > 0;
      if (hit) drawn += 1;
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

/**
 * Accumulated parent container clip for a named row from cached art.
 * Roots carry a null parent clip.
 * @param {any} f14
 * @param {string} panelName
 * @returns {any}
 */
function formParentPanelClip(f14, panelName) {
  const row = f14?.byName.get(panelName);
  if (!row || !row.parentClip) return null;
  return { ...row.parentClip };
}

/** Opening fade fraction for Form 14 (`_cusFadeDraw`): while the form
 *  fades in, only the dim veil carries the fade percent
 *  (`([0x474]+5)*4`); at 100% it is fully settled (null = no veil). The
 *  `_sgInvenBack` sprite part keeps its authored alpha (51 on device) —
 *  the fade percent never multiplies it. */
function invenFadeFrac(st) {
  const opening = st?.ani?.state === 0 || st?.ani?.state === 2;
  const fadePct = opening ? rop6InvenFadeAlpha(st.fade ?? 0) : 100;
  return fadePct >= 100 ? null : Math.max(0, Math.min(1, fadePct / 100));
}

/** Paint the genuine `_cusFadeDraw` dim veil (`FillAlphaRect @0x1a057c`):
 *  the op alpha is a percent byte (`([0x474]+5)*4` @0x1597dc-e6;
 *  settled 28% = trace 71), falling back to the opening fade fraction. */
function paintInvenBackdropDim(ctx2d, canvas, ops, fadeFrac) {
  const dimOp = ops.find((o) => o.t === 'dim');
  const dimFrac = dimOp ? Math.max(0, Math.min(1, (Number(dimOp.alpha) || 0) / 100)) : fadeFrac;
  if (dimFrac !== null) {
    withRoP6Clip(ctx2d, { x: 0, y: 0, w: canvas.width, h: canvas.height }, () => {
      ctx2d.fillStyle = `rgba(0,0,0,${dimFrac})`;
      ctx2d.fillRect(0, 0, canvas.width, canvas.height);
    });
  }
}

/** Paint one Form 14 `frame` op: the back skin rests at state 0 under
 *  its parent panel clip (the container clip) at its authored alpha —
 *  the opening fade percent applies to the dim veil only, never to
 *  `_sgInvenBack`; other frames settle at their authored state. */
function paintInvenFrameOp(host, f14, op, tick) {
  const isBack = op.panel === '_sgInvenBack';
  const clip = isBack
    ? (formParentPanelClip(f14, op.panel) ?? f14?.byName.get(op.panel)?.clipRect ?? { x: op.x, y: op.y, w: op.w, h: op.h })
    : (f14?.byName.get(op.panel)?.clipRect ?? { x: op.x, y: op.y, w: op.w, h: op.h });
  const slots = f14?.slotsByName.get(op.panel);
  const state = isBack ? 0 : (Number.isInteger(op.state) ? op.state : 1);
  if (slots) {
    // The back skin holds state 0 at its rest cut every frame
    // (Show -> ChangeState(0)); settled blits would advance it to
    // state 1 and its anim cuts.
    if (isBack) blitHeldState(host, slots, state, { x: op.x, y: op.y }, 0, clip);
    else blitSettled(host, slots, state, { x: op.x, y: op.y }, tick, clip);
  } else {
    rop6BlitSpriteData(host, { set: op.set, data: op.data, x: op.x, y: op.y, tick, clip });
  }
}

/** Paint every Form 14 `text` op and collect the drawn-run records. */
function collectInvenDrawnTexts(host, ops) {
  const drawnTexts = [];
  for (const op of ops) {
    if (op.t !== 'text' || !op.str) continue;
    const rr = host.drawText({ text: op.str, slot: 1, x: op.cx, y: op.cy, w: op.w, align: 0x12, fill: op.color });
    if (rr) drawnTexts.push({ p: op.panel, g: rr.glyphs, box: rr.box, s: rr.text.slice(0, 24) });
  }
  return drawnTexts;
}

/** Paint Form 14 Inventory sprites (`35..46`), item icons (`SET_11`), and texts. */
export function rop6PaintInvenArt(host, { st, detail, tick }) {
  const ops = invenPaintOps({ ...st, detail: st.detail || detail });
  const { ctx2d, canvas } = host;
  const sx = canvas.width / ROP6_DESIGN_W;
  const sy = canvas.height / ROP6_DESIGN_H;
  const f14 = rop6SafeCachedFormArt(host, 13);
  const fadeFrac = invenFadeFrac(st);
  ctx2d.save();
  ctx2d.setTransform(1, 0, 0, 1, 0, 0);
  paintInvenBackdropDim(ctx2d, canvas, ops, fadeFrac);
  ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
  for (const op of ops) {
    if (op.t === 'frame') {
      paintInvenFrameOp(host, f14, op, tick);
    } else if (op.t === 'icon') {
      rop6BlitImage(host, op.set, op.img, { cx: op.cx, cy: op.cy, scalePct: op.size });
    } else if (op.t === 'passface') {
      paintInvenPassFace(host, op, tick); // [P1-22] costume hook first, else staged sprite clipped/centred on its pass card
    }
  }
  ctx2d.restore();
  return collectInvenDrawnTexts(host, ops);
}

/** Paint the Form 3 dim veil under the identity transform. */
function paintCommonPopDim(host, ops, sx, sy) {
  const { ctx2d } = host;
  ctx2d.save();
  ctx2d.setTransform(1, 0, 0, 1, 0, 0);
  for (const o of ops) {
    if (o.t !== 'dim') continue;
    const frac = Math.max(0, Math.min(1, (Number(o.alpha) || 0) / 100));
    withRoP6Clip(ctx2d, { x: o.x * sx, y: o.y * sy, w: o.w * sx, h: o.h * sy }, () => {
      ctx2d.fillStyle = `rgba(0,0,0,${frac})`;
      ctx2d.fillRect(o.x * sx, o.y * sy, o.w * sx, o.h * sy);
    });
  }
  ctx2d.restore();
}

/** Authored parent panel clip for a marker shifted by its custom origin. */
function commonPopMarkerClip(f3, o, cellName) {
  const parent = formParentPanelClip(f3, cellName);
  if (!parent) return { x: o.x, y: o.y, w: o.w, h: o.h };
  const rect = f3?.byName.get(cellName)?.rect;
  const dx = rect ? o.x - rect.x : 0;
  const dy = rect ? o.y - rect.y : 0;
  return { x: parent.x + dx, y: parent.y + dy, w: parent.w, h: parent.h };
}

/** Paint one Form 3 marker from a timing object with tick and alphaFrac and exitTick. */
function paintCommonPopMarker(host, f3, o, timing) {
  if (timing.exitTick !== null && timing.exitTick > 8) return;
  const { ctx2d, canvas } = host;
  const cellName = String(o.label || '').split(' ')[0];
  const slots = f3?.slotsByName.get(cellName);
  const clip = commonPopMarkerClip(f3, o, cellName);
  ctx2d.save();
  try {
    ctx2d.setTransform(canvas.width / ROP6_DESIGN_W, 0, 0, canvas.height / ROP6_DESIGN_H, 0, 0);
    const origin = { x: o.x, y: o.y };
    const st = !slots ? 'loading'
      : timing.exitTick !== null ? blitHeldState(host, slots, 2, origin, timing.exitTick, clip)
        : blitSettled(host, slots, 1, origin, timing.tick, clip);
    if (st !== 'ready' && cellName === '_sgPopBack') {
      withRoP6Clip(ctx2d, clip, () => {
        ctx2d.fillStyle = `rgba(34,38,48,${0.92 * timing.alphaFrac})`;
        ctx2d.fillRect(o.x, o.y, Math.max(1, o.w), Math.max(1, o.h));
      });
    }
  } finally {
    ctx2d.restore();
  }
}

/** Fresh op array ordered by serialized Form 3 control offset. */
function commonPopOrderedOps(pop, f3, ops) {
  const decorated = ops.map((o, index) => {
    const name = o.t === 'marker' ? String(o.label || '').split(' ')[0] : o.panel || '';
    const off = pop?.mount?.cells?.[name]?.offset ?? f3?.byName.get(name)?.offset;
    return { o, index, off: Number.isFinite(off) ? off : Infinity };
  });
  decorated.sort((a, b) => (a.off !== b.off ? a.off - b.off : a.index - b.index));
  return decorated.map((d) => d.o);
}

/** Design panel rect for a text op from the object `o.clip` or the reconstructed box. */
function commonPopTextRect(o) {
  const clip = o.clip;
  if (clip && Number.isFinite(clip.x) && Number.isFinite(clip.y) && Number.isFinite(clip.w) && Number.isFinite(clip.h)) {
    return { x: clip.x, y: clip.y, w: clip.w, h: clip.h };
  }
  return { x: o.cx - (o.w >> 1), y: o.cy - (o.h >> 1), w: o.w, h: o.h };
}

/** Paint one popup text op with a white fill and the swapped outline stroke. */
function paintCommonPopTextOp(host, o, sx, sy) {
  const rect = commonPopTextRect(o);
  const clip = { x: rect.x * sx, y: rect.y * sy, w: rect.w * sx, h: rect.h * sy };
  const rr = withRoP6Clip(host.ctx2d, clip, () => host.drawText({
    text: o.str, slot: o.slot === 0 ? 0 : 1, x: o.cx, y: o.cy, w: o.w,
    align: 0x12, fill: 0xffffffff, shadow: rop6SwapRgbChannels(o.color ?? 0xffffffff), alpha: o.alpha,
  }));
  return rr ? { p: o.panel, g: rr.glyphs, box: rr.box, rect, s: rr.text.slice(0, 40) } : null;
}

/** Set 112 image number for one popup number character. */
function commonPopNumGlyphImg(ch) {
  if (ch === '-') return 12;
  if (ch === '+') return 13;
  return ch >= '0' && ch <= '9' ? 2 + Number(ch) : null;
}

/** Ready set 112 glyphs or null when any glyph is unavailable. */
function commonPopNumGlyphs(host, text) {
  if (typeof host?.ensureImage !== 'function' || !text) return null;
  const glyphs = [...text].map((ch) => {
    const img = commonPopNumGlyphImg(ch);
    const rec = Number.isInteger(img) ? host.ensureImage(112, img) : null;
    const w = rec?.st === 'ready' ? rec.im?.w : null;
    return Number.isFinite(w) && w > 0 ? { img, w } : null;
  });
  return glyphs.every(Boolean) ? glyphs : null;
}

/** Popup age when the native `_pnlCurPoint` numeral first appears.
 * Measured native frames show `_sgCurPoint` entrance data 43 cuts 1
 * through 8 settle to data 42 cut 0 at popup age 9 and the numeral
 * starts on that frame. */
const ROP6_POPUP_CURPOINT_NUM_TICKS = 9;

/** Paint one popup number op as right aligned set 112 glyph images. */
function paintCommonPopNumOp(host, o, sx, sy, markerTick) {
  if (o.panel === '_pnlCurPoint' && !(markerTick >= ROP6_POPUP_CURPOINT_NUM_TICKS)) return null;
  const rect = { x: o.cx - (o.w >> 1), y: o.cy - (o.h >> 1), w: o.w, h: o.h };
  const glyphs = commonPopNumGlyphs(host, String(o.str));
  if (!glyphs) return null;
  const total = glyphs.reduce((sum, glyph) => sum + glyph.w, 0);
  const startX = rect.x + rect.w - total;
  const { ctx2d } = host;
  ctx2d.save();
  try {
    ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
    withRoP6Clip(ctx2d, rect, () => {
      let x = startX;
      for (const glyph of glyphs) {
        rop6BlitImage(host, 112, glyph.img, { x, y: rect.y, alpha: o.alpha / 100 });
        x += glyph.w;
      }
    });
  } finally {
    ctx2d.restore();
  }
  return { p: o.panel, g: glyphs.length, box: { x: startX, y: rect.y, w: total, h: rect.h }, rect, s: String(o.str).slice(0, 40) };
}

/** Paint Form 3 CommonPop sprites (`12` / `390`) + dim + text/num runs.
 * The dim paints first and the remaining ops paint in serialized Form 3
 * control offset order. Every marker follows popup age when
 * `pop.ageTicks` is present and the global tick otherwise. Closing
 * markers hold state 2 at the elapsed close tick through exit 8 and
 * exit 9 keeps the dim with the current point numeral fading when it
 * had already appeared.
 * @param {any} host
 * @param {any} arg0
 * @param {any} arg0.pop
 * @param {any} arg0.ops
 * @param {number} arg0.tick
 * @returns {any[]}
 */
export function rop6PaintCommonPopArt(host, { pop, ops, tick }) {
  if (pop.phase === 'closed') return [];
  const f3 = rop6CachedFormArt(host.fetchForm(2), host.infoBytes());
  const { canvas } = host;
  const sx = canvas.width / ROP6_DESIGN_W;
  const sy = canvas.height / ROP6_DESIGN_H;
  const alphaFrac = Math.max(0, Math.min(1, (pop.fade ?? 100) / 100));
  const markerTick = pop.ageTicks ?? tick;
  const exitTick = pop.phase === 'closing' ? (100 - (pop.fade ?? 100)) / 10 : null;
  const timing = { tick: markerTick, alphaFrac, exitTick };
  if (exitTick !== null && exitTick >= 10) return [];
  const out = [];
  paintCommonPopDim(host, ops, sx, sy);
  for (const o of commonPopOrderedOps(pop, f3, ops)) {
    if (o.t === 'marker') {
      paintCommonPopMarker(host, f3, o, timing);
    } else if (pop.phase !== 'closing' && o.t === 'text' && o.str) {
      const record = paintCommonPopTextOp(host, o, sx, sy);
      if (record) out.push(record);
    } else if (o.t === 'num' && o.str && (exitTick === null || (exitTick <= 9 && o.panel === '_pnlCurPoint'))) {
      const record = paintCommonPopNumOp(host, o, sx, sy, markerTick);
      if (record) out.push(record);
    }
  }
  return out;
}

/**
 * Blit one talk-extra sprite through settled or held timing.
 * @param {any} host
 * @param {any} fm
 * @param {string} name
 * @param {any} origin
 * @param {any} clip
 * @param {{tick: number, exitTick: number|null}} timing
 * @returns {string}
 */
function blitTalkExtra(host, fm, name, origin, clip, timing) {
  const { tick, exitTick } = timing;
  const slots = fm?.slotsByName.get(name);
  if (!slots) return 'loading';
  const heldState = name === '_sprMissionComp' && exitTick != null ? 0 : exitTick > 0 ? 2 : null;
  if (heldState === null) {
    return blitSettled(host, slots, rop6FormCellState(fm, name), origin, tick, clip);
  }
  const elapsed = heldState === 0 ? tick : exitTick;
  const period = rop6CutPeriodTicks(rop6SlotCuts(slots[heldState], rop6ParsedFor(host)));
  if (period > 0 && elapsed >= period) return 'ready';
  return blitHeldState(host, slots, heldState, origin, elapsed, clip);
}

/** One Form 15/6 overlay op (`dim` veil, `marker` sprite, or `img`). */
function paintTalkExtraOp(host, fm, o, tick, exitTick = null) {
  const { ctx2d } = host;
  if (o.t === 'dim') {
    // Form _pnlBlack veil (FillAlphaRect percent, e.g. 80% -> trace 204).
    const frac = Math.max(0, Math.min(1, (Number(o.alpha) || 0) / 100));
    withRoP6Clip(ctx2d, { x: o.x, y: o.y, w: o.w, h: o.h }, () => {
      ctx2d.fillStyle = `rgba(0,0,0,${frac})`;
      ctx2d.fillRect(o.x, o.y, o.w, o.h);
    });
  } else if (o.t === 'marker') {
    const cellName = String(o.label || '').split(' ')[0];
    const ownBox = { x: o.x, y: o.y, w: o.w, h: o.h };
    const clip = exitTick != null ? (fm?.byName.get(cellName)?.clipRect ?? ownBox) : ownBox;
    const st = blitTalkExtra(host, fm, cellName, { x: o.x, y: o.y }, clip, { tick, exitTick });
    if (st !== 'ready') {
      withRoP6Clip(ctx2d, clip, () => {
        ctx2d.fillStyle = 'rgba(34,38,48,0.88)';
        ctx2d.fillRect(o.x, o.y, Math.max(1, o.w), Math.max(1, o.h));
      });
    }
  } else if (o.t === 'img' && o.box) {
    const drawIcon = () => rop6BlitImage(host, o.set, o.img, {
      cx: o.box.x + (o.box.w >> 1),
      cy: o.box.y + (o.box.h >> 1),
      scalePct: o.box.size ?? 100,
      alpha: (o.alpha ?? 100) / 100,
    });
    if (exitTick != null) withRoP6Clip(ctx2d, o.box, drawIcon);
    else drawIcon();
  }
}

/** Extra overlay sprites (`_sgNew`, `_sgUpStr`, `_sprMissionComp`) after the pop ops. */
function paintTalkExtraSprites(host, fm, extraSprites, tick, exitTick = null) {
  for (const sp of extraSprites) {
    const rect = fm?.byName.get(sp.name)?.rect;
    // Device container clip: the immediate panel ancestor (e.g.
    // `_sgNew` crops to [1193,382,87,74]), not the sprite's own rect.
    const parentClip = formParentPanelClip(fm, sp.name);
    const ownClip = fm?.byName.get(sp.name)?.clipRect;
    const clip = exitTick != null ? (ownClip ?? parentClip ?? rect) : (parentClip ?? ownClip ?? rect);
    if (rect) blitTalkExtra(host, fm, sp.name, rect, clip, { tick, exitTick });
  }
}

/** Overlay text runs; returns the drawn-run records. */
function paintTalkExtraTexts(host, ops) {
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

/**
 * Run sprite work under the design transform with a balanced stack.
 * @param {any} host
 * @param {() => void} render
 */
function withTalkExtraDesign(host, render) {
  const { ctx2d, canvas } = host;
  ctx2d.save();
  try {
    ctx2d.setTransform(canvas.width / ROP6_DESIGN_W, 0, 0, canvas.height / ROP6_DESIGN_H, 0, 0);
    render();
  } finally {
    ctx2d.restore();
  }
}

/**
 * Paint Form 15 ItemPop or Form 6 Banner sprites icons and texts.
 * Live calls pass exitTick so texts sit between sprite layers.
 * @param {any} host
 * @param {any} arg0
 * @returns {any[]}
 */
export function rop6PaintTalkExtraOverlay(host, { formIdx, ops, tick, exitTick = null, extraSprites = [] }) {
  const fm = rop6CachedFormArt(host.fetchForm(formIdx), host.infoBytes());
  const banner = formIdx === 5 && exitTick != null;
  const popup = formIdx === 14 && exitTick != null;
  const late = banner ? ops.filter((o) => o.t === 'marker' && o.label?.startsWith('_sprMissionComp ')) : [];
  const images = popup ? ops.filter((o) => o.t === 'img') : [];
  withTalkExtraDesign(host, () => {
    for (const o of ops) {
      if (late.includes(o) || images.includes(o)) continue;
      paintTalkExtraOp(host, fm, o, tick, exitTick);
    }
    if (popup) {
      paintTalkExtraSprites(host, fm, extraSprites.filter((sp) => sp.name === '_sgUpStr'), tick, exitTick);
    }
    for (const o of images) paintTalkExtraOp(host, fm, o, tick, exitTick);
    const others = popup
      ? extraSprites.filter((sp) => sp.name !== '_sgUpStr' && sp.name !== '_sgNew')
      : extraSprites;
    paintTalkExtraSprites(host, fm, others, tick, exitTick);
  });
  const out = paintTalkExtraTexts(host, banner ? [...ops].reverse() : ops);
  if (late.length > 0 || popup) {
    withTalkExtraDesign(host, () => {
      for (const o of late) paintTalkExtraOp(host, fm, o, tick, exitTick);
      if (popup) {
        paintTalkExtraSprites(host, fm, extraSprites.filter((sp) => sp.name === '_sgNew'), tick, exitTick);
      }
    });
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

/** One Form-22 sprite op settled under its panel clip at the form age.
 *  State 0 runs its appear cuts once and then settles to the rest slot
 *  through `blitSettled`. An invalid slot 0 falls back to state 1 as
 *  before. SelEffect and SelFrameEff ride state 1 at the genuine form
 *  tick so their cuts advance normally. */
function blitOptionSpriteOp(host, f22, sp, tick) {
  const slots = f22.slotsByOff.get(sp.blob);
  const r = sp.rect || f22.adj?.get(sp.blob);
  if (!slots || !r) return false;
  const state = Number.isInteger(sp.state) ? sp.state : 0;
  const slot0 = slots[0];
  const effState = state === 0 && slot0 && (slot0.set === 0xffff || slot0.set < 0) ? 1 : state;
  const clip = f22.clipByOff?.get(sp.blob) ?? r;
  return blitSettled(host, slots, effState, r, tick, clip) === 'ready';
}

function drawOptionFormSprites(host, f22, tab, ops, tick) {
  let artReady = false;
  // Form 22 shown chrome starts at state 0 under each control panel
  // clip and settles to its rest slot at the form age through
  // `blitOptionSpriteOp`. Slot 0 none effects fall back to state 1.
  const blitOff = (off, rectOverride, state = 0) => {
    if (blitOptionSpriteOp(host, f22, { blob: off, rect: rectOverride, state }, tick)) artReady = true;
  };
  blitOff(140);
  blitOff(224);
  for (let i = 0; i < 4; i += 1) {
    const tOff = ROP6_OPT_TAB_OFFSETS[i];
    blitOff(i === tab ? tOff.act : tOff.noAct, ROP6_OPTION_TABS[i].rect, 0);
    if (i === tab) {
      blitOff(tOff.selEff, null, 1);
      blitOff(tOff.selFrame, null, 1);
    }
  }
  for (const off of ROP6_OPT_TAB_SPRITES[tab] || ROP6_OPT_TAB_SPRITES[3]) blitOff(off, null, 0);
  blitOff(6988, null, 0);
  return artReady;
}

/** Form-22 text style per OnDraw cite: the font slot forwards from the
 *  op (`optionOps` already carries the device slots — tab titles slot 1,
 *  row titles/centre labels slot 0); every run is white ink; the
 *  outline (the host `shadow` lane) is white on the active tab, beige
 *  #d7d3be on inactive tabs, #a18f81 on row titles and #68584b on row
 *  centre labels. Tab panels are single-line labels: `w: 0` (no wrap)
 *  because the device advance fits the panel where the port advance
 *  model would wrap mid-label. Cite-less ops pass through. */
function standaloneOptionTextStyle(op) {
  const cite = typeof op.cite === 'string' ? op.cite : '';
  if (cite.includes('OnDraw_TabBtnText')) {
    return { slot: op.slot, fill: 0xffffffff, shadow: op.color === 0xffffffff ? 0xffffffff : 0xffd7d3be, w: 0 };
  }
  if (cite.includes('_Title @')) {
    return { slot: 0, fill: 0xffffffff, shadow: 0xffa18f81 };
  }
  if (cite.startsWith('CenterText')) {
    return { slot: 0, fill: 0xffffffff, shadow: 0xff68584b };
  }
  return { slot: op.slot, fill: op.color, shadow: op.shadow };
}

/**
 * Explicit panel clip for one standalone text op with the legacy
 * synthesized tab panel as fallback for tab ops without one.
 * @param {any} op
 * @param {string} cite
 * @returns {{x: number, y: number, w: number, h: number} | null}
 */
function standaloneOptionClip(op, cite) {
  const explicit = op.clip;
  if (explicit && Number.isFinite(explicit.x) && Number.isFinite(explicit.y)
    && Number.isFinite(explicit.w) && Number.isFinite(explicit.h)
    && explicit.w > 0 && explicit.h > 0) {
    return { x: explicit.x, y: explicit.y, w: explicit.w, h: explicit.h };
  }
  if (cite.includes('OnDraw_TabBtnText') && op.w > 0) {
    return { x: op.cx - (op.w >> 1), y: op.cy - 17, w: op.w, h: 35 };
  }
  return null;
}

/**
 * Draw one standalone text run at the caller supplied appear percent.
 * @param {any} host
 * @param {any} op
 * @param {number} [alphaPct]
 */
function drawStandaloneOptionText(host, op, alphaPct = 100) {
  const pct = Number.isFinite(alphaPct) ? Math.max(0, Math.min(100, alphaPct)) : 100;
  const style = standaloneOptionTextStyle(op);
  const cite = typeof op.cite === 'string' ? op.cite : '';
  const clip = standaloneOptionClip(op, cite);
  const run = () => {
    if (host.fontReady() && Number.isInteger(style.slot)) {
      host.drawText({
        text: op.str, slot: style.slot, x: op.cx, y: op.cy, w: style.w ?? op.w ?? 0,
        align: op.align === 'left' ? 0x11 : (op.align === 'right' ? 0x14 : 0x12),
        fill: style.fill, shadow: style.shadow, alpha: pct,
      });
    } else if (pct < 100) {
      const prevAlpha = Number.isFinite(host.ctx2d.globalAlpha) ? host.ctx2d.globalAlpha : 1;
      host.ctx2d.globalAlpha = prevAlpha * pct / 100;
      try {
        host.fallbackText(op.str, op.cx, op.cy, op.size, op.color, op.align);
      } finally {
        host.ctx2d.globalAlpha = prevAlpha;
      }
    } else {
      host.fallbackText(op.str, op.cx, op.cy, op.size, op.color, op.align);
    }
  };
  if (!clip) {
    run();
    return;
  }
  // The clip rect is defined in design units while the text lanes scale
  // their own coordinates under identity. Install the design scale for
  // the clip path only and restore identity inside so text is not scaled
  // twice. Outer save and restore leave the caller transform untouched.
  const { ctx2d } = host;
  const sx = Number.isFinite(host.canvas?.width) ? host.canvas.width / ROP6_DESIGN_W : 1;
  const sy = Number.isFinite(host.canvas?.height) ? host.canvas.height / ROP6_DESIGN_H : 1;
  ctx2d.save();
  try {
    ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
    withRoP6Clip(ctx2d, clip, () => {
      ctx2d.setTransform(1, 0, 0, 1, 0, 0);
      run();
    });
  } finally {
    ctx2d.restore();
  }
}

/** Sprite-driven Form-22 interleave: texts are queued by cite and
 *  released at their sprite anchors (tab text after its tab sprite, a
 *  row title right after contents / the previous row's right arrow, a
 *  centre label right after its centre sprite). Marker ops collect
 *  into `markers` for the caller's no-art fallback lane. */
function paintStandaloneOptionsInterleaved(host, { f22, ops, spriteOps, tick, sx, sy, markers, textAlphaPct = 100 }) {
  const { ctx2d } = host;
  const tabTexts = [];
  const rowTitles = [];
  const centreTexts = [];
  const otherTexts = [];
  for (const op of ops) {
    if (op.t === 'marker') { markers.push(op); continue; }
    if (op.t !== 'text') continue;
    const cite = typeof op.cite === 'string' ? op.cite : '';
    if (cite.includes('OnDraw_TabBtnText')) tabTexts.push(op);
    else if (cite.includes('_Title @')) rowTitles.push(op);
    else if (cite.startsWith('CenterText')) centreTexts.push(op);
    else otherTexts.push(op);
  }
  const paintText = (op) => {
    if (!op) return;
    ctx2d.setTransform(1, 0, 0, 1, 0, 0);
    drawStandaloneOptionText(host, op, textAlphaPct);
  };
  let artReady = false;
  let tabSpriteIdx = 0;
  for (const sp of spriteOps) {
    const isTabSprite = sp.kind === 'tab';
    const isRowSprite = sp.kind === 'arrow' || sp.kind === 'tab-sprite';
    ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
    if (blitOptionSpriteOp(host, f22, sp, tick)) artReady = true;
    if (isTabSprite) {
      paintText(tabTexts.shift());
    } else if (isRowSprite) {
      // idx 0 = contents, then per row: left arrow, centre, right
      // arrow. A row title rides right after contents / the previous
      // row's right arrow (idx % 3 === 0); its centre label rides
      // right after the centre sprite (idx % 3 === 2).
      if (tabSpriteIdx % 3 === 0) paintText(rowTitles.shift());
      else if (tabSpriteIdx % 3 === 2) paintText(centreTexts.shift());
      tabSpriteIdx += 1;
    }
  }
  for (const op of [...tabTexts, ...rowTitles, ...centreTexts, ...otherTexts]) paintText(op);
  return artReady;
}

/**
 * Shared standalone appear percent for the city backdrop and its texts.
 * NetCB_Init calls base Show and __Appear at @T 0x1cd4a4 on the visible
 * standalone entry and progress rises by ten percent per tick to full.
 * @param {number} tick form age in ticks
 * @returns {number}
 */
function standaloneOptionsAppearPct(tick) {
  const age = Number.isInteger(tick) && tick >= 0 ? tick : 0;
  return Math.min(100, 10 * age);
}

/**
 * Paint the supplied main menu city backdrop over a black cleared canvas.
 * `rop6BlitSpriteData` preserves the host global alpha and this helper
 * saves and restores the wider canvas state.
 * @param {any} host
 * @param {{set: number, data: number} | null} background
 * @param {number} tick form age in ticks
 * @param {number} sx design scale for x
 * @param {number} sy design scale for y
 * @param {number} alphaPct explicit backdrop alpha percent
 * @returns {boolean}
 */
function paintCityBackdropBackground(host, background, tick, sx, sy, alphaPct) {
  if (!host?.ctx2d || !background || !Number.isInteger(background.set) || background.set < 0 || background.set === 0xffff) return false;
  const age = Number.isInteger(tick) && tick >= 0 ? tick : 0;
  const pct = Number.isFinite(alphaPct) ? Math.max(0, Math.min(100, alphaPct)) : 100;
  const { ctx2d } = host;
  const canSave = typeof ctx2d.save === 'function' && typeof ctx2d.restore === 'function';
  if (canSave) ctx2d.save();
  try {
    ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
    ctx2d.fillStyle = '#000000';
    ctx2d.fillRect(0, 0, ROP6_DESIGN_W, ROP6_DESIGN_H);
    rop6BlitSpriteData(host, {
      set: background.set,
      data: background.data ?? 0,
      x: 0,
      y: 0,
      tick: age,
      alpha: pct / 100,
      clip: { x: 0, y: 0, w: ROP6_DESIGN_W, h: ROP6_DESIGN_H },
    });
  } finally {
    if (canSave) ctx2d.restore();
  }
  return true;
}

/**
 * Paint the standalone Options city backdrop at its own appear percent.
 * @param {any} host
 * @param {{set: number, data: number} | null} background
 * @param {number} tick form age in ticks
 * @param {number} sx design scale for x
 * @param {number} sy design scale for y
 * @returns {boolean}
 */
function paintStandaloneOptionsBackground(host, background, tick, sx, sy) {
  const age = Number.isInteger(tick) && tick >= 0 ? tick : 0;
  return paintCityBackdropBackground(host, background, age, sx, sy, standaloneOptionsAppearPct(age));
}

/**
 * Paint the Shop city backdrop at an explicit alpha percent.
 * The caller owns frame age and alpha derivation.
 * @param {any} host
 * @param {{background?: {set: number, data: number} | null, tick?: number, alphaPct?: number}} [args]
 * @returns {boolean}
 */
export function rop6PaintShopBackground(host, { background = null, tick = 0, alphaPct = 100 } = {}) {
  if (!host?.ctx2d || !host.canvas) return false;
  const sx = Number.isFinite(host.canvas.width) ? host.canvas.width / ROP6_DESIGN_W : 1;
  const sy = Number.isFinite(host.canvas.height) ? host.canvas.height / ROP6_DESIGN_H : 1;
  return paintCityBackdropBackground(host, background, tick, sx, sy, alphaPct);
}

/** Paint Form 22 standalone Options screen chrome, arrows, SelEffect, bottom bar & texts.
 *  Native order interleaves each text run right after its own sprite
 *  (tab text after its tab sprite, row label after its row sprite), so
 *  sprite and text ops paint in one pass over `ops`. Texts forward
 *  `shadow` as the device outline ink. Sprite blits run under the
 *  design transform and device texts under identity because their lane
 *  carries its own sx/sy scale.
 * @param {any} host
 * @param {{tab: number, ops: any[], tick: number, background?: {set: number, data: number} | null}} args
 */
export function rop6PaintStandaloneOptionsArt(host, { tab, ops, tick, background = null }) {
  const f22 = rop6CachedFormArt(host.fetchForm(21), host.infoBytes());
  const { ctx2d, canvas } = host;
  const sx = canvas.width / ROP6_DESIGN_W;
  const sy = canvas.height / ROP6_DESIGN_H;
  let artReady = false;
  const spriteOps = Array.isArray(ops) ? ops.filter((o) => o && o.t === 'sprite') : [];
  const markers = [];
  ctx2d.save();
  const backdrop = paintStandaloneOptionsBackground(host, background, tick, sx, sy);
  const textAlphaPct = backdrop ? standaloneOptionsAppearPct(tick) : 100;
  if (!f22) {
    // Cold lane only applies without a supplied backdrop. With form art
    // present the Options sprites own the foreground and a supplied
    // backdrop stays under them.
    if (!backdrop) {
      ctx2d.setTransform(1, 0, 0, 1, 0, 0);
      ctx2d.fillStyle = '#14161c';
      ctx2d.fillRect(0, 0, canvas.width, canvas.height);
    }
  } else if (spriteOps.length === 0) {
    // Text-only callers (unit lanes): the fallback chrome block paints
    // first, then the texts in op order (below).
    ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
    artReady = drawOptionFormSprites(host, f22, tab, ops, tick);
  }
  if (!f22 || spriteOps.length === 0) {
    for (const op of ops) {
      if (op.t === 'marker') markers.push(op);
      else if (op.t === 'text') {
        ctx2d.setTransform(1, 0, 0, 1, 0, 0);
        drawStandaloneOptionText(host, op, textAlphaPct);
      }
    }
  } else {
    artReady = paintStandaloneOptionsInterleaved(host, { f22, ops, spriteOps, tick, sx, sy, markers, textAlphaPct });
  }
  if (!artReady) {
    ctx2d.setTransform(1, 0, 0, 1, 0, 0);
    for (const op of markers) host.fallbackRect(op, host.cssOf(op.color), false);
  }
  ctx2d.restore();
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
      return blitSettled(host, slots, state, rect, tick, rect) === 'ready' ? 1 : 0;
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
  return blitSettled(host, slots, state, r, tick, row?.clipRect ?? r) === 'ready';
}

function blitTheaterImage(host, setNo, imgIdx, rect) {
  if (!Number.isInteger(setNo) || setNo < 0) return false;
  if (!Number.isInteger(imgIdx) || imgIdx < 0 || !rect) return false;
  const rec = host.ensureImage?.(setNo, imgIdx);
  if (rec?.st !== 'ready' || !rec.im) return false;
  const pctx = host.paintCtx?.();
  if (typeof pctx?.drawImage !== 'function') return false;
  return withRoP6Clip(pctx, rect, () => {
    pctx.drawImage({ width: rec.im.w, height: rec.im.h, rgba: rec.im.rgba }, rect.x, rect.y, rect.w, rect.h);
    return true;
  });
}

export function theaterChromeNames(state) {
  const edit = !!state?.editMode;
  const names = [
    'm_sgBGSkin',
    // VSBar1 rail buttons (form chrome, always drawn) right after the BG
    // skin, before the top bar (native draw order); the thumb fill rides
    // between BG and rail in paintTheaterChrome.
    'm_sgScrollBtn_Top', 'm_sgScrollBtn_Up',
    'm_sgScrollBtn_Down', 'm_sgScrollBtn_Bottom',
    'm_sprTopBannerFrame', 'm_sgListColumeBar',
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
  // The Event tab pair is hidden until an event board exists (fresh
  // BoardMenu shows neither its Act nor its NoAct face).
  const eventShown = active === 'Event' || state?.eventBoard === true
    || (Array.isArray(state?.board) && state.board.some((it) => it && it.ev));
  for (const [name] of ROP6_THEATER_BOARD_TABS) {
    if (name === 'Event' && !eventShown) continue;
    const act = name === active;
    blitTheaterFormSprite(host, fm, `m_sgTab${name}_${act ? 'Act' : 'NoAct'}`, null, tick);
  }
}

/** Form-46 page-selector area shows only when the board spans more
 *  than one list page (rows that fit the list panel). */
function theaterBoardPagingShown(fm, state) {
  const list = fm?.byName.get('m_pnlItemList')?.rect;
  const tpl = fm?.byName.get('m_pnlBoardItemBase')?.rect;
  if (!list || !tpl || !(tpl.h > 0)) return false;
  const rowsPerPage = Math.max(1, Math.floor(list.h / tpl.h));
  return (Array.isArray(state?.board) ? state.board.length : 0) > rowsPerPage;
}

/** Form-46 pager sprite names (planned ops; the painter draws them
 *  only when the board actually pages — see theaterBoardPagingShown). */
const ROP6_THEATER_BOARD_PAGE_SPRITES = new Set([
  'm_sgPageSelBG', 'm_sgPageBtn_First', 'm_sgPageBtn_Prev', 'm_sgPageBtn_Next', 'm_sgPageBtn_Last',
]);

/** Form 46 chrome in blob order: BG skin, top banner frame, tabs,
 *  list column bar, [page selector], VSBar thumb, scroll buttons,
 *  bottom bar, and the cancel arrow LAST (its blob slot). */
function paintTheaterChrome46(host, fm, tick, state) {
  const blit = (name) => blitTheaterFormSprite(host, fm, name, null, tick);
  blit('m_sgBGSkin');
  blit('m_sprTopBannerFrame');
  paintTheaterBoardTabs(host, fm, state, tick);
  blit('m_sgListColumeBar');
  // The pager sprites/text ride the planned ops (suppressed by the
  // ops loops unless the board actually pages).
  paintTheaterChromeThumb(host, fm);
  for (const name of ['m_sgScrollBtn_Top', 'm_sgScrollBtn_Up', 'm_sgScrollBtn_Down', 'm_sgScrollBtn_Bottom']) blit(name);
  for (const name of theaterChromeNames(state)) {
    if (name.startsWith('m_sgBottomBar_')) blit(name);
  }
  blit('m_sgCancelBtn');
}

/** Top-bar title (m_pnlTopBar_TitleText): slot 0, white ink + white
 *  outline, centred in its panel under the panel clip — drawn right
 *  after the top-bar sprites in chrome order. */
function drawTheaterTitleText(host, fm, state) {
  const id = state?.screen;
  if (![43, 44, 45, 48, 49, 54].includes(id)) return;
  const r = fm?.byName.get('m_pnlTopBar_TitleText')?.rect;
  if (!r) return;
  const title = rop6TheaterTitle(state, id);
  if (!title) return;
  drawTheaterText(host, title, r.x + (r.w >> 1), r.y + (r.h >> 1), r.w, {
    align: 'center', slot: 0, size: 38, fill: 0xffffffff, shadow: 0xffffffff, clipRect: r,
  });
}

/** Form-45 storage slot counter (m_pnlCurSlotCountText): slot 1 white
 *  ink, #6c6a60 outline, centred — drawn right after the BG skin,
 *  before the VSBar thumb. (The top-bar title stays slot 0; only this
 *  counter lane rides font slot 1 on device.) */
function drawTheaterStorageSlotText(host, fm, state) {
  if (state?.screen !== 45) return;
  const r = fm?.byName.get('m_pnlCurSlotCountText')?.rect;
  if (!r) return;
  const cur = (Array.isArray(state.storage) ? state.storage.length : 0);
  const max = Number.isFinite(state.storageSlots?.max) ? state.storageSlots.max : 0;
  drawTheaterText(host, `사용한 슬롯: ${cur} / ${max}`, r.x + (r.w >> 1), r.y + (r.h >> 1), r.w, {
    align: 'center', slot: 1, size: 38, fill: 0xffffffff, shadow: 0xff6c6a60, clipRect: r,
  });
}

/** VSBar1 thumb fill (`VSBar1::Draw @0x208870`): a fresh bar fills
 *  zero-height at the track top under the body clip; a shown bar's
 *  travelling thumb rides the scrollbar op instead. */
function paintTheaterChromeThumb(host, fm) {
  const thumb = fm?.byName.get('m_pnlScrollbar_Thumb')?.rect;
  const body = fm?.byName.get('m_pnlScrollbar_Body')?.rect;
  if (!thumb || !(thumb.w > 0)) return;
  const fill = cssFromArgb(ROP6_THEATER_THUMB_ARGB);
  withRoP6Clip(host.ctx2d, body, () => {
    host.ctx2d.fillStyle = fill;
    host.ctx2d.fillRect(thumb.x, thumb.y, thumb.w, 0);
  });
}

function paintTheaterChrome(host, fm, tick, state) {
  if (!fm) {
    rop6BlitSpriteData(host, { set: 808, data: 0, x: -2, y: -2, tick });
    rop6BlitSpriteData(host, { set: 812, data: 0, x: -4, y: 0, tick });
    rop6BlitSpriteData(host, { set: 812, data: 3, x: -2, y: 0, tick });
    rop6BlitSpriteData(host, { set: 813, data: 0, x: -4, y: 675, tick });
    return;
  }
  if (state?.screen === 46 && !state.editMode) {
    paintTheaterChrome46(host, fm, tick, state);
    return;
  }
  const names = theaterChromeNames(state);
  names.forEach((name, i) => {
    blitTheaterFormSprite(host, fm, name, null, tick);
    if (i === 0) {
      // Form 45's slot counter draws between the BG skin and the thumb.
      drawTheaterStorageSlotText(host, fm, state);
      paintTheaterChromeThumb(host, fm);
    }
    // The top-bar title rides right after the top-bar sprites.
    if (name === 'm_sgTopBar_EditBtn' || name === 'm_sgTopBar_EditConfirmBtn') {
      drawTheaterTitleText(host, fm, state);
    }
  });
  if (state?.screen === 54 && !state.editMode) paintTheaterBar54(host, fm, state, tick);
  if (state?.screen === 46) paintTheaterBoardTabs(host, fm, state, tick);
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
  // Device texts run under the identity transform (their lane carries
  // its own sx/sy scale) and under the panel clip when one is named;
  // `shadow` forwards as the device outline ink.
  const run = () => {
    if (host.fontReady()) {
      const devAlign = align === 'center' ? 0x12 : align === 'right' ? 0x14 : 0x11;
      host.drawText({ text, slot, x, y, w, align: devAlign, fill: fillNum, shadow: opts.shadow });
    } else {
      host.fallbackText(text, x, y, size, fillCss, align);
    }
  };
  const ctx2d = host?.ctx2d;
  if (ctx2d && typeof ctx2d.save === 'function' && typeof ctx2d.setTransform === 'function' && typeof ctx2d.restore === 'function') {
    ctx2d.save();
    try {
      ctx2d.setTransform(1, 0, 0, 1, 0, 0);
      if (opts.clipRect) withRoP6Clip(ctx2d, opts.clipRect, run);
      else run();
    } finally {
      ctx2d.restore();
    }
  } else {
    run();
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

/** Whether the planned ops carry any data row (item/bg/script/talk).
 *  A list container with no server rows yet (the offline-fresh menu)
 *  draws neither its create clone nor its slot trailer. */
function theaterOpsHaveDataRows(ops) {
  return Array.isArray(ops) && ops.some((o) => o?.op === 'row' && ['item', 'bg', 'script', 'talk'].includes(o.kind));
}

function paintTheaterRow(c, o) {
  const { host, tick } = c;
  // Pre-response container (no data rows): the create clone is not
  // drawn yet on 43/44 — handled here so the ops loop's stand-in fill
  // does not resurrect it.
  if (o.kind === 'create' && !c.hasDataRows && (o.form === 43 || o.form === 44)) return true;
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
  if (slots && blitSettled(c.host, slots, 1, o.rect, c.tick, o.rect) === 'ready') return true;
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
  // Form-46 pager sprites stay hidden until the board pages (the
  // planned ops carry them unconditionally; the painter gates them).
  if (o.op === 'sprite' && o.form === 46 && ROP6_THEATER_BOARD_PAGE_SPRITES.has(o.name)
    && !theaterBoardPagingShown(c.fm, c.state)) return true;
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
  host.ctx2d.fillStyle = cssFromArgb(o.thumb.argb ?? ROP6_THEATER_THUMB_ARGB);
  host.ctx2d.fillRect(rect.x, rect.y, rect.w, rect.h);
  return true;
}

function paintTheaterScrollbar(c, o) {
  // Rail buttons + the fresh zero-height thumb are chrome (paintTheaterChrome);
  // a shown bar additionally draws its caps and the travelling thumb fill.
  if (o.shown) {
    const art = theaterArtFor(c, o.form);
    for (const name of ['m_sprScrollbar_Top', 'm_sprScrollbar_Bottom']) {
      blitTheaterFormSprite(c.host, art, name, null, c.tick);
    }
    fillTheaterScrollbarThumb(c.host, o);
  }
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

function drawTheaterOpsTextLoop(host, ops, bakedThumbs, boardPagingShown = true) {
  let ink = 0;
  const hasDataRows = theaterOpsHaveDataRows(ops);
  for (const o of ops) {
    if (!o) continue;
    // Form-46 page info text rides the pager visibility gate.
    if (!boardPagingShown && o.op === 'text' && o.form === 46) continue;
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
    } else if (o.op === 'slot' && !hasDataRows && (o.form === 43 || o.form === 44)) {
      // Pre-response slot trailer: the counter text is empty until the
      // server slot counts land (no data rows in the container yet).
      continue;
    } else if ((o.op === 'slot' || o.op === 'selcount') && drawTheaterSlotText(host, o)) {
      ink += 1;
    } else if (drawTheaterControlText(host, o, bakedThumbs)) {
      ink += 1;
    }
  }
  return ink;
}

const ROP6_THEATER_BAR54_X = Object.freeze([512, -1, 224, 433, 641, 849, 1057]);

function drawTheaterFallbackChrome(host, state) {
  const id = state?.screen;
  if (id === 55 || id === 56 || id === 'play' || id === 47 || id === 46) return 0;
  let ink = 0;
  // Cold-lane title at the device panel geometry (centred slot 0).
  const titleRect = { x: 104, y: 14, w: 1045, h: 45 };
  if (id !== 51) {
    const title = rop6TheaterTitle(state, id);
    if (title) {
      drawTheaterText(host, title, titleRect.x + (titleRect.w >> 1), titleRect.y + (titleRect.h >> 1), titleRect.w, {
        align: 'center', slot: 0, size: 38, fill: 0xffffffff, shadow: 0xffffffff, clipRect: titleRect,
      });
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
  // With form art the title/slot texts ride the chrome draw order
  // (paintTheaterChrome); no end-of-paint header stamp remains. The
  // Form-46 banner title is baked into its banner sprite on the
  // device lane; only the no-font fallback lane stamps a placeholder
  // caption (dark ink clearing the back arrow, as before).
  if (state?.screen === 46 && !(typeof host.fontReady === 'function' ? host.fontReady() : true)) {
    const title = rop6TheaterTitle(state, 46);
    if (title) {
      drawTheaterText(host, title, 104, 46, 1284, { align: 'left', size: 28, fill: 0xff1c2026 });
      return 1;
    }
  }
  return 0;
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
  // The BG skin owns the backdrop whenever form art resolves; the dark
  // stage fill is a cold-lane stand-in only (never under real art).
  if (!backdrop) {
    ctx2d.fillStyle = '#101018';
    ctx2d.fillRect(0, 0, ROP6_DESIGN_W, ROP6_DESIGN_H);
  }
  paintTheaterChrome(host, backdrop, tick, state);
  const bakedThumbs = new Set();
  const c = { host, fm, popFm, screen, tick, sx, sy, art: new Map(), bakedThumbs, hasDataRows: theaterOpsHaveDataRows(ops), state };
  const spriteInk = paintTheaterOpsLoop(c, ops);
  ctx2d.restore();
  const chromeInk = drawTheaterChromeLabels(host, backdrop, state);
  const boardPagingShown = screen === 46 ? theaterBoardPagingShown(backdrop, state) : true;
  const textInk = drawTheaterOpsTextLoop(host, ops, bakedThumbs, boardPagingShown);
  return 1 + spriteInk + chromeInk + textInk;
}
