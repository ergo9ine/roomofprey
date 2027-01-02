// @ts-check
/** Pack 2 VM session waits, dialogue dispatch and post-drain. */
import { applyRoP2Patch } from '../../domain/patches/policy.js';
import { edgeEventFor } from '../../../../platform/classic/state.js';
import {
  bgRecord as mgBgRecord,
  imbRecord as mgImbRecord,
  roomBackRecord as mgRoomBackRecord,
} from '../../domain/minigames/contract.js';
import { rop2SkyIgnoresHash } from '../../domain/sky.js';
import {
  toSigned8,
  ROP2_TRIGGER_ENTRY,
  mapBackImgIdxOf,
} from './shared.js';
import {
  rop2FaceFrameSlotA,
  rop2FaceFrameSlotB,
} from './camera-helpers.js';
import { PackError } from '../../../../platform/primitives/errors.js';

/*
 * EventMgr_KeyPressed @0x3d29c, the op10 delay arm: OK ('-5'/0x35 via
 * MenuFrame_isOkKey @0x6132c) zeroes [ev+4] ONLY while the op25 sky flag
 * [ev+0x4e0] is 0 (@0x3d404 ldrb/cmp, @0x3d410 strb). While the sky is
 * loaded the key is swallowed: phases 0-2 by the head gate
 * @0x3d2d0-0x3d358, phase 3 by that own check. A tap posts the same OK
 * (EventMgr_checkTouchPoint @0x39b74), so both host arms land here.
 */
/** @this {any} */
export function cutDelayImpl() {
  this.throwIfBlocked();
  if (rop2SkyIgnoresHash(this.sky)) return this.snapshot();
  return this.core.cutDelay();
}

/** @this {any} */
export function isTalkStateImpl() {
  return (this.wait === 'dialogue' && this.dialogue !== null)
    || (this.wait === 'select' && this.select !== null && this.dialogue?.closed !== true)
    || (this.dialogue !== null && this.dialogue.fromSelect === true && this.dialogue.closed !== true);
}

/*
 * Render-phase slot advance: EventMgr_Render draws EvtSpr once per event
 * frame (@0x3fbe8) and a SECOND time while a textbox is up (@0x3fde0 talk
 * arm; talk = dialogue or select bodies, setTextBox @0x3c5d0), and the
 * op56 focus line once (@0x3fd8c — the talk arm rejoins before the latch
 * read, so no talk double-step there). Idle, gameover/credits/minigame
 * (diverted renders), and skip (Render holds) advance zero.
 */
/** @this {any} */
export function advanceEvtSprFrameImpl() {
  if (this.skipping) return;
  if (this.op21HandoffFrame) return; // EventMgr_Render @0x3fb64 returns before drawEffSprite
  if (this.wait === null && this.funcQueue.length === 0 && !this.selectRetiredThisFrame) return;
  if (this.wait === 'gameover' || this.wait === 'credits' || this.wait === 'minigame') return;
  // The same gate is EventMgr_Render's Map_drawMap (@0x3fbb8, before the
  // EvtSpr draw @0x3fbe8): its post-paint ramp step lands here.
  this._drawMapPostPass();
  this.stepFocusLine();
  const talk = this.isTalkState();
  this.stepEvtSprSlots(0);
  // ORIGINAL-BUG P2-S03-09 / P2-S04-04 (gated under Approved ROP2-B22): EventMgr_Render @0x3fde0 steps and composites a second effect-sprite pass while in talk state
  if (talk) {
    const hasActiveSlot = this.evtSpr.some(/** @param {any} slot @returns {any} */ (slot) => slot !== null && slot.loaded !== false && toSigned8(slot.mode) !== -1);
    if (!hasActiveSlot || !applyRoP2Patch(this.patchPolicy, 'ROP2-B22', 'EventMgr_Render:suppress-talk-evtspr-step', { mapId: this.mapId })) {
      this.stepEvtSprSlots(1);
    }
  }
}

/** Dismissal frames Render too: the pump's landing state decides the pass.
 * @this {any}
 */
