// @ts-check
import { applyRoP4Patch } from './patches/policy.js';

/** GAME-PACK 4 (RoP4) native GameData clock family — the exact cell machine of
 *  the guest's timer / ins-timer / play-time routines (audit 2026-10-01,
 *  `[rop4-parity-saves]`).
 *
 *  Every function below is the TRANSCRIPTION of one guest routine
 *  (`libroomofprey4.arm32`), replayed bit-for-bit against the real instruction
 *  words by `tools/rop-audit/rop4-clock-cpu.py` ->
 *  `tests/fixtures/rop4-parity-saves/clock-vectors.json` (2040 recorded steps,
 *  `tests/rop4-parity-saves.test.js`):
 *
 *   - `GameData::TimerOn 0x92964`      -> `timerOn`   (TimerOff, limit store,
 *     stamp := GameImpl::getAppTime 0x97f68, elapsed := 0, show store, then
 *     `TimerPause(0)` and `TimerPause(1)` — the timer is ARMED PAUSED: only an
 *     `AllTimerPause(0)` (GameFrame::Process state 3 `0x96850`), the minigame
 *     start `0x89548` or the QTE poll `0xc55ac` ever runs it).
 *   - `GameData::TimerPause 0x91cd8`   -> `timerPause` (gate: limit > 0 signed;
 *     cell `[gd+0x18b8]` is a PAUSED byte, 1 = frozen; resume restamps, pause
 *     folds `elapsed += now - stamp`).
 *   - `GameData::GetCurRemainTime 0x91c44` -> `curRemain` (paused arm
 *     `limit - elapsed`, running arm `limit + stamp - elapsed - now`).
 *   - `GameData::GetTimerLimit 0x914d0` -> `timerLimit` (what the saves store:
 *     `limit - elapsed`, i.e. the REMAINING time of the last fold).
 *   - `GameData::TimerTimePlus 0x920a0` -> `timePlus` (a negative delta whose
 *     magnitude reaches the limit CLAMPS the limit to 0 — never a negative
 *     sum — then dur == -1 -> TimerOff + ret 1, else TimerPause(1) + ret 0).
 *   - `GameData::InsTimerOn 0x91bd8` / `InsTimerPause 0x91b28` /
 *     `InsTimerOff 0x91564` / `ProcInsTimer 0x91e4c` /
 *     `GetCurRemainInsTime 0x91a94` / `GetInsTimerLimit 0x915a0`.
 *   - `GameData::StartPlayTime 0x91a60` (stamp, then PausePlayTime(1): the play
 *     clock starts PAUSED) / `PausePlayTime 0x919ac` (100 h cap
 *     0x15752618 on every fold) / `InitPlayTime 0x915d0`.
 *   - `GameData::AllTimerPause 0x91d88` -> `allTimerPause`.
 *
 *  The clock is `GameImpl::getAppTime 0x97f68` = `MC_knlCurrentTime` minus the
 *  app-pause offset (`SDKMIDlet::pauseApp 0x74170` / `resumeApp 0x74350`
 *  accumulate every background gap), a REAL millisecond clock — never a frame
 *  counter. Callers pass it as `now` (a non-negative integer of ms).
 *
 *  Pure: state in, state out; no DOM, no Date.now.
 */

export const ROP4_PLAYTIME_CAP_MS = 0x15752618; // 360000000 = 100 h (0x91a10 / 0x91a4c literal)

/** The native cells (gd offsets in the comments). */
export function createClock4() {
  return {
    dur: 0, // s16 [+0x189a]
    evt: 0, // u8  [+0x189c]
    limit: 0, // u64 [+0x18a0]
    stamp: 0, // u32 [+0x18a8]
    stampHi: 0, // u32 [+0x18ac]
    elapsed: 0, // u64 [+0x18b0]
    pause: 0, // u8  [+0x18b8]  (1 = paused)
    show: 0, // u8  [+0x18b9]
    pstamp: 0, // u32 [+0x1888] play-time stamp
    pacc: 0, // u64 [+0x1890] play-time accumulator (ms)
    ppause: 0, // u8  [+0x1898]
    ievt: 0, // u8  [+0x190c]
    ilimit: 0, // u64 [+0x1910]
    istamp: 0, // u32 [+0x1918]
    ielapsed: 0, // u64 [+0x1920]
    ipause: 0, // u8  [+0x1928]
    iarmed: 0, // u8  [+0x1929]
  };
}

/**
 * @param {any} v
 * @returns {any}
 */
