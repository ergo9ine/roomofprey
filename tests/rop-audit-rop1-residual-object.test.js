import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { sha } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { projectFlow, projectWrites, projectRetry, projectMapEntry, projectedInputAllowed } from '../tools/rop-audit/rop1-residual-flow-review.mjs';
import { objectLanes, persistenceCases, persistenceCommands, comparePersistence, zoneCommands, compareZones, OBJECT_FLAGS, objectRunnerFiles, validateImportedCpu } from '../tools/rop-audit/rop1-residual-object-review.mjs';

const objects = { sprites: [{ map: 2, index: 0, emptyMotions: [1] }], zones: [{ map: 15, index: 5, condition: 0, offset: 70, event: 8 }] };
const config = { events: [15], quests: [], objects };
const state = { map: 2, event: null, clear: 0, events: 1, quests: [], pending: null, npc: [0], zones: [false] };
const c = { map: 2, index: 0, resource: 6, motion: 1, clear: 0, native: { x: 104, y: 160, w: 0, h: 0 } };

test('four declared lanes cover exactly the outstanding functions, with clock refinement only where needed', () => {
  const lanes = objectLanes(); assert.deepEqual(lanes.map(l => `${l.map}/${l.function}`), ['2/16', '15/13', '24/21', '28/12']);
  assert.equal(lanes[0].options.trackTimer, true); assert.ok(lanes[0].options.events.includes(15));
  assert.ok(lanes.slice(1).every(l => !l.options.trackTimer));
  assert.deepEqual(lanes.flatMap(l => l.options.objects.sprites.flatMap(s => s.emptyMotions)), [1, 0, 1, 2, 1, 2]);
});

test('original op30 projection persists only the declared map/index and retry preserves these banks', () => {
  const updated = projectWrites([state], { opcode: 30, operands: [0, 1] }, config)[0];
  assert.deepEqual(updated.npc, [1]); assert.deepEqual(state.npc, [0]);
  assert.deepEqual(projectWrites([updated], { opcode: 30, operands: [1, 0] }, config)[0].npc, [1]);
  assert.deepEqual(projectWrites([{ ...updated, map: 15 }], { opcode: 30, operands: [0, 0] }, config)[0].npc, [1]);
  assert.deepEqual(projectRetry(updated, config).npc, [1]);
  assert.deepEqual(projectMapEntry(updated, 15, config).zones, [true]);
  assert.deepEqual(projectMapEntry(updated, 16, config).zones, [false]);
});

test('tracked zero colliders and hidden zones reject only their own input sources', () => {
  assert.equal(projectedInputAllowed({ kind: 'sprites', index: 0 }, state, config), true);
  assert.equal(projectedInputAllowed({ kind: 'sprites', index: 0 }, { ...state, npc: [1] }, config), false);
  assert.equal(projectedInputAllowed({ kind: 'doors', index: 0 }, { ...state, npc: [1] }, config), true);
  assert.equal(projectedInputAllowed({ kind: 'sprites', index: 1 }, { ...state, npc: [1] }, config), true);
  const zone = { kind: 'zone-assignment', site: { chunk: 0, offset: 70 } };
  assert.equal(projectedInputAllowed(zone, { ...state, map: 15 }, config), false);
  assert.equal(projectedInputAllowed(zone, { ...state, map: 15, zones: [true] }, config), true);
  assert.equal(projectedInputAllowed({ ...zone, site: { chunk: 0, offset: 78 } }, { ...state, map: 15 }, config), true);
  assert.equal(projectedInputAllowed({ kind: 'map-entry' }, state, config), false);
  assert.equal(projectedInputAllowed({ kind: 'event-replacement' }, state, config), false);
  assert.equal(projectedInputAllowed({ kind: 'timer-expiry' }, state, config), true);
});

test('zone visibility is scene-local, op33 tests equality to one, and map reentry rebuilds defaults', () => {
  const live = { ...state, map: 15, zones: [true] };
  for (const show of [0, 1, 2, 255]) assert.deepEqual(projectWrites([live], { opcode: 33, operands: [6, 5, show] }, config)[0].zones, [show === 1]);
  assert.deepEqual(projectWrites([live], { opcode: 33, operands: [5, 5, 0] }, config)[0].zones, [true]);
  assert.deepEqual(projectWrites([live], { opcode: 33, operands: [6, 6, 0] }, config)[0].zones, [true]);
  assert.deepEqual(projectMapEntry({ ...live, zones: [false] }, 15, config).zones, [true]);
});

