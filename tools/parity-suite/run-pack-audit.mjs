#!/usr/bin/env node
// Master sequential Pack 1-6 audit orchestrator.
//   node tools/parity-suite/run-pack-audit.mjs --pack <1..6|all> [--out-root .analysis/parity-audit]
//     [--seeds 5] [--steps 30] [--mode strict-original|patched]
//     [--methods static-diff,invariants,catch-probe,continuity,lockstep]
//     [--skip-ui-diff] [--summarize-only]
// Runs the 5 non-visual differential methods per pack, strictly one process at
// a time (pack order 1..6, method order static-diff -> invariants -> catch-probe
// -> continuity -> lockstep), then regenerates the consolidated SUMMARY.md +
// summary.json from every pack report present under the output root, so
// incremental per-pack runs keep the full summary up to date.
// Exit codes: 0 ok (zero errors, zero defects), 1 findings (>= 1 defect),
// 2 bad args or >= 1 method errored/blocked.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  PARITY_METHODS,
  REPORT_SCHEMA_VERSION,
  createMethodReport,
  renderSummaryMarkdown,
  summarizeFindings,
  writeJsonReport,
} from './lib/report-schema.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..', '..');
const PACKS = [1, 2, 3, 4, 5, 6];
const MODES = ['strict-original', 'patched'];
const MAX_BUFFER = 64 * 1024 * 1024;
const METHOD_SPECS = Object.freeze({
  'static-diff': { script: 'static-structural-diff.mjs', timeoutMs: 180000 },
  invariants: { script: 'domain-invariants.mjs', timeoutMs: 180000 },
  'catch-probe': { script: 'run-catch-probe.mjs', timeoutMs: 300000 },
  continuity: { script: 'frame-continuity-runner.mjs', timeoutMs: 300000 },
  lockstep: { script: 'lockstep-runner.mjs', timeoutMs: 900000 },
});
const EXIT_CODE_BY_STATUS = Object.freeze({ ok: 0, findings: 1, error: 2, blocked: 2 });

export function usage() {
  return [
    'Usage: node tools/parity-suite/run-pack-audit.mjs --pack <1..6|all> [options]',
    '  --pack           Pack to audit (1..6) or all packs, run strictly sequentially. Required unless --summarize-only.',
    '  --out-root       Audit output root (default .analysis/parity-audit); reports land in <out-root>/pack<N>/.',
    '  --seeds          Fuzz seeds for invariants/lockstep (default 5).',
    '  --steps          Fuzz steps for invariants/lockstep (default 30).',
    '  --mode           Lockstep comparison mode: strict-original (default) or patched.',
    '  --methods        Comma list subset of static-diff,invariants,catch-probe,continuity,lockstep (default all 5, canonical order).',
    '  --skip-ui-diff   Pass --skip-ui-diff to the lockstep runner.',
    '  --summarize-only Skip execution; regenerate SUMMARY.md + summary.json from existing pack reports.',
    'Exit codes: 0 = zero errors and zero defects, 1 = >= 1 defect, 2 = bad args or >= 1 method errored/blocked.',
  ].join('\n');
}

export function parseArgs(argv) {
  const opts = {
    pack: null,
    outRoot: '.analysis/parity-audit',
    seeds: 5,
    steps: 30,
    mode: 'strict-original',
    methods: null,
    skipUiDiff: false,
    summarizeOnly: false,
    help: false,
  };
  const errors = [];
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
    if (flag === '--help' || flag === '-h') { opts.help = true; continue; }
    if (flag === '--skip-ui-diff') { opts.skipUiDiff = true; continue; }
    if (flag === '--summarize-only') { opts.summarizeOnly = true; continue; }
    if (!['--pack', '--out-root', '--seeds', '--steps', '--mode', '--methods'].includes(flag)) {
      errors.push(`unknown argument: ${raw}`);
      continue;
    }
    const { value, next } = takeValue(flag, inline, i);
    i = next;
    if (value === null) continue;
    if (flag === '--pack') opts.pack = value;
    else if (flag === '--out-root') opts.outRoot = value;
    else if (flag === '--seeds') opts.seeds = Number(value);
    else if (flag === '--steps') opts.steps = Number(value);
    else if (flag === '--mode') opts.mode = value;
    else opts.methods = value;
  }
  return { opts, errors };
}

