// Child processes for the gate: spawn with a watchdog, kill whole trees, and
// sweep anything a finished child left behind (a dev/preview server or a
// headless Chrome whose parent died first).
//
// The gate starts no server itself (scripts/qa-headless.mjs serves in-process
// and closes it). The one lane that starts an external server is the pages
// lane (scripts/preview-pages.mjs, spawned by the case). A lane that dies
// before its own cleanup would leave that server running, so after every
// lane the gate kills descendants still linked to the lane in the process
// table. On Linux an orphan is reparented as soon as its parent exits and
// the post-exit ppid no longer proves parentage, so ProcTracker also records
// direct children observed with their start ticks while the lane was live
// and the sweep verifies those survivors by tick after the lane has gone.
//
// Observed on Windows (libuv puts every non-detached child of a Node process
// into a kill-on-close job): a plain spawn() child dies with its parent, so the
// sweep only ever finds DETACHED or non-Node leftovers there. It is cheap
// insurance, not the main mechanism; the main one is killTree on a watchdog
// timeout and on SIGINT/SIGTERM through ProcTracker.

import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

export function killTree(pid) {
  if (!pid) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    return;
  }
  try {
    process.kill(-pid, 'SIGKILL');
  } catch {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // already gone
    }
  }
}

// Linux direct-child observation for tracked processes. The stat line is
// `pid (comm) state ppid ...` and comm may contain spaces and parentheses,
// so parsing resumes after the last closing paren. Field 22 (start tick)
// identifies one process instance and separates it from a recycled pid.
const LINUX_OBSERVER_INTERVAL_MS = 80;

function parseLinuxStat(text) {
  const close = text.lastIndexOf(')');
  if (close === -1) return null;
  const fields = text.slice(close + 1).trim().split(/\s+/);
  // fields[0] holds field 3, fields[1] holds field 4 and fields[19] field 22.
  if (fields.length < 20 || !/^\d+$/.test(fields[19])) return null;
  const ppid = Number(fields[1]);
  if (!Number.isInteger(ppid)) return null;
  return { state: fields[0], ppid, startTick: fields[19] };
}

function readLinuxStat(pid) {
  try {
    return parseLinuxStat(readFileSync(`/proc/${pid}/stat`, 'utf8'));
  } catch {
    return null;
  }
}

function isDeadLinuxState(state) {
  return state === 'Z' || state === 'X' || state === 'x';
}

function observationKey(pid, spawnedAt) {
  return `${pid}:${spawnedAt ?? ''}`;
}

function stopLinuxObserver(observer) {
  if (!observer || observer.stopped) return;
  observer.stopped = true;
  if (observer.timer) {
    clearInterval(observer.timer);
    observer.timer = null;
  }
}

function stopObserverFor(tracker, rec) {
  if (!rec) return;
  stopLinuxObserver(tracker.observed.get(observationKey(rec.pid, rec.spawnedAt)));
}

function laneIsLive(observer) {
  const parent = readLinuxStat(observer.pid);
  return Boolean(parent && !isDeadLinuxState(parent.state) && parent.ppid === process.pid && parent.startTick === observer.laneStartTick);
}

function sampleLinuxObserver(observer) {
  if (observer.stopped) return;
  if (!laneIsLive(observer)) {
    stopLinuxObserver(observer);
    return;
  }
  let childrenText;
  try {
    childrenText = readFileSync(`/proc/${observer.pid}/task/${observer.pid}/children`, 'utf8');
  } catch {
    stopLinuxObserver(observer);
    return;
  }
  const next = new Map();
  for (const token of childrenText.split(/\s+/)) {
    if (!/^\d+$/.test(token)) continue;
    const childPid = Number(token);
    if (!Number.isSafeInteger(childPid) || childPid <= 0 || childPid === observer.pid) continue;
    const child = readLinuxStat(childPid);
    if (!child || isDeadLinuxState(child.state) || child.ppid !== observer.pid) continue;
    next.set(childPid, { pid: childPid, ppid: observer.pid, startTick: child.startTick });
  }
  if (!laneIsLive(observer)) {
    stopLinuxObserver(observer);
    return;
  }
  // A fully verified sample replaces the previous direct children.
  observer.children = next;
}

