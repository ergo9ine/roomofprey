// @ts-check
/** RoP2 touch→virtual-key walk — the ONLY pointer surface the native has
 *  (`MiniGame_checkTouchPoint 0x643e8`, slot dispatch table 0x64430..0x64454,
 *  zone test `MainFrame_isPointInZone 0x5ba4c` inclusive on all four edges).
 *
 *  Model (spec-port Steps 11 + 19): every frame with a pending touch, the
 *  native hit-tests the slot's zones IN CODE ORDER, injects AT MOST ONE
 *  virtual key (some Ana rows / all Puzzle cells instead mutate gState), then
 *  clears the touch (`MainFrame_initTouchPoint`). Popups (ctx[+4] unsigned ≤2)
 *  short-circuit: ANY touch → −5 (0x6440c `cmp r3,#2 / bls #0x64550`,
 *  0x64550 `mvn r0,#4 / bl MainFrame_KeyPressed`) — no coordinate test.
 *
 *  Inputs (lx, ly) are LOGICAL 240×400 screen coords (the Ana full-width row
 *  bands 0x648c4 are compared against ABSOLUTE x∈[0, lcdW=240], so absolute
 *  is the only loss-free frame). Zones below are written at their cited
 *  ox/oy-relative offsets; the walk converts using `origin`.
 */
import { KEY, POPUP, MINIGAME_ORIGIN, cloneState, pointInZone } from './contract.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../patches/policy.js';

const DK_X = Object.freeze([-24, 1, 26]);  // @0x8d4cc (e8 ff 01 00 1a 00)
const DK_Y = Object.freeze([-13, 13, 39]); // @0x8d4d4 (f3 ff 0d 00 27 00)

/** @typedef {{ s: import('./contract.js').MiniGameLiveState, key: number | null }} TouchWalkResult */
/** @type {(ox: number, oy: number, x: number, y: number, w: number, h: number) => import('./contract.js').MiniGameZone} */
const z = (ox, oy, x, y, w, h) => ({ x: ox + x, y: oy + y, w, h });

/** Ana (slots 0/1) — MiniGame_checkTouchPoint zone routine 0x64864.
 *  Order: submit strip → row bands → LEFT column → RIGHT column.
 *  - submit (ox−0x20, oy+0x3b, 43×15) → −5            (0x64894)
 *  - rows i=0..3 ABSOLUTE x 0..240, y = oy−0x1c+0x15·i, h=0x15 (0x648c4);
 *    hit on a NOT-selected row writes cursor=i, injects NOTHING, and STOPS
 *    (0x64918 `cmp r0,r2 / bne #0x64afc`, 0x64afc `strb r5,[r1,#1]`);
 *    hit on the already-selected row falls through to the columns.
 *  - LEFT  column (ox−0x19, oy−0x15+0x15·i, 24×15) → −3  (0x64964/0x649dc)
 *  - RIGHT column (ox−0x05, oy−0x15+0x15·i, 24×15) → −4  (0x64a04/0x64a6c)
 *  (settles the slot-01 spec's open 'exact base x': −0x19 / −0x05.)
 * @param {import('./contract.js').MiniGameLiveState} s
 * @param {number} i
 * @param {import('./contract.js').RoP2PatchPolicyArg} policy
 * @returns {TouchWalkResult}
 */
function switchAnaRow(s, i, policy) {
  const n = cloneState(s);
  n.cursor = i;
  n.frameOps = null;
  if ((n.mode & 0xff) <= 1
    && applyRoP2Patch(policy, 'ROP2-B23', 'MiniGame_checkTouchPoint:ana-row-switch-settles-spin', {
      prevCursor: s.cursor, nextCursor: i, mode: n.mode,
    })) {
    n.mode = -1;
  }
  return { s: n, key: null };
}

/**
 * @param {import('./contract.js').MiniGameLiveState} s
 * @param {number} ox
 * @param {number} oy
 * @param {number} lx
 * @param {number} ly
 * @param {import('./contract.js').RoP2PatchPolicyArg} [policy]
 * @returns {TouchWalkResult}
 */
