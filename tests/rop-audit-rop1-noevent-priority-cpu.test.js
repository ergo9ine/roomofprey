import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { blockerHalo, signedOverlap, collectNoeventCases, noeventCommands, compareNoeventResults, QUERY_CALLS } from '../tools/rop-audit/rop1-noevent-priority-cpu-audit.mjs';
import { loadMiniExitModules } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from '../tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs';
import { collisionCases } from '../tools/rop-audit/rop1-object-collision-cpu-audit.mjs';
const root = resolve(import.meta.dirname, '..');
const inside = { x: 23, y: 119 }, outside = { x: 23, y: 110 }, hit = { kind: 'zone', index: 0, eventId: 4 };
function fixture() {
  const p = { index: 0, x: 32, y: 129, seq: 0, visible: true, eventId: null, resourceId: 94 };
  return { key: '32/0/0', map: 32, blocker: p, edge_map: [-1, -1, -1, 3], layout: { sprites: [p], doors: [], zones: [{ x: 1, y: 76, w: 43, h: 48, eventId: 4, enabled: true }] }, raw_doors: [],
    witness: { world: inside, hit }, probes: [{ world: inside, model_hit: hit }, { world: outside, model_hit: hit }] };
}
function fakeNative(c) {
  const b = Buffer.alloc(44), p = c.blocker; b.writeInt16LE(p.x, 0); b.writeInt16LE(p.y, 2); b.writeInt32LE(p.resourceId, 4); b[16] = 1; b.writeInt32LE(-999, 28);
  const observations = [{ watch: 'EventMgr_OnEventMsgOkKey' }, { read: { symbol: '_idxEdgeMap' }, hex: 'ffffff03' }, { read: { symbol: '_cAniObj' }, hex: b.toString('hex') }];
  for (const [point, selected] of [[inside, -999], [outside, 4], [inside, -999], [inside, 4]]) {
    const values = [point.x, point.y, point.x - 4, point.y - 4, 14, 14, 0, selected];
    QUERY_CALLS.forEach((call, i) => observations.push({ call, r0: values[i] >>> 0 }));
  }
  observations.push({ call: 'Cursor_doingOkKey', r0: 0 });
  return { status: 'CALLS_RETURNED', observations, observed_calls: [] };
}

test('signed negative-one collision has a real integer region, plus a one-pixel control halo', () => {
  const rect = { x: 33, y: 129, w: -1, h: -1 }, dims = { w: 300, h: 220 };
  assert.equal(blockerHalo(rect, dims, 0).length, 196); assert.equal(blockerHalo(rect, dims).length, 256);
  assert.ok(blockerHalo(rect, dims, 0).every(p => signedOverlap(p, rect)));
  assert.equal(blockerHalo(rect, dims).filter(p => signedOverlap(p, rect)).length, 196);
  assert.deepEqual(blockerHalo({ ...rect, w: 0 }, dims), []);
  assert.throws(() => blockerHalo({ ...rect, w: 0.5 }, dims)); assert.throws(() => blockerHalo(rect, dims, 3));
});

test('native commands use full original selector and actual OK; hidden blocker is an explicit separate control', () => {
  const c = fixture(), commands = noeventCommands([c]);
  assert.equal(commands.filter(a => a.call === 'Cursor_CheckObject').length, 4);
  assert.equal(commands.filter(a => a.call === 'Cursor_doingOkKey').length, 1);
  assert.ok(commands.some(a => a.watch === 'EventMgr_OnEventMsgOkKey'));
  assert.ok(commands.some(a => a.call === 'Objects_setShow' && JSON.stringify(a.args) === '[5,0,0]'));
  assert.ok(!commands.some(a => a.write || a.call === 'EventMgr_onFunctions' || a.call === 'EventMgr_checkEvent'));
  assert.throws(() => noeventCommands([])); assert.throws(() => noeventCommands([c, c, c, c]));
});