function fixture({ zone = false, guarded = false, replacement = false } = {}) {
  const fn = id => ({ kind: 'func', id }), cond = (code, operands, offset = 0) => ({ kind: 'cond', code, operands, offset });
  const defs = [
    { id: 105, tree: [fn(0)], sprites: [] },
    { id: 2, tree: zone ? [...(guarded ? [cond(6, [0])] : []), fn(0), cond(3, [10, 0, 10, 0, 4, 4, 7], 20)] : [fn(0)], sprites: [{ eventId: 7 }] },
    { id: 16, tree: [], sprites: [] },
  ];
  const m = { mapsJson: { maps: defs.map((d, i) => ({ id: d.id, sprites: d.sprites, doors: [], conditions: { chunks: [{ id: 0, hex: i.toString(16).padStart(2, '0') }, { id: 7, hex: 'ff' }] }, functions: { chunks: [{ id: 0 }, { id: 1 }] } })) },
    script: { parseConditionChunk: b => b[0] === 255 ? [fn(1)] : defs[b[0]].tree } };
  const corpus = { sites: [{ map: 105, chunk: 0, offset: 0, opcode: 25, operands: [2] },
    { map: 2, chunk: 0, offset: 0, opcode: 30, operands: [0, 1] }, ...(zone ? [{ map: 2, chunk: 0, offset: 3, opcode: 33, operands: [6, 0, 0] }] : []),
    ...(replacement ? [{ map: 2, chunk: 0, offset: 7, opcode: 20, operands: [0] }] : [])],
  conditions: zone ? [{ map: 2, chunk: 0, offset: 20, code: 3, operands: [10, 0, 10, 0, 4, 4, 7] }] : [] };
  const options = { events: [], quests: [], objects: { sprites: [{ map: 2, index: 0, emptyMotions: [1] }], zones: zone ? [{ map: 2, index: 0, condition: 0, offset: 20, event: 7 }] : [] } };
  return { m, corpus, options };
}

test('forced entry writes close sprite inputs; hidden entry zone is set before queued hide function', () => {
  for (const zone of [false, true]) {
    const f = fixture({ zone }), flow = projectFlow(f.m, f.corpus, f.options);
    assert.ok(flow.summary.fixed_point); assert.ok(!flow.function_states['2/1']);
    assert.ok(flow.states.filter(n => n.state.map === 2 && n.state.event === null).every(n => n.state.npc[0] === 1 && (!zone || !n.state.zones[0])));
    const ungated = projectFlow(f.m, f.corpus, { events: [], quests: [] }); assert.ok(ungated.function_states['2/1']);
  }
});

test('projection refuses repeated or conditional zone setup and unreviewed NPC reset/restore domains', () => {
  for (const opts of [{ zone: true, guarded: true }, { zone: true, replacement: true }]) {
    const f = fixture(opts); assert.throws(() => projectFlow(f.m, f.corpus, f.options));
  }
  for (const map of [17, 20, 100]) {
    const f = fixture(); f.options.objects.sprites[0].map = map; assert.throws(() => projectFlow(f.m, f.corpus, f.options));
  }
  const bad = fixture(); bad.corpus.sites[1].operands[1] = 4; assert.throws(() => projectFlow(bad.m, bad.corpus, bad.options));
});

function fakeNative(commands, result = () => 0, read = () => '') {
  return { status: 'CALLS_RETURNED',
    calls: commands.filter(c => c.call).map(c => ({ name: c.call, args: (c.args ?? []).map(a => typeof a === 'number' ? a : 0x30000100), args_at_return: [result(c), 0, 0, 0] })),
    observations: commands.map(c => c.call ? { call: c.call, r0: result(c) } : c.read ? { read: c.read, hex: read(c) } : { supplied_state: c.write }) };
}

test('native persistence compares live, reload and retry on all clear tiers with original op30 tokens', () => {
  const cases = persistenceCases([c]); assert.deepEqual(cases.map(c => c.clear), [0, 1, 2]);
  const commands = persistenceCommands([c]);
  assert.deepEqual(commands.find(c => c.call === 'EventMgr_setObjScript').args, [30, { token_hex: '0001' }]);
  assert.equal(commands.filter(c => c.call === 'GameOver_initGame').length, 1);
  const read = Buffer.alloc(44); read.writeInt32LE(1, 36); read.writeInt32LE(6, 4);
  const result = cmd => cmd.call === 'getSwitchNpc' || cmd.call === 'getSwitchEvent' ? 1 : cmd.call === 'getEvtObjColX' ? 104 : cmd.call === 'getEvtObjColY' ? 160 : 0;
  const native = fakeNative(commands, result, () => read.toString('hex'));
  assert.deepEqual(comparePersistence([c], native).map(r => r.equal), [true, true, true]);
  const bad = structuredClone(native); const bytes = Buffer.from(bad.observations.find(o => o.read).hex, 'hex'); bytes.writeInt32LE(0, 36); bad.observations.find(o => o.read).hex = bytes.toString('hex');
  assert.equal(comparePersistence([c], bad)[0].equal, false);
  const wrongAddress = structuredClone(native); wrongAddress.observations.find(o => o.read).read.offset = 44; assert.throws(() => comparePersistence([c], wrongAddress));
  assert.throws(() => comparePersistence([c], { ...native, calls: native.calls.slice(1) }));
  assert.throws(() => persistenceCommands([])); assert.ok(OBJECT_FLAGS.includes(61));
});

