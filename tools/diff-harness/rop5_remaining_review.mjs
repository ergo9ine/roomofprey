#!/usr/bin/env node
// @ts-check
/** Pack 5 remaining-forms inspection: native capture + fresh-boot web probes + compare.
 * Usage: node tools/diff-harness/rop5_remaining_review.mjs --summary <file> --out-dir <new-or-empty>
 * Exit: 0 verified, 1 capture/probe/compare failure, 2 bad args/preconditions. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { ROP5_FORM_MAP } from '../../src/packs/rop5/ui/form-map.js';
import { COUNT_KEYS, SETTLED_COUNT_KEYS, compareRemainingForm, compareStartup, selectRemainingForms, traceTicksFor } from './rop5_remaining_diff.mjs';
import { probeRoP5Layout } from './rop5_layout_probe.mjs';
import { configureStartupPreview } from './rop5_offline_startup.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HELP = 'Usage: node tools/diff-harness/rop5_remaining_review.mjs --summary <previous summary.json> --out-dir <new-or-empty-dir> [--all-layouts] [--help]';
const STARTUP_KEYS = ['frames', 'drawOps', 'matchedOps', 'hitSamples', 'controlHits', 'formFallbacks', 'controls'];
/** @typedef {{ summaryPath: string, outDir: string, allLayouts: boolean, help: boolean }} RemainingArgs */
/** @param {unknown} error @returns {string} */
const errMsg = (error) => (error instanceof Error ? error.message : String(error));
/** @param {any} value @returns {boolean} */
const isRecord = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** @param {string[]} argv @returns {RemainingArgs} */
export function parseRemainingReviewArgs(argv) {
  const { values } = parseArgs({ args: argv, allowPositionals: false, strict: true, options: {
    summary: { type: 'string' }, 'out-dir': { type: 'string' },
    'all-layouts': { type: 'boolean', default: false }, help: { type: 'boolean', short: 'h', default: false },
  } });
  if (values.help) return { summaryPath: '', outDir: '', allLayouts: false, help: true };
  if (!values.summary) throw new Error('--summary is required (see --help)');
  if (!values['out-dir']) throw new Error('--out-dir is required (see --help)');
  return { summaryPath: values.summary, outDir: values['out-dir'], allLayouts: Boolean(values['all-layouts']), help: false };
}

/** @param {string} outDir @returns {void} */
export function prepareOutDir(outDir) {
  if (!fs.existsSync(outDir)) { fs.mkdirSync(outDir, { recursive: true }); return; }
  if (!fs.statSync(outDir).isDirectory()) throw new Error(`--out-dir '${outDir}' is not a directory`);
  if (fs.readdirSync(outDir).length > 0) throw new Error(`--out-dir '${outDir}' must be new or empty (stale results rejected)`);
}

/**
 * Layout targets for this run. Always validates/selects the remaining
 * entries first. With `allLayouts`, expands to all 76 form-map entries in
 * formId order: remaining entries keep their identity (and drivers),
 * previously observed entries are cloned with `driver: null` so generic
 * inspection never calls their known gameplay drivers. No mutation.
 * @param {any} previous previous summary object
 * @param {boolean} [allLayouts]
 * @returns {any[]} selected form-map entries in formId order
 */
export function selectLayoutTargets(previous, allLayouts = false) {
  const remaining = selectRemainingForms(previous, ROP5_FORM_MAP);
  if (!allLayouts) return remaining;
  const remainingIds = new Set(remaining.map((entry) => entry.formId));
  return [...ROP5_FORM_MAP]
    .sort((a, b) => a.formId - b.formId)
    .map((entry) => (remainingIds.has(entry.formId) ? entry : { ...entry, driver: null }));
}

/** Minimal native gate: formats, 76 ordered source ids, ordered scope, layout/hits/frames present.
 * @param {any} data @param {any[]} entries @returns {any} */
