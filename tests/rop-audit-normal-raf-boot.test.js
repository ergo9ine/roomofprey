// Synthetic saved boot/RAF fixtures only. The imported base registers its
// existing controls: qualification runs this file with /^RAF boot / so those
// controls are not counted twice through the original boot integration file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { buildSyntheticBootFixture } from './rop-audit-normal-boot-evidence.test.js';
import { rafOwnershipSites, clockSites, NORMAL_APP_OBSERVER } from '../tools/rop-audit/rop1-normal-realm.mjs';
import { extractNormalAppClosure } from '../tools/rop-audit/rop1-normal-app-closure.mjs';
import { verifyNormalRafEvidence } from '../tools/rop-audit/rop1-normal-raf-evidence.mjs';
import { verifyNormalRafBootEvidence } from '../tools/rop-audit/rop1-normal-raf-boot-evidence.mjs';
import { runNormalRafBootAudit } from '../tools/rop-audit/rop1-normal-raf-boot-audit.mjs';
import { inspectSuiteArtifact, validateSuiteOptions } from '../tools/rop-audit/rop1-parity-suite.mjs';
import { parityJobs } from '../tools/rop-audit/rop1-parity-catalog.mjs';
import { digest, createEvidenceBudget } from '../tools/rop-audit/rop1-parity-evidence.mjs';

export function buildSyntheticRafBootFixture(t, { appReadsClock = true } = {}) {
  const f = buildSyntheticBootFixture(t), app = f.w.modules[0], old = app.sha256;
  assert.ok(app.source.includes('function frameLoop() {}') && app.source.includes('function boot() {}'));
  app.source = app.source.replace('function frameLoop() {}', 'function frameLoop() { requestAnimationFrame(frameLoop); }')
    .replace('function boot() {}', 'async function boot() { await Promise.resolve(); requestAnimationFrame(frameLoop); }');
  const dep = f.w.modules[1];
  if (!appReadsClock) {
    app.source = app.source.replace('return Date.now() + dependency;', 'return dependency;');
    dep.source = 'export const dependency = Date.now();\n'; dep.bytes = Buffer.byteLength(dep.source);
    dep.sha256 = dep.compiled_sha256 = digest(dep.source); dep.sites = clockSites(dep.source);
    const depPin = f.inventory.find(row => row.path === dep.path); depPin.bytes = dep.bytes; depPin.sha256 = dep.sha256;
  }
  app.bytes = Buffer.byteLength(app.source); app.sha256 = digest(app.source); app.compiled_sha256 = digest(app.source + NORMAL_APP_OBSERVER);
  app.sites = clockSites(app.source);
  const pin = f.inventory.find(row => row.path === app.path); pin.bytes = app.bytes; pin.sha256 = app.sha256;
  f.w.app_closure = extractNormalAppClosure(app.source);
  for (const ledger of [f.w.clock_ledger, f.w.lifecycle]) for (const row of ledger) {
    if (row.kind === 'module-compiled') {
      const m = f.w.modules.find(m => m.identifier === row.identifier);
      for (const key of ['bytes', 'sha256', 'compiled_sha256', 'sites']) row[key] = m[key];
    } else if (row.kind === 'clock-read' && row.source_sha256 === old) {
      const m = appReadsClock ? app : dep; row.identifier = m.identifier; row.source_sha256 = m.sha256;
      row.compiled_sha256 = m.compiled_sha256; row.site = m.sites[0]; row.script_id = appReadsClock ? '101' : '202';
    }
  }
  const sites = rafOwnershipSites(app.source, 'app.js');
  const own = name => ({ operation: 'request', role: 'app', identifier: app.identifier, source_sha256: app.sha256,
    compiled_sha256: app.compiled_sha256, script_id: '101', execution_context_id: 7,
    site: sites.find(site => site.function_name === name) });
  const realm = [0, 1, 2].map(i => ({ index: i, kind: 'raf-owner-request', clock_ms: 100000 + i * 55,
    id: i + 1, ownership: own(i ? 'frameLoop' : 'boot') }));
  f.w.raf_admission = { root: f.root, modules: f.w.modules, realm_raf_ledger: realm, realm_raf_summary: {
    enabled: true, requests: 3, cancels: 0, denied: 0, scope: 'EXACT_ORIGINAL_LEXICAL_SOURCE_SITES_PRIVATE_CONTEXT_AND_COMPILED_HASH',
    callback_execution: 'TRUSTED_QUEUE_OWNED_NOT_EXECUTED_BY_REALM_BROKER' } };
  f.w.raf_script_receipts = [{ identifier: app.identifier, source_sha256: app.sha256, compiled_sha256: app.compiled_sha256,
    script_id: '101', execution_context_id: 7 }];
  const events = [], add = (kind, clock_ms, fields) => events.push({ index: events.length, kind, clock_ms, ...fields });
  add('raf-request', 100000, { id: 1, role: 'app', ownership: realm[0].ownership });
  for (let i = 1; i <= 2; i++) {
    const time = 100000 + i * 55;
    add('raf-pulse-begin', time, { started: [i] });
    add('raf-callback', time, { id: i, role: 'app' });
    add('raf-request', time, { id: i + 1, role: 'app', ownership: realm[i].ownership });
    add('raf-pulse-end', time, { started: [i], ran: [{ id: i, role: 'app' }], cancelled: [], pending: [{ id: i + 1, role: 'app' }] });
  }
  add('raf-clear', 100110, { pending: [{ id: 3, role: 'app' }] });
  f.w.raf_ownership = { schema_version: 1, clock_start_ms: 100000, pulse_ms: 55, events,
    owner_checkpoints: [
      { index: 0, after_event_index: 0, boundary: 'before-pulse', clock_ms: 100000, app: 1, mini: null },
      { index: 1, after_event_index: 4, boundary: 'after-pulse', clock_ms: 100055, app: 1, mini: null },
      { index: 2, after_event_index: 4, boundary: 'before-pulse', clock_ms: 100055, app: 1, mini: null },
      { index: 3, after_event_index: 8, boundary: 'after-pulse', clock_ms: 100110, app: 1, mini: null } ] };
  f.result.audit_kind = 'actual-module-web-boot-raf-gate-diagnostic'; f.result.raf_ownership_required = true;
  f.result.raf_summary = verifyNormalRafEvidence(f.w.raf_ownership, { expectedAdmission: f.w.raf_admission });
  f.refresh();
  f.verifyRaf = () => verifyNormalRafBootEvidence(f.result, f.directory, createEvidenceBudget(), { source: f.source, manifestPins: f.inventory });
  return f;
}

