#!/usr/bin/env node
// CLI for scoped ARM32 vs product comparisons and native-only diagnostics.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PATCH_MODES,
  compareStep,
  injectCanaryMutation,
} from './comparator.mjs';
import {
  generateActionTrace,
  runSeededFuzz,
  runTraceEpisode,
} from './fuzzer.mjs';
import { shrinkTrace, writeReproducer } from './shrinker.mjs';
import { DiffWorkerClient, REPO_ROOT } from './worker-client.mjs';

const USAGE = [
  'tools/diff-harness — ARM32 differential replay and native diagnostics',
  'Usage:',
  '  node tools/diff-harness/cli.mjs --pack <1..4> [options]',
  'Options:',
  '  --pack <1..4>               Target game pack (default: 1)',
  '  --mode <strict-original|patched>  Comparator mode (default: strict-original)',
  '  --cursor-camera             Compare Pack 1 ARM32 and web VM on curated cursor/camera traces',
  '  --native-replay             Run each seeded input twice on ARM32 to check determinism',
  '  --seeds <N>                 Native replay episodes (default: 3)',
  '  --steps <M>                 Steps per episode (default: 15)',
  '  --seed-start <S>            Starting mulberry32 seed (default: 1)',
  '  --canary                    Native replay with injected state/pixel faults and shrinker checks',
  '  --probe                     Native boot and snapshot/restore timing',
  '  --fast-draws                Stub leaf blitters on Pack 4 for draw-list-only speed',
  '  --out <FILE>                Write JSON report/reproducer to path',
  '  --json                      Print full JSON report to stdout',
  '  --help, -h                  Show this help',
  'Seeded ARM32 vs web replay is unavailable without an independent product JS driver.',
].join('\n');

export function parseCliArgs(argv) {
  const opts = {
    pack: 1,
    mode: 'strict-original',
    seeds: 3,
    steps: 15,
    seedStart: 1,
    canary: false,
    probe: false,
    cursorCamera: false,
    nativeReplay: false,
    fastDraws: false,
    out: null,
    json: false,
    help: false,
  };
  let seededOptions = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const readInt = (flag, min, max = Number.MAX_SAFE_INTEGER) => {
      const val = Number(argv[++i]);
      if (!Number.isInteger(val) || val < min || val > max) {
        throw new RangeError(`${flag} must be an integer in ${min}..${max}`);
      }
      return val;
    };
    if (arg === '--pack') opts.pack = readInt('--pack', 1, 4);
    else if (arg === '--mode') {
      opts.mode = argv[++i];
      if (!PATCH_MODES.includes(opts.mode)) {
        throw new RangeError(`--mode must be one of ${PATCH_MODES.join(', ')}`);
      }
    } else if (arg === '--seeds') {
      opts.seeds = readInt('--seeds', 1, 10000);
      seededOptions = true;
    } else if (arg === '--steps') {
      opts.steps = readInt('--steps', 1, 10000);
      seededOptions = true;
    } else if (arg === '--seed-start') {
      opts.seedStart = readInt('--seed-start', 0);
      seededOptions = true;
    } else if (arg === '--canary') opts.canary = true;
    else if (arg === '--probe') opts.probe = true;
    else if (arg === '--cursor-camera') opts.cursorCamera = true;
    else if (arg === '--native-replay') opts.nativeReplay = true;
    else if (arg === '--fast-draws') opts.fastDraws = true;
    else if (arg === '--out') {
      const path = argv[++i];
      if (!path || path.startsWith('--')) throw new RangeError('--out requires a file path');
      opts.out = resolve(REPO_ROOT, path);
    } else if (arg === '--json') opts.json = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else throw new RangeError(`Unknown argument: ${arg}`);
  }
  if ([opts.canary, opts.probe, opts.cursorCamera, opts.nativeReplay].filter(Boolean).length > 1) {
    throw new RangeError('Choose one of --cursor-camera, --native-replay, --canary, or --probe');
  }
  if ((opts.cursorCamera || opts.canary || opts.probe) && seededOptions) {
    throw new RangeError('Seeded options require a seeded comparison or --native-replay');
  }
  if (opts.cursorCamera && (opts.pack !== 1 || opts.fastDraws)) {
    throw new RangeError('--cursor-camera requires Pack 1 and exact drawing mode');
  }
  if (opts.nativeReplay && opts.mode !== 'strict-original') {
    throw new RangeError('--native-replay requires strict-original comparison');
  }
  return opts;
}

