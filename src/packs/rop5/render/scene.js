/** RoP5 (Gray City) scene composition: plan builders + painters on a 2D ctx.
 *
 * Pure plan builders turn a published scene view (P5-J seams) into an
 * ordered op list; the painter executes it through the frozen blitters
 * (`render/rop5/{draw,sprite}.js`) and the dialogue painters
 * (`ui/rop5/dialogue.js`). No DOM, no audio.
 *
 * Composition order = `cGameManager::Run` @0x10b4a0 ->
 * `cGameInGameState::Draw` @0x1515dc -> `cGameInGameEvent::Render`
 * @0x1498d8 -> UI overlay forms. Record: `.analysis/rop5/audit/K-scene.md`.
 *
 * @module render/rop5/scene
 */
import {
  describeCflBlit as describeRoP5Blit,
  paintCflBlit as paintRoP5Blit,
} from '../../../platform/primitives/cfl-draw.js';
import {
  ROP5_FONT_SLOTS,
  measureRop5Text,
  paintRop5TextBlock,
  wrapRop5TextLines,
} from './typography.js';
import {
  describeRoP5Cut,
  describeRoP5Frame,
  paintRoP5Frame,
} from './sprite.js';
import { paintRoP5Qte } from './qte-paint.js';
import {
  ROP5_CHARACTER_ROWS,
  ROP5_CHOICE_ALIGN,
  ROP5_CHOICE_ROWS,
  ROP5_NAME_ALIGN,
  ROP5_TAG_ALIGN,
  ROP5_TAG_END8,
  ROP5_TAG_OFF,
  ROP5_TAG_ON,
  ROP5_TAG_SKIP,
  endTagRoP5,
  isRoP5SmallUi,
  layoutRoP5Dialogue,
  markerPoseRoP5,
  namePlateRectFor,
  paintRoP5Dialogue,
  placeRoP5ChoiceRows,
  printAnchorFor,
  printTextBox,
  tagStepRoP5,
} from '../ui/dialogue.js';
import { getRoP5TalkMot } from '../core/tables.js';
import {
  paintRoP5BgEffectOp,
  paintRoP5Cursor,
  planRoP5BgEffectOps,
  planRoP5Cursor,
  planRoP5FlashLight,
  paintRoP5FlashLight,
  planRoP5CameraSpotlight,
  paintRoP5CameraSpotlight,
  paintRoP5ObserveHotspot,
  paintRoP5TutorialIcon,
  planRoP5TutorialIcon,
  planRoP5TimerFx,
  roP5TimerArt,
} from './field.js';
import {
  planRoP5Staff,
  paintRoP5Staff,
} from './staff.js';
import {
  paintRoP5CloseupArt,
  paintRoP5CutInArt,
  planRoP5Closeup,
  planRoP5CutIn,
} from './cutin.js';
import { PackError } from '../../../platform/primitives/errors.js';

function fail(kind, message) {
  throw new PackError('ROP5_SCENE', `rop5-scene/${kind}: ${message}`, { pack: 'rop5', kind });
}

const UTF8_ENCODER = new TextEncoder();
const ROWS_VIEW_CACHE = new WeakMap();
const SCRATCH_FORE_CACHE = new WeakMap();

/** Brown cinematic vignette (the Node#24 `y=320px` band). The gradient spans
 *  the WHOLE log-area height (0..viewH): top/bottom edges shade, the middle
 *  stays clear, so no hard half-screen cut can appear. */
export const ROP5_VIGNETTE_COLOR = '#2a1608';
export function rop5VignetteStops(viewH = 640) {
  const h = Number.isFinite(viewH) && viewH > 0 ? viewH : 640;
  return Object.freeze([
    Object.freeze({ y: 0, alpha: 0.82 }),
    Object.freeze({ y: Math.round(h * 0.18), alpha: 0.46 }),
    Object.freeze({ y: Math.round(h * 0.5), alpha: 0.12 }),
    Object.freeze({ y: Math.round(h * 0.82), alpha: 0.46 }),
    Object.freeze({ y: h, alpha: 0.82 }),
  ]);
}

function rowsView(rows) {
  let dv = ROWS_VIEW_CACHE.get(rows);
  if (!dv) {
    dv = new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
    ROWS_VIEW_CACHE.set(rows, dv);
  }
  return dv;
}

// ---------------------------------------------------------------------------
// stage order (addresses in K-scene.md §1)
// ---------------------------------------------------------------------------

/**
 * Ordered scene stages. `addr` = the draw/call site; `gate` names the
 * runtime condition (evaluated against the view by `planRoP5Scene`).
 */
export const ROP5_SCENE_STAGES = Object.freeze([
  Object.freeze({ stage: 'clear', addr: 0x1515e0, desc: 'target fill via gp_TarGraphics+0x9c' }),
  Object.freeze({ stage: 'slmBg', addr: 0x15163a, desc: 'slm Update+Draw (field bg)', gate: 'slm' }),
  Object.freeze({ stage: 'flashlight', addr: 0x10cb90, desc: 'GameFlashLightEffect::Draw (op247 mask, inside slm Draw after the field; K §1.3)', gate: 'slm' }),
  Object.freeze({ stage: 'fade0', addr: 0x1498de, desc: 'DrawFadeState(0)', gate: 'state1' }),
  Object.freeze({ stage: 'inquiryAlpha', addr: 0x1498e4, desc: 'DrawInquiryBackAlpha', gate: 'state1' }),
  Object.freeze({ stage: 'closeup', addr: 0x1498ea, desc: 'DrawCloseup', gate: 'state1' }),
  Object.freeze({ stage: 'dead', addr: 0x1498f0, desc: 'DrawDeadScreen', gate: 'state1' }),
  Object.freeze({ stage: 'chars', addr: 0x1498f6, desc: 'DrawTalkChar (5 slots)', gate: 'state1' }),
  Object.freeze({ stage: 'fight', addr: 0x149902, desc: 'DrawFight iff u8@0x181==0', gate: 'fight' }),
  Object.freeze({ stage: 'cutin', addr: 0x149908, desc: 'DrawCutIn', gate: 'state1' }),
  Object.freeze({ stage: 'effsprite', addr: 0x14990e, desc: 'DrawEffSprite', gate: 'state1' }),
  Object.freeze({ stage: 'tutorial', addr: 0x149914, desc: 'DrawTutorialSpr', gate: 'state1' }),
  Object.freeze({ stage: 'staff', addr: 0x14991a, desc: 'DrawStaff', gate: 'state1' }),
  Object.freeze({ stage: 'fade1', addr: 0x149926, desc: 'DrawFadeState(1)', gate: 'state1' }),
  Object.freeze({ stage: 'fixedEff', addr: 0x151668, desc: 'DrawFixedEffSpr' }),
  Object.freeze({ stage: 'clue', addr: 0x15166e, desc: 'DrawClue' }),
  Object.freeze({ stage: 'qte', addr: 0x151686, desc: 'QuickTimeEvent.Draw' }),
  Object.freeze({ stage: 'scratch', addr: 0x168670, desc: 'cMiniGame_Scratch pnlProc OnDraw (form 38, op242) [P5-C32]' }),
  Object.freeze({ stage: 'screenfx', addr: 0x15168e, desc: 'ScreenEffectMgr.Draw (8 slots)' }),
  Object.freeze({ stage: 'slmDoor', addr: 0x151696, desc: 'slm DrawDoorOpen iff bg drew', gate: 'slm' }),
  Object.freeze({ stage: 'cursorMot', addr: 0x1516a4, desc: 'DrawCursorMot' }),
  Object.freeze({ stage: 'autoMark', addr: 0x1516aa, desc: 'DrawAutoModeSpr', gate: 'state1' }),
  Object.freeze({ stage: 'voiceMark', addr: 0x1516aa, desc: 'DrawVoiceMark', gate: 'state1' }),
  Object.freeze({ stage: 'timer', addr: 0x1516c2, desc: 'DrawTimer(1)' }),
  Object.freeze({ stage: 'uiOverlay', addr: 0x114dd8, desc: 'form stack: print/name/choice/mono' }),
]);

// ---------------------------------------------------------------------------
// character slots (`DrawTalkChar` @0x13fa80)
// ---------------------------------------------------------------------------

/** Slot x percents @0x27d368: x = pct[i]*viewW/100. */
export const ROP5_CHAR_PCT = Object.freeze([20, 35, 50, 65, 80]);

/** Slot count (stride-6 structs @event+0x74). */
export const ROP5_CHAR_SLOTS = 5;

/** Bounce-tick period (`[0x79] > 5` `@0x13fc6c`). */
export const ROP5_BOUNCE_TICKS = 6;

/**
 * `IsUseCharacterSmallUi` @0x1813a2 from the live viewBox height:
 * H > 680 -> 1 (y -= 120); H < 600 -> 2 (y += 140); else 0.
 */
export function charLayoutVariant(viewH) {
  if (viewH > 680) return 1;
  if (viewH < 600) return 2;
  return 0;
}

function charYOffset(viewH) {
  return viewH > 680 ? -120 : (viewH < 600 ? 140 : 0);
}

