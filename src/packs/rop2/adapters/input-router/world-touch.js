// @ts-check
/**
 * Pack-2 host input router — World/menu/pre-game/collection/save touch frame heads and verdict publishing.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { hitTestRoP2IdleBottom } from '../../../../platform/classic/native-hud.js';
import { installRoP2DefaultFrameRate } from '../../domain/cadence.js';
import { applyRoP2Patch } from '../../domain/patches/policy.js';
import {
  rop2GameFrameKeyPressed,
  rop2GameFrameKeyProcTail,
  rop2TakeTouchPoint,
} from '../../presentation/ui/key-latch.js';
import { ROP2_KEY, ROP2_NOKEY } from '../../presentation/ui/keys.js';
import { readRop2WallMs, releaseRop2MenuSndCue, syncRop2ScenePaintRetry } from '../state.js';
import { readRop2Hud, readRop2InputPolicy, latchRop2TouchPoint } from './shared.js';

/**
 * The pump's frame head: consume the pending GameFrame world touch (S05-01).
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {any}
 */
export function rop2WorldTouchFrame(c, lx, ly) {
  const lcd = { lcdW: c.canvas?.width || 240, lcdH: c.canvas?.height || 400 };
  const hit = hitTestRoP2IdleBottom(lx, ly, readRop2Hud(c), { situOn: c.rop2SituOn(), ...lcd });
  if (!hit) return c.handleRop2WorldTap(lx, ly);
  // Native GameFrame_selectQuickMenu @ 0x42cbc and checkTouchPoint @ 0x42e5c:
  // bottom-row touches post native keys through MainFrame_KeyPressed.
  const nativeKey = hit.key === 'CLR'
    ? ROP2_KEY.CLR
    : (hit.key === '*' ? ROP2_KEY.STAR : (0x30 + Number(hit.key)));
  const latched = rop2GameFrameKeyPressed(c.state.input.keyLatch, nativeKey, readRop2WallMs(c), readRop2WallMs(c));
  const verdict = latched ? `touch-key:${hit.key}` : 'consume-latch-busy';
  c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${verdict}`;
  c.canvas.dataset.rop2TapSeq = String((Number(c.canvas.dataset.rop2TapSeq) || 0) + 1);
  return verdict;
}

/**
 * @param {any} c
 * @returns {void}
 */
export function rop2WorldTouchFrameHead(c) {
  // S21-19 / S22-11: QuikSave_Render @ 0x465e4 owns touch while collection save
  // stands (even when EventMgr wait is null), so parked points reach rop2SaveTouchFrameHead.
  if (!c.state.session.gameStarted || c.state.mini.active || c.state.menu.active.isOpen()) return;
  if (c.state.qm.active?.open || c.state.save.worldSaveStep !== 0 || c.state.save.collSaveStep !== 0 || c.rop2.menuLoading) return;
  let snap;
  try { snap = c.rop2.session.snapshot(); } catch { return; }
  if (snap.wait !== null || (snap.queue?.length ?? 0) > 0) return;
  if (c.rop2.isScenePaintPending?.() === true || syncRop2ScenePaintRetry(c, snap)) return;
  const t = rop2TakeTouchPoint(c.state.input.keyLatch);
  if (!t) return;
  try {
    const wasIdleLatch = c.state.input.keyLatch.code === ROP2_NOKEY;
    const res = c.rop2WorldTouchFrame(t.x, t.y);
    if (!res || typeof res.then !== 'function') return;
    // Spend touch-posted -5 immediately; leaving -5 latched would trigger a
    // duplicate rop2IdlePressOk() -> 'key:OK:world:ok-latched' in this same
    // frame's KeyProc.
    if (wasIdleLatch && c.state.input.keyLatch.code === ROP2_KEY.OK) rop2GameFrameKeyProcTail(c.state.input.keyLatch);
    res.then(
      /** @param {any} verdict */ (verdict) => {
        if (typeof verdict !== 'string' || verdict.length === 0) return;
        c.canvas.dataset.rop2SoftkeyTap = `${t.x},${t.y}:${verdict}`;
        c.canvas.dataset.rop2TapSeq = String((Number(c.canvas.dataset.rop2TapSeq) || 0) + 1);
      },
      /** @param {any} error */ (error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); },
    );
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2HostError = String(error?.message ?? error);
  }
}

/**
 * S10-05: the Render tail of a notebook frame — MainFrame_isTouchState
 * at 0x49928 reads the stored tap and GameMenu_checkTouchPoint @ 0x4993c applies it.
 * @param {any} c
 * @returns {Promise<void>}
 */
export async function rop2MenuRenderTailTouch(c) {
  if (!c.state.menu.active.isOpen() || c.state.menu.touchBusy) return;
  const parked = rop2TakeTouchPoint(c.state.input.keyLatch);
  if (parked) await rop2MenuTouchFrame(c, parked.x, parked.y);
}

/**
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {Promise<void>}
 */
export async function rop2MenuTouchFrame(c, lx, ly) {
  const menu = c.state.menu.active;
  if (!menu.isOpen() || c.state.menu.touchBusy) return;
  c.state.menu.touchBusy = true;
  try {
    const menuOwnedInput = menu.isOpen();
    const overSelect = menu.snapshot?.()?.selectPopup === true;
    const res = menu.touch(lx, ly, { policy: readRop2InputPolicy(c) });
    if (res?.releaseMenuSnd) {
      releaseRop2MenuSndCue(c.state.session.host, c.canvas);
      c.canvas.dataset.rop2MenuSndReleased = '1';
    }
    await c.executeRoP2MenuIntent(res.intent ?? null);
    c.rop2SyncMenuOptLeaf?.();
    // ORIGINAL-BUG P2-S10-R2-01: same isSelectPopup split of GameMenu_Close
    // @ 0x49940/@ 0x4996c; over a pending choice the live rate is kept.
    if (menuOwnedInput && !menu.isOpen() && c.state.session.gameStarted && !overSelect) {
      installRoP2DefaultFrameRate();
      try { c.state.session.host.audio.handle({ type: 'gameFrameSetElement' }); } catch { /* expected: reducer */ }
    }
    // S10-05: the tap's new selection first paints on the NEXT owner frame.
    if (!menu.isOpen()) await c.renderRoP2MenuFrame();
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:menu-${res.verdict}`;
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2HostError = String(error?.message ?? error);
  } finally {
    c.state.menu.touchBusy = false;
  }
}

