// @ts-check
/**
 * Native-surface DOM view/controller for one minigame session (IDs 0..6).
 *
 * Native frame contract (MiniGame_Initialize 0x55864 creates a 240x400
 * cache with the picture centered at (60,127); MiniGame_Render 0x54e34
 * copies it to the same logical frame as rooms with no chrome): every
 * minigame renders onto a persistent 240x400 canvas that occupies the
 * same CSS box as canvas#game inside .frame-wrap (width:100%;
 * aspect-ratio:240/400; image-rendering:pixelated), with transparent
 * absolutely-positioned hit cells laid over the picture (like
 * #native-menu-layer). The panel's .panel border/padding/background is
 * neutralized by rules in this file's own STYLE block. No .mg-title /
 * .mg-state elements exist; popup lines and pause state live only in an
 * aria-only status element plus the native canvas popup/timer paint.
 *
 * Lifecycle ownership: the view creates a controller (controller.js) that
 * owns the monotonic active clock and the single paint loop; the host
 * must not tick the session while mounted. Pointer handlers live on the
 * stable root (never on replaced nodes); hold buttons use pointer
 * capture; pointerup/pointercancel on the root plus window blur end the
 * hold (cancel abandons it with no grace).
 *
 * Per-family picture contracts live in the pure visual modules and are
 * only painted here, never re-derived:
 * - ID0 wall.js: persistent 240x400 stage (geometry/lifecycle verified
 *   OK, kept verbatim) with six transparent overlay cells over the
 *   120x146 picture; asset failures stay explicit and never fake a
 *   visual success. Cache adds the outer GameFrame bands/lines before
 *   the border (0x55bf8).
 * - IDs 1..6: black fill + centered raw mt/_IMG_M_<originMap> + black
 *   alpha 150 over 240x400 (0x56024..0x56130) + outer UI + RGB(70,70,70)
 *   border (compose.js miniBackgroundPlan).
 * - ID1 steam.js: mirror child1 at (60,127); six s/_SPR_M_1_0i sequence
 *   = MiniGame_Dry_getBackMotion(heat)-1 with DRY_ALPHA 40/110/180 at
 *   (61+DRY_FIXED_X, 111+DRY_FIXED_Y); tool s/_SPR_M_1_06 seq0 idle /
 *   seq1 held (5 frames, every 4th render); six transparent 60x48 hold
 *   cells, region=(y-127)/48*2+(x-60)/60 (0x53354..0x533e8).
 * - ID2 puzzle.js: base child0 at (60,127); tiles child board[i]+1 at
 *   (60+PUZ_X[col],126+PUZ_X[row]); nine 26x26 cells + 33x14 confirm at
 *   (105,240) (0x531f8..0x532a0).
 * - ID4/5/6 lock.js: base child0 at (60,127); glyphs digit+3 at
 *   (100/116/132,178); indicators at the selected column; digit/up-down/
 *   confirm zones; hold repeat after 1000ms every 4 paints (0x52b38).
 * - ID3 slate.js: base image2 at (60,127), unselected 3+2i then selected
 *   4+2*sel LAST, boxes image0 at (62+9i,262) + image1 at the selected
 *   slot, c/RPT1[9] at (220,380); absolute center positioning clamped
 *   (0x5364c..0x53758); boxes select; cancel zone (188,368,50,30) exits;
 *   held direction >500ms moves 3 (0x52df8). Native pointerdown latches
 *   the first point for the next Render; pointermove does not move it.
 * - Popups popup.js: box (baseX+10,baseY+10) 100x120 (popup 0) or
 *   (baseX+10,baseY+43) 100x54 (2/3), black alpha 140 + RGB(100,100,100)
 *   outline (MiniGame_DrawPopUp 0x5390c); gold first line + white second
 *   line for popup 0; p/RMGC child-4 arrow at (x+88,y+h-11); ANY
 *   pointerdown on the frame during popup 0/2/3 confirms
 *   (0x53064..0x53088) plus an invisible full-frame button.
 * - Timer: each paint calls PKG-B's paintTimerReadout when its
 *   src/render/native-hud.js export exists (feature-checked dynamic
 *   import); otherwise a visible mm:ss.hh fallback paints top-right
 *   (MiniGame_Render 0x55038 GameFrame_drawTimer(1)); the host passes
 *   `timerRemainingMs`.
 * - Exit only for ID3 through the native cancel zone/art;
 *   session.onExit is a rule boundary for IDs 0,1,2,4,5,6; Escape is a
 *   no-op there.
 *
 * Own `mg-` styles only; textContent labels stay on the transparent
 * cells for screen readers and existing UI tests; pointer-first input
 * (keyboard is an extra); touch-safe targets; no answers in UI; no
 * fullscreen changes.
 */
import { MiniGameSession } from '../../domain/minigames/session.js';
import { createMiniGameController } from './controller.js';
import { observeHostLayout } from '../../../../ui/gesture-gate.js';
import { applyMagentaKey, compositeSlate, miniBackgroundPlan } from '../../domain/minigames/compose.js';
import { wallKeyAction, wallMove, isButtonActivationKey } from '../../domain/minigames/input.js';
import {
  buildWallDrawList,
  createWallVisual,
  wallHitFromPoint,
  WALL_TOUCH_CENTERS,
  wallVisualAdvanceAfterPaint,
  wallVisualOnHit,
  wallVisualProcessShake,
  WALL_BAND_B,
  WALL_BAND_G,
  WALL_BAND_R,
  WALL_BASE_H,
  WALL_BASE_W,
  WALL_BASE_X,
  WALL_BASE_Y,
  WALL_BORDER_RECTS,
  WALL_BORDER_RGB,
  WALL_CROP,
  WALL_LOGICAL_H,
  WALL_LOGICAL_W,
} from '../../domain/minigames/wall.js';
import {
  buildSteamDrawList,
  createSteamVisual,
  getCursorDryMotCount,
  setCursorDryMotCount,
  steamCellRect,
  steamHitFromPoint,
  steamVisualAdvanceAfterPaint,
  paintSteamImageAlpha,
  STEAM_ALPHA,
  STEAM_MIRROR_CHILD,
  STEAM_TOOL_CHILD,
} from '../../domain/minigames/steam.js';
import {
  buildPuzzleDrawList,
  puzzleCellRect,
  puzzleHitFromPoint,
  PUZZLE_CONFIRM,
} from '../../domain/minigames/puzzle.js';
import {
  buildLockDrawList,
  lockArrowRects,
  lockDigitRect,
  lockHitFromPoint,
  LOCK_CONFIRM,
} from '../../domain/minigames/lock.js';
import {
  buildSlateDrawList,
  slateAbsolutePos,
  slateBoxRect,
  slateHitFromPoint,
  SLATE_BASE_X,
  SLATE_BASE_Y,
  SLATE_CANCEL_ZONE,
} from '../../domain/minigames/slate.js';
import { paintMiniPopup } from '../../domain/minigames/popup.js';
import { stripPngTrns, applyPngColorkey, restorePackedOpaqueBlack } from '../../../../resources/assets.js';
import { paintNativeAlphaRect } from '../../../../platform/classic/native-alpha.js';
import { native565SurfaceFor, presentNative565Surface } from '../render/native-presentation.js';
import { attachRop1Display } from '../../../../platform/classic/rop1-display.js';
import { ClassicFb565 as Rop1Fb565, createClassicFb565ContextShim as createFb565ContextShim, createClassicFbPresenter as createRop1FbPresenter, decodeClassicPngToImage565 as decodePngToImage565 } from '../../../../platform/classic/fb565-factory.js';
import { executeDrawList } from '../../../../platform/render565/draw-list.js';
import {
  createMiniFb565Surface,
  planMiniLockDrawList,
  planMiniPopupDrawList,
  planMiniPuzzleDrawList,
  planMiniSteamDrawList,
  planMiniWallDrawList,
} from '../render/minigame-fb565.js';
import { pack1NativeRandom } from '../../domain/native-random.js';
import { getActivePatchPolicy } from '../../../../platform/contracts/patch-policy.js';
import {
  paintTimerReadout,
  HUD_OUTER_BANDS,
  HUD_OUTER_LINES,
  HUD_OUTER_LINE_RGB,
  HUD_CHILD_DECO,
  HUD_CHILD_RULE,
  HUD_DECO_X0,
  HUD_DECO_DX,
  HUD_DECO_COUNT,
  HUD_DECO_Y,
  HUD_RULE_POS,
} from '../../../../platform/classic/native-hud.js';
import {
  breakMotion,
  SLATE_BASE_H as SLATE_H,
  SLATE_BASE_W as SLATE_W,
} from '../../domain/minigames/constants.js';
import {
  instructionFor,
  controlTextFor,
  successTextFor,
  failureTextFor,
} from './index.js';

/** Resolve one mount's Pack 1 PatchPolicy (explicit deps win over the active store). */
/**
 * @param {any} deps
 * @returns {any}
 */
function resolveViewPolicy(deps) {
  return deps?.patchPolicy ?? getActivePatchPolicy();
}

/** Structured telemetry only while the approved patch is enabled at this site. */
/**
 * @param {any} policy
 * @param {any} id
 * @param {any} site
 * @param {any} detail
 * @returns {any}
 */
function notePatchFired(policy, id, site, detail = null) {
  if (!policy?.isEnabled?.(id)) return;
  if (typeof policy.patchFired === 'function') policy.patchFired({ id, site, detail });
}

const STYLE = [
  /* The minigame owns the primary in-frame surface: fill the 240:400
     box (native MiniGame_Render owns the whole logical frame). */
  '.mg-root{position:absolute;inset:0;width:100%;height:100%;box-sizing:border-box;',
  'margin:0;padding:0;background:#000;overflow:hidden;}',
  // LoadFrame_Render 0x4d598..0x4d5d0 paints loader8 wholly black.
  // Keep that surface visible until LoadRes and the first composition finish.
  '.mg-root[aria-busy="true"]>*{visibility:hidden;}',
  /* Neutralize the host .panel card inside the frame (PKG-G owns
     public/styles.css; these rules come from this file's own block). */
  '.mg-root .panel,.mg-root.panel{border:none!important;padding:0!important;',
  'margin:0!important;background:transparent!important;border-radius:0!important;}',
  '#panel-minigame{border:none!important;padding:0!important;margin:0!important;',
  'background:transparent!important;border-radius:0!important;}',
  /* Shared 240x400 frame canvas (IDs 1..6; ID0 owns its .mg-wall stage
     below at identical geometry). */
  '.mg-frame{position:absolute;inset:0;width:100%;height:100%;aspect-ratio:240/400;',
  'background:#000;image-rendering:pixelated;touch-action:none;display:block;}',
  '.mg-hit{position:absolute;inset:0;width:100%;height:100%;}',
  /* Stage body fills the frame: the shared frame canvas is absolutely
     positioned (out of flow), so without this the body — and with it the
     hit layer and every cell box — would collapse to zero height and
     observer/Playwright geometry would see no inputs. */
  '.mg-body{position:absolute;inset:0;width:100%;height:100%;}',
  /* Transparent hit cells over the picture (grid-free absolute cells so
     nothing overflows on narrow phones). */
  '.mg-cell{position:absolute;background:transparent;border:none;padding:0;margin:0;',
  'color:transparent;cursor:pointer;touch-action:none;user-select:none;',
  '-webkit-user-select:none;-webkit-tap-highlight-color:transparent;}',
  '.mg-cell:focus-visible{outline:2px solid rgba(255,255,255,0.9);outline-offset:-2px;}',
  /* Cell textContent/accessible names stay for screen readers and
     existing UI tests; never visible over the recovered art. */
  '.mg-cell.mg-legacy{color:transparent!important;text-shadow:none!important;font-size:10px;}',
  '.mg-compat{position:absolute!important;width:1px!important;height:1px!important;',
  'opacity:0!important;pointer-events:none!important;overflow:hidden!important;}',
  /* Ghost controls: real, accessible, observer/Playwright-visible inputs
     with non-zero in-frame boxes, but transparent colors so the native
     artwork stays unaltered for the player. Never opacity:0 (the frame
     observer's visible() predicate and Playwright actionability reject
     opacity:0). Strips live in the top dead band (y0..~84) above the
     120x146 picture (y127..273), so they never cover native touch zones. */
  '.mg-ghostbar{position:absolute;left:0;right:0;top:0;display:flex;gap:4px;',
  'padding:2px 4px;box-sizing:border-box;min-height:28px;}',
  '.mg-ghostbar-row2{top:28px;}',
  '.mg-ghostbar-row3{top:56px;}',
  'button.mg-ghost{flex:1 1 0;min-height:24px;min-width:0;background:transparent!important;',
  'border:none!important;color:transparent!important;text-shadow:none!important;font-size:10px;',
  'touch-action:manipulation;cursor:pointer;-webkit-tap-highlight-color:transparent;}',
  'button.mg-ghost:focus-visible{outline:2px solid rgba(255,255,255,0.9);outline-offset:-2px;}',
  '.mg-root[data-native-key-render] button:hover,',
  '.mg-root[data-native-key-render] button:active,',
  '.mg-root[data-native-key-render] button:focus-visible{outline:none;border-color:transparent;background:transparent;}',
  /* Aria-only mirrors (popup lines, pause state, notes for screen
     readers and existing UI tests); never visible chrome. */
  '.mg-aria{position:absolute!important;width:1px!important;height:1px!important;',
  'margin:-1px!important;padding:0!important;overflow:hidden!important;',
  'clip:rect(0 0 0 0)!important;white-space:nowrap!important;border:0!important;}',
  '.mg-grid{display:grid;gap:8px;}',
  '.mg-grid.c2{grid-template-columns:repeat(2,1fr);}',
  '.mg-grid.c3{grid-template-columns:repeat(3,1fr);}',
  '.mg-btn{min-height:48px;min-width:48px;padding:10px 8px;background:#2a2a3a;',
  'color:#fff;border:1px solid #666;border-radius:6px;cursor:pointer;',
  'touch-action:manipulation;user-select:none;-webkit-user-select:none;}',
  '.mg-btn[aria-pressed="true"]{background:#4a6a8a;}',
  '.mg-btn:disabled{opacity:0.45;cursor:default;}',
  /* Hit cells also carry .mg-btn for the frozen query hooks. Keep every
     visual/box-model value transparent after the generic button rules so
     the cells cannot cover or enlarge the native minigame artwork. */
  '.mg-btn.mg-cell{min-height:0;min-width:0;padding:0;background:transparent;',
  'border:none;border-radius:0;color:transparent;}',
  '.mg-hold{touch-action:none;}',
  '.mg-row{display:flex;gap:8px;align-items:center;}',
  '.mg-bar{flex:1;height:10px;background:#333;border-radius:2px;overflow:hidden;}',
  '.mg-bar>i{display:block;height:100%;background:#e08030;}',
  '.mg-slate{width:100%;aspect-ratio:120/146;background:#000;',
  'touch-action:none;image-rendering:pixelated;}',
  /* The ID0 stage fills the frame it is mounted in: the host moves
     #panel-minigame into .frame-wrap (width = min(100vw, 100svh*0.6)), so a
     240px cap here painted the wall at 1x inside a 2-3x frame (live report
     2026-09-20 "미니게임의 사이즈가 너무 작음"). */
  '.mg-wall-stage{position:absolute;inset:0;width:100%;height:100%;margin:0 auto;}',
  '.mg-wall{position:absolute;inset:0;display:block;width:100%;height:100%;aspect-ratio:240/400;background:#000;',
  'image-rendering:pixelated;touch-action:manipulation;}',
  '.mg-wall-hit{position:absolute;inset:0;width:100%;height:100%;}',
  '.mg-wall-grid{position:absolute;left:25%;top:31.75%;width:50%;height:36%;',
  'display:grid;grid-template-columns:repeat(2,1fr);grid-template-rows:repeat(3,1fr);gap:0;}',
  '.mg-wall-grid > button.mg-btn{background:transparent;border:1px solid rgba(255,255,255,0.25);',
  'color:#fff;font-size:10px;line-height:1.2;min-height:0;min-width:0;padding:2px;',
  'text-shadow:0 1px 2px #000,0 0 2px #000;touch-action:manipulation;}',
  '.mg-wall-grid > button.mg-btn:focus-visible{outline:2px solid #fff;outline-offset:-2px;}',
  '.mg-wall-grid.mg-wall-art > button.mg-btn{border-color:transparent;color:transparent;',
  'text-shadow:none;}',
  '.mg-wall-grid.mg-wall-art > button.mg-btn:hover{outline:none;border-color:transparent;}',
  '.mg-wall-grid.mg-wall-art > button.mg-btn:focus-visible{outline:2px solid #fff;',
  'outline-offset:-2px;border-color:transparent;color:transparent;text-shadow:none;}',
  /* Native Pack-1 wall play draws the hammer sprite on the selected cell
     (MiniGame_Render 0x5509c..0x55228); MiniGame_Initialize 0x55bfc only
     paints the four RGB70 picture borders. A browser focus ring over the
     recovered art is extra chrome, and native key movement does not move
     DOM focus. Keep the ring for the non-native fallback above. */
  '.mg-root[data-native-key-render] .mg-wall-grid.mg-wall-art > button.mg-btn:focus-visible{',
  'outline:none;border-color:transparent;color:transparent;text-shadow:none;}',
].join('');

/**
 * @param {any} tag
 * @param {any} cls
 * @param {any} [text]
 * @returns {any}
 */
function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * @param {any} session
 * @param {any} policy
 * @returns {any}
 */
function popupLine(session, policy = null) {
  if (session.popup === 0) return `${instructionFor(session.id, policy)} / ${controlTextFor(session.id, policy)}`;
  if (session.popup === 2) return successTextFor(session.id, policy);
  if (session.popup === 3) return failureTextFor(session.id, policy);
  return controlTextFor(session.id, policy);
}

/**
 * @param {any} img
 * @returns {any}
 */
function rasterize(img) {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = /** @type {any} */ (canvas.getContext('2d'));
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  applyMagentaKey(data.data); // native RGB565 rule; no-op when alpha already keyed
  return { w: canvas.width, h: canvas.height, data: data.data };
}

/**
 * @param {any} url
 * @returns {any}
 */
function loadImage(url) {
  return new Promise((/** @type {any} */ resolve, /** @type {any} */ reject) => {
    const img = new globalThis.Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`minigame view: art failed ${url}`));
    img.src = url;
  });
}

/** Pct helper: native logical rect -> CSS % over the 240x400 frame. */
/**
 * @param {any} v
 * @param {any} base
 * @returns {any}
 */
function pct(v, base) {
  return `${(v / base) * 100}%`;
}

/**
 * @param {any} ctx
 * @param {any} ui
 * @returns {any}
 */
function paintOuterDecorations(ctx, ui) {
  if (!ctx || !ui || typeof ctx.drawImage !== 'function') return;
  const deco = ui[HUD_CHILD_DECO];
  if (deco) {
    for (let k = 0; k < HUD_DECO_COUNT; k += 1) {
      const x = HUD_DECO_X0 + HUD_DECO_DX * k;
      for (const y of HUD_DECO_Y) ctx.drawImage(deco, x, y);
    }
  }
  const rule = ui[HUD_CHILD_RULE];
  if (rule) {
    for (const pos of HUD_RULE_POS) ctx.drawImage(rule, pos.x, pos.y);
  }
}

/**
 * Outer GameFrame bands+lines+deco+rules (native 0x55bf8
 * GameFrame_drawGameOutUI 0x3c4fc: 2 bands, 2 lines, 16 deco ticks, 2 rule bars).
 */
/**
 * @param {any} ctx
 * @param {any} ui
 * @returns {any}
 */
export function paintOuterBands(ctx, ui = null) {
  if (!ctx || typeof ctx.fillRect !== 'function') return;
  const prev = ctx.fillStyle;
  try {
    ctx.fillStyle = '#000';
    for (const band of HUD_OUTER_BANDS) ctx.fillRect(band.x, band.y, band.w, band.h);
    ctx.fillStyle = `rgb(${HUD_OUTER_LINE_RGB},${HUD_OUTER_LINE_RGB},${HUD_OUTER_LINE_RGB})`;
    for (const line of HUD_OUTER_LINES) ctx.fillRect(line.x, line.y, line.w, line.h);
    paintOuterDecorations(ctx, ui);
  } catch { /* expected: best-effort outer paint */ }
  try { ctx.fillStyle = prev; } catch { /* expected: restore best-effort */ }
}

/**
 * @returns {any}
 */
function createEmptySlateState() {
  return { loaded: false, failed: false, base: null, layers: [], frames: [], boxes: [], cancel: null, bg: null, lastKey: '' };
}

/** One mount's live state: session, DOM nodes, art, gesture flags and controller. */
/**
 * @param {any} container
 * @param {any} deps
 * @returns {any}
 */
