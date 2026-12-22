#!/usr/bin/env node
// @ts-check
/**
 * Pack 6 one-command run review launcher.
 * The source check runs first and then independent lanes run under a
 * bounded child process pool. Each lane writes its own log under
 * logs in the output directory. A failed lane never stops later
 * independent lanes and the final review step always runs last.
 * At most two browser lanes run at once even when the jobs limit is higher.
 * Usage is node tools/diff-harness/rop6_run_review.mjs --out-dir <new-or-empty-dir> [--apk <path>] [--jobs <1-8>] [--with-diagnostics] [--with-interactions]
 * Exit codes are 0 for pass and 1 for any failed or skipped step and 2 for bad args or preconditions.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { CANONICAL_SCENARIOS, EVENT_SCENARIO_NAMES } from './rop6_ui_diff.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HELP = [
  'Pack 6 one-command run review',
  'Usage node tools/diff-harness/rop6_run_review.mjs --out-dir <new-or-empty-dir> [--apk <path>] [--jobs <1-8>] [--with-diagnostics] [--with-interactions]',
  '  --out-dir <dir>  New or empty output directory (required, stale results are rejected)',
  '  --apk <path>     Local APK forwarded only to pack6_form_source.py',
  '  --jobs <n>       Maximum concurrent child processes (default 3, maximum 8)',
  '  --with-diagnostics  Add an early popup review plus episode and menu and cashshop reviews after visual parity and pass --with-diagnostics to the final review to verify and display extended evidence',
  '  --with-interactions  Add the nine independent interaction reviews for scratch and mono and typing and tutorial and cashhelp and passdecode and overlay and smallgoal and entry',
  '  --help, -h       Show this help',
  'The source check runs first and then lanes for references and forms and traces and diffs and paint and audit and visual parity run with their dependencies',
  'At most two browser lanes run at the same time among form-paint and form-replay and ui-audit and visual-parity',
  'With diagnostics the four added steps write popup/popup.json and episode/episode.json and menus/menus.json and cashshop/cashshop.json distinct from the standard summary.json',
  'With interactions the nine added steps each write interactions/<name>/<name>.json including interactions/entry/entry.json and stay independent of diagnostics',
  'Diagnostic browser SSIM is not graded and any diagnostic lane failure still fails this launcher',
  'The final rop6_review.mjs step runs after the lanes settle and writes report.html and summary.json',
  'A prebuilt dist directory is required and this launcher never triggers a rebuild',
  'Exit is nonzero when any step fails or is skipped or misses a required output',
].join('\n');

/** @typedef {{ outDir: string, apk: string | null, jobs: number, help: boolean, withDiagnostics: boolean, withInteractions: boolean }} RunReviewArgs */
/** @typedef {{ id: string, deps: string[], command: string, args: string[], files: string[], dirs: string[] }} Step */
/** @typedef {{ id: string, ok: boolean, failures: string[], code: number | null, signal: string | null }} StepResult */

/** @param {unknown} error @returns {string} */
const errMsg = (error) => (error instanceof Error ? error.message : String(error));

/**
 * Parse launcher arguments with jobs bounded to the range 1 through 8.
 * @param {string[]} argv @returns {RunReviewArgs}
 */