export async function runCanaryVerification(worker, pack, mode) {
  const boot = await worker.boot(pack, { include_fb: true, fast_draws: false });
  const snap = await worker.snapshot('canary-base');
  const firstStep = await worker.step({ kind: 'tick' }, { includeFb: true });
  const restore = await worker.restore('canary-base');
  const replayStep = await worker.step({ kind: 'tick' }, { includeFb: true });

  const baselineCmp = compareStep(firstStep, replayStep, { mode });
  if (!baselineCmp.ok) {
    throw new Error('Canary baseline determinism failed after snapshot/restore');
  }

  // Canary 1: 1-bit state mutation
  const stateFault = injectCanaryMutation(replayStep, 'state-1bit');
  const stateCmp = compareStep(firstStep, stateFault.mutated, { mode });

  // Canary 2: 1-pixel RGB565 framebuffer mutation
  const pixelFault = injectCanaryMutation(replayStep, 'pixel-1px');
  const pixelCmp = compareStep(firstStep, pixelFault.mutated, { mode });

  // Canary 3: Approved patch explanation check in `patched` mode
  const patchedPixelObs = structuredClone(pixelFault.mutated);
  patchedPixelObs.patchFired = [{ id: 'ROP1-B140', site: 'canary-birth-arrow' }];
  const patchedExplainedCmp = compareStep(firstStep, patchedPixelObs, { mode: 'patched' });

  // Canary 4: Delta-debugging shrinker on a 24-step trace where a specific key triggers divergence
  const rawTrace = generateActionTrace(1337, 24, { pack });
  const triggerAction = { kind: 'key', code: 53, dt_ms: 55, canaryTrigger: true };
  rawTrace[15] = triggerAction;

  const repro = await shrinkTrace(
    rawTrace,
    async (candidate) => {
      await worker.restore('canary-base');
      for (const act of candidate) {
        const obs = await worker.step(act, { includeFb: false });
        if (act.canaryTrigger) {
          const fault = injectCanaryMutation(obs, 'state-1bit');
          const cmp = compareStep(obs, fault.mutated, { mode: 'strict-original' });
          return { failed: !cmp.ok, divergence: cmp };
        }
      }
      return { failed: false, divergence: null };
    },
    { maxSteps: 10, matchChannel: 'state' },
  );

  const ok = Boolean(
    restore.elapsed_ms < 500
    && baselineCmp.ok
    && !stateCmp.ok
    && stateCmp.channels.state.diffs.some((d) => d.differingBits === 1)
    && !pixelCmp.ok
    && pixelCmp.channels.visual.pixelSummary?.different_pixels === 1
    && patchedExplainedCmp.ok
    && patchedExplainedCmp.explainedDiffs.length > 0
    && repro.withinTarget
    && repro.shrunkLength <= 10,
  );

  return {
    ok,
    comparison: 'native-canary',
    full_pack_parity: 'NOT_PROVEN',
    pack,
    mode,
    bootMs: boot.boot_ms,
    snapshotMs: snap.elapsed_ms,
    snapshotBytes: snap.bytes,
    restoreMs: restore.elapsed_ms,
    checks: {
      restoreUnder500ms: restore.elapsed_ms < 500,
      deterministicReplay: baselineCmp.ok,
      state1BitDetected: !stateCmp.ok && stateCmp.channels.state.diffs.some((d) => d.differingBits === 1),
      pixel1PxDetected: !pixelCmp.ok && pixelCmp.channels.visual.pixelSummary?.different_pixels === 1,
      patchedModeExplainsApprovedDelta: patchedExplainedCmp.ok && patchedExplainedCmp.explainedDiffs.length > 0,
      shrinkerReducedToMax10: repro.withinTarget && repro.shrunkLength <= 10,
    },
    shrinker: {
      originalLength: repro.originalLength,
      shrunkLength: repro.shrunkLength,
      attempts: repro.attempts,
      elapsedMs: repro.elapsedMs,
    },
    reproducer: repro,
  };
}

