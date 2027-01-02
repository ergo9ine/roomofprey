// @ts-check
/* RoP2 (game pack 2) NATIVE GAMEOVER presentation — pure, time-parameterised
 *  draw plan. No DOM, no state ownership, no I/O: the host steps the pure
 *  state machine (or calls `rop2GameOverPlanAt(endingId, elapsedMs, …)`),
 *  replays the returned ordered ops with `paintRoP2GameOverPlan`, and acts on
 *  the exported dismissal / destination DATA. Every number is cited to
 *  assets/guest/libroomofprey2.arm32 via .analysis/rop2/spec-port/gameover.md
 *  (symbols .analysis/rop2/native/guest-symbols2.json).
 *
 * Native sources (RoP2 disassembly):
 *  - `GameFrame_loadGameOver 0x43c98`: em+0x45b=0 (active), GM_LoadImage
 *    (i/IMG_GOV @0x860a0), SP_loadSpResS(s/SPR_GA_OV @0x860b0,
 *    i/IMG_GA_OV @0x860c0), tail chageStateGameOver(0).
 *  - `GameFrame_chageStateGameOver 0x42a70`: state=0x45c, counter(0x45d)=0,
 *    sprite cell _cSprGameOver[0x40]=0.
 *  - `GameFrame_drawGameOver 0x437c8`: every frame — DM_FillRectRGB(0,0,240,
 *    400,0x000000) @0x43830 then FOUR GM_DrawEffect blits of IMG_GOV around
 *    (120,200): (59,119) flip 0x10 a0 @0x438b4, (181,119) flip 0x08 a0
 *    @0x43920, (59,281) flip 0x04 a0 @0x439a4, (181,281) flip 0x10 a180
 *    @0x43a18; each clip(0,0) scale 100/100 gray 0 alpha 255 mode 5 anchor
 *    0x12 (GM_CalcAnchorR 0x4adc8: 0x12 applies NO offset → top-left).
 *    GM_DrawImageRotateClip 0x4afb4 + flip table @0x862a0 {10,08,04,0c}:
 *    angle 180 folds flip 0x10 → table[3-0] = 0x0c (both axes).
 *  - State jump table @0x43a30 (base 0x43a38, default 0x43a34): s0 0x43b58
 *    limit 2*SP_getMaxFrame(SPR_GA_OV,a0,d0)=2*7=14; s1 0x43be8 limit 10
 *    (0x43c14 #0xa); s2 0x43acc limit 30 (0x43af8 #0x1e) + DM_FillRectAlphaRGB
 *    (0,0,240,400, alpha=3*counter, rgb 0) @0x43b50; s3/s4 0x43a4c limit 0,
 *    solid DM_FillRectRGB black only.
 *  - Frame tail @0x43a78-0x43c80: counter=(em+0x45d+1)&0xff; stay while
 *    limit >= (s8)counter, else s<=1 → s+1; s2 → s3 AND QuikSave_OnMsgOpen(1)
 *    @0x43c3c-0x43c48; s3 → wait; s4 → GameFrame_freeGameOver @0x43710.
 *    A state therefore runs exactly limit+1 frames: 15+11+31 = 57 frames from
 *    load to the modal (3/15-cited: GameFrame_drawGameOver @0x43a78).
 *  - `QuikSave_OnMsgOpen(1) 0x45b08` + `SysMenu_ProcessSave 0x46514` +
 *    `QuikSave_Render 0x465e4` + `QuikSave_KeyPressed 0x45a8c`: the modal of
 *    saveload.md — saveStep 3→2 on the first render frame (paints
 *    t/T_SYS[0x12] '콜렉션 저장중'), write (GameData_SaveEndSwitch @0x414d4)
 *    + message swap to t/T_SYS[0x13] '콜렉션 저장완료' + step 1 on the second,
 *    keys inert until step 1; an accepted key writes em+0x45c=4 @0x45aec and
 *    restores the EventMgr handlers (EventMgr_OnMsgEvent @0x39b9c). Popup
 *    geometry from QuikSave_Render @0x4661c-0x46648: drawPopupFrame_XYWH(0,
 *    CY-0x17=177, 240, 0x28=40, style 1, alpha 0x50) + drawPopupOnlyMsg
 *    #FFFFFF.
 *  - `GameFrame_freeGameOver 0x43710`: active=0xFF; release SPR_GA_OV +
 *    IMG_GOV; if (u8)(em+0x45e - 3) <= 6 (ids 3..9): GameFrame_initTimeGameOver
 *    0x435ec wipe + _mapToLoad=15 @0x43784 + LoadFrame_setLoadWhat(4) @0x43788
 *    — an in-session MAP CHANGE (LoadFrame_Process 0x5b6f8 loadWhat4 →
 *    changeFreeRes+changeLoadRes @0x5b7dc), NOT a title/menu return.
 *  - `EventMgr_KeyPressed 0x3d29c-0x3d2cc`: EVERY key/touch is inert while
 *    active != 0xFF; `EventMgr_Render 0x3fb78`: the whole render is
 *    drawGameOver only (no room/HUD/dialogue).
 *  - `s/SPR_GA_OV` (manifest record 748, 984 B exact EOF): 2 actions;
 *    action0 1 dir x 8 cells (getMaxFrame 7 → state0 limit 14), action1 1 dir
 *    x 1 cell. `i/IMG_GOV` (record 62) = ONE 122x162 child; `i/IMG_GA_OV`
 *    (record 59) = 7 children 11x14,11x14,11x13,12x14,10x13,11x14,12x14.
 */

