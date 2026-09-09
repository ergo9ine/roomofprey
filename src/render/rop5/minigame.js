/** RoP5 (회색도시) QTE and Minigame surfaces, geometry, and verdict rules.
 *
 * Grounded in guest binary symbols & implementations:
 * - QTE engine: `GameQuickTimeEvent` @0x11db19, elements inheriting `QTEElement_Base`.
 *   Activation methods: `ActivateQTE_Tab` @0x11e05d (op 146), `ActivateQTE_Slide` @0x11e105,
 *   `ActivateQTE_Timing` @0x11e171, `ActivateQTE_Rush` @0x11e1d9, `ActivateQTE_Release` @0x11e245,
 *   `ActivateQTE_MiniRush` @0x11df5d.
 *   Screen coordinates are percentages of viewport: `x = xPct * viewW / 100`, `y = yPct * viewH / 100`.
 *   Sprite sets from SET_40: Tab (68), Slide (215), Rush (84), Release (216).
 * - Minigames: opcodes 239..245, forms 36..42:
 *   - LockPick (op 239, form 36): `cMiniGame_LockPick` @0x16563d
 *   - JigsowPuzzle (op 240, form 37): `cMiniGame_JigsowPuzzle` @0x163e11
 *   - Montage (op 241, form 39): `cMiniGame_Montage::Run` @0x1672c4 (ShowForm(39) @0x1672d8)
 *   - Scratch (op 242, form 38): `cMiniGame_Scratch` @0x168a3d
 *   - Keypad (op 243, form 40): `cMiniGame_Keypad` @0x1648ed
 *   - RollNumberLock (op 244, form 41): `cMiniGame_RollNumberLock` @0x167b79
 *   - DialLock (op 245, form 42): `cMiniGame_DialLock::Run` @0x1630c4 (verdict live in ui/rop5/mg-dial.js)
 *
 * @module render/rop5/minigame
 */

import { describeRoP5Cut, describeRoP5Frame, describeRoP5NextCut, freshRoP5Anim, paintRoP5Frame } from './sprite.js';
import {
  createRoP5Jigsow,
  handleRoP5JigsowInput,
} from '../../ui/rop5/mg-jigsow.js';
// [p5-C33] the keypad verdict bytes ARE now read (KeyEnter @0x164374
// byte-compare + __ChangeState @0x164108): the live model lives in the
// UI lane's form-40 controller and is adapted below.
import { createRoP5Keypad, pressRoP5Keypad, tickRoP5Keypad, ROP5_KEYPAD_STATE } from '../../ui/rop5/mg-keypad.js';
import {
  createRoP5DialLock,
  stepRoP5DialLock,
  pressRoP5DialLock,
  moveRoP5DialLock,
  releaseRoP5DialLock,
  cancelRoP5DialLock,
} from '../../ui/rop5/mg-dial.js';

export class RoP5MinigameError extends Error {
  constructor(kind, message) {
    super(`rop5-minigame/${kind}: ${message}`);
    this.name = 'RoP5MinigameError';
    this.kind = kind;
  }
}

function fail(kind, message) {
  throw new RoP5MinigameError(kind, message);
}

// ---------------------------------------------------------------------------
// QTE Constants & Types
// ---------------------------------------------------------------------------

export const ROP5_QTE_TYPES = Object.freeze({
  TAB: 'tab',
  SLIDE: 'slide',
  TIMING: 'timing',
  RUSH: 'rush',
  RELEASE: 'release',
  MINI_RUSH: 'minirush',
});

/** Sprite sets from SET_40 row 0 (`GameQuickTimeEvent` ctor @0x11db18:
 * @0x11db84 `ldrh r4,[r1,#0x680]` then stride 4 — RECORDS of
 * (u16 setNo, u16 motion); the ctor copies the window +0x680..@0x6e5,
 * i.e. 26 records). Shipped bytes: tab/state (68,0..7), slide (215,0..3),
 * rush/text (84,0..3), release (216,0..3), then (71,0..3) and (217,0..1)
 * inside the same window (unattributed element art — published as-is,
 * never guessed). Records beyond +0x6e5 continue (217:2..3, 216/71/217:4..13,
 * 68:8..9) and are read by per-element code directly — e.g.
 * `QTEElement_Timer::__UpdateState_Current` @0x11cda6-@0x11cde8 passes
 * s16[+0x76c]/[+0x76e] = (68, 9) to its state vcall. */
export const ROP5_QTE_SPRITE_SETS = Object.freeze({
  TAB: 68,
  SLIDE: 215,
  RUSH: 84,
  RELEASE: 216,
});
export const ROP5_QTE_ART_OFF = 0x680; // (u16 set, u16 mot) records, stride 4
export const ROP5_QTE_ART_PAIRS = Object.freeze([
  [68, 0], [68, 1], [68, 2], [68, 3], [68, 4], [68, 5], [68, 6], [68, 7],
  [215, 0], [215, 1], [215, 2], [215, 3],
  [84, 0], [84, 1], [84, 2], [84, 3],
  [216, 0], [216, 1], [216, 2], [216, 3],
  [71, 0], [71, 1], [71, 2], [71, 3],
  [217, 0], [217, 1],
]);

/**
 * Read the live QTE art pairs from the shipped SET_40 sheet
 * (same 2100-byte parameter row the marker reads at +0xa/0xc/0xe).
 * @returns {Array<{setNo:number, motion:number}>}
 */
export function roP5QteArt(tables) {
  const rows = tables?.sheets?.SET_40?.rows;
  const n = ROP5_QTE_ART_PAIRS.length;
  if (!rows || rows.byteLength < ROP5_QTE_ART_OFF + n * 4) {
    return ROP5_QTE_ART_PAIRS.map(([setNo, motion]) => ({ setNo, motion }));
  }
  const dv = new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
  const out = [];
  for (let i = 0; i < n; i += 1) {
    out.push({
      setNo: dv.getUint16(ROP5_QTE_ART_OFF + i * 4, true),
      motion: dv.getUint16(ROP5_QTE_ART_OFF + i * 4 + 2, true),
    });
  }
  return out;
}

/**
 * QTE state tag byte [qte+0x10] — full map, each written by its activate
 * arm (P5-AB; Z's "4 = rush" corrected: 4 is MINI_RUSH):
 * -1 idle (ctor @0x11db4c `movs r0,#0xff`), 0 release (@0x11e27c),
 * 1 rush (@0x11e210), 2 timing (@0x11e1a0), 3 slide (@0x11e134),
 * 4 mini-rush (@0x11df86), 5 tab (@0x11e0c0).
 * Activation refuses while busy (`cmp -1` gate in every arm, e.g.
 * @0x11e062-6e); op145 EXTENDS a running mini-rush instead (@0x11dfbc-
 * @0x11dfca: requires state 4 and bars-done < bars-total).
 */
export const ROP5_QTE_STATE = Object.freeze({
  IDLE: -1,
  RELEASE: 0,
  RUSH: 1,
  TIMING: 2,
  SLIDE: 3,
  MINI_RUSH: 4,
  TAB: 5,
});

/**
 * op -> QTE kind + activate body, settled from the SetThreadFunc jump table
 * (@0x110918, idx = op-61; arms read their operands then tail the activate
 * through the `cGameInGameEvent` starters @0x1494cc..@0x14968c, which all
 * run `bl #0x1492f0(ev,-1)` (form close) + `bl #0x150588(timer 0 off)`
 * first). Winner/loser SCRIPT IDS land in [qte+0x20]/[qte+0x22] — the ctor
 * sentinel -1 is @0x11db50-56:
 * 140 rush     case @0x111f6a -> @0x149640 -> ActivateQTE_Rush     @0x11e1d9
 * 141 release  case @0x111f6a -> @0x14968c -> ActivateQTE_Release  @0x11e245
 * 142 timing   case @0x11201c -> @0x1495fc -> ActivateQTE_Timing   @0x11e171
 * 143 slide    case @0x111f6a -> @0x1495b0 -> ActivateQTE_Slide    @0x11e105
 * 144 mini-rush case @0x11201c -> @0x149518 -> ActivateQTE_MiniRush @0x11df5d
 * 145 mini-rush EXTEND -> @0x1494cc -> @0x11dfac
 * 146 tab      case @0x11208a -> @0x14955c -> ActivateQTE_Tab      @0x11e05d
 * (op146's second candidate @0x11381d belongs to op237 — table-proven.)
 * Corpus (all 215 chunks, 193,004 commands, P5-AB census): 140 x44, 141 x28,
 * 142 x29, 143 x78, 144 x17, 145 x76, 146 x6 — all seven types ship.
 */
export const ROP5_QTE_OPS = Object.freeze({
  140: { kind: 'rush', state: 1, activate: 0x11e1d9 },
  141: { kind: 'release', state: 0, activate: 0x11e245 },
  142: { kind: 'timing', state: 2, activate: 0x11e171 },
  143: { kind: 'slide', state: 3, activate: 0x11e105 },
  144: { kind: 'mini-rush', state: 4, activate: 0x11df5d },
  145: { kind: 'mini-rush-extend', state: 4, activate: 0x11dfac },
  146: { kind: 'tab', state: 5, activate: 0x11e05d },
});

/**
 * Decode a QTE-activate command into the record the engine installs.
 * `argBytes` = the command operand span (bytes from tSCP_COMMAND+8).
 * Operand layouts (direct path of each case arm):
 * - op146 (arm @0x1120ce: u32@8, u16@0xc, u16@0xe, u16@0x10, u16@0x12,
 *   u32@0x14): {q, xPct:u16@0xc, yPct:u16@0xe, win:u16@0x10, lose:u16@0x12,
 *   elem:u32@0x14}; press px = trunc(pct*W/100) via viewBox
 *   (@0x11e072-98, /100 @0x2521b8).
 * - op140/141/143/145 (arm @0x111fa8: u16@8, u16@0xa, u16@0xc, u16@0xe,
 *   u32@0x10): {q, arg2:u16@0xa, win:u16@0xc, lose:u16@0xe, elemArg:u32@0x10}
 *   (slide's arg2 -> element+0x24, clamped: >5 -> 0, @0x11da1e-@0x11da42;
 *   tab's win/lose live at @0x10/@0x12 INSTEAD — do not confuse arms).
 * - op142/144 (arm @0x112054: u32@8, u16@0xc, u16@0xe, u32@0x10):
 *   {q:u32@8, win:u16@0xc, lose:u16@0xe, elemArg:u32@0x10}; mini-rush also
 *   writes BARS = u32@8 to [qte+0x14] with counters [0x16]/[0x18] zeroed
 *   (@0x11df74-82; the per-bar array is bars x 10 BYTES — `lsl#3` + `lsl#1`
 *   @0x11df74/@0x11df7a -> new[] @0x11df80 — records {x, y, q, delay, se}).
 * Unknown op -> null (never throws).
 */
export function roP5QteActivate(op, argBytes) {
  const info = ROP5_QTE_OPS[op];
  if (!info || !argBytes || typeof argBytes.length !== 'number') return null;
  const u16 = (o) => (argBytes.length >= o + 2 ? argBytes[o] | (argBytes[o + 1] << 8) : null);
  const u32 = (o) => (argBytes.length >= o + 4
    ? (argBytes[o] | (argBytes[o + 1] << 8) | (argBytes[o + 2] << 16) | (argBytes[o + 3] << 24)) >>> 0
    : null);
  const rec = { kind: info.kind, state: info.state, activate: info.activate };
  if (op === 146) {
    return {
      ...rec,
      q: u32(0),
      xPct: u16(4),
      yPct: u16(6),
      win: u16(8),
      lose: u16(10),
      elemArg: u32(12),
    };
  }
  if (op === 142 || op === 144) {
    const r = {
      ...rec,
      q: u32(0),
      win: u16(4),
      lose: u16(6),
      elemArg: u32(8),
    };
    if (op === 144) r.bars = u32(0); // [qte+0x14]
    return r;
  }
  const r = {
    ...rec,
    q: u16(0),
    arg2: u16(2),
    win: u16(4),
    lose: u16(6),
    elemArg: u32(8),
  };
  // [p5-S13] the arm sxtb's u16@0xa (@0x111fee) and the Slide ctor keeps the
  // LOW BYTE, uxtb > 5 -> 0 (@0x11da1e-42). It is the slide DIRECTION (0..5,
  // tbb @0x11d5ae), not a checkpoint count (`__MakeCheckBox` @0x11da98 has no caller).
  if (op === 143) {
    const d8 = r.arg2 & 0xff;
    r.checkpoints = d8 > 5 ? 0 : d8;
    r.direction = r.checkpoints;
  }
  return r;
}

