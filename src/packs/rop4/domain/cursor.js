// @ts-check
/** GAME-PACK 4 (RoP4) touch cursor model: the stepped point a tap confirms at.
 *
 * Native source (all `libroomofprey4.arm32`; addresses pin every rule; full
 * decode in `.analysis/rop4/spec-content/cursor-model.md`, words pinned by
 * `tests/fixtures/rop4-cursor-model/native-words.json`):
 *
 * THE CURSOR (D2 build): the pack-4 world tap does NOT resolve at the finger.
 * `Cursor` owns a persistent world point (`[cursor+0xc]` X / `[cursor+0xe]`
 * Y, u16 px) and `PressOkKey 0x5f178` hit-tests THAT cell (CheckObject
 * 0x5ea0c takes no point arg). Touch feeds the cursor through the same
 * stepped mover the d-pad uses; a far tap misses natively.
 *
 * ARMS (`GameFrame::Touch_Proc 0x94ca8`):
 * - press (`0x94f90` -> `MoveTouchX 0x6040c` + `MoveTouchY 0x5f7dc`): the
 *   sample RE-BASES the anchor (`[disp+0x16]/[disp+0x18]`) so the press-arm
 *   delta is identically 0 — the press NEVER warps the cursor to the tap
 *   point (the no-warp fact). It only re-scans (MoveX/MoveY tail
 *   `CheckMapEdge 0x5f254` + `CheckObject 0x5ea0c`, 0x5f908/0x5f914).
 * - drag (touch-active byte `[frame+0x98] != 0`, `0x94ff8`/`0x95098`):
 *   each sample applies `delta = touch + anchor - frameOrigin - cursor`
 *   1:1 (no scale, no dead zone) through the MoveX/MoveY clamp window.
 * - release (`MoveTouchXY 0x6030c` 0x95044/0x95080 then `PressOkKey
 *   0x5f178` 0x9504c/0x95088): ONE combined delta step per axis
 *   (independent axes, X-fail still tries Y 0x6036c), THEN the confirm at
 *   the cursor. `MoveTouchXY 0x6030c` never assigns `cursor := tap`
 *   (fixture word `MoveTouchXY release semantics` value 1), so a clean tap
 *   carries zero delta and confirms at the STALE cursor.
 *
 * GATE BANDS (IMMEDIATE -9 gutter 0x6045c/0x5f82c; release FULL inclusive
 * frame, no -9, 0x60348-0x60390 == `TouchCheckInsideGameFrame 0x5e284`):
 * press/drag live in [x0, x0+w-9) / [y0, y0+h-9); a release whose PRESS or
 * RELEASE point fails the full-frame test drops the whole tap
 * (0x94eec/0x95020, cancel path 0x94f00). Sentinels -1 name empty cells
 * (`Touch_InitPressed 0x97d18` / `InitReleased 0x97d40` / `InitDragged
 * 0x97d68`; states `IsPressState 0x97dd4` / `IsReleaseState 0x97dac` /
 * `IsMoveState 0x97dfc`).
 *
 * CLAMPS (touch-mode path, `MoveX 0x5f890`/`MoveY 0x5f558` family):
 * X in [8, bgW-9] (`movlt r5,#8 0x5fa0c`, `sub #9 0x5f8e0`), Y in
 * [8, bgH-9]. bgW/bgH are CONSTANT-RAM (bg struct +6 0x5f8cc — map data,
 * read at runtime). The `sub #0xa 0x5f8ec` second ceiling (bg-10) is the
 * non-touch arm the spec does not model here; named residual, see
 * `.analysis/rop4/spec-content/cursor-build.md`.
 *
 * INIT/RESETS (`Cursor::InitValue 0x5f02c` + `MoveCenter 0x5efb4`):
 * immediates [+2]=9, [+1]=5, [+4]=0x28, [+8]=0x14 with the DEVICE-DERIVED
 * [+6]=frameW-0x28 / [+0xa]=frameH-0x14 re-derived from the LIVE frame size
 * (never baked); gate cells [+0x22]=[+0x1d]=[+0x1c]=100 open (0x5f0a4),
 * [+0x20]=-1, [+0x25]=0; then MoveCenter r1==0: `X = [disp+2]+[disp+0x16]
 * +([disp+0xe]>>1)`, `Y = [disp+4]+[disp+0x18]+([disp+0x10]>>1)`, tail
 * CheckObject. Reset callers (bl-verified): `ChangeLoadRes 0x9696c`,
 * `LoadGameRes 0x96c08` (scene/resource load), op14 script arm `0x8b524`
 * (PC+8: dispatch `addls 0x8ae0c`, base 0x8ae14, case-14 slot),
 * `Camera::ProcMovingCamera`/`ProcCamera`. The op25/op46/op61 transition
 * arms (0x8b214/0x8b0e0/0x8b04c) do NOT touch the cursor.
 *
 * DRAW GATE: `[cursor+0x24]` — `DrawCursor 0x5e7d8` (from `Map::DrawMap
 * 0xaa70c` via `DrawEffect 0x5e6a0`) skips when it is 0 (0x5e7f4). The
 * art/frame select cells (+0x14/+0x15/+0x16/+0x28 + disp +0xb8/+0xb9) are
 * state-driven with NO image-id immediate: this module carries them as
 * runtime bytes and the paint (`src/render/rop4/cursor.js`) resolves them BY
 * NAME against staged records (fail-closed while unstaged).
 *
 * DEVICE-DERIVED, NEVER BAKED: every disp field (origins, sizes, anchor).
 * The session receives `frame`/`bg`/`origin` as live inputs and throws on
 * anything non-integer; no display number exists in this file.
 *
 * Pure state machine: no DOM, no VM import, no images. The session object is
 * mutable by contract (native RAM mirror); the caller owns dispatch.
 */
