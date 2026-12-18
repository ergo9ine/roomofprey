/** RoP5 native Collection (Form 12, `1_11.bin`) canvas painter.
 *
 * Native mode mounts the verified Collection sub-forms:
 * - Form 12 (`SET_17`) `17:23` background behind the active sub-form,
 * - Form 58 (`SET_21/19/263`) left category rail tabs, unread badges and the
 *   top-right close X inside `(830, 0, 130, 130)`, painted LAST on top of
 *   the active sub-form (55 Intro / 56 Character / 57 Other),
 * - Form 56 (`SET_17/21/1128`) character bust viewer, dossier reader and
 *   arrows,
 * - Form 57 (`SET_17/21/1130`) Other (Casefile/Location/Misc) 4-slot file
 *   list and scrollbar `(390, 203, 24, 310)`,
 * - Form 15 (`SET_16/263`) detail reader,
 * - Profile card grid (`SET_36` xlsx metadata, 42 rows) drawn as native-toned
 *   plates with `SET_13` image-set thumbnails (never `spriteSet(36)`).
 *
 * Typography follows the native slots: Slot 0 `RoP5Yba` for titles, list
 * item titles and detail bodies via `paintRop5TextBlock` (`wrap: true`,
 * CJK wrapping, `\x07`/`\x0b` tags, 2px round-joined black outline); Slot 1
 * `20px "RoP5NanumGothic"` for category tabs, counts and unread badges
 * without faux-bold or 4th-arg `maxW` squashing. Offline unit tests that
 * pass zero mounted sets/assets keep the minimal legacy fallback below.
 * Missing/invalid sprite sets (negative, `65535`, >= 2000) are never
 * requested or drawn, and missing sets silent-skip through `paintRoP5Scene`.
 *
 * @module render/rop5/collection-paint
 */
import { paintRoP5Scene } from './scene.js';
import {
  ROP5_FONT_SLOTS,
  paintRop5TextBlock,
} from './typography.js';
import { describeRoP5NextCut, freshRoP5Anim } from '../core/sprite-anim.js';

const SPRITE_SET_MAX = 2000;
const DESIGN_W = 960;
const DESIGN_H = 640;
const ROP5_TEXT_OUTLINE = '#000000';

function spriteEntry(set, data, role) {
  return Object.freeze({ set, data, role });
}

/** Native Form 12 (`1_11.bin`) rest art: SET_17 background/chrome/rail. */
export const ROP5_FORM12_HYDRATION = Object.freeze({
  panels: Object.freeze([
    'CategoryTab_0', 'CategoryTab_1', 'CategoryTab_2', 'CategoryTab_3', 'CollectionItem_0',
  ]),
  sprites: Object.freeze([
    spriteEntry(17, 23, 'form-background'),
    spriteEntry(17, 0, 'form-chrome'),
    spriteEntry(17, 3, 'form-chrome'),
    spriteEntry(17, 6, 'form-chrome'),
    spriteEntry(17, 9, 'form-chrome'),
    spriteEntry(17, 15, 'form-rail'),
  ]),
  hideSets: Object.freeze([]),
});

/** Sprite sets static preloading must warm for the Collection page. */
export const ROP5_COLLECTION_REQUIRED_SETS = Object.freeze([16, 17, 19, 21, 30, 263, 1127, 1128, 1130]);

const BOTTOM_PANELS = new Set(['PagePrev', 'CollectionCancel', 'PageNext']);
const BOTTOM_KINDS = new Set(['prev', 'cancel', 'next']);

/** Strictly valid native sprite/image set number (`0..1999`; no sentinels). */
function isValidSetNo(value) {
  return Number.isInteger(value) && value >= 0 && value < SPRITE_SET_MAX;
}

