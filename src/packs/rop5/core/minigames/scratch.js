/**
 * RoP5 (Gray City) SCRATCH minigame — the form-38 controller the player
 * plays for op242 (`cMiniGame_Scratch::Run` @0x168a24), derived from the
 * native bytes this session, never from invented thresholds (the retired
 * fabricated 0.7-coverage guess stays retired, MG-04).
 *
 * Native truth (guest THUMB addresses):
 *  - install: op242 `cmp r6,#0xf2` @0x1135f8 -> Run @0x168a24
 *    (`movs r1,#0x26` form 38 @0x168a38 + tail `SetScratchParam`).
 *    Operands (u32@8, i16@12, i16@14) = (SET_29 row, success script,
 *    cancel script); shipped launchers 27081 (0,11,12), 85099 (0,97,98),
 *    121156 (1,157,158).
 *  - `SetScratchParam` @0x167ef0: [0xc0]=success, [0xc4]=cancel; the
 *    SET_29 row (stride 0x18) gives s16@0 = cover image id -> [0xa8],
 *    s16@2 = fore count -> [0xb8], fore i position pair s16 @+4+4i/+6+4i;
 *    the tail is `__ChangeState(4)` @0x1680ca.
 *  - `__ChangeState` @0x167df4 ([0xbc] state, same-state is a no-op):
 *    0 show input ctrl, 1 hide ctrl + sound 46 + [0xd2]=0,
 *    2 [0xc8]=[0xc0] (success result), 3 [0xd0]=50/[0xd6]=0,
 *    4 [0xd0]=100, 5 [0xd0]=0.
 *  - cancel (`_pnlCancelBtn__OnKeypress` @0x167e84, type-3 leg
 *    @0x167e9a): [0xc8]=[0xc4], `__ChangeState(5)`, sound 47.
 *  - `__Update` @0x1683c8 (per frame from `_pnlProc__OnDraw` @0x168670)
 *    scratches only in state 0: the held drag segment is walked in
 *    17.5px steps (literal @0x168664) and each step stamps a disc via
 *    `__ProcImageScratch` @0x1680ec — radius 0x23=35 (box 0x46=70),
 *    per-pixel alpha target d2<=624 -> 255, d2>1224 -> 0, else
 *    trunc((35-dist)*10) clamped to 255 (the native 25px discontinuity
 *    is reproduced, not smoothed); a pixel's alpha only rises. Each
 *    fore's revealed percent accumulates sum(delta*100/255)/(w*h)
 *    (literals 100.0 @0x168328 / 255.0 @0x16832c); completion is the
 *    fore mean >= 80.0 (literal @0x16866e) -> `__ChangeState(1)`.
 *    State 1 then ramps [0xd2] +10/frame to 100 -> `__ChangeState(2)`.
 *  - draw-tail state legs (@0x168782+): state 2 ramps [0xd0] +5 (cap
 *    50) and [0xd4] +10 (cap 100) until [0xd4]>99 -> state 3; state 3
 *    decays both by 10/frame and counts [0xd6] past 30 -> state 5;
 *    state 4 decays [0xd0] by 10/frame to state 0; state 5 ramps
 *    [0xd0] +10 to 100, then `RunEventScript([0xc8])` @0x150ea4 (the
 *    engine adds defOffset) + `SetDead(1)` @0x1a0634 closes the form.
 *    The VM thread poll (`Scratch::Proc` @0x167bf4 via @0x110460)
 *    releases once the form is dead — here: `finished`.
 *
 * This module is the controller only: the host (boot, S01 lane) feeds
 * pointer records and steps one frame at a time; terminal fx carry the
 * relative result script for the host's RunEventScript fire, exactly
 * like the QTE surface hands its verdict to the loop. Fore image sizes
 * are host art (the native reads w/h from the image data); without
 * them the surface names the refusal instead of guessing a size.
 *
 * @module ui/rop5/mg-scratch
 */
import { rop5UiError } from '../errors.js';
import { roP5MinigameSprite } from './form.js';
import { describeRoP5NextCut, freshRoP5Anim } from '../sprite-anim.js';

function fail(kind, message) {
  throw rop5UiError(kind, message);
}

const SCRATCH_CANCEL_CUTS = Object.freeze({ 0: 20, 1: 7, 2: 13, 4: 1 });