export function parseRunReviewArgs(argv) {
  const { values } = parseArgs({ args: argv, allowPositionals: false, strict: true, options: {
    'out-dir': { type: 'string' }, apk: { type: 'string' }, jobs: { type: 'string' },
    'with-diagnostics': { type: 'boolean', default: false },
    'with-interactions': { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  } });
  if (values.help) return { outDir: '', apk: null, jobs: 3, help: true, withDiagnostics: false, withInteractions: false };
  if (!values['out-dir']) throw new Error('--out-dir is required (see --help)');
  if (values.apk !== undefined && values.apk.length === 0) throw new Error('--apk requires a non-empty path');
  /** @type {number} */
  let jobs = 3;
  if (values.jobs !== undefined) {
    if (!/^\d+$/.test(values.jobs)) throw new Error('--jobs must be an integer in 1..8');
    jobs = Number(values.jobs);
    if (!Number.isInteger(jobs) || jobs < 1 || jobs > 8) throw new Error('--jobs must be an integer in 1..8');
  }
  return { outDir: values['out-dir'], apk: values.apk ?? null, jobs, help: false, withDiagnostics: values['with-diagnostics'], withInteractions: values['with-interactions'] };
}

/**
 * Create the output directory when absent and reject a non-empty one.
 * @param {string} outDir @returns {void}
 */
export function prepareOutDir(outDir) {
  if (!fs.existsSync(outDir)) { fs.mkdirSync(outDir, { recursive: true }); return; }
  if (!fs.statSync(outDir).isDirectory()) throw new Error(`--out-dir '${outDir}' is not a directory`);
  if (fs.readdirSync(outDir).length > 0) throw new Error(`--out-dir '${outDir}' must be new or empty (stale results rejected)`);
}

/**
 * @param {string} script @param {string[]} args
 * @returns {{ command: string, args: string[] }}
 */
const nodeCmd = (script, args) => ({
  command: process.execPath,
  args: [path.join(ROOT, script), ...args],
});

/**
 * Python steps always go through scripts/run-python.mjs so the
 * ROOMOFPREY_PYTHON override and the interpreter probes stay in one place.
 * @param {string} script @param {string[]} args
 * @returns {{ command: string, args: string[] }}
 */
const pyCmd = (script, args) => nodeCmd('scripts/run-python.mjs', [`tools/diff-harness/${script}`, ...args]);

/**
 * @param {string} id @param {string[]} deps @param {{ command: string, args: string[] }} cmd
 * @param {string[]} [files] @param {string[]} [dirs] @returns {Step}
 */
const step = (id, deps, cmd, files = [], dirs = []) => ({
  id, deps, command: cmd.command, args: cmd.args, files, dirs,
});

/**
 * Build the source step and the lane steps plus the final review step.
 * Paths are absolute and arguments stay separate array entries so no step
 * ever runs through a shell.
 * @param {string} outDir @param {string | null} apkPath @param {boolean} [withDiagnostics]
 * @param {boolean} [withInteractions]
 * @returns {{ source: Step, laneSteps: Step[], review: Step }}
 */
export function buildSteps(outDir, apkPath, withDiagnostics = false, withInteractions = false) {
  /** @param {...string} parts @returns {string} */
  const at = (...parts) => path.join(outDir, ...parts);
  /** @param {string} dirName @param {readonly string[]} names @returns {string[]} */
  const scenarioFiles = (dirName, names) => names.map((name) => at(dirName, `${name}.json`));
  const sourceArgs = ['--out', at('source.json')];
  if (apkPath) sourceArgs.push('--apk', apkPath);
  const source = step('source', [], pyCmd('pack6_form_source.py', sourceArgs), [at('source.json')]);
  /** @type {string[]} */
  const visualFiles = [at('visual', 'report.json')];
  if (withDiagnostics) {
    visualFiles.push(
      at('visual', 'episode_menu_default.tick45.png'),
      at('visual', 'episode_menu_default.tick45.json'),
      at('visual', 'cashshop_default.dismissed.png'),
      at('visual', 'mainmenu_rest.dismissed.png'),
      at('visual', 'collection_main.dismissed.png'),
    );
  }
  /** @type {Step[]} */
  const popupSteps = withDiagnostics ? [step('popup-review', [], pyCmd('pack6_popup_review.py',
    ['--out-dir', at('popup')]), [
      at('popup', 'popup.json'),
      ...['ok', 'yn', 'bronze', 'silver', 'gold', 'points', 'cap', 'negative']
        .flatMap((id) => [at('popup', `${id}.native.png`), at('popup', `${id}.web.png`)]),
    ])] : [];
  /** @type {Step[]} */
  const laneSteps = [
    ...popupSteps,
    step('reference-theater', [], pyCmd('pack6_form_reference.py',
      ['--variant', 'theater', '--out', at('reference-theater.json')]), [at('reference-theater.json')]),
    step('forms-theater', ['reference-theater'], nodeCmd('tools/diff-harness/rop6_form_audit.mjs',
      ['--reference', at('reference-theater.json'), '--out', at('forms-theater.json')]), [at('forms-theater.json')]),
    step('reference-original', [], pyCmd('pack6_form_reference.py',
      ['--variant', 'original', '--out', at('reference-original.json')]), [at('reference-original.json')]),
    step('forms-original', ['reference-original'], nodeCmd('tools/diff-harness/rop6_form_audit.mjs',
      ['--reference', at('reference-original.json'), '--out', at('forms-original.json')]), [at('forms-original.json')]),
    step('native-all', [], pyCmd('pack6_ui_oracle.py',
      ['--all', '--out-dir', at('native')]), scenarioFiles('native', CANONICAL_SCENARIOS)),
    step('native-events', [], pyCmd('pack6_ui_oracle.py',
      ['--all-events', '--out-dir', at('native')]), scenarioFiles('native', EVENT_SCENARIO_NAMES)),
    step('web-all', [], nodeCmd('tools/diff-harness/rop6_web_trace.mjs',
      ['--all', '--out-dir', at('web')]), scenarioFiles('web', CANONICAL_SCENARIOS)),
    step('web-events', [], nodeCmd('tools/diff-harness/rop6_web_trace.mjs',
      ['--all-events', '--out-dir', at('web')]), scenarioFiles('web', EVENT_SCENARIO_NAMES)),
    step('diff-static', ['native-all', 'web-all'], nodeCmd('tools/diff-harness/rop6_ui_diff.mjs',
      ['--strict', '--all', '--native-dir', at('native'), '--web-dir', at('web'), '--out', at('static.json')]),
      [at('static.json')]),
    step('diff-events', ['native-events', 'web-events'], nodeCmd('tools/diff-harness/rop6_ui_diff.mjs',
      ['--strict', '--all-events', '--native-dir', at('native'), '--web-dir', at('web'), '--out', at('events.json')]),
      [at('events.json')]),
    step('trace-review', ['native-all', 'native-events', 'web-all', 'web-events'], pyCmd('pack6_trace_review.py',
      ['--dir', outDir]), [at('trace-images.json')], [at('trace-images')]),
    step('form-paint', [], nodeCmd('tests/headless/rop6-form-paint.mjs',
      ['--dir', outDir]), [at('isolated/web.json')]),
    step('form-images', ['form-paint', 'reference-theater'], pyCmd('pack6_form_images.py',
      ['--dir', outDir, '--reference', at('reference-theater.json')]), [at('isolated/images.json')]),
    step('form-replay', ['form-paint', 'reference-theater', 'reference-original'], pyCmd('pack6_form_replay.py',
      ['--dir', outDir]), [at('isolated/replay.json')]),
    step('ui-audit', [], nodeCmd('tests/headless/rop6-ui-audit.mjs',
      ['--out-dir', at('live')]), [at('live/live.json')]),
    step('visual-parity', [], nodeCmd('tests/headless/rop6-visual-parity.mjs',
      ['--all-screens', '--report-only', '--out-dir', at('visual')]), visualFiles),
  ];
  if (withDiagnostics) {
    /** @type {string[]} */
    const menuFiles = [
      at('menus', 'menus.json'),
      ...['collection_main', 'summary_default', 'mainmenu_rest', 'title_idle', 'options_default']
        .map((name) => at('menus', `${name}.native.png`)),
    ];
    laneSteps.push(
      step('episode-review', ['visual-parity'], pyCmd('pack6_episode_review.py',
        ['--web', at('visual', 'episode_menu_default.web.png'),
          '--aligned-web', at('visual', 'episode_menu_default.tick45.png'),
          '--out-dir', at('episode')]),
        [at('episode', 'episode.json'), at('episode', 'native.png'),
          at('episode', 'shared.png'), at('episode', 'diff.png')]),
      step('menu-review', ['visual-parity'], pyCmd('pack6_menu_review.py',
        ['--visual-dir', at('visual'), '--out-dir', at('menus')]), menuFiles),
      step('cashshop-review', ['visual-parity'], pyCmd('pack6_cashshop_review.py',
        ['--web', at('visual', 'cashshop_default.dismissed.png'),
          '--shop-web', at('visual', 'shop_default.web.png'), '--out-dir', at('cashshop')]),
        [at('cashshop', 'cashshop.json'), at('cashshop', 'original.native.png'),
          at('cashshop', 'theater.native.png'), at('cashshop', 'shared.png'),
          at('cashshop', 'shop.theater.native.png'), at('cashshop', 'shop.original.native.png')]),
    );
  }
  if (withInteractions) {
    const names = ['scratch', 'mono', 'typing', 'tutorial', 'cashhelp', 'passdecode', 'overlay', 'smallgoal', 'entry'];
    for (const name of names) {
      laneSteps.push(step(`${name}-review`, [], pyCmd(`pack6_${name}_review.py`,
        ['--out-dir', at('interactions', name)]), [at('interactions', name, `${name}.json`)]));
    }
  }
  /** @type {string[]} */
  const reviewArgs = ['--dir', outDir];
  if (withDiagnostics) reviewArgs.push('--with-diagnostics');
  const review = step('review', [], nodeCmd('tools/diff-harness/rop6_review.mjs',
    reviewArgs), [at('report.html'), at('summary.json')]);
  return { source, laneSteps, review };
}

/** @param {string} file @returns {string} */
const displayPath = (file) => path.relative(ROOT, file) || file;

/** @param {string} dir @returns {boolean} */
function dirHasFile(dir) {
  try {
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return false;
    const stack = [dir];
    while (stack.length > 0) {
      const current = stack.pop();
      if (!current) break;
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        if (entry.isDirectory()) stack.push(path.join(current, entry.name));
        else if (entry.isFile()) return true;
      }
    }
  } catch { return false; }
  return false;
}