/**
 * P5-EB verdict rules per QTE kind — the four states every `QTEElement_*`
 * shares (base `__ChangeState` tbb @0x11ccb4 entries 02/06/0b/10 select the
 * PMF pair {delta=0x1c/0x20/0x24/0x28, virtual=1} → vtable slots
 * `__UpdateState_{Appear,Current,Success,Fail}` at base vptr+0x1c/0x20/0x24/0x28,
 * resolved here by reading the four literal pairs at @0x27cd20..0x27cd3f).
 * Every rule below is read from the element's `__UpdateState_Current` this
 * round; the ONLY number that comes from art (or a host) is the per-state
 * frame BUDGET — the base `__SetStateSprite` @0x11d315 arms `[elem+6]` with
 * `cGameSprite::GetCutCount` @0x192a97 of the state's sprite, and `[elem+7]`
 * (the in-state frame counter) advances +`[elem+0x14]` each `__Draw`
 * @0x11d780-82. Without a mounted sprite, `GetCutCount` returns 0 and the
 * state advances the same frame — the model keeps that exact semantics and
 * takes the budget from the caller when art IS mounted.
 *
 * The singleton's terminal return-code mapping is `__Update_NormalQTE`
 * @0x11e535: code 5 → `RunEventScript(s16[qte+0x20])` @0x11e562-66 (WIN
 * leg, op146's u16@0x10, other kinds' u16@c — the op140/1/3/5/6 arm), and
 * code 6 → `RunEventScript(s16[qte+0x22])` @0x11e572-76 (LOSE leg). Any
 * other code (0, 4, 7, 8, 9) just caches at [qte+0x11] and continues.
 * `blt #0` @0x11e57c skips the ctor sentinel −1 (@0x11db50-56) so an
 * un-armed QTE fires nothing.
 */
export const ROP5_QTE_VERDICT_RULES = Object.freeze({
  tab: Object.freeze({
    radius: 75, // @0x11d402 `movs r2,#0x4b`
    // Current: tap inside circle → Success (return 8); else the in-state
    // counter reaching [elem+6] → Fail (return 9). @0x11d3d4-90 / @0x11d448-5c.
    winOn: 'tap-in-circle',
    loseOn: 'instate-timeout',
    addr: 0x11d3d1,
  }),
  timing: Object.freeze({
    radius: 140, // @0x11d486 `movs r2,#0x8c`
    // The Timing element's window is `u8[elem+7] - 5 <= 0x18` (@0x11d4ee-4f4,
    // `subs r3,#5; uxtb r3; cmp r3,#0x18; bls → Success @0x11d4b0`). So a tap
    // in the circle wins ONLY while the Current-state in-frame counter is in
    // [5, 29]; outside that window (or outside the circle) the tap is a
    // Fail (@0x11d4be), and the Current state fails on its own timeout
    // (`u8[elem+7] >= u8[elem+6]` at @0x11d464-6a).
    winOn: 'tap-in-window',
    windowLo: 5, // @0x11d4ee `subs r3, #5` (u8 wrap; window is [lo, lo+0x18])
    windowHi: 29, // @0x11d4f2 `cmp r3, #0x18`
    loseOn: 'instate-timeout-or-mistap',
    addr: 0x11d461,
  }),
  rush: Object.freeze({
    radius: 140, // @0x11cfbc `movs r2,#0x8c`
    // Rush inherits from `QTEElement_Timer` (@0x11d9b9 `bl #0x11d930`) and
    // calls its parent's Current first (@0x11cf7e `bl #0x11cd64`). The parent
    // Timer's [0x36] cap 288 arms Success (@0x11cd70-80 `cmp #0x120; blt` →
    // `vcall+0x10(2)` on the >= leg), which Rush re-reads as "return 8 → keep
    // in Success" (@0x11cf82-86). On a HIT the accumulator at [r4+0x38]/+0x3c
    // (@0x11cfc4-@0x11d000) bumps [0x36] by its integer part per pressed
    // frame; the bump RATE is [elem+0x38], written by `Timer::__ChangeState(1)`
    // @0x11d72a-3a as `vmov 6.0 * (48.0f / float(s16[elem+0x18]))` — the f32
    // literal is @0x11d750 (`0x42400000` = 48.0), the divisor is the base-arg
    // a2 (`ldrsh r2,[r4,#0x18]` @0x11d70c), stored FLOAT at [elem+0x38]
    // (`vstr s15,[r4,#0x38]` @0x11d73a). [elem+0x18] IS op-derived: the ctor
    // `strh r3,[r4,#0x18]` @0x11d8ec with r3 = the installer's stack arg
    // (`ldrsh r3,[sp,#0x24]` @0x11e1f6 = op140/141's 2nd i16 operand), clamped
    // `> 0 else 1` @0x11d904-0a. The machine therefore takes the rate as an
    // explicit `bumpPerFrame` argument (vm.js publishes `e.bumpPerFrame` =
    // 288/operand1); the refusal below fires only when an install carries no
    // derivable operand.
    winOn: 'gauge-full-288',
    gaugeCap: 288, // @0x11cd74 `cmp r2, #0x120`
    loseOn: 'press-target', // [elem+0x25] >= [elem+0x24]; writer absent → refuse
    addr: 0x11cf7b,
  }),
  release: Object.freeze({
    radius: 140, // @0x11d058 `movs r2,#0x8c`
    // Release shares the parent-Timer cap. Each frame while held INSIDE the
    // circle the accumulator bumps [0x36] by the same rate (@0x11d062-@0x11d09c);
    // each frame WITHOUT a press (or outside the circle) [0x36] decrements by
    // 1 with a clamp-at-0 (@0x11d0c2-cc `subs #1; bic r3,r3,r3,asr#31` = max(0,x)).
    // Reaching 288 arms the parent's Success (return 8), which Release passes
    // through as 8 (@0x11d01c-20) — the terminal is then the base Success's 5.
    winOn: 'hold-gauge-full-288',
    gaugeCap: 288,
    decayPerFrame: 1, // @0x11d0c6
    loseOn: 'instate-timeout',
    addr: 0x11d015,
  }),
  // The Slide verdict (op143) uses a per-checkpoint collision set + progress
  // counter; the Slide __UpdateState_Current @0x11d4f9 (464 bytes) is only
  // partially decoded here — the ">= [0x16]" leg arms Fail @0x11d650-5a (return 9)
  // and the "timeout [7] >= [6]" leg arms Success @0x11d504-0c (return 8), but
  // the checkpoint geometry (vcall+0x58/+0x60/+0x64/+0x6c on [elem+0x80]) is a
  // touch-manager vcall family whose meaning was NOT settled this session.
  // REFUSE the slide verdict rather than invent it.
  slide: Object.freeze({
    verdictRefused: 'rop5-qte-verdict-slide-checkpoint-geom-unsettled',
    addr: 0x11d4f9,
  }),
  // MiniRush (op144/145) is a DIFFERENT dispatcher (`__Update_MiniRushQTE`
  // @0x11e385, not `__Update_NormalQTE`) with its own [qte+0x14..0x18] bar
  // counters. It's not the same terminal model as the five element kinds;
  // REFUSE it here so the loop does not push a "normal QTE" verdict onto the
  // mini-rush thread. Zero census parks name it.
  'mini-rush': Object.freeze({
    verdictRefused: 'rop5-qte-verdict-minirush-not-normal-thread',
    addr: 0x11e385,
  }),
});

/**
 * The named refusal the unread QTE lanes return (data, never a throw). The
 * VM lane owns the verdict it publishes; this refusal names WHY a lane is
 * still open after the round-11 byte sweep:
 *   tab/timing → settled this round, see `ROP5_QTE_VERDICT_RULES`.
 *   rush → win rule AND rate are byte-settled (288 cap @0x11cd74, circle 140
 *          @0x11cfbc, rate 288/u16@10 written by `Timer::__ChangeState(1)`
 *          @0x11d72a-3a — vm.js derives `e.bumpPerFrame` from the operand).
 *          The factory still RECEIVES the rate as an argument; the refusal
 *          name (kept because `boot.js` and the `ui/rop5/qte.js` surface pin
 *          it) fires only for an install whose operand did not land. What is
 *          genuinely unsettled for this arm is the collision CENTRE
 *          [elem+0xc]/[+0x10], written only by the Draw out-param @0x11d768 —
 *          the art leg the host `qteCenter` owns.
 *   release → same as rush; the "no-press" leg decrements [0x36] at @0x11d0c2,
 *             but the win threshold is the same parent-Timer cap.
 *   slide / mini-rush → REFUSED above.
 */
export function roP5QteVerdictRefusal(kind) {
  if (kind === 'tab' || kind === 'timing') {
    return { refused: null, note: `rop5-qte-verdict-${kind} settled @${ROP5_QTE_VERDICT_RULES[kind].addr.toString(16)}` };
  }
  const rules = ROP5_QTE_VERDICT_RULES[kind];
  if (rules?.verdictRefused) return { refused: rules.verdictRefused, addr: rules.addr };
  if (rules?.winOn) {
    return {
      refused: `rop5-qte-verdict-${kind}-rate-host-published`,
      addr: rules.addr,
      note: `win rule (${rules.winOn}) is byte-settled; the per-frame bump rate [elem+0x38] IS op-derived (288/u16@10 written by Timer::__ChangeState(1) @0x11d72e-3a, ctor @0x11d8ec, clamp @0x11d904) — the factory receives it as an argument; the open leg is the collision CENTRE [elem+0xc]/[+0x10] (@0x11d6f2, the Draw out-param @0x11d768), which the host publishes`,
    };
  }
  return { refused: `rop5-qte-verdict-${kind || 'type'}-unsettled` };
}

/** The radius is a u8 ARGUMENT of `QTEElement_Base::__CollisionCheck`
 * @0x11cd40 (circle: `(tx-cx)^2+(ty-cy)^2 <= r*r` @0x11cd42-58, the centre is
 * [elem+0xc]/[elem+0x10] @0x11cd46/cd4c), CALLER-SUPPLIED per element kind.
 * P5-DB read the two collision call sites in the per-kind state machines
 * (round-8's fabricated 50 is retired — 50 is no element's byte value):
 *   QTEElement_Tab::__UpdateState_Current   `movs r2,#0x4b` @0x11d402 -> 75
 *   QTEElement_Rush::__UpdateState_Current  `movs r2,#0x8c` @0x11cfbc -> 140
 * The PLAIN `QTEElement_Timer` (the element `createRoP5QtePressRunner`
 * models) performs NO CollisionCheck in its own `__UpdateState_Current`
 * @0x11cd65 — its presses [elem+0x25]/target [elem+0x24] are fed by a touch
 * dispatcher this lane did not attribute to an op operand (see §1 handoff),
 * so its radius is genuinely unattributed. `ROP5_QTE_HIT_RADIUS` is the
 * documented MODEL default (no byte provenance), used only when the caller
 * gives neither a per-kind radius nor an explicit one — never a claim. */
export const ROP5_QTE_HIT_RADIUS = 50;

/** Byte-settled press/collision radius per QTE element kind, from the four
 * `__CollisionCheck` call sites (round-11 P5-EB added `timing` + `release`;
 * `slide` still has no radius proven — see @0x11d4f9 body):
 *   QTEElement_Tab::__UpdateState_Current     `movs r2,#0x4b` @0x11d402 -> 75
 *   QTEElement_Rush::__UpdateState_Current    `movs r2,#0x8c` @0x11cfbc -> 140
 *   QTEElement_Timing::__UpdateState_Current  `movs r2,#0x8c` @0x11d486 -> 140
 *   QTEElement_Release::__UpdateState_Current `movs r2,#0x8c` @0x11d058 -> 140
 * The PLAIN `QTEElement_Timer` (which the press runner still models) performs
 * NO CollisionCheck in its own `__UpdateState_Current` @0x11cd65, so its
 * radius is genuinely unattributed and `ROP5_QTE_HIT_RADIUS` (50) is a
 * MODEL default, not a claim. */
export const ROP5_QTE_HIT_RADIUS_BY_KIND = Object.freeze({
  tab: 75, // @0x11d402 `movs r2,#0x4b`
  rush: 140, // @0x11cfbc `movs r2,#0x8c`
  timing: 140, // @0x11d486 `movs r2,#0x8c`  [p5-EB]
  release: 140, // @0x11d058 `movs r2,#0x8c` [p5-EB]
});

/** Resolve a QTE press radius: explicit > byte-settled per-kind > model
 * default. Never throws; an unknown kind falls back to the documented default. */
export function roP5QtePressRadius(kind, explicit = null) {
  if (Number.isFinite(explicit)) return explicit;
  const byKind = ROP5_QTE_HIT_RADIUS_BY_KIND[kind];
  return Number.isFinite(byKind) ? byKind : ROP5_QTE_HIT_RADIUS;
}

/** `QTEElement_Timer::__UpdateState_Current` @0x11cd64: hard cap s16[+0x36]
 * vs 0x120 = 288 frames -> vcall +0x10(2) (fail) @0x11cd7a-84. */
export const ROP5_QTE_TIMER_CAP_FRAMES = 288;

// ---------------------------------------------------------------------------
// P5-EB QTE VERDICT MACHINE — a per-kind state machine that mirrors the four
// shared states (Appear / Current / Success / Fail) and the element-specific
// rules `QTEElement_{Tab,Timing,Rush,Release}::__UpdateState_Current` compute
// each frame. Every return code matches what the singleton's
// `__Update_NormalQTE` @0x11e535 expects:
//   5  → element reached "Success done", [qte+0x20] WIN script fires.
//   6  → element reached "Fail done",    [qte+0x22] LOSE script fires.
//   0  → busy.
//   7  → Appear done (transition to Current, no code fired upstream).
//   8  → Current succeeded (transition to Success, no code fired).
//   9  → Current failed (transition to Fail, no code fired).
// Every state resets its own in-state counter [elem+7] = 0 and duration
// [elem+6] on __ChangeState via `Base::__SetStateSprite` @0x11d315 — the
// engine's per-state frame budget comes from `GetCutCount` @0x192a97 of the
// armed sprite. Callers who have art mounted pass a `durations` map; without
// it every state's duration defaults to 0, which reproduces the engine
// exactly for a missing sprite (the state advances the same frame it is armed).
// ---------------------------------------------------------------------------

