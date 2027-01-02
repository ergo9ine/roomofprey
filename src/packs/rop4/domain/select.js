// @ts-check
/** RoP4 choice box (ops 104-107): the EventMgr + EvtPopup (Menu) + UI-scene state machine, native-exact.
 *
 *  Transliteration of EventMgr::SetSelect 0x874e4, SetSelectSelMot 0x7f87c, SetSelectOkKey 0x85990,
 *  DrawSelect 0x85f54, DrawSTimer 0x85a3c, STimerOn 0x80488, STimerPause 0x803d4, onReleasedComponent
 *  0x86480 (select arm), KeyReleased 0x861f0 (select arm), UI_OnSpriteEndFrame 0x8992c (select arm),
 *  EvtPopup::CloseEvtPopup 0x7ea84 / IsSelectPopup 0x7e914 and Menu::SetSelMenu/SetCurSel 0xab65c/0xab6fc of
 *  libroomofprey4.arm32, replayed frame by frame against the guest under unicorn
 *  (tools/rop-audit/rop4-select-cpu.py -> tests/fixtures/rop4-parity-select/select-vectors.json).
 *
 *  The box is a UI scene (UICore): the choice bars are components of the TALK_WINDOW page (scene 1: comp 15
 *  `00_c_choice2`, 16 `...2t`, 17 `...3`, 18 `...3t`) or the TALK_QUARRAL page (scene 2: 15 choice2, 16 choice3),
 *  driven by their sprite actions.  This module is the EventMgr half; the owning frame (BaseFrame, src/ui/rop4/
 *  framehost.js) forwards onReleasedComponent / uiOnSpriteEndFrame / keyReleased / postRender to it.
 *
 *  State (EvtPopup `SEL`): s16 cursor +0 (-1 = nothing highlighted), s16 max +2, u32 state +0x1c
 *  (0 opening animation, 1 waiting for a tap, 2 answered (choice animation), 3 closing animation, 4 -> CloseEvtPopup
 *  sets -1), s8 +0x16 (1 = popup open), s16 +0x18 (seconds, -1 = untimed).  EventMgr cells: +0xc8 op, +0xd6.. the
 *  op's operand bytes, +0x734 limit, +0x738 base, +0x73c accumulated, +0x740 paused, +0x741 mode (timed variant).
 *
 *  Pure: no DOM.  Time is the frame host's millisecond clock (GameImpl::getAppTime 0x97f68).
 */

import {
  SEL_TIMER_STRIP, stimerRead4, stimerFields4, stimerShown4, stimerExpired4, stimerCells4,
} from './select-timer.js';

export const SEL_OPS = Object.freeze([0x68, 0x69, 0x6a, 0x6b]);
/** SoundMgr ids played by onReleasedComponent: 0x66a on a cursor move (0x865bc), 0x656 on the answer (0x8670c). */
export const SEL_SFX_MOVE = 0x66a;
export const SEL_SFX_OK = 0x656;
/** df2120 digit strip of the countdown (the clock model and its cells: src/packs/rop4/domain/select-timer.js). */
export { SEL_TIMER_STRIP };
/** DrawSelect text row pitch (`add r8,r8,#0x1f` 0x860ec). */
export const SEL_ROW_PITCH = 31;
/** EFont::SetOutColorType(3) 0x7c068: fore 0x948b7f, outline 0x222222. */
export const SEL_TEXT_COLORS = Object.freeze({ fore: 0x948b7f, back: 0x222222 });
/** SDKString::SDKString(char*) flag byte of a C-string draw (UI text ops). */
const ENC_CSTRING = 0x41;

const u8 = /** @param {any} v */ (v) => v & 0xff;
const s16 = /** @param {any} v */ (v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);
const u16 = /** @param {any} v */ (v) => v & 0xffff;
const u32 = /** @param {any} v */ (v) => v >>> 0;
const hexOf = /** @param {any} bytes */ (bytes) => Array.from(bytes, /** @param {any} b */ (b) => b.toString(16).padStart(2, '0')).join('');

/** Number of choices: ops 0x68 / 0x6a have 3, 0x69 / 0x6b have 2 (`cmp r1,#0x6a; cmpne r1,#0x68` 0x874ec). */
/** @param {any} op */
export function selOptionCount(op) { return (op === 0x68 || op === 0x6a) ? 3 : 2; }
/** Ops 0x6a / 0x6b carry a question box (`cmp r7,#1; bls` 0x875b4). */
/** @param {any} op */
export function selHasQuestion(op) { return op === 0x6a || op === 0x6b; }
/** Operand bytes read by SetSelect: `sl + sb` (GetFuncByteToken 0x874a4). */
/** @param {any} op */
export function selOperandCount(op) { return (selHasQuestion(op) ? 4 : 2) + selOptionCount(op); }

