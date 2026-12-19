// @ts-check
/** RoP5 `cfl-ui` in-game adapter: BackLog Form 9 (`1_8.bin`, `cGameInBackLogMenu`).
 *
 * A fresh `createCflUiForm` per call (non-singleton). Hydrates Form 9 rest,
 * appear (`15:1` line, `15:4` deco, `15:7` title), close, scrollbar, and
 * pressed visibility directly from the parsed blob tree. Appear-to-idle
 * handoffs run strictly via `SPRITE_END` with zero hardcoded `cutIdx`
 * overrides; title appear (`15:7`, reg 14) reveals the back panel (reg 26),
 * log area (reg 25), and scrollbar (reg 17 when `total > visible`), matching
 * `OnSpriteEnd 0x13d220-72`. Title sprite clip rests flush to y=640 from its
 * parent container (offset 504).
 *
 * Draw is pure: reg 0 stage-0 paints the `#000000` veil (alpha 204/255);
 * reg 21 stage-1 paints the scrollbar track (`16:11`) and thumb (`16:12`);
 * reg 25 stage-1 paints visible voice icons (`16:3`/`16:5`), speaker names
 * (`#908774`/`#352518`), body dialogue (`#ffffff`/`#000000`), and stretched
 * horizontal rule triplets (`17:25/26/27`) using inherited `arg.clip`.
 * @module ui/rop5/cfl-ui/ingame/backlog-form
 */

import { CFL_UI_EVENT, CFL_UI_TOUCH_TYPE } from '../control.js';
import { createCflUiForm } from '../form.js';
import {
  cflUiAlphaByte,
  cflUiAnchoredBox,
  cflUiBlendMode,
  cflUiClipRect,
  cflUiIntersectClip,
} from '../index.js';
import { ROP5_ID_HIDDEN, ROP5_ID_PLAYING, ROP5_ID_SELF_HIT } from '../../forms.js';
import { isRoP5SmallUi, paintRoP5Dialogue } from '../../dialogue.js';
import {
  ROP5_BACKLOG_BODY_STYLE,
  ROP5_BACKLOG_DIM,
  ROP5_BACKLOG_IMG,
  ROP5_BACKLOG_LINE_GAP,
  ROP5_BACKLOG_NAME_GAP,
  ROP5_BACKLOG_NAME_STYLE,
  ROP5_BACKLOG_RULE_CAP,
  ROP5_BACKLOG_RULE_DY,
  ROP5_BACKLOG_RULE_INSET,
  ROP5_BACKLOG_TEXT_X,
  createRoP5BacklogCache,
  measureRoP5BacklogRecords,
  roP5BacklogArtCfg,
  roP5BacklogNameOf,
  rop5BacklogGateVoices,
} from '../../backlog.js';
import { ROP5_BACKLOG_HIGHLIGHT_COLORS } from '../../../render/backlog-paint.js';
import {
  formatRop5CssFont,
  measureRop5CharWidth,
  rop5FontSlot,
} from '../../../render/typography.js';

const BACKDROP_REG = 0;
const LINE_BIG_REST = 1;
const LINE_BIG_APPEAR = 2;
const LINE_BIG_CLOSE = 3;
const LINE_SMALL_REST = 4;
const LINE_SMALL_APPEAR = 5;
const LINE_SMALL_CLOSE = 6;
const DECO_BIG_REST = 7;
const DECO_BIG_APPEAR = 8;
const DECO_BIG_CLOSE = 9;
const DECO_SMALL_REST = 10;
const DECO_SMALL_APPEAR = 11;
const DECO_SMALL_CLOSE = 12;
const TITLE_REST = 13;
const TITLE_APPEAR = 14;
const TITLE_CLOSE = 15;
const TITLE_PRESSED = 16;
const SCROLLBAR_REG = 17;
const UP_BTN_REG = 18;
const UP_NORMAL = 19;
const UP_PRESSED = 20;
const BODY_REG = 21;
const DOWN_BTN_REG = 22;
const DOWN_NORMAL = 23;
const DOWN_PRESSED = 24;
const AREA_REG = 25;
const BACK_BTN_REG = 26;

const BIG_APPEAR_PAIRS = Object.freeze([
  Object.freeze([LINE_BIG_APPEAR, LINE_BIG_REST]),
  Object.freeze([DECO_BIG_APPEAR, DECO_BIG_REST]),
]);
const SMALL_APPEAR_PAIRS = Object.freeze([
  Object.freeze([LINE_SMALL_APPEAR, LINE_SMALL_REST]),
  Object.freeze([DECO_SMALL_APPEAR, DECO_SMALL_REST]),
]);
const CLOSE_REGS = Object.freeze([
  LINE_BIG_CLOSE, LINE_SMALL_CLOSE, DECO_BIG_CLOSE, DECO_SMALL_CLOSE, TITLE_CLOSE,
]);
const DECODER = new TextDecoder();
const f32 = Math.fround;

