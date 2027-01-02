// @ts-check
/** Isolated native game-over presentation controller (kinds 0..3).
 *
 * Contract: `.analysis/opencode/native-gameover-presentation-contract.md`
 * plus raw dumps `native-menu-family-a-gameover-states.txt`,
 * `native-menu-family-a-gameover-draw.txt`, `native-gameover-alpha.txt`
 * (read-only APK audit; coordinates are original 240x400 logical px).
 *
 * This module owns ONLY deterministic presentation state for the
 * automatic game-over sequence. It never touches app.js, VM, saves,
 * profiles, audio, network, or HTML panels. Completion is reported once
 * as `{ kind }`; the host later calls the existing typed resolver
 * (`resolveGameOver`). Kind is opcode18's game-over kind, never an
 * ending ID.
 *
 * Native boundaries (contract section "Automatic state machine"):
 * - `setState` writes state + counter0; alpha 0 for 0/2/4/10, 130 for 9,
 *   50 for 12, otherwise preserves. States >12 keep alpha (hi return).
 * - `setNextState`: kinds0/3 use 0->1, 1->7 (direct state-only write,
 *   counter retained), 7->8->9->completion; kind1 uses 0..5->completion;
 *   kind2 uses 10->11->12->completion.
 * - `tick` runs BEFORE drawing. A transitioning tick returns drew=false
 *   and performs no frame paint/increment. A drawing tick returns
 *   drew=true; the caller then increments the state's counter by one
 *   after the draw path (Render/RenderSky `@0x3ec0c` / `@0x3eee0`).
 * - GO keys/touches are inert (MainFrame_NullKey/Null): no state change,
 *   no completion, no paint.
 * - No private timer is ever started here; the host drives exactly one
 *   `step()` per native frame at its own (currently unproven) cadence.
 *   Do not claim 20ms/50ms from these routines alone.
 */

import { getActivePatchPolicy } from '../../../../platform/contracts/patch-policy.js';

export const LOGICAL_WIDTH = 240;
export const LOGICAL_HEIGHT = 400;
export const SCREEN_CENTER_X = 120;
export const SCREEN_CENTER_Y = 200;

/** Valid game-over kinds (opcode18). Never an ending ID. */
export const GAMEOVER_KINDS = Object.freeze([0, 1, 2, 3]);

/** Initial sky origin for kind2: screenCenterY-22 (GameOver_load). */
export const SKY_Y0 = SCREEN_CENTER_Y - 22;

/** Resource specs by kind (literal GOT proof in contract). */
export function resourceSpecForKind(/** @type {any} */ kind) {
  assertKind(kind);
  if (kind === 2) {
    return Object.freeze({
      kind,
      rec: 's/REC1',
      remMini: 's/REM1',
      remTitle: 's/REM2',
      startState: 10,
      skyY: SKY_Y0,
    });
  }
  return Object.freeze({
    kind,
    rec: 's/REC0',
    rem: 's/REM0',
    startState: 0,
    skyY: null,
  });
}

/** Original draw anchors/positions (draw dumps + contract). */
export const FLOWER = Object.freeze({ child: 5, x: 120, y: 210, anchor: 0x12 });
export const CHILD7 = Object.freeze({ child: 7, x: 235, y: 395, anchor: 0x24 });
export const CHILD6 = Object.freeze({ child: 6, x: 235, y: 395, anchor: 0x24 });
export const SKY_REM2_A = Object.freeze({ child: 8, anchor: 0x14 });
export const SKY_REM2_B = Object.freeze({ child: 10, anchor: 0x11 });
export const SKY_REM1 = Object.freeze({ child: 8, anchor: 0x12 });
export const SKY_FOOTER = Object.freeze({ child: 9, x: 203, y: 298, anchor: 0x24 });
export const REC0_ORIGIN = Object.freeze({ x: 120, y: 200, seq: 0, direction: 1 });
export const MOVIE_BAR_HEIGHT_400 = 27 + ((400 - 206) >> 1);
export const SKY_COVER_H = 97;
export const SKY_FOOTER_Y = 97 + 201;
export const BACKDROP_RGB = Object.freeze([62, 52, 39]);

