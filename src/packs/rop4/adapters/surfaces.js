// @ts-check
/**
 * Pack 4 host surfaces: the staged raster cache, the room paint wrapper and
 * overlay compositor, the native event frame (dialogue / select / QTE / battle
 * / route / cut-in), the minigame surface, the death roll, the staff roll, the
 * ending profile store, and the shared surface pump.
 */

import { BoundedAssetCache, PACK_MEMORY_BUDGETS } from '../../../platform/adapters/resource-scope.js';
import { bits1LsbGet } from '../../../platform/primitives/bitbank.js';
import { createDynamicIntervalLoop } from '../../../runtime/lifecycle.js';
import {
  RoP4EndingScreen, getEndingField, countUnlocked,
} from '../presentation/render/ending-screen.js';
import {
  rop4GameOverMaxFrames, startRoP4GameOverRoll, stepRoP4GameOverRoll, resolveRoP4GameOverFrame, paintRoP4GameOverFrame,
} from '../presentation/render/game-over.js';
import { createUiAssets } from '../presentation/assets/ui-assets.js';
import { isTimedWait4 } from './boot.js';
import { createMapSetBack } from '../presentation/render/map-edge-sliver.js';
import { expandStagedChild } from '../presentation/render/images.js';
import { buildRoP4CursorPaint4, paintRoP4Cursor, cursorArtRecordName4 } from '../presentation/render/cursor.js';
import { buildRoP4TimerHud, paintRoP4TimerHud } from '../presentation/render/timer-hud.js';
import { getNativeMxFont } from '../presentation/render/native-font.js';
import { createCp949Encoder } from '../presentation/render/mx-text.js';
import { createEventPresenter } from '../presentation/ui/event-presenter.js';
import { loadRoP4SpriteDef } from '../presentation/render/sprite-def.js';
import {
  rop4CreditsRollFromText, createRoP4CreditsState, stepRoP4Credits, rop4CreditsNativeLineCount, rop4CreditsLayout,
  paintRoP4CreditsFrame565,
} from '../presentation/render/credits.js';
import { createSurface4 } from '../presentation/render/prim565.js';
import { surface565ToRgba4 } from '../presentation/render/room-painter.js';
import {
  blitRgbaKeyedTo565, paintRop4TimerHud565, paintRop4GameOverFrame565, applyRgbaOverlay565,
  paintRop4EndingQuicksave565,
} from '../presentation/render/index.js';
import { umRand4 as rop4MiniRand } from '../domain/rng.js';

const ROP4_EVENT_TEXT_OPS = new Set([55, 56, 57, 58, 61, 63, 65, 66, 67, 69, 71, 72, 73, 74, 78]);
const ROP4_EVENT_HIDING_WAITS = new Set(['minigame', 'qte', 'battle', 'battleCheck', 'quicksave', 'gameover', 'credits', 'popup', 'episodebuy']);
// [p4-H6] Cursor reticle art staged per Cursor::LoadRes @0x60508: hand df1876_0,
// foot df1877_0, effect df1878_0 (decoded with exact EOF by the committed parsers).
const CURSOR_ART_STAGED = Object.freeze({ 0: 'df1876_0', 1: 'df1877_0', 2: 'df1878_0' });

/** @param {any} host @returns {void} */
export function createRop4Surfaces(host) {
  installSurfaceCaches(host);
  installSurfacePaint(host);
  installSurfaceOverlays(host);
  installSurfaceMapSetBack(host);
  installSurfaceTimerHud(host);
  installSurfaceCursor(host);
  installSurfaceTail(host);
  installEventController(host);
  installMiniController(host);
  installQteController(host);
  installGameOverController(host);
  installCreditsController(host);
  installEndingController(host);
  installSurfacePump(host);
  installSurfaceSync(host);
}

/** @param {any} host @returns {any} */
function installSurfaceCaches(host) {
  const hostBudget = PACK_MEMORY_BUDGETS[4];
  host.childCache = new BoundedAssetCache({
    maxBytes: Math.floor(hostBudget * 0.34),
    sizeOf: (kids) => (Array.isArray(kids) ? kids.reduce((a, k) => a + (k?.rgba?.byteLength ?? 0), 0) : 64),
  });
  host.rasterCanvases = new BoundedAssetCache({
    maxBytes: Math.floor(hostBudget * 0.34),
    autoReleaseDrawable: true,
  });
  host.cursorCanvases = new BoundedAssetCache({
    maxBytes: Math.floor(hostBudget * 0.08),
    autoReleaseDrawable: true,
  });
  host.stagedChildren = /** @param {any} asset @returns {any} */ (asset) => stagedChildren(host, asset);
  host.stagedChild = /** @param {any} asset @param {any} child @returns {any} */ (asset, child = 0) => stagedChild(host, asset, child);
  host.rasterCanvas = /** @param {any} raster @returns {any} */ (raster) => rasterCanvas(host, raster);
  host.publishSurface = /** @param {any} key @param {any} value @returns {any} */ (key, value) => publishSurface(host, key, value);
  host.liveFrame = () => ({ w: Number(host.canvas.width) || 400, h: Number(host.canvas.height) || 240 });
  host.canvasCtx = () => (typeof host.canvas.getContext === 'function' ? host.canvas.getContext('2d') : null);
  host.tailGone = () => !host.gate.isCurrent(host.token) || !host.rop4Boot;
}

/** @param {any} host @param {any} asset @returns {Promise<any>} */
async function stagedChildren(host, asset) {
  if (host.childCache.has(asset)) return host.childCache.get(asset);
  try {
    const doc = await host.fetchJson(`images/${asset}.json`);
    const kids = (doc?.children ?? []).map(/** @param {any} c @returns {any} */ (c) => (c
      ? { w: c.w, h: c.h, rgba: expandStagedChild(c) } : null));
    host.childCache.set(asset, kids);
    return kids;
  } catch {
    host.childCache.set(asset, []);
    return [];
  }
}

/** @param {any} host @param {any} asset @param {any} child @returns {Promise<any>} */
async function stagedChild(host, asset, child) {
  const kids = await host.stagedChildren(asset);
  return kids[child] ?? null;
}

/** @param {any} host @param {any} raster @returns {any} */
function rasterCanvas(host, raster) {
  if (!raster || !raster.rgba) return null;
  const key = raster.rgba;
  if (host.rasterCanvases.has(key)) return host.rasterCanvases.get(key);
  try {
    const cv = host.doc.createElement('canvas');
    cv.width = raster.w;
    cv.height = raster.h;
    const cx = cv.getContext('2d');
    cx.putImageData(new ImageData(new Uint8ClampedArray(raster.rgba), raster.w, raster.h), 0, 0);
    host.rasterCanvases.set(key, cv);
    return cv;
  } catch { return null; }
}

/** @param {any} host @param {any} key @param {any} value @returns {any} */
function publishSurface(host, key, value) {
  try {
    if (value === null || value === undefined) delete host.canvas.dataset[key];
    else host.canvas.dataset[key] = String(value);
  } catch { /* expected: dataset publish is best-effort */ }
}

/** @param {any} host @returns {any} */
function installSurfacePaint(host) {
  ensureEventBaseState(host);
  host.repaintFrame = () => repaintFrame(host);
  host.paintFrame = (args = {}) => paintFrame(host, args);
  host.frameExtraArgs = /** @param {any} args @returns {any} */ (args) => frameExtraArgs(host, args);
  host.dialogueRunsFor = /** @param {any} caption @returns {any} */ (caption) => dialogueRunsFor(host, caption);
}

/** @param {any} host @returns {Promise<any>} */
async function repaintFrame(host) {
  if (!host.gate.isCurrent(host.token) || !host.rop4Boot) return;
  if (host.canvas.dataset.rop4Phase !== 'game') return;
  try {
    await host.paintFrame({ ...host.lastFrameArgs });
  } catch { /* expected: a repaint may race a phase change */ }
}

/** @param {any} host @param {any} args @returns {Promise<any>} */
async function paintFrame(host, args) {
  if (!host.rop4Boot) return null;
  ensureEventBaseState(host);
  const bootAtStart = host.rop4Boot;
  host.lastFrameArgs = { ...args };
  host.eventCutinCheck({ repaint: false });
  const eventAtStart = host.rop4Event;
  const epochAtStart = host.eventEpoch;
  if (eventAtStart !== null) {
    args = { ...args, caption: null, dialogueRuns: null };
    markEventSnapDirty(host);
  }
  const cleanBase = !(typeof args.caption === 'string' && args.caption.length > 0);
  const seq = host.eventBaseSeq + 1;
  host.eventBaseSeq = seq;
  const receipt = { bootAtStart, epochAtStart, seq, cleanBase };
  let frame = null;
  if (host.renderer) {
    host.renderer.beginPresentBatch();
    try {
      frame = await paintSceneFrameAndReceipt(host, args, receipt);
      await host.paintFrameOverlays();
    } finally {
      host.renderer.endPresentBatch();
    }
    if (host.renderer._presentBatchDepth === 0) {
      host.renderer._presentDirty = false;
      host.renderer.present();
    }
    return frame;
  }
  frame = await paintSceneFrameAndReceipt(host, args, receipt);
  await host.paintFrameOverlays();
  return frame;
}

/** @param {any} host @param {any} args @param {any} receipt @returns {Promise<any>} */
async function paintSceneFrameAndReceipt(host, args, receipt) {
  const frame = await host.rop4Boot.paintSceneFrame({ ...args, ...host.frameExtraArgs(args) });
  if (frame?.evtSpr?.layer !== 'event') host.evtSprLast = frame?.evtSpr ?? null;
  if (receipt.cleanBase && frame?.painted !== false && host.rop4Boot === receipt.bootAtStart
    && receipt.epochAtStart === host.eventEpoch && receipt.seq === host.eventBaseSeq) {
    host.eventBaseCleanGen = receipt.seq;
  }
  return frame;
}

// [P4-A12] Backdrop ownership is two numbers, never retained event/boot
// objects: a paint generation counter and an epoch bumped when the active
// event mounts or closes. A clean landing (no dialogue caption, successful,
// same boot and epoch, still the newest generation) records its generation
// as the clean base; only then may a dirty snapshot capture, in that
// landing's own overlays. Ticks while a newer paint is pending therefore
// paint the presenter without capturing or consuming the dirty flag, and
// an older paint landing afterwards restores the committed snapshot.
/** @param {any} host @returns {any} */
function ensureEventBaseState(host) {
  if (typeof host.eventBaseSeq !== 'number' || !Number.isFinite(host.eventBaseSeq)) host.eventBaseSeq = 0;
  if (typeof host.eventBaseCleanGen !== 'number' || !Number.isFinite(host.eventBaseCleanGen)) host.eventBaseCleanGen = 0;
  if (typeof host.eventEpoch !== 'number' || !Number.isFinite(host.eventEpoch)) host.eventEpoch = 0;
  if (typeof host.eventSnapEpoch !== 'number' || !Number.isFinite(host.eventSnapEpoch)) host.eventSnapEpoch = -1;
}