/** @param {any} arg @returns {boolean} true only for a release-inside touch. */
function isReleaseIn(arg) {
  return arg?.touchType === CFL_UI_TOUCH_TYPE.RELEASE_IN;
}

/** @param {any} ctrl @param {boolean} hidden hide/show one control. */
function setHidden(ctrl, hidden) {
  if (!ctrl) return;
  if (typeof ctrl.setVisible === 'function') {
    ctrl.setVisible(!hidden);
    return;
  }
  const idWord = Number.isFinite(ctrl.idWord) ? Math.trunc(ctrl.idWord) : 0;
  ctrl.idWord = (hidden ? idWord | ROP5_ID_HIDDEN : idWord & ~ROP5_ID_HIDDEN) >>> 0;
}

/** @param {any} ctrl @param {boolean} enabled toggle `ROP5_ID_SELF_HIT`. */
function setSelfHit(ctrl, enabled) {
  if (!ctrl) return;
  const idWord = Number.isFinite(ctrl.idWord) ? Math.trunc(ctrl.idWord) : 0;
  ctrl.idWord = (enabled ? idWord | ROP5_ID_SELF_HIT : idWord & ~ROP5_ID_SELF_HIT) >>> 0;
}

/** @param {any} ctrl ensure a sprite control plays from cut 0. */
function ensurePlaying(ctrl) {
  if (!ctrl) return;
  if (typeof ctrl.startWithRepeatMode === 'function') {
    ctrl.startWithRepeatMode(ctrl.repeatMode ?? 0);
    return;
  }
  const idWord = Number.isFinite(ctrl.idWord) ? Math.trunc(ctrl.idWord) : 0;
  ctrl.idWord = (idWord | ROP5_ID_PLAYING) >>> 0;
}

/** @param {any} ctrl stop a sprite control's playing flag. */
function stopPlaying(ctrl) {
  if (!ctrl) return;
  if (typeof ctrl.stopSprite === 'function') {
    ctrl.stopSprite();
    return;
  }
  const idWord = Number.isFinite(ctrl.idWord) ? Math.trunc(ctrl.idWord) : 0;
  ctrl.idWord = (idWord & ~ROP5_ID_PLAYING) >>> 0;
}

/** Convert ABGR word (`0xff748790`) to ARGB word (`0xff908774`). */
function abgrToArgb(word) {
  const n = word >>> 0;
  return (((n & 0xff) << 16) | (n & 0xff00) | ((n >>> 16) & 0xff) | (n & 0xff000000)) >>> 0;
}

/** Convert ABGR word (`0xff748790`) to `#rrggbb` CSS color (`#908774`). */
function abgrToHex(word) {
  const rgb = abgrToArgb(word) & 0xffffff;
  return `#${rgb.toString(16).padStart(6, '0')}`;
}

/** @param {number} word @returns {string} `#rrggbb` hex from ARGB word. */
function argbToHex(word) {
  return `#${(word & 0xffffff).toString(16).padStart(6, '0')}`;
}

/** @param {any} font @returns {(bytes: Uint8Array, pos: number, len: number) => number} */
function createMetricMeasure(font) {
  return (bytes, pos, len) => {
    const ch = DECODER.decode(bytes.subarray(pos, pos + len));
    if (ch === '\t') {
      const sp = measureRop5CharWidth(' ', font);
      return (sp !== null ? sp : Math.round(font.size * 0.55)) * 4;
    }
    const adv = measureRop5CharWidth(ch, font);
    if (adv !== null) return adv;
    const cp = ch.codePointAt(0) ?? 0;
    return cp > 0x7f ? font.size : Math.round(font.size * 0.55);
  };
}

/** Build dialogue font object for `paintRoP5Dialogue`. */
function buildEntryFont(smallUi, measureFn) {
  const slot = rop5FontSlot(0, smallUi);
  const font = {
    id: slot.id,
    family: slot.family,
    cssFamily: slot.cssFamily,
    cssFont: formatRop5CssFont(slot),
    size: slot.size,
    height: slot.height,
    baselineOffset: slot.baselineOffset,
    letterSpace: slot.letterSpace,
    lineHeight: ROP5_BACKLOG_LINE_GAP,
    bold: false,
    boldStrength: 100,
    /** @type {any} */
    measure: measureFn,
  };
  return font;
}

