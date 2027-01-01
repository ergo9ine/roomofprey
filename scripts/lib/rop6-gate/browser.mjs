// Stages 3 and 4 (BROWSER + SMOKE): every lane is one scripts/qa-headless.mjs
// run, strictly one after another (a lane owns a Chromium and the tree's
// fingerprints for its whole run), each with --workers 1 and its own --out.

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { matchCaseFailure } from './known-red.mjs';
import {
  evaluateLane, isDriftOnly, laneCommand, laneTimeoutMs, planLane,
} from './lanes.mjs';
import { runProcess, sweepLeaks } from './procs.mjs';

function safeName(id) {
  return String(id).replace(/[^A-Za-z0-9._-]+/g, '_');
}

function blockedReason({ root, lane, unitFiles }) {
  for (const need of lane.requires || []) {
    if (!existsSync(join(root, need))) {
      return `${need} is missing: build the site first; the gate never builds (scripts/build.mjs restages assets)`;
    }
  }
  // a lane that needs a unit suite's output (the pages lane needs the dist/ that
  // tests/rop6-build.test.js writes) is blocked when that suite ran in THIS run
  // and did not pass: a killed or failed build leaves a half-written dist/
  for (const suite of lane.requiresPass || []) {
    const ran = unitFiles.find((f) => f.path === suite);
    if (ran && ran.status !== 'pass' && ran.status !== 'known-red') {
      return `${suite} did not pass in this run (${ran.status}), so the output the lane needs may be partial`;
    }
  }
  return null;
}

async function runLaneAttempt({ root, lane, stageDir, timeoutMs, plan, matchKnownRed, tracker, log, leaks, sweep, res, attempt, workers = 1 }) {
  const dirName = attempt === 1 ? safeName(lane.id) : `${safeName(lane.id)}-rerun${attempt - 1}`;
  const outDir = join(stageDir, dirName);
  mkdirSync(outDir, { recursive: true });
  const cmd = laneCommand(root, lane, outDir, { workers });
  log(`lane ${lane.id}: ${lane.module} --filter ${JSON.stringify(lane.filter)} (${plan.selected.length} case(s), watchdog ${Math.round(timeoutMs / 1000)}s)${attempt > 1 ? ` [re-run ${attempt - 1}]` : ''}`);
  const run = await runProcess({
    file: cmd.file,
    args: cmd.args,
    cwd: root,
    env: cmd.env,
    timeoutMs,
    tracker,
    label: `lane ${lane.id}`,
    onLine: (line) => log(`  | ${line}`),
  });
  try {
    writeFileSync(join(outDir, 'gate-stdout.txt'), run.stdout, 'utf8');
    if (run.stderr) writeFileSync(join(outDir, 'gate-stderr.txt'), run.stderr, 'utf8');
  } catch {
    /* expected: forensic copies are best-effort and the child result still carries the output */
  }
  if (sweep && run.pid) {
    const found = sweepLeaks([{ pid: run.pid, spawnedAt: run.spawnedAt, exitedAt: run.exitedAt, label: `lane ${lane.id}` }], { log, tracker });
    leaks.push(...found.leaks);
    if (found.leaks.length > 0) res.notes.push(`killed ${found.leaks.length} leftover process(es) after the lane`);
  }
  const ev = evaluateLane({ lane, plan, run, outDir, matchKnownRed });
  return { ev, run, outDir };
}

function retryKind(ev, driftLeft, failLeft) {
  if (isDriftOnly(ev) && driftLeft > 0) return 'drift';
  if ((ev.status === 'fail' || ev.status === 'timeout') && failLeft > 0) return 'fail';
  return null;
}