function cutIndexFromFrames(data, dataIdx, frames, fallbackCuts) {
  const ticks = Number.isFinite(frames) ? Math.max(0, Math.trunc(frames)) : 0;
  if (dataIdx === 0) return ticks % 20; // SET_263:0 static 20-cut idle loop
  const cutData = data?.cuts?.length
    ? (data.cutCount ? data : { ...data, cutCount: data.cuts.length })
    : null;
  if (cutData) {
    const cycle = cutData.cuts.reduce((sum, cut) => sum + (Number.isFinite(cut?.duration) ? cut.duration : 0) + 1, 0);
    let anim = freshRoP5Anim(dataIdx);
    const steps = cycle > 0 ? ticks % cycle : 0;
    for (let i = 0; i < steps; i += 1) anim = describeRoP5NextCut(cutData, anim).state;
    if (Number.isInteger(anim.cutIdx)) return Math.min(anim.cutIdx, cutData.cutCount - 1);
  }
  const count = fallbackCuts[dataIdx] ?? 1;
  return count > 0 ? ticks % count : 0;
}

function set263SetFrom(geometry) {
  const sets = geometry ? geometry.sets : null;
  if (sets && sets[263]) return sets[263];
  const raw = geometry ? geometry.cutData : null;
  if (raw && raw.spriteDatas) return raw;
  if (raw && raw[263]) return raw[263];
  if (geometry && geometry.setNo === 263) return geometry.set;
  return null;
}

function set263Data(source, dataIdx) {
  const geometry = source ? source.geometry : null;
  const set = set263SetFrom(geometry);
  if (set && set.spriteDatas) return set.spriteDatas[dataIdx] ?? null;
  if (Array.isArray(set)) return set[dataIdx] ?? null;
  if (set && set.cuts) return set;
  const cut = source ? source.cutData : null;
  const direct = typeof cut === 'function' ? cut(263, dataIdx) : cut;
  if (direct && direct.spriteDatas) return direct.spriteDatas[dataIdx] ?? null;
  if (Array.isArray(direct)) return direct[dataIdx] ?? null;
  return null;
}

function scratchCancelDataIdx(surface) {
  if (surface.cancelPressed === true) return 4;
  if (surface.closing === true || surface.state === ROP5_SCRATCH_STATE.EXIT) return 2;
  if (surface.opening === true || surface.state === ROP5_SCRATCH_STATE.INTRO) return 1;
  return 0;
}

function scratchCancelOp(surface) {
  const geometry = surface.geometry;
  // 1_37.bin reg[2] sprite draw rect is (851,0); reg[6] stays the 850,0 hit panel.
  const cancel = geometry?.layout?.reg?.[2] ?? { x: 851, y: 0 };
  if (!cancel) return null;
  const dataIdx = scratchCancelDataIdx(surface);
  const frames = surface.stateFrames ?? surface.frames ?? 0;
  const cutIdx = cutIndexFromFrames(set263Data(surface, dataIdx), dataIdx, frames, SCRATCH_CANCEL_CUTS);
  return roP5MinigameSprite(263, dataIdx, cutIdx, cancel.x, cancel.y, 'scratch-cancel');
}

function scratchBlendValue(surface) {
  const raw = surface.clearRamp ?? surface.successRamp ?? 0;
  const n = Number.isFinite(raw) ? Math.trunc(raw) : 0;
  if (n < 0) return 0;
  if (n > 100) return 100;
  return n;
}

function scratchCancelRect(game) {
  const geometry = game?.geometry;
  return geometry?.cancelRect ?? geometry?.cancel ?? geometry?.layout?.reg?.[6] ?? ROP5_SCRATCH_CANCEL_RECT;
}

function scratchRectHit(rect, x, y) {
  return !!rect && Number.isFinite(x) && Number.isFinite(y)
    && x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
}

function beginScratchFrame(game) {
  game.frames = Number.isFinite(game.frames) ? game.frames + 1 : 1;
}

function finishScratchFrame(game, prevState) {
  if (game.state === prevState) {
    game.stateFrames = Number.isFinite(game.stateFrames) ? game.stateFrames + 1 : 1;
  } else {
    game.stateFrames = 0;
  }
}

/** Form id opened by Run (`movs r1,#0x26` @0x168a38). */
export const ROP5_SCRATCH_FORM = 38;
/** `cMiniGame_Scratch::Run` @0x168a24. */
export const ROP5_SCRATCH_RUN_ADDR = 0x168a24;
/** Completion mean (float literal 80.0 @0x16866e). */
export const ROP5_SCRATCH_COMPLETE_AVG = 80.0;
/** Drag interpolation step (float literal 17.5 @0x168664). */
export const ROP5_SCRATCH_STEP_DIST = 17.5;
/** Disc radius/box from `__ProcImageScratch` (0x23 / 0x46 @0x168140). */
export const ROP5_SCRATCH_RADIUS = 35;
export const ROP5_SCRATCH_DISC_BOX = 70;
/** Full-erase inner bound: d2 <= 624 -> alpha 255 (@0x168206). */
export const ROP5_SCRATCH_FULL_D2 = 624;
/** Outer bound: d2 > 1224 -> alpha 0 (@0x168200). */
export const ROP5_SCRATCH_OUTER_D2 = 1224;
/** Sound on completion (`movs r1,#0x2e` @0x167e2e). */
export const ROP5_SCRATCH_SOUND_COMPLETE = 46;
/** Sound on cancel (`movs r1,#0x2f` @0x167ec4). */
export const ROP5_SCRATCH_SOUND_CANCEL = 47;

