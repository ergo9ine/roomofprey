// @ts-check
/**
 * Pack-2 host options surfaces.
 *
 * The shared row-intent dispatcher (`OptMenu_setValue @ 0x46788`), the title
 * OptMenu/NetManage overlay (`OptMenu_OnMsgOpen(1,0) @ 0x46d60`,
 * `NetMenu_* @ 0x6b9e0`) and the in-game opt leaf reducers. Extracted from
 * `src/packs/rop2/index.js` lines 6753-7303; every ARM `@ 0x...` provenance
 * comment and `canvas.dataset.rop2*` key is preserved.
 */

import {
  applyRoP2FrameRateIntent,
  getRoP2DefaultFrameSliceMs,
  getRoP2FrameSliceMs,
  installRoP2DefaultFrameRate,
  setRoP2NetworkCadence,
  stageRoP2FrameRateIntent,
} from '../domain/cadence.js';
import {
  createRoP2Options,
  cycleOption,
  ifChangeThenSave,
  optionIntents,
  synchOptions,
} from '../domain/options.js';
import { applyRoP2Patch } from '../domain/patches/policy.js';
import {
  ROP2_OPTMENU,
  ROP2_SAVE_POPUP,
  describeRoP2NetManageDraw,
  describeRoP2OptMenuDraw,
  describeRoP2PopupMsgDraw,
  paintRoP2SecondaryPlan,
  rop2PopupMsgFrame,
  validateRoP2SecondaryAssets,
} from '../presentation/render/secondary.js';
import {
  ROP2_SUBTITLE_PHASE,
  describeRoP2SmsConnectingDraw,
  paintRoP2TitlePlan,
} from '../presentation/render/title.js';
import { paintRoP2HostBackdrop, paintRoP2HostCancel, paintRoP2HostSubTitle } from './ui/backdrop.js';
import { rop2TakeTouchPoint } from '../presentation/ui/key-latch.js';
import { createRoP2NetManage, netManageBodyPen, netManageKey, netManageTap } from '../presentation/ui/net-manage.js';
import {
  optMenuKeyVerdict,
  optMenuTapOutcome,
  secondaryCancelZoneAt,
  secondaryCursorShift,
  secondarySubtitleAt,
} from '../presentation/ui/secondary.js';
import { readRop2WallMs } from './state.js';

const ROP2_OPTIONS_FALLBACK_POLICY = Object.freeze({ isEnabled: () => false, patchFired: () => {} });
const ROP2_OPTIONS_NET_TEXT = Object.freeze({
  4: ['t/T_SKT', 0],
  5: ['t/T_SKT', 1],
  6: ['t/T_SKT', 2],
  7: ['t/T_SKT', 3],
  8: ['t/T_SKT', 4],
  20: ['t/T_MAINM', 32],
});

/**
 * @param {any} c
 * @returns {any}
 */
function readRop2OptionsPolicy(c) {
  return c.patchPolicy ?? ROP2_OPTIONS_FALLBACK_POLICY;
}

/**
 * OptMenu_setValue @ 0x46788 -> SM_SetVibrator @ 0x71124 (Options row 5).
 * @param {any} c
 * @param {boolean} enabled
 * @returns {void}
 */
function applyRop2VibrationIntent(c, enabled) {
  const on = enabled ? 1 : 0;
  if (c.canvas?.dataset) c.canvas.dataset.rop2VibrationEnabled = String(on);
}

/**
 * S07-01: row 3 stages the default FPS into _mTimer+0x10 (MyTimer_changeDefaultFps
 * at 0x68b0c); the live quantum installs it only at gameplay start.
 * @param {any} c
 * @param {any} intent
 * @param {boolean} immediate
 * @returns {void}
 */
function applyRop2FrameRateOption(c, intent, immediate) {
  const applyFn = (!immediate && typeof stageRoP2FrameRateIntent === 'function')
    ? stageRoP2FrameRateIntent : applyRoP2FrameRateIntent;
  const ms = applyFn(intent);
  if (ms !== null && immediate) installRoP2DefaultFrameRate();
  if (ms === null) return;
  const liveSliceMs = typeof getRoP2FrameSliceMs === 'function' ? getRoP2FrameSliceMs() : ms;
  const defaultSliceMs = typeof getRoP2DefaultFrameSliceMs === 'function' ? getRoP2DefaultFrameSliceMs() : ms;
  if (c.state.session.hostCtx) c.state.session.hostCtx.gameTickMs = liveSliceMs;
  c.canvas.dataset.rop2FrameSliceMs = String(liveSliceMs);
  c.canvas.dataset.rop2DefaultFrameSliceMs = String(defaultSliceMs);
}