/** The UI component of the choice bars (SetSelectSelMot 0x7f8b8 jump table). */
/** @param {any} op @param {any} variant */
export function selComponent(op, variant) {
  if (op === 0x68) return 0x10;
  if (op === 0x69) return 0x0f;
  if (op === 0x6a) return variant ? 0x12 : 0x11;
  return variant ? 0x10 : 0x0f;
}

/**
 * Emit a sink event when the host supplied a handler under `name`.
 * @param {any} ctx
 * @param {any} name
 * @param {...any} a
 */
function selectEmit(ctx, name, ...a) {
  if (typeof ctx.sinks[name] === 'function') ctx.sinks[name](...a);
}

/**
 * The UI component of the choice bars for the box's current variant.
 * @param {any} ctx
 * @returns {any}
 */
function selectComp(ctx) {
  return selComponent(ctx.op, ctx.S.variant);
}

/**
 * EventMgr::STimerOn(limit, variant) 0x80488.
 * @param {any} ctx
 * @param {any} limit
 * @param {any} variant
 */
function selectStimerOn(ctx, limit, variant) {
  const S = ctx.S;
  S.limit = u32(limit);
  S.base = u32(ctx.now());
  S.variant = variant ? 1 : 0;
  S.acc = 0;
}

/**
 * EventMgr::STimerPause(p) 0x803d4.
 * @param {any} ctx
 * @param {any} p
 */
function selectStimerPause(ctx, p) {
  const S = ctx.S;
  if (S.limit === 0) return; // `cmp r3,#0; beq` 0x803dc
  if (S.paused === u8(p)) return; // `cmp r3,r1; beq` 0x803ec
  S.paused = u8(p);
  if (!p) S.base = u32(ctx.now()); // 0x80400: base = getAppTime
  else S.acc = u32(S.acc - S.base + u32(ctx.now())); // 0x80418: acc += now - base
}

/**
 * EventMgr::SetSelectSelMot 0x7f87c.
 * @param {any} ctx
 */
function selectSelMot(ctx) {
  const { S, frame } = ctx;
  const c = selectComp(ctx);
  switch (S.state) {
    case 0: frame.UI_SetComponentAction(c, 1, false); break;
    case 1: frame.UI_SetComponentAction(c, S.cur === -1 ? 0 : (S.cur + 3) & 0xff, false); break;
    case 2: frame.UI_SetComponentAction(c, (S.cur + S.max + 3) & 0xff, false); break;
    case 3: frame.UI_SetComponentAction(c, 2, false); break;
    case 4:
      if (ctx.op === 0x68 || ctx.op === 0x69) frame.UI_SetComponentSingle(c, false); else frame.UI_SetComponentActivated(c, false);
      break;
    default: break;
  }
}

/**
 * EvtPopup::CloseEvtPopup 0x7ea84.
 * @param {any} ctx
 */
function selectClosePopup(ctx) {
  const S = ctx.S;
  S.state = -1; S.f16 = 0xff; S.f17 = 0xff; S.secs16 = -1; // `strb -1` into the byte cells (+0x16 / +0x17)
  selectEmit(ctx, 'closed');
}

/**
 * EventMgr::SetSelectOkKey 0x85990 (also the DrawSTimer expiry commit 0x85f10).
 * @param {any} ctx
 */
function selectOkKey(ctx) {
  const S = ctx.S;
  S.state = 2;
  selectSelMot(ctx);
  selectEmit(ctx, 'switchWrite', u16(s16((S.groupBase << 2) + S.cur)), 1);
  if (ctx.withText) selectEmit(ctx, 'questionKey'); // KeyPressedInTextBox 0x85a30
}

/**
 * Menu::SetCurSel 0xab6fc.
 * @param {any} ctx
 * @param {any} v
 * @returns {any}
 */
function selectSetCurSel(ctx, v) {
  const S = ctx.S;
  if (S.max <= v) return 0;
  S.cur = v;
  return v !== -1 ? 1 : 0;
}

/**
 * The select arm of EventMgr::onReleasedComponent 0x86480; false when the
 * component is not the choice bar.
 * @param {any} ctx
 * @param {any} c
 * @param {any} sub
 * @returns {any}
 */
function selectOnReleased(ctx, c, sub) {
  const S = ctx.S;
  if (c !== selectComp(ctx)) return false;
  if (S.state !== 1) return true; // `cmp r7,#1; bne` 0x865a4
  if (sub === S.cur) { // 0x8670c: SE 0x656, KeyReleased(0x10) -> SetSelectOkKey
    selectEmit(ctx, 'se', SEL_SFX_OK);
    if (S.cur !== -1) selectOkKey(ctx);
    return true;
  }
  selectEmit(ctx, 'se', SEL_SFX_MOVE);
  selectSetCurSel(ctx, sub);
  if (S.cur === -1 && S.paused) selectStimerPause(ctx, 0); // 0x86734
  selectSelMot(ctx);
  return true;
}