/** Native [0xbc] state ids (`__ChangeState` tbb @0x167e06). */
export const ROP5_SCRATCH_STATE = Object.freeze({
  PLAY: 0, // input live, ctrl shown
  COMPLETE: 1, // [0xd2] ramp after the 80% mean
  SUCCESS: 2, // [0xc8]=success armed, [0xd4] ramp
  HOLD: 3, // decay + [0xd6] 30-frame hold
  INTRO: 4, // entry fade [0xd0]=100 -> PLAY
  EXIT: 5, // exit fade -> fire [0xc8] + SetDead
});

const PHASE = Object.freeze({
  0: 'play', 1: 'complete', 2: 'success', 3: 'hold', 4: 'intro', 5: 'exit',
});

/**
 * Decode one SET_29 row (stride 0x18=24, `SetScratchParam` @0x167f0a:
 * row * 0x18 into [xls+0x68]) from parsed tables. Shipped rows 0/1 are
 * the only populated ones (image 496/1355, 2 fores at (0,0)/(274,0));
 * an empty row (image id -1) is a data error here, never a playable card.
 * @param {{sheets:object}} tables parseRoP5Tables result
 * @param {number} rowIndex op242 first operand
 */
export function roP5ScratchRowFromTables(tables, rowIndex) {
  const sheet = tables?.sheets?.SET_29;
  if (!sheet) fail('scratch-row', 'SET_29 sheet required (SetScratchParam @0x167ef0)');
  if (!Number.isInteger(rowIndex) || rowIndex < 0 || rowIndex >= sheet.count) {
    fail('scratch-row', `SET_29 row ${rowIndex} out of range (count ${sheet.count})`);
  }
  const view = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const base = rowIndex * sheet.stride;
  const imageId = view.getInt16(base, true); // -> [0xa8] @0x167f22
  const foreCount = view.getInt16(base + 2, true); // -> [0xb8] @0x167f58
  if (imageId < 0 || foreCount < 1 || foreCount > 10) {
    fail('scratch-row', `SET_29 row ${rowIndex} is empty (image ${imageId}, fores ${foreCount})`);
  }
  const foreOffsets = [];
  for (let i = 0; i < foreCount; i += 1) {
    foreOffsets.push(Object.freeze({
      x: view.getInt16(base + 4 + i * 4, true),
      y: view.getInt16(base + 6 + i * 4, true),
    }));
  }
  return Object.freeze({ row: rowIndex, imageId, foreCount, foreOffsets: Object.freeze(foreOffsets) });
}

/**
 * Per-pixel disc alpha target (`__ProcImageScratch` @0x1681fa-262):
 * the feather leg computes (35 - dist) * 255.0 / 10.0 (literal 255.0
 * @0x16832c, divisor 10.0), truncated and clamped to 255 @0x168246-262.
 */
export function roP5ScratchDiscAlpha(d2) {
  if (d2 > ROP5_SCRATCH_OUTER_D2) return 0;
  if (d2 <= ROP5_SCRATCH_FULL_D2) return 255;
  const a = Math.trunc((ROP5_SCRATCH_RADIUS - Math.sqrt(d2)) * 255 / 10);
  return a > 255 ? 255 : a < 0 ? 0 : a;
}

/**
 * Form-38 authored geometry (gameui blob 1_37.bin, parsed this session):
 * the Proc panel is 548x300 and the cancel container (Panel id16=7) is
 * 110x110 at the form origin. The native adds the Proc element's own
 * position to every fore offset (`__ProcImageScratch` head @0x1680f6);
 * the authored Proc record is centre-relative (-280,-151), so the host
 * supplies the live origin (opts.origin / scratchOrigin) and the port
 * default stays (0,0) — never an invented centre.
 */
export const ROP5_SCRATCH_PANEL = Object.freeze({ w: 548, h: 300 });
export const ROP5_SCRATCH_CANCEL_RECT = Object.freeze({ x: 850, y: 0, w: 110, h: 110 });

/**
 * Create the form-38 controller for one op242 install.
 * @param {{row:{imageId:number,foreCount:number,foreOffsets:Array},
 *   success:number, cancel:number,
 *   foreSizes?:Array<{w:number,h:number}>}} install decoded operands;
 *   foreSizes is host art (native reads w/h from the image data) — a
 *   fore without a size keeps a 0x0 grid and can never reveal.
 */
