// @ts-check
/** GAME-PACK 2 (RoP2) minigame pack — slot registry + shared popup gate.
 *
 *  This is the runtime surface rop2-vm-core and rop2-host-integration mount
 *  against. Every name they need is defined ONCE in `./contract.js` (frozen)
 *  and re-exported here; nobody re-types them.
 *
 *  The shared popup state machine (`MiniGame_KeyProc 0x67f98` ctx[+4] gate,
 *  0x67fcc dispatch; `MiniGame_SetPop 0x65bbc`) is implemented HERE, ahead of
 *  every per-slot handler — the family modules only see PLAY-phase events:
 *    INTRO   only −5 / '5'(0x35) / −16 close it (0x68098/0x68118); for the
 *            timed slots 4/6/8/9 the close first resumes the ctx countdown
 *            (0x68130 TimerPause(0)); SetPop(−1).
 *    PLAY    dispatched by the table 0x68004 to the family handler.
 *    RESULT  only −5 / '5' / −16 exit (0x680e8/0x68124); success = (popup==1);
 *            every other key is silently CONSUMED with no exit (refutes the
 *            README "any key while 1/2 exits").
 *  Exit (state.exit set by a family, or RESULT gate) mirrors
 *  `MiniGame_ExitMiniGame 0x67ee8`: SUC[slot] on success, FAIL[slot] on
 *  failure unless 0xFF, then origin-room reload — the VM applies that in
 *  `resolveMinigame`; this module never writes a switch.
 *
 *  Slot 0 (Ana static, SUC 51) has NO op20 launch site in shipped scripts
 *  (12 sites, args 1..9) — kept implemented for completeness but the host must
 *  treat it as `neverLaunched` (flagged in SLOT_TABLE + a test).
 */
import { create as createAna, stepPlay as playAna, render as renderAna, dispose as disposeAna } from '../../domain/minigames/ana.js';
import { create as createDigi, stepPlay as playDigi, render as renderDigi, dispose as disposeDigi } from '../../domain/minigames/digi.js';
import { create as createTiming, stepPlay as playTiming, render as renderTiming, dispose as disposeTiming } from '../../domain/minigames/timing.js';
import { create as createClock, stepPlay as playClock, render as renderClock, dispose as disposeClock } from '../../domain/minigames/clock.js';
import { create as createBalance, stepPlay as playBalance, render as renderBalance, dispose as disposeBalance } from '../../domain/minigames/balance.js';
import { create as createPuzzle, stepPlay as playPuzzle, render as renderPuzzle, dispose as disposePuzzle } from '../../domain/minigames/puzzle.js';
import {
  KEY, NOKEY, POPUP, SUC_SWITCH, FAIL_SWITCH, ANSWER_FIELDS,
  cloneState, isGateKey, normalizeInput, validateCreateCtx,
  TIMER_DURATION_MS, TIMED_SLOTS, STATE_CALLOC, bgRecord,
} from '../../domain/minigames/contract.js';
import { createCtxTimer } from '../../domain/minigames/timer.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../domain/patches/policy.js';

/**
 * @typedef {{ slot: number, family: string, successBit: number, failBit: number | null, neverLaunched: boolean, tMiniBase: number, stateBytes: number, bg: string, params: import('../../domain/minigames/contract.js').MiniGameSlotParams | null }} MiniGameSlotMeta
 * @typedef {object} MiniGameFamilyHandlers
 * @property {(ctx: import('../../domain/minigames/contract.js').MiniGameCreateCtx) => Record<string, any>} create
 * @property {(s: any, input: import('../../domain/minigames/contract.js').MiniGameInputEvent, policy?: import('../../domain/minigames/contract.js').RoP2PatchPolicyArg) => unknown} stepPlay
 * @property {(s: any, policy?: import('../../domain/minigames/contract.js').RoP2PatchPolicyArg) => import('../../domain/minigames/contract.js').DrawOp[]} render
 * @property {(s?: any) => void} [dispose]
 */

/**
 * @param {import('../../domain/minigames/contract.js').MiniGameLiveState | null | undefined} state
 * @param {import('../../domain/minigames/contract.js').RoP2PatchPolicyArg} [explicit]
 * @returns {NonNullable<import('../../domain/minigames/contract.js').RoP2PatchPolicyArg>}
 */
