/** RoP5 (Gray City) KEYPAD minigame — the form-40 code-entry controller
 * (op243, `cMiniGame_Keypad`), byte-modelled from the guest binary.
 *
 * Truth (guest THUMB, libmyst.original.arm32, re-read for P5-C33):
 *  - install op243 @0x11361e: StopSkip @0x10ffb2 + SetDeadAllEventUiForm(-1)
 *    @0x1492f0, then `Keypad::Run(bank+u32@8, sxth@12, sxth@14)` @0x1648d4
 *    (direct lane @0x11365e; var lane double-derefs the string var).
 *  - Run creates form 40 (`movs r1,#0x28` @0x1648e8) and tails into
 *    `SetKeypadParam(str, p2, p3)` @0x16476c: target string -> [0x134],
 *    strlen -> [0x138], ok script -> [0x140], fail script -> [0x144],
 *    digit sprites reset (`__SetDigitSprite(i,-1)`), `__ChangeState(3)`.
 *  - ctor @0x163f8c: result [0x13c]=ok[0x140]=fail[0x144]=-1, state
 *    s8[0x150]=-1, entered buffer [0x148..+7] zeroed, cursor s8[0x14f]=0,
 *    fade s16[0x16c]=0, verdict counter s16[0x16e]=0. A fresh form is
 *    constructed per Run, so each launch starts from this state.
 *  - `__ChangeState(s8)` @0x164108 (tbb @0x16411e, same-state is a no-op):
 *    0 play (touch layer shown), 1 success ([0x13c]=[0x140], sound 57),
 *    2 fail ([0x13c]=[0x144], sound 58), 3 intro ([0x16c]=100),
 *    4 exit ([0x16c]=0). States 1/2 also zero [0x16e].
 *  - per-frame draws drive the timers: ForeLayer @0x16423c — state 3:
 *    [0x16c] -= 10 per frame, at <=0 `__ChangeState(0)`; state 4:
 *    [0x16c] += 10 (cap 100), at >99 `RunEventScript([0x13c])` @0x150ea4
 *    when [0x13c] >= 0, then the form closes @0x1a0634. BGLayer @0x1642d0 —
 *    [0x16e]++ per frame ONLY when a static verdict sprite is shown: the
 *    gate reads bit15 (hidden, `Show @0x19c372`) of [0x90]/[0x9c] +0x14 and
 *    holds while BOTH are hidden. `__ChangeUICtrlVisable` @0x164034 hides
 *    the pair then shows+restarts (`ToFirstCut @0x19ec8a`) the animated
 *    sprite; its wrap fires `OnSpriteEnd` @0x1640b8 which shows the static
 *    sprite — from the next BGLayer draw the counter runs to >59.
 *  - keys (`CheckAreaTouchTypeState` @0x1a067e; only touch-type 3 acts,
 *    types 1/2/4 only move the press sprite): digit wrappers pass codes
 *    0..9, Star 10 (@0x1646a6), Sharp 11 (@0x164694) to
 *    `__ProcNumberKeyInput` @0x1645c4, which maps through the char table
 *    "0123456789*#" @0x27d938, appends only while cursor < len [0x138],
 *    and always plays sound 56 on the act arm. KeyBack @0x16452c:
 *    cursor>0 -> cursor-- and entered[cursor]=0; sound 56 always.
 *    KeyEnter @0x164374: sound 56, then byte-compare target[i] vs
 *    entered[i] for ALL len bytes (cursor is never consulted — unentered
 *    slots hold the ctor's 0) -> `__ChangeState(1|2)`. CancelBtn
 *    @0x164320: [0x13c]=[0x144], `__ChangeState(4)`, sound 59.
 *  - the script thread polls `Keypad::Proc` @0x163f74 (bl @0x110466):
 *    done iff the singleton is null, i.e. when the closed form is gone.
 *    The VM mirrors that as the `keypad` park released by `resolveKeypad`.
 *
 * Presentation data (staged form 40, `parseRoP5Forms`): the touch layer
 * (reg 26) holds 15 panels — a 3x4 grid (84x71 at centered x -185/-95/-5,
 * y -93/-11/72/154), Back (90,-93), Enter (89,-19, 91x250) and Cancel
 * (0,0,130x130, corner-anchored). Key faces are sprite set 457 indices
 * 2..15 in registration order (Key1 member [0xa4] = reg 8 ... KeyEnter
 * [0xd8] = reg 21); the number area is 6 slots of 37px (reg 1 children).
 * Entered glyphs resolve through a runtime sheet in `__SetDigitSprite`
 * @0x1643f4 (code -1 -> 0x127 at the cursor slot, else 0x126), so the
 * surface publishes the entered characters + cursor, never guessed
 * sprite ids for the digits themselves.
 *
 * Pure: no canvas, no DOM. The boot loop owns stepping, sounds (the ids
 * above through `audio.playUiSound`, the `PlayUISoundFx` @0x10f758 lane)
 * and the terminal `session.resolveKeypad(result)` fire.
 *
 * @module ui/rop5/mg-keypad
 */