/** @param {any} host @returns {any} */
function bumpEventEpoch(host) {
  ensureEventBaseState(host);
  host.eventEpoch += 1;
  host.eventBaseCleanGen = 0;
}

/** @param {any} host @returns {any} */
function markEventSnapDirty(host) {
  ensureEventBaseState(host);
  host.eventSnapDirty = true;
}

/** @param {any} host @returns {any} */
function eventSnapReusable(host) {
  if (host.eventSnap === null || host.eventSnap === undefined || host.eventSnapDirty) return false;
  ensureEventBaseState(host);
  if (host.eventSnapEpoch === -1) {
    host.eventSnapEpoch = host.eventEpoch;
    return true;
  }
  return host.eventSnapEpoch === host.eventEpoch;
}

/** @param {any} host @returns {any} */
function eventSnapCaptureReady(host) {
  ensureEventBaseState(host);
  return host.eventBaseCleanGen === host.eventBaseSeq;
}

/** @param {any} host @param {any} args @returns {any} */
function frameExtraArgs(host, args) {
  const extra = {};
  if (!('textMode' in args)) {
    const dlg = host.rop4Boot.session.dialogue;
    if (Number.isInteger(dlg?.mode)) extra.textMode = dlg.mode;
    else {
      const fx = [...host.rop4Boot.session.effects].reverse()
        .find((e) => e?.type === 'dialogue' && Number.isInteger(e?.mode));
      if (fx) extra.textMode = fx.mode;
    }
  }
  if (!('debugOverlay' in args)) extra.debugOverlay = host.inspect === true;
  if (!('cursor' in args)) extra.cursor = host.rop4Cursor?.blk ? { blk: host.rop4Cursor.blk } : null;
  if (!('frameClockMs' in args)) extra.frameClockMs = host.effectiveClockMs();
  if (!('framePeriodMs' in args)) extra.framePeriodMs = host.pumpPeriodNow();
  if (!('evtSprLayer' in args)) extra.evtSprLayer = host.eventPaints() ? 'event' : 'room';
  if (!('dialogueRuns' in args) && typeof args.caption === 'string' && args.caption.length > 0) {
    const runs = host.dialogueRunsFor(args.caption);
    if (runs) extra.dialogueRuns = runs;
  }
  return extra;
}

/** @param {any} host @param {any} caption @returns {any} */
function dialogueRunsFor(host, caption) {
  try {
    const fx = [...host.rop4Boot.session.effects].reverse()
      .find((e) => e?.type === 'dialogue' && e?.hex);
    if (!fx) return null;
    const laid = host.rop4Boot.layoutDialogueHex(fx.hex, 'paint-runs',
      Number(host.canvas.width) > 0 ? Number(host.canvas.width) : undefined);
    const page0 = laid?.pages?.[0] ?? null;
    if (page0 && page0.lines.map(/** @param {any} l @returns {any} */ (l) => l.text).join('\n') === caption) {
      return page0.lines.map(/** @param {any} l @returns {any} */ (l) => (l.runs?.length ? l.runs : l.text));
    }
  } catch { /* expected: runs stay unset, the caption still paints unwrapped */ }
  return null;
}

/** @param {any} host @returns {any} */
function installSurfaceOverlays(host) {
  host.paintFrameOverlays = () => paintFrameOverlays(host);
}

/** @param {any} host @returns {Promise<any>} */
async function paintFrameOverlays(host) {
  try {
    if (host.canvas.dataset.rop4Phase !== 'game') return;
    const ctx = typeof host.canvas.getContext === 'function' ? host.canvas.getContext('2d') : null;
    if (!host.renderer && (!ctx || typeof ctx.getImageData !== 'function')) return;
    host.paintMapSetBackTail(ctx);
    host.hudPaintTail(ctx);
    host.eventPaint(ctx);
    host.miniPaint(ctx);
    await host.paintTimerHudTail(ctx);
    await host.paintCursorTail(ctx);
    host.quickSavePaint?.(); // [P4-G02] the Form-13 popup repaints over every room repaint while it is up
  } catch { /* expected: overlays never break a paint */ }
}

/** @param {any} host @returns {any} */
function installSurfaceMapSetBack(host) {
  host.paintMapSetBackTail = /** @param {any} ctx @returns {any} */ (ctx) => paintMapSetBackTail(host, ctx);
}

/** @param {any} host @returns {any} */
function mapSetBackWanted(host) {
  const s = host.rop4Boot?.session;
  const hudF = host.frontMount.hud.live ? host.frontMount.hud.frame : null;
  return Boolean(s?.game?.mapSetBack4) && host.rop4Mini === null
    && !ROP4_EVENT_HIDING_WAITS.has(s.wait ?? '') && Boolean(hudF) && hudF.state === 3;
}