function createViewRuntime(container, deps) {
  const doc = globalThis.document;
  if (!container || container.nodeType !== 1) throw new TypeError('minigame view: container element required');
  const session = deps.session instanceof MiniGameSession
    ? deps.session
    : new MiniGameSession({ id: deps.id ?? 0, patchPolicy: deps.patchPolicy ?? null });
  const assets = deps.assets ?? null;
  // Resource-backed Pack1 mounts retain loader ownership until every
  // required image has decoded (LoadFrame_Process 0x4d7ec -> Finalize
  // 0x4d69c). No-asset or non-raster standalone mounts retain their fallback controls.
  const waitForNativeArt = ((deps.nativeKeyRender === true && session.id !== 1)
    || (deps.nativeDryerInput === true && session.id === 1))
    && typeof assets?.groupChildren === 'function'
    && typeof globalThis.fetch === 'function'
    && typeof globalThis.createImageBitmap === 'function'
    && typeof globalThis.Image === 'function';
  let completeFirstPaint = null;
  const firstPaint = waitForNativeArt ? new Promise((/** @type {any} */ resolve) => { completeFirstPaint = resolve; }) : undefined;
  const abort = new AbortController();
  return {
    container,
    deps,
    doc,
    session,
    assets,
    waitForNativeArt,
    nativeArtPublished: !waitForNativeArt,
    completeFirstPaint,
    firstPaint,
    familyArtReady: null,
    arrowArtReady: Promise.resolve(null),
    slateCancelReady: Promise.resolve(null),
    hudUi: deps.hudUi ?? deps.ui ?? null,
    // Shared outer-art (deco/rule) readiness: every family art loader joins
    // this gate (like assets.timerStripReady), so the first art-ready paint
    // already carries the 32 ticks + 2 rules instead of popping them in
    // later (native MiniGame_Initialize 0x55bf8 draws them synchronously).
    // Always a promise, never rejects; resolved until loadOuterArt starts.
    outerArtReady: Promise.resolve(null),
    timerRemainingMs: typeof deps.timerRemainingMs === 'function' ? deps.timerRemainingMs : null,
    onTimerPaint: typeof deps.onTimerPaint === 'function' ? deps.onTimerPaint : null,
    abort,
    signal: abort.signal,
    busyFrame: deps.frame ?? deps.busyFrame ?? null,
    // Per-mount decoded-art cache (shared across this mount's loaders only).
    imageCache: new Map(),
    exited: false,
    nativeAckRetained: false,
    timerPaintConsumed: false,
    // Gesture identity, not a timeout: a long-held overlay press must not
    // become a second native input when its browser click finally arrives.
    nativeWallPointerClicks: new WeakSet(),
    nativeDryerPointerUps: new WeakSet(),
    nativeTimerResumePending: false,
    pack1NativeTouchCoordinates: false,
    phase: null,
    refs: null,
    // ID3 slate art (pieces keep drawable canvas + raster buffer).
    slate: createEmptySlateState(),
    // Shared IDs 1..6 art (cancel arrow for popups, dimmed-bg fallback).
    art12: { bg: null, cancel: null, arrow: null, arrowState: 'missing' },
    // ID1 persistent steam visual/cache.
    steam: null,
    // ID0 persistent wall stage (canvas survives popup changes).
    wall: null,
    puzzleArt: null,
    puzzleLoading: false,
    lockArt: null,
    lockLoading: false,
    // ID4/5/6 held-arrow state ({ kind, index, startMs, paints }).
    lockHold: null,
    lockHoldEndedAt: 0,
    lockHoldEndedRepeated: false,
    // Legacy ID3 canvas drag flag; native ID3 consumes press points only.
    slateDrag: null,
    layout: null,
    ctl: null,
    steamView: null,
    slateView: null,
    lockView: null,
    pointFromFrameEvent: null,
    nativeLogicalCoordinate: null,
    shadow: null,
    text: null,
    body: null,
    note: null,
    footer: null,
    confirmBtn: null,
    exitBtn: null,
    compat: null,
    compatLayerBtns: null,
    compatSelectBtns: null,
    compatArrowBtns: null,
    frame: null,
    hit: null,
    statusState: null,
  };
}

/**
 * @param {any} rt
 * @param {any} label
 * @param {any} ariaLabel
 * @param {any} action
 * @returns {any}
 */
function makeCompatButton(rt, label, ariaLabel, action) {
  const button = el('button', 'mg-btn mg-ghost', label);
  button.type = 'button';
  if (ariaLabel && typeof button.setAttribute === 'function') {
    button.setAttribute('aria-label', ariaLabel);
  }
  button.addEventListener('click', (/** @type {any} */ event) => {
    if (isPack1PointerClick(rt, event)) return;
    safe(rt, () => {
      if (!inputLive(rt)) return;
      action();
      rt.ctl.sync();
    });
  }, { signal: rt.signal });
  return button;
}

/**
 * @param {any} rt
 * @returns {any}
 */
function buildViewDom(rt) {
  const { doc, session } = rt;
  rt.container.innerHTML = '';
  const shadow = el('div', 'mg-root');
  if (rt.waitForNativeArt) shadow.setAttribute('aria-busy', 'true');
  if (rt.deps.nativeKeyRender === true || rt.deps.nativeDryerInput === true) shadow.setAttribute('data-native-key-render', 'true');
  const style = doc.createElement('style');
  style.textContent = STYLE;
  shadow.append(style);
  // No .mg-title/.mg-state elements: native MiniGame_Render draws only
  // cache, picture, sprites, popup and timer (0x55000..0x55038). Popup
  // lines + notes below are aria-only mirrors for screen readers and
  // existing UI tests, never visible chrome.
  const text = el('div', 'mg-text mg-aria', '');
  const body = el('div', 'mg-body');
  const note = el('div', 'mg-note mg-aria', '');
  // Ghost footer: real in-frame inputs (observer counts them, route
  // drivers click them) with transparent colors so no chrome is visible.
  // Top dead band, never over the picture or native zones.
  const footer = el('div', 'mg-ghostbar');
  const confirmBtn = el('button', 'mg-btn mg-ghost', '확인');
  const exitBtn = el('button', 'mg-btn mg-ghost', '나가기');
  confirmBtn.type = 'button';
  exitBtn.type = 'button';
  footer.append(confirmBtn, exitBtn);
  // Per-ID ghost mirror rows (transparent, real boxes, top dead band):
  // - ID3 slate: frozen tests + route drivers use '네모 N' selection and
  //   arrow steps; the native box cells + canvas taps stay the primary
  //   inputs and these mirrors dispatch the same session actions.
  // - ID4/5/6 lock: route drivers use '선택 N' to pick a digit; the
  //   native digit-zone cells stay primary and dispatch the same action.
  const compat = el('div', '');
  const compatLayerBtns = [0, 1, 2].map((/** @type {any} */ layer) => makeCompatButton(rt, `네모 ${layer + 1}`, null, () => {
    rt.session.dispatch({ type: 'selectLayer', layer });
  }));
  const compatSelectBtns = [0, 1, 2].map((/** @type {any} */ index) => makeCompatButton(rt, `선택 ${index + 1}`, null, () => {
    rt.session.dispatch({ type: 'selectDigit', index });
  }));
  const compatArrowBtns = [
    ['left', '←'], ['up', '↑'], ['down', '↓'], ['right', '→'],
  ].map(([direction, label]) => makeCompatButton(rt, label, `슬레이트 ${direction} 이동`, () => {
    rt.session.dispatch({ type: 'slateMove', direction });
  }));
  if (session.id === 3) {
    const layerRow = el('div', 'mg-ghostbar mg-ghostbar-row2');
    layerRow.append(...compatLayerBtns);
    const arrowRow = el('div', 'mg-ghostbar mg-ghostbar-row3');
    arrowRow.append(...compatArrowBtns);
    compat.append(layerRow, arrowRow);
  } else if (session.id >= 4) {
    const selRow = el('div', 'mg-ghostbar mg-ghostbar-row2');
    selRow.append(...compatSelectBtns);
    compat.append(selRow);
  }
  // Shared 240x400 frame canvas + transparent hit layer (IDs 1..6; ID0
  // owns its persistent .mg-wall stage at identical geometry, so the
  // shared canvas stays unsized and detached for ID0).
  const frame = doc.createElement('canvas');
  frame.className = session.id === 3 ? 'mg-frame mg-slate' : 'mg-frame';
  if (session.id !== 0) {
    frame.width = WALL_LOGICAL_W;
    frame.height = WALL_LOGICAL_H;
    attachRop1Display(frame);
  }
  if (typeof frame.setAttribute === 'function') {
    frame.setAttribute('role', 'img');
    frame.setAttribute('aria-label', '미니게임 화면');
  }
  const hit = el('div', 'mg-hit');
  // Aria-only pause/timer status (R26 keeps an aria-only status element).
  const statusState = el('div', 'mg-aria mg-status', '');
  if (session.id === 0) {
    shadow.append(text, body, note, footer, compat, statusState);
  } else {
    body.append(frame, hit);
    shadow.append(text, body, note, footer, compat, statusState);
  }
  rt.container.append(shadow);
  rt.shadow = shadow;
  rt.text = text;
  rt.body = body;
  rt.note = note;
  rt.footer = footer;
  rt.confirmBtn = confirmBtn;
  rt.exitBtn = exitBtn;
  rt.compat = compat;
  rt.compatLayerBtns = compatLayerBtns;
  rt.compatSelectBtns = compatSelectBtns;
  rt.compatArrowBtns = compatArrowBtns;
  rt.frame = frame;
  rt.hit = hit;
  rt.statusState = statusState;
}

/** Native touch-point resolution inside the 240x400 frame (nativeKeyRender path). */
/**
 * @param {any} rt
 * @param {any} p
 * @returns {any}
 */
function nativePuzzlePoint(rt, p) {
  const hitRes = puzzleHitFromPoint(p.x, p.y);
  if (hitRes?.kind === 'cell') rt.session.dispatch({ type: 'move', cell: hitRes.cell });
  // MiniGame_checkTouchPoint 0x5326c..0x532a0 stores the confirm zone,
  // then calls nBASE_KeyPressed(-5) like a pointer-owned key. It must not
  // join the physical B45/B130 queue: KeyPressed 0x54010..0x54018 drops
  // the touch while _iKeyCode is owned and 0x5402c otherwise latches it
  // for this same Render's KeyProc.
  else if (hitRes?.kind === 'confirm') rt.ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', pointer: true });
}

/**
 * @param {any} rt
 * @param {any} result
 * @param {any} receipt
 * @returns {any}
 */
function handleControllerExit(rt, result, receipt) {
  if (rt.exited) return;
  rt.exited = true;
  const nativeAck = receipt?.kind === 'native-key-render-exit'
    && receipt.session === rt.session && receipt.controller === rt.ctl && (rt.ctl.nativeKeyRender || rt.ctl.nativeDryerInput);
  rt.nativeAckRetained = nativeAck;
  // KeyProc's ACK (or ID3 CLR return) finalizes before Process/draw.
  // Retain the actual last completed family canvas, not ID0's unused
  // shared frame: a callback must not synthesize the exit picture.
  if (!nativeAck) update(rt, rt.session.snapshot());
  if (typeof rt.deps.onExit === 'function') {
    rt.deps.onExit(result, nativeAck
      ? { ...receipt, canvas: rt.session.id === 0 ? rt.wall?.canvas ?? null : rt.frame }
      : receipt);
  }
}

/**
 * @param {any} rt
 * @returns {any}
 */
function createViewController(rt) {
  return createMiniGameController(rt.session, {
    now: rt.deps.now,
    scheduler: rt.deps.scheduler,
    onFrame: rt.deps.onFrame,
    nativeKeyRender: rt.deps.nativeKeyRender,
    nativeDryerInput: rt.deps.nativeDryerInput,
    gesture: rt.deps.gesture, patchPolicy: resolveViewPolicy(rt.deps),
    frame: rt.busyFrame,
    autoStart: true,
    ready: !rt.waitForNativeArt,
    onPaint: (/** @type {any} */ snap, /** @type {any} */ paintContext) => update(rt, snap, paintContext),
    onNativeWallHit: (/** @type {any} */ hitInfo) => queueNativeWallHit(rt, hitInfo),
    onNativeWallPoint: (/** @type {any} */ p) => viewWallHitFromPoint(rt, p.x, p.y),
    onNativeDryerPoint: (/** @type {any} */ p) => viewSteamHitFromPoint(rt, p.x, p.y),
    onNativeSlatePoint: (/** @type {any} */ p) => slatePointAction(rt, p, { deferred: true }),
    onNativePuzzlePoint: (/** @type {any} */ p) => nativePuzzlePoint(rt, p),
    onNativeLockPoint: (/** @type {any} */ p) => lockHitFromPoint(p.x, p.y, rt.session.snapshot().selectedDigit ?? 0),
    onTimerPause: (/** @type {any} */ p) => onTimerPause(rt, p),
    onEffects: typeof rt.deps.onEffects === 'function' ? rt.deps.onEffects : () => {},
    onExit: (/** @type {any} */ result, /** @type {any} */ receipt) => handleControllerExit(rt, result, receipt),
  });
}

/**
 * Frame point adapter: Pack1 native coordinates truncate+clamp to the logical
 * 240x400 surface. The helper pair stays self-contained so the Pack1 slate
 * audit can extract and execute it in isolation.
 */
/**
 * @param {any} frame
 * @param {any} pack1NativeTouchCoordinates
 * @returns {any}
 */
function createFramePointAdapter(frame, pack1NativeTouchCoordinates) {
  /**
   * @param {any} value
   * @param {any} extent
   * @returns {any}
   */
  function nativeLogicalCoordinate(value, extent) {
    if (!pack1NativeTouchCoordinates) return value;
    return Math.max(0, Math.min(extent - 1, Math.trunc(value)));
  }
  /**
   * @param {any} event
   * @returns {any}
   */
  function pointFromFrameEvent(event) {
    if (pack1NativeTouchCoordinates && event?.rop1GuestPoint) return event.rop1GuestPoint;
    const rect = (typeof frame.getBoundingClientRect === 'function')
      ? frame.getBoundingClientRect()
      : null;
    if (!rect || !(rect.width > 0) || !(rect.height > 0)) return null;
    if (typeof event?.clientX !== 'number' || typeof event?.clientY !== 'number') return null;
    const adapter = pack1NativeTouchCoordinates
      ? (frame.rop1DisplayPoint ?? frame.ownerDocument?.querySelector?.('#game')?.rop1DisplayPoint)
      : null;
    if (adapter) return adapter(event);
    const x = ((event.clientX - rect.left) * WALL_LOGICAL_W) / rect.width;
    const y = ((event.clientY - rect.top) * WALL_LOGICAL_H) / rect.height;
    return {
      x: nativeLogicalCoordinate(x, WALL_LOGICAL_W),
      y: nativeLogicalCoordinate(y, WALL_LOGICAL_H),
    };
  }
  return { pointFromFrameEvent, nativeLogicalCoordinate };
}

/** Pointer-generated click guard for the Pack 1 native modes. */
/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
function isPack1PointerClick(rt, event) {
  // Pointer-generated clicks have a non-zero click count or PointerEvent
  // type; keyboard and assistive activation clicks have detail 0.
  const pointerClick = rt.pack1NativeTouchCoordinates
    && (event?.detail > 0 || Boolean(event?.pointerType));
  if (!pointerClick) return false;
  if (typeof event.preventDefault === 'function') event.preventDefault();
  if (typeof event.stopPropagation === 'function') event.stopPropagation();
  return true;
}

// FACT 4 (mirrors isPrimaryPointerButton in src/app.js): native MotionEvent
// has no right/middle mouse-button analogue, so non-primary presses and
// their matching releases are dropped (unit-test plain events omit button).
/**
 * @param {any} event
 * @returns {any}
 */
function isPrimaryPointerEvent(event) {
  return event?.button == null || event.button === 0;
}

/**
 * @returns {any}
 */
function nowClock() {
  try {
    if (typeof globalThis.performance?.now === 'function') return globalThis.performance.now();
  } catch { /* expected: clock sampling is best-effort */ }
  return Date.now();
}

/**
 * @param {any} rt
 * @param {any} fn
 * @returns {any}
 */
function safe(rt, fn) {
  try {
    fn();
  } catch (err) {
    rt.note.textContent = `오류: ${(/** @type {any} */ (err)).message}`;
  }
}

/**
 * Host-pause gate: while the controller is inactive (host pause button
 * or hidden tab), every view input silently no-ops — no dispatch, no
 * paint, no error banner. Distinct from popup timerRunning=false
 * (instructions/results), which still allows confirms while active.
 */
/**
 * @param {any} rt
 * @returns {any}
 */
function inputLive(rt) {
  return rt.ctl.ready && rt.nativeArtPublished && rt.ctl.active === true && !rt.ctl.destroyed && !rt.exited && !rt.signal.aborted
    && (!(rt.ctl.nativeDryerInput || rt.ctl.nativeKeyRender)
      || (rt.deps.hostInputLive ? rt.deps.hostInputLive() : globalThis.document?.hidden !== true));
}

/**
 * @param {any} rt
 * @param {any} p
 * @returns {any}
 */
function publishTimerPause(rt, p) {
  // S18-R32-03: the pack-1 APK shows no countdown-state sentence
  // (MiniGame_Render 0x54d88 draws cache/picture/sprites/popup/timer only,
  // with no text call), so pack 1 writes nothing here. Packs 2-6 keep it.
  if (rt.deps.nativeKeyRender !== true && rt.deps.nativeDryerInput !== true) {
    rt.statusState.textContent = p ? '일시정지 (카운트다운 정지)' : '진행 중 (카운트다운 동작)';
  }
  if (typeof rt.deps.onTimerPause === 'function') rt.deps.onTimerPause(p);
}

/**
 * @param {any} rt
 * @param {any} p
 * @returns {any}
 */
function onTimerPause(rt, p) {
  // SetPop(-1) 0x538b4 leaves the clock paused. IDs0/1/2 resume only
  // after family/popup drawing, at Render's tail 0x55070..0x55094.
  if (p === false && ((rt.deps.nativeKeyRender === true && [0, 2].includes(rt.session.id))
    || (rt.deps.nativeDryerInput === true && rt.session.id === 1))) {
    rt.nativeTimerResumePending = true;
    return;
  }
  rt.nativeTimerResumePending = false;
  publishTimerPause(rt, p);
}

/**
 * @param {any} rt
 * @returns {any}
 */
function readFrameContext(rt) {
  try {
    const ctx = drawingContext(rt, rt.frame);
    if (ctx && typeof ctx === 'object' && 'imageSmoothingEnabled' in ctx) {
      try { ctx.imageSmoothingEnabled = false; } catch { /* expected: smoothing is optional */ }
    }
    return ctx ?? null;
  } catch {
    return null;
  }
}

/** Retained Pack-1 RGB565 surfaces by visible minigame canvas. */
const miniFbSurfaces = new WeakMap();

/** Last IR draw list executed per visible canvas (kept off the surface). */
const miniLastDrawLists = new WeakMap();

/** Retained RGB565 framebuffer for one visible canvas (null when none). */
/**
 * @param {any} canvas
 * @returns {any}
 */
export function miniSurfaceFbOf(canvas) {
  return miniFbSurfaces.get(canvas)?.fb ?? null;
}

/** Last RGB565 draw list executed for one visible canvas (null when none). */
/**
 * @param {any} canvas
 * @returns {any}
 */
export function miniSurfaceLastDrawListOf(canvas) {
  return miniLastDrawLists.get(canvas) ?? null;
}

/**
 * @param {any} rt
 * @param {any} canvas
 * @returns {any}
 */
function miniFbSurfaceFor(rt, canvas) {
  const existing = miniFbSurfaces.get(canvas);
  if (existing) return existing;
  let surface = null;
  try {
    surface = createMiniFb565Surface(canvas, {
      enabled: true,
      policy: resolveViewPolicy(rt.deps),
      doc: rt.doc,
      Fb565: Rop1Fb565,
      createContextShim: createFb565ContextShim,
      // Minigame overlays borrow the host's shared physical layout.presenter;
      // closing/switching a minigame must not tear down the shared WebGL surface.
      createPresenter: (/** @type {any} */ target, /** @type {any} */ options) => createRop1FbPresenter(target, { ...options, ownsNearest: false }),
    });
  } catch { return null; }
  if (surface) miniFbSurfaces.set(canvas, surface);
  return surface;
}

/**
 * @param {any} canvas
 * @returns {any}
 */
function disposeMiniFbSurface(canvas) {
  if (!canvas) return;
  miniLastDrawLists.delete(canvas);
  const surface = miniFbSurfaces.get(canvas);
  if (!surface) return;
  miniFbSurfaces.delete(canvas);
  try { surface.dispose?.(); } catch { /* expected: fb teardown is best-effort */ }
}

/**
 * Execute one planned Pack-1 minigame draw list directly on the active
 * RGB565 framebuffer for `canvas`, recording it as that surface's last
 * list. Returns false (painting nothing) when RGB565 presentation is
 * off or no surface is active, so callers keep their legacy paint.
 */
/**
 * @param {any} rt
 * @param {any} canvas
 * @param {any} list
 * @param {any} font
 * @returns {any}
 */
function paintMiniListViaFb565(rt, canvas, list, { font = null } = {}) {
  if (!list || rt.deps.nativeRgb565Presentation !== true) return false;
  const fb = miniSurfaceFbOf(canvas);
  if (!fb) return false;
  executeDrawList(fb, list, { font, policy: resolveViewPolicy(rt.deps) });
  miniLastDrawLists.set(canvas, list);
  return true;
}

// DOM/input/receipts keep the visible family canvas. Only drawing moves
// to a persistent raw raster; normalized display bytes never feed alpha.
/**
 * @param {any} rt
 * @param {any} canvas
 * @returns {any}
 */
function drawingContext(rt, canvas) {
  if (!canvas || typeof canvas.getContext !== 'function') return null;
  const enabled = rt.deps.nativeRgb565Presentation === true
    && (rt.session.id !== 0 || canvas !== rt.frame);
  if (enabled) {
    const surface = miniFbSurfaceFor(rt, canvas);
    if (surface?.ctx) return surface.ctx;
  }
  return native565SurfaceFor(canvas, { enabled })?.ctx ?? canvas.getContext('2d');
}

/**
 * @param {any} rt
 * @param {any} canvas
 * @returns {any}
 */
function presentCanvas(rt, canvas) {
  if (rt.deps.nativeRgb565Presentation !== true || !canvas
    || rt.signal.aborted || rt.ctl.destroyed || !rt.ctl.active || rt.nativeAckRetained) return false;
  const surface = miniFbSurfaces.get(canvas);
  if (surface) return surface.present();
  return presentNative565Surface(canvas);
}

/**
 * @param {any} rt
 * @param {any} ctx
 * @returns {any}
 */
function visibleTimerCanvas(rt, ctx) {
  const familyCanvas = rt.session.id === 0 ? rt.wall?.canvas : rt.frame;
  if (familyCanvas && ctx === drawingContext(rt, familyCanvas)) return familyCanvas;
  if (rt.session.id === 0 && (ctx === readFrameContext(rt) || ctx?.canvas === rt.frame)) return null;
  return ctx?.canvas ?? null;
}

/**
 * @param {any} ctx
 * @returns {any}
 */
function paintBorder(ctx) {
  if (!ctx || typeof ctx.fillRect !== 'function') return;
  const prev = ctx.fillStyle;
  try {
    ctx.fillStyle = `rgb(${WALL_BORDER_RGB[0]},${WALL_BORDER_RGB[1]},${WALL_BORDER_RGB[2]})`;
    for (const r of WALL_BORDER_RECTS) ctx.fillRect(r.x, r.y, r.w, r.h);
  } catch { /* expected: border paint is best-effort */ }
  try { ctx.fillStyle = prev; } catch { /* expected: fillStyle restore is best-effort */ }
}

/** IDs 1..6 cache: black + centered raw origin map + alpha-150 full dim
 * (0x56024..0x56130) + outer UI + border. */