/** State thresholds from the tick dump (exact immediates). */
export const THRESHOLD_STATE1 = 20;
export const THRESHOLD_FADE_WAIT = 89;
export const THRESHOLD_REC0 = 59;
export const THRESHOLD_SKY = 24;
export const ALPHA_STEP = 8;
export const ALPHA_STATE9 = 130;
export const ALPHA_STATE12 = 50;
export const ALPHA_SKY_HOLD = 79;

function assertKind(/** @type {any} */ kind) {
  if (!Number.isInteger(kind) || kind < 0 || kind > 3) {
    throw new RangeError(`native-gameover: kind 0..3 required, got ${String(kind)}`);
  }
  return kind;
}

/**
 * Native setState alpha rule (GameOver_setState 0x3ddf0):
 * states 0/2/4/10 -> 0; state9 -> 130; state12 -> 50; else preserve.
 * States >12 (hi) still store state+counter0 but leave alpha untouched.
 */
export function alphaForNewState(/** @type {any} */ nextState, /** @type {any} */ prevAlpha) {
  if (!Number.isInteger(nextState) || nextState < 0) {
    throw new RangeError(`native-gameover: state must be >= 0, got ${String(nextState)}`);
  }
  if (nextState > 12) return prevAlpha;
  if (nextState === 9) return ALPHA_STATE9;
  if (nextState === 12) return ALPHA_STATE12;
  if (nextState === 0 || nextState === 2 || nextState === 4 || nextState === 10) return 0;
  return prevAlpha;
}

/**
 * Native setNextState (0x3e4d4). Returns `{ done: true }` at the
 * automatic sequence boundary, else `{ done: false, next }`.
 * The kinds0/3 1->7 path is a direct state-only write (counter and
 * alpha retained); every other advance goes through setState semantics.
 */
export function nextStateForKind(/** @type {any} */ kind, /** @type {any} */ state) {
  assertKind(kind);
  if (!Number.isInteger(state) || state < 0 || state > 12) {
    throw new RangeError(`native-gameover: state 0..12 required, got ${String(state)}`);
  }
  if (kind === 1) {
    if (state === 5) return Object.freeze({ done: true });
    return Object.freeze({ done: false, next: state + 1, direct: false });
  }
  if (kind === 2) {
    if (state === 12) return Object.freeze({ done: true });
    return Object.freeze({ done: false, next: state + 1, direct: false });
  }
  if (state === 1) return Object.freeze({ done: false, next: 7, direct: true });
  if (state === 9) return Object.freeze({ done: true });
  return Object.freeze({ done: false, next: state + 1, direct: false });
}

/** Native setAlpha drawable rule (0x3e714): <=0 skip, 1..254 apply, >=255 full. */
export function alphaDrawKind(/** @type {any} */ alpha) {
  if (!Number.isInteger(alpha)) throw new TypeError('native-gameover: alpha must be an integer');
  if (alpha <= 0) return 'skip';
  if (alpha <= 254) return 'blend';
  return 'full';
}

/** Low-8 fill argument for overlay fills (native passes alpha&255). */
export function alphaLow8(/** @type {any} */ alpha) {
  return ((alpha % 256) + 256) % 256;
}

/**
 * Approved ROP1-B72 (S18-21): APK reuses old title/sky counter across
 * Free/Load; the port resets skyFrameREM2 to 0 on gameover entry. The host
 * supplies its live title/sprite counter so strict-original can inherit it.
 */
function initialSkyFrameForPolicy(/** @type {any} */ previous, /** @type {any} */ policy) {
  if (!policy.isEnabled('ROP1-B72')) return previous;
  policy.patchFired({
    id: 'ROP1-B72',
    site: 'nativeGameOver.entry.skyFrameREM2',
    detail: { inheritedSkyFrameREM2: previous },
  });
  return 0;
}