export function validateNativeCapture(data, entries) {
  /** @param {string} message @returns {never} */
  const fail = (message) => { throw new TypeError(`validateNativeCapture: ${message}`); };
  if (!isRecord(data) || data.format !== 'rop5-remaining-native-v1') fail('format must be "rop5-remaining-native-v1"');
  if (!isRecord(data.source) || data.source.format !== 'rop5-form-source-v1') fail('source format must be "rop5-form-source-v1"');
  if (!Array.isArray(data.source.forms) || data.source.forms.length !== 76) fail('source forms must cover all 76 form ids');
  data.source.forms.forEach((/** @type {any} */ form, i) => { if (!isRecord(form) || form.formId !== i + 1) fail(`source forms[${i}].formId must be ${i + 1} (duplicate/missing/reordered)`); });
  if (!Array.isArray(entries) || !Array.isArray(data.forms) || data.forms.length !== entries.length) fail('forms scope must match the selected targets exactly, in order');
  entries.forEach((/** @type {any} */ entry, i) => {
    const form = data.forms[i];
    if (!isRecord(form) || form.formId !== entry?.formId) fail(`forms[${i}] expected selected form ${String(entry?.formId)} in order`);
    for (const key of ['layout', 'hits', 'frames']) if (!Array.isArray(form[key])) fail(`native form ${entry.formId} missing ${key} array`);
  });
  return data;
}

function writeJson(file, value) { fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8'); }

/** @param {string} file @param {string} label @param {string[]} failures @returns {any} */
function readJsonFile(file, label, failures) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (error) {
    failures.push(`cannot read ${label} '${file}': ${errMsg(error)}`);
    return null;
  }
}

/** Write targets, run the native capture, read and minimally validate it.
 * @param {any[]} entries @param {string} outDir @param {string[]} failures @returns {Promise<{ data: any, sourceForms: number }>} */
async function loadNative(entries, outDir, failures) {
  const targetsPath = path.join(outDir, 'targets.json');
  const nativePath = path.join(outDir, 'native.json');
  writeJson(targetsPath, entries);
  const runFailures = await new Promise((resolve) => {
    const child = spawn(process.execPath,
      [path.join(ROOT, 'scripts/run-python.mjs'), 'tools/diff-harness/pack5_remaining_native.py',
        '--targets', targetsPath, '--out', nativePath], { cwd: ROOT, stdio: 'inherit', windowsHide: true });
    child.on('error', (error) => resolve([`native capture failed to start: ${error.message}`]));
    child.on('close', (code) => resolve(code === 0 ? [] : [`native capture exited ${code ?? 'without a status'}`]));
  });
  if (runFailures.length > 0) { failures.push(...runFailures); return { data: null, sourceForms: 0 }; }
  const data = readJsonFile(nativePath, 'native capture', failures);
  if (!data) return { data: null, sourceForms: 0 };
  const sourceForms = Array.isArray(data.source?.forms) ? data.source.forms.length : 0;
  try { return { data: validateNativeCapture(data, entries), sourceForms }; } catch (error) {
    failures.push(`invalid native capture: ${errMsg(error)}`);
    return { data: null, sourceForms };
  }
}

/** Native settled hit coordinates to resample at tick 45; null only for form 30.
 * @param {any} settled @param {number} formId @param {string} label @returns {Array<[number, number]> | null} */
function settledPointsFor(settled, formId, label) {
  if (formId === 30) {
    if (settled !== null) throw new Error(`${label} settled must be null for form 30`);
    return null;
  }
  if (!isRecord(settled)) throw new Error(`${label} settled must be an object {tick:45, layout, hits}`);
  if (settled.tick !== 45) throw new Error(`${label} settled.tick must be 45, got ${JSON.stringify(settled.tick) ?? String(settled.tick)}`);
  if (!Array.isArray(settled.layout)) throw new Error(`${label} settled.layout must be an array`);
  if (!Array.isArray(settled.hits) || settled.hits.length === 0) throw new Error(`${label} settled.hits must be a nonempty array`);
  return settled.hits.map((/** @type {any} */ hit, i) => {
    if (!isRecord(hit) || !Number.isInteger(hit.x) || !Number.isInteger(hit.y))
      throw new Error(`${label} settled.hits[${i}] must have integer x/y`);
    return [hit.x, hit.y];
  });
}

/** Sequential fresh-boot web probes; points are the native hit samples. @param {any[]} entries @param {any[]} nativeForms @param {string[]} failures @returns {Promise<any[]>} */
async function probeForms(entries, nativeForms, failures) {
  const webForms = [];
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    try {
      const points = nativeForms[i].hits.map((/** @type {any} */ hit) => [hit.x, hit.y]);
      const settledPoints = settledPointsFor(nativeForms[i].settled, entry.formId, `form ${entry.formId}`);
      webForms.push(await probeRoP5Layout(entry.formId, traceTicksFor(entry.formId), points, null, settledPoints));
    } catch (error) {
      failures.push(`web probe form ${entry.formId}: ${errMsg(error)}`);
    }
  }
  return webForms;
}

