// @ts-check
import { ROP2_PACK } from '../../../../game/packs/rop2-pack.js';

/**
 * @param {number} v
 * @returns {number}
 */
export const s8 = (v) => ((v & 0xff) << 24) >> 24;

/** The backdrop a scene LOADS: Map_loadMapImage reads [map+4], the room id
 *  Map_loadMap stores from the SCR_M header byte 3 (@ 0x60fe8) — never the
 *  catalog FILE_M imageId (scene 94 = room 39 = IMG_M_39).
 *  @param {any} scene
 *  @returns {number | null} */
export function rop2SceneBackdropId(scene) {
  if (!scene) return null;
  const v = Number.isInteger(scene.header?.scene) ? scene.header.scene
    : Number.isInteger(scene.roomId) ? scene.roomId : scene.imageId;
  return Number.isInteger(v) ? v & 0xff : null;
}

// RoP2 map viewport — Map_initVar @0x5c34c/0x5c36c/0x5c38c: DPX=0, DPY=50
// (literals), DPW=_lcdG[0x4c] and DPH=_lcdG[0x4e]-0x64 (LIVE words — 240x300
// is only the 240x400 device's landing, audit rop2-dp-viewport-device-baked;
// the old 52/296 pair were RoP1's numbers; every rendered room sat 2px low
// and 4px short). Every paint/hit consumer derives the box from the canvas
// words through rop2DpRect (src/game/rop2/cursor2.js), so the renderer and
// the hit test share ONE transform (the RoP1 viewport.js invariant).

/**
 * RoP2's native blocking terminal wait for the true-ending staff roll
 * (op26) — RoP2's OWN engine revision, adapted from the RoP3 shape, NOT
 * copied: RoP3 parks slot 30 on `_eventManager[0x5c9]` released by
 * `EventMgr_freeStaff @ 0x46120` under `EventMgr_tickMovie @ 0x49d48`, while
 * RoP2 parks slot 26 (the yielding opcode) on `_eventManager[0x4b4]`
 * released by `EventMgr_freeStaff @ 0x3b844` under `EventMgr_tickMovie`
 * case 26 @ 0x3df10. Slot number, busy field and both function addresses
 * are RoP2's own (src/render/rop2/credits.js cites each).
 */
export const ROP2_TERMINAL_WAITS = Object.freeze({
  credits: Object.freeze({
    kind: 'credits',
    slot: 26, // the yielding opcode (EventMgr_onFunctions case 26 @0x3ef8c)
    busyField: 0x4b4, // _eventManager[0x4b4]: 1 while the roll runs, 0 when free
    releasedValue: 0x00, // EventMgr_freeStaff @0x3b844 writes 0
    armedValue: 0x01, // EventMgr_loadStaff @0x3baa4 writes 1
    busyHal: 'EventMgr_tickMovie case 26 @0x3df10: busy while _eventManager[0x4b4] != 0',
    releaseHal: 'EventMgr_freeStaff @0x3b844 writes 0 (Text_unloadText(5) + em[0x4b4]=0)',
  }),
});

/** Fail-loud spec lookup (unknown kind never silently yields a wait).
 *  @param {string} kind
 *  @returns {any} */
export function rop2TerminalWaitSpec(kind) {
  const spec = (/** @type {any} */ (ROP2_TERMINAL_WAITS))[kind];
  if (!spec) throw new Error(`rop2 terminal wait: unknown kind "${kind}" (credits)`);
  return spec;
}

/**
 * Route-plan validator (pure; shared by routePlanRun and the node tests).
 * THE FAÇADE BAN (timer.md Step 12 / the audit): a `door` step whose id equals
 * the pack's expiry chunk (RoP2 13) is rejected for EVERY scene — native
 * dispatches chunk 13 only from GameFrame_drawTimer @ 0x457f4, after event bit
 * 44 + TimerOff, with the native trigger 255; a door verb carries the OK
 * trigger and none of those side effects, so {door:13} can never come back.
 * Honest timer endings use `{waitTimer:'expire'}` / `{advanceGameMs:N}` and
 * the VM clock must actually reach zero.
 * @param {any} step
 * @param {number} [index]
 * @returns {boolean}
 */
export function assertRoP2PlanStep(step, index = 0) {
  const a = step ?? {};
  if (a.door !== undefined && Number(a.door) === ROP2_PACK.timer.expiryChunk) {
    throw new Error(`rop2 route: plan step ${index} {door:${ROP2_PACK.timer.expiryChunk}} is the timer-expiry facade — dispatch chunk ${ROP2_PACK.timer.expiryChunk} honestly with {waitTimer:'expire'} (event bit ${ROP2_PACK.timer.expiryEventBit} + TimerOff + trigger ${ROP2_PACK.timer.expiryTrigger}, the VM clock must reach zero)`);
  }
  if (a.waitTimer !== undefined && a.waitTimer !== 'expire') {
    throw new Error(`rop2 route: plan step ${index} waitTimer only supports 'expire', got ${JSON.stringify(a.waitTimer)}`);
  }
  if (a.advanceGameMs !== undefined && (!Number.isFinite(Number(a.advanceGameMs)) || Number(a.advanceGameMs) < 0)) {
    throw new Error(`rop2 route: plan step ${index} advanceGameMs must be a finite non-negative ms amount, got ${JSON.stringify(a.advanceGameMs)}`);
  }
  return true;
}
