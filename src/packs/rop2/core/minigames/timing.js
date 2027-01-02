// @ts-check
/** Timing family (slot 4 short 25 s/5×3, slot 8 long 40 s/8×5) — type the
 *  command.
 *
 *  The state IS the native calloc(0x64) block (LoadRes 0x68960), modelled
 *  byte for byte in `s.mem` (u8 cells), because the native pressKey indexes it
 *  with the unbounded cursor byte (see pressKey). Offsets:
 *    +0x44 rounds (s8)   +0x45 seqLen (s8)   +0x46 penalty (u8)
 *    +0x47.. command glyphs     +0x4c.. per-glyph frame bytes
 *    +0x51.. per-glyph flags    +0x56 HP (s8)   +0x57 cursor pos (s8)
 *    +0x58 round-done byte      (+0x00 sprite set, +0x5c keypad gbm: art only)
 *  Initialize 0x67bd0: slot 4 → 0x67c40 (len 3, TimerSet 0x61A8, rounds 5,
 *  penalty 2), slot 8 → 0x67bd8 (len 5, 0x9C40, rounds 8, penalty 4); common
 *  0x67c10..0x67c34: [+0x58]=0, HP 10, [+0x47..+0x4b] = 0xFF, then createNum
 *  (the round counter already counts the first command down at create).
 *  The derived fields (command, flags, frames, pos, hp, rounds, seqLen,
 *  penalty, roundDone) are READ-ONLY snapshots re-synced from `mem`.
 *
 *  KeyProc dispatch 0x682c8: ONLY CLR(−16) is ignored; every other PLAY key,
 *  INCLUDING OK(−5), goes to Timing_pressKey 0x6430c.
 *  flag alphabet (Timing_Render 0x662a0..0x66680): 0 pending, 1 current,
 *  2 correct-anim (action 24), 3 wrong-anim (26), 4 correct-settled (25),
 *  5 wrong-settled (27); the base glyph is action 2·value (pending/settled
 *  underlay) or 2·value+1 (the current glyph's 8-cell loop).
 */
import { KEY, setPopup, displaySeconds, stimerDigitOps, sampleMiniGameNow, miniGameDraws } from './contract.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../patches/policy.js';

export const TIMING_STATE_BYTES = 0x64; // LoadRes 0x68960 `mov r0,#0x64 / bl MC_knlCalloc`
export const TIMING_OFF = Object.freeze({
  rounds: 0x44, seqLen: 0x45, penalty: 0x46, cmd: 0x47, frame: 0x4c, flag: 0x51, hp: 0x56, pos: 0x57, roundDone: 0x58,
});
const O = TIMING_OFF;

/**
 * pressKey key→value map (0x64314–0x64344).
 * @param {number} k
 * @returns {number}
 */
export function keyToValue(k) {
  if (k === KEY.STAR) return 10;
  if (k === KEY.HASH) return 11;
  if (k >= 0x30 && k <= 0x39) return k - 0x30;
  return 100; // includes OK(−5) and arrows — always a WRONG glyph
}

/**
 * Reverse for typing an expected glyph (tests/host helper).
 * @param {number} v
 * @returns {number}
 */
export function valueToKey(v) {
  if (v === 10) return KEY.STAR;
  if (v === 11) return KEY.HASH;
  if (v >= 0 && v <= 9) return 0x30 + v;
  throw new RangeError(`timing: value must be 0..11, got ${v}`);
}

/** Sprite action cell counts of s/SPR_MINI_04_0 (the record is SHA-pinned in
 *  the timing-glyph audit; 28 actions): even 0..22 = 1 cell (pending/settled
 *  base), odd 1..23 = 8 cells (current-glyph loop), 24/26 = 2 cells
 *  (correct/wrong progress), 25/27 = 1 cell (settled marks). SP_getMaxFrame
 *  0x719b4 = cells − 1.
 * @param {number} action
 * @returns {number}
 */
export function timingActionMaxFrame(action) {
  if (action === 24 || action === 26) return 1;
  if (action >= 0 && action < 24 && (action & 1)) return 7;
  return 0;
}
/** Settle length of the correct(24)/wrong(26) progress anims. */
export const TIMING_GLYPH_MAX_FRAME = 1;

