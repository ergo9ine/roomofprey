import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { projectCheckpoint, dirtyCheckpointFields, endingIds, expectedEndings, checkpointReadback, observeLoad, saveProfileCommands, compareSaveProfiles } from '../tools/rop-audit/rop1-save-profile-review.mjs';
import { checkpointContext, checkpointMemory } from '../tools/rop-audit/rop1-checkpoint-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const data = { route: 1, mapId: 2, charBytes: [1], keywordBytes: [2], questBytes: [3], eventBytes: [4],
  minimapBytes: [5], underBytes: [6], npcSwitches: { 2: { 0: 1, 1: 2 } }, inventory: [3, 42] };
const seed = { data, profile: { endings: [2, 0, 0] } };

test('checkpoint projection keeps fixed native widths, packed NPC order and empty bag sentinel', () => {
  const p = projectCheckpoint(data);
  assert.equal(p._cntClear, '01'); assert.equal(p._mapToLoad, '02');
  assert.equal(p._switchChar, '01000000000000'); assert.equal(p._switchNPC.length, 286);
  assert.equal(Buffer.from(p._switchNPC, 'hex')[4], 0x60);
  assert.equal(p._bag, '032a' + 'ff'.repeat(13));
  const dirty = dirtyCheckpointFields(data);
  assert.equal(dirty._cntClear, '00'); assert.equal(dirty._mapToLoad, '03'); assert.equal(dirty._bag, '63'.repeat(15));
  assert.equal(dirtyCheckpointFields({ ...data, route: 0 })._cntClear, '01');
  for (const invalid of [{ ...data, route: 2 }, { ...data, mapId: 128 }, { ...data, inventory: [100] },
    { ...data, charBytes: Array(8).fill(0) }, { ...data, npcSwitches: { 2: { 0: 4 } } }]) assert.throws(() => projectCheckpoint(invalid));
});

test('profile union retains all24 bits while restricting authored new endings to0..17', () => {
  assert.deepEqual(endingIds([2, 0, 128]), [1, 23]);
  assert.deepEqual(expectedEndings([2, 0, 128], 17), [2, 0, 130]);
  assert.deepEqual(expectedEndings([2, 0, 128], 1), [2, 0, 128]);
  assert.throws(() => expectedEndings([0, 0, 0], 18)); assert.throws(() => endingIds([0, 256, 0]));
});

test('original job uses real map resource before save, late watchers, dirty banks and duplicate unlock control', () => {
  const commands = saveProfileCommands(seed, [1, 17]);
  assert.ok(commands.findIndex(c => c.call === 'onMsgLoadMap') < commands.findIndex(c => c.call === 'GameData_SaveGame'));
  assert.ok(commands.findIndex(c => c.watch === 'MX_desEncrypt') > commands.findIndex(c => c.call === 'MainFrame_Initialize'));
  assert.equal(commands.filter(c => c.call === 'GameData_LoadGame').length, 2);
  assert.equal(commands.filter(c => c.call === 'setSwitchEndOn').length, 6);
  assert.equal(commands.filter(c => c.write?.symbol === '_switchNPC').length, 4);
  for (const ids of [[], [18], [1, 1]]) assert.throws(() => saveProfileCommands(seed, ids));
});

function fakeCpu(s, id) {
  const commands = saveProfileCommands(s, [id]), fields = projectCheckpoint(s.data), endings = Buffer.from(expectedEndings(s.profile.endings, id)).toString('hex');
  const observed_calls = [], storage_events = [{ op: 'read', name: 'ot', size: 10, exists: false }];
  const write = (name, size) => storage_events.push({ op: 'write', name, size, sha256: 'a'.repeat(64) });
  write('ot', 10);
  const watch = (name, size) => observed_calls.push({ name, args: [0, size ?? 0] });
  const profile = () => { watch('OptionMenu_SaveFile'); watch('MX_desEncrypt', 10); write('ot', 10); };
  profile(); for (const _id of endingIds(s.profile.endings)) profile();
  watch('GameData_SaveGame'); watch('MX_desEncrypt', 276); write('xk', 276);
  if (!endingIds(s.profile.endings).includes(id)) profile();
  watch('GameData_LoadGame'); watch('MX_desDecrypt', 276); watch('MX_desDecrypt', 10);
  storage_events.push({ op: 'read', name: 'xk', size: 276, exists: true }, { op: 'read', name: 'ot', size: 10, exists: true });
  return { status: 'CALLS_RETURNED', observed_calls, storage_events,
    calls: commands.filter(c => c.call).map(c => ({ name: c.call, args: c.args ?? [], args_at_return: [0, 0, 0, 0] })),
    observations: commands.map(c => c.call ? { call: c.call, r0: 0 } : c.write ? { supplied_state: c.write }
      : c.read ? { read: c.read, hex: c.read.symbol === '_switchEnd' ? endings : fields[c.read.symbol] } : c) };
}

