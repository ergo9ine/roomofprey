// @ts-check
/* GAME-PACK 3 (RoP3) TITLE surface — pure, ordered draw-plan + key handling.
 *  ~55% reusable from src/render/rop2/title.js (same SHAPE: black fill, title
 *  sprite at centre, press sprite below it, logo blits, version string, any-key
 *  to advance), but RoP3's own art records, offsets, anchors and — critically —
 *  a DIFFERENT exit: Title_goNextState @0x3fedc ALWAYS hands off via
 *  LoadFrame_setLoadWhat(5) = the MAIN MENU. The GameData_isExistKGData / NetMenu
 *  branch at 0x3fef8 is UNREACHABLE (0x3fef4 is an unconditional `b`), so the
 *  KG/net exit path is NOT implemented — it is dead code.
 *
 *  Cited (`.analysis/rop3/spec-port/shell-surfaces.md` step 5 + Title_Initialize
 *  @0x406bc / Title_Render @0x3ff88 / Title_drawUDGra @0x3fc14 / Title_KeyPressed
 *  @0x3ff44 / Title_changeSprMot @0x3f8dc / Title_goNextState @0x3fedc). The GM
 *  ANCHORS (0x11 / 0x21 / 9) resolve through `_ERRATA.md` §2, NOT RoP2's rule.
 *
 *  This module emits DRAW OPS (kind/x/y/anchor/…) and a motion step; it never
 *  touches the DOM or the sprite part-anchor math (sprite.js owns that).
 */

import { ROP3_SCREEN } from '../../domain/data/touch-layout.js';
import { ROP3_LOADWHAT, gmAnchorTopLeft } from '../ui/frames.js';
import { drawSpriteCell3 } from './sprite.js';
import { ROP3_LEAF565, rop3Css565, paintWidePartOp } from './prim565.js';
import { blitRop3Image, blitRop3SpritePart } from './rop3-draw.js';
import { rop3Cells, rop3DrawWalk, rop3DrawGlyph, rop3DrawOutlineGlyphs } from './textbox.js';

/* _lcdG metrics (DM_Initialize @0x3f5e0). _lcdG[0x48]=CX=120, +0x4a=CY=200. */
export const /** @type {any} */ ROP3_TITLE_LCD = Object.freeze({
  W: 240, H: 400, CX: 120, CY: 200, // 0x3f648/0x3f660 asr/mov pairs; W/H from DM_GET_FRAME_BUFFER_INFO
});

/* Title resources (Title_Initialize @0x406bc): every record the title loads.
 *  These are the manifest names + NUMERIC dims only (never viewed). */
export const /** @type {any} */ ROP3_TITLE_ART = Object.freeze({
  eaImage: Object.freeze({ name: 'i/IMG_EA', width: 152, height: 25 }), // 0x406d8
  press: Object.freeze({ definition: 's/SPR_PRESS', container: 'i/MGR_PRESS', children: 10 }), // 0x406f4
  titleGra: Object.freeze({ name: 'i/IMG_TITLE_GRA', width: 120, height: 58 }), // 0x40708
  grade: Object.freeze({ name: 'i/IMG_GRADE_12', width: 70, height: 82 }), // 0x4071c
  gameGrade: Object.freeze({ name: 'i/IMG_GAME_GRADE', width: 70, height: 82 }),
  title: Object.freeze({ definition: 's/SPR_TITLE', container: 'i/MGR_TITLE', children: 19 }), // 0x40738
  mmImage: Object.freeze({ gbm: 'i/MGR_MM' }), // 0x4074c
  touch: 'td/T_D_MM', // 0x4078c (stuInitWithResource)
});

/* Per-frame offsets (Title_Render @0x3ff88). y offsets are ADDs to CY; the
 *  press is +0x51, the EA logo +0x7e (00040060 / 000401ac — the spec PROSE's
 *  "= 278" for EA is a decimal typo; the byte is `add r2,r7,#0x7e` -> CY+126). */
export const /** @type {any} */ ROP3_TITLE_LAYOUT = Object.freeze({
  title: Object.freeze({ x: 120, y: 200, flags: 0x12 }), // (CX,CY) SP flags 0x12 (auto-centre, no offset)
  press: Object.freeze({ x: 120, y: 200 + 0x51, dy: 0x51, flags: 0x12 }), // 00040060 add ip,ip,#0x51
  ea: Object.freeze({ x: 120, y: 200 + 0x7e, dy: 0x7e, anchor: 0x11 }), // 00040174 anchor 0x11 / 000401ac +0x7e
  grade: Object.freeze({ x: 240, y: 0, anchor: 0x21 }), // RIGHT|TOP -> drawn top-left x=240-2*(70>>1)=170
  udGra: Object.freeze({ y: 200 - 0xa0, dy: -0xa0, anchor: 9 }), // Title_drawUDGra row y CY-0xa0 (see describeRoP3TitleUDGra: 4 blits + 2 bars)
  version: Object.freeze({ x: 120, y: 200 - 0x65, text: 'v.1.0.2', fill: '#a1855a', outline: '#282828', mode: 1 }), // 000402a0 "v.1.0.2" / 00040274 #a1855a
});