const u32 = (v) => v >>> 0;
/**
 * @param {any} v
 * @returns {any}
 */
const posLimit = (v) => v > 0; // `cmp hi,#0 ble ... bne ... ldr lo / cmp #0 beq` 0x91cec-0x91d84

/** `GameData::TimerInit 0x9147c`. */
/**
 * @param {any} s
 * @returns {any}
 */
export function timerInit(s) {
  s.limit = 0; s.stamp = 0; s.stampHi = 0; s.elapsed = 0; s.show = 0; s.pause = 0;
}

/** `GameData::TimerOff 0x92044` (render teardown tails are host-side). */
/**
 * @param {any} s
 * @returns {any}
 */
export function timerOff(s) {
  timerInit(s);
  s.evt = 0xff;
  s.dur = -1;
}

/** `GameData::TimerPause 0x91cd8`. */
/**
 * @param {any} s
 * @param {any} pause
 * @param {any} now
 * @returns {any}
 */
export function timerPause(s, pause, now) {
  if (!posLimit(s.limit)) return;
  const p = pause ? 1 : 0;
  if (s.pause === p) return;
  s.pause = p;
  if (p === 0) {
    s.stamp = u32(now);
    s.stampHi = 0;
  } else {
    s.elapsed = s.elapsed - (s.stampHi * 4294967296 + s.stamp) + u32(now);
  }
}

/** `GameData::TimerOn 0x92964` (`show` = the stacked byte `strb 0x929c4`). */
/**
 * @param {any} s
 * @param {any} limitMs
 * @param {any} show
 * @param {any} now
 * @returns {any}
 */
export function timerOn(s, limitMs, show, now) {
  timerOff(s);
  s.limit = limitMs;
  s.stamp = u32(now);
  s.stampHi = 0;
  s.elapsed = 0;
  s.show = show & 0xff;
  timerPause(s, 0, now);
  timerPause(s, 1, now);
}

/** `GameData::GetCurRemainTime 0x91c44` (signed 64-bit ms). */
/**
 * @param {any} s
 * @param {any} now
 * @returns {any}
 */
export function curRemain(s, now) {
  if (s.pause !== 0) return s.limit - s.elapsed;
  return s.limit + (s.stampHi * 4294967296 + s.stamp) - s.elapsed - u32(now);
}

/** `GameData::GetTimerLimit 0x914d0`. */
/**
 * @param {any} s
 * @returns {any}
 */
export function timerLimit(s) {
  return s.limit - s.elapsed;
}

/**
 * `GameData::TimerTimePlus 0x920a0`. `deltaSec` is the s8 argument.
 * @returns {{ret:number, pausedUi:boolean}} `ret` the s8 return (0xff -> -1);
 *   `pausedUi` = the `vtable+0x44(-5)` frame call of the TimerPause(1) arm.
 @param {any} s
 @param {any} deltaSec
 @param {any} now
 */
export function timePlus(s, deltaSec, now) {
  const out = { ret: -1, pausedUi: false };
  if (!posLimit(s.limit)) return out;
  const delta = deltaSec * 1000;
  let next;
  if (delta < 0 && !(Math.abs(s.limit % 4294967296) > Math.abs(delta))) {
    next = 0; // `rsbs r6,limit / adds` 0x921b0-0x921bc: -limit + limit
  } else {
    next = s.limit + delta;
  }
  s.limit = next;
  if (next > 0) return out;
  if (s.dur === -1) {
    timerOff(s);
    out.ret = 1;
    return out;
  }
  timerPause(s, 1, now);
  out.pausedUi = true;
  out.ret = 0;
  return out;
}

/** `GameData::InsTimerInit 0x91528`. */
/**
 * @param {any} s
 * @returns {any}
 */
export function insTimerInit(s) {
  s.istamp = 0; s.ielapsed = 0; s.ilimit = 0; s.ipause = 0;
}

/** `GameData::InsTimerOff 0x91564`. */
/**
 * @param {any} s
 * @returns {any}
 */
export function insTimerOff(s) {
  insTimerInit(s);
  s.iarmed = 0;
  s.ievt = 0xff;
}

/** `GameData::InsTimerPause 0x91b28`. */
/**
 * @param {any} s
 * @param {any} pause
 * @param {any} now
 * @returns {any}
 */
export function insTimerPause(s, pause, now) {
  if (!posLimit(s.ilimit)) return;
  const p = pause ? 1 : 0;
  if (s.ipause === p) return;
  s.ipause = p;
  if (p === 0) {
    s.istamp = u32(now);
  } else {
    s.ielapsed = s.ielapsed - s.istamp + u32(now);
  }
}