import {
  drawSpriteCell,
  resolveDrawnCell,
  getMaxFrame } from './sprite.js';
import { paintWidePartOp } from './effects.js';
import { blitRop2Image, blitRop2SpritePart, hasFbBlit } from './rop2-draw.js';
import { rop2HfGetWidth } from './text.js';
import { paintRoP2PopupFrameStyle1 } from './title.js';
import { ROP2_SAVE_POPUP } from './secondary.js';
import { alphaFraction,
} from '../../../../platform/primitives/alpha-domains.js';
import { dmFillRectRGB, dmFillRectAlphaRGB } from './prim565.js';
import { applyAnchor } from '../../../../platform/primitives/anchors.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../domain/patches/policy.js';

/**
 * @typedef {object} GameOverState
 * @property {number} endingId
 * @property {number} active
 * @property {number} state
 * @property {number} counter
 * @property {number} spriteCell
 * @property {number} frame
 * @property {number | null} modalFrame
 * @property {number | null} saveStep
 * @property {boolean} saveFailed
 * @property {boolean} keyAccepted
 * @property {boolean} freed
 *
 * @typedef {object} GameOverTexts
 * @property {string} saving
 * @property {string} saved
 * @property {string} [failed]
 *
 * @typedef {object} GameOverRenderOptions
 * @property {GameOverTexts | null} [texts]
 * @property {Record<string, any> | null} [endingTitle]
 * @property {any} [policy]
 *
 * @typedef {object} GameOverPlanAtOptions
 * @property {number} [gameTickMs]
 * @property {number} [tickPhase]
 * @property {number | null} [keyElapsedMs]
 * @property {GameOverTexts | null} [texts]
 * @property {Record<string, any> | null} [endingTitle]
 * @property {any} [policy]
 *
 * @typedef {object} GameOverPlan
 * @property {string} kind
 * @property {string} phase
 * @property {number} endingId
 * @property {number} state
 * @property {number} counter
 * @property {number} frame
 * @property {number} spriteCell
 * @property {number | null} modalFrame
 * @property {number | null} saveStep
 * @property {boolean} saveFailed
 * @property {Array<Record<string, any>>} draws
 * @property {Record<string, any> | null} endingTitle
 *
 * @typedef {object} GameOverDestination
 * @property {string} kind
 * @property {number} [mapToLoad]
 * @property {number} [loadWhat]
 * @property {any} [wipe]
 * @property {boolean} [rewind]
 * @property {string} cite
 */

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
function s8(v) { return ((v & 0xff) << 24) >> 24; }

/** @param {boolean} cond @param {string} msg @returns {void} */
function require(cond, msg) {
  if (!cond) throw new Error(`rop2 gameover plan: ${msg}`);
}

/** loadGameOver (0x43c98) + chageStateGameOver(0) (0x42a70). `endingId` is
 *  (s8)arg % 100 as the VM already decodes (0x3edd0 mov #0x64).
 * @param {number} endingId
 * @returns {GameOverState}
 */
export function createRoP2GameOverState(endingId) {
  require(Number.isInteger(endingId) && endingId >= 0 && endingId <= 255, `bad ending id ${endingId}`);
  return {
    endingId,
    active: 0, // em+0x45b (0xFF = inactive; 0x43cc0 strb 0)
    state: 0, // em+0x45c
    counter: 0, // em+0x45d
    spriteCell: 0, // _cSprGameOver[0x40]
    frame: 0, // frames drawn since load
    modalFrame: null, // frames of the QuikSave modal once opened
    saveStep: null, // _saveStep 3/2/1 while the modal is open
    saveFailed: false, // Approved ROP2-B02: the SaveEndSwitch write returned false
    keyAccepted: false, // QuikSave_KeyPressed → state 4 latch
    freed: false, // freeGameOver ran — a dead screen never re-steps
  };
}

/** Native s0 sprite-cell chain: SP_drawSprite clamps an out-of-range cell to
 *  0 and RETURNS it (0x72024-0x72058), the caller stores the return back, then
 *  ++ only on ticks where (MainFrame flags & 1) === 0 (0x43bc8/0x43bd4).
 * @param {number} tickPhase
 * @returns {number[]}
 */
