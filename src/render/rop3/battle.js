/**
 * [rop3-parity-faces] The pack-3 ARGUMENT BATTLE (언쟁) text boxes — ops
 * 44/45/46/47 and the op87/88 battle select — transliterated from
 * guest3.arm32 and replayed against the Unicorn run of the real routines
 * (tools/rop-audit/rop3-battle-cpu.py -> tests/rop3-parity-faces.test.js).
 *
 * State: the face slots of src/render/rop3/faces.js (the same
 * _eventManager +0xbf..+0xd0 / +0xd8 / per-face cells) plus
 *   e74 battle text on (drawText -> drawBattleFace)   e75 battle select latch
 *   e76 box kind (9 two / 10 solo / -1)   e77 flash / shake countdown
 *   e78 entrance kind (op operand 0)      e79 speaker (0 B, 1 A, 2 both)
 *   e7a name id of the listener           e7b solo flag   e7c key flag
 * Setters: EventMgr_battleStart @0x4a0ec, battleEnd @0x48a78,
 * setTextBox_BattleSolo @0x4a158 (op45), setTextBox_BattleTwo @0x4a2c0
 * (op44), setSelect @0x430c8 (ops 87/88: +0x75, +0xd8).
 * Painters: drawBattleFace @0x47b88 (drawText @0x48930 while e74),
 * drawBattleText @0x479c0, drawBattleGra @0x468f8 (i/MGR_BATTLE,
 * BATTLE_BOX_X/Y @0xa8060/@0xa8068), drawBattleSelect @0x4949c, and
 * drawNameBox @0x46f88's sl != 0 arm. Every function returns the guest's own
 * call list:
 *   ['sp', face, action, cell, x, y, 0x12, ret]          SP_drawSprite
 *   ['gm', x, y, child, mode, angle, 100, 100, level, 255, anchor]  GM_DrawEffect
 *   ['fill'|'fillA'|'blend', ...]                         the 565 fills
 *   ['nbEff', x, y, 0x10, mode, angle, 0x12] + ['nbText', x, y, text, 0x36342c, anchor, flag, colour]
 *   ['btext', x, y, width, start, end, 0x111111, 0, 0xc7c1b8]  HF_DrawItemTextOutlineH2ForPanicR
 *   ['select']                                            drawSelect
 */
import { rop3FaceLoad, rop3FaceReleaseAllData, ROP3_CENTER_FACE_DX, rop3NameBoxPlan } from './faces.js';

const s8 = (v) => ((v & 0xff) << 24) >> 24;
const u8 = (v) => v & 0xff;
const s16 = (v) => ((v & 0xffff) << 16) >> 16;

export const ROP3_BATTLE_BOX_X = Object.freeze([-35, -16, 5, 25]); // BATTLE_BOX_X @0xa8060 (s16 x4)
export const ROP3_BATTLE_BOX_Y = Object.freeze([-160, -77, 6, 89]); // BATTLE_BOX_Y @0xa8068
export const ROP3_BATTLE_IMG = 'i/MGR_BATTLE'; // Gbm_CreateGbmData @0x4a118 (_cBattleImg): child 0 74x83, child 1 23x65

const A = 0;
const B = 9;

/** The battle fields on the shared face state (created on first use). */
export function rop3BattleState(st) {
  if (!st.bt) st.bt = { e74: 0, e75: 0, e76: -1, e77: 0, e78: 0, e79: 0, e7a: 0, e7b: 0, e7c: 0, mode: 0 };
  return st.bt;
}

/** EventMgr_battleStart @0x4a0ec. */
export function rop3BattleStart(st) {
  const bt = rop3BattleState(st);
  rop3FaceReleaseAllData(st);
  bt.e76 = -1; bt.e77 = 0;
  st.slots[16] = 0; st.slots[7] = 0; st.slots[17] = 0; st.slots[8] = 0; // +0xcf +0xc6 +0xd0 +0xc7
}

/** EventMgr_battleEnd @0x48a78. */
export function rop3BattleEnd(st) {
  const bt = rop3BattleState(st);
  rop3FaceReleaseAllData(st);
  bt.e76 = -1; bt.e75 = 0; bt.e74 = 0;
}

/** The odd/even motion pair a battle setter stores (@0x4a1c8-0x4a23c):
 *  [closed, open] = [m odd ? m : m+1, u8 m odd ? m-1 : m]. */
function motionPair(m) {
  const r3 = u8(m);
  const closed = m % 2 === 1 ? r3 : u8(r3 + 1);
  const open = r3 & 1 ? s8(r3 - 1) : m;
  return [s8(closed), s8(open)];
}

/** setTextBox_BattleSolo @0x4a158 (op45: a b c d e text; s8 a..e). */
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

