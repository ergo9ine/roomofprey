// @ts-check
/* RoP3 (game pack 3) op87..90 SELECT geometry + inclusive hit-test + draw-side
 *  formulas + canvas PAINT of the decoded continuation words (pure).
 *
 *  Layout + hit-test mirror src/render/rop2/select.js (the working sibling):
 *  one frozen table, one geometry builder, one inclusive row hit-test, one
 *  two-tap outcome, one back-zone test. Every number is pack 3's own decode —
 *  NEVER ported from pack 2 (width 161 / one boxY arm / op base 0x40) and never
 *  pack 4's id-only design (pack 4 has no bar width at all; pack 3 DOES
 *  hit-test pixel RECTs). Spec: tests/rop3-selectzones.test.js (11 green)
 *  + tests/packs23-selectrects.test.js (10 green) + fixtures
 *  tests/fixtures/rop3-selectzones/selectzones.json and
 *  tests/fixtures/packs23-selectrects/selectrects.json, prose
 *  .analysis/packs23/rop3-selectzones.md. Draw-side decode (head @0x48874,
 *  row measure @0x48958, paint continuations @0x47444/@0x47b88): prose
 *  .analysis/packs23/rop3-select-paint.md, pins
 *  tests/rop3-select-paint.test.js +
 *  tests/fixtures/rop3-select-paint/paint.json. All cites below are file
 *  offsets in .analysis/rop4/native/libroomofprey3.arm32 (base-0 image).
 *  No image is ever opened: instruction words, addresses, counts only.
 *
 *  Shape mirrors src/render/rop2/select.js (the working sibling): one frozen
 *  table, one geometry builder, one inclusive row hit-test, one two-tap
 *  outcome, one back-zone test. Every number is pack 3's own decode — NEVER
 *  ported from pack 2 (width 161 / one boxY arm / op base 0x40) and never
 *  pack 4's id-only design (pack 4 has no bar width at all; pack 3 DOES
 *  hit-test pixel RECTs). Spec: tests/rop3-selectzones.test.js (11 green)
 *  + tests/packs23-selectrects.test.js (10 green) + fixtures
 *  tests/fixtures/rop3-selectzones/selectzones.json and
 *  tests/fixtures/packs23-selectrects/selectrects.json, prose
 *  .analysis/packs23/rop3-selectzones.md. All cites below are file offsets
 *  in .analysis/rop4/native/libroomofprey3.arm32 (base-0 image). No image
 *  is ever opened: instruction words, addresses, counts only.
 *
 *  Native sources:
 *  - `EventMgr_setSelect @0x430c8`: op dispatch base 0x59 (`cmp r0,#0x59
 *    @0x430cc`); style flag `[sp,#4] = (op==89)` (`movne #0 @0x430d0` /
 *    `moveq #1 @0x430d4`, `str @0x430dc`); op preserved in r5 (`mov r5,r0
 *    @0x43108`); row width 193 (`mvn r2,#0x3e @0x431f0`, stored `@0x431f4`);
 *    measure width 164 (`mov r1,#0xa4 @0x43208`); row counts from the flag
 *    plus an op==87 increment (`cmp r0,#0x57 @0x430e4`, `addeq @0x430e8`,
 *    `moveq r6,#2 @0x430f8` / `movne r6,#3 @0x430fc`): 87->3, 88->2, 89->3,
 *    90->2 rows.
 *  - boxX `(W-193)>>1`: `ldrsh W @0x43290`, `sub #0xc1 @0x4329c`,
 *    `asr #1 @0x432a0`, stored `@0x432b4`. W is a LIVE halfword.
 *  - THREE boxY arms, opcode-selected (`cmp r5,#0x5a @0x432a8`,
 *    `beq @0x432b8 -> arm B`, flag read `@0x432bc`, `bne @0x432c4 -> arm C`,
 *    fallthrough = arm A):
 *      A (op 87/88): `boxY = H-121` (`ldrh H @0x432c8`, `sub #0x79 @0x432cc`),
 *        no centering, content-independent.
 *      B (op 90): `boxY = M1+((H-75-contentH-M2)>>1)` (`bl @0x72378 @0x4338c`
 *        M1, `ldrsh H @0x43394`, second `bl @0x72378 @0x4339c` M2,
 *        `sub #0x4b @0x433a4`, asr#1 accumulate `@0x433b4`).
 *      C (op 89): B + 16 (`add r4,#0x10 @0x433e8`).
 *    M1/M2 both come from `@0x72378` (`ldrsh r0,[r3,#0xa] @0x7238c`), a live
 *    global halfword whose writer is UNLOCATED — the port treats M as live
 *    input and FAILS CLOSED when an arm needs it and it is absent.
 *  - Row-zone loop `@0x41dc4` (entered from touch at `bl @0x4990c` when
 *    select-live and the back zone missed): per-row rect `(boxX, y_i, 193,
 *    rowH)` tested with the inclusive core `pointInZone @0x6dd80`
 *    (`bl @0x41eec`; far edges INCLUSIVE via `bgt @0x6ddb8` — the same idiom
 *    as pack 2's `bgt @0x5ba64`). Stored geometry re-read at tap time
 *    (boxX `ldrsh @0x41dec`, boxY `ldrh @0x41e04`, width byte `ldrb @0x41e08`
 *    = 193). Per-row: measure `bl @0x40e44/@0x40e18`, wrap `bl @0x63250`
 *    with measure width 164 = 193-29 (`sub #0x1d @0x41e90`); rowH =
 *    L*F+11+5*(L-1) (`ldrsb factor @0x41eac`, `mul @0x41ebc`, `sub #1
 *    @0x41ec4`, `add #0xb @0x41ecc`, x5 idiom `@0x41ed0`, accumulate
 *    `@0x41ed8`); y pitch = prev rowH + gap 8 (`add r7,#8 @0x41e50`,
 *    `add r6,r6,r7 @0x41e54`). Two-tap: non-current row MOVES the cursor
 *    (`strhne @0x41f10`), current row posts key -5 (`mvn r0,#4 @0x41f24`)
 *    which commits by switch id (`sub #0x59 @0x48d00` ->
 *    `setSelectSwitch @0x4ee54`). Row stride (`sub op,#0x59 @0x41df0`,
 *    `cmp #1`, `movls #3` / `movhi #1`: ops 89/90 stride 3, 87/88 stride 1)
 *    steps the row RECORDS, not the rects — modeled but never applied here.
 *  - Back zone on the select-live path: RIGHT-corner zone `@0x6dde8`
 *    (x = W-53 `sub #0x35 @0x6de30`, y = H-20 `sub #0x14 @0x6de28`, w = 51
 *    `mov ip,#0x33`, h = 18 `mov ip,#0x12`, `bl @0x6dd80 @0x6de38`); a hit
 *    posts key -16 (`mvn r0,#0xf @0x498d0`). The LEFT-corner zone `@0x6de58`
 *    (x = 0) is reached only via the non-select gate `@0x6dec4` (key 35)
 *    and the combo `@0x6df20` (keys 35/42) — it is NOT consulted on the
 *    select-live path, so it is NOT a select back zone here.
 *
 *  LIVE-AT-TAP discipline (from the decode, not convention): W/H are read
 *  fresh inside the tap callees AND the row loop re-reads layout-stored
 *  boxX/boxY that themselves derive from live W/H (+M). So every function
 *  below takes W/H (/M/contentH/rowHs) as EXPLICIT parameters — nothing is
 *  baked, and arms that need the unlocated halfword M throw instead of
 *  guessing. A wrong constant lands taps on the wrong row, silently.
 *
 *  REFUSED (would be guessing — callers supply, module never invents):
 *  - contentH closed form: the `mov r3,#0xc @0x43230` term pins 12xRC, but
 *    the `mul @0x43234` input register and the `sub fp,#0xf @0x43240` tail
 *    input are unlocated (`bl @0x7745c` return semantics refused). boxY
 *    therefore takes contentH EXPLICITLY; rop3ContentHTerm exposes the
 *    pinned 12xRC partial term only, labeled as such.
 *  - rowH factor F: the signed RAM byte (`ldrsb @0x41eac`) semantics are
 *    refused. rop3RowH takes (lines, factor) explicitly; geometry takes
 *    measured rowHs (or lines+factors via the FromLines helper).
 *  - line counts: measure/wrap callees (`@0x40e44/@0x40e18/@0x63250`) inner
 *    semantics refused. Callers measure with the committed pack-3 wrapper
 *    (rope3LineCount at width 164) or supply rowHs directly.
 *  - painter-side min clamp (`cmp #5 @0x48990` / `movge #5 @0x48994`,
 *    i.e. min(lines,5)) lives in the DRAW loop `@0x4896c`, not the touch
 *    loop — touch uses raw lines. `rop3DrawClampValue` ports the clamp;
 *    `rop3DrawRowH` ports the draw-side height 5*(C-1)+C*Hb
 *    (`@0x489a0-0x489ac`) with EXPLICIT per-row factor (signed RAM byte
 *    @row+0xd4, `ldrsb @0x48970` — NOTE touch reads +0xd0, a different
 *    byte) and EXPLICIT hanByte (signed RAM byte @struct+0x7b4, `ldrsb
 *    @0x48998`; same struct the layout contentH reads at `@0x43250`).
 *    Draw-side wrap width is live W-29 (`ldrsh W @0x48968` + shared
 *    `sub #0x1d @0x41c50`): `rop3DrawWrapWidth`. Layout wrap stays
 *    135 = 164-29 — the two sides provably differ, never unified.
 *  - contentH closed form SETTLED as structure (`@0x43200-0x43268`):
 *    12E-15+8(E-1)+5TL+Hb*TL with E == rowCount on all four arms
 *    (E set once at `@0x430f8/@0x430fc`, verified no rewrite before
 *    `@0x43200`); `bl @0x7745c @0x43274` return proven side-effect-only
 *    (r0 overwritten on every path before use). `rop3ContentH` takes
 *    hanByte EXPLICITLY — its VALUE (RAM byte writer) is still refused.
 *  - timer pill/bar as single rects, close fade table.
 *
 *  PAINT WORDS COMMITTED (tests/rop3-select-paint-words2.test.js + prose
 *  .analysis/rop3/select-paint-words2.md + build note
 *  .analysis/rop3/select-paint-build.md) — `paintRoP3SelectPlan` executes:
 *  - NO row background fills: `@0x6631c`/`@0x65228` call zero fill routines.
 *    The only row-area fill is the 134x1 divider `@0x47750` (bl @0x3e2b4
 *    DM_FillRectRGB) colour `0x3B352C` (literal `@0x479b8`) at
 *    (CX-66 `sub #0x42 @0x47740`, boxY+30 `add #0x1e @0x47738`, 134 `@0x47744`, 1).
 *  - Backdrop: `bl @0x38fb0 @0x47658` DM_FillRectBlendingRGB, colour
 *    `0x4B4A4A` (literal `@0x479ac`), blend LEVEL 3 (`mov ip,#3 @0x47644`),
 *    rect (0, boxY, live W `@0x47634`, H-boxY `rsb @0x4763c`). The level-3
 *    per-channel LUT is runtime-rebuilt (pack-2 BlendingTableIndex lesson) —
 *    the canvas approximates it full-coverage 50/50, the committed pack-2
 *    `backdrop-blend` convention; the refusal is listed on the plan.
 *  - Colour map follows the CURSOR cell the touch code writes (strhne
 *    `@0x41f10`, cmp `@0x41f08`): selected row white `0x00FFFFFF`
 *    (`mvn @0x4746c`/`@0x47754`), popup unselected `0xC6BEAF` (literal
 *    `@0x479bc` -> `@0x477d4`), general-select unselected `0xC7C1B8`
 *    (literal `@0x479a4` -> `@0x47530`).
 *  - x arms, per continuation (note §3): general select CENTRED at live CX
 *    (`ldrh [r3,#0x48] @0x47520` -> `@0x6631c` at `@0x47580`); 2-choice
 *    popup at CX-66 (`sub #0x42 @0x47740`); continuation 2 at x=30 =
 *    boxX+7 on the 240 layout (`mov r8,#0x1e @0x47b28`/`@0x47b58`) —
 *    exposed via `rop3SelectTextX('inset')`, NEVER auto-selected (the
 *    state->continuation-2 mapping is unlocated; listed as refused).
 *  - Text vertical: Hb = 11 (Font_Init `@0x63a5c`, `strb @0x63ba4`, from
 *    `mov ip,#0xb @0x84ec8`) + the 5 px gaps -> line advance 16,
 *    block top at the PINNED build row rect y (draw and touch disagree
 *    natively, but native draws no row boxes, so the paint uses the build
 *    rects to keep hit-test and visual in sync).
 *  - Clock: `bl @0x42094 @0x47618` (EventMgr_drawContinue) at (W-19 `sub
 *    #0x13 @0x47604`, H-25 `sub #0x19 @0x47600`) on TIMED selects (the
 *    STimer the VM already runs: advanceGameTime recomputes displaySeconds,
 *    the +0xd3 decrement `@0x475c8` twin — the countdown gates only WHETHER
 *    the op exists). The div/mod value is mainFrame[0] (`ldr r3,[r0]
 *    @0x420ac`, r0 = MainFrame_Get @0x84df8 = [GOT+0x74c] = mainFrame
 *    @0xbf1b0), the GLOBAL frame counter (`smull` magic 0x66666667 literal
 *    `@0x421f4` — NOT the `0x64830` GOT addend beside it — `@0x420b4-
 *    @0x420cc`); tens is computed then DISCARDED (`mul r2 @0x420c4`
 *    overwrites); units = frameCount mod 10 gates 0x11 (`cmp #4 @0x420d0`,
 *    `ble @0x420d4`): 0x12 draws ALWAYS, 0x11 draws iff units<=4 (5-on/
 *    5-off blink). Sprites 0x11/0x12 RESOLVED: `bl @0x5a374` is Gbm_getGbm
 *    on `[GOT+0x5a4]` = `_cGUIImage` (struct 0xbcba8, load `ldr r0,[r4,#0x5a4]`
 *    @0x420e4/@0x42178), whose record is `i/MGR_GUI` (Gbm_CreateGbmData
 *    @0x5a7ac call @0x50e24, name literal @0x9ff50; manifest rec 82, 31
 *    children ids 0x00..0x1E, slot stride 0x18, id == child ordinal) —
 *    SERVED, no staging needed: cell 0x11 = child 17 (9x5), cell 0x12 =
 *    child 18 (15x8). `bl @0x3da44` (DM_DrawEffect) draws 0x11 at (x+3,y)
 *    (`add r1,r6,#3 @0x421dc`, `bl @0x421ec`) FIRST when the gate is open,
 *    then 0x12 at (x,y) (`mov r1,r6 @0x4214c`, `bl @0x4215c`); gate closed
 *    draws 0x12 only (@0x420d8 arm). The port's live `frameNo` is the
 *    MainFrame_Process twin (host 50 ms slice count % 1002); absent, 0x11
 *    fails closed ON ITS OWN by name (0x12 still lands). The paint still
 *    FAILS CLOSED on the CLOCK ONLY, by the RECORD NAME (`i/MGR_GUI
 *    children 0x11/0x12`), when the host supplies neither the served bank
 *    nor an explicit sprite pair (backdrop/divider/text still land). NOT
 *    i/IMG_STIMER (GM_LoadImage `b @0x5c6ec @0x42a64` in EventMgr_STimerOn
 *    @0x429f8 -> em+0x458), NOT i/MGR_TIMER (_cTimerImage [GOT+0x5d4]
 *    0xbcbb0 — chapter bar), NOT i/MGR_GM (_cGMImage [GOT+0x274] 0xbcc14).
 *    The @0x42204 sites (EventMgr_drawDnArrow, SAME cells, `mov r1,#0x11
 *    @0x4224c` / `#0x12 @0x422e0`) are (W-19, CY-32 — `ldrh [r3,#0x4a]
 *    @0x47868` + `sub #0x20 @0x47870`, `bl @0x47888`) and (W-19, H-25 —
 *    `ldrh +0x4e @0x47894`, `bl @0x478b4`); the state->site mapping is
 *    LOCATED (sweep-menu-title: CY-32 = op57 text popup + talk complete,
 *    [em+0x84]==4 @0x475ac + isProceedTalk==0 @0x4785c; selects are mode 0
 *    and never reach it) — listed as refused, emitted by the op57-popup
 *    painter; the pinned select verdict is (W-19, H-25).
 *  - CY (`_lcdG+0x4a`) feeds only the UNEMITTED @0x47888 arm (`ldrh +0x4a`
 *    @0x47868; `@0x47bb0` seed role refused) — the emitted paint reads live
 *    W/H/CX and never guesses a CY use.
 */