function startLinuxObserver(tracker, rec) {
  if (!tracker.observeLinuxChildren || process.platform !== 'linux') return null;
  if (!Number.isSafeInteger(rec.pid) || rec.pid <= 0) return null;
  const key = observationKey(rec.pid, rec.spawnedAt);
  const existing = tracker.observed.get(key);
  if (existing && !existing.stopped) return existing;
  const parent = readLinuxStat(rec.pid);
  if (!parent || isDeadLinuxState(parent.state) || parent.ppid !== process.pid) return null;
  const observer = {
    pid: rec.pid,
    laneStartTick: parent.startTick,
    children: new Map(),
    timer: null,
    stopped: false,
  };
  tracker.observed.set(key, observer);
  sampleLinuxObserver(observer);
  if (!observer.stopped) {
    observer.timer = setInterval(() => sampleLinuxObserver(observer), LINUX_OBSERVER_INTERVAL_MS);
    observer.timer.unref();
  }
  return observer;
}

// Every child the gate spawns is registered so an abort (SIGINT/SIGTERM or an
// uncaught error) can take all of them down.
export class ProcTracker {
  constructor({ observeLinuxChildren = true } = {}) {
    this.live = new Map();
    this.all = [];
    this.observed = new Map();
    this.observeLinuxChildren = observeLinuxChildren;
  }

  add(pid, meta) {
    const existing = this.live.get(pid);
    if (existing) return existing;
    const rec = { pid, ...meta, exitedAt: null };
    this.live.set(pid, rec);
    this.all.push(rec);
    startLinuxObserver(this, rec);
    return rec;
  }

  exited(pid) {
    const rec = this.live.get(pid);
    if (rec) {
      rec.exitedAt = Date.now();
      stopObserverFor(this, rec);
    }
    this.live.delete(pid);
    return rec;
  }

  /**
   * Direct children observed on Linux while a tracked process was live.
   * @param {number} pid tracked process id
   * @param {number} [spawnedAt] spawn time stored by add
   * @returns {Array<{pid: number, ppid: number, startTick: string}>} retained identity records
   */
  observedChildren(pid, spawnedAt) {
    const observer = this.observed.get(observationKey(pid, spawnedAt));
    if (!observer) return [];
    return [...observer.children.values()].map((child) => ({ ...child }));
  }

  killAll() {
    const killed = [];
    for (const pid of [...this.live.keys()]) {
      stopObserverFor(this, this.live.get(pid));
      killTree(pid);
      killed.push(pid);
    }
    this.live.clear();
    return killed;
  }
}

