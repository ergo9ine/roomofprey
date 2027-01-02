// @ts-check
/** Popup and timer overlays painted over every minigame family picture. */
import { paintMiniPopup } from '../../../domain/minigames/popup.js';
import { planMiniPopupDrawList } from '../../render/minigame-fb565.js';
import { paintTimerReadout } from '../../../../../platform/classic/native-hud.js';
import { resolveViewPolicy } from './shared.js';
import { miniSurfaceFbOf } from './fb-surface.js';
import {
  paintMiniListViaFb565,
  presentCanvas,
  visibleTimerCanvas,
  publishTimerPause,
} from './fb-paint.js';

/**
 * @param {any} rt
 * @param {any} ctx
 * @param {any} snap
 * @returns {any}
 */
export function paintPopup(rt, ctx, snap) {
  if (!ctx || snap.popup === -1) return;
  if (!rt.assets?.font || typeof rt.assets.font.drawGlyph !== 'function') {
    if (rt.assets) reportPopupFailure(rt, '원본 팝업 글꼴이 없습니다.');
    return;
  }
  if (!rt.art12.arrow) {
    if (rt.art12.arrowState !== 'loading') reportPopupFailure(rt, '원본 팝업 화살표를 불러오지 못했습니다.');
    return;
  }
  try {
    const policy = resolveViewPolicy(rt.deps);
    const frame = typeof rt.assets?.frame === 'function' ? rt.assets.frame() : 0;
    const font = rt.assets.font;
    // RGB565 route: the planner mirrors paintMiniPopup exactly (fill,
    // outline, glyph lines, arrow), but the executor draws glyphs via
    // fb.drawGlyph, so only glyphForChar-capable fonts (the recovered
    // bitmap font) take this path; other fonts keep the legacy painter.
    const canvas = rt.session.id === 0 ? rt.wall?.canvas : rt.frame;
    if (rt.deps.nativeRgb565Presentation === true && canvas && miniSurfaceFbOf(canvas)
      && typeof font.glyphForChar === 'function') {
      const list = planMiniPopupDrawList(snap, { font, arrow: rt.art12.arrow, frame, policy });
      if (list && paintMiniListViaFb565(rt, canvas, list, { font })) return;
    }
    paintMiniPopup(ctx, snap, { font: rt.assets?.font, arrow: rt.art12.arrow, frame, policy });
  } catch { reportPopupFailure(rt, '원본 팝업을 그리지 못했습니다.'); }
}

/**
 * @param {any} rt
 * @param {any} message
 * @returns {any}
 */
export function reportPopupFailure(rt, message) {
  if (rt.signal.aborted || rt.exited || rt.note.textContent.includes(message)) return;
  rt.note.textContent = [rt.note.textContent, message].filter(Boolean).join(' ');
}

/** Loaded family art for the current session (slate reports strip-ready flag only). */
/**
 * @param {any} rt
 * @returns {any}
 */
export function readFamilyArt(rt) {
  switch (rt.session.id) {
    case 0: return rt.wall?.art;
    case 1: return rt.steam?.art;
    case 2: return rt.puzzleArt;
    case 3: return rt.slate.loaded;
    default: return rt.lockArt;
  }
}

/**
 * @param {any} rt
 * @returns {any}
 */
export function timerFamilyArtReady(rt) {
  // The real host joins timer decoding to LoadRes-equivalent family art.
  // Placeholder paints cannot acknowledge expiry before that first full
  // frame, even when the strip is already cached and the timer is zero.
  // Standalone no-art input fixtures retain their explicit fallback path.
  if (rt.assets?.timerStripReady === undefined) return true;
  return Boolean(readFamilyArt(rt));
}

/**
 * @param {any} rt
 * @returns {any}
 */
export function readTimerRemaining(rt) {
  if (!rt.timerRemainingMs) return null;
  try {
    return rt.timerRemainingMs();
  } catch { return null; }
}

/** Decoded strip for the digit painter: null = no strip, undefined = aborted. */
/**
 * @param {any} rt
 * @param {any} ctx
 * @param {any} remaining
 * @returns {any}
 */
export function readTimerStrip(rt, ctx, remaining) {
  // Native GameFrame_drawTimer 0x3d240 slices the decoded 107x11 i/_IMG_TN
  // canvas (never the bitmap font). [audit-J2] minigame-timer-drawn-with-a-font:
  // pass the DECODED strip (host seam assets.timerStrip) so the digit painter
  // runs; only a missing/undecoded strip falls back to the visible text.
  if (!paintTimerReadout || typeof remaining !== 'number' || !Number.isFinite(remaining)) return null;
  try {
    const provided = rt.assets?.timerStrip;
    const strip = typeof provided === 'function' ? provided() : provided;
    if (rt.timerPaintConsumed || rt.signal.aborted || rt.ctl.destroyed || !rt.ctl.active) return undefined;
    if (!strip || typeof strip !== 'object'
      || !Number.isInteger(strip.width) || !Number.isInteger(strip.height)) return null;
    paintTimerReadout(ctx, strip, remaining);
    return strip;
  } catch { return null; /* expected: fall through to the visible fallback */ }
}