function seededShakeRand(seed) {
  let t = (seed >>> 0) + 0x6d2b79f5;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function shakeBaseSeed(shake, opts) {
  if (Number.isFinite(shake.seed)) return shake.seed;
  if (Number.isFinite(opts.seed)) return opts.seed;
  if (Number.isFinite(opts.phase)) return opts.phase;
  return 0;
}

function charShakeOffset(shake, index, tick, opts, axis) {
  if (!shake || shake.on !== true) return 0;
  const amp = axis === 'x' ? shake.x : shake.y;
  if (!Number.isFinite(amp) || amp === 0) return 0;
  const injected = opts.rand ?? opts.rng;
  let rand;
  if (typeof injected === 'function') {
    const raw = Number(injected());
    rand = Number.isFinite(raw) ? Math.max(0, Math.min(0.999999999, raw)) : 0;
  } else {
    const base = shakeBaseSeed(shake, opts);
    const salt = axis === 'x' ? 0x9e3779b1 : 0x85ebca77;
    const seed = (Math.trunc(base) + index * 97 + Math.trunc(tick) * 131
      + (shake.frame ?? 0) * 17) ^ salt;
    rand = seededShakeRand(seed);
  }
  return Math.trunc(rand * amp);
}

/**
 * Slot draw position. `slot` = {a1, tick, action} (a1 = enter-state,
 * tick = [0x79] 0..5, action = [0x77] motion, only read when a1==2 and
 * the slot index is 2); `shake` = injected per-frame {on,x,y} (op138:
 * `RandN(amp)` only when `on === true`).
 */
export function charSlotXY(index, viewW, viewH, opts = {}) {
  if (!Number.isInteger(index) || index < 0 || index >= ROP5_CHAR_SLOTS) {
    fail('scene/char-slot', `slot ${index}`);
  }
  const variant = opts.variant ?? charLayoutVariant(viewH);
  if (variant !== 0 && variant !== 1 && variant !== 2) fail('scene/char-variant', `variant ${variant}`);
  let x = Math.trunc((ROP5_CHAR_PCT[index] * viewW) / 100);
  let y = viewH + 5 + charYOffset(viewH);
  if (opts.variant !== undefined) y = viewH + 5 + (variant === 1 ? -120 : variant === 2 ? 140 : 0);
  const tick = opts.slot?.tick ?? 0;
  x += charShakeOffset(opts.shake, index, tick, opts, 'x');
  y += charShakeOffset(opts.shake, index, tick, opts, 'y');
  const a1 = opts.slot?.a1 ?? -1;
  if (a1 === 0) {
    if (index <= 1) x += 3 * tick - 15;
    else if (index === 2) y += -3 * tick + 15;
    else x += -3 * tick + 15;
  } else if (a1 === 2) {
    const action = opts.slot?.action ?? 0;
    if (index <= 1) x += -3 * tick;
    else if (index === 2) x += action > 27 ? -3 * tick : 3 * tick;
    else x += 3 * tick;
  }
  return { x, y };
}

/**
 * Bounce-clock advance (`DrawTalkChar` `@0x13fc62` + `SetTalkCharNextState`
 * @0x13f9b0): while a1 is 0/2 the tick++ per frame; past 5 the state steps
 * 0->1->2 and then the slot clears (`InitTalkCharData` @0x13f684).
 * `slot` = {a1, tick}; @returns `{a1, tick, cleared}` (fresh object).
 */
export function advanceRoP5Bounce(slot) {
  let { a1, tick } = slot;
  if (a1 !== 0 && a1 !== 2) return { a1, tick, cleared: false };
  tick += 1;
  if (tick <= 5) return { a1, tick, cleared: false };
  if (a1 <= 1) return { a1: a1 + 1, tick: 0, cleared: false };
  return { a1: -1, tick: -1, cleared: true };
}

// ---------------------------------------------------------------------------
// character motion frames (CHARACTER 53x52 + TALK_MOTION 56x36 sheets)
// ---------------------------------------------------------------------------

/** CHARACTER sheet (set 6) stride / sprite-set column (`SetTalkChar` @0x13f7b4:
 *  row = char, `ldrh.w sl,[r3,#0x22]`; stride `movs r2,#0x34` `@0x13f79e`). */
export const ROP5_CHAR_SET_COL = 0x22;
/** CHARACTER stride (bytes/row). */
export const ROP5_CHARACTER_STRIDE = 52;

/**
 * Sprite-set number for a char (`SetTalkChar` @0x13f795): CHARACTER row = char,
 * u16 at byte 0x22. Fail-closed off the 0..52 range (the 53..99 speaker hole,
 * K-scene §4, is not a stageable char).
 */
export function charSpriteSetNo(tables, char) {
  const sheet = tables?.sheets?.SET_06;
  if (!sheet) fail('scene/char-sheet', 'CHARACTER (set 6) missing');
  if (!Number.isInteger(char) || char < 0 || char >= ROP5_CHARACTER_ROWS) {
    fail('scene/char-range', `char ${char} (want 0..${ROP5_CHARACTER_ROWS - 1})`);
  }
  if (char >= sheet.count) fail('scene/char-range', `char ${char} >= rows ${sheet.count}`);
  const view = rowsView(sheet.rows);
  return view.getUint16(char * sheet.stride + ROP5_CHAR_SET_COL, true);
}

/**
 * Action (`[0x77]` imgNo) for a slot motion (`SetTalkCharMotion` @0x13f71c):
 * flag == 1 -> `GetTalkCharBefMotData(char, motion)` @0x18d4ac (the TALK_MOTION
 * sheet, `getRoP5TalkMot`); flag 0 -> motion directly. A BefMotData -1 (motion
 * out of 0..33) means "keep" -> -1 (caller drops the sprite update, matching
 * `ChangeAction` @0x1814ac).
 */
export function charActionForMotion(tables, char, motion, flag) {
  if (flag === 0 || flag === undefined) return motion;
  if (flag !== 1) fail('scene/motion-flag', `flag ${flag} (0/1 only)`);
  return getRoP5TalkMot(tables, char, motion);
}

/**
 * Resolve one published slot into a sprite spec for the scene view: the
 * CHARACTER set (`charSpriteSetNo`) + the TALK_MOTION action
 * (`charActionForMotion`). `slot` = {char, motion, motionFlag, a1, tick, shake}.
 * Returns a `view.chars[i]` entry {setNo, dataIdx, cutIdx, tick, a1, action,
 * shake}, or `null` when the slot is empty (char < 0) or the action is -1.
 */
export function resolveRoP5CharSprite(tables, slot) {
  if (!slot || slot.char == null || slot.char < 0) return null;
  const setNo = charSpriteSetNo(tables, slot.char);
  const action = charActionForMotion(tables, slot.char, slot.motion ?? 0, slot.motionFlag);
  if (!Number.isInteger(action) || action < 0) return null; // BefMotData -1: keep
  return {
    setNo,
    dataIdx: action,
    cutIdx: 0,
    tick: slot.tick ?? 0,
    a1: slot.a1 ?? -1,
    action,
    shake: slot.shake,
  };
}

// ---------------------------------------------------------------------------
// fade / transition layers (`DrawFadeState` @0x13ffa8, two passes
// @0x1498de (before) and @0x149926 (after) around the event render)
// ---------------------------------------------------------------------------

/**
 * Fade DEFAULT colour (channel bytes 0,0,0): `FillFullAlphaRect` @0x181850
 * forces only the ALPHA byte (`orr r5,r5,#0xff000000`); the RGB comes from
 * the fade RECORD (see `roP5FadeRecord`). The round-6 "is the fade ever
 * non-black?" question is CLOSED P5-AB, in the negative direction: the
 * shipped scripts FADE TO WHITE AND RED. Provenance: op165..op169 install
 * (SetThreadFunc jump table @0x110918, case @0x112544 for 165/166/168/169,
 * @0x1125bc for 167) tail `bl #0x13fda8` = `SetFadeState(ev, chan, flag,
 * C1, C2, C3, extra)`: C1 = u16@8, C2 = u16@0xa, C3 = u16@0xc, extra =
 * u16@0xe (the ramp length in frames). `GetFadeValueAddress` @0x13fce8 maps
 * the two FADE LAYERS (its 2nd arg is `chan` when called from SetFadeState
 * and the draw `pass` from DrawFadeState/ProcFadeState): arg in {0,2} ->
 * layer 0 group event +0xd6/+0xd8/+0xda (flag +0xd5, level +0xd4); arg == 1
 * -> layer 1 group +0xe2/+0xe4/+0xe6 (flag +0xe1, level +0xe0). The group
 * pick is `rsbs r8,r1,#1 / it lo movlo r8,#0` + `cmp r1,#2; movne r1,r8 /
 * orreq r1,r8,#1` then `cbz r1,#0x13fd38` (@0x13fcec-d0/cb): only arg==1
 * reaches +0xe2. So the installer `chan` (0/0/2/1/1 for 165/166/167/168/169)
 * is NOT the draw layer — op167 (chan 2) shares LAYER 0 with 165/166; the
 * layer-1 group belongs to chan 1 (ops 168/169). DrawFadeState(pass) reads
 * the group whose arg == pass: DrawFadeState(0) @0x1498de paints layer 0,
 * DrawFadeState(1) @0x149926 paints layer 1. Corpus (all 215 chunks, 193,004
 * commands, re-counted P5-CB): op165 x1319 + op166 x1429 + op167 x10 + op168
 * x118 + op169 x180 = 3056 instances, ALL DIRECT operands (flags4 = 0
 * everywhere); distinct channel triples (c1,c2,c3): (0,0,0) x2790 (incl. all
 * x10 op167), (255,255,255) x223, (255,0,0) x43 — black, WHITE and single-
 * primary fades ship; the engine is NOT black-only. The ramp length `extra`
 * is real, not 0: (re-counted P5-CB) 1988x10, 673x1, 222x5, 46x6, 49x20,
 * 21x100 ... only 2 of 3056 carry extra==0 (instant).
 * BYTE ORDER CLOSED (P5-CB, retires `rop5-color-byteorder-open`): the
 * 565->8888 converter @0x18ec30-92 reads the RGB565 word (magenta key
 * 0xF81F, R = bits 11-15) and stores `R = w>>11` to target byte 0
 * (`lsr.w r8,r1,#0xb` @0x18ec30 -> `strb r8,[r2,#-4]` @0x18ec4c), `G =
 * bits5-10` to byte 1 (@0x18ec50 -> `strb [r2,#-3]` @0x18ec78), `B =
 * bits0-4` to byte 2 (@0x18ec5c -> `strb [r2,#-2]` @0x18ec8c), alpha to
 * byte 3 — i.e. byte 0 (low byte / bits 0-7 of the framebuffer word) is
 * RED. FillFullAlphaRect packs its FIRST colour operand into that same
 * byte 0 (`orr r5,r5,#0xff000000` keeps arg1 at bits 0-7, only forcing the
 * alpha byte @0x181850; arg2 `lsl #8` -> byte 1 @0x181854; arg3 `lsl #16`
 * -> byte 2 @0x18185e). DrawFadeState passes (C1,C2,C3) as arg1/2/3
 * (@0x13ffec/fff6/fffc), so the fade's first channel C1 = RED, C2 = GREEN,
 * C3 = BLUE. The 43 (255,0,0) records are TRUE RED. The port keeps engine
 * slots c1/c2/c3 in this order and maps c1->R (css() bits 16-23), matching
 * both the converter and the blit.
 */
export const ROP5_FADE_COLOR = 0xff000000;

/**
 * Decode a fade-write command (op165..op169, case @0x112544) into the
 * SetFadeState record it installs: `{chan, layer, flag, c1, c2, c3, extra}`
 * (bytes = cmd+8 operand span; c1/c2/c3 = the u16 operands at +8/+0xa/+0xc
 * = RED/GREEN/BLUE in engine argument order, s16 per the `sxth` at
 * @0x11258e-a6; extra = +0xe ramp frames).
 *
 * `chan` = the SetFadeState chan ARG the installer passes (`r1` at the call
 * @0x1125ae/0x1125c2): proven per op from the case bytes:
 *   @0x11257e `sub lr,r6,#0xa5` + @0x112584 `rsbs r2,lr,#0` + @0x11258a
 *   `adc r2,r2,lr` = the `==1` idiom -> r2 = (op==165); @0x112590
 *   `cmp r6,#0xa8; it eq; orreq r2,r2,#1` -> r2 = 1 iff op in {165,168};
 *   @0x11259a `cmp r2,#0; ite eq; moveq r2,#1; movne r2,#2` REMAPS ->
 *   FLAG: 165->2, 166->1, 168->2, 169->1. @0x1125a2 `cmp r6,#0xa6; ite le;
 *   movle r1,#0; movgt r1,#1` -> CHAN: 165/166->0, 168/169->1. op167 peels
 *   to @0x1125bc (`movs r1,#2; movs r2,#1`) -> CHAN 2, FLAG 1.
 * `layer` = the DRAW layer the fade lands on (`GetFadeValueAddress` group,
 * @0x13fcec-d0/cb: arg in {0,2} -> layer 0, arg==1 -> layer 1), so op167's
 * chan 2 is LAYER 0 with 165/166 and ops 168/169 are LAYER 1: `layer =
 * op >= 168 ? 1 : 0` (equivalently `chan === 1 ? 1 : 0`, and matching the
 * runtime `ch: op<=167?0:1`). Do NOT conflate chan with layer.
 * flag = DIRECTION (player-felt): flag 2 = fade-OUT (toward the colour),
 * flag 1 = fade-IN (away from it) — SetFadeState seeds the two ends
 * (`moveq r2,#0x64`/`movne #0` @0x13fe66-6c) and ProcFadeState sweeps the
 * alpha between them (see `roP5FadeAlphaLevel`).
 * Unknown op -> null (never throws).
 */
export function roP5FadeRecord(op, argBytes) {
  if (!(op >= 165 && op <= 169)) return null;
  const s16 = (i) => {
    const v = (argBytes[i] | (argBytes[i + 1] << 8)) | 0;
    return v << 16 >> 16;
  };
  const chan = op === 167 ? 2 : op === 168 || op === 169 ? 1 : 0;
  const layer = op >= 168 ? 1 : 0;
  const flag = op === 165 || op === 168 ? 2 : 1;
  return {
    chan,
    layer,
    flag,
    c1: s16(0),
    c2: s16(2),
    c3: s16(4),
    extra: s16(6),
  };
}

/**
 * The fade alpha (`GetFadeValueAddress`->level slot) at one frame of the
 * ramp, byte-faithful to `ProcFadeState` @0x13fec4: the counter
 * (`[ev+0xd0]`) increments once a frame (@0x13ff6c) up to the limit
 * (`[ev+0xd2]` = the `extra` operand; done when counter >= limit
 * @0x13ff7a-7c), and the drawn alpha is `counter*100/limit` for a
 * fade-OUT (flag 2) or its complement `100 - counter*100/limit` for a
 * fade-IN (flag 1) — the two arms at @0x13ff3e-60 (`smulbb r0,r0,#0x64` /
 * `blx` div by limit; `rsbne r0,r0,#0x64` when flag != 2; clamp 0..100
 * @0x13ff56-5c). Returns the engine level 0..100 (integer-truncated, as
 * the u8 store `strb` does). limit <= 0 -> fully faded (an instant fade:
 * the @0x13fe64 snap-to-limit path with a 0 duration; 2 of 3056).
 */
export function roP5FadeAlphaLevel(flag, counter, limit) {
  const covered = limit > 0 ? Math.trunc((Math.min(counter, limit) * 100) / limit) : 100;
  const level = flag === 2 ? covered : 100 - covered;
  return level < 0 ? 0 : level > 100 ? 100 : level;
}

/**
 * Begin a fade layer from a `roP5FadeRecord` — the state a host drives one
 * step per frame. `{ layer, r, g, b, flag, limit, counter, alpha }`: colour
 * from the now-settled byte order (c1=R,c2=G,c3=B), `limit` = the `extra`
 * ramp frames, `alpha` 0..1 = `roP5FadeAlphaLevel` at counter 0 (the
 * SetFadeState seed end of the sweep).
 */
export function roP5BeginFade(record) {
  if (!record) return null;
  const { flag, layer, c1, c2, c3, extra } = record;
  const limit = Math.max(0, extra | 0);
  return {
    active: true,
    layer,
    r: c1,
    g: c2,
    b: c3,
    flag,
    limit,
    counter: 0,
    alpha: roP5FadeAlphaLevel(flag, 0, limit) / 100,
  };
}

/**
 * Advance a fade layer one frame (`ProcFadeState`): counter++, recompute the
 * alpha; `done` true once the counter reaches the limit (@0x13ff7a), at which
 * point the alpha is the sweep's far end (flag 2 -> fully covered, flag 1 ->
 * revealed). Returns a fresh `{ fade, done }` (never mutates).
 */
export function roP5StepFade(fade) {
  if (!fade) return { fade: null, done: true };
  const counter = fade.counter + 1;
  const done = counter >= fade.limit;
  const level = roP5FadeAlphaLevel(fade.flag, counter, fade.limit);
  return { fade: { ...fade, counter, alpha: level / 100 }, done };
}

/**
 * Fade layer for ONE draw pass (`cGameInGameEvent::DrawFadeState` @0x13ffa8
 * -> `GameUtilDraw::FillFullAlphaRect` @0x181804): a full-target rect at the
 * current fade alpha and the record's colour (defaults black — see
 * `ROP5_FADE_COLOR` for the proven white/red shipped fades). `fade` =
 * {active, level 0..255 | alpha 0..1, rgb?: [r,g,b] | r/g/b?} — the colour
 * channels byte-settled to RED/GREEN/BLUE (the `rop5-color-byteorder-open`
 * note is RETIRED by `ROP5_FADE_COLOR`: converter @0x18ec4c writes R to byte
 * 0, FillFullAlphaRect @0x181850 puts arg1=C1 in that byte, so c1->r).
 * `roP5BeginFade`/`roP5StepFade` produce a `fade` in engine units (alpha
 * 0..1 from a level 0..100); a raw {level} is treated as 0..255 for the
 * existing css() callers. Two INDEPENDENT layers exist — plan `view.fade0`
 * (op165/166/167) onto the 'fade0' pass @0x1498de and `view.fade1`
 * (op168/169) onto the 'fade1' pass @0x149926; each draws its own rect.
 * Inactive or alpha 0 -> no op (the @0x13ffde/@0x13ffe4 `cbz` skips: flag
 * off OR level 0). The per-channel state [0xd0..0xe6] is driven by the
 * `roP5BeginFade`/`roP5StepFade` ramp (`ProcFadeState` @0x13fec4); this
 * turns one layer's current state into an overlay op.
 */
export function fadeLayerOp(fade, viewW, viewH) {
  if (!fade || fade.active !== true) return null;
  let alpha = fade.alpha;
  if (alpha === undefined && fade.level !== undefined) alpha = fade.level / 255;
  if (alpha === undefined) fail('scene/fade-level', 'fade needs alpha (0..1) or level (0..255)');
  if (!(alpha >= 0 && alpha <= 1)) fail('scene/fade-level', `alpha ${alpha} out of 0..1`);
  if (alpha === 0) return null;
  let r = 0;
  let g = 0;
  let b = 0;
  if (Array.isArray(fade.rgb)) {
    [r, g, b] = fade.rgb;
  } else if (fade.r !== undefined || fade.g !== undefined || fade.b !== undefined) {
    r = fade.r ?? 0;
    g = fade.g ?? 0;
    b = fade.b ?? 0;
  }
  for (const [name, v] of [['r', r], ['g', g], ['b', b]]) {
    if (!Number.isInteger(v) || v < 0 || v > 255) fail('scene/fade-color', `${name}=${v} (want 0..255)`);
  }
  const color = (0xff000000 | (r << 16) | (g << 8) | b) >>> 0; // css() ARGB
  return {
    kind: 'rect',
    el: { box: { x: 0, y: 0, w: viewW, h: viewH }, color, alpha },
  };
}



function need(cond, kind, message) {
  if (!cond) fail(kind, message);
}

/**
 * Build the ordered scene op list from a published view (P5-J seams).
 *
 * `view` = {
 *   viewW, viewH,            // live surface px (Ux == Phy, no scale)
 *   state1: bool,            // in-state-1 (event Render runs)
 *   slm: bool,               // slm engine instance present (bg drew)
 *   fight: bool,             // u8@0x181 == 0
 *   clear: {color} | null,   // target fill ARGB (null = skip)
 *   field: null | {elements: [{kind:'image',setNo,imgNo,box,fx?} |
 *                            {kind:'rect',box,color,alpha?}]},
  *   chars: null | [5 x null | {setNo,dataIdx,cutIdx,tick,a1,action,shake?}],
  *   fade0: null | {active, alpha 0..1 | level, r/g/b | rgb},  // layer 0
  *                            // (op165/166/167; roP5BeginFade/StepFade state)
  *   fade1: null | {…},       // layer 1 (op168/169) — independent of fade0
  *   fx: [],                  // [{kind:'sprite',...}|{kind:'blit',...}] for
 *                            // effsprite/fixedEff/clue/qte/screenfx/cutin…
 *   print: null | {bytes|text, form:'S'|'B'|'NA', mode, anchor, font,
 *                  style, clips?},
 *   names: [],               // [{bytes, form, side, palette, font}]
 *   choice: null | {mode, rows, answers:[{text}], colors, font},
    *   marker: null | {endX, height, sprite:{setNo,dataIdx,cutIdx,tick}},
    *   flashlight: null | model, // createRoP5FlashLight() family (field.js)
    *   staff: null | model,      // createRoP5Staff() family (staff.js)
    *   cutin: null | model,      // createRoP5CutIn() (cutin.js, op197..200)
    *   closeup: null | model,    // roP5SetCloseup() (cutin.js, op201)
    * }
   * Opaque FX entries publish resolved sprite/blits; the scene only orders
   * and executes them. Unknown field blobs are NOT decoded here (seam
   * `vmFieldView`, K-scene §8).
   */
const FOCUS_LINE_SPRITES = Object.freeze([
  [209, 0], [212, 0], [209, 1],
  [210, 0], [213, 0], [210, 1],
  [211, 0], [214, 0], [211, 1],
]);

// GameScreenEffectMgr::Draw slot order (types 0..5: gray, flashback,
// blur, negative, frame, oldFilm). Flashback (ARM32 @0x1011ea59) paints
// its white full-screen rect three times through the Photoshop
// `overlay` blend while entering/leaving, then once `source-over`
// (and only the `source-over` rect in `hold`); Negative (@0x1011ec95)
// paints one white full-screen rect through `difference` at its fade
// value. Event trace f0 (t=0): 3x overlay alpha 0 + source-over alpha 0
// (Flashback), difference alpha 0 (Negative), then the zero-height
// Frame bars; f1/f2 (`hold`): source-over 255, difference 255, Frame
// bars at h=48 (t=15) / h=60 (t=45).
const SCREENFX_OVERLAY_KINDS = Object.freeze([
  ['gray', 'gray'],
  ['flashback', 'flashback'],
  ['blur', 'blur'],
  ['negative', 'negative'],
  ['frame', 'frame'],
]);

function monoSlotByteArray(slot) {
  const raw = slot?.bytes;
  if (raw instanceof Uint8Array) return raw.length > 0 ? raw : null;
  if (Array.isArray(raw)) return raw.length > 0 ? Uint8Array.from(raw) : null;
  if (typeof raw === 'string') return raw.length > 0 ? UTF8_ENCODER.encode(raw) : null;
  return null;
}

function activeMonoSlots(m) {
  const raw = Array.isArray(m?.slots) ? m.slots : [];
  const slots = [];
  for (const slot of raw) {
    if (!slot || typeof slot !== 'object') continue;
    const hasText = typeof slot.text === 'string' && slot.text.length > 0;
    const bytes = monoSlotByteArray(slot);
    if (!hasText && !bytes) continue;
    slots.push({
      ...slot,
      ...(hasText ? { text: slot.text } : {}),
      ...(bytes ? { bytes } : {}),
    });
    if (slots.length >= 2) break;
  }
  if (slots.length > 0) return slots;
  const text = m?.text ?? (typeof m?.args?.[0] === 'string' ? m.args[0] : '');
  if (text) return [{ text: String(text) }];
  const bytes = monoSlotByteArray(m);
  if (bytes) return [{ bytes }];
  return [];
}

function pushMonoOps(ops, st, view) {
  const m = view.mono;
  if (!m || m.active === false) return;
  const slots = activeMonoSlots(m);
  if (slots.length === 0) return;
  const patchPolicy = view.patchPolicy ?? null;
  for (let i = 0; i < slots.length; i += 1) {
    const slot = slots[i];
    const text = slot.text ?? (slot.bytes instanceof Uint8Array ? new TextDecoder().decode(slot.bytes) : '');
    ops.push({
      stage: st.stage,
      addr: st.addr,
      kind: 'mono',
      mono: {
        ...m,
        text,
        ...(slot.bytes instanceof Uint8Array ? { bytes: slot.bytes } : {}),
        slots,
        slot: i,
        slotCount: slots.length,
      },
      patchPolicy,
    });
  }
}

/** Native truncating halve (`truncHalf` in core/coords.js): the centred
 *  `0x44` anchors land on `(W-462)/2`-style truncations, not `Math.round`. */
function truncHalfRoP5(value) {
  return value >= 0 ? Math.floor(value / 2) : -Math.floor(-value / 2);
}

function clampPercentRoP5(value, fallback = 100) {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(100, value));
}

/** Form 26 MapName state: 0 appear / 1 hold / 2 close (default hold). */
function mapNameStateIndex(mn) {
  const raw = mn?.state ?? mn?.phase;
  if (Number.isInteger(raw)) return Math.max(0, Math.min(2, raw));
  if (typeof raw === 'string') {
    const key = raw.toLowerCase();
    if (key === 'appear' || key === 'in' || key === 'show') return 0;
    if (key === 'close' || key === 'out' || key === 'hide') return 2;
    return 1;
  }
  return 1;
}

/** Form 26 CalcAlphaValue @0x143484 (stateTicks is PER-STATE, never cumulative). */
function mapNameStateTicks(mn) {
  const raw = mn?.stateTicks ?? mn?.counter ?? mn?.cutIdx ?? 0;
  return Number.isFinite(raw) ? Math.max(0, Math.trunc(raw)) : 0;
}

function mapNameAlpha(mn, state) {
  const ticks = mapNameStateTicks(mn);
  if (state === 0) return 0;
  if (state === 1) return Math.min(100, (ticks + 1) * 10);
  return Math.max(0, (6 - ticks) * 10);
}