/**
 * @param {any} rt
 * @param {any} ctx
 * @param {any} bg
 * @returns {any}
 */
function paintViewBackground(rt, ctx, bg) {
  if (!ctx) return;
  try {
    if (typeof ctx.fillRect === 'function') {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, WALL_LOGICAL_W, WALL_LOGICAL_H);
    }
    if (bg && typeof ctx.drawImage === 'function') {
      const w = bg.width ?? bg.naturalWidth ?? 0;
      const h = bg.height ?? bg.naturalHeight ?? 0;
      if (w > 0 && h > 0) {
        ctx.drawImage(bg, ((WALL_LOGICAL_W - w) >> 1), ((WALL_LOGICAL_H - h) >> 1));
      }
    }
    // Native 0x56128 dims the already-packed RGB565 framebuffer at alpha150;
    // Canvas source-over uses different channel precision and /255 weights.
    paintNativeAlphaRect(ctx, { x: 0, y: 0, w: WALL_LOGICAL_W, h: WALL_LOGICAL_H }, 150);
  } catch { /* expected: background paint is best-effort */ }
  paintOuterBands(ctx, rt.hudUi);
  paintBorder(ctx);
}

// ---- PNG path (renderer.js loadImage rule) ----
/**
 * @param {any} cache
 * @param {any} key
 * @param {any} create
 * @returns {any}
 */
function cachedImageLoad(cache, key, create) {
  // Per-mount decoded-art cache keyed by URL + the active patch mode so a
  // strict-original decode never collides with a patched one. Each mount
  // owns its own Map (late art from a destroyed mount must not leak).
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  const pending = create();
  cache.set(key, pending);
  pending.catch(() => { if (cache.get(key) === pending) cache.delete(key); });
  return pending;
}

/**
 * Decode one PNG-origin minigame image (wall hammer, dryer tool/steam and
 * lock art share this loader). Exported for regression tests, like
 * paintOuterBands above; production callers are the family art loaders.
 */
/**
 * @param {any} rt
 * @param {any} url
 * @returns {any}
 */
export function loadPngImage(rt, url) {
  const policy = resolveViewPolicy(rt.deps);
  const keepTrns = policy.isEnabled('ROP1-B143');
  const native565 = rt.deps.nativeRgb565Presentation === true;
  const cacheKey = `png|${native565 ? '565' : 'canvas'}|${policy.mode}|${keepTrns ? 'b143' : 'native'}|${url}`;
  return cachedImageLoad(rt.imageCache, cacheKey, () => (async () => {
    const canBitmap = typeof globalThis.createImageBitmap === 'function';
    if (typeof globalThis.fetch !== 'function' || (!native565 && !canBitmap)) {
      throw new Error('minigame art: fetch/createImageBitmap unavailable for PNG art');
    }
    const response = await globalThis.fetch(url);
    if (!response.ok) throw new Error(`minigame view: art failed ${url}`);
    const raw = new Uint8Array(await response.arrayBuffer());
    if (native565) {
      try {
        return decodePngToImage565(raw, { format: 'png', url, policy, pack1: true });
      } catch { /* expected: unsupported PNG flavour falls through to browser decode */ }
    }
    if (!canBitmap) {
      throw new Error('minigame art: fetch/createImageBitmap unavailable for PNG art');
    }
    // Approved ROP1-B143 (S20-02): the APK's _knlGrpCreateImagePNG 0x633b8 discards tRNS (0x63600-0x63628) and internalGrpCopyFrameBuffer 0x5f10c skips only 0xF81F; the port honours PNG tRNS alpha while keeping the 0xF81F magenta key transparent.
    // When B143 is disabled the tRNS chunk must be stripped BEFORE the
    // browser decodes: a kept tRNS makes the decoder emit those pixels
    // transparent and premultiplication destroys their original RGB
    // (usually to black), after which the native magenta key below would
    // wrongly paint them opaque black. Stripping first retains the
    // original RGB for every valid PNG colour type; stripPngTrns copies
    // its input, so the fetched source bytes are never mutated.
    const stripped = stripPngTrns(raw, /** @type {any} */ ({ keepTrns })).bytes;
    const bitmap = await globalThis.createImageBitmap(new Blob([/** @type {any} */ (stripped)], { type: 'image/png' }));
    try {
      const out = rt.doc.createElement('canvas');
      out.width = bitmap.width;
      out.height = bitmap.height;
      const ctx = out.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(bitmap, 0, 0);
      const fr = ctx.getImageData(0, 0, out.width, out.height);
      applyPngColorkey(fr.data, /** @type {any} */ ({ preserveAlpha: true }));
      if (!keepTrns) {
        // Native _knlGrpCreateImagePNG 0x633b8 discards tRNS; only 0xF81F stays transparent.
        applyPngColorkey(fr.data);
      } else {
        notePatchFired(policy, 'ROP1-B143', 'minigame.loadPngImage', Object.freeze({ url }));
      }
      ctx.putImageData(fr, 0, 0);
      return out;
    } finally {
      try { bitmap?.close?.(); } catch { /* expected: bitmap already closed */ }
    }
  })());
}

/** Packed/plain loader with the RGB565 magenta key (slate GBM etc). */
/**
 * @param {any} rt
 * @param {any} url
 * @returns {any}
 */
function loadKeyedImage(rt, url) {
  return loadImage(url).then((/** @type {any} */ img) => {
    try {
      const r = rasterize(img);
      const out = rt.doc.createElement('canvas');
      out.width = r.w;
      out.height = r.h;
      const ctx = out.getContext('2d');
      const fr = ctx.createImageData(r.w, r.h);
      fr.data.set(r.data);
      ctx.putImageData(fr, 0, 0);
      return out;
    } catch {
      return img; // canvas-less test doubles: keep the drawable source
    }
  });
}

/** Pack-1 packed (GBM, rgb565-indexed) loader restoring genuine 0x0000 black. */
/**
 * @param {any} rt
 * @param {any} item
 * @returns {any}
 */
function loadPackedImage(rt, item) {
  const policy = resolveViewPolicy(rt.deps);
  const restoreBlack = policy.isEnabled('ROP1-B142');
  const url = typeof item === 'string' ? item : (item?.url ?? item?.src ?? null);
  const format = typeof item === 'object' && item !== null ? item.format : null;
  if (format === 'rgb565-indexed'
    && typeof globalThis.fetch === 'function'
    && typeof globalThis.createImageBitmap === 'function') {
    const cacheKey = `packed565|${policy.mode}|${restoreBlack ? 'b142' : 'native'}|${url}`;
    return cachedImageLoad(rt.imageCache, cacheKey, () => (async () => {
      const response = await globalThis.fetch(url);
      if (!response.ok) throw new Error(`minigame view: art failed ${url}`);
      const raw = new Uint8Array(await response.arrayBuffer());
      // Approved ROP1-B142 (S20-01): the APK's GM_LoadImageResID 0x40d18 + GM_DrawImageMirrorClip565 0x467dc treat every 0x0000 palette word as transparent; the port restores genuine 0x0000 entries to opaque black while keeping the first 0xF81F key transparent.
      const restored = restoreBlack ? restorePackedOpaqueBlack(raw, { policy }) : null;
      const fixed = restored ? restored.bytes : raw;
      const bitmap = await globalThis.createImageBitmap(new Blob([/** @type {any} */ (fixed)], { type: 'image/png' }));
      try {
        const out = rt.doc.createElement('canvas');
        out.width = bitmap.width;
        out.height = bitmap.height;
        const ctx = out.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(bitmap, 0, 0);
        return out;
      } finally {
        try { bitmap?.close?.(); } catch { /* expected: bitmap already closed */ }
      }
    })());
  }
  return loadKeyedImage(rt, url);
}

/** Working RGBA for one decoded art source (Image565 words+alpha, else canvas pixels). */
/**
 * @param {any} img
 * @returns {any}
 */
function rasterDataOf(img) {
  if (img?.kind === 'rop1-image565' && img.words && img.alpha) {
    const data = new Uint8ClampedArray(img.width * img.height * 4);
    for (let i = 0; i < img.words.length; i += 1) {
      const word = img.words[i];
      const o = i * 4;
      data[o] = (word >>> 11) << 3;
      data[o + 1] = ((word >>> 5) & 0x3f) << 2;
      data[o + 2] = (word & 0x1f) << 3;
      data[o + 3] = img.alpha[i];
    }
    return { width: img.width, height: img.height, data };
  }
  const ctx = typeof img?.getContext === 'function'
    ? img.getContext('2d', { willReadFrequently: true }) : null;
  const image = ctx.getImageData(0, 0, img.width, img.height);
  return { width: img.width, height: img.height, data: image.data };
}

/** Opaque RGBA snapshots for native topmost-pixel hit tests (null when unreadable). */
/**
 * @param {any} canvases
 * @returns {any}
 */
function buildHitImages(canvases) {
  if (!Array.isArray(canvases)) return null;
  const imgs = [];
  for (let i = 0; i < canvases.length; i += 1) {
    const c = canvases[i];
    const w = c?.width ?? c?.naturalWidth ?? 0;
    const h = c?.height ?? c?.naturalHeight ?? 0;
    if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) { imgs.push(null); continue; }
    let rgba = null;
    try {
      rgba = rasterDataOf(c).data;
    } catch { /* expected: no alpha -> null entry, skipped by the hit test */ }
    if (rgba === null) { imgs.push(null); continue; }
    imgs.push({ width: w, height: h, rgba });
  }
  return imgs;
}

/** Native ID0 render context for the topmost-wall/hammer hit test. */
/**
 * @param {any} rt
 * @param {any} policy
 * @returns {any}
 */
function wallHitDrawContext(rt, policy) {
  const wall = rt.wall;
  if (!(wall && wall.art && wall.art.wallEntry && wall.art.hammerEntry && wall.visual)) return null;
  try {
    let images = wall.art._hitImages;
    if (images === undefined) {
      images = buildHitImages(wall.art.wallImgs);
      wall.art._hitImages = images;
    }
    // Approved ROP1-B392 (S13-V01): APK MiniGame_Render 0x551b8..0x55228 draws the hammer LAST; port tests its painted opaque pixel first and strikes its own painted cell (MiniGame check 0x532a4..0x5334c grid, advance 0x55230..0x5527c).
    let hammerImages = wall.art._hitHammerImages;
    if (hammerImages === undefined) {
      hammerImages = buildHitImages(wall.art.hamImgs);
      wall.art._hitHammerImages = hammerImages;
    }
    const wallImages = Array.isArray(images) ? images : null;
    const painted = wall.lastDraw;
    const hamImages = painted && Array.isArray(hammerImages) ? hammerImages : null;
    if (painted) {
      if (wallImages === null && hamImages === null) return null;
      return { drawList: painted, wallImages, hammerImages: hamImages };
    }
    if (wallImages === null) return null;
    const snap = rt.session.snapshot();
    const drawList = buildWallDrawList({
      counters: snap.counters,
      selected: snap.selected,
      visual: wall.visual,
      wallEntry: wall.art.wallEntry,
      hammerEntry: wall.art.hammerEntry,
      policy,
    });
    return { drawList, wallImages, hammerImages: null };
  } catch { return null; }
}

/** Approved ROP1-B290 (S13-01): APK MiniGame_checkTouchPoint 0x532a4..0x53350 maps Break[1] on a 60x48 grid while MiniGame_Render 0x55140..0x551a4 draws overlapping walls in ORDER_DRAW [1,0,2,3,5,4]; port strikes the topmost drawn opaque wall if any, else the grid. */
/**
 * @param {any} rt
 * @param {any} x
 * @param {any} y
 * @returns {any}
 */
function viewWallHitFromPoint(rt, x, y) {
  const policy = resolveViewPolicy(rt.deps);
  if (!policy.isEnabled('ROP1-B290') && !policy.isEnabled('ROP1-B392')) {
    return wallHitFromPoint(x, y, null, policy);
  }
  const ctx = wallHitDrawContext(rt, policy);
  if (!ctx) return wallHitFromPoint(x, y, null, policy);
  return wallHitFromPoint(x, y, {
    drawList: ctx.drawList,
    images: ctx.wallImages,
    hammerImages: ctx.hammerImages,
  }, policy);
}

/** Approved ROP1-B314 (S13-01): APK MiniGame_checkTouchPoint 0x53354..0x533e8 maps Dry[0] on a 60x48 grid while MiniGame_Render 0x553e4..0x5556c draws steam patches ascending 0..5 plus the dryer last; port strikes the topmost drawn opaque steam/dryer cell if any, else the grid. */
/**
 * @param {any} rt
 * @param {any} x
 * @param {any} y
 * @returns {any}
 */
function viewSteamHitFromPoint(rt, x, y) {
  const policy = resolveViewPolicy(rt.deps);
  const steam = rt.steam;
  if (!policy.isEnabled('ROP1-B314')) return steamHitFromPoint(x, y, null, policy);
  if (!(steam && steam.art && steam.art.steamPixels && steam.lastDraw)) {
    return steamHitFromPoint(x, y, null, policy);
  }
  try {
    return steamHitFromPoint(x, y, {
      drawList: steam.lastDraw,
      steamPixels: steam.art.steamPixels,
    }, policy);
  } catch { return steamHitFromPoint(x, y, null, policy); }
}

/**
 * @param {any} rt
 * @returns {any}
 */
function publishNativeArtFrame(rt) {
  if (rt.waitForNativeArt && rt.ctl.ready && readFrameContext(rt) && !rt.signal.aborted && !rt.ctl.destroyed) {
    rt.nativeArtPublished = true;
    // Reveal the completed canvas and controls together, after painting.
    rt.shadow.setAttribute('aria-busy', 'false');
  }
}

/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
function holdPointerId(rt, event) {
  // Approved ROP1-B326 (S24-01): forward the real finger id only while the
  // patch is enabled; native KeyReleased carries no identity, so
  // 'strict-original' normalizes every lift to id 1 and any finger ends the
  // active hold.
  const id = event?.pointerId ?? 1;
  if (id === 1) return id;
  const policy = resolveViewPolicy(rt.deps);
  if (!policy.isEnabled('ROP1-B326')) return 1;
  notePatchFired(policy, 'ROP1-B326', 'minigame.holdOwner', Object.freeze({ pointerId: id }));
  return id;
}

/**
 * @param {any} rt
 * @returns {any}
 */
function clearCellsState(rt) {
  rt.lockHold = null;
  rt.slateDrag = null;
}

// Deliberate focus transfer so keyboard works on entry even when focus
// stayed outside the panel (e.g. canvas). Only on phase build, never on
// every paint; best-effort, never breaks mount.
/**
 * @param {any} rt
 * @param {any} snap
 * @returns {any}
 */
function focusForPhase(rt, snap) {
  try {
    const active = globalThis.document?.activeElement ?? null;
    const inside = active && rt.shadow.contains
      && typeof rt.shadow.contains === 'function'
      && rt.shadow.contains(active);
    if (snap.popup !== -1) {
      if (!rt.confirmBtn.disabled && !inside && typeof rt.confirmBtn.focus === 'function') {
        rt.confirmBtn.focus({ preventScroll: true });
      }
      return;
    }
    if (rt.session.id === 0 && rt.refs?.kind === 'wall') {
      const target = rt.refs.btns[snap.selected];
      if (target && !inside && typeof target.focus === 'function') {
        target.focus({ preventScroll: true });
      }
    }
  } catch { /* expected: host focus is best-effort */ }
}

/**
 * @param {any} snap
 * @param {any} cell
 * @returns {any}
 */
function tileLegacy(snap, cell) {
  const v = snap.board?.[cell];
  if (v === undefined) return '';
  return v === 99 ? '빈칸' : String(v);
}

/**
 * @param {any} rt
 * @param {any} snap
 * @returns {any}
 */
function clearStaleLockHold(rt, snap) {
  if (rt.session.id >= 4 && rt.lockHold && (snap.popup !== -1 || snap.selectedDigit !== rt.lockHold.index)) {
    rt.lockHold = null;
  }
}

/**
 * @param {any} rt
 * @param {any} snap
 * @returns {any}
 */
function syncWallLabels(rt, snap) {
  snap.counters.forEach((/** @type {any} */ c, /** @type {any} */ i) => {
    rt.refs.btns[i].textContent = `벽 ${i + 1}: ${c}/15`;
    rt.refs.btns[i].setAttribute('aria-label', `벽 ${i + 1}: ${c}/15`);
    rt.refs.btns[i].setAttribute('aria-pressed', String(snap.selected === i));
  });
}

/**
 * @param {any} rt
 * @param {any} snap
 * @returns {any}
 */
function syncSteamLabels(rt, snap) {
  // Aria heat readout for route drivers + assistive tech (no visible
  // ms/stars leak: R03 keeps heat off-screen; attributes never render).
  snap.heat.forEach((/** @type {any} */ h, /** @type {any} */ i) => {
    const cell = rt.refs.cells[i];
    if (!cell) return;
    const ms = Math.round(h);
    try {
      cell.setAttribute('aria-valuenow', String(ms));
      cell.setAttribute('aria-valuetext', `${ms}ms${snap.stages[i] === 2 ? ' (발견)' : ''}`);
    } catch { /* expected: aria attributes are best-effort */ }
  });
}

/**
 * @param {any} rt
 * @param {any} snap
 * @returns {any}
 */
function syncPuzzleLabels(rt, snap) {
  snap.board.forEach((/** @type {any} */ v, /** @type {any} */ cell) => {
    rt.refs.tiles[cell].textContent = v === 99 ? '빈칸' : String(v);
    rt.refs.tiles[cell].disabled = v === 99;
  });
}

/**
 * @param {any} rt
 * @param {any} snap
 * @returns {any}
 */
function syncSlateLabels(rt, snap) {
  rt.compatLayerBtns.forEach((/** @type {any} */ b, /** @type {any} */ i) => {
    try { b.setAttribute('aria-pressed', String(snap.selectedLayer === i)); } catch { /* expected: aria attributes are best-effort */ }
  });
  // Position readout for route drivers (evaluate-readable; the aria
  // note never renders visibly). Only once art is proven on screen.
  if (rt.slate.loaded) {
    rt.note.textContent = snap.positions.map((/** @type {any} */ p, /** @type {any} */ i) => `L${i + 1}(${p.x},${p.y})`).join(' ');
  }
}

/**
 * @param {any} rt
 * @param {any} snap
 * @returns {any}
 */
function syncLockLabels(rt, snap) {
  snap.digits.forEach((/** @type {any} */ d, /** @type {any} */ i) => {
    rt.refs.cols[i].textContent = String(d);
  });
}

/** Per-family label mirrors + the family picture. True means ID0 returned. */
/**
 * @param {any} rt
 * @param {any} snap
 * @param {any} paintContext
 * @returns {any}
 */
function syncFamilyState(rt, snap, paintContext) {
  const kind = rt.refs.kind;
  if (kind === 'wall') {
    syncWallLabels(rt, snap);
    // Host-paused frames never paint or advance visuals; labels above
    // stay consistent without touching game or visual state.
    // ID0 owns its persistent .mg-wall stage; paintWall performs the complete
    // picture, popup and timer tail. Never continue to the shared frame repaint.
    if (rt.ctl.active) {
      paintWall(rt, snap, paintContext);
      publishNativeArtFrame(rt);
    }
    return true;
  }
  if (kind === 'steam') {
    syncSteamLabels(rt, snap);
    if (rt.ctl.active) rt.steamView.paintSteam(snap, paintContext);
  } else if (kind === 'slide') {
    syncPuzzleLabels(rt, snap);
    if (rt.ctl.active) paintPuzzle(rt, snap);
  } else if (kind === 'slate') {
    syncSlateLabels(rt, snap);
    if (rt.ctl.active) rt.slateView.paintSlate(snap);
  } else if (kind === 'lock') {
    syncLockLabels(rt, snap);
    if (rt.ctl.active) rt.lockView.paintLock(snap, paintContext);
  }
  return false;
}

/**
 * @param {any} rt
 * @param {any} snap
 * @returns {any}
 */
function paintFrameTail(rt, snap) {
  try {
    paintPopup(rt, readFrameContext(rt), snap);
  } catch { /* expected: popup paint is best-effort */ }
  let presented = false;
  try {
    presented = paintTimer(rt, readFrameContext(rt), snap) === true;
  } catch (error) {
    // Host-tail failures are semantic ownership failures, not art
    // failures. Preserve their exception instead of silently retrying
    // or disguising a completed native paint as a fallback.
    if (rt.timerPaintConsumed) throw error;
  }
  if (!presented) presentCanvas(rt, rt.frame);
  publishNativeArtFrame(rt);
}

/**
 * @param {any} rt
 * @param {any} snap
 * @param {any} paintContext
 * @returns {any}
 */
function update(rt, snap, paintContext = { advance: false }) {
  if (rt.signal.aborted || rt.ctl.destroyed || rt.nativeAckRetained) return;
  if (rt.exited && snap.result === null) return;
  rt.timerPaintConsumed = false;
  // Lock hold cleared when selection/popup/result moves on.
  clearStaleLockHold(rt, snap);
  const nextPhase = rt.session.id >= 4
    ? `${snap.popup}:${snap.selectedDigit ?? 0}`
    : `${snap.popup}`;
  if (nextPhase !== rt.phase) {
    rt.phase = nextPhase;
    build(rt, snap);
  }
  rt.text.textContent = popupLine(rt.session, resolveViewPolicy(rt.deps));
  if (!rt.refs) {
    // Popup phase with no hit layer (non-ID0 families): the picture
    // still renders beneath instructions/results (native), then the
    // popup box and timer paint on top (0x55000..0x55038).
    if (rt.ctl.active) paintFrameOnly(rt, snap, paintContext);
    return rt.timerPaintConsumed ? true : undefined;
  }
  if (syncFamilyState(rt, snap, paintContext)) return rt.timerPaintConsumed ? true : undefined;
  // ID0's family paint includes its own timer tail. A host may retire
  // this view there; never continue with the shared popup/timer repaint.
  if (rt.timerPaintConsumed || rt.signal.aborted || rt.ctl.destroyed) return true;
  if (rt.ctl.active) paintFrameTail(rt, snap);
  return rt.timerPaintConsumed ? true : undefined;
}

/** Popup-phase paint without a hit layer: family picture + popup + timer. */
/**
 * @param {any} rt
 * @param {any} snap
 * @param {any} paintContext
 * @returns {any}
 */