/**
 * Approved ROP1-B61 (S17-02): APK still draws the -6 frame as full REC0 under
 * white 250; this tick keeps that frame and the plan omits both. The state
 * transition itself is native in both modes; the patched arm only reports the
 * held black frame the renderer drops.
 */
function holdFadeAlpha(/** @type {any} */ alpha, /** @type {any} */ state, /** @type {any} */ policy) {
  if (alpha < 0) return null;
  const next = alpha - ALPHA_STEP;
  if (state === 9 && next <= 0 && policy.isEnabled('ROP1-B61')) {
    policy.patchFired({
      id: 'ROP1-B61',
      site: 'nativeGameOver.step.state9BlackFrame',
      detail: { alpha: next },
    });
  }
  return next;
}

/**
 * Create the isolated automatic game-over controller.
 *
 * Options: `{ kind, onComplete }`. `onComplete({ kind })` is called at
 * most once, exactly at the automatic sequence boundary; the host then
 * calls the existing typed resolver. `initialSkyFrameREM2` carries the live
 * title/sprite frame counter into gameover entry (ROP1-B72 inheritance in
 * strict-original). `rec0MaxFrames` (sprite seq0 frame
 * count, native s/REC0 proves 36) bounds the state8 advance; when absent
 * the REC0 frame is pinned (never guessed) while alpha/counter still
 * follow native tick semantics. Optional `rec1MaxFrames` supplies the actual
 * REC1 seq1 count for kind2: each independent sky sprite stores resolved
 * draw-frame+1 (out-of-range input draws frame0), not an unbounded count.
 * Omission preserves the existing unbounded sky-counter contract.
 */
function assertRec0MaxFrames(/** @type {any} */ value) {
  if (!Number.isInteger(value) || value < 1) {
    throw new RangeError(`native-gameover: rec0MaxFrames must be >= 1, got ${String(value)}`);
  }
}

// SS_DrawSpriteFrame resolves >=max to0; drawSky stores its returned frame+1.
function nextSkyFrame(/** @type {any} */ frame, /** @type {any} */ rec1MaxFrames) {
  return (rec1MaxFrames !== null && frame >= rec1MaxFrames ? 0 : frame) + 1;
}

function gameOverBump(/** @type {any} */ ctx) {
  ctx.revision += 1;
  ctx.generation += 1;
}

function gameOverSnapshot(/** @type {any} */ ctx, /** @type {any} */ draft) {
  const next = Object.freeze({
    owner: ctx.owner,
    kind: draft.kind,
    nativeState: draft.nativeState,
    counter: draft.counter,
    alpha: draft.alpha,
    skyY: draft.skyY,
    rec0Frame: draft.rec0Frame,
    skyFrameREM1: draft.skyFrameREM1,
    skyFrameREM2: draft.skyFrameREM2,
    done: draft.done,
    revision: draft.revision,
    generation: draft.generation,
  });
  ctx.current = next;
  return next;
}

function gameOverIsCurrentPlan(/** @type {any} */ ctx, /** @type {any} */ plan) {
  return Boolean(plan)
    && plan.owner === ctx.owner && plan.revision === ctx.revision && ctx.destroyed !== true;
}

function gameOverInvalidate(/** @type {any} */ ctx) {
  gameOverBump(ctx);
  return gameOverSnapshot(ctx, {
    kind: ctx.current.kind,
    nativeState: ctx.current.nativeState,
    counter: ctx.current.counter,
    alpha: ctx.current.alpha,
    skyY: ctx.current.skyY,
    rec0Frame: ctx.current.rec0Frame,
    skyFrameREM1: ctx.current.skyFrameREM1,
    skyFrameREM2: ctx.current.skyFrameREM2,
    done: ctx.current.done,
    revision: ctx.revision,
    generation: ctx.generation,
  });
}

function gameOverDestroy(/** @type {any} */ ctx) {
  if (ctx.destroyed) return ctx.current;
  ctx.destroyed = true;
  return gameOverInvalidate(ctx);
}