/** @param {Step} target @returns {string[]} */
function missingOutputs(target) {
  /** @type {string[]} */
  const failures = [];
  for (const file of target.files) {
    let present = false;
    try { present = fs.statSync(file).isFile() && fs.statSync(file).size > 0; } catch { present = false; }
    if (!present) failures.push(`${target.id} missing required output ${displayPath(file)}`);
  }
  for (const dir of target.dirs) {
    if (!dirHasFile(dir)) failures.push(`${target.id} missing required files in ${displayPath(dir)}`);
  }
  return failures;
}

/**
 * Run one step without a shell and capture stdout and stderr to its log.
 * A spawn error or a killing signal or a nonzero status or a missing
 * required output each fail the step.
 * @param {Step} target @param {string} logsDir @returns {Promise<StepResult>}
 */
async function runStep(target, logsDir) {
  /** @type {string[]} */
  const failures = [];
  /** @type {number | null} */
  let code = null;
  /** @type {string | null} */
  let signal = null;
  try {
    const stream = fs.createWriteStream(path.join(logsDir, `${target.id}.log`), { flags: 'w' });
    /** @type {string | null} */
    let logError = null;
    /** @type {ReturnType<typeof spawn> | null} */
    let activeChild = null;
    stream.on('error', (error) => {
      if (!logError) logError = errMsg(error);
      activeChild?.stdout?.unpipe(stream);
      activeChild?.stderr?.unpipe(stream);
      activeChild?.stdout?.resume();
      activeChild?.stderr?.resume();
    });
    const outcome = await new Promise((resolve) => {
      let settled = false;
      /** @param {{ code: number | null, signal: string | null, error: string | null }} value @returns {void} */
      const done = (value) => { if (!settled) { settled = true; resolve(value); } };
      /** @type {ReturnType<typeof spawn>} */
      let child;
      try {
        child = spawn(target.command, target.args, {
          cwd: ROOT, shell: false, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, env: process.env,
        });
      } catch (error) {
        done({ code: null, signal: null, error: errMsg(error) });
        return;
      }
      activeChild = child;
      child.stdout?.pipe(stream, { end: false });
      child.stderr?.pipe(stream, { end: false });
      child.on('error', (error) => done({ code: null, signal: null, error: errMsg(error) }));
      child.on('close', (closeCode, closeSignal) => done({ code: closeCode, signal: closeSignal, error: null }));
    });
    await new Promise((resolve) => {
      if (logError || stream.destroyed) { resolve(); return; }
      stream.once('finish', resolve);
      stream.once('error', resolve);
      stream.end();
    });
    code = outcome.code;
    signal = outcome.signal;
    if (logError) failures.push(`${target.id} log failed - ${logError}`);
    if (outcome.error) failures.push(`${target.id} failed to start - ${outcome.error}`);
    else if (outcome.signal) failures.push(`${target.id} terminated by signal ${outcome.signal}`);
    else if (outcome.code !== 0) failures.push(`${target.id} exited with status ${outcome.code ?? 'unknown'}`);
  } catch (error) {
    failures.push(`${target.id} failed to run - ${errMsg(error)}`);
  }
  failures.push(...missingOutputs(target));
  const result = { id: target.id, ok: failures.length === 0, failures, code, signal };
  process.stdout.write(`rop6_run_review ${target.id} ${result.ok ? 'PASS' : 'FAIL'} failures=${failures.length} log=logs/${target.id}.log\n`);
  return result;
}