/** `GameData::InsTimerOn 0x91bd8` (armed paused, like TimerOn). */
/**
 * @param {any} s
 * @param {any} limitMs
 * @param {any} evt
 * @param {any} now
 * @returns {any}
 */
export function insTimerOn(s, limitMs, evt, now) {
  s.ilimit = limitMs;
  s.iarmed = 1;
  s.istamp = u32(now);
  s.ielapsed = 0;
  s.ievt = evt & 0xff;
  insTimerPause(s, 0, now);
  insTimerPause(s, 1, now);
}

/** `GameData::GetCurRemainInsTime 0x91a94`. */
/**
 * @param {any} s
 * @param {any} now
 * @returns {any}
 */
export function curRemainIns(s, now) {
  if (s.ipause !== 0) return s.ilimit - s.ielapsed;
  return s.ilimit + s.istamp - s.ielapsed - u32(now);
}

/** `GameData::GetInsTimerLimit 0x915a0`. */
/**
 * @param {any} s
 * @returns {any}
 */
export function insTimerLimit(s) {
  return s.ilimit - s.ielapsed;
}

/**
 * `GameData::ProcInsTimer 0x91e4c`: armed gate `[+0x1929]`, then the elapsed
 * arm is chosen by the CHAPTER pause byte `[+0x18b8] == 0` (`0x91e7c-0x91e88`:
 * a native quirk — the ins-timer's OWN pause cell is not consulted), the
 * expiry is `elapsed >= limit` (`0x91eac-0x91f48`).
 * @returns {null|{event:number}} the CheckAndDoEvent(-1, s8 evt) dispatch.
 @param {any} s
 @param {any} now
 @param {any} opts
 */
export function procInsTimer(s, now, opts = {}) {
  if (s.iarmed === 0) return null;
  const useOwnPause = s.ipause !== s.pause
    && applyRoP4Patch(opts?.patchPolicy, 'ROP4-B13', 'clock.procInsTimerPause', { ipause: s.ipause, chapterPause: s.pause });
  const paused = useOwnPause ? s.ipause !== 0 : s.pause !== 0;
  const elapsed = !paused ? s.ielapsed - s.istamp + u32(now) : s.ielapsed;
  if (s.ilimit > elapsed) return null;
  const ev = s.ievt > 127 ? s.ievt - 256 : s.ievt;
  insTimerOff(s);
  return { event: ev };
}

/** `GameData::InsTimerTimePlus 0x91f54` (same shape as TimerTimePlus). */
/**
 * @param {any} s
 * @param {any} deltaSec
 * @param {any} _now
 * @returns {any}
 */
export function insTimerTimePlus(s, deltaSec, _now) {
  /** @type {any} */
  const out = { fired: null };
  const delta = deltaSec * 1000;
  let next;
  if (delta < 0 && !(Math.abs(s.ilimit % 4294967296) > Math.abs(delta))) next = 0;
  else next = s.ilimit + delta;
  s.ilimit = next;
  if (next > 0) return out;
  const ev = s.evt > 127 ? s.evt - 256 : s.evt; // gd+0x189c (native reads the CHAPTER event cell: 0x91fb4)
  out.fired = { event: ev };
  insTimerOff(s);
  return out;
}

/** `GameData::StartPlayTime 0x91a60`. */
/**
 * @param {any} s
 * @param {any} now
 * @returns {any}
 */
export function playStart(s, now) {
  // `str r0,[gd+0x1888]` + hi := 0, then `mov r1,#1; b PausePlayTime` 0x91a7c-0x91a90:
  // the play clock starts PAUSED (the frame Resume / AllTimerPause(0) runs it).
  s.pstamp = u32(now);
  playPause(s, 1, now);
}

/** `GameData::PausePlayTime 0x919ac` (100 h cap on every fold). */
/**
 * @param {any} s
 * @param {any} pause
 * @param {any} now
 * @returns {any}
 */
export function playPause(s, pause, now) {
  const p = pause ? 1 : 0;
  if (s.ppause === p) return; // `cmp r2,r1; beq 0x91a44`
  s.ppause = p;
  if (p === 0) {
    s.pstamp = u32(now);
    return;
  }
  s.pacc = s.pacc - s.pstamp + u32(now);
  if (s.pacc > ROP4_PLAYTIME_CAP_MS) s.pacc = ROP4_PLAYTIME_CAP_MS;
}

