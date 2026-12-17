/** RoP5 (회색도시) native quick-time engine — [p5-S13] P5-C48 / P5-C49 / P5-C50.
 *
 * Mirrors `GameQuickTimeEvent` (Singleton, ctor @0x11db18, Update @0x11dedc,
 * Draw @0x11def8, ExitQTE @0x11e2ea) and the `QTEElement_*` family (base ctor
 * @0x11d8bc, vtables @0x2a5fc0..@0x2a6158) of the v5 guest
 * (`libmyst.original.arm32`, sha256 cdba37ca…f088). Every rule below was
 * re-read instruction by instruction and every sequence was pinned by running
 * the guest routines under Unicorn (S13 design §1). Float math is f32
 * (`Math.fround`) exactly where the guest uses VFP single precision.
 *
 * The host (boot.js) owns ONE engine for the play-loop lifetime (the native
 * singleton outlives the script engine):
 *   roP5QteActivate(engine, op, args, view) -> 1 | 0   RunQTE_* -> ActivateQTE_*
 *   roP5QteUpdate(engine, parser)  -> {done, terminal, code, fire, se}
 *                                     ONE GameQuickTimeEvent::Update call (the
 *                                     op140-146 waiter poll IS its return, @0x11035e)
 *   roP5QteDraw(engine, {view, cutData}) -> scene ops (stage 'qte')
 *                                     GameQuickTimeEvent::Draw, once per drawn frame
 *   roP5QteExit(engine)               ExitQTE (keeps [0x1a] spawn timer, [0x24] PMF)
 *
 * @module render/rop5/qte-engine
 */
import { describeRoP5NextCut, freshRoP5Anim } from '../sprite-anim.js';
import { applyRoP5Patch } from '../patches/policy.js';

const f32 = Math.fround;
const sx8 = (v) => ((v & 0xff) ^ 0x80) - 0x80;
const sx16 = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;

/** vcvt.s32.f32 (round toward zero, saturating). */
function cvtS32(x) {
  if (Number.isNaN(x)) return 0;
  if (x >= 2147483647) return 2147483647;
  if (x <= -2147483648) return -2147483648;
  return Math.trunc(x);
}
/** vcvt.u32.f32 (round toward zero, saturating at 0). */
function cvtU32(x) {
  if (Number.isNaN(x) || x <= 0) return 0;
  if (x >= 4294967295) return 4294967295;
  return Math.trunc(x);
}

/** QTE singleton state byte [qte+0x10] per activate arm (-1 idle). */
export const ROP5_QTE_ENGINE_STATE = Object.freeze({
  IDLE: -1, RELEASE: 0, RUSH: 1, TIMING: 2, SLIDE: 3, MINI_RUSH: 4, TAB: 5,
});

/** Element kind tag [elem+4] (state-sprite row = state + tag*4, @0x11d32e-3c). */
export const ROP5_QTE_ELEMENT_TAG = Object.freeze({ release: 0, rush: 1, timing: 2, slide: 3, tab: 5 });

/** `cGameSprite::GetCutCount` @0x192a96 = u8 cutCount of the motion record,
 *  for every (set, motion) the SET_40 QTE windows name. Read from the staged
 *  `sprite.png/1_<set>.bin` (`parseRoP5SpriteSet` cutCount); pinned by
 *  tests/rop5-qte-engine.test.js against the staged bytes. */
export const ROP5_QTE_CUT_COUNTS = Object.freeze({
  68: Object.freeze([18, 1, 17, 27, 19, 1, 17, 23, 48, 6]),
  71: Object.freeze([12, 16, 15, 22, 12, 16, 15, 22, 1, 9, 10, 1, 9, 10]),
  84: Object.freeze([11, 24, 25, 21, 0, 0, 0, 0, 0, 0]),
  215: Object.freeze([17, 30, 16, 18]),
  216: Object.freeze([12, 16, 15, 22, 12, 16, 15, 22, 1, 9, 10, 1, 9, 10]),
  217: Object.freeze([12, 16, 15, 22, 12, 16, 16, 22, 1, 9, 10, 1, 9, 10]),
  219: Object.freeze([18, 16, 8, 6]),
});

export function roP5QteCutCount(set, mot) {
  const n = ROP5_QTE_CUT_COUNTS[set]?.[mot];
  return Number.isInteger(n) ? n & 0xff : 0;
}

/** Slide text-sprite index per element state: the byte table @0x27cd40
 *  (`01 00 02 02`, read `ldrsb r3,[r7,#0x20]` @0x11d13c). */
export const ROP5_QTE_SLIDE_TEXT_INDEX = Object.freeze([1, 0, 2, 2]);

/** FillFullAlphaRect(0,0,0, 0x3c) @0x11df12-22: the fx alpha byte is a
 *  PERCENT (FillFullAlphaRect seeds fx+0x13 = 100 @0x181822, and
 *  tBLIT_FX::AddParamBlendAlpha stores the argument there @0x1b28a0). */
export const ROP5_QTE_DIM_ALPHA_PCT = 0x3c;

/** Collision radii (caller-supplied `__CollisionCheck` @0x11cd40 r2). */
export const ROP5_QTE_RADIUS = Object.freeze({ tab: 75, timing: 140, rush: 140, release: 140 });

