#!/usr/bin/env node
// Permanent maintenance entrypoints — RUNNER owner (orchestration only).
// Presets: quick | regression | release. Static/fuzz stage implementations
// belong to the static/fuzz owner (scripts/qa-static.mjs,
// scripts/qa-fuzz.mjs); this file only spawns them and collects exit codes.
// Spawning uses process.execPath + argv arrays (no shell). Independent fast
// stages (static + unit) run in bounded parallel; everything else is
// sequential — never concurrent with the headless run or with each other.
import { spawn } from 'node:child_process';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const NODE = process.execPath;

const STAGE_TIMEOUTS = {
  static: 180_000,
  unit: 600_000,
  fuzz: 600_000,
  headless: 1_800_000,
};

// Outer headless stage bound inputs. CASE_CLEANUP_MS_MIRROR and
// OVERALL_SLACK_MS_MIRROR must match scripts/qa-headless.mjs
// (caseCleanupMs default + OVERALL_SLACK_MS); the allowance covers browser
// launch, fingerprint snapshots, server setup, and report generation.
const CASE_CLEANUP_MS_MIRROR = 45_000;
const OVERALL_SLACK_MS_MIRROR = 30_000;
const HEADLESS_SETUP_ALLOWANCE_MS = 600_000;
const CASE_TIMEOUT_MIN_MS = 5_000;

// quick = static + unit + headless boot/remount/fixtures subset (ordinary
// 120s fallback; the subset contains no declared long cases).
// regression = static + unit + fuzz + all headless (ordinary 300s fallback;
// declared long cases use their own defaults: first chapter 900s,
// fresh ending1 1800s).
// release = regression with the actual ending gate (all), same budgets.
// defaultCaseTimeoutMs is a FALLBACK for cases without declared timeoutMs.
// A user-supplied --case-timeout-ms is a uniform override for every case.
const PRESETS = {
  quick: {
    parallel: ['static', 'unit'],
    sequential: [{ stage: 'headless', filter: 'boot|remount|fixture', requireEnding: null }],
    defaultCaseTimeoutMs: 120_000,
  },
  regression: {
    parallel: ['static', 'unit'],
    sequential: [{ stage: 'fuzz' }, { stage: 'headless', filter: null, requireEnding: null }],
    defaultCaseTimeoutMs: 300_000,
  },
  release: {
    parallel: ['static', 'unit'],
    sequential: [{ stage: 'fuzz' }, { stage: 'headless', filter: null, requireEnding: 'all' }],
    defaultCaseTimeoutMs: 300_000,
  },
};

function stageCommand(stage, opts) {
  if (stage === 'static') return { file: 'scripts/qa-static.mjs', argv: [join(ROOT, 'scripts', 'qa-static.mjs')], owner: 'static QA worker' };
  if (stage === 'fuzz') return { file: 'scripts/qa-fuzz.mjs', argv: [join(ROOT, 'scripts', 'qa-fuzz.mjs')], owner: 'fuzz QA worker' };
  if (stage === 'unit') {
    return { file: null, argv: ['--test', 'tests/*.test.js'], owner: 'repo (node --test)' };
  }
  if (stage === 'headless') {
    const argv = [
      join(ROOT, 'scripts', 'qa-headless.mjs'),
      '--workers', String(opts.workers),
      '--default-case-timeout-ms', String(opts.defaultCaseTimeoutMs),
    ];
    if (opts.caseTimeoutMsOverride !== null && opts.caseTimeoutMsOverride !== undefined) {
      argv.push('--case-timeout-ms', String(opts.caseTimeoutMsOverride));
    }
    if (opts.filter) argv.push('--filter', opts.filter);
    if (opts.requireEnding) argv.push('--require-ending', opts.requireEnding);
    return { file: 'scripts/qa-headless.mjs', argv, owner: 'headless runner' };
  }
  throw new Error(`unknown stage: ${stage}`);
}

// Effective run budget for one selected case: an explicit uniform override
// wins; otherwise the case's declared timeoutMs; otherwise the fallback.
function effectiveBudgetMs(caseMeta, { override, fallback }) {
  if (override !== null && override !== undefined) return override;
  if (caseMeta && Number.isInteger(caseMeta.timeoutMs) && caseMeta.timeoutMs >= CASE_TIMEOUT_MIN_MS) {
    return caseMeta.timeoutMs;
  }
  return fallback;
}