/** setTextBox_BattleTwo @0x4a2c0 (op44: a b c d e f g text; s8 a..g). */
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

/** setSelect @0x43118-0x43148 / @0x432e8 for ops 87/88: the battle-select
 *  latch and the face anchor. */
export function rop3BattleSelectOpen(st, { cx }) {
  const bt = rop3BattleState(st);
  bt.e75 = 1;
  if (bt.e76 === 9) st.d8 = cx;
  else { const f = st.slots[A]; st.d8 = u8(f) <= 11 ? cx + ROP3_CENTER_FACE_DX[u8(f)] : cx; }
}

function spDraw(st, env, out, face, action, x, y) {
  const f = s8(face);
  const loaded = f >= 0 && f <= 11 && st.loaded[f];
  const cell = f >= 0 && f <= 11 ? s8(st.cell[f]) : 0; // res+0x40 exists (and is stored) even unloaded
  let ret = 0;
  if (loaded) {
    const mf = env.maxFrame(f, u8(action));
    ret = (mf < 0 || cell < 0 || cell > mf) ? 0 : cell;
  }
  out.push(['sp', f, s8(action), cell, s16(x), s16(y), 0x12, ret]);
  return ret;
}
const setCell = (st, face, v) => { const f = s8(face); if (f >= 0 && f <= 11) st.cell[f] = u8(v); };
const getCell = (st, face) => { const f = s8(face); return f >= 0 && f <= 11 ? st.cell[f] : 0; };

/** EventMgr_drawBattleGra @0x468f8. env: { cx, cy, lcdW, gbm: [{w,h},{w,h}] } */
export function rop3BattleGra(st, env) {
  const bt = rop3BattleState(st);
  const out = [];
  const { cx, cy, lcdW } = env;
  const [g0, g1] = env.gbm;
  const gm = (x, y, child, mode, angle, level, anchor) => out.push(['gm', s16(x), s16(y), child, mode, angle, 100, 100, level, 255, anchor]);
  const blend = (x, y, w, h, level) => out.push(['blend', s16(x), s16(y), s16(w), s16(h), level, 0x2a2a2a]);
  const strip = (variant, level, y5c) => {
    // @0x46b74: child 1 tiled across lcdW (n = ceil(lcdW / w1)); the top band
    // (variant 1) is single, the bottom band adds a V-flipped copy below
    const w1 = g1.w; const h1 = g1.h;
    const n = s8(Math.trunc(lcdW / w1) + (lcdW % w1 > 0 ? 1 : 0));
    let x = 0;
    for (let k = 0; k < n; k += 1) {
      gm(x, y5c, 1, 0x10, 0, level, 9);
      if (variant === 0) gm(x, y5c + h1, 1, 4, 0, level, 9);
      x = (x + w1) & 0xffff;
    }
    if (variant === 1) blend(0, h1 + y5c, lcdW, cy - 0x2a - h1, level);
  };
  if (bt.e75 !== 0) { strip(1, 3, cy + 0x2a); return out; } // @0x46ae8
  let kind;
  if (bt.mode === 10 || bt.e79 === 2) kind = u8(bt.e79) !== 1 ? 1 : 0; // @0x46d7c
  else kind = u8(bt.e79) !== 0 ? 3 : 2;
  let level;
  if (u8(bt.e78) === 0) level = 3;
  else if (u8(bt.e78) === 1) level = s8(bt.e77) > 0 ? 0xe : 3;
  else level = 0xe;
  if (kind <= 1) {
    strip(kind, level, kind === 1 ? cy + 0x2a : cy - 0x33);
    return out;
  }
  for (let i = 0; i < 4; i += 1) {
    const bx = ROP3_BATTLE_BOX_X[i];
    const by = ROP3_BATTLE_BOX_Y[i];
    if (kind === 3) {
      gm(cx - bx, by + cy, 0, 8, 0, level, 0x21);
      blend(0, by + cy, cx - bx - g0.w, g0.h, level);
    } else {
      const x = s16((bx & 0xffff) + (cx & 0xffff));
      gm(x, by + cy, 0, 0x10, 0, level, 9);
      blend(x + g0.w, by + cy, cx - bx - g0.w, g0.h, level);
    }
  }
  return out;
}

/** EventMgr_drawNameBox @0x46f88, sl != 0 arm (the battle tag): GUI child 0x10
 *  centred (anchor 0x12) — side 0 rotated 180, side 1 V-mirrored (mode 4);
 *  modes 9/10 lift the tag above y (-3-H) except for the listener rows. */
