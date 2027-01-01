#!/usr/bin/env node
// Method ② live runner: unified ARM32/Thumb-2 lockstep differential audit.
//   node tools/parity-suite/lockstep-runner.mjs --canary
//   node tools/parity-suite/lockstep-runner.mjs --pack <1..6|all> [--seeds 5] [--steps 25]
//     [--mode strict-original|patched] [--entry title|newgame] [--out <file>] [--skip-ui-diff]
// Exit codes: 0 ok, 1 findings (defect > 0), 2 error / blocked / bad args.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createFinding, createMethodReport, writeJsonReport, defaultPackOutDir } from './lib/report-schema.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(HERE, '..', '..');
const METHOD = 'lockstep';
const PACKS = [1, 2, 3, 4, 5, 6];
const MODES = ['strict-original', 'patched'];
const ENTRIES = ['title', 'newgame'];
const SUBTOOL_TIMEOUT_MS = 600000;
const SUBTOOL_MAX_BUFFER = 64 * 1024 * 1024;

export function usage() {
  return [
    'Usage: node tools/parity-suite/lockstep-runner.mjs --pack <1..6|all> [--seeds 5] [--steps 25] [--mode strict-original|patched] [--entry title|newgame] [--out <file>] [--skip-ui-diff] [--canary]',
    '  --canary            Run the three lockstep canaries only (Pack 1 CLI + Pack 5/6 VM fuzz), print a compact JSON summary, exit 0/1.',
    '  --pack <1..6|all>   Target pack(s). Packs 1-4 use the JS-driver lockstep (Pack 1 also cursor/camera); Packs 5-6 use the Thumb-2 VM oracle + fuzz (+ UI diff).',
    '  --seeds <N>         Episodes/seeds per sub-tool (default: 5).',
    '  --steps <M>         Steps/ops per episode (default: 25).',
    '  --mode <mode>       Comparator mode for Packs 1-4 (default: strict-original).',
    '  --entry <entry>     Boot entry for Packs 1-4 JS driver: title (adapter Title screen) or newgame (default: title).',
    '  --out <file>        Report file for a single pack, or output directory for --pack all.',
    '  --skip-ui-diff      Packs 5-6: skip the rop5/rop6 UI differential run.',
    'Exit codes: 0 ok, 1 findings (defect > 0), 2 error / blocked / bad args.',
  ].join('\n');
}

export function parseArgs(argv) {
  const opts = {
    pack: null, seeds: 5, steps: 25, mode: 'strict-original', entry: 'title',
    out: null, skipUiDiff: false, canary: false, help: false,
  };
  const errors = [];
  const valueFlags = new Set(['--pack', '--seeds', '--steps', '--mode', '--entry', '--out']);
  const takeValue = (flag, inline, i) => {
    if (inline !== null) return { value: inline, next: i };
    if (i + 1 >= argv.length || argv[i + 1].startsWith('--')) {
      errors.push(`missing value for ${flag}`);
      return { value: null, next: i };
    }
    return { value: argv[i + 1], next: i + 1 };
  };
  for (let i = 0; i < argv.length; i += 1) {
    const raw = argv[i];
    const eq = raw.indexOf('=');
    const flag = eq > 0 && raw.startsWith('--') ? raw.slice(0, eq) : raw;
    const inline = eq > 0 && raw.startsWith('--') ? raw.slice(eq + 1) : null;
    if (flag === '--canary') { opts.canary = true; continue; }
    if (flag === '--skip-ui-diff') { opts.skipUiDiff = true; continue; }
    if (flag === '--help' || flag === '-h') { opts.help = true; continue; }
    if (!valueFlags.has(flag)) { errors.push(`unknown argument: ${raw}`); continue; }
    const { value, next } = takeValue(flag, inline, i);
    i = next;
    if (value === null) continue;
    if (flag === '--pack') opts.pack = value;
    else if (flag === '--seeds') opts.seeds = Number(value);
    else if (flag === '--steps') opts.steps = Number(value);
    else if (flag === '--mode') opts.mode = value;
    else if (flag === '--entry') opts.entry = value;
    else if (flag === '--out') opts.out = value;
  }
  return { opts, errors };
}