/* changeSprMot @0x3f8dc / Title_KeyPressed @0x3ff44. Motion ids used by the
 *  shell: 1 = idle (only entered when _iPressMot == -1), 5 = the press
 *  animation; UM_Rand(2,4) picks the idle variant cell. */
export const /** @type {any} */ ROP3_TITLE_MOT = Object.freeze({ IDLE: 1, PRESS: 5 });

/* Table-relative struct offsets into the shared title table (base
 *  materialized PC-relative `add r4,pc,r4` @0x3f8ec, lit 0x6700c @0x3f95c).
 *  Offsets only — no absolute base, so they hold at any load base. */
export const /** @type {any} */ ROP3_TITLE_MOTION = Object.freeze({
  TITLE_SPRITE_OFF: 0xb3c, // TITLE sprite struct ptr (lit @0x3f960); cell byte @ +0x40
  TITLE_MOT_OFF: 0xc34, // TITLE motion byte (lit @0x3f964)
  PRESS_SPRITE_OFF: 0x80c, // PRESS sprite struct ptr (lit @0x3f96c); cell byte @ +0x40
  PRESS_MOT_OFF: 0xaa4, // pressMot byte (lit @0x3f968)
  FLAG_OFF: 0xc8c, // variant-flag struct ptr (lits @0x3f888/@0x3f8d4)
});

const s8 = (/** @type {any} */ v) => ((v | 0) << 24) >> 24;
const u8 = (/** @type {any} */ v) => (v | 0) & 0xff;

function require(/** @type {any} */ cond, /** @type {any} */ msg) { if (!cond) throw new Error(`rop3 title: ${msg}`); }

/* Shared +3 core (helpers @0x3f84c pure / @0x3f88c store): r =
 *  (~arg)>>>31 (1 iff arg>=0, `mvn`+`lsr #0x1f`); killed when the flag byte
 *  (`ldrb [[base+0xc8c]]`) is 0 (`moveq`); result = (s8)(arg + (r ? 3 : 0)).
 *  Negative args never gain +3. */
export function pressVariant(/** @type {any} */ arg, /** @type {any} */ flag) {
  let r = (~(arg | 0) >>> 31) & 1;
  if ((flag | 0) === 0) r = 0;
  return s8(arg + (r !== 0 ? 3 : 0));
}

/* First-entry state: { motion 0, titleCell 0, pressMot -1, pressCell 0,
 *  flag 1 }. The title is entered through LoadFrame_Finalize @0x6d88c ->
 *  Title_SetElementFunc @0x3fb1c, which stores motion 0 (`strb r5=0`
 *  @0x3fb3c) and Title_setPressMot(-1) (`mvn r0,#0` @0x3fb38 / bl @0x3fb40):
 *  a negative arg never gains +3, so pressMot = -1 and PRESS is NOT drawn
 *  during the motion-0 intro. The variant flag is `_isTouchPhone` @0xb3357
 *  (GOT 0xc8c), written once by MainFrame_Initialize @0x6e6ec from
 *  MainFrame_IsTouchPhone @0x6da7c = `mov r0,#1` — the phone build ALWAYS
 *  selects the +3 (touch) PRESS actions. */
export function initialRoP3TitleState() {
  return { motion: 0, titleCell: 0, pressMot: -1, pressCell: 0, flag: 1 };
}

/* Title_changeSprMot @0x3f8dc: TITLE cell = 0 ALWAYS (`strb r5=0` @0x3f8fc)
 *  and TITLE motion = m ALWAYS (`strb r0` @0x3f904), both before any branch.
 *  m==1 gates on SIGNED pressMot (`ldrsb` @0x3f920, `cmn #1` @0x3f924): if
 *  != -1 the PRESS side is untouched (`bne` @0x3f928); if == -1, pressMot =
 *  helper(0) and PRESS cell = 0. m==5: pressMot = helper(2), PRESS cell = 0.
 *  Anything else returns with the PRESS side untouched. */
