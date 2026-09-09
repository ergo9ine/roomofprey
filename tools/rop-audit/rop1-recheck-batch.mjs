#!/usr/bin/env node
// Bounded PROCESS parallelism for personally reviewed Pack1 audit tools.
// Never launches agents, providers, browsers or a new proxy workflow.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';

const HERE = dirname(fileURLToPath(import.meta.url));
const sha = value => createHash('sha256').update(value).digest('hex');
// Start the measured long jobs first; runAuditPool still returns rows in this
// declared order. The byte corpus worker runs alongside the behavioral tools.
export const PACK1_AUDITS = Object.freeze(['slate-render', 'assets', 'lock-hold', 'slate-touch', 'cursor', 'byte-corpus',
  'checkpoint', 'dialogue-choice', 'room-visibility', 'mini-lifecycle', 'opening-resource', 'mini-art', 'audio',
  'menu-return', 'room-effects', 'notebook-items', 'vm-boundaries', 'font', 'steam-clock', 'input', 'title-policy',
  'mini-exit', 'npc', 'minigame', 'mini-popup', 'clock-lifecycle']);

export function adaptPack1LegacyArtifact(name, result) {
  const legacy = name === 'minigame' && result.pack === undefined && result.audit_kind === 'rop1-minigame-native-derived-finite-domains'
    && result.native_sha256 === 'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930';
  return { result: legacy ? { ...result, pack: 1 } : result, legacy };
}

export async function runAuditPool(jobs, concurrency, invoke) {
  assert.ok(Number.isInteger(concurrency) && concurrency >= 1 && concurrency <= 4, 'Workers must be1..4');
  assert.ok(Array.isArray(jobs) && new Set(jobs).size === jobs.length, 'Unique jobs required');
  let cursor = 0; const results = new Array(jobs.length);
  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, async () => {
    while (cursor < jobs.length) {
      const i = cursor++;
      try { results[i] = { job: jobs[i], value: await invoke(jobs[i], i) }; }
      catch (error) { results[i] = { job: jobs[i], error: String(error.stack ?? error) }; }
    }
  }));
  return results;
}

export function inspectAuditArtifact(result, exitCode, fingerprint) {
  assert.ok(result && result.pack === 1, 'Pack1 result required');
  assert.equal(typeof result.status, 'string');
  const before = result.source_before?.fingerprint, after = result.source_after?.fingerprint;
  assert.match(before ?? '', /^[0-9a-f]{64}$/); assert.match(after ?? '', /^[0-9a-f]{64}$/);
  const sealed = before === after && before === fingerprint;
  // An exit1 known difference is evidence, never a infrastructure PASS or loss.
  // Unknown statuses and review-needed results remain visible as unaccepted.
  const supported = ['DIFFERENCES_FOUND', 'CHECKED_DOMAINS_MATCH'].includes(result.status);
  const exitConsistent = result.status === 'DIFFERENCES_FOUND' ? exitCode === 1 : result.status === 'CHECKED_DOMAINS_MATCH' ? exitCode === 0 : false;
  const explicitlyUnchanged = Object.entries(result).filter(([k]) => k.endsWith('_unchanged')).every(([, value]) => value === true);
  return { status: result.status, sealed, accepted_scoped_result: Boolean(sealed && supported && exitConsistent && explicitlyUnchanged),
    before, after, summary: result.summary ?? null, not_checked: result.not_checked ?? [],
    scope: 'Accepted means a sealed result for this tool only, not whole Pack1 parity or absence of defects' };
}

