#!/usr/bin/env node
// @ts-check
// Unified Multi-Pack QA Gate (T0-T4) — single canonical orchestrator (E3 G5).
//
// Usage:
//   node scripts/qa-gate.mjs --list [--json]
//   node scripts/qa-gate.mjs <quick|regression|release> [options]
//   node scripts/qa-gate.mjs --tier <T0|T1|T2|T3|T4> [--pack N] [--changed] [options]
//   node scripts/qa-gate.mjs --pack <1..6> [--fast] [--sub <name>] [options]
//   node scripts/qa-gate.mjs --shared [--fast] | --native | --audit-tools | --python
//
// Exit: 0 pass (allowlisted known-red allowed outside T1) | 1 fail/incomplete | 2 usage/config error.
import { existsSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { runLaneStage } from './lib/rop6-gate/browser.mjs';
import { assetsSnapshot, integrityStage, treeSnapshot } from './lib/rop6-gate/integrity.mjs';
import { loadKnownRed } from './lib/rop6-gate/known-red.mjs';
import { browserLanes, cleanChildEnv, loadLaneConfig } from './lib/rop6-gate/lanes.mjs';
import { ProcTracker, runProcess, sweepLeaks } from './lib/rop6-gate/procs.mjs';
import { formatDuration, stageStatusFromItems } from './lib/rop6-gate/report.mjs';
import { leafFailures, parseTap, rootCause, tapCounts, testPath } from './lib/rop6-gate/tap.mjs';
import { runUnitStage, unitTotals } from './lib/rop6-gate/unit.mjs';
import { classifyTests, loadTiersConfig, selectClassifiedTests } from './lib/qa-gate/classifier.mjs';

const SELF_ROOT = resolve(import.meta.dirname, '..');
const QA_GATE_CONFIG_DIR = join(SELF_ROOT, 'scripts', 'lib', 'qa-gate');
const ROP6_GATE_CONFIG_DIR = join(SELF_ROOT, 'scripts', 'lib', 'rop6-gate');
const PRESET_NAMES = new Set(['quick', 'regression', 'release']);
const VALID_TIERS = new Set(['T0', 'T1', 'T2', 'T3', 'T4']);
const UNPROVEN_PHYSICAL_SURFACES = Object.freeze([
  'physical-android-opengl-1px',
  'physical-ios-safari-touch-audio',
  'speaker-pcm-waveform',
]);

export const QA_GATE_USAGE = `qa-gate — unified multi-pack QA gate (T0-T4)
Usage: node scripts/qa-gate.mjs [quick|regression|release] [options]
  --list                  list all classified tests (0 unclassified), tiers, packs, and lanes
  --tier <T0|T1|T2|T3|T4> run a specific verification tier
  --pack <1..6>           scope to pack 1..6 (repeatable)
  --fast                  run T1 pure-JS unit tests only (<= 10s, 0 silent skips)
  --sub <subsystem>       filter unit tests by subsystem (vm|render|ui|minigames|saves|audio|resources|qa)
  --shared                run shared/cross-pack unit tests
  --native                run T3 native-backed JS suites + Python suites
  --audit-tools           run T3 rop-audit-* + rop1-mini-difference-sets.test.mjs (--experimental-vm-modules)
  --python                run all Python suites via unittest
  --parity                run 5-method non-visual parity suite (canaries + self-test; --pack adds per-pack audit)
  --changed               diff-scoped static / touched-pack selection
  --base <ref>            git base ref for --changed
  --jobs N / --unit-jobs N parallel unit workers (default 4)
  --workers N             headless browser workers (default 4)
  --timeout-scale X       scale watchdogs (default 1)
  --no-browser            skip Playwright Chromium stages
  --pages                 include opt-in built dist/ pages lane
  --fail-fast             stop after first failing stage
  --no-sweep              skip leftover-process sweep
  --out <dir>             report output directory
  --json                  print JSON report to stdout
  --help                  show this help`;

function readArgValue(arg, argv, i, errors) {
  const eq = arg.indexOf('=');
  if (eq !== -1) return { flag: arg.slice(0, eq), val: arg.slice(eq + 1), advance: 0 };
  const v = argv[i + 1];
  if (v === undefined || (v.startsWith('--') && v.length > 2)) {
    errors.push(`missing value for ${arg}`);
    return { flag: arg, val: null, advance: 0 };
  }
  return { flag: arg, val: v, advance: 1 };
}

function parseIntRange(flag, raw, min, max, errors) {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) {
    errors.push(`${flag} must be an integer ${min}..${max}`);
    return null;
  }
  return n;
}

