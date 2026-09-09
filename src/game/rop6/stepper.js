// RoP6 fixed guest clock ([p6-TK]) — pure, DOM-free, testable.
//
// WHAT THE DEVICE DOES (every cite re-derived on the THEATER guest,
// libmyst2.theater.5579f076.arm32, and the bridge dex/.so; record
// .analysis/rop6/audit/TK1-clock.md):
//  - The guest runs ONE `cGameManager::Run` @0x18f9d0 per GL frame (cGfMain::Run
//    @0x149588 calls it, `bl` @0x1495a2; `cGfMain_Run` @0x1495d0 is the C entry) and
//    EVERY frame-counted mechanic (VM per-tick work, quick-time windows, minigame
//    OnDraw ticks, fades, portrait cuts, effect lifetimes, the screen-rate
//    countdown) advances inside that one call. The rate is fixed at startup:
//    `cGameManager::InitInstance` @0x192364 runs `movs r3,#0x1e` @0x19237c /
//    `movs r2,#1` @0x19237e / `mov r1,r3` @0x192386 / `bl SetGameFps` @0x1923c8
//    = SetGameFps(this, 30, 1). It is the ONLY caller (xref @0x18f6ac = 1) and
//    there is no other writer of the rate: no menu/minigame/movie/title override
//    exists in the binary (see the record, §1).
//  - `SetGameFps` @0x18f6ac stores the rate at +0x20 and virtual-calls slot 6
//    (`ldr r3,[r3,#0x18]` @0x18f6c0 on `gp_TarSystem`) = `cflSystem::SetFps`
//    @0x285674 (a bare `bx lr`), overridden by `cNixSystem::SetFps` @0x297a4c,
//    which derives the PERIOD with an INTEGER division: `mov.w r0,#0x3e8` @0x297a56
//    + `blx 0x80cab8` (= __aeabi_idiv) @0x297a5c -> 1000 / 30 = 33 ms, stored at
//    +0x64 (`str r0,[r4,#0x64]` @0x297a68).
//  - The bridge enforces the same cadence on the host side:
//    `RetailFramePacer` (classes.dex class #64) FRAMES_PER_SECOND = 30,
//    FRAME_PERIOD_MILLIS = 33, FRAME_PERIOD_NANOS = 33,000,000; `pace()` @0x044af0
//    parks `33,000,000 - (now - lastFrameNanos)` ns when positive (and only when
//    `lastFrameNanos != 0`) and re-stamps AFTER the park — one fixed period per
//    frame, never a catch-up burst after a long frame; `reset()` @0x044b40 zeroes
//    the stamp on surface change / resume (`onSurfaceChanged` @0x0421aa,
//    `resumeGuest` @0x0423a6). `onDrawFrame` @0x041e2c skips every frame while the
//    activity is paused. The .so even self-checks the pair: `guestSetFps=30->33ms`
//    (.so @0x12c565) after an isolated `cNixSystem::SetFps(30)` call.
//
// THE PORT'S PROBLEM: the pack-6 host ticked once per requestAnimationFrame
// (60 Hz, 120/144 Hz on many phones, 30 Hz in battery saver), so every
// frame-counted mechanic ran 2x (4x at 120 Hz) too fast. This module is the
// fixed-step accumulator the host wires between rAF and the tick: rAF only
// PRESENTS, the game advances in whole guest frames.
//
// CONTRACT (pack 1's `nextTickAnchor` in src/app.js is the sibling rule):
//  - `step(now)` (now = the rAF timestamp, any monotonic ms clock) returns how
//    many guest ticks are due THIS display frame (0..maxCatchUp).
//  - DRIFT-FREE: the anchor advances by exactly one period per tick it grants
//    (never `= now`), so the average rate is exactly 1000/periodMs whatever the
//    display refresh (144 Hz is not rounded up to 5 display frames per tick).
//  - STALL CLAMP: at most `maxCatchUp` ticks per display frame; a stall longer
//    than that FORGIVES the debt (the anchor jumps to the last period boundary
//    <= now) — no catch-up burst, exactly like the pacer's "no compensation".
//  - PAUSE: `suspend()` (document hidden / activity paused) makes `step` return 0
//    and drops the anchor; the first `step` after `resume()` re-anchors at `now`
//    and grants exactly ONE tick (a fresh start), never a burst of owed ones.
//  - A clock that runs backwards is treated as a re-anchor, never a negative debt.
//
// This file never touches the DOM, timers or globals.

/** cGameManager::InitInstance @0x1923c8 -> SetGameFps(this, 30, 1) @0x18f6ac. */
export const ROP6_GUEST_FPS = 30;

