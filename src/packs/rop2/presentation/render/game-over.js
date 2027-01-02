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


export { ROP2_GAMEOVER_LCD, ROP2_GAMEOVER_ART, ROP2_GAMEOVER_MOSAIC, ROP2_GAMEOVER_TIMING, ROP2_GAMEOVER_MODAL, ROP2_GAMEOVER_INPUT, ROP2_GAMEOVER_REWIND, ROP2_ENDING_TITLE, ROP2_ENDING_GALLERY, rop2EndingBit, ROP2_TERMINAL_FAMILIES } from './game-over/shared.js';
export { createRoP2GameOverState, rop2GameOverStateAt, advanceRoP2GameOver, rop2GameOverKeyPress, rop2GameOverDestination } from './game-over/state.js';
export { rop2GameOverRenderFrame, rop2GameOverPlanAt } from './game-over/render-plan.js';
export { validateRoP2GameOverAssets, paintRoP2GameOverPlan } from './game-over/validate-paint.js';