function resolveMiniPolicy(state, explicit = null) {
  return resolveRoP2PatchPolicy(explicit ?? state?._patchPolicy ?? state?._policy);
}

/**
 * @param {import('../../domain/minigames/contract.js').MiniGameLiveState} s
 * @param {import('../../domain/minigames/contract.js').RoP2PatchPolicyArg} policy
 * @param {() => unknown} fn
 * @returns {unknown}
 */
function withMiniPolicy(s, policy, fn) {
  const hadPatchPolicy = Object.hasOwn(s, '_patchPolicy');
  const prevPolicy = s._patchPolicy;
  s._patchPolicy = policy;
  try {
    return fn();
  } finally {
    if (hadPatchPolicy) s._patchPolicy = prevPolicy;
    else delete s._patchPolicy;
  }
}

export { KEY };
export { SUC_SWITCH, FAIL_SWITCH };
export { POPUP, isGateKey, exitSwitch, MINIGAME_ORIGIN, IMB_FRAME_SIZE, BACKDROP_ANCHOR, centerAnchorTopLeft, MINIGAME_SCREEN, RENDER_ORDER, SLOT_ART, bgRecord, imbRecord, roomBackRecord } from '../../domain/minigames/contract.js';
export { applyPointer, TOUCH_TABLES } from '../../domain/minigames/touch.js';
export { createCtxTimer } from '../../domain/minigames/timer.js';
export { generateAnaAnswer } from '../../domain/minigames/ana.js';
export { generateDigiAnswer } from '../../domain/minigames/digi.js';
export { PUZZLE_START } from '../../domain/minigames/puzzle.js';

export const ANA_STATIC = ANSWER_FIELDS.ana.staticValue;
export const DIGI_STATIC = ANSWER_FIELDS.digi.staticValue;

/** Authoritative per-slot table (spec-port, byte-verified). */
/** @type {ReadonlyArray<MiniGameSlotMeta>} */
export const SLOT_TABLE = Object.freeze([
  { slot: 0, family: 'Ana', successBit: 51, failBit: null, neverLaunched: true, tMiniBase: 0, stateBytes: STATE_CALLOC[0], bg: bgRecord(0), params: null },
  { slot: 1, family: 'Ana', successBit: 52, failBit: null, neverLaunched: false, tMiniBase: 0, stateBytes: STATE_CALLOC[1], bg: bgRecord(1), params: null },
  { slot: 2, family: 'Digi', successBit: 53, failBit: null, neverLaunched: false, tMiniBase: 10, stateBytes: STATE_CALLOC[2], bg: bgRecord(2), params: null },
  { slot: 3, family: 'Digi', successBit: 54, failBit: null, neverLaunched: false, tMiniBase: 10, stateBytes: STATE_CALLOC[3], bg: bgRecord(3), params: null },
  // Timing pair: 0x67bd0 `cmp r2,#0x04000000` / 0x67bd4 `beq 0x67c40` — slot 4
  // takes the SHORT arm (0x67c44 len 3, 0x67c48+0x67c50 25000, 0x67c68 rounds
  // 5, 0x67c70 penalty 2), slot 8 the LONG one (0x67bdc len 5, 0x67be0+0x67be8
  // 40000, 0x67c00 rounds 8, 0x67c08 penalty 4); HP 10 for both (0x67c1c).
  { slot: 4, family: 'Timing', successBit: 55, failBit: 56, neverLaunched: false, tMiniBase: 20, stateBytes: STATE_CALLOC[4], bg: bgRecord(4), params: { durationMs: 25000, rounds: 5, seqLen: 3, hp: 10, penalty: 2 } },
  { slot: 5, family: 'Clock', successBit: 57, failBit: null, neverLaunched: false, tMiniBase: 25, stateBytes: STATE_CALLOC[5], bg: bgRecord(5), params: null },
  { slot: 6, family: 'Balance', successBit: 58, failBit: 59, neverLaunched: false, tMiniBase: 30, stateBytes: STATE_CALLOC[6], bg: bgRecord(6), params: { durationMs: 10000, zoneStart: 30, zoneWidth: 54 } },
  { slot: 7, family: 'Puzzle', successBit: 60, failBit: null, neverLaunched: false, tMiniBase: 35, stateBytes: STATE_CALLOC[7], bg: bgRecord(7), params: null },
  { slot: 8, family: 'Timing', successBit: 61, failBit: 62, neverLaunched: false, tMiniBase: 20, stateBytes: STATE_CALLOC[8], bg: bgRecord(8), params: { durationMs: 40000, rounds: 8, seqLen: 5, hp: 10, penalty: 4 } },
  { slot: 9, family: 'Balance', successBit: 63, failBit: 64, neverLaunched: false, tMiniBase: 30, stateBytes: STATE_CALLOC[9], bg: bgRecord(9), params: { durationMs: 20000, zoneStart: 40, zoneWidth: 34 } },
]);

