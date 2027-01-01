#!/usr/bin/env node
// rop6-gate: the one-command pack-6 (회색도시 2) landing gate.
//
//   node scripts/rop6-gate.mjs            the whole gate, exit 0 iff green
//   node scripts/rop6-gate.mjs --help     flags
//
// Stages (see .analysis/rop6/audit/GT1-gate-tool.md):
//   1 hygiene  eslint, U+FFFD, UTF-8, CR, imports, .analysis-in-src on the files changed vs a base
//   2 unit     tests/rop6-*.test.js + the shared named suites, node --test per file, TAP parsed
//   3 browser  every pack-6 lane through scripts/qa-headless.mjs, one after another
//   4 smoke    pack-1 and pack-5 smoke lanes
//   integrity  after the last stage: the paths git status lists (by content) and
//              the gitignored, hard-linked public/assets* trees (by stat) are
//              exactly as they were before stage 1, or the run is INCOMPLETE
// Output: gate-report.json + gate-report.txt + per-lane report dirs under
// <worktree>/.analysis/qa/gate-<id>/. The gate never builds or restages
// assets, never leaves a child process behind, and writes nothing into the
// tree outside .analysis/.

import { appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { git, loadHygieneAllowlist, resolveBase, runHygiene } from './lib/rop6-gate/hygiene.mjs';
import { runLaneStage } from './lib/rop6-gate/browser.mjs';
import { assetsSnapshot, integrityStage, treeSnapshot } from './lib/rop6-gate/integrity.mjs';
import { loadKnownRed, staleEntries } from './lib/rop6-gate/known-red.mjs';
import {
  browserLanes, distBuilt, loadLaneConfig, PACK1_APK, pack1ApkDependents, planLane, selectWork, smokeLanes, unitSuites,
} from './lib/rop6-gate/lanes.mjs';
import { ProcTracker, sweepLeaks } from './lib/rop6-gate/procs.mjs';
import {
  compareReports, decideOverall, formatDuration, renderTable, reportJsonText, stageStatusFromItems,
} from './lib/rop6-gate/report.mjs';
import { runUnitStage, unitTotals } from './lib/rop6-gate/unit.mjs';

const SELF_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_CONFIG_DIR = join(SELF_ROOT, 'scripts', 'lib', 'rop6-gate');

export const USAGE = `rop6-gate - one-command pack-6 landing gate
Usage: node scripts/rop6-gate.mjs [options]
  --base <ref>           hygiene base (default: merge-base with master, else the parent commit)
  --hygiene-all          hygiene over every tracked and untracked file (audit mode)
  --exclude <glob>       hygiene: skip matching files (repeatable; * and ** globs)
  --only <tok[,tok]>     run only these: a stage (hygiene|unit|browser|smoke), a unit suite
                         (path, basename or name, * allowed) or a lane id (desktop, phone, pp, mg, ch,
                         pages, am, cc, ..., pack1-choice-touch-live, pack5). Repeatable.
  --no-browser           skip the browser and smoke stages
  --pages                also run the pages lane (needs a built dist/; the gate never builds)
  --pack1                also run the unit suites that read the pack-1 APK (tracked on master since 4819b139; in a tree
                         without it they fail ENOENT, and that is red: no known-red entry covers it)
  --suite <path>         extra unit suite by path (repeatable)
  --unit-jobs N          unit files in parallel (default 4)
  --unit-timeout-ms N    watchdog per unit file (default 3600000: tests/rop6-build.test.js alone ran past 15 minutes on a loaded host)
  --timeout-scale X      multiply every watchdog, unit and browser (default 1; use 2 at the 30 Hz host clock)
  --drift-retries N      re-run a lane N times when only the source-drift gate failed (default 1)
  --unit-retries N       re-run a unit suite that FAILED up to N more times (default 0 = strict); a suite that only passes on a retry is reported FLAKY
  --lane-retries N       re-run a browser lane that FAILED up to N more times (default 0 = strict); a lane that only passes on a retry is reported FLAKY
  --workers N            headless browser workers per lane (default 1, range 1..8)
  --fail-fast            stop after the first red stage
  --no-sweep             skip the leftover-process sweep after each lane and the unit stage (tests only)
  --worktree <path>      gate another git worktree (default: the tree this script lives in)
  --out <dir>            output directory (default <worktree>/.analysis/qa/gate-<id>)
  --config-dir <dir>     lanes.json, module-filters.json, known-red.json, hygiene-allowlist.json
  --compare <file>       compare with a baseline JSON or a previous gate-report.json
  --json                 print gate-report.json on stdout instead of the table
  --list                 print what would run (plans every lane with qa-headless --list) and exit
  --help                 this text
Exit: 0 green (known-red allowed), 1 red or incomplete, 2 usage or config error.
Progress goes to stderr; the table (or --json) goes to stdout.`;

function parseIntRange(flag, raw, min, max, errors) {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) {
    errors.push(`${flag} must be an integer ${min}..${max}`);
    return null;
  }
  return n;
}

