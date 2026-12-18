/** RoP5 native RouteMap (Form 43, `1_42.bin`) art painter.
 *
 * Hydration names every rest sprite the native MainMenu page paints:
 * SET_470/SET_460 chrome, the SET_892..896 top/bottom resource and
 * social buttons, and the SET_460 perimeter rail buttons (the offline
 * SET_1167 CPI icon and SET_460:3 Reflash button are gated in the
 * painter: not emitted unless explicitly enabled). `paintRoP5RouteMap`
 * paints the SET_72 panoramic BG at the native 83% integer zoom (the
 * opaque black base is skipped when the BG actually paints), the
 * right-aligned SET_545 watermark, the 460:37 shelf and 470:0 vignette,
 * then the branching timeline (SET_463 connectors, chapter cards +
 * SET_471 faceplates + focus sprites, bitmap 505 completion %) behind
 * the social dock, left rail, top resource bar (three 895:0 `+`
 * buttons), perimeter corners, SET_512 numeral and 460:30 crest, and
 * finally the fading 1407:0 HScrollBar pill and 1183 key HUD. No fake
 * header bar and no wireframe button plates: the native sprites are
 * the faces. Missing sprite sets silent-skip through
 * `paintRoP5Scene`, never throw.
 *
 * @module render/rop5/route-paint
 */
import { paintRoP5Scene } from './scene.js';
import { ROP5_FONT_SLOTS, measureRop5Text, paintRop5TextBlock } from './typography.js';

function spriteEntry(set, data, role, panel) {
  return Object.freeze(panel ? { set, data, role, panel } : { set, data, role });
}

/** Native Form 43 (`1_42.bin`) rest art: chrome, resource bar, social dock, rails. */
export const ROP5_FORM43_HYDRATION = Object.freeze({
  panels: Object.freeze([
    'BGArea', 'ChapterTitle', 'RouteMapArea', 'HScrollBar', 'ShopTagArea',
    'InvitationBtn', 'FriendBtn', 'GiftBoxBtn',
    'FilmBuyBtn', 'TokenBuyBtn', 'CashBuyBtn', 'CPI_Icon',
    'ExtraBtn', 'ShopBtn', 'ReflashBtn', 'OptionBtn', 'CollectionBtn',
  ]),
  sprites: Object.freeze([
    spriteEntry(470, 0, 'form-background'),
    spriteEntry(460, 37, 'form-shelf'),
    spriteEntry(460, 0, 'form-rail'),
    spriteEntry(460, 30, 'form-banner'),
    spriteEntry(896, 0, 'form-card', 'InvitationBtn'),
    spriteEntry(896, 4, 'form-card', 'FriendBtn'),
    spriteEntry(896, 8, 'form-card', 'GiftBoxBtn'),
    spriteEntry(892, 0, 'form-card', 'FilmBuyBtn'),
    spriteEntry(893, 0, 'form-card', 'TokenBuyBtn'),
    spriteEntry(894, 0, 'form-card', 'CashBuyBtn'),
    spriteEntry(895, 0, 'form-resource-plus'),
    spriteEntry(1167, 0, 'form-card', 'CPI_Icon'),
    spriteEntry(460, 7, 'form-card', 'ExtraBtn'),
    spriteEntry(460, 26, 'form-card', 'ShopBtn'),
    spriteEntry(460, 3, 'form-card', 'ReflashBtn'),
    spriteEntry(460, 40, 'form-card', 'OptionBtn'),
    spriteEntry(460, 45, 'form-card', 'CollectionBtn'),
  ]),
  hideSets: Object.freeze([30]),
});

/** Sprite sets static preloading must warm for the RouteMap page. */
export const ROP5_ROUTE_REQUIRED_SETS = Object.freeze([
  72, 512, 470, 460, 461, 462, 463, 892, 893, 894, 895, 896, 1047, 1167,
  471, 545, 891,
]);

const ROUTE_BITMAP_IMAGES = Object.freeze([
  Object.freeze([1407, 0]), Object.freeze([1155, 0]), Object.freeze([1155, 2]),
  Object.freeze([1156, 1]), Object.freeze([1156, 2]), Object.freeze([1157, 2]),
  Object.freeze([1157, 3]), Object.freeze([505, 19]), Object.freeze([505, 20]),
  Object.freeze([1183, 9]), Object.freeze([1183, 10]),
  Object.freeze([32, 1]),
]);

/** Pressed-variant swaps keyed by the wired panel name (`ROUTE_WIRING`). */
const ROUTE_PRESS_SWAPS = Object.freeze([
  Object.freeze({ panel: 'InvitationBtn', set: 896, rest: 0, pressed: 2 }),
  Object.freeze({ panel: 'FriendBtn', set: 896, rest: 4, pressed: 6 }),
  Object.freeze({ panel: 'GiftBoxBtn', set: 896, rest: 8, pressed: 10 }),
  Object.freeze({ panel: 'FilmBuyBtn', set: 892, rest: 0, pressed: 2 }),
  Object.freeze({ panel: 'TokenBuyBtn', set: 893, rest: 0, pressed: 2 }),
  Object.freeze({ panel: 'CashBuyBtn', set: 894, rest: 0, pressed: 2 }),
  Object.freeze({ panel: 'CPI_Icon', set: 1167, rest: 0, pressed: 2 }),
  Object.freeze({ panel: 'ExtraBtn', set: 460, rest: 7, pressed: 9 }),
  Object.freeze({ panel: 'ShopBtn', set: 460, rest: 26, pressed: 28 }),
  Object.freeze({ panel: 'ReflashBtn', set: 460, rest: 3, pressed: 5 }),
  Object.freeze({ panel: 'OptionBtn', set: 460, rest: 40, pressed: 42 }),
  Object.freeze({ panel: 'CollectionBtn', set: 460, rest: 45, pressed: 47 }),
]);

const SUB_KIND = 2;
const EXTRA_KIND = 3;
const PART_KIND = 0;
const FORM43_CHAPTER_TITLE_W = 608;
const FORM43_CHAPTER_TITLE_RECT = Object.freeze({ y: 60, w: 608, h: 197 });
const EMBLEM_SET_NO = 463;
const PORTRAIT_SET_NO = 471;
const ROUTE_ANIMATED_DATA = Object.freeze(new Set([34, 37, 40, 50, 51, 58]));

function makeRouteCuts(count, overrides) {
  const cuts = Array(count).fill(0);
  if (overrides && typeof overrides === 'object') {
    for (const key of Object.keys(overrides)) cuts[Number(key)] = overrides[key];
  }
  return Object.freeze(cuts);
}

const ROUTE_ANIM_FALLBACK = Object.freeze({
  34: makeRouteCuts(20),
  37: makeRouteCuts(16),
  40: makeRouteCuts(30, { 0: 20 }),
  50: makeRouteCuts(20, { 0: 70 }),
  51: makeRouteCuts(20, { 10: 10 }),
  58: makeRouteCuts(20, { 0: 10 }),
});