/** Strip inline colour tags (`\x07<d>`, `\x0b`, control bytes) from decoded text. */
function stripInlineTags(text) {
  const str = String(text ?? '');
  let out = '';
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (ch === '\u0007') { i += 1; continue; }
    if (ch === '\u000b' || ch === '\f' || ch === '\u0008' || ch === '\t') continue;
    out += ch;
  }
  return out;
}

/** Decode wrapped line strings from a `layoutRoP5Dialogue` result. */
function decodeWrappedLines(bytes, layout, fallbackText) {
  if (!bytes || !Array.isArray(layout?.lines) || layout.lines.length === 0) {
    return [stripInlineTags(fallbackText)];
  }
  return layout.lines.map((ln) => stripInlineTags(DECODER.decode(bytes.subarray(ln.start, ln.end))));
}

/** @param {any} assets @param {number} setNo @param {number} imgNo @returns {{ drawable: any, w: number, h: number } | null} */
function resolveImageEntry(assets, setNo, imgNo) {
  if (!assets || !Number.isInteger(setNo) || setNo < 0) return null;
  const raw = typeof assets.imageAt === 'function'
    ? assets.imageAt(setNo, imgNo)
    : (typeof assets.spriteImage === 'function' ? assets.spriteImage(setNo, imgNo) : null);
  if (!raw) return null;
  const drawable = typeof raw === 'object' && 'drawable' in raw ? (raw.drawable ?? null) : raw;
  if (!drawable) return null;
  const w = raw?.w ?? drawable?.w ?? drawable?.width ?? 0;
  const h = raw?.h ?? drawable?.h ?? drawable?.height ?? 0;
  if (!(Number.isFinite(w) && w > 0) || !(Number.isFinite(h) && h > 0)) return null;
  return { drawable, w: Math.trunc(w), h: Math.trunc(h) };
}

/** Paint a scaled image at `(x, y)` and emit its canonical `image` trace op. */
function paintBlitOp(arg, setNo, imgNo, x, y, scaleX = 100, scaleY = 100, fallbackSize = null) {
  const entry = resolveImageEntry(arg?.assets ?? null, setNo, imgNo);
  const srcW = entry ? entry.w : (fallbackSize?.w ?? 0);
  const srcH = entry ? entry.h : (fallbackSize?.h ?? 0);
  if (!(srcW > 0) || !(srcH > 0)) return;
  const destW = Math.floor((srcW * scaleX) / 100);
  const destH = Math.floor((srcH * scaleY) / 100);
  const ctx = arg?.ctx;
  if (entry && ctx && typeof ctx.drawImage === 'function') {
    ctx.drawImage(entry.drawable, 0, 0, srcW, srcH, x, y, destW, destH);
  }
  if (typeof arg?.traceSink !== 'function') return;
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  arg.traceSink({
    kind: 'image',
    formId: arg?.form?.formId ?? null,
    setNo,
    imgNo,
    x,
    y,
    w: destW,
    h: destH,
    srcRect: [0, 0, srcW, srcH],
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    clip,
  });
}

/** Paint one backlog text line block (name or body) and emit a single canonical `text` op. */
function paintBacklogTextOp(arg, spec) {
  const ctx = arg?.ctx;
  const font = spec.font;
  const box = cflUiAnchoredBox([spec.x, spec.y, spec.w, spec.lineH], 'left', 'top');
  const rawText = DECODER.decode(spec.bytes);
  const wrappedLines = decodeWrappedLines(spec.bytes, spec.layout, rawText);
  if (ctx && typeof ctx.fillText === 'function') {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    paintRoP5Dialogue(ctx, {
      bytes: spec.bytes,
      layout: spec.layout,
      anchor: { x: box[0], y: box[1], align: 9 },
      font,
      style: { fill: abgrToArgb(spec.style.fill), outline: abgrToArgb(spec.style.outline) },
      highlightColors: ROP5_BACKLOG_HIGHLIGHT_COLORS,
    });
  }
  if (typeof arg?.traceSink !== 'function') return;
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  arg.traceSink({
    kind: 'text',
    formId: arg?.form?.formId ?? null,
    role: spec.role,
    panel: 'pnlTalkLog',
    text: rawText,
    box,
    fontSlot: font.id,
    fontSize: font.size,
    lineHeight: spec.lineH,
    baselineOffset: font.baselineOffset,
    color: abgrToHex(spec.style.fill),
    outlineColor: abgrToHex(spec.style.outline),
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    clip,
    wrappedLines,
  });
}

/** Normalize raw entries array into plain records preserving `speakerName` if given. */
function normalizeRawEntries(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.map((entry) => ({
    speaker: Number.isInteger(entry?.speaker) ? entry.speaker : -1,
    speakerName: typeof entry?.speakerName === 'string' ? entry.speakerName : null,
    voice: Number.isInteger(entry?.voice) ? entry.voice : -1,
    text: typeof entry?.text === 'string' ? entry.text : '',
  }));
}

