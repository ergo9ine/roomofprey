// @ts-check
/** Pack 2 VM opcode handlers (part B). */
import {
  toSigned8,
  operandWord32,
  TEXT_PREP_ROP2,
} from './shared.js';

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp37_38_39_41_42_43_44_45(s, ctx) {
  // opcodes 37, 38, 39, 41, 42, 43, 44, 45
  const {op, operands} = ctx;
  // EventMgr_setTextScript @0x3e3fc (dispatch @0x3f010): the opcode picks
  // a case of its own 0x25-based jump table (base PC 0x3e434 — ARM jump
  // tables start at PC+8), and the TEXT ID slot differs per case (the
  // last-operand reading lost op37/41/42 their ids — e.g. 116/F0@201
  // op42[3,24,50] shows text 24, box mode 3+5, not 50):
  //   op37 @0x3e4b8: setTextBox(op[0], mode 2); +0xa8=5; op[1] -> scroll
  //   op38 @0x3e4ec: loadImage(u8(op[0]), 1) names ic/IMG_CU_%02d
  //                  into em+0x374 (drawn while the box is up, freed on
  //                  close); +0xac=u8(op[1]) + setPrintPDir(s8(op[1]));
  //                  setTextBox(op[2], 0)
  //   op39 @0x3e520: setTextBoxWithFace(op[2], face=s8(op[0])%10,
  //                  s8(op[0]) -> +0xb3 name id, s8(op[1]) motion @r3);
  //                  +0xac = s8(op[0]) - 100*(s8(op[0])/32)
  //   op41 @0x3e4b8: same as op37
  //   op42 @0x3e588: +0xa8=3; setTextBox(op[1], s8(op[0]) + 5);
  //                  op[2] -> scroll
  //   op43 @0x3e5cc: +0xac=u8(op[0]) + setPrintPDir(s8(op[0]));
  //                  setTextBox(op[1], 0)
  //   op44 @0x3e458: setTextBox(op[0], mode 4); +0xa8=2
  //   op45 @0x3e474: setTextBox(op[0], mode 1); +0xa8=(lcdH-19)/(HEIGHT_HAN+7)
  // The NAME slot byte (0xff = no name box, checked @0x3ca04) drives
  // EventMgr_drawNameBox (0x3b674; ids > 99 take the right-side arm
  // @0x3b764 `cmp #0x64; bhi`); op39's name id is op[0] itself (stored
  // at +0xb3 @0x3e1fc and read @0x3cb6c `ldrb r2,[sl,#0xb3]`).
  // Scroll: op37/41 +0x78 = s8(op[1]), +0x74 = (that == 1) (@0x3e4c8-
  // 0x3e4e8); op42 the same from s8(op[2]) (@0x3e5ac-0x3e5c8). +0x78 > 0
  // makes EventMgr_keyPressedInTextBox @0x3d210 IGNORE the OK key and
  // tickMovie @0x3de58 auto-closes the fully-revealed last page when the
  // byte counts down; +0x74 != 0 routes to the scroll arm @0x3def4. The
  // bytes are published verbatim on dialogue.scroll; the port's OK-tap
  // model stands (the auto page-turn engine of +0x74 boxes is NOT
  // decoded — see .analysis/rop2/sweep-dialogue-select.md; swallowing OK
  // without the engine would strand every scroll script).
  // ASSUMPTION (unchanged): the park on OK is INFERRED (the
  // `EventMgr_tick @0x3f87c` gate `[_eventManager+0x48] != 0` + the
  // setTextScript skip guard `ldrb [+0x17]; bne` @0x3e418 — no direct
  // +0x48 store exists in the EventMgr range). Modelled with the port's
  // EXISTING dialogue machinery — no new mechanism invented here.
  // [vm-parity] Under skip NOTHING is prepared: setTextScript consumes
  // the tokens (getTextScriptToken @0x3e408) and then `ldrb r2,[ev,
  // #0x17]; cmp #0; bne @0x3e470` (@0x3e418-0x3e420) returns before
  // every setTextBox / setTextBoxWithFace — no textbox, no NEW-FACE
  // DSC arm, no name byte; the epilogue then continues (1). The old
  // port built `this.dialogue` anyway and left it standing after the
  // skip ended.
  if (s.skipping) return 1;
  const spec = TEXT_PREP_ROP2[op];
  const textId = operands[spec.idSlot];
  const boxMode = spec.boxMode === '+5' ? toSigned8(operands[0]) + 5 : spec.boxMode;
  // op39 face word: face id = s8(op[0]) truncated %10 (@0x3e564 rsb
  // chain), motion = s8(op[1]) (4th argument, @0x3e570 ldrsb r3) — the
  // RoP1 `face = {a, faceId: a%10, motion, speaker}` convention holds.
  /** @type {any} */ let face = null;
  let profileId = null;
  // Name tag source + side (EventMgr_drawTextFrame @0x3c9e8-0x3ca28 →
  // EventMgr_drawNameBox @0x3b674, r3 = side byte == 1 → LEFT arm,
  // else the right arm x = lcdW-57 @0x3b7a4): op39 reads face slot A
  // (+0xad = 0: name +0xb3, side +0xb1 @0x3cb68), op38/43 the +0xac
  // byte with the EventMgr_setPrintPDir @0x394b0 toggle +0xbd.
  let nameId = null;
  let nameLeft = false;
  if (op === 39) {
    const a = toSigned8(operands[0]);
    const motion = toSigned8(operands[1]);
    profileId = operands[0] & 0xff;
    face = { a, faceId: a % 10, motion, speaker: (a > 100 ? 100 : 0) + ((a % 100) <= 10 ? a % 10 : 10) };
    const slotA = s.setTextBoxWithFace(face.faceId, profileId, motion);
    nameId = slotA.name;
    nameLeft = slotA.side === 1;
    face.side = slotA.side;
    face.slide = slotA.slide;
  } else if (spec.nameSlot !== undefined) {
    const nameByte = operands[spec.nameSlot] & 0xff; // +0xac (255 = none @0x3ca04)
    s.setPrintPDir(toSigned8(nameByte)); // @0x3e50c / @0x3e5e0 (every op38/43, 255 included)
    if (nameByte !== 0xff) {
      profileId = nameByte;
      nameId = nameByte;
      nameLeft = s.printPDir.side === 1;
    }
  }
  const side = nameId === null ? 'none' : nameLeft ? 'left' : 'right';
  const scroll = spec.scrollSlot === undefined ? null
    : { dwell: toSigned8(operands[spec.scrollSlot]), auto: toSigned8(operands[spec.scrollSlot]) === 1 ? 1 : 0 };
  // The op38 close-up image id (u8(op[0]) → ic/IMG_CU_%02d, @0x3e4f0):
  // drawCloseUp paints it while the box is up (Render @0x3fdfc) and
  // initTextBox frees it on close (@0x3a3c0), so it rides the dialogue
  // object and dies with it on every close path (OK/dwell/skip/end).
  const closeupId = spec.closeupSlot === undefined ? null : operands[spec.closeupSlot] & 0xff;
  // Unknown ids are NON-FATAL per pack policy (native getString reads a
  // byte sum past a short bank and the route keeps walking; a halt here
  // would poison the session permanently).
  const rawText = s.mapStringSafe(textId);
  if (rawText === '') s.effects.push({ type: 'textMissing', mapId: s.mapId, textId });
  // `opcode` rides the snapshot so the HOST can re-derive the native
  // per-op page budget (+0xa8: op37/41=5, op42=3, op44=2) and wrap arm
  // (+0xa0 @0x3c5e4-0x3c67c: mode4 -> lcdW-50, op37/41 -> lcdW-40,
  // default -> lcdW-20) exactly like the guest reads +8. `dsc` carries
  // _eventManager+0xbe (the sheet/SKIP/name-tag gate @0x3c858).
  s.dialogue = { rawText, profileId, nameId, nameLeft, mode: boxMode, side, textId, face, scroll, opcode: op, dsc: s.textDsc, closeupId };
  s.effects.push({
    type: 'textbox', mapId: s.mapId, opcode: op, textId, mode: boxMode,
    profileId, faceId: face?.faceId ?? null, scroll,
  });
  s.wait = 'dialogue';
  return 0;
}