const VALUE_FLAG_HANDLERS = Object.freeze({
  '--tier': (val, opts, errors) => {
    const up = val.toUpperCase();
    if (!VALID_TIERS.has(up)) errors.push(`--tier must be one of T0..T4 (got ${val})`);
    else opts.tier = up;
  },
  '--pack': (val, opts, errors) => {
    const n = parseIntRange('--pack', val, 1, 6, errors);
    if (n !== null && !opts.packs.includes(n)) opts.packs.push(n);
  },
  '--sub': (val, opts) => { opts.sub = val; },
  '--base': (val, opts) => { opts.base = val; },
  '--out': (val, opts) => { opts.out = val; },
  '--jobs': (val, opts, errors) => {
    const n = parseIntRange('--jobs', val, 1, 16, errors);
    if (n !== null) opts.unitJobs = n;
  },
  '--unit-jobs': (val, opts, errors) => {
    const n = parseIntRange('--unit-jobs', val, 1, 16, errors);
    if (n !== null) opts.unitJobs = n;
  },
  '--workers': (val, opts, errors) => {
    const n = parseIntRange('--workers', val, 1, 8, errors);
    if (n !== null) opts.workers = n;
  },
  '--timeout-scale': (val, opts, errors) => {
    const n = Number(val);
    if (!Number.isFinite(n) || n < 0.1 || n > 20) errors.push('--timeout-scale must be 0.1..20');
    else opts.timeoutScale = n;
  },
});

function parseFlagOption(arg, argv, i, opts, errors) {
  const eq = arg.indexOf('=');
  const flag = eq === -1 ? arg : arg.slice(0, eq);
  if (!Object.hasOwn(VALUE_FLAG_HANDLERS, flag)) {
    errors.push(`unknown argument: ${arg}`);
    return 0;
  }
  const { val, advance } = readArgValue(arg, argv, i, errors);
  if (val !== null) VALUE_FLAG_HANDLERS[flag](val, opts, errors);
  return advance;
}

const BOOL_FLAGS = Object.freeze({
  '--list': 'list',
  '--fast': 'fast',
  '--shared': 'shared',
  '--native': 'native',
  '--audit-tools': 'auditTools',
  '--python': 'python',
  '--parity': 'parity',
  '--changed': 'changed',
  '--no-browser': 'noBrowser',
  '--pages': 'pages',
  '--fail-fast': 'failFast',
  '--no-sweep': 'noSweep',
  '--json': 'json',
  '--help': 'help',
  '-h': 'help',
});

export function parseQaGateArgs(argv) {
  const opts = {
    preset: null, tier: null, packs: [], fast: false, sub: null,
    shared: false, native: false, auditTools: false, python: false, parity: false,
    changed: false, base: null, list: false, noBrowser: false, pages: false,
    failFast: false, noSweep: false, json: false, help: false,
    unitJobs: 4, workers: 4, timeoutScale: 1, out: null,
  };
  const errors = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (PRESET_NAMES.has(arg) && !opts.preset) {
      opts.preset = arg;
      continue;
    }
    if (Object.hasOwn(BOOL_FLAGS, arg)) {
      opts[BOOL_FLAGS[arg]] = true;
      continue;
    }
    i += parseFlagOption(arg, argv, i, opts, errors);
  }
  return { opts, errors };
}

function discoverHeadlessLanes(root, tiersConfig) {
  const byPack = {};
  const packLanes = tiersConfig.headless?.packLanes || {};
  for (const [pack, spec] of Object.entries(packLanes)) {
    if (spec === 'inherit-rop6-gate') {
      try {
        const rop6Cfg = loadLaneConfig(ROP6_GATE_CONFIG_DIR);
        byPack[pack] = browserLanes(root, rop6Cfg);
      } catch {
        byPack[pack] = [];
      }
    } else if (Array.isArray(spec)) {
      byPack[pack] = spec.map((l) => ({ ...l, stage: 'browser', source: 'tiers-registry' }));
    }
  }
  return byPack;
}