function positiveSize(value, fallback) {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/** Live-surface size for one paint call. */
function viewSize(plan) {
  return {
    viewW: positiveSize(plan?.viewW, DESIGN_W),
    viewH: positiveSize(plan?.viewH, DESIGN_H),
  };
}

function rectLike(value) {
  if (!value || typeof value !== 'object') return null;
  const w = value.w ?? value.width;
  const h = value.h ?? value.height;
  if (![value.x, value.y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return null;
  return { x: value.x, y: value.y, w, h };
}

function buttonRect(btn) {
  return rectLike(btn?.rect) ?? rectLike(btn?.paintRect);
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

/* ------------------------- legacy headless fallback ------------------------- */

function drawText(ctx2d, spec) {
  const {
    text, x, y, maxW, fontSize, fill, outline = '#080c14', align,
  } = spec ?? {};
  if (typeof ctx2d?.fillText !== 'function' || !text) return 0;
  return withCanvasState(ctx2d, () => {
    ctx2d.font = `bold ${Math.max(8, Math.round(fontSize))}px "RoP5NanumGothic", sans-serif`;
    ctx2d.textAlign = align;
    ctx2d.textBaseline = 'middle';
    if (typeof ctx2d?.strokeText === 'function') {
      ctx2d.lineWidth = Math.max(1, Math.round(fontSize / 8));
      ctx2d.strokeStyle = outline;
      ctx2d.strokeText(text, x, y, Math.max(16, maxW));
    }
    ctx2d.fillStyle = fill;
    ctx2d.fillText(text, x, y, Math.max(16, maxW));
    return 1;
  });
}

function drawTextLeft(ctx2d, spec) {
  return drawText(ctx2d, { ...spec, align: 'left' });
}

function drawTextCentered(ctx2d, spec) {
  return drawText(ctx2d, { ...spec, align: 'center' });
}

function measureCanvasText(ctx2d, text, fontSize) {
  if (typeof ctx2d?.measureText !== 'function') return Array.from(String(text)).length * fontSize * 0.6;
  const previous = ctx2d.font;
  try {
    ctx2d.font = `bold ${fontSize}px "RoP5NanumGothic", sans-serif`;
    return ctx2d.measureText(text).width;
  } finally {
    ctx2d.font = previous;
  }
}

function wrapCanvasLines(ctx2d, text, maxW, fontSize) {
  const out = [];
  for (const paragraph of String(text ?? '').split(/\r?\n/)) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (!line || measureCanvasText(ctx2d, candidate, fontSize) <= maxW) {
        line = candidate;
      } else {
        out.push(line);
        line = word;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

/** Wrapped text block; returns painted count and lines actually used. */
function paintWrappedBlock(ctx2d, spec) {
  const {
    text, x, y, maxW, fontSize, lineHeight, maxLines = 6, fill, align = 'left',
  } = spec ?? {};
  if (!text) return { painted: 0, lineCount: 0 };
  const lines = wrapCanvasLines(ctx2d, text, maxW, fontSize).slice(0, maxLines);
  let painted = 0;
  lines.forEach((line, i) => {
    painted += drawText(ctx2d, {
      text: line,
      x: align === 'center' ? x + Math.round(maxW / 2) : x,
      y: y + i * lineHeight,
      maxW,
      fontSize,
      fill,
      align,
    });
  });
  return { painted, lineCount: lines.length };
}

function truncateLine(ctx2d, text, maxW, fontSize) {
  const str = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!str || !(maxW > 0)) return '';
  if (measureCanvasText(ctx2d, str, fontSize) <= maxW) return str;
  let out = str;
  while (out.length > 1 && measureCanvasText(ctx2d, `${out}…`, fontSize) > maxW) {
    out = out.slice(0, -1);
  }
  return out.length < str.length ? `${out}…` : out;
}

function paintPlate(ctx2d, rect, spec) {
  if (typeof ctx2d?.fillRect !== 'function') return 0;
  ctx2d.fillStyle = spec.fill;
  ctx2d.fillRect(rect.x, rect.y, rect.w, rect.h);
  if (typeof ctx2d?.strokeRect === 'function' && spec.stroke) {
    ctx2d.lineWidth = spec.lineWidth ?? 1;
    ctx2d.strokeStyle = spec.stroke;
    ctx2d.strokeRect(rect.x + 1, rect.y + 1, Math.max(1, rect.w - 2), Math.max(1, rect.h - 2));
  }
  return 1;
}

/* ----------------------------- shared helpers ------------------------------ */

function validPaintOp(op) {
  if (!op || typeof op !== 'object') return false;
  const sprite = op.sprite;
  if (sprite && typeof sprite === 'object') {
    if (!isValidSetNo(sprite.setNo)) return false;
    if (!Number.isInteger(sprite.dataIdx) || sprite.dataIdx < 0) return false;
  }
  if (op.kind === 'image') {
    const setNo = op.image?.setNo ?? op.setNo;
    const imgNo = op.image?.imgNo ?? op.imgNo;
    if (!isValidSetNo(setNo) || !Number.isInteger(imgNo) || imgNo < 0) return false;
  }
  return true;
}

function paintOps(ctx2d, ops, view, assets) {
  if (!assets || typeof assets.spriteSet !== 'function' || !Array.isArray(ops) || ops.length === 0) return 0;
  const safeOps = ops.filter(validPaintOp);
  if (safeOps.length === 0) return 0;
  let painted = 0;
  for (const op of safeOps) {
    const run = () => paintRoP5Scene(
      ctx2d, { ops: [op], viewW: view.viewW, viewH: view.viewH }, assets,
    ) || 0;
    try {
      // The scene planner drops `op.clip`; honour it here at the ctx seam.
      const clip = rectLike(op.clip) ?? rectLike(op.sprite?.clip);
      painted += clip ? clippedPaint(ctx2d, clip, run) : run();
    } catch {
      /* expected: a missing sprite set paints nothing (native silent skip) */
    }
  }
  return painted;
}

/** Opaque dark base so nothing under Form 12 ever bleeds through. */
function paintOpaqueBase(ctx2d, view) {
  if (typeof ctx2d?.fillRect !== 'function') return 0;
  return withCanvasState(ctx2d, () => {
    ctx2d.fillStyle = '#0a0d12';
    ctx2d.fillRect(0, 0, view.viewW, view.viewH);
    return 1;
  });
}

const FRAME12_REST_OPS = Object.freeze([
  Object.freeze({ setNo: 17, dataIdx: 23, x: -159, y: -79 }),
]);

function presentSpriteKeys(ops) {
  const present = new Set();
  for (const op of ops) {
    const sprite = op?.sprite;
    if (sprite && Number.isInteger(sprite.setNo) && Number.isInteger(sprite.dataIdx)) {
      present.add(`${sprite.setNo}:${sprite.dataIdx}`);
    }
  }
  return present;
}

function frame12SupplementOps(ops) {
  const present = presentSpriteKeys(ops);
  const out = [];
  for (const spec of FRAME12_REST_OPS) {
    if (present.has(`${spec.setNo}:${spec.dataIdx}`)) continue;
    out.push({
      kind: 'sprite',
      stage: 'uiForm',
      role: 'collection-frame',
      x: spec.x,
      y: spec.y,
      sprite: { setNo: spec.setNo, dataIdx: spec.dataIdx, cutIdx: 0 },
    });
  }
  return out;
}

/** Frame ops plus any missing Form 12 rest sprites and SET_263 close X. */
function collectionOps(frame) {
  const raw = Array.isArray(frame?.spriteOps)
    ? frame.spriteOps.filter((op) => op && typeof op === 'object')
    : [];
  const ops = [...raw, ...frame12SupplementOps(raw)];
  if (ops.some((op) => op?.sprite?.setNo === 263)) return ops;
  ops.push({
    kind: 'sprite',
    stage: 'uiForm',
    role: 'form-cancel',
    x: 851,
    y: 0,
    sprite: { setNo: 263, dataIdx: 0, cutIdx: 0 },
  });
  return ops;
}

function isTabButton(btn) {
  if (btn?.kind === 'tab') return true;
  return /^CategoryTab_/.test(String(btn?.panel ?? ''));
}

function isItemButton(btn) {
  if (btn?.kind === 'item') return true;
  return /^CollectionItem_/.test(String(btn?.panel ?? ''));
}

function isBottomButton(btn) {
  if (BOTTOM_PANELS.has(btn?.panel)) return true;
  return BOTTOM_KINDS.has(btn?.kind);
}

/** Split plan buttons into category tabs, item rows, and bottom controls. */
function partitionButtons(frame) {
  const source = Array.isArray(frame?.buttons) ? frame.buttons : [];
  const tabs = [];
  const items = [];
  const bottom = [];
  for (const btn of source.filter(Boolean)) {
    if (isTabButton(btn)) tabs.push(btn);
    else if (isItemButton(btn)) items.push(btn);
    else if (isBottomButton(btn)) bottom.push(btn);
  }
  return { tabs, items, bottom };
}

function itemIndexOf(btn) {
  if (Number.isInteger(btn?.index)) return btn.index;
  if (Number.isInteger(btn?.id)) return btn.id;
  const parsed = Number(String(btn?.panel ?? '').split('_')[1]);
  return Number.isInteger(parsed) ? parsed : -1;
}

function collectionViewOf(frame) {
  const view = frame?.collectionView;
  if (view && typeof view === 'object') return view;
  const collection = frame?.collection;
  if (collection && typeof collection === 'object') return collection;
  return null;
}

function collectionSelectedIndex(frame) {
  const view = collectionViewOf(frame);
  const sel = view?.selected;
  return Number.isInteger(sel) && sel >= 0 ? sel : -1;
}

/** Selected entry from `collectionView.state.items[activeCategory][sel]`. */
function stateItemOf(frame) {
  const sel = collectionSelectedIndex(frame);
  if (sel < 0) return null;
  const view = collectionViewOf(frame);
  const state = view?.state;
  const items = state?.items;
  if (!items || typeof items !== 'object') return null;
  const category = state?.activeCategory ?? view?.activeCategory ?? 0;
  const list = items[category] ?? items[String(category)];
  if (!Array.isArray(list)) return null;
  return list[sel] ?? null;
}

function findItemButton(items, sel) {
  return items.find((btn) => itemIndexOf(btn) === sel) ?? null;
}

function mergeDetail(button, stateItem) {
  if (!button && !stateItem) return null;
  const merged = { ...(button ?? {}), ...(stateItem ?? {}) };
  if (button?.rect) merged.rect = button.rect;
  if (button?.panel) merged.panel = button.panel;
  if (button?.label && !stateItem?.label) merged.label = button.label;
  if (stateItem?.artwork) merged.artwork = stateItem.artwork;
  else if (button?.artwork) merged.artwork = button.artwork;
  return merged;
}

function normalizeDetail(button, stateItem) {
  const merged = mergeDetail(button, stateItem);
  if (!merged) return null;
  return merged.unlocked === true ? merged : null;
}

/** Selected unlocked detail, or null (locked selections never detail). */
function resolveDetail(frame, items) {
  const sel = collectionSelectedIndex(frame);
  const marked = items.find((btn) => btn.selected === true) ?? null;
  if (marked) {
    const state = itemIndexOf(marked) === sel ? stateItemOf(frame) : null;
    return normalizeDetail(marked, state);
  }
  if (sel < 0) return null;
  const byIndex = findItemButton(items, sel);
  if (byIndex) return normalizeDetail(byIndex, stateItemOf(frame));
  const stateOnly = stateItemOf(frame);
  return stateOnly ? normalizeDetail(null, stateOnly) : null;
}

function isSelectedItem(btn, frame, detail) {
  if (btn?.selected === true) return true;
  const sel = collectionSelectedIndex(frame);
  if (sel >= 0 && itemIndexOf(btn) === sel) return true;
  if (!detail) return false;
  if (btn?.panel && detail?.panel) return btn.panel === detail.panel;
  return itemIndexOf(btn) >= 0 && itemIndexOf(btn) === itemIndexOf(detail);
}

/* --------------------------- fallback painters ----------------------------- */

function paintTab(ctx2d, btn) {
  const rect = buttonRect(btn);
  if (!rect) return 0;
  const active = btn.active === true;
  let painted = paintPlate(ctx2d, rect, {
    fill: active ? 'rgba(46, 36, 18, 0.94)' : 'rgba(18, 22, 16, 0.88)',
    stroke: active ? '#e5b352' : 'rgba(182, 162, 118, 0.52)',
    lineWidth: active ? 2 : 1,
  });
  painted += drawTextCentered(ctx2d, {
    text: typeof btn.label === 'string' ? btn.label : '',
    x: rect.x + Math.round(rect.w / 2),
    y: rect.y + Math.round(rect.h / 2),
    maxW: Math.max(16, rect.w - 12),
    fontSize: Math.max(11, Math.min(18, Math.floor(rect.h * 0.42))),
    fill: active ? '#f4d898' : '#e8edf4',
    outline: '#080c14',
  });
  return painted;
}

function bottomLabel(btn) {
  if (typeof btn?.label === 'string' && btn.label) return btn.label;
  if (btn?.panel === 'PagePrev' || btn?.kind === 'prev') return '이전';
  if (btn?.panel === 'PageNext' || btn?.kind === 'next') return '다음';
  return '닫기';
}

function bottomStyle(btn) {
  if (btn.disabled === true) {
    return {
      fill: 'rgba(16, 20, 24, 0.66)', stroke: 'rgba(120, 128, 140, 0.35)', lineWidth: 1, text: '#7d8794',
    };
  }
  if (btn.pressed === true) {
    return {
      fill: 'rgba(46, 36, 18, 0.94)', stroke: '#e5b352', lineWidth: 2, text: '#f4d898',
    };
  }
  return {
    fill: 'rgba(24, 30, 34, 0.92)', stroke: 'rgba(182, 162, 118, 0.52)', lineWidth: 1, text: '#e8edf4',
  };
}

function paintBottomControl(ctx2d, btn) {
  const rect = buttonRect(btn);
  if (!rect) return 0;
  const style = bottomStyle(btn);
  let painted = paintPlate(ctx2d, rect, style);
  painted += drawTextCentered(ctx2d, {
    text: bottomLabel(btn),
    x: rect.x + Math.round(rect.w / 2),
    y: rect.y + Math.round(rect.h / 2),
    maxW: Math.max(16, rect.w - 12),
    fontSize: Math.max(11, Math.min(18, Math.floor(rect.h * 0.42))),
    fill: style.text,
    outline: '#080c14',
  });
  return painted;
}

/** List card inside `rect`: narrow when a detail panel shares the row band. */
function itemCardRect(rect, hasDetail) {
  if (hasDetail) {
    return {
      x: rect.x + 8,
      y: rect.y + 3,
      w: Math.max(40, Math.round(rect.w * 0.56) - 12),
      h: Math.max(18, rect.h - 6),
    };
  }
  return {
    x: rect.x + 12,
    y: rect.y + 3,
    w: Math.max(40, rect.w - 24),
    h: Math.max(18, rect.h - 6),
  };
}

function itemTitleOf(btn) {
  if (typeof btn?.title === 'string' && btn.title) return btn.title;
  if (typeof btn?.name === 'string' && btn.name) return btn.name;
  return typeof btn?.label === 'string' ? btn.label : '';
}

function itemDescriptionOf(btn) {
  if (typeof btn?.description === 'string') return btn.description;
  if (typeof btn?.desc === 'string') return btn.desc;
  return typeof btn?.text === 'string' ? btn.text : '';
}

function paintUnlockedRow(ctx2d, btn, card, selected) {
  let painted = paintPlate(ctx2d, card, {
    fill: 'rgba(16, 20, 24, 0.88)',
    stroke: selected ? '#e5b352' : '#8a7954',
    lineWidth: selected ? 2 : 1,
  });
  const title = itemTitleOf(btn);
  const maxW = Math.max(16, card.w - 24);
  if (card.h >= 34) {
    painted += drawTextLeft(ctx2d, {
      text: title,
      x: card.x + 12,
      y: card.y + Math.round(card.h * 0.32),
      maxW,
      fontSize: 15,
      fill: selected ? '#f4d898' : '#e8edf4',
      outline: '#080c14',
    });
    const excerpt = truncateLine(ctx2d, itemDescriptionOf(btn), maxW, 12);
    if (excerpt) {
      painted += drawTextLeft(ctx2d, {
        text: excerpt,
        x: card.x + 12,
        y: card.y + Math.round(card.h * 0.7),
        maxW,
        fontSize: 12,
        fill: '#aeb9c6',
        outline: '#080c14',
      });
    }
    return painted;
  }
  painted += drawTextLeft(ctx2d, {
    text: title,
    x: card.x + 12,
    y: card.y + Math.round(card.h / 2),
    maxW,
    fontSize: 15,
    fill: selected ? '#f4d898' : '#e8edf4',
    outline: '#080c14',
  });
  return painted;
}

function paintLockedRow(ctx2d, card) {
  let painted = paintPlate(ctx2d, card, {
    fill: 'rgba(10, 12, 16, 0.82)',
    stroke: 'rgba(110, 124, 140, 0.45)',
    lineWidth: 1,
  });
  painted += drawTextCentered(ctx2d, {
    text: '잠김',
    x: card.x + Math.round(card.w / 2),
    y: card.y + Math.round(card.h / 2),
    maxW: Math.max(16, card.w - 16),
    fontSize: 14,
    fill: '#8a97a8',
    outline: '#080c14',
  });
  return painted;
}

function paintItemRow(ctx2d, btn, info) {
  const rect = buttonRect(btn);
  if (!rect) return 0;
  const card = itemCardRect(rect, info.hasDetail);
  if (btn.unlocked === true) {
    return paintUnlockedRow(ctx2d, btn, card, info.selected);
  }
  return paintLockedRow(ctx2d, card);
}

/** Vertical band spanning every item row rect (detail panel height). */
function bodyBandOf(items) {
  let top = null;
  let bottom = null;
  for (const btn of items) {
    const rect = buttonRect(btn);
    if (!rect) continue;
    top = top === null ? rect.y : Math.min(top, rect.y);
    const rowBottom = rect.y + rect.h;
    bottom = bottom === null ? rowBottom : Math.max(bottom, rowBottom);
  }
  if (top === null || bottom === null) return null;
  return { top, height: Math.max(0, bottom - top) };
}

function detailPanelRect(items, view) {
  const band = bodyBandOf(items);
  return {
    x: Math.round(view.viewW * 0.58),
    y: band ? band.top : Math.round(view.viewH * 0.18),
    w: Math.round(view.viewW * 0.39),
    h: band ? band.height : Math.round(view.viewH * 0.5),
  };
}

/* --------------------------- artwork + requests ---------------------------- */

function spriteSetOfArtwork(artwork) {
  const candidates = [artwork?.bustSpriteSet, artwork?.bustSet, artwork?.spriteSet, artwork?.faceSprite];
  for (const value of candidates) {
    if (isValidSetNo(value)) return value;
  }
  return null;
}

function imageSetOfArtwork(artwork) {
  const candidates = [artwork?.imgSet, artwork?.imgSetNo];
  for (const value of candidates) {
    if (isValidSetNo(value)) return value;
  }
  return null;
}

function requestSetSafe(assets, setNo) {
  if (!isValidSetNo(setNo)) return;
  if (typeof assets?.requestSet !== 'function') return;
  try {
    assets.requestSet(setNo);
  } catch {
    /* expected: lazy decoding is best-effort, paint continues unwarmed */
  }
}

function requestImageSafe(assets, setNo, imgNo) {
  if (!isValidSetNo(setNo) || !Number.isInteger(imgNo) || imgNo < 0) return;
  if (typeof assets?.requestImage !== 'function') return;
  try {
    assets.requestImage(setNo, imgNo);
  } catch {
    /* expected: lazy image decoding is best-effort, paint continues unwarmed */
  }
}

/** Run `paint` inside `box` when the context can clip, else unclipped. */
function clippedPaint(ctx2d, box, paint) {
  const canClip = typeof ctx2d?.save === 'function'
    && typeof ctx2d?.beginPath === 'function'
    && typeof ctx2d?.rect === 'function'
    && typeof ctx2d?.clip === 'function'
    && typeof ctx2d?.restore === 'function';
  if (!canClip) return paint();
  return withCanvasState(ctx2d, () => {
    ctx2d.beginPath();
    ctx2d.rect(box.x, box.y, box.w, box.h);
    ctx2d.clip();
    return paint();
  });
}

function paintPortraitSprite(ctx2d, artwork, box, view, assets) {
  const setNo = spriteSetOfArtwork(artwork);
  if (setNo === null) return 0;
  requestSetSafe(assets, setNo);
  if (typeof assets?.spriteSet !== 'function') return 0;
  let parsed = null;
  try {
    parsed = assets.spriteSet(setNo);
  } catch {
    /* expected: a missing bust set paints no portrait */
    return 0;
  }
  if (!parsed) return 0;
  const zoomPct = Math.max(18, Math.min(34, Math.floor(((box.h - 10) / 640) * 100)));
  const op = {
    kind: 'sprite',
    stage: 'uiForm',
    role: 'collection-portrait',
    x: box.x + Math.round(box.w / 2),
    y: box.y + Math.round(620 * (zoomPct / 100)) + 4,
    zoomPct,
    clip: { x: box.x, y: box.y, w: box.w, h: box.h },
    sprite: { setNo, dataIdx: 0, cutIdx: 0 },
  };
  return clippedPaint(ctx2d, box, () => paintOps(ctx2d, [op], view, assets));
}

function resolveDetailImageEntry(assets, artwork) {
  const setNo = imageSetOfArtwork(artwork);
  if (setNo === null || typeof assets?.imageAt !== 'function') return null;
  const imgNo = artwork?.imgNo ?? artwork?.imgIndex ?? 0;
  if (!Number.isInteger(imgNo) || imgNo < 0) return null;
  requestImageSafe(assets, setNo, imgNo);
  let entry = null;
  try {
    entry = assets.imageAt(setNo, imgNo);
  } catch {
    /* expected: missing detail art paints no portrait */
    return null;
  }
  if (!entry) return null;
  const drawable = entry?.drawable ?? entry;
  if (!drawable) return null;
  const w = entry.w ?? drawable?.w ?? drawable?.width;
  const h = entry.h ?? drawable?.h ?? drawable?.height;
  if (!(w > 0) || !(h > 0)) return null;
  return { drawable, w, h };
}

function paintDetailImage(ctx2d, artwork, box, assets) {
  const resolved = resolveDetailImageEntry(assets, artwork);
  if (!resolved || typeof ctx2d?.drawImage !== 'function') return 0;
  const { drawable, w, h } = resolved;
  const scale = Math.min(box.w / w, box.h / h);
  if (!(scale > 0)) return 0;
  const dw = Math.max(1, Math.round(w * scale));
  const dh = Math.max(1, Math.round(h * scale));
  const dx = box.x + Math.round((box.w - dw) / 2);
  const dy = box.y + Math.round((box.h - dh) / 2);
  return clippedPaint(ctx2d, box, () => {
    try {
      ctx2d.drawImage(drawable, dx, dy, dw, dh);
      return 1;
    } catch {
      /* expected: an unpaintable drawable is a silent skip */
      return 0;
    }
  });
}

function artworkOf(detail) {
  if (!detail || typeof detail !== 'object') return null;
  const fallback = {};
  if (detail.bustSpriteSet !== undefined) fallback.bustSpriteSet = detail.bustSpriteSet;
  if (detail.bustSet !== undefined) fallback.bustSet = detail.bustSet;
  if (detail.spriteSet !== undefined) fallback.spriteSet = detail.spriteSet;
  if (detail.faceSprite !== undefined) fallback.faceSprite = detail.faceSprite;
  if (detail.imgSet !== undefined) fallback.imgSet = detail.imgSet;
  if (detail.imgSetNo !== undefined) fallback.imgSetNo = detail.imgSetNo;
  if (detail.imgNo !== undefined) fallback.imgNo = detail.imgNo;
  if (detail.imgIndex !== undefined) fallback.imgIndex = detail.imgIndex;
  const art = detail.artwork;
  if (art && typeof art === 'object') return { ...fallback, ...art };
  return Object.keys(fallback).length > 0 ? fallback : null;
}

function paintArtworkBox(ctx2d, artwork, box, view, assets) {
  if (!artwork || typeof artwork !== 'object') return 0;
  const bySprite = paintPortraitSprite(ctx2d, artwork, box, view, assets);
  if (bySprite > 0) return bySprite;
  return paintDetailImage(ctx2d, artwork, box, assets);
}

function detailTitleOf(detail) {
  if (typeof detail?.title === 'string' && detail.title) return detail.title;
  if (typeof detail?.label === 'string') return detail.label;
  return typeof detail?.name === 'string' ? detail.name : '';
}

function detailDescriptionOf(detail) {
  if (typeof detail?.description === 'string') return detail.description;
  if (typeof detail?.desc === 'string') return detail.desc;
  if (typeof detail?.text === 'string') return detail.text;
  return typeof detail?.summary === 'string' ? detail.summary : '';
}

function paintDetailTexts(ctx2d, detail, panel, textY) {
  const pad = 14;
  const maxW = Math.max(16, panel.w - pad * 2);
  let painted = 0;
  let y = textY;
  const titleBlock = paintWrappedBlock(ctx2d, {
    text: detailTitleOf(detail),
    x: panel.x + pad,
    y,
    maxW,
    fontSize: 20,
    lineHeight: 26,
    maxLines: 3,
    fill: '#f4d898',
    align: 'left',
  });
  painted += titleBlock.painted;
  y += titleBlock.lineCount * 26;
  if (titleBlock.lineCount > 0) y += 6;
  const desc = detailDescriptionOf(detail);
  if (!desc) return painted;
  const remaining = panel.y + panel.h - y - pad;
  const maxLines = Math.max(1, Math.min(8, Math.floor(remaining / 22)));
  painted += paintWrappedBlock(ctx2d, {
    text: desc,
    x: panel.x + pad,
    y,
    maxW,
    fontSize: 15,
    lineHeight: 22,
    maxLines,
    fill: '#e8edf4',
    align: 'left',
  }).painted;
  return painted;
}

function paintDetailPanel(ctx2d, detail, panel, view, assets) {
  let painted = paintPlate(ctx2d, panel, {
    fill: 'rgba(11, 14, 19, 0.94)',
    stroke: '#d8a94e',
    lineWidth: 2,
  });
  const artBox = {
    x: panel.x + 12,
    y: panel.y + 12,
    w: Math.max(16, panel.w - 24),
    h: Math.max(24, Math.min(200, Math.round(panel.h * 0.56))),
  };
  let textY = panel.y + 24;
  const artwork = artworkOf(detail);
  if (artwork) {
    const artPainted = paintArtworkBox(ctx2d, artwork, artBox, view, assets);
    painted += artPainted;
    if (artPainted > 0) textY = artBox.y + artBox.h + 16;
  }
  painted += paintDetailTexts(ctx2d, detail, panel, textY);
  return painted;
}

/* --------------------------- native form geometry -------------------------- */

const MOUNTED_FORM_IDS = Object.freeze([58, 56, 57, 15]);
const MOUNTED_OPS_KEYS = Object.freeze([
  'collectionOps', 'mountedOps', 'subFormOps', 'collectionSpriteOps',
]);

const COLLECTION_TAB_RECTS = Object.freeze([
  Object.freeze({ x: 0, y: 248, w: 160, h: 80 }),
  Object.freeze({ x: 0, y: 344, w: 160, h: 80 }),
  Object.freeze({ x: 0, y: 440, w: 160, h: 80 }),
  Object.freeze({ x: 0, y: 535, w: 160, h: 80 }),
]);

const COLLECTION_TAB_FALLBACK = Object.freeze(['인물', '사건', '지역', '잡학']);
const COLLECTION_WARM_IMAGES = Object.freeze([
  Object.freeze([18, 0]), Object.freeze([18, 1]), Object.freeze([18, 6]),
  Object.freeze([18, 7]), Object.freeze([18, 10]), Object.freeze([18, 11]),
  Object.freeze([18, 13]), Object.freeze([18, 14]), Object.freeze([18, 15]),
  Object.freeze([18, 16]), Object.freeze([18, 19]), Object.freeze([18, 21]),
  Object.freeze([20, 18]), Object.freeze([20, 23]), Object.freeze([32, 1]),
]);

const INTRO_GRID_X = Object.freeze([375, 515, 655, 795]);
const INTRO_GRID_Y = Object.freeze([340, 460]);
const CHARACTER_SLOT_X = 212;
const CHARACTER_SLOT_Y = Object.freeze([161, 281, 401]);
const CHARACTER_SLOT_W = 110;
const CHARACTER_SLOT_H = 130;
const CHARACTER_PIPS = Object.freeze({
  x: 188, y: 287, step: 22, clip: Object.freeze({ x: 188, y: 209, w: 24, h: 310 }),
});
const OTHER_FOLDER_X = 216;
const OTHER_FOLDER_Y = Object.freeze([178, 297, 416]);
const OTHER_FOLDER_W = 102;
const OTHER_FOLDER_H = 98;
const OTHER_FOLDER_SLASH_Y = Object.freeze([282, 401, 520]);
const OTHER_FOLDER_PIPS = Object.freeze({
  x: 165, y: 210, step: 22, clip: Object.freeze({ x: 165, y: 209, w: 24, h: 310 }),
});
const OTHER_ROW_X = 415;
const OTHER_ROW_W = 545;
const OTHER_ROW_H = 72;
const OTHER_ROW_Y = Object.freeze([180, 252, 324, 396, 468]);
const OTHER_LIST_PIPS = Object.freeze({
  x: 390, y: 203, step: 21, clip: Object.freeze({ x: 390, y: 203, w: 24, h: 310 }),
});

/** Total elapsed engine tick (`frame.tick` / `collectionView.tick` lanes). */
function collectionTickOf(frame, view = null) {
  const values = [
    frame?.tick, frame?.animTick, frame?.frameTick, frame?.frameCounter, frame?.animFrame,
    frame?.phase, view?.tick, view?.frame, frame?.collectionView?.tick,
  ];
  for (const value of values) {
    if (Number.isFinite(value) && value >= 0) return Math.trunc(value);
  }
  return 0;
}

/** First finite non-negative integer tick from `values`, or null. */
function firstTickOf(...values) {
  for (const value of values) {
    if (Number.isFinite(value) && value >= 0) return Math.trunc(value);
  }
  return null;
}

/**
 * Read-note keys already marked by the caller (`frame.readNotes`,
 * `collectionView.readNotes` and `state.readNotes` alike, holding keys
 * such as `0:13` / `0:14`; or the router `collectionReadSet` whose
 * `0:<charIdx>` keys mark a whole character read). Sources may be a
 * Set, an Array, a Map, or a plain key map. The painter never
 * accumulates read state itself; an absent source marks nothing yet.
 */
function collectionReadNotesOf(frame, collectionView, state) {
  const read = new Set();
  const addKeys = (source, characterLevel) => {
    let keys = null;
    if (source instanceof Set || Array.isArray(source)) keys = source;
    else if (source instanceof Map) keys = source.keys();
    else if (source && typeof source === 'object') keys = Object.keys(source);
    if (!keys) return;
    for (const key of keys) {
      if (typeof key !== 'string') continue;
      if (characterLevel) {
        const match = /^0:(\d+)$/.exec(key);
        if (match) {
          read.add(`${match[1]}:*`);
          continue;
        }
      }
      read.add(key);
    }
  };
  addKeys(collectionView?.readNotes, false);
  addKeys(state?.readNotes, false);
  addKeys(frame?.readNotes, false);
  addKeys(collectionView?.collectionReadSet, true);
  addKeys(state?.collectionReadSet, true);
  addKeys(frame?.collectionReadSet, true);
  return read;
}

/**
 * Deterministic Collection clocks. `totalTick` is the continuous
 * Form 58 rail clock (`frame.tick` / `collectionView.tick`) and never
 * resets when switching tabs; the active sub-form (55/56/57) runs its
 * appear + idle legs on `subformTick`, which the router resets on
 * every tab switch. Static/standalone paints carry no live sub-form
 * clock (both ticks absent/0), so the local tick falls back to the
 * total tick and settled tick-45 frames stay exact. No canvas-keyed
 * clock is kept; `entryTracked` only records that the local tick came
 * from a live sub-form clock behind the total tick (the dossier cards
 * enter a few ticks after the strip on a live switch).
 */
function attachCollectionLocalTick(frame, collectionView, env) {
  const totalTick = collectionTickOf(frame, collectionView);
  const subformTick = firstTickOf(
    collectionView?.subformTick, collectionView?.tabTick, frame?.subformTick, frame?.tabTick,
  );
  const viewTick = firstTickOf(collectionView?.tick);
  const liveSubformClock = subformTick !== null
    && (subformTick > 0 || viewTick > 0 || Number.isFinite(frame?.subformTick));
  env.totalTick = totalTick;
  env.subformTick = subformTick;
  env.localTick = liveSubformClock ? subformTick : totalTick;
  env.entryTracked = liveSubformClock && subformTick < totalTick;
  return env;
}

/**
 * Looping-sprite cut at `tick`, stepped through the genuine cut durations
 * of the mounted sprite set (`NextCut`). Tick 0/absent stays at cut 0;
 * a set without multi-cut data falls back to `tick % fallbackCount`.
 */
function collectionLoopCut(assets, setNo, dataIdx, tick, fallbackCount) {
  const t = Math.max(0, Math.trunc(Number(tick) || 0));
  if (t <= 0) return 0;
  let parsed = null;
  try {
    parsed = typeof assets?.spriteSet === 'function' ? assets.spriteSet(setNo) : null;
  } catch {
    /* expected: a missing sprite set has no cut durations to step */
    parsed = null;
  }
  const data = parsed?.spriteDatas?.[dataIdx] ?? parsed?.datas?.[dataIdx];
  const cuts = data?.cuts;
  const hasMulti = Array.isArray(cuts) && cuts.length > 1;
  const count = hasMulti
    ? Math.min(cuts.length, Number.isInteger(data.cutCount) && data.cutCount > 0 ? data.cutCount : cuts.length)
    : fallbackCount;
  if (!(count > 1)) return 0;
  if (!hasMulti) return t % count;
  const list = cuts.slice(0, count);
  let cycle = 0;
  for (const cut of list) cycle += (Number(cut?.duration) || 0) + 1;
  if (cycle <= 0) return t % count;
  let anim = freshRoP5Anim(dataIdx);
  const input = { cuts: list, cutCount: count };
  let steps = t % cycle;
  while (steps > 0) {
    anim = describeRoP5NextCut(input, anim).state;
    steps -= 1;
  }
  return anim.cutIdx;
}

/**
 * Native Form 55/56/57 entry + appear legs before each looping sprite
 * idles. Shipped triplet groups (`1_55.bin` Form 56): arrows `21:6` /
 * `21:10` play appear `21:7` / `21:11` (10 ticks) with NO form-entry
 * delay (`entryTicks: 0`), toggles `1128:8` / `1128:5` play appear
 * `1128:9` / `1128:6` after the dossier entry. Totals are entry +
 * `sum(duration + 1)` of the shipped appear data: arrows 10 ticks,
 * toggles 16 / 17 ticks. Mounted math (`21:10` durations
 * `[1,2,1,5,1,1,5]`, cycle 23): at sub-form tick 35 a folder/list
 * arrow idles `35 - 10 = 25` (`25 % 23 = 2` -> cut 1), while only
 * Form 56's dossier right-column down arrow at `(612, 554)` adds the
 * 5-tick dossier-card entry extra and idles `35 - (0 + 10 + 5) = 20`
 * (pos 20 -> cut 6); at static tick 45 the folder arrow idles 35 and
 * the dossier arrow idles 30, and both land on cut 3 (`35 % 23 = 12`,
 * `30 % 23 = 7`). Toggle `1128:5` (entry 8 + appear 9 = 17) idles
 * `35 - 17 = 18 < 20` -> cut 0 on a live switch, and `45 - 17 = 28`
 * -> cut 8 on settled static frames.
 */
const COLLECTION_APPEAR = Object.freeze({
  '21:6': Object.freeze({ appearDataIdx: 7, shippedAppearTicks: 10, entryTicks: 0 }),
  '21:10': Object.freeze({ appearDataIdx: 11, shippedAppearTicks: 10, entryTicks: 0 }),
  '1128:8': Object.freeze({ appearDataIdx: 9, shippedAppearTicks: 10, entryTicks: 6 }),
  '1128:5': Object.freeze({ appearDataIdx: 6, shippedAppearTicks: 9, entryTicks: 8 }),
});

/** `sum(duration + 1)` of a mounted appear data, or null when unmounted/single-cut. */
function collectionAppearDurationOf(assets, setNo, appearDataIdx) {
  let parsed = null;
  try {
    parsed = typeof assets?.spriteSet === 'function' ? assets.spriteSet(setNo) : null;
  } catch {
    /* expected: a missing sprite set has no appear durations to sum */
    parsed = null;
  }
  const data = parsed?.spriteDatas?.[appearDataIdx] ?? parsed?.datas?.[appearDataIdx];
  const cuts = data?.cuts;
  if (!Array.isArray(cuts) || cuts.length <= 1) return null;
  let total = 0;
  for (const cut of cuts) total += (Number(cut?.duration) || 0) + 1;
  return total > 0 ? total : null;
}

/**
 * Sub-form ticks before `(setNo, dataIdx)` starts its idle loop: the
 * mounted appear duration plus the shipped form-entry delay. At tick
 * 0 (and with unmounted/single-cut sets) the shipped totals apply
 * without reading the sets, keeping the static rest frame at cut 0.
 */
function collectionAppearTicksOf(assets, setNo, dataIdx, localTick) {
  const spec = COLLECTION_APPEAR[`${setNo}:${dataIdx}`];
  if (!spec) return 0;
  const shipped = spec.entryTicks + spec.shippedAppearTicks;
  if (!(localTick > 0)) return shipped;
  const live = collectionAppearDurationOf(assets, setNo, spec.appearDataIdx);
  return live === null ? shipped : spec.entryTicks + live;
}

/**
 * Cut for one looping sprite at the sub-form-local tick: the appear
 * leg plays first, then the genuine tick-stepped loop cut
 * (`collectionLoopCut`) advances `max(0, localTick - appearTicks)`
 * idle ticks (e.g. local tick 45 -> `21:10` cut 3, `1128:8` cut 9,
 * `1128:5` cut 8).
 */
function collectionTickCut(env, setNo, dataIdx, fallbackCount, appearExtraTicks = 0) {
  const totalTick = collectionTickOf(env?.frame, env?.collectionView);
  const localTick = Number.isFinite(env?.localTick) ? env.localTick : totalTick;
  const appearTicks = collectionAppearTicksOf(env?.assets, setNo, dataIdx, localTick)
    + Math.max(0, Math.trunc(appearExtraTicks) || 0);
  const idleTicks = Math.max(0, localTick - appearTicks);
  return collectionLoopCut(env?.assets, setNo, dataIdx, idleTicks, fallbackCount);
}

function collectionUnreadDataIdx(count) {
  if (count >= 100) return 2;
  if (count >= 10) return 0;
  return 1;
}

function collectionImageAt(assets, setNo, imgNo) {
  if (!isValidSetNo(setNo) || !Number.isInteger(imgNo) || imgNo < 0) return null;
  requestImageSafe(assets, setNo, imgNo);
  if (typeof assets?.imageAt !== 'function') return null;
  try {
    const entry = assets.imageAt(setNo, imgNo);
    if (!entry) return null;
    const drawable = entry.drawable ?? entry;
    if (!drawable) return null;
    return {
      drawable,
      w: entry.w ?? drawable.w ?? drawable.width ?? 0,
      h: entry.h ?? drawable.h ?? drawable.height ?? 0,
    };
  } catch {
    /* expected: a missing bitmap paints no image */
    return null;
  }
}

function collectionDrawEntry(ctx2d, entry, rect, src = null) {
  if (!entry?.drawable || typeof ctx2d?.drawImage !== 'function') return 0;
  try {
    if (src) {
      ctx2d.drawImage(entry.drawable, src.x, src.y, src.w, src.h, rect.x, rect.y, rect.w, rect.h);
    } else {
      ctx2d.drawImage(entry.drawable, rect.x, rect.y, rect.w, rect.h);
    }
    return 1;
  } catch {
    /* expected: an unpaintable drawable is a silent skip */
    return 0;
  }
}

function collectionDrawImage(ctx2d, assets, setNo, imgNo, rect) {
  const entry = collectionImageAt(assets, setNo, imgNo);
  return collectionDrawEntry(ctx2d, entry, rect);
}

function collectionPaddedDigits(value, count) {
  const str = String(Math.max(0, Math.trunc(Number(value) || 0)));
  return str.length >= count ? str : str.padStart(count, '0');
}

/** Crop a 10-glyph bitmap digit strip (`18:19`/`18:15`/`23:17`/`507:13`). */
function collectionDrawDigits(ctx2d, assets, spec) {
  const {
    setNo, imgNo, value, x, y, h, count = 2,
  } = spec ?? {};
  const entry = collectionImageAt(assets, setNo, imgNo);
  if (!entry || !(entry.w > 0) || !(entry.h > 0)) return 0;
  const glyphW = Math.max(1, Math.round(entry.w / 10));
  const glyphH = Number.isFinite(h) && h > 0 ? h : entry.h;
  const digits = collectionPaddedDigits(value, count);
  let painted = 0;
  for (let i = 0; i < digits.length; i += 1) {
    const digit = digits.charCodeAt(i) - 48;
    if (digit < 0 || digit > 9) continue;
    painted += collectionDrawEntry(ctx2d, entry, {
      x: x + i * glyphW, y, w: glyphW, h: glyphH,
    }, {
      x: digit * glyphW, y: 0, w: glyphW, h: entry.h,
    });
  }
  return painted;
}

function collectionDigitGlyphW(assets, setNo, imgNo, fallback) {
  const entry = collectionImageAt(assets, setNo, imgNo);
  if (entry && entry.w > 0) return Math.max(1, Math.round(entry.w / 10));
  return fallback;
}

function collectionSpriteOp(setNo, dataIdx, x, y, role, opts = {}) {
  if (!isValidSetNo(setNo) || !Number.isInteger(dataIdx) || dataIdx < 0) return null;
  const cutIdx = Number.isInteger(opts.cutIdx) && opts.cutIdx >= 0 ? opts.cutIdx : 0;
  const op = {
    kind: 'sprite',
    stage: 'uiForm',
    role,
    x: Math.round(x),
    y: Math.round(y),
    sprite: { setNo, dataIdx, cutIdx },
  };
  if (opts.clip) op.clip = opts.clip;
  return op;
}

function collectionPushSprite(ops, ...args) {
  const [setNo, dataIdx, x, y, role, opts = {}] = args;
  const op = collectionSpriteOp(setNo, dataIdx, x, y, role, opts);
  if (op) ops.push(op);
  return op;
}

function collectionPaintOpList(ctx2d, ops, view, assets) {
  return paintOps(ctx2d, ops, view, assets);
}

function hasNativeSurface(frame, assets) {
  if (assets && typeof assets === 'object' && (
    typeof assets.spriteSet === 'function'
    || typeof assets.imageAt === 'function'
    || typeof assets.requestSet === 'function'
    || typeof assets.formOf === 'function'
  )) return true;
  if (!frame || typeof frame !== 'object') return false;
  for (const key of MOUNTED_OPS_KEYS) {
    if (Array.isArray(frame[key]) && frame[key].length > 0) return true;
  }
  for (const id of MOUNTED_FORM_IDS) {
    if (frame[`form${id}`] || frame[`collectionForm${id}`] || frame[`collectionForm_${id}`]) return true;
  }
  return Boolean(frame.collectionForms || frame.mountedForms || frame.subForms || frame.formTrees);
}

function collectParsedFormSprites(form, out) {
  const stack = Array.isArray(form?.children) ? [...form.children] : [];
  let guard = 0;
  while (stack.length > 0 && guard < 1024) {
    guard += 1;
    const control = stack.pop();
    if (!control || typeof control !== 'object') continue;
    if (((control.idWord ?? 0) & 0x8000) !== 0) continue;
    if (Array.isArray(control.children)) stack.push(...control.children);
    if (control.kind !== 3 && control.kind !== 4) continue;
    const tail = control.tail ?? {};
    const setNo = control.kind === 4
      ? (tail.buttonSpriteSetId ?? tail.spriteSetId)
      : tail.spriteSetId;
    const dataIdx = control.kind === 4
      ? (tail.buttonSpriteIndex ?? tail.spriteIndex)
      : tail.spriteIndex;
    if (!isValidSetNo(setNo) || !Number.isInteger(dataIdx) || dataIdx < 0) continue;
    out.push({
      kind: 'sprite', stage: 'uiForm', role: 'collection-form',
      x: control.x ?? 0, y: control.y ?? 0,
      sprite: { setNo, dataIdx, cutIdx: 0 },
    });
  }
}

function collectInputSprites(input, out, depth = 0) {
  if (!input || depth > 8) return;
  if (Array.isArray(input)) {
    for (const entry of input) collectInputSprites(entry, out, depth + 1);
    return;
  }
  if (typeof input !== 'object') return;
  if (input.kind === 'sprite' || input.sprite) {
    out.push(input);
    return;
  }
  if (typeof input.collectVisibleSprites === 'function') {
    try {
      const ops = input.collectVisibleSprites();
      if (Array.isArray(ops)) out.push(...ops);
    } catch {
      /* expected: a partially mounted form tree paints nothing */
    }
    return;
  }
  if (Array.isArray(input.ops)) collectInputSprites(input.ops, out, depth + 1);
  if (input.tree) collectInputSprites(input.tree, out, depth + 1);
  if (Array.isArray(input.children)) collectParsedFormSprites(input, out);
}

function mountedSubFormOps(frame) {
  const out = [];
  for (const key of MOUNTED_OPS_KEYS) collectInputSprites(frame?.[key], out);
  for (const id of MOUNTED_FORM_IDS) {
    collectInputSprites(frame?.[`form${id}`], out);
    collectInputSprites(frame?.[`collectionForm${id}`], out);
    collectInputSprites(frame?.[`collectionForm_${id}`], out);
  }
  return out.filter(validPaintOp);
}

function collectionDim(ctx2d, view, alpha) {
  if (typeof ctx2d?.fillRect !== 'function') return 0;
  const previous = ctx2d.globalAlpha;
  ctx2d.fillStyle = '#000000';
  ctx2d.globalAlpha = alpha;
  ctx2d.fillRect(0, 0, view.viewW, view.viewH);
  ctx2d.globalAlpha = previous;
  return 1;
}

function collectionSlot0(ctx2d, text, rect, opts = {}) {
  if (!text || typeof ctx2d?.fillText !== 'function') return 0;
  const spec = {
    text: String(text),
    font: opts.font ?? ROP5_FONT_SLOTS.slot0.big,
    x: rect.x, y: rect.y, w: rect.w, h: rect.h,
    align: opts.align ?? 'left',
    valign: opts.valign ?? 'top',
    fill: opts.fill ?? '#ffffff',
    outline: opts.outline ?? ROP5_TEXT_OUTLINE,
    strokeWidth: 2,
    alpha: 1,
    wrap: opts.wrap !== false,
    clip: opts.clip !== false,
    maxLines: Number.isFinite(opts.maxLines) && opts.maxLines > 0 ? Math.floor(opts.maxLines) : undefined,
  };
  return paintRop5TextBlock(ctx2d, spec);
}

function collectionSlot1(ctx2d, text, rect, opts = {}) {
  if (!text || typeof ctx2d?.fillText !== 'function') return 0;
  const spec = {
    text: String(text),
    font: ROP5_FONT_SLOTS.slot1,
    x: rect.x, y: rect.y, w: rect.w, h: rect.h,
    align: opts.align ?? 'left',
    valign: opts.valign ?? 'top',
    fill: opts.fill ?? '#ffffff',
    outline: opts.outline ?? ROP5_TEXT_OUTLINE,
    strokeWidth: 2,
    alpha: 1,
    wrap: opts.wrap === true,
    clip: opts.clip !== false,
    maxLines: Number.isFinite(opts.maxLines) && opts.maxLines > 0 ? Math.floor(opts.maxLines) : undefined,
  };
  return paintRop5TextBlock(ctx2d, spec);
}

function collectionDigitText(value, count) {
  return collectionPaddedDigits(value, count);
}

function drawDigitsCentered(ctx2d, assets, spec) {
  const {
    setNo, imgNo, value, centerX, y, h, count, fallback,
  } = spec ?? {};
  const glyphW = collectionDigitGlyphW(assets, setNo, imgNo, fallback);
  const digits = collectionDigitText(value, count);
  const x = Math.round(centerX - (digits.length * glyphW) / 2);
  return collectionDrawDigits(ctx2d, assets, {
    setNo, imgNo, value, x, y, h, count,
  });
}

function drawDigitsRight(ctx2d, assets, spec) {
  const {
    setNo, imgNo, value, rightX, y, h, count, fallback,
  } = spec ?? {};
  const glyphW = collectionDigitGlyphW(assets, setNo, imgNo, fallback);
  const digits = collectionDigitText(value, count);
  const x = rightX - digits.length * glyphW;
  return collectionDrawDigits(ctx2d, assets, {
    setNo, imgNo, value, x, y, h, count,
  });
}

/** Native `NUM` counter pair: first number, `17:32` slash sprite, second number. */
function collectionCounter(ctx2d, env, spec) {
  const {
    current, total, firstCenter, slashX, secondCenter,
  } = spec ?? {};
  let painted = drawDigitsCentered(ctx2d, env.assets, {
    setNo: 18, imgNo: 19, value: current, centerX: firstCenter, y: 616, h: 22, count: 2, fallback: 17,
  });
  painted += paintOps(ctx2d, [
    collectionSpriteOp(17, 32, slashX, 609, 'collection-counter-slash'),
  ].filter(Boolean), env.view, env.assets);
  painted += drawDigitsCentered(ctx2d, env.assets, {
    setNo: 18, imgNo: 19, value: total, centerX: secondCenter, y: 616, h: 22, count: 2, fallback: 17,
  });
  return painted;
}

function collectionPips(ctx2d, assets, origin, count, activeIdx, images) {
  const [activeImg, inactiveImg] = images;
  const step = origin?.step ?? 22;
  const clip = origin?.clip ?? null;
  const total = Math.max(1, Math.min(500, Math.trunc(Number(count) || 1)));
  const drawPips = () => {
    let painted = 0;
    for (let i = 0; i < total; i += 1) {
      const imgNo = i === activeIdx ? activeImg : inactiveImg;
      painted += collectionDrawImage(ctx2d, assets, 18, imgNo, {
        x: origin.x, y: origin.y + i * step, w: 24, h: 22,
      });
    }
    return painted;
  };
  return clip ? clippedPaint(ctx2d, clip, drawPips) : drawPips();
}

function collectionOffscreen(w, h) {
  try {
    const Ctor = globalThis.OffscreenCanvas;
    if (typeof Ctor === 'function') return new Ctor(w, h);
    const doc = globalThis.document;
    if (doc && typeof doc.createElement === 'function') {
      const canvas = doc.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      return canvas;
    }
  } catch {
    /* expected: a headless fixture has no offscreen canvas */
  }
  return null;
}

/** `AddParamPhotoshopBlend(0, 100, 0xff000000, 1)` silhouette (source-atop black). */
function collectionTintBlack(ctx2d, entry, x, y, w, h) {
  if (!entry?.drawable) return 0;
  const off = collectionOffscreen(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  const octx = off && typeof off.getContext === 'function' ? off.getContext('2d') : null;
  if (octx && typeof octx.drawImage === 'function' && typeof octx.fillRect === 'function') {
    try {
      octx.drawImage(entry.drawable, 0, 0, w, h);
      octx.globalCompositeOperation = 'source-atop';
      octx.fillStyle = '#000000';
      octx.fillRect(0, 0, w, h);
      return collectionDrawEntry(ctx2d, { drawable: off }, { x, y, w, h });
    } catch {
      /* expected: a mock offscreen canvas may reject the draw */
    }
  }
  return collectionDrawEntry(ctx2d, entry, { x, y, w, h });
}

function collectionItemTitle(item) {
  if (typeof item?.title === 'string' && item.title) return item.title;
  if (typeof item?.name === 'string' && item.name) return item.name;
  if (typeof item?.label === 'string' && item.label) return item.label;
  return '';
}

function collectionItemText(item) {
  if (typeof item?.description === 'string') return item.description;
  if (typeof item?.desc === 'string') return item.desc;
  if (typeof item?.text === 'string') return item.text;
  return '';
}

function collectionItemUnlocked(item) {
  if (!item) return false;
  return item.unlocked !== false && item.locked !== true;
}

function collectionItemUnread(item, tablesPresent = false) {
  if (!item) return false;
  if (item.unread === true || item.isNew === true || item.new === true) return true;
  if (item.read === true || item.unread === false || item.isNew === false || item.new === false) return false;
  if (!tablesPresent) return false;
  return item.unread === undefined && item.isNew === undefined && item.new === undefined;
}

function collectionHasTables(state) {
  return Boolean(state?.tables?.sheets);
}

function collectionCharImageIdx(item, absIndex) {
  const value = item?.charImgIdx ?? item?.charLinkIdx ?? absIndex;
  return Number.isInteger(value) && value >= 0 ? value : 0;
}

function collectionSheetView(tables, name) {
  const sheet = tables?.sheets?.[name];
  if (!sheet || !sheet.rows) return null;
  try {
    const rows = sheet.rows;
    const buffer = rows instanceof ArrayBuffer ? rows : rows.buffer;
    if (!(buffer instanceof ArrayBuffer)) return null;
    const dv = rows instanceof ArrayBuffer
      ? new DataView(rows)
      : new DataView(buffer, rows.byteOffset ?? 0, rows.byteLength ?? buffer.byteLength);
    const defaults = { SET_06: 52, SET_16: 28, SET_17: 16, SET_18: 20, SET_19: 20 };
    const stride = Number.isInteger(sheet.stride) && sheet.stride > 0 ? sheet.stride : (defaults[name] ?? 0);
    if (!(stride > 0)) return null;
    const count = Number.isInteger(sheet.count) && sheet.count >= 0
      ? sheet.count : Math.floor(dv.byteLength / stride);
    return { sheet, dv, stride, count };
  } catch {
    return null;
  }
}

function collectionSheetInt16(view, row, offset) {
  if (!view?.dv || !Number.isInteger(row) || row < 0) return null;
  const off = row * view.stride + offset;
  if (off + 2 > view.dv.byteLength) return null;
  try {
    return view.dv.getInt16(off, true);
  } catch {
    return null;
  }
}

function collectionSheetUint16(view, row, offset) {
  if (!view?.dv || !Number.isInteger(row) || row < 0) return null;
  const off = row * view.stride + offset;
  if (off + 2 > view.dv.byteLength) return null;
  try {
    return view.dv.getUint16(off, true);
  } catch {
    return null;
  }
}

function collectionSheetValid(view, row, offset) {
  const value = collectionSheetInt16(view, row, offset);
  return value !== null && value >= 0;
}

function collectionItemRowIndex(item, fallback) {
  const candidates = [item?.set06Row, item?.sourceRow, item?.row, item?.index];
  for (const value of candidates) {
    if (Number.isInteger(value) && value >= 0) return value;
  }
  return Number.isInteger(fallback) && fallback >= 0 ? fallback : 0;
}

function collectionNotes(item) {
  if (Array.isArray(item?.notes) && item.notes.length > 0) return item.notes;
  if (Array.isArray(item?.dossierNotes) && item.dossierNotes.length > 0) return item.dossierNotes;
  return [];
}

function collectionCharacterSheetStats(item, state, selectedIndex) {
  const view = collectionSheetView(state?.tables, 'SET_06');
  if (!view) return { age: null, heightCm: null, weightKg: null };
  const row = collectionItemRowIndex(item, selectedIndex);
  const pick = (value) => (Number.isInteger(value) && value > 0 ? value : null);
  return {
    age: pick(collectionSheetUint16(view, row, 24)),
    heightCm: pick(collectionSheetUint16(view, row, 26)),
    weightKg: pick(collectionSheetUint16(view, row, 28)),
  };
}

function collectionProfileValues(item, state, selectedIndex) {
  const empty = ['', '', '', '', '', '', ''];
  if (!item || !collectionItemUnlocked(item)) return empty;
  const stats = collectionCharacterSheetStats(item, state, selectedIndex);
  const age = item.age ?? stats.age;
  const heightCm = item.heightCm ?? stats.heightCm;
  const weightKg = item.weightKg ?? stats.weightKg;
  const text = (value) => (typeof value === 'string' ? value : '');
  return [
    text(item.gender),
    age != null ? String(age) : '',
    text(item.birthday),
    heightCm != null ? `${heightCm}cm` : '',
    weightKg != null ? `${weightKg}kg` : '',
    text(item.bloodType),
    text(item.job),
  ];
}

function collectionPaintProfileRows(ctx2d, item, state, selectedIndex) {
  const labels = ['성별', '연령', '생일', '신장', '체중', '혈액형', '직업'];
  const values = collectionProfileValues(item, state, selectedIndex);
  let painted = 0;
  labels.forEach((label, i) => {
    painted += collectionSlot0(ctx2d, label, { x: 384, y: 203 + i * 45, w: 172, h: 28 }, {
      font: ROP5_FONT_SLOTS.slot0.small,
      fill: '#f4f7a2',
      outline: '#373906',
      align: 'right',
      valign: 'top',
      maxLines: 1,
    });
  });
  values.forEach((value, i) => {
    if (!value) return;
    painted += collectionSlot0(ctx2d, value, { x: 587, y: 203 + i * 45, w: 283, h: 28 }, {
      font: ROP5_FONT_SLOTS.slot0.small,
      fill: '#f4f7a2',
      outline: '#373906',
      align: 'left',
      valign: 'top',
      maxLines: 1,
    });
  });
  return painted;
}

function collectionResolveIntroItems(frame, view, state) {
  const candidates = [
    view?.introItems, frame?.introItems, view?.goalItems, view?.relatedItems, state?.introItems,
  ];
  for (const value of candidates) {
    if (Array.isArray(value)) return value;
  }
  return [];
}

function collectionCategorySummary(state, cat) {
  const counts = state?.counts;
  const by = counts?.byCategory?.[cat] ?? counts?.byCategory?.[String(cat)] ?? null;
  const list = state?.items?.[cat] ?? state?.items?.[String(cat)] ?? null;
  const listUnlocked = Array.isArray(list)
    ? list.filter((item) => collectionItemUnlocked(item)).length : 0;
  return {
    unlocked: Number.isFinite(by?.unlocked) ? by.unlocked : listUnlocked,
    total: Number.isFinite(by?.total) ? by.total : (Array.isArray(list) ? list.length : 0),
  };
}

function collectionCharacterPool(list, view) {
  let notesTotal = 0;
  let unlocked = 0;
  if (Array.isArray(list)) {
    for (const item of list) {
      const notes = collectionNotes(item);
      notesTotal += notes.length;
      unlocked += notes.filter((note) => collectionItemUnlocked(note)).length;
    }
  }
  const total = view && view.count > 0 ? view.count : notesTotal;
  return { total, unlocked };
}

function collectionNativePool(state, cat, view, offset) {
  const list = state?.items?.[cat] ?? state?.items?.[String(cat)];
  if (cat === 0) return collectionCharacterPool(list, view);
  let total = 0;
  for (let row = 0; row < (view?.count ?? 0); row += 1) {
    if (offset === null || collectionSheetValid(view, row, offset)) total += 1;
  }
  let unlocked = 0;
  if (Array.isArray(list)) {
    list.forEach((item, idx) => {
      const row = collectionItemRowIndex(item, idx);
      const valid = offset === null || !view || collectionSheetValid(view, row, offset);
      if (valid && collectionItemUnlocked(item)) unlocked += 1;
    });
  }
  return { total, unlocked };
}

function collectionNativeSummary(state) {
  const tables = state?.tables;
  if (!tables?.sheets) return null;
  const specs = [[0, 'SET_17', null], [1, 'SET_16', null], [2, 'SET_19', 2], [3, 'SET_18', 0]];
  let unlocked = 0;
  let total = 0;
  for (const [cat, name, offset] of specs) {
    const view = collectionSheetView(tables, name);
    if (!view) return null;
    const pool = collectionNativePool(state, cat, view, offset);
    total += pool.total;
    unlocked += pool.unlocked;
  }
  const percent = total > 0 ? Math.floor((unlocked * 100) / total) : 0;
  return { unlocked, total, percent };
}

function collectionSummaryOf(state) {
  const native = collectionNativeSummary(state);
  if (native) return native;
  const counts = state?.counts;
  const hasUnlocked = Number.isFinite(counts?.unlocked);
  const hasTotal = Number.isFinite(counts?.total);
  let unlocked = hasUnlocked ? counts.unlocked : 0;
  let total = hasTotal ? counts.total : 0;
  for (let cat = 0; cat < 4; cat += 1) {
    const summary = collectionCategorySummary(state, cat);
    if (!hasUnlocked) unlocked += summary.unlocked;
    if (!hasTotal) total += summary.total;
  }
  const safeTotal = Math.max(0, Math.trunc(total));
  const safeUnlocked = Math.max(0, Math.trunc(unlocked));
  const percent = safeTotal > 0 ? Math.floor((safeUnlocked * 100) / safeTotal) : 0;
  return { unlocked: safeUnlocked, total: safeTotal, percent };
}

function collectionIsIntro(frame, view) {
  if (view?.tab === 'intro' || frame?.collectionTab === 'intro') return true;
  if (view?.state === 1 || view?.stateNum === 1 || view?.stage === 1) return true;
  return frame?.collectionState === 1 || frame?.state === 1;
}

function collectionCategoryId(btn) {
  if (Number.isInteger(btn?.id)) return btn.id;
  if (Number.isInteger(btn?.category)) return btn.category;
  const match = /^CategoryTab_(\d+)$/.exec(String(btn?.panel ?? ''));
  return match ? Number(match[1]) : -1;
}

function activeCategoryOf(state, frame, tabButtons) {
  if (Number.isInteger(state?.activeCategory)) return state.activeCategory;
  if (Number.isInteger(frame?.activeCategory)) return frame.activeCategory;
  const activeTab = (tabButtons ?? []).find((btn) => btn?.active === true);
  const id = activeTab ? collectionCategoryId(activeTab) : -1;
  return id >= 0 ? id : 0;
}

function collectionNativeActiveCategory(frame, state, tabButtons) {
  const cat = activeCategoryOf(state, frame, tabButtons);
  return Number.isInteger(cat) && cat >= 0 && cat <= 3 ? cat : 0;
}

function collectionTabLabel(btn, cat) {
  if (typeof btn?.label === 'string' && btn.label) {
    return btn.label.replace(/^[▶►\s]+/, '').replace(/\s+\d+\s*\/\s*\d+$/, '').trim();
  }
  return COLLECTION_TAB_FALLBACK[cat] ?? '컬렉션';
}

function collectionCounts(state, cat, button, list) {
  const by = state?.counts?.byCategory;
  const raw = by?.[cat] ?? by?.[String(cat)] ?? null;
  if (raw && typeof raw === 'object') {
    return {
      unlocked: Number.isFinite(raw.unlocked) ? raw.unlocked : 0,
      total: Number.isFinite(raw.total) ? raw.total : (Array.isArray(list) ? list.length : 0),
    };
  }
  const unlocked = Array.isArray(list) ? list.filter((item) => collectionItemUnlocked(item)).length : 0;
  return {
    unlocked: Number.isFinite(button?.unlockedCount) ? button.unlockedCount : unlocked,
    total: Number.isFinite(button?.totalCount) ? button.totalCount : (Array.isArray(list) ? list.length : unlocked),
  };
}

function collectionExplicitUnread(state, frame, cat, button, activeCat) {
  const by = state?.counts?.byCategory;
  const values = [
    button?.unreadCount, button?.newCount, state?.unreadByCategory?.[cat],
    state?.unreadCounts?.[cat], by?.[cat]?.unread, by?.[String(cat)]?.unread,
  ];
  // `frame.unreadCount` is the router-wide badge count (0 at rest on
  // live collection frames) and must not mask the derived per-tab count.
  if (cat === activeCat) values.push(state?.unreadCount);
  for (const value of values) {
    if (Number.isFinite(value)) return Math.max(0, Math.trunc(value));
  }
  return button?.unread === true || button?.isNew === true || button?.new === true ? 1 : null;
}

function collectionCharacterUnreadCount(state, tablesPresent, readNotes = null) {
  const list = state?.items?.[0] ?? state?.items?.['0'];
  if (!Array.isArray(list)) return 0;
  let total = 0;
  let hasNotes = false;
  list.forEach((item, charIdx) => {
    const notes = collectionNotes(item);
    if (notes.length > 0) hasNotes = true;
    total += notes.filter((note, noteIdx) => {
      // Caller-marked notes never count: `readNotes` keys
      // (`<charIdx>:<note.index>`, e.g. `0:13` / `0:14` for the first
      // character), a read `cell` (2), or an explicit `read` flag.
      if (note?.cell === 2 || note?.read === true) return false;
      if (!collectionItemUnlocked(note) || !collectionItemUnread(note, tablesPresent)) return false;
      const noteKey = Number.isInteger(note?.index) ? note.index : noteIdx;
      return !readNotes?.has(`${charIdx}:${noteKey}`) && !readNotes?.has(`${charIdx}:*`);
    }).length;
  });
  if (hasNotes) return total;
  return list.filter((item) => collectionItemUnlocked(item)
    && collectionItemUnread(item, tablesPresent)).length;
}

function collectionUnread(state, frame, cat, button, activeCat, readNotes = null) {
  const explicit = collectionExplicitUnread(state, frame, cat, button, activeCat);
  if (explicit !== null) return explicit;
  const tablesPresent = collectionHasTables(state);
  if (cat === 0) return collectionCharacterUnreadCount(state, tablesPresent, readNotes);
  const list = state?.items?.[cat] ?? state?.items?.[String(cat)];
  if (!Array.isArray(list)) return 0;
  const view18 = cat === 3 && tablesPresent ? collectionSheetView(state.tables, 'SET_18') : null;
  return list.filter((item, idx) => {
    if (!collectionItemUnlocked(item) || !collectionItemUnread(item, tablesPresent)) return false;
    if (!view18) return true;
    return collectionSheetValid(view18, collectionItemRowIndex(item, idx), 0);
  }).length;
}

function resolveCategoryList(frame, state, activeCat, tabButtons, readNotes = null) {
  return [0, 1, 2, 3].map((cat, slot) => {
    const buttons = Array.isArray(tabButtons) ? tabButtons : [];
    const button = buttons.find((btn) => collectionCategoryId(btn) === cat) ?? buttons[slot] ?? null;
    const list = state?.items?.[cat] ?? state?.items?.[String(cat)];
    const counts = collectionCounts(state, cat, button, list);
    return {
      cat, slot,
      label: collectionTabLabel(button, cat),
      active: cat === activeCat,
      unlocked: counts.unlocked,
      total: counts.total,
      unread: collectionUnread(state, frame, cat, button, activeCat, readNotes),
      button,
    };
  });
}

function nativeItemsFor(frame, state, cat, itemButtons) {
  const list = state?.items?.[cat] ?? state?.items?.[String(cat)];
  const buttons = Array.isArray(itemButtons) ? itemButtons : [];
  if (Array.isArray(list) && (list.length > 0 || buttons.length === 0)) {
    return list.map((item, index) => {
      const btn = buttons.find((candidate) => itemIndexOf(candidate) === index) ?? null;
      const merged = btn ? mergeDetail(btn, item) : { ...(item ?? {}) };
      return { ...merged, index };
    });
  }
  return buttons.map((btn, idx) => ({
    ...btn,
    index: Number.isInteger(itemIndexOf(btn)) ? itemIndexOf(btn) : idx,
  }));
}

function stateItemAt(state, cat, sel) {
  if (!state || sel < 0) return null;
  const list = state.items?.[cat] ?? state.items?.[String(cat)];
  return Array.isArray(list) ? (list[sel] ?? null) : null;
}

function resolveSelectedInfo(frame, state, cat, itemButtons) {
  const sel = collectionSelectedIndex(frame);
  const buttons = Array.isArray(itemButtons) ? itemButtons : [];
  const marked = buttons.find((btn) => btn?.selected === true) ?? null;
  let targetIndex = sel;
  if (targetIndex < 0 && marked) targetIndex = itemIndexOf(marked);
  if (targetIndex < 0) {
    const list = state?.items?.[cat] ?? state?.items?.[String(cat)] ?? null;
    if (Array.isArray(list)) targetIndex = list.findIndex((item) => item?.selected === true);
  }
  const stateItem = stateItemAt(state, cat, targetIndex);
  const btn = targetIndex >= 0
    ? (buttons.find((candidate) => itemIndexOf(candidate) === targetIndex) ?? null)
    : null;
  const item = mergeDetail(btn ?? marked, stateItem);
  if (item && targetIndex >= 0 && !Number.isInteger(item.index)) item.index = targetIndex;
  const detail = item && item.unlocked === true ? item : null;
  return { item, detail, selectedIndex: targetIndex };
}

/* --------------------------- native page painters --------------------------- */

function paintCollectionTabs(ctx2d, cats, view, assets) {
  let painted = 0;
  const limit = Math.min(cats.length, COLLECTION_TAB_RECTS.length);
  for (let i = 0; i < limit; i += 1) {
    const cat = cats[i] ?? {};
    const tab = COLLECTION_TAB_RECTS[i];
    const dataIdx = 12 + i * 7 + (cat.active ? 4 : 0);
    // `1_19.bin` parts already carry dx=-30 (inactive) / dx=-10 (active);
    // the op origin is the tab x (0), never a second manual offset.
    painted += paintOps(ctx2d, [
      collectionSpriteOp(19, dataIdx, tab.x, tab.y, 'collection-tab', {
        clip: { x: 0, y: tab.y, w: 210, h: Math.min(110, DESIGN_H - tab.y) },
      }),
    ].filter(Boolean), view, assets);
    if (cat.unread > 0) {
      painted += paintOps(ctx2d, [
        collectionSpriteOp(30, collectionUnreadDataIdx(cat.unread), 0, tab.y, 'collection-unread', {
          clip: { x: 0, y: tab.y, w: 46, h: 34 },
        }),
      ].filter(Boolean), view, assets);
      painted += drawDigitsCentered(ctx2d, assets, {
        setNo: 32, imgNo: 1, value: cat.unread, centerX: 22, y: tab.y + 18, h: 16,
        count: String(Math.trunc(cat.unread)).length, fallback: 11,
      });
    }
  }
  return painted;
}

function paintCollectionIntro(ctx2d, env) {
  const ops = [];
  collectionPushSprite(ops, 17, 15, 790, 0, 'collection-intro-rail', {
    clip: { x: 790, y: 0, w: 170, h: DESIGN_H },
  });
  collectionPushSprite(ops, 1127, 0, 288, 289, 'collection-intro-plate', {
    clip: { x: 288, y: 289, w: 672, h: 351 },
  });
  collectionPushSprite(ops, 1127, 3, 337, 318, 'collection-intro-header', {
    clip: { x: 337, y: 318, w: 174, h: 36 },
  });
  let painted = collectionPaintOpList(ctx2d, ops, env.view, env.assets);
  const summary = collectionSummaryOf(env.state);
  painted += collectionSlot0(ctx2d, '총 컬렉션 달성도', { x: 433, y: 162, w: 336, h: 28 }, {
    font: ROP5_FONT_SLOTS.slot0.small, fill: '#f2fa18', outline: '#343a10', align: 'right', valign: 'top', maxLines: 1,
  });
  painted += collectionSlot1(ctx2d, `${summary.percent}% (${summary.unlocked}/${summary.total})`, {
    x: 776, y: 180, w: 176, h: 24,
  }, {
    fill: '#99b113', outline: '#4f560a', align: 'right', valign: 'middle', maxLines: 1,
  });
  const items = collectionResolveIntroItems(env.frame, env.collectionView, env.state);
  const hasTargetGoal = env.collectionView?.hasTargetGoal ?? env.frame?.hasTargetGoal
    ?? env.state?.hasTargetGoal;
  // The no-goal message is part of the settled intro pose: on a live
  // sub-form clock it only lands once the intro settles (the restored
  // stack under a re-shown Form 15 is still in its appear leg at
  // local tick 15 and carries no such text). Frames without a live
  // clock are settled poses and always carry it.
  const liveIntroClock = env.entryTracked === true
    || (Number.isFinite(env.subformTick) && env.subformTick > 0);
  const introSettled = !liveIntroClock || env.localTick >= 45;
  if (items.length === 0 || hasTargetGoal === false) {
    if (introSettled) {
      painted += collectionSlot1(ctx2d, '현재 목표와 관련된 정보가 없습니다.', {
        x: 343, y: 456, w: 607, h: 24,
      }, {
        fill: '#7a6f69', outline: '#262121', align: 'center', valign: 'middle', maxLines: 1,
      });
    }
    return painted;
  }
  let slot = 0;
  for (const item of items.slice(0, 8)) {
    const x = INTRO_GRID_X[slot % 4];
    const y = INTRO_GRID_Y[Math.floor(slot / 4)];
    const unlocked = collectionItemUnlocked(item);
    painted += collectionDrawImage(ctx2d, env.assets, 20, unlocked ? 18 : 23, {
      x, y, w: 110, h: 110,
    });
    painted += collectionSlot1(ctx2d, unlocked ? collectionItemTitle(item) : '(미습득)', {
      x: x + 4, y: y + 74, w: 102, h: 30,
    }, {
      fill: unlocked ? '#ffffff' : '#b4b4b4', align: 'center', valign: 'middle', maxLines: 1,
    });
    if (unlocked && collectionItemUnread(item, collectionHasTables(env.state))) {
      painted += collectionDrawImage(ctx2d, env.assets, 18, 14, {
        x: x + 50, y: y + 2, w: 58, h: 41,
      });
    }
    slot += 1;
  }
  return painted;
}

function collectionCharacterView(env) {
  const items = nativeItemsFor(env.frame, env.state, 0, env.itemButtons);
  const markedIndex = items.findIndex((item) => item?.selected === true);
  // Native entry selects the first character (slot 0 highlighted with
  // the 275 bust) even before an explicit tap.
  const fallbackSelected = items.length > 0 ? 0 : -1;
  const selected = collectionSelectedIndex(env.frame) >= 0
    ? collectionSelectedIndex(env.frame)
    : (markedIndex >= 0 ? markedIndex : fallbackSelected);
  const page = Number.isInteger(env.collectionView?.page) && env.collectionView.page >= 0
    ? env.collectionView.page : null;
  const start = page !== null ? page * 3 : Math.max(0, Math.floor(Math.max(0, selected) / 3) * 3);
  return { items, selected, start };
}

function collectionCharacterHasUnread(item, tablesPresent) {
  if (!item) return false;
  if (item.unread === true || item.isNew === true || item.new === true) return true;
  return collectionNotes(item).some((note) => collectionItemUnlocked(note)
    && collectionItemUnread(note, tablesPresent));
}

function collectionCharacterSlot(ctx2d, env, item, absIndex, y, selected) {
  const slot = { x: CHARACTER_SLOT_X, y, w: CHARACTER_SLOT_W, h: CHARACTER_SLOT_H };
  const charIdx = collectionCharImageIdx(item, absIndex);
  const unlocked = collectionItemUnlocked(item);
  const selectedSlot = selected || item?.selected === true;
  const name = unlocked ? collectionItemTitle(item) : '???';
  let painted = 0;
  if (unlocked) {
    const imgNo = selectedSlot ? 275 : 276;
    painted += collectionDrawImage(ctx2d, env.assets, imgNo, charIdx, {
      x: slot.x, y: slot.y, w: slot.w, h: slot.h,
    });
  } else {
    const entry = collectionImageAt(env.assets, 276, charIdx);
    painted += collectionTintBlack(ctx2d, entry, slot.x, slot.y, slot.w, slot.h);
  }
  if (collectionCharacterHasUnread(item, collectionHasTables(env.state))) {
    painted += collectionDrawImage(ctx2d, env.assets, 18, 7, {
      x: 252, y: slot.y + 10, w: 70, h: 60,
    });
  }
  painted += collectionSlot1(ctx2d, name, {
    x: 186, y: slot.y + 91, w: 162, h: 24,
  }, {
    fill: selectedSlot ? '#ffffff' : '#f1f403',
    outline: selectedSlot ? '#34a0ea' : '#5c5f0c',
    align: 'center',
    valign: 'middle',
    maxLines: 1,
  });
  return painted;
}

function collectionCharacterStrip(ctx2d, env) {
  const { items, selected, start } = collectionCharacterView(env);
  const ops = [];
  collectionPushSprite(ops, 17, 15, 160, 0, 'collection-char-rail', {
    clip: { x: 160, y: 0, w: 213, h: DESIGN_H },
  });
  let painted = collectionPaintOpList(ctx2d, ops, env.view, env.assets);
  for (let i = 0; i < CHARACTER_SLOT_Y.length; i += 1) {
    const item = items[start + i] ?? null;
    const abs = start + i;
    painted += collectionCharacterSlot(ctx2d, env, item, abs, CHARACTER_SLOT_Y[i], abs === selected);
  }
  const arrowOps = [];
  if (start > 0) {
    collectionPushSprite(arrowOps, 21, 6, 238, 151, 'collection-char-up', {
      cutIdx: collectionTickCut(env, 21, 6, 7),
      clip: { x: 238, y: 148, w: 58, h: 38 },
    });
  }
  if (start + CHARACTER_SLOT_Y.length < items.length) {
    collectionPushSprite(arrowOps, 21, 10, 238, 529, 'collection-char-down', {
      cutIdx: collectionTickCut(env, 21, 10, 7),
      clip: { x: 238, y: 529, w: 58, h: 38 },
    });
  }
  painted += collectionPaintOpList(ctx2d, arrowOps, env.view, env.assets);
  painted += collectionPips(ctx2d, env.assets, CHARACTER_PIPS, Math.max(1, items.length - 3 + 1),
    Math.floor(Math.max(0, start) / 3), [10, 11]);
  return painted;
}

function collectionNotesCounter(ctx2d, env, item, fallbackCurrent, fallbackTotal) {
  const notes = collectionNotes(item);
  let current = fallbackCurrent;
  let total = fallbackTotal;
  if (notes.length > 0) {
    total = notes.length;
    current = notes.filter((note) => collectionItemUnlocked(note)).length;
  }
  return collectionCounter(ctx2d, env, {
    current, total, firstCenter: 800, slashX: 827, secondCenter: 894,
  });
}

function collectionCharacterDossier(ctx2d, env) {
  const { items, selected, start } = collectionCharacterView(env);
  const selectedIndex = selected >= 0 ? selected : start;
  const item = items[selectedIndex] ?? items[0] ?? null;
  const charIdx = collectionCharImageIdx(item, selectedIndex >= 0 ? selectedIndex : 0);
  const ops = [];
  // Settled bust: `264:0` parts land at (560,0)/(560,400), `264:3` at (835,171).
  collectionPushSprite(ops, 264 + charIdx, 0, 560, 0, 'collection-bust-background');
  collectionPushSprite(ops, 264 + charIdx, 3, 835, 171, 'collection-bust-nameplate');
  collectionPushSprite(ops, 1128, 2, 555, 159, 'collection-dossier-frame', {
    clip: { x: 340, y: 90, w: 620, h: 550 },
  });
  let painted = collectionPaintOpList(ctx2d, ops, env.view, env.assets);
  painted += collectionPaintProfileRows(ctx2d, item, env.state, selectedIndex);
  painted += paintOps(ctx2d, [
    collectionSpriteOp(1128, 8, 878, 556, 'collection-dossier-toggle', {
      cutIdx: collectionTickCut(env, 1128, 8, 20),
      clip: { x: 878, y: 556, w: 80, h: 80 },
    }),
  ].filter(Boolean), env.view, env.assets);
  const fallbackCurrent = items.length > 0
    ? Math.min(items.length, Math.max(0, selectedIndex) + 1) : 0;
  painted += collectionNotesCounter(ctx2d, env, item, fallbackCurrent, items.length);
  return painted;
}

function collectionCardBody(entry) {
  if (!entry?.item || !collectionItemUnlocked(entry.item)) return entry?.item ? '??????' : '';
  return collectionItemText(entry.item) || collectionItemTitle(entry.item);
}

function collectionCardEntries(env) {
  const { items, selected, start: charStart } = collectionCharacterView(env);
  const selectedItem = items[selected >= 0 ? selected : charStart] ?? items[0] ?? null;
  const notes = collectionNotes(selectedItem);
  const viewPage = Number.isInteger(env.collectionView?.page) && env.collectionView.page >= 0
    ? env.collectionView.page : null;
  if (notes.length > 0) {
    const page = viewPage ?? 0;
    const start = page * 2;
    const unlockedEntries = notes
      .map((note, idx) => ({ note, idx }))
      .filter((entry) => collectionItemUnlocked(entry.note));
    const pool = unlockedEntries.length > 0
      ? unlockedEntries
      : notes.map((note, idx) => ({ note, idx }));
    const ordinalOf = (entry) => (Number.isInteger(entry.note?.index) ? entry.note.index : entry.idx);
    const sorted = [...pool].sort((a, b) => ordinalOf(b) - ordinalOf(a));
    const entries = [0, 1].map((i) => {
      const chosen = sorted[start + i] ?? null;
      const note = chosen?.note ?? null;
      const indexValue = note && Number.isInteger(note.index)
        ? note.index + 1 : (chosen ? chosen.idx + 1 : start + i + 1);
      return { item: note, indexValue };
    });
    return {
      entries, page, start, total: notes.length,
      unlockedTotal: unlockedEntries.length, selectedItem, hasNotes: true,
      charIndex: items.indexOf(selectedItem),
    };
  }
  const page = viewPage ?? Math.floor(Math.max(0, selected) / 2);
  const start = page * 2;
  const entries = [0, 1].map((i) => ({ item: items[start + i] ?? null, indexValue: start + i + 1 }));
  return {
    entries, page, start, total: items.length, unlockedTotal: 0, selectedItem, hasNotes: false,
  };
}

function collectionCard(ctx2d, env, entry, cardY) {
  let painted = collectionSlot0(ctx2d, collectionCardBody(entry), {
    x: 402, y: cardY + 26, w: 484, h: 140,
  }, {
    font: ROP5_FONT_SLOTS.slot0.small, fill: '#adab92', outline: '#3f401a',
    align: 'left', valign: 'top', wrap: true, maxLines: 5,
  });
  if (entry?.item && collectionItemUnread(entry.item, collectionHasTables(env.state))) {
    painted += collectionDrawImage(ctx2d, env.assets, 18, 6, {
      x: 384, y: cardY - 16, w: 88, h: 57,
    });
  }
  painted += drawDigitsCentered(ctx2d, env.assets, {
    setNo: 18, imgNo: 19, value: entry?.indexValue ?? 1, centerX: 842, y: cardY + 191, h: 22, count: 2, fallback: 17,
  });
  return painted;
}

function collectionCharacterCards(ctx2d, env) {
  const {
    entries, page, start, total, unlockedTotal, selectedItem, hasNotes,
  } = collectionCardEntries(env);
  // Read marking is router-owned (leaving Form 56 transitions the
  // character read switch, native 48 -> 46): the painter only reads
  // the marked set the caller supplies, never accumulates its own.
  const pipCount = hasNotes
    ? Math.max(1, unlockedTotal - 2 + 1)
    : Math.max(1, Math.ceil(total / 2));
  let painted = collectionPips(ctx2d, env.assets, {
    x: 340, y: 243, step: 22, clip: { x: 340, y: 209, w: 24, h: 310 },
  }, pipCount, page, [10, 11]);
  for (let slot = 0; slot < 2; slot += 1) {
    const cardY = 134 + slot * 223;
    painted += paintOps(ctx2d, [
      collectionSpriteOp(1128, 0, 376, cardY, 'collection-card', {
        clip: { x: 376, y: cardY, w: 549, h: 224 },
      }),
    ].filter(Boolean), env.view, env.assets);
    painted += collectionCard(ctx2d, env, entries[slot], cardY);
  }
  const arrowOps = [];
  if (page > 0) {
    collectionPushSprite(arrowOps, 21, 6, 612, 92, 'collection-card-up', {
      cutIdx: collectionTickCut(env, 21, 6, 7),
      clip: { x: 612, y: 89, w: 58, h: 38 },
    });
  }
  // Only this dossier right-column down arrow carries the 5-tick
  // dossier-card entry extra (folder arrows at (238, *) and Form 57
  // list arrows at (622, *) keep 0): at local tick 35 it idles
  // `35 - (0 + 10 + 5) = 20` -> cut 6, while the folder down arrow
  // idles 25 (`25 % 23 = 2` -> cut 1); at static tick 45 both idle
  // 30 / 35 and land on cut 3.
  collectionPushSprite(arrowOps, 21, 10, 612, 554, 'collection-card-down', {
    cutIdx: collectionTickCut(env, 21, 10, 7, 5),
    clip: { x: 612, y: 554, w: 58, h: 38 },
  });
  painted += collectionPaintOpList(ctx2d, arrowOps, env.view, env.assets);
  painted += paintOps(ctx2d, [
    collectionSpriteOp(1128, 5, 878, 556, 'collection-card-toggle', {
      cutIdx: collectionTickCut(env, 1128, 5, 20),
      clip: { x: 878, y: 556, w: 80, h: 80 },
    }),
  ].filter(Boolean), env.view, env.assets);
  const fallbackCurrent = total > 0 ? Math.min(total, start + 1) : 0;
  painted += hasNotes
    ? collectionNotesCounter(ctx2d, env, selectedItem, fallbackCurrent, total)
    : collectionCounter(ctx2d, env, {
      current: fallbackCurrent, total, firstCenter: 800, slashX: 827, secondCenter: 894,
    });
  return painted;
}

function paintCollectionCharacter(ctx2d, env) {
  let painted = collectionCharacterStrip(ctx2d, env);
  painted += env.dossierMode === 0
    ? collectionCharacterCards(ctx2d, env)
    : collectionCharacterDossier(ctx2d, env);
  return painted;
}

function collectionFirstDefined(values) {
  for (const value of values) {
    if (value !== undefined && value !== null) return value;
  }
  return null;
}

function collectionFolderKeyOf(item) {
  const sources = [item, item?.artwork];
  const keys = ['tag', 'area', 'categoryName'];
  for (const source of sources) {
    for (const key of keys) {
      const value = source?.[key];
      if (typeof value === 'string' && value.length > 0) return value;
    }
  }
  return '';
}

function collectionFolderWindowStart(frame, view, state, explicit) {
  if (Number.isInteger(explicit) && explicit >= 0) return explicit;
  const sources = [view, state, frame];
  const keys = ['folderWindowStart', 'folderWindow', 'folderOffset', 'folderStart'];
  for (const source of sources) {
    for (const key of keys) {
      const value = source?.[key];
      if (Number.isInteger(value) && value >= 0) return value;
    }
  }
  for (const source of sources) {
    const page = source?.folderPage;
    if (Number.isInteger(page) && page >= 0) return page * 3;
  }
  const indexKeys = ['folderIndex', 'folder', 'selectedFolder'];
  for (const source of sources) {
    for (const key of indexKeys) {
      const value = source?.[key];
      if (Number.isInteger(value) && value >= 3) return Math.floor(value / 3) * 3;
    }
  }
  return 0;
}

function collectionExplicitFoldersRaw(frame, view, state, activeCat) {
  const byCategory = state?.foldersByCategory;
  const direct = collectionFirstDefined([
    view?.folders, view?.categoryFolders, state?.folders,
    byCategory?.[activeCat], byCategory?.[String(activeCat)], frame?.folders,
  ]);
  if (Array.isArray(direct)) return direct;
  if (direct && typeof direct === 'object') {
    return collectionFirstDefined([direct[activeCat], direct[String(activeCat)]]);
  }
  return null;
}

function collectionFolderSourceItems(state, activeCat, items) {
  if (Array.isArray(items)) return items;
  const list = collectionFirstDefined([
    state?.items?.[activeCat], state?.items?.[String(activeCat)],
  ]);
  return Array.isArray(list) ? list : [];
}

function collectionDeriveFolders(items, windowStart, tablesPresent = false) {
  const groups = [];
  const byName = new Map();
  for (const item of items) {
    const name = collectionFolderKeyOf(item);
    let group = byName.get(name);
    if (!group) {
      group = {
        index: groups.length, name, total: 0, unlocked: 0, locked: false, unread: false,
      };
      byName.set(name, group);
      groups.push(group);
    }
    group.total += 1;
    if (collectionItemUnlocked(item)) {
      group.unlocked += 1;
      if (collectionItemUnread(item, tablesPresent)) group.unread = true;
    }
  }
  for (const group of groups) group.locked = group.unlocked === 0;
  return groups.slice(windowStart, windowStart + 3);
}

function collectionNormalizeFolder(folder, index) {
  const total = firstFiniteNumber([
    folder.total, folder.totalCount, folder.count, folder.size,
  ]) ?? 0;
  const unlocked = firstFiniteNumber([
    folder.unlocked, folder.unlockedCount, folder.open, folder.openCount,
  ]) ?? total;
  const name = collectionItemTitle({ title: folder.title ?? folder.name ?? folder.label });
  const locked = folder.locked === true || folder.unlocked === false;
  const unread = folder.unread === true || folder.isNew === true
    || (Number.isFinite(folder.unreadCount) && folder.unreadCount > 0);
  return { index, name, total, unlocked, locked, unread };
}

function collectionFoldersOf(frame, view, state, activeCat, items = null, windowStart = null) {
  const start = collectionFolderWindowStart(frame, view, state, windowStart);
  const raw = collectionExplicitFoldersRaw(frame, view, state, activeCat);
  if (Array.isArray(raw)) {
    return raw.slice(start, start + 3).map((folder, offset) => collectionNormalizeFolder(folder ?? {}, start + offset));
  }
  return collectionDeriveFolders(
    collectionFolderSourceItems(state, activeCat, items), start, collectionHasTables(state),
  );
}

function collectionTotalFolders(frame, view, state, activeCat, items) {
  const raw = collectionExplicitFoldersRaw(frame, view, state, activeCat);
  if (Array.isArray(raw)) return raw.length;
  const seen = new Set();
  for (const item of items ?? []) seen.add(collectionFolderKeyOf(item));
  return seen.size;
}

function collectionFolderItems(items, folder) {
  if (!Array.isArray(items) || !folder) return Array.isArray(items) ? items : [];
  const filtered = items.filter((item) => collectionFolderKeyOf(item) === folder.name);
  return filtered.length > 0 ? filtered : items;
}

function firstFiniteNumber(values) {
  for (const value of values) {
    if (Number.isFinite(value)) return Math.max(0, Math.trunc(value));
  }
  return null;
}

function collectionFolderIndex(env) {
  const values = [
    env.collectionView?.folderIndex, env.collectionView?.folder,
    env.collectionView?.selectedFolder, env.state?.folderIndex, env.state?.folder,
  ];
  for (const value of values) {
    if (Number.isInteger(value) && value >= 0) return value % 3;
  }
  return 0;
}

function collectionFolderIconIdx(activeCat, index, selected) {
  if (activeCat === 1 && index === 0) return 40 + (selected ? 1 : 0);
  if (activeCat === 1) return (index - 1) * 2 + (selected ? 1 : 0);
  return index * 2 + (selected ? 1 : 0);
}

function collectionFolderStrip(ctx2d, env, folders, selectedFolder, totalFolders = null) {
  const ops = [];
  collectionPushSprite(ops, 17, 15, 160, 0, 'collection-other-rail', {
    clip: { x: 160, y: 0, w: 213, h: DESIGN_H },
  });
  let painted = collectionPaintOpList(ctx2d, ops, env.view, env.assets);
  const folderTotal = Number.isInteger(totalFolders) && totalFolders >= 0
    ? totalFolders : (Array.isArray(folders) ? folders.length : 0);
  const firstFolderIndex = folders?.[0]?.index ?? 0;
  const windowIndex = Math.floor(firstFolderIndex / 3);
  painted += collectionPips(ctx2d, env.assets, OTHER_FOLDER_PIPS,
    Math.max(1, folderTotal - 3 + 1), windowIndex, [10, 11]);
  const glyphW = collectionDigitGlyphW(env.assets, 18, 15, 11);
  const limit = Math.min(3, Array.isArray(folders) ? folders.length : 0);
  for (let i = 0; i < limit; i += 1) {
    const folder = folders[i];
    const slot = { x: OTHER_FOLDER_X, y: OTHER_FOLDER_Y[i], w: OTHER_FOLDER_W, h: OTHER_FOLDER_H };
    const selected = i === selectedFolder;
    painted += collectionDrawImage(ctx2d, env.assets, 21,
      collectionFolderIconIdx(env.activeCat, i, selected), {
        x: slot.x, y: slot.y, w: slot.w, h: slot.h,
      });
    if (folder.unread) {
      painted += collectionDrawImage(ctx2d, env.assets, 18, 14, {
        x: 238, y: slot.y + 3, w: 58, h: 41,
      });
    }
    painted += collectionSlot1(ctx2d, folder.locked ? '??????' : folder.name, {
      x: 186, y: slot.y + 80, w: 162, h: 24,
    }, {
      fill: selected ? '#ffe700' : '#b2b810',
      outline: selected ? '#b97000' : '#321e00',
      align: 'center', valign: 'middle', maxLines: 1,
    });
    painted += drawDigitsRight(ctx2d, env.assets, {
      setNo: 18, imgNo: 15, value: folder.unlocked, rightX: 240,
      y: OTHER_FOLDER_SLASH_Y[i], h: 15, count: 2, fallback: glyphW,
    });
    painted += collectionDrawDigits(ctx2d, env.assets, {
      setNo: 18, imgNo: 15, value: folder.total, x: 273,
      y: OTHER_FOLDER_SLASH_Y[i], h: 15, count: 2,
    });
    painted += collectionDrawImage(ctx2d, env.assets, 18, 16, {
      x: 262, y: OTHER_FOLDER_SLASH_Y[i], w: 11, h: 15,
    });
  }
  const arrowOps = [];
  // UP paints whenever the strip is scrolled at all (mirrors the
  // character strip `start > 0`), not only from the second window on.
  if (firstFolderIndex > 0) {
    collectionPushSprite(arrowOps, 21, 6, 238, 151, 'collection-other-folder-up', {
      cutIdx: collectionTickCut(env, 21, 6, 7),
      clip: { x: 238, y: 148, w: 58, h: 38 },
    });
  }
  collectionPushSprite(arrowOps, 21, 10, 238, 529, 'collection-other-folder-down', {
    cutIdx: collectionTickCut(env, 21, 10, 7),
    clip: { x: 238, y: 529, w: 58, h: 38 },
  });
  painted += collectionPaintOpList(ctx2d, arrowOps, env.view, env.assets);
  return painted;
}

function collectionOtherRows(items, page) {
  const start = page * OTHER_ROW_Y.length;
  return { start, rows: items.slice(start, start + OTHER_ROW_Y.length) };
}

function collectionOtherRow(ctx2d, env, item, absIndex, y, selected) {
  const unlocked = collectionItemUnlocked(item);
  const number = Math.max(1, absIndex + 1);
  let painted = drawDigitsCentered(ctx2d, env.assets, {
    setNo: 18, imgNo: unlocked ? 19 : 21, value: number, centerX: 415, y, h: 22, count: 2, fallback: 17,
  });
  painted += collectionDrawImage(ctx2d, env.assets, 18, unlocked ? 13 : 1, {
    x: 455, y: y + 6, w: 55, h: 59,
  });
  const title = unlocked ? collectionItemTitle(item) : '??????';
  painted += collectionSlot0(ctx2d, title, {
    x: 510, y: y + 21, w: 420, h: 28,
  }, {
    font: ROP5_FONT_SLOTS.slot0.small,
    fill: unlocked ? '#c78716' : '#828282',
    outline: unlocked ? '#361c0b' : '#000000',
    align: 'left',
    valign: 'middle',
    maxLines: 1,
  });
  return painted;
}

/** Form 57 (`1_56.bin` regs 25..33) SET_1130 frame: 3 category panes x rest/appear/close. */
function collectionOtherFrameData(env) {
  const slot = Math.max(0, Math.min(2, (env.activeCat ?? 1) - 1));
  const raw = env.frame?.otherPhase ?? env.collectionView?.otherPhase;
  const phase = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  const offset = ['appear', 'in', 'enter'].includes(phase) ? 1
    : (['close', 'closing', 'out', 'leave'].includes(phase) ? 2 : 0);
  return slot * 3 + offset;
}

function collectionOtherCounterValues(items, folder, selected, start) {
  let current = 0;
  if (Number.isFinite(folder?.unlocked)) current = folder.unlocked;
  else if (items.length > 0) current = Math.min(items.length, selected >= 0 ? selected + 1 : start + 1);
  const total = Number.isFinite(folder?.total) ? folder.total : items.length;
  return { current, total };
}

function collectionOtherList(ctx2d, env, items, folder = null) {
  const ops = [];
  collectionPushSprite(ops, 1130, collectionOtherFrameData(env), 340, 146, 'collection-other-frame', {
    clip: { x: 340, y: 146, w: 620, h: 431 },
  });
  let painted = collectionPaintOpList(ctx2d, ops, env.view, env.assets);
  const page = Number.isInteger(env.collectionView?.page) && env.collectionView.page >= 0
    ? env.collectionView.page : 0;
  const selected = collectionSelectedIndex(env.frame);
  const { start, rows } = collectionOtherRows(items, page);
  const arrowOps = [];
  if (page > 0) {
    collectionPushSprite(arrowOps, 21, 6, 622, 154, 'collection-other-list-up', {
      cutIdx: collectionTickCut(env, 21, 6, 7),
      clip: { x: 622, y: 151, w: 58, h: 38 },
    });
  }
  collectionPushSprite(arrowOps, 21, 10, 622, 529, 'collection-other-list-down', {
    cutIdx: collectionTickCut(env, 21, 10, 7),
    clip: { x: 622, y: 529, w: 58, h: 38 },
  });
  painted += collectionPaintOpList(ctx2d, arrowOps, env.view, env.assets);
  for (let i = 0; i < rows.length && i < OTHER_ROW_Y.length; i += 1) {
    const abs = start + i;
    painted += collectionOtherRow(ctx2d, env, rows[i], abs, OTHER_ROW_Y[i], abs === selected);
  }
  painted += collectionPips(ctx2d, env.assets, OTHER_LIST_PIPS,
    Math.max(1, items.length - 5 + 1), page, [10, 11]);
  const { current, total } = collectionOtherCounterValues(items, folder, selected, start);
  painted += collectionCounter(ctx2d, env, {
    current, total, firstCenter: 860, slashX: 897, secondCenter: 974,
  });
  return painted;
}

function paintCollectionOther(ctx2d, env) {
  const selectedFolder = collectionFolderIndex(env);
  const allItems = nativeItemsFor(env.frame, env.state, env.activeCat, env.itemButtons);
  const folders = collectionFoldersOf(env.frame, env.collectionView, env.state, env.activeCat, allItems);
  const totalFolders = collectionTotalFolders(
    env.frame, env.collectionView, env.state, env.activeCat, allItems,
  );
  const folder = folders[selectedFolder] ?? folders[0] ?? null;
  const items = collectionFolderItems(allItems, folder);
  let painted = collectionFolderStrip(ctx2d, env, folders, selectedFolder, totalFolders);
  painted += collectionOtherList(ctx2d, env, items, folder);
  return painted;
}

function collectionModeOps(ops, dossierMode) {
  const blocked = dossierMode === 0 ? new Set([2, 5]) : new Set([0, 1, 6]);
  return (Array.isArray(ops) ? ops : []).filter((op) => {
    const sprite = op?.sprite;
    if (sprite?.setNo === 30) return false;
    return !(sprite?.setNo === 1128 && blocked.has(sprite.dataIdx));
  });
}

function collectionDetailTagData(detail) {
  const category = detail?.category ?? detail?.state?.activeCategory;
  const sheet = detail?.artwork?.sheet ?? detail?.sheet;
  const kind = typeof detail?.kind === 'string' ? detail.kind.toLowerCase() : '';
  if (category === 4 || kind === 'profile' || sheet === 'SET_36') return 9;
  if (category === 1 || kind === 'case' || kind === 'casefile' || sheet === 'SET_16') return 6;
  return 3;
}

function collectionDetailFullscreen(ctx2d, detail, view, assets) {
  let painted = collectionDim(ctx2d, view, 0.8);
  const art = artworkOf(detail);
  if (!art) return painted;
  const imgSet = imageSetOfArtwork(art);
  const entry = imgSet === null ? null : collectionImageAt(assets, imgSet, art.imgNo ?? art.imgIndex ?? 0);
  if (entry && entry.w > 0 && entry.h > 0) {
    const scale = Math.min(view.viewW / entry.w, view.viewH / entry.h);
    const dw = Math.max(1, Math.round(entry.w * scale));
    const dh = Math.max(1, Math.round(entry.h * scale));
    painted += collectionDrawEntry(ctx2d, entry, {
      x: Math.round((view.viewW - dw) / 2),
      y: Math.round((view.viewH - dh) / 2),
      w: dw,
      h: dh,
    });
    return painted;
  }
  painted += paintArtworkBox(ctx2d, art, { x: 0, y: 0, w: view.viewW, h: view.viewH }, view, assets);
  return painted;
}

function collectionDetailCounter(ctx2d, env, detail) {
  const selected = collectionSelectedIndex(env.frame);
  const list = env.state?.items?.[env.activeCat] ?? env.state?.items?.[String(env.activeCat)] ?? [];
  const total = Array.isArray(list) ? list.length : 0;
  const current = selected >= 0 ? selected + 1 : 1;
  let painted = paintOps(ctx2d, [
    collectionSpriteOp(17, 22, 784, 507, 'collection-detail-slash'),
  ].filter(Boolean), env.view, env.assets);
  painted += collectionDrawDigits(ctx2d, env.assets, {
    setNo: 18, imgNo: 15, value: current, x: 762, y: 507, h: 15, count: 2,
  });
  painted += collectionDrawDigits(ctx2d, env.assets, {
    setNo: 18, imgNo: 15, value: total, x: 800, y: 507, h: 15, count: 2,
  });
  return painted + (detail ? 0 : 0);
}

/** Form 15 (`1_14.bin`) native control rects, by reg (paint anchors). */
export const ROP5_COLLECTION_DETAIL_CONTROLS = Object.freeze({
  1: Object.freeze({ x: 32, y: 75, w: 896, h: 545 }),
  25: Object.freeze({ x: 0, y: 100, w: 100, h: 540 }),
  26: Object.freeze({ x: 860, y: 100, w: 100, h: 540 }),
  27: Object.freeze({ x: 830, y: 0, w: 130, h: 130 }),
  28: Object.freeze({ x: 0, y: 0, w: 960, h: 640 }),
});

function collectionDetailValidTotal(env) {
  const list = env.state?.items?.[env.activeCat] ?? env.state?.items?.[String(env.activeCat)] ?? [];
  return (Array.isArray(list) ? list : []).filter((item) => item?.unlocked === true).length;
}

function paintCollectionDetail(ctx2d, env, detail) {
  if (env.detailFullscreen) return collectionDetailFullscreen(ctx2d, detail, env.view, env.assets);
  const ops = [];
  collectionPushSprite(ops, 17, 0, 119, 144, 'collection-detail-frame');
  collectionPushSprite(ops, 17, collectionDetailTagData(detail), 145, 160, 'collection-detail-tag');
  collectionPushSprite(ops, 263, 0, 759, 112, 'collection-detail-close');
  // Form 15 page buttons (regs 25/26) only show when more than one valid
  // entry exists (`__ChangeUICtrlVisable` gate on count > 1 @0x12d0ee).
  const validTotal = collectionDetailValidTotal(env);
  if (validTotal > 1) {
    collectionPushSprite(ops, 17, 13, 126, 300, 'collection-detail-prev');
    collectionPushSprite(ops, 17, 14, 770, 300, 'collection-detail-next');
  }
  const art = artworkOf(detail);
  const artPainted = art
    ? paintArtworkBox(ctx2d, art, { x: 159, y: 200, w: 260, h: 260 }, env.view, env.assets)
    : 0;
  let painted = collectionPaintOpList(ctx2d, ops, env.view, env.assets) + artPainted;
  painted += collectionSlot0(ctx2d, collectionItemTitle(detail), { x: 450, y: 180, w: 360, h: 60 }, {
    font: ROP5_FONT_SLOTS.slot0.big, fill: '#f4d898', align: 'left', valign: 'top', maxLines: 2,
  });
  painted += collectionSlot0(ctx2d, collectionItemText(detail), { x: 450, y: 250, w: 360, h: 220 }, {
    font: ROP5_FONT_SLOTS.slot0.small, fill: '#e8edf4', align: 'left', valign: 'top', maxLines: 8,
  });
  painted += collectionDetailCounter(ctx2d, env, detail);
  return painted;
}

function collectionDetailFor(env) {
  if (env.detail) return env.detail;
  const direct = env.collectionView?.detailItem ?? env.collectionView?.detail ?? env.state?.detailItem ?? null;
  if (direct && typeof direct === 'object' && !Array.isArray(direct)) return direct;
  return env.selectedInfo?.item ?? null;
}

function collectionDetailVisible(env, detail) {
  if (!detail) return false;
  return env.detailFullscreen === true
    || env.collectionView?.tab === 'detail' || env.collectionView?.detailOpen === true
    || env.collectionView?.detail === true || env.frame?.detailOpen === true;
}

const COLLECTION_SUPPLIED_BLOCKED = new Set([
  '17:0', '17:3', '17:6', '17:9', '17:13', '17:15', '17:21', '17:23', '17:32',
  '21:0', '21:6', '21:10', '21:23',
  '1127:0', '1127:3',
  '1128:0', '1128:1', '1128:2', '1128:5', '1128:6', '1128:8',
]);
const COLLECTION_TAB_DATA = new Set([0, 3, 12, 15, 16, 19, 22, 23, 26, 29, 30, 33, 36, 37]);

/** Supplied ops minus every sprite the native painters synthesize themselves. */
function collectionSuppliedOps(ops) {
  return (Array.isArray(ops) ? ops : []).filter((op) => {
    if (op?.kind === 'image') return false;
    const sprite = op?.sprite;
    if (!sprite) return true;
    if (sprite.setNo === 263 || sprite.setNo === 1130 || sprite.setNo === 264) return false;
    if (sprite.setNo === 19 && COLLECTION_TAB_DATA.has(sprite.dataIdx)) return false;
    return !COLLECTION_SUPPLIED_BLOCKED.has(`${sprite.setNo}:${sprite.dataIdx}`);
  });
}

function collectionHasForm12Background(frame, ops) {
  if (frame?.formId === 12) return true;
  return (Array.isArray(ops) ? ops : []).some(
    (op) => op?.sprite?.setNo === 17 && op?.sprite?.dataIdx === 23,
  );
}

function collectionIsStandaloneCommon(frame, collectionView) {
  if (frame?.formId !== 58) return false;
  return collectionView?.tab === 'common' || frame?.subForm === null;
}

function paintCollectionChrome(ctx2d, frame, cats, view, assets, env = null) {
  const ops = [];
  collectionPushSprite(ops, 21, 0, 0, 0, 'collection-header-bar');
  collectionPushSprite(ops, 19, 0, 0, 0, 'collection-title-crest');
  collectionPushSprite(ops, 19, 3, 0, 0, 'collection-title-label');
  let painted = collectionPaintOpList(ctx2d, ops, view, assets);
  painted += paintCollectionTabs(ctx2d, cats, view, assets);
  painted += paintCollectionClose(ctx2d, frame, view, assets, env);
  return painted;
}

function collectionCancelHeld(frame) {
  const names = [
    frame?.pressedPanel, frame?.heldPanel, frame?.pressedButton, frame?.held, frame?.pressed,
  ];
  const heldNames = new Set(['CollectionCancel', 'Cancel', 'CancelBtn']);
  if (names.some((name) => heldNames.has(name))) return true;
  const buttons = Array.isArray(frame?.buttons) ? frame.buttons : [];
  return buttons.some((btn) => (btn?.panel === 'CollectionCancel' || btn?.kind === 'cancel')
    && btn?.pressed === true);
}

/**
 * Close-X loop cut (`263:0`, durations `[20, 0, ...]`, 40-tick cycle).
 * Unicorn probed `cGameInCollectionMenu_Common` every tick `t=1..70`:
 * `263:0` starts at tick 0 with NO 69-tick entry offset (`t=1..20`
 * -> cut 0, `t=25` -> cut 5, `t=45` / `t=90` / `t=135` -> cut 0). The
 * Form 58 rail clock runs continuously on the total tick and never
 * resets when switching tabs (55 -> 56 -> 57), so the total tick is
 * passed directly with no subtraction.
 */
function collectionCloseCut(env) {
  if (!env) return 0;
  const total = Number.isFinite(env.totalTick)
    ? env.totalTick : collectionTickOf(env.frame, env.collectionView);
  return collectionLoopCut(env.assets, 263, 0, Math.max(0, total), 20);
}

function paintCollectionClose(ctx2d, frame, view, assets, env = null) {
  // A Form 58 rail drawn as an underlay beneath a re-shown Form 15
  // paints its full-screen black base rect ahead of the close X
  // (the in-menu top-form draw suppresses it).
  if (env?.collectionView?.detailUnderlay === true && typeof ctx2d?.fillRect === 'function') {
    ctx2d.save();
    try {
      ctx2d.globalAlpha = 1;
      ctx2d.fillStyle = '#000000';
      ctx2d.fillRect(0, 0, view.viewW, view.viewH);
    } finally {
      ctx2d.restore();
    }
  }
  const dataIdx = collectionCancelHeld(frame) ? 2 : 0;
  const op = collectionSpriteOp(263, dataIdx, 851, 0, 'collection-close', {
    cutIdx: dataIdx === 0 ? collectionCloseCut(env) : 0,
  });
  if (!op) return 0;
  return paintOps(ctx2d, [op], view, assets);
}

function collectionNativeEnv(frame, collectionView, view, assets) {
  const nestedState = collectionView?.state;
  const viewState = collectionView && typeof collectionView === 'object'
    && (collectionView.counts || collectionView.items || collectionView.introItems)
    ? collectionView : null;
  const state = nestedState && typeof nestedState === 'object'
    ? nestedState : (frame?.collectionState && typeof frame.collectionState === 'object'
      ? frame.collectionState : viewState);
  const { tabs: tabButtons, items: itemButtons } = partitionButtons(frame);
  const readNotes = collectionReadNotesOf(frame, collectionView, state);
  const activeCat = collectionNativeActiveCategory(frame, state, tabButtons);
  const cats = resolveCategoryList(frame, state, activeCat, tabButtons, readNotes).slice(0, 4);
  const selectedInfo = resolveSelectedInfo(frame, state, activeCat, itemButtons);
  // Entering the character tab with no explicit selection opens the
  // 2-card notes list (native entry state); the router view's default
  // dossierMode 1 only applies once a character is actually selected.
  const hasSelection = selectedInfo.selectedIndex >= 0;
  return {
    frame, state, collectionView, view, assets, cats, activeCat, itemButtons, selectedInfo, readNotes,
    detail: selectedInfo.detail,
    dossierMode: hasSelection
      ? (collectionView?.dossierMode ?? frame?.dossierMode ?? 1)
      : 0,
    detailFullscreen: collectionView?.detailFullscreen === true || frame?.detailFullscreen === true,
  };
}

function paintCollectionSupplied(ctx2d, frame, env) {
  const rawFrameOps = Array.isArray(frame?.spriteOps) ? frame.spriteOps : [];
  const rawSubFormOps = mountedSubFormOps(frame);
  const suppliedOps = collectionSuppliedOps([
    ...collectionModeOps(rawFrameOps, env.dossierMode),
    ...collectionModeOps(rawSubFormOps, env.dossierMode),
  ]);
  let painted = 0;
  // The Form 12 `17:23` panorama belongs to the standalone Form 12
  // frame; live sub-form frames (55/56/57 over the 58 rail, keyed by
  // `collectionView.tab`) never repaint it — native event frames carry
  // no background tiles even though the router supplies Form 12 ops.
  const subformTabs = new Set(['intro', 'character', 'case', 'location', 'misc', 'other']);
  const isSubformFrame = subformTabs.has(env.collectionView?.tab);
  if (!isSubformFrame && collectionHasForm12Background(frame, [...rawFrameOps, ...rawSubFormOps])) {
    painted += paintOps(ctx2d, [
      collectionSpriteOp(17, 23, -159, -79, 'collection-form12-background'),
    ].filter(Boolean), env.view, env.assets);
  }
  painted += paintOps(ctx2d, suppliedOps, env.view, env.assets);
  return painted;
}

function collectionResolveTabCats(env, frame, isIntro, isStandalone) {
  if (isStandalone) return env.cats.map((cat) => ({ ...cat, active: false }));
  if (!isIntro) return env.cats;
  const explicit = partitionButtons(frame).tabs.find((btn) => btn?.active === true) ?? null;
  const explicitCat = explicit ? collectionCategoryId(explicit) : -1;
  if (explicitCat < 0) return env.cats.map((cat) => ({ ...cat, active: false }));
  return env.cats.map((cat) => ({ ...cat, active: cat.cat === explicitCat }));
}

/**
 * Caller form-scope setter (`frame.onFormScope` / `plan.onFormScope`),
 * falling back to the recording context's `setActiveForm` seam when the
 * caller supplies none. `prev` is the scope recorded before this paint
 * (null when the context cannot report one).
 */
function collectionScopeSetter(ctx2d, frame, plan) {
  const setScope = frame?.onFormScope ?? plan?.onFormScope ?? null;
  const apply = setScope ?? (typeof ctx2d?.setActiveForm === 'function'
    ? (id) => ctx2d.setActiveForm(id)
    : null);
  const prev = typeof ctx2d?.getActiveForm === 'function' ? ctx2d.getActiveForm() : null;
  return { apply, prev };
}

/** Sub-form id behind the active tab (55 intro / 56 character / 57 other). */
function collectionSubFormId(frame, collectionView, env) {
  if (collectionIsIntro(frame, collectionView)) return 55;
  return env.activeCat === 0 ? 56 : 57;
}

function paintNativeCollection(ctx2d, frame, plan, view, assets) {
  const collectionView = collectionViewOf(frame);
  const env = collectionNativeEnv(frame, collectionView, view, assets);
  attachCollectionLocalTick(frame, collectionView, env);
  const isIntro = collectionIsIntro(frame, collectionView);
  const isStandalone = collectionIsStandaloneCommon(frame, collectionView);
  const tabCats = collectionResolveTabCats(env, frame, isIntro, isStandalone);
  const { apply: applyScope, prev: prevScope } = collectionScopeSetter(ctx2d, frame, plan);
  let painted = warmCollectionAssets(assets, env);
  // Native stack `[12, 55/56/57, 58]`: the Form 12 manager is entered
  // first (in sub-form state its Draw emits no `17:23` background ops —
  // the flags word is `0x1`, so the first ops already carry the
  // sub-form id while `frames[].forms` is `[12, sub, 58]`), then the
  // active sub-form, then the Form 58 common rail + cancel button.
  applyScope?.(12);
  if (isStandalone) {
    painted += paintCollectionSupplied(ctx2d, frame, env);
    applyScope?.(58);
    painted += paintCollectionChrome(ctx2d, frame, tabCats, view, assets, env);
  } else {
    applyScope?.(collectionSubFormId(frame, collectionView, env));
    painted += paintCollectionSupplied(ctx2d, frame, env);
    if (isIntro) painted += paintCollectionIntro(ctx2d, env);
    else if (env.activeCat === 0) painted += paintCollectionCharacter(ctx2d, env);
    else painted += paintCollectionOther(ctx2d, env);
    applyScope?.(58);
    painted += paintCollectionChrome(ctx2d, frame, tabCats, view, assets, env);
    const detail = collectionDetailFor(env);
    if (detail && collectionDetailVisible(env, detail)) painted += paintCollectionDetail(ctx2d, env, detail);
  }
  if (prevScope !== null && prevScope !== undefined) applyScope?.(prevScope);
  return painted;
}

function warmCollectionAssets(assets, env) {
  for (const setNo of ROP5_COLLECTION_REQUIRED_SETS) requestSetSafe(assets, setNo);
  requestSetSafe(assets, 264);
  for (const [setNo, imgNo] of COLLECTION_WARM_IMAGES) requestImageSafe(assets, setNo, imgNo);
  if (env.activeCat === 0) {
    for (let i = 0; i < 9; i += 1) requestSetSafe(assets, 264 + i);
    for (let i = 0; i < 10; i += 1) {
      requestImageSafe(assets, 275, i);
      requestImageSafe(assets, 276, i);
    }
  }
  if (env.activeCat > 0) {
    for (let i = 0; i < 42; i += 1) requestImageSafe(assets, 21, i);
  }
  return 0;
}

/**
 * Paint the native Collection page: Form 12 `17:23` background, the active
 * Form 55 intro / Form 56 character / Form 57 other pane, then the Form 58
 * common chrome (header, category tabs, close X) on top, the Form 15 detail
 * viewer only when explicitly open, and the minimal legacy fallback only
 * when zero mounted sets/assets are present.
 * @param {any} ctx2d
 * @param {any} frame router paint frame (`buttons`, `spriteOps`, `collectionView`)
 * @param {any} plan `{ viewW, viewH }` live-surface plan
 * @param {any} assets scene assets adapter, or null for the headless fallback
 * @returns {number} painted count
 */
/**
 * Standalone Form 15 (`cGameCommonInfoForm`, `1_14.bin`) reader chrome:
 * the opaque black reader base (reg 0), the `16:0` header bar (reg 4
 * group) clipped to the top 56px band, the index-number area (reg 7
 * `16:3` plate + reg 8 three big `17` glyphs), the total-number area
 * (reg 9 `16:4` plate + reg 10 three small `17` glyphs), and the
 * `263:0` close button (reg 21) on its looping cut clock. The info
 * text/title panels (regs 1/11/12) carry no chrome of their own here.
 */
/** Form 15 entry leg before the reg-21 cancel sprite (`263:0`) counter
 *  starts (native ticks: local 10 -> cut 0, 45 -> cut 18, tap-inclusive
 *  57 -> cut 0, 69 -> cut 2; the Form 58 common close has no such leg). */
const COLLECTION_COMMON_INFO_CLOSE_ENTRY_TICKS = 7;

/** Total-number area value: the `stInfoData` vector size built by
 *  `__SetDataByInfoType` @0x12dd9c (empty for info types other than
 *  16/18/19, hence 000 on a default-constructed form). Only an explicit
 *  frame total supplies a non-zero vector size. */
function collectionCommonInfoTotal(frame, collectionView) {
  const candidates = [
    frame?.commonInfoTotal, collectionView?.commonInfoTotal,
    frame?.totalNumber, collectionView?.totalNumber,
  ];
  for (const value of candidates) {
    if (Number.isInteger(value) && value >= 0) return value;
  }
  return 0;
}

/** Form 15 close cut on the sub-form-local clock (reset when the reader
 *  opens), stepped through the genuine `263:0` cut durations. Static
 *  frames carry no live sub-form clock, so the local tick falls back to
 *  the total tick exactly as in `attachCollectionLocalTick`. */
function collectionCommonInfoCloseCut(frame, collectionView, assets) {
  const env = attachCollectionLocalTick(frame, collectionView, {});
  // On the live router lane the reader-open release tick lands in the
  // total clock before the sub-form clock starts (`entryTracked`), while
  // the native sprite counter starts on that same Process tick; the
  // standalone probe counts it in the local tick directly. Compensate
  // the one-tick lag only when a live sub-form clock is behind the total.
  const liveLag = env.entryTracked === true ? 1 : 0;
  const idle = Math.max(0, env.localTick + liveLag - COLLECTION_COMMON_INFO_CLOSE_ENTRY_TICKS);
  return collectionLoopCut(assets, 263, 0, idle, 20);
}

function paintCollectionCommonInfo(ctx2d, frame, plan, view, assets) {
  const { apply: applyScope, prev: prevScope } = collectionScopeSetter(ctx2d, frame, plan);
  applyScope?.(15);
  let painted = 0;
  if (typeof ctx2d?.fillRect === 'function') {
    ctx2d.fillStyle = '#000000';
    ctx2d.fillRect(0, 0, view.viewW, view.viewH);
    painted += 1;
  }
  painted += paintOps(ctx2d, [
    collectionSpriteOp(16, 0, 0, 0, 'collection-info-header', {
      clip: { x: 0, y: 0, w: view.viewW, h: 56 },
    }),
    collectionSpriteOp(16, 3, 0, 3, 'collection-info-index-plate', {
      clip: { x: 0, y: 3, w: 36, h: 53 },
    }),
  ].filter(Boolean), view, assets);
  const collectionView = collectionViewOf(frame);
  const total = collectionCommonInfoTotal(frame, collectionView);
  const index = Math.max(0, collectionSelectedIndex(frame));
  // The index number is three per-glyph `17:(2+digit)` images (33x52 at
  // a 31px advance); the total number is three zero-padded slices of the
  // `17:18` strip (15x24 cells).
  const drawIndexRow = (value) => {
    const digits = collectionPaddedDigits(value, 3);
    let count = 0;
    for (let i = 0; i < digits.length; i += 1) {
      const digit = digits.charCodeAt(i) - 48;
      if (digit < 0 || digit > 9) continue;
      count += collectionDrawImage(ctx2d, assets, 17, 2 + digit, {
        x: 35 + i * 31, y: 4, w: 33, h: 52,
      });
    }
    return count;
  };
  const drawTotalRow = (value) => {
    const entry = collectionImageAt(assets, 17, 18);
    if (!entry || !(entry.w > 0) || !(entry.h > 0)) return 0;
    const cellW = Math.max(1, Math.round(entry.w / 10));
    const digits = collectionPaddedDigits(value, 3);
    let count = 0;
    for (let i = 0; i < digits.length; i += 1) {
      const digit = digits.charCodeAt(i) - 48;
      if (digit < 0 || digit > 9) continue;
      count += collectionDrawEntry(ctx2d, entry, {
        x: 146 + i * 15, y: 15, w: cellW, h: 24,
      }, {
        x: digit * cellW, y: 0, w: cellW, h: entry.h,
      });
    }
    return count;
  };
  painted += drawIndexRow(index);
  painted += paintOps(ctx2d, [
    collectionSpriteOp(16, 4, 131, 15, 'collection-info-total-plate', {
      clip: { x: 131, y: 15, w: 15, h: 24 },
    }),
  ].filter(Boolean), view, assets);
  painted += drawTotalRow(total);
  const closeCut = collectionCommonInfoCloseCut(frame, collectionView, assets);
  painted += paintOps(ctx2d, [
    collectionSpriteOp(263, 0, 851, 0, 'collection-info-close', {
      cutIdx: closeCut,
      clip: { x: 851, y: 0, w: 109, h: 110 },
    }),
  ].filter(Boolean), view, assets);
  if (prevScope !== null && prevScope !== undefined) applyScope?.(prevScope);
  return painted;
}

/**
 * Form 12 manager pane under a re-shown Form 15 (`[12, sub, 58, 15]`
 * full-stack composite): the shared `21:23` menu background, the
 * animating `17:23` tile field, and the rest chrome/rail sprites of
 * `1_11.bin` regs 2/5/8/11/14/17. The tile-field counter starts a few
 * ticks into the restored manager's life (entry leg), hence the offset.
 */
const COLLECTION_FORM12_BG_ENTRY_TICKS = 4;

function paintCollectionForm12Pane(ctx2d, frame, view, assets) {
  const { apply: applyScope, prev: prevScope } = collectionScopeSetter(ctx2d, frame, null);
  applyScope?.(12);
  const env = attachCollectionLocalTick(frame, collectionViewOf(frame), {});
  const idle = Math.max(0, env.totalTick - COLLECTION_FORM12_BG_ENTRY_TICKS);
  const ops = [
    collectionSpriteOp(21, 23, -159, -79, 'collection-form12-menu-bg'),
    collectionSpriteOp(17, 23, -159, -79, 'collection-form12-background', {
      cutIdx: collectionLoopCut(assets, 17, 23, idle, 20),
    }),
    collectionSpriteOp(17, 0, 0, 415, 'collection-form12-chrome', {
      clip: { x: 0, y: 415, w: 428, h: 225 },
    }),
    collectionSpriteOp(17, 3, 0, 0, 'collection-form12-chrome', {
      clip: { x: 0, y: 0, w: 428, h: 326 },
    }),
    collectionSpriteOp(17, 6, 697, 0, 'collection-form12-chrome', {
      clip: { x: 697, y: 0, w: 428, h: 326 },
    }),
    collectionSpriteOp(17, 9, 825, 424, 'collection-form12-chrome', {
      clip: { x: 825, y: 424, w: 428, h: 326 },
    }),
    collectionSpriteOp(17, 15, -80, 0, 'collection-form12-rail'),
  ].filter(Boolean);
  const painted = paintOps(ctx2d, ops, view, assets);
  if (prevScope !== null && prevScope !== undefined) applyScope?.(prevScope);
  return painted;
}

export function paintRoP5Collection(ctx2d, frame, plan, assets) {
  if (!ctx2d || !frame) return 0;
  const view = viewSize(plan);
  if (frame?.formId === 15) {
    const detailView = collectionViewOf(frame);
    if (detailView?.detailOverManager === true && hasNativeSurface(frame, assets)) {
      // Re-shown reader over the restored manager stack: Form 12 pane,
      // the underlying sub-form + Form 58 rail, then the Form 15 reader
      // on top (native `[12, 15, 55, 58]` full-stack draw).
      const underTab = detailView.detailUnderTab ?? 'intro';
      const underFormId = Number.isInteger(detailView.detailUnderFormId)
        ? detailView.detailUnderFormId : 55;
      const underView = {
        ...detailView, tab: underTab, formId: underFormId,
        detailFullscreen: false, detailOverManager: false, detailUnderlay: true, selected: -1,
      };
      let painted = paintCollectionForm12Pane(ctx2d, frame, view, assets);
      painted += paintNativeCollection(ctx2d, { ...frame, formId: underFormId, collectionView: underView }, plan, view, assets);
      painted += paintCollectionCommonInfo(ctx2d, frame, plan, view, assets);
      return painted;
    }
    return paintCollectionCommonInfo(ctx2d, frame, plan, view, assets);
  }
  if (hasNativeSurface(frame, assets)) {
    return paintNativeCollection(ctx2d, frame, plan, view, assets);
  }
  let painted = 0;
  if (assets) {
    painted += paintOpaqueBase(ctx2d, view);
    painted += paintOps(ctx2d, collectionOps(frame), view, assets);
  }
  const { tabs, items, bottom } = partitionButtons(frame);
  for (const tab of tabs) painted += paintTab(ctx2d, tab);
  const detail = resolveDetail(frame, items);
  const hasDetail = detail !== null;
  for (const item of items) {
    painted += paintItemRow(ctx2d, item, {
      hasDetail,
      selected: isSelectedItem(item, frame, detail),
    });
  }
  if (detail) painted += paintDetailPanel(ctx2d, detail, detailPanelRect(items, view), view, assets);
  for (const btn of bottom) painted += paintBottomControl(ctx2d, btn);
  return painted;
}