function paintFrameOnly(rt, snap, paintContext = { advance: false }) {
  if (rt.signal.aborted || rt.exited || rt.ctl.destroyed) return;
  const ctx = readFrameContext(rt);
  if (!ctx) return;
  try {
    if (rt.session.id === 1) rt.steamView.paintSteam(snap, paintContext);
    else if (rt.session.id === 2) paintPuzzle(rt, snap);
    else if (rt.session.id === 3) rt.slateView.paintSlate(snap);
    else if (rt.session.id >= 4) rt.lockView.paintLock(snap, paintContext);
  } catch { /* expected: family paint is best-effort */ }
  if (rt.timerPaintConsumed || rt.signal.aborted || rt.exited || rt.ctl.destroyed || !rt.ctl.active) return;
  try {
    paintPopup(rt, ctx, snap);
  } catch { /* expected: popup paint is best-effort */ }
  let presented = false;
  try {
    presented = paintTimer(rt, ctx, snap) === true;
  } catch (error) {
    if (rt.timerPaintConsumed) throw error;
  }
  if (!presented) presentCanvas(rt, rt.frame);
  publishNativeArtFrame(rt);
}

/**
 * @param {any} rt
 * @param {any} snap
 * @returns {any}
 */
function build(rt, snap) {
  // ID0 owns a persistent canvas stage: popup changes must never erase
  // the underlying picture, so it never goes through the clearing path.
  if (rt.session.id === 0) {
    buildWall(rt, snap);
    return;
  }
  rt.hit.innerHTML = '';
  rt.hit.className = 'mg-hit';
  clearCellsState(rt);
  rt.refs = null;
  if (snap.popup !== -1) {
    rt.confirmBtn.disabled = false;
    rt.exitBtn.disabled = true;
    // Entry/result focus is intentional here: land on the popup
    // confirm control once per phase build, never on every paint.
    focusForPhase(rt, snap);
    return;
  }
  rt.confirmBtn.disabled = false;
  // Native exit exists ONLY for ID3 (cancel zone/art): every other
  // family (incl. ID0) has no active cancel/return (R61: session.onExit
  // is a no-op boundary there and Escape is a no-op).
  rt.exitBtn.disabled = rt.session.id !== 3;
  if (rt.session.id === 1) rt.refs = buildSteamCells(rt);
  else if (rt.session.id === 2) rt.refs = buildPuzzleCells(rt, snap);
  else if (rt.session.id === 3) rt.refs = buildSlateCells(rt);
  else rt.refs = buildLockCells(rt, snap);
  focusForPhase(rt, snap);
}

// ---- transparent hit cells ----

/**
 * @param {any} rt
 * @returns {any}
 */
function cellNativeFlags(rt) {
  const lock = rt.ctl.nativeKeyRender && rt.session.id >= 4;
  const slate = rt.ctl.nativeKeyRender && rt.session.id === 3;
  const puzzle = rt.ctl.nativeKeyRender && rt.session.id === 2;
  const dryer = rt.ctl.nativeDryerInput;
  return { lock, slate, puzzle, dryer, point: lock || slate || puzzle || dryer };
}

// Precedence order for native point queues (first matching flag wins).
const CELL_POINT_KINDS = ['dryer', 'lock', 'slate', 'puzzle'];

/** v6 DOWN admission: a dropped DOWN is consumed without dispatch. */
/**
 * @param {any} rt
 * @param {any} spec
 * @param {any} state
 * @param {any} event
 * @returns {any}
 */
function admitCellDown(rt, spec, state, event) {
  if (!(rt.ctl.nativeDryerInput || rt.ctl.nativeKeyRender)) return true;
  const admitted = rt.ctl.notePointerDown(event?.pointerId ?? 1,
    { x: spec.x + spec.w / 2, y: spec.y + spec.h / 2, event }).admitted;
  state.lastPointerDownAdmitted = admitted;
  if (admitted) return true;
  if (typeof event.preventDefault === 'function') event.preventDefault();
  return false;
}

/**
 * @param {any} button
 * @param {any} event
 * @returns {any}
 */
function captureCellPointer(button, event) {
  try {
    if (button.setPointerCapture && event.pointerId !== undefined) {
      try { button.setPointerCapture(event.pointerId); } catch { /* expected: capture is optional */ }
    }
  } catch { /* expected: pointer capture is best-effort */ }
}

/**
 * @param {any} rt
 * @param {any} event
 * @param {any} kind
 * @returns {any}
 */
function queueCellPoint(rt, event, kind) {
  const p = rt.pointFromFrameEvent(event);
  if (!p) return;
  // Approved ROP1-B326 (S24-01): the hold belongs to this pointer (missing pointerId is 1, as in the gesture gate).
  safe(rt, () => {
    if (kind === 'dryer') rt.ctl.queueNativeDryerPoint(p, holdPointerId(rt, event));
    else if (kind === 'lock') rt.ctl.queueNativeLockPoint(p, holdPointerId(rt, event));
    else if (kind === 'slate') rt.ctl.queueNativeSlatePoint(p);
    else rt.ctl.queueNativePuzzlePoint(p);
  });
}

/**
 * @param {any} rt
 * @param {any} button
 * @param {any} spec
 * @param {any} state
 * @param {any} event
 * @returns {any}
 */
function cellPointerDown(rt, button, spec, state, event) {
  if (!isPrimaryPointerEvent(event) || !inputLive(rt)) return;
  const flags = cellNativeFlags(rt);
  // v6 DOWN admission (shared gate): a dropped DOWN (third finger,
  // or a secondary DOWN with no open gesture) is consumed without
  // dispatch; stale-gesture UPs flush inside notePointerDown.
  if (!admitCellDown(rt, spec, state, event)) return;
  if (typeof event.preventDefault === 'function') event.preventDefault();
  // onTap cells track too: their DOWN occupies a gesture slot (their UP
  // untracks at the shadow listener), so a dropped DOWN's click is dead.
  // Track-only DOWNs never arm the trailing-click guard below.
  const trackOnlyDown = spec.onTap && !(spec.onDown || spec.holdStartOnly || flags.point);
  if (!trackOnlyDown) state.lastPointerDownAt = nowClock();
  captureCellPointer(button, event);
  const nativeKind = CELL_POINT_KINDS.find((/** @type {any} */ kind) => flags[kind]);
  if (nativeKind) {
    queueCellPoint(rt, event, nativeKind);
    return;
  }
  if (spec.onDown) safe(rt, spec.onDown);
  else if (spec.holdStartOnly) safe(rt, () => spec.holdStartOnly());
}

/**
 * @param {any} rt
 * @param {any} spec
 * @param {any} state
 * @param {any} event
 * @returns {any}
 */
function cellClick(rt, spec, state, event) {
  const ctl = rt.ctl;
  if (!inputLive(rt)) return;
  const nativePointCell = ctl.nativeDryerInput || (ctl.nativeKeyRender && rt.session.id >= 2);
  // A DOWN the gate dropped owns no gesture: its trailing click is
  // consumed too (clicks without any DOWN stay live for keyboard).
  if ((ctl.nativeDryerInput || ctl.nativeKeyRender) && !state.lastPointerDownAdmitted && event.detail !== 0) {
    state.lastPointerDownAdmitted = true;
    return;
  }
  if (nativePointCell) {
    // S14-V01: in native pack-1 mode a pointer-generated click must never
    // activate a native point cell. Trailing clicks from dismissing a popup
    // or re-laying out cells under the finger are ignored; detail 0 remains
    // the independent keyboard/programmatic accessibility activation.
    if (isPack1PointerClick(rt, event)) return;
  } else if (nowClock() - state.lastPointerDownAt < 750) return;
  safe(rt, spec.onTap);
}

/**
 * @param {any} rt
 * @param {any} spec
 * @param {any} hold
 * @param {any} nativeLockCell
 * @param {any} event
 * @returns {any}
 */
function cellPointerUp(rt, spec, hold, nativeLockCell, event) {
  if (!isPrimaryPointerEvent(event)) return;
  safe(rt, () => {
    if (nativeLockCell) {
      rt.ctl.pointerUp(holdPointerId(rt, event), { event });
      return;
    }
    // The cell and shadow both observe the same bubbling event.
    // Pack1 records one OK-release timestamp even without a hold.
    if (rt.ctl.nativeDryerInput && hold?.onUp) rt.nativeDryerPointerUps.add(event);
    if (hold && hold.onUp) hold.onUp(event);
    if (spec.onUp) spec.onUp(event);
  });
}

/**
 * @param {any} rt
 * @param {any} hold
 * @param {any} nativeLockCell
 * @returns {any}
 */
function cellPointerCancel(rt, hold, nativeLockCell) {
  safe(rt, () => {
    if (nativeLockCell) {
      rt.ctl.releaseNativeLockPoint(); return;
    }
    if (hold && hold.onCancel) hold.onCancel();
  });
}

/**
 * @param {any} rt
 * @param {any} spec
 * @returns {any}
 */
function addCell(rt, spec) {
  const { x, y, w, h, label, legacyText, extraClass, onDown, onTap, onUp, hold, holdStartOnly } = spec;
  // mg-btn keeps the frozen mounted-view query hooks; mg-cell makes the
  // cell transparent and absolutely positioned over the picture.
  const b = el('button', `mg-btn mg-cell mg-legacy${extraClass ? ` ${extraClass}` : ''}`, '');
  b.type = 'button';
  b.textContent = legacyText ?? '';
  if (label && typeof b.setAttribute === 'function') {
    b.setAttribute('aria-label', label);
  }
  b.style.left = pct(x, WALL_LOGICAL_W);
  b.style.top = pct(y, WALL_LOGICAL_H);
  b.style.width = pct(w, WALL_LOGICAL_W);
  b.style.height = pct(h, WALL_LOGICAL_H);
  // Suppress the synthetic click that follows a real pointerdown so a
  // tap dispatches exactly once (fake-DOM .click() has no preceding
  // pointerdown and always runs).
  const state = { lastPointerDownAt: Number.NEGATIVE_INFINITY, lastPointerDownAdmitted: true };
  const flags = cellNativeFlags(rt);
  if (onDown || holdStartOnly || flags.point || onTap) {
    b.addEventListener('pointerdown', (/** @type {any} */ event) => cellPointerDown(rt, b, spec, state, event), { signal: rt.signal });
  }
  if (onTap) {
    b.addEventListener('click', (/** @type {any} */ event) => cellClick(rt, spec, state, event), { signal: rt.signal });
  }
  if (onUp || hold || flags.lock) {
    b.addEventListener('pointerup', (/** @type {any} */ event) => cellPointerUp(rt, spec, hold, flags.lock, event), { signal: rt.signal });
    b.addEventListener('pointercancel', () => cellPointerCancel(rt, hold, flags.lock), { signal: rt.signal });
  }
  rt.hit.append(b);
  return b;
}

// ---- ID1 steam stage ----

/**
 * @param {any} rt
 * @returns {any}
 */
function ensureSteamStage(rt) {
  if (!rt.steam) {
    const initialCount = rt.deps.initialSteamRenderCount ?? rt.deps.sharedMotCount ?? getCursorDryMotCount();
    rt.steam = { visual: createSteamVisual(initialCount), art: null, loading: false, gen: 0, lastDraw: null, holdStamp: null, pressRevision: 0 };
    loadSteamArtStage(rt);
  }
  return rt.steam;
}

/**
 * @param {any} rt
 * @returns {any}
 */
function loadSteamArtStage(rt) {
  const st = rt.steam;
  if (!st || st.art || st.loading) return;
  if (!rt.assets || typeof rt.assets.groupChildren !== 'function' || typeof rt.assets.sprite !== 'function') {
    rt.note.textContent = '원본 거울 그림이 없어 조작만 가능합니다 (호스트가 assets·sprite를 전달해야 함).';
    return;
  }
  let entries = null;
  let toolEntry = null;
  let mirrorKids = null;
  let bgKids = null;
  const steamKids = [];
  try {
    entries = [0, 1, 2, 3, 4, 5].map((/** @type {any} */ i) => rt.assets.sprite(`s/_SPR_M_1_0${i}`));
    toolEntry = rt.assets.sprite('s/_SPR_M_1_06');
    mirrorKids = rt.assets.groupChildren('i/_IMG_M_1_06');
    for (let i = 0; i <= 5; i += 1) steamKids.push(rt.assets.groupChildren(`i/_IMG_M_1_0${i}`));
    bgKids = rt.assets.groupChildren(miniBackgroundPlan(1).originRecord);
  } catch (err) {
    rt.note.textContent = `원본 거울 그림을 찾을 수 없습니다: ${(/** @type {any} */ (err)).message}`;
    return;
  }
  const pick = (/** @type {any} */ k) => k?.url ?? k?.src ?? null;
  const mirrorUrl = mirrorKids?.[STEAM_MIRROR_CHILD] ? pick(mirrorKids[STEAM_MIRROR_CHILD]) : null;
  const toolUrl = mirrorKids?.[STEAM_TOOL_CHILD] ? pick(mirrorKids[STEAM_TOOL_CHILD]) : null;
  const steamUrls = steamKids.map((/** @type {any} */ kids) => (kids || []).map(pick));
  const bgUrl = bgKids && bgKids.length > 0 ? pick(bgKids[0]) : null;
  if (!entries.every((/** @type {any} */ e) => e?.parsed) || !toolEntry?.parsed || !mirrorUrl || !toolUrl || !bgUrl
    || steamUrls.some((/** @type {any} */ u) => u.length === 0 || u.some((/** @type {any} */ x) => !x))) {
    rt.note.textContent = '원본 거울 그림 일부가 없어 조작만 가능합니다 (s/i _M_1_00..06·mt/_IMG_M_19 필요).';
    return;
  }
  st.loading = true;
  const gen = st.gen;
  rt.familyArtReady = Promise.all([
    loadPngImage(rt, mirrorUrl),
    loadPngImage(rt, toolUrl),
    Promise.all(steamUrls.map((/** @type {any} */ urls) => Promise.all(urls.map((/** @type {any} */ url) => loadPngImage(rt, url))))),
    loadPngImage(rt, bgUrl),
    rt.assets.timerStripReady,
    rt.outerArtReady,
  ]).then(([mirror, toolImg, steamImgs, bg]) => {
    if (rt.signal.aborted || rt.exited || rt.steam !== st || st.gen !== gen) return;
    steamImgs[6] = [toolImg];
    const steamPixels = steamImgs.map(/** @type {any} */ images => images.map(/** @type {any} */ img => ({ w: img.width, h: img.height,
      data: rasterDataOf(img).data })));
    st.art = { entries, toolEntry, mirror, toolImg, toolImgs: [toolImg], steamImgs, steamPixels, bg };
    st.loading = false;
    rt.note.textContent = '';
    rt.ctl.sync();
  }).catch((/** @type {any} */ err) => {
    if (rt.signal.aborted || rt.exited || rt.steam !== st || st.gen !== gen) return;
    st.loading = false;
    rt.note.textContent = `원본 거울 그림을 불러오지 못했습니다: ${(/** @type {any} */ (err)).message}`;
  });
}

/**
 * @param {any} rt
 * @returns {any}
 */
function createSteamView(rt) {
  const session = rt.session;
  const ctl = rt.ctl;
  let nativeDryerInitialPaintAck = false;
  const ensureSteam = () => ensureSteamStage(rt);
  const frameCtx = () => readFrameContext(rt);
  const paintDimmedBackground = (/** @type {any} */ ctx, /** @type {any} */ bg) => paintViewBackground(rt, ctx, bg);

  /**
   * @param {any} snap
   * @param {any} advance
   * @returns {any}
   */
  function paintSteam(snap, { advance = true } = {}) {
    const st = ensureSteam();
    // Canvas drawing stays local so the Pack1 cadence audit can extract this
    // function with its full nested behavior.
    /**
     * @param {any} drawContext
     * @param {any} state
     * @param {any} list
     * @returns {any}
     */
    function paintSteamPicture(drawContext, state, list) {
      try {
        // Mirror/steam/tool are a pure draw list: route them directly to
        // the RGB565 framebuffer when active (the planner's native-alpha
        // steam blits match paintSteamImageAlpha exactly); the dimmed
        // background painted before this call stays on the ctx.
        const fbList = planMiniSteamDrawList(list, {
          mirror: state.art.mirror,
          steamPixels: state.art.steamPixels,
          toolImgs: state.art.toolImgs,
          toolImg: state.art.toolImg,
        });
        if (paintMiniListViaFb565(rt, rt.frame, fbList)) return true;
        drawContext.drawImage(state.art.mirror, list.mirror.x, list.mirror.y);
        for (const s of list.steams) {
          if (!s.parts?.length) continue;
          const imgs = state.art.steamPixels[s.region];
          for (const part of s.parts) {
            const img = imgs[part.image];
            if (img) paintSteamImageAlpha(drawContext, img, s.x + part.x, s.y + part.y, s.alpha ?? STEAM_ALPHA[0]);
          }
        }
        // Tool: normalized-frame writeback — the draw resolves the stored
        // frame, and the advance below persists drawnFrame+1 on every 4th
        // render while held (seq1, 5 frames; 0x55540..0x5556c).
        const toolImgs = state.art.toolImgs ?? state.art.steamImgs[6] ?? (state.art.toolImg ? [state.art.toolImg] : []);
        for (const part of list.tool.parts) {
          const img = toolImgs[part.image];
          if (img) drawContext.drawImage(img, list.tool.x + part.x, list.tool.y + part.y);
        }
        return true;
      } catch {
        return false;
      }
    }

    const holdStamp = snap.holding ? `${snap.holding.index}:${snap.holding.startMs}` : null;
    if (ctl.nativeDryerInput) {
      // A pointer retarget while OK already owns the native key slot is
      // not another KeyPressed: preserve its four-Render tool phase.
      if (st.pressRevision !== ctl._nativeDryerPressRevision) {
        if (typeof setCursorDryMotCount === 'function') setCursorDryMotCount(0);
        st.visual = { ...st.visual, renderCount: 0 };
        st.pressRevision = ctl._nativeDryerPressRevision;
      }
    } else if (holdStamp !== null && holdStamp !== st.holdStamp) {
      // Original KeyPressed resets _iPlayMotCnt for each new held OK/5
      // (0x54058..0x54074), but does not reset the stored tool sprite frame.
      if (typeof setCursorDryMotCount === 'function') setCursorDryMotCount(0);
      st.visual = { ...st.visual, renderCount: 0 };
    }
    st.holdStamp = holdStamp;
    const ctx = frameCtx();
    if (!ctx) return;
    paintDimmedBackground(ctx, st.art?.bg ?? null);
    if (!st.art || typeof ctx.drawImage !== 'function') return;
    const holding = snap.holding != null;
    let drawList;
    try {
      drawList = buildSteamDrawList({
        heat: snap.heat,
        selected: snap.selected,
        holding,
        visual: st.visual,
        steamEntries: st.art.entries,
        toolEntry: st.art.toolEntry,
      });
    } catch {
      return;
    }
    const painted = paintSteamPicture(ctx, st, drawList);
    // Original cold ID1 Render writes the stage bytes even under popup0,
    // and advances the global render counter (_iPlayMotCnt @0x55540..0x55558).
    // ACK only after decoded native art actually drew, never at readiness
    // polling or a missing-art placeholder.
    if (ctl.nativeDryerInput && !nativeDryerInitialPaintAck && !advance
      && painted && snap.popup === 0) {
      session.didRender();
      nativeDryerInitialPaintAck = true;
      st.visual = steamVisualAdvanceAfterPaint(st.visual, drawList.tool.frame);
    }
    if (advance) st.visual = steamVisualAdvanceAfterPaint(st.visual, drawList.tool.frame);
    st.lastDraw = drawList;
  }

  // ---- ID2 puzzle stage ----
  return { paintSteam };
}

/**
 * @param {any} rt
 * @returns {any}
 */
function buildSteamCells(rt) {
  ensureSteamStage(rt);
  const cells = [];
  for (let i = 0; i < 6; i += 1) {
    const r = steamCellRect(i);
    cells.push(addCell(rt, {
      ...r, label: `김 ${i + 1}`, legacyText: '', extraClass: 'mg-hold',
      onDown: () => {
        try { rt.ctl.press(i); } catch { /* expected: guards/complete stop the press */ }
      },
      hold: {
        onUp: (/** @type {any} */ event) => {
          if (rt.ctl.nativeDryerInput) {
            rt.ctl.pointerUp(holdPointerId(rt, event), { event });
            return;
          }
          if (!inputLive(rt)) { try { rt.ctl.cancelPress(); } catch { /* expected: press already finishing */ } return; }
          try {
            if (rt.session.snapshot().holding !== null) {
              rt.ctl.release();
            }
          } catch { /* expected: press already finishing */ }
        },
        onCancel: () => {
          try {
            // v6 ACTION_CANCEL delivers UP(20) per tracked touch, identical
            // to a lift; legacy cancel stays silent cleanup.
            if (rt.ctl.nativeDryerInput) { rt.ctl.pointerCancel(); return; }
            if (rt.session.snapshot().holding !== null) rt.ctl.cancelPress();
          } catch { /* expected: press already finishing */ }
        },
      },
    }));
  }
  return { kind: 'steam', cells };
}

// ---- ID2 puzzle stage ----

/**
 * @param {any} rt
 * @returns {any}
 */
function ensurePuzzleArt(rt) {
  if (rt.puzzleArt || rt.puzzleLoading) return;
  if (!rt.assets || typeof rt.assets.groupChildren !== 'function') {
    rt.note.textContent = '원본 퍼즐 그림이 없어 조작만 가능합니다 (호스트가 assets를 전달해야 함).';
    return;
  }
  let kids = null;
  let bgKids = null;
  try {
    kids = rt.assets.groupChildren('i/_IMG_M_2');
    bgKids = rt.assets.groupChildren(miniBackgroundPlan(2).originRecord);
  } catch (err) {
    rt.note.textContent = `원본 퍼즐 그림을 찾을 수 없습니다: ${(/** @type {any} */ (err)).message}`;
    return;
  }
  const pick = (/** @type {any} */ k) => k?.url ?? k?.src ?? null;
  const urls = (kids || []).map(pick);
  const bgUrl = bgKids && bgKids.length > 0 ? pick(bgKids[0]) : null;
  if (urls.length !== 9 || urls.some((/** @type {any} */ u) => !u) || !bgUrl) {
    rt.note.textContent = '원본 퍼즐 그림 일부가 없어 조작만 가능합니다 (i/_IMG_M_2 x9 필요).';
    return;
  }
  rt.puzzleLoading = true;
  rt.familyArtReady = Promise.all([...urls.map((/** @type {any} */ url) => loadPngImage(rt, url)), loadPngImage(rt, bgUrl), rt.assets.timerStripReady, rt.outerArtReady]).then((/** @type {any} */ imgs) => {
    if (rt.signal.aborted || rt.exited) return;
    rt.puzzleArt = { tiles: imgs.slice(0, 9), bg: imgs[9] };
    rt.puzzleLoading = false;
    rt.note.textContent = '';
    rt.ctl.sync();
  }).catch((/** @type {any} */ err) => {
    if (rt.signal.aborted || rt.exited) return;
    rt.puzzleLoading = false;
    rt.note.textContent = `원본 퍼즐 그림을 불러오지 못했습니다: ${(/** @type {any} */ (err)).message}`;
  });
}