const BOOL_FLAG_PROPS = Object.freeze({
  '--hygiene-all': 'hygieneAll', '--no-browser': 'noBrowser', '--pages': 'pages', '--pack1': 'pack1',
  '--fail-fast': 'failFast', '--no-sweep': 'noSweep', '--json': 'json', '--list': 'list', '--help': 'help', '-h': 'help',
});

const VALUE_FLAG_HANDLERS = Object.freeze({
  '--base': (val, opts) => { opts.base = val; },
  '--exclude': (val, opts) => { opts.exclude.push(val); },
  '--only': (val, opts) => { opts.only.push(...val.split(',').map((s) => s.trim()).filter(Boolean)); },
  '--suite': (val, opts) => { opts.suite.push(val.replace(/\\/g, '/')); },
  '--unit-jobs': (val, opts, errors) => { const n = parseIntRange('--unit-jobs', val, 1, 16, errors); if (n !== null) opts.unitJobs = n; },
  '--unit-timeout-ms': (val, opts, errors) => { const n = parseIntRange('--unit-timeout-ms', val, 10000, 7200000, errors); if (n !== null) opts.unitTimeoutMs = n; },
  '--timeout-scale': (val, opts, errors) => {
    const n = Number(val);
    if (!Number.isFinite(n) || n < 0.1 || n > 20) errors.push('--timeout-scale must be a number 0.1..20');
    else opts.timeoutScale = n;
  },
  '--drift-retries': (val, opts, errors) => { const n = parseIntRange('--drift-retries', val, 0, 5, errors); if (n !== null) opts.driftRetries = n; },
  '--unit-retries': (val, opts, errors) => { const n = parseIntRange('--unit-retries', val, 0, 3, errors); if (n !== null) opts.unitRetries = n; },
  '--lane-retries': (val, opts, errors) => { const n = parseIntRange('--lane-retries', val, 0, 3, errors); if (n !== null) opts.laneRetries = n; },
  '--worktree': (val, opts) => { opts.worktree = val; },
  '--out': (val, opts) => { opts.out = val; },
  '--config-dir': (val, opts) => { opts.configDir = val; },
  '--compare': (val, opts) => { opts.compare = val; },
});

