// P6-VPF2: device-art paint tables + the UI-sprite group clock for the in-play
// surfaces (minigame forms 8/10/11/12/13/42, talent form 23, shop forms 30/26/27).
//
// Every table cites the THEATER guest address it was derived from (guest:
// .analysis/rop6/native/assets/guest/libmyst2.theater.5579f076.arm32).
// Record: .analysis/rop6/audit/VPF2-inplay-art.md. No image is ever opened;
// verification is numeric (ink boxes, edges, per-panel means).
//
// Sprite semantics (record S2): a kind-3 Sprite draws (set, dataIdx) at its
// anchored (x,y) (Construct @0x246b0d; Draw @0x243ad9). Construct auto-starts it
// (StartWithRepeatMode(mode) @0x246b72) unless id-word bit23 is set, so an
// auto-started mode-0 (bits 24-25) sprite one-shots to the LAST cut and holds it
// (ProcessTick @0x2445bd: bit19 gate @0x2445c8, NextCut @0x24dc44, mode dispatch
// @0x244606; mode 1 stops, mode 2 loops). A kind-4 SpriteGroup holds FIVE (set,
// dataIdx) pairs at
// rec+0x14..+0x27 (Construct @0x247021), shows pair 0 at Construct, and flips to
// pair 1 (rest) at its first wrap (ProcessTick @0x246e15 -> ChangeState(1)
// @0x246e7a; state 2 plays once then hides). Children paint in FORWARD table
// order (DrawContainerImpl @0x24349d), skipping id-word bit15.
import { roP6SpriteGroupSlotsFromTail, roP6SpriteGroupSlotForState, planRoP6Frame, paintRoP6FramePlanned, paintRoP6ImageFontPlanned } from './frame.js';
import { describeRoP6NextCut } from './sprite.js';

// Sprite set -> image set (blob headers, 1_<set>.bin u32@4; re-derived by the
// unit test against the staged blobs, so drift fails loudly).
export const ROP6_INPLAY_IMAGE_SETS = Object.freeze({
  22: 22, // lockpick (keyhole/pick/pins)
  24: 24, // keypad keys + digits + effects
  25: 25, // roll wheels + bg
  26: 26, // dial face + digits + marks
  32: 32, // scratch BG/FG
  44: 47, // shop NewMark
  137: 155, // talent colour back
  138: 156, // talent shadows (0..2 share the set family; see pairs.out)
  139: 157,
  140: 158,
  141: 160, // talent text box + name tag
  142: 161, // cancel buttons
  143: 162, // talent gauge
  144: 163, // talent cards (start/restart/success)
  145: 164, // talent timer ring + digits
  146: 165, // talent answer pair 0 (TRUE/LIE)
  147: 166, // talent answer pair 0 alt
  148: 167, // talent mono/effect family (see pairs.out)
  149: 168,
  150: 169,
  151: 170, // talent talk-stop effect
  152: 171, // talent talk-stop act
  243: 312, // cashshop skin + slots
  244: 313, // postbox skin + rows
  245: 314, // talent answer pair 1
  246: 315, // talent answer pair 1 alt
  333: 402, // shop skin + slots + icons
  676: 870, // cashshop purchase-restore
  794: 1135, // passdecode digits + marks (+ the try-count image font)
  877: 1404, // morse keys + BG skin
});

// Keypad typed-digit sprites (MiniGame_Keypad::__SetDigitSprite @0x1fee59 reads
// s16[this+0x174+digit*4]; the table is filled by the ctor @0x1feb5a-@0x1feb82).
// Index = digit id (0-9, 10 = Star/*, 11 = Sharp/#); value = set-24 data.
export const ROP6_KEYPAD_DIGIT_DATA = Object.freeze([28, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 29]);
export const ROP6_KEYPAD_CHAR_IDS = '0123456789*#'; // KEYPAD_CHARS (minigame.js)
export const ROP6_KEYPAD_SET = 24;
export const ROP6_KEYPAD_EMPTY_CURSOR = 16; // untyped slot at the cursor (@0x1fee6c)
export const ROP6_KEYPAD_EMPTY = 17; // untyped slot elsewhere (@0x1fee72)
export const ROP6_MORSE_SET = 877;
export const ROP6_MORSE_BG = Object.freeze({ set: 877, data: 0 }); // SetSprite @0x1ff7a0 (r6=877 @0x1ff66a, r5=0 @0x1ff664)

// PassDecode char -> digit-bank offset (__GetSpriteActionOffset @0x1fcf6d, table
// @0x85c248: r1 = c-0x23, 0..22). '*' maps to -1 natively (the judge destroys
// that sprite), but the shipped 12-symbol band has its glyph at data 31 /
// image 28; the port renders it so the full Form 42 widget is complete.
export const ROP6_PASSDECODE_OFFSETS = Object.freeze({
  1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 7, 9: 8, 0: 9, '*': 10, '#': 11,
});
export const ROP6_PASSDECODE_SET = 794;
export const ROP6_PASSDECODE_INPUT_BASE = 21; // SetSprite(794, 21+off) @0x1fd0a6
export const ROP6_PASSDECODE_RECORD_BASE = 74; // SetSprite(794, 74+off) @0x1fd08a
// Judge colour banks: each result has a whole 12-symbol digit band in the
// shipped set (same glyph shapes, coloured): miss = 38..49 (0x26, orange/red),
// ball = 50..61 (0x32, yellow), strike = 62..73 (0x3e, green); 74..85 is the
// unjudged grey band. The judge @0x1fd3d0-0x1fd4f8 picks 0x3e/0x32/0x26 and
// ChangeAction(set 794, result+offset) recolours the typed digit
// (@0x1fd414-@0x1fd41a / @0x1fd4c0-@0x1fd4da).
export const ROP6_PASSDECODE_MARK_BASES = Object.freeze({
  strike: 62, ball: 50, miss: 38, plain: 74,
});
// Try-count image font (UIHelper_ImageFont::Init(1135, 11, ...) @0x1fc82a; match
// data @0x85c1c0; format "%.2d/%.2d" @0x85c318; value tries+1/maxTries @0x1fd311).
export const ROP6_PASSDECODE_TRY_SET = 1135;
export const ROP6_PASSDECODE_TRY_GLYPHS = Object.freeze({
  0: 82, 1: 83, 2: 84, 3: 85, 4: 86, 5: 87, 6: 88, 7: 89, 8: 90, 9: 91, '/': 92,
});

// Real Form-42 key sprites (1_41.bin / 1_794.bin, image113.png sub 5): data
// 1..14 are the normal keys, data 89..102 the pushed keys, in this order.
export const ROP6_PASSDECODE_KEY_ORDER = Object.freeze([
  '1', '2', '3', '4', '5', '6', '7', '8', '9',
  'Star', '0', 'Sharp', 'Back', 'Enter',
]);

// Dial wheel digit data (__SetNumberDrawDataParam @0x1fac39, tbb @0x1fac4e).
export function roP6DialDigitData(v, w) {
  if (v === 1 || v === 2 || v === 3) return v;
  if (v === 4) return w + 4;
  if (v === 5) return w + 14;
  if (v === 6) return w + 38;
  return 0;
}
export const ROP6_DIAL_SET = 26;
export const ROP6_DIAL_FACE_IMG = 1; // DrawImg(E,26,1,...) @0x1fa866

// Roll wheels (MiniGame_RollNumber::__ChangeRollNumberParam @0x1fde15): spriteA =
// (25, value+{0,10,20,30}[mode]); spriteB (bool=1 rows) = (25, bank[wheel]+off)
// with the per-wheel bank from the tbb @0x1fde78 (table @0x1fde7c `30 32 34 04`
// -> 46/54/62/70).
export const ROP6_ROLL_SET = 25;
export const ROP6_ROLL_BANK = Object.freeze([46, 54, 62, 70]);
export const ROP6_ROLL_MODE_OFF = Object.freeze([0, 10, 20, 30]);

// Shop slot icons (ShopMenu::__Init slot loop: r2 = u16[item+0xe] (ldrh @0x1c6a16),
// +1 (adds r2,r2,#1 @0x1c6a1a), SetSprite(E, s16[item+0xc], r2) @0x1c6a24
// (GameUtilDraw::SetSprite @0x1f4220); item+0xc/+0xe/+0x12 == XLS SET_26 row
// +12/+14/+18 (icon pack / linkType), so the +1 applies to the port iconImg
// verbatim. V-VPF2 MUST-FIX 3: the +1 is genuine at the call site (no
// SetSlotData symbol exists; old citation @0x1c6a2c is the loop cmp r5,#8).
export function roP6ShopIconData(iconImg) {
  return iconImg + 1;
}
export const ROP6_SHOP_SET = 333;