export function validateOpts(opts, errors) {
  const problems = [...errors];
  if (!opts.canary && opts.pack === null) problems.push('missing --pack <1..6|all>');
  if (opts.pack !== null && opts.pack !== 'all' && !PACKS.includes(Number(opts.pack))) {
    problems.push(`invalid --pack: ${opts.pack} (expected 1..6 or all)`);
  }
  if (!Number.isInteger(opts.seeds) || opts.seeds < 1 || opts.seeds > 100000) {
    problems.push(`invalid --seeds: ${opts.seeds} (expected integer 1..100000)`);
  }
  if (!Number.isInteger(opts.steps) || opts.steps < 1 || opts.steps > 100000) {
    problems.push(`invalid --steps: ${opts.steps} (expected integer 1..100000)`);
  }
  if (!MODES.includes(opts.mode)) {
    problems.push(`invalid --mode: ${opts.mode} (expected ${MODES.join('|')})`);
  }
  if (!ENTRIES.includes(opts.entry)) {
    problems.push(`invalid --entry: ${opts.entry} (expected ${ENTRIES.join('|')})`);
  }
  return problems;
}

export function tryParseJson(text) {
  const trimmed = String(text ?? '').trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    /* expected: stdout may be human-readable text; fall through to the per-line scan */
  }
  const lines = trimmed.split('\n');
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i].trim();
    if (!line) continue;
    try {
      return JSON.parse(line);
    } catch {
      /* expected: non-JSON lines are skipped while scanning for the report line */
    }
  }
  return null;
}

function readJsonFile(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    /* expected: missing or unparseable sub-report; callers treat null as a tool crash */
    return null;
  }
}

function saveText(path, text) {
  try {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text.endsWith('\n') ? text : `${text}\n`, 'utf8');
    return true;
  } catch {
    /* expected: raw artifact saving is best-effort; the canonical report stays authoritative */
    return false;
  }
}