function logoCellSequence(tickPhase) {
  const cells = [];
  let cell = 0;
  for (let k = 0; k <= ROP2_GAMEOVER_TIMING.stateLimits[0]; k += 1) {
    const drawn = s8(cell) > ROP2_GAMEOVER_TIMING.logoMaxFrame ? 0 : cell; // SP_drawSprite clamp
    cells.push(drawn);
    cell = drawn;
    if (((tickPhase + k) & ROP2_GAMEOVER_TIMING.spriteAdvanceGate) === 0) cell = (cell + 1) & 0xff;
  }
  return cells;
}

/** Deterministic state at an absolute frame index (0 = first drawn frame
 *  after load). `tickPhase` = the MainFrame tick parity at load (0 advances
 *  s0 on even frames). `keyFrame` = absolute frame in which an accepted key
 *  fired (a modal frame >= 1), or null. Pure recompute, no hidden state.
 * @param {number} endingId
 * @param {number} frame
 * @param {{tickPhase?: number, keyFrame?: number | null}} [opts]
 * @returns {GameOverState}
 */
export function rop2GameOverStateAt(endingId, frame, { tickPhase = 0, keyFrame = null } = {}) {
  require(Number.isInteger(frame) && frame >= 0, `bad frame ${frame}`);
  require(Number.isInteger(tickPhase), `bad tickPhase ${tickPhase}`);
  const t = ROP2_GAMEOVER_TIMING;
  const cells = logoCellSequence(tickPhase);
  if (frame < t.stateFrames[0]) {
    return { ...createRoP2GameOverState(endingId), frame, counter: frame, spriteCell: cells[frame] };
  }
  if (frame < t.stateFrames[0] + t.stateFrames[1]) {
    return { ...createRoP2GameOverState(endingId), state: 1, frame, counter: frame - t.stateFrames[0], spriteCell: 0 };
  }
  if (frame < t.preModalFrames) {
    return { ...createRoP2GameOverState(endingId), state: 2, frame, counter: frame - t.stateFrames[0] - t.stateFrames[1], spriteCell: 0 };
  }
  const modalFrame = frame - t.preModalFrames;
  const keyAt = Number.isInteger(keyFrame) ? keyFrame : null;
  if (keyAt !== null && frame > keyAt) {
    return { ...createRoP2GameOverState(endingId), state: 4, frame, counter: 0, spriteCell: 0, modalFrame, saveStep: 1, keyAccepted: true };
  }
  let saveStep = 3;
  if (modalFrame >= 2) {
    saveStep = 1; // SysMenu_ProcessSave 0x46560/0x46594 step 2 -> 1 (persists ending bank)
  } else if (modalFrame === 1) {
    saveStep = 2; // SysMenu_ProcessSave 0x4652c/0x465ac step 3 -> 2 on first QuikSave render
  }
  return {
    ...createRoP2GameOverState(endingId),
    state: 3, frame, counter: modalFrame, spriteCell: 0,
    modalFrame,
    saveStep,
  };
}

/** One rendered frame of the machine (the host calls once per due game frame,
 *  like stepRoP2Title). `frameFlags` = MainFrame_Get()->flags (bit 0 gates the
 *  s0 cell advance). Returns {state, events}. Events the host acts on:
 *  'modal-open' | 'ending-bank-persist' | 'dismissed' | 'teardown'.
 * @param {GameOverState} prev
 * @param {number} [frameFlags]
 * @returns {{state: GameOverState, events: string[]}}
 */
export function advanceRoP2GameOver(prev, frameFlags = 0) {
  if (prev.freed) return { state: prev, events: [] };
  const state = { ...prev };
  const events = /** @type {string[]} */ ([]);
  const limit = ROP2_GAMEOVER_TIMING.stateLimits[state.state];
  const next = (state.counter + 1) & 0xff; // 0x43a88
  if (state.state === 0) {
    // SP_drawSprite clamps an out-of-range cell to 0 and returns it
    // (0x72024-0x72058), the caller stores the return back.
    const drawn = state.spriteCell > ROP2_GAMEOVER_TIMING.logoMaxFrame ? 0 : state.spriteCell;
    state.spriteCell = drawn; // 0x43bb8 str ret
    if ((frameFlags & ROP2_GAMEOVER_TIMING.spriteAdvanceGate) === 0) state.spriteCell = (drawn + 1) & 0xff; // 0x43bc8/0x43bd4
  } else if (state.state === 1 || state.state === 2) {
    state.spriteCell = 0; // action1 has a single cell: returned(0)+1, always redrawn as 0 (0x43c30)
  }
  state.frame += 1;
  if (state.state === 3) {
    // 0x43a4c limit 0: counter keeps ticking but the transition branch does
    // NOTHING — state 3 waits for the QuikSave key (0x43ab8 routes only s<=2).
    state.counter = next; // 0x43a94
    if (Number.isInteger(state.modalFrame)) {
      state.modalFrame = /** @type {number} */ (state.modalFrame) + 1;
      if (state.modalFrame === 1 && state.saveStep === 3) {
        state.saveStep = 2; // SysMenu_ProcessSave 0x4652c/0x465ac: 3 -> 2 on first QuikSave render
      } else if (/** @type {number} */ (state.modalFrame) >= ROP2_GAMEOVER_MODAL.persistsEndingBankAtModalFrame && state.saveStep !== 1) {
        state.saveStep = 1; // SysMenu_ProcessSave 0x46560/0x46594: 2 -> 1 + write on following render
        events.push('ending-bank-persist');
      }
    }
    return { state, events };
  }
  if (limit < 0 || limit >= next) {
    state.counter = next; // stay (0x43a9c bge 0x43c4c)
    return { state, events };
  }
  // transition frame (the limit+1'th draw already happened via the plan)
  if (state.state <= 1) {
    state.state += 1;
    state.counter = 0;
    state.spriteCell = 0; // chageStateGameOver zeroes cell (0x42a94)
  } else if (state.state === 2) {
    state.state = 3; // 0x43c3c chageStateGameOver(3)
    state.counter = 0;
    state.spriteCell = 0;
    state.modalFrame = 0; // QuikSave_OnMsgOpen(1) 0x43c48: saveStep 3, 'saving' paints this frame (ProcessSave 3→2 ran at the top of QuikSave_Render)
    state.saveStep = 3;
    events.push('modal-open');
  } else if (state.state === 4) {
    state.freed = true; // GameFrame_freeGameOver 0x43710
    state.active = 0xff;
    events.push('teardown');
    return { state, events };
  }
  return { state, events };
}