// Form 26 (`1_25.bin`, anchor `0x44`): TWO stacked centre-anchored ribbons.
// Upper `UTxt` (`SET_07[map]+0`): appear `70:1` / hold `70:0` / close `70:2`.
// Lower `DTxt` (`SET_07[map]+4`, only when sub text is non-empty):
// appear `70:4` / hold `70:3` / close `70:5`.
const MAPNAME_UPPER_DATA_IDX = Object.freeze([1, 0, 2]);
const MAPNAME_LOWER_DATA_IDX = Object.freeze([4, 3, 5]);
const MAPNAME_DATA_CUTS = Object.freeze([1, 16, 10, 1, 16, 10]);

function mapNameCutIndex(dataIdx, ticks) {
  const count = MAPNAME_DATA_CUTS[dataIdx] ?? 1;
  return count > 0 ? ticks % count : 0;
}

function mapNameSubText(mn) {
  if (typeof mn?.subName === 'string' && mn.subName.length > 0) return mn.subName;
  if (typeof mn?.dText === 'string' && mn.dText.length > 0) return mn.dText;
  return '';
}

function mapNameTextRect(W, H, lower) {
  return lower
    ? { x: (W >> 1) - 152, y: (H >> 1) - 18, w: 355, h: 30 }
    : { x: (W >> 1) - 164, y: (H >> 1) - 67, w: 355, h: 43 };
}

/** Form 26 backdrop pair (70:18 rest + 70:19 appear-hold glow at cut 8). */
function pushMapNameBackdropOps(ops, st, { W, H, setNo, tick }) {
  const bgX = truncHalfRoP5(W - 794);
  const bgY = truncHalfRoP5(H - 400);
  const bgGlowCut = Number.isFinite(tick) ? Math.max(0, Math.min(8, Math.trunc(tick) - 37)) : 0;
  ops.push({
    stage: st.stage,
    addr: st.addr,
    kind: 'sprite',
    role: 'mapname-bg',
    x: bgX,
    y: bgY,
    clip: { x: bgX, y: bgY, w: 800, h: 336 },
    sprite: { setNo, dataIdx: 18, cutIdx: 0, tick },
  });
  ops.push({
    stage: st.stage,
    addr: st.addr,
    kind: 'sprite',
    role: 'mapname-bg-glow',
    x: bgX,
    y: bgY,
    clip: { x: bgX, y: bgY, w: 800, h: 336 },
    sprite: { setNo, dataIdx: 19, cutIdx: bgGlowCut, tick },
  });
}

/** TouchSkip (`1022:0` loose loop: first cut holds 36 ticks) under its panel clip. */
function pushMapNameSkipOp(ops, st, { W, H, tick }) {
  const skipSteps = Number.isFinite(tick) ? Math.max(0, Math.trunc(tick)) : 0;
  const skipRest = skipSteps % 60;
  ops.push({
    stage: st.stage,
    addr: st.addr,
    kind: 'sprite',
    role: 'mapname-skip',
    x: Math.max(0, W - 116),
    y: Math.max(0, H - 57),
    clip: { x: Math.max(0, W - 116), y: Math.max(0, H - 57), w: 116, h: 48 },
    sprite: {
      setNo: 1022,
      dataIdx: 0,
      cutIdx: skipRest <= 35 ? 0 : Math.min(24, skipRest - 35),
      tick,
    },
  });
}

function pushMapNameOps(ops, st, view) {
  const mn = view.mapName;
  if (!mn || mn.active === false) return;
  const name = mn.name ?? mn.text ?? mn.uText ?? '';
  const sub = mapNameSubText(mn);
  if (!name && !sub) return;
  const W = view.viewW;
  const H = view.viewH;
  const state = mapNameStateIndex(mn);
  const stateTicks = mapNameStateTicks(mn);
  const tick = mn.tick ?? 0;
  const setNo = mn.setNo ?? 70;
  const alpha = mapNameAlpha(mn, state);
  const upperDataIdx = MAPNAME_UPPER_DATA_IDX[state];
  const lowerDataIdx = MAPNAME_LOWER_DATA_IDX[state];
  const upperCut = mapNameCutIndex(upperDataIdx, stateTicks);
  const lowerCut = mapNameCutIndex(lowerDataIdx, stateTicks);
  const upperX = mn.x ?? (truncHalfRoP5(W - 462) + 7);
  const upperY = mn.y ?? (truncHalfRoP5(H - 76) - 46);
  const lowerX = truncHalfRoP5(W - 421) + 37;
  const lowerY = truncHalfRoP5(H - 72) - 3;
  const smallUi = isRoP5SmallUi(W, H);
  pushMapNameBackdropOps(ops, st, { W, H, setNo, tick });
  if (name) {
    ops.push({
      stage: st.stage,
      addr: st.addr,
      kind: 'sprite',
      role: 'mapname-upper',
      x: upperX,
      y: upperY,
      sprite: { setNo, dataIdx: upperDataIdx, cutIdx: upperCut, tick },
    });
    ops.push({
      stage: st.stage,
      addr: st.addr,
      kind: 'mapname',
      role: 'mapname-upper-text',
      part: 'upper',
      fontSlot: 0,
      text: String(name),
      uText: String(name),
      rect: mapNameTextRect(W, H, false),
      clip: mapNameTextRect(W, H, false),
      fill: '#ffb400',
      outline: '#390200',
      align: 'center',
      valign: 'middle',
      alpha,
      state,
      fontSize: smallUi ? 28 : 38,
    });
  }
  if (sub) {
    ops.push({
      stage: st.stage,
      addr: st.addr,
      kind: 'sprite',
      role: 'mapname-lower',
      x: lowerX,
      y: lowerY,
      sprite: { setNo, dataIdx: lowerDataIdx, cutIdx: lowerCut, tick },
    });
    ops.push({
      stage: st.stage,
      addr: st.addr,
      kind: 'mapname',
      role: 'mapname-lower-text',
      part: 'lower',
      fontSlot: 1,
      text: String(sub),
      dText: String(sub),
      subText: String(sub),
      rect: mapNameTextRect(W, H, true),
      clip: mapNameTextRect(W, H, true),
      fill: '#ffffff',
      outline: '#353535',
      align: 'center',
      valign: 'top',
      alpha,
      state,
      fontSize: 20,
    });
  }
  pushMapNameSkipOp(ops, st, { W, H, tick });
}

/**
 * Paint one centred banner/badge string with the canonical RoP5 font slot
 * (Slot 0 `RoP5Yba` for MapName upper / BigGoal, Slot 1 `RoP5NanumGothic`
 * for MapName lower / HUD fallback) and a 2px round-joined black outline.
 * @returns {number} 1 when painted, 0 when skipped.
 */
function paintCenteredBannerText(ctx, text, rect, opts = {}) {
  const str = String(text ?? '');
  if (!str || !rect || typeof ctx?.fillText !== 'function') return 0;
  const alphaPct = clampPercentRoP5(
    Number.isFinite(opts.alphaPct) ? opts.alphaPct : 100,
  );
  if (alphaPct <= 0) return 0;
  const font = opts.font && typeof opts.font === 'object' ? opts.font : ROP5_FONT_SLOTS.slot1;
  const stroke = typeof ctx.strokeText === 'function' ? (opts.stroke ?? '#000000') : null;
  const spec = {
    text: str,
    font,
    x: rect.x,
    y: rect.y,
    w: rect.w,
    h: rect.h,
    align: opts.align ?? 'center',
    valign: opts.valign ?? 'middle',
    fill: opts.fill ?? '#ffffff',
    outline: stroke,
    strokeWidth: 2,
    alpha: alphaPct / 100,
    clip: false,
  };
  return paintBannerTextSpec(ctx, spec, bannerClipRectOf(opts));
}

function bannerClipRectOf(opts) {
  const clipRect = opts.clipRect ?? opts.clip;
  if (!clipRect || ![clipRect.x, clipRect.y, clipRect.w, clipRect.h].every(Number.isFinite)) return null;
  return clipRect;
}

function canCanvasClip(ctx) {
  return typeof ctx.save === 'function' && typeof ctx.restore === 'function'
    && typeof ctx.beginPath === 'function' && typeof ctx.rect === 'function'
    && typeof ctx.clip === 'function';
}

function paintBannerTextSpec(ctx, spec, clipRect) {
  if (!clipRect || !canCanvasClip(ctx)) return paintRop5TextBlock(ctx, spec) > 0 ? 1 : 0;
  ctx.save();
  try {
    ctx.beginPath();
    ctx.rect(clipRect.x, clipRect.y, clipRect.w, clipRect.h);
    ctx.clip();
    return paintRop5TextBlock(ctx, spec) > 0 ? 1 : 0;
  } finally {
    ctx.restore();
  }
}

// Form 27 (`1_26.bin`) `BigGoal` sprites (`SET_70`), indexed by state
// 0 = appear / 1 = hold / 2 = close.
const BIGGOAL_BG_DATA_IDX = Object.freeze([7, 6, 8]);
const BIGGOAL_DIVIDER_DATA_IDX = Object.freeze([10, 9, 11]);
const BIGGOAL_LABEL_DATA_IDX = Object.freeze([13, 12, 14]);
const BIGGOAL_EMBLEM_DATA_IDX = Object.freeze([16, 15, 17]);
// SET_70 data 0..17 cut counts (hold divider 9 / label 12 are 20-cut loops).
const BIGGOAL_DATA_CUTS = Object.freeze([
  1, 16, 10, 1, 16, 10, 1, 9, 10, 20, 20, 11, 20, 20, 11, 1, 79, 10,
]);
const BIGGOAL_STATE_INDEX_BY_NAME = new Map([
  ['appear', 0],
  ['in', 0],
  ['show', 0],
  ['intro', 0],
  ['close', 2],
  ['out', 2],
  ['hide', 2],
  ['outro', 2],
]);

function bigGoalStateIndex(banner) {
  const raw = banner?.state ?? banner?.phase;
  if (Number.isInteger(raw)) return Math.max(0, Math.min(2, raw));
  if (typeof raw === 'string') return BIGGOAL_STATE_INDEX_BY_NAME.get(raw.toLowerCase()) ?? 1;
  return bigGoalFlagStateIndex(banner) ?? bigGoalTimingStateIndex(banner);
}

function bigGoalFlagStateIndex(banner) {
  if (banner?.closing === true) return 2;
  if (banner?.appearing === true) return 0;
  return null;
}

function bigGoalTimingStateIndex(banner) {
  const ticks = banner?.ticks;
  const duration = banner?.duration;
  if (Number.isFinite(ticks) && Number.isFinite(duration) && duration > 0) {
    const left = Number.isFinite(banner.ticksLeft) ? banner.ticksLeft : duration - ticks;
    if (ticks < 10) return 0;
    if (left <= 12) return 2;
  }
  return 1;
}

function bigGoalAlphaPct(banner) {
  if (Number.isFinite(banner?.alphaPct)) return clampPercentRoP5(banner.alphaPct);
  const alpha = banner?.alpha;
  if (Number.isFinite(alpha)) return clampPercentRoP5(alpha > 0 && alpha < 1 ? alpha * 100 : alpha);
  return 100;
}

function bigGoalText(banner) {
  return String(banner?.text ?? banner?.goal ?? banner?.goalText ?? banner?.label ?? banner?.name ?? '');
}

function bigGoalSpriteOp({ role, dataIdx, cutIdx, x, y, alphaPct, tick }) {
  return {
    stage: 'uiOverlay',
    kind: 'sprite',
    role,
    x,
    y,
    alpha: alphaPct,
    alphaPct,
    sprite: { setNo: 70, dataIdx, cutIdx, tick },
  };
}

/** Per-state tick counter (0-based; never the cumulative banner.ticks value). */
function bigGoalDerivedTicks(banner, state) {
  const ticksRaw = banner?.ticks;
  const ticks = Number.isFinite(ticksRaw) ? Math.max(0, Math.trunc(ticksRaw)) : null;
  const leftRaw = banner?.ticksLeft;
  const durationRaw = banner?.duration;
  if (state === 0) return ticks;
  // Hold-state ticks start after the 20-tick appear leg (native argC 25
  // at total tick 45 for the divider/label loops).
  if (state === 1) return ticks === null ? null : Math.max(0, ticks - 20);
  if (Number.isFinite(leftRaw)) return Math.max(0, 12 - Math.trunc(leftRaw));
  if (ticks !== null && Number.isFinite(durationRaw)) {
    return Math.max(0, ticks - (Math.trunc(durationRaw) - 12));
  }
  if (Number.isFinite(durationRaw) && ticks === null) {
    return Math.max(0, 12 - Math.trunc(durationRaw));
  }
  return null;
}

function bigGoalStateTicks(banner, state) {
  if (Number.isFinite(banner?.stateTicks)) return Math.max(0, Math.trunc(banner.stateTicks));
  const derived = bigGoalDerivedTicks(banner, state);
  if (derived !== null) return derived;
  if (Number.isFinite(banner?.counter)) return Math.max(0, Math.trunc(banner.counter));
  if (Number.isFinite(banner?.tick)) return Math.max(0, Math.trunc(banner.tick));
  return 0;
}

function bigGoalCutIndex(dataIdx, stateTicks) {
  const count = BIGGOAL_DATA_CUTS[dataIdx] ?? 1;
  if (!(count > 0)) return 0;
  // Hold divider (70:9) and label (70:12) loops open with a long first
  // cut (10 / 15 duration ticks); walk the shipped durations, not %count.
  const first = dataIdx === 9 ? 10 : (dataIdx === 12 ? 15 : 0);
  if (first <= 0) return stateTicks % count;
  const cycle = first + count;
  const rest = stateTicks % cycle;
  return rest <= first ? 0 : Math.min(count - 1, rest - first);
}

/**
 * Form 27 `BigGoal` sprite plan (`1_26.bin` `SET_70`): 1280x179 band centred
 * on the surface (offset -22), its divider, the 42px label sprite, and the
 * category emblem at (91,60) only for achieved (op238) banners. On 960x640 the
 * anchors are band (-159,208), divider (204,276), label (459,253).
 */
export function planRoP5BigGoalOps(banner, viewW, viewH) {
  if (!banner || banner.active === false) return [];
  const size = bigGoalSurfaceSize(
    viewW && typeof viewW === 'object' ? viewW : { width: viewW, height: viewH },
  );
  const W = size.w;
  const H = size.h;
  const state = bigGoalStateIndex(banner);
  const stateTicks = bigGoalStateTicks(banner, state);
  const tick = banner.tick ?? 0;
  const alphaPct = bigGoalAlphaPct(banner);
  const bandY = truncHalfRoP5(H - 179);
  const add = (role, x, y, dataIdx) => bigGoalSpriteOp({
    role, x, y, dataIdx,
    cutIdx: bigGoalCutIndex(dataIdx, stateTicks),
    tick,
    alphaPct,
  });
  const ops = [
    add('biggoal-bg', truncHalfRoP5(W - 1280) + 1, bandY - 22, BIGGOAL_BG_DATA_IDX[state]),
    add('biggoal-divider', truncHalfRoP5(W - 553) + 1, bandY + 46, BIGGOAL_DIVIDER_DATA_IDX[state]),
    add('biggoal-label', Math.round(W / 2) - 21, bandY + 23, BIGGOAL_LABEL_DATA_IDX[state]),
  ];
  // The band panel clips its 1280-wide art to the surface width.
  ops[0].clip = { x: 0, y: bandY - 22, w: W, h: 179 };
  if (Boolean(banner.achieved)) {
    ops.push(add('biggoal-emblem', 91, 60, BIGGOAL_EMBLEM_DATA_IDX[state]));
  }
  return ops;
}

function bigGoalSurfaceSize(surface) {
  const w = surface?.width ?? surface?.viewW ?? surface?.w;
  const h = surface?.height ?? surface?.viewH ?? surface?.h;
  return {
    w: Number.isFinite(w) && w > 0 ? w : 960,
    h: Number.isFinite(h) && h > 0 ? h : 640,
  };
}

/**
 * Paint a Form 27 `BigGoal` banner: the `SET_70` band/divider/label (and
 * emblem for `kind: 'big'`) plus the centred goal text at `alphaPct`.
 * Falls back to a subtle dark band only when `assets` has no `spriteSet(70)`
 * (headless/null mocks); a missing sprite set never throws.
 */
export function paintRoP5BigGoal(ctx, banner, assets, surface) {
  if (!ctx || !banner || banner.active === false) return 0;
  const { w: W, h: H } = bigGoalSurfaceSize(surface);
  const ops = planRoP5BigGoalOps(banner, W, H);
  const alphaPct = bigGoalAlphaPct(banner);
  let hasSet70 = false;
  try {
    hasSet70 = typeof assets?.spriteSet === 'function' && Boolean(assets.spriteSet(70));
  } catch {
    hasSet70 = false;
  }
  let painted = 0;
  if (hasSet70) {
    for (const op of ops) {
      try {
        painted += paintSpriteOp(ctx, op, assets);
      } catch {
        /* expected: a sprite miss paints nothing; the text below still lands */
      }
    }
  } else if (typeof ctx.fillRect === 'function' && ops[0]) {
    const canSave = typeof ctx.save === 'function' && typeof ctx.restore === 'function';
    if (canSave) ctx.save();
    try {
      ctx.globalAlpha = (alphaPct / 100) * 0.45;
      ctx.fillStyle = '#000000';
      ctx.fillRect(ops[0].x, ops[0].y, 1280, 179);
    } finally {
      if (canSave) ctx.restore();
      else ctx.globalAlpha = 1;
    }
    painted += 1;
  }
  const text = bigGoalText(banner);
  if (text) {
    const slot0 = isRoP5SmallUi(W, H) ? ROP5_FONT_SLOTS.slot0.small : ROP5_FONT_SLOTS.slot0.big;
    painted += paintCenteredBannerText(ctx, text, { x: 0, y: (H >> 1) - 43, w: W, h: 66 }, {
      font: slot0,
      fill: '#ffffff',
      stroke: banner.outlineColor ?? banner.outline ?? '#000000',
      align: 'center',
      valign: 'top',
      alphaPct,
      // Form 27 text panel (`1_26.bin` reg 4, `(0,-38,960,66)` 0x44-anchored):
      // the glyph box starts 5px above the panel, so the panel clip crops it.
      clipRect: { x: 0, y: (H >> 1) - 38, w: W, h: 66 },
    });
  }
  return painted;
}

