// @ts-check
/** game-over shared — split module (see facade for the full native-source header). */
import { ROP2_SAVE_POPUP } from '../secondary.js';


/** _lcdG metrics (DM_Initialize 0x37de8; _lcdG[0x48]=120, +0x4a]=200,
 *  +0x4c]=240, +0x4e]=400). */
export const ROP2_GAMEOVER_LCD = Object.freeze({
  W: 240, H: 400, CX: 120, CY: 200, // 0x37e68 / 0x37e58 / 0x37e6c / 0x37e64
});


/** Art bindings (GameFrame_loadGameOver 0x43c98 string literals). The host
 *  resolves these names to decoded rasters/parsed records — this module never
 *  touches I/O. */
export const ROP2_GAMEOVER_ART = Object.freeze({
  mosaic: Object.freeze({ name: 'i/IMG_GOV', child: 0, width: 122, height: 162 }), // 0x860a0; manifest record 62 (19810 B, 1 image 122x162)
  logo: Object.freeze({ definition: 's/SPR_GA_OV', container: 'i/IMG_GA_OV' }), // 0x860b0 / 0x860c0; manifest records 748 (984 B) / 59 (7 children)
  msgBank: 't/T_SYS', // text bank 0 (LoadFrame_loadCommon 0x5b51c, str @0x862e8)
  drawFlags: 0x12, // SP_drawSprite caller flags (state0 0x43bb4 / state1-2 0x43c2c, GM anchor 0x43838-style)
});


/* IMG_GOV 2x2 mosaic around _lcdG center (GameFrame_drawGameOver
 *  0x4387c-0x43a18). halfW = 122>>1 = 61, halfH = 162>>1 = 81 —
 *  x = 120±61, y = 200±81. Q2/Q4 overflow the 240px width and Q3/Q4 overflow
 *  the 400px height: CLIP, do not re-centre — that asymmetry IS the native.
 *  flip semantics (spec gameover.md Unknowns #1, unresolved host callback
 *  GM_DrawImageMirrorClip): implemented 0x08 = horizontal, 0x04 = vertical —
 *  the geometry (Q2 right of Q1, Q3 below Q1) makes this the only consistent
 *  reading; 0x0c = both (the angle-180 fold of 0x10 via table @0x862a0). */
export const ROP2_GAMEOVER_MOSAIC = Object.freeze({
  anchor: 0x12, // GM_CalcAnchorR 0x4adc8: bits {8,0x20,1,4} all clear → top-left, no offset
  blits: Object.freeze([
    Object.freeze({ x: 59, y: 119, flip: 0x10, mirrorX: false, mirrorY: false, cite: '0x4388c/0x4387c (120-61,200-81) bl 0x438b4' }),
    Object.freeze({ x: 181, y: 119, flip: 0x08, mirrorX: true, mirrorY: false, cite: '0x438fc add r1,r0,r1 bl 0x43920' }),
    Object.freeze({ x: 59, y: 281, flip: 0x04, mirrorX: false, mirrorY: true, cite: '0x4396c add r3,r0,r3 bl 0x439a4' }),
    Object.freeze({ x: 181, y: 281, flip: 0x0c, mirrorX: true, mirrorY: true, angle: 180, cite: 'bl 0x43a18, flip 0x10 + #0xb4 → 0x862a0[3-0]=0x0c' }),
  ]),
});


/** Frozen timing table — the 5-state machine of GameFrame_drawGameOver.
 *  `limits[k]` = the per-state byte limit r5 (0x43b7c-0x43bd4 derived 2*7=14,
 *  0x43c14 #10, 0x43af8 #30, 0x43a50 #0); a state runs limits[k]+1 frames
 *  (counter 0..limit inclusive, tail compare 0x43a98). */
