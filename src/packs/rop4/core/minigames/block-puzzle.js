// @ts-check
/**
 * MiniGame body 0 / 1: the sliding block puzzle (MiniGame_BlockPuzzle* 0xaca7c-0xb01c4).
 * State: +0xe8 phase (0 boot, 1 play, 2 won, 3 lost, 4 reset), +0xe9..+0xf1 the 3x3 board (index 3*a + b where a
 * is the touch-x band and b the touch-y band), +0xf2 / +0xf3 the gap (a, b), +0xf4..+0xf7 the slide cell /
 * direction, +0xf8 moves left, +0xf9 input lock, +0xfa won flag.
 * (BlockPuzzleKeyProc 0xad7f8 has no caller: the touch arm 0xb21f0 calls MoveTile itself.)
 */
import { s8 } from './memory.js';
import { ROD } from './rodata.js';
import { applyRoP4Patch } from '../patches/policy.js';

/** MiniGame_BlockPuzzleInitialize 0xaea2c. */
/**
 * @param {any} mg
 * @returns {any}
 */
export function initialize(mg) {
  const m = mg.m;
  m.w8(0xf8, mg.idx === 0 ? 0x14 : 0xa);
  const row = s8(mg.env.rand(0, 9)) * 9;
  for (const o of [0xf1, 0xe9, 0xec, 0xef, 0xea, 0xed, 0xf0, 0xeb, 0xee]) m.w8(o, 0xff);
  for (let ip = 0; ip < 3; ip += 1) {
    for (let k = 0; k < 3; k += 1) {
      const v = ROD.blockBoards[ip * 3 + k + row];
      m.w8(0xe9 + ip + 3 * k, v);
      if (v === 0) { m.w8(0xf2, k); m.w8(0xf3, ip); }
    }
  }
  m.w8(0xe8, 0);
}

/**
 * MiniGame_BlockPuzzleCheckResult 0xaca7c: three columns of cells (0xe9+i, 0xec+i, 0xef+i) against the running
 * value 1..; the arms `cmp r1,#9 / cmp r4,#9 -> success` short-circuit the 9th cell (0xf1 is never read).
 */
/**
 * @param {any} mg
 * @returns {any}
 */
export function checkResult(mg) {
  const m = mg.m;
  let r3 = 0;
  let r2 = 1;
  for (let i = 0; i < 3; i += 1) {
    const r1 = ((r2 << 16) >> 16);
    if (r1 > 8) { r3 = 1; continue; }
    const t = m.s8(0xe9 + i);
    if (r1 !== t) return 0;
    const r1b = ((t + 1) << 16) >> 16;
    if (r1b === 9) { r3 = 1; r2 = (t + 1) & 0xffff; continue; }
    const r4 = ((t + 2) << 16) >> 16;
    if (r1b !== m.s8(0xec + i)) return 0;
    if (r4 === 9) { r3 = 1; r2 = (t + 2) & 0xffff; continue; }
    const c3 = m.s8(0xef + i);
    if (r4 !== c3) return 0;
    r2 = ((c3 & 0xffff) + 1) & 0xffff;
  }
  return r3;
}

/** MiniGame_BlockPuzzleMoveTile 0xad5e8 (a = pressed x band vs gap +0xf2, b = pressed y band vs gap +0xf3). */
/**
 * @param {any} mg
 * @param {any} a
 * @param {any} b
 * @returns {any}
 */
export function moveTile(mg, a, b) {
  const m = mg.m;
  a = s8(a); b = s8(b);
  if (m.s8(0xe8) !== 1) return;
  if (m.u8(0xf9) !== 0) return;
  const r5 = m.u8(0xf2);
  const gapA = s8(r5);
  const r7 = m.u8(0xf3);
  const gapB = s8(r7);
  if (gapA === a) {
    if (gapB === b) return;
    if (b < gapB) { if (gapB - b > 1) return; } else if (b - gapB > 1) return;
  } else {
    if (b !== gapB) return;
    if (gapA > a) { if (gapA - a > 1) return; } else if (a - gapA > 1) return;
  }
  // 0xad678
  const gapVal = m.u8(0xe9 + 3 * gapA + gapB);
  m.w8(0xf4, a);
  m.w8(0xf5, b);
  let dr; let dc; let r0;
  if (a < gapA) {
    m.w8(0xf6, 1); m.w8(0xf7, 0); r0 = 0xffff; dr = -1; dc = 0;
  } else if (a > gapA) {
    m.w8(0xf6, 0xff); m.w8(0xf7, 0); r0 = 1; dr = 1; dc = 0;
  } else if (gapB <= b) {
    m.w8(0xf7, 0xff); m.w8(0xf6, 0); r0 = 0; dr = 0; dc = 1;
  } else {
    m.w8(0xf7, 1); m.w8(0xf6, 0); r0 = 0; dr = 0; dc = -1;
  }
  // 0xad6b8
  const nr = dr + gapA;
  if (nr > 2) return;
  const nc = dc + gapB;
  if (nc > 2) return;
  const neighbour = m.u8(0xe9 + 3 * nr + nc);
  m.w8(0xe9 + 3 * gapA + gapB, neighbour);
  m.w8(0xf2, r0 + r5);
  m.w8(0xe9 + 3 * nr + nc, gapVal);
  m.w8(0xf3, dc + r7);
  mg.env.playSound(0x66a, 1, 0);
  const mv = m.u8(0xf8);
  if (s8(mv) > 0) m.w8(0xf8, mv - 1);
}

