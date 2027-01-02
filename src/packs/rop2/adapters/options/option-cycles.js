// @ts-check
/**
 * Pack-2 host options surfaces — Option row cycling and title/menu net-manage apply/back/exit routing.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { cycleOption } from '../../domain/options.js';
import { applyRoP2Patch } from '../../domain/patches/policy.js';
import { rop2TakeTouchPoint } from '../../presentation/ui/key-latch.js';
import { dispatchRoP2OptionIntent, mirrorRop2OptionsApplied } from './option-intents.js';
import { closeRoP2TitleOptions, guardRop2PendingOptionRead } from './title-opt-overlay.js';

/**
 * @param {any} c
 * @param {any} next
 * @returns {void}
 */
export function applyRop2OptionCycle(c, next) {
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
export function cycleRoP2TitleOption(c, row, direction) {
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
export function cycleRoP2MenuOption(c, row, direction) {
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
export function applyRoP2TitleNetManage(c, r) {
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
export function applyRop2NetManageBack(c) {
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
export function resolveRop2TitleBackPen(c, ov) {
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
export function applyRop2NetManageExitRoot(c, r) {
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
