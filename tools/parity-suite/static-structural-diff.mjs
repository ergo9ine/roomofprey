#!/usr/bin/env node
// Method 01 runner: static structural diff (KB JSON vs real imported JS specs).
//   node tools/parity-suite/static-structural-diff.mjs --pack <1..6|all> [--out <file>] [--canary]
// Exit codes: 0 ok (zero defect findings), 1 findings (>= 1 defect), 2 error/blocked/bad args.
// Black-box only: product JS behavior enters through imported module exports
// in lib/kb-extractors.mjs; product source text is never read as data here.
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createFinding, createMethodReport, defaultPackOutDir, writeJsonReport } from './lib/report-schema.mjs';
import {
  buildSymbolTriageQueue,
  checkAssetCompleteness,
  compareOpcodeSpecs,
  enumerateGameUiForms,
  loadPackJsOpcodeSpec,
  loadPackKb,
  normalizeWidths,
} from './lib/kb-extractors.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..', '..');
const PACKS = [1, 2, 3, 4, 5, 6];
const METHOD = 'static-diff';

export function usage() {
  return [
    'Usage: node tools/parity-suite/static-structural-diff.mjs --pack <1..6|all> [--out <file>] [--canary]',
    '  --pack   Pack to diff (1..6) or all packs. Reports land in .analysis/parity-audit/pack<N>/static-diff.json.',
    '  --out    Report file (single pack) or output directory (pack all: <out>/pack<N>/static-diff.json).',
    '  --canary In-memory mutation self-check on synthetic Pack 1 classic + Pack 5 myst specs (no report written).',
  ].join('\n');
}

export function parseArgs(argv) {
  const opts = { pack: null, out: null, canary: false, help: false };
  const errors = [];
  for (let i = 0; i < argv.length; i += 1) {
    const raw = argv[i];
    const eq = raw.indexOf('=');
    const flag = eq > 0 && raw.startsWith('--') ? raw.slice(0, eq) : raw;
    const inline = eq > 0 && raw.startsWith('--') ? raw.slice(eq + 1) : null;
    if (flag === '--canary') { opts.canary = true; continue; }
    if (flag === '--help' || flag === '-h') { opts.help = true; continue; }
    if (flag !== '--pack' && flag !== '--out') {
      errors.push(`unknown argument: ${raw}`);
      continue;
    }
    let value = inline;
    if (value === null) {
      if (i + 1 >= argv.length || argv[i + 1].startsWith('--')) {
        errors.push(`missing value for ${flag}`);
        continue;
      }
      value = argv[i + 1];
      i += 1;
    }
    if (flag === '--pack') opts.pack = value;
    else opts.out = value;
  }
  return { opts, errors };
}

function validateOpts(opts, errors) {
  const problems = [...errors];
  if (!opts.canary && opts.pack === null) problems.push('missing --pack <1..6|all>');
  if (opts.pack !== null && opts.pack !== 'all' && !PACKS.includes(Number(opts.pack))) {
    problems.push(`invalid --pack: ${opts.pack} (expected 1..6 or all)`);
  }
  return problems;
}

function resolveOutPath(opts, pack, isAll) {
  if (opts.out) {
    const outAbs = resolve(opts.out);
    return isAll ? join(outAbs, `pack${pack}`, 'static-diff.json') : outAbs;
  }
  return join(defaultPackOutDir(REPO_ROOT, pack), 'static-diff.json');
}

function countDefects(findings) {
  let defects = 0;
  for (const finding of findings) {
    if (finding && finding.severity === 'defect') defects += 1;
  }
  return defects;
}

