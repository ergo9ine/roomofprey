// @ts-check
/** Cursor visual state machine and draw frame. */
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../patches/policy.js';
import { ROP2_EDGE_NONE, ROP2_EVENT_NONE } from './shared.js';
/**
 * @typedef {ReturnType<typeof import('../patches/policy.js').resolveRoP2PatchPolicy>} Rop2Policy
 * @typedef {{ x: number, y: number, w: number, h: number }} Rop2Rect
 * @typedef {{ x: number, y: number, w: number, h: number }} Rop2DpRect
 * @typedef {{ dp: Rop2DpRect, mapW: number, mapH: number, showX: number, showY: number, showW: number, showH: number, camX: number, camY: number, maxCamX: number, maxCamY: number, scrollX: number, scrollY: number }} Rop2ViewRect
 * @typedef {{ x: number, y: number, step: number, limits: { minX: number, maxX: number, minY: number, maxY: number }, eventId: number, edgeDir: number, lastDir: number, type: number, itemType: number, itemSlot: number, armed: number, visible: number, [key: string]: any }} Rop2CursorState
 * @typedef {{ x: number, y: number }} Rop2CameraPos
 * @typedef {{ x: number, y: number, w?: number, h?: number, eventId?: number, state?: number, [key: string]: any }} Rop2DoorHit
 * @typedef {{ x: number, y: number, eventId?: number, enabled?: boolean, rect?: Rop2Rect | null, colX?: number, [key: string]: any }} Rop2AniObject
 * @typedef {{ x: number, y: number, w: number, h: number, eventId: number, enabled?: boolean, [key: string]: any }} Rop2Zone
 * @typedef {{ latched: boolean, eventId: number, kind: string | null, index: number, footCursor: boolean }} Rop2HitResult
 * @typedef {{ doors?: Rop2DoorHit[], objects?: Rop2AniObject[], zones?: Rop2Zone[], edgeMap?: number[], policy?: Rop2Policy | null, [key: string]: any }} Rop2World
 * @typedef {{ policy?: Rop2Policy | null }} Rop2WorldOpts
 * @typedef {{ cursor: Rop2CursorState, camera: Rop2CameraPos, edgeDir: number, hover: Rop2HitResult }} Rop2RefreshResult
 * @typedef {{ type: number, motion: number, dir: number, cells: number[], hover: number, savedType: number, savedMotion: number, lastDir: number, halfToggle: number, okLatch: number, [key: string]: any }} Rop2VisualState
 * @typedef {{ fastMotion: boolean, [key: string]: any }} Rop2KeyLatch
 * @typedef {{ type: string, [key: string]: any }} Rop2TapVerdict
 */

/* ------------------------------------------------------ cursor visual state
 *
 * Cursor_drawCursor @0x30eb8 paints the world cursor inside Map_drawMap
 * (@0x5f6e4, after the objects, before the camera overlays) whenever
 * cursor[+0x20] is set (Cursor_setShow: 0 at EventMgr_OnMsgEvent @0x39bac /
 * GameMenu_OnMsgOpen @0x4a004 / QuickMenu_OnMsgOpen @0x709d4, 1 when the
 * GameFrame element returns @0x3faf0/@0x43310). The sprite banks are
 * Cursor_loadRes @0x322b8: `"%s%d"` over "s/SPR_C_"/"i/IMG_C_" for 0 and 1.
 * Visual cells (cursor struct + two globals):
 *   type  [+0x12]  0 examine (bank 0), 1 item icon, 2 foot (bank 1)
 *   motion[+0x13]  0 idle, 1 OK press, 2 held move, 3 double-tap jump
 *   dir   [+0x14]
 *   cells bank[i]+0x40 (i = type==2 ? 1 : type — Cursor_setCursorMot @0x300c8)
 *   hover GOT+0x278: 1 while checkObject latches anything (@0x30a00/@0x30b74/
 *         @0x30bf4), 0 on a miss / while an edge is held (@0x3074c/@0x30b9c)
 *   savedType/savedMotion [+0x19]/[+0x1a] (100 = none): the examine cursor
 *         the foot cursor replaced (Cursor_changeFootCursor @0x30108), put back
 *         by Cursor_setBeforeCursor @0x30424.
 */

export const ROP2_CURSOR_ART = Object.freeze([
  Object.freeze({ definition: 's/SPR_C_0', container: 'i/IMG_C_0' }), // bank 0 (examine)
  Object.freeze({ definition: 's/SPR_C_1', container: 'i/IMG_C_1' }), // bank 1 (foot)
]);