/** Shipped SET_40 row values (fallback when no tables are mounted). */
const SHIPPED_ROW = Object.freeze({
  0x66c: 219, 0x672: 0, 0x676: 1, 0x67a: 2, 0x67e: 3, 0x768: 68, 0x76a: 8, 0x76c: 68, 0x76e: 9, 0x770: 70, 0x772: 5,
});
const SHIPPED_WINDOW = [
  [68, 0], [68, 1], [68, 2], [68, 3], [68, 4], [68, 5], [68, 6], [68, 7], [215, 0], [215, 1], [215, 2], [215, 3],
  [84, 0], [84, 1], [84, 2], [84, 3], [216, 0], [216, 1], [216, 2], [216, 3], [71, 0], [71, 1], [71, 2], [71, 3],
  [217, 0], [217, 1], [217, 2], [217, 3], [216, 4], [216, 5], [216, 6], [216, 7], [71, 4], [71, 5], [71, 6], [71, 7],
  [217, 4], [217, 5], [217, 6], [217, 7], [216, 8], [216, 9], [216, 10], [71, 8], [71, 9], [71, 10], [217, 8], [217, 9],
  [217, 10], [216, 11], [216, 12], [216, 13], [71, 11], [71, 12], [71, 13], [217, 11], [217, 12], [217, 13],
]; // records at SET_40 +0x680 .. +0x764, stride 4

const NONE = Object.freeze({ set: -1, mot: -1 });

/** The art tables the singleton ctor @0x11db18 copies out of the SET_40 row
 *  ([xls+0x94]) plus the per-element reads:
 *   state[24]  `QTEElement_Base::_arStateSprDatas` @0x2b6b34: rows 0..11 = +0x680..+0x6ae
 *              (tags 0..2), rows 12..15 = -1 (tag 3, @0x11dc2a-42), rows 16..19 AND
 *              20..23 = +0x6b0..+0x6be (tags 4 and 5, @0x11dc48-84)
 *   slide[24]  `QTEElement_Slide::_arSlideSpriteDatas` @0x2b6ad4 = +0x6c0..+0x71e (state + dir*4)
 *   text[18]   `QTEElement_Slide::_arTextSpriteDatas` @0x2b6a8c = +0x720..+0x766 (3*dir + text index)
 *   timer      Timer::__ChangeState(1) @0x11d6ea-ee  (+0x768, +0x76a)
 *   timeout    Timer::__UpdateState_Current @0x11cda6-aa (+0x76c, +0x76e)
 *   gaugeSet / timeImg  Timer::__Draw @0x11d804 / @0x11d858 (+0x770, +0x772)
 *   alertSet / alertMots  __CreateAlertSprite @0x11e4b0-f0 (+0x66c; +0x672/+0x676/+0x67a/+0x67e) */
export function roP5QteArtTables(tables) {
  const rows = tables?.sheets?.SET_40?.rows;
  let rd;
  if (rows && rows.byteLength >= 0x774) {
    const dv = new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
    rd = (o) => dv.getInt16(o, true);
  } else {
    rd = (o) => {
      if (o >= 0x680 && o < 0x768) {
        const r = SHIPPED_WINDOW[(o - 0x680) >> 2];
        return ((o - 0x680) & 2) ? r[1] : r[0];
      }
      return SHIPPED_ROW[o] ?? -1;
    };
  }
  const rec = (o) => Object.freeze({ set: rd(o), mot: rd(o + 2) });
  const state = [];
  for (let i = 0; i < 12; i += 1) state.push(rec(0x680 + i * 4));
  for (let i = 0; i < 4; i += 1) state.push(NONE);
  for (let i = 0; i < 4; i += 1) state.push(rec(0x6b0 + i * 4));
  for (let i = 0; i < 4; i += 1) state.push(rec(0x6b0 + i * 4));
  const slide = [];
  for (let i = 0; i < 24; i += 1) slide.push(rec(0x6c0 + i * 4));
  const text = [];
  for (let i = 0; i < 18; i += 1) text.push(rec(0x720 + i * 4));
  return Object.freeze({
    state: Object.freeze(state),
    slide: Object.freeze(slide),
    text: Object.freeze(text),
    timer: rec(0x768),
    timeout: rec(0x76c),
    gaugeSet: rd(0x770),
    timeImg: rd(0x772),
    alertSet: rd(0x66c),
    alertMots: Object.freeze([rd(0x672), rd(0x676), rd(0x67a), rd(0x67e)]),
  });
}

// ---------------------------------------------------------------------------
// cflInputSingleTouchParser (vtable @0x2af638) — the per-frame touch state
// every element reads through cflInput::GetInstance()->[+0x80].
// ---------------------------------------------------------------------------

/** Status bits (ProcIncomingTouchEvent @0x1b87ac + the event UpdateMask legs):
 *  TDown |= 0x42 (@0x1b8608), TMove |= 0x82 (@0x1b8658), TUp = &~2 | 0x400
 *  (@0x1b862c), Flick = &~2 | 0x200; Unlock @0x1b8830 keeps bits 0..3 only.
 *  `contact` mirrors the active contact id [+0xc]: while it is zero ONLY a
 *  TDown (type 6) is accepted (@0x1b87b6-0x1b87ce) — orphan moves/releases
 *  are ignored; while set, a second TDown is ignored (@0x1b87d2-d6) and TUp
 *  clears it (@0x1b880e-10). */
export function createRoP5TouchParser(opts = null) {
  return {
    status: 0, latest: null, down: null, move: null, other: null, ev: {}, downAt: null, contact: false,
    patchPolicy: opts?.patchPolicy ?? null,
  };
}