import { hasFbBlit, blitRop3Image } from './rop3-draw.js';

/** THE frozen select table — single source of truth for every consumer. */
export const /** @type {any} */ ROP3_SELECT = Object.freeze({
  opBase: 0x59, // cmp r0,#0x59 @0x430cc (pack 2 uses 0x40)
  ops: Object.freeze({
    87: Object.freeze({ rows: 3, style: 0 }), // 0x57: flag 0 + op==87 increment -> 3 rows
    88: Object.freeze({ rows: 2, style: 0 }), // 0x58: flag 0 -> 2 rows
    89: Object.freeze({ rows: 3, style: 1 }), // 0x59: style flag -> 3 rows, boxY arm C
    90: Object.freeze({ rows: 2, style: 1 }), // 0x5a: flag 0 -> 2 rows, boxY arm B
  }),
  box: Object.freeze({
    w: 193, // mvn r2,#0x3e @0x431f0 (-> 0xc1); stored @0x431f4, re-read @0x41e08
    boxXSub: 193, // sub r3,r3,#0xc1 @0x4329c
    measureWidth: 164, // mov r1,#0xa4 @0x43208 (layout-side)
    measureDelta: 29, // sub r2,r2,#0x1d @0x41e90 (tap-side: 164 = 193-29)
    contentHFactor: 12, // mov r3,#0xc @0x43230 (PARTIAL term — closed form refused)
    rowGap: 8, // add r7,r7,#8 @0x41e50 (pack 2: 5)
    rowHBase: 11, // add r2,r2,#0xb @0x41ecc (pack 2: +5)
    armA_H: 121, // sub r3,r3,#0x79 @0x432cc (arm A: H-121)
    armBC_H: 75, // sub r3,r5,#0x4b @0x433a4 (arms B/C: H-75; pack 2: H-74)
    armC_Delta: 16, // add r4,r4,#0x10 @0x433e8 (arm C = B+16)
  }),
  corner: Object.freeze({
    w: 51, // mov ip,#0x33 @0x6de14/@0x6de84
    h: 18, // mov ip,#0x12 @0x6de2c/@0x6de98
    xSub: 53, // sub r2,r2,#0x35 @0x6de30 (right zone x = W-53)
    ySub: 20, // sub r3,r3,#0x14 @0x6de28/@0x6de9c (y = H-20)
    leftX: 0, // mov r2,#0 @0x6de8c (left zone — NOT on the select-live path)
  }),
  twoTap: Object.freeze({
    rule: 'first tap on a non-current row moves the cursor ONLY; a tap on the already-current row fires key -5 (confirm)', // strhne @0x41f10 / mvn #4 @0x41f24
    move: 'move',
    confirm: 'confirm',
  }),
});