/** @param {any} host @returns {any} */
function loadMapSetBack(host) {
  if (host.mapSetBackLoading) return;
  host.mapSetBackLoading = true;
  const m = createMapSetBack({ assets: createUiAssets({ fetchJson: /** @param {any} p @returns {any} */ (p) => host.fetchJson(String(p).replace(/^assets4\//, '')), root: 'assets4' }) });
  m.preload().then(() => { host.mapSetBack = m; void host.repaintFrame(); }).catch(() => { host.mapSetBackLoading = false; });
}

/** @param {any} host @param {any} fx @param {any} dims @returns {any} */
function stepMapSetBack(host, fx, dims) {
  const nowFrame = host.effectiveClockMs();
  const period = host.pumpPeriodNow();
  const n = host.mapSetBackFrame === null ? 1 : Math.max(0, Math.min(64, Math.floor((nowFrame - host.mapSetBackFrame) / period)));
  host.mapSetBackFrame = host.mapSetBackFrame === null || n === 64 ? nowFrame : host.mapSetBackFrame + n * period;
  for (let i = 0; i < n; i += 1) host.mapSetBack.step({ curY: fx.curY, viewH: fx.viewH, imgH: dims.h });
}

/** @param {any} host @param {any} ctx @returns {any} */
function paintMapSetBackTail(host, ctx) {
  if (!mapSetBackWanted(host)) {
    host.mapSetBackFrame = null; return;
  }
  if (host.mapSetBack === null) {
    loadMapSetBack(host);
    return;
  }
  const fx = host.rop4Boot.session.game.cameraFx4;
  let dims = null;
  try { dims = host.rop4Boot.roomDims(); } catch { dims = null; }
  if (!fx || !dims) return;
  stepMapSetBack(host, fx, dims);
  const ops = host.mapSetBack.lastOps;
  if (ops === null) return;
  if (host.renderer) {
    applyRgbaOverlay565(host.renderer.fb, /** @param {any} rgba @param {any} w @param {any} h @returns {any} */ (rgba, w, h) => host.mapSetBack.paint(rgba, ops, w, h));
    return;
  }
  const img = ctx.getImageData(0, 0, host.canvas.width, host.canvas.height);
  host.mapSetBack.paint(img.data, ops, host.canvas.width, host.canvas.height);
  ctx.putImageData(img, 0, 0);
}

/** @param {any} host @returns {any} */
function installSurfaceTimerHud(host) {
  host.paintTimerHudTail = /** @param {any} ctx @returns {any} */ (ctx) => paintTimerHudTail(host, ctx);
}

/** @param {any} host @param {any} ctx @returns {Promise<any>} */
async function paintTimerHudTail(host, ctx) {
  const s = host.rop4Boot.session;
  const t = s.game?.insTimer4 ?? null;
  const show = (s.timerShow4 | 0) !== 0;
  const run = !!t && (t.runFlag | 0) !== 0;
  s.timerHold4 = host.timerHoldNow();
  if (s.wait !== 'minigame' && s.wait !== 'qte') { delete host.canvas.dataset.rop4TimerHud; return; }
  if (!show || !run || !s.timerRunning4()) { delete host.canvas.dataset.rop4TimerHud; return; }
  const resolved = await resolveTimerHudPlan(host, s);
  if (resolved === null) return;
  const receipt = host.renderer
    ? paintRop4TimerHud565(host.renderer.fb, resolved.plan, { frame: resolved.frame, strip: resolved.strip })
    : paintRoP4TimerHud(ctx, resolved.plan, { frame: resolved.frame, strip: resolved.strip });
  host.canvas.dataset.rop4TimerHud = `${resolved.plan.text}:${receipt.painted}`;
}

/** @param {any} host @param {any} s @returns {Promise<any>} */
async function resolveTimerHudPlan(host, s) {
  const [frame, strip] = await Promise.all([
    host.stagedChild('df2119_0', 0), host.stagedChild('df2120_0', 0),
  ]);
  if (!frame || !strip) return null;
  const remaining = s.timerRemain4(host.effectiveClockMs());
  if (remaining === null) return null;
  const plan = buildRoP4TimerHud({
    w: Number(host.canvas.width), h: Number(host.canvas.height),
    remainingMs: remaining, show: 1, run: 1, stripW: strip.w, stripH: strip.h,
  });
  return { plan, frame, strip };
}

/** @param {any} host @returns {any} */
function installSurfaceCursor(host) {
  host.paintCursorTail = /** @param {any} ctx @returns {any} */ (ctx) => paintCursorTail(host, ctx);
}

/** @param {any} host @param {any} ctx @returns {Promise<any>} */
async function paintCursorTail(host, ctx) {
  if (!host.rop4Cursor) return;
  if (host.rop4Cursor.blk) { host.canvas.dataset.rop4CursorPaint = 'native:room-frame'; return; }
  if (host.canvas.dataset.rop4EndingPrompt !== undefined) return;
  const art = host.rop4Cursor.art ?? { s14: 0, s15: 0, s16: 0 };
  const name = cursorArtRecordName4(art);
  if (host.renderer) {
    await paintCursorTailFb(host, art, name);
    return;
  }
  const stagedArt = await resolveCursorArt(host, art, name);
  const plan = buildRoP4CursorPaint4(/** @type {any} */ ({
    cursor: cursorScreenPoint(host),
    drawGate: host.rop4Cursor.drawGate ?? 1,
    art,
    stagedArt,
    canvasW: Number(host.canvas.width) > 0 ? Number(host.canvas.width) : null,
    canvasH: Number(host.canvas.height) > 0 ? Number(host.canvas.height) : null,
  }));
  paintRoP4Cursor(ctx, plan);
  host.canvas.dataset.rop4CursorPaint = `${plan.art.name}:${plan.art.status}:${plan.pixelCalls.length}`;
}

/** @param {any} host @param {any} art @param {any} name @returns {Promise<any>} */
async function paintCursorTailFb(host, art, name) {
  const child = await resolveCursorChild(host, art, name);
  const plan = buildRoP4CursorPaint4(/** @type {any} */ ({
    cursor: cursorScreenPoint(host),
    drawGate: host.rop4Cursor.drawGate ?? 1,
    art,
    stagedArt: child ? { [name]: child } : {},
    canvasW: Number(host.canvas.width) > 0 ? Number(host.canvas.width) : null,
    canvasH: Number(host.canvas.height) > 0 ? Number(host.canvas.height) : null,
  }));
  if (plan.pixelCalls.length > 0) {
    blitRgbaKeyedTo565(host.renderer.fb, child, plan.rect.x, plan.rect.y);
  }
  host.canvas.dataset.rop4CursorPaint = `${plan.art.name}:${plan.art.status}:${plan.pixelCalls.length}`;
}

/** @param {any} host @returns {any} */
function cursorScreenPoint(host) {
  const cam = host.rop4Boot?.session?.game?.cameraFx4;
  const offX = cam ? cam.viewX - cam.curX : 0;
  const offY = cam ? cam.viewY - cam.curY : 0;
  return { x: host.rop4Cursor.cursor.x + offX, y: host.rop4Cursor.cursor.y + offY };
}

/** @param {any} host @param {any} art @param {any} name @returns {Promise<any>} */
async function resolveCursorArt(host, art, name) {
  const cached = host.cursorCanvases.get(name);
  if (cached !== undefined) return cached === null ? {} : { [name]: cached };
  if (!CURSOR_ART_STAGED[0] && !CURSOR_ART_STAGED[1] && !CURSOR_ART_STAGED[2]) return {};
  const slot = (art.s14 | 0) === 2 ? 1 : (art.s14 | 0) === 3 ? 2 : 0;
  const asset = CURSOR_ART_STAGED[slot] ?? CURSOR_ART_STAGED[0];
  const kids = asset ? await host.stagedChildren(asset) : [];
  if (kids.length === 0) { host.cursorCanvases.set(name, null); return {}; }
  const cell = (((art.s16 | 0) % kids.length) + kids.length) % kids.length;
  const cv = host.rasterCanvas(kids[cell]);
  host.cursorCanvases.set(name, cv ?? null);
  return cv ? { [name]: cv } : {};
}

/** @param {any} host @param {any} art @param {any} name @returns {Promise<any>} */
async function resolveCursorChild(host, art, name) {
  const cached = host.cursorCanvases.get(name);
  if (cached !== undefined) return cached;
  const slot = (art.s14 | 0) === 2 ? 1 : (art.s14 | 0) === 3 ? 2 : 0;
  const asset = CURSOR_ART_STAGED[slot] ?? CURSOR_ART_STAGED[0];
  const kids = asset ? await host.stagedChildren(asset) : [];
  if (kids.length === 0) { host.cursorCanvases.set(name, null); return null; }
  const cell = (((art.s16 | 0) % kids.length) + kids.length) % kids.length;
  const child = kids[cell] ?? null;
  host.cursorCanvases.set(name, child);
  return child;
}

/** @param {any} host @returns {any} */
function installSurfaceTail(host) {
  host.surfaceTail = () => surfaceTail(host);
}

/** @param {any} host @returns {Promise<any>} */
async function surfaceTail(host) {
  if (!host.gate.isCurrent(host.token) || !host.rop4Boot) return null;
  const after = host.rop4Boot.runToIdle(host.rop4LiveDrain);
  host.rop4Boot.syncSceneFromVm();
  let frame = null;
  try {
    frame = await host.paintFrame({ caption: after.dialogue?.caption ?? null });
  } catch { /* expected: the tail still publishes */ }
  if (host.tailGone()) return after;
  host.publishDrain({ ...after, sceneId: host.rop4Boot.currentSceneId }, frame);
  host.drainAudio();
  return after;
}

/** @param {any} host @returns {any} */
function installEventController(host) {
  host.eventWanted = () => eventWanted(host);
  host.eventStringBytes = /** @param {any} id @returns {any} */ (id) => eventStringBytes(host, id);
  host.ensureEventPresenter = () => ensureEventPresenter(host);
  host.eventSync = () => eventSync(host);
  host.cutinMounting = () => cutinMounting(host);
  host.eventCutinCheck = /** @param {any} args @returns {any} */ (args) => eventCutinCheck(host, args);
  host.cutinInputApply = () => cutinInputApply(host);
  host.cutinProcess = () => cutinProcess(host);
  host.eventClose = /** @param {any} args @returns {any} */ (args) => eventClose(host, args);
  host.eventSelectClosed = () => eventSelectClosed(host);
  host.eventResume = () => eventResume(host);
  host.eventHidden = () => eventHidden(host);
  host.eventPaints = () => host.rop4Event !== null && !eventHidden(host);
  host.evtSprEnsure = () => evtSprEnsure(host);
  host.routePublish = /** @param {any} ev @returns {any} */ (ev) => routePublish(host, ev);
  host.eventStep = () => eventStep(host);
  host.eventPaint = /** @param {any} ctx @returns {any} */ (ctx) => eventPaint(host, ctx);
  host.eventPointer = /** @param {any} kind @param {any} x @param {any} y @returns {any} */ (kind, x, y) => eventPointer(host, kind, x, y);
  host.battleApplyEffects = () => battleApplyEffects(host);
}

/** @param {any} host @returns {any} */
function eventWanted(host) {
  const session = host.rop4Boot?.session;
  if (!session) return null;
  if (session.wait === 'select' && session.select && Number.isInteger(session.select.opcode)) return selectWanted(session.select);
  if (session.wait === 'battleCheck') return effectWanted(session, 'battleCheck', 'eye', 25, /** @param {any} fx @returns {any} */ (fx) => [(fx.operands?.[0] ?? 0) & 0xff]);
  if (session.wait === 'qte') return effectWanted(session, 'qteStart', 'qte', 38, /** @param {any} fx @returns {any} */ (fx) => [...(fx.operands ?? [])].map((v) => v & 0xff));
  if (session.wait === 'battle') return effectWanted(session, 'battleStart', 'battle', 60, /** @param {any} fx @returns {any} */ (fx) => [...(fx.operands ?? [])].map((v) => v & 0xff));
  if (session.wait === 'route' && session.route && host.content.routeSelect?.[session.route.routeId]) {
    return { kind: 'route', key: session.route, op: 0x29, bytes: [session.route.routeId & 0xff] };
  }
  if (session.wait === 'cutin' && session.cutin && session.cutin !== host.cutinUnmounted) {
    return { kind: 'cutin', key: session.cutin, op: 64, bytes: [session.cutin.image & 0xff, session.cutin.frames & 0xff] };
  }
  if (session.wait === 'dialogue') return dialogueWanted(session);
  return null;
}

/** @param {any} sel @returns {any} */
function selectWanted(sel) {
  const withText = sel.opcode === 106 || sel.opcode === 107;
  const bytes = [sel.timerSec & 0xff];
  if (withText) bytes.push(sel.stimMode === 1 ? 1 : 0, sel.question?.textId ?? 0);
  for (const o of sel.options) bytes.push(o.textId & 0xff);
  bytes.push(sel.groupBase & 0xff);
  return { kind: 'select', key: sel, op: sel.opcode, bytes };
}

/** @param {any} session @param {any} type @param {any} kind @param {any} op @param {any} bytesOf @returns {any} */
function effectWanted(session, type, kind, op, bytesOf) {
  const fx = [...session.effects].reverse().find((e) => e?.type === type && (type !== 'battleCheck' || e?.applied === true));
  if (!fx) return null;
  return { kind, key: fx, op, bytes: bytesOf(fx) };
}

/** @param {any} session @returns {any} */
function dialogueWanted(session) {
  const fx = [...session.effects].reverse().find((e) => e?.type === 'dialogue' && e?.hex);
  if (!fx || !ROP4_EVENT_TEXT_OPS.has(fx.opcode)) return null;
  return { kind: 'dialogue', key: fx, op: fx.opcode, bytes: [...(fx.operands ?? [])].map((v) => v & 0xff) };
}

/** @param {any} host @param {any} id @returns {any} */
function eventStringBytes(host, id) {
  const session = host.rop4Boot?.session;
  const map = session?.mapsById?.get(session.mapId);
  const entry = map?.strings?.entries?.find(/** @param {any} e @returns {any} */ (e) => e.id === id);
  if (!entry?.hex) return null;
  const out = Uint8Array.from(entry.hex.match(/../g) ?? [], (h) => parseInt(h, 16));
  const z = out.indexOf(0);
  return z < 0 ? out : out.subarray(0, z);
}

/** @param {any} host @returns {Promise<any>} */
async function ensureEventPresenter(host) {
  if (host.eventPresenter !== null) return host.eventPresenter;
  const font = getNativeMxFont();
  const enc = createCp949Encoder(font);
  const tko = await host.fetchJson('data/t_ko.json');
  host.eventPresenter = await createEventPresenter(/** @type {any} */ ({
    fetchJson: /** @param {any} p @returns {any} */ (p) => host.fetchJson(String(p).replace(/^assets4\//, '')),
    root: 'assets4', clock: host.effectiveClockMs, font, patchPolicy: host.patchPolicy,
    hero: () => (Number.isInteger(host.rop4Boot?.session?.game?.heroChar) ? host.rop4Boot.session.game.heroChar : 0),
    costume: /** @param {any} part @param {any} ch @returns {any} */ (part, ch) => host.rop4Boot?.session?.costume4?.(part, ch) ?? 0,
    charName: /** @param {any} id @returns {any} */ (id) => enc(String(host.content.chars?.[id]?.name ?? '')),
    npcName: /** @param {any} id @returns {any} */ (id) => enc(String(tko?.strings?.[0x130 + id] ?? '')),
    route: {
      raw: /** @param {any} row @returns {any} */ (row) => host.content.routeSelect[row].raw,
      roomName: /** @param {any} i @returns {any} */ (i) => enc(String(host.content.rooms?.[i]?.name ?? '')),
      roomEpisode: /** @param {any} i @returns {any} */ (i) => host.content.rooms?.[i]?.episode ?? 0,
    },
  }));
  return host.eventPresenter;
}

/** @param {any} host @returns {Promise<any>} */
async function eventSync(host) {
  if (!host.gate.isCurrent(host.token) || !host.rop4Boot) return;
  if (host.eventLoading) { host.eventSyncAgain = true; return; }
  host.eventCutinCheck({ repaint: true });
  host.battleApplyEffects();
  releaseStaleBattle(host);
  const want = host.eventWanted();
  if (want === null) { closeStaleEvent(host); return; }
  if (host.rop4Event !== null && host.rop4Event.key === want.key) return;
  await mountWantedEvent(host, want);
}

/** @param {any} host @returns {any} */
function releaseStaleBattle(host) {
  if (host.rop4Event?.presenter.battle?.active && host.battleMap !== null && host.battleMap !== host.rop4Boot.session.mapId) {
    host.rop4Event.presenter.battleRelease();
    host.battleMap = null;
  }
}

/** @param {any} host @param {any} want @returns {Promise<any>} */
async function mountWantedEvent(host, want) {
  const wantBoot = host.rop4Boot;
  const wantSess = wantBoot.session;
  const wantQte = want.kind === 'qte' ? wantSess?.qte ?? null : null;
  host.eventLoading = true;
  try {
    const presenter = await host.ensureEventPresenter();
    if (!sameEventWanted(host, want, wantBoot)) return;
    await prepareEvent(host, want, presenter);
    if (!sameEventWanted(host, want, wantBoot)) return;
    mountEvent(host, want, presenter, wantSess);
  } catch (error) {
    handleEventMountError(host, error, want, wantBoot, wantSess, wantQte);
  } finally {
    host.eventLoading = false;
    if (host.eventSyncAgain) { host.eventSyncAgain = false; void host.eventSync(); }
  }
}

/** @param {any} host @param {any} want @param {any} wantBoot @returns {any} */
function sameEventWanted(host, want, wantBoot) {
  if (!host.gate.isCurrent(host.token) || host.rop4Boot !== wantBoot) return false;
  const again = host.eventWanted();
  return again !== null && again.key === want.key;
}

/** @param {any} host @returns {any} */
function closeStaleEvent(host) {
  const w = host.rop4Boot.session.wait;
  if ((w === null || w === undefined || w === 'dialogue') && !host.rop4Event?.presenter.battle?.active) host.eventClose();
}

/** @param {any} host @param {any} want @param {any} presenter @returns {Promise<any>} */
async function prepareEvent(host, want, presenter) {
  if (want.kind === 'dialogue' || want.kind === 'battle' || want.kind === 'qte' || want.kind === 'eye' || want.kind === 'route' || want.kind === 'cutin') {
    await presenter.prepare(want.op, want.bytes);
  }
  await presenter.prepareContainers(await host.rop4Boot.evtSprPrepare());
}

/** @param {any} host @param {any} want @param {any} presenter @param {any} session @returns {any} */
function mountEvent(host, want, presenter, session) {
  let dims = { w: 324, h: 240 };
  try { dims = host.rop4Boot.roomDims(); } catch { /* expected: the room was not painted yet, use the playfield */ }
  presenter.begin({
    view: presenter.viewFor(dims.w, dims.h),
    getString: host.eventStringBytes,
    sinks: eventSinks(host, presenter, session),
  });
  const fresh = host.rop4Event === null;
  host.rop4Event = { presenter, key: want.key, kind: want.kind, op: want.op, bytes: want.bytes, released: false, fxMark: session.effects.length };
  if (fresh) {
    let k = session.effects.length - 1;
    while (k > 0 && ['textParams', 'effectSlots'].includes(session.effects[k - 1]?.type)) k -= 1;
    host.eventFxMark = k;
  }
  applyEventEffects(host, presenter, session);
  dispatchEventKind(host, want, presenter, session);
  host.canvas.dataset.rop4Event = `${want.kind}:${want.op}`;
  bumpEventEpoch(host);
  markEventSnapDirty(host);
  host.pumpEnsure();
  void host.repaintFrame();
}

/** @param {any} host @param {any} presenter @param {any} session @returns {any} */
function applyEventEffects(host, presenter, session) {
  for (const e of session.effects.slice(host.eventFxMark)) {
    if (e?.type === 'effectSlots') presenter.em.fm.releaseAllFaceData();
    else if (e?.type === 'textParams') presenter.em.textParams((e.operands ?? []).map(/** @param {any} v @returns {any} */ (v) => v & 0xff));
  }
  host.eventFxMark = session.effects.length;
}

/** @param {any} host @param {any} want @param {any} presenter @param {any} session @returns {any} */
function dispatchEventKind(host, want, presenter, session) {
  switch (want.kind) {
    case 'select': presenter.select(want.op, want.bytes); break;
    case 'battle': host.battleMap = session.mapId; presenter.battleStart(want.bytes); break;
    case 'eye': presenter.eyeStart(want.bytes); break;
    case 'route': presenter.routeStart(want.bytes); break;
    case 'qte': startQteEvent(host, presenter, want); break;
    case 'cutin':
      presenter.em.startVmCutin(want.op, want.bytes, want.key);
      presenter.render();
      break;
    default: presenter.text(want.op, want.bytes);
  }
}

/** @param {any} host @param {any} presenter @param {any} want @returns {any} */
function startQteEvent(host, presenter, want) {
  presenter.qteStart(want.bytes);
  host.publishSurface('rop4QteRegion', JSON.stringify({ x: 0, y: 0, w: 400 - 0x28, h: 240 }));
  delete host.canvas.dataset.rop4QteFreed;
}

/** @param {any} host @param {any} presenter @param {any} session @returns {any} */
function eventSinks(host, presenter, session) {
  return {
    gotoMenu: () => { /* expected: EventMgr::GotoCharacterMenu @0x80428 is the host menu lane */ },
    switchWrite: () => writeSelect(host, presenter, session),
    closed: () => { void host.eventSelectClosed(); },
    se: /** @param {any} id @returns {any} */ (id) => { void host.uiSfx(id, 'event'); },
    routePick: /** @param {any} index @param {any} dst @returns {any} */ (index, dst) => { host.routePick = { index, dst }; return true; },
    getParam0: () => session.game.paramBytes4?.[0] ?? 0,
    setParam0: () => {},
    rand: rop4MiniRand,
    timerPaused: () => (session.game?.insTimer4?.paused ?? 0) !== 0,
    timerPause: () => {},
    qteVerdict: /** @param {any} v @returns {any} */ (v) => host.eventQteVerdict(v),
    cutinKey: () => { host.cutinInput = 'key'; },
    cutinSkip: () => { host.cutinInput = 'skip'; },
    evtSprite: /** @param {any} g @returns {any} */ (g) => eventSpriteSink(host, presenter, g),
  };
}

/** @param {any} host @param {any} presenter @param {any} session @returns {any} */
function writeSelect(host, presenter, session) {
  const ev = host.rop4Event;
  if (!ev || ev.kind !== 'select') return;
  const cur = presenter.em.select.cur;
  try { session.commitSelect4(cur, ev.key.id); } catch (error) { host.canvas.dataset.rop4TapError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 300); }
}

/** @param {any} host @param {any} presenter @param {any} g @returns {any} */
function eventSpriteSink(host, presenter, g) {
  const unit = host.rop4Boot?.evtSprUnit() ?? null;
  if (unit === null) { host.evtSprLast = null; return; }
  let unready = unit.missing.length > 0;
  for (const o of unit.ops) {
    if (o.op !== 'fill' && !presenter.hasContainer(o.rec)) { unready = true; continue; }
    g.push({ ...o });
  }
  if (unready) host.evtSprEnsure();
  host.evtSprLast = Object.freeze({ ...evtSprReceipt(unit), layer: 'event', painted: !unready });
}

/** @param {any} host @param {any} error @param {any} want @param {any} wantBoot @param {any} wantSess @param {any} wantQte @returns {any} */
function handleEventMountError(host, error, want, wantBoot, wantSess, wantQte) {
  if (!host.gate.isCurrent(host.token) || host.rop4Boot !== wantBoot || host.rop4Boot.session !== wantSess) return;
  host.canvas.dataset.rop4TapError = `event-frame:${String((/** @type {any} */ (error))?.message ?? error).slice(0, 240)}`;
  const again = host.eventWanted();
  if (again === null || again.key !== want.key) return;
  if (want.kind === 'cutin') host.cutinUnmounted = want.key;
  host.eventClose();
  if (want.kind === 'eye') {
    try { host.rop4Boot.session.resolveBattleCheck(); host.rop4Boot.syncSceneFromVm(); void host.surfaceTail(); } catch { /* expected: released */ }
  }
  if (want.kind === 'qte') failQteMount(host, wantQte);
}

/** @param {any} host @param {any} wantQte @returns {any} */
function failQteMount(host, wantQte) {
  try {
    if (host.rop4Boot.session.wait === 'qte' && host.rop4Boot.session.qte != null && host.rop4Boot.session.qte === wantQte) {
      host.rop4Boot.session.resolveQte(false);
      host.rop4Boot.syncSceneFromVm();
    }
    void host.surfaceTail();
  } catch (error) { host.canvas.dataset.rop4TapError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 300); }
}

/** @param {any} host @returns {any} */
function cutinMounting(host) {
  const s = host.rop4Boot?.session;
  return Boolean(s && s.wait === 'cutin' && s.cutin && host.rop4Event?.key !== s.cutin && host.cutinUnmounted !== s.cutin);
}

/** @param {any} host @param {any} _ @returns {any} */
function eventCutinCheck(host, { repaint }) {
  const ev = host.rop4Event;
  if (ev === null || ev.kind !== 'cutin' || ev.released || !host.rop4Boot) return false;
  const s = host.rop4Boot.session;
  if (s.wait === 'cutin' && s.cutin === ev.key) return false;
  const end = s.effects.slice(ev.fxMark).reverse().find(/** @param {any} e @returns {any} */ (e) => e?.type === 'cutinFree') ?? null;
  const skip = end?.via === 'MovieSkip';
  ev.released = true;
  ev.key = null;
  ev.updated = false;
  ev.presenter.em?.cutinRelease(skip ? 'skip' : 'free', ev.bytes[1] === 1 ? -1 : 0);
  if (host.eventWanted() === null) host.eventClose({ repaint });
  else if (skip) ev.presenter.render();
  return true;
}

/** @param {any} host @returns {any} */
function cutinInputApply(host) {
  const k = host.cutinInput;
  host.cutinInput = null;
  if (!host.rop4Boot || host.rop4Boot.session.wait !== 'cutin') return;
  if (k === 'key') host.rop4Boot.session.cutinKey4();
  else if (k === 'skip') queueMicrotask(() => { void host.keySkipRelease(); });
}

/** @param {any} host @returns {any} */
function cutinProcess(host) {
  const ev = host.rop4Event;
  if (!ev || ev.kind !== 'cutin' || ev.released || host.eventLoading || host.rop4Boot.session.wait !== 'cutin') return;
  ev.updated = false;
  try {
    ev.updated = ev.presenter.update();
  } catch (error) {
    ev.updated = true;
    host.canvas.dataset.rop4TapError = `event-frame:${String((/** @type {any} */ (error))?.message ?? error).slice(0, 240)}`;
  }
  const k = host.cutinInput;
  host.cutinInput = null;
  if (k === 'key') host.rop4Boot.session.cutinKey4();
  else if (k === 'skip') { host.rop4Boot.session.setSkipEvent(true); host.cutinSkipInTick = true; }
}

/** @param {any} host @param {any} _ @returns {any} */
function eventClose(host, { repaint = true } = {}) {
  if (host.rop4Event === null) return;
  host.rop4Event.presenter.close();
  host.rop4Event = null;
  host.eventSnap = null;
  bumpEventEpoch(host);
  host.eventSnapEpoch = -1;
  delete host.canvas.dataset.rop4Event;
  delete host.canvas.dataset.rop4QteRegion;
  delete host.canvas.dataset.rop4Route;
  host.routePick = null;
  if (repaint) void host.repaintFrame();
}

/** @param {any} host @returns {Promise<any>} */
async function eventSelectClosed(host) {
  const ev = host.rop4Event;
  if (!ev || ev.kind !== 'select' || ev.released) return;
  ev.released = true;
  try {
    host.rop4Boot.session.releaseSelect4(ev.key.id);
  } catch (error) { host.canvas.dataset.rop4TapError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 300); }
  await host.eventResume();
}

/** @param {any} host @returns {Promise<any>} */
async function eventResume(host) {
  const after = host.rop4Boot.runToIdle(host.rop4LiveDrain);
  host.rop4Boot.syncSceneFromVm();
  host.rop4Event.key = null;
  const w = host.rop4Boot.session.wait;
  host.battleApplyEffects();
  if (w !== 'dialogue' && w !== 'select' && !host.rop4Event?.presenter.battle?.active) host.eventClose({ repaint: false });
  let frame = null;
  try { frame = await host.paintFrame({ caption: after.dialogue?.caption ?? null }); } catch { /* expected: the tail still publishes */ }
  if (host.tailGone()) return;
  host.publishDrain({ ...after, sceneId: host.rop4Boot.currentSceneId }, frame);
  host.drainAudio();
}

/** @param {any} host @returns {any} */
function eventHidden(host) {
  const w = host.rop4Boot?.session?.wait ?? '';
  if (w === 'battle' || w === 'qte') return false;
  if (w === 'battleCheck') return false;
  return ROP4_EVENT_HIDING_WAITS.has(w);
}

/** @param {any} host @returns {any} */
function evtSprEnsure(host) {
  if (host.evtSprEnsuring || !host.rop4Boot) return;
  host.evtSprEnsuring = true;
  host.rop4Boot.evtSprPrepare()
    .then(/** @param {any} names @returns {any} */ (names) => host.eventPresenter?.prepareContainers(names))
    .catch(() => { /* expected: the receipt keeps naming the missing sprite */ })
    .finally(() => { host.evtSprEnsuring = false; markEventSnapDirty(host); void host.repaintFrame(); });
}

/** @param {any} unit @returns {any} */
function evtSprReceipt(unit) {
  return { draw: '@0x837d4', arm: '@0x8abfc', draws: unit.draws, ops: unit.ops.length, missing: unit.missing, unpainted: unit.unpainted };
}

/** @param {any} host @param {any} ev @returns {any} */
function routePublish(host, ev) {
  const em = ev.presenter.em;
  const r = em?.route;
  if (!r || !r.active || r.st !== 1 || !r.menu) { delete host.canvas.dataset.rop4Route; return; }
  const b = ev.presenter.routeButtons();
  const parked = host.rop4Boot.session.route;
  if (!b || !parked) { delete host.canvas.dataset.rop4Route; return; }
  const cur = r.menu.getCurSel();
  host.canvas.dataset.rop4Route = JSON.stringify({
    routeId: parked.routeId, count: parked.count, state: r.st, cur,
    bars: parked.dsts.map(/** @param {any} dst @param {any} index @returns {any} */ (dst, index) => ({ index, dst, rect: index === cur ? b.ok : (index > cur ? b.right : b.left) })),
    buttons: b,
  });
}

/** @param {any} host @returns {any} */
function eventStep(host) {
  const ev = host.rop4Event;
  if (ev === null || host.eventLoading || eventHidden(host)) return;
  if (host.eventCutinCheck({ repaint: true })) return;
  if (ev.kind === 'cutin' && !ev.released) ev.presenter.em.cutinSync(host.rop4Boot.session.cutin);
  if (ev.updated) { ev.updated = false; ev.presenter.render(); } else ev.presenter.step();
  if (host.cutinInput !== null) host.cutinInputApply();
  const em = ev.presenter.em;
  if (em === null || host.rop4Event !== ev) return;
  if (resolveEventStep(host, ev, em)) return;
  void host.paintFrameOverlays();
}

/** @param {any} host @param {any} ev @param {any} em @returns {any} */
function resolveEventStep(host, ev, em) {
  if (ev.kind === 'eye' && !ev.released && em.op !== 0x19) { endEye(host, ev); return true; }
  if (ev.kind === 'battle' && !ev.released && em.op !== 0x3c) { endBattle(host, ev); return true; }
  if (ev.kind === 'route' && !ev.released && !em.route.active && host.routePick !== null) { endRoute(host, ev); return true; }
  if (ev.kind === 'route') host.routePublish(ev);
  if (ev.kind === 'dialogue' && !ev.released && em.op === -1) { endDialogue(host, ev); return true; }
  return false;
}

/** @param {any} host @param {any} ev @returns {any} */
function endEye(host, ev) {
  ev.released = true;
  try { if (host.rop4Boot.session.wait === 'battleCheck') host.rop4Boot.session.resolveBattleCheck(); } catch (error) { host.canvas.dataset.rop4TapError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 300); }
  void host.eventResume();
}

/** @param {any} host @param {any} ev @returns {any} */
function endBattle(host, ev) {
  ev.released = true;
  const busy = ev.presenter.battle.busy & 0xff;
  try {
    if (host.rop4Boot.session.wait === 'battle') {
      if (busy > 1) host.rop4Boot.session.resolveBattle(busy);
      else host.rop4Boot.session.skipBattle();
    }
  } catch (error) { host.canvas.dataset.rop4TapError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 300); }
  void host.eventResume();
}

/** @param {any} host @param {any} ev @returns {any} */
function endRoute(host, ev) {
  ev.released = true;
  const pick = host.routePick;
  host.routePick = null;
  delete host.canvas.dataset.rop4Route;
  try {
    host.rop4Boot.session.respondRoute(pick.index);
    host.canvas.dataset.rop4TapDispatch = `255:${pick.dst}`;
  } catch (error) { host.canvas.dataset.rop4TapError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 300); }
  void host.eventResume();
}

/** @param {any} host @param {any} ev @returns {any} */
function endDialogue(host, ev) {
  ev.released = true;
  try { host.rop4Boot.session.advanceDialogue(); } catch (error) { host.canvas.dataset.rop4TapError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 300); }
  void host.eventResume();
}

/** @param {any} host @param {any} ctx @returns {any} */
function eventPaint(host, ctx) {
  const ev = host.rop4Event;
  if (ev === null || host.eventLoading || eventHidden(host)) return;
  if (host.renderer && typeof ev.presenter.paintFb === 'function') {
    paintEventFb(host, ev);
    return;
  }
  if (!ctx || typeof ctx.getImageData !== 'function') return;
  ensureEventBaseState(host);
  if (eventSnapReusable(host)) {
    ctx.putImageData(host.eventSnap, 0, 0);
  } else if (eventSnapCaptureReady(host)) {
    host.eventSnap = ctx.getImageData(0, 0, host.canvas.width, host.canvas.height);
    host.eventSnapEpoch = host.eventEpoch;
    host.eventSnapDirty = false;
  }
  const img = ctx.getImageData(0, 0, host.canvas.width, host.canvas.height);
  ev.presenter.paint(img.data, host.canvas.width, host.canvas.height);
  ctx.putImageData(img, 0, 0);
}

/** @param {any} host @param {any} ev @returns {any} */
function paintEventFb(host, ev) {
  ensureEventBaseState(host);
  if (host.renderer.hasSnapshot('event') && eventSnapReusable(host)) {
    host.renderer.restoreSnapshot('event');
  } else if (eventSnapCaptureReady(host)) {
    host.eventSnap = host.renderer.captureSnapshot('event');
    host.eventSnapEpoch = host.eventEpoch;
    host.eventSnapDirty = false;
  }
  ev.presenter.paintFb(host.renderer.fb);
}

/** @param {any} host @param {any} kind @param {any} x @param {any} y @returns {any} */
function eventPointer(host, kind, x, y) {
  if (host.rop4Event === null) return false;
  host.rop4Event.presenter.pointer(kind, x, y);
  host.eventInputs += 1;
  host.canvas.dataset.rop4Tap = `${x},${y}:event-${kind}#${host.eventInputs}`;
  return true;
}

/** @param {any} host @returns {any} */
function battleApplyEffects(host) {
  const session = host.rop4Boot?.session;
  if (!session) return;
  const fx = session.effects;
  if (host.battleFxMark > fx.length) host.battleFxMark = 0;
  for (let i = host.battleFxMark; i < fx.length; i += 1) {
    const e = fx[i];
    if (e?.type === 'battleTeardown' && host.rop4Event?.presenter.battle?.active) {
      try { host.rop4Event.presenter.battleEnd(e.result); } catch (error) { host.canvas.dataset.rop4TapError = `battle-end:${String((/** @type {any} */ (error))?.message ?? error).slice(0, 200)}`; }
    }
  }
  host.battleFxMark = fx.length;
}

/** @param {any} host @returns {any} */
function installMiniController(host) {
  host.miniSound = /** @param {any} id @returns {any} */ (id) => host.uiSfx(id, 'minigame');
  host.miniPaint = /** @param {any} ctx @returns {any} */ (ctx) => miniPaint(host, ctx);
  host.miniSync = () => miniSync(host);
  host.miniUnmount = () => miniUnmount(host);
  host.miniCommit = /** @param {any} result @returns {any} */ (result) => miniCommit(host, result);
  host.miniParked = () => miniParked(host);
  host.miniProcess = () => miniProcess(host);
  host.miniStep = () => miniStep(host);
  host.miniPointer = /** @param {any} kind @param {any} x @param {any} y @returns {any} */ (kind, x, y) => miniPointer(host, kind, x, y);
}

/** @param {any} host @param {any} ctx @returns {any} */
function miniPaint(host, ctx) {
  const m = host.rop4Mini;
  if (!m || !m.ready) return;
  if (host.renderer && typeof m.presenter.paintFb === 'function') {
    paintMiniFb(host, m);
    return;
  }
  if (!ctx || typeof ctx.getImageData !== 'function') return;
  if (host.miniSnap === null || host.miniSnapDirty) {
    host.miniSnap = ctx.getImageData(0, 0, host.canvas.width, host.canvas.height);
    host.miniSnapDirty = false;
  } else {
    ctx.putImageData(host.miniSnap, 0, 0);
  }
  const img = ctx.getImageData(0, 0, host.canvas.width, host.canvas.height);
  m.presenter.paint(img.data, host.canvas.width, host.canvas.height);
  ctx.putImageData(img, 0, 0);
}

/** @param {any} host @param {any} m @returns {any} */
function paintMiniFb(host, m) {
  if (host.miniSnap === null || host.miniSnapDirty || !host.renderer.hasSnapshot('mini')) {
    host.miniSnap = host.renderer.captureSnapshot('mini');
    host.miniSnapDirty = false;
  } else {
    host.renderer.restoreSnapshot('mini');
  }
  m.presenter.paintFb(host.renderer.fb);
}

/** @param {any} host @returns {Promise<any>} */
async function miniSync(host) {
  const session = host.rop4Boot?.session;
  if (!session || session.wait !== 'minigame' || !session.minigame) return;
  if (host.rop4Mini !== null || host.miniLoading) return;
  host.miniLoading = true;
  const vmSession = session.minigame;
  try {
    if (host.miniPresenter === null) host.miniPresenter = await createMiniPresenter(host);
    if (!host.gate.isCurrent(host.token) || !host.rop4Boot || host.rop4Boot.session.wait !== 'minigame' || host.rop4Boot.session.minigame !== vmSession) return;
    const prompt = typeof vmSession.prompt === 'string' ? vmSession.prompt : '';
    const str = Uint8Array.from(prompt, (ch) => ch.charCodeAt(0) & 0xff);
    const presenter = host.miniPresenter;
    const mg = await presenter.begin({
      gameIdx: vmSession.gameIdx,
      str,
      getSwitchEvent: /** @param {any} id @returns {any} */ (id) => bits1LsbGet(session.game?.eventBytes, id),
      rand: rop4MiniRand,
      sinks: { sound: /** @param {any} id @param {any} a @param {any} b @returns {any} */ (id, a, b) => { void host.miniSound(id, a, b); } },
    });
    if (!host.gate.isCurrent(host.token) || !host.rop4Boot || host.rop4Boot.session.minigame !== vmSession) { presenter.close(); return; }
    host.rop4Mini = { presenter, mg, vmSession, ready: true };
    host.miniSnap = null;
    host.miniSnapDirty = true;
    host.publishSurface('rop4MinigameMount', `gameIdx:${vmSession.gameIdx}`);
    host.pumpEnsure();
    void host.repaintFrame();
  } catch (error) {
    host.publishSurface('rop4MinigameError', String((/** @type {any} */ (error))?.message ?? error).slice(0, 200));
  } finally { host.miniLoading = false; }
}

/** @param {any} host @returns {Promise<any>} */
async function createMiniPresenter(host) {
  const { createMinigamePresenter } = await import('../presentation/ui/minigame.js');
  return createMinigamePresenter({
    fetchJson: /** @param {any} p @returns {any} */ (p) => host.fetchJson(String(p).replace(/^assets4\//, '')),
    root: 'assets4', clock: host.effectiveClockMs, font: getNativeMxFont(), patchPolicy: host.patchPolicy,
  });
}

/** @param {any} host @returns {any} */
function miniUnmount(host) {
  if (!host.rop4Mini) return;
  try { host.rop4Mini.presenter.free(); host.rop4Mini.presenter.close(); } catch { /* expected: the object is already gone */ }
  host.rop4Mini = null;
  host.miniSnap = null;
  host.publishSurface('rop4Minigame', null);
  host.publishSurface('rop4MinigameMount', null);
  host.publishSurface('rop4MinigameError', null);
}

/** @param {any} host @param {any} result @returns {any} */
function miniCommit(host, result) {
  const session = host.rop4Boot.session;
  const win = result.bool === true || result.win === true;
  let verdict = null;
  const vmSession = host.rop4Mini?.vmSession ?? session.minigame;
  if (vmSession && vmSession.dispatches.length === 0) vmSession.finish(win);
  if (session.wait === 'minigame' && session.minigame === vmSession) {
    const mark = session.effects.length;
    session.resolveMinigame(win);
    verdict = session.effects.slice(mark).find(/** @param {any} e @returns {any} */ (e) => e?.type === 'minigameVerdict') ?? null;
  }
  host.miniUnmount();
  if (verdict !== null) return verdict;
  const latched = vmSession?.dispatches?.[0] ?? null;
  return latched ? { win: latched.bool, event: latched.event, trigger: latched.trigger } : { win, event: result.event, trigger: result.trigger };
}

/** @param {any} host @returns {any} */
function miniParked(host) {
  const s = host.rop4Boot?.session;
  return Boolean(host.rop4Mini && s && s.wait === 'minigame' && s.minigame === host.rop4Mini.vmSession);
}

/** @param {any} host @returns {any} */
function miniProcess(host) {
  const m = host.rop4Mini;
  if (!m || !m.ready) return null;
  if (!miniParked(host)) { host.miniUnmount(); return null; }
  if (m.vmSession.dispatches.length > 0) return host.miniCommit(m.vmSession.dispatches[0]);
  let failed = null;
  try { m.presenter.step(); } catch (error) { failed = error; }
  const v = m.presenter.takeVerdict();
  if (failed !== null) host.publishSurface('rop4MinigameError', String((/** @type {any} */ (failed))?.message ?? failed).slice(0, 200));
  return v ? host.miniCommit({ bool: v.win }) : null;
}

/** @param {any} host @returns {any} */
function miniStep(host) {
  const verdict = host.miniProcess();
  if (verdict !== null) {
    host.publishSurface('rop4MinigameVerdict', `${verdict.win ? 'win' : 'lose'}:${verdict.event}`);
    void host.surfaceTail();
    return;
  }
  if (host.rop4Mini?.ready) void host.paintFrameOverlays();
}

/** @param {any} host @param {any} kind @param {any} x @param {any} y @returns {any} */
function miniPointer(host, kind, x, y) {
  if (!host.rop4Mini || !host.rop4Mini.ready) return false;
  host.rop4Mini.presenter.pointer(kind, x, y);
  host.canvas.dataset.rop4Tap = `${x},${y}:minigame-${kind}`;
  return true;
}

/** @param {any} host @returns {any} */
function installQteController(host) {
  host.eventQteVerdict = /** @param {any} v @returns {any} */ (v) => eventQteVerdict(host, v);
  host.qteProcess = () => qteProcess(host);
  host.qteFreedByClock = () => qteFreedByClock(host);
  host.qteKeyMask = /** @param {any} event @returns {any} */ (event) => qteKeyMask(event);
}

/** @param {any} host @param {any} v @returns {any} */
function eventQteVerdict(host, v) {
  const ev = host.rop4Event;
  if (!ev || ev.kind !== 'qte' || ev.released) return;
  ev.released = true;
  const session = host.rop4Boot.session;
  try {
    if (session.wait === 'qte') {
      const mark = session.effects.length;
      session.resolveQte(v.win);
      const verdict = session.effects.slice(mark).find(/** @param {any} e @returns {any} */ (e) => e?.type === 'qteVerdict') ?? null;
      host.publishSurface('rop4QteVerdict', verdict ? `${verdict.win ? 'win' : 'lose'}:${verdict.event}` : `${v.win ? 'win' : 'lose'}:${v.event}`);
    }
  } catch (error) { host.canvas.dataset.rop4TapError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 300); }
  if (host.qteInProcess) { host.qteResumeDue = true; return; }
  void host.eventResume();
}

/** @param {any} host @returns {any} */
function qteProcess(host) {
  const ev = host.rop4Event;
  if (!ev || ev.kind !== 'qte' || ev.released || host.eventLoading || host.rop4Boot.session.wait !== 'qte') return;
  ev.updated = false;
  host.qteInProcess = true;
  try {
    ev.updated = ev.presenter.update();
  } catch (error) {
    ev.updated = true;
    host.canvas.dataset.rop4TapError = `event-frame:${String((/** @type {any} */ (error))?.message ?? error).slice(0, 240)}`;
  } finally {
    host.qteInProcess = false;
  }
}

/** @param {any} host @returns {any} */
function qteFreedByClock(host) {
  const ev = host.rop4Event;
  ev.released = true;
  ev.presenter.qte?.release();
  delete host.canvas.dataset.rop4QteRegion;
  host.publishSurface('rop4QteFreed', 'DrawTimer@0x92908');
}

/** @param {any} event @returns {any} */
function qteKeyMask(event) {
  const k = event.key;
  const code = event.code ?? '';
  if (k === 'ArrowUp') return 0x1;
  if (k === 'ArrowDown') return 0x2;
  if (k === 'ArrowLeft') return 0x4;
  if (k === 'ArrowRight') return 0x8;
  if (k === 'Enter' || k === ' ') return 0x10;
  if (k === '*') return 0x20000;
  if (k === '#') return 0x40000;
  const m = /^(?:Digit|Numpad)([0-9])$/.exec(code);
  if (m) return 0x80 << Number(m[1]);
  if (/^[0-9]$/.test(k)) return 0x80 << Number(k);
  return null;
}

/** @param {any} host @returns {any} */
function installGameOverController(host) {
  host.gameOverMount = () => gameOverMount(host);
  host.gameOverUnmount = () => gameOverUnmount(host);
  host.gameOverFree = () => gameOverFree(host);
  host.gameOverStep = () => gameOverStep(host);
}

/** @param {any} host @returns {any} */
function captureGameOverBase(host) {
  try {
    if (host.renderer) return host.renderer.captureSnapshot('gameover');
    const ctx = host.canvasCtx();
    return ctx && typeof ctx.getImageData === 'function'
      ? ctx.getImageData(0, 0, host.canvas.width, host.canvas.height) : null;
  } catch { return null; }
}

/** @param {any} host @returns {Promise<any>} */
async function gameOverMount(host) {
  if (host.rop4GameOver !== null || host.gameOverLoading || !host.rop4Boot) return;
  host.gameOverLoading = true;
  try {
    if (host.gameOverAssets === null) host.gameOverAssets = await loadGameOverAssets(host);
    if (!host.gate.isCurrent(host.token) || host.rop4Boot?.session?.wait !== 'gameover' || host.rop4GameOver !== null) return;
    const base = captureGameOverBase(host);
    host.rop4GameOver = { roll: startRoP4GameOverRoll(), ...host.gameOverAssets, base };
    host.canvas.dataset.rop4Gameover = JSON.stringify({ overlay: 'gameover', roll: true, defAsset: 'df1535_0', imgAsset: 'df1499_0' });
    host.pumpEnsure();
  } catch (error) {
    host.canvas.dataset.rop4GameoverError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 200);
    host.rop4GameOver = { roll: startRoP4GameOverRoll(), def: null, children: [], maxFrames: [6, 15, 39, 4], base: null };
    host.pumpEnsure();
  } finally {
    host.gameOverLoading = false;
  }
}

/** @param {any} host @returns {Promise<any>} */
async function loadGameOverAssets(host) {
  const fetchRel = /** @param {any} p @returns {any} */ (p) => host.fetchJson(String(p).replace(/^\/assets4\//, ''));
  const [{ def }, pixels] = await Promise.all([
    loadRoP4SpriteDef(fetchRel, 'df1535_0'),
    host.fetchJson('images/df1499_0.json'),
  ]);
  return { def, children: pixels.children, maxFrames: rop4GameOverMaxFrames(def) };
}

/** @param {any} host @returns {any} */
function gameOverUnmount(host) {
  host.rop4GameOver = null;
  host.renderer?.clearSnapshot?.('gameover');
  delete host.canvas.dataset.rop4Gameover;
}

/** @param {any} host @returns {Promise<any>} */
async function gameOverFree(host) {
  host.rop4GameOver = null;
  host.renderer?.clearSnapshot?.('gameover');
  delete host.canvas.dataset.rop4Gameover;
  if (!host.rop4Boot || host.rop4Boot.session.wait !== 'gameover') return;
  try {
    const after = host.rop4Boot.resolveGameover(host.rop4LiveDrain);
    const frame = await host.paintFrame({ caption: after.dialogue?.caption ?? null });
    if (host.tailGone()) return;
    host.publishDrain({ ...after, sceneId: host.rop4Boot.currentSceneId }, frame);
    host.drainAudio();
  } catch (error) {
    host.canvas.dataset.rop4TapError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 300);
  }
}

/** @param {any} host @returns {any} */
function gameOverStep(host) {
  const g = host.rop4GameOver;
  if (g === null) return;
  try {
    if (host.renderer && g.def && g.base instanceof Uint16Array) paintGameOverFb(host, g);
    else paintGameOverCanvas(host, g);
  } catch (error) {
    host.canvas.dataset.rop4GameoverError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 200);
  }
  const next = stepRoP4GameOverRoll(g.roll, g.maxFrames);
  g.roll = next;
  host.canvas.dataset.rop4GameoverRoll = `${next.column}:${next.frame}:${next.pumps}`;
  if (next.released) void host.gameOverFree();
}

/** @param {any} host @param {any} g @returns {any} */
function paintGameOverFb(host, g) {
  host.renderer.restoreSnapshot('gameover');
  const resolved = resolveRoP4GameOverFrame(/** @type {any} */ ({ def: g.def, children: g.children, column: g.roll.column, frame: g.roll.frame, w: host.canvas.width, h: host.canvas.height }));
  paintRop4GameOverFrame565(host.renderer.fb, resolved, g.children);
  host.renderer.present();
}

/** @param {any} host @param {any} g @returns {any} */
function paintGameOverCanvas(host, g) {
  const ctx = host.canvasCtx();
  if (!ctx || !g.def || !g.base || typeof ctx.putImageData !== 'function') return;
  const img = ctx.createImageData ? ctx.createImageData(g.base.width, g.base.height) : null;
  if (!img) return;
  img.data.set(g.base.data);
  const resolved = resolveRoP4GameOverFrame(/** @type {any} */ ({ def: g.def, children: g.children, column: g.roll.column, frame: g.roll.frame, w: host.canvas.width, h: host.canvas.height }));
  paintRoP4GameOverFrame(img, resolved, g.children);
  ctx.putImageData(img, 0, 0);
}

/** @param {any} host @returns {any} */
function installCreditsController(host) {
  host.creditsMount = () => creditsMount(host);
  host.creditsUnmount = () => creditsUnmount(host);
  host.creditsKey = () => creditsKey(host);
  host.creditsFree = () => creditsFree(host);
  host.creditsStep = () => creditsStep(host);
}

/** @param {any} host @returns {Promise<any>} */
async function creditsMount(host) {
  if (host.rop4Credits !== null || host.creditsLoading || !host.rop4Boot) return;
  host.creditsLoading = true;
  try {
    if (host.creditsRoll === null) {
      const doc = await host.fetchJson('data/t_ko.json');
      host.creditsRoll = rop4CreditsRollFromText(doc?.strings?.[235]);
    }
    if (!host.gate.isCurrent(host.token) || host.rop4Boot?.session?.wait !== 'credits' || host.rop4Credits !== null) return;
    host.rop4Credits = createCreditsState(host);
    const state = host.rop4Credits.state;
    host.canvas.dataset.rop4Credits = JSON.stringify({ threshold: state.threshold, lineCount: state.lineCount, scrollY: state.scrollY });
    host.pumpEnsure();
  } catch (error) {
    host.canvas.dataset.rop4CreditsError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 200);
  } finally {
    host.creditsLoading = false;
  }
}

