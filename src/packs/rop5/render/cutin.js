/** RoP5 (회색도시) CUT-IN (op197..200) and CLOSE-UP (op201) surfaces.
 *
 * Everything below is settled from the guest binary bytes
 * (`.analysis/rop5/native/assets/guest/libmyst.original.arm32`, THUMB) and
 * the shipped data (`public/assets5`), record: `.analysis/rop5/audit/BB-cutin.md`.
 *
 * Family (`cGameInGameEvent`):
 * - install  SetCutIn(short,short,signed char) @0x1417c5 (ops 197..200: the
 *   installer case @0x112b9e tails `b.w #0x1417c4` with r1 = op-197, r2 =
 *   u16@8, r3 = s8@10) / SetCloseup(bool,short) @0x141dd5 (op201, case
 *   @0x112bd2: r1 = u16@8, r2 = u16@0xa)
 * - poll     ProcCutIn @0x1418d5 (done = u8[ev+0x20c] == 0, and it calls
 *   InitCutIn @0x141769 whenever the print typing byte u8[ev+8] != 0) and
 *   ProcCloseup @0x141e19 (done = !u8[ev+0x20d] || s16[sprite+0xc] <= 0)
 * - draw     DrawCutIn @0x141bd5 (+ the per-style helpers DrawCutInAttack
 *   @0x1418ed / DrawCutInDef @0x1419fd / DrawCutInSpecial @0x141a99 /
 *   DrawCutInEye @0x141b5d) and DrawCloseup @0x141e35, at the Render stages
 *   @0x149908 / @0x1498ea (K-scene §1.2) — INSIDE the state-1 event render,
 *   over the slm background, under the fade tail-pass; the dialogue/choice UI
 *   forms draw above everything.
 *
 * Event fields (cGameInGameEvent, all stores cited in BB-cutin §1/§2):
 *   +0x204 s8  cut-in style (op-197; InitCutIn arms -1 @0x1417a2-ae)
 *   +0x206 s16 cut-in character id (busy guard slot, Init -1)
 *   +0x208 s8  operand s8@10 (side: 0 = art enters from the left pair)
 *   +0x209 u8  tick (frames; ++@0x141cf0-0x141d04, wraps when sxtb > 99)
 *   +0x20a s16 art IMAGE set (CHARACTER row + 0x28 + 2*style, -1 = none)
 *   +0x20c u8  cut-in active
 *   +0x1fc/+0x200 sprites (SetSprite @0x1814cc, set = u16[SET_40 + 0x38 +
 *              4*style], imgNo = side ? u16[+0x56]/[+0x52] : u16[+0x4e]/[+0x4a])
 *   +0x20d u8  closeup active   +0x20e s16 closeup id (SET_22 row)
 *   +0x210     closeup sprite   +0x214 s8 art blend percent (0..100)
 *
 * The DrawImg overload every cut-in/close-up art uses is
 * `GameUtilDraw::DrawImg @0x1816b5` (Essssiais): (drawutil, s16 setNo,
 * s16 imgNo, s16 x, s16 y, int align, s8 alphaPercent, int flip, s16
 * scalePercent) -> SetTBLIT_FX @0x1813c1 (alpha -> AddParamBlendAlpha
 * @0x1b2858, scale -> SetScale2D @0x1b1728 skipped at 100) -> DrawImg
 * @0x18161d -> cGameImageSet::DrawImageImpl @0x191d1b. [p5-S14] P5-C70: the
 * 3rd argument is the IMAGE index — DrawImg @0x18163e calls the set's vptr
 * +0x28 = cGameImageSet::GetImage(int) @0x191001 (vtable @0x2ac878; the ctor
 * stores vtable+8 @0x19165c) — so art A is image 0 and art B image 1 (every
 * pair-art set ships 2 images, every eye set 1: image-index.json); the 8th
 * argument is the mirror flag DrawImageImpl ORs into tBLIT_FX+4 as bit 2
 * (`orr r2,r6,r2,lsl #2` @0x191d2c), and every cut-in helper passes
 * `side != 0` (DrawCutIn r8 @0x141c1c-22 -> [sp+0xc]). Every shipped caller
 * passes scale 100 (native size); alpha is the per-frame percent; the
 * cut-in align 9 shifts nothing (h: bit1 centre / bit2 right, v: bit4
 * centre / bit5 bottom, @0x181672-94).
 */
import {
  CFL_ALIGN_HCENTRE as ROP5_ALIGN_HCENTRE,
  describeCflBlit as describeRoP5Blit,
  paintCflBlit as paintRoP5Blit,
} from '../../../platform/primitives/cfl-draw.js';
import { freshRoP5Anim, describeRoP5NextCut } from '../core/sprite-anim.js';
import { PackError } from '../../../platform/primitives/errors.js';
import { applyRoP5Patch } from '../core/patches/policy.js';

function fail(kind, message) {
  throw new PackError('ROP5_CUTIN', `rop5-cutin/${kind}: ${message}`, { pack: 'rop5', kind });
}