// Talent countdown (Talent::SetTimerTime @0x1ac344): ring = (145,0), digit =
// (145,n) for n = seconds left 1..9; the ring's 30 cuts are one second.
export const ROP6_TALENT_RING = Object.freeze({ set: 145, data: 0 });
export const ROP6_TALENT_TIMER_SET = 145;

// Lockpick (MiniGame_Lockpick): pins = (22, base+phase), base by type from
// __SetCylinderData @0x1f662d (9/12/15); pick = (22,4/5/6/7); +0x234 effect =
// (22,8); win anim = (22,18) at the keyhole centre (record S3).
export const ROP6_LOCKPICK_SET = 22;
export const ROP6_LOCKPICK_PIN_BASE = Object.freeze([9, 12, 15]);
export const ROP6_LOCKPICK_PICK = 4;
export const ROP6_LOCKPICK_PICK_WIN = 5;
export const ROP6_LOCKPICK_PICK_DEATH = 6;
export const ROP6_LOCKPICK_PICK_ST3 = 7;
export const ROP6_LOCKPICK_FX8 = 8;
export const ROP6_LOCKPICK_WIN_ANIM = 18;

// Scratch (MiniGame_Scratch, XLS SET_25 row 0, key 0): BG halves + FG tiles as
// (image-set-32, img) at panel-relative positions. __Init gets BG 0/1;
// __OnDraw offsets BG1 by BG0's 274px width (@0x1f9b6a-9ba2).
export const ROP6_SCRATCH_BG = Object.freeze([
  { img: 0, x: 0 }, // +0xd0 = GetImage(0), r6=0 @0x1fa410-42c
  { img: 1, x: 274 }, // +0xd4 = GetImage(1) @0x1fa43c
]);
export const ROP6_SCRATCH_FG = Object.freeze([
  { img: 2, x: 0 }, // tile 0 = GetImage(0+2) at (entry+4, entry+6) = (0,0)
  { img: 3, x: 448 }, // tile 1 = GetImage(1+2) at (entry+8, entry+10) = (448,0)
]);
export const ROP6_SCRATCH_SET = 32;

// ---------------------------------------------------------------------------
// The group clock: one {state, cut, tick} per visible group, stepped once per
// painted frame, implementing ChangeState/NextCut/ProcessTick exactly:
// - hidden -> visible edge: ChangeState(0) (Construct @0x24708a / Show @0x246dfa)
// - each frame: NextCut (tick++; advance iff tick > dur; wrap to 0 at the end)
// - at wrap: state 0 -> ChangeState(1); state 2 -> destroy + hide; else hold
//   (ProcessTick @0x246e15; the OnSpriteEnd handler legs only flip visibility,
//   which the game models already drive, so the clock reports `wrapped` and
//   lets the caller apply game logic).
// Kind-3 sprites one-shot to their steady cut (last cut when auto-started mode-0,
// cut 0 when never started) without a clock: the settle sample always lands past
// the sweep. `getSet(setNo)` returns the parsed sprite set or null (loading); the
// clock holds (no advance) until the CURRENT data's set parses.
// ---------------------------------------------------------------------------
export function createRoP6GroupClock() {
  return new Map();
}

function roP6ClockGet(clock, key) {
  let c = clock.get(key);
  if (!c) {
    c = { state: 0, cut: 0, tick: 0, hidden: true, wrapped: false };
    clock.set(key, c);
  }
  return c;
}

function roP6DataOf(parsed, data) {
  if (!parsed || !Array.isArray(parsed.spriteDatas)) return null;
  if (!Number.isInteger(data) || data < 0 || data >= parsed.spriteDatas.length) return null;
  return parsed.spriteDatas[data];
}

// Step one group for one painted frame. `slots` = the 5 (set,data) pairs
// (roP6SpriteGroupSlotsFromTail). Returns {set, data, cut, wrapped} or null
// when hidden/refused. `forceState` applies a game-driven ChangeState(n).
export function roP6GroupFrame(clock, key, slots, visible, getSet, forceState = null) {
  const c = roP6ClockGet(clock, key);
  c.wrapped = false;
  if (!visible) {
    c.hidden = true;
    return null;
  }
  if (c.hidden || forceState !== null) {
    c.state = forceState !== null ? forceState : 0;
    c.cut = 0;
    c.tick = 0;
    c.hidden = false;
  }
  const slot = roP6SpriteGroupSlotForState(slots, c.state);
  if (!slot || slot.set < 0) return null;
  const parsed = getSet(slot.set);
  const data = roP6DataOf(parsed, slot.data);
  if (!data || !data.cuts || !data.cuts.length) return null; // set/data still loading or refused
  const out = { set: slot.set, data: slot.data, cut: Math.min(c.cut, data.cuts.length - 1), wrapped: false };
  // NextCut @0x24dc44 via the shared helper (advance iff ++tick > duration).
  const adv = describeRoP6NextCut(data, { cutIdx: c.cut, tick: c.tick });
  c.cut = adv.state.cutIdx;
  c.tick = adv.state.tick;
  if (adv.wrapped) {
    out.wrapped = true;
    c.wrapped = true;
    if (c.state === 0) {
      c.state = 1; // intro done -> rest (ChangeState(1) @0x246e7a)
      c.cut = 0;
      c.tick = 0;
    } else if (c.state === 2) {
      c.hidden = true; // one-shot done -> destroy + hide (@0x246e88)
      return null;
    }
    // states 1/3/4/5 hold their data (the loop restarts at cut 0 via the wrap).
  }
  return out;
}

// Read the TRUE id word + the 5 group pairs for one form element. `formBytes` =
// the raw gameui blob; `offset` = the element record offset. [el+0x14] (the flags
// word Draw/ProcessTick test) is u32 AT the record start (cflUiElement::Construct
// @0x242a0e); offset+4 is id16|kind|flags8, NOT the flags word.
export function roP6ElementSkin(formBytes, offset) {
  const idWord = (formBytes[offset] | (formBytes[offset + 1] << 8) | (formBytes[offset + 2] << 16) | (formBytes[offset + 3] << 24)) >>> 0;
  const end = Math.min(formBytes.length, offset + 0x28);
  const tail = formBytes.slice(offset + 0x14, end);
  return { idWord, slots: roP6SpriteGroupSlotsFromTail(tail) };
}

// Plan one form element's art: {set, data, cut} or null (hidden/refused).
// `kind`: 3 = steady-cut sprite (last cut when auto-started mode-0, else cut 0),
// 4 = clocked group. `visible` is the ONLY visibility input: it carries the
// game's runtime Show/Hide state (Show(1) clears bit15 @0x1ba4a0), which the
// STATIC blob word cannot gate (blob-hidden elements such as talent YesBut/NoBut
// paint once the game shows them — the static bit15 stays set in the bytes).
export function planRoP6ElementArt(clock, key, kind, skin, visible, getSet, forceState = null) {
  if (!skin) return null;
  if (!visible) {
    const c = clock.get(key);
    if (c) c.hidden = true;
    return null;
  }
  if (kind === 3) {
    const p = skin.slots && skin.slots[0];
    if (!p || p.set < 0) return null;
    const parsed = getSet(p.set);
    const data = roP6DataOf(parsed, p.data);
    if (!data || !data.cuts || !data.cuts.length) return null;
    // cflUiSprite::ProcessTick @0x2445bd: auto-started (bit23 clear) mode-0
    // (bits 24-25) one-shots to the LAST cut and holds it; never-started
    // (bit23 set) freezes at cut 0. Modes 1/2 do not occur in the VPF2 forms.
    const started = ((skin.idWord >>> 23) & 1) === 0;
    const mode = (skin.idWord >>> 24) & 3;
    const cut = (started && mode === 0) ? data.cuts.length - 1 : 0;
    return { set: p.set, data: p.data, cut };
  }
  if (kind === 4) return roP6GroupFrame(clock, key, skin.slots, true, getSet, forceState);
  return null;
}

