#!/usr/bin/env node
// @ts-check
/**
 * Pack 5 one-command verification: expanded native digit oracle, digit
 * audit, strict web-vs-canonical UI diffs (probe, events, sessions),
 * optional playthrough traces, snapshot checks, form inventory and a
 * concise summary. Existing tools do the work; this CLI only runs them
 * and never regenerates canonical fixtures. Unobserved forms and
 * geometry candidates are reported, not rejected.
 * Usage: node tools/diff-harness/rop5_review.mjs --out-dir <fresh-dir>
 *   [--native-dir <expanded --number-blits dir>] [--playthrough]
 * Exit: 0 verified, 1 a subcommand/snapshot/inventory check failed
 * (summary.json still written best-effort), 2 bad args/preconditions.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { ROP5_FORM_MAP } from '../../src/packs/rop5/ui/form-map.js';
import { buildRoP5FormInventory, loadRoP5GameuiForms, readRoP5AuditSnapshots } from './rop5_form_inventory.mjs';
import { EVENT_SCENARIO_NAMES, SCENARIO_NAMES, SESSION_SCENARIO_NAMES } from './rop5_web_trace.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HELP = [
  'Pack 5 one-command verification (digit audit + strict UI diffs + form inventory)',
  'Usage: node tools/diff-harness/rop5_review.mjs --out-dir <fresh-dir> [--native-dir <dir>] [--playthrough]',
  '  --out-dir <dir>     New or empty output directory (required; stale results rejected)',
  '  --native-dir <dir>  Existing dir with BOTH static & event --number-blits traces (default: generate both)',
  '  --playthrough       Also trace static+events via ordinary navigation (no diff vs fixtures)',
  '  --help, -h          Show this help',
  'Steps: native oracle --all + --all-events (if needed) -> static & event digit audits ->',
  '  static/events/sessions web traces + strict diffs (groups concurrently, max 3) ->',
  '  snapshot completeness -> inventory.json + summary.json.',
  'Exit nonzero on failed subcommands, missing snapshots, unknown form/reg nodes.',
].join('\n');
/** @typedef {{ name: string, flag: string, names: readonly string[], fixtureDir: string, rejectMissedInputs: boolean, playthrough: boolean }} GroupDef */
/** @typedef {{ outDir: string, nativeDir: string | null, playthrough: boolean, help: boolean }} ReviewArgs */
/** @param {unknown} error @returns {string} */
const errMsg = (error) => (error instanceof Error ? error.message : String(error));

/** @param {string[]} argv @returns {ReviewArgs} */
export function parseReviewArgs(argv) {
  const { values } = parseArgs({ args: argv, allowPositionals: false, strict: true, options: {
    'out-dir': { type: 'string' }, 'native-dir': { type: 'string' },
    playthrough: { type: 'boolean', default: false }, help: { type: 'boolean', short: 'h', default: false },
  } });
  if (values.help) return { outDir: '', nativeDir: null, playthrough: Boolean(values.playthrough), help: true };
  const outRaw = values['out-dir'];
  const nativeRaw = values['native-dir'];
  if (!outRaw) throw new Error('--out-dir is required (see --help)');
  if (nativeRaw !== undefined && nativeRaw.length === 0) throw new Error('--native-dir requires a non-empty path');
  return { outDir: outRaw, nativeDir: nativeRaw ?? null, playthrough: Boolean(values.playthrough), help: false };
}

/** @param {boolean} withPlaythrough @returns {GroupDef[]} */
function buildGroups(withPlaythrough) {
  /** @param {string} name @param {string} flag @param {readonly string[]} names @param {string} fix @param {boolean} reject @returns {GroupDef} */
  const group = (name, flag, names, fix, reject) => ({ name, flag, names, rejectMissedInputs: reject, playthrough: false,
    fixtureDir: path.join(ROOT, 'tests', 'fixtures', fix) });
  const staticGroup = group('static', '--all', SCENARIO_NAMES, 'rop5-parity-ui', false);
  const eventsGroup = group('events', '--all-events', EVENT_SCENARIO_NAMES, 'rop5-parity-ui-events', true);
  /** @type {GroupDef[]} */
  const groups = [staticGroup, eventsGroup, group('sessions', '--all-sessions', SESSION_SCENARIO_NAMES, 'rop5-parity-ui-sessions', true)];
  if (withPlaythrough) groups.push(
    { ...staticGroup, name: 'playthrough-static', playthrough: true },
    { ...eventsGroup, name: 'playthrough-events', playthrough: true });
  return groups;
}