export function changeTitleSprMot(/** @type {any} */ state, /** @type {any} */ m) {
  const /** @type {any} */ next = { ...state, titleCell: 0, motion: u8(m) };
  if (m === 1) {
    if (s8(next.pressMot) !== -1) return next;
    next.pressMot = pressVariant(0, next.flag);
    next.pressCell = 0;
    return next;
  }
  if (m === 5) {
    next.pressMot = pressVariant(2, next.flag);
    next.pressCell = 0;
  }
  return next;
}

/* Overrun detect: s8(cell) > s8(maxFrame) — SIGNED byte compare (Render
 *  @0x40204-0x40210 `ble`, PRESS check @0x4036c-0x40378 `ble`). maxTitle /
 *  maxPress are runtime SP_getMaxFrame results (passed in, never pinned). */
export function titleOverruns(/** @type {any} */ cell, /** @type {any} */ maxFrame) {
  return s8(cell) > s8(maxFrame);
}

/* PRESS gate, runs EVERY frame (Render @0x4023c-0x40258 `beq`): the PRESS
 *  wrap check runs iff s8(pressMot) == s8(pure-helper(0)). */
export function pressGateOpen(/** @type {any} */ state) {
  return s8(state.pressMot) === s8(pressVariant(0, state.flag));
}

/* PRESS draw gate (Render @0x40028 `ldrsb` / @0x4002c `cmn #1` / @0x40030
 *  `beq` skip): the PRESS cell draws iff pressMot != -1. */
export function pressVisible(/** @type {any} */ state) {
  return s8(state.pressMot ?? state.pressMotion ?? 0) !== -1;
}

/* [P3-C24] SP_drawSprite @0x8af58's cell rule, as Title_Render stores it back:
 *  the s8 cell draws (and is RETURNED) as itself inside [0, maxFrame] and as 0
 *  outside — `cmp sb,r0,asr #24` @0x8afc4, `movgt r2,#1` @0x8afcc, `orrs
 *  r2,r2,sb,lsr #31` @0x8afd4, `movne r1,#0` @0x8afdc, `movne sb,r1` @0x8aff4,
 *  `mov r0,sb` @0x8afa0 — and Title_Render writes the return into the cell
 *  byte (`strb r0,[r7,#0x40]` @0x4001c TITLE / @0x4006c PRESS). */
export function titleDrawnCell(/** @type {any} */ cell, /** @type {any} */ maxFrame) {
  const c = s8(cell);
  return c > s8(maxFrame) || c < 0 ? 0 : c;
}

/* [P3-C24] The draw half of one Title_Render @0x3ff88 frame: TITLE always
 *  (bl SP_drawSprite @0x40014 -> strb @0x4001c), PRESS only while pressMot !=
 *  -1 (@0x40028-@0x40030 -> bl @0x40068 -> strb @0x4006c). `maxFrameOf(sprite,
 *  action)` = SP_getMaxFrame @0x8a930 (dir 0) of the loaded 'TITLE' / 'PRESS'
 *  record. Returns the state whose cells this frame PAINTS
 *  (describeRoP3TitleDraw) and then steps (stepRoP3Title). */
export function titleDrawPhase(/** @type {any} */ state, /** @type {any} */ maxFrameOf) {
  const /** @type {any} */ next = { ...state, titleCell: titleDrawnCell(state.titleCell, maxFrameOf('TITLE', s8(state.motion))) };
  if (pressVisible(state)) next.pressCell = titleDrawnCell(state.pressCell, maxFrameOf('PRESS', s8(state.pressMot)));
  return next;
}

/* Full frame-end overrun dispatch (Render @0x401f8-0x4038c): TITLE overrun
 *  dispatch, then the every-frame PRESS gate + PRESS wrap. `maxFrameOf(sprite,
 *  action)` is SP_getMaxFrame: the TITLE max is read with the PRE-dispatch
 *  motion (`ldrsb r1,[r6]` @0x401fc -> bl @0x40200), the PRESS max with the
 *  POST-dispatch pressMot (`ldrsb r1,[r3]` @0x40250 -> bl @0x40368), so a mot0
 *  overrun that opens PRESS (-1 -> helper(0)) checks the new action's own count
 *  [P3-C24]. rand24 supplies UM_Rand(2,4) (@0x40310-@0x40318) LAZILY: the
 *  native call sits only on the mot0/mot1 overrun arms, so a plain frame must
 *  not advance the shared stream. Pass a draw function (or a fixed value in
 *  tests). Returns { state, events } where events may contain 'mot0:idle-then-variant',
 *  'mot1:variant', 'mot2/3/4:idle', 'goNext' (mot5 -> Title_goNextState
 *  @0x3fedc, no motion write) and 'press-wrap' (pressMot = store-helper(1) = 1,
 *  or 4 iff flag). */