function smallGoalFirstFinite(values) {
  for (const value of values) {
    if (Number.isFinite(value)) return value;
  }
  return null;
}

function smallGoalTextWidth(view, toast, text) {
  const direct = smallGoalFirstFinite([
    toast.textW, toast.textWidth, toast.labelW, toast.measuredW, toast.measureW,
  ]);
  if (direct !== null) return Math.max(0, Math.trunc(direct));
  const measure = typeof view?.measure === 'function' ? view.measure
    : (typeof view?.measureBytes === 'function' ? view.measureBytes : null);
  if (measure) {
    try {
      const bytes = text instanceof Uint8Array ? text : UTF8_ENCODER.encode(String(text));
      const measured = Number(measure(bytes, 0, bytes.length));
      if (Number.isFinite(measured)) return Math.max(0, Math.round(measured));
    } catch { /* expected: an unset measurer falls back to the Slot 1 metric */ }
  }
  let width = 0;
  for (const ch of Array.from(String(text))) {
    width += ch.codePointAt(0) > 0x7f ? 20 : 10;
  }
  return width;
}

function smallGoalSource(view) {
  if (Array.isArray(view)) return view;
  if (!view || typeof view !== 'object') return [];
  if (Array.isArray(view.smallGoals)) return view.smallGoals;
  if (view.smallGoals && typeof view.smallGoals === 'object') return [view.smallGoals];
  if (view.smallGoal && typeof view.smallGoal === 'object') return [view.smallGoal];
  return [];
}

function smallGoalTextOf(toast) {
  const text = toast.text ?? toast.label ?? toast.name ?? toast.title ?? '';
  return String(text);
}

function smallGoalActive(toast) {
  if (!toast || typeof toast !== 'object') return false;
  if (toast.active === false || toast.shown === false || toast.visible === false) return false;
  if (toast.kind === 'big') return false;
  return smallGoalTextOf(toast).length > 0;
}

function smallGoalStateFlags(toast) {
  const state = toast.state ?? toast.status ?? toast.phase ?? toast.mode;
  const stateName = typeof state === 'string' ? state.toLowerCase() : '';
  const checked = toast.checked === true || toast.done === true || toast.completed === true
    || toast.achieved === true || toast.isChecked === true || toast.check === true
    || ['checked', 'done', 'complete', 'completed', 'achieved'].includes(stateName)
    || toast.kind === 'checked' || toast.kind === 'done';
  const counter = toast.counter === true || toast.isCounter === true || toast.counting === true
    || toast.timer === true || ['counter', 'count', 'counting', 'timer', 'timed'].includes(stateName)
    || toast.kind === 'counter';
  return { checked, counter };
}

function smallGoalAlphaPct(toast) {
  const raw = toast.alphaPct ?? toast.alpha;
  if (!Number.isFinite(raw)) return 100;
  if (raw > 0 && raw <= 1) return clampPercentRoP5(raw * 100);
  return clampPercentRoP5(raw);
}

function smallGoalCheckboxDataIdx(toast, flags) {
  const direct = smallGoalFirstFinite([
    toast.checkboxDataIdx, toast.checkDataIdx, toast.stateDataIdx,
    toast.checkbox?.dataIdx, toast.sprite?.dataIdx,
  ]);
  if (direct !== null) return Math.trunc(direct);
  if (flags.checked) return 8;
  if (flags.counter) return 15;
  return 6;
}

function smallGoalGeometry(view, toast, text) {
  const rect = toast.rect && typeof toast.rect === 'object' ? toast.rect
    : (toast.box && typeof toast.box === 'object' ? toast.box : null);
  const x = Math.trunc(smallGoalFirstFinite([toast.x, rect?.x, 0]));
  const y = Math.trunc(smallGoalFirstFinite([toast.y, rect?.y, 0]));
  let boxW = smallGoalFirstFinite([toast.boxW, toast.boxWidth, toast.w, toast.width, rect?.w]);
  let textW = smallGoalFirstFinite([toast.textW, toast.textWidth, toast.labelW, toast.measuredW]);
  if (textW === null) {
    if (boxW !== null) textW = Math.max(0, Math.trunc(boxW) - 41);
    else textW = smallGoalTextWidth(view, toast, text);
  }
  if (boxW === null) boxW = Math.max(0, Math.trunc(textW) + 41);
  return {
    x,
    y,
    boxW: Math.max(0, Math.trunc(boxW)),
    textW: Math.max(0, Math.trunc(textW)),
  };
}

function smallGoalTickAndCut(view, toast, dataIdx) {
  const tickRaw = smallGoalFirstFinite([toast.tick, view.tick, view.phase, 0]);
  const tick = Math.max(0, Math.trunc(tickRaw));
  let cutIdx = 0;
  if (Number.isInteger(toast.cutIdx)) cutIdx = Math.max(0, toast.cutIdx);
  else if (dataIdx === 8) cutIdx = tick % 10;
  return { tick, cutIdx };
}

/**
 * Form-27 small-goal toast plan (`DrawSmallGoal @0x14fba9`): black 34px strip,
 * Slot 1 white/black-outline label at (+10,+5), and the `SET_10` checkbox at
 * `x + textW + 10, y + 3` (6 active / 15 counter / 8 checked animation).
 */
export function planSmallGoalOps(view) {
  const source = smallGoalSource(view);
  const ctxView = Array.isArray(view) || !view || typeof view !== 'object' ? {} : view;
  const ops = [];
  for (const toast of source) {
    if (!smallGoalActive(toast)) continue;
    const text = smallGoalTextOf(toast);
    const geom = smallGoalGeometry(ctxView, toast, text);
    const alphaPct = smallGoalAlphaPct(toast);
    const flags = smallGoalStateFlags(toast);
    const dataIdx = smallGoalCheckboxDataIdx(toast, flags);
    const { tick, cutIdx } = smallGoalTickAndCut(ctxView, toast, dataIdx);
    const cbX = geom.x + geom.textW + 10;
    const cbY = geom.y + 3;
    const box = { x: geom.x, y: geom.y, w: geom.boxW, h: 34 };
    const sprite = { setNo: 10, dataIdx, cutIdx, tick };
    ops.push({
      stage: 'uiOverlay',
      kind: 'small-goal',
      role: 'small-goal',
      x: geom.x,
      y: geom.y,
      w: geom.boxW,
      h: 34,
      box,
      rect: box,
      el: { box, color: 0xff000000, alpha: alphaPct / 100 },
      alphaPct,
      alpha: alphaPct / 100,
      text,
      textW: geom.textW,
      textX: geom.x + 10,
      textY: geom.y + 5,
      textRect: { x: geom.x + 10, y: geom.y + 5, w: Math.max(1, geom.textW), h: 23 },
      textBox: { x: geom.x + 10, y: geom.y + 5, w: Math.max(1, geom.textW), h: 23 },
      fill: '#ffffff',
      outline: '#000000',
      fontSlot: 1,
      fontSize: 20,
      checkbox: { setNo: 10, dataIdx, cutIdx, tick, x: cbX, y: cbY },
      checkboxX: cbX,
      checkboxY: cbY,
      checkboxDataIdx: dataIdx,
      sprite,
      tick,
      cutIdx,
      state: toast.state ?? toast.status ?? null,
      checked: flags.checked,
      counter: flags.counter,
    });
  }
  return ops;
}

function resolveSmallGoalRect(op) {
  if (op.rect) return op.rect;
  if (op.box) return op.box;
  if (op.el?.box) return op.el.box;
  return { x: op.x ?? 0, y: op.y ?? 0, w: op.w ?? 0, h: 34 };
}

function smallGoalAlpha01Of(op) {
  const pct = Number.isFinite(op.alphaPct) ? op.alphaPct : (Number.isFinite(op.alpha) ? op.alpha * 100 : 100);
  return Math.max(0, Math.min(1, pct / 100));
}

function paintSmallGoalRect(ctx2d, rect, alpha01) {
  if (typeof ctx2d.fillRect !== 'function') return 0;
  const prevAlpha = ctx2d.globalAlpha;
  try {
    ctx2d.globalAlpha = alpha01;
    ctx2d.fillStyle = '#000000';
    ctx2d.fillRect(rect.x, rect.y, rect.w, rect.h);
  } finally {
    ctx2d.globalAlpha = prevAlpha;
  }
  return 1;
}

function smallGoalTextRectOf(op, rect) {
  if (op.textRect) return op.textRect;
  const w = op.textW ?? Math.max(0, rect.w - 41);
  return { x: rect.x + 10, y: rect.y + 5, w: Math.max(1, w), h: 23 };
}

function paintSmallGoalText(ctx2d, op, rect, alpha01) {
  if (op.text == null || String(op.text).length === 0) return 0;
  if (typeof ctx2d.fillText !== 'function') return 0;
  const textRect = smallGoalTextRectOf(op, rect);
  const lines = paintRop5TextBlock(ctx2d, {
    text: String(op.text),
    font: ROP5_FONT_SLOTS.slot1,
    x: textRect.x,
    y: textRect.y,
    w: Math.max(1, textRect.w),
    h: textRect.h ?? 23,
    align: 'left',
    valign: 'top',
    fill: op.fill ?? '#ffffff',
    outline: typeof ctx2d.strokeText === 'function' ? (op.outline ?? '#000000') : null,
    strokeWidth: 2,
    alpha: alpha01,
    clip: false,
    wrap: false,
  });
  return lines > 0 ? 1 : 0;
}

function smallGoalCheckboxOf(op, rect) {
  if (op.checkbox) return op.checkbox;
  const w = op.textW ?? Math.max(0, rect.w - 41);
  return {
    x: op.checkboxX ?? rect.x + w + 10,
    y: op.checkboxY ?? rect.y + 3,
    sprite: op.sprite,
  };
}

function smallGoalCheckboxSprite(cb, op) {
  if (cb.sprite) return cb.sprite;
  if (op.sprite) return op.sprite;
  if (Number.isInteger(cb.setNo)) {
    return {
      setNo: cb.setNo,
      dataIdx: cb.dataIdx ?? op.checkboxDataIdx ?? 6,
      cutIdx: cb.cutIdx ?? op.cutIdx ?? 0,
      tick: cb.tick ?? op.tick ?? 0,
    };
  }
  return null;
}

function paintSmallGoalCheckbox(ctx2d, op, rect, assets) {
  const cb = smallGoalCheckboxOf(op, rect);
  const sprite = smallGoalCheckboxSprite(cb, op);
  if (sprite?.setNo == null) return 0;
  if (!assets || typeof assets.spriteSet !== 'function') return 0;
  try {
    return paintSpriteOp(ctx2d, {
      x: cb.x ?? op.checkboxX ?? 0,
      y: cb.y ?? op.checkboxY ?? 0,
      sprite,
    }, assets);
  } catch {
    return 0;
  }
}

export function paintSmallGoalOp(ctx2d, op, assets) {
  if (!ctx2d || !op) return 0;
  const rect = resolveSmallGoalRect(op);
  const alpha01 = smallGoalAlpha01Of(op);
  let painted = paintSmallGoalRect(ctx2d, rect, alpha01);
  painted += paintSmallGoalText(ctx2d, op, rect, alpha01);
  painted += paintSmallGoalCheckbox(ctx2d, op, rect, assets);
  return painted;
}

const SLM_PASSTHROUGH_KINDS = new Set([
  'observe-hotspot', 'tutorial-icon', 'camera-spotlight', 'spotlight', 'bgeffect-cover',
]);

function sceneObserveSpriteState(view) {
  const base = view.observeSprite ?? null;
  const rawTick = Number.isFinite(view.phase) ? view.phase
    : (Number.isFinite(view.tick) ? view.tick : 0);
  const tick = Math.max(0, Math.trunc(rawTick));
  const cutCountRaw = base?.cutCount ?? view.observeCutCount;
  const cutCount = Number.isFinite(cutCountRaw) && cutCountRaw > 0 ? Math.trunc(cutCountRaw) : 127;
  const explicitCut = view.observeCutIdx;
  const baseCut = Number.isFinite(explicitCut)
    ? Math.trunc(explicitCut)
    : (Number.isFinite(base?.cutIdx) ? Math.trunc(base.cutIdx) : 0);
  const rawCut = Number.isFinite(explicitCut) ? baseCut : baseCut + tick;
  const cutIdx = Math.max(0, Math.min(cutCount - 1, rawCut));
  const observeDone = cutIdx >= Math.max(0, cutCount - 2);
  const sprite = {
    ...(base ?? {}),
    setNo: base?.setNo ?? view.observeSetNo ?? 919,
    dataIdx: base?.dataIdx ?? 8,
    cutIdx,
    tick,
  };
  return { tick, cutIdx, observeDone, sprite };
}

function pushObserveSceneOps(ops, st, view) {
  if (!view.observeActive) return;
  if ((view.fx ?? []).some((f) => f.kind === 'observe-hotspot')) return;
  const state = sceneObserveSpriteState(view);
  for (const el of view.field?.elements ?? []) {
    if (SLM_PASSTHROUGH_KINDS.has(el.kind)) continue;
    if (el.action === 0 || el.observable === false || el.visible === false) continue;
    const box = el.box ?? {
      x: el.screenX ?? el.x ?? 0, y: el.screenY ?? el.y ?? 0, w: el.w ?? 64, h: el.h ?? 64,
    };
    const isTrigger = el.kind === 'trigger' || el.type === 5;
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    ops.push({
      stage: st.stage,
      addr: st.addr,
      kind: 'observe-hotspot',
      x: isTrigger ? cx : box.x,
      y: isTrigger ? cy : box.y,
      w: box.w,
      h: box.h,
      box,
      cx,
      cy,
      tick: state.tick,
      phase: state.tick,
      cutIdx: state.cutIdx,
      observeDone: state.observeDone,
      uid: el.uid ?? null,
      elemIndex: el.index ?? el.elemIndex ?? null,
      sprite: el.observeSprite ?? state.sprite,
    });
  }
}

function pushFieldElementsOps(ops, st, elements) {
  for (const el of elements ?? []) {
    if (el.kind === 'sprite') {
      const sprite = el.sprite ?? { setNo: el.setNo, dataIdx: el.dataIdx ?? 0, cutIdx: 0, tick: 0 };
      const alpha = el.alpha ?? sprite.alpha;
      ops.push({
        stage: st.stage,
        addr: st.addr,
        kind: 'sprite',
        x: el.screenX ?? 0,
        y: el.screenY ?? 0,
        ...(alpha !== undefined ? { alpha } : {}),
        ...(el.zoomPct != null ? { zoomPct: el.zoomPct } : {}),
        sprite,
      });
    } else if (el.kind === 'bgeffect-rect' || SLM_PASSTHROUGH_KINDS.has(el.kind)) {
      ops.push({ stage: st.stage, addr: st.addr, ...el });
    } else {
      ops.push({
        stage: st.stage,
        addr: st.addr,
        kind: el.kind === 'rect' ? 'rect' : 'blit',
        el,
        ...(el.ring ? { ring: el.ring } : {}),
      });
    }
  }
}

function subFieldElements(view) {
  const src = view.subField ?? view.subfield ?? view.field?.subField ?? view.field?.subfield;
  if (Array.isArray(src)) return src;
  if (Array.isArray(src?.elements)) return src.elements;
  const direct = view.subFieldElements ?? view.field?.subElements ?? view.field?.subfieldElements;
  return Array.isArray(direct) ? direct : [];
}

const SLM_BG_FX_STAGES = Object.freeze([
  'slmField', 'slmSubField', 'slmFire', 'slmVignette', 'slmBg',
]);

function slmEffectEntry(view, key) {
  const sfx = view.screenfx ?? view.screenFx ?? {};
  const direct = key === 'fire' ? view.slmFire ?? view.fire : view.slmVignette ?? view.vignette;
  const entry = sfx[key] ?? direct;
  if (!entry || entry === false || entry.active === false) return null;
  return entry === true ? {} : entry;
}

function pushSlmEffectSprite(ops, st, view, key, spec) {
  const entry = slmEffectEntry(view, key);
  if (!entry) return;
  ops.push({
    stage: st.stage,
    addr: st.addr,
    kind: 'sprite',
    x: spec.x,
    y: spec.y,
    sprite: {
      setNo: entry.setNo ?? spec.setNo,
      dataIdx: entry.dataIdx ?? spec.dataIdx,
      cutIdx: entry.cutIdx ?? 0,
      tick: entry.tick ?? 0,
    },
  });
}

/** SLM field effects (Fire `1035:0` + Vignette `775:0`) in the field layer. */
function pushSlmFieldFxOnly(ops, st, view) {
  pushSlmEffectSprite(ops, st, view, 'fire', { setNo: 1035, dataIdx: 0, x: view.viewW >> 1, y: 0 });
  pushSlmEffectSprite(ops, st, view, 'vignette', {
    setNo: 775, dataIdx: 0, x: view.viewW >> 1, y: view.viewH >> 1,
  });
}

function stageSlmBg(scene, st) {
  const view = scene.view;
  pushFieldElementsOps(scene.ops, st, view.field?.elements ?? []);
  pushObserveSceneOps(scene.ops, st, view);
  pushFieldElementsOps(scene.ops, st, subFieldElements(view));
  pushSlmFieldFxOnly(scene.ops, st, view);
  for (const fxStage of SLM_BG_FX_STAGES) {
    const list = scene.fxByStage?.get(fxStage);
    if (!list) continue;
    for (const fx of list) {
      if (fx.external === true) continue;
      scene.ops.push({ ...fx, stage: st.stage, addr: st.addr });
    }
  }
  if (!scene.hasStageFx('slmBg') && view.bgeffect) {
    for (const bgOp of planRoP5BgEffectOps(view.bgeffect, view.viewW, view.viewH, view.tables)) {
      scene.ops.push({ ...bgOp, stage: st.stage, addr: st.addr });
    }
  }
}