export function createRoP5Scratch(install = {}) {
  const { row, success, cancel } = install;
  const origin = {
    x: Number.isFinite(install.origin?.x) ? install.origin.x : 0,
    y: Number.isFinite(install.origin?.y) ? install.origin.y : 0,
  };
  if (!row || !Number.isInteger(row.imageId) || !Number.isInteger(row.foreCount)) {
    fail('scratch-shape', 'decoded SET_29 row required (SetScratchParam @0x167ef0)');
  }
  if (!Number.isInteger(success) || !Number.isInteger(cancel)) {
    fail('scratch-shape', 'success/cancel script ids required ([0xc0]/[0xc4] @0x167f00/f6)');
  }
  const sizes = Array.isArray(install.foreSizes) ? install.foreSizes : [];
  const fores = [];
  for (let i = 0; i < row.foreCount; i += 1) {
    const off = row.foreOffsets?.[i] ?? { x: 0, y: 0 };
    const w = Number.isInteger(sizes[i]?.w) && sizes[i].w > 0 ? sizes[i].w : 0;
    const h = Number.isInteger(sizes[i]?.h) && sizes[i].h > 0 ? sizes[i].h : 0;
    fores.push({
      x: off.x, y: off.y, w, h,
      alpha: new Uint8Array(w * h), // fore pixels start unrevealed
      revealed: 0, // [fore+0xc] float percent
      dirty: false, // [fore+0x10] texture re-upload flag
    });
  }
  return {
    kind: 'scratch',
    formId: ROP5_SCRATCH_FORM,
    runAddr: ROP5_SCRATCH_RUN_ADDR,
    row: row.row ?? null,
    imageId: row.imageId, // [0xa8]
    successScript: success, // [0xc0]
    cancelScript: cancel, // [0xc4]
    resultScript: null, // [0xc8]
    state: ROP5_SCRATCH_STATE.INTRO, // SetScratchParam tail __ChangeState(4)
    fade: 100, // [0xd0]
    fadeColor: 0xff000000, // [0xcc]: -0x1000000 in states 4/5, -1 in state 2
    origin,
    coverSizes: install.coverSizes ?? [], geometry: install.geometry ?? null,
    completeRamp: 0, // [0xd2]
    successRamp: 0, // [0xd4]
    holdFrames: 0, // [0xd6]
    fores,
    held: null, // current held point (touch-manager sample, per frame)
    anchor: null, // last frame's point (floats [0xd8]/[0xdc] @0x1685ec)
    cancelPressed: false,
    cancelDown: false,
    opening: false,
    closing: false,
    frames: 0,
    stateFrames: 0,
    cutData: install.cutData ?? null,
    finished: false, // SetDead(1) @0x1a0634 landed
    firedScript: null, // RunEventScript id fired at exit (relative; host adds defOffset)
  };
}

function changeState(game, next, fx) {
  if (game.state === next) return; // @0x167dfe same-state no-op
  game.state = next;
  game.stateFrames = 0;
  game.opening = next === ROP5_SCRATCH_STATE.INTRO;
  game.closing = next === ROP5_SCRATCH_STATE.EXIT;
  game.cancelPressed = false;
  game.cancelDown = false;
  if (next === ROP5_SCRATCH_STATE.COMPLETE) {
    game.completeRamp = 0; // [0xd2]=0 @0x167e34
    fx.push({ type: 'sound', id: ROP5_SCRATCH_SOUND_COMPLETE }); // @0x167e2e
  } else if (next === ROP5_SCRATCH_STATE.SUCCESS) {
    game.resultScript = game.successScript; // [0xc8]=[0xc0] @0x167e40
    game.fadeColor = 0xffffffff; // [0xcc]=-1 @0x167e46 (white veil)
    game.fade = 0;
  } else if (next === ROP5_SCRATCH_STATE.HOLD) {
    game.fade = 50; // @0x167e52 ([0xcc] stays white from state 2)
    game.holdFrames = 0; // [0xd6]=0 @0x167e56
  } else if (next === ROP5_SCRATCH_STATE.INTRO) {
    game.fadeColor = 0xff000000; // [0xcc]=-0x1000000 @0x167e5c
    game.fade = 100; // @0x167e62
  } else if (next === ROP5_SCRATCH_STATE.EXIT) {
    game.fadeColor = 0xff000000; // [0xcc]=-0x1000000 @0x167e6c
    game.fade = 0;
  }
}