/** @param {string} outDir @returns {void} */
export function prepareOutDir(outDir) {
  if (!fs.existsSync(outDir)) { fs.mkdirSync(outDir, { recursive: true }); return; }
  if (!fs.statSync(outDir).isDirectory()) throw new Error(`--out-dir '${outDir}' is not a directory`);
  if (fs.readdirSync(outDir).length > 0) throw new Error(`--out-dir '${outDir}' must be new or empty (stale results rejected)`);
}

/** @param {string} script @param {string[]} args @param {string} label @param {string[]} failures @returns {void} */
function runNode(script, args, label, failures) {
  const result = spawnSync(process.execPath, [path.join(ROOT, script), ...args], { cwd: ROOT, stdio: 'inherit', windowsHide: true });
  if (result.error) failures.push(`${label} failed to start: ${result.error.message}`);
  else if (result.status !== 0) failures.push(`${label} exited ${result.status ?? 'without a status'}`);
}

/** @param {string} file @param {string} label @param {string[]} failures @returns {any} */
function readJson(file, label, failures) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (error) {
    failures.push(`cannot read ${label}: ${errMsg(error)}`);
    return null;
  }
}

/** @param {any} value @returns {boolean} */
const isNonnegInt = (value) => Number.isInteger(value) && value >= 0;

/**
 * Validate a digit-audit report's totals. Malformed/non-integer data is
 * rejected (null + failure); well-formed zeros/mismatches are preserved
 * in the returned totals but recorded as failures (fail closed even if
 * the subprocess exited zero).
 * @param {any} report @param {string} label @param {string[]} failures
 * @returns {Record<string, number> | null}
 */
export function digitTotals(report, label, failures) {
  const totals = report && typeof report === 'object' ? report.totals : null;
  const keys = ['scenarios', 'frames', 'expected', 'actual', 'mismatchCount'];
  if (!totals || typeof totals !== 'object' || Array.isArray(totals) || !keys.every((key) => isNonnegInt(totals[key]))) {
    failures.push(`invalid digit totals in ${label} report`);
    return null;
  }
  const result = { scenarios: totals.scenarios, frames: totals.frames, expected: totals.expected,
    actual: totals.actual, mismatchCount: totals.mismatchCount };
  if (result.scenarios === 0 || result.frames === 0 || result.expected === 0) {
    failures.push(`zero scenarios/frames/expected in ${label} digit totals`);
  }
  if (result.actual !== result.expected) failures.push(`${label} digit actual!=expected (${result.actual}!=${result.expected})`);
  if (result.mismatchCount > 0) failures.push(`${label} digit mismatches=${result.mismatchCount}`);
  return result;
}

/**
 * Validate a UI-diff report's summary against the group's expected
 * scenario count. Missing/null/non-integer fields are rejected (null +
 * failure, never defaulted to 0); well-formed genuine mismatches are
 * preserved in the returned summary but recorded as failures.
 * @param {any} report @param {string} label @param {number} expectedCount @param {string[]} failures
 * @returns {Record<string, number> | null}
 */
export function diffSummary(report, label, expectedCount, failures) {
  if (!Number.isInteger(expectedCount) || expectedCount <= 0) {
    failures.push(`invalid expected scenario count for ${label} diff summary`);
    return null;
  }
  const s = report && typeof report === 'object' && !Array.isArray(report) ? report.summary : null;
  const keys = ['scenariosTotal', 'scenariosOk', 'scenariosBlocked', 'matchedOps'];
  if (!s || typeof s !== 'object' || Array.isArray(s) || !keys.every((key) => isNonnegInt(s[key]))) {
    failures.push(`invalid diff summary in ${label} report`);
    return null;
  }
  const result = { scenariosTotal: s.scenariosTotal, scenariosOk: s.scenariosOk,
    scenariosBlocked: s.scenariosBlocked, matchedOps: s.matchedOps };
  if (result.scenariosTotal !== expectedCount || result.scenariosOk !== expectedCount
    || result.scenariosBlocked !== 0 || result.matchedOps <= 0) {
    failures.push(`diff summary mismatch in ${label} report: total=${result.scenariosTotal} ok=${result.scenariosOk} blocked=${result.scenariosBlocked} matchedOps=${result.matchedOps} expectedCount=${expectedCount}`);
  }
  return result;
}

/** @typedef {{ expected: number, actual: number, matched: number }} TextMetricTotals */
const TEXT_INT_FIELDS = Object.freeze([
  'formId', 'fontSlot', 'fontSize', 'lineHeight', 'baselineOffset',
]);