function focusLineSpec(fl) {
  if (!fl || fl.active === false) return null;
  if (fl.horizontal) return [276, 0];
  const size = Math.max(0, Math.min(2, (fl.size ?? 0) | 0));
  const lineType = Math.max(0, Math.min(2, (fl.lineType ?? fl.type ?? 0) | 0));
  return FOCUS_LINE_SPRITES[size * 3 + lineType] ?? [209, 0];
}

function pushScreenFxSprites(ops, st, sfx, cx, cy) {
  // MgrDraw slot order: OldFilm (type 5) draws before FocusLine (6/7).
  const entry = sfx.oldFilm;
  if (entry && entry.active !== false) {
    ops.push({
      stage: st.stage,
      addr: st.addr,
      kind: 'sprite',
      x: cx,
      y: cy,
      sprite: {
        setNo: entry.setNo ?? 200,
        dataIdx: oldFilmDataIdx(entry),
        cutIdx: entry.cutIdx ?? 0,
        tick: entry.tick ?? 0,
      },
    });
  }
  const flSpec = focusLineSpec(sfx.focusLine);
  if (flSpec) {
    ops.push({
      stage: st.stage,
      addr: st.addr,
      kind: 'sprite',
      x: cx,
      y: cy,
      sprite: { setNo: flSpec[0], dataIdx: flSpec[1], cutIdx: sfx.focusLine.cutIdx ?? 0, tick: sfx.focusLine.tick ?? 0 },
    });
  }
}

function oldFilmDataIdx(entry) {
  const state = String(entry?.state ?? entry?.phase ?? 'hold').toLowerCase();
  if (state === 'in' || state === 'appear' || state === 'show') return 1;
  if (state === 'out' || state === 'close' || state === 'hide') return 2;
  return 0;
}

function pushScreenFxOps(ops, st, view, pushStageFx) {
  const sfx = view.screenfx ?? view.screenFx;
  if (sfx) {
    const cx = view.viewW >> 1;
    const cy = view.viewH >> 1;
    // GameScreenEffectMgr::Draw order (native staging trace): the Frame
    // letterbox bars (and the other full-screen overlays) paint BEFORE the
    // OldFilm sprite, which is drawn last. Caller screenfx-stage fx ops
    // ride after the built-in overlays/sprites for the same reason.
    for (const [key, mode] of SCREENFX_OVERLAY_KINDS) {
      const entry = sfx[key];
      if (entry && entry.active !== false) {
        ops.push({ stage: st.stage, addr: st.addr, kind: 'screenfx-overlay', mode, fx: entry });
      }
    }
    pushScreenFxSprites(ops, st, sfx, cx, cy);
  }
  pushStageFx(st.stage, st.addr);
}

function pushCursorMotOps(ops, st, view, pushStageFx, hasStageFx) {
  pushStageFx(st.stage, st.addr);
  const cur = view.cursor;
  if (!cur || cur.visible === false || hasStageFx(st.stage)) return;
  if (cur.sprite) {
    ops.push({ stage: st.stage, addr: st.addr, kind: 'sprite', x: cur.x ?? 0, y: cur.y ?? 0, sprite: cur.sprite });
  } else if (Number.isInteger(cur.mode) && cur.mode >= 0) {
    for (const cOp of planRoP5Cursor(cur, cur.opts ?? {})) {
      ops.push({ ...cOp, stage: st.stage, addr: st.addr });
    }
  }
}

function pushUiOverlayOps(ops, st, view, uiSize, pushStageFx) {
  for (const chrome of view.talkChrome ?? []) {
    ops.push({ stage: st.stage, addr: st.addr, ...chrome });
  }
  if (view.print) {
    const box = view.print.box ?? printTextBox(view.print.form, view.print.form === 'S' ? uiSize : undefined);
    ops.push({ stage: st.stage, addr: st.addr, kind: 'print', box, print: view.print });
  }
  for (const nm of view.names ?? []) {
    ops.push({ stage: st.stage, addr: st.addr, kind: 'name', name: nm, uiSize });
  }
  if (view.choice) {
    ops.push({ stage: st.stage, addr: st.addr, kind: 'choice', choice: view.choice });
  }
  if (view.timeup && view.timeup.shown) {
    ops.push({ stage: st.stage, addr: st.addr, kind: 'timeup', timeup: view.timeup });
  }
  if (view.marker && view.marker.sprite) {
    const pose = markerPoseRoP5(view.marker.endX, view.marker.height);
    ops.push({ stage: st.stage, addr: st.addr, kind: 'marker', x: pose.x, y: pose.y, sprite: view.marker.sprite });
  }
  pushMonoOps(ops, st, view);
  pushMapNameOps(ops, st, view);
  for (const sg of planSmallGoalOps(view)) ops.push({ ...sg, stage: st.stage, addr: st.addr });
  pushStageFx(st.stage, st.addr);
}

function isSpotlightOpKind(kind) {
  return kind === 'camera-spotlight' || SPOTLIGHT_OP_KINDS.has(kind);
}

function pushCameraSpotlightOps(ops, st, view) {
  let pushedFx = false;
  for (const fx of view.fx ?? []) {
    if (!fx || fx.external === true || !isSpotlightOpKind(fx.kind)) continue;
    if (fx.stage !== st.stage) continue;
    ops.push({ ...fx, stage: st.stage, addr: st.addr });
    pushedFx = true;
  }
  if (pushedFx) return;
  const spotState = view.cameraSpotlight ?? view.spotlight ?? null;
  if (!spotState) return;
  const spot = planRoP5CameraSpotlight(spotState, view.viewW, view.viewH, view.camera ?? null);
  if (spot) ops.push({ ...spot, stage: st.stage, addr: st.addr });
}

function pushTutorialSceneOp(ops, st, view) {
  if (!view.tutorial) return;
  if ((view.fx ?? []).some((f) => f.kind === 'tutorial-icon')) return;
  const tutOp = planRoP5TutorialIcon(view.tutorial, {
    objects: view.objects ?? view.field?.elements ?? [],
    camera: view.camera ?? null,
    tick: view.phase ?? view.tick ?? 0,
  });
  if (tutOp) ops.push({ stage: st.stage, addr: st.addr, ...tutOp });
}

function scenePlanZoomFields(view) {
  let zoomPct = null;
  if (Number.isFinite(view.zoomPct)) zoomPct = view.zoomPct;
  else if (Number.isFinite(view.camera?.zoomPct)) zoomPct = view.camera.zoomPct;
  if (zoomPct == null || zoomPct === 100) return {};
  const fields = { zoomPct };
  if (view.zoomApplied === true) fields.zoomApplied = true;
  return fields;
}

function buildFxByStage(fxList) {
  if (!fxList || fxList.length === 0) return null;
  const byStage = new Map();
  for (let i = 0; i < fxList.length; i += 1) {
    const fx = fxList[i];
    // FormTree sprite ops carry the `uiForm` stage; in a composed scene
    // they are HUD/form overlay ops, so they land on `uiOverlay`
    // (between `slmBg` and the deferred `screenfx` pass) instead of
    // dropping out of the plan entirely.
    const stage = fx?.stage === 'uiForm' ? 'uiOverlay' : fx?.stage;
    let bucket = byStage.get(stage);
    if (!bucket) {
      bucket = [];
      byStage.set(stage, bucket);
    }
    bucket.push(fx);
  }
  return byStage;
}

function sceneStageGate(view, name) {
  if (name === 'state1') return view.state1 === true;
  if (name === 'slm') return view.slm === true;
  if (name === 'fight') return view.fight === true && view.state1 === true;
  return true;
}

function stageClear(scene, st) {
  if (scene.view.clear) scene.ops.push({ stage: st.stage, addr: st.addr, kind: 'clear', color: scene.view.clear.color });
}

function stageFlashlight(scene, st) {
  const view = scene.view;
  const mask = view.flashlight ? planRoP5FlashLight(view.flashlight, view.viewW, view.viewH) : null;
  if (mask) scene.ops.push({ stage: st.stage, addr: st.addr, ...mask });
  pushCameraSpotlightOps(scene.ops, st, view);
  scene.pushStageFx(st.stage, st.addr);
}

function inquiryAlphaAmount(value) {
  const obj = value && typeof value === 'object' ? value : null;
  const el = obj?.el && typeof obj.el === 'object' ? obj.el : null;
  const pct = Number(obj?.alphaPct ?? el?.alphaPct);
  if (Number.isFinite(pct)) return Math.max(0, Math.min(1, pct / 100));
  const raw = Number(obj ? (obj.alpha ?? el?.alpha) : value);
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return raw > 1 ? Math.max(0, Math.min(1, raw / 100)) : Math.min(1, raw);
}

const ROP5_INQUIRY_ALPHA_COLOR = 0xff271748;

function inquiryAlphaColor(value) {
  return Number.isInteger(value) ? value >>> 0 : ROP5_INQUIRY_ALPHA_COLOR;
}

function normalizeInquiryAlphaFx(fx, view) {
  const alpha = inquiryAlphaAmount(fx);
  if (!(alpha > 0)) return null;
  const color = inquiryAlphaColor(fx?.el?.color ?? fx?.color);
  return {
    ...fx,
    kind: 'rect',
    el: {
      box: { x: 0, y: 0, w: view.viewW, h: view.viewH },
      color,
      alpha,
    },
  };
}

function stageInquiryAlpha(scene, st) {
  scene.pushStageFx(st.stage, st.addr);
  const view = scene.view;
  const existing = (view.fx ?? []).some((f) => f && f.stage === st.stage && f.external !== true);
  const source = view.inquiryAlpha ?? view.inquiryFlash ?? null;
  const alpha = inquiryAlphaAmount(source);
  if (existing || !(alpha > 0)) return;
  const color = inquiryAlphaColor(source?.color);
  scene.ops.push({
    stage: st.stage,
    addr: st.addr,
    kind: 'rect',
    el: { box: { x: 0, y: 0, w: view.viewW, h: view.viewH }, color, alpha },
  });
}

function stageChars(scene, st) {
  const view = scene.view;
  const chars = view.chars ?? [];
  for (let i = 0; i < ROP5_CHAR_SLOTS; i += 1) {
    const c = chars[i];
    if (!c) continue;
    const pos = charSlotXY(i, view.viewW, view.viewH, { slot: { a1: c.a1, tick: c.tick, action: c.action }, shake: c.shake });
    scene.ops.push({ stage: st.stage, addr: st.addr, kind: 'char', slot: i, x: pos.x, y: pos.y, sprite: c });
  }
}

// Two independent fade layers (`GetFadeValueAddress` @0x13fcec): 'fade0' draws
// layer 0 (op165/166/167), 'fade1' layer 1 (op168/169) — they sandwich the
// event render, so one view.fade must NOT paint on both passes (P5-CB).
function stageFade(scene, st) {
  const view = scene.view;
  const src = st.stage === 'fade0' ? view.fade0 : view.fade1;
  const layer = fadeLayerOp(src, view.viewW, view.viewH);
  if (layer) scene.ops.push({ stage: st.stage, addr: st.addr, ...layer });
  scene.pushStageFx(st.stage, st.addr);
}

function stageCutin(scene, st) {
  const view = scene.view;
  for (const op of view.cutin ? planRoP5CutIn(view.cutin, view.viewW, view.viewH, view.patchPolicy ?? null) : []) {
    scene.ops.push({ stage: st.stage, addr: st.addr, ...op });
  }
  scene.pushStageFx(st.stage, st.addr);
}

function stageCloseup(scene, st) {
  const view = scene.view;
  for (const op of view.closeup ? planRoP5Closeup(view.closeup, view.viewW, view.viewH) : []) {
    scene.ops.push({ stage: st.stage, addr: st.addr, ...op });
  }
  scene.pushStageFx(st.stage, st.addr);
}

function stageFxOnly(scene, st) {
  scene.pushStageFx(st.stage, st.addr);
}

function stageTutorial(scene, st) {
  pushTutorialSceneOp(scene.ops, st, scene.view);
  scene.pushStageFx(st.stage, st.addr);
}

// [p5-S03] P5-C20: DrawTimer(1) @0x1511cc — view.timer publishes the motion
// sprite + mm:ss:cc digit clips (both native call sites paint this one plan).
function stageTimer(scene, st) {
  const view = scene.view;
  if (view.timer) {
    for (const fx of planRoP5TimerFx(view.timer.main, view.timer.art, view.viewW, view.timer.tick ?? 0)) {
      scene.ops.push({ stage: st.stage, addr: st.addr, ...fx });
    }
  }
  // The choice timer is owned by the choice chrome ops (uiOverlay stage,
  // after the question TalkBox) — drawing it here too would duplicate it.
  scene.pushStageFx(st.stage, st.addr);
}

function stageStaff(scene, st) {
  const view = scene.view;
  if (view.staff) {
    for (const op of planRoP5Staff(view.staff, view.viewW, view.viewH).ops) {
      scene.ops.push({ stage: st.stage, addr: st.addr, ...op });
    }
  }
  scene.pushStageFx(st.stage, st.addr);
}

const SCENE_STAGE_HANDLERS = {
  clear: stageClear,
  slmBg: stageSlmBg,
  flashlight: stageFlashlight,
  chars: stageChars,
  fade0: stageFade,
  fade1: stageFade,
  inquiryAlpha: stageInquiryAlpha,
  closeup: stageCloseup,
  dead: stageFxOnly,
  fight: stageFxOnly,
  cutin: stageCutin,
  effsprite: stageFxOnly,
  tutorial: stageTutorial,
  staff: stageStaff,
  fixedEff: stageFxOnly,
  clue: stageFxOnly,
  qte: stageFxOnly,
  scratch: stageFxOnly,
  screenfx: (scene, st) => pushScreenFxOps(scene.ops, st, scene.view, scene.pushStageFx),
  slmDoor: stageFxOnly,
  cursorMot: (scene, st) => pushCursorMotOps(scene.ops, st, scene.view, scene.pushStageFx, scene.hasStageFx),
  autoMark: stageFxOnly,
  voiceMark: stageFxOnly,
  timer: stageTimer,
  uiOverlay: (scene, st) => pushUiOverlayOps(scene.ops, st, scene.view, scene.uiSize, scene.pushStageFx),
};

export function planRoP5Scene(view) {
  need(view && Number.isFinite(view.viewW) && Number.isFinite(view.viewH), 'scene/view', 'viewW/viewH');
  const uiSize = isRoP5SmallUi(view.viewW, view.viewH) ? 'small' : 'big';
  const ops = [];
  const fxByStage = buildFxByStage(view.fx);
  const hasStageFx = (stage) => (fxByStage?.get(stage)?.length ?? 0) > 0;
  const pushStageFx = (stage, addr) => {
    const list = fxByStage?.get(stage);
    if (!list) return;
    // QTE draw records for an expired element carry offscreen origins;
    // the native Draw paints nothing for them (no dim, no sprite).
    if (stage === 'qte') {
      const sprites = list.filter((fx) => fx?.kind === 'sprite');
      const offscreen = (fx) => Number.isFinite(fx?.x) && Number.isFinite(fx?.y)
        && (fx.x >= view.viewW || fx.y >= view.viewH);
      if (sprites.length > 0 && sprites.every(offscreen)) return;
    }
    for (let i = 0; i < list.length; i += 1) {
      let fx = list[i];
      if (fx.external === true) continue;
      if (stage === 'qte' && fx.kind === 'sprite'
        && Number.isFinite(fx.x) && Number.isFinite(fx.y)
        && (fx.x >= view.viewW || fx.y >= view.viewH)) continue;
      if (fx.role === 'chapter-clear-direction' && (view.routerOpen === true || view.chapterClearExternal === true)) continue;
      if (stage === 'flashlight' && isSpotlightOpKind(fx.kind)) continue;
      if (stage === 'inquiryAlpha') {
        fx = normalizeInquiryAlphaFx(fx, view);
        if (!fx) continue;
      }
      // Canonical stage label wins over the caller's fx stage (e.g.
      // `uiForm` ops bucketed onto `uiOverlay` above).
      ops.push({ ...fx, stage, addr });
    }
  };
  const scene = { ops, view, pushStageFx, hasStageFx, fxByStage, uiSize };
  const cutsceneBgOps = view.slm !== true && view.bgeffect
    ? planRoP5BgEffectOps(view.bgeffect, view.viewW, view.viewH, view.tables)
      .map((bgOp) => ({ ...bgOp, stage: 'slmBg', addr: 0x15163a }))
    : [];
  let screenFxStage = null;
  for (const st of ROP5_SCENE_STAGES) {
    if (st.stage === 'fade0' && cutsceneBgOps.length > 0) ops.push(...cutsceneBgOps);
    if (st.gate && !sceneStageGate(view, st.gate)) {
      // SLM fire/vignette are field-layer effects: even without a live SLM
      // stage they still paint in the field position (before fx/uiForm).
      if (st.stage === 'slmBg') pushSlmFieldFxOnly(ops, st, view);
      continue;
    }
    // GameScreenEffectMgr::Draw runs after the Form-1 UI pass
    // (cSlmEngineController::Draw -> cflUi::Draw -> GameScreenEffectMgr::Draw):
    // defer the screenfx stage until after the uiOverlay (HUD fx) pass.
    if (st.stage === 'screenfx') {
      screenFxStage = st;
      continue;
    }
    const handler = SCENE_STAGE_HANDLERS[st.stage];
    if (!handler) fail('scene/stage', `unplanned stage ${st.stage}`);
    handler(scene, st);
  }
  if (screenFxStage) {
    const handler = SCENE_STAGE_HANDLERS[screenFxStage.stage];
    if (!handler) fail('scene/stage', `unplanned stage ${screenFxStage.stage}`);
    handler(scene, screenFxStage);
  }
  return { ops, uiSize, viewW: view.viewW, viewH: view.viewH, ...scenePlanZoomFields(view) };
}

