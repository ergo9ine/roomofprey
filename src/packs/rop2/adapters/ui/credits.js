// @ts-check
/* RoP2 host ADAPTER — native STAFF ROLL (EventMgr_loadStaff/drawStaff).
 *
 * Steps the committed pure machine src/render/rop2/credits.js once per due
 * game frame with the EXACT t/T_S entry 0 string from the content index,
 * paints with `paintRoP2CreditsPlan` and applies the keyStaff rule: every
 * key/touch is a ONE-FRAME 15px impulse (0x395fc), never a permanent turbo,
 * delivered between draws (0x3d2e0 routes all keys here while the roll runs).
 * Audio is DATA only: the credits module plays nothing, so the adapter just
 * mirrors ROP2_CREDITS_MUSIC onto the dataset for the wiring job to feed the
 * audio adapter.
 *
 * ctx.session SEAM (all optional, guarded):
 *  creditsFinished()  ('free' event: Text_unloadText(5) + em+0x4b4=0 — the
 *                      host unblocks the interpreter here; the RoP2 VM does
 *                      not expose a 'credits' wait yet — RECONCILE)
 *  creditsPlayFrame(ms) / creditsChapterFrame(ms)  SP3/SP4: the roll owns
 *                      neither pause — both clocks accrue per frame.
 *
 * Dataset keys: rop2Credits (running/free/unmounted), rop2CreditsFrame,
 * rop2CreditsScroll, rop2CreditsProgress, rop2CreditsThreshold,
 * rop2CreditsPaint, rop2CreditsKey, rop2CreditsMusic, rop2CreditsError.
 */
import {
  createRoP2CreditsState, stepRoP2Credits, roP2CreditsKeyPress,
  describeRoP2CreditsDraw, paintRoP2CreditsPlan, rop2CreditsThreshold,
  ROP2_CREDITS_MUSIC, ROP2_CREDITS_ART,
} from '../../presentation/render/credits.js';
import { getRoP2FrameSliceMs } from '../../domain/cadence.js';
import { makeFrameClock, DEFAULT_TICK_MS as ROP2_HOST_TICK_MS } from '../../../../platform/primitives/frame-clock.js';
import { makePublisher, callSeam, clientPointer, jsonCap, bankText } from '../../../../platform/shell/surface-contract.js';

/**
 * @typedef {any} RoP2CreditsCtx
 * @typedef {any} RoP2CreditsState
 * @typedef {any} RoP2CreditsRuntime
 * @typedef {(key: string, value: any) => void} RoP2CreditsPublish
 */

/**
 * @param {RoP2CreditsCtx} ctx
 * @returns {number}
 */
function resolveCreditsTickMs(ctx) {
  if (typeof ctx.gameplayCadence === 'function') return ctx.gameplayCadence();
  if (Number.isFinite(ctx.gameplayCadence) && ctx.gameplayCadence > 0) return ctx.gameplayCadence;
  if (typeof ctx.gameplayTickMs === 'function') return ctx.gameplayTickMs();
  if (Number.isFinite(ctx.gameplayTickMs) && ctx.gameplayTickMs > 0) return ctx.gameplayTickMs;
  if (typeof ctx.gameTickMs === 'function') return ctx.gameTickMs();
  if (Number.isFinite(ctx.gameTickMs) && ctx.gameTickMs > 0 && ctx.gameTickMs !== ROP2_HOST_TICK_MS) {
    return ctx.gameTickMs;
  }
  return getRoP2FrameSliceMs();
}

/**
 * @param {RoP2CreditsCtx} ctx
 * @returns {RoP2CreditsRuntime}
 */
function createCreditsRuntime(ctx) {
  const publish = /** @type {RoP2CreditsPublish} */ (makePublisher(ctx));
  const clockCtx = {
    ...ctx,
    get gameTickMs() {
      return resolveCreditsTickMs(ctx);
    },
  };
  const frames = /** @type {any} */ (makeFrameClock(clockCtx));
  /** @type {RoP2CreditsState} */
  const state = { mounted: false, run: null, pendingKey: false, free: false, pendingFree: false, freePainted: false };
  return { ctx, publish, frames, state };
}