export function advanceDialogueImpl() {
  this.op21HandoffFrame = false;
  this.selectRetiredThisFrame = false;
  const snap = this.core.advanceDialogue();
  this.advanceEvtSprFrame();
  return snap;
}

/** @this {any} */
export function dismissPopupImpl() {
  this.throwIfBlocked();
  this.op21HandoffFrame = false;
  this.selectRetiredThisFrame = false;
  if (this.skipping) return this.snapshot();
  if (this.wait !== 'popup') {
    throw new PackError('ROP2_VM', `dismissPopup: not waiting for popup (wait=${this.wait})`);
  }
  this.nativeWaitAck = null;
  this.popup = null;
  this.wait = 'yield';
  this.advanceEvtSprFrame();
  return this.snapshot();
}

/** @param {any} index @returns {any}
 * @this {any}
 */
export function respondSelectImpl(index) {
  this.op21HandoffFrame = false;
  this.selectRetiredThisFrame = false;
  const snap = this.core.respondSelect(index);
  this.advanceEvtSprFrame();
  return snap;
}

/*
 * Single normal step for the screenFx wait (tickMovie @0x3df34): the base
 * tickSkipping loop bails here (`return this.tickNormal()`) when a
 * stop-point clears the flag mid-pump and a later op57/59 parks — without
 * this arm the base halts on `unknown wait kind screenFx`. No same-tick
 * pump on completion (the finishing frame still reports busy) and NO
 * slot advance here: advancing is the tick-level frame job (the caller
 * advances once for the unskipped frame).
 */
/** @this {any} */
export function tickNormalImpl() {
  // [round-2 item 2] Reached from the base skip drain (tickSkipping's
  // `!this.skipping → tickNormal()`) the opcode that just cleared the skip
  // byte returned 0 inside THIS frame's EventMgr_tick: doInterpreteScript
  // stopped, and tickMovie first services its park on the NEXT frame. The
  // stop-skip opcodes that park on a one-frame 'yield' (op70 @0x3a964 →
  // `mov r0,#0` @0x3eba4; op13/op25-load/op56[1] → the @0x3eb4c epilogue
  // with the byte already clear) therefore resume one frame later — the base
  // tickNormal('yield') would have pumped the tail in the same frame.
  if (this._skipDrain === true) return this.snapshot();
  if (this.pendingMinigame !== null) {
    this._servicePendingMinigame();
    return this.snapshot();
  }
  // [vm-parity] op21's deferred initTemp: a parked yield carrying the
  // condition-chunk dispatch latch drops the queue HERE — serviced on the
  // next event frame, immediately before the postDrain dispatch (tickEvent
  // @0x3fa30 cmp #0x15 → @0x3fa4c bl initTemp → Queue_reset @0x3bd04 →
  // @0x3fa58 checkAndDoEvent). The parked frame itself keeps the queue.
  if (this.wait === 'yield' && this.pendingEventDispatch !== null) this.funcQueue = [];
  if (this.wait === 'screenFx') {
    // This entry is reached when tickSkipping's pump clears skip inside an
    // op54/op58 dispatch (both stopSkip before the @0x3eb4c epilogue).
    // [vm-parity] That opcode ran inside THIS frame's EventMgr_tick; the
    // tickMovie Map_isEffOn arm @0x3dfe4 first services it on the NEXT
    // frame (tick() above), so nothing steps here.
    if (this.mapFadeWait || this.skyWait) return this.snapshot();
    if (this.cursorMoveWait && !this.screenFx.active) return this.snapshot(); // cursor arm: same next-frame rule
    this.stepScreenFx();
    // Same finishing-frame BUSY rule as the tick() arm: never expose
    // wait===null over a running script (host 'idle' misread); the next
    // tick's 'yield' arm clears and pumps.
    if (!this.screenFx.active) this.wait = 'yield';
    return this.snapshot();
  }
  return this.core.tickNormal();
}