/**
 * Pre-game MenuFrame / sub-menu owner touch dispatch:
 *  - menuHead: MenuFrame_Render @ 0x63e24 consumes _tPoint at its HEAD;
 *  - renderTail: StartMenu/NewGame/ResReQ/HelpMenu/OptMenu/Collection Render
 *    consume _tPoint at their scheduled Render tail;
 *  - loaderHead: unmounted loader frame (MainFrame_NullPoint).
 * @param {any} c
 * @param {{ renderTail?: boolean, menuHead?: boolean, loaderHead?: boolean }} [opts]
 * @returns {void}
 */
export function rop2PreGameTouchFrameHead(c, opts) {
  if (c.state.session.gameStarted || c.state.session.host?.pendingLoadWhat3 || c.state.session.host?.pendingLoadWhat5) return;
  const mode = (opts && (opts.renderTail ? 'renderTail' : (opts.menuHead ? 'menuHead' : 'loaderHead'))) || 'menuHead';
  const hubMounted = Boolean(c.state.session.collectionHub?.status?.()?.mounted);
  const titleBefore = c.state.session.host.title.status();
  if (mode === 'menuHead') { preGameMenuHeadTouch(c, hubMounted, titleBefore); return; }
  if (mode === 'loaderHead') { preGameLoaderHeadTouch(c, hubMounted, titleBefore); return; }
  preGameRenderTailTouch(c, hubMounted, titleBefore);
}

/**
 * @param {any} c
 * @param {boolean} hubMounted
 * @param {any} titleBefore
 * @returns {void}
 */
export function preGameMenuHeadTouch(c, hubMounted, titleBefore) {
  if (c.state.menu.optOverlay || hubMounted || !titleBefore.mounted || titleBefore.phase !== 'menu') return;
  const t = rop2TakeTouchPoint(c.state.input.keyLatch);
  if (!t) return;
  const verdict = `title:${c.state.session.host.title.handlePointer(t.x, t.y, true) ?? 'none'}`;
  if (c.state.menu.optOverlay) c.state.menu.optOverlay.activationFramePending = true;
  publishRop2TapVerdict(c, t, verdict);
}

/**
 * @param {any} c
 * @param {boolean} hubMounted
 * @param {any} titleBefore
 * @returns {void}
 */
export function preGameLoaderHeadTouch(c, hubMounted, titleBefore) {
  if (c.state.menu.optOverlay || hubMounted || titleBefore.mounted) return;
  const t = rop2TakeTouchPoint(c.state.input.keyLatch);
  if (!t) return;
  publishRop2TapVerdict(c, t, 'consume-no-owner');
}

/**
 * @param {any} c
 * @param {boolean} hubMounted
 * @param {any} titleBefore
 * @returns {void}
 */
export function preGameRenderTailTouch(c, hubMounted, titleBefore) {
  const subMenuOwned = !c.state.menu.optOverlay && !hubMounted && titleBefore.mounted
    && !['menu', 'gameinfo', 'logo', 'title'].includes(titleBefore.phase);
  if (!c.state.menu.optOverlay && !hubMounted && !subMenuOwned) return;
  const t = rop2TakeTouchPoint(c.state.input.keyLatch);
  if (!t) return;
  publishRop2TapVerdict(c, t, readRop2PreGameTailVerdict(c, t, hubMounted));
}

/**
 * @param {any} c
 * @param {{ x: number, y: number }} t
 * @param {boolean} hubMounted
 * @returns {string}
 */