/** Glyph row placement (Timing_Render 0x6617c: absolute x0 = (lcdW−26·len)/2
 *  (`mla ip,r2,#-0x1a,r3` + `lsl #0xf / lsr #0x10`), pitch 0x1a=26 0x662cc,
 *  y = oy+0x36 0x6622c) — origin-relative with the constant ox = lcdW/2. */
export const TIMING_GLYPH_PITCH = 0x1a;
/**
 * @param {number} len
 * @param {number} i
 * @returns {number}
 */
export function glyphX(len, i) { return -13 * len + TIMING_GLYPH_PITCH * i; }

/** TIMING_STIMER_BOX — Timing_drawTimer 0x65d54..0x65da0:
 *  FillRoundRect(ox+0x50, oy−0x60, 22×17, r 4, alpha% 0x50, black), digits
 *  from i/IMG_STIMER at (+0x54, −0x5c) (0x65ddc/0x65de0 `+4/+4`). */
export const TIMING_STIMER_BOX = Object.freeze({ x: 0x50, y: -0x60, w: 22, h: 17, r: 4, strip: Object.freeze({ x: 0x54, y: -0x5c }) });

/** Timing_drawHp 0x64da0: DM_DrawRectRGB(ox−0x5f, oy−0x5a, 0x4c, 5, 0x161616)
 *  outline, DM_FillRectRGB(+1, +1, 0x4a, 3, 0x3b3b3b) trough, then
 *  DM_FillRectRGB(+1, +1, s16 trunc(hp·0x4a/10), 3, 0x510808) (smull
 *  0x66666667 — truncating, never rounding). */
export const TIMING_HP_BAR = Object.freeze({ x: -0x5f, y: -0x5a, w: 0x4c, h: 5, outline: 0x161616, trough: 0x3b3b3b, fill: 0x510808, inner: 0x4a });

/* ------------------------------------------------------------ byte model -- */

/**
 * @param {{ mem: number[] }} s
 * @param {number} o
 * @returns {number}
 */
function u8(s, o) {
  if (!Number.isInteger(o) || o < 0 || o >= TIMING_STATE_BYTES) throw new RangeError(`timing: state byte +0x${o.toString(16)} outside the calloc(0x64) block`);
  return s.mem[o];
}
/**
 * @param {{ mem: number[] }} s
 * @param {number} o
 * @returns {number}
 */
function s8(s, o) { return (u8(s, o) << 24) >> 24; }
/**
 * @param {{ mem: number[] }} s
 * @param {number} o
 * @param {number} v
 * @returns {void}
 */
function put(s, o, v) {
  if (!Number.isInteger(o) || o < 0 || o >= TIMING_STATE_BYTES) throw new RangeError(`timing: state byte +0x${o.toString(16)} outside the calloc(0x64) block`);
  s.mem[o] = v & 0xff;
}

/** @typedef {{ mem: number[], _rng: import('./contract.js').MiniGameRng, rounds: number, seqLen: number, penalty: number, hp: number, pos: number, roundDone: boolean, command: number[], flags: number[], frames: number[] }} TimingFields */
/** @typedef {import('./contract.js').MiniGameState & TimingFields} TimingState */

/**
 * Re-derive the read-only snapshot fields from the byte block.
 * @param {TimingFields} s
 * @returns {TimingFields}
 */
export function syncTimingFields(s) {
  const n = Math.max(0, s8(s, O.seqLen));
  s.rounds = s8(s, O.rounds);
  s.seqLen = n;
  s.penalty = u8(s, O.penalty);
  s.hp = s8(s, O.hp);
  s.pos = s8(s, O.pos);
  s.roundDone = u8(s, O.roundDone) !== 0;
  s.command = Array.from({ length: n }, (/** @type {unknown} */ _, /** @type {number} */ i) => u8(s, O.cmd + i));
  s.flags = Array.from({ length: n }, (/** @type {unknown} */ _, /** @type {number} */ i) => u8(s, O.flag + i));
  s.frames = Array.from({ length: n }, (/** @type {unknown} */ _, /** @type {number} */ i) => s8(s, O.frame + i));
  return s;
}

/** Timing_createNum 0x65c40. rounds ≤ 0 → SetPop(1) (the WIN); else
 *  rounds −= 1, len × (glyph = UM_Rand(0,0xb) inclusive, frame = 0), pos = 0,
 *  flags: [pos] = 1 else 0 (pos re-read each pass, 0x65ce4).
 * @param {TimingState} s
 * @returns {void}
 */
