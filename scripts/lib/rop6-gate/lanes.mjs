// Lane registry, planning and result evaluation (stages 2-4).
//
// Data lives in lanes.json (explicit unit suites and browser lanes) and
// module-filters.json (per-module filters for auto-discovered
// tests/headless/rop6-*-cases.mjs modules). Browser lanes run through
// scripts/qa-headless.mjs with QA_HEADLESS_CASES + --filter + --workers 1 and
// an explicit --out, so the report directory is known before the run and is
// then cross-checked against the `report:` line the runner prints.

import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';

// ---------------------------------------------------------------------------
// config
// ---------------------------------------------------------------------------

export function validateLaneConfig(cfg, filters) {
  const problems = [];
  if (!cfg || typeof cfg !== 'object') return ['lanes.json: not an object'];
  if (!cfg.unit || typeof cfg.unit.glob !== 'string') problems.push('lanes.json: unit.glob required');
  for (const k of ['named', 'probes']) {
    if (!cfg.unit || !Array.isArray(cfg.unit[k])) problems.push(`lanes.json: unit.${k} must be an array`);
  }
  for (const k of ['slowFirst', 'exclusive']) {
    if (cfg.unit && cfg.unit[k] !== undefined && !(Array.isArray(cfg.unit[k]) && cfg.unit[k].every((p) => typeof p === 'string'))) {
      problems.push(`lanes.json: unit.${k} must be an array of suite paths`);
    }
  }
  const ids = new Set();
  for (const section of ['browser', 'smoke']) {
    if (!Array.isArray(cfg[section])) {
      problems.push(`lanes.json: "${section}" must be an array`);
      continue;
    }
    cfg[section].forEach((l, i) => {
      const where = `${section}[${i}]${l && l.id ? ` (${l.id})` : ''}`;
      if (!l || typeof l.id !== 'string' || l.id === '') problems.push(`${where}: id required`);
      else if (ids.has(l.id)) problems.push(`${where}: duplicate lane id`);
      else ids.add(l.id);
      if (!l || typeof l.module !== 'string') problems.push(`${where}: module required`);
      if (!l || typeof l.filter !== 'string') problems.push(`${where}: filter required`);
      else {
        try {
          new RegExp(l.filter);
        } catch {
          problems.push(`${where}: filter is not a valid regex`);
        }
      }
    });
  }
  for (const l of [...(cfg.browser || []), ...(cfg.smoke || [])]) {
    for (const k of ['requires', 'requiresPass']) {
      if (l && l[k] !== undefined && !(Array.isArray(l[k]) && l[k].every((p) => typeof p === 'string'))) problems.push(`lanes.json: ${l.id}: ${k} must be an array of paths`);
    }
  }
  if (!cfg.discover || typeof cfg.discover.glob !== 'string') problems.push('lanes.json: discover.glob required');
  if (!filters || typeof filters !== 'object' || typeof filters.default !== 'string' || typeof filters.modules !== 'object') {
    problems.push('module-filters.json: { default: string, modules: { file: regex | { filter, partial, why } } } required');
  } else {
    for (const [file, entry] of Object.entries(filters.modules)) {
      const re = typeof entry === 'string' ? entry : entry && typeof entry === 'object' ? entry.filter : null;
      if (typeof re !== 'string') {
        problems.push(`module-filters.json: ${file}: a regex string or { filter, partial, why } is required`);
        continue;
      }
      try {
        new RegExp(re);
      } catch {
        problems.push(`module-filters.json: ${file}: not a valid regex`);
      }
      if (typeof entry === 'object' && entry.partial === true && (typeof entry.why !== 'string' || entry.why.trim() === '')) {
        problems.push(`module-filters.json: ${file}: a partial filter must say why`);
      }
    }
  }
  return problems;
}

export function loadLaneConfig(configDir) {
  const cfg = JSON.parse(readFileSync(join(configDir, 'lanes.json'), 'utf8'));
  const filters = JSON.parse(readFileSync(join(configDir, 'module-filters.json'), 'utf8'));
  const problems = validateLaneConfig(cfg, filters);
  if (problems.length > 0) throw new Error(problems.join('; '));
  return { ...cfg, moduleFilters: filters };
}