/** Element state (base vtable+0x1c/0x20/0x24/0x28 = Appear/Current/Success/Fail;
 * state -1 is the singleton's idle [qte+0x10] and never appears on an element). */
export const ROP5_QTE_ELEMENT_STATE = Object.freeze({
  APPEAR: 0,
  CURRENT: 1,
  SUCCESS: 2,
  FAIL: 3,
});

/** Frame-advance idiom every base state fn sets on [elem+0x14] so the base
 * __Draw @0x11d780-82 adds 1 to [elem+7] that frame (0 = hold). */
const QTE_FRAME_ADVANCE_STEP = 1;

function qteFrameBudget(v) {
  const d = v.durations ?? {};
  return Number.isFinite(d[v.state]) ? d[v.state] : 0;
}

/** Fresh verdict machine. `record` = the installed QTE activate record
 * (`roP5QteActivate(op, bytes)` result); `opts` carries:
 *   kind       — 'tab' | 'timing' | 'rush' | 'release' | 'slide' | 'mini-rush'
 *   cx, cy     — the element's centre ([elem+0xc]/[+0x10]) in px, host-supplied
 *   radius     — override the byte radius per kind (rare; explicit > byte)
 *   target     — plain-Timer press count (Rush/Release parent, host-published)
 *   bumpPerFrame — [elem+0x38] rate per pressed frame (Rush/Release)
 *   durations  — {0:ap, 1:cur, 2:suc, 3:fail} frame budgets; each is
 *                `cGameSprite::GetCutCount` @0x192a97 of that state's sprite.
 *                Missing / NaN / negative → 0 (engine semantics for no art).
 * Never throws; the caller has already refused any kind this factory doesn't
 * model (slide / mini-rush / unknwn). */
export function createRoP5QteVerdict(record = {}, opts = {}) {
  const kind = opts.kind ?? record.kind ?? null;
  const rules = kind ? ROP5_QTE_VERDICT_RULES[kind] : null;
  const winScript = Number.isInteger(record.win) ? record.win : null; // [qte+0x20]
  const loseScript = Number.isInteger(record.lose) ? record.lose : null; // [qte+0x22]
  return {
    kind,
    rules: rules ?? null,
    state: ROP5_QTE_ELEMENT_STATE.APPEAR,
    frames: 0, // [elem+7] (reset on every state entry)
    durations: Object.fromEntries(
      [0, 1, 2, 3].map((k) => {
        const raw = opts.durations?.[k];
        return [k, Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : 0];
      }),
    ),
    cx: Number.isFinite(opts.cx) ? opts.cx : null,
    cy: Number.isFinite(opts.cy) ? opts.cy : null,
    radius: roP5QtePressRadius(kind, Number.isFinite(opts.radius) ? opts.radius : null),
    target: Number.isInteger(opts.target) && opts.target > 0 ? opts.target : 1,
    presses: 0, // [elem+0x25] (Rush/Release pass through the parent Timer's)
    gauge: 0, // [elem+0x36] Rush/Release accumulator
    bump: Number.isFinite(opts.bumpPerFrame) ? opts.bumpPerFrame : 0,
    winScript,
    loseScript,
    fired: null, // RunEventScript id (the terminal, once fired)
    finished: false, // terminal 5 or 6 reached
    code: 0, // last element __Update return the singleton saw (cache [qte+0x11])
  };
}

/** Terminal fire — mirrors the singleton's `blt #0` @0x11e57c skip for a -1
 * (or missing) script id; a terminal with no id still releases the QTE
 * (ExitQTE @0x11e588 runs before the return-to-busy) so `finished` is
 * always set, but `fired` stays null. */
function finishVerdict(v, code) {
  const scriptId = code === 5 ? v.winScript : code === 6 ? v.loseScript : null;
  const fired = Number.isInteger(scriptId) && scriptId >= 0 ? scriptId : null;
  return { ...v, finished: true, code, fired };
}

/** Advance the state machine by one Update frame; mirrors the base state fn
 * for the current state. `opts.press` (a [x,y] pair) is what the touch
 * dispatcher hands the element THIS frame (a single press event, already
 * attributed to this element). The singleton's own per-frame loop is
 * `__Update_NormalQTE` @0x11e535; the cache at [qte+0x11] only gates the
 * `CreateAlertSprite`@0x11e491 side effects (nothing the model needs). */
export function stepRoP5QteVerdict(v, opts = {}) {
  if (!v || v.finished) return v;
  const budget = qteFrameBudget(v);
  if (v.state === ROP5_QTE_ELEMENT_STATE.APPEAR) {
    // Base __UpdateState_Appear @0x11d24d: `blo → hold, else __ChangeState(1)
    // return 7`. Counter advances via base __Draw's +1/frame rule.
    if (v.frames >= budget) return { ...v, state: ROP5_QTE_ELEMENT_STATE.CURRENT, frames: 0, code: 7 };
    return { ...v, frames: v.frames + QTE_FRAME_ADVANCE_STEP, code: 0 };
  }
  if (v.state === ROP5_QTE_ELEMENT_STATE.CURRENT) {
    const stepped = currentStep(v, opts);
    return stepped;
  }
  if (v.state === ROP5_QTE_ELEMENT_STATE.SUCCESS) {
    // Base __UpdateState_Success @0x11cd11: `[7] >= [6] → return 5`, else
    // arm the draw tick and return 0.
    if (v.frames >= budget) return finishVerdict(v, 5);
    return { ...v, frames: v.frames + QTE_FRAME_ADVANCE_STEP, code: 0 };
  }
  if (v.state === ROP5_QTE_ELEMENT_STATE.FAIL) {
    // Base __UpdateState_Fail @0x11cd29: same shape, terminal code 6.
    if (v.frames >= budget) return finishVerdict(v, 6);
    return { ...v, frames: v.frames + QTE_FRAME_ADVANCE_STEP, code: 0 };
  }
  return v;
}

/** Per-kind Current: Tab and Timing follow their own `__UpdateState_Current`
 * legs (the timeout at @0x11d3d4-90 / @0x11d464-6a and the hit leg
 * @0x11d448 / @0x11d4ec). Rush/Release follow the parent-Timer's [0x36]
 * gauge + cap; a missing press rate just leaves the gauge idle, so a Rush
 * with no `bumpPerFrame` will fail on the timeout (returning 9 then 6),
 * which is honest. `opts.press` is `null` or `[x,y]`. */
function currentStep(v, opts) {
  const budget = qteFrameBudget(v);
  const kind = v.kind;
  if (kind === 'tab') {
    if (v.frames >= budget) {
      // @0x11d3d4 `blo → check tap`, `>=` → vcall+0x10(3)=Fail, return 9.
      return { ...v, state: ROP5_QTE_ELEMENT_STATE.FAIL, frames: 0, code: 9 };
    }
    const hit = Number.isFinite(v.cx) && Number.isFinite(v.cy)
      && Array.isArray(opts.press) && roP5QteHit(v.cx, v.cy, opts.press[0], opts.press[1], v.radius);
    if (hit) {
      // @0x11d452 vcall+0x30(1) (__PlayTouchSE) then vcall+0x10(2)=Success, return 8.
      return { ...v, state: ROP5_QTE_ELEMENT_STATE.SUCCESS, frames: 0, code: 8 };
    }
    return { ...v, frames: v.frames + QTE_FRAME_ADVANCE_STEP, code: 0 };
  }
  if (kind === 'timing') {
    if (v.frames >= budget) {
      return { ...v, state: ROP5_QTE_ELEMENT_STATE.FAIL, frames: 0, code: 9 };
    }
    const touching = Array.isArray(opts.press);
    const inside = touching && Number.isFinite(v.cx) && Number.isFinite(v.cy)
      && roP5QteHit(v.cx, v.cy, opts.press[0], opts.press[1], v.radius);
    if (touching) {
      const rules = ROP5_QTE_VERDICT_RULES.timing;
      const inWindow = v.frames >= rules.windowLo && v.frames <= rules.windowHi;
      // @0x11d48c `cmp r0,#0; bne @0x11d4ec` = a hit goes to the window check;
      // a miss falls through @0x11d490 (the float anim) and stays busy.
      if (inside) {
        if (inWindow) return { ...v, state: ROP5_QTE_ELEMENT_STATE.SUCCESS, frames: 0, code: 8 };
        return { ...v, state: ROP5_QTE_ELEMENT_STATE.FAIL, frames: 0, code: 9 };
      }
    }
    return { ...v, frames: v.frames + QTE_FRAME_ADVANCE_STEP, code: 0 };
  }
  if (kind === 'rush') {
    const rules = ROP5_QTE_VERDICT_RULES.rush;
    // Parent Timer's Current first: [0x36] >= 288 → arm Success (return 8).
    if (v.gauge >= rules.gaugeCap) {
      return { ...v, state: ROP5_QTE_ELEMENT_STATE.SUCCESS, frames: 0, code: 8 };
    }
    // The rush's own hit leg @0x11cfc4-@0x11d000 bumps [0x36] by the [0x38]
    // rate ONLY when a press is inside the circle this frame.
    const inside = Number.isFinite(v.cx) && Number.isFinite(v.cy)
      && Array.isArray(opts.press) && roP5QteHit(v.cx, v.cy, opts.press[0], opts.press[1], v.radius);
    const gauge = inside ? v.gauge + v.bump : v.gauge;
    // [p5-S13] F3 / qte-tab-timing-05: Timer/Rush Current (@0x11cd64-0x11ce86, @0x11cf7a-
    // 0x11d012) read no [7]/[6] budget; the guest LOSE is the press-target
    // clock (render/rop5/qte-engine.js `timerCurrent`, the live path). This
    // legacy test model keeps the gauge rule only.
    return { ...v, gauge, frames: v.frames + QTE_FRAME_ADVANCE_STEP, code: 0 };
  }
  if (kind === 'release') {
    const rules = ROP5_QTE_VERDICT_RULES.release;
    if (v.gauge >= rules.gaugeCap) {
      return { ...v, state: ROP5_QTE_ELEMENT_STATE.SUCCESS, frames: 0, code: 8 };
    }
    // @0x11d01c: parent returned 8 → keep going. Parent's "6" would
    // transition Rush/Release to state 3 (Fail, return 9) — but the parent's
    // "done flag" needs [elem+0x25] >= [elem+0x24], which no writer in the
    // QTE code sets (P5-DB §1) — so Release's terminal comes only via the
    // Current timeout or the parent Timer's cap.
    const inside = Number.isFinite(v.cx) && Number.isFinite(v.cy)
      && Array.isArray(opts.press) && roP5QteHit(v.cx, v.cy, opts.press[0], opts.press[1], v.radius);
    const gauge = inside
      ? v.gauge + v.bump
      : Math.max(0, v.gauge - rules.decayPerFrame); // @0x11d0c2-cc
    // [p5-S13] F3 / qte-tab-timing-05: no Release-Current budget leg either (@0x11d014-0x11d0ce).
    return { ...v, gauge, frames: v.frames + QTE_FRAME_ADVANCE_STEP, code: 0 };
  }
  // Slide/mini-rush and unknown kinds are refused by `roP5QteVerdictRefusal`;
  // the loop must not step them. If a caller does anyway, hold at busy and
  // never emit a verdict — a silent hold is safer than an invented verdict.
  return v;
}

/** Screen dim under the QTE: `GameQuickTimeEvent::Draw` @0x11df18-22
 * `FillFullAlphaRect(0,0,0,0, alpha=0x3c)` — [p5-S14 review] black at 60
 * PERCENT (the alpha byte is tBLIT_FX+0x13, @0x181822 / @0x1b28a0). */
export const ROP5_QTE_DIM_ALPHA = 0x3c;

/**
 * Convert percentage coordinates to design viewport pixels.
 */
export function qteToScreenXY(xPct, yPct, viewW = 960, viewH = 640) {
  return {
    x: Math.trunc((xPct * viewW) / 100),
    y: Math.trunc((yPct * viewH) / 100),
  };
}

// ---------------------------------------------------------------------------
// QTE published-state planning — P5-AB retired the invented P5-R verdict
// model (createRoP5Qte/stepRoP5Qte/handleRoP5QteInput: window 0.45..0.55,
// hold 15 frames, duration 60, rush count 10 — no byte provenance). The VM
// lane publishes the live QTE state (roP5QteActivate + its own element
// verdict); planRoP5Qte below renders it byte-faithfully.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// QTE Plan & Paint
// ---------------------------------------------------------------------------

/**
 * Plan the live QTE frame in engine order. `GameQuickTimeEvent::Draw`
 * @0x11def8 (K-scene §1.1 step 5, @0x151686):
 * 1. gate: s8[qte+0x10] != -1 (@0x11defc/def4 — idle draws nothing);
 * 2. full-target black dim at alpha 0x3c (@0x11df1c-22
 *    `FillFullAlphaRect(0,0,0,0,[sp]=0x3c)`, black forced @0x181850);
 * 3. the centred state sprite [qte+0xc] at (W>>1, H>>1), mode 1 -> ticks its
 *    own cuts (@0x11df26-3c: `sbfx r2,[sp+0x10],#1,#0x10` = W>>1, same H);
 * 4. per-element press targets at the ACTIVATE-time percentage coords —
 *    `ActivateQTE_Tab` @0x11e072-98: `x = trunc(xPct*W/100)`,
 *    `y = trunc(yPct*H/100)` (mul + /100 @0x2521b8). The percentage->pixel
 *    rule is PROVEN for the tab arm only; the other kinds keep the pct in
 *    their element record (`QTEElement_Base` ctor @0x11d8e6/@0x11d8ec) and
 *    the VM lane publishes (or refuses) their press placement — this
 *    planner emits no synthetic px and no NaN for a missing number.
 */