/** Feed one host touch record IN ARRIVAL ORDER (press / moved / release).
 *  `classifyFlick(dx, dy, elapsedMs)` is the cflTouchSession gate
 *  (boot.js `classifyRoP5Flick`, @0x1b9cfa-34); the flick event carries the
 *  release point (@0x1b9de0-e6). */
export function noteRoP5Touch(p, rec, nowMs = 0, classifyFlick = null, opts = null) {
  if (!p || !rec) return;
  if (rec.phase === 'cancelled') {
    p.status &= ~2;
    p.downAt = null;
    p.contact = false;
    return;
  }
  if (!Number.isFinite(rec.x) || !Number.isFinite(rec.y)) return;
  const pt = Object.freeze({ x: sx16(rec.x | 0), y: sx16(rec.y | 0) });
  if (rec.phase === 'press') {
    if (p.contact) return; // a second TDown returns @0x1b87d6
    p.contact = true; // str [r0,#0xc] @0x1b87ce
    p.status |= 0x42;
    p.latest = pt; p.down = pt; p.move = null; p.ev[6] = pt;
    p.downAt = { x: pt.x, y: pt.y, t: nowMs };
  } else if (rec.phase === 'moved') {
    if (!p.contact) return; // no contact: only type 6 passes @0x1b87c4-c8
    p.status |= 0x82;
    p.latest = pt; p.move = pt; p.ev[7] = pt;
    if (!applyRoP5Patch(opts?.patchPolicy ?? p.patchPolicy, 'ROP5-B18', 'qte.touchMovePreserveDown', pt)) {
      p.down = pt;
    }
  } else if (rec.phase === 'release') {
    if (!p.contact) return;
    p.status = (p.status & ~2) | 0x400;
    p.latest = pt; p.other = pt; p.ev[10] = pt;
    if (p.downAt && typeof classifyFlick === 'function'
      && classifyFlick(pt.x - p.downAt.x, pt.y - p.downAt.y, nowMs - p.downAt.t)) {
      p.status = (p.status & ~2) | 0x200;
      p.ev[9] = pt;
    }
    p.downAt = null;
    p.contact = false; // TUp clears [+0xc] @0x1b880e-10
  }
}

/** End of a drawn frame: cflInputSingleTouchParser::Unlock @0x1b8830. */
export function unlockRoP5Touch(p) {
  if (!p) return;
  p.status &= 0xf;
  p.ev = {};
}

const isPressed = (p) => (p && (p.status & 0x02) ? p.latest : null); // vtbl+0x58 @0x1b8874
const beenDown = (p) => (p && (p.status & 0x40) ? p.down : null); // vtbl+0x5c @0x1b8894
const beenUp = (p) => (p && (p.status & 0x400) ? p.other : null); // vtbl+0x60 @0x1b88b4
const beenMove = (p) => (p && (p.status & 0x80) ? (p.move ?? p.down) : null); // vtbl+0x64 @0x1b88d4
const beenFlick = (p) => (p && (p.status & 0x200) ? p.other : null); // vtbl+0x6c @0x1b8914

// ---------------------------------------------------------------------------
// The singleton
// ---------------------------------------------------------------------------

/** `GameQuickTimeEvent` ctor @0x11db18: [0x10]=-1, [0x11]=0, [0xc]=NULL,
 *  [0x14]/[0x16]/[0x18]/[0x1a]=0, [0x1c]=NULL, [0x20]=[0x22]=-1, PMF = Normal. */
export function createRoP5QteEngine({ art = null } = {}) {
  const patchPolicy = arguments[0]?.patchPolicy ?? null;
  return {
    art: art ?? roP5QteArtTables(null),
    patchPolicy,
    state: -1, // [0x10]
    code: 0, // [0x11] last non-terminal element code
    alert: null, // [0xc] centre alert sprite {set, mot, anim}
    bars: 0, // [0x14] mini-rush bar total
    added: 0, // [0x16] bars registered by op145
    spawned: 0, // [0x18] bars spawned as tab elements
    spawnTimer: 0, // [0x1a] (never reset by ExitQTE / ActivateQTE_MiniRush)
    barRecs: null, // [0x1c] 10-byte records {x, y, q, delay, se}
    win: -1, // [0x20]
    lose: -1, // [0x22]
    update: 'normal', // [0x24] PMF: __Update_NormalQTE @0x11e534 / __Update_MiniRushQTE @0x11e384
    pendingWaitTicks: 0,
    elements: [], // list head [qte+4]
    view: { w: 960, h: 640 }, // flGetViewBox at the last activation (element ctor centres)
  };
}

function viewOf(view) {
  return { w: Number.isFinite(view?.w) ? view.w | 0 : 960, h: Number.isFinite(view?.h) ? view.h | 0 : 640 };
}

/** QTEElement_Base ctor @0x11d8bc: centre = (viewBox.w>>1, viewBox.h>>1)
 *  @0x11d916-22, q/div clamped to >= 1 @0x11d8f2-0a, state byte 0xff. */
function baseElement(kind, q, div, se, view) {
  const qq = sx16(q);
  const dd = sx16(div);
  return {
    kind,
    tag: ROP5_QTE_ELEMENT_TAG[kind],
    state: -1, // [5]
    budget: 0, // [6]
    cut: 0, // [7]
    tick: 0, // [0x14]
    sprite: null, // [8]
    cx: view.w >> 1, // [0xc]
    cy: view.h >> 1, // [0x10]
    q: qq > 0 ? qq : 1, // [0x16]
    div: dd > 0 ? dd : 1, // [0x18]
    se: sx16(se), // [0x1a]
  };
}

