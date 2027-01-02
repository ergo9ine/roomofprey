// @ts-check
/** Pack 2 VM session execution: decode, evaluate, execute and acquire helpers. */
import { applyRoP2Patch } from '../../domain/patches/policy.js';
import { ROP2_GEOMETRY } from '../../domain/opcode.js';
import { parseRoP2ConditionChunk } from '../../domain/cond.js';
import {
  decodeRoP2FunctionBytes,
  ROP2_SCRIPT_MARKER,
} from '../../domain/scenario.js';
import { hexToBytes } from '../../../../platform/classic/opening.js';
import { getSwitchEvent } from '../../../../platform/classic/state.js';
import { ROP2_ITEM_SLOT_COUNT } from '../../domain/state.js';
import {
  toSigned8,
  toSigned16,
  insertItemRoP2,
  ensurePendingBagPickups,
  hasPendingBagItem,
} from './shared.js';
import { COND_HANDLERS } from './conditions.js';
import { OP_HANDLERS } from './op-handlers.js';

/*
 * Pack-aware function decode: the native `EventMgr_doInterpreteScript
 * @0x3f120` byte model (`decodeRoP2FunctionBytes`: the 78-op width table,
 * the 3-byte `ff xx yy` marker, zero-width default-arm opcodes 78..254).
 */
/** @param {any} map @param {any} funcId @returns {any}
 * @this {any}
 */
export function decodeFunctionImpl(map, funcId) {
  const chunk = map?.functions?.chunks?.find(/** @param {any} item @returns {any} */ (item) => item.id === funcId);
  if (chunk === undefined) {
    this.halt({ message: `Game(rop2): missing function chunk ${funcId} for map ${map.id}`, mapId: map.id, chunkId: funcId });
    return [];
  }
  try {
    return decodeRoP2FunctionBytes(hexToBytes(chunk.hex), { mapId: map.id, chunkId: funcId });
  } catch (error) {
    this.halt({
      message: `Game(rop2): function decode failed for map ${map.id} chunk ${funcId}: ${(/** @type {any} */ (error)).message}`,
      mapId: map.id, chunkId: funcId,
      offset: (/** @type {any} */ (error))?.byteOffset ?? null, opcode: (/** @type {any} */ (error))?.opcode ?? null, cause: error,
    });
  }
  return [];
}

// ---- condition stream (RoP2 `ff`/signed model) ----

/** Evaluate one RoP2 condition chunk and append enqueued functions. */
/** @param {any} map @param {any} chunk @param {any} chunkId @returns {any}
 * @this {any}
 */
export function evaluateAndQueueImpl(map, chunk, chunkId) {
  // The loader frame's bank replays land before the entry chunk (enterMap).
  if (this._loaderReplay) this._applyLoaderReplays();
  // A new event after a drained queue starts with both face slots empty:
  // EventMgr_tick @0x3f8fc-0x3f900 runs Queue_reset + releaseFaceAll when
  // the queue drains, before the status recheck (@0x3f924 checkEvent).
  if (this.wait === null && Array.isArray(this.funcQueue) && this.funcQueue.length === 0) this.releaseFaceSlots();
  let nodes;
  try {
    const bytes = hexToBytes(chunk.hex);
    const functionCount = map.functions.chunks.length;
    nodes = parseRoP2ConditionChunk(bytes, functionCount, { mapId: map.id, chunkId }, ROP2_GEOMETRY);
  } catch (error) {
    this.halt({
      message: `Game(rop2): condition decode failed for map ${map.id} chunk ${chunkId}: ${(/** @type {any} */ (error)).message}`,
      mapId: map.id, chunkId,
      offset: (/** @type {any} */ (error))?.byteOffset ?? null, opcode: (/** @type {any} */ (error))?.opcode ?? null, cause: error,
    });
  }
  /** @type {any[]} */ const refs = [];
  this.evalList(nodes, refs, chunkId);
  const appended = [];
  for (const ref of refs) {
    appended.push({ id: ref.id, pc: 0, instructions: this.decodeFunction(map, ref.id) });
  }
  this.funcQueue.push(...appended);
  return appended;
}

