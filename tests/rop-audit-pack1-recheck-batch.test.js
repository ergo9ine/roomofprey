import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync } from 'node:fs';
import { PACK1_AUDITS, runAuditPool, inspectAuditArtifact, runRecheckBatch, adaptPack1LegacyArtifact } from '../tools/rop-audit/rop1-recheck-batch.mjs';

const fp = 'a'.repeat(64), fixture = () => ({ pack: 1, status: 'DIFFERENCES_FOUND', source_before: { fingerprint: fp }, source_after: { fingerprint: fp }, tools_unchanged: true });
test('Pack1 recheck contains26 distinct present local tools including the byte corpus audit', () => {
  assert.equal(PACK1_AUDITS.length, 26); assert.equal(new Set(PACK1_AUDITS).size, 26);
  assert.ok(PACK1_AUDITS.includes('byte-corpus'));
  for (const name of PACK1_AUDITS) { assert.match(name, /^[a-z-]+$/); assert.ok(existsSync(new URL(`../tools/rop-audit/rop1-${name}-fast-audit.mjs`, import.meta.url))); }
});
test('bounded pool runs at most three jobs concurrently and preserves plan order', async () => {
  let active = 0, max = 0;
  const r = await runAuditPool([1, 2, 3, 4, 5, 6], 3, async n => { active++; max = Math.max(max, active); await new Promise(resolve => setImmediate(resolve)); active--; return n * 2; });
  assert.equal(max, 3); assert.equal(active, 0); assert.deepEqual(r.map(x => x.value), [2, 4, 6, 8, 10, 12]);
});
test('one failure cannot discard other jobs or leave the pool unsettled', async () => {
  const r = await runAuditPool([1, 2, 3], 2, async n => { if (n === 2) throw new Error('expected'); return n; });
  assert.equal(r[0].value, 1); assert.match(r[1].error, /expected/); assert.equal(r[2].value, 3);
});
test('pool rejects duplicate jobs and invalid concurrency', async () => {
  for (const n of [0, 5, 1.5, NaN]) await assert.rejects(runAuditPool([1], n, async () => 1));
  await assert.rejects(runAuditPool([1, 1], 2, async () => 1));
});
test('exit1 differences are retained as sealed scoped evidence', () => {
  const r = inspectAuditArtifact(fixture(), 1, fp); assert.equal(r.status, 'DIFFERENCES_FOUND'); assert.equal(r.accepted_scoped_result, true);
});
test('zero exit is not enough to accept differences or a false pass', () => {
  assert.equal(inspectAuditArtifact(fixture(), 0, fp).accepted_scoped_result, false);
  const r = fixture(); r.status = 'CHECKED_DOMAINS_MATCH'; assert.equal(inspectAuditArtifact(r, 0, fp).accepted_scoped_result, true);
  assert.equal(inspectAuditArtifact(r, 1, fp).accepted_scoped_result, false);
});
test('missing/changed fingerprints, wrong packs and changed tools fail closed', () => {
  const a = fixture(); a.source_after.fingerprint = 'b'.repeat(64); assert.equal(inspectAuditArtifact(a, 1, fp).accepted_scoped_result, false);
  assert.equal(inspectAuditArtifact(fixture(), 1, 'b'.repeat(64)).accepted_scoped_result, false);
  const b = fixture(); delete b.source_before; assert.throws(() => inspectAuditArtifact(b, 1, fp));
  const c = fixture(); c.pack = 2; assert.throws(() => inspectAuditArtifact(c, 1, fp));
  const d = fixture(); d.tools_unchanged = false; assert.equal(inspectAuditArtifact(d, 1, fp).accepted_scoped_result, false);
});
test('unknown statuses and review-required records are not promoted', () => {
  for (const status of ['PASS', 'REVIEW_REQUIRED', 'INCOMPLETE']) {
    const a = fixture(); a.status = status; assert.equal(inspectAuditArtifact(a, 0, fp).accepted_scoped_result, false);
  }
});
test('existing output directory is rejected without launching a child', async () => {
  await assert.rejects(runRecheckBatch(process.cwd(), process.cwd(), 3), /existing batch/);
});
test('legacy minigame pack omission is adapted only with its exact kind and original SHA', () => {
  const legacy = { ...fixture(), pack: undefined, audit_kind: 'rop1-minigame-native-derived-finite-domains', native_sha256: 'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930' };
  const adapted = adaptPack1LegacyArtifact('minigame', legacy); assert.equal(adapted.legacy, true); assert.equal(adapted.result.pack, 1);
  assert.equal(legacy.pack, undefined, 'Original historical artifact remains unchanged');
  for (const [name, r] of [['other', legacy], ['minigame', { ...legacy, native_sha256: 'b'.repeat(64) }], ['minigame', { ...legacy, pack: 2 }]])
    assert.equal(adaptPack1LegacyArtifact(name, r).legacy, false);
});