function timerElement(kind, q, div, se, view) { // Timer ctor @0x11d930 (+ Release @0x11d98c / Rush @0x11d9b8)
  const e = baseElement(kind, q, div, se, view);
  Object.assign(e, {
    timerDone: 0xff, // [0x26]
    target: 0, // [0x24]
    presses: 0, // [0x25]
    carry: 0, // [0x27]
    timerSprite: null, // [0x28]
    rate2: 0, // [0x2c] f32
    acc2: 0, // [0x30] f32
    gaugeImg: kind === 'release' ? 2 : 7, // [0x34] (@0x11d974-82)
    gauge: 0, // [0x36] u16
    bump: 0, // [0x38] f32
    acc3: 0, // [0x3c] f32
    seLatch: 0, // [0x40] (release only)
  });
  return e;
}

function slideElement(q, dir, se, view) { // Slide ctor @0x11da04
  const e = baseElement('slide', q, 0, se, view);
  const d = sx8(dir);
  const isq = Math.floor(Math.sqrt(view.w * view.w + view.h * view.h)); // cflMath::IntegerSqrt @0x1c1a98
  Object.assign(e, {
    dir: (d & 0xff) > 5 ? 0 : d, // [0x24] (@0x11da22-42)
    prog: 0, // [0x26] u16
    flag28: 0, // [0x28]
    done29: 0, // [0x29]
    thresh: sx16(Math.trunc(isq / 6)), // [0x2a] __aeabi_uidiv @0x11da6a
    downX: 0, // [0x2c]
    downY: 0, // [0x2e]
    hasDown: false,
    text: null, // [0x30]
    textAnim: null,
  });
  return e;
}

function tabElement(q, x, y, se, view) { // Tab ctor @0x11dae8: base(tag 5, q, 0, se), centre = (x, y)
  const e = baseElement('tab', q, 0, se, view);
  e.cx = sx16(x);
  e.cy = sx16(y);
  Object.assign(e, { rate: 0, acc: 0 }); // [0x24] / [0x28] f32
  return e;
}

function timingElement(q, se, view) { // Timing ctor @0x11d9e0: base(tag 2, q, 0, se)
  const e = baseElement('timing', q, 0, se, view);
  Object.assign(e, { rate: 0, acc: 0 });
  return e;
}

function baseSetStateSprite(engine, e, s) { // QTEElement_Base::__SetStateSprite @0x11d314
  e.sprite = null;
  if ((s & 0xff) > 3) return;
  const r = engine.art.state[s + e.tag * 4];
  if (!r || r.set < 0 || r.mot < 0) return; // budget/cut/tick untouched (@0x11d344-4e)
  e.sprite = { set: r.set, mot: r.mot };
  e.budget = roP5QteCutCount(r.set, r.mot);
  e.cut = 0;
  e.tick = 0;
}

function slideSetStateSprite(engine, e, s) { // QTEElement_Slide::__SetStateSprite @0x11d0d0
  e.sprite = null;
  e.text = null;
  e.textAnim = null;
  if ((s & 0xff) > 3) return;
  const r = engine.art.slide[s + e.dir * 4];
  if (!r || r.set < 0 || r.mot < 0) return;
  e.sprite = { set: r.set, mot: r.mot };
  e.cut = 0; // strb r5,[r4,#7] @0x11d138
  e.budget = roP5QteCutCount(r.set, r.mot); // strb r0,[r4,#6] @0x11d14a
  const t = engine.art.text[3 * e.dir + ROP5_QTE_SLIDE_TEXT_INDEX[s]];
  if (!t || t.set < 0 || t.mot < 0) return;
  e.text = { set: t.set, mot: t.mot };
  e.textAnim = freshRoP5Anim(t.mot);
  e.tick = 0; // strb r5,[r4,#0x14] @0x11d16c
}

function setTimerSprite(e, r) { // QTEElement_Timer::__SetTimerSprite @0x11d2d0
  e.timerSprite = null;
  if (!r || r.set < 0 || r.mot < 0) return;
  e.timerSprite = { set: r.set, mot: r.mot };
  e.presses = 0; // [0x25] = (a1<0)|(a2<0) = 0
  e.target = roP5QteCutCount(r.set, r.mot); // [0x24]
}

function changeState(engine, e, s) { // __ChangeState: base @0x11cca8 + overrides
  e.state = s;
  if (e.kind === 'slide') slideSetStateSprite(engine, e, s);
  else baseSetStateSprite(engine, e, s);
  if ((e.kind === 'tab' || e.kind === 'timing') && s === 1) { // @0x11d29c / @0x11d26a
    e.rate = f32(f32(e.budget) / f32(e.q));
    e.acc = 0;
  }
  if (e.kind === 'rush' || e.kind === 'release') { // Timer::__ChangeState @0x11d6c8
    if (s === 1) {
      e.timerDone = 0;
      setTimerSprite(e, engine.art.timer);
      e.rate2 = f32(f32(e.target) / f32(e.q));
      e.acc2 = 0;
      e.acc3 = 0;
      e.bump = f32(f32(48 / e.div) * 6); // 6.0 * (48.0 / div) @0x11d72a-3a
    } else {
      e.timerSprite = null;
    }
  }
}