test('RAF boot complete synthetic saved proof verifies both base PNG/source and separate RAF queue without game credit', t => {
  const f = buildSyntheticRafBootFixture(t), out = f.verifyRaf();
  assert.equal(out.status, 'SAVED_WEB_BOOT_RAF_DIAGNOSTIC_VERIFIED'); assert.equal(out.game_pixel_credit, 0);
  assert.equal(out.accepted_scoped_result, false); assert.equal(out.web_png_rows_verified, 4);
  assert.equal(out.mini_retirement, 'NOT_PROVEN_NO_MINIGAME_ENTERED'); assert.equal(out.full_pack_parity, 'NOT_PROVEN');
});
test('RAF boot no-clock app requires separate compilation identity and does not fabricate clock reads', t => {
  const f = buildSyntheticRafBootFixture(t, { appReadsClock: false });
  assert.ok(f.w.clock_ledger.filter(r => r.kind === 'clock-read').every(r => r.identifier !== f.w.modules[0].identifier));
  assert.equal(f.verifyRaf().raf_script_receipts_verified, 1);
  f.w.raf_script_receipts[0].script_id = '404'; f.refresh(); assert.throws(() => f.verifyRaf());
});
for (const [label, mutate] of [
  ['missing ownership', f => { delete f.w.raf_ownership; }],
  ['missing admission', f => { delete f.w.raf_admission; }],
  ['missing compilation admission', f => { delete f.w.raf_script_receipts; }],
  ['compilation source hash swap', f => { f.w.raf_script_receipts[0].source_sha256 = '0'.repeat(64); }],
  ['compilation compiled hash swap', f => { f.w.raf_script_receipts[0].compiled_sha256 = '0'.repeat(64); }],
  ['duplicate compilation identity', f => { f.w.raf_script_receipts.push(f.w.raf_script_receipts[0]); }],
  ['wrong compilation source module', f => { f.w.raf_script_receipts[0].identifier = f.w.modules[1].identifier; }],
  ['unknown compilation field', f => { f.w.raf_script_receipts[0].actually_executed = true; }],
  ['absent required flag', f => { delete f.result.raf_ownership_required; }],
  ['forged worker summary', f => { f.result.raf_summary = { status: 'PASS' }; }],
  ['missing owner checkpoints', f => { f.w.raf_ownership.owner_checkpoints = []; }],
  ['second module graph', f => { f.w.raf_admission.modules = []; }],
  ['clock VM disconnected from RAF VM', f => { for (const rows of [f.w.lifecycle, f.w.clock_ledger]) for (const row of rows)
    if (row.kind === 'clock-read') row.execution_context_id = 99; }],
  ['mini owner smuggled into boot', f => { f.w.raf_ownership.owner_checkpoints[0].mini = { active: true }; }],
  ['separate valid but shortened queue', f => {
    const e = f.w.raf_ownership, a = f.w.raf_admission;
    e.events = [e.events[0], { index: 1, kind: 'raf-clear', clock_ms: 100000, pending: [{ id: 1, role: 'app' }] }];
    e.owner_checkpoints = [{ index: 0, after_event_index: 0, boundary: 'boot', clock_ms: 100000, app: 1, mini: null }];
    a.realm_raf_ledger = a.realm_raf_ledger.slice(0, 1); a.realm_raf_summary.requests = 1;
    f.result.raf_summary = verifyNormalRafEvidence(e, { expectedAdmission: a });
  }],
  ['stable but different RAF script', f => {
    for (const row of f.w.raf_admission.realm_raf_ledger) row.ownership.script_id = '303';
    f.result.raf_summary = verifyNormalRafEvidence(f.w.raf_ownership, { expectedAdmission: f.w.raf_admission });
  }],
  ['separate valid but shifted clock', f => {
    const e = f.w.raf_ownership, a = f.w.raf_admission; e.clock_start_ms += 55;
    for (const row of [...e.events, ...e.owner_checkpoints, ...a.realm_raf_ledger]) row.clock_ms += 55;
    f.result.raf_summary = verifyNormalRafEvidence(e, { expectedAdmission: a });
  }],
  ['correct count but wrong checkpoint boundaries', f => {
    for (const row of f.w.raf_ownership.owner_checkpoints) row.boundary = 'boot';
    f.result.raf_summary = verifyNormalRafEvidence(f.w.raf_ownership, { expectedAdmission: f.w.raf_admission });
  }],
]) test('RAF boot saved rejects ' + label, t => {
  const f = buildSyntheticRafBootFixture(t); mutate(f); f.refresh(); assert.throws(() => f.verifyRaf());
});

