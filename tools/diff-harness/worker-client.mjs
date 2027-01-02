// Persistent NDJSON client managing tools/diff-harness/ndjson_worker.py.
// Guarantees deterministic shutdown (`quit` + bounded kill/taskkill fallback)
// so zero orphan Python processes leak on normal exit, error, or timeout.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(HERE, '../..');
const WORKER_SCRIPT = join(HERE, 'ndjson_worker.py');

let cachedPython = null;

function probePythonCandidate(file, prefix, root) {
  if (/^[A-Za-z]:[\\/]/.test(file) && !existsSync(file)) return null;
  const runtimeDir = join(root, '.analysis', 'rop1', 'unicorn-runtime');
  const script = [
    'import sys',
    `r = ${JSON.stringify(runtimeDir)}`,
    'try:',
    '  import unicorn, elftools',
    'except ImportError:',
    '  sys.path.insert(0, r)',
    '  import unicorn, elftools',
    'print(sys.executable)',
    'print(unicorn.__version__, elftools.__version__)',
  ].join('\n');
  const res = spawnSync(file, [...prefix, '-c', script], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 10000,
  });
  if (res.status !== 0) return null;
  const lines = String(res.stdout || '').trim().split(/\r?\n/);
  return { file, prefix, executable: lines[0] || file, versions: lines[1] || '' };
}

export function findPythonWithUnicorn(root = REPO_ROOT) {
  if (cachedPython && cachedPython.root === root) return cachedPython.info;
  const candidates = [];
  if (process.env.ROOMOFPREY_PYTHON) {
    candidates.push([process.env.ROOMOFPREY_PYTHON, []]);
  }
  candidates.push(
    [join(root, '.venv', 'Scripts', 'python.exe'), []],
    [join(root, '.venv', 'bin', 'python'), []],
    [join(root, '.venv-audit', 'Scripts', 'python.exe'), []],
    [join(root, '.venv-audit', 'bin', 'python'), []],
    ['py', ['-V:Astral/CPython3.11.15']],
    ['py', ['-3']],
    ['python3', []],
    ['python', []],
  );
  for (const [file, prefix] of candidates) {
    const found = probePythonCandidate(file, prefix, root);
    if (found) {
      cachedPython = { root, info: found };
      return found;
    }
  }
  throw new Error(
    'No Python interpreter with unicorn==2.1.4 & pyelftools==0.33 found (checked ROOMOFPREY_PYTHON and .venv-audit)',
  );
}

function killProcessTree(pid) {
  if (!pid) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/T', '/F', '/PID', String(pid)], {
      windowsHide: true,
      stdio: 'ignore',
      timeout: 5000,
    });
    return;
  }
  try {
    process.kill(pid, 'SIGKILL');
  } catch {
    // Process already terminated.
  }
}

export class DiffWorkerClient {
  #child = null;
  #rl = null;
  #nextId = 1;
  #pending = new Map();
  #stderrChunks = [];
  #exitPromise = null;
  #closed = false;
  #root;
  #defaultTimeoutMs;

  constructor({ root = REPO_ROOT, timeoutMs = 60000, strictResourceWarnings = true } = {}) {
    this.#root = resolve(root);
    this.#defaultTimeoutMs = timeoutMs;
    const py = findPythonWithUnicorn(this.#root);
    const args = [...py.prefix];
    if (strictResourceWarnings) args.push('-W', 'error::ResourceWarning');
    args.push(WORKER_SCRIPT, this.#root);

    this.#child = spawn(py.file, args, {
      cwd: this.#root,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
      env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUNBUFFERED: '1' },
    });