export async function runCli(argv = process.argv.slice(2)) {
  const opts = parseCliArgs(argv);
  if (opts.help) {
    console.log(USAGE);
    return { code: 0, report: null };
  }

  if (opts.cursorCamera) {
    try {
      const output = opts.out ?? join(mkdtempSync(join(tmpdir(), 'rop1-cursor-camera-')), 'report.json');
      const { runCursorCameraAudit } = await import('../rop-audit/rop1-cursor-camera-cpu-audit.mjs');
      const report = await runCursorCameraAudit(REPO_ROOT, output, { mode: opts.mode });
      if (opts.json) console.log(JSON.stringify({ ...report, output }, null, 2));
      else console.log('Pack 1 ARM32/web cursor and camera [' + report.mode + ']: ' + report.status
        + ' (' + report.summary.equal + '/' + report.summary.states + ' states match; evidence=' + output + ')');
      return { code: report.status === 'INCOMPLETE' ? 2 : report.ok ? 0 : 1, report };
    } catch (error) {
      const report = { ok: false, status: 'INCOMPLETE', comparison: 'native-vs-js', pack: 1,
        mode: opts.mode, full_pack_parity: 'NOT_PROVEN', reason: error.message };
      if (opts.json) console.log(JSON.stringify(report, null, 2));
      else console.error('Pack 1 ARM32/web cursor and camera: ' + report.status + ': ' + report.reason);
      return { code: 2, report };
    }
  }

  if (!opts.canary && !opts.probe && !opts.nativeReplay) {
    const report = {
      ok: false,
      status: 'UNAVAILABLE',
      comparison: 'native-vs-js',
      full_pack_parity: 'NOT_PROVEN',
      pack: opts.pack,
      mode: opts.mode,
      seeds: opts.seeds,
      seedStart: opts.seedStart,
      steps: opts.steps,
      reason: 'No independent product JS driver for seeded ARM32 differential replay. '
        + (opts.pack === 1 ? 'Use --cursor-camera for the scoped ARM32/web VM comparison. ' : '')
        + 'Use --native-replay to check native determinism.',
    };
    if (opts.out) writeReproducer(opts.out, report);
    if (opts.json) console.log(JSON.stringify(report, null, 2));
    else console.error('Seeded ARM32/web replay [pack=' + opts.pack + ']: ' + report.status + ': ' + report.reason);
    return { code: 2, report };
  }

  const worker = new DiffWorkerClient({ root: REPO_ROOT });
  const onSignal = () => {
    worker.close().finally(() => process.exit(130));
  };
  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);

  try {
    let report;
    if (opts.canary) {
      report = await runCanaryVerification(worker, opts.pack, opts.mode);
    } else if (opts.probe) {
      const boot = await worker.boot(opts.pack, { fast_draws: opts.fastDraws });
      const snap = await worker.snapshot('probe');
      const stepObs = await worker.step({ kind: 'tick' }, { includeFb: false });
      const restore = await worker.restore('probe');
      report = {
        ok: restore.elapsed_ms < 500,
        comparison: 'native-probe',
        full_pack_parity: 'NOT_PROVEN',
        pack: opts.pack,
        mode: opts.mode,
        bootMs: boot.boot_ms,
        snapshotMs: snap.elapsed_ms,
        snapshotBytes: snap.bytes,
        restoreMs: restore.elapsed_ms,
        elfSha256: boot.elf_sha256,
        vfsRecords: boot.vfs_records,
        screen: boot.screen,
        stepFbSha: stepObs.visual.framebuffer_sha256,
      };
    } else {
      const boot = await worker.boot(opts.pack, { fast_draws: opts.fastDraws });
      const snap = await worker.snapshot('boot');
      const fuzz = await runSeededFuzz(worker, {
        pack: opts.pack,
        snapshotName: 'boot',
        seeds: opts.seeds,
        seedStart: opts.seedStart,
        steps: opts.steps,
        mode: opts.mode,
        nativeReplay: true,
      });
      report = {
        ok: fuzz.diverged === 0,
        full_pack_parity: 'NOT_PROVEN',
        pack: opts.pack,
        mode: opts.mode,
        bootMs: boot.boot_ms,
        snapshotMs: snap.elapsed_ms,
        ...fuzz,
      };
    }

    if (opts.out) {
      writeReproducer(opts.out, report);
    }

    if (opts.json) {
      console.log(JSON.stringify(report, null, 2));
    } else if (opts.canary) {
      console.log(
        `diff-harness native canary [pack=${opts.pack} mode=${opts.mode}]: ${report.ok ? 'PASS' : 'FAIL'} `
        + `(boot=${report.bootMs}ms snap=${report.snapshotMs}ms restore=${report.restoreMs}ms `
        + `state1bit=${report.checks.state1BitDetected} px1=${report.checks.pixel1PxDetected} `
        + `shrink=${report.shrinker.originalLength}->${report.shrinker.shrunkLength} in ${report.shrinker.attempts} tries)`,
      );
    } else if (opts.probe) {
      console.log(
        `diff-harness native probe [pack=${opts.pack}]: ${report.ok ? 'PASS' : 'FAIL'} `
        + `(boot=${report.bootMs}ms snap=${report.snapshotMs}ms restore=${report.restoreMs}ms `
        + `vfs=${report.vfsRecords} screen=${report.screen.width}x${report.screen.height})`,
      );
    } else {
      console.log(
        `diff-harness native determinism [pack=${opts.pack} mode=${opts.mode}]: ${report.ok ? 'PASS' : 'FAIL'} `
        + `(seeds=${report.passed}/${report.seeds} steps=${report.steps} maxRestore=${report.maxRestoreMs}ms)`,
      );
    }
    return { code: report.ok ? 0 : 1, report };
  } finally {
    process.removeListener('SIGINT', onSignal);
    process.removeListener('SIGTERM', onSignal);
    await worker.close();
  }
}

export { runTraceEpisode };

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    const { code } = await runCli(process.argv.slice(2));
    process.exitCode = code;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
