import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { recoverResult } from '../tools/rop-audit/recover-workflow-result.mjs';
import { unwrapWorkflowPayload } from '../tools/rop-audit/verify-result.mjs';

const FINGERPRINT = 'a'.repeat(64);
const fixture = () => ({ schema_version: 3, pack: 2, status: 'INCOMPLETE', surfaces: [], source_guard: { before: FINGERPRINT, after: null, status: 'SOURCE_DRIFT' } });

test('offline recovery preserves incomplete payload and missing original seal despite a current match', () => {
  const payload = fixture();
  const original = structuredClone(payload);
  const bytes = Buffer.from(JSON.stringify({ result: payload, logs: ['not needed'], workflowProgress: [{ prompt: 'not needed' }] }));
  const recovered = recoverResult(bytes, { pack: 2, currentSource: { fingerprint: FINGERPRINT }, inputPath: 'fixture.output' });
  assert.deepEqual(recovered.result, original);
  assert.deepEqual(unwrapWorkflowPayload(recovered), original);
  assert.equal(recovered.recovery.original_after_recorded, false);
  assert.equal(recovered.recovery.current_matches_initial, true);
  assert.equal(recovered.result.source_guard.after, null);
  assert.equal(recovered.independent_audit.status, 'INCOMPLETE');
  assert.equal(recovered.independent_audit.counts.source_guard_comparison, 'UNVERIFIED');
  assert.equal(recovered.recovery.input_sha256, createHash('sha256').update(bytes).digest('hex'));
  assert.equal(recovered.recovery.input_bytes, bytes.length);
  assert.equal('logs' in recovered, false);
  assert.equal('workflowProgress' in recovered, false);
});

test('recovery cannot hide current source drift or missing current source evidence', () => {
  const bytes = Buffer.from(JSON.stringify(fixture()));
  for (const currentSource of [null, { fingerprint: 'b'.repeat(64) }]) {
    const result = recoverResult(bytes, { pack: 2, currentSource });
    assert.equal(result.recovery.current_matches_initial, false);
    assert.equal(result.independent_audit.status, 'INCOMPLETE');
    assert.ok(result.independent_audit.errors.some((error) => error.includes('current source fingerprint')));
  }
});

test('recovery rejects wrong packs, journal rows, malformed JSON and truncated excerpts', () => {
  assert.throws(() => recoverResult(Buffer.from(JSON.stringify(fixture())), { pack: 1 }), /Pack mismatch/);
  assert.throws(() => recoverResult(Buffer.from('{"type":"result","result":{}}'), { pack: 2 }), /full v3/);
  assert.throws(() => recoverResult(Buffer.from('{"schema_version":3'), { pack: 2 }), SyntaxError);
  assert.throws(() => recoverResult(Buffer.from('<result>{}</result>'), { pack: 2 }), SyntaxError);
});