function hit(e, pt, r) { // QTEElement_Base::__CollisionCheck @0x11cd40 (smulbb: low halfwords)
  const dx = sx16(pt.x - e.cx);
  const dy = sx16(pt.y - e.cy);
  return dx * dx + dy * dy <= r * r;
}

function touchSe(e, se) { // __PlayTouchSE @0x11d390: ChStopFx(2), ChSetVolFx(100,2,0), ChPlayFx(se,2,1)
  if (e.se >= 0) se.push(e.se);
}

/** Ring / alert code from a progress fraction (@0x11cdfa-4e, @0x11d65e-b4). */
function ringCode(num, den) {
  const v = cvtS32(f32(f32(f32(num) / f32(den)) * 100));
  if (sx16(v) <= 20) return 0;
  const u = v & 0xffff;
  if (((u - 21) & 0xffff) <= 19) return 1;
  if (((u - 41) & 0xffff) <= 19) return 2;
  return ((u - 61) & 0xffff) > 19 ? 4 : 3;
}

function accumulate(engine, e) { // tab @0x11d40a-44 / timing @0x11d490-e8
  e.acc = f32(e.acc + e.rate);
  if (e.acc >= 1) {
    const t = cvtS32(e.acc);
    e.tick = applyRoP5Patch(engine?.patchPolicy, 'ROP5-B16', 'qte.accumulateTick', { tick: e.tick, add: t })
      ? (e.tick + t) & 0xff
      : t & 0xff;
    e.acc = f32(e.acc - sx8(t));
  }
}

function timerCurrent(engine, e) { // QTEElement_Timer::__UpdateState_Current @0x11cd64
  if ((e.timerDone & 0xff) !== 0) {
    if (sx8(e.timerDone) === 1) {
      if (e.presses >= e.target) { e.timerSprite = null; return 6; } // @0x11ce5e-72
      e.carry = 1; // @0x11ce74
      return 0;
    }
    return 0;
  }
  if (sx16(e.gauge) >= 0x120) { changeState(engine, e, 2); return 8; } // @0x11cd70-84
  if (e.presses >= e.target) { // @0x11cd86-b4
    e.timerDone = 1;
    setTimerSprite(e, engine.art.timeout);
  } else { // @0x11cdb6-f6
    e.acc2 = f32(e.acc2 + e.rate2);
    if (e.acc2 >= 1) {
      const t = cvtU32(e.acc2) & 0xff;
      e.carry = t;
      e.acc2 = f32(e.acc2 - t);
    } else {
      e.carry = 0;
    }
  }
  return ringCode(e.presses, e.target);
}

function current(engine, e, p, se) {
  if (e.kind === 'tab') { // @0x11d3d0
    if (e.cut >= e.budget) { changeState(engine, e, 3); return 9; }
    const pt = beenDown(p);
    if (pt && hit(e, pt, ROP5_QTE_RADIUS.tab)) { touchSe(e, se); changeState(engine, e, 2); return 8; }
    accumulate(engine, e);
    return 0;
  }
  if (e.kind === 'timing') { // @0x11d460
    if (e.cut >= e.budget) { changeState(engine, e, 3); return 9; }
    const pt = beenDown(p);
    if (pt && hit(e, pt, ROP5_QTE_RADIUS.timing)) {
      if (((e.cut - 5) & 0xff) <= 0x18) { changeState(engine, e, 2); return 8; } // @0x11d4ec-f4
      changeState(engine, e, 3);
      return 9;
    }
    accumulate(engine, e);
    return 0;
  }
  if (e.kind === 'rush' || e.kind === 'release') { // @0x11cf7a / @0x11d014
    const r = timerCurrent(engine, e);
    if (r === 8) return 8;
    if (r === 6) { changeState(engine, e, 3); return 9; }
    if (sx8(e.timerDone) === 1) return 4;
    const pt = e.kind === 'rush' ? beenDown(p) : isPressed(p);
    if (!pt || !hit(e, pt, ROP5_QTE_RADIUS[e.kind])) {
      if (e.kind === 'release') e.gauge = Math.max(0, sx16(e.gauge) - 1) & 0xffff; // @0x11d0c2-cc
      return r;
    }
    e.acc3 = f32(e.acc3 + e.bump);
    if (e.acc3 >= 1) {
      const t = cvtS32(e.acc3);
      e.gauge = (e.gauge + t) & 0xffff;
      e.acc3 = f32(e.acc3 - sx16(t));
    }
    if (e.kind === 'rush') {
      touchSe(e, se); // every hit @0x11d002-0a
    } else {
      e.acc2 = 0; // str [0x30] @0x11d0a2 (the clock waits while held inside)
      if (e.seLatch === 0) { touchSe(e, se); e.seLatch = 1; } // @0x11d0a4-b6
    }
    return r;
  }
  if (e.kind === 'slide') return slideCurrent(engine, e, p, se); // @0x11d4f8
  return 0;
}

function slideDirMatch(dir, dx, dy) { // tbb @0x11d5ae over dir 0..5
  switch (dir) {
    case 0: return dx > 0 && dy > 0;
    case 1: return dx > 0;
    case 2: return dx > 0 && dy < 0;
    case 3: return dx < 0 && dy > 0;
    case 4: return dx < 0;
    case 5: return dx < 0 && dy < 0;
    default: return false;
  }
}