export function titleOverrun(/** @type {any} */ state, /** @type {any} */ maxFrameOf, /** @type {any} */ rand24) {
  let /** @type {any} */ next = { ...state };
  const /** @type {any} */ events = [];
  const drawRand24 = () => (typeof rand24 === 'function' ? rand24() : rand24);
  if (titleOverruns(next.titleCell, maxFrameOf('TITLE', s8(next.motion)))) { // ldrsb r1,[r6] @0x401fc -> bl @0x40200; @0x40204-@0x40210
    const m = u8(next.motion); // ldrb @0x40214
    if (m === 0) { // beq @0x4021c: change(1), fall through re-read (now 1) -> mot1 Rand path
      next = changeTitleSprMot(next, 1); // @0x402f4-0x402f8
      next = changeTitleSprMot(next, drawRand24()); // @0x402fc -> @0x40310-0x40324
      events.push('mot0:idle-then-variant');
    } else if (((m - 1) >>> 0) <= 3) { // sub @0x40220; cmp #3 @0x40224; bls @0x40228
      if (m === 1) { // cmp #1 @0x4022c; beq @0x40230
        next = changeTitleSprMot(next, drawRand24());
        events.push('mot1:variant');
      } else {
        next = changeTitleSprMot(next, 1); // mov r0,#1 @0x40234; bl @0x40238
        events.push('mot2/3/4:idle');
      }
    } else if (m === 5) { // cmp #5 @0x40264 equal
      events.push('goNext'); // bl Title_goNextState @0x3fedc @0x4026c, then b @0x40270 to the gate
    }
    // other (unsigned ldrb not in 0..5): bne @0x40268 to the gate, unchanged.
  }
  if (pressGateOpen(next)) {
    if (titleOverruns(next.pressCell, maxFrameOf('PRESS', s8(next.pressMot)))) { // @0x40250 -> @0x40368; @0x4036c-0x40378
      next.pressMot = pressVariant(1, next.flag); // mov r0,#1 @0x4037c; bl @0x3f88c @0x40380
      next.pressCell = 0; // @0x40384
      events.push('press-wrap');
    }
  }
  return { state: next, events };
}

/* [P3-C24] The tail half of one Title_Render frame (after titleDrawPhase and
 *  the paint): both cell BYTES +1 only on an even MainFrame[0] (`bl
 *  MainFrame_Get` @0x401b8, `ldr r3,[r0]` @0x401bc, `tst r3,#1` @0x401c0, `bne`
 *  @0x401c4 over the ldrb/add/strb pairs @0x401d4-@0x401e8 — u8 stores), then
 *  titleOverrun. `frameNo` = the counter MainFrame_Process @0x6e4d8 set for this
 *  frame (boot.js mainFrameNo; the first title frame reads 1). */
export function stepRoP3Title(/** @type {any} */ state, /** @type {any} */ frameNo, /** @type {any} */ maxFrameOf, /** @type {any} */ rand24) {
  const /** @type {any} */ advanced = { ...state };
  if (((frameNo | 0) & 1) === 0) {
    advanced.titleCell = u8((state.titleCell | 0) + 1);
    advanced.pressCell = u8((state.pressCell | 0) + 1);
  }
  return titleOverrun(advanced, maxFrameOf, rand24);
}

/* The ordered per-frame draw ops (Title_Render @0x3ff88 EXACT order). `state`
 *  carries the two sprite cells (_cSprMTitle[0x40], _cSprPress[0x40]) plus the
 *  motion bytes. Canonical keys are motion/pressMot (changeTitleSprMot
 *  shape); the legacy titleMotion/pressMotion aliases are still read.
 *  TITLE draw action = the motion byte itself (identity, `strb` @0x3f904 ->
 *  `ldrsb` action @0x3fff8); PRESS draws action pressMot IFF visible
 *  (pressMot != -1, @0x40028-0x40030). The raw i/MGR_TITLE container is
 *  NEVER drawn — only SPR_TITLE/SPR_PRESS cells. [TS-02] the version and EA ride motions 1..4 only. */