/** @param {any} host @returns {any} */
function createCreditsState(host) {
  const cam = host.rop4Boot.session.game?.cameraFx4;
  const frameW = (cam?.frameW | 0) > 0 ? cam.frameW : 360;
  const frameH = (cam?.frameH | 0) > 0 ? cam.frameH : 240;
  const metrics = { m2: (cam?.frameX ?? 0) & 0xffff, m4: (cam?.frameY ?? 0) & 0xffff, m6: frameW & 0xffff, m8: frameH & 0xffff };
  const font = getNativeMxFont();
  let layout = null;
  let lineCount = null;
  if (font) {
    const bytes = createCp949Encoder(font)(host.creditsRoll.text);
    lineCount = rop4CreditsNativeLineCount(bytes, metrics.m6);
    layout = rop4CreditsLayout(bytes, metrics);
  } else {
    host.canvas.dataset.rop4CreditsError = 'native MX font not installed: the roll runs unpainted';
  }
  const state = createRoP4CreditsState(/** @type {any} */ ({ roll: host.creditsRoll, metrics, lineCount }));
  const ctx = host.renderer ? null : host.canvasCtx();
  return {
    state, layout, font, fast: false,
    surface: host.renderer ? null : createSurface4(400, 240),
    image: ctx && typeof ctx.createImageData === 'function' ? ctx.createImageData(400, 240) : null,
  };
}

