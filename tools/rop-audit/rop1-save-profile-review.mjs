#!/usr/bin/env node
// Earned web checkpoints after later endings, plus controlled original ARM
// save/profile separation. Neither lane is a full native gameplay replay.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadMiniExitModules } from './rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';
import { readEndingPlans, replayEnding } from './rop1-all-endings-review.mjs';
import { checkpointMemory, fixedBank, readCheckpointContract } from './rop1-checkpoint-fast-audit.mjs';
import { projectNpcBank } from './rop1-npc-fast-audit.mjs';
import { drainStory, routeTuple } from './rop1-story-route-review.mjs';
import { ROOM_BOOT } from './rop1-scene-cpu-audit.mjs';
import { validateCallTrace } from './rop1-residual-timer-review.mjs';
import { objectRunnerFiles } from './rop1-residual-object-review.mjs';
import { runCpuJob, sha } from './rop1-cpu-render-harness.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const plain = value => JSON.parse(JSON.stringify(value));
const hex = bytes => Buffer.from(bytes).toString('hex');
export const SAVE_BANKS = Object.freeze([
  ['charBytes', '_switchChar', 7], ['keywordBytes', '_switchKeyword', 21],
  ['questBytes', '_switchQuest', 14], ['eventBytes', '_switchEvent', 27],
  ['minimapBytes', '_switchMap', 8], ['underBytes', '_switchUnder', 3],
]);
const WATCH = ['GameData_SaveGame', 'GameData_LoadGame', 'OptionMenu_SaveFile', 'MX_desEncrypt', 'MX_desDecrypt'];
export function projectCheckpoint(data) {
  assert.ok([0, 1].includes(data.route));
  assert.ok(Number.isInteger(data.mapId) && data.mapId >= 0 && data.mapId <= 127);
  assert.ok(data.inventory.length <= 15 && data.inventory.every(v => Number.isInteger(v) && v >= 0 && v < 100));
  return { _cntClear: hex([data.route]), _mapToLoad: hex([data.mapId]),
    ...Object.fromEntries(SAVE_BANKS.map(([key, symbol, size]) => [symbol, hex(fixedBank(data[key], size))])),
    _switchNPC: hex(projectNpcBank(data.npcSwitches)), _bag: hex([...data.inventory, ...Array(15 - data.inventory.length).fill(255)]) };
}
export function endingIds(bytes) {
  assert.ok(bytes.length === 3 && bytes.every(v => Number.isInteger(v) && v >= 0 && v <= 255));
  return Array.from({ length: 24 }, (_, i) => i).filter(i => bytes[i >> 3] >> (i & 7) & 1);
}
export function expectedEndings(before, id) {
  endingIds(before); assert.ok(Number.isInteger(id) && id >= 0 && id < 18);
  const result = [...before]; result[id >> 3] |= 1 << (id & 7); return result;
}
export function dirtyCheckpointFields(data) {
  const fields = projectCheckpoint(data);
  return { ...Object.fromEntries(Object.entries(fields).map(([symbol, value]) => [symbol, hex([...Buffer.from(value, 'hex')].map(v => v ^ 255))])),
    _cntClear: hex([1 - data.route]), _mapToLoad: hex([(data.mapId + 1) % 52]), _bag: hex(Array(15).fill(99)) };
}
export function checkpointReadback(session, mapId, data) {
  const game = session.game;
  return { ...data, route: game.clearCount, mapId,
    ...Object.fromEntries(SAVE_BANKS.map(([name]) => [name, [...game[name]]])),
    npcSwitches: plain(game.npcSwitches), inventory: [...game.itemSlots], timer: plain(game.timer), statusChanged: game.statusChanged };
}
// Intercept only observation boundaries. Original entry and instruction owners
// still execute, and both prototypes are restored even on a rejected load.
export function observeLoad(m, storage, profile, checkpoint) {
  const proto = m.core.GameSession.prototype, enter = proto.enterMap, execute = proto.execute;
  const entries = [], executed = [], trace = [];
  proto.enterMap = function(mapId) {
    if (!entries.length) entries.push({ data: checkpointReadback(this, mapId, checkpoint), profile: this.exportProfile() });
    return enter.call(this, mapId);
  };
  proto.execute = function(frame, ins) {
    executed.push({ map: this.mapId, chunk: frame.id, offset: ins.offset, opcode: ins.opcode, operands: [...ins.operands] });
    return execute.call(this, frame, ins);
  };
  try {
    const loaded = m.saves.loadGame(storage, m.saves.RUN_SLOT, { ...m.originalContext, profile }, { fingerprint: m.saveFingerprint });
    assert.ok(loaded?.session && !loaded.fallback); assert.equal(entries.length, 1);
    const s = loaded.session; drainStory(s, [], trace, true);
    return { before_entry: entries[0], executed, trace, terminal: routeTuple(s), profile: s.exportProfile(),
      after_state: plain(s.game) };
  } finally { proto.enterMap = enter; proto.execute = execute; }
}
export async function reviewEarnedProfiles(root, baseline) {
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m), { plans, prefix, inputs } = await readEndingPlans(root);
  m.saves = await import(pathToFileURL(resolve(root, 'src/packs/rop1/application/saves.js')).href);
  m.saveFingerprint = m.saves.fingerprintOf(JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'))));
  assert.equal(baseline.original_map_digest, corpus.raw_map_digest);
  const valid = new Set(corpus.sites.map(s => JSON.stringify(s))), missing = new Set(baseline.unexecuted_sites.map(s => JSON.stringify(s)));
  assert.equal(missing.size, baseline.summary.remaining_unexecuted);
  const rows = [], routes = [], best = new Map(), seen = new Set(), differences = [], newly = new Set();
  let earnedObservations = 0, saves = 0, duplicateLoads = 0;
  for (let id = 0; id < 18; id++) {
    const candidates = [];
    const replay = replayEnding(m, corpus, id, plans.get(id), prefix, { onBeforeAction(s, source) {
      if (!m.actions.isRoomIdle(s.snapshot()) || !m.saves.canSaveAt(s.snapshot()).ok) return;
      earnedObservations++;
      const storage = checkpointMemory(), remaining = s.game.timer.running ? s.game.timer.minutes * 60000 : 0;
      const saved = m.saves.saveGame(storage, m.saves.RUN_SLOT, s, { fingerprint: m.saveFingerprint, timerRemainingMs: remaining });
      saves++; const data = saved.envelope.checkpoint, profile = s.exportProfile();
      const score = Object.values(data).filter(Array.isArray).reduce((n, a) => n + a.filter(v => v !== 0).length, 0);
      if (!best.has(data.route) || best.get(data.route).score < score) best.set(data.route, { score, source, profile, data });
      candidates.push({ source, storage, data, saved_profile: profile });
    } });
    assert.equal(replay.review, null); routes.push({ ending: id, actions: replay.rows.length, saved_observations: candidates.length, profile: replay.profile });
    for (const c of candidates) {
      const key = JSON.stringify([c.data, c.saved_profile, replay.profile]);
      if (seen.has(key)) { duplicateLoads++; continue; } seen.add(key);
      const r = observeLoad(m, c.storage, replay.profile, c.data), before = r.before_entry;
      const equal = JSON.stringify(before.data) === JSON.stringify(c.data) && JSON.stringify(before.profile) === JSON.stringify(replay.profile)
        && JSON.stringify(r.profile) === JSON.stringify(replay.profile);
      const control = observeLoad(m, c.storage, c.saved_profile, c.data);
      const sameEntry = JSON.stringify({ game: r.after_state, terminal: r.terminal, executed: r.executed })
        === JSON.stringify({ game: control.after_state, terminal: control.terminal, executed: control.executed });
      const row = { source: c.source, checkpoint: c.data, saved_profile: c.saved_profile, later_profile: replay.profile,
        before_entry: before, terminal: r.terminal, profile: r.profile, equal, same_entry_as_earlier_profile: sameEntry,
        executed: r.executed, entry_trace: r.trace, storage_keys: [...c.storage.data.keys()] };
      rows.push(row); if (!equal || !sameEntry) differences.push(row);
      for (const site of [...r.executed, ...control.executed]) {
        const k = JSON.stringify(site); assert.ok(valid.has(k)); if (missing.delete(k)) newly.add(k);
      }
    }
    console.log(JSON.stringify({ phase: 'earned-save-profile', ending: id, saved: candidates.length, unique_loads: rows.length, differences: differences.length }));
  }
  assert.deepEqual([...best.keys()].sort(), [0, 1]);
  assert.ok([...inputs].every(([p, h]) => sha(readFileSync(resolve(root, p))) === h));
  return { source_baseline: baseline.source_fingerprint, original_map_digest: corpus.raw_map_digest, input_sha256: Object.fromEntries(inputs),
    rows, routes, native_seeds: [...best.values()].sort((a, b) => a.data.route - b.data.route), differences,
    summary: { endings: routes.length, earned_save_observations: earnedObservations, actual_saves: saves, unique_later_profile_loads: rows.length,
      earlier_profile_control_loads: rows.length, duplicate_load_inputs: duplicateLoads, differences: differences.length,
      newly_executed: newly.size, remaining_unexecuted: missing.size },
    new_sites: [...newly].map(k => JSON.parse(k)), unexecuted_sites: [...missing].map(k => JSON.parse(k)) };
}
export function saveProfileCommands(seed, ids = Array.from({ length: 18 }, (_, i) => i)) {
  assert.ok(ids.length && new Set(ids).size === ids.length && ids.every(id => Number.isInteger(id) && id >= 0 && id < 18));
  const fields = projectCheckpoint(seed.data), out = [...ROOM_BOOT, 'createItem'].map(call => ({ call }));
  // Deliberately installed after boot: regression coverage for cached native
  // OptionMenu_SaveFile/MX_desEncrypt that boot has already executed.
  out.push(...WATCH.map(watch => ({ watch })), { call: 'onMsgLoadMap', args: [seed.data.mapId] });
  for (const id of ids) {
    out.push({ call: 'OptionMenu_FirstSetting' }, ...endingIds(seed.profile.endings).map(e => ({ call: 'setSwitchEndOn', args: [e] })),
      ...Object.entries(fields).map(([symbol, value]) => ({ write: { symbol, hex: value } })), { call: 'GameData_SaveGame' },
      ...Object.entries(dirtyCheckpointFields(seed.data)).map(([symbol, value]) => ({ write: { symbol, hex: value } })),
      { call: 'setSwitchEndOn', args: [id] }, { call: 'setSwitchEndOn', args: [id] }, { call: 'GameData_LoadGame' },
      ...Object.entries(fields).map(([symbol, value]) => ({ read: { symbol, size: value.length / 2 } })),
      { read: { symbol: '_switchEnd', size: 3 } }, { call: 'OptionMenu_ReadFile' }, { read: { symbol: '_switchEnd', size: 3 } });
  }
  return out;
}
export function compareSaveProfiles(seed, ids, native) {
  validateCallTrace(saveProfileCommands(seed, ids).map(c => c.write ? { supplied_state: c.write } : c), native);
  const fields = projectCheckpoint(seed.data), reads = native.observations.filter(o => o.read), width = Object.keys(fields).length + 2;
  assert.equal(reads.length, ids.length * width);
  const expectedWatch = [], expectedStorage = [{ op: 'read', name: 'ot', size: 10 }, { op: 'write', name: 'ot', size: 10 }];
  const profileWrite = () => { expectedWatch.push({ name: 'OptionMenu_SaveFile' }, { name: 'MX_desEncrypt', size: 10 }); expectedStorage.push({ op: 'write', name: 'ot', size: 10 }); };
  const rows = ids.map((id, i) => {
    profileWrite(); for (let k = 0; k < endingIds(seed.profile.endings).length; k += 1) profileWrite();
    expectedWatch.push({ name: 'GameData_SaveGame' }, { name: 'MX_desEncrypt', size: 276 }); expectedStorage.push({ op: 'write', name: 'xk', size: 276 });
    if (!endingIds(seed.profile.endings).includes(id)) profileWrite();
    expectedWatch.push({ name: 'GameData_LoadGame' }, { name: 'MX_desDecrypt', size: 276 }, { name: 'MX_desDecrypt', size: 10 });
    expectedStorage.push({ op: 'read', name: 'xk', size: 276 }, { op: 'read', name: 'ot', size: 10 });
    const values = reads.slice(i * width, (i + 1) * width), actual = {};
    Object.entries(fields).forEach(([symbol, value], n) => {
      assert.deepEqual(values[n].read, { symbol, size: value.length / 2 }); actual[symbol] = values[n].hex;
    });
    for (const n of [width - 2, width - 1]) assert.deepEqual(values[n].read, { symbol: '_switchEnd', size: 3 });
    const endings = hex(expectedEndings(seed.profile.endings, id));
    return { saved_route: seed.data.route, supplied_later_route: 1 - seed.data.route, map: seed.data.mapId, ending: id, expected: fields, actual,
      expected_endings: endings, live_endings_after_load: values[width - 2].hex, persisted_endings_after_read: values[width - 1].hex,
      equal: JSON.stringify(actual) === JSON.stringify(fields) && values[width - 2].hex === endings && values[width - 1].hex === endings };
  });
  assert.deepEqual(native.observed_calls.map(c => ({ name: c.name, ...(c.name.startsWith('MX_des') ? { size: c.args[1] } : {}) })), expectedWatch, 'Missing/reordered native observer calls');
  assert.deepEqual(native.storage_events.map(({ op, name, size }) => ({ op, name, size })), expectedStorage);
  assert.ok(native.storage_events.filter(e => e.op === 'read' && e.name === 'xk').every(e => e.exists));
  assert.ok(native.storage_events.filter(e => e.op === 'write').every(e => /^[a-f0-9]{64}$/.test(e.sha256)));
  return rows;
}
const fingerprint = root => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true }));
async function main() {
  let root = process.cwd(), output, baseline; const args = process.argv.slice(2), flags = new Set();
  for (let i = 0; i < args.length; i++) {
    const k = args[i]; assert.ok(['--root', '--output', '--baseline'].includes(k) && !flags.has(k) && args[i + 1] && !args[i + 1].startsWith('--')); flags.add(k);
    const p = resolve(args[++i]); if (k === '--root') root = p; else if (k === '--output') output = p; else baseline = p;
  }
  assert.ok(output && baseline && !existsSync(output));
  const started = performance.now(), before = fingerprint(root), files = objectRunnerFiles(), baseBytes = readFileSync(baseline), base = JSON.parse(baseBytes);
  assert.equal(before.fingerprint, base.source_fingerprint); assert.equal(base.full_pack_parity, 'NOT_PROVEN');
  const contract = readCheckpointContract(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  let model = null, error = null; const jobs = [];
  try {
    model = await reviewEarnedProfiles(root, base);
    await Promise.all(model.native_seeds.map(async (seed, i) => {
      const ids = Array.from({ length: 18 }, (_, n) => n), commands = saveProfileCommands(seed, ids), path = `${output}.native-${i}.json`;
      const job = { path, commands_sha256: sha(JSON.stringify(commands)), seed, ids, rows: [], error: null }; jobs[i] = job;
      try {
        const native = await runCpuJob(root, commands, path);
        Object.assign(job, { sha256: sha(readFileSync(path)), status: native.status, guest_sha256: native.guest_sha256,
          runtime: native.runtime_before, calls: native.calls.length, observed_calls: native.observed_calls.length, storage_events: native.storage_events.length });
        assert.equal(native.guest_sha256, contract.native.sha256); assert.deepEqual(native.runtime_before, native.runtime_after);
        job.rows = compareSaveProfiles(seed, ids, native);
      } catch (e) { job.error = e.stack; }
      console.log(JSON.stringify({ phase: 'original-save-profile', route: seed.data.route, rows: job.rows.length, error: job.error }));
    }));
  } catch (e) { error = e.stack; }
  const after = fingerprint(root), filesAfter = objectRunnerFiles();
  const sealFailures = [];
  if (before.fingerprint !== after.fingerprint) sealFailures.push('game-source-drift');
  if (JSON.stringify(files) !== JSON.stringify(filesAfter)) sealFailures.push('runner-drift');
  if (sha(baseBytes) !== sha(readFileSync(baseline))) sealFailures.push('baseline-drift');
  const complete = !error && !sealFailures.length && jobs.length === 2 && jobs.every(j => !j.error && j.rows.length === 18);
  const differences = (model?.differences.length ?? 0) + jobs.flatMap(j => j.rows).filter(r => !r.equal).length;
  const result = { schema_version: 1, pack: 1, audit_kind: 'earned-checkpoints-with-later-profile-and-native-file-separation', full_pack_parity: 'NOT_PROVEN',
    status: !complete ? 'INCOMPLETE' : differences ? 'SAVE_PROFILE_REVIEW_REQUIRED' : 'DECLARED_SAVE_PROFILE_BOUNDARIES_MATCHED',
    source_before: before, source_after: after, runner_files_before: files, runner_files_after: filesAfter,
    runner_sha256_before: sha(JSON.stringify(files)), runner_sha256_after: sha(JSON.stringify(filesAfter)),
    baseline: { path: baseline, sha256: sha(baseBytes) }, contract_spans: contract.reviewed,
    profile_contract_spans: [[0x5e5d8, 52], [0x250b4, 184], [0x24ffc, 184], [0x3c020, 80], [0x5b0bc, 164], [0x5b3f0, 188]]
      .map(([address, size]) => ({ address, size, sha256: sha(contract.native.read(address, size)) })),
    model, jobs, differences, error, seal_failures: sealFailures, duration_ms: Math.round(performance.now() - started),
    not_checked: ['Original CPU receives explicitly supplied run banks from two earned web checkpoints; this is not native new-game-to-ending play',
      'Native matrix changes one ending bit at a time after route0/1 saves; not every possible profile/option/history combination',
      'Web save/load uses isolated memory storage and supplied remaining clock, not browser persistence or real elapsed time',
      'Native storage adapter is below the original encryption/decryption; no Android filesystem/OS durability certificate',
      'Web map-entry continuations and earlier-profile controls execute actual model code, not independent native C0 parity',
      'Native comparisons cover saved run banks/map/route/items/NPC and live/persisted ending bank, not timer/playtime fields or profile option permutations',
      'No whole-pack, pixel/audio, arbitrary-input or global unreachability certification'] };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ output, status: result.status, summary: model?.summary, native_rows: jobs.reduce((n, j) => n + j.rows.length, 0), differences, error, seal_failures: sealFailures, duration_ms: result.duration_ms }));
  process.exitCode = complete && !differences ? 0 : 2;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