export function rop3BattleNameBox(st, { x, y, id, side, mode, W = 77, H = 22, heroChar = -1 }) {
  const bt = rop3BattleState(st);
  let top = y;
  if (mode === 9) top = s8(bt.e79) !== 2 ? y - 3 - H : y;
  else if (mode === 10) top = s8(bt.e79) === 1 ? y - 3 - H : y;
  const art = ['nbEff', s16(x + (W >> 1)), s16(top + (H >> 1)), 0x10, side ? 4 : 0x10, side ? 0 : 180, 0x12];
  const textX = side ? x + W - 8 : x + 8;
  return { art, text: { x: textX, y: top + 5, anchor: side ? 2 : 0, color: u8(id) === s8(heroChar) ? 0xb59b5b : 0xffffff } };
}

/** EventMgr_drawBattleText @0x479c0 (x, y): the tag + the typed line. */
export function rop3BattleText(st, env, x, y) {
  const bt = rop3BattleState(st);
  const { cy, lcdW, W = 77 } = env;
  const out = [];
  let nb;
  let tx;
  let ty;
  const S = st.slots;
  const listener = () => { nb = { x: lcdW - W, y: cy + 0x4f, id: u8(bt.e7a), side: u8(bt.e79) !== 1 ? 1 : 0 }; tx = 0x1e; ty = cy + 0x6a; };
  if (bt.mode === 10) {
    if (u8(bt.e79) === 1) { nb = { x: 0, y, id: u8(S[A]), side: 0 }; tx = 0x1e; ty = cy + 2; } else listener();
  } else if (u8(bt.e79) === 2) listener();
  // @0x47a30 `rsbs r3, r3, #1; movlo r3, #0`: side = (e79 == 0)
  else if (u8(bt.e79) === 0) { nb = { x: lcdW - W, y, id: u8(S[B]), side: 1 }; tx = x; ty = y + 5; } else { nb = { x: 0, y, id: u8(S[A]), side: 0 }; tx = x; ty = y + 5; }
  const plan = rop3BattleNameBox(st, { ...nb, mode: bt.mode, W, H: env.H ?? 22, heroChar: env.heroChar ?? -1 });
  out.push(plan.art);
  // the id -> string switch is drawNameBox's own (@0x47200-0x473fc), shared with the op49/50 tag
  const source = rop3NameBoxPlan({ id: nb.id, side: 0, boxY: 0, lcdW, artW: W, artH: 22, heroChar: -1 }).text.source;
  out.push(['nbText', plan.text.x, plan.text.y, source, 0x36342c, plan.text.anchor, source.flag, plan.text.color]);
  out.push(['btext', s16(tx), s16(ty), env.width, env.start, env.start + env.cursor, 0x111111, 0, 0xc7c1b8]);
  return out;
}

/**
 * EventMgr_drawBattleFace @0x47b88 for one frame (drawText @0x48930 passes
 * x 0 and the box y). env: { frame, y, cx, cy, lcdW, lcdH, show: {y, h},
 * talking ([em+0x86] >= 0), typing (+0x98 < +0x9c), paused, cursor, start,
 * width, gbm, maxFrame, heroChar }.
 */