export function describeRoP3TitleDraw(/** @type {any} */ state = {}) {
  const titleCell = state.titleCell | 0;
  const pressCell = state.pressCell | 0;
  const motion = state.motion ?? state.titleMotion ?? 0;
  const pressMot = state.pressMot ?? state.pressMotion ?? 0;
  const L = ROP3_TITLE_LAYOUT;
  const /** @type {any} */ draws = [
    { kind: 'clear', x: 0, y: 0, w: ROP3_TITLE_LCD.W, h: ROP3_TITLE_LCD.H, color: '#000000' }, // 0003ffd4 DM_FillRectRGB rgb 0
    { kind: 'sprite', sprite: 'TITLE', action: motion, dir: 0, cell: titleCell, x: L.title.x, y: L.title.y, flags: L.title.flags }, // 00040014
  ];
  if (s8(pressMot) !== -1) { // cmn r2,#1 @0x4002c / beq @0x40030 skips the draw
    draws.push({ kind: 'sprite', sprite: 'PRESS', action: pressMot, dir: 0, cell: pressCell, x: L.press.x, y: L.press.y, flags: L.press.flags }); // 00040060
  }
  // [TS-02] Title_Render: the version (HF_SetColor + HF_DrawTextOutline @0x40274-@0x402a8)
  // and the EA logo (@0x40110-@0x401b4) are drawn only for motions 1..4 (ldrb motion; sub #1;
  // cmp #3; bls @0x40074-@0x40080 / bhi @0x40100-@0x4010c), and the version BEFORE
  // Title_drawUDGra (@0x40084); GRADE (@0x400f8) always.
  const brand = ((u8(motion) - 1) >>> 0) <= 3;
  if (brand) draws.push({ kind: 'text-outline', x: L.version.x, y: L.version.y, text: L.version.text, fill: L.version.fill, outline: L.version.outline, mode: L.version.mode }); // 000402a8
  draws.push(
    ...describeRoP3TitleUDGra(),
    { kind: 'gm-image', bank: 'GRADE', child: 0, x: L.grade.x, y: L.grade.y, flip: 0x10, angle: 0, scale: [100, 100], gray: 0, alpha255: 0xff, mode: 5, anchor: L.grade.anchor }, // 000400b8 anchor 0x21
  );
  if (brand) draws.push({ kind: 'gm-image', bank: 'EA', child: 0, x: L.ea.x, y: L.ea.y, flip: 0, angle: 0, scale: [100, 100], gray: 0, alpha255: 0xff, mode: 5, anchor: L.ea.anchor }); // 00040174 anchor 0x11
  return { kind: 'rop3-title', draws };
}

/* Title_drawUDGra @0x3fc14 (also GameMenu_drawBg @0x55bf0 out of game):
 *  FOUR GM_DrawEffect @0x5bfd0 blits of _imgTitleGra (120x58) with blend
 *  slot 3 (`mov sb,#3` -> [sp,#0x24], the SP_drawSprite p8>>2 slot @0x8b120)
 *  = MULTIPLY, alpha 0xff ([sp,#0x28]), scales 100, anchor 9:
 *   1. (CX-0x78, CY-0xa0) flip 0x10           @0x3fcd0/@0x3fce4
 *   2. (CX,      CY-0xa0) flip 8  (H mirror)  @0x3fd40/@0x3fd48
 *   3. (CX-0x78, CY+0x66) flip 4  (V mirror)  @0x3fda4/@0x3fdac
 *   4. (CX+w,    CY+0x66+h) flip 0x10 angle 0xb4 @0x3fe18/@0x3fe24
 *  then, when t = s16(CY-0xa0) > 0 (@0x3fe34), DM_SetFgColor(0) and two
 *  opaque DM_FillRect bars (0, 0, W, t) and (0, H-t, W, t) @0x3fe58/@0x3fe74.
 *  Blit 4's placement: GM_CalcAnchorR @0x5add8 angle 180 / anchor 9 subtracts
 *  w>>1 and h>>1 (@0x5aee8/@0x5ae2c), the rotate leaf then centres (0x12) —
 *  top-left (CX+w-2*(w>>1), CY+0x66+h-2*(h>>1)). */
export function describeRoP3TitleUDGra(/** @type {any} */ { CX = ROP3_TITLE_LCD.CX, CY = ROP3_TITLE_LCD.CY, W = ROP3_TITLE_LCD.W, H = ROP3_TITLE_LCD.H } = {}) {
  const { width: w, height: h } = ROP3_TITLE_ART.titleGra;
  const /** @type {any} */ base = { kind: 'gm-image', bank: 'TITLE_GRA', child: 0, scale: [100, 100], blend: 3, alpha255: 0xff, mode: 5, anchor: 9 };
  const /** @type {any} */ out = [
    { ...base, x: CX - 0x78, y: CY - 0xa0, flip: 0x10, angle: 0 },
    { ...base, x: CX, y: CY - 0xa0, flip: 0x8, angle: 0 },
    { ...base, x: CX - 0x78, y: CY + 0x66, flip: 0x4, angle: 0 },
    { ...base, x: CX + w, y: CY + 0x66 + h, flip: 0x10, angle: 180 },
  ];
  const t = ((CY - 0xa0) << 16) >> 16;
  if (t > 0) {
    out.push({ kind: 'clear', x: 0, y: 0, w: W, h: t, color: '#000000' });
    out.push({ kind: 'clear', x: 0, y: H - t, w: W, h: t, color: '#000000' });
  }
  return out;
}