/** cNixSystem::SetFps @0x297a4c: 1000 / fps through __aeabi_idiv @0x80cab8 =
 *  33; the bridge pacer's FRAME_PERIOD_MILLIS (dex class #64) agrees. */
export const ROP6_FRAME_PERIOD_MS = Math.trunc(1000 / ROP6_GUEST_FPS);

/** The per-display-frame catch-up cap (the port's stall clamp). */
export const ROP6_MAX_CATCH_UP = 2;

/** Ticks per real second the guest rate implies (30.30...; the device is 30 at
 *  the vsync-locked 60/120 Hz displays, never above this). */
export const ROP6_NOMINAL_TICKS_PER_SECOND = 1000 / ROP6_FRAME_PERIOD_MS;

function positive(name, value) {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError(`rop6 stepper: ${name} must be a positive finite number (got ${String(value)})`);
  return value;
}

/**
 * Build a fixed-step accumulator.
 * @param {{periodMs?: number, maxCatchUp?: number}} [opts]
 */
export function createRoP6Stepper(opts = {}) {
  const periodMs = positive('periodMs', opts.periodMs ?? ROP6_FRAME_PERIOD_MS);
  const maxCatchUp = Math.max(1, Math.trunc(positive('maxCatchUp', opts.maxCatchUp ?? ROP6_MAX_CATCH_UP)));
  let anchor = null; // nominal time of the most recent tick, same clock as step(now)
  let ticks = 0; // ticks granted since creation (the QA oracle counter)
  let forgiven = 0; // display frames whose owed ticks were dropped by the stall clamp
  let suspended = false;
  let suspends = 0;

  return {
    periodMs,
    maxCatchUp,
    /** Ticks due at this display frame. Never negative, never above maxCatchUp. */
    step(now) {
      const t = Number(now);
      if (!Number.isFinite(t) || suspended) return 0;
      if (anchor === null || t < anchor) {
        // A fresh start (first frame, after resume) or a clock that ran backwards:
        // re-anchor here and run one tick now — never a debt, never a burst.
        anchor = t;
        ticks += 1;
        return 1;
      }
      let due = 0;
      while (due < maxCatchUp && t - anchor >= periodMs) {
        anchor += periodMs;
        due += 1;
      }
      if (t - anchor >= periodMs) {
        // Still owed after the cap: a stall. Forgive it by snapping the anchor
        // to the last period boundary at/below `now` (keeps the phase lattice,
        // so the next tick is due within one period, not after a fresh one).
        anchor = t - ((t - anchor) % periodMs);
        forgiven += 1;
      }
      ticks += due;
      return due;
    },
    /** Hidden / paused: no ticks until resume(); the anchor is dropped. */
    suspend() {
      if (suspended) return;
      suspended = true;
      suspends += 1;
      anchor = null;
    },
    /** Visible again: the next step() re-anchors (one tick, no burst). */
    resume() {
      if (!suspended) return;
      suspended = false;
      anchor = null;
    },
    /** Drop the anchor without counting a suspend (a new scene's clock). */
    reanchor() {
      anchor = null;
    },
    get ticks() { return ticks; },
    get forgiven() { return forgiven; },
    get suspended() { return suspended; },
    get suspends() { return suspends; },
    get anchor() { return anchor; },
  };
}

/**
 * A monotonic ms clock for `createRoP6PlayLoop({ now })` that advances exactly
 * ONE guest frame period per call. The loop calls `now()` once per `tick()`
 * (boot.js: the pinned-constant probe at construction makes two calls, then
 * `Math.trunc(Number(now()))` per tick), so the VM's time-unit delay waiter
 * (op121 -> vm.js `pollDelay`: `now - start >= ms`; native EventDelay::ProcDelayT
 * THEATER @0x1b07a0) runs in GUEST time: a 1000 ms wait resolves after
 * ceil(1000 / 33) = 31 ticks whatever the display refresh. ([p6-VD] the VM now
 * stores the op121 operand x 1000 like SetDelayT @0x1b061c — TK1-clock.md F1,
 * VD1-vm-time.md — so a shipped 1 s wait is those 31 ticks.) Without a host
 * clock the loop falls back to the same +33 ms/tick default ([p6-VD]; it was
 * +16 ms, calibrated to a 60 Hz rAF and 2.06x slow at 30 Hz).
 * Two consecutive reads always differ, so the loop's "pinned constant" probe
 * keeps the clock.
 */
export function createRoP6TickClock({ startMs = 1000, periodMs = ROP6_FRAME_PERIOD_MS } = {}) {
  positive('periodMs', periodMs);
  let ms = Number.isFinite(startMs) ? startMs : 0;
  return {
    now() {
      ms += periodMs;
      return ms;
    },
    get ms() { return ms; },
  };
}
