/**
 * Pack-6 Collection list scrolling for the Hub and Pause lanes: vertical
 * pointer drag over the row base, scrollbar track click/drag, and mouse
 * wheel. A plain tap (<= DRAG_SLOP_PX, no scrollbar press) never latches a
 * scroll, so row/button taps still route normally on pointerup; a drag or
 * a scrollbar press consumes the release and suppresses the row tap.
 */

import { ROP6_COLLECTION_RECTS } from '../ui/collection.js';
import { hasRop6EntryModal } from './entry-modal.js';

const SBAR_RECT = ROP6_COLLECTION_RECTS.sbar; // { x: 1230, y: 131, w: 34, h: 550 }
const SBAR_BODY_Y = 140;
const SBAR_BODY_H = 532;
const DRAG_SLOP_PX = 8;

function inRect(r, x, y) {
  return Boolean(r && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
}

/** True when a modal lane or a dead session blocks collection scrolling. */
function isCollectionScrollBlocked(c) {
  return Boolean(!c?.play
    || hasRop6EntryModal(c.rop6HostState)
    || c.rop6HostState?.overlays?.popup
    || c.rop6HostState?.overlays?.backlog?.screen
    || c.rop6ToolsHost?.consoleScreen?.view?.showing
    || c.rop6ToolsHost?.couponScreen?.kind === 'recommend');
}

/** The active collection screen for this host, or null when scrolling is
 *  gated off (no play session, modal lanes, artwork open, wrong mode). */
function activeCollectionScreen(c) {
  if (isCollectionScrollBlocked(c)) return null;
  let screen = null;
  if (c.mode === 'mainmenu' && c.rop6HostState?.hub?.screen?.kind === 'collection') {
    screen = c.rop6HostState.hub.screen.screen;
  } else if (c.mode === 'play' && c.rop6HostState?.ingame?.menu
    && c.rop6HostState?.ingame?.menuMode?.driver === 'CollectionMenu') {
    screen = c.rop6HostState.ingame.menuMode.screen;
  } else {
    return null;
  }
  return (!screen || screen.state?.artOpen) ? null : screen;
}

/** Run one scroll step, releasing NEW flags for rows that left the window
 *  and publishing the resulting window on the canvas dataset. */
function applyScrollWithRelease(screen, canvas, fn) {
  const prev = screen.window();
  const next = fn();
  try {
    if (next.first > prev.first) screen.releaseNew?.(prev.first, next.first - 1);
    if (next.last < prev.last) screen.releaseNew?.(next.last + 1, prev.last);
  } catch { /* expected: a refused release never blocks the scroll */ }
  if (canvas?.dataset) canvas.dataset.rop6CollectionScroll = `${next.scroll}/${next.max}:${next.first}-${next.last}`;
  return next;
}

/** Map a scrollbar body Y to a proportional scroll position. */
function scrollFromScrollbarY(screen, y) {
  const m = screen.mode();
  const rows = screen.subtab()?.rows ?? [];
  const totalH = rows.length * m.pitch;
  const win = screen.window();
  if (win.max <= 0 || totalH <= m.base.h) return win;
  const thumbH = Math.max(20, Math.round((SBAR_BODY_H * m.base.h) / totalH));
  const span = Math.max(1, SBAR_BODY_H - thumbH);
  const frac = Math.min(1, Math.max(0, (y - SBAR_BODY_Y - thumbH / 2) / span));
  return screen.scrollTo(Math.round(frac * win.max));
}

/**
 * Create the collection scroll controller over the live frame-input host.
 * @param {any} c
 * @returns {{down: Function, move: Function, up: Function, wheel: Function, cancel: Function}}
 */
export function createRop6CollectionScrollController(c) {
  let latch = null;
  const down = (p, ev) => {
    latch = null;
    const screen = activeCollectionScreen(c);
    if (!screen) return false;
    const dp = c.rop6ToDesign(p);
    const m = screen.mode();
    if (!inRect(m.base, dp.x, dp.y)) return false;
    const pointerId = ev?.pointerId ?? 0;
    if (inRect(SBAR_RECT, dp.x, dp.y) && screen.window().max > 0) {
      latch = { kind: 'scrollbar', pointerId, screen, startY: dp.y, lastY: dp.y, moved: true };
      applyScrollWithRelease(screen, c.canvas, () => scrollFromScrollbarY(screen, dp.y));
      return true;
    }
    latch = { kind: 'list', pointerId, screen, startY: dp.y, lastY: dp.y, moved: false };
    return false; // plain taps still route normally on pointerup
  };
  const move = (ev) => {
    if (!latch || (ev?.pointerId ?? 0) !== latch.pointerId) return false;
    if (ev?.pointerType === 'mouse' && (ev.buttons === 0 || ev.buttons == null)) {
      latch = null;
      return false;
    }
    if (activeCollectionScreen(c) !== latch.screen) {
      latch = null;
      return false;
    }
    const dp = c.rop6ToDesign(c.canvasPoint(ev));
    if (latch.kind === 'scrollbar') {
      applyScrollWithRelease(latch.screen, c.canvas, () => scrollFromScrollbarY(latch.screen, dp.y));
      latch.lastY = dp.y;
      return true;
    }
    if (!latch.moved && Math.abs(dp.y - latch.startY) <= DRAG_SLOP_PX) return false;
    const dy = latch.lastY - dp.y; // natural 1:1 drag: finger UP increases scroll
    latch.moved = true;
    latch.lastY = dp.y;
    applyScrollWithRelease(latch.screen, c.canvas, () => latch.screen.scrollBy(Math.round(dy)));
    return true;
  };
  const up = (ev) => {
    if (!latch) return false;
    if (ev && (ev.pointerId ?? 0) !== latch.pointerId) return false;
    const consumed = Boolean(latch.moved || latch.kind === 'scrollbar');
    const screen = latch.screen;
    latch = null;
    if (consumed) {
      if (c.canvas?.dataset) c.canvas.dataset.rop6Fire = `scroll:collection:${screen.state.scroll}`;
      return true; // suppresses the row/button tap
    }
    return false; // lets the normal tap run
  };
  const wheel = (ev) => {
    if (!c.gate.isCurrent(c.token) || !c.guestInputAllowed()) return false;
    const screen = activeCollectionScreen(c);
    if (!screen) return false;
    const rawY = Number(ev?.deltaY ?? 0);
    if (!Number.isFinite(rawY) || rawY === 0) return false;
    const mode = Number(ev?.deltaMode ?? 0);
    const dy = mode === 1 ? rawY * 32 : (mode === 2 ? rawY * 480 : rawY);
    ev?.preventDefault?.();
    applyScrollWithRelease(screen, c.canvas, () => screen.scrollBy(Math.round(dy)));
    if (c.canvas?.dataset) c.canvas.dataset.rop6Fire = `wheel:collection:${screen.state.scroll}`;
    return true;
  };
  const cancel = () => { latch = null; };
  return { down, move, up, wheel, cancel };
}