// lane: { id, stage, title, module, filter, requires?, source }
// -> lane result (see the gate report)
export async function runLane({
  root, lane, stageDir, scale = 1, driftRetries = 1, failRetries = 0, workers = 1, entries = [], tracker = null, log = () => {}, leaks = [], sweep = true, unitFiles = [],
}) {
  const res = {
    id: lane.id,
    title: lane.title || lane.id,
    module: lane.module,
    filter: lane.filter,
    source: lane.source,
    status: 'skipped',
    counts: { total: 0, pass: 0, fail: 0 },
    plannedCases: 0,
    moduleCases: 0,
    filterNote: '',
    notes: [],
    failures: [],
    cases: [],
    attempts: [],
    durationMs: 0,
    reportDir: null,
    reportDirRel: null,
    reportJson: null,
  };
  const t0 = Date.now();
  // a blocked lane is said in the progress log too, not only in the final table
  const reason = blockedReason({ root, lane, unitFiles });
  if (reason) {
    log(`lane ${lane.id}: BLOCKED - ${reason}`);
    return { ...res, status: 'blocked', notes: [reason], durationMs: Date.now() - t0 };
  }
  const plan = planLane(root, lane);
  res.moduleCases = plan.moduleCases;
  res.plannedCases = plan.selected.length;
  if (plan.selected.length > 0 && plan.selected.length < plan.moduleCases) {
    res.filterNote = `filter selects ${plan.selected.length} of ${plan.moduleCases} case(s)`;
  }
  if (!plan.ok) {
    return { ...res, status: 'error', notes: [plan.error], durationMs: Date.now() - t0 };
  }
  const matchKnownRed = (caseId, text) => matchCaseFailure(entries, { lane: lane.id, caseId, text }, root);
  const timeoutMs = laneTimeoutMs(plan.selected, { scale });
  let last = null;
  // two separate budgets: a drift-only INCOMPLETE (another agent touched src mid-run) and a lane that FAILED
  let driftLeft = driftRetries;
  let failLeft = failRetries;
  for (let attempt = 1; ; attempt += 1) {
    const { ev, run, outDir } = await runLaneAttempt({ root, lane, stageDir, timeoutMs, plan, matchKnownRed, tracker, log, leaks, sweep, res, attempt, workers });
    last = { ...ev, durationMs: run.durationMs };
    res.attempts.push({
      attempt, status: ev.status, counts: ev.counts, durationMs: run.durationMs, reportDir: outDir, exitCode: run.exitCode, notes: ev.notes, failures: ev.failures.slice(0, 3),
    });
    const retry = retryKind(ev, driftLeft, failLeft);
    if (retry === 'drift') {
      driftLeft -= 1;
      log(`lane ${lane.id}: only the drift gate failed (${ev.drift.length} file(s) changed mid-run) - re-running once`);
      continue;
    }
    if (retry === 'fail') {
      failLeft -= 1;
      log(`lane ${lane.id}: attempt ${attempt} ended ${ev.status}${ev.failures.length > 0 ? ` (${ev.failures.map((x) => x.id).join(', ')})` : ''} - running the lane again`);
      continue;
    }
    if (isDriftOnly(ev)) log(`lane ${lane.id}: only the drift gate failed (${ev.drift.length} file(s) changed mid-run); no re-run left`);
    break;
  }
  return {
    ...res,
    status: last.status,
    counts: last.counts,
    cases: last.cases,
    failures: last.failures,
    notes: [...res.notes, ...last.notes],
    durationMs: Date.now() - t0,
    reportDir: last.reportDir,
    reportDirRel: relative(root, last.reportDir).replace(/\\/g, '/'),
    reportJson: last.reportJson,
    gitHead: last.gitHead ?? null,
    flaky: res.attempts.length > 1 && (last.status === 'pass' || last.status === 'known-red'),
  };
}

export async function runLaneStage({ root, lanes, stageId, outDir, workers = 1, ...rest }) {
  const stageDir = join(outDir, stageId);
  mkdirSync(stageDir, { recursive: true });
  const out = [];
  for (const lane of lanes) {
    out.push(await runLane({ root, lane, stageDir, workers, ...rest }));
  }
  return out;
}