// runProcess -> { exitCode, signal, timedOut, stdout, stderr, durationMs, pid, spawnedAt, exitedAt, error }
export function runProcess({ file, args, cwd, env, timeoutMs, tracker = null, label = '', onLine = null }) {
  return new Promise((resolvePromise) => {
    const spawnedAt = Date.now();
    let child;
    try {
      child = spawn(file, args, {
        cwd, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, detached: process.platform !== 'win32',
      });
    } catch (error) {
      resolvePromise({ exitCode: null, signal: null, timedOut: false, stdout: '', stderr: '', durationMs: 0, pid: null, spawnedAt, exitedAt: Date.now(), error: String(error && error.message ? error.message : error) });
      return;
    }
    const rec = tracker && child.pid ? tracker.add(child.pid, { label, spawnedAt }) : null;
    let stdout = '';
    let stderr = '';
    let pending = '';
    let timedOut = false;
    let finished = false;
    let spawnError = null;
    let exitInfo = null;
    let graceTimer = null;
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
      if (!onLine) return;
      pending += chunk;
      let nl = pending.indexOf('\n');
      while (nl !== -1) {
        onLine(pending.slice(0, nl).replace(/\r$/, ''));
        pending = pending.slice(nl + 1);
        nl = pending.indexOf('\n');
      }
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    const watchdog = setTimeout(() => {
      timedOut = true;
      killTree(child.pid);
    }, timeoutMs);
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(watchdog);
      if (graceTimer) clearTimeout(graceTimer);
      if (onLine && pending !== '') onLine(pending.replace(/\r$/, ''));
      if (tracker && child.pid) tracker.exited(child.pid);
      const exitedAt = rec && rec.exitedAt ? rec.exitedAt : Date.now();
      resolvePromise({
        exitCode: exitInfo ? exitInfo.code : null,
        signal: exitInfo ? exitInfo.signal : null,
        timedOut,
        stdout,
        stderr,
        durationMs: Date.now() - spawnedAt,
        pid: child.pid,
        spawnedAt,
        exitedAt,
        error: spawnError,
      });
    };
    child.on('error', (error) => {
      spawnError = String(error && error.message ? error.message : error);
      finish();
    });
    // 'exit' is the truth; 'close' (stdio drained) normally follows at once.
    // A descendant that inherited a pipe can hold it open, so wait a bounded
    // grace after 'exit' and then finish with what was read.
    child.on('exit', (code, signal) => {
      exitInfo = { code, signal };
      if (tracker && child.pid) tracker.exited(child.pid);
      graceTimer = setTimeout(finish, 2000);
    });
    child.on('close', () => {
      finish();
    });
  });
}

// ---------------------------------------------------------------------------
// orphan sweep
// ---------------------------------------------------------------------------

// -> [{ pid, ppid, created (ms epoch | null), name, cmd }]
export function snapshotProcesses() {
  if (process.platform === 'win32') {
    const script = 'Get-CimInstance Win32_Process | ForEach-Object { [pscustomobject]@{ p = [int]$_.ProcessId; pp = [int]$_.ParentProcessId; '
      + 'c = $(if ($_.CreationDate) { [int64]([datetimeoffset]$_.CreationDate).ToUnixTimeMilliseconds() } else { 0 }); '
      + 'n = $_.Name; m = $_.CommandLine } } | ConvertTo-Json -Compress';
    const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      encoding: 'utf8', maxBuffer: 128 * 1024 * 1024, timeout: 60000, windowsHide: true,
    });
    if (r.error || r.status !== 0) return null;
    try {
      const parsed = JSON.parse(r.stdout);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      return list.map((x) => ({ pid: x.p, ppid: x.pp, created: typeof x.c === 'number' ? x.c : null, name: x.n || '', cmd: x.m || '' }));
    } catch {
      return null;
    }
  }
  const r = spawnSync('ps', ['-eo', 'pid=,ppid=,etimes=,comm='], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 30000 });
  if (r.error || r.status !== 0) return null;
  const now = Date.now();
  const out = [];
  for (const line of r.stdout.split('\n')) {
    const m = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/.exec(line);
    if (m) out.push({ pid: Number(m[1]), ppid: Number(m[2]), created: now - Number(m[3]) * 1000, name: m[4].trim(), cmd: m[4].trim() });
  }
  return out;
}