// ---------------------------------------------------------------------------
// tables helpers (SET_40 parameter row 0, CHARACTER sheet, SET_22 sheet)
// ---------------------------------------------------------------------------

const u16At = (rows, offset) =>
  new DataView(rows.buffer, rows.byteOffset, rows.byteLength).getUint16(offset, true);
const i16At = (rows, offset) =>
  new DataView(rows.buffer, rows.byteOffset, rows.byteLength).getInt16(offset, true);
const i8At = (rows, offset) =>
  new DataView(rows.buffer, rows.byteOffset, rows.byteLength).getInt8(offset);

/** Shipped defaults for the cited SET_40 row-0 slots (byte-verified against
 * `public/assets5` xlsx SET_40 u16 reads: @0x38=223 @0x3c=254 @0x40=255
 * @0x44=222 (cut-in sprite sets, style order), @0x4a=1 @0x4e=0 @0x52=3
 * @0x56=2 (sprite imgNos: s2 side0=+0x4a, s1 side0=+0x4e, s2 side1=+0x52,
 * s1 side1=+0x56), @0x58=14 (closeup sprite set), @0x5a=0 (closeup loop
 * action = ProcCloseup done arm), @0x5e=1 (show action), @0x62=2 (hide
 * action)). */
const SET40_DEFAULTS = Object.freeze({
  spriteSet: [223, 254, 255, 222], // u16[+0x38 + 4*style] @0x141822/34/46/58
  img1: [0, 2], // side0: u16[+0x4e], side1: u16[+0x56] (@0x14180a/0x141812)
  img2: [1, 3], // side0: u16[+0x4a], side1: u16[+0x52] (@0x141806/0x14180e)
  closeupSet: 14, // u16[+0x58] (@0x141daa)
  closeupLoop: 0, // s8[+0x5a] (@0x141f24)
  closeupShow: 1, // s8[+0x5e] (@0x141df0)
  closeupHide: 2, // s8[+0x62] (@0x141e02)
});

function set40(tables) {
  const rows = tables?.sheets?.SET_40?.rows;
  if (!rows || rows.byteLength < 0x64) return { ...SET40_DEFAULTS, fromData: false };
  return {
    spriteSet: [0x38, 0x3c, 0x40, 0x44].map((o) => u16At(rows, o)),
    img1: [u16At(rows, 0x4e), u16At(rows, 0x56)],
    img2: [u16At(rows, 0x4a), u16At(rows, 0x52)],
    closeupSet: u16At(rows, 0x58),
    closeupLoop: i8At(rows, 0x5a),
    closeupShow: i8At(rows, 0x5e),
    closeupHide: i8At(rows, 0x62),
    fromData: true,
  };
}

/** op -> style: SetCutIn is shared by ops 197..200 and the installer passes
 * `sxth(op - 197)` (case @0x112bbc `subs r6,#0xc5` + @0x112bc6 `sxth r1`). */
export const ROP5_CUTIN_STYLE_OF_OP = Object.freeze({
  197: 0, 198: 1, 199: 2, 200: 3,
});
export const ROP5_CUTIN_STYLES = Object.freeze(['attack', 'def', 'special', 'eye']);

/** CHARACTER (SET_06) cut-in art columns (`SetCutIn` @0x141830/42/54/66:
 * `ldrh [row, #0x28/0x2a/0x2c/0x2e]`, row = char * 52 via @0x141828 smulbb). */
export const ROP5_CUTIN_ART_COL = 0x28;
export const ROP5_CHARACTER_STRIDE_CUTIN = 0x34; // 52 (@0x141826 movs r3,#0x34)

/**
 * The cut-in art IMAGE set for (char, style): CHARACTER u16[row + 0x28 +
 * 2*style]. Null (engine silent-reject, `cmp r0,r6; ble @0x1418c8` @0x1417e6
 * on the SET_06 row count = 53, and the -1 art guard @0x141872) for an out
 * of range char or a char with no art for that style.
 */
export function roP5CutInArtSet(tables, char, style) {
  if (!Number.isInteger(style) || style < 0 || style > 3) {
    fail('cutin-style', `style ${style} (0..3 via op-197)`);
  }
  const sheet = tables?.sheets?.SET_06;
  if (!sheet) fail('cutin-sheet', 'CHARACTER (set 6) missing');
  if (!Number.isInteger(char) || char < 0 || char >= sheet.count) return null;
  const art = i16At(sheet.rows, char * sheet.stride + ROP5_CUTIN_ART_COL + style * 2);
  return art < 0 ? null : art;
}

/**
 * Engine install reducer `SetCutIn(style, char, side)` @0x1417c5. Returns
 * null for EVERY silent-reject path (busy slot [0x206] != -1 @0x1417d6,
 * char >= 53 @0x1417e8, art == -1 @0x141878), else the record. With art == -1
 * the engine still consumes the slot (it stores [0x206] first, @0x1417ee,
 * and never reaches the 0x20c store) — that "armed but inert" case is the
 * faithful null-with-slot: the model reports it via `slotTaken` so the mount
 * clears on the next skip exactly like InitCutIn @0x141769 does.
 */