export function readRop2PreGameTailVerdict(c, t, hubMounted) {
  if (hubMounted) {
    const verdict = `collection:${c.state.session.collectionHub.handlePointer(t.x, t.y) ?? 'none'}`;
    c.state.session.collectionHub.clearTouchLatch?.();
    return verdict;
  }
  if (c.state.menu.optOverlay) return c.rop2TitleOptionsTap(t.x, t.y);
  const raw = typeof c.state.session.host.title.consumeRenderTailTouch === 'function'
    ? c.state.session.host.title.consumeRenderTailTouch(t.x, t.y)
    : c.state.session.host.title.handlePointer(t.x, t.y, true);
  return `title:${raw ?? 'none'}`;
}

/**
 * @param {any} c
 * @param {any} t
 * @param {string} verdict
 * @returns {void}
 */
export function publishRop2TapVerdict(c, t, verdict) {
  c.canvas.dataset.rop2SoftkeyTap = `${t.x},${t.y}:${verdict}`;
  c.canvas.dataset.rop2TapSeq = String((Number(c.canvas.dataset.rop2TapSeq) || 0) + 1);
}

/**
 * Collection / EndMenu / KeywordMenu / CharMenu / CharInfoMenu / Dsc Render
 * tail (EndMenu_Render @ 0x73944 draws at 0x73a44 before testing touch).
 * @param {any} c
 * @returns {void}
 */
export function rop2CollectionTouchRenderTail(c) {
  if (c.state.session.gameStarted || !c.state.session.collectionHub?.status?.()?.mounted) return;
  const t = rop2TakeTouchPoint(c.state.input.keyLatch);
  if (!t) return;
  const verdict = `collection:${c.state.session.collectionHub.handlePointer(t.x, t.y) ?? 'none'}`;
  c.state.session.collectionHub.clearTouchLatch?.();
  publishRop2TapVerdict(c, t, verdict);
}

/**
 * QuikSave_Render @ 0x465e4 consumes the pending point AFTER ProcessSave
 * at 0x465f0 (QuikSave_checkTouchPoint @ 0x45a78 posts OK -5).
 * @param {any} c
 * @returns {void}
 */
export function rop2SaveTouchFrameHead(c) {
  if (c.state.save.worldSaveStep === 0 && c.state.save.collSaveStep === 0) return;
  const t = rop2TakeTouchPoint(c.state.input.keyLatch);
  if (!t) return;
  if (ignoreRop2PreSavedSaveTouch(c)) {
    publishRop2TapVerdict(c, t, 'quicksave:pre-saved-ignored');
    return;
  }
  if (c.state.save.worldSaveStep === 1 && c.canvas.dataset.rop2WorldSave
    && c.canvas.dataset.rop2WorldSave !== 'idle') {
    c.canvas.dataset.rop2WorldSaveRetained = c.canvas.dataset.rop2WorldSave;
  }
  // ORIGINAL-BUG P2-S22-11: a tap received while the save is still running is
  // kept and acknowledges the completion popup on the very next frame.
  c.rop2WorldSaveModalInput();
  publishRop2TapVerdict(c, t, 'quicksave-frame');
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function ignoreRop2PreSavedSaveTouch(c) {
  const wActive = c.state.save.worldSaveStep !== 0;
  const cActive = c.state.save.collSaveStep !== 0;
  const wPrev = c.rop2?.worldSavePrevStep !== undefined ? c.rop2.worldSavePrevStep : c.state.save.worldSaveStep;
  const cPrev = c.rop2?.collSavePrevStep !== undefined ? c.rop2.collSavePrevStep : c.state.save.collSaveStep;
  const preSaved = (wActive && wPrev !== 1) || (cActive && cPrev !== 1);
  if (!preSaved) return false;
  const pol = c.patchPolicy;
  if (!pol) return false;
  return applyRop2SaveTouchPatch(pol, { worldStep: c.state.save.worldSaveStep, worldPrev: wPrev, collPrev: cPrev });
}

/**
 * @param {any} pol
 * @param {any} detail
 * @returns {boolean}
 */
export function applyRop2SaveTouchPatch(pol, detail) {
  return applyRoP2Patch(pol, 'ROP2-B19', 'QuikSave_Render:ignore-pre-saved-touch', detail);
}

/**
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {boolean}
 */
export function latchRop2QuikSaveTap(c, lx, ly) {
  const tapPolicyOpt = readRop2InputPolicy(c);
  const wSaving = c.state.save.worldSaveStep !== 0 && c.state.save.worldSaveStep !== 1;
  const cSaving = c.state.save.collSaveStep !== 0 && c.state.save.collSaveStep !== 1;
  if (wSaving || cSaving) {
    const ignoreSaving = applyRoP2Patch(tapPolicyOpt, 'ROP2-B19', 'QuikSave_checkTouchPoint:ignore-saving-touch', {
      worldStep: c.state.save.worldSaveStep, collStep: c.state.save.collSaveStep,
    });
    if (ignoreSaving) return false;
  }
  return latchRop2TouchPoint(c, lx, ly, { policy: tapPolicyOpt });
}
