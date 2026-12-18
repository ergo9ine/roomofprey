/** RoP5 native popup painters: Form 8 (`1_7.bin`, common popup), Form 28
 *  (`1_27.bin`, item popup), Form 29 (`1_28.bin`, info popup), Form 59
 *  (`1_58.bin`, native modal dialog), and the SET_32 choice chrome.
 *
 * Form 8 is the full-width SET_27 band (`(-159, 152, 1280, 276)`) with text in
 * `MediumTxt_B` / `SmallTxt_B`, Slot 0 typography, and Left/Right buttons only
 * on Yes/No types. Form 59 is the centered 423x365 SET_906 card with Slot 1
 * typography and correctly anchored reg 8/14/20 button plates. Forms 28/29
 * already carry native SET_85/SET_86 acquisition badges and never draw a
 * synthetic acquire header.
 *
 * Hydration banks name the rest sprite of every state triple in the form
 * blobs (authored `idWord & 0x3000000 === 0`): for Forms 28/29 those are
 * `85:3/0/6` and `86:3/0/6` — the single-cut settled datas in
 * `1_85.bin`/`1_86.bin`. The neighbouring datas (`...:4` appear, `...:5`
 * close, `...:1` slide-in, `...:7`/`...:8` variants) are multi-cut
 * animations and are never the static paint.
 *
 * Painters run `frame.spriteOps` through `paintRoP5Scene` and draw the
 * native texts over the art. When native sprites painted, no opaque fallback
 * card is drawn over them; the fallback card (headless `assets === null` path)
 * paints only when nothing painted. Missing assets silent-skip through
 * `paintRoP5Scene`, never throw.
 *
 * @module render/rop5/popup-paint
 */
import { paintRoP5Scene } from './scene.js';
import {
  describeCflBlit,
  paintCflBlit,
} from '../../../platform/primitives/cfl-draw.js';
import {
  ROP5_FONT_SLOTS,
  paintRop5TextBlock,
} from './typography.js';
import { ROP5_CHOICE_INFO_RECT } from '../ui/dialogue.js';
import { planRoP5ChoiceTimerFx } from './field.js';

function frozenRect(x, y, w, h) {
  return Object.freeze({ x, y, w, h });
}

function spriteEntry(set, data, role, panel) {
  return Object.freeze(panel ? { set, data, role, panel } : { set, data, role });
}

function hydration(panels, sprites, hideSets) {
  return Object.freeze({
    panels: Object.freeze([...panels]),
    sprites: Object.freeze(sprites),
    hideSets: Object.freeze([...hideSets]),
  });
}

/** Native Form 8 (`1_7.bin`) common-popup rest art: SET_27 band/icon/buttons. */
export const ROP5_FORM8_HYDRATION = hydration(
  ['cusUIDraw', 'SmallTxt_B', 'SmallTxt_S', 'MediumTxt_B', 'MediumTxt_S', 'LeftButtonTxt', 'RightButtonTxt', 'AllTouch', 'LeftButton', 'RightButton'],
  [
    spriteEntry(27, 3, 'modal-card'),
    spriteEntry(27, 7, 'modal-icon'),
    spriteEntry(27, 9, 'form-card', 'LeftButton'),
    spriteEntry(27, 13, 'form-card', 'RightButton'),
  ],
  [],
);

/** Native Form 28 (`1_27.bin`) item-popup rest art: SET_85 band/banner/frame + SET_1022 skip. */
export const ROP5_FORM28_HYDRATION = hydration(
  [],
  [
    spriteEntry(85, 3, 'modal-card'),
    spriteEntry(85, 0, 'modal-banner'),
    spriteEntry(85, 6, 'modal-item-frame'),
    spriteEntry(1022, 0, 'form-skip'),
  ],
  [],
);

/** Native Form 29 (`1_28.bin`) info-popup rest art: SET_86 band/banner/frame + SET_1022 skip. */
export const ROP5_FORM29_HYDRATION = hydration(
  [],
  [
    spriteEntry(86, 3, 'modal-card'),
    spriteEntry(86, 0, 'modal-banner'),
    spriteEntry(86, 6, 'modal-item-frame'),
    spriteEntry(1022, 0, 'form-skip'),
  ],
  [],
);

/** Native Form 59 (`1_58.bin`) modal-dialog rest art: SET_906 card + close. */
export const ROP5_FORM59_HYDRATION = hydration(
  ['pnlBg', 'pnlTouch_CloseBtn', 'pnlTouch_LeftBtn', 'pnlTouch_RightBtn'],
  [
    spriteEntry(906, 0, 'modal-card'),
    spriteEntry(906, 7, 'form-cancel', 'pnlTouch_CloseBtn'),
  ],
  [],
);

/** Form 59 single-button (OnlyText/confirm) bank: opaque 906:3 rest plate, not 906:4 appear cut. */
export const ROP5_FORM59_SINGLE_HYDRATION = hydration(
  ['pnlBg', 'pnlTouch_CloseBtn', 'pnlTouch_OkBtn'],
  [
    spriteEntry(906, 0, 'modal-card'),
    spriteEntry(906, 3, 'form-card', 'pnlTouch_OkBtn'),
  ],
  [],
);

/** Sprite sets static preloading must warm for the native popups + choice chrome. */
export const ROP5_POPUP_REQUIRED_SETS = Object.freeze([27, 28, 32, 85, 86, 564, 906, 918, 1022]);

/** Form 8 full-width SET_27 band (`1_7.bin` reg 6 rest rect). */
const FORM8_BAND = frozenRect(-159, 152, 1280, 276);
/**
 * Form 8 body text (common_popup N004): slot 0 small, centred at
 * (481, 322) in [125, 308, 712, 28], #ffffff with a #501b1a outline.
 */
const FORM8_BODY_TXT = frozenRect(125, 308, 712, 28);
/** Form 8 body panel clip (`1_7.bin` reg 9, 800x117 at (81, 264)). */
const FORM8_BODY_CLIP = frozenRect(81, 264, 800, 117);
const FORM8_BODY_OUTLINE = '#501b1a';
/** Form 8 Left/Right button plates (`27:9`/`27:13`) and `18`/`23` labels. */
const FORM8_LEFT_PLATE = frozenRect(190, 408, 262, 75);
const FORM8_RIGHT_PLATE = frozenRect(530, 408, 262, 75);
const FORM8_LEFT_LABEL = frozenRect(229, 418, 190, 48);
const FORM8_RIGHT_LABEL = frozenRect(569, 418, 190, 48);
const FORM8_YESNO_TYPES = new Set([1, 2, 4, 5, 9]);
const FORM8_ALLTOUCH_TYPES = new Set([0, 3, 8]);
/** Form 8 emblem anchor (`27:6`/`27:7` at (412, 180), 136x106). */
const FORM8_EMBLEM = frozenRect(412, 180, 136, 106);
/**
 * Form 8 genuine appear length when SET_27 is unmounted: the four appear
 * datas (`27:4` band, `27:7` emblem, `27:10`/`27:14` buttons) each play
 * 9 duration-0 cuts (`event_inquiry_lifecycle` f2 samples cut 4 at popup
 * age 4), then settle permanently to the rest datas (`27:3`/`27:6`/
 * `27:9`/`27:13`). The mounted datas win when present.
 */
const FORM8_APPEAR_TICKS = 9;

/** Form 59 centered card (`SET_906:0..2`, 423x365) and notice text box. */
const FORM59_CARD = frozenRect(251, 116, 423, 365);
const FORM59_CARD_CLIP = frozenRect(251, 116, 457, 391);
const FORM59_NOTICE = frozenRect(315, 161, 328, 214);
/** Form 59 close X (`reg 4`, `906:7/10` inside `reg 76` touch rect (612, 88, 120, 120)). */
const FORM59_CLOSE = frozenRect(634, 120, 67, 67);
/** Form 59 reg 8/reg 14 plates and reg 20 single-button plate. */
const FORM59_PLATE_LEFT = frozenRect(304, 395, 149, 69);
const FORM59_PLATE_RIGHT = frozenRect(506, 395, 149, 69);
const FORM59_PLATE_CENTER = frozenRect(403, 395, 149, 69);
const FORM59_LABEL_OFFSET = Object.freeze({ x: 17, y: 15, w: 113, h: 40 });

/** Form 28 (`1_27.bin`) reg 10 icon and reg 11/12 text rects. */
const FORM28_ICON = frozenRect(151, 217, 120, 120);
const FORM28_NAME = frozenRect(310, 225, 530, 55);
const FORM28_DESC = frozenRect(310, 267, 530, 55);
/** Form 29 (`1_28.bin`) reg 11 icon and reg 12/13 text rects. */
const FORM29_ICON = frozenRect(113, 217, 110, 110);
const FORM29_NAME = frozenRect(240, 220, 600, 55);
const FORM29_DESC = frozenRect(240, 263, 600, 55);
const FORM29_BADGE_DATAS = new Set([0, 1, 2]);
const POPUP_SKIP_IDLE_DATA = 0;
const POPUP_SKIP_PRESSED_DATA = 1;
const POPUP_TEXT_FILL = '#ffffff';
const POPUP_TEXT_OUTLINE = '#000000';
const FORM59_BUTTON_FILL = '#98d5ff';
const FORM59_BUTTON_OUTLINE = '#0e563d';
const ALIGN_CENTER_BOTH = 0x12; // CFL_ALIGN_HCENTRE | CFL_ALIGN_VCENTRE

