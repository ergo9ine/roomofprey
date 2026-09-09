import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  ROP1_DIMENSIONS,
  auditWorkflowResult,
  unwrapWorkflowPayload,
} from '../tools/rop-audit/verify-result.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WORKFLOW = join(ROOT, 'tools', 'rop-audit', 'rop1-full-audit.workflow.js');
const FINGERPRINT = 'a'.repeat(64);

function loadWorkflow() {
  const source = readFileSync(WORKFLOW, 'utf8').replace(/^export const meta =/m, 'const meta =');
  return new Function(
    `return async function workflow({ agent, parallel, log }) {\n${source}\n}`,
  )();
}

function finding(index, severity = 'minor') {
  return {
    id: `finding-${index}`,
    title: `Finding ${index}`,
    category: 'native-divergence',
    severity,
    difference: 'native and port differ',
    native_evidence: 'Native_fn @0x1000',
    port_evidence: 'src/example.js:1',
    player_visible: 'model only',
    confidence: 'high',
    already_known: 'new',
  };
}

function emptySurface(dimension) {
  return {
    dimension,
    title: dimension,
    finder_status: 'COMPLETE',
    finder_attempts: 1,
    finder_error: '',
    source_before: FINGERPRINT,
    source_after: FINGERPRINT,
    coverage: { checked: [], not_checked: [] },
    duplicate_finding_ids: [],
    findings: [],
    verification_planned: 0,
    verification_completed: 0,
    verification_failed: 0,
  };
}

function completePayload() {
  return {
    schema_version: 2,
    status: 'COMPLETE',
    summary: {
      status: 'COMPLETE',
      expected_surfaces: ROP1_DIMENSIONS.length,
      surfaces: ROP1_DIMENSIONS.length,
      failed_surfaces: 0,
      reported_findings: 0,
      verification_planned: 0,
      verification_completed: 0,
      verification_failed: 0,
      duplicate_finding_ids: 0,
      source_fingerprints: [FINGERPRINT],
      confirmed: 0,
      refuted: 0,
      uncertain: 0,
    },
    surfaces: ROP1_DIMENSIONS.map(emptySurface),
    confirmed: [],
    uncertain: [],
    unverified: [],
    refuted: [],
    coverage: [],
  };
}

