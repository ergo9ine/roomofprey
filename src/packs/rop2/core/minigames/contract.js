// @ts-check
/** RoP2 MINIGAME HOST CONTRACT — FROZEN. Single source of truth.
 *
 * rop2-vm-core (VM mount seam), rop2-host-integration (app.js wiring), the ten
 * slot modules under this directory, and `src/render/rop2/minigame.js` (the
 * painter) ALL import these names. Nobody may re-type them elsewhere.
 *
 * Derived from `.analysis/rop2/spec-port/minigame.md` (byte-verified against
 * `libroomofprey2.arm32`; the disassembly quotes below settle every divergence
 * with the older `.analysis/rop2/spec-minigames/` docs).
 *
 * Native subsystem map (RoP2):
 *   op20 handoff      EventMgr_tickEvent 0x3fa24/0x3fa6c → MiniGame_LoadMiniGame 0x67ce0
 *   load              MiniGame_LoadRes 0x68810 → MiniGame_Initialize 0x679e8 → SetPop(0)
 *   frame             MiniGame_Render 0x68620 → Process 0x68604 (touch→ONE key) → KeyProc 0x67f98
 *   exit              MiniGame_ExitMiniGame 0x67ee8 (SUC/FAIL switch tables 0x8642c/0x86438)
 */

/**
 * Shared minigame types (JSDoc only — no runtime fields). The flat state
 * envelope is `MiniGameState`; family fields ride alongside it and are
 * reached through `MiniGameLiveState` (the envelope plus an open index).
 * @typedef {object} CtxTimer
 * @property {number} durationMs
 * @property {number} startMs
 * @property {number} accumMs
 * @property {boolean} paused
 * @property {(durationMs: number, now?: number, pauseNow?: number) => CtxTimer} set
 * @property {(now?: number) => CtxTimer} pause
 * @property {(now?: number) => CtxTimer} resume
 * @property {(now?: number) => number} remainingMs
 * @property {(now?: number) => boolean} expired
 * @property {() => CtxTimer} clone
 * @typedef {(lo: number, hi: number) => number} MiniGameRng
 * @typedef {Record<string, any>} DrawOp
 * @typedef {object} MiniGameFrameContext
 * @property {(s: MiniGameState, name: string) => void} [onPopup]
 * @property {(s: MiniGameState, name: string) => void} [onSfx]
 * @property {() => number} [sampleNow]
 * @property {(draw: DrawOp) => void} [draw]
 * @property {any} [policy]
 * @typedef {object} MiniGameState
 * @property {number} slot
 * @property {string} family
 * @property {string} popup
 * @property {boolean} done
 * @property {boolean} success
 * @property {CtxTimer | null} timer
 * @property {string | null} sfx
 * @property {number} [sfxCount]
 * @property {{ success: boolean } | null} exit
 * @property {number} nowMs
 * @property {DrawOp[] | null} [frameOps]
 * @property {number} [frameCount]
 * @property {any} [_patchPolicy]
 * @property {any} [_policy]
 * @property {MiniGameFrameContext | null} [_frameContext]
 * @typedef {MiniGameState & Record<string, any>} MiniGameLiveState
 * @typedef {{ type: 'key', key: number, nowMs?: number }} MiniGameKeyEvent
 * @typedef {{ type: 'tick', nowMs: number, frames: number }} MiniGameTickEvent
 * @typedef {MiniGameKeyEvent | MiniGameTickEvent} MiniGameInputEvent
 * @typedef {{ x: number, y: number, w: number, h: number }} MiniGameZone
 * @typedef {object} MiniGameSlotParams
 * @property {number} [durationMs]
 * @property {number} [rounds]
 * @property {number} [seqLen]
 * @property {number} [hp]
 * @property {number} [penalty]
 * @property {number} [zoneStart]
 * @property {number} [zoneWidth]
 * @typedef {object} MiniGameCreateCtx
 * @property {number} [slot]
 * @property {number[]} [answer]
 * @property {MiniGameRng} [rng]
 * @property {number[]} [tiles]
 * @property {number} [nowMs]
 * @property {any} [meta]
 * @property {number} [gameFrameCount]
 * @property {number} [frameCount]
 * @property {number} [pauseNowMs]
 * @property {any} [policy]
 * @typedef {ReturnType<typeof import('../patches/policy.js').createRoP2PatchPolicy> | null} RoP2PatchPolicyArg
 * @typedef {{ state: MiniGameLiveState, done: boolean, success: boolean }} MiniGameStepResult
 */

/* ------------------------------------------------------------------ keys -- */

/** Virtual key codes — the ONLY thing KeyProc consumes (_iKeyCode 0xa16b0;
 *  model cited at MiniGame_KeyProc 0x67f98, EventMgr key press latch
 *  MiniGame_KeyPressed 0x640d4 `if (_iKeyCode === NOKEY) _iKeyCode = key` —
 *  exactly ONE key latched per frame). Negative = function key, printable =
 *  keypad char code routed as an integer. */
export const KEY = Object.freeze({
  UP: -1,        // '2' 0x32 alias (per-family, see each module's play branch)
  DOWN: -2,      // '8' 0x38
  LEFT: -3,      // '4' 0x34
  RIGHT: -4,     // '6' 0x36
  OK: -5,        // '5' 0x35 — in Digi '5' is a DIGIT first (0x6846c catches digits first)
  CLR: -16,      // 0xF0 cancel
  STAR: 0x2a, HASH: 0x23,
  D0: 0x30, D1: 0x31, D2: 0x32, D3: 0x33, D4: 0x34,
  D5: 0x35, D6: 0x36, D7: 0x37, D8: 0x38, D9: 0x39,
});

