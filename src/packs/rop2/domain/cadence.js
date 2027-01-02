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

/** S18-17: Network_Connect 0x69fcc calls MyTimer_setFrameRateNet 0x68b58
 *  (5 FPS -> floor(1000/5) = 200 ms) while a connection attempt is
 *  outstanding; Network_Close/Error tail into MyTimer_setFrameRateMenu
 *  0x68b4c (20 FPS -> 50 ms). The override is independent of the OPTION
 *  speed row so leaving the attempt restores the menu cadence. */
export const ROP2_NET_PERIOD_MS = 200;

/**
 * @typedef {{ type?: string, periodMs?: number }} Rop2FrameRateIntent
 */

/** Instance-backed Pack-2 cadence controller replacing top-level mutable slots. */
export class Rop2CadenceController {
  #liveSliceMs = DEFAULT_SLICE_MS;
  #defaultSliceMs = DEFAULT_SLICE_MS;
  #networkPeriod = false;

  /** @param {boolean} on @returns {boolean} */
  setNetworkCadence(on) {
    this.#networkPeriod = on === true;
    return this.#networkPeriod;
  }

  /** @returns {number} */
  getSliceMs() {
    return this.#networkPeriod ? ROP2_NET_PERIOD_MS : this.#liveSliceMs;
  }

  /** @returns {number} */
  getDefaultSliceMs() {
    return this.#defaultSliceMs;
  }

  /** @param {number} ms @returns {number} */
  setSliceMs(ms) {
    if (!Number.isFinite(ms) || ms <= 0) throw new Error(`rop2 frame period ${ms} is not a positive finite ms`);
    this.#liveSliceMs = ms;
    return this.#liveSliceMs;
  }

  /** @param {number} ms @returns {number} */
  setDefaultSliceMs(ms) {
    if (!Number.isFinite(ms) || ms <= 0) throw new Error(`rop2 default frame period ${ms} is not a positive finite ms`);
    this.#defaultSliceMs = ms;
    return this.#defaultSliceMs;
  }

  /** @param {Rop2FrameRateIntent | null | undefined} intent @returns {number | null} */
  stageIntent(intent) {
    if (intent?.type !== 'frameRate') return null;
    const ms = intent.periodMs;
    if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return null;
    this.#defaultSliceMs = ms;
    return this.#defaultSliceMs;
  }

  /** @returns {number} */
  installDefault() {
    this.#liveSliceMs = this.#defaultSliceMs;
    return this.#liveSliceMs;
  }

  /** @returns {number} */
  installMenu() {
    this.#liveSliceMs = DEFAULT_SLICE_MS;
    return this.#liveSliceMs;
  }

  /** @returns {number} */
  installNet() {
    this.#liveSliceMs = ROP2_NET_PERIOD_MS;
    return this.#liveSliceMs;
  }
}

/** Create an isolated Pack-2 cadence controller instance. @returns {Rop2CadenceController} */
export function createRop2Cadence() {
  return new Rop2CadenceController();
}

const DEFAULT_CADENCE = new Rop2CadenceController();

/**
 * @param {boolean} on whether a network connection attempt is outstanding
 * @param {Rop2CadenceController} [cadence]
 * @returns {boolean} the stored network-period latch
 */
export function setRoP2NetworkCadence(on, cadence = DEFAULT_CADENCE) {
  return cadence.setNetworkCadence(on);
}

/** Current live pump slice quantum in ms (50 until a frameRate intent applies;
 *  200 while a NetMenu connection attempt is outstanding).
 * @param {Rop2CadenceController} [cadence]
 * @returns {number} live slice quantum in ms
 */
export function getRoP2FrameSliceMs(cadence = DEFAULT_CADENCE) {
  return cadence.getSliceMs();
}

/** Default pump slice quantum staged for gameplay (MyTimer_changeDefaultFps 0x68b0c).
 * @param {Rop2CadenceController} [cadence]
 * @returns {number} staged default slice quantum in ms
 */
