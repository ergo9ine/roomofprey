/**
 * RoP5 (Gray City) LockPick minigame — form 36 controller (op239).
 *
 * Native ground (guest `libmyst.original.arm32`, re-read for G-MG-2):
 *  - Install: `cmp r6,#0xef @0x1135c2` -> tail `LockPick::Run @0x165624`;
 *    operands (u32@8 row, sxth@12 scrA, sxth@14 scrB) after the shared
 *    StopSkip @0x10ffb2 + SetDeadAllEventUiForm @0x1492f0 prologue @0x113580.
 *  - Run @0x165624: `movs r1,#0x24` (form 36) @0x165638 + ShowForm, tail
 *    `SetLockPickParam(row, scrA, scrB) @0x16524c`.
 *  - SetLockPickParam @0x16524c: row range-checked against
 *    GetXlsCount(27) @0x18d454 — outside [0,count) the form dies at once
 *    (SetDead(1) @0x1a0634, no script). Stores [0x108]=scrA, [0x10c]=scrB,
 *    [0x104]=SET_27 row (40 bytes = 20 s16); loop i=0..9 calls
 *    `__SetCylinderData(i, row[i], row[10+i]) @0x164b80`; pick sprite ->
 *    [0x230], [0x234]=elemX+0x14, [0x236]=elemY; tail ChangeState(4).
 *  - __SetCylinderData @0x164b80: a<0 installs no cylinder; otherwise a
 *    28-byte slot at +0x114: type a (a>=3 stored as 1), period b,
 *    speed 30.0/b, phase 0; cylinder count [0x22c] increments.
 *  - __ChangeState @0x164e98 (TBB @0x164eb4): 0 play, 1 success outro
 *    (result [0x110]=[0x108]), 2/3 fail outro (result=[0x10c]), 4 intro
 *    (alpha [0x24c]=100), 5 outro (alpha=0). Same-state is a no-op.
 *  - __Update @0x16504c (state 0 only): touch press inside the pick box
 *    grabs it ([0x238], grab offset [0x23a]); a drag moves pick X [0x234]
 *    only when the pointer X increased over the previous sample — a
 *    leftward/still sample re-anchors [0x23a] instead (@0x16512e-3a);
 *    release clears the grab. Per current cylinder [0x22e]: sub-state
 *    [slot+6]==1 skips collision; `CheckCollision_BoxToBox @0x164a94`
 *    (strict overlap) pushes the pick back to the cylinder's left edge
 *    AND enters FAIL_A — `movs r1,#2 @0x165196` then `b #0x165244`,
 *    the shared `bl __ChangeState` tail the success leg reaches with
 *    r1=1 @0x165240 (audit A-01: an earlier revision of this module
 *    misread that branch as a plain block; the Unicorn vector in the
 *    audit returns state 2 / result scrB, matching the bytes). Pick
 *    right edge past the cylinder's left edge advances [0x22e], and
 *    the end-zone leg re-tests in the SAME call @0x1651be-244: all
 *    cylinders passed plus end-zone overlap -> ChangeState(1).
 *  - OnDraw _pnlProccess__OnDraw @0x165380: state 4 fades alpha by
 *    max(alpha-10,0) per frame then ChangeState(0); states 1/2/3 play
 *    their clip then ChangeState(5); state 5 fades alpha by
 *    min(alpha+10,100) and at 100 fires RunEventScript([0x110])
 *    @0x150ea4 (relative id + scene band @0x150f0e) and SetDead(1).
 *  - Poll `LockPick::Proc @0x164acc`: done when the form instance is gone.
 *  - State 2 is entered by the __Update collision leg above; state 3
 *    has no caller in LockPick code (xref @0x164e98 shows only
 *    Update->1/2, SetParam->4, OnDraw->5/0). `failRoP5LockPick` remains
 *    only as the host/form entry for that uncalled leg.
 *  - __DrawCylinder @0x164c64 runs for every cylinder on every OnDraw,
 *    in every game state: phase [slot+0x18] += speed [slot+0x14]; on
 *    phase>=1 the cut [slot+2] advances clamped to cuts-1 and the
 *    phase keeps its fraction (@0x164cdc-d0c). Only when the PREVIOUS
 *    cut was already the clip's last does the sub-state move
 *    (@0x164d14): 0->1 (sprite type+1, speed 1.0), 1->2 (type+2,
 *    speed 1.0) unless the pin is already passed (progress>index:
 *    frozen at sub-state 1 with speed 0 @0x164d64-70), 2->0 (type,
 *    speed 30/period recomputed @0x164dac-ca); phase zeroes on every
 *    transition (@0x164dea). Grab and hit boxes are DIFFERENT sprite
 *    frames: __GetLockPickCollisionArea frame=1 for the grab test,
 *    frame=0 for pin/end collision (@0x165062 vs @0x16515c/@0x1651ca).
 *
 * Wiring note: removing the op239 VM refusal and mounting this form in
 * the play loop is the S01/P5-C06 dispatch batch. This module is the
 * form-36 controller that dispatch will drive: create it from the op
 * operands, step it once per frame with the frame's touch sample, and
 * when `fired` is set, fire `fired` through RunEventScript (the host
 * adds the scene band, exactly as @0x150f0e does).
 *
 * @module ui/rop5/mg-lockpick
 */
