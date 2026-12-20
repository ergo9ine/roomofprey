// @ts-check
/**
 * Pack-5 pure core game manager — `cGameManager::Run` at 0x10b4a0 cadence,
 * canvas/DOM-free and with no imports from the render, ui, or host layers
 * (the only import is the sibling core clock).
 *
 * One `runFrame()` executes the seven ARM32 steps in strict order:
 *   1. `pollInput`    input poll `+0x24`
 *   2. `tickScript`   script VM tick `+0x80` (skipped while `paused`)
 *   3. `tickForms`    `cflUi::ProcessTick` / `foreach_env_run`
 *   4. `drawForms`    `foreach_env_drawproc` + `foreach_env_afterdraw`
 *   5. `drawExtraPop` `DrawExtraPopSpr`
 *   6. `flushAudio`   `cSoundEngineController::Run`
 *   7. `postInput`    input post/flush `+0x20`
 *
 * Each step is an optional injected callback (`phases`). `phasesRun` in
 * the result records every cadence step actually executed, in order,
 * whether or not a callback is registered for it — a missing or
 * non-function hook is a no-op step, not a skipped step — so the
 * 7-step cadence (6 while `paused`, none while suspended) is always
 * assertable from the result alone.
 *
 * The manager only reads `clock.tick` and forwards `pause()` /
 * `resume()` on `suspend()` / `resume()`; it never polls or steps the
 * clock itself (the host loop drives the cadence clock).
 */

import { createRoP5Clock } from './clock.js';

/** Canonical Pack-5 game states. */
export const ROP5_GAME_STATES = Object.freeze(['boot', 'logo', 'title', 'route', 'intro', 'play', 'paused']);

/** Canonical Pack-5 frame phases, in ARM32 `cGameManager::Run` order. */
export const ROP5_GAME_PHASES = Object.freeze(['pollInput', 'tickScript', 'tickForms', 'drawForms', 'drawExtraPop', 'flushAudio', 'postInput']);

/**
 * @typedef {'boot' | 'logo' | 'title' | 'route' | 'intro' | 'play' | 'paused'} Rop5GameState
 */

/**
 * @typedef {'pollInput' | 'tickScript' | 'tickForms' | 'drawForms' | 'drawExtraPop' | 'flushAudio' | 'postInput'} Rop5GamePhase
 */

/**
 * One frame record handed to every phase callback of a frame. Frozen
 * and shared across the frame's phases; `tick`/`state` are the values
 * at frame start, `frame` is the 1-based frame number being run.
 * @typedef {object} Rop5GameFrame
 * @property {number} tick
 * @property {number} frame
 * @property {Rop5GameState} state
 * @property {Record<string, unknown>} ctx
 */

/**
 * @typedef {(frame: Rop5GameFrame) => void} Rop5GamePhaseFn
 */

/**
 * Minimal clock surface the manager needs. The canonical
 * `createRoP5Clock()` satisfies it; lightweight stubs may omit
 * `pause`/`resume` (both are called through optional chaining).
 * @typedef {object} Rop5GameClock
 * @property {number} tick
 * @property {() => void} [pause]
 * @property {() => void} [resume]
 */

/**
 * @typedef {object} Rop5GameRunResult
 * @property {boolean} stepped
 * @property {number} tick
 * @property {number} [frame]
 * @property {Rop5GameState} state
 * @property {Rop5GamePhase[]} phasesRun
 * @property {boolean} suspended
 */

/**
 * @typedef {object} Rop5GameSnapshot
 * @property {Rop5GameState} state
 * @property {boolean} suspended
 * @property {number} tick
 * @property {number} frameCount
 * @property {Rop5GameRunResult | null} lastResult
 */

/**
 * @typedef {object} Rop5GameManagerOptions
 * @property {Rop5GameClock | null} [clock]
 * @property {Partial<Record<Rop5GamePhase, Rop5GamePhaseFn | null>> | null} [phases]
 * @property {Rop5GameState} [initialState]
 */

/**
 * @typedef {object} Rop5GameManager
 * @property {Rop5GameState} state
 * @property {boolean} suspended
 * @property {number} tick
 * @property {number} frameCount
 * @property {Rop5GameClock} clock
 * @property {(next: Rop5GameState) => Rop5GameState} setState
 * @property {() => void} suspend
 * @property {() => void} resume
 * @property {(ctx?: Record<string, unknown>) => Rop5GameRunResult} runFrame
 * @property {() => Readonly<Rop5GameSnapshot>} snapshot
 */