/** @param {any} host @returns {any} */
function creditsUnmount(host) {
  host.rop4Credits = null;
  delete host.canvas.dataset.rop4Credits;
}

/** @param {any} host @returns {any} */
function creditsKey(host) {
  if (host.rop4Credits === null) return false;
  host.rop4Credits.fast = true;
  return true;
}

/** @param {any} host @returns {Promise<any>} */
async function creditsFree(host) {
  host.rop4Credits = null;
  delete host.canvas.dataset.rop4Credits;
  if (!host.rop4Boot || host.rop4Boot.session.wait !== 'credits') return;
  try {
    const after = host.rop4Boot.resolveCredits(host.rop4LiveDrain);
    const frame = await host.paintFrame({ caption: after.dialogue?.caption ?? null });
    if (host.tailGone()) return;
    host.publishDrain({ ...after, sceneId: host.rop4Boot.currentSceneId }, frame);
    host.drainAudio();
  } catch (error) {
    host.canvas.dataset.rop4TapError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 300);
  }
}

/** @param {any} host @returns {any} */
function creditsStep(host) {
  const c = host.rop4Credits;
  if (c === null) return;
  const held = c.fast;
  c.fast = false;
  const { state, events } = stepRoP4Credits(c.state, { held });
  c.state = state;
  drawCredits(host, c, state);
  host.canvas.dataset.rop4CreditsRoll = `${state.frame}:${state.counter}:${state.threshold}:${state.scrollY}`;
  if (events.includes('free')) void host.creditsFree();
}