import { rop5UiError } from '../../ui/errors.js';
import { roP5MinigameLayout, roP5MinigameSprite, roP5MinigameDim, roP5SpriteArea } from './form.js';

function fail(kind, message) {
  throw rop5UiError(kind, message);
}

export const ROP5_LOCKPICK_OP = 239;
export const ROP5_LOCKPICK_FORM = 36; // movs r1,#0x24 @0x165638
export const ROP5_LOCKPICK_SET = 27; // GetXlsCount(0x1b) @0x165258
export const ROP5_LOCKPICK_ROW_S16 = 20; // 40-byte SET_27 row @0x16528c (x0x28)
export const ROP5_LOCKPICK_CYLINDER_SLOTS = 10; // SetParam loop cmp #0xa @0x165328
export const ROP5_LOCKPICK_CYLINDER_STRIDE = 0x1c; // 28-byte slots @0x164b90
export const ROP5_LOCKPICK_SPEED_NUM = 30.0; // vmov #3.0e+01 @0x164c40 (30.0/b)
export const ROP5_LOCKPICK_FADE_STEP = 10; // OnDraw alpha rsb #0xa @0x16549c
export const ROP5_LOCKPICK_PICK_HOME_DX = 0x14; // [0x234]=elemX+0x14 @0x165356

/** Native game states ([0x248], __ChangeState TBB @0x164eb4). */
export const ROP5_LOCKPICK_STATE = Object.freeze({
  PLAY: 0,
  SUCCESS: 1, // result = scrA ([0x108])
  FAIL_A: 2, // result = scrB ([0x10c])
  FAIL_B: 3, // result = scrB ([0x10c])
  INTRO: 4, // alpha starts at 100
  OUTRO: 5, // alpha starts at 0; fires at 100
});

/** SET_40 is loaded at singleton +0x94 @0x18d2c8. These offsets are
 * consumed by SetCylinderData, SetLockPickParam, and ChangeState. */
export function roP5LockPickGeometry(form, set, tables, row, width, height) {
  const cfg = tables.sheets.SET_40.rows;
  const cv = new DataView(cfg.buffer, cfg.byteOffset, cfg.byteLength);
  const config = (off) => cv.getInt16(off, true);
  const layout = roP5MinigameLayout(form, width, height);
  const setNo = config(0x4d0);
  const sprites = { pick: config(0x4e2), successPick: config(0x4e6),
    failA: config(0x4ea), failB: config(0x4ee), finger: config(0x4f2), successEnd: config(0x4f6) };
  const cylinders = {};
  for (const c of roP5LockPickCylinders(row)) {
    const type = c.rawType;
    // Original row position, not compact slot, picks the authored panel.
    // Types 1/2 clamp i-7 to min(i-7,0) @0x164bcc/@0x164be6.
    const reg = type === 1 ? 19 + Math.min(c.index - 7, 0)
      : type === 2 ? 27 + Math.min(c.index - 7, 0) : 2 + c.index;
    const base = config(type === 1 ? 0x4da : type === 2 ? 0x4de : 0x4d6);
    const variants = [base, base + 1, base + 2];
    cylinders[c.index] = { ...layout.reg[reg], variants,
      cuts: variants.map((i) => set.spriteDatas[i].cutCount),
      frames: variants.map((i) => set.spriteDatas[i].cuts.map((_, cut) => roP5SpriteArea(set, i, cut, 1))) };
  }
  const end = layout.reg[28];
  const endArea = roP5SpriteArea(set, form.regOrder[28].tail.spriteIndex, 0, 1);
  const endParent = layout.rects.get(layout.parents.get(form.regOrder[28]));
  const frame = set.frames[set.spriteDatas[form.regOrder[28].tail.spriteIndex].cuts[0].frame];
  return { form, layout, set, setNo, sprites, cylinders,
    pickHome: layout.reg[1], pickGrabFrame: roP5SpriteArea(set, sprites.pick, 0, 1),
    pickHitFrame: roP5SpriteArea(set, sprites.pick, 0, 0),
    endBox: { x: end.x + endArea.x, y: end.y + endArea.y, w: endArea.w, h: endArea.h },
    endCapCentre: endParent.x + (endParent.w >> 1),
    endClipHome: { x: end.x + (end.w >> 1) + frame.parts[0].dx,
      y: end.y + (end.h >> 1) + frame.parts[0].dy },
    clipFramesSuccess: set.spriteDatas[sprites.successEnd].cutCount,
    clipFramesFail: set.spriteDatas[sprites.failA].cutCount,
  };
}