function createNum(s) {
  if (s8(s, O.rounds) <= 0) { setPopup(s, 'success'); return; } // 0x65c60 ble → 0x65d18 SetPop(1)
  put(s, O.rounds, u8(s, O.rounds) - 1);
  const n = s8(s, O.seqLen);
  for (let i = 0; i < n; i += 1) {
    put(s, O.cmd + i, s._rng(0, 11));
    put(s, O.frame + i, 0);
  }
  put(s, O.pos, 0);
  for (let i = 0; i < n; i += 1) put(s, O.flag + i, i === u8(s, O.pos) ? 1 : 0);
}

/** MiniGame_Timing_pressKey 0x6430c — verbatim, including its missing bound
 *  check: pos is the raw s8 byte +0x57 and every access is state+pos+const.
 *  A key typed while the finished round waits to roll (pos == len) therefore
 *  compares against the byte after the command and writes its flag past the
 *  flag array — for len 3 into +0x54/+0x55 (a pure HP penalty), for len 5 into
 *  +0x56 = HP itself (HP becomes 2|3) and then +0x57 = pos. The block is
 *  modelled exactly so these reads/writes land where the native ones do.
 * @param {TimingState} s
 * @param {number} k
 * @param {import('./contract.js').RoP2PatchPolicyArg} [policy]
 * @returns {void}
 */
// ORIGINAL-BUG P2-S13-02: MiniGame_Timing_pressKey reads command[pos] without sequence-complete guard, deducting HP for keys during completed command animation
export function pressKey(s, k, policy = null) {
  const activePolicy = resolveRoP2PatchPolicy(policy ?? s._patchPolicy ?? s._policy);
  const pos = s8(s, O.pos);
  const seqLen = s8(s, O.seqLen);
  if (pos >= seqLen || u8(s, O.roundDone) !== 0) {
    if (applyRoP2Patch(activePolicy, 'ROP2-B13', 'MiniGame_Timing_pressKey:post-round-guard', { pos, seqLen })) {
      return;
    }
  }
  let v;
  if (k === 0x2a) v = 10;
  else if (k === 0x23) v = 11;
  else v = ((k - 0x30) >>> 0) <= 9 ? k - 0x30 : 100; // `sub / cmp #9 / movhi #0x64`
  if (v === 100 && applyRoP2Patch(activePolicy, 'ROP2-B23', 'MiniGame_Timing_pressKey:ignore-unmapped-key', { key: k, pos })) {
    return;
  }
  if (v === u8(s, O.cmd + pos)) {
    put(s, O.flag + pos, 2);
  } else {
    const hp = (u8(s, O.hp) - u8(s, O.penalty)) & 0xff; // 0x64364..0x64370
    put(s, O.hp, hp);
    if (hp & 0x80) put(s, O.hp, 0);                      // `tst #0x80 / strbne #0`
    put(s, O.flag + pos, 3);
  }
  const np = (u8(s, O.pos) + 1) & 0xff;                  // 0x64390 re-reads the byte
  put(s, O.pos, np);
  put(s, O.frame + pos, 0);                              // 0x643c0 (old pos)
  const ip = (np << 24) >> 24;
  if (s8(s, O.seqLen) > ip) {
    put(s, O.frame + ip, 0);                             // 0x643cc
    put(s, O.flag + ip, 1);                              // 0x643d8
  } else {
    put(s, O.roundDone, 1);                              // 0x643d4
  }
}

/**
 * @param {import('./contract.js').MiniGameCreateCtx} ctx
 * @returns {TimingFields}
 */
export function create(ctx) {
  const slot = ctx.slot;
  if (slot !== 4 && slot !== 8) throw new RangeError(`timing: slot must be 4 or 8, got ${slot}`);
  const p = ctx.meta.params;
  const s = /** @type {TimingFields} */ ({ mem: new Array(TIMING_STATE_BYTES).fill(0), _rng: ctx.rng });
  put(s, O.seqLen, p.seqLen);   // 0x67bf4 / 0x67c5c
  put(s, O.rounds, p.rounds);   // 0x67c04 / 0x67c6c
  put(s, O.penalty, p.penalty); // 0x67c0c / 0x67c74
  put(s, O.roundDone, 0);       // 0x67c18
  put(s, O.hp, p.hp);           // 0x67c20
  for (const o of [0x4b, 0x47, 0x48, 0x49, 0x4a]) put(s, o, 0xff); // 0x67c24..0x67c34
  createNum(/** @type {TimingState} */ (s)); // 0x67c38 (before SetPop(0))
  return syncTimingFields(s);
}