export const ROP2_GAMEOVER_TIMING = Object.freeze({
  logoMaxFrame: 7, // SP_getMaxFrame(SPR_GA_OV, action 0, dir 0) = 8 cells - 1 (0x43b70 bl 0x719b4)
  stateLimits: Object.freeze([14, 10, 30, 0, 0]), // s0..s4
  stateFrames: Object.freeze([15, 11, 31, 1, 1]), // limit + 1
  preModalFrames: 57, // 15 + 11 + 31 — load → QuikSave_OnMsgOpen(1) @0x43c48
  spriteAdvanceGate: 1, // s0 cell++ only while (MainFrame_Get()->flags & 1) === 0 (0x43bc8 tst #1)
  s1CellAdvance: 'returned+1 every frame (0x43c30 add r0,r0,#1) — action1 has 1 cell, so it always draws cell 0',
  fadeAlphaPerFrame: 3, // DM_FillRectAlphaRGB alpha = 3*em+0x45d (0x43b38 add lr,lr,lr,lsl#1)
  fadeAlphaFirst: 0, // s2 frame counter 0 → alpha 0
  fadeAlphaLast: 90, // counter 30 → 90 PERCENT (DM_FillRectAlphaRGB @0x33d14 takes percent) — a PARTIAL fade (90%), never full black (0x43b48)
  blackAfterFade: true, // s3/s4 draw solid black OVER the mosaic (0x43a64 DM_FillRectRGB)
  dismissFramesAfterKey: 1, // state 4 runs exactly 1 black frame, then freeGameOver (0x43a50 limit 0 → tail 0x43c64)
  frameCounting: 'frames, not ms — the host drives one step per due game frame at its gameTickMs (native writes no FPS; spec gameover.md Unknowns #3)',
});


/** Modal QuikSave notice (QuikSave_OnMsgOpen 0x45b08 / SysMenu_ProcessSave
 *  0x46514 / QuikSave_Render 0x465e4). saveStep per modal frame: frame 0 →
 *  modal open sets saveStep 3 (QuikSave_OnMsgOpen 0x45b28); frame 1 → first
 *  QuikSave render calls SysMenu_ProcessSave 0x4652c/0x465ac changing 3→2 before
 *  painting (paints 'saving'); frame 2 → second QuikSave render, ProcessSave
 *  0x46560/0x46594 persists ending bank + swaps message + step 1 (0x465c0);
 *  keys/dismissal inert until step 1 (QuikSave_KeyPressed 0x45aa4). */
export const ROP2_GAMEOVER_MODAL = Object.freeze({
  bank: 't/T_SYS',
  savingTextId: 0x12, // '콜렉션 저장중' (t/T_SYS entry 18)
  savedTextId: 0x13, // '콜렉션 저장완료' (t/T_SYS entry 19)
  // Approved ROP2-B02: shown in the same popup when SaveEndSwitch returns
  // false; the native done word is published only after a real write.
  failedText: ROP2_SAVE_POPUP.failTexts.collection,
  frame: Object.freeze({ x: 0, y: 177, w: 240, h: 40, style: 1, alphaPct: 0x50 }), // QuikSave_Render 0x46634 CY-0x17 / 0x4661c #0x28 / ip #0x50 / 0x46648 drawPopupFrame_XYWH
  // MenuFrame_setFramePopupList 0x613f4 centers the msg element at y=190 for
  // this 80x20 list (0x61408/0x6140c), then MenuFrame_drawPopupOnlyMsg
  // 0x62f94 adds 4 and draws at lcdW/2 — the popup FRAME y (0x46634) is not
  // the text origin.
  text: Object.freeze({ x: 120, y: 194, color: '#ffffff', mode: 'center' }),
  saveStepForModalFrame: Object.freeze([3, 2, 1]), // frame 0: 3 (open), frame 1: 2 ('saving'), frame >=2: 1 ('saved')
  persistsEndingBankAtModalFrame: 2, // GameData_SaveEndSwitch 0x414d4 at step 2 → 1 (modal frame 2)
  keyAcceptedOnlyAtStep: 1, // QuikSave_KeyPressed 0x45aa4 cmp #1 / bne return
});


/** Input rule + return destination as DATA the host acts on. */
export const ROP2_GAMEOVER_INPUT = Object.freeze({
  inertWhileActive: true, // EventMgr_KeyPressed 0x3d2c0-0x3d2cc: while active != 0xFF every key/touch returns immediately
  acceptedAfterSaveStep1: 'any key or touch (QuikSave_KeyPressed 0x45a8c; touch synthesises key -5 via QuikSave_checkTouchPoint 0x45a78)',
  keyEffect: 'em+0x45c = 4 (0x45aec) + EventMgr_OnMsgEvent restores render/key (0x39b9c); state 4 then tears down after 1 frame',
});


/** Retry rewind (GameFrame_freeGameOver 0x43758-0x43788 + initTimeGameOver
 *  0x435ec): ONLY for ending ids 3..9. NOT a return to title/menu. */
