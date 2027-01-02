// @ts-check
/*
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
import { rop3NameBoxPlan } from './faces.js';
import { rop3BattleState } from '../../domain/battle-state.js';

const s8 = (/** @type {any} */ v) => ((v & 0xff) << 24) >> 24;
const u8 = (/** @type {any} */ v) => v & 0xff;
const s16 = (/** @type {any} */ v) => ((v & 0xffff) << 16) >> 16;

export const ROP3_BATTLE_BOX_X = Object.freeze([-35, -16, 5, 25]); // BATTLE_BOX_X @0xa8060 (s16 x4)
export const ROP3_BATTLE_BOX_Y = Object.freeze([-160, -77, 6, 89]); // BATTLE_BOX_Y @0xa8068
export const ROP3_BATTLE_IMG = 'i/MGR_BATTLE'; // Gbm_CreateGbmData @0x4a118 (_cBattleImg): child 0 74x83, child 1 23x65

const A = 0;
const B = 9;

function spDraw(/** @type {any} */ st, /** @type {any} */ env, /** @type {any} */ out, /** @type {any} */ { face, action, x, y }) {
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
const setCell = (/** @type {any} */ st, /** @type {any} */ face, /** @type {any} */ v) => { const f = s8(face); if (f >= 0 && f <= 11) st.cell[f] = u8(v); };
const getCell = (/** @type {any} */ st, /** @type {any} */ face) => { const f = s8(face); return f >= 0 && f <= 11 ? st.cell[f] : 0; };

/* EventMgr_drawBattleGra @0x468f8. env: { cx, cy, lcdW, gbm: [{w,h},{w,h}] } */
export function rop3BattleGra(/** @type {any} */ st, /** @type {any} */ env) {
  const bt = rop3BattleState(st);
  /** @type {any[]} */ const out = [];
  const { cx, cy, lcdW } = env;
  const [g0, g1] = env.gbm;
  const gm = (/** @type {any} */ { x, y, child, mode, angle, level, anchor }) => out.push(['gm', s16(x), s16(y), child, mode, angle, 100, 100, level, 255, anchor]);
  const blend = (/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ w, /** @type {any} */ h, /** @type {any} */ level) => out.push(['blend', s16(x), s16(y), s16(w), s16(h), level, 0x2a2a2a]);
  const strip = (/** @type {any} */ variant, /** @type {any} */ level, /** @type {any} */ y5c) => {
    // @0x46b74: child 1 tiled across lcdW (n = ceil(lcdW / w1)); the top band
    // (variant 1) is single, the bottom band adds a V-flipped copy below
    const w1 = g1.w; const h1 = g1.h;
    const n = s8(Math.trunc(lcdW / w1) + (lcdW % w1 > 0 ? 1 : 0));
    let x = 0;
    for (let k = 0; k < n; k += 1) {
      gm({ x, y: y5c, child: 1, mode: 0x10, angle: 0, level, anchor: 9 });
      if (variant === 0) gm({ x, y: y5c + h1, child: 1, mode: 4, angle: 0, level, anchor: 9 });
      x = (x + w1) & 0xffff;
    }
    if (variant === 1) blend(0, h1 + y5c, lcdW, cy - 0x2a - h1, level);
  };
  if (bt.e75 !== 0) { strip(1, 3, cy + 0x2a); return out; } // @0x46ae8
  /** @type {any} */ let kind;
  if (bt.mode === 10 || bt.e79 === 2) kind = u8(bt.e79) !== 1 ? 1 : 0; // @0x46d7c
  else kind = u8(bt.e79) !== 0 ? 3 : 2;
  /** @type {any} */ let level;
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
      gm({ x: cx - bx, y: by + cy, child: 0, mode: 8, angle: 0, level, anchor: 0x21 });
      blend(0, by + cy, cx - bx - g0.w, g0.h, level);
    } else {
      const x = s16((bx & 0xffff) + (cx & 0xffff));
      gm({ x, y: by + cy, child: 0, mode: 0x10, angle: 0, level, anchor: 9 });
      blend(x + g0.w, by + cy, cx - bx - g0.w, g0.h, level);
    }
  }
  return out;
}

/* EventMgr_drawNameBox @0x46f88, sl != 0 arm (the battle tag): GUI child 0x10
 *  centred (anchor 0x12) — side 0 rotated 180, side 1 V-mirrored (mode 4);
 *  modes 9/10 lift the tag above y (-3-H) except for the listener rows. */