function stampDisc(game, fore, cx, cy) {
  if (fore.w === 0 || fore.h === 0) return;
  const x0 = Math.max(0, cx - ROP5_SCRATCH_RADIUS);
  const y0 = Math.max(0, cy - ROP5_SCRATCH_RADIUS);
  const x1 = Math.min(fore.w - 1, cx + ROP5_SCRATCH_RADIUS);
  const y1 = Math.min(fore.h - 1, cy + ROP5_SCRATCH_RADIUS);
  let gained = 0;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const dx = x - cx;
      const dy = y - cy;
      const target = roP5ScratchDiscAlpha(dx * dx + dy * dy);
      if (target === 0) continue;
      const at = y * fore.w + x;
      const old = fore.alpha[at];
      if (old >= target) continue; // alpha only rises @0x168278
      fore.alpha[at] = target;
      gained += (target - old) * 100 / 255; // @0x168294 (100.0/255.0)
    }
  }
  if (gained > 0) {
    fore.revealed += gained / (fore.w * fore.h); // @0x16830c
    fore.dirty = true; // [fore+0x10]=1 @0x16830a
  }
}

function stampAt(game, px, py) {
  for (const fore of game.fores) {
    stampDisc(game, fore, px - game.origin.x - fore.x, py - game.origin.y - fore.y);
  }
}

/**
 * One held frame (`__Update` state-0 leg @0x1683c8): stamp the current
 * point when the anchor distance is <= 17.5 (@0x1684ae — a stationary
 * first press paints a dab), else the interpolated centres at
 * dist/(steps+1) spacing (@0x1684f8/51a/554) PLUS the current endpoint
 * (@0x168560); then the anchor takes the current point (@0x1685ec).
 */
function scratchHeldFrame(game) {
  const cur = game.held;
  const from = game.anchor ?? cur;
  const dx = cur.x - from.x;
  const dy = cur.y - from.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist <= ROP5_SCRATCH_STEP_DIST) {
    stampAt(game, Math.trunc(cur.x + 0.5), Math.trunc(cur.y + 0.5));
  } else {
    const steps = Math.trunc(dist / ROP5_SCRATCH_STEP_DIST);
    const stepLen = dist / (steps + 1);
    const ux = dx / dist;
    const uy = dy / dist;
    for (let i = 1; i <= steps; i += 1) {
      stampAt(game,
        Math.trunc(from.x + ux * stepLen * i + 0.5),
        Math.trunc(from.y + uy * stepLen * i + 0.5));
    }
    stampAt(game, Math.trunc(cur.x + 0.5), Math.trunc(cur.y + 0.5));
  }
  game.anchor = { x: cur.x, y: cur.y };
}

/** Late host art: fill fore sizes that were unsettled at install. */
export function setRoP5ScratchForeSizes(game, sizes) {
  if (!game || game.kind !== 'scratch') fail('scratch-shape', 'scratch controller required');
  if (!Array.isArray(sizes)) return false;
  let applied = false;
  for (let i = 0; i < game.fores.length; i += 1) {
    const fore = game.fores[i];
    if (fore.w > 0 && fore.h > 0) continue;
    const w = sizes[i]?.w;
    const h = sizes[i]?.h;
    if (Number.isInteger(w) && w > 0 && Number.isInteger(h) && h > 0) {
      fore.w = w;
      fore.h = h;
      fore.alpha = new Uint8Array(w * h);
      fore.revealed = 0;
      applied = true;
    }
  }
  return applied;
}

/**
 * Feed one pointer record ({phase:'down'|'move'|'up', x, y}). Only the
 * PLAY state scratches (`__Update` state-0 leg); records elsewhere are
 * accepted and ignored, like the native frame proc. Returns fx data.
 */
export function handleRoP5ScratchPointer(game, rec = {}) {
  if (!game || game.kind !== 'scratch') fail('scratch-shape', 'scratch controller required');
  if (game.finished) return [];
  if (rec.phase === 'clear' || rec.phase === 'cancel' || rec.phase === 'cancelled') {
    game.cancelPressed = false;
    game.cancelDown = false;
    game.held = null;
    game.anchor = null;
    return [];
  }
  if (!Number.isFinite(rec.x) || !Number.isFinite(rec.y)) {
    return [{ type: 'refusal', reason: 'rop5-scratch-point-missing (the form releases a point; scratching needs [x,y])' }];
  }
  const cancelHit = scratchRectHit(scratchCancelRect(game), rec.x, rec.y);
  // Pointer records only move the held sample; scratching itself is a
  // per-frame act in stepRoP5Scratch (the native samples once a frame).
  if (rec.phase === 'down') {
    game.cancelDown = cancelHit;
    game.cancelPressed = cancelHit;
    if (cancelHit) {
      game.held = null;
      game.anchor = null;
      return [];
    }
    game.held = { x: rec.x, y: rec.y };
    game.anchor = game.state === ROP5_SCRATCH_STATE.PLAY ? { x: rec.x, y: rec.y } : null;
    return [];
  }
  if (rec.phase === 'up') {
    game.cancelPressed = false;
    game.cancelDown = false;
    game.held = null;
    game.anchor = null;
    return [];
  }
  if (rec.phase === 'move') {
    if (game.cancelDown === true) {
      game.cancelPressed = cancelHit;
      return [];
    }
    if (game.cancelPressed === true && !cancelHit) game.cancelPressed = false;
    if (game.held) game.held = { x: rec.x, y: rec.y };
  }
  return [];
}

