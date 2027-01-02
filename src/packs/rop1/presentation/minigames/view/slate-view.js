// @ts-check
/** ID3 slate minigame stage: art loading, picture painting and hit cells. */
import {
  compositeSlate,
  miniBackgroundPlan,
} from '../../../domain/minigames/compose.js';
import {
  buildSlateDrawList,
  slateAbsolutePos,
  slateBoxRect,
  slateHitFromPoint,
  SLATE_BASE_X,
  SLATE_BASE_Y,
  SLATE_CANCEL_ZONE,
} from '../../../domain/minigames/slate.js';
import {
  SLATE_BASE_H as SLATE_H,
  SLATE_BASE_W as SLATE_W,
} from '../../../domain/minigames/constants.js';
import {
  loadPackedImage,
  loadKeyedImage,
} from './image-loaders.js';
import {
  loadImage,
  rasterize,
} from './shared.js';
import {
  readFrameContext,
  paintViewBackground,
} from './fb-paint.js';
import { addCell } from './cells.js';

/**
 * @param {any} rt
 * @returns {any}
 */
export function ensureSlateArt(rt) {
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
export function createSlateView(rt) {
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
export function buildSlateCells(rt) {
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
export function slatePointAction(rt, p, { deferred = false } = {}) {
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
export function slateLimitFor(snap, layer) {
  return snap.limits?.[layer] ?? { x: 77, y: 122 };
}

/**
 * @param {any} piece
 * @param {any} limit
 * @returns {any}
 */
export function slateLayerSize(piece, limit) {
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
export function slateMoveToFinger(rt, p, snap, { deferred = false } = {}) {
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