/** Resolve every GM_DrawEffect op's drawn top-left through RoP3's anchor table
 *  (frames.js `gmAnchorTopLeft`, from `_ERRATA.md` §2). Exposed so a test can
 *  pin the anchor arithmetic on the title's OWN art. */
export function resolveTitleGmTopLefts(/** @type {any} */ draws) {
  const /** @type {any} */ dims = {
    'i/IMG_TITLE_GRA': [120, 58],
    'i/IMG_GRADE_12': [70, 82],
    'i/IMG_EA': [152, 25],
  };
  return draws.filter((/** @type {any} */ d) => d.kind === 'gm-image').map((/** @type {any} */ d) => {
    const name = d.bank === 'EA' ? 'i/IMG_EA' : d.bank === 'GRADE' ? 'i/IMG_GRADE_12' : 'i/IMG_TITLE_GRA';
    const [w, h] = dims[name];
    const [x, y] = gmAnchorTopLeft(d.x, d.y, w, h, d.anchor);
    return { bank: name, anchor: d.anchor, topLeft: [x, y] };
  });
}

/* Title_KeyPressed @0x3ff44 ignores the key code (every key, and a tap via
 *  MainFrame_PressAnyPointOK @0x6dc40 = key -5, lands here unfiltered): it
 *  switches on the TITLE motion byte (`ldrb` @0x3ff54): motion 1..4
 *  (`sub #1 / cmp #3 / bls` @0x3ff58..0x3ff60) -> changeSprMot(5) (@0x3ff78);
 *  motion 0 (`cmp #0 / beq` @0x3ff64) -> changeSprMot(1) (@0x3ff70, skips the
 *  intro); anything else (5..255) -> Title_goNextState (@0x3ff6c).
 *  Returns { event: null|'goNext', state } over the full title state. */
export function titleKeyPress(/** @type {any} */ state) {
  const m = u8(state.motion);
  if (m >= 1 && m <= 4) return { event: null, state: changeTitleSprMot(state, ROP3_TITLE_MOT.PRESS) };
  if (m === 0) return { event: null, state: changeTitleSprMot(state, ROP3_TITLE_MOT.IDLE) };
  return { event: 'goNext', state };
}

/* Title_goNextState @0x3fedc: Finalize (destroy IMG_EA / SPR_PRESS /
 *  IMG_TITLE_GRA / IMG_GRADE_12) then ALWAYS LoadFrame_setLoadWhat(5) -> the
 *  MAIN MENU. There is NO KG/net branch (dead code @0x3fef8). */
export function titleGoNext() {
  return {
    finalize: Object.freeze(['destroy:IMG_EA', 'destroy:SPR_PRESS', 'destroy:IMG_TITLE_GRA', 'destroy:IMG_GRADE_12']),
    loadWhat: ROP3_LOADWHAT.MAIN_MENU, // = 5
    isTitleToMenu: true, // set in Title_Initialize @0x4077c so lw5 keeps game res
  };
}

/* Raw +1 of both cells — the legacy fallback plan of src/ui/rop3/index.js (no native title wired). The native frame is titleDrawPhase + stepRoP3Title (the even-frame gate @0x401c0). */
export function stepTitleCells(/** @type {any} */ state) {
  return { ...state, titleCell: (state.titleCell | 0) + 1, pressCell: (state.pressCell | 0) + 1 };
}

/**
 * @param {any} bank
 * @returns {any}
 */
function titleArtForBank(bank) {
  if (bank === 'EA') return ROP3_TITLE_ART.eaImage;
  if (bank === 'GRADE') return ROP3_TITLE_ART.grade;
  if (bank === 'GAME_GRADE' || bank === 'VIOLENCE') return ROP3_TITLE_ART.gameGrade;
  return ROP3_TITLE_ART.titleGra;
}

/** Fail closed: the title refuses to emit a plan whose art is missing. `assets`
 *  = { banks:{ 'i/IMG_EA':{w,h}, ... }, sprites:{ TITLE, PRESS } }. A missing
 *  record THROWS — it never paints nothing. */