/**
 * RoP2 condition predicate (code = 254 - byte, 0..15). Codes 12..15 are the
 * always-true setup commands (fgi / gameFrame word / doorWH / event-zone);
 * the rest compare against run banks / inventory / profile. Operand widths
 * come from the corrected `CONDITION_WIDTHS_ROP2`.
 */
/** @param {any} node @param {any} chunkId @returns {any}
 * @this {any}
 */
export function evaluateConditionImpl(node, chunkId) {
  const handler = COND_HANDLERS[node.code];
  if (handler) return handler(this, { op: Array.from(node.operands), node, chunkId });
  // [vm-parity] EventMgr_onConditions @0x3f1cc `cmp r0,#0xf; addls pc`
  // → @0x3f1d4 `b @0x3f250` `mov r0,#0`: every code outside 0..15
  // (cond.js `outOfRange` nodes) is a FALSE predicate, never a halt.
  this.effects.push({ type: 'condOutOfRange', mapId: this.mapId, chunkId, offset: node.offset, code: node.code });
  return false;
}

// ---- function stream (78-opcode route table) ----

/*
 * Execute one RoP2 instruction. Returns 1 to keep pumping in this tick, 0 to
 * yield (a wait owns the queue). The host-response waits block: the text ops
 * 37/38/39/41/42/43/44/45 dialogue, op64/65 select, op20 minigame, op15
 * gameover; op21 returns 0 on an automatic `yield` (park + `postDrain`
 * dispatch of a condition chunk). Every other opcode applies its native-callee
 * side effect (reusing the shared RoP1 helpers) and returns what its native
 * arm returns ([vm-parity]: `mov r0,#1` continue, `mov r0,#0` yield, or the
 * @0x3eb4c skip-byte epilogue); opcodes outside 0..77 take onFunctions'
 * default arm (zero-width, epilogue return), never a halt.
 */
/** @param {any} entry @param {any} ins @returns {any}
 * @this {any}
 */
export function executeImpl(entry, ins) {
  const operands = Array.from(ins.operands);
  const diag = { chunkId: entry.id, offset: ins.offset, opcode: ins.opcode };
  const op = ins.opcode;
  const g = this.game;
  entry.pc += 1;
  const handler = OP_HANDLERS[op];
  if (handler) return handler(this, { entry, ins, diag, op, operands, g });
  // [vm-parity] Never a halt. `ff xx yy` (decodeRoP2FunctionBytes) with
  // yy != 0 is doInterpreteScript's skip marker (@0x3f190 `tst r0,
  // #0xff; bne` → back to the loop): onFunctions is NOT called, the
  // script simply continues. Every other opcode outside 0..77 — and
  // `ff xx 00`, which calls onFunctions(-1) (@0x3f194 `beq @0x3f164`,
  // r0 = asr(0xff000000) = -1) — takes onFunctions' default arm:
  // `cmp r0,#0x4d; addls pc` @0x3e9e4 → `b #0x3eb4c` @0x3e9ec, no
  // operand read, the skip-byte epilogue (0 unless skipping), and
  // tickMovie's `cmp r3,#0x4a` @0x3dd20 not-busy arm resumes the script
  // on the next frame. The corpus never reaches this arm.
  if (op === ROP2_SCRIPT_MARKER && (operands[1] ?? 0) !== 0) {
    this.effects.push({ type: 'scriptMarker', mapId: this.mapId, ...diag, operands });
    return 1;
  }
  this.effects.push({ type: 'unknownOpcode', mapId: this.mapId, ...diag });
  if (this.skipping) return 1;
  this.wait = 'yield';
  return 0;
}

