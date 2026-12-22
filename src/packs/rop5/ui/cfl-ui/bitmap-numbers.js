// @ts-check
import { cflUiAlphaByte, cflUiBlendMode, cflUiClipRect } from './index.js';

const INTU_SET_NO = 1183;
const INTU_BASE_IMG = 9;
const INTU_PLUS_IMG = 10;
const INTU_MAX_VAL = 99;
const INTU_DIGIT_W = 19;
const INTU_DIGIT_H = 27;
const INTU_BOX_W = 38;
const INTU_PLUS_W = 20;

/** Resolve an image entry (`{ drawable, w, h }`) from the optional assets adapter. */
export function resolveImageEntry(assets, setNo, imgNo) {
  if (!assets || typeof assets.imageAt !== 'function') return null;
  try {
    const raw = assets.imageAt(setNo, imgNo);
    if (!raw) return null;
    const drawable = raw.drawable ?? raw;
    const w = Number.isFinite(raw.w) ? raw.w : (drawable?.width ?? drawable?.w ?? 0);
    const h = Number.isFinite(raw.h) ? raw.h : (drawable?.height ?? drawable?.h ?? 0);
    return { drawable, w: Math.trunc(w), h: Math.trunc(h) };
  } catch {
    return null;
  }
}

/** Paint `SET_1183` bitmap intuition count digits and optional `+` glyph. */
function paintIntuitionDrawables(arg, panelX, panelY, count, clamped) {
  const ctx2d = arg?.ctx;
  if (!ctx2d || typeof ctx2d.drawImage !== 'function' || !arg?.assets) return;
  const text = String(clamped);
  const totalW = text.length * INTU_DIGIT_W;
  const startX = panelX + Math.trunc((INTU_BOX_W - totalW) / 2);
  if (count > INTU_MAX_VAL) {
    const plus = resolveImageEntry(arg.assets, INTU_SET_NO, INTU_PLUS_IMG);
    if (plus?.drawable) {
      ctx2d.drawImage(plus.drawable, startX + totalW + 1, panelY, plus.w || INTU_PLUS_W, plus.h || INTU_DIGIT_H);
    }
  }
  const strip = resolveImageEntry(arg.assets, INTU_SET_NO, INTU_BASE_IMG);
  if (!strip?.drawable) return;
  for (let i = 0; i < text.length; i += 1) {
    const digit = text.charCodeAt(i) - 0x30;
    if (digit < 0 || digit > 9) continue;
    ctx2d.drawImage(
      strip.drawable, digit * INTU_DIGIT_W, 0, INTU_DIGIT_W, INTU_DIGIT_H,
      startX + i * INTU_DIGIT_W, panelY, INTU_DIGIT_W, INTU_DIGIT_H,
    );
  }
}

/** Emit the `SET_1183` intuition count (`+` glyph first when `count > 99`, then number op). */
export function drawIntuitionCount(arg, spec, count) {
  const clamped = Math.min(INTU_MAX_VAL, count);
  const rect = arg?.sender?.rect ?? { x: 900, y: spec.rowCount >= 3 ? 79 : 99, w: 60, h: 27 };
  paintIntuitionDrawables(arg, rect.x, rect.y, count, clamped);
  if (typeof arg?.traceSink !== 'function') return;
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  const formId = arg?.form?.formId ?? spec.formId;
  const text = String(clamped);
  const totalW = text.length * INTU_DIGIT_W;
  const startX = rect.x + Math.trunc((INTU_BOX_W - totalW) / 2);
  if (count > INTU_MAX_VAL) {
    arg.traceSink({
      kind: 'image',
      formId,
      role: 'choice-intuition-plus',
      panel: 'pnlIntuitionItem_Count',
      setNo: INTU_SET_NO,
      imgNo: INTU_PLUS_IMG,
      x: startX + totalW + 1,
      y: rect.y,
      w: INTU_PLUS_W,
      h: INTU_DIGIT_H,
      srcRect: [0, 0, INTU_PLUS_W, INTU_DIGIT_H],
      alpha: cflUiAlphaByte(1),
      blend: cflUiBlendMode(null),
      flip: false,
      align: 9,
      clip: [...clip],
    });
  }
  const numBox = [rect.x + 1, rect.y, INTU_BOX_W, INTU_DIGIT_H];
  const displayText = count > INTU_MAX_VAL ? '99+' : text;
  arg.traceSink({
    kind: 'number',
    formId,
    role: 'choice-intuition-count',
    panel: 'pnlIntuitionItem_Count',
    box: numBox,
    rect: { x: numBox[0], y: numBox[1], w: numBox[2], h: numBox[3] },
    x: numBox[0], y: numBox[1], w: numBox[2], h: numBox[3],
    value: clamped,
    maxVal: INTU_MAX_VAL,
    displayText,
    text: displayText,
    setNo: INTU_SET_NO,
    baseImg: INTU_BASE_IMG,
    digits: 1,
    align: 2,
    leadingZero: true,
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    clip: [...clip],
  });
}

/** The clue columns use separate, two-character panels for index and size. */
export function drawClueNumber(arg, value) {
  const { x, y, w, h } = arg.sender.rect;
  const width = w >> 1;
  const clip = cflUiClipRect(arg.clip ?? arg.sender, arg.form);
  const entry = resolveImageEntry(arg.assets, 657, 0);
  for (const [i, digit] of [Math.trunc(value / 10) % 10, value % 10].entries()) {
    const srcX = digit * width;
    const dstX = x + i * width;
    if (entry?.drawable) arg.ctx?.drawImage?.(entry.drawable, srcX, 0, width, h, dstX, y, width, h);
    arg.traceSink?.({
      kind: 'image', formId: arg.form.formId, setNo: 657, imgNo: 0,
      x: dstX, y, w: width, h, srcRect: [srcX, 0, width, h],
      alpha: cflUiAlphaByte(1), flip: false, align: 0, clip,
    });
  }
}