/**
 * @param {any} rt
 * @param {any} snap
 * @returns {any}
 */
function paintPuzzle(rt, snap) {
  ensurePuzzleArt(rt);
  const ctx = readFrameContext(rt);
  if (!ctx) return;
  paintViewBackground(rt, ctx, rt.puzzleArt?.bg ?? null);
  if (!rt.puzzleArt || typeof ctx.drawImage !== 'function') return;
  let drawList;
  try {
    drawList = buildPuzzleDrawList({ board: snap.board });
  } catch {
    return;
  }
  try {
    // Base + tiles are a pure draw list (dimmed background above stays
    // on the ctx); route directly to the IR when RGB565 is active.
    const fbList = planMiniPuzzleDrawList(drawList, rt.puzzleArt);
    if (!paintMiniListViaFb565(rt, rt.frame, fbList)) {
      ctx.drawImage(rt.puzzleArt.tiles[0], drawList.base.x, drawList.base.y);
      for (const t of drawList.tiles) {
        ctx.drawImage(rt.puzzleArt.tiles[t.child], t.x, t.y);
      }
    }
  } catch { /* expected: puzzle paint is best-effort */ }
}

/**
 * @param {any} rt
 * @param {any} snap
 * @returns {any}
 */
function buildPuzzleCells(rt, snap) {
  // Route drivers address tiles as `.mg-grid.c3 > button` in child
  // order; absolute cells ignore the grid flow, so the classes only
  // restore the legacy selector with zero visual change.
  rt.hit.className = 'mg-hit mg-grid c3';
  const tiles = [];
  for (let c = 0; c < 9; c += 1) {
    const r = puzzleCellRect(c);
    tiles.push(addCell(rt, {
      ...r, label: `블럭 ${c + 1}`, legacyText: tileLegacy(snap, c),
      onTap: () => {
        rt.session.dispatch({ type: 'move', cell: c });
        rt.ctl.sync();
      },
    }));
  }
  const confirmCell = addCell(rt, {
    ...PUZZLE_CONFIRM, label: '확인', legacyText: '',
    onTap: () => rt.ctl.confirm(),
  });
  return { kind: 'slide', tiles, confirmCell };
}

// ---- ID4/5/6 lock stage ----

/**
 * @param {any} rt
 * @returns {any}
 */
function ensureLockArt(rt) {
  if (rt.lockArt || rt.lockLoading) return;
  if (!rt.assets || typeof rt.assets.groupChildren !== 'function') {
    rt.note.textContent = '원본 자물쇠 그림이 없어 조작만 가능합니다 (호스트가 assets를 전달해야 함).';
    return;
  }
  let kids = null;
  let bgKids = null;
  try {
    kids = rt.assets.groupChildren('i/_IMG_M_4');
    bgKids = rt.assets.groupChildren(miniBackgroundPlan(rt.session.id).originRecord);
  } catch (err) {
    rt.note.textContent = `원본 자물쇠 그림을 찾을 수 없습니다: ${(/** @type {any} */ (err)).message}`;
    return;
  }
  const pick = (/** @type {any} */ k) => k?.url ?? k?.src ?? null;
  const urls = (kids || []).map(pick);
  const bgUrl = bgKids && bgKids.length > 0 ? pick(bgKids[0]) : null;
  if (urls.length !== 13 || urls.some((/** @type {any} */ u) => !u) || !bgUrl) {
    rt.note.textContent = '원본 자물쇠 그림 일부가 없어 조작만 가능합니다 (i/_IMG_M_4 x13 필요).';
    return;
  }
  rt.lockLoading = true;
  rt.familyArtReady = Promise.all([...urls.map((/** @type {any} */ url) => loadPngImage(rt, url)), loadPngImage(rt, bgUrl), rt.assets.timerStripReady, rt.outerArtReady]).then((/** @type {any} */ imgs) => {
    if (rt.signal.aborted || rt.exited) return;
    rt.lockArt = { kids: imgs.slice(0, 13), bg: imgs[13] };
    rt.lockLoading = false;
    rt.note.textContent = '';
    rt.ctl.sync();
  }).catch((/** @type {any} */ err) => {
    if (rt.signal.aborted || rt.exited) return;
    rt.lockLoading = false;
    rt.note.textContent = `원본 자물쇠 그림을 불러오지 못했습니다: ${(/** @type {any} */ (err)).message}`;
  });
}

/**
 * Arrow press: begin the hold window AND take the first step
 * immediately for legacy semantic controls (repeats continue while
 * held via paintLock). The trailing click is suppressed by the cell's
 * pointerdown guard, so a tap steps exactly once.
 */
/**
 * @param {any} rt
 * @param {any} kind
 * @param {any} index
 * @returns {any}
 */
function lockPressStep(rt, kind, index) {
  if (!inputLive(rt)) return;
  const cur = rt.session.snapshot();
  if (cur.id < 4 || cur.popup !== -1) return;
  rt.lockHold = { kind, index, startMs: rt.ctl.now(), counter: -1, repeated: false };
  rt.session.dispatch({ type: 'digit', index, dir: kind });
  rt.ctl.sync();
}

/** Single tap step (suppressed right after a real hold's repeats). */
/**
 * @param {any} rt
 * @param {any} kind
 * @param {any} index
 * @returns {any}
 */
function lockTap(rt, kind, index) {
  if (!inputLive(rt)) return;
  if (lockHoldJustRepeated(rt)) return;
  const cur = rt.session.snapshot();
  if (cur.id < 4 || cur.popup !== -1) return;
  rt.session.dispatch({ type: 'digit', index, dir: kind });
  rt.ctl.sync();
}

/**
 * @param {any} rt
 * @returns {any}
 */
function lockHoldJustRepeated(rt) {
  if (!rt.lockHoldEndedAt) return false;
  try {
    const now = typeof globalThis.performance?.now === 'function'
      ? globalThis.performance.now()
      : Date.now();
    return rt.lockHoldEndedRepeated === true && now - rt.lockHoldEndedAt < 750;
  } catch {
    return false;
  }
}

/** End a lock arrow hold (release scores nothing extra; repeats did it). */
/**
 * @param {any} rt
 * @returns {any}
 */
function lockHoldEnd(rt) {
  try {
    const now = typeof globalThis.performance?.now === 'function'
      ? globalThis.performance.now()
      : Date.now();
    rt.lockHoldEndedAt = now;
    rt.lockHoldEndedRepeated = rt.lockHold?.repeated === true;
  } catch { /* expected: timing is best-effort */ }
  rt.lockHold = null;
}

/**
 * Lock paint keeps the auditable native/non-native repeat gate; `ctl` and
 * `session` stay factory bindings so the Pack1 repeat-order control can
 * relocate the native repeat call ahead of the draw.
 */
/**
 * @param {any} rt
 * @returns {any}
 */
function createLockView(rt) {
  const ctl = rt.ctl;
  const session = rt.session;

  /**
   * @param {any} snap
   * @param {any} advance
   * @returns {any}
   */
  function paintLock(snap, { advance = false } = {}) {
    paintLockPicture(rt, snap);
    if (ctl.nativeKeyRender) {
      if (advance) ctl.repeatNativeLockAfterPaint();
      return;
    }
    // Original Render draws first (0x54e70..0x54f70), then repeats.
    // MainFrame_setTouchPointTime 0x4e198..0x4e1a8 arms the touch clock
    // for IDs 4 and 5 only. Approved ROP1-B48 (S14-08): the port also
    // arms ID6, so a held digit repeats.
    // Its signed counter starts -1, advances only after elapsed >1000ms,
    // and 99 resets to -1 before the next zero/repeat (0x54fcc..0x5580c).
    // Sync/asset/input repaints are not native owner Render callbacks.
    const policy = resolveViewPolicy(rt.deps);
    const repeatId6 = policy.isEnabled('ROP1-B48');
    const patchedWrap = policy.isEnabled('ROP1-B46');
    if (advance && rt.lockHold && snap.popup === -1
      && (snap.id !== 6 || repeatId6)
      && ctl.now() - rt.lockHold.startMs > 1000) {
      const previous = rt.lockHold.counter;
      // Approved ROP1-B46 (S14-06): the APK cycles -1..99 causing a five-render repeat gap; the port cycles 0..99 for an even four-render repeat.
      rt.lockHold.counter = previous < 99 ? previous + 1 : (patchedWrap ? 0 : -1);
      if (patchedWrap && previous === 99) {
        notePatchFired(policy, 'ROP1-B46', 'minigame.lockRepeatCounter', Object.freeze({ id: snap.id }));
      }
      if ((rt.lockHold.counter & 3) === 0) {
        if (repeatId6 && snap.id === 6 && !rt.lockHold.b48Fired) {
          rt.lockHold.b48Fired = true;
          notePatchFired(policy, 'ROP1-B48', 'minigame.lockRepeatId6', Object.freeze({ id: snap.id }));
        }
        try {
          session.dispatch({ type: 'digit', index: rt.lockHold.index, dir: rt.lockHold.kind });
          rt.lockHold.repeated = true;
        } catch { /* expected: guards/complete stop the hold */ rt.lockHold = null; }
      }
    }
  }

  return { paintLock };
}

/**
 * @param {any} rt
 * @param {any} snap
 * @returns {any}
 */
function paintLockPicture(rt, snap) {
  ensureLockArt(rt);
  const ctx = readFrameContext(rt);
  if (!ctx) return;
  paintViewBackground(rt, ctx, rt.lockArt?.bg ?? null);
  if (!rt.lockArt || typeof ctx.drawImage !== 'function') return;
  let drawList;
  try {
    drawList = buildLockDrawList({ digits: snap.digits, selectedDigit: snap.selectedDigit });
  } catch {
    return;
  }
  try {
    // Base + glyphs + indicators are a pure draw list (dimmed
    // background above stays on the ctx); route directly to the IR
    // when RGB565 is active.
    const fbList = planMiniLockDrawList(drawList, rt.lockArt);
    if (!paintMiniListViaFb565(rt, rt.frame, fbList)) {
      ctx.drawImage(rt.lockArt.kids[0], drawList.base.x, drawList.base.y);
      for (const g of drawList.glyphs) {
        ctx.drawImage(rt.lockArt.kids[g.child], g.x, g.y);
      }
      ctx.drawImage(rt.lockArt.kids[1], drawList.up.x, drawList.up.y);
      ctx.drawImage(rt.lockArt.kids[2], drawList.down.x, drawList.down.y);
    }
  } catch { /* expected: lock paint is best-effort */ }
}

/**
 * @param {any} rt
 * @param {any} snap
 * @returns {any}
 */
function buildLockCells(rt, snap) {
  const sel = snap.selectedDigit ?? 0;
  const cols = [];
  for (let i = 0; i < 3; i += 1) {
    const r = lockDigitRect(i);
    cols.push(addCell(rt, {
      ...r, label: `자릿수 ${i + 1}`, legacyText: String(snap.digits?.[i] ?? 0),
      onTap: () => {
        rt.session.dispatch({ type: 'selectDigit', index: i });
        rt.ctl.sync();
      },
    }));
  }
  // Legacy arrows start the hold window and step immediately.
  // Native lock cells queue raw coordinates until Render; the trailing
  // click is suppressed by the cell's pointerdown guard. Clicks
  // without a preceding pointerdown (keyboard, unit shims) step via
  // lockTap; the click after a real hold (repeats already fired) is
  // suppressed so release adds no extra digit.
  const arrows = lockArrowRects(sel);
  const up = addCell(rt, {
    ...arrows.up, label: `자릿수 ${sel + 1} 올리기`, legacyText: '▲',
    onDown: () => lockPressStep(rt, 'up', sel),
    onTap: () => lockTap(rt, 'up', sel),
    hold: { onUp: () => { lockHoldEnd(rt); }, onCancel: () => { rt.lockHold = null; } },
  });
  const down = addCell(rt, {
    ...arrows.down, label: `자릿수 ${sel + 1} 내리기`, legacyText: '▼',
    onDown: () => lockPressStep(rt, 'down', sel),
    onTap: () => lockTap(rt, 'down', sel),
    hold: { onUp: () => { lockHoldEnd(rt); }, onCancel: () => { rt.lockHold = null; } },
  });
  const confirmCell = addCell(rt, {
    ...LOCK_CONFIRM, label: '확인', legacyText: '',
    onTap: () => rt.ctl.confirm(),
  });
  ensureLockArt(rt);
  return { kind: 'lock', cols, up, down, confirmCell };
}

// ---- ID3 slate stage ----

/**
 * @param {any} rt
 * @returns {any}
 */
function ensureSlateArt(rt) {
  const slate = rt.slate;
  if (slate.loaded || slate.failed) return;
  if (!rt.assets || typeof rt.assets.groupChildren !== 'function') {
    slate.failed = true;
    rt.note.textContent = '원본 슬레이트 그림이 없어 좌표만 표시됩니다 (호스트가 assets를 전달해야 함).';
    return;
  }
  let children;
  try {
    children = rt.assets.groupChildren('i/_IMG_M_3');
  } catch (err) {
    slate.failed = true;
    rt.note.textContent = `원본 슬레이트 그림을 찾을 수 없습니다: ${(/** @type {any} */ (err)).message}`;
    return;
  }
  const pick = (/** @type {any} */ i) => {
    const child = children[i];
    const url = child?.url ?? child?.src ?? null;
    return url ? { url, format: child?.format ?? null } : null;
  };
  const items = [2, 3, 4, 5, 6, 7, 8, 0, 1].map(pick);
  if (items.some((/** @type {any} */ u) => !u)) {
    slate.failed = true;
    rt.note.textContent = '원본 슬레이트 그림 일부가 없어 좌표만 표시됩니다 (i/_IMG_M_3 자식 2..8·0·1 필요).';
    return;
  }
  let bgUrl = null;
  try {
    const bg = rt.assets.groupChildren(miniBackgroundPlan(3).originRecord);
    bgUrl = bg?.[0] ? (bg[0].url ?? bg[0].src ?? null) : null;
  } catch { bgUrl = null; }
  // Each piece keeps a drawable canvas AND its raster buffer: the
  // canvas paints the 240x400 frame, the buffers feed the
  // compositeSlate putImageData path (same pixels, observable pixels
  // for canvas-less hosts).
  const loadPiece = (/** @type {any} */ item) => {
    if (item.format === 'rgb565-indexed'
      && typeof globalThis.fetch === 'function'
      && typeof globalThis.createImageBitmap === 'function') {
      return loadPackedImage(rt, item).then((/** @type {any} */ out) => {
        const data = out.getContext('2d').getImageData(0, 0, out.width, out.height).data;
        return { img: out, buf: { w: out.width, h: out.height, data } };
      });
    }
    return loadImage(item.url).then((/** @type {any} */ img) => {
      const buf = rasterize(img);
      let drawable = img;
      try {
        const out = rt.doc.createElement('canvas');
        out.width = buf.w;
        out.height = buf.h;
        const c = out.getContext('2d');
        const fr = c.createImageData(buf.w, buf.h);
        fr.data.set(buf.data);
        c.putImageData(fr, 0, 0);
        drawable = out;
      } catch {
        drawable = img; // canvas-less test doubles keep the source
      }
      return { img: drawable, buf };
    });
  };
  const jobs = items.map(loadPiece);
  if (bgUrl) jobs.push(loadKeyedImage(rt, bgUrl));
  rt.familyArtReady = Promise.all([Promise.all(jobs), rt.assets.timerStripReady, rt.outerArtReady]).then(([pieces]) => {
    if (rt.signal.aborted || rt.exited) return;
    try {
      const [base, l0, f0, l1, f1, l2, f2, box0, box1] = pieces;
      const bg = pieces.length > 9 ? pieces[9] : null;
      Object.assign(slate, {
        loaded: true, failed: false, base,
        layers: [l0, l1, l2], frames: [f0, f1, f2], boxes: [box0, box1],
        bg, lastKey: '',
      });
      rt.note.textContent = '';
      rt.ctl.sync();
    } catch (err) {
      slate.failed = true;
      rt.note.textContent = `원본 슬레이트 그림 처리 실패: ${(/** @type {any} */ (err)).message}`;
    }
  }).catch((/** @type {any} */ err) => {
    if (rt.signal.aborted) return;
    slate.failed = true;
    rt.note.textContent = `원본 슬레이트 그림을 불러오지 못했습니다: ${(/** @type {any} */ (err)).message}`;
  });
}

/**
 * Slate painters keep the audit-extractable free names `slate`, `art12`,
 * `loadSlateArt`, `frameCtx` and `paintDimmedBackground`.
 */
/**
 * @param {any} rt
 * @returns {any}
 */
function createSlateView(rt) {
  const slate = rt.slate;
  const art12 = rt.art12;
  const loadSlateArt = () => ensureSlateArt(rt);
  const frameCtx = () => readFrameContext(rt);
  const paintDimmedBackground = (/** @type {any} */ ctx, /** @type {any} */ bg) => paintViewBackground(rt, ctx, bg);

  /**
   * @param {any} snap
   * @returns {any}
   */
  function paintSlate(snap) {
    loadSlateArt();
    const ctx = frameCtx();
    if (!ctx) return;
    // Dimmed origin-map background (R28) behind the slate picture.
    const slateBg = slate.bg && slate.bg.img ? slate.bg.img : (slate.bg ?? art12.bg ?? null);
    paintDimmedBackground(ctx, slateBg);
    if (!slate.loaded) return;
    // The backdrop was repainted above. Even unchanged positions must redraw
    // the picture (native MiniGame_Render redraws all slate art every frame).
    let drawList;
    try {
      drawList = buildSlateDrawList({ positions: snap.positions, selectedLayer: snap.selectedLayer });
    } catch {
      return;
    }
    // Canvas path (real frame). Deliberately NOT routed through
    // planMiniSlateDrawList: the compositeSlate putImageData pass below
    // (not modeled by the planner) overwrites this path, and its boxes
    // sit inside the composite rect, so an IR blit pass would not be
    // pixel-identical. Slate stays on the ctx/shim paint.
    if (typeof ctx.drawImage === 'function') {
      try {
        ctx.drawImage(slate.base.img, drawList.base.x, drawList.base.y);
        for (const layer of drawList.layers) {
          const piece = layer.selected ? slate.frames[layer.layer] : slate.layers[layer.layer];
          if (piece) ctx.drawImage(piece.img, layer.x, layer.y);
        }
        slate.lastPainted = true;
      } catch { slate.lastPainted = false; /* expected: paint is best-effort */ }
    }
    // Composite path (same pixels via putImageData; observable on
    // canvas-less hosts). Selected-layer frame draws over its tile.
    if (typeof ctx.putImageData === 'function' && typeof ctx.createImageData === 'function') {
      try {
        // Use the same order as the Canvas path: selected replacement LAST,
        // not its normal tile plus a highlight. Otherwise putImageData below
        // overwrites the correctly drawn Canvas picture with different layers.
        const layers = drawList.layers.map(/** @type {any} */ layer => ({
          ...(layer.selected ? slate.frames[layer.layer] : slate.layers[layer.layer]).buf,
          x: layer.x - SLATE_BASE_X,
          y: layer.y - SLATE_BASE_Y,
        }));
        const composed = compositeSlate(slate.base.buf, layers);
        const fr = ctx.createImageData(SLATE_W, SLATE_H);
        fr.data.set(composed);
        try {
          ctx.putImageData(fr, SLATE_BASE_X, SLATE_BASE_Y);
        } catch {
          ctx.putImageData(fr, 0, 0);
        }
        slate.lastPainted = true;
      } catch { /* expected: composite is best-effort */ }
    }
    paintSlateChrome(ctx, snap);
  }

  /** Selector boxes + cancel art (native 0x55660..0x55720), always on top. */
  /**
   * @param {any} ctx
   * @param {any} snap
   * @returns {any}
   */
  function paintSlateChrome(ctx, snap) {
    if (!slate.loaded || typeof ctx.drawImage !== 'function') return;
    try {
      const drawList = buildSlateDrawList({ positions: snap.positions, selectedLayer: snap.selectedLayer });
      for (const box of drawList.boxes) {
        const piece = box.child === 1 ? slate.boxes[1] : slate.boxes[0];
        if (piece) ctx.drawImage(piece.img, box.x, box.y);
      }
      const cancelImg = slate.cancel?.img ?? art12.cancel ?? null;
      if (cancelImg) ctx.drawImage(cancelImg, drawList.cancel.x, drawList.cancel.y);
    } catch { /* expected: chrome is best-effort */ }
  }

  return { paintSlate, loadSlateArt };
}

/**
 * @param {any} rt
 * @returns {any}
 */
function buildSlateCells(rt) {
  for (let i = 0; i < 3; i += 1) {
    const r = slateBoxRect(i);
    addCell(rt, {
      ...r, label: `네모 ${i + 1}`, legacyText: '',
      onTap: () => {
        rt.session.dispatch({ type: 'selectLayer', layer: i });
        rt.ctl.sync();
      },
    });
  }
  // The picture itself positions the selected layer absolutely
  // (native pointerdown, legacy pointerdown/move); cancel exits.
  addCell(rt, {
    ...SLATE_CANCEL_ZONE, label: '취소', legacyText: '',
    onTap: () => rt.ctl.nativeKeyRender
      ? rt.ctl.routeKeyEvent({ key: 'Escape', code: 'Escape' }) : rt.ctl.exit(),
  });
  rt.slateView.loadSlateArt();
  return { kind: 'slate' };
}

// Slate point actions: boxes select, cancel exits, picture
// touches position the selected layer's center at the finger clamped
// to [0,limit] (0x5364c..0x53758). Presses outside native hit zones
// are ignored. Native ID3 invokes these actions from its scheduled
// Render; that controller owns the following paint/effect/exit steps.
/**
 * @param {any} rt
 * @param {any} p
 * @param {any} deferred
 * @returns {any}
 */
