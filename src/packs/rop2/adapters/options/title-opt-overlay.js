// @ts-check
/**
 * Pack-2 host options surfaces — Title options overlay open/close, net seed init, pen reset and save-on-close.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { setRoP2NetworkCadence } from '../../domain/cadence.js';
import { createRoP2Options, ifChangeThenSave, synchOptions } from '../../domain/options.js';
import { applyRoP2Patch } from '../../domain/patches/policy.js';
import { rop2TakeTouchPoint } from '../../presentation/ui/key-latch.js';
import { createRoP2NetManage } from '../../presentation/ui/net-manage.js';

/**
 * @param {any} c
 * @param {any} opts
 * @returns {{ hasRunSave: boolean, smsAgreeCount: number }}
 */
export function readTitleNetSeed(c, opts) {
  const saves = c.state.session.host?.saves ?? null;
  let hasRunSave = opts.hasRunSave;
  if (hasRunSave === undefined) {
    hasRunSave = saves && typeof saves.isExistKGData === 'function'
      ? saves.isExistKGData()
      : Boolean(saves && saves.hasRunSave && saves.hasRunSave());
  }
  let smsAgreeCount = opts.smsAgreeCount;
  if (!Number.isInteger(smsAgreeCount)) {
    if (saves && typeof saves.readSmsAgreeCount === 'function') smsAgreeCount = saves.readSmsAgreeCount();
    else smsAgreeCount = c.rop2GetSmsCount();
  }
  return { hasRunSave, smsAgreeCount };
}

/**
 * @param {any} c
 * @param {any} initialNetState
 * @param {any} handoffOpts
 * @returns {any}
 */
export function resolveRop2TitleNetInit(c, initialNetState, handoffOpts) {
  let opts = /** @type {any} */ ({});
  if (initialNetState && typeof initialNetState === 'object') opts = initialNetState;
  else if (handoffOpts && typeof handoffOpts === 'object') opts = handoffOpts;
  const netState = typeof initialNetState === 'number' ? initialNetState : opts.netState;
  const rawPen = c.state.session.hfPen?.color ?? null;
  const pol = c.patchPolicy;
  let pen = rawPen;
  if (rawPen && rawPen !== '#ffffff' && pol
    && applyRoP2Patch(pol, 'ROP2-B21', 'OptMenu_OnMsgOpen:init-font-pen', { prevPen: rawPen })) {
    pen = '#ffffff';
    if (c.state.session.hfPen) c.state.session.hfPen.color = '#ffffff';
  }
  const fontColor = opts.fontColor ?? pen;
  if (typeof netState !== 'number') return { pen, fontColor, netmanage: null };
  const cursor = Number.isInteger(opts.cursor) ? opts.cursor : (netState === 4 ? 1 : 0);
  const { hasRunSave, smsAgreeCount } = readTitleNetSeed(c, opts);
  return {
    pen,
    fontColor,
    netmanage: createRoP2NetManage(/** @type {any} */ ({
      netState,
      cursor,
      hasRunSave,
      ...(fontColor ? { fontColor } : {}),
      smsAgreeCount,
      smsCount: smsAgreeCount,
    })),
  };
}

/**
 * @param {any} c
 * @param {any} netInit
 * @returns {any}
 */
export function createRop2TitleOptOverlay(c, netInit) {
  let values = null;
  try { values = c.rop2.session.getRoP2Options(); } catch { values = null; }
  return {
    sel: 0,
    renderedSel: 0,
    // ORIGINAL-BUG P2-S07-R4-01: Fast title Options entry inherits the process
    // HFont pen (RGB 0x333333 from Title_Render @ 0x38910).
    livePen: netInit.fontColor ?? netInit.pen,
    state: synchOptions(createRoP2Options(/** @type {any} */ (Array.isArray(values) ? values : null))),
    netmanage: netInit.netmanage,
    // S08-04: OptMenu_OnMsgOpen @ 0x46d60..@ 0x46e00 installs OptMenu_Render
    // @ 0x49110 without rendering; only the next scheduled timerCB paints.
    firstRenderPending: true,
    ready: Boolean(c.state.art.menuArt),
  };
}

/**
 * @param {any} c
 * @param {any} ov
 * @param {string} [message]
 * @returns {boolean}
 */
export function guardRop2PendingOptionRead(c, ov, message = '검은방 2 — 옵션 불러오기 실패 (저장 불가 상태).') {
  if (!c.recoverRop2PendingProfile || c.recoverRop2PendingProfile()) return true;
  if (ov) ov.saveRefused = true;
  if (c.canvas?.dataset) c.canvas.dataset.rop2OptionSaveFailed = '1';
  c.rop2Status?.(message);
  return false;
}

/**
 * @param {any} c
 * @param {number | any} initialNetState
 * @param {any} [handoffOpts]
 * @returns {Promise<void>}
 */
export async function openRoP2TitleOptions(c, initialNetState, handoffOpts = null) {
  if (c.state.input.keyLatch) rop2TakeTouchPoint(c.state.input.keyLatch);
  const wasPending = Boolean(c.recoverRop2PendingProfile);
  const recovered = guardRop2PendingOptionRead(c, null);
  const netOpts = recovered && wasPending && handoffOpts && typeof handoffOpts === 'object'
    ? { ...handoffOpts, smsAgreeCount: undefined }
    : handoffOpts;
  const netInit = recovered ? resolveRop2TitleNetInit(c, initialNetState, netOpts) : resolveRop2TitleNetInit(c, null, null);
  const openedOverlay = createRop2TitleOptOverlay(c, netInit);
  if (!recovered) openedOverlay.saveRefused = true;
  c.state.menu.optOverlay = openedOverlay;
  c.canvas.dataset.rop2OptOverlay = 'open';
  c.state.session.host.title.unmount({ keepStaged: true });
  // OptMenu_OnMsgOpen(1,0) @ 0x46dc0: latch _iRealBg + free — the title BGM
  // goes SILENT while the overlay owns input (sweep-audio D-D2).
  try { c.state.session.host.audio.handle({ type: 'menu', menu: 'options', phase: 'open' }); } catch { /* expected: reducer */ }
  try {
    await c.ensureRoP2MenuArt();
    if (c.state.menu.optOverlay !== openedOverlay) return;
    openedOverlay.ready = true;
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2TitleError = String(error?.message ?? error);
  }
}