test('CPU comparator binds every bank, both ending readbacks and complete encrypted I/O order', () => {
  for (const id of [1, 17]) {
    const native = fakeCpu(seed, id); assert.equal(compareSaveProfiles(seed, [id], native)[0].equal, true);
    for (const symbol of ['_cntClear', '_switchEvent', '_switchNPC', '_bag', '_switchEnd']) {
      const bad = structuredClone(native), row = bad.observations.find(o => o.read?.symbol === symbol);
      row.hex = 'ff' + row.hex.slice(2); assert.equal(compareSaveProfiles(seed, [id], bad)[0].equal, false);
    }
    const bad = structuredClone(native); bad.observations.at(-1).hex = '000000';
    assert.equal(compareSaveProfiles(seed, [id], bad)[0].equal, false);
    for (const mutate of [r => r.observed_calls.shift(), r => r.calls.pop(), r => r.storage_events.pop(),
      r => { r.observed_calls.find(c => c.name === 'MX_desEncrypt').args[1] = 276; },
      r => { r.storage_events.find(e => e.op === 'read' && e.name === 'xk').exists = false; },
      r => { r.observations.find(o => o.read).read.symbol = '_bag'; }]) {
      const changed = structuredClone(native); mutate(changed); assert.throws(() => compareSaveProfiles(seed, [id], changed));
    }
  }
});

test('web observer sees run banks and current profile before real entry, then restores both prototypes', async () => {
  const core = await import(pathToFileURL(resolve(root, 'src/game/vm.js')).href);
  const saves = await import(pathToFileURL(resolve(root, 'src/storage/saves.js')).href);
  const context = checkpointContext(), s = new core.GameSession(context); s.enterMap(110);
  const storage = checkpointMemory(), saved = saves.saveGame(storage, saves.RUN_SLOT, s), checkpoint = saved.envelope.checkpoint;
  const profile = { ...s.exportProfile(), endings: [2, 128, 1] }, proto = core.GameSession.prototype;
  const enter = proto.enterMap, execute = proto.execute;
  const result = observeLoad({ core, saves, originalContext: context }, storage, profile, checkpoint);
  assert.deepEqual(result.before_entry.data, checkpoint); assert.deepEqual(result.before_entry.profile, profile);
  assert.deepEqual(result.profile, profile); assert.equal(proto.enterMap, enter); assert.equal(proto.execute, execute);
  const changed = checkpointReadback({ game: { ...s.game, clearCount: 1 } }, 110, checkpoint);
  assert.equal(changed.route, 1); assert.notDeepEqual(changed, checkpoint);
  assert.throws(() => observeLoad({ core, saves: { ...saves, loadGame() { throw Error('deliberate rejection'); } }, originalContext: context }, storage, profile, checkpoint));
  assert.equal(proto.enterMap, enter); assert.equal(proto.execute, execute);
});

test('save/profile CLI refuses missing, repeated, unknown options and existing output', () => {
  const script = resolve(root, 'tools/rop-audit/rop1-save-profile-review.mjs');
  for (const args of [[], ['--bad'], ['--root'], ['--root', root, '--root', root], ['--output', script, '--baseline', script]])
    assert.equal(spawnSync(process.execPath, [script, ...args], { windowsHide: true }).status, 2);
});
