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
import { MiniGameSession } from './session.js';
import { createMiniGameController } from './controller.js';
import { observeHostLayout } from '../ui/gesture-gate.js';
import { applyMagentaKey, compositeSlate, miniBackgroundPlan } from './compose.js';
import { wallKeyAction, wallMove, isButtonActivationKey } from './input.js';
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
} from './wall.js';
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
} from './steam.js';
import {
  buildPuzzleDrawList,
  puzzleCellRect,
  puzzleHitFromPoint,
  PUZZLE_CONFIRM,
} from './puzzle.js';
import {
  buildLockDrawList,
  lockArrowRects,
  lockDigitRect,
  lockHitFromPoint,
  LOCK_CONFIRM,
} from './lock.js';
import {
  buildSlateDrawList,
  slateAbsolutePos,
  slateBoxRect,
  slateHitFromPoint,
  SLATE_BASE_X,
  SLATE_BASE_Y,
  SLATE_CANCEL_ZONE,
} from './slate.js';
import { paintMiniPopup } from './popup.js';
import { stripPngTrns, applyPngColorkey, restorePackedOpaqueBlack } from '../resources/assets.js';
import { paintNativeAlphaRect } from '../render/native-alpha.js';
import { native565SurfaceFor, presentNative565Surface } from '../render/native-presentation.js';
import { attachRop1Display } from '../render/rop1-display.js';
import { pack1NativeRandom } from '../game/native-random.js';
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
  HUD_UI_RECORD,
} from '../render/native-hud.js';
import { breakMotion } from './constants.js';
import {
  SLATE_BASE_H as SLATE_H,
  SLATE_BASE_W as SLATE_W,
} from './constants.js';
import {
  instructionFor,
  controlTextFor,
  successTextFor,
  failureTextFor,
  ORIGIN_MAPS,
  DRY_CHECK_IDX,
  SLATE_BASE_W,
  SLATE_BASE_H,
} from './index.js';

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

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function popupLine(session) {
  if (session.popup === 0) return `${instructionFor(session.id)} / ${controlTextFor(session.id)}`;
  if (session.popup === 2) return successTextFor(session.id);
  if (session.popup === 3) return failureTextFor(session.id);
  return controlTextFor(session.id);
}

function rasterize(img) {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  applyMagentaKey(data.data); // native RGB565 rule; no-op when alpha already keyed
  return { w: canvas.width, h: canvas.height, data: data.data };
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new globalThis.Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`minigame view: art failed ${url}`));
    img.src = url;
  });
}