function gameOverInertResult(/** @type {any} */ ctx) {
  return { next: ctx.current, intent: null, changed: false, drew: false };
}

/** GO touch is inert (MainFrame_Null/NullKey). */
function gameOverTouch(/** @type {any} */ ctx, /** @type {any} */ x, /** @type {any} */ y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new TypeError('native-gameover: touch coordinates must be finite');
  }
  return gameOverInertResult(ctx);
}

/** Host supplies the real s/REC0 seq0 frame count once art is known. */
function gameOverSetRec0MaxFrames(/** @type {any} */ ctx, /** @type {any} */ value) {
  assertRec0MaxFrames(value);
  ctx.rec0MaxFrames = value;
  return ctx.current;
}

function gameOverFadeInTick(/** @type {any} */ current, /** @type {any} */ draft) {
  draft.alpha = current.alpha + ALPHA_STEP;
  if (draft.alpha > 255) {
    draft.alpha = 255;
    return false;
  }
  return true;
}

function gameOverState1Tick(/** @type {any} */ current) {
  return current.counter <= THRESHOLD_STATE1;
}

function gameOverFadeWaitTick(/** @type {any} */ current, /** @type {any} */ draft) {
  if (current.counter > THRESHOLD_FADE_WAIT) return false;
  draft.alpha = Math.min(255, current.alpha + ALPHA_STEP);
  return true;
}

function gameOverFadeOutTick(/** @type {any} */ current, /** @type {any} */ draft, /** @type {any} */ ctx) {
  // Approved ROP1-B61 (S17-02): APK still draws the -6 frame as full REC0 under white 250; this tick keeps that frame and the plan omits both.
  const held = holdFadeAlpha(current.alpha, current.nativeState, ctx.policy);
  if (held === null) return false;
  draft.alpha = held;
  return true;
}

function gameOverSkyHoldTick(/** @type {any} */ current, /** @type {any} */ draft) {
  if (current.alpha <= ALPHA_SKY_HOLD) return false;
  draft.alpha = current.alpha - ALPHA_STEP;
  return true;
}

function gameOverRec0Tick(/** @type {any} */ current, /** @type {any} */ draft, /** @type {any} */ ctx) {
  if (current.counter > THRESHOLD_REC0) return false;
  if (ctx.rec0MaxFrames !== null && current.rec0Frame < ctx.rec0MaxFrames - 1) {
    draft.rec0Frame = current.rec0Frame + 1;
  }
  return true;
}

function gameOverSkyTick(/** @type {any} */ current, /** @type {any} */ draft) {
  if (current.counter > THRESHOLD_SKY) return false;
  draft.skyY = current.skyY + 1;
  return true;
}

/** @type {any} */
const GAMEOVER_TICK_BY_STATE = Object.freeze({
  0: gameOverFadeInTick,
  1: gameOverState1Tick,
  2: gameOverFadeWaitTick,
  3: gameOverFadeOutTick,
  4: gameOverFadeWaitTick,
  5: gameOverFadeOutTick,
  6: gameOverFadeOutTick,
  7: gameOverSkyHoldTick,
  8: gameOverRec0Tick,
  9: gameOverFadeOutTick,
  10: gameOverFadeInTick,
  11: gameOverSkyTick,
  12: gameOverFadeWaitTick,
});

function gameOverApplyTick(/** @type {any} */ current, /** @type {any} */ draft, /** @type {any} */ ctx) {
  const tick = GAMEOVER_TICK_BY_STATE[current.nativeState];
  if (!tick) return true;
  return tick(current, draft, ctx);
}

function gameOverEmitComplete(/** @type {any} */ ctx) {
  if (ctx.completedEmitted) return false;
  ctx.completedEmitted = true;
  if (typeof ctx.onComplete === 'function') ctx.onComplete(Object.freeze({ kind: ctx.kind }));
  return true;
}

