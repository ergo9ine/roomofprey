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
import { layoutRoP5Text, lineHeightRoP5, paintRoP5Text } from './text.js';
import {
  describeRoP5Cut,
  describeRoP5Frame,
  paintRoP5Frame,
} from './sprite.js';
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
  planRoP5TimerFx,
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

/**
 * Slot draw position. `slot` = {a1, tick, action} (a1 = enter-state,
 * tick = [0x79] 0..5, action = [0x77] motion, only read when a1==2 and
 * the slot index is 2); `shake` = injected per-frame {x,y} (engine:
 * `RandN` when u8[0x92+i]).
 */
export function charSlotXY(index, viewW, viewH, opts = {}) {
  if (!Number.isInteger(index) || index < 0 || index >= ROP5_CHAR_SLOTS) {
    fail('scene/char-slot', `slot ${index}`);
  }
  const variant = opts.variant ?? charLayoutVariant(viewH);
  let x = Math.trunc((ROP5_CHAR_PCT[index] * viewW) / 100);
  let y = viewH + 5;
  if (variant === 1) y -= 120;
  else if (variant === 2) y += 140;
  else if (variant !== 0) fail('scene/char-variant', `variant ${variant}`);
  const shake = opts.shake ?? { x: 0, y: 0 };
  x += shake.x;
  y += shake.y;
  const a1 = opts.slot?.a1 ?? -1;
  const t = opts.slot?.tick ?? 0;
  if (a1 === 0) {
    if (index <= 1) x += 3 * t - 15;
    else if (index === 2) y += -3 * t + 15;
    else x += -3 * t + 15;
  } else if (a1 === 2) {
    const action = opts.slot?.action ?? 0;
    if (index <= 1) x += -3 * t;
    else if (index === 2) x += action > 27 ? -3 * t : 3 * t;
    else x += 3 * t;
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

const SCREENFX_OVERLAY_KINDS = Object.freeze([
  ['flashback', 'flashback'],
  ['frame', 'frame'],
  ['blur', 'blur'],
  ['negative', 'negative'],
  ['gray', 'gray'],
]);

function pushMonoOps(ops, st, view) {
  const m = view.mono;
  if (!m || m.active === false) return;
  const text = m.text ?? (typeof m.args?.[0] === 'string' ? m.args[0] : '');
  if (!text) return;
  ops.push({ stage: st.stage, addr: st.addr, kind: 'mono', mono: { ...m, text }, patchPolicy: view.patchPolicy ?? null });
}

function pushMapNameOps(ops, st, view) {
  const mn = view.mapName;
  if (!mn || mn.active === false) return;
  const name = mn.name ?? mn.text ?? '';
  if (!name) return;
  const small = isRoP5SmallUi(view.viewW, view.viewH);
  const state = mn.state ?? 2;
  const dataIdx = mn.dataIdx ?? (small ? Math.min(2, state) : Math.min(5, 3 + state));
  const x = mn.x ?? 24;
  const y = mn.y ?? 24;
  ops.push({
    stage: st.stage,
    addr: st.addr,
    kind: 'sprite',
    x,
    y,
    sprite: { setNo: mn.setNo ?? 70, dataIdx, cutIdx: mn.cutIdx ?? 0, tick: mn.tick ?? 0 },
  });
  const alpha = mn.alpha ?? (Number.isInteger(mn.counter) ? Math.min(100, mn.counter * 10) : 100);
  ops.push({
    stage: st.stage,
    addr: st.addr,
    kind: 'mapname',
    text: String(name),
    rect: small ? { x: x - 70, y: y + 17, w: 355, h: 43 } : { x: x + 22, y: y + 21, w: 355, h: 30 },
    alpha,
  });
}

function pushSlmBgOps(ops, st, view, pushStageFx, hasStageFx) {
  for (const el of view.field?.elements ?? []) {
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
        sprite,
      });
    } else if (el.kind === 'bgeffect-rect') {
      ops.push({ stage: st.stage, addr: st.addr, ...el });
    } else {
      ops.push({ stage: st.stage, addr: st.addr, kind: el.kind === 'rect' ? 'rect' : 'blit', el });
    }
  }
  pushStageFx(st.stage, st.addr);
  if (view.bgeffect && !hasStageFx(st.stage)) {
    for (const bgOp of planRoP5BgEffectOps(view.bgeffect, view.viewW, view.viewH, view.tables)) {
      ops.push({ ...bgOp, stage: st.stage, addr: st.addr });
    }
  }
}