export function roP5SetCutIn(tables, { busy = false, style = 0, char = 0, side = 0 } = {}) {
  if (busy) return null; // @0x1417ca-1417d6: s16[+0x206] != -1 -> reject
  const art = roP5CutInArtSet(tables, char, style);
  if (art === null) {
    const sheet = tables?.sheets?.SET_06;
    const outOfRange = !Number.isInteger(char) || char < 0 || (sheet && char >= sheet.count);
    return outOfRange ? null : { slotTaken: true, art: null };
  }
  const s40 = set40(tables);
  const s = side !== 0 ? 1 : 0; // uxtb store @0x1417ec, sxtb reads @0x1417f8
  return {
    style,
    styleName: ROP5_CUTIN_STYLES[style],
    char,
    side: s,
    art,
    spriteSet: s40.spriteSet[style],
    img1: s40.img1[s],
    img2: s40.img2[s],
  };
}

/**
 * Black backdrop alpha (`FillFullAlphaRect(..., [sp]=0x50)` @0x141c50-66 and,
 * only for style 0, AGAIN inside DrawCutInAttack @0x141924-30 on EVERY frame:
 * the `bgt` @0x141916 only zeroes the slide). [p5-S14] The argument is a
 * PERCENT: FillFullAlphaRect seeds tBLIT_FX+0x13 = 100 (@0x181822) and
 * AddParamBlendAlpha stores the argument there (@0x1b28a0), so 0x50 = 0.8 per
 * pass (the S13 QTE dim 0x3c = 0.6 reads the same byte).
 */
export const ROP5_CUTIN_DIM_ALPHA = 0x50;
/** Art draw window: tick <= 0x20 (DrawCutInAttack @0x141954 bgt,
 * DrawCutInDef @0x141a34, DrawCutInSpecial @0x141acc; the eye style instead
 * uses the window [6, 0x28] @0x141b6a-74 `subs #6 / uxtb / cmp #0x22`). */
export const ROP5_CUTIN_ART_TICK = 0x20;
export const ROP5_CUTIN_EYE_LO = 6;
export const ROP5_CUTIN_EYE_HI = 0x28; // lo + 0x22
/** Tick wrap: ++ per DRAW (@0x141cf0-@0x141d04), reset when sxtb(tick) > 99. */
export const ROP5_CUTIN_TICK_WRAP = 0x63;

/**
 * The per-frame draw percent (`r5` of DrawCutIn @0x141c2c-@0x141c4e — fed to
 * the art DrawImg alpha slot): style 3 = constant 100; otherwise
 * tick <= 2 -> (tick+1)*25, tick <= 29 -> 100, else uxtb(57 - 25*tick).
 * The ramp is fade-IN (25/50/75/100) then fade-OUT (75/50/25/0 at ticks
 * 30..33); the >32 window already skips the art draws, so the wrapped tail
 * never reaches the screen.
 */
export function roP5CutInFadePct(style, tick) {
  if (style === 3) return 100; // @0x141c4e movs r5,#0x64 (the `cmp r3,#3; beq` arm @0x141c26)
  const t = tick & 0xff;
  const s = t << 24 >> 24;
  if (s <= 2) return ((s + 1) * 0x19) & 0xff; // @0x141c36-3a
  if (s <= 0x1d) return 100; // @0x141c3e-40
  return (((57 - 25 * s) % 256) + 256) % 256; // @0x141c42-4a (mvn #0x18 -> -25)
}

/**
 * Art slide offsets per style (x,y in surface px, W=960/H=640 reference).
 * Formulas are the raw helper arithmetic, cited per line:
 * - attack (DrawCutInAttack @0x14195e-@0x1419ac): t = (tick<=0x20 ? tick : 0),
 *   negated when side!=0 (@0x14191c-20); A x = W/2 - 0x1bd + t,
 *   B x = side0 ? W/2 + 0x23 + t : W/2 - 0x203 + t (@0x1419a0-aa);
 *   both y = H/2 - 0x98 (@0x14196a).
 * - def (DrawCutInDef @0x141a1a-@0x141a78): t as above (NOT negated @0x141a24);
 *   x = side0 ? W/2 - 0x75 : W/2 - 0x7d; A y = t + H/2 - 0x173,
 *   B y = t + H/2 + 0x4f (@0x141a46-4c).
 * - special (DrawCutInSpecial @0x141ace-@0x141b38): slide = +-tick*2
 *   (@0x141ace); A x = side0 ? W/2 - 0x1e9 + slide : W/2 + 0x27 + slide;
 *   B x = side0 ? W/2 - 0x27 + slide : W/2 - 0x19b + slide (@0x141b1e-2a);
 *   both y = H/2 - 0xc7 - tick (@0x141aec-af2).
 * - eye (DrawCutInEye @0x141b60-@0x141baa): only while uxtb(tick-6) <= 0x22
 *   (@0x141b6a-74); r6 = 1 - side (`rsbs` @0x141b76, a borrow -> 0), so
 *   side0 x = 2*(tick - 6) + (W/2 - 0x128) (@0x141b84-86, @0x141b96) slides
 *   RIGHT from 184 and side1 x = (12 - 2*tick) + (W/2 - 0xa0) (@0x141b8a-8c,
 *   @0x141b9c) slides LEFT from 320 (960 wide; both reach 252 at tick 40);
 *   y = H/2 - 0x76 (@0x141ba2). [p5-S14] P5-C70 F-01: the arms were swapped.
 */