function parseMethodList(raw) {
  if (raw == null) return null;
  return String(raw).split(',').map((part) => part.trim()).filter(Boolean);
}

function validateOpts(opts, errors) {
  const problems = [...errors];
  if (opts.pack === null && !opts.summarizeOnly) {
    problems.push('missing --pack <1..6|all> (or pass --summarize-only)');
  }
  if (opts.pack !== null && opts.pack !== 'all' && !/^[1-6]$/.test(opts.pack)) {
    problems.push(`invalid --pack: ${opts.pack} (expected 1..6 or all)`);
  }
  if (!Number.isInteger(opts.seeds) || opts.seeds < 1) {
    problems.push(`invalid --seeds: ${opts.seeds} (expected integer >= 1)`);
  }
  if (!Number.isInteger(opts.steps) || opts.steps < 1) {
    problems.push(`invalid --steps: ${opts.steps} (expected integer >= 1)`);
  }
  if (!MODES.includes(opts.mode)) {
    problems.push(`invalid --mode: ${opts.mode} (expected ${MODES.join('|')})`);
  }
  if (!opts.outRoot) problems.push('invalid --out-root: value must be non-empty');
  const selected = parseMethodList(opts.methods);
  if (selected !== null) {
    if (selected.length === 0) problems.push('invalid --methods: empty selection');
    const unknown = selected.filter((name) => !PARITY_METHODS.includes(name));
    if (unknown.length > 0) {
      problems.push(`invalid --methods: ${unknown.join(', ')} (expected subset of ${PARITY_METHODS.join(',')})`);
    }
  }
  return problems;
}

function resolvePacks(opts) {
  return opts.pack === 'all' ? [...PACKS] : [Number(opts.pack)];
}

function resolveMethods(opts) {
  const selected = parseMethodList(opts.methods);
  if (!selected) return [...PARITY_METHODS];
  const wanted = new Set(selected);
  return PARITY_METHODS.filter((method) => wanted.has(method));
}

function normalizeCounts(report) {
  const source = report?.counts && typeof report.counts === 'object' ? report.counts : null;
  if (!source) return summarizeFindings(report?.findings);
  const counts = { total: 0, defect: 0, warning: 0, triage: 0, info: 0, byKind: {} };
  for (const key of ['defect', 'warning', 'triage', 'info']) counts[key] = Number(source[key]) || 0;
  counts.total = Number(source.total) || counts.defect + counts.warning + counts.triage + counts.info;
  if (source.byKind && typeof source.byKind === 'object') {
    for (const [kind, value] of Object.entries(source.byKind)) counts.byKind[kind] = Number(value) || 0;
  }
  return counts;
}

function mergeCounts(list) {
  const merged = summarizeFindings([]);
  for (const counts of list) {
    merged.total += Number(counts?.total) || 0;
    merged.defect += Number(counts?.defect) || 0;
    merged.warning += Number(counts?.warning) || 0;
    merged.triage += Number(counts?.triage) || 0;
    merged.info += Number(counts?.info) || 0;
    for (const [kind, value] of Object.entries(counts?.byKind ?? {})) {
      merged.byKind[kind] = (merged.byKind[kind] || 0) + (Number(value) || 0);
    }
  }
  return merged;
}

function statusOfReport(report) {
  if (typeof report?.status === 'string' && report.status) return report.status;
  if (report?.ok) return 'ok';
  return Array.isArray(report?.findings) && report.findings.length > 0 ? 'findings' : 'error';
}

function exitCodeFromOutcomes(outcomes) {
  let worst = 0;
  for (const outcome of outcomes) {
    if (outcome.status === 'error' || outcome.status === 'blocked') return 2;
    if ((outcome.counts?.defect ?? 0) > 0) worst = 1;
  }
  return worst;
}

function tailText(text, maxLines = 20) {
  if (typeof text !== 'string' || text === '') return '';
  return text.split('\n').slice(-maxLines).join('\n').trim();
}

