// @ts-check
/* RoP2 (game pack 2) MINIGAME painter — the pure draw-plan mirroring
 *  `MiniGame_Render @0x68620`. No DOM, no host, no VM: it turns a slot-module
 *  state into an ordered plan, validates art fail-closed, and replays the plan
 *  through a canvas 2D context. Same shape as the proven
 *  `src/render/rop2/menu.js`: frozen geometry tables + validator + painter.
 *
 *  Native frame order (contract §RENDER_ORDER, cited to 0x6867c..0x687f0):
 *   1 FillRectRGB(0,0,_lcdG+0x4c,_lcdG+0x4e, black)                0x6867c..0x68690
 *   2 DM_DrawImage(room mt backdrop ctx+0x20 @ (ox,oy), flag 0x12) 0x68694..0x686c4
 *   3 FillRectAlphaRGB(0,0,lcdW,lcdH, alpha 0x50)                   0x686c8..0x686ec
 *   4 GameFrame_drawUI (black letterbox bars + i/IMG_SPACE icon pair) 0x686f0
 *   5 if backImgIdx != −1: DrawImage(imb ctx+0x10 @ (ox,oy))       0x68708..0x68734
 *   6 per-slot renderer (slot module render ops, origin-relative)  0x68744..0x68774
 *   7 ctx[+4] == play → GameFrame_drawTimer(1) else DrawPopUp      0x6877c..0x687f0
 *  The black fill and the wash read the LIVE display words ([r6,#0x4c]/
 *  [r6,#0x4e] @0x6867c..0x68680 / 0x686c8..0x686cc): the plan takes them from
 *  `env.lcdW`/`env.lcdH` and only falls back to the contract.MINIGAME_SCREEN
 *  reference words (audit painters-bake-240x400, F3).
 *  (spec-minigames README's "240×80 band at alpha 0x12" is refuted: the wash is
 *  full-screen at 0x50 — 0x686e0 `mov ip,#0x50` — and 0x12 is the DrawImage
 *  flag at 0x68678.)
 *
 *  (ox,oy) is the constant contract.MINIGAME_ORIGIN (120,200) for EVERY slot
 *  (_resolved-unknowns.md §minigame-ctx-geometry: DM_Initialize @0x37e6c/0x37e64
 *  is the only writer of _lcdG+0x48/+0x4a; ElementPointXY @0x5bec8 does NOT
 *  publish an origin; the ctx+0/+2 "centring" @0x67a18 is a dead store). Both
 *  backdrops blit CENTRE-ANCHORED at that origin via flag 0x12, so the imb's
 *  (33,97) top-left falls out of the anchor, not a per-slot origin.
 */

export { ROP2_MINI_POPUP, DIGI_FLAG_FLASH, ROP2_MINI_HUD } from './minigame/shared.js';
export { describeRoP2MinigameDraw, validateRoP2MinigameArt } from './minigame/plan.js';
export { paintRoP2Minigame } from './minigame/paint-ops.js';
