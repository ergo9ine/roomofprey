// @ts-check
/**
 * Original HandsOn startup splash owner — pure controller (no DOM, no paint).
 *
 * Source basis (local disassembly evidence):
 * - `onStartApp` 0x569e4 calls `LoadFrame_setLoadWhat(2)` unconditionally;
 *   loader type2 loads common + HandsOn assets, internal type3 preloads the
 *   title, and `LoadFrame_Finalize` installs `HandsOnFrame_SetElementFunc`
 *   0x49038 (never TitleFrame directly).
 * - SetElement resets the main process counter to 0 and installs the Null
 *   process, the HandsOn renderer, and NullKey press/release handlers: no
 *   selection model, no OK/Cancel action, no skip handler.
 * - `HandsOnFrame_Render` 0x490cc paints first (full white fill, p/RMH
 *   child4 69x78 at (120,142) anchor 0x11, child5 79x17 at (120,220)
 *   anchor 0x11), then checks the main counter `> 50` (cmp #0x32, bgt):
 *   counter 50 remains, counter 51 finalizes only after that splash draw.
 * - `MainFrame_Process` 0x4e3f8 increments the global counter once per
 *   native process tick, independent of any draw call.
 * - Cadence: `MyTimer_setTimer` 0x56818 ends in `MyTimer_setFrameRateMenu`
 *   0x56760 (20fps, integer 1000/20 = 50ms nominal); `setTimerAfterPaint`
 *   0x56778 subtracts elapsed work with a 30ms floor, so 50ms is nominal,
 *   never an exact real-world guarantee.
 *
 * Browser adaptation (documented, no native change):
 * - The native install can yield a first counter-0 paint inside the loader
 *   process, so the browser counts only after the first ACCEPTED visible
 *   complete splash frame (`notePaintSuccess`): ticks before any successful
 *   presentation never advance the counter and network/decoder delay can
 *   never skip the visible art.
 * - Exactly one cadence step per real scheduled owner tick (50ms nominal,
 *   re-anchored, never a catch-up burst): hidden-tab time advances at most
 *   one step on wakeup and can never skip the entire splash.
 * - No persisted already-seen flag exists anywhere here: the owner is
 *   purely in-memory, created once per page load and retired terminally.
 *   No storage, profile, or settings access of any kind.
 */

export const SPLASH_GROUP = 'p/RMH';
export const SPLASH_CHILD_EA = 4;
export const SPLASH_CHILD_MOBILE = 5;
export const SPLASH_EA_SHA = 'f90adfaa3172dd59a580080158e20070c8671250db8f03ec21a38a1fcfe23126';
export const SPLASH_MOBILE_SHA = '8c56ace87cd16c24c240ca662ad687d84d939de29ac925fae4caf202a149c2e4';
export const SPLASH_EA_W = 69;
export const SPLASH_EA_H = 78;
export const SPLASH_MOBILE_W = 79;
export const SPLASH_MOBILE_H = 17;
/** Native draw positions (logical 240x400) with anchor 0x11 (top/center). */
export const SPLASH_EA_X = 120;
export const SPLASH_EA_Y = 142;
export const SPLASH_MOBILE_X = 120;
export const SPLASH_MOBILE_Y = 220;
export const SPLASH_ANCHOR = 0x11;
/** Native integer anchor math (width>>1): odd widths stay exact. */
export const SPLASH_EA_LEFT = SPLASH_EA_X - (SPLASH_EA_W >> 1);
export const SPLASH_MOBILE_LEFT = SPLASH_MOBILE_X - (SPLASH_MOBILE_W >> 1);
/** Counter threshold: paint always runs first; 50 remains, 51 finishes. */
export const SPLASH_COUNTER_LIMIT = 50;
/** Nominal owner cadence reusing the proven 20fps menu primitive. */
export const SPLASH_CADENCE_MS = 50;

/** True after the owning paint of this counter: remain (<=50). */
export function shouldRemainSplash(/** @type {any} */ counter) {
  if (!Number.isInteger(counter)) throw new TypeError('startup-splash: counter must be an integer');
  return counter <= SPLASH_COUNTER_LIMIT;
}

/** True after the owning paint of this counter: hand off (>50). */
export function shouldFinishSplash(/** @type {any} */ counter) {
  if (!Number.isInteger(counter)) throw new TypeError('startup-splash: counter must be an integer');
  return counter > SPLASH_COUNTER_LIMIT;
}

/**
 * Nominal cadence gate for one scheduled owner tick: true when at least
 * SPLASH_CADENCE_MS elapsed since the last tick. The host re-anchors on
 * every step (no catch-up loop), so a long stall advances exactly one
 * step however large the gap is. Pure.
 */
export function splashTickDue(/** @type {any} */ lastTick, /** @type {any} */ now, /** @type {any} */ cadenceMs = SPLASH_CADENCE_MS) {
  if (!Number.isFinite(lastTick) || !Number.isFinite(now)) return false;
  if (!Number.isFinite(cadenceMs) || cadenceMs <= 0) throw new RangeError('startup-splash: cadence must be positive');
  return now - lastTick >= cadenceMs;
}

