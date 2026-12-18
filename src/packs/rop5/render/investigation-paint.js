/** RoP5 native Investigation painters (Form 31 Inquiry `1_30.bin`,
 *  Form 34 Subs `1_33.bin`, Form 22 Insight `1_21.bin`).
 *
 * Live paint consumes the form view builders (`rop5InquiryFormView`,
 * `rop5SubsFormView`, `rop5InsightFormView`) plus `frame.spriteOps` from the
 * FormTree and the parsed form geometry when an assets adapter provides it.
 * All text paints through the canonical Slot 0/Slot 1 `RoP5Yba` pipelines
 * (`paintRop5TextBlock` / `measureRop5Text`, 2px round outline, no faux bold).
 * Bitmap digits/raw clue art resolve through the mounted image cache
 * (`assets.imageAt` + `assets.requestImage`), and every 0x8000 sprite group is
 * driven from the live stage/state rather than a static rest-table plaster.
 *
 * @module render/rop5/investigation-paint
 */
import { paintRoP5Scene } from './scene.js';
import {
  ROP5_FONT_SLOTS,
  measureRop5Text,
  paintRop5TextBlock,
} from './typography.js';
import { roP5AnchoredLayout } from '../core/coords.js';
import { describeRoP5NextCut, freshRoP5Anim } from '../core/sprite-anim.js';
import { getRoP5Text } from '../core/tables.js';
import { ROP5_FIGHT_FLASH_ALPHA, ROP5_FIGHT_SHAKE_Y } from '../core/minigames/minigame.js';
import {
  ROP5_INQUIRY_NATIVE_RECTS,
  ROP5_SUBS_NATIVE_RECTS,
  ROP5_INSIGHT_NATIVE_RECTS,
  ROP5_INQUIRY_NATIVE,
  rop5InquiryFormView,
  rop5InquiryAnswerChoiceActive,
  rop5SubsFormView,
  rop5InsightFormView,
  roP5InsightAnswerKey,
} from '../ui/inquiry.js';

/** Frozen empty hydration bank: no `0x8000` group is forced visible. */
function makeHydration() {
  return Object.freeze({
    panels: Object.freeze([]),
    sprites: Object.freeze([]),
    hideSets: Object.freeze([]),
  });
}

/** Form 31 (`1_30.bin`): live stage tables own every sprite. */
export const ROP5_FORM31_HYDRATION = makeHydration();

/** Sprite sets static preloading must warm for the Inquiry page. */
export const ROP5_INQUIRY_REQUIRED_SETS = Object.freeze([67, 201, 289, 564, 918]);

/** Form 34 (`1_33.bin`): live stage tables own every sprite. */
export const ROP5_FORM34_HYDRATION = makeHydration();

/** Sprite sets static preloading must warm for the Subs page. */
export const ROP5_SUBS_REQUIRED_SETS = Object.freeze([67, 297, 300, 564]);

/** Form 22 (`1_21.bin`): live stage tables own every sprite. */
export const ROP5_FORM22_HYDRATION = makeHydration();

/** Sprite sets static preloading must warm for the Insight page. */
export const ROP5_INSIGHT_REQUIRED_SETS = Object.freeze([31, 37, 67, 564]);

const SLOT0 = ROP5_FONT_SLOTS.slot0.small;
const SLOT1 = ROP5_FONT_SLOTS.slot1;
const WHITE_INK = Object.freeze({ fill: '#ffffff', outline: '#000000' });
const HIGHLIGHT_INK = Object.freeze({ fill: '#c1f3ff', outline: '#06286b' });

const FALLBACK_GLASS = 'rgba(10, 14, 20, 0.88)';
const FALLBACK_GOLD = '#d8a94e';

const SHAKE_UI_X = Object.freeze([-5, 5, -4, 4, -3, 3, -2, 2, 0]);
const INQUIRY_TITLE_SCRIM = Object.freeze({ r: 0x27, g: 0x17, b: 0x48 });

const INQUIRY_LABELS = Object.freeze({
  pnlLBut: '◀',
  pnlRBut: '▶',
  pnlInfoBut: '정보',
  pnlIntuBut: '직감',
});

const INSIGHT_LABELS = Object.freeze({
  pnlLUpBut: '▲',
  pnlRUpBut: '▲',
  pnlLDownBut: '▼',
  pnlRDownBut: '▼',
  pnlPlusBut: '+',
  pnlInsightBut: '통찰',
  pnlYesBut: '예',
  pnlNoBut: '아니오',
  pnlInfoBut: '정보',
});

const INQUIRY_STATE = Object.freeze({
  start: 0, answer: 1, verdict: 2, closing: 3, confirm: 4, done: 4,
});
const SUBS_STATE = Object.freeze({
  title: 1, intro: 1, 'intro-reel': 2, reel: 2, answer: 4, highlight: 5, zoom: 6, confirm: 11,
  film: 7, 'film-mot': 3, mot: 3, damage: 9, done: 10, clear: 12, fail: 13,
  'end-success': 12, closed: 13,
});
const INSIGHT_STATE = Object.freeze({
  title: 0, intro: 1, select: 2, confirm: 3, verdict: 4, candle: 5, outro: 6, done: 7,
});

function positiveSize(value, fallback) {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/** Live-surface size for one paint call (`plan` wins, then the frame). */
function viewSize(frame, plan) {
  return {
    viewW: positiveSize(plan?.viewW ?? plan?.width ?? frame?.viewW, 960),
    viewH: positiveSize(plan?.viewH ?? plan?.height ?? frame?.viewH, 640),
  };
}

function clampInt(value, min, max, fallback = 0) {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(value)));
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

/** Frame buttons (`buttons`, else the legacy `rows` lane). */
function buttonsOf(frame) {
  const source = Array.isArray(frame?.buttons) ? frame.buttons
    : (Array.isArray(frame?.rows) ? frame.rows : []);
  return source.filter(Boolean);
}

function isAllTouch(btn) {
  return btn?.panel === 'pnlAllTouch' || btn?.kind === 'alltouch';
}

function isPressed(frame, btn) {
  if (btn?.pressed === true) return true;
  return Boolean(frame?.pressedPanel) && frame.pressedPanel === btn?.panel;
}

/** Display text of a string or `{ text, label }` entry (else `''`). */
function textOf(value) {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (value && typeof value === 'object') {
    return textOf(value.text ?? value.label ?? value.title ?? value.name);
  }
  return '';
}

/** [w6a-insight] Apply an explicit clip rect when the surface supports
 *  canvas clipping (the trace recorder captures it per draw call). */