/*
 * `Objects_setMotion @0x6d2b4` (op33, kinds 1/3): the desc bytes the room
 * walk draws — action s8 at +0x17 (strb @0x6d30c / @0x6d360), hold u8 at
 * +0x19 (strb @0x6d308 / @0x6d35c) — plus a session-monotonic generation so
 * the planner applies the per-write counter reset once: kind 1 zeroes
 * desc+0x1a (@0x6d364, read by Objects_drawObject @0x6d948), while kind 3
 * zeroes _iIDAniSpr[desc.s16[8]].+0x44 when desc.s16[8] < map.s16[0xc]
 * (@0x6d318-@0x6d324, @0x6d37c-@0x6d384 — ORIGINAL-BUG P2-S03-R2-01:
 * Objects_loadObject @0x6e1b4 stores the placement index at desc+8, whereas
 * Objects_drawObject @0x6d728-@0x6d794 scans _iIDAniSpr by resource id).
 * RoP3's `_objSetMotion3` twin; the kind-1 index runs the native flattened
 * default → top → bottom overlay order.
 */
/** @param {any} kind @param {any} index @param {any} action @param {any} hold @returns {any}
 * @this {any}
 */
export function _objSetMotion2Impl(kind, index, action, hold) {
  if (index < 0) return;
  const g = this.game;
  if (!g.objMotion) g.objMotion = Object.create(null);
  this._objMotionGen = (this._objMotionGen ?? 0) + 1;
  g.objMotion[`${kind}:${index}`] = { action, hold: hold & 0xff, gen: this._objMotionGen };
}

// ---- acquisition popups (EventMgr_setEvtPopup / _evtNtPopup @0xa130c) ----

/*
 * The four blocking acquisition popups (item 0 / character 1 / keyword 2 /
 * profile 3): stopSkip FIRST (setEvtPopup @0x39da8 refuses to do anything
 * while the skip flag holds), fill the popup record (param -1 for types
 * 1/2/3, the u8 item id for type 0 — the guest's strh'd s8 halfword
 *  reads back u8 through the paint arm's ldrb @0x3a13c/@0x3a148),
 *  SM_PlayEff(0,0), then wait. Dismissal
 * is the base dismissPopup() — the native closeEvtPopup @0x39780 contract
 * (type/id/param := -1). Titles come from the catalogs at paint time
 * (t/T_GM[18+type]); the VM carries type + subject ids only.
 */
/*
 * [vm-parity] The non-popup return of the EventMgr_setSwitch opcodes
 * (`EventMgr_onFunctions` switch arms @0x3eb8c/@0x3eb9c/@0x3ebac):
 *  - ops 68/72/74 → @0x3ebac `bl setSwitch; b #0x3eb4c`: the skip-byte
 *    epilogue — 0 (a one-frame park; tickMovie cases 68/72/74 @0x3df24
 *    hold only while an _evtNtPopup is up) unless skipping;
 *  - ops 69/70/73/75 → @0x3eb9c `bl setSwitch; mov r0,#0`: ALWAYS 0, even
 *    while skipping (tickMovie: not busy → the next frame resumes);
 *  - ops 71/76 → @0x3eb8c `mov r0,#1`: continue (they never call this).
 * The old port continued (return 1) after every non-popup switch write.
 */
/** @param {any} op @returns {any}
 * @this {any}
 */
export function _setSwitchReturnImpl(op) {
  if ((op === 68 || op === 72 || op === 74) && this.skipping) return 1;
  this.wait = 'yield';
  return 0;
}

/*
 * `GameData_setSwitchEndOn @0x40c80` (op15 @0x3ede8 / op70 @0x3a970): `orr`
 * bit id&7 into `_switchEnd[id >> 3]` with NO range check (@0x40c9c-0x40cac
 * — ids 30/31 are the 4-byte bank's top bits, ids past 31 land in the menu
 * scratch after it, which the port does not keep), then `cmp r0,#0x19;
 * beq` → `GameData_setClearCnt(1)` (@0x40ca4/@0x40cbc) — for EVERY caller.
 * Returns true when the bit was newly set (the host's persistence cue).
 */