import { cursorRect4 } from './map-file.js';
import {
  CUR4, createCursorBlock4, cursorInitValue4, cs16, cu8, cw8, cw16, moveTouchX4, moveTouchY4,
  moveTouchXY4, moveCenter4, moveAndCheck4, touchCheckInsideGameFrame4,
} from './cursor-move.js';
import { moveCameraX4, moveCameraY4 } from './camera.js';
import { checkObject4 } from './check-object.js';
import { pressOkKey4 as pressOkKey4Blk, doingOkKey4 as doingOkKey4Blk, procCursor4 as procCursor4Blk } from './cursor-frame.js';

/** Native cell map (offsets, never values). */
export const CURSOR4_LAYOUT = Object.freeze({
  cursorX: 0xc, // [cursor+0xc] u16 world px
  cursorY: 0xe, // [cursor+0xe]
  evtState: 0x20, // [+0x20] latched evt state (-1 miss, 0x5ef98)
  scanGate: 0x22, // [+0x22] == 100 opens the CheckObject scan (0x5ea64)
  drawGate: 0x24, // [+0x24] == 0 skips DrawCursor (0x5e7f4)
  latch: 0x25, // [+0x25] PressOkKey early-return latch (0x5f190)
  styleBit: 0x26, // [+0x26] miss resets 0; parked style bit source
  artMot: 0x14, // art-select cells (state-driven, no image-id immediate)
  artSub: 0x15,
  artFrame: 0x16,
  artSel: 0x28,
  parkStyle: 0x104, // [+0x104] style bit from +0x26
  parkX: 0x106, // [+0x106]/[+0x108] parked cursor XY
  parkY: 0x108,
});

/** Touch-struct cell map (`0x97d18`/`0x97d40`/`0x97d68`, -1 = empty). */
export const CURSOR4_TOUCH_LAYOUT = Object.freeze({
  pressX: 0x3c,
  pressY: 0x40,
  releaseX: 0x44,
  releaseY: 0x48,
  dragX: 0x4c,
  dragY: 0x50,
  dragPrevX: 0x54,
  dragPrevY: 0x58,
});

/** IMMEDIATE constants (baked in the instruction stream, safe to pin). */
export const CURSOR4_IMMEDIATES = Object.freeze({
  clampMin: 8, // movlt r5,#8 0x5fa0c
  gutter: 9, // sub ip,ip,#9 0x6045c/0x5f82c (press/drag band shave)
  gateOpen: 100, // cmp r3,#0x64 0x5ea64; InitValue 0x5f0a4
  initStep: 5, // [+1]=5 0x5f040
  initBand: 9, // [+2]=9 0x5f044
  initInsetX: 0x28, // [+4]=0x28 0x5f054 (and the [+6] subtraction 0x5f068)
  initInsetY: 0x14, // [+8]=0x14 0x5f060 (and the [+0xa] subtraction 0x5f07c)
  empty: -1, // mvn sentinels 0x97d20/0x97d48/0x97d70
  tapSlop: 4, // |press-release| <= 4 on BOTH axes, inclusive: cmp r0,#4 0x97e9c (X) / 0x97ebc (Y)
  missEvt: -1, // 0x5ef98
  triggerOk: 2, // mov r1,#2 0x8a42c
});

/** Addresses cited by the session API (ids, never pixels). */
export const CURSOR4_ADDRS = Object.freeze({
  touchProc: 0x94ca8,
  pressArm: 0x94f90,
  moveTouchX: 0x6040c,
  moveTouchY: 0x5f7dc,
  moveTouchXY: 0x6030c,
  pressOkKey: 0x5f178,
  doingOkKey: 0x5f38c,
  onEventMsgOkKey: 0x8a428,
  checkObject: 0x5ea0c,
  checkMapEdge: 0x5f254,
  insideGameFrame: 0x5e284,
  moveCenter: 0x5efb4,
  initValue: 0x5f02c,
  changeLoadRes: 0x9696c,
  loadGameRes: 0x96c08,
  op14Arm: 0x8b524,
  nonResetArms: Object.freeze({ op25: 0x8b214, op46: 0x8b0e0, op61: 0x8b04c }),
  getCurCanMoveEdge: 0x5e5b8,
  drawCursor: 0x5e7d8,
});

/** Script ops that recenter the cursor (MoveCenter) vs. the transition arms
 *  that do NOT touch it (op25/46/61 — the cursor persists across them). */
export const CURSOR4_RESET_OPS = Object.freeze({
  moveCenter: 14, // 0x8b524 -> onFunction 0x8b538 bl MoveCenter
  nonReset: Object.freeze([25, 46, 61]),
});

/** Camera procs that recenter (`MoveCenter initial cursor` word, resets[]). */
export const CURSOR4_RESET_CAMERA_PROCS = Object.freeze(['ProcMovingCamera', 'ProcCamera']);

/**
 * @param {any} p
 * @param {any} what
 * @returns {any}
 */
function needPoint(p, what) {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) {
    throw new TypeError(`rop4 cursor: ${what} needs finite {x,y} (live touch sample, never baked)`);
  }
  return p;
}

/**
 * @param {any} s
 * @returns {any}
 */
function needSession(s) {
  if (!s || !s.cursor || !s.frame || !s.bg || !s.touch) {
    throw new TypeError('rop4 cursor: session from makeCursor4 required');
  }
  return s;
}

/** Full inclusive frame test ([x0, x0+w] both edges, no gutter):
 *  `TouchCheckInsideGameFrame 0x5e284` / release gates 0x60348-0x60390. */
/**
 * @param {any} p
 * @param {any} frame
 * @returns {any}
 */
export function inFullFrame4(p, frame) {
  needPoint(p, 'point');
  return p.x >= frame.x0 && p.x <= frame.x0 + frame.w
    && p.y >= frame.y0 && p.y <= frame.y0 + frame.h;
}

/** Press/drag band [x0, x0+w-9) / [y0, y0+h-9): the `-9` gutter return-0
 *  gates (`MoveTouchX 0x6045c` / `MoveTouchY 0x5f82c`). */