/**
 * The cancel button (type-3 leg @0x167e9a): [0xc8]=[0xc4],
 * __ChangeState(5), sound 47. Live only while the input ctrl is up
 * (PLAY/INTRO); in the exit legs the form is already leaving.
 */
export function cancelRoP5Scratch(game) {
  if (!game || game.kind !== 'scratch') fail('scratch-shape', 'scratch controller required');
  if (game.finished) return [];
  game.cancelPressed = false;
  game.cancelDown = false;
  if (game.state !== ROP5_SCRATCH_STATE.PLAY) return [];
  game.resultScript = game.cancelScript; // [0xc8]=[0xc4] @0x167eb2
  const fx = [{ type: 'sound', id: ROP5_SCRATCH_SOUND_CANCEL }]; // @0x167ec4
  changeState(game, ROP5_SCRATCH_STATE.EXIT, fx);
  game.held = null;
  game.anchor = null;
  return fx;
}

/**
 * The held-frame sample (`__Update` state-0 leg): stamp the current
 * held point (anchor-relative), then the 80.0 mean check @0x1685da.
 * Released frames neither stamp nor complete — the threshold
 * contemplates a held pointer. Hosts that deliver pointer records
 * faster than frames call this per record; stepRoP5Scratch calls it
 * once per frame. Returns fx (the completion sound on transition).
 */
export function sampleRoP5ScratchHeld(game) {
  if (!game || game.kind !== 'scratch') fail('scratch-shape', 'scratch controller required');
  const fx = [];
  if (game.finished || game.state !== ROP5_SCRATCH_STATE.PLAY || !game.held) return fx;
  scratchHeldFrame(game);
  if (meanRevealed(game) >= ROP5_SCRATCH_COMPLETE_AVG) {
    changeState(game, ROP5_SCRATCH_STATE.COMPLETE, fx);
  }
  return fx;
}

function meanRevealed(game) {
  if (game.fores.length === 0) return 0;
  let sum = 0;
  for (const fore of game.fores) sum += fore.revealed;
  return sum / game.fores.length;
}

function stepScratchComplete(game, fx) {
  const S = ROP5_SCRATCH_STATE;
  // Check BEFORE increment (@0x1685fc-604): the frame after the ramp
  // reaches 100 transitions; that makes COMPLETE last 11 frames.
  if (game.completeRamp > 99) {
    changeState(game, S.SUCCESS, fx);
    return;
  }
  game.completeRamp = Math.min(game.completeRamp + 10, 100); // @0x168612
  // __ProcAlphaTrans @0x168330 over every fore @0x16861c-646: raise
  // each pixel alpha to trunc(ramp*255/100) and mark it dirty.
  const floor = Math.trunc(game.completeRamp * 255 / 100);
  for (const fore of game.fores) {
    let raised = false;
    for (let i = 0; i < fore.alpha.length; i += 1) {
      if (fore.alpha[i] < floor) { fore.alpha[i] = floor; raised = true; }
    }
    if (raised) fore.dirty = true;
  }
}

/**
 * Advance one frame: the `__Update` completion check (PLAY) plus the
 * draw-tail state legs. Returns fx emitted this frame (sounds, and on
 * the exit frame the fire-script + close the host performs).
 */
export function stepRoP5Scratch(game) {
  if (!game || game.kind !== 'scratch') fail('scratch-shape', 'scratch controller required');
  const fx = [];
  if (game.finished) return fx;
  const prevState = game.state;
  beginScratchFrame(game);
  for (const fore of game.fores) fore.dirty = false; // __Update head reset @0x1683dc
  const S = ROP5_SCRATCH_STATE;
  if (game.state === S.PLAY) {
    fx.push(...sampleRoP5ScratchHeld(game));
  } else if (game.state === S.COMPLETE) {
    stepScratchComplete(game, fx);
  }
  // __Update first, then OnDraw dispatches using the NEW state @0x168782.
  if (game.state === S.SUCCESS) {
    if (game.successRamp > 99) {
      changeState(game, S.HOLD, fx); // @0x16879a
    } else {
      game.fade = Math.min(game.fade + 5, 50); // @0x1687a4
      game.successRamp = Math.min(game.successRamp + 10, 100); // @0x1687bc
    }
  } else if (game.state === S.HOLD) {
    if (game.successRamp <= 0) {
      game.holdFrames += 1; // [0xd6]++ @0x1687d6
      if (game.holdFrames > 30) changeState(game, S.EXIT, fx); // @0x1687e0
    } else {
      game.fade = Math.max(game.fade - 10, 0); // @0x1687ee
      game.successRamp = Math.max(game.successRamp - 10, 0);
    }
  } else if (game.state === S.INTRO) {
    if (game.fade <= 0) changeState(game, S.PLAY, fx); // @0x168818
    else game.fade = Math.max(game.fade - 10, 0); // @0x168820
  } else if (game.state === S.EXIT) {
    if (game.fade > 99) {
      game.finished = true; // SetDead(1) @0x1a0634
      if (Number.isInteger(game.resultScript) && game.resultScript >= 0) {
        game.firedScript = game.resultScript; // RunEventScript([0xc8]) @0x150ea4
        fx.push({ type: 'fire-script', script: game.resultScript });
      }
      fx.push({ type: 'close-form', formId: ROP5_SCRATCH_FORM });
    } else {
      game.fade = Math.min(game.fade + 10, 100); // @0x168858
    }
  }
  finishScratchFrame(game, prevState);
  return fx;
}

