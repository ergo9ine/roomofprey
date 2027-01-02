// @ts-check
/** GAME-PACK 4 (RoP4) in-game stopwatch timer MODEL — the pure half of
 *  `GameData::DrawTimer 0x92214` / `GameData::GetCurRemainTime 0x91c44`.
 *
 *  Guest authority (`libroomofprey4.arm32`, words pinned by
 *  `tests/rop4-timer-hud-faithful.test.js` + fixture
 *  `tests/fixtures/rop4-timer-hud-faithful/words.json` and re-asserted by
 *  `tests/rop4-timer-hud-wired.test.js`):
 *
 *  - Arm (`GameData::TimerOn 0x92964`, reached from op44 `SetParam1` 0x2c arm
 *    `0x88768` -> `bl 0x92964`): `TimerOff 0x92044` first (durSs
 *    [gd+0x189a] := -1, expiryEvt [gd+0x189c] := 0xff), then accMs
 *    [gd+0x18a0/+0x18a4] := value*1000 (`strd 0x92984`), armTime
 *    [gd+0x18a8] := currentTime() (`bl 0x97f68 0x92988`, lo `str 0x929b8`,
 *    hi := 0 `str 0x929c0`), baseMs [gd+0x18b0] := 0 (`strd 0x929bc`),
 *    show [gd+0x18b9] := show (`strb 0x929c4`), then `SetRunFlag 0x91cd8`
 *    (gd, 0) then (gd, 1) so runFlag [gd+0x18b8] := 1. Arm-time is a WALL
 *    CLOCK read (never a frame counter).
 *  - Remain (`GameData::GetCurRemainTime 0x91c44`, read every frame from
 *    `DrawTimer 0x92258`): the clock-reading arm subtracts the live
 *    `currentTime()` (`bl 0x97f68 0x91ca4`):
 *    `remaining = (armTime + accMs) - baseMs - now()` (`0x91ca0-0x91cd0`).
 *    This module reduces it to `accMs - (now - armStamp)` by folding the
 *    arm-time into `baseMs` — the native's `baseMs` rides 0 in-port (the op45
 *    precedent), so the lane is free and no new save key is added. The
 *    runFlag!=0 arm (`0x91c60`: `accMs - baseMs`) is the paused/static arm
 *    and is NOT the live read; the HUD is gated on runFlag separately.
 *  - Decomposition (`DrawTimer 0x923fc-0x924b8`): hours = `ms / 3,600,000`
 *    (`0x36ee80`), then the remainder is further split: minutes =
 *    `(ms - hours*3600000) / 60,000` (`0xea60`), seconds = `... / 1,000`
 *    (`0x3e8`), centiseconds = `... / 10` (`0xa`). The glyph readout is
 *    8 columns MM:SS.CC — the HOURS quotient is computed ONLY to strip the
 *    hour off (`mul ip,r3,sl` 0x92420 then the 64-bit `subs`), it is never
 *    displayed, so exactly 1 h reads `00:00.00` (the native quirk; the
 *    corpus timers are <= 180 s).
 *  - Zero handoff (`DrawTimer` expiry branch `0x9286c-0x928f0` -> `b 0x9288c`
 *    -> `0x921d8`): `TimerOff 0x92044`, `EventMgr::StopScript 0x847e8`
 *    (a one-instruction tail `b #0x9fbbc` = `Interpreter::stopScript` — it
 *    KILLS the running script; the earlier "FreeQTE" label was wrong, the
 *    real `EventMgr::FreeQTE 0x8482c` frees the QTE object and is reached
 *    only from the QTE poll `0x8ad84` and the DUR-THRESHOLD arm `0x92908`,
 *    never from the zero handoff), then `CheckAndDoEvent(-1, 3) 0x88eb8`
 *    (event 3 = timeout/death). Paint does NOT linger.
 *  - Dur-threshold arm (`0x92298-0x92370`, H1 `chapter-timer-programmed-
 *    expiry-missing`): with `durSs [gd+0x189a] != -1` (the
 *    `cmn #0x10000 -> beq 0x92854` test `0x922a8`) and live
 *    `remaining <= durSs * 1000` (smulbb `0x922b4`, hi/lo compares
 *    `0x922c4/0x922cc`+`0x928f8`): `TimerPause(1) 0x91cd8 0x922d8`
 *    (folds the running span and pauses: the byte [gd+0x18b8] that TimerOn
 *    leaves at 1 is the PAUSE byte, and it reads 0 while the clock runs,
 *    `0x92264-0x92270`), then the minigame/QTE side (`0x922dc` sb gate ->
 *    FinishMiniGame(false) + stopScript `0x92914-2c`; else QTE-active
 *    `[evmgr+0xba]` -> FreeQTE `0x92908`), then dispatch
 *    `CheckAndDoEvent(-1, s8[gd+0x189c]) 0x88eb8 0x922fc` — WITHOUT
 *    TimerOff; on a dispatch hit the DUR CELL AND EVENT are consumed to -1
 *    (`0x92358-0x92370`), so the event fires EARLY exactly once and the
 *    clock survives to zero later (where the fixed-3 teardown above runs
 *    again). `op46` programs `durSs` at 15 corpus sites (1/10/15/20/30/40/45
 *    s) — all 49 op46 sites program event 3, so the early and zero dispatches
 *    carry the same id; the divergence is the early fire + no-teardown.
 *
 *  Pure: state in, numbers out. No clock is read here — `nowMs` is ALWAYS an
 *  explicit host argument (the VM never calls `Date.now()`); a missing clock
 *  fails closed or freezes the timer, never invents time.
 */