/**
 * @param {any} p
 * @param {any} frame
 * @returns {any}
 */
export function inPressBand4(p, frame) {
  needPoint(p, 'point');
  return p.x >= frame.x0 && p.x < frame.x0 + frame.w - CURSOR4_IMMEDIATES.gutter
    && p.y >= frame.y0 && p.y < frame.y0 + frame.h - CURSOR4_IMMEDIATES.gutter;
}

/** MoveX/MoveY touch-path window [8, bg-9] (`0x5fa0c` floor, `0x5f8e0`
 *  ceiling; bgW/bgH CONSTANT-RAM passed by the caller, never baked). */
/**
 * @param {any} v
 * @param {any} bg
 * @returns {any}
 */
export function clampCursor4(v, bg) {
  const hi = bg - CURSOR4_IMMEDIATES.gutter;
  return Math.min(hi, Math.max(CURSOR4_IMMEDIATES.clampMin, v));
}

/** One 1:1 delta step on one axis through the clamp window. */
/**
 * @param {any} cursorPos
 * @param {any} delta
 * @param {any} bg
 * @returns {any}
 */
export function stepCursorAxis4(cursorPos, delta, bg) {
  return clampCursor4(cursorPos + delta, bg);
}

/** [p4-H3] D-pad step (`MoveAndCheck 0x5feac`, r1 = direction 0..3 =
 *  +X / -Y / +Y / -X per `input4.js`; ±`initStep` 5 px per poll
 *  (`[+1]=5 0x5f040`) through the same [8, bg-9] touch clamp as the touch
 *  arms — `MoveX 0x5f890` / `MoveY 0x5f558`, floor `movlt r5,#8 0x5fa0c`,
 *  ceiling `sub #9 0x5f8e0`). The CheckMapEdge 0x5f254 + CheckObject
 *  0x5ea0c rescan tail is the CALLER's (the host confirms through the same
 *  `cursorTapAt` seam a release uses). Pure: one step, both axes clamped. */
/**
 * @param {any} session
 * @param {any} dir
 * @returns {any}
 */
export function stepCursorDir4(session, dir) {
  needSession(session);
  if (!Number.isInteger(dir) || dir < 0 || dir > 3) {
    throw new RangeError(`rop4 cursor: MoveAndCheck direction ${String(dir)} outside 0..3 (+X/-Y/+Y/-X 0x5feac)`);
  }
  if (session.world) return worldStep4(session, dir);
  const step = session.box.step;
  const before = { x: session.cursor.x, y: session.cursor.y };
  if (dir === 0) session.cursor.x = clampCursor4(session.cursor.x + step, session.bg.w);
  else if (dir === 1) session.cursor.y = clampCursor4(session.cursor.y - step, session.bg.h);
  else if (dir === 2) session.cursor.y = clampCursor4(session.cursor.y + step, session.bg.h);
  else session.cursor.x = clampCursor4(session.cursor.x - step, session.bg.w);
  return Object.freeze({
    kind: 'moved',
    dir,
    step,
    moved: session.cursor.x !== before.x || session.cursor.y !== before.y,
    cursor: Object.freeze({ x: session.cursor.x, y: session.cursor.y }),
  });
}

/** MoveCenter 0x5efb4 r1==0 arm: disp-derived centre from LIVE halves only
 *  (`X = [disp+2]+[disp+0x16]+([disp+0xe]>>1)`, Y mirror). */
/**
 * @param {any} session
 * @returns {any}
 */
export function cursorCenter4(session) {
  needSession(session);
  return {
    x: session.origin.x + session.anchor.x + (session.frame.w >> 1),
    y: session.origin.y + session.anchor.y + (session.frame.h >> 1),
  };
}

/**
 * Create the per-session cursor state. `frame` (live `[disp+0xa/+0xc/+0xe/
 * +0x10]` halves), `origin` (live `[disp+2]/[disp+4]`, defaults to the frame
 * origin) and `bg` (map data, CONSTANT-RAM) are RUNTIME inputs — the caller
 * reads them from the host display / decoded map every scene; nothing here
 * bakes a device number. The initial cursor is the MoveCenter disp centre.
 */
/**
 * @param {any} arg0
 * @returns {any}
 */