/**
 * UI_OnSpriteEndFrame 0x8992c, select arm.
 * @param {any} ctx
 * @param {any} c
 * @param {any} action
 * @returns {any}
 */
function selectUiOnSpriteEnd(ctx, c, action) {
  const S = ctx.S;
  if (c !== selectComp(ctx)) return false;
  if (action === 0) return true;
  if (S.state === 1) return true;
  S.state += 1;
  selectSelMot(ctx);
  return true;
}

/**
 * EventMgr::KeyReleased 0x861f0, select arm: OK key (0x10 / 0x1000) answers
 * the highlighted bar.
 * @param {any} ctx
 * @param {any} key
 * @returns {any}
 */
function selectKeyReleased(ctx, key) {
  const S = ctx.S;
  if (!S.isOpen()) return false;
  if (key !== 0x10 && key !== 0x1000) return false;
  if (S.state !== 1) return true;
  if (S.cur === -1) return true;
  selectOkKey(ctx);
  return true;
}

/**
 * Text row origin of choice `slot` in the scene view struct.
 * @param {any} ctx
 * @param {any} slot
 * @returns {any}
 */
function selectRowOrigin(ctx, slot) {
  const { s2, s4, s6, s8 } = ctx.view;
  const half = s16(s6) >> 1;
  if (ctx.withText) {
    const dx = slot === 1 ? 0x36 : slot === 2 ? 0x39 : 0x3b;
    return { x: u16(s2 - dx + half), y: u16(s4 + 0x3d + SEL_ROW_PITCH * slot) };
  }
  const bias = ctx.op === 0x68 ? 0xffa8 : 0xffc7;
  return { x: u16(s2 - 0x3f + half), y: u16(u16(s4 + s8 + bias) + SEL_ROW_PITCH * slot) };
}

/**
 * EventMgr::DrawSTimer 0x85a3c (the readout, the cells and the gates:
 * select-timer.js).
 * @param {any} ctx
 * @param {any} g
 */
function selectDrawSTimer(ctx, g) {
  const S = ctx.S;
  const t = stimerRead4(S, u32(ctx.now()));
  if (stimerShown4(S.state, S.variant)) { // state 1 / 2 and the variant byte (0x85afc-0x85b0c, 0x85b70-0x85b78)
    const cw = Math.trunc(SEL_TIMER_STRIP.w / SEL_TIMER_STRIP.cols);
    const img = { rec: SEL_TIMER_STRIP.rec, child: SEL_TIMER_STRIP.child, w: SEL_TIMER_STRIP.w, h: SEL_TIMER_STRIP.h };
    for (const c of stimerCells4(stimerFields4(t, S.limit), ctx.view, cw)) { // 0x85c64 ... 0x85f00
      g.drawImageClip(img, c.x, c.y, cw, SEL_TIMER_STRIP.h, c.col * cw, 0, 9);
    }
  }
  // 0x85b10-0x85b28: elapsed >= limit while waiting for a tap answers the highlighted bar (SetSelectOkKey 0x85f10)
  if (stimerExpired4(t, S.limit, S.state)) selectOkKey(ctx);
}

/**
 * EventMgr::DrawBattleComponent 0x7f28c (PostRender branch `[em+0x31a] != 0`
 * 0x8a500): on the quarrel page the single choice components 0xf / 0x10 of
 * ops 0x68 / 0x69 are drawn here, not by UIRender.
 * @param {any} ctx
 * @param {any} g
 */
function selectDrawBattleComponent(ctx, g) {
  const { frame } = ctx;
  if (frame.UI_GetSceneIndex() !== 2) return;
  if (frame.UI_GetComponentSingle(0xf)) frame.UI_DrawSingleComponent(g, 0xf);
  if (frame.UI_GetComponentSingle(0x10)) frame.UI_DrawSingleComponent(g, 0x10);
}

/**
 * EventMgr::DrawSelect 0x85f54 (PostRender).
 * @param {any} ctx
 * @param {any} g
 */
function selectPostRender(ctx, g) {
  const S = ctx.S;
  if (S.f31a) selectDrawBattleComponent(ctx, g);
  if (S.state === 4) { selectClosePopup(ctx); S.f31a = 0; return; } // `strbne 0,[em+0x31a]` 0x86190
  if (S.state === 1 || S.state === 2) {
    for (let slot = 0; slot < S.max; slot += 1) {
      const str = ctx.getString(S.optionIds[slot]);
      const o = selectRowOrigin(ctx, slot);
      // EFont::DrawOutText(x, y, str) 0x7d570 -> DrawSDKString(x, y, 1000, str, 0, 0, len, 0, fcolor, bcolor, 1, 0, 0)
      g.push({ op: 'text', x: o.x, y: o.y, w: 1000, id: null, enc: ENC_CSTRING, hex: hexOf(str),
        args: [0, 0, str.length, 0, SEL_TEXT_COLORS.fore, SEL_TEXT_COLORS.back, 1, 0, 0] });
    }
  }
  if (S.secs16 <= 0) return; // untimed (-1): no countdown at all
  if (S.cur !== -1 && S.paused) selectStimerPause(ctx, 0); // 0x85fac: the countdown starts with the first highlighted bar
  selectDrawSTimer(ctx, g);
}

