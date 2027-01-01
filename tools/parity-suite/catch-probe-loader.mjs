// Method ④ Node loader: installs the catch probe and instruments src/*.js
// at load time via node:module registerHooks. Load with:
//   node --import ./tools/parity-suite/catch-probe-loader.mjs <script>
// Set ROP_CATCH_PROBE_OUT to write the collector report JSON on exit.
import { mkdirSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCatchProbeCollector, transformCatchClauses } from './catch-probe-transform.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(HERE, '..', '..');
const SRC_PREFIX = `${REPO_ROOT.split('\\').join('/')}/src/`;

const collector = createCatchProbeCollector();
globalThis.__ropCatchProbeCollector = collector;
globalThis.__ropCatchProbe = (err, file, line, isExpected, isEmpty) => {
  collector.record(err, file, line, isExpected, isEmpty);
};

function toPosix(p) {
  return p.split('\\').join('/');
}

function relPathInsideSrc(absPath) {
  const normalized = toPosix(absPath);
  if (!normalized.startsWith(SRC_PREFIX) || !normalized.endsWith('.js')) return null;
  return toPosix(relative(REPO_ROOT, absPath));
}

function decodeSource(source) {
  if (typeof source === 'string') return source;
  if (source instanceof Uint8Array) return new TextDecoder().decode(source);
  return null;
}

registerHooks({
  // registerHooks load hooks run in-thread and must be synchronous:
  // nextLoad returns its result directly (awaiting it yields a promise
  // whose `source` is undefined and fails hook validation).
  load(url, context, nextLoad) {
    if (!url.startsWith('file://')) return nextLoad(url, context);
    let absPath;
    try {
      absPath = fileURLToPath(url);
    } catch {
      return nextLoad(url, context);
    }
    const relPath = relPathInsideSrc(absPath);
    if (relPath === null) return nextLoad(url, context);
    const loaded = nextLoad(url, context);
    const src = decodeSource(loaded?.source);
    if (src === null) return loaded;
    const transformed = transformCatchClauses(src, relPath);
    if (transformed.parseError !== null) return loaded;
    return { ...loaded, source: transformed.code };
  },
});

function writeProbeReport() {
  const out = process.env.ROP_CATCH_PROBE_OUT;
  if (!out) return;
  try {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, `${JSON.stringify(collector.report(), null, 2)}\n`);
  } catch (err) {
    /* expected: probe output write failure must not mask the process exit path */
    process.stderr.write(`catch-probe: failed to write ${out}: ${String(err?.message ?? err)}\n`);
  }
}

process.on('exit', writeProbeReport);