function readJsonIfExists(filePath) {
  if (!existsSync(filePath)) return { data: null, parseError: null };
  try {
    const parsed = JSON.parse(readFileSync(filePath, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { data: null, parseError: 'report JSON is not an object' };
    }
    return { data: parsed, parseError: null };
  } catch (err) {
    return { data: null, parseError: String(err?.message ?? err) };
  }
}

function buildMethodArgs(method, pack, outPath, opts) {
  if (method === 'static-diff' || method === 'continuity') {
    return ['--pack', String(pack), '--out', outPath];
  }
  if (method === 'invariants') {
    return ['--pack', String(pack), '--mode', 'both', '--seeds', String(opts.seeds), '--steps', String(opts.steps), '--out', outPath];
  }
  if (method === 'catch-probe') {
    const seeds = Math.min(opts.seeds, 3);
    const steps = Math.min(opts.steps, 40);
    return ['--pack', String(pack), '--mode', 'both', '--seeds', String(seeds), '--steps', String(steps), '--out', outPath];
  }
  const args = ['--pack', String(pack), '--mode', opts.mode, '--seeds', String(opts.seeds), '--steps', String(opts.steps)];
  if (opts.skipUiDiff) args.push('--skip-ui-diff');
  args.push('--out', outPath);
  return args;
}

function classifyStatus(result, report) {
  if (result.error || result.signal || result.status === null || result.status === undefined) return 'error';
  if (!report) return 'error';
  if (result.status === 0) return 'ok';
  if (result.status === 1) return 'findings';
  return report.status === 'blocked' ? 'blocked' : 'error';
}

function writeFallbackReport({ pack, method, command, outPath, startedAt, durationMs, result, parseError }) {
  const report = createMethodReport({
    pack,
    method,
    ok: false,
    status: 'error',
    startedAt,
    durationMs,
    metrics: {
      command,
      exitCode: result.status ?? null,
      signal: result.signal ?? null,
      spawnError: result.error ? String(result.error.code ?? result.error.message ?? result.error) : null,
      reportParseError: parseError,
      stderrTail: tailText(result.stderr),
      stdoutTail: tailText(result.stdout),
    },
    findings: [],
    artifacts: {},
  });
  writeJsonReport(outPath, report);
}

function runMethod(method, pack, packDir, opts) {
  const spec = METHOD_SPECS[method];
  const outPath = join(packDir, `${method}.json`);
  const scriptPath = join(HERE, spec.script);
  const args = buildMethodArgs(method, pack, outPath, opts);
  const startedAt = new Date().toISOString();
  const startedMs = Date.now();
  const result = spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    timeout: spec.timeoutMs,
    maxBuffer: MAX_BUFFER,
    env: { ...process.env, MVP_API_KEY: process.env.MVP_API_KEY ?? '' },
  });
  const durationMs = Date.now() - startedMs;
  const { data: report, parseError } = readJsonIfExists(outPath);
  const status = classifyStatus(result, report);
  if ((status === 'error' || status === 'blocked') && !report) {
    writeFallbackReport({
      pack, method, command: [scriptPath, ...args].join(' '), outPath, startedAt, durationMs, result, parseError,
    });
  }
  return {
    method,
    status,
    ok: status === 'ok',
    exitCode: result.status ?? null,
    durationMs,
    counts: report ? normalizeCounts(report) : summarizeFindings([]),
    path: outPath,
  };
}

function runPack(pack, packDir, methods, opts) {
  mkdirSync(packDir, { recursive: true });
  const entries = [];
  const methodsSummary = {};
  for (const method of methods) {
    const entry = runMethod(method, pack, packDir, opts);
    entries.push(entry);
    methodsSummary[method] = {
      status: entry.status,
      ok: entry.ok,
      exitCode: entry.exitCode,
      durationMs: entry.durationMs,
      counts: entry.counts,
      path: entry.path,
    };
    console.log(`[pack ${pack}] ${method}: ${entry.status} (${entry.durationMs}ms) -> ${entry.path}`);
  }
  const packSummary = {
    schema: REPORT_SCHEMA_VERSION,
    pack,
    generatedAt: new Date().toISOString(),
    methods: methodsSummary,
    counts: mergeCounts(entries.map((entry) => entry.counts)),
  };
  writeJsonReport(join(packDir, 'pack-summary.json'), packSummary);
  return entries;
}

