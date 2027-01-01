#!/usr/bin/env node
// Method ④ runner: non-invasive silent-catch Fail-Loud probe.
//   node tools/parity-suite/run-catch-probe.mjs --canary
//   node tools/parity-suite/run-catch-probe.mjs --pack <1..6|all> [--mode node|browser|both] [--out <file>] [--seeds 3] [--steps 40]
// Exit codes: 0 ok, 1 findings (defect > 0), 2 error / blocked / bad args.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { attachCatchProbeToPage, collectCatchProbeFromPage } from './catch-probe-browser.mjs';
import { createCatchProbeCollector, transformCatchClauses } from './catch-probe-transform.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(HERE, '..', '..');
const PACKS = [1, 2, 3, 4, 5, 6];
const MODES = ['node', 'browser', 'both'];

export function usage() {
  return [
    'Usage: node tools/parity-suite/run-catch-probe.mjs --pack <1..6|all> [--mode node|browser|both] [--out <file>] [--seeds 3] [--steps 40] [--canary]',
    '  --canary   Pure-Node self-check of the transform + classifier (no pack needed).',
    '  --mode     node: drive domain-invariants.mjs under the loader; browser: instrumented pack page.',
    '  --out      Report file (single pack) or output directory (pack all).',
  ].join('\n');
}

export function parseArgs(argv) {
  const opts = { pack: null, mode: 'both', out: null, seeds: 3, steps: 40, canary: false, help: false };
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
    if (flag === '--canary') { opts.canary = true; continue; }
    if (flag === '--help' || flag === '-h') { opts.help = true; continue; }
    if (!['--pack', '--mode', '--out', '--seeds', '--steps'].includes(flag)) {
      errors.push(`unknown argument: ${raw}`);
      continue;
    }
    const { value, next } = takeValue(flag, inline, i);
    i = next;
    if (value === null) continue;
    if (flag === '--pack') opts.pack = value;
    else if (flag === '--mode') opts.mode = value;
    else if (flag === '--out') opts.out = value;
    else if (flag === '--seeds') opts.seeds = Number(value);
    else if (flag === '--steps') opts.steps = Number(value);
  }
  return { opts, errors };
}

function validateOpts(opts, errors) {
  const problems = [...errors];
  if (!opts.canary && opts.pack === null) problems.push('missing --pack <1..6|all>');
  if (opts.pack !== null && opts.pack !== 'all' && !PACKS.includes(Number(opts.pack))) {
    problems.push(`invalid --pack: ${opts.pack} (expected 1..6 or all)`);
  }
  if (!MODES.includes(opts.mode)) problems.push(`invalid --mode: ${opts.mode} (expected node|browser|both)`);
  if (!Number.isInteger(opts.seeds) || opts.seeds < 1) problems.push(`invalid --seeds: ${opts.seeds}`);
  if (!Number.isInteger(opts.steps) || opts.steps < 1) problems.push(`invalid --steps: ${opts.steps}`);
  return problems;
}

function canarySource() {
  return [
    'globalThis.__canary = [];',
    "try { throw new TypeError('canary-type'); } catch {}",
    "try { throw new ReferenceError('canary-ref'); } catch (e) {}",
    "try { const a = new Error('canary-abort'); a.name = 'AbortError'; throw a; } catch (err) { /* expected: abort */ }",
    "try { throw new RangeError('canary-range'); } catch ({ message }) {}",
    '',
  ].join('\n');
}