/** @param {any} host @param {any} c @param {any} state @returns {any} */
function drawCredits(host, c, state) {
  try {
    if (host.renderer && c.font && c.layout) {
      drawCreditsFb(host, c, state);
      return;
    }
    drawCreditsCanvas(host, c, state);
  } catch (error) {
    host.canvas.dataset.rop4CreditsError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 200);
  }
}

/** @param {any} host @param {any} c @param {any} state @returns {any} */
function drawCreditsCanvas(host, c, state) {
  const ctx = host.canvasCtx();
  if (ctx && c.font && c.layout && c.image && typeof ctx.putImageData === 'function') {
    c.surface.px.fill(0);
    paintRoP4CreditsFrame565(c.surface, state, { font: c.font, layout: c.layout });
    surface565ToRgba4(c.surface, c.image.data);
    ctx.putImageData(c.image, 0, 0);
  }
}

/** @param {any} host @param {any} c @param {any} state @returns {any} */
function drawCreditsFb(host, c, state) {
  host.renderer.fb.words.fill(0);
  paintRoP4CreditsFrame565(host.renderer.fb.asSurface4(), state, { font: c.font, layout: c.layout });
  host.renderer.fb.markDirty();
  host.renderer.present();
}

/** @param {any} host @returns {any} */
function installEndingController(host) {
  host.beginEnding = /** @param {any} args @returns {any} */ (args) => beginEnding(host, args);
  host.endingFlow = /** @param {any} ending @returns {any} */ (ending) => endingFlow(host, ending);
  host.paintEndingQuicksave = /** @param {any} ending @returns {any} */ (ending) => paintEndingQuicksave(host, ending);
  host.endingDismissTap = /** @param {any} x @param {any} y @returns {any} */ (x, y) => endingDismissTap(host, x, y);
}