    this.#child.stderr.on('data', (chunk) => {
      this.#stderrChunks.push(chunk.toString('utf8'));
      if (this.#stderrChunks.length > 64) this.#stderrChunks.shift();
    });

    this.#rl = createInterface({ input: this.#child.stdout, crlfDelay: Infinity });
    this.#rl.on('line', (line) => this.#onLine(line));

    this.#exitPromise = new Promise((resolveExit) => {
      this.#child.once('exit', (code, signal) => {
        this.#closed = true;
        this.#rejectAll(
          new Error(`Worker exited unexpectedly (code=${code}, signal=${signal}): ${this.stderr}`),
        );
        resolveExit({ code, signal });
      });
      this.#child.once('error', (err) => {
        this.#closed = true;
        this.#rejectAll(err);
        resolveExit({ code: -1, signal: null, error: err });
      });
    });
  }

  get pid() {
    return this.#child?.pid ?? null;
  }

  get closed() {
    return this.#closed;
  }

  get stderr() {
    return this.#stderrChunks.join('').trim();
  }

  #rejectAll(err) {
    for (const entry of this.#pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(err);
    }
    this.#pending.clear();
  }

  #onLine(line) {
    const trimmed = line.trim();
    if (!trimmed) return;
    let msg;
    try {
      msg = JSON.parse(trimmed);
    } catch {
      return;
    }
    const entry = this.#pending.get(msg.id);
    if (!entry) return;
    this.#pending.delete(msg.id);
    clearTimeout(entry.timer);
    if (msg.ok) {
      entry.resolve(msg.result);
    } else {
      const trace = Array.isArray(msg.traceback) ? `\n${msg.traceback.join('\n')}` : '';
      entry.reject(new Error(`Worker error: ${msg.error || 'unknown'}${trace}`));
    }
  }

  request(payload, timeoutMs = this.#defaultTimeoutMs) {
    if (this.#closed || !this.#child?.stdin?.writable) {
      return Promise.reject(new Error('DiffWorkerClient is closed'));
    }
    const id = this.#nextId++;
    const wire = `${JSON.stringify({ id, ...payload })}\n`;
    return new Promise((resolveReq, rejectReq) => {
      const timer = setTimeout(() => {
        this.#pending.delete(id);
        rejectReq(new Error(`Worker request '${payload.cmd}' timed out after ${timeoutMs}ms`));
      }, timeoutMs);
      this.#pending.set(id, { resolve: resolveReq, reject: rejectReq, timer });
      this.#child.stdin.write(wire, 'utf8', (err) => {
        if (err) {
          this.#pending.delete(id);
          clearTimeout(timer);
          rejectReq(err);
        }
      });
    });
  }

  boot(pack, options = {}) {
    return this.request({ cmd: 'boot', pack, options });
  }

  snapshot(name = 'default') {
    return this.request({ cmd: 'snapshot', name });
  }

  restore(name = 'default') {
    return this.request({ cmd: 'restore', name });
  }

  step(action = { kind: 'tick' }, { includeFb = false } = {}) {
    return this.request({ cmd: 'step', action, include_fb: includeFb });
  }

  batch(actions, { includeFbLast = false, includeFbAll = false } = {}) {
    return this.request({
      cmd: 'batch',
      actions,
      include_fb_last: includeFbLast,
      include_fb_all: includeFbAll,
    });
  }

  status() {
    return this.request({ cmd: 'status' });
  }

  async close() {
    if (!this.#child) return { code: 0, signal: null };
    const pid = this.#child.pid;
    if (!this.#closed) {
      try {
        await this.request({ cmd: 'quit' }, 3000);
      } catch {
        // Fall through to bounded kill below.
      }
    }
    try {
      this.#child.stdin?.end();
    } catch {
      // Stdin already ended.
    }
    let timer;
    const result = await Promise.race([
      this.#exitPromise,
      new Promise((resolveTimeout) => {
        timer = setTimeout(() => resolveTimeout(null), 2000);
      }),
    ]);
    clearTimeout(timer);
    if (result === null && !this.#closed) {
      try {
        this.#child.kill();
      } catch {
        // Process already gone.
      }
      killProcessTree(pid);
      await Promise.race([
        this.#exitPromise,
        new Promise((resolveWait) => {
          const t = setTimeout(resolveWait, 1000);
          t.unref?.();
        }),
      ]);
    }
    this.#rl?.close();
    this.#rl = null;
    this.#closed = true;
    return result ?? { code: -1, signal: 'SIGKILL' };
  }

  [Symbol.asyncDispose]() {
    return this.close();
  }
}
