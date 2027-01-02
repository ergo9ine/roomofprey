// @ts-check
/* GAME-PACK 3 (RoP3) GAMEOVER presentation — the 5-state machine on three
 *  `_eventManager` bytes + the sprite cell, owning the ENTIRE render and
 *  swallowing all input while active. SKELETON forked from
 *  src/render/rop2/gameover.js ('state byte + per-state counter + limit + run
 *  limit+1 frames + transition, QuickSave opened entering state 3, teardown at
 *  state 4'). The per-state CONTENTS are RoP3's and are NOT copied from RoP2:
 *    - 3 DRAWN states (RoP2 had 5 drawn-ish)
 *    - an 18x137 strip (i/IMG_GO_GRA) tiled 14x at alpha 0x7f (NOT RoP2's 2x2
 *      mirrored 122x162 mosaic)
 *    - an alpha FADE-IN 100->60 in state 0
 *    - three sprite actions in state 1 (s/SPR_GOV: cells 8/33/33) drawn from the
 *      i/MGR_GOV children through the shared SP_drawSprite cell blitter
 *    - NO map-15 rewind (EventMgr_initTimeGameOver @0x4194c is a bare `bx lr`)
 *
 *  BUDGET (`.analysis/rop3/spec-port/_unk-anchor-gameover.md` §2): state 0 = 3
 *  frames (alpha 100->80->60), state 1 = 8+33+33 = 74 frames (3 actions once
 *  each), state 2 = 4 frames (alpha 0->40->80->100) => 81 frames before
 *  QuickSave_OnMsgOpen(1). The ending id is taken MOD 100 (§3/§6) and the SAME
 *  reduced value goes to GameData_setSwitchEndOn.
 *
 *  Sources: EventMgr_loadGameOver @0x43914 / _changeStateGameOver @0x41950 /
 *  _drawGameOver @0x442a8 / _drawGra @0x4414c / _freeGameOver @0x43548.
 */

import { ROP3_SCREEN } from '../../domain/data/touch-layout.js';
import { gmAnchorTopLeft } from '../ui/frames.js';
import { paintRoP3TitlePlan } from './title.js';
import { ROP3_LEAF565, dmFillRectRGB, dmFillRectAlphaRGB, paintWidePartOp } from './prim565.js';
import { applyRoP3Patch } from '../../domain/patches/policy.js';

export const ROP3_GAMEOVER_LCD = Object.freeze({
  W: ROP3_SCREEN.W, H: ROP3_SCREEN.H, CX: ROP3_SCREEN.W >> 1, CY: ROP3_SCREEN.H >> 1,
});

/* Art bindings (EventMgr_loadGameOver @0x43914; NUMERIC dims from the manifest,
 *  never viewed). i/IMG_GO_GRA is 18x137 -> tiled W/18+1 = 14x; i/MGR_GOV's
 *  3 children are 63x142, 2x10, 119x25. */
export const ROP3_GAMEOVER_ART = Object.freeze({
  strip: Object.freeze({ name: 'i/IMG_GO_GRA', width: 18, height: 137 }), // 00044178 ldrh sb,[fp,#2]
  sprite: Object.freeze({ definition: 's/SPR_GOV', container: 'i/MGR_GOV' }), // 0004395c
  drawFlags: 0x12, // SP_drawSprite caller flags (0004449c str ip,[sp,#0xc])
});

/** s/SPR_GOV frame counts (parsed exact-EOF at 1295 B; record 948). One
 *  direction each. getMaxFrame(a,0) = cellCount-1 -> 7/32/32; a>=3 -> -1. */
export const ROP3_GAMEOVER_SPRITE = Object.freeze({
  actionCount: 3,
  cells: Object.freeze([8, 33, 33]),
  maxFrames: Object.freeze([7, 32, 32]),
  state1ActionCells: Object.freeze([8, 33, 33]), // maxFrame+1 per action
});