/** Key/touch delivery. Natively INERT while the modal is open but not yet at
 *  saveStep 1 (QuikSave_KeyPressed 0x45aa4) and inert for every non-modal
 *  gameover frame (EventMgr_KeyPressed 0x3d2cc). Returns {state, accepted}.
 * @param {GameOverState} prev
 * @returns {{state: GameOverState, accepted: boolean}}
 */
export function roP2GameOverKeyPress(prev) {
  if (prev.freed) return { state: prev, accepted: false };
  if (prev.state === 3 && prev.saveStep === 1) {
    return { state: { ...prev, state: 4, counter: 0, spriteCell: 0, keyAccepted: true }, accepted: true }; // 0x45aec strb #4,[em+0x45c]
  }
  return { state: prev, accepted: false };
}

/** Where the terminal hands control back (GameFrame_freeGameOver 0x43710).
 * @param {number} endingId
 * @returns {GameOverDestination}
 */
export function rop2GameOverDestination(endingId) {
  require(Number.isInteger(endingId) && endingId >= 0 && endingId <= 29, `bad ending id ${endingId}`);
  if (endingId >= ROP2_GAMEOVER_REWIND.ids[0] && endingId <= ROP2_GAMEOVER_REWIND.ids[6]) {
    return Object.freeze({
      kind: 'rewind',
      mapToLoad: ROP2_GAMEOVER_REWIND.mapToLoad,
      loadWhat: ROP2_GAMEOVER_REWIND.loadWhat,
      wipe: ROP2_GAMEOVER_REWIND.wipe,
      cite: 'GameFrame_freeGameOver 0x43758-0x43788 + initTimeGameOver 0x435ec',
    });
  }
  return Object.freeze({ kind: 'script-resume', rewind: false, cite: 'freeGameOver 0x4378c else-branch: release art, script resumes (tickMovie 0x3dfd0 unblocks when active==0xFF)' });
}

/* ------------------------------------------------------------------ draw plan */

/** @returns {Array<Record<string, any>>} */
function backgroundDraws() {
  const o = /** @type {Array<Record<string, any>>} */ ([{ kind: 'fill', x: 0, y: 0, w: ROP2_GAMEOVER_LCD.W, h: ROP2_GAMEOVER_LCD.H, color: '#000000' }]); // 0x43830
  for (const b of ROP2_GAMEOVER_MOSAIC.blits) {
    o.push({ kind: 'mosaic', bank: 'GOV', child: ROP2_GAMEOVER_ART.mosaic.child, x: b.x, y: b.y, flip: b.flip, mirrorX: b.mirrorX, mirrorY: b.mirrorY, angle: /** @type {any} */ (b).angle ?? 0, anchor: ROP2_GAMEOVER_MOSAIC.anchor });
  }
  return o;
}

/** Ordered ops for the frame that the state snapshot is about to render —
 *  EXACTLY the native per-frame order (background first, state op second,
 *  fade/third-black/modal last). `texts` MUST be supplied by the host for any
 *  frame that shows the modal: { saving: content.textBanks['t/T_SYS'].entries[0x12],
 *  saved: …[0x13] } — the module never reads I/O. `endingTitle` (optional,
 *  content.endings row title via ROP2_ENDING_TITLE) is echoed as RECEIPT DATA
 *  only — native drawGameOver draws no ending text.
 * @param {GameOverState} state
 * @param {GameOverRenderOptions} [opts]
 * @returns {GameOverPlan}
 */