/**
 * One OptMenu_setValue apply round intent (rows 0..6), dispatched onto the
 * sourced effect readers. State persists through the sob codec.
 * @param {any} c
 * @param {any} intent
 * @param {{ immediate?: boolean }} [options]
 * @returns {void}
 */
function dispatchRoP2OptionIntent(c, intent, { immediate = false } = {}) {
  if (!intent) return;
  if (intent.type === 'bgmEnabled') {
    try { c.state.session.host.audio.setBgmEnabled(intent.enabled); } catch { /* expected: reducer */ }
    return;
  }
  if (intent.type === 'sfxEnabled') {
    // Approved ROP2-B09 (S06-20): feed Options row-2 (_isOnOffEff) into Pack 2 audio state.
    try { c.state.session.host.audio.setSfxEnabled?.(intent.enabled); } catch { /* expected: reducer */ }
    return;
  }
  if (intent.type === 'vibrationEnabled') {
    applyRop2VibrationIntent(c, intent.enabled);
    return;
  }
  if (intent.type === 'frameRate') {
    applyRop2FrameRateOption(c, intent, immediate);
    return;
  }
  if (intent.type !== 'masterVolume') return;
  // Row-0 reader: level (slider*20 @ 0x467cc) back to the 0..5 slider domain.
  const value = intent.level / 20;
  if (!Number.isInteger(value) || value < 0 || value > 5) return;
  try { c.state.session.host.audio.handle({ type: 'options', row: 0, value }); } catch { /* expected: reducer */ }
}

/**
 * OptMenu_ReadFile @ 0x4691c runs every row on EVERY load (`cmp r6,#7`).
 * @param {any} c
 * @param {number[] | null} persisted7
 * @returns {void}
 */
function applyRoP2OptionIntents(c, persisted7) {
  let live = null;
  try { live = c.rop2.session.getRoP2Options(); } catch { live = null; }
  const values = Array.from({ length: 7 }, (_, i) => {
    if (Array.isArray(persisted7) && Number.isInteger(persisted7[i])) return persisted7[i];
    if (Array.isArray(live) && Number.isInteger(live[i])) return live[i];
    return 0;
  });
  for (let i = 0; i <= 6; i += 1) {
    for (const intent of optionIntents(i, values[i])) dispatchRoP2OptionIntent(c, intent, { immediate: true });
  }
  mirrorRop2OptionsApplied(c, values);
}

/**
 * P2-G04: the `rop2OptionsApplied` dataset mirror must track live option
 * changes, not only the initial boot apply. `values` may be the 8-byte
 * live `_iOptionSel` array; only the 7 persisted bytes are mirrored.
 * @param {any} c
 * @param {ReadonlyArray<number>} values
 * @returns {void}
 */
function mirrorRop2OptionsApplied(c, values) {
  if (!c.canvas?.dataset || !Array.isArray(values)) return;
  c.canvas.dataset.rop2OptionsApplied = values.slice(0, 7).join(',');
}

/**
 * @param {any} c
 * @returns {any}
 */
function rop2SecondaryDims(c) {
  const manifest = c.rop2.pack2.manifest;
  const record = manifest.recordByName.get('i/IMG_CMENU');
  const banks = /** @type {any} */ ({ CMENU: [] });
  for (const id of record?.imageIds ?? []) {
    const image = manifest.imageById.get(id);
    banks.CMENU.push(image ? { width: image.width, height: image.height } : null);
  }
  return { banks };
}

/**
 * @param {any} c
 * @param {number} netState
 * @returns {string}
 */
function readRop2NetManageBodyText(c, netState) {
  const spec = /** @type {any} */ (ROP2_OPTIONS_NET_TEXT)[netState];
  const bank = spec ? c.rop2.content?.textBanks?.[spec[0]]?.entries?.[spec[1]] : null;
  if (bank !== undefined && bank !== null) return bank;
  return c.rop2.content?.textBanks?.['t/T_MAINM']?.entries?.[35] ?? '';
}

/**
 * @param {any} c
 * @param {any} nm
 * @param {any} entries
 * @returns {string[]}
 */
function readRop2NetManageLabels(c, nm, entries) {
  if (nm.netState === 23 || nm.netState === 6) return [entries[16] ?? 'OK'];
  if (nm.netState === 8) return [];
  return [entries[0] ?? '예', entries[1] ?? '아니오'];
}

/**
 * @param {any} c
 * @returns {any}
 */