/** @this {any} */
export function _isMovieSkipStopPopupImpl() {
  if (this.wait === 'popup') return true;
  if (this.wait !== 'yield') return false;
  const current = this.funcQueue[0];
  const opcode = current?.instructions[current.pc - 1]?.opcode;
  return opcode === 31 || opcode === 68 || opcode === 72 || opcode === 74;
}

/** @this {any} */
export function _servicePendingMinigameImpl() {
  const req = this.pendingMinigame;
  if (req === null) return false;
  this.pendingMinigame = null;
  const { slot, backImgIdx } = req;
  this.minigameSlot = slot;
  this.minigameBackImgIdx = backImgIdx;
  this.pauseGameTimer(true); // MiniGame_LoadMiniGame @0x67cf0/0x67cf4
  // MiniGame_LoadRes @0x688f0: `bl Map_getMapBackImgIdx; lsl/asr #0x18`
  // then sprintf "mt/IMG_M_%02d" — the ROOM's [map+4] (header byte 3),
  // which op47's image swap never rewrites and which differs from the
  // catalog imageId for rooms 39..46 (scene 109 → IMG_M_39, not _00).
  const mapBackImgIdx = mapBackImgIdxOf(this.mapsById.get(this.mapId));
  this.pendingRequest = {
    type: 'minigame', id: slot, slot, backImgIdx,
    originMap: this.mapId, mapBackImgIdx,
    bgRecord: mgBgRecord(slot),
    imbRecord: mgImbRecord(backImgIdx),
    roomBackRecord: Number.isInteger(mapBackImgIdx) ? mgRoomBackRecord(mapBackImgIdx) : null,
  };
  this.effects.push({ type: 'minigame', mapId: this.mapId, minigameId: slot, slot, flag: backImgIdx, backImgIdx });
  // [vm-parity / S21-09 / S01-02] EventMgr_tickEvent @0x3fa24 -> @0x3fa6c-@0x3fa80:
  // @0x3fa74 bl MiniGame_LoadMiniGame @0x67ce0; @0x3fa78 bl EventMgr_initTemp
  // @0x3bcbc — stopScript (@0x3bcc4), initTextBox (@0x3bcc8 -> zeroes MainFrame[0]
  // @0x3a410), clear skip/titleBanner/popup when skipping (@0x3bcf4-@0x3bd00),
  // Queue_reset (@0x3bd04), and releaseFaceAll (@0x3bd0c).
  this.nativeWaitAck = null;
  this.funcQueue = [];
  this.dialogue = null;
  this.popup = null;
  this.select = null;
  this.selectRetiredThisFrame = false;
  this.delayTicks = 0;
  this.gameFrameCount = 0;
  this.pendingLoader = null;
  if (this.skipping) {
    this.skipping = false;
    this.game.titleBannerStep = -1;
  }
  this.releaseFaceSlots();
  this.wait = 'minigame';
  return true;
}

/** The base skip drain, flagged so tickNormal knows a stop-skip opcode
  * @this {any}
 *  parked inside this frame (see tickNormal). */
export function tickSkippingImpl() {
  if (this.pendingMinigame !== null) {
    this._servicePendingMinigame();
    return this.snapshot();
  }
  if (!this.skipping) return this.core.tickSkipping();
  // S11-03: EventMgr_movieSkip @0x3b46c jump table @0x3b490 cases 0x1f
  // (@0x3b50c), 0x44 (@0x3b5a0), 0x48 (@0x3b5b0), 0x4a (@0x3b5b8) ->
  // @0x3b5d4 EventMgr_stopSkip @0x3960c + mov r0,#0; EventMgr_tickMovie
  // @0x3dee0 then enters the normal wait switch @0x3df24 with skip clear.
  if (this._isMovieSkipStopPopup()) {
    this.skipping = false;
    return this.tickNormal();
  }
  // [vm-parity] op21's deferred initTemp (see tickNormal): an ENTRY yield
  // carrying the dispatch latch drops the queue before this drain services
  // it. A FRESH op21 yield parked mid-drain is preserved by the base
  // pack-2 guard instead and takes this same path on the next outer call.
  if (this.wait === 'yield' && this.pendingEventDispatch !== null) this.funcQueue = [];
  this._skipDrain = true;
  try {
    return this.core.tickSkipping();
  } finally {
    this._skipDrain = false;
  }
}