/** Live view of the controller (pure; mirrors the QTE surface shape). */
export function roP5ScratchSurface(game) {
  if (!game || game.kind !== 'scratch') fail('scratch-shape', 'scratch controller required');
  const artRefused = game.fores.some((f) => f.w === 0 || f.h === 0)
    ? 'rop5-scratch-art-unsettled (fore image size is host art; native reads w/h from the image data @0x167ffe)'
    : null;
  return Object.freeze({
    kind: 'scratch',
    formId: game.formId,
    row: game.row,
    imageId: game.imageId,
    state: game.state,
    phase: PHASE[game.state] ?? null,
    fade: game.fade,
    fadeColor: game.fadeColor,
    origin: Object.freeze({ ...game.origin }),
    coverSizes: game.coverSizes, geometry: game.geometry,
    cancelPressed: game.cancelPressed === true,
    opening: game.opening === true || game.state === ROP5_SCRATCH_STATE.INTRO,
    closing: game.closing === true || game.state === ROP5_SCRATCH_STATE.EXIT,
    frames: game.frames ?? 0,
    stateFrames: game.stateFrames ?? 0,
    cutData: game.cutData ?? null,
    clearRamp: game.clearRamp ?? game.successRamp ?? 0,
    completeRamp: game.completeRamp,
    successRamp: game.successRamp,
    holdFrames: game.holdFrames,
    fores: Object.freeze(game.fores.map((f, i) => Object.freeze({
      x: f.x, y: f.y, w: f.w, h: f.h,
      imageIdx: i + 2, // fore sprite cut (SetScratchParam loop @0x167fbe)
      alpha: f.alpha, // live grid (read-only for painters; alpha only rises)
      revealedPct: f.revealed,
      dirty: f.dirty,
    }))),
    avgRevealedPct: meanRevealed(game),
    completeAvg: ROP5_SCRATCH_COMPLETE_AVG,
    resultScript: game.resultScript,
    successScript: game.successScript,
    cancelScript: game.cancelScript,
    firedScript: game.firedScript,
    finished: game.finished,
    refusals: Object.freeze([artRefused].filter(Boolean)),
  });
}

/** Rows the host hit-tests: the scratch field plus the cancel button. */
export function roP5ScratchRows(surface, surfW, surfH, cancelRect = null) {
  if (!surface || typeof surface !== 'object') fail('scratch-shape', 'surface required');
  if (!Number.isFinite(surfW) || !Number.isFinite(surfH)) fail('surface', 'surfW/surfH required');
  const rows = [{
    kind: 'scratch-field', panel: 'ScratchField', reg: -1,
    rect: Object.freeze({
      x: surface.origin?.x ?? 0, y: surface.origin?.y ?? 0,
      w: ROP5_SCRATCH_PANEL.w, h: ROP5_SCRATCH_PANEL.h,
    }),
  }];
  if (cancelRect) {
    rows.push({
      kind: 'scratch-cancel', panel: 'CancelBtn', reg: -1,
      rect: Object.freeze({ ...cancelRect }),
    });
  }
  return Object.freeze(rows);
}

/**
 * A release on a row, as data for the host: the cancel row hands back
 * the cancel fx (the host applies `cancelRoP5Scratch`); the field row
 * hands back the point for `handleRoP5ScratchPointer`. Never a verdict.
 */
export function roP5ScratchActivate(game, row, point) {
  if (!game || game.kind !== 'scratch' || !row || typeof row !== 'object') {
    fail('scratch-shape', 'controller + row required');
  }
  if (row.kind === 'scratch-cancel') {
    return { fx: [{ type: 'scratch-cancel' }] };
  }
  if (!Array.isArray(point) || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) {
    return { fx: [{ type: 'refusal', reason: 'rop5-scratch-point-missing (the form releases a point; scratching needs [x,y])' }] };
  }
  return { fx: [{ type: 'scratch-point', point: [point[0], point[1]] }] };
}