/** @type {ReadonlySet<string>} */
const BROWSER_STEP_IDS = new Set(['form-paint', 'form-replay', 'ui-audit', 'visual-parity']);
const MAX_ACTIVE_BROWSER_STEPS = 2;

/**
 * Check whether a step may start under the browser concurrency cap.
 * Non-browser steps always have a slot while browser steps need fewer than two active browser steps.
 * @param {string} id @param {Iterable<string>} activeIds @returns {boolean}
 */
export function hasBrowserSlot(id, activeIds) {
  if (!BROWSER_STEP_IDS.has(id)) return true;
  /** @type {Set<string>} */
  const activeBrowserIds = new Set();
  for (const activeId of activeIds) {
    if (BROWSER_STEP_IDS.has(activeId)) activeBrowserIds.add(activeId);
  }
  return activeBrowserIds.size < MAX_ACTIVE_BROWSER_STEPS;
}

/**
 * Run lane steps as a dependency graph with at most jobs child processes
 * active at once. At most two browser lanes start at once while other
 * ready steps are still considered. A step whose dependency did not pass
 * is skipped and recorded while every other lane keeps its evidence.
 * @param {Step[]} steps @param {number} jobs @param {string} logsDir
 * @returns {Promise<Map<string, StepResult>>}
 */