function evalSlideSwipe(e, p, se) {
  let pick = null;
  if (beenFlick(p)) pick = p.ev[9] ?? p.other; // @0x11d548-5c (event 9)
  else if (beenMove(p)) pick = p.ev[7] ?? p.move ?? p.down; // @0x11d55e-7e (event 7)
  else if (beenUp(p)) pick = p.ev[10] ?? p.other; // @0x11d580-9e (event 10)
  const dx = pick ? sx16(pick.x - e.downX) : 0;
  const dy = pick ? sx16(pick.y - e.downY) : 0;
  if (slideDirMatch(e.dir, dx, dy)) {
    const d = Math.floor(Math.sqrt(dy * dy + dx * dx)); // IntegerSqrt @0x11d612
    if (d > e.thresh) { // @0x11d616-1c
      e.done29 = e.budget & 0xff; // [0x29] = [6] @0x11d61e-24
      touchSe(e, se);
    }
  }
}

function slideCurrent(engine, e, p, se) {
  if (e.cut >= e.budget) { changeState(engine, e, 2); return 8; } // @0x11d4fc-0e
  if ((e.done29 & 0xff) === 0) {
    const patchedB17 = applyRoP5Patch(engine?.patchPolicy, 'ROP5-B17', 'qte.slideEval', { hasDown: e.hasDown });
    const downPt = beenDown(p);
    if (downPt) { // @0x11d52c-46: GetLatestSpecificEvent(6) [8]/[0xa]
      const ev = p.ev[6] ?? downPt;
      e.downX = ev.x & 0xffff;
      e.downY = ev.y & 0xffff;
      e.hasDown = true;
      if (patchedB17) evalSlideSwipe(e, p, se);
    } else if (!patchedB17) {
      evalSlideSwipe(e, p, se);
    } else {
      if (!e.hasDown && isPressed(p)) {
        const held = p.down ?? isPressed(p);
        e.downX = held.x & 0xffff;
        e.downY = held.y & 0xffff;
        e.hasDown = true;
      }
      if (e.hasDown) evalSlideSwipe(e, p, se);
    }
  }
  if (e.cut < (e.done29 & 0xff)) e.tick = 2; // @0x11d62e-3a
  if ((e.flag28 & 0xff) <= 1) {
    const prog = sx16(e.prog);
    if (prog >= e.q) { changeState(engine, e, 3); return 9; } // @0x11d644-5c
    const code = ringCode(prog, e.q);
    e.prog = (e.prog + 1) & 0xffff;
    return code;
  }
  return 0;
}

function bumpQteStateTick(engine, e) {
  if (applyRoP5Patch(engine?.patchPolicy, 'ROP5-B16', 'qte.stateTick', { state: e.state })) {
    e.tick = (e.tick + 1) & 0xff;
  } else {
    e.tick = 1;
  }
}

function elementUpdate(engine, e, p, se) { // QTEElement_Base::__Update @0x11cc8c -> state PMF
  switch (e.state) {
    case 0: // __UpdateState_Appear @0x11d24c
      if (e.cut >= e.budget) { changeState(engine, e, 1); return 7; }
      bumpQteStateTick(engine, e);
      return 0;
    case 1:
      return current(engine, e, p, se);
    case 2: // __UpdateState_Success @0x11cd10
      if (e.cut >= e.budget) { e.tick = 0; return 5; }
      bumpQteStateTick(engine, e);
      return 0;
    case 3: // __UpdateState_Fail @0x11cd28
      if (e.cut >= e.budget) { e.tick = 0; return 6; }
      bumpQteStateTick(engine, e);
      return 0;
    default:
      return 0; // __UpdateState_Dummy @0x11cc5e
  }
}

function addElement(engine, e) { // __AddQTEElement @0x11e034: push_back + ChangeState(0)
  engine.elements.push(e);
  changeState(engine, e, 0);
}

/** RunQTE_* / AddQTE_MiniTab starters -> ActivateQTE_* (1 accepted, 0 refused).
 *  `args` = the VM case argument list (vm.js qteCase), every value a short. */