export function parseArgs(argv) {
  const opts = {
    base: null, hygieneAll: false, exclude: [], only: [], noBrowser: false, pages: false, pack1: false, suite: [],
    unitJobs: 4, unitTimeoutMs: 3600000, timeoutScale: 1, driftRetries: 1, unitRetries: 0, laneRetries: 0, workers: 1, failFast: false, noSweep: false, worktree: null, out: null,
    configDir: null, compare: null, json: false, list: false, help: false,
  };
  const errors = [];
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const value = () => {
      const v = argv[i + 1];
      if (v === undefined || (v.startsWith('--') && v.length > 2)) {
        errors.push(`missing value for ${a}`);
        return null;
      }
      i += 1;
      return v;
    };
    const int = (min, max) => {
      const v = value();
      if (v === null) return null;
      const n = Number(v);
      if (!Number.isInteger(n) || n < min || n > max) {
        errors.push(`${a} must be an integer ${min}..${max}`);
        return null;
      }
      return n;
    };
    if (Object.hasOwn(BOOL_FLAG_PROPS, a)) {
      opts[BOOL_FLAG_PROPS[a]] = true;
      continue;
    }
    if (Object.hasOwn(VALUE_FLAG_HANDLERS, a)) {
      const v = value();
      if (v !== null) VALUE_FLAG_HANDLERS[a](v, opts, errors);
      continue;
    }
    switch (a) {
      case '--workers': { const n = int(1, 8); if (n !== null) opts.workers = n; break; }
      default: errors.push(`unknown argument: ${a}`);
    }
  }
  if (opts.noBrowser && opts.only.some((t) => t === 'browser' || t === 'smoke')) {
    errors.push('--no-browser contradicts --only browser|smoke');
  }
  return { opts, errors };
}

function stamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function gitText(root, args) {
  try {
    return String(git(root, args, { allowFail: true }).stdout).trim();
  } catch {
    return '';
  }
}

// Builds the report object from finished stage results (pure; tests call it).
export function assembleReport({ meta, stages, knownRed = [], compareDoc = null, leaks = [], environment = null, selection, partial }) {
  const knownRedMatches = [];
  const flaky = [];
  const matchedIds = new Set();
  const ranUnitFiles = new Set();
  const ranCases = new Set();
  for (const s of stages) {
    if (s.id === 'unit') {
      for (const f of s.files || []) {
        if (f.status !== 'missing') ranUnitFiles.add(f.path);
        if (f.flaky) {
          const first = (f.attempts || [])[0] || {};
          flaky.push({ stage: 'unit', where: f.path, attempts: f.attempts.map((a) => a.status), firstFailure: String(first.note || (first.failures && first.failures[0] ? `${first.failures[0].name}: ${first.failures[0].error}` : '')).slice(0, 240) });
        }
        for (const k of f.knownRed || []) {
          knownRedMatches.push({ stage: 'unit', where: f.path, entry: k.entry, detail: `${k.test}${k.line ? ` (line ${k.line})` : ''}` });
          matchedIds.add(k.entry);
        }
      }
    } else if (s.id === 'browser' || s.id === 'smoke') {
      for (const l of s.lanes || []) {
        if (l.flaky) {
          const first = (l.attempts || [])[0] || {};
          flaky.push({ stage: s.id, where: l.id, attempts: l.attempts.map((a) => a.status), firstFailure: (first.failures || []).map((x) => `${x.id}: ${String(x.text || '').slice(0, 120)}`).join(' | ').slice(0, 240) });
        }
        for (const c of l.cases || []) ranCases.add(`${l.id}:${c.id}`);
        for (const f of l.failures || []) {
          if (f.knownRed) {
            knownRedMatches.push({ stage: s.id, where: `${l.id}:${f.id}`, entry: f.knownRed, detail: String(f.text || '').slice(0, 120) });
            matchedIds.add(f.knownRed);
          }
        }
      }
    }
  }
  const stale = staleEntries(knownRed, { matchedIds, ranUnitFiles, ranCases });
  const hyg = stages.find((s) => s.id === 'hygiene');
  const active = stages.filter((s) => s.status !== 'skipped');
  const overall = decideOverall(active);
  const report = {
    tool: 'rop6-gate',
    schema: 1,
    ...meta,
    partial,
    selection,
    overall,
    stages,
    knownRedMatches,
    flaky,
    staleKnownRed: stale,
    staleAllowlist: hyg && hyg.staleAllowlist ? hyg.staleAllowlist : [],
    leaks,
    environment,
  };
  if (compareDoc) report.compare = compareReports(report, compareDoc);
  return report;
}

function skippedStage(id, note) {
  return { id, status: 'skipped', durationMs: 0, note };
}