export function roP2GameOverRenderFrame(state, { texts = null, endingTitle = null } = {}) {
  require(!state.freed, 'freed gameover state renders nothing (teardown already ran)');
  const policy = arguments[1]?.policy ?? null;
  const t = ROP2_GAMEOVER_TIMING;
  const draws = backgroundDraws();
  const phase = buildGameOverPhaseDraws(state, t, policy, draws);
  appendGameOverModalDraws(draws, state, texts);
  return {
    kind: 'rop2-native-gameover',
    phase,
    endingId: state.endingId,
    state: state.state,
    counter: state.counter,
    frame: state.frame,
    spriteCell: state.spriteCell,
    modalFrame: state.modalFrame,
    saveStep: state.saveStep,
    saveFailed: state.saveFailed === true,
    draws,
    endingTitle: endingTitle && typeof endingTitle.title === 'string' ? Object.freeze({ ...endingTitle }) : null, // receipt data only — never drawn (ROP2_ENDING_TITLE.drawnByNativeGameOver === false)
  };
}

/**
 * @param {GameOverState} state
 * @param {typeof ROP2_GAMEOVER_TIMING} t
 * @param {any} policy
 * @returns {{alpha: number, maxFade: number}}
 */
function computeGameOverFadeAlpha(state, t, policy) {
  const resolved = resolveRoP2PatchPolicy(policy);
  // Approved ROP2-B22 (S17-R7-01): scale state-2 fade alpha across 0..100% before state-3 black.
  if (applyRoP2Patch(resolved, 'ROP2-B22', 'GameFrame_drawGameOver:full-fade-alpha', { counter: state.counter })) {
    const limit = t.stateLimits[2] || 30;
    return { alpha: Math.min(100, Math.round((state.counter * 100) / limit)), maxFade: 100 };
  }
  return { alpha: t.fadeAlphaPerFrame * state.counter, maxFade: t.fadeAlphaLast }; // 0x43b38 3*counter
}

/** @param {any} policy @returns {number} */
function maxGameOverFadeAlpha(policy) {
  return resolveRoP2PatchPolicy(policy).isEnabled('ROP2-B22') ? 100 : ROP2_GAMEOVER_TIMING.fadeAlphaLast;
}

/**
 * @param {GameOverState} state
 * @param {typeof ROP2_GAMEOVER_TIMING} t
 * @param {any} policy
 * @param {Array<Record<string, any>>} draws
 * @returns {string}
 */
function buildGameOverPhaseDraws(state, t, policy, draws) {
  if (state.state === 0) {
    const cell = state.spriteCell > t.logoMaxFrame ? 0 : state.spriteCell;
    require(cell >= 0 && cell <= t.logoMaxFrame, `logo cell ${cell} outside 0..${t.logoMaxFrame}`);
    draws.push({ kind: 'logo', sprite: 'GA_OV', action: 0, dir: 0, cell, x: ROP2_GAMEOVER_LCD.CX, y: ROP2_GAMEOVER_LCD.CY, flags: ROP2_GAMEOVER_ART.drawFlags }); // 0x43bb4
    return 'logo-in';
  }
  if (state.state === 1) {
    draws.push({ kind: 'logo', sprite: 'GA_OV', action: 1, dir: 0, cell: 0, x: ROP2_GAMEOVER_LCD.CX, y: ROP2_GAMEOVER_LCD.CY, flags: ROP2_GAMEOVER_ART.drawFlags }); // 0x43c2c
    return 'logo-static';
  }
  if (state.state === 2) {
    draws.push({ kind: 'logo', sprite: 'GA_OV', action: 1, dir: 0, cell: 0, x: ROP2_GAMEOVER_LCD.CX, y: ROP2_GAMEOVER_LCD.CY, flags: ROP2_GAMEOVER_ART.drawFlags });
    const { alpha, maxFade } = computeGameOverFadeAlpha(state, t, policy);
    require(alpha >= t.fadeAlphaFirst && alpha <= maxFade, `fade alpha ${alpha} outside ${t.fadeAlphaFirst}..${maxFade}`);
    draws.push({ kind: 'fade', x: 0, y: 0, w: ROP2_GAMEOVER_LCD.W, h: ROP2_GAMEOVER_LCD.H, color: '#000000', alphaPct: alpha }); // DM_FillRectAlphaRGB 0x43b50 — PERCENT slot (0x33d14 x255/100 divide), NOT a byte
    return 'fade';
  }
  if (state.state === 3 || state.state === 4) {
    draws.push({ kind: 'black', x: 0, y: 0, w: ROP2_GAMEOVER_LCD.W, h: ROP2_GAMEOVER_LCD.H, color: '#000000' }); // 0x43a64 solid DM_FillRectRGB
    if (state.state === 4) return 'dismiss';
    if (state.saveFailed === true) return 'save-failed';
    return state.saveStep === 1 ? 'saved' : 'saving';
  }
  throw new Error(`rop2 gameover plan: unknown state ${state.state}`);
}

/**
 * @param {Array<Record<string, any>>} draws
 * @param {GameOverState} state
 * @param {GameOverTexts | null} texts
 * @returns {void}
 */