export function rop3BattleNameBox(/** @type {any} */ st, /** @type {any} */ { x, y, id, side, mode, W = 77, H = 22, heroChar = -1 }) {
  const bt = rop3BattleState(st);
  let top = y;
  if (mode === 9) top = s8(bt.e79) !== 2 ? y - 3 - H : y;
  else if (mode === 10) top = s8(bt.e79) === 1 ? y - 3 - H : y;
  const art = ['nbEff', s16(x + (W >> 1)), s16(top + (H >> 1)), 0x10, side ? 4 : 0x10, side ? 0 : 180, 0x12];
  const textX = side ? x + W - 8 : x + 8;
  return { art, text: { x: textX, y: top + 5, anchor: side ? 2 : 0, color: u8(id) === s8(heroChar) ? 0xb59b5b : 0xffffff } };
}

/* EventMgr_drawBattleText @0x479c0 (x, y): the tag + the typed line. */
export function rop3BattleText(/** @type {any} */ st, /** @type {any} */ env, /** @type {any} */ x, /** @type {any} */ y) {
  const bt = rop3BattleState(st);
  const { cy, lcdW, W = 77 } = env;
  /** @type {any[]} */ const out = [];
  /** @type {any} */ let nb;
  /** @type {any} */ let tx;
  /** @type {any} */ let ty;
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

/*
 * EventMgr_drawBattleFace @0x47b88 for one frame (drawText @0x48930 passes
 * x 0 and the box y). env: { frame, y, cx, cy, lcdW, lcdH, show: {y, h},
 * talking ([em+0x86] >= 0), typing (+0x98 < +0x9c), paused, cursor, start,
 * width, gbm, maxFrame, heroChar }.
 */
/* Shake offsets for one frame (the r7-based offsets of drawBattleFace). */
function battleShakeOffsets(/** @type {any} */ bt, /** @type {any} */ S, /** @type {any} */ r7) {
  let offA = (r7 + s8(S[7]) * 4) & 0xffff;
  let offB = (r7 + s8(S[16]) * 4) & 0xffff;
  if (!(s8(bt.e78) === 1 && s8(bt.e77) === 3)) return { offA, offB };
  const cf = s8(S[16]);
  if (cf === 5) offB = (offB + 3) & 0xffff; else if (cf === -5) offB = (offB - 3) & 0xffff;
  const c6 = s8(S[7]);
  if (c6 === 5) offA = (offA + 3) & 0xffff; else if (c6 === -5) offA = (offA - 3) & 0xffff;
  return { offA, offB };
}

/* The e79 shake-step cells (drawBattleFace @0x47b88 entrance): bumps the
 *  slide counters toward their targets and reports the r7 base offset. */
function battleShakeStep(/** @type {any} */ S, /** @type {any} */ e79) {
  if (e79 === 0) {
    if (s8(S[16]) <= 4) S[16] = s8(S[16] + 1);
    if (s8(S[7]) >= -4) S[7] = s8(S[7] + 1);
    return 1;
  }
  if (e79 === 1) {
    if (s8(S[16]) >= -4) S[16] = s8(S[16] - 1);
    if (s8(S[7]) <= 4) S[7] = s8(S[7] - 1);
    return 0xffff;
  }
  return 0;
}

/* Entrance offsets + slide label of rop3BattleFace (mode/solo and shake
 *  arms); `graDone` records that the gradation already painted. */
function battleEntryOffsets(/** @type {any} */ st, /** @type {any} */ bt, /** @type {any} */ S, /** @type {any} */ env, /** @type {any} */ out) {
  const { cy } = env;
  if (bt.mode === 10) {
    const sl = u8(bt.e79) === 0 ? s16(cy + 0x6a) : s16(cy + 2);
    let offA = 0;
    if (s8(bt.e78) === 1 && s8(bt.e77) > 0 && u8(bt.e79) === 0) {
      if (s8(bt.e77) === 3) offA = 2; else if (s8(bt.e77) === 2) offA = 5;
    }
    return { sl, offA, offB: 0 };
  }
  let sl = env.y;
  if (s8(bt.e79) === 2) sl = s16(cy + 0x6a);
  if (!(s8(bt.e78) === 1 && s8(bt.e77) > 0)) {
    return { sl, offA: (s8(S[7]) * 4) & 0xffff, offB: (s8(S[16]) * 4) & 0xffff };
  }
  let r7 = 0;
  if (s8(bt.e77) === 3) r7 = battleShakeStep(S, u8(bt.e79));
  out.push(...rop3BattleGra(st, env));
  const offs = battleShakeOffsets(bt, S, r7);
  return { sl, offA: offs.offA, offB: offs.offB };
}

/* Speaking-face actions for the two slots (the e79 typing arms). */
function battleFaceActions(/** @type {any} */ bt, /** @type {any} */ S, /** @type {any} */ env) {
  const e79 = u8(bt.e79);
  if (e79 === 0) {
    return {
      actA: u8(S[A + 1]),
      actB: env.typing && !env.paused ? u8(S[B + 2]) : u8(S[B + 1]),
    };
  }
  if (e79 === 1) {
    return {
      actA: env.typing && !env.paused ? u8(S[A + 2]) : u8(S[A + 1]),
      actB: u8(S[B + 1]),
    };
  }
  return { actA: u8(S[A + 1]), actB: u8(S[B + 1]) };
}

/* The two face sprites of rop3BattleFace (none under the battle select or
 *  without a listener). */
function battleDrawFaces(/** @type {any} */ { st, bt, S, env, out, offA, offB, odd }) {
  if (bt.e75 !== 0 || S[B] === -1) return;
  const { actA, actB } = battleFaceActions(bt, S, env);
  const d8 = st.d8 & 0xffff;
  const yFace = s16(env.cy);
  if (bt.mode !== 10) {
    const ret = spDraw(st, env, out, { face: S[B], action: s8(actB + 10), x: s16(offB + d8), y: yFace });
    setCell(st, S[B], ret);
    if ((actB & 1) === 0 || odd) setCell(st, S[B], ret + 1);
  }
  const ret = spDraw(st, env, out, { face: S[A], action: s8(actA), x: s16(offA + d8), y: yFace });
  setCell(st, S[A], ret);
  if ((actA & 1) === 0 || odd) setCell(st, S[A], ret + 1);
}

/* The entrance flash of rop3BattleFace's tail; returns true when the
 *  original early-returns (e78 == 1 with no countdown running). */
function battlePaintFlash(/** @type {any} */ bt, /** @type {any} */ env, /** @type {any} */ out) {
  if (s8(bt.e78) !== 1) return false;
  if (!(s8(bt.e77) > 0)) return true;
  const v = s8(bt.e77);
  if (bt.mode === 10 && s8(bt.e79) === 1) {
    if (v === 5) out.push(['fill', 0, 0, env.lcdW, env.lcdH, 0xffffff]);
    else if (v === 4) out.push(['blend', 0, 0, env.lcdW, env.lcdH, 0xe, 0xe0e0e0]);
    else out.push(['blend', 0, 0, env.lcdW, env.lcdH, 0xe, 0x9d9d9d]);
    return false;
  }
  out.push(['fillA', 0, 0, env.lcdW, env.lcdH, v === 1 ? 0x14 : 0x3c, 0xffffff]);
  return false;
}

export function rop3BattleFace(/** @type {any} */ st, /** @type {any} */ env) {
  const bt = rop3BattleState(st);
  const S = st.slots;
  /** @type {any[]} */ const out = [];
  const { cx } = env;
  const odd = (env.frame % 2) === 1;
  const entry = battleEntryOffsets(st, bt, S, env, out);
  battleDrawFaces({ st, bt, S, env, out, offA: entry.offA, offB: entry.offB, odd });
  // the letterbox under the room window (@0x47d80)
  const showBottom = s16(env.show.y) + s16(env.show.h);
  out.push(['fill', 0, showBottom, env.lcdW, env.lcdH - s16(env.show.h) - s16(env.show.y), 0]);
  const e78 = u8(bt.e78);
  if (e78 === 0 || (e78 === 1 && !(s8(bt.e77) > 0))) out.push(...rop3BattleGra(st, env));
  if (!env.talking) return out;
  const tx = s8(bt.e79) === 0 ? s16((cx & 0xffff) - 0xd) : s16((cx & 0xffff) - 0x65);
  out.push(...rop3BattleText(st, env, tx, entry.sl));
  if (battlePaintFlash(bt, env, out)) return out;
  if (s8(bt.e77) > 0) bt.e77 = s8(bt.e77 - 1);
  return out;
}

/* EventMgr_drawBattleSelect @0x4949c (Render while +0x75). */
export function rop3BattleSelectDraw(/** @type {any} */ st, /** @type {any} */ env) {
  const bt = rop3BattleState(st);
  const S = st.slots;
  /** @type {any[]} */ const out = [];
  const odd = (env.frame % 2) === 1;
  let offA = 0;
  let offB = 0;
  if (bt.e76 === 9) { offA = s16((s8(S[7]) * 4) & 0xffff); offB = (s8(S[16]) * 4) & 0xffff; }
  if (!(bt.mode === 10 || s8(bt.e79) === 2)) out.push(...rop3BattleGra(st, env));
  if (S[B] !== -1) {
    const ret = spDraw(st, env, out, { face: S[B], action: s8(u8(S[B + 1]) + 10), x: st.d8 + s16(offB), y: env.cy });
    setCell(st, S[B], ret);
    if (odd) setCell(st, S[B], getCell(st, S[B]) + 1);
  }
  const ret = spDraw(st, env, out, { face: S[A], action: S[A + 1], x: offA + st.d8, y: env.cy });
  setCell(st, S[A], ret);
  if ((u8(S[A + 1]) & 1) === 0 || odd) setCell(st, S[A], ret + 1);
  out.push(...rop3BattleGra(st, env));
  out.push(['select']);
  return out;
}