// `dir/prefix-*suffix` (one star, in the last path component) -> regex on the basename
export function globParts(glob) {
  const slash = glob.lastIndexOf('/');
  const dir = slash === -1 ? '.' : glob.slice(0, slash);
  const pattern = slash === -1 ? glob : glob.slice(slash + 1);
  const esc = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '(.+)');
  return { dir, re: new RegExp(`^${esc}$`) };
}

export function listGlob(root, glob) {
  const { dir, re } = globParts(glob);
  let names = [];
  try {
    names = readdirSync(join(root, dir));
  } catch {
    return [];
  }
  return names.filter((n) => re.test(n)).sort().map((n) => ({ path: `${dir}/${n}`, match: re.exec(n) }));
}

// -> [{ path, group }] : the glob set first, then named, then probes; each once.
export function unitSuites(root, cfg) {
  const out = [];
  const seen = new Set();
  const add = (path, group) => {
    if (seen.has(path)) return;
    seen.add(path);
    out.push({ path, group, exists: existsSync(join(root, path)) });
  };
  for (const f of listGlob(root, cfg.unit.glob)) add(f.path, 'rop6');
  for (const p of cfg.unit.named) add(p, 'named');
  for (const p of cfg.unit.probes) add(p, 'probe');
  return out;
}

// -> explicit browser lanes, then auto-discovered modules (minus explicit ones)
export function browserLanes(root, cfg) {
  const explicit = cfg.browser.map((l) => ({ ...l, stage: 'browser', source: 'registry' }));
  const taken = new Set(explicit.map((l) => l.module));
  const discovered = [];
  for (const f of listGlob(root, cfg.discover.glob)) {
    if (taken.has(f.path)) continue;
    const file = basename(f.path);
    const registered = Object.prototype.hasOwnProperty.call(cfg.moduleFilters.modules, file);
    const entry = registered ? cfg.moduleFilters.modules[file] : null;
    discovered.push({
      id: f.match[1],
      stage: 'browser',
      title: `${file} (auto-discovered)`,
      module: f.path,
      filter: registered ? (typeof entry === 'string' ? entry : entry.filter) : cfg.moduleFilters.default,
      partial: registered && typeof entry === 'object' && entry.partial === true,
      source: registered ? 'discovered+registry' : 'discovered+default-filter',
    });
  }
  return [...explicit, ...discovered];
}

export function smokeLanes(cfg) {
  return cfg.smoke.map((l) => ({ ...l, stage: 'smoke', source: 'registry' }));
}

// ---------------------------------------------------------------------------
// --only selection
// ---------------------------------------------------------------------------

const STAGES = ['hygiene', 'unit', 'browser', 'smoke'];