/** @param {unknown} value @returns {boolean} */
const isRecord = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** @param {unknown} value @returns {string} */
function metricLabel(value) {
  if (typeof value === 'number' || typeof value === 'bigint' || typeof value === 'boolean') {
    return String(value);
  }
  if (value === null) return 'null';
  if (value === undefined) return 'missing';
  return `invalid ${Array.isArray(value) ? 'array' : typeof value}`;
}

/** @param {any} trace @param {string} side @param {string} label
 * @param {(message: string) => void} push @returns {any[] | null} */
function metricFrames(trace, side, label, push) {
  if (!isRecord(trace) || !Array.isArray(trace.frames)) {
    push(`${label} ${side} field frames invalid`);
    return null;
  }
  return trace.frames;
}

/** @param {any} frame @param {string} side @param {string} label @param {number} index
 * @param {(message: string) => void} push @returns {any[] | null} */
function textOpsInFrame(frame, side, label, index, push) {
  if (!isRecord(frame) || !Array.isArray(frame.ops)) {
    push(`${label} ${side} frame=${index} field ops invalid`);
    return null;
  }
  return frame.ops.filter((op) => isRecord(op) && op.kind === 'text');
}

/** @param {unknown} value @returns {boolean} */
const isStringArray = (value) =>
  Array.isArray(value) && value.every((line) => typeof line === 'string');

/** @param {unknown} value @returns {number | string} */
const lineCount = (value) => (Array.isArray(value) ? value.length : 'invalid');

/** @param {string[]} expected @param {string[]} actual @returns {number} */
function firstDifferentLine(expected, actual) {
  const paired = Math.min(expected.length, actual.length);
  for (let i = 0; i < paired; i += 1) {
    if (expected[i] !== actual[i]) return i;
  }
  return paired;
}

/**
 * Compare one paired text op's strict font metrics. One failure is pushed
 * per invalid/mismatching field; wrappedLines contents are never reported,
 * only their lengths and first differing line index.
 * @param {any} nativeOp @param {any} webOp @param {string} at
 * @param {(message: string) => void} push @returns {boolean}
 */
function textOpMetricsMatch(nativeOp, webOp, at, push) {
  let ok = true;
  for (const field of TEXT_INT_FIELDS) {
    const expected = nativeOp[field];
    const actual = webOp[field];
    if (!Number.isInteger(expected) || !Number.isInteger(actual)) {
      push(`${at} field ${field} invalid metric expected=${metricLabel(expected)} actual=${metricLabel(actual)}`);
      ok = false;
    } else if (expected !== actual) {
      push(`${at} field ${field} mismatch expected=${expected} actual=${actual}`);
      ok = false;
    }
  }
  const expectedLines = nativeOp.wrappedLines;
  const actualLines = webOp.wrappedLines;
  if (!isStringArray(expectedLines) || !isStringArray(actualLines)) {
    push(`${at} field wrappedLines invalid expectedLength=${lineCount(expectedLines)} actualLength=${lineCount(actualLines)}`);
    ok = false;
  } else {
    const line = firstDifferentLine(expectedLines, actualLines);
    if (line !== expectedLines.length || expectedLines.length !== actualLines.length) {
      push(`${at} field wrappedLines mismatch expectedLength=${expectedLines.length} actualLength=${actualLines.length} line=${line}`);
      ok = false;
    }
  }
  return ok;
}

/**
 * Strict font-metric totals for one native/web trace pair. Text ops are
 * paired in order within corresponding frames (other op kinds ignored);
 * frame count, per-frame tick and per-frame text count must match, and
 * each pair must share integer formId/fontSlot/fontSize/lineHeight/
 * baselineOffset plus an equal string-array wrappedLines. Malformed
 * input records failures instead of throwing; frames whose ticks do not
 * match contribute to expected/actual but to no matched ops.
 * @param {any} nativeTrace @param {any} webTrace @param {string} label
 * @param {string[]} failures @returns {TextMetricTotals}
 */