export function roP5CutInArtPositions(style, tick, side, viewW = 960, viewH = 640) {
  const hw = viewW >> 1;
  const hh = viewH >> 1;
  const s = side !== 0 ? 1 : 0;
  if (style === 0) {
    const t = (tick & 0xff) <= ROP5_CUTIN_ART_TICK ? (s ? -(tick & 0xff) : tick & 0xff) : 0;
    // A base: side0 W/2-0x1bd (@0x14195e-62 `sub #0x1bc; subs #1`), side1
    // W/2-0x23 (@0x141966 `sub r3,r5,#0x23`); B base: side0 W/2+0x23
    // (@0x1419a2), side1 W/2-0x203 (@0x1419a6-aa).
    return [
      { x: ((s ? hw - 0x23 : hw - 0x1bd) + t) << 16 >> 16, y: (hh - 0x98) << 16 >> 16 },
      { x: ((s ? hw - 0x203 : hw + 0x23) + t) << 16 >> 16, y: (hh - 0x98) << 16 >> 16 },
    ];
  }
  if (style === 1) {
    const t = (tick & 0xff) <= ROP5_CUTIN_ART_TICK ? tick & 0xff : 0;
    const x = (s ? hw - 0x7d : hw - 0x75) << 16 >> 16;
    return [
      { x, y: (t + hh - 0x173) << 16 >> 16 },
      { x, y: (t + hh + 0x4f) << 16 >> 16 },
    ];
  }
  if (style === 2) {
    const t = tick & 0xff;
    const slide = (s ? -2 * t : 2 * t) << 16 >> 16;
    return [
      { x: ((s ? hw + 0x27 : hw - 0x1e9) + slide) << 16 >> 16, y: (hh - 0xc7 - t) << 16 >> 16 },
      { x: ((s ? hw - 0x19b : hw - 0x27) + slide) << 16 >> 16, y: (hh - 0xc7 - t) << 16 >> 16 },
    ];
  }
  if (style === 3) {
    const t = tick & 0xff;
    const x = s
      ? (12 - 2 * t + hw - 0xa0) << 16 >> 16 // side != 0: r6 == 0 -> @0x141b8a / @0x141b9c
      : (2 * (t - ROP5_CUTIN_EYE_LO) + hw - 0x128) << 16 >> 16; // side 0: r6 == 1 -> @0x141b84 / @0x141b96
    return [{ x, y: (hh - 0x76) << 16 >> 16 }];
  }
  fail('cutin-style', `style ${style}`);
}

/** Bounded wait for an in-flight sprite-set load: 180 frames = 6 s at 30 Hz.
 * A real cache load lands well inside this; a refused/absent set releases the
 * park rather than deadlocking the VM thread forever. */
export const ROP5_CUTIN_PENDING_WAIT_LIMIT = 180;

function holdPendingStep(model, waiting) {
  if (!waiting) return null;
  const waitTicks = (Number.isFinite(model?.waitTicks) ? model.waitTicks : 0) + 1;
  if (waitTicks >= ROP5_CUTIN_PENDING_WAIT_LIMIT) {
    return {
      model: { ...model, active: false, torn: true, waitTicks },
      done: true,
    };
  }
  return { model: { ...model, waitTicks }, done: false };
}

/**
 * Fresh cut-in model (post-install state; `record` = a `roP5SetCutIn` result
 * without `slotTaken`). The two sprites animate through the FROZEN
 * `describeRoP5NextCut` when the mount injects `cutData` per step; without
 * art the anim "ends" immediately, exactly like the engine drawing a sprite
 * with no frame data (IsEnd @0x192a46 on an unwrapped empty list).
 */
export function createRoP5CutIn(record, { cutData1 = null, cutData2 = null } = {}) {
  if (!record || record.art == null || record.slotTaken) {
    fail('cutin-record', 'roP5SetCutIn record (installed, art resolved) required');
  }
  const anim1 = freshRoP5Anim(record.img1);
  const anim2 = freshRoP5Anim(record.img2);
  return {
    ...record,
    active: true, // [0x20c]=1 @0x141896
    tick: 0, // [0x209]=0 @0x1417fe
    waitTicks: 0, // bounded async sprite-load hold
    anim1,
    anim2,
    // [p5-S14] P5-C70 F-06: the attack frame draws each sprite TWICE and every
    // mode-1 DrawSprite paints the CURRENT cut, then NextCuts (cGameSprite::Draw
    // @0x192ae6-ec), so the second draw shows the state one NextCut later.
    anim1b: cutData1 ? describeRoP5NextCut(cutData1, anim1).state : anim1,
    anim2b: cutData2 ? describeRoP5NextCut(cutData2, anim2).state : anim2,
    torn: false,
  };
}