function focusLineSpec(fl) {
  if (!fl || fl.active === false) return null;
  if (fl.horizontal) return [211, 0];
  const size = Math.max(0, Math.min(2, (fl.size ?? 0) | 0));
  const lineType = Math.max(0, Math.min(2, (fl.lineType ?? fl.type ?? 0) | 0));
  return FOCUS_LINE_SPRITES[size * 3 + lineType] ?? [209, 0];
}

function pushScreenFxSprites(ops, st, sfx, cx, cy) {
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
  const sprFX = [
    ['oldFilm', 276, 0],
    ['fire', 1035, 0],
    ['vignette', 775, 0],
  ];
  for (const [key, setNo, dataIdx] of sprFX) {
    const entry = sfx[key];
    if (entry && entry.active !== false) {
      ops.push({
        stage: st.stage,
        addr: st.addr,
        kind: 'sprite',
        x: cx,
        y: cy,
        sprite: { setNo: entry.setNo ?? setNo, dataIdx: entry.dataIdx ?? dataIdx, cutIdx: entry.cutIdx ?? 0, tick: entry.tick ?? 0 },
      });
    }
  }
}

function pushScreenFxOps(ops, st, view, pushStageFx) {
  pushStageFx(st.stage, st.addr);
  const sfx = view.screenfx ?? view.screenFx;
  if (!sfx) return;
  const cx = view.viewW >> 1;
  const cy = view.viewH >> 1;
  pushScreenFxSprites(ops, st, sfx, cx, cy);
  for (const [key, mode] of SCREENFX_OVERLAY_KINDS) {
    const entry = sfx[key];
    if (entry && entry.active !== false) {
      ops.push({ stage: st.stage, addr: st.addr, kind: 'screenfx-overlay', mode, fx: entry });
    }
  }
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
  pushStageFx(st.stage, st.addr);
}

