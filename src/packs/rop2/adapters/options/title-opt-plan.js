// @ts-check
/**
 * Pack-2 host options surfaces — Title OptMenu/NetManage draw-plan resolution and paint.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import {
  ROP2_OPTMENU,
  ROP2_SAVE_POPUP,
  describeRoP2NetManageDraw,
  describeRoP2OptMenuDraw,
  describeRoP2PopupMsgDraw,
  paintRoP2SecondaryPlan,
  validateRoP2SecondaryAssets,
} from '../../presentation/render/secondary.js';
import {
  ROP2_SUBTITLE_PHASE,
  describeRoP2SmsConnectingDraw,
  paintRoP2TitlePlan,
} from '../../presentation/render/title.js';
import { paintRoP2HostBackdrop, paintRoP2HostCancel, paintRoP2HostSubTitle } from '../ui/backdrop.js';
import { netManageBodyPen } from '../../presentation/ui/net-manage.js';
import { rop2SecondaryDims } from './option-intents.js';
import { ROP2_OPTIONS_NET_TEXT, readRop2OptionsPolicy } from './shared.js';

/**
 * @param {any} c
 * @param {number} netState
 * @returns {string}
 */
export function readRop2NetManageBodyText(c, netState) {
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
export function readRop2NetManageLabels(c, nm, entries) {
  if (nm.netState === 23 || nm.netState === 6) return [entries[16] ?? 'OK'];
  if (nm.netState === 8) return [];
  return [entries[0] ?? '예', entries[1] ?? '아니오'];
}

/**
 * @param {any} c
 * @returns {any}
 */
export function describeRop2TitleOptOps(c) {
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
export function describeRop2NetManageOps(c, nm, entries, titleOptPolicy, netBodyPen = netManageBodyPen(nm)) {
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
export function resolveRop2TitleOptPlan(c, ov) {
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
export function rop2SecondaryAssets(c) {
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
export function paintRop2TitleOptBackdrop(c, secAssets) {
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
export function paintRop2TitleOptSubtitle(c, secAssets, hasNetManage) {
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
export function paintRop2TitleOptPlans(c, plan, secAssets) {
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
export function applyRop2TitleOptNetPen(c, plan) {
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
export function hasRop2TitleSaveRefusal(c) {
  return c.state.menu.optOverlay?.saveRefused === true;
}

/**
 * @param {any} c
 * @param {{ scheduled?: boolean }} [opts]
 * @returns {void}
 */
export function paintRoP2TitleOptions(c, opts) {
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