function loadGateConfig(opts, configDir) {
  let cfg;
  let entries;
  let allow;
  let compareDoc = null;
  try {
    cfg = loadLaneConfig(configDir);
    entries = loadKnownRed(join(configDir, 'known-red.json'));
    allow = loadHygieneAllowlist(join(configDir, 'hygiene-allowlist.json'));
    if (opts.compare) compareDoc = JSON.parse(readFileSync(resolve(opts.compare), 'utf8'));
  } catch (error) {
    console.error(`config error: ${error.message}`);
    return null;
  }
  return { cfg, entries, allow, compareDoc };
}

function resolveGateSelection(opts, root, cfg) {
  const suites = unitSuites(root, cfg);
  const addSuite = (path, group) => {
    if (!suites.some((s) => s.path === path)) suites.push({ path, group, exists: existsSync(join(root, path)) });
  };
  if (opts.pack1) for (const p of pack1ApkDependents(root)) addSuite(p, 'pack1');
  for (const p of opts.suite) addSuite(p, 'extra');
  const lanes = [...browserLanes(root, cfg), ...smokeLanes(cfg)];
  const sel = selectWork({
    only: opts.only, suites, lanes, pages: opts.pages, noBrowser: opts.noBrowser, extraSuiteExists: (p) => existsSync(join(root, p)),
  });
  if (sel.unmatched.length > 0) {
    console.error(`unknown --only token(s): ${sel.unmatched.join(', ')}\n`
      + `stages: hygiene, unit, browser, smoke\nlanes: ${lanes.map((l) => l.id).join(', ')}\nunit suites: ${suites.length} (path, basename or name)`);
    return null;
  }
  let hygieneBase = null;
  if (sel.stages.hygiene) {
    try {
      hygieneBase = resolveBase(root, opts.base);
    } catch (error) {
      console.error(error.message);
      return null;
    }
  }
  const unitRun = sel.suites || suites.filter((s) => s.group !== 'pack1' || opts.pack1);
  const laneRun = (stage) => sel.lanesFor(stage);
  return { suites, lanes, sel, hygieneBase, unitRun, laneRun };
}

function runListPlan({ opts, root, sel, unitRun, laneRun, entries }) {
  const out = [];
  out.push(`worktree ${root}`);
  out.push(`hygiene: ${sel.stages.hygiene ? `changed files vs ${opts.base || 'merge-base with master'}` : 'not selected'}`);
  out.push(`unit: ${sel.stages.unit ? `${unitRun.length} suite(s), ${opts.unitJobs} in parallel` : 'not selected'}`);
  if (sel.stages.unit) for (const s of unitRun) out.push(`  ${s.exists ? '' : '(MISSING) '}${s.path} [${s.group}]`);
  let bad = 0;
  for (const stage of ['browser', 'smoke']) {
    out.push(`${stage}: ${sel.stages[stage] ? `${laneRun(stage).length} lane(s)` : 'not selected'}`);
    if (!sel.stages[stage]) continue;
    for (const lane of laneRun(stage)) {
      const plan = planLane(root, lane);
      if (!plan.ok) bad += 1;
      out.push(`  ${lane.id}: ${lane.module} /${lane.filter}/ -> ${plan.selected.length} of ${plan.moduleCases} case(s)${plan.ok ? '' : ` ERROR ${plan.error}`} [${lane.source}${lane.optIn ? `, opt-in ${lane.optIn}` : ''}]`);
    }
  }
  out.push(`known-red entries: ${entries.map((e) => e.id).join(', ') || '(none)'}`);
  console.log(out.join('\n'));
  return bad > 0 ? 1 : 0;
}