// ---------------------------------------------------------------------------
// scene paint (pure: no anim ticks; the driver ticks after paint, §contract)
// ---------------------------------------------------------------------------

function css(argb) {
  const r = (argb >>> 16) & 0xff;
  const g = (argb >>> 8) & 0xff;
  const b = argb & 0xff;
  const hex = (v) => v.toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

function paintRectEl(ctx, el) {
  const prev = ctx.globalAlpha;
  try {
    if (el.alpha !== undefined) ctx.globalAlpha = el.alpha;
    ctx.fillStyle = css(el.color);
    ctx.fillRect(el.box.x, el.box.y, el.box.w, el.box.h);
  } finally {
    ctx.globalAlpha = prev;
  }
}

/**
 * Outline for a `kind: 'rect'` op carrying a `ring` (the TalkS held-control
 * highlight emitted by `rop5TalkPressOp`): tint + unmistakable outline while
 * 자동/지난글/건너뛰기 stay pressed.
 */
function paintRectRing(ctx, ring) {
  if (!ring?.box || ring.color === undefined || typeof ctx.strokeRect !== 'function') return 0;
  const canSave = typeof ctx.save === 'function' && typeof ctx.restore === 'function';
  const prev = { alpha: ctx.globalAlpha, stroke: ctx.strokeStyle, width: ctx.lineWidth };
  if (canSave) ctx.save();
  try {
    if (ring.alpha !== undefined) ctx.globalAlpha = ring.alpha;
    ctx.strokeStyle = css(ring.color);
    ctx.lineWidth = Number.isFinite(ring.lineWidth) ? ring.lineWidth : 2;
    ctx.strokeRect(ring.box.x, ring.box.y, ring.box.w, ring.box.h);
  } finally {
    if (canSave) {
      ctx.restore();
    } else {
      ctx.globalAlpha = prev.alpha;
      ctx.strokeStyle = prev.stroke;
      ctx.lineWidth = prev.width;
    }
  }
  return 1;
}

/**
 * Set a sprite action (`ChangeAction` @0x1814ac + `SetActionIndex`
 * @0x1928d8): valid (0 <= action < dataCount) and changed -> fresh anim
 * at the new dataIdx (cut/tick reset); same action or invalid -> keep.
 * `fresh` builds the zeroed anim (frozen `freshRoP5Anim` shape).
 */
export function setRoP5SpriteAction(anim, action, dataCount, fresh) {
  if (!Number.isInteger(action) || action < 0 || action >= dataCount) return anim;
  if (action === anim.dataIdx) return anim;
  return fresh(action);
}

/**
 * Native draw lists still record alpha-0 sprite parts (the guest issues
 * the blit and early-outs on pixels at `BlitBlendComplex`), but the web
 * part painter skips alpha<=0 parts entirely, so they vanish from the
 * draw list (e.g. the `918:0` choice-chrome ghost parts). Lift them to
 * an epsilon alpha: the blit lands in part order with no visible
 * effect, and the recorded alpha rounds back to 0.
 */
function withVisibleZeroAlphaParts(framePlan) {
  const parts = framePlan?.parts;
  if (!Array.isArray(parts) || !parts.some((p) => p?.fx && !(p.fx.alpha > 0))) return framePlan;
  return {
    ...framePlan,
    parts: parts.map((part) => (
      part?.fx && !(part.fx.alpha > 0)
        ? { ...part, fx: { ...part.fx, alpha: 0.01 } }
        : part
    )),
  };
}

function applyOpAlphaToFrame(framePlan, alphaPct) {
  if (alphaPct == null || alphaPct >= 100 || !framePlan?.parts) return framePlan;
  const pct = Math.max(0, Math.min(100, alphaPct));
  return {
    ...framePlan,
    parts: framePlan.parts.map((part) => ({
      ...part,
      fx: { ...part.fx, alpha: Math.round((part.fx.alpha * pct) / 100) },
    })),
  };
}

function withZoomOrigin(ctx, x, y, scale, paint) {
  if (!Number.isFinite(scale) || scale === 1 || typeof ctx?.translate !== 'function'
    || typeof ctx?.scale !== 'function') return paint();
  const canSave = typeof ctx.save === 'function' && typeof ctx.restore === 'function';
  if (canSave) {
    ctx.save();
    try {
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.translate(-x, -y);
      return paint();
    } finally {
      ctx.restore();
    }
  }
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.translate(-x, -y);
  try {
    return paint();
  } finally {
    ctx.translate(x, y);
    ctx.scale(1 / scale, 1 / scale);
    ctx.translate(-x, -y);
  }
}

function zoomSceneBox(box, scale, cx, cy) {
  if (!box) return box;
  return {
    x: Math.round(cx + (box.x - cx) * scale),
    y: Math.round(cy + (box.y - cy) * scale),
    w: Math.round(box.w * scale),
    h: Math.round(box.h * scale),
  };
}

function zoomSceneOp(op, zoomPct, viewW, viewH) {
  if (op.stage !== 'slmBg' && op.stage !== 'flashlight') return op;
  const scale = zoomPct / 100;
  const cx = viewW / 2;
  const cy = viewH / 2;
  const next = { ...op, zoomPct };
  if (Number.isFinite(next.x)) next.x = Math.round(cx + (next.x - cx) * scale);
  if (Number.isFinite(next.y)) next.y = Math.round(cy + (next.y - cy) * scale);
  if (Number.isFinite(next.cx)) next.cx = Math.round(cx + (next.cx - cx) * scale);
  if (Number.isFinite(next.cy)) next.cy = Math.round(cy + (next.cy - cy) * scale);
  if (Number.isFinite(next.w)) next.w = Math.round(next.w * scale);
  if (Number.isFinite(next.h)) next.h = Math.round(next.h * scale);
  if (Number.isFinite(next.r)) next.r = Math.round(next.r * scale);
  if (Number.isFinite(next.radius)) next.radius = Math.round(next.radius * scale);
  if (Number.isFinite(next.rInner)) next.rInner = Math.round(next.rInner * scale);
  if (next.box) next.box = zoomSceneBox(next.box, scale, cx, cy);
  if (next.el?.box) {
    next.el = { ...next.el, box: zoomSceneBox(next.el.box, scale, cx, cy), zoomPct: next.el.zoomPct ?? zoomPct };
  }
  return next;
}

function applyScenePlanZoom(op, plan) {
  if (!Number.isFinite(plan?.zoomPct) || plan.zoomPct === 100 || plan.zoomApplied === true) return op;
  return zoomSceneOp(op, plan.zoomPct, plan.viewW, plan.viewH);
}

/**
 * An op may carry a clip rect (e.g. the TalkBox bottom clipped cleanly at
 * the surface height so the left bar never bleeds past it); only honour it
 * when the context can actually clip.
 */
function spriteOpClipOf(op, ctx) {
  if (!op.clip) return null;
  for (const method of ['save', 'restore', 'beginPath', 'rect', 'clip']) {
    if (typeof ctx?.[method] !== 'function') return null;
  }
  return op.clip;
}

function paintSpriteOp(ctx, op, assets) {
  const s = op.sprite;
  const parsed = assets.spriteSet(s.setNo);
  // A missing (uncached) set is the engine's silent skip too — `cGameSprite::Draw`
  // @0x192aac early-outs on a NULL set/frame, and an art-gated stage (a field
  // object whose set is not in the host paint cache, or an unmounted cut-in)
  // must never throw out of the frame loop (P5-GB; INVARIANT: nothing reachable
  // throws). Paints 0 parts.
  if (!parsed) return 0;
  // Missing action/cut is the engine's silent skip (`cGameSprite::Draw` @0x192aac
  // early-outs on NULL frame data), never a throw out of the frame loop.
  const data = parsed.spriteDatas?.[s.dataIdx] ?? parsed.datas?.[s.dataIdx];
  if (!data) return 0;
  const cut = data.cuts?.[s.cutIdx];
  if (!cut) return 0;
  // Integer destination origin: half-pixel portrait placement resamples the
  // base face and leaves a darker rectangle where the mouth/eye patch lands.
  const cutPlan = describeRoP5Cut(parsed, { x: Math.round(op.x), y: Math.round(op.y) }, cut, { set: s.setNo, dataUnknown1: data.unknown1 });
  if (!cutPlan || cutPlan.frameIdx < 0) return 0;
  const images = new Map();
  const frame = parsed.frames[cutPlan.frameIdx];
  for (const part of frame?.parts ?? []) {
    if (!images.has(part.image)) {
      const size = assets.imageSize(s.setNo, part.image);
      images.set(part.image, size ?? { w: 0, h: 0 });
    }
  }
  const framePlan = withVisibleZeroAlphaParts(applyOpAlphaToFrame(
    describeRoP5Frame(parsed, cutPlan.frameIdx, {
      mode: 'fx',
      set: s.setNo,
      fx: cutPlan.fx,
      flipXbit: cutPlan.flipXbit,
      images,
      pt: cutPlan.origin,
    }),
    op.alpha ?? s.alpha ?? 100,
  ));
  const paintFrame = () => paintRoP5Frame(ctx, framePlan, {
    image: (i) => assets.spriteImage(s.setNo, i),
  });
  const zoomPct = op.zoomPct ?? s.zoomPct;
  const paintOnce = () => {
    if (Number.isFinite(zoomPct) && zoomPct !== 100) {
      // Field-plan zoom already moved the origin around the viewport centre;
      // scale the art around that origin here.
      return withZoomOrigin(ctx, Math.round(op.x), Math.round(op.y), zoomPct / 100, paintFrame);
    }
    return paintFrame();
  };
  const clip = spriteOpClipOf(op, ctx);
  if (!clip) return paintOnce();
  ctx.save();
  try {
    ctx.beginPath();
    ctx.rect(clip.x, clip.y, clip.w, clip.h);
    ctx.clip();
    return paintOnce();
  } finally {
    ctx.restore();
  }
}

/**
 * Execute a plan on a 2D context (recording-compatible). Pure: resolves
 * the CURRENT cuts/frames and paints them; anim ticks happen outside
 * (the driver calls frozen `describeRoP5NextCut` once per painted frame
 * for every mode-1 sprite — the `Draw` @0x192ae8 contract).
 *
 * `assets` = {
 *   imageAt(setNo, imgNo) -> {drawable, w, h} | null,
 *   spriteSet(setNo) -> parsed sprite set | null,
 *   spriteImage(setNo, imageIdx) -> drawable | null,
 *   imageSize(setNo, imageIdx) -> {w, h} | null,
 *   measure, // (bytes, pos, len) -> px (dialogue layout)
 * }
 * @returns ops painted.
 */
/**
 * Paint one scratch fore (`cMiniGame_Scratch` @0x168670): the fore
 * image (sprite set = cover id, image cut i+2) modulated per pixel by
 * the controller's revealed-alpha grid. Without an offscreen-capable
 * context (recording stubs) this is a silent skip, never a throw.
 */
function scratchBlendPct(op) {
  const raw = Number.isFinite(op.blendPct) ? op.blendPct : op.blend;
  const n = Number.isFinite(raw) ? raw : 0;
  return Math.max(0, Math.min(100, n));
}

function scratchApplyAlphaGrid(px, baseAlpha, opAlpha, total) {
  const len = opAlpha.length < total ? opAlpha.length : total;
  for (let i = 0; i < len; i += 1) {
    px[i * 4 + 3] = Math.min(baseAlpha[i], Math.trunc((baseAlpha[i] * opAlpha[i]) / 255));
  }
  for (let i = len; i < total; i += 1) {
    px[i * 4 + 3] = baseAlpha[i];
  }
}

function scratchTintOffscreen(octx, w, h, blendPct) {
  if (!(blendPct > 0) || typeof octx.fillRect !== 'function') return;
  const canSave = typeof octx.save === 'function' && typeof octx.restore === 'function';
  const prevGco = octx.globalCompositeOperation;
  const prevAlpha = octx.globalAlpha;
  if (canSave) octx.save();
  try {
    octx.globalCompositeOperation = 'source-atop';
    octx.globalAlpha = blendPct / 100;
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, w, h);
  } finally {
    if (canSave) {
      octx.restore();
    } else {
      octx.globalCompositeOperation = prevGco ?? 'source-over';
      octx.globalAlpha = prevAlpha ?? 1;
    }
  }
}

function paintScratchFore(ctx, op, assets) {
  const img = assets.imageAt?.(op.setNo, op.imageIdx) ?? assets.spriteImage?.(op.setNo, op.imageIdx);
  const drawable = img?.drawable ?? img;
  if (!drawable || !op.alpha || typeof OffscreenCanvas === 'undefined') return 0;
  const { w, h } = op.rect;
  if (!Number.isInteger(w) || w <= 0 || !Number.isInteger(h) || h <= 0) return 0;
  const total = w * h;
  const cacheable = typeof drawable === 'object' && drawable !== null;
  let entry = cacheable ? SCRATCH_FORE_CACHE.get(drawable) : null;
  if (!entry || entry.w !== w || entry.h !== h || entry.ctor !== OffscreenCanvas) {
    const off = new OffscreenCanvas(w, h);
    const octx = off.getContext('2d', { willReadFrequently: true });
    octx.drawImage(drawable, 0, 0);
    const data = octx.getImageData(0, 0, w, h);
    const baseAlpha = new Uint8ClampedArray(total);
    const px0 = data.data;
    for (let i = 0; i < total; i += 1) {
      baseAlpha[i] = px0[i * 4 + 3];
    }
    entry = { off, octx, data, baseAlpha, w, h, ctor: OffscreenCanvas };
    if (cacheable) SCRATCH_FORE_CACHE.set(drawable, entry);
  }
  const { off, octx, data, baseAlpha } = entry;
  scratchApplyAlphaGrid(data.data, baseAlpha, op.alpha, total);
  octx.putImageData(data, 0, 0);
  const blendPct = scratchBlendPct(op);
  scratchTintOffscreen(octx, w, h, blendPct);
  ctx.save();
  try {
    // Base fore always draws at full opacity; the blend ramp is a SECOND
    // additive pass, never fading the base art down.
    ctx.globalAlpha = 1;
    ctx.drawImage(off, op.rect.x, op.rect.y);
    if (blendPct > 0) paintScratchBlendPass(ctx, off, op.rect, blendPct);
  } finally {
    ctx.restore();
  }
  return 1;
}

function paintScratchBlendPass(ctx, off, rect, blend) {
  const ramp = Math.max(0, Math.min(1, blend / 100));
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = ramp;
  ctx.drawImage(off, rect.x, rect.y);
}

function paintChoiceOp(ctx, op, plan, assets) {
  const ch = op.choice;
  const rows = Array.isArray(ch.rows) && ch.rows.length
    ? ch.rows
    : placeRoP5ChoiceRows(ch.mode, plan.viewW, plan.viewH);
  for (let i = 0; i < ch.answers.length; i += 1) {
    const row = rows[i];
    const raw = ch.answers[i].text instanceof Uint8Array
      ? ch.answers[i].text
      : UTF8_ENCODER.encode(ch.answers[i].text);
    const layout = layoutRoP5Dialogue(raw, { maxWidth: row.text.w, measure: assets.measure });
    ctx.save();
    try {
      ctx.translate(row.text.x, row.text.y);
      paintRoP5Dialogue(ctx, {
        bytes: raw,
        layout,
        anchor: { x: row.text.w >> 1, y: row.text.h >> 1, align: ROP5_CHOICE_ALIGN },
        font: ch.font,
        style: ch.colors[i],
        measure: assets.measure,
      });
    } finally {
      ctx.restore();
    }
  }
}

// [p5-HB] A missing image is the engine's silent skip; an el {setNo,imgNo,box,fx}
// draws the WHOLE image at the box origin (`DrawImg @0x18161d` native-size shape).
function paintSceneBlitOp(ctx, op, _plan, assets) {
  const img = assets.imageAt(op.el.setNo, op.el.imgNo);
  if (!img) return 0;
  const blit = describeRoP5Blit({
    imgW: img.w,
    imgH: img.h,
    set: op.el.setNo,
    imgNo: op.el.imgNo,
    sx: 0,
    sy: 0,
    sw: img.w,
    sh: img.h,
    dx: op.el.box.x,
    dy: op.el.box.y,
    align: op.el.align ?? 0,
    fx: op.el.fx,
  });
  if (Number.isFinite(op.el.zoomPct) && op.el.zoomPct !== 100) {
    withZoomOrigin(ctx, op.el.box.x, op.el.box.y, op.el.zoomPct / 100,
      () => paintRoP5Blit(ctx, blit, img.drawable));
  } else {
    paintRoP5Blit(ctx, blit, img.drawable);
  }
  return 1;
}

function paintClearOp(ctx, op, plan) {
  ctx.fillStyle = css(op.color);
  ctx.fillRect(0, 0, plan.viewW, plan.viewH);
  return 1;
}

function paintRectSceneOp(ctx, op, plan) {
  let el = op.el;
  if (!el) {
    const box = op.box ?? (op.stage === 'inquiryAlpha' && plan
      ? { x: 0, y: 0, w: plan.viewW, h: plan.viewH } : null);
    if (!box) return 0;
    el = { box, color: op.color ?? ROP5_INQUIRY_ALPHA_COLOR, alpha: op.alpha };
  }
  paintRectEl(ctx, el);
  return 1 + paintRectRing(ctx, el.ring ?? op.ring);
}

function paintDialImageOp(ctx, op, _plan, assets) {
  const image = assets.imageAt(op.setNo, op.imageIdx);
  if (!image?.drawable) return 0;
  ctx.save();
  ctx.translate(op.x, op.y);
  ctx.rotate(op.angle * Math.PI / 180);
  ctx.drawImage(image.drawable, -(image.w >> 1), -(image.h >> 1));
  ctx.restore();
  return 1;
}