function appendGameOverModalDraws(draws, state, texts) {
  if (state.state !== 3 || state.modalFrame === null) return;
  const m = ROP2_GAMEOVER_MODAL;
  require(/** @type {boolean} */ (texts && typeof texts.saving === 'string' && typeof texts.saved === 'string'),
    'host must supply texts {saving: t/T_SYS[0x12], saved: t/T_SYS[0x13]} for modal frames (no I/O in this module)');
  const hostTexts = /** @type {GameOverTexts} */ (texts);
  // Approved ROP2-B02: a failed SaveEndSwitch keeps the native done step
  // but swaps only the message word.
  if (state.saveFailed === true) {
    require(typeof hostTexts.failed === 'string' && hostTexts.failed.length > 0,
      'host must supply texts.failed for a failed collection save');
  }
  const message = state.saveFailed === true ? hostTexts.failed : (state.saveStep === 1 ? hostTexts.saved : hostTexts.saving);
  draws.push({ kind: 'popup-frame', ...m.frame }); // QuikSave_Render 0x46648
  draws.push({ kind: 'popup-msg', x: m.text.x, y: m.text.y, text: message, color: m.text.color, mode: m.text.mode, textId: state.saveFailed === true ? null : (state.saveStep === 1 ? m.savedTextId : m.savingTextId) });
}

/** Time-parameterised convenience over the pure machine: (endingId,
 *  elapsedMs) → the plan for that instant. One native frame per gameTickMs.
 *  `keyElapsedMs`: absolute time of the first ACCEPTED key (modal frames >=
 *  2 only — earlier keys are inert), or null while waiting.
 * @param {number} endingId
 * @param {number} elapsedMs
 * @param {GameOverPlanAtOptions} [opts]
 * @returns {Record<string, any>}
 */
export function rop2GameOverPlanAt(endingId, elapsedMs, {
  gameTickMs, tickPhase = 0, keyElapsedMs = null, texts = null, endingTitle = null, policy = null,
} = {}) {
  if (!(Number.isFinite(gameTickMs) && /** @type {number} */ (gameTickMs) > 0)) throw new RangeError('rop2 gameover: gameTickMs > 0 required (host frame pitch)');
  if (!(Number.isFinite(elapsedMs) && elapsedMs >= 0)) throw new RangeError(`rop2 gameover: bad elapsedMs ${elapsedMs}`);
  const frame = Math.floor(elapsedMs / /** @type {number} */ (gameTickMs));
  const keyFrame = Number.isFinite(keyElapsedMs) && keyElapsedMs !== null ? Math.floor(/** @type {number} */ (keyElapsedMs) / /** @type {number} */ (gameTickMs)) : null;
  if (keyFrame !== null) require(keyFrame >= ROP2_GAMEOVER_TIMING.preModalFrames + 2, 'a key before the modal reaches saveStep 1 is inert — pass the ACCEPTED key frame only');
  const state = rop2GameOverStateAt(endingId, frame, { tickPhase, keyFrame });
  if (frame > (keyFrame !== null ? keyFrame : Infinity) + ROP2_GAMEOVER_TIMING.dismissFramesAfterKey) {
    return { ...roP2GameOverRenderFrame(rop2GameOverStateAt(endingId, /** @type {number} */ (keyFrame) + 1, { tickPhase, keyFrame }), { texts, endingTitle, policy }), finished: true, destination: rop2GameOverDestination(endingId) };
  }
  return { ...roP2GameOverRenderFrame(state, { texts, endingTitle, policy }), finished: false, destination: null };
}

/* ------------------------------------------------------------------- validate */

/** Fail closed: a malformed art binding THROWS — the painter never silently
 *  draws nothing. `assets` = {
 *    banks: { GOV: [surface 122x162] },
 *    sprites: { GA_OV: parseSpriteRecord(s/SPR_GA_OV) },
 *    spriteImages: { GA_OV: [7 child surfaces] },
 *    font: { font, layout, drawPage } // required iff the plan carries text ops
 *  } */
/**
 * @param {Record<string, any>} assets
 * @param {string[]} missing
 * @returns {void}
 */
function validateGameOverMosaicAsset(assets, missing) {
  const img = assets.banks?.GOV?.[ROP2_GAMEOVER_ART.mosaic.child];
  const want = ROP2_GAMEOVER_ART.mosaic;
  if (!img) missing.push(`raster ${want.name}[${want.child}]`);
  else if (img.width !== want.width || img.height !== want.height) missing.push(`${want.name} size ${img.width}x${img.height} != ${want.width}x${want.height}`);
}

/**
 * @param {GameOverPlan} plan
 * @param {Record<string, any>} assets
 * @param {string[]} missing
 * @returns {void}
 */