/**
 * @param {RoP2CreditsRuntime} r
 * @returns {any}
 */
function creditsTextOf(r) {
  const content = r.ctx.content?.() ?? null;
  return bankText(content, ROP2_CREDITS_ART.textBank, /** @type {any} */ (ROP2_CREDITS_ART.entry));
}

/**
 * @param {RoP2CreditsRuntime} r
 * @param {string} what
 * @returns {any}
 */
function handleCreditsInput(r, what) {
  const { publish, state } = r;
  if (!state.mounted || !state.run || state.run.done) return null;
  state.pendingKey = true; // keyStaff 0x395e8: impulse lands before the next scroll
  publish('rop2CreditsKey', `${what}:impulse`);
  return 'impulse';
}

/**
 * @param {RoP2CreditsRuntime} r
 * @returns {void}
 */
function finishCreditsRun(r) {
  const { publish, state } = r;
  state.free = true;
  publish('rop2Credits', 'free');
  callSeam(r.ctx.session, 'creditsFinished');
}

/**
 * @param {RoP2CreditsRuntime} r
 * @returns {void}
 */
function commitCreditsFree(r) {
  const { state } = r;
  state.pendingFree = false;
  state.freePainted = false;
  finishCreditsRun(r);
}

/**
 * @param {RoP2CreditsRuntime} r
 * @param {any} [options]
 * @returns {boolean}
 */
function mountCreditsAdapter(r, options = {}) {
  const { publish, state } = r;
  const text = options.text ?? creditsTextOf(r);
  if (typeof text !== 'string' || text.length === 0) {
    publish('rop2CreditsError', 'rop2 credits adapter: t/T_S entry 0 unavailable (host must load content.json)');
    return false;
  }
  state.mounted = true;
  state.free = false;
  state.pendingKey = false;
  state.pendingFree = false;
  state.freePainted = false;
  state.skipInitialClockCharge = options.skipInitialClockCharge === true;
  state.run = createRoP2CreditsState({ text, lineCount: options.lineCount });
  publish('rop2Credits', 'running');
  publish('rop2CreditsThreshold', String(state.run.threshold));
  publish('rop2CreditsMusic', jsonCap(ROP2_CREDITS_MUSIC)); // data only — the audio adapter plays
  return true;
}

/**
 * @param {RoP2CreditsRuntime} r
 * @param {any} clockDeltaMs
 * @returns {number}
 */
function stepCreditsFrame(r, clockDeltaMs) {
  const { ctx, frames, state } = r;
  if (!state.mounted || !state.run || state.free) return 0;
  if (state.pendingFree) {
    if (state.freePainted) {
      // S17-03: EventMgr_Render @0x3fb08 / GameFrame_PlaytimePause @0x42f98
      // keeps both clocks running across the post-freeStaff resume frame.
      const chargeMs = Number.isFinite(clockDeltaMs) && clockDeltaMs > 0 ? clockDeltaMs : frames.tickMs;
      if (!state.skipInitialClockCharge) {
        callSeam(ctx.session, 'creditsPlayFrame', chargeMs);
        callSeam(ctx.session, 'creditsChapterFrame', chargeMs);
      } else {
        state.skipInitialClockCharge = false;
      }
      commitCreditsFree(r);
    }
    return 0;
  }
  const suppressClock = state.skipInitialClockCharge;
  const count = frames.step(() => {
    if (state.run.done) return;
    let s = state.run;
    if (state.pendingKey) { s = roP2CreditsKeyPress(s).state; state.pendingKey = false; }
    const stepped = stepRoP2Credits(s);
    state.run = stepped.state;
    if (stepped.events.includes('free')) {
      state.pendingFree = true;
      state.freePainted = false;
    }
  });
  // GameFrame_PlaytimePause @0x42fb0..0x42ff8 accrues the elapsed wall
  // span once per host slice (the actual pump period), independently of
  // the animation callback; the slice that reaches the threshold still
  // owns its elapsed span.
  if (!suppressClock) {
    const chargeMs = Number.isFinite(clockDeltaMs) && clockDeltaMs > 0 ? clockDeltaMs : frames.tickMs;
    callSeam(ctx.session, 'creditsPlayFrame', chargeMs);
    callSeam(ctx.session, 'creditsChapterFrame', chargeMs);
  } else {
    state.skipInitialClockCharge = false;
  }
  return count;
}