// Descendants of `root` (a pid that has exited, or is about to) in `table`.
// A process counts only if it was created while `root` was alive: at or after
// `notBefore` and at or before `notAfter` (a recycled pid cannot have had
// children before it existed). Child-of-descendant uses the same window.
export function findDescendants(table, rootPid, { notBefore = 0, notAfter = Infinity, slackMs = 1500, exclude = new Set() } = {}) {
  const byParent = new Map();
  for (const p of table) {
    if (!byParent.has(p.ppid)) byParent.set(p.ppid, []);
    byParent.get(p.ppid).push(p);
  }
  const found = [];
  const seen = new Set([rootPid]);
  const queue = [rootPid];
  while (queue.length > 0) {
    const parent = queue.shift();
    for (const c of byParent.get(parent) || []) {
      if (seen.has(c.pid) || exclude.has(c.pid)) continue;
      if (!c.created) continue; // unknown age: cannot prove it is ours, so it is never killed
      if (c.created < notBefore - slackMs || c.created > notAfter + slackMs) continue;
      seen.add(c.pid);
      found.push(c);
      queue.push(c.pid);
    }
  }
  return found;
}

function collectDescendantCandidates(candidates, table, rec, exclude) {
  const desc = findDescendants(table, rec.pid, { notBefore: rec.spawnedAt, notAfter: rec.exitedAt || Date.now(), exclude });
  for (const d of desc) {
    candidates.push({ leak: { pid: d.pid, name: d.name, cmd: String(d.cmd).slice(0, 200), parent: rec.pid, label: rec.label }, startTick: null });
  }
}

function collectLinuxCandidates(candidates, rec, { tracker, byPid, exclude }) {
  if (process.platform !== 'linux' || !tracker || typeof tracker.observedChildren !== 'function') return;
  for (const observed of tracker.observedChildren(rec.pid, rec.spawnedAt)) {
    if (typeof observed.startTick !== 'string' || !/^\d+$/.test(observed.startTick)) continue;
    if (observed.ppid !== rec.pid || observed.pid === rec.pid) continue;
    if (observed.pid === process.pid || exclude.has(observed.pid)) continue;
    const entry = byPid.get(observed.pid);
    if (!entry) continue;
    candidates.push({ leak: { pid: observed.pid, name: entry.name, cmd: String(entry.cmd).slice(0, 200), parent: rec.pid, label: rec.label }, startTick: observed.startTick });
  }
}

function hasFreshLinuxIdentity(candidate) {
  if (candidate.startTick === null) return true;
  // Tick equality against a fresh stat is the identity proof here.
  const current = readLinuxStat(candidate.leak.pid);
  return Boolean(current && current.startTick === candidate.startTick && !isDeadLinuxState(current.state));
}

function signalCandidates(candidates) {
  const signalled = [];
  const signalledPids = new Set();
  for (const candidate of candidates) {
    if (!hasFreshLinuxIdentity(candidate) || signalledPids.has(candidate.leak.pid)) continue;
    killTree(candidate.leak.pid);
    signalledPids.add(candidate.leak.pid);
    signalled.push(candidate.leak);
  }
  return signalled;
}

// Looks for survivors of the given finished children and kills them.
// Records carry { pid, spawnedAt, exitedAt, label } and return entries carry { pid, name, cmd, parent, label }.
// The tracker option supplies Linux observations retained by ProcTracker.
export function sweepLeaks(records, { log = () => {}, exclude = new Set([process.pid]), tracker = null } = {}) {
  if (records.length === 0) return { leaks: [], snapshot: true };
  const table = snapshotProcesses();
  if (table === null) {
    log('leak sweep: process table unavailable (skipped)');
    return { leaks: [], snapshot: false };
  }
  const byPid = new Map(table.map((p) => [p.pid, p]));
  const candidates = [];
  for (const rec of records) {
    // A Linux ppid after the root exited cannot identify the old root instance.
    if (process.platform !== 'linux' || !rec.exitedAt) {
      collectDescendantCandidates(candidates, table, rec, exclude);
    }
    collectLinuxCandidates(candidates, rec, { tracker, byPid, exclude });
  }
  const signalled = signalCandidates(candidates);
  if (signalled.length > 0) log(`leak sweep: killed ${signalled.length} leftover process(es): ${signalled.map((l) => `${l.name}#${l.pid}`).join(', ')}`);
  return { leaks: signalled, snapshot: true };
}