function describeRop2TitleOptOps(c) {
  const entries = c.rop2.content?.textBanks?.['t/T_SYS']?.entries ?? [];
  const labels = [2, 3, 4, 5, 6, 7, 8, 9].map((id) => entries[id] ?? `?0:${id}?`);
  const valueStrings = {
    on: entries[10] ?? 'ON', off: entries[11] ?? 'OFF',
    basic: entries[12] ?? '', word: entries[13] ?? '',
  };
  return { labels, valueStrings, entries };
}

/**
 * While the NetManage leaf owns the element (F-01) the rows give way to the
 * NetMenu 4/5/6/7/8/20/23 screen; state 24 is the SMS connecting frame.
 * @param {any} c
 * @param {any} nm
 * @param {any} entries
 * @param {any} titleOptPolicy
 * @returns {any}
 */
function describeRop2NetManageOps(c, nm, entries, titleOptPolicy, netBodyPen = netManageBodyPen(nm)) {
  return describeRoP2NetManageDraw({
    netState: nm.netState,
    cursor: nm.cursor,
    fontColor: netBodyPen,
    bodyPen: netBodyPen,
    policy: titleOptPolicy,
    bodyText: readRop2NetManageBodyText(c, nm.netState),
    labels: readRop2NetManageLabels(c, nm, entries),
  });
}

/**
 * @param {any} c
 * @param {any} ov
 * @returns {{ ops: any, paintingConn: boolean, netBodyPen: string }}
 */
function resolveRop2TitleOptPlan(c, ov) {
  const sel = ov.sel;
  const values = [...ov.state.values];
  const { labels, valueStrings, entries } = describeRop2TitleOptOps(c);
  const nm = ov.netmanage;
  const paintingConn = Boolean(nm && (nm.netState === 24 || nm.paintConn));
  const titleOptPolicy = readRop2OptionsPolicy(c);
  const netBodyPen = nm && !paintingConn ? netManageBodyPen(nm) : '#ffffff';
  let ops = null;
  if (!nm) ops = describeRoP2OptMenuDraw({ sel, values, labels, valueStrings, head: { inGame: false }, policy: titleOptPolicy });
  else if (!paintingConn) ops = describeRop2NetManageOps(c, nm, entries, titleOptPolicy, netBodyPen);
  return { ops, paintingConn, netBodyPen };
}

/**
 * F8 (sweep-title-mobile §5b): the menu art builder stores the banks under
 * .banks (ensureRoP2MenuArt: { banks, sprites, spriteImages, font }).
 * @param {any} c
 * @returns {any}
 */
function rop2SecondaryAssets(c) {
  const art = c.state.art.menuArt;
  return {
    banks: { CMENU: (art?.banks?.CMENU ?? []) },
    sprites: { M_SUB: art?.sprites?.M_SUB ?? null, CONN: art?.sprites?.CONN ?? null },
    spriteImages: { M_SUB: art?.spriteImages?.M_SUB ?? [], CONN: art?.spriteImages?.CONN ?? [] },
    font: art?.font ?? null,
  };
}

/**
 * [tick-fix] GameMenu_drawBack @ 0x47fd4 opens with its title arm
 * (@ 0x48378 -> MenuFrame_drawBack @ 0x639f8): the black clear + the
 * s/SPR_TITLE action-3 backdrop, repainted under the blend EVERY frame.
 * @param {any} c
 * @param {any} secAssets
 * @returns {void}
 */
function paintRop2TitleOptBackdrop(c, secAssets) {
  if (!c.state.session.host.title.paintMenuFrameBack()) {
    const ctx = c.renderer.ctx;
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, c.canvas.width, c.canvas.height);
  }
  const backdrop = paintRoP2HostBackdrop(c.renderer.ctx, secAssets, undefined, false, c.rop2.session?.gameFrameCount);
  c.state.menu.optOverlay.backdropAudit = backdrop;
}

/**
 * GameMenu_drawSubMenuTitle @ 0x46e88/0x46eac: ONE shared frame byte across
 * the title chain, this overlay and the Collection hub.
 * @param {any} c
 * @param {any} secAssets
 * @param {boolean} hasNetManage
 * @returns {any}
 */
function paintRop2TitleOptSubtitle(c, secAssets, hasNetManage) {
  const ov = c.state.menu.optOverlay;
  const subCell = ROP2_SUBTITLE_PHASE.cell | 0;
  ov.subCell = subCell;
  if (hasNetManage) return null;
  // S08-01 / S08-28: only a scheduled OptMenu_Render updates the pen row.
  ROP2_SUBTITLE_PHASE.cell = (subCell + 1) % 16;
  ov.renderedSel = ov.sel;
  const pen = ov.sel === 7 ? '#ffffff' : '#4c4c4c';
  ov.livePen = pen;
  if (c.state.session.hfPen) c.state.session.hfPen.color = pen;
  ov.firstRenderPending = false; // OptMenu_Render @ 0x49110 has painted
  return paintRoP2HostSubTitle(c.renderer.ctx, secAssets, ROP2_OPTMENU.subTitle, subCell);
}