/** @type {Readonly<Record<string, MiniGameFamilyHandlers>>} */
const FAMILY = Object.freeze({
  Ana: { create: createAna, stepPlay: playAna, render: renderAna, dispose: disposeAna },
  Digi: { create: createDigi, stepPlay: playDigi, render: renderDigi, dispose: disposeDigi },
  Timing: { create: createTiming, stepPlay: playTiming, render: renderTiming, dispose: disposeTiming },
  Clock: { create: createClock, stepPlay: playClock, render: renderClock, dispose: disposeClock },
  Balance: { create: createBalance, stepPlay: playBalance, render: renderBalance, dispose: disposeBalance },
  Puzzle: { create: createPuzzle, stepPlay: playPuzzle, render: renderPuzzle, dispose: disposePuzzle },
});

/**
 * Metadata for a slot. Throws RangeError on out-of-range slot.
 * @param {number} slot
 * @returns {MiniGameSlotMeta}
 */
export function describeSlot(slot) {
  if (!Number.isInteger(slot) || slot < 0 || slot > 9) {
    throw new RangeError(`rop2 minigames: slot must be 0..9, got ${slot}`);
  }
  return SLOT_TABLE[slot];
}

/**
 * Build an initialised state machine for `slot` in the INTRO popup.
 * ctx (contract §CREATE_CTX_FIELDS): rng (inclusive), answer (persisted
 * store), tiles (puzzle), nowMs (timer start), gameFrameCount (live
 * MainFrame[0] seed for the popup blink — LoadMiniGame never resets it).
 * Named errors for a missing answer/rng (validateCreateCtx). Slot 0/2
 * default to the .data statics.
 * @param {number} slot
 * @param {import('../../domain/minigames/contract.js').MiniGameCreateCtx} [ctx]
 * @returns {import('../../domain/minigames/contract.js').MiniGameLiveState}
 */
export function createMiniGame(slot, ctx = {}) {
  const meta = describeSlot(slot);
  validateCreateCtx(slot, ctx);
  const full = { slot, meta, nowMs: Number.isFinite(ctx.nowMs) ? ctx.nowMs : 0, ...ctx };
  const inner = FAMILY[meta.family].create(full);
  const state = /** @type {import('../../domain/minigames/contract.js').MiniGameLiveState} */ (Object.assign({
    slot, family: meta.family, popup: POPUP.INTRO,
    done: false, success: false, exit: null, sfx: null,
    sfxCount: 0, // P2-TC-01: banked SM_PlayEff(0,0) requests (setPopup; drained by the host)
    timer: null, nowMs: full.nowMs,
    frameOps: null, // the per-slot ops the LAST native frame drew (see stepMiniGame)
    // MainFrame[0] mirror (EventMgr_drawDnArrow blink @0x39ed4): seeded from
    // the live session counter — LoadMiniGame @0x67ce0 never resets it, so
    // the blink phase continues across the mount instead of restarting at 0.
    frameCount: Number.isInteger(full.gameFrameCount) ? (/** @type {number} */ (full.gameFrameCount) | 0)
      : Number.isInteger(full.frameCount) ? (/** @type {number} */ (full.frameCount) | 0) : 0,
  }, inner));
  if (TIMED_SLOTS.includes(slot)) {
    state.timer = createCtxTimer(state.nowMs);
    // MiniGame_TimerSet @0x64d54: start = first sample (0x64d70), then the
    // TimerPause(1) tail samples AGAIN (0x64d18) and banks the difference.
    state.timer.set(TIMER_DURATION_MS[slot], state.nowMs,
      Number.isFinite(full.pauseNowMs) ? full.pauseNowMs : state.nowMs);
  }
  if (ctx.policy) state._policy = ctx.policy;
  return state;
}