function requireInt(/** @type {any} */ v, /** @type {any} */ what, /** @type {any} */ min = -Infinity, /** @type {any} */ max = Infinity) {
  if (!Number.isInteger(v) || v < min || v > max) throw new RangeError(`rop3 select: ${what} = ${v}`);
  return v;
}

function requireOp(/** @type {any} */ op) {
  requireInt(op, 'op');
  if (op !== 87 && op !== 88 && op !== 89 && op !== 90) {
    throw new RangeError(`rop3 select: op ${op} (only 87..90 open selects @0x430c8)`);
  }
  return op;
}

/* Row count for an op (style-flag + op==87 derivation @0x430e4-0x430fc). */
export function rop3SelectRowCount(/** @type {any} */ op) {
  return ROP3_SELECT.ops[requireOp(op)].rows;
}

/* boxX = (W-193)>>1 (@0x43290-0x432a0). W is DEVICE-DERIVED: pass it live. */
export function rop3BoxX(/** @type {any} */ W) {
  requireInt(W, 'W', 193 + 2);
  return (W - ROP3_SELECT.box.w) >> 1;
}

/* Which boxY arm an op selects (@0x432a8/@0x432bc selector). */
export function rop3BoxYArm(/** @type {any} */ op) {
  requireOp(op);
  if (op === 0x5a) return 'B'; // cmp r5,#0x5a @0x432a8 -> beq arm B
  return op === 0x59 ? 'C' : 'A'; // style flag (op==89) -> arm C; else arm A
}

/* boxY for an op (@0x432c8-0x433f0). contentH and M are explicit: arms B/C
 *  throw when either is absent (fail closed — M's writer is unlocated, and
 *  a guessed M silently misplaces every row). Arm A ignores both.
 *  `>>1` is the arithmetic asr#1 accumulate (@0x433b4). */
export function rop3BoxY(/** @type {any} */ op, /** @type {any} */ H, /** @type {any} */ contentH, /** @type {any} */ M) {
  requireOp(op);
  requireInt(H, 'H');
  const arm = rop3BoxYArm(op);
  if (arm === 'A') return H - ROP3_SELECT.box.armA_H; // sub #0x79 @0x432cc
  if (contentH === undefined || contentH === null) {
    throw new RangeError(`rop3 select: contentH required for boxY arm ${arm} (op ${op})`);
  }
  if (M === undefined || M === null) {
    throw new RangeError(`rop3 select: live halfword M required for boxY arm ${arm} (op ${op}); writer unlocated, refusing to guess`);
  }
  requireInt(contentH, 'contentH');
  requireInt(M, 'M');
  const base = M + ((H - ROP3_SELECT.box.armBC_H - contentH - M) >> 1); // sub #0x4b @0x433a4
  return arm === 'C' ? base + ROP3_SELECT.box.armC_Delta : base; // add #0x10 @0x433e8
}

/* Pinned PARTIAL contentH term: 12 x rowCount (`mov r3,#0xc @0x43230`).
 *  NOT the closed form — the mul input and the `sub fp,#0xf @0x43240` tail
 *  input are unlocated (bl @0x7745c return refused). Arms B/C take contentH
 *  explicitly so a future located form slots in without touching callers. */
export function rop3ContentHTerm(/** @type {any} */ rowCount) {
  requireInt(rowCount, 'rowCount', 2, 3);
  return ROP3_SELECT.box.contentHFactor * rowCount;
}

/* One row's height: L*F+11+5*(L-1) (@0x41eac-0x41ed8). `lines` = measured
 *  line count (wrap at width 164); `factor` = the signed RAM byte @row+0xd0
 *  (semantics refused — caller supplies, module never invents). The
 *  painter-side min(lines,5) clamp (@0x48990/94) is DRAW-side only; the
 *  touch loop uses raw lines, so no clamp is applied here. */
export function rop3RowH(/** @type {any} */ lines, /** @type {any} */ factor) {
  requireInt(lines, 'lines', 1);
  requireInt(factor, 'factor');
  return lines * factor + ROP3_SELECT.box.rowHBase + 5 * (lines - 1); // x5 idiom @0x41ed0
}

/* Row-record stride for an op (`sub op,#0x59 @0x41df0`, `cmp #1`,
 *  `movls #3` / `movhi #1`): ops 89/90 stride 3, 87/88 stride 1. It steps
 *  the row RECORDS, not the rects — modeled so the derivation is on record,
 *  and deliberately NOT applied to y accumulation (consumer unlocated). */
export function rop3RowStride(/** @type {any} */ op) {
  requireOp(op);
  return op === 89 || op === 90 ? 3 : 1;
}

/* -------------------------------------------------------------- geometry */

/* Full select geometry. `rowHs` = measured per-row heights in px (rowH =
 *  L*F+11+5*(L-1); measure at width 164). Row i rect: (boxX, y_i, 193,
 *  rowH_i) with y_0 = boxY and y_{i+1} = y_i + rowH_i + 8 (@0x41e50/54).
 *  Returns frozen {op, arm, boxX, boxY, contentH, rowCount,
 *  rows:[{i,x,y,w,h}]} — rows are the INCLUSIVE zones: hit <=> x in
 *  [row.x, row.x+193] && y in [row.y, row.y+rowH] (pointInZone @0x6dd80,
 *  bgt @0x6ddb8). W/H (/M/contentH for arms B/C) are live tap-time inputs,
 *  never baked. */
export function rop3SelectGeometry(/** @type {any} */ { op, W, H, M = null, contentH = null, rowHs = [] } = {}) {
  requireOp(op);
  const rowCount = ROP3_SELECT.ops[op].rows;
  if (!Array.isArray(rowHs) || rowHs.length !== rowCount) {
    throw new RangeError(`rop3 select: op ${op} needs ${rowCount} rowHs, got ${Array.isArray(rowHs) ? rowHs.length : typeof rowHs}`);
  }
  const hs = rowHs.map((/** @type {any} */ h, /** @type {any} */ i) => requireInt(h, `rowHs[${i}]`, 1));
  const boxX = rop3BoxX(W);
  const arm = rop3BoxYArm(op);
  const boxY = rop3BoxY(op, H, contentH, M);
  let y = boxY;
  const rows = hs.map((/** @type {any} */ h, /** @type {any} */ i) => {
    const /** @type {any} */ row = Object.freeze({ i, x: boxX, y, w: ROP3_SELECT.box.w, h });
    y += h + ROP3_SELECT.box.rowGap;
    return row;
  });
  return Object.freeze({
    op, arm, boxX, boxY, contentH, M, rowCount,
    rows: Object.freeze(rows),
  });
}

/** Convenience: per-row (lines, factor) pairs instead of measured heights.
 *  `factors` is one factor for every row or one per row (the signed RAM
 *  byte @row+0xd0 is per-record, so per-row is the faithful shape). */
export function rop3SelectGeometryFromLines(/** @type {any} */ { op, W, H, M = null, contentH = null, lineCounts = [], factors = [] } = {}) {
  requireOp(op);
  const rowCount = ROP3_SELECT.ops[op].rows;
  if (!Array.isArray(lineCounts) || lineCounts.length !== rowCount) {
    throw new RangeError(`rop3 select: op ${op} needs ${rowCount} lineCounts`);
  }
  const perRow = Array.isArray(factors) ? factors : lineCounts.map(() => factors);
  if (perRow.length !== rowCount) throw new RangeError(`rop3 select: op ${op} needs ${rowCount} factors`);
  return rop3SelectGeometry({
    op, W, H, M, contentH,
    rowHs: lineCounts.map((/** @type {any} */ lines, /** @type {any} */ i) => rop3RowH(lines, perRow[i])),
  });
}

/* Row hit test — inclusive on all four edges, first hit wins (@0x41eec +
 *  @0x6dd80 core). Returns the row index or -1 (the loop falls through to
 *  the @0x41f18 exit on a full miss). */
export function selectRowAt(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ geometry) {
  if (!geometry || !Array.isArray(geometry.rows)) return -1;
  for (const row of geometry.rows) {
    if (x >= row.x && x <= row.x + row.w && y >= row.y && y <= row.y + row.h) return row.i;
  }
  return -1;
}