function compactValue(value, max = 240) {
  let text;
  try {
    text = typeof value === 'string' ? value : JSON.stringify(value);
  } catch {
    /* expected: non-serializable values fall back to String() */
    text = undefined;
  }
  if (text === undefined) text = String(value);
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

function invoke(root, label, argv) {
  const started = Date.now();
  let res;
  try {
    res = spawnSync(argv[0], argv.slice(1), {
      cwd: root, encoding: 'utf8', timeout: SUBTOOL_TIMEOUT_MS,
      maxBuffer: SUBTOOL_MAX_BUFFER, windowsHide: true,
    });
  } catch (error) {
    return {
      label, argv, exitCode: null, stdout: '', stderr: '',
      error: error instanceof Error ? error.message : String(error),
      durationMs: Date.now() - started,
    };
  }
  return {
    label, argv,
    exitCode: typeof res.status === 'number' ? res.status : null,
    stdout: res.stdout ?? '', stderr: res.stderr ?? '',
    error: res.error ? String(res.error.message ?? res.error) : null,
    durationMs: Date.now() - started,
  };
}

function isCrashExit(result) {
  return result.error !== null || result.exitCode === null
    || (result.exitCode !== 0 && result.exitCode !== 1);
}

function recordToolCrash(ctx, result, detail) {
  ctx.crashed = true;
  ctx.findings.push(createFinding({
    pack: ctx.pack, method: METHOD, kind: 'lockstep-tool-error', severity: 'triage',
    title: `${result.label} did not complete cleanly`,
    detail: detail ?? result.error ?? `exit code ${result.exitCode}`,
    extra: { label: result.label, exitCode: result.exitCode, stderr: compactValue(result.stderr, 400) },
  }));
}

export function summarizeDivergence(divergence) {
  const channels = divergence?.channels ?? {};
  const failed = [];
  const parts = [];
  for (const [name, channel] of Object.entries(channels)) {
    if (!channel || channel.ok) continue;
    failed.push(name);
    const differing = Array.isArray(channel.diffs)
      ? channel.diffs.length : channel.pixelSummary?.different_pixels;
    parts.push(differing == null ? `${name}: diverged` : `${name}: ${differing} diff(s)`);
  }
  return { detail: parts.join('; ') || 'divergence details unavailable', failed };
}

function defectCount(findings) {
  return findings.filter((finding) => finding.severity === 'defect').length;
}

function findingsFromJsDriver(ctx, report) {
  const reproBySeed = new Map();
  for (const entry of report.reproducers ?? []) {
    if (entry && typeof entry === 'object' && typeof entry.path === 'string') {
      reproBySeed.set(entry.seed, entry.path);
    }
  }
  let emitted = 0;
  for (const episode of report.episodes ?? []) {
    if (!episode || episode.status !== 'diverged') continue;
    emitted += 1;
    const { detail, failed } = summarizeDivergence(episode.divergence);
    ctx.findings.push(createFinding({
      pack: ctx.pack, method: METHOD, kind: 'lockstep-divergence', severity: 'defect',
      title: `Pack ${ctx.pack} seed ${episode.seed} diverged at step ${episode.failedStep}`,
      detail,
      location: `seed ${episode.seed}, step ${episode.failedStep}`,
      reproducer: reproBySeed.get(episode.seed) ?? null,
      extra: {
        seed: episode.seed, failedStep: episode.failedStep,
        action: episode.action ?? null, failedChannels: failed,
      },
    }));
  }
  if (emitted === 0 && report.diverged > 0) {
    ctx.findings.push(createFinding({
      pack: ctx.pack, method: METHOD, kind: 'lockstep-divergence', severity: 'defect',
      title: `Pack ${ctx.pack} lockstep diverged (${report.diverged} episode(s))`,
      detail: 'Sub-report counts diverged episodes but carries no per-episode divergence rows.',
      extra: { diverged: report.diverged, passed: report.passed ?? null },
    }));
  }
}

function runJsDriver(ctx) {
  const label = `pack${ctx.pack}-js-driver`;
  const reproDir = join(ctx.outDir, 'repro');
  const argv = [
    'node', 'tools/diff-harness/cli.mjs', '--pack', String(ctx.pack), '--js-driver',
    '--entry', ctx.opts.entry, '--mode', ctx.opts.mode, '--channel-scope', 'semantic',
    '--seeds', String(ctx.opts.seeds), '--steps', String(ctx.opts.steps),
    '--repro-dir', reproDir, '--json',
  ];
  const result = invoke(ctx.root, label, argv);
  const report = tryParseJson(result.stdout);
  const rawPath = join(ctx.outDir, `${label}.json`);
  if (result.stdout.trim() && saveText(rawPath, result.stdout.trim())) {
    ctx.artifacts.jsDriver = rawPath;
  }
  ctx.metrics.subTools.jsDriver = {
    exitCode: result.exitCode, durationMs: result.durationMs,
    ok: report?.ok ?? null, status: report?.status ?? null,
    passed: report?.passed ?? null, diverged: report?.diverged ?? null,
    maxRestoreMs: report?.maxRestoreMs ?? null,
  };
  if (isCrashExit(result) || !report) {
    recordToolCrash(ctx, result, report?.reason ?? undefined);
    return;
  }
  if (report.diverged > 0) ctx.artifacts.reproDir = reproDir;
  findingsFromJsDriver(ctx, report);
}

function findingsFromCursorCamera(ctx, report) {
  let emitted = 0;
  for (const testCase of report.cases ?? []) {
    for (const row of testCase?.rows ?? []) {
      if (!row || row.equal !== false) continue;
      emitted += 1;
      ctx.findings.push(createFinding({
        pack: 1, method: METHOD, kind: 'cursor-camera-divergence', severity: 'defect',
        title: `Pack 1 cursor/camera case '${testCase.name}' step ${row.step} (${row.action}) diverged`,
        detail: `expected ${compactValue(row.expected, 200)} != web ${compactValue(row.web, 200)}`,
        location: `case ${testCase.name}, step ${row.step}`,
        extra: {
          case: testCase.name, step: row.step, action: row.action,
          expected: row.expected ?? null, web: row.web ?? null,
        },
      }));
    }
  }
  if (emitted === 0 && report.ok === false) {
    ctx.findings.push(createFinding({
      pack: 1, method: METHOD, kind: 'cursor-camera-divergence', severity: 'defect',
      title: 'Pack 1 cursor/camera audit reported differences without failing rows',
      detail: `summary: ${report.summary?.equal ?? '?'}/${report.summary?.states ?? '?'} states match (status ${report.status ?? '?'})`,
      extra: { summary: report.summary ?? null, status: report.status ?? null },
    }));
  }
}

function runCursorCamera(ctx) {
  const label = 'pack1-cursor-camera';
  const outPath = join(ctx.outDir, 'cursor-camera.json');
  try {
    rmSync(outPath, { force: true });
  } catch {
    /* expected: the audit requires a fresh output path; stale-file removal is best-effort */
  }
  try {
    for (const entry of readdirSync(ctx.outDir)) {
      if (entry.startsWith('cursor-camera.json.') && entry.endsWith('.native.json')) {
        rmSync(join(ctx.outDir, entry), { force: true });
      }
    }
  } catch {
    /* expected: stale native evidence cleanup is best-effort; the sub-tool reports any remaining collision */
  }
  const argv = [
    'node', 'tools/diff-harness/cli.mjs', '--pack', '1', '--cursor-camera',
    '--mode', ctx.opts.mode, '--out', outPath, '--json',
  ];
  const result = invoke(ctx.root, label, argv);
  const report = tryParseJson(result.stdout) ?? readJsonFile(outPath);
  if (existsSync(outPath)) ctx.artifacts.cursorCamera = outPath;
  ctx.metrics.subTools.cursorCamera = {
    exitCode: result.exitCode, durationMs: result.durationMs,
    ok: report?.ok ?? null, status: report?.status ?? null,
    states: report?.summary?.states ?? null, equal: report?.summary?.equal ?? null,
  };
  if (isCrashExit(result) || !report) {
    recordToolCrash(ctx, result, report?.reason ?? undefined);
    return;
  }
  findingsFromCursorCamera(ctx, report);
}

function findingsFromVmOracle(ctx, label, report) {
  const mismatches = Array.isArray(report.mismatches) ? report.mismatches : [];
  mismatches.forEach((mismatch, index) => {
    ctx.findings.push(createFinding({
      pack: ctx.pack, method: METHOD, kind: 'lockstep-divergence', severity: 'defect',
      title: `Pack ${ctx.pack} ${label} mismatch ${mismatch?.suite ?? 'suite'} #${mismatch?.idx ?? index}`,
      detail: `arm=${compactValue(mismatch?.arm, 200)} js=${compactValue(mismatch?.js, 200)}`,
      location: mismatch?.suite ? `oracle suite ${mismatch.suite} idx ${mismatch.idx}` : null,
      extra: {
        suite: mismatch?.suite ?? null, idx: mismatch?.idx ?? index,
        input: compactValue(mismatch?.input, 300),
        arm: compactValue(mismatch?.arm, 300), js: compactValue(mismatch?.js, 300),
      },
    }));
  });
  if (mismatches.length === 0 && report.ok === false) {
    ctx.findings.push(createFinding({
      pack: ctx.pack, method: METHOD, kind: 'lockstep-divergence', severity: 'defect',
      title: `Pack ${ctx.pack} ${label} reported failure without mismatch rows`,
      detail: compactValue(report.error ?? 'ok=false with no mismatches', 300),
      extra: { totalChecks: report.totalChecks ?? report.checked ?? null },
    }));
  }
}

function runVmOracle(ctx) {
  const label = `pack${ctx.pack}-vm-oracle`;
  const argv = [
    'node', 'scripts/run-python.mjs', `tools/diff-harness/pack${ctx.pack}_vm_oracle.py`,
    '--verify', '--suite', 'full',
  ];
  const result = invoke(ctx.root, label, argv);
  const report = tryParseJson(result.stdout);
  const rawPath = join(ctx.outDir, `${label}.json`);
  if (result.stdout.trim() && saveText(rawPath, result.stdout.trim())) {
    ctx.artifacts.vmOracle = rawPath;
  }
  ctx.metrics.subTools.vmOracle = {
    exitCode: result.exitCode, durationMs: result.durationMs, ok: report?.ok ?? null,
    totalChecks: report?.totalChecks ?? report?.checked ?? null,
    passedChecks: report?.passedChecks ?? report?.passed ?? null,
    mismatches: Array.isArray(report?.mismatches) ? report.mismatches.length : null,
  };
  if (isCrashExit(result) || !report) {
    recordToolCrash(ctx, result, report?.error ?? undefined);
    return;
  }
  findingsFromVmOracle(ctx, label, report);
}

function findingsFromVmFuzz(ctx, report) {
  const mismatches = Array.isArray(report.mismatches) ? report.mismatches : [];
  mismatches.forEach((mismatch, index) => {
    const opKind = mismatch?.op?.kind ?? 'op';
    ctx.findings.push(createFinding({
      pack: ctx.pack, method: METHOD, kind: 'lockstep-divergence', severity: 'defect',
      title: `Pack ${ctx.pack} VM fuzz mismatch seed ${mismatch?.seed ?? '?'} op ${mismatch?.opIndex ?? index} (${opKind})`,
      detail: `arm=${compactValue(mismatch?.arm, 200)} js=${compactValue(mismatch?.js, 200)}`,
      location: mismatch?.seed != null ? `seed ${mismatch.seed}, op ${mismatch.opIndex}` : null,
      extra: {
        seed: mismatch?.seed ?? null, opIndex: mismatch?.opIndex ?? index,
        op: mismatch?.op ?? null,
        arm: compactValue(mismatch?.arm, 300), js: compactValue(mismatch?.js, 300),
      },
    }));
  });
  if (mismatches.length === 0 && report.ok === false) {
    ctx.findings.push(createFinding({
      pack: ctx.pack, method: METHOD, kind: 'lockstep-divergence', severity: 'defect',
      title: `Pack ${ctx.pack} VM fuzz reported failure without mismatch rows`,
      detail: compactValue(report.error ?? 'ok=false with no mismatches', 300),
      extra: { diverged: report.diverged ?? null, checks: report.checks ?? null },
    }));
  }
}

function runVmFuzz(ctx) {
  const label = `pack${ctx.pack}-vm-fuzz`;
  const outPath = join(ctx.outDir, `${label}.json`);
  const argv = [
    'node', 'scripts/run-python.mjs', `tools/diff-harness/pack${ctx.pack}_vm_fuzz.py`,
    '--seeds', String(ctx.opts.seeds), '--steps', String(ctx.opts.steps), '--out', outPath,
  ];
  try {
    rmSync(outPath, { force: true });
  } catch {
    /* expected: stale sub-report cleanup is best-effort; a missing file reads as a tool crash */
  }
  const result = invoke(ctx.root, label, argv);
  const report = readJsonFile(outPath) ?? tryParseJson(result.stdout);
  if (report && !existsSync(outPath) && result.stdout.trim()) {
    saveText(outPath, result.stdout.trim());
  }
  if (existsSync(outPath)) ctx.artifacts.vmFuzz = outPath;
  ctx.metrics.subTools.vmFuzz = {
    exitCode: result.exitCode, durationMs: result.durationMs, ok: report?.ok ?? null,
    seeds: report?.seeds ?? null, steps: report?.steps ?? null,
    passed: report?.passed ?? null, diverged: report?.diverged ?? null,
    checks: report?.checks ?? null, error: report?.error ?? null,
  };
  if (isCrashExit(result) || !report) {
    recordToolCrash(ctx, result, report?.error ?? undefined);
    return;
  }
  findingsFromVmFuzz(ctx, report);
}

// The rop5/rop6 UI-diff leaders are mutually exclusive, so run one invocation per scenario group.
function uiDiffGroupsForPack(pack) {
  const groups = [{ name: 'all', flag: '--all' }, { name: 'events', flag: '--all-events' }];
  if (pack === 5) groups.push({ name: 'sessions', flag: '--all-sessions' });
  return { script: `tools/diff-harness/rop${pack}_ui_diff.mjs`, groups };
}

function findingsFromUiDiff(ctx, groupName, report) {
  for (const scenario of report.scenarios ?? []) {
    if (!scenario || scenario.ok) continue;
    const blocked = scenario.blocked === true;
    const summary = scenario.summary ?? {};
    const samples = scenario.topDiffSamples ?? scenario.diagnostics ?? [];
    const first = samples[0]?.message ?? samples[0]?.category ?? 'no sample';
    ctx.findings.push(createFinding({
      pack: ctx.pack, method: METHOD,
      kind: blocked ? 'ui-diff-blocked' : 'ui-diff-divergence', severity: 'defect',
      title: `Pack ${ctx.pack} UI ${scenario.scenario} ${blocked ? 'blocked' : 'diverged'} (${groupName})`,
      detail: `${summary.totalDiagnostics ?? samples.length} diagnostic(s); `
        + `fieldMismatches=${scenario.fieldMismatches ?? summary.fieldMismatches ?? 0} `
        + `missingNativeOps=${scenario.missingNativeOps ?? summary.missingNativeOps ?? 0} `
        + `extraWebOps=${scenario.extraWebOps ?? summary.extraWebOps ?? 0} `
        + `zOrderSwaps=${scenario.zOrderSwaps ?? summary.zOrderSwaps ?? 0}; first: ${compactValue(first, 240)}`,
      location: scenario.scenario ?? null,
      extra: {
        group: groupName, scenario: scenario.scenario, blocked,
        totalDiagnostics: summary.totalDiagnostics ?? null,
        byCategory: summary.byCategory ?? null,
        modules: scenario.modules ?? null,
        topDiffSamples: samples.slice(0, 3),
      },
    }));
  }
}

function runUiDiffGroup(ctx, script, group) {
  const label = `pack${ctx.pack}-ui-diff-${group.name}`;
  const outPath = join(ctx.outDir, `${label}.json`);
  try {
    rmSync(outPath, { force: true });
  } catch {
    /* expected: stale sub-report cleanup is best-effort; a missing file reads as a tool crash */
  }
  const result = invoke(ctx.root, label, ['node', script, group.flag, '--out', outPath]);
  const report = readJsonFile(outPath);
  if (result.stdout.trim()) saveText(join(ctx.outDir, `${label}.log`), result.stdout.trim());
  if (existsSync(outPath)) ctx.artifacts[`uiDiff.${group.name}`] = outPath;
  ctx.metrics.subTools[label] = {
    exitCode: result.exitCode, durationMs: result.durationMs,
    scenariosTotal: report?.summary?.scenariosTotal ?? null,
    scenariosOk: report?.summary?.scenariosOk ?? null,
    scenariosBlocked: report?.summary?.scenariosBlocked ?? null,
    totalDiagnostics: report?.summary?.totalDiagnostics ?? null,
  };
  if (isCrashExit(result) || !report) {
    recordToolCrash(ctx, result);
    return null;
  }
  findingsFromUiDiff(ctx, group.name, report);
  return { name: group.name, path: outPath, report };
}

function mergeUiDiffReports(pack, parts) {
  const scenarios = [];
  const groups = {};
  const summary = { scenariosTotal: 0, scenariosOk: 0, scenariosBlocked: 0, totalDiagnostics: 0 };
  for (const part of parts) {
    scenarios.push(...(Array.isArray(part.report.scenarios) ? part.report.scenarios : []));
    groups[part.name] = { file: part.path, summary: part.report.summary ?? null };
    const partSummary = part.report.summary ?? {};
    summary.scenariosTotal += partSummary.scenariosTotal ?? 0;
    summary.scenariosOk += partSummary.scenariosOk ?? 0;
    summary.scenariosBlocked += partSummary.scenariosBlocked ?? 0;
    summary.totalDiagnostics += partSummary.totalDiagnostics ?? 0;
  }
  return {
    format: 'lockstep-ui-diff-merged-v1', pack,
    generatedAt: new Date().toISOString(), summary, groups, scenarios,
  };
}

function runUiDiff(ctx) {
  const { script, groups } = uiDiffGroupsForPack(ctx.pack);
  const parts = [];
  for (const group of groups) {
    const part = runUiDiffGroup(ctx, script, group);
    if (part) parts.push(part);
  }
  if (parts.length === 0) return;
  const mergedPath = join(ctx.outDir, `pack${ctx.pack}-ui-diff.json`);
  if (saveText(mergedPath, JSON.stringify(mergeUiDiffReports(ctx.pack, parts), null, 2))) {
    ctx.artifacts.uiDiff = mergedPath;
  }
}

export function runPackLockstep(root, pack, opts = {}) {
  const startedAt = new Date().toISOString();
  const started = Date.now();
  const outDir = resolve(opts.outDir ?? defaultPackOutDir(root, pack));
  mkdirSync(outDir, { recursive: true });
  const reportPath = resolve(opts.reportPath ?? join(outDir, 'lockstep.json'));
  const ctx = {
    root: resolve(root), pack: Number(pack), outDir,
    opts: {
      seeds: opts.seeds ?? 5, steps: opts.steps ?? 25,
      mode: opts.mode ?? 'strict-original', entry: opts.entry ?? 'title', skipUiDiff: opts.skipUiDiff ?? false,
    },
    findings: [], crashed: false,
    metrics: { subTools: {} },
    artifacts: { outDir },
  };
  ctx.metrics.mode = ctx.opts.mode;
  ctx.metrics.entry = ctx.opts.entry;
  ctx.metrics.seeds = ctx.opts.seeds;
  ctx.metrics.steps = ctx.opts.steps;
  ctx.metrics.skipUiDiff = ctx.opts.skipUiDiff;
  try {
    if (ctx.pack >= 1 && ctx.pack <= 4) {
      runJsDriver(ctx);
      if (ctx.pack === 1) runCursorCamera(ctx);
    } else if (ctx.pack === 5 || ctx.pack === 6) {
      runVmOracle(ctx);
      runVmFuzz(ctx);
      if (!ctx.opts.skipUiDiff) {
        runUiDiff(ctx);
      } else {
        ctx.metrics.uiDiffSkipped = true;
        ctx.metrics.uiDiffSkippedReason = 'deferred-heavy-unicorn-ui-pass';
      }
    } else {
      throw new RangeError(`pack must be 1..6, got ${pack}`);
    }
  } catch (error) {
    ctx.crashed = true;
    ctx.findings.push(createFinding({
      pack: ctx.pack, method: METHOD, kind: 'lockstep-tool-error', severity: 'triage',
      title: `Pack ${ctx.pack} lockstep runner failed internally`,
      detail: error instanceof Error ? error.message : String(error),
    }));
  }
  const status = ctx.crashed ? 'error' : defectCount(ctx.findings) > 0 ? 'findings' : 'ok';
  ctx.artifacts.report = reportPath;
  const report = createMethodReport({
    pack: ctx.pack, method: METHOD, ok: status === 'ok', status,
    startedAt, durationMs: Date.now() - started,
    metrics: ctx.metrics, findings: ctx.findings, artifacts: ctx.artifacts,
  });
  writeJsonReport(reportPath, report);
  return report;
}

export function runCanary(root = REPO_ROOT) {
  const checks = [
    { label: 'pack1-cli-canary', argv: ['node', 'tools/diff-harness/cli.mjs', '--pack', '1', '--canary', '--json'] },
    { label: 'pack5-vm-fuzz-canary', argv: ['node', 'scripts/run-python.mjs', 'tools/diff-harness/pack5_vm_fuzz.py', '--canary'] },
    { label: 'pack6-vm-fuzz-canary', argv: ['node', 'scripts/run-python.mjs', 'tools/diff-harness/pack6_vm_fuzz.py', '--canary'] },
  ];
  const results = checks.map((check) => {
    const result = invoke(root, check.label, check.argv);
    const report = tryParseJson(result.stdout);
    const ok = result.exitCode === 0 && report?.ok === true;
    return {
      label: check.label, exitCode: result.exitCode, ok, durationMs: result.durationMs,
      ...(ok ? {} : { error: report?.error ?? compactValue(result.stderr || result.stdout, 300) }),
    };
  });
  const ok = results.every((entry) => entry.ok);
  console.log(JSON.stringify({ ok, checks: results }));
  return ok ? 0 : 1;
}

function resolvePackPaths(pack, opts) {
  if (opts.pack === 'all') {
    const base = opts.out
      ? resolve(REPO_ROOT, opts.out)
      : join(REPO_ROOT, '.analysis', 'parity-audit');
    const outDir = join(base, `pack${pack}`);
    return { outDir, reportPath: join(outDir, 'lockstep.json') };
  }
  const reportPath = opts.out
    ? resolve(REPO_ROOT, opts.out)
    : join(defaultPackOutDir(REPO_ROOT, pack), 'lockstep.json');
  return { outDir: dirname(reportPath), reportPath };
}

export function exitCodeForStatus(status) {
  if (status === 'ok' || status === 'skipped') return 0;
  if (status === 'findings') return 1;
  return 2;
}

export function main(argv = process.argv.slice(2)) {
  const { opts, errors } = parseArgs(argv);
  if (opts.help) {
    if (errors.length > 0) {
      for (const problem of errors) console.error(`lockstep-runner: ${problem}`);
      return 2;
    }
    console.log(usage());
    return 0;
  }
  const problems = validateOpts(opts, errors);
  if (problems.length > 0) {
    for (const problem of problems) console.error(`lockstep-runner: ${problem}`);
    console.error(usage());
    return 2;
  }
  if (opts.canary) return runCanary(REPO_ROOT);
  const packs = opts.pack === 'all' ? PACKS : [Number(opts.pack)];
  let exitCode = 0;
  for (const pack of packs) {
    const { outDir, reportPath } = resolvePackPaths(pack, opts);
    let report;
    try {
      report = runPackLockstep(REPO_ROOT, pack, {
        seeds: opts.seeds, steps: opts.steps, mode: opts.mode, entry: opts.entry,
        skipUiDiff: opts.skipUiDiff, outDir, reportPath,
      });
    } catch (error) {
      console.error(`lockstep-runner: pack${pack} failed: ${error instanceof Error ? error.message : String(error)}`);
      exitCode = Math.max(exitCode, 2);
      continue;
    }
    exitCode = Math.max(exitCode, exitCodeForStatus(report.status));
    console.log(`lockstep pack${pack}: ${report.status} (defect=${report.counts.defect} warning=${report.counts.warning} triage=${report.counts.triage} info=${report.counts.info}) report=${reportPath}`);
  }
  return exitCode;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  process.exitCode = main(process.argv.slice(2));
}