/** @param {any} id @returns {any}
 * @this {any}
 */
export function _setSwitchEndOnRoP2Impl(id) {
  let isNew = false;
  const endings = this.profile?.endings;
  if (Array.isArray(endings) && (id >> 3) < endings.length) {
    const mask = 1 << (id & 7);
    isNew = (endings[id >> 3] & mask) === 0;
    endings[id >> 3] = (endings[id >> 3] | mask) & 0xff;
  }
  if (id === 25) this.game.clearCount = 1; // setClearCnt @0x40c44: r0 != 0 → strb 1
  return isNew;
}

/* One byte of the op18 draw-effect latch written straight into the event
 *  struct (condition 13's unbounded slot store): [+0x3b1] on (EventMgr_Render
 *  @0x3fbbc `ldrb; cmp #0`), [+0x3b2] s16 param, [+0x3b4] s8 kind. */
/** @param {any} offset @param {any} byte @returns {any}
 * @this {any}
 */
export function _writeDrawEffectByteImpl(offset, byte) {
  const cur = this.game.mapDrawEffect ?? { on: false, kind: 0, param: -1 };
  const next = { on: cur.on === true, kind: cur.kind | 0, param: cur.param | 0 };
  if (offset === 0x3b1) next.on = (byte & 0xff) !== 0;
  else if (offset === 0x3b2) next.param = toSigned16(byte, (next.param >> 8) & 0xff);
  else if (offset === 0x3b3) next.param = toSigned16(next.param & 0xff, byte);
  else if (offset === 0x3b4) next.kind = toSigned8(byte & 0xff);
  this.game.mapDrawEffect = next;
}

/*
 * [vm-parity] Park on `EventMgr_tickMovie`'s Map_isEffOn arm @0x3dfe4
 * (cases 0-4, 6, 49, 50, 52, 54, 55, 58, 60-62): each event frame
 * `bl Map_isEffOn; beq not-busy; bl Map_procCamera; mov r0,#1` — the
 * camera block steps ONCE and the frame stays busy (even the step that
 * clears [camera+0x2c]); the script resumes on the first frame that
 * starts with Map_isEffOn == 0. Serviced by tick() (the `mapFadeWait`
 * lane of the host's 'screenFx' auto-wait — op54's fade is one of its
 * users, not its only one).
 */
/** @this {any} */
export function _parkCameraArmImpl() {
  this.mapFadeWait = true;
  this.cursorMoveWait = false;
  this.wait = 'screenFx';
  return 0;
}

/*
 * Park on tickMovie's cursor arm (cases 7/8 @0x3df84): each event frame
 * `bl Cursor_isCursorMoving; beq not-busy; bl Cursor_procCursor; mov
 * r0,#1` — busy through the completing step, resumed the frame after.
 * Under skip, movieSkip @0x3b5e0 runs ONE procCursor when Map_isEffOn
 * ([camera+0x2c], raised by Cursor_setNextMove @0x31c0c) and reports not
 * busy. Same host lane as the camera arm ('screenFx' auto-wait).
 */
/** @this {any} */
export function _parkCursorArmImpl() {
  this.cursorMoveWait = true;
  this.mapFadeWait = false;
  this.wait = 'screenFx';
  return 0;
}

/** @param {any} type @param {any} fields @param {any} [opts] @returns {any}
 * @this {any}
 */
export function _openRoP2PopupImpl(type, fields, { arg = -1 } = {}) {
  this.skipping = false; // EventMgr_stopSkip @0x3960c (clears +0x17)
  this.popup = { type, ...fields, arg, title: null, text: null };
  this.effects.push({ type: 'sound', mapId: this.mapId, a: 0, b: 0 }); // SM_PlayEff(0,0)
  this.effects.push({ type: 'popup', mapId: this.mapId, popupType: type, ...fields });
  this.wait = 'popup';
  return 0;
}

/** @param {any} g @param {any} packed @returns {any}
 * @this {any}
 */