import { rop5UiError } from '../errors.js';
import { ROP5_CANCEL_DURATIONS, rop5CutWalk } from './form.js';

function fail(kind, message) {
  throw rop5UiError(kind, message);
}

/** Char table @0x27d938 (memcpy'd 12 bytes @0x16460c). */
export const ROP5_KEYPAD_CHARS = '0123456789*#';

/** `__ChangeState` states (s8 [0x150], @0x164108). */
export const ROP5_KEYPAD_STATE = Object.freeze({
  PLAY: 0, SUCCESS: 1, FAIL: 2, INTRO: 3, EXIT: 4,
});

/** PlayUISoundFx ids (@0x10f758): key/back/enter act, success, fail, cancel. */
export const ROP5_KEYPAD_SOUNDS = Object.freeze({
  key: 56, success: 57, fail: 58, cancel: 59,
});

/** Fade counter [0x16c]: +-10 per ForeLayer frame, span 0..100. */
export const ROP5_KEYPAD_FADE_STEP = 10;
export const ROP5_KEYPAD_FADE_MAX = 100;
/** Verdict counter [0x16e]: exit when it exceeds 59 (@0x16430c cmp #0x3b). */
export const ROP5_KEYPAD_VERDICT_LIMIT = 59;
/** Ctor entered-buffer size (memset [0x148], 7 @0x163fd4). */
export const ROP5_KEYPAD_ENTERED_CAP = 7;
/** Digit display slots (memset [0x154], 0x18/4 @0x164006; form reg 1). */
export const ROP5_KEYPAD_SLOTS = 6;

/**
 * Authored form-40 geometry (staged gameui parse): `rect` is the authored
 * [x, y, w, h]; `anchor:'center'` = the S8=68 centered panels (surface pos
 * = centre + authored xy), `anchor:'corner'` = the S8=-128 top-left panel.
 * `sprite` = set-457 face index in registration order (null = no face
 * sprite of its own in the form: Cancel rides the set-263 cluster).
 */
export const ROP5_KEYPAD_KEYS = Object.freeze([
  { key: '1', code: 1, reg: 27, rect: [-185, -93, 84, 71], anchor: 'center', sprite: 2 },
  { key: '2', code: 2, reg: 28, rect: [-95, -93, 84, 71], anchor: 'center', sprite: 3 },
  { key: '3', code: 3, reg: 29, rect: [-5, -93, 84, 71], anchor: 'center', sprite: 4 },
  { key: '4', code: 4, reg: 30, rect: [-185, -11, 84, 71], anchor: 'center', sprite: 5 },
  { key: '5', code: 5, reg: 31, rect: [-95, -11, 84, 71], anchor: 'center', sprite: 6 },
  { key: '6', code: 6, reg: 32, rect: [-5, -11, 84, 71], anchor: 'center', sprite: 7 },
  { key: '7', code: 7, reg: 33, rect: [-185, 72, 84, 71], anchor: 'center', sprite: 8 },
  { key: '8', code: 8, reg: 34, rect: [-95, 72, 84, 71], anchor: 'center', sprite: 9 },
  { key: '9', code: 9, reg: 35, rect: [-5, 72, 84, 71], anchor: 'center', sprite: 10 },
  { key: '*', code: 10, reg: 36, rect: [-185, 154, 84, 71], anchor: 'center', sprite: 11 },
  { key: '0', code: 0, reg: 37, rect: [-95, 154, 84, 71], anchor: 'center', sprite: 12 },
  { key: '#', code: 11, reg: 38, rect: [-5, 154, 84, 71], anchor: 'center', sprite: 13 },
  { key: 'back', code: -1, reg: 39, rect: [90, -93, 84, 71], anchor: 'center', sprite: 14 },
  { key: 'enter', code: -2, reg: 40, rect: [89, -19, 91, 250], anchor: 'center', sprite: 15 },
  { key: 'cancel', code: -3, reg: 41, rect: [0, 0, 130, 130], anchor: 'corner', sprite: null },
].map((k) => Object.freeze({ ...k, rect: Object.freeze([...k.rect]) })));

/** Number-area authored rect (form reg 1: 6 slots x 37px, centered). */
export const ROP5_KEYPAD_DISPLAY = Object.freeze({
  rect: Object.freeze([-118, -200, 222, 68]), anchor: 'center', slotW: 37,
});

/** Key-face / plate sprite set (form 40 sprite tails: set 457). */
export const ROP5_KEYPAD_SPRITE_SET = 457;

/** Plate sprites in form-child (paint) order: idx0 under the keys, idx34
 * and idx1 above them (authored rects, centred anchor; staged form 40). */