function tokenToRegExp(token) {
  const esc = token.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${esc}$`);
}

// -> { stages: {hygiene, unit, browser, smoke}, suites: [...]|null, lanesFor(stage), unmatched: [] }
//   suites null = "the unit stage's whole default set"; lanesFor(stage) is the
//   lane list of a browser/smoke stage (the default lanes unless --only named some).
//   Tokens: a stage; a suite group (rop6, named, probe, pack1, extra); a suite by
//   path, basename or name (* allowed); a lane id or its module file.
export function selectWork({ only, suites, lanes, extraSuiteExists = () => false, pages = false, noBrowser = false }) {
  const defaultLanes = lanes.filter((l) => !l.optIn || (l.optIn === 'pages' && pages));
  const sel = {
    stages: { hygiene: true, unit: true, browser: !noBrowser, smoke: !noBrowser },
    suites: null,
    lanesByStage: { browser: null, smoke: null },
    unmatched: [],
    defaultLanes,
  };
  sel.lanesFor = (stage) => sel.lanesByStage[stage] || defaultLanes.filter((l) => l.stage === stage);
  if (!only || only.length === 0) return sel;
  sel.stages = { hygiene: false, unit: false, browser: false, smoke: false };
  const wantSuites = [];
  const wantLanes = [];
  const wholeStage = new Set();
  const addSuite = (s) => {
    if (!wantSuites.some((x) => x.path === s.path)) wantSuites.push(s);
  };
  for (const token of only) {
    if (STAGES.includes(token)) {
      wholeStage.add(token);
      continue;
    }
    const groupHits = suites.filter((s) => s.group === token);
    if (groupHits.length > 0) {
      groupHits.forEach(addSuite);
      continue;
    }
    const re = tokenToRegExp(token);
    const suiteHits = suites.filter((s) => {
      const b = basename(s.path);
      return re.test(s.path) || re.test(b) || re.test(b.replace(/\.test\.js$/, ''));
    });
    const laneHits = lanes.filter((l) => re.test(l.id) || re.test(basename(l.module)) || re.test(basename(l.module).replace(/\.mjs$/, '')));
    if (suiteHits.length === 0 && laneHits.length === 0) {
      if (/\.test\.js$/.test(token) && extraSuiteExists(token)) {
        addSuite({ path: token.replace(/\\/g, '/'), group: 'adhoc', exists: true });
      } else {
        sel.unmatched.push(token);
      }
      continue;
    }
    suiteHits.forEach(addSuite);
    for (const l of laneHits) if (!wantLanes.some((x) => x.id === l.id)) wantLanes.push(l);
  }
  for (const st of wholeStage) sel.stages[st] = true;
  if (wantSuites.length > 0 && !wholeStage.has('unit')) {
    sel.stages.unit = true;
    sel.suites = wantSuites;
  }
  for (const stage of ['browser', 'smoke']) {
    const mine = wantLanes.filter((l) => l.stage === stage);
    if (wholeStage.has(stage)) {
      sel.stages[stage] = true;
      const extra = mine.filter((l) => !defaultLanes.includes(l));
      if (extra.length > 0) sel.lanesByStage[stage] = [...defaultLanes.filter((l) => l.stage === stage), ...extra];
    } else if (mine.length > 0) {
      sel.stages[stage] = true;
      sel.lanesByStage[stage] = mine;
    }
  }
  if (noBrowser) {
    sel.stages.browser = false;
    sel.stages.smoke = false;
  }
  return sel;
}

// ---------------------------------------------------------------------------
// planning: `qa-headless --list` (no browser needed)
// ---------------------------------------------------------------------------

// -> { total, cases: [{ id, layer, title, tags, budgetMs, mobile }], warnings, schemaErrors }
export function parseCaseList(text) {
  const cases = [];
  const warnings = [];
  const schemaErrors = [];
  let total = null;
  for (const line of String(text).split(/\r?\n/)) {
    let m = /^cases: (\d+)\s*$/.exec(line);
    if (m) {
      total = Number(m[1]);
      continue;
    }
    if (line.startsWith('warning: ')) {
      warnings.push(line.slice(9));
      continue;
    }
    if (line.startsWith('schema error: ')) {
      schemaErrors.push(line.slice(14));
      continue;
    }
    m = /^- (\S+) \[([\w-]+)\] (.*) \(tags: (.*)\) budgetMs=(\d+)( mobile)?\s*$/.exec(line);
    if (m) {
      cases.push({
        id: m[1], layer: m[2], title: m[3], tags: m[4] === '' ? [] : m[4].split(', '), budgetMs: Number(m[5]), mobile: Boolean(m[6]),
      });
    }
  }
  return { total, cases, warnings, schemaErrors };
}

// The runner's own selection rule: a regex over "<id> <title> <tags joined by space>".
export function selectCases(cases, filter) {
  const re = new RegExp(filter);
  return cases.filter((c) => re.test(`${c.id} ${c.title} ${c.tags.join(' ')}`));
}

export function cleanChildEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  delete env.NODE_TEST_CONTEXT; // a nested `node --test` must not inherit a parent runner's child mode
  return env;
}

export function qaHeadlessPath(root) {
  return join(root, 'scripts', 'qa-headless.mjs');
}

export function planLane(root, lane) {
  const moduleAbs = join(root, lane.module);
  if (!existsSync(moduleAbs)) {
    return { ok: false, error: `module ${lane.module} does not exist`, moduleCases: 0, selected: [], warnings: [], schemaErrors: [] };
  }
  const r = spawnSync(process.execPath, [qaHeadlessPath(root), '--list'], {
    cwd: root,
    env: cleanChildEnv({ QA_HEADLESS_CASES: lane.module }),
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    timeout: 180000,
    windowsHide: true,
  });
  if (r.error) return { ok: false, error: `--list failed: ${r.error.message}`, moduleCases: 0, selected: [], warnings: [], schemaErrors: [] };
  const parsed = parseCaseList(r.stdout);
  const selected = selectCases(parsed.cases, lane.filter);
  let error = null;
  if (parsed.schemaErrors.length > 0) error = `schema error(s): ${parsed.schemaErrors.join(' | ').slice(0, 300)}`;
  else if (parsed.total === null) error = `--list printed no case count (exit ${r.status}): ${String(r.stderr || r.stdout).trim().slice(0, 200)}`;
  else if (parsed.total !== parsed.cases.length) error = `--list announced ${parsed.total} case(s) but ${parsed.cases.length} parsed`;
  else if (selected.length === 0) error = `filter /${lane.filter}/ selects 0 of ${parsed.cases.length} case(s) in ${lane.module}`;
  else if (selected.length < parsed.cases.length && !lane.partial) {
    error = `filter /${lane.filter}/ selects only ${selected.length} of ${parsed.cases.length} case(s) in ${lane.module}: `
      + `widen the filter or mark the lane partial (with a reason) in the registry; the gate does not run a silent subset`;
  }
  return {
    ok: error === null,
    error,
    moduleCases: parsed.cases.length,
    selected,
    warnings: parsed.warnings,
    schemaErrors: parsed.schemaErrors,
  };
}

// Outer watchdog for one lane: the runner's own per-case envelope
// (run + 3 x cleanup + slack, see scripts/qa-maintain.mjs computeHeadlessOuterMs)
// summed over the selected cases (workers = 1), plus setup. `scale` stretches
// it for slower hosts (e.g. after the pack-6 clock moves to 30 Hz).
export function laneTimeoutMs(selected, { scale = 1, cleanupMs = 45000, slackMs = 30000, setupMs = 180000 } = {}) {
  const sum = selected.reduce((a, c) => a + c.budgetMs + 3 * cleanupMs + slackMs, 0);
  return Math.ceil((setupMs + sum) * scale);
}

// ---------------------------------------------------------------------------
// running a lane
// ---------------------------------------------------------------------------

export function laneCommand(root, lane, outDir, { workers = 1 } = {}) {
  return {
    file: process.execPath,
    args: [qaHeadlessPath(root), '--filter', lane.filter, '--workers', String(workers), '--out', outDir],
    env: cleanChildEnv({ QA_HEADLESS_CASES: lane.module }),
  };
}

// Parses the runner's stdout (see the bottom of main() in scripts/qa-headless.mjs).
export function parseQaStdout(text) {
  const cases = [];
  const failures = {};
  let reportDir = null;
  let status = null;
  let pass = null;
  let total = null;
  let drift = null;
  let gate = null;
  let last = null;
  for (const line of String(text).split(/\r?\n/)) {
    let m = /^(PASS|FAIL) (\S+) \((\d+)ms\) \[([\w-]+)\]\s*$/.exec(line);
    if (m) {
      last = { status: m[1], id: m[2], ms: Number(m[3]), layer: m[4] };
      cases.push(last);
      continue;
    }
    m = /^FAIL (\S+) \(harness\) :: (.*)$/.exec(line);
    if (m) {
      cases.push({ status: 'FAIL', id: m[1], ms: 0, layer: 'harness' });
      failures[m[1]] = m[2];
      last = null;
      continue;
    }
    m = /^ {2}:: (.*)$/.exec(line);
    if (m && last && last.status === 'FAIL') {
      failures[last.id] = m[1];
      continue;
    }
    m = /^report: (.+?)\s*$/.exec(line);
    if (m) {
      reportDir = m[1];
      continue;
    }
    m = /^status: (PASS|FAIL|INCOMPLETE) \(pass (\d+)\/(\d+)\)/.exec(line);
    if (m) {
      status = m[1];
      pass = Number(m[2]);
      total = Number(m[3]);
      continue;
    }
    m = /^drift: (\d+) file/.exec(line);
    if (m) {
      drift = Number(m[1]);
      continue;
    }
    m = /^gate: (.*)$/.exec(line);
    if (m) gate = m[1];
  }
  return { cases, failures, reportDir, status, pass, total, drift, gate };
}

export function readLaneReport(dir) {
  try {
    return { report: JSON.parse(readFileSync(join(dir, 'report.json'), 'utf8')) };
  } catch (error) {
    return { error: `cannot read ${join(dir, 'report.json')}: ${error.message}` };
  }
}

function samePath(a, b) {
  const norm = (p) => String(p).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
  return norm(a) === norm(b);
}

// One attempt of one lane -> { status, counts, cases, failures, notes, reportDir, reportJson }
//   status: pass | fail | known-red | incomplete | error | timeout
// `matchKnownRed(caseId, text)` returns the entry or null.
export function evaluateLane({ lane, plan, run, outDir, matchKnownRed = () => null }) {
  const notes = [];
  const base = { counts: { total: 0, pass: 0, fail: 0 }, cases: [], failures: [], notes, reportDir: outDir, reportJson: join(outDir, 'report.json'), exitCode: run.exitCode };
  if (run.error) return { ...base, status: 'error', notes: [...notes, `spawn failed: ${run.error}`] };
  if (run.timedOut) notes.push(`killed after ${Math.round(run.durationMs / 1000)}s (watchdog)`);
  const out = parseQaStdout(run.stdout);
  const loaded = readLaneReport(outDir);
  if (loaded.error) {
    const why = run.exitCode === 2 ? 'the runner refused to start (exit 2)' : 'the runner produced no report';
    return { ...base, status: run.timedOut ? 'timeout' : 'error', notes: [...notes, `${why}: ${loaded.error}`, ...(run.stderr ? [`stderr: ${run.stderr.trim().slice(-300)}`] : [])] };
  }
  const report = loaded.report;
  const counts = {
    total: report.counts?.total ?? 0,
    pass: report.counts?.pass ?? 0,
    fail: report.counts?.fail ?? 0,
  };
  const cases = (report.results || []).map((r) => ({ id: r.id, status: r.status, elapsedMs: r.elapsedMs ?? null, layer: r.layer ?? null }));
  const failures = (report.results || [])
    .filter((r) => r.status === 'FAIL')
    .map((r) => ({ id: r.id, text: String(r.failure || '').slice(0, 600) }));
  const result = { ...base, counts, cases, failures, reportStatus: report.status, drift: report.drift || [], gitHead: report.gitHead || null };
  if (run.timedOut) return { ...result, status: 'timeout' };

  // cross-checks between the printed lines, the report and the plan
  if (out.reportDir && !samePath(out.reportDir, outDir)) {
    notes.push(`runner printed report dir ${out.reportDir}, expected ${outDir}`);
    return { ...result, status: 'error' };
  }
  if (out.status !== null && out.status !== report.status) {
    notes.push(`stdout status ${out.status} disagrees with report.json status ${report.status}`);
    return { ...result, status: 'error' };
  }
  if (out.total !== null && (out.total !== counts.total || out.pass !== counts.pass)) {
    notes.push(`stdout says pass ${out.pass}/${out.total}, report.json says ${counts.pass}/${counts.total}`);
    return { ...result, status: 'error' };
  }
  if (plan) {
    const planned = plan.selected.map((c) => c.id).sort();
    const reported = [...(report.plannedIds || [])].sort();
    if (planned.length !== reported.length || planned.some((id, i) => id !== reported[i])) {
      notes.push(`the runner planned [${reported.join(', ')}] but the gate expected [${planned.join(', ')}]`);
      return { ...result, status: 'error' };
    }
  }
  if ((report.missingIds || []).length > 0) notes.push(`planned but never completed: ${report.missingIds.join(', ')}`);
  for (const w of report.harnessWarnings || []) notes.push(`harness warning: ${String(w).slice(0, 200)}`);

  if (report.status === 'PASS' && run.exitCode === 0 && counts.fail === 0 && counts.total > 0 && (report.missingIds || []).length === 0 && (report.drift || []).length === 0) {
    if (counts.pass === counts.total) return { ...result, status: 'pass' };
    // a skipped case never reached a verdict: green needs every planned case passed
    notes.push(`${counts.total - counts.pass} of ${counts.total} planned case(s) neither passed nor failed (skipped?)`);
    return { ...result, status: 'incomplete' };
  }
  if (report.status === 'INCOMPLETE' || (report.drift || []).length > 0) {
    if ((report.drift || []).length > 0) notes.push(`source drift during the run: ${report.drift.length} file(s), e.g. ${report.drift.slice(0, 3).map((d) => d.file).join(', ')}`);
    if (report.gateNote) notes.push(String(report.gateNote).slice(0, 300));
    return { ...result, status: failures.length > 0 ? 'fail' : 'incomplete' };
  }
  // FAIL: known-red only when every failing case matches an entry, and one
  // entry consumes ONE case: a second case behind the same entry is a NEW
  // failure (red, naming the entry and both).
  if (failures.length > 0) {
    let allKnown = true;
    const consumed = new Map(); // entry id -> first case id it consumed
    for (const f of failures) {
      const entry = matchKnownRed(f.id, f.text);
      if (entry) {
        const first = consumed.get(entry.id);
        if (first !== undefined && first !== f.id) {
          notes.push(`case ${f.id} also matches known-red ${entry.id} (already consumed by ${first}): new failure`);
          allKnown = false;
        } else {
          consumed.set(entry.id, f.id);
          f.knownRed = entry.id;
        }
      } else allKnown = false;
    }
    if (allKnown && (report.missingIds || []).length === 0 && counts.fail === failures.length) return { ...result, status: 'known-red' };
  }
  if (failures.length === 0) notes.push(`runner exit ${run.exitCode}, status ${report.status}, no failing case recorded`);
  return { ...result, status: 'fail' };
}

// A drift-only INCOMPLETE is worth one re-run (another agent touched src
// mid-run): all cases passed, the only problem is the drift gate.
export function isDriftOnly(evaluated) {
  return evaluated.status === 'incomplete'
    && evaluated.counts.fail === 0
    && evaluated.counts.total > 0
    && (evaluated.drift || []).length > 0;
}

// ---------------------------------------------------------------------------
// environment facts
// ---------------------------------------------------------------------------

export const PACK1_APK = 'roomofprey1_64bit_v6.apk';

// Unit suites whose source names the pack-1 APK (opt-in group `pack1`).
// master tracks the APK since 4819b139; in a tree without it these suites
// fail ENOENT, which is red (no known-red entry covers it).
function walkTestJs(root, relDir, out, recursive) {
  let entries = [];
  try {
    entries = readdirSync(join(root, relDir), { withFileTypes: true });
  } catch {
    return;
  }
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const rel = `${relDir}/${entry.name}`;
    if (entry.isFile() && entry.name.endsWith('.test.js')) {
      try {
        if (readFileSync(join(root, rel), 'utf8').includes(PACK1_APK)) out.push(rel);
      } catch {
        /* expected: unreadable test file cannot be inspected for APK dependency */
      }
    } else if (recursive && entry.isDirectory() && entry.name !== '__pycache__') {
      walkTestJs(root, rel, out, true);
    }
  }
}

export function pack1ApkDependents(root) {
  const out = [];
  walkTestJs(root, 'tests', out, false);
  walkTestJs(root, 'tests/unit', out, true);
  return out.sort();
}

export function distBuilt(root) {
  return existsSync(join(root, 'dist', 'assets6', 'manifest.json'));
}