export function rop3BattleFace(st, env) {
  const bt = rop3BattleState(st);
  const S = st.slots;
  const out = [];
  const { cx, cy } = env;
  const odd = (env.frame % 2) === 1;
  let sl = env.y;
  let offA = 0;
  let offB = 0;
  let graDone = false;
  const shakeOffsets = (r7) => {
    offA = (r7 + s8(S[7]) * 4) & 0xffff;
    offB = (r7 + s8(S[16]) * 4) & 0xffff;
    if (s8(bt.e78) === 1 && s8(bt.e77) === 3) {
      const cf = s8(S[16]);
      if (cf === 5) offB = (offB + 3) & 0xffff; else if (cf === -5) offB = (offB - 3) & 0xffff;
      const c6 = s8(S[7]);
      if (c6 === 5) offA = (offA + 3) & 0xffff; else if (c6 === -5) offA = (offA - 3) & 0xffff;
    }
  };
  if (bt.mode === 10) {
    sl = u8(bt.e79) === 0 ? s16(cy + 0x6a) : s16(cy + 2);
    offA = 0; offB = 0;
    if (s8(bt.e78) === 1 && s8(bt.e77) > 0 && u8(bt.e79) === 0) {
      if (s8(bt.e77) === 3) offA = 2; else if (s8(bt.e77) === 2) offA = 5;
    }
  } else {
    if (s8(bt.e79) === 2) sl = s16(cy + 0x6a);
    if (s8(bt.e78) === 1 && s8(bt.e77) > 0) {
      let r7 = 0;
      if (s8(bt.e77) === 3) {
        if (u8(bt.e79) === 0) {
          if (s8(S[16]) <= 4) S[16] = s8(S[16] + 1);
          if (s8(S[7]) >= -4) S[7] = s8(S[7] + 1);
          r7 = 1;
        } else if (u8(bt.e79) === 1) {
          if (s8(S[16]) >= -4) S[16] = s8(S[16] - 1);
          if (s8(S[7]) <= 4) S[7] = s8(S[7] - 1);
          r7 = 0xffff;
        }
      }
      out.push(...rop3BattleGra(st, env));
      graDone = true;
      shakeOffsets(r7);
    } else {
      offA = (s8(S[7]) * 4) & 0xffff;
      offB = (s8(S[16]) * 4) & 0xffff;
    }
  }
  // the faces (@0x47bfc): none under the battle select or without a listener
  if (bt.e75 === 0 && S[B] !== -1) {
    let actA;
    let actB;
    const e79 = u8(bt.e79);
    if (e79 === 0) {
      actB = env.typing && !env.paused ? u8(S[B + 2]) : u8(S[B + 1]);
      actA = u8(S[A + 1]);
    } else if (e79 === 1) {
      actA = env.typing && !env.paused ? u8(S[A + 2]) : u8(S[A + 1]);
      actB = u8(S[B + 1]);
    } else {
      actA = u8(S[A + 1]);
      actB = u8(S[B + 1]);
    }
    const d8 = st.d8 & 0xffff;
    const yFace = s16(cy);
    if (bt.mode !== 10) {
      const ret = spDraw(st, env, out, S[B], s8(actB + 10), s16(offB + d8), yFace);
      setCell(st, S[B], ret);
      if ((actB & 1) === 0 || odd) setCell(st, S[B], ret + 1);
    }
    const ret = spDraw(st, env, out, S[A], s8(actA), s16(offA + d8), yFace);
    setCell(st, S[A], ret);
    if ((actA & 1) === 0 || odd) setCell(st, S[A], ret + 1);
  }
  // the letterbox under the room window (@0x47d80)
  const showBottom = s16(env.show.y) + s16(env.show.h);
  out.push(['fill', 0, showBottom, env.lcdW, env.lcdH - s16(env.show.h) - s16(env.show.y), 0]);
  const e78 = u8(bt.e78);
  if (e78 === 0 || (e78 === 1 && !(s8(bt.e77) > 0))) out.push(...rop3BattleGra(st, env));
  else if (!graDone && e78 !== 1) { /* e78 >= 2: no gradation */ }
  if (!env.talking) return out;
  const tx = s8(bt.e79) === 0 ? s16((cx & 0xffff) - 0xd) : s16((cx & 0xffff) - 0x65);
  out.push(...rop3BattleText(st, env, tx, sl));
  if (s8(bt.e78) === 1 && s8(bt.e77) > 0) {
    const v = s8(bt.e77);
    if (bt.mode === 10 && s8(bt.e79) === 1) {
      if (v === 5) out.push(['fill', 0, 0, env.lcdW, env.lcdH, 0xffffff]);
      else if (v === 4) out.push(['blend', 0, 0, env.lcdW, env.lcdH, 0xe, 0xe0e0e0]);
      else out.push(['blend', 0, 0, env.lcdW, env.lcdH, 0xe, 0x9d9d9d]);
    } else {
      out.push(['fillA', 0, 0, env.lcdW, env.lcdH, v === 1 ? 0x14 : 0x3c, 0xffffff]);
    }
  } else if (s8(bt.e78) === 1) {
    return out;
  }
  if (s8(bt.e77) > 0) bt.e77 = s8(bt.e77 - 1);
  return out;
}

/** EventMgr_drawBattleSelect @0x4949c (Render while +0x75). */
export function rop3BattleSelectDraw(st, env) {
  const bt = rop3BattleState(st);
  const S = st.slots;
  const out = [];
  const odd = (env.frame % 2) === 1;
  let offA = 0;
  let offB = 0;
  if (bt.e76 === 9) { offA = s16((s8(S[7]) * 4) & 0xffff); offB = (s8(S[16]) * 4) & 0xffff; }
  if (!(bt.mode === 10 || s8(bt.e79) === 2)) out.push(...rop3BattleGra(st, env));
  if (S[B] !== -1) {
    const ret = spDraw(st, env, out, S[B], s8(u8(S[B + 1]) + 10), st.d8 + s16(offB), env.cy);
    setCell(st, S[B], ret);
    if (odd) setCell(st, S[B], getCell(st, S[B]) + 1);
  }
  const ret = spDraw(st, env, out, S[A], S[A + 1], offA + st.d8, env.cy);
  setCell(st, S[A], ret);
  if ((u8(S[A + 1]) & 1) === 0 || odd) setCell(st, S[A], ret + 1);
  out.push(...rop3BattleGra(st, env));
  out.push(['select']);
  return out;
}