function validateGameOverLogoAsset(plan, assets, missing) {
  const rec = assets.sprites?.GA_OV;
  if (!rec) { missing.push(`sprite ${ROP2_GAMEOVER_ART.logo.definition}`); return; }
  if (rec.exactEof !== true) missing.push('s/SPR_GA_OV not parsed to exact EOF');
  if (rec.header?.actionCount !== 2) missing.push(`s/SPR_GA_OV actionCount ${rec.header?.actionCount} != 2`);
  if (getMaxFrame(rec, 0, 0) !== ROP2_GAMEOVER_TIMING.logoMaxFrame) missing.push(`SP_getMaxFrame(0,0) ${getMaxFrame(rec, 0, 0)} != 7`);
  if (getMaxFrame(rec, 1, 0) !== 0) missing.push(`SP_getMaxFrame(1,0) ${getMaxFrame(rec, 1, 0)} != 0`);
  const images = assets.spriteImages?.GA_OV;
  if (!Array.isArray(images) || images.length < 7) { missing.push(`container ${ROP2_GAMEOVER_ART.logo.container} needs 7 glyph children`); return; }
  for (const d of plan.draws) {
    if (d.kind !== 'logo') continue;
    const cell = rec.getCell?.(d.action, d.dir, d.cell);
    if (!cell) { missing.push(`s/SPR_GA_OV cell act${d.action}/${d.cell} missing`); continue; }
    for (const p of cell.parts) {
      if (!p.skip && !images[p.child]) missing.push(`${ROP2_GAMEOVER_ART.logo.container}[${p.child}] missing (cell ${d.action}/${d.cell})`);
    }
  }
}

/**
 * @param {GameOverPlan} plan
 * @param {number} maxFade
 * @param {string[]} missing
 * @returns {void}
 */
function validateGameOverDraws(plan, maxFade, missing) {
  for (const d of plan.draws) {
    if (d.kind === 'popup-msg' && typeof d.text !== 'string') missing.push(`popup text must come from the host bank, got ${String(d.text)}`);
    if (d.kind === 'fade' && !(Number.isInteger(d.alphaPct) && d.alphaPct >= 0 && d.alphaPct <= maxFade)) missing.push(`fade alpha ${d.alphaPct} outside 0..${maxFade}`);
  }
}

/**
 * @param {GameOverPlan} plan
 * @param {Record<string, any>} [assets]
 * @param {{policy?: any} | null} [opts]
 * @returns {boolean}
 */
export function validateRoP2GameOverAssets(plan, assets = {}, opts = null) {
  require(plan && plan.kind === 'rop2-native-gameover' && Array.isArray(plan.draws), 'not a rop2 gameover plan');
  const missing = /** @type {string[]} */ ([]);
  const has = { mosaic: false, logo: false, text: false };
  for (const d of plan.draws) {
    if (d.kind === 'mosaic') has.mosaic = true;
    if (d.kind === 'logo') has.logo = true;
    if (d.kind === 'popup-msg' || d.kind === 'ending-title') has.text = true;
  }
  if (has.mosaic) validateGameOverMosaicAsset(assets, missing);
  if (has.logo) validateGameOverLogoAsset(plan, assets, missing);
  if (has.text && !(assets.font?.font && typeof assets.font.layout === 'function' && typeof assets.font.drawPage === 'function')) {
    missing.push('hf-font {font, layout, drawPage} (never substitute a system font)');
  }
  validateGameOverDraws(plan, maxGameOverFadeAlpha(opts?.policy), missing);
  if (missing.length) throw new Error(`rop2 gameover art unavailable: ${missing.join(', ')}`);
  return true;
}

/* -------------------------------------------------------------------- paint */

/** One IMG_GOV mosaic tile (GameFrame_drawGameOver 0x4387c-0x43a18): anchor
 *  offset + mirror flips ride the shared rop2 blitter (fb fast path, or the
 *  save/translate/scale fallback with identical pixel math).
 * @param {Record<string, any>} ctx
 * @param {Record<string, any>} d
 * @param {Record<string, any>} assets
 * @returns {void}
 */