export function _execOp31AcquireImpl(g, packed) {
  if (packed > 199) {
    if (this.skipping) return 1;
    this.wait = 'yield';
    return 0;
  }
  const inserted = insertItemRoP2(g, packed);
  const subject = packed & 0xff;
  // Approved ROP2-B18 (S11-R7-01, ROP1-B30 analog): queue full-bag pickups instead of dropping/popping falsely.
  if (!inserted && applyRoP2Patch(this.patchPolicy, 'ROP2-B18', 'EventMgr_increaseItem:queue-full-bag', { mapId: this.mapId, itemId: subject })) {
    ensurePendingBagPickups(g).push({ itemId: subject, via: 'op31', mapId: this.mapId });
    this.effects.push({ type: 'acquire', mapId: this.mapId, packed: subject, inserted: false, deferred: true, via: 'op31' });
    if (this.skipping) return 1;
    this.wait = 'yield';
    return 0;
  }
  this.effects.push({ type: 'acquire', mapId: this.mapId, packed: subject, inserted });
  return this._openRoP2Popup(0, { itemId: subject }, { arg: 0 });
}

/** @param {any} g @param {any} operand @param {any} [entry] @returns {any}
 * @this {any}
 */
export function _execOp32AcquireImpl(g, operand, entry = null) {
  const itemId = operand & 0xff;
  if (this.mapId === 15 && entry?.id === 3 && itemId === 16 && getSwitchEvent(g, 37) !== 0 && hasPendingBagItem(g, 16)
    && applyRoP2Patch(this.patchPolicy, 'ROP2-B18', 'EventMgr_op32:skip-duplicate-pending-16', { mapId: this.mapId, chunkId: entry.id, itemId })) {
    return 1;
  }
  const inserted = insertItemRoP2(g, operand);
  const packed = toSigned8(operand);
  // Approved ROP2-B18 (S11-R7-01): queue op32 acquisitions when the 12-slot bag is full.
  if (!inserted && applyRoP2Patch(this.patchPolicy, 'ROP2-B18', 'EventMgr_op32:queue-full-bag', { mapId: this.mapId, itemId })) {
    ensurePendingBagPickups(g).push({ itemId, via: 'op32', mapId: this.mapId });
    this.effects.push({ type: 'acquire', mapId: this.mapId, packed, inserted: false, deferred: true, via: 'op32' });
    return 1;
  }
  this.effects.push({ type: 'acquire', mapId: this.mapId, packed, inserted });
  return 1;
}

/** Approved ROP2-B18 (S11-R7-01, ROP1-B30 analog): deliver queued full-bag pickups when a bag slot opens.
 * @this {any}
 */
export function deliverPendingPickupImpl() {
  const g = this.game;
  const pending = g?.pendingBagPickups;
  if (!Array.isArray(pending) || pending.length === 0) return false;
  if ((g.itemSlots?.length ?? 0) >= ROP2_ITEM_SLOT_COUNT) return false;
  if (!applyRoP2Patch(this.patchPolicy, 'ROP2-B18', 'Rop2GameSession_deliverPendingPickup:deliver', {
    mapId: this.mapId,
    pendingCount: pending.length,
    itemId: pending[0]?.itemId,
    via: pending[0]?.via,
  })) {
    return false;
  }
  let delivered = false;
  while (pending.length > 0 && (g.itemSlots?.length ?? 0) < ROP2_ITEM_SLOT_COUNT) {
    const next = pending[0];
    const itemId = (next?.itemId ?? 0) & 0xff;
    if (!insertItemRoP2(g, itemId)) break;
    pending.shift();
    delivered = true;
    this.effects.push({
      type: 'acquire',
      mapId: this.mapId,
      packed: itemId,
      inserted: true,
      via: next?.via ?? 'op31',
      delivered: true,
    });
    if (next?.via === 'op31') {
      this._openRoP2Popup(0, { itemId }, { arg: 0 });
      break;
    }
  }
  return delivered;
}