// [p3-G2] audit band-gameover-bake-reference-lcd: EventMgr_drawGra @0x4414c
// derives EVERYTHING from the live display words — graY = `ldrh [lcdG,#0x4a]`
// (CY) `- 0x94` (@0x441a4/@0x441ac/@0x441b8), the top bar's second live
// `sub #0x94` (@0x44250-@0x4426c), and the tile count `__aeabi_uidiv` (@0x44194)
// of the LIVE lcdW word (`ldrsh [lcdG,#0x4c]` @0x44188) over the record's
// LIVE strip width (`ldrh [record,#2]` @0x44178, = 18) `+ 1` (@0x44198) — and
// the state-1 sprite centres on live CX/CY. The old baked 240x400 numbers are
// gone; these functions read the same words the native reads. Nothing here
// bakes 240/400; the constants 18 and 0x94 are the ART width (@0x44178) and
// the native SUB. move-back-means: @0x44188 reads `ldrsh r4,[r7,#0x4c]` — the
// LIVE lcdW word, not a 240 literal.
export const rop3GameOverGraY = (/** @type {any} */ CY) => CY - 0x94; // @0x441ac
export const rop3GameOverTopBarHeight = (/** @type {any} */ CY) => CY - 0x94; // @0x4426c
export const rop3GameOverTileCount = (/** @type {any} */ lcdW, /** @type {any} */ stripWidth) => Math.trunc(lcdW / stripWidth); // @0x44194 (__divsi3); drawGra loops i = 0..count (count+1 tiles @0x44198 add #1)

/* Timing table (EventMgr_drawGameOver @0x442a8). stateLimits are the per-state
 *  r6 bytes; a drawn state runs limit+1 frames EXCEPT state 1 (self-managed). */
const rop3GameOverTileCountSafe = (/** @type {any} */ lcdW, /** @type {any} */ stripWidth = ROP3_GAMEOVER_ART.strip.width) => {
  if (!Number.isInteger(lcdW) || lcdW <= 0) throw new RangeError(`rop3 gameover: live lcdW ${String(lcdW)} required (never baked)`);
  return Math.trunc(lcdW / stripWidth);
};
export const ROP3_GAMEOVER_TIMING = Object.freeze({
  stateLimits: Object.freeze([2, 2, 3, 0, 0]), // r6: s0/s1/s2/s3/s4
  state0Frames: 3, // alpha 100,80,60 (limit 2 -> 3 draws)
  state1Frames: 74, // 8 + 33 + 33 (three actions, tail does NOT ++ for state 1)
  state2Frames: 4, // alpha 0,40,80,100 (limit 3 -> 4 draws)
  preModalFrames: 81, // 3 + 74 + 4 -> QuickSave_OnMsgOpen(1)
  state0Alpha: (/** @type {any} */ counter) => 100 - 20 * counter, // 00044374 mvn #0x13 / mul / add #0x64
  state2Alpha: (/** @type {any} */ counter) => Math.min(40 * counter, 100), // 000443d0 mul #0x28 / cmp #0x64 / movge
  // [p3-G2] band-gameover-bake-reference-lcd: live-derivation helpers (the
  // native reads ldrh [lcdG,#0x4a]/ldrsh [lcdG,#0x4c] and the record's live
  // width every frame — @0x44178/@0x44188-0x441ac/@0x44250-0x4426c). The old
  // baked `graTileCount: ROP3_SCREEN.W / 18 | 0`, `graY:` and
  // `graTopBarHeight:` numbers are gone; move-back-means: @0x44188 reads
  // `ldrsh r4,[r7,#0x4c]` — the LIVE lcdW word, not a 240 literal.
  graTileW: 18, graTileCount: rop3GameOverTileCountSafe, // (lcdW, stripWidth) -> tiles-1 (loop bound, +1 tile drawn @0x44198)
  graY: rop3GameOverGraY, // (CY) -> CY-0x94 (000441ac sub #0x94)
  graAlpha: 0x7f, // 000441e0
  graTopBarHeight: rop3GameOverTopBarHeight, // (CY) -> CY-0x94 (0004426c)
  graTopBarColor: '#474747', // 00044278
  graAnchor: 9, graFlip: 0x10, graScale: [100, 100], graMode: 5,
});

/** The five states (em+0x503): 0/1/2 drawn, 3 save-wait (black only, never
 *  self-advance), 4 free. 0xFF = inactive (not a state). */
export const ROP3_GAMEOVER_STATE = Object.freeze({
  FADE_IN: 0, SPRITES: 1, FADE_OUT: 2, SAVE_WAIT: 3, FREE: 4, INACTIVE: 0xFF,
});

function require(/** @type {any} */ cond, /** @type {any} */ msg) { if (!cond) throw new Error(`rop3 gameover: ${msg}`); }