function createReportPublisher({ meta, stages, entries, compareDoc, leaks, environment, selection, partial, t0, outDir }) {
  return (mode) => {
    // mode: 'running' (between stages), 'final', 'aborted'
    const report = assembleReport({
      meta: { ...meta, finishedAt: mode === 'running' ? null : new Date().toISOString(), elapsedMs: Date.now() - t0, running: mode === 'running' },
      stages, knownRed: entries, compareDoc, leaks, environment: environment(), selection, partial,
    });
    if (mode === 'aborted') report.overall = { status: 'ABORTED', exitCode: 130, reasons: ['aborted by signal'] };
    try {
      writeFileSync(join(outDir, 'gate-report.json'), reportJsonText(report), 'utf8');
      if (mode !== 'running') writeFileSync(join(outDir, 'gate-report.txt'), renderTable(report), 'utf8');
    } catch (error) {
      console.error(`cannot write the report: ${error.message}`);
    }
    return report;
  };
}

function createRunContext({ opts, root, configDir, cfg, entries, allow, compareDoc, hygieneBase, sel, unitRun, laneRun }) {
  const startedAt = new Date();
  const runId = `gate-${stamp(startedAt)}-${Math.random().toString(36).slice(2, 7)}`;
  const outDir = opts.out ? resolve(opts.out) : join(root, '.analysis', 'qa', runId);
  mkdirSync(outDir, { recursive: true });
  const logFile = join(outDir, 'gate.log');
  const t0 = Date.now();
  const log = (msg) => {
    const s = Math.round((Date.now() - t0) / 1000);
    const line = `[+${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}] ${msg}`;
    process.stderr.write(`${line}\n`);
    try {
      appendFileSync(logFile, `${line}\n`);
    } catch {
      // the console copy stands
    }
  };
  const tracker = new ProcTracker({ observeLinuxChildren: !opts.noSweep });
  const leaks = [];
  const stages = [];
  const ctx = {
    opts, root, configDir, cfg, entries, allow, compareDoc, hygieneBase, sel, unitRun, laneRun,
    outDir, log, tracker, leaks, stages, stop: false, unitFiles: [], reporting: null,
  };
  const abort = (why) => {
    const killed = tracker.killAll();
    if (killed.length > 0) log(`${why}: killed ${killed.length} child process tree(s)`);
  };
  process.on('exit', () => {
    tracker.killAll();
  });
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK']) {
    process.on(sig, () => {
      abort(`caught ${sig}`);
      if (ctx.reporting) ctx.reporting('aborted');
      process.exit(130);
    });
  }
  process.on('uncaughtException', (error) => {
    abort('uncaught error');
    console.error(error);
    process.exit(2);
  });
  const meta = {
    runId,
    startedAt: startedAt.toISOString(),
    finishedAt: null,
    elapsedMs: 0,
    running: true,
    worktree: root,
    branch: gitText(root, ['rev-parse', '--abbrev-ref', 'HEAD']),
    head: gitText(root, ['rev-parse', 'HEAD']),
    node: process.version,
    platform: process.platform,
    argv: process.argv.slice(2),
    outDir,
    configDir,
  };
  const pack1Dependents = pack1ApkDependents(root);
  // read at every publish: tests/rop6-build.test.js (stage 2) writes <worktree>/dist,
  // which is what lets the pages lane run later in the same gate
  const distAtStart = distBuilt(root);
  const environment = () => ({
    pack1Apk: { name: PACK1_APK, present: existsSync(join(root, PACK1_APK)), dependentSuites: pack1Dependents },
    dist: { built: distBuilt(root), builtAtStart: distAtStart },
  });
  const selection = {
    only: opts.only,
    stages: sel.stages,
    unitFiles: sel.stages.unit ? unitRun.length : 0,
    lanes: ['browser', 'smoke'].flatMap((st) => (sel.stages[st] ? laneRun(st).map((l) => l.id) : [])),
    pages: opts.pages,
    noBrowser: opts.noBrowser,
    pack1: opts.pack1,
    retries: { unit: opts.unitRetries, lane: opts.laneRetries, drift: opts.driftRetries },
  };
  const partial = opts.only.length > 0;
  const publish = createReportPublisher({ meta, stages, entries, compareDoc, leaks, environment, selection, partial, t0, outDir });
  ctx.publish = publish;
  ctx.reporting = (mode) => publish(mode);
  ctx.settle = (stage) => {
    stages.push(stage);
    publish('running');
    if (opts.failFast && (stage.status === 'fail' || stage.status === 'incomplete')) ctx.stop = true;
  };
  log(`rop6-gate ${runId} in ${root} (head ${meta.head.slice(0, 8)}, branch ${meta.branch}); out ${relative(root, outDir).replace(/\\/g, '/')}`);
  return ctx;
}