/**
 * One DRAW frame + the poll effects, in engine order:
 * `DrawCutIn` @0x141bd5 (dim, sprite1, helper, sprite2 tail, tick++, IsEnd)
 * and `ProcCutIn` @0x1418d5 (skip -> InitCutIn). `cutData1`/`cutData2` are
 * the parsed sprite DATA records (`spriteSet(setNo).spriteDatas[img]`) for
 * the two sprites; omit them and the sprites hold frame 0 (paint) but the
 * model never self-ends (the host ends it via skip, exactly like the engine
 * gate @0x141c26 when a sprite cannot resolve frames). `skip` is u8[event+8].
 */
function cutInDataOr(cutData, cutDataSpecific) {
  return cutDataSpecific !== undefined ? cutDataSpecific : cutData;
}

function cutInPendingWait(data1, data2, pending, loading) {
  return pending === true || loading === true
    || data1 === undefined || data2 === undefined;
}

function advanceCutInSprites(data1, data2, anim1, anim2, times) {
  let a1 = anim1;
  let a2 = anim2;
  let ended = false;
  for (let i = 0; i < times; i += 1) {
    const r1 = describeRoP5NextCut(data1, a1);
    a1 = r1.state;
    if (r1.state.endFlag) ended = true;
    const r2 = describeRoP5NextCut(data2, a2);
    a2 = r2.state;
  }
  return { a1, a2, ended };
}

function advanceCutInTick(tick) {
  // tick++ @0x141cf0-04; sxtb > 0x63 resets to 0 @0x141cfc-141d04.
  const next = (tick + 1) & 0xff;
  return (next << 24 >> 24) > ROP5_CUTIN_TICK_WRAP ? 0 : next;
}

function cutInNextCutAnim(data, anim) {
  return data ? describeRoP5NextCut(data, anim).state : anim;
}

export function stepRoP5CutIn(model, opts = {}) {
  if (!model || model.torn) return { model: model && model.torn ? model : null, done: true };
  const {
    skip = false,
    cutData = undefined,
    cutData1 = undefined,
    cutData2 = undefined,
    pending = false,
    loading = false,
    patchPolicy = null,
  } = opts ?? {};
  if (skip) {
    // ProcCutIn @0x1418d8-1418dc: u8[ev+8] != 0 -> InitCutIn -> torn, done.
    return { model: { ...model, active: false, torn: true, waitTicks: 0 }, done: true };
  }
  const data1 = cutInDataOr(cutData, cutData1);
  const data2 = cutInDataOr(cutData, cutData2);
  const waiting = cutInPendingWait(data1, data2, pending, loading);
  const held = holdPendingStep(model, waiting);
  if (held) return held;
  const singleDraw = model.style === 0
    && applyRoP5Patch(patchPolicy, 'ROP5-B05', 'cutin.stepAttackSingleSpeed', { tick: model.tick });
  const times = model.style === 0 && !singleDraw ? 2 : 1;
  const { a1, a2, ended } = advanceCutInSprites(data1, data2, model.anim1, model.anim2, times);
  const tick = advanceCutInTick(model.tick);
  // [p5-S14] F-06: the next attack frame's second draws (one NextCut past a1/a2).
  const anim1b = cutInNextCutAnim(data1, a1);
  const anim2b = cutInNextCutAnim(data2, a2);
  // IsEnd(sprite1) @0x141d08-141d18 -> InitCutIn (tear down, active=0).
  if (ended) {
    return {
      model: { ...model, active: false, torn: true, tick, waitTicks: 0, anim1: a1, anim2: a2, anim1b, anim2b },
      done: true,
    };
  }
  return { model: { ...model, tick, waitTicks: 0, anim1: a1, anim2: a2, anim1b, anim2b }, done: false };
}

/** `ProcCutIn`'s done mapping (re-read @0x1418d5 this round): done = u8[ev+
 * 0x20c]^1 (@0x1418e4 `eor r0,#1`); u8[ev+8] (skip) calls InitCutIn @0x1418dc
 * which zeroes [0x20c] (@0x1417b8). Independently: `DrawCutIn` tears it via
 * InitCutIn when sprite[0x1fc] `IsEnd` wraps (@0x141d0c `bl #0x192a46`; `cbz`
 * @0x141d10 -> only ended reaches the InitCutIn tail @0x141d12). The model's
 * two release legs are `stepRoP5CutIn`'s `skip` (line above) and the sprite-1
 * `endFlag` wrap — BOTH map to `active:false` here. */
