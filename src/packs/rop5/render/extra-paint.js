/** RoP5 native Extra gallery (Form 48..52) canvas painter.
 *
 * Native APK parity (Unicorn traces `extra_main_48` .. `extra_sound_52`):
 * every form starts with `SPR 470:0:0` at (-159, -79) followed by a
 * full-screen `#00436f` rect at alpha 128/255 — never an opaque black base
 * or the SET_72 panorama. Form 48 draws the close X, top numerals,
 * medallions with SET_30 unread badges, baked titles, 507 counters, then
 * rail/header/bottom plate and the two-colour progress text. Forms 49/50
 * use the right SET_466:45/467:9 list panel (left callout only once an item
 * is selected); Forms 51/52 share the folder rail, SET_22:14 list panel
 * and folder titles/counts, with the Form 51 fullscreen CG and Form 52
 * jukebox. The left sidebar/rail/header draw last on sub-forms.
 *
 * @module render/rop5/extra-paint
 */
import { paintRoP5Scene } from './scene.js';
import {
  ROP5_FONT_SLOTS,
  paintRop5TextBlock,
} from './typography.js';

function spriteEntry(set, data, role, panel) {
  return Object.freeze(panel ? { set, data, role, panel } : { set, data, role });
}

function spriteSpec(set, data, x, y, role, panel) {
  return Object.freeze(panel ? { set, data, x, y, role, panel } : { set, data, x, y, role });
}

function hydration(panels, sprites, hideSets) {
  return Object.freeze({
    panels: Object.freeze([...panels]),
    sprites: Object.freeze(sprites),
    hideSets: Object.freeze([...hideSets]),
  });
}

/** Native Form 48 (`1_47.bin`) rest art: vignette, rail, header, cards, plates. */
export const ROP5_FORM48_HYDRATION = hydration(
  ['pnlBG', 'pnlTitle', 'EndingBtn', 'AchievementBtn', 'ArtworkBtn', 'SoundBtn'],
  [
    spriteEntry(470, 0, 'form-background'),
    spriteEntry(22, 0, 'form-rail'),
    spriteEntry(465, 0, 'form-header'),
    spriteEntry(22, 23, 'form-cancel', 'ExtraCancel'),
    spriteEntry(465, 43, 'form-banner'),
    spriteEntry(465, 3, 'form-card', 'EndingBtn'),
    spriteEntry(465, 7, 'form-card', 'AchievementBtn'),
    spriteEntry(465, 11, 'form-card', 'ArtworkBtn'),
    spriteEntry(465, 15, 'form-card', 'SoundBtn'),
    spriteEntry(465, 31, 'form-card', 'EndingBtn'),
    spriteEntry(465, 34, 'form-card', 'AchievementBtn'),
    spriteEntry(465, 37, 'form-card', 'ArtworkBtn'),
    spriteEntry(465, 40, 'form-card', 'SoundBtn'),
    spriteEntry(465, 19, 'form-card', 'EndingBtn'),
    spriteEntry(465, 22, 'form-card', 'AchievementBtn'),
    spriteEntry(465, 25, 'form-card', 'ArtworkBtn'),
    spriteEntry(465, 28, 'form-card', 'SoundBtn'),
  ],
  [30],
);

const SUBFORM_DEFS = Object.freeze([
  Object.freeze({
    category: 0,
    formId: 49,
    setNo: 466,
    panels: Object.freeze(['pnlBG', 'pnlTitle', 'ExtraCancel']),
    sprites: Object.freeze([
      spriteSpec(470, 0, -159, -79, 'form-background'),
      spriteSpec(466, 9, 61, 79, 'form-panel'),
      spriteSpec(466, 39, 114, 184, 'form-banner'),
      spriteSpec(466, 40, 182, 440, 'form-card'),
      spriteSpec(466, 45, 379, 25, 'form-panel'),
      spriteSpec(22, 6, 614, 98, 'form-arrow'),
      spriteSpec(22, 10, 614, 460, 'form-arrow'),
      spriteSpec(22, 23, 851, 0, 'form-cancel', 'ExtraCancel'),
      spriteSpec(466, 6, 0, -63, 'form-rail'),
      spriteSpec(22, 0, 0, -79, 'form-rail'),
      spriteSpec(466, 0, 0, 0, 'form-header'),
    ]),
  }),
  Object.freeze({
    category: 1,
    formId: 50,
    setNo: 467,
    panels: Object.freeze(['pnlBG', 'pnlTitle', 'ExtraCancel']),
    sprites: Object.freeze([
      spriteSpec(470, 0, -159, -79, 'form-background'),
      spriteSpec(467, 12, 61, 79, 'form-panel'),
      spriteSpec(467, 42, 114, 184, 'form-banner'),
      spriteSpec(467, 9, 379, 25, 'form-panel'),
      spriteSpec(22, 6, 614, 98, 'form-arrow'),
      spriteSpec(22, 10, 614, 460, 'form-arrow'),
      spriteSpec(22, 23, 851, 0, 'form-cancel', 'ExtraCancel'),
      spriteSpec(467, 6, 0, -63, 'form-rail'),
      spriteSpec(22, 0, 0, -79, 'form-rail'),
      spriteSpec(467, 0, 0, 0, 'form-header'),
    ]),
  }),
  Object.freeze({
    category: 2,
    formId: 51,
    setNo: 469,
    panels: Object.freeze(['pnlBG', 'pnlTitle', 'ExtraCancel']),
    sprites: Object.freeze([
      spriteSpec(470, 0, -159, -79, 'form-background'),
      spriteSpec(22, 28, 140, 0, 'form-rail'),
      spriteSpec(22, 14, 340, 90, 'form-panel'),
      spriteSpec(22, 6, 622, 98, 'form-arrow'),
      spriteSpec(22, 10, 622, 460, 'form-arrow'),
      spriteSpec(929, 0, 678, 0, 'form-stamp'),
      spriteSpec(22, 23, 851, 0, 'form-cancel', 'ExtraCancel'),
      spriteSpec(469, 3, 0, -63, 'form-rail'),
      spriteSpec(22, 0, 0, -79, 'form-rail'),
      spriteSpec(469, 0, 0, 0, 'form-header'),
    ]),
  }),
  Object.freeze({
    category: 3,
    formId: 52,
    setNo: 468,
    panels: Object.freeze(['pnlBG', 'pnlTitle', 'ExtraCancel']),
    sprites: Object.freeze([
      spriteSpec(470, 0, -159, -79, 'form-background'),
      spriteSpec(22, 28, 140, 0, 'form-rail'),
      spriteSpec(22, 14, 340, 90, 'form-panel'),
      spriteSpec(22, 6, 622, 98, 'form-arrow'),
      spriteSpec(22, 10, 622, 460, 'form-arrow'),
      spriteSpec(22, 23, 851, 0, 'form-cancel', 'ExtraCancel'),
      spriteSpec(468, 3, 0, -63, 'form-rail'),
      spriteSpec(22, 0, 0, -79, 'form-rail'),
      spriteSpec(468, 0, 0, 0, 'form-header'),
      spriteSpec(468, 6, 0, 540, 'extra-jukebox'),
    ]),
  }),
]);

function hydrationOfSubform(def) {
  return hydration(
    def.panels,
    def.sprites.map((entry) => spriteEntry(entry.set, entry.data, entry.role, entry.panel)),
    [30],
  );
}

export const ROP5_FORM49_HYDRATION = hydrationOfSubform(SUBFORM_DEFS[0]);
export const ROP5_FORM50_HYDRATION = hydrationOfSubform(SUBFORM_DEFS[1]);
export const ROP5_FORM51_HYDRATION = hydrationOfSubform(SUBFORM_DEFS[2]);
export const ROP5_FORM52_HYDRATION = hydrationOfSubform(SUBFORM_DEFS[3]);
export const ROP5_EXTRA_SUBFORM_HYDRATION = Object.freeze({
  49: ROP5_FORM49_HYDRATION,
  50: ROP5_FORM50_HYDRATION,
  51: ROP5_FORM51_HYDRATION,
  52: ROP5_FORM52_HYDRATION,
});