const CURSOR_NONE = 100;

/** Cursor_initValue 0x3126c visual tail: setCursorMot(0,0,0) 0x312e4,
 *  [+0x19]/[+0x1a] = 100 (0x31310/0x31314), GOT+0x278 hover = 0 0x3134c.
 *  _iPlayMotCnt 0x9c462 (halfToggle) is preserved across Cursor_initValue.
 * @param {any} [halfToggle] half-rate foot toggle (number or { halfToggle })
 * @returns {Rop2VisualState} fresh visual state
 */
export function cursorVisualInitRoP2(halfToggle = 0) {
  const toggle = typeof halfToggle === 'number' ? halfToggle : (halfToggle?.halfToggle ?? 0);
  return {
    type: 0, motion: 0, dir: 0,
    cells: [0, 0],
    hover: 0,
    savedType: CURSOR_NONE, savedMotion: CURSOR_NONE,
    lastDir: 0,
    halfToggle: toggle & 0xff, // GOT+0x2e8 (half-rate foot/held-move advance @0x31098)
    okLatch: 0, // [+0x21] OK latch (Cursor_initValue @0x31348 strb 0)
  };
}

/** Cursor_setCursorMot 0x30094: mot 100 keeps the type; bank cell reset.
 * @param {Rop2VisualState} vis visual state
 * @param {number} mot motion type (100 keeps the current type)
 * @param {number} act action/motion value
 * @param {number} dir direction value
 * @returns {Rop2VisualState} next visual state
 */
export function cursorSetMotRoP2(vis, mot, act, dir) {
  const type = mot === 100 ? vis.type : mot;
  const idx = type === 2 ? 1 : type;
  const cells = vis.cells.slice();
  if (idx === 0 || idx === 1) cells[idx] = 0;
  return { ...vis, type, dir, motion: act, cells };
}

/**
 * @param {Rop2VisualState} vis visual state
 * @param {Rop2KeyLatch | null} [keyLatch] fast-motion latch sink
 * @returns {Rop2VisualState} next visual state (foot cursor swapped in)
 */
function cursorChangeFoot(vis, keyLatch = null) {
  // Cursor_changeFootCursor @0x30108: only from a saved-free, non-foot state.
  if (vis.savedType !== CURSOR_NONE || vis.type === 2) return vis;
  let next = { ...vis, savedType: vis.type };
  if (vis.motion === 2 || vis.motion === 3) next.savedMotion = vis.motion; // @0x30150 strbls
  next = cursorSetMotRoP2(next, 2, 0, 0); // @0x3015c
  // @0x3017c-0x30180: `ldrb _isFastMotionSet; cmp #0; strbne #0` — the
  // held-move latch dies with the foot transition, so a still-held direction
  // restarts action 2 on the next Cursor_moveAndCheck frame (@0x320f4 arms).
  if (keyLatch) keyLatch.fastMotion = false;
  return { ...next, halfToggle: 0 }; // @0x30178 (_iPlayMotCnt)
}

/**
 * @param {Rop2VisualState} vis visual state
 * @param {number} edgeDir latched edge dir (100 = none)
 * @returns {Rop2VisualState} next visual state (saved cursor restored)
 */
function cursorSetBefore(vis, edgeDir) {
  // Cursor_setBeforeCursor @0x30424.
  if (edgeDir !== ROP2_EDGE_NONE) return vis;
  if (vis.type === 1) return { ...vis, savedType: CURSOR_NONE, savedMotion: CURSOR_NONE };
  if (vis.savedType !== 0 && vis.savedType !== 1) return vis;
  const restored = (vis.savedMotion === 2 || vis.savedMotion === 3)
    ? cursorSetMotRoP2(vis, vis.savedType, vis.savedMotion, vis.lastDir)
    : cursorSetMotRoP2(vis, vis.savedType, 0, 0);
  return { ...restored, savedType: CURSOR_NONE, savedMotion: CURSOR_NONE };
}

/**
 * The visual side of a Cursor_moveX/Y tail (checkMapEdge 0x30c7c then
 * checkObject 0x306fc): an eligible edge swaps in the foot cursor; no edge
 * restores the saved one; a latched door whose state byte is set also swaps
 * in the foot cursor (0x30bfc-0x30c08); hover follows the latch.
 * `refreshed` = cursorRefreshRoP2's result ({ edgeDir, hover }); `doors`
 * the door list (for the state byte of the hit door); `keyLatch` (optional)
 * receives Cursor_changeFootCursor's 0x3017c-0x30180 fast-motion clear.
 * @param {Rop2VisualState} next visual state
 * @param {boolean} objectOnly stationary-rescan arm
 * @param {{ dir?: number, policy?: Rop2Policy | null, [key: string]: any } | null | undefined} opts step options
 * @param {{ dir?: number, [key: string]: any } | null | undefined} refreshed refresh result
 * @returns {Rop2VisualState} visual state with lastDir stamped under the patch
 */