export function roP5CutInDone(model) {
  return !model || model.active === false;
}

/**
 * Plan one painted cut-in frame in engine draw order (DrawCutIn @0x141bd5,
 * run as guest code under Unicorn for every style / side / tick, S14 design
 * §1.1). `model` is a `createRoP5CutIn` model; plan is pure and reads the
 * CURRENT tick, matching the engine drawing before the increment. Ops:
 *  - {kind:'rect'} the black dim, 0x50 PERCENT = 0.8 (@0x141c50-66); the
 *    attack helper stacks a SECOND, unconditional dim (@0x141924-30);
 *  - {kind:'sprite'} the SET_40 overlay sprites centred (W/2,H/2): sprite 1
 *    (@0x141c7e), (attack) sprite 1 again one NextCut later (@0x14194c), ...,
 *    sprite 2 (attack: helper tail @0x1419ec, else DrawCutIn tail @0x141cec)
 *    and (attack) sprite 2 again one NextCut later (@0x141cec);
 *  - {kind:'cutin-art'} the CHARACTER art: image 0 (art A) and image 1 (art
 *    B; the eye draws image 0 only), mirrored (flip 1) when side != 0, at the
 *    roP5CutInArtPositions slide and the roP5CutInFadePct percent.
 */
export function planRoP5CutIn(model, viewW = 960, viewH = 640, patchPolicy = null) {
  if (!model || model.active !== true) return [];
  const hw = viewW >> 1;
  const hh = viewH >> 1;
  const ops = [];
  const dim = () => ops.push({
    stage: 'cutin',
    kind: 'rect',
    el: { box: { x: 0, y: 0, w: viewW, h: viewH }, color: 0xff000000, alpha: ROP5_CUTIN_DIM_ALPHA / 100 },
  });
  const sprite = (anim) => ops.push({
    stage: 'cutin', kind: 'sprite', x: hw, y: hh,
    sprite: { setNo: model.spriteSet, dataIdx: anim.dataIdx, cutIdx: anim.cutIdx, tick: anim.tick },
  });
  const style = model.style;
  const t = model.tick & 0xff;
  const dupAttack = style === 0
    && !applyRoP5Patch(patchPolicy, 'ROP5-B05', 'cutin.planAttackSingleDraw', { tick: t });
  dim(); // FillFullAlphaRect(0,0,0,0x50) @0x141c50-66
  sprite(model.anim1); // DrawSprite([0x1fc], W/2, H/2, 1) @0x141c6a-7e
  if (dupAttack) {
    dim(); // DrawCutInAttack @0x141924-30 (strict-original double dim)
    sprite(model.anim1b ?? model.anim1); // strict-original double sprite draw
  }
  const artWindowOpen = style === 3
    ? t >= ROP5_CUTIN_EYE_LO && (t - ROP5_CUTIN_EYE_LO) <= 0x22
    : t <= ROP5_CUTIN_ART_TICK;
  if (artWindowOpen) {
    const alpha = roP5CutInFadePct(style, t) / 100;
    const flip = model.side ? 1 : 0; // DrawImg [sp+0xc] = (side != 0) @0x141c1c-22 -> tBLIT_FX+4 bit 2 @0x191d2c
    roP5CutInArtPositions(style, t, model.side, viewW, viewH).forEach((pos, imgNo) => {
      ops.push({ stage: 'cutin', kind: 'cutin-art', setNo: model.art, imgNo, x: pos.x, y: pos.y, alpha, flip });
    });
  }
  sprite(model.anim2); // DrawCutIn tail @0x141cd8-ec
  if (dupAttack) sprite(model.anim2b ?? model.anim2);
  return ops;
}

/** Paint a cut-in art op (an IMAGE set at native size + blend percent).
 * A missing set paints NOTHING and is silently skipped, exactly like the
 * engine's unloaded-set early-out (the sprite `Draw @0x192aac` NULL-frame
 * skip; K §3) — never a throw out of the frame loop. */
export function paintRoP5CutInArt(ctx, op, assets) {
  const img = assets?.imageAt?.(op.setNo, op.imgNo);
  if (!img || !img.drawable || !img.w || !img.h) return 0;
  const blit = describeRoP5Blit({
    imgW: img.w,
    imgH: img.h,
    set: op.setNo,
    imgNo: op.imgNo,
    sx: 0,
    sy: 0,
    sw: img.w,
    sh: img.h,
    dx: op.x,
    dy: op.y,
    flip: op.flip ?? 0, // [p5-S14] DrawImg's mirror argument (side != 0) -> tBLIT_FX+4 bit 2 @0x191d2c
    fx: { flags: 0, alpha: Math.round(op.alpha * 100) },
  });
  if (!blit.draw) return 0;
  return paintRoP5Blit(ctx, blit, img.drawable);
}