export function makeCursor4({ frame, bg, origin = null, world = null } = {}) {
  if (world) return makeWorldCursor4({ world, frame, bg });
  if (!frame
    || !Number.isInteger(frame.x0) || !Number.isInteger(frame.y0)
    || !Number.isInteger(frame.w) || !Number.isInteger(frame.h)
    || frame.w < CURSOR4_IMMEDIATES.gutter || frame.h < CURSOR4_IMMEDIATES.gutter) {
    throw new TypeError('rop4 cursor: live frame {x0,y0,w,h} required (disp = [glob+0x98], device-derived, read live — never baked)');
  }
  if (!bg || !Number.isInteger(bg.w) || !Number.isInteger(bg.h)
    || bg.w <= CURSOR4_IMMEDIATES.clampMin + CURSOR4_IMMEDIATES.gutter
    || bg.h <= CURSOR4_IMMEDIATES.clampMin + CURSOR4_IMMEDIATES.gutter) {
    throw new TypeError('rop4 cursor: bg {w,h} from map data required (CONSTANT-RAM, bg struct +6 0x5f8cc)');
  }
  const o = origin ?? { x: frame.x0, y: frame.y0 };
  if (!Number.isInteger(o.x) || !Number.isInteger(o.y)) {
    throw new TypeError('rop4 cursor: display origin {[disp+2],[disp+4]} must be live integers');
  }
  /** @type {any} */
  const session = {
    frame: Object.freeze({ ...frame }),
    origin: Object.freeze({ x: o.x, y: o.y }),
    bg: Object.freeze({ w: bg.w, h: bg.h }),
    anchor: { x: 0, y: 0 }, // [disp+0x16]/[+0x18]: runtime press-based rest (UNKNOWN rest value, never baked)
    touch: {
      pressX: CURSOR4_IMMEDIATES.empty, pressY: CURSOR4_IMMEDIATES.empty,
      releaseX: CURSOR4_IMMEDIATES.empty, releaseY: CURSOR4_IMMEDIATES.empty,
      dragX: CURSOR4_IMMEDIATES.empty, dragY: CURSOR4_IMMEDIATES.empty,
      dragPrevX: CURSOR4_IMMEDIATES.empty, dragPrevY: CURSOR4_IMMEDIATES.empty,
    },
    latched: false, // [+0x25]=0 at InitValue
    drawGate: 1, // [+0x24]: draw unless a script state zeroes it (0x5e7f4)
    scanGate: CURSOR4_IMMEDIATES.gateOpen, // [+0x22]=100 open (0x5f0a4)
    evtState: CURSOR4_IMMEDIATES.missEvt, // [+0x20]=-1 (0x5f02c init)
    styleBit: 0, // [+0x26]
    parked: null, // [+0x104]/[+0x106]/[+0x108]
    edgeHeld: false, // GetCurCanMoveEdge 0x5e5b8 != 0 (host feeds)
    art: { s14: 0, s15: 0, s16: 0, s28: 0 }, // DrawCursor select cells (runtime state bytes)
    box: { step: 5, band: 9, insetX: 0x28, insetY: 0x14 }, // InitValue [+1]/[+2]/[+4]/[+8]
    cursor: { x: 0, y: 0 },
  };
  const center = cursorCenter4(session);
  session.cursor = center;
  session.box.right = frame.w - CURSOR4_IMMEDIATES.initInsetX; // [+6]=frameW-0x28 LIVE-derived
  session.box.bottom = frame.h - CURSOR4_IMMEDIATES.initInsetY; // [+0xa]=frameH-0x14 LIVE-derived
  return session;
}

/**
 * Press arm (`0x94f90` -> `MoveTouchX 0x6040c` / `MoveTouchY 0x5f7dc`):
 * gate on the -9 band, re-base the anchor so the press-arm delta is
 * identically 0 (the NO-WARP fact — the cursor does not move to the finger),
 * write the press cells. Returns 'tracked' or a named drop.
 */
/**
 * @param {any} session
 * @param {any} p
 * @returns {any}
 */
export function pressCursor4(session, p) {
  needSession(session);
  needPoint(p, 'press sample');
  if (session.world) return worldPress4(session, p);
  if (!inPressBand4(p, session.frame)) {
    return Object.freeze({ kind: 'dropped', why: 'outside-press-band' }); // 0x6045c/0x5f82c, cancel 0x94f00
  }
  session.anchor.x = session.cursor.x + session.frame.x0 - p.x;
  session.anchor.y = session.cursor.y + session.frame.y0 - p.y;
  session.touch.pressX = p.x;
  session.touch.pressY = p.y;
  session.touch.dragX = p.x;
  session.touch.dragY = p.y;
  session.touch.dragPrevX = p.x;
  session.touch.dragPrevY = p.y;
  session.touch.releaseX = CURSOR4_IMMEDIATES.empty;
  session.touch.releaseY = CURSOR4_IMMEDIATES.empty;
  return Object.freeze({ kind: 'tracked' });
}

/**
 * Drag sample (touch-active arm, `0x94ff8`/`0x95098` -> same MoveTouchX/Y
 * pair on the drag cells): 1:1 delta `touch + anchor - frameOrigin - cursor`
 * per axis through the [8, bg-9] clamp (edge re-anchor CheckMapEdge 0x5f254
 * is the native tail; the window + no-warp facts are what D2 needs).
 */
/**
 * @param {any} session
 * @param {any} p
 * @returns {any}
 */
export function dragCursor4(session, p) {
  needSession(session);
  needPoint(p, 'drag sample');
  if (session.world) return worldDrag4(session, p);
  if (!inPressBand4(p, session.frame)) {
    return Object.freeze({ kind: 'dropped', why: 'outside-press-band' });
  }
  const dx = p.x + session.anchor.x - session.frame.x0 - session.cursor.x;
  const dy = p.y + session.anchor.y - session.frame.y0 - session.cursor.y;
  session.cursor.x = stepCursorAxis4(session.cursor.x, dx, session.bg.w);
  session.cursor.y = stepCursorAxis4(session.cursor.y, dy, session.bg.h);
  session.touch.dragPrevX = session.touch.dragX;
  session.touch.dragPrevY = session.touch.dragY;
  session.touch.dragX = p.x;
  session.touch.dragY = p.y;
  return Object.freeze({ kind: 'tracked', delta: Object.freeze({ x: dx, y: dy }) });
}

/**
 * Release step ONLY (`MoveTouchXY 0x6030c`): full inclusive-frame gate on
 * BOTH the stored press point and the release point (drop 0x94eec/0x95020;
 * a sentinel press means no gesture — dropped), then ONE combined 1:1 delta
 * step per axis through the clamp. It NEVER assigns `cursor := tap`: a clean
 * tap carries zero delta and the cursor stays. Commits the release cells
 * (press/drag cleared to -1 sentinels, gesture over).
 */
/**
 * @param {any} session
 * @param {any} p
 * @returns {any}
 */