function stampStepDirBeforeRestore(next, objectOnly, opts, refreshed) {
  // Approved ROP2-B17 (S05-R7-01, ROP1-B14 analog): stamp lastDir before cursorSetBefore restores saved motion.
  const stepDir = opts?.dir ?? refreshed?.dir ?? null;
  if (!objectOnly && stepDir !== null && stepDir !== undefined && Number.isInteger(stepDir) && stepDir >= 0 && stepDir <= 3 && next.lastDir !== stepDir
    && applyRoP2Patch(resolveRoP2PatchPolicy(opts?.policy), 'ROP2-B17', 'Cursor_moveAndCheck:record-lastDir-before-restore', { prevDir: next.lastDir, dir: stepDir })) {
    return { ...next, lastDir: stepDir };
  }
  return next;
}

/**
 * @param {Rop2VisualState} vis visual state
 * @param {{ edgeDir: number, hover: Rop2HitResult, objectOnly?: boolean, dir?: number }} refreshed refresh result
 * @param {Array<{ state?: number }>} [doors] door list (state-byte source)
 * @param {Rop2KeyLatch | null} [keyLatch] fast-motion latch sink
 * @param {{ dir?: number, policy?: Rop2Policy | null } | null} [opts] step dir + patch policy
 * @returns {Rop2VisualState} next visual state
 */
export function cursorVisualAfterRefreshRoP2(vis, refreshed, doors = [], keyLatch = null, opts = null) {
  let next = vis;
  const edgeDir = refreshed.edgeDir;
  const objectOnly = refreshed.objectOnly === true;
  if (edgeDir !== ROP2_EDGE_NONE) {
    if (!objectOnly) next = cursorChangeFoot(next, keyLatch);
    return { ...next, hover: 0 }; // checkObject @0x30740: hover cleared under an edge
  }
  /** @type {Rop2HitResult} */
  const hover = refreshed.hover ?? { latched: false, eventId: ROP2_EVENT_NONE, kind: null, index: -1, footCursor: false };
  const isDoorFoot = hover.kind === 'door' && (doors[hover.index]?.state ?? 0) !== 0;
  next = stampStepDirBeforeRestore(next, objectOnly, opts, refreshed);
  const shouldRestore = objectOnly
    ? (hover.kind === 'door' ? hover.index > 0 : doors.length > 0)
    : true;
  if (shouldRestore) next = cursorSetBefore(next, edgeDir);
  if (isDoorFoot) next = cursorChangeFoot(next, keyLatch);
  return { ...next, hover: hover.kind ? 1 : 0 };
}

/** GameFrame_KeyReleased 0x45068 visual: a held-move cursor (motion 2)
 *  drops to standby — Cursor_setStandbyMot 0x30068 zeroes [+0x14] dir and
 *  [+0x13] motion, no cell reset — and a saved held motion ([+0x1a] == 2)
 *  is forgotten (Cursor_defMotBefCursor 0x302e4 stores 0).
 * @param {Rop2VisualState} vis visual state
 * @returns {Rop2VisualState} next visual state
 */
export function cursorVisualReleaseRoP2(vis) {
  let next = vis;
  if (next.motion === 2) next = { ...next, motion: 0, dir: 0 };
  if (next.savedMotion === 2) next = { ...next, savedMotion: 0 };
  return next;
}

/** Cursor_pressOkKey 0x30c2c visual: a set [+0x21] latch returns at once
 *  (0x30c44-0x30c4c — a second OK while the motion plays is swallowed);
 *  else setCursorMot(100, 1, 0) (0x30c60) and [+0x21] := 1 (0x30c6c).
 * @param {Rop2VisualState} vis visual state
 * @returns {Rop2VisualState} next visual state (OK motion armed)
 */
export function cursorVisualPressRoP2(vis) {
  if (vis.okLatch) return vis;
  return { ...cursorSetMotRoP2(vis, 100, 1, 0), okLatch: 1 };
}

/** Cursor_doingOkKey 0x30dd4 visual tail: setCursorMot(100, 0, 0) and
 *  [+0x21] := 0 on every arm (0x30e44+0x30e54 / 0x30e68+0x30e70 /
 *  0x30e90+0x30ea4).
 * @param {Rop2VisualState} vis visual state
 * @returns {Rop2VisualState} next visual state (OK latch cleared)
 */