test('target comparison keeps a blocked click, matching neighbor and hidden-object counterfactual separate', () => {
  const c = fixture(), r = compareNoeventResults([c], fakeNative(c));
  assert.deepEqual(r.rows[0].summary, { probes: 2, differences: 1, equal: 1, original_rejects_web_target: 1 });
  assert.equal(r.rows[0].witness_native_event, -999); assert.equal(r.rows[0].counterfactual_hidden_native_event, 4);
  assert.equal(r.rows[0].counterfactual_matches_web, true); assert.deepEqual(r.native_ok_dispatches, []);
});

test('lost, reordered and surplus native observations cannot be treated as matching', () => {
  const c = fixture(), full = fakeNative(c);
  for (const change of [r => r.observations.pop(), r => r.observations.splice(3, 1), r => r.observations.push({ call: 'getCursorX', r0: 23 }),
    r => { r.observations[3].call = 'getCursorY'; }, r => { r.status = 'INCOMPLETE'; }]) {
    const r = structuredClone(full); change(r); assert.throws(() => compareNoeventResults([c], r));
  }
});

test('cursor clamp, active edge, collision dimensions and supplied native layout are verified', () => {
  const c = fixture(), full = fakeNative(c);
  for (const field of ['getCursorX', 'getCursorColW', 'Cursor_GetCurCanMoveEdge']) {
    const r = structuredClone(full); r.observations.find(o => o.call === field).r0++; assert.throws(() => compareNoeventResults([c], r), /cursor\/edge\/shape/);
  }
  const bad = structuredClone(full); bad.observations[2].hex = '00'.repeat(44); assert.throws(() => compareNoeventResults([c], bad), /object projection/);
});

test('a real unexpected native event dispatch is retained, never relabeled zero', () => {
  const c = fixture(), r = fakeNative(c); r.observed_calls.push({ name: 'EventMgr_OnEventMsgOkKey', args: [4] });
  assert.equal(compareNoeventResults([c], r).native_ok_dispatches.length, 1);
  r.observed_calls.push({ name: 'unknown' }); assert.throws(() => compareNoeventResults([c], r));
});

test('normal ending15 inputs earn all nine map32 candidate motions, with real model inspection witnesses', async () => {
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m);
  // Unit discovery fixture reconstructed from committed collision results, not
  // a replacement native oracle and not a dependency on ignored scratch logs.
  // The original-native rectangles live in a test fixture: the audit document
  // that used to hold them was removed by e9ca16f61 (historical evidence).
  const index = { collision: JSON.parse(readFileSync(resolve(root, 'tests/fixtures/rop1-collision-native-differences.json'), 'utf8')) };
  const differences = new Map(index.collision.differences.map(r => [`${r.map}/${r.index}/${r.motion}`, r]));
  const rows = collisionCases(m, corpus, m.mapsJson.maps.map(m => m.id)).map(r => ({ ...r,
    native: differences.get(`${r.map}/${r.index}/${r.motion}`)?.native ?? r.model ?? { x: 0, y: 0, w: 0, h: 0 } }));
  const plan = await collectNoeventCases(root, { original_map_digest: corpus.raw_map_digest, rows }, [15]);
  assert.equal(plan.cases.length, 9); assert.ok(plan.cases.every(c => c.map === 32 && c.source.ending === 15));
  assert.deepEqual(new Set(plan.cases.map(c => c.blocker.index)), new Set([3, 4, 5]));
  assert.deepEqual(new Set(plan.cases.map(c => c.blocker.seq)), new Set([0, 1, 2]));
  assert.ok(plan.cases.every(c => c.witness.executed.length && c.probes.length === 256));
  await assert.rejects(collectNoeventCases(root, { original_map_digest: corpus.raw_map_digest, rows: [] }, [15]), /Missing original/);
});

test('priority CLI rejects unknown, duplicate, missing options and evidence overwrites', () => {
  const script = resolve(root, 'tools/rop-audit/rop1-noevent-priority-cpu-audit.mjs');
  for (const args of [['--output', script], ['--root'], ['--root', root, '--root', root], ['--bad']]) assert.equal(spawnSync(process.execPath, [script, ...args], { windowsHide: true }).status, 2);
});