// Finite conservative outer bound for the whole headless stage. One case's
// worst-case wall clock is run + 3*cleanup + slack: after the run+cleanup
// overall envelope fires, runCase can still spend the cleanup budget again
// on failure artifacts and again on context/page close. The summed
// per-case envelopes spread over the effective worker lanes, plus one
// longest envelope (packing slack) plus the run-level setup allowance
// (browser launch, fingerprints, server, report). Never below the historic
// fixed stage bound.
function computeHeadlessOuterMs({ budgets, workers, caseCleanupMs = CASE_CLEANUP_MS_MIRROR }) {
  const perCase = budgets.map((b) => b + 3 * caseCleanupMs + OVERALL_SLACK_MS_MIRROR);
  const total = perCase.reduce((a, b) => a + b, 0);
  const lanes = Math.max(1, Math.min(workers, Math.max(1, perCase.length)));
  const longest = perCase.length > 0 ? Math.max(...perCase) : 0;
  const computed = HEADLESS_SETUP_ALLOWANCE_MS + Math.ceil(total / lanes) + longest;
  return Math.max(computed, STAGE_TIMEOUTS.headless);
}

// Selected case budgets for a headless item: reads the scenarios module
// (metadata only, no browser) and applies the item filter plus the
// override/fallback precedence. Never throws: an unloadable module yields
// an empty selection with a note, and the headless run itself reports it.
async function loadHeadlessPlan({ filter, override, fallback }) {
  try {
    const mod = await import(`../tests/headless/cases.mjs?t=${Date.now()}`);
    if (!mod || !Array.isArray(mod.cases)) {
      return { budgets: [], note: 'cases.mjs has no cases array; outer bound uses the fixed floor' };
    }
    let selected = mod.cases;
    if (filter) {
      const re = new RegExp(filter);
      selected = selected.filter((c) => re.test(`${c.id} ${c.title} ${(c.tags || []).join(' ')}`));
    }
    return {
      budgets: selected.map((c) => ({ id: c.id, runBudgetMs: effectiveBudgetMs(c, { override, fallback }) })),
      note: null,
    };
  } catch (error) {
    return { budgets: [], note: `cases module unloadable (${String(error?.message || error).slice(0, 200)}); outer bound uses the fixed floor` };
  }
}

async function exists(rel) {
  try {
    const info = await stat(join(ROOT, rel));
    return info.isFile();
  } catch {
    return false;
  }
}

function runStage(stage, cmd, timeoutMs) {
  const started = Date.now();
  return new Promise((resolvePromise) => {
    let child = null;
    try {
      child = spawn(NODE, cmd.argv, { cwd: ROOT, stdio: 'inherit' });
    } catch (error) {
      resolvePromise({ stage, status: 'spawn-error', exitCode: null, elapsedMs: Date.now() - started, note: String(error?.message || error) });
      return;
    }
    let done = false;
    const finish = (result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolvePromise(result);
    };
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // ignore
      }
      finish({ stage, status: 'timeout', exitCode: null, elapsedMs: Date.now() - started, note: `exceeded ${timeoutMs}ms, killed` });
    }, timeoutMs);
    timer.unref?.();
    child.on('error', (error) => {
      finish({ stage, status: 'spawn-error', exitCode: null, elapsedMs: Date.now() - started, note: String(error?.message || error) });
    });
    child.on('close', (code, signal) => {
      const ok = code === 0;
      finish({
        stage,
        status: ok ? 'pass' : 'fail',
        exitCode: code,
        elapsedMs: Date.now() - started,
        note: ok ? '' : `exit ${code}${signal ? ` signal ${signal}` : ''}`,
      });
    });
  });
}

