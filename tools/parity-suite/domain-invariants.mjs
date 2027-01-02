#!/usr/bin/env node
// Method ③ runner: unified domain invariants for Packs 1..6.
//   node tools/parity-suite/domain-invariants.mjs --pack <1..6|all> [--mode node|browser|both] [--seeds 5] [--steps 60] [--out <file>] [--canary]
// Node legs (invariants-pack12/34/56.mjs) run the real VMs/save codecs
// headlessly; the browser leg (browser-ui-invariants.mjs) drives the real
// pack page through boot/lifecycle/scroll probes. Each pack's legs run
// sequentially and their metrics/findings merge into one canonical
// `parity-audit-v1` report (`method: 'invariants'`).
// Status precedence: error (a leg threw or reported error) > blocked
// (staged assets missing) > findings (any defect, or a leg reported
// findings) > ok. Exit codes: 0 ok, 1 findings, 2 error/blocked/bad args.
// `--out` is the report file for a single pack and an output directory
// (`<out>/pack<N>/invariants.json`) for `--pack all`; by default reports
// land in `.analysis/parity-audit/pack<N>/invariants.json`.
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { decodeItemSave, encodeItemSave } from '../../src/packs/rop3/domain/saves.js';
import {
  checkInvariantCanaryHelpers,
  runPack1NodeInvariants,
  runPack2NodeInvariants,
} from './lib/invariants-pack12.mjs';
import { runPack3NodeInvariants, runPack4NodeInvariants } from './lib/invariants-pack34.mjs';
import { runPack5NodeInvariants, runPack6NodeInvariants } from './lib/invariants-pack56.mjs';
import { evaluateLifecycleSnapshot, runPackBrowserInvariants } from './lib/browser-ui-invariants.mjs';
import { createFinding, createMethodReport, defaultPackOutDir, writeJsonReport } from './lib/report-schema.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..', '..');
const PACKS = [1, 2, 3, 4, 5, 6];
const MODES = ['node', 'browser', 'both'];
const METHOD = 'invariants';
const SELF_LABEL = 'tools/parity-suite/domain-invariants.mjs';

const NODE_RUNNERS = Object.freeze({
  1: runPack1NodeInvariants,
  2: runPack2NodeInvariants,
  3: runPack3NodeInvariants,
  4: runPack4NodeInvariants,
  5: runPack5NodeInvariants,
  6: runPack6NodeInvariants,
});

export function usage() {
  return [
    'Usage: node tools/parity-suite/domain-invariants.mjs --pack <1..6|all> [--mode node|browser|both] [--seeds 5] [--steps 60] [--out <file>] [--canary]',
    '  --pack    Pack to audit (1..6) or all packs. Reports land in .analysis/parity-audit/pack<N>/invariants.json.',
    '  --mode    node: pack domain invariants only; browser: boot/lifecycle/scroll invariants only; both (default): run both.',
    '  --seeds   Seeded fuzz runs per pack (default 5).',
    '  --steps   Fuzz steps per seeded run (default 60).',
    '  --out     Report file (single pack) or output directory (pack all: <out>/pack<N>/invariants.json).',
    '  --canary  Pure-Node synthetic failure-detection self-check (no pack needed).',
  ].join('\n');
}