export function planRoP5Qte(qte, viewW = 960, viewH = 640) {
  if (!qte) return { ops: [] };
  const ops = [];
  // @0x11defc gate: s8[qte+0x10] == -1 draws nothing (`idle` or state -1).
  if (qte.idle === true || qte.state === ROP5_QTE_STATE.IDLE) return { ops, viewW, viewH };

  ops.push({
    kind: 'qte-dim',
    box: { x: 0, y: 0, w: viewW, h: viewH },
    color: 0xff000000,
    alpha: ROP5_QTE_DIM_ALPHA / 100, // [p5-S14 review] a percent (0.6), as the live qte-engine.js dim (ROP5_QTE_DIM_ALPHA_PCT / 100)
  });
  if (qte.centerSprite && qte.centerSprite.setNo != null) {
    ops.push({
      kind: 'qte-state-sprite',
      x: viewW >> 1,
      y: viewH >> 1,
      sprite: qte.centerSprite,
    });
  }

  let setNo = ROP5_QTE_SPRITE_SETS.TAB;
  if (qte.type === ROP5_QTE_TYPES.SLIDE) setNo = ROP5_QTE_SPRITE_SETS.SLIDE;
  else if (qte.type === ROP5_QTE_TYPES.RUSH || qte.type === ROP5_QTE_TYPES.MINI_RUSH) setNo = ROP5_QTE_SPRITE_SETS.RUSH;
  else if (qte.type === ROP5_QTE_TYPES.RELEASE) setNo = ROP5_QTE_SPRITE_SETS.RELEASE;

  const op = {
    kind: 'qte-indicator',
    type: qte.type,
    radius: roP5QtePressRadius(qte.type, Number.isFinite(qte.radius) ? qte.radius : null),
    setNo,
    motion: qte.motion ?? 0,
    status: qte.status ?? null,
    winScript: qte.winScript ?? null,
    loseScript: qte.loseScript ?? null,
  };
  if (Number.isFinite(qte.xPct) && Number.isFinite(qte.yPct)) {
    const center = qteToScreenXY(qte.xPct, qte.yPct, viewW, viewH);
    op.x = center.x;
    op.y = center.y;
  } else {
    op.pressRefused = 'rop5-qte-press-geometry-unsettled';
  }
  if (Number.isInteger(qte.currentCount) && Number.isInteger(qte.targetCount)) {
    op.progress = qte.currentCount / Math.max(1, qte.targetCount);
  }
  if (Number.isInteger(qte.timingCursor)) op.timingCursor = qte.timingCursor;

  ops.push(op);
  return { ops, viewW, viewH };
}

function paintQteSpriteRecord(ctx, assets, setNo, dataIdx, cutIdx, x, y) {
  const parsed = assets?.spriteSet?.(setNo);
  if (!parsed) return 0;
  const data = parsed.spriteDatas?.[dataIdx] ?? parsed.datas?.[dataIdx];
  if (!data || !data.cuts?.[cutIdx]) return 0;
  const cutPlan = describeRoP5Cut(parsed, { x, y }, data.cuts[cutIdx], { set: setNo });
  if (!cutPlan || cutPlan.frameIdx < 0) return 0;
  const images = new Map();
  const frame = parsed.frames[cutPlan.frameIdx];
  for (const part of frame?.parts ?? []) {
    if (!images.has(part.image)) {
      images.set(part.image, assets.imageSize?.(setNo, part.image) ?? { w: 0, h: 0 });
    }
  }
  const framePlan = describeRoP5Frame(parsed, cutPlan.frameIdx, {
    mode: 'fx',
    set: setNo,
    fx: cutPlan.fx,
    flipXbit: cutPlan.flipXbit,
    images,
    pt: cutPlan.origin,
  });
  if (!framePlan) return 0;
  return paintRoP5Frame(ctx, framePlan, { image: (i) => assets.spriteImage?.(setNo, i) });
}

/**
 * Paint a QTE plan. Art comes from the caller's asset store (real sprite
 * records for sets 68/215/84/216 via `roP5QteArt`); ops without resolvable
 * art emit nothing (never a synthetic shape).
 */
export function paintRoP5Qte(ctx, plan, assets) {
  let painted = 0;
  for (const op of plan.ops) {
    if (op.kind === 'qte-dim') {
      ctx.save();
      ctx.globalAlpha = op.alpha;
      ctx.fillStyle = '#000000';
      ctx.fillRect(op.box.x, op.box.y, op.box.w, op.box.h);
      ctx.restore();
      painted += 1;
    } else if (op.kind === 'qte-state-sprite' || op.kind === 'qte-indicator') {
      const s = op.kind === 'qte-state-sprite' ? op.sprite : { setNo: op.setNo, dataIdx: op.motion ?? 0, cutIdx: 0 };
      if (s?.setNo == null) continue;
      painted += paintQteSpriteRecord(ctx, assets, s.setNo, s.dataIdx ?? 0, s.cutIdx ?? 0, op.x, op.y);
    }
  }
  return painted;
}

/**
 * Circle press test, byte-faithful to `__CollisionCheck` @0x11cd40:
 * `(tx-cx)^2 + (ty-cy)^2 <= r^2` with the CALLER-SUPPLIED u8 radius
 * (`muls r2,r2,r2` @0x11cd42). Returns hit boolean.
 */
export function roP5QteHit(cx, cy, tx, ty, radius = ROP5_QTE_HIT_RADIUS) {
  const dx = tx - cx;
  const dy = ty - cy;
  return dx * dx + dy * dy <= radius * radius;
}

// ---------------------------------------------------------------------------
// Minigame Models (Forms 36..42, Opcodes 239..245)
//
// STATUS (P5-DB verdict sweep, byte re-read this session): the seven form-
// hosted minigames are NOT byte-settled PLAYABLE models except ONE. P5-DB
// verified `__CheckMatchKeyNumber` @0x1678e8 directly (d0*1000+d1*100+d2*10+d3
// vs [this+0xd4], success tail `b.w #0x1676d8` @0x167926) — that arithmetic
// alone is kept as a live model. [p5-C33] KEYPAD has since been byte-read
// end to end (install @0x11361e, Run/SetKeypadParam @0x1648d4/0x16476c,
// __ProcNumberKeyInput @0x1645c4 + char table @0x27d938, KeyEnter
// byte-compare @0x1643b8, __ChangeState @0x164108, ForeLayer exit fire
// @0x16428e, Proc @0x163f74) and is a live model again — implemented in
// ui/rop5/mg-keypad.js and adapted in createRoP5Minigame below. The other
// five verdict rules the prior model FABRICATED (scratch pixel threshold 0.7, montage
// default targetParts {hair:1,..}, dial combination, lockpick cylinders,
// jigsow piece count) were never read from `cMiniGame_*::__Check*`; per the
// round-8 rule an invented verdict is worse than a park, so `handleRoP5Minigame
// Input`/`createRoP5Minigame` now RETURN the named refusal
// `rop5-minigame-verdict-unproven` with the minigame's Run address — never a
// fake `success`/`fail`.
// [p5-S01] P5-C06 settles the DISPATCH + FIRE layers (registry below): every
// op239-245 case parks (IsThisFuncForThread constant-1 @0x11065a-5c, tbh poll
// @0x11044e-72 -> per-game ::Proc = instance-null check), and every verdict
// fires its result word through RunEventScript with b3=0 (ADD [0x20],
// negatives skipped — the seven _OnDraw sites are cited per entry). The
// montage correct vector IS pinned now: literal @0x1671a0 (0x116887) + pc
// @0x167126 (`add r1,pc` @0x167122) = 0x27D9AD, bytes `00 04 03 00 01` — the
// old "GOT-relocated, not offline-readable" note was wrong (pc-relative
// addends are never R_ARM_RELATIVE-relocated). Per-game INPUT/STATE machines
// land with G-MG-1..7 (loop-local drives in boot.js). None of these is on
// the render mount's critical path (only op241 is closure-reachable, 1 block).
// [P5-C31] Jigsow delegates to ui/rop5/mg-jigsow.js (SetJigsowParam/__Update/
// __ChangeState read end to end) instead of refusing.
// ---------------------------------------------------------------------------

/** Run-address per form-hosted minigame (the refusal's case address). */
export const ROP5_MINIGAME_RUN_ADDR = Object.freeze({
  lockpick: 0x16563d, // op239 form36 cMiniGame_LockPick
  jigsow: 0x163e11, // op240 form37 cMiniGame_JigsowPuzzle
  montage: 0x1672c4, // op241 form39 cMiniGame_Montage::Run
  scratch: 0x168a3d, // op242 form38 cMiniGame_Scratch
  keypad: 0x1648ed, // op243 form40 cMiniGame_Keypad (verdict PROVEN @0x1643b8 [p5-C33])
  roll_number_lock: 0x167b79, // op244 form41 (verdict PROVEN @0x1678e8)
  dial_lock: 0x1630c4, // op245 form42 cMiniGame_DialLock::Run (verdict PROVEN, live below)
});

/** The named refusal the unproven verdict lanes return (data, never a throw). */
export function rop5MinigameVerdictRefusal(kind) {
  const addr = ROP5_MINIGAME_RUN_ADDR[kind];
  return {
    status: 'refused',
    refused: 'rop5-minigame-verdict-unproven',
    kind: kind ?? null,
    addr: addr ?? null,
    note: 'cMiniGame_* verdict not read from bytes (roll_number_lock @0x1678e8 and dial_lock @0x162b30 are live)',
  };
}

export const ROP5_MINIGAME_FORMS = Object.freeze({
  LOCKPICK: 36,
  JIGSOW: 37,
  SCRATCH: 38,
  MONTAGE: 39,
  KEYPAD: 40,
  ROLL_NUMBER_LOCK: 41,
  DIAL_LOCK: 42,
});

// ---------------------------------------------------------------------------
// [p5-S01] P5-C06: the per-game dispatch registry.
//
// One entry per minigame op: the VM case decodes operands + arms the wait,
// the play loop mounts the form hook + drives the controller, and the G-MG
// batches register each game's input/state machine here (new files only —
// they call `registerRoP5MinigameController`, never edit the table).
//
// Native ground (all re-read S01): the shared launch case @0x113580
// (239/240/241/242/244: StopSkip + SetDeadAllEventUiForm(-1) + shared-gate
// (u32, i16, i16) + tail `b.w ::Run`), the keypad case @0x11361e (text ptr +
// (i16, i16), tail @0x1648d4), the dial case @0x113676 ((u16@8==1) bool + 4
// direct bytes + (i16, i16), CALL bl @0x1630c4). Thread-1 @0x11065a-5c; tbh polls
// @0x11044e..@0x110472 -> per-game ::Proc (instance-null check, all seven
// bodies identical). Verdicts fire their result word via RunEventScript with
// b3=0 (ADD [0x20]), negatives skipped — fireSite per entry.
// Result words: lockpick [0x110], jigsow [0xf4], montage [0x270], scratch
// [0xc8], keypad [0x13c], roll_number_lock [0xd8], dial_lock [0x144].
// ---------------------------------------------------------------------------

/** op -> frozen dispatch descriptor (game = the `createRoP5Minigame` kind). */
export const ROP5_MINIGAME_OPS = Object.freeze({
  239: Object.freeze({
    op: 239, game: 'lockpick', formId: 36, run: 0x165624,
    caseAddr: 0x113580, poll: 0x11044e, proc: 0x164acc,
    resultField: 0x110, fireSite: 0x1654c0,
    waitKind: 'minigame-lockpick', verb: 'resolveMinigameLockpick',
  }),
  240: Object.freeze({
    op: 240, game: 'jigsow', formId: 37, run: 0x163df8,
    caseAddr: 0x113580, poll: 0x110454, proc: 0x1631fc,
    resultField: 0xf4, fireSite: 0x163b52,
    waitKind: 'minigame-jigsow', verb: 'resolveMinigameJigsow',
  }),
  241: Object.freeze({
    op: 241, game: 'montage', formId: 39, run: 0x1672c4,
    caseAddr: 0x113580, poll: 0x11045a, proc: 0x165a8c,
    resultField: 0x270, fireSite: 0x1662c4,
    waitKind: 'minigame-montage', verb: 'resolveMinigameMontage',
  }),
  242: Object.freeze({
    op: 242, game: 'scratch', formId: 38, run: 0x168a24,
    caseAddr: 0x113580, poll: 0x110460, proc: 0x167bf4,
    resultField: 0xc8, fireSite: 0x16884c,
    waitKind: 'minigame-scratch', verb: 'resolveMinigameScratch',
  }),
  243: Object.freeze({
    op: 243, game: 'keypad', formId: 40, run: 0x1648d4,
    caseAddr: 0x11361e, poll: 0x110466, proc: 0x163f74,
    resultField: 0x13c, fireSite: 0x1642a4,
    waitKind: 'minigame-keypad', verb: 'resolveMinigameKeypad',
  }),
  244: Object.freeze({
    op: 244, game: 'roll_number_lock', formId: 41, run: 0x167b60,
    caseAddr: 0x113580, poll: 0x11046c, proc: 0x1673ec,
    resultField: 0xd8, fireSite: 0x1677ec,
    waitKind: 'minigame-roll-number-lock', verb: 'resolveMinigameRollNumberLock',
  }),
  245: Object.freeze({
    op: 245, game: 'dial_lock', formId: 42, run: 0x1630c4,
    caseAddr: 0x113676, poll: 0x110472, proc: 0x1620f8,
    resultField: 0x144, fireSite: 0x1624e8,
    waitKind: 'minigame-dial-lock', verb: 'resolveMinigameDialLock',
  }),
});