function fingerprint(root) {
  return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'],
    { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
}
function child(script, args, cwd) {
  return new Promise((done, reject) => {
    const processHandle = spawn(process.execPath, [script, ...args], { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '', overflow = false;
    const collect = channel => data => {
      if (channel === 'stdout') stdout += data.toString('utf8'); else stderr += data.toString('utf8');
      if (stdout.length + stderr.length > 32 * 1024 * 1024) { overflow = true; processHandle.kill(); }
    };
    processHandle.stdout.on('data', collect('stdout')); processHandle.stderr.on('data', collect('stderr'));
    processHandle.on('error', reject); processHandle.on('close', (exitCode, signal) => done({ exitCode, signal, stdout, stderr, overflow }));
  });
}

export async function runRecheckBatch(root, outputDir, concurrency = 3) {
  root = resolve(root); outputDir = resolve(outputDir);
  if (existsSync(outputDir)) throw new Error('Refusing existing batch output directory');
  const names = PACK1_AUDITS.map(name => `rop1-${name}-fast-audit.mjs`);
  const hashes = names.map(name => sha(readFileSync(resolve(HERE, name)))), runnerHash = sha(readFileSync(fileURLToPath(import.meta.url)));
  const started = performance.now(), before = fingerprint(root); mkdirSync(outputDir);
  const rows = await runAuditPool(PACK1_AUDITS, concurrency, async (name, index) => {
    const output = resolve(outputDir, `${name}.json`), script = resolve(HERE, names[index]);
    const start = performance.now(), run = await child(script, ['--root', root, '--output', output], root);
    writeFileSync(resolve(outputDir, `${name}.stdout.log`), run.stdout, { flag: 'wx' });
    writeFileSync(resolve(outputDir, `${name}.stderr.log`), run.stderr, { flag: 'wx' });
    let evidence;
    if (!run.overflow && run.signal === null && existsSync(output)) {
      const bytes = readFileSync(output), result = JSON.parse(bytes);
      const adapted = adaptPack1LegacyArtifact(name, result), legacy = adapted.legacy;
      evidence = { ...inspectAuditArtifact(adapted.result, run.exitCode, before.fingerprint),
        legacy_pack1_schema_adapter: legacy, artifact_sha256: sha(bytes) };
    } else evidence = { status: 'MISSING_OR_INTERRUPTED_RESULT', accepted_scoped_result: false };
    return { output: basename(output), exit_code: run.exitCode, signal: run.signal, overflow: run.overflow,
      duration_ms: Math.round(performance.now() - start), script_sha256: hashes[index], ...evidence };
  });
  const after = fingerprint(root), unchanged = runnerHash === sha(readFileSync(fileURLToPath(import.meta.url))) && names.every((name, i) => hashes[i] === sha(readFileSync(resolve(HERE, name))));
  const accepted = rows.filter(row => row.value?.accepted_scoped_result).length;
  const summary = { planned: names.length, recorded: rows.filter(row => row.value).length, accepted_scoped_results: accepted,
    unaccepted_results: names.length - accepted, workers: concurrency, processes_finished: true };
  const sealed = before.fingerprint === after.fingerprint && unchanged;
  const result = { schema_version: 1, pack: 1, audit_kind: 'personally-reviewed-tools-process-parallel-recheck',
    status: sealed && accepted === names.length ? 'SCOPED_RESULTS_RECORDED' : 'INCOMPLETE', full_pack_parity: 'NOT_PROVEN',
    source_before: before, source_after: after, tools_unchanged: unchanged, runner_sha256: runnerHash, summary, rows,
    not_checked: ['This reruns declared scopes; it never closes the remaining coverage ledger or converts old scope limitations into full parity',
      'No original Android/native CPU, physical display/audio, browser or proxy/agent work is launched'], duration_ms: Math.round(performance.now() - started) };
  writeFileSync(resolve(outputDir, 'batch.json'), JSON.stringify(result, null, 2) + '\n', { flag: 'wx' }); return result;
}

async function main() {
  let root = process.cwd(), output, workers = 3; const args = process.argv.slice(2), seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const key = args[i]; if (!['--root', '--output-dir', '--workers'].includes(key) || seen.has(key) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('Usage: --root PATH --output-dir NEW_DIRECTORY --workers1..4');
    seen.add(key); const value = args[++i]; if (key === '--root') root = value; else if (key === '--output-dir') output = value; else workers = Number(value);
  }
  assert.ok(output, 'New --output-dir required'); assert.ok(Number.isInteger(workers) && workers >= 1 && workers <= 4);
  const r = await runRecheckBatch(root, output, workers); console.log(JSON.stringify({ output, status: r.status, summary: r.summary, duration_ms: r.duration_ms }, null, 2));
  process.exitCode = r.status === 'SCOPED_RESULTS_RECORDED' ? 0 : 2;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