async function runPackChecks(pack) {
  const kb = loadPackKb(REPO_ROOT, pack);
  const jsSpec = await loadPackJsOpcodeSpec(pack, REPO_ROOT);
  const opcodeCompare = compareOpcodeSpecs(pack, kb.opcodes, jsSpec);
  const assetCheck = checkAssetCompleteness(REPO_ROOT, pack, kb.assets);
  const triage = buildSymbolTriageQueue(pack, kb.symbols, kb.xrefs);
  const metrics = {
    family: jsSpec.family,
    opcodes: opcodeCompare.metrics,
    assets: assetCheck.metrics,
    symbolTriage: triage.metrics,
  };
  if (pack >= 5) metrics.gameui = await enumerateGameUiForms(REPO_ROOT, pack);
  const findings = [...opcodeCompare.findings, ...assetCheck.findings, ...triage.findings];
  return { jsSpec, metrics, findings };
}

async function runPack(pack, opts, isAll) {
  const startedAt = new Date().toISOString();
  const startedMs = Date.now();
  const { jsSpec, metrics, findings } = await runPackChecks(pack);
  const defects = countDefects(findings);
  const report = createMethodReport({
    pack,
    method: METHOD,
    ok: defects === 0,
    status: defects > 0 ? 'findings' : 'ok',
    startedAt,
    durationMs: Date.now() - startedMs,
    metrics,
    findings,
    artifacts: {
      kbDir: `reference/kb/rop${pack}`,
      runtimeRoot: metrics.assets.runtimeRoot,
      jsModule: jsSpec.module,
    },
  });
  const outPath = resolveOutPath(opts, pack, isAll);
  writeJsonReport(outPath, report);
  const summary = {
    pack,
    method: METHOD,
    status: report.status,
    ok: report.ok,
    out: outPath,
    counts: report.counts,
  };
  console.log(JSON.stringify(summary));
  return summary;
}

async function runPackSafe(pack, opts, isAll) {
  const startedAt = new Date().toISOString();
  const startedMs = Date.now();
  try {
    return await runPack(pack, opts, isAll);
  } catch (err) {
    const outPath = resolveOutPath(opts, pack, isAll);
    const report = createMethodReport({
      pack,
      method: METHOD,
      ok: false,
      status: 'error',
      startedAt,
      durationMs: Date.now() - startedMs,
      metrics: { error: String(err?.message ?? err) },
      findings: [createFinding({
        pack,
        method: METHOD,
        kind: 'pack-error',
        severity: 'defect',
        title: `Static structural diff failed for pack ${pack}`,
        detail: String(err?.message ?? err),
        location: `reference/kb/rop${pack}`,
        extra: { error: String(err?.stack ?? err) },
      })],
      artifacts: {},
    });
    try {
      writeJsonReport(outPath, report);
    } catch (writeErr) {
      /* expected: the console summary below still reports the original pack error */
      console.error(JSON.stringify({ pack, method: METHOD, status: 'error', message: `failed to write error report ${outPath}: ${String(writeErr?.message ?? writeErr)}` }));
    }
    const summary = { pack, method: METHOD, status: 'error', ok: false, out: outPath, counts: report.counts };
    console.log(JSON.stringify(summary));
    return summary;
  }
}

function hasFindingKind(findings, kind, severity = 'defect') {
  return findings.some((finding) => finding.kind === kind && finding.severity === severity);
}

function canaryCheck(results, label, condition, detail) {
  results.push({ label, ok: Boolean(condition), detail });
  const line = `[canary] ${label}: ${condition ? 'OK' : 'FAIL'} — ${detail}`;
  if (condition) console.log(line);
  else console.error(line);
}