export function roP5QteActivate(engine, op, args = [], view = null) {
  const v = viewOf(view);
  const a = args.map((x) => sx16(Number(x) | 0));
  if (op === 145) { // ActivateQTE_MiniTab @0x11dfac (q, xPct, yPct, delay, se)
    if (engine.state !== 4) return 0; // @0x11dfbc
    if (sx16(engine.added) >= sx16(engine.bars)) return 0; // @0x11dfc0-ca
    engine.barRecs[engine.added] = {
      x: sx16(Math.trunc((v.w * a[1]) / 100)), // @0x11dffe-0a
      y: sx16(Math.trunc((v.h * a[2]) / 100)), // @0x11dfda-e4, uxth @0x11dffa
      q: a[0],
      delay: a[3],
      se: a[4],
    };
    engine.added = (engine.added + 1) & 0xffff;
    return 1;
  }
  if (engine.state !== -1) return 0; // every other arm: busy gate
  engine.view = v;
  if (op === 144) { // ActivateQTE_MiniRush @0x11df5c (bars, win, lose, -)
    engine.bars = a[0] & 0xffff;
    engine.added = 0;
    engine.spawned = 0;
    if (applyRoP5Patch(engine?.patchPolicy, 'ROP5-B18', 'qte.miniRushResetSpawnTimer', { bars: engine.bars })) {
      engine.spawnTimer = 0;
    }
    engine.barRecs = new Array(Math.max(0, a[0])).fill(null);
    engine.state = 4;
    engine.win = a[1];
    engine.lose = a[2];
    engine.update = 'minirush';
    return 1;
  }
  let e = null;
  let st = -1;
  let win = -1;
  let lose = -1;
  if (op === 140 || op === 141) { // Rush @0x11e1d8 / Release @0x11e244 (q, div, win, lose, se)
    e = timerElement(op === 140 ? 'rush' : 'release', a[0], a[1], a[4], v);
    st = op === 140 ? 1 : 0;
    [win, lose] = [a[2], a[3]];
  } else if (op === 142) { // Timing @0x11e170 (q, win, lose, se)
    e = timingElement(a[0], a[3], v);
    st = 2;
    [win, lose] = [a[1], a[2]];
  } else if (op === 143) { // Slide @0x11e104 (q, s8 dir, win, lose, se)
    e = slideElement(a[0], a[1], a[4], v);
    st = 3;
    [win, lose] = [a[2], a[3]];
  } else if (op === 146) { // Tab @0x11e05c (q, xPct, yPct, win, lose, se)
    const x = (Math.trunc((v.w * a[1]) / 100)) & 0xffff; // uxth @0x11e08c
    const y = (Math.trunc((v.h * a[2]) / 100)) & 0xffff; // uxth @0x11e098
    e = tabElement(a[0], x, y, a[5], v);
    st = 5;
    [win, lose] = [a[3], a[4]];
  } else {
    return 0;
  }
  addElement(engine, e);
  engine.state = st;
  engine.win = win;
  engine.lose = lose;
  engine.update = 'normal';
  return 1;
}

/** ExitQTE @0x11e2ea (keeps [0x1a] and the PMF [0x24]). */
export function roP5QteExit(engine) {
  engine.elements = [];
  engine.alert = null;
  engine.barRecs = null;
  engine.bars = 0;
  engine.added = 0;
  engine.spawned = 0;
  if (applyRoP5Patch(engine?.patchPolicy, 'ROP5-B18', 'qte.exitResetSpawnTimer', { prev: engine.spawnTimer })) {
    engine.spawnTimer = 0;
  }
  engine.pendingWaitTicks = 0;
  engine.state = -1;
  engine.code = 0;
}

function createAlert(engine, code) { // __CreateAlertSprite @0x11e490
  engine.alert = null;
  if (code < 1 || code > 4) return; // tbb default -> (0xffff, 0xffff) -> no sprite @0x11e50a-10
  const set = engine.art.alertSet;
  const mot = engine.art.alertMots[code - 1];
  if (set < 0 || mot < 0) return;
  engine.alert = { set, mot, anim: freshRoP5Anim(mot) };
}

const QTE_PENDING_ART_WAIT_CAP = 120;

function qteActiveArtPending(engine, isPending) {
  const elements = Array.isArray(engine.elements) ? engine.elements : [];
  for (const e of elements) {
    const setNo = Number.isInteger(e?.sprite?.set) ? e.sprite.set : -1;
    const gauge = e?.kind === 'rush' || e?.kind === 'release';
    const imgSetNo = gauge ? (Number.isInteger(engine.art?.gaugeSet) ? engine.art.gaugeSet : 70) : -1;
    if (setNo < 0 && imgSetNo < 0) continue;
    if (isPending(setNo, imgSetNo) === true) return true;
  }
  return false;
}

function qteHoldForPendingArt(engine, opts) {
  if (opts?.holdWhileArtPending === false) return false;
  const isPending = typeof opts?.isArtPending === 'function' ? opts.isArtPending
    : (typeof opts?.holdWhileArtPending === 'function' ? opts.holdWhileArtPending : null);
  if (!isPending) return false;
  if (!qteActiveArtPending(engine, isPending)) {
    engine.pendingWaitTicks = 0;
    return false;
  }
  const waited = Number.isFinite(engine.pendingWaitTicks) ? engine.pendingWaitTicks : 0;
  if (waited >= QTE_PENDING_ART_WAIT_CAP) return false;
  engine.pendingWaitTicks = waited + 1;
  return true;
}

function updateQteMiniRush(engine, p, se, out) { // __Update_MiniRushQTE @0x11e384
  if (sx16(engine.added) > sx16(engine.spawned)) { // @0x11e392-9c
    const bar = engine.barRecs[engine.spawned];
    if (sx16(bar.delay) > sx16(engine.spawnTimer)) { // @0x11e3ae-b6
      engine.spawnTimer = (engine.spawnTimer + 1) & 0xffff; // @0x11e3ec-ee
    } else {
      addElement(engine, tabElement(bar.q, bar.x, bar.y, bar.se, engine.view)); // @0x11e3b8-dc
      engine.spawnTimer = 0;
      engine.spawned = (engine.spawned + 1) & 0xffff;
    }
  }
  for (let i = 0; i < engine.elements.length;) { // @0x11e3f0-6e
    const code = elementUpdate(engine, engine.elements[i], p, se);
    if (code === 5) {
      engine.elements.splice(i, 1);
      if (engine.elements.length === 0 && sx16(engine.spawned) >= sx16(engine.bars)) { // @0x11e424-34
        const id = engine.win;
        roP5QteExit(engine);
        return out(1, { terminal: true, code: 5, fire: id >= 0 ? id : null });
      }
      continue;
    }
    if (code === 6) { // @0x11e446-50
      const id = engine.lose;
      roP5QteExit(engine);
      return out(1, { terminal: true, code: 6, fire: id >= 0 ? id : null });
    }
    i += 1;
  }
  return out(0);
}