function positiveSize(value, fallback) {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function finiteOr(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}

function firstFinite(values) {
  for (const value of values) {
    if (Number.isFinite(value)) return value;
  }
  return null;
}

/** Live-surface size for one paint call (`plan` wins, then the frame). */
function routeViewSize(frame, plan) {
  const viewW = positiveSize(plan?.viewW ?? plan?.width ?? plan?.surface?.width ?? frame?.viewW, 960);
  const viewH = positiveSize(plan?.viewH ?? plan?.height ?? plan?.surface?.height ?? frame?.viewH, 640);
  return { viewW, viewH };
}

function rectLike(value) {
  if (!value || typeof value !== 'object') return null;
  const w = value.w ?? value.width;
  const h = value.h ?? value.height;
  if (![value.x, value.y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return null;
  return { x: value.x, y: value.y, w, h };
}

function withCanvasState(ctx2d, paint) {
  if (typeof ctx2d?.save !== 'function' || typeof ctx2d?.restore !== 'function') return paint();
  ctx2d.save();
  try {
    return paint();
  } finally {
    ctx2d.restore();
  }
}

function drawTextCentered(ctx2d, spec) {
  if (typeof ctx2d?.fillText !== 'function' || !spec?.text) return 0;
  const font = ROP5_FONT_SLOTS.slot1;
  const measuredW = measureRop5Text(ctx2d, spec.text, font);
  const boxW = Math.max(16, Math.round(spec.maxW ?? 0), Math.ceil(measuredW) + 8);
  const boxH = Math.max(font.height, Math.round(spec.fontSize ?? 0));
  const x = Math.round(spec.x - boxW / 2);
  const y = Math.round(spec.y - boxH / 2);
  return paintRop5TextBlock(ctx2d, {
    text: spec.text,
    x,
    y,
    w: boxW,
    h: boxH,
    align: 'center',
    valign: 'middle',
    wrap: false,
    font,
    fill: spec.fill ?? '#ffffff',
    outline: spec.outline ?? '#080c14',
    strokeWidth: 2,
  });
}

/** Swap the rest sprite of the pressed panel to its pressed variant. */
function swapPressedOps(ops, pressedPanel) {
  const entry = ROUTE_PRESS_SWAPS.find((candidate) => candidate.panel === pressedPanel);
  if (!entry) return ops;
  return ops.map((op) => {
    const sprite = op?.sprite;
    if (!sprite || sprite.dataIdx !== entry.rest) return op;
    if (op.panel !== entry.panel && !(sprite.setNo === entry.set && sprite.dataIdx === entry.rest)) return op;
    return { ...op, sprite: { ...sprite, dataIdx: entry.pressed } };
  });
}

function paintOps(ctx2d, ops, view, assets) {
  if (!assets || typeof assets.spriteSet !== 'function' || !ops?.length) return 0;
  try {
    return paintRoP5Scene(ctx2d, { ops, viewW: view.viewW, viewH: view.viewH }, assets) || 0;
  } catch {
    /* expected: a missing sprite set paints nothing (native silent skip) */
    return 0;
  }
}

const CORNER_DATA_IDXS = new Set([7, 26, 40, 45]);
const CONSTRUCTED_SETS = new Set([72, 512, 545, 895]);
const SPRITE_KEY_BUCKETS = new Map([
  ['460:37', 'shelf'], ['460:0', 'rail'], ['460:44', 'drop'], ['460:30', 'crest'],
]);
const PANEL_BUCKETS = new Map([
  ['InvitationBtn', 'dock'], ['FriendBtn', 'dock'], ['GiftBoxBtn', 'dock'],
  ['FilmBuyBtn', 'film'], ['TokenBuyBtn', 'token'], ['CashBuyBtn', 'cash'],
  ['ExtraBtn', 'corners'], ['ShopBtn', 'corners'],
  ['OptionBtn', 'corners'], ['CollectionBtn', 'corners'],
]);
const SET_BUCKETS = new Map([
  [470, 'vignette'], [896, 'dock'], [892, 'film'], [893, 'token'], [894, 'cash'],
]);

/** Explicitly enabled offline-hidden control (`show*` flag, or its press). */
function offlineControlEnabled(frame, panel, flag) {
  return frame?.[flag] === true || frame?.pressedPanel === panel;
}

function offlineBucketFor(op, frame) {
  const { setNo, dataIdx } = op.sprite;
  const panel = op.panel ?? null;
  if (panel === 'CPI_Icon' || setNo === 1167) {
    return offlineControlEnabled(frame, 'CPI_Icon', 'showCpiIcon') ? 'cpi' : 'drop';
  }
  const isReflash = setNo === 460 && (dataIdx === 3 || dataIdx === 5);
  if (panel === 'ReflashBtn' || isReflash) {
    return offlineControlEnabled(frame, 'ReflashBtn', 'showReflashBtn') ? 'reflash' : 'drop';
  }
  return null;
}

/** Native Form 43 Z-order bucket for one `frame.spriteOps` entry. */
function spriteOpBucket(op, frame) {
  const sprite = op?.sprite;
  if (op?.kind !== 'sprite' || !sprite || !Number.isInteger(sprite.setNo)) return 'unknown';
  const offline = offlineBucketFor(op, frame);
  if (offline) return offline;
  if (CONSTRUCTED_SETS.has(sprite.setNo)) return 'drop';
  const byKey = SPRITE_KEY_BUCKETS.get(`${sprite.setNo}:${sprite.dataIdx}`);
  if (byKey) return byKey;
  const byPanel = PANEL_BUCKETS.get(op.panel ?? null);
  if (byPanel) return byPanel;
  if (sprite.setNo === 460 && CORNER_DATA_IDXS.has(sprite.dataIdx)) return 'corners';
  return SET_BUCKETS.get(sprite.setNo) ?? 'unknown';
}

/** Partition pressed-swapped sprite ops into native Z-order buckets. */
function partitionRouteSpriteOps(ops, frame) {
  const buckets = {
    shelf: [], vignette: [], unknown: [], dock: [], rail: [], reflash: [],
    film: [], token: [], cash: [], cpi: [], corners: [], crest: [],
  };
  for (const op of Array.isArray(ops) ? ops : []) {
    const name = spriteOpBucket(op, frame);
    if (name !== 'drop') buckets[name].push(op);
  }
  return buckets;
}

function chromeOp(setNo, dataIdx, x, y, panel, role) {
  return {
    kind: 'sprite',
    stage: 'uiForm',
    role: role ?? 'form-card',
    ...(panel ? { panel } : {}),
    x,
    y,
    sprite: { setNo, dataIdx, cutIdx: 0 },
  };
}

function pressedDataIdx(frame, panel, rest) {
  const entry = ROUTE_PRESS_SWAPS.find((candidate) => candidate.panel === panel);
  return entry && frame?.pressedPanel === panel ? entry.pressed : rest;
}

function fallbackChromeOp(frame, setNo, rest, x, y, panel) {
  return chromeOp(setNo, pressedDataIdx(frame, panel, rest), x, y, panel);
}

/** Native fallback for a chrome bucket the tree did not supply at 960x640. */
function bucketFallbackOps(name, frame) {
  if (name === 'shelf') return [chromeOp(460, 37, -159, 215, null, 'form-shelf')];
  if (name === 'vignette') return [chromeOp(470, 0, -159, -79, null, 'form-background')];
  if (name === 'rail') return [chromeOp(460, 0, 0, -79, null, 'form-rail')];
  if (name === 'crest') return [chromeOp(460, 30, 0, 94, null, 'form-banner')];
  if (name === 'dock') {
    return [
      fallbackChromeOp(frame, 896, 0, 211, 555, 'InvitationBtn'),
      fallbackChromeOp(frame, 896, 4, 397, 555, 'FriendBtn'),
      fallbackChromeOp(frame, 896, 8, 584, 555, 'GiftBoxBtn'),
    ];
  }
  if (name === 'corners') {
    return [
      fallbackChromeOp(frame, 460, 7, 5, 514, 'ExtraBtn'),
      fallbackChromeOp(frame, 460, 26, 843, 514, 'ShopBtn'),
      fallbackChromeOp(frame, 460, 40, 862, 432, 'OptionBtn'),
      fallbackChromeOp(frame, 460, 45, 20, 432, 'CollectionBtn'),
    ];
  }
  return [];
}

/**
 * Rail appear leg: the rest `460:0` sidebar swaps to its appear data
 * `460:1` while the form fades in (native tick 10: `460:1` cut 10 at
 * (-10,-79); settled from tick 13 on).
 */
function railAppearOps(ops, assets, tick) {
  const durations = cutDurationsOf(assets, 460, 1, Array(ROUTE_RAIL_APPEAR_TICKS).fill(0));
  const cutIdx = tickCutOf(durations, tick);
  return (ops ?? []).map((op) => (op?.sprite?.setNo === 460 && op.sprite.dataIdx === 0
    ? { ...op, sprite: { ...op.sprite, dataIdx: 1, cutIdx } }
    : op));
}

function paintChromeBucket(ctx2d, bucket, name, env) {
  const { frame, view, assets, appearTick = null } = env;
  let ops = bucket?.length ? bucket : bucketFallbackOps(name, frame);
  if (name === 'rail' && appearTick !== null) ops = railAppearOps(ops, assets, appearTick);
  return paintOps(ctx2d, ops, view, assets);
}

function safeImageAt(assets, setNo, imgNo) {
  if (typeof assets?.imageAt !== 'function') return null;
  try {
    return assets.imageAt(setNo, imgNo) ?? null;
  } catch {
    /* expected: an unmounted image cache silent-skips */
    return null;
  }
}

function imageDrawable(entry) {
  if (!entry) return null;
  if (typeof entry === 'object' && 'drawable' in entry) return entry.drawable ?? null;
  return entry;
}

function drawImageAt(ctx2d, assets, setNo, imgNo, x, y) {
  if (typeof ctx2d?.drawImage !== 'function') return 0;
  const drawable = imageDrawable(safeImageAt(assets, setNo, imgNo));
  if (!drawable) return 0;
  ctx2d.drawImage(drawable, x, y);
  return 1;
}

/** Like `drawImageAt`, but the glyph is clipped to its native panel box. */
function drawClippedImageAt(ctx2d, assets, spec) {
  if (typeof ctx2d?.drawImage !== 'function') return 0;
  const drawable = imageDrawable(safeImageAt(assets, spec.setNo, spec.imgNo));
  if (!drawable) return 0;
  if (!canClipTo(ctx2d, spec.clip)) {
    ctx2d.drawImage(drawable, spec.x, spec.y);
    return 1;
  }
  ctx2d.save();
  try {
    ctx2d.beginPath();
    ctx2d.rect(spec.clip.x, spec.clip.y, spec.clip.w, spec.clip.h);
    ctx2d.clip();
    ctx2d.drawImage(drawable, spec.x, spec.y);
    return 1;
  } finally {
    ctx2d.restore();
  }
}

function numberText(value, minDigits) {
  const n = Math.max(0, Math.trunc(Number.isFinite(value) ? value : 0));
  const text = String(n);
  if (Number.isInteger(minDigits) && minDigits > text.length) return text.padStart(minDigits, '0');
  return text;
}

function bitmapNumberLayout(spec, text, overflow) {
  const digitW = positiveSize(spec.digitW, 12);
  const digitH = positiveSize(spec.digitH, 20);
  const stepX = positiveSize(spec.stepX, digitW);
  const digitWide = text.length > 0 ? (text.length - 1) * stepX + digitW : 0;
  const plusWide = overflow && Number.isFinite(spec.plusImgIdx) ? digitW : 0;
  const totalW = digitWide + plusWide;
  const boxW = finiteOr(spec.w, totalW);
  const baseX = finiteOr(spec.x, 0);
  let startX = baseX;
  if (spec.align === 'right' || spec.align === 'end') startX = baseX + boxW - totalW;
  else if (spec.align === 'center' || spec.align === 'middle') startX = baseX + Math.trunc((boxW - totalW) / 2);
  return { digitW, digitH, stepX, digitWide, totalW, startX, y: finiteOr(spec.y, 0) };
}

/**
 * Native `GameUtilDraw::DrawImageNumber @0x181894` bitmap decimal renderer:
 * clips each decimal digit from the 10-slot strip at `sx = d * digitW`.
 */
export function paintBitmapNumber(ctx2d, assets, spec = {}) {
  if (!ctx2d || typeof ctx2d.drawImage !== 'function' || !assets || !spec) return 0;
  const raw = Number.isFinite(spec.value) ? Math.max(0, Math.trunc(spec.value)) : 0;
  const maxVal = Number.isFinite(spec.maxVal) && spec.maxVal >= 0 ? Math.trunc(spec.maxVal) : null;
  const overflow = maxVal != null && raw > maxVal;
  const value = overflow ? maxVal : raw;
  const text = numberText(value, spec.minDigits);
  const strip = imageDrawable(safeImageAt(assets, spec.imgSet, spec.imgIdx));
  if (!strip) return 0;
  const layout = bitmapNumberLayout(spec, text, overflow);
  let painted = 0;
  for (let i = 0; i < text.length; i += 1) {
    const digit = text.charCodeAt(i) - 0x30;
    if (digit < 0 || digit > 9) continue;
    const dx = layout.startX + i * layout.stepX;
    ctx2d.drawImage(strip, digit * layout.digitW, 0, layout.digitW, layout.digitH,
      dx, layout.y, layout.digitW, layout.digitH);
    painted += 1;
  }
  if (overflow && Number.isFinite(spec.plusImgIdx)) {
    const plus = imageDrawable(safeImageAt(assets, spec.imgSet, spec.plusImgIdx));
    if (plus) {
      ctx2d.drawImage(plus, layout.startX + layout.digitWide, layout.y);
      painted += 1;
    }
  }
  return painted;
}

function paintCompletionRate(ctx2d, assets, nodeX, nodeY, value) {
  const digits = numberText(value, null);
  const totalW = digits.length * 9 + 18;
  const startX = nodeX - Math.floor(totalW / 2);
  let painted = paintBitmapNumber(ctx2d, assets, {
    imgSet: 505, imgIdx: 19, value, digitW: 11, digitH: 18, stepX: 9,
    x: startX, y: nodeY, w: digits.length * 9, align: 'left',
  });
  painted += drawImageAt(ctx2d, assets, 505, 20, startX + digits.length * 9, nodeY);
  return painted;
}

/** Native node kind (0 part / 1 main / 2 sub / 3 main-like) from any row shape. */
function rawNodeKind(button) {
  if (Number.isInteger(button?.nodeKind)) return button.nodeKind;
  if (Number.isInteger(button?.chapterKind)) return button.chapterKind;
  if (Number.isInteger(button?.kind)) return button.kind;
  if (button?.kind === 'part') return PART_KIND;
  if (button?.kind === 'sub') return SUB_KIND;
  if (button?.kind === 'extra') return EXTRA_KIND;
  if (button?.kind === 'main') return 1;
  if (button?.sub === true || button?.isSubChapter === true) return SUB_KIND;
  if (button?.kind === 'route-node' && Number.isInteger(button?.parentNodeIndex)) return SUB_KIND;
  return 1;
}

function isRouteNodeButton(button) {
  if (!button || typeof button !== 'object') return false;
  if (Number.isInteger(button.nodeKind) || Number.isInteger(button.chapterKind)) return true;
  if (button.kind === 'part' || button.kind === 'main' || button.kind === 'sub' || button.kind === 'extra') return true;
  return button.kind === 'route-node'
    || button.role === 'route-node'
    || String(button.panel ?? '').startsWith('RouteNode#')
    || Number.isInteger(button.nodeIndex);
}

/** Detail fields a plan button may have dropped, restored from its row. */
const NODE_DETAIL_FIELDS = Object.freeze([
  'title', 'numeral', 'completion', 'nodeKind', 'chapterKind', 'parent',
  'parentNodeIndex', 'nodeIndex', 'vectorIndex', 'chapter', 'state',
  'visible', 'clipped', 'viewport', 'bgSpriteSet', 'numSpriteSet',
  'titleSpriteSet', 'selected', 'hovered', 'isSelected', 'isHovered',
  'faceIdx', 'faceSet', 'partIdx', 'existDg', 'isFocus', 'hasSub',
  'hasNextMain', 'totalColl', 'pressed',
]);

function enrichRouteNode(button, nodeRows) {
  const matched = nodeRows.find((row) => row?.panel === button.panel)
    ?? nodeRows.find((row) => Number.isInteger(button.nodeIndex) && row?.nodeIndex === button.nodeIndex)
    ?? nodeRows.find((row) => Number.isInteger(button.vectorIndex) && row?.vectorIndex === button.vectorIndex);
  if (!matched) return button;
  const enriched = { ...button };
  for (const field of NODE_DETAIL_FIELDS) {
    if (enriched[field] === undefined && matched[field] !== undefined) enriched[field] = matched[field];
  }
  if (enriched.kind === undefined && matched.kind !== undefined) enriched.kind = matched.kind;
  if (!rectLike(enriched.paintRect) && rectLike(matched.paintRect)) enriched.paintRect = matched.paintRect;
  if (!rectLike(enriched.rect) && rectLike(matched.rect)) enriched.rect = matched.rect;
  return enriched;
}

/** Button-only transient fields overlaid on a raw `nodeRows` entry. */
function buttonOverlayFor(button) {
  if (!button || typeof button !== 'object') return {};
  const overlay = {};
  for (const field of ['pressed', 'selected', 'hovered', 'isFocus', 'isHovered', 'isSelected']) {
    if (button[field] !== undefined) overlay[field] = button[field];
  }
  return overlay;
}

/**
 * Idle persisted scroll reset: when the router carries a scroll offset
 * from an earlier centering (no drag/scroll activity, alpha settled)
 * but the current chapter already sits inside the viewport unscrolled,
 * native Form 43 paints at scroll 0. Legitimate deep-chapter centering
 * and manual scrolls (alpha/drag live) are honored untouched.
 */
function routeScrollResetRows(frame, nodeRows) {
  const scrollAlpha = frame?.routeState?.scrollAlpha;
  if (Number.isFinite(scrollAlpha) && scrollAlpha > 0) return nodeRows;
  if (frame?.dragging === true || frame?.routeState?.dragging === true) return nodeRows;
  const mains = orderedTimelineNodes(nodeRows.filter((node) => paintRectOf(node)
    && rawNodeKind(node) !== PART_KIND && rawNodeKind(node) !== SUB_KIND));
  const current = mains.find((node) => !nodeCleared(node));
  if (!current) return nodeRows;
  const rowScroll = Number.isFinite(current.scrollX) ? current.scrollX : 0;
  if (!(rowScroll > 0)) return nodeRows;
  const rect = paintRectOf(current);
  const viewport = rectLike(frame?.routeViewport) ?? rectLike(current.viewport) ?? { x: 148, w: 812 };
  const unscrolledCenter = rect.x + rowScroll + rect.w / 2;
  if (unscrolledCenter < viewport.x || unscrolledCenter > viewport.x + viewport.w) return nodeRows;
  return nodeRows.map((node) => {
    const rowX = Number.isFinite(node?.scrollX) ? node.scrollX : 0;
    if (!(rowX > 0) || !rectLike(node.paintRect)) return node;
    return {
      ...node,
      paintRect: { ...node.paintRect, x: node.paintRect.x + rowX },
      scrollX: 0,
    };
  });
}

/** Split plan buttons into timeline nodes vs perimeter/scroll controls. */
function partitionRouteButtons(frame) {
  const source = Array.isArray(frame?.buttons) ? frame.buttons : frame?.rows;
  const buttons = (Array.isArray(source) ? source : []).filter(Boolean);
  const rawNodeRows = (Array.isArray(frame?.nodeRows) ? frame.nodeRows : []).filter(Boolean);
  const nodeRows = rawNodeRows.length > 0 ? routeScrollResetRows(frame, rawNodeRows) : rawNodeRows;
  const buttonNodes = buttons.filter(isRouteNodeButton);
  let routeNodes;
  if (nodeRows.length > 0 && buttonNodes.length > 0) {
    // Live router frames carry the full layout in `nodeRows` (locked and
    // offscreen chapters included) while `buttons` keeps only the visible
    // rows; the native timeline paints connectors to the first offscreen
    // chapter, so start from `nodeRows` and overlay button transients.
    routeNodes = nodeRows.filter(isRouteNodeButton).map((row) => {
      const button = buttonNodes.find((candidate) => (row.panel != null && candidate.panel === row.panel)
        || (Number.isInteger(row.nodeIndex) && candidate.nodeIndex === row.nodeIndex));
      return button ? { ...row, ...buttonOverlayFor(button) } : row;
    });
    if (routeNodes.length === 0) {
      routeNodes = buttonNodes.map((button) => enrichRouteNode(button, nodeRows));
    }
  } else if (buttonNodes.length > 0) {
    routeNodes = buttonNodes.map((button) => enrichRouteNode(button, nodeRows));
  } else {
    routeNodes = nodeRows.filter(isRouteNodeButton);
  }
  const otherControls = buttons.filter((button) => !isRouteNodeButton(button));
  return { routeNodes, otherControls };
}

/** Positive integer sprite-set number, or null (missing/non-positive sentinel). */
function positiveSpriteSet(value) {
  return Number.isInteger(value) && value > 0 ? value : null;
}

/** Node explicitly marked selected/current (or pressed) on the frame. */
function isMarkedActiveNode(node, frame) {
  if (!node || typeof node !== 'object') return false;
  if (node.selected === true || node.current === true) return true;
  if (node.isSelected === true || node.isCurrent === true) return true;
  if (node.active === true) return true;
  return nodeIsPressed(frame, node);
}

/** Active node: selected/current, else current-state playable, else first playable, else first. */
function findActiveRouteNode(list, frame) {
  if (!Array.isArray(list) || list.length === 0) return null;
  const marked = list.find((node) => isMarkedActiveNode(node, frame));
  if (marked) return marked;
  const current = list.find((node) => node?.state === 0 && nodePlayable(node));
  if (current) return current;
  const playable = list.find((node) => nodePlayable(node));
  return playable ?? list[0];
}

/** Row in `nodeRows` describing the same node as `node`, if any. */
function matchingNodeRow(node, nodeRows) {
  if (!node || !Array.isArray(nodeRows) || nodeRows.length === 0) return null;
  if (node.panel != null) {
    const byPanel = nodeRows.find((row) => row?.panel === node.panel);
    if (byPanel) return byPanel;
  }
  if (Number.isInteger(node.nodeIndex)) {
    const byIndex = nodeRows.find((row) => row?.nodeIndex === node.nodeIndex);
    if (byIndex) return byIndex;
  }
  if (Number.isInteger(node.vectorIndex)) {
    const byVector = nodeRows.find((row) => row?.vectorIndex === node.vectorIndex);
    if (byVector) return byVector;
  }
  return null;
}

/** Positive `field` set on the node itself or on its `nodeRows` twin. */
function spriteSetFromNode(node, nodeRows, field) {
  const direct = positiveSpriteSet(node?.[field]);
  if (direct != null) return direct;
  return positiveSpriteSet(matchingNodeRow(node, nodeRows)?.[field]);
}

/** Positive `field` set carried directly by the frame (or its marked node). */
function spriteSetFromFrame(frame, field) {
  if (!frame || typeof frame !== 'object') return null;
  const direct = positiveSpriteSet(frame[field]);
  if (direct != null) return direct;
  const selected = positiveSpriteSet(frame.selectedNode?.[field]);
  if (selected != null) return selected;
  const current = positiveSpriteSet(frame.currentNode?.[field]);
  if (current != null) return current;
  return positiveSpriteSet(frame.activeNode?.[field]);
}

/** Positive `field` set on the active `nodeRows` entry (stripped-node scan). */
function spriteSetFromActiveRow(frame, nodeRows, field) {
  const active = findActiveRouteNode(nodeRows, frame);
  return positiveSpriteSet(active?.[field]);
}

function nodeIsHovered(node, frame) {
  if (!node || typeof node !== 'object') return false;
  if (node.hovered === true || node.isHovered === true) return true;
  const panel = node.panel;
  if (panel == null) return false;
  const hover = frame?.hoveredPanel ?? frame?.hoverPanel ?? frame?.hover;
  return hover != null && String(hover) === String(panel);
}

/** Positive `titleSpriteSet`s of the selected/hovered route nodes, in priority order. */
function nodeTitleSets(frame, routeNodes) {
  const nodeRows = Array.isArray(frame?.nodeRows) ? frame.nodeRows.filter(Boolean) : [];
  const sets = [];
  const add = (row) => {
    const setNo = positiveSpriteSet(row?.titleSpriteSet);
    if (setNo != null && !sets.includes(setNo)) sets.push(setNo);
  };
  for (const row of [
    frame?.selectedNode, frame?.currentNode, frame?.activeNode,
    frame?.hoveredNode, frame?.selectedRow, frame?.hoveredRow,
  ]) {
    if (row) add(row);
  }
  for (const row of [...routeNodes, ...nodeRows]) {
    if (isMarkedActiveNode(row, frame) || nodeIsHovered(row, frame)) add(row);
  }
  return sets;
}

/** Form 43 `ChapterTitle` sprite set (`SET_32 +0x10`, EP.1 = 545). */
function resolveRouteTitleSetNo(frame, routeNodes, assets) {
  const marked = nodeTitleSets(frame, routeNodes);
  if (marked.length > 0) return marked[0];
  const nodeRows = Array.isArray(frame?.nodeRows) ? frame.nodeRows.filter(Boolean) : [];
  const active = findActiveRouteNode(routeNodes, frame);
  const fromNode = spriteSetFromNode(active, nodeRows, 'titleSpriteSet');
  if (fromNode != null) return fromNode;
  return spriteSetFromFrame(frame, 'titleSpriteSet')
    ?? spriteSetFromActiveRow(frame, nodeRows, 'titleSpriteSet')
    ?? (assets ? 545 : null);
}

/**
 * Form 43 sprite sets for the active node (`StartUp` @0x15f1be reads the
 * `SET_32` s16 fields at +0x0c/+0x0e/+0x10; EP.1 = 72/512/545). A positive
 * set on the active/selected/hovered node (or its `nodeRows` twin, or the
 * frame) wins; a missing or non-positive sentinel falls back to the EP.1
 * default when assets exist.
 */
function resolveRouteSpriteSets(frame, routeNodes, assets) {
  const nodeRows = Array.isArray(frame?.nodeRows) ? frame.nodeRows.filter(Boolean) : [];
  const active = findActiveRouteNode(routeNodes, frame);
  const bgFromNode = spriteSetFromNode(active, nodeRows, 'bgSpriteSet');
  const numFromNode = spriteSetFromNode(active, nodeRows, 'numSpriteSet');
  const bgSetNo = bgFromNode
    ?? spriteSetFromFrame(frame, 'bgSpriteSet')
    ?? spriteSetFromActiveRow(frame, nodeRows, 'bgSpriteSet')
    ?? (assets ? 72 : null);
  const numSetNo = numFromNode
    ?? spriteSetFromFrame(frame, 'numSpriteSet')
    ?? spriteSetFromActiveRow(frame, nodeRows, 'numSpriteSet')
    ?? (assets ? 512 : null);
  const titleSetNo = resolveRouteTitleSetNo(frame, routeNodes, assets);
  return { bgSetNo, numSetNo, titleSetNo };
}

function requestRouteSet(assets, setNo, requested) {
  if (typeof assets?.requestSet !== 'function') return 0;
  const value = positiveSpriteSet(setNo);
  if (value == null || requested.has(value)) return 0;
  requested.add(value);
  try {
    assets.requestSet(value);
    return 1;
  } catch {
    /* expected: a missing loader keeps the painter's silent-skip contract */
    return 0;
  }
}

function warmRouteBitmaps(assets) {
  if (typeof assets?.requestImage !== 'function') return 0;
  let warmed = 0;
  for (const pair of ROUTE_BITMAP_IMAGES) {
    try {
      assets.requestImage(pair[0], pair[1]);
      warmed += 1;
    } catch {
      /* expected: a failed warm request stays a silent skip */
    }
  }
  return warmed;
}

/** Warm the Form 43 static sets, ChapterTitle sets, and bitmap images. */
function warmRouteAssets(assets, frame, routeNodes, resolved) {
  let warmed = 0;
  if (typeof assets?.requestSet === 'function') {
    const requested = new Set();
    for (const setNo of ROP5_ROUTE_REQUIRED_SETS) {
      warmed += requestRouteSet(assets, setNo, requested);
    }
    warmed += requestRouteSet(assets, resolved?.titleSetNo, requested);
    for (const setNo of nodeTitleSets(frame, routeNodes)) {
      warmed += requestRouteSet(assets, setNo, requested);
    }
  }
  warmed += warmRouteBitmaps(assets);
  return warmed;
}

/** Opaque black base so nothing under Form 43 ever bleeds through. */
function paintRouteBlackBase(ctx2d, view) {
  if (typeof ctx2d?.fillRect !== 'function') return 0;
  return withCanvasState(ctx2d, () => {
    ctx2d.fillStyle = '#000000';
    ctx2d.fillRect(0, 0, view.viewW, view.viewH);
    return 1;
  });
}

/**
 * `cGameMainMenu_BackGround::SetSprite` @0x157274: SET_72:0 (1536x768,
 * six 512px tiles) at the native 83% integer zoom (`floor(viewH*100/768)`
 * percent). Native centering is integer tile math: each 512px tile scales
 * to `round(512*scale)` = 425 device px at 83%, three tiles span 1275px,
 * and the device origin truncates toward zero — at 960x640 the tiles land
 * at (-157, 1), (268, 1), (693, 1) and (-157, 426), (268, 426), (693, 426).
 * The scaled-space anchor therefore ceils to the unscaled integer at or
 * past that device origin (-189 at 960x640), never the naive centred
 * unscaled-round (-190, which lands every tile 1px left).
 */
function paintRouteBackground(ctx2d, bgSetNo, view, assets) {
  const op = {
    kind: 'sprite',
    stage: 'uiForm',
    role: 'route-bg',
    sprite: { setNo: bgSetNo, dataIdx: 0, cutIdx: 0 },
  };
  const zoomPct = Math.max(1, Math.floor((view.viewH * 100) / 768));
  const scale = zoomPct / 100;
  const tileW = Math.max(1, Math.round(512 * scale));
  const originX = Math.trunc((view.viewW - tileW * 3) / 2);
  const canScale = typeof ctx2d?.save === 'function'
    && typeof ctx2d?.scale === 'function'
    && typeof ctx2d?.restore === 'function';
  if (!canScale) {
    return paintOps(ctx2d, [{ ...op, x: originX, y: 1 }], view, assets);
  }
  const bgX = Math.ceil(originX / scale);
  const scaledView = { viewW: Math.ceil(view.viewW / scale), viewH: 768 };
  ctx2d.save();
  try {
    ctx2d.scale(scale, scale);
    return paintOps(ctx2d, [{ ...op, x: bgX, y: 1 }], scaledView, assets);
  } finally {
    ctx2d.restore();
  }
}

/**
 * Chapter numeral (`_pnlChapterNumer__OnDraw` @0x15e50c) at (0, 0): data 1
 * carries part dx=-80/dy=0 at 10% alpha (26/255), landing at (-80, 0).
 * ARM32 `cGameMainMenuForm` advances the `SET_512` numeral one cut per
 * Form 43 Draw (`drawCount`, not raw `ProcessTick`): prior draws
 * `0..8` draw `512:1` at `tickCutOf(durations, drawCount)`, and once
 * `drawCount >= cutCount - 1` (9 of the shipped 10) it settles
 * permanently on `512:0:0`. Static frames carry `drawCount = 0` and
 * naturally draw `512:1:0` (as in `routemap_hub_rest`).
 */
function routeNumeralSprite(numSetNo, assets, drawCount) {
  const durations = cutDurationsOf(assets, numSetNo, 1, Array(10).fill(0));
  const cutCount = durations?.length || 10;
  const settleAt = Math.max(1, cutCount - 1);
  if (drawCount >= settleAt) {
    return { setNo: numSetNo, dataIdx: 0, cutIdx: 0 };
  }
  return { setNo: numSetNo, dataIdx: 1, cutIdx: tickCutOf(durations, drawCount) };
}

function paintRouteNumeral(ctx2d, numSetNo, view, assets, drawCount) {
  const op = {
    kind: 'sprite',
    stage: 'uiForm',
    role: 'route-numeral',
    x: 0,
    y: 0,
    sprite: routeNumeralSprite(numSetNo, assets, drawCount),
  };
  return paintOps(ctx2d, [op], view, assets);
}

/** ChapterTitle (`_pnlChapterTitle__OnDraw` @0x15e198, form-43 reg 1). */
function paintRouteTitle(ctx2d, titleSetNo, view, assets) {
  if (titleSetNo == null) return 0;
  const op = {
    kind: 'sprite',
    stage: 'uiForm',
    role: 'route-title',
    x: Math.max(0, view.viewW - FORM43_CHAPTER_TITLE_W),
    y: FORM43_CHAPTER_TITLE_RECT.y,
    sprite: { setNo: titleSetNo, dataIdx: 0, cutIdx: 0 },
  };
  return paintOps(ctx2d, [op], view, assets);
}

function alphaFraction(value) {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const fraction = value <= 1 ? value : value / 100;
  return Math.max(0, Math.min(1, fraction));
}

function paintRouteOverlay(ctx2d, view, alphaValue) {
  const alpha = alphaFraction(alphaValue);
  if (alpha <= 0 || typeof ctx2d?.fillRect !== 'function') return 0;
  const previous = ctx2d.globalAlpha;
  ctx2d.fillStyle = '#000000';
  ctx2d.globalAlpha = alpha;
  try {
    ctx2d.fillRect(0, 0, view.viewW, view.viewH);
  } finally {
    ctx2d.globalAlpha = previous;
  }
  return 1;
}

/**
 * `cGameMainMenu_BackGround` fade (`SetAlphaValue(100, -12)` at Form 43
 * StartUp): the host BG singleton owns the -12-per-Draw counter and
 * republishes the current byte on the frame; the painter overlays it
 * verbatim over `SET_72` (before the `SET_470` vignette). Static
 * captures arrive pre-settled by the oracle's BG warmup draws, so the
 * byte is absent/0 and no black rect paints. During the rail appear
 * leg the caller overlays the opaque opening cover instead.
 */
function resolveBgFadeAlpha(frame) {
  return firstFinite([
    frame?.routeState?.bgFadeAlpha, frame?.bgFadeAlpha,
    frame?.routeState?.entryBgFadeAlpha, frame?.entryBgFadeAlpha,
  ]) ?? 0;
}

function resolveFadeOutAlpha(frame) {
  return firstFinite([frame?.routeState?.fadeOutAlpha, frame?.fadeOutAlpha]) ?? 0;
}

function routeCurrencies(frame) {
  const source = frame?.routeState?.currencies ?? frame?.currencies ?? null;
  const c = source && typeof source === 'object' ? source : {};
  const film = firstFinite([c.film, c.curFilm]);
  const maxFilm = firstFinite([c.maxFilm, c.filmMax]);
  const token = firstFinite([c.token, c.curToken, c.coin, c.curCoin]);
  const cash = firstFinite([c.cash, c.curCash]);
  const recharge = firstFinite([
    c.rechargeSeconds, c.rechargeSec, c.rechargeTime, c.recharge,
    frame?.routeState?.rechargeSeconds, frame?.routeState?.rechargeTime,
  ]);
  return {
    film: film ?? 5,
    maxFilm: maxFilm ?? 5,
    token: token ?? 0,
    cash: cash ?? 0,
    rechargeSeconds: recharge ?? 0,
  };
}

function routePlusOp(x) {
  return chromeOp(895, 0, x, 0, null, 'form-resource-plus');
}

function routeDividerOp(x) {
  return chromeOp(460, 44, x, 6, null, 'route-divider');
}

/** Native Form 43 panel clips (`1_42.bin` N38..N46): the 892/893 panel
 *  art overflows its panel by 1-9px, so tree-supplied panel ops are clipped
 *  to the panel rect at the canvas seam (the scene planner drops `op.clip`);
 *  the synthetic fallback op paints at the art origin for the 960 frame. */
const FILM_PANEL_CLIP = Object.freeze({ x: 395, y: 3, w: 159, h: 50 });
const FILM_SLASH_CLIP = Object.freeze({ x: 499, y: 17, w: 8, h: 20 });
const TOKEN_PANEL_CLIP = Object.freeze({ x: 591, y: 3, w: 159, h: 50 });

function topCurrencyOps(bucket, frame, spec) {
  return bucket?.length ? bucket : [fallbackChromeOp(frame, spec.setNo, 0, spec.x, spec.y, spec.panel)];
}

/** Paint one top-bar currency panel, clipped to its native panel box. */
function paintTopCurrency(ctx2d, bucket, frame, spec, view, assets) {
  const ops = topCurrencyOps(bucket, frame, spec);
  if (!bucket?.length || !canClipTo(ctx2d, spec.clip)) return paintOps(ctx2d, ops, view, assets);
  ctx2d.save();
  try {
    ctx2d.beginPath();
    ctx2d.rect(spec.clip.x, spec.clip.y, spec.clip.w, spec.clip.h);
    ctx2d.clip();
    return paintOps(ctx2d, ops, view, assets);
  } finally {
    ctx2d.restore();
  }
}

function paintRechargeTimer(ctx2d, view, assets, seconds) {
  let painted = paintOps(ctx2d, [{
    kind: 'sprite', stage: 'uiForm', role: 'route-recharge-bg',
    x: 331, y: 12, sprite: { setNo: 891, dataIdx: 0, cutIdx: 0 },
  }], view, assets);
  const total = Math.max(0, Math.min(359999, Math.trunc(finiteOr(seconds, 0))));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const y = 29;
  painted += paintBitmapNumber(ctx2d, assets, {
    imgSet: 1156, imgIdx: 2, value: hours, minDigits: 2,
    digitW: 10, digitH: 16, stepX: 10, x: 323, y, w: 20, align: 'left',
  });
  painted += drawImageAt(ctx2d, assets, 1156, 1, 343, y);
  painted += paintBitmapNumber(ctx2d, assets, {
    imgSet: 1156, imgIdx: 2, value: minutes, minDigits: 2,
    digitW: 10, digitH: 16, stepX: 10, x: 348, y, w: 20, align: 'left',
  });
  painted += drawImageAt(ctx2d, assets, 1156, 1, 368, y);
  painted += paintBitmapNumber(ctx2d, assets, {
    imgSet: 1156, imgIdx: 2, value: secs, minDigits: 2,
    digitW: 10, digitH: 16, stepX: 10, x: 373, y, w: 20, align: 'left',
  });
  return painted;
}

/** Native top resource bar: 892/film/895/divider, 893/token/895, 894/cash/895. */
function paintRouteTopBar(ctx2d, frame, view, assets, buckets = {}) {
  if (!assets) return 0;
  const cur = routeCurrencies(frame);
  let painted = paintTopCurrency(ctx2d, buckets.film, frame,
    { setNo: 892, panel: 'FilmBuyBtn', x: 436, y: 3, clip: FILM_PANEL_CLIP }, view, assets);
  painted += paintBitmapNumber(ctx2d, assets, {
    imgSet: 1155, imgIdx: 0, value: cur.film, digitW: 12, digitH: 20, stepX: 12,
    x: 452, y: 17, w: 48, align: 'right', maxVal: 999, plusImgIdx: 2,
  });
  painted += paintBitmapNumber(ctx2d, assets, {
    imgSet: 1157, imgIdx: 2, value: cur.maxFilm, digitW: 12, digitH: 20, stepX: 12,
    x: 507, y: 17, w: 120, align: 'left',
  });
  painted += drawClippedImageAt(ctx2d, assets, { setNo: 1157, imgNo: 3, x: 499, y: 17, clip: FILM_SLASH_CLIP });
  if (cur.film < cur.maxFilm) painted += paintRechargeTimer(ctx2d, view, assets, cur.rechargeSeconds);
  painted += paintOps(ctx2d, [routePlusOp(515)], view, assets);
  painted += paintOps(ctx2d, [routeDividerOp(578)], view, assets);
  painted += paintTopCurrency(ctx2d, buckets.token, frame,
    { setNo: 893, panel: 'TokenBuyBtn', x: 632, y: 3, clip: TOKEN_PANEL_CLIP }, view, assets);
  painted += paintBitmapNumber(ctx2d, assets, {
    imgSet: 1155, imgIdx: 0, value: cur.token, digitW: 12, digitH: 20, stepX: 12,
    x: 651, y: 17, w: 72, align: 'right', maxVal: 99999, plusImgIdx: 2,
  });
  painted += paintOps(ctx2d, [routePlusOp(714)], view, assets);
  painted += paintOps(ctx2d, [routeDividerOp(779)], view, assets);
  painted += paintTopCurrency(ctx2d, buckets.cash, frame,
    { setNo: 894, panel: 'CashBuyBtn', x: 839, y: 3 }, view, assets);
  painted += paintBitmapNumber(ctx2d, assets, {
    imgSet: 1155, imgIdx: 0, value: cur.cash, digitW: 12, digitH: 20, stepX: 12,
    x: 860, y: 17, w: 48, align: 'right', maxVal: 999, plusImgIdx: 2,
  });
  painted += paintOps(ctx2d, [routePlusOp(899)], view, assets);
  return painted;
}

function paintRectOf(button) {
  return rectLike(button?.paintRect) ?? rectLike(button?.rect) ?? rectLike(button?.abs);
}

function nodeVisible(button) {
  return button?.visible !== false;
}

function routeStateName(button) {
  const state = button?.state;
  return typeof state === 'string' ? state.toUpperCase() : state;
}

function nodeLocked(button) {
  const state = routeStateName(button);
  return button?.locked === true || state === 1 || state === 'LOCKED';
}

function nodeCleared(button) {
  const state = routeStateName(button);
  return state === 3 || state === 'CLEARED';
}

function nodeNewOpen(button) {
  const state = routeStateName(button);
  return state === 2 || state === 'NEWOPEN';
}

function nodePlayable(button) {
  if (button?.playable === false || button?.playable === 0) return false;
  return rawNodeKind(button) !== PART_KIND && !nodeLocked(button);
}

/** Emblem centre: SET_463 parts sit around (0,0), so the anchor is the centre. */
function emblemCenter(rect) {
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
}

/**
 * Native Form 43 visual timeline offset: when the timeline begins with a
 * Part divider, every emblem centre shifts -98px at design width (Part 0
 * centre x=128-scrollX at 960x640). Applied only here in the painter;
 * `routeNodeRows` paintRect layout is unchanged.
 */
const ROUTE_PART_SHIFT_X = -98;
function timelineShiftX(routeNodes, view) {
  const painted = (Array.isArray(routeNodes) ? routeNodes : []).filter((node) => paintRectOf(node));
  const first = orderedTimelineNodes(painted)[0];
  if (!first || rawNodeKind(first) !== PART_KIND) return 0;
  const scale = (view?.viewW ?? 960) / 960;
  return Math.round(ROUTE_PART_SHIFT_X * scale);
}

function visualNodeCenter(node, shiftX) {
  const center = nodeCenter(node);
  return center ? { x: center.x + (shiftX ?? 0), y: center.y } : null;
}

function nodeIsPressed(frame, button) {
  if (button?.pressed === true) return true;
  const pressed = frame?.pressedPanel;
  if (pressed == null) return false;
  if (pressed === button?.panel) return true;
  return Number.isInteger(button?.nodeIndex) && String(pressed) === String(button.nodeIndex);
}

function modulo(value, size) {
  return ((value % size) + size) % size;
}

function loadCutDurations(assets, dataIdx) {
  if (!ROUTE_ANIMATED_DATA.has(dataIdx)) return null;
  let data = null;
  try {
    const parsed = assets?.spriteSet?.(EMBLEM_SET_NO);
    const datas = parsed?.spriteDatas ?? parsed?.datas;
    data = datas?.[dataIdx] ?? null;
  } catch {
    /* expected: an unresolved set uses the shipped cut-duration table */
    data = null;
  }
  const cuts = data?.cuts;
  if (Array.isArray(cuts) && cuts.length > 0) {
    return cuts.map((cut) => (typeof cut === 'number' ? cut : finiteOr(cut?.duration, 0)));
  }
  if (Number.isInteger(data?.cutCount) && data.cutCount > 0) return Array(data.cutCount).fill(0);
  return ROUTE_ANIM_FALLBACK[dataIdx] ?? null;
}

function animatedCutDurations(anim, dataIdx) {
  if (!anim.cache.has(dataIdx)) anim.cache.set(dataIdx, loadCutDurations(anim.assets, dataIdx));
  return anim.cache.get(dataIdx);
}

function cutIndexFor(anim, dataIdx) {
  if (!anim) return 0;
  const durations = animatedCutDurations(anim, dataIdx);
  if (!durations || durations.length === 0) return 0;
  let total = 0;
  for (const duration of durations) total += Math.max(0, Math.trunc(duration)) + 1;
  if (total <= 0) return 0;
  let pos = modulo(anim.tick, total);
  for (let i = 0; i < durations.length; i += 1) {
    const span = Math.max(0, Math.trunc(durations[i])) + 1;
    if (pos < span) return i;
    pos -= span;
  }
  return 0;
}

/** Parent main button for a branch line, by nodeIndex then vector position. */
function parentButtonFor(button, routeNodes) {
  const candidates = [button?.parentNodeIndex, button?.parent];
  for (const candidate of candidates) {
    if (!Number.isInteger(candidate)) continue;
    const byIndex = routeNodes.find((node) => node.nodeIndex === candidate);
    if (byIndex) return byIndex;
    const byVector = routeNodes.find((node) => node.vectorIndex === candidate);
    if (byVector) return byVector;
  }
  const byPosition = Number.isInteger(button?.parent) && button.parent >= 0 && button.parent < routeNodes.length
    ? routeNodes[button.parent]
    : null;
  return byPosition ?? null;
}

function nodeOrderRank(node, index) {
  if (Number.isInteger(node?.nodeIndex)) return node.nodeIndex;
  if (Number.isInteger(node?.chapter)) return node.chapter;
  return index;
}

/**
 * Sequential-chain lock: the first uncleared main chapter is the current
 * (playable) one; every later uncleared main with no recorded progress
 * is locked even when the router model marks it playable/state 0 (live
 * `rop5BuildRouteModel` fresh frames carry state 0 + completion 0 on all
 * chapters, while native fresh progress locks chapter 2+ behind the
 * uncleared current chapter). Mains with recorded completion keep their
 * modelled playability (synthetic all-open routes, mid-game saves).
 */
function chainLockedMainNodes(routeNodes) {
  const mains = orderedTimelineNodes(
    (Array.isArray(routeNodes) ? routeNodes : []).filter((node) => paintRectOf(node)
      && rawNodeKind(node) !== PART_KIND && rawNodeKind(node) !== SUB_KIND),
  );
  const firstUncleared = mains.findIndex((node) => !nodeCleared(node));
  const locked = new Set();
  if (firstUncleared < 0) return locked;
  for (let i = firstUncleared + 1; i < mains.length; i += 1) {
    const node = mains[i];
    const completion = Number.isFinite(node?.completion) ? Math.trunc(node.completion) : 0;
    if (!nodeCleared(node) && completion === 0) locked.add(node);
  }
  return locked;
}

/** Effective playability: explicit state plus the sequential chain lock. */
function makePlayableOf(routeNodes) {
  const locked = chainLockedMainNodes(routeNodes);
  return (node) => nodePlayable(node) && !locked.has(node);
}

function selectFocusNode(routeNodes, playableOf = nodePlayable) {
  // The router's focus marker may sit on an offscreen tail node; the
  // native focus halo only ever paints on a visible chapter.
  const explicit = routeNodes.find((node) => node?.isFocus === true && nodeVisible(node));
  if (explicit) return explicit;
  let best = null;
  let bestRank = Infinity;
  for (let i = 0; i < routeNodes.length; i += 1) {
    const node = routeNodes[i];
    const kind = rawNodeKind(node);
    if (!nodeVisible(node) || kind === PART_KIND || kind === SUB_KIND) continue;
    if (!playableOf(node) || nodeCleared(node)) continue;
    const rank = nodeOrderRank(node, i);
    if (rank < bestRank) { best = node; bestRank = rank; }
  }
  return best;
}

/** Main emblem: 463:22 when cleared/completed, 463:23 when current or locked. */
function nodeCardIndex(node) {
  if (rawNodeKind(node) === SUB_KIND) return nodeCleared(node) ? 20 : 26;
  return nodeCleared(node) ? 22 : 23;
}

function nodeFaceSet(node) {
  const direct = positiveSpriteSet(node?.faceSet) ?? positiveSpriteSet(node?.portraitSet);
  return direct ?? PORTRAIT_SET_NO;
}

function nodeFaceIdx(node) {
  const candidates = [node?.faceIdx, node?.faceIndex, node?.portraitIdx, node?.portraitIndex];
  for (const value of candidates) {
    if (Number.isInteger(value) && value >= 0) return value;
  }
  if (Number.isInteger(node?.chapter) && node.chapter >= 0) return node.chapter;
  if (Number.isInteger(node?.nodeIndex) && node.nodeIndex >= 0) return node.nodeIndex;
  return 0;
}

function routeSpriteOp(node, setNo, point, dataIdx, cutIdx, role) {
  return {
    kind: 'sprite',
    stage: 'uiForm',
    role,
    panel: node?.panel ?? null,
    x: point.x,
    y: point.y,
    sprite: { setNo, dataIdx, cutIdx: cutIdx ?? 0 },
  };
}

function nodePartOps(node, ctx) {
  const rect = paintRectOf(node);
  if (!rect) return [];
  const center = visualNodeCenter(node, ctx?.shiftX ?? 0);
  let partIdx = 0;
  if (Number.isInteger(node?.partIdx)) partIdx = node.partIdx;
  else if (Number.isInteger(node?.faceIdx)) partIdx = node.faceIdx;
  const dataIdx = nodeLocked(node) ? 8 + partIdx : partIdx;
  return [routeSpriteOp(node, EMBLEM_SET_NO, center, dataIdx, 0, 'route-part-medallion')];
}

function nodeTapBurstOp(node, ctx, x, y) {
  const burst = ctx.frame?.routeState?.tapBurst;
  if (!burst || node?.nodeIndex == null) return null;
  const matches = burst.nodeIndex === node.nodeIndex || String(burst.nodeIndex) === String(node.nodeIndex);
  if (!matches) return null;
  const rawCut = Number.isFinite(burst.cutIdx) ? Math.trunc(burst.cutIdx) : 0;
  const cutIdx = Math.max(0, Math.min(14, rawCut));
  return routeSpriteOp(node, EMBLEM_SET_NO, { x, y }, 57, cutIdx, 'route-tap-burst');
}

function nodeStatusOps(node, ctx, x, y) {
  const point = { x, y };
  if (nodeCleared(node)) {
    return [routeSpriteOp(node, EMBLEM_SET_NO, point, 50, cutIndexFor(ctx.anim, 50), 'route-clear')];
  }
  if (nodeNewOpen(node)) {
    return [routeSpriteOp(node, EMBLEM_SET_NO, point, 51, cutIndexFor(ctx.anim, 51), 'route-new')];
  }
  return [];
}

function nodeFrameOps(node, ctx, x, y, playable, isFocus) {
  if (!playable) return [];
  const pressed = nodeIsPressed(ctx.frame, node);
  if (isFocus && !pressed) {
    const d35 = cutDurationsOf(ctx.assets, EMBLEM_SET_NO, 35, Array(9).fill(0));
    const d34 = cutDurationsOf(ctx.assets, EMBLEM_SET_NO, 34, Array(20).fill(0));
    const enterEnd = Math.max(1, (d35?.length || 9) - 1);
    const loopPeriod = Math.max(1, (d34?.length || 20) - 1);
    const tdc = Math.max(0, Math.trunc(ctx.anim?.timelineDrawCount ?? 0));
    if (tdc < enterEnd) {
      return [routeSpriteOp(node, EMBLEM_SET_NO, { x, y }, 35, tdc, 'route-focus')];
    }
    return [routeSpriteOp(node, EMBLEM_SET_NO, { x, y }, 34, (tdc - enterEnd) % loopPeriod, 'route-focus')];
  }
  const dataIdx = isFocus ? 36 : (pressed ? 39 : 37);
  const role = isFocus ? 'route-focus' : 'route-frame';
  return [routeSpriteOp(node, EMBLEM_SET_NO, { x, y }, dataIdx, cutIndexFor(ctx.anim, dataIdx), role)];
}

function nodeContinueOps(node, ctx, x, y, isFocus) {
  if (!isFocus || node.existDg !== true) return [];
  const pressed = nodeIsPressed(ctx.frame, node);
  const dataIdx = pressed || ctx.anim.tick >= 50 ? 42 : 40;
  return [routeSpriteOp(node, EMBLEM_SET_NO, { x, y }, dataIdx, cutIndexFor(ctx.anim, dataIdx), 'route-continue')];
}

function chapterNodeOps(node, ctx) {
  const rect = paintRectOf(node);
  if (!rect) return [];
  const center = visualNodeCenter(node, ctx.shiftX ?? 0);
  const x = center.x;
  const y = center.y;
  const kind = rawNodeKind(node);
  const playable = ctx.playableOf ? ctx.playableOf(node) : nodePlayable(node);
  const isFocus = ctx.focusNode === node;
  const point = { x, y };
  const ops = [routeSpriteOp(node, EMBLEM_SET_NO, point, nodeCardIndex(node), 0, 'route-emblem')];
  if (playable) {
    ops.push(routeSpriteOp(node, nodeFaceSet(node), point, nodeFaceIdx(node), 0, 'route-face'));
  }
  if (kind === EXTRA_KIND) {
    ops.push(routeSpriteOp(node, EMBLEM_SET_NO, point, 58, cutIndexFor(ctx.anim, 58), 'route-extra-label'));
  }
  ops.push(...nodeFrameOps(node, ctx, x, y, playable, isFocus));
  if (playable) ops.push(...nodeStatusOps(node, ctx, x, y));
  ops.push(...nodeContinueOps(node, ctx, x, y, isFocus));
  const burst = nodeTapBurstOp(node, ctx, x, y);
  if (burst) ops.push(burst);
  return ops;
}

function nodeOpsForNode(node, ctx) {
  if (rawNodeKind(node) === PART_KIND) return nodePartOps(node, ctx);
  return chapterNodeOps(node, ctx);
}

function buildNodeContext(frame, routeNodes, anim, shiftX = 0, assets = null) {
  const mains = routeNodes.filter((node) => nodeVisible(node)
    && rawNodeKind(node) !== PART_KIND && rawNodeKind(node) !== SUB_KIND);
  const playableOf = makePlayableOf(routeNodes);
  return {
    frame, routeNodes, mains, anim, shiftX, playableOf,
    assets: assets ?? anim?.assets ?? null,
    timelineDrawCount: anim?.timelineDrawCount ?? 0,
    focusNode: selectFocusNode(routeNodes, playableOf),
  };
}

function nodeCompletionValue(node, playable = null) {
  if (!(playable ?? nodePlayable(node))) return null;
  const completion = Number.isFinite(node?.completion) ? node.completion : 0;
  return Math.max(0, Math.trunc(completion));
}

function paintNodeCompletion(ctx2d, assets, node, shiftX = 0, playable = null) {
  const value = nodeCompletionValue(node, playable);
  if (value == null) return 0;
  const rect = paintRectOf(node);
  if (!rect) return 0;
  const center = visualNodeCenter(node, shiftX);
  return paintCompletionRate(ctx2d, assets, center.x, center.y + 40, value);
}

/** Headless-only fallback copy (assets === null); live paint uses bitmaps. */
function paintHeadlessNodeCopy(ctx2d, node, shiftX = 0) {
  const rect = paintRectOf(node);
  if (!rect) return 0;
  const center = visualNodeCenter(node, shiftX);
  const maxW = Math.max(32, Math.round(rect.w * 1.4));
  const numeral = node.numeral || node.label || '';
  const title = typeof node.title === 'string' ? node.title : '';
  const completion = Number.isFinite(node.completion) ? node.completion : 0;
  let painted = drawTextCentered(ctx2d, {
    text: numeral,
    x: center.x,
    y: center.y + Math.round(rect.h * 0.52),
    maxW,
    fontSize: Math.max(11, Math.round(rect.h * 0.12)),
    fill: '#ffffff',
    outline: '#080c14',
  });
  painted += drawTextCentered(ctx2d, {
    text: title,
    x: center.x,
    y: center.y + Math.round(rect.h * 0.68),
    maxW,
    fontSize: Math.max(10, Math.round(rect.h * 0.1)),
    fill: '#ffffff',
    outline: '#080c14',
  });
  painted += drawTextCentered(ctx2d, {
    text: `${completion}%`,
    x: center.x,
    y: center.y + Math.round(rect.h * 0.84),
    maxW,
    fontSize: Math.max(10, Math.round(rect.h * 0.09)),
    fill: '#ffffff',
    outline: '#080c14',
  });
  return painted;
}

/** Centre of a node's emblem, or null when it carries no paint box. */
function nodeCenter(button) {
  const rect = paintRectOf(button);
  return rect ? emblemCenter(rect) : null;
}

function connectorDataIdx(source, target, isBranch, playableOf = null) {
  if (isBranch || rawNodeKind(target) === SUB_KIND) {
    if (!nodeCleared(source)) return 33;
    return nodeCleared(target) ? 31 : 32;
  }
  const playable = playableOf ? playableOf(target) : nodePlayable(target);
  return playable ? 29 : 30;
}

/** Native spine step out of a source kind (layout prev-step 0xc3 / 0x9c). */
function spineStepFrom(sourceKind, targetKind) {
  let nativeDist = 314;
  if (sourceKind === PART_KIND && targetKind === PART_KIND) nativeDist = 390;
  else if (sourceKind === PART_KIND) nativeDist = 353;
  else if (targetKind === PART_KIND) nativeDist = 351;
  return { prevStep: sourceKind === PART_KIND ? 195 : 156, nativeDist };
}

/** One SET_463 connector sprite between two emblem centres. */
function connectorOp(from, to, role, dataIdx, sourceNode, targetNode) {
  if (!from || !to) return null;
  let x = Math.round((from.x + to.x) / 2);
  if (role !== 'route-branch' && sourceNode && targetNode) {
    const { prevStep, nativeDist } = spineStepFrom(rawNodeKind(sourceNode), rawNodeKind(targetNode));
    const dist = to.x - from.x;
    const ratio = nativeDist > 0 && Number.isFinite(dist) ? dist / nativeDist : 1;
    x = Math.round(from.x + prevStep * ratio);
  }
  return {
    kind: 'sprite',
    stage: 'uiForm',
    role,
    x,
    y: Math.round((from.y + to.y) / 2),
    sprite: { setNo: EMBLEM_SET_NO, dataIdx, cutIdx: 0 },
  };
}

/**
 * Native connector sprites (`463:29/30`, 235px wide, part dx=-117) whose
 * tile rect leaves the surface entirely never paint (the connector into
 * the first offscreen chapter draws; the next one does not).
 */
const CONNECTOR_PART_DX = -117;
const CONNECTOR_W = 235;
function connectorOnSurface(op, viewW) {
  if (!op || !Number.isFinite(viewW) || viewW <= 0) return true;
  const tileX = op.x + CONNECTOR_PART_DX;
  return tileX + CONNECTOR_W > 0 && tileX < viewW;
}

function timelineConnectorOps(routeNodes, shiftX = 0, viewW = 0) {
  const ops = [];
  const playableOf = makePlayableOf(routeNodes);
  const painted = routeNodes.filter((node) => paintRectOf(node) && rawNodeKind(node) !== SUB_KIND);
  const ordered = orderedTimelineNodes(painted);
  const mains = ordered.filter((node) => rawNodeKind(node) !== PART_KIND);
  const sequence = [];
  if (ordered.length > 0 && rawNodeKind(ordered[0]) === PART_KIND) sequence.push(ordered[0]);
  sequence.push(...mains);
  for (let i = 1; i < sequence.length; i += 1) {
    const source = sequence[i - 1];
    const target = sequence[i];
    if (!nodeVisible(source)) continue;
    const op = connectorOp(visualNodeCenter(source, shiftX), visualNodeCenter(target, shiftX),
      'route-spine', connectorDataIdx(source, target, false, playableOf), source, target);
    if (op && connectorOnSurface(op, viewW)) ops.push(op);
  }
  for (const node of routeNodes) {
    if (!nodeVisible(node) || rawNodeKind(node) !== SUB_KIND) continue;
    const parent = parentButtonFor(node, routeNodes);
    const subCenter = parent ? visualNodeCenter(node, shiftX) : null;
    const parentCenter = parent ? visualNodeCenter(parent, shiftX) : null;
    if (!parentCenter || !subCenter) continue;
    const op = connectorOp(parentCenter, subCenter, 'route-branch',
      connectorDataIdx(parent, node, true, playableOf), parent, node);
    if (op && connectorOnSurface(op, viewW)) ops.push(op);
  }
  return ops;
}

function drawTimelineLines(ctx2d, routeNodes, view, assets, shiftX = 0) {
  return paintOps(ctx2d, timelineConnectorOps(routeNodes, shiftX, view?.viewW ?? 0), view, assets);
}

function routeViewportOf(frame, routeNodes) {
  const fromFrame = rectLike(frame?.routeViewport);
  if (fromFrame) return fromFrame;
  const fromNode = rectLike(routeNodes[0]?.viewport);
  return fromNode ?? rectLike(frame?.viewport);
}

function canClipTo(ctx2d, rect) {
  if (!rect) return false;
  return typeof ctx2d?.save === 'function' && typeof ctx2d?.restore === 'function'
    && typeof ctx2d?.beginPath === 'function' && typeof ctx2d?.rect === 'function'
    && typeof ctx2d?.clip === 'function';
}

function timelineNodePaintX(node) {
  const rect = paintRectOf(node);
  return rect ? rect.x : Number.MAX_SAFE_INTEGER;
}

function compareTimelineNodes(a, b) {
  const dx = timelineNodePaintX(a.node) - timelineNodePaintX(b.node);
  if (dx !== 0) return dx;
  const aPart = rawNodeKind(a.node) === PART_KIND ? 0 : 1;
  const bPart = rawNodeKind(b.node) === PART_KIND ? 0 : 1;
  if (aPart !== bPart) return aPart - bPart;
  return a.index - b.index;
}

/** Native timeline order: by paint x, Part medallion before its chapter node. */
function orderedTimelineNodes(visibleNodes) {
  return visibleNodes
    .map((node, index) => ({ node, index }))
    .sort(compareTimelineNodes)
    .map((entry) => entry.node);
}

/** One timeline node: emblem ops plus completion % (or the headless copy). */
function paintTimelineNode(ctx2d, node, ctxInfo, view, assets) {
  let painted = paintOps(ctx2d, nodeOpsForNode(node, ctxInfo), view, assets);
  const playable = ctxInfo.playableOf ? ctxInfo.playableOf(node) : nodePlayable(node);
  painted += assets
    ? paintNodeCompletion(ctx2d, assets, node, ctxInfo.shiftX ?? 0, playable)
    : paintHeadlessNodeCopy(ctx2d, node, ctxInfo.shiftX ?? 0);
  return painted;
}

function paintTimelineNodes(ctx2d, orderedNodes, ctxInfo, view, assets) {
  let painted = 0;
  for (const node of orderedNodes) painted += paintTimelineNode(ctx2d, node, ctxInfo, view, assets);
  return painted;
}

/**
 * Timeline (connector sprites, cards/portraits/badges, completion %). The
 * connectors and Part medallions paint UNCLIPPED — native Form 43 clips to
 * the full surface, so Part 0 draws whole at (50, 243), left of the 148
 * rail — while chapter nodes paint inside the viewport clip (the
 * `parity-route-clip` rect at `viewport.x`, extended to the surface edge).
 */
function paintRouteTimeline(ctx2d, frame, routeNodes, view, assets, anim) {
  if (anim?.appear) return 0;
  const viewport = routeViewportOf(frame, routeNodes);
  const canClip = canClipTo(ctx2d, viewport);
  const shiftX = timelineShiftX(routeNodes, view);
  const ctxInfo = buildNodeContext(frame, routeNodes, anim, shiftX, assets);
  const ordered = orderedTimelineNodes(routeNodes.filter(nodeVisible));
  const parts = ordered.filter((node) => rawNodeKind(node) === PART_KIND);
  const chapters = ordered.filter((node) => rawNodeKind(node) !== PART_KIND);
  let painted = drawTimelineLines(ctx2d, routeNodes, view, assets, shiftX);
  painted += paintTimelineNodes(ctx2d, parts, ctxInfo, view, assets);
  if (!canClip) return painted + paintTimelineNodes(ctx2d, chapters, ctxInfo, view, assets);
  ctx2d.save();
  ctx2d.beginPath();
  const clipW = Math.max(viewport.w, (view?.viewW ?? 960) - viewport.x);
  ctx2d.rect(viewport.x, viewport.y, clipW, viewport.h);
  ctx2d.clip();
  try {
    return painted + paintTimelineNodes(ctx2d, chapters, ctxInfo, view, assets);
  } finally {
    ctx2d.restore();
  }
}

function scrollButtonFor(frame, otherControls) {
  const inOthers = otherControls.find((button) => button?.panel === 'HScrollBar');
  if (inOthers) return inOthers;
  return (frame?.buttons ?? []).find((button) => button?.panel === 'HScrollBar') ?? null;
}

function nodeScrollField(routeNodes, field) {
  const node = routeNodes.find((candidate) => Number.isFinite(candidate?.[field]));
  return node ? node[field] : null;
}

function scrollMaxOf(carriers) {
  const { frame, plan, scrollButton, routeNodes } = carriers;
  return firstFinite([
    frame?.scrollMax, frame?.routeMetrics?.maxScroll, frame?.metrics?.maxScroll,
    plan?.scrollMax, plan?.routeMetrics?.maxScroll,
    scrollButton?.maxScroll,
    nodeScrollField(routeNodes, 'maxScroll'),
  ]);
}

function scrollXOf(carriers) {
  const { frame, plan, scrollButton, routeNodes } = carriers;
  return firstFinite([
    frame?.scrollX, frame?.routeScrollX, plan?.scrollX, plan?.routeScrollX, scrollButton?.scrollX,
    nodeScrollField(routeNodes, 'scrollX'),
  ]) ?? 0;
}

/** Explicit form-local tick lanes (`null` when the frame carries none). */
function explicitRouteTick(frame, plan) {
  const lanes = [
    frame?.routeTick, frame?.tick, frame?.info?.tick,
    frame?.routeState?.tick, frame?.routeMetrics?.tick, plan?.tick,
    frame?.vmView?.tick,
  ];
  for (const value of lanes) {
    if (Number.isFinite(value) && value >= 0) return Math.max(0, Math.trunc(value));
  }
  return null;
}

/**
 * Stateless form-local tick for one paint: the frame/plan tick lane when
 * carried, else `null` (a static settled capture with no tick history).
 * The painter keeps no clock of its own; every timing derivation below
 * (rail appear, scrollbar fade) reads this lane or the frame's
 * router-owned scroll state.
 */
function resolveRouteTick(frame, plan) {
  return explicitRouteTick(frame, plan);
}

/** Prior Form 43 Draws (`drawCount` lane, clamped `>= 0`). */
function resolveRouteDrawCount(frame, plan) {
  const value = firstFinite([frame?.routeState?.drawCount, frame?.drawCount, plan?.drawCount]) ?? 0;
  return Math.max(0, Math.trunc(value));
}

/** Prior Form 43 Draws with the timeline painted (`timelineDrawCount` lane, clamped `>= 0`). */
function resolveRouteTimelineDrawCount(frame, plan) {
  const value = firstFinite([
    frame?.routeState?.timelineDrawCount, frame?.timelineDrawCount, plan?.timelineDrawCount,
  ]) ?? 0;
  return Math.max(0, Math.trunc(value));
}

/** Shipped `460:1` rail-appear total (13 duration-0 cuts) when unmounted. */
const ROUTE_RAIL_APPEAR_TICKS = 13;

function spriteSetData(assets, setNo, dataIdx) {
  try {
    const parsed = assets?.spriteSet?.(setNo);
    return parsed?.spriteDatas?.[dataIdx] ?? parsed?.datas?.[dataIdx] ?? null;
  } catch {
    /* expected: an unmounted set has no cut table */
    return null;
  }
}

/** Cut durations of `(setNo, dataIdx)` from the mount, or `fallback`. */
function cutDurationsOf(assets, setNo, dataIdx, fallback) {
  const data = spriteSetData(assets, setNo, dataIdx);
  const cuts = data?.cuts;
  if (Array.isArray(cuts) && cuts.length > 0) {
    return cuts.map((cut) => (typeof cut === 'number' ? cut : finiteOr(cut?.duration, 0)));
  }
  if (Number.isInteger(data?.cutCount) && data.cutCount > 0) return Array(data.cutCount).fill(0);
  return fallback ?? null;
}

/** Looping-sprite cut at `tick` (`sum(duration + 1)` spans, wrapping). */
function tickCutOf(durations, tick) {
  if (!durations?.length) return 0;
  let total = 0;
  for (const duration of durations) total += Math.max(0, Math.trunc(duration)) + 1;
  if (total <= 0) return 0;
  let pos = modulo(Math.max(0, Math.trunc(tick) || 0), total);
  for (let i = 0; i < durations.length; i += 1) {
    const span = Math.max(0, Math.trunc(durations[i])) + 1;
    if (pos < span) return i;
    pos -= span;
  }
  return 0;
}

/** Total ticks of the `460:1` rail appear leg (mounted durations win). */
function railAppearTicksOf(assets) {
  const durations = cutDurationsOf(assets, 460, 1, null);
  if (!durations?.length) return ROUTE_RAIL_APPEAR_TICKS;
  let total = 0;
  for (const duration of durations) total += Math.max(0, Math.trunc(duration)) + 1;
  return total > 0 ? total : ROUTE_RAIL_APPEAR_TICKS;
}

/**
 * Form-appear window, derived purely from the frame tick: at tick 10
 * the native frame draws the black fade cover + the `460:1` rail appear
 * and no timeline; by tick 45 it is the settled rest frame. A frame
 * with no tick lane (static settled captures and unit fixtures) and
 * tick 0 stay settled, so rest frames keep their rest paint.
 */
function routeAppearActive(tick, assets) {
  if (!assets || tick == null) return false;
  return tick > 0 && tick < railAppearTicksOf(assets);
}

function routeScrollMetrics(frame, plan, routeNodes, otherControls) {
  const scrollButton = scrollButtonFor(frame, otherControls);
  const carriers = { frame, plan, scrollButton, routeNodes };
  const rawMax = scrollMaxOf(carriers);
  const maxScroll = Number.isFinite(rawMax) && rawMax > 0 ? rawMax : 0;
  const rawX = scrollXOf(carriers);
  const scrollX = maxScroll > 0 ? Math.max(0, Math.min(maxScroll, rawX)) : Math.max(0, rawX);
  return { scrollX, maxScroll };
}

/**
 * HScrollBar pill alpha, stateless: the router owns the scroll fade
 * clock (`routeScrollAlpha`/`routeScrollHold`, advanced per router tick
 * in `routerTickRouteTransient`) and republishes it on
 * `frame.routeState.scrollAlpha` each paint. Frames without that lane
 * paint the pill fully while dragging and hide it otherwise.
 */
function routeScrollAlphaOf(frame) {
  const override = firstFinite([frame?.routeState?.scrollAlpha, frame?.scrollAlpha]);
  if (override !== null) return Math.max(0, Math.min(100, override));
  const dragging = frame?.dragging === true
    || frame?.routeState?.dragging === true
    || frame?.routeState?.draggingScroll === true;
  return dragging ? 100 : 0;
}

/**
 * Native bottom HScrollBar thumb (`_pnlHScrollBar__OnDraw` @0x15e558):
 * reg 88 rect `(0, viewH - 13, viewW, 10)`, no track; the 100x10 grey pill
 * image `1407:0` fades in on scroll/drag and holds before fading out.
 */
function paintRouteScrollbar(ctx2d, spec) {
  const { frame, plan, routeNodes, otherControls, view, assets } = spec;
  const metrics = routeScrollMetrics(frame, plan, routeNodes, otherControls);
  const alpha = routeScrollAlphaOf(frame);
  if (!(alpha > 0) || !assets || typeof ctx2d?.drawImage !== 'function') return 0;
  const drawable = imageDrawable(safeImageAt(assets, 1407, 0));
  if (!drawable) return 0;
  const thumbX = metrics.maxScroll > 0
    ? Math.trunc((metrics.scrollX * (view.viewW - 100)) / metrics.maxScroll)
    : 0;
  const y = view.viewH - 13;
  const previous = ctx2d.globalAlpha;
  ctx2d.globalAlpha = alpha / 100;
  try {
    ctx2d.drawImage(drawable, thumbX, y);
  } finally {
    ctx2d.globalAlpha = previous;
  }
  return 1;
}

/**
 * Key HUD (`KeyUIManager::__Draw_ExtraCount`): once `keyCount > 9`, draw
 * `max(keyCount - 10, 0)` in 1183:9 digits at (800, 17), clamped at 99
 * with the 1183:10 `+` glyph appended.
 */
function paintRouteKeyHud(ctx2d, frame, assets) {
  if (!Number.isFinite(frame?.keyCount) || frame.keyCount <= 9 || !assets) return 0;
  const extra = Math.max(0, Math.trunc(frame.keyCount) - 10);
  const value = Math.min(99, extra);
  const text = String(value);
  let painted = paintBitmapNumber(ctx2d, assets, {
    imgSet: 1183, imgIdx: 9, value, digitW: 20, digitH: 27, stepX: 20,
    x: 800, y: 17, w: text.length * 20, align: 'left',
  });
  if (extra >= 99) painted += drawImageAt(ctx2d, assets, 1183, 10, 800 + text.length * 20, 17);
  return painted;
}

/** First finite `key` value across `containers`, keys in priority order. */
function firstBadgeValue(containers, keys) {
  for (const key of keys) {
    for (const obj of containers) {
      if (obj == null) continue;
      if (Number.isFinite(obj[key])) return obj[key];
    }
  }
  return null;
}

function cleanBadgeCount(value) {
  return value == null ? 0 : Math.max(0, Math.trunc(value));
}

/** Unread badge counts (`GameUtil_UIHandler_UpdateCount` lanes on the frame). */
function routeBadgeCounts(frame) {
  const routeState = frame?.routeState;
  const nested = [frame?.badges, routeState?.badges, frame?.unreadCounts, routeState?.unreadCounts];
  const extra = firstFinite([
    firstBadgeValue([routeState, frame], ['extraCount', 'extraUnreadCount']),
    firstBadgeValue(nested, ['extra']),
  ]);
  const collection = firstFinite([
    firstBadgeValue([routeState, frame], ['collectionCount', 'collectionUnreadCount']),
    firstBadgeValue(nested, ['collection']),
  ]);
  return { extra: cleanBadgeCount(extra), collection: cleanBadgeCount(collection) };
}

/** SET_30 badge variant by digit count (`1..9 -> 1`, `10..99 -> 0`, `>=100 -> 2`). */
function routeBadgeVariant(count) {
  if (count >= 100) return { dataIdx: 2, w: 57, panelW: 33 };
  if (count >= 10) return { dataIdx: 0, w: 46, panelW: 22 };
  return { dataIdx: 1, w: 35, panelW: 11 };
}

/**
 * One corner unread badge: the SET_30 plate at the corner panel origin
 * plus its SET_32 bitmap count in the inset number panel (clip = panel).
 */
function paintRouteBadge(ctx2d, view, assets, count, origin) {
  if (!(count > 0) || !assets) return 0;
  const variant = routeBadgeVariant(count);
  const op = chromeOp(30, variant.dataIdx, origin.x, origin.y, null, 'route-badge');
  op.clip = { x: origin.x, y: origin.y, w: variant.w, h: 34 };
  let painted = paintOps(ctx2d, [op], view, assets);
  const numRect = { x: origin.x + 11, y: origin.y + 9, w: variant.panelW, h: 16 };
  const spec = {
    imgSet: 32, imgIdx: 1, value: count, digitW: 11, digitH: 16, stepX: 11,
    x: numRect.x, y: numRect.y, w: numRect.w, align: 'left',
  };
  if (!canClipTo(ctx2d, numRect)) return painted + paintBitmapNumber(ctx2d, assets, spec);
  ctx2d.save();
  try {
    ctx2d.beginPath();
    ctx2d.rect(numRect.x, numRect.y, numRect.w, numRect.h);
    ctx2d.clip();
    painted += paintBitmapNumber(ctx2d, assets, spec);
  } finally {
    ctx2d.restore();
  }
  return painted;
}

const CORNER_GROUP_BY_PANEL = new Map([
  ['ExtraBtn', 'extra'], ['ShopBtn', 'shop'],
  ['OptionBtn', 'option'], ['CollectionBtn', 'collection'],
]);
const CORNER_GROUP_BY_DATA = new Map([
  [7, 'extra'], [9, 'extra'], [26, 'shop'], [28, 'shop'],
  [40, 'option'], [42, 'option'], [45, 'collection'], [47, 'collection'],
]);

function cornerGroupOf(op) {
  return CORNER_GROUP_BY_PANEL.get(op?.panel)
    ?? CORNER_GROUP_BY_DATA.get(op?.sprite?.dataIdx)
    ?? 'other';
}

/**
 * Perimeter corners in native order, interleaving the unread badges:
 * Extra + badge, Shop, Option, Collection + badge (960x640 anchors,
 * the same lane as the fallback corner ops).
 */
function paintRouteCorners(ctx2d, frame, view, assets, bucket) {
  const ops = bucket?.length ? bucket : bucketFallbackOps('corners', frame);
  const groups = { extra: [], shop: [], option: [], collection: [], other: [] };
  for (const op of ops) groups[cornerGroupOf(op)].push(op);
  const counts = routeBadgeCounts(frame);
  let painted = paintOps(ctx2d, groups.extra, view, assets);
  painted += paintRouteBadge(ctx2d, view, assets, counts.extra, { x: 10, y: 524 });
  painted += paintOps(ctx2d, groups.shop, view, assets);
  painted += paintOps(ctx2d, groups.option, view, assets);
  painted += paintOps(ctx2d, groups.collection, view, assets);
  painted += paintRouteBadge(ctx2d, view, assets, counts.collection, { x: 10, y: 442 });
  painted += paintOps(ctx2d, groups.other, view, assets);
  return painted;
}

/**
 * Paint the native RouteMap page in native Form 43 order: SET_72
 * panoramic BG (opaque black base only when the BG paints nothing),
 * bg fade, SET_545 watermark, 460:37 shelf,
 * 470:0 vignette, the clipped timeline, then the social dock, left rail,
 * top resource bar, perimeter corners, SET_512 numeral, 460:30 crest,
 * the fading 1407:0 HScrollBar pill and the 1183 key HUD.
 * @param {any} ctx2d
 * @param {any} frame router paint frame (see `buildRop5FormPaintPlan`)
 * @param {any} plan `{ viewW, viewH }` live-surface plan
 * @param {any} assets scene assets adapter (`spriteSet`/`spriteImage`/`imageSize`)
 * @returns {number} painted sprite/line/text count
 */
export function paintRoP5RouteMap(ctx2d, frame, plan, assets) {
  if (!ctx2d || !frame) return 0;
  const view = routeViewSize(frame, plan);
  const { routeNodes, otherControls } = partitionRouteButtons(frame);
  const resolved = resolveRouteSpriteSets(frame, routeNodes, assets);
  warmRouteAssets(assets, frame, routeNodes, resolved);
  const tick = resolveRouteTick(frame, plan);
  const drawCount = resolveRouteDrawCount(frame, plan);
  const timelineDrawCount = resolveRouteTimelineDrawCount(frame, plan);
  const appear = routeAppearActive(tick, assets);
  const anim = { assets, tick: tick ?? 0, cache: new Map(), appear, drawCount, timelineDrawCount };
  const swapped = swapPressedOps(frame.spriteOps ?? [], frame.pressedPanel ?? null);
  const buckets = partitionRouteSpriteOps(swapped, frame);
  let painted = paintRouteBackground(ctx2d, resolved.bgSetNo, view, assets);
  if (painted === 0 && assets) painted += paintRouteBlackBase(ctx2d, view);
  // Appear leg: native tick 10 paints the opaque black fade cover over
  // the BG (and no timeline) until the rail appear completes.
  painted += paintRouteOverlay(ctx2d, view, appear ? 100 : resolveBgFadeAlpha(frame));
  painted += paintRouteTitle(ctx2d, resolved.titleSetNo, view, assets);
  const bucketEnv = { frame, view, assets };
  const railEnv = { frame, view, assets, appearTick: appear ? tick : null };
  painted += paintChromeBucket(ctx2d, buckets.shelf, 'shelf', bucketEnv);
  painted += paintChromeBucket(ctx2d, buckets.vignette, 'vignette', bucketEnv);
  painted += paintOps(ctx2d, buckets.unknown, view, assets);
  painted += paintRouteTimeline(ctx2d, frame, routeNodes, view, assets, anim);
  painted += paintChromeBucket(ctx2d, buckets.dock, 'dock', bucketEnv);
  painted += paintChromeBucket(ctx2d, buckets.rail, 'rail', railEnv);
  painted += paintOps(ctx2d, buckets.reflash, view, assets);
  painted += paintRouteTopBar(ctx2d, frame, view, assets, buckets);
  painted += paintOps(ctx2d, buckets.cpi, view, assets);
  painted += paintRouteCorners(ctx2d, frame, view, assets, buckets.corners);
  painted += paintRouteNumeral(ctx2d, resolved.numSetNo, view, assets, drawCount);
  painted += paintChromeBucket(ctx2d, buckets.crest, 'crest', bucketEnv);
  painted += paintRouteScrollbar(ctx2d, { frame, plan, routeNodes, otherControls, view, assets });
  painted += paintRouteKeyHud(ctx2d, frame, assets);
  painted += paintRouteOverlay(ctx2d, view, resolveFadeOutAlpha(frame));
  return painted;
}