/** Descriptor for a minigame op (null outside 239..245). */
export function rop5MinigameForOp(op) {
  return ROP5_MINIGAME_OPS[op] ?? null;
}

/** Descriptor for a minigame wait kind (null when not a minigame park). */
export function rop5MinigameForWaitKind(kind) {
  for (const e of Object.values(ROP5_MINIGAME_OPS)) if (e.waitKind === kind) return e;
  return null;
}

/** Descriptor for a minigame kind (null when unknown). */
export function rop5MinigameForGame(game) {
  for (const e of Object.values(ROP5_MINIGAME_OPS)) if (e.game === game) return e;
  return null;
}

// Per-game controller implementations for this render-lane registry:
// { create: (params) -> ctrl, step: (ctrl, input) -> ctrl }. A controller is
// `{ game, formId, params, done, resultId, ...gameState }`: `done` turns true
// exactly when the byte-settled verdict lands, and `resultId` is the verdict's
// RunEventScript id (>= 0; the resolve verb skips negatives like the native
// `cmp #0; blt` at each fireSite). The shipped play loop drives all seven
// games loop-locally in boot.js (ui/rop5/mg-*.js on the S01 parks); this
// registry stays empty in that path and its mount API refuses by name.
const ROP5_MINIGAME_CONTROLLERS = new Map();

/**
 * Register a game's controller (G-MG batches call this from their new file).
 * @returns {{game:string}|{refused:string}} — refused when the game is unknown
 *   or the implementation is malformed (never throws: the mount stays named).
 */
export function registerRoP5MinigameController(game, impl) {
  if (!rop5MinigameForGame(game)) return { refused: `rop5-minigame-unknown:${game}` };
  if (!impl || typeof impl.create !== 'function' || typeof impl.step !== 'function') {
    return { refused: `rop5-minigame-controller-malformed:${game}` };
  }
  ROP5_MINIGAME_CONTROLLERS.set(game, { create: impl.create, step: impl.step });
  return { game };
}

/** The registered controller implementation for a game (null until G-MG). */
export function rop5MinigameController(game) {
  return ROP5_MINIGAME_CONTROLLERS.get(game) ?? null;
}

/**
 * Mount a controller for a launch (null when its G-MG batch has not landed).
 * `params` is the VM launch event's decoded operand record.
 */
export function mountRoP5MinigameController(game, params) {
  const impl = rop5MinigameController(game);
  if (!impl) return null;
  const entry = rop5MinigameForGame(game);
  const ctrl = impl.create(params ?? {});
  if (!ctrl || typeof ctrl !== 'object') return null;
  return { game, formId: entry.formId, params: params ?? {}, done: false, resultId: null, ...ctrl };
}

/** Step a mounted controller (null-safe: an unmounted game never steps). */
export function stepRoP5MinigameController(ctrl, input) {
  if (!ctrl || typeof ctrl !== 'object') return ctrl;
  const impl = rop5MinigameController(ctrl.game);
  if (!impl) return ctrl;
  return impl.step(ctrl, input ?? {}) ?? ctrl;
}

/**
 * Create a minigame state. `roll_number_lock` (verdict byte-proven
 * `__CheckMatchKeyNumber` @0x1678e8), `jigsow` [P5-C31] and `keypad`
 * [p5-C33] (controllers in ui/rop5/mg-jigsow.js / mg-keypad.js) become
 * live playable models. Every other known kind returns the named
 * refusal `rop5-minigame-verdict-unproven` (never a fabricated
 * `status:'playing'` with invented thresholds — P5-DB sweep). Unknown
 * kind throws (a programming error, not a play path).
 */
export function createRoP5Minigame(kind, params = {}) {
  switch (kind) {
    case 'jigsow':
    case 37:
    case 240:
      // [P5-C31] form-37 controller (ui/rop5/mg-jigsow.js); params carry the
      // op240 operands (row/success/cancel) plus tables/board/rand seams.
      return createRoP5Jigsow(params);
    case 'roll_number_lock':
    case 41:
    case 244: {
      return {
        kind: 'roll_number_lock',
        formId: ROP5_MINIGAME_FORMS.ROLL_NUMBER_LOCK,
        targetCode: params.targetCode ?? 1234, // 4-digit code [this+0xd4]
        digits: params.initialDigits ? [...params.initialDigits] : [0, 0, 0, 0],
        status: 'playing',
      };
    }
    case 'dial_lock':
    case 42:
    case 245: {
      // [G-MG-7 audit] the dial verdict is byte-read (memcmp @0x162b30)
      // and live in the UI-lane controller; delegate, never refuse.
      return {
        kind: 'dial_lock',
        formId: ROP5_MINIGAME_FORMS.DIAL_LOCK,
        status: 'playing',
        dial: createRoP5DialLock(
          {
            enabled: params.enabled === true,
            targets: Array.isArray(params.targets) ? params.targets : [],
            successScript: params.successScript,
            cancelScript: params.cancelScript,
          },
          { cx: params.cx, cy: params.cy, radius: params.radius },
        ),
      };
    }
    case 'keypad':
    case 40:
    case 243: {
      // [p5-C33] live: SetKeypadParam operands (code string + ok/fail
      // relative scripts). `targetCode` is accepted as the code alias the
      // retired fabricated model used; the controller owns the verdict.
      const keypad = createRoP5Keypad({
        code: params.code ?? params.targetCode ?? '',
        okScript: params.okScript ?? -1,
        failScript: params.failScript ?? -1,
      });
      return {
        kind: 'keypad',
        formId: ROP5_MINIGAME_FORMS.KEYPAD,
        keypad,
        status: 'playing',
      };
    }
    case 'scratch':
    case 38:
    case 242:
    case 'montage':
    case 39:
    case 241:
    case 'lockpick':
    case 36:
    case 239: {
      const name = typeof kind === 'string' ? kind
        : ({ 245: 'dial_lock', 242: 'scratch', 241: 'montage', 239: 'lockpick', 240: 'jigsow' })[kind];
      const formId = ({
        dial_lock: ROP5_MINIGAME_FORMS.DIAL_LOCK,
        scratch: ROP5_MINIGAME_FORMS.SCRATCH, montage: ROP5_MINIGAME_FORMS.MONTAGE,
        lockpick: ROP5_MINIGAME_FORMS.LOCKPICK, jigsow: ROP5_MINIGAME_FORMS.JIGSOW,
      })[name];
      return { ...rop5MinigameVerdictRefusal(name), formId };
    }
    default:
      fail('unknown-minigame', `unknown minigame kind ${kind}`);
  }
}

/**
 * Handle input and evaluate a verdict. Live verdicts: the byte-proven
 * `roll_number_lock` (`__CheckMatchKeyNumber` @0x1678e8 sums
 * `d0*1000 + d1*100 + d2*10 + d3` — equal -> success @0x16791e-26) and
 * [p5-C33] `keypad`, delegated to the form-40 controller (KeyEnter
 * byte-compare @0x1643b8 -> __ChangeState(1|2) @0x164108; `status`
 * latches 'success'/'fail' at that ChangeState, the exit timers keep
 * running inside `game.keypad`). Any already-refused game (status
 * 'refused') is returned UNCHANGED — the runner never upgrades a refused
 * minigame to a fake `success`/`fail`.
 */
export function handleRoP5MinigameInput(game, input = {}) {
  if (game?.kind === 'jigsow') { // [P5-C31] form-37 controller owns its verdict
    return handleRoP5JigsowInput(game, input);
  }
  if (!game || (game.status !== 'playing' && game.kind !== 'keypad')) return game;
  if (game.kind === 'keypad' && game.keypad) {
    if (game.status === 'refused') return game;
    if (input && input.tick === true) tickRoP5Keypad(game.keypad);
    const key = input && typeof input.key === 'string' ? input.key
      : (input && typeof input.digit === 'number' ? String(input.digit) : null);
    if (key !== null) pressRoP5Keypad(game.keypad, key, input.touchType ?? 3);
    // The native verdict latches at __ChangeState(1|2) @0x164108 — NEVER
    // re-derive it from `result` after the exit fade: [0x13c] is a script
    // id (possibly the -1 fire-nothing sentinel on EITHER leg), not a
    // verdict. Cancel (straight to EXIT) latches 'fail' at close.
    if (game.keypad.state === ROP5_KEYPAD_STATE.SUCCESS) game.latchedStatus = 'success';
    else if (game.keypad.state === ROP5_KEYPAD_STATE.FAIL) game.latchedStatus = 'fail';
    if (game.latchedStatus) game.status = game.latchedStatus;
    else if (game.keypad.finished) game.status = 'fail'; // cancel-only path
    return game;
  }
  if (!game || game.status !== 'playing') return game;
  if (game.kind === 'dial_lock' && game.dial) {
    let dial = game.dial;
    if (Array.isArray(input?.press)) dial = pressRoP5DialLock(dial, input.press[0], input.press[1]).state;
    if (Array.isArray(input?.move)) dial = moveRoP5DialLock(dial, input.move[0], input.move[1]).state;
    if (input?.release) dial = releaseRoP5DialLock(dial).state;
    if (input?.cancel) dial = cancelRoP5DialLock(dial).state;
    if (input?.step) dial = stepRoP5DialLock(dial);
    game.dial = dial;
    if (dial.finished) game.status = dial.fired === dial.successScript ? 'success' : 'fail';
    return game;
  }
  if (game.kind === 'roll_number_lock') {
    if (typeof input.wheelIndex === 'number' && input.wheelIndex >= 0 && input.wheelIndex < 4) {
      const delta = input.delta ?? 1;
      game.digits[input.wheelIndex] = (game.digits[input.wheelIndex] + delta + 10) % 10;
      const currentNum =
        game.digits[0] * 1000 + game.digits[1] * 100 + game.digits[2] * 10 + game.digits[3];
      if (currentNum === game.targetCode) game.status = 'success';
    }
    return game;
  }
  return game; // every other kind is refused at create; never fabricate a verdict
}

// ---------------------------------------------------------------------------
// op148 fight-damage runner (`AddFightValue` @0x1409d8 + poll
// `ProcFightDamage` @0x140a90) — settled P5-Z from the bytes.
// ---------------------------------------------------------------------------

/** Countdown frames set by op148's install tail (@0x140a02 `movs r3,#8;
 * strb r3,[ev+0x144]`); decremented once per frame (@0x140a94-9c). */
export const ROP5_FIGHT_COUNTDOWN_FRAMES = 8;

/**
 * `AddFightValue` @0x1409d8: the damage lives at gameState byte +0x1b0
 * (`[singleton+0x2c000]+0x1b0` @0x1409e0-e4 — the SAME byte op128 reads,
 * field.js `roP5Op128ReadDamage`), incremented by the op operand and
 * clamped: `<0 -> 0` (@0x1409f6 blt, store 0), `>10 -> 10`
 * (@0x1409f8-0x1409fc), then the 8-frame flash countdown is armed and
 * `SetFightSpr(0)` @0x140964 refreshes the fight sprites.
 * @returns {{damage:number, countdown:number}} next state (pure).
 */
export function addRoP5FightValue(damage, v, countdown = 0) {
  const raw = (damage & 0xff) + v;
  const clamped = raw > 10 ? 10 : raw < 0 ? 0 : raw;
  return { damage: clamped, countdown: countdown || ROP5_FIGHT_COUNTDOWN_FRAMES };
}

/**
 * `ProcFightDamage` @0x140a90 (op148's per-frame poll): countdown-- while
 * > 0 returns busy; at <= 0: if the damage byte is > 0 the fail path is
 * skipped entirely (@0x140aba bgt -> done @0x140adc, no ExitFight call);
 * otherwise `ExitFight` @0x140a8c runs (@0x140ad6-8) and a fail script
 * id s32[ev+0x140] != -1 is fired through `RunEventScript` @0x150ea4
 * (@0x140abc-@0x140ad2: `adds r0,r1,#1; beq` skips the -1 sentinel).
 * @param {{damage:number, countdown:number}} st
 * @param {number} failScript s32[ev+0x140] (-1 = none @0x140ac0)
 * @returns {{st:object, done:boolean, fired:number|null, exitFight?:boolean}}
 */
export function stepRoP5Fight(st, failScript = -1) {
  if (st.countdown > 1) return { st: { ...st, countdown: st.countdown - 1 }, done: false, fired: null };
  if (st.damage > 0) return { st: { ...st, countdown: 0 }, done: true, fired: null };
  return {
    st: { ...st, countdown: 0 },
    done: true,
    fired: failScript >= 0 ? failScript : null,
    exitFight: true,
  };
}

/** Fight sprite art (`SetFightSpr` @0x140964): the set number is read from
 * SET_40 row 0 — u16@+0x24 (=300) when called with flag true, u16@+0x28
 * (=289) for the AddFightValue arm (@0x1409a2-aa `cbz r7 / ldrh #0x24 /
 * ldrh #0x28`), and up to 4 sprites cycle motions from the count at
 * @0x1408f0 (`ldrh` index r8 = (count-1)*4 @0x140974-84). Drawn by
 * `DrawFight` @0x140ae8: sprite[ev+0x148] at (0,0) mode 1 (@0x140b42-48)
 * and [ev+0x14c/0x150/0x154] at half-dim offsets (@0x1812e0/0x181308 =
 * GetSpriteW/H halves) — positions are runtime state; the port paints
 * whatever the VM publishes. */