export function textMetricTotals(nativeTrace, webTrace, label, failures) {
  const totals = { expected: 0, actual: 0, matched: 0 };
  const textLabel = typeof label === 'string' && label.length > 0 ? label : 'text metrics';
  /** @type {string[]} */
  const sink = Array.isArray(failures) ? failures : [];
  /** @param {string} message @returns {void} */
  const push = (message) => { sink.push(message); };
  const nativeFrames = metricFrames(nativeTrace, 'native', textLabel, push);
  const webFrames = metricFrames(webTrace, 'web', textLabel, push);
  const nativeTexts = nativeFrames
    ? nativeFrames.map((frame, i) => textOpsInFrame(frame, 'native', textLabel, i, push))
    : [];
  const webTexts = webFrames
    ? webFrames.map((frame, i) => textOpsInFrame(frame, 'web', textLabel, i, push))
    : [];
  totals.expected = nativeTexts.reduce((sum, texts) => sum + (texts ? texts.length : 0), 0);
  totals.actual = webTexts.reduce((sum, texts) => sum + (texts ? texts.length : 0), 0);
  if (!nativeFrames || !webFrames) return totals;
  if (nativeFrames.length !== webFrames.length) {
    push(`${textLabel} field frames mismatch expected=${nativeFrames.length} actual=${webFrames.length}`);
  }
  const pairedFrames = Math.min(nativeFrames.length, webFrames.length);
  for (let fi = 0; fi < pairedFrames; fi += 1) {
    const nativeFrame = nativeFrames[fi];
    const webFrame = webFrames[fi];
    const expectedTick = isRecord(nativeFrame) ? nativeFrame.tick : undefined;
    const actualTick = isRecord(webFrame) ? webFrame.tick : undefined;
    if (!Number.isInteger(expectedTick) || !Number.isInteger(actualTick) || expectedTick !== actualTick) {
      push(`${textLabel} tick mismatch frame=${fi} field tick expected=${metricLabel(expectedTick)} actual=${metricLabel(actualTick)}`);
      continue;
    }
    const expectedTexts = nativeTexts[fi];
    const actualTexts = webTexts[fi];
    if (!expectedTexts || !actualTexts) continue;
    if (expectedTexts.length !== actualTexts.length) {
      push(`${textLabel} tick=${expectedTick} frame=${fi} field textCount mismatch expected=${expectedTexts.length} actual=${actualTexts.length}`);
    }
    const pairedOps = Math.min(expectedTexts.length, actualTexts.length);
    for (let index = 0; index < pairedOps; index += 1) {
      const at = `${textLabel} tick=${expectedTick} frame=${fi} text=${index}`;
      if (textOpMetricsMatch(expectedTexts[index], actualTexts[index], at, push)) {
        totals.matched += 1;
      }
    }
  }
  return totals;
}

/** @param {GroupDef} group @param {string} traces @param {string[]} failures
 * @returns {TextMetricTotals} */
function collectGroupTextMetrics(group, traces, failures) {
  const totals = { expected: 0, actual: 0, matched: 0 };
  for (const name of group.names) {
    const label = `text metrics ${group.name}/${name}`;
    const nativeTrace = readJson(
      path.join(group.fixtureDir, `${name}.json`), `${label} native`, failures);
    const webTrace = readJson(
      path.join(traces, `${name}.json`), `${label} web`, failures);
    const perTrace = textMetricTotals(nativeTrace, webTrace, label, failures);
    totals.expected += perTrace.expected;
    totals.actual += perTrace.actual;
    totals.matched += perTrace.matched;
  }
  return totals;
}

/** @param {string} script @param {string[]} args @param {string} label @returns {Promise<string[]>} */
function runNodeAsync(script, args, label) {
  return new Promise((resolve) => {
    let settled = false;
    /** @param {string | null} failure @returns {void} */
    const done = (failure) => { if (!settled) { settled = true; resolve(failure ? [failure] : []); } };
    const child = spawn(process.execPath, [path.join(ROOT, script), ...args], { cwd: ROOT, stdio: 'inherit', windowsHide: true });
    child.on('error', (error) => done(`${label} failed to start: ${error.message}`));
    child.on('close', (code) => done(code === 0 ? null : `${label} exited ${code ?? 'without a status'}`));
  });
}

/**
 * One independent web group: trace first, then (probe only) its diff.
 * @param {GroupDef} group @param {string} outDir
 * @returns {Promise<{ result: Record<string, any>, failures: string[] }>}
 */