// ---------------------------------------------------------------------------
// CLOSE-UP (op201 SetCloseup @0x141dd5, DrawCloseup @0x141e35,
//           ProcCloseup @0x141e19, ChangeCloseupMot @0x141d89)
// ---------------------------------------------------------------------------

/** SET_22 row layout: stride 4, the u16 at row*4 IS the close-up art IMAGE
 * set (`DrawCloseup` @0x141ede `ldr r2,[r2,#0x44]` (xls SET_22 storage,
 * `ROP5_SET_FIELDS[22].field`) + @0x141ee2 `ldrh sb,[r2,r3,lsl#2]`; shipped
 * count 76, ids 0..54 in the corpus). */
export function roP5CloseupArtSet(tables, id) {
  const sheet = tables?.sheets?.SET_22;
  if (!sheet) fail('closeup-sheet', 'SET_22 missing');
  if (!Number.isInteger(id) || id < 0 || id >= sheet.count) return null; // @0x141ed0-02 silent
  const v = u16At(sheet.rows, id * sheet.stride);
  return v === 0xffff ? null : v;
}

/**
 * Engine install reducer `SetCloseup(show, id)` @0x141dd5:
 * show: [0x20e]=id, [0x20d]=1, sprite action := s8[SET_40+0x5e] (=1) via
 * ChangeCloseupMot @0x141d89 (create on set u16[SET_40+0x58] = 14,
 * @0x141da6-@0x141db2), percent [0x214] = 0 (@0x141df8);
 * hide: action := s8[SET_40+0x62] (=2), percent = 100 (@0x141e0a).
 * `busy` = the CURRENT close-up model (the engine overwrites freely; there is
 * no busy guard in SetCloseup — @0x141dde has none).
 */
export function roP5SetCloseup(tables, { show = true, id = 0, model = null } = {}) {
  const s40 = set40(tables);
  // The action ids live in `mot*` fields — do NOT name them `show`/`hide`:
  // `show` is the boolean flag of the op itself. (A prior draft of this
  // reducer let the spread collide and the walk never terminated — caught
  // by the show-walk test.)
  const base = model ?? {
    baseSet: s40.closeupSet,
    motLoop: s40.closeupLoop,
    motShow: s40.closeupShow,
    motHide: s40.closeupHide,
  };
  const art = roP5CloseupArtSet(tables, id);
  return {
    ...base,
    // [0x20d]: show SETS it (@0x141de8); hide LEAVES it alone (@0x141dde-
    // @0x141e0c writes neither 0x20d nor 0x20e) — a hide over a live model
    // stays active (the ramp-down/hide anim still draws) and only InitCloseup
    // (hide-anim IsEnd @0x141f3e) tears it.
    active: show ? true : (model ? model.active === true : false),
    id: show ? id : (model?.id ?? id), // the hide path never writes 0x20e
    show,
    art: show ? art : roP5CloseupArtSet(tables, model?.id ?? id),
    action: show ? s40.closeupShow : s40.closeupHide,
    anim: freshRoP5Anim(show ? s40.closeupShow : s40.closeupHide),
    percent: show ? 0 : 100, // [0x214] @0x141df8 / @0x141e0a
    waitTicks: 0, // bounded async sprite-load hold
    torn: !show && !model, // a hide with nothing up: no instance, silent
  };
}

/**
 * One DrawCloseup frame (`@0x141e35`, order pinned by BB-cutin §2):
 * 1. sprite advance (DrawSprite mode 1 @0x141e7c) -> when its action list
 *    wrapped (IsEnd @0x141f0e): action 1 -> ChangeCloseupMot(loop=0)
 *    @0x141f16-@0x141f2e; action 2 -> InitCloseup (tear) @0x141f32-@0x141f3e;
 * 2. percent ramp (+10 clamp 100 while action==show, -10 clamp 0 while
 *    action==hide @0x141e80-@0x141eb4).
 * `cutData` = parsed sprite DATA record for the current action.
 */
export function stepRoP5Closeup(model, opts = {}) {
  if (!model || model.active !== true) {
    return { model: model ? { ...model, active: false, torn: true } : null, done: true };
  }
  const {
    cutData = undefined,
    pending = false,
    loading = false,
    skip = false,
  } = opts ?? {};
  if (skip) {
    return { model: { ...model, active: false, torn: true, waitTicks: 0 }, done: true };
  }
  const waiting = pending === true || loading === true || cutData === undefined;
  const held = holdPendingStep(model, waiting);
  if (held) return held;
  let next = { ...model, waitTicks: 0 };
  const r = describeRoP5NextCut(cutData, next.anim);
  next = { ...next, anim: r.state };
  const ended = cutData ? r.state.endFlag === 1 : false;
  // Ramp BEFORE the transition tail (@0x141e80-@0x141eb4 runs between
  // DrawSprite and the IsEnd branch at @0x141f0a): the engine's clamp is on
  // the CURRENT frame's action.
  if (next.action === next.motShow) {
    next = { ...next, percent: Math.min(100, next.percent + 10) }; // @0x141e84-94
  } else if (next.action === next.motHide) {
    next = { ...next, percent: Math.max(0, next.percent - 10) }; // @0x141e98-@0x141eb4
  } else if (next.action === 0) {
    // [p5-S14 review] F-12: action 0 (the loop, s8[SET_40+0x5a]) falls through `cbnz r6` @0x141eb0 to
    // `movs r3,#0x64; strb [ev+0x214]` @0x141eb2-b4: the loop forces the art to 100 percent on every draw.
    next = { ...next, percent: 100 };
  }
  if (ended) {
    if (next.action === next.motShow) {
      // @0x141f16-@0x141f2e: ChangeCloseupMot(s8[SET_40+0x5a]) — restart.
      next = { ...next, action: next.motLoop, anim: freshRoP5Anim(next.motLoop) };
    } else if (next.action === next.motHide) {
      // @0x141f32-@0x141f3e: InitCloseup -> torn.
      return { model: { ...next, active: false, torn: true }, done: true };
    }
  }
  return { model: next, done: roP5CloseupDone(next) };
}

