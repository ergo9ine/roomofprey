// @ts-check
/** Pack 2 VM opcode handlers (part C). */
import {
  getSwitchChar,
  setSwitchChar,
  setSwitchEvent,
  getSwitchKeyword,
  setSwitchKeyword,
} from '../../../../platform/classic/state.js';
import {
  setSwitchSelect,
  setSwitchSitu,
  getSwitchProfile,
  setSwitchProfile,
  getSwitchListUpChar,
  setSwitchListUpChar,
  setEachMapSitu,
} from '../../domain/state.js';
import {
  toSigned8,
  toSigned16,
  ROP2_TRIGGER_ENTRY,
} from './shared.js';

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp56(s, ctx) {
  // opcodes 56
  const {operands} = ctx;
  // EventMgr_onFunctions @0x3ead0 → @0x3eb28: Token_get(1);
            // op[0]==1 → stopSkip + EventMgr_loadFocusLine (@0x3f0e4);
            // else EventMgr_freeFocusLine (@0x3eb48). NO switch write
            // (the situ store is op77 @0x3eb64 — the route comment's
            // "+setSwitchSitu" was a misread; corpus op56 args are 0/1).
            // F4: BOTH paths land in the @0x3eb4c epilogue — the ==1
            // path with skip freshly cleared — so op56 yields one frame
            // while not skipping on both arms (verifier correction).
  if (operands[0] === 1) {
    s.skipping = false; // EventMgr_stopSkip @0x3f0e4
    s.loadFocusLine(); // EventMgr_loadFocusLine @0x3f0e8
  } else {
    s.freeFocusLine(); // EventMgr_freeFocusLine @0x3eb48
  }
  s.effects.push({ type: 'focusLine', mapId: s.mapId, load: operands[0] === 1 });
  if (s.skipping) return 1;
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp68_69(s, ctx) {
  // opcodes 68, 69
  const {op, operands} = ctx;
  const g = s.game;
  // ---- switch setters (EventMgr_setSwitch subtypes; apply + continue) ----
  // EventMgr_setSwitch CHAR branch @0x3a908 (ops
            // 0x44/0x45): reads the CURRENT 2-bit row; if
            // s8(value) === current the WHOLE op returns immediately —
            // NO bank write and NO listUpChar mirror (the old port
            // wrote unconditionally). Otherwise setSwitchChar (which
            // mirrors a written 1 into _switchListUpChar when that row
            // is not already 1). POPUP only for op68 AND written value
            // EXACTLY 1: stopSkip + setEvtPopup(1, charId, -1) + sfx.
            // op69 applies the same change guard but never pops.
  const id = toSigned8(operands[0]);
  const value = toSigned8(operands[1]);
  const cur = id >= 0 ? getSwitchChar(g, id) : -1;
  if (id >= 0 && value !== cur) {
    setSwitchChar(g, id, value & 3);
    if (value === 1 && getSwitchListUpChar(g, id) !== 1) setSwitchListUpChar(g, id, 1);
    s.effects.push({ type: 'charReg', mapId: s.mapId, row: id, value });
    if (op === 68 && value === 1) {
      return s._openRoP2Popup(1, { characterRow: id }, { arg: -1 });
    }
  }
  return s._setSwitchReturn(op);
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp71(s, ctx) {
  // opcodes 71
  const {operands} = ctx;
  const g = s.game;
  // event switch [id u16][value s8] — GameData_setSwitchEvent
            // @0x41c14, whose tail @0x41c90 fires the persisted
            // minigame-answer generators exactly when bit 50 latches.
  const id = toSigned16(operands[0], operands[1]);
  const value = toSigned8(operands[2]);
  if (id >= 0) {
    setSwitchEvent(g, id, value);
    if (id === (s.gamePack?.minigames?.answerEventBit ?? 50) && value === 1) {
      s.ensureRop2Answers();
    }
  }
  s.effects.push({ type: 'eventBit', mapId: s.mapId, eventId: id, value, set: value === 1 });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp72_73(s, ctx) {
  // opcodes 72, 73
  const {op, operands} = ctx;
  const g = s.game;
  // EventMgr_setSwitch KEYWORD branch @0x3a8b4+@0x3aa00
            // (ops 0x48/0x49): GUARD 1 — a current row of 2/3 (acquired,
            // possibly read) makes the ENTIRE op a no-op (@0x3a8c8
            // `cmp r0,#0x1000000 / ble`, i.e. cur <= 1 proceeds); the
            // old port wrote anyway and could corrupt a read (3) keyword
            // back to 2. GUARD 2 — s8(value) === current → no write.
            // POPUP only for op72 AND written value EXACTLY 2:
            // stopSkip + setEvtPopup(2, keywordId, -1) + sfx. op73 never
            // pops.
  const id = operands[0] & 0xff; // @0x3a8b8 `ldrb` — UNSIGNED row (0..167)
  const value = toSigned8(operands[1]);
  if (id <= 167) {
    const cur = getSwitchKeyword(g, id);
    if (cur <= 1 && value !== cur) {
      setSwitchKeyword(g, id, value);
      s.effects.push({ type: 'keyword', mapId: s.mapId, id, value });
      if (op === 72 && value === 2) {
        return s._openRoP2Popup(2, { keywordId: id }, { arg: -1 });
      }
    }
  }
  return s._setSwitchReturn(op);
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp74_75(s, ctx) {
  // opcodes 74, 75
  const {op, operands} = ctx;
  const g = s.game;
  // EventMgr_setSwitch PROFILE branch @0x3a9c4 (ops
            // 0x4a/0x4b, ONE operand — no value byte). GUARD: current
            // row > 1 → the whole op is a no-op. Otherwise it writes
            // the hard-coded CONSTANT 2 (`mov r1,#2` @0x3a9e0 — the old
            // port wrote 1, so with the popup live a repeated op74
            // would re-fire forever: 1 <= 1 passes the guard). POPUP for
            // op74: stopSkip + setEvtPopup(3, profileId, -1) + sfx;
            // op75 writes 2 silently.
  const id = toSigned8(operands[0]);
  if (id >= 0 && getSwitchProfile(g, id) <= 1) {
    setSwitchProfile(g, id, 2);
    s.effects.push({ type: 'profileSwitch', mapId: s.mapId, id, value: 2 });
    if (op === 74) {
      return s._openRoP2Popup(3, { profileId: id, characterRow: Math.floor(id / 10) }, { arg: -1 });
    }
  }
  return s._setSwitchReturn(op);
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp76(s, ctx) {
  // opcodes 76
  const {operands} = ctx;
  const g = s.game;
  // selectSwitch (id u8, value s8) → GameData_setSelectSwitch
  setSwitchSelect(g, operands[0], toSigned8(operands[1]));
  s.effects.push({ type: 'selectSwitch', mapId: s.mapId, id: operands[0], value: toSigned8(operands[1]) });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp77(s, ctx) {
  // opcodes 77
  const {operands} = ctx;
  const g = s.game;
  // EventMgr_onFunctions @0x3eb24 → @0x3eb64: Token_get(2),
            // ldrb id = operands[0], ldrsb value = operands[1],
            // GameData_setSwitchSitu @0x41b8c (bit-packed; 1 → set,
            // else clear). The situ bank feeds cond code 8 gates.
  const situValue = toSigned8(operands[1]);
  setSwitchSitu(g, operands[0], situValue);
  // D3 WRITER: @0x41b8c tails `b setEachSituSwitch(Map_getMapIndex,
  // 1|0)` (@0x41bdc / @0x41c08) — the LAST situ write value per map in
  // the 7-byte _switchEachMapSitu @0xa1608 (bit index = s8 of the scene
  // header byte 3, the port's rop2RoomId = Map_getMapIndex @0x5d204).
  // Room ids past 55 land on a NEGATIVE s8 row natively: unaddressable,
  // skipped (named, not clamped — see state2.setEachMapSitu).
  setEachMapSitu(g, toSigned8(s.rop2RoomId ?? s.mapId), situValue);
  s.effects.push({ type: 'situSwitch', mapId: s.mapId, id: operands[0], value: situValue });
  // [vm-parity] `mov r0,#0` @0x3eb84: op77 ALWAYS yields one frame
  // (tickMovie has no case 77 — `cmp #0x4a` @0x3dd20 → not busy).
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp70(s, ctx) {
  // opcodes 70
  const {op, operands} = ctx;
  const g = s.game;
  // ---- persistent ending unlock (op70 @0x3a964): setSwitchEndOn + quicksave ----
  // GameData_setSwitchEndOn(id) → 4-byte LSB bank +
            // QuikSave_OnMsgOpen(1). EventMgr_stopSkip is called
            // UNCONDITIONALLY first (@0x3a964) — ending unlock is a skip
            // stop-point (a quicksave frame swap, not an _evtNtPopup:
            // no wait='popup' here, the existing quicksavePrompt
            // effect stays the host seam).
  s.skipping = false;
  const endingId = operands[0] & 0xff; // `ldrb r0,[r3,#0xe]` @0x3a96c
  const isNew = s._setSwitchEndOnRoP2(endingId);
  // QuikSave_OnMsgOpen(1) @0x45b08 -> GameFrame_PlaytimePause(1) @0x45b48
  // folds now-anchor into _lPlayTime and sets [gameFrame+0x38]=1; the
  // audio-only MainFrame_GameHide/ShowNotifySM (@0x45b70..0x45b90) and
  // EventMgr_Render's PlaytimePause(0) resume (@0x3fcd0) do not fold
  // again before SysMenu_ProcessSave step 2 reads _lPlayTime (@0x415e0).
  if (!s._playtimePausedByModal) {
    s._accrueOp70PlaytimeTail(g);
  }
  s.effects.push({ type: 'ending', mapId: s.mapId, endingId, unlocked: true, isNew });
  if (isNew) s.effects.push({ type: 'profileSave', mapId: s.mapId, endings: [...s.profile.endings] });
  s.effects.push({ type: 'quicksavePrompt', mapId: s.mapId, endingId });
  return s._setSwitchReturn(op);
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp21(s, ctx) {
  // opcodes 21
  const {operands} = ctx;
  // ---- op21: park + condition-chunk dispatch (auto yield, resumed in
  //      postDrain — NOT a host-response wait and NOT show-text) ----
  // DISPATCH CONDITION CHUNK N (park) @0x3ec78 — NOT show-text.
            // `ldr r3,[r4,r5]; mov r0,r1; mov r2,#1; add r1,r3,#0xe;
            // bl Token_get @0x56598; mov r0,#0; b 0x3eb5c` reads ONE
            // operand byte into `_eventManager+0xe` and RETURNS 0 (no
            // setTextScript/setTextBox on the path — the `SHOW TEXT`
            // label came from the off-column dump; text is shown by ops
            // 37-45). Returning 0 stops `EventMgr_doInterpreteScript
            // @0x3f170`; the next `EventMgr_tickEvent @0x3fa04` samples
            // `ldrsb [+8] @0x3fa24`, `cmp #0x15 @0x3fa30` → `beq`:
            // `bl initTemp @0x3bcbc` (clears the one-shot latch + resets
            // the queue → the parked script tail is DISCARDED), then
            // `ldrb r1,[r5,#0xe] @0x3fa50` (UNSIGNED operand) +
            // `mvn r0,#0 @0x3fa54` → `bl checkAndDoEvent @0x3f938
            // @0x3fa58`, i.e. checkAndDoEvent(-1, (u8)operand): the -1
            // becomes the 0xFF trigger byte (cond-10 triggerKindEq reads
            // it via `strb r0,[r2] @0x3f950`). The `cmp #0x14 @0x3fa28 →
            // MiniGame_LoadMiniGame` arm one compare up is op20, the
            // identical shape the port already ported. So the hand-off
            // resumes from `postDrain`, NEVER inline: the running chunk
            // still owns funcQueue at execute() time, so dispatchEvent
            // there would throw `event busy` (vm.js:1044). Corpus: 112
            // sites / 38 scenes, ALL chunk-final (the park shape);
            // operands are small condition-CHUNK ids, all in-range for
            // their scene.
  s.pendingEventDispatch = operands[0] & 0xff; // ldrb @0x3fa50 — UNSIGNED
  // [vm-parity] The op21 BODY itself touches NO queue (Token_get(1) +
  // mov r0,#0 @0x3ec78-0x3ec8c): the running chunk stays queued
  // through the parked frame. The NEXT tickEvent frame runs `bl
  // initTemp @0x3bcbc` (`bl Queue_reset` @0x3bd04) BEFORE
  // checkAndDoEvent (@0x3fa30 cmp #0x15 → @0x3fa4c → @0x3fa58):
  // reset-then-dispatch. The port mirrors that ordering in
  // tickNormal/tickSkipping — the queue drops when the parked yield is
  // serviced, immediately before the postDrain dispatch — so a
  // hypothetical in-chunk tail or queued follower still never drains.
  s.effects.push({
    type: 'eventDispatch', mapId: s.mapId,
    eventId: s.pendingEventDispatch, trigger: ROP2_TRIGGER_ENTRY,
  });
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp64_65(s, ctx) {
  // opcodes 64, 65
  const {entry, ins, op, operands} = ctx;
  // EventMgr_setSelect @0x3c690 (dispatch @0x3ebb8): `cmp r0,#0x40` —
  // op64 reads 8 tokens and builds 3 bars, op65 reads 6 tokens and
  // builds 2 bars (loop count r6=3/2, labels from operands[2..],
  // @0x3c71c-0x3c74c). Operands[0] is the answer timer in seconds
  // (0 → none, @0x3c7fc: ms = s*1000), operands[1] the body text
  // (setTextBox @0x3c710). The TRAILING operands (one id per option)
  // are the select-switch ids a confirmed choice writes
  // (EventMgr_KeyPressed @0x3d3b4-0x3d3d4 → GameData_setSelectSwitch
  // @0x406f8; corpus pairing: scene 8 C15 gates (14,15) sit exactly at
  // 8/F5 op65[15,19,20,21,14,15] operands[4..5]).
  const choiceCount = op === 64 ? 3 : 2;
  // operand[0] is the answer timer in SECONDS, read SIGNED (@0x3c7fc
  // `lsl #0x18 / asr #0x8`): 0 → untimed (SEL+0x18 := 0xffff, limit
  // -1000), 128..255 → NEGATIVE → also untimed (the old unsigned read
  // would have armed a multi-minute clock), 1..127 → timed (all 25
  // corpus timed selects: exactly 15 → 15000 ms via `mul r0,r2,#0x3e8`
  // @0x3c80c). EventMgr_STimerOn @0x3a484 arms limit/accum/paused; the
  // port clocks it in VM game time (advanceGameTime), and the row
  // geometry/fade/expiry tables come from the FROZEN
  // src/render/rop2/select.js — never re-typed here.
  const timerSeconds = toSigned8(operands[0]);
  const timerTotalSec = timerSeconds;
  const timed = timerTotalSec > 0;
  const bodyTextId = operands[1];
  const labels = operands.slice(2, 2 + choiceCount);
  const selectIds = operands.slice(2 + choiceCount);
  const rawBody = s.mapStringSafe(bodyTextId);
  const options = labels.map(/** @param {any} labelTextId @returns {any} */ (labelTextId) => ({ labelTextId, labelText: s.mapStringSafe(labelTextId), questId: null }));
  s.dialogue = {
    rawText: rawBody, profileId: null, mode: 0, side: 'none',
    textId: bodyTextId, face: null, opcode: op, fromSelect: true, closed: false,
  };
  s.selectGen += 1;
  s._selectMidFrameOffsetMs = 0;
  s._selectRenderPrechargedMs = 0;
  const selectAnchor = timed ? s._sampleWallClockNow() : null;
  s._lastCallClockAnchors.selectAt = selectAnchor;
  const selectId = `select:${s.mapId}:${entry.id}:${ins.offset}:${s.selectGen}`;
  s.select = {
    bodyTextId, options, selectIds, timerSeconds: timerTotalSec,
    timerTotalSec, timerLimitMs: timed ? timerTotalSec * 1000 : -1000,
    timerElapsedMs: 0, timerPaused: false,
    displaySeconds: timed ? timerTotalSec : -1,
    closePhase: 0,
    selected: 0, id: selectId, gen: s.selectGen, opcode: op,
    confirmed: false, confirmedIndex: null, questId: null,
    firstDrawDone: false,
    timerAnchorMs: selectAnchor,
  };
  s.skipping = false; // @0x3ebc0 stopSkip right after setSelect
  s.effects.push({
    type: 'select', mapId: s.mapId, bodyTextId, options, selectIds,
    timerSeconds: timerTotalSec, timerTotalSec, timed,
    selectId, gen: s.selectGen, opcode: op,
  });
  s.wait = 'select';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp20(s, ctx) {
  // opcodes 20
  const {entry, ins, op, operands} = ctx;
  // minigame start (S01-02): `EventMgr_onFunctions @0x3ec94-@0x3ecac`
            // copies the two operands (`Token_get(..., &ev[0xe], 2)` @0x3eca4)
            // and returns 0 (`mov r0,#0; b @0x3eb5c` @0x3eca8-@0x3ecac),
            // leaving [ev+8]==0x14 and the script parked so `EventMgr_tickEvent
            // @0x3fa90-@0x3fa98` returns busy=1 and `EventMgr_Render @0x3fb64`
            // renders the parse frame (`Map_drawMap @0x3fbb8`, `drawFocusLine
            // @0x3fd8c`, `drawEffSprite`). The NEXT callback enters
            // `EventMgr_tickEvent`'s op20 arm (`@0x3fa24 cmp #0x14 -> @0x3fa6c
            // -@0x3fa80`, `_servicePendingMinigame`), handing off BOTH signed
            // operand bytes to `MiniGame_LoadMiniGame @0x67ce0` and running
            // `EventMgr_initTemp @0x3bcbc` before returning 0.
  const slot = toSigned8(operands[0]);
  const backImgIdx = toSigned8(operands[1]); // 255 -> -1
  if (!Number.isInteger(slot) || slot < 0 || slot > 9) {
    s.halt({
      message: `Game(rop2): minigame slot ${slot} outside 0..9 at map ${s.mapId} chunk ${entry.id} offset ${ins.offset}`,
      chunkId: entry.id, offset: ins.offset, opcode: op,
    });
  }
  s.pendingMinigame = { slot, backImgIdx };
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp15(s, ctx) {
  // opcodes 15
  const {operands} = ctx;
  const g = s.game;
  // GAMEOVER @0x3ed9c: id = arg % 100 (quotient discarded),
            // setSwitchEndOn(id) then GameFrame_loadGameOver. The
            // onFunctions body @0x3eda0 calls EventMgr_stopSkip first —
            // a game-over always cancels an in-progress fast-forward.
  s.skipping = false;
  // [round-2 item 6] `ldrsb r3,[r6,#0xe]` @0x3edbc, C-truncating %100
  // (@0x3edc0-0x3edd8), `and r3,#0xff` @0x3eddc: id = u8(s8(op) % 100)
  // — operand 200 (s8 -56) is id 200, not 0.
  const endingId = (toSigned8(operands[0]) % 100) & 0xff;
  // [round-2 item 1] GameData_setSwitchEndOn @0x40c80 itself carries the
  // `cmp r0,#0x19; beq → setClearCnt(1)` tail (@0x40ca4/@0x40cc4), so a
  // GAMEOVER with id 25 raises _iClearCnt exactly like op70's unlock.
  const isNew = s._setSwitchEndOnRoP2(endingId);
  if (isNew) s.effects.push({ type: 'profileSave', mapId: s.mapId, endings: [...s.profile.endings] });
  g.gameOverId = endingId; // freeGameOver derives reset for id in [3,9]
  // Native op15 @0x3ed9c keeps id = arg % 100 ONLY: the quotient is
  // discarded by `strb id,[r6,#0x45e] @0x3ede4` (no reader anywhere).
  s.pendingRequest = { type: 'gameover', id: endingId };
  s.effects.push({ type: 'gameover', mapId: s.mapId, gameOverId: endingId, endingId });
  s.wait = 'gameover';
  return 0;
}