/**
 * @param {any} c
 * @param {{ ops: any, paintingConn: boolean, netBodyPen: string }} plan
 * @param {any} secAssets
 * @returns {{ audit: any, cancel: any }}
 */
function paintRop2TitleOptPlans(c, plan, secAssets) {
  const nm = c.state.menu.optOverlay.netmanage;
  if (plan.paintingConn) {
    // NetMenu_Render @ 0x6bcc0 draws the popup @ 0x6bd00 and the CURRENT
    // SPR_CONN cell @ 0x6bd40 even on the Network_CheckConnTime timeout frame.
    const connCell = (nm.paintConn ? nm.paintConn.cell : nm.drawConnCell) | 0;
    return {
      audit: paintRoP2TitlePlan(c.renderer.ctx, describeRoP2SmsConnectingDraw({ connCell }), c.state.art.hostArt),
      cancel: null,
    };
  }
  const audit = paintRoP2SecondaryPlan(c.renderer.ctx, plan.ops, secAssets);
  const cancel = nm && !plan.ops.hasCancel ? null : paintRoP2HostCancel(c.renderer.ctx, secAssets);
  return { audit, cancel };
}

/**
 * @param {any} c
 * @param {{ paintingConn: boolean, netBodyPen: string }} plan
 * @returns {void}
 */
function applyRop2TitleOptNetPen(c, plan) {
  const ov = c.state.menu.optOverlay;
  const nm = ov.netmanage;
  if (!nm || plan.paintingConn) return;
  const netPen = nm.pen ?? plan.netBodyPen;
  if (!netPen) return;
  ov.livePen = netPen;
  if (c.state.session.hfPen) c.state.session.hfPen.color = netPen;
}

/**
 * S08-R7-01 / ROP2-B19: the failure notice is LOCAL to this overlay: set
 * only by a failed save attempt on this overlay and cleared when it
 * unmounts (dismiss), so a fresh visit never inherits a stale failure.
 * pendingProfileSave stays the dirty-retry flag only, and diagnostic
 * dataset never drives input routing.
 * @param {any} c
 * @returns {boolean}
 */
function hasRop2TitleSaveRefusal(c) {
  return c.state.menu.optOverlay?.saveRefused === true;
}

/**
 * @param {any} c
 * @param {{ scheduled?: boolean }} [opts]
 * @returns {void}
 */
function paintRoP2TitleOptions(c, opts) {
  const scheduled = Boolean(opts && opts.scheduled);
  const ov = c.state.menu.optOverlay;
  if (!ov) return;
  // S08-04: OptMenu_Render @ 0x49110 and NetMenu_Render @ 0x6b9e0 are reached
  // solely from timerCB @ 0x68c84 -> MainFrame_Render @ 0x5b80c.
  if (!scheduled) return;
  const plan = resolveRop2TitleOptPlan(c, ov);
  if (plan.ops) validateRoP2SecondaryAssets(plan.ops, rop2SecondaryDims(c));
  const secAssets = rop2SecondaryAssets(c);
  paintRop2TitleOptBackdrop(c, secAssets);
  const subtitle = paintRop2TitleOptSubtitle(c, secAssets, Boolean(ov.netmanage));
  const { audit, cancel } = paintRop2TitleOptPlans(c, plan, secAssets);
  applyRop2TitleOptNetPen(c, plan);
  // S08-R7-01 / ROP2-B19: while a patched save refusal stands, the stock
  // one-line save popup (MenuFrame setPopupMsg @ 0x61424) carries the
  // approved failure word over the rows — the player-visible failure the
  // INSPECT-only status line cannot give.
  let saveFail = null;
  if (hasRop2TitleSaveRefusal(c)) {
    saveFail = paintRoP2SecondaryPlan(c.renderer.ctx, describeRoP2PopupMsgDraw({
      text: ROP2_SAVE_POPUP.failTexts.normal,
      width: ROP2_SAVE_POPUP.frame.w,
    }), secAssets);
  }
  c.canvas.dataset.rop2OptOverlayPaint = JSON.stringify({
    ...audit, backdrop: ov.backdropAudit, subtitle, cancel, ...(saveFail ? { saveFail } : {}),
  });
  if (ov.netmanage) ov.netmanage.paintConn = null; // draw-then-increment consumed this Render
}

/**
 * @param {any} c
 * @param {any} opts
 * @returns {{ hasRunSave: boolean, smsAgreeCount: number }}
 */