function paintGameOverMosaic(ctx, d, assets) {
  const img = assets.banks.GOV[ROP2_GAMEOVER_ART.mosaic.child];
  const [ax, ay] = applyAnchor(d.x, d.y, img.width, img.height, d.anchor ?? ROP2_GAMEOVER_MOSAIC.anchor);
  if (hasFbBlit(ctx)) {
    blitRop2Image(ctx, img, ax, ay, { flipH: Boolean(d.mirrorX), flipV: Boolean(d.mirrorY) });
    return;
  }
  ctx.save();
  ctx.translate(ax + (d.mirrorX ? img.width : 0), ay + (d.mirrorY ? img.height : 0));
  ctx.scale(d.mirrorX ? -1 : 1, d.mirrorY ? -1 : 1);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

/** SPR_GA_OV logo cell parts (state0 0x43bb4 / state1-2 0x43c2c): wide parts
 *  ride the shared 565 rasterizer, mirror/plain parts blit straight — all
 *  through blitRop2SpritePart. Returns the drawn cell + part count.
 * @param {Record<string, any>} ctx
 * @param {Record<string, any>} d
 * @param {Record<string, any>} assets
 * @returns {{drawn: number, parts: number}}
 */
function paintGameOverLogo(ctx, d, assets) {
  const rec = assets.sprites.GA_OV;
  const children = assets.spriteImages.GA_OV;
  const images = [{ children: children.map((/** @type {any} */ c) => ({ width: c.width, height: c.height })) }];
  const drawn = resolveDrawnCell(rec, d.action, d.dir, d.cell).drawnCell;
  const frame = drawSpriteCell(rec, images, { action: d.action, dir: d.dir, cell: drawn, x: d.x, y: d.y, flags: d.flags, firstFrame: false });
  let n = 0;
  for (const part of frame.parts) {
    const surface = children[part.child];
    if (!surface) throw new Error(`rop2 gameover paint: i/IMG_GA_OV child ${part.child} missing`);
    // part.left/top is the NATIVE draw box (room-paint §1.3): the
    // Unknowns #5 note ("p5/p7 size/alpha semantics unresolved") is
    // RESOLVED — p5 = the Y scale and p7 = the alpha BYTE, and the
    // placement rule is 100/100 top-left, centred when scaled/gray,
    // transposed at 90/270. SPR_GA_OV carries 80 wide parts; they now
    // ride the shared 565 rasterizer (DM_DrawEffect @0x3662c), not an
    // anchored box blit.
    if (!Number.isInteger(part.left) || !Number.isInteger(part.top)) {
      throw new Error(`rop2 gameover paint: i/IMG_GA_OV child ${part.child} part box unresolved (no child w/h)`);
    }
    blitRop2SpritePart(ctx, part, surface, { paintWidePartOp, tag: 'gameover' });
    n += 1;
  }
  return { drawn, parts: n };
}

/** Execute a frozen plan on a 240x400 logical 2D context. Validates EVERY op
 *  before touching the context. Mirror convention: flip 0x08 = horizontal,
 *  0x04 = vertical, 0x0c = both (ROP2_GAMEOVER_MOSAIC header comment).
 * @param {Record<string, any>} ctx
 * @param {GameOverPlan} plan
 * @param {Record<string, any>} [assets]
 * @returns {{kind: string, phase: string, endingId: number, frame: number, ops: Array<Record<string, any>>}}
 */
export function paintRoP2GameOverPlan(ctx, plan, assets = {}) {
  validateRoP2GameOverAssets(plan, assets);
  const audit = /** @type {{kind: string, phase: string, endingId: number, frame: number, ops: Array<Record<string, any>>}} */ ({ kind: plan.kind, phase: plan.phase, endingId: plan.endingId, frame: plan.frame, ops: [] });
  ctx.save();
  for (const d of plan.draws) {
    switch (d.kind) {
      case 'fill':
      case 'black': {
        dmFillRectRGB(ctx, d.x, d.y, d.w, d.h, d.color); // DM_FillRectRGB 0x43830/0x43a74, 565-exact colour
        audit.ops.push({ kind: d.kind });
        break;
      }
      case 'fade': {
        alphaFraction(d, 'GameFrame_drawGameOver 0x43b50 DM_FillRectAlphaRGB percent'); // 3*counter 0..90 PERCENT
        dmFillRectAlphaRGB(ctx, d.x, d.y, d.w, d.h, d.alphaPct, d.color); // 565-exact
        audit.ops.push({ kind: 'fade', alphaPct: d.alphaPct });
        break;
      }
      case 'mosaic': {
        paintGameOverMosaic(ctx, d, assets);
        audit.ops.push({ kind: 'mosaic', x: d.x, y: d.y, flip: d.flip });
        break;
      }
      case 'logo': {
        const { drawn, parts } = paintGameOverLogo(ctx, d, assets);
        audit.ops.push({ kind: 'logo', action: d.action, cell: drawn, parts });
        break;
      }
      case 'popup-frame': {
        paintRoP2PopupFrameStyle1(ctx, /** @type {any} */ (d)); // drawPopupFrame_XYWH 0x62618 style-1 bands, alphaPct 0x50
        audit.ops.push({ kind: 'popup-frame', x: d.x, y: d.y, w: d.w, h: d.h });
        break;
      }
      case 'popup-msg': {
        const w = rop2HfGetWidth(d.text);
        const drawX = d.x - (w >> 1); // HF_DrawTextAnchorH mode 1 centre (0x55f84)
        const { font, layout, drawPage } = assets.font;
        const laid = layout(d.text, { font, width: 1000, maxLines: 1, lineHeight: 15, defaultColor: d.color });
        const page = laid?.pages?.[0];
        if (!page) throw new Error('rop2 gameover paint: popup text laid out to no page');
        drawPage(ctx, font, page, drawX, d.y, { lineHeight: 15 });
        audit.ops.push({ kind: 'popup-msg', x: drawX, y: d.y, text: d.text });
        break;
      }
      default:
        throw new Error(`rop2 gameover paint: unknown op ${d.kind}`);
    }
  }
  ctx.restore();
  return audit;
}