/** The op18 mod-100 reduction (`_unk-anchor-gameover.md` §3.2 / §6), byte-exact:
 *  `ldrsb` reads the operand as a SIGNED byte -> signed divide-by-100 (C trunc
 *  toward zero) -> `rsb` raw - 100*(raw/100) (= raw % 100) -> `and #0xff`. There
 *  is NO positive normalisation: a negative remainder keeps its two's-complement
 *  byte (raw 137 -> signed -119 -> -119%100 = -19 -> &0xff = 237). The SAME
 *  reduced value is what goes to GameData_setSwitchEndOn (which gates id<=0x1d). */
export function modEndingId(/** @type {any} */ rawByte) {
  require(Number.isInteger(rawByte), `bad ending raw ${rawByte}`);
  const signed = ((rawByte & 0xff) << 24) >> 24; // ldrsb (0004b32c)
  const rem = signed % 100; // signed divide-by-100 + rsb (0004b338-0004b348); JS % truncates toward zero like C
  return rem & 0xff; // 0004b34c and #0xff, stored as a byte
}

/** loadGameOver(0x43914) + changeStateGameOver(0)(0x41950). `endingRaw` is the
 *  op18 raw byte; the machine stores id%100 and hands the SAME reduced value to
 *  setSwitchEndOn (which gates id <= 0x1d). */
export function createRoP3GameOverState(/** @type {any} */ endingRaw, /** @type {any} */ options = {}) {
  const endingId = modEndingId(endingRaw);
  return {
    endingId, // em+0x505 (written @0x4b354, never read natively)
    endingRaw,
    policy: options?.policy ?? null,
    switchEndId: endingId, // the value passed to GameData_setSwitchEndOn
    active: 0, // em+0x503 (0xFF = inactive)
    state: 0, // em+0x503
    counter: 0, // em+0x504
    spriteCell: 0, // _cSprGameOver[0x40]
    spriteAction: 0, // em+0x504 doubles as the action in state 1
    frame: 0,
    modalOpened: false, // QuickSave_OnMsgOpen(1) fired on entry to state 3
    keyAccepted: false, // save modal wrote state 4
    /* null = no modal manager attached (pure-machine use, no pending save);
     *  false = the adapter opened the collection modal and it has NOT reached
     *  step 1 (done); true = step 1 reached, QuickSave_KeyPressed @0x53020 may
     *  write em+0x503 = 4. D3: a key during false is consumed, never accepted. */
    saveDone: null,
    freed: false,
  };
}

/* changeStateGameOver @0x41950: state=s, counter=0, sprite cell=0. */
function changeState(/** @type {any} */ state, /** @type {any} */ s) {
  state.state = s;
  state.counter = 0;
  state.spriteCell = 0;
  state.spriteAction = 0;
}

/* drawGra(0x4414c) ops — the live tile ladder + the #474747 top bar.
 *  [p3-G2] `lcd` carries the LIVE display words {CX,CY,W,H} (the native reads
 *  ldrh [lcdG,#0x4a] / ldrsh [lcdG,#0x4c] every frame) and `stripWidth` the
 *  live record width (`ldrh [record,#2] @0x44178`, 18 in the staged bank).
 *  Defaults keep the 240x400 model; nothing is baked into the loop. */
function drawGraOps(/** @type {any} */ lcd = ROP3_GAMEOVER_LCD, /** @type {any} */ stripWidth = ROP3_GAMEOVER_ART.strip.width) {
  const T = ROP3_GAMEOVER_TIMING;
  const graY = T.graY(lcd.CY); // CY - 0x94 (@0x441a4/@0x441ac)
  const tileCount = T.graTileCount(lcd.W, stripWidth); // @0x44188-0x44194 (live lcdW / live 18)
  /** @type {any[]} */ const ops = [];
  for (let i = 0; i <= tileCount; i += 1) { // i*18 for i in 0..13 -> 14 tiles (@0x44198 add #1)
    const [x, y] = gmAnchorTopLeft(i * stripWidth, graY, stripWidth, ROP3_GAMEOVER_ART.strip.height, T.graAnchor);
    ops.push({ kind: 'gm-strip', x: i * stripWidth, y: graY, topLeft: [x, y], flip: T.graFlip, angle: 0, scale: T.graScale, gray: 0, alpha255: T.graAlpha, mode: T.graMode, anchor: T.graAnchor });
  }
  ops.push({ kind: 'fill', x: 0, y: 0, w: lcd.W, h: T.graTopBarHeight(lcd.CY), color: T.graTopBarColor }); // DM_FillRectRGB over the strip's top margin (@0x4426c live sub #0x94)
  return ops;
}