// ---------------------------------------------------------------------------
// Form-art planner: walk the mount's elements in blob order (the device draw
// order, DrawContainerImpl @0x24349d), resolve (set,data,cut) per element, and
// collect the unparsed sets. `ctx` = {formId, elements, rectOf(name), skinOf(name),
// clocks, getSet}. `isVisible(name, el)` = the game's Show/Hide state.
// Returns {sprites: [{key,set,data,cut,x,y}], missingSets: [setNo]}.
// ---------------------------------------------------------------------------
export function planRoP6FormArt(ctx, isVisible) {
  const sprites = [];
  const missing = new Set();
  const clockKey = (name) => `${ctx.formId}:${name}`;
  for (const el of ctx.elements || []) {
    if (el.kind !== 3 && el.kind !== 4) continue;
    const rect = ctx.rectOf(el.name);
    if (!rect) continue;
    const skin = ctx.skinOf(el.name);
    if (!skin) continue;
    const vis = isVisible(el.name, el);
    const art = planRoP6ElementArt(ctx.clocks, clockKey(el.name), el.kind, skin, vis, ctx.getSet);
    if (art) {
      sprites.push({ key: el.name, set: art.set, data: art.data, cut: art.cut, x: rect.x, y: rect.y });
      continue;
    }
    if (vis) {
      // Refused for art: queue the set the clock currently wants (rest pair once settled).
      // Visibility (model-owned) drives loading — NOT the static id-word bit15:
      // every form-23 sprite element is blob-hidden (bit15=1; the device clears
      // it at runtime on Show, ClrFlag @0x149612), so a static-blob gate queues
      // nothing forever and pads/cards/stops never fetch (V-VPF2 MUST-FIX 1).
      const c = ctx.clocks.get(clockKey(el.name));
      const st = el.kind === 4 ? (c && !c.hidden ? c.state : 0) : 0;
      const slot = roP6SpriteGroupSlotForState(skin.slots, st) || skin.slots[0];
      if (slot && slot.set >= 0) missing.add(slot.set);
    }
  }
  return { sprites, missingSets: [...missing] };
}

// ---------------------------------------------------------------------------
// Dial wheel-digit machine (host-side mirror of the device's per-draw stepping).
// Records: (v,w,cut,tick) per digit slot, 8 slots (4 wheels x tens/ones).
// Transitions (record S6): init (1,-1); current wheel completes -> (3,-1) from
// v=1 [fresh wheel 0], (6,w) from v=5 [preview]; preview sets (5,d); commit sets
// (3,-1). Cuts step per painted frame (DrawSprite b1=0: advance unless last).
// ---------------------------------------------------------------------------
export function createRoP6DialDigits() {
  return {
    slots: Array.from({ length: 8 }, () => ({ v: 1, w: -1, cut: 0, tick: 0 })),
    previewed: [false, false, false, false],
    lastR5: null,
    lastWheelIdx: 0,
  };
}

function roP6DialSlotData(s) {
  return roP6DialDigitData(s.v, s.w);
}

function roP6DialActivateWheel(slots, wheelIdx) {
  for (let d = 0; d < 2; d += 1) {
    const s = slots[wheelIdx * 2 + d];
    s.v = 3; s.w = -1; s.cut = 0; s.tick = 0;
  }
}

function roP6DialStepSlot(s, parsed, opts) {
  const { w, d, wheelIdx, preview, previewed, done, out } = opts;
  const current = w === wheelIdx && !done;
  if (current && previewed) {
    const val = ((preview % 50) + 50) % 50;
    const want = d === 0 ? Math.trunc(val / 10) : val % 10;
    if ((s.v !== 5 && s.v !== 6) || s.w !== want) {
      s.v = 5; s.w = want; s.cut = 0; s.tick = 0; // preview update @T 0x1fafe6-0x1fb004
    }
  }
  const dataIdx = roP6DialSlotData(s);
  const data = parsed.spriteDatas[dataIdx];
  if (!data || !data.cuts.length) return;
  out.push({ wheel: w, digit: d, set: ROP6_DIAL_SET, data: dataIdx, cut: Math.min(s.cut, data.cuts.length - 1) });
  if (done) return;
  const adv = describeRoP6NextCut(data, { cutIdx: s.cut, tick: s.tick });
  if (adv.wrapped || adv.state.cutIdx >= data.cutCount) {
    s.cut = data.cutCount - 1;
    s.tick = 0;
  } else {
    s.cut = adv.state.cutIdx;
    s.tick = adv.state.tick;
  }
  if (s.cut < data.cutCount - 1) return;
  if (current && s.v === 1) { s.v = 3; s.w = -1; s.cut = 0; s.tick = 0; }
  else if (current && s.v === 2) { s.v = 5; s.cut = 0; s.tick = 0; }
  else if ((current || w < wheelIdx) && s.v === 5) { s.v = 6; s.cut = 0; s.tick = 0; }
}

export function stepRoP6DialDigits(m, snap, getSet) {
  const out = [];
  const parsed = getSet(ROP6_DIAL_SET);
  if (!parsed) return { digits: out, missingSets: [ROP6_DIAL_SET] };
  const count = snap && Number.isInteger(snap.count) ? snap.count : 0;
  const wheelIdx = snap && Number.isInteger(snap.wheelIdx) ? snap.wheelIdx : 0;
  const preview = snap && Number.isInteger(snap.r5) ? snap.r5 : 0;
  const done = !!(snap && snap.done);
  if (wheelIdx !== m.lastWheelIdx) {
    m.previewed = [false, false, false, false];
    m.lastWheelIdx = wheelIdx;
    // Commit activates ONLY the newly active wheel to (3,-1) (@T 0x1fb0c2),
    // keeping previously committed wheels (w < wheelIdx) displaying their digits.
    if (!done && wheelIdx >= 0 && wheelIdx < 4) roP6DialActivateWheel(m.slots, wheelIdx);
  }
  if (m.lastR5 !== null && preview !== m.lastR5 && wheelIdx >= 0 && wheelIdx < 4) {
    m.previewed[wheelIdx] = true; // a rotate-shed ran ProcChange(b=0)
  }
  m.lastR5 = preview;
  const wheels = Math.min(4, Math.max(count, 1));
  for (let w = 0; w < wheels; w += 1) {
    for (let d = 0; d < 2; d += 1) {
      roP6DialStepSlot(m.slots[w * 2 + d], parsed, { w, d, wheelIdx, preview, previewed: m.previewed[w], done, out });
    }
  }
  return { digits: out, missingSets: [] };
}

// ---------------------------------------------------------------------------
// Per-game form-art visibility. Mirrors the port's verified visibility mapping
// (the current stand-in paint's conditions): the game models own Show/Hide,
// this module only swaps the pixels. `snap` = the game's snapshot/view.
// ---------------------------------------------------------------------------
export function roP6KeypadVisible(snap) {
  const variant = snap && typeof snap.variant === 'string' ? snap.variant : 'normal';
  const morse = variant === 'morse';
  const won = !!(snap && (snap.won || snap.mode === 1));
  const lost = !!(snap && (snap.mode === 2 || (snap.done && !snap.won)));
  return (name) => {
    if (name === 'm_sgSucceedEffect') return won;
    if (name === 'm_sgFailEffect') return lost;
    if (name.indexOf('_Morse_') >= 0) return morse;
    if (name.indexOf('m_sprKeyPush_') === 0) return !morse;
    return true; // cancel button, number BG group
  };
}

export function roP6DialVisible(snap) {
  const count = snap && Number.isInteger(snap.count) ? snap.count : 0;
  const won = !!(snap && (snap.won || snap.mode === 1));
  const lost = !!(snap && (snap.mode === 2 || (snap.done && !snap.won)));
  return (name) => {
    if (name === 'm_sgSucceedMark') return won;
    if (name === 'm_sgFailMark') return lost;
    if (name === 'm_sgNumberBG_2Digit') return count === 2;
    if (name === 'm_sgNumberBG_3Digit') return count === 3;
    if (name === 'm_sgNumberBG_4Digit') return count === 4;
    return true; // cancel button
  };
}

export function roP6RollVisible() {
  return () => true; // bg + cancel always (panels carry no art)
}

export function roP6ScratchVisible() {
  return () => true; // cancel always (BG/FG are dynamic)
}

export function roP6LockpickVisible(snap) {
  const won = !!(snap && (snap.won || snap.mode === 1));
  return (name) => {
    if (name === 'm_sprKeyHole_Normal') return !won;
    if (name === 'm_sprKeyHole_Succeeded') return won;
    return true; // cancel button (lockpick has none; harmless)
  };
}