const s16 = (v) => ((v << 16) >> 16);

/**
 * Decode one SET_27 row into cylinder installs, exactly as the
 * SetLockPickParam loop @0x165314-2a + __SetCylinderData @0x164b80:
 * slot i exists only when row[i] >= 0; its type is row[i] (values >= 3
 * stored as 1 @0x164c06) and its period is row[10+i].
 * @param {Array<number>} row 20 s16 values (the 40-byte SET_27 row)
 * @returns {Array<{index:number, type:number, period:number, speed:number}>}
 */
export function roP5LockPickCylinders(row) {
  if (!Array.isArray(row) || row.length !== ROP5_LOCKPICK_ROW_S16) {
    fail('lockpick-row', `SET_27 row must be ${ROP5_LOCKPICK_ROW_S16} s16 values`);
  }
  const out = [];
  for (let i = 0; i < ROP5_LOCKPICK_CYLINDER_SLOTS; i += 1) {
    const a = s16(row[i] | 0);
    if (a < 0) continue; // cmp r2,#0; blt @0x164b88
    const period = s16(row[ROP5_LOCKPICK_CYLINDER_SLOTS + i] | 0);
    out.push({
      index: i,
      type: a >= 3 ? 1 : a, // movs r2,#1 @0x164c06 for a>=3
      rawType: a,
      period,
      speed: period !== 0 ? ROP5_LOCKPICK_SPEED_NUM / period : 0, // 30.0/b @0x164c44
      phase: 0, // [slot+0x18] @0x164c3e
      subState: 0, // [slot+6]: 1 = retracted (collision skipped @0x165178)
      cut: 0, // [slot+2] pin cut index (DrawCylinder @0x164c64)
    });
  }
  return out;
}