export function roP5FightArt(tables) {
  const rows = tables?.sheets?.SET_40?.rows;
  const big = 300;
  const small = 289;
  if (rows && rows.byteLength >= 0x2a) {
    const dv = new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
    return { big: dv.getUint16(0x24, true), small: dv.getUint16(0x28, true) };
  }
  return { big, small };
}

/**
 * [p5-S14] P5-C70 F-05 — the fight gauge sprites (run as guest code under
 * Unicorn, S14 design §1.3). GetStepValue @0x1408f0, the fight leg (u8[ev+0x13d]
 * @0x1408f2): the s8 GameSwitch byte +0x2c1b0 (@0x140900-04); -1 -> -1
 * (@0x140944-46); uxth(v) <= 9 -> ubfx(11 - v, 1, 8) (@0x140948-50, steps 1..5);
 * else -1 (@0x140956: the full gauge 10 draws nothing). The inquiry ([0x15e] ->
 * form 31 [0x27e + 2*[0x27d]]) and subs ([0x181] -> s8[ev+0x182]) legs are the
 * S18 lane: callers pass -1 for them.
 */
export function roP5FightStep(value) {
  const v = ((value & 0xff) ^ 0x80) - 0x80;
  if (v === -1) return -1;
  if ((v & 0xffff) <= 9) return ((11 - v) >> 1) & 0xff;
  return -1;
}

/** Data counts of the two fight sets (`sprite.png/1_289.bin`, `1_300.bin`: 20
 * motions each; tests/rop5-scene.test.js re-reads them) — ChangeAction's
 * `action < dataCount` gate @0x1814b0-be. */
export const ROP5_FIGHT_SPRITE_DATAS = Object.freeze({ 289: 20, 300: 20 });

/** GameUtilDraw::ChangeAction @0x1814ac -> cGameSprite::SetActionIndex
 * @0x1928d8: an action outside [0, dataCount) keeps the sprite (@0x1814b2-be);
 * the SAME action clears only the end flag [0x14] (@0x1928ec-ee); a new action
 * restarts at cut 0 / tick 0 (@0x1928f4-fe). */
export function changeRoP5SpriteAction(anim, action, dataCount) {
  if (!Number.isInteger(action) || action < 0 || action >= dataCount) return anim;
  if (action === anim.dataIdx) return { ...anim, endFlag: 0 };
  return freshRoP5Anim(action);
}

/** SetFightSpr(flag) @0x140964 over the four slots [ev+0x148+4i]: step <= 0 ->
 * unchanged (@0x140970-72, nothing is freed); else motion uxth((step-1)*4 + i)
 * (@0x140974-88) — created on `setNo` (u16 SET_40+0x24 for flag 1, +0x28 for
 * flag 0, @0x1409a2-b4) when the slot is empty, else ChangeAction (@0x1409be). */
export function setRoP5FightSpr(spr, step, setNo) {
  if (!(step > 0)) return spr;
  const base = ((step - 1) * 4) & 0xffff;
  return spr.map((s, i) => {
    const motion = (base + i) & 0xffff;
    if (!s) return { setNo, anim: freshRoP5Anim(motion) };
    return { ...s, anim: changeRoP5SpriteAction(s.anim, motion, ROP5_FIGHT_SPRITE_DATAS[s.setNo] ?? 0x7fff) };
  });
}

/** DrawFight's red flash (tbb @0x140ba8 on countdown - 2): FillFullAlphaRect(
 * 0xff, 0, 0, percent) @0x140bf8-0x140c02; 8 and every other value paint none. */
export const ROP5_FIGHT_FLASH_ALPHA = Object.freeze({ 2: 5, 3: 10, 4: 15, 5: 20, 6: 40, 7: 60 });
/** The same table's slm field shake, [[gp_slmEngineInstance]+0x3c]+0x26 (+0x24
 * = 0) @0x140bd8-ea: published for the field lane (S15 hand-off), not applied. */
export const ROP5_FIGHT_SHAKE_Y = Object.freeze({ 4: 1, 5: -2, 6: 2, 7: -4, 8: 8 });

/**
 * DrawFight @0x140ae8 for an open fight gate and GetStepValue >= 0
 * (@0x140aee-0c): the four sprites mode 1 at (0,0) / (W,0) / (0,H) / (W,H)
 * (@0x140b40-9a; GetViewBoxW/H @0x1812e0/@0x181308), then the countdown flash
 * (the fight leg reads u8[ev+0x144] @0x140b14). Ops on the 'fight' stage.
 */
export function planRoP5Fight(spr, countdown, viewW = 960, viewH = 640) {
  const at = [[0, 0], [viewW, 0], [0, viewH], [viewW, viewH]];
  const ops = [];
  spr.forEach((s, i) => {
    if (!s) return; // DrawSprite's `cbz r1` @0x181572
    ops.push({
      stage: 'fight', kind: 'sprite', slot: i, x: at[i][0], y: at[i][1],
      sprite: { setNo: s.setNo, dataIdx: s.anim.dataIdx, cutIdx: s.anim.cutIdx, tick: s.anim.tick },
    });
  });
  const cd = ((countdown | 0) << 24) >> 24; // sxtb r7 @0x140b36
  const pct = cd >= 0 ? ROP5_FIGHT_FLASH_ALPHA[cd] : undefined; // `blt` @0x140ba0
  if (pct !== undefined) {
    ops.push({
      stage: 'fight', kind: 'rect',
      el: { box: { x: 0, y: 0, w: viewW, h: viewH }, color: 0xffff0000, alpha: pct / 100 },
    });
  }
  return ops;
}

/** The mode-1 NextCut each drawn fight sprite takes per DrawFight
 * (cGameSprite::Draw @0x192aea-ec); `cutDataOf(setNo, motion)` = the parsed
 * sprite DATA record or null (the anim holds). */
export function stepRoP5FightSprites(spr, cutDataOf) {
  return spr.map((s) => {
    if (!s) return null;
    const data = cutDataOf ? cutDataOf(s.setNo, s.anim.dataIdx) : null;
    return data ? { ...s, anim: describeRoP5NextCut(data, s.anim).state } : s;
  });
}

// ---------------------------------------------------------------------------
// op186 dead screen — [p5-S14] P5-C70 (re-read this round, and the state
// machine run as guest code under Unicorn, S14 design §1.2): SetDeadScreen
// @0x142308, ChangeDeadScreenState @0x1420ec, ChangeDeadMot @0x141f90,
// SetDeadManAlign @0x142020, InitDeadScreen @0x141f50, ProcDeadScreen
// @0x1420e0 (the op186 poll, `[ev+0x215]^1`), DrawDeadScreen @0x1421e4.
// ---------------------------------------------------------------------------

/**
 * The session's op186 install record (`SetDeadScreen(bool, short, s8)`
 * @0x142308). The installer passes r1 = (u16@8 == 1) (`sub/rsbs/adc`
 * @0x11296c-7a) and SetDeadScreen maps it `cmp r1,#0; ite eq; moveq r1,#4;
 * movne r1,#0` (@0x142308-0e): operand 1 -> state 0 (the red-ramp leg
 * 0->1->2->3), anything else -> state 4 (the fade-out leg 4->5->-1).
 */
export function roP5SetDeadScreen(a0, a1, a2) {
  return {
    active: true,
    state: a0 === 1 ? 0 : 4,
    artAddend: a1 & 0xffff, // strh [ev+0x218] @0x142314 (read back `ldrh` @0x141fe6)
    arg: a2, // the SetDeadManAlign case (tail @0x142336)
    procFlag: 1, // [ev+0x215] @0x142320
  };
}

/** The three slot sprite sets ChangeDeadMot creates (@0x141fe0-0x142002):
 * slot 0 = sxth(uxth(s16[SET_40+0x64] + u16[ev+0x218])) (@0x141fe2-ee), slot 1
 * = u16[SET_40+0x68], slot 2 = u16[SET_40+0x6c] (@0x141ff4-f8; the SetSprite r1
 * is `sxth`'d @0x141ffe). Shipped: 764+a1 / 762 / 763. */
export function roP5DeadSlotSets(tables, addend = 0) {
  const rows = tables?.sheets?.SET_40?.rows;
  let base0 = 764;
  let set1 = 762;
  let set2 = 763;
  if (rows && rows.byteLength >= 0x6e) {
    const dv = new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
    base0 = dv.getInt16(0x64, true);
    set1 = dv.getUint16(0x68, true);
    set2 = dv.getUint16(0x6c, true);
  }
  const s16 = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;
  return [s16(base0 + (addend & 0xffff)), s16(set1), s16(set2)];
}

// ---------------------------------------------------------------------------
// op153 inquiry-damage arm (`ShowInquiryAns`-tail @0x14944c +
// `DrawInquiryBackAlpha` @0x140d50) — settled P5-Z from the bytes.
// ---------------------------------------------------------------------------

/** Flash colour: DrawInquiryBackAlpha passes (r1,r2,r3) = (0x27,0x17,0x48)
 * (`movs r1,#0x27` @0x140d8c, `movs r2,#0x17` @0x140d98, `movs r3,#0x48`
 * @0x140d9c) and FillFullAlphaRect packs r1 | r2<<8 | r3<<16 | 0xff000000
 * (@0x181850-5e), so c1 sits in byte 0 = RED (P5-CB). [p5-S14 review] In the
 * port's css() ARGB (R = bits 16-23) that is 0xff271748; the old 0xff481727
 * was the raw framebuffer word, red and blue swapped. Alpha = s8[ev+0x165],
 * a PERCENT, decremented by 10 per frame and clamped to 0 (@0x140d74-86). */
export const ROP5_INQ_DAMAGE_COLOR = 0xff271748;
export const ROP5_INQ_DAMAGE_ALPHA_STEP = 10;

/**
 * One inquiry-damage flash frame (`DrawInquiryBackAlpha` @0x140d50, gated
 * while u8[ev+0x15e] != 0). Returns the next countdown and the overlay op
 * (full-target rect), or no-op when the countdown is already 0.
 */
export function stepRoP5InquiryDamageFlash(active, alpha) {
  if (active !== true) return { alpha: 0, op: null };
  const next = alpha - ROP5_INQ_DAMAGE_ALPHA_STEP > 0 ? alpha - ROP5_INQ_DAMAGE_ALPHA_STEP : 0;
  const op = next === 0 ? null : {
    kind: 'rect',
    stage: 'inquiryAlpha',
    color: ROP5_INQ_DAMAGE_COLOR,
    alpha: next / 100, // [p5-S14] FillFullAlphaRect's alpha is a PERCENT (@0x140d8e-9e -> @0x1b28a0)
  };
  return { alpha: next, op };
}

/**
 * op153's install tail @0x14944c: `bl #0x1492f0(ev, 0x1f)` tears the
 * inquiry form (index 31 = 0x1f), then when the form EXISTS
 * (@0x1494b2 `CheckExistForm(0x1f)` via @0x13e5ac) it sets u8[ev+0x162]=1
 * (@0x1494b8) and calls @0x17ec8c(3, 0) — the SUBS/clue manager RESET
 * (vcall +0x58 across [ev+0x1b8]/[0x1dc]/[0x84]/[0x1e0]/[0xa8]/[0xb4]).
 * The op153 thread poll is `u8[ev+0x163] ^ 1` (@0x110386-8c).
 */
export function roP5InquiryDamageArms(a0, a1) {
  return {
    form: 0x1f,
    flag0x162: 1,
    resetCall: [3, 0],
    a0,
    a1,
    pollFlagOffset: 0x163,
  };
}

// ---------------------------------------------------------------------------
// P5-BB RUNNERS — the three published surfaces that compute state but had
// nothing advancing them (round-7 verdict: "needs host state that did not
// exist"). Each gets a per-frame step here; `tickRoP5Runners` advances every
// live runner with ONE host call. All steps are pure and never throw.
// ---------------------------------------------------------------------------

/**
 * 1) QTE press runner — the byte-settled global rules of
 * `QTEElement_Timer::__UpdateState_Current` @0x11cd64:
 * - frames s16[elem+0x36] vs 0x120 = 288 -> `vcall +0x10(2)` = the FAIL leg
 *   (@0x11cd70-84, cited `ROP5_QTE_TIMER_CAP_FRAMES`);
 * - a press inside the circle (`QTEElement_Base::__CollisionCheck` @0x11cd40:
 *   `(tx-cx)^2+(ty-cy)^2 <= r^2`, caller u8 radius @0x11cd42) counts toward
 *   s8[elem+0x25] >= s8[elem+0x24] -> done byte [0x26]=1 (@0x11cd86-94) ->
 *   the success-callback leg (@0x11ce56-6a);
 * - win/lose SCRIPT IDS = [qte+0x20]/[qte+0x22], stored by the tab activate
 *   from u16@0x10/u16@0x12 (@0x11e0c2-cc); the ctor sentinel is -1
 *   (@0x11db50-56) -> nothing fires.
 * The per-element WIN wiring (vcall +0x10(1) per QTEElement_* state fn) is
 * still `rop5-qte-verdict-*` territory — this runner models the TIMER
 * element's published rules only: N presses (target, host-published — the
 * [elem+0x24] writer was not byte-attributed to an op operand this session)
 * win, 288 frames lose. The WIN/LOSE SCRIPT IDS fire in
 * `GameQuickTimeEvent::__Update_NormalQTE` @0x11e535: an element whose
 * `__Update` returns 5 runs `RunEventScript([qte+0x20])` (win) @0x11e566-84,
 * returns 6 runs `RunEventScript([qte+0x22])` (lose) @0x11e576 — the `blt #0`
 * @0x11e57c skips the ctor sentinel -1 (@0x11db50-56), so an unarmed QTE
 * fires nothing. `runner.firedScript` mirrors that -1 gate (@0x11db50).
 */