/* Native two-tap outcome (@0x41f00-0x41f24). */
export function selectTapOutcome(/** @type {any} */ row, /** @type {any} */ currentSel) {
  if (!Number.isInteger(row) || row < 0) return 'none';
  return row === currentSel ? ROP3_SELECT.twoTap.confirm : ROP3_SELECT.twoTap.move;
}

/* Select-live back zone: the RIGHT-corner rect (W-53, H-20, 51x18)
 *  (@0x6dde8, tested FIRST at bl @0x498c4 before the row loop). Inclusive
 *  edges like every @0x6dd80 client. W/H are live tap-time inputs.
 *  Returns 0 on hit, -1 on miss. The LEFT-corner zone (@0x6de58, x = 0) is
 *  NOT tested here: on the select-live path the touch head never calls it
 *  (it serves the non-select gate @0x6dec4 / combo @0x6df20, keys 35/42). */
export function selectBackZoneAt(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ W, /** @type {any} */ H) {
  requireInt(W, 'W');
  requireInt(H, 'H');
  const c = ROP3_SELECT.corner;
  const zx = W - c.xSub;
  const zy = H - c.ySub;
  if (x >= zx && x <= zx + c.w && y >= zy && y <= zy + c.h) return 0;
  return -1;
}

/* ------------------------------------------------- draw-side decode */

/* THE frozen draw-side table — every value cites an instruction word in
 *  the draw dispatcher @0x48874 / row-measure case @0x48958 / layout
 *  contentH block @0x43200 (prose .analysis/packs23/rop3-select-paint.md).
 *  Kept SEPARATE from ROP3_SELECT so the layout contract (pinned by
 *  tests/rop3-select-build.test.js) is never re-typed. Values whose
 *  writers are unlocated (Hb, F_draw, the +0x4a seed) are NAMED, never
 *  given: callers supply them explicitly and every consumer below fails
 *  closed without them. */
export const /** @type {any} */ ROP3_PAINT = Object.freeze({
  clampMin: 5, // cmp r3,#5 @0x48990 / movge r3,#5 @0x48994 (DRAW-side only)
  mlaFactor: -5, // mvn r2,#4 @0x48974 (draw mla multiplier)
  wrapDelta: 29, // sub r2,r6,#0x1d @0x41c50 (shared getSelectBarLine callee)
  hanStructOff: 0x7b4, // metric-struct offset: literal @0x48a74 (draw) == literal @0x43408 (layout)
  seedOff: 0x4a, // ldrh [lcd,#0x4a] @0x48978 / @0x47bb0 (role refused — seed of the rowH accumulator)
  factorOffDraw: 0xd4, // ldrsb [row,#0xd4] @0x48970 (touch reads +0xd0: a DIFFERENT byte)
  contentHSub: 15, // sub fp,fp,#0xf @0x43240
  contentHRowScale: 8, // add r3,fp,r3,lsl#3 @0x4324c
  contentHLineScale: 5, // add r2,sl,sl,lsl#2 @0x43254
  case7Sub: 19, // sub r6,r6,#0x13 @0x48a4c (case-7 runtime shape: classified, not applied)
  /* ---- PAINT WORDS (tests/rop3-select-paint-words2.test.js — every value
   * below is a pinned instruction word / CONSTANT-RAM literal, and every
   * DEVICE-DERIVED coordinate is taken LIVE at plan-build time, never from
   * this table). ---- */
  paint: Object.freeze({
    backdrop: Object.freeze({
      rgb: '#4b4a4a', rgbWord: 0x4b4a4a, // literal @0x479ac (CONSTANT-RAM)
      level: 3, // mov ip,#3 @0x47644 (IMMEDIATE) — DM_FillRectBlendingRGB blend level
      blendPct: 50, // canvas approximation of the runtime-rebuilt level-3 LUT
      // (pack-2 backdrop-blend convention, .analysis/rop3/select-paint-build.md)
      x: 0, // mov r1,#0 @0x47628 (IMMEDIATE); y/w/h DEVICE-DERIVED @0x47630-@0x47650
      call: 0x38fb0, // bl DM_FillRectBlendingRGB @0x47658
    }),
    divider: Object.freeze({
      rgb: '#3b352c', rgbWord: 0x3b352c, // literal @0x479b8 (CONSTANT-RAM)
      xSub: 66, // sub r1,r3,#0x42 @0x47740 (x = CX - 66, DEVICE-DERIVED minus IMMEDIATE)
      yAdd: 30, // add r2,r7,#0x1e @0x47738 (y = boxY + 30)
      w: 134, // mov r3,#0x86 @0x47744 (IMMEDIATE)
      h: 1, // mov ip,#1 @0x47734 (IMMEDIATE)
      call: 0x3e2b4, // bl DM_FillRectRGB @0x47750
    }),
    text: Object.freeze({
      selected: '#ffffff', selectedWord: 0x00ffffff, // mvn r0,#0xff000000 @0x4746c/@0x47754
      general: '#c7c1b8', generalWord: 0xc7c1b8, // literal @0x479a4/@0x47b80 -> @0x63974
      popupUnselected: '#c6beaf', popupUnselectedWord: 0xc6beaf, // literal @0x479bc -> @0x477d4
    }),
    arms: Object.freeze({
      center: Object.freeze({ cite: 'ldrh [r3,#0x48] @0x47520 -> @0x6631c r1 @0x47580 (live CX centring)' }),
      popup: Object.freeze({ xSub: 66, cite: 'sub r1,r3,#0x42 @0x47740 (CX-66, band left edge)' }),
      inset: Object.freeze({ dx: 7, cite: 'mov r8,#0x1e @0x47b28/@0x47b58 (x=30 == boxX+7 on the W=240 layout)' }),
    }),
    hb: 11, // mov ip,#0xb @0x84ec8 -> strb @0x63ba4 (Font_Init @0x63a5c) — boot value
    lineAdvance: 16, // Hb (11) + the 5 px draw-side gaps (5*(C-1) term @0x489a8)
    wrapDelta: 29, // draw wrap W-29 (@0x48968 + sub #0x1d @0x41c50) — rop3DrawWrapWidth
    clock: Object.freeze({
      xSub: 19, // sub r0,r0,#0x13 @0x47604 (x = W - 19, DEVICE-DERIVED)
      ySub: 25, // sub r1,r1,#0x19 @0x47600 (y = H - 25, DEVICE-DERIVED)
      call: 0x42094, // bl @0x42094 @0x47618 (EventMgr_drawContinue; the (W-19,H-25) site)
      sprites: Object.freeze([0x11, 0x12]), // Gbm ids: mov r1,#0x12 @0x420e8 / #0x11 @0x42170 (load Gbm_getGbm bl @0x5a374, draw DM_DrawEffect bl @0x3da44)
      /* THE resolved digit source. @0x5a374 is Gbm_getGbm: slot array at
       * [bank+8] STRIDE 0x18 (smulbb #0x18 @0x5a398, add @0x5a39c), guarded
       * by the [bank,#4] halfword (cmp r2,r1 / ble @0x5a388-@0x5a390). The
       * bank argument at the load sites is [GOT+0x5a4] (ldr r0,[r4,r8]
       * @0x420e4/@0x42178 with literal 0x5a4 @0x42200; the GOT slot word
       * 0xa6ea4 holds 0xbcba8 = symbol _cGUIImage). _cGUIImage is filled
       * ONCE (cmp r3,#0 guard @0x5a7b0-@0x5a7bc) by Gbm_CreateGbmData
       * @0x5a7ac from the name literal 0x9ff50 'i/MGR_GUI' — call @0x50e24
       * (tail b @0x5a7ac from @0x809a4 and @0x8dcd0). NOT i/IMG_STIMER
       * (GM_LoadImage b @0x5c6ec @0x42a64 inside EventMgr_STimerOn @0x429f8
       * loads it into STimer struct +0x458; name literal 0x9fda8), NOT
       * i/MGR_TIMER (_cTimerImage [GOT+0x5d4] -> 0xbcbb0, created @0x4fec4/
       * @0x50214/@0x7e7ec — the chapter bar bank), NOT i/MGR_GM (_cGMImage
       * [GOT+0x274] -> 0xbcc14, created @0x590a4/@0x71228). Record 82 of
       * public/assets3/manifest.json — SERVED, 31 children (ids 0x00..0x1E
       * in manifest order), so a slot id IS the child ordinal. */
      record: 'i/MGR_GUI',
      recordIndex: 82, // manifest sha256 c1f26087b6f1bedde40ce1fb85ac7a1d9923115352713e9c61ecee58082afb6a
      cells: Object.freeze({
        /* id 0x12 (units): Gbm_getGbm bl @0x5a374 @0x420f0, DM_DrawEffect bl
         * @0x3da44 @0x4215c AT (x, y) — mov r1,r6 @0x4214c. i/MGR_GUI child
         * 18, 15x8 (sha 9b10bbba9a22...).
         * id 0x11 (tens): load @0x42184, draw @0x421ec AT (x+3, y) — add
         * r1,r6,#3 @0x421dc. i/MGR_GUI child 17, 9x5 (sha 54a4309798c8...).
         * The 0x11 draw sits behind the units<=4 gate (cmp r3,#4 @0x420d0 /
         * ble @0x42168) on the value word = word 0 of the accessor result
         * (bl @0x84df8 @0x420a4, ldr r3,[r0] @0x420ac; @0x84df8 returns
         * [GOT+0x74c] -> constant address 0xa8068, a .data word no located
         * writer touches — its static 0xffb3ff60 leaves mod 10 = -4 <= 4,
         * gate OPEN: both cells land, 0x11 first @0x421ec, then b @0x420e0
         * draws 0x12 @0x4215c). NO per-glyph sub-rect is ever passed — the
         * two served children ARE the cells; the VM countdown value decides
         * what they stand for (tens/units), never a pixel window inside. */
        tens: Object.freeze({ sprite: 0x11, child: 17, dx: 3, w: 9, h: 5 }),
        units: Object.freeze({ sprite: 0x12, child: 18, dx: 0, w: 15, h: 8 }),
      }),
      divmod: 10, // smull magic 0x66666667 (literal @0x421f4, NOT the 0x64830 GOT-addend beside it @0x421f8) + mov r1,#0xa @0x420c0: tens @0x420bc DISCARDED (`mul r2 @0x420c4` overwrites, never read again), units @0x420cc gates 0x11
      maxDisplay: 99, // two-digit div/mod display domain (s8 secs <= 127 can exceed it)
      /* THE blink gate (sweep-menu-title hunt): the div/mod value is
       * mainFrame[0] (`ldr r3,[r0] @0x420ac`, r0 = MainFrame_Get @0x84df8 =
       * [GOT+0x74c] = mainFrame @0xbf1b0 — NOT BATTLE_BOX_Y @0xa8068), the
       * GLOBAL frame counter MainFrame_Process @0x6e4d8 increments every
       * tick (`ldr @0x6e4e0`, `cmp #0x3e8 @0x6e4e8`, `+1 @0x6e4ec`, `str
       * @0x6e4f0`, reset to 0 when old > 1000 @0x6e4fc-@0x6e504: runs
       * 0..1001, period 1002). 0x12 draws ALWAYS; 0x11 draws iff
       * (frameCount mod 10) <= 4 (`cmp r3,#4 @0x420d0`, `ble @0x420d4` ->
       * 0x11 arm @0x42168, else 0x12-only @0x420d8) — a 5-on/5-off blink
       * (250 ms each at the 50 ms tick). The countdown seconds gate only
       * WHETHER the clock op exists (timed vs untimed); the port's live
       * `frameNo` input is the MainFrame_Process twin (host 50 ms slice
       * count, wrapped % 1002 exactly like the native reset). */
      frameWrap: 1002, // MainFrame_Process period (0..1001 then 0)
      gateMax: 4, // cmp r3,#4 @0x420d0 / ble @0x420d4: units<=4 shows 0x11
    }),
    clockAlt: Object.freeze({
      ySub: 32, // sub r1,r1,#0x20 @0x47870 — SOURCE halfword ldrh [r3,#0x4a] @0x47868 = CY, so the site is (W-19, CY-32), NOT H-32
      /* LOCATED (sweep-menu-title hunt) — still NOT emitted BY THE SELECT
       * PLAN, by name: the CY-32 arm fires for OP57 TEXT POPUPS whose talk
       * completed: [em+0x84]==4 @0x475ac (mode 4 = setTextScript popup arm
       * `mov r2,#4 @0x4a7e0` -> setTextPopup @0x4a7f8; writers @0x41c94/
       * @0x41b94) + isProceedTalk==0 @0x4785c (([em+0x98]<[em+0x9c]) @0x417bc)
       * on the sl==0 path (sl = (mode>1)?0:1 @0x48914-@0x48924). Selects are
       * mode 0 (sl=1, H-25 arms @0x47618/@0x478b4) and NEVER reach it — the
       * emitter belongs to the op57-popup painter (DIFF). */
      cite: 'bl drawDnArrow @0x42204 @0x47888 (W-19, CY-32): op57 popup + talk complete — LOCATED, emitted by the op57-popup painter, never auto-selected here',
    }),
  }),
});