async function runHygieneStageStep(ctx) {
  const { sel, root, opts, hygieneBase, allow, log, settle } = ctx;
  if (!sel.stages.hygiene) settle(skippedStage('hygiene', 'not selected'));
  else {
    try {
      const h = await runHygiene({ root, baseArg: opts.base, resolved: hygieneBase, all: opts.hygieneAll, exclude: opts.exclude, allow, log });
      log(`hygiene ${h.status.toUpperCase()}: ${h.changedCount} file(s), ${h.findings.filter((f) => f.severity === 'error').length} error finding(s), ${h.findings.filter((f) => f.severity === 'warn').length} warning(s)`);
      settle(h);
    } catch (error) {
      log(`hygiene ERROR: ${error.message}`);
      settle({
        id: 'hygiene', status: 'incomplete', durationMs: 0, changedCount: 0, changed: [], note: error.message,
        base: { ref: opts.base || '?', sha: '', how: '', head: '' }, checks: {}, findings: [{ severity: 'error', check: 'hygiene', file: '', line: 0, message: error.message }], staleAllowlist: [],
      });
    }
  }
}

async function runUnitStageStep(ctx) {
  const { sel, root, opts, unitRun, cfg, entries, tracker, log, outDir, leaks, settle } = ctx;
  if (ctx.stop) {
    settle(skippedStage('unit', 'skipped by --fail-fast'));
    return ctx.unitFiles;
  }
  if (!sel.stages.unit) {
    settle(skippedStage('unit', 'not selected'));
    return ctx.unitFiles;
  }
  const t = Date.now();
  log(`unit: ${unitRun.length} suite(s), ${opts.unitJobs} in parallel`);
  const files = await runUnitStage({
    root, suites: unitRun, jobs: opts.unitJobs, timeoutMs: Math.ceil(opts.unitTimeoutMs * opts.timeoutScale), entries, tracker, log, outDir, slowFirst: cfg.unit.slowFirst || [], exclusive: cfg.unit.exclusive || [], retries: opts.unitRetries,
  });
  if (!opts.noSweep) {
    const found = sweepLeaks(files.flatMap((f) => (f.procs || []).filter((p) => p.pid).map((p) => ({ pid: p.pid, spawnedAt: p.spawnedAt, exitedAt: p.exitedAt, label: `unit ${f.path}` }))), { log, tracker });
    leaks.push(...found.leaks);
  }
  ctx.unitFiles = files;
  const totals = unitTotals(files);
  const status = stageStatusFromItems(files);
  log(`unit ${status.toUpperCase()}: ${totals.pass}/${totals.tests} tests over ${totals.files} file(s), ${totals.knownRed} known-red, ${formatDuration(Date.now() - t)}`);
  settle({ id: 'unit', status, durationMs: Date.now() - t, files, totals });
  return files;
}

async function runLaneStageStep(ctx, id, label) {
  const { sel, root, opts, laneRun, outDir, entries, tracker, log, leaks, settle } = ctx;
  if (ctx.stop) settle(skippedStage(id, 'skipped by --fail-fast'));
  else if (!sel.stages[id]) settle(skippedStage(id, opts.noBrowser ? '--no-browser' : 'not selected'));
  else {
    const t = Date.now();
    const todo = laneRun(id);
    log(`${label}: ${todo.length} lane(s), one after another`);
    const results = await runLaneStage({
      root, lanes: todo, stageId: id, outDir, scale: opts.timeoutScale, driftRetries: opts.driftRetries, failRetries: opts.laneRetries, workers: opts.workers, entries, tracker, log, leaks, sweep: !opts.noSweep, unitFiles: ctx.unitFiles,
    });
    const status = stageStatusFromItems(results);
    log(`${id} ${status.toUpperCase()}: ${results.map((l) => `${l.id} ${l.status} ${l.counts.pass}/${l.counts.total}`).join(', ')}`);
    settle({ id, status, durationMs: Date.now() - t, lanes: results });
  }
}