/** Strict box overlap — CheckCollision_BoxToBox @0x164a94. */
export function roP5LockPickBoxesOverlap(a, b) {
  if (!a || !b) return false;
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/**
 * Create the form-36 game from the op239 operands (Run @0x165624 ->
 * SetLockPickParam @0x16524c). An out-of-range row dies immediately,
 * as the native SetDead(1) leg does: `dead:true, done:true, fired:null`.
 *
 * `geometry` is the host art lane (sprite frame boxes + element homes,
 * the [0x88]/[0xf4] elements the native reads through vtables). Without
 * a piece of geometry the matching check is skipped and named in
 * `refusals` — the controller never guesses a verdict from absent art.
 * Shape: { pickHome:{x,y}, pickFrame:{x,y,w,h} (fallback for both
 * frames), pickGrabFrame (frame=1), pickHitFrame (frame=0),
 * cylinders:{[index]: {x,y,frame:{x,y,w,h},cuts:number|[c0,c1,c2]}},
 * endBox:{x,y,w,h}, clipFrames:number, clipFramesSuccess:number,
 * clipFramesFail:number }.
 */
export function createRoP5LockPick(params = {}, opts = {}) {
  const { rowIndex, successScript, failScript } = params;
  if (!Number.isInteger(rowIndex)) fail('lockpick-param', 'rowIndex (u32@8) required');
  if (!Number.isInteger(successScript)) fail('lockpick-param', 'successScript (sxth@12) required');
  if (!Number.isInteger(failScript)) fail('lockpick-param', 'failScript (sxth@14) required');
  const rowCount = opts.rowCount;
  if (Number.isInteger(rowCount) && (rowIndex < 0 || rowIndex >= rowCount)) {
    // SetParam range leg @0x165268-80: SetDead(1), no script ever fires.
    return {
      kind: 'lockpick', formId: ROP5_LOCKPICK_FORM, op: ROP5_LOCKPICK_OP,
      rowIndex, successScript, failScript, cylinders: [],
      state: ROP5_LOCKPICK_STATE.INTRO, alpha: 0, pickX: 0, pickY: 0,
      grabbed: false, grabOffset: 0, progress: 0, resultScript: null,
      fired: null, dead: true, done: true, refusals: Object.freeze([]),
    };
  }
  if (!Array.isArray(opts.row)) {
    fail('lockpick-row', 'opts.row (SET_27 row s16[20]) required for a live game; pass opts.rowCount alone only to model the dead-form leg');
  }
  const cylinders = roP5LockPickCylinders(opts.row);
  const geo = opts.geometry ?? {};
  const home = geo.pickHome ?? { x: 0, y: 0 };
  const refusals = [];
  if (!geo.pickFrame && !geo.pickGrabFrame) refusals.push('rop5-lockpick-pick-frame-host-published (GetLockPickCollisionArea frame @0x164e00)');
  if (!geo.endBox) refusals.push('rop5-lockpick-endbox-host-published (end-zone element [0xf4] @0x1651d4)');
  for (const c of cylinders) {
    const cg = geo.cylinders?.[c.index];
    if (!cg) {
      refusals.push(`rop5-lockpick-cylinder-${c.index}-geometry-host-published (__GetCylinderCollisionArea @0x164e42)`);
      c.cuts = [1, 1, 1];
    } else {
      // Clip cut counts per sprite variant (type/type+1/type+2); the
      // native reads GetCutCount of the live sprite @0x164c8a.
      const raw = cg.cuts;
      c.cuts = Array.isArray(raw)
        ? [raw[0] | 0 || 1, raw[1] | 0 || 1, raw[2] | 0 || 1]
        : [raw | 0 || 1, raw | 0 || 1, raw | 0 || 1];
      if (raw == null) refusals.push(`rop5-lockpick-cylinder-${c.index}-cuts-host-published (GetCutCount @0x192a96)`);
    }
  }
  if (geo.clipFrames == null && geo.clipFramesSuccess == null && geo.clipFramesFail == null) {
    refusals.push('rop5-lockpick-clip-frames-host-published (outro sprite cuts @0x1653cc/@0x165466)');
  }
  return {
    kind: 'lockpick', formId: ROP5_LOCKPICK_FORM, op: ROP5_LOCKPICK_OP,
    rowIndex, successScript, failScript, // [0x108] / [0x10c] @0x165288/8e
    cylinders,
    state: ROP5_LOCKPICK_STATE.INTRO, // tail ChangeState(4) @0x165374
    alpha: 100, // case 4: movs r3,#0x64 @0x165028
    pickX: (home.x | 0) + ROP5_LOCKPICK_PICK_HOME_DX, // [0x234] @0x165356
    pickY: home.y | 0, // [0x236] @0x165368
    grabbed: false, // [0x238]
    grabOffset: 0, // [0x23a]
    prevPointerX: null, // touch record [rec+0x14] counterpart (drag gate)
    progress: 0, // [0x22e]
    resultScript: null, // [0x110], written by ChangeState(1/2/3)
    fired: null, // RunEventScript id, set once in OUTRO at alpha 100
    dead: false, done: false,
    sounds: [], hint: false, hintFrame: 0, hintTick: 0, clipFrame: 0, clipTick: 0,
    geometry: geo,
    refusals: Object.freeze(refusals),
  };
}

/** __ChangeState @0x164e98: same-state no-op; 1->{scrA}, 2/3->{scrB}. */
export function roP5LockPickChangeState(game, next) {
  if (!game || typeof game !== 'object') fail('lockpick-shape', 'game required');
  if (game.state === next) return game; // cmp/beq @0x164ea6
  game.state = next;
  const sound = { 0: 0x25, 1: 0x28, 2: 0x27, 3: 0x29 }[next];
  if (sound !== undefined) game.sounds.push(sound);
  if (next === ROP5_LOCKPICK_STATE.PLAY) game.hint = true;
  if (next >= 1 && next <= 3) { game.clipFrame = 0; game.clipTick = 0; game.outcome = next; }
  if (next === ROP5_LOCKPICK_STATE.SUCCESS) game.resultScript = game.successScript;
  if (next === ROP5_LOCKPICK_STATE.FAIL_A || next === ROP5_LOCKPICK_STATE.FAIL_B) {
    game.resultScript = game.failScript;
  }
  if (next === ROP5_LOCKPICK_STATE.INTRO) game.alpha = 100; // @0x165028
  if (next === ROP5_LOCKPICK_STATE.OUTRO) game.alpha = 0; // @0x16502c
  return game;
}

/**
 * Host/form fail entry. The native in-play failure is the __Update
 * collision leg itself (ChangeState(2) @0x165196 — stepRoP5LockPick
 * runs it); this entry exists only for a host form lane (state 3 has
 * no native caller). Only meaningful while playing; ignored
 * otherwise, as a form that already left the play state cannot
 * re-decide its result.
 */
export function failRoP5LockPick(game, which = ROP5_LOCKPICK_STATE.FAIL_A) {
  if (!game || typeof game !== 'object') fail('lockpick-shape', 'game required');
  if (game.done || game.state !== ROP5_LOCKPICK_STATE.PLAY) return game;
  if (which !== ROP5_LOCKPICK_STATE.FAIL_A && which !== ROP5_LOCKPICK_STATE.FAIL_B) {
    fail('lockpick-state', `fail state must be 2 or 3 (got ${which})`);
  }
  return roP5LockPickChangeState(game, which);
}

function pickBox(game, which) {
  const geo = game.geometry ?? {};
  // Grab test reads frame=1, pin/end collision frame=0
  // (__GetLockPickCollisionArea @0x164e00, call sites @0x165062 vs
  // @0x16515c/@0x1651ca). `pickFrame` is the shared fallback.
  const f = which === 'grab'
    ? (geo.pickGrabFrame ?? geo.pickFrame)
    : (geo.pickHitFrame ?? geo.pickFrame);
  if (!f) return null;
  return { x: game.pickX + f.x, y: game.pickY + f.y, w: f.w, h: f.h };
}

function cylinderBox(game, cyl) {
  const g = game.geometry?.cylinders?.[cyl.index];
  const frame = g?.frames?.[cyl.subState]?.[cyl.cut] ?? g?.frame;
  if (!frame) return null;
  // __GetCylinderCollisionArea @0x164e66-94.
  return { x: g.x + frame.x, y: g.y + frame.y, w: frame.w, h: frame.h };
}

/**
 * Advance one frame. `input` is the frame's touch sample as the native
 * touch element reports it: { press:[x,y]|null, pointer:[x,y]|null,
 * released:boolean }. Mirrors OnDraw @0x165380 calling __Update first,
 * then DrawCylinder advancing each pin's phase @0x164cba.
 * Returns the game (mutated, native `this` style).
 */
function resolveLockPickFiredScript(resultScript) {
  return Number.isInteger(resultScript) && resultScript >= 0 ? resultScript : null;
}

export function stepRoP5LockPick(game, input = {}) {
  if (!game || typeof game !== 'object') fail('lockpick-shape', 'game required');
  if (game.done) return game;
  const S = ROP5_LOCKPICK_STATE;

  // __Update runs only in the play state (OnDraw head @0x165386).
  if (game.state === S.PLAY) updatePlay(game, input);

  // __DrawCylinder runs for every cylinder on every OnDraw, in every
  // state (@0x165392-96 loop before the state legs).
  advancePins(game);
  if (game.hint && game.geometry.set) {
    const data = game.geometry.set.spriteDatas[game.geometry.sprites.finger];
    game.hintTick += 1;
    if (game.hintTick > data.cuts[game.hintFrame].duration) {
      game.hintTick = 0;
      game.hintFrame = (game.hintFrame + 1) % data.cutCount;
    }
  }

  if (game.state === S.INTRO) {
    // alpha = max(alpha-10, 0); at 0 the next frame enters PLAY
    // (@0x16548e-96: alpha<=0 -> ChangeState(0)).
    if (game.alpha <= 0) roP5LockPickChangeState(game, S.PLAY);
    else game.alpha = Math.max(game.alpha - ROP5_LOCKPICK_FADE_STEP, 0);
    return game;
  }

  if (game.state === S.SUCCESS || game.state === S.FAIL_A || game.state === S.FAIL_B) {
    // Clip plays [0x244] (success) / [0x230] (fail); at its end
    // ChangeState(5) (@0x1653d6/@0x16546e frame>=cuts-1 legs). Host
    // owns the cut counts; success and fail clips are distinct
    // sprites, so their lengths are published separately.
    const geo = game.geometry ?? {};
    const sprite = game.state === S.SUCCESS ? geo.sprites?.successEnd
      : game.state === S.FAIL_A ? geo.sprites?.failA : geo.sprites?.failB;
    const data = geo.set?.spriteDatas[sprite];
    const cuts = data?.cutCount ?? (game.state === S.SUCCESS
      ? (geo.clipFramesSuccess ?? geo.clipFrames ?? 1)
      : (geo.clipFramesFail ?? geo.clipFrames ?? 1));
    // OnDraw tests the cut saved BEFORE DrawSprite. The last cut's
    // duration is never waited; earlier cuts use NextCut @0x1929c6.
    if (game.clipFrame >= cuts - 1) roP5LockPickChangeState(game, S.OUTRO);
    else {
      game.clipTick += 1;
      if (game.clipTick > (data?.cuts[game.clipFrame]?.duration ?? 0)) {
        game.clipTick = 0;
        game.clipFrame += 1;
      }
      return game;
    }
  }

  if (game.state === S.OUTRO) {
    // At alpha 100: FireScript(result) + SetDead(1) @0x1654ac-c8.
    if (game.alpha >= 100) {
      game.fired = resolveLockPickFiredScript(game.resultScript); // [0x110]; host adds the scene band
      game.dead = true;
      game.done = true; // Proc @0x164acc: instance gone
      return game;
    }
    game.alpha = Math.min(game.alpha + ROP5_LOCKPICK_FADE_STEP, 100); // @0x1654cc
    return game;
  }

  return game;
}

// __Update @0x16504c (play state only).
function updatePlay(game, input) {
  const S = ROP5_LOCKPICK_STATE;
  const grabBox = pickBox(game, 'grab');
  if (Array.isArray(input.press) && grabBox) {
    const [tx, ty] = input.press;
    // Point-in-pick-box grab test @0x165098-c0 -> [0x238] / [0x23a].
    game.grabbed = tx >= grabBox.x && tx < grabBox.x + grabBox.w
      && ty >= grabBox.y && ty < grabBox.y + grabBox.h;
    if (game.grabbed) { game.grabOffset = tx - game.pickX; game.hint = false; } // @0x1650d4
    game.prevPointerX = tx;
  }
  if (input.released) {
    game.grabbed = false; // touch-up leg @0x1650e6-f2
    game.prevPointerX = null;
    return;
  }
  if (game.grabbed && Array.isArray(input.pointer)) {
    const curX = input.pointer[0] | 0;
    const prevX = game.prevPointerX;
    if (prevX !== null && curX <= prevX) {
      // Leftward/still sample: re-anchor the grab offset, never move
      // the pick (@0x16512e-3a: [0x23a] = curX - [0x234], skip write).
      game.grabOffset = curX - game.pickX;
    } else {
      game.pickX = curX - game.grabOffset; // @0x16513c-48
    }
    game.prevPointerX = curX;
  }

  const hitBox = pickBox(game, 'hit');
  if (hitBox && game.progress < game.cylinders.length) {
    const cyl = game.cylinders[game.progress];
    const cBox = cylinderBox(game, cyl);
    if (cBox && cyl.subState !== 1 && roP5LockPickBoxesOverlap(hitBox, cBox)) {
      // Push back to the cylinder's left edge (@0x16518e-a2), then the
      // shared tail enters FAIL_A: `movs r1,#2 @0x165196; b #0x165244`.
      game.pickX += cBox.x - hitBox.x - hitBox.w;
      roP5LockPickChangeState(game, S.FAIL_A); // result = scrB [0x10c]
      return; // __Update returns after the ChangeState tail
    }
    if (cBox) {
      // No overlap (or pin retracted): passed once the pick's right
      // edge is past the cylinder's left edge @0x1651a8-b4.
      if (hitBox.x + hitBox.w > cBox.x) game.progress += 1;
    }
  }
  // The end-zone leg re-tests in the SAME call @0x1651be (no else):
  // the frame that passes the last pin can already succeed.
  if (hitBox && game.state === S.PLAY && game.progress >= game.cylinders.length) {
    const end = game.geometry?.endBox;
    if (end && roP5LockPickBoxesOverlap(hitBox, end)) {
      // Pick X is capped at the end element's centre @0x16522a-3c.
      const centre = game.geometry.endCapCentre ?? (end.x + (end.w >> 1));
      if (game.pickX > centre) game.pickX = centre;
      roP5LockPickChangeState(game, S.SUCCESS); // @0x165240 -> result=scrA
    }
  }
}

function advancePins(game) {
  // __DrawCylinder @0x164c64 per cylinder: phase += speed; on
  // phase>=1 cut advances clamped to cuts-1, keeping the fraction
  // (@0x164cdc-d0c). The sub-state moves only when the PREVIOUS cut
  // was already the clip's last (@0x164d14): 0->1 speed 1.0, 1->2
  // speed 1.0 (a passed pin instead freezes at 1 with speed 0
  // @0x164d64-70), 2->0 speed 30/period; phase zeroes on transition.
  for (const [slot, cyl] of game.cylinders.entries()) {
    const cuts = (cyl.cuts?.[cyl.subState] | 0) || 1;
    const prevCut = cyl.cut;
    cyl.phase += cyl.speed;
    if (cyl.phase >= 1) {
      const adv = Math.trunc(cyl.phase);
      cyl.cut = Math.min(cyl.cut + adv, cuts - 1);
      cyl.phase -= adv;
    }
    if (prevCut < cuts - 1) continue;
    if (cyl.subState === 0) {
      cyl.subState = 1;
      cyl.cut = 0;
      cyl.speed = 1.0; // vmov 1.0f @0x164cc6, stored @0x164d48
      cyl.phase = 0; // @0x164dea
    } else if (cyl.subState === 1) {
      if (game.progress > slot) {
        cyl.speed = 0; // passed pin frozen retracted @0x164d6e
      } else {
        cyl.subState = 2;
        cyl.cut = 0;
        cyl.speed = 1.0; // @0x164d84
        cyl.phase = 0;
      }
    } else {
      cyl.subState = 0;
      cyl.cut = 0;
      cyl.speed = cyl.period !== 0 ? ROP5_LOCKPICK_SPEED_NUM / cyl.period : 0; // @0x164dac-ca
      cyl.phase = 0;
    }
  }
  return game;
}

/** Poll mirror — LockPick::Proc @0x164acc (done once the form is dead). */
export function roP5LockPickProcDone(game) {
  if (!game || typeof game !== 'object') fail('lockpick-shape', 'game required');
  return game.done === true;
}

/** Native OnDraw @0x165380 plus the form's rail/end sprite children. */
export function roP5LockPickPlan(game, width, height) {
  const g = game.geometry;
  if (!g?.set) return [];
  const S = ROP5_LOCKPICK_STATE;
  const ops = [roP5MinigameDim(width, height)];
  ops.push(roP5MinigameSprite(g.setNo, 0, 0, g.pickHome.x, g.pickHome.y, 'lockpick-rail'));
  for (const c of game.cylinders) {
    const pin = g.cylinders[c.index];
    ops.push(roP5MinigameSprite(g.setNo, pin.variants[c.subState], c.cut, pin.x, pin.y, 'lockpick-pin'));
  }
  const end = g.layout.reg[28];
  const success = game.outcome === S.SUCCESS;
  ops.push(roP5MinigameSprite(g.setNo, success ? 2 : 1, success ? Math.min(game.clipFrame, 15) : 0,
    end.x, end.y, 'lockpick-end'));
  const pickData = success ? g.sprites.successPick : game.outcome !== undefined
    ? game.outcome === S.FAIL_B ? g.sprites.failB : g.sprites.failA
    : g.sprites.pick;
  const pickCut = Math.min(game.clipFrame, g.set.spriteDatas[pickData].cutCount - 1);
  ops.push(roP5MinigameSprite(g.setNo, pickData, pickCut, game.pickX, game.pickY, 'lockpick-pick'));
  if (game.hint) ops.push(roP5MinigameSprite(g.setNo, g.sprites.finger,
    game.hintFrame % g.set.spriteDatas[g.sprites.finger].cutCount, game.pickX, game.pickY, 'lockpick-finger'));
  if (success) ops.push(roP5MinigameSprite(g.setNo, g.sprites.successEnd, game.clipFrame,
    g.endClipHome.x, g.endClipHome.y, 'lockpick-success'));
  if (game.state === S.INTRO || game.state === S.OUTRO) ops.push(roP5MinigameDim(width, height, game.alpha / 100, 'lockpick-fade'));
  return ops;
}