function anaWalk(s, ox, oy, lx, ly, policy = null) {
  if (pointInZone(lx, ly, z(ox, oy, -0x20, 0x3b, 43, 15))) return { s, key: KEY.OK };
  // ORIGINAL-BUG P2-S13-08: MiniGame_checkTouchPoint row hitboxes overlap by 1px and skip the currently-selected row, alternating selection on boundary taps
  for (let i = 0; i < 4; i += 1) {
    const row = { x: 0, y: oy - 0x1c + 0x15 * i, w: 240, h: 0x15 }; // ABSOLUTE x (0x648c4 mov r2,#0 / ldrsh ip,[r7,#0x4c])
    if (!pointInZone(lx, ly, row)) continue;
    const hitExclusive = ly < row.y + row.h;
    if (!hitExclusive && applyRoP2Patch(policy, 'ROP2-B23', 'MiniGame_checkTouchPoint:ana-non-overlapping-row', {
      row: i, ly, cursor: s.cursor,
    })) {
      continue;
    }
    if (s.cursor !== i) return switchAnaRow(s, i, policy);
    if (hitExclusive) break; // already-selected row → stop row scan without falling through; column tests still run
  }
  for (let i = 0; i < 4; i += 1) {
    if (pointInZone(lx, ly, z(ox, oy, -0x19, -0x15 + 0x15 * i, 24, 15))) return { s, key: KEY.LEFT };
    if (pointInZone(lx, ly, z(ox, oy, -0x05, -0x15 + 0x15 * i, 24, 15))) return { s, key: KEY.RIGHT };
  }
  return { s, key: null };
}

/** Digi (slots 2/3) — 0x64564. NINE pad zones only (the 12-zone claim in
 *  spec-minigames/slot-02 is refuted by 0x64630 `cmp r3,#0x9000000 / bne
 *  #0x645b0` — the loop stops at idx 9; 3×3, 24×24 each, 0x645a8 `mov r8,#0x18`):
 *  cell i → (ox−12+DK_X[i%3], oy−12+DK_Y[⌊i/3⌋]) injects 0x31+i.
 *  Then CLR (ox−0xd, oy+0x38, 20×11) → −16 (0x64668; 20×11 == i/IMG_MINI_02
 *  child 4) and OK (ox+0xa, oy+0x36, 25×14) → −5 (0x6469c; 25×14 == child 5).
 * @param {import('./contract.js').MiniGameLiveState} s
 * @param {number} ox
 * @param {number} oy
 * @param {number} lx
 * @param {number} ly
 * @returns {TouchWalkResult}
 */
function digiWalk(s, ox, oy, lx, ly) {
  for (let i = 0; i < 9; i += 1) {
    if (pointInZone(lx, ly, z(ox, oy, -12 + DK_X[i % 3], -12 + DK_Y[(i / 3) | 0], 24, 24))) {
      return { s, key: 0x31 + i };
    }
  }
  if (pointInZone(lx, ly, z(ox, oy, -0xd, 0x38, 20, 11))) return { s, key: KEY.CLR };
  if (pointInZone(lx, ly, z(ox, oy, 0x0a, 0x36, 25, 14))) return { s, key: KEY.OK };
  return { s, key: null };
}

/**
 * Zone index → virtual key (hit handler 0x64aa0): digits first.
 * @param {number} i
 * @returns {number}
 */
function timingZoneKey(i) {
  if (i <= 8) return 0x31 + i;
  if (i === 9) return KEY.STAR;
  if (i === 10) return 0x30;
  return KEY.HASH;
}

/** Timing (slots 4/8) — 0x64458. 12 zones, 3 cols × 4 rows, base
 *  (ox−0x2d, oy−0x43) (0x644d8/0x6447c), x pitch 0x1f=31 (0x6448c), y pitch
 *  0x1d=29 (0x644c4), each 29 WIDE × 27 HIGH (0x64ec `mov ip,#0x1d / mov
 *  lr,#0x1b` → isPointInZone(x,y,w,h)) — matching i/IMG_MINI_04_T's twelve
 *  29×27 children exactly (refutes slot-04 spec's '27×29').
 *  Key map (hit handler 0x64aa0): idx 0..8 → 0x31+idx; 9 → '*' (0x2a);
 *  10 → '0' (0x30, 0x64adc); 11 → '#' (0x23, 0x64534).
 * @param {import('./contract.js').MiniGameLiveState} s
 * @param {number} ox
 * @param {number} oy
 * @param {number} lx
 * @param {number} ly
 * @returns {TouchWalkResult}
 */
function timingWalk(s, ox, oy, lx, ly) {
  for (let i = 0; i < 12; i += 1) {
    const col = i % 3; const row = (i / 3) | 0;
    if (pointInZone(lx, ly, z(ox, oy, -0x2d + 31 * col, -0x43 + 29 * row, 29, 27))) {
      return { s, key: timingZoneKey(i) };
    }
  }
  return { s, key: null };
}

/**
 * Clock (slot 5) — 0x646bc: ANY tap injects −5.
 * @param {import('./contract.js').MiniGameLiveState} s
 * @returns {TouchWalkResult}
 */
function clockWalk(s) {
  return { s, key: KEY.OK };
}