/** NOKEY sentinel — `_iKeyCode` empty value (0x67fa4: `mvn r3,#0x2700 / sub r3,r3,#0xe` = 0xFFFFD8F1). */
export const NOKEY = 0xFFFFD8F1 | 0; // −9999 as int32

/** The popup gate alphabet. INTRO and RESULT accept ONLY these three keys;
 *  every other key is silently consumed (NO alias, NO 'any key', NO '2'/UP):
 *    0x68098 `cmn r0,#5 / cmpne r0,#0x35 / bne #0x68118`
 *    0x68118 `cmn r0,#0x10 / bne #0x68094 (return, no action)`
 *    0x680e8 `cmn r0,#5 / cmpne r0,#0x35 / bne #0x68124`
 *    0x68124 `cmn r0,#0x10 / bne #0x68104 (consume, NO exit)`
 *  This refutes spec-minigames README §Shared popup ("any key while 1/2
 *  exits", "OK/CLR/'2'-type closes the intro").
 * @param {number} k
 * @returns {boolean}
 */
export function isGateKey(k) {
  return k === KEY.OK || k === 0x35 || k === KEY.CLR;
}

/* ---------------------------------------------------------------- popup --- */

/** ctx[+4] popup states (`MiniGame_SetPop 0x65bbc`; −1 play, 0 intro card,
 *  1 success card, 2 failure card). `POPUP_VALUE` is the native byte. */
/** @type {Readonly<Record<string, string>>} */
export const POPUP = Object.freeze({
  PLAY: 'play', INTRO: 'intro', SUCCESS: 'success', FAILURE: 'failure',
});
/** @type {Readonly<Record<string, number>>} */
export const POPUP_VALUE = Object.freeze({ play: -1, intro: 0, success: 1, failure: 2 });

/** SetPop 0x65bbc semantics:
 *  − no-op when unchanged (0x65be0 `cmp r2,r0 / beq return`);
 *  − SetPop(−1) is a BARE STORE: it does NOT resume any timer (0x65c20) — the
 *    intro branch explicitly calls MiniGame_TimerPause(0) first for the four
 *    timed slots 4/6/8/9 (0x680a4/0x68130: `cmp r3,#6/#9/#4/#8 … bl TimerPause(0)`);
 *  − SetPop(0|1|2) pauses BOTH the GameFrame (room) timer and the ctx timer
 *    (0x65c24 `bl GameFrame_TimerPause / bl MiniGame_TimerPause`);
 *  − SetPop(1|2) also plays `SM_PlayEff(0,0)` = snd/S_EFF_00 (0x65c28→0x7156c). */
export const SFX_RESULT = 'snd/S_EFF_00'; // cited SetPop 0x65c28/SM_PlayEff 0x7156c

/* -------------------------------------------------- done / outcome shape -- */

/** step() ALWAYS returns this exact shape (frozen field list; test-pinned): */
export const STEP_RESULT_FIELDS = Object.freeze(['state', 'done', 'success']);

/** Outcome vocabulary handed to the VM's resolveMinigame (MiniGame_ExitMiniGame
 *  0x67ee8): r0≠0 → setSwitchEvent(SUC[slot],1) UNCONDITIONALLY; r0==0 →
 *  setSwitchEvent(FAIL[slot],1) SKIPPED when the table byte is −1/0xFF
 *  (0x67f0c `cmn r0,#1 / beq #0x67f24`). The RoP1-style 'return' outcome is NOT
 *  native: the puzzle's CLR is a real ExitMiniGame(0), reported 'failure' with
 *  FAIL[7]=0xFF so no bit latches. 'timeout' is not an outcome either — timed
 *  slots self-resolve to the failure popup inside the family. */
export const OUTCOME = Object.freeze(['success', 'failure']);

/** Per-slot verdict bits, read byte-for-byte from the ELF at 0x8642c/0x86438. */
export const SUC_SWITCH = Object.freeze([51, 52, 53, 54, 55, 57, 58, 60, 61, 63]);
export const FAIL_SWITCH = Object.freeze([0xFF, 0xFF, 0xFF, 0xFF, 56, 0xFF, 59, 0xFF, 62, 64]);

/** Which switch an ExitMiniGame writes: {bit, set} — set=false means the FAIL
 *  entry was 0xFF (bit skipped). Never write a switch from the host; always
 *  route through `session.resolveMinigame({ id: slot, outcome })`.
 * @param {number} slot
 * @param {boolean} success
 * @returns {{ bit: number | null, set: boolean }}
 */
export function exitSwitch(slot, success) {
  if (!Number.isInteger(slot) || slot < 0 || slot > 9) throw new RangeError(`contract: slot ${slot} out of range`);
  const raw = success ? SUC_SWITCH[slot] : FAIL_SWITCH[slot]; // SUC is never 0xFF
  return { bit: raw === 0xFF ? null : raw, set: raw !== 0xFF };
}

/* -------------------------------------------------------- input events ---- */