function gameOverTransition(/** @type {any} */ ctx, /** @type {any} */ draft, /** @type {any} */ st) {
  const advance = /** @type {any} */ (nextStateForKind(ctx.kind, st));
  gameOverBump(ctx);
  if (advance.done) {
    ctx.done = true;
    const next = gameOverSnapshot(ctx, { ...draft, done: true, revision: ctx.revision, generation: ctx.generation });
    const completed = gameOverEmitComplete(ctx);
    return { next, display: null, drew: false, completed, changed: true };
  }
  draft.nativeState = advance.next;
  if (!advance.direct) {
    draft.counter = 0;
    draft.alpha = alphaForNewState(advance.next, draft.alpha);
  }
  const next = gameOverSnapshot(ctx, { ...draft, revision: ctx.revision, generation: ctx.generation });
  return { next, display: null, drew: false, completed: false, changed: true };
}

function gameOverFramesAfterDraw(/** @type {any} */ ctx, /** @type {any} */ current, /** @type {any} */ st) {
  let postREM1 = current.skyFrameREM1;
  let postREM2 = current.skyFrameREM2;
  if (ctx.kind === 2 && (st === 10 || st === 11)) {
    postREM2 = nextSkyFrame(current.skyFrameREM2, ctx.rec1MaxFrames);
  } else if (ctx.kind === 2 && st === 12) {
    postREM1 = nextSkyFrame(current.skyFrameREM1, ctx.rec1MaxFrames);
  }
  return { postREM1, postREM2 };
}

function gameOverDraw(/** @type {any} */ ctx, /** @type {any} */ draft, /** @type {any} */ st) {
  const current = ctx.current;
  const post = gameOverFramesAfterDraw(ctx, current, st);
  gameOverBump(ctx);
  const display = Object.freeze({
    owner: ctx.owner,
    kind: draft.kind,
    nativeState: draft.nativeState,
    counter: current.counter,
    alpha: draft.alpha,
    skyY: draft.skyY,
    rec0Frame: draft.rec0Frame,
    skyFrameREM1: current.skyFrameREM1,
    skyFrameREM2: current.skyFrameREM2,
    done: false,
    revision: ctx.revision,
    generation: ctx.generation,
  });
  const next = gameOverSnapshot(ctx, {
    ...draft,
    counter: current.counter + 1,
    skyFrameREM1: post.postREM1,
    skyFrameREM2: post.postREM2,
    revision: ctx.revision,
    generation: ctx.generation,
  });
  return { next, display, drew: true, completed: false, changed: true };
}

/**
 * Commit exactly one native frame (tick + conditional counter advance).
 * `cadence` is an opaque host frame label (the absolute native fps is
 * unproven; this input is recorded, never used for timing). Stale or
 * destroyed owners never advance, paint, or emit completion. A
 * transitioning tick returns drew=false with the state already moved
 * (native tick semantics, `display:null`, nothing to paint). A drawing
 * tick returns drew=true with BOTH a `display` snapshot (tick-updated
 * alpha/skyY/rec0Frame plus the PRE-increment counter/skyFrames that
 * the native draw path actually consumed) and a `next` snapshot
 * (post-draw counter+1 and skyFrame+1 storage for the following frame).
 * The host MUST build its `gameOverPlan` from `display`, never from
 * `next`: native `drawSky 0x3ed78` draws the currently stored sky
 * frame before `returnedFrame+1` is stored at `0x3ed7c..80`, and
 * `RenderSky` tests `counter>20` before the post-draw increment at
 * `0x3eee0`. `display` and `next` share the same `{ owner, revision,
 * generation }`, so the owner guard accepts a display-derived plan
 * against the live `next` state. Completion fires the `{ kind }`
 * callback exactly once at the automatic boundary (a no-paint tick).
 */