function slatePointAction(rt, p, { deferred = false } = {}) {
  if (!p) return;
  const hitKind = slateHitFromPoint(p.x, p.y);
  const snap = rt.session.snapshot();
  if (snap.id !== 3 || snap.popup !== -1) return;
  if (!hitKind) {
    return;
  }
  if (hitKind.kind === 'select') {
    rt.session.dispatch({ type: 'selectLayer', layer: hitKind.layer });
    if (!deferred) rt.ctl.sync();
  } else if (hitKind.kind === 'cancel') {
    // MainFrame_checkPointCancel -> nBASE_KeyPressed(-16) at
    // 0x533f0..0x534f8: the active Slate cancel is a pointer-owned key, so
    // it replaces a released latch but never joins the physical B45/B130
    // queue (KeyPressed 0x54010..0x54018 drops it while _iKeyCode is held).
    if (deferred && rt.ctl.nativeKeyRender) rt.ctl.routeKeyEvent({ key: 'Escape', code: 'Escape', pointer: true });
    else if (deferred) rt.session.dispatch({ type: 'exit' });
    else rt.ctl.exit();
  } else {
    slateMoveToFinger(rt, p, snap, { deferred });
  }
}

/**
 * @param {any} snap
 * @param {any} layer
 * @returns {any}
 */
function slateLimitFor(snap, layer) {
  return snap.limits?.[layer] ?? { x: 77, y: 122 };
}

/**
 * @param {any} piece
 * @param {any} limit
 * @returns {any}
 */
function slateLayerSize(piece, limit) {
  // Layer size: loaded art when present, else the size implied by the
  // corrected limits (x = baseW - pieceW, y = baseH - pieceH).
  const pw = piece?.buf?.w ?? piece?.img?.width ?? piece?.width ?? 0;
  const ph = piece?.buf?.h ?? piece?.img?.height ?? piece?.height ?? 0;
  if (Number.isFinite(pw) && Number.isFinite(ph) && pw > 0 && ph > 0) return { w: pw, h: ph };
  return { w: SLATE_W - limit.x, h: SLATE_H - limit.y };
}

/**
 * @param {any} rt
 * @param {any} p
 * @param {any} snap
 * @param {any} deferred
 * @returns {any}
 */
function slateMoveToFinger(rt, p, snap, { deferred = false } = {}) {
  const layer = snap.selectedLayer ?? 0;
  const limit = slateLimitFor(snap, layer);
  const piece = rt.slate.layers?.[layer];
  const { w, h } = slateLayerSize(piece, limit);
  let pos;
  try {
    pos = slateAbsolutePos({ touchX: p.x, touchY: p.y, layerW: w, layerH: h, limit });
  } catch {
    return;
  }
  const cur = snap.positions?.[layer];
  if (cur && cur.x === pos.x && cur.y === pos.y) return;
  rt.session.dispatch({ type: 'slateMove', layer, dx: pos.x - (cur?.x ?? 0), dy: pos.y - (cur?.y ?? 0) });
  if (!deferred) rt.ctl.sync();
}

// ---- ID0 original wall/hammer stage (native render contract) ----
//
// A stable 240x400 canvas persists across instruction/interaction/result
// phases (popup changes never erase the underlying picture). Six
// transparent overlay cells over the 120x146 picture keep the exact
// `#panel-minigame .mg-grid.c2 > button` selector plus readable
// `벽 N: c/15` names for existing UI tests; only the active phase mounts
// the grid. Visual frames (hammer/debris/shake) advance ONLY inside
// paintWall after an actual canvas paint, owned by the single controller
// loop — never by asset promises, polling, or stale/destroyed paints.

/**
 * @param {any} rt
 * @param {any} button
 * @param {any} index
 * @param {any} event
 * @returns {any}
 */
function wallCellClick(rt, button, index, event) {
  safe(rt, () => {
    if (!inputLive(rt)) return;
    if (rt.ctl.nativeKeyRender) {
      if (consumeNativeWallClick(rt, button, event)) return;
      const [x, y] = WALL_TOUCH_CENTERS[index];
      rt.ctl.queueNativeWallPoint({ x, y });
    } else wallHit(rt, index);
  });
}

/**
 * @param {any} rt
 * @param {any} st
 * @param {any} event
 * @returns {any}
 */
function wallStageDown(rt, st, event) {
  if (!isPrimaryPointerEvent(event)) return;
  if (rt.ctl.nativeKeyRender) return; // native ID0 raw slot is owned by the root
  const target = event?.target ?? null;
  if (target && (target.tagName === 'BUTTON'
    || (typeof target.closest === 'function' && target.closest('button')))) {
    return;
  }
  safe(rt, () => {
    const cur = rt.session.snapshot();
    if (cur.id !== 0 || cur.popup !== -1 || rt.signal.aborted || rt.exited) return;
    const p = wallPointFromEvent(rt, st.canvas, event);
    if (!p) return;
    const index = viewWallHitFromPoint(rt, p.x, p.y);
    if (index === null) return;
    if (typeof event.preventDefault === 'function') event.preventDefault();
    wallHit(rt, index);
  });
}

/**
 * @param {any} rt
 * @returns {any}
 */
function createWallStage(rt) {
  const st = {
    visual: createWallVisual(),
    pending: [],
    art: null,
    loading: false,
    attached: false,
    lastDraw: null,
    gen: 0,
    wrap: null,
    canvas: null,
    hitWrap: null,
    grid: null,
    btns: /** @type {any} */ (null),
  };
  const wrap = el('div', 'mg-wall-stage');
  const canvas = rt.doc.createElement('canvas');
  canvas.className = 'mg-wall';
  canvas.width = WALL_LOGICAL_W;
  canvas.height = WALL_LOGICAL_H;
  attachRop1Display(canvas);
  if (typeof canvas.setAttribute === 'function') {
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', '망치로 부수는 벽');
  }
  wrap.append(canvas);
  const hitWrap = el('div', 'mg-wall-hit');
  wrap.append(hitWrap);
  // Transparent cells exactly over the native 2x3 hit area (left 25%,
  // top 127/400, 60px cols, 48px rows). Text stays readable for tests
  // and screen readers without covering the recovered art.
  const grid = el('div', 'mg-grid c2 mg-wall-grid');
  const btns = [0, 1, 2, 3, 4, 5].map((/** @type {any} */ i) => {
    const b = el('button', 'mg-btn', '');
    b.type = 'button';
    b.setAttribute('data-region', String(i));
    b.addEventListener('click', (/** @type {any} */ event) => wallCellClick(rt, b, i, event), { signal: rt.signal });
    grid.append(b);
    return b;
  });
  rt.body.append(wrap);
  st.wrap = wrap;
  st.canvas = canvas;
  st.hitWrap = hitWrap;
  st.grid = grid;
  st.btns = btns;
  // Direct canvas taps at native centers: buttons cover the picture in
  // practice; this is the fallback for taps that reach the stage itself.
  // Button-originated pointerdowns are ignored here (the button click
  // already selects+hits exactly once).
  wrap.addEventListener('pointerdown', (/** @type {any} */ event) => wallStageDown(rt, st, event), { signal: rt.signal });
  return st;
}

/**
 * @param {any} rt
 * @param {any} snap
 * @returns {any}
 */
function buildWall(rt, snap) {
  if (!rt.wall) {
    rt.wall = createWallStage(rt);
    loadWallArt(rt);
  }
  rt.confirmBtn.disabled = false;
  // Native ID0 has no active cancel/return: 나가기 stays disabled in
  // every ID0 phase (session.onExit is also a no-op boundary).
  rt.exitBtn.disabled = true;
  const active = snap.popup === -1;
  if (active && !rt.wall.attached) {
    rt.wall.hitWrap.append(rt.wall.grid);
    rt.wall.attached = true;
  } else if (!active && rt.wall.attached) {
    rt.wall.hitWrap.innerHTML = '';
    rt.wall.attached = false;
  }
  rt.refs = { kind: 'wall', btns: rt.wall.btns };
  focusForPhase(rt, snap);
}

/** One actual ID0 hit from any view path (button, canvas tap, confirm). */
/**
 * @param {any} rt
 * @param {any} index
 * @returns {any}
 */
function wallHit(rt, index) {
  const st = rt.wall;
  if (!inputLive(rt)) return; // host-paused: silent no-op, never a hit
  const cur = rt.session.snapshot();
  if (cur.id !== 0 || cur.popup !== -1 || rt.signal.aborted || rt.exited) return;
  const before = cur.counters[index];
  rt.session.dispatch({ type: 'select', index });
  rt.session.dispatch({ type: 'hit', index });
  const after = rt.session.snapshot();
  if (st) {
    st.pending.push({ index, before, after: after.counters[index] });
  }
  rt.ctl.sync();
}

/**
 * Active-ID0 confirm (OK/5 aliases): instruction/result confirms consume
 * first (no hit, no visual push); interaction confirm hits selected once
 * exactly like the native key table, with the visual push ordered BEFORE
 * the controller paint inside sync().
 */
/**
 * @param {any} rt
 * @param {any} index
 * @returns {any}
 */
function queueNativeWallHit(rt, { index, before, after }) {
  // One native KeyProc hit owns one visual receipt, even capped15->15.
  // Queue only: Process and the scheduled draw own shake/animation.
  // Calling sync/paint here would add a non-native extra render.
  const st = rt.wall;
  if (!st || !inputLive(rt) || before?.id !== 0 || after?.id !== 0
    || before.popup !== -1 || !Number.isInteger(index) || index < 0 || index > 5
    || !Number.isInteger(before.counters?.[index])
    || !Number.isInteger(after.counters?.[index])) return;
  st.pending.push({ index, before: before.counters[index], after: after.counters[index] });
}

/**
 * @param {any} rt
 * @returns {any}
 */
function wallConfirm(rt) {
  const st = rt.wall;
  if (!inputLive(rt)) return; // host-paused: silent no-op, never a hit
  if (rt.ctl.nativeKeyRender) {
    rt.ctl.routeKeyEvent({ key: 'Enter', code: 'Enter' });
    return;
  }
  const before = rt.session.snapshot();
  rt.session.dispatch({ type: 'confirm' });
  if (st && before.id === 0 && before.popup === -1 && Number.isInteger(before.counters[before.selected])) {
    const after = rt.session.snapshot();
    st.pending.push({
      index: after.selected,
      before: before.counters[before.selected],
      after: after.counters[after.selected],
    });
  }
  rt.ctl.sync();
}

/**
 * @param {any} rt
 * @param {any} canvas
 * @param {any} event
 * @returns {any}
 */
function wallPointFromEvent(rt, canvas, event) {
  // DEX onTouchEvent 0x3c992..0x3c9d0 projects before queued GL delivery.
  if (rt.pack1NativeTouchCoordinates && event?.rop1GuestPoint) return event.rop1GuestPoint;
  const rect = canvas && typeof canvas.getBoundingClientRect === 'function'
    ? canvas.getBoundingClientRect()
    : null;
  if (!rect || !(rect.width > 0) || !(rect.height > 0)) return null;
  if (typeof event?.clientX !== 'number' || typeof event?.clientY !== 'number') return null;
  const adapter = rt.pack1NativeTouchCoordinates
    ? (canvas.rop1DisplayPoint ?? canvas.ownerDocument?.querySelector?.('#game')?.rop1DisplayPoint)
    : null;
  if (adapter) return adapter(event);
  const x = ((event.clientX - rect.left) * WALL_LOGICAL_W) / rect.width;
  const y = ((event.clientY - rect.top) * WALL_LOGICAL_H) / rect.height;
  return {
    x: rt.nativeLogicalCoordinate(x, WALL_LOGICAL_W),
    y: rt.nativeLogicalCoordinate(y, WALL_LOGICAL_H),
  };
}

/**
 * @param {any} rt
 * @returns {any}
 */
function loadWallArt(rt) {
  const st = rt.wall;
  if (!st || st.art || st.loading) return;
  // Standalone input fixture without assets keeps the functional button
  // fallback: explicit test/no-asset limit, never a fake visual success.
  if (!rt.assets || typeof rt.assets.groupChildren !== 'function' || typeof rt.assets.sprite !== 'function') {
    rt.note.textContent = '원본 벽 그림이 없어 버튼으로만 조작됩니다 (호스트가 assets·sprite를 전달해야 함).';
    return;
  }
  let wallEntry = null;
  let hammerEntry = null;
  let wallKids = null;
  let hamKids = null;
  let bgKids = null;
  try {
    wallEntry = rt.assets.sprite('s/_SPR_M_0_00');
    hammerEntry = rt.assets.sprite('s/_SPR_M_0_01');
    wallKids = rt.assets.groupChildren('i/_IMG_M_0_00');
    hamKids = rt.assets.groupChildren('i/_IMG_M_0_01');
    bgKids = rt.assets.groupChildren('mt/_IMG_M_19');
  } catch (err) {
    rt.note.textContent = `원본 벽 그림을 찾을 수 없습니다: ${(/** @type {any} */ (err)).message}`;
    return;
  }
  const pick = (/** @type {any} */ k) => k?.url ?? k?.src ?? null;
  const wallItems = (wallKids || []).map((/** @type {any} */ k) => ({ url: pick(k), format: k?.format ?? null }));
  const hamUrls = (hamKids || []).map(pick);
  const bgUrl = bgKids && bgKids.length > 0 ? pick(bgKids[0]) : null;
  if (!wallEntry?.parsed || !hammerEntry?.parsed
    || wallItems.length !== 20 || hamUrls.length !== 3 || !bgUrl
    || wallItems.some((/** @type {any} */ u) => !u.url) || hamUrls.some((/** @type {any} */ u) => !u)) {
    rt.note.textContent = '원본 벽 그림 일부가 없어 버튼으로만 조작됩니다 (i/_IMG_M_0_00 x20·_01 x3·mt/_IMG_M_19 필요).';
    return;
  }
  st.loading = true;
  const gen = st.gen;
  rt.familyArtReady = Promise.all([
    Promise.all(wallItems.map((/** @type {any} */ item) => (item.format === 'rgb565-indexed' ? loadPackedImage(rt, item) : loadImage(item.url)))),
    Promise.all(hamUrls.map((/** @type {any} */ url) => loadPngImage(rt, url))),
    loadPngImage(rt, bgUrl),
    rt.assets.timerStripReady,
    rt.outerArtReady,
  ]).then(([wallImgs, hamImgs, bg]) => {
    // Stale async art must produce ZERO writes (destroy/exit/remount).
    if (rt.signal.aborted || rt.exited || rt.wall !== st || st.gen !== gen) return;
    if (bg.width !== 206 || bg.height !== 206) {
      st.loading = false;
      rt.note.textContent = `원본 배경 크기가 다릅니다 (mt/_IMG_M_19 ${bg.width}x${bg.height}, 206x206 필요).`;
      return;
    }
    if (hamImgs[2].width !== WALL_BASE_W || hamImgs[2].height !== WALL_BASE_H) {
      st.loading = false;
      rt.note.textContent = '원본 벽 바탕 크기가 다릅니다 (120x146 필요).';
      return;
    }
    st.art = {
      wallEntry,
      hammerEntry,
      wallImgs,
      hamImgs,
      cache: buildWallCache(rt, bg),
    };
    st.loading = false;
    // Original art is on screen: hit cells go visually transparent
    // (textContent/accessible names/selector/index untouched; keyboard
    // focus still rings and reveals its label). The no-asset fallback
    // keeps its clearly labeled controls.
    if (st.grid && !(st.grid.className || '').split(' ').includes('mg-wall-art')) {
      st.grid.className = `${st.grid.className} mg-wall-art`;
    }
    rt.note.textContent = '';
    // The promise only stores art; the actual paint (and any visual
    // advance) happens inside the controller-owned sync below.
    rt.ctl.sync();
  }).catch((/** @type {any} */ err) => {
    if (rt.signal.aborted || rt.exited || rt.wall !== st || st.gen !== gen) return;
    st.loading = false;
    rt.note.textContent = `원본 벽 그림을 불러오지 못했습니다: ${(/** @type {any} */ (err)).message}`;
  });
}

/** Cached full-screen background: 12 bands + dimmed crop + outer + border.
 * Outer GameFrame bands/lines/deco/rules bake in here (native 0x55bf8). */
/**
 * @param {any} rt
 * @param {any} bg
 * @returns {any}
 */
function buildWallCache(rt, bg) {
  let cache;
  let ctx;
  if (rt.deps.nativeRgb565Presentation === true) {
    const fb = new Rop1Fb565(WALL_LOGICAL_W, WALL_LOGICAL_H);
    ctx = createFb565ContextShim(fb);
    cache = ctx.canvas;
  } else {
    cache = rt.doc.createElement('canvas');
    cache.width = WALL_LOGICAL_W;
    cache.height = WALL_LOGICAL_H;
    ctx = cache.getContext('2d');
  }
  for (let i = 0; i < 12; i += 1) {
    ctx.fillStyle = `rgb(${WALL_BAND_R[i]},${WALL_BAND_G[i]},${WALL_BAND_B[i]})`;
    ctx.fillRect(0, i * 33, WALL_LOGICAL_W, i < 11 ? 33 : 37);
  }
  ctx.drawImage(bg,
    WALL_CROP.sx, WALL_CROP.sy, WALL_CROP.w, WALL_CROP.h,
    WALL_BASE_X, WALL_BASE_Y, WALL_BASE_W, WALL_BASE_H);
  // MiniGame_Initialize 0x55bcc calls DM_FillRectAlphaRGB 0x32b0c with
  // alpha 150 and black. The RGB565 loop 0x32d00..0x32d50 weights the
  // unpacked channels by 105/256; Canvas source-over is a different blend.
  paintNativeAlphaRect(ctx, {
    x: WALL_BASE_X, y: WALL_BASE_Y, w: WALL_BASE_W, h: WALL_BASE_H,
  }, 150);
  paintOuterBands(ctx, rt.hudUi);
  ctx.fillStyle = `rgb(${WALL_BORDER_RGB[0]},${WALL_BORDER_RGB[1]},${WALL_BORDER_RGB[2]})`;
  for (const r of WALL_BORDER_RECTS) ctx.fillRect(r.x, r.y, r.w, r.h);
  return cache;
}

/** Original process stream shared with the room camera; x then y. */
/**
 * @param {any} rt
 * @returns {any}
 */
function wallRandomSample(rt) {
  const random = rt.deps.nativeRandom ?? pack1NativeRandom;
  return { x: random.range(-5, 5), y: random.range(-5, 5) };
}

/**
 * Paint one ID0 frame and advance visuals exactly once. Consumes the
 * queued actual hits (hammer restart + conditional debris start, with
 * the threshold break from the at-hit counters), runs the shake process
 * step before the draw, paints cache/base/walls/debris/hammer in native
 * order, then stores the post-paint advance for the next scheduled frame.
 * Input/asset redraws can preview a hit but never consume its animation
 * frame or a shake sample. Skips
 * (advancing nothing) while art is missing, after destroy/exit, or for
 * non-ID0 snapshots. The native popup + timer paint on top (R27/R08).
 */
/**
 * @param {any} rt
 * @param {any} snap
 * @param {any} advance
 * @returns {any}
 */
function paintWall(rt, snap, { advance = true } = {}) {
  const st = rt.wall;
  if (!st || rt.signal.aborted || rt.exited) return;
  if (!snap || snap.id !== 0 || !Array.isArray(snap.counters)) return;
  // Canvas-less hosts (input fixtures): advance nothing, paint nothing.
  if (!st.canvas || typeof st.canvas.getContext !== 'function') return;
  const ctx = drawingContext(rt, st.canvas);
  if (!ctx) return;
  if (!st.art) {
    // Art pending: keep the ID0 bands visible instead of a blank frame.
    try {
      if (typeof ctx.fillRect === 'function') {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, WALL_LOGICAL_W, WALL_LOGICAL_H);
      }
    } catch { /* expected: blank frame fill is best-effort */ }
    paintOuterBands(ctx, rt.hudUi);
    paintBorder(ctx);
    paintPopup(rt, ctx, snap);
    if (paintTimer(rt, ctx, snap) !== true) presentCanvas(rt, st.canvas);
    return;
  }
  let visual = st.visual;
  const policy = resolveViewPolicy(rt.deps);
  const pend = st.pending.splice(0);
  for (const hitItem of pend) {
    if (!Number.isInteger(hitItem.after)) continue;
    visual = wallVisualOnHit(visual, {
      newMotion: breakMotion(Math.min(15, Math.max(0, hitItem.after))),
      thresholdBreak: hitItem.before === 14 && hitItem.after === 15,
      // Approved ROP1-B257 (S13-Y02): the burst belongs to the struck cell
      // (native renders it at Break[1], the cursor read at draw time).
      cell: hitItem.index,
      policy,
    });
  }
  if (advance && visual.shakeRemaining > 0) {
    visual = wallVisualProcessShake(visual, () => wallRandomSample(rt));
  }
  const drawList = buildWallDrawList({
    counters: snap.counters,
    selected: snap.selected,
    visual,
    wallEntry: st.art.wallEntry,
    hammerEntry: st.art.hammerEntry,
    policy,
  });
  paintWallCanvas(rt, st, drawList);
  st.visual = advance ? wallVisualAdvanceAfterPaint(visual) : visual;
  st.lastDraw = drawList;
  paintPopup(rt, ctx, snap);
  if (paintTimer(rt, ctx, snap) !== true) presentCanvas(rt, st.canvas);
}

/** Pure wall layers (base/walls/debris/hammer): IR route when RGB565 is
 * active, otherwise the legacy ctx blits in the same order. */
/**
 * @param {any} rt
 * @param {any} ctx
 * @param {any} st
 * @param {any} drawList
 * @returns {any}
 */
function paintWallLayers(rt, ctx, st, drawList) {
  const wallList = planMiniWallDrawList(drawList, {
    wallImgs: st.art.wallImgs, hammerImgs: st.art.hamImgs,
  });
  if (paintMiniListViaFb565(rt, st.canvas, wallList)) return;
  const put = (/** @type {any} */ img, /** @type {any} */ x, /** @type {any} */ y) => {
    ctx.drawImage(img, Math.round(x), Math.round(y));
  };
  put(st.art.hamImgs[2], drawList.base.x, drawList.base.y);
  for (const seg of drawList.walls) {
    for (const part of seg.parts) {
      put(st.art.wallImgs[part.image], seg.x + part.x, seg.y + part.y);
    }
  }
  if (drawList.debris) {
    for (const part of drawList.debris.parts) {
      put(st.art.wallImgs[part.image], drawList.debris.x + part.x, drawList.debris.y + part.y);
    }
  }
  for (const part of drawList.hammer.parts) {
    put(st.art.hamImgs[part.image], drawList.hammer.x + part.x, drawList.hammer.y + part.y);
  }
}