export const ROP5_KEYPAD_PLATES = Object.freeze([
  Object.freeze({ sprite: 0, dataIdx: 0, role: 'keypad-frame', rect: Object.freeze([-227, -237, 433, 497]), anchor: 'center', over: false }),
  Object.freeze({ sprite: 34, dataIdx: 34, role: 'keypad-panel-top', rect: Object.freeze([-228, -238, 433, 235]), anchor: 'center', over: true }),
  Object.freeze({ sprite: 1, dataIdx: 1, role: 'keypad-metal-frame', rect: Object.freeze([-290, -277, 576, 568]), anchor: 'center', over: true }),
]);

/** Verdict panels (form regs 2/5): anim sprite plays first, the static
 * sprite replaces it at OnSpriteEnd @0x1640b8 via __ChangeUICtrlVisable. */
export const ROP5_KEYPAD_VERDICT = Object.freeze({
  success: Object.freeze({ anim: 30, statik: 31, rect: Object.freeze([-152, -200, 290, 68]), anchor: 'center' }),
  fail: Object.freeze({ anim: 32, statik: 33, rect: Object.freeze([-186, -222, 361, 113]), anchor: 'center' }),
});

/** Cancel cluster (set 263): intro anim -> static -> outro anim, pressed
 * still; panel authored (0,0,109,110) corner-anchored (staged form 40). */
export const ROP5_KEYPAD_CANCEL = Object.freeze({
  set: 263, intro: 1, statik: 0, outro: 2, pressed: 4,
  rect: Object.freeze([0, 0, 109, 110]), anchor: 'corner',
});

/** Authored anim lengths (staged sprite data, sum of duration+1 per cut —
 * the `NextCut @0x192977` wrap): verdict anims set457 data30/32, cancel
 * intro set263 data1. The boot recomputes these from the mount's parsed
 * sets when art is present; these constants are the staged-byte values. */
export const ROP5_KEYPAD_VERDICT_ANIM_TICKS = 10;
export const ROP5_KEYPAD_CANCEL_INTRO_TICKS = 7;

/** BGLayer dim: FillFullAlphaRect(0,0,0,50) @0x1642d2. */
export const ROP5_KEYPAD_DIM_ALPHA = 50;

/**
 * Digit sprite rule (`__SetDigitSprite` @0x1643f4): the sprite-spec table
 * in SET_40 — set u16 @0x494 (entry 0x125), data s16 per entry at +2:
 * 0x126 empty, 0x127 cursor, 0x128..0x133 = key codes 0..11. Created via
 * `SetSprite` @0x1814cc per slot. Null when the sheet is too short.
 */
export function roP5KeypadDigitArt(tables) {
  const rows = tables?.sheets?.SET_40?.rows;
  if (!rows || rows.byteLength < 0x4d0) return null;
  const dv = new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
  const byCode = [];
  for (let i = 0; i < 12; i++) byCode.push(dv.getInt16((0x128 + i) * 4 + 2, true));
  return Object.freeze({
    set: dv.getUint16(0x494, true),
    empty: dv.getInt16(0x126 * 4 + 2, true),
    cursor: dv.getInt16(0x127 * 4 + 2, true),
    byCode: Object.freeze(byCode),
  });
}

const toBytes = (code) => {
  if (typeof code !== 'string') fail('bad-keypad-code', `code must be a string, got ${typeof code}`);
  const out = [];
  for (let i = 0; i < code.length; i++) {
    const b = code.charCodeAt(i);
    if (b > 0xff) fail('bad-keypad-code', `code byte ${i} is not a single byte: ${b}`);
    out.push(b);
  }
  return out;
};

/**
 * Fresh controller = ctor @0x163f8c + SetKeypadParam @0x16476c +
 * `__ChangeState(3)`. `code` is the bank string the op resolved;
 * `okScript`/`failScript` are the relative RunEventScript ids (sxth@12/14;
 * -1 keeps the ctor sentinel: the exit then fires nothing @0x164292).
 */