/** The two input events a slot accepts (contract form; bare numbers and bare
 *  {nowMs} objects are normalized to these by `normalizeInput`):
 *    { type: 'key',  key: <KEY value> }              — virtual key (keyboard or touch-injected)
 *    { type: 'tick', nowMs: <number>, frames: 1 }    — one animation frame
 *  Exactly ONE key per frame is latched (MiniGame_KeyPressed 0x640d4); the
 *  host must never queue two keys into one step.
 *  Pointer input is NOT an event: the host calls
 *  `applyPointer(state, lx, ly, origin?)` (see minigames/touch.js — cites
 *  MiniGame_checkTouchPoint 0x643e8) with lx/ly in LOGICAL 240×400 screen
 *  coords (host: `floor((clientX−rect.left)/rect.width*240)`). `origin`
 *  defaults to MINIGAME_ORIGIN (120,200) — the one constant origin. The walk
 *  mutates cursor state
 *  where the native does (Ana row 0x64864/0x64afc, Puzzle cell
 *  0x64a94) and returns the single injected key or null; a non-null key is
 *  then fed through step as a 'key' event. */
export const INPUT_EVENT_TYPES = Object.freeze(['key', 'tick']);

/**
 * @param {any} input
 * @returns {MiniGameInputEvent | null}
 */
export function normalizeInput(input) {
  if (typeof input === 'number') return { type: 'key', key: input };
  if (input && typeof input === 'object' && input.type === 'key' && typeof input.key === 'number') return input;
  if (input && typeof input === 'object' && input.type === 'tick' && typeof input.nowMs === 'number') {
    return { type: 'tick', nowMs: input.nowMs, frames: Number.isInteger(input.frames) && input.frames > 0 ? input.frames : 1 };
  }
  if (input && typeof input === 'object' && typeof input.nowMs === 'number') {
    return { type: 'tick', nowMs: input.nowMs, frames: Number.isInteger(input.frames) && input.frames > 0 ? input.frames : 1 };
  }
  return null; // unrecognized → consumed with no effect (KeyProc NOKEY path)
}

/* ------------------------------------------------- family/state shape ----- */

/** Every slot module exports EXACTLY these four functions (the mount seam): */
export const FAMILY_METHODS = Object.freeze(['create', 'stepPlay', 'render', 'dispose']);

/** create(ctx) — the exact ctx field set the HOST must supply
 *  (`createMiniGame(slot, ctx)` forwards it; spec Step 2/3):
 *    slot    integer 0..9                       (_iCurMiniIdx, LoadMiniGame 0x67ce0)
 *    answer  number[] | null                    persisted store value (see ANSWER_FIELDS)
 *    rng     function rng(lo, hi) -> int        INCLUSIVE both bounds (UM_Rand 0x75ef0:
 *                                               `rsb r1,r4,r5 / add r1,r1,#1 / umod / add` —
 *                                               refutes the old module's rng(0,10) Timing draw)
 *    tiles   number[16] | undefined             Puzzle only (test seed; default MINI_PUZZLE_ARRAY)
 *    nowMs   number | undefined                 ctx timer start stamp for timed slots
 *  Required-ness per family is enforced by `validateCreateCtx` (named errors):
 *  slots 1/3/5 REQUIRE `answer` (AK_0/DK_0 generated EXACTLY ONCE at
 *  setSwitchEvent(50) — GameData_setSwitchEvent tail 0x41c90 →
 *  MiniGame_Ana_CreateNumber 0x64b34 / MiniGame_Digi_CreateNumber 0x64ca4 →
 *  MiniGame_CreateRanNum 0x64bb8; persisted by save). NEVER fabricate an
 *  answer at launch; slots 4/8/6/9 REQUIRE `rng`. Slot 0/2 default to the
 *  .data statics; slot 7 needs neither. */
export const CREATE_CTX_FIELDS = Object.freeze({
  slot: 'integer 0..9', answer: 'int[] (required 1/3/5)', rng: 'inclusive (lo,hi)->int (required 4/8/6/9)',
  tiles: 'int[16] optional (puzzle)', nowMs: 'number optional (timer start)',
});

/** The persisted answer store (rop2-vm-core / rop2-host-integration owns
 *  generating these ONCE at setSwitchEvent(50) and saving them). Unset = −1
 *  cells (native .data init FF; −1 can never match a 1..9 digit). */
export const ANSWER_FIELDS = Object.freeze({
  ana: { store: 'analogKey0', bytes: 4, staticSlot: 0, staticValue: [1, 2, 3, 4] }, // _iAnalogKey_1 @0x8d4c0; AK_0 @0x8d4bc ff ff ff ff
  digi: { store: 'digitKey0', bytes: 3, staticSlot: 2, staticValue: [9, 6, 1] },    // _iDigitKey_1 @0x8d4c8; DK_0 @0x8d4c4 ff ff ff
});

/** Flat state envelope every slot keeps (test-pinned; boot.js reads popup /
 *  done / success directly). Family fields live alongside; array fields per
 *  family are cloned by `cloneState`. */
export const STATE_FIELDS = Object.freeze(['slot', 'family', 'popup', 'done', 'success', 'timer', 'sfx', 'exit', 'nowMs']);

/** @type {Readonly<Record<string, readonly string[]>>} */
export const FAMILY_ARRAY_FIELDS = Object.freeze({
  Ana: ['digits', 'answer'], Digi: ['digits', 'answer'], Timing: ['mem', 'command', 'flags', 'frames'],
  Clock: ['answer'], Balance: [], Puzzle: ['tiles'],
});

/**
 * @param {MiniGameLiveState} s
 * @returns {MiniGameLiveState}
 */
export function cloneState(s) {
  /** @type {MiniGameLiveState} */
  const c = { ...s, timer: s.timer };
  for (const f of FAMILY_ARRAY_FIELDS[s.family] || []) if (Array.isArray(c[f])) c[f] = c[f].slice();
  return c;
}

