// @ts-check
/** Native frame shell pure helpers (no DOM, no fetch, no boot).
 *
 * Side-effect-free home for the frame boundary math/text used by both the
 * production host (`src/app.js`, which re-exports these names unchanged)
 * and Node unit tests (which must never import the booting app module).
 * Single implementation: app.js imports from here, so tested behavior is
 * production behavior.
 */

/**
 * Read-only inspect-mode probe for tests (location.search style).
 * @param {string} [search]
 * @returns {boolean}
 */
export function isInspectMode(search = '') {
  try {
    return new URLSearchParams(search).has('inspect');
  } catch {
    return false;
  }
}

/** Visible in-frame failure text (pure): real message, explicit recovery,
 *  storage-preserving. Never a success mask, never an invented artwork.
 *  Default recovery is the explicit reload path; quicksave failures name
 *  the in-place retry/continue actions instead.
 * @param {any} message
 * @param {{recovery?:string}} [opts]
 * @returns {string}
 */
export function frameErrorText(message, { recovery = 'reload' } = {}) {
  const detail = String(message ?? '').trim();
  const body = detail.length > 0 ? detail : '알 수 없는 오류가 발생했습니다.';
  // S15-04: the Quit-tab save failure offers the same retry/continue recovery as a quick save.
  if (recovery === 'resave' || recovery === 'resave-quit') {
    return `${body} 저장된 진행은 유지됩니다. 아래에서 다시 저장하거나 계속하세요.`;
  }
  // S15-01/S15-V01/S15-V02: dismiss-only reports (expired gas refusal, failed option write, failed Continue read) offer only the way back.
  if (recovery === 'dismiss') {
    return `${body} 저장된 진행은 유지됩니다. 아래 단추로 계속하세요.`;
  }
  return `${body} 저장된 진행은 유지됩니다. 아래 단추로 다시 불러오세요.`;
}

/** Legacy stage-padding constant (kept for the app.js re-export chain;
 *  no longer subtracted: normal play owns the full viewport, see below). */
export const FRAME_STAGE_PADDING_PX = 24;
/** Native 240:400 frame ratio (GameSurface.onSurfaceChanged). */
export const FRAME_ASPECT = 240 / 400;
/** Diagnostic-mode frame cap (?inspect=1): the read-only panels below the
 *  frame must stay reachable in the 1280x800 QA viewport. */
export const INSPECT_FRAME_MAX_WIDTH_PX = 360;

/** Small-viewport height override for the 240:400 primary frame (pure,
 *  testable). Mirrors the v4 classes.dex MainActivity$GameSurface.onSurfaceChanged
 *  (code_off 248280; v6 fit re-derivation pending W3/W5): scale = min(w/240, h/400) over the whole immersive
 *  screen, centered on both axes — no 360px cap, no 92vw margin, no stage
 *  padding reservation. `visualH` is the toolbar-safe small viewport height
 *  (100svh); when omitted the live visualViewport.height is used where
 *  available, else the layout height. Pass `{ inspect: true }` for the
 *  ?inspect=1 diagnostic layout (bounded top-aligned frame above the
 *  read-only panels, mirroring the `html[data-inspect="1"] .frame-wrap`
 *  CSS). Keeps the 240:400 ratio and the legacy `bottom`/`viewportH`
 *  fields for existing consumers. */
/**
 * @param {number} w
 * @param {number} h
 */
function inspectFrameSize(w, h) {
  const usableH = Math.max(0, h - FRAME_STAGE_PADDING_PX);
  const width = Math.min(w * 0.92, usableH * FRAME_ASPECT, INSPECT_FRAME_MAX_WIDTH_PX);
  if (!(width > 0)) return null;
  const height = width / FRAME_ASPECT;
  return { width, height, marginX: (w - width) / 2, marginY: 12, bottom: 12 + height, viewportH: h, viewportW: w, inspect: true };
}

/**
 * @param {any} visualH
 * @returns {number}
 */
function liveVisualHeight(visualH) {
  let smallH = Number(visualH);
  if (Number.isFinite(smallH) && smallH > 0) return smallH;
  try {
    const scope = typeof globalThis !== 'undefined' ? globalThis : null;
    const live = scope && scope.visualViewport ? scope.visualViewport.height : NaN;
    smallH = Number(live);
  } catch {
    smallH = NaN;
  }
  return smallH;
}

/**
 * @param {number} w
 * @param {number} h
 * @param {any} visualH
 */
function normalFrameSize(w, h, visualH) {
  const smallH = liveVisualHeight(visualH);
  const usableH = Number.isFinite(smallH) && smallH > 0 ? smallH : h;
  const width = Math.min(w, usableH * FRAME_ASPECT);
  if (!(width > 0)) return null;
  const height = width / FRAME_ASPECT;
  const marginX = (w - width) / 2;
  const marginY = (usableH - height) / 2;
  return { width, height, marginX, marginY, bottom: marginY + height, viewportH: h, viewportW: w };
}

/**
 * @param {any} vw
 * @param {any} vh
 * @param {any} visualH
 * @param {{inspect?:boolean}|undefined|null} [opts]
 */
export function frameSizeForViewport(vw, vh, visualH, opts) {
  const w = Number(vw);
  const h = Number(vh);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
  if (opts && opts.inspect === true) return inspectFrameSize(w, h);
  return normalFrameSize(w, h, visualH);
}