export function getRoP2DefaultFrameSliceMs(cadence = DEFAULT_CADENCE) {
  return cadence.getDefaultSliceMs();
}

/** Default pump slice quantum in ms (saved user speed option).
 * @param {Rop2CadenceController} [cadence]
 * @returns {number} staged default slice quantum in ms
 */
export function getDefaultRoP2FrameSliceMs(cadence = DEFAULT_CADENCE) {
  return cadence.getDefaultSliceMs();
}

/** Set the live quantum (positive finite ms only); returns the stored value.
 * @param {number} ms positive finite slice quantum in ms
 * @param {Rop2CadenceController} [cadence]
 * @returns {number} the stored live quantum
 */
export function setRoP2FrameSliceMs(ms, cadence = DEFAULT_CADENCE) {
  return cadence.setSliceMs(ms);
}

/** Set the staged default quantum (positive finite ms only); returns the stored value.
 * @param {number} ms positive finite slice quantum in ms
 * @param {Rop2CadenceController} [cadence]
 * @returns {number} the stored default quantum
 */
export function setRoP2DefaultFrameSliceMs(ms, cadence = DEFAULT_CADENCE) {
  return cadence.setDefaultSliceMs(ms);
}

/** Stage a row-3 option intent into the default gameplay quantum (MyTimer_changeDefaultFps 0x68b0c).
 *  Live pump period is NOT changed while menu remains open.
 * @param {Rop2FrameRateIntent | null | undefined} intent option intent (only `frameRate` applies)
 * @param {Rop2CadenceController} [cadence]
 * @returns {number | null} the staged default quantum, or null when not applicable
 */
export function stageRoP2FrameRateIntent(intent, cadence = DEFAULT_CADENCE) {
  return cadence.stageIntent(intent);
}

/** Install the staged default frame rate into the live pump quantum (GameFrame_SetElementFunc 0x43304 -> MyTimer_setFrameRateDefault 0x68b2c).
 * @param {Rop2CadenceController} [cadence]
 * @returns {number} the installed live quantum
 */
export function installRoP2DefaultFrameRate(cadence = DEFAULT_CADENCE) {
  return cadence.installDefault();
}

/** Restore the quantum to the saved default (same install path).
 * @param {Rop2CadenceController} [cadence]
 * @returns {number} the installed live quantum
 */
export function restoreRoP2DefaultFrameSliceMs(cadence = DEFAULT_CADENCE) {
  return cadence.installDefault();
}

/** Install menu frame rate into live pump quantum (MyTimer_setTimer 0x68c04 -> MyTimer_setFrameRateMenu 0x68b4c: 20fps -> 50ms).
 * @param {Rop2CadenceController} [cadence]
 * @returns {number} the installed live quantum
 */
export function installRoP2MenuFrameRate(cadence = DEFAULT_CADENCE) {
  return cadence.installMenu();
}

/** Install network frame rate into live pump quantum (MyTimer_setFrameRateNet 0x68b58: 5fps -> 200ms).
 * @param {Rop2CadenceController} [cadence]
 * @returns {number} the installed live quantum
 */
export function installRoP2NetFrameRate(cadence = DEFAULT_CADENCE) {
  return cadence.installNet();
}

/** Apply a row-3 option intent to staged default quantum (MyTimer_changeDefaultFps 0x68b0c).
 *  Menu/title active rate remains 50ms (MyTimer_setFrameRateMenu 0x68b4c).
 * @param {Rop2FrameRateIntent | null | undefined} intent option intent (only `frameRate` applies)
 * @param {Rop2CadenceController} [cadence]
 * @returns {number | null} the staged default quantum, or null when not applicable
 */
export function applyRoP2FrameRateIntent(intent, cadence = DEFAULT_CADENCE) {
  return cadence.stageIntent(intent);
}