/** Intent setters families call from stepPlay / their per-frame renderer
 *  (they never touch done):
 *  setPopup  → MiniGame_SetPop 0x65bbc: a NO-OP when the popup byte already
 *              holds the value (0x65be0 `ldrsb r2,[r3,#4] / cmp r2,r0 / beq
 *              return`) — so a second SetPop(2) neither re-pauses nor replays
 *              the S_EFF_00 cue; SetPop(1|2) pauses the ctx timer and plays it;
 *  setExit   → a direct MiniGame_ExitMiniGame(r0) 0x67ee8 (Clock, Puzzle CLR).
 * @param {MiniGameState} s
 * @param {string} name
 * @returns {void}
 */
export function setPopup(s, name) {
  if (!POPUP[name.toUpperCase()]) throw new RangeError(`contract: unknown popup ${name}`);
  if (s.popup === name) return; // SetPop 0x65be8 beq — unchanged value
  if (name === POPUP.SUCCESS || name === POPUP.FAILURE) {
    // SetPop 0x65bf8 pauses the chapter before the independent ctx read 0x64d18.
    s._frameContext?.onPopup?.(s, name);
    // ORIGINAL-BUG P2-S14-R4-02: the fresh SetPop pause can make Timing success become same-frame failure; also P2-S18-R4-10.
    if (s.timer && !s.timer.paused) s.timer.pause(sampleMiniGameNow(s));
    s.sfx = SFX_RESULT;
    // P2-TC-01: every CHANGED SetPop(1|2) reaches the `bls` playback arm
    // @0x65c10..0x65c18 → SM_PlayEff(0,0) @0x7156c, and the Timing settle
    // frame runs TWO of them (createNum @0x65c40 → SetPop(1) @0x65d18, then
    // drawTimer @0x65d2c → SetPop(2) @0x660a0 when secs==0 — each changes
    // the popup byte so each passes the guard @0x65be0). The scalar sfx
    // cannot hold that multiplicity, so bank one request per transition for
    // the host to drain (the dispatch plays every request: PlayEffSound
    // @0x714f8 → MC_mdaPlay @0x7a60c → clipPlaySoundEx @0x7dca0, no
    // same-effect suppression). Same shape as the RoP3 SetPop mirror.
    s.sfxCount = ((s.sfxCount ?? 0) | 0) + 1;
  }
  s.popup = name; // SetPop strb [r3,#4] @0x65c14
  if (name === POPUP.SUCCESS || name === POPUP.FAILURE) {
    // MiniGame_SetPop @0x65c28..0x65c34 tails into SM_PlayEff(0,0) @0x7156c
    // BEFORE returning to the family renderer, so the cue strictly precedes
    // the rest of that frame's draws (Balance buttons @0x674dc/0x6755c). A
    // hosted frame plays it here, at the SetPop boundary; unhosted steps keep
    // the banked request for the post-frame drain.
    s._frameContext?.onSfx?.(s, name);
  }
}

/** The countdown SECONDS the timed renderers draw AND test — the one clock
 *  rule of slots 4/6/8/9 (Balance_drawTimer 0x669a8..0x66e54, Timing_drawTimer
 *  0x65dd0..0x6609c, byte-identical arithmetic):
 *   elapsed = accum + (paused ? 0 : now − start); remaining = duration − elapsed;
 *   duration ≤ elapsed  → secs 0 (`cmp sb,r3 / bgt` + `cmp r8,r2 / bls` 0x669c4);
 *   else h = trunc(rem/3600000), m = trunc((rem − h·3600000)/60000) (both s16
 *   `lsl/asr #0x10`), secs = u16 trunc((rem − h·… − m·60000)/1000) (0x66df8
 *   `bl __aeabi_ldivmod` by 0x3e8, `lsl/lsr #0x10`).
 *  The verdict/failure branch fires on secs == 0 (0x66cb4 / 0x65fb8), i.e. at
 *  remaining < 1000 ms — NOT at remaining ≤ 0 (audit P2-MINI-SECOND-ZERO).
 *  Returns null for an untimed state.
 * @param {CtxTimer | null} timer
 * @param {number} nowMs
 * @param {number} [expiryNowMs]
 * @returns {number | null}
 */
// ORIGINAL-BUG P2-S14-05: MiniGame_Balance_drawTimer @0x66cb4 and Timing_drawTimer @0x65fb8 test integer seconds == 0 instead of remaining ms <= 0
export function displaySeconds(timer, nowMs, expiryNowMs = nowMs) {
  if (!timer) return null;
  const now = Number.isFinite(nowMs) ? nowMs : timer.startMs;
  const elapsed = timer.accumMs + (timer.paused ? 0 : now - timer.startMs);
  // Balance 0x66f30/0x66f58 and Timing 0x660b8/0x660dc read the
  // running clock independently for remaining time and expiry.
  const expiryNow = Number.isFinite(expiryNowMs) ? expiryNowMs : now;
  const expiryElapsed = timer.accumMs + (timer.paused ? 0 : expiryNow - timer.startMs);
  if (timer.durationMs <= expiryElapsed) return 0;
  const rem = timer.durationMs - elapsed;
  /** @param {number} v @returns {number} */
  const s16 = (v) => (v << 16) >> 16;
  const h = s16(Math.trunc(rem / 3600000));
  const r1 = rem - h * 3600000;
  const m = s16(Math.trunc(r1 / 60000));
  const r2 = r1 - m * 60000;
  return Math.trunc(r2 / 1000) & 0xffff;
}
/**
 * @param {MiniGameState} s
 * @param {boolean} success
 * @returns {void}
 */