function renderListText(classified, headlessByPack, knownRed, opts, selected) {
  const c = classified.counts;
  const lines = [
    `qa-gate inventory: ${c.total} test files classified, ${c.unclassified} unclassified`,
    `  tiers: T1=${c.byTier.T1} (fast pure JS) | T2=${c.byTier.T2} (full pack/host) | T3=${c.byTier.T3} (native/audit/python) | T4=${c.byTier.T4} (exclusive packaging)`,
    '  packs:',
  ];
  for (const p of ['pack1', 'pack2', 'pack3', 'pack4', 'pack5', 'pack6', 'shared', 'audit-tools', 'python']) {
    const total = c.byPack[p] || 0;
    const fast = c.fastByPack[p] || 0;
    const lanes = headlessByPack[p] ? `, headless=${headlessByPack[p].length} lane(s)` : '';
    const fastNote = p === 'audit-tools' || p === 'python' ? '' : ` (T1 fast=${fast})`;
    lines.push(`    ${p.padEnd(12)} total=${String(total).padStart(4)}${fastNote}${lanes}`);
  }
  lines.push(`  special: exclusive=${c.exclusive}, native/apk=${c.native}, audit-tools=${c.auditTools}, python=${c.python}`);
  lines.push(`  known-red entries: ${knownRed.map((e) => e.id).join(', ') || '(none)'}`);
  if (classified.unclassified.length > 0) {
    lines.push(`  UNCLASSIFIED (${classified.unclassified.length}): ${classified.unclassified.slice(0, 20).join(', ')}`);
  }
  const hasFilter = opts.tier || opts.packs.length > 0 || opts.fast || opts.shared || opts.native || opts.auditTools || opts.python || opts.sub;
  if (hasFilter) {
    lines.push(`  selected: ${selected.length} test file(s)`);
    for (const t of selected.slice(0, 40)) {
      lines.push(`    [${t.tier}/${t.pack}] ${t.path} (${t.runner})`);
    }
    if (selected.length > 40) lines.push(`    ... and ${selected.length - 40} more`);
  }
  if (opts.packs.length > 0) {
    const exclusiveForPacks = classified.tests.filter((t) => t.exclusive
      && opts.packs.includes(Number(String(t.pack).replace('pack', ''))));
    if (exclusiveForPacks.length > 0) {
      lines.push(`  exclusive (T4, outside --pack execution): ${exclusiveForPacks.length} test file(s)`);
      for (const t of exclusiveForPacks) lines.push(`    [${t.tier}/${t.pack}] ${t.path} (${t.runner})`);
    }
  }
  return `${lines.join('\n')}\n`;
}

async function runT0Static({ root, changed, packs, tracker, timeoutScale }) {
  const args = [join(root, 'scripts', 'qa-static.mjs'), '--complexity-strict'];
  if (changed) args.push('--changed');
  if (packs.length === 1) args.push('--pack', String(packs[0]));
  const run = await runProcess({
    file: process.execPath,
    args,
    cwd: root,
    env: cleanChildEnv(),
    timeoutMs: Math.ceil(180_000 * timeoutScale),
    tracker,
    label: 'T0 qa-static',
  });
  const status = run.exitCode === 0 ? 'pass' : run.timedOut ? 'timeout' : 'fail';
  const failures = status === 'pass'
    ? []
    : `${run.stdout}\n${run.stderr}`.split(/\r?\n/).filter((l) => /\[.+\/.+\]|FAIL|error/i.test(l)).slice(0, 10);
  return {
    id: 'static',
    domain: 'domain_a_unit_static',
    status,
    exitCode: run.exitCode,
    durationMs: run.durationMs,
    failures,
    stdout: run.stdout.trim(),
    stderr: run.stderr.trim(),
  };
}

async function runT0PyResources({ root, tracker, timeoutScale }) {
  const run = await runProcess({
    file: process.execPath,
    args: [join(root, 'scripts', 'run-python.mjs'), join(root, 'scripts', 'check_py_resources.py')],
    cwd: root,
    env: cleanChildEnv(),
    timeoutMs: Math.ceil(60_000 * timeoutScale),
    tracker,
    label: 'T0 py-resources',
  });
  const status = run.exitCode === 0 ? 'pass' : run.timedOut ? 'timeout' : 'fail';
  const failures = status === 'pass'
    ? []
    : `${run.stdout}\n${run.stderr}`.split(/\r?\n/).filter((l) => l.trim() !== '').slice(0, 10);
  return {
    id: 'py-resources',
    domain: 'domain_a_unit_static',
    status,
    exitCode: run.exitCode,
    durationMs: run.durationMs,
    failures,
    stdout: run.stdout.trim(),
    stderr: run.stderr.trim(),
  };
}

const PARITY_CANARY_SCRIPTS = Object.freeze([
  'tools/parity-suite/static-structural-diff.mjs',
  'tools/parity-suite/domain-invariants.mjs',
  'tools/parity-suite/run-catch-probe.mjs',
  'tools/parity-suite/frame-continuity-runner.mjs',
]);

function parityRunStatus(run) {
  return run.timedOut ? 'timeout' : run.exitCode === 0 ? 'pass' : 'fail';
}

function parityRunFailures(run) {
  if (run.exitCode === 0 && !run.timedOut) return [];
  const lines = `${run.stdout}\n${run.stderr}`.split(/\r?\n/).filter((l) => l.trim() !== '');
  return [lines.slice(0, 10).join('\n') || `exit=${run.exitCode}`];
}