/**
 * @param {RoP2CreditsRuntime} r
 * @param {any} dtMs
 * @param {any} clockDeltaMs
 * @returns {number}
 */
function tickCreditsAdapter(r, dtMs, clockDeltaMs) {
  const { ctx, frames, state } = r;
  if (!state.mounted || !state.run || state.free) return 0;
  if (state.pendingFree) {
    // The freeStaff half commits on the first tick AFTER the staged
    // threshold frame painted — never in the staging pump (same
    // staged-commit shape as the gameover dismiss frame).
    if (state.freePainted) {
      const chargeMs = Number.isFinite(clockDeltaMs) && clockDeltaMs > 0
        ? clockDeltaMs
        : (Number.isFinite(dtMs) && dtMs > 0 ? dtMs : frames.tickMs);
      if (!state.skipInitialClockCharge) {
        callSeam(ctx.session, 'creditsPlayFrame', chargeMs);
        callSeam(ctx.session, 'creditsChapterFrame', chargeMs);
      } else {
        state.skipInitialClockCharge = false;
      }
      commitCreditsFree(r);
    }
    return 0;
  }
  const suppressClock = state.skipInitialClockCharge;
  const count = frames.advance(dtMs, () => {
    if (state.run.done) return;
    let s = state.run;
    if (state.pendingKey) { s = roP2CreditsKeyPress(s).state; state.pendingKey = false; }
    const stepped = stepRoP2Credits(s);
    state.run = stepped.state;

    if (stepped.events.includes('free')) {
      // Native draw-then-free: the threshold drawStaff paints fill +
      // roll text (bl @0x3b998) + 8 bands BEFORE the threshold test
      // (ldrsh pair @0x3ba44/0x3ba48, cmp @0x3ba4c) frees at its END
      // (b freeStaff @0x3ba64, word 0xeaffff76) in ONE invocation.
      // Stage the free half: the done state stays paintable for this
      // pump's paint; commitFree runs on the next tick after it.
      state.pendingFree = true;
      state.freePainted = false;
    }
  });
  // [S01-06] GameFrame_PlaytimePause @0x42fb0..0x42ff8: roll owns neither
  // pause — both clocks accrue wall elapsed span once per host slice (dtMs)
  // independently of animation callbacks. Suppress the already-accounted
  // mount span when session tick already charged it. Charge the owned
  // final slice even if it becomes done, retaining mount suppression.
  if (!suppressClock) {
    callSeam(ctx.session, 'creditsPlayFrame', dtMs);
    callSeam(ctx.session, 'creditsChapterFrame', dtMs);
  } else {
    state.skipInitialClockCharge = false;
  }
  return count;
}

/**
 * @param {RoP2CreditsRuntime} r
 * @returns {any}
 */