/** Fresh startup probes for driver entries only, at the driver inspection hit points.
 * @param {any[]} entries @param {any[]} nativeForms @param {string[]} failures @returns {Promise<Map<number, any>>} */
async function probeStartupForms(entries, nativeForms, failures) {
  /** @type {Map<number, any>} */
  const startups = new Map();
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    const driver = nativeForms[i].driver;
    if (!driver) continue;
    const inspectionHits = driver.inspection?.hits;
    if (!Array.isArray(inspectionHits)) {
      failures.push(`form ${entry.formId} startup inspection: missing driver inspection hits`);
      continue;
    }
    try {
      const settledPoints = settledPointsFor(driver.settled, entry.formId, `form ${entry.formId} driver`);
      const startup = await probeRoP5Layout(entry.formId, traceTicksFor(entry.formId),
        inspectionHits.map((/** @type {any} */ { x, y }) => [x, y]), configureStartupPreview, settledPoints);
      startups.set(entry.formId, startup);
    } catch (error) {
      failures.push(`form ${entry.formId} startup inspection probe: ${errMsg(error)}`);
    }
  }
  return startups;
}

/** @param {any[]} entries @param {any} nativeData @param {any[]} webForms @param {string[]} failures @param {Map<number, any>} startups @returns {any[]} */
function compareForms(entries, nativeData, webForms, failures, startups) {
  const sourceById = new Map(nativeData.source.forms.map((/** @type {any} */ f) => [f.formId, f]));
  const nativeById = new Map(nativeData.forms.map((/** @type {any} */ f) => [f.formId, f]));
  const webById = new Map(webForms.map((f) => [f.formId, f]));
  const results = [];
  for (const entry of entries) {
    const webForm = webById.get(entry.formId);
    if (!webForm) continue; // probe failure already recorded
    /** @type {any} */
    let result;
    try {
      result = compareRemainingForm(entry, sourceById.get(entry.formId), nativeById.get(entry.formId), webForm);
    } catch (error) {
      failures.push(`compare form ${entry.formId}: ${errMsg(error)}`);
      continue;
    }
    const nativeForm = nativeById.get(entry.formId);
    result.startup = null;
    if (nativeForm.driver) {
      const webStartup = startups.get(entry.formId);
      if (webStartup) {
        try {
          result.startup = compareStartup(nativeForm.driver, webStartup);
        } catch (error) {
          failures.push(`form ${entry.formId} startup inspection: ${errMsg(error)}`);
        }
      } // missing startup probe already recorded by probeStartupForms
    }
    results.push(result);
  }
  return results;
}