/* Ordered ops for the frame the snapshot is about to render (drawGameOver
 *  @0x442a8 order). Reads `maxFrames` from the parsed sprite when supplied so
 *  the budget is proven against the real record, not a hardcode. [p3-G2]
 *  `lcd` = the LIVE display words {CX,CY,W,H} (band-gameover-bake-reference-
 *  lcd) and `stripWidth` the live i/IMG_GO_GRA record width (@0x44178); the
 *  defaults keep the 240x400 model pixel-identical.
 */
/**
 * @param {any} state
 */
export function roP3GameOverRenderFrame(state, { maxFrames = ROP3_GAMEOVER_SPRITE.maxFrames, lcd = ROP3_GAMEOVER_LCD, stripWidth = ROP3_GAMEOVER_ART.strip.width } = {}) {
  require(!state.freed, 'freed gameover state renders nothing (teardown already ran)');
  const T = ROP3_GAMEOVER_TIMING;
  /** @type {any[]} */ const draws = [{ kind: 'fill', x: 0, y: 0, w: lcd.W, h: lcd.H, color: '#000000' }];
  /** @type {any} */ let phase;
  if (state.state === ROP3_GAMEOVER_STATE.FADE_IN) {
    phase = 'fade-in';
    draws.push(...drawGraOps(lcd, stripWidth));
    const alpha = T.state0Alpha(state.counter);
    const useSmoothFade = applyRoP3Patch(state?.policy ?? null, 'ROP3-B30', 'gameover:state0Fade', { counter: state.counter });
    const minAlpha = useSmoothFade ? 20 : 60;
    require(alpha >= minAlpha && alpha <= 100, `state0 alpha ${alpha} outside ${minAlpha}..100`);
    draws.push({ kind: 'overlay', x: 0, y: 0, w: lcd.W, h: lcd.H, color: '#000000', alphaPct: alpha });
  } else if (state.state === ROP3_GAMEOVER_STATE.SPRITES) {
    phase = 'sprites';
    const action = state.spriteAction;
    const mx = maxFrames[action] ?? -1;
    require(mx >= 0, `state1 action ${action} maxFrame ${mx} < 0`);
    draws.push({ kind: 'sprite', sprite: 'GOV', action, dir: 0, cell: state.spriteCell, x: lcd.CX, y: lcd.CY, flags: ROP3_GAMEOVER_ART.drawFlags });
    draws.push(...drawGraOps(lcd, stripWidth));
  } else if (state.state === ROP3_GAMEOVER_STATE.FADE_OUT) {
    phase = 'fade-out';
    draws.push({ kind: 'sprite', sprite: 'GOV', action: 2, dir: 0, cell: state.spriteCell, x: lcd.CX, y: lcd.CY, flags: ROP3_GAMEOVER_ART.drawFlags });
    draws.push(...drawGraOps(lcd, stripWidth));
    const alpha = T.state2Alpha(state.counter);
    require(alpha >= 0 && alpha <= 100, `state2 alpha ${alpha} outside 0..100`);
    draws.push({ kind: 'overlay', x: 0, y: 0, w: lcd.W, h: lcd.H, color: '#000000', alphaPct: alpha });
  } else if (state.state === ROP3_GAMEOVER_STATE.SAVE_WAIT || state.state === ROP3_GAMEOVER_STATE.FREE) {
    phase = state.state === ROP3_GAMEOVER_STATE.FREE ? 'dismiss' : 'save-wait';
    // states 3/4 draw only the black fill; the save modal is a separate element.
  } else {
    throw new Error(`rop3 gameover plan: unknown state ${state.state}`);
  }
  return { kind: 'rop3-native-gameover', phase, endingId: state.endingId, state: state.state, counter: state.counter, spriteAction: state.spriteAction, spriteCell: state.spriteCell, frame: state.frame, draws };
}

/** One rendered frame (step machine). `maxFrames` = the parsed sprite's
 *  [getMaxFrame(0,0), (1,0), (2,0)] so the budget tracks the real record. */