export function cursorVisualOkDoneRoP2(vis) {
  return { ...cursorSetMotRoP2(vis, 100, 0, 0), okLatch: 0 };
}

/** The [+0x21] gate Cursor_moveAndCheck (0x31cb8-0x31ccc) and
 *  Cursor_forTouchMoveY/X (0x31618-0x3162c / 0x321c0-0x321d4) test first:
 *  latched AND the OK motion still playing → the move/touch returns without
 *  moving (a touch posts no OK either).
 * @param {Rop2VisualState | null | undefined} vis visual state
 * @returns {boolean} true while the OK-motion gate blocks moves/touches
 */
export function cursorOkMotionBusyRoP2(vis) {
  return !!vis && (vis.okLatch | 0) !== 0 && vis.motion === 1;
}

/** The same gate's other arm (0x31cd0 / 0x31630 / 0x321d8): a latch whose
 *  motion was replaced is dropped and the move proceeds.
 * @param {Rop2VisualState} vis visual state
 * @returns {Rop2VisualState} next visual state (stale latch dropped)
 */
export function cursorVisualMoveRoP2(vis) {
  return vis.okLatch && vis.motion !== 1 ? { ...vis, okLatch: 0 } : vis;
}

/**
 * One Cursor_drawCursor frame (0x30eb8): the drawn action/dir/cell, then the
 * post-draw arms and the cell advance. `maxFrame(bank, action, dir)` is
 * SP_getMaxFrame over the bank's sprite; `drawnCellOf(bank, action, dir,
 * cell)` returns the cell SP_drawSprite actually draws (overrun → 0).
 * Returns { draw: {bank, action, dir, cell} | null, vis, okDone }.
 * @param {Rop2VisualState} vis visual state
 * @param {object} hooks sprite hooks
 * @param {(bank: number, action: number, dir: number) => number} hooks.maxFrame SP_getMaxFrame seam
 * @param {(bank: number, action: number, dir: number, cell: number) => number} hooks.drawnCellOf drawn-cell seam
 * @returns {{ draw: { bank: number, action: number, dir: number, cell: number } | null, overlay: { bank: number, action: number, dir: number, cell: number } | null, vis: Rop2VisualState, okDone: boolean }} one draw frame
 */
export function cursorVisualFrameRoP2(vis, { maxFrame, drawnCellOf }) {
  if (vis.type === 1) {
    // Item icon arm (@0x31130 ItemData_DrawItemIcon) — the icon is drawn by
    // the host from the item slot; the hover overlay is bank 0 action 8
    // (@0x3105c-0x31090). The bank-1 counter is not advanced on this arm.
    const okDone = vis.motion === 1;
    return { draw: null, overlay: vis.hover ? { bank: 0, action: 8, dir: 0, cell: vis.cells[0] } : null, vis: okDone ? cursorVisualOkDoneRoP2(vis) : vis, okDone };
  }
  const bank = vis.type === 2 ? 1 : 0;
  const action = vis.motion + (bank === 0 && vis.hover ? 4 : 0); // @0x310b8-0x310cc
  const drawn = drawnCellOf(bank, action, vis.dir, vis.cells[bank]);
  let next = { ...vis, cells: vis.cells.slice() };
  next.cells[bank] = drawn; // @0x30ffc strb r0,[r6,#0x40]
  let okDone = false;
  if (vis.motion === 1 && drawn >= maxFrame(bank, 1, vis.dir)) {
    okDone = true; // Cursor_doingOkKey @0x31124
    next = cursorVisualOkDoneRoP2(next);
  } else if (vis.motion === 3 && drawn >= maxFrame(bank, 3, vis.dir)) {
    next = cursorSetMotRoP2(next, 100, 0, 0); // @0x31158
  }
  const nb = next.type === 2 ? 1 : next.type;
  if (nb === 0 || nb === 1) {
    const half = next.type === 2 || action === 2; // @0x3101c-0x31024
    if (half) {
      next.halfToggle = (next.halfToggle + 1) & 0xff;
      if ((next.halfToggle & 1) === 0) next.cells[nb] = (next.cells[nb] + 1) & 0xff;
    } else {
      next.cells[nb] = (next.cells[nb] + 1) & 0xff;
    }
  }
  return { draw: { bank, action, dir: vis.dir, cell: drawn }, overlay: null, vis: next, okDone };
}