export function createRoP5Keypad({
  code, okScript = -1, failScript = -1,
  verdictAnimTicks = null, cancelIntroTicks = null,
} = {}) {
  const target = toBytes(code);
  const animOf = (v, dflt) => (Number.isInteger(v) && v >= 0 ? v : dflt);
  return {
    kind: 'keypad',
    formId: 40,
    target, // [0x134] bytes
    code,
    len: target.length, // [0x138]
    okScript: okScript | 0, // [0x140]
    failScript: failScript | 0, // [0x144]
    result: -1, // [0x13c]
    entered: new Array(ROP5_KEYPAD_ENTERED_CAP).fill(0), // [0x148..]
    cursor: 0, // s8 [0x14f]
    state: ROP5_KEYPAD_STATE.INTRO, // s8 [0x150] via ChangeState(3)
    fade: ROP5_KEYPAD_FADE_MAX, // s16 [0x16c] armed by state 3
    verdictFrames: 0, // s16 [0x16e]
    finished: false, // form closed (Proc's singleton-null @0x163f74)
    sounds: [], // PlayUISoundFx ids queued since the last drain
    frames: 0, // draw ticks elapsed (digit/cancel anim clocks)
    pressed: null, // key whose press overlay is shown (touch-type 1 arm)
    slotBorn: new Array(Math.max(0, target.length)).fill(0), // SetSprite times
    // BGLayer sprite-end gate @0x1642d0: [0x16e] holds while BOTH static
    // verdict sprites stay hidden (bit15 @+0x14; Show @0x19c372). The
    // verdict anim's wrap fires OnSpriteEnd @0x1640b8, which shows the
    // static sprite; only then does the counter run.
    verdictAnimTicks: Object.freeze({
      success: animOf(
        verdictAnimTicks && typeof verdictAnimTicks === 'object' ? verdictAnimTicks.success : verdictAnimTicks,
        ROP5_KEYPAD_VERDICT_ANIM_TICKS,
      ),
      fail: animOf(
        verdictAnimTicks && typeof verdictAnimTicks === 'object' ? verdictAnimTicks.fail : verdictAnimTicks,
        ROP5_KEYPAD_VERDICT_ANIM_TICKS,
      ),
    }),
    cancelIntroTicks: animOf(cancelIntroTicks, ROP5_KEYPAD_CANCEL_INTRO_TICKS),
    verdictAnimFrame: 0, // ticks since ChangeState(1|2) (ToFirstCut @0x19ec8a)
    verdictGateOpen: false, // OnSpriteEnd landed: static sprite visible
    exitAtFrame: -1, // frames at ChangeState(4) (cancel outro clock)
  };
}

function changeState(st, next) {
  if (st.state === next) return; // @0x164112 beq -> no-op
  if (next === ROP5_KEYPAD_STATE.SUCCESS) {
    st.result = st.okScript; // [0x13c]=[0x140] @0x164148
    st.verdictFrames = 0; // [0x16e]=0 @0x164184
    st.sounds.push(ROP5_KEYPAD_SOUNDS.success); // 0x39 @0x16417e
    // __ChangeUICtrlVisable(0,[0x94]) @0x164176: anim restarts (ToFirstCut
    // @0x19ec8a), static hidden -> the BGLayer gate closes.
    st.verdictAnimFrame = 0;
    st.verdictGateOpen = st.verdictAnimTicks.success <= 0;
  } else if (next === ROP5_KEYPAD_STATE.FAIL) {
    st.result = st.failScript; // [0x13c]=[0x144] @0x164192
    st.verdictFrames = 0; // [0x16e]=0 @0x1641c6
    st.sounds.push(ROP5_KEYPAD_SOUNDS.fail); // 0x3a @0x1641ca
    st.verdictAnimFrame = 0; // mode 1, [0xa0] @0x1641ba
    st.verdictGateOpen = st.verdictAnimTicks.fail <= 0;
  } else if (next === ROP5_KEYPAD_STATE.INTRO) {
    st.fade = ROP5_KEYPAD_FADE_MAX; // [0x16c]=100 @0x1641dc
  } else if (next === ROP5_KEYPAD_STATE.EXIT) {
    st.fade = 0; // [0x16c]=0 @0x164204
    st.exitAtFrame = st.frames;
  }
  if (next !== ROP5_KEYPAD_STATE.PLAY) st.pressed = null; // touch layer hides
  st.state = next; // strb [0x150] @0x16422c
}

/**
 * One keypress (`_pnlTouch_*__OnKeypress`). `key` is a ROP5_KEYPAD_KEYS
 * name ('0'..'9','*','#','back','enter','cancel'); `touchType` is the
 * `CheckAreaTouchTypeState` @0x1a067e value — only 3 (release-inside)
 * acts, the rest only moved the press sprite in the engine. Keys exist
 * only while the touch layer is shown, i.e. state PLAY (states 1-4 hide
 * [0xec] @0x16414c+): presses in any other state never reach a handler.
 * Returns the (mutated) state; sounds queue on `st.sounds`.
 */