/* Draw-side min clamp C = min(v,5) (`cmp #5 @0x48990` / `movge #5
 *  @0x48994`). Pure immediate logic — no RAM read, nothing to refuse. */
export function rop3DrawClampValue(/** @type {any} */ v) {
  requireInt(v, 'drawInput');
  return v >= ROP3_PAINT.clampMin ? ROP3_PAINT.clampMin : v;
}

/* Draw-side row height: 5*(C-1)+C*Hb (`sub #1 @0x489a0`, x5 idiom
 *  `@0x489a8`, accumulate `@0x489ac`), where C = min(lines-5F,5)
 *  (`mla @0x4897c` + clamp). `lines` = draw-side line count (measured at
 *  live width W-29, NOT the layout 135 — see rop3DrawWrapWidth);
 *  `factor` = the DRAW-side signed byte @row+0xd4 (semantics refused —
 *  caller supplies, module never invents); `hanByte` = the signed RAM
 *  byte @struct+0x7b4 (VALUE refused — caller supplies). Any absent input
 *  throws instead of painting a guessed height. */
export function rop3DrawRowH(/** @type {any} */ { lines, factor, hanByte } = {}) {
  if (lines === undefined || lines === null) throw new RangeError('rop3 select: lines required for draw rowH (bl @0x41c34 return @0x4896c)');
  if (factor === undefined || factor === null) {
    throw new RangeError('rop3 select: factor required for draw rowH (signed RAM byte @row+0xd4, ldrsb @0x48970; semantics refused, refusing to guess)');
  }
  if (hanByte === undefined || hanByte === null) {
    throw new RangeError('rop3 select: hanByte required for draw rowH (signed RAM byte @struct+0x7b4, ldrsb @0x48998; value unlocated, refusing to guess)');
  }
  requireInt(lines, 'lines');
  requireInt(factor, 'factor');
  requireInt(hanByte, 'hanByte');
  const c = rop3DrawClampValue(lines + ROP3_PAINT.mlaFactor * factor);
  return ROP3_PAINT.contentHLineScale * (c - 1) + c * hanByte;
}

/* Draw-side wrap width: live W-29 (`ldrsh W,[lcd,#0x4c] @0x48968` feeding
 *  the shared `sub #0x1d @0x41c50`). W is DEVICE-DERIVED: pass it live.
 *  Deliberately NOT 135 (164-29): the layout caller `@0x4320c` passes the
 *  164 IMMEDIATE while the draw caller passes live W — the two sides
 *  provably measure at different widths, so no single wrap constant is
 *  shared. */
export function rop3DrawWrapWidth(/** @type {any} */ W) {
  requireInt(W, 'W');
  return W - ROP3_PAINT.wrapDelta;
}

/* contentH closed-form STRUCTURE (`@0x43200-0x43268`):
 *  12E-15 + 8(E-1) + 5TL + Hb*TL, with E == rowCount on all four arms
 *  (E set once `moveq #2 @0x430f8` / `movne #3 @0x430fc`; selector
 *  `cmp #0x57 @0x430e4` + `orreq #1 @0x430e8` yields E=3 for 87/89,
 *  E=2 for 88/90) and TL = total wrap lines (measurable: sum of
 *  getSelectBarLine per token at wrap 135). The `bl @0x7745c @0x43274`
 *  tail is side-effect-only (r0 overwritten on every path before use).
 *  `hanByte` (Hb, `ldrsb @0x43250` from the shared +0x7b4 struct) is
 *  EXPLICIT: its VALUE is unlocated, so absence throws instead of
 *  centering arms B/C on a guessed height. */
export function rop3ContentH(/** @type {any} */ { entryCount, totalLines, hanByte } = {}) {
  if (entryCount === undefined || entryCount === null) throw new RangeError('rop3 select: entryCount required for contentH (r6 at @0x430f8/@0x430fc, 2|3)');
  if (totalLines === undefined || totalLines === null) throw new RangeError('rop3 select: totalLines required for contentH (accumulated @0x43218)');
  if (hanByte === undefined || hanByte === null) {
    throw new RangeError('rop3 select: hanByte required for contentH (signed RAM byte @struct+0x7b4, ldrsb @0x43250; value unlocated, refusing to guess)');
  }
  requireInt(entryCount, 'entryCount', 2, 3);
  requireInt(totalLines, 'totalLines', 0);
  requireInt(hanByte, 'hanByte');
  return (
    12 * entryCount
    - ROP3_PAINT.contentHSub
    + ROP3_PAINT.contentHRowScale * (entryCount - 1)
    + ROP3_PAINT.contentHLineScale * totalLines
    + hanByte * totalLines
  );
}

/* -------------------------------------------------- row-rect paint plan */

/* Pinned text-x per paint arm (note §3, words2 `x-inset` test):
 *  'center' -> live CX (`ldrh [r3,#0x48] @0x47520`, centring fed to @0x6631c
 *  at @0x47580); 'popup' -> CX-66 (`sub #0x42 @0x47740`, the 134-wide band's
 *  left edge); 'inset' -> boxX+7 (`mov r8,#0x1e @0x47b28` — the IMMEDIATE 30
 *  IS boxX+7 on the W=240 layout, so the live form is boxX+7; NEVER baked).
 *  CX/boxX are DEVICE-DERIVED: pass them live. */