/** `GameData::InitPlayTime 0x915d0`. */
/**
 * @param {any} s
 * @returns {any}
 */
export function playInit(s) {
  s.pacc = 0;
}

/** `GameData::InitTimerTick 0x91500`. */
/**
 * @param {any} s
 * @returns {any}
 */
export function initTimerTick(s) {
  if (s.dur <= 0) {
    s.evt = 0xff;
    s.dur = -1;
  }
}

/** `GameData::AllTimerPause 0x91d88`. */
/**
 * @param {any} s
 * @param {any} pause
 * @param {any} now
 * @returns {any}
 */
export function allTimerPause(s, pause, now) {
  if (pause) {
    timerPause(s, 1, now);
    insTimerPause(s, 1, now);
    playPause(s, 1, now);
    return;
  }
  if (s.pause !== 0) timerPause(s, 0, now);
  if (s.ipause !== 0) insTimerPause(s, 0, now);
  if (s.ppause !== 0) playPause(s, 0, now);
}

/* ===================== views over the port's banked cells ===================== */

/**
 * @param {any} obj
 * @param {any} key
 * @param {any} arg2
 * @returns {any}
 */
function accessor(obj, key, { dflt = 0, wrap = (/** @type {any} */ v) => v } = {}) {
  return {
    get: () => (obj[key] === undefined || obj[key] === null ? dflt : obj[key]),
    /**
     * @param {any} v
     * @returns {any}
     */
    set: (v) => { obj[key] = wrap(v); },
  };
}

/**
 * @param {any} map
 * @returns {any}
 */
function viewOf(map) {
  const view = {};
  for (const [k, a] of Object.entries(map)) {
    Object.defineProperty(view, k, { get: a.get, set: a.set, enumerable: true });
  }
  return view;
}

/**
 * The native chapter-timer cells (`gd+0x189a..0x18b9`) over the port's
 * `insTimer4` bank: `accMs` is the limit `[+0x18a0]`, `baseMs` the stamp
 * `[+0x18a8]`, `elapsedMs` `[+0x18b0]`, `paused` the pause byte `[+0x18b8]`,
 * `durSs` `[+0x189a]`, `expiryEvt` `[+0x189c]`; `show` is the VM's
 * `timerShow4` (`[+0x18b9]`). `runFlag` stays the port's armed marker
 * (limit > 0): it is refreshed by `syncArmed`.
 */
/**
 * @param {any} t
 * @param {any} show
 * @returns {any}
 */
export function chapterClockView(t, show) {
  return viewOf({
    limit: accessor(t, 'accMs'),
    stamp: accessor(t, 'baseMs'),
    stampHi: { get: () => 0, set: () => {} },
    elapsed: accessor(t, 'elapsedMs'),
    pause: accessor(t, 'paused'),
    dur: accessor(t, 'durSs'),
    evt: accessor(t, 'expiryEvt'),
    show: { get: () => show.get(), set: (/** @type {any} */ v) => show.set(v) },
  });
}

/** The native ins-timer cells (`gd+0x190c..0x1929`) over the port's `insTimerB4` bank. */
/**
 * @param {any} b
 * @returns {any}
 */
export function insClockView(b) {
  return viewOf({
    ilimit: accessor(b, 'limitMs'),
    istamp: accessor(b, 'stampMs'),
    ielapsed: accessor(b, 'accMs'),
    ipause: accessor(b, 'paused'),
    iarmed: accessor(b, 'runFlag'),
    ievt: { get: () => (b.eventId === undefined ? 0 : b.eventId & 0xff), set: (/** @type {any} */ v) => { b.eventId = v > 127 ? v - 256 : v; } },
  });
}

/** The play-time cells (`gd+0x1888/0x1890/0x1898`) over the port's `kgame4` lane. */
/**
 * @param {any} kg
 * @returns {any}
 */
export function playClockView(kg) {
  return viewOf({
    pstamp: accessor(kg, 'playStampMs'),
    pacc: accessor(kg, 'playTimeMs'),
    ppause: accessor(kg, 'playPaused', { dflt: 1 }),
  });
}

/** One combined native-cell view (chapter + ins + play) for `allTimerPause`. */
/**
 * @param {any} views
 * @returns {any}
 */
export function composeClockViews(...views) {
  const out = {};
  for (const v of views) {
    for (const k of Object.keys(v)) Object.defineProperty(out, k, /** @type {any} */ (Object.getOwnPropertyDescriptor(v, k)));
  }
  return out;
}