// [p5-S03] DrawImgClip @0x1817a4 (DrawTimerNumber strip): a source-rect blit;
// a missing image is the engine's silent skip.
function paintClipOp(ctx, op, _plan, assets) {
  const img = assets.imageAt(op.el.setNo, op.el.imgNo);
  if (!img) return 0;
  const blit = describeRoP5Blit({
    imgW: img.w, imgH: img.h, set: op.el.setNo, imgNo: op.el.imgNo,
    sx: op.el.sx, sy: op.el.sy, sw: op.el.sw, sh: op.el.sh,
    dx: op.el.box.x, dy: op.el.box.y, align: op.el.align ?? 0, fx: op.el.fx,
  });
  paintRoP5Blit(ctx, blit, img.drawable);
  return 1;
}

function paintSpriteSceneOp(ctx, op, _plan, assets) {
  return paintSpriteOp(ctx, {
    x: op.x, y: op.y, sprite: op.sprite, alpha: op.alpha, zoomPct: op.zoomPct, clip: op.clip,
  }, assets);
}

function rop5BlockAlign(align) {
  const a = Number.isInteger(align) ? align : 0;
  return {
    align: (a & 0x02) ? 'center' : ((a & 0x04) ? 'right' : 'left'),
    valign: (a & 0x10) ? 'middle' : ((a & 0x20) ? 'bottom' : 'top'),
  };
}

// Native form labels (montage): canonical EFont Slot 1 (`RoP5NanumGothic`
// 20px, height 23, baselineOffset 18, letterSpace 0) via typography.js.
function paintMinigameLabelOp(ctx, op) {
  const rect = op.rect;
  if (!rect || op.bytes === undefined || op.bytes === null) return 0;
  const { align, valign } = rop5BlockAlign(op.align);
  return paintRop5TextBlock(ctx, {
    text: op.bytes,
    font: ROP5_FONT_SLOTS.slot1,
    x: rect.x,
    y: rect.y,
    w: rect.w,
    h: rect.h,
    align,
    valign,
    fill: css(op.color),
    outline: css(op.outline),
    strokeWidth: 2,
    alpha: 1,
    clip: false,
    wrap: false,
  });
}

function paintFadeRectOp(ctx, op) {
  const prev = ctx.globalAlpha;
  try {
    ctx.globalAlpha = op.alpha ?? 1;
    ctx.fillStyle = css(op.color);
    ctx.fillRect(op.rect.x, op.rect.y, op.rect.w, op.rect.h);
  } finally {
    ctx.globalAlpha = prev;
  }
  return 1;
}

function paintStaffSceneOp(ctx, op, _plan, assets) {
  return paintRoP5Staff(ctx, { ops: [op] }, assets);
}

function paintChoiceSceneOp(ctx, op, plan, assets) {
  paintChoiceOp(ctx, op, plan, assets);
  return 1;
}

// Time-up plan ops (screens.js roP5TimeUpPlan): dim rects + centred strings
// through the dialogue painter; a missing string paints nothing.
function paintTimeupOp(ctx, op, _plan, assets) {
  let painted = 0;
  for (const p of op.timeup.ops ?? []) {
    if (p.kind === 'rect') {
      const prev = ctx.globalAlpha;
      try {
        ctx.globalAlpha = p.alpha ?? 1;
        ctx.fillStyle = css(p.color);
        ctx.fillRect(p.rect.x, p.rect.y, p.rect.w, p.rect.h);
      } finally {
        ctx.globalAlpha = prev;
      }
      painted += 1;
    } else if (p.kind === 'text' && typeof p.text === 'string' && p.text.length > 0) {
      const raw = UTF8_ENCODER.encode(p.text);
      const layout = layoutRoP5Dialogue(raw, { maxWidth: p.rect.w, measure: assets.measure });
      ctx.save();
      try {
        ctx.translate(p.rect.x, p.rect.y);
        paintRoP5Dialogue(ctx, {
          bytes: raw,
          layout,
          anchor: { x: p.rect.w >> 1, y: p.rect.h >> 1, align: ROP5_CHOICE_ALIGN },
          font: op.timeup.font,
          style: { fill: p.color, outline: 0xff000000 },
        });
      } finally {
        ctx.restore();
      }
      painted += 1;
    }
  }
  return painted;
}

const PAINT_OP_HANDLERS = {
  clear: paintClearOp,
  rect: paintRectSceneOp,
  'dial-image': paintDialImageOp,
  blit: paintSceneBlitOp,
  clip: paintClipOp,
  char: (ctx, op, _plan, assets) => paintSpriteOp(ctx, op, assets),
  marker: (ctx, op, _plan, assets) => paintSpriteOp(ctx, op, assets),
  sprite: paintSpriteSceneOp,
  'minigame-label': paintMinigameLabelOp,
  fore: (ctx, op, _plan, assets) => paintScratchFore(ctx, op, assets),
  fade: paintFadeRectOp,
  flashlight: (ctx, op) => paintRoP5FlashLight(ctx, op),
  'cutin-art': (ctx, op, _plan, assets) => paintRoP5CutInArt(ctx, op, assets),
  'closeup-art': (ctx, op, _plan, assets) => paintRoP5CloseupArt(ctx, op, assets),
  staffLine: paintStaffSceneOp,
  staffSkip: paintStaffSceneOp,
  print: (ctx, op, _plan, assets) => paintPrintOp(ctx, op, assets),
  name: (ctx, op, plan, assets) => paintNameOp(ctx, op, plan, assets),
  choice: paintChoiceSceneOp,
  timeup: paintTimeupOp,
  'small-goal': paintSmallGoalOp,
  'hud-badge-text': paintHudBadgeTextOp,
};

export function paintRoP5Scene(ctx, plan, assets) {
  let painted = 0;
  for (let op of plan.ops) {
    op = applyScenePlanZoom(op, plan);
    const handler = PAINT_OP_HANDLERS[op.kind];
    painted += handler ? handler(ctx, op, plan, assets) : paintExtendedSceneOp(ctx, op, plan, assets);
  }
  return painted;
}

function normalizePercentAlpha(val, unit = 'pct') {
  if (!Number.isFinite(val)) return 100;
  if (unit === 'unit01') return Math.max(0, Math.min(100, val * 100));
  return Math.max(0, Math.min(100, val));
}

function sliceVisibleTaggedBytesRoP5(bytes, maxVisible) {
  if (maxVisible <= 0) return new Uint8Array(0);
  let p = 0;
  let visible = 0;
  while (p < bytes.length && visible < maxVisible) {
    const b = bytes[p];
    if (b === ROP5_TAG_ON || b === ROP5_TAG_ALIGN) {
      p = Math.min(bytes.length, p + 2);
    } else if (b === ROP5_TAG_SKIP) {
      p = endTagRoP5(bytes, p + 1, bytes.length);
    } else if (b === ROP5_TAG_OFF || b === ROP5_TAG_END8) {
      p += 1;
    } else {
      const step = tagStepRoP5(bytes, p, bytes.length);
      p += step;
      visible += 1;
    }
  }
  return bytes.subarray(0, p);
}

function paintPrintOp(ctx, op, assets) {
  const p = op.print;
  const raw = typeof p.bytes === 'string' || p.bytes instanceof Uint8Array
    ? p.bytes
    : fail('scene/print-text', 'bytes required');
  const bytes = raw instanceof Uint8Array ? raw : UTF8_ENCODER.encode(raw);
  const layout = layoutRoP5Dialogue(bytes, {
    maxWidth: op.box.w,
    maxLines: p.maxLines,
    measure: assets.measure,
    startFill: p.startFill,
    startOutline: p.startOutline,
  });
  const anchor = p.align !== undefined ? (printAnchorFor(p.align, op.box.w, op.box.h) ?? p.anchor) : p.anchor;
  ctx.save();
  try {
    ctx.translate(op.box.origin.x, op.box.origin.y);
    paintRoP5Dialogue(ctx, {
      bytes,
      layout,
      anchor,
      font: p.font,
      style: p.style,
      clips: p.clips,
      measure: assets.measure,
    });
  } finally {
    ctx.restore();
  }
  return 1;
}

function paintNameOp(ctx, op, plan, assets) {
  const nm = op.name;
  const plate = nm.plate ?? plateFor(nm.form ?? 'S', op.uiSize, nm.side ?? 'L', plan.viewW, plan.viewH);
  const raw = nm.bytes instanceof Uint8Array ? nm.bytes : UTF8_ENCODER.encode(nm.bytes);
  const layout = layoutRoP5Dialogue(raw, { maxWidth: plate.w, measure: assets.measure });
  ctx.save();
  try {
    ctx.translate(plate.absX, plate.absY);
    paintRoP5Dialogue(ctx, {
      bytes: raw,
      layout,
      anchor: { x: 0, y: 0, align: ROP5_NAME_ALIGN },
      font: nm.font,
      style: { fill: nm.palette.fill, outline: nm.palette.outline },
      measure: assets.measure,
    });
  } finally {
    ctx.restore();
  }
  return 1;
}

function monoSlotBytes(m, slot, index) {
  const bytes = monoSlotByteArray(slot);
  if (bytes) return bytes;
  const text = slot?.text ?? (index === 0 ? m.text : '') ?? '';
  return UTF8_ENCODER.encode(String(text));
}

function monoSlotAlphaPct(m, slot) {
  const pct = slot?.alphaPct ?? m.alphaPct;
  if (Number.isFinite(pct)) return normalizePercentAlpha(pct, 'pct');
  const raw = slot?.alpha ?? m.alpha;
  const unit = Number.isFinite(raw) && raw >= 0 && raw <= 1 ? 'unit01' : 'pct';
  return normalizePercentAlpha(raw, unit);
}

function monoSlotVisibleBytes(m, slot, index) {
  const full = monoSlotBytes(m, slot, index);
  const charCount = slot?.charCount ?? (index === 0 ? m.charCount : null);
  if (charCount == null) return full;
  return sliceVisibleTaggedBytesRoP5(full, Math.max(0, charCount | 0));
}

function monoSlotHeight(ctx, bytes, fontSpec, viewW) {
  if (bytes.length === 0) return 0;
  const lines = wrapRop5TextLines(ctx, bytes, viewW, fontSpec);
  return Math.max(1, lines.length) * fontSpec.height;
}

function monoSlotClips(m, slot) {
  if (m?.mode !== undefined && m.mode !== 0) return null;
  const clips = slot?.clips ?? m?.clips;
  return Array.isArray(clips) ? clips : null;
}

function paintMonoClippedSlot(ctx, slotPaint, fontSpec, viewW) {
  const lines = wrapRop5TextLines(ctx, slotPaint.bytes, viewW, fontSpec);
  if (lines.length === 0) return 0;
  const lineH = fontSpec.height;
  const fullH = lines.length * lineH;
  const canClip = ['save', 'restore', 'beginPath', 'rect', 'clip']
    .every((name) => typeof ctx[name] === 'function');
  if (!canClip) {
    const paintedLines = paintRop5TextBlock(ctx, {
      text: slotPaint.bytes,
      font: fontSpec,
      x: 0,
      y: slotPaint.y,
      w: viewW,
      h: fullH,
      align: 'center',
      valign: 'top',
      fill: '#ffffff',
      outline: '#000000',
      strokeWidth: 2,
      alpha: slotPaint.alphaPct / 100,
      clip: false,
      wrap: true,
    });
    return paintedLines > 0 ? 1 : 0;
  }
  const pad = 2;
  ctx.save();
  try {
    ctx.beginPath();
    for (let i = 0; i < lines.length; i += 1) {
      const lineW = measureRop5Text(ctx, lines[i], fontSpec);
      const lineX = (viewW - lineW) / 2;
      const rawClip = Number(slotPaint.clips[i]);
      const clipW = Number.isFinite(rawClip) ? Math.max(0, rawClip) : 0;
      const lineY = slotPaint.y + i * lineH;
      ctx.rect(lineX - pad, lineY - pad, clipW + pad, lineH + pad * 2);
    }
    ctx.clip();
    paintRop5TextBlock(ctx, {
      text: slotPaint.bytes,
      font: fontSpec,
      x: 0,
      y: slotPaint.y,
      w: viewW,
      h: fullH,
      align: 'center',
      valign: 'top',
      fill: '#ffffff',
      outline: '#000000',
      strokeWidth: 2,
      alpha: slotPaint.alphaPct / 100,
      clip: false,
      wrap: true,
    });
  } finally {
    ctx.restore();
  }
  return 1;
}

function paintMonoSlot(ctx, slotPaint, fontSpec, viewW) {
  if (slotPaint.bytes.length === 0 || slotPaint.alphaPct <= 0) return 0;
  if (slotPaint.clips) return paintMonoClippedSlot(ctx, slotPaint, fontSpec, viewW);
  const lines = paintRop5TextBlock(ctx, {
    text: slotPaint.bytes,
    font: fontSpec,
    x: 0,
    y: slotPaint.y,
    w: viewW,
    h: slotPaint.height,
    align: 'center',
    valign: 'top',
    fill: '#ffffff',
    outline: '#000000',
    strokeWidth: 2,
    alpha: slotPaint.alphaPct / 100,
    clip: false,
    wrap: true,
  });
  return lines > 0 ? 1 : 0;
}

function paintMonoOp(ctx, op, plan) {
  const m = op.mono ?? {};
  if (typeof ctx.fillText !== 'function') return 0;
  const viewW = plan?.viewW ?? 960;
  const viewH = plan?.viewH ?? 640;
  const smallUi = plan?.uiSize === 'small' || isRoP5SmallUi(viewW, viewH);
  const fontSpec = smallUi ? ROP5_FONT_SLOTS.slot0.small : ROP5_FONT_SLOTS.slot0.big;
  const allSlots = activeMonoSlots(m);
  if (allSlots.length === 0) return 0;
  const entries = allSlots.map((slot, index) => {
    const clips = monoSlotClips(m, slot);
    const bytes = clips ? monoSlotBytes(m, slot, index) : monoSlotVisibleBytes(m, slot, index);
    return { bytes, clips, alphaPct: monoSlotAlphaPct(m, slot), height: monoSlotHeight(ctx, bytes, fontSpec, viewW) };
  });
  const totalH = entries.reduce((sum, entry) => sum + entry.height, 0);
  const baseY = Number.isFinite(m.y) ? m.y : ((viewH - totalH) >> 1);
  const selected = Number.isInteger(m.slot) ? m.slot : null;
  let painted = 0;
  let offsetY = 0;
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (selected === null || selected === i) {
      painted += paintMonoSlot(ctx, {
        bytes: entry.bytes,
        clips: entry.clips,
        alphaPct: entry.alphaPct,
        y: baseY + offsetY,
        height: entry.height,
      }, fontSpec, viewW);
    }
    offsetY += entry.height;
  }
  return painted;
}

function paintMapNameOp(ctx, op, plan) {
  const isLower = op.part === 'lower' || Boolean(op.subText) || Boolean(op.dText && op.text === op.dText);
  const text = op.text ?? op.uText ?? (isLower ? op.dText : undefined) ?? '';
  if (!text || !op.rect) return 0;
  const alphaPct = clampPercentRoP5(
    Number.isFinite(op.alphaPct) ? op.alphaPct : op.alpha,
    100,
  );
  const smallUi = plan?.uiSize === 'small' || (plan && isRoP5SmallUi(plan.viewW, plan.viewH));
  const upperFont = smallUi ? ROP5_FONT_SLOTS.slot0.small : ROP5_FONT_SLOTS.slot0.big;
  let painted = paintCenteredBannerText(ctx, String(text), op.rect, {
    font: isLower ? ROP5_FONT_SLOTS.slot1 : upperFont,
    fill: op.fill ?? '#ffffff',
    stroke: op.outline ?? '#000000',
    align: op.align,
    valign: op.valign,
    alphaPct,
    // Native text panels clip to their own rect (`1_25.bin` UTxt/DTxt
    // text regs): the upper line box exceeds its 43px panel, so the
    // panel clip is load-bearing there.
    clipRect: op.clip ?? op.rect,
  });
  const sub = op.subText ?? op.dText;
  if (sub && sub !== text) painted += paintMapNameSubOp(ctx, op, alphaPct);
  return painted;
}

/** Lower sub-caption lane of a combined mapname op (separate lower ops skip it). */
function paintMapNameSubOp(ctx, op, alphaPct) {
  const subRect = op.subRect ?? op.lowerRect;
  const sub = op.subText ?? op.dText;
  if (!sub || !subRect) return 0;
  return paintCenteredBannerText(ctx, String(sub), subRect, {
    font: ROP5_FONT_SLOTS.slot1,
    fill: op.fill ?? '#ffffff',
    stroke: op.outline ?? '#000000',
    align: op.align,
    valign: op.valign,
    alphaPct,
    clipRect: op.subClip ?? subRect,
  });
}

function firstRoP5Int(values) {
  for (const value of values) {
    if (Number.isInteger(value)) return value;
  }
  return null;
}

function hudDigitArtSpec(op, assets) {
  const digits = op.digits ?? op.digitStrip ?? null;
  const setNo = firstRoP5Int([op.digitSetNo, op.setNo, digits?.setNo, assets?.digitSetNo, assets?.setNo]);
  const imgNo = firstRoP5Int([op.digitImgNo, op.imgNo, digits?.imgNo, assets?.digitImgNo, assets?.imgNo]);
  if (setNo === null || imgNo === null) return null;
  const width = firstRoP5Int([op.digitWidth, op.width, op.w, digits?.width, digits?.w]) ?? 11;
  const height = firstRoP5Int([op.digitHeight, op.height, op.h, digits?.height, digits?.h]) ?? 16;
  return { setNo, imgNo, width, height };
}