async function runDag(steps, jobs, logsDir) {
  /** @type {Map<string, StepResult>} */
  const results = new Map();
  const pending = new Map(steps.map((target) => [target.id, target]));
  /** @type {Map<string, Promise<void>>} */
  const inFlight = new Map();
  while (pending.size > 0 || inFlight.size > 0) {
    let progressed = false;
    for (const target of [...pending.values()]) {
      const failedDep = target.deps.find((dep) => {
        const depResult = results.get(dep);
        return Boolean(depResult) && !(depResult?.ok);
      });
      if (failedDep) {
        pending.delete(target.id);
        progressed = true;
        const skipped = { id: target.id, ok: false, code: null, signal: null,
          failures: [`${target.id} skipped because ${failedDep} did not pass`] };
        results.set(target.id, skipped);
        process.stdout.write(`rop6_run_review ${target.id} FAIL failures=1 log=logs/${target.id}.log\n`);
      }
    }
    while (inFlight.size < jobs) {
      const next = [...pending.values()].find((target) =>
        target.deps.every((dep) => results.get(dep)?.ok === true)
        && hasBrowserSlot(target.id, inFlight.keys()));
      if (!next) break;
      pending.delete(next.id);
      progressed = true;
      const promise = runStep(next, logsDir).then((result) => { results.set(next.id, result); });
      inFlight.set(next.id, promise);
    }
    if (inFlight.size > 0) {
      await Promise.race(inFlight.values());
      for (const id of [...inFlight.keys()]) if (results.has(id)) inFlight.delete(id);
    } else if (!progressed && pending.size > 0) {
      for (const target of pending.values()) {
        results.set(target.id, { id: target.id, ok: false, code: null, signal: null,
          failures: [`${target.id} skipped because a dependency never passed`] });
        process.stdout.write(`rop6_run_review ${target.id} FAIL failures=1 log=logs/${target.id}.log\n`);
      }
      pending.clear();
    }
  }
  return results;
}