export function rop3SelectTextX(/** @type {any} */ arm, /** @type {any} */ { CX, boxX } = {}) {
  requireInt(CX, 'CX');
  requireInt(boxX, 'boxX');
  if (arm === 'center') return CX; // @0x47520
  if (arm === 'popup') return CX - ROP3_PAINT.paint.divider.xSub; // @0x47740
  if (arm === 'inset') return boxX + ROP3_PAINT.paint.arms.inset.dx; // @0x47b28
  throw new RangeError(`rop3 select: paint x-arm '${String(arm)}' is not one of center|popup|inset`);
}

/* Live screen inputs the placement words read (@0x47520 ldrh [r3,#0x48],
 *  @0x47630/@0x47634 ldrsh +0x4e/+0x4c, @0x475f8/@0x475fc): { W, H, CX } —
 *  all required integers, read fresh by the caller from _lcdG at plan-build
 *  time. CY (+0x4a) feeds NO pinned paint word and is deliberately absent. */
function validatePaintScreen(/** @type {any} */ screen) {
  if (!screen || typeof screen !== 'object') return null;
  const { W, H, CX } = screen;
  requireInt(W, 'screen.W', 193 + 2); // W feeds boxX=(W-193)>>1 territory
  requireInt(H, 'screen.H');
  requireInt(CX, 'screen.CX');
  if (H <= 0) throw new RangeError(`rop3 select: screen.H = ${H}`);
  return Object.freeze({ W, H, CX });
}

/* The 0x11 blink gate (drawContinue @0x42094): 0x12 draws ALWAYS; 0x11
 *  draws iff (frameCount mod 10) <= 4 (`cmp r3,#4 @0x420d0`, `ble @0x42168`).
 *  frameNo is the MainFrame_Process twin (host 50 ms slice count): the
 *  native counter runs 0..1001 then resets (period 1002 @0x6e4f8-@0x6e504),
 *  so any non-negative int wraps % 1002 EXACTLY like the native reset.
 *  Returns frozen { frame, units, gateOpen }. Negative/non-integer input
 *  throws (fail closed — the caller lists the refusal, never guesses). */
export function rop3ClockGate(/** @type {any} */ frameNo) {
  if (!Number.isInteger(frameNo) || frameNo < 0) {
    throw new RangeError(`rop3 select: frameNo ${String(frameNo)} is not a usable MainFrame_Process twin (non-negative int, wrapped % ${ROP3_PAINT.paint.clock.frameWrap})`);
  }
  const frame = frameNo % ROP3_PAINT.paint.clock.frameWrap;
  const units = frame % ROP3_PAINT.paint.clock.divmod;
  return Object.freeze({ frame, units, gateOpen: units <= ROP3_PAINT.paint.clock.gateMax });
}

/**
 * @param {any} arg
 * @returns {any}
 */
function selectPlacementDraws(arg) {
  const { pw, placed, arm, geometry, draws, refused } = arg;
  if (!placed) {
    refused.push('backdrop placement: live {W,H} not supplied (words pinned @0x47628-@0x47658 — DEVICE-DERIVED, refusing to bake)');
    refused.push('text x placement: live CX not supplied (@0x47520 ldrh [r3,#0x48] — DEVICE-DERIVED, refusing to bake)');
    if (arm === 'popup') refused.push('divider placement: live CX not supplied (@0x47740 sub #0x42 — DEVICE-DERIVED, refusing to bake)');
    return null;
  }
  // 1. BACKDROP (continuation 1 @0x47620-0x47658): (0, boxY, W, H-boxY).
  const /** @type {any} */ frame = Object.freeze({
    kind: 'backdrop', x: pw.backdrop.x, y: geometry.boxY, w: placed.W, h: placed.H - geometry.boxY,
    rgb: pw.backdrop.rgb, blendLevel: pw.backdrop.level,
    cite: 'DM_FillRectBlendingRGB bl @0x38fb0 @0x47658, colour 0x4B4A4A @0x479ac, level 3 @0x47644, W @0x47634 / H @0x47630 / H-boxY @0x4763c',
  });
  draws.push(frame);
  // 2. DIVIDER — only the 2-choice popup arm paints one (@0x47714-0x47844).
  if (arm === 'popup') {
    draws.push(Object.freeze({
      kind: 'divider',
      x: placed.CX - pw.divider.xSub, y: geometry.boxY + pw.divider.yAdd, w: pw.divider.w, h: pw.divider.h,
      rgb: pw.divider.rgb,
      cite: 'DM_FillRectRGB bl @0x3e2b4 @0x47750, colour 0x3B352C @0x479b8, (CX-66 @0x47740, boxY+30 @0x47738, 134 @0x47744, 1 @0x47734)',
    }));
  }
  return frame;
}

/**
 * @param {any} arg
 * @returns {any}
 */
function selectRowDraws(arg) {
  const { rows, texts, arm, placed, geometry, pw, draws } = arg;
  // 3. ROW TEXTS with the selector's colour map (cursor cell decides).
  for (const row of rows) {
    draws.push(Object.freeze({
      kind: 'row', x: row.x, y: row.y, w: row.w, h: row.h, selected: row.selected,
    }));
    let /** @type {any} */ color;
    if (row.selected) color = pw.text.selected;
    else if (arm === 'popup') color = pw.text.popupUnselected;
    else color = pw.text.general;
    if (placed) {
      draws.push(Object.freeze({
        kind: 'text', row: row.i, text: texts[row.i],
        x: rop3SelectTextX(arm, { CX: placed.CX, boxX: geometry.boxX }),
        y: row.y, // block top at the pinned build row rect (reconciliation pin)
        align: arm === 'center' ? 'center' : 'left',
        placed: true, color,
        width: placed.W - pw.wrapDelta, // draw wrap W-29 (@0x48968 + sub #0x1d @0x41c50)
        lineAdvance: pw.lineAdvance, // Hb 11 + the 5 px gaps
        cite: `set-colour bl @0x63974 (${row.selected ? 'mvn @0x4746c/@0x47754 white' : arm === 'popup' ? 'literal @0x479bc -> @0x477d4 0xC6BEAF' : 'literal @0x479a4 -> @0x47530 0xC7C1B8'}), x-arm ${arm}`,
      }));
    } else {
      draws.push(Object.freeze({
        kind: 'text', row: row.i, text: texts[row.i],
        x: null, y: null, placed: false, color,
        reason: 'placement awaits live {W,H,CX}; colour words pinned (@0x4746c/@0x47754/@0x479a4/@0x479bc)',
      }));
    }
  }
}

/**
 * @param {any} timer
 * @param {any} placed
 * @param {any} pw
 * @returns {any}
 */
function selectClockRefusal(timer, placed, pw) {
  if (!placed) return 'clock placement: live {W,H} not supplied (@0x47600-@0x47604 sub #0x19/#0x13 — DEVICE-DERIVED)';
  if (!Number.isInteger(timer.displaySeconds)) return `clock: displaySeconds = ${String(timer.displaySeconds)} is not an integer (VM countdown byte +0xd3 @0x475c8 twin) — failing closed by name`;
  if (timer.displaySeconds < 0) return '';
  if (timer.displaySeconds > pw.clock.maxDisplay) return `clock: displaySeconds ${timer.displaySeconds} exceeds the two-digit div/mod 10 display (0..${pw.clock.maxDisplay}) — failing closed by name`;
  return null;
}

/**
 * @param {any} arg
 * @returns {any}
 */
function selectClockDraw(arg) {
  const { timer, placed, pw, draws, refused } = arg;
  if (!timer) return;
  const refusal = selectClockRefusal(timer, placed, pw);
  if (refusal !== null) {
    if (refusal) refused.push(refusal);
    return;
  }
  if (!Number.isInteger(timer.frameNo) || timer.frameNo < 0) {
    // The 0x11 gate needs the live frame counter (mainFrame[0]
    // @0x420ac — a per-tick RUNTIME value, never a baked constant). With
    // no usable twin the op still lands 0x12 (unconditional natively)
    // and 0x11 fails closed ON ITS OWN, by name — the units>4 native
    // shape, never a guessed blink phase.
    refused.push(`clock: frameNo ${String(timer.frameNo)} is not a usable MainFrame_Process twin (host 50 ms slice count, non-negative int, wrapped % ${pw.clock.frameWrap}) — 0x11 fails closed by name, 0x12 still lands`);
    draws.push(Object.freeze({
      kind: 'clock',
      x: placed.W - pw.clock.xSub, y: placed.H - pw.clock.ySub,
      value: timer.displaySeconds,
      frameNo: null, units: null, gateOpen: false,
      sprites: Object.freeze([...pw.clock.sprites]),
      record: pw.clock.record,
      cells: pw.clock.cells,
      cite: `bl @0x42094 @0x47618 (r0=W-19 @0x47604, r1=H-25 @0x47600); 0x11 gate unusable without the live frameNo twin — 0x12-only shape (@0x420d8 arm)`,
    }));
    return;
  }
  const gate = rop3ClockGate(timer.frameNo);
  draws.push(Object.freeze({
    kind: 'clock',
    x: placed.W - pw.clock.xSub, y: placed.H - pw.clock.ySub,
    value: timer.displaySeconds,
    frameNo: gate.frame, units: gate.units, gateOpen: gate.gateOpen,
    sprites: Object.freeze([...pw.clock.sprites]),
    record: pw.clock.record,
    cells: pw.clock.cells,
    cite: `bl @0x42094 @0x47618 (r0=W-19 @0x47604, r1=H-25 @0x47600); value = mainFrame[0] (frame counter, MainFrame_Process @0x6e4d8, period ${pw.clock.frameWrap}); tens DISCARDED (@0x420bc-@0x420c4), units = frame mod 10 gates 0x11 (cmp #4 @0x420d0 / ble @0x420d4): ${gate.gateOpen ? 'gate OPEN — 0x11 at (x+3,y) @0x421dc/@0x421ec FIRST, then 0x12 at (x,y) @0x4214c/@0x4215c' : 'gate CLOSED — 0x12 at (x,y) only (@0x420d8 arm)'}; cells = ${pw.clock.record} children 0x11/0x12 — Gbm_getGbm bl @0x5a374 (@0x42184/@0x420f0), DM_DrawEffect bl @0x3da44`,
  }));
}