/** Sprite sets static preloading must warm for the Extra gallery pages. */
export const ROP5_EXTRA_REQUIRED_SETS = Object.freeze([
  22, 30, 72, 263, 465, 466, 467, 468, 469, 470, 929,
]);
export const ROP5_EXTRA_REQUIRED_IMAGES = Object.freeze([
  Object.freeze([507, 13]), Object.freeze([507, 14]), Object.freeze([23, 11]),
  Object.freeze([23, 15]), Object.freeze([23, 16]), Object.freeze([23, 17]), Object.freeze([23, 18]),
  Object.freeze([23, 20]), Object.freeze([23, 21]), Object.freeze([23, 23]),
  Object.freeze([23, 27]), Object.freeze([23, 28]), Object.freeze([23, 29]),
  Object.freeze([32, 1]),
]);

const ENDING_CATEGORY = 0;
const ACHIEVEMENT_CATEGORY = 1;
const ARTWORK_CATEGORY = 2;
const SOUNDTRACK_CATEGORY = 3;
const EXTRA_HEADER_SETS = Object.freeze({
  [ENDING_CATEGORY]: 466,
  [ACHIEVEMENT_CATEGORY]: 467,
  [ARTWORK_CATEGORY]: 469,
  [SOUNDTRACK_CATEGORY]: 468,
});
const CONDITION_LOCKED = '아직 입수하지 못한 항목입니다.';
const HUB_COUNTER_X = Object.freeze([252, 422, 596, 763]);
const HUB_BADGE_X = Object.freeze([306, 479, 656, 823]);
const HUB_TOP_X = Object.freeze([159, 332, 509, 676]);
const HUB_TITLE_X = Object.freeze([210, 353, 552, 698]);
const ROW_49_Y = Object.freeze([132, 204, 276, 348, 420]);
const ROW_51_Y = Object.freeze([132, 204, 276, 348, 420]);
const HUB_MEDALLION_X = Object.freeze([207, 380, 557, 724]);
const FOLDER_TITLES = Object.freeze({
  [ARTWORK_CATEGORY]: Object.freeze(['스토리', '보너스', '프로필']),
  [SOUNDTRACK_CATEGORY]: Object.freeze(['BGM', '보너스']),
});