async function runCanaryClassic(results) {
  const kb = loadPackKb(REPO_ROOT, 1);
  const jsSpec = await loadPackJsOpcodeSpec(1, REPO_ROOT);
  const baseline = compareOpcodeSpecs(1, kb.opcodes, jsSpec);
  canaryCheck(
    results,
    'baseline-pack1-classic-clean',
    countDefects(baseline.findings) === 0,
    `unmutated Pack 1 KB-vs-JS defects=${countDefects(baseline.findings)}`,
  );
  const maxClone = structuredClone(kb.opcodes);
  maxClone.functionOpcodeMax = jsSpec.functionOpcodeMax + 1;
  const maxResult = compareOpcodeSpecs(1, maxClone, jsSpec);
  canaryCheck(
    results,
    'mutation-max-mismatch',
    hasFindingKind(maxResult.findings, 'opcode-max-mismatch'),
    `raised functionOpcodeMax by 1; kinds=${[...new Set(maxResult.findings.map((f) => f.kind))].join(',') || '(none)'}`,
  );
  const widthClone = structuredClone(kb.opcodes);
  const widths = normalizeWidths(kb.opcodes.functionWidths);
  widths[3] += 1;
  widthClone.functionWidths = widths;
  const widthResult = compareOpcodeSpecs(1, widthClone, jsSpec);
  canaryCheck(
    results,
    'mutation-width-mismatch',
    hasFindingKind(widthResult.findings, 'opcode-width-mismatch'),
    `altered functionWidths[3] ${normalizeWidths(kb.opcodes.functionWidths)[3]} -> ${widths[3]}; kinds=${[...new Set(widthResult.findings.map((f) => f.kind))].join(',') || '(none)'}`,
  );
  const assetsClone = structuredClone(kb.assets);
  assetsClone.records = [...assetsClone.records, [999999, 'canary/__missing__.png', 1, '000000000000', 'p', 'images/__canary_missing__.png']];
  const assetResult = checkAssetCompleteness(REPO_ROOT, 1, assetsClone);
  canaryCheck(
    results,
    'mutation-missing-runtime-asset',
    hasFindingKind(assetResult.findings, 'missing-runtime-asset') && assetResult.metrics.missingTotal === 1,
    `injected fake p-record images/__canary_missing__.png; missingTotal=${assetResult.metrics.missingTotal} kinds=${[...new Set(assetResult.findings.map((f) => f.kind))].join(',') || '(none)'}`,
  );
}

async function runCanaryMyst(results) {
  const kb = loadPackKb(REPO_ROOT, 5);
  const jsSpec = await loadPackJsOpcodeSpec(5, REPO_ROOT);
  const baseline = compareOpcodeSpecs(5, kb.opcodes, jsSpec);
  canaryCheck(
    results,
    'baseline-pack5-myst-clean',
    countDefects(baseline.findings) === 0,
    `unmutated Pack 5 structural defects=${countDefects(baseline.findings)} namingDivergences=${baseline.metrics.namingDivergenceCount}`,
  );
  const jsClone = { ...jsSpec, opcodes: { ...jsSpec.opcodes } };
  delete jsClone.opcodes['65'];
  const dropped = compareOpcodeSpecs(5, kb.opcodes, jsClone);
  canaryCheck(
    results,
    'mutation-dropped-opcode',
    hasFindingKind(dropped.findings, 'opcode-missing') && hasFindingKind(dropped.findings, 'opcode-max-mismatch'),
    `dropped JS opcode 65 (PrintTextStart); missing=${JSON.stringify(dropped.metrics.missingOpcodes)} kinds=${[...new Set(dropped.findings.map((f) => f.kind))].join(',') || '(none)'}`,
  );
}

export async function runCanary() {
  const results = [];
  await runCanaryClassic(results);
  await runCanaryMyst(results);
  const failures = results.filter((entry) => !entry.ok);
  if (failures.length > 0) {
    console.error(`[canary] FAILED (${failures.length}/${results.length}): ${failures.map((f) => f.label).join(', ')}`);
    return 1;
  }
  console.log(`[canary] OK — all ${results.length} checks passed (opcode-max-mismatch, opcode-width-mismatch, opcode-missing, missing-runtime-asset)`);
  return 0;
}

export async function main(argv = process.argv.slice(2)) {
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
  if (opts.canary) return runCanary();
  const packs = opts.pack === 'all' ? [...PACKS] : [Number(opts.pack)];
  const summaries = [];
  for (const pack of packs) {
    summaries.push(await runPackSafe(pack, opts, packs.length > 1));
  }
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
      console.error(JSON.stringify({ status: 'error', method: METHOD, message: String(err?.message ?? err) }));
      process.exitCode = 2;
    });
}