export function planRoP5Scene(view) {
  need(view && Number.isFinite(view.viewW) && Number.isFinite(view.viewH), 'scene/view', 'viewW/viewH');
  const uiSize = isRoP5SmallUi(view.viewW, view.viewH) ? 'small' : 'big';
  const ops = [];
  let fxByStage = null;
  if (view.fx && view.fx.length > 0) {
    fxByStage = new Map();
    for (let i = 0; i < view.fx.length; i += 1) {
      const fx = view.fx[i];
      let bucket = fxByStage.get(fx.stage);
      if (!bucket) {
        bucket = [];
        fxByStage.set(fx.stage, bucket);
      }
      bucket.push(fx);
    }
  }
  const hasStageFx = (stage) => (fxByStage?.get(stage)?.length ?? 0) > 0;
  const pushStageFx = (stage, addr) => {
    const list = fxByStage?.get(stage);
    if (!list) return;
    for (let i = 0; i < list.length; i += 1) {
      const fx = list[i];
      if (fx.external === true) continue;
      if (fx.role === 'chapter-clear-direction' && (view.routerOpen === true || view.chapterClearExternal === true)) continue;
      ops.push({ stage, addr, ...fx });
    }
  };
  const gate = (name) => {
    if (name === 'state1') return view.state1 === true;
    if (name === 'slm') return view.slm === true;
    if (name === 'fight') return view.fight === true && view.state1 === true;
    return true;
  };
  for (const st of ROP5_SCENE_STAGES) {
    if (st.gate && !gate(st.gate)) continue;
    switch (st.stage) {
      case 'clear':
        if (view.clear) ops.push({ stage: st.stage, addr: st.addr, kind: 'clear', color: view.clear.color });
        break;
      case 'slmBg':
        pushSlmBgOps(ops, st, view, pushStageFx, hasStageFx);
        break;
      case 'flashlight': {
        const mask = view.flashlight
          ? planRoP5FlashLight(view.flashlight, view.viewW, view.viewH)
          : null;
        if (mask) ops.push({ stage: st.stage, addr: st.addr, ...mask });
        pushStageFx(st.stage, st.addr);
        break;
      }
      case 'chars': {
        const chars = view.chars ?? [];
        for (let i = 0; i < ROP5_CHAR_SLOTS; i += 1) {
          const c = chars[i];
          if (!c) continue;
          const pos = charSlotXY(i, view.viewW, view.viewH, {
            slot: { a1: c.a1, tick: c.tick, action: c.action },
            shake: c.shake,
          });
          ops.push({ stage: st.stage, addr: st.addr, kind: 'char', slot: i, x: pos.x, y: pos.y, sprite: c });
        }
        break;
      }
      case 'fade0':
      case 'fade1': {
        // Two independent fade layers (GetFadeValueAddress @0x13fcec): the
        // 'fade0' pass @0x1498de draws layer 0 (view.fade0, op165/166/167)
        // and 'fade1' @0x149926 draws layer 1 (view.fade1, op168/169). They
        // sandwich the event render, so a single view.fade must NOT paint on
        // both passes (that double-drew layer 0 before P5-CB).
        const src = st.stage === 'fade0' ? view.fade0 : view.fade1;
        const layer = fadeLayerOp(src, view.viewW, view.viewH);
        if (layer) ops.push({ stage: st.stage, addr: st.addr, ...layer });
        pushStageFx(st.stage, st.addr);
        break;
      }
      case 'cutin': {
        // `cGameInGameEvent::DrawCutIn` @0x141bd5 (stage addr 0x149908).
        for (const op of view.cutin ? planRoP5CutIn(view.cutin, view.viewW, view.viewH, view.patchPolicy ?? null) : []) {
          ops.push({ stage: st.stage, addr: st.addr, ...op });
        }
        pushStageFx(st.stage, st.addr);
        break;
      }
      case 'closeup': {
        // `cGameInGameEvent::DrawCloseup` @0x141e35 (stage addr 0x1498ea).
        for (const op of view.closeup ? planRoP5Closeup(view.closeup, view.viewW, view.viewH) : []) {
          ops.push({ stage: st.stage, addr: st.addr, ...op });
        }
        pushStageFx(st.stage, st.addr);
        break;
      }
      case 'screenfx': {
        pushScreenFxOps(ops, st, view, pushStageFx);
        break;
      }
      case 'cursorMot': {
        pushCursorMotOps(ops, st, view, pushStageFx, hasStageFx);
        break;
      }
      case 'effsprite':
      case 'fixedEff':
      case 'clue':
      case 'qte':
      case 'scratch':
      case 'fight':
      case 'dead':
      case 'tutorial':
      case 'inquiryAlpha':
      case 'slmDoor':
      case 'autoMark':
      case 'voiceMark': {
        pushStageFx(st.stage, st.addr);
        break;
      }
      case 'timer': {
        // [p5-S03] P5-C20: DrawTimer(1) @0x1511cc — the session publishes
        // vmTimerState().main + the SET_40 art (view.timer); the pure field
        // planner lays out the motion sprite + mm:ss:cc digit clips. Both
        // native call sites (state Draw, form afterdraw) paint this one plan.
        if (view.timer) {
          for (const fx of planRoP5TimerFx(
            view.timer.main, view.timer.art, view.viewW, view.timer.tick ?? 0,
          )) {
            ops.push({ stage: st.stage, addr: st.addr, ...fx });
          }
        }
        pushStageFx(st.stage, st.addr);
        break;
      }
      case 'staff': {
        if (view.staff) {
          const roll = planRoP5Staff(view.staff, view.viewW, view.viewH);
          for (const op of roll.ops) {
            ops.push({ stage: st.stage, addr: st.addr, ...op });
          }
        }
        pushStageFx(st.stage, st.addr);
        break;
      }
      case 'uiOverlay': {
        pushUiOverlayOps(ops, st, view, uiSize, pushStageFx);
        break;
      }
      default:
        fail('scene/stage', `unplanned stage ${st.stage}`);
    }
  }
  return { ops, uiSize, viewW: view.viewW, viewH: view.viewH };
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
  const cutPlan = describeRoP5Cut(parsed, { x: op.x, y: op.y }, cut, { set: s.setNo });
  if (!cutPlan || cutPlan.frameIdx < 0) return 0;
  const images = new Map();
  const frame = parsed.frames[cutPlan.frameIdx];
  for (const part of frame?.parts ?? []) {
    if (!images.has(part.image)) {
      const size = assets.imageSize(s.setNo, part.image);
      images.set(part.image, size ?? { w: 0, h: 0 });
    }
  }
  const framePlan = applyOpAlphaToFrame(
    describeRoP5Frame(parsed, cutPlan.frameIdx, {
      mode: 'fx',
      set: s.setNo,
      fx: cutPlan.fx,
      flipXbit: cutPlan.flipXbit,
      images,
      pt: cutPlan.origin,
    }),
    op.alpha ?? s.alpha ?? 100,
  );
  return paintRoP5Frame(ctx, framePlan, {
    image: (i) => assets.spriteImage(s.setNo, i),
  });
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
  const px = data.data;
  const len = op.alpha.length < total ? op.alpha.length : total;
  for (let i = 0; i < len; i += 1) {
    px[i * 4 + 3] = op.alpha[i]; // native overwrites the alpha byte @0x168330
  }
  for (let i = len; i < total; i += 1) {
    px[i * 4 + 3] = baseAlpha[i];
  }
  octx.putImageData(data, 0, 0);
  ctx.save();
  // AddParamBlending(0x400,ramp,0,0) @0x168728 writes FX alpha byte
  // @0x1b297e; the parameter node itself is inert (sprite.js).
  if (op.blend > 0) ctx.globalAlpha = op.blend / 100;
  ctx.drawImage(off, op.rect.x, op.rect.y);
  ctx.restore();
  return 1;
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

export function paintRoP5Scene(ctx, plan, assets) {
  let painted = 0;
  for (const op of plan.ops) {
    switch (op.kind) {
      case 'clear': {
        ctx.fillStyle = css(op.color);
        ctx.fillRect(0, 0, plan.viewW, plan.viewH);
        painted += 1;
        break;
      }
      case 'rect': {
        const prev = ctx.globalAlpha;
        try {
          if (op.el.alpha !== undefined) ctx.globalAlpha = op.el.alpha;
          ctx.fillStyle = css(op.el.color);
          ctx.fillRect(op.el.box.x, op.el.box.y, op.el.box.w, op.el.box.h);
        } finally {
          ctx.globalAlpha = prev;
        }
        painted += 1;
        break;
      }
      case 'dial-image': {
        const image = assets.imageAt(op.setNo, op.imageIdx);
        if (!image?.drawable) break;
        ctx.save();
        ctx.translate(op.x, op.y);
        ctx.rotate(op.angle * Math.PI / 180);
        ctx.drawImage(image.drawable, -(image.w >> 1), -(image.h >> 1));
        ctx.restore();
        painted += 1;
        break;
      }
      case 'blit': {
        const img = assets.imageAt(op.el.setNo, op.el.imgNo);
        // A missing (uncached) image is the engine's silent skip (`cflGraphics::
        // DrawImage` @0x195ce0 resolves a NULL set to nothing), never a throw out
        // of the frame loop (P5-GB; INVARIANT).
        if (!img) break;
        // [p5-HB] The frozen blit planner takes sx/sy/sw/sh/dx/dy (draw.js
        // `describeRoP5Blit`); an el published as {setNo,imgNo,box,fx} draws the
        // WHOLE image at the box origin — the engine's `DrawImg @0x18161d`
        // native-size shape (the FX scale applies to the whole source,
        // `scaleRoP5Size @0x181654`). Feeding `box` into the planner left every
        // field `image` element and every clue-layer blit painting NOTHING
        // (req.sw undefined -> a degenerate empty draw), so the layer looked
        // mounted while it silently drew zero pixels.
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
        paintRoP5Blit(ctx, blit, img.drawable);
        painted += 1;
        break;
      }
      case 'clip': {
        // [p5-S03] DrawImgClip @0x1817a4 (the DrawTimerNumber digit strip):
        // a source-rect blit; a missing image is the engine's silent skip.
        const img = assets.imageAt(op.el.setNo, op.el.imgNo);
        if (!img) break;
        const blit = describeRoP5Blit({
          imgW: img.w,
          imgH: img.h,
          set: op.el.setNo,
          imgNo: op.el.imgNo,
          sx: op.el.sx,
          sy: op.el.sy,
          sw: op.el.sw,
          sh: op.el.sh,
          dx: op.el.box.x,
          dy: op.el.box.y,
          align: op.el.align ?? 0,
          fx: op.el.fx,
        });
        paintRoP5Blit(ctx, blit, img.drawable);
        painted += 1;
        break;
      }
      case 'char':
      case 'marker': {
        painted += paintSpriteOp(ctx, op, assets);
        break;
      }
      case 'sprite': {
        painted += paintSpriteOp(ctx, { x: op.x, y: op.y, sprite: op.sprite, alpha: op.alpha }, assets);
        break;
      }
      case 'minigame-label': {
        // Native form labels (montage): EFont slot 1 (@0x181a28) whose
        // loaded size is not byte-pinned; layout + paint share the
        // proven default size (flSetSize(0) -> 14 @0x1d3830) so the
        // boot measure (14px canvas) centres exactly as laid out.
        const rect = op.rect;
        const font = { height: 14, lineHeight: 0, letterSpace: 0 };
        const centered = op.align === 0x12;
        const text = layoutRoP5Text(op.bytes, rect.x + (centered ? rect.w >> 1 : 0),
          rect.y + (centered ? rect.h >> 1 : 0), op.align, font, assets.measure, rect.w);
        painted += paintRoP5Text(ctx, text, {
          size: 14, family: 'RoP5NanumGothic, sans-serif',
          fill: css(op.color), stroke: css(op.outline),
        });
        break;
      }
      case 'fore': {
        painted += paintScratchFore(ctx, op, assets);
        break;
      }
      case 'fade': {
        const prev = ctx.globalAlpha;
        try {
          ctx.globalAlpha = op.alpha ?? 1;
          ctx.fillStyle = css(op.color);
          ctx.fillRect(op.rect.x, op.rect.y, op.rect.w, op.rect.h);
        } finally {
          ctx.globalAlpha = prev;
        }
        painted += 1;
        break;
      }
      case 'flashlight': {
        painted += paintRoP5FlashLight(ctx, op);
        break;
      }
      case 'cutin-art': {
        painted += paintRoP5CutInArt(ctx, op, assets);
        break;
      }
      case 'closeup-art': {
        painted += paintRoP5CloseupArt(ctx, op, assets);
        break;
      }
      case 'staffLine': {
        painted += paintRoP5Staff(ctx, { ops: [op] }, assets);
        break;
      }
      case 'print': {
        painted += paintPrintOp(ctx, op, assets);
        break;
      }
      case 'name': {
        painted += paintNameOp(ctx, op, plan, assets);
        break;
      }
      case 'choice': {
        paintChoiceOp(ctx, op, plan, assets);
        painted += 1;
        break;
      }
      case 'timeup': {
        // The plan ops (screens.js roP5TimeUpPlan): a dim rect + centred
        // strings in the hit rects. Text paints through the dialogue
        // painter (the engine's DrawString @0x1415a0 shape); a missing
        // string paints nothing, never a throw out of the frame loop.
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
        break;
      }
      default:
        painted += paintExtendedSceneOp(ctx, op, plan, assets);
    }
  }
  return painted;
}

const SCENE_MEASURE_FALLBACK = (_b, _pos, len) => (len >= 3 ? 16 : 8);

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

function paintMonoOp(ctx, op, plan, assets) {
  const m = op.mono;
  if (typeof ctx.fillText !== 'function') return 0;
  const fullBytes = UTF8_ENCODER.encode(String(m.text ?? ''));
  const bytes = m.charCount != null ? sliceVisibleTaggedBytesRoP5(fullBytes, Math.max(0, m.charCount | 0)) : fullBytes;
  if (bytes.length === 0) return 0;
  const alphaUnit = m.alphaPct != null ? 'pct' : (Number.isFinite(m.alpha) && m.alpha >= 0 && m.alpha <= 1 ? 'unit01' : 'pct');
  const alpha = normalizePercentAlpha(m.alphaPct ?? m.alpha, alphaUnit);
  if (alpha <= 0) return 0;
  const h = m.font?.height ?? 14;
  const lh = m.font?.lineHeight ?? 0;
  const font = { height: h, lineHeight: lh, size: h, family: m.font?.family ?? 'RoP5NanumGothic, sans-serif' };
  const measure = assets.measure ?? SCENE_MEASURE_FALLBACK;
  const layout = layoutRoP5Dialogue(bytes, { maxWidth: plan.viewW - 40, measure, patchPolicy: op.patchPolicy });
  if (layout.lines.length === 0) return 0;
  const totalH = lineHeightRoP5(h, lh, layout.lines.length);
  const y0 = m.y ?? Math.max(0, (plan.viewH >> 1) - (totalH >> 1));
  return paintRoP5Dialogue(ctx, {
    bytes,
    layout,
    anchor: { x: m.x ?? (plan.viewW >> 1), y: y0, align: 0x0a },
    font,
    style: { fill: 0xffffffff, outline: 0xff000000 },
    alpha,
    measure,
    patchPolicy: op.patchPolicy,
  }) > 0 ? 1 : 0;
}

function paintMapNameOp(ctx, op, assets) {
  if (typeof ctx.fillText !== 'function' || !op.text || op.alpha <= 0) return 0;
  const measure = assets.measure ?? SCENE_MEASURE_FALLBACK;
  const font = { height: 16, lineHeight: 0, letterSpace: 0 };
  const r = op.rect;
  const bytes = UTF8_ENCODER.encode(op.text);
  const layout = layoutRoP5Text(bytes, r.x + (r.w >> 1), r.y, 0x0a, font, measure, r.w);
  paintRoP5Text(ctx, layout, {
    size: font.height,
    family: 'RoP5NanumGothic, sans-serif',
    fill: '#ffffff',
    stroke: '#353535',
    alpha: op.alpha,
  });
  return 1;
}

function paintScreenFxOverlay(ctx, op, plan) {
  const { viewW: W, viewH: H } = plan;
  const fx = op.fx ?? {};
  const unit = Number.isFinite(fx.alpha) && fx.alpha > 0 && fx.alpha < 1 ? 'unit01' : 'pct';
  const alpha01 = normalizePercentAlpha(fx.alpha, unit) / 100;
  if (op.mode === 'frame') {
    const h = Math.max(0, Math.min(H >> 1, fx.size ?? 60));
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
  const styles = {
    flashback: { op: 'overlay', color: '#ffffff', alpha: alpha01 * 0.75 },
    negative: { op: 'difference', color: '#ffffff', alpha: alpha01 },
    gray: { op: 'saturation', color: '#808080', alpha: alpha01 },
    blur: { op: 'lighter', color: '#d8e0ec', alpha: Math.min(0.28, alpha01 * 0.18) },
  };
  const cfg = styles[op.mode];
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

function paintExtendedSceneOp(ctx, op, plan, assets) {
  switch (op.kind) {
    case 'bgeffect-rect':
      return paintRoP5BgEffectOp(ctx, op);
    case 'item-cursor':
    case 'cursor':
      return paintRoP5Cursor(ctx, op, assets);
    case 'mono':
      return paintMonoOp(ctx, op, plan, assets);
    case 'mapname':
      return paintMapNameOp(ctx, op, assets);
    case 'screenfx-overlay':
      return paintScreenFxOverlay(ctx, op, plan);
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