/** Form-38 frame art (gameui `1_37.bin`, set 451 data 0): the 886x516
 *  card around the 548x300 scratch field. */
export const ROP5_SCRATCH_SPRITE_SET = 451;
export const ROP5_SCRATCH_FORM_PLATES = Object.freeze([
  Object.freeze({ dataIdx: 0, role: 'scratch-frame', x: 37, y: 62 }),
]);

const SCRATCH_PLATE_DATA = new Set(ROP5_SCRATCH_FORM_PLATES.map((p) => p.dataIdx));

function scratchPlateRole(dataIdx, rect, n) {
  const plate = ROP5_SCRATCH_FORM_PLATES.find((p) => p.dataIdx === dataIdx
    && p.x === Math.round(rect.x) && p.y === Math.round(rect.y));
  return plate?.role ?? `scratch-plate-${dataIdx}-${n}`;
}

function collectScratchPlateControl(control, rects, out) {
  const tail = control?.tail;
  if (control?.kind === 3 && tail && tail.spriteSetId === ROP5_SCRATCH_SPRITE_SET
    && SCRATCH_PLATE_DATA.has(tail.spriteIndex)) {
    const rect = rects?.get(control);
    if (rect) {
      out.push(roP5MinigameSprite(ROP5_SCRATCH_SPRITE_SET, tail.spriteIndex, 0,
        Math.round(rect.x), Math.round(rect.y), scratchPlateRole(tail.spriteIndex, rect, out.length)));
    }
  }
  for (const child of control?.children ?? []) collectScratchPlateControl(child, rects, out);
}

/** Native frame plates of form 38; the card paints on the scratch stage
 *  before the fore grids and the [0xcc] fade. */
export function rop5ScratchFormPlates(surface) {
  const geometry = surface?.geometry;
  if (geometry?.form?.formId !== ROP5_SCRATCH_FORM || !geometry?.layout?.rects) return Object.freeze([]);
  const out = [];
  for (const top of geometry.form.children ?? []) collectScratchPlateControl(top, geometry.layout.rects, out);
  return Object.freeze(out.map((op) => Object.freeze({ ...op, stage: 'scratch' })));
}

/** Paint plan: cover fores with their revealed alpha + the state fade. */
export function roP5ScratchPlan(surface, viewW = 960, viewH = 640) {
  if (!surface || typeof surface !== 'object') fail('scratch-shape', 'surface required');
  const ox = surface.origin?.x ?? 0;
  const oy = surface.origin?.y ?? 0;
  const ops = [{ kind: 'fade', role: 'scratch-dim', rect: { x: 0, y: 0, w: viewW, h: viewH },
    color: 0xff000000, alpha: 0.5 }];
  for (const plate of rop5ScratchFormPlates(surface)) ops.push(plate);
  for (let i = 0; i < 2; i += 1) {
    const size = surface.coverSizes?.[i];
    const x = ox + (i === 0 ? 0 : surface.coverSizes?.[0]?.w ?? 0);
    if (size) ops.push({ kind: 'blit', role: 'scratch-cover',
      el: { setNo: surface.imageId, imgNo: i, box: { x, y: oy, w: size.w, h: size.h } } });
  }
  const blend = scratchBlendValue(surface);
  for (const fore of surface.fores) {
    ops.push({
      kind: 'fore', op: 'blit-alpha-grid', // __ProcAlphaTrans @0x168330 + _pnlProc__OnDraw
      setNo: surface.imageId,
      imageIdx: fore.imageIdx,
      alpha: fore.alpha,
      blend,
      rect: { x: ox + fore.x, y: oy + fore.y, w: fore.w, h: fore.h },
      revealedPct: fore.revealedPct,
      addr: '@0x1680ec', note: 'fore image revealed by scratch discs (alpha only rises)',
    });
  }
  if (surface.geometry && surface.state !== ROP5_SCRATCH_STATE.COMPLETE
    && surface.state !== ROP5_SCRATCH_STATE.SUCCESS && surface.state !== ROP5_SCRATCH_STATE.HOLD) {
    const cancel = scratchCancelOp(surface);
    if (cancel) ops.push(cancel);
  }
  ops.push({
    kind: 'fade', op: 'fill',
    rect: { x: 0, y: 0, w: viewW, h: viewH },
    color: surface.fadeColor ?? 0xff000000, alpha: surface.fade / 100,
    addr: '@0x167e5c', note: `state fade [0xcc]/[0xd0]=${surface.fade} (intro black, success white, exit black)`,
  });
  return Object.freeze({ ops: Object.freeze(ops), viewW, viewH });
}