test('project workflow is self-contained, bounded, and syntactically valid in a workflow wrapper', () => {
  const source = readFileSync(WORKFLOW, 'utf8');
  assert.doesNotMatch(source, /C:\/Users\/|AppData|scratchpad\/nat1\.py/i);
  assert.match(source, /const FINDER_WORKERS = 4/);
  assert.match(source, /const VERIFIER_WORKERS = 4/);
  assert.match(source, /const VERIFIER_BATCH_SIZE = 4/);
  assert.doesNotMatch(source, /res\.findings\.slice\(0, 12\)/);
  assert.doesNotMatch(source, /findings:\s*\{[\s\S]{0,120}maxItems:/);
  assert.match(source, /verification_status/);
  assert.match(source, /source_fingerprints/);
  for (const dimension of ROP1_DIMENSIONS) assert.match(source, new RegExp(`key: '${dimension}'`));

  assert.doesNotThrow(() => loadWorkflow());
});

test('Windows checkout keeps workflow source free of CR control characters', () => {
  const path = 'tools/rop-audit/rop1-full-audit.workflow.js';
  const checkout = spawnSync('git', ['-c', 'core.autocrlf=true', 'cat-file', '--filters', `HEAD:${path}`], {
    cwd: ROOT,
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.equal(checkout.status, 0, checkout.stderr);
  assert.ok(checkout.stdout.includes('\n'), 'exercise a multiline workflow');
  assert.doesNotMatch(checkout.stdout, /[\u0000-\u0008\u000b-\u001f\u007f]/,
    'Workflow scriptPath input must remain valid after checkout, not just in the Git blob');
});

test('workflow schedules all fourteen findings and retries without losing a slot', async () => {
  const workflow = loadWorkflow();
  const calls = [];
  const result = await workflow({
    log() {},
    parallel: (tasks) => Promise.all(tasks.map((task) => task())),
    async agent(_prompt, options) {
      calls.push(options.label);
      const base = options.label.replace(/:try-\d+$/, '');
      if (base.startsWith('snapshot:')) return { fingerprint: FINGERPRINT };
      if (base.startsWith('audit:')) {
        return {
          findings: base === 'audit:vm-functions' ? Array.from({ length: 14 }, (_, i) => finding(i)) : [],
          coverage: { checked: ['stub'], not_checked: [] },
        };
      }
      if (base === 'verify:primary:vm-functions:0' && options.label.endsWith(':try-1')) return null;
      const ids = [..._prompt.matchAll(/"id": "(finding-\d+)"/g)].map((match) => match[1]);
      return {
        verdicts: ids.map((id) => ({
          id,
          verdict: 'CONFIRMED',
          reason: 'stub verification',
          correction: '',
          severity_override: 'none',
        })),
      };
    },
  });
  assert.equal(result.status, 'COMPLETE');
  assert.equal(result.summary.reported_findings, 14);
  assert.equal(result.summary.verification_planned, 14);
  assert.equal(result.summary.verification_completed, 14);
  assert.equal(result.summary.verification_failed, 0);
  assert.equal(result.confirmed.length, 14);
  assert.equal(result.summary.primary_verifier_batches, 4);
  assert.equal(result.summary.secondary_verifier_batches, 0);
  assert.equal(result.summary.agent_calls_planned, 27);
  assert.equal(calls.filter((label) => label.startsWith('verify:')).length, 5);
  assert.equal(auditWorkflowResult(result).status, 'COMPLETE');
  assert.equal(auditWorkflowResult(result, ROP1_DIMENSIONS, { currentSourceFingerprint: FINGERPRINT }).status, 'COMPLETE');
  const wrongId = structuredClone(result);
  wrongId.surfaces[0].findings[0].verification_votes[0].verdict.id = 'another-finding';
  const wrongIdAudit = auditWorkflowResult(wrongId);
  assert.equal(wrongIdAudit.status, 'INCOMPLETE');
  assert.equal(wrongIdAudit.counts.confirmed, 13);
  assert.ok(wrongIdAudit.errors.some((error) => error.includes('verdict id does not match finding')));
  const staleAudit = auditWorkflowResult(result, ROP1_DIMENSIONS, { currentSourceFingerprint: 'b'.repeat(64) });
  assert.equal(staleAudit.status, 'INCOMPLETE');
  assert.ok(staleAudit.errors.some((error) => error.includes('does not match audited source')));
});

test('workflow preserves a permanently failed verifier as INCOMPLETE', async () => {
  const workflow = loadWorkflow();
  const result = await workflow({
    log() {},
    parallel: (tasks) => Promise.all(tasks.map((task) => task())),
    async agent(_prompt, options) {
      const base = options.label.replace(/:try-\d+$/, '');
      if (base.startsWith('snapshot:')) return { fingerprint: FINGERPRINT };
      if (base.startsWith('audit:')) {
        return {
          findings: base === 'audit:vm-functions' ? [finding(0)] : [],
          coverage: { checked: ['stub'], not_checked: [] },
        };
      }
      return null;
    },
  });
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.summary.verification_planned, 1);
  assert.equal(result.summary.verification_completed, 0);
  assert.equal(result.summary.verification_failed, 1);
  assert.equal(result.unverified.length, 1);
  assert.equal(result.unverified[0].verification_status, 'FAILED');
  assert.equal(auditWorkflowResult(result).status, 'INCOMPLETE');
});

test('unfinished or empty finder coverage makes the run incomplete', async () => {
  const workflow = loadWorkflow();
  const result = await workflow({
    log() {},
    parallel: (tasks) => Promise.all(tasks.map((task) => task())),
    async agent(_prompt, options) {
      const base = options.label.replace(/:try-\d+$/, '');
      if (base.startsWith('snapshot:')) return { fingerprint: FINGERPRINT };
      if (base.startsWith('audit:')) {
        return {
          findings: [],
          coverage: base === 'audit:vm-functions'
            ? { checked: ['some opcodes'], not_checked: ['remaining opcodes'] }
            : { checked: ['complete stub'], not_checked: [] },
        };
      }
      throw new Error('no verifier should run for an empty finding set');
    },
  });
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.surfaces[0].finder_status, 'PARTIAL');
  const audit = auditWorkflowResult(result);
  assert.equal(audit.status, 'INCOMPLETE');
  assert.ok(audit.errors.some((error) => error.includes('coverage.not_checked')));
});

test('blocker and major findings require an independent agreeing second vote', async () => {
  const workflow = loadWorkflow();
  const result = await workflow({
    log() {},
    parallel: (tasks) => Promise.all(tasks.map((task) => task())),
    async agent(prompt, options) {
      const base = options.label.replace(/:try-\d+$/, '');
      if (base.startsWith('snapshot:')) return { fingerprint: FINGERPRINT };
      if (base.startsWith('audit:')) {
        return {
          findings: base === 'audit:vm-functions' ? [finding(0, 'major')] : [],
          coverage: { checked: ['stub'], not_checked: [] },
        };
      }
      const id = /"id": "(finding-\d+)"/.exec(prompt)?.[1];
      return {
        verdicts: [{
          id,
          verdict: base.startsWith('verify:secondary:') ? 'REFUTED' : 'CONFIRMED',
          reason: 'independent stub verification',
          correction: '',
          severity_override: 'none',
        }],
      };
    },
  });
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.summary.dual_verification_findings, 1);
  assert.equal(result.summary.verification_disagreements, 1);
  assert.equal(result.summary.primary_verifier_batches, 1);
  assert.equal(result.summary.secondary_verifier_batches, 1);
  assert.equal(result.unverified[0].verification_status, 'DISAGREEMENT');
  const audit = auditWorkflowResult(result);
  assert.equal(audit.status, 'INCOMPLETE');
  assert.ok(audit.errors.some((error) => error.includes('independent votes disagree')));
  assert.equal(audit.counts.confirmed, 0);
  assert.equal(audit.counts.refuted, 0);
});