export function setExit(s, success) { s.exit = { success: !!success }; }

/**
 * One live MC_knlCurrentTime read inside a family renderer.
 * @param {MiniGameState} s
 * @returns {number}
 */
export function sampleMiniGameNow(s) {
  const now = s._frameContext?.sampleNow?.();
  return Number.isFinite(now) ? /** @type {number} */ (now) : s.nowMs;
}

/**
 * Paint each emitted operation before the renderer continues mutating state.
 * @param {MiniGameState} s
 * @param {DrawOp[]} initial
 * @returns {{ ops: DrawOp[], emit: (...draws: DrawOp[]) => void }}
 */
export function miniGameDraws(s, initial) {
  /** @type {DrawOp[]} */
  const ops = [];
  /** @type {(...draws: DrawOp[]) => void} */
  const emit = (...draws) => {
    ops.push(...draws);
    for (const draw of draws) s._frameContext?.draw?.(draw);
  };
  emit(...initial);
  return { ops, emit };
}

/* ------------------------------------------------------ ctx timer model --- */

/** ctx[+0x40..+0x58] timer (MiniGame_TimerSet 0x64d54 / TimerPause 0x64ccc):
 *  fields durationMs/startMs/accumMs/paused; TimerSet writes duration,
 *  start=now, accum=0 and then PAUSES (countdown inert until the intro card is
 *  dismissed); pause adds (now−start) into accum; resume resets start=now;
 *  remaining = duration − accum − (paused ? 0 : now−start).
 *  Per-slot durations (Initialize branches). The Timing pair is decided by
 *  `0x67bd0 cmp r2,#0x04000000 / 0x67bd4 beq 0x67c40`: SLOT 4 takes the SHORT
 *  arm (0x67c48+0x67c50 `mov r0,#0x6100 / add r0,#0xa8` = 25000) and SLOT 8
 *  falls through to the LONG arm (0x67be0+0x67be8 `#0x9c00+#0x40` = 40000)
 *  (audit P2-TIMING-VARIANT — the old table had the two swapped). */
/** @type {Readonly<Record<number, number>>} */
export const TIMER_DURATION_MS = Object.freeze({ 4: 0x61a8, 8: 0x9c40, 6: 0x2710, 9: 0x4e20 }); // 25000/40000/10000/20000
export const TIMED_SLOTS = Object.freeze([4, 6, 8, 9]); // cited 0x67c40 (slot4), 0x67bd8 (slot8), 0x67a94 (slot9), 0x67c8c (slot6)

/* ------------------------------------------------------- screen & art ----- */

/** Screen + origin defaults: _lcdG0xa0d08 +0x4c=240, +0x4e=400
 *  (DM_Initialize 0x37de8: +0x48=0x37e6c→W/2=120, +0x4a=0x37e64→H/2=200).
 *  The room backdrop, the alpha-0x50 wash and every per-slot renderer read
 *  (ox,oy) = lcd+0x48/+0x4a. REFERENCE DEVICE VALUES ONLY: MiniGame_Render's
 *  fills read the words LIVE (ldrsh [r6,#0x4c]/[r6,#0x4e] 0x6867c/0x686c8),
 *  so the painter takes env.lcdW/env.lcdH from the host and uses this only as
 *  the documented fallback (audit painters-bake-240x400, F3). */
export const MINIGAME_SCREEN = Object.freeze({ W: 240, H: 400, DEFAULT_OX: 120, DEFAULT_OY: 200 });

/** MiniGame_Render 0x68620 frame order (frozen — the painter implements EXACTLY this):
 *  1 FillRectRGB(0,0,lcdW,lcdH,black)   0x6867c..0x68690  (LIVE _lcdG words read at 0x6867c/0x68680)
 *  2 DrawImage(room mt ctx+0x20 at ox,oy, flag 0x12)   0x68694..0x686c4  (0x12 is the DRAW FLAG, not an alpha — refutes README "band at alpha 0x12")
 *  3 FillRectAlphaRGB(0,0,lcdW,lcdH, alpha 0x50)       0x686c8..0x686ec  (full-screen wash — refutes README "240×80 band"; words read live at 0x686c8/0x686cc)
 *  4 GameFrame_drawUI                                  0x686f0
 *  5 if backImgIdx ≠ −1: DrawImage(imb ctx+0x10 at ox,oy) 0x686f4..0x68734
 *  6 per-slot renderer                                 0x68738..0x68774
 *  7 popup≠play → DrawPopUp else [resume room timer 0x68790..0x687f8 and] GameFrame_drawTimer(1)   0x6877c..0x687f0 */
export const RENDER_ORDER = Object.freeze([
  'black-fill', 'room-backdrop', 'wash-0x50', 'hud', 'imb-backdrop', 'slot-content', 'popup-or-timer',
]);

/** MiniGame_Render's wash is `DM_FillRectAlphaRGB 0x33d14` — PROVEN percent
 *  domain (inlined `×255/100` fixed-point divide, magic 0x51EB851F>>5, at
 *  0x33d64..0x33de0; _alpha-scales.md): the native `mov ip,#0x50` 0x686e0 is
 *  the PERCENT 80 (effective 0.8), NOT a 0..255 byte. The percent slot has NO
 *  clamp — a byte fed into it wraps non-monotonically (0xff→138), so the old
 *  0x50/0xff (31%) reading was a mis-scaled site, not a dimmer wash.
 *  Field name carries the domain: *Pct → divide by 100 (guard:
 *  src/render/rop2/alpha-domains.js rop2AlphaPct). */
