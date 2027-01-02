// @ts-check
/*
 * [rop3-parity-faces] The pack-3 ARGUMENT BATTLE (언쟁) state machine — ops
 * 44/45/46/47 and the op87/88 battle select — transliterated from
 * guest3.arm32 and replayed against the Unicorn run of the real routines
 * (tools/rop-audit/rop3-battle-cpu.py -> tests/rop3-parity-faces.test.js).
 *
 * State: the face slots of core/face-state.js (the same
 * _eventManager +0xbf..+0xd0 / +0xd8 / per-face cells) plus
 *   e74 battle text on (drawText -> drawBattleFace)   e75 battle select latch
 *   e76 box kind (9 two / 10 solo / -1)   e77 flash / shake countdown
 *   e78 entrance kind (op operand 0)      e79 speaker (0 B, 1 A, 2 both)
 *   e7a name id of the listener           e7b solo flag   e7c key flag
 * Setters: EventMgr_battleStart @0x4a0ec, battleEnd @0x48a78,
 * setTextBox_BattleSolo @0x4a158 (op45), setTextBox_BattleTwo @0x4a2c0
 * (op44), setSelect @0x430c8 (ops 87/88: +0x75, +0xd8).
 */
import { rop3FaceLoad, rop3FaceReleaseAllData, ROP3_CENTER_FACE_DX } from './face-state.js';

/**
 * @param {any} v
 */
const s8 = (v) => ((v & 0xff) << 24) >> 24;
/**
 * @param {any} v
 */
const u8 = (v) => v & 0xff;

const A = 0;
const B = 9;

/** The battle fields on the shared face state (created on first use).  @param {any} st*/
export function rop3BattleState(st) {
  if (!st.bt) st.bt = { e74: 0, e75: 0, e76: -1, e77: 0, e78: 0, e79: 0, e7a: 0, e7b: 0, e7c: 0, mode: 0 };
  return st.bt;
}

/* EventMgr_battleStart @0x4a0ec. */
/**
 * @param {any} st
 */
export function rop3BattleStart(st) {
  const bt = rop3BattleState(st);
  rop3FaceReleaseAllData(st);
  bt.e76 = -1; bt.e77 = 0;
  st.slots[16] = 0; st.slots[7] = 0; st.slots[17] = 0; st.slots[8] = 0; // +0xcf +0xc6 +0xd0 +0xc7
}

/* EventMgr_battleEnd @0x48a78. */
/**
 * @param {any} st
 */
export function rop3BattleEnd(st) {
  const bt = rop3BattleState(st);
  rop3FaceReleaseAllData(st);
  bt.e76 = -1; bt.e75 = 0; bt.e74 = 0;
}

/* The odd/even motion pair a battle setter stores (@0x4a1c8-0x4a23c):
 *  [closed, open] = [m odd ? m : m+1, u8 m odd ? m-1 : m]. */
/**
 * @param {any} m
 */
function motionPair(m) {
  const r3 = u8(m);
  const closed = m % 2 === 1 ? r3 : u8(r3 + 1);
  const open = r3 & 1 ? s8(r3 - 1) : m;
  return [s8(closed), s8(open)];
}

/* setTextBox_BattleSolo @0x4a158 (op45: a b c d e text; s8 a..e). */
/**
 * @param {any} st
 * @param {any} arg1
 */
export function rop3BattleSolo(st, { a, b, c, d, e, cx }) {
  const bt = rop3BattleState(st);
  const S = st.slots;
  if (S[A] !== -1) { rop3BattleEnd(st); rop3BattleStart(st); }
  rop3FaceLoad(st, b);
  bt.e7b = 1; bt.e74 = 1; bt.e7c = 1; bt.e79 = s8(e);
  st.d8 = u8(b) <= 11 ? cx + ROP3_CENTER_FACE_DX[u8(b)] : cx; // setCenterFace @0x415f0
  const [closed, open] = motionPair(d);
  S[A + 1] = closed; S[A + 6] = 2; S[A + 3] = 2;
  if (s8(e) === 0) { S[17] = 1; S[8] = 0; } else { S[17] = 0; S[8] = 1; }
  S[A + 2] = open;
  bt.e7a = s8(c); S[A] = s8(b); S[B] = s8(c);
  bt.e78 = s8(a);
  bt.e77 = s8(a) === 0 ? 1 : (s8(e) === 1 ? 5 : 4);
  bt.mode = 10; bt.e76 = 10;
  return { mode: 10, lines: 2, narrow: false };
}

/* setTextBox_BattleTwo @0x4a2c0 (op44: a b c d e f g text; s8 a..g). */
/**
 * @param {any} st
 * @param {any} arg1
 */
export function rop3BattleTwo(st, { a, b, c, d, e, f, g, cx }) {
  const bt = rop3BattleState(st);
  const S = st.slots;
  if (S[A] !== -1) { rop3BattleEnd(st); rop3BattleStart(st); }
  rop3FaceLoad(st, c);
  if (S[B] === -1) rop3FaceLoad(st, b);
  st.d8 = cx; bt.e7b = 0; S[B] = s8(b); bt.e7c = 1; bt.e74 = 1; S[A] = s8(c);
  const [c0, c1] = motionPair(f);
  const [c9, ca] = motionPair(e);
  S[A + 1] = c0; S[A + 2] = c1; S[B + 1] = c9; S[B + 2] = ca;
  S[B + 6] = 2; bt.e7a = s8(d); S[A + 3] = 0; S[B + 3] = 1; S[A + 6] = 2; bt.e79 = s8(g);
  if (s8(g) === 0) { S[17] = 1; S[8] = 0; } else if (s8(g) === 1) { S[17] = 0; S[8] = 1; } else { S[17] = 0; S[8] = 0; }
  bt.e77 = s8(a) === 0 ? 1 : 4;
  bt.e78 = s8(a);
  bt.mode = 9; bt.e76 = 9;
  // setTextBox @0x41d5c: the mode-9 wrap is 0x74 while +0xc7 or +0xd0 is set
  // (a speaking side), else lcdW - 0x3c (@0x41d74)
  return { mode: 9, lines: 3, narrow: S[8] !== 0 || S[17] !== 0 };
}

/* setSelect @0x43118-0x43148 / @0x432e8 for ops 87/88: the battle-select
 *  latch and the face anchor. */
/**
 * @param {any} st
 * @param {any} arg1
 */
export function rop3BattleSelectOpen(st, { cx }) {
  const bt = rop3BattleState(st);
  bt.e75 = 1;
  if (bt.e76 === 9) st.d8 = cx;
  else { const f = st.slots[A]; st.d8 = u8(f) <= 11 ? cx + ROP3_CENTER_FACE_DX[u8(f)] : cx; }
}