test('zone selection compares real event8 with visible and hidden controls without hiding mismatches', () => {
  const z = { motion: 0, show: 1, setup: [[52, 0, 121, 0, 12, 45, 8]], points: [{ x: 52, y: 130 }] };
  const commands = zoneCommands([z]), native = fakeNative(commands, cmd => cmd.call === 'Cursor_getCurEvtNum' ? 8 : 0);
  assert.equal(compareZones([z], native)[0].equal, true);
  const hidden = { ...z, show: 0 }, hiddenNative = fakeNative(zoneCommands([hidden]), cmd => cmd.call === 'Cursor_getCurEvtNum' ? 9 : 0);
  assert.equal(compareZones([hidden], hiddenNative)[0].equal, true);
  const wrong = fakeNative(zoneCommands([hidden]), cmd => cmd.call === 'Cursor_getCurEvtNum' ? 8 : 0);
  assert.equal(compareZones([hidden], wrong)[0].equal, false);
  assert.throws(() => compareZones([z], { ...native, observations: native.observations.slice(1) }));
});

test('object CLI refuses unknown, missing, duplicate options and overwrite', () => {
  const root = resolve(import.meta.dirname, '..'), script = resolve(root, 'tools/rop-audit/rop1-residual-object-review.mjs');
  for (const args of [['--bad'], ['--root'], ['--root', root, '--root', root], ['--output', script, '--baseline', script]])
    assert.equal(spawnSync(process.execPath, [script, ...args], { windowsHide: true }).status, 2);
});

test('runner inventory excludes only the unused disassembler and keeps launcher, CPU and projection code', () => {
  const files = objectRunnerFiles(); assert.ok(!Object.hasOwn(files, 'native_elf.py'));
  for (const name of ['run-native-elf.mjs', 'rop1_native_cpu.py', 'rop1-residual-object-review.mjs', 'rop1-residual-flow-review.mjs', 'source-fingerprint.mjs'])
    assert.match(files[name], /^[a-f0-9]{64}$/);
});

test('imported CPU records require unchanged source, guest, geometry, runtime and successful comparisons', () => {
  const file = resolve(import.meta.dirname, '../tools/rop-audit/rop1_native_cpu.py');
  const runtime = { files: { [file]: sha(readFileSync(file)) } };
  const report = { audit_kind: 'object-refined-residual-flow', pack: 1, status: 'INCOMPLETE', error: null,
    source_before: { fingerprint: 'source' }, source_after: { fingerprint: 'source' }, geometry: { sha256: 'geometry' } };
  const job = { kind: 'persistence', status: 'CALLS_RETURNED', guest_sha256: 'guest', runtime, error: null };
  const raw = { status: 'CALLS_RETURNED', guest_sha256: 'guest', runtime_before: runtime, runtime_after: runtime };
  const expected = { source: 'source', geometry: 'geometry', guest: 'guest', kind: 'persistence', commands: 'commands' };
  assert.doesNotThrow(() => validateImportedCpu(report, job, raw, expected));
  for (const mutate of [r => { r.error = 'prior failure'; }, r => { r.source_after.fingerprint = 'changed'; }, r => { r.geometry.sha256 = 'other'; }]) {
    const bad = structuredClone(report); mutate(bad); assert.throws(() => validateImportedCpu(bad, job, raw, expected));
  }
  assert.throws(() => validateImportedCpu(report, { ...job, commands_sha256: 'other' }, raw, expected));
  const drift = structuredClone(raw); drift.runtime_after.files[file] = 'bad'; assert.throws(() => validateImportedCpu(report, job, drift, expected));
  const changed = { files: { [file]: 'bad' } }; assert.throws(() => validateImportedCpu(report, { ...job, runtime: changed }, { ...raw, runtime_before: changed, runtime_after: changed }, expected));
});