/** @param {string[]} argv @returns {Promise<number>} */
async function main(argv) {
  /** @type {RunReviewArgs} */
  let opts;
  try { opts = parseRunReviewArgs(argv); } catch (error) {
    process.stderr.write(`${errMsg(error)}\n\n${HELP}\n`);
    return 2;
  }
  if (opts.help) { process.stdout.write(`${HELP}\n`); return 0; }
  const outDir = path.resolve(opts.outDir);
  const apkPath = opts.apk ? path.resolve(opts.apk) : null;
  const distDir = path.join(ROOT, 'dist');
  try {
    if (outDir === ROOT || outDir === distDir) throw new Error(`--out-dir '${opts.outDir}' must not be the repo root or the dist directory`);
    if (!fs.existsSync(path.join(distDir, 'index.html'))) throw new Error('prebuilt dist/index.html is missing (build dist before running and this launcher never rebuilds)');
    if (apkPath && !fs.statSync(apkPath).isFile()) throw new Error(`--apk '${opts.apk}' is not a file`);
    prepareOutDir(outDir);
  } catch (error) {
    process.stderr.write(`rop6_run_review ${errMsg(error)}\n`);
    return 2;
  }
  const logsDir = path.join(outDir, 'logs');
  fs.mkdirSync(logsDir, { recursive: true });
  const { source, laneSteps, review } = buildSteps(outDir, apkPath, opts.withDiagnostics, opts.withInteractions);
  /** @type {Map<string, StepResult>} */
  const results = new Map();
  results.set(source.id, await runStep(source, logsDir));
  const laneResults = await runDag(laneSteps, opts.jobs, logsDir);
  for (const target of laneSteps) {
    const result = laneResults.get(target.id);
    if (result) results.set(target.id, result);
  }
  results.set(review.id, await runStep(review, logsDir));
  const ordered = [source, ...laneSteps, review];
  const failures = ordered.flatMap((target) => results.get(target.id)?.failures ?? [`${target.id} produced no result`]);
  const sourceResult = results.get(source.id);
  if (!sourceResult?.ok && !(sourceResult?.failures.length)) failures.push('source was not verified');
  const passed = ordered.filter((target) => results.get(target.id)?.ok === true).length;
  for (const failure of failures) process.stderr.write(`rop6_run_review FAIL ${failure}\n`);
  process.stdout.write(`rop6_run_review ${failures.length === 0 ? 'PASS' : 'FAIL'} steps=${passed}/${ordered.length} failures=${failures.length} out=${outDir}\n`);
  return failures.length === 0 ? 0 : 1;
}

const isMain = (() => {
  try { return Boolean(process.argv[1]) && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href; }
  catch { return false; }
})();

if (isMain) main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (error) => {
  process.stderr.write(`rop6_run_review ${errMsg(error)}\n`);
  process.exitCode = 2;
});