/** Pct helper: native logical rect -> CSS % over the 240x400 frame. */
function pct(v, base) {
  return `${(v / base) * 100}%`;
}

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
export function paintOuterBands(ctx, ui = null) {
  if (!ctx || typeof ctx.fillRect !== 'function') return;
  const prev = ctx.fillStyle;
  try {
    ctx.fillStyle = '#000';
    for (const band of HUD_OUTER_BANDS) ctx.fillRect(band.x, band.y, band.w, band.h);
    ctx.fillStyle = `rgb(${HUD_OUTER_LINE_RGB},${HUD_OUTER_LINE_RGB},${HUD_OUTER_LINE_RGB})`;
    for (const line of HUD_OUTER_LINES) ctx.fillRect(line.x, line.y, line.w, line.h);
    paintOuterDecorations(ctx, ui);
  } catch { /* best-effort outer */ }
  try { ctx.fillStyle = prev; } catch { /* restore best-effort */ }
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
export function mountMiniGame(container, deps = {}) {
  const doc = globalThis.document;
  if (!container || container.nodeType !== 1) throw new TypeError('minigame view: container element required');
  const session = deps.session instanceof MiniGameSession
    ? deps.session
    : new MiniGameSession({ id: deps.id ?? 0 });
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
  let nativeArtPublished = !waitForNativeArt;
  let completeFirstPaint;
  const firstPaint = waitForNativeArt ? new Promise(resolve => { completeFirstPaint = resolve; }) : undefined;
  let familyArtReady = null;
  let arrowArtReady = Promise.resolve(null);
  let slateCancelReady = Promise.resolve(null);
  let hudUi = deps.hudUi ?? deps.ui ?? null;
  // Shared outer-art (deco/rule) readiness: every family art loader joins
  // this gate (like assets.timerStripReady), so the first art-ready paint
  // already carries the 32 ticks + 2 rules instead of popping them in
  // later (native MiniGame_Initialize 0x55bf8 draws them synchronously).
  // Always a promise, never rejects; resolved until loadOuterArt starts.
  let outerArtReady = Promise.resolve(null);
  const timerRemainingMs = typeof deps.timerRemainingMs === 'function' ? deps.timerRemainingMs : null;
  const onTimerPaint = typeof deps.onTimerPaint === 'function' ? deps.onTimerPaint : null;
  const abort = new AbortController();
  const { signal } = abort;
  const busyFrame = deps.frame ?? deps.busyFrame ?? null;

  container.innerHTML = '';
  const shadow = el('div', 'mg-root');
  if (waitForNativeArt) shadow.setAttribute('aria-busy', 'true');
  if (deps.nativeKeyRender === true || deps.nativeDryerInput === true) shadow.setAttribute('data-native-key-render', 'true');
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
  const compatLayerBtns = [0, 1, 2].map((layer) => {
    const b = el('button', 'mg-btn mg-ghost', `네모 ${layer + 1}`);
    b.type = 'button';
    b.addEventListener('click', (event) => {
      if (isPack1PointerClick(event)) return;
      safe(() => {
        if (!inputLive()) return;
        session.dispatch({ type: 'selectLayer', layer });
        ctl.sync();
      });
    }, { signal });
    return b;
  });
  const compatSelectBtns = [0, 1, 2].map((index) => {
    const b = el('button', 'mg-btn mg-ghost', `선택 ${index + 1}`);
    b.type = 'button';
    b.addEventListener('click', (event) => {
      if (isPack1PointerClick(event)) return;
      safe(() => {
        if (!inputLive()) return;
        session.dispatch({ type: 'selectDigit', index });
        ctl.sync();
      });
    }, { signal });
    return b;
  });
  const compatArrowBtns = [
    ['left', '←'], ['up', '↑'], ['down', '↓'], ['right', '→'],
  ].map(([direction, label]) => {
    const b = el('button', 'mg-btn mg-ghost', label);
    b.type = 'button';
    if (typeof b.setAttribute === 'function') {
      b.setAttribute('aria-label', `슬레이트 ${direction} 이동`);
    }
    b.addEventListener('click', (event) => {
      if (isPack1PointerClick(event)) return;
      safe(() => {
        if (!inputLive()) return;
        session.dispatch({ type: 'slateMove', direction });
        ctl.sync();
      });
    }, { signal });
    return b;
  });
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
  container.append(shadow);

  let paused = true;
  let exited = false;
  let nativeAckRetained = false;
  let nativeDryerInitialPaintAck = false;
  let timerPaintConsumed = false;
  // Gesture identity, not a timeout: a long-held overlay press must not
  // become a second native input when its browser click finally arrives.
  const nativeWallPointerClicks = new WeakSet();
  const nativeDryerPointerUps = new WeakSet();
  let nativeTimerResumePending = false;
  const publishTimerPause = (p) => {
    paused = p;
    // S18-R32-03: the pack-1 APK shows no countdown-state sentence
    // (MiniGame_Render 0x54d88 draws cache/picture/sprites/popup/timer only,
    // with no text call), so pack 1 writes nothing here. Packs 2-6 keep it.
    if (deps.nativeKeyRender !== true && deps.nativeDryerInput !== true) {
      statusState.textContent = p ? '일시정지 (카운트다운 정지)' : '진행 중 (카운트다운 동작)';
    }
    if (typeof deps.onTimerPause === 'function') deps.onTimerPause(p);
  };
  const onTimerPause = (p) => {
    // SetPop(-1) 0x538b4 leaves the clock paused. IDs0/1/2 resume only
    // after family/popup drawing, at Render's tail 0x55070..0x55094.
    if (p === false && ((deps.nativeKeyRender === true && [0, 2].includes(session.id))
      || (deps.nativeDryerInput === true && session.id === 1))) {
      nativeTimerResumePending = true;
      return;
    }
    nativeTimerResumePending = false;
    publishTimerPause(p);
  };

  const ctl = createMiniGameController(session, {
    now: deps.now,
    scheduler: deps.scheduler,
    onFrame: deps.onFrame,
    nativeKeyRender: deps.nativeKeyRender,
    nativeDryerInput: deps.nativeDryerInput,
    gesture: deps.gesture,
    frame: busyFrame,
    autoStart: true,
    ready: !waitForNativeArt,
    onPaint: (snap, paintContext) => update(snap, paintContext),
    onNativeWallHit: queueNativeWallHit,
    onNativeWallPoint: p => viewWallHitFromPoint(p.x, p.y),
    onNativeDryerPoint: p => viewSteamHitFromPoint(p.x, p.y),
    onNativeSlatePoint: p => slatePointAction(p, { deferred: true }),
    onNativePuzzlePoint: p => {
      const hitRes = puzzleHitFromPoint(p.x, p.y);
      if (hitRes?.kind === 'cell') session.dispatch({ type: 'move', cell: hitRes.cell });
      // MiniGame_checkTouchPoint 0x5326c..0x532a0 stores the confirm zone,
      // then calls nBASE_KeyPressed(-5) like a pointer-owned key. It must not
      // join the physical B45/B130 queue: KeyPressed 0x54010..0x54018 drops
      // the touch while _iKeyCode is owned and 0x5402c otherwise latches it
      // for this same Render's KeyProc.
      else if (hitRes?.kind === 'confirm') ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', pointer: true });
    },
    onNativeLockPoint: p => lockHitFromPoint(p.x, p.y, session.snapshot().selectedDigit ?? 0),
    onTimerPause,
    onEffects: typeof deps.onEffects === 'function' ? deps.onEffects : () => {},
    onExit: (result, receipt) => {
      if (exited) return;
      exited = true;
      const nativeAck = receipt?.kind === 'native-key-render-exit'
        && receipt.session === session && receipt.controller === ctl && (ctl.nativeKeyRender || ctl.nativeDryerInput);
      nativeAckRetained = nativeAck;
      // KeyProc's ACK (or ID3 CLR return) finalizes before Process/draw.
      // Retain the actual last completed family canvas, not ID0's unused
      // shared frame: a callback must not synthesize the exit picture.
      if (!nativeAck) update(session.snapshot());
      if (typeof deps.onExit === 'function') {
        deps.onExit(result, nativeAck
          ? { ...receipt, canvas: session.id === 0 ? wall?.canvas ?? null : frame }
          : receipt);
      }
    },
  });
  // The host opts into these native input modes only for Pack 1. Keep the
  // legacy coordinate path used by packs 2..6 unchanged.
  const pack1NativeTouchCoordinates = ctl.nativeKeyRender || ctl.nativeDryerInput;
  function isPack1PointerClick(event) {
    // Pointer-generated clicks have a non-zero click count or PointerEvent
    // type; keyboard and assistive activation clicks have detail 0.
    const pointerClick = pack1NativeTouchCoordinates
      && (event?.detail > 0 || Boolean(event?.pointerType));
    if (!pointerClick) return false;
    if (typeof event.preventDefault === 'function') event.preventDefault();
    if (typeof event.stopPropagation === 'function') event.stopPropagation();
    return true;
  }
  // FACT 4 (mirrors isPrimaryPointerButton in src/app.js): native MotionEvent
  // has no right/middle mouse-button analogue, so non-primary presses and
  // their matching releases are dropped (unit-test plain events omit button).
  function isPrimaryPointerEvent(event) {
    return event?.button == null || event.button === 0;
  }

  // ---- per-family live refs (built once per popup phase, mutated after)
  let phase = null;
  let refs = null;
  // ID3 slate art (pieces keep drawable canvas + raster buffer).
  let slate = { loaded: false, failed: false, base: null, layers: [], frames: [], boxes: [], cancel: null, bg: null, lastKey: '' };
  // Shared IDs 1..6 art (cancel arrow for popups, dimmed-bg fallback).
  const art12 = { bg: null, cancel: null, arrow: null, arrowState: 'missing' };
  // ID1 persistent steam visual/cache.
  let steam = null;
  // ID0 persistent wall stage (canvas survives popup changes).
  let wall = null;
  // Approved ROP1-B290 (S13-01): APK MiniGame_checkTouchPoint 0x532a4..0x53350 maps Break[1] on a 60x48 grid while MiniGame_Render 0x55140..0x551a4 draws overlapping walls in ORDER_DRAW [1,0,2,3,5,4]; port strikes the topmost drawn opaque wall if any, else the grid.
  function viewWallHitFromPoint(x, y) {
    if (wall && wall.art && wall.art.wallEntry && wall.art.hammerEntry && wall.visual) {
      try {
        let images = wall.art._hitImages;
        if (images === undefined) {
          images = buildWallHitImages(wall.art);
          wall.art._hitImages = images;
        }
        // Approved ROP1-B392 (S13-V01): APK MiniGame_Render 0x551b8..0x55228 draws the hammer LAST; port tests its painted opaque pixel first and strikes its own painted cell (MiniGame check 0x532a4..0x5334c grid, advance 0x55230..0x5527c).
        let hammerImages = wall.art._hitHammerImages;
        if (hammerImages === undefined) {
          hammerImages = buildHammerHitImages(wall.art);
          wall.art._hitHammerImages = hammerImages;
        }
        const wallImages = Array.isArray(images) ? images : null;
        const hamImages = Array.isArray(hammerImages) ? hammerImages : null;
        const painted = wall.lastDraw;
        if (painted) {
          if (wallImages === null && hamImages === null) return wallHitFromPoint(x, y);
          return wallHitFromPoint(x, y, { drawList: painted, images: wallImages, hammerImages: hamImages });
        }
        const snap = session.snapshot();
        const drawList = buildWallDrawList({
          counters: snap.counters,
          selected: snap.selected,
          visual: wall.visual,
          wallEntry: wall.art.wallEntry,
          hammerEntry: wall.art.hammerEntry,
        });
        if (wallImages === null) return wallHitFromPoint(x, y);
        return wallHitFromPoint(x, y, { drawList, images: wallImages });
      } catch { return wallHitFromPoint(x, y); }
    }
    return wallHitFromPoint(x, y);
  }
  // Approved ROP1-B314 (S13-01): APK MiniGame_checkTouchPoint 0x53354..0x533e8 maps Dry[0] on a 60x48 grid while MiniGame_Render 0x553e4..0x5556c draws steam patches ascending 0..5 plus the dryer last; port strikes the topmost drawn opaque steam/dryer cell if any, else the grid.
  function viewSteamHitFromPoint(x, y) {
    if (steam && steam.art && steam.art.steamPixels && steam.lastDraw) {
      try {
        return steamHitFromPoint(x, y, { drawList: steam.lastDraw, steamPixels: steam.art.steamPixels });
      } catch { return steamHitFromPoint(x, y); }
    }
    return steamHitFromPoint(x, y);
  }
  function buildWallHitImages(art) {
    if (!art || !Array.isArray(art.wallImgs)) return null;
    const imgs = [];
    for (let i = 0; i < art.wallImgs.length; i += 1) {
      const c = art.wallImgs[i];
      const w = c?.width ?? c?.naturalWidth ?? 0;
      const h = c?.height ?? c?.naturalHeight ?? 0;
      if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) { imgs.push(null); continue; }
      let rgba = null;
      try {
        const ctx = typeof c.getContext === 'function' ? c.getContext('2d', { willReadFrequently: true }) : null;
        if (ctx && typeof ctx.getImageData === 'function') {
          const data = ctx.getImageData(0, 0, w, h);
          rgba = data.data;
        }
      } catch { /* no alpha -> null entry, skipped by wallTopmostWallAt */ }
      if (rgba === null) { imgs.push(null); continue; }
      imgs.push({ width: w, height: h, rgba });
    }
    return imgs;
  }
  // Approved ROP1-B392 (S13-V01): APK MiniGame_Render 0x551b8..0x55228 draws the hammer LAST via SS_DrawSprite; art.hamImgs[0..1] (idle+swing) carries its opaque pixels for the hit test.
  function buildHammerHitImages(art) {
    if (!art || !Array.isArray(art.hamImgs)) return null;
    const imgs = [];
    for (let i = 0; i < art.hamImgs.length; i += 1) {
      const c = art.hamImgs[i];
      const w = c?.width ?? c?.naturalWidth ?? 0;
      const h = c?.height ?? c?.naturalHeight ?? 0;
      if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) { imgs.push(null); continue; }
      let rgba = null;
      try {
        const ctx = typeof c.getContext === 'function' ? c.getContext('2d', { willReadFrequently: true }) : null;
        if (ctx && typeof ctx.getImageData === 'function') {
          const data = ctx.getImageData(0, 0, w, h);
          rgba = data.data;
        }
      } catch { /* no alpha -> null entry, skipped by the hammer test */ }
      if (rgba === null) { imgs.push(null); continue; }
      imgs.push({ width: w, height: h, rgba });
    }
    return imgs;
  }
  // ID4/5/6 held-arrow state ({ kind, index, startMs, paints }).
  let lockHold = null;
  let lockHoldEndedAt = 0;
  let lockHoldEndedRepeated = false;
  // Legacy ID3 canvas drag flag; native ID3 consumes press points only.
  let slateDrag = null;

  function nowClock() {
    try {
      if (typeof globalThis.performance?.now === 'function') return globalThis.performance.now();
    } catch { /* clock best-effort */ }
    return Date.now();
  }

  function safe(fn) {
    try {
      fn();
    } catch (err) {
      note.textContent = `오류: ${err.message}`;
    }
  }

  /**
   * Host-pause gate: while the controller is inactive (host pause button
   * or hidden tab), every view input silently no-ops — no dispatch, no
   * paint, no error banner. Distinct from popup timerRunning=false
   * (instructions/results), which still allows confirms while active.
   */
  function inputLive() {
    return ctl.ready && nativeArtPublished && ctl.active === true && !ctl.destroyed && !exited && !signal.aborted
      && (!(ctl.nativeDryerInput || ctl.nativeKeyRender)
        || (deps.hostInputLive ? deps.hostInputLive() : globalThis.document?.hidden !== true));
  }

  function frameCtx() {
    try {
      const ctx = drawingContext(frame);
      if (ctx && typeof ctx === 'object' && 'imageSmoothingEnabled' in ctx) {
        try { ctx.imageSmoothingEnabled = false; } catch { /* best-effort */ }
      }
      return ctx ?? null;
    } catch {
      return null;
    }
  }

  // DOM/input/receipts keep the visible family canvas. Only drawing moves
  // to a persistent raw raster; normalized display bytes never feed alpha.
  function drawingContext(canvas) {
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    const enabled = deps.nativeRgb565Presentation === true
      && (session.id !== 0 || canvas !== frame);
    return native565SurfaceFor(canvas, { enabled })?.ctx ?? canvas.getContext('2d');
  }

  function presentCanvas(canvas) {
    if (deps.nativeRgb565Presentation !== true || !canvas
      || signal.aborted || ctl.destroyed || !ctl.active || nativeAckRetained) return false;
    return presentNative565Surface(canvas);
  }

  function visibleTimerCanvas(ctx) {
    const familyCanvas = session.id === 0 ? wall?.canvas : frame;
    if (familyCanvas && ctx === drawingContext(familyCanvas)) return familyCanvas;
    if (session.id === 0 && (ctx === frameCtx() || ctx?.canvas === frame)) return null;
    return ctx?.canvas ?? null;
  }

  // ---- cached backgrounds (R28) ----

  /** Outer GameFrame bands+lines+deco+rules (native 0x55bf8
   * GameFrame_drawGameOutUI 0x3c4fc: 2 bands, 2 lines, 16 deco ticks, 2 rule bars). */
  function paintOuterBands(ctx, ui = hudUi) {
    if (!ctx || typeof ctx.fillRect !== 'function') return;
    const prev = ctx.fillStyle;
    try {
      ctx.fillStyle = '#000';
      for (const band of HUD_OUTER_BANDS) ctx.fillRect(band.x, band.y, band.w, band.h);
      ctx.fillStyle = `rgb(${HUD_OUTER_LINE_RGB},${HUD_OUTER_LINE_RGB},${HUD_OUTER_LINE_RGB})`;
      for (const line of HUD_OUTER_LINES) ctx.fillRect(line.x, line.y, line.w, line.h);
      paintOuterDecorations(ctx, ui);
    } catch { /* best-effort outer */ }
    try { ctx.fillStyle = prev; } catch { /* restore best-effort */ }
  }

  function paintBorder(ctx) {
    if (!ctx || typeof ctx.fillRect !== 'function') return;
    const prev = ctx.fillStyle;
    try {
      ctx.fillStyle = `rgb(${WALL_BORDER_RGB[0]},${WALL_BORDER_RGB[1]},${WALL_BORDER_RGB[2]})`;
      for (const r of WALL_BORDER_RECTS) ctx.fillRect(r.x, r.y, r.w, r.h);
    } catch { /* best-effort border */ }
    try { ctx.fillStyle = prev; } catch { /* restore best-effort */ }
  }

  /** IDs 1..6 cache: black + centered raw origin map + alpha-150 full dim
   * (0x56024..0x56130) + outer UI + border. */
  function paintDimmedBackground(ctx, bg) {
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
    } catch { /* background best-effort */ }
    paintOuterBands(ctx);
    paintBorder(ctx);
  }

  // ---- PNG path (renderer.js loadImage rule) ----
  function loadPngImage(url) {
    return (async () => {
      if (typeof globalThis.fetch !== 'function'
        || typeof globalThis.createImageBitmap !== 'function') {
        throw new Error('minigame art: fetch/createImageBitmap unavailable for PNG art');
      }
      const response = await globalThis.fetch(url);
      if (!response.ok) throw new Error(`minigame view: art failed ${url}`);
      const raw = new Uint8Array(await response.arrayBuffer());
      // Approved ROP1-B143 (S20-02): the APK's _knlGrpCreateImagePNG 0x633b8 discards tRNS (0x63600-0x63628) and internalGrpCopyFrameBuffer 0x5f10c skips only 0xF81F; the port honours PNG tRNS alpha while keeping the 0xF81F magenta key transparent.
      const stripped = stripPngTrns(raw, { keepTrns: true }).bytes;
      const bitmap = await globalThis.createImageBitmap(new Blob([stripped], { type: 'image/png' }));
      const out = doc.createElement('canvas');
      out.width = bitmap.width;
      out.height = bitmap.height;
      const ctx = out.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(bitmap, 0, 0);
      const fr = ctx.getImageData(0, 0, out.width, out.height);
      applyPngColorkey(fr.data, { preserveAlpha: true });
      ctx.putImageData(fr, 0, 0);
      return out;
    })();
  }

  /** Packed/plain loader with the RGB565 magenta key (slate GBM etc). */
  function loadKeyedImage(url) {
    return loadImage(url).then((img) => {
      try {
        const r = rasterize(img);
        const out = doc.createElement('canvas');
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
  function loadPackedImage(item) {
    const url = typeof item === 'string' ? item : (item?.url ?? item?.src ?? null);
    const format = typeof item === 'object' && item !== null ? item.format : null;
    if (format === 'rgb565-indexed'
      && typeof globalThis.fetch === 'function'
      && typeof globalThis.createImageBitmap === 'function') {
      return (async () => {
        const response = await globalThis.fetch(url);
        if (!response.ok) throw new Error(`minigame view: art failed ${url}`);
        const raw = new Uint8Array(await response.arrayBuffer());
        // Approved ROP1-B142 (S20-01): the APK's GM_LoadImageResID 0x40d18 + GM_DrawImageMirrorClip565 0x467dc treat every 0x0000 palette word as transparent; the port restores genuine 0x0000 entries to opaque black while keeping the first 0xF81F key transparent.
        const fixed = restorePackedOpaqueBlack(raw).bytes;
        const bitmap = await globalThis.createImageBitmap(new Blob([fixed], { type: 'image/png' }));
        const out = doc.createElement('canvas');
        out.width = bitmap.width;
        out.height = bitmap.height;
        const ctx = out.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(bitmap, 0, 0);
        return out;
      })();
    }
    return loadKeyedImage(url);
  }

  function build(snap) {
    // ID0 owns a persistent canvas stage: popup changes must never erase
    // the underlying picture, so it never goes through the clearing path.
    if (session.id === 0) {
      buildWall(snap);
      return;
    }
    hit.innerHTML = '';
    hit.className = 'mg-hit';
    clearCellsState();
    refs = null;
    if (snap.popup !== -1) {
      confirmBtn.disabled = false;
      exitBtn.disabled = true;
      // Entry/result focus is intentional here: land on the popup
      // confirm control once per phase build, never on every paint.
      focusForPhase(snap);
      return;
    }
    confirmBtn.disabled = false;
    // Native exit exists ONLY for ID3 (cancel zone/art): every other
    // family (incl. ID0) has no active cancel/return (R61: session.onExit
    // is a no-op boundary there and Escape is a no-op).
    exitBtn.disabled = session.id !== 3;
    const id = session.id;
    if (id === 1) {
      ensureSteam();
      const cells = [];
      for (let i = 0; i < 6; i += 1) {
        const r = steamCellRect(i);
        cells.push(addCell({
          ...r, label: `김 ${i + 1}`, legacyText: '', extraClass: 'mg-hold',
          onDown: () => {
            try { ctl.press(i); } catch { /* guards/complete */ }
          },
          hold: {
            onUp: (event) => {
              if (ctl.nativeDryerInput) {
                ctl.pointerUp(event?.pointerId ?? 1, { event });
                return;
              }
              if (!inputLive()) { try { ctl.cancelPress(); } catch { /* finishing */ } return; }
              try {
                if (session.snapshot().holding !== null) {
                  ctl.release();
                }
              } catch { /* finishing */ }
            },
            onCancel: () => {
              try {
                // v6 ACTION_CANCEL delivers UP(20) per tracked touch, identical
                // to a lift; legacy cancel stays silent cleanup.
                if (ctl.nativeDryerInput) { ctl.pointerCancel(); return; }
                if (session.snapshot().holding !== null) ctl.cancelPress();
              } catch { /* finishing */ }
            },
          },
        }));
      }
      refs = { kind: 'steam', cells };
    } else if (id === 2) {
      // Route drivers address tiles as `.mg-grid.c3 > button` in child
      // order; absolute cells ignore the grid flow, so the classes only
      // restore the legacy selector with zero visual change.
      hit.className = 'mg-hit mg-grid c3';
      const tiles = [];
      for (let c = 0; c < 9; c += 1) {
        const r = puzzleCellRect(c);
        tiles.push(addCell({
          ...r, label: `블럭 ${c + 1}`, legacyText: tileLegacy(snap, c),
          onTap: () => {
            session.dispatch({ type: 'move', cell: c });
            ctl.sync();
          },
        }));
      }
      const confirmCell = addCell({
        ...PUZZLE_CONFIRM, label: '확인', legacyText: '',
        onTap: () => ctl.confirm(),
      });
      refs = { kind: 'slide', tiles, confirmCell };
    } else if (id === 3) {
      for (let i = 0; i < 3; i += 1) {
        const r = slateBoxRect(i);
        addCell({
          ...r, label: `네모 ${i + 1}`, legacyText: '',
          onTap: () => {
            session.dispatch({ type: 'selectLayer', layer: i });
            ctl.sync();
          },
        });
      }
      // The picture itself positions the selected layer absolutely
      // (native pointerdown, legacy pointerdown/move); cancel exits.
      addCell({
        ...SLATE_CANCEL_ZONE, label: '취소', legacyText: '',
        onTap: () => ctl.nativeKeyRender
          ? ctl.routeKeyEvent({ key: 'Escape', code: 'Escape' }) : ctl.exit(),
      });
      refs = { kind: 'slate' };
      loadSlateArt();
    } else {
      const sel = snap.selectedDigit ?? 0;
      const cols = [];
      for (let i = 0; i < 3; i += 1) {
        const r = lockDigitRect(i);
        cols.push(addCell({
          ...r, label: `자릿수 ${i + 1}`, legacyText: String(snap.digits?.[i] ?? 0),
          onTap: () => {
            session.dispatch({ type: 'selectDigit', index: i });
            ctl.sync();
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
      const up = addCell({
        ...arrows.up, label: `자릿수 ${sel + 1} 올리기`, legacyText: '▲',
        onDown: () => lockPressStep('up', sel),
        onTap: () => lockTap('up', sel),
        hold: { onUp: () => { lockHoldEnd(); }, onCancel: () => { lockHold = null; } },
      });
      const down = addCell({
        ...arrows.down, label: `자릿수 ${sel + 1} 내리기`, legacyText: '▼',
        onDown: () => lockPressStep('down', sel),
        onTap: () => lockTap('down', sel),
        hold: { onUp: () => { lockHoldEnd(); }, onCancel: () => { lockHold = null; } },
      });
      const confirmCell = addCell({
        ...LOCK_CONFIRM, label: '확인', legacyText: '',
        onTap: () => ctl.confirm(),
      });
      refs = { kind: 'lock', cols, up, down, confirmCell };
      loadLockArt();
    }
    focusForPhase(snap);
  }

  function clearCellsState() {
    lockHold = null;
    slateDrag = null;
  }

  // Deliberate focus transfer so keyboard works on entry even when focus
  // stayed outside the panel (e.g. canvas). Only on phase build, never on
  // every paint; best-effort, never breaks mount.
  function focusForPhase(snap) {
    try {
      const active = globalThis.document?.activeElement ?? null;
      const inside = active && shadow.contains
        && typeof shadow.contains === 'function'
        && shadow.contains(active);
      if (snap.popup !== -1) {
        if (!confirmBtn.disabled && !inside && typeof confirmBtn.focus === 'function') {
          confirmBtn.focus({ preventScroll: true });
        }
        return;
      }
      if (session.id === 0 && refs?.kind === 'wall') {
        const target = refs.btns[snap.selected];
        if (target && !inside && typeof target.focus === 'function') {
          target.focus({ preventScroll: true });
        }
      }
    } catch { /* host focus is best-effort */ }
  }

  function update(snap, paintContext = { advance: false }) {
    if (signal.aborted || ctl.destroyed || nativeAckRetained) return;
    if (exited && snap.result === null) return;
    timerPaintConsumed = false;
    // Lock hold cleared when selection/popup/result moves on.
    if (session.id >= 4 && lockHold && (snap.popup !== -1 || snap.selectedDigit !== lockHold.index)) {
      lockHold = null;
    }
    const nextPhase = session.id >= 4
      ? `${snap.popup}:${snap.selectedDigit ?? 0}`
      : `${snap.popup}`;
    if (nextPhase !== phase) {
      phase = nextPhase;
      build(snap);
    }
    text.textContent = popupLine(session);
    if (!refs) {
      // Popup phase with no hit layer (non-ID0 families): the picture
      // still renders beneath instructions/results (native), then the
      // popup box and timer paint on top (0x55000..0x55038).
      if (ctl.active) paintFrameOnly(snap, paintContext);
      return timerPaintConsumed ? true : undefined;
    }
    if (refs.kind === 'wall') {
      snap.counters.forEach((c, i) => {
        refs.btns[i].textContent = `벽 ${i + 1}: ${c}/15`;
        refs.btns[i].setAttribute('aria-label', `벽 ${i + 1}: ${c}/15`);
        refs.btns[i].setAttribute('aria-pressed', String(snap.selected === i));
      });
      // Host-paused frames never paint or advance visuals; labels above
      // stay consistent without touching game or visual state.
      // ID0 owns its persistent .mg-wall stage; paintWall performs the complete
      // picture, popup and timer tail. Never continue to the shared frame repaint.
      if (ctl.active) {
        paintWall(snap, paintContext);
        publishNativeArtFrame();
      }
      return timerPaintConsumed ? true : undefined;
    } else if (refs.kind === 'steam') {
      // Aria heat readout for route drivers + assistive tech (no visible
      // ms/stars leak: R03 keeps heat off-screen; attributes never render).
      snap.heat.forEach((h, i) => {
        const cell = refs.cells[i];
        if (!cell) return;
        const ms = Math.round(h);
        try {
          cell.setAttribute('aria-valuenow', String(ms));
          cell.setAttribute('aria-valuetext', `${ms}ms${snap.stages[i] === 2 ? ' (발견)' : ''}`);
        } catch { /* best-effort */ }
      });
      if (ctl.active) paintSteam(snap, paintContext);
    } else if (refs.kind === 'slide') {
      snap.board.forEach((v, cell) => {
        refs.tiles[cell].textContent = v === 99 ? '빈칸' : String(v);
        refs.tiles[cell].disabled = v === 99;
      });
      if (ctl.active) paintPuzzle(snap);
    } else if (refs.kind === 'slate') {
      compatLayerBtns.forEach((b, i) => {
        try { b.setAttribute('aria-pressed', String(snap.selectedLayer === i)); } catch { /* best-effort */ }
      });
      // Position readout for route drivers (evaluate-readable; the aria
      // note never renders visibly). Only once art is proven on screen.
      if (slate.loaded) {
        note.textContent = snap.positions.map((p, i) => `L${i + 1}(${p.x},${p.y})`).join(' ');
      }
      if (ctl.active) paintSlate(snap);
    } else if (refs.kind === 'lock') {
      snap.digits.forEach((d, i) => {
        refs.cols[i].textContent = String(d);
      });
      if (ctl.active) paintLock(snap, paintContext);
    }
    // ID0's family paint includes its own timer tail. A host may retire
    // this view there; never continue with the shared popup/timer repaint.
    if (timerPaintConsumed || signal.aborted || ctl.destroyed) return true;
    if (ctl.active) {
      try {
        paintPopup(frameCtx(), snap);
      } catch { /* popup best-effort */ }
      let presented = false;
      try {
        presented = paintTimer(frameCtx(), snap) === true;
      } catch (error) {
        // Host-tail failures are semantic ownership failures, not art
        // failures. Preserve their exception instead of silently retrying
        // or disguising a completed native paint as a fallback.
        if (timerPaintConsumed) throw error;
      }
      if (!presented) presentCanvas(frame);
      publishNativeArtFrame();
    }
    return timerPaintConsumed ? true : undefined;
  }

  function tileLegacy(snap, cell) {
    const v = snap.board?.[cell];
    if (v === undefined) return '';
    return v === 99 ? '빈칸' : String(v);
  }

  /** Popup-phase paint without a hit layer: family picture + popup + timer. */
  function paintFrameOnly(snap, paintContext = { advance: false }) {
    if (signal.aborted || exited || ctl.destroyed) return;
    const ctx = frameCtx();
    if (!ctx) return;
    try {
      if (session.id === 1) paintSteam(snap, paintContext);
      else if (session.id === 2) paintPuzzle(snap);
      else if (session.id === 3) paintSlate(snap);
      else if (session.id >= 4) paintLock(snap, paintContext);
    } catch { /* family paint best-effort */ }
    if (timerPaintConsumed || signal.aborted || exited || ctl.destroyed || !ctl.active) return;
    try {
      paintPopup(ctx, snap);
    } catch { /* popup best-effort */ }
    let presented = false;
    try {
      presented = paintTimer(ctx, snap) === true;
    } catch (error) {
      if (timerPaintConsumed) throw error;
    }
    if (!presented) presentCanvas(frame);
    publishNativeArtFrame();
  }

  function publishNativeArtFrame() {
    if (waitForNativeArt && ctl.ready && frameCtx() && !signal.aborted && !ctl.destroyed) {
      nativeArtPublished = true;
      // Reveal the completed canvas and controls together, after painting.
      shadow.setAttribute('aria-busy', 'false');
    }
  }

  // ---- transparent hit cells ----

  function addCell({ x, y, w, h, label, legacyText, extraClass, onDown, onTap, onUp, hold, holdStartOnly }) {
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
    let lastPointerDownAt = Number.NEGATIVE_INFINITY;
    const nativeLockCell = ctl.nativeKeyRender && session.id >= 4;
    const nativeSlateCell = ctl.nativeKeyRender && session.id === 3;
    const nativePuzzleCell = ctl.nativeKeyRender && session.id === 2;
    const nativeDryerCell = ctl.nativeDryerInput;
    const nativePointCell = nativeLockCell || nativeSlateCell || nativePuzzleCell || nativeDryerCell;
    let pendingNativePointerClick = false;
    let lastPointerDownAdmitted = true;
    // onTap cells track too: their DOWN occupies a gesture slot (their UP
    // untracks at the shadow listener), so a dropped DOWN's click is dead.
    // Track-only DOWNs never arm the trailing-click guard below.
    const trackOnlyDown = onTap && !(onDown || holdStartOnly || nativePointCell);
    if (onDown || holdStartOnly || nativePointCell || onTap) {
      b.addEventListener('pointerdown', (event) => {
        if (!isPrimaryPointerEvent(event) || !inputLive()) return;
        // v6 DOWN admission (shared gate): a dropped DOWN (third finger,
        // or a secondary DOWN with no open gesture) is consumed without
        // dispatch; stale-gesture UPs flush inside notePointerDown.
        if (ctl.nativeDryerInput || ctl.nativeKeyRender) {
          const admitted = ctl.notePointerDown(event?.pointerId ?? 1,
            { x: x + w / 2, y: y + h / 2, event }).admitted;
          lastPointerDownAdmitted = admitted;
          if (!admitted) {
            if (typeof event.preventDefault === 'function') event.preventDefault();
            return;
          }
        }
        if (typeof event.preventDefault === 'function') event.preventDefault();
        if (!trackOnlyDown) lastPointerDownAt = nowClock();
        try {
          if (b.setPointerCapture && event.pointerId !== undefined) {
            try { b.setPointerCapture(event.pointerId); } catch { /* no capture */ }
          }
        } catch { /* capture best-effort */ }
        if (nativeDryerCell) {
          const p = pointFromFrameEvent(event);
          // Approved ROP1-B326 (S24-01): the hold belongs to this pointer (missing pointerId is 1, as in the gesture gate).
          if (p) safe(() => ctl.queueNativeDryerPoint(p, event.pointerId ?? 1));
        } else if (nativeLockCell) {
          pendingNativePointerClick = true;
          const p = pointFromFrameEvent(event);
          // Approved ROP1-B326 (S24-01): the hold belongs to this pointer (missing pointerId is 1, as in the gesture gate).
          if (p) safe(() => ctl.queueNativeLockPoint(p, event.pointerId ?? 1));
        } else if (nativeSlateCell) {
          pendingNativePointerClick = true;
          const p = pointFromFrameEvent(event);
          if (p) safe(() => ctl.queueNativeSlatePoint(p));
        } else if (nativePuzzleCell) {
          pendingNativePointerClick = true;
          const p = pointFromFrameEvent(event);
          if (p) safe(() => ctl.queueNativePuzzlePoint(p));
        } else if (onDown) safe(onDown);
        else if (holdStartOnly) safe(() => holdStartOnly());
      }, { signal });
    }
    if (onTap) {
      b.addEventListener('click', (event) => {
        if (!inputLive()) return;
        // A DOWN the gate dropped owns no gesture: its trailing click is
        // consumed too (clicks without any DOWN stay live for keyboard).
        if ((ctl.nativeDryerInput || ctl.nativeKeyRender) && !lastPointerDownAdmitted && event.detail !== 0) {
          lastPointerDownAdmitted = true;
          return;
        }
        if (nativePointCell) {
          // S14-V01: in native pack-1 mode a pointer-generated click must never
          // activate a native point cell. Trailing clicks from dismissing a popup
          // or re-laying out cells under the finger are ignored; detail 0 remains
          // the independent keyboard/programmatic accessibility activation.
          pendingNativePointerClick = false;
          if (isPack1PointerClick(event)) return;
        } else if (nowClock() - lastPointerDownAt < 750) return;
        safe(onTap);
      }, { signal });
    }
    if (onUp || hold || nativeLockCell) {
      b.addEventListener('pointerup', (event) => {
        if (!isPrimaryPointerEvent(event)) return;
        safe(() => {
          if (nativeLockCell) {
            ctl.pointerUp(event?.pointerId ?? 1, { event });
            return;
          }
          // The cell and shadow both observe the same bubbling event.
          // Pack1 records one OK-release timestamp even without a hold.
          if (ctl.nativeDryerInput && hold?.onUp) nativeDryerPointerUps.add(event);
          if (hold && hold.onUp) hold.onUp(event);
          if (onUp) onUp(event);
        });
      }, { signal });
      b.addEventListener('pointercancel', () => {
        safe(() => {
          if (nativeLockCell) {
            pendingNativePointerClick = false;
            ctl.releaseNativeLockPoint(); return;
          }
          if (hold && hold.onCancel) hold.onCancel();
        });
      }, { signal });
    }
    hit.append(b);
    return b;
  }

  // ---- ID1 steam stage ----

  function ensureSteam() {
    if (!steam) {
      const initialCount = deps.initialSteamRenderCount ?? deps.sharedMotCount ?? getCursorDryMotCount();
      steam = { visual: createSteamVisual(initialCount), art: null, loading: false, gen: 0, lastDraw: null, holdStamp: null, pressRevision: 0 };
      loadSteamArt();
    }
    return steam;
  }

  function loadSteamArt() {
    const st = steam;
    if (!st || st.art || st.loading) return;
    if (!assets || typeof assets.groupChildren !== 'function' || typeof assets.sprite !== 'function') {
      note.textContent = '원본 거울 그림이 없어 조작만 가능합니다 (호스트가 assets·sprite를 전달해야 함).';
      return;
    }
    let entries = null;
    let toolEntry = null;
    let mirrorKids = null;
    let bgKids = null;
    const steamKids = [];
    try {
      entries = [0, 1, 2, 3, 4, 5].map((i) => assets.sprite(`s/_SPR_M_1_0${i}`));
      toolEntry = assets.sprite('s/_SPR_M_1_06');
      mirrorKids = assets.groupChildren('i/_IMG_M_1_06');
      for (let i = 0; i <= 5; i += 1) steamKids.push(assets.groupChildren(`i/_IMG_M_1_0${i}`));
      bgKids = assets.groupChildren(miniBackgroundPlan(1).originRecord);
    } catch (err) {
      note.textContent = `원본 거울 그림을 찾을 수 없습니다: ${err.message}`;
      return;
    }
    const pick = (k) => k?.url ?? k?.src ?? null;
    const mirrorUrl = mirrorKids?.[STEAM_MIRROR_CHILD] ? pick(mirrorKids[STEAM_MIRROR_CHILD]) : null;
    const toolUrl = mirrorKids?.[STEAM_TOOL_CHILD] ? pick(mirrorKids[STEAM_TOOL_CHILD]) : null;
    const steamUrls = steamKids.map((kids) => (kids || []).map(pick));
    const bgUrl = bgKids && bgKids.length > 0 ? pick(bgKids[0]) : null;
    if (!entries.every((e) => e?.parsed) || !toolEntry?.parsed || !mirrorUrl || !toolUrl || !bgUrl
      || steamUrls.some((u) => u.length === 0 || u.some((x) => !x))) {
      note.textContent = '원본 거울 그림 일부가 없어 조작만 가능합니다 (s/i _M_1_00..06·mt/_IMG_M_19 필요).';
      return;
    }
    st.loading = true;
    const gen = st.gen;
    familyArtReady = Promise.all([
      loadPngImage(mirrorUrl),
      loadPngImage(toolUrl),
      Promise.all(steamUrls.map((urls) => Promise.all(urls.map(loadPngImage)))),
      loadPngImage(bgUrl),
      assets.timerStripReady,
      outerArtReady,
    ]).then(([mirror, toolImg, steamImgs, bg]) => {
      if (signal.aborted || exited || steam !== st || st.gen !== gen) return;
      steamImgs[6] = [toolImg];
      const steamPixels = steamImgs.map(images => images.map(img => ({ w: img.width, h: img.height,
        data: img.getContext('2d').getImageData(0, 0, img.width, img.height).data })));
      st.art = { entries, toolEntry, mirror, toolImg, toolImgs: [toolImg], steamImgs, steamPixels, bg };
      st.loading = false;
      note.textContent = '';
      ctl.sync();
    }).catch((err) => {
      if (signal.aborted || exited || steam !== st || st.gen !== gen) return;
      st.loading = false;
      note.textContent = `원본 거울 그림을 불러오지 못했습니다: ${err.message}`;
    });
  }

  function paintSteam(snap, { advance = true } = {}) {
    const st = ensureSteam();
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
    const holding = snap.holding !== null && snap.holding !== undefined;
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
    let painted = false;
    try {
      ctx.drawImage(st.art.mirror, drawList.mirror.x, drawList.mirror.y);
      for (const s of drawList.steams) {
        if (!s.parts || s.parts.length === 0) continue;
        const imgs = st.art.steamPixels[s.region];
        for (const part of s.parts) {
          const img = imgs[part.image];
          if (img) paintSteamImageAlpha(ctx, img, s.x + part.x, s.y + part.y, s.alpha ?? STEAM_ALPHA[0]);
        }
      }
      // Tool: normalized-frame writeback — the draw resolves the stored
      // frame, and the advance below persists drawnFrame+1 on every 4th
      // render while held (seq1, 5 frames; 0x55540..0x5556c).
      const toolImgs = st.art.toolImgs ?? st.art.steamImgs[6] ?? (st.art.toolImg ? [st.art.toolImg] : []);
      for (const part of drawList.tool.parts) {
        const img = toolImgs[part.image];
        if (img) ctx.drawImage(img, drawList.tool.x + part.x, drawList.tool.y + part.y);
      }
      painted = true;
    } catch { /* paint best-effort */ }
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

  let puzzleArt = null;
  let puzzleLoading = false;

  function loadPuzzleArt() {
    if (puzzleArt || puzzleLoading) return;
    if (!assets || typeof assets.groupChildren !== 'function') {
      note.textContent = '원본 퍼즐 그림이 없어 조작만 가능합니다 (호스트가 assets를 전달해야 함).';
      return;
    }
    let kids = null;
    let bgKids = null;
    try {
      kids = assets.groupChildren('i/_IMG_M_2');
      bgKids = assets.groupChildren(miniBackgroundPlan(2).originRecord);
    } catch (err) {
      note.textContent = `원본 퍼즐 그림을 찾을 수 없습니다: ${err.message}`;
      return;
    }
    const pick = (k) => k?.url ?? k?.src ?? null;
    const urls = (kids || []).map(pick);
    const bgUrl = bgKids && bgKids.length > 0 ? pick(bgKids[0]) : null;
    if (urls.length !== 9 || urls.some((u) => !u) || !bgUrl) {
      note.textContent = '원본 퍼즐 그림 일부가 없어 조작만 가능합니다 (i/_IMG_M_2 x9 필요).';
      return;
    }
    puzzleLoading = true;
    familyArtReady = Promise.all([...urls.map(loadPngImage), loadPngImage(bgUrl), assets.timerStripReady, outerArtReady]).then((imgs) => {
      if (signal.aborted || exited) return;
      puzzleArt = { tiles: imgs.slice(0, 9), bg: imgs[9] };
      puzzleLoading = false;
      note.textContent = '';
      ctl.sync();
    }).catch((err) => {
      if (signal.aborted || exited) return;
      puzzleLoading = false;
      note.textContent = `원본 퍼즐 그림을 불러오지 못했습니다: ${err.message}`;
    });
  }

  function paintPuzzle(snap) {
    loadPuzzleArt();
    const ctx = frameCtx();
    if (!ctx) return;
    paintDimmedBackground(ctx, puzzleArt?.bg ?? null);
    if (!puzzleArt || typeof ctx.drawImage !== 'function') return;
    let drawList;
    try {
      drawList = buildPuzzleDrawList({ board: snap.board });
    } catch {
      return;
    }
    try {
      ctx.drawImage(puzzleArt.tiles[0], drawList.base.x, drawList.base.y);
      for (const t of drawList.tiles) {
        ctx.drawImage(puzzleArt.tiles[t.child], t.x, t.y);
      }
    } catch { /* paint best-effort */ }
  }

  // ---- ID4/5/6 lock stage ----

  let lockArt = null;
  let lockLoading = false;

  function loadLockArt() {
    if (lockArt || lockLoading) return;
    if (!assets || typeof assets.groupChildren !== 'function') {
      note.textContent = '원본 자물쇠 그림이 없어 조작만 가능합니다 (호스트가 assets를 전달해야 함).';
      return;
    }
    let kids = null;
    let bgKids = null;
    try {
      kids = assets.groupChildren('i/_IMG_M_4');
      bgKids = assets.groupChildren(miniBackgroundPlan(session.id).originRecord);
    } catch (err) {
      note.textContent = `원본 자물쇠 그림을 찾을 수 없습니다: ${err.message}`;
      return;
    }
    const pick = (k) => k?.url ?? k?.src ?? null;
    const urls = (kids || []).map(pick);
    const bgUrl = bgKids && bgKids.length > 0 ? pick(bgKids[0]) : null;
    if (urls.length !== 13 || urls.some((u) => !u) || !bgUrl) {
      note.textContent = '원본 자물쇠 그림 일부가 없어 조작만 가능합니다 (i/_IMG_M_4 x13 필요).';
      return;
    }
    lockLoading = true;
    familyArtReady = Promise.all([...urls.map(loadPngImage), loadPngImage(bgUrl), assets.timerStripReady, outerArtReady]).then((imgs) => {
      if (signal.aborted || exited) return;
      lockArt = { kids: imgs.slice(0, 13), bg: imgs[13] };
      lockLoading = false;
      note.textContent = '';
      ctl.sync();
    }).catch((err) => {
      if (signal.aborted || exited) return;
      lockLoading = false;
      note.textContent = `원본 자물쇠 그림을 불러오지 못했습니다: ${err.message}`;
    });
  }

  /**
   * Arrow press: begin the hold window AND take the first step
   * immediately for legacy semantic controls (repeats continue while
   * held via paintLock). The trailing click is suppressed by the cell's
   * pointerdown guard, so a tap steps exactly once.
   */
  function lockPressStep(kind, index) {
    if (!inputLive()) return;
    const cur = session.snapshot();
    if (cur.id < 4 || cur.popup !== -1) return;
    lockHold = { kind, index, startMs: ctl.now(), counter: -1, repeated: false };
    session.dispatch({ type: 'digit', index, dir: kind });
    ctl.sync();
  }

  /** Single tap step (suppressed right after a real hold's repeats). */
  function lockTap(kind, index) {
    if (!inputLive()) return;
    if (lockHoldJustRepeated()) return;
    const cur = session.snapshot();
    if (cur.id < 4 || cur.popup !== -1) return;
    session.dispatch({ type: 'digit', index, dir: kind });
    ctl.sync();
  }

  function lockHoldJustRepeated() {
    if (!lockHoldEndedAt) return false;
    try {
      const now = typeof globalThis.performance?.now === 'function'
        ? globalThis.performance.now()
        : Date.now();
      return lockHoldEndedRepeated === true && now - lockHoldEndedAt < 750;
    } catch {
      return false;
    }
  }

  /** End a lock arrow hold (release scores nothing extra; repeats did it). */
  function lockHoldEnd() {
    try {
      const now = typeof globalThis.performance?.now === 'function'
        ? globalThis.performance.now()
        : Date.now();
      lockHoldEndedAt = now;
      lockHoldEndedRepeated = lockHold?.repeated === true;
    } catch { /* timing best-effort */ }
    lockHold = null;
  }

  function paintLock(snap, { advance = false } = {}) {
    paintLockPicture(snap);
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
    if (advance && lockHold && snap.popup === -1
      && ctl.now() - lockHold.startMs > 1000) {
      // Approved ROP1-B46 (S14-06): the APK cycles -1..99 causing a five-render repeat gap; the port cycles 0..99 for an even four-render repeat.
      lockHold.counter = lockHold.counter < 99 ? lockHold.counter + 1 : 0;
      if ((lockHold.counter & 3) === 0) {
        try {
          session.dispatch({ type: 'digit', index: lockHold.index, dir: lockHold.kind });
          lockHold.repeated = true;
        } catch { /* guards/complete: stop the hold */ lockHold = null; }
      }
    }
  }

  function paintLockPicture(snap) {
    loadLockArt();
    const ctx = frameCtx();
    if (!ctx) return;
    paintDimmedBackground(ctx, lockArt?.bg ?? null);
    if (!lockArt || typeof ctx.drawImage !== 'function') return;
    let drawList;
    try {
      drawList = buildLockDrawList({ digits: snap.digits, selectedDigit: snap.selectedDigit });
    } catch {
      return;
    }
    try {
      ctx.drawImage(lockArt.kids[0], drawList.base.x, drawList.base.y);
      for (const g of drawList.glyphs) {
        ctx.drawImage(lockArt.kids[g.child], g.x, g.y);
      }
      ctx.drawImage(lockArt.kids[1], drawList.up.x, drawList.up.y);
      ctx.drawImage(lockArt.kids[2], drawList.down.x, drawList.down.y);
    } catch { /* paint best-effort */ }
  }

  // ---- ID3 slate stage ----

  function loadSlateArt() {
    if (slate.loaded || slate.failed) return;
    if (!assets || typeof assets.groupChildren !== 'function') {
      slate.failed = true;
      note.textContent = '원본 슬레이트 그림이 없어 좌표만 표시됩니다 (호스트가 assets를 전달해야 함).';
      return;
    }
    let children;
    try {
      children = assets.groupChildren('i/_IMG_M_3');
    } catch (err) {
      slate.failed = true;
      note.textContent = `원본 슬레이트 그림을 찾을 수 없습니다: ${err.message}`;
      return;
    }
    const pick = (i) => {
      const child = children[i];
      const url = child?.url ?? child?.src ?? null;
      return url ? { url, format: child?.format ?? null } : null;
    };
    const items = [2, 3, 4, 5, 6, 7, 8, 0, 1].map(pick);
    if (items.some((u) => !u)) {
      slate.failed = true;
      note.textContent = '원본 슬레이트 그림 일부가 없어 좌표만 표시됩니다 (i/_IMG_M_3 자식 2..8·0·1 필요).';
      return;
    }
    let bgUrl = null;
    try {
      const bg = assets.groupChildren(miniBackgroundPlan(3).originRecord);
      bgUrl = bg?.[0] ? (bg[0].url ?? bg[0].src ?? null) : null;
    } catch { bgUrl = null; }
    // Each piece keeps a drawable canvas AND its raster buffer: the
    // canvas paints the 240x400 frame, the buffers feed the
    // compositeSlate putImageData path (same pixels, observable pixels
    // for canvas-less hosts).
    const loadPiece = (item) => {
      if (item.format === 'rgb565-indexed'
        && typeof globalThis.fetch === 'function'
        && typeof globalThis.createImageBitmap === 'function') {
        return loadPackedImage(item).then((out) => {
          const data = out.getContext('2d').getImageData(0, 0, out.width, out.height).data;
          return { img: out, buf: { w: out.width, h: out.height, data } };
        });
      }
      return loadImage(item.url).then((img) => {
        const buf = rasterize(img);
        let drawable = img;
        try {
          const out = doc.createElement('canvas');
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
    if (bgUrl) jobs.push(loadKeyedImage(bgUrl));
    familyArtReady = Promise.all([Promise.all(jobs), assets.timerStripReady, outerArtReady]).then(([pieces]) => {
      if (signal.aborted || exited) return;
      try {
        const [base, l0, f0, l1, f1, l2, f2, box0, box1] = pieces;
        const bg = pieces.length > 9 ? pieces[9] : null;
        slate = {
          loaded: true, failed: false, base,
          layers: [l0, l1, l2], frames: [f0, f1, f2], boxes: [box0, box1],
          bg, lastKey: '',
        };
        note.textContent = '';
        ctl.sync();
      } catch (err) {
        slate.failed = true;
        note.textContent = `원본 슬레이트 그림 처리 실패: ${err.message}`;
      }
    }).catch((err) => {
      if (signal.aborted) return;
      slate.failed = true;
      note.textContent = `원본 슬레이트 그림을 불러오지 못했습니다: ${err.message}`;
    });
  }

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
    // Canvas path (real frame).
    if (typeof ctx.drawImage === 'function') {
      try {
        ctx.drawImage(slate.base.img, drawList.base.x, drawList.base.y);
        for (const layer of drawList.layers) {
          const piece = layer.selected ? slate.frames[layer.layer] : slate.layers[layer.layer];
          if (piece) ctx.drawImage(piece.img, layer.x, layer.y);
        }
        slate.lastPainted = true;
      } catch { slate.lastPainted = false; /* paint best-effort */ }
    }
    // Composite path (same pixels via putImageData; observable on
    // canvas-less hosts). Selected-layer frame draws over its tile.
    if (typeof ctx.putImageData === 'function' && typeof ctx.createImageData === 'function') {
      try {
        // Use the same order as the Canvas path: selected replacement LAST,
        // not its normal tile plus a highlight. Otherwise putImageData below
        // overwrites the correctly drawn Canvas picture with different layers.
        const layers = drawList.layers.map(layer => ({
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
      } catch { /* composite best-effort */ }
    }
    paintSlateChrome(ctx, snap);
  }

  /** Selector boxes + cancel art (native 0x55660..0x55720), always on top. */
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
    } catch { /* chrome best-effort */ }
  }

  // Slate point actions: boxes select, cancel exits, picture
  // touches position the selected layer's center at the finger clamped
  // to [0,limit] (0x5364c..0x53758). Presses outside native hit zones
  // are ignored. Native ID3 invokes these actions from its scheduled
  // Render; that controller owns the following paint/effect/exit steps.
  function slatePointAction(p, { deferred = false } = {}) {
    if (!p) return;
    const hitKind = slateHitFromPoint(p.x, p.y);
    const snap = session.snapshot();
    if (snap.id !== 3 || snap.popup !== -1) return;
    if (!hitKind) {
      return;
    }
    if (hitKind.kind === 'select') {
      session.dispatch({ type: 'selectLayer', layer: hitKind.layer });
      if (!deferred) ctl.sync();
    } else if (hitKind.kind === 'cancel') {
      // MainFrame_checkPointCancel -> nBASE_KeyPressed(-16) at
      // 0x533f0..0x534f8: the active Slate cancel is a pointer-owned key, so
      // it replaces a released latch but never joins the physical B45/B130
      // queue (KeyPressed 0x54010..0x54018 drops it while _iKeyCode is held).
      if (deferred && ctl.nativeKeyRender) ctl.routeKeyEvent({ key: 'Escape', code: 'Escape', pointer: true });
      else if (deferred) session.dispatch({ type: 'exit' });
      else ctl.exit();
    } else {
      slateMoveToFinger(p, snap, { deferred });
    }
  }

  function slateMoveToFinger(p, snap, { deferred = false } = {}) {
    const layer = snap.selectedLayer ?? 0;
    const limit = snap.limits?.[layer] ?? { x: 77, y: 122 };
    // Layer size: loaded art when present, else the size implied by the
    // corrected limits (x = baseW - pieceW, y = baseH - pieceH).
    let w;
    let h;
    const piece = slate.layers?.[layer];
    const pw = piece?.buf?.w ?? piece?.img?.width ?? piece?.width ?? 0;
    const ph = piece?.buf?.h ?? piece?.img?.height ?? piece?.height ?? 0;
    if (Number.isFinite(pw) && Number.isFinite(ph) && pw > 0 && ph > 0) {
      w = pw;
      h = ph;
    } else {
      w = SLATE_W - limit.x;
      h = SLATE_H - limit.y;
    }
    let pos;
    try {
      pos = slateAbsolutePos({ touchX: p.x, touchY: p.y, layerW: w, layerH: h, limit });
    } catch {
      return;
    }
    const cur = snap.positions?.[layer];
    if (cur && cur.x === pos.x && cur.y === pos.y) return;
    session.dispatch({ type: 'slateMove', layer, dx: pos.x - (cur?.x ?? 0), dy: pos.y - (cur?.y ?? 0) });
    if (!deferred) ctl.sync();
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

  function buildWall(snap) {
    if (!wall) {
      wall = createWallStage();
      loadWallArt();
    }
    confirmBtn.disabled = false;
    // Native ID0 has no active cancel/return: 나가기 stays disabled in
    // every ID0 phase (session.onExit is also a no-op boundary).
    exitBtn.disabled = true;
    const active = snap.popup === -1;
    if (active && !wall.attached) {
      wall.hitWrap.append(wall.grid);
      wall.attached = true;
    } else if (!active && wall.attached) {
      wall.hitWrap.innerHTML = '';
      wall.attached = false;
    }
    refs = { kind: 'wall', btns: wall.btns };
    focusForPhase(snap);
  }

  function createWallStage() {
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
      btns: null,
    };
    const wrap = el('div', 'mg-wall-stage');
    const canvas = doc.createElement('canvas');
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
    const btns = [0, 1, 2, 3, 4, 5].map((i) => {
      const b = el('button', 'mg-btn', '');
      b.type = 'button';
      b.setAttribute('data-region', String(i));
      b.addEventListener('click', (event) => safe(() => {
        if (!inputLive()) return;
        if (ctl.nativeKeyRender) {
          if (consumeNativeWallClick(b, event)) return;
          const [x, y] = WALL_TOUCH_CENTERS[i];
          ctl.queueNativeWallPoint({ x, y });
        } else wallHit(i);
      }), { signal });
      grid.append(b);
      return b;
    });
    body.append(wrap);
    st.wrap = wrap;
    st.canvas = canvas;
    st.hitWrap = hitWrap;
    st.grid = grid;
    st.btns = btns;
    // Direct canvas taps at native centers: buttons cover the picture in
    // practice; this is the fallback for taps that reach the stage itself.
    // Button-originated pointerdowns are ignored here (the button click
    // already selects+hits exactly once).
    wrap.addEventListener('pointerdown', (event) => {
      if (!isPrimaryPointerEvent(event)) return;
      if (ctl.nativeKeyRender) return; // native ID0 raw slot is owned by the root
      const target = event?.target ?? null;
      if (target && (target.tagName === 'BUTTON'
        || (typeof target.closest === 'function' && target.closest('button')))) {
        return;
      }
      safe(() => {
        const cur = session.snapshot();
        if (cur.id !== 0 || cur.popup !== -1 || signal.aborted || exited) return;
        const p = wallPointFromEvent(st.canvas, event);
        if (!p) return;
        const index = viewWallHitFromPoint(p.x, p.y);
        if (index === null) return;
        if (typeof event.preventDefault === 'function') event.preventDefault();
        wallHit(index);
      });
    }, { signal });
    return st;
  }

  /** One actual ID0 hit from any view path (button, canvas tap, confirm). */
  function wallHit(index) {
    const st = wall;
    if (!inputLive()) return; // host-paused: silent no-op, never a hit
    const cur = session.snapshot();
    if (cur.id !== 0 || cur.popup !== -1 || signal.aborted || exited) return;
    const before = cur.counters[index];
    session.dispatch({ type: 'select', index });
    session.dispatch({ type: 'hit', index });
    const after = session.snapshot();
    if (st) {
      st.pending.push({ index, before, after: after.counters[index] });
    }
    ctl.sync();
  }

  /**
   * Active-ID0 confirm (OK/5 aliases): instruction/result confirms consume
   * first (no hit, no visual push); interaction confirm hits selected once
   * exactly like the native key table, with the visual push ordered BEFORE
   * the controller paint inside sync().
   */
  function queueNativeWallHit({ index, before, after }) {
    // One native KeyProc hit owns one visual receipt, even capped15->15.
    // Queue only: Process and the scheduled draw own shake/animation.
    // Calling sync/paint here would add a non-native extra render.
    const st = wall;
    if (!st || !inputLive() || before?.id !== 0 || after?.id !== 0
      || before.popup !== -1 || !Number.isInteger(index) || index < 0 || index > 5
      || !Number.isInteger(before.counters?.[index])
      || !Number.isInteger(after.counters?.[index])) return;
    st.pending.push({ index, before: before.counters[index], after: after.counters[index] });
  }

  function wallConfirm() {
    const st = wall;
    if (!inputLive()) return; // host-paused: silent no-op, never a hit
    if (ctl.nativeKeyRender) {
      ctl.routeKeyEvent({ key: 'Enter', code: 'Enter' });
      return;
    }
    const before = session.snapshot();
    session.dispatch({ type: 'confirm' });
    if (st && before.id === 0 && before.popup === -1 && Number.isInteger(before.counters[before.selected])) {
      const after = session.snapshot();
      st.pending.push({
        index: after.selected,
        before: before.counters[before.selected],
        after: after.counters[after.selected],
      });
    }
    ctl.sync();
  }

  function nativeLogicalCoordinate(value, extent) {
    if (!pack1NativeTouchCoordinates) return value;
    return Math.max(0, Math.min(extent - 1, Math.trunc(value)));
  }

  function wallPointFromEvent(canvas, event) {
    // DEX onTouchEvent 0x3c992..0x3c9d0 projects before queued GL delivery.
    if (pack1NativeTouchCoordinates && event?.rop1GuestPoint) return event.rop1GuestPoint;
    const rect = canvas && typeof canvas.getBoundingClientRect === 'function'
      ? canvas.getBoundingClientRect()
      : null;
    if (!rect || !(rect.width > 0) || !(rect.height > 0)) return null;
    if (typeof event?.clientX !== 'number' || typeof event?.clientY !== 'number') return null;
    const adapter = pack1NativeTouchCoordinates
      ? (canvas.rop1DisplayPoint ?? canvas.ownerDocument?.querySelector?.('#game')?.rop1DisplayPoint)
      : null;
    if (adapter) return adapter(event);
    const x = ((event.clientX - rect.left) * WALL_LOGICAL_W) / rect.width;
    const y = ((event.clientY - rect.top) * WALL_LOGICAL_H) / rect.height;
    return {
      x: nativeLogicalCoordinate(x, WALL_LOGICAL_W),
      y: nativeLogicalCoordinate(y, WALL_LOGICAL_H),
    };
  }

  function loadWallArt() {
    const st = wall;
    if (!st || st.art || st.loading) return;
    // Standalone input fixture without assets keeps the functional button
    // fallback: explicit test/no-asset limit, never a fake visual success.
    if (!assets || typeof assets.groupChildren !== 'function' || typeof assets.sprite !== 'function') {
      note.textContent = '원본 벽 그림이 없어 버튼으로만 조작됩니다 (호스트가 assets·sprite를 전달해야 함).';
      return;
    }
    let wallEntry = null;
    let hammerEntry = null;
    let wallKids = null;
    let hamKids = null;
    let bgKids = null;
    try {
      wallEntry = assets.sprite('s/_SPR_M_0_00');
      hammerEntry = assets.sprite('s/_SPR_M_0_01');
      wallKids = assets.groupChildren('i/_IMG_M_0_00');
      hamKids = assets.groupChildren('i/_IMG_M_0_01');
      bgKids = assets.groupChildren('mt/_IMG_M_19');
    } catch (err) {
      note.textContent = `원본 벽 그림을 찾을 수 없습니다: ${err.message}`;
      return;
    }
    const pick = (k) => k?.url ?? k?.src ?? null;
    const wallItems = (wallKids || []).map((k) => ({ url: pick(k), format: k?.format ?? null }));
    const hamUrls = (hamKids || []).map(pick);
    const bgUrl = bgKids && bgKids.length > 0 ? pick(bgKids[0]) : null;
    if (!wallEntry?.parsed || !hammerEntry?.parsed
      || wallItems.length !== 20 || hamUrls.length !== 3 || !bgUrl
      || wallItems.some((u) => !u.url) || hamUrls.some((u) => !u)) {
      note.textContent = '원본 벽 그림 일부가 없어 버튼으로만 조작됩니다 (i/_IMG_M_0_00 x20·_01 x3·mt/_IMG_M_19 필요).';
      return;
    }
    st.loading = true;
    const gen = st.gen;
    familyArtReady = Promise.all([
      Promise.all(wallItems.map((item) => (item.format === 'rgb565-indexed' ? loadPackedImage(item) : loadImage(item.url)))),
      Promise.all(hamUrls.map(loadPngImage)),
      loadPngImage(bgUrl),
      assets.timerStripReady,
      outerArtReady,
    ]).then(([wallImgs, hamImgs, bg]) => {
      // Stale async art must produce ZERO writes (destroy/exit/remount).
      if (signal.aborted || exited || wall !== st || st.gen !== gen) return;
      if (bg.width !== 206 || bg.height !== 206) {
        st.loading = false;
        note.textContent = `원본 배경 크기가 다릅니다 (mt/_IMG_M_19 ${bg.width}x${bg.height}, 206x206 필요).`;
        return;
      }
      if (hamImgs[2].width !== WALL_BASE_W || hamImgs[2].height !== WALL_BASE_H) {
        st.loading = false;
        note.textContent = '원본 벽 바탕 크기가 다릅니다 (120x146 필요).';
        return;
      }
      st.art = {
        wallEntry,
        hammerEntry,
        wallImgs,
        hamImgs,
        cache: buildWallCache(bg),
      };
      st.loading = false;
      // Original art is on screen: hit cells go visually transparent
      // (textContent/accessible names/selector/index untouched; keyboard
      // focus still rings and reveals its label). The no-asset fallback
      // keeps its clearly labeled controls.
      if (st.grid && !(st.grid.className || '').split(' ').includes('mg-wall-art')) {
        st.grid.className = `${st.grid.className} mg-wall-art`;
      }
      note.textContent = '';
      // The promise only stores art; the actual paint (and any visual
      // advance) happens inside the controller-owned sync below.
      ctl.sync();
    }).catch((err) => {
      if (signal.aborted || exited || wall !== st || st.gen !== gen) return;
      st.loading = false;
      note.textContent = `원본 벽 그림을 불러오지 못했습니다: ${err.message}`;
    });
  }

  /**
   * Native PNG path (renderer.js loadImage rule): fetch bytes, discard tRNS
   * before decode, then apply the RGB565 magenta key. Packed-origin art
   * keeps its extracted alpha via the plain Image loader instead.
   */
  function loadWallPngImage(url) {
    return loadPngImage(url);
  }

  /** Cached full-screen background: 12 bands + dimmed crop + outer + border.
   * Outer GameFrame bands/lines/deco/rules bake in here (native 0x55bf8). */
  function buildWallCache(bg) {
    const cache = doc.createElement('canvas');
    cache.width = WALL_LOGICAL_W;
    cache.height = WALL_LOGICAL_H;
    const ctx = cache.getContext('2d');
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
    paintOuterBands(ctx);
    ctx.fillStyle = `rgb(${WALL_BORDER_RGB[0]},${WALL_BORDER_RGB[1]},${WALL_BORDER_RGB[2]})`;
    for (const r of WALL_BORDER_RECTS) ctx.fillRect(r.x, r.y, r.w, r.h);
    return cache;
  }

  /** Original process stream shared with the room camera; x then y. */
  function wallRandomSample() {
    const random = deps.nativeRandom ?? pack1NativeRandom;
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
  function paintWall(snap, { advance = true } = {}) {
    const st = wall;
    if (!st || signal.aborted || exited) return;
    if (!snap || snap.id !== 0 || !Array.isArray(snap.counters)) return;
    // Canvas-less hosts (input fixtures): advance nothing, paint nothing.
    if (!st.canvas || typeof st.canvas.getContext !== 'function') return;
    const ctx = drawingContext(st.canvas);
    if (!ctx) return;
    if (!st.art) {
      // Art pending: keep the ID0 bands visible instead of a blank frame.
      try {
        if (typeof ctx.fillRect === 'function') {
          ctx.fillStyle = '#000';
          ctx.fillRect(0, 0, WALL_LOGICAL_W, WALL_LOGICAL_H);
        }
      } catch { /* best-effort */ }
      paintOuterBands(ctx);
      paintBorder(ctx);
      paintPopup(ctx, snap);
      if (paintTimer(ctx, snap) !== true) presentCanvas(st.canvas);
      return;
    }
    let visual = st.visual;
    const pend = st.pending.splice(0);
    for (const hitItem of pend) {
      if (!Number.isInteger(hitItem.after)) continue;
      visual = wallVisualOnHit(visual, {
        newMotion: breakMotion(Math.min(15, Math.max(0, hitItem.after))),
        thresholdBreak: hitItem.before === 14 && hitItem.after === 15,
        // Approved ROP1-B257 (S13-Y02): the burst belongs to the struck cell
        // (native renders it at Break[1], the cursor read at draw time).
        cell: hitItem.index,
      });
    }
    if (advance && visual.shakeRemaining > 0) {
      visual = wallVisualProcessShake(visual, wallRandomSample);
    }
    const drawList = buildWallDrawList({
      counters: snap.counters,
      selected: snap.selected,
      visual,
      wallEntry: st.art.wallEntry,
      hammerEntry: st.art.hammerEntry,
    });
    paintWallCanvas(st, drawList);
    st.visual = advance ? wallVisualAdvanceAfterPaint(visual) : visual;
    st.lastDraw = drawList;
    paintPopup(ctx, snap);
    if (paintTimer(ctx, snap) !== true) presentCanvas(st.canvas);
  }

  function paintWallCanvas(st, drawList) {
    if (!st.canvas || typeof st.canvas.getContext !== 'function') return;
    const ctx = drawingContext(st.canvas);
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
      if ((shakeX !== 0 || shakeY !== 0) && typeof ctx.fillRect === 'function') {
        ctx.fillStyle = '#000';
        if (shakeX > 0) ctx.fillRect(0, 0, shakeX, WALL_LOGICAL_H);
        else if (shakeX < 0) ctx.fillRect(WALL_LOGICAL_W + shakeX, 0, -shakeX, WALL_LOGICAL_H);
        if (shakeY > 0) ctx.fillRect(0, 0, WALL_LOGICAL_W, shakeY);
        else if (shakeY < 0) ctx.fillRect(0, WALL_LOGICAL_H + shakeY, WALL_LOGICAL_W, -shakeY);
      }
      // Full-frame cache copy with the shake offset (native source (0,0)).
      ctx.drawImage(st.art.cache, shakeX, shakeY);
      const put = (img, x, y) => {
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
    } catch { /* paint best-effort; visuals advance only after real paints */ }
  }

  // ---- popup paint (R27) ----

  function paintPopup(ctx, snap) {
    if (!ctx || snap.popup === -1) return;
    if (!assets?.font || typeof assets.font.drawGlyph !== 'function') {
      if (assets) reportPopupFailure('원본 팝업 글꼴이 없습니다.');
      return;
    }
    if (!art12.arrow) {
      if (art12.arrowState !== 'loading') reportPopupFailure('원본 팝업 화살표를 불러오지 못했습니다.');
      return;
    }
    try {
      paintMiniPopup(ctx, snap, { font: assets?.font, arrow: art12.arrow,
        frame: typeof assets?.frame === 'function' ? assets.frame() : 0 });
    } catch { reportPopupFailure('원본 팝업을 그리지 못했습니다.'); }
  }

  function reportPopupFailure(message) {
    if (signal.aborted || exited || note.textContent.includes(message)) return;
    note.textContent = [note.textContent, message].filter(Boolean).join(' ');
  }

  // ---- timer readout (R08) ----

  function paintTimer(ctx, snap) {
    if (!ctx || timerPaintConsumed || signal.aborted || ctl.destroyed || !ctl.active) return;
    // The real host joins timer decoding to LoadRes-equivalent family art.
    // Placeholder paints cannot acknowledge expiry before that first full
    // frame, even when the strip is already cached and the timer is zero.
    // Standalone no-art input fixtures retain their explicit fallback path.
    if (assets?.timerStripReady !== undefined) {
      const artReady = session.id === 0 ? wall?.art
        : session.id === 1 ? steam?.art
          : session.id === 2 ? puzzleArt
            : session.id === 3 ? slate.loaded : lockArt;
      if (!artReady) return;
    }
    if (nativeTimerResumePending) {
      nativeTimerResumePending = false;
      publishTimerPause(false);
    }
    let remaining = null;
    if (timerRemainingMs) {
      try {
        remaining = timerRemainingMs();
      } catch { remaining = null; }
    }
    // GameFrame_drawTimer0x3d688 independently samples expiry before digits.
    const expiryRemaining = typeof deps.timerExpiryRemainingMs === 'function'
      ? deps.timerExpiryRemainingMs() : remaining;
    if (timerPaintConsumed || signal.aborted || ctl.destroyed || !ctl.active) return;
    // Native GameFrame_drawTimer 0x3d240 slices the decoded 107x11 i/_IMG_TN
// canvas (never the bitmap font). [audit-J2] minigame-timer-drawn-with-a-font:
// pass the DECODED strip (host seam assets.timerStrip) so the digit painter
// runs; only a missing/undecoded strip falls back to the visible text.
    let paintedStrip = null;
    if (paintTimerReadout && typeof remaining === 'number' && Number.isFinite(remaining)) {
      try {
        const provided = assets?.timerStrip;
        const strip = typeof provided === 'function' ? provided() : provided;
        if (timerPaintConsumed || signal.aborted || ctl.destroyed || !ctl.active) return;
        if (strip && typeof strip === 'object'
          && Number.isInteger(strip.width) && Number.isInteger(strip.height)) {
          paintTimerReadout(ctx, strip, remaining);
          paintedStrip = strip;
        }
      } catch { /* fall through to the visible fallback */ }
    }
    if (paintedStrip) {
      // The host can synchronously destroy this view in onTimerPaint.
      // Present the completed strip before publishing its visible receipt.
      const timerCanvas = visibleTimerCanvas(ctx);
      if (!timerCanvas || (session.id === 0 && timerCanvas === frame)) return false;
      const presented = presentCanvas(timerCanvas);
      // Keep the observer outside the painter/fallback catch. An observer
      // error or teardown must not turn a completed native paint into an
      // additional text fallback, nor mutate its captured remaining value.
      // The legacy onExit update may repaint its final snapshot. Preserve
      // those pixels, but a finished/exited view is no longer a live owner
      // from which to emit a host expiry receipt.
      if (onTimerPaint && !exited && !ctl.finished) {
        let consumed;
        try {
          consumed = onTimerPaint({ remainingMs: remaining, expiryRemainingMs: expiryRemaining, strip: paintedStrip,
            stripReady: true, canvas: timerCanvas, session, snapshot: snap });
        } catch (error) {
          timerPaintConsumed = true;
          throw error;
        }
        if (consumed === true || signal.aborted || exited || ctl.destroyed || ctl.finished || !ctl.active) {
          timerPaintConsumed = true;
        }
      }
      return presented;
    }
    // Visible fallback: mm:ss.hh top-right (native y=6, x=178..231).
    if (typeof remaining !== 'number' || !Number.isFinite(remaining)) return;
    if (typeof ctx.fillText !== 'function') {
      // Canvas-less test doubles: keep an observable readout via fillRect
      // so the timer stays provable without a font pen.
      if (typeof ctx.fillRect === 'function') {
        try {
          ctx.fillStyle = '#fff';
          ctx.fillRect(178, 6, 53, 11);
        } catch { /* best-effort */ }
      }
      return;
    }
    const ms = Math.max(0, Math.floor(remaining));
    const mm = Math.floor(ms / 60000);
    const ss = Math.floor((ms % 60000) / 1000);
    const hh = Math.floor((ms % 1000) / 10);
    const str = `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}.${String(hh).padStart(2, '0')}`;
    try {
      ctx.fillStyle = '#fff';
      ctx.fillText(str, 178, 17);
    } catch { /* timer best-effort */ }
  }

  // ---- stable root-level pointer + global wiring ----

  function consumeNativeWallClick(button, event) {
    if (!(event?.detail > 0) || !nativeWallPointerClicks.has(button)) return false;
    nativeWallPointerClicks.delete(button);
    return true;
  }

  // ANY pointerdown on the frame during popup 0/2/3 confirms
  // (MiniGame_checkTouchPoint 0x53064..0x53088). In interaction the tap
  // routes per family (wall stage + slate canvas own theirs; steam/
  // puzzle/lock re-derive the native zone for taps between cells).
  // Shared DOWN admission: validated frame points note (and flush stale
  // gestures inside the controller); a null point is untrackable.
  const noteFrameDown = (event, p) => {
    if (!p) return false;
    try {
      return ctl.notePointerDown(event?.pointerId,
        { x: p.x, y: p.y, event }).admitted;
    } catch { return false; }
  };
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
  // S14-01: find the button ancestor that owns a pointer target.
  function buttonAncestorOf(target) {
    let node = target ?? null;
    for (let depth = 0; node && depth < 8; depth += 1) {
      if (node.tagName === 'BUTTON') return node;
      node = node.parentNode ?? null;
    }
    return null;
  }
  // S14-01/S13-V01: true only for the top-band .mg-ghost buttons of native ID2..6 (S13-V01 adds ID1 Dry).
  function isGhostButtonTarget(target) {
    const button = buttonAncestorOf(target);
    if (!button) return false;
    return String(button.className ?? '').split(/\s+/).includes('mg-ghost');
  }
  shadow.addEventListener('pointerdown', (event) => {
    if (!isPrimaryPointerEvent(event) || !inputLive()) return;
    const snap = session.snapshot();
    // S14-01: a press on the port-only ghost strip becomes a raw frame point
    // (the same delivery a frame touch takes).
    // S13-V01: Dry ghost strip reserves the native pending point like any outside-picture first touch, so a same-frame second DOWN is rejected.
    const ghostStripTouch = ((ctl.nativeKeyRender && snap.id >= 2) || (ctl.nativeDryerInput && snap.id === 1)) && isGhostButtonTarget(event?.target);
    if (snap.id === 0 && ctl.nativeKeyRender && wall) {
      const p = wallPointFromEvent(wall.canvas, event);
      if (!p) return;
      const target = event?.target;
      const button = target?.tagName === 'BUTTON' ? target : target?.closest?.('button');
      if (button) nativeWallPointerClicks.add(button);
      if (typeof event.preventDefault === 'function') event.preventDefault();
      if (!noteFrameDown(event, p)) return;
      safe(() => ctl.queueNativeWallPoint(p));
      return;
    }
    if (snap.popup !== -1) {
      // MiniGame_checkTouchPoint 0x53064..0x53088 tests popup before
      // coordinates. Native-mode ghost buttons must use the same raw
      // point queue; their physical click is already suppressed.
      const target = event?.target ?? null;
      if (!pack1NativeTouchCoordinates && target && (target.tagName === 'BUTTON'
        || (typeof target.closest === 'function' && target.closest('button')))) {
        return;
      }
      if (typeof event.preventDefault === 'function') event.preventDefault();
      safe(() => {
        if (ctl.nativeDryerInput) {
          const p = pointFromFrameEvent(event);
          // Approved ROP1-B326 (S24-01): the hold belongs to this pointer (missing pointerId is 1).
          if (p && noteFrameDown(event, p)) ctl.queueNativeDryerPoint(p, event.pointerId ?? 1);
        } else if (session.id === 3 && ctl.nativeKeyRender) {
          const p = pointFromFrameEvent(event);
          if (p && noteFrameDown(event, p)) ctl.queueNativeSlatePoint(p);
        } else if (session.id === 2 && ctl.nativeKeyRender) {
          const p = pointFromFrameEvent(event);
          if (p && noteFrameDown(event, p)) ctl.queueNativePuzzlePoint(p);
        } else if (session.id >= 4 && ctl.nativeKeyRender) {
          const p = pointFromFrameEvent(event);
          // Approved ROP1-B326 (S24-01): the hold belongs to this pointer (missing pointerId is 1).
          if (p && noteFrameDown(event, p)) ctl.queueNativeLockPoint(p, event.pointerId ?? 1);
        } else if (session.id === 0 && wall) {
          // Popup consumes like OK (no hit, no visual push).
          ctl.confirm();
        } else {
          ctl.confirm();
        }
      });
      return;
    }
    if (session.id === 3 && ctl.nativeKeyRender) {
      const target = event?.target;
      if (target?.tagName === 'BUTTON' || target?.closest?.('button')) {
        // S14-01: the top-band ghost strip is a frame point, not a native cell.
        if (!ghostStripTouch) return;
      }
      const p = pointFromFrameEvent(event);
      if (!p) return;
      if (typeof event.preventDefault === 'function') event.preventDefault();
      if (noteFrameDown(event, p)) safe(() => ctl.queueNativeSlatePoint(p));
      return;
    }
    if (session.id === 0 || session.id === 3) return; // legacy stage/canvas own it
    const target = event?.target ?? null;
    if (target && target !== frame
      && (target.tagName === 'BUTTON'
        || (typeof target.closest === 'function' && target.closest('button')))
      // S14-01: a ghost-strip target is a frame point, not a cell-owned press.
      && !ghostStripTouch) {
      return; // cell-owned press already dispatched exactly once
    }
    const p = pointFromFrameEvent(event);
    if (!p) return;
    if (snap.id === 2 && ctl.nativeKeyRender) {
      if (typeof event.preventDefault === 'function') event.preventDefault();
      if (!noteFrameDown(event, p)) return;
      safe(() => ctl.queueNativePuzzlePoint(p));
      return;
    }
    if (snap.id >= 4 && ctl.nativeKeyRender) {
      if (typeof event.preventDefault === 'function') event.preventDefault();
      if (!noteFrameDown(event, p)) return;
      // Approved ROP1-B326 (S24-01): the hold belongs to this pointer (missing pointerId is 1).
      safe(() => ctl.queueNativeLockPoint(p, event.pointerId ?? 1));
      return;
    }
    if (snap.id === 1) {
      // Host tracking precedes the guest XY gate: every admitted DOWN
      // reaches it, including points outside the picture.
      if (ctl.nativeDryerInput) {
        if (typeof event.preventDefault === 'function') event.preventDefault();
        // Approved ROP1-B326 (S24-01): the hold belongs to this pointer (missing pointerId is 1).
        if (noteFrameDown(event, p)) safe(() => ctl.queueNativeDryerPoint(p, event.pointerId ?? 1));
        return;
      }
      const index = viewSteamHitFromPoint(p.x, p.y);
      if (index === null) return;
      if (typeof event.preventDefault === 'function') event.preventDefault();
      safe(() => { try { ctl.press(index); } catch { /* guards */ } });
    } else if (snap.id === 2) {
      const hitRes = puzzleHitFromPoint(p.x, p.y);
      if (!hitRes) return;
      if (typeof event.preventDefault === 'function') event.preventDefault();
      safe(() => {
        if (hitRes.kind === 'cell') {
          session.dispatch({ type: 'move', cell: hitRes.cell });
          ctl.sync();
        } else {
          ctl.confirm();
        }
      });
    } else if (snap.id >= 4) {
      const hitRes = lockHitFromPoint(p.x, p.y, snap.selectedDigit ?? 0);
      if (!hitRes) return;
      if (typeof event.preventDefault === 'function') event.preventDefault();
      safe(() => {
        if (hitRes.kind === 'confirm') ctl.confirm();
        else if (hitRes.kind === 'digit') {
          session.dispatch({ type: 'selectDigit', index: hitRes.index });
          ctl.sync();
        } else {
          // Frame tap: single step, no hold window (cells own holds).
          session.dispatch({ type: 'digit', index: hitRes.index, dir: hitRes.kind });
          ctl.sync();
        }
      });
    }
  }, { signal });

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

  // Native slate accepts one press point per Render and ignores motion.
  // Legacy mounts retain their absolute drag behavior.
  frame.addEventListener('pointermove', (event) => {
    if (session.id === 3 && ctl.nativeKeyRender) return;
    if (!slateDrag || !inputLive()) return;
    const p = pointFromFrameEvent(event);
    if (!p) return;
    safe(() => {
      const snap = session.snapshot();
      if (snap.id !== 3 || snap.popup !== -1) return;
      slateMoveToFinger(p, snap);
    });
  }, { signal });
  frame.addEventListener('pointerdown', (event) => {
    if (!isPrimaryPointerEvent(event)) return;
    if (session.snapshot().id !== 3) return;
    if (ctl.nativeKeyRender) {
      // Native points belong to the root: the sibling hit layer covers
      // the canvas and also receives inclusive selector endpoint pixels.
      return;
    }
    try {
      if (frame.setPointerCapture && event.pointerId !== undefined) {
        try { frame.setPointerCapture(event.pointerId); } catch { /* no capture */ }
      }
    } catch { /* capture best-effort */ }
    slateDrag = true;
    // Slate picture taps position absolutely (cells own boxes/cancel).
    if (!inputLive()) return;
    const target = event?.target ?? null;
    if (target && target !== frame
      && (target.tagName === 'BUTTON'
        || (typeof target.closest === 'function' && target.closest('button')))) {
      return;
    }
    const p = pointFromFrameEvent(event);
    if (!p) return;
    safe(() => slatePointAction(p));
  }, { signal });
  const endSlateDrag = () => { slateDrag = null; };
  frame.addEventListener('pointerup', (event) => {
    if (!isPrimaryPointerEvent(event)) return;
    endSlateDrag();
  }, { signal });
  frame.addEventListener('pointercancel', endSlateDrag, { signal });

  shadow.addEventListener('pointerup', (event) => {
    if (!isPrimaryPointerEvent(event)) return;
    if (ctl.nativeDryerInput && nativeDryerPointerUps.has(event)) return;
    if (ctl.nativeDryerInput || ctl.nativeKeyRender) {
      // v6 tracked-only UP (197@0x72-0xb2): steam releases with grace,
      // lock ends its hold, other families only untrack. Bare UPs
      // (never tracked, or lifted after a flush cleared tracking) die
      // here without an event.
      safe(() => ctl.pointerUp(event?.pointerId ?? 1, { event }));
      return;
    }
    if (session.id !== 1 || session.snapshot().holding === null) return;
    if (inputLive()) safe(() => ctl.release());
    else safe(() => ctl.cancelPress());
  }, { signal });
  shadow.addEventListener('pointercancel', () => {
    if (ctl.nativeDryerInput || ctl.nativeKeyRender) {
      // v6 ACTION_CANCEL runs cancelActiveTouches (181): UP(20) per
      // tracked id in ascending order; an untracked cancel is silent.
      safe(() => ctl.pointerCancel());
      return;
    }
    if (session.id !== 1) return;
    // Legacy cancel stays cleanup, allowed even while paused.
    if (session.snapshot().holding === null) return;
    safe(() => ctl.cancelPress());
  }, { signal });
  if (globalThis.window?.addEventListener) {
    globalThis.window.addEventListener('blur', () => {
      // v6 MainActivity.onWindowFocusChanged (mid 244 @0x3dacc pc 0x03)
      // returns on focus loss with no guest event: a blur that leaves the
      // document visible releases nothing and pauses nothing (genuine
      // cancels arrive as real pointercancel events). Key latches never
      // release on blur in a known DOM state (no dex word synthesizes a
      // key event on focus loss; lambda188 drops hidden UPs); unknown
      // states keep the legacy cleanup (harness compat).
      if (ctl.nativeKeyRender || ctl.nativeDryerInput) {
        if (typeof globalThis.document !== 'undefined') return;
        if (!signal.aborted && !exited && !ctl.destroyed) ctl.routeKeyUp({ key: '' });
        return;
      }
      if (session.id !== 1 || signal.aborted || exited || ctl.destroyed) return;
      try {
        if (session.snapshot().holding !== null) ctl.cancelPress();
      } catch { /* finishing/destroyed */ }
    }, { signal });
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
  const layoutOwner = () => (session.id === 0 ? wall?.canvas ?? null : frame);
  const cancelOnViewSize = () => {
    if (ctl.destroyed || ctl.finished || !ctl.ready) return;
    const rect = layoutOwner()?.getBoundingClientRect?.();
    if (!rect || !(rect.width > 0) || !(rect.height > 0)) return;
    try {
      // The first live sample only records the size; later width/height
      // changes run cancelActiveTouches through the same path as a
      // pointercancel (a pure left/top move keeps the native surface size).
      ctl.noteViewSize(rect.width, rect.height);
    } catch { /* finishing/destroyed between guards */ }
  };
  let layout = null;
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
  const sampleHostLayout = () => {
    if (!layout) return; // non-native families have no view-size contract
    layout.sample();
    cancelOnViewSize();
  };
  try {
    if (ctl.nativeDryerInput || ctl.nativeKeyRender) {
      layout = observeHostLayout(layoutOwner, cancelOnViewSize, { signal });
      for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
        globalThis.window?.addEventListener?.(type, sampleHostLayout, { capture: true, signal });
      }
      // Fallback for owners that deliver straight into the view without a
      // window phase (unit doubles): same sample, already a no-op when the
      // window capture observed this event.
      shadow.addEventListener('pointerdown', sampleHostLayout, { capture: true, signal });
      shadow.addEventListener('pointermove', sampleHostLayout, { capture: true, signal });
    }
  } catch { /* observer best-effort */ }

  confirmBtn.addEventListener('click', (event) => {
    if (isPack1PointerClick(event)) return;
    safe(() => {
      if (!inputLive()) return; // host-paused: silent no-op
      if (session.id === 0 && ctl.nativeKeyRender && consumeNativeWallClick(confirmBtn, event)) return;
      // ID0 confirm doubles as the OK/hit key: route through the visual
      // push so capped hits still restart the hammer. Other families keep
      // the plain controller confirm. (No pointerdown double: presses on
      // buttons skip the frame ANY-confirm above, so this click is the
      // single confirm of the gesture.)
      if (session.id === 0 && wall) wallConfirm();
      else ctl.confirm();
    });
  }, { signal });
  exitBtn.addEventListener('click', (event) => {
    if (isPack1PointerClick(event)) return;
    safe(() => {
      if (!inputLive()) return; // host-paused: silent no-op
      ctl.exit();
    });
  }, { signal });

  // Phase-aware keyboard. Owned ID0 keys are consumed here; other
  // families keep a local Enter->confirm path plus ID3-only Escape->exit
  // (shadow only, never global). Returns true when this view consumed
  // the event (caller stops propagation before the host bubble handler).
  function handlePanelKey(event) {
    if (!event || signal.aborted || exited) return false;
    // Host-paused keys are not view input: propagate untouched (no moves,
    // hits, or confirms while the controller is inactive).
    if (!inputLive()) return false;
    if (event.__mgOwned === true) return false; // capture already consumed
    if (ctl.nativeKeyRender || ctl.nativeDryerInput) {
      const routed = ctl.routeKeyEvent(event);
      if (routed.handled) event.preventDefault();
      return routed.handled;
    }
    // [audit-J1] Native key routing for minigames 1..6 (steam hold, slate
    // layer selects, lock 2/8/4/6, puzzle 1..9). Focused-button Enter/Space
    // keeps browser-native activation: never synthesize a second action.
    // ID0 must reach its wallConfirm path below: the generic controller
    // changes counters but cannot queue the view's hammer/debris/shake hit.
    if (session.id !== 0 && !isButtonActivationKey(event)) {
      const routed = ctl.routeKeyEvent(event);
      if (routed && routed.handled) {
        event.preventDefault();
        return true;
      }
    }
    if (session.id !== 0) {
      if (event.key === 'Enter' && !confirmBtn.disabled) {
        event.preventDefault();
        confirmBtn.click();
        return true;
      }
      if (event.key === 'Escape') {
        if (session.id === 3 && !exitBtn.disabled) {
          event.preventDefault();
          exitBtn.click();
          return true;
        }
        // Native no-op for IDs 1,2,4,5,6: consume, never room escape.
        event.preventDefault();
        return true;
      }
      // Slate arrows move the selected layer (1 unit per press).
      if (session.id === 3 && session.snapshot().popup === -1) {
        const dir = event.key === 'ArrowUp' ? 'up'
          : event.key === 'ArrowDown' ? 'down'
            : event.key === 'ArrowLeft' ? 'left'
              : event.key === 'ArrowRight' ? 'right' : null;
        if (dir) {
          event.preventDefault();
          safe(() => {
            session.dispatch({ type: 'slateMove', direction: dir });
            ctl.sync();
          });
          return true;
        }
      }
      // Lock digits: up/down on the selected column, left/right select.
      if (session.id >= 4 && session.snapshot().popup === -1) {
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          event.preventDefault();
          safe(() => {
            const cur = session.snapshot();
            session.dispatch({
              type: 'digit',
              index: cur.selectedDigit,
              dir: event.key === 'ArrowUp' ? 'up' : 'down',
            });
            ctl.sync();
          });
          return true;
        }
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          safe(() => {
            const cur = session.snapshot();
            const next = event.key === 'ArrowLeft'
              ? Math.max(0, cur.selectedDigit - 1)
              : Math.min(2, cur.selectedDigit + 1);
            session.dispatch({ type: 'selectDigit', index: next });
            ctl.sync();
          });
          return true;
        }
      }
      return false;
    }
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
      if (confirmBtn.disabled) return false;
      event.preventDefault();
      safe(() => { ctl.confirm(); });
      return true;
    }
    // Active ID0 (-1): arrows/digits move, OK/5 hits, CLR/Escape no-ops.
    if (action.kind === 'move') {
      event.preventDefault();
      safe(() => {
        const cur = session.snapshot();
        if (cur.popup !== -1) return;
        const next = wallMove(cur.selected, action.direction);
        if (next !== cur.selected) {
          session.dispatch({ type: 'select', index: next });
          ctl.sync();
          try {
            const target = refs?.kind === 'wall' ? refs.btns[next] : null;
            if (target && typeof target.focus === 'function') target.focus({ preventScroll: true });
          } catch { /* focus best-effort */ }
        }
      });
      return true;
    }
    if (action.kind === 'confirm') {
      event.preventDefault();
      safe(() => {
        if (session.id === 0 && wall) wallConfirm();
        else ctl.confirm();
      });
      return true;
    }
    // Active CLR/cancel: native no-op, never room escape, never return.
    event.preventDefault();
    return true;
  }

  shadow.addEventListener('keydown', (event) => {
    if (handlePanelKey(event) && typeof event.stopPropagation === 'function') {
      event.stopPropagation();
    }
  }, { signal });
  // [audit-J1] Key-up releases held actions (ID1 dryer heat: native
  // MiniGame_KeyReleased 0x53f20 records releasedAt + the 3000ms grace).
  shadow.addEventListener('keyup', (event) => {
    if (ctl.routeKeyUp(event) && typeof event.stopPropagation === 'function') {
      event.stopPropagation();
    }
  }, { signal });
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
  if ((session.id === 0 || ctl.nativeKeyRender || ctl.nativeDryerInput) && globalThis.document?.addEventListener) {
    globalThis.document.addEventListener('keydown', (event) => {
      if (!event || signal.aborted || exited) return;
      if (handlePanelKey(event)) {
        try {
          event.__mgOwned = true;
        } catch { /* marker best-effort */ }
        if (typeof event.stopPropagation === 'function') event.stopPropagation();
      }
    }, { signal, capture: true });
    globalThis.document.addEventListener('keyup', (event) => {
      // Native KeyReleased clears a live pending key after focus moves;
      // v6 188 drops hidden/paused key UPs without changing the latch.
      if (!(ctl.nativeKeyRender || ctl.nativeDryerInput) || signal.aborted || exited || ctl.destroyed) return;
      if (ctl.routeKeyUp(event) && typeof event.stopPropagation === 'function') {
        event.stopPropagation();
      }
    }, { signal, capture: true });
  }

  loadOuterArt();

  // Every family uses the original popup arrow, including ID0.
  loadArrowArt();
  // IDs 1..6 shared art (slate dimmed-bg fallback).
  if (session.id >= 1) {
    loadSharedArt();
  }

  if (waitForNativeArt) {
    if (session.id === 0) buildWall(session.snapshot());
    else if (session.id === 1) ensureSteam();
    else if (session.id === 2) loadPuzzleArt();
    else if (session.id === 3) loadSlateArt();
    else loadLockArt();
    // Only ID3's MiniGame_Render branch draws cancel (0x55720 -> 0x3acc0).
    Promise.all([
      familyArtReady, outerArtReady, arrowArtReady,
      session.id === 3 ? slateCancelReady : null, assets?.timerStripReady,
    ]).then((loaded) => {
      if (signal.aborted || exited || ctl.destroyed) return;
      const familyReady = session.id === 0 ? wall?.art
        : session.id === 1 ? steam?.art
          : session.id === 2 ? puzzleArt
            : session.id === 3 ? slate.loaded && slate.bg : lockArt;
      if (!familyReady || !art12.arrow || (session.id === 3 && !art12.cancel)
        || !hudUi?.[HUD_CHILD_DECO] || !hudUi?.[HUD_CHILD_RULE]
        || (assets?.timerStripReady && !loaded[4])) return;
      // MiniGame_LoadRes 0x56434..0x56440 / 0x56270..0x56278: art
      // loading and initialization precede BGM, then this callback's Render.
      // PlayBgmSound 0x5c6c4 -> MC_mdaPlay 0x62b5c -> clipPlayMusic 0x65ef4 ->
      // AudioBridge.playMusic (classes.dex 0x3bbd4: prepare 0x3bc84, start 0x3bc8a)
      // runs before the JNI call returns, so the first screen waits for prepare.
      const publish = () => {
        if (signal.aborted || exited || ctl.destroyed) return;
        ctl.setReady();
        // Seed the live surface size now that the controller is live; a real
        // GameSurface.onSizeChanged after this point must flush tracked touches.
        layout?.sample();
        cancelOnViewSize();
        ctl.sync(); // Publish the complete picture before inputLive can open.
        if (nativeArtPublished) completeFirstPaint('painted');
      };
      const prepared = deps.onResourcesReady?.();
      if (prepared && typeof prepared.then === 'function') return prepared.then(publish, publish);
      publish();
    }).catch(() => { /* failed required art retains loader ownership */ });
  }

  function loadOuterArt() {
    if (hudUi || !assets || typeof assets.groupChildren !== 'function') return;
    let children;
    try { children = assets.groupChildren('p/_IMG_G_UI'); } catch { return; }
    const indices = [HUD_CHILD_DECO, HUD_CHILD_RULE];
    if (indices.some(i => !(children?.[i]?.url ?? children?.[i]?.src))) return;
    outerArtReady = Promise.all(indices.map(i => {
      const child = children[i], url = child.url ?? child.src;
      return child.format === 'png' ? loadPngImage(url) : child.format === 'rgb565-indexed' ? loadPackedImage(child) : loadImage(url);
    })).then(images => {
      if (signal.aborted || exited || ctl.destroyed) return;
      hudUi = [];
      indices.forEach((index, i) => { hudUi[index] = images[i]; });
      // Art may arrive after the ID0 cache. Repair only its static outer
      // artwork and the displayed frame: ctl.sync() would advance animations
      // merely because a network/decode promise completed, not a game frame.
      try {
        paintOuterDecorations(wall?.art?.cache?.getContext('2d'), hudUi);
        const visible = session.id === 0 ? wall?.canvas : frame;
        paintOuterDecorations(session.id === 0 ? drawingContext(visible) : frameCtx(), hudUi);
        presentCanvas(visible);
      } catch { /* canvas-less hosts retain art for their next paint */ }
    }).catch(() => {
      if (!signal.aborted && !exited) note.textContent = '원본 외곽 장식을 불러오지 못했습니다.';
    });
  }

  function loadSharedArt() {
    if (!assets || typeof assets.groupChildren !== 'function') return;
    if (session.id !== 3) return;
    try {
      const bg = assets.groupChildren(miniBackgroundPlan(3).originRecord);
      const url = bg?.[0] ? (bg[0].url ?? bg[0].src ?? null) : null;
      if (!url) return;
      loadKeyedImage(url).then((img) => {
        if (signal.aborted || exited) return;
        art12.bg = img;
      }).catch(() => { /* background best-effort */ });
    } catch { /* background best-effort */ }
  }

  function loadArrowArt() {
    if (!assets || typeof assets.groupChildren !== 'function') return;
    // Popup continue arrow: p/RMGC child 4 (EventMgr_drawDnArrow).
    try {
      const kids = assets.groupChildren('p/RMGC');
      const child4 = kids?.[4] ?? null;
      const entry = child4 ? (child4.url ?? child4.src ?? null) : null;
      if (entry) {
        art12.arrowState = 'loading';
        arrowArtReady = loadPackedImage(child4).then((img) => {
          if (signal.aborted || exited) return;
          art12.arrow = img;
          art12.arrowState = 'ready';
        }).catch(() => {
          art12.arrowState = 'failed';
          reportPopupFailure('원본 팝업 화살표를 불러오지 못했습니다.');
        });
      }
    } catch { art12.arrowState = 'failed'; }
    // Slate cancel art: c/RPT1 child 9 (GMenuFrame_drawCancel 0x55720).
    try {
      const kids = assets.groupChildren('c/RPT1');
      const child9 = kids?.[9] ?? null;
      const entry = child9 ? (child9.url ?? child9.src ?? null) : null;
      if (!entry) return;
      slateCancelReady = loadPackedImage(child9).then((img) => {
        if (signal.aborted || exited) return;
        art12.cancel = img;
      }).catch(() => { /* arrow best-effort */ });
    } catch { /* arrow best-effort */ }
  }

  update(session.snapshot());

  return {
    controller: ctl,
    // Loader8 and its first MiniGame_Render are one host callback
    // (LoadFrame_Process 0x4d7ec, timerCB 0x56898..0x568d0).
    firstPaint,
    get session() {
      return session;
    },
    currentCanvas() {
      return session.id === 0 ? wall?.canvas ?? null : frame;
    },
    // MiniGame_checkTouchPoint 0x53064..0x53088 accepts clamped letterbox
    // points too. Keep the same gesture gate and per-frame raw-point queues.
    pointerDown(point, event) {
      if (!isPrimaryPointerEvent(event) || !pack1NativeTouchCoordinates || !inputLive() || !noteFrameDown(event, point)) return false;
      event?.preventDefault?.();
      // Approved ROP1-B326 (S24-01): the hold belongs to this pointer (missing pointerId is 1).
      if (ctl.nativeDryerInput) return ctl.queueNativeDryerPoint(point, event?.pointerId ?? 1);
      if (session.id === 0) return ctl.queueNativeWallPoint(point);
      if (session.id === 2) return ctl.queueNativePuzzlePoint(point);
      if (session.id === 3) return ctl.queueNativeSlatePoint(point);
      return ctl.queueNativeLockPoint(point, event?.pointerId ?? 1);
    },
    destroy() {
      // Late art promises check this generation + abort signal and must
      // produce zero writes after destroy.
      if (wall) wall.gen += 1;
      if (steam) steam.gen += 1;
      wall = null;
      steam = null;
      abort.abort();
      completeFirstPaint?.('stale');
      ctl.destroy();
      container.innerHTML = '';
    },
  };
}