export function releaseCursor4(session, p) {
  needSession(session);
  needPoint(p, 'release point');
  if (session.world) return worldRelease4(session, p);
  const E = CURSOR4_IMMEDIATES.empty;
  if (session.touch.pressX === E || session.touch.pressY === E) {
    return Object.freeze({ kind: 'dropped', why: 'no-press-gesture' }); // 0x97dd4 gate before the arms
  }
  const pressPt = { x: session.touch.pressX, y: session.touch.pressY };
  if (!inFullFrame4(pressPt, session.frame) || !inFullFrame4(p, session.frame)) {
    return Object.freeze({ kind: 'dropped', why: 'outside-frame' }); // 0x94eec/0x95020
  }
  const dx = p.x + session.anchor.x - session.frame.x0 - session.cursor.x;
  const dy = p.y + session.anchor.y - session.frame.y0 - session.cursor.y;
  session.cursor.x = stepCursorAxis4(session.cursor.x, dx, session.bg.w);
  session.cursor.y = stepCursorAxis4(session.cursor.y, dy, session.bg.h);
  session.touch.releaseX = p.x;
  session.touch.releaseY = p.y;
  session.touch.pressX = E;
  session.touch.pressY = E;
  session.touch.dragX = E;
  session.touch.dragY = E;
  session.touch.dragPrevX = E;
  session.touch.dragPrevY = E;
  return Object.freeze({ kind: 'moved', delta: Object.freeze({ x: dx, y: dy }) });
}

/**
 * `PressOkKey 0x5f178` over an already-computed cursor-cell scan: the
 * `+0x25` latch early-returns (0x5f190, no scan, no park, no dispatch);
 * otherwise latch `+0x25 := 1`, and on a HIT park the cursor to
 * `+0x106/+0x108` (style bit from `+0x26`) with the evtIdx into `+0x20`;
 * on a MISS park nothing and latch the miss state (`+0x26 := 0`, `+0x20 :=
 * -1`, 0x5ef98). `scan` is the caller's `tapPlacement` at the CURSOR
 * (CheckObject 0x5ea0c reads the cursor cells only — the slop and phase
 * order ride `cursorRect4`/`CHECK_PHASES_ROP4`).
 */
/**
 * @param {any} session
 * @param {any} scan
 * @param {any} evtIdx
 * @returns {any}
 */
export function pressOkKey4(session, scan, evtIdx = null) {
  needSession(session);
  if (session.latched) {
    return Object.freeze({ kind: 'confirm', repeat: true, hit: null });
  }
  session.latched = true; // [cursor+0x25] := 1 0x5f1e8
  if (scan) {
    session.evtState = Number.isInteger(evtIdx) ? evtIdx : CURSOR4_IMMEDIATES.missEvt;
    session.parked = Object.freeze({
      style: session.styleBit & 1, // [+0x104] from +0x26
      x: session.cursor.x, // [+0x106]
      y: session.cursor.y, // [+0x108]
    });
    return Object.freeze({ kind: 'confirm', repeat: false, hit: scan, latched: false });
  }
  session.styleBit = 0; // 0x5ef98
  session.evtState = CURSOR4_IMMEDIATES.missEvt; // [cursor+0x20] = -1
  return Object.freeze({ kind: 'confirm', repeat: false, hit: null, latched: false });
}

/**
 * `DoingOkKey 0x5f38c` (edge-first): a held map edge (`GetCurCanMoveEdge
 * 0x5e5b8` nonzero) clears the latch and fires NO event (0x5f358);
 * otherwise the latched `+0x20` low byte dispatches `OnEventMsgOkKey
 * 0x8a428` with TRIGGER 2 (`mov r1,#2 0x8a42c`) — `evtState == -1` (a miss
 * latch) is the silent no-op (`getToken` bound, `DoEvent 0xa0010` returns
 * 0). The caller owns the dispatch side effect.
 */
/**
 * @param {any} session
 * @param {any} arg1
 * @returns {any}
 */
export function doingOkKey4(session, { dispatch = null } = {}) {
  needSession(session);
  if (session.edgeHeld) {
    session.latched = false; // 0x5f358 unlatch, no event
    return Object.freeze({ kind: 'edge', dispatched: false, trigger: CURSOR4_IMMEDIATES.triggerOk });
  }
  if (!session.latched) return Object.freeze({ kind: 'idle', dispatched: false, trigger: CURSOR4_IMMEDIATES.triggerOk });
  if (session.evtState < 0) {
    return Object.freeze({ kind: 'silent', dispatched: false, trigger: CURSOR4_IMMEDIATES.triggerOk });
  }
  const evtIdx = session.evtState;
  if (typeof dispatch === 'function') dispatch(CURSOR4_IMMEDIATES.triggerOk, evtIdx);
  return Object.freeze({ kind: 'dispatched', dispatched: true, evtIdx, trigger: CURSOR4_IMMEDIATES.triggerOk });
}

/** Host-side unlatch after the dispatched event has been consumed. */
/**
 * @param {any} session
 * @returns {any}
 */
export function unlatchCursor4(session) {
  needSession(session);
  session.latched = false;
  session.evtState = CURSOR4_IMMEDIATES.missEvt;
  return session;
}

/** Host-side draw gate + art select (state-driven writes; the paint module
 *  resolves the art cells BY NAME — never a baked image id). */
/**
 * @param {any} session
 * @param {any} arg1
 * @returns {any}
 */
export function setCursorArt4(session, { drawGate, s14, s15, s16, s28 } = {}) {
  needSession(session);
  if (Number.isInteger(drawGate)) session.drawGate = drawGate;
  if (Number.isInteger(s14)) session.art.s14 = s14;
  if (Number.isInteger(s15)) session.art.s15 = s15;
  if (Number.isInteger(s16)) session.art.s16 = s16;
  if (Number.isInteger(s28)) session.art.s28 = s28;
  return session;
}

/**
 * `InitValue 0x5f02c` + `MoveCenter 0x5efb4` recenter: immediates re-pinned,
 * the DEVICE-DERIVED [+6]/[+0xa] re-derived from the LIVE frame size, gates
 * open (100), `[+0x20]=-1`, `[+0x25]=0`, cursor := disp centre (anchor kept —
 * it is a runtime disp cell). Tail CheckObject is the caller's rescan.
 */
/**
 * @param {any} session
 * @param {any} flag
 * @returns {any}
 */