/**
 * @param {any} arg
 * @returns {any}
 */
function selectRefusedNotes(arg) {
  const { pw, placed, refused } = arg;
  refused.push('answered/close-phase fade (phase compares located, fade table unlocated)');
  refused.push('continuation 2 (@0x47b88) state->arm mapping unlocated: inset x-arm (boxX+7 @0x47b28) reachable via rop3SelectTextX only, never auto-selected');
  refused.push(`@0x42204 clock site (W-19, CY-${pw.clockAlt.ySub} @0x47888): LOCATED (op57 text popup + talk complete, emitter = the op57-popup painter) — never auto-selected here; the pinned select verdict stays (W-19, H-${pw.clock.ySub})`);
  if (placed) refused.push('level-3 blend LUT contents (runtime-rebuilt table; canvas approximates full-coverage 50/50 — pack-2 backdrop-blend convention)');
}

/* Ordered paint plan over the PINNED shared-constant row rects + the decoded
 *  paint words (words2). The touch row loop re-reads the same stored
 *  boxX/boxY/width the painter uses, so these rects keep hit-test and visual
 *  in sync (native draws NO row boxes — the reconciliation pin). With the
 *  live `screen` ({W,H,CX}, read from _lcdG by the caller) the plan carries
 *  the decoded paint: backdrop first (`@0x47620-0x47658`), the 134x1 divider
 *  on the 2-choice popup arm (`@0x4772c-@0x47750`), per-row TEXT placed at
 *  the arm's live x with the COLOUR MAP FOLLOWING THE CURSOR CELL the touch
 *  code writes (strhne @0x41f10 — the reader decides, not a fixed row), and
 *  the STimer clock op at (W-19, H-25) when the select carries a live
 *  countdown. Without `screen` nothing is baked: the plan degrades to the
 *  earlier row-rect-only shape (text `placed:false`, `frame:null`) and lists
 *  every missing live input on `refused` instead. `@0x6631c`/`@0x65228` call
 *  ZERO fill routines — there are NO row background ops in this plan. */
export function describeRoP3SelectDraw(/** @type {any} */ { geometry, texts, sel, screen = null, timer = null } = {}) {
  if (!geometry || !Array.isArray(geometry.rows) || geometry.rows.length < 2 || geometry.rows.length > 3) {
    throw new Error('rop3 select plan: geometry with 2..3 rows required');
  }
  if (!Array.isArray(texts) || texts.length !== geometry.rows.length) {
    throw new Error('rop3 select plan: one text per row');
  }
  requireInt(sel, 'sel', 0, geometry.rows.length - 1);
  const pw = ROP3_PAINT.paint;
  const placed = validatePaintScreen(screen);
  const rowCount = geometry.rows.length;
  const arm = rowCount === 2 ? 'popup' : 'center'; // @0x47488 cmp #4 vs @0x47498 cmpne #2
  const /** @type {any} */ refused = [];
  const rows = geometry.rows.map((/** @type {any} */ row) => Object.freeze({
    i: row.i, x: row.x, y: row.y, w: row.w, h: row.h, selected: row.i === sel,
  }));
  const /** @type {any} */ draws = [];
  const frame = selectPlacementDraws({ pw, placed, arm, geometry, draws, refused });
  selectRowDraws({ rows, texts, arm, placed, geometry, pw, draws });
  selectClockDraw({ timer, placed, pw, draws, refused });
  selectRefusedNotes({ pw, placed, refused });
  return Object.freeze({
    kind: 'rop3-select', sel, op: geometry.op, arm: geometry.arm,
    boxX: geometry.boxX, boxY: geometry.boxY,
    xArm: arm, placed: !!placed, screen: placed,
    rows: Object.freeze(rows),
    draws: Object.freeze(draws),
    frame,
    refused: Object.freeze(refused),
  });
}

/**
 * @param {any} d
 * @param {any} pw
 * @param {any} missing
 * @returns {any}
 */
function validatePlacedSelectText(d, pw, missing) {
  if (!Number.isInteger(d.x) || !Number.isInteger(d.y)) missing.push(`placed text row ${d.row} without live x/y`);
  if (d.color !== pw.text.selected && d.color !== pw.text.general && d.color !== pw.text.popupUnselected) {
    missing.push(`text row ${d.row} colour ${String(d.color)} is not a pinned word`);
  }
  if (!(Number.isInteger(d.width) && d.width >= 1)) missing.push(`text row ${d.row} without live wrap width`);
  if (d.lineAdvance !== pw.lineAdvance) missing.push(`text row ${d.row} lineAdvance ${String(d.lineAdvance)} != Hb+5`);
}

/**
 * @param {any} d
 * @param {any} pw
 * @param {any} missing
 * @returns {any}
 */
function validateSelectBackdrop(d, pw, missing) {
  if (d.rgb !== pw.backdrop.rgb || d.blendLevel !== pw.backdrop.level) missing.push('backdrop rgb/level not the pinned words (0x4B4A4A @0x479ac / level 3 @0x47644)');
  if (!Number.isInteger(d.w) || !Number.isInteger(d.h) || d.h <= 0) missing.push('backdrop carries no live W/H');
}

/**
 * @param {any} d
 * @param {any} pw
 * @param {any} missing
 * @returns {any}
 */
function validateSelectDivider(d, pw, missing) {
  if (d.rgb !== pw.divider.rgb || d.w !== pw.divider.w || d.h !== pw.divider.h) missing.push('divider rgb/w/h not the pinned words (0x3B352C @0x479b8 / 134 / 1)');
  if (!Number.isInteger(d.x) || !Number.isInteger(d.y)) missing.push('divider carries no live CX/boxY');
}

/**
 * @param {any} d
 * @param {any} pw
 * @param {any} missing
 * @returns {any}
 */
function validateSelectClock(d, pw, missing) {
  if (!Array.isArray(d.sprites) || d.sprites.length !== pw.clock.sprites.length) missing.push('clock without the pinned digit sprite ids (0x11/0x12)');
  if (d.record !== undefined && d.record !== pw.clock.record) missing.push(`clock record ${String(d.record)} is not the served bank record (${pw.clock.record})`);
  // Native discards tens (@0x420bc-@0x420c4) — the op carries the gate
  // inputs instead: units (frameNo mod 10, or null when the live twin
  // is absent) + gateOpen. A `tens` field is a stale shape and fails.
  if ('tens' in d) missing.push('clock op carries a stale `tens` field (native discards tens @0x420bc-@0x420c4; the gate runs on frameNo units)');
  if (typeof d.gateOpen !== 'boolean') missing.push('clock without the 0x11 gate verdict (gateOpen)');
  if (!(d.units === null || (Number.isInteger(d.units) && d.units >= 0 && d.units <= 9))) {
    missing.push('clock units not derived (frameNo mod 10, or null)');
  }
}

/**
 * @param {any} d
 * @param {any} pw
 * @param {any} missing
 * @returns {any}
 */
function validateSelectDraw(d, pw, missing) {
  if (d.kind === 'text' && (typeof d.text !== 'string' || d.text.length === 0)) missing.push(`empty row label at row ${d.row}`);
  else if (d.kind === 'text' && d.placed) validatePlacedSelectText(d, pw, missing);
  else if (d.kind === 'backdrop') validateSelectBackdrop(d, pw, missing);
  else if (d.kind === 'divider') validateSelectDivider(d, pw, missing);
  else if (d.kind === 'clock') validateSelectClock(d, pw, missing);
}

/** Fail closed on a malformed plan binding — never paints silently.
 *  Structural checks (empty labels, placed-op integrity, pinned colours) —
 *  the clock's DIGIT BANK is deliberately NOT validated here: a plan may
 *  lawfully execute with the clock failed closed by name (see the painter). */