/** Synchronize an appear->idle sprite pair against `appearDone` and branch activity. */
function syncAppearPair(form, appearReg, idleReg, enabled, appearDone, suppressIdle) {
  const appearCtrl = form.controlByReg(appearReg);
  const idleCtrl = form.controlByReg(idleReg);
  if (!enabled) {
    setHidden(appearCtrl, true);
    setHidden(idleCtrl, true);
    return;
  }
  const done = appearDone.has(appearReg);
  setHidden(appearCtrl, done);
  setHidden(idleCtrl, !done || suppressIdle);
}

/** Compute native middle rule segment X and scaleX for `textW`. */
function ruleMidMetrics(textW) {
  const midScaleX = Math.trunc(f32(f32(f32(f32(textW - ROP5_BACKLOG_RULE_INSET) * 100) / ROP5_BACKLOG_RULE_CAP) + 0.5));
  const scaledW = Math.floor((ROP5_BACKLOG_RULE_CAP * midScaleX) / 100);
  return { midScaleX, scaledW };
}

/** Compute scroll metrics (`total`, `visible`, `bottom`, `maxIdx`, `firstLine`, `thumbY`). */
function computeScrollMetrics(records, areaH, bodyH, lineH, scrollOffset) {
  let total = 0;
  for (const r of records) total += r.lines;
  const visible = lineH > 0 ? Math.trunc(areaH / lineH) : 0;
  const bottom = Math.min(0, (visible - total) * lineH);
  const maxIdx = Math.max(0, total - visible);
  const offset = Math.max(bottom, Math.min(0, Math.trunc(scrollOffset)));
  const firstLine = offset >= 0 ? 0 : Math.min(maxIdx, Math.trunc(f32(f32(-offset / lineH) + 0.5)));
  const travel = Math.max(0, bodyH - ROP5_BACKLOG_IMG.thumb.h);
  const pxPerLine = maxIdx > 0 ? f32(f32(travel) / f32(maxIdx)) : 0;
  const thumbY = maxIdx > 0
    ? Math.max(0, Math.min(travel, Math.trunc(f32(0.5 + f32(firstLine * pxPerLine)))))
    : 0;
  return { total, visible, bottom, maxIdx, offset, firstLine, travel, pxPerLine, thumbY };
}

/**
 * Create an in-game BackLog adapter (Form 9) over a fresh `cfl-ui` form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_8.bin`
 * @param {{
 *   surface?: any,
 *   entries?: any[],
 *   records?: any[],
 *   tables?: any,
 *   art?: any,
 *   nameOf?: ((speaker: number) => string | null) | null,
 *   voiceBought?: boolean | ((rec: any) => boolean),
 *   measure?: ((bytes: Uint8Array, pos: number, len: number) => number) | null,
 *   scrollOffset?: number,
 *   pressedPanel?: string | null,
 *   pressedVoiceIndex?: number,
 *   onScroll?: ((arg: any) => void) | null,
 *   onClose?: ((arg: any) => void) | null,
 *   onReplayVoice?: ((arg: any) => void) | null,
 * }} [opts]
 * @returns {{
 *   form: any,
 *   setEntries: (entries: any[]) => void,
 *   getEntries: () => any[],
 *   setScrollOffset: (offset: number) => void,
 *   getScrollOffset: () => number,
 *   setState: (patch: any) => void,
 *   getState: () => any,
 * }}
 */
