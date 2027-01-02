// @ts-check
/** GAME-PACK 2 (RoP2) op25 sky — the `_eventManager` sky cells and the
 *  EventMgr_drawSkyImg 0x3c1b0 state walk (pure, no DOM).
 *
 *  Native cells (EventMgr_loadSkyImg 0x3e288 / EventMgr_freeSkyImg 0x3a440):
 *    [ev+0x4c0] i/IMG_SKY_0 image, [ev+0x4d0] i/IMG_SKY_1 image,
 *    [ev+0x4e0] loaded byte (1 on load 0x3e310, 0 on free 0x3a470),
 *    [ev+0x4e1] phase byte (0 on load 0x3e30c, -1 on free 0x3a468),
 *    [ev+0x4e2] hold byte = u8(sky0 height) - u8(_lcdG+0x4e) (0x3e2f4-0x3e318,
 *               both LOW BYTES: 370/400 -> 0x72-0x90 = 0xe2 = s8 -30),
 *    [ev+0x4e3] counter (0 on load 0x3e300).
 *
 *  EventMgr_drawSkyImg runs once per EVENT render frame (EventMgr_Render
 *  0x3fbd8, gated on [ev+0x4e0] 0x3fbcc) — never on a skipping frame
 *  (EventMgr_Render returns before any draw while [ev+0x17] is set,
 *  0x3fb6c-0x3fb74). After drawing the phase it bumps the counter and walks
 *  (0x3c220-0x3c2a8):
 *    phase 0 (white fade-in over sky 0) / phase 2 (sky 0 -> sky 1 cross-fade):
 *      counter > 19 (s8) -> phase 1 / phase 3, counter 0;
 *    phase 1 (sky 0 hold): s8(hold) <= s8(counter) -> phase 2, counter 0;
 *    phase 3 (sky 1): terminal, the counter keeps wrapping.
 *  The op25 wait (EventMgr_tickMovie case 25 0x3df50) is busy while
 *  [ev+0x4e0] != 0 and [ev+0x4e1] != 3; movieSkip case 25 0x3b4f4 -> 0x3b5cc
 *  reports it done at once under skip.
 */

import { applyRoP2Patch, resolveRoP2PatchPolicy } from './patches/policy.js';

/**
 * @typedef {ReturnType<typeof resolveRoP2PatchPolicy>} Rop2Policy
 * @typedef {{ loaded: number, phase: number, hold: number, counter: number, drawn: { phase: number, counter: number } | null }} Rop2SkyCells
 * @typedef {{ policy?: Rop2Policy, sky0Height?: number, lcdH?: number }} Rop2SkyOpts
 */

/**
 * @param {number} v value to sign-extend
 * @returns {number} signed 8-bit view of the low byte
 */
const s8 = (v) => ((v & 0xff) << 24) >> 24;

/** Fresh event-struct cells (bss zeros; EventMgr_freeSkyImg writes -1).
 * @returns {Rop2SkyCells} fresh sky cells
 */
export function createRoP2Sky() {
  return { loaded: 0, phase: 0, hold: 0, counter: 0, drawn: null };
}

/** The [ev+0x4e2] hold byte from the LIVE words (0x3e2f4-0x3e318).
 * @param {number} sky0Height live sky-0 image height word
 * @param {number} lcdH live lcd height word
 * @param {Rop2SkyOpts | null} [opts] optional patch policy
 * @returns {number} hold byte (phase-1 frame budget)
 */
export function rop2SkyHoldByte(sky0Height, lcdH, opts = null) {
  const policy = resolveRoP2PatchPolicy(opts?.policy);
  const h = Number(sky0Height) | 0;
  const l = Number(lcdH) | 0;
  // Approved ROP2-B22 (S17-R7-01): use full 16-bit heights with a 50-frame floor instead of u8(sky0Height) - u8(lcdH).
  if (applyRoP2Patch(policy, 'ROP2-B22', 'EventMgr_loadSkyImg:hold-duration', { sky0Height: h, lcdH: l })) {
    const diff = h > l ? (h - l) : 50;
    return Math.max(50, diff) & 0xffff;
  }
  return ((sky0Height & 0xff) - (lcdH & 0xff)) & 0xff;
}