function scanPackReports(outRootAbs) {
  const byPack = new Map();
  for (const pack of PACKS) {
    const dir = join(outRootAbs, `pack${pack}`);
    const found = new Map();
    if (existsSync(dir)) {
      let names = [];
      try {
        names = readdirSync(dir);
      } catch (err) {
        console.error(`[parity-audit] warning: cannot list ${dir}: ${String(err?.message ?? err)}`);
      }
      for (const name of [...names].sort()) {
        if (!name.endsWith('.json') || name === 'pack-summary.json') continue;
        const filePath = join(dir, name);
        const { data } = readJsonIfExists(filePath);
        if (!data) continue;
        const method = typeof data.method === 'string' && data.method ? data.method : name.slice(0, -'.json'.length);
        if (!PARITY_METHODS.includes(method)) continue;
        found.set(method, { report: { ...data, pack }, path: filePath });
      }
    }
    byPack.set(pack, found);
  }
  return byPack;
}

function buildConsolidated(outRootAbs) {
  const byPack = scanPackReports(outRootAbs);
  const flatReports = [];
  const packs = [];
  const outcomes = [];
  for (const pack of PACKS) {
    const found = byPack.get(pack) ?? new Map();
    const methods = {};
    const packCounts = [];
    if (found.size === 0) {
      flatReports.push({
        pack, method: '__none__', status: 'skipped', ok: false, counts: summarizeFindings([]), findings: [],
      });
    }
    for (const method of PARITY_METHODS) {
      const hit = found.get(method);
      if (!hit) continue;
      flatReports.push(hit.report);
      const status = statusOfReport(hit.report);
      const counts = normalizeCounts(hit.report);
      methods[method] = {
        status,
        ok: status === 'ok',
        exitCode: EXIT_CODE_BY_STATUS[status] ?? null,
        durationMs: Number(hit.report.durationMs) || 0,
        counts,
        path: hit.path,
      };
      packCounts.push(counts);
      outcomes.push({ status, counts });
    }
    packs.push({ pack, methods, counts: mergeCounts(packCounts) });
  }
  return {
    packs,
    flatReports,
    totalCounts: mergeCounts(packs.map((entry) => entry.counts)),
    exitCode: exitCodeFromOutcomes(outcomes),
  };
}

export function main(argv = process.argv.slice(2)) {
  const { opts, errors } = parseArgs(argv);
  if (opts.help) {
    console.log(usage());
    return 0;
  }
  const problems = validateOpts(opts, errors);
  if (problems.length > 0) {
    console.error(`${usage()}\nerror: ${problems.join('; ')}`);
    return 2;
  }
  const outRootAbs = resolve(REPO_ROOT, opts.outRoot);
  let runExitCode = 0;
  if (!opts.summarizeOnly) {
    const methods = resolveMethods(opts);
    const outcomes = [];
    for (const pack of resolvePacks(opts)) {
      const entries = runPack(pack, join(outRootAbs, `pack${pack}`), methods, opts);
      for (const entry of entries) outcomes.push({ status: entry.status, counts: entry.counts });
    }
    runExitCode = exitCodeFromOutcomes(outcomes);
  }
  const consolidated = buildConsolidated(outRootAbs);
  const finalExitCode = opts.summarizeOnly ? consolidated.exitCode : runExitCode;
  mkdirSync(outRootAbs, { recursive: true });
  writeFileSync(join(outRootAbs, 'SUMMARY.md'), renderSummaryMarkdown(consolidated.flatReports), 'utf8');
  writeJsonReport(join(outRootAbs, 'summary.json'), {
    schema: REPORT_SCHEMA_VERSION,
    generatedAt: new Date().toISOString(),
    exitCode: finalExitCode,
    counts: consolidated.totalCounts,
    packs: consolidated.packs,
  });
  console.log(`[parity-audit] SUMMARY.md -> ${join(outRootAbs, 'SUMMARY.md')}`);
  console.log(`[parity-audit] summary.json -> ${join(outRootAbs, 'summary.json')} (exit ${finalExitCode})`);
  return finalExitCode;
}

const isMain = Boolean(process.argv[1])
  && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  try {
    process.exitCode = main();
  } catch (err) {
    console.error(JSON.stringify({ status: 'error', message: String(err?.message ?? err) }));
    process.exitCode = 2;
  }
}