function parityStageFromRun(id, run) {
  return {
    id,
    domain: 'domain_a_unit_static',
    status: parityRunStatus(run),
    durationMs: run.durationMs,
    exitCode: run.exitCode,
    failures: parityRunFailures(run),
  };
}

export async function runParityCanaries({ root, tracker, timeoutScale = 1 }) {
  const started = Date.now();
  const checks = [];
  for (const script of PARITY_CANARY_SCRIPTS) {
    const run = await runProcess({
      file: process.execPath,
      args: [join(root, script), '--canary'],
      cwd: root,
      env: cleanChildEnv(),
      timeoutMs: Math.ceil(60_000 * timeoutScale),
      tracker,
      label: `parity-canary ${script}`,
    });
    const id = script.split('/').pop().replace(/\.mjs$/, '');
    const status = parityRunStatus(run);
    checks.push({
      id,
      name: id,
      label: `parity-canary ${script} --canary`,
      status,
      ok: status === 'pass',
      exitCode: run.exitCode,
      durationMs: run.durationMs,
      failures: parityRunFailures(run),
    });
  }
  const status = checks.some((c) => c.status === 'timeout')
    ? 'timeout'
    : checks.every((c) => c.status === 'pass') ? 'pass' : 'fail';
  const failures = checks.flatMap((c) => c.failures.map((f) => `${c.id}: ${f}`));
  return {
    id: 'parity-canary',
    domain: 'domain_a_unit_static',
    status,
    durationMs: Date.now() - started,
    checks,
    failures,
  };
}

export async function runParityFlag({ root, opts, tracker }) {
  const timeoutScale = opts.timeoutScale ?? 1;
  /** @type {QaGateStage[]} */
  const stages = [];
  stages.push(await runParityCanaries({ root, tracker, timeoutScale }));
  const selfRun = await runProcess({
    file: process.execPath,
    args: ['--experimental-vm-modules', '--test', join(root, 'tests/unit/audit/parity-suite-self.test.js')],
    cwd: root,
    env: cleanChildEnv(),
    timeoutMs: Math.ceil(180_000 * timeoutScale),
    tracker,
    label: 'parity-self',
  });
  stages.push(parityStageFromRun('parity-self', selfRun));
  if (opts.packs.length > 0) {
    for (const pack of opts.packs) {
      const packRun = await runProcess({
        file: process.execPath,
        args: [
          join(root, 'tools/parity-suite/run-pack-audit.mjs'),
          '--pack', String(pack),
          '--methods', 'static-diff,invariants,catch-probe',
          '--out-root', '.analysis/parity-audit-gate',
        ],
        cwd: root,
        env: cleanChildEnv(),
        timeoutMs: Math.ceil(900_000 * timeoutScale),
        tracker,
        label: `parity-pack${pack}`,
      });
      stages.push(parityStageFromRun(`parity-pack${pack}`, packRun));
    }
  }
  return stages;
}

