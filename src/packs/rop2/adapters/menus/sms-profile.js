// @ts-check
/**
 * Pack-2 host menus — Keyword access bytes, SMS agree counts, quick-menu art gate and inherited playtime.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { getSwitchKeyword } from '../../../../platform/classic/state.js';
import { getRoP2FrameSliceMs } from '../../domain/cadence.js';
import { applyRoP2Patch } from '../../domain/patches/policy.js';
import { KW_ACCESS_NEW_RUN } from '../../presentation/ui/menu.js';
import { readRop2WallMs } from '../state.js';
import { readRop2MenuPolicy } from './shared.js';

/**
 * _iKeywordAccessStatus @ 0xa2c90 — written by op17 (EventMgr_onFunctions
 * at 0x3ed48 -> KeywordMenu_changeListStaus @ 0x58cec). An unseeded bank reads
 * as the new-run bytes {0,0,0,2} (GameData_initSwitch @ 0x4094c).
 * @param {any} c
 * @returns {number[]}
 */
export function rop2KeywordAccessBytes(c) {
  const bank = c.rop2.session?.game?.keywordAccessStatus;
  return Array.isArray(bank) && bank.length === 4 ? bank.map((v) => v & 0xff) : [...KW_ACCESS_NEW_RUN];
}

/**
 * @param {any} c
 * @param {number} id
 * @returns {any}
 */
export function rop2KeywordSwitchOf(c, id) {
  try { return getSwitchKeyword(c.rop2.session.game, id); } catch { return undefined; }
}

/**
 * OptMenu_saveFile @ 0x46690 / NetMenu state-6 gate signed _iDidAgreeSmsCnt.
 * @param {any} c
 * @returns {number}
 */
export function rop2GetSmsCount(c) {
  try {
    const profile = c.rop2.session?.profile;
    if (profile && typeof profile.didAgreeSmsCnt === 'number') return (profile.didAgreeSmsCnt | 0) & 0xff;
  } catch { /* expected: fallback */ }
  try {
    const p = c.state.session.host?.saves?.loadProfile();
    return ((p?.smsAgreeCount ?? p?.didAgreeSmsCnt ?? 0) | 0) & 0xff;
  } catch {
    return 0;
  }
}

/**
 * @param {any} c
 * @param {any} saves
 * @param {any} exported
 * @param {number} count
 * @returns {void}
 */
export function saveExportedRop2SmsProfile(c, saves, exported, count) {
  if (typeof saves?.saveProfile !== 'function') return;
  const ok = saves.saveProfile(exported);
  // S08-R7-01 / ROP2-B19: keep the acknowledged count retryable with
  // the options instead of dropping it on a refused write.
  if (ok === false) {
    if (applyRoP2Patch(readRop2MenuPolicy(c), 'ROP2-B19', 'OptMenu_saveFile:sms-option-save-failure')) {
      if (c.rop2) c.rop2.pendingProfileSave = { options: Array.isArray(exported.options) ? [...exported.options] : [], endings: Array.isArray(exported.endings) ? [...exported.endings] : [], smsAgreeCount: count, didAgreeSmsCnt: count };
      if (c.canvas?.dataset) { delete c.canvas.dataset.rop2ProfileStored; c.canvas.dataset.rop2OptionSaveFailed = '1'; }
      c.rop2Status?.('검은방 2 — 옵션 저장 실패 (저장 불가 상태).');
    }
    return;
  }
  if (c.rop2) c.rop2.pendingProfileSave = null;
  if (c.canvas?.dataset) delete c.canvas.dataset.rop2OptionSaveFailed;
  if (c.canvas?.dataset && Array.isArray(exported.endings)) c.canvas.dataset.rop2ProfileStored = exported.endings.join(',');
}

/**
 * @param {any} c
 * @param {any} saves
 * @param {number} count
 * @returns {void}
 */
export function saveRop2SmsCountViaLoad(c, saves, count) {
  const p = saves?.loadProfile?.() ?? {};
  p.smsAgreeCount = count;
  p.didAgreeSmsCnt = count;
  if (typeof saves?.saveProfile === 'function' && saves.saveProfile(p) !== false && !c.rop2?.pendingProfileSave && c.canvas?.dataset) {
    delete c.canvas.dataset.rop2OptionSaveFailed;
  }
}

/**
 * @param {any} c
 * @param {number} nextSmsCount
 * @returns {void}
 */
export function rop2SetSmsCount(c, nextSmsCount) {
  const count = (nextSmsCount | 0) & 0xff;
  if (c.rop2?.session?.profile) c.rop2.session.profile.didAgreeSmsCnt = count;
  else c.rop2?.session?.setRoP2SmsAgreeCount?.(count);
  const saves = c.state.session?.host?.saves;
  try {
    const exported = c.rop2?.session?.exportProfile?.();
    if (exported) {
      exported.smsAgreeCount = count;
      exported.didAgreeSmsCnt = count;
      saveExportedRop2SmsProfile(c, saves, exported, count);
      return;
    }
  } catch { /* expected: fallback */ }
  try { saveRop2SmsCountViaLoad(c, saves, count); } catch { /* expected: best effort */ }
}

/**
 * S21-21 / S22-V02: only the panel PAINT is held while the browser art fetch
 * is in flight; the element's keys/taps/ticks always arrive.
 * @param {any} c
 * @returns {boolean}
 */
export function rop2QuickMenuArtBlocked(c) {
  return Boolean(c.state.qm.active?.open) && !c.state.art.menuArt;
}

/**
 * S18-04/S18-10: a GameMenu opened by EventMgr over a live choice inherits
 * the RUNNING playtime clock (GameMenu_OnMsgOpen @ 0x49ff4 never pauses it).
 * @param {any} c
 * @returns {boolean}
 */
export function rop2MenuInheritsPlaytime(c) {
  const menu = c.state.menu.active;
  if (menu.isOpen()) {
    try { return menu.snapshot().selectPopup === true; } catch { return false; }
  }
  return c.rop2.menuLoading?.origin === 'select';
}

/**
 * One frame of an inherited playtime clock under a choice-origin menu.
 * @param {any} c
 * @param {number} deltaMs
 * @returns {boolean}
 */
export function rop2AccrueInheritedMenuPlaytime(c, deltaMs) {
  if (!rop2MenuInheritsPlaytime(c)) return false;
  const rop2 = c.rop2;
  const dt = Number.isFinite(deltaMs) && deltaMs !== 0 ? deltaMs : getRoP2FrameSliceMs();
  try {
    // ORIGINAL-BUG P2-S10-R3-04: STimer resumed by the entered choice render
    // (@ 0x3dc54) keeps running across choice-notebook dwell.
    if (rop2.session?.wait === 'select' && rop2.session?.select && rop2.session.select.timerPaused !== true) {
      rop2.session.advanceSelectClock(dt, { commit: false, consumePrecharge: true });
    }
    c.rop2VmFn('accruePlayTime').call(rop2.session, dt);
    rop2.gameplayResumeAt = 0;
    rop2.resumeShowArmed = false;
    const playRem = rop2.session?._playtimeMidFrameOffsetMs > 0 ? rop2.session._playtimeMidFrameOffsetMs : 0;
    rop2.lastClockSampleAt = rop2.frameSampleAt > 0 ? rop2.frameSampleAt + playRem : readRop2WallMs(c);
    return true;
  } catch { return false; }
}