async function main() {
  const [presetName, ...rest] = process.argv.slice(2);
  const preset = PRESETS[presetName];
  if (!preset) {
    console.error(`Unknown preset: ${presetName} (expected one of ${Object.keys(PRESETS).join('|')})`);
    process.exit(2);
  }
  let workers = 4;
  let caseTimeoutMsOverride = null;
  const defaultCaseTimeoutMs = preset.defaultCaseTimeoutMs;
  for (let i = 0; i < rest.length; i += 1) {
    if (rest[i] === '--workers') {
      const n = Number(rest[i + 1]);
      if (!Number.isInteger(n) || n < 1 || n > 8) {
        console.error('--workers must be an integer 1..8');
        process.exit(2);
      }
      workers = n;
      i += 1;
    } else if (rest[i] === '--case-timeout-ms') {
      const n = Number(rest[i + 1]);
      if (!Number.isFinite(n) || n < CASE_TIMEOUT_MIN_MS) {
        console.error(`--case-timeout-ms must be a number >= ${CASE_TIMEOUT_MIN_MS}`);
        process.exit(2);
      }
      caseTimeoutMsOverride = Math.floor(n);
      i += 1;
    } else {
      console.error(`Unknown argument: ${rest[i]} (usage: qa-maintain.mjs <quick|regression|release> [--workers N] [--case-timeout-ms N])`);
      process.exit(2);
    }
  }

  console.log(`qa-maintain preset=${presetName} workers=${workers} defaultCaseTimeoutMs=${defaultCaseTimeoutMs} caseTimeoutOverride=${caseTimeoutMsOverride ?? 'none'}`);
  const results = [];
  const headlessPlans = [];

  // Bounded parallel: static + unit only (both read-only suites).
  const parallel = await Promise.all(
    preset.parallel.map(async (stage) => {
      const cmd = stageCommand(stage, { workers });
      if (cmd.file && !(await exists(cmd.file))) {
        return {
          stage,
          status: 'missing',
          exitCode: null,
          elapsedMs: 0,
          note: `${cmd.file} is absent (owner: ${cmd.owner}); refusing to skip — land the file, then re-run. No auto-fix applied.`,
        };
      }
      console.log(`--- stage: ${stage} ---`);
      return runStage(stage, cmd, STAGE_TIMEOUTS[stage]);
    }),
  );
  results.push(...parallel);

  for (const item of preset.sequential) {
    const cmd = stageCommand(item.stage, {
      workers,
      filter: item.filter || null,
      requireEnding: item.requireEnding || null,
      defaultCaseTimeoutMs,
      caseTimeoutMsOverride,
    });
    if (cmd.file && !(await exists(cmd.file))) {
      results.push({
        stage: item.stage,
        status: 'missing',
        exitCode: null,
        elapsedMs: 0,
        note: `${cmd.file} is absent (owner: ${cmd.owner}); refusing to skip — land the file, then re-run. No auto-fix applied.`,
      });
      continue;
    }
    let stageTimeout = STAGE_TIMEOUTS[item.stage];
    if (item.stage === 'headless') {
      const plan = await loadHeadlessPlan({ filter: item.filter || null, override: caseTimeoutMsOverride, fallback: defaultCaseTimeoutMs });
      const outer = computeHeadlessOuterMs({
        budgets: plan.budgets.map((b) => b.runBudgetMs),
        workers,
      });
      headlessPlans.push({ filter: item.filter || null, requireEnding: item.requireEnding || null, caseBudgets: plan.budgets, note: plan.note, outerTimeoutMs: outer });
      stageTimeout = outer;
    }
    console.log(`--- stage: ${item.stage}${item.filter ? ` (filter ${item.filter})` : ''}${item.requireEnding ? ` (require-ending ${item.requireEnding})` : ''}${item.stage === 'headless' ? ` (default-case-timeout-ms ${defaultCaseTimeoutMs}${caseTimeoutMsOverride !== null ? `, override ${caseTimeoutMsOverride}` : ''}; outer ${stageTimeout}ms)` : ''} ---`);
    // Stages are intentionally sequential, so the await stays inside the loop.
    results.push(await runStage(item.stage, cmd, stageTimeout));
  }

  const failed = results.filter((r) => r.status !== 'pass');
  const payload = {
    tool: 'qa-maintain',
    preset: presetName,
    workers,
    defaultCaseTimeoutMs,
    caseTimeoutMsOverride,
    startedAt: new Date().toISOString(),
    status: failed.length === 0 ? 'PASS' : 'FAIL',
    stages: results,
    headlessPlans,
  };
  try {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const dir = join(ROOT, '.analysis', 'qa', `maintain-${presetName}-${stamp}`);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'maintain.json'), `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    console.log(`maintain report: ${dir}`);
  } catch {
    // Report write is best-effort; exit code still reflects stage results.
  }
  console.log('stage summary:');
  for (const r of results) {
    console.log(`- ${r.status.toUpperCase()} ${r.stage} (${r.elapsedMs}ms)${r.note ? ` :: ${r.note}` : ''}`);
  }
  process.exit(failed.length === 0 ? 0 : 1);
}

// Import-safe exports for focused orchestration probes (tests/*.test.js):
// importing this module must not spawn any stage.
export {
  STAGE_TIMEOUTS,
  PRESETS,
  CASE_TIMEOUT_MIN_MS,
  HEADLESS_SETUP_ALLOWANCE_MS,
  stageCommand,
  effectiveBudgetMs,
  computeHeadlessOuterMs,
  loadHeadlessPlan,
};

const invokedAsMain = (() => {
  try {
    return resolve(process.argv[1] ?? '') === join(ROOT, 'scripts', 'qa-maintain.mjs');
  } catch {
    return false;
  }
})();
if (invokedAsMain) {
  await main();
}