export function createRoP5QtePressRunner(record = {}, opts = {}) {
  return {
    frames: 0, // s16[elem+0x36] @0x11cd70
    presses: 0, // s8[elem+0x25]
    target: Number.isInteger(opts.target) && opts.target > 0 ? opts.target : 1, // s8[elem+0x24]
    finished: false, // u8[elem+0x26]
    verdict: null, // 'win' | 'lose' | null
    firedScript: null, // RunEventScript id or null (-1 sentinel @0x11db50-56)
    kind: typeof opts.kind === 'string' ? opts.kind : null,
    cx: Number.isFinite(opts.cx) ? opts.cx : null,
    cy: Number.isFinite(opts.cy) ? opts.cy : null,
    radius: roP5QtePressRadius(opts.kind, Number.isFinite(opts.radius) ? opts.radius : null),
    win: Number.isInteger(record.win) ? record.win : null, // [qte+0x20]
    lose: Number.isInteger(record.lose) ? record.lose : null, // [qte+0x22]
  };
}

const finishQte = (r, verdict, script) => ({
  ...r,
  finished: true,
  verdict,
  firedScript: Number.isInteger(script) && script >= 0 ? script : null,
});

/** One frame of `__UpdateState_Current`: frames++ and the 288 cap (@0x11cd70-84). */
export function stepRoP5QtePressRunner(runner) {
  if (!runner || runner.finished) return runner;
  const frames = runner.frames + 1;
  if (frames >= ROP5_QTE_TIMER_CAP_FRAMES) return finishQte({ ...runner, frames }, 'lose', runner.lose);
  return { ...runner, frames };
}

/**
 * A touch at (tx,ty) through the byte circle test. A hit inside the circle
 * counts a press; reaching the target finishes with 'win' (@0x11cd86-94).
 * Unknown geometry (no cx/cy) -> the runner keeps counting presses but the
 * hit test REFUSES silently (returns unchanged) — `rop5-qte-press-geometry-
 * unsettled` stays the named reason, and nothing throws.
 */
export function pressRoP5QtePressRunner(runner, tx, ty, radius) {
  if (!runner || runner.finished) return runner;
  if (!Number.isFinite(runner.cx) || !Number.isFinite(runner.cy)) return runner;
  if (!roP5QteHit(runner.cx, runner.cy, tx, ty, radius ?? runner.radius)) return runner;
  const presses = Math.min(0xff, runner.presses + 1); // s8 counter
  if (presses >= runner.target) return finishQte({ ...runner, presses }, 'win', runner.win);
  return { ...runner, presses };
}

/**
 * 2) Dead screen — [p5-S14] P5-C70 (F-02/F-03/F-04/F-07/F-08/F-09). The model
 * mirrors the event bytes [ev+0x215..0x232] and the slot sprites
 * [ev+0x224+4i]; the guest state machine was run under Unicorn (S14 design
 * §1.2). `setRoP5DeadScreen` is SetDeadScreen @0x142308 on the LIVE screen (a
 * state-3 screen keeps its slots for the next op186) and `drawRoP5DeadScreen`
 * is ONE DrawDeadScreen @0x1421e4 (Render @0x1498f0): every live slot draws
 * mode 1 (slot 0 at the SetDeadManAlign point, slots 1/2 at the view centre,
 * @0x142206-4a) and NextCuts; IsEnd marks the slot's local unless its
 * [0x230+i] flag is set (@0x142252-62); then the state tbb @0x142274 (bytes
 * 03 22 28 3c 2e 34): 0 = the red ramp on even ticks (@0x142282-aa) and
 * ChangeDeadScreenState(1) at tick 6 (@0x1422ae-b8); 1 -> 2 on the slot-2
 * local (@0x1422bc); 2 -> 3 on the slot-1 local (@0x1422c8); 3 holds; 4 -> 5
 * (@0x1422d4) and 5 -> -1 (@0x1422e0) on the slot-2 local; then [0x21a]++
 * (@0x1422f0). ChangeDeadScreenState's tail @0x1421b8-d6 clears [0x215] ONLY
 * on entering 3 or -1 — the op186 release (ProcDeadScreen @0x1420e0, polled
 * @0x1103d0): operand 1 holds 72 polls, operand 0 95 (Unicorn).
 */
export const ROP5_DEADSCREEN_FLASH = Object.freeze({
  channels: [255, 0, 0], // FillFullAlphaRect(gfx, 0xff, 0, 0, pct) @0x1422a4-aa: c1 = RED (P5-CB byte order)
  alphaStep: 0x28, // (((tick + (tick < 0)) >> 1) + 1) * 0x28, `it ge` clamp 100 @0x142288-a0 — a PERCENT
  addr: 0x1422aa,
});
export const ROP5_DEADSCREEN_TICK6 = 6; // `ldrsb [0x21a]; cmp #6` @0x1422ae-b6

/** SET_40 s8 motions read by ChangeDeadScreenState (@0x14211c/@0x142130
 * `ldrsb [r3,#0x72]`, @0x14214a/@0x142180 `#0x76`, @0x142170 `#0x7a`); shipped 0/1/2. */
export function roP5DeadMotions(tables) {
  const rows = tables?.sheets?.SET_40?.rows;
  if (!rows || rows.byteLength < 0x7b) return { m0: 0, m1: 1, m2: 2 };
  const d = new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
  return { m0: d.getInt8(0x72), m1: d.getInt8(0x76), m2: d.getInt8(0x7a) };
}

/** The slot sprites' cut timing, pinned to the staged bytes (`sprite.png/
 * 1_<set>.bin`; tests/rop5-scene.test.js re-reads them): set -> per motion
 * [cutCount, the duration every cut carries]. IsEnd @0x192a46 reads the wrap
 * flag NextCut sets (@0x1929f2-fa), so this table IS the op186 park timing. */
export const ROP5_DEAD_SPRITE_CUTS = Object.freeze({
  762: Object.freeze([[24, 0], [18, 0], [18, 0]]),
  763: Object.freeze([[24, 1], [24, 1]]),
  764: Object.freeze([[18, 0]]),
  765: Object.freeze([[27, 0]]),
  766: Object.freeze([[27, 0]]),
  767: Object.freeze([[27, 0]]),
  768: Object.freeze([[27, 0]]),
  769: Object.freeze([[26, 0]]),
});

/** The sprite DATA record `describeRoP5NextCut` walks for a dead slot, or null
 * (an unknown set/motion: IsEnd answers 1 with no data, @0x192a5c). */
export function roP5DeadSpriteData(setNo, motion) {
  const row = ROP5_DEAD_SPRITE_CUTS[setNo]?.[motion];
  if (!row) return null;
  const [cutCount, duration] = row;
  return { cutCount, cuts: Array.from({ length: cutCount }, () => ({ duration })) };
}

/** SetDeadManAlign(s8) @0x142020: `cmp r1,#8; bhi` (unsigned: a negative case
 * keeps the old point); tbb @0x14202c -> ([ev+0x21c], [ev+0x220]) = 0 (0,0),
 * 1 (0,H/2), 2 (0,H), 3 (W,0), 4 (W,H/2), 5 (W,H), 6 (W/2,0), 7 (W/2,H/2),
 * 8 (W/2,H) (GetViewBoxW/H/HW/HH @0x1812e0/@0x181308/@0x1812fc/@0x181324). */
export function roP5DeadManAlign(a2, viewW = 960, viewH = 640, prev = { x: 0, y: 0 }) {
  const u = a2 >>> 0;
  if (u > 8) return prev;
  const xs = [0, 0, 0, viewW, viewW, viewW, viewW >> 1, viewW >> 1, viewW >> 1];
  const ys = [0, viewH >> 1, viewH, 0, viewH >> 1, viewH, 0, viewH >> 1, viewH];
  return { x: xs[u], y: ys[u] };
}

/** A blank event block — what InitDeadScreen @0x141f50 leaves: [0x215] =
 * [0x216] = 0, s16[0x218] = -1, [0x21a] = 0, [0x230+i] = 0, the slot sprites
 * deleted. */
export function createRoP5DeadScreen() {
  return {
    procFlag: 0, // u8[ev+0x215]: the op186 park byte (ProcDeadScreen = [0x215]^1)
    drawFlag: 0, // u8[ev+0x216]: the DrawDeadScreen gate @0x1421ea
    state: 0, // s8[ev+0x217]
    addend: -1, // s16[ev+0x218] (@0x141f66)
    tick: 0, // u8[ev+0x21a]
    align: { x: 0, y: 0 }, // s32[ev+0x21c]/[ev+0x220]: slot 0's draw point
    slots: [null, null, null], // [ev+0x224+4i]: {setNo, anim}
    suppress: [0, 0, 0], // u8[ev+0x230+i]: ChangeDeadMot's flag @0x142010
  };
}

/** ChangeDeadMot(slot, motion, flag) @0x141f90: motion -1 deletes the slot
 * sprite (@0x141fa2-be); an existing sprite takes ChangeAction (@0x141fce);
 * else SetSprite(roP5DeadSlotSets[slot], motion, 1) @0x142002; every leg
 * stores the flag into [0x230+slot] (@0x14200e-10). */
function changeDeadMot(dead, slot, motion, flag, tables) {
  const slots = dead.slots.slice();
  const suppress = dead.suppress.slice();
  const cur = slots[slot];
  if (motion === -1) {
    slots[slot] = null;
  } else if (cur) {
    slots[slot] = { ...cur, anim: changeRoP5SpriteAction(cur.anim, motion, ROP5_DEAD_SPRITE_CUTS[cur.setNo]?.length ?? 0) };
  } else {
    slots[slot] = { setNo: roP5DeadSlotSets(tables, dead.addend)[slot], anim: freshRoP5Anim(motion) };
  }
  suppress[slot] = flag ? 1 : 0;
  return { ...dead, slots, suppress };
}

/** ChangeDeadScreenState(state) @0x1420ec: [0x217] = state, [0x21a] = 0
 * (@0x1420f4-fc); tbb @0x142104 over state+1 (`cmp #6; bhi` @0x142100-02):
 * -1 -> InitDeadScreen @0x1421b4; 0 -> nothing; 1 -> slots 0/1/2 = m0 with
 * flags 1/1/0 (@0x142110-36, @0x1421a6-b2); 2 -> slot 1 = m1, slot 2 freed
 * (@0x14213e-5e); 3 -> slot 1 = m2 (@0x142164-74); 4 -> slot 2 = m1
 * (@0x142176-84); 5 -> slots 0/1 freed, slot 2 = m0 (@0x142186-b2); every
 * other flag 0. Tail @0x1421b8-d6: [0x215] = 0 only for state 3 or -1. */
export function changeRoP5DeadScreenState(dead, state, { tables = null } = {}) {
  const { m0, m1, m2 } = roP5DeadMotions(tables);
  let next = { ...dead, state, tick: 0 };
  switch (state) {
    case -1:
      next = { ...next, procFlag: 0, drawFlag: 0, addend: -1, slots: [null, null, null], suppress: [0, 0, 0] };
      break;
    case 1:
      next = changeDeadMot(next, 0, m0, 1, tables);
      next = changeDeadMot(next, 1, m0, 1, tables);
      next = changeDeadMot(next, 2, m0, 0, tables);
      break;
    case 2:
      next = changeDeadMot(next, 1, m1, 0, tables);
      next = changeDeadMot(next, 2, -1, 0, tables);
      break;
    case 3:
      next = changeDeadMot(next, 1, m2, 0, tables);
      break;
    case 4:
      next = changeDeadMot(next, 2, m1, 0, tables);
      break;
    case 5:
      next = changeDeadMot(next, 0, -1, 0, tables);
      next = changeDeadMot(next, 1, -1, 0, tables);
      next = changeDeadMot(next, 2, m0, 0, tables);
      break;
    default:
      break;
  }
  if (state === 3 || state === -1) next = { ...next, procFlag: 0 };
  return next;
}

/** SetDeadScreen(on, addend, align) @0x142308 on the LIVE screen: state =
 * on ? 0 : 4 (`cmp r1,#0; ite eq; moveq #4; movne #0` @0x142308-0e; the op186
 * installer passes on = (u16@8 == 1) @0x11296c-7a), s16[0x218] = addend
 * (@0x142314), [0x217] = state, [0x215] = [0x216] = 1 (@0x14231a-26),
 * ChangeDeadScreenState(state) (@0x14232a), tail SetDeadManAlign(align)
 * (@0x142336). The slots a previous op186 left (a state-3 screen) persist. */
export function setRoP5DeadScreen(dead, { on = false, addend = 0, align = 0 } = {}, { tables = null, viewW = 960, viewH = 640 } = {}) {
  const state = on ? 0 : 4;
  const s16 = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;
  let next = { ...(dead ?? createRoP5DeadScreen()), addend: s16(addend), state, procFlag: 1, drawFlag: 1 };
  next = changeRoP5DeadScreenState(next, state, { tables });
  return { ...next, align: roP5DeadManAlign(align, viewW, viewH, next.align) };
}