async function runGroup(group, outDir) {
  /** @type {string[]} */
  const failures = [];
  const traces = path.join(outDir, group.name, 'traces');
  const snapshots = path.join(outDir, group.name, 'snapshots');
  const webArgs = [group.flag, '--out-dir', traces, '--snapshots-dir', snapshots];
  if (group.playthrough) webArgs.push('--playthrough');
  failures.push(...await runNodeAsync('tools/diff-harness/rop5_web_trace.mjs', webArgs, `web trace ${group.name}`));
  const missing = group.names.filter((name) => !fs.existsSync(path.join(snapshots, `${name}.json`)));
  if (missing.length > 0) failures.push(`missing snapshots for ${group.name}: ${missing.join(', ')}`);
  /** @type {Record<string, number> | null} */
  let diff = null;
  if (!group.playthrough) {
    const diffPath = path.join(outDir, group.name, 'diff.json');
    const diffArgs = [group.flag, '--strict', '--native-dir', group.fixtureDir, '--web-dir', traces, '--out', diffPath];
    if (group.rejectMissedInputs) diffArgs.push('--reject-missed-inputs');
    failures.push(...await runNodeAsync('tools/diff-harness/rop5_ui_diff.mjs', diffArgs, `ui diff ${group.name}`));
    diff = diffSummary(readJson(diffPath, `ui diff report ${group.name}`, failures), `ui diff ${group.name}`, group.names.length, failures);
  }
  /** @type {TextMetricTotals | null} */
  const textMetrics = group.playthrough ? null : collectGroupTextMetrics(group, traces, failures);
  return { result: { name: group.name, kind: group.playthrough ? 'playthrough' : 'probe',
    expectedSnapshots: group.names.length, missingSnapshots: missing, diff, textMetrics }, failures };
}

/** Run independent groups with at most 3 active child processes; results/failures stay in group order.
 * @param {GroupDef[]} groups @param {string} outDir
 * @returns {Promise<{ results: Array<Record<string, any>>, failures: string[] }>} */
async function runGroups(groups, outDir) {
  /** @type {Array<Record<string, any>>} */
  const results = new Array(groups.length);
  const failuresByGroup = Array.from({ length: groups.length }, () => []);
  let next = 0;
  /** @returns {Promise<void>} */
  const worker = async () => {
    while (next < groups.length) {
      const index = next;
      next += 1;
      const group = groups[index];
      if (!group) break;
      const outcome = await runGroup(group, outDir);
      results[index] = outcome.result;
      failuresByGroup[index] = outcome.failures;
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, groups.length) }, () => worker()));
  return { results, failures: failuresByGroup.flat() };
}

/** @param {GroupDef[]} groups @param {string} outDir @param {string[]} failures
 * @returns {{ snapshots: Array<{ file: string, data: unknown }>, observed: Map<number, Set<string>> }} */
function collectSnapshots(groups, outDir, failures) {
  /** @type {Array<{ file: string, data: unknown }>} */
  const snapshots = [];
  /** @type {Map<number, Set<string>>} */
  const observed = new Map();
  for (const group of groups) {
    const dir = path.join(outDir, group.name, 'snapshots');
    if (!fs.existsSync(dir)) continue;
    /** @type {Array<{ file: string, data: unknown }>} */
    let entries;
    try { entries = readRoP5AuditSnapshots(dir); } catch (error) {
      failures.push(`cannot read snapshots for ${group.name}: ${errMsg(error)}`);
      continue;
    }
    for (const entry of entries) {
      snapshots.push({ file: `${group.name}/${entry.file}`, data: entry.data });
      if (!Array.isArray((/** @type {any} */ (entry.data))?.nodes)) continue;
      for (const node of (/** @type {any} */ (entry.data)).nodes) {
        if (!Number.isInteger(node?.formId)) continue;
        const seen = observed.get(node.formId) ?? new Set();
        seen.add(group.name);
        observed.set(node.formId, seen);
      }
    }
  }
  return { snapshots, observed };
}

/** @param {Map<number, Set<string>>} observed @returns {Record<string, any>} */
function buildFormCoverage(observed) {
  const forms = ROP5_FORM_MAP.map((row) => {
    const groups = [...(observed.get(row.formId) ?? [])].sort();
    return { formId: row.formId, base: row.base, verdict: row.verdict, groups,
      probe: groups.some((name) => !name.startsWith('playthrough-')),
      playthrough: groups.some((name) => name.startsWith('playthrough-')) };
  });
  /** @param {(f: typeof forms[number]) => boolean} keep @returns {number[]} */
  const ids = (keep) => forms.filter(keep).map((form) => form.formId);
  return { forms, seen: ids((f) => f.groups.length > 0), unobserved: ids((f) => f.groups.length === 0),
    seenProbe: ids((f) => f.probe), seenPlaythrough: ids((f) => f.playthrough) };
}

