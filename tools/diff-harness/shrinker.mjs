// Automatic delta-debugging (ddmin + prefix binary search) trace shrinker.
// Reduces any multi-step failing action trace to a minimal <= 10-step JSON reproducer.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

function matchesTargetFailure(result, matchChannel) {
  if (!result || !result.failed) return false;
  if (!matchChannel) return true;
  const diffs = result.divergence?.unexplainedDiffs ?? result.divergence?.diffs ?? [];
  return diffs.some((d) => d.channel === matchChannel);
}

async function binarySearchPrefix(trace, probe) {
  let lo = 1;
  let hi = trace.length;
  let best = trace;
  let bestDiv = null;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const candidate = trace.slice(0, mid);
    const res = await probe(candidate);
    if (res.matched) {
      best = candidate;
      bestDiv = res.divergence;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }
  return { best, bestDiv };
}

export async function shrinkTrace(
  trace,
  testFn,
  { maxSteps = 10, maxAttempts = 120, matchChannel = null } = {},
) {
  if (!Array.isArray(trace) || trace.length === 0) {
    throw new RangeError('shrinkTrace requires a non-empty action trace');
  }
  const started = performance.now();
  let attempts = 0;

  async function probe(candidate) {
    if (candidate.length === 0 || attempts >= maxAttempts) {
      return { matched: false, divergence: null };
    }
    attempts += 1;
    const raw = await testFn(candidate);
    const matched = matchesTargetFailure(raw, matchChannel);
    return { matched, divergence: matched ? (raw.divergence ?? null) : null };
  }

  const initial = await probe(trace);
  if (!initial.matched) {
    throw new Error('shrinkTrace: original trace did not reproduce failure');
  }

  let current = [...trace];
  let bestDiv = initial.divergence;

  // Phase 1: Binary search shortest failing prefix (O(log N)).
  if (current.length > 1) {
    const prefix = await binarySearchPrefix(current, probe);
    if (prefix.best.length < current.length) {
      current = prefix.best;
      if (prefix.bestDiv) bestDiv = prefix.bestDiv;
    }
  }

  // Phase 2: Zeller ddmin subset/complement reduction.
  let granularity = 2;
  while (current.length > 1 && attempts < maxAttempts) {
    const chunkSize = Math.ceil(current.length / granularity);
    const chunks = [];
    for (let i = 0; i < current.length; i += chunkSize) {
      chunks.push(current.slice(i, i + chunkSize));
    }

    let reduced = false;
    // Try single subsets first (fastest huge jump when 1 action triggers failure).
    for (let i = 0; i < chunks.length && attempts < maxAttempts; i += 1) {
      const sub = chunks[i];
      if (sub.length >= current.length) continue;
      const res = await probe(sub);
      if (res.matched) {
        current = sub;
        if (res.divergence) bestDiv = res.divergence;
        granularity = 2;
        reduced = true;
        break;
      }
    }
    if (reduced) continue;

    // Try complements (removing one chunk at a time).
    for (let i = 0; i < chunks.length && attempts < maxAttempts; i += 1) {
      const comp = [];
      for (let j = 0; j < chunks.length; j += 1) {
        if (j !== i) comp.push(...chunks[j]);
      }
      if (comp.length === 0 || comp.length >= current.length) continue;
      const res = await probe(comp);
      if (res.matched) {
        current = comp;
        if (res.divergence) bestDiv = res.divergence;
        granularity = Math.max(granularity - 1, 2);
        reduced = true;
        break;
      }
    }
    if (reduced) continue;

    if (granularity >= current.length) break;
    granularity = Math.min(current.length, granularity * 2);
  }

  return {
    schema: 'diff-harness-repro-v1',
    originalLength: trace.length,
    shrunkLength: current.length,
    maxStepsTarget: maxSteps,
    withinTarget: current.length <= maxSteps,
    attempts,
    elapsedMs: Number((performance.now() - started).toFixed(3)),
    divergence: bestDiv,
    steps: current,
  };
}

export function writeReproducer(outPath, reproducer) {
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(reproducer, null, 2)}\n`, 'utf8');
  return outPath;
}