/** ONE DrawDeadScreen @0x1421e4 (see the section note). Returns the next
 * screen, the stage-'dead' ops (the slot sprites in slot order, then the
 * state-0 ramp rect), the transition taken (or null) and `released` = this
 * draw cleared [0x215] (the op186 poll answers done on the next tick). */
export function drawRoP5DeadScreen(dead, { viewW = 960, viewH = 640, tables = null } = {}) {
  if (!dead || !dead.drawFlag) return { dead, ops: [], transition: null, released: false };
  const ops = [];
  const slots = dead.slots.slice();
  const local = [0, 0, 0];
  for (let i = 0; i < 3; i += 1) {
    const s = slots[i];
    if (!s) continue; // `ldr [0x224+4i]; cbz` @0x142206-0a
    ops.push({
      stage: 'dead', kind: 'sprite', slot: i,
      x: i === 0 ? dead.align.x : viewW >> 1, // slot 0 at [0x21c]/[0x220] @0x142212-22, else HW/HH @0x14222c-36
      y: i === 0 ? dead.align.y : viewH >> 1,
      sprite: { setNo: s.setNo, dataIdx: s.anim.dataIdx, cutIdx: s.anim.cutIdx, tick: s.anim.tick },
    });
    const data = roP5DeadSpriteData(s.setNo, s.anim.dataIdx);
    const anim = data ? describeRoP5NextCut(data, s.anim).state : s.anim; // DrawSprite(..., 1) @0x14224a: draw, then NextCut
    slots[i] = { ...s, anim };
    const ended = data ? anim.endFlag === 1 : true; // IsEnd @0x142252 (no data -> 1)
    if (ended && !dead.suppress[i]) local[i] = 1; // [0x230+i] == 0 @0x142258-62
  }
  let next = { ...dead, slots };
  let transition = null;
  const go = (state) => {
    transition = state;
    next = changeRoP5DeadScreenState(next, state, { tables });
  };
  const t = (next.tick << 24) >> 24; // ldrsb [0x21a]
  if (next.state === 0) {
    if ((next.tick & 1) === 0) { // `ands r2,r3,#1; bne` @0x142282-86
      const pct = Math.min(100, (((t + (t < 0 ? 1 : 0)) >> 1) + 1) * ROP5_DEADSCREEN_FLASH.alphaStep);
      const [c1, c2, c3] = ROP5_DEADSCREEN_FLASH.channels;
      ops.push({
        stage: 'dead', kind: 'rect',
        el: { box: { x: 0, y: 0, w: viewW, h: viewH }, color: (0xff000000 | (c1 << 16) | (c2 << 8) | c3) >>> 0, alpha: pct / 100 },
      });
    }
    if (t === ROP5_DEADSCREEN_TICK6) go(1);
  } else if (next.state === 1) {
    if (local[2]) go(2);
  } else if (next.state === 2) {
    if (local[1]) go(3);
  } else if (next.state === 4) {
    if (local[2]) go(5);
  } else if (next.state === 5) {
    if (local[2]) go(-1);
  }
  next = { ...next, tick: (next.tick + 1) & 0xff }; // @0x1422f0-f6, after any transition
  return { dead: next, ops, transition, released: dead.procFlag === 1 && next.procFlag === 0 };
}

/**
 * 3) Inquiry flash model — `DrawInquiryBackAlpha` @0x140d50. The gate is
 * u8[ev+0x15e] (active); the −10/frame decrement (@0x140d74-86, uxtb wrap
 * then s8 clamp to 0 @0x140d80-86) runs ONLY while the Inquiry form exists
 * AND its s8[form+0x27c] == 3 (@0x140d6a-72); the rect itself draws every
 * frame the gate is set (@0x140d8a-9e, alpha = the CURRENT s8[0x165], the
 * FillFullAlphaRect with (0x27,0x17,0x48) = css() ARGB 0xff271748, c1 = R).
 */
export function createRoP5InquiryFlash() {
  return { active: false, alpha: 0 }; // [0x15e], [0x165]
}

/** Fire the flash (the engine writes 0x165 through the answer flow; the
 * mount decides the starting alpha — commonly 100). */
export function fireRoP5InquiryFlash(model, alpha = 100) {
  return { active: true, alpha: Math.max(0, Math.min(255, alpha | 0)) };
}

/** One flash frame. `formState3` = (inquiry form exists AND form+0x27c==3)
 * @0x140d6a-72 — without it the alpha FREEZES (engine semantics) while the
 * (invisible at 0) rect keeps drawing. Returns `{model, op}`. */
export function stepRoP5InquiryFlash(model, { formState3 = true } = {}) {
  if (!model || model.active !== true) return { model: model ?? createRoP5InquiryFlash(), op: null };
  let alpha = model.alpha;
  if (formState3) {
    // @0x140d74-86: subs #10; uxtb; if the s8 view is negative -> 0.
    const raw = ((alpha - 10) & 0xff) << 24 >> 24;
    alpha = raw < 0 ? 0 : raw;
  }
  const next = { active: model.active, alpha };
  const op = alpha === 0 ? null : {
    kind: 'rect',
    stage: 'inquiryAlpha',
    color: ROP5_INQ_DAMAGE_COLOR,
    alpha: alpha / 100, // [p5-S14] percent (DrawInquiryBackAlpha @0x140d8e -> FillFullAlphaRect)
  };
  return { model: next, op };
}

/**
 * THE single host call: advance every live runner ONE frame. `runners` =
 * `{qte, dead, inq}` (any may be null); `opts` carries the per-frame host
 * signals (`press`, `slotEnd`, `formState3`). Returns the next runners plus
 * the things the mount must act on (`qteFired`, `deadChanged`,
 * `deadTransition`, `inqOp`). Never throws; unknown runners pass through.
 */
export function tickRoP5Runners(runners = {}, opts = {}) {
  const out = { qte: null, dead: null, inq: null, qteFired: null, deadChanged: false, deadTransition: null, inqOp: null };
  if (runners.qte) {
    let q = runners.qte;
    const wasFinished = q.finished === true;
    if (Array.isArray(opts.press) && opts.press.length === 2) {
      q = pressRoP5QtePressRunner(q, opts.press[0], opts.press[1]);
    }
    q = stepRoP5QtePressRunner(q);
    out.qte = q;
    // Report the fired script id ONCE, on the frame the runner finished.
    out.qteFired = !wasFinished && q.finished && q.firedScript != null ? q.firedScript : null;
  }
  if (runners.dead) {
    // [p5-S14] P5-C70: the dead screen times itself (pinned slot data); there is no `slotEnd` input.
    const d = drawRoP5DeadScreen(runners.dead, { viewW: opts.viewW ?? 960, viewH: opts.viewH ?? 640, tables: opts.tables ?? null });
    out.dead = d.dead;
    out.deadChanged = d.transition !== null;
    out.deadTransition = d.transition;
  }
  if (runners.inq) {
    const i = stepRoP5InquiryFlash(runners.inq, { formState3: opts.formState3 !== false });
    out.inq = i.model;
    out.inqOp = i.op;
  }
  return out;
}

// ---------------------------------------------------------------------------
// P5-EB — the RETRY (op255 `SetGameOverRetryPop'') decision trace. The census
// and every later playthrough must stop treating a death as an auto-continue:
// the free win is a fabrication (P5-CD §F-CD6). What the bytes actually settle
// is the SHAPE of the decision — which script id runs, given the two network
// replies and the popup answer — not the reply values themselves.
//
// Trace, re-read this session from `.dynsym'':
//   op255 case `SetGameOverRetryPop'' @0x1423bc:
//     @0x1423be `str.w r1,[r0,#0x234]''  -> retry-yes script id (op255 arg u32@8)
//     @0x1423c2 `str.w r2,[r0,#0x238]''  -> retry-no  script id (op255 arg u32@12)
//     @0x1423c6 `strb r3(=0),[r0,#0x23c]'' -> the PARK byte, cleared by CB
//     tail `b.w #0x14233c'' = StartNetworkGetRevengeCharge @0x14233c
//   The poll @0x1104ba reads `s8[ev+0x23c]'' raw; anything non-zero unparks.
//
//   NetCB `GameOverRetry_NetCB'' @0x142511 branches on the request id:
//     req == 0x33 (@0x142512 `cmp r1,#0x33''): the FIRST reply (revenge-charge
//       query). `cmp r3,#0; ble @0x14254a'' @0x14251a-1c — if the reply's arg
//       is 0 or negative NOTHING happens (the popup is never shown, the park
//       stays). Else `b.w #0x1423d0'' = StartGameOverRetryPop — SHOWS the
//       game-over retry popup form.
//     req == 0x1d (@0x142528 `cmp r1,#0x1d''): the SECOND reply (posted when
//       the popup answers YES). `cmp r3,#0; bgt → RunGameOverRetryScp(true)''
//       @0x14252c-38, or `cmp r0,#2; beq → SetGameOverShopPop'' @0x14253c-46
//       (an out-of-credits path this port does not model).
//
//   `GameOverRetry_PopupCB(pArg, bool yes)'' @0x14248d:
//     @0x142490 `cmp r1,#0; beq @0x1424f4'' — a NO answer (r1 == 0) tail-calls
//       `RunGameOverRetryScp(this, false)'' @0x142502.
//     A YES answer builds a 5-slot arg (strings from a PC-relative pool — the
//       "purchase retry charge" call) and `bl #0x183dac'' (StartNetwork req
//       0x1d) @0x1424e8. Offline the reply never lands unless the loop answers
//       the 0x1d request itself.
//
//   `RunGameOverRetryScp(this, bool yes)'' @0x142454:
//     @0x142468 `strb r4(=1),[r3,#0x23c]'' — the PARK byte = 1. This is the
//       ONLY writer that unparks op255 (the poll @0x1104ba reads it raw).
//     @0x14246c `cbz r1 → @0x142474'' — yes/nonzero picks the [ev+0x234]
//       RETRY script, zero picks the [ev+0x238] GIVE-UP script.
//     @0x1424e `bl #0x150ea4'' = RunEventScript(picked id).
// ---------------------------------------------------------------------------

/** The op255 arg-to-park mapping (u32@8 → [ev+0x234], u32@12 → [ev+0x238],
 * [ev+0x23c] = 0 on install; the park's raw !=0 poll is @0x1104ba). */
export const ROP5_GAMEOVER_RETRY = Object.freeze({
  parkByteOffset: 0x23c,
  retryScriptOffset: 0x234,
  giveupScriptOffset: 0x238,
  netReqCharge: 0x33, // the first request; NetCB @0x142512 arms the popup
  netReqRetry: 0x1d, // the retry-YES post-back; NetCB @0x142528 picks the script
  netCB: 0x142511,
  popupCB: 0x14248d,
  runScp: 0x142454,
  caseAddr: 0x113955, // op255 installer case
});

/**
 * The pure retry-decision model. `a''/`b'' are op255's two script-id
 * operands (already decoded by the VM as `[ev+0x234]'' / `[ev+0x238]'').
 * The three answers (`chargeReply'': the 0x33 reply's r3, `popupYes'': the
 * popup's bool arg, `retryReply'': the 0x1d reply's r3) mirror what the
 * `NetCB'' / `PopupCB'' read. Returns:
 *   {script: number|null, parked: boolean, reason: string}
 * where `script'' is the RunEventScript id the engine WOULD fire, `parked''
 * is whether `[ev+0x23c]'' stays 0 (still-parked = true), and `reason''
 * explains the outcome (and is a stable, named string for the loop).
 *
 * Offline policy the loop drives this under: no `StartNetwork'' reply arrives
 * (this port's net.js stubs reply synchronously only for the enumerated
 * `ROP5_NETCBS'' rows), so a bare op255 with nothing else feeding it is
 * permanently parked — `rop5-gameover-retry-charge-pending''. That is the
 * honest answer, not an auto-win.
 */
export function roP5GameOverRetryTrace(a, b, {
  chargeReply = null,
  popupYes = null,
  retryReply = null,
} = {}) {
  const retryId = Number.isInteger(a) && a >= 0 ? a : null;
  const giveupId = Number.isInteger(b) && b >= 0 ? b : null;
  // Gate 1: the 0x33 reply's r3 must be > 0 for the popup to show.
  if (chargeReply === null || chargeReply <= 0) {
    return { script: null, parked: true, reason: 'rop5-gameover-retry-charge-pending' };
  }
  // Gate 2: the popup's answer (only YES/NO reach the park-clearing leg).
  if (popupYes === null) {
    return { script: null, parked: true, reason: 'rop5-gameover-retry-popup-open' };
  }
  if (!popupYes) {
    // NO answer → RunGameOverRetryScp(false) [tail @0x142502] fires the
    // give-up script (u32@12), and the park byte is written to 1 by
    // @0x142468 before RunEventScript.
    return { script: giveupId, parked: false, reason: 'rop5-gameover-retry-declined' };
  }
  // YES answer → second request 0x1d. Reply must arrive with r3 > 0 for the
  // engine to unpark & fire the retry-yes script.
  if (retryReply === null || retryReply <= 0) {
    return { script: null, parked: true, reason: 'rop5-gameover-retry-repurchase-pending' };
  }
  return { script: retryId, parked: false, reason: 'rop5-gameover-retry-confirmed' };
}