test('RAF boot literal wrapper rejects accessor and unknown/prototype options before file or runtime work', async () => {
  let reads = 0;
  const getter = Object.defineProperty({}, 'output', { enumerable: true, get() { reads++; throw Error('getter invoked'); } });
  for (const value of [getter, { output: 'unused.json', input: [] }, Object.create({ output: 'unused.json' }), null, []])
    await assert.rejects(runNormalRafBootAudit(value));
  assert.equal(reads, 0);
});

test('RAF boot registered worker and proof kind are bound in both directions', () => {
  const [job] = parityJobs('normal-web-raf-boot'), [old] = parityJobs('normal-web-boot');
  const r = { audit_kind: 'actual-module-web-boot-raf-gate-diagnostic', status: 'NORMAL_BOOT_DIAGNOSTIC_RECORDED',
    accepted_scoped_result: false, game_pixel_credit: 0 };
  assert.equal(inspectSuiteArtifact(r, 0, { head: 'a'.repeat(40) }, job).accepted_scoped_result, false);
  assert.throws(() => inspectSuiteArtifact(r, 0, {}, old));
  assert.throws(() => inspectSuiteArtifact({ ...r, audit_kind: 'actual-module-web-boot-gate-diagnostic' }, 0, {}, job));
  assert.throws(() => inspectSuiteArtifact(r, 0, {}, parityJobs('fast-input')[0]));
});

test('RAF boot is an explicit fixed web-only catalog selection, not an input/profile override', () => {
  const [job] = parityJobs('normal-web-raf-boot');
  assert.equal(job.kind, 'web-diagnostic'); assert.deepEqual(job.args, []);
  // validateSuiteOptions keeps its hermetic-environment guard (no NODE_OPTIONS/NODE_PATH). This test is
  // about the catalog selection, so run it with a clean child-like env instead of the host's heap flags.
  const saved = { NODE_OPTIONS: process.env.NODE_OPTIONS, NODE_PATH: process.env.NODE_PATH };
  delete process.env.NODE_OPTIONS; delete process.env.NODE_PATH;
  let o;
  try {
    o = validateSuiteOptions({ jobs: ['normal-web-raf-boot'], outputDir: resolve('scratch/rop1-audit-results/synthetic-raf-plan-never-run') });
  } finally {
    for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  }
  assert.equal(o.selected.length, 1); assert.equal(o.selected[0].tool, 'rop1-normal-raf-boot-audit.mjs');
});