/** EventMgr_loadSkyImg 0x3e288 tail: counter 0, phase 0, loaded 1, hold.
 * @param {Rop2SkyCells} sky sky cells (mutated)
 * @param {number} holdByte precomputed hold byte
 * @param {Rop2SkyOpts | null} [opts] optional live heights + patch policy
 * @returns {Rop2SkyCells} the mutated sky cells
 */
export function loadRoP2Sky(sky, holdByte, opts = null) {
  sky.loaded = 1;
  sky.phase = 0;
  sky.counter = 0;
  const policy = resolveRoP2PatchPolicy(opts?.policy);
  if (opts && typeof opts.sky0Height === 'number' && Number.isFinite(opts.sky0Height) && typeof opts.lcdH === 'number' && Number.isFinite(opts.lcdH)) {
    sky.hold = rop2SkyHoldByte(opts.sky0Height, opts.lcdH, { policy });
  } else {
    sky.hold = policy.isEnabled('ROP2-B22') ? (holdByte & 0xffff) : (holdByte & 0xff);
  }
  sky.drawn = null;
  return sky;
}

/** EventMgr_freeSkyImg 0x3a440: phase -1, loaded 0 (images destroyed).
 * @param {Rop2SkyCells} sky sky cells (mutated)
 * @returns {Rop2SkyCells} the mutated sky cells
 */
export function freeRoP2Sky(sky) {
  sky.loaded = 0;
  sky.phase = 0xff;
  sky.drawn = null;
  return sky;
}

/** tickMovie case 25 0x3df50-0x3df6c: busy iff loaded and phase != 3.
 * @param {Rop2SkyCells | null | undefined} sky sky cells
 * @returns {boolean} true while the sky movie is busy
 */
export function rop2SkyBusy(sky) {
  return !!sky && (sky.loaded & 0xff) !== 0 && (sky.phase & 0xff) !== 3;
}

/**
 * EventMgr_KeyPressed '#' rule for the sky cells: '#' NEVER sets the movie
 * skip while the sky is loaded ([ev+0x4e0] != 0), at ANY phase. Phases 0..2
 * return from the head gate before any key handling (0x3d2d0-0x3d358);
 * at phase 3 the '#' arm's own [ev+0x4e0] check (0x3d38c-0x3d398) refuses
 * the [ev+0x17] store. (A skip already held still fast-forwards the sky —
 * movieSkip case 25 0x3b4f4 — but '#' cannot start one here.)
 * @param {Rop2SkyCells | null | undefined} sky sky cells
 * @returns {boolean} true while '#' can never start a movie skip
 */
export function rop2SkyIgnoresHash(sky) {
  return !!sky && (sky.loaded & 0xff) !== 0;
}

/**
 * One EventMgr_drawSkyImg call: record what this frame DRAWS ({phase,
 * counter} before the walk — the painter reads it), then bump the counter
 * and walk the phase exactly like 0x3c220-0x3c2a8. No-op while unloaded.
 * @param {Rop2SkyCells} sky sky cells (mutated)
 * @param {Rop2SkyOpts | null} [opts] optional patch policy
 * @returns {Rop2SkyCells} the mutated sky cells
 */
export function stepRoP2Sky(sky, opts = null) {
  if (!sky || (sky.loaded & 0xff) === 0) return sky;
  const policy = resolveRoP2PatchPolicy(opts?.policy);
  const fullWidth = policy.isEnabled('ROP2-B22');
  const prevCounter = fullWidth ? (sky.counter & 0xffff) : (sky.counter & 0xff);
  sky.drawn = { phase: sky.phase & 0xff, counter: prevCounter };
  const phase = s8(sky.phase);
  const counter = fullWidth ? ((sky.counter + 1) & 0xffff) : ((sky.counter + 1) & 0xff); // @0x3c23c add r1,r1,#1
  sky.counter = counter;
  const first = (sky.phase & 0xff) === 0 ? 1 : 0; // @0x3c230 rsbs r0,r2,#1 / movlo #0
  if (first || phase === 2) {
    if (s8(counter) > 0x13) { // @0x3c260 cmp r1,#0x13000000 / ble
      sky.phase = first ? 1 : 3; // @0x3c26c movne #1 / moveq #3
      sky.counter = 0;
    }
  } else if (phase === 1) {
    const holdReached = fullWidth ? ((sky.hold & 0xffff) <= counter) : (s8(sky.hold) <= s8(counter));
    if (holdReached) { // @0x3c298 cmp / movle #2
      sky.phase = 2;
      sky.counter = 0;
    }
  }
  return sky;
}