export function resetCursor4(session, flag = 0) {
  needSession(session);
  if (session.world) return worldReset4(session, flag);
  session.scanGate = CURSOR4_IMMEDIATES.gateOpen; // [+0x22]=[+0x1d]=[+0x1c]=100
  session.evtState = CURSOR4_IMMEDIATES.missEvt; // [+0x20]=-1
  session.latched = false; // [+0x25]=0
  session.box.step = CURSOR4_IMMEDIATES.initStep;
  session.box.band = CURSOR4_IMMEDIATES.initBand;
  session.box.insetX = CURSOR4_IMMEDIATES.initInsetX;
  session.box.insetY = CURSOR4_IMMEDIATES.initInsetY;
  session.box.right = session.frame.w - CURSOR4_IMMEDIATES.initInsetX; // [+6] LIVE
  session.box.bottom = session.frame.h - CURSOR4_IMMEDIATES.initInsetY; // [+0xa] LIVE
  session.cursor = cursorCenter4(session);
  return session;
}

/** Scene/resource-load recenter (`ChangeLoadRes 0x9696c`/`LoadGameRes 0x96c08`). */
/**
 * @param {any} session
 * @returns {any}
 */
export function resetCursorForSceneLoad4(session) {
  if (session.world) return worldInit4(session); // Cursor::InitValue 0x5f02c
  return resetCursor4(session);
}

/** op14 (`0x8b524` -> MoveCenter) resets; op25/46/61 arms do NOT — the
 *  cursor persists across script transitions (returns false, state intact). */
/**
 * @param {any} session
 * @param {any} opcode
 * @param {any} flag
 * @returns {any}
 */
export function resetCursorForOp4(session, opcode, flag = 0) {
  needSession(session);
  if (opcode === CURSOR4_RESET_OPS.moveCenter) {
    resetCursor4(session, flag);
    return true;
  }
  return false;
}

/** Camera recenters (`Camera::ProcMovingCamera`/`ProcCamera`); any other
 *  proc name leaves the cursor alone. */
/**
 * @param {any} session
 * @param {any} proc
 * @param {any} flag
 * @returns {any}
 */
export function resetCursorForCamera4(session, proc, flag = 0) {
  needSession(session);
  if (CURSOR4_RESET_CAMERA_PROCS.includes(proc)) {
    resetCursor4(session, flag);
    return true;
  }
  return false;
}

/** The hit-test rect the confirm (and the paint) use at the current cursor. */
/**
 * @param {any} session
 * @returns {any}
 */
export function cursorCell4(session) {
  needSession(session);
  return cursorRect4(session.cursor.x, session.cursor.y);
}

/* ------------------------------------------------------------------------
 * WORLD cursor (the shipped Cursor:: semantics).
 *
 * `makeCursor4({ world })` builds a session whose cells live in the native
 * 0x120-byte cursor block (cursormove4.js, replayed against the ARM code by
 * tests/rop4-parity-world.test.js). The touch arms are `GameFrame::Touch_Proc
 * 0x94ca8` (in-game arm, `[cGVar+8] && [cGVar+9]`):
 *  - press  0x94f90: inside the room view -> MoveTouchX/MoveTouchY (the
 *    cursor WARPS to the finger: delta = x - viewX + curX - cursor.x through
 *    MoveX/MoveY(delta, 1));
 *  - drag   0x94fe0 (BaseFrame::Touch_Dragged 0x48f80 arms `_cVar+0x5c`):
 *    MoveTouchX(drag) / MoveTouchY(drag), then Camera::MoveCameraX/Y(drag -
 *    previous) pans the room, and the flag clears 0x95004;
 *  - release 0x95054: the tap gate first (|press-release| <= 4 both axes,
 *    `Touch_IsInGameSelectable 0x97e78` 0x94d78 — a drag cancels silently),
 *    then inside the room view -> MoveTouchXY(release) then PressOkKey
 *    (the caller's confirm).
 * `world` = { camera(): fx, map(): { imgW, imgH }, canMoveMap?(dir),
 *             screen?: { w, h }, appTime?() }. The camera cells are LIVE.
 */
/**
 * @param {any} arg0
 * @returns {any}
 */