function paintCreditsAdapter(r) {
  const { ctx, publish, state } = r;
  if (!state.mounted || !ctx.ctx || !state.run) return null;
  publish('rop2CreditsFrame', String(state.run.frame));
  publish('rop2CreditsScroll', String(state.run.scrollY));
  publish('rop2CreditsProgress', String(state.run.progress));
  const assets = ctx.assets?.() ?? null;
  if (!assets) { publish('rop2CreditsArt', 'pending'); return null; }
  try {
    const audit = /** @type {any} */ (paintRoP2CreditsPlan(ctx.ctx, describeRoP2CreditsDraw(state.run), assets));
    publish('rop2CreditsPaint', jsonCap(audit, 1200));
    publish('rop2CreditsError', '');
    if (state.pendingFree) state.freePainted = true;
    return audit;
  } catch (error) {
    publish('rop2CreditsError', String((/** @type {any} */ (error))?.message ?? error));
    // A fail-closed draw still ends the terminal (native frees
    // unconditionally at the end of the threshold drawStaff); only a
    // host-not-ready early-return above stays staged.
    if (state.pendingFree) state.freePainted = true;
    return null;
  }
}

/**
 * @param {RoP2CreditsRuntime} r
 * @returns {boolean}
 */
function unmountCreditsAdapter(r) {
  const { publish, state } = r;
  state.mounted = false;
  state.run = null;
  state.pendingFree = false;
  state.freePainted = false;
  publish('rop2Credits', 'unmounted');
  return true;
}

/**
 * @param {RoP2CreditsRuntime} r
 * @returns {any}
 */
function statusCreditsAdapter(r) {
  const { state } = r;
  return {
    mounted: state.mounted,
    running: (!!state.run && !state.run.done) || state.pendingFree,
    free: state.free,
    // S17-R3-02: EventMgr_freeStaff @0x3b844 clears em+0x4b4 at the END of
    // the threshold drawStaff (@0x3ba64), so the EventMgr key callback owns
    // input from that painted frame on even though the host commits the
    // resolve on the next scheduled tick.
    inputRetired: state.pendingFree === true && state.freePainted === true,
    frame: state.run?.frame ?? null,
    scrollY: state.run?.scrollY ?? null,
    progress: state.run?.progress ?? null,
    threshold: state.run?.threshold ?? null,
    lineCount: state.run?.lineCount ?? null,
    music: ROP2_CREDITS_MUSIC,
  };
}

/**
 * @param {RoP2CreditsCtx} [ctx]
 * @returns {any}
 */
export function createRoP2CreditsAdapter(ctx = {}) {
  const r = createCreditsRuntime(ctx);
  return Object.freeze({
    surface: 'credits',
    /** @param {any} [options] @returns {boolean} */
    mount(options = {}) { return mountCreditsAdapter(r, options); },
    /** @param {any} [clockDeltaMs] @returns {number} */
    stepFrame(clockDeltaMs) { return stepCreditsFrame(r, clockDeltaMs); },
    /** @param {any} [dtMs] @param {any} [clockDeltaMs] @returns {number} */
    tick(dtMs, clockDeltaMs) { return tickCreditsAdapter(r, dtMs, clockDeltaMs); },
    /** @returns {any} */
    paint() { return paintCreditsAdapter(r); },
    /** @param {number} lx @param {number} ly @returns {any} */
    handlePointer(lx, ly) { return handleCreditsInput(r, `tap:${lx},${ly}`); },
    handleClientPointer: clientPointer(ctx, /** @type {(lx: number, ly: number) => any} */ ((lx, ly) => handleCreditsInput(r, `tap:${lx},${ly}`))),
    /** @param {any} key @returns {any} */
    handleKey(key) { return handleCreditsInput(r, `key:${String(key)}`); },
    /** @returns {boolean} */
    dismiss() { return false; }, // the roll CANNOT be skipped — only fast-forwarded
    /** @returns {boolean} */
    unmount() { return unmountCreditsAdapter(r); },
    /** @returns {any} */
    status() { return statusCreditsAdapter(r); },
    // Pure mirrors for the headless harness:
    /** @returns {any} */
    plan() { return r.state.run ? describeRoP2CreditsDraw(r.state.run) : null; },
    /** @param {any} lineCount @returns {any} */
    thresholdFor(lineCount) { return rop2CreditsThreshold(/** @type {any} */ (lineCount)); },
  });
}