export function advanceRoP3GameOver(/** @type {any} */ prev, /** @type {any} */ { maxFrames = ROP3_GAMEOVER_SPRITE.maxFrames, policy = null } = {}) {
  if (prev.freed) return { state: prev, events: [] };
  const state = { ...prev };
  /** @type {any[]} */ const events = [];
  const T = ROP3_GAMEOVER_TIMING;
  state.frame += 1;

  if (state.state === ROP3_GAMEOVER_STATE.FADE_IN) { // 0
    state.counter += 1;
    const useSmoothFade = applyRoP3Patch(policy ?? prev?.policy ?? null, 'ROP3-B30', 'gameover:state0Fade', { counter: state.counter });
    const limit0 = useSmoothFade ? 4 : T.stateLimits[0];
    if (state.counter > limit0) changeState(state, 1);
    return { state, events };
  }
  if (state.state === ROP3_GAMEOVER_STATE.SPRITES) { // 1 — self-managed, tail does NOT ++
    const action = state.spriteAction;
    const mx = maxFrames[action];
    const nextCell = (state.spriteCell + 1) & 0xff; // cell = ret+1
    if (nextCell > mx) { // finish this action
      const nextAction = action + 1;
      if (nextAction > T.stateLimits[1]) { changeState(state, 2); } // counter(=action) > limit -> state 2
      else { state.spriteAction = nextAction; state.spriteCell = 0; state.counter = nextAction; }
    } else {
      state.spriteCell = nextCell;
    }
    return { state, events };
  }
  if (state.state === ROP3_GAMEOVER_STATE.FADE_OUT) { // 2
    state.spriteCell = (state.spriteCell + 1) & 0xff; // action 2 cell advances, NO reset
    state.counter += 1;
    if (state.counter > T.stateLimits[2]) {
      changeState(state, 3);
      state.modalOpened = true;
      events.push('modal-open'); // QuickSave_OnMsgOpen(1) on the transition INTO state 3
    }
    return { state, events };
  }
  if (state.state === ROP3_GAMEOVER_STATE.SAVE_WAIT) { // 3 — black only, NEVER self-advance
    return { state, events };
  }
  if (state.state === ROP3_GAMEOVER_STATE.FREE) { // 4 -> freeGameOver
    state.freed = true;
    state.active = ROP3_GAMEOVER_STATE.INACTIVE;
    events.push('teardown');
    return { state, events };
  }
  return { state, events };
}

/* Save-modal / player dismissal: QuickSave_KeyPressed @0x53020 writes
 *  em+0x503 = 4 ONLY while the collection modal is at step 1 (done) —
 *  `_iSaveStep` 3/2 swallow every key, and `freeGameOver @0x43548` runs only
 *  after state 4. `saveDone === false` means the adapter has the modal open and
 *  incomplete, so the key is consumed (accepted=false); `saveDone === true`
 *  accepts; `saveDone === null` is the pure machine with no manager attached.
 *  Returns { state, accepted }.
 */
/**
 * @param {any} prev
 */
export function roP3GameOverDismiss(prev) {
  if (prev.freed) return { state: prev, accepted: false };
  if (prev.state === ROP3_GAMEOVER_STATE.SAVE_WAIT && prev.saveDone !== false) {
    return { state: { ...prev, state: ROP3_GAMEOVER_STATE.FREE, counter: 0, spriteCell: 0, keyAccepted: true }, accepted: true };
  }
  return { state: prev, accepted: false }; // inert during states 0..2, 4 (and SAVE_WAIT before step 1)
}

/** Pump the machine from load until it hands the save modal, returning the
 *  per-frame DRAWN plans + the alpha ramps + the exact frame QuickSave_OnMsgOpen
 *  fires. The 81 is DERIVED (3+74+4), not asserted from prose. The loop stops
 *  BEFORE rendering the state-3 black frame, so `totalFrames` is the drawn budget.
 */
/**
 * @param {any} opts
 */