test('failed high-risk second votes never inflate confirmed totals, even if COMPLETE is forged', async () => {
  const result = await loadWorkflow()({
    log() {}, parallel: (tasks) => Promise.all(tasks.map((task) => task())),
    async agent(_prompt, options) {
      const base = options.label.replace(/:try-\d+$/, '');
      if (base.startsWith('snapshot:')) return { fingerprint: FINGERPRINT };
      if (base.startsWith('audit:')) return {
        findings: base === 'audit:vm-functions' ? [finding(0, 'major')] : [],
        coverage: { checked: ['stub'], not_checked: [] },
      };
      if (base.startsWith('verify:secondary:')) return null;
      return { verdicts: [{ id: 'finding-0', verdict: 'CONFIRMED', reason: 'primary only', correction: '', severity_override: 'none' }] };
    },
  });
  const audit = auditWorkflowResult(result);
  assert.equal(audit.status, 'INCOMPLETE');
  assert.equal(audit.counts.confirmed, 0);
  assert.equal(audit.counts.verification_completed, 0);
  assert.equal(audit.counts.verification_failed, 1);
  assert.equal(audit.counts.verification_votes_completed, 1);
  assert.ok(!audit.errors.some((error) => /summary.confirmed|top-level confirmed count|independent votes disagree/.test(error)));
  result.surfaces[0].findings[0].verification_status = 'COMPLETE';
  const forged = auditWorkflowResult(result);
  assert.equal(forged.counts.confirmed, 0);
  assert.equal(forged.counts.verification_completed, 0);
  assert.ok(forged.errors.some((error) => error.includes('claimed COMPLETE')));
});

