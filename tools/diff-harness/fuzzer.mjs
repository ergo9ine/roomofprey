// Deterministic mulberry32 seeded input generator and persistent-worker runner.
// Zero Math.random, zero wall-clock seeds — every episode is 100% replayable.
import { compareStep, injectCanaryMutation } from './comparator.mjs';

export const PACK_PROFILES = Object.freeze({
  1: Object.freeze({ width: 240, height: 400, stepMs: 55, keys: Object.freeze([53, 50, 52, 54, 56]) }),
  2: Object.freeze({ width: 240, height: 400, stepMs: 55, keys: Object.freeze([53, 50, 52, 54, 56]) }),
  3: Object.freeze({ width: 240, height: 400, stepMs: 55, keys: Object.freeze([53, 50, 52, 54, 56]) }),
  4: Object.freeze({ width: 400, height: 240, stepMs: 33, keys: Object.freeze([53, 50, 52, 54, 56]) }),
});

export function mulberry32(seed) {
  let state = (Number(seed) >>> 0) || 1;
  return function next() {
    state |= 0;
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateActionTrace(seed, steps, { pack = 1, rngSyncSeed = null } = {}) {
  const profile = PACK_PROFILES[pack];
  if (!profile) throw new RangeError(`Unsupported pack ${pack}; expected 1..4`);
  if (!Number.isInteger(steps) || steps < 1) throw new RangeError('steps must be a positive integer');
  const rng = mulberry32(seed);
  const actions = [];
  if (rngSyncSeed !== null && rngSyncSeed !== undefined) {
    actions.push({ kind: 'rng_sync', mode: 'inject', seed: rngSyncSeed >>> 0 });
  }
  for (let i = 0; i < steps; i += 1) {
    const roll = rng();
    if (roll < 0.45) {
      actions.push({ kind: 'tick', dt_ms: profile.stepMs });
    } else if (roll < 0.78) {
      const code = profile.keys[Math.floor(rng() * profile.keys.length)];
      actions.push({ kind: 'key', code, dt_ms: profile.stepMs });
    } else {
      const x = Math.floor(rng() * profile.width);
      const y = Math.floor(rng() * profile.height);
      actions.push({ kind: 'pointer', action: 'tap', x, y, dt_ms: profile.stepMs });
    }
  }
  return actions;
}

export async function runTraceEpisode(
  worker,
  {
    pack = 1,
    snapshotName = 'boot',
    trace,
    mode = 'strict-original',
    includeFb = false,
    jsStepFn = null,
    nativeReplay = false,
    canary = null,
  },
) {
  if (!Array.isArray(trace) || trace.length === 0) {
    throw new RangeError('A comparison episode requires a nonempty trace');
  }
  if (nativeReplay && (jsStepFn !== null || mode !== 'strict-original')) {
    throw new TypeError('Native replay requires exact comparison and no JS step function');
  }
  if (!nativeReplay && typeof jsStepFn !== 'function') {
    throw new TypeError('An independent JS step function is required for ARM32 differential replay');
  }

  const comparison = nativeReplay ? 'native-replay' : 'native-vs-js';
  const needsPixels = index => includeFb || (canary?.kind === 'pixel-1px' && index === canary.step);
  const reference = [];
  let firstRestoreMs = 0;
  if (nativeReplay) {
    firstRestoreMs = (await worker.restore(snapshotName)).elapsed_ms;
    for (const [index, action] of trace.entries()) {
      reference.push(await worker.step(action, { includeFb: needsPixels(index) }));
    }
  }

  const restore = await worker.restore(snapshotName);
  const restoreMs = Math.max(firstRestoreMs, restore.elapsed_ms);
  const executed = [];
  let lastObs = null;

  for (let i = 0; i < trace.length; i += 1) {
    const action = trace[i];
    const nativeObs = await worker.step(action, { includeFb: needsPixels(i) });
    lastObs = nativeObs;
    executed.push(action);

    // In a differential run the JS side receives inputs only. A native
    // determinism diagnostic compares observations from separate restores.
    let jsObs = nativeReplay ? reference[i] : await jsStepFn(action, i);
    if (!jsObs || typeof jsObs !== 'object' || jsObs === nativeObs) {
      throw new TypeError('Comparison requires a separate observation at every step');
    }

    if (canary && i === canary.step) {
      const injected = injectCanaryMutation(jsObs, canary.kind, canary.options);
      jsObs = injected.mutated;
      if (canary.patchFired) {
        jsObs.patchFired = canary.patchFired;
      }
    }

    const cmp = compareStep(nativeObs, jsObs, { mode });
    if (!cmp.ok) {
      return {
        status: 'diverged',
        comparison,
        pack,
        mode,
        restoreMs,
        failedStep: i,
        action,
        divergence: cmp,
        traceExecuted: executed,
      };
    }
  }

  return {
    status: 'pass',
    comparison,
    pack,
    mode,
    restoreMs,
    stepsExecuted: executed.length,
    finalState: lastObs?.state ?? restore.state,
    finalFbSha: lastObs?.visual?.framebuffer_sha256 ?? restore.framebuffer_sha256,
  };
}

export async function runSeededFuzz(
  worker,
  {
    pack = 1,
    snapshotName = 'boot',
    seeds = 3,
    seedStart = 1,
    steps = 15,
    mode = 'strict-original',
    includeFb = false,
    jsEpisodeFactory = null,
    nativeReplay = false,
  },
) {
  if (!Number.isSafeInteger(seeds) || seeds < 1) {
    throw new RangeError('Seeded replay requires a positive episode count');
  }
  if (nativeReplay && (jsEpisodeFactory !== null || mode !== 'strict-original')) {
    throw new TypeError('Native replay requires exact comparison and no JS episode factory');
  }
  if (!nativeReplay && typeof jsEpisodeFactory !== 'function') {
    throw new TypeError('An independent JS episode factory is required for ARM32 differential replay');
  }

  const episodes = [];
  const restoreTimingsMs = [];
  let passed = 0;
  let diverged = 0;

  for (let i = 0; i < seeds; i += 1) {
    const seed = ((seedStart + i) >>> 0) || 1;
    const trace = generateActionTrace(seed, steps, { pack });
    const jsStepFn = nativeReplay ? null : await jsEpisodeFactory(seed);
    const result = await runTraceEpisode(worker, {
      pack,
      snapshotName,
      trace,
      mode,
      includeFb,
      jsStepFn,
      nativeReplay,
    });
    restoreTimingsMs.push(result.restoreMs);
    if (result.status === 'pass') passed += 1;
    else diverged += 1;
    episodes.push({ seed, ...result });
  }

  return {
    comparison: nativeReplay ? 'native-replay' : 'native-vs-js',
    pack,
    mode,
    seeds,
    steps,
    passed,
    diverged,
    maxRestoreMs: Math.max(0, ...restoreTimingsMs),
    restoreTimingsMs,
    episodes,
  };
}
