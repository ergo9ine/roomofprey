// @ts-check
/** Pack 2 VM opcode handlers (part A). */

import { mapNpcSwitchSlot, NPC_ROWS_PER_MAP } from '../../domain/saves.js';
import { setSwitchPassChar, setSwitchDoor, mapDoorSwitchBase, doorIndexMod100, CHAR_ROSTER_IDS, setSwitchNpcRow, DOOR_BANK_CAPACITY as DOOR_SWITCH_BITS } from '../../domain/state.js';
import { cursorIsMoving, mapSetEvtDirectCamera, mapSetEvtSmoothCamera, mapSetZoomIn, mapSetZoomOut, mapSetFlashLight, mapSetFlashLightZoom, cursorMoveDirectX, cursorMoveDirectY, cursorSetNextMove, cursorMoveCenter } from '../../domain/camera.js';
import { loadRoP2Sky, freeRoP2Sky, stepRoP2Sky } from '../../domain/sky.js';
import { toSigned8, toSigned16, removeItemRoP2, mapBackImgIdxOf } from './shared.js';

/** Opcode handlers for execute: module-private dispatch keyed by the
 *  78-opcode route table. Each handler receives (session, ctx) and
 *  returns the native arm result (1 continue / 0 yield). Opcodes
 *  outside the table take the default arm in execute. */
