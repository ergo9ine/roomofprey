#!/usr/bin/env node

// Offline export only: no provider API, process control or session resumption.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { auditPackConfig } from './pack-config.mjs';
import { auditWorkflowResult, unwrapWorkflowPayload } from './verify-result.mjs';

const sha = (value) => createHash('sha256').update(value).digest('hex');
const SHA256 = /^[a-f0-9]{64}$/;

export function recoverResult(bytes, { pack, inputPath, currentSource, observedAt } = {}) {
  const config = auditPackConfig(pack);
  const payload = unwrapWorkflowPayload(JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, '')));
  if (payload?.schema_version !== 3 || !Array.isArray(payload.surfaces)) throw new Error('Expected a full v3 Workflow result, not a notification excerpt or journal');
  if ((payload.pack ?? 1) !== pack) throw new Error(`Pack mismatch: expected ${pack}, got ${payload.pack ?? 1}`);
  const payloadSha = sha(JSON.stringify(payload));
  const audit = auditWorkflowResult(payload, config.dimensions.map((entry) => entry.key), {
    expectedPack: pack, currentSourceFingerprint: currentSource?.fingerprint ?? null,
  });
  const hasSeal = SHA256.test(payload.source_guard?.after || '');
  const currentFingerprint = currentSource?.fingerprint;
  const currentMatches = SHA256.test(currentFingerprint || '') && currentFingerprint === payload.source_guard?.before;
  if (sha(JSON.stringify(payload)) !== payloadSha) throw new Error('Result auditor mutated the original payload');
  return {
    recovery_schema_version: 1,
    recovery_kind: 'offline-workflow-output-export',
    recovery: {
      pack, input_path: inputPath ?? null, input_sha256: sha(bytes), input_bytes: bytes.length,
      original_payload_sha256: payloadSha, observed_at: observedAt ?? null,
      original_status: payload.status, original_after_recorded: hasSeal,
      current_matches_initial: Boolean(currentMatches), current_source: currentSource ?? null,
      limitation: 'A current matching fingerprint does not replace the missing original end-of-run seal. Provider verdicts are not main-agent confirmation.',
    },
    result: payload, // Preserve every original candidate, failed slot, vote and seal verbatim as data.
    independent_audit: audit,
  };
}

async function main() {
  const options = {};
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    const key = args[i];
    if (!['--input', '--root', '--pack', '--output'].includes(key) || !args[i + 1] || args[i + 1].startsWith('--') || options[key]) {
      throw new Error('usage: recover-workflow-result.mjs --input full-workflow.output --root frozen-worktree --pack 1|2|3|4 --output new-file.json');
    }
    options[key] = args[++i];
  }
  if (Object.keys(options).length !== 4) throw new Error('All of --input, --root, --pack and --output are required');
  const pack = Number(options['--pack']);
  auditPackConfig(pack);
  const input = resolve(options['--input']), output = resolve(options['--output']);
  const root = resolve(options['--root']);
  const toolRoot = dirname(fileURLToPath(import.meta.url));
  const toolFiles = ['recover-workflow-result.mjs', 'verify-result.mjs', 'pack-config.mjs', 'source-fingerprint.mjs'];
  const toolHashes = toolFiles.map((file) => sha(readFileSync(resolve(toolRoot, file))));
  const bytes = readFileSync(input);
  const currentSource = JSON.parse(execFileSync(process.execPath, [resolve(toolRoot, 'source-fingerprint.mjs'), '--root', root, '--pack', String(pack)], {
    encoding: 'utf8', windowsHide: true, maxBuffer: 256 * 1024 * 1024,
  }));
  const recovered = recoverResult(bytes, { pack, inputPath: input, currentSource, observedAt: new Date().toISOString() });
  if (sha(readFileSync(input)) !== sha(bytes)) throw new Error('Workflow input changed during export');
  if (JSON.stringify(toolHashes) !== JSON.stringify(toolFiles.map((file) => sha(readFileSync(resolve(toolRoot, file)))))) throw new Error('Recovery tools changed during export');
  recovered.recovery.tool_sha256 = Object.fromEntries(toolFiles.map((file, index) => [file, toolHashes[index]]));
  writeFileSync(output, `${JSON.stringify(recovered, null, 2)}\n`, { flag: 'wx' });
  process.stdout.write(`${JSON.stringify({ output, ...recovered.independent_audit, recovery: recovered.recovery }, null, 2)}\n`);
  process.exitCode = recovered.independent_audit.status === 'COMPLETE' ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => { console.error(error.message); process.exitCode = 2; });
}