/** Balance (slots 6/9) — 0x647d4. Two 40×24 buttons at y=oy+0x4c
 *  (0x647f8 `add r5,r5,#0x4c`): LEFT x=ox−0x3a → −3 (0x64800/0x64940
 *  `mvn r0,#2`), RIGHT x=ox+0x10 → −4 (0x64830 `add r2,r6,#0x10` / 0x64858
 *  `mvn r0,#3`). The slot-06 spec's right-button base `ox−0x2a` is WRONG —
 *  a tap there must miss.
 * @param {import('./contract.js').MiniGameLiveState} s
 * @param {number} ox
 * @param {number} oy
 * @param {number} lx
 * @param {number} ly
 * @returns {TouchWalkResult}
 */
function balanceWalk(s, ox, oy, lx, ly) {
  if (pointInZone(lx, ly, z(ox, oy, -0x3a, 0x4c, 40, 24))) return { s, key: KEY.LEFT };
  if (pointInZone(lx, ly, z(ox, oy, 0x10, 0x4c, 40, 24))) return { s, key: KEY.RIGHT };
  return { s, key: null };
}

/** Puzzle (slot 7) — 0x646c8. 16 zones 34×34 at (ox−0x44+34·col, oy−0x53+
 *  34·row) (0x646ec/0x64704/0x6472c/0x64740); a hit writes cursor=idx AND
 *  injects −5 (0x64a94 `strb r6,[r3,#0x11] / mvn r0,#4 / bl KeyPressed`).
 *  Exit button below the grid (ox−0x19, oy+0x4e, 50×20) → −16
 *  (0x64780/0x647c8 `mvn r0,#0xf`).
 * @param {import('./contract.js').MiniGameLiveState} s
 * @param {number} ox
 * @param {number} oy
 * @param {number} lx
 * @param {number} ly
 * @param {import('./contract.js').RoP2PatchPolicyArg} [policy]
 * @returns {TouchWalkResult}
 */
function puzzleWalk(s, ox, oy, lx, ly, policy = null) {
  for (let i = 0; i < 16; i += 1) {
    const col = i % 4; const row = (i / 4) | 0;
    const zone = z(ox, oy, -0x44 + 34 * col, -0x53 + 34 * row, 34, 34);
    // ORIGINAL-BUG P2-S14-02: MiniGame_checkTouchPoint @0x64764 uses inclusive pointInZone with 34x34 tiles, selecting preceding tile on grid boundaries
    if (!pointInZone(lx, ly, zone)) continue;
    const hitExclusive = lx < zone.x + zone.w && ly < zone.y + zone.h;
    if (!hitExclusive && applyRoP2Patch(policy, 'ROP2-B23', 'MiniGame_checkTouchPoint:puzzle-exclusive-tile-bounds', {
      tile: i, lx, ly,
    })) {
      continue;
    }
    const n = cloneState(s); n.cursor = i; n.frameOps = null; // the next frame draws the new cursor
    return { s: n, key: KEY.OK };
  }
  if (pointInZone(lx, ly, z(ox, oy, -0x19, 0x4e, 50, 20))) return { s, key: KEY.CLR };
  return { s, key: null };
}

/** @type {Readonly<Record<string, (s: import('./contract.js').MiniGameLiveState, ox: number, oy: number, lx: number, ly: number, policy?: import('./contract.js').RoP2PatchPolicyArg) => TouchWalkResult>>} */
const WALK = Object.freeze({
  Ana: anaWalk, Digi: digiWalk, Timing: timingWalk,
  Clock: clockWalk, Balance: balanceWalk, Puzzle: puzzleWalk,
});

/** Exported zone tables (tests table-drive them; geometry citation lives on
 *  each walk above). */
export const TOUCH_TABLES = Object.freeze({ DK_X, DK_Y });

/**
 * Run one MiniGame_checkTouchPoint pass.
 * @param {import('./contract.js').MiniGameLiveState} state  a live minigame state (popup gate already applied by step)
 * @param {number} lx
 * @param {number} ly  logical 240×400 coords
 * @param {{ ox: number, oy: number } | undefined} [origin] optional {ox,oy}; default MINIGAME_ORIGIN (120,200) — always
 * @param {{ policy?: import('./contract.js').RoP2PatchPolicyArg } | null} [opts]
 * @returns {{ state: import('./contract.js').MiniGameLiveState, key: number | null }} — feed `key` (if non-null) into
 *          stepMiniGame as the frame's ONE virtual key. While any popup is
 *          up, ANY touch returns −5 (0x64550 shortcut, no coord test).
 */
export function applyPointer(state, lx, ly, origin, opts = null) {
  if (state.done) return { state, key: null };
  if (state.popup !== POPUP.PLAY) return { state, key: KEY.OK }; // 0x64550 mvn r0,#4
  const o = origin || MINIGAME_ORIGIN;
  const policy = resolveRoP2PatchPolicy(opts?.policy ?? state._patchPolicy ?? state._policy);
  const r = WALK[state.family](state, o.ox, o.oy, lx, ly, policy);
  return { state: r.s, key: r.key };
}