export function parseArgs(argv) {
  const opts = { pack: null, mode: 'both', seeds: 5, steps: 60, out: null, canary: false, help: false };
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

/* ---------------------------------------------------------------- canary -- */

/** Plain index-loop byte equality (never deepEqual on TypedArrays). */
function bytesEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function slotsText(slots) {
  return JSON.stringify(Array.isArray(slots) ? slots : []);
}

/**
 * 1-bit save corruption probe over the real Pack 3 item codec: a clean
 * encode/decode round-trip must be lossless and byte-idempotent, and
 * flipping one bit in the stored record must change the decoded state
 * (or fail closed) instead of silently round-tripping.
 */
function canaryBitFlipCheck() {
  const state = { itemSlots: [5, 42, 166] };
  const cleanBytes = encodeItemSave(state);
  const cleanDecoded = decodeItemSave(cleanBytes);
  const cleanMatch = slotsText(cleanDecoded.itemSlots) === slotsText(state.itemSlots);
  const idempotent = bytesEqual(encodeItemSave(cleanDecoded), cleanBytes);
  const corrupted = Uint8Array.from(cleanBytes);
  corrupted[0] ^= 1;
  let detected = false;
  let corruptText = '';
  try {
    const decoded = decodeItemSave(corrupted);
    corruptText = slotsText(decoded.itemSlots);
    detected = corruptText !== slotsText(cleanDecoded.itemSlots);
  } catch (error) {
    corruptText = `threw ${error?.constructor?.name ?? 'Error'}`;
    detected = true;
  }
  const ok = cleanMatch && idempotent && detected;
  const detail = `clean=${slotsText(cleanDecoded.itemSlots)} idempotent=${idempotent} `
    + `1-bit flip at byte 0 -> ${corruptText} detected=${detected}`;
  return { ok, detail };
}

function healthySnapshot() {
  return { error: null, inventory: [5, 12, 34], camera: { x: 10, y: 20 }, cursor: { x: 1, y: 2 } };
}

function holeSnapshot() {
  return { inventory: [5, null, 12], camera: { x: 0, y: 0 }, cursor: { x: 0, y: 0 } };
}

function nanCameraSnapshot() {
  return { inventory: [5, 12], camera: { x: Number.NaN, y: 0 }, cursor: { x: 0, y: 0 } };
}

function lifecycleSamples(overlayCounts) {
  return overlayCounts.map((overlayCount, i) => ({
    cycle: i + 1, canvasW: 960, canvasH: 720, domNodes: 100,
    webglLost: false, nonBlank: true, overlayCount,
  }));
}

function issueDetail(result) {
  return `issues=${result.issues.join(';') || '(none)'}`;
}

function checkHealthySnapshot(validate) {
  const result = validate(healthySnapshot());
  return { ok: result.ok && result.issues.length === 0, detail: issueDetail(result) };
}

function checkInventoryHole(validate) {
  const result = validate(holeSnapshot());
  const found = result.issues.some((issue) => issue.includes('inventory-hole'));
  return { ok: !result.ok && found, detail: issueDetail(result) };
}

function checkNanCamera(validate) {
  const result = validate(nanCameraSnapshot());
  const found = result.issues.some((issue) => issue.includes('camera-nonfinite'));
  return { ok: !result.ok && found, detail: issueDetail(result) };
}

function checkOverlayLeak() {
  const issues = evaluateLifecycleSnapshot(lifecycleSamples([0, 1, 2]));
  const found = issues.some((issue) => issue.kind === 'overlay-leak');
  const kinds = issues.map((issue) => issue.kind).join(',') || '(none)';
  return { ok: found, detail: `overlay 0->1->2 over 3 cycles; kinds=${kinds}` };
}

function checkHealthyLifecycle() {
  const issues = evaluateLifecycleSnapshot(lifecycleSamples([0, 0, 0]));
  return { ok: issues.length === 0, detail: `healthy 3-cycle issues=${issues.length}` };
}

function recordCheck(checks, name, ok, detail) {
  checks.push({ name, ok: Boolean(ok), detail: String(detail ?? '') });
}

function runGuardedCheck(checks, name, fn) {
  try {
    const result = fn();
    recordCheck(checks, name, result.ok, result.detail);
  } catch (error) {
    const label = `${error?.constructor?.name ?? 'Error'}: ${String(error?.message ?? error)}`;
    recordCheck(checks, name, false, `check threw unexpectedly: ${label}`);
  }
}

/**
 * Pure-Node self-check (no pack, no browser): proves the four synthetic
 * failure detectors fire — 1-bit save corruption, inventory hole,
 * non-finite camera, overlay leak — and that healthy inputs stay clean.
 * Prints compact JSON `{ ok, checks }`; returns 0 iff every check passes.
 */
export function runCanary() {
  const checks = [];
  runGuardedCheck(checks, 'save-1bit-corruption-detected', canaryBitFlipCheck);
  const { validateBasicSnapshot } = checkInvariantCanaryHelpers();
  runGuardedCheck(checks, 'inventory-hole-detected', () => checkInventoryHole(validateBasicSnapshot));
  runGuardedCheck(checks, 'camera-nan-detected', () => checkNanCamera(validateBasicSnapshot));
  runGuardedCheck(checks, 'overlay-leak-detected', checkOverlayLeak);
  runGuardedCheck(checks, 'healthy-snapshot-clean', () => checkHealthySnapshot(validateBasicSnapshot));
  runGuardedCheck(checks, 'healthy-lifecycle-clean', checkHealthyLifecycle);
  const ok = checks.every((check) => check.ok);
  console.log(JSON.stringify({ ok, checks }));
  return ok ? 0 : 1;
}

/* ------------------------------------------------------------ pack legs -- */

function countDefects(findings) {
  let defects = 0;
  for (const finding of findings) {
    if (finding && finding.severity === 'defect') defects += 1;
  }
  return defects;
}

/** Coerce an arbitrary leg result into `{ status, metrics, findings, threw }`. */
function normalizeLegResult(result) {
  let status = 'error';
  if (typeof result?.status === 'string' && result.status !== '') status = result.status;
  else if (result?.ok) status = 'ok';
  const metrics = result?.metrics && typeof result.metrics === 'object' ? result.metrics : {};
  const findings = Array.isArray(result?.findings) ? result.findings : [];
  return { status, metrics, findings, threw: false };
}

function thrownLeg(pack, modeName, error) {
  const message = String(error?.message ?? error);
  const name = error?.constructor?.name ?? 'Error';
  return {
    status: 'error',
    threw: true,
    metrics: { error: message },
    findings: [createFinding({
      pack,
      method: METHOD,
      kind: modeName === 'browser' ? 'browser-runner-error' : 'runner-error',
      severity: 'defect',
      title: `Pack ${pack} ${modeName} invariants runner threw unexpectedly`,
      detail: `${name}: ${message}`,
      location: SELF_LABEL,
    })],
  };
}

function runNodeLeg(pack, opts) {
  try {
    const runner = NODE_RUNNERS[pack];
    return normalizeLegResult(runner({ root: REPO_ROOT, seeds: opts.seeds, steps: opts.steps }));
  } catch (error) {
    return thrownLeg(pack, 'node', error);
  }
}

async function runBrowserLeg(pack) {
  try {
    return normalizeLegResult(await runPackBrowserInvariants({ root: REPO_ROOT, pack }));
  } catch (error) {
    return thrownLeg(pack, 'browser', error);
  }
}

function legFindings(legs) {
  return [...(legs.node?.findings ?? []), ...(legs.browser?.findings ?? [])];
}

function mergeMetrics(opts, legs) {
  return {
    mode: opts.mode,
    seeds: opts.seeds,
    steps: opts.steps,
    node: legs.node?.metrics ?? null,
    browser: legs.browser?.metrics ?? null,
  };
}

/** Precedence: error (threw/reported) > blocked > findings (defect) > ok. */
function resolveOverallStatus(legs, findings) {
  if (legs.node?.threw || legs.browser?.threw) return 'error';
  if (legs.node?.status === 'error' || legs.browser?.status === 'error') return 'error';
  if (legs.node?.status === 'blocked' || legs.browser?.status === 'blocked') return 'blocked';
  if (countDefects(findings) > 0) return 'findings';
  if (legs.node?.status === 'findings' || legs.browser?.status === 'findings') return 'findings';
  return 'ok';
}

/* ------------------------------------------------------------- pack run -- */

function resolveOutPath(opts, pack, isAll) {
  if (!opts.out) return join(defaultPackOutDir(REPO_ROOT, pack), 'invariants.json');
  const outAbs = resolve(opts.out);
  return isAll ? join(outAbs, `pack${pack}`, 'invariants.json') : outAbs;
}

function buildReport(pack, status, startedAt, startedMs, metrics, findings) {
  return createMethodReport({
    pack,
    method: METHOD,
    ok: status === 'ok',
    status,
    startedAt,
    durationMs: Date.now() - startedMs,
    metrics,
    findings,
  });
}

/** Returns the write error message, or null when the report landed. */
function tryWriteReport(outPath, report) {
  try {
    writeJsonReport(outPath, report);
    return null;
  } catch (error) {
    return String(error?.message ?? error);
  }
}

async function runPack(pack, opts, isAll) {
  const startedAt = new Date().toISOString();
  const startedMs = Date.now();
  const legs = { node: null, browser: null };
  if (opts.mode === 'node' || opts.mode === 'both') legs.node = runNodeLeg(pack, opts);
  if (opts.mode === 'browser' || opts.mode === 'both') legs.browser = await runBrowserLeg(pack);
  const findings = legFindings(legs);
  let status = resolveOverallStatus(legs, findings);
  let metrics = mergeMetrics(opts, legs);
  let report = buildReport(pack, status, startedAt, startedMs, metrics, findings);
  const outPath = resolveOutPath(opts, pack, isAll);
  const writeError = tryWriteReport(outPath, report);
  if (writeError !== null) {
    status = 'error';
    metrics = { ...metrics, writeError };
    report = buildReport(pack, status, startedAt, startedMs, metrics, findings);
    const retryError = tryWriteReport(outPath, report);
    if (retryError !== null) {
      const note = `failed to write report ${outPath}: ${retryError}`;
      console.error(JSON.stringify({ pack, method: METHOD, status: 'error', message: note }));
    }
  }
  const summary = {
    pack, method: METHOD, mode: opts.mode, status: report.status,
    ok: report.ok, out: outPath, counts: report.counts,
  };
  if (writeError !== null) summary.writeError = writeError;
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
  const packs = opts.pack === 'all' ? [...PACKS] : [Number(opts.pack)];
  const isAll = packs.length > 1;
  let worst = 0;
  for (const pack of packs) {
    try {
      const summary = await runPack(pack, opts, isAll);
      if (summary.status === 'error' || summary.status === 'blocked') worst = 2;
      else if (summary.status === 'findings' && worst === 0) worst = 1;
    } catch (error) {
      console.error(JSON.stringify({ pack, method: METHOD, status: 'error', message: String(error?.message ?? error) }));
      worst = 2;
    }
  }
  return worst;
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