export const WASH_ALPHA_PCT = 0x50; // = 80 percent → 0.80 effective
export const DRAW_FLAG_0x12 = 0x12;      // 0x68678 `mov sb,#0x12`

/** LoadRes 0x68810: bg record = "i/IMG_MINI_%02d" ("%s%02d"0x85e20) with the
 *  per-slot index table at 0x68854..0x68878. Family state sizes 0x68938. */
export const SLOT_BG_INDEX = Object.freeze([0, 0, 2, 2, 4, 5, 6, 7, 4, 6]);
export const STATE_CALLOC = Object.freeze([76, 76, 7, 7, 100, 0, 20, 19, 100, 20]); // slot 5 has NO state @0x689b8

/** @param {number} n @returns {string} */
const pad2 = (n) => String(n).padStart(2, '0');
/** @param {number} slot @returns {string} */
export function bgRecord(slot) { return `i/IMG_MINI_${pad2(SLOT_BG_INDEX[slot])}`; }      // ctx+8
/** @param {number} backImgIdx @returns {string | null} */
export function imbRecord(backImgIdx) { return backImgIdx === -1 ? null : `imb/IMG_MB_${pad2(backImgIdx)}`; } // ctx+0x10
/** @param {number} mapBackImgIdx @returns {string} */
export function roomBackRecord(mapBackImgIdx) { return `mt/IMG_M_${pad2(mapBackImgIdx)}`; } // ctx+0x20

/** Per-family extra art (LoadRes 0x68938..0x689f8, cited in spec-port):
 *  slots 0/1 → sprite s/SPR_MINI_00_0 over atlas i/IMG_MINI_00_0 (state+8);
 *  slots 4/8 → ctx+0x30 i/IMG_STIMER + sprite s/SPR_MINI_04_0 over
 *              i/IMG_MINI_04_0 + keypad gbm i/IMG_MINI_04_T (state+0x5c);
 *  slots 6/9 → ctx+0x30 i/IMG_STIMER + buttons gbm i/IMG_MINI_06_T (state+0xc);
 *  slots 2/3/5/7 → none. i/IMG_MINI_06_T is the two 40×24 ARROW BUTTONS and the
 *  countdown digits are i/IMG_STIMER — INVERTS the spec-minigames asset lists
 *  (index.json slots 4/6/8/9) and the old balance.js/timing.js bindings
 *  (settle: LoadRes `00068960 ... GM_LoadImage (lit0x68ab8 → 0x85ff8 "i/IMG_STIMER")`
 *  and Balance_Render `00067448 ... Gbm state+0xc "i/IMG_MINI_06_T"` at the two
 *  button zones). */
export const SLOT_ART = Object.freeze([
  { slot: 0, bg: 'i/IMG_MINI_00', extras: { sprite: 's/SPR_MINI_00_0', spriteAtlas: 'i/IMG_MINI_00_0' } },
  { slot: 1, bg: 'i/IMG_MINI_00', extras: { sprite: 's/SPR_MINI_00_0', spriteAtlas: 'i/IMG_MINI_00_0' } },
  { slot: 2, bg: 'i/IMG_MINI_02', extras: {} },
  { slot: 3, bg: 'i/IMG_MINI_02', extras: {} },
  { slot: 4, bg: 'i/IMG_MINI_04', extras: { timerStrip: 'i/IMG_STIMER', sprite: 's/SPR_MINI_04_0', spriteAtlas: 'i/IMG_MINI_04_0', gbm: 'i/IMG_MINI_04_T' } },
  { slot: 5, bg: 'i/IMG_MINI_05', extras: {} },
  { slot: 6, bg: 'i/IMG_MINI_06', extras: { timerStrip: 'i/IMG_STIMER', gbm: 'i/IMG_MINI_06_T' } },
  { slot: 7, bg: 'i/IMG_MINI_07', extras: {} },
  { slot: 8, bg: 'i/IMG_MINI_04', extras: { timerStrip: 'i/IMG_STIMER', sprite: 's/SPR_MINI_04_0', spriteAtlas: 'i/IMG_MINI_04_0', gbm: 'i/IMG_MINI_04_T' } },
  { slot: 9, bg: 'i/IMG_MINI_06', extras: { timerStrip: 'i/IMG_STIMER', gbm: 'i/IMG_MINI_06_T' } },
]);

/** Container child pixel sizes, NUMERIC ONLY, from
 *  `.analysis/rop2/assets/manifest.json` (== public/assets2/manifest.json)
 *  records (78..92 region). The validator fails closed against these —
 *  the painter must never guess art. NEVER open the rasters themselves. */