export function roP6PassDecodeVisible(snap) {
  const won = !!(snap && (snap.won || snap.mode === 1));
  const lost = !!(snap && (snap.mode === 2 || (snap.done && !snap.won)));
  return (name) => {
    if (name === 'm_sgSuccessMark') return won;
    if (name === 'm_sgFailMark') return lost;
    return true; // cancel + tutorial always; key panels carry no art
  };
}

export function roP6TalentVisible(v) {
  const pair = v && v.select ? (v.select.pair ? 1 : 0) : 0;
  return (name) => {
    if (!v || !v.alive) return false;
    if (name === '_sgColorBack') return !!v.dark;
    if (name === '_sgStart') return !!(v.card && v.card.kind === 'start');
    if (name === '_sgRestart') return !!(v.card && v.card.kind === 'restart');
    if (name === '_sgSuccess') return !!(v.card && v.card.kind === 'success');
    if (name === '_sgRestartInfo') return !!(v.card && v.card.kind === 'restart');
    if (name.indexOf('_sgGaugeFull') === 0) {
      if (v.gauge === null || v.gauge === undefined) return false;
      return Number(name.slice('_sgGaugeFull'.length)) < v.gauge;
    }
    if (name.indexOf('_sgGaugeEmpty') === 0) {
      if (v.gauge === null || v.gauge === undefined) return false;
      return Number(name.slice('_sgGaugeEmpty'.length)) >= v.gauge;
    }
    if (name === '_sgYesBut0' || name === '_sgNoBut0') return !!v.select && pair === 0;
    if (name === '_sgYesBut1' || name === '_sgNoBut1') return !!v.select && pair === 1;
    if (name === '_sgTrueInfo' || name === '_sgLieInfo') return !!v.select; // strips sit inside the pads
    if (name === '_sgCancelBut') return !!v.cancel;
    if (name === '_sgSkipBut') return !!v.skip; // set 141 data 4 (1221,719); the model exposes the skip verb
    if (name.indexOf('_sgTitleGauge') === 0 || name.indexOf('_sprTitleGaugeChg') === 0) return !!v.card;
    if (name === '_sgUpBack' || name === '_sgBotBack' || name === '_sgBotLight') return !!v.card;
    if (name === '_sgText' || name === '_sgNameTag'
      || name === '_sgShadow0' || name === '_sgShadow1' || name === '_sgShadow2') {
      return !!v.talk && v.box !== 'hidden';
    }
    if (name === '_sgTalkStopEff' || name === '_sgTalkStopEffArrow' || name === '_sgTalkStopInfo') {
      return !!(v.talk && v.talk.stop && v.talk.stop.armed && !v.talk.stop.act);
    }
    return true;
  };
}

// ---------------------------------------------------------------------------
// Dynamic-widget planners. Each returns {sprites: [{key,set,data,cut,x,y}],
// specials: [...], missingSets: [...]}. Positions are design px (mounted rects
// or model coords already in the design frame).
// ---------------------------------------------------------------------------

// Lockpick pick/pins/effect/win-anim (record S3). `snap` needs pos/posY (design),
// pins [{type, rec7, cut, box(design)}], mode, pickFrame/pickCut/winCut (handoff),
// `keyhole` = the mounted keyhole rect (win-anim centre).
export function planRoP6LockpickWidgets(snap, keyhole, frame234) {
  const sprites = [];
  if (!snap) return { sprites, specials: [], missingSets: [ROP6_LOCKPICK_SET] };
  const missingSets = [];
  const dataOK = (data) => Number.isInteger(data) && data >= 0 && data < 19;
  for (const p of Array.isArray(snap.pins) ? snap.pins : []) {
    if (!p || (!p.box && !(Number.isFinite(p.x) && Number.isFinite(p.y)))) continue;
    const base = ROP6_LOCKPICK_PIN_BASE[p.type | 0];
    if (base === undefined || !dataOK(base + (p.rec7 | 0))) continue;
    sprites.push({
      key: `pin${p.slot}`, set: ROP6_LOCKPICK_SET, data: base + (p.rec7 | 0),
      cut: Math.max(0, p.cut | 0),
      x: Math.trunc(Number.isFinite(p.x) ? p.x : p.box.x),
      y: Math.trunc(Number.isFinite(p.y) ? p.y : p.box.y),
    });
  }
  const pickData = Number.isInteger(snap.pickFrame) ? snap.pickFrame : ROP6_LOCKPICK_PICK;
  if (Number.isInteger(snap.pos) && Number.isInteger(snap.posY) && dataOK(pickData)) {
    sprites.push({
      key: 'pick', set: ROP6_LOCKPICK_SET, data: pickData,
      cut: Math.max(0, snap.pickCut | 0), x: snap.pos, y: snap.posY,
    });
    if (frame234 !== null && frame234 !== undefined) {
      sprites.push({
        key: 'fx8', set: ROP6_LOCKPICK_SET, data: ROP6_LOCKPICK_FX8,
        cut: frame234 === null ? 0 : (frame234 % 18), x: snap.pos, y: snap.posY,
      });
    }
  }
  if ((snap.mode === 1 || snap.won) && keyhole) {
    sprites.push({
      key: 'winanim', set: ROP6_LOCKPICK_SET, data: ROP6_LOCKPICK_WIN_ANIM,
      cut: Math.max(0, snap.winCut | 0),
      x: Math.trunc(keyhole.x + (keyhole.w >> 1)), y: Math.trunc(keyhole.y + (keyhole.h >> 1)),
    });
  }
  return { sprites, specials: [], missingSets };
}

// Keypad typed digits + empty markers (record S5). `area` = mounted
// m_pnlNumberDrawArea, `base0/base1` = mounted base areas (digitW/gap/baseH).
// `type2`: right-aligned layout, else centred. Returns digit sprites + the
// morse BG special (null unless morse).
export function planRoP6KeypadDigits(snap, area, base0, base1, variant, bgArea) {
  const sprites = [];
  const specials = [];
  if (!snap || !area || !base0 || !base1) return { sprites, specials, missingSets: [ROP6_KEYPAD_SET] };
  if (variant === 'morse' && bgArea) {
    sprites.push({ key: 'morsebg', set: ROP6_MORSE_BG.set, data: ROP6_MORSE_BG.data, cut: 0, x: Math.trunc(bgArea.x), y: Math.trunc(bgArea.y) });
  }
  const keyLen = Array.isArray(snap.input) ? snap.len | 0 : 0;
  const input = Array.isArray(snap.input) ? snap.input : [];
  const digitW = base0.w;
  const gap = base1.x - base0.x - digitW;
  const baseH = base0.h;
  const y = Math.trunc(area.y + ((area.h - baseH) >> 1));
  const step = digitW + gap;
  const type2 = variant === 'type2';
  const x0 = type2 ? null : Math.trunc(area.x + ((1 - keyLen) * gap + area.w - keyLen * digitW) / 2);
  const maxVisible = Math.max(1, Math.floor((area.w - digitW) / Math.max(1, step)) + 1);
  const clampedTyped = Math.min(keyLen, Math.max(0, input.length));
  const startIdx = type2 && keyLen > maxVisible
    ? Math.max(0, Math.min(keyLen - maxVisible, clampedTyped - (maxVisible - 1)))
    : 0;
  const endIdx = type2 && keyLen > maxVisible
    ? Math.min(keyLen, startIdx + maxVisible)
    : keyLen;
  for (let i = startIdx; i < endIdx; i += 1) {
    const ch = i < input.length ? input[i] : null;
    let data;
    if (ch === null || ch === undefined || ch === 0) {
      data = i === input.length ? ROP6_KEYPAD_EMPTY_CURSOR : ROP6_KEYPAD_EMPTY;
    } else {
      // input[] holds KEYPAD_CHARS ('0123456789*#'): char -> digit id 0-11.
      const id = typeof ch === 'string' ? ROP6_KEYPAD_CHAR_IDS.indexOf(ch) : -1;
      data = id >= 0 && id < ROP6_KEYPAD_DIGIT_DATA.length ? ROP6_KEYPAD_DIGIT_DATA[id] : ROP6_KEYPAD_EMPTY;
    }
    const x = type2
      ? Math.trunc(area.x + area.w - digitW - (endIdx - 1 - i) * step)
      : Math.trunc(x0 + i * step);
    sprites.push({ key: `digit${i}`, set: ROP6_KEYPAD_SET, data, cut: 0, x, y });
  }
  return { sprites, specials, missingSets: [] };
}