/** @param {any} s @param {any} ctx @returns {any} */
export function execOp0(s, ctx) {
  // opcodes 0
  const {operands} = ctx;
  const g = s.game;
  // ---- always continue, record the native side effect ----
  // [vm-parity] ops 0-4/6-8 are NOT continue ops: every arm ends `b
  // #0x3eb4c` (@0x3eee8 op0, @0x3eec4 ops 1/2/3/7/8, @0x3eeb8 op4,
  // @0x3ee88 op6) — the skip-byte epilogue returns 0 while not skipping.
  // tickMovie then parks ops 0-4/6 on the Map_isEffOn arm @0x3dfe4 and
  // ops 7/8 on Cursor_isCursorMoving @0x3df84. The MOVES themselves are
  // camera2.js: EventMgr_setMovePos @0x3b23c decodes x = UM_ByteToInt16
  // (op0,op1), y = (op2,op3), speed = s8 [ev+0x12] (ops 2/3/8 only,
  // @0x3b2ac-0x3b2c0) and branches op1 → Map_setEvtDirectCamera @0x3b328,
  // op2 → Map_setEvtSmoothCamera @0x3b348, op3 → Map_setZoomIn @0x3b368,
  // op7 → Cursor_moveDirectX + Cursor_moveDirectY @0x3b374/@0x3b384,
  // op8 → Cursor_setNextMove(1, …) @0x3b310; op4 → Map_setZoomOut(s8 op0)
  // @0x3eeb4; op6 → Map_setFlashLightZoom(s8 op0 == 1, s8(s8 op1 % 100))
  // @0x3ee84.
  // Map_setFocusObject(kind u8, index s8 — `ldrsb r1,[+0xf]` @0x3eedc)
  // UNMODELLED MOVE (corpus-absent, tests/rop2-zeros): the focus point
  // is Objects_getEvtObjCol/Objects_getAniObjXY (@0x5e4d4/@0x5e5b0);
  // the arm still parks on Map_isEffOn (nothing armed → one frame).
  g.focus = { kind: operands[0], index: operands[1] };
  s.effects.push({ type: 'focus', mapId: s.mapId, kind: operands[0], index: operands[1] });
  if (s.skipping) return 1;
  return s._parkCameraArm();
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp1_2_3_7_8(s, ctx) {
  // opcodes 1, 2, 3, 7, 8
  const {op, operands} = ctx;
  // EventMgr_setMovePos
  s.effects.push({ type: 'movePos', mapId: s.mapId, opcode: op, operands });
  const camCtx = s._camCtx();
  const x = toSigned16(operands[0], operands[1]);
  const y = toSigned16(operands[2], operands[3]);
  if (op === 1) mapSetEvtDirectCamera(camCtx, x, y);
  else if (op === 2) mapSetEvtSmoothCamera(camCtx, x, y, toSigned8(operands[4]));
  else if (op === 3) mapSetZoomIn(camCtx, x, y, toSigned8(operands[4]));
  else if (op === 7) { cursorMoveDirectX(camCtx, x); cursorMoveDirectY(camCtx, y); }
  else cursorSetNextMove(camCtx, 1, x, y, toSigned8(operands[4]));
  if (s.skipping) return 1;
  if (op === 7 || op === 8) {
    // Cursor_isCursorMoving arm: op7 never raises [cursor+0x1f], so
    // the next frame is not busy (a one-frame park); op8 walks.
    if (!cursorIsMoving(s.cursorBlock)) {
      s.wait = 'yield';
      return 0;
    }
    return s._parkCursorArm();
  }
  return s._parkCameraArm();
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp4_6(s, ctx) {
  // opcodes 4, 6
  const {op, operands} = ctx;
  // Map_setZoomOut
  // Map_setFlashLightZoom
  s.effects.push({ type: 'zoom', mapId: s.mapId, opcode: op, operands });
  if (op === 4) mapSetZoomOut(s._camCtx(), toSigned8(operands[0]));
  else mapSetFlashLightZoom(s._camCtx(), toSigned8(operands[0]) === 1 ? 1 : 0, toSigned8(toSigned8(operands[1]) % 100));
  if (s.skipping) return 1;
  return s._parkCameraArm();
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp5_66_67(s, ctx) {
  // opcodes 5, 66, 67
  const {op, operands} = ctx;
  const g = s.game;
  // EventMgr_setParam1 (non-timer subcases)
  // op5 = case 5 @0x3b14c: Map_setFlashLight(byte == 1) @0x5ce64.
  if (op === 5) mapSetFlashLight(s._camCtx(), (operands[0] & 0xff) === 1 ? 1 : 0);
  g.param1 = operands[0]; // native strb r0,[r3,#0xe] BEFORE the branch (@0x3b0d8)
  // Ops 66/67 ARE the audio branch (BGM @0x3b0e4 / SFX @0x3b0ec): the
  // opcode rides the effect so the audio drain feeds the reducer the
  // exact event (op 5 keeps the bare shape - Map_setFlashLight).
  s.effects.push(op === 5
    ? { type: 'param1', mapId: s.mapId, value: operands[0] }
    : { type: 'param1', mapId: s.mapId, opcode: op, value: operands[0] });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp28(s, ctx) {
  // opcodes 28
  const {operands} = ctx;
  const g = s.game;
  // EventMgr_setParam1 case 0x1C @0x3b124 — the CHAPTER TIMER.
  // Native stores the byte to _eventManager+0xe (the port's param1) and
  // THEN acts: minutes = s8(op); >0 → GameFrame_TimerOn @0x43174
  // (limit = minutes*60000 ms @0x3b134 `mov r3,#0xea00; add r3,#0x60;
  // mul`, accum 0, TimerPause(0) = running, HUD loaded);
  // <=0 → GameFrame_TimerOff @0x43224 — but TimerOff is a NO-OP when the
  // HUD image was never loaded (the G+0x44 early return @0x4322c), so an
  // op28[0] on a fresh session changes NOTHING.
  const minutes = toSigned8(operands[0]);
  const t = g.timer2;
  g.param1 = operands[0]; // native strb r0,[r3,#0xe] BEFORE the branch
  if (minutes > 0) {
    s._timerExpiryPaint = null; // ME-3: a live arm supersedes any pending zero paint
    s._roomTimerPaintRemainMs = null;
    s._roomTimerRenderPrechargedMs = 0;
    s._chapterMidFrameOffsetMs = 0;
    s._timerArmGen = (s._timerArmGen | 0) + 1;
    // GameFrame_TimerOn @0x43174: samples clock at 0x4318c, clears
    // elapsed at 0x4319c, then calls TimerPause(0) @0x431a4. If the timer
    // was paused (G+0x28 == 1), TimerPause takes the resume branch @0x430f4,
    // sampling MC_knlCurrentTime again and overwriting start. If unpaused,
    // TimerPause(0) returns immediately without a second clock read.
    const wasPaused = t.paused === true;
    const initialSample = s._sampleWallClockNow();
    const resumeSample = wasPaused ? s._sampleWallClockNow() : null;
    s._lastCallClockAnchors.chapterAt = wasPaused ? resumeSample : initialSample;
    t.limitMs = minutes * 60000;
    t.elapsedMs = 0;
    t.paused = false; // TimerOn tail: TimerPause(0) @0x431a0
    t.loaded = true;
    g.timer = { minutes, running: true };
    s.effects.push({ type: 'timer', mapId: s.mapId, minutes, running: true, limitMs: t.limitMs });
  } else if (t.loaded) {
    s._timerOffRoP2();
    s.effects.push({ type: 'timer', mapId: s.mapId, minutes: 0, running: false, limitMs: 0 });
  } else {
    s.effects.push({ type: 'param1', mapId: s.mapId, value: operands[0], timerNoop: true });
  }
  return 1;
}

/** @param {any} s @param {any} _ctx @returns {any} */
export function execOp9(s, _ctx) {
  // opcodes 9
  // Cursor_moveCenter(0) @0x3ee28 (`mov r0,#0`: no inside test)
  cursorMoveCenter(s._camCtx(), 0);
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp10(s, ctx) {
  // opcodes 10
  const {operands} = ctx;
  const g = s.game;
  // EventMgr_onFunctions case 10 @0x3ee08: Token_get(1);
         // `ldrsb r3,[+0xe]; str r3,[struct+4]` — an s8 store into the
         // event struct's +4 word (never a scene identity; the real
         // scene transition is op46 @0x3f084 `_mapToLoad`, G1 closed).
         // The body ends `b #0x3eb4c` (@0x3ee24): the epilogue
         // `ldrb r0,[em,#0x17]; subs; movne r0,#1` (@0x3eb4c-@0x3eb58)
         // returns 0 while the skip byte is clear, 1 while skipping.
   // [vm-parity] The [struct+4] word IS the script DELAY counter, not a
   // one-frame latch: `EventMgr_tickMovie` case 10 @0x3df9c-0x3dfb4
   // (`ldr r2,[ev,#4]; sub r2,#1; str r2,[ev,#4]; cmp r2,#0; bgt busy`)
   // decrements it once per event frame and holds the script while it
   // stays > 0 — op10[N] resumes on the N-th frame (N <= 0: the next
   // frame), exactly the base 'delay' wait. The OK key zeroes it
   // (`EventMgr_KeyPressed @0x3d3f8-0x3d410`: not talk/popup, [ev+4] >
   // 0 → `str #0,[ev,#4]` = the base cutDelay), movieSkip case 10
   // @0x3b5f8 zeroes it under skip (base tickSkipping 'delay'), and
   // initTemp @0x3bcf0 re-arms it to -1 at event end. Corpus operands
   // are frame counts {1,2,5,10,15,20,25,30,35,40,45,50,55} (3567
   // sites), so the old one-frame yield ran every cutscene pause up to
   // 54 frames short.
   g.pendingMap = toSigned8(operands[0]);
   s.effects.push({ type: 'storeInterp4', mapId: s.mapId, value: g.pendingMap });
   if (s.skipping) return 1;
   s.delayTicks = g.pendingMap;
   s.wait = 'delay';
   return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp11_12_13_14(s, ctx) {
  // opcodes 11, 12, 13, 14
  const {op, operands} = ctx;
  // EventMgr_setEffectImage @0x3e8b0
  // (sub-dispatch r3 = opcode - 11, `cmp #3` @0x3e8c4 / @0x3edf4):
  // op11 freeAllSpr (@0x3e9ac), op12 changeMotEvtSpr (@0x3e97c),
  // op13 stopSkip + loadEvtSpr (@0x3e8e0), op14 loadEvtSpr x2 (@0x3e930).
  // WAIT SHAPE: every arm lands in the dispatch epilogue as 0 while not
  // skipping (even op13(c==0)/op14's return-1 takes the bne @0x3eb4c
  // skip-state arm = 0) — a one-frame yield, then tickMovie index
  // 11..14 clears ev[8] and the script resumes (@0x3deb0). No block.
  // STOP-SKIP PROOF: the ONLY stopSkip on this path is op13's (@0x3e8e8);
  // op11/12/14 never clear the flag (@0x3e8b0..0x3e9c0 read end to end).
  if (op === 11) s.freeAllEvtSpr();
  else if (op === 12) s.changeMotEvtSpr(operands[0], operands[1], operands[2]);
  else if (op === 13) {
    s.skipping = false;
    s.loadEvtSpr(operands[0], operands[1], operands[2], operands[3]);
    if (toSigned8(operands[2]) === 0) s.evtSprFlag = 1; // @0x3e918-0x3e978
  } else {
    s.loadEvtSpr(operands[0], operands[1], operands[2], operands[3]);
    s.loadEvtSpr(operands[4], operands[5], operands[6], operands[7]);
    s.evtSprFlag = 1; // @0x3e970
  }
  s.effects.push({ type: 'effectImage', mapId: s.mapId, opcode: op, operands });
  // EventMgr_setEffectImage @0x3e970 returns 1 for op14.
  // onFunctions @0x3edf4 routes to skip epilogue @0x3eb4c (returns 1 when skipping, 0 when not skipping).
  if (op === 14 && s.skipping) return 1;
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp16(s, ctx) {
  // opcodes 16
  const {operands} = ctx;
  const g = s.game;
  // GameData_setHeroChar(id = arg % 100) @0x3ed54 → @0x400e0:
            // `strb r0,[_iCurPlayerIdx]; b GameData_initUseChar @0x40090`
            // — the hero write ALWAYS tail-mirrors the item-use actor
            // (_useData+3 := _iCurPlayerIdx), so switching the POV char
            // switches who an item-use is performed as.
  // [round-2 item 6] `ldrsb [+0xe]` @0x3ed68, C-truncating %100
  // (@0x3ed6c-0x3ed84), `lsl/asr #0x18` then `strb`: the stored byte
  // is u8(s8(op) % 100) — operand 200 (s8 -56) stores 200, not 0.
  g.heroChar = (toSigned8(operands[0]) % 100) & 0xff;
  g.useDataChar = g.heroChar;
  s.effects.push({ type: 'heroChar', mapId: s.mapId, id: g.heroChar, useDataChar: g.useDataChar });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp17(s, ctx) {
  // opcodes 17
  const {operands} = ctx;
  const g = s.game;
  // KeywordMenu_changeListStaus
  // [vm-parity] @0x3ed08-0x3ed48: Token_get(2); idx = s8(s8(op0) % 100)
  // (C-truncating 0x51eb851f magic, `lsl/asr #0x18`), val = s8(op1);
  // `bl KeywordMenu_changeListStaus @0x58cec` = `strb r1,[r2,r0]` into
  // `_iKeywordAccessStatus @0xa2c90` (4 bytes; saved by
  // GameData_SaveGame, read by KeywordMenu_drawBg/_KeyPressed/
  // _KeyPressedInTab — the notebook tab gate). The old port only
  // journalled the op, so the notebook access bytes never changed.
  // Corpus: 19 sites, idx 0..2, val 0..2. A bank not yet seeded takes
  // the native new-run value {0,0,0,2} (GameData_initSwitch @0x4094c).
  const idx = doorIndexMod100(toSigned8(operands[0]));
  const value = operands[1] & 0xff; // strb of the s8
  if (!Array.isArray(g.keywordAccessStatus) || g.keywordAccessStatus.length !== 4) {
    g.keywordAccessStatus = [0, 0, 0, 2];
  }
  if (idx >= 0 && idx < 4) g.keywordAccessStatus[idx] = value; // beyond the 4-byte bank: unaddressable
  s.effects.push({ type: 'keywordMenu', mapId: s.mapId, operands, index: idx, value });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp18(s, ctx) {
  // opcodes 18
  const {op, operands} = ctx;
  const g = s.game;
  // MAP DRAW-EFFECT ON @0x3ecc0: `strb #1,[r4,#0x3b1]` raises the
            // per-frame map-effect draw latch; Token_get(1); the arm test
            // is UNSIGNED — `ldrb r3,[+0xe]; lsl #0x18; cmp #0x11000000;
            // bgt @0x3f0b0` — for (u8)op <= 0x11 it arms `mov r1,#0xff;
            // strh r1,[+0x3b2]` = halfword 0x00ff (the reader ldrsh's it
            // back as +255, NOT -1; F4 verifier correction) + `strb op,
            // [+0x3b4]` (kind byte). The > 0x11 arm @0x3f0b0 stores
            // param = min(s8(op), 100) at +0x3b2 and kind 0 at +0x3b4.
            // Continues with `mov r0,r5` @0x3ed00 (never yields). The
            // ONLY reader of +0x3b1 is `EventMgr_Render @0x3fbbc` →
            // `Map_EffdrawMap((s8)[+0x3b4], (s16)[+0x3b2])` (guards:
            // [camera+0x2d] covered/blind or [camera+0x3b] deleted →
            // no draw; marshals blend=kind, alpha=param&0xff through
            // GM_DrawEffectClip @0x4bcc0 — DM frame blend@#0x2c /
            // alpha@#0x30, sweep-room-paint §1.2 — so corpus kind 17 +
            // alpha 255 is the opaque 565-INVERT map redraw; the room
            // painter consumes this via paintMapDrawEffect). Corpus:
            // all 5 op18 operands are exactly 17 — NOT a minigame slot.
  const raw = operands[0] & 0xff;
  let kind;
  let param;
  if (raw <= 0x11) { kind = toSigned8(raw); param = 0x00ff; }
  else { param = Math.min(toSigned8(raw), 100); kind = 0; }
  g.mapDrawEffect = { on: true, kind, param };
  s.effects.push({ type: 'mapDrawEffect', mapId: s.mapId, opcode: op, on: true, kind, param, armed: raw <= 0x11 });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp19(s, ctx) {
  // opcodes 19
  const {op} = ctx;
  const g = s.game;
  // MAP DRAW-EFFECT OFF @0x3ecb0: `strb #0,[r4,#0x3b1]` drops the
            // SAME EventMgr_Render latch — the pair partner of op18, not a
            // generic flag clear. No operand (FUNCTION_WIDTHS_ROP2[19] = 0).
            // F4: the arm continues `b @0x3eb4c` — the epilogue YIELDS one
            // frame while not skipping.
  g.mapDrawEffect = { on: false, kind: 0, param: -1 };
  s.effects.push({ type: 'mapDrawEffect', mapId: s.mapId, opcode: op, on: false });
  if (s.skipping) return 1;
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp22(s, ctx) {
  // opcodes 22
  const {op, operands} = ctx;
  const g = s.game;
  // op22[char id s8] — `EventMgr_onFunctions @0x3ec30`:
            // Token_get(1); id = s8(operand) % 100 (&0xff);
            // `bl GameData_setSwitchPassChar @0x40b90(id, 1)` — writes
            // `_switchPassCharIdx @0xa1460` (2-bit, getSwitch @0x3fec0
            // packing). This bank IS the CharSelMenu roster: the menu
            // opens via `ItemPop_select @0x58910 → CharSelMenu_OnMsgOpen
            // @0x2fef8 → CharMenu_init(0,0) @0x2ff0c → getCountEnableChar
            // mode 0 @0x40b18`, which enumerates char ids 0..8 with
            // getSwitchPassChar(id) != 0. It lives in the run banks
            // (survives map loads; only restart/initSwitch clears it).
  const id = toSigned8(operands[0]) % 100;
  if (id >= 0 && id < CHAR_ROSTER_IDS) setSwitchPassChar(g, id, 1);
  s.effects.push({ type: 'passChar', mapId: s.mapId, opcode: op, charId: id });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp23(s, ctx) {
  // opcodes 23
  const {op, operands} = ctx;
  const g = s.game;
  // op23 — `EventMgr_onFunctions @0x3efd8`: Token_get(1); then
            // `mov r1,#0` @0x3effc + `b 0x3ec58` — a branch into CASE 22's
            // tail, reaching `bl GameData_setSwitchPassChar @0x40b90` with
            // value 0. This is the exact INVERSE of op22 (which passes
            // `mov r1,#1` @0x3ec54): REMOVE char id%100 from the roster.
            // The old `releaseAllFaceData` label was the off-column dump
            // (its "op 29 @0x3f004" is the REAL releaseAllFaceData = case
            // 40). Corpus: 72 sites, operands only 0..8 — op22's
            // CHAR_ROSTER_IDS domain (face data has no operand at all).
  const id = toSigned8(operands[0]) % 100;
  if (id >= 0 && id < CHAR_ROSTER_IDS) setSwitchPassChar(g, id, 0);
  s.effects.push({ type: 'passChar', mapId: s.mapId, opcode: op, charId: id, value: 0 });
  return 1;
}

/** @param {any} s @param {any} _ctx @returns {any} */
export function execOp24(s, _ctx) {
  // opcodes 24
  const g = s.game;
  // SM_ReleaseBgSnd (no game-state write: the audio policy owns _iBgIdx)
  // The same path banks the [_eventManager+0x45a] byte the post-drain
  // `tickEvent @0x3faa0` reads: when non-zero it OVERWRITES the
  // `setLoadWhat(4)` with `setLoadWhat(5)`. Latched here, consumed by
  // postDrain when it drains a pendingMapId (cleared on every map load,
  // which re-inits the event struct).
  s.ev45a = 1;
  if (g?._op70Clock) g._op70Clock.menuReturn = true;
  s.effects.push({ type: 'bgmStop', mapId: s.mapId });
  // [vm-parity] `mov r0,#0` @0x3efd0 → `b 0x3eb5c`: op24 ALWAYS yields
  // (skip or not); tickMovie case 24 is the not-busy arm @0x3deb0, so
  // the script resumes on the next frame.
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp25(s, ctx) {
  // opcodes 25
  const {op, operands} = ctx;
  // freeSkyImg / loadSkyImg (@0x3ef98 dispatch, @0x3efb0 split):
  // operand != 0 → stopSkip + EventMgr_loadSkyImg (@0x3f0d8);
  // operand == 0 → freeSkyImg, NO skip clear.
  // [vm-parity] BOTH arms end `b #0x3eb4c` (@0x3efbc / @0x3f0e0): the
  // epilogue yields while not skipping. tickMovie case 25 @0x3df50
  // then holds while [ev+0x4e0] (sky loaded) and [ev+0x4e1] != 3 —
  // the four-phase EventMgr_drawSkyImg walk (./sky.js), one step per
  // event render frame; this frame's own render draws phase 0.
  s.effects.push({ type: 'skyImg', mapId: s.mapId, opcode: op, load: operands[0] !== 0 });
  if (operands[0] !== 0) {
    s.skipping = false;
    loadRoP2Sky(s.sky, s.skyHoldByte());
    stepRoP2Sky(s.sky);
    s.skyWait = true;
    s.wait = 'screenFx';
    return 0;
  }
  freeRoP2Sky(s.sky);
  if (s.skipping) return 1;
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp26(s, ctx) {
  // opcodes 26
  const {op} = ctx;
  // STAFF ROLL (true-ending credits) — EventMgr_onFunctions
             // case 26 @0x3ef8c: stopSkip + `bl EventMgr_loadStaff
             // @0x3baa4` ONLY, then RETURNS 0 (parks the interpreter).
             // loadStaff arms the busy field `_eventManager[0x4b4] = 1`
             // (0x3bab0; text slot 5 = t/T_S entry 0 @0x3bae0) and the
             // native `EventMgr_tickMovie` case 26 @0x3df10 keeps
             // returning BUSY while `em[0x4b4] != 0`; ONLY
             // `EventMgr_freeStaff @0x3b844` (Text_unloadText(5) +
             // `em[0x4b4] = 0` @0x3b850/0x3b864) releases it — the twin
             // of gameover's slot/0x503/0xFF contract, at RoP2's OWN
             // addresses (RoP3's 0x5c9/0x46120/0x49d48 do NOT carry
             // over). Modelled as wait='credits' (the base tick machine
             // already parks it: vm.js tickNormal/tickSkipping hold the
             // terminal handoff); ONLY resolveCredits() releases it,
             // never a frame yield. Every key/touch while parked is the
             // host's one-frame 15px impulse (`EventMgr_keyStaff
             // @0x395e8`: step := 15, drawStaff resets to 3).
  s.skipping = false;
  s.effects.push({ type: 'staffRoll', mapId: s.mapId, opcode: op });
  s.pendingRequest = { type: 'credits' };
  s.wait = 'credits';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp27(s, ctx) {
  // opcodes 27
  const {operands} = ctx;
  const g = s.game;
  // GameData_setTeamIdx @0x40100 — [round-2 item 6] the arm
  // @0x3ef58-0x3ef80 is op16's: `ldrsb`, C %100, `strb` of the s8.
  g.teamIdx = (toSigned8(operands[0]) % 100) & 0xff;
  s.effects.push({ type: 'teamIdx', mapId: s.mapId, id: g.teamIdx });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp29(s, ctx) {
  // opcodes 29
  const {operands} = ctx;
  const g = s.game;
  // EventMgr_onFunctions case 0x1D @0x3ef08 — the TICK ALARM.
  // Token_get(2): param1 → _iTimerTickTime @0xa132c (MINUTES remaining
  // threshold, s8), param2 → _iTimerTickEvtNum @0xa133c (condition chunk
  // to dispatch when it fires). Written UNCONDITIONALLY (no gating on
  // whether the timer is running). The drawTimer room path (@0x45744,
  // arg 0 only — never mid-minigame) fires it once: remain <=
  // minutes*60000 → disarm both bytes, TimerPause(1), then
  // checkAndDoEvent(255, eventId). See pollTimer().
  const t = g.timer2;
  t.tickAlarmMinutes = toSigned8(operands[0]);
  t.tickAlarmEventId = operands[1] & 0xff;
  s.effects.push({
    type: 'globals', mapId: s.mapId,
    tickAlarmMinutes: t.tickAlarmMinutes, tickAlarmEventId: t.tickAlarmEventId,
  });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp30(s, ctx) {
  // opcodes 30
  const {op, operands} = ctx;
  const g = s.game;
  // EventMgr_setItemScript(op 0x1e) @0x3b050: removeItem(s8
           // type, >199 ignored) + Cursor_setItemCursor(-1, 0) @0x3b078
           // (r0 = mvn(-1), r1 = 0) — the -1 type DISARMS: the cursor
           // mode byte [cursor,#0x12] drops to 0 (the guard clears it
           // for type == -1; nothing stays armed) — then
           // GameData_initUseData @0x41fd0 resets the tuple.
  if (operands[0] <= 199) removeItemRoP2(g, operands[0]);
  s.setItemCursor(-1, 0);
  g.useData = [-1, -1, -1];
  // initUseData @0x42018 re-homes the ACTOR too: _useData+3 := hero.
  g.useDataChar = Number.isInteger(g.heroChar) ? g.heroChar : 0;
  s.effects.push({ type: 'itemScript', mapId: s.mapId, opcode: op, operands });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp31(s, ctx) {
  // opcodes 31
  const {operands} = ctx;
  const g = s.game;
  return s._execOp31Acquire(g, operands[0]);
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp32(s, ctx) {
  // opcodes 32
  const {entry, operands} = ctx;
  const g = s.game;
  return s._execOp32Acquire(g, operands[0], entry);
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp34(s, ctx) {
  // opcodes 34
  const {entry, ins, op, operands} = ctx;
  const g = s.game;
  // EventMgr_setObjScript op34 → DOOR STATE @0x3af10 (jump
            // table base 0x3ae30, cross-checked against
            // FUNCTION_WIDTHS_ROP2[34] = 2): 2 signed operand bytes.
            // op[0] = door index, s8, effective %100 with C-truncation
            // (@0x3af38 magic 0x51EB851F); op[1] = state SELECTOR decoded
            // by `rsbs r1,r1,#1 / movlo r1,#0` = (op[1] === 0) ? 1 : 0
            // (NOT the raw byte). Two writes with the same (index,state):
            // Objects_setDoorState @0x6e3a8 (record +0x0A, tail-calls
            // Cursor_checkObject — a state change re-latches the
            // hotspot; state does NOT gate door hittability in RoP2, it
            // only picks the foot cursor) AND the persistent save bit
            // ((m>49?m-50:m)*10 + index) in _switchDoor (@0x3afa0).
  const index = doorIndexMod100(toSigned8(operands[0]));
  const state = toSigned8(operands[1]) === 0 ? 1 : 0;
  let door = null;
  if (index >= 0) {
    door = s.doorSlot(index, { chunkId: entry.id, offset: ins.offset, opcode: 34 });
    door.state = state;
  }
  // The bank write passes `and r5,r5,#0xff` (@0x3af8c: the u8 of the
  // %100 index) and m = s8 Map_getMapBackImgIdx (@0x3af84) — the ROOM
  // id, not the catalog imageId (mapBackImgIdxOf).
  const m = mapBackImgIdxOf(s.mapsById.get(s.mapId));
  if (Number.isInteger(m)) {
    const bit = mapDoorSwitchBase(m) + (index & 0xff);
    if (bit >= 0 && bit < DOOR_SWITCH_BITS) setSwitchDoor(g, bit, state);
  }
  s.effects.push({ type: 'objScript', mapId: s.mapId, opcode: op, operands, doorIndex: index, doorState: state });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp33(s, ctx) {
  // opcodes 33
  const {op, operands} = ctx;
  const g = s.game;
  // EventMgr_setObjScript @0x3f01c -> @0x3ae40 ->
            // Objects_setMotion @0x6d2b4: kind u8 [0xe], index s8 [0xf],
            // action s8 [0x10] -> desc[0x17], hold s8 [0x11] -> [0x19]
            // (+ [0x1a] := 0); kinds 1/3 only, else return @0x6d2d0.
            // The kind-3 action is the SP_getColX/Y/W/H @0x719e0
            // collision frame the Cursor_checkObject @0x306fc ani phase
            // hit-tests - every sprite pickup consumes its hotspot this
            // way (op33[3,idx,deadAction,0] with an empty
            // collision[action] box). Recorded in game.spriteMotions
            // (RAM: base enterMap clears it, loader default 0) and
            // banked into the raw _switchNPC rows (below). The live
            // desc bytes for the room walk (action + hold + generation)
            // land in game.objMotion for kinds 1 AND 3 (kind 1 is never
            // hit-tested, but Map_drawMap draws its scripted action).
  if (operands.length >= 3) { // always 4 natively (`mov r2,#4` @0x3ae48); defensive only
    const kind = operands[0] & 0xff; // ldrb [0xe]
    const index = toSigned8(operands[1]); // ldrsb [0xf]
    const action = toSigned8(operands[2]); // ldrsb [0x10] -> [0x17]
    // `ldrsb r3,[r4,#0x11]` @0x3ae58 (hold) -> [0x19]: 0 = play once
    // then freeze, 1 = loop (the width table guarantees the 4th byte;
    // a short read falls back to the loader hold, 1 = loop).
    const hold = operands.length >= 4 ? toSigned8(operands[3]) : 1;
    if (kind === 3 && index >= 0) g.spriteMotions[index] = action;
    // Kinds 1/3 only — any other kind returns at @0x6d2d0 unwritten.
    if ((kind === 1 || kind === 3) && index >= 0) s._objSetMotion2(kind, index, action, hold);
    // D1 WRITER: the op33 kind-3 site (`ldrsb [+0xe]; cmp #3` @0x3ae6c)
    // tails `GameData_setSwitchNpc(u8 [0xf], s8 [0x10], s8
    // Map_getMapBackImgIdx)` (@0x3afa4-0x3afc8): row = the ROOM's
    // backdrop slot × 20 + the u8 index, value = the action byte
    // unmasked. [round-2 item 3] The raw bank IS the live store, so
    // every scene drawn on that room shares the row — the native keying
    // (the old per-scene container could not alias them).
    if (kind === 3) {
      const m = mapBackImgIdxOf(s.mapsById.get(s.mapId));
      if (Number.isInteger(m)) {
        const row = mapNpcSwitchSlot(m & 0xff) * NPC_ROWS_PER_MAP + (operands[1] & 0xff);
        setSwitchNpcRow(g, ((row << 16) >> 16), action & 0xff); // s16 row @0x40490
      }
    }
  }
  s.effects.push({ type: 'objScript', mapId: s.mapId, opcode: op, operands });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp35_36(s, ctx) {
  // opcodes 35, 36
  const {op, operands} = ctx;
  // EventMgr_setObjScript (moveXY / show)
  // op36 → Objects_setShow(kind u8 [0xe], index s8 [0xf], [0x10]==1)
  // (@0x3ae14/@0x3aea0): the +0xa byte the painter's draw gate reads.
  if (op === 36 && operands.length >= 3) {
    const kind = operands[0] & 0xff;
    const index = toSigned8(operands[1]);
    const enabled = (operands[2] & 0xff) === 1 ? 1 : 0;
    s.objShow.set(`${kind}:${index}`, enabled);
    if (kind === 4 && index >= 0 && index < s.game.zones.length) {
      s.game.zones[index].enabled = enabled === 1;
    }
  }
  s.effects.push({ type: 'objScript', mapId: s.mapId, opcode: op, operands });
  return 1;
}