/**
 * Mapped-key decision while the splash owns input. The NullKey owner is
 * exclusive: every gameplay/menu action is consumed with no effect. Only
 * the browser chrome aliases (sound/fullscreen) pass through to their
 * existing buttons; everything else (confirm, cancel, chars, keywords,
 * quicksave, cursor-reset, cycle-item, transfer, inventory, minimap,
 * arrows) is inert. Unmapped events (modifiers, editables, IME) never
 * reach here — the host leaves them untouched. Pure.
 */
export function splashKeyDecision(/** @type {any} */ action) {
  if (action === 'sound' || action === 'fullscreen') return 'chrome';
  return 'consume';
}

/**
 * Narrow raw-key route for events `keyActionFor` leaves unmapped (notably
 * ASCII `#`, which must stay inert and never fall through to Digit3
 * item-cycle). Mirrors the existing guard discipline: editing targets,
 * modifier chords, compositions, default-prevented events, repeats, and
 * focused-button Enter/Space activation stay untouched. Returns
 * 'consume' only for a genuine splash-owned raw key. Pack 1 also treats the
 * NumpadSubtract physical code as that same phone '#'. Pure.
 */
function splashEventGuardBlocked(/** @type {any} */ event) {
  if (event.defaultPrevented) return true;
  if (event.ctrlKey === true || event.altKey === true || event.metaKey === true) return true;
  if (event.isComposing) return true;
  return Boolean(event.repeat);
}

function splashTargetGuardBlocked(/** @type {any} */ event) {
  const target = event.target ?? null;
  const tag = String(target?.tagName ?? '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target?.isContentEditable === true) return true;
  return (event.key === 'Enter' || event.key === ' ') && (tag === 'BUTTON' || tag === 'A');
}

function splashIsHashStarKey(/** @type {any} */ ctx) {
  const { event, pack1CodeKeys } = ctx;
  if (event.key === '#' || event.key === '*') return true;
  return pack1CodeKeys === true && event.code === 'NumpadSubtract';
}

export function splashRawKeyRoute(/** @type {any} */ event, /** @type {any} */ pack1CodeKeys = false) {
  if (!event || typeof event !== 'object') return null;
  if (splashEventGuardBlocked(event)) return null;
  if (splashTargetGuardBlocked(event)) return null;
  // S22-K01 rule (1): literal '#'/'*' are the phone's #/* keys on key-down
  // (Shift+3/Shift+8); the plain Digit3/Digit8 keep their digit identity.
  if (!splashIsHashStarKey({ event, pack1CodeKeys })) return null;
  return 'consume';
}

/**
 * Request-identity receipt for splash async work: a preflight or paint
 * captured under one boot token commits only while that token is still
 * the live generation. Pure.
 */
export function splashReceiptCurrent(/** @type {any} */ capturedToken, /** @type {any} */ liveToken) {
  return Number.isInteger(capturedToken)
    && Number.isInteger(liveToken)
    && capturedToken === liveToken
    && capturedToken > 0;
}

/**
 * In-memory exclusive splash owner. Exactly one instance lives per page
 * load; `retire()` is terminal (returning to title later never replays).
 */
export function createStartupSplash(/** @type {any} */ { token = null } = {}) {
  let counter = 0;
  let presented = false;
  /** @type {any} */
  let paintedCounter = null;
  let finished = false;
  let retired = false;

  return {
    /** Boot token captured at install (host generation guard). */
    token,
    /** Current main-process counter (native word0 equivalent). */
    get counter() { return counter; },
    /** At least one accepted visible complete splash frame painted. */
    get presented() { return presented; },
    /** Terminal handoff requested (counter 51 painted). */
    get finished() { return finished; },
    /** Owner released (title installed or boot superseded). */
    get retired() { return retired; },
    /** Exclusive while neither finished nor retired. */
    isActive() { return !finished && !retired; },
    /**
     * Record one ACCEPTED visible complete splash paint of `painted`.
     * Only the exact current counter is accepted; stale/late paints for
     * any other counter are ignored and never mark presentation.
     */
    notePaintSuccess(/** @type {any} */ painted) {
      if (retired || finished) return false;
      if (!Number.isInteger(painted) || painted !== counter) return false;
      presented = true;
      paintedCounter = painted;
      return true;
    },
    /**
     * One native process tick: exactly +1, and only after the first
     * accepted presentation (pre-presentation ticks never count, so slow
     * loads cannot skip the art). Returns the new counter.
     */
    advance() {
      if (retired || finished) return counter;
      if (!presented) return counter;
      counter += 1;
      return counter;
    },
    /** After-paint threshold check for the just-painted counter. */
    shouldFinishAfterPaint(/** @type {any} */ painted) {
      if (!Number.isInteger(painted)) throw new TypeError('startup-splash: painted counter must be an integer');
      return shouldFinishSplash(painted);
    },
    /** Mark the counter-51 splash draw accepted: handoff may proceed. */
    markFinished() {
      if (retired || !presented) return false;
      if (paintedCounter === null || paintedCounter <= SPLASH_COUNTER_LIMIT) return false;
      finished = true;
      return true;
    },
    /** Release/retire the owner terminally (title installed or stale). */
    retire() {
      retired = true;
      return true;
    },
    snapshot() {
      return Object.freeze({
        token, counter, presented, paintedCounter, finished, retired,
      });
    },
  };
}