function runIntegrityStageStep(ctx, treeBefore, assetsBefore) {
  if (!treeBefore) return;
  const t = Date.now();
  const integrity = integrityStage({
    before: treeBefore, after: treeSnapshot(ctx.root, { exclude: [ctx.outDir] }), assetsBefore, assetsAfter: assetsSnapshot(ctx.root), durationMs: 0,
  });
  integrity.durationMs = Date.now() - t;
  ctx.log(`integrity ${integrity.status.toUpperCase()}: ${integrity.note}`);
  ctx.stages.push(integrity);
}

async function main() {
  const { opts, errors } = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(USAGE);
    return 0;
  }
  if (errors.length > 0) {
    console.error(`${errors.join('\n')}\n\n${USAGE}`);
    return 2;
  }
  const root = opts.worktree ? resolve(opts.worktree) : SELF_ROOT;
  if (!existsSync(join(root, '.git'))) {
    console.error(`--worktree ${root} is not a git worktree (no .git)`);
    return 2;
  }
  const configDir = opts.configDir ? resolve(opts.configDir) : DEFAULT_CONFIG_DIR;
  const loaded = loadGateConfig(opts, configDir);
  if (!loaded) return 2;
  const { cfg, entries, allow, compareDoc } = loaded;
  // what exists and what was asked for
  const resolved = resolveGateSelection(opts, root, cfg);
  if (!resolved) return 2;
  const { sel, hygieneBase, unitRun, laneRun } = resolved;

  if (opts.list) return runListPlan({ opts, root, sel, unitRun, laneRun, entries });

  // run
  const ctx = createRunContext({
    opts, root, configDir, cfg, entries, allow, compareDoc, hygieneBase, sel, unitRun, laneRun,
  });

  // the gate must leave the working tree as it found it (checked by content after the last stage)
  const watchTree = sel.stages.unit || sel.stages.browser || sel.stages.smoke;
  const treeBefore = watchTree ? treeSnapshot(root, { exclude: [ctx.outDir] }) : null;
  // the gitignored, hard-linked public/assets* trees: git status cannot see a restage there
  const assetsBefore = watchTree ? assetsSnapshot(root) : null;

  // 1 hygiene
  await runHygieneStageStep(ctx);

  // 2 unit
  // the unit stage's results, for lanes that need a suite to have passed
  ctx.unitFiles = await runUnitStageStep(ctx);

  // 3 browser, 4 smoke
  for (const [id, label] of [['browser', 'BROWSER'], ['smoke', 'SMOKE']]) {
    await runLaneStageStep(ctx, id, label);
  }

  runIntegrityStageStep(ctx, treeBefore, assetsBefore);
  const report = ctx.publish('final');
  if (opts.json) process.stdout.write(reportJsonText(report));
  else process.stdout.write(renderTable(report));
  return report.overall.exitCode;
}

export { main };

// True when this file is the entry point (real paths, so a junction or a
// different drive-letter case cannot make the gate silently do nothing).
const invokedAsMain = (() => {
  try {
    const self = realpathSync(fileURLToPath(import.meta.url));
    const entry = realpathSync(resolve(process.argv[1] ?? ''));
    return process.platform === 'win32' ? self.toLowerCase() === entry.toLowerCase() : self === entry;
  } catch {
    return false;
  }
})();
if (invokedAsMain) {
  const code = await main();
  process.exitCode = code;
  // children are already gone; let stdout/stderr drain, then leave
  await new Promise((r) => process.stdout.write('', r));
  await new Promise((r) => process.stderr.write('', r));
  process.exit(code);
}