function hudTextArtOf(op, _assets) {
  const digits = op.digits ?? op.digitStrip ?? null;
  const plusIdx = firstRoP5Int([
    op.plusImageIdx, digits?.plusImageIdx, op.plusArt?.imageIdx, op.plusArt?.imgNo,
  ]);
  const rawText = String(op.text ?? '');
  const trailingPlus = rawText.endsWith('+');
  let core = trailingPlus ? rawText.slice(0, -1) : rawText;
  const plusRequested = trailingPlus || op.plus === true || op.showPlus === true
    || (plusIdx !== null && Number.isFinite(op.count) && op.count > 99);
  if (!/^[0-9]+$/.test(core)) return null;
  const numeric = Number(core);
  const wantPlus = plusRequested || (plusIdx !== null && numeric > 99);
  if (wantPlus && (numeric > 99 || core.length > 2)) core = '99';
  const plusSetNo = firstRoP5Int([op.plusSetNo, op.plusArt?.imageSetNo, digits?.setNo]);
  return { chars: Array.from(core), plusIdx, wantPlus, plusSetNo };
}

function paintHudBadgeDigits(ctx, op, assets, alphaPct) {
  const art = hudDigitArtSpec(op, assets);
  if (!art || typeof assets?.imageAt !== 'function') return -1;
  const img = assets.imageAt(art.setNo, art.imgNo);
  if (!img) return -1;
  const parsed = hudTextArtOf(op, assets);
  if (!parsed || parsed.chars.length === 0) return 0;
  if (!img.drawable) return 0;
  const { chars, plusIdx, wantPlus, plusSetNo } = parsed;
  const { width: w, height: h } = art;
  const plusImg = wantPlus && plusIdx !== null
    ? assets.imageAt(plusSetNo ?? art.setNo, plusIdx)
    : null;
  const plusW = plusImg && Number.isFinite(plusImg.w) ? plusImg.w : 0;
  const totalW = chars.length * w + plusW;
  const startX = Math.trunc(op.box.x + (op.box.w - totalW) / 2);
  const y = Math.trunc(op.box.y + (op.box.h - h) / 2);
  const strip = img.w >= w * 10;
  let painted = 0;
  for (let i = 0; i < chars.length; i += 1) {
    const digit = chars[i].charCodeAt(0) - 0x30;
    const blit = describeRoP5Blit({
      imgW: img.w,
      imgH: img.h,
      set: art.setNo,
      imgNo: art.imgNo,
      sx: strip ? digit * w : 0,
      sy: 0,
      sw: w,
      sh: h,
      dx: startX + i * w,
      dy: y,
      align: 0,
      fx: {
        flags: 0, scaleX: 100, scaleY: 100, rot: 0, alpha: alphaPct,
        blend: null, gray: 0, tintColor: null, transforms: [],
      },
    });
    painted += paintRoP5Blit(ctx, blit, img.drawable);
  }
  if (plusImg?.drawable) {
    const pw = Number.isFinite(plusImg.w) && plusImg.w > 0 ? plusImg.w : w;
    const ph = Number.isFinite(plusImg.h) && plusImg.h > 0 ? plusImg.h : h;
    const blit = describeRoP5Blit({
      imgW: pw,
      imgH: ph,
      set: plusSetNo ?? art.setNo,
      imgNo: plusIdx,
      sx: 0,
      sy: 0,
      sw: pw,
      sh: ph,
      dx: startX + chars.length * w,
      dy: y,
      align: 0,
      fx: {
        flags: 0, scaleX: 100, scaleY: 100, rot: 0, alpha: alphaPct,
        blend: null, gray: 0, tintColor: null, transforms: [],
      },
    });
    painted += paintRoP5Blit(ctx, blit, plusImg.drawable);
  }
  return painted;
}

/** Form-1 HUD badge digits (`UpdateCount::OnDraw @0x18b8f0`): SET_40 11x16
 *  bitmap digit slices when the art is mounted; Slot 1 fallback otherwise. */
function paintHudBadgeTextOp(ctx, op, _plan, assets) {
  if (!op?.box || op.text == null || String(op.text) === '') return 0;
  const rawAlpha = Number.isFinite(op.alphaPct) ? op.alphaPct : op.alpha;
  const alphaPct = Number.isFinite(rawAlpha)
    ? clampPercentRoP5(rawAlpha > 0 && rawAlpha < 1 ? rawAlpha * 100 : rawAlpha)
    : 100;
  const bitmap = paintHudBadgeDigits(ctx, op, assets, alphaPct);
  if (bitmap >= 0) return bitmap > 0 ? 1 : 0;
  return paintCenteredBannerText(ctx, String(op.text), op.box, {
    font: ROP5_FONT_SLOTS.slot1,
    fill: '#ffffff',
    stroke: '#000000',
    alphaPct,
  });
}

function paintBlurOverlay(ctx, cfg, alpha01, W, H) {
  const canFilter = 'filter' in ctx;
  if (canFilter) {
    ctx.save();
    try {
      ctx.filter = 'blur(3px)';
      if (ctx.canvas && typeof ctx.drawImage === 'function') {
        ctx.globalAlpha = 1;
        ctx.drawImage(ctx.canvas, 0, 0, W, H);
      } else if (typeof ctx.fillRect === 'function') {
        ctx.globalAlpha = cfg.alpha;
        ctx.globalCompositeOperation = cfg.op;
        ctx.fillStyle = cfg.color;
        ctx.fillRect(0, 0, W, H);
      }
    } finally {
      ctx.restore();
    }
    return 1;
  }
  if (typeof ctx.fillRect !== 'function') return 0;
  ctx.save();
  try {
    ctx.globalAlpha = cfg.alpha;
    ctx.globalCompositeOperation = cfg.op;
    ctx.fillStyle = cfg.color;
    ctx.fillRect(0, 0, W, H);
  } finally {
    ctx.restore();
  }
  return 1;
}

function screenFxStateIsHold(fx) {
  const state = fx?.state ?? fx?.phase;
  return state === 2 || String(state ?? '').toLowerCase() === 'hold';
}

function screenFxFadeVal(fx, alpha01) {
  const direct = Number.isFinite(fx.val) ? fx.val : (Number.isFinite(fx.level) ? fx.level : null);
  if (direct !== null) return Math.max(0, Math.min(255, direct));
  if (Number.isFinite(fx.tick) && Number.isFinite(fx.total) && fx.total > 0) {
    const ratio = Math.max(0, Math.min(1, fx.tick / fx.total));
    const state = String(fx.state ?? fx.phase ?? '').toLowerCase();
    const amount = state === 'out' || state === 'close' ? 1 - ratio : ratio;
    return Math.max(0, Math.min(255, Math.round(amount * 255)));
  }
  return Math.max(0, Math.min(255, Math.round(alpha01 * 255)));
}

function paintFrameOverlay(ctx, fx, alpha01, W, H) {
  const rawH = fx.h ?? fx.size ?? 60;
  const h = Math.max(0, Math.min(60, Number.isFinite(rawH) ? rawH : 60));
  // Native Frame::Draw paints both bars unconditionally (zero-height
  // rects at counter 0 included); only a released entry never plans.
  ctx.save();
  try {
    ctx.globalAlpha = alpha01;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, h);
    ctx.fillRect(0, H - h, W, h);
  } finally {
    ctx.restore();
  }
  return 1;
}

function paintFlashbackOverlay(ctx, fx, alpha01, W, H) {
  // Native Flashback::Draw @0x1011ea59 (ARM32): in `hold` (state 2) it
  // emits only the one `source-over` FillFullAlphaRect at alpha 255.
  // While entering (`in`/0) or leaving (`out`/1), `flDrawFx` first
  // paints the full-screen white rect three times through
  // `AddParamPhotoshopBlend(mode=6='overlay')` at `val/255`, then the
  // same rect once more `source-over` (event f0 counter 0: 3x overlay
  // alpha 0 followed by 1x source-over alpha 0).
  const hold = screenFxStateIsHold(fx);
  const val = hold ? 255 : screenFxFadeVal(fx, alpha01);
  ctx.save();
  try {
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = val / 255;
    if (!hold) {
      ctx.globalCompositeOperation = 'overlay';
      ctx.fillRect(0, 0, W, H);
      ctx.fillRect(0, 0, W, H);
      ctx.fillRect(0, 0, W, H);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillRect(0, 0, W, H);
  } finally {
    ctx.restore();
  }
  return 1;
}

function paintNegativeOverlay(ctx, fx, alpha01, W, H) {
  // Native Negative::Draw @0x1011ec95 (ARM32): one `flDrawFx` white
  // full-screen rect through `AddParamPhotoshopBlend(7='difference',
  // alpha_pct, color=0xffffffff)` at `val/255` — alpha 0 at counter 0
  // (event f0), 255 in `hold` (f1/f2).
  const val = screenFxStateIsHold(fx) ? 255 : screenFxFadeVal(fx, alpha01);
  ctx.save();
  try {
    ctx.fillStyle = '#ffffff';
    ctx.globalCompositeOperation = 'difference';
    ctx.globalAlpha = val / 255;
    ctx.fillRect(0, 0, W, H);
  } finally {
    ctx.restore();
  }
  return 1;
}

function paintScreenFxOverlay(ctx, op, plan) {
  const { viewW: W, viewH: H } = plan;
  const fx = op.fx ?? {};
  // Fade entries (flashback/negative from boot) carry alpha in 0..1
  // even at exactly 1 (hold); percent entries (frame/gray/blur, alpha
  // 100) keep the pct reading. A bare alpha in (0,1) is unit01 either way.
  const isFadeEntry = Number.isFinite(fx.total) && fx.total > 0;
  const unit01 = Number.isFinite(fx.alpha) && fx.alpha >= 0 && fx.alpha <= 1
    && (fx.alpha < 1 || isFadeEntry);
  const unit = unit01 ? 'unit01' : 'pct';
  const alpha01 = normalizePercentAlpha(fx.alpha, unit) / 100;
  if (op.mode === 'frame') return paintFrameOverlay(ctx, fx, alpha01, W, H);
  if (op.mode === 'flashback') return paintFlashbackOverlay(ctx, fx, alpha01, W, H);
  if (op.mode === 'negative') return paintNegativeOverlay(ctx, fx, alpha01, W, H);
  const styles = {
    gray: { op: 'saturation', color: '#808080', alpha: alpha01 },
    blur: { op: 'lighter', color: '#d8e0ec', alpha: Math.min(0.28, alpha01 * 0.18) },
  };
  const cfg = styles[op.mode];
  if (op.mode === 'blur') return paintBlurOverlay(ctx, cfg, alpha01, W, H);
  if (!cfg || cfg.alpha <= 0) return 0;
  ctx.save();
  try {
    ctx.globalAlpha = cfg.alpha;
    ctx.globalCompositeOperation = cfg.op;
    ctx.fillStyle = cfg.color;
    ctx.fillRect(0, 0, W, H);
  } finally {
    ctx.restore();
  }
  return 1;
}

const SPOTLIGHT_OP_KINDS = new Set(['spotlight', 'camera-focus', 'cameraFocus']);

function paintExtendedSceneOp(ctx, op, plan, assets) {
  let kind = op.kind;
  if (SPOTLIGHT_OP_KINDS.has(kind)) kind = 'camera-spotlight';
  if (kind === 'bgeffect-cover') kind = 'bgeffect-rect';
  switch (kind) {
    case 'camera-spotlight':
      return paintRoP5CameraSpotlight(ctx, op);
    case 'observe-hotspot':
      return paintRoP5ObserveHotspot(ctx, op, assets);
    case 'tutorial-icon':
      return paintRoP5TutorialIcon(ctx, op, assets);
    case 'bgeffect-rect':
      return paintRoP5BgEffectOp(ctx, op);
    case 'item-cursor':
    case 'cursor':
      return paintRoP5Cursor(ctx, op, assets);
    case 'mono':
      return paintMonoOp(ctx, op, plan);
    case 'mapname':
      return paintMapNameOp(ctx, op, plan);
    case 'screenfx-overlay':
      return paintScreenFxOverlay(ctx, op, plan);
    case 'qte-dim':
    case 'qte-state-sprite':
    case 'qte-indicator':
      // `planRoP5Qte` ops (GameQuickTimeEvent::Draw record shape) paint
      // through the extracted QTE record painter.
      return paintRoP5Qte(ctx, { ops: [op] }, assets);
    default:
      fail('scene/op', `unpaintable op ${op.kind}`);
      return 0;
  }
}

// Name plate lookup (TalkS only; B/Na have none — K-scene §4/§7).
function plateFor(form, uiSize, side, viewW = 960, viewH = 640) {
  if (form !== 'S') fail('scene/name-form', `no name plates on ${form}`);
  const s = side === 'R' ? 'R' : side === 'L' ? 'L' : null;
  if (!s || (uiSize !== 'small' && uiSize !== 'big')) {
    fail('scene/name-side', `${form}/${uiSize}/${side}`);
  }
  const r = namePlateRectFor(s, uiSize, viewW, viewH);
  return { w: r.w, h: r.h, absX: r.x, absY: r.y };
}

// ---------------------------------------------------------------------------
// text advance marker and effect art resolution (P5-R)
// ---------------------------------------------------------------------------

export const ROP5_MARKER_SPRITE_SET = 5;
export const ROP5_MARKER_ACTION_BLINK = 33; // big UI: u16[SET_40 row0 +0xe]
export const ROP5_MARKER_ACTION_ALT = 38; // small UI: u16[SET_40 row0 +0xa]
export const ROP5_MARKER_SET_COL = 0xc; // u16[SET_40 row0 +0xc] -> SetSprite setNo

/**
 * Resolve the text advance marker sprite (`ShowPrintWindow` @0x1472cc show
 * path, F3 settled P5-Z):
 * - `xls+0x94` is set by `GameUtilXls::LoadXlsData(40)` @0x18ce00 case SET_40
 *   (tbh @0x18ce12 entry 39 -> @0x18d2ae): `xls+0x94 = *(controller+8)[40]`
 *   (@0x18d2c2 `ldr r3,[r5,#8]` / @0x18d2c4 `ldr r3,[r3,#0xa0]` /
 *   @0x18d2c8 `str r3,[r4,#0x94]`) — i.e. EXACTLY the SET_40 row storage
 *   shipped in `xlsx.png` (525 u32 rows; row 0 = the 2100-byte parameter
 *   block). The two landed records describe the SAME bytes.
 * - Consumer: @0x147382 `ldr r3,[r3,#0x94]`; @0x147386 `ldrh sl,[r3,#0xc]`
 *   (setNo = 5); @0x147396 `bl IsUseSmallUi @0x18135a`; @0x1473a4 small ->
 *   `ldrh r2,[r3,#0xa]` (38), @0x1473a8 big -> `ldrh r2,[r3,#0xe]` (33);
 *   @0x1473b4 `bl SetSprite @0x1814cc (r1=sxth setNo, r2=sxth img, r3=1)`.
 * Shipped row 0: u16@0xa=38, @0xc=5, @0xe=33 (verified over
 * `public/assets5/blobs/xlsx.png/0.bin` via `parseRoP5Tables`).
 * `UNKNOWN_MARKER_SPRITE` (K-scene §8) is retired by this function: the
 * provenance is static shipped data, not a runtime value.
 * @param {object} [tables] parsed xlsx tables (falls back to the shipped
 *   constants when absent — same values, byte-proven).
 * @param {{smallUi?: boolean, action?: number, cutIdx?: number, tick?: number}} [opts]
 */
export function resolveRoP5MarkerSprite(tables = null, opts = {}) {
  let setNo = ROP5_MARKER_SPRITE_SET;
  let img = opts.smallUi ? ROP5_MARKER_ACTION_ALT : ROP5_MARKER_ACTION_BLINK;
  const rows = tables?.sheets?.SET_40?.rows;
  if (rows && rows.byteLength >= 0x10) {
    const dv = rowsView(rows);
    setNo = dv.getUint16(ROP5_MARKER_SET_COL, true);
    img = dv.getUint16(opts.smallUi ? 0xa : 0xe, true);
  }
  return {
    setNo,
    dataIdx: opts.action ?? img,
    cutIdx: opts.cutIdx ?? 0,
    tick: opts.tick ?? 0,
  };
}

/**
 * Resolve an effect sprite op for scene planning.
 * Provenance settled P5-Z: the art set IS the script operand —
 * op190 @0x112a66 forwards u16@8 (var-selectable via @4.0/@5.0), s8@0xa,
 * s8@0xb and s16@0xc to `cGameInGameEvent::SetEffSprite` @0x141094
 * (`bl #0x141094` @0x112ab0); the slot sprite is built with
 * `SetSprite @0x1814cc` and stored at `ev + (0x6e + slot) * 4`
 * (@0x1410d4), guarded by s16[ev+0x194] != -1 (@0x1412f4).
 * Corpus census (all 215 staged chunks, 193,004 commands): op190 has 928
 * instances over 119 distinct DIRECT set numbers (zero var-operand
 * instances) — top: 32x160, 56x89, 34x34, 33x30, 15/16x26, 127x18.
 * So `UNKNOWN_EFFSPRITE_SET` names nothing dynamic: any shipped set is a
 * number the VM can publish, painted by this normal sprite op.
 * @param {number} setNo Sprite set number (e.g. 56, 32, 163...)
 * @param {number} motNo Motion index (dataIdx)
 * @param {object} [opts] Options: stage ('effsprite'), x, y, cutIdx, tick
 * @returns {object} Scene plan op
 */
export function resolveRoP5EffSprite(setNo, motNo, opts = {}) {
  if (!Number.isInteger(setNo) || setNo < 0) {
    fail('scene/eff-set', `invalid effect sprite set ${setNo}`);
  }
  return {
    stage: opts.stage ?? 'effsprite',
    kind: 'sprite',
    x: opts.x ?? 0,
    y: opts.y ?? 0,
    sprite: {
      setNo,
      dataIdx: motNo ?? 0,
      cutIdx: opts.cutIdx ?? 0,
      tick: opts.tick ?? 0,
    },
  };
}