/** MiniGame_BlockPuzzleProcess 0xb00b4. */
/**
 * @param {any} mg
 * @returns {any}
 */
export function process(mg) {
  const m = mg.m;
  switch (m.s8(0xe8)) {
    case 0: m.w8(0xe8, 1); m.w8(0xd, 0); break;
    case 1:
      if (m.s8(0xf8) <= 0) { // 0xb01a4
        if (checkResult(mg)) { m.w8(0xe8, 2); m.w8(0xfa, 1); } else { m.w8(0xe8, 3); m.w8(0xfa, 0); }
      } else if (checkResult(mg)) { m.w8(0xe8, 2); m.w8(0xfa, 1); }
      break;
    case 2:
      m.w8(0xd, 1);
      mg.result(mg.idx, true);
      mg.env.playSound(0x673, 1, 0);
      break;
    case 3:
      m.w8(0xd, 1);
      mg.result(mg.idx, false);
      mg.env.playSound(0x662, 1, 0);
      break;
    case 4: m.w8(0xe8, 0); break;
    default: break;
  }
}

/** The checkTouchPoint arm 0xb21f0: a tap (release latch set) maps the PRESS point onto the 3x3 bands. */
/**
 * @param {any} mg
 * @returns {any}
 */
export function touch(mg) {
  const env = mg.env;
  if (!env.touchIsReleaseState()) return;
  const c = mg.centre32();
  const px = env.touch.press.x;
  const py = env.touch.press.y;
  let a;
  if (px < 0) a = 0; else if (px > c.x + 0x20) a = 2; else if (px > c.x - 0x1f) a = 1; else a = 0;
  let b;
  if (py < 0) b = 0; else if (py > c.y + 0x13) b = 2; else if (py > c.y - 0x2c) b = 1; else b = 0;
  moveTile(mg, a, b);
  env.touchInitAll();
}

/** MiniGame_BlockPuzzleRender 0xadaa4. */
/**
 * @param {any} mg
 * @param {any} g
 * @returns {any}
 */
export function render(mg, g) {
  const m = mg.m;
  const c = mg.centre();
  const bg = mg.gbm(8);
  if (bg) g.drawEffectClip(bg, c.x, c.y, bg.w, bg.h, 0, 0, 100, 100, 0, 0xff, 0, 0, 0x12);
  let img = null;
  for (let r8 = 0; r8 < 3; r8 += 1) {
    for (let r5 = 0; r5 < 3; r5 += 1) {
      const v = m.s8(0xe9 + 3 * r8 + r5);
      if (v > 0) img = mg.gbm(v - 1);
      if (img && v > 0) {
        g.drawEffectClip(img, c.x + ROD.blockX[r8], c.y + ROD.blockY[r5], img.w, img.h, 0, 0, 100, 100, 0, 0xff, 0, 0, 9);
      }
    }
  }
  const dg = mg.gbm(9);
  if (!dg) return;
  const moves = m.s8(0xf8);
  if (moves > 9) {
    const tens = s8(Math.trunc(moves / 10));
    g.drawEffectClip(dg, c.x + 0x32, c.y + 0x58, 0x15, dg.h, 0x15 * (tens - 1), 0, 100, 100, 0, 0xff, 4, 0, 9);
    const ones = (moves - 10 * Math.trunc(moves / 10)) & 0xff;
    const sx = ones !== 0 ? 0x15 * (s8(ones) - 1) : 0xbd;
    g.drawEffectClip(dg, c.x + 0x43, c.y + 0x58, 0x15, dg.h, sx, 0, 100, 100, 0, 0xff, 4, 0, 9);
  } else {
    const sx = moves === 0
      && applyRoP4Patch(mg.env?.patchPolicy, 'ROP4-B28', 'block-puzzle.zeroMovesDigit', { moves })
      ? 0xbd
      : 0x15 * (moves - 1);
    g.drawEffectClip(dg, c.x + 0x43, c.y + 0x58, 0x15, dg.h, sx, 0, 100, 100, 0, 0xff, 4, 0, 9);
  }
}