/**
 * EventMgr::SetSelect 0x874e4, the arming tail run once at open.
 * @param {any} ctx
 */
function selectInit(ctx) {
  const S = ctx.S;
  const secs = S.b[0];
  S.secs16 = secs === 0 ? -1 : secs;
  selectStimerOn(ctx, secs === 0 ? -1000 : secs * 1000, ctx.withText ? S.b[1] === 1 : 0);
  selectStimerPause(ctx, 1);
  S.acc = 0; // `str 0,[evm,#0x73c]` 0x875e0 / 0x87704
  S.state = 0;
  selectSelMot(ctx);
  if (ctx.withText) selectEmit(ctx, 'question', S.questionId); // SetTextBox(b[2], 0) 0x87724
  S.f17 = u8(-0x56);
  S.cur = 0; S.max = ctx.max; // Menu::SetMenu(max, 1, max) = SetSelMenu(max, 1, max, 0)
  S.cur = -1; // SetCurSel(-1)
  S.f16 = 1;
  if (ctx.withText) ctx.frame.UI_SetComponentActivated(0, true);
  if (ctx.op === 0x68) ctx.frame.UI_SetComponentSingle(0x10, true);
  else if (ctx.op === 0x69) ctx.frame.UI_SetComponentSingle(0x0f, true);
  else ctx.frame.UI_SetComponentActivated(selectComp(ctx), true);
}

/**
 * Open a choice box (EventMgr::SetSelect).
 * @param {object} p
 * @param {any} p.frame BaseFrame-like: UI_SetComponentAction / UI_SetComponentActivated / UI_SetComponentSingle
 * @param {number} p.op 0x68..0x6b
 * @param {number[]} p.bytes the operand bytes (secs, [flag, question id,] option ids..., group id)
 * @param {()=>number} p.now the app clock in ms (getAppTime)
 * @param {(id:number)=>Uint8Array} p.getString Interpreter::Strings::getString
 * @param {{s2:number,s4:number,s6:number,s8:number}} p.view Scene::InitVar view struct S (+2/+4 u16, +6/+8 s16)
 * @param {any} [p.sinks] se(id), switchWrite(index, value), question(id), questionKey(), closed()
 * @param {number} [p.f31a]
 */
export function createSelectBox({ frame, op, bytes, now, getString, view, sinks = {}, f31a = 0 }) {
  if (!SEL_OPS.includes(op)) throw new RangeError(`rop4 select: unsupported op ${op}`);
  const need = selOperandCount(op);
  if (!Array.isArray(bytes) || bytes.length < need) throw new RangeError(`rop4 select: op ${op} needs ${need} operand bytes`);
  const b = bytes.slice(0, need).map(u8);
  const withText = selHasQuestion(op);
  const max = selOptionCount(op);
  const first = withText ? 3 : 1;
  if (!withText) f31a = 1;
  const S = /** @type {any} */ ({
    op, b, withText,
    // EvtPopup (SEL) cells
    cur: 0, max: 0, state: 0, f16: 0, f17: 0, secs16: -1,
    // EventMgr timer cells
    limit: 0, base: 0, acc: 0, paused: 0, variant: 0,
    f31a, // EventMgr +0x31a: set by ops 0x68 / 0x69 (`strb 1,[r4,#0x31a]` 0x87540), cleared at the close
    groupBase: b[first + max], // SetSelectOkKey reads `[em + (3|1) + GetMaxSel + 0xd6]` 0x859e8
    optionIds: b.slice(first, first + max),
    questionId: withText ? b[2] : null,
  });
  const ctx = { S, frame, op, view, now, sinks, getString, withText, max };
  /** EvtPopup::IsSelectPopup 0x7e914. */
  S.isOpen = () => S.f16 === 1 && (S.secs16 === -1 || S.secs16 > 0);
  S.onReleasedComponent = (/** @param {any} c @param {any} sub */ (c, sub) => selectOnReleased(ctx, c, sub));
  S.uiOnSpriteEndFrame = (/** @param {any} c @param {any} action */ (c, action) => selectUiOnSpriteEnd(ctx, c, action));
  S.keyReleased = (/** @param {any} key */ (key) => selectKeyReleased(ctx, key));
  S.postRender = (/** @param {any} g */ (g) => selectPostRender(ctx, g));
  selectInit(ctx);
  return S;
}