test('missing post-run fingerprint is UNVERIFIED, not evidence of source drift', async () => {
  const run = (after) => loadWorkflow()({
    log() {}, parallel: (tasks) => Promise.all(tasks.map((task) => task())),
    async agent(_prompt, options) {
      const base = options.label.replace(/:try-\d+$/, '');
      if (base === 'snapshot:before') return { fingerprint: FINGERPRINT };
      if (base === 'snapshot:after') return after === null ? null : { fingerprint: after };
      return { findings: [], coverage: { checked: ['stub'], not_checked: [] } };
    },
  });
  const missing = await run(null);
  assert.equal(missing.source_guard.status, 'SOURCE_UNVERIFIED');
  const missingAudit = auditWorkflowResult(missing);
  assert.equal(missingAudit.status, 'INCOMPLETE');
  assert.equal(missingAudit.counts.source_guard_comparison, 'UNVERIFIED');
  assert.ok(!missingAudit.errors.includes('source guard detected drift'));
  const changed = await run('b'.repeat(64));
  assert.equal(changed.source_guard.status, 'SOURCE_DRIFT');
  const changedAudit = auditWorkflowResult(changed);
  assert.equal(changedAudit.counts.source_guard_comparison, 'DIFFERENT');
  assert.ok(changedAudit.errors.includes('source guard detected drift'));
});

test('batched verifier omissions are retained and fail closed', async () => {
  const workflow = loadWorkflow();
  const result = await workflow({
    log() {},
    parallel: (tasks) => Promise.all(tasks.map((task) => task())),
    async agent(prompt, options) {
      const base = options.label.replace(/:try-\d+$/, '');
      if (base.startsWith('snapshot:')) return { fingerprint: FINGERPRINT };
      if (base.startsWith('audit:')) {
        return {
          findings: base === 'audit:vm-functions' ? [finding(0), finding(1)] : [],
          coverage: { checked: ['stub'], not_checked: [] },
        };
      }
      const firstId = /"id": "(finding-\d+)"/.exec(prompt)?.[1];
      return {
        verdicts: [{
          id: firstId,
          verdict: 'CONFIRMED',
          reason: 'only one result returned',
          correction: '',
          severity_override: 'none',
        }],
      };
    },
  });
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.summary.verification_completed, 1);
  assert.equal(result.summary.verification_failed, 1);
  assert.equal(result.verification_batches[0].status, 'FAILED');
  assert.ok(result.verification_batches[0].errors.some((error) => error.includes('missing verdict for finding-1')));
  assert.equal(auditWorkflowResult(result).status, 'INCOMPLETE');
});

test('historical 130-finding distribution plans 76 calls and dual-checks 28 high-risk findings', async () => {
  const workflow = loadWorkflow();
  const counts = [5, 9, 4, 8, 6, 14, 10, 9, 3, 3, 4, 11, 6, 4, 7, 6, 5, 6, 5, 2, 3];
  const highRisk = [0, 3, 0, 0, 0, 6, 3, 3, 0, 0, 0, 2, 3, 0, 1, 1, 1, 4, 0, 1, 0];
  const calls = [];
  const result = await workflow({
    log() {},
    parallel: (tasks) => Promise.all(tasks.map((task) => task())),
    async agent(prompt, options) {
      calls.push(options.label);
      const base = options.label.replace(/:try-\d+$/, '');
      if (base.startsWith('snapshot:')) return { fingerprint: FINGERPRINT };
      if (base.startsWith('audit:')) {
        const dimension = base.slice('audit:'.length);
        const surfaceIndex = ROP1_DIMENSIONS.indexOf(dimension);
        return {
          findings: Array.from({ length: counts[surfaceIndex] }, (_, findingIndex) => (
            finding(`${surfaceIndex}-${findingIndex}`, findingIndex < highRisk[surfaceIndex] ? 'major' : 'minor')
          )),
          coverage: { checked: ['historical distribution stub'], not_checked: [] },
        };
      }
      const ids = [...prompt.matchAll(/"id": "(finding-[^"]+)"/g)].map((match) => match[1]);
      return {
        verdicts: ids.map((id) => ({
          id,
          verdict: 'CONFIRMED',
          reason: 'distribution simulation',
          correction: '',
          severity_override: 'none',
        })),
      };
    },
  });
  assert.equal(result.status, 'COMPLETE');
  assert.equal(result.summary.reported_findings, 130);
  assert.equal(result.summary.dual_verification_findings, 28);
  assert.equal(result.summary.primary_verifier_batches, 41);
  assert.equal(result.summary.secondary_verifier_batches, 12);
  assert.equal(result.summary.agent_calls_planned, 76);
  assert.equal(calls.length, 76);
  assert.equal(auditWorkflowResult(result).status, 'COMPLETE');
  const bypass = structuredClone(result);
  const highFinding = bypass.surfaces.flatMap((surface) => surface.findings)
    .find((entry) => entry.severity === 'major');
  highFinding.verification_required = 1;
  const bypassAudit = auditWorkflowResult(bypass);
  assert.equal(bypassAudit.status, 'INCOMPLETE');
  assert.ok(bypassAudit.errors.some((error) => error.includes('expected 2 from severity')));
});

