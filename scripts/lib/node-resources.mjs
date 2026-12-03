// @ts-check
/** Shared Node.js resource-lifecycle helpers for servers, browsers, FDs, and temp dirs. */
import { closeSync, mkdtempSync, openSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const trackedServerSockets = new WeakMap();

/**
 * Run `fn(dir)` with a fresh temporary directory under `baseDir` (default `os.tmpdir()`)
 * and remove it recursively in `finally` for both sync and async callbacks.
 * @template T
 * @param {string} prefix
 * @param {(dir: string) => T} fn
 * @param {{ baseDir?: string }} [options]
 * @returns {T}
 */
export function withTempDir(prefix, fn, { baseDir = tmpdir() } = {}) {
  const dir = mkdtempSync(join(baseDir, prefix));
  const cleanup = () => {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      /* expected: best-effort temp-dir cleanup when OS handle lingers */
    }
  };
  let result;
  try {
    result = fn(dir);
  } catch (error) {
    cleanup();
    throw error;
  }
  const maybeThenable = /** @type {any} */ (result);
  if (maybeThenable && typeof maybeThenable.then === 'function') {
    return maybeThenable.finally(cleanup);
  }
  cleanup();
  return result;
}

/**
 * Open a file descriptor synchronously and guarantee `closeSync(fd)` in `finally`.
 * @template T
 * @param {string} filePath
 * @param {string | number} flags
 * @param {(fd: number) => T} fn
 * @returns {T}
 */
export function withFileDescriptor(filePath, flags, fn) {
  const fd = openSync(filePath, flags);
  let result;
  try {
    result = fn(fd);
  } catch (error) {
    closeSync(fd);
    throw error;
  }
  const maybeThenable = /** @type {any} */ (result);
  if (maybeThenable && typeof maybeThenable.then === 'function') {
    return maybeThenable.finally(() => closeSync(fd));
  }
  closeSync(fd);
  return result;
}

/**
 * Terminate a process and its entire descendant tree (Windows taskkill /T /F, POSIX -pid).
 * @param {number} pid
 * @returns {boolean}
 */
export function killTree(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  if (process.platform === 'win32') {
    const res = spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
      windowsHide: true,
      stdio: 'ignore',
    });
    return !res.error && res.status === 0;
  }
  try {
    process.kill(-pid, 'SIGKILL');
    return true;
  } catch {
    try {
      process.kill(pid, 'SIGKILL');
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Attach active TCP socket tracking to an HTTP/net server at creation time so
 * keep-alive connections can be torn down immediately on shutdown.
 * @param {import('node:http').Server} server
 * @returns {{ sockets: Set<import('node:http').NetSocket>, close: (timeoutMs?: number) => Promise<void> }}
 */
export function trackServerSockets(server) {
  let sockets = trackedServerSockets.get(server);
  if (!sockets) {
    sockets = new Set();
    trackedServerSockets.set(server, sockets);
    server.on('connection', (socket) => {
      sockets.add(socket);
      socket.on('close', () => sockets.delete(socket));
    });
  }
  return {
    sockets,
    close(timeoutMs = 5000) {
      return closeServerBounded(server, timeoutMs);
    },
  };
}

function withBoundedTimeout(promise, timeoutMs, message) {
  let timer = null;
  const gate = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), timeoutMs);
    timer.unref?.();
  });
  return Promise.race([promise, gate]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

/**
 * Close an HTTP server within `timeoutMs`, eagerly ending idle/active keep-alive sockets.
 * @param {import('node:http').Server | null | undefined} server
 * @param {number} [timeoutMs]
 * @returns {Promise<void>}
 */
export async function closeServerBounded(server, timeoutMs = 5000) {
  if (!server) return;
  const sockets = trackedServerSockets.get(server);
  const destroyTracked = () => {
    if (typeof server.closeAllConnections === 'function') {
      try {
        server.closeAllConnections();
      } catch {
        /* expected: closeAllConnections may throw on already-closed servers */
      }
    }
    if (!sockets) return;
    for (const socket of sockets) {
      try {
        socket.destroy();
      } catch {
        /* expected: individual socket may already be destroyed during shutdown */
      }
    }
  };
  const closing = new Promise((resolve) => {
    try {
      server.close(() => resolve());
    } catch {
      resolve();
    }
    if (typeof server.closeIdleConnections === 'function') {
      try {
        server.closeIdleConnections();
      } catch {
        /* expected: closeIdleConnections may throw on already-closed servers */
      }
    }
    destroyTracked();
  });
  try {
    await withBoundedTimeout(
      closing,
      timeoutMs,
      `Local server did not close within ${timeoutMs}ms (sockets destroyed)`,
    );
  } finally {
    destroyTracked();
  }
}

/** Close a Playwright Browser within `timeoutMs`, falling back to `killTree(pid)`. */
export async function closeBrowserBounded(browser, timeoutMs = 20000) {
  if (!browser) return;
  const pid = typeof browser.process === 'function' ? browser.process()?.pid ?? null : null;
  try {
    await withBoundedTimeout(
      browser.close(),
      timeoutMs,
      `Browser close exceeded ${timeoutMs}ms`,
    );
  } catch (error) {
    if (pid) killTree(pid);
    throw error;
  }
}

/** Launch a Playwright Browser within `timeoutMs`; if timeout wins, reap any
 *  late-resolving Browser handle immediately so no Chromium process leaks. */
export async function launchBrowserBounded(launchFn, timeoutMs = 60000, message = `Browser launch exceeded ${timeoutMs}ms`) {
  let timedOut = false;
  const launchPromise = Promise.resolve().then(() => launchFn());
  launchPromise.then(
    (lateBrowser) => {
      if (timedOut && lateBrowser) {
        closeBrowserBounded(lateBrowser, 5000).catch(() => {
          const pid = typeof lateBrowser.process === 'function' ? lateBrowser.process()?.pid ?? null : null;
          if (pid) killTree(pid);
        });
      }
    },
    () => {
      // Launch rejection is already handled by the caller race.
    },
  );
  try {
    return await withBoundedTimeout(launchPromise, timeoutMs, message);
  } catch (error) {
    timedOut = true;
    throw error;
  }
}

/** Register idempotent `SIGINT`/`SIGTERM` handlers that await `cleanupFn(signal)` once.
 *  Returns an uninstall callback to detach listeners cleanly. */
export function installGracefulShutdown(cleanupFn, { signals = ['SIGINT', 'SIGTERM'], exit = true, exitCode = 0 } = {}) {
  let shuttingDown = false;
  const handlers = new Map();
  const run = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    try {
      await cleanupFn(signal);
    } finally {
      uninstall();
      if (exit) process.exit(exitCode);
    }
  };
  const uninstall = () => {
    for (const [sig, fn] of handlers) process.off(sig, fn);
    handlers.clear();
  };
  for (const sig of signals) {
    const fn = () => {
      run(sig).catch(() => {
        if (exit) process.exit(1);
      });
    };
    handlers.set(sig, fn);
    process.on(sig, fn);
  }
  return uninstall;
}