export function pressRoP5Keypad(st, key, touchType = 3) {
  if (!st || st.kind !== 'keypad') fail('bad-keypad-state', 'press wants a createRoP5Keypad state');
  const def = ROP5_KEYPAD_KEYS.find((k) => k.key === key);
  if (!def) fail('bad-keypad-key', `unknown keypad key ${String(key)}`);
  if (st.finished || st.state !== ROP5_KEYPAD_STATE.PLAY) return st;
  // Press-sprite arms (Show @0x19c372 via vt+0x58): type 1 shows this
  // key's overlay, types 2/4 hide it, type 3 hides it and acts.
  if (touchType === 1) { st.pressed = key; return st; }
  if (touchType === 2 || touchType === 4) {
    if (st.pressed === key) st.pressed = null;
    return st;
  }
  if (touchType !== 3) return st;
  st.pressed = null;
  if (def.code >= 0) {
    // __ProcNumberKeyInput ACT @0x1645f6: append gates on cursor < len.
    if (st.cursor < st.len) {
      st.entered[st.cursor] = ROP5_KEYPAD_CHARS.charCodeAt(def.code); // @0x164626
      st.slotBorn[st.cursor] = st.frames; // SetDigitSprite(cursor, code)
      st.cursor += 1; // [0x14f]++ @0x164638
      if (st.cursor < st.len) st.slotBorn[st.cursor] = st.frames; // cursor slot
    }
    st.sounds.push(ROP5_KEYPAD_SOUNDS.key); // @0x16465a (also at full length)
    return st;
  }
  if (def.key === 'back') {
    // KeyBack ACT @0x16454e: erase only when something is entered.
    if (st.cursor > 0) {
      st.cursor -= 1; // @0x164564
      st.entered[st.cursor] = 0; // @0x16459c
      // SetDigitSprite(cursor+1,-1) if within len, then (cursor,-1)
      if (st.cursor + 1 < st.len) st.slotBorn[st.cursor + 1] = st.frames;
      st.slotBorn[st.cursor] = st.frames;
    }
    st.sounds.push(ROP5_KEYPAD_SOUNDS.key); // @0x1645a2
    return st;
  }
  if (def.key === 'enter') {
    st.sounds.push(ROP5_KEYPAD_SOUNDS.key); // @0x1643a4
    // Byte-compare ALL len bytes @0x1643b8-cc (cursor never consulted).
    let equal = true;
    for (let i = 0; i < st.len; i++) {
      if (st.target[i] !== st.entered[i]) { equal = false; break; }
    }
    changeState(st, equal ? ROP5_KEYPAD_STATE.SUCCESS : ROP5_KEYPAD_STATE.FAIL);
    return st;
  }
  // CancelBtn ACT @0x164340: fail script, straight to the exit fade.
  st.result = st.failScript; // [0x13c]=[0x144] @0x164348
  changeState(st, ROP5_KEYPAD_STATE.EXIT);
  st.sounds.push(ROP5_KEYPAD_SOUNDS.cancel); // 0x3b @0x164352
  return st;
}

/**
 * One rendered frame: ForeLayer @0x16423c (intro/exit fades) + BGLayer
 * @0x1642d0 (verdict counter). On the exit edge (>99) the engine fires
 * `RunEventScript(result)` when result >= 0 and closes the form; here
 * that lands as `st.finished = true` with `st.result` for the host's
 * `resolveKeypad` fire (the -1 sentinel fires nothing @0x164292).
 */
export function tickRoP5Keypad(st) {
  if (!st || st.kind !== 'keypad') fail('bad-keypad-state', 'tick wants a createRoP5Keypad state');
  if (st.finished) return st;
  st.frames += 1;
  if (st.state === ROP5_KEYPAD_STATE.INTRO) {
    // @0x164260: the <=0 test runs BEFORE the -10 step @0x164272, so the
    // intro spends one frame at fade 0 before ChangeState(0) @0x16426c.
    if (st.fade <= 0) changeState(st, ROP5_KEYPAD_STATE.PLAY);
    else st.fade = Math.max(0, st.fade - ROP5_KEYPAD_FADE_STEP);
  } else if (st.state === ROP5_KEYPAD_STATE.SUCCESS || st.state === ROP5_KEYPAD_STATE.FAIL) {
    // BGLayer @0x1642d0 draws before the verdict sprites: [0x16e] counts
    // only when a static verdict sprite is already shown (not both
    // hidden). The anim wrap + OnSpriteEnd @0x1640b8 shows it, so the
    // wrap tick itself does not count.
    if (st.verdictGateOpen) {
      st.verdictFrames += 1; // [0x16e]++ @0x164302
      if (st.verdictFrames > ROP5_KEYPAD_VERDICT_LIMIT) changeState(st, ROP5_KEYPAD_STATE.EXIT); // @0x164314
    } else {
      st.verdictAnimFrame += 1;
      const ticks = st.state === ROP5_KEYPAD_STATE.SUCCESS
        ? st.verdictAnimTicks.success : st.verdictAnimTicks.fail;
      if (st.verdictAnimFrame >= ticks) st.verdictGateOpen = true; // OnSpriteEnd
    }
  } else if (st.state === ROP5_KEYPAD_STATE.EXIT) {
    if (st.fade > 99) { // @0x16428a cmp #0x63
      st.finished = true; // fire ([0x13c]>=0 @0x164294) + close @0x1a0634
    } else {
      st.fade = Math.min(ROP5_KEYPAD_FADE_MAX, st.fade + ROP5_KEYPAD_FADE_STEP); // @0x1642b2
    }
  }
  return st;
}

/** `Keypad::Proc` @0x163f74: done iff the form singleton is gone. */
export function roP5KeypadDone(st) {
  return !st || st.finished === true;
}