test('result auditor accepts a complete zero-finding run', () => {
  const report = auditWorkflowResult(completePayload());
  assert.equal(report.status, 'COMPLETE');
  assert.deepEqual(report.errors, []);
  assert.equal(report.counts.surfaces, ROP1_DIMENSIONS.length);
});

test('result auditor remains compatible with a complete schema-v2 finding', () => {
  const payload = completePayload();
  const surface = payload.surfaces[0];
  const verified = {
    ...finding(0),
    verification_status: 'COMPLETE',
    verification_attempts: 1,
    verification_error: '',
    verdict: {
      source_before: FINGERPRINT,
      source_after: FINGERPRINT,
      verdict: 'CONFIRMED',
      reason: 'legacy result',
      correction: '',
      severity_override: 'none',
    },
    effective_severity: 'minor',
  };
  surface.findings.push(verified);
  surface.verification_planned = 1;
  surface.verification_completed = 1;
  payload.summary.reported_findings = 1;
  payload.summary.verification_planned = 1;
  payload.summary.verification_completed = 1;
  payload.summary.confirmed = 1;
  payload.confirmed.push({ ...verified, dimension: surface.dimension, surface_title: surface.title });
  assert.equal(auditWorkflowResult(payload).status, 'COMPLETE');
});

test('result auditor rejects a verifier gap even when the workflow claims COMPLETE', () => {
  const payload = completePayload();
  const surface = payload.surfaces[0];
  surface.findings.push({
    id: 'missing-verdict',
    verification_status: 'FAILED',
    verdict: null,
  });
  surface.verification_planned = 1;
  surface.verification_failed = 1;
  payload.summary.reported_findings = 1;
  payload.summary.verification_planned = 1;
  payload.summary.verification_failed = 1;
  const report = auditWorkflowResult(payload);
  assert.equal(report.status, 'INCOMPLETE');
  assert.ok(report.errors.some((error) => error.includes('verification_status=FAILED')));
});

test('result auditor rejects cross-agent source drift', () => {
  const payload = completePayload();
  payload.surfaces[3].source_after = 'b'.repeat(64);
  const report = auditWorkflowResult(payload);
  assert.equal(report.status, 'INCOMPLETE');
  assert.ok(report.errors.some((error) => error.includes('finder source drift')));
});

test('wrapped workflow JSON is unwrapped before validation', () => {
  const payload = completePayload();
  assert.deepEqual(unwrapWorkflowPayload({ result: JSON.stringify(payload) }), payload);
});

test('source fingerprint command emits a stable shaped fingerprint', () => {
  const command = join(ROOT, 'tools', 'rop-audit', 'source-fingerprint.mjs');
  const first = spawnSync(process.execPath, [command, '--root', ROOT, '--pack', '1'], { encoding: 'utf8' });
  const second = spawnSync(process.execPath, [command, '--root', ROOT, '--pack', '1'], { encoding: 'utf8' });
  assert.equal(first.status, 0, first.stderr);
  assert.equal(second.status, 0, second.stderr);
  const a = JSON.parse(first.stdout);
  const b = JSON.parse(second.stdout);
  assert.match(a.fingerprint, /^[a-f0-9]{64}$/);
  assert.equal(a.fingerprint, b.fingerprint);
  assert.equal(a.pack, 1);
  assert.match(a.head, /^[a-f0-9]{40,64}$/);
});