export function roP3GameOverRunToModal({ maxFrames = ROP3_GAMEOVER_SPRITE.maxFrames, endingRaw = 0 } = {}) {
  let state = createRoP3GameOverState(endingRaw);
  /** @type {any[]} */ const frames = [];
  /** @type {any[]} */ const state0Alphas = [];
  /** @type {any[]} */ const state2Alphas = [];
  for (let guard = 0; guard < 5000; guard += 1) {
    if (state.state === ROP3_GAMEOVER_STATE.SAVE_WAIT) break; // reached after the drawn budget
    const plan = roP3GameOverRenderFrame(state, { maxFrames });
    frames.push(plan);
    /** @type {any} */ const overlay = plan.draws.find((/** @type {any} */ d) => d.kind === 'overlay');
    if (state.state === ROP3_GAMEOVER_STATE.FADE_IN && overlay) state0Alphas.push(overlay.alphaPct);
    if (state.state === ROP3_GAMEOVER_STATE.FADE_OUT && overlay) state2Alphas.push(overlay.alphaPct);
    const r = advanceRoP3GameOver(state, { maxFrames });
    state = r.state;
    if (r.events.includes('modal-open')) { /* QuickSave_OnMsgOpen(1) fired on this transition */ }
  }
  return {
    frames, state, modalOpened: !!state.modalOpened, modalState: state.state,
    state0Alphas, state2Alphas, totalFrames: frames.length,
    perState: {
      state0: frames.filter((/** @type {any} */ f) => f.state === 0).length,
      state1: frames.filter((/** @type {any} */ f) => f.state === 1).length,
      state2: frames.filter((/** @type {any} */ f) => f.state === 2).length,
    },
  };
}

/** Fail closed: assert the parsed sprite's maxFrames match the budget. A record
 *  that stops short of 3 actions THROWS (the machine would never finish state
 *  1); never renders a silently-stalled gameover. */
export function validateRoP3GameOverSprite(/** @type {any} */ record) {
  if (!record || !record.header) throw new Error('rop3 gameover: s/SPR_GOV record required (fail closed)');
  if (record.header.actionCount !== 3) throw new Error(`rop3 gameover: SPR_GOV actionCount ${record.header.actionCount} != 3`);
  const mf = [0, 1, 2].map((/** @type {any} */ a) => (record.getMaxFrame ? record.getMaxFrame(a, 0) : ROP3_GAMEOVER_SPRITE.maxFrames[a]));
  const want = ROP3_GAMEOVER_SPRITE.maxFrames;
  for (let a = 0; a < 3; a += 1) if (mf[a] !== want[a]) throw new Error(`rop3 gameover: SPR_GOV maxFrame(${a},0)=${mf[a]} != ${want[a]}`);
  const total = want.reduce((/** @type {any} */ n, /** @type {any} */ m) => n + m + 1, 0);
  if (total !== ROP3_GAMEOVER_TIMING.state1Frames) throw new Error(`rop3 gameover: state1 cells ${total} != ${ROP3_GAMEOVER_TIMING.state1Frames}`);
  return { maxFrames: mf, state1Frames: total, preModalFrames: ROP3_GAMEOVER_TIMING.preModalFrames };
}

/* Fail closed BEFORE any canvas write: EventMgr_loadGameOver @0x43914 loads
 *  `i/IMG_GO_GRA` (GM_LoadImage) and `s/SPR_GOV` + `i/MGR_GOV` through
 *  SP_loadSpResS @0x4395c. A missing record THROWS so a blank gameover can
 *  never paint; state 0 has no sprite op, so its i/IMG_GO_GRA check still
 *  governs it (tests/rop3-shell-front.test.js). */
function requireRoP3GameOverAssets(/** @type {any} */ plan, /** @type {any} */ assets) {
  for (const d of plan.draws) {
    if (d.kind === 'gm-strip' && !assets.banks?.['i/IMG_GO_GRA']) throw new Error('rop3 gameover paint: i/IMG_GO_GRA missing (fail closed)');
    if (d.kind === 'sprite') {
      if (!assets.sprites?.GOV) throw new Error('rop3 gameover paint: s/SPR_GOV missing (fail closed)');
      const kids = assets.spriteImages?.GOV;
      if (!Array.isArray(kids) || kids.length === 0 || kids.some((/** @type {any} */ k) => !k)) throw new Error('rop3 gameover paint: i/MGR_GOV missing (fail closed)');
    }
  }
}