function positiveSize(value, fallback) {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/** Live-surface size for one paint call (design space is 960x640). */
function viewSize(frame, plan) {
  const viewW = positiveSize(plan?.viewW ?? plan?.width ?? plan?.surface?.width ?? frame?.viewW, 960);
  const viewH = positiveSize(plan?.viewH ?? plan?.height ?? plan?.surface?.height ?? frame?.viewH, 640);
  return { viewW, viewH };
}

function textOf(value) {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') return textOf(value.text ?? value.label ?? value.title ?? value.name);
  return '';
}

function isClosePanel(panel) {
  return /close|cancel/i.test(String(panel ?? ''));
}

function paintScrim(ctx2d, view, color) {
  if (typeof ctx2d?.fillRect !== 'function') return 0;
  ctx2d.fillStyle = color;
  ctx2d.fillRect(0, 0, view.viewW, view.viewH);
  return 1;
}

/**
 * Native Form 8 scrim (`FillFullAlphaRect(0, 0, 0, 80)` @common_popup):
 * `#000000` at alpha 204/255 (80% black, N000), painted under
 * `save()/restore()` with an explicit `globalAlpha` so live browsers and
 * `createRop5TraceContext` both record `#000000` at alpha 204 — not an
 * opaque tinted `rgba(…)` fill at alpha 255.
 */
function paintForm8Scrim(ctx2d, view) {
  if (typeof ctx2d?.fillRect !== 'function') return 0;
  const canSave = typeof ctx2d.save === 'function';
  const prevAlpha = ctx2d.globalAlpha;
  if (canSave) ctx2d.save();
  try {
    ctx2d.globalAlpha = 204 / 255;
    ctx2d.fillStyle = '#000000';
    ctx2d.fillRect(0, 0, view.viewW, view.viewH);
  } finally {
    ctx2d.globalAlpha = prevAlpha === undefined ? 1 : prevAlpha;
    if (canSave && typeof ctx2d.restore === 'function') ctx2d.restore();
  }
  return 1;
}

/** Headless fallback card (only when no native sprite painted). */
function paintCardFallback(ctx2d, card) {
  if (!card || typeof ctx2d?.fillRect !== 'function') return 0;
  ctx2d.fillStyle = 'rgba(11, 17, 29, 0.86)';
  ctx2d.fillRect(card.x, card.y, card.w, card.h);
  if (typeof ctx2d.strokeRect === 'function') {
    ctx2d.lineWidth = 2;
    ctx2d.strokeStyle = '#d8c58d';
    ctx2d.strokeRect(card.x + 1, card.y + 1, Math.max(1, card.w - 2), Math.max(1, card.h - 2));
    ctx2d.lineWidth = 1;
    ctx2d.strokeStyle = 'rgba(216, 197, 141, 0.38)';
    ctx2d.strokeRect(card.x + 8, card.y + 8, Math.max(1, card.w - 16), Math.max(1, card.h - 16));
  }
  return 1;
}

function paintOps(ctx2d, ops, view, assets) {
  if (!assets || typeof assets.spriteSet !== 'function' || !ops?.length) return 0;
  try {
    return paintRoP5Scene(ctx2d, { ops, viewW: view.viewW, viewH: view.viewH }, assets) || 0;
  } catch {
    /* expected: a missing/malformed sprite set paints nothing (native silent skip) */
    return 0;
  }
}

/**
 * Paint ops under an explicit canvas clip rect (the native emblem panel
 * clip box `[412, 180, 136, 106]`; the scene op path does not carry
 * `op.clip` through, so the clip is applied at the canvas here).
 */
function paintOpsClipped(ctx2d, ops, view, assets, clip) {
  const canClip = clip && typeof ctx2d?.save === 'function' && typeof ctx2d?.restore === 'function'
    && typeof ctx2d?.beginPath === 'function' && typeof ctx2d?.rect === 'function'
    && typeof ctx2d?.clip === 'function';
  if (!canClip) return paintOps(ctx2d, ops, view, assets);
  ctx2d.save();
  try {
    ctx2d.beginPath();
    ctx2d.rect(clip.x, clip.y, clip.w, clip.h);
    ctx2d.clip();
    return paintOps(ctx2d, ops, view, assets);
  } finally {
    ctx2d.restore();
  }
}

function spriteOp(setNo, dataIdx, x, y, role = 'form-card', panel = null) {
  const op = {
    kind: 'sprite', stage: 'uiForm', role, x, y, sprite: { setNo, dataIdx, cutIdx: 0 },
  };
  if (panel) op.panel = panel;
  return op;
}

function dialogButtons(frame) {
  const dialogs = (frame?.buttons ?? []).filter((btn) => (
    btn && btn.kind !== 'card' && btn.panel !== 'pnlCard' && !isClosePanel(btn.panel)
  ));
  return dialogs.length > 0 ? dialogs : [{ panel: 'OkBtn', label: '확인' }];
}

function pressedNameOf(frame) {
  for (const value of [frame?.pressedPanel, frame?.heldPanel, frame?.pressedButton, frame?.held, frame?.pressed]) {
    if (typeof value === 'string' && value) return value;
  }
  return '';
}

function isPanelPressed(frame, btn, aliases) {
  if (btn?.pressed === true || btn?.held === true) return true;
  const pressed = pressedNameOf(frame);
  if (!pressed) return false;
  if (btn?.panel && pressed === btn.panel) return true;
  const low = pressed.toLowerCase();
  return aliases.some((alias) => low === alias.toLowerCase());
}

function buttonFor(frame, aliases) {
  const buttons = Array.isArray(frame?.buttons) ? frame.buttons : [];
  return buttons.find((btn) => aliases.some((alias) => (
    String(btn?.panel ?? '').toLowerCase() === alias.toLowerCase()
  ))) ?? null;
}

function buttonLabel(btn, fallback = '') {
  if (typeof btn?.label === 'string' && btn.label) return btn.label;
  const panel = String(btn?.panel ?? '');
  if (panel === 'LeftButton' || panel === 'pnlTouch_LeftBtn' || panel === 'YesBtn' || btn?.kind === 'yes') return '예';
  if (panel === 'RightButton' || panel === 'pnlTouch_RightBtn' || panel === 'NoBtn' || btn?.kind === 'no') return '아니오';
  if (panel === 'OkBtn' || panel === 'ConfirmBtn') return '확인';
  if (isClosePanel(panel)) return '닫기';
  return fallback;
}

/** Wireframe button plate for the headless fallback path only. */
function paintButtonPlate(ctx2d, rect) {
  if (typeof ctx2d?.fillRect !== 'function') return 0;
  ctx2d.fillStyle = 'rgba(22, 34, 54, 0.9)';
  ctx2d.fillRect(rect.x, rect.y, rect.w, rect.h);
  if (typeof ctx2d.strokeRect === 'function') {
    ctx2d.lineWidth = 1.5;
    ctx2d.strokeStyle = 'rgba(196, 214, 240, 0.78)';
    ctx2d.strokeRect(rect.x + 1, rect.y + 1, Math.max(1, rect.w - 2), Math.max(1, rect.h - 2));
  }
  return 1;
}

function paintPopupTextBlock(ctx2d, spec) {
  if (typeof ctx2d?.fillText !== 'function' || !spec?.text) return 0;
  const styled = typeof ctx2d.strokeText === 'function'
    ? spec
    : { ...spec, outline: null, strokeWidth: 0 };
  return paintRop5TextBlock(ctx2d, styled) > 0 ? 1 : 0;
}

function canApplyCanvasClip(ctx2d) {
  return typeof ctx2d?.save === 'function' && typeof ctx2d?.restore === 'function'
    && typeof ctx2d?.beginPath === 'function' && typeof ctx2d?.rect === 'function'
    && typeof ctx2d?.clip === 'function';
}

/** Paint a text spec under an exact panel clip rect (no 2px typography pad). */
function paintPopupTextClipped(ctx2d, spec, clipRect) {
  if (!canApplyCanvasClip(ctx2d)) return paintPopupTextBlock(ctx2d, spec);
  ctx2d.save();
  try {
    ctx2d.beginPath();
    ctx2d.rect(clipRect.x, clipRect.y, clipRect.w, clipRect.h);
    ctx2d.clip();
    return paintPopupTextBlock(ctx2d, spec);
  } finally {
    ctx2d.restore();
  }
}

/** Paint one native-metric RoP5 text box (no `maxW` 4th fillText argument). */
function paintPopupText(ctx2d, text, rect, font, style = {}) {
  if (!text) return 0;
  const spec = {
    text: String(text),
    font,
    x: rect.x,
    y: rect.y,
    w: rect.w,
    h: rect.h,
    align: style.align ?? 'left',
    valign: style.valign ?? 'top',
    fill: style.fill ?? POPUP_TEXT_FILL,
    outline: style.outline ?? POPUP_TEXT_OUTLINE,
    strokeWidth: style.strokeWidth ?? 2,
    wrap: style.wrap !== false,
    clip: style.clipRect ? false : style.clip !== false,
    alpha: style.alpha ?? 1,
  };
  if (Number.isFinite(style.maxLines)) spec.maxLines = style.maxLines;
  if (style.clipRect && rectLikeSize(style.clipRect)) return paintPopupTextClipped(ctx2d, spec, style.clipRect);
  return paintPopupTextBlock(ctx2d, spec);
}

function rectLikeSize(rect) {
  return Number.isFinite(rect?.x) && Number.isFinite(rect?.y)
    && Number.isFinite(rect?.w) && Number.isFinite(rect?.h) && rect.w > 0 && rect.h > 0;
}

/** Strip raw `\\x07<d>` / `\\x0b` colour-tag controls from Form 8 body text. */
function stripForm8ColourTags(text) {
  return String(text).replace(/\x07\d?/g, '').replace(/\x0b/g, '');
}

function popupTypeOf(frame) {
  for (const value of [frame?.popupType, frame?.commonType]) {
    if (Number.isFinite(value)) return Math.trunc(Number(value));
  }
  const buttons = Array.isArray(frame?.buttons) ? frame.buttons : [];
  return buttons.some((btn) => /^(LeftButton|RightButton|YesBtn|NoBtn)$/i.test(String(btn?.panel ?? ''))) ? 1 : 0;
}

function form8ShowsButtons(frame, type) {
  if (FORM8_YESNO_TYPES.has(type)) return true;
  if (FORM8_ALLTOUCH_TYPES.has(type)) return false;
  const buttons = Array.isArray(frame?.buttons) ? frame.buttons : [];
  return buttons.some((btn) => /^(LeftButton|RightButton|YesBtn|NoBtn)$/i.test(String(btn?.panel ?? '')));
}

function isForm59Frame(frame, ops) {
  if (frame?.formId === 59) return true;
  if (frame?.screen === 'gameover' || frame?.screen === 'timeup') return true;
  if ((ops ?? []).some((op) => op?.sprite?.setNo === 906)) return true;
  return (frame?.buttons ?? []).some((btn) => String(btn?.panel ?? '').startsWith('pnlTouch_'));
}

function isForm8Frame(frame, ops) {
  if (frame?.formId === 8) return true;
  if (isForm59Frame(frame, ops)) return false;
  if ((ops ?? []).some((op) => op?.sprite?.setNo === 27)) return true;
  if (frame?.screen === 'popup') return true;
  return (frame?.buttons ?? []).some((btn) => /^(LeftButton|RightButton|AllTouch)$/.test(String(btn?.panel ?? '')));
}

/** Normalize Form 8 ops: band at its anchored rect, buttons only on Yes/No. */
function form8Ops(frame, type, showButtons) {
  const out = [];
  let bandAdded = false;
  for (const op of frame?.spriteOps ?? []) {
    const sprite = op?.sprite;
    const isButtonSprite = sprite?.setNo === 27 && sprite.dataIdx >= 9 && sprite.dataIdx <= 16;
    const isButtonPanel = /^(LeftButton|RightButton)$/i.test(String(op?.panel ?? ''));
    if (isButtonSprite || isButtonPanel) continue;
    if (sprite?.setNo === 27 && sprite.dataIdx >= 0 && sprite.dataIdx <= 5) {
      if (!bandAdded && sprite.dataIdx === 3) {
        out.push({ ...op, x: FORM8_BAND.x, y: FORM8_BAND.y });
        bandAdded = true;
      }
      continue;
    }
    out.push(op);
  }
  if (!bandAdded) out.unshift(spriteOp(27, 3, FORM8_BAND.x, FORM8_BAND.y, 'modal-card'));
  if (!showButtons) return out;
  const leftBtn = buttonFor(frame, ['LeftButton', 'LeftBtn', 'YesBtn']);
  const rightBtn = buttonFor(frame, ['RightButton', 'RightBtn', 'NoBtn']);
  const leftPressed = isPanelPressed(frame, leftBtn, ['LeftButton', 'LeftBtn', 'YesBtn', 'pnlLeftButton']);
  const rightPressed = isPanelPressed(frame, rightBtn, ['RightButton', 'RightBtn', 'NoBtn', 'pnlRightButton']);
  out.push(spriteOp(27, leftPressed ? 10 : 9, FORM8_LEFT_PLATE.x, FORM8_LEFT_PLATE.y, 'form-card', 'LeftButton'));
  out.push(spriteOp(27, rightPressed ? 14 : 13, FORM8_RIGHT_PLATE.x, FORM8_RIGHT_PLATE.y, 'form-card', 'RightButton'));
  return out;
}

function firstTickOf(values) {
  for (const value of values) {
    if (Number.isFinite(value) && value >= 0) return Math.trunc(value);
  }
  return null;
}

/** Live animation tick for popup/choice sprites (frame or view tick/age). */
function frameAnimTick(frame) {
  return firstTickOf([
    frame?.tick, frame?.animTick, frame?.popupTick, frame?.modalTick, frame?.frameTick,
    frame?.frameCounter, frame?.animFrame, frame?.age, frame?.vmView?.tick, frame?.vmView?.frame,
    frame?.content?.tick, frame?.info?.tick,
  ]);
}

/** Mounted SET_27 sprite data, or null when the set is unmounted. */
function form8SpriteDataOf(assets, dataIdx) {
  if (typeof assets?.spriteSet !== 'function') return null;
  try {
    const parsed = assets.spriteSet(27);
    return parsed?.spriteDatas?.[dataIdx] ?? parsed?.datas?.[dataIdx] ?? null;
  } catch {
    /* expected: an unmounted set keeps the caller cut */
    return null;
  }
}

function form8CutCountOf(data) {
  return Number.isInteger(data?.cutCount) && data.cutCount > 0
    ? Math.min(data.cutCount, data.cuts.length)
    : data.cuts.length;
}

/** Total ticks one SET_27 data plays (`sum(duration + 1)` per cut). */
function form8DataTicksOf(data) {
  if (!Array.isArray(data?.cuts) || data.cuts.length === 0) return 0;
  let total = 0;
  for (let index = 0; index < form8CutCountOf(data); index += 1) {
    const duration = data.cuts[index]?.duration;
    total += (Number.isFinite(duration) ? Math.max(0, Math.trunc(duration)) : 0) + 1;
  }
  return total;
}

/** Cut a fresh SET_27 anim reaches after `tick` steps (duration-aware). */
function form8SteppedCutOf(data, tick) {
  if (!Array.isArray(data?.cuts) || data.cuts.length === 0 || !(tick > 0)) return 0;
  const cycle = form8DataTicksOf(data);
  if (!(cycle > 0)) return 0;
  let remaining = tick % cycle;
  for (let index = 0; index < form8CutCountOf(data); index += 1) {
    const duration = data.cuts[index]?.duration;
    const hold = (Number.isFinite(duration) ? Math.max(0, Math.trunc(duration)) : 0) + 1;
    if (remaining < hold) return index;
    remaining -= hold;
  }
  return 0;
}

/**
 * Form 8 genuine appear window in popup-age ticks: the mounted `27:4`
 * leg total (9 duration-0 cuts), falling back to the shipped 9 when the
 * set is unmounted. Ages below the window paint the appear datas at
 * their stepped cuts; ages at/after it paint the rest datas.
 */
function form8AppearWindowOf(assets) {
  const ticks = form8DataTicksOf(form8SpriteDataOf(assets, 4));
  return ticks > 0 ? ticks : FORM8_APPEAR_TICKS;
}

/** Stepped cut of one SET_27 appear data at popup age `tick` (0 when unmounted). */
function form8AppearCutOf(assets, dataIdx, tick) {
  const data = form8SpriteDataOf(assets, dataIdx);
  return data ? form8SteppedCutOf(data, tick) : 0;
}

function form8EmblemOp(frame, ops, assets) {
  const existing = ops.find((op) => op?.sprite?.setNo === 27
    && (op.sprite.dataIdx === 6 || op.sprite.dataIdx === 7)) ?? null;
  const tick = frameAnimTick(frame);
  const baseCut = Number.isInteger(existing?.sprite?.cutIdx) ? existing.sprite.cutIdx : 0;
  const emblemData = tick !== null && tick > 0 ? form8SpriteDataOf(assets, 6) : null;
  // The rest emblem anim starts only after the 9-tick band appear leg
  // (argC 36 at popup age 45 in the native Yes/No frame).
  const restTick = tick !== null && tick > 0 ? Math.max(0, tick - form8AppearWindowOf(assets)) : tick;
  const cutIdx = emblemData ? form8SteppedCutOf(emblemData, restTick) : baseCut;
  if (existing) {
    existing.sprite = { ...existing.sprite, dataIdx: 6, cutIdx };
    return null;
  }
  return {
    kind: 'sprite', stage: 'uiForm', role: 'form8-emblem', x: FORM8_EMBLEM.x, y: FORM8_EMBLEM.y,
    clip: { x: FORM8_EMBLEM.x, y: FORM8_EMBLEM.y, w: FORM8_EMBLEM.w, h: FORM8_EMBLEM.h },
    sprite: { setNo: 27, dataIdx: 6, cutIdx },
  };
}

function form8BodyText(frame) {
  return textOf(frame?.body) || textOf(frame?.popupText) || textOf(frame?.message)
    || textOf(frame?.text) || textOf(frame?.modalTitle) || textOf(frame?.title);
}

/**
 * Materialise each empty paragraph as one blank (space) line: the shared
 * typography layout counts empty paragraphs in the centred block height
 * but emits no fillText run for them, so a leading `\n` body (SET_39 row
 * 79) would lose its first line box entirely.
 */
function materializeBlankParagraphs(text) {
  return String(text).split('\n').map((para) => (para === '' ? ' ' : para)).join('\n');
}

function paintForm8Text(ctx2d, frame, type) {
  const text = stripForm8ColourTags(form8BodyText(frame));
  if (!text) return 0;
  // DrawMediumTxt @0x12e4ac literal pools: type 0 (save) is white on
  // #501b1a; every other type is #ff7800 on #080908.
  const orange = Number.isInteger(type) && type !== 0;
  return paintPopupText(ctx2d, materializeBlankParagraphs(text), FORM8_BODY_TXT, ROP5_FONT_SLOTS.slot0.small, {
    align: 'center',
    valign: 'middle',
    fill: orange ? '#ff7800' : POPUP_TEXT_FILL,
    outline: orange ? '#080908' : FORM8_BODY_OUTLINE,
    wrap: true,
    clipRect: FORM8_BODY_CLIP,
  });
}

function isForm8EmblemOp(op) {
  const sprite = op?.sprite;
  return sprite?.setNo === 27 && (sprite.dataIdx === 6 || sprite.dataIdx === 7 || sprite.dataIdx === 8);
}

function isForm8ButtonOp(op) {
  const sprite = op?.sprite;
  return sprite?.setNo === 27 && sprite.dataIdx >= 9 && sprite.dataIdx <= 16;
}

/**
 * Emblem ops to paint after the body text: a caller 27:6/7 normalises to
 * rest 27:6, a caller 27:8 icon is preserved, and with no caller icon the
 * synthesised 27:6 emblem at (412, 180) is used (live assets only).
 */
function form8EmblemOpsFor(frame, emblemOps, assets) {
  if (!assets) return emblemOps;
  const hasCore = emblemOps.some((op) => op.sprite.dataIdx === 6 || op.sprite.dataIdx === 7);
  if (hasCore) {
    form8EmblemOp(frame, emblemOps, assets);
    return emblemOps;
  }
  if (emblemOps.length > 0) return emblemOps;
  const emblem = form8EmblemOp(frame, [], assets);
  return emblem ? [...emblemOps, emblem] : emblemOps;
}

function paintForm8Buttons(ctx2d, frame, nativePainted) {
  let painted = 0;
  if (!nativePainted) {
    painted += paintButtonPlate(ctx2d, FORM8_LEFT_PLATE);
    painted += paintButtonPlate(ctx2d, FORM8_RIGHT_PLATE);
  }
  const leftBtn = buttonFor(frame, ['LeftButton', 'LeftBtn', 'YesBtn']);
  const rightBtn = buttonFor(frame, ['RightButton', 'RightBtn', 'NoBtn']);
  painted += paintPopupText(ctx2d, buttonLabel(leftBtn, '예'), FORM8_LEFT_LABEL, ROP5_FONT_SLOTS.slot0.small, {
    align: 'center', valign: 'middle', wrap: false, clip: true, outline: '#b96e35',
  });
  painted += paintPopupText(ctx2d, buttonLabel(rightBtn, '아니오'), FORM8_RIGHT_LABEL, ROP5_FONT_SLOTS.slot0.small, {
    align: 'center', valign: 'middle', wrap: false, clip: true, outline: '#8a3929',
  });
  return painted;
}

/**
 * Form 8 appear-phase ops at popup age `tick`: the genuine appear datas
 * (`27:4` band, `27:7` badge, `27:10`/`27:14` Yes/No buttons when the
 * type shows them) at their rest anchors, each at the cut a fresh anim
 * reaches after `tick` NextCut steps (the cut FX scale/alpha about each
 * part centre yields the native appear geometry, e.g. cut 4 at age 4
 * in `event_inquiry_lifecycle` f2).
 */
function form8AppearOps(showButtons, tick, assets) {
  const appearOp = (dataIdx, x, y, role, panel = null) => {
    const op = spriteOp(27, dataIdx, x, y, role, panel);
    op.sprite.cutIdx = form8AppearCutOf(assets, dataIdx, tick);
    return op;
  };
  const emblem = appearOp(7, FORM8_EMBLEM.x, FORM8_EMBLEM.y, 'modal-icon');
  // The emblem panel clips its appear art to the emblem rect (native
  // clip `[412, 180, 136, 106]` on the 27:7 appear op).
  emblem.clip = { x: FORM8_EMBLEM.x, y: FORM8_EMBLEM.y, w: FORM8_EMBLEM.w, h: FORM8_EMBLEM.h };
  const ops = [
    appearOp(4, FORM8_BAND.x, FORM8_BAND.y, 'modal-card'),
    emblem,
  ];
  if (showButtons) {
    ops.push(appearOp(10, FORM8_LEFT_PLATE.x, FORM8_LEFT_PLATE.y, 'form-card', 'LeftButton'));
    ops.push(appearOp(14, FORM8_RIGHT_PLATE.x, FORM8_RIGHT_PLATE.y, 'form-card', 'RightButton'));
  }
  return ops;
}

/**
 * Form 8 type-1 intuition HUD (`IntuBut` row @0x12ecd4; regs 25/29/32):
 * the SET_918 panel + icon sprites and the SET_1183 count rendered by
 * `DrawIntuitionItemCount @0x1425a4` — bitmap digits (image 9, 19x27 per
 * digit) in the two-digit box at (886, 107), clamped at 99 with the
 * image-10 `+` glyph appended past it for values above 99. The digit
 * run is centred in the box (the shared number-lane rule), so a single
 * digit lands on the box centre and two digits fill it exactly.
 */
const FORM8_INTU_DIGIT_BOX = frozenRect(886, 107, 38, 27);
const FORM8_INTU_DIGIT_W = 19;
const FORM8_INTU_DIGIT_H = 27;
function form8IntuitionCount(frame) {
  for (const value of [frame?.vmView?.intuition, frame?.vmView?.intuNum, frame?.intuition, frame?.intuNum]) {
    if (Number.isFinite(value)) return value;
  }
  return null;
}

function paintForm8IntuitionIcon(ctx2d, assets) {
  if (typeof assets?.imageAt !== 'function') return 0;
  const icon = assets.imageAt(1183, 10);
  const drawable = icon?.drawable ?? icon;
  const w = icon?.w ?? drawable?.w ?? drawable?.width;
  const h = icon?.h ?? drawable?.h ?? drawable?.height;
  if (!drawable || !(w > 0) || !(h > 0)) return 0;
  const plan = describeCflBlit({
    imgW: w, imgH: h, sx: 0, sy: 0, sw: w, sh: h,
    dx: 924, dy: 107, align: 9,
    fx: { flags: 0, scaleX: 100, scaleY: 100, alpha: 100 },
  });
  return paintCflBlit(ctx2d, plan, drawable);
}

/** SET_1183 bitmap digit run for the clamped Form 8 intuition count. */
function paintForm8IntuitionDigits(ctx2d, assets, text) {
  if (typeof assets?.imageAt !== 'function' || !text) return 0;
  const strip = assets.imageAt(1183, 9);
  const drawable = strip?.drawable ?? strip;
  const w = strip?.w ?? drawable?.w ?? drawable?.width;
  const h = strip?.h ?? drawable?.h ?? drawable?.height;
  if (!drawable || !(w > 0) || !(h > 0)) return 0;
  const totalW = text.length * FORM8_INTU_DIGIT_W;
  const startX = Math.trunc(FORM8_INTU_DIGIT_BOX.x + (FORM8_INTU_DIGIT_BOX.w - totalW) / 2);
  let painted = 0;
  for (let i = 0; i < text.length; i += 1) {
    const digit = text.charCodeAt(i) - 0x30;
    if (digit < 0 || digit > 9) continue;
    const plan = describeCflBlit({
      imgW: w, imgH: h,
      sx: digit * FORM8_INTU_DIGIT_W, sy: 0, sw: FORM8_INTU_DIGIT_W, sh: FORM8_INTU_DIGIT_H,
      dx: startX + i * FORM8_INTU_DIGIT_W, dy: FORM8_INTU_DIGIT_BOX.y, align: 0,
      fx: { flags: 0, scaleX: 100, scaleY: 100, alpha: 100 },
    });
    painted += paintCflBlit(ctx2d, plan, drawable);
  }
  return painted;
}

function paintForm8Intuition(ctx2d, frame, view, assets) {
  const count = form8IntuitionCount(frame);
  if (count !== null && count <= 0) return 0;
  let painted = paintOps(ctx2d, [
    spriteOp(918, 16, 750, 142, 'form-intuition'),
    spriteOp(918, 10, 834, 97, 'form-intuition-icon'),
  ], view, assets);
  if (count === null) {
    // No count on the frame: the legacy plate-only lane (panel + glyph).
    painted += paintForm8IntuitionIcon(ctx2d, assets);
    return painted;
  }
  const value = Math.max(1, Math.trunc(count));
  if (value > 99) painted += paintForm8IntuitionIcon(ctx2d, assets);
  painted += paintForm8IntuitionDigits(ctx2d, assets, String(Math.min(99, value)));
  return painted;
}

function paintForm8Popup(ctx2d, frame, view, assets) {
  const type = popupTypeOf(frame);
  const showButtons = form8ShowsButtons(frame, type);
  const tick = frameAnimTick(frame);
  if (Number.isInteger(tick) && tick > 0 && tick < form8AppearWindowOf(assets)) {
    // Appear still playing (popup age 1..8 of the genuine 9-tick leg):
    // scrim + appear art at the stepped cut, no body/Yes/No text. Age 0
    // (and a missing tick) is the settled/hydrated rest convention.
    let painted = paintForm8Scrim(ctx2d, view);
    const appearOps = form8AppearOps(showButtons, tick, assets);
    const emblemOps = appearOps.filter(isForm8EmblemOp);
    const otherOps = appearOps.filter((op) => !isForm8EmblemOp(op));
    let spritePainted = paintOps(ctx2d, otherOps.slice(0, 1), view, assets);
    spritePainted += paintOpsClipped(ctx2d, emblemOps, view, assets, FORM8_EMBLEM);
    spritePainted += paintOps(ctx2d, otherOps.slice(1), view, assets);
    painted += spritePainted;
    if (spritePainted === 0) painted += paintCardFallback(ctx2d, FORM8_BAND);
    return painted;
  }
  const ops = form8Ops(frame, type, showButtons);
  const emblemOps = form8EmblemOpsFor(frame, ops.filter(isForm8EmblemOp), assets);
  const buttonOps = ops.filter(isForm8ButtonOp);
  const restOps = ops.filter((op) => !isForm8EmblemOp(op) && !isForm8ButtonOp(op));
  // Native Form 8 draw order (common_popup_variants N000..N005): scrim,
  // 27:3 band, body text, 27:6 emblem at (412, 180), then Yes/No buttons.
  let painted = paintForm8Scrim(ctx2d, view);
  let spritePainted = paintOps(ctx2d, restOps, view, assets);
  painted += spritePainted;
  if (spritePainted === 0) painted += paintCardFallback(ctx2d, FORM8_BAND);
  painted += paintForm8Text(ctx2d, frame, type);
  const emblemPainted = paintOps(ctx2d, emblemOps, view, assets);
  spritePainted += emblemPainted;
  painted += emblemPainted;
  // Native order interleaves each plate sprite with its label text.
  let buttonPainted = 0;
  if (showButtons && assets) {
    for (const op of buttonOps) {
      buttonPainted += paintOps(ctx2d, [op], view, assets);
      const isLeft = String(op.panel ?? '').toLowerCase().includes('left');
      const btn = buttonFor(frame, isLeft ? ['LeftButton', 'LeftBtn', 'YesBtn'] : ['RightButton', 'RightBtn', 'NoBtn']);
      buttonPainted += paintPopupText(
        ctx2d, buttonLabel(btn, isLeft ? '예' : '아니오'),
        isLeft ? FORM8_LEFT_LABEL : FORM8_RIGHT_LABEL,
        ROP5_FONT_SLOTS.slot0.small,
        {
          align: 'center', valign: 'middle', wrap: false, clip: true,
          outline: isLeft ? '#b96e35' : '#8a3929',
        },
      );
    }
    if (buttonPainted === 0) buttonPainted += paintForm8Buttons(ctx2d, frame, false);
  } else if (showButtons) {
    buttonPainted += paintForm8Buttons(ctx2d, frame, spritePainted > 0);
  }
  spritePainted += buttonPainted;
  painted += buttonPainted;
  if (type === 1) painted += paintForm8Intuition(ctx2d, frame, view, assets);
  return painted;
}

function normalizeForm59Ops(ops) {
  const out = [];
  let cardData = 0;
  let cardFound = false;
  for (const op of ops ?? []) {
    const sprite = op?.sprite;
    if (sprite?.setNo !== 906) {
      out.push(op);
      continue;
    }
    const data = sprite.dataIdx;
    if (data >= 0 && data <= 2) {
      if (!cardFound) {
        cardData = data;
        cardFound = true;
      }
      continue;
    }
    if (data >= 3 && data <= 10) continue;
    out.push(op);
  }
  return { out, cardData };
}

function form59Modes(frame) {
  const costToken = frame?.screen === 'gameover' || frame?.screen === 'timeup';
  const rawType = Number(frame?.popupType);
  const explicitType = Number.isInteger(rawType) ? rawType : null;
  // ShowPopup_OnlyText __StartUp @0x1763d8: sub 2 is the two-button
  // layout (reg 8/14 plates + close), sub 0/1 the single-button layouts.
  const yesNo = explicitType === 2 || frame?.popupSubType === 2;
  const onlyText = !costToken && !yesNo && (frame?.offline === true || frame?.onlyText === true
    || explicitType === 0 || frame?.popupSubType === 0);
  return { onlyText, costToken, yesNo };
}

/**
 * Form 59 supplements/anchors the centered card, close X (906:7/10), and the
 * reg 8/14 plates (906:4 idle / 906:6 pressed; reg 20 centered single button 906:3/6).
 */
function supplementForm59Ops(frame, ops) {
  if (!isForm59Frame(frame, ops)) return ops;
  const modes = form59Modes(frame);
  const { out, cardData } = normalizeForm59Ops(ops);
  const cardOp = spriteOp(906, cardData, FORM59_CARD.x, FORM59_CARD.y, 'modal-card');
  cardOp.clip = { ...FORM59_CARD_CLIP };
  out.unshift(cardOp);
  if (!modes.onlyText) {
    const closeBtn = buttonFor(frame, ['pnlTouch_CloseBtn', 'CloseBtn', 'close']);
    const closePressed = isPanelPressed(frame, closeBtn, ['pnlTouch_CloseBtn', 'CloseBtn', 'pnlCloseBtn', 'close', 'cancel']);
    out.push(spriteOp(906, closePressed ? 10 : 7, FORM59_CLOSE.x, FORM59_CLOSE.y, 'form-cancel', 'pnlTouch_CloseBtn'));
  }
  if (modes.costToken) {
    const hasSprite = (dataIdx) => out.some((op) => op?.sprite?.setNo === 906
      && op.sprite.dataIdx === dataIdx);
    if (!hasSprite(29)) out.push(spriteOp(906, 29, 454, 165, 'modal-token-emblem'));
    if (!hasSprite(20)) out.push(spriteOp(906, 20, 420, 331, 'modal-token-cost'));
  }
  const dialogs = dialogButtons(frame);
  if (modes.yesNo) {
    const left = dialogs[0] ?? null;
    const right = dialogs[1] ?? null;
    const leftPressed = isPanelPressed(frame, left, ['pnlTouch_LeftBtn', 'LeftButton', 'LeftBtn', 'YesBtn']);
    const rightPressed = isPanelPressed(frame, right, ['pnlTouch_RightBtn', 'RightButton', 'RightBtn', 'NoBtn']);
    out.push(spriteOp(906, leftPressed ? 6 : 3, FORM59_PLATE_LEFT.x, FORM59_PLATE_LEFT.y, 'form-card', 'pnlTouch_LeftBtn'));
    out.push(spriteOp(906, rightPressed ? 6 : 3, FORM59_PLATE_RIGHT.x, FORM59_PLATE_RIGHT.y, 'form-card', 'pnlTouch_RightBtn'));
  } else if (dialogs.length === 1) {
    const btn = dialogs[0];
    const pressed = isPanelPressed(frame, btn, ['pnlTouch_LeftBtn', 'LeftButton', 'OkBtn', 'ConfirmBtn', 'CenterBtn']);
    out.push(spriteOp(906, pressed ? 6 : 3, FORM59_PLATE_CENTER.x, FORM59_PLATE_CENTER.y, 'form-card', btn.panel ?? null));
  } else {
    const left = dialogs[0] ?? null;
    const right = dialogs[1] ?? null;
    const leftPressed = isPanelPressed(frame, left, ['pnlTouch_LeftBtn', 'LeftButton', 'LeftBtn', 'YesBtn', 'OkBtn']);
    const rightPressed = isPanelPressed(frame, right, ['pnlTouch_RightBtn', 'RightButton', 'RightBtn', 'NoBtn']);
    out.push(spriteOp(906, leftPressed ? 6 : 3, FORM59_PLATE_LEFT.x, FORM59_PLATE_LEFT.y, 'form-card', left?.panel ?? 'pnlTouch_LeftBtn'));
    out.push(spriteOp(906, rightPressed ? 6 : 3, FORM59_PLATE_RIGHT.x, FORM59_PLATE_RIGHT.y, 'form-card', right?.panel ?? 'pnlTouch_RightBtn'));
  }
  return out;
}

function form59NoticeText(frame) {
  return textOf(frame?.body) || textOf(frame?.popupText) || textOf(frame?.text)
    || textOf(frame?.message) || textOf(frame?.notice);
}

function form59TitleText(frame) {
  return textOf(frame?.modalTitle) || textOf(frame?.title);
}

const FORM59_ONLYTEXT = frozenRect(255, 205, 450, 152);
const FORM59_COSTTEXT = frozenRect(315, 215, 328, 160);
const FORM59_COST_COUNT = frozenRect(461, 340, 60, 20);

function form59NoticeRect(modes) {
  if (modes.onlyText) return FORM59_ONLYTEXT;
  if (modes.costToken) return FORM59_COSTTEXT;
  return FORM59_NOTICE;
}

function form59TextRect(y, h) {
  return frozenRect(FORM59_NOTICE.x, y, FORM59_NOTICE.w, h);
}

function paintForm59Notice(ctx2d, frame, modes) {
  const title = form59TitleText(frame);
  const body = form59NoticeText(frame);
  const rect = form59NoticeRect(modes);
  if (modes.onlyText || modes.costToken) {
    const text = body || title;
    return text ? paintPopupText(ctx2d, text, rect, ROP5_FONT_SLOTS.slot1, {
      align: 'center', valign: 'middle', wrap: true, clip: true,
    }) : 0;
  }
  let painted = 0;
  if (title && body && title !== body) {
    painted += paintPopupText(ctx2d, title, form59TextRect(rect.y, 48), ROP5_FONT_SLOTS.slot1, {
      align: 'center', valign: 'middle', wrap: true, clip: true,
    });
    painted += paintPopupText(ctx2d, body, form59TextRect(rect.y + 48, rect.h - 48), ROP5_FONT_SLOTS.slot1, {
      align: 'center', valign: 'middle', wrap: true, clip: true,
    });
    return painted;
  }
  const text = body || title;
  if (text) {
    painted += paintPopupText(ctx2d, text, rect, ROP5_FONT_SLOTS.slot1, {
      align: 'center', valign: 'middle', wrap: true, clip: true,
    });
  }
  return painted;
}

function paintForm59Cost(ctx2d, frame, modes) {
  if (!modes.costToken) return 0;
  const cost = String(frame?.vmView?.cost ?? 0);
  return paintPopupText(ctx2d, cost, FORM59_COST_COUNT, ROP5_FONT_SLOTS.slot1, {
    align: 'center', valign: 'middle', wrap: false, clip: true,
  });
}

function form59PlateRect(index, count) {
  if (count === 1) return FORM59_PLATE_CENTER;
  return index === 0 ? FORM59_PLATE_LEFT : FORM59_PLATE_RIGHT;
}

function form59LabelRect(plate) {
  return frozenRect(
    plate.x + FORM59_LABEL_OFFSET.x,
    plate.y + FORM59_LABEL_OFFSET.y,
    FORM59_LABEL_OFFSET.w,
    FORM59_LABEL_OFFSET.h,
  );
}

function paintForm59Buttons(ctx2d, frame, nativePainted, modes = null) {
  const dialogs = dialogButtons(frame);
  let painted = 0;
  if (modes?.yesNo) {
    const labels = dialogs.length >= 2
      ? [buttonLabel(dialogs[0], '예'), buttonLabel(dialogs[1], '아니오')]
      : ['예', '아니오'];
    const plates = [FORM59_PLATE_LEFT, FORM59_PLATE_RIGHT];
    for (let i = 0; i < 2; i += 1) {
      if (!nativePainted) painted += paintButtonPlate(ctx2d, plates[i]);
      painted += paintPopupText(ctx2d, labels[i], form59LabelRect(plates[i]), ROP5_FONT_SLOTS.slot1, {
        align: 'center', valign: 'middle', wrap: false, clip: true,
        fill: '#ffd598', outline: '#3d560e',
      });
    }
    if (!nativePainted) {
      painted += paintPopupText(ctx2d, '닫기', FORM59_CLOSE, ROP5_FONT_SLOTS.slot1, {
        align: 'center', valign: 'middle', wrap: false, clip: true,
      });
    }
    return painted;
  }
  const count = Math.min(dialogs.length, 2);
  for (let i = 0; i < count; i += 1) {
    const btn = dialogs[i];
    const plate = form59PlateRect(i, dialogs.length);
    if (!nativePainted) painted += paintButtonPlate(ctx2d, plate);
    const label = buttonLabel(btn);
    if (!label) continue;
    painted += paintPopupText(ctx2d, label, form59LabelRect(plate), ROP5_FONT_SLOTS.slot1, {
      align: 'center',
      valign: 'middle',
      wrap: false,
      clip: true,
      fill: FORM59_BUTTON_FILL,
      outline: FORM59_BUTTON_OUTLINE,
    });
  }
  if (!nativePainted) {
    const closeBtn = buttonFor(frame, ['pnlTouch_CloseBtn', 'CloseBtn', 'CancelBtn', 'close']);
    if (closeBtn) {
      painted += paintPopupText(ctx2d, buttonLabel(closeBtn, '닫기'), FORM59_CLOSE, ROP5_FONT_SLOTS.slot1, {
        align: 'center', valign: 'middle', wrap: false, clip: true,
      });
    }
  }
  return painted;
}

function paintForm59Popup(ctx2d, frame, view, assets) {
  const ops = supplementForm59Ops(frame, frame?.spriteOps ?? []);
  const modes = form59Modes(frame);
  let painted = paintForm8Scrim(ctx2d, view);
  if (modes.yesNo) {
    // Native sub-2 order: card, close, left plate + label, right plate +
    // label, then the notice text.
    const dialogs = dialogButtons(frame);
    const labels = dialogs.length >= 2
      ? [buttonLabel(dialogs[0], '예'), buttonLabel(dialogs[1], '아니오')]
      : ['예', '아니오'];
    const plates = [FORM59_PLATE_LEFT, FORM59_PLATE_RIGHT];
    const isPlate = (op) => op?.sprite?.setNo === 906
      && (op.sprite.dataIdx === 3 || op.sprite.dataIdx === 6)
      && (op.x === plates[0].x || op.x === plates[1].x);
    const headOps = ops.filter((op) => !isPlate(op));
    const plateOps = ops.filter(isPlate);
    let spritePainted = paintOps(ctx2d, headOps, view, assets);
    painted += spritePainted;
    if (spritePainted === 0) painted += paintCardFallback(ctx2d, FORM59_CARD);
    for (let i = 0; i < 2; i += 1) {
      const platePainted = paintOps(ctx2d, plateOps.filter((op) => op.x === plates[i].x), view, assets);
      spritePainted += platePainted;
      painted += platePainted;
      if (platePainted === 0) painted += paintButtonPlate(ctx2d, plates[i]);
      painted += paintPopupText(ctx2d, labels[i], form59LabelRect(plates[i]), ROP5_FONT_SLOTS.slot1, {
        align: 'center', valign: 'middle', wrap: false, clip: true,
        fill: '#ffd598', outline: '#3d560e',
      });
    }
    painted += paintForm59Notice(ctx2d, frame, modes);
    return painted;
  }
  const spritePainted = paintOps(ctx2d, ops, view, assets);
  const nativePainted = spritePainted > 0;
  painted += spritePainted;
  if (!nativePainted) painted += paintCardFallback(ctx2d, FORM59_CARD);
  painted += paintForm59Notice(ctx2d, frame, modes);
  painted += paintForm59Cost(ctx2d, frame, modes);
  painted += paintForm59Buttons(ctx2d, frame, nativePainted, modes);
  return painted;
}

/**
 * Paint a native modal popup: Form 8 common popup (SET_27 band, Slot 0 text,
 * Yes/No buttons only on types 1/2/4/5/9) or Form 59 dialog (centered SET_906
 * card, Slot 1 text/buttons) over a translucent dim scrim.
 * @param {any} ctx2d
 * @param {any} frame router paint frame (`modalTitle`, `body`, `card`, `buttons`, `spriteOps`, `popupType`)
 * @param {any} plan `{ viewW, viewH }` live-surface plan
 * @param {any} assets scene assets adapter, or null for the headless fallback
 * @returns {number} painted count
 */
export function paintRoP5NativeModal(ctx2d, frame, plan, assets) {
  if (!ctx2d || !frame) return 0;
  const view = viewSize(frame, plan);
  if (isForm8Frame(frame, frame.spriteOps ?? [])) return paintForm8Popup(ctx2d, frame, view, assets);
  return paintForm59Popup(ctx2d, frame, view, assets);
}

function infoRecordOf(frame) {
  if (frame?.info && typeof frame.info === 'object') return frame.info;
  if (frame?.content && typeof frame.content === 'object') return frame.content;
  return {};
}

function firstNonNegInt(values) {
  for (const value of values) {
    if (Number.isInteger(value) && value >= 0) return value;
  }
  return null;
}

/** Raw item/info image request (`frame.info.imgSet`/`imgNo`, or `info.img`). */
function infoImageRequest(frame) {
  const info = infoRecordOf(frame);
  const nested = info.img && typeof info.img === 'object' ? info.img : null;
  const setNo = firstNonNegInt([
    info.imgSet, info.imgSetNo, info.set, nested?.set, nested?.setNo, frame?.imgSet,
  ]);
  if (setNo === null) return null;
  const imgNo = firstNonNegInt([
    info.imgNo, info.imgIndex, info.frame, nested?.frame, nested?.imgNo, frame?.imgNo,
  ]);
  return { setNo, imgNo: imgNo ?? 0 };
}

function pageFrameHidden(frame) {
  const info = infoRecordOf(frame);
  if (info.pageFrameShown === false || frame?.pageFrameShown === false) return true;
  if (info.pageFrameShown === true || frame?.pageFrameShown === true) return false;
  if (frame?.screen === 'popupChar') return true;
  return info.kind === 'char' || info.page === 4;
}

function isForm29Frame(frame, ops) {
  if (Number.isInteger(frame?.formId)) return frame.formId === 29;
  if (frame?.screen === 'popupInfo' || frame?.screen === 'popupChar') return true;
  return (ops ?? []).some((op) => op?.sprite?.setNo === 86);
}

function isSkipPressed(frame) {
  if (/skip/i.test(pressedNameOf(frame))) return true;
  const buttons = Array.isArray(frame?.buttons) ? frame.buttons : [];
  return buttons.some((btn) => /skip/i.test(String(btn?.panel ?? '')) && (btn?.pressed === true || btn?.held === true));
}

/** Hide the op204 SET_86 badge and swap SET_1022 to its pressed cut when held. */
function normalizeInfoOps(frame, ops) {
  const hideBadge = pageFrameHidden(frame);
  const skipHeld = isSkipPressed(frame);
  const out = [];
  for (const op of ops ?? []) {
    const sprite = op?.sprite;
    if (hideBadge && sprite?.setNo === 86 && FORM29_BADGE_DATAS.has(sprite.dataIdx)) continue;
    if (skipHeld && sprite?.setNo === 1022 && sprite.dataIdx === POPUP_SKIP_IDLE_DATA) {
      out.push({ ...op, sprite: { ...sprite, dataIdx: POPUP_SKIP_PRESSED_DATA } });
      continue;
    }
    out.push(op);
  }
  return out;
}

function paintInfoItemImage(ctx2d, frame, ops, assets) {
  const request = infoImageRequest(frame);
  if (!request || typeof assets?.imageAt !== 'function') return 0;
  const img = assets.imageAt(request.setNo, request.imgNo);
  if (!img) return 0;
  const drawable = img.drawable ?? img;
  const w = img.w ?? drawable?.w ?? drawable?.width;
  const h = img.h ?? drawable?.h ?? drawable?.height;
  if (!drawable || !(w > 0) || !(h > 0)) return 0;
  const rect = isForm29Frame(frame, ops) ? FORM29_ICON : FORM28_ICON;
  const plan = describeCflBlit({
    imgW: w, imgH: h, sx: 0, sy: 0, sw: w, sh: h,
    dx: rect.x + Math.round(rect.w / 2),
    dy: rect.y + Math.round(rect.h / 2),
    align: ALIGN_CENTER_BOTH,
    fx: { flags: 0x100, scaleX: 100, scaleY: 100, alpha: 100 },
  });
  return paintCflBlit(ctx2d, plan, drawable);
}

/** Headless fallback card (no synthetic acquire strip). */
function paintInfoFallbackCard(ctx2d, view) {
  const card = { x: 72, y: 64, w: Math.max(0, view.viewW - 144), h: Math.max(0, view.viewH - 128) };
  return paintCardFallback(ctx2d, card);
}

function paintInfoTexts(ctx2d, frame, ops) {
  const info = infoRecordOf(frame);
  const title = textOf(info.title) || textOf(info.name) || textOf(frame?.title);
  const desc = textOf(info.text) || textOf(info.desc) || textOf(info.description) || textOf(frame?.body);
  const form29 = isForm29Frame(frame, ops);
  const nameRect = form29 ? FORM29_NAME : FORM28_NAME;
  const descRect = form29 ? FORM29_DESC : FORM28_DESC;
  let painted = 0;
  if (title) {
    painted += paintPopupText(ctx2d, title, nameRect, ROP5_FONT_SLOTS.slot0.big, {
      align: 'left', valign: 'top', wrap: true, clip: true,
    });
  }
  if (desc) {
    painted += paintPopupText(ctx2d, desc, descRect, ROP5_FONT_SLOTS.slot0.small, {
      align: 'left', valign: 'top', wrap: true, clip: false,
    });
  }
  return painted;
}

const ACQ_SKIP_SET = 1022;
const ACQ_SKIP_POS = Object.freeze({ x: 844, y: 583 });
const ACQ_FORM28_SPEC = Object.freeze({
  setNo: 85,
  band: Object.freeze({ x: 0, y: 145, base: 3, clip: Object.freeze({ x: 0, y: 145, w: 960, h: 261 }) }),
  header: Object.freeze({ x: 0, y: 147, base: 0, clip: Object.freeze({ x: 0, y: 147, w: 120, h: 33 }) }),
  frame: Object.freeze({ x: 116, y: 188, base: 6, clip: Object.freeze({ x: 116, y: 188, w: 190, h: 177 }) }),
  icon: FORM28_ICON,
  title: FORM28_NAME,
  desc: FORM28_DESC,
});
const ACQ_FORM29_SPEC = Object.freeze({
  setNo: 86,
  band: Object.freeze({ x: 0, y: 169, base: 3, clip: Object.freeze({ x: 0, y: 169, w: 960, h: 213 }) }),
  header: Object.freeze({ x: 0, y: 177, base: 0, clip: Object.freeze({ x: 0, y: 177, w: 130, h: 29 }) }),
  frame: Object.freeze({ x: 90, y: 196, base: 6, clip: Object.freeze({ x: 90, y: 196, w: 156, h: 151 }) }),
  icon: FORM29_ICON,
  title: FORM29_NAME,
  desc: FORM29_DESC,
});
const ACQ_SPECS = Object.freeze({
  item: ACQ_FORM28_SPEC,
  info: ACQ_FORM29_SPEC,
  char: ACQ_FORM29_SPEC,
});

function requestSetList(assets, sets) {
  if (typeof assets?.requestSet !== 'function') return;
  for (const setNo of sets) {
    try {
      assets.requestSet(setNo);
    } catch {
      /* expected: an unavailable mount skips prefetch silently */
    }
  }
}

function acquisitionKind(frame) {
  const info = infoRecordOf(frame);
  if (frame?.screen === 'popupChar' || info.kind === 'char' || info.page === 4) return 'char';
  if (frame?.screen === 'popupInfo' || frame?.formId === 29 || info.kind === 'info') return 'info';
  return 'item';
}

function paintBlackDim(ctx2d, view, alpha) {
  if (typeof ctx2d?.fillRect !== 'function') return 0;
  const previous = ctx2d.globalAlpha;
  ctx2d.fillStyle = '#000000';
  ctx2d.globalAlpha = alpha;
  ctx2d.fillRect(0, 0, view.viewW, view.viewH);
  ctx2d.globalAlpha = previous;
  return 1;
}

function acquirePhaseState(frame, tick) {
  const raw = frame?.acquirePhase ?? frame?.popupPhase ?? frame?.infoPhase ?? frame?.phase;
  if (typeof raw === 'string') {
    const low = raw.trim().toLowerCase();
    if (['appear', 'in', 'enter', 'show'].includes(low)) return 1;
    if (['close', 'closing', 'out', 'leave', 'hide'].includes(low)) return 2;
    if (['idle', 'rest', 'loop', 'hold'].includes(low)) return 0;
  }
  if (frame?.closing === true || frame?.close === true || frame?.popupClosing === true) return 2;
  if (frame?.appearing === true || frame?.appear === true) return 1;
  if (tick === null || tick === undefined) return 0;
  return tick < 10 ? 1 : 0;
}

function acquireSkipState(frame, tick) {
  for (const value of [
    frame?.skippable, frame?.canSkip, frame?.showSkip,
    frame?.info?.skippable, frame?.info?.canSkip,
  ]) {
    if (value === false) return null;
  }
  const pressed = isSkipPressed(frame);
  const dataIdx = pressed ? POPUP_SKIP_PRESSED_DATA : POPUP_SKIP_IDLE_DATA;
  // SET_1022:0 loop durations: first cut holds 36 ticks, then 1 tick/cut
  // (cycle 60) — at tick 45 the cut is 10, not 45 % 25.
  let cutIdx = 0;
  if (Number.isFinite(tick) && tick >= 0) {
    const steps = Math.trunc(tick);
    cutIdx = pressed ? steps % 8 : (steps % 60 <= 35 ? 0 : Math.min(24, (steps % 60) - 35));
  }
  return { dataIdx, cutIdx };
}

function acquireSpriteOps(kind, tick, phase, skip) {
  const spec = ACQ_SPECS[kind] ?? ACQ_FORM28_SPEC;
  const cutIdx = phase === 0 ? 0 : (Number.isFinite(tick) && tick >= 0 ? Math.trunc(tick) : 0);
  const make = (part, role) => {
    const op = spriteOp(spec.setNo, part.base + phase, part.x, part.y, role);
    op.sprite.cutIdx = cutIdx;
    if (part.clip) op.clip = { ...part.clip };
    return op;
  };
  const ops = [
    make(spec.band, 'modal-card'),
    make(spec.header, 'modal-banner'),
    make(spec.frame, 'modal-item-frame'),
  ];
  if (skip) {
    const skipOp = spriteOp(ACQ_SKIP_SET, skip.dataIdx, ACQ_SKIP_POS.x, ACQ_SKIP_POS.y, 'form-skip');
    skipOp.sprite.cutIdx = skip.cutIdx;
    skipOp.clip = { x: ACQ_SKIP_POS.x, y: ACQ_SKIP_POS.y, w: 116, h: 48 };
    ops.push(skipOp);
  }
  return ops;
}

/**
 * Acquire fade step: the native icon/text alpha advances one 10% step
 * per Form Draw (draw-driven counter, like the Form 43 numeral), not
 * per Process tick. An explicit prior-draw count on the frame wins;
 * otherwise the frame tick is the rendered-frame age (host frames tick
 * and draw together), preserving the legacy ramp.
 */
function acquireFadeAlpha(frame, tick) {
  const drawStep = firstFiniteLane([
    frame?.drawCount, frame?.drawTick, frame?.draws,
    frame?.info?.drawCount, frame?.vmView?.drawCount, frame?.content?.drawCount,
  ]);
  const step = drawStep !== null ? drawStep + 1 : tick;
  if (step === null || step === undefined) return 1;
  return Math.min(1, Math.max(0.1, step / 10));
}

function firstFiniteLane(values) {
  for (const value of values) {
    if (Number.isFinite(value) && value >= 0) return Math.trunc(value);
  }
  return null;
}

function paintAcquireIcon(ctx2d, frame, iconRect, alpha, assets) {
  const request = infoImageRequest(frame);
  if (!request || typeof assets?.imageAt !== 'function') return 0;
  let img = null;
  try {
    assets.requestImage?.(request.setNo, request.imgNo);
    img = assets.imageAt(request.setNo, request.imgNo);
  } catch {
    /* expected: missing acquisition art paints no icon */
    return 0;
  }
  if (!img) return 0;
  const drawable = img.drawable ?? img;
  const w = img.w ?? drawable?.w ?? drawable?.width;
  const h = img.h ?? drawable?.h ?? drawable?.height;
  if (!drawable || !(w > 0) || !(h > 0)) return 0;
  const alphaPct = Math.round(alpha * 100);
  const plan = describeCflBlit({
    imgW: w, imgH: h, sx: 0, sy: 0, sw: w, sh: h,
    dx: iconRect.x + Math.round(iconRect.w / 2),
    dy: iconRect.y + Math.round(iconRect.h / 2),
    align: ALIGN_CENTER_BOTH,
    fx: { flags: 0x100, scaleX: 100, scaleY: 100, alpha: alphaPct },
  });
  // The native icon panel clips its image to the icon rect.
  if (!canApplyCanvasClip(ctx2d)) return paintCflBlit(ctx2d, plan, drawable);
  ctx2d.save();
  try {
    ctx2d.beginPath();
    ctx2d.rect(iconRect.x, iconRect.y, iconRect.w, iconRect.h);
    ctx2d.clip();
    return paintCflBlit(ctx2d, plan, drawable);
  } finally {
    ctx2d.restore();
  }
}

function paintAcquireTexts(ctx2d, frame, spec, alpha) {
  const info = infoRecordOf(frame);
  const title = textOf(info.title) || textOf(info.name) || textOf(frame?.title);
  const desc = textOf(info.text) || textOf(info.desc) || textOf(info.description) || textOf(frame?.body);
  // Form 29's panels carry the opposite styles to Form 28: its upper
  // FileName panel draws the SET_39 sentence in the small orange style
  // and the lower FileDsc panel draws the entry caption in the big
  // yellow style (`_pnlFileNameTxt__OnDraw` / `_pnlFileDscTxt__OnDraw`).
  const form29 = spec === ACQ_FORM29_SPEC;
  const upperStyle = form29
    ? { font: ROP5_FONT_SLOTS.slot0.small, maxLines: 2, fill: '#eb7410' }
    : { font: ROP5_FONT_SLOTS.slot0.big, maxLines: 1, fill: '#ecba22' };
  const lowerStyle = form29
    ? { font: ROP5_FONT_SLOTS.slot0.big, maxLines: 1, fill: '#ecba22' }
    : { font: ROP5_FONT_SLOTS.slot0.small, maxLines: 2, fill: '#eb7410' };
  let painted = 0;
  if (title) {
    painted += paintPopupText(ctx2d, title, spec.title, upperStyle.font, {
      align: 'left', valign: 'middle', wrap: true, clip: true, maxLines: upperStyle.maxLines, alpha,
      fill: upperStyle.fill, outline: '#321c14',
    });
  }
  if (desc) {
    painted += paintPopupText(ctx2d, desc, spec.desc, lowerStyle.font, {
      align: 'left', valign: 'middle', wrap: true, clip: false, maxLines: lowerStyle.maxLines, alpha,
      fill: lowerStyle.fill, outline: '#321c14',
    });
  }
  return painted;
}

function paintNativeAcquirePopup(ctx2d, frame, view, assets) {
  const kind = acquisitionKind(frame);
  const spec = ACQ_SPECS[kind] ?? ACQ_FORM28_SPEC;
  const tick = frameAnimTick(frame);
  const phase = acquirePhaseState(frame, tick);
  const alpha = acquireFadeAlpha(frame, tick);
  requestSetList(assets, ROP5_POPUP_REQUIRED_SETS);
  // Native Forms 28/29 draw no dim rect: the band sprites are the first ops.
  let painted = 0;
  const ops = acquireSpriteOps(kind, tick, phase, acquireSkipState(frame, tick));
  const skipOps = ops.filter((op) => op.role === 'form-skip');
  const bodyOps = ops.filter((op) => op.role !== 'form-skip');
  painted += paintOps(ctx2d, bodyOps, view, assets);
  painted += paintAcquireIcon(ctx2d, frame, spec.icon, alpha, assets);
  painted += paintAcquireTexts(ctx2d, frame, spec, alpha);
  painted += paintOps(ctx2d, skipOps, view, assets);
  return painted;
}

function paintInfoFallbackPopup(ctx2d, frame, view, assets) {
  let painted = paintScrim(ctx2d, view, 'rgba(3, 6, 12, 0.7)');
  const rawOps = frame.spriteOps ?? [];
  const ops = normalizeInfoOps(frame, rawOps);
  const spritePainted = paintOps(ctx2d, ops, view, assets);
  painted += spritePainted;
  if (spritePainted === 0) painted += paintInfoFallbackCard(ctx2d, view);
  painted += paintInfoItemImage(ctx2d, frame, rawOps, assets);
  painted += paintInfoTexts(ctx2d, frame, rawOps);
  return painted;
}

/**
 * Paint a native info popup (Form 28 item SET_85 / Form 29 info+char SET_86)
 * over the 80% black dim: band/header/frame triples plus SET_1022 TouchSkip at
 * (844, 583), and the icon/text inside the native rects. Headless assets keep
 * the legacy fallback card.
 * @param {any} ctx2d
 * @param {any} frame router paint frame (`info`, `spriteOps`, `title`/`body`)
 * @param {any} plan `{ viewW, viewH }` live-surface plan
 * @param {any} assets scene assets adapter, or null for the headless fallback
 * @returns {number} painted count
 */
export function paintRoP5NativeInfoPopup(ctx2d, frame, plan, assets) {
  if (!ctx2d || !frame) return 0;
  const view = viewSize(frame, plan);
  if (assets) return paintNativeAcquirePopup(ctx2d, frame, view, assets);
  return paintInfoFallbackPopup(ctx2d, frame, view, assets);
}

const CHOICE_DATA = Object.freeze({
  pressedAnimate: 0,
  rest: 1,
  appear: 2,
  selected: 3,
  unselected: 4,
});
const CHOICE_PHASE_DATA = Object.freeze({
  appear: CHOICE_DATA.appear,
  in: CHOICE_DATA.appear,
  enter: CHOICE_DATA.appear,
  shimmer: CHOICE_DATA.rest,
  loop: CHOICE_DATA.rest,
  idle: CHOICE_DATA.rest,
  rest: CHOICE_DATA.rest,
  press: CHOICE_DATA.pressedAnimate,
  pressed: CHOICE_DATA.pressedAnimate,
  selected: CHOICE_DATA.selected,
  choose: CHOICE_DATA.selected,
  unselected: CHOICE_DATA.unselected,
  close: CHOICE_DATA.unselected,
  closing: CHOICE_DATA.unselected,
});

function choiceOptionsOf(choiceRows, pressedIdx, extraOptions) {
  if (Array.isArray(choiceRows)) {
    const options = { ...(extraOptions ?? {}) };
    if (Number.isInteger(pressedIdx)) options.pressedIdx = pressedIdx;
    else if (pressedIdx && typeof pressedIdx === 'object') Object.assign(options, pressedIdx);
    return { rows: choiceRows, options };
  }
  if (choiceRows && typeof choiceRows === 'object') {
    const options = { ...choiceRows, ...(extraOptions ?? {}) };
    const rows = Array.isArray(options.rows) ? options.rows : options.choiceRows;
    if (Number.isInteger(pressedIdx)) options.pressedIdx = pressedIdx;
    else if (pressedIdx && typeof pressedIdx === 'object') Object.assign(options, pressedIdx);
    return { rows: Array.isArray(rows) ? rows : null, options };
  }
  return { rows: null, options: {} };
}

function choicePhaseData(phase) {
  if (typeof phase !== 'string') return null;
  return CHOICE_PHASE_DATA[phase.trim().toLowerCase()] ?? null;
}

function choiceRowAnimation(options, idx) {
  const anim = options.choiceAnim ?? options.anim ?? options.choiceAnimation ?? null;
  if (Array.isArray(anim)) return anim[idx] ?? null;
  if (!anim || typeof anim !== 'object') return anim;
  if (Array.isArray(anim.rows)) return anim.rows[idx] ?? null;
  if (Array.isArray(anim.states)) return anim.states[idx] ?? null;
  if (Array.isArray(anim.phases)) return anim.phases[idx] ?? null;
  const perRow = anim[idx] ?? anim[String(idx)];
  return perRow ?? anim;
}

function choiceCutIdx(tick, fallback) {
  if (Number.isFinite(tick) && tick >= 0) return Math.trunc(tick);
  return Number.isInteger(fallback) && fallback >= 0 ? fallback : 0;
}

function choiceFlagData(row, options, idx, anim, phase) {
  const pressed = idx === (Number.isInteger(options.pressedIdx) ? options.pressedIdx : -1)
    || row?.pressed === true || anim?.pressed === true;
  if (pressed) return CHOICE_DATA.pressedAnimate;
  const closing = row?.closing === true || row?.close === true || anim?.closing === true
    || anim?.close === true || anim?.unselected === true || phase === 'close';
  if (closing) return CHOICE_DATA.unselected;
  const selected = row?.selected === true || anim?.selected === true || idx === options.selectedIdx;
  return selected ? CHOICE_DATA.selected : CHOICE_DATA.rest;
}

function choiceDataIndex(row, options, idx, anim, phase) {
  const phaseData = choicePhaseData(phase);
  if (phaseData !== null) return phaseData;
  if (Number.isInteger(anim?.dataIdx)) return anim.dataIdx;
  if (Number.isInteger(anim)) return anim;
  return choiceFlagData(row, options, idx, anim, phase);
}

/** SET_32:0 pressed-animation cut at `steps` ticks (29 cuts x 3 ticks, last cut 5 ticks; cycle 92). */
function choicePressedCut(steps) {
  const s = Math.max(0, Math.trunc(steps) || 0) % 92;
  return s < 87 ? Math.floor(s / 3) : 29;
}

function choiceRowFlags(row, options, idx, anim) {
  return {
    pressed: idx === (Number.isInteger(options.pressedIdx) ? options.pressedIdx : -1)
      || row?.pressed === true || anim?.pressed === true,
    closing: row?.closing === true || row?.close === true || anim?.closing === true
      || anim?.close === true || anim?.unselected === true,
    selected: row?.selected === true || anim?.selected === true || idx === options.selectedIdx,
  };
}

function choiceSpriteCut(dataIdx, tick, idx, stagger, rawCut) {
  if (!Number.isFinite(tick)) return choiceCutIdx(tick, rawCut);
  if (dataIdx === CHOICE_DATA.pressedAnimate) return choicePressedCut(tick);
  if (dataIdx === CHOICE_DATA.rest) return 0;
  if (dataIdx === CHOICE_DATA.appear) return Math.max(0, Math.min(11, tick - idx * stagger));
  return Math.max(0, Math.min(12, tick - 12 - idx * stagger));
}

function choiceAnimationSprite(row, options, idx) {
  const anim = choiceRowAnimation(options, idx);
  // A per-row anim tick (e.g. ticks since that row was pressed) wins
  // over the frame-global tick, which would mis-cut the pressed leg.
  const tick = Number.isFinite(anim?.tick) ? Math.trunc(anim.tick)
    : (Number.isFinite(options.tick) ? Math.trunc(options.tick) : null);
  const phase = anim?.phase ?? anim?.state ?? row?.phase ?? row?.state ?? null;
  const stagger = Number.isFinite(anim?.stagger) ? Math.trunc(anim.stagger) : 4;
  const flags = choiceRowFlags(row, options, idx, anim);
  // The appear leg (SET_32:2, 12 cuts) staggers 4 ticks per row; rows
  // settle to the rest plate (32:1) once their leg ends.
  if (!flags.pressed && !flags.closing && !flags.selected && Number.isFinite(tick)
    && tick < 12 + idx * stagger && !Number.isInteger(anim?.dataIdx)) {
    return { dataIdx: CHOICE_DATA.appear, cutIdx: Math.max(0, Math.min(11, tick - idx * stagger)) };
  }
  const dataIdx = choiceDataIndex(row, options, idx, anim, phase);
  return { dataIdx, cutIdx: choiceSpriteCut(dataIdx, tick, idx, stagger, anim?.cutIdx ?? row?.cutIdx) };
}

function choiceRowOp(width, row, idx, options) {
  // Native plate anchor: the row container sits 11px above its text panel
  // (Form 18 reg 0 y=160 over reg 6 y=171), clipped to the surface width.
  const textY = row.text?.y ?? ((row.touch?.y ?? 171) + 6);
  const plateY = Math.round(textY - 11);
  const sprite = choiceAnimationSprite(row, options, idx);
  return {
    kind: 'sprite',
    stage: 'uiOverlay',
    role: 'choice-chrome',
    x: Math.round((width - 1350) / 2) + 36,
    y: plateY,
    clip: { x: 0, y: plateY, w: width, h: 85 },
    sprite: { setNo: 32, dataIdx: sprite.dataIdx, cutIdx: sprite.cutIdx },
  };
}

function isPressedName(options, pattern) {
  const name = options.pressedPanel ?? options.heldPanel ?? options.pressedButton ?? '';
  return typeof name === 'string' && pattern.test(name);
}

function choiceBackLogOp(options) {
  const pressed = options.backlogPressed === true || options.backLogPressed === true
    || isPressedName(options, /backlog/i);
  // Anchored on the native `_pnlInfoBut` touch rect (Form 18 reg 62 /
  // Form 19 reg 80, `1_17.bin`/`1_18.bin`): the SET_564 sprite rest/press
  // pair (datas 0/3) sits at the rect origin.
  const rect = ROP5_CHOICE_INFO_RECT;
  return {
    kind: 'sprite',
    stage: 'uiOverlay',
    role: 'choice-backlog',
    x: rect.x,
    y: rect.y,
    rect,
    clip: { x: rect.x, y: rect.y, w: 143, h: 46 },
    sprite: { setNo: 564, dataIdx: pressed ? 3 : 0, cutIdx: 0 },
  };
}

function choiceIntuitionShown(options, rows) {
  return options.intuition === true || options.showIntuition === true
    || options.intuitionVisible === true || typeof options.intuition === 'number'
    || rows.some((row) => row?.intuition === true || row?.showIntuition === true);
}

/**
 * Whether the choice timer chrome is active. An explicit inactive lane
 * (`choiceTimer: false/null`, `{active:false}`, `timerActive: false`)
 * turns it off; absent lanes keep the legacy always-planned timer the
 * static select probes draw.
 */
function choiceTimerActive(options) {
  if (options.timerActive === false || options.choiceTimerActive === false) return false;
  if (options.timerActive === true || options.choiceTimerActive === true) return true;
  const timer = options.choiceTimer;
  if (timer === false || timer === null) return false;
  if (timer && typeof timer === 'object'
    && (timer.active === false || timer.on === false || timer.show === false || timer.enabled === false)) {
    return false;
  }
  return true;
}

/** Intuition item count for the `DrawIntuitionItemCount` digit lane. */
function choiceIntuitionCount(options) {
  const lanes = [
    options.intuitionCount, options.intuNum, options.intuitionNum,
    typeof options.intuition === 'number' ? options.intuition : null,
    options.vmView?.intuition, options.vmView?.intuNum,
  ];
  for (const value of lanes) {
    if (Number.isFinite(value)) return Math.trunc(value);
  }
  return null;
}

/** SET_918:0 shipped durations (30 cuts x 0, last cut 10; cycle 41). */
const INTUITION_BUTTON_DURATIONS = Object.freeze([...Array(30).fill(0), 10]);

function intuitionButtonCut(step) {
  const cycle = INTUITION_BUTTON_DURATIONS.reduce((sum, d) => sum + d + 1, 0);
  let pos = ((Math.trunc(step) % cycle) + cycle) % cycle;
  for (let i = 0; i < INTUITION_BUTTON_DURATIONS.length; i += 1) {
    const span = INTUITION_BUTTON_DURATIONS[i] + 1;
    if (pos < span) return i;
    pos -= span;
  }
  return 0;
}

/**
 * `DrawIntuitionItemCount` digits + `+` glyph for the no-timer intuition
 * variant: SET_1183 crops (19x27) centred in the 38px count box at
 * (900, countY), clamped at 99 with the image-10 glyph past the run.
 */
function choiceIntuitionDigitOps(options, three) {
  const count = choiceIntuitionCount(options);
  if (count === null || count <= 0) return [];
  const countY = three ? 79 : 99;
  const boxX = 900;
  const value = Math.min(99, count);
  const text = String(value);
  const totalW = text.length * 19;
  const startX = boxX + Math.trunc((38 - totalW) / 2);
  const ops = [];
  if (count > 99) {
    ops.push({
      kind: 'blit',
      stage: 'uiOverlay',
      role: 'choice-intuition-plus',
      el: {
        setNo: 1183, imgNo: 10, box: { x: startX + totalW + 1, y: countY }, align: 9,
        fx: {
          flags: 0, scaleX: 100, scaleY: 100, rot: 0, alpha: 100, blend: null, gray: 0, tintColor: null, transforms: [],
        },
      },
    });
  }
  for (let i = 0; i < text.length; i += 1) {
    const digit = text.charCodeAt(i) - 0x30;
    ops.push({
      kind: 'clip',
      stage: 'uiOverlay',
      role: 'choice-intuition-digit',
      el: {
        setNo: 1183, imgNo: 9, sx: digit * 19, sy: 0, sw: 19, sh: 27,
        box: { x: startX + i * 19, y: countY },
      },
    });
  }
  return ops;
}

/**
 * Native select intuition cluster (Forms 18/19 regs 33..46 / 71..82):
 * the 918:12 icon plate, one 918:2 button per answer row (op origin at
 * the row panel, part offset +52/+46), and the 918:15 count plate.
 * Anchors shift 20px up on the three-row form.
 */
function choiceIntuitionOps(options, rows) {
  if (!choiceIntuitionShown(options, rows)) return [];
  const three = rows.length >= 3;
  const iconY = three ? 70 : 90;
  const plateY = three ? 117 : 137;
  const buttonOrigins = three ? [94, 174, 255] : [113, 199];
  // No-timer intuition variant: the settled 918:10 icon, the clamped
  // 1183 count digits, animated 918:0 row buttons and the 918:13 plate
  // (the timed variant below keeps 918:12/2/15).
  const noTimer = !choiceTimerActive(options);
  const ops = [{
    kind: 'sprite',
    stage: 'uiOverlay',
    role: 'choice-intuition-icon',
    x: 849,
    y: iconY,
    clip: { x: 849, y: iconY, w: 56, h: 47 },
    sprite: { setNo: 918, dataIdx: noTimer ? 10 : 12, cutIdx: 0 },
  }];
  if (noTimer) ops.push(...choiceIntuitionDigitOps(options, three));
  const buttonStep = Number.isFinite(options.intuitionTick) ? options.intuitionTick : options.tick;
  const buttonCut = noTimer ? intuitionButtonCut(Number.isFinite(buttonStep) ? buttonStep : 0) : 0;
  rows.forEach((row, idx) => {
    const oy = buttonOrigins[idx] ?? 113;
    ops.push({
      kind: 'sprite',
      stage: 'uiOverlay',
      role: 'choice-intuition',
      x: 826,
      y: oy,
      clip: { x: 826, y: oy, w: 134, h: 180 },
      sprite: { setNo: 918, dataIdx: noTimer ? 0 : 2, cutIdx: buttonCut },
    });
  });
  ops.push({
    kind: 'sprite',
    stage: 'uiOverlay',
    role: 'choice-intuition-count',
    x: 879,
    y: plateY,
    clip: { x: 879, y: plateY, w: 81, h: 24 },
    sprite: { setNo: 918, dataIdx: noTimer ? 13 : 15, cutIdx: 0 },
  });
  return ops;
}

/** Question TalkBox (`5:0` big box at y=395, settled cut after the 6-tick open leg). */
function choiceTalkBoxOp(width, options) {
  const tick = Number.isFinite(options.tick) ? Math.max(0, Math.trunc(options.tick)) : 0;
  const idle = Math.max(0, tick - 6);
  const rest = idle % 65;
  const cutIdx = rest <= 30 ? 0 : Math.min(34, rest - 30);
  return {
    kind: 'sprite',
    stage: 'uiOverlay',
    role: 'choice-talk-box',
    x: 0,
    y: 395,
    clip: { x: 0, y: 395, w: width, h: 245 },
    sprite: { setNo: 5, dataIdx: 0, cutIdx, tick },
  };
}

/** Choice timer (11:0 sprite + 656 digits) via the shared field timer plan. */
function choiceTimerChromeOps(width, options) {
  if (!choiceTimerActive(options)) return [];
  const tick = Number.isFinite(options.tick) ? Math.trunc(options.tick) : 0;
  const timer = options.choiceTimer ?? { remainingMs: 0, motion: { action: 0 }, cutIdx: 0, tick };
  return planRoP5ChoiceTimerFx(timer, null, width, tick);
}

/**
 * Native choice-row chrome: SET_32 plates (`1_17.bin`/`1_18.bin`, appear 2 ->
 * shimmer 0 -> press 1 -> selected 3 / unselected 4) at the native `baseY-9`
 * anchor, plus the top-left SET_564 BackLog control and optional SET_918
 * intuition badge.
 * @param {number} W surface width (960 design space)
 * @param {any} choiceRows rows carrying `touch`/`text` rects
 * @param {number|object} [pressedIdx] pressed row index (or options object)
 * @param {object} [extraOptions] animation/backlog/intuition options
 * @returns {any[]} sprite ops for the `uiOverlay` stage
 */
export function planRoP5ChoiceChromeOps(W, choiceRows, pressedIdx = -1, extraOptions = {}) {
  const width = Number.isFinite(W) && W > 0 ? W : 960;
  const { rows, options } = choiceOptionsOf(choiceRows, pressedIdx, extraOptions);
  if (!rows) return [];
  const liveRows = rows.filter(Boolean);
  const ops = liveRows.map((row, idx) => choiceRowOp(width, row, idx, options));
  ops.push(choiceBackLogOp(options));
  ops.push(choiceTalkBoxOp(width, options));
  ops.push(...choiceTimerChromeOps(width, options));
  ops.push(...choiceIntuitionOps(options, liveRows));
  return ops;
}