/**
 * Advance one input. `input` is a KEY (number) or { nowMs, frames } tick, or a
 * typed { type:'key'|'tick' } event (all normalized; see contract §input).
 * Returns the frozen `{ state, done, success }` (STEP_RESULT_FIELDS).
 *
 * FRAME MODEL (MiniGame_Render 0x68620): one native frame is
 *   Process → KeyProc (at most ONE latched key, 0x68654)   ← a 'key' event
 *   per-slot renderer (0x68744..0x68774), which DRAWS and MUTATES — spin and
 *   glyph counters, the Balance sweep + timeout verdict, the Digi OK verdict,
 *   the Puzzle swap and its 2→1→0 command recovery, the Timing round roll and
 *   countdown failure — in EVERY popup state (the renderer is dispatched
 *   before the popup test 0x6877c)                        ← a 'tick' event.
 * A tick therefore runs the family's native renderer and records what that
 * frame drew in `state.frameOps` (renderMiniGame returns it). A key changes
 * state that the NEXT frame draws, so it clears the record; renderMiniGame
 * then previews that next frame on a throw-away copy.
 * @param {import('../../domain/minigames/contract.js').MiniGameLiveState} state
 * @param {any} input
 * @param {import('../../domain/minigames/contract.js').MiniGameFrameContext | null} [frameContext]
 * @returns {import('../../domain/minigames/contract.js').MiniGameStepResult}
 */
export function stepMiniGame(state, input, frameContext = null) {
  const s = cloneState(state);
  if (s.done) return { state: s, done: true, success: s.success };
  const ev = normalizeInput(input);
  if (ev === null) return { state: s, done: false, success: s.success }; // NOKEY consumed
  // MiniGame_KeyProc @0x67fa4..0x67fbc: `_iKeyCode == NOKEY (−9999) → return`
  // before any popup or family dispatch.
  if (ev.type === 'key' && (ev.key | 0) === NOKEY) return { state: s, done: false, success: s.success };
  const policy = resolveMiniPolicy(s, frameContext?.policy);

  if (ev.type === 'tick') {
    if (Number.isFinite(ev.nowMs)) s.nowMs = ev.nowMs;
    s._frameContext = frameContext;
    try {
      withMiniPolicy(s, policy, () => {
        for (let f = 0; f < ev.frames && !s.done; f += 1) {
          FAMILY[s.family].stepPlay(s, { type: 'tick', nowMs: s.nowMs, frames: 1 }, policy);
          // MainFrame_Process @0x5bf9c: old > 1000 wraps to 0 (stepMainFrame parity).
          s.frameCount = ((s.frameCount ?? 0) | 0) > 1000 ? 0 : (((s.frameCount ?? 0) | 0) + 1) | 0;
        }
      });
    } finally {
      delete s._frameContext;
    }
    return { state: s, done: s.done, success: s.success };
  }

  // A key carries the time of the frame whose KeyProc handles it (the intro
  // close's TimerPause(0) @0x68130 stamps MC_knlCurrentTime).
  if (Number.isFinite(ev.nowMs)) s.nowMs = /** @type {number} */ (ev.nowMs);

  // ---- shared popup gate (KeyProc ctx[+4] dispatch @0x67fcc) ----
  if (s.popup === POPUP.INTRO) {
    if (isGateKey(ev.key)) {
      if (s.timer) s.timer.resume(s.nowMs); // 0x68130 TimerPause(0) for 4/6/8/9
      s.popup = POPUP.PLAY;                 // SetPop(-1) @0x65c20
      s.frameOps = null;
    }
    return { state: s, done: false, success: s.success };
  }
  if (s.popup === POPUP.SUCCESS || s.popup === POPUP.FAILURE) {
    if (isGateKey(ev.key)) {
      s.done = true;
      s.success = s.popup === POPUP.SUCCESS; // ExitMiniGame(1|0) @0x680f4
    }
    return { state: s, done: s.done, success: s.success };
  }

  // ---- PLAY: dispatch to the family key handler (table @0x68004) ----
  withMiniPolicy(s, policy, () => {
    FAMILY[s.family].stepPlay(s, ev, policy);
  });
  s.frameOps = null;
  if (s.exit) { s.done = true; s.success = !!s.exit.success; s.exit = null; } // direct ExitMiniGame (clock/puzzle)
  return { state: s, done: s.done, success: s.success };
}