/** @param {string} file @param {any} value @returns {void} */
function writeJson(file, value) { fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8'); }

/** @param {string[]} argv @returns {Promise<number>} */
async function main(argv) {
  /** @type {ReviewArgs} */
  let opts;
  try { opts = parseReviewArgs(argv); } catch (error) {
    process.stderr.write(`${errMsg(error)}\n\n${HELP}\n`);
    return 2;
  }
  if (opts.help) { process.stdout.write(`${HELP}\n`); return 0; }
  const outDir = path.resolve(opts.outDir);
  const nativeDir = opts.nativeDir ? path.resolve(opts.nativeDir) : path.join(outDir, 'native');
  /** @type {string[]} */
  const failures = [];
  try {
    prepareOutDir(outDir);
    if (opts.nativeDir && !fs.statSync(nativeDir).isDirectory()) throw new Error(`--native-dir '${opts.nativeDir}' is not a directory`);
  } catch (error) { process.stderr.write(`rop5_review: ${errMsg(error)}\n`); return 2; }
  if (!opts.nativeDir) {
    runNode('scripts/run-python.mjs', ['tools/diff-harness/pack5_ui_oracle.py',
      '--number-blits', '--all', '--out-dir', nativeDir], 'native oracle (--number-blits static)', failures);
    runNode('scripts/run-python.mjs', ['tools/diff-harness/pack5_ui_oracle.py',
      '--number-blits', '--all-events', '--out-dir', nativeDir], 'native oracle (--number-blits events)', failures);
  }
  const digitsPath = path.join(outDir, 'digits.json');
  runNode('tools/diff-harness/rop5_digit_audit.mjs', ['--native-dir', nativeDir, '--out', digitsPath], 'digit audit', failures);
  const digits = digitTotals(readJson(digitsPath, 'digit audit report', failures), 'static digit', failures);
  const eventDigitsPath = path.join(outDir, 'event-digits.json');
  runNode('tools/diff-harness/rop5_digit_audit.mjs', ['--events', '--native-dir', nativeDir, '--out', eventDigitsPath], 'event digit audit', failures);
  const eventDigits = digitTotals(readJson(eventDigitsPath, 'event digit audit report', failures), 'event digit', failures);
  const groups = buildGroups(opts.playthrough);
  const groupOutcome = await runGroups(groups, outDir);
  failures.push(...groupOutcome.failures);
  const groupResults = groupOutcome.results;
  const { snapshots, observed } = collectSnapshots(groups, outDir, failures);
  /** @type {any} */
  let inventory = null;
  if (snapshots.length > 0) {
    try { inventory = buildRoP5FormInventory({ forms: loadRoP5GameuiForms(), snapshots }); } catch (error) {
      failures.push(`form inventory failed: ${errMsg(error)}`);
    }
  } else failures.push('form inventory skipped: no snapshots collected');
  if (inventory) {
    writeJson(path.join(outDir, 'inventory.json'), inventory);
    if (inventory.counts.unknownRegCount > 0) failures.push(`inventory unknownRegCount=${inventory.counts.unknownRegCount}`);
    if (inventory.counts.unknownFormCount > 0) failures.push(`inventory unknownFormCount=${inventory.counts.unknownFormCount}`);
  }
  const formCoverage = buildFormCoverage(observed);
  writeJson(path.join(outDir, 'summary.json'), {
    format: 'rop5-review-v1', generatedAt: new Date().toISOString(), playthrough: opts.playthrough,
    native: { source: opts.nativeDir ? 'supplied' : 'generated', dir: path.basename(nativeDir) },
    digits, eventDigits, groups: groupResults,
    inventory: inventory?.counts ?? null, formCoverage, failures, ok: failures.length === 0,
  });
  for (const failure of failures) process.stderr.write(`rop5_review: FAIL ${failure}\n`);
  const verdict = failures.length ? 'FAIL' : 'PASS';
  process.stdout.write(`rop5_review: ${verdict} observed=${formCoverage.seen.length}/${formCoverage.forms.length} unobserved=${formCoverage.unobserved.length} [${formCoverage.unobserved.join(',')}] failures=${failures.length} -> ${path.join(outDir, 'summary.json')}\n`);
  return failures.length ? 1 : 0;
}

const isMain = (() => {
  try { return Boolean(process.argv[1]) && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href; }
  catch { return false; }
})();

if (isMain) main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (error) => {
  process.stderr.write(`rop5_review: ${errMsg(error)}\n`);
  process.exitCode = 2;
});