export function validateRoP3SelectAssets(/** @type {any} */ ops) {
  const /** @type {any} */ missing = [];
  if (!ops || ops.kind !== 'rop3-select' || !Array.isArray(ops.draws)) missing.push('not a rop3-select plan');
  else {
    const pw = ROP3_PAINT.paint;
    for (const d of ops.draws) validateSelectDraw(d, pw, missing);
  }
  if (missing.length) throw new Error(`rop3 select art unavailable: ${missing.join(', ')}`);
  return true;
}

/* Row texts — colour follows the cursor cell (strhne @0x41f10). */
function paintSelectTexts(/** @type {any} */ ctx, /** @type {any} */ texts, /** @type {any} */ font, /** @type {any} */ audit) {
  for (const t of texts) {
    ctx.fillStyle = t.color;
    let lines = 1;
    if (font?.font && typeof font.layout === 'function' && typeof font.drawPage === 'function') {
      const laid = font.layout(t.text, { font: font.font, width: t.width, maxLines: 99, lineHeight: t.lineAdvance, defaultColor: t.color });
      const page = laid?.pages?.[0];
      if (page && page.lines.length) {
        const originX = t.align === 'center' ? t.x - (t.width >> 1) : t.x;
        for (const line of page.lines) {
          const off = t.align === 'center' && line.width < t.width ? (t.width - line.width) >> 1 : 0;
          font.drawPage(ctx, font.font, { lines: [{ ...line, lineIndex: 0 }] }, originX + off, t.y + line.lineIndex * t.lineAdvance, { lineHeight: t.lineAdvance });
        }
        lines = page.lines.length;
      }
    } else {
      ctx.textBaseline = 'top';
      ctx.textAlign = t.align === 'center' ? 'center' : 'left';
      ctx.fillText(t.text, t.x, t.y);
    }
    audit.texts.push({ row: t.row, x: t.x, y: t.y, color: t.color, align: t.align, lines });
    audit.painted += 1;
  }
}

// Clock — the digit cells ARE the served children 0x11 (9x5, the
// frame-GATED overlay — "tens" is the legacy key name, native computes
// tens then DISCARDS it @0x420bc-@0x420c4) and 0x12 (15x8, steady) of
// `i/MGR_GUI` (rec 82, `_cGUIImage` [GOT+0x5a4], Gbm_getGbm bl @0x5a374)
// at the pinned (W-19, H-25) anchor (@0x47600-@0x47604), on their NATIVE
// offsets: gate OPEN -> 0x11 at (x+3, y) (`add r1,r6,#3 @0x421dc`)
// drawn FIRST, then 0x12 at (x, y) (`mov r1,r6 @0x4214c`, `bl @0x4215c`
// after `b @0x420e0`); gate CLOSED -> 0x12 at (x, y) only (@0x420d8
// arm). Host seam: `assets.clockBank` (the served children in manifest
// order) or an explicit `assets.clockSprites` pair (wins). With
// NEITHER the CLOCK fails closed, by name, quoting the RECORD — every
// other pixel above already landed.
function paintSelectClock(/** @type {any} */ ctx, /** @type {any} */ clock, /** @type {any} */ assets, /** @type {any} */ audit) {
  if (!clock) return;
  const pw = ROP3_PAINT.paint;
  const cells = pw.clock.cells;
  const bank = Array.isArray(assets?.clockBank) ? assets.clockBank : null;
  const gatedImg = assets?.clockSprites?.[cells.tens.sprite] ?? (bank ? bank[cells.tens.child] : null);
  const steadyImg = assets?.clockSprites?.[cells.units.sprite] ?? (bank ? bank[cells.units.child] : null);
  const needGated = clock.gateOpen === true;
  const gatedOk = gatedImg && Number.isInteger(gatedImg.width);
  const steadyOk = steadyImg && Number.isInteger(steadyImg.width);
  if (!steadyOk || (needGated && !gatedOk)) {
    audit.clock = {
      refused: `rop3 select clock paint: ${pw.clock.record} (manifest rec ${pw.clock.recordIndex}, _cGUIImage bank GOT+0x5a4 @0xbcba8, Gbm_getGbm bl @0x5a374, draw bl @0x3da44) children 0x11/0x12 are not supplied by the host (assets.clockBank / assets.clockSprites) — failing closed on the CLOCK only, by name`,
      at: { x: clock.x, y: clock.y }, value: clock.value,
    };
    return;
  }
  if (!hasFbBlit(ctx) && typeof ctx.drawImage !== 'function') {
    throw new Error('rop3 select paint: served clock cells need ctx.drawImage (fail closed)');
  }
  if (needGated) {
    blitRop3Image(ctx, gatedImg, clock.x + cells.tens.dx, clock.y);
    audit.painted += 1;
  }
  blitRop3Image(ctx, steadyImg, clock.x + cells.units.dx, clock.y);
  audit.clock = {
    x: clock.x, y: clock.y, value: clock.value,
    frameNo: clock.frameNo ?? null, units: clock.units ?? null, gateOpen: clock.gateOpen === true,
  };
  audit.painted += 1;
}

/* Canvas execution of the decoded paint, in native order:
 *  backdrop -> divider -> row texts (cursor-decided colour map) -> clock.
 *  Every position comes from the plan's LIVE screen inputs; a plan built
 *  without them carries no placement and FAILS CLOSED (nothing is baked to
 *  rescue it, and a blank canvas scores 0 — the sink is required before any
 *  pixel work). The clock's digit cells ARE SERVED: sprite 0x11/0x12 is
 *  `Gbm_getGbm` (`bl @0x5a374`) on `_cGUIImage` — the Gbm bank of record
 *  **`i/MGR_GUI`** (manifest rec 82, name literal @0x9ff50, load @0x50e24),
 *  children 17 and 18 in manifest order (slot stride 0x18; id == child
 *  ordinal). `assets` = { font?: {font, layout, drawPage},
 *  clockBank?: [i/MGR_GUI children in manifest order] OR
 *  clockSprites?: { 0x11: tensImage, 0x12: unitsImage } } — an explicit
 *  sprite pair wins, else the bank's children 17/18 resolve. Cells land at
 *  their NATIVE anchors: 0x11 at (x+3, y) (`add r1,r6,#3 @0x421dc`), 0x12
 *  at (x, y) (`mov r1,r6 @0x4214c`), 0x11 first (gate-open arm @0x42168 ->
 *  b @0x420e0). With NEITHER seam the clock fails closed ON ITS OWN, by
 *  the record NAME (`i/MGR_GUI children 0x11/0x12`) — the backdrop,
 *  divider and texts already landed. */
export function paintRoP3SelectPlan(/** @type {any} */ ctx, /** @type {any} */ plan, /** @type {any} */ assets = {}) {
  if (!ctx || typeof ctx.fillRect !== 'function') {
    throw new TypeError('rop3 select paint: a 2D-context-shaped sink is required (a blank canvas scores 0)');
  }
  validateRoP3SelectAssets(plan);
  const backdrop = plan.draws.find((/** @type {any} */ d) => d.kind === 'backdrop') ?? null;
  const divider = plan.draws.find((/** @type {any} */ d) => d.kind === 'divider') ?? null;
  const clock = plan.draws.find((/** @type {any} */ d) => d.kind === 'clock') ?? null;
  const texts = plan.draws.filter((/** @type {any} */ d) => d.kind === 'text');
  if (!backdrop || texts.some((/** @type {any} */ t) => !t.placed)) {
    throw new Error('rop3 select paint: plan carries no live placement (describeRoP3SelectDraw needs screen {W,H,CX} read from _lcdG — @0x47520/@0x47628-@0x47658 are DEVICE-DERIVED; refusing to bake)');
  }
  const pw = ROP3_PAINT.paint;
  const /** @type {any} */ audit = {
    kind: plan.kind, sel: plan.sel,
    backdrop: null, divider: null, texts: [], clock: null, painted: 0,
  };
  ctx.save();
  // 1. Backdrop: DM_FillRectBlendingRGB level 3, 0x4B4A4A — the world below
  //    the box dims. The level-3 LUT is runtime-rebuilt (pack-2 lesson), so
  //    the canvas approximation is a full-coverage 50/50 (blendPct 50).
  ctx.globalAlpha = pw.backdrop.blendPct / 100;
  ctx.fillStyle = backdrop.rgb;
  ctx.fillRect(backdrop.x, backdrop.y, backdrop.w, backdrop.h);
  ctx.globalAlpha = 1;
  audit.backdrop = { x: backdrop.x, y: backdrop.y, w: backdrop.w, h: backdrop.h, rgb: backdrop.rgb, blendLevel: backdrop.blendLevel };
  audit.painted += 1;
  // 2. Divider (2-choice popup arm only; @0x6631c/@0x65228 paint NO row fills).
  if (divider) {
    ctx.fillStyle = divider.rgb;
    ctx.fillRect(divider.x, divider.y, divider.w, divider.h);
    audit.divider = { x: divider.x, y: divider.y, w: divider.w, h: divider.h, rgb: divider.rgb };
    audit.painted += 1;
  }
  // 3. Row texts — colour follows the cursor cell (strhne @0x41f10).
  paintSelectTexts(ctx, texts, assets?.font ?? null, audit);
  // 4. Clock (see paintSelectClock).
  paintSelectClock(ctx, clock, assets, audit);
  ctx.restore();
  return audit;
}