export function validateRoP3TitleAssets(/** @type {any} */ ops, /** @type {any} */ assets = {}) {
  require(ops && ops.kind === 'rop3-title' && Array.isArray(ops.draws), 'not a rop3 title plan');
  const /** @type {any} */ missing = [];
  for (const d of ops.draws) {
    if (d.kind === 'gm-image') {
      const art = titleArtForBank(d.bank);
      const provided = assets.banks?.[art.name];
      if (!provided) missing.push(art.name);
    } else if (d.kind === 'sprite') {
      const key = d.sprite;
      if (!assets.sprites?.[key]) missing.push(`s/SPR_${key}`);
    } else if (d.kind === 'text-outline') {
      require(typeof d.text === 'string' && d.text.length > 0, 'version string must be non-empty');
    }
  }
  if (missing.length) throw new Error(`rop3 title art unavailable: ${missing.join(', ')}`);
  return true;
}

/** Number the W=240 screen the title assumes (the td/ data PROVES it). */
export function assertRoP3Screen() {
  require(ROP3_SCREEN.W === 240 && ROP3_SCREEN.H === 400,
    `title expects the proven 240x400 LCD, got ${ROP3_SCREEN.W}x${ROP3_SCREEN.H}`);
  return true;
}

/* ------------------------------------------------------------------ paint */

/** Resolve one bank image slot from `assets.banks` (array slot -> first
 *  truthy child). Throws fail-closed when the record is missing. */
function titleBankImage(/** @type {any} */ assets, /** @type {any} */ name) {
  const slot = assets.banks?.[name];
  const img = Array.isArray(slot) ? slot.find(Boolean) ?? null : slot ?? null;
  if (!img) throw new Error(`rop3 title paint: gm-image ${name} missing (fail closed)`);
  return img;
}

function paintTitleClear(/** @type {any} */ ctx, /** @type {any} */ d) {
  ctx.globalAlpha = 1;
  ctx.fillStyle = d.color;
  ctx.fillRect(d.x, d.y, d.w, d.h);
  return { kind: 'clear' };
}

function paintTitleSprite(/** @type {any} */ ctx, /** @type {any} */ d, /** @type {any} */ assets) {
  const rec = assets.sprites?.[d.sprite];
  const images = assets.spriteImages?.[d.sprite];
  if (!rec) throw new Error(`rop3 title paint: sprite ${d.sprite} record missing (fail closed)`);
  if (!Array.isArray(images) || images.length === 0) {
    throw new Error(`rop3 title paint: sprite ${d.sprite} container missing (fail closed)`);
  }
  // SP_drawSprite @0x8af58 draws the clamped cell it is GIVEN: a zero
  // part count returns the cell with no draw (@0x8b050-@0x8b058 ->
  // @0x8afa0), it never searches for a later non-empty cell. s/SPR_TITLE
  // action 5 dir 0 cell 0 is such a valid blank cell (9 cells,
  // partCounts 0,23,...) and the leave-title animation starts on it.
  // The menu/notebook cursor effects also rely on that blank first frame.
  const frame = drawSpriteCell3(
    rec, [{ children: images.map((/** @type {any} */ c) => ({ width: c.width, height: c.height })) }],
    { action: d.action, dir: d.dir ?? 0, cell: d.cell, x: d.x, y: d.y, flags: d.flags, firstFrame: false });
  if (frame.skipped) throw new Error(`rop3 title paint: ${d.sprite} action ${d.action} out of range`);
  let n = 0;
  for (const part of frame.parts) {
    const surface = images[part.child];
    if (!surface) throw new Error(`rop3 title paint: ${d.sprite} child ${part.child} missing`);
    if (!Number.isInteger(part.left) || !Number.isInteger(part.top)) {
      throw new Error(`rop3 title paint: ${d.sprite} child ${part.child} part box unresolved (no child w/h)`);
    }
    // SPR_TITLE / SPR_PRESS carry ONLY wide drawEffect parts at action 0
    // (census: 14,099 `s/` wide parts). They route through the SAME
    // pack-2 565 rasterizer as the room (DM_DrawEffect), which owns the
    // native placement (uniformly centred on footprint), the blend
    // (p8>>2), the alpha byte (p7) and the 180/270 mirror fold; a plain
    // drawImage was live-wrong (opaque square blocks for blended glows).
    blitRop3SpritePart(ctx, part.mirror && part.op !== 'drawEffect' && part.op !== 'drawImageMirror' ? { ...part, op: 'drawImageMirror' } : part, surface, { paintWidePartOp, tag: 'title' });
    n += 1;
  }
  return { kind: 'sprite', sprite: d.sprite, action: d.action, parts: n };
}

const /** @type {any} */ TITLE_BANK_NAME = Object.freeze({ EA: 'i/IMG_EA', GRADE: 'i/IMG_GRADE_12', GAME_GRADE: 'i/IMG_GAME_GRADE', VIOLENCE: 'i/IMG_GAME_GRADE' });