/**
 * @param {any} rt
 * @param {any} st
 * @param {any} drawList
 * @returns {any}
 */
function paintWallCanvas(rt, st, drawList) {
  if (!st.canvas || typeof st.canvas.getContext !== 'function') return;
  const ctx = drawingContext(rt, st.canvas);
  if (!ctx || typeof ctx.drawImage !== 'function') return;
  try {
    ctx.imageSmoothingEnabled = false;
    const shakeX = Math.round(drawList.shake.x);
    const shakeY = Math.round(drawList.shake.y);
    // Approved ROP1-B258 (S13-Y03): MiniGame_Render 0x54e00 copies the
    // 240x400 cache at (Break[9],Break[10]) through MC_grpCopyFrameBuffer
    // 0x5f49c without clearing, so the APK leaves the uncovered edge strip
    // holding the previous frame. Pack 1 clears that strip to native black
    // (0x000000) before the shaken copy; the copy and every offset stay.
    const policy = resolveViewPolicy(rt.deps);
    if (policy.isEnabled('ROP1-B258')
      && (shakeX !== 0 || shakeY !== 0) && typeof ctx.fillRect === 'function') {
      ctx.fillStyle = '#000';
      if (shakeX > 0) ctx.fillRect(0, 0, shakeX, WALL_LOGICAL_H);
      else if (shakeX < 0) ctx.fillRect(WALL_LOGICAL_W + shakeX, 0, -shakeX, WALL_LOGICAL_H);
      if (shakeY > 0) ctx.fillRect(0, 0, WALL_LOGICAL_W, shakeY);
      else if (shakeY < 0) ctx.fillRect(0, WALL_LOGICAL_H + shakeY, WALL_LOGICAL_W, -shakeY);
      notePatchFired(policy, 'ROP1-B258', 'minigame.wallShakeEdge', Object.freeze({ shakeX, shakeY }));
    }
    // Full-frame cache copy with the shake offset (native source (0,0)).
    // The B258 edge clear above and this cached-background copy stay on
    // the ctx (shim in RGB565 mode): the planner models only the pure
    // base/walls/debris/hammer blits, which route directly to the IR.
    ctx.drawImage(st.art.cache, shakeX, shakeY);
    paintWallLayers(rt, ctx, st, drawList);
  } catch { /* expected: paint is best-effort; visuals advance only after real paints */ }
}

// ---- popup paint (R27) ----

/**
 * @param {any} rt
 * @param {any} ctx
 * @param {any} snap
 * @returns {any}
 */