export const ART_CHILD_SIZES = Object.freeze({
  'i/IMG_MINI_00': Object.freeze([Object.freeze([7, 12]), Object.freeze([100, 12]), Object.freeze([7, 12])]),
  'i/IMG_MINI_00_0': Object.freeze([Object.freeze([48, 21]), Object.freeze([48, 21])]),
  'i/IMG_MINI_02': Object.freeze([Object.freeze([22, 22]), Object.freeze([22, 22]), Object.freeze([22, 22]), Object.freeze([25, 25]), Object.freeze([20, 11]), Object.freeze([25, 14]), Object.freeze([108, 16])]),
  'i/IMG_MINI_04': Object.freeze([Object.freeze([169, 35])]),
  'i/IMG_MINI_04_0': Object.freeze([Object.freeze([10, 20]), Object.freeze([10, 23]), Object.freeze([13, 22]), Object.freeze([21, 22]), Object.freeze([23, 22]), Object.freeze([18, 17]), Object.freeze([14, 23]), Object.freeze([13, 24]), Object.freeze([15, 23]), Object.freeze([15, 26]), Object.freeze([17, 25]), Object.freeze([14, 17]), Object.freeze([41, 41]), Object.freeze([22, 29]), Object.freeze([26, 34]), Object.freeze([29, 42]), Object.freeze([36, 46])]),
  'i/IMG_MINI_04_T': Object.freeze(Array.from({ length: 12 }, () => Object.freeze([29, 27]))),
  'i/IMG_MINI_05': Object.freeze([Object.freeze([17, 12]), Object.freeze([17, 12]), Object.freeze([17, 12])]),
  'i/IMG_MINI_06': Object.freeze([Object.freeze([7, 7]), Object.freeze([204, 12])]),
  'i/IMG_MINI_06_T': Object.freeze([Object.freeze([40, 24]), Object.freeze([40, 24])]),
  'i/IMG_MINI_07': Object.freeze(Array.from({ length: 16 }, () => Object.freeze([34, 34]))),
  'i/IMG_STIMER': Object.freeze([Object.freeze([77, 9])]),
  'imb/IMG_MB_00': Object.freeze([Object.freeze([174, 206])]),
  'imb/IMG_MB_01': Object.freeze([Object.freeze([174, 206])]),
  'imb/IMG_MB_03': Object.freeze([Object.freeze([174, 206])]),
  'imb/IMG_MB_05': Object.freeze([Object.freeze([174, 206])]),
});

/* ---------------------------------------------- RESOLVED native geometry --- */

/** IMAGE struct at ctx+0x10 is the imb/IMG_MB_%02d backdrop itself — ctx+0x12/+0x14
 *  are that struct's u16 width/height, filled implicitly by GM_LoadImage 0x4c18c
 *  → GM_LoadImageResID 0x4bfd8 (copies the resource header's 6 leading bytes:
 *  +0 fmt, +1 palCount, +2 u16 W, +4 u16 H — `0004bfe8/4bf f8/4c004/4c010 strb …
 *  #0..#5`; pixel-buffer sizing `ldrh r3,[r4,#4] / ldrh r0,[r4,#2] / mul` 0x4c158
 *  proves the layout). All four existing imbs (_00/_01/_03/_05, manifest records
 *  204..207) are 174x206, so ctx+0x12=174 / ctx+0x14=206 for EVERY slot that has
 *  a backdrop — the index comes from the op20 operand, never the slot id; with
 *  backImgIdx == −1 the load is skipped (`000688d8 cmn r3,#1 / beq #0x688f0`)
 *  and the calloc'd zeros stand. (_resolved-unknowns.md §minigame-ctx-geometry A.) */
export const IMB_FRAME_SIZE = Object.freeze({
  w: 174, h: 206, cite: 'ctx+0x12/+0x14 = imb IMAGE w/h @0x4bfd8 header copy; all imb 174x206 (manifest 204..207); 0x0 when backImgIdx == -1 (LoadRes 0x688d8)',
});

/** Origin (ox,oy) = _lcdG0xa0d08 s16[+0x48]/s16[+0x4a] = (120,200) — screen
 *  centre — for EVERY frame, EVERY slot, EVERY popup state. The ONLY writer in
 *  the whole binary is DM_Initialize 0x37e6c/0x37e64 (240>>1 / 400>>1); a full
 *  .text scan found no other store to +0x48/+0x4a. MainFrame_ElementPointXY
 *  0x5bec8 does NOT publish an origin (it writes −1 into the two touch-coord
 *  globals and installs the point-handler vtable), and MiniGame_Initialize's
 *  centring result ctx+0/ctx+2 (`00067a18 ldrh r0,[r3,#0x12] … / strh r0,[r3]`,
 *  values 33/97 for the 174x206 imb) is a DEAD STORE — no renderer, popup or
 *  touch path ever reads it. The (33,97) that LOOKS like the origin is only the
 *  imb's top-left produced by the centre-anchor flag 0x12 at blit time.
 *  ⇒ backImgIdx changes exactly one thing: whether the imb layer is drawn.
 *  (_resolved-unknowns.md §minigame-ctx-geometry B/C/D.) */
export const MINIGAME_ORIGIN = Object.freeze({ ox: 120, oy: 200, cite: 'DM_Initialize @0x37e6c/0x37e64 sole writer; ElementPointXY @0x5bec8 NOT a writer; ctx+0/+2 @0x67a18 dead store' });

/** Both backdrops blit with DrawImage flag 0x12 = 0x10|0x02 = HCENTER|VCENTER
 *  (GM_CalcAnchor 0x4ad64: x −= w>>1; y −= h>>1, arithmetic shifts = floor)
 *  at exactly (ox,oy) — i.e. centre-anchored at the screen centre. Top-left
 *  convention lives in the painter via src/render/anchors.js applyAnchor
 *  (RoP2 GM_CalcAnchor is byte-identical to RoP1 — §popup-gbm-anchors). */
export const BACKDROP_ANCHOR = 0x12;
/** Centre-anchored backdrop top-left: (120 − floor(w/2), 200 − floor(h/2));
 *  for the 174x206 imb = (33, 97).
 * @param {number} w
 * @param {number} h
 * @returns {{ x: number, y: number }}
 */