function chunkArray(items, size) {
  const chunks = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

// Report each distinct cause once, even when a failing hook cancels many tests.
function appendBatchFailureDetails(failures, parsed) {
  const causes = [...new Set(leafFailures(parsed).map(rootCause))];
  const shown = causes.slice(0, 8);
  for (const cause of shown) {
    const location = String(cause.yaml.location ?? '').replace(/\\+/g, '/').slice(0, 260);
    const reason = String(cause.yaml.error ?? cause.yaml.code ?? cause.yaml.failureType ?? '')
      .replace(/\s+/g, ' ').trim().slice(0, 400);
    failures.push(`"${testPath(cause).slice(0, 240)}"${location ? ` (${location})` : ''}${reason ? ` — ${reason}` : ''}`);
  }
  if (causes.length > shown.length) {
    failures.push(`${causes.length - shown.length} more TAP failure causes`);
  }
}

// Runs JS tests in fast batched `node --test --test-reporter=tap` chunks.
// In strictNoSkip mode (T1), any skipped test or zero-test result fails closed.
async function runBatchedNodeTests({ root, tests, vmModules = false, strictNoSkip = false, tracker, timeoutMs, label, jobs }) {
  const started = Date.now();
  const batches = chunkArray(tests.map((t) => t.path), 200);
  const totals = { files: tests.length, tests: 0, pass: 0, fail: 0, cancelled: 0, skipped: 0, todo: 0 };
  const failures = [];
  let worstStatus = 'pass';

  for (let b = 0; b < batches.length; b += 1) {
    const batch = batches[b];
    const args = [...(vmModules ? ['--experimental-vm-modules'] : []),
      '--test', '--test-reporter=tap', `--test-concurrency=${jobs}`, ...batch];
    const run = await runProcess({
      file: process.execPath,
      args,
      cwd: root,
      env: cleanChildEnv(),
      timeoutMs,
      tracker,
      label: `${label} batch ${b + 1}/${batches.length}`,
    });
    const parsed = parseTap(run.stdout);
    const c = tapCounts(parsed);
    totals.tests += c.tests;
    totals.pass += c.pass;
    totals.fail += c.fail;
    totals.cancelled += c.cancelled;
    totals.skipped += c.skipped;
    totals.todo += c.todo;

    if (run.timedOut) {
      worstStatus = 'timeout';
      failures.push(`batch ${b + 1} timed out after ${Math.round(run.durationMs / 1000)}s`);
      appendBatchFailureDetails(failures, parsed);
    } else if (run.exitCode !== 0 || c.fail > 0 || c.cancelled > 0 || c.tests === 0) {
      worstStatus = 'fail';
      const detail = (run.error ?? run.stderr.trim().split('\n').slice(-4).join(' | ')).slice(0, 600);
      failures.push(`batch ${b + 1} exit=${run.exitCode} fail=${c.fail} cancelled=${c.cancelled} tests=${c.tests}${detail ? ` :: ${detail}` : ''}`);
      appendBatchFailureDetails(failures, parsed);
    } else if (strictNoSkip && c.skipped > 0) {
      worstStatus = 'fail';
      failures.push(`batch ${b + 1} had ${c.skipped} silent skip(s) (forbidden in T1 fast tier)`);
    }
  }
  return {
    id: label,
    domain: vmModules ? 'domain_b_arm_diff' : 'domain_a_unit_static',
    status: worstStatus,
    durationMs: Date.now() - started,
    totals,
    failures,
  };
}

function parsePythonUnittestSummary(text) {
  const ran = /Ran (\d+) tests? in ([0-9.]+)s/.exec(text);
  const skipped = /skipped=(\d+)/.exec(text);
  const failed = /failures=(\d+)/.exec(text);
  const errored = /errors=(\d+)/.exec(text);
  const total = ran ? Number(ran[1]) : 0;
  const skipCount = skipped ? Number(skipped[1]) : 0;
  const failCount = (failed ? Number(failed[1]) : 0) + (errored ? Number(errored[1]) : 0);
  return { tests: total, pass: Math.max(0, total - failCount - skipCount), fail: failCount, skipped: skipCount };
}

async function runPythonSuites({ root, tests, tracker, timeoutScale }) {
  const started = Date.now();
  const modules = tests.map((t) => t.path.replace(/\.py$/, '').replace(/\//g, '.'));
  const args = [join(root, 'scripts', 'run-python.mjs'), '-m', 'unittest', '-v', ...modules];
  const run = await runProcess({
    file: process.execPath,
    args,
    cwd: root,
    env: cleanChildEnv(),
    timeoutMs: Math.ceil(600_000 * timeoutScale),
    tracker,
    label: 'python unittest',
  });
  const combined = `${run.stdout}\n${run.stderr}`;
  const counts = parsePythonUnittestSummary(combined);
  const status = run.timedOut ? 'timeout' : (run.exitCode === 0 && counts.tests > 0 && counts.fail === 0 ? 'pass' : 'fail');
  return {
    id: 'python',
    domain: 'domain_a_unit_static',
    status,
    durationMs: Date.now() - started,
    files: tests.length,
    totals: counts,
    exitCode: run.exitCode,
    failures: status === 'pass' ? [] : [combined.trim().split('\n').slice(-12).join('\n')],
  };
}

/**
 * @typedef {Record<string, any> & {
 *   id: string,
 *   domain: string,
 *   status: string,
 *   durationMs: number,
 *   exitCode?: number | null,
 *   totals?: Record<string, any>,
 *   failures?: string[],
 *   files?: any[],
 *   lanes?: any[],
 * }} QaGateStage
 */

/**
 * @param {Record<string, any>} params
 * @returns {Promise<QaGateStage[]>}
 */
async function runSelectedTests({ root, selected, opts, knownRed, tracker, outDir }) {
  /** @type {QaGateStage[]} */
  const stages = [];
  if (selected.length === 0) {
    stages.push({ id: 'unit', domain: 'domain_a_unit_static', status: 'fail', durationMs: 0, failures: ['zero tests matched selector'] });
    return stages;
  }
  const pyTests = selected.filter((t) => t.runner === 'python-unittest');
  const exclusiveJs = selected.filter((t) => t.exclusive && t.runner !== 'python-unittest');
  const vmModJs = selected.filter((t) => !t.exclusive && t.runner === 'node-test-vm-modules');
  const plainJs = selected.filter((t) => !t.exclusive && t.runner === 'node-test');

  if (exclusiveJs.length > 0) {
    const t0 = Date.now();
    const suites = exclusiveJs.map((t) => ({ path: t.path, group: t.pack, exists: existsSync(join(root, t.path)) }));
    const files = await runUnitStage({
      root,
      suites,
      jobs: 1,
      timeoutMs: Math.ceil(3_600_000 * opts.timeoutScale),
      entries: knownRed,
      tracker,
      outDir,
      exclusive: exclusiveJs.map((t) => t.path),
    });
    stages.push({
      id: 'unit-exclusive',
      domain: 'domain_a_unit_static',
      status: stageStatusFromItems(files),
      durationMs: Date.now() - t0,
      totals: unitTotals(files),
      files,
    });
  }
  if (plainJs.length > 0) {
    const strictNoSkip = opts.fast || opts.tier === 'T1' || (opts.shared && !opts.tier);
    const label = strictNoSkip ? 'unit-fast' : 'unit';
    stages.push(await runBatchedNodeTests({
      root,
      tests: plainJs,
      vmModules: false,
      strictNoSkip,
      tracker,
      jobs: opts.unitJobs,
      timeoutMs: Math.ceil((strictNoSkip ? 60_000 : 600_000) * opts.timeoutScale),
      label,
    }));
  }
  if (vmModJs.length > 0) {
    stages.push(await runBatchedNodeTests({
      root,
      tests: vmModJs,
      vmModules: true,
      strictNoSkip: false,
      tracker,
      jobs: opts.unitJobs,
      timeoutMs: Math.ceil(600_000 * opts.timeoutScale),
      label: 'audit-tools',
    }));
  }
  if (pyTests.length > 0) {
    stages.push(await runPythonSuites({ root, tests: pyTests, tracker, timeoutScale: opts.timeoutScale }));
  }
  return stages;
}

/**
 * Parse every `FAIL ...` block from headless stdout so multiple failing
 * browser cases are not collapsed to a single trailing slice. Indented
 * detail lines (e.g. `  :: ...`) immediately following a FAIL line are
 * folded into that entry. Falls back to stderr / trailing stdout when no
 * FAIL line was printed (crash/timeout before any case reported).
 * @param {{ exitCode: number | null, stdout: string, stderr: string }} run
 * @returns {string[]}
 */
function headlessFailures(run) {
  if (run.exitCode === 0) return [];
  /** @type {string[]} */
  const failures = [];
  let collecting = false;
  for (const line of run.stdout.split(/\r?\n/)) {
    if (/^FAIL\b/.test(line)) {
      failures.push(line);
      collecting = true;
    } else if (collecting && /^\s+\S/.test(line)) {
      failures[failures.length - 1] += `\n${line}`;
    } else {
      collecting = false;
    }
  }
  const stderr = run.stderr.trim();
  if (stderr) failures.push(stderr);
  if (failures.length === 0) failures.push(stderr || run.stdout.trim().slice(-400));
  return failures;
}

async function runHeadlessQuick({ root, filter, workers, requireEnding, tracker, timeoutScale }) {
  const args = [join(root, 'scripts', 'qa-headless.mjs'), '--workers', String(workers)];
  if (filter) args.push('--filter', filter);
  if (requireEnding) args.push('--require-ending', requireEnding);
  const run = await runProcess({
    file: process.execPath,
    args,
    cwd: root,
    env: cleanChildEnv(),
    timeoutMs: Math.ceil(1_800_000 * timeoutScale),
    tracker,
    label: 'headless',
  });
  return {
    id: 'browser',
    domain: 'domain_c_browser_live',
    status: run.timedOut ? 'timeout' : run.exitCode === 0 ? 'pass' : 'fail',
    exitCode: run.exitCode,
    durationMs: run.durationMs,
    failures: headlessFailures(run),
  };
}

/**
 * @param {Record<string, any>} params
 * @returns {Promise<QaGateStage[]>}
 */
async function runPresetFlow({ root, opts, classified, tiersConfig, headlessByPack, knownRed, tracker, outDir }) {
  /** @type {QaGateStage[]} */
  const stages = [];
  const preset = opts.preset;
  const shouldStop = () => opts.failFast && stages.some((s) => s.status !== 'pass' && s.status !== 'known-red');

  // Stage 1: Static T0
  stages.push(await runT0Static({
    root,
    changed: preset === 'quick' && (opts.changed || opts.packs.length === 0),
    packs: opts.packs,
    tracker,
    timeoutScale: opts.timeoutScale,
  }));
  stages.push(await runT0PyResources({ root, tracker, timeoutScale: opts.timeoutScale }));
  if (shouldStop()) return stages;

  // Stage 2: Unit tests
  const unitSelector = preset === 'quick'
    ? (opts.packs.length > 0 ? { packs: opts.packs, fast: true } : { tier: 'T1', fast: true })
    : preset === 'regression'
      ? { tier: 'T2' }
      : { tier: 'T4' };
  const selected = selectClassifiedTests(classified, unitSelector);
  stages.push(...await runSelectedTests({ root, selected, opts: { ...opts, fast: preset === 'quick' }, knownRed, tracker, outDir }));
  if (shouldStop()) return stages;

  // Stage 3: Fuzz / model verifier (regression & release)
  if (preset === 'regression' || preset === 'release') {
    const fuzzRun = await runProcess({
      file: process.execPath,
      args: [join(root, 'scripts', 'qa-fuzz.mjs')],
      cwd: root,
      env: cleanChildEnv(),
      timeoutMs: Math.ceil(300_000 * opts.timeoutScale),
      tracker,
      label: 'qa-fuzz',
    });
    stages.push({
      id: 'fuzz',
      domain: 'domain_a_unit_static',
      status: fuzzRun.exitCode === 0 ? 'pass' : 'fail',
      durationMs: fuzzRun.durationMs,
      exitCode: fuzzRun.exitCode,
    });
    stages.push(await runParityCanaries({ root, tracker, timeoutScale: opts.timeoutScale }));
  }
  if (shouldStop()) return stages;

  // Stage 4: Headless browser (unless --no-browser)
  if (!opts.noBrowser) {
    if (preset === 'quick') {
      stages.push(await runHeadlessQuick({
        root,
        filter: tiersConfig.headless?.quickFilter || 'boot|remount|fixture',
        workers: opts.workers,
        requireEnding: null,
        tracker,
        timeoutScale: opts.timeoutScale,
      }));
    } else {
      stages.push(await runHeadlessQuick({
        root,
        filter: null,
        workers: opts.workers,
        requireEnding: preset === 'release' ? 'all' : null,
        tracker,
        timeoutScale: opts.timeoutScale,
      }));
      const p56Lanes = [...(headlessByPack.pack5 || []), ...(headlessByPack.pack6 || [])]
        .filter((l) => !l.optIn || (l.optIn === 'pages' && opts.pages));
      if (p56Lanes.length > 0) {
        const t0 = Date.now();
        const lanes = await runLaneStage({
          root, lanes: p56Lanes, stageId: 'browser-p56', outDir, scale: opts.timeoutScale, entries: knownRed, tracker, sweep: !opts.noSweep, workers: opts.workers,
        });
        stages.push({ id: 'browser-p56', domain: 'domain_c_browser_live', status: stageStatusFromItems(lanes), durationMs: Date.now() - t0, lanes });
      }
    }
  }
  return stages;
}

function buildFinalReport({ root, startedAt, stages, classified, knownRed, outDir }) {
  const failedStages = stages.filter((s) => s.status !== 'pass' && s.status !== 'known-red' && s.status !== 'skipped');
  const status = failedStages.length === 0 ? 'PASS' : 'FAIL';
  const exitCode = failedStages.length === 0 ? 0 : 1;
  return {
    tool: 'qa-gate',
    schema: 1,
    startedAt: startedAt.toISOString(),
    finishedAt: new Date().toISOString(),
    elapsedMs: Date.now() - startedAt.getTime(),
    worktree: root,
    status,
    exitCode,
    inventory: classified.counts,
    domain_a_unit_static: stages.filter((s) => s.domain === 'domain_a_unit_static'),
    domain_b_arm_diff: stages.filter((s) => s.domain === 'domain_b_arm_diff'),
    domain_c_browser_live: stages.filter((s) => s.domain === 'domain_c_browser_live'),
    unproven_physical_surfaces: [...UNPROVEN_PHYSICAL_SURFACES],
    knownRedCount: knownRed.length,
    stages,
    outDir,
  };
}

function printSummary(report, asJson) {
  if (asJson) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return;
  }
  console.log(`qa-gate: ${report.status} (${formatDuration(report.elapsedMs)}) -> exit ${report.exitCode}`);
  for (const s of report.stages) {
    const t = s.totals ? ` pass=${s.totals.pass}/${s.totals.tests}${s.totals.skipped ? ` skip=${s.totals.skipped}` : ''}` : '';
    console.log(`  [${s.domain}] ${s.id}: ${s.status.toUpperCase()} (${formatDuration(s.durationMs)})${t}`);
    for (const f of (s.failures || []).slice(0, 5)) console.log(`    - ${f}`);
  }
}

/**
 * @param {Record<string, any>} params
 * @returns {Promise<QaGateStage[]>}
 */
async function runGateStages({ root, opts, classified, tiersConfig, headlessByPack, knownRed, tracker, outDir }) {
  if (opts.parity) {
    return runParityFlag({ root, opts, tracker });
  }
  if (opts.preset) {
    return runPresetFlow({ root, opts, classified, tiersConfig, headlessByPack, knownRed, tracker, outDir });
  }
  if (opts.tier === 'T0') {
    const staticStage = await runT0Static({ root, changed: opts.changed, packs: opts.packs, tracker, timeoutScale: opts.timeoutScale });
    const pyResStage = await runT0PyResources({ root, tracker, timeoutScale: opts.timeoutScale });
    return [staticStage, pyResStage];
  }
  const selected = selectClassifiedTests(classified, opts);
  const stages = await runSelectedTests({ root, selected, opts, knownRed, tracker, outDir });
  if (opts.tier === 'T2' && opts.packs.length === 1 && !opts.noBrowser) {
    const packKey = `pack${opts.packs[0]}`;
    const rv = tiersConfig.routeVerifiers?.[packKey];
    if (rv && existsSync(join(root, rv.script))) {
      const r = await runProcess({
        file: process.execPath, args: [join(root, rv.script), ...rv.args], cwd: root, env: cleanChildEnv(), timeoutMs: Math.ceil(300_000 * opts.timeoutScale), tracker, label: `${packKey}-route`,
      });
      stages.push({ id: `${packKey}-route`, domain: 'domain_a_unit_static', status: r.exitCode === 0 ? 'pass' : 'fail', durationMs: r.durationMs, exitCode: r.exitCode });
    }
  }
  return stages;
}

export async function main(argv = process.argv.slice(2), root = SELF_ROOT) {
  const { opts, errors } = parseQaGateArgs(argv);
  if (opts.help) { console.log(QA_GATE_USAGE); return 0; }
  if (errors.length > 0) { console.error(`qa-gate: ${errors.join('; ')}\n\n${QA_GATE_USAGE}`); return 2; }

  let tiersConfig;
  let knownRed;
  try {
    tiersConfig = loadTiersConfig(join(QA_GATE_CONFIG_DIR, 'tiers.json'));
    knownRed = loadKnownRed(join(QA_GATE_CONFIG_DIR, 'known-red.json'));
  } catch (error) {
    console.error(`qa-gate config error: ${error.message}`);
    return 2;
  }

  const classified = classifyTests(root, tiersConfig);
  const headlessByPack = discoverHeadlessLanes(root, tiersConfig);
  if (opts.list) {
    const selected = selectClassifiedTests(classified, opts);
    if (opts.json) {
      process.stdout.write(`${JSON.stringify({ tool: 'qa-gate', counts: classified.counts, unclassified: classified.unclassified, headlessByPack: Object.fromEntries(Object.entries(headlessByPack).map(([k, v]) => [k, v.length])), knownRed: knownRed.map((e) => e.id), selectedCount: selected.length }, null, 2)}\n`);
    } else {
      process.stdout.write(renderListText(classified, headlessByPack, knownRed, opts, selected));
    }
    return classified.unclassified.length === 0 ? 0 : 1;
  }

  const startedAt = new Date();
  const stamp = startedAt.toISOString().replace(/[:.]/g, '-');
  const outDir = opts.out ? resolve(root, opts.out) : join(root, '.analysis', 'qa', `qa-gate-${stamp}`);
  mkdirSync(outDir, { recursive: true });
  const tracker = new ProcTracker();
  const watchTree = opts.preset === 'release' || opts.tier === 'T4';
  const treeBefore = watchTree ? treeSnapshot(root, { exclude: [outDir] }) : null;
  const assetsBefore = watchTree ? assetsSnapshot(root) : null;

  let stages;
  try {
    stages = await runGateStages({ root, opts, classified, tiersConfig, headlessByPack, knownRed, tracker, outDir });
    if (treeBefore) {
      const integ = integrityStage({
        before: treeBefore, after: treeSnapshot(root, { exclude: [outDir] }), assetsBefore, assetsAfter: assetsSnapshot(root),
      });
      stages.push({ ...integ, domain: 'domain_a_unit_static' });
    }
  } finally {
    tracker.killAll();
    if (!opts.noSweep && tracker.all.length > 0 && watchTree) {
      sweepLeaks(tracker.all.map((p) => ({ pid: p.pid, spawnedAt: p.spawnedAt, exitedAt: p.exitedAt, label: p.label })));
    }
  }

  const report = buildFinalReport({ root, startedAt, stages, classified, knownRed, outDir });
  writeFileSync(join(outDir, 'gate-report.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  printSummary(report, opts.json);
  return report.exitCode;
}

const invokedAsMain = (() => {
  try {
    const self = realpathSync(import.meta.filename);
    const entry = realpathSync(resolve(process.argv[1] ?? ''));
    return process.platform === 'win32' ? self.toLowerCase() === entry.toLowerCase() : self === entry;
  } catch {
    return false;
  }
})();
if (invokedAsMain) {
  process.exit(await main());
}