/** Drain the queued PlayUISoundFx ids (host plays them in order). */
export function takeRoP5KeypadSounds(st) {
  if (!st || !Array.isArray(st.sounds) || st.sounds.length === 0) return [];
  const out = st.sounds.slice();
  st.sounds.length = 0;
  return out;
}

const surfaceRect = (rect, anchor, width, height) => {
  const [x, y, w, h] = rect;
  if (anchor === 'center') return { x: Math.trunc(width / 2) + x, y: Math.trunc(height / 2) + y, w, h };
  if (anchor === 'corner') return { x: width - w - x, y, w, h };
  return { x, y, w, h };
};

function keypadPlateRect(geometry, plate, width, height) {
  const form = geometry?.form;
  if (form?.formId !== 40 || !geometry?.layout?.rects) {
    return surfaceRect(plate.rect, plate.anchor, width, height);
  }
  let found = null;
  const walk = (control) => {
    if (found) return;
    const tail = control?.tail;
    if (control?.kind === 3 && tail?.spriteSetId === ROP5_KEYPAD_SPRITE_SET
      && tail.spriteIndex === plate.sprite) {
      const rect = geometry.layout.rects.get(control);
      if (rect) found = { x: rect.x, y: rect.y, w: rect.w, h: rect.h };
      return;
    }
    for (const child of control?.children ?? []) walk(child);
  };
  for (const top of form.children ?? []) walk(top);
  return found ?? surfaceRect(plate.rect, plate.anchor, width, height);
}

/**
 * The player-visible surface: state, the entered characters (slots past
 * the cursor read as ''), the cursor slot, the fade level [0x16c] as an
 * alpha (intro 100->0 reveals, exit 0->100 covers @0x164254), and every
 * key with its surface rect + set-457 face. Keys are live only in PLAY.
 */
export function roP5KeypadSurface(st, { width = 960, height = 640 } = {}) {
  if (!st || st.kind !== 'keypad') return null;
  const entered = st.entered.slice(0, st.cursor).map((b) => String.fromCharCode(b)).join('');
  return Object.freeze({
    kind: 'keypad',
    formId: 40,
    state: st.state,
    finished: st.finished,
    result: st.result,
    len: st.len,
    cursor: st.cursor,
    entered,
    slots: Math.min(st.len, ROP5_KEYPAD_SLOTS),
    fade: st.fade,
    alpha: st.fade / ROP5_KEYPAD_FADE_MAX,
    geometry: st.geometry,
    plates: Object.freeze(ROP5_KEYPAD_PLATES.map((p) => Object.freeze({
      dataIdx: p.dataIdx,
      sprite: p.sprite,
      role: p.role,
      over: p.over,
      rect: Object.freeze(keypadPlateRect(st.geometry, p, width, height)),
    }))),
    display: Object.freeze({
      ...(st.geometry?.layout?.reg?.[1]
        ?? surfaceRect(ROP5_KEYPAD_DISPLAY.rect, ROP5_KEYPAD_DISPLAY.anchor, width, height)),
      slotW: ROP5_KEYPAD_DISPLAY.slotW,
    }),
    spriteSet: ROP5_KEYPAD_SPRITE_SET,
    frames: st.frames,
    pressed: st.pressed,
    // Per-slot digit sprites (SetSprite @0x1814cc creations): kind follows
    // the cursor (@0x164448: cursor slot vs empty), `born` restarts the
    // slot's anim clock exactly where SetDigitSprite recreated it.
    digits: Object.freeze(Array.from({ length: st.len }, (_, i) => Object.freeze({
      kind: i < st.cursor ? 'digit' : (i === st.cursor ? 'cursor' : 'empty'),
      code: i < st.cursor ? ROP5_KEYPAD_CHARS.indexOf(String.fromCharCode(st.entered[i])) : -1,
      born: st.slotBorn[i] ?? 0,
    }))),
    verdict: Object.freeze({
      animFrame: st.verdictAnimFrame,
      gateOpen: st.verdictGateOpen,
      frames: st.verdictFrames,
    }),
    cancel: Object.freeze({
      stage: st.state === ROP5_KEYPAD_STATE.EXIT ? 'outro'
        : st.pressed === 'cancel' ? 'pressed'
          : st.frames < st.cancelIntroTicks ? 'intro' : 'static',
      frame: st.state === ROP5_KEYPAD_STATE.EXIT
        ? st.frames - Math.max(0, st.exitAtFrame) : st.frames,
      rect: Object.freeze(st.geometry?.layout.reg[22] ?? surfaceRect(ROP5_KEYPAD_CANCEL.rect, ROP5_KEYPAD_CANCEL.anchor, width, height)),
    }),
    keys: Object.freeze(ROP5_KEYPAD_KEYS.map((k) => Object.freeze({
      key: k.key,
      reg: k.reg,
      sprite: k.sprite,
      live: st.state === ROP5_KEYPAD_STATE.PLAY && !st.finished,
      pressed: st.pressed === k.key,
      rect: Object.freeze(st.geometry?.layout.reg[k.reg] ?? surfaceRect(k.rect, k.anchor, width, height)),
    }))),
  });
}