/** `ProcCloseup` @0x141e19 (re-read this round, 28 bytes): inactive
 * ([ev+0x20d]==0) -> `movs r0,#1` done @0x141e30; else `r0 = 1 -
 * s16[[ev+0x210]+0xc]` (@0x141e1e `ldr r3,[ev+0x210]`, @0x141e22 `ldrsh
 * [r3,#0xc]`, @0x141e26 `rsbs r0,r0,#1`), `it lo; movlo r0,#0` @0x141e2a-2c
 * (action>1 -> busy). So done = action <= 0: show(1) busy, LOOP(0 =
 * s8[SET_40+0x5a]) releases the thread **with the art still up** (only
 * InitCloseup @0x141d29 clears [0x20d], reached when the hide(2) anim `IsEnd`
 * wraps @0x141f32-38 -> InitCloseup); a hide(2) over a live close-up keeps
 * [0x20d]/[0x20e] (SetCloseup @0x141dde writes neither) and drains. */
export function roP5CloseupDone(model) {
  if (!model || model.active === false) return true;
  return model.action <= 0;
}

/**
 * Plan a close-up frame (`DrawCloseup` order): the set-14 sprite at
 * (W/2 - 0x12b, H/2 - 0x11e) (@0x141e64-68), then the SET_22[id] art image
 * centred at x (align 0xa) and y = H/2 - 0xf0 (@0x141ed8 `adds r7,#0x2e`),
 * alpha = percent/100 (@0x141eee-@0x141f06).
 */
export const ROP5_CLOSEUP_SPRITE_DX = 0x12b; // 0x128 + 3 (@0x141e64-68)
export const ROP5_CLOSEUP_SPRITE_DY = 0x11e; // (@0x141e70)
export const ROP5_CLOSEUP_ART_DY = 0xf0; // 0x11e - 0x2e (@0x141ed8/edc)
export const ROP5_CLOSEUP_ART_ALIGN = ROP5_ALIGN_HCENTRE | 0x08; // 0xa (@0x141eea)

export function planRoP5Closeup(model, viewW = 960, viewH = 640) {
  if (!model || model.active !== true) return [];
  const hw = viewW >> 1;
  const hh = viewH >> 1;
  const ops = [{
    stage: 'closeup',
    kind: 'sprite',
    x: hw - ROP5_CLOSEUP_SPRITE_DX,
    y: hh - ROP5_CLOSEUP_SPRITE_DY,
    sprite: {
      setNo: model.baseSet,
      dataIdx: model.anim.dataIdx,
      cutIdx: model.anim.cutIdx,
      tick: model.anim.tick,
    },
  }];
  if (model.art != null) {
    ops.push({
      stage: 'closeup',
      kind: 'closeup-art',
      setNo: model.art,
      imgNo: 0,
      x: hw,
      y: hh - ROP5_CLOSEUP_ART_DY,
      align: ROP5_CLOSEUP_ART_ALIGN,
      alpha: model.percent / 100,
    });
  }
  return ops;
}

/** Paint a close-up art op: same silent-skip contract as `paintRoP5CutInArt`
 * (plus the align shift the engine's DrawImg applies for align 0xa). */
export function paintRoP5CloseupArt(ctx, op, assets) {
  const img = assets?.imageAt?.(op.setNo, op.imgNo);
  if (!img || !img.drawable || !img.w || !img.h) return 0;
  const blit = describeRoP5Blit({
    imgW: img.w,
    imgH: img.h,
    set: op.setNo,
    imgNo: op.imgNo,
    sx: 0,
    sy: 0,
    sw: img.w,
    sh: img.h,
    dx: op.x,
    dy: op.y,
    align: op.align ?? 0,
    fx: { flags: 0, alpha: Math.round(op.alpha * 100) },
  });
  if (!blit.draw) return 0;
  return paintRoP5Blit(ctx, blit, img.drawable);
}
