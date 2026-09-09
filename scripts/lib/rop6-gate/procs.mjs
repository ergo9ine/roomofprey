// Child processes for the gate: spawn with a watchdog, kill whole trees, and
// sweep anything a finished child left behind (a dev/preview server or a
// headless Chrome whose parent died first).
//
// The gate starts no server itself (scripts/qa-headless.mjs serves in-process
// and closes it). The one lane that starts an external server is the pages
// lane (scripts/preview-pages.mjs, spawned by the case). A lane that dies
// before its own cleanup would leave that server running, so after every
// lane the gate looks for descendants of the lane's pid - Windows and POSIX
// both keep the parent pid of an orphan - and kills them.
//
// Observed on Windows (libuv puts every non-detached child of a Node process
// into a kill-on-close job): a plain spawn() child dies with its parent, so the
// sweep only ever finds DETACHED or non-Node leftovers there. It is cheap
// insurance, not the main mechanism; the main one is killTree on a watchdog
// timeout and on SIGINT/SIGTERM through ProcTracker.

import { spawn, spawnSync } from 'node:child_process';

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

// Every child the gate spawns is registered so an abort (SIGINT/SIGTERM or an
// uncaught error) can take all of them down.
export class ProcTracker {
  constructor() {
    this.live = new Map();
    this.all = [];
  }

  add(pid, meta) {
    const rec = { pid, ...meta, exitedAt: null };
    this.live.set(pid, rec);
    this.all.push(rec);
    return rec;
  }

  exited(pid) {
    const rec = this.live.get(pid);
    if (rec) rec.exitedAt = Date.now();
    this.live.delete(pid);
    return rec;
  }

  killAll() {
    const killed = [];
    for (const pid of [...this.live.keys()]) {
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

// Looks for survivors of the given finished children and kills them.
// records: [{ pid, spawnedAt, exitedAt, label }]; -> [{ pid, name, cmd, parent, label }]
export function sweepLeaks(records, { log = () => {}, exclude = new Set([process.pid]) } = {}) {
  if (records.length === 0) return { leaks: [], snapshot: true };
  const table = snapshotProcesses();
  if (table === null) {
    log('leak sweep: process table unavailable (skipped)');
    return { leaks: [], snapshot: false };
  }
  const leaks = [];
  const killed = new Set();
  for (const rec of records) {
    const desc = findDescendants(table, rec.pid, { notBefore: rec.spawnedAt, notAfter: rec.exitedAt || Date.now(), exclude });
    for (const d of desc) {
      if (killed.has(d.pid)) continue;
      killed.add(d.pid);
      leaks.push({ pid: d.pid, name: d.name, cmd: String(d.cmd).slice(0, 200), parent: rec.pid, label: rec.label });
    }
  }
  for (const leak of leaks) killTree(leak.pid);
  if (leaks.length > 0) log(`leak sweep: killed ${leaks.length} leftover process(es): ${leaks.map((l) => `${l.name}#${l.pid}`).join(', ')}`);
  return { leaks, snapshot: true };
}
