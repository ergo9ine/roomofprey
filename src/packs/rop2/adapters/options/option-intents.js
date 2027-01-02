// @ts-check
/**
 * Pack-2 host options surfaces — Shared row-intent dispatcher, applied-value mirroring and secondary dims.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import {
  applyRoP2FrameRateIntent,
  getRoP2DefaultFrameSliceMs,
  getRoP2FrameSliceMs,
  installRoP2DefaultFrameRate,
  stageRoP2FrameRateIntent,
} from '../../domain/cadence.js';
import { optionIntents } from '../../domain/options.js';

/**
 * OptMenu_setValue @ 0x46788 -> SM_SetVibrator @ 0x71124 (Options row 5).
 * @param {any} c
 * @param {boolean} enabled
 * @returns {void}
 */
export function applyRop2VibrationIntent(c, enabled) {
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
export function applyRop2FrameRateOption(c, intent, immediate) {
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
export function dispatchRoP2OptionIntent(c, intent, { immediate = false } = {}) {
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
export function applyRoP2OptionIntents(c, persisted7) {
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
export function mirrorRop2OptionsApplied(c, values) {
  if (!c.canvas?.dataset || !Array.isArray(values)) return;
  c.canvas.dataset.rop2OptionsApplied = values.slice(0, 7).join(',');
}

/**
 * @param {any} c
 * @returns {any}
 */
export function rop2SecondaryDims(c) {
  const manifest = c.rop2.pack2.manifest;
  const record = manifest.recordByName.get('i/IMG_CMENU');
  const banks = /** @type {any} */ ({ CMENU: [] });
  for (const id of record?.imageIds ?? []) {
    const image = manifest.imageById.get(id);
    banks.CMENU.push(image ? { width: image.width, height: image.height } : null);
  }
  return { banks };
}