// Roll wheels (record S6): spriteA = (25, value + modeOff) live; spriteB =
// (25, bank) static on duo rows. `panels` = per-wheel mounted roll-area rects.
// The port roll model carries no UI mode (verdicts never read it), so callers
// pass snap.mode ?? 0: fresh/play art exact, terminal styles cosmetic.
export function planRoP6RollWheels(snap, panels) {
  const sprites = [];
  if (!snap || !Array.isArray(snap.wheels)) return { sprites, specials: [], missingSets: [ROP6_ROLL_SET] };
  const duo = snap.duo === true;
  const mode = Number.isInteger(snap.mode) ? Math.max(0, Math.min(3, snap.mode)) : 0;
  const off = ROP6_ROLL_MODE_OFF[mode];
  for (let w = 0; w < Math.min(4, snap.wheels.length); w += 1) {
    const r = panels && panels[w];
    if (!r) continue;
    const v = ((snap.wheels[w] | 0) % 10 + 10) % 10;
    sprites.push({ key: `wheel${w}a`, set: ROP6_ROLL_SET, data: v + off, cut: 0, x: Math.trunc(r.x), y: Math.trunc(r.y) });
    if (duo) {
      sprites.push({ key: `wheel${w}b`, set: ROP6_ROLL_SET, data: ROP6_ROLL_BANK[w], cut: 0, x: Math.trunc(r.x), y: Math.trunc(r.y) });
    }
  }
  return { sprites, specials: [], missingSets: [] };
}

// PassDecode real key sprites: `rectOf(name)` resolves a mounted Form-42
// key panel; `pressedKey` selects the pushed bank (data 89 + index).
export function planRoP6PassDecodeKeySprites(rectOf, pressedKey = null) {
  if (typeof rectOf !== 'function') return { sprites: [], specials: [], missingSets: [ROP6_PASSDECODE_SET] };
  const sprites = [];
  for (let idx = 0; idx < ROP6_PASSDECODE_KEY_ORDER.length; idx += 1) {
    const suf = ROP6_PASSDECODE_KEY_ORDER[idx];
    const r = rectOf(`m_pnlKeyPush_${suf}`) || rectOf(`m_pnlTouch_Key${suf}`);
    if (!r) continue;
    sprites.push({
      key: `passKey_${suf}`, set: ROP6_PASSDECODE_SET,
      data: (pressedKey === suf ? 89 : 1) + idx, cut: 0,
      x: Math.trunc(r.x), y: Math.trunc(r.y),
    });
  }
  return { sprites, specials: [], missingSets: [] };
}

function roP6PassDecodeRecordRows(visAttempts, rowRects, numPitch) {
  const rows = [];
  for (let i = 0; i < Math.min(rowRects.length, visAttempts.length); i += 1) {
    const r = rowRects[i];
    const at = visAttempts[i];
    if (!r || !at || !Array.isArray(at.input)) continue;
    for (let d = 0; d < Math.min(3, at.input.length); d += 1) {
      const ch = at.input[d];
      if (ch === 0 || ch === null || ch === undefined) continue; // untyped slot (back() zeroes; partial ENTER): no device digit
      const off = ROP6_PASSDECODE_OFFSETS[ch];
      if (off === undefined) continue;
      const result = Array.isArray(at.results) ? at.results[d] : null;
      const base = ROP6_PASSDECODE_MARK_BASES[result] ?? ROP6_PASSDECODE_RECORD_BASE;
      rows.push({
        key: `rec${i}_${d}`, set: ROP6_PASSDECODE_SET, data: base + off,
        cut: 0, x: Math.trunc(r.x + d * numPitch), y: Math.trunc(r.y),
      });
    }
    // Result marks are the judge-coloured digit banks (38/50/62); a slot
    // without a recorded result keeps the grey plain band (74).
  }
  return rows;
}

// PassDecode input digits + cursor + try-count + records (record S7). All slots
// are explicit form panels (device-exact, no pitch math): input digits at
// m_pnlCurInputNum0/1/2 (53x84 = the digit-art box), record digits at the
// m_pnlRecordAreaN rows (row-relative pitch 41 from m_pnlRecordNum0/1/2).
// `numRects` = 3 mounted input-num rects; `rowRects` = 10 mounted record rows;
// `numPitch` = record digit pitch (41, from the Num panels).
export function planRoP6PassDecodeWidgets(snap, numRects, tryArea, rowRects, numPitch) {
  const sprites = [];
  const specials = [];
  if (!snap) return { sprites, specials, missingSets: [ROP6_PASSDECODE_SET] };
  const input = Array.isArray(snap.input) ? snap.input : [];
  const count = Math.max(0, Math.min(3, Number.isInteger(snap.count) ? snap.count : input.length));
  for (let i = 0; i < count; i += 1) {
    const r = numRects && numRects[i];
    if (!r) continue;
    const ch = input[i];
    if (ch === 0 || ch === null || ch === undefined) continue; // untyped slot: no digit
    const off = ROP6_PASSDECODE_OFFSETS[ch];
    if (off === undefined) continue; // unknown char: no art (the 12-symbol bank covers 0-9, '*', '#')
    sprites.push({
      key: `in${i}`, set: ROP6_PASSDECODE_SET, data: ROP6_PASSDECODE_INPUT_BASE + off,
      cut: 0, x: Math.trunc(r.x), y: Math.trunc(r.y),
    });
  }
  if (count <= 2 && numRects && numRects[count]) {
    const r = numRects[count];
    specials.push({ kind: 'passcursor', x: Math.trunc(r.x), y: Math.trunc(r.y) });
  }
  if (tryArea && Number.isInteger(snap.maxTries) && snap.maxTries > 0) {
    const tries = Math.max(0, snap.tries | 0);
    const a = String(Math.min(99, tries + 1)).padStart(2, '0');
    const b = String(Math.min(99, snap.maxTries)).padStart(2, '0');
    specials.push({ kind: 'trycount', str: `${a}/${b}`, area: tryArea });
  }
  if (Array.isArray(snap.attempts) && snap.attempts.length && Array.isArray(rowRects)) {
    const page = Number.isInteger(snap.page) && snap.page >= 0
      ? snap.page
      : Math.floor(Math.max(0, snap.attempts.length - 1) / 10);
    const start = page * 10;
    const visAttempts = snap.attempts.slice(start, start + 10);
    for (const s of roP6PassDecodeRecordRows(visAttempts, rowRects, numPitch)) sprites.push(s);
  }
  return { sprites, specials, missingSets: [] };
}

// Talent countdown (record S8): ring (145,0) at the model cut + digit (145,n).
export function planRoP6TalentTimer(v, limitRect) {
  const sprites = [];
  if (!v || !v.select || v.select.phase !== 'open' || !limitRect) return { sprites, specials: [], missingSets: [] };
  const digit = v.select.digit | 0;
  const ring = v.select.ring | 0;
  const cx = Math.trunc(limitRect.x + limitRect.w / 2);
  const cy = Math.trunc(limitRect.y + limitRect.h / 2);
  sprites.push({ key: 'ring', set: ROP6_TALENT_TIMER_SET, data: 0, cut: Math.max(0, Math.min(29, ring)), x: cx, y: cy });
  if (digit >= 1 && digit <= 9) {
    sprites.push({ key: 'digit', set: ROP6_TALENT_TIMER_SET, data: digit, cut: 0, x: cx, y: cy });
  }
  return { sprites, specials: [], missingSets: [] };
}

// Talent STOP act (op147 / _pnlTAll swipe): SetTalkStopAct @0x1abcea arms
// SetSprite(&+0x284, 0x98, 0) = (152,0), and DrawTalkStopAct @0x1aca18 ticks
// it at the view centre (28 cuts, one per drawn frame). This is the native
// 'STOP!' graphic; the orange text stand-in must never paint once it draws.
export const ROP6_TALENT_STOP_ACT = Object.freeze({ set: 152, data: 0, cuts: 28 });

export function planRop6TalentStopAct(v, center, tick = 0) {
  const empty = { sprites: [], specials: [], missingSets: [] };
  if (!v || !v.alive || !v.talk || !v.talk.stop || !v.talk.stop.act) return empty;
  const n = Math.floor(Number.isFinite(tick) ? tick : 0);
  const cut = ((n % ROP6_TALENT_STOP_ACT.cuts) + ROP6_TALENT_STOP_ACT.cuts) % ROP6_TALENT_STOP_ACT.cuts;
  return {
    sprites: [{
      key: 'talentStopAct', set: ROP6_TALENT_STOP_ACT.set, data: ROP6_TALENT_STOP_ACT.data,
      cut, x: Math.trunc(center?.x ?? 640), y: Math.trunc(center?.y ?? 384),
    }],
    specials: [],
    missingSets: [ROP6_TALENT_STOP_ACT.set],
  };
}

