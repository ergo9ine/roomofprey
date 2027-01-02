// @ts-check
/**
 * Pack-2 host options surfaces — Title options tap/key routing (save-refusal, net-manage and row handling).
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { applyRoP2Patch } from '../../domain/patches/policy.js';
import { ROP2_SAVE_POPUP, rop2PopupMsgFrame } from '../../presentation/render/secondary.js';
import { rop2TakeTouchPoint } from '../../presentation/ui/key-latch.js';
import { createRoP2NetManage, netManageKey, netManageTap } from '../../presentation/ui/net-manage.js';
import {
  optMenuKeyVerdict,
  optMenuTapOutcome,
  secondaryCancelZoneAt,
  secondaryCursorShift,
  secondarySubtitleAt,
} from '../../presentation/ui/secondary.js';
import { readRop2WallMs } from '../state.js';
import { cycleRoP2TitleOption, applyRoP2TitleNetManage } from './option-cycles.js';
import { readRop2OptionsPolicy } from './shared.js';
import { closeRoP2TitleOptions, guardRop2PendingOptionRead } from './title-opt-overlay.js';
import { hasRop2TitleSaveRefusal } from './title-opt-plan.js';

/**
 * S08-R7-01 / ROP2-B19: taps under the refusal notice never reach the
 * rows/machine beneath it: the popup retries, cancel/back leaves safely
 * without a write or a success claim, everything else is swallowed.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
export function tapRop2TitleSaveRefusal(c, lx, ly) {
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
export function rop2TitleOptionsTap(c, lx, ly) {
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
export function tapRop2TitleNetManage(c, lx, ly) {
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
export function tapRop2TitleOptRows(c, lx, ly) {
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
export function resolveRop2TitleTapNetFont(c, ov) {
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
export function rop2TitleOptionsKey(c, mapped) {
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
export function keyRop2TitleNetManage(c, inputKey) {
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
export function keyRop2TitleOptRows(c, mapped) {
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
export function readRop2OptKeyCode(mapped) {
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
export function openRop2TitleNetManageByKey(c, ov) {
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