function makeWorldCursor4({ world, frame = null, bg = null }) {
  if (!world || typeof world.camera !== 'function' || typeof world.map !== 'function') {
    throw new TypeError('rop4 cursor: world needs camera() and map() accessors (live cells, never baked)');
  }
  const blk = createCursorBlock4();
  const cvar = { jump: 0, hold: 0 };
  const E = CURSOR4_IMMEDIATES.empty;
  const env = {
    /**
     * @param {any} d
     * @returns {any}
     */
    canMoveMap: (d) => (typeof world.canMoveMap === 'function' ? (world.canMoveMap(d) ? 1 : 0) : 0),
    appTime: typeof world.appTime === 'function' ? world.appTime : () => Date.now() >>> 0,
    // Cursor::CheckObject 0x5ea0c after every move (the hit scan; checkobject4.js)
    checkObject: () => {
      if (typeof world.checkCtx !== 'function') return;
      const ctx = world.checkCtx();
      if (ctx) session.lastCheck = checkObject4(blk, ctx);
    },
    screen: world.screen ?? { w: 400, h: 240 },
    cvar,
  };
  /** @type {any} */
  const session = {
    world, blk, env, cvar,
    frame: Object.freeze({ ...(frame ?? { x0: 0, y0: 0, w: 360, h: 240 }) }),
    origin: Object.freeze({ x: 0, y: 0 }),
    bg: Object.freeze(bg ? { w: bg.w, h: bg.h } : { w: world.map().imgW, h: world.map().imgH }),
    anchor: { x: 0, y: 0 },
    touch: {
      pressX: E, pressY: E, releaseX: E, releaseY: E, dragX: E, dragY: E, dragPrevX: E, dragPrevY: E,
    },
    parked: null,
    lastCheck: null,
    box: { step: 5, band: 9, insetX: 0x28, insetY: 0x14 },
  };
  /**
   * @param {any} name
   * @param {any} off
   * @returns {any}
   */
  const cell8 = (name, off) => Object.defineProperty(session, name, {
    get: () => cu8(blk, off), set: (v) => cw8(blk, off, v | 0), enumerable: true,
  });
  cell8('scanGate', CUR4.gate);
  cell8('drawGate', CUR4.draw);
  cell8('styleBit', CUR4.style);
  Object.defineProperty(session, 'latched', {
    get: () => cu8(blk, CUR4.latch) !== 0, set: (v) => cw8(blk, CUR4.latch, v ? 1 : 0), enumerable: true,
  });
  Object.defineProperty(session, 'evtState', {
    get: () => cs16(blk, CUR4.evt), set: (v) => cw16(blk, CUR4.evt, v | 0), enumerable: true,
  });
  Object.defineProperty(session, 'edgeHeld', { // GetCurCanMoveEdge 0x5e5b8
    get: () => cu8(blk, CUR4.gate) !== 0x64, enumerable: true,
  });
  session.cursor = Object.defineProperties({}, {
    x: { get: () => cs16(blk, CUR4.x), set: (v) => cw16(blk, CUR4.x, v | 0), enumerable: true },
    y: { get: () => cs16(blk, CUR4.y), set: (v) => cw16(blk, CUR4.y, v | 0), enumerable: true },
  });
  session.art = Object.defineProperties({}, {
    s14: { get: () => cu8(blk, CUR4.type), set: (v) => cw8(blk, CUR4.type, v | 0), enumerable: true },
    s15: { get: () => cu8(blk, CUR4.mot), set: (v) => cw8(blk, CUR4.mot, v | 0), enumerable: true },
    s16: { get: () => cu8(blk, CUR4.motB), set: (v) => cw8(blk, CUR4.motB, v | 0), enumerable: true },
    s28: { get: () => cu8(blk, CUR4.art28), set: (v) => cw8(blk, CUR4.art28, v | 0), enumerable: true },
  });
  worldInit4(session);
  return session;
}

/**
 * @param {any} session
 * @returns {any}
 */
function worldCells(session) {
  return { c: session.blk, fx: session.world.camera(), map: session.world.map(), env: session.env };
}

/** Cursor::InitValue 0x5f02c (scene-load reset). */
/**
 * @param {any} session
 * @returns {any}
 */
function worldInit4(session) {
  const { c, fx, env } = worldCells(session);
  cursorInitValue4(c, fx, env);
  session.bg = Object.freeze({ w: session.world.map().imgW, h: session.world.map().imgH });
  session.frame = Object.freeze({ x0: fx.viewX, y0: fx.viewY, w: fx.viewW, h: fx.viewH });
  return session;
}

/** Cursor::MoveCenter(bool) 0x5efb4 (op14 / camera recenter). */
/**
 * @param {any} session
 * @param {any} flag
 * @returns {any}
 */
function worldReset4(session, flag) {
  const { c, fx, env } = worldCells(session);
  moveCenter4(c, fx, env, flag ? 1 : 0);
  return session;
}

/**
 * @param {any} session
 * @returns {any}
 */
function worldClearTouch(session) {
  const E = CURSOR4_IMMEDIATES.empty;
  const t = session.touch;
  t.pressX = E; t.pressY = E; t.dragX = E; t.dragY = E; t.dragPrevX = E; t.dragPrevY = E;
}

/**
 * @param {any} session
 * @param {any} p
 * @returns {any}
 */
function worldPress4(session, p) {
  const { c, fx, map, env } = worldCells(session);
  const t = session.touch;
  t.pressX = p.x; t.pressY = p.y;
  t.dragX = CURSOR4_IMMEDIATES.empty; t.dragY = CURSOR4_IMMEDIATES.empty;
  t.dragPrevX = CURSOR4_IMMEDIATES.empty; t.dragPrevY = CURSOR4_IMMEDIATES.empty;
  t.releaseX = CURSOR4_IMMEDIATES.empty; t.releaseY = CURSOR4_IMMEDIATES.empty;
  if (!touchCheckInsideGameFrame4(fx, p.x, p.y)) { // 0x94fb8
    return Object.freeze({ kind: 'dropped', why: 'outside-press-band' });
  }
  moveTouchX4(c, fx, map, env, p.x); // 0x94fcc
  moveTouchY4(c, fx, map, env, p.y); // 0x94fd8
  return Object.freeze({ kind: 'tracked' });
}

/**
 * @param {any} session
 * @param {any} p
 * @returns {any}
 */
function worldDrag4(session, p) {
  const { c, fx, map, env } = worldCells(session);
  const t = session.touch;
  const E = CURSOR4_IMMEDIATES.empty;
  // BaseFrame::Touch_Dragged 0x48f80 (in-game arm): the previous sample is the
  // last drag point, or the press point for the first sample.
  if (t.dragPrevX !== E || t.dragPrevY !== E) { t.dragPrevX = t.dragX; t.dragPrevY = t.dragY; }
  else { t.dragPrevX = t.pressX; t.dragPrevY = t.pressY; }
  t.dragX = p.x; t.dragY = p.y;
  // Touch_Proc 0x94fe0: the drag step, then the flag clears 0x95004.
  if (!moveTouchX4(c, fx, map, env, t.dragX)) return Object.freeze({ kind: 'dropped', why: 'outside-press-band' });
  if (!moveTouchY4(c, fx, map, env, t.dragY)) return Object.freeze({ kind: 'dropped', why: 'outside-press-band' });
  const dx = t.dragX - t.dragPrevX;
  const dy = t.dragY - t.dragPrevY;
  moveCameraX4(fx, dx); // 0x950bc
  moveCameraY4(fx, dy); // 0x950d8
  return Object.freeze({ kind: 'tracked', delta: Object.freeze({ x: dx, y: dy }) });
}