export async function runCanary() {
  const input = canarySource();
  const { code, transformed, parseError } = transformCatchClauses(input, '<canary>');
  const inputLines = input.split('\n').length;
  const outputLines = code.split('\n').length;
  const collector = createCatchProbeCollector();
  const previous = globalThis.__ropCatchProbe;
  globalThis.__ropCatchProbe = (err, file, line, isExpected, isEmpty) => {
    collector.record(err, file, line, isExpected, isEmpty);
  };
  let importError = null;
  try {
    await import(`data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`);
  } catch (err) {
    importError = String(err?.message ?? err);
  } finally {
    if (previous === undefined) delete globalThis.__ropCatchProbe;
    else globalThis.__ropCatchProbe = previous;
  }
  const report = collector.report();
  const linesPreserved = inputLines === outputLines;
  const ok = parseError === null
    && importError === null
    && transformed === 4
    && linesPreserved
    && report.counts.defect === 3
    && report.counts.expected === 1
    && report.counts.warning === 0;
  console.log(JSON.stringify({
    canary: true, ok, transformed, parseError, importError,
    inputLines, outputLines, linesPreserved,
    totalCalls: report.totalCalls, uniqueCount: report.uniqueCount,
    counts: report.counts, events: report.events,
  }, null, 2));
  return ok ? 0 : 1;
}

async function loadReportSchema() {
  return import('./lib/report-schema.mjs').catch(() => null);
}

function findingInput(event, pack) {
  return {
    pack,
    method: 'catch-probe',
    kind: 'swallowed-error',
    severity: event.classification,
    title: `Swallowed ${event.name} at ${event.file}:${event.line}`,
    detail: event.message,
    location: `${event.file}:${event.line}`,
    extra: {
      classification: event.classification,
      file: event.file,
      line: event.line,
      name: event.name,
      errName: event.name,
      message: event.message,
      count: event.count,
      isExpected: event.isExpected,
      isEmpty: event.isEmpty,
      firstStack: event.firstStack,
    },
  };
}

function localFinding(event, pack) {
  const input = findingInput(event, pack);
  return { ...input, reproducer: null };
}

function toFindings(probeReport, pack, schema) {
  return probeReport.events
    .filter((event) => event.classification === 'defect' || event.classification === 'warning')
    .map((event) => {
      const base = localFinding(event, pack);
      if (typeof schema?.createFinding !== 'function') return base;
      try {
        const finding = schema.createFinding(findingInput(event, pack));
        return finding && typeof finding === 'object' ? finding : base;
      } catch {
        /* expected: schema helper rejecting a field falls back to the local shape */
        return base;
      }
    });
}

function buildReport({ pack, status, findings, probeReport, modes, schema }) {
  const metrics = {
    totalCalls: probeReport.totalCalls,
    uniqueCount: probeReport.uniqueCount,
    counts: probeReport.counts,
    modes,
  };
  if (typeof schema?.createMethodReport === 'function') {
    try {
      const report = schema.createMethodReport({
        pack, method: 'catch-probe', ok: status === 'ok', status,
        startedAt: new Date().toISOString(), findings, metrics,
      });
      if (report && typeof report === 'object') return report;
    } catch {
      /* expected: schema helper unavailable or incompatible; local report below */
    }
  }
  return {
    schema: 'parity-audit-v1',
    pack,
    method: 'catch-probe',
    status,
    generatedAt: new Date().toISOString(),
    findings,
    metrics,
    events: probeReport.events,
  };
}

