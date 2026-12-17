// Saved-only extension: retain the original boot proof algorithm unchanged,
// then independently admit the NEW worker's separately retained RAF receipts.
// The temporary header projection is explicit; saved web/source/PNG/ledger
// bytes are never edited, filtered, repaired or rerun.
import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { readEvidence, createEvidenceBudget } from './rop1-parity-evidence.mjs';
import { verifyNormalBootEvidence } from './rop1-normal-boot-evidence.mjs';
import { verifyNormalRafEvidence, normalRafRoleModules } from './rop1-normal-raf-evidence.mjs';

export function verifyNormalRafBootEvidence(result, directory, budget = createEvidenceBudget(), options = {}) {
  if (result.audit_kind !== 'actual-module-web-boot-raf-gate-diagnostic')
    return { applicable: false, diagnostic_observed: false, game_pixel_credit: 0 };
  assert.equal(result.raf_ownership_required, true);
  const boot = verifyNormalBootEvidence({ ...result, audit_kind: 'actual-module-web-boot-gate-diagnostic' }, directory, budget, options);
  assert.equal(boot.applicable, true); assert.equal(boot.accepted_scoped_result, false); assert.equal(boot.game_pixel_credit, 0);
  const file = readEvidence(directory, result.web_artifact.path, result.web_artifact.sha256, 128 * 1024 * 1024);
  assert.equal(file.bytes.length, result.web_artifact.bytes);
  const web = JSON.parse(file.bytes.toString('utf8'));
  assert.ok(web.raf_ownership && web.raf_admission, 'New fixed diagnostic requires original owned RAF records');
  assert.deepEqual(web.raf_admission.modules, web.modules, 'Same exact admitted product module graph');
  const app = web.modules.find(m => m.observer_appended === true); assert.ok(app);
  assert.equal(resolve(web.raf_admission.root), dirname(dirname(resolve(app.path))));
  const raf = verifyNormalRafEvidence(web.raf_ownership, { expectedAdmission: web.raf_admission });
  assert.deepEqual(result.raf_summary, raf, 'Independently rederived RAF proof, not caller summary');
  assert.equal(web.raf_ownership.clock_start_ms, web.limits.start_ms);
  assert.equal(web.raf_ownership.pulse_ms, web.limits.pulse_ms);
  assert.equal(raf.pulses, boot.web_pulses, 'Owned queue and product boot have exactly the same pulses');
  const queue = web.raf_ownership.events;
  const mirrored = ['raf-request', 'raf-cancel', 'raf-callback'];
  const project = row => ({ kind: row.kind, clock_ms: row.clock_ms, id: row.id, role: row.role });
  assert.deepEqual(queue.filter(row => mirrored.includes(row.kind)).map(project),
    web.lifecycle.filter(row => mirrored.includes(row.kind)).map(project), 'Exact product RAF lifecycle mirror');
  const starts = queue.filter(row => row.kind === 'raf-pulse-begin');
  const ends = queue.filter(row => row.kind === 'raf-pulse-end');
  const advances = web.clock_ledger.filter(row => row.kind === 'clock-advance');
  const scheduled = web.lifecycle.filter(row => row.kind === 'scheduled-product-raf');
  assert.equal(starts.length, advances.length); assert.equal(ends.length, scheduled.length);
  for (const [index, row] of starts.entries()) {
    assert.equal(row.clock_ms, advances[index].value);
    assert.deepEqual(row.started, scheduled[index].executed.started);
  }
  for (const [index, row] of ends.entries()) {
    const { index: ignoredIndex, kind: ignoredKind, ...executed } = row;
    assert.equal(row.clock_ms, scheduled[index].clock_ms);
    assert.deepEqual(executed, scheduled[index].executed, 'Exact product scheduled callback outcome');
  }
  assert.equal(queue.at(-1).kind, 'raf-clear'); assert.equal(queue.at(-1).clock_ms, web.clock.clock_ms);
  assert.ok(web.raf_admission.realm_raf_ledger.length > 0);
  const reads = web.clock_ledger.filter(r => r.kind === 'clock-read');
  const clockContexts = new Set(reads.map(r => r.execution_context_id));
  assert.equal(clockContexts.size, 1);
  // A RAF owner need not read a clock. Require an independent Inspector
  // compilation admission instead of inventing a read or weakening its script
  // binding. Clock records also bind wherever present. Role modules use the
  // modular Pack-1 host lanes, with legacy app.js accepted only for saved or
  // synthetic pre-cutover fixtures.
  const roleModules = new Map([...normalRafRoleModules(web.raf_admission.root, web.modules)]
    .map(([, module]) => [module.identifier, module]));
  assert.ok(Array.isArray(web.raf_script_receipts)); assert.equal(web.raf_script_receipts.length, roleModules.size);
  const scripts = new Map(), scriptIds = new Set();
  for (const row of web.raf_script_receipts) {
    assert.deepEqual(Object.keys(row).sort(), ['identifier', 'source_sha256', 'compiled_sha256', 'script_id', 'execution_context_id'].sort());
    const m = roleModules.get(row.identifier); assert.ok(m && !scripts.has(row.identifier));
    assert.equal(row.source_sha256, m.sha256); assert.equal(row.compiled_sha256, m.compiled_sha256);
    assert.equal(typeof row.script_id, 'string'); assert.match(row.script_id, /^\d+$/); assert.ok(!scriptIds.has(row.script_id)); scriptIds.add(row.script_id);
    assert.ok(clockContexts.has(row.execution_context_id), 'Compilation and clocks share the original private VM');
    scripts.set(row.identifier, { script_id: row.script_id, execution_context_id: row.execution_context_id, compiled_sha256: row.compiled_sha256 });
  }
  assert.deepEqual([...scripts.keys()].sort(), [...roleModules.keys()].sort());
  for (const row of reads) if (roleModules.has(row.identifier)) assert.deepEqual({ script_id: row.script_id,
    execution_context_id: row.execution_context_id, compiled_sha256: row.compiled_sha256 }, scripts.get(row.identifier), 'Same script for independently recorded clock read');
  for (const event of web.raf_admission.realm_raf_ledger) {
    assert.ok(clockContexts.has(event.ownership?.execution_context_id), 'Same inspector VM as the admitted logical clocks');
    const owner = event.ownership;
    assert.deepEqual({ script_id: owner.script_id, execution_context_id: owner.execution_context_id,
      compiled_sha256: owner.compiled_sha256 }, scripts.get(owner.identifier), 'Exact same product script as Inspector compilation admission');
  }
  assert.ok(web.raf_ownership.owner_checkpoints.length > 0);
  assert.equal(web.raf_ownership.owner_checkpoints.length, 2 * boot.web_pulses);
  assert.deepEqual(web.raf_ownership.owner_checkpoints.map(row => row.boundary),
    Array.from({ length: boot.web_pulses }, () => ['before-pulse', 'after-pulse']).flat(), 'Fixed producer checkpoint boundaries');
  assert.ok(web.raf_ownership.owner_checkpoints.every(row => row.mini === null && row.app === 1), 'Fixed boot has no mini owner');
  return { ...boot, status: 'SAVED_WEB_BOOT_RAF_DIAGNOSTIC_VERIFIED', raf, raf_script_receipts_verified: scripts.size,
    mini_retirement: 'NOT_PROVEN_NO_MINIGAME_ENTERED', full_pack_parity: 'NOT_PROVEN', game_pixel_credit: 0 };
}