/**
 * @param {any} rt
 * @param {any} snap
 * @param {any} remaining
 * @returns {any}
 */
export function publishTimerPaint(rt, snap, { remaining, expiryRemaining, strip, canvas }) {
  // The host can synchronously destroy this view in onTimerPaint.
  // Present the completed strip before publishing its visible receipt.
  const presented = presentCanvas(rt, canvas);
  // Keep the observer outside the painter/fallback catch. An observer
  // error or teardown must not turn a completed native paint into an
  // additional text fallback, nor mutate its captured remaining value.
  // The legacy onExit update may repaint its final snapshot. Preserve
  // those pixels, but a finished/exited view is no longer a live owner
  // from which to emit a host expiry receipt.
  if (!rt.onTimerPaint || rt.exited || rt.ctl.finished) return presented;
  let consumed;
  try {
    consumed = rt.onTimerPaint({ remainingMs: remaining, expiryRemainingMs: expiryRemaining, strip,
      stripReady: true, canvas, session: rt.session, snapshot: snap });
  } catch (error) {
    rt.timerPaintConsumed = true;
    throw error;
  }
  if (consumed === true || rt.signal.aborted || rt.exited || rt.ctl.destroyed || rt.ctl.finished || !rt.ctl.active) {
    rt.timerPaintConsumed = true;
  }
  return presented;
}

/**
 * @param {any} rt
 * @param {any} ctx
 * @param {any} str
 * @returns {any}
 */
export function paintTimerFallbackFb(rt, ctx, str) {
  const canvas = visibleTimerCanvas(rt, ctx);
  const fb = canvas ? miniSurfaceFbOf(canvas) : null;
  if (!fb || typeof fb.drawTextLine !== 'function' || !rt.assets?.font) return false;
  try {
    fb.drawTextLine(rt.assets.font, str, 178, 6, { color: '#fff', align: 'left', boxWidth: null });
    return true;
  } catch { /* expected: fall through to legacy ctx fallback */
    return false;
  }
}

/**
 * @param {any} rt
 * @param {any} ctx
 * @param {any} remaining
 * @returns {any}
 */
export function paintTimerFallback(rt, ctx, remaining) {
  // Visible fallback: mm:ss.hh top-right (native y=6, x=178..231).
  if (typeof remaining !== 'number' || !Number.isFinite(remaining)) return;
  const ms = Math.max(0, Math.floor(remaining));
  const mm = Math.floor(ms / 60000);
  const ss = Math.floor((ms % 60000) / 1000);
  const hh = Math.floor((ms % 1000) / 10);
  const str = `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}.${String(hh).padStart(2, '0')}`;
  if (paintTimerFallbackFb(rt, ctx, str)) return;
  if (typeof ctx.fillText !== 'function') {
    // Canvas-less test doubles: keep an observable readout via fillRect
    // so the timer stays provable without a font pen.
    if (typeof ctx.fillRect === 'function') {
      try {
        ctx.fillStyle = '#fff';
        ctx.fillRect(178, 6, 53, 11);
      } catch { /* expected: timer fallback is best-effort */ }
    }
    return;
  }
  try {
    ctx.fillStyle = '#fff';
    ctx.fillText(str, 178, 17);
  } catch { /* expected: timer text is best-effort */ }
}

/**
 * @param {any} rt
 * @param {any} ctx
 * @param {any} snap
 * @returns {any}
 */
export function paintTimer(rt, ctx, snap) {
  if (!ctx || rt.timerPaintConsumed || rt.signal.aborted || rt.ctl.destroyed || !rt.ctl.active) return;
  if (!timerFamilyArtReady(rt)) return;
  if (rt.nativeTimerResumePending) {
    rt.nativeTimerResumePending = false;
    publishTimerPause(rt, false);
  }
  const remaining = readTimerRemaining(rt);
  // GameFrame_drawTimer0x3d688 independently samples expiry before digits.
  const expiryRemaining = typeof rt.deps.timerExpiryRemainingMs === 'function'
    ? rt.deps.timerExpiryRemainingMs() : remaining;
  if (rt.timerPaintConsumed || rt.signal.aborted || rt.ctl.destroyed || !rt.ctl.active) return;
  const strip = readTimerStrip(rt, ctx, remaining);
  if (strip === undefined) return;
  if (!strip) {
    paintTimerFallback(rt, ctx, remaining);
    return undefined;
  }
  const timerCanvas = visibleTimerCanvas(rt, ctx);
  if (!timerCanvas || (rt.session.id === 0 && timerCanvas === rt.frame)) return false;
  return publishTimerPaint(rt, snap, { remaining, expiryRemaining, strip, canvas: timerCanvas });
}
