// @ts-check
/** ID1 steam minigame stage: art loading, picture painting and hit cells. */
import { miniBackgroundPlan } from '../../../domain/minigames/compose.js';
import {
  buildSteamDrawList,
  createSteamVisual,
  getCursorDryMotCount,
  setCursorDryMotCount,
  steamCellRect,
  steamVisualAdvanceAfterPaint,
  STEAM_ALPHA,
  STEAM_MIRROR_CHILD,
  STEAM_TOOL_CHILD,
} from '../../../domain/minigames/steam.js';
import { planMiniSteamDrawList } from '../../render/minigame-fb565.js';
import {
  loadPngImage,
  rasterDataOf,
} from './image-loaders.js';
import {
  readFrameContext,
  paintViewBackground,
  paintMiniListViaFb565,
} from './fb-paint.js';
import { addCell } from './cells.js';
import {
  holdPointerId,
  inputLive,
} from './shared.js';

/**
 * @param {any} rt
 * @returns {any}
 */
export function ensureSteamStage(rt) {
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
export function loadSteamArtStage(rt) {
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
export function createSteamView(rt) {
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
            if (img) rt._paintSteamImageAlpha(drawContext, img, s.x + part.x, s.y + part.y, s.alpha ?? STEAM_ALPHA[0]);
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
export function buildSteamCells(rt) {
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