/** @param {string[]} argv @returns {Promise<number>} */
async function main(argv) {
  let opts;
  try { opts = parseRemainingReviewArgs(argv); } catch (error) {
    process.stderr.write(`${errMsg(error)}\n\n${HELP}\n`);
    return 2;
  }
  if (opts.help) { process.stdout.write(`${HELP}\n`); return 0; }
  const outDir = path.resolve(opts.outDir);
  try { prepareOutDir(outDir); } catch (error) {
    process.stderr.write(`rop5_remaining_review: ${errMsg(error)}\n`);
    return 2;
  }
  /** @type {string[]} */ const failures = [];
  /** @type {any[]} */ let entries = [], forms = [];
  /** @type {any} */ let nativeData = null;
  let previouslyObserved = 0, sourceForms = 0, driverForms = 0, driverFormsWithDraw = 0, layoutFormsWithDraw = 0;
  try {
    const previous = readJsonFile(path.resolve(opts.summaryPath), 'previous summary', failures);
    if (isRecord(previous)) {
      try { entries = selectLayoutTargets(previous, opts.allLayouts); } catch (error) {
        failures.push(`cannot select remaining forms: ${errMsg(error)}`);
      }
      const seen = previous.formCoverage?.seen;
      const unobserved = previous.formCoverage?.unobserved;
      previouslyObserved = Array.isArray(seen) ? seen.length
        : Array.isArray(unobserved) ? ROP5_FORM_MAP.length - unobserved.length : 0;
    } else if (previous !== null || failures.length === 0) failures.push('previous summary must be a JSON object');
    if (previous && failures.length === 0) {
      ({ data: nativeData, sourceForms } = await loadNative(entries, outDir, failures));
      if (nativeData) {
        for (const form of nativeData.forms) {
          if (form.frames.some((/** @type {any} */ f) => f.ops?.length > 0)) layoutFormsWithDraw += 1;
          if (form.driver) driverForms += 1;
          if (form.driver?.frames?.some((/** @type {any} */ f) => f.ops?.length > 0)) driverFormsWithDraw += 1;
        }
        const webForms = await probeForms(entries, nativeData.forms, failures);
        const startups = await probeStartupForms(entries, nativeData.forms, failures);
        writeJson(path.join(outDir, 'web.json'), {
          format: 'rop5-remaining-web-v1',
          forms: webForms.map((f) => ({ ...f, startup: startups.get(f.formId) ?? null })),
        });
        forms = compareForms(entries, nativeData, webForms, failures, startups);
      }
    }
  } catch (error) {
    failures.push(`remaining review failed: ${errMsg(error)}`);
  }
  const totals = Object.fromEntries(COUNT_KEYS.map((key) => [key, 0]));
  const settledTotals = Object.fromEntries(SETTLED_COUNT_KEYS.map((key) => [key, 0]));
  const startupTotals = Object.fromEntries(STARTUP_KEYS.map((key) => [key, 0]));
  const startupSettledTotals = Object.fromEntries(SETTLED_COUNT_KEYS.map((key) => [key, 0]));
  for (const form of forms) {
    for (const key of COUNT_KEYS) totals[key] += form[key];
    if (form.settled) for (const key of SETTLED_COUNT_KEYS) settledTotals[key] += form.settled[key];
    if (form.startup) {
      for (const key of STARTUP_KEYS) startupTotals[key] += form.startup[key];
      if (form.startup.settled)
        for (const key of SETTLED_COUNT_KEYS) startupSettledTotals[key] += form.startup.settled[key];
    }
  }
  const startupForms = forms.filter((f) => f.startup).length;
  const startupOkForms = forms.filter((f) => f.startup?.ok).length;
  const summaryFailures = [
    ...failures,
    ...forms.flatMap((f) => f.failures.map((m) => `form ${f.formId} generic inspection: ${m}`)),
    ...forms.flatMap((f) => (f.startup ? f.startup.failures.map((m) => `form ${f.formId} startup inspection: ${m}`) : [])),
  ];
  const summary = {
    format: 'rop5-remaining-review-v1',
    ok: summaryFailures.length === 0 && entries.length > 0 && forms.length === entries.length
      && forms.every((f) => f.ok && (!f.startup || f.startup.ok)),
    failures: summaryFailures,
    previouslyObserved,
    sourceForms,
    scope: opts.allLayouts ? 'all-layouts' : 'remaining',
    forms,
    totals,
    settledTotals,
    driverForms,
    driverFormsWithDraw,
    layoutFormsWithDraw,
    startupTotals,
    startupSettledTotals,
    startupForms,
    startupOkForms,
    source: nativeData?.source && 'sprites' in nativeData.source ? { sprites: nativeData.source.sprites } : undefined,
    limits: ['Isolated layout and startup probes run in the Node live-boot harness (generic fresh-boot opens and offline ShowForm previews), not normal gameplay observations; previouslyObserved is carried from the previous summary only.',
      'Optional Chromium visual/PNG capture is a separate stage not run by this CLI; these Node probe results are not game-service access or service parity, and table values are drawn as text only without network access.',
      'Tick-45 settled layout/hits are compared separately from the initial pre-draw state (settledTotals/startupSettledTotals); form 30 remains tick 0 only with settled=null.',
      opts.allLayouts
        ? 'All-layouts scope: all 76 forms receive fresh generic layout inspection in isolation; previously observed forms are cloned with driver:null, so their actual gameplay/ShowForm path is never called here.'
        : 'Remaining scope: only previously unobserved forms are freshly inspected; previously observed forms are excluded rather than re-inspected here.'],
  };
  try { writeJson(path.join(outDir, 'summary.json'), summary); } catch (error) {
    process.stderr.write(`rop5_remaining_review: cannot write summary.json: ${errMsg(error)}\n`);
    return 2;
  }
  for (const failure of summaryFailures) process.stderr.write(`rop5_remaining_review: FAIL ${failure}\n`);
  process.stdout.write(`rop5_remaining_review: ${summary.ok ? 'PASS' : 'FAIL'} forms=${forms.length}/${entries.length} startup=${startupOkForms}/${startupForms} failures=${summaryFailures.length} -> ${path.join(outDir, 'summary.json')}\n`);
  return summary.ok ? 0 : 1;
}

const isMain = (() => {
  try { return Boolean(process.argv[1]) && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href; }
  catch { return false; }
})();

if (isMain) main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (error) => {
  process.stderr.write(`rop5_remaining_review: ${errMsg(error)}\n`);
  process.exitCode = 2;
});
