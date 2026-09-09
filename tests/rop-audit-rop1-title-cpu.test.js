import test from 'node:test';
import assert from 'node:assert/strict';
import { titleCpuCommands, verifyTitleAuditParent } from '../tools/rop-audit/rop1-title-cpu-audit.mjs';
import { verifyNativeCommands } from '../tools/rop-audit/rop1-mini-action-pixel-audit.mjs';
import { deflateSync } from 'node:zlib';
import { sha, currentCpuRuntimeEvidence, verifyCpuRuntime } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';

test('runtime verifier rejects omitted oracle or dependency keys even from both manifests', () => {
  const current = currentCpuRuntimeEvidence();
  verifyCpuRuntime({ runtime_before: current, runtime_after: current }, current);
  assert.ok(Object.keys(current.files).some(p => p.endsWith('rop1_native_cpu.py')));
  for (const key of Object.keys(current.files)) {
    const partial = structuredClone(current); delete partial.files[key];
    assert.throws(() => verifyCpuRuntime({ runtime_before: partial, runtime_after: partial }, current));
  }
});

test('title cache requires a sealed producer and pinned artifact, not raw development output', () => {
  const good = { audit_kind: 'original-arm-vs-software-canvas-title', status: 'DIFFERENCES_FOUND',
    source_before: { fingerprint: 'abc' }, source_after: { fingerprint: 'abc' }, native_unchanged: true,
    native_artifact: { path: 'original.json', sha256: 'a'.repeat(64) } };
  verifyTitleAuditParent(good);
  for (const mutate of [p => p.status = 'INCOMPLETE', p => p.raw_input_development_only = true,
    p => p.source_after.fingerprint = 'changed', p => delete p.native_artifact, p => p.native_unchanged = false]) {
    const p = structuredClone(good); mutate(p); assert.throws(() => verifyTitleAuditParent(p));
  }
});

test('title native plan covers one complete cycle and next frame without direct state writes', () => {
  const commands = titleCpuCommands();
  assert.equal(commands.length, 91);
  assert.deepEqual(commands.filter(c => c.frame).map(c => c.frame), Array.from({ length: 42 }, (_, i) => `title-${i}`));
  assert.equal(commands.filter(c => c.call === 'TitleFrame_Render').length, 42);
  assert.ok(commands.every(c => Object.keys(c).length === 1 && (c.call || c.frame)));
});

test('title reuse rejects missing frames, wrong calls/clocks, corrupt pixels and runtime drift', () => {
  const commands = titleCpuCommands(), pixels = Buffer.alloc(240 * 400 * 2);
  const good = { status: 'CALLS_RETURNED', error: null, runtime_before: { id: 1 }, runtime_after: { id: 1 },
    observations: commands.map(c => c.call ? { ...c, r0: 0 } : { ...c, width: 240, height: 400, format: 'RGB565LE',
      sha256: sha(pixels), deflate_base64: deflateSync(pixels).toString('base64') }),
    calls: commands.filter(c => c.call).map(c => ({ name: c.call, args: [], at_ms: 100000 })) };
  verifyNativeCommands(good, commands);
  for (const mutate of [n => n.observations.pop(), n => n.calls[2].name = 'WrongCall', n => n.calls[3].at_ms++,
    n => n.observations[8].sha256 = 'bad', n => n.runtime_after.id++, n => n.status = 'INCOMPLETE']) {
    const n = structuredClone(good); mutate(n); assert.throws(() => verifyNativeCommands(n, commands));
  }
});