/** Does this frame's MiniGame_KeyProc clear the latched key (`_iKeyCode` :=
 *  NOKEY)? Every arm ends in `str NOKEY` (0x68084/0x680d4/0x68104) EXCEPT
 *  in strict-original the intro card's non-gate key: `cmn r0,#0x10; bne #0x68094`
 *  (0x68118) returns with the key still latched — MiniGame_KeyPressed 0x640d4
 *  then refuses every later key until KeyReleased empties the latch.
 *  Under ROP2-B23 (S13-R7-02), returns true so non-gate keys clear after one pass.
 * @param {import('../../domain/minigames/contract.js').MiniGameLiveState | null | undefined} state
 * @param {number} key
 * @param {{ policy?: import('../../domain/minigames/contract.js').RoP2PatchPolicyArg } | null} [opts]
 * @returns {boolean}
 */
export function miniKeyProcClearsLatch(state, key, opts = null) {
  if (!state || state.done) return true;
  if (state.popup === POPUP.INTRO && !isGateKey(key)) {
    const policy = resolveMiniPolicy(state, opts?.policy);
    return applyRoP2Patch(policy, 'ROP2-B23', 'MiniGame_KeyProc:clear-intro-non-gate-latch', {
      slot: state.slot,
      key,
    });
  }
  return true;
}

/** Deep-enough copy for a draw-plan dry run: array fields, and the countdown
 *  (a previewed SetPop must not pause the live timer).
 * @param {import('../../domain/minigames/contract.js').MiniGameLiveState} state
 * @returns {import('../../domain/minigames/contract.js').MiniGameLiveState}
 */
function dryCopy(state) {
  const c = cloneState(state);
  if (c.timer && typeof c.timer.clone === 'function') c.timer = c.timer.clone();
  return c;
}

/** Produce the slot-content draw-command list for this frame (origin-relative
 *  x/y): exactly what the family's native renderer drew on the last frame, or
 *  — when no frame has run since the last state change — what it WILL draw
 *  on the next one (previewed on a copy; the live state is untouched). The
 *  painter (`src/render/rop2/minigame.js`) wraps these in the full
 *  MiniGame_Render frame order (black → room backdrop → wash → HUD → imb →
 *  content → popup-or-timer readout) and translates by the origin.
 * @param {import('../../domain/minigames/contract.js').MiniGameLiveState} state
 * @returns {import('../../domain/minigames/contract.js').DrawOp[]}
 */
export function renderMiniGame(state) {
  if (Array.isArray(state.frameOps)) return state.frameOps;
  return previewMiniGameFrame(state).ops;
}

/** Run the next native frame on a copy: `{ ops, state }` where `state` is the
 *  post-frame copy (its popup is what MiniGame_Render tests AFTER the per-slot
 *  renderer, 0x6877c — e.g. the Digi/Ana OK verdict frame already shows the
 *  result card).
 * @param {import('../../domain/minigames/contract.js').MiniGameLiveState} state
 * @param {import('../../domain/minigames/contract.js').MiniGameFrameContext | null} [frameContext]
 * @returns {{ ops: import('../../domain/minigames/contract.js').DrawOp[], state: import('../../domain/minigames/contract.js').MiniGameLiveState }}
 */
export function previewMiniGameFrame(state, frameContext = null) {
  const c = dryCopy(state);
  const policy = resolveMiniPolicy(c, frameContext?.policy);
  if (!c.done) {
    withMiniPolicy(c, policy, () => {
      FAMILY[c.family].stepPlay(c, { type: 'tick', nowMs: c.nowMs, frames: 1 }, policy);
    });
  }
  return { ops: Array.isArray(c.frameOps) ? c.frameOps : [], state: c };
}

/**
 * Tear down a mounted game (MiniGame_Finalize 0x67db4). Idempotent.
 * @param {import('../../domain/minigames/contract.js').MiniGameLiveState | null | undefined} state
 * @returns {boolean}
 */
export function disposeMiniGame(state) {
  if (state && state.family && FAMILY[state.family].dispose) FAMILY[state.family].dispose?.(state);
  if (state && state.timer) state.timer.pause(state.nowMs);
  return true;
}