/** @param {any} host @param {any} _ @returns {any} */
function beginEnding(host, { endingId, gameoverInChunk, creditsInChunk = false, trailingTexts = [] }) {
  const screen = new RoP4EndingScreen(/** @type {any} */ ({ endings: host.content.endings }));
  screen.start(/** @type {any} */ ({ endingId, gameoverInChunk, creditsInChunk, trailingTexts }));
  host.canvas.dataset.rop4Ending = String(endingId);
  return screen;
}

/** @param {any} host @param {any} ending @returns {any} */
function endingFlow(host, ending) {
  if (!ending || !Number.isInteger(ending.id)) return;
  if (host.rop4Boot.session.wait === 'quicksave' || host.rop4QuickSave !== null) return;
  const raw = host.rop4Boot.session.profile?.endings ?? [];
  const bank = Uint8Array.from(Array.from({ length: 11 }, (_, i) => (raw[i] | 0) & 0xff));
  let store = 'skipped';
  try {
    store = host.rop4Boot.saveProfile(host.storageOf()) ? 'stored' : 'refused';
  } catch (error) {
    store = `error:${String((/** @type {any} */ (error))?.message ?? error).slice(0, 120)}`;
  }
  const kg192E = host.rop4Boot.session?.game?.kgame4?.allClear192E;
  const flag192E = (kg192E === 0 || kg192E === 1) ? kg192E : (getEndingField(bank, 36) !== 0 ? 1 : 0);
  const mission22 = countUnlocked(bank) >= 40 ? 1 : 0;
  host.publishSurface('rop4EndingStore', `${ending.id}:${store}:192E=${flag192E}:m22=${mission22}:${[...bank].join(',')}`);
  if (ending.phase === 'quicksave' && host.canvas.dataset.rop4EndingPrompt === undefined) {
    host.canvas.dataset.rop4EndingPrompt = String(ending.id);
    host.paintEndingQuicksave(ending);
  }
}

/** @param {any} host @param {any} ending @returns {any} */
function paintEndingQuicksave(host, ending) {
  const { w, h } = host.liveFrame();
  const copy = ending.copy ?? null;
  try {
    if (host.renderer?.fb) {
      paintRop4EndingQuicksave565(host.renderer.fb, ending);
      host.renderer.present();
    } else {
      const ctx = host.canvasCtx();
      if (ctx) {
        // [P4-G02] a clean filled box (no wireframe stroke): dark fill, 1px
        // filled edges, then the ending copy lines.
        const bw = Math.min(320, w);
        const bh = Math.min(120, h);
        const box = { x: Math.round((w - bw) / 2), y: Math.round((h - bh) / 2), w: bw, h: bh };
        ctx.fillStyle = '#000';
        ctx.fillRect(box.x, box.y, box.w, box.h);
        ctx.fillStyle = '#fff';
        ctx.fillRect(box.x, box.y, box.w, 1);
        ctx.fillRect(box.x, box.y + box.h - 1, box.w, 1);
        ctx.fillRect(box.x, box.y, 1, box.h);
        ctx.fillRect(box.x + box.w - 1, box.y, 1, box.h);
        try { ctx.font = '11px sans-serif'; } catch { /* expected: font is best-effort chrome */ }
        ctx.fillText(String(copy?.title ?? `ENDING ${ending.id}`).slice(0, 32), box.x + 8, box.y + 22);
        ctx.fillText(String(copy?.dsc ?? '').slice(0, 36), box.x + 8, box.y + 44);
        ctx.fillText('저장 — 확인 터치 (QuickSave (2,0xd) @0x97bc8)', box.x + 8, box.y + 96);
      }
    }
  } catch { /* expected: chrome paint is best-effort */ }
  host.publishSurface('rop4Ending', JSON.stringify({
    id: ending.id, phase: ending.phase, gameoverInChunk: ending.gameoverInChunk === true,
    title: copy?.title ?? null,
  }));
}

