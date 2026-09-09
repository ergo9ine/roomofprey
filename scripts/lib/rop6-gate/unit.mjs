// Stage 2 (UNIT): each suite runs as its own `node --test --test-reporter=tap
// <file>` process (so the TAP stream belongs to exactly one file), several
// files in parallel. The runner's own summary gives the counts; failing
// tests are matched against known-red.json one by one.

import { statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { cleanChildEnv } from './lanes.mjs';
import { matchUnitFailure } from './known-red.mjs';
import { failureLines, leafFailures, parseTap, rootCause, tapCounts, testPath } from './tap.mjs';
import { runProcess } from './procs.mjs';

function firstLine(text, max = 240) {
  return String(text).split('\n').find((l) => l.trim() !== '')?.trim().slice(0, max) ?? '';
}

// run = { exitCode, signal, timedOut, stdout, stderr, error, durationMs }
// -> { path, status, counts, durationMs, exitCode, failures[], knownRed[], note }
//   status: pass | known-red | fail | timeout | error
export function evaluateUnitFile({ path, run, entries = [], root = '.' }) {
  const result = {
    path, status: 'pass', counts: null, durationMs: run.durationMs ?? null, exitCode: run.exitCode ?? null, failures: [], knownRed: [], note: '',
  };
  if (run.error) return { ...result, status: 'error', note: `spawn failed: ${run.error}` };
  const parsed = parseTap(run.stdout);
  const c = tapCounts(parsed);
  result.counts = { tests: c.tests, pass: c.pass, fail: c.fail, cancelled: c.cancelled, skipped: c.skipped, todo: c.todo, suites: c.suites };
  // what a runner prints while it is being killed is not a count: a killed file reports none
  if (run.timedOut) return { ...result, counts: null, status: 'timeout', note: `killed by the ${Math.round((run.durationMs || 0) / 1000)}s watchdog` };
  if (!parsed.summary) {
    const tail = firstLine(String(run.stderr || '').trim().split('\n').slice(-3).join('\n'));
    return { ...result, status: 'error', note: `no TAP summary (exit ${run.exitCode}${run.signal ? `, signal ${run.signal}` : ''})${tail ? `: ${tail}` : ''}` };
  }
  if (c.tests === 0) return { ...result, status: 'fail', note: 'zero tests ran (a suite that runs nothing proves nothing)' };

  const leaf = leafFailures(parsed);
  const fileLevelText = parsed.comments.join('\n');
  // One entry consumes ONE failure: the first distinct failure it matches
  // consumes it, and a second distinct match is a NEW failure (red, naming
  // the entry and both). Leaves cancelled under one failed hook share their
  // cause, so they consume once together.
  const consumed = new Map(); // entry id -> [{ cause, path }]
  for (const t of leaf) {
    // a cancelled test is judged by the ancestor that failed for a reason of its own (a before() hook that threw)
    const cause = rootCause(t);
    const fileLevel = cause.depth === 0 && cause.yaml.exitCode !== undefined;
    const lines = failureLines(cause, path);
    const entry = matchUnitFailure(entries, { file: path, test: cause, fileLevelText: fileLevel ? fileLevelText : '' }, root);
    const item = {
      name: testPath(t),
      line: lines.length > 0 ? lines[0] : null,
      error: String(cause.yaml.error ?? '').slice(0, 400),
      code: cause.yaml.code ?? null,
      fileLevel,
      ...(cause !== t ? { cause: testPath(cause) } : {}),
    };
    if (entry) {
      const prior = consumed.get(entry.id) || [];
      if (prior.length > 0 && !prior.some((m) => m.cause === cause)) {
        result.failures.push({ ...item, hiddenBehind: entry.id, hiddenBehindFirst: prior[0].path });
      } else {
        if (!prior.some((m) => m.cause === cause)) {
          prior.push({ cause, path: item.name });
          consumed.set(entry.id, prior);
        }
        result.knownRed.push({ entry: entry.id, test: item.name, line: item.line, ...(cause !== t ? { cause: item.cause } : {}) });
      }
    } else result.failures.push(item);
  }
  // the runner counts tests that failed for their own reason under `fail` and tests cancelled by a failing
  // parent under `cancelled` (a failing describe() block is neither: it is a suite)
  const plainFailure = (t) => !t.ok && !t.directive && t.yaml.type !== 'suite';
  const countedFailing = parsed.tests.filter((t) => plainFailure(t) && t.yaml.failureType !== 'cancelledByParent').length;
  const countedCancelled = parsed.tests.filter((t) => plainFailure(t) && t.yaml.failureType === 'cancelledByParent').length;
  const broken = c.fail > 0 || c.cancelled > 0 || run.exitCode !== 0;
  if (!broken) {
    // every test skipped (or todo): nothing ran to a verdict, which proves as little as zero tests
    if (c.pass === 0) return { ...result, status: 'fail', note: `no test passed: ${c.skipped} skipped, ${c.todo} todo (a suite that runs nothing proves nothing)` };
    if (c.skipped > 0) result.note = `${c.skipped} skipped`;
    return result;
  }
  if (leaf.length === 0) {
    return { ...result, status: 'fail', note: `exit ${run.exitCode}, fail ${c.fail}, cancelled ${c.cancelled}, but the TAP shows no failing test` };
  }
  if (result.failures.length > 0) {
    // a before/after hook that ran out of its own time budget on a loaded host fails EVERY test of the file this way
    const hook = leaf.some((t) => rootCause(t).yaml.failureType === 'hookFailed' && result.failures.some((f) => f.name === testPath(t)))
      ? ' - a before/after hook failed (a hook that overran its own time budget on a loaded host looks exactly like this): re-run the suite alone with --only before calling it a regression'
      : '';
    const second = result.failures.filter((f) => f.hiddenBehind).map((f) => `"${f.name}" also matches known-red ${f.hiddenBehind} (already consumed by "${f.hiddenBehindFirst}"): new failure`);
    const secondNote = second.length > 0 ? ` - ${second.join('; ')}` : '';
    return { ...result, status: 'fail', note: `${result.failures.length} failing test(s)${result.knownRed.length > 0 ? `, ${result.knownRed.length} known-red` : ''}${hook}${secondNote}` };
  }
  // every leaf failure is allowlisted: make sure the runner's counts say nothing else is broken
  if (c.fail !== countedFailing) return { ...result, status: 'fail', note: `the summary counts ${c.fail} failing test(s) but the TAP shows ${countedFailing}` };
  if (c.cancelled !== countedCancelled) return { ...result, status: 'fail', note: `the summary counts ${c.cancelled} cancelled test(s) but the TAP shows ${countedCancelled}` };
  const cancelledNote = countedCancelled > 0 ? `, ${countedCancelled} cancelled under a known-red parent` : '';
  return { ...result, status: 'known-red', note: `${result.knownRed.length} known-red failure(s)${cancelledNote}, the rest green` };
}

export function unitTotals(files) {
  const t = { files: files.length, tests: 0, pass: 0, fail: 0, cancelled: 0, skipped: 0, todo: 0, knownRed: 0, green: 0 };
  for (const f of files) {
    if (f.counts) {
      t.tests += f.counts.tests;
      t.pass += f.counts.pass;
      t.fail += f.counts.fail;
      t.cancelled += f.counts.cancelled;
      t.skipped += f.counts.skipped;
      t.todo += f.counts.todo;
    }
    t.knownRed += f.knownRed ? f.knownRed.length : 0;
    if (f.status === 'pass' || f.status === 'known-red') t.green += 1;
  }
  return t;
}

// Start order of the pool: the suites named in `slowFirst` (in that order), then
// the rest by source size, largest first (a cheap stand-in for run time), then
// list order. Only the start order changes; results keep the list order.
// -> [{ s, i, size }]
export function orderSuites(suites, sizes, slowFirst = []) {
  const rank = (path) => {
    const at = slowFirst.indexOf(path);
    return at === -1 ? Infinity : at;
  };
  return suites.map((s, i) => ({ s, i, size: sizes.get(s.path) || 0 }))
    .sort((a, b) => {
      const ra = rank(a.s.path);
      const rb = rank(b.s.path);
      if (ra !== rb) return ra === Infinity ? 1 : rb === Infinity ? -1 : ra - rb;
      return b.size - a.size || a.i - b.i;
    });
}

// Suites that must have the machine to themselves (an I/O-heavy build that has its own
// time budget) run first, one at a time, before the pool starts.
// -> { alone: [{ s, i, size }] in the configured order, pool: the rest in start order }
export function splitExclusive(order, exclusive = []) {
  const pool = [...order];
  const alone = [];
  for (const path of exclusive) {
    const at = pool.findIndex((o) => o.s.path === path);
    if (at !== -1) alone.push(pool.splice(at, 1)[0]);
  }
  return { alone, pool };
}

// suites: [{ path, group, exists }] -> results in the same order
export async function runUnitStage({
  root, suites, jobs = 4, timeoutMs = 3600000, entries = [], tracker = null, log = () => {}, outDir = null, slowFirst = [], exclusive = [], heartbeatMs = 180000, retries = 0,
}) {
  const results = new Array(suites.length);
  const sizes = new Map();
  for (const s of suites) {
    try {
      sizes.set(s.path, statSync(join(root, s.path)).size);
    } catch {
      sizes.set(s.path, 0);
    }
  }
  const { alone, pool } = splitExclusive(orderSuites(suites, sizes, slowFirst), exclusive);
  let tapDir = null;
  if (outDir) {
    tapDir = join(outDir, 'unit');
    mkdirSync(tapDir, { recursive: true });
  }
  // a long suite prints nothing until it ends: say what is still running
  const running = new Map();
  const beat = setInterval(() => {
    if (running.size > 0) log(`unit still running: ${[...running].map(([p, t]) => `${p} ${Math.round((Date.now() - t) / 60000)}m`).join(', ')}`);
  }, heartbeatMs);
  beat.unref();
  const runOne = async ({ s, i }) => {
    if (!s.exists) {
      results[i] = { path: s.path, group: s.group, status: 'missing', counts: null, durationMs: 0, exitCode: null, failures: [], knownRed: [], note: 'configured suite does not exist in this worktree' };
      log(`unit MISSING ${s.path}`);
      return;
    }
    // A suite that FAILED (or errored) is re-run up to `retries` more times; every attempt is kept in
    // `attempts`, the last one decides, and a suite that only passed on a retry is marked flaky.
    const attempts = [];
    const procs = [];
    let ev = null;
    for (let attempt = 1; ; attempt += 1) {
      running.set(s.path, Date.now());
      const run = await runProcess({
        file: process.execPath,
        args: ['--test', '--test-reporter=tap', s.path],
        cwd: root,
        env: cleanChildEnv(),
        timeoutMs,
        tracker,
        label: `unit ${s.path}`,
      });
      running.delete(s.path);
      if (tapDir) {
        const base = `${s.path.replace(/[\\/]/g, '__')}${attempt > 1 ? `.attempt${attempt}` : ''}`;
        try {
          writeFileSync(join(tapDir, `${base}.tap`), run.stdout, 'utf8');
          if (run.stderr) writeFileSync(join(tapDir, `${base}.stderr.txt`), run.stderr, 'utf8');
        } catch {
          // raw output is forensic only
        }
      }
      ev = evaluateUnitFile({ path: s.path, run, entries, root });
      procs.push({ pid: run.pid, spawnedAt: run.spawnedAt, exitedAt: run.exitedAt });
      attempts.push({ attempt, status: ev.status, counts: ev.counts, durationMs: run.durationMs, note: ev.note, failures: ev.failures.slice(0, 3) });
      const c = ev.counts;
      log(`unit ${ev.status.toUpperCase().padEnd(9)} ${s.path} ${c ? `${c.pass}/${c.tests}` : '-'} ${Math.round((run.durationMs || 0) / 100) / 10}s${ev.note ? ` :: ${ev.note}` : ''}${attempt > 1 ? ` [attempt ${attempt}]` : ''}`);
      if ((ev.status !== 'fail' && ev.status !== 'error') || attempt > retries) break;
      log(`unit RETRY ${s.path}: attempt ${attempt} ended ${ev.status}; running it again`);
    }
    const settled = ev.status === 'pass' || ev.status === 'known-red';
    results[i] = {
      ...ev,
      group: s.group,
      pid: procs[procs.length - 1].pid,
      spawnedAt: procs[procs.length - 1].spawnedAt,
      exitedAt: procs[procs.length - 1].exitedAt,
      procs,
      ...(attempts.length > 1 ? { attempts, flaky: settled } : {}),
    };
  };
  for (const o of alone) {
    log(`unit: ${o.s.path} runs alone first (exclusive: it is I/O heavy and has its own time budget)`);
    await runOne(o);
  }
  let next = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(jobs, pool.length)) }, async () => {
    for (;;) {
      const idx = next;
      next += 1;
      if (idx >= pool.length) return;
      await runOne(pool[idx]);
    }
  });
  await Promise.all(workers);
  clearInterval(beat);
  return results;
}