function applyClipRect(ctx2d, rect) {
  if (!rect || typeof ctx2d?.beginPath !== 'function'
    || typeof ctx2d?.rect !== 'function' || typeof ctx2d?.clip !== 'function') return;
  ctx2d.beginPath();
  ctx2d.rect(rect.x, rect.y, rect.w, rect.h);
  ctx2d.clip();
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

/** Native text block for a given font slot (2px round outline, no maxW). */
function paintFontText(ctx2d, text, rect, font, opts = {}) {
  if (!ctx2d || typeof ctx2d.fillText !== 'function' || !rect) return 0;
  const str = text === undefined || text === null ? '' : String(text);
  if (!str) return 0;
  const box = rectLike(rect);
  if (!box) return 0;
  const style = opts.highlight === true ? HIGHLIGHT_INK : WHITE_INK;
  const measured = measureRop5Text(ctx2d, str, font);
  const spec = {
    text: str,
    font,
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    align: opts.align ?? 'center',
    valign: opts.valign ?? 'middle',
    fill: opts.fill ?? style.fill,
    outline: typeof ctx2d.strokeText === 'function' ? (opts.outline ?? style.outline) : null,
    strokeWidth: 2,
    alpha: Number.isFinite(opts.alpha) ? Math.max(0, Math.min(1, opts.alpha)) : 1,
    clip: opts.clip === true,
    wrap: opts.wrap === true && measured > box.w,
    maxLines: Number.isInteger(opts.maxLines) ? opts.maxLines : 3,
  };
  try {
    return paintRop5TextBlock(ctx2d, spec) > 0 ? 1 : 0;
  } catch {
    /* expected: a minimal mock context without text metrics paints nothing */
    return 0;
  }
}

function paintSlot0Text(ctx2d, text, rect, opts = {}) {
  return paintFontText(ctx2d, text, rect, SLOT0, opts);
}

function paintSlot1Text(ctx2d, text, rect, opts = {}) {
  return paintFontText(ctx2d, text, rect, SLOT1, opts);
}

/** Filled plate with optional exact-rect stroke (headless fallback only). */
function paintPlate(ctx2d, rect, spec) {
  if (typeof ctx2d?.fillRect !== 'function') return 0;
  ctx2d.fillStyle = spec.fill;
  ctx2d.fillRect(rect.x, rect.y, rect.w, rect.h);
  let painted = 1;
  if (typeof ctx2d.strokeRect === 'function' && spec.stroke) {
    ctx2d.lineWidth = spec.lineWidth ?? 1;
    ctx2d.strokeStyle = spec.stroke;
    ctx2d.strokeRect(rect.x, rect.y, rect.w, rect.h);
    painted += 1;
  }
  return painted;
}

function paintFallbackGauge(ctx2d, rect, litCount, litColor, dimColor) {
  if (typeof ctx2d?.fillRect !== 'function') return 0;
  const gap = 3;
  const cellW = Math.max(2, Math.floor((rect.w - 9 * gap) / 10));
  let painted = 0;
  for (let i = 0; i < 10; i += 1) {
    ctx2d.fillStyle = i < litCount ? litColor : dimColor;
    ctx2d.fillRect(Math.round(rect.x + i * (cellW + gap)), rect.y, cellW, rect.h);
    painted += 1;
  }
  return painted;
}

function paintFallbackButton(ctx2d, btn, label, pressed) {
  const rect = buttonRect(btn);
  if (!rect || !label) return 0;
  const fill = pressed ? 'rgba(60, 44, 18, 0.96)' : FALLBACK_GLASS;
  const stroke = pressed ? '#ffd670' : FALLBACK_GOLD;
  let painted = paintPlate(ctx2d, rect, { fill, stroke, lineWidth: pressed ? 2 : 1 });
  painted += paintSlot0Text(ctx2d, label, rect, { align: 'center', highlight: pressed });
  return painted;
}

/** Countdown copy: `00:SS` from milliseconds (ceil to whole seconds). */
function formatClock(timeMs) {
  const secs = Math.max(0, Math.ceil((Number.isFinite(timeMs) ? timeMs : 0) / 1000));
  const minutes = Math.floor(secs / 60);
  const seconds = secs % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** Real selected answer text ('' for the placeholder / an empty -1 slot).
 *  Numeric SET_26 ids are not display text: they resolve to the native
 *  static '추궁하기' caption, never a bare digit-string overprint. */
function explicitAnswerText(view) {
  const cursor = Number.isInteger(view?.cursor) ? view.cursor : 0;
  const entry = Array.isArray(view?.answers) ? view.answers[cursor] : undefined;
  if (entry === -1 || entry === null || entry === undefined || typeof entry === 'number') return '';
  const text = textOf(entry);
  return text === '질문 선택' ? '' : text;
}

function finitePositive(value) {
  return Number.isFinite(value) && value > 0;
}

/** Explicit gauge cells in a cell-motion lane (null / -1 = untouched). */
function hasExplicitGaugeCells(cells) {
  return Array.isArray(cells) && cells.some((cell) => cell !== null && cell !== undefined && cell !== -1);
}

/**
 * [w3f-inquiry] The Form-31 HUD (top bar 201:0, gauge cells 201:18, the
 * 658 timer and the 279 nameplates) is drawn only while it is active: an
 * explicit `showTopBar` wins, otherwise live gauges or a running timer do.
 * The native settled trace ran with zero gauges/timer and drew none of it.
 */
function inquiryGaugesActive(viewModel) {
  const gauges = viewModel?.gauges;
  if (Array.isArray(gauges) && gauges.some(finitePositive)) return true;
  if (hasExplicitGaugeCells(viewModel?.gaugeCellMot)) return true;
  return [
    viewModel?.gaugeL, viewModel?.gaugeR,
    viewModel?.gauge?.left, viewModel?.gauge?.right,
    viewModel?.leftGauge, viewModel?.rightGauge,
  ].some(finitePositive);
}

/** Raw StartInquiry timer operand on the view/form view (null = omitted). */
function inquiryRawTimerSec(viewModel, formView) {
  if (Number.isFinite(viewModel?.timerSec)) return Math.trunc(viewModel.timerSec);
  if (Number.isFinite(formView?.timerSec)) return Math.trunc(formView.timerSec);
  if (Number.isFinite(formView?.timer?.timerSec)) return Math.trunc(formView.timer.timerSec);
  return null;
}

function inquiryTimerSecOf(viewModel, formView) {
  const raw = inquiryRawTimerSec(viewModel, formView);
  if (raw !== null) return Math.max(0, raw);
  const ms = Number.isFinite(viewModel?.timeMs) ? viewModel.timeMs
    : (Number.isFinite(formView?.timer?.timeMs) ? formView.timer.timeMs : 0);
  return ms > 0 ? Math.ceil(ms / 1000) : 0;
}

function inquiryTimeMsOf(viewModel, formView) {
  const direct = Number.isFinite(viewModel?.timeMs) ? viewModel.timeMs
    : (Number.isFinite(formView?.timer?.timeMs) ? formView.timer.timeMs : null);
  if (direct !== null && direct > 0) return direct;
  const sec = inquiryRawTimerSec(viewModel, formView);
  if (sec !== null && sec > 0) return sec * 1000;
  return direct ?? 0;
}

/** Genuine StartInquiry timer is live (`timerSec > 0`, or the legacy
 *  positive `timeMs` lane); an explicit `showTimer:false` turns it off. */
function inquiryTimerActive(viewModel, formView = null) {
  if (viewModel?.showTimer === false) return false;
  return inquiryTimerSecOf(viewModel, formView) > 0
    || finitePositive(inquiryTimeMsOf(viewModel, formView));
}

function inquiryHudActive(viewModel, formView = null) {
  if (viewModel?.showTopBar === false) return false;
  if (viewModel?.showTopBar === true) return true;
  if (inquiryTimerActive(viewModel, formView)) return true;
  if (hasExplicitGaugeCells(viewModel?.gaugeCellMot)
    || hasExplicitGaugeCells(formView?.gauge?.cells)) return true;
  // [w4c-live] The stored gauges initialise to 10/10 (native @0x17b7f8) but
  // that alone never shows the top bar/cells: the native settled static
  // frame (ingame_inquiry_31) ran with no timer and no cell motions and
  // drew no HUD at all. Only the title stage keeps the gauge-driven HUD
  // (its appear leg). A live StartInquiry timer (above) does show the
  // header — see `inquiryLifecycleActive` for the genuine event sequence.
  const stage = viewModel?.stage ?? formView?.stage;
  if (stage === 'start') return inquiryGaugesActive(viewModel);
  return false;
}

function inquiryCharactersActive(viewModel) {
  return [
    viewModel?.oppCharId, viewModel?.mainCharId,
    viewModel?.oppImgSet, viewModel?.mainImgSet,
  ].some(Number.isInteger);
}

/**
 * [w4d-inquiry] The genuine `StartInquiry` lifecycle (state 0 title ->
 * state 1 answer -> state 4 confirm underlay) as captured in
 * `event_inquiry_lifecycle`: a live event timer plus a genuine model lane
 * (character slots, the explicit 20-cell gauge-motion lane from
 * `createRoP5Inquiry`, or an explicit `timerSec` operand). Plain legacy
 * host fixtures carrying only `timeMs` keep the settled static paint.
 */
function inquiryLifecycleActive(viewModel, formView = null) {
  if (viewModel?.showTopBar === false) return false;
  if (!inquiryTimerActive(viewModel, formView)) return false;
  // Character *ids* (not bare imgSet lanes, which legacy fixtures use with
  // the anchor-slot paint), the explicit gauge-cell lane, or timerSec.
  const charIds = [viewModel?.oppCharId, viewModel?.mainCharId].some(Number.isInteger);
  return charIds
    || Array.isArray(viewModel?.gaugeCellMot)
    || Number.isFinite(viewModel?.timerSec);
}

/** Confirm underlay: the inquiry's own confirm stage, or a modal-popup
 *  hint on the frame/view (Form 8 above Form 31) from form-paint. */
function inquiryConfirmUnderlay(frame, viewModel, formView = null) {
  if ((viewModel?.stage ?? formView?.stage) === 'confirm') return true;
  return [
    frame?.hasModalPopup, frame?.modalPopup, frame?.hasPopup,
    frame?.popupActive, frame?.underModal, frame?.modalAbove,
    frame?.modal, viewModel?.hasModalPopup, viewModel?.modalPopup,
  ].some((flag) => flag === true);
}

function hasLiveAssets(assets) {
  return Boolean(assets && (typeof assets.spriteSet === 'function' || typeof assets.imageAt === 'function'));
}

function requestSets(assets, sets) {
  if (typeof assets?.requestSet !== 'function') return;
  for (const setNo of sets) {
    try {
      assets.requestSet(setNo);
    } catch {
      /* expected: a partial mock adapter may refuse set prefetch */
    }
  }
}

function requestImageSafe(assets, setNo, imgNo) {
  if (typeof assets?.requestImage !== 'function') return;
  try {
    assets.requestImage(setNo, imgNo);
  } catch {
    /* expected: a partial mock adapter may refuse image prefetch */
  }
}

function spriteOp(setNo, dataIdx, x, y, cutIdx = 0) {
  return {
    kind: 'sprite',
    stage: 'uiForm',
    role: 'investigation-sprite',
    x: Math.round(x),
    y: Math.round(y),
    sprite: { setNo, dataIdx, cutIdx },
  };
}

function scaleRect(rect, view) {
  const sx = view.viewW / 960;
  const sy = view.viewH / 640;
  return {
    x: Math.round(rect.x * sx),
    y: Math.round(rect.y * sy),
    w: Math.max(1, Math.round(rect.w * sx)),
    h: Math.max(1, Math.round(rect.h * sy)),
  };
}

function panelRectFromView(formView, panel, nativeRects, view) {
  const entries = Array.isArray(formView?.panels) ? formView.panels : [];
  const hit = entries.find((entry) => entry && entry.panel === panel && entry.rect);
  if (hit) return hit.rect;
  const seed = nativeRects ? nativeRects[panel] : null;
  return seed ? scaleRect(seed, view) : null;
}

function panelVisibleIn(formView, panel) {
  const entries = Array.isArray(formView?.panels) ? formView.panels : [];
  const hit = entries.find((entry) => entry && entry.panel === panel);
  return hit ? hit.visible !== false : true;
}

function formSourceOf(frame, assets) {
  let tree = frame?.formTree ?? null;
  let form = frame?.form ?? null;
  if (!form && tree && Array.isArray(tree.form?.children)) form = tree.form;
  if (!form && typeof assets?.formOf === 'function') {
    let found = null;
    try {
      found = assets.formOf(frame?.formId);
    } catch {
      /* expected: a mock assets adapter without form lookup falls back to seeds */
      found = null;
    }
    if (found && Array.isArray(found.children)) form = found;
    else if (found && typeof found.collectVisibleSprites === 'function') tree = tree ?? found;
  }
  let treeOps = [];
  if (tree && typeof tree.collectVisibleSprites === 'function') {
    try {
      treeOps = tree.collectVisibleSprites() ?? [];
    } catch {
      /* expected: a partial retained tree yields no extra ops */
      treeOps = [];
    }
  }
  return { form: form && Array.isArray(form.children) ? form : null, treeOps };
}

const SPRITE_DATA_LIMITS = Object.freeze({ 31: 108, 201: 29 });

function spriteOpInBounds(op) {
  if (op?.kind !== 'sprite' || !op.sprite) return true;
  const { setNo, dataIdx } = op.sprite;
  if (!Number.isInteger(setNo) || !Number.isInteger(dataIdx) || dataIdx < 0) return false;
  // Only the shipped data ranges are out of bounds (SET_201 0..28, SET_31
  // 0..107): valid caller/face-prop ops such as 201:20..24 and 201:28 paint.
  const limit = SPRITE_DATA_LIMITS[setNo];
  return limit === undefined || dataIdx < limit;
}

function mergeOps(...lists) {
  const out = [];
  const seen = new Set();
  for (const list of lists) {
    for (const op of list ?? []) {
      if (!op || !spriteOpInBounds(op)) continue;
      if (op.kind === 'sprite' && op.sprite) {
        const s = op.sprite;
        const key = `${s.setNo}:${s.dataIdx}:${s.cutIdx ?? 0}:${Math.round(op.x)}:${Math.round(op.y)}`;
        if (seen.has(key)) continue;
        seen.add(key);
      }
      out.push(op);
    }
  }
  return out;
}

function filterOps(ops, blockedSets) {
  if (!Array.isArray(ops)) return [];
  return ops.filter((op) => !(op?.kind === 'sprite' && op.sprite && blockedSets.has(op.sprite.setNo)));
}

/** Paint sprite ops through the scene painter; silent skip without assets. */
function paintOps(ctx2d, ops, view, assets) {
  if (!ops.length) return 0;
  try {
    return paintRoP5Scene(ctx2d, { ops, viewW: view.viewW, viewH: view.viewH }, assets) || 0;
  } catch {
    /* expected: a missing sprite set paints nothing (native silent skip) */
    return 0;
  }
}

function finiteFieldOf(source, keys) {
  if (!source || typeof source !== 'object') return null;
  for (const key of keys) {
    const value = source[key];
    if (Number.isFinite(value)) return Math.trunc(value);
  }
  if (Number.isFinite(source.anim?.frame)) return Math.trunc(source.anim.frame);
  return null;
}

function tablesOf(frame, viewModel, assets) {
  return frame?.tables ?? viewModel?.tables ?? assets?.tables ?? null;
}

function sheetOf(tables, key) {
  const sheet = tables?.sheets?.[key];
  return sheet && sheet.rows && Number.isInteger(sheet.stride) ? sheet : null;
}

function sheetViewOf(sheet) {
  if (!sheet?.rows) return null;
  try {
    if (sheet.rows instanceof ArrayBuffer) return new DataView(sheet.rows);
    return new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  } catch {
    return null;
  }
}

function sheetInt(tables, key, row, offset, signed = true) {
  const sheet = sheetOf(tables, key);
  const view = sheetViewOf(sheet);
  if (!view || !Number.isInteger(row) || row < 0 || row >= sheet.count) return null;
  const at = row * sheet.stride + offset;
  if (at < 0 || at + 2 > view.byteLength) return null;
  return signed ? view.getInt16(at, true) : view.getUint16(at, true);
}

function sheetU32(tables, key, row, offset) {
  const sheet = sheetOf(tables, key);
  const view = sheetViewOf(sheet);
  if (!view || !Number.isInteger(row) || row < 0 || row >= sheet.count) return null;
  const at = row * sheet.stride + offset;
  if (at < 0 || at + 4 > view.byteLength) return null;
  return view.getUint32(at, true);
}

function poolTextAt(tables, offset) {
  try {
    return Number.isInteger(offset) ? getRoP5Text(tables, 'pool', offset) : '';
  } catch {
    return '';
  }
}

function cutDataOf(assets, frame, viewModel, setNo, dataIdx) {
  const fn = assets?.cutData ?? frame?.cutData ?? viewModel?.cutData;
  if (typeof fn !== 'function') return null;
  try {
    return fn(setNo, dataIdx) ?? null;
  } catch {
    /* expected: a partial adapter has no cut data for this motion */
    return null;
  }
}

/** Sprite data straight from a mounted set (`assets.spriteSet`), or null. */
function spriteDataFromSet(assets, setNo, dataIdx) {
  if (typeof assets?.spriteSet !== 'function') return null;
  try {
    const parsed = assets.spriteSet(setNo);
    return parsed?.spriteDatas?.[dataIdx] ?? parsed?.datas?.[dataIdx] ?? null;
  } catch {
    /* expected: a missing sprite set has no data for this motion */
    return null;
  }
}

function cutCycleLength(cutData) {
  const cuts = Array.isArray(cutData?.cuts) ? cutData.cuts : [];
  if (cuts.length === 0) return 1;
  let total = 0;
  for (const cut of cuts) {
    total += (Number.isFinite(cut?.duration) ? Math.max(0, Math.trunc(cut.duration)) : 0) + 1;
  }
  return Math.max(1, total);
}

function cutIndexFor(cutData, steps, loop = true) {
  const cuts = Array.isArray(cutData?.cuts) ? cutData.cuts : [];
  if (cuts.length === 0) return 0;
  const cycle = cutCycleLength(cutData);
  const raw = Math.max(0, Math.trunc(steps) || 0);
  const count = loop ? raw % cycle : Math.min(raw, cycle - 1);
  let anim = freshRoP5Anim(0);
  for (let i = 0; i < count; i += 1) anim = describeRoP5NextCut(cutData, anim).state;
  return clampInt(anim.cutIdx, 0, cuts.length - 1, 0);
}

function cutEnded(cutData, steps) {
  return Math.max(0, Math.trunc(steps) || 0) >= cutCycleLength(cutData);
}

function imageInfoOf(value) {
  if (!value) return null;
  if (typeof value === 'object' && ('drawable' in value || 'w' in value || 'h' in value)) {
    const drawable = value.drawable ?? null;
    const w = Number.isFinite(value.w) ? value.w : Number(drawable?.width) || 0;
    const h = Number.isFinite(value.h) ? value.h : Number(drawable?.height) || 0;
    return { drawable, w, h };
  }
  const w = Number(value.width) || 0;
  const h = Number(value.height) || 0;
  return { drawable: value, w, h };
}

function imageAtSafe(assets, setNo, imgNo) {
  if (!Number.isFinite(setNo) || !Number.isFinite(imgNo) || typeof assets?.imageAt !== 'function') return null;
  try {
    return assets.imageAt(setNo, imgNo);
  } catch {
    return null;
  }
}

/** Blit a whole image into an exact destination rect (optionally mirrored). */
function paintImageRect(ctx2d, assets, setNo, imgNo, rect, opts = {}) {
  const info = imageInfoOf(imageAtSafe(assets, setNo, imgNo));
  if (!info?.drawable || typeof ctx2d?.drawImage !== 'function' || !rect) return 0;
  const alpha = Number.isFinite(opts.alpha) ? Math.max(0, Math.min(1, opts.alpha)) : 1;
  if (alpha <= 0) return 0;
  const sw = opts.sw ?? info.w;
  const sh = opts.sh ?? info.h;
  if (!(sw > 0) || !(sh > 0)) return 0;
  const canFlip = typeof ctx2d.translate === 'function' && typeof ctx2d.scale === 'function';
  return withCanvasState(ctx2d, () => {
    if (alpha < 1) ctx2d.globalAlpha = alpha;
    applyClipRect(ctx2d, opts.clipRect);
    if (opts.flipX === true && canFlip) {
      ctx2d.translate(rect.x + rect.w, rect.y);
      ctx2d.scale(-1, 1);
      ctx2d.drawImage(info.drawable, 0, 0, sw, sh, 0, 0, rect.w, rect.h);
    } else {
      ctx2d.drawImage(info.drawable, 0, 0, sw, sh, rect.x, rect.y, rect.w, rect.h);
    }
    return 1;
  });
}

/** Blit an image centred on a point using its intrinsic size. */
function paintImageCentered({ ctx2d, assets, setNo, imgNo, cx, cy, ...opts }) {
  const info = imageInfoOf(imageAtSafe(assets, setNo, imgNo));
  if (!info?.drawable || typeof ctx2d?.drawImage !== 'function') return 0;
  const w = opts.w ?? info.w;
  const h = opts.h ?? info.h;
  if (!(w > 0) || !(h > 0)) return 0;
  const rect = {
    x: Math.round(cx - w / 2),
    y: Math.round(cy - h / 2),
    w: Math.round(w),
    h: Math.round(h),
  };
  return paintImageRect(ctx2d, assets, setNo, imgNo, rect, { ...opts, sw: info.w, sh: info.h });
}

/** Draw decimal digits cropped from a horizontal bitmap strip. A numeric
 *  array paints raw digit values (the strict native timer decomposition can
 *  yield digit 10 at an exact boundary, clipped outside the strip). */
function paintDigitString(ctx2d, assets, setNo, imgNo, text, opts = {}) {
  const chars = Array.isArray(text) ? text : String(text ?? '');
  if (!chars.length) return 0;
  const info = imageInfoOf(imageAtSafe(assets, setNo, imgNo));
  if (!info?.drawable || typeof ctx2d?.drawImage !== 'function') return 0;
  const digitW = opts.digitW ?? Math.max(1, Math.floor(info.w / 10));
  const digitH = opts.digitH ?? info.h;
  const srcStride = opts.srcStride ?? Math.max(digitW, Math.floor(info.w / 10));
  const stride = opts.stride ?? digitW;
  const destH = opts.destH ?? digitH;
  const totalW = chars.length * stride;
  let x = opts.x ?? 0;
  if (opts.align === 'center') x += ((opts.w ?? totalW) - totalW) / 2;
  else if (opts.align === 'right') x += (opts.w ?? totalW) - totalW;
  const y = opts.y ?? 0;
  const alpha = Number.isFinite(opts.alpha) ? Math.max(0, Math.min(1, opts.alpha)) : 1;
  if (alpha <= 0) return 0;
  return withCanvasState(ctx2d, () => {
    if (alpha < 1) ctx2d.globalAlpha = alpha;
    applyClipRect(ctx2d, opts.clipRect);
    let painted = 0;
    for (const ch of chars) {
      const digit = typeof ch === 'number' ? Math.trunc(ch) : ch.charCodeAt(0) - 48;
      if (!Number.isFinite(digit) || digit < 0) continue;
      ctx2d.drawImage(
        info.drawable, digit * srcStride, 0, digitW, digitH,
        Math.round(x), Math.round(y), digitW, destH,
      );
      x += stride;
      painted += 1;
    }
    return painted;
  });
}

function shakeUiDx(shake) {
  const n = clampInt(shake, 0, 8, 0);
  if (n <= 0) return 0;
  return SHAKE_UI_X[8 - n] ?? 0;
}

function paintFullscreen(ctx2d, view, style, alpha = 1) {
  if (typeof ctx2d?.fillRect !== 'function') return 0;
  return withCanvasState(ctx2d, () => {
    if (Number.isFinite(alpha) && alpha < 1) ctx2d.globalAlpha = alpha;
    ctx2d.fillStyle = style;
    ctx2d.fillRect(0, 0, view.viewW, view.viewH);
    return 1;
  });
}

/* ---------------- Form 31 Inquiry (1_30.bin) ---------------- */

function safeInquiryView(form, viewModel, view) {
  try {
    return rop5InquiryFormView(form, viewModel, view.viewW, view.viewH);
  } catch {
    /* expected: a malformed form fixture falls back to the canonical seeds */
    return rop5InquiryFormView(null, viewModel, view.viewW, view.viewH);
  }
}

function inquiryStateOf(viewModel, formView) {
  const explicit = Number.isInteger(viewModel?.state) ? viewModel.state
    : (Number.isInteger(formView?.state) ? formView.state : null);
  const stage = viewModel?.stage ?? formView?.stage;
  const mapped = INQUIRY_STATE[stage];
  if (!Number.isInteger(mapped)) return explicit ?? 0;
  return explicit === null ? mapped : Math.max(explicit, mapped);
}

function inquiryFrameOf(viewModel, formView, keys) {
  return finiteFieldOf(viewModel, keys)
    ?? finiteFieldOf(formView, keys)
    ?? 0;
}

function gaugeClamp(value, fallback = 10) {
  return clampInt(value, 0, 10, fallback);
}

function gaugeMotionLength(motion) {
  const value = ROP5_INQUIRY_NATIVE.gaugeMotionLen[motion];
  return Number.isFinite(value) ? value : 1;
}

// SET_201 cell data indices: 0x12 (201:18) is the resting/depleted cell
// overlay (a lost cell's damage mot wraps onto it and stays painted atop the
// cell), 0x13 (201:19) the op151 preview mot, 0x19/0x1a the side1/side0
// damage motions (12/13 cuts -> end 0x12), 0x1b/0x1c the side1/side0 heal
// motions (8/8 cuts -> end -1, revealing the filled cell underneath).
// Every emitted op also passes mergeOps -> spriteOpInBounds (set 201 limit 29).
// [w4d-inquiry] In the genuine StartInquiry lifecycle an untouched cell
// (null) draws NOTHING — the filled cells are part of the 201:0 top-bar
// art and DrawGauge only paints started motions (preview/damage/heal and
// their 201:18 end state). Legacy plain views without the lifecycle lane
// keep the idle-by-gauge cells (`idleAllowed`).
function gaugeCellAction(raw, index, gauge, idleAllowed = true) {
  if (raw === -1) return null;
  if (Number.isFinite(raw) && raw >= 0) return { action: Math.trunc(raw), animated: true };
  if (idleAllowed && index < gauge) return { action: ROP5_INQUIRY_NATIVE.gaugeCellIdle, animated: false };
  return null;
}

function gaugeMotOf(viewModel, formView) {
  const explicit = viewModel?.gaugeAnim;
  if (explicit && typeof explicit === 'object') {
    let motion = null;
    if (Number.isInteger(explicit.motion)) motion = explicit.motion;
    else if (Number.isInteger(explicit.action)) motion = explicit.action;
    else if (Number.isInteger(explicit.dataIdx)) motion = explicit.dataIdx;
    const anim = Number.isInteger(explicit.anim) ? explicit.anim
      : (Number.isInteger(explicit.cell) ? explicit.cell : null);
    return { ...explicit, motion, anim };
  }
  return viewModel?.gaugeMot ?? formView?.gauge?.mot ?? null;
}

function explicitCutOf(value) {
  if (!value || typeof value !== 'object') return null;
  if (Number.isFinite(value.cut)) return Math.max(0, Math.trunc(value.cut));
  if (Number.isFinite(value.cutIdx)) return Math.max(0, Math.trunc(value.cutIdx));
  return null;
}

function gaugeCellCut({ assets, frame, viewModel, action, animated, cellIndex, mot }) {
  if (action === ROP5_INQUIRY_NATIVE.gaugeCellIdle) return 0;
  const cutData = cutDataOf(assets, frame, viewModel, ROP5_INQUIRY_NATIVE.gaugeSpriteSet, action);
  if (action === ROP5_INQUIRY_NATIVE.gaugePreviewMot) {
    const explicit = explicitCutOf(viewModel?.gaugePreview);
    if (explicit !== null) return explicit;
    const previewFrame = inquiryFrameOf(viewModel, null, ['gaugePreviewFrame', 'previewFrame', 'animFrame', 'stateFrame', 'frame']);
    return cutIndexFor(cutData, previewFrame, true);
  }
  if (!animated) return 0;
  const explicit = explicitCutOf(viewModel?.gaugeAnim);
  if (explicit !== null && (!Number.isInteger(mot?.anim) || mot.anim === cellIndex)) return explicit;
  let steps = 0;
  if (mot && Number.isInteger(mot.anim) && mot.anim === cellIndex) {
    const total = gaugeMotionLength(mot.motion);
    steps = Number.isFinite(mot.remain) ? Math.max(0, total - Math.trunc(mot.remain)) : 0;
  } else {
    steps = inquiryFrameOf(viewModel, null, ['gaugeAnimFrame', 'gaugeFrame', 'animFrame', 'stateFrame', 'frame']);
  }
  return cutIndexFor(cutData, steps, true);
}

function inquiryGaugeOps(formView, viewModel, view, assets, state) {
  const cells = Array.isArray(formView?.gauge?.cells) ? formView.gauge.cells
    : (Array.isArray(viewModel?.gaugeCellMot) ? viewModel.gaugeCellMot : []);
  if (state > 2) return [];
  // [w3f-inquiry] No live gauges and no explicit cell motions: the native
  // settled trace (zero gauges) drew no 201:18 cells at all.
  // [w4c-live] The live gate is the HUD gate (timer/showTopBar/explicit
  // cells, title-stage gauges): stored 10/10 gauges with no timer draw
  // no cells in the settled static frame.
  // [w4d-inquiry] In the timer lifecycle the HUD gate opens the top bar,
  // but untouched gauge cells still draw nothing (see gaugeCellAction).
  if (!inquiryHudActive(viewModel, formView) && !hasExplicitGaugeCells(cells)) return [];
  const idleAllowed = !inquiryLifecycleActive(viewModel, formView);
  const gauges = Array.isArray(viewModel?.gauges) ? viewModel.gauges : [10, 10];
  const mot = gaugeMotOf(viewModel, formView);
  const dx = shakeUiDx(viewModel?.shake ?? formView?.shake);
  const sx = view.viewW / 960;
  const sy = view.viewH / 640;
  const ops = [];
  for (let side = 0; side < 2; side += 1) {
    const base = side * 10;
    // side 0 = pnlRGauge_00 (x=537, protagonist/gauges[0]/right);
    // side 1 = pnlLGauge_00 (x=387, opponent/gauges[1]/left).
    const fallback = side === 0
      ? clampInt(formView?.gauge?.right, 0, 10, 10)
      : clampInt(formView?.gauge?.left, 0, 10, 10);
    const gauge = gaugeClamp(gauges[side], fallback);
    for (let i = 0; i < 10; i += 1) {
      const cell = gaugeCellAction(cells[base + i], i, gauge, idleAllowed);
      if (!cell) continue;
      const xBase = side === 0 ? 537 : 387;
      const x = side === 0 ? xBase + i * 20 : xBase - i * 20;
      const cut = gaugeCellCut({
        assets, frame: null, viewModel, action: cell.action, animated: cell.animated, cellIndex: base + i, mot,
      });
      ops.push(spriteOp(201, cell.action, (x + dx) * sx, 14 * sy, cut));
    }
  }
  return ops;
}

function inquiryTopBarOps(viewModel, view, assets, state, frame, ctx = {}) {
  const { formView = null, lifecycle: lifecycleHint = false, confirmUnderlay = false } = ctx;
  if (state > 4) return [];
  const lifecycle = lifecycleHint === true || inquiryLifecycleActive(viewModel, formView);
  if (state === 4) {
    // [w4c-live] Confirm (state 4, CommonPopup underlay): the bottom
    // dialogue bar 201:3 draws under the popup.
    // [w4d-inquiry] With a live StartInquiry timer the native frame2
    // underlay also keeps the top rest bar 201:0 (y=0, no appear offset).
    const confirm = (viewModel?.stage ?? formView?.stage) === 'confirm' || confirmUnderlay === true;
    if (!confirm) return [];
    const sx = view.viewW / 960;
    const sy = view.viewH / 640;
    const ops = [];
    if (lifecycle) ops.push(spriteOp(201, 0, -159 * sx, 0));
    ops.push(spriteOp(201, 3, -159 * sx, 399 * sy));
    return ops;
  }
  const dx = shakeUiDx(viewModel?.shake);
  const sx = view.viewW / 960;
  const sy = view.viewH / 640;
  const top = { x: -159, y: 0, w: 1280, h: 96 };
  const bottom = { x: -159, y: 399, w: 1280, h: 241 };
  const hud = inquiryHudActive(viewModel, formView);
  const bottomBase = spriteOp(201, 3, bottom.x * sx, bottom.y * sy);
  // [w3f-inquiry] 201:1 / 201:4 are the enter-transition appear motions:
  // state 0 only, instead of (never beside) the settled rest bars 201:0/3.
  // Settled states (>= 1) emit only the rest bars, and the top rest bar
  // 201:0 only while the gauges/timer HUD is active.
  if (state === 0) {
    // [w4d-inquiry] Genuine StartInquiry title (tick-10 appearance): the
    // settled top rest bar 201:0 at y=0 only — no 201:1 appear offset
    // (y=-70), no bottom bar. The SET_67 intro plates + start text paint
    // after the character faces in `paintInquiryLive`.
    if (lifecycle) return [spriteOp(201, 0, (top.x + dx) * sx, top.y * sy)];
    const ops = [];
    if (hud) {
      const topData = cutDataOf(assets, null, viewModel, 201, ROP5_INQUIRY_NATIVE.appearTop);
      ops.push(spriteOp(201, ROP5_INQUIRY_NATIVE.appearTop, (top.x + dx) * sx, top.y * sy,
        cutIndexFor(topData, frame, true)));
    }
    const flipData = cutDataOf(assets, null, viewModel, 201, ROP5_INQUIRY_NATIVE.appearBottom);
    ops.push(spriteOp(201, ROP5_INQUIRY_NATIVE.appearBottom, bottom.x * sx, bottom.y * sy,
      cutIndexFor(flipData, frame, true)));
    return ops;
  }
  const ops = [];
  if (hud) {
    ops.push(spriteOp(201, 0, (top.x + dx) * sx, top.y * sy));
    if (state === 3) {
      const cut = cutIndexFor(cutDataOf(assets, null, viewModel, 201, 2), frame, true);
      ops.push(spriteOp(201, 2, (top.x + dx) * sx, top.y * sy, cut));
    }
  }
  ops.push(bottomBase);
  return ops;
}

function addSlotSpriteOp(ops, slot, fallbackSprite) {
  const sprite = slot?.sprite;
  const rect = slot?.rect;
  if (!rect) return;
  if (sprite && Number.isFinite(sprite.setNo) && Number.isFinite(sprite.dataIdx)) {
    ops.push(spriteOp(sprite.setNo, sprite.dataIdx, rect.x, rect.y, sprite.cutIdx ?? 0));
    return;
  }
  if (fallbackSprite) {
    ops.push(spriteOp(fallbackSprite.setNo, fallbackSprite.dataIdx, rect.x, rect.y));
  }
}

/**
 * Face/name/prop slot ops (201:20..24) from the Form-31 draw slots. These
 * are in-bounds SET_201 datas (0..28) and must paint when the answer-stage
 * HUD is active; with no HUD the settled native trace draws none of them.
 */
function inquiryFacePropOps(formView, view) {
  const ops = [];
  addSlotSpriteOp(ops, formView?.leftFace, { setNo: 201, dataIdx: 20 });
  addSlotSpriteOp(ops, formView?.rightFace, { setNo: 201, dataIdx: 21 });
  addSlotSpriteOp(ops, formView?.leftProp, null);
  addSlotSpriteOp(ops, formView?.rightProp, { setNo: 201, dataIdx: 24 });
  const lName = scaleRect(ROP5_INQUIRY_NATIVE_RECTS.pnlLName, view);
  const rName = scaleRect(ROP5_INQUIRY_NATIVE_RECTS.pnlRName, view);
  ops.push(spriteOp(201, 22, lName.x, lName.y));
  ops.push(spriteOp(201, 23, rName.x, rName.y));
  return ops;
}

function charImgSetOf(tables, charId) {
  if (!Number.isInteger(charId) || charId < 0) return null;
  for (const key of ['SET_05', 'SET_06']) {
    const value = sheetInt(tables, key, charId, 0x30, false);
    if (Number.isFinite(value) && value > 0 && value !== 0xffff) return value;
  }
  return null;
}

function inquiryCharacterImages(ctx2d, frame, viewModel, view, assets, tables) {
  // [w3f-inquiry] Face/nameplate art (278/279) only for explicit character
  // ids/image sets; the native zero-id trace drew no nameplates at all.
  if (viewModel?.showCharacters === false || viewModel?.showNameplates === false
    || viewModel?.showFaces === false) return 0;
  const oppCharId = Number.isInteger(viewModel?.oppCharId) ? viewModel.oppCharId : null;
  const mainCharId = Number.isInteger(viewModel?.mainCharId) ? viewModel.mainCharId : null;
  const oppImgSet = Number.isInteger(viewModel?.oppImgSet) ? viewModel.oppImgSet
    : charImgSetOf(tables, oppCharId);
  const mainImgSet = Number.isInteger(viewModel?.mainImgSet) ? viewModel.mainImgSet
    : charImgSetOf(tables, mainCharId);
  const sx = view.viewW / 960;
  const sy = view.viewH / 640;
  // [w4d-inquiry] Native Z-order across all lifecycle frames: left face
  // (278:0), right face (278:0 flipped), left name (278:1), right name.
  let painted = 0;
  if (Number.isInteger(oppImgSet)) {
    painted += paintImageRect(ctx2d, assets, oppImgSet, 0,
      { x: Math.round(-17 * sx), y: 0, w: Math.round(160 * sx), h: Math.round(72 * sy) });
  }
  if (Number.isInteger(mainImgSet)) {
    painted += paintImageRect(ctx2d, assets, mainImgSet, 0,
      { x: Math.round(817 * sx), y: 0, w: Math.round(160 * sx), h: Math.round(72 * sy) },
      { flipX: true });
  }
  if (Number.isInteger(oppImgSet)) {
    painted += paintImageRect(ctx2d, assets, oppImgSet, 1,
      { x: 0, y: 0, w: Math.round(65 * sx), h: Math.round(140 * sy) });
  }
  if (Number.isInteger(mainImgSet)) {
    painted += paintImageRect(ctx2d, assets, mainImgSet, 1,
      { x: Math.round(895 * sx), y: 0, w: Math.round(65 * sx), h: Math.round(140 * sy) });
  }
  return painted;
}

/** True while `pnlQuestBut` is pressed (frame/view-model/button lanes). */
function inquiryQuestPressed(frame, viewModel) {
  if (frame?.pressedPanel === 'pnlQuestBut' || viewModel?.pressedPanel === 'pnlQuestBut') return true;
  if (viewModel?.pressed === 'pnlQuestBut') return true;
  if (viewModel?.questPressed === true || viewModel?.pnlQuestButPressed === true) return true;
  return buttonsOf(frame).some((btn) => btn?.panel === 'pnlQuestBut' && isPressed(frame, btn));
}

function inquiryAnswerCount(viewModel) {
  if (Number.isInteger(viewModel?.count)) return Math.max(0, viewModel.count);
  const answers = Array.isArray(viewModel?.answers) ? viewModel.answers : [];
  return answers.filter((entry) => entry !== -1 && entry !== null && entry !== undefined
    && textOf(entry) !== '').length;
}

/**
 * Total elapsed tick for the Form-31 button sprites: the router
 * frame's `tick` / the view-model's `frame` / `stateFrame` /
 * `animFrame` lanes, else the caller's `fallback` bar frame. Zero
 * keeps cut 0 for the settled fixtures in the existing tests.
 */
function inquiryTickSteps(frame, viewModel, fallback) {
  // [w4c-live] Stage-relative lanes win: the native sprite counters
  // (argC) count from the state-1 entry, not from form open, so the
  // router frame tick (45 at the settled live frame) must not beat the
  // view's own stateFrame (35 ticks since SetInquiryState(1)).
  const candidates = [
    viewModel?.stateFrame, viewModel?.animFrame,
    viewModel?.frame, viewModel?.tick,
    frame?.vmView?.stateFrame, frame?.vmView?.animFrame,
    frame?.vmView?.frame, frame?.vmView?.tick,
    frame?.tick, frame?.frame,
  ];
  for (const value of candidates) {
    if (Number.isFinite(value) && Math.trunc(value) > 0) return Math.trunc(value);
  }
  return fallback;
}

/**
 * Loop cut data for a SET_201 button sprite: the mount `cutData`
 * lane first, then (only at a live tick, so tick-0 fixtures keep
 * their exact paint order) the mounted `spriteSet(201)` data.
 */
function inquiryLoopData(assets, viewModel, dataIdx, totalTick) {
  const direct = cutDataOf(assets, null, viewModel, 201, dataIdx);
  if (direct || !(totalTick > 0)) return direct;
  return spriteDataFromSet(assets, 201, dataIdx);
}

/**
 * Shipped appear-leg totals for the Form-31 button sprites
 * (`1_201.bin` triplets): `201:6`/`201:10` play appear `201:7` /
 * `201:11` (12 ticks), the rest plate `201:14` plays appear `201:15`
 * (11 ticks), each `sum(duration + 1)` of the shipped appear data.
 */
const INQUIRY_APPEAR = Object.freeze({
  6: Object.freeze({ appearDataIdx: 7, shippedTicks: 12 }),
  10: Object.freeze({ appearDataIdx: 11, shippedTicks: 12 }),
  14: Object.freeze({ appearDataIdx: 15, shippedTicks: 11 }),
});

/** Appear ticks before a button sprite idles, from the mounted appear data. */
function inquiryAppearTicks(assets, viewModel, dataIdx, totalTick) {
  const spec = INQUIRY_APPEAR[dataIdx];
  if (!spec) return 0;
  if (!(totalTick > 0)) return spec.shippedTicks;
  const data = inquiryLoopData(assets, viewModel, spec.appearDataIdx, totalTick);
  if (!Array.isArray(data?.cuts) || data.cuts.length <= 1) return spec.shippedTicks;
  return cutCycleLength(data);
}

/** Post-appear idle ticks at `totalTick` (`max(0, total - appear)`). */
function inquiryIdleTicks(assets, viewModel, dataIdx, totalTick) {
  return Math.max(0, totalTick - inquiryAppearTicks(assets, viewModel, dataIdx, totalTick));
}

function inquiryButtonOps(viewModel, frame, view, assets, state, opts = {}) {
  const { questPressed = false, tickSteps = null } = opts;
  const ops = [];
  const count = inquiryAnswerCount(viewModel);
  const cur = clampInt(viewModel?.cursor, 0, Math.max(0, count - 1), 0);
  const dx = shakeUiDx(viewModel?.shake);
  const sx = view.viewW / 960;
  const sy = view.viewH / 640;
  const tickFrame = tickSteps ?? frame;
  if (state === 4 && (viewModel?.stage === 'confirm' || opts.confirmUnderlay === true)) {
    // [w4c-live] Confirm underlay (native frame2): the 564:0 info card
    // and the right arrow still draw (arrow argC keeps counting from
    // the state-1 entry); the quest plate/caption are gone ([0x164]
    // quest-out ended into state 4 @0x17f78a).
    ops.push(spriteOp(564, 0, 409 * sx, 48 * sy));
    if (count === 0 || cur < count - 1) {
      const rData = inquiryLoopData(assets, viewModel, 10, tickFrame);
      const arrowIdle = inquiryIdleTicks(assets, viewModel, 10, tickFrame);
      ops.push(spriteOp(201, 10, (867 + dx) * sx, 518 * sy, cutIndexFor(rData, arrowIdle, true)));
    }
    return ops;
  }
  if (state !== 1 && state !== 2) return [];
  const lData = inquiryLoopData(assets, viewModel, 6, tickFrame);
  const rData = inquiryLoopData(assets, viewModel, 10, tickFrame);
  // Native Form 31 state-1 Z-order (ingame_inquiry_31 N000..N009): the
  // 564:0 header card at (409, 48) paints FIRST, then the nav arrows, then
  // the centre quest plate. Left arrow 201:6 only when cursor > 0; right
  // arrow 201:10 at (867, 518) while count is 0 or answers remain right.
  // Each looping sprite plays its appear leg first (`201:7` / `201:11` /
  // `201:15`), so at total tick 45 it idles 45 - appear ticks through
  // the genuine `1_201.bin` cut durations: `201:10` (holds
  // [31, 4, 4, 4, 4]) -> 33 idle ticks -> cut 1, and `201:14` (18 cuts,
  // duration 0) -> 34 idle ticks -> cut 16.
  ops.push(spriteOp(564, 0, 409 * sx, 48 * sy));
  if (cur > 0) {
    const leftIdle = inquiryIdleTicks(assets, viewModel, 6, tickFrame);
    ops.push(spriteOp(201, 6, (0 + dx) * sx, 518 * sy, cutIndexFor(lData, leftIdle, true)));
  }
  if (count === 0 || cur < count - 1) {
    const arrowIdle = inquiryIdleTicks(assets, viewModel, 10, tickFrame);
    ops.push(spriteOp(201, 10, (867 + dx) * sx, 518 * sy, cutIndexFor(rData, arrowIdle, true)));
  }
  // Rest plate is 201:14 at (306, 323); 201:17 is only the pressed/pulse
  // variant while pnlQuestBut is held down (stepped from the bar frame).
  // During the quest-out motion the plate plays 201:16 (12 ticks, stepped
  // from `motFrame`) instead.
  const questOut = viewModel?.mot === 'quest-out';
  const plate = questOut ? ROP5_INQUIRY_NATIVE.questOutDataIdx
    : (questPressed ? ROP5_INQUIRY_NATIVE.questPlatePressed
      : ROP5_INQUIRY_NATIVE.questPlateRest);
  const platePos = ROP5_INQUIRY_NATIVE.questPlatePos;
  const plateData = inquiryLoopData(assets, viewModel, plate, tickFrame);
  const isRest = plate === ROP5_INQUIRY_NATIVE.questPlateRest;
  const plateSteps = questOut
    ? (finiteFieldOf(viewModel, ['motFrame']) ?? 0)
    : (isRest
      ? inquiryIdleTicks(assets, viewModel, plate, tickFrame)
      : Math.max(0, Math.trunc(Number(frame)) || 0));
  ops.push(spriteOp(201, plate, platePos.x * sx, platePos.y * sy, cutIndexFor(plateData, plateSteps, true)));
  return ops;
}

function inquiryIntuitionActive(viewModel) {
  if (!viewModel || typeof viewModel !== 'object') return false;
  return [
    viewModel.intuActive,
    viewModel.intuitionActive,
    viewModel.useIntuition,
    viewModel.showIntuition,
    viewModel.intuUsed,
    viewModel.intuitionUsed,
    viewModel.intuOn,
  ].some((flag) => flag === true);
}

function inquiryCorrectQuestion(viewModel) {
  if (Number.isInteger(viewModel?.correctQuestion)) return viewModel.correctQuestion;
  if (Number.isInteger(viewModel?.correctIdx)) return viewModel.correctIdx;
  if (Number.isInteger(viewModel?.correct)) return viewModel.correct;
  return null;
}

function inquiryIntuitionAction(right, frame) {
  if (frame >= 71) return { action: right ? 6 : 9, steps: frame - 71 };
  if (frame >= 11) return { action: right ? 4 : 7, steps: frame - 11 };
  return { action: right ? 5 : 8, steps: frame };
}

/**
 * [w3f-inquiry] Intuition HUD (918 button + 1183 counter) only while
 * intuition is actually available: a positive intu count, an explicit
 * enable flag, or the legacy active-flag lane. Zero/missing intu draws none.
 */
function inquiryIntuitionEnabled(viewModel) {
  if (!viewModel || typeof viewModel !== 'object') return false;
  if (viewModel.showIntuition === false || viewModel.intuitionEnabled === false
    || viewModel.intuEnabled === false) return false;
  const intu = finiteFieldOf(viewModel, ['intu', 'intuNum', 'intuition']);
  if (intu !== null && intu > 0) return true;
  if (viewModel.intuitionEnabled === true || viewModel.intuEnabled === true) return true;
  return inquiryIntuitionActive(viewModel);
}

function inquiryIntuitionOps(viewModel, view, assets, state, frame) {
  if (state !== 1 && state !== 2) return [];
  if (!inquiryIntuitionEnabled(viewModel)) return [];
  const dx = shakeUiDx(viewModel?.shake);
  const sx = view.viewW / 960;
  const sy = view.viewH / 640;
  const ops = [spriteOp(918, 0, (811 + dx) * sx, 318 * sy,
    cutIndexFor(cutDataOf(assets, null, viewModel, 918, 0), frame, true))];
  if (!inquiryIntuitionActive(viewModel)) return ops;
  const cur = Number.isInteger(viewModel?.cur) ? viewModel.cur : viewModel?.cursor;
  const correct = inquiryCorrectQuestion(viewModel);
  const right = Number.isInteger(cur) && cur === correct;
  const frames = inquiryFrameOf(viewModel, null, ['intuitionFrame', 'intuFrame', 'stateFrame', 'animFrame', 'frame']);
  const chosen = inquiryIntuitionAction(right, frames);
  const cut = cutIndexFor(cutDataOf(assets, null, viewModel, 918, chosen.action), chosen.steps, true);
  ops.push(spriteOp(918, chosen.action, (811 + dx) * sx, 318 * sy, cut));
  return ops;
}

function inquiryAnswerBarAction(row, index, visited, cursor) {
  if (row?.pressed === true) return 1;
  if (visited[index] === true || row?.visited === true || row?.disabled === true) return 4;
  return index === cursor ? 3 : 0;
}

function inquiryAnswerBarOps(viewModel, frame, view, assets) {
  const fromButtons = buttonsOf(frame).filter((btn) => /^pnlAns_\d+$/.test(String(btn?.panel ?? '')));
  const supplied = Array.isArray(viewModel?.answerBars) ? viewModel.answerBars
    : (Array.isArray(viewModel?.ansRects) ? viewModel.ansRects : []);
  const rows = fromButtons.length > 0 ? fromButtons : supplied;
  if (rows.length === 0) return [];
  requestSets(assets, [32]);
  const visited = Array.isArray(viewModel?.visited) ? viewModel.visited : [];
  const cursor = Number.isInteger(viewModel?.cursor) ? viewModel.cursor : -1;
  const sx = view.viewW / 960;
  const sy = view.viewH / 640;
  const activeCount = Number.isInteger(viewModel?.count) ? clampInt(viewModel.count, 0, 5, 0) : rows.length;
  const ops = [];
  rows.slice(0, Math.min(5, activeCount)).forEach((row, index) => {
    const rect = buttonRect(row) ?? rectLike(row);
    if (!rect) return;
    // Native choice-row chrome plates: SET_32 has 5 datas (0 rest, 1 pressed,
    // 2 appear, 3 selected, 4 unselected) — never the OOB SET_201 29..37.
    const action = inquiryAnswerBarAction(row, index, visited, cursor);
    const cut = cutIndexFor(cutDataOf(assets, null, viewModel, 32, action),
      inquiryFrameOf(viewModel, null, ['stateFrame', 'animFrame', 'frame']), true);
    ops.push(spriteOp(32, action, rect.x * sx, rect.y * sy, cut));
  });
  return ops;
}

function inquiryShakeOps(ops, dx) {
  if (!dx) return ops;
  return ops.map((op) => {
    if (op?.kind !== 'sprite' || op.sprite?.setNo !== 201) return op;
    const dataIdx = op.sprite.dataIdx;
    const topHud = dataIdx <= 5 || dataIdx === 18 || dataIdx === 19
      || (dataIdx >= 25 && dataIdx <= 28);
    return topHud ? { ...op, x: op.x + dx } : op;
  });
}

/**
 * [w4d-inquiry] Strict native timer decomposition (DrawTimer/ETimerDraw
 * divisors 60000/1000/10 with a strict `value > div` test): exact
 * boundaries keep the larger unit in the next field — 60000 ms paints
 * `00:60:00`, 1000 ms paints centiseconds 100 (digit 10, clipped past
 * the strip), 45000 ms paints `00:45:00`. Returns six raw digit values.
 */
function inquiryTimerDigits(viewModel, formView) {
  let value = Math.max(0, Math.trunc(inquiryTimeMsOf(viewModel, formView) || 0));
  const digits = [];
  for (const div of [60000, 1000, 10]) {
    const group = value > div ? Math.floor(value / div) : 0;
    value -= group * div;
    const tens = group > 9 ? Math.floor(group / 10) : 0;
    digits.push(tens, group - tens * 10);
  }
  return digits;
}

function paintInquiryClock(ctx2d, viewModel, formView, view, assets) {
  // [w3f-inquiry] The 658 timer digits draw only while a timer is running;
  // the native zero-timer trace drew no clock at all.
  // [w4d-inquiry] Native crops (event_inquiry_lifecycle): three digit
  // pairs at x=433/481/529, y=13, 22x30 crops, 21px in-pair stride.
  if (!inquiryTimerActive(viewModel, formView)) return 0;
  const digits = inquiryTimerDigits(viewModel, formView);
  const dx = shakeUiDx(viewModel?.shake);
  const sy = view.viewH / 640;
  const sx = view.viewW / 960;
  const base = { digitW: 22, digitH: 30, srcStride: 22, stride: 21, destH: 30 };
  // [w4d-inquiry] The digits draw inside the pnlTimerNum panel clip
  // (433,13,91,30): the third pair lands past its right edge and crops.
  return withCanvasState(ctx2d, () => {
    if (typeof ctx2d.beginPath === 'function' && typeof ctx2d.rect === 'function'
      && typeof ctx2d.clip === 'function') {
      ctx2d.beginPath();
      ctx2d.rect((433 + dx) * sx, 13 * sy, 91 * sx, 30 * sy);
      ctx2d.clip();
    }
    let painted = 0;
    for (let pair = 0; pair < 3; pair += 1) {
      painted += paintDigitString(ctx2d, assets, 658, 0, digits.slice(pair * 2, pair * 2 + 2), {
        ...base, x: (433 + pair * 48 + dx) * sx, y: 13 * sy,
      });
    }
    return painted;
  });
}

function paintInquiryIntuitionCounter(ctx2d, viewModel, formView, view, assets) {
  if (!inquiryIntuitionEnabled(viewModel)) return 0;
  const intu = finiteFieldOf(viewModel, ['intu', 'intuNum', 'intuition']);
  if (intu === null || intu <= 0) return 0;
  const dx = shakeUiDx(viewModel?.shake);
  const rect = panelRectFromView(formView, 'pnlIntuNum', ROP5_INQUIRY_NATIVE_RECTS, view);
  if (!rect) return 0;
  const value = Math.trunc(intu);
  if (value <= 0) return 0;
  if (value > 99) {
    const numX = rect.x + dx + Math.floor((rect.w - 58) / 2);
    let painted = 0;
    painted += paintDigitString(ctx2d, assets, 1183, 9, '99', {
      digitW: 20, digitH: 27, srcStride: 20, stride: 18, destH: 27,
      x: numX, y: rect.y, w: 38, align: 'left',
    });
    painted += paintImageRect(ctx2d, assets, 1183, 10,
      { x: numX + 38, y: rect.y, w: 20, h: 27 });
    return painted;
  }
  return paintDigitString(ctx2d, assets, 1183, 9, String(value), {
    digitW: 20, digitH: 27, srcStride: 20, stride: 18, destH: 27,
    x: rect.x + dx, y: rect.y, w: rect.w, align: 'center',
  });
}

function questButtonLabel(tables) {
  const offset = 0x140 / 4;
  const sheet = sheetOf(tables, 'SET_39');
  if (sheet) {
    const view = sheetViewOf(sheet);
    if (view && offset >= 0 && offset < sheet.count) {
      const text = poolTextAt(tables, view.getUint32(offset * sheet.stride, true));
      if (text) return text;
    }
  }
  return '추궁하기';
}

/**
 * Caller/tree sprite ops are subject to the settled stage/HUD gates for
 * paint-owned chrome (appear ghosts, top bar, gauges, nameplates,
 * intuition) and to the shipped data ranges: valid 201:20..24 face/prop
 * ops and 201:28 paint, while OOB indices (201:29+) never survive. A
 * (0, 0) 564:0 is re-anchored to the native (409, 48) card when the
 * button lane does not already emit it; when it does, every caller
 * 564:0 is dropped so the card (painted by the HUD lane) draws once.
 * Other exact duplicates dedupe in `mergeOps`.
 */
function inquiryExtraGates(viewModel) {
  return {
    hud: inquiryHudActive(viewModel),
    gaugesOn: inquiryHudActive(viewModel) || hasExplicitGaugeCells(viewModel?.gaugeCellMot),
    intuOn: inquiryIntuitionEnabled(viewModel),
    charsOn: inquiryCharactersActive(viewModel),
    lifecycle: inquiryLifecycleActive(viewModel),
    explicitCells: hasExplicitGaugeCells(viewModel?.gaugeCellMot),
  };
}

/** [w4d-inquiry] Genuine lifecycle: appear ghosts, idle gauge cells and
 *  the 201:20..24 layout anchors never draw (only started cell motions
 *  do); the state-0 title has no bottom dialogue bar. */
function inquiryLifecycleOpBlocked(setNo, dataIdx, state, gates) {
  if (!gates.lifecycle || setNo !== 201) return false;
  if (dataIdx === 1 || dataIdx === 4) return true;
  if (dataIdx === 18 && !gates.explicitCells) return true;
  if (dataIdx >= 20 && dataIdx <= 24) return true;
  return state === 0 && dataIdx === 3;
}

function inquiryExtraOpBlocked(setNo, dataIdx, op, state, gates) {
  if (!spriteOpInBounds(op)) return true;
  if (state >= 1 && setNo === 201 && (dataIdx === 1 || dataIdx === 4)) return true;
  if (state >= 1 && setNo === 201 && dataIdx === 0 && !gates.hud) return true;
  if (setNo === 201 && dataIdx === 18 && !gates.gaugesOn) return true;
  if ((setNo === 278 || setNo === 279) && !gates.charsOn) return true;
  if (state >= 1 && setNo === 918 && !gates.intuOn) return true;
  return inquiryLifecycleOpBlocked(setNo, dataIdx, state, gates);
}

function inquiryExtraMappedOp(op, view, state, hasInfoCard, gates) {
  if (!op || op.kind !== 'sprite' || !op.sprite) return op ?? null;
  const { setNo, dataIdx } = op.sprite;
  if (setNo === 564 && dataIdx === 0) {
    if (hasInfoCard) return null;
    if (op.x === 0 && op.y === 0) {
      return { ...op, x: Math.round(409 * (view.viewW / 960)), y: Math.round(48 * (view.viewH / 640)) };
    }
  }
  return inquiryExtraOpBlocked(setNo, dataIdx, op, state, gates) ? null : op;
}

function inquiryExtraOps(ops, viewModel, view, state, hasInfoCard) {
  if (!Array.isArray(ops) || ops.length === 0) return [];
  const gates = inquiryExtraGates(viewModel);
  const out = [];
  for (const op of ops) {
    const mapped = inquiryExtraMappedOp(op, view, state, hasInfoCard, gates);
    if (mapped) out.push(mapped);
  }
  return out;
}

const INQUIRY_STATEMENT_RECT = Object.freeze({ x: 120, y: 505, w: 720, h: 90 });

/** Statement/testimony (N006): slot 0 small, left/top at (120, 505, 720, 90). */
function paintInquiryStatementText({ ctx2d, frame, viewModel, view, state, lifecycle = false, confirmUnderlay = false }) {
  const question = textOf(viewModel?.question) || textOf(viewModel?.text) || textOf(frame?.body);
  if (!question) return 0;
  // [w4d-inquiry] The genuine title stage draws the start text at centre
  // (below), never the bottom dialogue statement in state 0.
  if (state === 0 && lifecycle) return 0;
  // [w4c-live] The testimony also draws under the state-4 confirm popup
  // (native frame2); closing/done stages draw no statement text.
  if (state > 2 && !(state === 4 && (viewModel?.stage === 'confirm' || confirmUnderlay))) return 0;
  return paintSlot0Text(ctx2d, question, scaleRect(INQUIRY_STATEMENT_RECT, view), {
    align: 'left', valign: 'top', wrap: false, clip: false,
    fill: '#ffffff', outline: '#000000',
  });
}

/**
 * Centre caption (N009): ONE caption ever owns the button — the selected
 * answer in answer-choice mode, otherwise '추궁하기' — slot 0 small,
 * centred, #ffffff on #0d89b9 (native outline), in [380, 392, 201, 28]
 * (centre 480, 406).
 */
function paintInquiryQuestCaption({ ctx2d, viewModel, view, state, tables }) {
  if (state !== 1 && state !== 2) return 0;
  const rect = scaleRect(ROP5_INQUIRY_NATIVE.questTextRect, view);
  const ink = { fill: '#ffffff', outline: '#0d89b9' };
  const answer = explicitAnswerText(viewModel);
  const caption = answer && rop5InquiryAnswerChoiceActive(viewModel)
    ? answer : questButtonLabel(tables);
  return paintSlot0Text(ctx2d, caption, rect, {
    align: 'center', valign: 'middle', fill: ink.fill, outline: ink.outline,
  });
}

/**
 * The `#271748` full-screen scrim is the title/verdict flash fade only:
 * it paints in `state === 0` (intro/title stage) or on an explicit
 * `viewModel.verdictFlash` lane, and NEVER in normal `state === 1` idle
 * questioning — the native `ingame_inquiry_31` settled frame (state 1,
 * tick 45) draws no `#271748` rect at all, even with a live
 * `frame`/`animFrame` tick. A percent-valued `verdictFlash` (1..100)
 * counts as the explicit lane; the COLOUR word `0xff271748` does not.
 */
function inquiryTitleScrimAllowed(viewModel, formView, state) {
  if (viewModel?.verdictFlash === true) return true;
  const flash = viewModel?.verdictFlash;
  if (Number.isFinite(flash) && flash > 0 && flash <= 100) return true;
  if (viewModel?.stage === 'title' || formView?.stage === 'title') return true;
  const resolved = Number.isInteger(state) ? state : inquiryStateOf(viewModel, formView);
  return resolved === 0;
}

function inquiryTitleScrim(ctx2d, viewModel, view, formView = null, state = null) {
  if (!inquiryTitleScrimAllowed(viewModel, formView, state)) return 0;
  const frame = inquiryFrameOf(viewModel, null, ['titleFrame', 'stateFrame', 'animFrame', 'frame']);
  let pct = Math.min(50, Math.max(0, frame * 5));
  if (pct <= 0 && viewModel?.verdictFlash === true) pct = 50;
  if (pct <= 0 && Number.isFinite(viewModel?.verdictFlash)
    && viewModel.verdictFlash > 0 && viewModel.verdictFlash <= 100) {
    pct = Math.min(50, viewModel.verdictFlash);
  }
  if (pct <= 0) return 0;
  const alpha = pct / 100;
  return paintFullscreen(
    ctx2d, view,
    `rgba(${INQUIRY_TITLE_SCRIM.r}, ${INQUIRY_TITLE_SCRIM.g}, ${INQUIRY_TITLE_SCRIM.b}, ${alpha})`,
  );
}

function isInquiryInfoCardOp(op) {
  return op?.sprite?.setNo === 564 && op.sprite?.dataIdx === 0;
}

function isInquiryQuestPlateOp(op) {
  return op?.sprite?.setNo === 201
    && (op.sprite.dataIdx === ROP5_INQUIRY_NATIVE.questPlateRest
      || op.sprite.dataIdx === ROP5_INQUIRY_NATIVE.questPlatePressed
      || op.sprite.dataIdx === ROP5_INQUIRY_NATIVE.questOutDataIdx);
}

function isInquiryTopBarOp(op) {
  return op?.sprite?.setNo === 201 && (op.sprite.dataIdx === 0 || op.sprite.dataIdx === 2);
}

function isInquiryBottomBarOp(op) {
  return op?.sprite?.setNo === 201 && op.sprite.dataIdx === 3;
}

/**
 * [w4d-inquiry] State-0 intro plates (SET_67): the tiled band 67:6 at
 * (-159, 140), the hairline 67:0 at (0, 289) and the centre plate 67:15
 * at (406, 234). Native appear lengths differ per plate (shipped
 * `1_67.bin` cycles): the band plays appear 67:7 for 9 ticks, the centre
 * plate plays appear 67:16 for 10 ticks, and the hairline rest plate
 * 67:0 (1 cut) draws from the first tick — 67:1 never draws on Form 31.
 */
function inquiryStartPlatesOps(viewModel, view, assets, frame) {
  const items = [
    [frame < 9 ? 7 : 6, -159, 140],
    [0, 0, 289],
    [frame < 10 ? 16 : 15, 406, 234],
  ];
  const sx = view.viewW / 960;
  const sy = view.viewH / 640;
  return items.map(([dataIdx, x, y]) => spriteOp(
    67, dataIdx, x * sx, y * sy,
    cutIndexFor(cutDataOf(assets, null, viewModel, 67, dataIdx), frame, true),
  ));
}

/** State-0 centre title text (`pnlStart_Text` 0,291,960,100, centred). */
function paintInquiryStartText({ ctx2d, viewModel, view, formView }) {
  const text = textOf(viewModel?.startText) || textOf(viewModel?.titleText)
    || textOf(viewModel?.question) || textOf(viewModel?.text);
  if (!text) return 0;
  const rect = panelRectFromView(formView, 'pnlStart_Text', ROP5_INQUIRY_NATIVE_RECTS, view)
    ?? scaleRect({ x: 0, y: 291, w: 960, h: 100 }, view);
  return paintSlot0Text(ctx2d, text, rect, {
    align: 'center', valign: 'top', clip: true,
    fill: '#ffffff', outline: '#000000',
  });
}

function paintInquiryLive(ctx2d, frame, viewModel, view, assets) {
  requestSets(assets, ROP5_INQUIRY_REQUIRED_SETS);
  requestImageSafe(assets, 658, 0);
  requestImageSafe(assets, 1183, 9);
  requestImageSafe(assets, 1183, 10);
  const tables = tablesOf(frame, viewModel, assets);
  const source = formSourceOf(frame, assets);
  const formView = safeInquiryView(source.form, viewModel, view);
  const lifecycle = inquiryLifecycleActive(viewModel, formView);
  const confirmUnderlay = inquiryConfirmUnderlay(frame, viewModel, formView);
  const mappedState = inquiryStateOf(viewModel, formView);
  const state = confirmUnderlay && mappedState < 4 ? 4 : mappedState;
  const barFrame = inquiryFrameOf(viewModel, formView, ['stateFrame', 'animFrame', 'frame', 'tick']);
  const controlled = new Set([67]);
  const shakeDx = shakeUiDx(viewModel?.shake);
  const buttonOps = inquiryButtonOps(viewModel, barFrame, view, assets, state, {
    questPressed: inquiryQuestPressed(frame, viewModel),
    tickSteps: inquiryTickSteps(frame, viewModel, barFrame),
    confirmUnderlay,
  });
  const hasInfoCard = buttonOps.some((op) => op?.sprite?.setNo === 564 && op.sprite?.dataIdx === 0);
  const frameOps = Array.isArray(frame?.spriteOps) ? frame.spriteOps : [];
  const extra = [
    inquiryShakeOps(filterOps(inquiryExtraOps(source.treeOps, viewModel, view, state, hasInfoCard), controlled), shakeDx),
    inquiryShakeOps(filterOps(inquiryExtraOps(frameOps, viewModel, view, state, hasInfoCard), controlled), shakeDx),
  ];
  // [w4d-inquiry] In the genuine lifecycle the 201:20..24 anchors never
  // draw (the 278 faces own those panels); legacy views keep them.
  const facePropOps = !lifecycle && (state === 1 || state === 2) && inquiryHudActive(viewModel, formView)
    ? inquiryFacePropOps(formView, view) : [];
  const ops = mergeOps(...extra,
    inquiryTopBarOps(viewModel, view, assets, state, barFrame, { formView, lifecycle, confirmUnderlay }),
    inquiryGaugeOps(formView, viewModel, view, assets, state),
    buttonOps,
    inquiryIntuitionOps(viewModel, view, assets, state, barFrame),
    inquiryAnswerBarOps(viewModel, frame, view, assets),
    facePropOps);
  // Gated inside `inquiryTitleScrim`: state 0 / title / verdictFlash only,
  // never the settled state-1 idle questioning frame.
  let painted = inquiryTitleScrim(ctx2d, viewModel, view, formView, state);
  if (lifecycle) {
    return painted + paintInquiryLifecycleOrder({
      ctx2d, frame, viewModel, formView, view, assets, tables, state, barFrame, ops, confirmUnderlay,
    });
  }
  // Native Z-order: 564:0 first, then band/arrows, statement text, the
  // 201:14 plate, then the caption. Partition the deduped ops so the
  // plate paints between the two texts without duplicating any op.
  const infoOps = ops.filter(isInquiryInfoCardOp);
  const plateOps = ops.filter(isInquiryQuestPlateOp);
  const stageOps = [...infoOps,
    ...ops.filter((op) => !isInquiryInfoCardOp(op) && !isInquiryQuestPlateOp(op))];
  painted += paintOps(ctx2d, stageOps, view, assets);
  painted += paintInquiryStatementText({ ctx2d, frame, viewModel, view, state });
  painted += paintOps(ctx2d, plateOps, view, assets);
  painted += inquiryCharacterImages(ctx2d, frame, viewModel, view, assets, tables);
  painted += paintInquiryClock(ctx2d, viewModel, formView, view, assets);
  painted += paintInquiryIntuitionCounter(ctx2d, viewModel, formView, view, assets);
  painted += paintInquiryQuestCaption({ ctx2d, viewModel, view, state, tables });
  return painted;
}

/**
 * [w4d-inquiry] Genuine StartInquiry Z-order (event_inquiry_lifecycle):
 * top bar 201:0, 658 timer digits, 278 faces/names, 564:0 info card,
 * bottom bar 201:3, arrows, statement text, 201:14 plate, caption.
 * State 0 swaps the middle for the SET_67 intro plates + start text;
 * the state-4 confirm underlay drops plate and caption.
 */
function paintInquiryLifecycleOrder(args) {
  const { ctx2d, frame, viewModel, formView, view, assets, tables, state, barFrame, ops, confirmUnderlay } = args;
  const infoOps = ops.filter(isInquiryInfoCardOp);
  const plateOps = ops.filter(isInquiryQuestPlateOp);
  const topOps = ops.filter(isInquiryTopBarOp);
  const bottomOps = ops.filter(isInquiryBottomBarOp);
  const otherOps = ops.filter((op) => !isInquiryInfoCardOp(op) && !isInquiryQuestPlateOp(op)
    && !isInquiryTopBarOp(op) && !isInquiryBottomBarOp(op));
  let painted = paintOps(ctx2d, topOps, view, assets);
  painted += paintInquiryClock(ctx2d, viewModel, formView, view, assets);
  painted += inquiryCharacterImages(ctx2d, frame, viewModel, view, assets, tables);
  painted += paintOps(ctx2d, infoOps, view, assets);
  painted += paintOps(ctx2d, bottomOps, view, assets);
  painted += paintOps(ctx2d, otherOps, view, assets);
  if (state === 0) {
    painted += paintOps(ctx2d, inquiryStartPlatesOps(viewModel, view, assets, barFrame), view, assets);
    painted += paintInquiryStartText({ ctx2d, viewModel, view, formView });
  } else {
    painted += paintInquiryStatementText({
      ctx2d, frame, viewModel, view, state, lifecycle: true, confirmUnderlay,
    });
    painted += paintOps(ctx2d, plateOps, view, assets);
  }
  painted += paintInquiryIntuitionCounter(ctx2d, viewModel, formView, view, assets);
  painted += paintInquiryQuestCaption({ ctx2d, viewModel, view, state, tables });
  return painted;
}

function inquiryButtonLabel(btn, viewModel) {
  if (btn?.panel === 'pnlQuestBut') {
    // Same no-overlap rule as the live painter: the selected answer in
    // answer-choice mode, otherwise the native quest caption.
    const answer = explicitAnswerText(viewModel);
    return answer && rop5InquiryAnswerChoiceActive(viewModel) ? answer : '추궁하기';
  }
  return INQUIRY_LABELS[btn?.panel] ?? '';
}

function paintInquiryFallback(ctx2d, frame, viewModel, view) {
  let painted = inquiryTitleScrim(ctx2d, viewModel, view);
  const bar = { x: 204, y: 6, w: Math.max(240, view.viewW - 408), h: 48 };
  painted += paintPlate(ctx2d, bar, { fill: 'rgba(10, 14, 20, 0.95)', stroke: FALLBACK_GOLD, lineWidth: 1 });
  const clockW = 104;
  const gap = 10;
  const gaugeW = Math.max(60, Math.floor((bar.w - 32 - clockW - 2 * gap) / 2));
  const gaugeY = bar.y + Math.round((bar.h - 18) / 2);
  const leftLit = clampInt(viewModel?.gauges?.[0], 0, 10, 10);
  const rightLit = clampInt(viewModel?.gauges?.[1], 0, 10, 10);
  painted += paintFallbackGauge(ctx2d, { x: bar.x + 16, y: gaugeY, w: gaugeW, h: 18 }, leftLit, '#4fc3e8', 'rgba(255,255,255,0.12)');
  painted += paintFallbackGauge(ctx2d, { x: bar.x + bar.w - 16 - gaugeW, y: gaugeY, w: gaugeW, h: 18 }, rightLit, '#e5564d', 'rgba(255,255,255,0.12)');
  const clockX = Math.round(bar.x + bar.w / 2 - clockW / 2);
  const capsule = { x: clockX, y: bar.y + 10, w: clockW, h: bar.h - 20 };
  painted += paintPlate(ctx2d, capsule, { fill: 'rgba(42, 31, 14, 0.96)', stroke: FALLBACK_GOLD, lineWidth: 1 });
  painted += paintSlot0Text(ctx2d, formatClock(inquiryTimeMsOf(viewModel, null)), capsule, { align: 'center' });
  const banner = {
    x: Math.round(view.viewW * 0.12),
    y: Math.max(84, view.viewH - 196),
    w: Math.round(view.viewW * 0.76),
    h: 96,
  };
  painted += paintPlate(ctx2d, banner, { fill: FALLBACK_GLASS, stroke: FALLBACK_GOLD, lineWidth: 1 });
  painted += paintSlot0Text(
    ctx2d,
    textOf(viewModel?.question) || textOf(frame?.body),
    banner,
    { align: 'center', wrap: true, maxLines: 3, clip: true },
  );
  for (const btn of buttonsOf(frame)) {
    if (isAllTouch(btn)) continue;
    const label = inquiryButtonLabel(btn, viewModel);
    if (!label) continue;
    painted += paintFallbackButton(ctx2d, btn, label, isPressed(frame, btn));
  }
  return painted;
}

/**
 * Paint the Inquiry form (Form 31): native Form 31 / SET_201 / SET_67
 * sprites, gauge cells, faces/properties, Slot 0 text, flash and shake when
 * live assets are present; safe headless fallback without a sprite loader.
 * @param {any} ctx2d
 * @param {any} frame router paint frame (`vmView`, `buttons`, `spriteOps`)
 * @param {any} plan `{ viewW, viewH }` live-surface plan
 * @param {any} assets scene assets adapter, or null for headless fallback
 * @returns {number} painted fill/stroke/text count
 */
/** Caller form-scope setter (`frame.onFormScope` / `plan.onFormScope`),
 *  falling back to the recording context's `setActiveForm` seam; `prev` is
 *  the scope recorded before this paint (restored after, so a modal popup
 *  painted next keeps its own form id). */
function inquiryScopeSetter(ctx2d, frame, plan) {
  const setScope = frame?.onFormScope ?? plan?.onFormScope ?? null;
  const apply = setScope ?? (typeof ctx2d?.setActiveForm === 'function'
    ? (id) => ctx2d.setActiveForm(id)
    : null);
  const prev = typeof ctx2d?.getActiveForm === 'function' ? ctx2d.getActiveForm() : null;
  return { apply, prev };
}

export function paintRoP5Inquiry(ctx2d, frame, plan, assets) {
  if (!ctx2d || !frame) return 0;
  const view = viewSize(frame, plan);
  const viewModel = frame.vmView ?? {};
  // [w4d-inquiry] Form 31 ops carry form 31 even under the Form 8 confirm
  // popup (bottom-to-top stack): scope the recorder before painting.
  const { apply, prev } = inquiryScopeSetter(ctx2d, frame, plan);
  apply?.(Number.isInteger(frame.formId) ? frame.formId : 31);
  const painted = !hasLiveAssets(assets)
    ? paintInquiryFallback(ctx2d, frame, viewModel, view)
    : paintInquiryLive(ctx2d, frame, viewModel, view, assets);
  if (prev !== null && prev !== undefined) apply?.(prev);
  return painted;
}

/* ---------------- Form 34 Subs (1_33.bin) ---------------- */

function safeSubsView(form, viewModel, view) {
  try {
    return rop5SubsFormView(form, viewModel, view.viewW, view.viewH);
  } catch {
    /* expected: a malformed form fixture falls back to the canonical seeds */
    return rop5SubsFormView(null, viewModel, view.viewW, view.viewH);
  }
}

function subsStateOf(viewModel, formView) {
  const explicit = Number.isInteger(viewModel?.state) && viewModel.state > 0 ? viewModel.state
    : (Number.isInteger(formView?.state) && formView.state > 0 ? formView.state : null);
  const stage = viewModel?.stage ?? formView?.stage;
  const mapped = stage === 'film'
    ? (viewModel?.correct === true ? 7 : 8)
    : SUBS_STATE[stage];
  if (!Number.isInteger(mapped)) return explicit ?? 1;
  return explicit === null ? mapped : Math.max(explicit, mapped);
}

function subsIndex(viewModel) {
  return Number.isInteger(viewModel?.idx) && viewModel.idx >= 0 ? viewModel.idx : -1;
}

function subsFilmSetNo(viewModel, tables) {
  if (Number.isInteger(viewModel?.filmSetNo) && viewModel.filmSetNo >= 0) return viewModel.filmSetNo;
  const value = sheetInt(tables, 'SET_24', subsIndex(viewModel), 0, false);
  return Number.isFinite(value) && value > 0 && value !== 0xffff ? value : null;
}

function subsStateFrame(viewModel, formView, state) {
  if (state === 5) {
    const timer = Number.isFinite(viewModel?.verdictTimer) ? viewModel.verdictTimer : 100;
    return Math.max(0, Math.floor((100 - timer) / 10));
  }
  if (state === 6) return clampInt(viewModel?.zoom, 0, 10, 0);
  if (state === 7 || state === 8) {
    const film = Number.isFinite(viewModel?.film) ? viewModel.film : 100;
    return Math.max(0, Math.floor((100 - film) / 10));
  }
  return finiteFieldOf(viewModel, ['stateFrame', 'animFrame', 'frame', 'tick'])
    ?? finiteFieldOf(formView, ['stateFrame', 'animFrame'])
    ?? 0;
}

function subsFilmActionOf(viewModel, state, assets, filmSet, frame) {
  const mot = Number.isInteger(viewModel?.filmMot) ? viewModel.filmMot : 0;
  const base = Number.isInteger(viewModel?.filmAction) ? viewModel.filmAction : (mot > 0 ? mot + 1 : 1);
  switch (state) {
    case 1:
      return { action: 0, cut: 0 };
    case 2: {
      // [w6a-subs] The reel state plays the film (299:0) on its draw
      // clock: the sprite counter advances once per Draw (first reel
      // draw cut 0, second cut 1), and the rest cut (data 1) takes
      // over only at cycle end. Views without a film clock keep the
      // tick-frame hold.
      const data = cutDataOf(assets, null, viewModel, filmSet, 0);
      const clock = viewModel?.filmClock;
      if (clock && Number.isInteger(clock.draws)) {
        const elapsed = Math.max(0, clock.draws - 1);
        if (cutEnded(data, elapsed)) return { action: 1, cut: 0 };
        return { action: 0, cut: cutIndexFor(data, elapsed, true) };
      }
      if (cutEnded(data, frame)) return { action: 1, cut: 0 };
      return { action: 0, cut: 0 };
    }
    case 3: {
      const start = mot > 0 ? mot : 0;
      const data = cutDataOf(assets, null, viewModel, filmSet, start);
      if (cutEnded(data, frame)) return { action: start + 1, cut: 0 };
      return { action: start, cut: cutIndexFor(data, frame, true) };
    }
    case 7:
    case 8: {
      const next = base + 1;
      const data = cutDataOf(assets, null, viewModel, filmSet, next);
      if (cutEnded(data, frame)) {
        const hold = base + 2;
        return { action: hold, cut: cutIndexFor(cutDataOf(assets, null, viewModel, filmSet, hold), frame - cutCycleLength(data), true) };
      }
      return { action: next, cut: cutIndexFor(data, frame, true) };
    }
    default: {
      const data = cutDataOf(assets, null, viewModel, filmSet, base);
      return { action: base, cut: cutIndexFor(data, frame, true) };
    }
  }
}

function subsFightDamage(viewModel, explicit) {
  if (Number.isFinite(explicit)) return Math.max(0, Math.trunc(explicit));
  const meter = clampInt(viewModel?.meter, 0, 10, 10);
  return Math.max(0, 10 - meter);
}

function subsFightActive(viewModel, explicit, damage, shake) {
  if (viewModel?.fightActive === true || viewModel?.fight === true || viewModel?.drawFight === true) return true;
  if (damage > 0 || shake > 0) return true;
  return Boolean(explicit && explicit !== false && explicit !== 0);
}

function subsFightStep(viewModel, explicit, active) {
  const raw = Number.isFinite(explicit?.step) ? Math.trunc(explicit.step) : -1;
  if (raw > 0 || !active) return raw;
  const meter = clampInt(viewModel?.meter, 0, 10, 10);
  return meter <= 9 ? ((11 - meter) >> 1) & 0xff : 1;
}

function subsFightOf(viewModel) {
  const explicit = viewModel?.subsDamage;
  const damage = subsFightDamage(viewModel, explicit);
  const shake = clampInt(explicit?.shake ?? viewModel?.shake, 0, 8, 0);
  const active = subsFightActive(viewModel, explicit, damage, shake);
  const step = subsFightStep(viewModel, explicit, active);
  const flash = Number.isFinite(explicit?.flashAlpha) ? explicit.flashAlpha
    : (ROP5_FIGHT_FLASH_ALPHA[shake] ?? 0);
  return { active, step: Math.max(1, Math.min(5, step)), shake, flash };
}

function subsFilmOps(viewModel, formView, view, assets, tables, state) {
  const filmSet = subsFilmSetNo(viewModel, tables);
  if (!Number.isInteger(filmSet)) return [];
  // One film-sprite NextCut per drawn frame (see the reel lane).
  const clock = viewModel?.filmClock;
  if (clock && Number.isInteger(clock.draws)) clock.draws += 1;
  requestSets(assets, [filmSet]);
  const frame = subsStateFrame(viewModel, formView, state);
  const film = subsFilmActionOf(viewModel, state, assets, filmSet, frame);
  const fight = subsFightOf(viewModel);
  const dy = ROP5_FIGHT_SHAKE_Y[fight.shake] ?? 0;
  const sx = view.viewW / 960;
  const sy = view.viewH / 640;
  return [spriteOp(filmSet, film.action, 480 * sx, (320 + dy) * sy, film.cut)];
}

function subsDangerOps(viewModel, view, assets) {
  const fight = subsFightOf(viewModel);
  if (!fight.active || fight.step <= 0) return [];
  const sx = view.viewW / 960;
  const sy = view.viewH / 640;
  const at = [[0, 0], [view.viewW, 0], [0, view.viewH], [view.viewW, view.viewH]];
  const frame = finiteFieldOf(viewModel, ['fightFrame', 'animFrame', 'stateFrame', 'frame']) ?? 0;
  return at.map(([x, y], i) => {
    const action = (fight.step - 1) * 4 + i;
    const cut = cutIndexFor(cutDataOf(assets, null, viewModel, 300, action), frame, true);
    return spriteOp(300, action, x * sx, y * sy, cut);
  });
}

function subsClueArtOf(viewModel, tables) {
  const idx = subsIndex(viewModel);
  let imgSet = Number.isInteger(viewModel?.clueImgSet) && viewModel.clueImgSet > 0 ? viewModel.clueImgSet : null;
  let count = Number.isInteger(viewModel?.clueCount) ? clampInt(viewModel.clueCount, 0, 5, 0) : null;
  if (imgSet === null) {
    const value = sheetInt(tables, 'SET_25', idx, 0, false);
    if (Number.isFinite(value) && value > 0 && value !== 0xffff) imgSet = value;
  }
  if (count === null) {
    const value = sheetInt(tables, 'SET_25', idx, 2, false);
    count = Number.isFinite(value) && value >= 0 ? clampInt(value, 0, 5, 0) : 5;
  }
  return { imgSet, count: count ?? 5 };
}

function subsPointOf(viewModel, tables, idx, col) {
  const px = finiteFieldOf(viewModel, ['pointX', 'zoomPointX']);
  const py = finiteFieldOf(viewModel, ['pointY', 'zoomPointY']);
  if (px !== null && py !== null) return { x: px, y: py };
  const points = Array.isArray(viewModel?.points) ? viewModel.points[col] : null;
  if (points && Number.isFinite(points.x) && Number.isFinite(points.y)) return { x: points.x, y: points.y };
  const sheet = sheetOf(tables, 'SET_24');
  const data = sheetViewOf(sheet);
  if (!data || !Number.isInteger(idx) || idx < 0 || idx >= sheet.count) return { x: 0, y: 0 };
  const row = idx * sheet.stride;
  const promptPoint = {
    x: data.getInt16(row + 12 + col * 4, true),
    y: data.getInt16(row + 14 + col * 4, true),
  };
  if (sheet.stride < 64) return promptPoint;
  const nativePoint = {
    x: data.getInt16(row + 8 + col * 12, true),
    y: data.getInt16(row + 12 + col * 12, true),
  };
  const nativeEmpty = (nativePoint.x === 0 && nativePoint.y === 0)
    || (nativePoint.x === -1 && nativePoint.y === -1);
  return nativeEmpty ? promptPoint : nativePoint;
}

function subsClueSlotCenters(view, count) {
  const startX = 480 - Math.trunc((130 * count + 5 * (count - 1)) / 2);
  const centers = [];
  for (let col = 0; col < count; col += 1) centers.push(startX + col * 135 + 65);
  return centers;
}

function subsClueSlotAlpha(state, col, selected, viewModel) {
  if (state === 5 && col === selected) {
    const timer = Number.isFinite(viewModel?.verdictTimer) ? viewModel.verdictTimer : 100;
    return Math.max(0, Math.min(1, timer / 100));
  }
  return 1;
}

function paintSubsClueSlot({ ctx2d, assets, imgSet, col, cx, cy, alpha }) {
  if (!Number.isInteger(imgSet) || alpha <= 0) return 0;
  requestImageSafe(assets, imgSet, 2 * col + 1);
  requestImageSafe(assets, imgSet, 2 * col);
  let painted = paintImageCentered({ ctx2d, assets, setNo: imgSet, imgNo: 2 * col + 1, cx, cy, alpha });
  painted += paintImageCentered({ ctx2d, assets, setNo: imgSet, imgNo: 2 * col, cx, cy, alpha });
  return painted;
}

function subsZoomTarget(viewModel, tables, idx, selected, view) {
  const point = subsPointOf(viewModel, tables, idx, selected);
  return {
    x: view.viewW / 2 + point.x,
    y: view.viewH / 2 + point.y,
  };
}

function paintSubsClueImages({ ctx2d, viewModel, formView, view, assets, tables, state }) {
  const { imgSet, count } = subsClueArtOf(viewModel, tables);
  if (!Number.isInteger(imgSet) || count <= 0) return 0;
  const selected = clampInt(viewModel?.selected ?? formView?.selected, 0, Math.max(0, count - 1), 0);
  const centers = subsClueSlotCenters(view, count);
  const sx = view.viewW / 960;
  const sy = view.viewH / 640;
  let painted = 0;
  if (state === 4 || state === 5) {
    for (let col = 0; col < count; col += 1) {
      const alpha = subsClueSlotAlpha(state, col, selected, viewModel);
      painted += paintSubsClueSlot({
        ctx2d, assets, imgSet, col, cx: centers[col] * sx, cy: 490 * sy, alpha,
      });
    }
    return painted;
  }
  if (state !== 6 && state !== 7 && state !== 8 && state !== 11) return 0;
  const target = subsZoomTarget(viewModel, tables, subsIndex(viewModel), selected, view);
  let cx = target.x;
  let cy = target.y;
  let alpha = 1;
  if (state === 6) {
    const progress = clampInt(viewModel?.zoom, 0, 9, 0) / 9;
    cx = centers[selected] * sx + (target.x - centers[selected] * sx) * progress;
    cy = 490 * sy + (target.y - 490 * sy) * progress;
  } else if (state === 7 || state === 8) {
    const film = Number.isFinite(viewModel?.film) ? viewModel.film : 100;
    alpha = Math.max(0, Math.min(1, film / 100));
  }
  painted += paintSubsClueSlot({ ctx2d, assets, imgSet, col: selected, cx, cy, alpha });
  return painted;
}

function subsSet297Ops(viewModel, formView, view, assets, state, frame) {
  const sx = view.viewW / 960;
  const sy = view.viewH / 640;
  const x = -267 * sx;
  const y = 557 * sy;
  if (state === 5) {
    return [spriteOp(297, 2, x, y, cutIndexFor(cutDataOf(assets, null, viewModel, 297, 2), frame, true))];
  }
  if (state !== 4) return [];
  const raw = finiteFieldOf(viewModel, ['answerFrame', 'stateFrame', 'animFrame', 'frame']);
  const answerFrame = raw ?? 9;
  const action = answerFrame < 9 ? 1 : 0;
  const cut = action === 1 ? cutIndexFor(cutDataOf(assets, null, viewModel, 297, 1), answerFrame, true) : 0;
  return [spriteOp(297, action, x, y, cut)];
}

function subsSet564Ops(viewModel, view, assets, state, frame) {
  const sx = view.viewW / 960;
  const sy = view.viewH / 640;
  // The title stage draws no 564 card (that is the Inquiry header art);
  // the reel state (S2) carries film only, no 564 card either.
  if (state === 1 || state === 2) return [];
  if (state === 5) {
    return [spriteOp(564, 2, 409 * sx, 2 * sy,
      cutIndexFor(cutDataOf(assets, null, viewModel, 564, 2), frame, true))];
  }
  if (state === 6 || state === 7 || state === 8 || state === 11) return [];
  return [spriteOp(564, 0, 409 * sx, 2 * sy)];
}

function subsBannerPhase(viewModel) {
  const phase = viewModel?.phase;
  if (phase === 'out' || phase === 'outro' || phase === 'close' || phase === 'title-out') return 'out';
  if (phase === 'loop' || phase === 'hold') return 'loop';
  return 'mot';
}

function subsSet67Ops(viewModel, view, assets, state, frame) {
  const sx = view.viewW / 960;
  const sy = view.viewH / 640;
  const ops = [];
  const add = (dataIdx, nx, ny, steps, loop) => {
    const cut = cutIndexFor(cutDataOf(assets, null, viewModel, 67, dataIdx), steps, loop);
    ops.push(spriteOp(67, dataIdx, nx * sx, ny * sy, cut));
  };
  if (state === 1) {
    const out = viewModel?.phase === 'out' || viewModel?.phase === 'title-out'
      || viewModel?.mot === 'title-out' || viewModel?.titleOut === true;
    if (out) {
      add(8, -159, 140, frame, true);
      add(2, 0, 289, frame, true);
      add(20, 406, 234, frame, true);
      return ops;
    }
    // [w6a-subs] Genuine 1_67.bin appear cycles: the band appear 67:7
    // runs 9 ticks, after which the rest 67:6 paints; the hairline is
    // the 1-cut rest 67:0 from the first tick (67:1 never draws here,
    // mirroring the Inquiry title rig); the centre plate swaps to its
    // rest 67:18 on the same tick-10 settled frame
    // (`event_insight_22_and_subs_34` tick 80).
    add(frame < 9 ? 7 : 6, -159, 140, frame, true);
    add(0, 0, 289, frame, true);
    add(frame < 9 ? 19 : 18, 406, 232, frame, true);
    // The 18/19 plate origin is (406,232); its art lands at y=234 under
    // the native panel clip [406,234,149,54].
    const plate = ops[ops.length - 1];
    if (plate) plate.clip = { x: Math.round(406 * sx), y: Math.round(234 * sy), w: Math.round(149 * sx), h: Math.round(54 * sy) };
    return ops;
  }
  if (state === 12) {
    const phase = subsBannerPhase(viewModel);
    if (phase === 'out') add(11, -59, -41, frame, true);
    else if (phase === 'loop' || frame >= 45) add(9, -59, -41, 0, true);
    else add(10, -59, -41, frame, true);
    return ops;
  }
  if (state === 13) {
    const phase = subsBannerPhase(viewModel);
    if (phase === 'out') add(14, 371, 245, frame, true);
    else if (phase === 'loop' || frame >= 35) add(12, 371, 245, 0, true);
    else add(13, 371, 245, frame, true);
  }
  return ops;
}

function subsFlashOverlay(ctx2d, viewModel, view) {
  const fight = subsFightOf(viewModel);
  const alpha = Number.isFinite(fight.flash) && fight.flash > 1 ? fight.flash / 100 : fight.flash;
  if (!(alpha > 0)) return 0;
  return paintFullscreen(ctx2d, view, '#ff0000', Math.min(1, alpha));
}

function subsScrim(ctx2d, viewModel, view, state) {
  // [w6a-subs] The 60% dim rect (alpha 153) leads both the title (S1)
  // and reel (S2) frames (`event_insight_22_and_subs_34` ticks 80/95/110).
  if (state === 1 || state === 2) return paintFullscreen(ctx2d, view, 'rgba(0, 0, 0, 0.60)');
  if (state === 12 || state === 13) return paintFullscreen(ctx2d, view, 'rgba(0, 0, 0, 0.80)');
  return 0;
}

function subsQuestionText(viewModel, frame, tables) {
  const direct = textOf(viewModel?.question) || textOf(viewModel?.text) || textOf(frame?.body);
  if (direct) return direct;
  const offset = sheetU32(tables, 'SET_24', subsIndex(viewModel), 8);
  const text = Number.isFinite(offset) ? poolTextAt(tables, offset) : '';
  return /\.mp3$/i.test(text) ? '' : text;
}

function paintSubsLiveText({ ctx2d, frame, viewModel, formView, view, state, bannerFrame, tables }) {
  let painted = 0;
  if (state === 4) {
    const text = subsQuestionText(viewModel, frame, tables);
    if (text) {
      painted += paintSlot1Text(ctx2d, text, {
        x: 0, y: Math.round(586 * (view.viewH / 640)),
        w: view.viewW, h: 24,
      }, { align: 'center' });
    }
  }
  if (state === 1) {
    const text = textOf(viewModel?.text) || textOf(viewModel?.question) || textOf(frame?.body);
    if (text) {
      // Title text sits at a fixed 10% dim over the film (alpha 26) with
      // a TOP anchor (native align 10) at the panel top y=291.
      const alpha = 26 / 255;
      const rect = panelRectFromView(formView, 'pnlStart_Text', ROP5_SUBS_NATIVE_RECTS, view)
        ?? scaleRect({ x: 0, y: 291, w: 960, h: 100 }, view);
      painted += paintSlot0Text(ctx2d, text, rect, { align: 'center', alpha, valign: 'top' });
    }
  }
  return painted;
}

function paintSubsLive(ctx2d, frame, viewModel, view, assets) {
  requestSets(assets, ROP5_SUBS_REQUIRED_SETS);
  const tables = tablesOf(frame, viewModel, assets);
  const source = formSourceOf(frame, assets);
  const formView = safeSubsView(source.form, viewModel, view);
  const state = subsStateOf(viewModel, formView);
  const frameCount = subsStateFrame(viewModel, formView, state);
  const controlled = new Set([67, 201, 297, 300, 564]);
  const extra = [
    filterOps(source.treeOps, controlled),
    filterOps(Array.isArray(frame?.spriteOps) ? frame.spriteOps : [], controlled),
  ];
  const background = mergeOps(...extra, subsFilmOps(viewModel, formView, view, assets, tables, state));
  // The native dim rect is the first op (under the film mosaic).
  let painted = subsScrim(ctx2d, viewModel, view, state);
  painted += paintOps(ctx2d, background, view, assets);
  const foreground = mergeOps(
    subsSet67Ops(viewModel, view, assets, state, frameCount),
    subsSet297Ops(viewModel, formView, view, assets, state, frameCount),
    subsSet564Ops(viewModel, view, assets, state, frameCount),
    subsDangerOps(viewModel, view, assets),
  );
  painted += paintOps(ctx2d, foreground, view, assets);
  painted += paintSubsClueImages({ ctx2d, viewModel, formView, view, assets, tables, state });
  painted += subsFlashOverlay(ctx2d, viewModel, view);
  painted += paintSubsLiveText({
    ctx2d, frame, viewModel, formView, view, state, bannerFrame: frameCount, tables,
  });
  return painted;
}

function isClueButton(btn) {
  if (btn?.kind === 'clue') return true;
  return /^pnlClue_\d+$/.test(String(btn?.panel ?? ''));
}

function clueIndexOf(btn, fallback) {
  if (Number.isInteger(btn?.index)) return btn.index;
  if (Number.isInteger(btn?.id)) return btn.id;
  const match = /^pnlClue_(\d+)$/.exec(String(btn?.panel ?? ''));
  return match ? Number(match[1]) : fallback;
}

function shownCount(viewModel) {
  const shown = viewModel?.shown;
  if (!Number.isFinite(shown)) return 0;
  return Math.max(0, Math.trunc(shown));
}

function clueTextOf(viewModel, btn, idx) {
  const fromView = Array.isArray(viewModel?.clueTexts) ? textOf(viewModel.clueTexts[idx]) : '';
  return fromView || textOf(btn?.label) || textOf(btn?.text) || '';
}

function paintSubsClueCard(ctx2d, viewModel, btn, fallback) {
  const rect = buttonRect(btn);
  if (!rect) return 0;
  const idx = clueIndexOf(btn, fallback);
  const revealed = btn?.revealed === true || idx < shownCount(viewModel);
  if (!revealed) {
    let painted = paintPlate(ctx2d, rect, {
      fill: 'rgba(8, 10, 14, 0.78)', stroke: 'rgba(182, 162, 118, 0.52)', lineWidth: 1,
    });
    painted += paintSlot0Text(ctx2d, '미공개 단서', rect, { align: 'center' });
    return painted;
  }
  const selected = btn?.selected === true || viewModel?.selected === idx;
  let painted = paintPlate(ctx2d, rect, {
    fill: 'rgba(16, 22, 30, 0.90)',
    stroke: selected ? '#ffd066' : FALLBACK_GOLD,
    lineWidth: selected ? 2 : 1,
  });
  painted += paintSlot0Text(
    ctx2d, clueTextOf(viewModel, btn, idx), rect,
    { align: 'center', highlight: selected, wrap: true, maxLines: 3, clip: true },
  );
  return painted;
}

function paintSubsFallback(ctx2d, frame, viewModel, view) {
  let painted = subsScrim(ctx2d, viewModel, view, subsStateOf(viewModel, null));
  const rect = { x: 16, y: 12, w: Math.max(80, view.viewW - 32), h: 104 };
  painted += paintPlate(ctx2d, rect, { fill: 'rgba(10, 14, 20, 0.95)', stroke: FALLBACK_GOLD, lineWidth: 1 });
  const lit = clampInt(viewModel?.meter, 0, 10, 10);
  const litColor = lit <= 3 ? '#e24a4a' : '#45c7e8';
  painted += paintFallbackGauge(
    ctx2d, { x: rect.x + 16, y: rect.y + 12, w: rect.w - 32, h: 14 }, lit, litColor, 'rgba(255,255,255,0.12)',
  );
  const questionText = textOf(viewModel?.question) || textOf(viewModel?.text) || textOf(frame?.body);
  painted += paintSlot0Text(
    ctx2d, questionText,
    { x: rect.x + 12, y: rect.y + 32, w: rect.w - 24, h: rect.h - 40 },
    { align: 'center', wrap: true, maxLines: 3, clip: true },
  );
  let clueFallback = 0;
  for (const btn of buttonsOf(frame)) {
    if (isAllTouch(btn)) continue;
    if (isClueButton(btn)) {
      painted += paintSubsClueCard(ctx2d, viewModel, btn, clueFallback);
      clueFallback += 1;
    } else if (btn?.panel === 'pnlInfoBut') {
      painted += paintFallbackButton(ctx2d, btn, '정보', isPressed(frame, btn));
    }
  }
  return painted;
}

/**
 * Paint the Subs form (Form 34): live SET_24 film scene, SET_25 clue image
 * pairs, SET_297 band, SET_300 danger vignette, SET_67 clear/fail bursts and
 * the state-driven backdrop scrims; headless text fallback without assets.
 * @param {any} ctx2d
 * @param {any} frame router paint frame (`vmView`, `buttons`, `spriteOps`)
 * @param {any} plan `{ viewW, viewH }` live-surface plan
 * @param {any} assets scene assets adapter, or null for headless fallback
 * @returns {number} painted fill/stroke/text count
 */
export function paintRoP5Subs(ctx2d, frame, plan, assets) {
  if (!ctx2d || !frame) return 0;
  const view = viewSize(frame, plan);
  const viewModel = frame.vmView ?? {};
  if (!hasLiveAssets(assets)) return paintSubsFallback(ctx2d, frame, viewModel, view);
  return paintSubsLive(ctx2d, frame, viewModel, view, assets);
}

/* ---------------- Form 22 Insight (1_21.bin) ---------------- */

function safeInsightView(form, viewModel, view) {
  try {
    return rop5InsightFormView(form, viewModel, view.viewW, view.viewH);
  } catch {
    /* expected: a malformed form fixture falls back to the canonical seeds */
    return rop5InsightFormView(null, viewModel, view.viewW, view.viewH);
  }
}

function nudgeOffsetFor(nudge, side) {
  if (!nudge || typeof nudge !== 'object') return 0;
  const rawSide = nudge.side ?? nudge.activeSide ?? nudge.column;
  const isLeft = rawSide === 'L' || rawSide === 'left' || rawSide === 1;
  const isRight = rawSide === 'R' || rawSide === 'right' || rawSide === 0;
  if (side === 'L' && !isLeft) return 0;
  if (side === 'R' && !isRight) return 0;
  return Number.isFinite(nudge.px) ? Math.trunc(nudge.px) : 0;
}

function insightStateOf(viewModel, formView) {
  const explicit = Number.isInteger(viewModel?.state) ? viewModel.state
    : (Number.isInteger(formView?.state) ? formView.state : null);
  const stage = viewModel?.stage ?? formView?.stage;
  if (stage === 'title') return 0;
  if (stage === 'intro') return 1;
  const mapped = INSIGHT_STATE[stage];
  if (!Number.isInteger(mapped)) return explicit ?? 2;
  return explicit === null ? mapped : Math.max(explicit, mapped);
}

function insightFrameOf(viewModel, formView, keys) {
  return finiteFieldOf(viewModel, keys)
    ?? finiteFieldOf(formView, keys)
    ?? 0;
}

function insightSilhouetteOps(viewModel, view, state) {
  // [w6a-insight] The SET_37 silhouette also draws through select (S2):
  // the native select frames carry 37:1 at the centre slide position.
  if (state !== 1 && state !== 2) return [];
  const src = viewModel?.slideStep ?? viewModel?.slide;
  let slide = Number.isFinite(src) ? Math.max(0, Math.trunc(src)) : 5;
  // The silhouette settles one step inward as select leaves its
  // intro phase (native settled frame sits 5px left of select-in).
  if (state === 2 && viewModel?.phase !== 'in') slide = Math.max(0, slide - 1);
  let action = 1;
  if (Number.isInteger(viewModel?.charAction)) action = viewModel.charAction;
  else if (Number.isInteger(viewModel?.silhouetteAction)) action = viewModel.silhouetteAction;
  else if (Number.isInteger(viewModel?.charRow)) action = viewModel.charRow;
  else if (Number.isInteger(viewModel?.silhouetteRow)) action = viewModel.silhouetteRow;
  const sx = view.viewW / 960;
  const sy = view.viewH / 640;
  return [spriteOp(37, action, (480 + 5 * slide) * sx, 800 * sy,
    cutIndexFor(cutDataOf(null, null, viewModel, 37, action), insightFrameOf(viewModel, null, ['stateFrame', 'animFrame', 'frame']), true))];
}

function insightBaseOps(view, assets, viewModel, frame) {
  const items = [
    [31, 104, -159, 128], [31, 22, 0, -48], [31, 105, 135, 167],
    [31, 9, 0, 0], [31, 28, 431, 111], [31, 95, 254, 62], [31, 95, 617, 62],
    [31, 74, 266, 0], [31, 71, 266, 594],
    [31, 106, 32, 288], [31, 106, 920, 288],
  ];
  const sx = view.viewW / 960;
  const sy = view.viewH / 640;
  return items.map(([setNo, dataIdx, x, y]) => spriteOp(
    setNo, dataIdx, x * sx, y * sy,
    cutIndexFor(cutDataOf(assets, null, viewModel, setNo, dataIdx), frame, true),
  ));
}

const INSIGHT_APPEAR_PHASES = new Set(['appear', 'enter', 'in', 'intro', 'opening', 'show']);
const INSIGHT_CLOSE_PHASES = new Set(['close', 'closing', 'exit', 'exit-mot', 'hide', 'out', 'outro']);
const INSIGHT_REST_PHASES = new Set(['hold', 'idle', 'loop', 'rest', 'wait-tap']);
const INSIGHT_PRESS_PHASES = new Set(['press', 'pressed']);
const INSIGHT_LEFT_CHAINS = Object.freeze([
  [29, 30, 31], [32, 33, 34], [35, 36, 37], [38, 39, 40],
  [41, 42, 43], [44, 45, 46], [47, 48, 49],
]);
const INSIGHT_UPPER_CHAINS = Object.freeze([[50, 51, 52], [53, 54, 55], [56, 57, 58]]);
const INSIGHT_LOWER_CHAINS = Object.freeze([[59, 60, 61], [62, 63, 64], [65, 66, 67], [68, 69, 70]]);

function insightSpritePhase(viewModel, state) {
  const raw = viewModel?.chainPhase ?? viewModel?.spritePhase ?? viewModel?.phase;
  if (Number.isInteger(raw)) return clampInt(raw, 0, 2, 0);
  const phase = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (INSIGHT_APPEAR_PHASES.has(phase)) return 1;
  if (INSIGHT_CLOSE_PHASES.has(phase)) return 2;
  if (INSIGHT_REST_PHASES.has(phase)) return 0;
  if (state >= 6) return 2;
  return 0;
}

function insightChainGroupOps({ assets, viewModel, view, groups, originX, originY, frame, phase }) {
  const sx = view.viewW / 960;
  const sy = view.viewH / 640;
  const ops = [];
  groups.forEach((group, groupIndex) => {
    const dataIdx = group[Math.min(phase, group.length - 1)] ?? group[0];
    const cut = cutIndexFor(
      cutDataOf(assets, null, viewModel, 31, dataIdx),
      frame + groupIndex, true,
    );
    ops.push(spriteOp(31, dataIdx, originX * sx, originY * sy, cut));
  });
  return ops;
}

function insightChainOps(assets, viewModel, view, frame, state) {
  const phase = insightSpritePhase(viewModel, state);
  const base = { assets, viewModel, view, frame, phase };
  return mergeOps(
    insightChainGroupOps({ ...base, groups: INSIGHT_LEFT_CHAINS, originX: 0, originY: 0 }),
    insightChainGroupOps({ ...base, groups: INSIGHT_UPPER_CHAINS, originX: 176, originY: 66 }),
    insightChainGroupOps({ ...base, groups: INSIGHT_LOWER_CHAINS, originX: 258, originY: 95 }),
  );
}

function insightAngelOps(assets, viewModel, view, frame, state) {
  const phase = insightSpritePhase(viewModel, state);
  const dataIdx = 12 + phase;
  return [spriteOp(31, dataIdx, 0, 0,
    cutIndexFor(cutDataOf(assets, null, viewModel, 31, dataIdx), frame + dataIdx, true))];
}

function insightBackgroundOps(assets, viewModel, view, frame) {
  return [0, 1, 2].map((dataIdx) => {
    const y = dataIdx === 0 ? 0 : 448;
    const x = dataIdx === 2 ? 676 : 0;
    return spriteOp(31, dataIdx, x * (view.viewW / 960), y * (view.viewH / 640),
      cutIndexFor(cutDataOf(assets, null, viewModel, 31, dataIdx), frame + dataIdx, true));
  });
}

function insightCandleAction(lit, state, frame) {
  if (state === 6) return { action: lit ? 5 : 9, cut: 0 };
  if (!lit) return { action: 7, cut: 0 };
  if (state === 1 && frame < 14) return { action: 4, cut: frame };
  return { action: 3, cut: frame };
}

function insightCandleOps(formView, viewModel, view, assets, state, frame) {
  // [w6a-insight] Individual candle sprites (31:3 flames / 31:7 unlit)
  // paint in the candle/outro stages and on an explicit select loop
  // phase; the freshly settled select frame (phase cleared by the
  // select-in transition) carries the lit count on the 31:105 strip
  // glow alone, and select-in paints neither.
  if (state !== 5 && state !== 6 && viewModel?.phase !== 'loop') return [];
  const candles = Array.isArray(formView?.candles) ? formView.candles : [];
  const sx = view.viewW / 960;
  const sy = view.viewH / 640;
  const ops = [];
  const outIndex = clampInt(viewModel?.candles, 0, 9, 0);
  for (const candle of candles) {
    const rect = candle?.rect;
    if (!rect) continue;
    const extinguish = state === 5 && frame < 24 && (candle.index ?? 0) === outIndex;
    const choice = extinguish ? { action: 6, cut: frame }
      : insightCandleAction(candle.lit === true, state, frame);
    const data = cutDataOf(assets, null, viewModel, 31, choice.action);
    const cut = choice.action === 6 || choice.action === 4
      ? cutIndexFor(data, choice.cut, true)
      : cutIndexFor(data, frame + (candle.index ?? 0), true);
    ops.push(spriteOp(31, choice.action, rect.x * sx, rect.y * sy, cut));
  }
  return ops;
}

const INSIGHT_YES_DATA = Object.freeze([77, 78, 79, 80]);
const INSIGHT_NO_DATA = Object.freeze([81, 82, 83, 84]);
const INSIGHT_OK_DATA = Object.freeze([85, 86, 87, 88]);
const INSIGHT_INFO_DATA = Object.freeze([0, 1, 2, 3]);
const INSIGHT_TALK_DATA = Object.freeze([29, 30, 31]);
const INSIGHT_LEFT_ANSWER_DATA = Object.freeze([89, 90, 91]);
const INSIGHT_RIGHT_ANSWER_DATA = Object.freeze([92, 93, 94]);

function insightControlPressed(viewModel, panel) {
  const raw = viewModel?.pressedPanel ?? viewModel?.pressedButton ?? viewModel?.pressed;
  if (typeof raw === 'string') return raw === panel;
  if (raw && typeof raw === 'object' && raw.panel === panel) return true;
  if (raw && typeof raw === 'object') return raw[panel] === true;
  const pressed = viewModel?.pressedPanels;
  if (Array.isArray(pressed)) return pressed.includes(panel);
  return Boolean(pressed && typeof pressed === 'object' && pressed[panel] === true);
}

function insightPhaseData(group, phase, pressed) {
  if (pressed && group.length > 3) return group[3];
  return group[Math.min(phase, group.length - 1)] ?? group[0];
}

function insightControlOps(viewModel, formView, view, assets, state, frame) {
  const ops = [];
  const sx = view.viewW / 960;
  const sy = view.viewH / 640;
  const phase = insightSpritePhase(viewModel, state);
  const rawPhase = typeof viewModel?.phase === 'string' ? viewModel.phase.trim().toLowerCase() : '';
  const pressedPhase = INSIGHT_PRESS_PHASES.has(rawPhase);
  const pressedOf = (panel) => pressedPhase || insightControlPressed(viewModel, panel);
  const push = (setNo, dataIdx, x, y) => ops.push(spriteOp(setNo, dataIdx, x * sx, y * sy,
    cutIndexFor(cutDataOf(assets, null, viewModel, setNo, dataIdx), frame + dataIdx, true)));
  if (state === 2) {
    // Form 22 S2: left/right answer plates + OK/Insight button + 564 Info.
    push(31, insightPhaseData(INSIGHT_LEFT_ANSWER_DATA, phase, false), -22, 69);
    push(31, insightPhaseData(INSIGHT_RIGHT_ANSWER_DATA, phase, false), 535, 69);
    push(31, insightPhaseData(INSIGHT_OK_DATA, phase, pressedOf('pnlInsightBut')), 389, 430);
    push(564, insightPhaseData(INSIGHT_INFO_DATA, phase, pressedOf('pnlInfoBut')), 411, 20);
  } else if (state === 3) {
    // Form 22 S3: Yes/No + question TalkBox only.
    push(31, insightPhaseData(INSIGHT_YES_DATA, phase, pressedOf('pnlYesBut')), 220, 478);
    push(31, insightPhaseData(INSIGHT_NO_DATA, phase, pressedOf('pnlNoBut')), 514, 478);
    push(5, insightPhaseData(INSIGHT_TALK_DATA, phase, false), 0, 554);
  }
  return ops;
}

function insightExtraOps(ops, state) {
  if (!Array.isArray(ops)) return [];
  return ops.filter((op) => {
    if (op?.kind !== 'sprite' || !op.sprite) return true;
    if (op.sprite.setNo === 67) return false;
    if (op.sprite.setNo !== 31) return true;
    const dataIdx = op.sprite.dataIdx;
    if (state === 2 && dataIdx >= 98 && dataIdx <= 100) return false;
    if (state === 2 && dataIdx >= 107 && dataIdx <= 110) return false;
    if (state === 3 && dataIdx >= 89 && dataIdx <= 94) return false;
    if (state === 3 && dataIdx >= 101 && dataIdx <= 104) return false;
    return true;
  });
}

const INSIGHT_CORRECT_WAIT_PAIR = Object.freeze([[67, 9, -59, -50, false], [31, 15, -159, -11, false]]);
const INSIGHT_EXIT_PAIR = Object.freeze([[67, 11, -59, -50, true], [31, 17, -159, -11, true]]);
const INSIGHT_CORRECT_MOT_PAIR = Object.freeze([[67, 10, -59, -50, true], [31, 16, -159, -11, true]]);
const INSIGHT_WRONG_HOLD_PAIR = Object.freeze([[67, 14, 386, 237, false], [31, 20, -159, -11, false]]);
const INSIGHT_WRONG_MOT_PAIR = Object.freeze([[67, 13, 386, 237, true], [31, 19, -159, -11, true]]);
const INSIGHT_WAIT_PHASES = new Set(['wait-tap', 'hold', 'loop']);
const INSIGHT_EXIT_PHASES = new Set(['exit-mot', 'out', 'close']);
const INSIGHT_WRONG_HOLD_PHASES = new Set(['mot2', 'hold', 'loop']);

function insightBurstPair(viewModel) {
  const phase = viewModel?.phase;
  if (INSIGHT_WAIT_PHASES.has(phase)) return INSIGHT_CORRECT_WAIT_PAIR;
  if (INSIGHT_EXIT_PHASES.has(phase) || viewModel?.stage === 'outro') return INSIGHT_EXIT_PAIR;
  return INSIGHT_CORRECT_MOT_PAIR;
}

function insightWrongPair(viewModel) {
  const phase = viewModel?.phase;
  return INSIGHT_WRONG_HOLD_PHASES.has(phase) ? INSIGHT_WRONG_HOLD_PAIR : INSIGHT_WRONG_MOT_PAIR;
}

function insightBurstOps(viewModel, view, assets, state, frame) {
  const sx = view.viewW / 960;
  const sy = view.viewH / 640;
  const emit = (entries) => entries.map(([setNo, dataIdx, x, y, loop]) => spriteOp(
    setNo, dataIdx, x * sx, y * sy,
    cutIndexFor(cutDataOf(assets, null, viewModel, setNo, dataIdx), frame, loop),
  ));
  if (state === 6) return viewModel?.verdict === true ? emit(INSIGHT_EXIT_PAIR) : [];
  if (state !== 4) return [];
  if (viewModel?.verdict === true || viewModel?.correct === true) {
    return emit(insightBurstPair(viewModel));
  }
  if (viewModel?.verdict === false || viewModel?.correct === false) {
    return emit(insightWrongPair(viewModel));
  }
  return [];
}

function insightScrim(ctx2d, view, state) {
  if (state !== 4) return 0;
  return paintFullscreen(ctx2d, view, 'rgba(0, 0, 0, 0.80)');
}

function insightPanelRect(formView, panel, view, yOffset = 0) {
  const rect = panelRectFromView(formView, panel, ROP5_INSIGHT_NATIVE_RECTS, view);
  if (!rect) return null;
  return yOffset === 0 ? rect : { ...rect, y: rect.y + yOffset };
}

function paintInsightAnswerText(ctx2d, formView, viewModel, view, state) {
  if (state !== 2) return 0;
  // [w6a-insight] Answer panels draw only once select settles (the
  // select-in frame carries no answer text), in the native grey ink
  // (#989898 on #1d1d1d), not the highlight pair.
  if (viewModel?.phase === 'in' || formView?.phase === 'in') return 0;
  let painted = 0;
  const nudge = viewModel?.nudge ?? formView?.nudge ?? null;
  const greyInk = { fill: '#989898', outline: '#1d1d1d' };
  const leftText = textOf(formView?.ans?.left);
  const rightText = textOf(formView?.ans?.right);
  if (leftText) {
    painted += paintSlot0Text(
      ctx2d, leftText,
      insightPanelRect(formView, 'pnlLAns', view, nudgeOffsetFor(nudge, 'L')),
      { align: 'center', ...greyInk },
    );
  }
  if (rightText) {
    painted += paintSlot0Text(
      ctx2d, rightText,
      insightPanelRect(formView, 'pnlRAns', view, nudgeOffsetFor(nudge, 'R')),
      { align: 'center', ...greyInk },
    );
  }
  return painted;
}

function paintInsightIndexDigits(ctx2d, formView, view, assets) {
  // [w6a-insight] Index counters paint once select settles (none draw
  // during the select-in intro).
  if (formView?.phase === 'in') return 0;
  let painted = 0;
  const left = formView?.keyword?.left ?? { index: 0, total: 0 };
  const right = formView?.keyword?.right ?? { index: 0, total: 0 };
  const draw = (panel, value) => {
    const rect = insightPanelRect(formView, panel, view);
    if (!rect || !(value > 0)) return 0;
    return paintDigitString(ctx2d, assets, 657, 0, String(value), {
      digitW: 12, digitH: 19, srcStride: 12, stride: 12, destH: 19,
      x: rect.x, y: rect.y, w: rect.w, align: 'right',
    });
  };
  if (left.total > 0) {
    painted += draw('pnlLCurIdx', left.index + 1);
    painted += draw('pnlLTotalIdx', left.total);
  }
  if (right.total > 0) {
    painted += draw('pnlRCurIdx', right.index + 1);
    painted += draw('pnlRTotalIdx', right.total);
  }
  return painted;
}

function paintInsightLabelText(ctx2d, formView, view, state) {
  let painted = 0;
  // [w6a-insight] NOTE: the native settled select frames carry no
  // '통찰' text op (the label is baked into the 31:86 button art), but
  // the wave3-integration live check pins this text lane — restored
  // pending that test's owner reconciling it with the native trace.
  const labels = state === 2
    ? [['pnlInsightTxt', '통찰']]
    : (state === 3 ? [['pnlYesButTxt', '예'], ['pnlNoButTxt', '아니오']] : []);
  for (const [panel, label] of labels) {
    if (!panelVisibleIn(formView, panel)) continue;
    painted += paintSlot0Text(ctx2d, label, insightPanelRect(formView, panel, view), { align: 'center' });
  }
  return painted;
}

/** [w6a-insight] The intuition counter is the shared bitmap lane
 *  (`pnlIntuNum`: 1183:9 digits, clamped to 99 with the 1183:10 plus
 *  glyph past 99 — the Inquiry counter rig), painted once select
 *  settles; never a slot-0 text overprint. The S2 intuition-number
 *  draw rect is Form 22's anchored `pnlIntuNum` (884,14,60,27), not
 *  the Form 19 select counter's (900,79) band. */
const INSIGHT_INTU_NUM_S2_RECT = Object.freeze({ x: 884, y: 14, w: 60, h: 27 });

function paintInsightIntuCounter(ctx2d, formView, viewModel, view, assets, rectOverride = null) {
  if (viewModel?.phase === 'in' || formView?.phase === 'in') return 0;
  const intu = viewModel?.intu ?? viewModel?.intuNum;
  if (!Number.isFinite(intu)) return 0;
  const rect = rectOverride ?? insightPanelRect(formView, 'pnlIntuNum', view);
  if (!rect) return 0;
  const value = Math.trunc(intu);
  if (value <= 0) return 0;
  if (value > 99) {
    const numX = rect.x + Math.floor((rect.w - 58) / 2);
    let painted = 0;
    // The native number draw lands the plus glyph ahead of the digit
    // band (its image op precedes the number op in the draw list).
    painted += paintImageRect(ctx2d, assets, 1183, 10,
      { x: numX + 38, y: rect.y, w: 20, h: 27 }, { clipRect: rect });
    painted += paintDigitString(ctx2d, assets, 1183, 9, '99', {
      digitW: 20, digitH: 27, srcStride: 20, stride: 18, destH: 27,
      x: numX, y: rect.y, w: 38, align: 'left', clipRect: rect,
    });
    return painted;
  }
  return paintDigitString(ctx2d, assets, 1183, 9, String(value), {
    digitW: 20, digitH: 27, srcStride: 20, stride: 18, destH: 27,
    x: rect.x, y: rect.y, w: rect.w, align: 'center', clipRect: rect,
  });
}

function paintInsightLiveText(live) {
  const { ctx2d, frame, viewModel, formView, view, state, assets } = live;
  let painted = paintInsightAnswerText(ctx2d, formView, viewModel, view, state);
  painted += paintInsightLabelText(ctx2d, formView, view, state);
  if (state === 2) painted += paintInsightIntuCounter(ctx2d, formView, viewModel, view, assets);
  // [w6a-insight] The start text belongs to the title/intro stages; the
  // settled select frame draws no prompt TalkBox text (only the confirm
  // stage's question box does).
  const prompt = textOf(viewModel?.text) || textOf(frame?.body);
  if (prompt && state >= 3) {
    painted += paintSlot0Text(
      ctx2d, prompt, insightPanelRect(formView, 'pnlTalkBox', view), { align: 'center', clip: false },
    );
  }
  return painted;
}

/** Title mosaic: one 31:107 op whose frame carries the 8x5 tile grid. */
function insightMosaicTileOps(view) {
  const sx = view.viewW / 960;
  const sy = view.viewH / 640;
  return [spriteOp(31, 107, -159 * sx, -79 * sy, 0)];
}

function insightPairOps(view) {
  const sx = view.viewW / 960;
  const sy = view.viewH / 640;
  return [32, 920].map((x) => {
    const op = spriteOp(31, 106, x * sx, 288 * sy, 0);
    op.clip = { x: Math.round(x * sx), y: Math.round(288 * sy), w: Math.round(8 * sx), h: Math.round(19 * sy) };
    return op;
  });
}

function paintInsightTitleStage(ctx2d, frame, viewModel, view, assets, state) {
  let painted = paintFullscreen(ctx2d, view, '#331118', 1);
  painted += paintOps(ctx2d, insightMosaicTileOps(view), view, assets);
  // [w6a-insight] The S0 title frame after a genuine StartInsight (the
  // op163 text operand is present) already paints the full title
  // sequence — mosaic, 31:22 top tiles, the 106 pair, the dim, the SET_67
  // strip/line/plate and the start text (`event_insight_22_and_subs_34`
  // ticks 10/45). A bare shown form with no setter (the static
  // `ingame_insight_22` probe, text null) paints only mosaic + pair.
  const startText = textOf(viewModel?.text) || textOf(frame?.body);
  if (state !== 1 && !startText) {
    painted += paintOps(ctx2d, insightPairOps(view), view, assets);
    return painted;
  }
  const sx = view.viewW / 960;
  const sy = view.viewH / 640;
  // Intro (state 1) native order: mosaic, 31:22 top tiles, 106 pair, dim,
  // the 67 strip/line/plate, then the question text. The 31:22/67:6
  // frames chain-link across the width, so ONE op each expands to the
  // five native tiles in the scene painter (the mosaic lane's shape);
  // emitting five ops would double-expand to twenty-five.
  const topTile = spriteOp(31, 22, 0, -48 * sy, 0);
  topTile.clip = { x: 0, y: 0, w: view.viewW, h: Math.round(62 * sy) };
  painted += paintOps(ctx2d, [topTile], view, assets);
  painted += paintOps(ctx2d, insightPairOps(view), view, assets);
  painted += paintFullscreen(ctx2d, view, '#000000', 204 / 255);
  const strip = [spriteOp(67, 6, -159 * sx, 140 * sy, 0)];
  const line = spriteOp(67, 0, 0, 289 * sy, 0);
  const plate = spriteOp(67, 3, 406 * sx, 234 * sy, 0);
  plate.clip = { x: Math.round(406 * sx), y: Math.round(234 * sy), w: Math.round(149 * sx), h: Math.round(54 * sy) };
  painted += paintOps(ctx2d, [...strip, line, plate], view, assets);
  const text = textOf(viewModel?.text) || textOf(frame?.body);
  if (text) {
    painted += paintSlot0Text(ctx2d, text, scaleRect({ x: 0, y: 291, w: 960, h: 100 }, view), {
      align: 'center', valign: 'top', clip: true,
    });
  }
  return painted;
}

/** [w6a-insight] Select (S2) lane counters: continuous lanes count
 *  from stage entry (+2 for the entry tick accounting), the right-side
 *  chain/angel lanes start at settle, and rest lanes count from the
 *  settled phase. Native cuts at the select samples pin these lanes
 *  (104/1/2/30/90/96/75 run cut 6 in select-in; the 51/60 chains and
 *  the right angel run cut 0 there, cut 1 settled). */
function insightSelectCounters(viewModel, formView, frameCount) {
  const stageFrame = finiteFieldOf(viewModel, ['stageFrame'])
    ?? finiteFieldOf(formView, ['stageFrame']) ?? frameCount;
  const inPhase = viewModel?.phase === 'in' || formView?.phase === 'in';
  const phaseIdx = insightSpritePhase(viewModel, 2);
  const settled = !inPhase && phaseIdx === 0;
  return {
    // The continuous lanes (104/103/105 strips, corner angels) run on
    // the verdict animation clock: once select settles, the tap
    // Processes that landed during select-in join the stage counter
    // (+2), cleanly separated from the phase-scoped rest counter.
    cont: stageFrame + 2 + (settled ? 2 : 0),
    late: Math.max(0, stageFrame - 4),
    rest: frameCount + 4,
    phase: frameCount,
    settled,
    inPhase,
    phaseIdx,
  };
}

function insightLaneOp(lane, assets, viewModel, view) {
  const { setNo, dataIdx, x, y, steps, clip } = lane;
  const sx = view.viewW / 960;
  const sy = view.viewH / 640;
  const op = spriteOp(setNo, dataIdx, x * sx, y * sy,
    cutIndexFor(cutDataOf(assets, null, viewModel, setNo, dataIdx), steps, true));
  if (clip) {
    op.clip = {
      x: Math.round(clip[0] * sx), y: Math.round(clip[1] * sy),
      w: Math.round(clip[2] * sx), h: Math.round(clip[3] * sy),
    };
  }
  return op;
}

function insightChainLaneOps(counters) {
  const settled = counters.settled;
  const leftPhase = Math.min(counters.phaseIdx, 2);
  const left = INSIGHT_LEFT_CHAINS.map((group, idx) => ({
    setNo: 31,
    dataIdx: settled ? group[0] : group[Math.max(1, leftPhase)],
    x: 0, y: 0, steps: settled ? counters.rest : counters.cont,
    clip: idx < 3 ? [0, 0, 400, 130] : null,
  }));
  const upper = INSIGHT_UPPER_CHAINS.map((group) => ({
    setNo: 31, dataIdx: group[1], x: 960, y: 0, steps: counters.late, clip: null,
  }));
  const lower = INSIGHT_LOWER_CHAINS.map((group) => ({
    setNo: 31, dataIdx: group[1], x: 960, y: 0, steps: counters.late, clip: null,
  }));
  return { left, upper, lower };
}

/** Keyword counters/answer text: the view columns when supplied, else
 *  the SET_23 row the driver was started on (row 0 default) — the
 *  native StartInsight(a, b, ...) rows own the counts and strings. */
function insightKeywordRow(live, side) {
  const viewModel = live.viewModel;
  const rowField = side === 'L' ? viewModel?.rowL : viewModel?.rowR;
  const cursorField = side === 'L' ? live.formView?.leftCursor : live.formView?.rightCursor;
  return {
    row: Number.isInteger(rowField) ? rowField : 0,
    cursor: cursorField ?? 0,
  };
}

function insightKeywordFallback(live, side) {
  const current = side === 'L' ? live.formView?.keyword?.left : live.formView?.keyword?.right;
  if (current && current.total > 0) return current;
  const { row, cursor } = insightKeywordRow(live, side);
  const key = roP5InsightAnswerKey(live.tables, row);
  const total = Number.isInteger(key?.count) && key.count > 0 ? key.count : 0;
  if (!total) return current ?? { index: cursor, total: 0 };
  const offset = sheetU32(live.tables, 'SET_23', row, 12 + Math.min(cursor, 2) * 4);
  const text = Number.isFinite(offset) ? poolTextAt(live.tables, offset) : '';
  return { index: cursor, total, text: text || current?.text || null };
}

function paintInsightAnswerSide(live, side) {
  const { ctx2d, formView, viewModel, view } = live;
  const panel = side === 'L' ? 'pnlLAns' : 'pnlRAns';
  const direct = textOf(side === 'L' ? formView?.ans?.left : formView?.ans?.right);
  const keyword = insightKeywordFallback(live, side);
  // The answer panel is ONE native DrawText op in the base grey ink
  // (the `\x07`/`\x0b` tag runs ride inside its raw payload); painting
  // the markup through would recolor the first line to palette cyan
  // and split the op, so the tags are stripped for this lane.
  const text = (direct || textOf(keyword?.text) || '')
    .replace(/\x07\d/g, '').replace(/\x0b/g, '');
  if (!text) return 0;
  const nudge = viewModel?.nudge ?? formView?.nudge ?? null;
  return paintSlot0Text(
    ctx2d, text,
    insightPanelRect(formView, panel, view, nudgeOffsetFor(nudge, side)),
    { align: 'center', fill: '#989898', outline: '#1d1d1d' },
  );
}

function paintInsightIndexPanel(live, panel, value) {
  const { ctx2d, formView, view, assets } = live;
  const rect = insightPanelRect(formView, panel, view);
  if (!rect || !(value > 0)) return 0;
  return paintDigitString(ctx2d, assets, 657, 0, String(value).padStart(2, '0'), {
    digitW: 12, digitH: 19, srcStride: 12, stride: 12, destH: 19,
    x: rect.x, y: rect.y, w: rect.w, align: 'right', clipRect: rect,
  });
}

/**
 * [w6a-insight] Form 22 select (S2) in native tree order: 104 strip,
 * 107 mosaic, 22 top tiles, corner 1/2, chains, 105 strip, answer
 * plates + texts, angels, centre Plus, cursor buttons, 103 strip,
 * silhouette, top strip/info, index digits interleaved with the 106
 * pair, the 918 intuition cluster, bottom strip and the OK button.
 * @param {any} live `{ ctx2d, frame, viewModel, formView, view, assets, tables }`
 * @returns {number} painted count
 */
function insightSelectPaintFn(live) {
  const { ctx2d, viewModel, view, assets } = live;
  return (ops) => paintOps(
    ctx2d, ops.map((o) => (o?.kind === 'sprite' ? o : insightLaneOp(o, assets, viewModel, view))),
    view, assets,
  );
}

function paintInsightSelectBackdrop(live, counters) {
  const { ctx2d, view } = live;
  const paint = insightSelectPaintFn(live);
  let painted = paintFullscreen(ctx2d, view, '#331118', 1);
  painted += paint([{
    setNo: 31, dataIdx: 104, x: -159, y: 128, steps: counters.cont, clip: [0, 128, 960, 512],
  }]);
  painted += paint(insightMosaicTileOps(view));
  painted += paint([{
    setNo: 31, dataIdx: 22, x: 0, y: -48, steps: 0, clip: [0, 0, 960, 62],
  }]);
  painted += paint([
    { setNo: 31, dataIdx: 1, x: 0, y: 448, steps: counters.cont, clip: [0, 448, 284, 192] },
    { setNo: 31, dataIdx: 2, x: 676, y: 448, steps: counters.cont, clip: [676, 448, 284, 192] },
  ]);
  const chains = insightChainLaneOps(counters);
  painted += paint(chains.left);
  painted += paint(chains.upper);
  painted += paint(chains.lower);
  painted += paint([{
    setNo: 31, dataIdx: 105, x: 135, y: 167, steps: counters.cont, clip: [135, 167, 690, 47],
  }]);
  return painted;
}

function paintInsightSelectAnswers(live, counters) {
  const { ctx2d, viewModel, view, assets } = live;
  const settled = counters.settled;
  const paint = insightSelectPaintFn(live);
  let painted = 0;
  // [w6a-insight] Answer plates draw as three ghost pairs (the appear
  // slide leaves offset echoes); the base pair is last per plate.
  const answerL = settled ? 89 : 90;
  const answerR = settled ? 92 : 93;
  painted += paint([
    { setNo: 31, dataIdx: answerL, x: -54, y: 58, steps: counters.cont, clip: [0, 58, 402, 265] },
    { setNo: 31, dataIdx: answerL, x: -54, y: 82, steps: counters.cont, clip: [0, 82, 402, 265] },
    { setNo: 31, dataIdx: answerL, x: -22, y: 69, steps: counters.cont, clip: [0, 69, 434, 265] },
  ]);
  if (settled) painted += paintInsightAnswerSide(live, 'L');
  painted += paint([
    { setNo: 31, dataIdx: answerR, x: 542, y: 57, steps: counters.cont, clip: [542, 57, 418, 265] },
    { setNo: 31, dataIdx: answerR, x: 542, y: 82, steps: counters.cont, clip: [542, 82, 418, 265] },
    { setNo: 31, dataIdx: answerR, x: 535, y: 69, steps: counters.cont, clip: [535, 69, 425, 265] },
  ]);
  if (settled) painted += paintInsightAnswerSide(live, 'R');
  painted += paint([{
    setNo: 31, dataIdx: 13, x: 960, y: 0, steps: counters.late, clip: null,
  }]);
  painted += paint([{
    setNo: 31, dataIdx: settled ? 9 : 10, x: 0, y: 0,
    steps: settled ? 0 : counters.cont, clip: [0, 0, 500, 640],
  }]);
  painted += paintOps(ctx2d, insightCandleOps(
    live.formView, viewModel, view, assets, 2, live.frameCount,
  ), view, assets);
  painted += paint([{
    setNo: 31, dataIdx: settled ? 25 : 26, x: 431, y: 111,
    steps: settled ? counters.phase : counters.cont, clip: [431, 111, 105, 131],
  }]);
  const btnSteps = settled ? counters.phase + 3 : counters.cont;
  painted += paint([
    { setNo: 31, dataIdx: settled ? 95 : 96, x: 254, y: 62, steps: btnSteps, clip: [254, 62, 97, 34] },
    { setNo: 31, dataIdx: settled ? 99 : 100, x: 254, y: 303, steps: btnSteps, clip: [254, 303, 97, 34] },
    { setNo: 31, dataIdx: settled ? 95 : 96, x: 617, y: 62, steps: btnSteps, clip: [617, 62, 97, 34] },
    { setNo: 31, dataIdx: settled ? 99 : 100, x: 617, y: 303, steps: btnSteps, clip: [617, 303, 97, 34] },
  ]);
  return painted;
}

function paintInsightSelectTail(live, counters) {
  const { ctx2d, viewModel, view, assets } = live;
  const settled = counters.settled;
  const paint = insightSelectPaintFn(live);
  let painted = 0;
  painted += paint([{
    setNo: 31, dataIdx: 103, x: -159, y: 153, steps: counters.cont, clip: [0, 153, 960, 387],
  }]);
  painted += paintOps(ctx2d, insightSilhouetteOps(viewModel, view, 2), view, assets);
  painted += paint([{
    setNo: 31, dataIdx: settled ? 74 : 75, x: 266, y: 0,
    steps: settled ? 0 : counters.cont, clip: [266, 0, 428, 46],
  }]);
  painted += paint([{
    setNo: 564, dataIdx: settled ? 0 : 1, x: 411, y: 20,
    steps: settled ? 0 : counters.cont, clip: [411, 20, 143, 46],
  }]);
  const kwL = insightKeywordFallback(live, 'L');
  const kwR = insightKeywordFallback(live, 'R');
  if (settled && kwL.total > 0) painted += paintInsightIndexPanel(live, 'pnlLCurIdx', kwL.index + 1);
  painted += paint([{
    setNo: 31, dataIdx: 106, x: 32, y: 288, steps: 0, clip: [32, 288, 8, 19],
  }]);
  if (settled && kwL.total > 0) painted += paintInsightIndexPanel(live, 'pnlLTotalIdx', kwL.total);
  if (settled && kwR.total > 0) painted += paintInsightIndexPanel(live, 'pnlRCurIdx', kwR.index + 1);
  painted += paint([{
    setNo: 31, dataIdx: 106, x: 920, y: 288, steps: 0, clip: [920, 288, 8, 19],
  }]);
  if (settled && kwR.total > 0) painted += paintInsightIndexPanel(live, 'pnlRTotalIdx', kwR.total);
  if (settled) {
    painted += paint([{ setNo: 918, dataIdx: 10, x: 833, y: 4, steps: 0, clip: [833, 4, 56, 47] }]);
    painted += paintInsightIntuCounter(
      ctx2d, live.formView, viewModel, view, assets,
      scaleRect(INSIGHT_INTU_NUM_S2_RECT, view),
    );
    painted += paint([
      { setNo: 918, dataIdx: 16, x: 752, y: 45, steps: 0, clip: [752, 45, 205, 68] },
      { setNo: 918, dataIdx: 0, x: 813, y: -10, steps: 0, clip: [813, 0, 147, 170] },
      { setNo: 918, dataIdx: 20, x: 1, y: 45, steps: 0, clip: [1, 45, 205, 68] },
      { setNo: 918, dataIdx: 0, x: -30, y: -10, steps: 0, clip: [0, 0, 170, 170] },
    ]);
  }
  painted += paint([{
    setNo: 31, dataIdx: settled ? 71 : 72, x: 266, y: 594,
    steps: settled ? 0 : counters.cont, clip: [266, 594, 428, 46],
  }]);
  if (settled) {
    painted += paint([{
      setNo: 31, dataIdx: 86, x: 389, y: 430, steps: counters.phase + 5,
      clip: [389, 430, 195, 140],
    }]);
  }
  return painted;
}

function paintInsightSelectLive(live) {
  const counters = insightSelectCounters(live.viewModel, live.formView, live.frameCount);
  let painted = paintInsightSelectBackdrop(live, counters);
  painted += paintInsightSelectAnswers(live, counters);
  painted += paintInsightSelectTail(live, counters);
  return painted;
}

function paintInsightLive(ctx2d, frame, viewModel, view, assets) {
  requestSets(assets, ROP5_INSIGHT_REQUIRED_SETS);
  requestImageSafe(assets, 657, 0);
  requestImageSafe(assets, 1183, 9);
  requestImageSafe(assets, 1183, 10);
  const source = formSourceOf(frame, assets);
  const formView = safeInsightView(source.form, viewModel, view);
  const state = insightStateOf(viewModel, formView);
  const frameCount = insightFrameOf(viewModel, formView, ['stateFrame', 'animFrame', 'frame', 'tick']);
  if (state === 0 || state === 1) {
    return paintInsightTitleStage(ctx2d, frame, viewModel, view, assets, state);
  }
  if (state === 2) {
    return paintInsightSelectLive({
      ctx2d, frame, viewModel, formView, view, assets,
      tables: tablesOf(frame, viewModel, assets), frameCount,
    });
  }
  const extra = [
    insightExtraOps(source.treeOps, state),
    insightExtraOps(Array.isArray(frame?.spriteOps) ? frame.spriteOps : [], state),
  ];
  const background = mergeOps(
    ...extra,
    insightSilhouetteOps(viewModel, view, state),
    insightBackgroundOps(assets, viewModel, view, frameCount),
    insightBaseOps(view, assets, viewModel, frameCount),
    insightChainOps(assets, viewModel, view, frameCount, state),
    insightAngelOps(assets, viewModel, view, frameCount, state),
    insightCandleOps(formView, viewModel, view, assets, state, frameCount),
  );
  let painted = paintFullscreen(ctx2d, view, '#331118', 1);
  painted += paintOps(ctx2d, background, view, assets);
  painted += insightScrim(ctx2d, view, state);
  const foreground = mergeOps(
    insightControlOps(viewModel, formView, view, assets, state, frameCount),
    insightBurstOps(viewModel, view, assets, state, frameCount),
  );
  painted += paintOps(ctx2d, foreground, view, assets);
  painted += paintInsightIndexDigits(ctx2d, formView, view, assets);
  painted += paintInsightLiveText({ ctx2d, frame, viewModel, formView, view, state, assets });
  return painted;
}

function itemTextAt(items, idx) {
  if (!Array.isArray(items) || idx < 0 || idx >= items.length) return '';
  return textOf(items[idx]);
}

function candleCounts(viewModel) {
  const maxRaw = viewModel?.candlesMax ?? 10;
  const max = Number.isFinite(maxRaw) ? Math.max(0, Math.trunc(maxRaw)) : 10;
  const litRaw = viewModel?.candles ?? 10;
  const litWanted = Number.isFinite(litRaw) ? Math.trunc(litRaw) : 10;
  const lit = Math.max(0, Math.min(max, litWanted));
  return { lit, max };
}

function normalizedCursor(cursor, total) {
  if (total <= 0) return 0;
  const wanted = Number.isFinite(cursor) ? Math.trunc(cursor) : 0;
  return Math.max(0, Math.min(total - 1, wanted));
}

function paintFallbackKeywordRow(ctx2d, text, rect, current) {
  if (!text) return 0;
  let painted = 0;
  if (current) {
    painted += paintPlate(ctx2d, rect, { fill: '#e5b352', stroke: '#e5b352', lineWidth: 2 });
  } else {
    painted += paintPlate(ctx2d, rect, {
      fill: 'rgba(255,255,255,0.04)', stroke: 'rgba(255,255,255,0.10)', lineWidth: 1,
    });
  }
  painted += paintSlot0Text(ctx2d, text, rect, { align: 'center', highlight: current });
  return painted;
}

function paintFallbackKeywordColumn(ctx2d, btn, items, cursorRaw) {
  const rect = buttonRect(btn);
  if (!rect) return 0;
  const top = Math.max(rect.y, 148);
  const card = { x: rect.x, y: top, w: rect.w, h: Math.max(80, rect.y + rect.h - top) };
  let painted = paintPlate(ctx2d, card, { fill: FALLBACK_GLASS, stroke: FALLBACK_GOLD, lineWidth: 1 });
  const list = Array.isArray(items) ? items : [];
  const total = list.length;
  const cursor = normalizedCursor(cursorRaw, total);
  painted += paintSlot0Text(
    ctx2d, `${total > 0 ? cursor + 1 : 0}/${total}`,
    { x: card.x, y: card.y + 8, w: card.w, h: 24 },
    { align: 'center' },
  );
  if (total <= 0) return painted;
  const pad = 12;
  const gap = 8;
  const rowH = Math.max(24, Math.floor((card.h - 48 - 2 * gap - 6) / 3));
  const prevRect = { x: card.x + pad, y: card.y + 36, w: card.w - 2 * pad, h: rowH };
  const curRect = {
    x: card.x + pad, y: prevRect.y + rowH + gap, w: card.w - 2 * pad, h: rowH + 6,
  };
  const nextRect = {
    x: card.x + pad, y: curRect.y + curRect.h + gap, w: card.w - 2 * pad, h: rowH,
  };
  painted += paintFallbackKeywordRow(ctx2d, itemTextAt(list, cursor - 1), prevRect, false);
  painted += paintFallbackKeywordRow(ctx2d, itemTextAt(list, cursor), curRect, true);
  painted += paintFallbackKeywordRow(ctx2d, itemTextAt(list, cursor + 1), nextRect, false);
  return painted;
}

function paintFallbackCandleStrip(ctx2d, viewModel, view) {
  const strip = { x: 16, y: 12, w: Math.max(80, view.viewW - 32), h: 52 };
  let painted = paintPlate(ctx2d, strip, { fill: FALLBACK_GLASS, stroke: FALLBACK_GOLD, lineWidth: 1 });
  const { lit, max } = candleCounts(viewModel);
  if (max <= 0 || typeof ctx2d?.fillRect !== 'function') return painted;
  const slotW = (strip.w - 32) / max;
  const notchW = Math.max(6, Math.min(30, Math.floor(slotW * 0.5)));
  for (let i = 0; i < max; i += 1) {
    ctx2d.fillStyle = i < lit ? '#ffb84d' : 'rgba(255,255,255,0.08)';
    const x = Math.round(strip.x + 16 + i * slotW + (slotW - notchW) / 2);
    ctx2d.fillRect(x, strip.y + 16, notchW, 20);
    painted += 1;
  }
  return painted;
}

function paintFallbackColumns(ctx2d, frame, viewModel) {
  let painted = 0;
  for (const btn of buttonsOf(frame)) {
    if (btn?.panel === 'pnlLeftTouch') {
      painted += paintFallbackKeywordColumn(ctx2d, btn, viewModel?.left, viewModel?.leftCursor);
    } else if (btn?.panel === 'pnlRightTouch') {
      painted += paintFallbackKeywordColumn(ctx2d, btn, viewModel?.right, viewModel?.rightCursor);
    }
  }
  return painted;
}

function paintFallbackInsightButtons(ctx2d, frame) {
  let painted = 0;
  for (const btn of buttonsOf(frame)) {
    if (isAllTouch(btn) || btn?.panel === 'pnlLeftTouch' || btn?.panel === 'pnlRightTouch') continue;
    const label = INSIGHT_LABELS[btn?.panel] ?? '';
    if (label) painted += paintFallbackButton(ctx2d, btn, label, isPressed(frame, btn));
  }
  return painted;
}

function paintInsightFallback(ctx2d, frame, viewModel, view) {
  let painted = insightScrim(ctx2d, view, insightStateOf(viewModel, null));
  painted += paintFallbackCandleStrip(ctx2d, viewModel, view);
  const banner = { x: 16, y: 76, w: Math.max(80, view.viewW - 32), h: 60 };
  painted += paintPlate(ctx2d, banner, { fill: FALLBACK_GLASS, stroke: FALLBACK_GOLD, lineWidth: 1 });
  painted += paintSlot0Text(
    ctx2d, textOf(viewModel?.text) || textOf(frame?.body), banner,
    { align: 'center', wrap: true, maxLines: 3, clip: true },
  );
  painted += paintFallbackColumns(ctx2d, frame, viewModel);
  painted += paintFallbackInsightButtons(ctx2d, frame);
  return painted;
}

/**
 * Paint the Insight form (Form 22): live SET_31 chains/candles/angel,
 * SET_37 silhouette, bitmap index digits, S2/S3 control exclusivity and the
 * S4 80% scrim with correct/wrong burst staging; safe headless fallback.
 * @param {any} ctx2d
 * @param {any} frame router paint frame (`vmView`, `buttons`, `spriteOps`)
 * @param {any} plan `{ viewW, viewH }` live-surface plan
 * @param {any} assets scene assets adapter, or null for headless fallback
 * @returns {number} painted fill/stroke/text count
 */
export function paintRoP5Insight(ctx2d, frame, plan, assets) {
  if (!ctx2d || !frame) return 0;
  const view = viewSize(frame, plan);
  const viewModel = frame.vmView ?? {};
  if (!hasLiveAssets(assets)) return paintInsightFallback(ctx2d, frame, viewModel, view);
  return paintInsightLive(ctx2d, frame, viewModel, view, assets);
}