/** Canvas painter (validation precedes every canvas write). */
export function paintRoP3GameOverPlan(/** @type {any} */ ctx, /** @type {any} */ plan, /** @type {any} */ assets = {}) {
  require(plan && plan.kind === 'rop3-native-gameover' && Array.isArray(plan.draws), 'not a rop3 gameover plan');
  /** @type {any} */ const audit = { kind: plan.kind, phase: plan.phase, endingId: plan.endingId, frame: plan.frame, ops: [] };
  requireRoP3GameOverAssets(plan, assets);
  ctx.save();
  for (const d of plan.draws) {
    if (d.kind === 'fill') {
      dmFillRectRGB(ctx, d.x, d.y, d.w, d.h, d.color);
      audit.ops.push({ kind: 'fill' });
    } else if (d.kind === 'overlay') {
      dmFillRectAlphaRGB(ctx, d.x, d.y, d.w, d.h, d.alphaPct, d.color);
      audit.ops.push({ kind: 'overlay', alphaPct: d.alphaPct });
    } else if (d.kind === 'gm-strip') {
      const img = assets.banks?.['i/IMG_GO_GRA'];
      if (!img) throw new Error('rop3 gameover paint: i/IMG_GO_GRA missing (fail closed)');
      const [x, y] = gmAnchorTopLeft(d.x, d.y, img.width, img.height, d.anchor);
      // EventMgr_drawGra @0x4414c tiles the strip with GM_DrawEffect @0x44240
      // (flip 0x10 @0x441d8, 100/100 @0x441f0/@0x441f4, blend 0 @0x441f8,
      // alpha 0x7f @0x441e0/@0x441fc, sel 5 @0x441e4, anchor 9 @0x441e8):
      // GM_DrawEffectClip @0x5bd60 sends alpha != 0xff to the 565 blending
      // leaf GM_DrawImageBlendingRotateClip (b @0x5bf70) — the exact
      // rasterizer below, not a canvas-alpha composite (which only agreed
      // over black; the GOV sprite now lies under the strip).
      paintWidePartOp(ctx, {
        op: 'drawEffect', child: 'i/IMG_GO_GRA', left: Math.round(x), top: Math.round(y), boxW: img.width, boxH: img.height,
        mode: d.flip, scale: d.gray, alpha255: d.alpha255, angle: d.angle,
        effectParams: { arg4: d.scale[0], arg5: d.scale[1], arg6: d.angle, arg7: d.alpha255 }, leaf565: ROP3_LEAF565,
      }, img, undefined, 'gameover');
      audit.ops.push({ kind: 'gm-strip', x: Math.round(x), y: Math.round(y) });
    } else if (d.kind === 'sprite') {
      // SP_drawSprite(&_cSprGameOver+8, &_cSprGameOver, action, 0, cell, CX, CY, 0x12):
      // state 1 @0x444a4, state 2 @0x44400 (action = state byte, @0x443bc) — BEFORE
      // EventMgr_drawGra (@0x444b0 / @0x44414). paintRoP3TitlePlan resolves the parts
      // through drawSpriteCell3 (per-part anchor 0x12, wide parts through the exact 565
      // paintWidePartOp) and throws on an out-of-range action or a missing child.
      const r = paintRoP3TitlePlan(ctx, { kind: 'rop3-title', draws: [{ kind: 'sprite', sprite: 'GOV', action: d.action, dir: d.dir ?? 0, cell: d.cell, x: d.x, y: d.y, flags: d.flags }] },
        { sprites: { GOV: assets.sprites.GOV }, spriteImages: { GOV: assets.spriteImages.GOV } });
      audit.ops.push({ kind: 'sprite', action: d.action, cell: d.cell, parts: (/** @type {any} */ (r.audit[0]))?.parts ?? 0 });
    } else throw new Error(`rop3 gameover paint: unknown op ${d.kind}`);
  }
  ctx.restore();
  return audit;
}

/** Ending-unlock side effects the shell must reflect (spec step 17): id <= 0x1d
 *  gates the bit; section 0 -> missionSwitch 4, 1 -> 5, 2 -> 0xE + clearCnt. */
export function endingUnlockCascade(/** @type {any} */ reducedId, /** @type {any} */ getEndSection) {
  const valid = reducedId <= 0x1d;
  /** @type {any} */ const out = { id: reducedId, valid, missionSwitch: null, clearCnt: false };
  if (!valid) return out;
  const section = getEndSection ? getEndSection(reducedId) : 0;
  if (section === 0) out.missionSwitch = 4;
  else if (section === 1) out.missionSwitch = 5;
  else if (section === 2) { out.missionSwitch = 0xe; out.clearCnt = true; }
  return out;
}