const spriteOp = (setNo, dataIdx, cutIdx, rect) => ({
  kind: 'sprite', stage: 'uiOverlay', x: rect.x, y: rect.y,
  sprite: { setNo, dataIdx, cutIdx },
});

/** Staged set-457 cut durations (`1_457.bin`, all zero except the panel-top
 *  plate data 34 held 1 tick per cut). Digit slots 16..29 are 4/6-cut
 *  duration-0 clips; verdict anims 30/32 are 10 cuts, statics 31/33 six. */
const KEYPAD_CUT_DURATIONS = Object.freeze({
  16: Object.freeze([0, 0, 0, 0]),
  17: Object.freeze([0, 0, 0, 0, 0, 0]),
  18: Object.freeze([0, 0, 0, 0, 0, 0]),
  19: Object.freeze([0, 0, 0, 0, 0, 0]),
  20: Object.freeze([0, 0, 0, 0, 0, 0]),
  21: Object.freeze([0, 0, 0, 0, 0, 0]),
  22: Object.freeze([0, 0, 0, 0, 0, 0]),
  23: Object.freeze([0, 0, 0, 0, 0, 0]),
  24: Object.freeze([0, 0, 0, 0, 0, 0]),
  25: Object.freeze([0, 0, 0, 0, 0, 0]),
  26: Object.freeze([0, 0, 0, 0, 0, 0]),
  27: Object.freeze([0, 0, 0, 0, 0, 0]),
  28: Object.freeze([0, 0, 0, 0, 0, 0]),
  29: Object.freeze([0, 0, 0, 0, 0, 0]),
  30: Object.freeze([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  31: Object.freeze([0, 0, 0, 0, 0, 0]),
  32: Object.freeze([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  33: Object.freeze([0, 0, 0, 0, 0, 0]),
  34: Object.freeze([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]),
});

/** Default cut walk when the host supplies no `cutIdxOf`: NextCut over the
 *  staged durations. The cursor slot sprite is drawn through the direct
 *  DrawSprite path (`DrawNumberArea` @0x163e6c), whose counter freezes at
 *  the last cut (`counter+1 < GetCutCount` gate @0x181592) instead of
 *  wrapping; every other slot/plate ticks as a form element (wrap). */
function keypadDefaultCut(setNo, dataIdx, elapsed, freezeLast = false) {
  const steps = Number.isFinite(elapsed) ? Math.max(0, Math.trunc(elapsed)) : 0;
  if (setNo === 263) {
    if (dataIdx === 0) return rop5CutWalk(ROP5_CANCEL_DURATIONS.static, steps - ROP5_CANCEL_DURATIONS.intro.length);
    if (dataIdx === 2) return rop5CutWalk(ROP5_CANCEL_DURATIONS.outro, steps);
    return dataIdx === 1 ? rop5CutWalk(ROP5_CANCEL_DURATIONS.intro, steps) : 0;
  }
  const durations = KEYPAD_CUT_DURATIONS[dataIdx];
  if (!durations) return 0;
  // Freeze-at-last for the all-zero-duration cursor clip: one cut per draw
  // until the counter pins at the final cut.
  if (freezeLast) return Math.min(steps, durations.length - 1);
  return rop5CutWalk(durations, steps);
}

/** Native form-40 frame plates in form draw order. The rects are
 *  geometry-anchored when the mount published form 40 and fall back to
 *  the authored centre rects otherwise. `over` marks the plates drawn
 *  above the key faces. */
export function rop5KeypadFormPlates(surface) {
  if (!surface) return Object.freeze([]);
  const plates = surface.plates ?? ROP5_KEYPAD_PLATES.map((p) => ({
    dataIdx: p.sprite, sprite: p.sprite, role: p.role, over: p.over,
    rect: surfaceRect(p.rect, p.anchor, 960, 640),
  }));
  return Object.freeze(plates.map((p) => ({
    ...spriteOp(ROP5_KEYPAD_SPRITE_SET, p.dataIdx ?? p.sprite, 0, p.rect),
    role: p.role,
    over: p.over === true,
  })));
}

/**
 * Paint plan for one frame (form-40 draw order = form children order):
 * BGLayer dim (`FillFullAlphaRect(0,0,0,50)` @0x1642d2), plate idx0, the
 * number area (`DrawNumberArea` @0x163e6c: slots centred, 37px pitch),
 * the verdict anim/static (states 1/2; number area hidden there
 * @0x16414c), key press overlays (shown only while pressed — the face
 * sprites start hidden, `Show(1)` on touch-type 1), plates idx34/idx1,
 * the cancel cluster sprite, and the ForeLayer fade rect
 * (`FillFullAlphaRect(0,0,0,[0x16c])` @0x164244). `cutIdxOf(set, data,
 * elapsedTicks)` resolves an anim cut (host walks `NextCut @0x192977`);
 * without it, cut 0 is used. Ops ride `stage:'uiOverlay'` — the cflUi
 * form-stack pass (@0x114dd8) the engine draws this form in.
 */
export function roP5KeypadFx(surface, { tables = null, cutIdxOf = null, width = 960, height = 640 } = {}) {
  if (!surface || surface.finished) return [];
  const cut = (setNo, dataIdx, elapsed, freezeLast = false) => (cutIdxOf
    ? cutIdxOf(setNo, dataIdx, Math.max(0, elapsed | 0))
    : keypadDefaultCut(setNo, dataIdx, elapsed, freezeLast));
  const ops = [{
    kind: 'rect', stage: 'uiOverlay',
    el: { color: 0xff000000, alpha: ROP5_KEYPAD_DIM_ALPHA / 100, box: { x: 0, y: 0, w: width, h: height } },
  }];
  const plates = rop5KeypadFormPlates(surface).map((p) => (p.sprite.dataIdx === 34
    ? { ...p, sprite: { ...p.sprite, cutIdx: cut(ROP5_KEYPAD_SPRITE_SET, 34, surface.frames) } }
    : p));
  for (const p of plates) if (!p.over) ops.push(p);
  const inVerdict = surface.state === ROP5_KEYPAD_STATE.SUCCESS || surface.state === ROP5_KEYPAD_STATE.FAIL;
  if (!inVerdict) {
    const art = roP5KeypadDigitArt(tables);
    if (art) {
      const x0 = surface.display.x + ((surface.display.w - ROP5_KEYPAD_DISPLAY.slotW * surface.len) >> 1);
      surface.digits.forEach((d, i) => {
        // The cursor sprite is created on PLAY entry: the INTRO frames
        // draw digits/empties only (the BGLayer draw precedes the
        // ForeLayer transition that shows the cursor).
        if (d.kind === 'cursor' && surface.state === ROP5_KEYPAD_STATE.INTRO) return;
        const dataIdx = d.kind === 'digit' ? art.byCode[d.code] : d.kind === 'cursor' ? art.cursor : art.empty;
        if (!Number.isInteger(dataIdx)) return;
        ops.push(spriteOp(art.set, dataIdx, cut(art.set, dataIdx, surface.frames - d.born, d.kind === 'cursor'), {
          x: x0 + i * ROP5_KEYPAD_DISPLAY.slotW, y: surface.display.y,
        }));
      });
    }
  } else {
    const v = surface.state === ROP5_KEYPAD_STATE.SUCCESS ? ROP5_KEYPAD_VERDICT.success : ROP5_KEYPAD_VERDICT.fail;
    const rect = surfaceRect(v.rect, v.anchor, width, height);
    if (surface.verdict.gateOpen) {
      ops.push(spriteOp(ROP5_KEYPAD_SPRITE_SET, v.statik, cut(ROP5_KEYPAD_SPRITE_SET, v.statik, surface.verdict.frames), rect));
    } else {
      ops.push(spriteOp(ROP5_KEYPAD_SPRITE_SET, v.anim, cut(ROP5_KEYPAD_SPRITE_SET, v.anim, surface.verdict.animFrame), rect));
    }
  }
  for (const k of surface.keys) {
    if (k.pressed && k.sprite !== null && k.sprite !== undefined) {
      ops.push(spriteOp(ROP5_KEYPAD_SPRITE_SET, k.sprite, 0, k.rect));
    }
  }
  for (const p of plates) if (p.over) ops.push(p);
  const cancelData = {
    intro: ROP5_KEYPAD_CANCEL.intro, static: ROP5_KEYPAD_CANCEL.statik,
    outro: ROP5_KEYPAD_CANCEL.outro, pressed: ROP5_KEYPAD_CANCEL.pressed,
  }[surface.cancel.stage];
  ops.push(spriteOp(
    ROP5_KEYPAD_CANCEL.set, cancelData,
    cut(ROP5_KEYPAD_CANCEL.set, cancelData, surface.cancel.frame), surface.cancel.rect,
  ));
  // ForeLayer draws its rect on every INTRO frame (including the
  // fade-0 transition frame); PLAY/verdict/exit draw only while fading.
  if (surface.fade > 0 || surface.state === ROP5_KEYPAD_STATE.INTRO) {
    ops.push({
      kind: 'rect', stage: 'uiOverlay',
      el: { color: 0xff000000, alpha: surface.alpha, box: { x: 0, y: 0, w: width, h: height } },
    });
  }
  return ops;
}

/** Hit-test a surface point against the live keys; returns the key name or null. */
export function hitTestRoP5Keypad(surface, x, y) {
  if (!surface) return null;
  for (const k of surface.keys) {
    if (!k.live) continue;
    const r = k.rect;
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return k.key;
  }
  return null;
}