/** Native immediates this model mirrors (word -> meaning, never pixels). */
export const ROP4_TIMER4 = Object.freeze({
  hourMs: 3600000, // 0x36ee80 @0x923fc-0x92400
  minuteMs: 60000, // 0xea60 @0x92428-0x92434
  secondMs: 1000,  // 0x3e8 @0x92460
  csDiv: 10,       // 0xa @0x924b0 (centiseconds = remainder / 10)
  glyphCount: 8,   // 8 DrawImageClip blits @0x9258c..@0x92838
  colonColumn: 10, // mov ip,#0xa @0x925fc
  dotColumn: 11,   // mov ip,#0xb @0x9271c
  expiryEvent: 3,  // mov r2,#3 @0x92200
  durMsDivisor: 1000, // smulbb #0x3e8 @0x922b4 (durSs seconds -> ms threshold)
  native: Object.freeze({
    draw: '@0x92214',
    remain: '@0x91c44',
    clock: '@0x97f68',
    arm: '@0x92964',
    off: '@0x92044',
    runFlag: '@0x91cd8',
    handoff: '@0x921d8',
    stopScript: '@0x847e8', // EventMgr::StopScript = tail b Interpreter::stopScript @0x9fbbc
    freeQte: '@0x8482c',   // EventMgr::FreeQTE (StopScript + free ev+0xbc) — dur-threshold arm @0x92908 ONLY
    minigameLose: '@0x89810', // EventMgr::FinishMiniGame(false) from @0x928d4 (zero arm) / @0x92924 (dur arm)
    stopScriptTail: '@0x9fbbc',
    durCompare: '@0x922a8', // cmn #0x10000 beq @0x92854 (-1 test); hi/lo @0x922c4/@0x928f8
    durFire: '@0x922fc',    // CheckAndDoEvent(-1, s8[gd+0x189c])
    durConsume: '@0x92358', // durSs := -1 AND evt := -1 after a dispatch hit
    checkDoEvent: '@0x88eb8',
    accMs: '#0x18a0',
    armMs: '#0x18a8',
    baseMs: '#0x18b0',
    runCell: '#0x18b8',
    showCell: '#0x18b9',
    durCell: '#0x189a',
    evtCell: '#0x189c',
  }),
});

/** @param {any} what @param {any} msg */
function fail(what, msg) {
  throw new RangeError(`rop4 timer4: ${what} ${msg}`);
}

/** @param {any} v @param {any} what */
function liveInt(v, what) {
  if (!Number.isInteger(v)) fail(what, `${String(v)} is not an integer`);
  return v;
}

/**
 * Arm (`GameData::TimerOn 0x92964`). `durMs` is the programmed duration
 * (`value*1000`, the caller's s16 seconds); `nowMs` is the host's live
 * wall-clock instant at arm (the `bl 0x97f68 0x92988` read). Folds the
 * arm-time stamp into `baseMs` (see the header): the native keeps it in the
 * unbanked `gd+0x18a8` and leaves `baseMs` at 0.
 *
 * Lane meaning (documented change): `insTimer4.baseMs` now carries the arm
 * wall-clock ms stamp; `accMs` stays the programmed duration; `runFlag` := 1;
 * `durSs` := -1 and `expiryEvt` := 0 (the TimerOff-then-program pattern).
 * @returns the mutated insTimer4 state (same object).
 */