// Talent text slots: the canonical rop6TxtDraw anchors. 0x11 = vcentre + left
// (names/body lines), 0x12 = vcentre + hcentre (card label, gauge, mono).
export const ROP6_TALENT_TEXT_ALIGN = Object.freeze({ left: 0x11, center: 0x12 });

function roP6TaggedCharStep(s, i) {
  const hi = s.charCodeAt(i);
  if (hi < 0xd800 || hi > 0xdbff) return 1;
  const lo = i + 1 < s.length ? s.charCodeAt(i + 1) : 0;
  return lo >= 0xdc00 && lo <= 0xdfff ? 2 : 1;
}

/** Slice a tagged string to `maxVisible` visible chars: `\x07<N>` (2),
 *  `\x0b` (1) and `\x0d<X>` (2) pass through without counting; a surrogate
 *  pair counts as one char. Truncation inside an unclosed `\x07` run
 *  appends the `\x0b` closer. */
export function sliceRoP6TaggedVisible(str, maxVisible) {
  const s = String(str);
  const limit = Number.isFinite(maxVisible) ? Math.max(0, Math.trunc(maxVisible)) : 0;
  let out = '';
  let count = 0;
  let inColor = false;
  let i = 0;
  while (i < s.length && count < limit) {
    const ch = s[i];
    if (ch === '\x07' || ch === '\x0d') {
      const tag = s.slice(i, i + 2);
      out += tag;
      if (ch === '\x07') inColor = true;
      i += tag.length;
      continue;
    }
    if (ch === '\x0b') {
      out += ch;
      inColor = false;
      i += 1;
      continue;
    }
    const step = roP6TaggedCharStep(s, i);
    out += s.slice(i, i + step);
    i += step;
    count += 1;
  }
  if (i < s.length && inColor) out += '\x0b';
  return out;
}

/**
 * Plan the Talent form's text runs as rop6TxtDraw slots instead of the legacy
 * rop6PpText calls. `rectOf(name)` returns the anchored form-23 rect (the
 * mount's `rop6MgRect`). Card/gauge/mono use 0x12, name/body use 0x11.
 */
export function planRop6TalentText(v, rectOf) {
  const slots = [];
  if (!v || !v.alive || typeof rectOf !== 'function') return { slots };
  const push = (role, rect, text, align, extra = {}) => {
    if (!rect || text === null || text === undefined || String(text) === '') return;
    const centre = align === ROP6_TALENT_TEXT_ALIGN.center;
    slots.push({
      role, slot: 0, align,
      x: Math.trunc(centre ? rect.x + rect.w / 2 : rect.x + 8),
      y: Math.trunc(rect.y + rect.h / 2),
      w: Math.trunc(rect.w), text: String(text), ...extra,
    });
  };
  if (v.card && v.label) {
    push('card', rectOf(v.card.kind === 'success' ? '_pnlSuccessText' : '_pnlTitleText'), v.label, ROP6_TALENT_TEXT_ALIGN.center);
  }
  if (v.card && v.card.kind === 'restart') {
    push('gauge', rectOf('_pnlTitleText'), `${v.stages} / 5`, ROP6_TALENT_TEXT_ALIGN.center, { dy: 48 });
  }
  for (const m of Array.isArray(v.monos) ? v.monos : []) {
    const mr = rectOf(`_pnlMono${m.pos}`) || rectOf('_pnlMonoText');
    const rectForMono = mr && mr.w <= 16 ? { x: mr.x - 310, y: mr.y - 34, w: 620, h: 68 } : mr;
    push(`mono${m.pos}`, rectForMono, m.text, ROP6_TALENT_TEXT_ALIGN.center, { alpha: (m.alpha ?? 100) / 100 });
  }
  if (v.talk) {
    push('talkName', rectOf('_pnlNameTag'), v.talk.name ?? null, ROP6_TALENT_TEXT_ALIGN.left);
    const tr = rectOf('_pnlText') || rectOf('_pnlTText');
    const bodyRect = tr ? { x: Math.max(40, Math.trunc(tr.x)), y: tr.y, w: Math.max(120, Math.min(1280 - Math.max(40, Math.trunc(tr.x)) - 48, Math.trunc(tr.w))), h: tr.h } : null;
    let bodyText = v.talk.text;
    let bodyExtra = { typing: v.talk.typing ?? null };
    if (v.talk.typing) {
      bodyExtra = { typing: v.talk.typing };
    } else if (Number.isInteger(v.talk.shown)) {
      bodyText = sliceRoP6TaggedVisible(v.talk.text, Math.max(0, v.talk.shown));
      bodyExtra = { typing: null };
    }
    push('talkBody', bodyRect, bodyText, ROP6_TALENT_TEXT_ALIGN.left, bodyExtra);
  }
  return { slots };
}

// ---------------------------------------------------------------------------
// Jigsaw (form 9, `1_8.bin`). Modes: 3 = intro (native 50% dim
// FillAlphaRect(0x32 = 50) @0x1a0a5a), 0 = play, 4 = win/lose outro.
// SET_24 JIGSAW_PARAMS row 0 (parsed: s16@0 = 31, u8@2 = 4, u8@3 = 3) is
// what MiniGame_Jigsaw::__Init @0x1a1c18 reads: piece sprite set 31, 4 cols,
// 3 rows (the u16@2 read is the packed 0x0304 = 772, not a second set). Sprite
// set 31 ships data 0..11, one 200x150 piece image each (the torn-note
// fragments; frames 12..23 are the same pieces with three duplicate parts).
// The form's BGSkinArea kind-3 Sprite is slot (23,0): one 1117x694 frame
// carrying the table/board card. The cancel twin is the set-142 group at
// m_pnlTouch_CancelBtn. Pieces are placed by their cell top-left; the sprite
// frame's own dx/dy (e.g. piece 1 -34,0) aligns the overhanging tabs.
// ---------------------------------------------------------------------------
export const ROP6_JIGSAW_SET = 23; // 1_8.bin m_pnlBGSkinArea Sprite slots[0]
export const ROP6_JIGSAW_BG_DATA = 0;
export const ROP6_JIGSAW_PIECE_SET = 31; // SET_24 row 0 s16@0
export const ROP6_JIGSAW_CANCEL_SET = 142;
export const ROP6_JIGSAW_DIM_ALPHA = 0.5; // MiniGame_Jigsaw @0x1a0a5a (native 50)

export function planRop6JigsawArt(snap, panels = {}, _frame = 0) {
  const sprites = [];
  const specials = [];
  const missingSets = [];
  const board = panels.board ?? snap?.board ?? null;
  const playground = panels.playground ?? snap?.playground ?? null;
  if (!snap || !Array.isArray(snap.pieces)) {
    return { sprites, specials, missingSets: [ROP6_JIGSAW_SET], dim: 0, board, playground };
  }
  const bg = panels.bg ?? null;
  const cancel = panels.cancel ?? null;
  if (bg) {
    sprites.push({
      key: 'jigsawBg', set: ROP6_JIGSAW_SET, data: ROP6_JIGSAW_BG_DATA, cut: 0,
      x: Math.trunc(bg.x), y: Math.trunc(bg.y),
    });
    missingSets.push(ROP6_JIGSAW_SET);
  }
  const ordered = snap.pieces.slice().sort((a, b) => (a.order | 0) - (b.order | 0));
  const pieceSet = Number.isInteger(snap.pieceSet) && snap.pieceSet >= 0 ? snap.pieceSet : ROP6_JIGSAW_PIECE_SET;
  for (const p of ordered) {
    if (!p) continue;
    sprites.push({
      key: `jigsawPiece${p.id}`, set: pieceSet, data: p.id | 0, cut: 0,
      x: Math.trunc(p.x), y: Math.trunc(p.y), placed: !!p.placed,
    });
  }
  if (snap.pieces.length) missingSets.push(pieceSet);
  if (cancel && snap.mode !== 4) {
    sprites.push({
      key: 'jigsawCancel', set: ROP6_JIGSAW_CANCEL_SET, data: 0, cut: 0,
      x: Math.trunc(cancel.x), y: Math.trunc(cancel.y),
    });
    missingSets.push(ROP6_JIGSAW_CANCEL_SET);
  }
  const dim = snap.mode === 3 ? ROP6_JIGSAW_DIM_ALPHA : 0;
  return { sprites, specials, missingSets, dim, board, playground };
}