/**
 * @param {any} c
 * @param {{ resetCursor?: boolean, restoreSavedBgm?: boolean, saveOptions?: boolean, forceSaveOptions?: boolean }} [opts]
 * @returns {boolean} false when a patched save refusal keeps the overlay open for retry
 */
export function closeRoP2TitleOptions(c, opts) {
  const resetCursor = Boolean(opts && opts.resetCursor);
  const restoreSavedBgm = opts?.restoreSavedBgm !== false;
  const saveOptions = opts?.saveOptions !== false;
  const forceSaveOptions = Boolean(opts && opts.forceSaveOptions);
  if (c.state.input.keyLatch) rop2TakeTouchPoint(c.state.input.keyLatch);
  resetRop2TitlePenBoundary(c);
  const ov = c.state.menu.optOverlay;
  // S08-R7-01 / ROP2-B19: try the save BEFORE unmounting the overlay; a
  // refused patched write keeps it open (the failure is already visible)
  // so the same edit retries on the next close once storage recovers.
  // Strict-original (and stub persists) close unconditionally, as before.
  if (ov && saveOptions && !saveRop2TitleOptOnClose(c, ov, forceSaveOptions)) return false;
  if (ov) ov.saveRefused = false; // dismiss/unmount: the local notice dies here
  c.state.menu.optOverlay = null;
  if (ov?.netmanage?.netState === 24) c.rop2ApplyNetworkCadence(false);
  else setRoP2NetworkCadence(false);
  c.canvas.dataset.rop2OptOverlay = 'closed';
  // S08-04: MenuFrame_OnMsgOpen @ 0x63bb0 installs MenuFrame_Render @ 0x63e24
  // without drawing; the next scheduled timerCB renders the root menu.
  if (restoreSavedBgm) restoreRop2TitleMenu(c, resetCursor);
  else mountRop2TitleWithoutReload(c, resetCursor);
  return true;
}

/**
 * @param {any} c
 * @returns {void}
 */
export function resetRop2TitlePenBoundary(c) {
  const pen = c.state.session.hfPen;
  const pol = c.patchPolicy;
  if (!pen || pen.color === '#ffffff' || !pol) return;
  if (applyRoP2Patch(pol, 'ROP2-B21', 'OptMenu_Close:reset-global-pen-boundary', { prevPen: pen.color })) {
    pen.color = '#ffffff';
  }
}

/**
 * OptMenu_ifChangeThenSave @ 0x46724: persist ONLY on a diff.
 * @param {any} c
 * @param {any} ov
 * @param {boolean} forceSaveOptions
 * @returns {boolean} false only when the patched persist refused the write
 */
export function saveRop2TitleOptOnClose(c, ov, forceSaveOptions) {
  try {
    const { changed } = /** @type {any} */ (ifChangeThenSave)(ov.state);
    // A previously refused write stays retryable even when this visit made
    // no new edit: reopening synchs the baseline to the live values, so a
    // clean diff must not swallow the pending save.
    if (!changed && !forceSaveOptions && !c.rop2?.pendingProfileSave) return guardRop2PendingOptionRead(c, ov);
    const result = c.persistRoP2Profile?.();
    // The real persist records a patched refusal as pendingProfileSave;
    // stub persists (undefined, no pending) keep the old close-anyway path.
    // A refusal on THIS overlay raises its local notice; pending remains
    // only the retry flag and the notice dies with the overlay.
    const failed = result === false || Boolean(c.rop2?.pendingProfileSave);
    if (failed) ov.saveRefused = true;
    return !failed;
  } catch { return true; /* expected: nothing comparable: leave the profile standing */ }
}

/**
 * ORIGINAL-BUG P2-S16-R2-02: out-of-game OptMenu_KeyPressed CLR
 * (@ 0x47a20 -> @ 0x479bc) runs MenuFrame_OnMsgOpen(0) then reloads _iRealBg and
 * calls SM_PlayBg(1), playing a stale room track on the main menu.
 * @param {any} c
 * @param {boolean} resetCursor
 * @returns {void}
 */
export function restoreRop2TitleMenu(c, resetCursor) {
  c.state.session.host.title.mount({ resetCursor, skipPhaseAudio: true });
  try { c.state.session.host.audio.handle({ type: 'menu', menu: 'options', phase: 'clear', inGame: false }); } catch { /* expected: reducer */ }
}

/**
 * NetMenu_clearKey @ 0x6c910 -> MenuFrame_OnMsgOpen(1) @ 0x6c918: rebuilds
 * MenuFrame on track 0 without reloading _iRealBg.
 * @param {any} c
 * @param {boolean} resetCursor
 * @returns {void}
 */
export function mountRop2TitleWithoutReload(c, resetCursor) {
  try { c.state.session.host.audio.handle({ type: 'menu', menu: 'options', phase: 'close' }); } catch { /* expected: reducer */ }
  c.state.session.host.title.mount({ resetCursor });
}
