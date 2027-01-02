// @ts-check
/** ID0 wall minigame stage: persistent canvas, art cache, painting and hits. */
import {
  buildWallDrawList,
  createWallVisual,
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
} from '../../../domain/minigames/wall.js';
import { paintNativeAlphaRect } from '../../../../../platform/classic/native-alpha.js';
import { attachRop1Display } from '../../../../../platform/classic/rop1-display.js';
import {
  ClassicFb565 as Rop1Fb565,
  createClassicFb565ContextShim as createFb565ContextShim,
} from '../../../../../platform/classic/fb565-factory.js';
import { planMiniWallDrawList } from '../../render/minigame-fb565.js';
import { pack1NativeRandom } from '../../../domain/native-random.js';
import { breakMotion } from '../../../domain/minigames/constants.js';
import {
  safe,
  inputLive,
  isPrimaryPointerEvent,
  el,
  focusForPhase,
  loadImage,
  resolveViewPolicy,
  notePatchFired,
} from './shared.js';
import { viewWallHitFromPoint } from './hit-points.js';
import {
  loadPackedImage,
  loadPngImage,
} from './image-loaders.js';
import { paintOuterBands } from './outer-bands.js';
import {
  drawingContext,
  paintBorder,
  presentCanvas,
  paintMiniListViaFb565,
} from './fb-paint.js';
import {
  paintPopup,
  paintTimer,
} from './overlay-paint.js';

/**
 * @param {any} rt
 * @param {any} button
 * @param {any} index
 * @param {any} event
 * @returns {any}
 */
export function wallCellClick(rt, button, index, event) {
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
export function wallStageDown(rt, st, event) {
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
export function createWallStage(rt) {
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
export function buildWall(rt, snap) {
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
export function wallHit(rt, index) {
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
export function queueNativeWallHit(rt, { index, before, after }) {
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
export function wallConfirm(rt) {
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
export function wallPointFromEvent(rt, canvas, event) {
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
export function loadWallArt(rt) {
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
export function buildWallCache(rt, bg) {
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
export function wallRandomSample(rt) {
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
export function paintWall(rt, snap, { advance = true } = {}) {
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
export function paintWallLayers(rt, ctx, st, drawList) {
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
export function paintWallCanvas(rt, st, drawList) {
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

/**
 * @param {any} rt
 * @param {any} button
 * @param {any} event
 * @returns {any}
 */
export function consumeNativeWallClick(rt, button, event) {
  if (!(event?.detail > 0) || !rt.nativeWallPointerClicks.has(button)) return false;
  rt.nativeWallPointerClicks.delete(button);
  return true;
}
