// @ts-check
/** ID2 puzzle minigame stage: art loading, picture painting and hit cells. */
import { miniBackgroundPlan } from '../../../domain/minigames/compose.js';
import {
  buildPuzzleDrawList,
  puzzleCellRect,
  puzzleHitFromPoint,
  PUZZLE_CONFIRM,
} from '../../../domain/minigames/puzzle.js';
import { planMiniPuzzleDrawList } from '../../render/minigame-fb565.js';
import { loadPngImage } from './image-loaders.js';
import {
  readFrameContext,
  paintViewBackground,
  paintMiniListViaFb565,
} from './fb-paint.js';
import { addCell } from './cells.js';
import { tileLegacy } from './shared.js';

/**
 * @param {any} rt
 * @returns {any}
 */
export function ensurePuzzleArt(rt) {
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
export function paintPuzzle(rt, snap) {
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
export function buildPuzzleCells(rt, snap) {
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

/** Native touch-point resolution inside the 240x400 frame (nativeKeyRender path). */
/**
 * @param {any} rt
 * @param {any} p
 * @returns {any}
 */
export function nativePuzzlePoint(rt, p) {
  const hitRes = puzzleHitFromPoint(p.x, p.y);
  if (hitRes?.kind === 'cell') rt.session.dispatch({ type: 'move', cell: hitRes.cell });
  // MiniGame_checkTouchPoint 0x5326c..0x532a0 stores the confirm zone,
  // then calls nBASE_KeyPressed(-5) like a pointer-owned key. It must not
  // join the physical B45/B130 queue: KeyPressed 0x54010..0x54018 drops
  // the touch while _iKeyCode is owned and 0x5402c otherwise latches it
  // for this same Render's KeyProc.
  else if (hitRes?.kind === 'confirm') rt.ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', pointer: true });
}