/** @param {any} s @param {any} _ctx @returns {any} */
export function execOp40(s, _ctx) {
  // opcodes 40
  // EventMgr_releaseAllFaceData @0x3bd60 (dispatch @0x3f004):
         // both face slots take the 0xff template @0x85fd4 (face -1)
  s.releaseFaceSlots();
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp46(s, ctx) {
  // opcodes 46
  const {operands} = ctx;
  // G1 SCENE TRANSITION — EventMgr_onFunctions case 46
            // @0x3f084: `Token_get(1); strh [struct+0xe],
            // [mapToLoad 0xa1606]; mov r0,#0; b epilogue` — ends the
            // event with 0, then `EventMgr_tickEvent @0x3faa0-0x3fab8`
            // reads _mapToLoad >= 0 → `LoadFrame_setLoadWhat(4)` →
            // loader frame `GameFrame_changeLoadRes @0x44c2c`:
            // Map_loadMap(_mapToLoad) + Cursor_initValue +
            // GameFrame_InitValue + GameData_initUseData. The base
            // mirrors that with the RoP1-proven deferred machinery:
            // pendingMapId + a one-tick yield; postDrain enters.
            // The operand is an UNSIGNED byte: the native arm reads it
            // with `ldrb` (@0x3f09c) and zero-extends into the s16
            // `_mapToLoad` store (the op21 dispatch path masks the same
            // way).
  s.pendingMapId = operands[0] & 0xff;
  s.effects.push({ type: 'transition', mapId: s.mapId, targetMapId: operands[0] & 0xff, via: 'op46' });
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} _ctx @returns {any} */
export function execOp63(s, _ctx) {
  // opcodes 63
  // Map_setUdada @0x3ebc8 (the real udada op — the route
            // table's old "46/63 pair" was a mislabel of the 0x3f084
            // _mapToLoad store; op46 is the transition; w=0).
            // [vm-parity] `bl Map_setUdada; mov r0,#0` @0x3ebc8-0x3ebcc:
            // op63 ALWAYS returns 0 (never a continue). tickMovie case
            // 63 @0x3dec4 holds while `Map_getUdada() & 0x80 == 0` —
            // the [camera+0x3d] flash counter Map_setUdada @0x5df20
            // zeroes (non-skip only: `ldrb [ev,#0x17]; bne` @0x5df34;
            // + loadEvtSpr(2,0,0,0x12) @0x5df60 and [ev+0x459] := 1)
            // and Map_drawMap @0x5fa28-0x5fa6c walks 0..6 → -1 once per
            // painted frame (stepUdada), freeing EvtSpr id 2 at the end.
            // This frame's own drawMap pass runs right away (v 0 paints
            // nothing), so the script resumes 7 frames later.
  s.effects.push({ type: 'udada', mapId: s.mapId, skipped: s.skipping === true });
  if (s.skipping) {
    s.wait = 'yield'; // setter no-op; [camera+0x3d] stays -1 → not busy
    return 0;
  }
  s.camFx.udada = 0;
  s.loadEvtSpr(2, 0, 0, 0x12);
  s.evtSprFlag = 1;
  s.stepUdada();
  s.wait = 'udada';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp47(s, ctx) {
  // opcodes 47
  const {operands} = ctx;
  const g = s.game;
  // Map_changeMapImage(imageId): raw background swap, no recalc
  // [round-2 item 6] @0x3f06c `ldrsb r0,[+0xe]` then `lsl/asr #0x10`:
  // the id is the SIGNED byte (Map_loadMapImage @0x5dcf4 sprintf's it
  // with "%02d" — operand 200 names mt/IMG_M_-56, never IMG_M_200).
  const imageId = toSigned8(operands[0]);
  g.bgImageId = imageId;
  g.mapInverted = false;
  g.bgInvertCount = 0;
  s.effects.push({ type: 'mapImage', mapId: s.mapId, imageId, resource: `mt/IMG_M_${String(imageId).padStart(2, '0')}` });
  return 1;
}

/** @param {any} s @param {any} _ctx @returns {any} */
export function execOp48(s, _ctx) {
  // opcodes 48
  const g = s.game;
  // GameFrame_loadTitleImg — the map-title BANNER, and the ONLY
            // opcode that clears _eventManager+0x370's bit 0x80. Native
            // case body @0x3ec18 writes step 0 (world input OFF: cursor
            // hidden, GameFrame_KeyProc @0x44d78 swallows EVERY key,
            // menu/quick keys included) and RETURNS 0 — parking the
            // interpreter; EventMgr_tickMovie case 48 @0x3df70 keeps
            // blocking until GameFrame_drawTitle @0x43e20 terminates the
            // animation at step 25 (26 render frames; a skip forces -1).
            // (The port's old non-blocking `return 1` was a spec
            // discrepancy settled in _resolved-unknowns [input-gate].)
  g.titleBannerStep = 0;
  s.effects.push({ type: 'titleImg', mapId: s.mapId, bannerStart: true });
  s.wait = 'title';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp53(s, ctx) {
  // opcodes 53
  const {op, operands} = ctx;
  // Map_setMapDelete arm @0x3ac78 (via @0x3ebf4: run + return 1).
  s.setMapDelete(operands[0], operandWord32(operands));
  s.effects.push({ type: 'screenEffect', mapId: s.mapId, opcode: op, operands });
  return 1; // same-tick continue: never blocks, not even a frame
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp54(s, ctx) {
  // opcodes 54
  const {op, operands} = ctx;
  // Map_setFadeInOUt arm @0x3acac (via @0x3ebd4). op54 CANCELS
  // skip (@0x3ebdc-@0x3ebe8 `movne r2,#0;
  // strbne r2,[em,#0x17]` clears the skip byte BEFORE the @0x3eb4c
  // epilogue reads it, so the return is 0 even under skip. The script
  // then parks on Map_isEffOn for the native 3..21-frame camera-state
  // 16 ramp (tickMovie @0x3dfe4); `screenFx` is the host's established
  // auto-wait lane, while mapFadeWait keeps this owner distinct from
  // EventMgr_procEvt's ptone/mosaic state.
  s.skipping = false;
  s.setMapFadeInOut(operands[0], operands[1], operands[2]);
  s.effects.push({ type: 'screenEffect', mapId: s.mapId, opcode: op, operands });
  return s._parkCameraArm();
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp57(s, ctx) {
  // opcodes 57
  const {op, operands} = ctx;
  // EventMgr_setMosaic arm @0x3ad34 (via @0x3ec04: skip-state
  // epilogue). While skipping the set is instant and the script
  // continues; a==0 clears the level with a one-frame yield; else the
  // script parks on ev[0x4ac] until procEvt finishes (tickMovie @0x3df34).
  s.setMosaic(operands[0], operands[1]);
  s.effects.push({ type: 'screenEffect', mapId: s.mapId, opcode: op, operands });
  if (s.skipping) return 1;
  if (!s.screenFx.active) {
    s.wait = 'yield';
    return 0;
  }
  s.wait = 'screenFx';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp59(s, ctx) {
  // opcodes 59
  const {op, operands} = ctx;
  // EventMgr_setPTone arm @0x3ad5c (via @0x3ec04). While
  // skipping the set is instant and the script continues; otherwise
  // the arm ALWAYS raises busy and the script parks on ev[0x4ac]
  // until procEvt finishes (tickMovie index 59 @0x3df34).
  s.setPTone(operands);
  s.effects.push({ type: 'screenEffect', mapId: s.mapId, opcode: op, operands });
  if (s.skipping) return 1;
  s.wait = 'screenFx';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp49(s, ctx) {
  // opcodes 49
  const {op, operands} = ctx;
  // Map_setBlind (p2a-screen-effect-ops-unmodelled, F4).
  // `EventMgr_setScreenEffect @0x3aad4` table @0x3aafc idx0 -> arm
  // @0x3ab7c: on = (s8[+0xe]==1), type = s8[+0xf] % 100 (&0xff), tail
  // `b Map_setBlind @0x5c89c` — writes the camera cells [map+0x2d]
  // (covered/blind terminal), [map+0x29] (draw progress), [map+0x27]
  // (ramp count), [map+0x26] (step = type>20 ? 1 : 20/type), [map+0x2c]
  // (eff-on, Map_isEffOn @0x5cfc8) and parks camera state 7 (blind-IN)
  // / 8 (blind-OUT) via Map_setCameraState @0x5c4a8. Script side: the
  // @0x3ec04 arm routes op49 through the @0x3eb4c skip-byte epilogue
  // (0 while not skipping) and tickMovie case 49 @0x3ddf0 parks it on
  // the Map_isEffOn arm @0x3dfe4 until the blind ramp ends.
  s.setBlind(operands[0], operands[1]);
  s.effects.push({ type: 'screenEffect', mapId: s.mapId, opcode: op, operands });
  if (s.skipping) return 1;
  return s._parkCameraArm();
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp50(s, ctx) {
  // opcodes 50
  const {op, operands} = ctx;
  // Map_setCircleOnOff @0x5cb8c (arm @0x3abc4: on =
  // (s8[+0xe]==1), arg = s8[+0xf]%100 — natively UNREAD by the setter,
  // the iris radius is the constant #0xa written to [map+0x2a]).
  // Non-skip: [map+0x2d] := 0 when on==0, [map+0x2a] := 10,
  // [map+0x29] := 0, [map+0x27] := 10, [map+0x2c] := 1, camera state
  // 14 (on) / 15 (off). Skip: only the [map+0x2d] writes (off clears,
  // on sets — the iris endpoints snap). Epilogue family; tickMovie
  // case 50 @0x3ddf4 = the Map_isEffOn arm @0x3dfe4.
  s.setCircleOnOff(operands[0]);
  s.effects.push({ type: 'screenEffect', mapId: s.mapId, opcode: op, operands });
  if (s.skipping) return 1;
  return s._parkCameraArm();
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp51(s, ctx) {
  // opcodes 51
  const {op, operands} = ctx;
  // Map_setMapReverse @0x5cc48 (arm @0x3ac0c: on =
  // (s8[+0xe]==1); `ldrb r2,[map+0x36]; cmp r2,r0; strbne r0,[map+0x36]`
  // — write-if-different of the mirror byte. Map_drawMap feeds it to
  // Objects_drawObject @0x6d6b4 (@0x5f32c sprites, @0x5f658 overlays):
  // !=0 draws every object through SP_drawSpriteEff @0x71a20 with p8 =
  // 0x11 -> flip byte 0x11&3 = 1 -> EFFECT_MODE[1] = 8 = H mirror (the
  // normal arm passes action -1 + reverse as extra arg). The ROOM
  // PAINTER mirrors parts when camFx.reverse != 0 (room.js
  // planRoomSprites `reverse` dep). Continue arm @0x3ebf4 (`mov r0,#1`)
  // — op51 does NOT yield. [map+0x36] is cleared by Map_initVar
  // @0x5c42c on every map load.
  s.setMapReverse(operands[0]);
  s.effects.push({ type: 'screenEffect', mapId: s.mapId, opcode: op, operands });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp52(s, ctx) {
  // opcodes 52
  const {op, operands} = ctx;
  // cover IN/OUT (arm @0x3ac30: s8[+0xe]==0 -> tail
  // `b Map_SetEffCoverIn @0x5ca2c`, else @0x3add4 ->
  // `b Map_SetEffCoverOut @0x5c988`; BOTH pass r0 = s8[+0x10]%100
  // (ramp count) and r1 = u8[+0xf] (speed/direction byte)). CoverIn
  // clears [map+0x2d] always and NEVER arms under skip (@0x5ca60);
  // CoverOut sets [map+0x2d] under skip (the persistent covered end —
  // pack-1's camera+0x4c twin at pack-2's +0x2d) and otherwise arms
  // camera state 5 with [map+0x2b] = speed and step = idiv(count ->
  // displayed w (+0xc, speed>1) or h (+0xe, speed<=1)). Epilogue
  // family; tickMovie case 52 @0x3ddfc = the Map_isEffOn arm @0x3dfe4.
  s.setCover(operands[0], operands[1], operands[2]);
  s.effects.push({ type: 'screenEffect', mapId: s.mapId, opcode: op, operands });
  if (s.skipping) return 1;
  return s._parkCameraArm();
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp55(s, ctx) {
  // opcodes 55
  const {op, operands} = ctx;
  // Map_SetEffFlash @0x5cac8 (arm @0x3acdc after the width
  // fix: ONLY [+0xe]/[+0xf] are read — the token @0x3a748 `mov r2,#2`).
  // r0 = s8(op0)%100 &0xff (count), r1 = s8(op1)%100 (mode). Non-skip
  // ONLY (skip = no-op @0x5cae8 bne pop): camera state 3, [map+0x24] =
  // mode, [map+0x27] = count, [map+0x2c] = 1. drawMap @0x5ff34 fills
  // the displayed box [map+8..0xf] with mode color 0=black/1=white/
  // 2=red on EVEN counter frames (@0x5ff38 `tst r3,#1; bne`). Continue
  // arm @0x3ebf4 (`mov r0,#1`) — op55 does NOT yield.
  s.setEffFlash(operands[0], operands[1]);
  s.effects.push({ type: 'screenEffect', mapId: s.mapId, opcode: op, operands });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp58(s, ctx) {
  // opcodes 58
  const {op, operands} = ctx;
  // Map_setPinLight @0x5d398 (arm @0x3ad50 — token width 0,
  // the setter reads NO operands: corpus sites are operandless @0x5d3b0
  // non-skip only): [map+0x2c] := 1, [map+0x27] := 0x42 (66 frames),
  // [map+0x29] := 0, Map_loadPinLight @0x5d368 (loads the pinlight art
  // at [camera+0x54]), camera state 20 (drawMap ramp reads progress
  // [map+0x29] @0x5faec). Skip: no-op. The onFunctions arm @0x3ec04
  // FIRST detours @0x3f0f0 EventMgr_stopSkip (op58 is a skip
  // STOP-POINT), then rejoins @0x3ec0c -> setScreenEffect -> epilogue:
  // with skip just cleared the arm ALWAYS returns 0, and tickMovie case
  // 58 @0x3de14 holds it on the Map_isEffOn arm @0x3dfe4 for the
  // 66-frame pinlight ramp.
  s.skipping = false;
  s.setPinLight();
  s.effects.push({ type: 'screenEffect', mapId: s.mapId, opcode: op, operands });
  return s._parkCameraArm();
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp60(s, ctx) {
  // opcodes 60
  const {op, operands} = ctx;
  // Map_SetEffShake @0x5df7c (VERIFIER correction: idx11 arm
  // @0x3ada0 `ldrb r0,[+0xe]` -> `b @0x5df7c` — a REAL shake, not the
  // pacing-only stub this file's old comment claimed). Non-skip only
  // (@0x5df98 bne pop): MC_srand(500) @0x7196c, camera state 4,
  // [map+0x27] = u8(op0) frames, [map+0x2c] := 1. procCamera state 4
  // @0x60af0 every frame: UM_Rand(-5,0) -> [map+0x22] (X offset),
  // UM_Rand(-5,5) -> [map+0x23] (Y offset); drawMap adds the two s8
  // bytes to every object origin (@0x5f338/@0x5f664 ldrsb [+0x23],
  // [+0x22]) and the count tail @0x607e4 zeroes both + effOff.
  // Epilogue family; tickMovie case 60 @0x3de1c = the Map_isEffOn arm.
  s.setEffShake(operands[0]);
  s.effects.push({ type: 'screenEffect', mapId: s.mapId, opcode: op, operands });
  if (s.skipping) return 1;
  return s._parkCameraArm();
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp61(s, ctx) {
  // opcodes 61
  const {op, operands} = ctx;
  // Map_SetEffShakeMove @0x5cb24 (arm @0x3adb8: r0 =
  // u8[+0xe], r1 = u8[+0xf]). Non-skip only (@0x5cb44 bne pop):
  // camera state 19, [map+0x51] := axis (s8: != 0 -> the X-pattern arm
  // @0x60d8c, == 0 -> Y), [map+0x27] := r1*6 frames, [map+0x29] := 0
  // (pattern index), [map+0x2c] := 1. procCamera state 19 @0x6078c:
  // [map+0x22/+0x23] := MAP_SHAKE_PATTERN[@map+0x29] (11 entries
  // -3,-6,-14,-7,-3,0,3,6,14,7,3 @0x8630c), index wraps 0..10,
  // count--; at 0 both offsets := 0 + effOff. Epilogue family;
  // tickMovie case 61 @0x3de20 = the Map_isEffOn arm @0x3dfe4.
  s.setEffShakeMove(operands[0], operands[1]);
  s.effects.push({ type: 'screenEffect', mapId: s.mapId, opcode: op, operands });
  if (s.skipping) return 1;
  return s._parkCameraArm();
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp62(s, ctx) {
  // opcodes 62
  const {op, operands} = ctx;
  // Map_setToneAlpha @0x5cd7c (arm @0x3ab34: on =
  // (s8[+0xe]==1), color = UM_ByteToInt32(ev+0xe,1) = words of
  // op[1..4], target = s8(op[5]), duration = s8(op[7]), tail =
  // s8(op[6]) — [sp] arg). Non-skip @0x5cdd8: [map+0x2c] := 1,
  // [map+0x3c] := 1 (tone ACTIVE — also the drawMap paint gate
  // @0x5f954), [map+0x27] := duration (clamped to 2 when target>100,
  // @0x5ce00), [map+0x40] := color word, [map+0x44] := target,
  // [map+0x4f] := tail; on==1: [map+0x3e] := 0, [map+0x3f] (s8 step) :=
  // +target/duration; on==0: [map+0x3e] := target, step := -target/
  // duration; camera state 18 (ramp: [map+0x3e] += step per frame,
  // terminate at 0 count snaps +0x3e to target-or-0 per the s8(step)
  // sign @0x60834). Skip @0x5cdb0: SNAP only — [map+0x3c] := on,
  // [map+0x3e] := on?target:0, color word := on?word:0, [map+0x4f] :=
  // tail; no state. Epilogue family; tickMovie case 62 @0x3de24 = the
  // Map_isEffOn arm @0x3dfe4.
  s.setToneAlpha(operands);
  s.effects.push({ type: 'screenEffect', mapId: s.mapId, opcode: op, operands });
  if (s.skipping) return 1;
  return s._parkCameraArm();
}