function paintTitleGmImage(/** @type {any} */ ctx, /** @type {any} */ d, /** @type {any} */ assets) {
  const name = TITLE_BANK_NAME[d.bank] ?? 'i/IMG_TITLE_GRA';
  const img = titleBankImage(assets, name);
  if (Number.isInteger(d.blend) && d.blend !== 0) {
    // Table blend through the exact 565 DrawEffect rasterizer.
    const w = img.width; const h = img.height;
    const [left, top] = d.angle === 180
      ? [d.x - 2 * (w >> 1), d.y - 2 * (h >> 1)]
      : gmAnchorTopLeft(d.x, d.y, w, h, d.anchor);
    paintWidePartOp(ctx, {
      op: 'drawEffect', child: name, left, top, boxW: w, boxH: h,
      mode: d.flip, scale: d.blend, alpha255: d.alpha255, angle: d.angle,
      effectParams: { arg4: 100, arg5: 100, arg6: d.angle, arg7: d.alpha255 }, leaf565: ROP3_LEAF565,
    }, img, undefined, 'title');
    return { kind: 'gm-image', bank: d.bank, x: left, y: top, blend: d.blend, flip: d.flip, angle: d.angle };
  }
  const [x, y] = gmAnchorTopLeft(d.x, d.y, img.width, img.height, d.anchor);
  blitRop3Image(ctx, img, x, y);
  return { kind: 'gm-image', bank: d.bank, x: Math.round(x), y: Math.round(y) };
}

function paintTitleTextOutline(/** @type {any} */ ctx, /** @type {any} */ d, /** @type {any} */ assets) {
  const font = assets.font;
  if (font?.font && typeof font.font.glyphForChar === 'function') {
    // Title_Render @0x40274-@0x402a8: HF_SetColor(0xa1855a), X=CX=120,
    // Y=CY-0x65=99, outline 0x282828, anchor 1, HF_DrawTextOutline
    // @0x662dc. The HF drawer centres by the measured width (34px ->
    // origin 103) and completes each glyph's outline before its fill.
    const walk = rop3DrawWalk(rop3Cells(String(d.text)), {
      width: 0x3e8, anchor: d.mode === 1 ? 1 : 0, x: d.x, y: d.y, baseColor: rop3Css565(d.fill),
    });
    if (typeof d.outline === 'string' || Number.isInteger(d.outline)) {
      rop3DrawOutlineGlyphs(ctx, font.font, walk.glyphs, rop3Css565(d.outline), rop3Css565);
    } else {
      for (const g of walk.glyphs) rop3DrawGlyph(ctx, font.font, g.char, g.x, g.y, rop3Css565(g.color));
    }
  } else if (typeof ctx.fillText === 'function') {
    ctx.globalAlpha = 1;
    ctx.fillStyle = d.fill;
    ctx.textBaseline = 'top';
    ctx.fillText(d.text, d.x, d.y);
  }
  return { kind: 'text-outline', x: d.x, y: d.y, text: d.text };
}

/** Execute a frozen title plan on a 2D context (240x400 logical). Sprite
 *  cells paint as multiple per-part blits through drawSpriteCell3 (the parts
 *  carry their own centred draw boxes, like RoP2's painter); gm-image ops
 *  resolve through gmAnchorTopLeft; the version string falls back to a plain
 *  fillText when no glyph font is bound. Returns { kind, audit }. */
export function paintRoP3TitlePlan(/** @type {any} */ ctx, /** @type {any} */ ops, /** @type {any} */ assets = {}) {
  validateRoP3TitleAssets(ops, assets);
  // Deficient-context guards: a real 2D context always has save/restore/
  // translate/scale/fillText; minimal test doubles may not. The audit still
  // records every op, so the drawn plan stays pinned even where the double
  // cannot execute a call.
  const can = (/** @type {any} */ name) => typeof ctx[name] === 'function';
  if (can('save')) ctx.save();
  const /** @type {any} */ audit = [];
  for (const d of ops.draws) {
    switch (d.kind) {
      case 'clear':
        audit.push(paintTitleClear(ctx, d));
        break;
      case 'sprite':
        audit.push(paintTitleSprite(ctx, d, assets));
        break;
      case 'gm-image':
        audit.push(paintTitleGmImage(ctx, d, assets));
        break;
      case 'text-outline':
        audit.push(paintTitleTextOutline(ctx, d, assets));
        break;
      default:
        throw new Error(`rop3 title paint: unknown op ${d.kind}`);
    }
  }
  if (can('restore')) ctx.restore();
  return { kind: ops.kind, audit };
}