/** Paint a `planRop6JigsawArt` plan: the 50% intro dim first, then the staged
 *  sprite list (bg, the 12 set-31 pieces in drag order, cancel). Returns the
 *  usual {drawn, parts, missing, boxes} plus `dim`. */
export function paintRop6JigsawArt(pctx, plan, host) {
  const out = { drawn: 0, parts: 0, missing: false, boxes: [], dim: 0 };
  if (!plan) return out;
  const dim = Number.isFinite(plan.dim) ? Math.max(0, Math.min(1, plan.dim)) : 0;
  if (dim > 0) {
    pctx.save();
    pctx.globalAlpha = dim;
    pctx.fillStyle = '#000000';
    pctx.fillRect(0, 0, 1280, 768);
    pctx.restore();
    out.dim = dim;
  }
  const base = paintRoP6InplayList(pctx, plan.sprites, [], host);
  out.drawn = base.drawn;
  out.parts = base.parts;
  out.missing = base.missing;
  out.boxes = base.boxes;
  return out;
}

// Try-count image-font config (Init(1135, 11, match@0x85c1c0) @0x1fc82a; the box
// is the mounted m_pnlTryCountArea). Glyph advances come from the staged image
// widths (image 83 = 12 px, the other digits 19 px, '/' 12 px), so the run is
// laid out horizontally inside the anchored area instead of being refused.
export const ROP6_IMAGEFONT_PASS_TRY = Object.freeze({
  set: ROP6_PASSDECODE_TRY_SET,
  tracking: 0,
  height: 38, // max glyph height, measured on image set 1135
  alignFlags: 0, // left edge; the run is centred from measured advances
  match: Object.freeze({ 48: 82, 49: 83, 50: 84, 51: 85, 52: 86, 53: 87, 54: 88, 55: 89, 56: 90, 57: 91, 47: 92 }),
});

/**
 * Full horizontal try-count layout (%.2d/%.2d) inside the anchored
 * m_pnlTryCountArea. `glyphSize(image)` returns the staged {w,h}; the run is
 * centred from the real advances, each glyph at its planned x (no two-pass
 * re-centring and no 'horizontal REFUSED' fallback).
 */
export function planRop6PassDecodeTryCount(str, area, glyphSize) {
  if (!area) return { glyphs: [], width: 0, height: 0, x0: 0 };
  const sizeOf = typeof glyphSize === 'function' ? glyphSize : () => ({ w: 0, h: 0 });
  const items = [];
  let width = 0;
  for (const ch of String(str ?? '')) {
    const image = ROP6_IMAGEFONT_PASS_TRY.match[ch.codePointAt(0)];
    if (image === undefined) continue;
    const size = sizeOf(image) || { w: 0, h: 0 };
    items.push({ ch, image, w: Math.trunc(size.w ?? 0), h: Math.trunc(size.h ?? 0) });
    width += Math.trunc(size.w ?? 0);
  }
  const x0 = Math.trunc(area.x + (area.w - width) / 2);
  let x = x0;
  const glyphs = items.map((it) => {
    const g = {
      ch: it.ch, image: it.image, x,
      y: Math.trunc(area.y + (area.h - it.h) / 2), w: it.w, h: it.h,
    };
    x += it.w;
    return g;
  });
  return { glyphs, width, height: ROP6_IMAGEFONT_PASS_TRY.height, x0 };
}

// ---------------------------------------------------------------------------
// Executor: paint sprite + special lists. `pctx` = the rop6 paint proxy (over
// ctx2d). `host` = {sets: Map(set->parsed|null), images: Map("iset:img"->
// {w,h,rgba}|null), ensureSet(set), ensureImage(iset,img), imageSetOf(set),
// makeCanvas(w,h), frame (paint counter for blink), scratch: Map(surfaceKey->
// {canvas, base, raster, version})}. Returns {drawn, parts, missing, boxes} (missing = still
// loading; boxes = [{key,x0,y0,x1,y1}] design-px ink boxes for what DREW, so
// the host can retire exactly the stand-ins the art covers).
// ---------------------------------------------------------------------------
function roP6FrameParts(parsed, dataIdx, cutIdx) {
  if (!parsed || !Array.isArray(parsed.spriteDatas)) return null;
  const data = parsed.spriteDatas[dataIdx];
  if (!data || !Array.isArray(data.cuts) || cutIdx < 0 || cutIdx >= data.cuts.length) return null;
  const frame = parsed.frames[data.cuts[cutIdx].frame];
  return frame && Array.isArray(frame.parts) ? frame.parts : null;
}

function roP6PartsBox(fparts, iset, imgOf, x, y) {
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (const p of fparts) {
    const im = imgOf(iset, p.image);
    if (!im) return null;
    const w = im.w ?? im.width ?? 0;
    const h = im.h ?? im.height ?? 0;
    x0 = Math.min(x0, x + p.dx); y0 = Math.min(y0, y + p.dy);
    x1 = Math.max(x1, x + p.dx + w); y1 = Math.max(y1, y + p.dy + h);
  }
  return x0 === Infinity ? null : { x0, y0, x1, y1 };
}