export function createCflUiBackLogForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, { surface: o.surface });
  const appearDone = new Set();
  const cache = createRoP5BacklogCache();

  let tables = o.tables ?? null;
  let artCfg = o.art ?? roP5BacklogArtCfg(tables);
  let nameOfOpt = typeof o.nameOf === 'function' ? o.nameOf : null;
  let voiceBought = o.voiceBought;
  let measureOpt = typeof o.measure === 'function' ? o.measure : null;
  let rawEntries = normalizeRawEntries(o.entries ?? o.records ?? []);
  let pressedPanel = typeof o.pressedPanel === 'string' ? o.pressedPanel.trim().toLowerCase() : null;
  let pressedVoiceIndex = Number.isInteger(o.pressedVoiceIndex) ? o.pressedVoiceIndex : -1;
  let revealed = false;
  let scrollOffset = Number.isFinite(o.scrollOffset) ? Math.trunc(o.scrollOffset) : 0;
  let measured = /** @type {any[]} */ ([]);
  let hasInitialOffset = Number.isFinite(o.scrollOffset);

  const areaRect = () => form.controlByReg(AREA_REG)?.rect ?? { x: 65, y: 23, w: 833, h: 559 };
  const bodyRect = () => form.controlByReg(BODY_REG)?.rect ?? { x: 904, y: 50, w: 31, h: 505 };
  const viewSize = () => {
    const surf = form.surface ?? { width: 960, height: 640 };
    return {
      width: Number.isFinite(surf.width) && surf.width > 0 ? surf.width : 960,
      height: Number.isFinite(surf.height) && surf.height > 0 ? surf.height : 640,
    };
  };
  const smallUiNow = () => {
    const view = viewSize();
    return isRoP5SmallUi(view.width, view.height);
  };
  const lineMetrics = () => {
    const small = smallUiNow();
    const slot = rop5FontSlot(0, small);
    const lineH = slot.height + ROP5_BACKLOG_LINE_GAP;
    const voiceH = ROP5_BACKLOG_IMG.voice.h;
    return { small, slot, lineH, voiceW: ROP5_BACKLOG_IMG.voice.w, voiceH, voiceDy: (lineH - voiceH) >> 1 };
  };
  /** Inherit parent panel clip (intersected with surface) onto sprite controls on construction. */
  const syncSpriteClips = () => {
    const view = viewSize();
    const surfaceClip = [0, 0, Math.trunc(view.width), Math.trunc(view.height)];
    const spriteRegs = [
      LINE_BIG_REST, LINE_BIG_APPEAR, LINE_BIG_CLOSE,
      LINE_SMALL_REST, LINE_SMALL_APPEAR, LINE_SMALL_CLOSE,
      DECO_BIG_REST, DECO_BIG_APPEAR, DECO_BIG_CLOSE,
      DECO_SMALL_REST, DECO_SMALL_APPEAR, DECO_SMALL_CLOSE,
      TITLE_REST, TITLE_APPEAR, TITLE_CLOSE, TITLE_PRESSED,
      UP_NORMAL, UP_PRESSED, DOWN_NORMAL, DOWN_PRESSED,
    ];
    for (const reg of spriteRegs) {
      const ctrl = form.controlByReg(reg);
      if (!ctrl || ctrl.kind !== 3 || !ctrl.parent?.rect) continue;
      ctrl.clip = cflUiIntersectClip(ctrl.parent.rect, surfaceClip);
    }
  };
  const resolveSpeakerName = (/** @type {number} */ speaker) => {
    const explicit = rawEntries.find((entry) => entry.speaker === speaker && entry.speakerName !== null);
    if (explicit?.speakerName !== null && explicit?.speakerName !== undefined) return explicit.speakerName;
    if (nameOfOpt) return nameOfOpt(speaker);
    return roP5BacklogNameOf(tables, speaker);
  };
  const remeasure = (snapToBottom) => {
    const { small, slot, lineH } = lineMetrics();
    const measureFn = measureOpt ?? createMetricMeasure(slot);
    const gated = rop5BacklogGateVoices(rawEntries, voiceBought);
    const byEntryName = (speaker) => resolveSpeakerName(speaker);
    measured = measureRoP5BacklogRecords(gated, {
      textW: areaRect().w,
      measure: measureFn,
      nameOf: byEntryName,
      voiceW: ROP5_BACKLOG_IMG.voice.w,
      cache,
    });
    const m = computeScrollMetrics(measured, areaRect().h, bodyRect().h, lineH, scrollOffset);
    scrollOffset = snapToBottom ? m.bottom : m.offset;
    return { small, slot, lineH, ...m };
  };
  const currentMetrics = () => {
    const { lineH } = lineMetrics();
    return computeScrollMetrics(measured, areaRect().h, bodyRect().h, lineH, scrollOffset);
  };

  /** Hydrate rest/appear/pressed/revealed visibility without mutating running animations. */
  const syncVisibility = () => {
    const small = smallUiNow();
    const m = currentMetrics();
    const showScrollbar = revealed && m.total > m.visible;
    const activeBranch = small ? SMALL_APPEAR_PAIRS : BIG_APPEAR_PAIRS;
    const inactiveBranch = small ? BIG_APPEAR_PAIRS : SMALL_APPEAR_PAIRS;
    for (const [appearReg, idleReg] of inactiveBranch) {
      syncAppearPair(form, appearReg, idleReg, false, appearDone, false);
    }
    for (const [appearReg, idleReg] of activeBranch) {
      syncAppearPair(form, appearReg, idleReg, true, appearDone, false);
    }
    for (const reg of CLOSE_REGS) setHidden(form.controlByReg(reg), true);
    const titlePressed = pressedPanel === 'back' || pressedPanel === 'title';
    syncAppearPair(form, TITLE_APPEAR, TITLE_REST, true, appearDone, titlePressed);
    setHidden(form.controlByReg(TITLE_PRESSED), !titlePressed);
    setHidden(form.controlByReg(SCROLLBAR_REG), !showScrollbar);
    setHidden(form.controlByReg(UP_NORMAL), pressedPanel === 'up');
    setHidden(form.controlByReg(UP_PRESSED), pressedPanel !== 'up');
    setHidden(form.controlByReg(DOWN_NORMAL), pressedPanel === 'down');
    setHidden(form.controlByReg(DOWN_PRESSED), pressedPanel !== 'down');
    const areaCtrl = form.controlByReg(AREA_REG);
    setHidden(areaCtrl, !revealed);
    setSelfHit(areaCtrl, revealed);
    setHidden(form.controlByReg(BACK_BTN_REG), !revealed);
  };

  /** Stage-0 backdrop hook: paint + emit the full-surface dim rect. */
  const drawBackdrop = (/** @type {any} */ arg) => {
    const view = viewSize();
    const alpha01 = ROP5_BACKLOG_DIM.alpha / 100;
    const color = argbToHex(ROP5_BACKLOG_DIM.color);
    const ctx = arg?.ctx;
    if (ctx && typeof ctx.fillRect === 'function') {
      const canSave = typeof ctx.save === 'function' && typeof ctx.restore === 'function';
      if (canSave) ctx.save();
      try {
        ctx.globalAlpha = alpha01;
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, view.width, view.height);
      } finally {
        if (canSave) ctx.restore();
      }
    }
    if (typeof arg?.traceSink !== 'function') return;
    arg.traceSink({
      kind: 'rect',
      formId: arg?.form?.formId ?? null,
      box: [0, 0, view.width, view.height],
      color,
      alpha: cflUiAlphaByte(alpha01),
      blend: cflUiBlendMode(null),
      clip: [0, 0, view.width, view.height],
    });
  };

  /** Stage-1 scrollbar body hook: paint track (`16:11`) and thumb (`16:12`). */
  const drawScrollbarBody = (/** @type {any} */ arg) => {
    const m = currentMetrics();
    if (!revealed || m.total <= m.visible) return;
    const body = bodyRect();
    const scaleY = Math.trunc((body.h * 100) / ROP5_BACKLOG_IMG.track.h);
    paintBlitOp(arg, artCfg.uiSet, artCfg.track, body.x, body.y, 100, scaleY, ROP5_BACKLOG_IMG.track);
    paintBlitOp(arg, artCfg.uiSet, artCfg.thumb, body.x, body.y + m.thumbY, 100, 100, ROP5_BACKLOG_IMG.thumb);
  };

  /** Compute visible row descriptors and rule Y positions (pure read). */
  const visibleRowsAndRules = () => {
    const area = areaRect();
    const { small, slot, lineH, voiceW, voiceDy } = lineMetrics();
    const rows = [];
    const rules = [];
    let y = scrollOffset;
    let firstY = null;
    let lineCount = 0;
    for (let i = 0; i < measured.length; i += 1) {
      const rec = measured[i];
      if (area.h <= y) break;
      if (y + rec.lines * lineH >= 0) {
        if (firstY === null) firstY = y;
        rows.push({ index: i, rec, y });
        lineCount += rec.lines;
      }
      y += rec.lines * lineH;
    }
    if (firstY !== null) {
      let ry = slot.height + ROP5_BACKLOG_RULE_DY + firstY;
      for (let k = 0; k < lineCount; k += 1) {
        rules.push(area.y + ry);
        ry += lineH;
      }
    }
    return { area, small, slot, lineH, voiceW, voiceDy, rows, rules };
  };

  /** Stage-1 log area hook: voice icons, speaker names, body lines, and rule triplets. */
  const drawLogArea = (/** @type {any} */ arg) => {
    if (!revealed || measured.length === 0) return;
    const { area, small, slot, lineH, voiceW, voiceDy, rows, rules } = visibleRowsAndRules();
    const font = buildEntryFont(small, measureOpt ?? createMetricMeasure(slot));
    const textW = area.w - 60;
    for (const row of rows) {
      paintLogRow(arg, row, area, font, lineH, textW, voiceW, voiceDy);
    }
    paintRuleLines(arg, area, rules);
  };

  /** Paint one visible backlog entry (voice button, speaker name, dialogue body). */
  const paintLogRow = (arg, row, area, font, lineH, textW, voiceW, voiceDy) => {
    const { index, rec, y } = row;
    let nameX = 0;
    if (y + lineH >= 0 && rec.speaker >= 0) {
      if (rec.voice >= 0) {
        const imgNo = pressedVoiceIndex === index ? artCfg.voicePressed : artCfg.voice;
        paintBlitOp(arg, artCfg.uiSet, imgNo, area.x + ROP5_BACKLOG_TEXT_X, area.y + y + voiceDy, 100, 100, ROP5_BACKLOG_IMG.voice);
        nameX = voiceW + ROP5_BACKLOG_NAME_GAP;
      }
      if (rec.nameBytes) {
        paintBacklogTextOp(arg, {
          role: 'speakerName',
          bytes: rec.nameBytes,
          layout: rec.nameLayout,
          x: area.x + ROP5_BACKLOG_TEXT_X + nameX,
          y: area.y + y,
          w: Math.max(0, textW - nameX),
          lineH,
          font,
          style: ROP5_BACKLOG_NAME_STYLE,
        });
      }
    }
    const bodyY = rec.speaker >= 0 ? y + lineH : y;
    if (area.h > bodyY) {
      paintBacklogTextOp(arg, {
        role: 'bodyText',
        bytes: rec.bytes,
        layout: rec.bodyLayout,
        x: area.x + ROP5_BACKLOG_TEXT_X,
        y: area.y + bodyY,
        w: Math.max(0, textW),
        lineH,
        font,
        style: ROP5_BACKLOG_BODY_STYLE,
      });
    }
  };

  /** Paint the 3-segment stretched rule dividers below each visible line. */
  const paintRuleLines = (arg, area, rules) => {
    const { midScaleX } = ruleMidMetrics(area.w);
    const xLeft = area.x;
    const xRight = area.x + area.w - ROP5_BACKLOG_RULE_CAP;
    const scaledW = Math.floor((ROP5_BACKLOG_RULE_CAP * midScaleX) / 100);
    const xMid = Math.floor((area.x + ROP5_BACKLOG_RULE_CAP + ROP5_BACKLOG_RULE_CAP / 2) - scaledW / 2);
    const ruleFallback = { w: ROP5_BACKLOG_RULE_CAP, h: 1 };
    for (const ry of rules) {
      paintBlitOp(arg, artCfg.ruleSet, artCfg.ruleL, xLeft, ry, 100, 100, ruleFallback);
      paintBlitOp(arg, artCfg.ruleSet, artCfg.ruleM, xMid, ry, midScaleX, 100, ruleFallback);
      paintBlitOp(arg, artCfg.ruleSet, artCfg.ruleR, xRight, ry, 100, 100, ruleFallback);
    }
  };

  /** Hit-test visible voice replay latch rects (2x icon size per native spec). */
  const findVoiceHit = (/** @type {any} */ arg) => {
    const x = Number(arg?.x);
    const y = Number(arg?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    const { area, lineH, voiceW, voiceDy, rows } = visibleRowsAndRules();
    const w2 = voiceW * 2;
    const h2 = ROP5_BACKLOG_IMG.voice.h * 2;
    for (const row of rows) {
      if (row.y + lineH < 0 || row.rec.speaker < 0 || row.rec.voice < 0) continue;
      const bx = area.x + ROP5_BACKLOG_TEXT_X;
      const by = area.y + row.y + voiceDy;
      if (x >= bx && x < bx + w2 && y >= by && y < by + h2) return row;
    }
    return null;
  };

  /** @param {number} reg @param {(arg: any) => void} action release-inside handler */
  const wireKeypress = (reg, action) => {
    form.setEventHandler(reg, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
      if (!isReleaseIn(arg)) return false;
      action(arg);
      return true;
    });
  };

  const stepScroll = (/** @type {number} */ dir, /** @type {number} */ regIndex) => {
    const { lineH } = lineMetrics();
    const prev = scrollOffset;
    const m = computeScrollMetrics(measured, areaRect().h, bodyRect().h, lineH, prev - dir * lineH);
    scrollOffset = m.offset;
    if (typeof o.onScroll === 'function') {
      o.onScroll({ dir, firstLine: m.firstLine, scrollOffset: m.offset, bottom: m.bottom, regIndex });
    }
  };

  wireKeypress(UP_BTN_REG, () => stepScroll(-1, UP_BTN_REG));
  wireKeypress(DOWN_BTN_REG, () => stepScroll(1, DOWN_BTN_REG));
  wireKeypress(BACK_BTN_REG, () => {
    if (typeof o.onClose === 'function') o.onClose({ reason: 'back', regIndex: BACK_BTN_REG });
  });
  wireKeypress(AREA_REG, (arg) => {
    const hit = findVoiceHit(arg);
    if (!hit || typeof o.onReplayVoice !== 'function') return;
    o.onReplayVoice({
      index: hit.index,
      voice: hit.rec.voice,
      entry: { ...rawEntries[hit.index] },
      regIndex: AREA_REG,
    });
  });

  /** @param {number} appearReg @param {number} idleReg */
  const wireAppearPair = (appearReg, idleReg) => {
    form.setEventHandler(appearReg, CFL_UI_EVENT.SPRITE_END, () => {
      if (appearDone.has(appearReg)) return false;
      appearDone.add(appearReg);
      const appearCtrl = form.controlByReg(appearReg);
      const idleCtrl = form.controlByReg(idleReg);
      setHidden(appearCtrl, true);
      stopPlaying(appearCtrl);
      if (appearReg === TITLE_APPEAR) {
        revealed = true;
        syncVisibility();
      } else {
        setHidden(idleCtrl, false);
      }
      ensurePlaying(idleCtrl);
      return true;
    });
    form.setEventHandler(idleReg, CFL_UI_EVENT.SPRITE_END, () => false);
  };
  for (const [appearReg, idleReg] of [...BIG_APPEAR_PAIRS, ...SMALL_APPEAR_PAIRS]) {
    wireAppearPair(appearReg, idleReg);
  }
  wireAppearPair(TITLE_APPEAR, TITLE_REST);
  for (const reg of [TITLE_PRESSED, UP_NORMAL, UP_PRESSED, DOWN_NORMAL, DOWN_PRESSED]) {
    form.setEventHandler(reg, CFL_UI_EVENT.SPRITE_END, () => false);
  }

  form.setEventHandler(BACKDROP_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 0) drawBackdrop(arg);
    return false;
  });
  form.setEventHandler(BODY_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) drawScrollbarBody(arg);
    return false;
  });
  form.setEventHandler(AREA_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) drawLogArea(arg);
    return false;
  });

  remeasure(!hasInitialOffset);
  syncSpriteClips();
  syncVisibility();
  const activeBranch = smallUiNow() ? SMALL_APPEAR_PAIRS : BIG_APPEAR_PAIRS;
  for (const [appearReg] of [...activeBranch, [TITLE_APPEAR, TITLE_REST]]) {
    ensurePlaying(form.controlByReg(appearReg));
  }

  return {
    form,
    setEntries(entries) {
      rawEntries = normalizeRawEntries(entries);
      remeasure(true);
      syncVisibility();
    },
    getEntries() {
      return rawEntries.map((entry) => ({ ...entry }));
    },
    setScrollOffset(offset) {
      if (!Number.isFinite(offset)) return;
      const m = computeScrollMetrics(measured, areaRect().h, bodyRect().h, lineMetrics().lineH, offset);
      scrollOffset = m.offset;
    },
    getScrollOffset() {
      return scrollOffset;
    },
    setState(patch) {
      const p = patch && typeof patch === 'object' ? patch : {};
      let dirty = false;
      if ('tables' in p) { tables = p.tables ?? null; artCfg = o.art ?? roP5BacklogArtCfg(tables); dirty = true; }
      if ('art' in p && p.art) artCfg = p.art;
      if ('nameOf' in p) { nameOfOpt = typeof p.nameOf === 'function' ? p.nameOf : null; dirty = true; }
      if ('voiceBought' in p) { voiceBought = p.voiceBought; dirty = true; }
      if ('measure' in p) { measureOpt = typeof p.measure === 'function' ? p.measure : null; dirty = true; }
      if ('entries' in p || 'records' in p) {
        rawEntries = normalizeRawEntries(p.entries ?? p.records ?? []);
        dirty = true;
      }
      if ('pressedPanel' in p) pressedPanel = typeof p.pressedPanel === 'string' ? p.pressedPanel.trim().toLowerCase() : null;
      if ('pressedVoiceIndex' in p && Number.isInteger(p.pressedVoiceIndex)) pressedVoiceIndex = p.pressedVoiceIndex;
      if (dirty) remeasure(!('scrollOffset' in p));
      if ('scrollOffset' in p && Number.isFinite(p.scrollOffset)) {
        const m = computeScrollMetrics(measured, areaRect().h, bodyRect().h, lineMetrics().lineH, p.scrollOffset);
        scrollOffset = m.offset;
      }
      syncVisibility();
    },
    getState() {
      const m = currentMetrics();
      return {
        entries: rawEntries.map((entry) => ({ ...entry })),
        scrollOffset: m.offset,
        firstLine: m.firstLine,
        totalLines: m.total,
        visibleLines: m.visible,
        bottom: m.bottom,
        thumbY: m.thumbY,
        revealed,
        pressedPanel,
        pressedVoiceIndex,
      };
    },
  };
}