/**
 * @param {TimingState} s
 * @param {number} len
 * @param {number} i
 * @param {number} action
 * @param {number} framePos
 * @param {(draw: import('./contract.js').DrawOp) => void} emit
 * @returns {number}
 */
function drawTimingSprite(s, len, i, action, framePos, emit) {
  const max = timingActionMaxFrame(action);
  const cell = framePos < 0 || framePos > max ? 0 : framePos; // SP_drawSprite clamp + return (0x7202c..0x72058)
  emit({ op: 'sprite', src: 's/SPR_MINI_04_0', action, cell, x: glyphX(len, i), y: 0x36 });
  return cell;
}

/**
 * @param {TimingState} s
 * @param {number} len
 * @param {number} i
 * @param {(draw: import('./contract.js').DrawOp) => void} emit
 * @returns {void}
 */
function drawTimingGlyph(s, len, i, emit) {
  const glyph = u8(s, O.cmd + i);
  if (s8(s, O.flag + i) === 1) {
    put(s, O.frame + i, drawTimingSprite(s, len, i, (((glyph << 25) + 0x1000000) | 0) >> 24, s8(s, O.frame + i), emit)); // 0x66304..0x66348
  } else {
    drawTimingSprite(s, len, i, (((glyph << 25) | 0) >> 24), s8(s, O.frame + i), emit); // 0x66264..0x6629c base glyph
  }
  let f = u8(s, O.flag + i);
  if (((f - 2) >>> 0) <= 1) { // 0x662a8 flag 2|3
    const act = f === 2 ? 0x18 : 0x1a;
    if (s8(s, O.frame + i) <= timingActionMaxFrame(act)) { // 0x66608 ble
      put(s, O.frame + i, drawTimingSprite(s, len, i, act, s8(s, O.frame + i), emit)); // 0x66670..0x66678
    } else {
      f = (u8(s, O.flag + i) + 2) & 0xff; // 0x66610..0x66624 settle
      put(s, O.flag + i, f);
      if (s8(s, O.hp) === 0) { setPopup(s, 'failure'); f = u8(s, O.flag + i); } // 0x66630 SetPop(2)
    }
  }
  if (((f - 4) >>> 0) <= 1) { // 0x662b4 flag 4|5
    drawTimingSprite(s, len, i, f === 4 ? 0x19 : 0x1b, s8(s, O.frame + i), emit); // 0x6657c..0x665a4
    if (s8(s, O.seqLen) - 1 === i && u8(s, O.roundDone) !== 0 && s8(s, O.hp) !== 0) { // 0x665a8..0x665cc
      createNum(s); // 0x665d0
      put(s, O.roundDone, 0); // 0x665dc
    }
  }
  if (s.popup === 'play') put(s, O.frame + i, u8(s, O.frame + i) + 1); // 0x662c4..0x662e0
}

/**
 * @param {TimingState} s
 * @param {(draw: import('./contract.js').DrawOp) => void} emit
 * @param {import('./contract.js').RoP2PatchPolicyArg} activePolicy
 * @returns {void}
 */
function drawTimingTimer(s, emit, activePolicy) {
  // ---- Timing_drawTimer @0x65d2c ----
  const b = TIMING_STIMER_BOX;
  emit({ op: 'roundRect', x: b.x, y: b.y, w: b.w, h: b.h, r: b.r, rgb: '#000000', alphaPct: 0x50 });
  const readNow = s.timer?.paused ? s.nowMs : sampleMiniGameNow(s);
  const expiryNow = s.timer?.paused ? readNow : sampleMiniGameNow(s);
  const secs = displaySeconds(s.timer, readNow, expiryNow) ?? 0;
  for (const op of stimerDigitOps(b.strip.x, b.strip.y, secs)) emit({ ...op, secs });
  // ORIGINAL-BUG P2-S16-10: drawTimer @0x660a0 SetPop(2) overrides same-frame createNum SetPop(1) when secs==0, emitting S_EFF_00 twice
  // ORIGINAL-BUG P2-S13-01: MiniGame_Timing_drawTimer tests integer seconds == 0 instead of remaining ms <= 0, failing while up to 999 ms remain
  if (secs === 0) {
    const preserveWin = s.popup === 'success'
      && applyRoP2Patch(activePolicy, 'ROP2-B23', 'MiniGame_Timing_drawTimer:preserve-win-popup', { popup: s.popup, secs });
    if (!preserveWin) setPopup(s, 'failure'); // 0x65fb8 → 0x660a0 SetPop(2)
  }
}