export function paintRoP6InplayList(pctx, sprites, specials, host) {
  let drawn = 0;
  let parts = 0;
  let missing = false;
  const boxes = [];
  const imgOf = (iset, img) => host.images.get(`${iset}:${img}`) ?? null;
  for (const s of sprites || []) {
    const parsed = host.sets.get(s.set) ?? null;
    if (!parsed) {
      host.ensureSet(s.set);
      missing = true;
      continue;
    }
    const iset = host.imageSetOf(s.set);
    const fparts = roP6FrameParts(parsed, s.data, s.cut);
    if (!fparts) {
      missing = true; // data/cut refused by the blob (stays missing; no fallback art)
      continue;
    }
    let ready = true;
    for (const p of fparts) {
      if (!imgOf(iset, p.image)) {
        host.ensureImage(iset, p.image);
        ready = false;
      }
    }
    if (!ready) {
      missing = true;
      continue;
    }
    const fp = planRoP6Frame(
      // [p6-VPF2] dims rides the FIRST (only) argument: planRoP6Frame takes a
      // single object (frame.js), so a second {dims} argument is silently
      // ignored and every part resolves 0x0 (invisible blits that still
      // claimed the legacy cover — the lockpick/talent black holes).
      { slots: [{ set: s.set, data: s.data }], state: 0, cutIdx: s.cut, sets: host.sets, dims: (set, img) => { const im = imgOf(iset, img); return im ? { w: im.w, h: im.h } : null; }, x: s.x, y: s.y },
    );
    if (!fp) {
      missing = true;
      continue;
    }
    parts += paintRoP6FramePlanned(pctx, fp, { image: (set, img) => imgOf(iset, img) });
    drawn += 1;
    const bb = roP6PartsBox(fparts, iset, imgOf, s.x, s.y);
    if (bb) boxes.push({ key: s.key ?? '', ...bb });
  }
  for (const sp of specials || []) {
    if (sp.kind === 'dialface') {
      const im = imgOf(sp.iset, sp.img);
      if (!im) {
        host.ensureImage(sp.iset, sp.img);
        missing = true;
        continue;
      }
      pctx.save();
      pctx.translate(sp.cx, sp.cy);
      pctx.rotate((sp.deg * Math.PI) / 180);
      pctx.drawImage({ width: im.w, height: im.h, rgba: im.rgba }, -im.w / 2, -im.h / 2, im.w, im.h);
      pctx.restore();
      drawn += 1;
      const rad = ((sp.deg * Math.PI) / 180) % (Math.PI * 2);
      const hx = (Math.abs(im.w * Math.cos(rad)) + Math.abs(im.h * Math.sin(rad))) / 2;
      const hy = (Math.abs(im.w * Math.sin(rad)) + Math.abs(im.h * Math.cos(rad))) / 2;
      boxes.push({ key: sp.key ?? 'dialface', x0: sp.cx - hx, y0: sp.cy - hy, x1: sp.cx + hx, y1: sp.cy + hy });
    } else if (sp.kind === 'rawimg') {
      const im = imgOf(sp.iset, sp.img);
      if (!im) {
        host.ensureImage(sp.iset, sp.img);
        missing = true;
        continue;
      }
      pctx.drawImage({ width: im.w, height: im.h, rgba: im.rgba }, sp.x, sp.y, im.w, im.h);
      drawn += 1;
      boxes.push({ key: sp.key ?? 'rawimg', x0: sp.x, y0: sp.y, x1: sp.x + im.w, y1: sp.y + im.h });
    } else if (sp.kind === 'trycount') {
      const sizeOf = (img) => { const im = imgOf(ROP6_PASSDECODE_TRY_SET, img); return im ? { w: im.w, h: im.h } : { w: 0, h: 0 }; };
      let ready = true;
      for (const ch of sp.str) {
        const img = ROP6_IMAGEFONT_PASS_TRY.match[ch.codePointAt(0)];
        if (img === undefined) continue;
        if (!imgOf(ROP6_PASSDECODE_TRY_SET, img)) {
          host.ensureImage(ROP6_PASSDECODE_TRY_SET, img);
          ready = false;
        }
      }
      if (!ready) {
        missing = true;
        continue;
      }
      const plan = planRop6PassDecodeTryCount(sp.str, sp.area, (img) => sizeOf(img));
      parts += paintRoP6ImageFontPlanned(pctx, plan, {
        set: ROP6_PASSDECODE_TRY_SET,
        image: (set, img) => imgOf(ROP6_PASSDECODE_TRY_SET, img),
      });
      drawn += 1;
      if (Array.isArray(plan.glyphs) && plan.glyphs.length) {
        let gx0 = Infinity; let gy0 = Infinity; let gx1 = -Infinity; let gy1 = -Infinity;
        for (const g of plan.glyphs) {
          gx0 = Math.min(gx0, g.x); gy0 = Math.min(gy0, g.y);
          gx1 = Math.max(gx1, g.x + g.w); gy1 = Math.max(gy1, g.y + g.h);
        }
        boxes.push({ key: sp.key ?? 'trycount', x0: gx0, y0: gy0, x1: gx1, y1: gy1 });
      }
    } else if (sp.kind === 'passcursor') {
      const blink = ((host.frame | 0) % 12) < 6 ? 19 : 20; // +0x264 alternates (794,19)/(794,20) per [0x25b] wrap @0x1fce5c
      const parsed = host.sets.get(ROP6_PASSDECODE_SET) ?? null;
      if (!parsed) {
        host.ensureSet(ROP6_PASSDECODE_SET);
        missing = true;
        continue;
      }
      const iset = host.imageSetOf(ROP6_PASSDECODE_SET);
      const fparts = roP6FrameParts(parsed, blink, 0);
      let ready = !!fparts;
      if (ready) {
        for (const p of fparts) {
          if (!imgOf(iset, p.image)) {
            host.ensureImage(iset, p.image);
            ready = false;
          }
        }
      }
      if (!ready) {
        missing = true;
        continue;
      }
      const fp = planRoP6Frame(
        // [p6-VPF2] dims rides the FIRST (only) argument (see the main loop).
        { slots: [{ set: ROP6_PASSDECODE_SET, data: blink }], state: 0, cutIdx: 0, sets: host.sets, dims: (set, img) => { const im = imgOf(iset, img); return im ? { w: im.w, h: im.h } : null; }, x: sp.x, y: sp.y },
      );
      if (!fp) {
        missing = true;
        continue;
      }
      parts += paintRoP6FramePlanned(pctx, fp, { image: (set, img) => imgOf(iset, img) });
      drawn += 1;
      const cb = roP6PartsBox(fparts, iset, imgOf, sp.x, sp.y);
      if (cb) boxes.push({ key: sp.key ?? 'passcursor', ...cb });
    } else if (sp.kind === 'scratchfg') {
      const r = roP6PaintScratchFg(pctx, sp, host);
      drawn += r.drawn;
      parts += r.parts;
      if (r.missing) missing = true;
      else if (r.drawn) boxes.push({ key: sp.key ?? 'scratchfg', x0: sp.area.x, y0: sp.area.y, x1: sp.area.x + Math.trunc(sp.area.w), y1: sp.area.y + Math.trunc(sp.area.h) });
    }
  }
  return { drawn, parts, missing, boxes };
}

function ensureRoP6ScratchState(sp, host, W, H) {
  const existing = host.scratch.get(sp.key);
  if (existing && existing.w === W && existing.h === H) return existing;
  const iset = ROP6_SCRATCH_SET;
  const canvas = host.makeCanvas(W, H);
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.clearRect(0, 0, W, H);
  for (const t of ROP6_SCRATCH_FG) {
    const im = host.images.get(`${iset}:${t.img}`);
    const id = new ImageData(new Uint8ClampedArray(im.rgba), im.w, im.h);
    // Tile draw via putImageData (1:1, no smoothing).
    const tc = host.makeCanvas(im.w, im.h);
    tc.getContext('2d').putImageData(id, 0, 0);
    g.drawImage(tc, t.x, 0);
  }
  const base = g.getImageData(0, 0, W, H);
  for (let i = 3; i < base.data.length; i += 4) base.data[i] = 0;
  const out = new ImageData(new Uint8ClampedArray(base.data), W, H);
  const st = { canvas, ctx: g, w: W, h: H, base, out, raster: null, version: -1 };
  g.putImageData(st.base, 0, 0);
  host.scratch.set(sp.key, st);
  return st;
}

function applyRoP6ScratchTile(px, W, H, t, sameRaster, bounds) {
  const tw = t.w;
  const th = t.h;
  const tx = t.x;
  const ty = t.y;
  const mask = t.mask;
  for (let y = 0; y < th; y += 1) {
    const ay = ty + y;
    if (ay < 0 || ay >= H) continue;
    const row = ay * W;
    const mrow = y * tw;
    for (let x = 0; x < tw; x += 1) {
      const m = mask[mrow + x];
      if (!sameRaster && !m) continue;
      const ax = tx + x;
      if (ax < 0 || ax >= W) continue;
      const i = (row + ax) * 4 + 3;
      if (!sameRaster) { px[i] = m; continue; }
      if (px[i] === m) continue;
      px[i] = m;
      if (ax < bounds.minX) bounds.minX = ax;
      if (ax > bounds.maxX) bounds.maxX = ax;
      if (ay < bounds.minY) bounds.minY = ay;
      if (ay > bounds.maxY) bounds.maxY = ay;
    }
  }
}

function syncRoP6ScratchRaster(st, raster, W, H) {
  if (!raster) {
    if (!st.raster) return;
    st.out.data.set(st.base.data);
    st.ctx.putImageData(st.base, 0, 0);
    st.raster = null;
    st.version = -1;
    return;
  }
  if (st.raster === raster && st.version === raster.version) return;
  const sameRaster = st.raster === raster;
  const px = st.out.data;
  if (!sameRaster) px.set(st.base.data);
  const bounds = { minX: W, minY: H, maxX: -1, maxY: -1 };
  for (const t of raster.tiles) applyRoP6ScratchTile(px, W, H, t, sameRaster, bounds);
  if (!sameRaster) {
    st.ctx.putImageData(st.out, 0, 0);
  } else if (bounds.maxX >= bounds.minX) {
    st.ctx.putImageData(st.out, 0, 0, bounds.minX, bounds.minY, bounds.maxX - bounds.minX + 1, bounds.maxY - bounds.minY + 1);
  }
  st.raster = raster;
  st.version = raster.version;
}

// Scratch FG: native __Init preserves RGB and clears alpha @0x1fa6a0;
// __ProcImageScratch max-raises that alpha @0x1f954a-50. The model's one
// mask therefore IS the revealed FG alpha over BG images 0/1, not its
// inverse. Rebuild only on raster identity/version changes.
function roP6PaintScratchFg(pctx, sp, host) {
  const iset = ROP6_SCRATCH_SET;
  for (const t of ROP6_SCRATCH_FG) {
    if (!host.images.get(`${iset}:${t.img}`)) {
      host.ensureImage(iset, t.img);
      return { drawn: 0, parts: 0, missing: true };
    }
  }
  const W = Math.trunc(sp.area.w);
  const H = Math.trunc(sp.area.h);
  const st = ensureRoP6ScratchState(sp, host, W, H);
  syncRoP6ScratchRaster(st, sp.raster || null, W, H);
  pctx.drawImage(st.canvas, Math.trunc(sp.area.x), Math.trunc(sp.area.y), W, H);
  return { drawn: 1, parts: ROP6_SCRATCH_FG.length, missing: false };
}