function gameOverStep(/** @type {any} */ ctx, /** @type {any} */ cadence = null) {
  if (ctx.destroyed || ctx.done) return { next: ctx.current, display: null, drew: false, completed: false, changed: false };
  ctx.lastCadence = cadence;
  const draft = {
    kind: ctx.current.kind,
    nativeState: ctx.current.nativeState,
    counter: ctx.current.counter,
    alpha: ctx.current.alpha,
    skyY: ctx.current.skyY,
    rec0Frame: ctx.current.rec0Frame,
    skyFrameREM1: ctx.current.skyFrameREM1,
    skyFrameREM2: ctx.current.skyFrameREM2,
    done: false,
    revision: 0,
    generation: 0,
  };
  const st = ctx.current.nativeState;
  if (!gameOverApplyTick(ctx.current, draft, ctx)) return gameOverTransition(ctx, draft, st);
  return gameOverDraw(ctx, draft, st);
}

function createGameOverContext(/** @type {any} */ options) {
  const kind = assertKind(options.kind);
  const onComplete = options.onComplete ?? null;
  if (onComplete !== null && typeof onComplete !== 'function') {
    throw new TypeError('native-gameover: onComplete must be a function or null');
  }
  const policy = options.patchPolicy ?? options.policy ?? getActivePatchPolicy();
  const inheritedSkyFrameREM2 = options.initialSkyFrameREM2 ?? 0;
  if (!Number.isInteger(inheritedSkyFrameREM2) || inheritedSkyFrameREM2 < 0) {
    throw new RangeError(`native-gameover: initialSkyFrameREM2 must be a nonnegative integer, got ${String(inheritedSkyFrameREM2)}`);
  }
  const rec0MaxFrames = options.rec0MaxFrames ?? null;
  if (rec0MaxFrames !== null) assertRec0MaxFrames(rec0MaxFrames);
  const rec1MaxFrames = options.rec1MaxFrames ?? null;
  if (rec1MaxFrames !== null && (!Number.isInteger(rec1MaxFrames) || rec1MaxFrames < 1)) {
    throw new RangeError(`native-gameover: rec1MaxFrames must be >= 1, got ${String(rec1MaxFrames)}`);
  }
  const spec = resourceSpecForKind(kind);
  const owner = Object.freeze({ kind: 'native-gameover-owner' });
  return {
    kind,
    onComplete,
    policy,
    rec0MaxFrames,
    rec1MaxFrames,
    owner,
    revision: 0,
    generation: 0,
    destroyed: false,
    done: false,
    completedEmitted: false,
    lastCadence: null,
    current: Object.freeze({
      owner,
      kind,
      nativeState: spec.startState,
      counter: 0,
      alpha: alphaForNewState(spec.startState, 0),
      skyY: spec.skyY,
      rec0Frame: 0,
      skyFrameREM1: 0,
      // Approved ROP1-B72 (S18-21): APK reuses old title/sky counter across Free/Load; port resets skyFrameREM2 to 0 on gameover entry.
      skyFrameREM2: initialSkyFrameForPolicy(inheritedSkyFrameREM2, policy),
      done: false,
      revision: 0,
      generation: 0,
    }),
  };
}

export function createNativeGameOver(/** @type {any} */ options = {}) {
  const ctx = createGameOverContext(options);
  return {
    get state() { return ctx.current; },
    get owner() { return ctx.owner; },
    get destroyed() { return ctx.destroyed; },
    get lastCadence() { return ctx.lastCadence; },
    /** GO input is inert: keys never change state or complete. */
    pressKey: () => gameOverInertResult(ctx),
    touch: (/** @type {any} */ x, /** @type {any} */ y) => gameOverTouch(ctx, x, y),
    step: (/** @type {any} */ cadence = null) => gameOverStep(ctx, cadence),
    setRec0MaxFrames: (/** @type {any} */ value) => gameOverSetRec0MaxFrames(ctx, value),
    isCurrentPlan: (/** @type {any} */ plan) => gameOverIsCurrentPlan(ctx, plan),
    paintIdentity: () => ({ owner: ctx.owner, revision: ctx.revision }),
    invalidate: () => gameOverInvalidate(ctx),
    destroy: () => gameOverDestroy(ctx),
  };
}