function readTitleNetSeed(c, opts) {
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
function resolveRop2TitleNetInit(c, initialNetState, handoffOpts) {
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
function createRop2TitleOptOverlay(c, netInit) {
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

/** @param {any} c @param {any} ov */ function guardRop2PendingOptionRead(c, ov, message = '검은방 2 — 옵션 불러오기 실패 (저장 불가 상태).') {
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
async function openRoP2TitleOptions(c, initialNetState, handoffOpts = null) {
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
function closeRoP2TitleOptions(c, opts) {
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
function resetRop2TitlePenBoundary(c) {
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
function saveRop2TitleOptOnClose(c, ov, forceSaveOptions) {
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
function restoreRop2TitleMenu(c, resetCursor) {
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
function mountRop2TitleWithoutReload(c, resetCursor) {
  try { c.state.session.host.audio.handle({ type: 'menu', menu: 'options', phase: 'close' }); } catch { /* expected: reducer */ }
  c.state.session.host.title.mount({ resetCursor });
}

/**
 * @param {any} c
 * @param {any} next
 * @returns {void}
 */
function applyRop2OptionCycle(c, next) {
  c.rop2.session.setRoP2Options([...next.state.values], { allowBusy: true });
  mirrorRop2OptionsApplied(c, next.state.values);
  for (const intent of next.intents) dispatchRoP2OptionIntent(c, intent);
  for (const fb of next.feedback) {
    // SM_Vibrator(500) @ 0x46b3c; SM_PlayMenu @ 0x71560 == SFX 0 via the
    // reducer's optionsLR cue (options.js emits {type:'menuSfx'} per keyLR).
    if (fb.type === 'menuSfx') {
      try { c.state.session.host.audio.handle({ type: 'cue', cue: 'optionsLR' }); } catch { /* expected: reducer */ }
    } else if (fb.type === 'vibrate' && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try { navigator.vibrate(fb.ms); } catch { /* expected: best-effort */ }
    }
  }
}

/**
 * OptMenu_keyLR @ 0x46970 through the committed reducer.
 * @param {any} c
 * @param {number} row
 * @param {'left'|'right'} direction
 * @returns {void}
 */
function cycleRoP2TitleOption(c, row, direction) {
  const ov = c.state.menu.optOverlay;
  if (!ov) return;
  const next = cycleOption(ov.state, row, direction);
  ov.state = next.state;
  ov.sel = row;
  c.recoverRop2PendingProfile?.markRow?.(row);
  try { applyRop2OptionCycle(c, next); } catch { /* expected: busy room ignores option write while intents still dispatch */ }
  c.canvas.dataset.rop2OptOverlayValues = [...next.state.values].join(',');
}

/**
 * @param {any} c
 * @param {number} row
 * @param {'left'|'right'} direction
 * @returns {void}
 */
function cycleRoP2MenuOption(c, row, direction) {
  const opt = c.state.menu.optLeaf;
  if (!opt) return;
  const next = cycleOption(opt.state, row, direction);
  opt.state = next.state;
  c.recoverRop2PendingProfile?.markRow?.(row);
  try { applyRop2OptionCycle(c, next); } catch { /* expected: busy room ignores option write while intents still dispatch */ }
  c.canvas.dataset.rop2MenuOptValues = [...next.state.values].join(',');
}

/**
 * F-01: apply a NetManage machine result on the title overlay — 'options'
 * closes the leaf back to the rows, 'exit-root' leaves the whole overlay.
 * @param {any} c
 * @param {any} r
 * @returns {string}
 */
function applyRoP2TitleNetManage(c, r) {
  const count = r.nextSmsCount ?? null;
  if (count !== null && !guardRop2PendingOptionRead(c, c.state.menu.optOverlay, '검은방 2 — 옵션 저장 실패 (저장 불가 상태).')) return 'options:netmanage';
  if (count !== null) c.rop2SetSmsCount(count);
  if (count !== null && r.ack) {
    // NetMenu_KeyPressed state 23 @ 0x6d118..0x6d128 increments the byte and
    // OptMenu_saveFile @ 0x46690 writes it to sob offset 11.
    try { c.state.session.host.saves.saveSmsAgreeCount(count, c.rop2.session?.exportProfile?.() ?? null); } catch { /* expected: storage best-effort */ }
  }
  if (r.effect === 'options') return applyRop2NetManageBack(c);
  if (r.effect === 'exit-root') return applyRop2NetManageExitRoot(c, r);
  const ov = c.state.menu.optOverlay;
  if (r.state?.netState === 24 && ov.netmanage?.netState !== 24) {
    c.rop2ApplyNetworkCadence(true); // Network_SMS_Con_Agree -> 5 FPS connecting
  }
  ov.netmanage = r.state;
  return 'options:netmanage';
}

/**
 * @param {any} c
 * @returns {string}
 */
function applyRop2NetManageBack(c) {
  const ov = c.state.menu.optOverlay;
  if (c.state.input.keyLatch) rop2TakeTouchPoint(c.state.input.keyLatch);
  ov.sel = 7;
  const backPen = resolveRop2TitleBackPen(c, ov);
  ov.livePen = backPen;
  if (c.state.session.hfPen && backPen) c.state.session.hfPen.color = backPen;
  ov.netmanage = null;
  return 'options:netmanage-back';
}

/**
 * @param {any} c
 * @param {any} ov
 * @returns {any}
 */
function resolveRop2TitleBackPen(c, ov) {
  const raw = ov.netmanage?.pen ?? ov.netmanage?.fontColor ?? ov.livePen;
  const pol = c.patchPolicy;
  if (!raw || raw === '#ffffff' || !pol) return raw;
  return applyRoP2Patch(pol, 'ROP2-B21', 'OptMenu_OnMsgOpen:explicit-white-pen', { prevPen: raw })
    ? '#ffffff' : raw;
}

/**
 * ORIGINAL-BUG P2-S08-R5-01: OptMenu row-7 OK (@ 0x47a28..@ 0x47a4c) and
 * NetMenu state-6 CLR (@ 0x6c900..@ 0x6c918) never call OptMenu_ifChangeThenSave.
 * @param {any} c
 * @param {any} r
 * @returns {string}
 */
function applyRop2NetManageExitRoot(c, r) {
  const saveAck = Boolean(r.ack);
  const persistEdited = !saveAck && c.patchPolicy?.isEnabled('ROP2-B11');
  if (persistEdited) {
    c.patchPolicy.patchFired({ id: 'ROP2-B11', site: 'NetMenu_clearKey:title-state6-persist-options' });
  }
  // S08-R7-01 / ROP2-B19: a pending refused write retries at this close too.
  const retryPending = !saveAck && Boolean(c.rop2?.pendingProfileSave);
  closeRoP2TitleOptions(c, {
    resetCursor: true,
    restoreSavedBgm: false,
    saveOptions: saveAck || persistEdited || retryPending,
    forceSaveOptions: saveAck,
  });
  return 'options:netmanage-root';
}

/**
 * S08-R7-01 / ROP2-B19: taps under the refusal notice never reach the
 * rows/machine beneath it: the popup retries, cancel/back leaves safely
 * without a write or a success claim, everything else is swallowed.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function tapRop2TitleSaveRefusal(c, lx, ly) {
  if (secondaryCancelZoneAt(lx, ly) >= 0) {
    closeRoP2TitleOptions(c, { saveOptions: false });
    return 'options:cancel';
  }
  if (secondarySubtitleAt(lx, ly)) {
    closeRoP2TitleOptions(c, { saveOptions: false });
    return 'options:back';
  }
  const frame = rop2PopupMsgFrame(ROP2_SAVE_POPUP.frame.w);
  if (lx >= frame.x && lx < frame.x + frame.w && ly >= frame.y && ly < frame.y + frame.h) {
    closeRoP2TitleOptions(c);
    return 'options:cancel';
  }
  return 'options:noop';
}

/**
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function rop2TitleOptionsTap(c, lx, ly) {
  if (!c.state.menu.optOverlay) return 'none';
  try { c.state.session.host.audio.noteGesture(); } catch { /* expected: autoplay retry is best-effort */ }
  if (hasRop2TitleSaveRefusal(c)) return tapRop2TitleSaveRefusal(c, lx, ly);
  if (c.state.menu.optOverlay.netmanage) return tapRop2TitleNetManage(c, lx, ly);
  return tapRop2TitleOptRows(c, lx, ly);
}

/**
 * NetMenu_checkTouchPoint @ 0x6a368: states 4/6/23 unconditionally post OK (-5)
 * for ANY point on screen, including the Cancel zone and subtitle band.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function tapRop2TitleNetManage(c, lx, ly) {
  const ov = c.state.menu.optOverlay;
  return applyRoP2TitleNetManage(c, netManageTap(ov.netmanage, lx, ly, {
    nowMs: readRop2WallMs(c),
    policy: readRop2OptionsPolicy(c),
  }));
}

/**
 * OptMenu_checkTouchPoint @ 0x474cc order: selectClear -> subTitle -> the
 * 8-row scan (no leaf strip out-of-game).
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function tapRop2TitleOptRows(c, lx, ly) {
  const ov = c.state.menu.optOverlay;
  if (secondaryCancelZoneAt(lx, ly) >= 0) {
    closeRoP2TitleOptions(c);
    return 'options:cancel';
  }
  if (secondarySubtitleAt(lx, ly)) {
    closeRoP2TitleOptions(c);
    return 'options:back';
  }
  const out = optMenuTapOutcome(lx, ly, ov.sel);
  if (out.action === 'move-cursor') {
    ov.sel = out.row;
    return 'options:move';
  }
  if (out.action === 'cycle-left' || out.action === 'cycle-right') {
    cycleRoP2TitleOption(c, out.row, out.action === 'cycle-left' ? 'left' : 'right');
    return `options:${out.action}`;
  }
  if (out.action !== 'net-manage') return `options:${out.action}`;
  if (!guardRop2PendingOptionRead(c, ov)) return 'options:noop';
  if (c.state.input.keyLatch) rop2TakeTouchPoint(c.state.input.keyLatch);
  // ORIGINAL-BUG P2-S07-R4-01: Fast title Options entry inherits the process
  // HFont pen (RGB 0x333333 from Title_Render @ 0x38910).
  const fontColor = resolveRop2TitleTapNetFont(c, ov);
  ov.netmanage = createRoP2NetManage({
    hasRunSave: c.state.session.host.saves.isExistKGData
      ? c.state.session.host.saves.isExistKGData()
      : c.state.session.host.saves.hasRunSave(),
    smsAgreeCount: c.state.session.host.saves.readSmsAgreeCount(),
    fontColor,
  });
  return 'options:net-manage';
}

/**
 * @param {any} c
 * @param {any} ov
 * @returns {any}
 */
function resolveRop2TitleTapNetFont(c, ov) {
  const raw = ov.livePen ?? (c.state.session.hfPen?.color
    ?? (ov.renderedSel === 7 ? '#ffffff' : '#4c4c4c'));
  const pol = c.patchPolicy;
  if (!raw || raw === '#ffffff' || !pol) return raw;
  return applyRoP2Patch(pol, 'ROP2-B21', 'NetMenu_OnMsgOpen:explicit-white-pen', { prevPen: raw })
    ? '#ffffff' : raw;
}

/**
 * EventMgr_KeyPressed over the title OptMenu: NetMenu stores/keys, the
 * OptMenu table through the committed verdict model.
 * @param {any} c
 * @param {string} mapped
 * @returns {string | null}
 */
function rop2TitleOptionsKey(c, mapped) {
  const ov = c.state.menu.optOverlay;
  if (!ov) return null;
  // S08-R7-01 / ROP2-B19: while THIS overlay's refusal notice stands (rows
  // or NetManage alike), OK retries the exact pending write through the
  // close path and CLR backs out WITHOUT another write or a success claim
  // (pending stays retryable next visit); every other key is swallowed by
  // the notice instead of leaking to the rows/machine beneath it.
  if (hasRop2TitleSaveRefusal(c)) {
    if (mapped === 'OK') { closeRoP2TitleOptions(c); return 'options:cancel'; }
    if (mapped === 'CLR') { closeRoP2TitleOptions(c, { saveOptions: false }); return 'options:cancel'; }
    return ov.netmanage ? 'options:netmanage-ignore' : 'options:noop';
  }
  if (ov.netmanage) return keyRop2TitleNetManage(c, mapped);
  if (mapped === 'CLR') { closeRoP2TitleOptions(c); return 'options:cancel'; }
  return keyRop2TitleOptRows(c, mapped);
}

/**
 * @param {any} c
 * @param {string} inputKey
 * @returns {string}
 */
function keyRop2TitleNetManage(c, inputKey) {
  const st = c.state.menu.optOverlay.netmanage.netState;
  let key = null;
  if (inputKey === 'OK' || inputKey === 'CLR' || inputKey === 'left' || inputKey === 'right') key = inputKey;
  else if ((inputKey === '4' || inputKey === '6') && (st === 5 || st === 7 || st === 20)) key = inputKey === '4' ? 'left' : 'right';
  else if (inputKey === '5' && (st === 4 || st === 5 || st === 6 || st === 7 || st === 20 || st === 23)) key = 'OK';
  else if (inputKey === '1' && (st === 4 || st === 6)) key = 'OK';
  if (key === null) return 'options:netmanage-ignore';
  return applyRoP2TitleNetManage(c, netManageKey(c.state.menu.optOverlay.netmanage, key, {
    nowMs: readRop2WallMs(c),
    policy: readRop2OptionsPolicy(c),
  }));
}

/**
 * @param {any} c
 * @param {string} mapped
 * @returns {string}
 */
function keyRop2TitleOptRows(c, mapped) {
  // OptMenu_KeyPressed @ 0x47804 table via the committed verdict model.
  const code = readRop2OptKeyCode(mapped);
  const ov = c.state.menu.optOverlay;
  const v = optMenuKeyVerdict(code, ov.sel, false); // title: _bInGame == 0
  if (v.action === 'clr') { closeRoP2TitleOptions(c); return 'options:cancel'; }
  if (v.action === 'noop') return 'options:noop';
  if (v.action === 'net-manage') return openRop2TitleNetManageByKey(c, ov);
  if (v.action === 'cycle') {
    cycleRoP2TitleOption(c, ov.sel, /** @type {any} */ (v.direction));
    return `options:cycle-${v.direction}`;
  }
  if (v.action === 'cursor') {
    ov.sel = secondaryCursorShift(ov.sel, code, 8);
    return 'options:move';
  }
  return 'options:ignore';
}

/**
 * @param {string} mapped
 * @returns {number}
 */
function readRop2OptKeyCode(mapped) {
  if (mapped === 'OK') return -5;
  if (mapped === 'up') return -1;
  if (mapped === 'down') return -2;
  if (mapped === 'left') return -3;
  if (mapped === 'right') return -4;
  return 0;
}

/**
 * ORIGINAL-BUG P2-S08-28 / P2-S23-R3-02 / P2-S07-R4-01: Fast keyboard entry
 * to NetMenu state 4 inherits the live process pen across the owner boundary.
 * @param {any} c
 * @param {any} ov
 * @returns {string}
 */
function openRop2TitleNetManageByKey(c, ov) {
  if (!guardRop2PendingOptionRead(c, ov)) return 'options:noop';
  if (c.state.input.keyLatch) rop2TakeTouchPoint(c.state.input.keyLatch);
  const rawKeyFontColor = ov.livePen ?? (c.state.session.hfPen?.color
    ?? (ov.renderedSel === 7 ? '#ffffff' : '#4c4c4c'));
  const fontColor = resolveRop2TitleTapNetFont(c, { ...ov, livePen: rawKeyFontColor });
  ov.netmanage = createRoP2NetManage({
    hasRunSave: c.state.session.host.saves.isExistKGData
      ? c.state.session.host.saves.isExistKGData()
      : c.state.session.host.saves.hasRunSave(),
    smsAgreeCount: c.state.session.host.saves.readSmsAgreeCount(),
    fontColor,
  });
  return 'options:net-manage';
}

/**
 * The title-side OptMenu surface lane.
 * @param {any} c
 * @returns {any}
 */
export function createRop2OptionsHost(c) {
  const api = {
    dispatchRoP2OptionIntent: /** @param {any} intent @param {any} options */ (intent, options) => dispatchRoP2OptionIntent(c, intent, options),
    applyRoP2OptionIntents: /** @param {any} persisted7 */ (persisted7) => applyRoP2OptionIntents(c, persisted7),
    rop2SecondaryDims: () => rop2SecondaryDims(c),
    paintRoP2TitleOptions: /** @param {any} opts */ (opts) => paintRoP2TitleOptions(c, opts),
    openRoP2TitleOptions: /** @param {any} initialNetState @param {any} handoffOpts */ (initialNetState, handoffOpts) => openRoP2TitleOptions(c, initialNetState, handoffOpts),
    closeRoP2TitleOptions: /** @param {any} opts */ (opts) => closeRoP2TitleOptions(c, opts),
    cycleRoP2TitleOption: /** @param {any} row @param {any} direction */ (row, direction) => cycleRoP2TitleOption(c, row, direction),
    cycleRoP2MenuOption: /** @param {any} row @param {any} direction */ (row, direction) => cycleRoP2MenuOption(c, row, direction),
    applyRop2TitleNetManage: /** @param {any} r */ (r) => applyRoP2TitleNetManage(c, r),
    rop2TitleOptionsTap: /** @param {any} lx @param {any} ly */ (lx, ly) => rop2TitleOptionsTap(c, lx, ly),
    rop2TitleOptionsKey: /** @param {any} mapped */ (mapped) => rop2TitleOptionsKey(c, mapped),
  };
  Object.assign(c, api);
  return api;
}

export { dispatchRoP2OptionIntent, applyRoP2OptionIntents, mirrorRop2OptionsApplied, rop2SecondaryDims };
export { resolveRop2TitleOptPlan };
export { paintRoP2TitleOptions, openRoP2TitleOptions, closeRoP2TitleOptions };
export { cycleRoP2TitleOption, cycleRoP2MenuOption, applyRoP2TitleNetManage };
export { rop2TitleOptionsTap, rop2TitleOptionsKey };