/** ONE `GameQuickTimeEvent::Update` (@0x11dedc -> PMF). Returns
 *  {done: 1|0 (the waiter poll result), terminal, code, fire (id >= 0 or null),
 *   se: [touch SE ids played this call]}. */
export function roP5QteUpdate(engine, p) {
  const opts = arguments[2] ?? null;
  const se = [];
  const out = (done, extra = {}) => ({ done, terminal: false, code: null, fire: null, se, ...extra });
  if (engine.state === -1) return out(1); // @0x11e38e / @0x11e53c
  if (qteHoldForPendingArt(engine, opts)) return out(0);
  if (engine.update === 'minirush') return updateQteMiniRush(engine, p, se, out); // __Update_MiniRushQTE @0x11e384
  const code = elementUpdate(engine, engine.elements[0], p, se); // __Update_NormalQTE @0x11e540-48
  if ((engine.code & 0xff) === code) return out(0); // @0x11e54a-50
  if (code === 5 || code === 6) { // @0x11e552-8e
    const id = code === 5 ? engine.win : engine.lose;
    roP5QteExit(engine);
    return out(1, { terminal: true, code, fire: id >= 0 ? id : null });
  }
  createAlert(engine, code); // @0x11e594
  engine.code = code & 0xff; // @0x11e598
  return out(0);
}

const spriteOp = (x, y, set, mot, cut) => ({
  stage: 'qte', kind: 'sprite', x, y, sprite: { setNo: set, dataIdx: mot, cutIdx: cut, tick: 0 },
});

/** `GameQuickTimeEvent::Draw` @0x11def8 — the scene ops for the 'qte' stage
 *  (@0x151686) AND the draw-side counters (base __Draw @0x11d778-82 [7]+=[0x14],
 *  Timer::__Draw @0x11d896-a8 [0x25]+=[0x27], the alert sprite's NextCut).
 *  Call exactly once per drawn in-game frame. `cutData(set, motion)` resolves
 *  the sprite DATA record (mount.cutData) for the two animated sprites; absent,
 *  they hold cut 0. */
export function roP5QteDraw(engine, { view = null, cutData = () => null } = {}) {
  if (engine.state === -1) return []; // @0x11defc-04
  const v = viewOf(view);
  const ops = [{
    stage: 'qte', kind: 'rect',
    el: { box: { x: 0, y: 0, w: v.w, h: v.h }, color: 0xff000000, alpha: ROP5_QTE_DIM_ALPHA_PCT / 100 },
  }];
  if (engine.alert) { // DrawSprite(alert, W>>1, H>>1, 1) @0x11df26-3c
    const a = engine.alert;
    ops.push(spriteOp(sx16(v.w >> 1), sx16(v.h >> 1), a.set, a.mot, a.anim.cutIdx));
    const d = cutData(a.set, a.mot);
    if (d) a.anim = describeRoP5NextCut(d, a.anim).state; // cGameSprite::Draw(pt, 1) -> NextCut @0x192aea
  }
  const art = engine.art;
  for (const e of engine.elements) { // element vcall+0xc in list order @0x11df40-52
    if (e.sprite) ops.push(spriteOp(e.cx, e.cy, e.sprite.set, e.sprite.mot, e.cut)); // @0x11d75c-76
    if (e.tick) { e.cut = (e.cut + e.tick) & 0xff; e.tick = 0; } // @0x11d778-82
    if (e.kind === 'rush' || e.kind === 'release') { // Timer::__Draw @0x11d7b4
      if (e.state === 1 && sx8(e.timerDone) === 0) {
        const g = Math.min(sx16(e.gauge), 0x120) & 0xffff; // @0x11d7d6-0a
        ops.push({
          stage: 'qte', kind: 'clip',
          el: {
            setNo: art.gaugeSet, imgNo: e.gaugeImg,
            sx: 0, sy: sx16(0x120 - g), sw: 0x120, sh: sx16(g),
            box: { x: sx16(e.cx - 0x90), y: sx16(e.cy + 0x90 - g) },
          },
        });
        const t = e.presses * 6; // @0x11d83a-40
        ops.push({
          stage: 'qte', kind: 'clip',
          el: {
            setNo: art.gaugeSet, imgNo: art.timeImg,
            sx: 0, sy: sx16(Math.max(0x120 - t, 0)), sw: 0x120, sh: sx16(t),
            box: { x: sx16(e.cx - 0x90), y: sx16(e.cy + 0x90 - t) },
          },
        });
      }
      if (e.timerSprite) ops.push(spriteOp(e.cx, e.cy, e.timerSprite.set, e.timerSprite.mot, e.presses)); // @0x11d878-94
      if (e.carry) { e.presses = (e.presses + e.carry) & 0xff; e.carry = 0; } // @0x11d896-a8
    }
    if (e.kind === 'slide' && e.text) { // Slide::__Draw @0x11d788: DrawSprite(text, cx, cy, 0)
      ops.push(spriteOp(sx16(e.cx), sx16(e.cy), e.text.set, e.text.mot, e.textAnim.cutIdx));
      const d = cutData(e.text.set, e.text.mot);
      if (d && d.cutCount > e.textAnim.cutIdx + 1) e.textAnim = describeRoP5NextCut(d, e.textAnim).state; // @0x181592-a0
    }
  }
  return ops;
}