export function centerAnchorTopLeft(w, h) {
  return { x: MINIGAME_ORIGIN.ox - (w >> 1), y: MINIGAME_ORIGIN.oy - (h >> 1) };
}

/* --------------------------------------------------------- draw-command --- */

/** Op kinds the family `render(state)` and the painter share. Module ops carry
 *  ORIGIN-RELATIVE integer x/y; the painter (`src/render/rop2/minigame.js`)
 *  translates by the slot origin. `image`/`imageClip`/`effectImage`/
 *  `effectClip`/`cursor` reference art by `src` record + `child` index
 *  (numeric dims pinned in ART_CHILD_SIZES); `sprite` references a parsed
 *  sprite record + atlas; anything else throws in the validator (fail closed). */
export const DRAW_OPS = Object.freeze([
  'fillRect', 'rect', 'strokeRect', 'fillBlend', 'roundRect', 'image', 'imageClip', 'effectImage', 'effectClip',
  'sprite', 'cursor', 'pressFlash', 'finger',
  'blackFill', 'roomBack', 'wash', 'hud', 'imb', 'roomTimer', 'popup',
]);

/** i/IMG_STIMER digit cell width: the timed renderers divide the LIVE image
 *  width by 11 (`ldrh [ctx,#0x32]` × 0xba2e8ba3 >> 3 0x669a8/0x65dd4) and
 *  draw tens / ones / cell 10 — three clips, the 2nd at x+cellW−1, the 3rd at
 *  x+2·cellW−1 (0x66a70/0x66b0c, 0x65ed4/0x65f50). With the pinned 77×9
 *  strip that is 7×9 cells. */
export const STIMER_CELL = Object.freeze({ w: 77 / 11, h: 9, cells: 11 });

/** The three STIMER clips of a countdown readout at origin-relative (x, y)
 *  (plain GM_DrawEffectClip: mirror 0x10, rot 0, scale 100/100, blend 0,
 *  alpha 0xff, gamma 5, anchor 9 — 0x66a1c..0x66a5c).
 * @param {number} x
 * @param {number} y
 * @param {number} secs
 * @returns {DrawOp[]}
 */
export function stimerDigitOps(x, y, secs) {
  const w = STIMER_CELL.w;
  const tens = Math.trunc(secs / 10);
  const ones = secs - tens * 10;
  /** @type {(dx: number, cell: number) => DrawOp} */
  const clip = (dx, cell) => ({ op: 'effectClip', src: 'i/IMG_STIMER', child: 0, anchor: 0x09, x: x + dx, y, clipX: w * cell, clipY: 0, w, h: STIMER_CELL.h, blendMode: 0, alpha255: 0xff });
  return [clip(0, tens), clip(w - 1, ones), clip(2 * w - 1, 10)];
}

/* ----------------------------------------------------- create() ctx guard - */

import { PackError } from '../../../../platform/primitives/errors.js';

/**
 * Enforce CREATE_CTX_FIELDS required-ness (spec Step 3).
 * @param {number} slot
 * @param {MiniGameCreateCtx} ctx
 * @returns {void}
 */
export function validateCreateCtx(slot, ctx) {
  if (slot === 1 || slot === 3 || slot === 5) {
    const field = slot === 3 ? 'digitKey0(answer)' : 'analogKey0(answer)';
    if (!Array.isArray(ctx.answer)) {
      throw new PackError(
        'ROP2_ANSWER_REQUIRED',
        `rop2-minigame: slot ${slot} requires ctx.${field} from the persisted answer store (generated once at setSwitchEvent(50), never fabricated at launch)`,
        { pack: 'rop2', props: { slot, field } },
      );
    }
  }
  if (TIMED_SLOTS.includes(slot) && typeof ctx.rng !== 'function') {
    throw new PackError(
      'ROP2_RNG_REQUIRED',
      `rop2-minigame: slot ${slot} requires ctx.rng — inclusive integer rng(lo,hi) mirroring UM_Rand @0x75ef0`,
      { pack: 'rop2', props: { slot } },
    );
  }
}

/* --------------------------------------------------------- touch contract - */

/** MiniGame_checkTouchPoint 0x643e8 popup shortcut: ctx[+4] is compared
 *  UNSIGNED against 2 (`0006440c ldrsb r3,[r3,#4] / cmp r3,#2 / bls #0x64550`),
 *  so intro/success/failure (0,1,2) → ANY in-frame point injects −5 and stops;
 *  play (−1 → 0xFF unsigned) falls through to the per-slot zone walk
 *  (slot table 0x64430..0x64454). At most ONE key per frame: first hit wins,
 *  walk order is exactly the native code order (see touch.js). */
export const TOUCH_POPUP_KEY = KEY.OK; // 0x64550 `mvn r0,#4 / bl MainFrame_KeyPressed`

/** MainFrame_isPointInZone 0x5ba4c semantics (established at
 *  src/ui/rop2/menu.js:47): INCLUSIVE on all four edges.
 * @param {number} x
 * @param {number} y
 * @param {MiniGameZone} zone
 * @returns {boolean}
 */
// ORIGINAL-BUG P2-S14-02: MainFrame_isPointInZone @0x5ba4c inclusive far edges cause adjacent tiled zones to overlap on boundary pixels
export function pointInZone(x, y, zone) {
  return x >= zone.x && x <= zone.x + zone.w && y >= zone.y && y <= zone.y + zone.h;
}