async function writeReport(outPath, report, schema) {
  if (typeof schema?.writeJsonReport === 'function') {
    try {
      await schema.writeJsonReport(outPath, report);
      return;
    } catch {
      try {
        await schema.writeJsonReport(report, outPath);
        return;
      } catch {
        /* expected: fall through to the local JSON write below */
      }
    }
  }
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`);
}

function fallbackPackDir(pack) {
  return join(REPO_ROOT, '.analysis', 'parity-audit', `pack${pack}`);
}

function resolvePackOutDir(pack, schema) {
  const fn = schema?.defaultPackOutDir;
  if (typeof fn !== 'function') return fallbackPackDir(pack);
  const attempts = [
    () => fn(REPO_ROOT, pack),
    () => fn(pack),
    () => fn({ pack, root: REPO_ROOT }),
  ];
  for (const attempt of attempts) {
    try {
      const value = attempt();
      if (typeof value === 'string' && value.split(/[\\/]/).includes(`pack${pack}`)) return resolve(value);
    } catch {
      continue;
    }
  }
  return fallbackPackDir(pack);
}

function resolveOutPath(opts, pack, packs, schema) {
  if (opts.out) {
    const out = resolve(opts.out);
    return packs.length === 1 ? out : join(out, `pack${pack}`, 'catch-probe.json');
  }
  const dir = resolvePackOutDir(pack, schema);
  return dir.endsWith('.json') ? dir : join(dir, 'catch-probe.json');
}

function mergeProbeReport(target, sourceReport) {
  for (const event of sourceReport?.events ?? []) {
    const err = {
      name: event.name ?? event.errName ?? 'Error',
      message: event.message ?? '',
      stack: event.firstStack ?? event.stack ?? '',
    };
    const times = Math.min(Math.max(Number(event.count) || 1, 1), 10000);
    for (let i = 0; i < times; i += 1) {
      target.record(err, event.file, event.line, event.isExpected, event.isEmpty);
    }
  }
  return target;
}

function tailText(text, limit = 500) {
  const clean = String(text ?? '');
  return clean.length <= limit ? clean : clean.slice(-limit);
}

function runNodeMode(pack, opts) {
  const collector = createCatchProbeCollector();
  const script = join(HERE, 'domain-invariants.mjs');
  if (!existsSync(script)) {
    return {
      status: 'blocked',
      collector,
      message: `domain-invariants.mjs not found at tools/parity-suite/domain-invariants.mjs (Wave 2 pending); pack ${pack} node mode skipped`,
    };
  }
  const dir = mkdtempSync(join(tmpdir(), 'rop-catch-probe-'));
  const tmpInvOut = join(dir, 'invariants.json');
  const tmpProbeOut = join(dir, 'catch-probe-events.json');
  const loaderUrl = pathToFileURL(join(HERE, 'catch-probe-loader.mjs')).href;
  try {
    const result = spawnSync(process.execPath, [
      '--import', loaderUrl, script,
      '--pack', String(pack), '--mode', 'node',
      '--seeds', String(opts.seeds), '--steps', String(opts.steps),
      '--out', tmpInvOut,
    ], {
      encoding: 'utf8',
      timeout: 180000,
      maxBuffer: 16 * 1024 * 1024,
      env: { ...process.env, ROP_CATCH_PROBE_OUT: tmpProbeOut },
    });
    if (!existsSync(tmpProbeOut)) {
      const detail = tailText(result.error ? String(result.error.message ?? result.error) : result.stderr);
      return { status: 'error', collector, message: `catch-probe output missing for pack ${pack} (child exit ${result.status}): ${detail}` };
    }
    mergeProbeReport(collector, JSON.parse(readFileSync(tmpProbeOut, 'utf8')));
    return { status: 'ok', collector, childExitCode: result.status };
  } catch (err) {
    return { status: 'error', collector, message: `node mode failed for pack ${pack}: ${String(err?.message ?? err)}` };
  } finally {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      /* expected: temp cleanup is best-effort */
    }
  }
}

async function interactLightly(page) {
  if (typeof page.waitForLoadState === 'function') {
    await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => undefined);
  }
  if (typeof page.waitForTimeout === 'function') await page.waitForTimeout(300).catch(() => undefined);
  const size = typeof page.viewportSize === 'function' ? page.viewportSize() : null;
  const width = size?.width ?? 800;
  const height = size?.height ?? 600;
  const points = [[0.5, 0.5], [0.45, 0.55], [0.55, 0.45]];
  for (const [fx, fy] of points) {
    if (typeof page.mouse?.click === 'function') {
      await page.mouse.click(Math.round(width * fx), Math.round(height * fy)).catch(() => undefined);
    }
  }
  if (typeof page.keyboard?.press === 'function') await page.keyboard.press('Escape').catch(() => undefined);
  if (typeof page.waitForTimeout === 'function') await page.waitForTimeout(500).catch(() => undefined);
}

async function runBrowserMode(pack) {
  const collector = createCatchProbeCollector();
  const harness = await import('./lib/browser-harness.mjs').catch(() => null);
  if (typeof harness?.withParityBrowser !== 'function' || typeof harness?.openPackPage !== 'function') {
    return {
      status: 'blocked',
      collector,
      message: `browser-harness.mjs unavailable (withParityBrowser/openPackPage); pack ${pack} browser mode skipped`,
    };
  }
  const beforeNavigate = (page) => attachCatchProbeToPage(page, { root: REPO_ROOT });
  const collect = async ({ context, baseUrl }) => {
    const opened = await harness.openPackPage(context, baseUrl, pack, { beforeNavigate });
    const page = opened?.page ?? opened;
    try {
      await interactLightly(page);
      return await collectCatchProbeFromPage(page);
    } finally {
      if (page && typeof page.close === 'function') await page.close().catch(() => undefined);
    }
  };
  try {
    const probeReport = await harness.withParityBrowser({ root: REPO_ROOT }, collect);
    return { status: 'ok', collector: mergeProbeReport(collector, probeReport) };
  } catch (err) {
    return { status: 'error', collector, message: `browser mode failed for pack ${pack}: ${String(err?.message ?? err)}` };
  }
}

async function runPack(pack, opts, packs, schema) {
  const merged = createCatchProbeCollector();
  const modes = {};
  const messages = [];
  const applyResult = (name, result) => {
    modes[name] = result.status;
    if (result.status !== 'ok' && result.message) messages.push(result.message);
    if (result.collector) mergeProbeReport(merged, result.collector.report());
  };
  if (opts.mode === 'node' || opts.mode === 'both') applyResult('node', runNodeMode(pack, opts));
  if (opts.mode === 'browser' || opts.mode === 'both') applyResult('browser', await runBrowserMode(pack));
  const probeReport = merged.report();
  const statuses = Object.values(modes);
  let status = 'ok';
  if (probeReport.counts.defect > 0) status = 'findings';
  else if (statuses.includes('error')) status = 'error';
  else if (statuses.includes('blocked')) status = 'blocked';
  const findings = toFindings(probeReport, pack, schema);
  const outPath = resolveOutPath(opts, pack, packs, schema);
  const report = buildReport({ pack, status, findings, probeReport, modes, schema });
  try {
    await writeReport(outPath, report, schema);
  } catch (err) {
    messages.push(`failed to write report ${outPath}: ${String(err?.message ?? err)}`);
    status = 'error';
  }
  const summary = {
    pack, method: 'catch-probe', mode: opts.mode, status, out: outPath,
    totalCalls: probeReport.totalCalls, uniqueCount: probeReport.uniqueCount,
    counts: probeReport.counts, findings: findings.length, modes,
  };
  if (messages.length > 0) summary.messages = messages;
  console.log(JSON.stringify(summary));
  return summary;
}

export async function main(argv = process.argv.slice(2)) {
  const { opts, errors } = parseArgs(argv);
  if (opts.help) {
    console.log(usage());
    return 0;
  }
  if (opts.canary && errors.length === 0) return runCanary();
  const problems = validateOpts(opts, errors);
  if (problems.length > 0) {
    console.error(`${usage()}\nerror: ${problems.join('; ')}`);
    return 2;
  }
  if (opts.canary) return runCanary();
  const schema = await loadReportSchema();
  const packs = opts.pack === 'all' ? [...PACKS] : [Number(opts.pack)];
  const summaries = [];
  for (const pack of packs) summaries.push(await runPack(pack, opts, packs, schema));
  if (summaries.some((s) => s.status === 'error' || s.status === 'blocked')) return 2;
  if (summaries.some((s) => s.status === 'findings')) return 1;
  return 0;
}

const isMain = Boolean(process.argv[1])
  && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  main()
    .then((code) => { process.exitCode = code; })
    .catch((err) => {
      console.error(JSON.stringify({ status: 'error', method: 'catch-probe', message: String(err?.message ?? err) }));
      process.exitCode = 2;
    });
}