/* SP4 pause-before-swap: Cursor_doingOkKey pauses ONLY its own outcomes
 *  (hit @0x30e10, edge @0x30e78 — the edge arm lives in moveEdge below),
 *  so only the OK-verb trigger freezes the chapter clock BEFORE the
 *  interpreter takes the frame; the flag then stands for the whole event
 *  and the next room-idle tick resumes it. Scripted ENTRY dispatches
 *  (postDrain, edge transit, situ fallthrough) never pause — and neither
 *  does the '*' situ dispatch itself (its KeyProc @0x44f94 arm pauses at
 *  the host call site instead, rop2IdleSituEvent). */
/** @param {any} triggerType @param {any} eventId @returns {any}
 * @this {any}
 */
export function dispatchEventImpl(triggerType, eventId) {
  if (triggerType === (this.gamePack?.triggers?.ok ?? 2)) this.pauseGameTimer(true);
  if (this.wait === null && this.funcQueue.length === 0) {
    // EventMgr_checkAndDoEvent @0x3f954: resetPrintPDir (-1/-1) before
    // checkEvent; the previous event's queue drain already ran
    // releaseFaceAll (@0x3f900) — both hold for the event starting here.
    this.printPDir = { last: -1, side: -1 };
    this.releaseFaceSlots();
  }
  return this.core.dispatchEvent(triggerType, eventId);
}

/* Event end (EventMgr_initTemp @0x3bcbc → initTextBox @0x3bcc8 zeroes
 *  MainFrame[0] @0x3a410, tail → releaseFaceAll @0x3bd0c). An idle drain
 *  ends no event, so the word keeps counting (I5); every real event end
 *  still zeroes it (P2-DLG-04). */
/** @param {any} [idleDrain] @returns {any}
 * @this {any}
 */
export function endEventToIdleImpl(idleDrain = false) {
  this.pendingMinigame = null;
  this.selectRetiredThisFrame = false;
  this.core.endEventToIdle();
  if (!idleDrain) this.gameFrameCount = 0;
  this.releaseFaceSlots();
}

/* SP4 Cursor_doingOkKey edge path @0x30e78: OK-at-eligible-edge pauses
 *  the chapter clock BEFORE changeMapCursorDir→EventMgr_onMsgMoveEdge
 *  (single-caller chain — every native edge move runs paused). Blocked
 *  edges pause nothing (native [+0x1e]==100 falls through to the type
 *  check, pausing only on a hotspot hit). */
/** @param {any} edge @returns {any}
 * @this {any}
 */
export function moveEdgeImpl(edge) {
  this.throwIfBlocked();
  if (edgeEventFor(this.game, edge) < 0) return this.core.moveEdge(edge);
  this.pauseGameTimer(true);
  return this.core.moveEdge(edge);
}

/* EventMgr_releaseFaceAll @0x3bc40 / releaseAllFaceData @0x3bd60: both
 *  face slots back to face -1. */
/** @this {any} */
export function releaseFaceSlotsImpl() {
  this.faceSlots = [null, null];
}

/* EventMgr_setPrintPDir @0x394b0 (op38 @0x3e50c / op43 @0x3e5e0 with the
 *  s8 name byte): the first call of an event (+0xbc == -1) puts the tag
 *  LEFT (+0xbd = 1); a different byte toggles the side; the same byte
 *  keeps it. */
/** @param {any} dir @returns {any}
 * @this {any}
 */
export function setPrintPDirImpl(dir) {
  const st = this.printPDir ?? { last: -1, side: -1 };
  if (st.last === -1) this.printPDir = { last: dir, side: 1 };
  else if (st.last !== dir) this.printPDir = { last: dir, side: st.side - 1 !== 0 ? 1 : 0 };
  return this.printPDir;
}