/**
 * Validate a game state, returning it unchanged when valid.
 * @param {unknown} value
 * @returns {Rop5GameState}
 */
function requireGameState(value) {
  if (!ROP5_GAME_STATES.includes(/** @type {Rop5GameState} */ (value))) {
    throw new RangeError(`rop5 game-manager: unknown game state ${JSON.stringify(String(value))}`);
  }
  return /** @type {Rop5GameState} */ (value);
}

/**
 * Map every canonical phase name to its registered callback, or `null`
 * when the hook is missing or not a function (a no-op step).
 * @param {Partial<Record<Rop5GamePhase, Rop5GamePhaseFn | null>> | null | undefined} phases
 * @returns {Record<Rop5GamePhase, Rop5GamePhaseFn | null>}
 */
function buildPhaseTable(phases) {
  /** @type {Partial<Record<Rop5GamePhase, Rop5GamePhaseFn | null>>} */
  const table = {};
  for (const name of ROP5_GAME_PHASES) {
    const fn = phases?.[name];
    table[name] = typeof fn === 'function' ? /** @type {Rop5GamePhaseFn} */ (fn) : null;
  }
  return /** @type {Record<Rop5GamePhase, Rop5GamePhaseFn | null>} */ (table);
}

/**
 * Execute one cadence step: run its hook (if any), then record it.
 * @param {Record<Rop5GamePhase, Rop5GamePhaseFn | null>} table
 * @param {Rop5GamePhase} name
 * @param {Rop5GameFrame} frame
 * @param {Rop5GamePhase[]} phasesRun
 */
function runPhase(table, name, frame, phasesRun) {
  table[name]?.(frame);
  phasesRun.push(name);
}

/**
 * Create a pure Pack-5 game manager modelling `cGameManager::Run`.
 * @param {Rop5GameManagerOptions | null} [options]
 * @returns {Rop5GameManager}
 */
export function createRoP5GameManager(options = {}) {
  const { clock = null, phases = {}, initialState = 'boot' } = options ?? {};
  const clockImpl = clock ?? createRoP5Clock();
  const table = buildPhaseTable(phases);

  let state = requireGameState(initialState);
  let suspended = false;
  let frameCount = 0;
  /** @type {Rop5GameRunResult | null} */
  let lastResult = null;

  return {
    get state() { return state; },
    get suspended() { return suspended; },
    get tick() { return clockImpl.tick; },
    get frameCount() { return frameCount; },
    get clock() { return clockImpl; },

    /** @param {Rop5GameState} next @returns {Rop5GameState} */
    setState(next) {
      state = requireGameState(next);
      return state;
    },

    suspend() {
      suspended = true;
      clockImpl.pause?.();
    },

    resume() {
      suspended = false;
      clockImpl.resume?.();
    },

    /** @param {Record<string, unknown>} [ctx] @returns {Rop5GameRunResult} */
    runFrame(ctx = {}) {
      if (suspended) {
        return { stepped: false, tick: clockImpl.tick, state, phasesRun: [], suspended: true };
      }
      /** @type {Rop5GameFrame} */
      const frame = Object.freeze({ tick: clockImpl.tick, frame: frameCount + 1, state, ctx });
      /** @type {Rop5GamePhase[]} */
      const phasesRun = [];
      runPhase(table, 'pollInput', frame, phasesRun); // input poll +0x24
      if (state !== 'paused') runPhase(table, 'tickScript', frame, phasesRun); // script VM tick +0x80
      runPhase(table, 'tickForms', frame, phasesRun); // cflUi::ProcessTick / foreach_env_run
      runPhase(table, 'drawForms', frame, phasesRun); // foreach_env_drawproc + foreach_env_afterdraw
      runPhase(table, 'drawExtraPop', frame, phasesRun); // DrawExtraPopSpr
      runPhase(table, 'flushAudio', frame, phasesRun); // cSoundEngineController::Run
      runPhase(table, 'postInput', frame, phasesRun); // input post/flush +0x20
      frameCount += 1;
      const result = { stepped: true, tick: clockImpl.tick, frame: frameCount, state, phasesRun, suspended: false };
      lastResult = result;
      return result;
    },

    /** @returns {Readonly<Rop5GameSnapshot>} */
    snapshot() {
      return Object.freeze({ state, suspended, tick: clockImpl.tick, frameCount, lastResult });
    },
  };
}