/** @param {any} state @param {any} durMs @param {any} nowMs */
export function startTimer4(state, durMs, nowMs) {
  if (!state || typeof state !== 'object') fail('start', 'insTimer4 state object required');
  liveInt(durMs, 'durMs');
  if (durMs < 0) fail('start', `durMs ${durMs} is negative`);
  liveInt(nowMs, 'nowMs');
  state.accMs = durMs;
  state.baseMs = nowMs; // arm stamp (native gd+0x18a8, folded — see header)
  // The raw RUNNING arm primitive (hand-built harness banks): the pause byte
  // `[gd+0x18b8]` and the folded elapsed `[gd+0x18b0]` restart at 0. The VM's
  // op44 does NOT use this (native TimerOn arms PAUSED: `clock4.js timerOn`).
  if ('elapsedMs' in state) state.elapsedMs = 0;
  if ('paused' in state) state.paused = 0;
  state.runFlag = 1;
  state.durSs = -1;
  state.expiryEvt = 0;
  return state;
}

/**
 * Live remaining ms, the `GetCurRemainTime 0x91c44` clock arm:
 * `accMs - (nowMs - baseMs)`. Signed (a spent timer reads negative; the
 * display clamps — see `formatMMSSCC`). `nowMs` must be the host's clock.
 */
/** @param {any} state @param {any} nowMs */
export function remainingMs(state, nowMs) {
  if (!state || typeof state !== 'object') return null;
  liveInt(state.accMs, 'accMs');
  liveInt(state.baseMs, 'baseMs');
  liveInt(nowMs, 'nowMs');
  return state.accMs - (nowMs - state.baseMs);
}

/** `remainingMs(state, nowMs) <= 0` while the stopwatch is armed and running. */
/** @param {any} state @param {any} nowMs */
export function expired(state, nowMs) {
  if (!state || typeof state !== 'object') return false;
  if (state.runFlag !== 1) return false;
  if (!(state.accMs > 0)) return false;
  return /** @type {any} */ (remainingMs(state, nowMs)) <= 0;
}

/** @param {any} n */
function pad2(n) {
  return n < 10 ? `0${n}` : String(n);
}

/**
 * `MM:SS.CC` with the native divisors and truncations
 * (`0x923fc-0x924b8`). Hours are stripped, never shown (the native computes
 * the hour quotient only to subtract it), so exactly 1 h -> `00:00.00`.
 * Negative input clamps to 0 first (the DrawTimer display arm
 * `movlt r0,#0 0x924a8`).
 */
/** @param {any} ms */
export function formatMMSSCC(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) {
    fail('format', `ms ${String(ms)} is not a finite number`);
  }
  let t = Math.max(0, Math.trunc(ms));
  const hours = Math.trunc(t / ROP4_TIMER4.hourMs);
  t -= hours * ROP4_TIMER4.hourMs;
  const minutes = Math.trunc(t / ROP4_TIMER4.minuteMs);
  t -= minutes * ROP4_TIMER4.minuteMs;
  const seconds = Math.trunc(t / ROP4_TIMER4.secondMs);
  t -= seconds * ROP4_TIMER4.secondMs;
  const cs = Math.trunc(t / ROP4_TIMER4.csDiv);
  return `${pad2(minutes)}:${pad2(seconds)}.${pad2(cs)}`;
}

/**
 * The 8 glyph SOURCE columns in draw order (`DrawTimer`'s 8 blits):
 * `[MM tens, MM ones, colon, SS tens, SS ones, dot, CC tens, CC ones]`.
 * Numeric columns are the base-10 digits (0..9); the colon is column 10
 * (`0x925fc`) and the centisecond dot column 11 (`0x9271c`).
 */
/** @param {any} ms */
export function timer4GlyphColumns(ms) {
  const text = formatMMSSCC(ms); // "MM:SS.CC"
  const cols = [];
  for (const ch of text) {
    if (ch === ':') cols.push(ROP4_TIMER4.colonColumn);
    else if (ch === '.') cols.push(ROP4_TIMER4.dotColumn);
    else cols.push(Number(ch));
  }
  if (cols.length !== ROP4_TIMER4.glyphCount) fail('glyphs', `readout ${text} is not 8 glyphs`);
  return cols;
}