/**
 * MiniGame_Timing_Render 0x66118 — ONE frame: draws and mutates.
 * @param {TimingState} s
 * @param {import('./contract.js').RoP2PatchPolicyArg} [policy]
 * @returns {import('./contract.js').DrawOp[]}
 */
export function frame(s, policy = null) {
  const activePolicy = resolveRoP2PatchPolicy(policy ?? s._patchPolicy ?? s._policy);
  const { ops, emit } = miniGameDraws(s, [
    // glyph panel: GM_DrawEffect(ox−0x53, oy+0x19) of IMG_MINI_04 child 0 with
    // [sp+0x1c] = 3 → blend 3 (multiply), alpha 0xff, anchor 9 (0x661a4..0x66218)
    { op: 'effectImage', src: 'i/IMG_MINI_04', child: 0, anchor: 0x09, x: -0x53, y: 0x19, alpha255: 0xff, blendMode: 3 },
  ]);
  const hb = TIMING_HP_BAR;
  emit({ op: 'strokeRect', x: hb.x, y: hb.y, w: hb.w, h: hb.h, color: hb.outline });
  emit({ op: 'rect', x: hb.x + 1, y: hb.y + 1, w: hb.inner, h: 3, color: hb.trough });
  emit({ op: 'rect', x: hb.x + 1, y: hb.y + 1, w: (Math.trunc((s8(s, O.hp) * hb.inner) / 10) << 16) >> 16, h: 3, color: hb.fill });

  const len = s8(s, O.seqLen);
  for (let i = 0; i < len; i += 1) drawTimingGlyph(s, len, i, emit);
  drawTimingTimer(s, emit, activePolicy);

  // keypad frame DM_DrawRectRGB(ox−0x30, oy−0x46, 0x61, 0x78, 0x373737) @0x66390
  emit({ op: 'strokeRect', x: -0x30, y: -0x46, w: 0x61, h: 0x78, color: 0x373737 });
  // keypad gbm i/IMG_MINI_04_T (state+0x5c, 12 × 29×27 — the twelve touch
  // zones): GM_DrawEffect blend 0 ([sp+0x1c] = fp = 0), alpha BYTE 0xff
  // ([sp+0x20] `mov lr,#0xff` @0x663e8), scale 100/100, anchor 9.
  for (let i = 0; i < 12; i += 1) {
    const col = i % 3; const row = (i / 3) | 0;
    emit({ op: 'effectImage', src: 'i/IMG_MINI_04_T', child: i, anchor: 0x09, x: -0x2d + 31 * col, y: -0x43 + 29 * row, alpha255: 0xff, blendMode: 0 });
  }
  syncTimingFields(s);
  return ops;
}

/**
 * @param {TimingState} s
 * @param {import('./contract.js').MiniGameInputEvent} input
 * @param {import('./contract.js').RoP2PatchPolicyArg} [policy]
 * @returns {TimingState}
 */
export function stepPlay(s, input, policy = null) {
  if (input.type === 'key') {
    if (input.key !== KEY.CLR) { pressKey(s, input.key, policy); syncTimingFields(s); } // 0x682c8
    return s;
  }
  s.frameOps = frame(s, policy);
  return s;
}

/**
 * Content ops of the frame (see index renderMiniGame).
 * @param {TimingState} s
 * @param {import('./contract.js').RoP2PatchPolicyArg} [policy]
 * @returns {import('./contract.js').DrawOp[]}
 */
export function render(s, policy = null) {
  if (Array.isArray(s.frameOps)) return s.frameOps;
  const c = { ...s, mem: s.mem.slice(), timer: s.timer && typeof s.timer.clone === 'function' ? s.timer.clone() : s.timer };
  return frame(c, policy);
}

/** @returns {void} */
export function dispose() { /* Finalize @0x67db4 — calloc 100 */ }