export const ROP2_GAMEOVER_REWIND = Object.freeze({
  ids: Object.freeze([3, 4, 5, 6, 7, 8, 9]), // cmp (u8)(id-3), #6 bhi 0x4378c
  mapToLoad: 15, // 0x43784 mov r2,#0xf / strh
  loadWhat: 4, // 0x43788 LoadFrame_setLoadWhat(4) → in-session MAP CHANGE (LoadFrame_Process 0x5b6f8 @0x5b7dc changeFreeRes+changeLoadRes)
  wipe: Object.freeze({
    npcSwitches: Object.freeze({ idx: Object.freeze([0, 19]), groups: Object.freeze([7, 15]) }), // setSwitchNpc(idx,0,grp) 0x435f0-0x43618 (0..19 x 7..15)
    doorSwitches: Object.freeze({ idx: Object.freeze([0, 9]), groups: Object.freeze([7, 15]) }), // setSwitchDoor 0x43660 (0..9 x 7..15)
    eventSwitchRanges: Object.freeze([Object.freeze([0x58, 0xb9]), Object.freeze([0x33, 0x40])]), // setSwitchEvent 0x436a4-0x436d8 (88..185, 51..64)
    itemRemoveIndexes: Object.freeze([51, 16]), // Item_removeItemIndex i = 0x33 DOWN to 0x10, descending (0x436f8)
    timerOff: true, // GameFrame_TimerOff 0x43224 tail (0x4370c)
  }),
});


/** Ending-gallery unlock + title text (the ONLY persistent artifact is the
 *  30-bit bank; the presentation itself never shows the title natively).
 *  Host feeds the strings in — this module does no I/O. */
export const ROP2_ENDING_TITLE = Object.freeze({
  catalog: 'content.endings', // public/assets2/content.json → `endings[]` (d/DI_5 extraction, .analysis/rop2/assets/catalogs.json group 5, 30 rows {id,title,outline,dsc})
  column: 'title', // row[0].title — e.g. id 7 '엘리베이터 액션', id 25 '상처 자국'
  getters: Object.freeze({
    title: 'GameData_getEndTitle 0x41e08 → CSV_getText(0x56938) csv 5 row=id field 0',
    subject: 'GameData_getEndSubject 0x41df4 → field 1 (outline)',
    dsc: 'GameData_getEndDsc 0x41de0 → field 2',
  }),
  drawnByNativeGameOver: false, // GameFrame_drawGameOver draws NO ending text — the '엔딩N [title]' dialogue line is a port harness string (boot.js routeFinish 0x698), NOT native
  galleryConsumers: 'EndMenu_drawBg 0x73624 / EndDscMenu_drawText 0x73254 (title/subject/dsc after getSwitchEnd 0x40208)',
});


export const ROP2_ENDING_GALLERY = Object.freeze({
  bank: '_switchEnd @0xa1464', // 4 bytes LSB-first: byte = id>>3, mask = 1<<(id&7) (GameData_setSwitchEndOn 0x40c80-0x40ca8)
  validIds: Object.freeze([0, 29]), // getOpenEndCnt 0x40234 loops exactly 30 (cmp #0x1e000000) — ids 30/31 must not exist
  clearFlagOnId: 25, // setSwitchEndOn(25) also GameData_setClearCnt(1) → _isFileExist (0x40cc4)
  persistRule: 'flush only when the modal reaches saveStep 2 → 1 (modal frame 2), never at opcode time (GameData_SaveEndSwitch 0x414d4 from SysMenu_ProcessSave+0x4c)',
});


/** @param {number} endingId @returns {{byte: number, mask: number}} */
export function rop2EndingBit(endingId) {
  if (!Number.isInteger(endingId) || endingId < 0 || endingId > 29) {
    throw new RangeError(`rop2 gameover: ending id ${endingId} outside native 0..29`);
  }
  return { byte: endingId >> 3, mask: 1 << (endingId & 7) }; // 0x40c94/0x40c98
}


/** The two native terminal families op15 vs op70 (event ids arrive through
 *  EITHER; the family comes from the opcode the VM decoded, never the id). */
export const ROP2_TERMINAL_FAMILIES = Object.freeze({
  gameoverScreen: Object.freeze({ opcode: 15, cite: 'EventMgr_onFunctions case15 0x3ed9c → GameFrame_loadGameOver 0x43c98', sites: 79, ids: Object.freeze([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 24, 27]) }),
  quicksavePrompt: Object.freeze({ opcode: 70, cite: 'EventMgr_setSwitch 0x3a964: setSwitchEndOn + QuikSave_OnMsgOpen(1) — NO gameover screen at all', sites: 6, ids: Object.freeze([12, 23, 25, 26, 28, 29]) }),
});


/* ------------------------------------------------------------- state machine */

/** @param {number} v @returns {number} */
export function s8(v) { return ((v & 0xff) << 24) >> 24; }


/** @param {boolean} cond @param {string} msg @returns {void} */
export function require(cond, msg) {
  if (!cond) throw new Error(`rop2 gameover plan: ${msg}`);
}