function paintPopup(rt, ctx, snap) {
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
function reportPopupFailure(rt, message) {
  if (rt.signal.aborted || rt.exited || rt.note.textContent.includes(message)) return;
  rt.note.textContent = [rt.note.textContent, message].filter(Boolean).join(' ');
}

// ---- timer readout (R08) ----

/** Loaded family art for the current session (slate reports strip-ready flag only). */
/**
 * @param {any} rt
 * @returns {any}
 */
function readFamilyArt(rt) {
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
function timerFamilyArtReady(rt) {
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
function readTimerRemaining(rt) {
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
function readTimerStrip(rt, ctx, remaining) {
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
function publishTimerPaint(rt, snap, { remaining, expiryRemaining, strip, canvas }) {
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
function paintTimerFallbackFb(rt, ctx, str) {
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
function paintTimerFallback(rt, ctx, remaining) {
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
function paintTimer(rt, ctx, snap) {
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

// ---- stable root-level pointer + global wiring ----

/**
 * @param {any} rt
 * @param {any} button
 * @param {any} event
 * @returns {any}
 */
function consumeNativeWallClick(rt, button, event) {
  if (!(event?.detail > 0) || !rt.nativeWallPointerClicks.has(button)) return false;
  rt.nativeWallPointerClicks.delete(button);
  return true;
}

// Shared DOWN admission: validated frame points note (and flush stale
// gestures inside the controller); a null point is untrackable.
/**
 * @param {any} rt
 * @param {any} event
 * @param {any} p
 * @returns {any}
 */
function noteFrameDown(rt, event, p) {
  if (!p) return false;
  try {
    return rt.ctl.notePointerDown(event?.pointerId,
      { x: p.x, y: p.y, event }).admitted;
  } catch { return false; }
}

// S14-01: find the button ancestor that owns a pointer target.
/**
 * @param {any} target
 * @returns {any}
 */
function buttonAncestorOf(target) {
  let node = target ?? null;
  for (let depth = 0; node && depth < 8; depth += 1) {
    if (node.tagName === 'BUTTON') return node;
    node = node.parentNode ?? null;
  }
  return null;
}

// S14-01/S13-V01: true only for the top-band .mg-ghost buttons of native ID2..6 (S13-V01 adds ID1 Dry).
/**
 * @param {any} target
 * @returns {any}
 */
function isGhostButtonTarget(target) {
  const button = buttonAncestorOf(target);
  if (!button) return false;
  return String(button.className ?? '').split(/\s+/).includes('mg-ghost');
}

// S14-01: pack-1 ghost-strip buttons are frame points, not native cells.
// Pack1 native puzzle/slate/lock: the top-band .mg-ghost strips are
// port-only a11y/route controls with no APK counterpart. The original
// delivers their touches like any other frame point:
// MainFrame_setTouchPointTime 0x4e158..0x4e164 stores the first DOWN of a
// frame (the rest are dropped while _tPointX > 0) and
// MiniGame_checkTouchPoint 0x53040 consumes it at Render, clearing the
// ID4..6 direction byte lock[6] on a point outside the picture
// (0x53424..0x53448). A press on the strip must therefore queue a raw
// point instead of being swallowed by the button.
/**
 * @param {any} rt
 * @param {any} snap
 * @param {any} target
 * @returns {any}
 */
function isGhostStripTouch(rt, snap, target) {
  const active = (rt.ctl.nativeKeyRender && snap.id >= 2) || (rt.ctl.nativeDryerInput && snap.id === 1);
  return active && isGhostButtonTarget(target);
}

/**
 * @param {any} target
 * @param {any} frame
 * @returns {any}
 */
function isCellOwnedTarget(target, frame) {
  return Boolean(target && target !== frame
    && (target.tagName === 'BUTTON'
      || (typeof target.closest === 'function' && target.closest('button'))));
}

/**
 * @param {any} rt
 * @param {any} event
 * @param {any} p
 * @returns {any}
 */
function queueNativePuzzleDown(rt, event, p) {
  if (typeof event.preventDefault === 'function') event.preventDefault();
  if (!noteFrameDown(rt, event, p)) return;
  safe(rt, () => rt.ctl.queueNativePuzzlePoint(p));
}

/**
 * @param {any} rt
 * @param {any} event
 * @param {any} p
 * @returns {any}
 */
function queueNativeLockDown(rt, event, p) {
  if (typeof event.preventDefault === 'function') event.preventDefault();
  if (!noteFrameDown(rt, event, p)) return;
  // Approved ROP1-B326 (S24-01): the hold belongs to this pointer (missing pointerId is 1).
  safe(rt, () => rt.ctl.queueNativeLockPoint(p, holdPointerId(rt, event)));
}

/**
 * @param {any} rt
 * @param {any} event
 * @param {any} p
 * @returns {any}
 */
function steamDown(rt, event, p) {
  // Host tracking precedes the guest XY gate: every admitted DOWN
  // reaches it, including points outside the picture.
  if (rt.ctl.nativeDryerInput) {
    if (typeof event.preventDefault === 'function') event.preventDefault();
    // Approved ROP1-B326 (S24-01): the hold belongs to this pointer (missing pointerId is 1).
    if (noteFrameDown(rt, event, p)) safe(rt, () => rt.ctl.queueNativeDryerPoint(p, holdPointerId(rt, event)));
    return;
  }
  const index = viewSteamHitFromPoint(rt, p.x, p.y);
  if (index === null) return;
  if (typeof event.preventDefault === 'function') event.preventDefault();
  safe(rt, () => { try { rt.ctl.press(index); } catch { /* expected: guards stop the press */ } });
}

/**
 * @param {any} rt
 * @param {any} event
 * @param {any} p
 * @returns {any}
 */
function puzzleDown(rt, event, p) {
  const hitRes = puzzleHitFromPoint(p.x, p.y);
  if (!hitRes) return;
  if (typeof event.preventDefault === 'function') event.preventDefault();
  safe(rt, () => {
    if (hitRes.kind === 'cell') {
      rt.session.dispatch({ type: 'move', cell: hitRes.cell });
      rt.ctl.sync();
    } else {
      rt.ctl.confirm();
    }
  });
}

/**
 * @param {any} rt
 * @param {any} event
 * @param {any} p
 * @returns {any}
 */
function lockDown(rt, event, p) {
  const hitRes = lockHitFromPoint(p.x, p.y, rt.session.snapshot().selectedDigit ?? 0);
  if (!hitRes) return;
  if (typeof event.preventDefault === 'function') event.preventDefault();
  safe(rt, () => {
    if (hitRes.kind === 'confirm') rt.ctl.confirm();
    else if (hitRes.kind === 'digit') {
      rt.session.dispatch({ type: 'selectDigit', index: hitRes.index });
      rt.ctl.sync();
    } else {
      // Frame tap: single step, no hold window (cells own holds).
      rt.session.dispatch({ type: 'digit', index: hitRes.index, dir: hitRes.kind });
      rt.ctl.sync();
    }
  });
}

/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
function popupNativeDown(rt, event) {
  if (rt.ctl.nativeDryerInput) {
    const p = rt.pointFromFrameEvent(event);
    // Approved ROP1-B326 (S24-01): the hold belongs to this pointer (missing pointerId is 1).
    if (p && noteFrameDown(rt, event, p)) rt.ctl.queueNativeDryerPoint(p, holdPointerId(rt, event));
  } else if (rt.session.id === 3 && rt.ctl.nativeKeyRender) {
    const p = rt.pointFromFrameEvent(event);
    if (p && noteFrameDown(rt, event, p)) rt.ctl.queueNativeSlatePoint(p);
  } else if (rt.session.id === 2 && rt.ctl.nativeKeyRender) {
    const p = rt.pointFromFrameEvent(event);
    if (p && noteFrameDown(rt, event, p)) rt.ctl.queueNativePuzzlePoint(p);
  } else if (rt.session.id >= 4 && rt.ctl.nativeKeyRender) {
    const p = rt.pointFromFrameEvent(event);
    // Approved ROP1-B326 (S24-01): the hold belongs to this pointer (missing pointerId is 1).
    if (p && noteFrameDown(rt, event, p)) rt.ctl.queueNativeLockPoint(p, holdPointerId(rt, event));
  } else {
    // Popup consumes like OK (no hit, no visual push).
    rt.ctl.confirm();
  }
}

/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
function rootPopupDown(rt, event) {
  // MiniGame_checkTouchPoint 0x53064..0x53088 tests popup before
  // coordinates. Native-mode ghost buttons must use the same raw
  // point queue; their physical click is already suppressed.
  const target = event?.target ?? null;
  if (!rt.pack1NativeTouchCoordinates && target && (target.tagName === 'BUTTON'
    || (typeof target.closest === 'function' && target.closest('button')))) {
    return;
  }
  if (typeof event.preventDefault === 'function') event.preventDefault();
  safe(rt, () => popupNativeDown(rt, event));
}

/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
function rootWallDown(rt, event) {
  const p = wallPointFromEvent(rt, rt.wall.canvas, event);
  if (!p) return;
  const target = event?.target;
  const button = target?.tagName === 'BUTTON' ? target : target?.closest?.('button');
  if (button) rt.nativeWallPointerClicks.add(button);
  if (typeof event.preventDefault === 'function') event.preventDefault();
  if (!noteFrameDown(rt, event, p)) return;
  safe(rt, () => rt.ctl.queueNativeWallPoint(p));
}

/**
 * @param {any} rt
 * @param {any} event
 * @param {any} snap
 * @returns {any}
 */
function rootSlateDown(rt, event, snap) {
  const target = event?.target;
  if (target?.tagName === 'BUTTON' || target?.closest?.('button')) {
    // S14-01: the top-band ghost strip is a frame point, not a native cell.
    if (!isGhostStripTouch(rt, snap, target)) return;
  }
  const p = rt.pointFromFrameEvent(event);
  if (!p) return;
  if (typeof event.preventDefault === 'function') event.preventDefault();
  if (noteFrameDown(rt, event, p)) safe(rt, () => rt.ctl.queueNativeSlatePoint(p));
}

/**
 * @param {any} rt
 * @param {any} event
 * @param {any} snap
 * @returns {any}
 */
function rootFamilyDown(rt, event, snap) {
  const target = event?.target ?? null;
  // S14-01: a ghost-strip target is a frame point, not a cell-owned press.
  if (isCellOwnedTarget(target, rt.frame) && !isGhostStripTouch(rt, snap, target)) {
    return; // cell-owned press already dispatched exactly once
  }
  const p = rt.pointFromFrameEvent(event);
  if (!p) return;
  if (snap.id === 2 && rt.ctl.nativeKeyRender) return queueNativePuzzleDown(rt, event, p);
  if (snap.id >= 4 && rt.ctl.nativeKeyRender) return queueNativeLockDown(rt, event, p);
  if (snap.id === 1) return steamDown(rt, event, p);
  if (snap.id === 2) return puzzleDown(rt, event, p);
  if (snap.id >= 4) return lockDown(rt, event, p);
  return undefined;
}

// ANY pointerdown on the frame during popup 0/2/3 confirms
// (MiniGame_checkTouchPoint 0x53064..0x53088). In interaction the tap
// routes per family (wall stage + slate canvas own theirs; steam/
// puzzle/lock re-derive the native zone for taps between cells).
/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
function handleRootPointerDown(rt, event) {
  if (!isPrimaryPointerEvent(event) || !inputLive(rt)) return;
  const snap = rt.session.snapshot();
  if (snap.id === 0 && rt.ctl.nativeKeyRender && rt.wall) {
    rootWallDown(rt, event);
    return;
  }
  if (snap.popup !== -1) {
    rootPopupDown(rt, event);
    return;
  }
  if (snap.id === 3 && rt.ctl.nativeKeyRender) {
    rootSlateDown(rt, event, snap);
    return;
  }
  if (snap.id === 0 || snap.id === 3) return; // legacy stage/canvas own it
  rootFamilyDown(rt, event, snap);
}

/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
function handleRootPointerUp(rt, event) {
  if (!isPrimaryPointerEvent(event)) return;
  if (rt.ctl.nativeDryerInput && rt.nativeDryerPointerUps.has(event)) return;
  if (rt.ctl.nativeDryerInput || rt.ctl.nativeKeyRender) {
    // v6 tracked-only UP (197@0x72-0xb2): steam releases with grace,
    // lock ends its hold, other families only untrack. Bare UPs
    // (never tracked, or lifted after a flush cleared tracking) die
    // here without an event.
    safe(rt, () => rt.ctl.pointerUp(holdPointerId(rt, event), { event }));
    return;
  }
  if (rt.session.id !== 1 || rt.session.snapshot().holding === null) return;
  if (inputLive(rt)) safe(rt, () => rt.ctl.release());
  else safe(rt, () => rt.ctl.cancelPress());
}

/**
 * @param {any} rt
 * @returns {any}
 */
function handleRootPointerCancel(rt) {
  if (rt.ctl.nativeDryerInput || rt.ctl.nativeKeyRender) {
    // v6 ACTION_CANCEL runs cancelActiveTouches (181): UP(20) per
    // tracked id in ascending order; an untracked cancel is silent.
    safe(rt, () => rt.ctl.pointerCancel());
    return;
  }
  if (rt.session.id !== 1) return;
  // Legacy cancel stays cleanup, allowed even while paused.
  if (rt.session.snapshot().holding === null) return;
  safe(rt, () => rt.ctl.cancelPress());
}

/**
 * @param {any} rt
 * @returns {any}
 */
function endSlateDrag(rt) {
  rt.slateDrag = null;
}

// Native slate accepts one press point per Render and ignores motion.
// Legacy mounts retain their absolute drag behavior.
/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
function handleFramePointerMove(rt, event) {
  if (rt.session.id === 3 && rt.ctl.nativeKeyRender) return;
  if (!rt.slateDrag || !inputLive(rt)) return;
  const p = rt.pointFromFrameEvent(event);
  if (!p) return;
  safe(rt, () => {
    const snap = rt.session.snapshot();
    if (snap.id !== 3 || snap.popup !== -1) return;
    slateMoveToFinger(rt, p, snap);
  });
}

/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
function handleFramePointerDown(rt, event) {
  if (!isPrimaryPointerEvent(event)) return;
  if (rt.session.snapshot().id !== 3) return;
  if (rt.ctl.nativeKeyRender) {
    // Native points belong to the root: the sibling hit layer covers
    // the canvas and also receives inclusive selector endpoint pixels.
    return;
  }
  try {
    if (rt.frame.setPointerCapture && event.pointerId !== undefined) {
      try { rt.frame.setPointerCapture(event.pointerId); } catch { /* expected: capture is optional */ }
    }
  } catch { /* expected: pointer capture is best-effort */ }
  rt.slateDrag = true;
  // Slate picture taps position absolutely (cells own boxes/cancel).
  if (!inputLive(rt)) return;
  if (isCellOwnedTarget(event?.target ?? null, rt.frame)) return;
  const p = rt.pointFromFrameEvent(event);
  if (!p) return;
  safe(rt, () => slatePointAction(rt, p));
}

/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
function handleFramePointerUp(rt, event) {
  if (!isPrimaryPointerEvent(event)) return;
  endSlateDrag(rt);
}

// v6 MainActivity.onWindowFocusChanged (mid 244 @0x3dacc pc 0x03)
// returns on focus loss with no guest event: a blur that leaves the
// document visible releases nothing and pauses nothing (genuine
// cancels arrive as real pointercancel events). Key latches never
// release on blur in a known DOM state (no dex word synthesizes a
// key event on focus loss; lambda188 drops hidden UPs); unknown
// states keep the legacy cleanup (harness compat).
/**
 * @param {any} rt
 * @returns {any}
 */
function handleWindowBlur(rt) {
  if (rt.ctl.nativeKeyRender || rt.ctl.nativeDryerInput) {
    if (typeof globalThis.document !== 'undefined') return;
    if (!rt.signal.aborted && !rt.exited && !rt.ctl.destroyed) rt.ctl.routeKeyUp({ key: '' });
    return;
  }
  if (rt.session.id !== 1 || rt.signal.aborted || rt.exited || rt.ctl.destroyed) return;
  try {
    if (rt.session.snapshot().holding !== null) rt.ctl.cancelPress();
  } catch { /* expected: view may be finishing/destroyed */ }
}

// Browser-adaptive: seed CURRENT geometry before the first pointer can
// arrive, then flush only on a real layout change (194 @0x3d070 cancels
// size changes on Android). No retained first-buffer geometry is used.
// The asset-backed loader keeps ready=false until every required image
// has decoded, so the observation must exist from mount and simply wait
// for a live controller instead of being skipped by _requireLive.
// GameSurface.onSizeChanged (194 @0x3d070) unconditionally runs
// cancelActiveTouches (181 @0x3cad0): UP(20) per tracked finger, clear
// tracking, close the gesture. observeHostLayout's owner is the visible
// surface: ID0's wall stage, otherwise the shared 240x400 frame.
/**
 * @param {any} rt
 * @returns {any}
 */
function layoutOwner(rt) {
  return rt.session.id === 0 ? rt.wall?.canvas ?? null : rt.frame;
}

/**
 * @param {any} rt
 * @returns {any}
 */
function cancelOnViewSize(rt) {
  if (rt.ctl.destroyed || rt.ctl.finished || !rt.ctl.ready) return;
  const rect = layoutOwner(rt)?.getBoundingClientRect?.();
  if (!rect || !(rect.width > 0) || !(rect.height > 0)) return;
  try {
    // The first live sample only records the size; later width/height
    // changes run cancelActiveTouches through the same path as a
    // pointercancel (a pure left/top move keeps the native surface size).
    rt.ctl.noteViewSize(rect.width, rect.height);
  } catch { /* expected: view may finish/destroy between guards */ }
}

/**
 * @param {any} rt
 * @returns {any}
 */
function sampleHostLayout(rt) {
  if (!rt.layout) return; // non-native families have no view-size contract
  rt.layout.sample();
  cancelOnViewSize(rt);
}

/**
 * @param {any} rt
 * @returns {any}
 */
function attachLayoutObserver(rt) {
  // Sample the visible surface and run the native size flush (194 @0x3d070
  // -> 181 @0x3cad0). Install it at WINDOW capture so it runs before every
  // host input owner: src/app.js admits pointers in a document-capture
  // boundary (and the busy-frame queue admits at the same level). Android
  // delivers onSizeChanged outside onTouchEvent, so a resize observed on a
  // pointer event cancels the OLD gesture and the same DOWN then opens a
  // fresh tracked one. Sampling only on the view's shadow capture runs AFTER
  // that admission: the flush cancels the just-admitted id while the gate's
  // per-event cache still queues its point, so the real UP is untracked and
  // a Dry hold never releases.
  try {
    if (rt.ctl.nativeDryerInput || rt.ctl.nativeKeyRender) {
      rt.layout = observeHostLayout(() => layoutOwner(rt), () => cancelOnViewSize(rt), { signal: rt.signal });
      for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
        globalThis.window?.addEventListener?.(type, () => sampleHostLayout(rt), { capture: true, signal: rt.signal });
      }
      // Fallback for owners that deliver straight into the view without a
      // window phase (unit doubles): same sample, already a no-op when the
      // window capture observed this event.
      rt.shadow.addEventListener('pointerdown', () => sampleHostLayout(rt), { capture: true, signal: rt.signal });
      rt.shadow.addEventListener('pointermove', () => sampleHostLayout(rt), { capture: true, signal: rt.signal });
    }
  } catch { /* expected: layout observer is best-effort */ }
}

/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
function handleConfirmClick(rt, event) {
  if (isPack1PointerClick(rt, event)) return;
  safe(rt, () => {
    if (!inputLive(rt)) return; // host-paused: silent no-op
    if (rt.session.id === 0 && rt.ctl.nativeKeyRender && consumeNativeWallClick(rt, rt.confirmBtn, event)) return;
    // ID0 confirm doubles as the OK/hit key: route through the visual
    // push so capped hits still restart the hammer. Other families keep
    // the plain controller confirm. (No pointerdown double: presses on
    // buttons skip the frame ANY-confirm above, so this click is the
    // single confirm of the gesture.)
    if (rt.session.id === 0 && rt.wall) wallConfirm(rt);
    else rt.ctl.confirm();
  });
}

/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
function handleExitClick(rt, event) {
  if (isPack1PointerClick(rt, event)) return;
  safe(rt, () => {
    if (!inputLive(rt)) return; // host-paused: silent no-op
    rt.ctl.exit();
  });
}

// Phase-aware keyboard. Owned ID0 keys are consumed here; other
// families keep a local Enter->confirm path plus ID3-only Escape->exit
// (shadow only, never global). Returns true when this view consumed
// the event (caller stops propagation before the host bubble handler).
/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
function handlePanelKey(rt, event) {
  if (!event || rt.signal.aborted || rt.exited) return false;
  // Host-paused keys are not view input: propagate untouched (no moves,
  // hits, or confirms while the controller is inactive).
  if (!inputLive(rt)) return false;
  if ((/** @type {any} */ (event)).__mgOwned === true) return false; // capture already consumed
  if (rt.ctl.nativeKeyRender || rt.ctl.nativeDryerInput) return handleNativePanelKey(rt, event);
  if (rt.session.id !== 0) return handleFamilyPanelKey(rt, event);
  return handleWallPanelKey(rt, event);
}

/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
function handleNativePanelKey(rt, event) {
  const routed = rt.ctl.routeKeyEvent(event);
  if (routed.handled) event.preventDefault();
  return routed.handled;
}

/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
function handleFamilyPanelKey(rt, event) {
  const ctl = rt.ctl;
  const session = rt.session;
  // [audit-J1] Native key routing for minigames 1..6 (steam hold, slate
  // layer selects, lock 2/8/4/6, puzzle 1..9). Focused-button Enter/Space
  // keeps browser-native activation: never synthesize a second action.
  // ID0 must reach its wallConfirm path below: the generic controller
  // changes counters but cannot queue the view's hammer/debris/shake hit.
  if (!isButtonActivationKey(event)) {
    const routed = ctl.routeKeyEvent(event);
    if (routed?.handled) {
      event.preventDefault();
      return true;
    }
  }
  if (event.key === 'Enter' && !rt.confirmBtn.disabled) {
    event.preventDefault();
    rt.confirmBtn.click();
    return true;
  }
  if (event.key === 'Escape') {
    if (session.id === 3 && !rt.exitBtn.disabled) {
      event.preventDefault();
      rt.exitBtn.click();
      return true;
    }
    // Native no-op for IDs 1,2,4,5,6: consume, never room escape.
    event.preventDefault();
    return true;
  }
  return handleFamilyArrowKey(rt, event);
}

/** Arrow key -> direction name used by slate moves and lock digits. */
/**
 * @param {any} key
 * @returns {any}
 */
function arrowDirection(key) {
  switch (key) {
    case 'ArrowUp': return 'up';
    case 'ArrowDown': return 'down';
    case 'ArrowLeft': return 'left';
    case 'ArrowRight': return 'right';
    default: return null;
  }
}

/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
function handleFamilyArrowKey(rt, event) {
  const ctl = rt.ctl;
  const session = rt.session;
  // Slate arrows move the selected layer (1 unit per press).
  if (session.id === 3 && session.snapshot().popup === -1) {
    const dir = arrowDirection(event.key);
    if (dir) {
      event.preventDefault();
      safe(rt, () => {
        session.dispatch({ type: 'slateMove', direction: dir });
        ctl.sync();
      });
      return true;
    }
  }
  // Lock digits: up/down on the selected column, left/right select.
  if (session.id >= 4 && session.snapshot().popup === -1) {
    const dir = arrowDirection(event.key);
    if (dir === 'up' || dir === 'down') {
      event.preventDefault();
      safe(rt, () => {
        const cur = session.snapshot();
        session.dispatch({ type: 'digit', index: cur.selectedDigit, dir });
        ctl.sync();
      });
      return true;
    }
    if (dir === 'left' || dir === 'right') {
      event.preventDefault();
      safe(rt, () => {
        const cur = session.snapshot();
        let next = Math.min(2, cur.selectedDigit + 1);
        if (dir === 'left') next = Math.max(0, cur.selectedDigit - 1);
        session.dispatch({ type: 'selectDigit', index: next });
        ctl.sync();
      });
      return true;
    }
  }
  return false;
}

/**
 * @param {any} rt
 * @param {any} next
 * @returns {any}
 */
function focusWallCell(rt, next) {
  try {
    const target = rt.refs?.kind === 'wall' ? rt.refs.btns[next] : null;
    if (target && typeof target.focus === 'function') target.focus({ preventScroll: true });
  } catch { /* expected: focus is best-effort */ }
}

/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
function handleWallPanelKey(rt, event) {
  const ctl = rt.ctl;
  const session = rt.session;
  const action = wallKeyAction(event);
  if (!action) return false;
  if (event.repeat && action.allowRepeat !== true) return false;
  // Focused wall/confirm buttons keep ordinary Enter/Space activation:
  // the pending click already selects+hits exactly once, so the panel
  // must not synthesize a second hit here.
  if (isButtonActivationKey(event)) return false;
  const snap = session.snapshot();
  if (snap.popup !== -1) {
    // popup 0/2/3: OK/5 and CLR/Escape all consume/acknowledge once.
    if (action.kind !== 'confirm' && action.kind !== 'cancel') return false;
    if (rt.confirmBtn.disabled) return false;
    event.preventDefault();
    safe(rt, () => { ctl.confirm(); });
    return true;
  }
  // Active ID0 (-1): arrows/digits move, OK/5 hits, CLR/Escape no-ops.
  if (action.kind === 'move') {
    event.preventDefault();
    safe(rt, () => {
      const cur = session.snapshot();
      if (cur.popup !== -1) return;
      const next = wallMove(cur.selected, /** @type {any} */ (action.direction));
      if (next !== cur.selected) {
        session.dispatch({ type: 'select', index: next });
        ctl.sync();
        focusWallCell(rt, next);
      }
    });
    return true;
  }
  if (action.kind === 'confirm') {
    event.preventDefault();
    safe(rt, () => {
      if (session.id === 0 && rt.wall) wallConfirm(rt);
      else ctl.confirm();
    });
    return true;
  }
  // Active CLR/cancel: native no-op, never room escape, never return.
  event.preventDefault();
  return true;
}

/**
 * @param {any} rt
 * @returns {any}
 */
function attachRootEvents(rt) {
  rt.shadow.addEventListener('pointerdown', (/** @type {any} */ event) => handleRootPointerDown(rt, event), { signal: rt.signal });
  rt.shadow.addEventListener('pointerup', (/** @type {any} */ event) => handleRootPointerUp(rt, event), { signal: rt.signal });
  rt.shadow.addEventListener('pointercancel', () => handleRootPointerCancel(rt), { signal: rt.signal });
  rt.frame.addEventListener('pointermove', (/** @type {any} */ event) => handleFramePointerMove(rt, event), { signal: rt.signal });
  rt.frame.addEventListener('pointerdown', (/** @type {any} */ event) => handleFramePointerDown(rt, event), { signal: rt.signal });
  rt.frame.addEventListener('pointerup', (/** @type {any} */ event) => handleFramePointerUp(rt, event), { signal: rt.signal });
  rt.frame.addEventListener('pointercancel', () => endSlateDrag(rt), { signal: rt.signal });
  rt.confirmBtn.addEventListener('click', (/** @type {any} */ event) => handleConfirmClick(rt, event), { signal: rt.signal });
  rt.exitBtn.addEventListener('click', (/** @type {any} */ event) => handleExitClick(rt, event), { signal: rt.signal });
  if (globalThis.window?.addEventListener) {
    globalThis.window.addEventListener('blur', () => handleWindowBlur(rt), { signal: rt.signal });
  }
  attachLayoutObserver(rt);
}

/**
 * @param {any} rt
 * @returns {any}
 */
function attachKeyboardEvents(rt) {
  rt.shadow.addEventListener('keydown', (/** @type {any} */ event) => {
    if (handlePanelKey(rt, event) && typeof event.stopPropagation === 'function') {
      event.stopPropagation();
    }
  }, { signal: rt.signal });
  // [audit-J1] Key-up releases held actions (ID1 dryer heat: native
  // MiniGame_KeyReleased 0x53f20 records releasedAt + the 3000ms grace).
  rt.shadow.addEventListener('keyup', (/** @type {any} */ event) => {
    if (rt.ctl.routeKeyUp(event) && typeof event.stopPropagation === 'function') {
      event.stopPropagation();
    }
  }, { signal: rt.signal });
  // ID0 legacy and opt-in native global ownership: the app shortcut is
  // registered before any mounted view and unconditionally preventDefaults
  // confirm keys (Enter/Space/5) even while mg is mounted, so a bubble
  // fallback can never win. Capture runs before that host bubble handler;
  // consuming + stopping owned ID0 keys here keeps entry/body confirms,
  // moves, and active-Escape no-op working with focus anywhere. Guards
  // (editable/modifier/composition) and focused-button Enter/Space native
  // activation are preserved inside handlePanelKey; unrelated keys and
  // legacy non-ID0 families propagate untouched. The opt-in native route
  // owns focused Enter/Space too, suppressing a default click bypass.
  if ((rt.session.id === 0 || rt.ctl.nativeKeyRender || rt.ctl.nativeDryerInput) && globalThis.document?.addEventListener) {
    globalThis.document.addEventListener('keydown', (/** @type {any} */ event) => {
      if (!event || rt.signal.aborted || rt.exited) return;
      if (handlePanelKey(rt, event)) {
        try {
          (/** @type {any} */ (event)).__mgOwned = true;
        } catch { /* expected: event marker is best-effort */ }
        if (typeof event.stopPropagation === 'function') event.stopPropagation();
      }
    }, { signal: rt.signal, capture: true });
    globalThis.document.addEventListener('keyup', (/** @type {any} */ event) => {
      // Native KeyReleased clears a live pending key after focus moves;
      // v6 188 drops hidden/paused key UPs without changing the latch.
      if (!(rt.ctl.nativeKeyRender || rt.ctl.nativeDryerInput) || rt.signal.aborted || rt.exited || rt.ctl.destroyed) return;
      if (rt.ctl.routeKeyUp(event) && typeof event.stopPropagation === 'function') {
        event.stopPropagation();
      }
    }, { signal: rt.signal, capture: true });
  }
}

/**
 * @param {any} rt
 * @returns {any}
 */
function wireViewEvents(rt) {
  attachRootEvents(rt);
  attachKeyboardEvents(rt);
}

/**
 * @param {any} rt
 * @returns {any}
 */
function loadOuterArt(rt) {
  if (rt.hudUi || !rt.assets || typeof rt.assets.groupChildren !== 'function') return;
  let children;
  try { children = rt.assets.groupChildren('p/_IMG_G_UI'); } catch { return; }
  const indices = [HUD_CHILD_DECO, HUD_CHILD_RULE];
  if (indices.some(/** @type {any} */ i => !(children?.[i]?.url ?? children?.[i]?.src))) return;
  rt.outerArtReady = Promise.all(indices.map(/** @type {any} */ i => {
    const child = children[i], url = child.url ?? child.src;
    return child.format === 'png' ? loadPngImage(rt, url) : child.format === 'rgb565-indexed' ? loadPackedImage(rt, child) : loadImage(url);
  })).then(/** @type {any} */ images => {
    if (rt.signal.aborted || rt.exited || rt.ctl.destroyed) return;
    rt.hudUi = [];
    indices.forEach((/** @type {any} */ index, /** @type {any} */ i) => { rt.hudUi[index] = images[i]; });
    // Art may arrive after the ID0 cache. Repair only its static outer
    // artwork and the displayed frame: ctl.sync() would advance animations
    // merely because a network/decode promise completed, not a game frame.
    try {
      paintOuterDecorations(rt.wall?.art?.cache?.getContext('2d'), rt.hudUi);
      const visible = rt.session.id === 0 ? rt.wall?.canvas : rt.frame;
      paintOuterDecorations(rt.session.id === 0 ? drawingContext(rt, visible) : readFrameContext(rt), rt.hudUi);
      presentCanvas(rt, visible);
    } catch { /* expected: canvas-less hosts retain art for their next paint */ }
  }).catch(() => {
    if (!rt.signal.aborted && !rt.exited) rt.note.textContent = '원본 외곽 장식을 불러오지 못했습니다.';
  });
}

/**
 * @param {any} rt
 * @returns {any}
 */
function loadSharedArt(rt) {
  if (!rt.assets || typeof rt.assets.groupChildren !== 'function') return;
  if (rt.session.id !== 3) return;
  try {
    const bg = rt.assets.groupChildren(miniBackgroundPlan(3).originRecord);
    const url = bg?.[0] ? (bg[0].url ?? bg[0].src ?? null) : null;
    if (!url) return;
    loadKeyedImage(rt, url).then((/** @type {any} */ img) => {
      if (rt.signal.aborted || rt.exited) return;
      rt.art12.bg = img;
    }).catch(() => { /* expected: background is best-effort */ });
  } catch { /* expected: background is best-effort */ }
}

/**
 * @param {any} rt
 * @returns {any}
 */
function loadArrowArt(rt) {
  if (!rt.assets || typeof rt.assets.groupChildren !== 'function') return;
  // Popup continue arrow: p/RMGC child 4 (EventMgr_drawDnArrow).
  try {
    const kids = rt.assets.groupChildren('p/RMGC');
    const child4 = kids?.[4] ?? null;
    const entry = child4 ? (child4.url ?? child4.src ?? null) : null;
    if (entry) {
      rt.art12.arrowState = 'loading';
      rt.arrowArtReady = loadPackedImage(rt, child4).then((/** @type {any} */ img) => {
        if (rt.signal.aborted || rt.exited) return;
        rt.art12.arrow = img;
        rt.art12.arrowState = 'ready';
      }).catch(() => {
        rt.art12.arrowState = 'failed';
        reportPopupFailure(rt, '원본 팝업 화살표를 불러오지 못했습니다.');
      });
    }
  } catch { rt.art12.arrowState = 'failed'; }
  // Slate cancel art: c/RPT1 child 9 (GMenuFrame_drawCancel 0x55720).
  try {
    const kids = rt.assets.groupChildren('c/RPT1');
    const child9 = kids?.[9] ?? null;
    const entry = child9 ? (child9.url ?? child9.src ?? null) : null;
    if (!entry) return;
    rt.slateCancelReady = loadPackedImage(rt, child9).then((/** @type {any} */ img) => {
      if (rt.signal.aborted || rt.exited) return;
      rt.art12.cancel = img;
    }).catch(() => { /* expected: cancel art is best-effort */ });
  } catch { /* expected: cancel art is best-effort */ }
}

/**
 * @param {any} rt
 * @param {any} loaded
 * @returns {any}
 */
function isFirstPaintReady(rt, loaded) {
  let familyReady = readFamilyArt(rt);
  // Slate additionally needs its background before the first full frame.
  if (rt.session.id === 3) familyReady = rt.slate.loaded && rt.slate.bg;
  if (!familyReady || !rt.art12.arrow || (rt.session.id === 3 && !rt.art12.cancel)
    || !rt.hudUi?.[HUD_CHILD_DECO] || !rt.hudUi?.[HUD_CHILD_RULE]
    || (rt.assets?.timerStripReady && !loaded[4])) return false;
  return true;
}

// MiniGame_LoadRes 0x56434..0x56440 / 0x56270..0x56278: art
// loading and initialization precede BGM, then this callback's Render.
// PlayBgmSound 0x5c6c4 -> MC_mdaPlay 0x62b5c -> clipPlayMusic 0x65ef4 ->
// AudioBridge.playMusic (classes.dex 0x3bbd4: prepare 0x3bc84, start 0x3bc8a)
// runs before the JNI call returns, so the first screen waits for prepare.
/**
 * @param {any} rt
 * @returns {any}
 */
function publishFirstPaint(rt) {
  if (rt.signal.aborted || rt.exited || rt.ctl.destroyed) return;
  rt.ctl.setReady();
  // Seed the live surface size now that the controller is live; a real
  // GameSurface.onSizeChanged after this point must flush tracked touches.
  rt.layout?.sample();
  cancelOnViewSize(rt);
  rt.ctl.sync(); // Publish the complete picture before inputLive can open.
  if (rt.nativeArtPublished) rt.completeFirstPaint?.('painted');
}

/**
 * @param {any} rt
 * @param {any} loaded
 * @returns {any}
 */
function settleFirstPaint(rt, loaded) {
  if (rt.signal.aborted || rt.exited || rt.ctl.destroyed) return;
  if (!isFirstPaintReady(rt, loaded)) return;
  const publish = () => publishFirstPaint(rt);
  const prepared = rt.deps.onResourcesReady?.();
  if (prepared && typeof prepared.then === 'function') return prepared.then(publish, publish);
  publish();
  return undefined;
}

/**
 * @param {any} rt
 * @returns {any}
 */
function bootstrapNativeArt(rt) {
  if (!rt.waitForNativeArt) return;
  if (rt.session.id === 0) buildWall(rt, rt.session.snapshot());
  else if (rt.session.id === 1) ensureSteamStage(rt);
  else if (rt.session.id === 2) ensurePuzzleArt(rt);
  else if (rt.session.id === 3) rt.slateView.loadSlateArt();
  else ensureLockArt(rt);
  // Only ID3's MiniGame_Render branch draws cancel (0x55720 -> 0x3acc0).
  Promise.all([
    rt.familyArtReady, rt.outerArtReady, rt.arrowArtReady,
    rt.session.id === 3 ? rt.slateCancelReady : null, rt.assets?.timerStripReady,
  ]).then((/** @type {any} */ loaded) => settleFirstPaint(rt, loaded))
    .catch(() => { /* expected: failed required art retains loader ownership */ });
}

/**
 * @param {any} rt
 * @returns {any}
 */
function createViewHandle(rt) {
  const session = rt.session;
  return {
    controller: rt.ctl,
    // Loader8 and its first MiniGame_Render are one host callback
    // (LoadFrame_Process 0x4d7ec, timerCB 0x56898..0x568d0).
    firstPaint: rt.firstPaint,
    get session() {
      return session;
    },
    currentCanvas() {
      return session.id === 0 ? rt.wall?.canvas ?? null : rt.frame;
    },
    // MiniGame_checkTouchPoint 0x53064..0x53088 accepts clamped letterbox
    // points too. Keep the same gesture gate and per-frame raw-point queues.
    pointerDown(/** @type {any} */ point, /** @type {any} */ event) {
      if (!isPrimaryPointerEvent(event) || !rt.pack1NativeTouchCoordinates || !inputLive(rt) || !noteFrameDown(rt, event, point)) return false;
      event?.preventDefault?.();
      // Approved ROP1-B326 (S24-01): the hold belongs to this pointer (missing pointerId is 1).
      if (rt.ctl.nativeDryerInput) return rt.ctl.queueNativeDryerPoint(point, holdPointerId(rt, event));
      if (session.id === 0) return rt.ctl.queueNativeWallPoint(point);
      if (session.id === 2) return rt.ctl.queueNativePuzzlePoint(point);
      if (session.id === 3) return rt.ctl.queueNativeSlatePoint(point);
      return rt.ctl.queueNativeLockPoint(point, holdPointerId(rt, event));
    },
    destroy() {
      // Late art promises check this generation + abort signal and must
      // produce zero writes after destroy.
      if (rt.wall) rt.wall.gen += 1;
      if (rt.steam) rt.steam.gen += 1;
      disposeMiniFbSurface(rt.frame);
      disposeMiniFbSurface(rt.wall?.canvas);
      rt.wall = null;
      rt.steam = null;
      rt.abort.abort();
      rt.completeFirstPaint?.('stale');
      rt.ctl.destroy();
      rt.container.innerHTML = '';
    },
  };
}

/**
 * Mount a minigame view. Returns { controller, destroy }.
 * deps: { session|id, assets?, onExit(result), onTimerPause(paused),
 * onEffects(effects), timerRemainingMs(), onTimerPaint(receipt)? }.
 * onTimerPaint runs synchronously only after the real decoded timer-strip
 * painter returns successfully. Its receipt keeps the actual remainingMs,
 * strip, ctx.canvas (null if absent), session and already-painted snapshot.
 * Returning true consumes the current paint/update; the host owns teardown.
 * Fallbacks, missing images/painter and failed draws never emit this receipt.
 * onTimerPause(true) = host
 * must pause countdown. timerRemainingMs feeds the per-paint timer
 * readout (MiniGame_Render 0x55038 GameFrame_drawTimer(1)).
 */
/**
 * @param {any} container
 * @param {any} deps
 * @returns {any}
 */
export function mountMiniGame(container, deps = {}) {
  const rt = createViewRuntime(container, deps);
  buildViewDom(rt);
  rt.ctl = createViewController(rt);
  // The host opts into these native input modes only for Pack 1. Keep the
  // legacy coordinate path used by packs 2..6 unchanged.
  rt.pack1NativeTouchCoordinates = rt.ctl.nativeKeyRender || rt.ctl.nativeDryerInput;
  const pointAdapter = createFramePointAdapter(rt.frame, rt.pack1NativeTouchCoordinates);
  rt.pointFromFrameEvent = pointAdapter.pointFromFrameEvent;
  rt.nativeLogicalCoordinate = pointAdapter.nativeLogicalCoordinate;
  rt.steamView = createSteamView(rt);
  rt.slateView = createSlateView(rt);
  rt.lockView = createLockView(rt);
  wireViewEvents(rt);
  loadOuterArt(rt);
  // Every family uses the original popup arrow, including ID0.
  loadArrowArt(rt);
  // IDs 1..6 shared art (slate dimmed-bg fallback).
  if (rt.session.id >= 1) {
    loadSharedArt(rt);
  }
  bootstrapNativeArt(rt);
  update(rt, rt.session.snapshot());
  return createViewHandle(rt);
}
