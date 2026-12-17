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
const FORM8_BODY_OUTLINE = '#501b1a';
/** Form 8 Left/Right button plates (`27:9`/`27:13`) and `18`/`23` labels. */
const FORM8_LEFT_PLATE = frozenRect(190, 408, 262, 75);
const FORM8_RIGHT_PLATE = frozenRect(530, 408, 262, 75);
const FORM8_LEFT_LABEL = frozenRect(229, 423, 190, 48);
const FORM8_RIGHT_LABEL = frozenRect(569, 423, 190, 48);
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
const FORM59_CARD = frozenRect(268, 137, 423, 365);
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
    clip: style.clip !== false,
    alpha: style.alpha ?? 1,
  };
  if (Number.isFinite(style.maxLines)) spec.maxLines = style.maxLines;
  return paintPopupTextBlock(ctx2d, spec);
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
  const cutIdx = emblemData ? form8SteppedCutOf(emblemData, tick) : baseCut;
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

function paintForm8Text(ctx2d, frame) {
  const text = stripForm8ColourTags(form8BodyText(frame));
  if (!text) return 0;
  return paintPopupText(ctx2d, text, FORM8_BODY_TXT, ROP5_FONT_SLOTS.slot0.small, {
    align: 'center',
    valign: 'middle',
    fill: POPUP_TEXT_FILL,
    outline: FORM8_BODY_OUTLINE,
    wrap: true,
    clip: true,
    maxLines: 1,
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
    align: 'center', valign: 'middle', wrap: false, clip: true,
  });
  painted += paintPopupText(ctx2d, buttonLabel(rightBtn, '아니오'), FORM8_RIGHT_LABEL, ROP5_FONT_SLOTS.slot0.small, {
    align: 'center', valign: 'middle', wrap: false, clip: true,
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
  painted += paintForm8Text(ctx2d, frame);
  const emblemPainted = paintOps(ctx2d, emblemOps, view, assets);
  spritePainted += emblemPainted;
  painted += emblemPainted;
  const buttonPainted = paintOps(ctx2d, buttonOps, view, assets);
  spritePainted += buttonPainted;
  painted += buttonPainted;
  if (showButtons) painted += paintForm8Buttons(ctx2d, frame, spritePainted > 0);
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
  const onlyText = !costToken && (frame?.offline === true || frame?.onlyText === true
    || explicitType === 0 || frame?.popupSubType === 0);
  return { onlyText, costToken };
}

/**
 * Form 59 supplements/anchors the centered card, close X (906:7/10), and the
 * reg 8/14 plates (906:4 idle / 906:6 pressed; reg 20 centered single button 906:3/6).
 */
function supplementForm59Ops(frame, ops) {
  if (!isForm59Frame(frame, ops)) return ops;
  const modes = form59Modes(frame);
  const { out, cardData } = normalizeForm59Ops(ops);
  out.unshift(spriteOp(906, cardData, FORM59_CARD.x, FORM59_CARD.y, 'modal-card'));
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
  if (dialogs.length === 1) {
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

function paintForm59Buttons(ctx2d, frame, nativePainted) {
  const dialogs = dialogButtons(frame);
  let painted = 0;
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
  let painted = paintScrim(ctx2d, view, 'rgba(3, 6, 12, 0.62)');
  const spritePainted = paintOps(ctx2d, ops, view, assets);
  const nativePainted = spritePainted > 0;
  painted += spritePainted;
  if (!nativePainted) painted += paintCardFallback(ctx2d, FORM59_CARD);
  painted += paintForm59Notice(ctx2d, frame, modes);
  painted += paintForm59Cost(ctx2d, frame, modes);
  painted += paintForm59Buttons(ctx2d, frame, nativePainted);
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
  band: Object.freeze({ x: 0, y: 145, base: 3 }),
  header: Object.freeze({ x: 0, y: 147, base: 0 }),
  frame: Object.freeze({ x: 116, y: 188, base: 6 }),
  icon: FORM28_ICON,
  title: FORM28_NAME,
  desc: FORM28_DESC,
});
const ACQ_FORM29_SPEC = Object.freeze({
  setNo: 86,
  band: Object.freeze({ x: 0, y: 169, base: 3 }),
  header: Object.freeze({ x: 0, y: 177, base: 0 }),
  frame: Object.freeze({ x: 90, y: 196, base: 6 }),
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
  const maxCut = pressed ? 8 : 25;
  const cutIdx = Number.isFinite(tick) && tick >= 0 ? Math.trunc(tick) % maxCut : 0;
  return { dataIdx, cutIdx };
}

function acquireSpriteOps(kind, tick, phase, skip) {
  const spec = ACQ_SPECS[kind] ?? ACQ_FORM28_SPEC;
  const cutIdx = phase === 0 ? 0 : (Number.isFinite(tick) && tick >= 0 ? Math.trunc(tick) : 0);
  const make = (part, role) => {
    const op = spriteOp(spec.setNo, part.base + phase, part.x, part.y, role);
    op.sprite.cutIdx = cutIdx;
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
    ops.push(skipOp);
  }
  return ops;
}

function acquireFadeAlpha(tick) {
  if (tick === null || tick === undefined) return 1;
  return Math.min(1, Math.max(0.1, tick / 10));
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
  return paintCflBlit(ctx2d, plan, drawable);
}

function paintAcquireTexts(ctx2d, frame, spec, alpha) {
  const info = infoRecordOf(frame);
  const title = textOf(info.title) || textOf(info.name) || textOf(frame?.title);
  const desc = textOf(info.text) || textOf(info.desc) || textOf(info.description) || textOf(frame?.body);
  let painted = 0;
  if (title) {
    painted += paintPopupText(ctx2d, title, spec.title, ROP5_FONT_SLOTS.slot0.big, {
      align: 'left', valign: 'top', wrap: true, clip: true, maxLines: 1, alpha,
    });
  }
  if (desc) {
    painted += paintPopupText(ctx2d, desc, spec.desc, ROP5_FONT_SLOTS.slot0.small, {
      align: 'left', valign: 'top', wrap: true, clip: false, maxLines: 2, alpha,
    });
  }
  return painted;
}

function paintNativeAcquirePopup(ctx2d, frame, view, assets) {
  const kind = acquisitionKind(frame);
  const spec = ACQ_SPECS[kind] ?? ACQ_FORM28_SPEC;
  const tick = frameAnimTick(frame);
  const phase = acquirePhaseState(frame, tick);
  const alpha = acquireFadeAlpha(tick);
  requestSetList(assets, ROP5_POPUP_REQUIRED_SETS);
  let painted = paintBlackDim(ctx2d, view, 0.8);
  const ops = acquireSpriteOps(kind, tick, phase, acquireSkipState(frame, tick));
  painted += paintOps(ctx2d, ops, view, assets);
  painted += paintAcquireIcon(ctx2d, frame, spec.icon, alpha, assets);
  painted += paintAcquireTexts(ctx2d, frame, spec, alpha);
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
  shimmer: 0,
  press: 1,
  appear: 2,
  selected: 3,
  unselected: 4,
});
const CHOICE_PHASE_DATA = Object.freeze({
  appear: CHOICE_DATA.appear,
  in: CHOICE_DATA.appear,
  enter: CHOICE_DATA.appear,
  shimmer: CHOICE_DATA.shimmer,
  loop: CHOICE_DATA.shimmer,
  idle: CHOICE_DATA.shimmer,
  rest: CHOICE_DATA.shimmer,
  press: CHOICE_DATA.press,
  pressed: CHOICE_DATA.press,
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
  if (pressed) return CHOICE_DATA.press;
  const closing = row?.closing === true || row?.close === true || anim?.closing === true
    || anim?.close === true || anim?.unselected === true || phase === 'close';
  if (closing) return CHOICE_DATA.unselected;
  const selected = row?.selected === true || anim?.selected === true || idx === options.selectedIdx;
  return selected ? CHOICE_DATA.selected : CHOICE_DATA.shimmer;
}

function choiceDataIndex(row, options, idx, anim, phase) {
  const phaseData = choicePhaseData(phase);
  if (phaseData !== null) return phaseData;
  if (Number.isInteger(anim?.dataIdx)) return anim.dataIdx;
  if (Number.isInteger(anim)) return anim;
  return choiceFlagData(row, options, idx, anim, phase);
}

function choiceAnimationSprite(row, options, idx) {
  const anim = choiceRowAnimation(options, idx);
  const tick = Number.isFinite(options.tick) ? Math.trunc(options.tick)
    : (Number.isFinite(anim?.tick) ? Math.trunc(anim.tick) : null);
  const phase = anim?.phase ?? anim?.state ?? row?.phase ?? row?.state ?? null;
  const dataIdx = choiceDataIndex(row, options, idx, anim, phase);
  const rawCut = anim?.cutIdx ?? row?.cutIdx;
  let cutIdx = choiceCutIdx(tick, rawCut);
  if (dataIdx === CHOICE_DATA.shimmer && Number.isFinite(tick)) cutIdx = tick % 30;
  if (dataIdx === CHOICE_DATA.appear && Number.isFinite(tick)) {
    const stagger = Number.isFinite(anim?.stagger) ? Math.trunc(anim.stagger) : 4;
    cutIdx = Math.max(0, Math.min(11, tick - idx * stagger));
  }
  return { dataIdx, cutIdx };
}

function choiceRowOp(width, row, idx, options) {
  const baseY = row.touch?.y ?? row.text?.y ?? 160;
  const sprite = choiceAnimationSprite(row, options, idx);
  return {
    kind: 'sprite',
    stage: 'uiOverlay',
    role: 'choice-chrome',
    x: Math.round((width - 1350) / 2) + 36,
    y: Math.round(baseY - 9),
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
  return {
    kind: 'sprite',
    stage: 'uiOverlay',
    role: 'choice-backlog',
    x: 0,
    y: 0,
    sprite: { setNo: 564, dataIdx: pressed ? 3 : 0, cutIdx: 0 },
  };
}

function choiceIntuitionOp(options, rows) {
  const shown = options.intuition === true || options.showIntuition === true
    || options.intuitionVisible === true
    || rows.some((row) => row?.intuition === true || row?.showIntuition === true);
  if (!shown) return null;
  return {
    kind: 'sprite',
    stage: 'uiOverlay',
    role: 'choice-intuition',
    x: 820,
    y: 0,
    sprite: { setNo: 918, dataIdx: 0, cutIdx: 0 },
  };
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
  const ops = rows.filter(Boolean).map((row, idx) => choiceRowOp(width, row, idx, options));
  ops.push(choiceBackLogOp(options));
  const intuition = choiceIntuitionOp(options, rows);
  if (intuition) ops.push(intuition);
  return ops;
}
