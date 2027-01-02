// @ts-check
/** Pack-2 gameplay frame cadence (MyTimer).
 *
 *  OptMenu_setValue 0x46788 row 3 loads the speed table 0x8d488
 *  (07 0a 0d 10 13 = 7/10/13/16/19 FPS) and tail-branches into
 *  MyTimer_changeDefaultFps 0x68b0c (`b` 0x46808), which stores the new
 *  default; MyTimer_setFrameRateDefault 0x68b2c applies it when gameplay
 *  resumes (via GameFrame_SetElementFunc 0x43304 — e.g. GameMenu_Close
 *  0x4997c). MyTimer_setFrameRate 0x68ad4 converts with 1000/fps
 *  (mov r0,#0x3e8 + idiv), so index 0 ticks every 142 ms.
 *
 *  The port keeps ONE pump for Pack 2 (menus/title/overlays natively run
 *  at 20 fps, MyTimer 0x68b4c); this module owns the pump's slice
 *  quantum. The host applies saved speed on profile install and live
 *  row-3 changes by feeding optionIntents through applyRoP2FrameRateIntent.
 */

const DEFAULT_SLICE_MS = 50; // 20 fps before any speed intent lands

let liveSliceMs = DEFAULT_SLICE_MS;
let defaultSliceMs = DEFAULT_SLICE_MS;

/** S18-17: Network_Connect 0x69fcc calls MyTimer_setFrameRateNet 0x68b58
 *  (5 FPS -> floor(1000/5) = 200 ms) while a connection attempt is
 *  outstanding; Network_Close/Error tail into MyTimer_setFrameRateMenu
 *  0x68b4c (20 FPS -> 50 ms). The override is independent of the OPTION
 *  speed row so leaving the attempt restores the menu cadence. */
export const ROP2_NET_PERIOD_MS = 200;
let networkPeriod = false;

/**
 * @param {boolean} on whether a network connection attempt is outstanding
 * @returns {boolean} the stored network-period latch
 */
export function setRoP2NetworkCadence(on) {
  networkPeriod = on === true;
  return networkPeriod;
}

/** Current live pump slice quantum in ms (50 until a frameRate intent applies;
 *  200 while a NetMenu connection attempt is outstanding).
 * @returns {number} live slice quantum in ms
 */
export function getRoP2FrameSliceMs() {
  return networkPeriod ? ROP2_NET_PERIOD_MS : liveSliceMs;
}

/** Default pump slice quantum staged for gameplay (MyTimer_changeDefaultFps 0x68b0c).
 * @returns {number} staged default slice quantum in ms
 */
export function getRoP2DefaultFrameSliceMs() {
  return defaultSliceMs;
}

/** Default pump slice quantum in ms (saved user speed option).
 * @returns {number} staged default slice quantum in ms
 */
export function getDefaultRoP2FrameSliceMs() {
  return defaultSliceMs;
}

/** Set the live quantum (positive finite ms only); returns the stored value.
 * @param {number} ms positive finite slice quantum in ms
 * @returns {number} the stored live quantum
 */
export function setRoP2FrameSliceMs(ms) {
  if (!Number.isFinite(ms) || ms <= 0) throw new Error(`rop2 frame period ${ms} is not a positive finite ms`);
  liveSliceMs = ms;
  return liveSliceMs;
}

/** Set the staged default quantum (positive finite ms only); returns the stored value.
 * @param {number} ms positive finite slice quantum in ms
 * @returns {number} the stored default quantum
 */
export function setRoP2DefaultFrameSliceMs(ms) {
  if (!Number.isFinite(ms) || ms <= 0) throw new Error(`rop2 default frame period ${ms} is not a positive finite ms`);
  defaultSliceMs = ms;
  return defaultSliceMs;
}

/**
 * @typedef {{ type?: string, periodMs?: number }} Rop2FrameRateIntent
 */

/** Stage a row-3 option intent into the default gameplay quantum (MyTimer_changeDefaultFps 0x68b0c).
 *  Live pump period is NOT changed while menu remains open.
 * @param {Rop2FrameRateIntent | null | undefined} intent option intent (only `frameRate` applies)
 * @returns {number | null} the staged default quantum, or null when not applicable
 */
export function stageRoP2FrameRateIntent(intent) {
  if (intent?.type !== 'frameRate') return null;
  const ms = intent.periodMs;
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return null;
  defaultSliceMs = ms;
  return defaultSliceMs;
}

/** Install the staged default frame rate into the live pump quantum (GameFrame_SetElementFunc 0x43304 -> MyTimer_setFrameRateDefault 0x68b2c).
 * @returns {number} the installed live quantum
 */
export function installRoP2DefaultFrameRate() {
  liveSliceMs = defaultSliceMs;
  return liveSliceMs;
}

/** Restore the quantum to the saved default (same install path).
 * @returns {number} the installed live quantum
 */
export function restoreRoP2DefaultFrameSliceMs() {
  liveSliceMs = defaultSliceMs;
  return liveSliceMs;
}

/** Install menu frame rate into live pump quantum (MyTimer_setTimer 0x68c04 -> MyTimer_setFrameRateMenu 0x68b4c: 20fps -> 50ms).
 * @returns {number} the installed live quantum
 */
export function installRoP2MenuFrameRate() {
  liveSliceMs = DEFAULT_SLICE_MS;
  return liveSliceMs;
}

/** Install network frame rate into live pump quantum (MyTimer_setFrameRateNet 0x68b58: 5fps -> 200ms).
 * @returns {number} the installed live quantum
 */
export function installRoP2NetFrameRate() {
  liveSliceMs = 200;
  return liveSliceMs;
}

/** Apply a row-3 option intent to staged default quantum (MyTimer_changeDefaultFps 0x68b0c).
 *  Menu/title active rate remains 50ms (MyTimer_setFrameRateMenu 0x68b4c).
 * @param {Rop2FrameRateIntent | null | undefined} intent option intent (only `frameRate` applies)
 * @returns {number | null} the staged default quantum, or null when not applicable
 */
export function applyRoP2FrameRateIntent(intent) {
  if (intent?.type !== 'frameRate') return null;
  const ms = intent.periodMs;
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return null;
  defaultSliceMs = ms;
  return defaultSliceMs;
}