/**
 * @param {any} session
 * @param {any} p
 * @returns {any}
 */
function worldRelease4(session, p) {
  const { c, fx, map, env } = worldCells(session);
  const t = session.touch;
  const E = CURSOR4_IMMEDIATES.empty;
  if (t.pressX === E || t.pressY === E) {
    return Object.freeze({ kind: 'dropped', why: 'no-press-gesture' }); // 0x97dd4 gate before the arms
  }
  // `Touch_IsInGameSelectable 0x97e78` (world arm B 0x94d78, BEFORE the
  // frame gate 0x95068): a tap needs |press-release| <= 4 on BOTH axes
  // (signed, inclusive). A drag is a silent cancel — InitTouchAll, never
  // MoveTouchXY/PressOkKey (0x94d84).
  const dx = t.pressX - p.x;
  const dy = t.pressY - p.y;
  const slop = CURSOR4_IMMEDIATES.tapSlop;
  if (Math.abs(dx) > slop || Math.abs(dy) > slop) {
    worldClearTouch(session);
    return Object.freeze({ kind: 'dropped', why: 'release-too-far' });
  }
  worldClearTouch(session); // Touch_InitTouchAll 0x94d84
  if (!touchCheckInsideGameFrame4(fx, p.x, p.y)) { // 0x95068
    return Object.freeze({ kind: 'dropped', why: 'outside-frame' });
  }
  moveTouchXY4(c, fx, map, env, p.x, p.y); // 0x95080
  t.releaseX = p.x; t.releaseY = p.y;
  return Object.freeze({ kind: 'moved' });
}

/** D-pad / keyboard step: `MoveAndCheck 0x5feac` has NO native caller in the
 *  shipped build (the key handler only reads the cursor motion), so the host
 *  key step is an adaptation that runs the same routine. `dir` is the legacy
 *  0..3 = +X / -Y / +Y / -X code, mapped to the native 3 / 0 / 1 / 2. */
/**
 * @param {any} session
 * @param {any} dir
 * @returns {any}
 */
function worldStep4(session, dir) {
  const { c, fx, map, env } = worldCells(session);
  const before = { x: session.cursor.x, y: session.cursor.y };
  moveAndCheck4(c, fx, map, env, [3, 0, 1, 2][dir]);
  return Object.freeze({
    kind: 'moved',
    dir,
    step: 5,
    moved: session.cursor.x !== before.x || session.cursor.y !== before.y,
    cursor: Object.freeze({ x: session.cursor.x, y: session.cursor.y }),
  });
}

/** `Cursor::PressOkKey 0x5f178` + (cursor types 0 / 1) `DoingOkKey 0x5f38c` over the world cursor cells - the block routines
 *  of cursorframe4.js (ARM-verified): the latch gate, a fresh CheckObject, `SetCursorMot(0x64, 1, 0)`, latch := 1 and (cursor type
 *  <= 1) the park cells (the tap ripple starts: `[+0xfc] := 0`); then, in the SAME `GameFrame::Process` (`ProcCursor 0x5f418`),
 *  the edge arm (`[+0x22] != 0x64`: OnMsgMoveEdge, no event) or the latched event `[+0x20]` (event id = its low byte, -1 =
 *  silent) and `SetCursorMot(0x64, 0, 0)` + latch := 0. The FOOT cursor (type 2, the armed-edge arrow) does NOT dispatch here: ProcCursor waits for its
 *  press animation to reach the last frame (`procCursorFrame4` per frame). `gd+0x192d` (the OK counter) is the host's.
 *  Returns { repeat, scan, edge, evtIdx, pending }. */
/**
 * @param {any} session
 * @returns {any}
 */
export function worldPressConfirm4(session) {
  const { c, env } = worldCells(session);
  if (cu8(c, CUR4.latch) !== 0) return { repeat: true, scan: null, edge: false, evtIdx: null };
  const out = { evt: null, dir: null };
  const fenv = frameEnv(session, out);
  pressOkKey4Blk(c, fenv); // 0x5f178 (CheckObject through env.checkObject)
  const scan = session.lastCheck;
  if (cu8(c, CUR4.type) === 2) return { repeat: false, scan, edge: false, evtIdx: null, pending: true };
  doingOkKey4Blk(c, fenv); // ProcCursor 0x5f418 -> 0x5f38c, one Process later (the same host step)
  if (out.dir !== null) return { repeat: false, scan, edge: true, dir: out.dir, evtIdx: null };
  void env;
  return { repeat: false, scan, edge: false, evtIdx: out.evt };
}

/** `Cursor::ProcCursor 0x5f418` for one frame (the foot cursor's wait): returns { edge, dir } | { evtIdx } | null. */
/**
 * @param {any} session
 * @param {any} maxFrame
 * @returns {any}
 */
export function procCursorFrame4(session, maxFrame) {
  const { c } = worldCells(session);
  const out = { evt: null, dir: null };
  procCursor4Blk(c, { ...frameEnv(session, out), maxFrame });
  if (out.dir !== null) return { edge: true, dir: out.dir, scan: session.lastCheck };
  if (out.evt !== null) return { edge: false, evtIdx: out.evt, scan: session.lastCheck };
  return null;
}

/**
 * @param {any} session
 * @param {any} out
 * @returns {any}
 */
function frameEnv(session, out) {
  const { env } = worldCells(session);
  return {
    checkObject: () => env.checkObject(),
    okCounter: { get: () => 0, set: () => {} }, // gd+0x192d / SetMissionSwitch(9): counted by the host (bumpCounter4)
    mission: () => {},
    maxFrame: () => 0,
    /**
     * @param {any} id
     * @returns {any}
     */
    onOkKey: (id) => { out.evt = id; },
    /**
     * @param {any} d
     * @returns {any}
     */
    onMoveEdge: (d) => { out.dir = d; },
  };
}