/*
 * EventMgr_setTextBoxWithFace @0x3e0a8 face-slot arms (slot = 7 bytes:
 * face, motion, motionCur, side, slide, name, flag; setNewFace @0x39528
 * writes slide 2, flag 0):
 *  - slot A empty (@0x3e1e0): A := new face, +0xbe := 2 (@0x3e1f8, the
 *    ONLY writer of the DSC fade), name, side 0 (right tag);
 *  - B empty, same face as A (@0x3e1c8): motion only (+ name);
 *  - B empty, new face (@0x3e188): B := A (6 bytes), A := new face,
 *    B.flag 1, name, side 1 (left tag);
 *  - both full, face == A (@0x3e0ec): motion only (name kept);
 *  - both full, face == B (@0x3e210): swap A/B, B.flag 1, A.flag 2,
 *    motion, name;
 *  - both full, new face (@0x3e100): B := A (7 bytes), A := new face,
 *    side = !B.side (@0x3e128-0x3e140), name.
 * Returns slot A.
 */
/** @param {any} faceId @param {any} name @param {any} motion @returns {any}
 * @this {any}
 */
export function setTextBoxWithFaceImpl(faceId, name, motion) {
  const slots = this.faceSlots ?? [null, null];
  // setNewFace @0x39528 always meets a released sprite (loadFace @0x3e004
  // reloads it: SP struct +0x40 cell back to 0) — `enter` tags that load.
  this.faceEnterGen = (this.faceEnterGen | 0) + 1;
  const enter = this.faceEnterGen;
  const newFace = () => ({ face: faceId, motion, motionCur: motion, side: 0, slide: 2, name, flag: 0, enter });
  let [A, B] = slots;
  if (A === null) {
    A = newFace();
    this.textDsc = 2;
  } else if (B === null) {
    if (A.face === faceId) {
      A = { ...A, motion, motionCur: motion, name };
    } else {
      B = { ...A, flag: 1 };
      A = { ...newFace(), side: 1 };
    }
  } else if (A.face === faceId) {
    A = { ...A, motion, motionCur: motion };
  } else if (B.face === faceId) {
    const oldA = A;
    A = { ...B, motion, motionCur: motion, flag: 2, name };
    B = { ...oldA, flag: 1 };
  } else {
    B = { ...A };
    A = { ...newFace(), side: B.side === 0 ? 1 : 0 };
  }
  this.faceSlots = [A, B];
  this.textFaceByte = A.name;
  return A;
}

/*
 * One frame of the op39 face draw (EventMgr_drawText @0x3cd98-0x3d04c,
 * only while +0xac != 0xff and the opcode is 39, @0x3cc2c-0x3cc44), with
 * the face-slot byte writes it makes. Slot A first:
 *  - talking motion (@0x3d0c8-0x3d0f4): A.face == +0xac (s8 op0 % 100)
 *    and the page is typing (+0x88 < +0x8c) and not paused → motionCur =
 *    motion; else an odd motionCur becomes motion+1 (@0x3cdc0/@0x3d0f8);
 *  - draw action motionCur (+11 on the left side, @0x3ce10) at
 *    (CX ± 5*slide, faceY + 3*slide) (@0x3ce14-0x3ce2c);
 *  - flag != 0 → flag = -1 (@0x3ce84); flag 0 while sliding → the action
 *    0/11 overlay (@0x3d050-0x3d0a8); flag 0 at rest → flag = -1;
 *  - odd motionCur or odd MainFrame → cell+1 and slide-1 (@0x3ce90-0x3ceec).
 * Then slot B (@0x3cef0-0x3d04c): action = motion rounded up to even
 * (+11 left), the 0/11 overlay always, odd MainFrame → cell+1 and
 * slide+1 while <= 1 (@0x3d00c-0x3d048).
 * Returns the ordered draw list [{slot, face, action, dx, dy, overlay,
 * cellStep}] — dx/dy relative to (+0xc0 = CX, faceY = CY).
 */
/** @param {any} [opts] @returns {any}
 * @this {any}
 */