/** @param {any} host @param {any} x @param {any} y @returns {any} */
function endingDismissTap(host, x, y) {
  void x; void y;
  let out = null;
  try {
    out = host.rop4Boot.dismissEndingQuicksave();
  } catch (error) {
    out = { route: 'already-dismissed', via: String((/** @type {any} */ (error))?.message ?? error).slice(0, 120) };
  }
  delete host.canvas.dataset.rop4EndingPrompt;
  host.publishSurface('rop4EndingDismiss', JSON.stringify(out));
  return out;
}

/** @param {any} host @returns {any} */
function installSurfacePump(host) {
  host.timedWaitNow = () => timedWaitNow(host);
  host.roomAnimated = () => roomAnimated(host);
  host.surfaceActive = () => surfaceActive(host);
  host.pumpEnsure = () => pumpEnsure(host);
  host.pumpRetime = () => pumpRetime(host);
  host.pumpMaybeStop = () => pumpMaybeStop(host);
  host.surfaceTick = (frames = 1) => surfaceTick(host, frames);
  function rop4SurfaceTickPump() {
    if (!host.gate.isCurrent(host.token)) { host.surfaceLoop.stop(); return; }
    host.pumpRetime();
    try { host.surfaceTick(); } catch { /* expected: the pump never breaks the host */ }
  }
  host.surfaceLoop = createDynamicIntervalLoop({
    getPeriodMs: () => host.pumpPeriodNow(),
    setIntervalFn: (callback, periodMs) => {
      const handle = /** @type {any} */ (setInterval(callback, periodMs));
      if (handle && typeof handle.unref === 'function') handle.unref();
      return handle;
    },
    clearIntervalFn: (handle) => clearInterval(handle),
    onTick: rop4SurfaceTickPump,
  });
}

/** @param {any} host @returns {any} */
function timedWaitNow(host) {
  try {
    const s = host.rop4Boot?.session;
    if (!s || host.canvas.dataset.rop4Phase !== 'game') return false;
    if (isTimedWait4(s.wait)) return true;
    return (s.wait === null || s.wait === undefined) && (s.funcQueue?.length ?? 0) > 0;
  } catch { return false; }
}

/** @param {any} host @returns {any} */
function roomAnimated(host) {
  try {
    return (host.cursorPaintPending || Boolean(host.rop4Boot?.roomAnimated?.()) || Boolean(host.rop4Boot?.cursorLive?.(host.rop4Cursor?.blk))
      || ((host.rop4Boot?.session?.evtSprDraw4?.length ?? 0) > 0 && !host.eventPaints()))
      && host.canvas.dataset.rop4Phase === 'game' && !host.timerHoldNow();
  } catch { return false; }
}

/** @param {any} s @returns {any} */
function nativeTimerActive(s) {
  const g = s?.game;
  return Boolean(
    (g?.insTimer4?.runFlag === 1 && (g.insTimer4.accMs > 0 || g.insTimer4.durSs !== -1))
    || (g?.insTimerB4?.runFlag === 1 && g.insTimerB4.limitMs > 0)
    || (s?.wait === 'select' && (s?.select?.timerSec ?? 0) > 0)
  );
}

/** @param {any} host @returns {any} */
function surfaceActive(host) {
  const s = host.rop4Boot?.session;
  const mounted = [
    host.rop4Mini !== null,
    host.rop4Event !== null,
    host.rop4QuickSave !== null,
    s?.wait === 'quicksave',
    host.rop4GameOver !== null,
    s?.wait === 'gameover',
    host.rop4Credits !== null,
    s?.wait === 'credits',
    nativeTimerActive(s),
    host.roomAnimated(),
    host.timedWaitNow(),
    s?.pendingRequest?.type === 'titleReturn',
    s?.wait === 'battleCheck',
  ];
  return mounted.some(Boolean);
}

/** @param {any} host @returns {any} */
function pumpEnsure(host) {
  if (!host.surfaceActive() || host.rop4AppHidden) return;
  host.surfacePeriod = host.pumpPeriodNow();
  if (!host.surfaceLoop.start()) host.surfaceLoop.retime();
}

/** @param {any} host @returns {any} */
function pumpRetime(host) {
  const period = host.pumpPeriodNow();
  if (period !== host.hudPeriod || period !== host.surfacePeriod) {
    if (host.mapSetBackFrame !== null) host.mapSetBackFrame = host.effectiveClockMs();
    if (period !== host.hudPeriod) host.hudPumpSchedule();
    host.surfacePeriod = period;
    host.surfaceLoop.retime();
    host.pumpEnsure();
  }
}

/** @param {any} host @returns {any} */
function pumpMaybeStop(host) {
  if (!host.surfaceActive()) host.surfaceLoop.stop();
}

/** @param {any} host @param {any} frames @returns {any} */
function surfaceTick(host, frames) {
  if (!host.gate.isCurrent(host.token) || !host.rop4Boot) { host.surfaceLoop.stop(); return; }
  let timedRepaint = false;
  let timedTail = false;
  for (let i = 0; i < frames; i += 1) {
    const result = surfaceFrame(host);
    timedRepaint = timedRepaint || result.timedRepaint;
    timedTail = timedTail || result.timedTail;
    if (result.leave) return;
  }
  // A timed instruction can yield directly into op34 (room 43 F3).
  // Publish that park too so syncSurfaces mounts its input and renderer.
  if (timedTail) void host.surfaceTail();
  else if ((host.roomAnimated() || timedRepaint) && !host.roomRepaintBusy) {
    host.cursorPaintPending = false;
    host.roomRepaintBusy = true;
    void host.repaintFrame().finally(() => { host.roomRepaintBusy = false; });
  }
  host.pumpMaybeStop();
}

/** @param {any} host @returns {any} */
function surfaceFrame(host) {
  const timedBefore = host.timedWaitNow();
  if (timedBefore && host.timerHoldNow()) return { timedRepaint: false, timedTail: false, leave: false };
  if (host.cutinMounting()) { void host.eventSync(); return { timedRepaint: false, timedTail: false, leave: false }; }
  const nowMs = host.effectiveClockMs();
  const prevWait = host.rop4Boot.session.wait;
  const fxMark = host.rop4Boot.session.effects.length;
  host.rop4Boot.session.timerHold4 = host.timerHoldNow();
  let miniVerdict = null;
  host.rop4Boot.session.tick(nowMs, {
    hostProcess: () => {
      if (host.rop4Mini) miniVerdict = host.miniProcess();
      else if (host.rop4Event?.kind === 'cutin') host.cutinProcess();
      else host.qteProcess();
    },
  });
  if (host.cutinSkipInTick) { host.cutinSkipInTick = false; host.rop4Boot.session.setSkipEvent(false); }
  if (host.titleReturnCheck()) return { timedRepaint: false, timedTail: false, leave: true };
  if (host.rop4QuickSave !== null) host.quickSaveFrame();
  if (host.rop4GameOver !== null) host.gameOverStep();
  if (host.rop4Preview !== null) host.previewCheck();
  if (host.rop4Credits !== null) host.creditsStep();
  host.rop4Boot.syncSceneFromVm();
  pumpCursorFrame(host);
  if (host.qteResumeDue) { host.qteResumeDue = false; void host.eventResume(); }
  if (host.cutinMounting()) void host.eventSync();
  if (host.rop4Event !== null) host.eventStep();
  if (host.rop4Event !== null && host.rop4Event.kind === 'qte' && !host.rop4Event.released && host.rop4Boot.session.qte == null) host.qteFreedByClock();
  surfaceVerdictTail(host, miniVerdict, fxMark, prevWait);
  if (timedBefore) {
    if (host.timedWaitNow()) return { timedRepaint: true, timedTail: false, leave: false };
    return { timedRepaint: false, timedTail: true, leave: false };
  }
  return { timedRepaint: false, timedTail: false, leave: false };
}

/** @param {any} host @returns {any} */
function pumpCursorFrame(host) {
  if (!host.rop4Cursor?.world || host.rop4Boot.session.wait !== null || host.timerHoldNow()) return;
  try {
    const pr = host.rop4Boot.cursorProcFrame(host.rop4Cursor);
    if (pr) void host.worldPendingDispatch(pr);
  } catch { /* expected: the cursor frame never breaks the pump */ }
}

/** @param {any} host @param {any} miniVerdict @param {any} fxMark @param {any} prevWait @returns {any} */
function surfaceVerdictTail(host, miniVerdict, fxMark, prevWait) {
  if (miniVerdict !== null) {
    host.publishSurface('rop4MinigameVerdict', `${miniVerdict.win ? 'win' : 'lose'}:${miniVerdict.event}`);
    void host.surfaceTail();
    return;
  }
  if (host.rop4Mini && !host.miniParked()) { surfaceForcedMiniTail(host, fxMark); return; }
  const wait = host.rop4Boot.session.wait;
  if (wait !== prevWait && (wait === 'yield' || host.rop4Boot.session.rop4PendingGoto != null)) { void host.surfaceTail(); return; }
  if (host.rop4Mini?.ready) { void host.paintFrameOverlays(); return; }
  if (host.rop4Boot.session.timerShow4 && host.rop4Boot.session.game?.insTimer4?.runFlag) { void host.paintFrameOverlays(); return; }
  if (wait === 'select' && (host.rop4Boot.session.select?.timerSec ?? 0) > 0) void host.paintFrameOverlays();
}

/** @param {any} host @param {any} fxMark @returns {any} */
function surfaceForcedMiniTail(host, fxMark) {
  const fx = host.rop4Boot.session.effects.slice(fxMark).filter(/** @param {any} e @returns {any} */ (e) => e?.type === 'minigameVerdict').pop() ?? null;
  const d = host.rop4Mini.vmSession.dispatches[0] ?? null;
  const v = fx ? { win: fx.win, event: fx.event } : (d ? { win: d.bool, event: d.event } : null);
  host.miniUnmount();
  if (v !== null) host.publishSurface('rop4MinigameVerdict', `${v.win ? 'win' : 'lose'}:${v.event}`);
  void host.surfaceTail();
}

/** @param {any} host @returns {any} */
function installSurfaceSync(host) {
  host.syncSurfaces = /** @param {any} drain @returns {any} */ (drain) => syncSurfaces(host, drain);
}

/** @param {any} host @param {any} drain @returns {any} */
function syncSurfaces(host, drain) {
  if (!host.rop4Boot) return;
  if (host.titleReturnCheck()) return;
  const wait = host.rop4Boot.session?.wait ?? null;
  if (wait === 'minigame') void host.miniSync();
  else host.miniUnmount();
  if (wait === 'episodebuy') void host.frontMount.presentEpisodeBuy(host.rop4Boot.session);
  if (wait === 'quicksave') void host.quickSaveMount();
  if (wait === 'gameover') void host.gameOverMount();
  else if (host.rop4GameOver !== null) host.gameOverUnmount();
  if (wait === 'credits') void host.creditsMount();
  else if (host.rop4Credits !== null) host.creditsUnmount();
  if (drain?.ending) host.endingFlow(drain.ending);
  void host.eventSync();
  host.pumpEnsure();
  host.pumpMaybeStop();
}