function positiveSize(value, fallback) {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function viewSizeOf(frame, plan) {
  const viewW = positiveSize(plan?.viewW ?? plan?.width ?? plan?.surface?.width ?? frame?.viewW, 960);
  const viewH = positiveSize(plan?.viewH ?? plan?.height ?? plan?.surface?.height ?? frame?.viewH, 640);
  return { viewW, viewH };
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

/** Paint under an explicit canvas clip rect (native `cflUiPanel` clip). */
function withClipRect(ctx2d, clip, paint) {
  return withCanvasState(ctx2d, () => {
    if (typeof ctx2d?.beginPath === 'function' && typeof ctx2d?.rect === 'function'
      && typeof ctx2d?.clip === 'function') {
      ctx2d.beginPath();
      ctx2d.rect(clip.x, clip.y, clip.w, clip.h);
      ctx2d.clip();
    }
    return paint();
  });
}

function paintTextBlock(ctx2d, spec) {
  if (typeof ctx2d?.fillText !== 'function' || !spec?.text) return 0;
  try {
    return paintRop5TextBlock(ctx2d, spec) > 0 ? 1 : 0;
  } catch {
    /* expected: a minimal mock context paints no text instead of throwing */
    return 0;
  }
}

function extraSlot0(ctx2d, text, rect, opts = {}) {
  if (!text) return 0;
  return paintTextBlock(ctx2d, {
    text: String(text),
    font: opts.font ?? ROP5_FONT_SLOTS.slot0.big,
    x: rect.x, y: rect.y, w: rect.w, h: rect.h,
    align: opts.align ?? 'left',
    valign: opts.valign ?? 'top',
    fill: opts.fill ?? '#ffffff',
    outline: opts.outline ?? '#000000',
    strokeWidth: 2,
    wrap: opts.wrap !== false,
    clip: opts.clip !== false,
    alpha: 1,
    ...(Number.isFinite(opts.maxLines) && opts.maxLines > 0 ? { maxLines: Math.floor(opts.maxLines) } : {}),
  });
}

function extraSlot1(ctx2d, text, rect, opts = {}) {
  if (!text) return 0;
  return paintTextBlock(ctx2d, {
    text: String(text),
    font: ROP5_FONT_SLOTS.slot1,
    x: rect.x, y: rect.y, w: rect.w, h: rect.h,
    align: opts.align ?? 'left',
    valign: opts.valign ?? 'top',
    fill: opts.fill ?? '#ffffff',
    outline: opts.outline ?? '#000000',
    strokeWidth: 2,
    wrap: opts.wrap === true,
    clip: opts.clip !== false,
    alpha: 1,
    ...(Number.isFinite(opts.maxLines) && opts.maxLines > 0 ? { maxLines: Math.floor(opts.maxLines) } : {}),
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

/** Paint sprite ops under a canvas clip (scene ops drop per-op clips). */
function paintClippedOps(ctx2d, ops, view, assets, clip) {
  return withClipRect(ctx2d, clip, () => paintOps(ctx2d, ops, view, assets));
}

function paintNavyWash(ctx2d, view) {
  if (typeof ctx2d?.fillRect !== 'function') return 0;
  return withCanvasState(ctx2d, () => {
    ctx2d.globalAlpha = 128 / 255;
    ctx2d.fillStyle = '#00436f';
    ctx2d.fillRect(0, 0, view.viewW, view.viewH);
    return 1;
  });
}

function spriteOp(...args) {
  const [setNo, dataIdx, x, y, role, cutIdx = 0, clip = null] = args;
  const op = {
    kind: 'sprite', stage: 'uiForm', role, x: Math.round(x), y: Math.round(y),
    sprite: { setNo, dataIdx, cutIdx: Number.isInteger(cutIdx) && cutIdx >= 0 ? cutIdx : 0 },
  };
  if (clip) op.clip = clip;
  return op;
}

function pushSprite(ops, ...args) {
  const op = spriteOp(...args);
  ops.push(op);
  return op;
}

function isValidImage(setNo, imgNo) {
  return Number.isInteger(setNo) && setNo >= 0 && setNo < 2000
    && Number.isInteger(imgNo) && imgNo >= 0;
}

function requestSetSafe(assets, setNo) {
  if (!Number.isInteger(setNo) || setNo < 0 || typeof assets?.requestSet !== 'function') return;
  try {
    assets.requestSet(setNo);
  } catch {
    /* expected: an unavailable mount skips prefetch silently */
  }
}

function requestImageSafe(assets, setNo, imgNo) {
  if (!isValidImage(setNo, imgNo) || typeof assets?.requestImage !== 'function') return;
  try {
    assets.requestImage(setNo, imgNo);
  } catch {
    /* expected: an unavailable mount skips image prefetch silently */
  }
}

function extraImageAt(assets, setNo, imgNo) {
  if (!isValidImage(setNo, imgNo)) return null;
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

function drawEntry(...args) {
  const [ctx2d, entry, dx, dy, dw, dh, src = null] = args;
  if (!entry?.drawable || typeof ctx2d?.drawImage !== 'function') return 0;
  try {
    if (src) {
      ctx2d.drawImage(entry.drawable, src.x, src.y, src.w, src.h, dx, dy, dw, dh);
    } else {
      ctx2d.drawImage(entry.drawable, dx, dy, dw, dh);
    }
    return 1;
  } catch {
    /* expected: an unpaintable drawable is a silent skip */
    return 0;
  }
}

function drawImage(...args) {
  const [ctx2d, assets, setNo, imgNo, x, y, w, h] = args;
  return drawEntry(ctx2d, extraImageAt(assets, setNo, imgNo), x, y, w, h);
}

function paddedDigits(value, count) {
  const str = String(Math.max(0, Math.trunc(Number(value) || 0)));
  return str.length >= count ? str : str.padStart(count, '0');
}

function drawDigits(...args) {
  const [ctx2d, assets, setNo, imgNo, value, x, y, h, count = 2] = args;
  const entry = extraImageAt(assets, setNo, imgNo);
  if (!entry || !(entry.w > 0) || !(entry.h > 0)) return 0;
  const glyphW = Math.max(1, Math.round(entry.w / 10));
  const glyphH = Number.isFinite(h) && h > 0 ? h : entry.h;
  const digits = paddedDigits(value, count);
  let painted = 0;
  for (let i = 0; i < digits.length; i += 1) {
    const digit = digits.charCodeAt(i) - 48;
    if (digit < 0 || digit > 9) continue;
    painted += drawEntry(ctx2d, entry, x + i * glyphW, y, glyphW, glyphH, {
      x: digit * glyphW, y: 0, w: glyphW, h: entry.h,
    });
  }
  return painted;
}

function drawSlash(ctx2d, assets, setNo, x, y) {
  return drawImage(ctx2d, assets, setNo === 22 ? 22 : 507, setNo === 22 ? 32 : 14,
    x, y, setNo === 22 ? 17 : 11, setNo === 22 ? 22 : 21);
}

function paintListCounter(ctx2d, assets, unlocked, total) {
  let painted = drawDigits(ctx2d, assets, 23, 17, unlocked, 880, 609, 22, 1);
  painted += paintOps(ctx2d, [spriteOp(22, 32, 907, 609, 'extra-slash')],
    { viewW: 960, viewH: 640 }, assets);
  painted += drawDigits(ctx2d, assets, 23, 17, total, 927, 609, 22, 1);
  return painted;
}

function pipCount(total) {
  return Math.max(1, Math.trunc(Number(total) || 0) - 4);
}

function paintPipRun(ctx2d, assets, x, y, total, active) {
  let painted = 0;
  for (let i = 0; i < total; i += 1) {
    painted += drawImage(ctx2d, assets, 23, i === active ? 20 : 21, x, y + i * 21, 24, 22);
  }
  return painted;
}

function paintPips(ctx2d, assets, x, y, count, activeIdx) {
  const total = Math.max(1, Math.trunc(Number(count) || 1));
  const active = Math.max(0, Math.min(total - 1, Math.trunc(Number(activeIdx) || 0)));
  // Native clips the 23:20/23:21 pips to the scroll panel rect
  // ([459, 147, 24, 310] on Forms 49/50, [390, 147, 24, 310] on 51/52);
  // pips past the panel bottom never paint.
  return withCanvasState(ctx2d, () => {
    if (typeof ctx2d?.beginPath === 'function' && typeof ctx2d?.rect === 'function'
      && typeof ctx2d?.clip === 'function') {
      ctx2d.beginPath();
      ctx2d.rect(x, y, 24, 310);
      ctx2d.clip();
    }
    return paintPipRun(ctx2d, assets, x, y, total, active);
  });
}

function viewOf(frame) {
  return frame?.extraView ?? frame?.vmView ?? frame?.view ?? null;
}

function categoriesOf(view) {
  return Array.isArray(view?.categories) ? view.categories : [];
}

function categoryModel(view, category) {
  return categoriesOf(view)[category] ?? null;
}

function categoryFromValue(value) {
  if (Number.isInteger(value)) {
    if (value >= 49 && value <= 52) return value - 49;
    if (value >= 0 && value <= 3) return value;
    return null;
  }
  if (typeof value !== 'string') return null;
  const key = value.trim().toLowerCase();
  const keys = { ending: 0, achievement: 1, artwork: 2, soundtrack: 3, sound: 3 };
  if (Object.prototype.hasOwnProperty.call(keys, key)) return keys[key];
  return /^\d+$/.test(key) ? categoryFromValue(Number(key)) : null;
}

function modeFromSubScreen(sub) {
  if (sub === null || sub === undefined) return null;
  const category = categoryFromValue(sub);
  if (category !== null) return { hub: false, category };
  if (sub === 'hub' || sub === 48) return { hub: true, category: null };
  return null;
}

function isHubView(frame, view) {
  if (view?.hub === false) return false;
  if (Number.isInteger(view?.formId) && view.formId >= 49 && view.formId <= 52) return false;
  if (categoryFromValue(view?.menu) !== null) return false;
  if (categoryFromValue(frame?.extraCategory) !== null) return false;
  if (view?.hub === true || view?.menu === 'hub' || view?.formId === 48) return true;
  if (view && categoryFromValue(view?.activeCategory) !== null) return false;
  return frame?.formId === 48;
}

function firstCategoryOf(frame, view) {
  const values = [view?.activeCategory, frame?.extraCategory, frame?.activeCategory,
    view?.formId, frame?.formId, view?.menu];
  for (const value of values) {
    const category = categoryFromValue(value);
    if (category !== null) return category;
  }
  return ENDING_CATEGORY;
}

function resolveExtraMode(frame, view) {
  const sub = frame?.subScreen ?? frame?.extraSubScreen ?? frame?.subFormId ?? view?.subScreen;
  return modeFromSubScreen(sub)
    ?? (isHubView(frame, view) ? { hub: true, category: null } : null)
    ?? { hub: false, category: firstCategoryOf(frame, view) };
}

function hubCategoryButton(buttons, category) {
  return buttons.find((button) => button?.category === category
    || (button?.kind === 'medallion' && button?.id === category)) ?? null;
}

function categoryCounts(view, category, buttons = []) {
  const model = categoryModel(view, category);
  const button = hubCategoryButton(buttons, category);
  const unlocked = Number(model?.unlocked ?? button?.unlockedCount ?? 0);
  const total = Number(model?.total ?? button?.totalCount ?? 0);
  return {
    unlocked: Number.isFinite(unlocked) ? unlocked : 0,
    total: Number.isFinite(total) ? total : 0,
  };
}

function hubTotal(view, buttons) {
  let unlocked = 0;
  let total = 0;
  for (let category = 0; category < 4; category += 1) {
    const counts = categoryCounts(view, category, buttons);
    unlocked += counts.unlocked;
    total += counts.total;
  }
  return { unlocked, total };
}

function paintHubCounters(ctx2d, view, buttons, assets) {
  let painted = 0;
  for (let category = 0; category < 4; category += 1) {
    const counts = categoryCounts(view, category, buttons);
    const unlockedLen = Math.max(2, String(counts.unlocked).length);
    const totalLen = Math.max(2, String(counts.total).length);
    const x = HUB_COUNTER_X[category];
    const slashX = x + unlockedLen * 11;
    painted += drawDigits(ctx2d, assets, 507, 13, counts.unlocked, x, 411, 21, 2);
    painted += drawSlash(ctx2d, assets, 507, slashX, 411);
    painted += drawDigits(ctx2d, assets, 507, 13, counts.total, slashX + 11, 411, 21, totalLen);
  }
  return painted;
}

function paintHubProgress(ctx2d, view, buttons) {
  const { unlocked, total } = hubTotal(view, buttons);
  const percent = total > 0 ? Math.floor((unlocked * 100) / total) : 0;
  // Native box y=603 is the vertical centre (align 16, VCENTRE): valign
  // 'middle' on h:24 centres at rect.y + 12, so pass 591 to land the
  // rendered centre on 603. The native clip is the panel rect below.
  const rect = { x: 524, y: 591, w: 341, h: 24 };
  const paintProgress = () => {
    let painted = extraSlot1(ctx2d, '엑스트라 달성도', rect, {
      fill: '#0c84c8', align: 'left', valign: 'middle', clip: false,
    });
    painted += extraSlot1(ctx2d, `${percent}% (${unlocked}/${total})`, rect, {
      fill: '#84e4f5', align: 'left', valign: 'middle', clip: false,
    });
    return painted;
  };
  return withClipRect(ctx2d, { x: 354, y: 587, w: 341, h: 32 }, paintProgress);
}

function hubUnreadCount(view, buttons, category) {
  const model = categoryModel(view, category);
  const button = hubCategoryButton(buttons, category);
  const direct = Number(model?.unread);
  if (Number.isFinite(direct) && direct > 0) return Math.trunc(direct);
  const items = Array.isArray(model?.items) ? model.items : [];
  const derived = items.filter((item) => isUnlocked(item) && isUnread(item)).length;
  if (derived > 0) return derived;
  const fromButton = Number(button?.unreadCount);
  if (Number.isFinite(fromButton) && fromButton > 0) return Math.trunc(fromButton);
  if (button?.unread === true) return 1;
  return Number.isFinite(direct) ? Math.max(0, Math.trunc(direct)) : 0;
}

function paintHubBadge(ctx2d, view, buttons, assets, category) {
  const count = hubUnreadCount(view, buttons, category);
  if (count <= 0) return 0;
  const dataIdx = count >= 100 ? 2 : (count >= 10 ? 0 : 1);
  let painted = paintOps(ctx2d, [
    spriteOp(30, dataIdx, HUB_BADGE_X[category], 225, 'extra-unread'),
  ], { viewW: 960, viewH: 640 }, assets);
  painted += drawDigits(ctx2d, assets, 32, 1, count, HUB_BADGE_X[category] + 22, 243, 16, 1);
  return painted;
}

function paintHub(ctx2d, frame, view, assets) {
  const viewModel = viewOf(frame);
  const buttons = Array.isArray(frame?.buttons) ? frame.buttons : [];
  let painted = paintOps(ctx2d, [spriteOp(470, 0, -159, -79, 'form-background')], view, assets);
  painted += assets ? paintNavyWash(ctx2d, view) : 0;
  painted += paintOps(ctx2d, [spriteOp(22, 23, 851, 0, 'form-cancel')], view, assets);
  const topOps = [];
  for (let i = 0; i < 4; i += 1) pushSprite(topOps, 465, 31 + i * 3, HUB_TOP_X[i], 189, 'form-card-number');
  painted += paintOps(ctx2d, topOps, view, assets);
  for (let i = 0; i < 4; i += 1) {
    painted += paintOps(ctx2d, [spriteOp(465, 3 + i * 4, HUB_MEDALLION_X[i], 225, 'form-card')], view, assets);
    painted += paintHubBadge(ctx2d, viewModel, buttons, assets, i);
  }
  const titleOps = [];
  for (let i = 0; i < 4; i += 1) pushSprite(titleOps, 465, 19 + i * 3, HUB_TITLE_X[i], 376, 'form-card-title');
  painted += paintOps(ctx2d, titleOps, view, assets);
  painted += paintHubCounters(ctx2d, viewModel, buttons, assets);
  painted += paintClippedOps(ctx2d, [
    spriteOp(22, 0, 0, -79, 'form-rail'),
  ], view, assets, { x: 0, y: 0, w: 126, h: 640 });
  painted += paintOps(ctx2d, [
    spriteOp(465, 0, 0, 0, 'form-header'),
    spriteOp(465, 43, 326, 565, 'form-banner'),
  ], view, assets);
  painted += paintHubProgress(ctx2d, viewModel, buttons);
  return painted;
}

function listItems(view, category) {
  return Array.isArray(categoryModel(view, category)?.items) ? categoryModel(view, category).items : [];
}

function selectedIndex(view) {
  return Number.isInteger(view?.selected) && view.selected >= 0 ? view.selected : -1;
}

function itemTitle(item) {
  if (typeof item?.title === 'string' && item.title) return item.title;
  if (typeof item?.name === 'string' && item.name) return item.name;
  return '';
}

function itemDescription(item) {
  if (typeof item?.description === 'string') return item.description;
  if (typeof item?.desc === 'string') return item.desc;
  if (typeof item?.condition === 'string') return item.condition;
  return '';
}

function isUnlocked(item) {
  return Boolean(item) && item.unlocked !== false && item.locked !== true;
}

function isUnread(item) {
  if (!item) return false;
  if (item.unread === true || item.isNew === true || item.new === true) return true;
  if (item.read === false) return true;
  if (item.read === true || item.unread === false || item.isNew === false || item.new === false) return false;
  // No read-state evidence at all: freshly unlocked extras are unread
  // (native `SetSwitchExtra(..., 1)` seeding; the live router state
  // carries no per-item read flags on a fresh profile).
  return item.unread === undefined && item.isNew === undefined
    && item.new === undefined && item.read === undefined;
}

function extraTick(frame, view) {
  const values = [
    frame?.tick, frame?.animTick, frame?.frameTick, frame?.frameCounter, frame?.animFrame,
    view?.tick, view?.frame, frame?.extraView?.tick,
  ];
  for (const value of values) {
    if (Number.isFinite(value) && value >= 0) return Math.trunc(value);
  }
  for (const op of Array.isArray(frame?.spriteOps) ? frame.spriteOps : []) {
    const sprite = op?.sprite;
    if (sprite?.setNo === 468 && sprite.dataIdx === 7
      && Number.isInteger(sprite.cutIdx) && sprite.cutIdx >= 0) return sprite.cutIdx;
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
 * Genuine appear-leg duration (`sum(duration + 1)`) of a mounted sprite
 * data, or 0 when the set is missing/single-cut (settled rest paints
 * never enter an appear leg on fabricated cut tables).
 */
function extraAppearDurationOf(assets, setNo, dataIdx) {
  try {
    const parsed = typeof assets?.spriteSet === 'function' ? assets.spriteSet(setNo) : null;
    const cuts = parsed?.spriteDatas?.[dataIdx]?.cuts ?? parsed?.datas?.[dataIdx]?.cuts;
    if (!Array.isArray(cuts) || cuts.length <= 1) return 0;
    let total = 0;
    for (const cut of cuts) {
      const duration = typeof cut === 'number' ? cut : cut?.duration;
      total += (Number.isFinite(duration) ? Math.max(0, Math.trunc(duration)) : 0) + 1;
    }
    return total;
  } catch {
    /* expected: an unmounted set has no appear leg to measure */
    return 0;
  }
}

/** Genuine playing detection (mirrors `paintJukebox`). */
function extraPlaying(frame, model) {
  if (!model) return false;
  const activeIndex = [model?.playingIndex, model?.bgmIndex]
    .some((value) => Number.isInteger(value) && value >= 0);
  return model?.playing !== false && (model?.playing === true
    || model?.bgmStarted === true || frame?.extraBgmStarted === true
    || frame?.playing === true || activeIndex);
}

/**
 * Deterministic Extra clocks from the router view/frame: `subformTick`
 * (ticks since the current page opened, reset by the router on every
 * page open) drives the appear legs and arrow loops, `playTick`
 * (ticks since the track was selected) drives the jukebox loop. Static
 * or standalone paints where no sub-form transition occurred default
 * `subformTick` to `extraTick(frame, viewModel)` and playback to 0, so
 * settled rest frames stay untouched. No canvas-keyed clock is kept.
 */
function extraPainterEnv(frame, viewModel, mode) {
  const tick = extraTick(frame, viewModel);
  const category = mode.category ?? ENDING_CATEGORY;
  const playing = !mode.hub && category === SOUNDTRACK_CATEGORY
    ? extraPlaying(frame, viewModel)
    : false;
  const subformTick = firstTickOf(
    viewModel?.subformTick, viewModel?.pageTick, frame?.subformTick, frame?.pageTick,
  );
  const playTick = firstTickOf(
    viewModel?.playTick, viewModel?.bgmTick, frame?.playTick, frame?.bgmTick,
  );
  return {
    tick,
    localTick: subformTick ?? tick,
    playing,
    playElapsed: playing && playTick !== null ? playTick : 0,
  };
}

/** Cut durations of `(setNo, dataIdx)` from the mount, or zero-filled. */
function extraCutDurations(assets, setNo, dataIdx, fallbackCount) {
  try {
    const parsed = typeof assets?.spriteSet === 'function' ? assets.spriteSet(setNo) : null;
    const cuts = parsed?.spriteDatas?.[dataIdx]?.cuts ?? parsed?.datas?.[dataIdx]?.cuts;
    if (Array.isArray(cuts) && cuts.length > 0) {
      return cuts.map((cut) => (typeof cut === 'number' ? cut : (Number.isFinite(cut?.duration) ? cut.duration : 0)));
    }
  } catch {
    /* expected: an unmounted set falls back to shipped zero durations */
  }
  return Array(Math.max(1, fallbackCount)).fill(0);
}

/** Looping-sprite cut at `tick` (`sum(duration + 1)` spans, wrapping). */
function extraTickCut(assets, setNo, dataIdx, tick, fallbackCount) {
  const t = Math.max(0, Math.trunc(Number(tick) || 0));
  if (t <= 0) return 0;
  const durations = extraCutDurations(assets, setNo, dataIdx, fallbackCount);
  let total = 0;
  for (const duration of durations) total += Math.max(0, Math.trunc(duration)) + 1;
  if (total <= 0) return 0;
  let pos = t % total;
  for (let i = 0; i < durations.length; i += 1) {
    const span = Math.max(0, Math.trunc(durations[i])) + 1;
    if (pos < span) return i;
    pos -= span;
  }
  return 0;
}

function replayPressed(frame) {
  const name = frame?.pressedPanel ?? frame?.heldPanel ?? frame?.pressed ?? '';
  if (typeof name === 'string' && /replay/i.test(name)) return true;
  return (frame?.buttons ?? []).some((button) => /replay/i.test(String(button?.panel ?? ''))
    && (button?.pressed === true || button?.held === true));
}

function visibleRowOf(view, selected) {
  for (const value of [view?.visibleRow, view?.visibleIndex, view?.rowIndex]) {
    if (Number.isInteger(value) && value >= 0 && value <= 4) return value;
  }
  const page = Number.isInteger(view?.page) && view.page >= 0 ? view.page : 0;
  const start = page * 5;
  return Math.max(0, Math.min(4, selected >= start ? selected - start : 0));
}

function selectedItem(view, category) {
  const items = listItems(view, category);
  const index = selectedIndex(view);
  if (index >= 0) return items[index] ?? null;
  return items.find((item) => item?.selected === true) ?? null;
}

function listCounts(view, category, items) {
  const model = categoryModel(view, category);
  const unlocked = Number(model?.unlocked);
  const total = Number(model?.total);
  return {
    unlocked: Number.isFinite(unlocked) ? Math.trunc(unlocked) : items.filter(isUnlocked).length,
    total: Number.isFinite(total) && total > 0 ? Math.trunc(total) : items.length,
  };
}

/**
 * List arrows (22:6 up at y=98, 22:10 down at y=460), each clipped to
 * its native 58x54 control rect at the canvas seam (the scene planner
 * drops per-op clips).
 */
function paintArrows(ctx2d, spec, view, assets) {
  const { page, start, total, upX, downX, cuts } = spec;
  let painted = 0;
  if (page > 0) {
    painted += paintClippedOps(ctx2d, [
      spriteOp(22, 6, upX, 98, 'extra-up', cuts.up ?? 0),
    ], view, assets, { x: upX, y: 98, w: 58, h: 54 });
  }
  if (start + 5 < total) {
    painted += paintClippedOps(ctx2d, [
      spriteOp(22, 10, downX, 460, 'extra-down', cuts.down ?? 0),
    ], view, assets, { x: downX, y: 460, w: 58, h: 54 });
  }
  return painted;
}

/**
 * Idle ticks of an arrow loop at `localTick`: the arrow's own appear
 * leg (`22:7` / `22:11`, genuine mounted `sum(duration + 1)`) plays
 * first, then the rest loop (`22:6` / `22:10`) idles the remainder.
 * Playback never touches the arrow loops (native FileSelected only
 * starts the jukebox), so playback never offsets the arrows.
 */
function arrowIdleTick(assets, appearDataIdx, localTick) {
  return Math.max(0, localTick - extraAppearDurationOf(assets, 22, appearDataIdx));
}

function arrowCutsOf(env, assets) {
  if (!env) return {};
  const local = env.localTick ?? 0;
  if (!(local > 0)) return { up: 0, down: 0 };
  return {
    up: extraTickCut(assets, 22, 6, arrowIdleTick(assets, 7, local), 7),
    down: extraTickCut(assets, 22, 10, arrowIdleTick(assets, 11, local), 6),
  };
}

function paintEndingDetail(ctx2d, view, category, assets) {
  const marked = listItems(view, category).findIndex((entry) => entry?.selected === true);
  const selected = selectedIndex(view) >= 0 ? selectedIndex(view) : marked;
  if (selected < 0) return 0;
  const row = visibleRowOf(view, selected);
  const item = selectedItem(view, category);
  const dataIdx = category === ENDING_CATEGORY ? 9 + row * 3 : 12 + row * 3;
  const setNo = category === ENDING_CATEGORY ? 466 : 467;
  let painted = paintOps(ctx2d, [
    spriteOp(setNo, dataIdx, 61, 79, 'extra-detail-callout'),
  ], { viewW: 960, viewH: 640 }, assets);
  const unlocked = isUnlocked(item);
  painted += extraSlot0(ctx2d, unlocked ? itemTitle(item) : '???', { x: 167, y: 114, w: 234, h: 54 }, {
    font: ROP5_FONT_SLOTS.slot0.big,
    fill: unlocked ? '#01c2ee' : '#8a93a1',
    align: 'left',
    valign: 'top',
    maxLines: 2,
  });
  painted += extraSlot0(ctx2d, unlocked ? itemDescription(item) : CONDITION_LOCKED,
    { x: 167, y: 183, w: 234, h: 200 }, {
      font: ROP5_FONT_SLOTS.slot0.small,
      fill: unlocked ? '#e6ecf5' : '#8a93a1',
      align: 'left',
      valign: 'top',
      maxLines: 6,
    });
  if (category === ENDING_CATEGORY) {
    const pressed = replayPressed(view.__frame);
    let replay = 44;
    if (unlocked) replay = pressed ? 41 : 40;
    painted += paintOps(ctx2d, [
      spriteOp(466, replay, 184, 373, 'extra-replay', 0, { x: 184, y: 373, w: 206, h: 63 }),
    ], { viewW: 960, viewH: 640 }, assets);
  }
  return painted;
}

function paintEndingListRow(ctx2d, category, item, abs, y, assets) {
  const unlocked = isUnlocked(item);
  const iconSet = category === ENDING_CATEGORY ? 508 : 509;
  const iconImg = unlocked ? (category === ENDING_CATEGORY ? 34 : 33) : (category === ENDING_CATEGORY ? 31 : 30);
  let painted = drawDigits(ctx2d, assets, 23, unlocked ? 17 : 18, abs + 1, 485, y + 24, 22, 2);
  painted += drawImage(ctx2d, assets, iconSet, iconImg, 525, y + 10, 55, 50);
  painted += extraSlot0(ctx2d, unlocked ? itemTitle(item) : '??????', {
    x: 580, y, w: 380, h: 70,
  }, {
    font: ROP5_FONT_SLOTS.slot0.small,
    fill: unlocked ? '#01c2ee' : '#7d7d7d',
    outline: '#0b2236',
    align: 'left',
    valign: 'middle',
    maxLines: 1,
  });
  return painted;
}

function paintEndingList(ctx2d, view, category, assets, env = null) {
  const items = listItems(view, category);
  const page = Number.isInteger(view?.page) && view.page >= 0 ? view.page : 0;
  const start = page * 5;
  const panelSet = category === ENDING_CATEGORY ? 466 : 467;
  const panelData = category === ENDING_CATEGORY ? 45 : 9;
  const counts = listCounts(view, category, items);
  const total = counts.total > 0 ? counts.total : items.length;
  let painted = paintOps(ctx2d, [
    spriteOp(panelSet, panelData, 379, 25, 'extra-list-frame'),
  ], { viewW: 960, viewH: 640 }, assets);
  painted += paintArrows(ctx2d, {
    page, start, total, upX: 614, downX: 614, cuts: arrowCutsOf(env, assets),
  }, { viewW: 960, viewH: 640 }, assets);
  for (let i = 0; i < 5; i += 1) {
    const item = items[start + i] ?? null;
    if (!item) continue;
    painted += paintEndingListRow(ctx2d, category, item, start + i, ROW_49_Y[i], assets);
  }
  const pips = pipCount(total);
  painted += paintPips(ctx2d, assets, 459, 147, pips, Math.min(start, pips - 1));
  painted += paintListCounter(ctx2d, assets, counts.unlocked, counts.total);
  return painted;
}

function folderUnread(folder) {
  return folder?.unread === true || folder?.isNew === true
    || (Number.isFinite(folder?.unreadCount) && folder.unreadCount > 0);
}

function folderCountFor(category) {
  return category === ARTWORK_CATEGORY ? 3 : 2;
}

function explicitFolders(view, category) {
  const model = categoryModel(view, category);
  const candidates = [
    view?.explicitFolders, view?.folders, view?.categoryFolders, view?.foldersByCategory,
    model?.explicitFolders, model?.folders,
  ];
  for (const direct of candidates) {
    if (Array.isArray(direct)) return direct;
    if (direct && typeof direct === 'object' && Array.isArray(direct[category])) return direct[category];
    if (direct && typeof direct === 'object' && Array.isArray(direct[String(category)])) {
      return direct[String(category)];
    }
  }
  return null;
}

const FOLDER_TITLE_ALIASES = Object.freeze({
  story: '스토리', bonus: '보너스', profile: '프로필', bgm: 'BGM',
});

// Native sheet folder sizes (SET_13 splits 27/4/82, SET_11 splits 24/15
// in sheet order). Locked items carry no description, so a partially
// tagged native-size catalogue slices contiguously in sheet order.
const NATIVE_FOLDER_SIZES = Object.freeze({
  [ARTWORK_CATEGORY]: Object.freeze([27, 4, 82]),
  [SOUNDTRACK_CATEGORY]: Object.freeze([24, 15]),
});

// `buildRoP5ExtraState` stores the folder label in `item.description`
// for the artwork/sound sheets, so it is a folder-title source too.
function folderTitleCandidates(item) {
  return [
    item?.categoryName, item?.folder, item?.folderTitle, item?.folderName, item?.folderId,
    item?.description, item?.category, item?.artwork?.categoryName, item?.artwork?.folder,
  ];
}

function folderNameFromValue(value) {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (!value || typeof value !== 'object') return null;
  for (const nested of [value.title, value.name, value.label]) {
    if (typeof nested === 'string' && nested.trim()) return nested.trim();
  }
  return null;
}

function folderIndexFromName(name, titles) {
  const index = titles.indexOf(name);
  if (index >= 0) return index;
  const mapped = FOLDER_TITLE_ALIASES[name.toLowerCase()];
  return mapped ? titles.indexOf(mapped) : -1;
}

function folderIndexOfItem(item, category) {
  const titles = FOLDER_TITLES[category] ?? [];
  for (const value of folderTitleCandidates(item)) {
    const name = folderNameFromValue(value);
    if (name === null) continue;
    const index = folderIndexFromName(name, titles);
    if (index >= 0) return index;
  }
  const values = [item?.folder, item?.folderIndex, item?.folderIdx, item?.folderId];
  for (const value of values) {
    if (Number.isInteger(value) && value >= 0 && value < titles.length) return value;
  }
  return -1;
}

function nativeFolderSliceGroups(items, category) {
  const sizes = NATIVE_FOLDER_SIZES[category];
  if (!sizes) return null;
  if (sizes.reduce((total, size) => total + size, 0) !== items.length) return null;
  const groups = [];
  let cursor = 0;
  for (const size of sizes) {
    groups.push(items.slice(cursor, cursor + size));
    cursor += size;
  }
  return groups;
}

function folderGroupsOf(items, category) {
  const groups = Array.from({ length: folderCountFor(category) }, () => []);
  let tagged = 0;
  for (const item of items) {
    const index = folderIndexOfItem(item, category);
    if (index >= 0) {
      groups[index].push(item);
      tagged += 1;
    }
  }
  const partiallyTagged = tagged > 0 && tagged < items.length;
  const nativeGroups = partiallyTagged ? nativeFolderSliceGroups(items, category) : null;
  return nativeGroups ? { groups: nativeGroups, tagged } : { groups, tagged };
}

function finiteCount(...values) {
  for (const value of values) {
    if (value === null || value === undefined || value === '') continue;
    const count = Number(value);
    if (Number.isFinite(count)) return Math.trunc(count);
  }
  return null;
}

function folderIndex(view) {
  const values = [view?.folderIndex, view?.folder, view?.selectedFolder];
  for (const value of values) {
    if (Number.isInteger(value) && value >= 0 && value < 3) return value;
  }
  return 0;
}

function folderIconIdx(index, selected) {
  return index * 2 + (selected ? 1 : 0);
}

function folderTitleFor(category, index, folder) {
  const values = [folder?.title, folder?.name, folder?.label];
  for (const value of values) {
    if (typeof value === 'string' && value) return value;
  }
  return FOLDER_TITLES[category]?.[index] ?? '';
}

function explicitSlice(explicit, category, items) {
  if (!explicit) return null;
  const sizes = Array.from({ length: folderCountFor(category) }, (_, i) => finiteCount(
    explicit[i]?.total, explicit[i]?.totalCount, explicit[i]?.count,
  ));
  const sum = sizes.reduce((total, v) => total + (v ?? 0), 0);
  if (!(sum > 0) || items.length < sum || sizes.some((v) => v === null)) return null;
  const starts = [];
  let cursor = 0;
  for (const size of sizes) {
    starts.push(cursor);
    cursor += size;
  }
  return { sizes, starts };
}

function derivedFolderCounts(source, items, index, allUnlocked) {
  if (source) {
    return { unlocked: source.filter(isUnlocked).length, total: source.length };
  }
  return {
    unlocked: index === 0 ? allUnlocked : 0,
    total: index === 0 ? items.length : 0,
  };
}

function folderIsUnread(exp, source, index, allUnread) {
  if (folderUnread(exp)) return true;
  if (source) return source.some((item) => isUnlocked(item) && isUnread(item));
  return index === 0 ? allUnread : false;
}

function fallbackFolderItems(explicit, items, index) {
  if (explicit) return items;
  return index === 0 ? items : [];
}

function buildResolvedFolder({
  index, category, exp, group, sliced, items, explicit, allUnlocked, allUnread,
}) {
  const folder = exp ?? {};
  const expItems = Array.isArray(folder.items) ? folder.items : null;
  const source = group ?? expItems ?? sliced;
  const derived = derivedFolderCounts(group ?? sliced, items, index, allUnlocked);
  const unlocked = finiteCount(folder.unlocked, folder.unlockedCount, folder.open, folder.openCount);
  const total = finiteCount(folder.total, folder.totalCount, folder.count);
  return {
    title: folderTitleFor(category, index, folder),
    unlocked: unlocked ?? derived.unlocked,
    total: total ?? derived.total,
    unread: folderIsUnread(folder, source, index, allUnread),
    items: source ?? fallbackFolderItems(explicit, items, index),
  };
}

function resolveFolders(view, category, items) {
  const explicit = explicitFolders(view, category);
  const { groups, tagged } = folderGroupsOf(items, category);
  const allUnlocked = items.filter(isUnlocked).length;
  const allUnread = items.some((item) => isUnlocked(item) && isUnread(item));
  const slice = explicitSlice(explicit, category, items);
  const folders = [];
  for (let i = 0; i < folderCountFor(category); i += 1) {
    const exp = explicit?.[i] ?? null;
    const group = tagged > 0 ? groups[i] : null;
    const sliced = slice ? items.slice(slice.starts[i], slice.starts[i] + slice.sizes[i]) : null;
    folders.push(buildResolvedFolder({
      index: i, category, exp, group, sliced, items, explicit, allUnlocked, allUnread,
    }));
  }
  return { folders, explicit, tagged };
}

function paintHandler2Folders(ctx2d, view, category, assets) {
  const isArtwork = category === ARTWORK_CATEGORY;
  const items = listItems(view, category);
  const { folders } = resolveFolders(view, category, items);
  const active = folderIndex(view);
  let painted = paintOps(ctx2d, [
    spriteOp(22, 28, 140, 0, 'extra-folder-rail'),
  ], { viewW: 960, viewH: 640 }, assets);
  for (let i = 0; i < folders.length; i += 1) {
    const folder = folders[i];
    const selected = i === active;
    const iconY = 124 + 119 * i;
    painted += drawImage(ctx2d, assets, 21, folderIconIdx(i, selected), 196, iconY, 102, 98);
    if (folder.unread) {
      painted += drawImage(ctx2d, assets, 23, 23, 203, isArtwork ? iconY + 15 : iconY - 5, 88, 57);
    }
    // `extraSlot1` valign 'middle' on h:24 centres at y + 12; native
    // centres are 216 + 119*i (artwork) / 198 + 119*i (sound), so pass
    // centre - 12 (204 / 186) to land on the native centre to the pixel.
    const titleY = isArtwork ? 204 + 119 * i : 186 + 119 * i;
    const countY = isArtwork ? 228 + 119 * i : 224 + 119 * i;
    painted += extraSlot1(ctx2d, folder.title, { x: 166, y: titleY, w: 162, h: 24 }, {
      fill: selected ? '#ffe700' : '#b2b810',
      outline: selected ? '#b97000' : '#321e00',
      align: 'center',
      valign: 'middle',
    });
    painted += drawDigits(ctx2d, assets, 23, 15, folder.unlocked, 220, countY, 15, 2);
    painted += drawDigits(ctx2d, assets, 23, 15, folder.total, 253, countY, 15, 2);
    painted += drawImage(ctx2d, assets, 23, 16, 242, countY, 11, 15);
  }
  return painted;
}

function paintHandler2Rows(ctx2d, filtered, start, assets, rowOpts = {}) {
  const { playingIndex = -1, category = ARTWORK_CATEGORY } = rowOpts;
  // Native list panel clip [415, 123, 545, 360] wraps all five rows
  // (row 4's icon ends 2px past the clip bottom and is cropped).
  const paintRows = () => {
    let painted = 0;
    for (let i = 0; i < 5; i += 1) {
      const item = filtered[start + i] ?? null;
      if (!item) continue;
      painted += paintHandler2Row(ctx2d, item, start + i, ROW_51_Y[i], assets, { playingIndex, category });
    }
    return painted;
  };
  return withClipRect(ctx2d, { x: 415, y: 123, w: 545, h: 360 }, paintRows);
}

function paintHandler2Row(ctx2d, item, abs, y, assets, rowOpts = {}) {
  const { playingIndex = -1, category = ARTWORK_CATEGORY } = rowOpts;
  const unlocked = isUnlocked(item);
  let painted = drawDigits(ctx2d, assets, 23, unlocked ? 17 : 18, abs + 1, 415, y + 24, 22, 2);
  // The playing soundtrack row carries the 23:27 playing indicator.
  const iconImg = unlocked
    ? (category === SOUNDTRACK_CATEGORY && abs === playingIndex ? 27 : 29)
    : 28;
  painted += drawImage(ctx2d, assets, 23, iconImg, 455, y + 6, 55, 59);
  // The playing soundtrack row (FileSelected) titles in white; every
  // other unlocked row keeps the native cyan.
  const isPlaying = category === SOUNDTRACK_CATEGORY && abs === playingIndex;
  painted += extraSlot0(ctx2d, unlocked ? itemTitle(item) : '??????', {
    x: 510, y, w: 420, h: 70,
  }, {
    font: ROP5_FONT_SLOTS.slot0.small,
    fill: unlocked ? (isPlaying ? '#ffffff' : '#01c2ee') : '#7d7d7d',
    outline: '#0b2236',
    align: 'left',
    valign: 'middle',
    clip: false,
    maxLines: 1,
  });
  return painted;
}

function paintHandler2List(ctx2d, view, category, assets, env = null) {
  const items = listItems(view, category);
  const { folders } = resolveFolders(view, category, items);
  const folder = folders[folderIndex(view)] ?? folders[0];
  const filtered = folder?.items ?? items;
  const page = Number.isInteger(view?.page) && view.page >= 0 ? view.page : 0;
  const start = page * 5;
  const folderTotal = folder?.total ?? filtered.length;
  const arrowTotal = Math.max(folderTotal, filtered.length);
  const pips = pipCount(folderTotal > 0 ? folderTotal : filtered.length);
  const playingIndex = Number.isInteger(view?.playingIndex) ? view.playingIndex : -1;
  let painted = paintClippedOps(ctx2d, [
    spriteOp(22, 14, 340, 90, 'extra-list-frame', 0, { x: 340, y: 90, w: 620, h: 431 }),
  ], { viewW: 960, viewH: 640 }, assets, { x: 340, y: 90, w: 620, h: 431 });
  if (category === ARTWORK_CATEGORY) {
    painted += paintPips(ctx2d, assets, 390, 147, pips, Math.min(start, pips - 1));
    painted += paintArrows(ctx2d, {
      page, start, total: arrowTotal, upX: 622, downX: 622, cuts: arrowCutsOf(env, assets),
    }, { viewW: 960, viewH: 640 }, assets);
    painted += paintHandler2Rows(ctx2d, filtered, start, assets, { playingIndex, category });
  } else {
    painted += paintArrows(ctx2d, {
      page, start, total: arrowTotal, upX: 622, downX: 622, cuts: arrowCutsOf(env, assets),
    }, { viewW: 960, viewH: 640 }, assets);
    painted += paintHandler2Rows(ctx2d, filtered, start, assets, { playingIndex, category });
    painted += paintPips(ctx2d, assets, 390, 147, pips, Math.min(start, pips - 1));
  }
  // Native bottom counter spans the whole category, not the folder.
  const counts = listCounts(view, category, items);
  painted += paintListCounter(ctx2d, assets, counts.unlocked, counts.total);
  return painted;
}

function artworkSpriteSetNo(item) {
  const art = item?.artwork && typeof item.artwork === 'object' ? item.artwork : null;
  const values = [
    item?.imgSet, item?.imgSetNo, item?.spriteSetNo, item?.spriteSet, item?.faceSprite,
    art?.imgSet, art?.imgSetNo, art?.spriteSet, art?.spriteSetNo, art?.faceSprite,
  ];
  for (const value of values) {
    if (Number.isInteger(value) && value >= 0 && value < 2000) return value;
  }
  return null;
}

function emptyDim(ctx2d, view, alpha) {
  if (typeof ctx2d?.fillRect !== 'function') return 0;
  const previous = ctx2d.globalAlpha;
  ctx2d.fillStyle = '#000000';
  ctx2d.globalAlpha = alpha;
  ctx2d.fillRect(0, 0, view.viewW, view.viewH);
  ctx2d.globalAlpha = previous;
  return 1;
}

function fullscreenStampPressed(frame) {
  const name = frame?.pressedPanel ?? frame?.heldPanel ?? frame?.pressed ?? '';
  if (typeof name === 'string' && /kakao|story|stamp/i.test(name)) return true;
  return (frame?.buttons ?? []).some((button) => /kakao|story|stamp/i.test(String(button?.panel ?? ''))
    && (button?.pressed === true || button?.held === true));
}

function artworkRowOf(frame, view) {
  const buttons = Array.isArray(frame?.buttons) ? frame.buttons : [];
  const bySelected = buttons.find((button) => button?.selected === true);
  if (bySelected) return bySelected;
  const sel = selectedIndex(view);
  if (sel < 0) return null;
  return buttons.find((button) => button?.id === sel || button?.panel === `ExtraItem_${sel}`) ?? null;
}

function artworkFullscreenSetNo(frame, view, item) {
  const fromArtwork = artworkSpriteSetNo(view?.fullscreenArtwork);
  if (fromArtwork !== null) return fromArtwork;
  const fromItem = artworkSpriteSetNo(item);
  if (fromItem !== null) return fromItem;
  return artworkSpriteSetNo(artworkRowOf(frame, view));
}

function paintCloseX(ctx2d, view, assets) {
  return paintOps(ctx2d, [spriteOp(22, 23, 851, 0, 'form-cancel')], view, assets);
}

function paintArtworkImage(ctx2d, view, assets, setNo) {
  const entry = extraImageAt(assets, setNo, 0);
  if (!entry?.drawable) return 0;
  const srcW = positiveSize(entry.w, view.viewW);
  const srcH = positiveSize(entry.h, view.viewH);
  const scale = Math.min(view.viewW / srcW, view.viewH / srcH);
  const dw = Math.max(1, Math.round(srcW * scale));
  const dh = Math.max(1, Math.round(srcH * scale));
  const dx = Math.round((view.viewW - dw) / 2);
  const dy = Math.round((view.viewH - dh) / 2);
  return drawEntry(ctx2d, entry, dx, dy, dw, dh);
}

function paintArtworkFullscreen(ctx2d, frame, view, assets) {
  const viewModel = viewOf(frame);
  const category = ARTWORK_CATEGORY;
  const item = selectedItem(viewModel, category) ?? listItems(viewModel, category)[0] ?? null;
  let painted = emptyDim(ctx2d, view, 0.9);
  if (!item || !isUnlocked(item)) return painted + paintCloseX(ctx2d, view, assets);
  const setNo = artworkFullscreenSetNo(frame, viewModel, item);
  if (setNo === null) return painted + paintCloseX(ctx2d, view, assets);
  requestSetSafe(assets, setNo);
  let cgPainted = paintOps(ctx2d, [
    spriteOp(setNo, 0, 480, 320, 'extra-fullscreen-cg'),
  ], view, assets);
  if (cgPainted === 0) cgPainted = paintArtworkImage(ctx2d, view, assets, setNo);
  painted += cgPainted;
  const stamp = fullscreenStampPressed(frame) ? 3 : 0;
  painted += paintOps(ctx2d, [spriteOp(929, stamp, 678, 0, 'form-stamp')], view, assets);
  painted += paintCloseX(ctx2d, view, assets);
  return painted;
}

function paintJukebox(ctx2d, frame, view, assets, viewModel = null, env = null) {
  const model = viewModel ?? view;
  const playing = env ? env.playing : extraPlaying(frame, model);
  // Native Form 52 always draws the jukebox: 468:6 at rest (even with
  // no selection / not playing) and 468:7 while playing, its loop cut
  // stepping genuine `sum(duration + 1)` spans from track start.
  const cut = playing ? extraTickCut(assets, 468, 7, env?.playElapsed ?? 0, 4) : 0;
  return paintOps(ctx2d, [
    spriteOp(468, playing ? 7 : 6, 0, 540, 'extra-jukebox', cut),
  ], view, assets);
}

function artworkFullscreenMode(frame, view) {
  if (view?.fullscreenArtwork && typeof view.fullscreenArtwork === 'object') return true;
  return view?.fullscreenArtwork === true || view?.fullscreen === true
    || view?.artworkFullscreen === true || frame?.extraArtworkFullscreen === true;
}

/**
 * Form 51/52 entry appear leg, while `subformTick` is still inside the
 * genuine mounted appear duration (`22:29` folder-rail appear,
 * `sum(duration + 1)`): only the chrome skeleton paints, in
 * appear-variant sprites (`22:29/15/11/24/1`, header `*:1`, jukebox
 * `468:8`) at their looping cuts — no folders, rows, pips or counters.
 */
function paintExtraAppear(ctx2d, frame, view, assets, category, env) {
  const viewModel = viewOf(frame);
  const headerSet = EXTRA_HEADER_SETS[category] ?? 468;
  const local = env?.localTick ?? 0;
  const cut = (setNo, dataIdx) => extraTickCut(assets, setNo, dataIdx, local, 9);
  let painted = paintOps(ctx2d, [spriteOp(470, 0, -159, -79, 'form-background')], view, assets);
  painted += assets ? paintNavyWash(ctx2d, view) : 0;
  painted += paintOps(ctx2d, [
    spriteOp(22, 29, 140, 0, 'extra-folder-rail', cut(22, 29)),
  ], { viewW: 960, viewH: 640 }, assets);
  painted += paintClippedOps(ctx2d, [
    spriteOp(22, 15, 340, 90, 'extra-list-frame', cut(22, 15), { x: 340, y: 90, w: 620, h: 431 }),
  ], { viewW: 960, viewH: 640 }, assets, { x: 340, y: 90, w: 620, h: 431 });
  const items = listItems(viewModel, category);
  const { folders } = resolveFolders(viewModel, category, items);
  const folder = folders[folderIndex(viewModel)] ?? folders[0];
  const filtered = folder?.items ?? items;
  const page = Number.isInteger(viewModel?.page) && viewModel.page >= 0 ? viewModel.page : 0;
  const start = page * 5;
  const arrowTotal = Math.max(folder?.total ?? filtered.length, filtered.length);
  const arrowAppear = [];
  if (page > 0) {
    arrowAppear.push(spriteOp(22, 7, 622, 98, 'extra-up', cut(22, 7),
      { x: 622, y: 98, w: 58, h: 54 }));
  }
  if (start + 5 < arrowTotal) {
    arrowAppear.push(spriteOp(22, 11, 622, 460, 'extra-down', cut(22, 11),
      { x: 622, y: 460, w: 58, h: 54 }));
  }
  painted += paintOps(ctx2d, arrowAppear, { viewW: 960, viewH: 640 }, assets);
  painted += paintOps(ctx2d, [
    spriteOp(22, 24, 851, 0, 'form-cancel', cut(22, 24)),
  ], view, assets);
  painted += paintClippedOps(ctx2d, [
    spriteOp(22, 1, 0, -79, 'form-rail', cut(22, 1)),
  ], view, assets, { x: 0, y: 0, w: 126, h: 640 });
  painted += paintOps(ctx2d, [
    spriteOp(headerSet, 1, 0, 0, 'form-header', cut(headerSet, 1)),
  ], view, assets);
  if (category === SOUNDTRACK_CATEGORY) {
    painted += paintOps(ctx2d, [
      spriteOp(468, 8, 0, 540, 'extra-jukebox', cut(468, 8)),
    ], view, assets);
  }
  return painted;
}

function paintExtraCategory(ctx2d, frame, view, assets, category, env = null) {
  const viewModel = viewOf(frame);
  if (category === ARTWORK_CATEGORY && artworkFullscreenMode(frame, viewModel)) {
    return paintArtworkFullscreen(ctx2d, frame, view, assets);
  }
  if (category >= ARTWORK_CATEGORY && env && env.localTick > 0
    && env.localTick < extraAppearDurationOf(assets, 22, 29)) {
    return paintExtraAppear(ctx2d, frame, view, assets, category, env);
  }
  const headerSet = EXTRA_HEADER_SETS[category] ?? 468;
  let painted = paintOps(ctx2d, [spriteOp(470, 0, -159, -79, 'form-background')], view, assets);
  painted += assets ? paintNavyWash(ctx2d, view) : 0;
  if (category <= ACHIEVEMENT_CATEGORY) {
    painted += paintEndingDetail(ctx2d, { ...viewModel, __frame: frame }, category, assets);
    painted += paintEndingList(ctx2d, viewModel, category, assets, env);
  } else {
    painted += paintHandler2Folders(ctx2d, viewModel, category, assets);
    painted += paintHandler2List(ctx2d, viewModel, category, assets, env);
  }
  painted += paintCloseX(ctx2d, view, assets);
  const sidebarData = category >= ARTWORK_CATEGORY ? 3 : 6;
  // Ending/Achievement sidebar appear leg: the rail plays its appear
  // data (`headerSet:7`, part dx 26) while the page-local tick is inside
  // the mounted appear duration, then settles on the rest rail data
  // (part dx 66). Settled/static paints (tick 0 or past the leg) keep
  // the rest rail.
  const sidebarLocal = env?.localTick ?? 0;
  const sidebarAppear = sidebarData === 6 && sidebarLocal > 0
    && sidebarLocal < extraAppearDurationOf(assets, headerSet, sidebarData + 1);
  painted += paintClippedOps(ctx2d, [
    sidebarAppear
      ? spriteOp(headerSet, sidebarData + 1, 0, -63, 'form-rail',
        extraTickCut(assets, headerSet, sidebarData + 1, sidebarLocal, 9))
      : spriteOp(headerSet, sidebarData, 0, -63, 'form-rail'),
  ], view, assets, { x: 0, y: 0, w: 137, h: 640 });
  painted += paintClippedOps(ctx2d, [
    spriteOp(22, 0, 0, -79, 'form-rail'),
  ], view, assets, { x: 0, y: 0, w: 126, h: 640 });
  painted += paintOps(ctx2d, [
    spriteOp(headerSet, 0, 0, 0, 'form-header'),
  ], view, assets);
  if (category === SOUNDTRACK_CATEGORY) {
    painted += paintJukebox(ctx2d, frame, view, assets, viewModel, env);
  }
  return painted;
}

function warmExtraAssets(assets, frame, mode, view) {
  for (const setNo of ROP5_EXTRA_REQUIRED_SETS) requestSetSafe(assets, setNo);
  for (const [setNo, imgNo] of ROP5_EXTRA_REQUIRED_IMAGES) requestImageSafe(assets, setNo, imgNo);
  for (let i = 0; i < 42; i += 1) requestImageSafe(assets, 21, i);
  for (let i = 27; i <= 36; i += 1) requestImageSafe(assets, 508, i);
  for (let i = 27; i <= 34; i += 1) requestImageSafe(assets, 509, i);
  const category = mode.category ?? 0;
  const item = selectedItem(view, category);
  const setNo = artworkFullscreenSetNo(frame, view, item);
  if (setNo !== null) requestSetSafe(assets, setNo);
}

/**
 * Paint the native Extra gallery (Forms 48..52).
 * @param {any} ctx2d
 * @param {any} frame router paint frame (`buttons`/`rows`, `spriteOps`, `extraView`/`vmView`)
 * @param {any} plan `{ viewW, viewH }` live-surface plan
 * @param {any} assets scene assets adapter (`spriteSet`/`imageAt`/`formOf`)
 * @returns {number} painted sprite/fill/text count
 */
export function paintRoP5Extra(ctx2d, frame, plan, assets) {
  if (!ctx2d || !frame) return 0;
  const view = viewSizeOf(frame, plan);
  const viewModel = viewOf(frame);
  const mode = resolveExtraMode(frame, viewModel);
  const env = extraPainterEnv(frame, viewModel, mode);
  warmExtraAssets(assets, frame, mode, viewModel);
  if (mode.hub) return paintHub(ctx2d, frame, view, assets);
  const category = mode.category ?? ENDING_CATEGORY;
  return paintExtraCategory(ctx2d, frame, view, assets, category, env);
}