export function faceFrameImpl({ speaking = false, frameOdd = false } = {}) {
  const [A, B] = this.faceSlots ?? [null, null];
  const draws = [];
  const drawA = rop2FaceFrameSlotA(A, speaking, frameOdd);
  if (drawA) draws.push(drawA);
  const drawB = rop2FaceFrameSlotB(B, frameOdd);
  if (drawB) draws.push(drawB);
  return draws;
}


/*
 * Post-drain: op21's park-and-dispatch resumption point (the native
 * `EventMgr_tickEvent @0x3fa58` `checkAndDoEvent(-1, (u8)operand)` that runs
 * AFTER `initTemp @0x3bcbc` discarded the parked tail). `postDrain` fires
 * exactly once the interpreter has drained (base pump: `wait === null &&
 * funcQueue empty`), so by the time the latch is seen the running chunk is
 * gone — dispatchEvent can run WITHOUT the `event busy` throw that an inline
 * call from execute() would hit (vm.js:1044). `endEventToIdle()` is
 * `EventMgr_initTemp` (stop script, clear funcQueue / dialogue / skipping);
 * the base `dispatchEvent` already returns false on a missing chunk (vm.js
 * 1048-1050), matching `0x3fa60 beq 0x3fadc`. Everything else (the status
 * latch recheck, op46's deferred `pendingMapId` load, plain idle) stays the
 * base behaviour — delegated via super.postDrain().
 */
/** @param {any} [idleDrain] @returns {any}
 * @this {any}
 */
export function postDrainImpl(idleDrain = false) {
  if (this.pendingEventDispatch !== null) {
    const eventId = this.pendingEventDispatch;
    this.pendingEventDispatch = null;
    this.endEventToIdle(); // initTemp: stop script, clear queue/dialogue/skipping
    if (this.dispatchEvent(ROP2_TRIGGER_ENTRY, eventId)) { // checkAndDoEvent(-1, operand)
      this.op21HandoffFrame = true; // S01-V01: outer tickEvent @0x3fa64 returns 0
    }
    return;
  }
  if (this.pendingMapId !== null && !this.game.statusChanged) {
    // [S01-07] op46's deferred `_mapToLoad` load, read at FULL drain only.
    // `tickEvent @0x3faa0-0x3fab8` reads `_mapToLoad >= 0` into
    // `LoadFrame_setLoadWhat(4)` (or 5 if ev45a != 0), ends the old event,
    // and installs the loader frame (wait: 'loader').
    // Frame 1 installs LoadFrame (wait: 'loader');
    // Frame 2 LoadFrame_Process @0x5b6f8 loads the destination map / main menu.
    const target = this.pendingMapId;
    this.pendingMapId = null;
    this.endEventToIdle();
    const loadWhat = (this.ev45a | 0) !== 0 ? 5 : 4;
    this.ev45a = 0;
    this.wait = 'loader';
    this.pendingLoader = { kind: loadWhat, targetMapId: target, originMapId: this.mapId };
    this.effects.push({ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...this.pendingLoader });
    return;
  }
  this.core.postDrain(idleDrain);
  // [S01-07] op24 return to main menu (loadWhat 5) without pending map.
  // Frame 1 installs LoadFrame 5; Frame 2 Finalize calls MenuFrame_OnMsgOpen.
  if ((this.ev45a | 0) !== 0 && this.pendingMapId === null
    && this.wait === null && this.funcQueue.length === 0) {
    this.ev45a = 0;
    this.wait = 'loader';
    this.pendingLoader = { kind: 5, targetMapId: null, originMapId: this.mapId };
    this.effects.push({ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...this.pendingLoader });
  }
}

/* RoP2's hotspot trigger is `EventMgr_OnEventMsgOkKey @0x3f9e8 mov r0,#2`
 *  — NOT RoP1's inspect trigger 1. */
/** @param {any} eventId @returns {any}
 * @this {any}
 */
export function inspectImpl(eventId) {
  return this.dispatchEvent(this.gamePack?.triggers?.ok ?? 2, eventId);
}

// ---- op64/65 select answer countdown (_eventManager+0x398..0x3b0 STimer) ----
