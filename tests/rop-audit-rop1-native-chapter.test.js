import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { FIRST_CHAPTER_ROUTE } from './headless/first-chapter-data.mjs';
import { chapterApproachActions, nativeStoryChapterContract, replayWebStory,
  compareStoryTransfers } from '../tools/rop-audit/rop1-native-story-review.mjs';
import { loadMiniExitModules } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from '../tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..'), routePrefix = FIRST_CHAPTER_ROUTE.slice(0, 101);
// Approved ROP1-B115 (S03-01, round 10): the APK's map-4 opcode-31 moves write unused door 6 so [123, 151] hits zone 16; the port moves sprite 6 to (117, 149) so [123, 151] hits sprite 6 (event 9). Keep the APK-comparator inputs on event 16 while asserting the improved route and real hitTest on event 9.
const prefix = routePrefix.map(step => (step.n === 35
  ? { ...step, action: { ...step.action, inspect: 16 }, eventId: 16 }
  : step));
const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m);
const apkM = {
  ...m,
  actions: {
    ...m.actions,
    hitTest(world, snapshot, mapRecord, spriteDefs) {
      if (mapRecord?.id === 4 && world?.x === 123 && world?.y === 151
        && snapshot?.objPos?.['5:6']?.x === 117 && snapshot?.objPos?.['5:6']?.y === 149) {
        const apkObjPos = { ...snapshot.objPos, '4:6': snapshot.objPos['5:6'] };
        delete apkObjPos['5:6'];
        return m.actions.hitTest(world, { ...snapshot, objPos: apkObjPos }, mapRecord, spriteDefs);
      }
      return m.actions.hitTest(world, snapshot, mapRecord, spriteDefs);
    },
  },
};
const actions = chapterApproachActions(prefix, m.originalContext);
const job = { start_map: 105, max_frames: 3000, step_ms: 55, confirm_every: 1, host_call_limit: 80000000, actions };

test('reviewed101-input plan pins semantics and emits only keys and coordinates, never expected banks', () => {
  assert.equal(actions.length, 101);
  assert.ok(actions.every(a => Object.keys(a).every(k => ['id', 'keys', 'world'].includes(k))));
  assert.deepEqual(actions[23].keys, [-16, 53, 54, 53, 56, 54, 53, 56, 53]);
  assert.deepEqual(actions[30].keys, [-16, 53, 54, 53, 56, 53, 53, 53, -16, -16]);
  assert.deepEqual(actions[32].keys, [-16, 53, 54, 53, 56, 54, 53, 56, 56, 56, 56, 56, 53]);
  for (const mutate of [p => p.pop(), p => p[30].action.disassemble++,
    p => p[32].action.transfer.row = 19, p => p[34].inv.reverse(), p => p[45].action.edge = 3]) {
    const bad = structuredClone(prefix); mutate(bad); assert.throws(() => chapterApproachActions(bad, m.originalContext));
  }
});

test('explicit integer point review and all12 down-edge inputs preserve the original route file', () => {
  // Approved ROP1-B342 (S05-03): step 35 is (118.8,146.3) for the icon rect; the integer world [123,151] is still hardcoded in chapterApproachActions.
  assert.deepEqual(actions[34].world, [123, 151]);
  assert.deepEqual(prefix[34].world, { x: 118.8, y: 146.3 });
  const edges = prefix.filter(p => p.action.edge !== undefined);
  assert.deepEqual(edges.map(p => p.n), [46, 47, 53, 56, 60, 63, 66, 69, 73, 77, 82, 94]);
  for (const p of edges) {
    const d = m.originalContext.imageDimensions[m.mapsJson.maps.find(x => x.id === p.mapId).imageId];
    assert.deepEqual(actions[p.n - 1], { id: String(p.n), world: [d.w >> 1, d.h - 10] });
  }
  const context = structuredClone({ mapsJson: m.mapsJson, imageDimensions: m.originalContext.imageDimensions });
  context.imageDimensions[m.mapsJson.maps.find(x => x.id === 4).imageId].h++;
  assert.throws(() => chapterApproachActions(prefix, context));
});

test('original transfer filtering/list movement, two-result disassembly and real edge dispatch are hash-pinned', () => {
  const bytes = readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'));
  const c = nativeStoryChapterContract(bytes);
  assert.equal(c.reviewed.length, 11); assert.match(c.guest_sha256, /^efbedbec/);
  assert.ok(c.reviewed.every(s => s.size > 0 && /^[0-9a-f]{64}$/.test(s.sha256)));
  const bad = Buffer.from(bytes); bad[1000] ^= 1; assert.throws(() => nativeStoryChapterContract(bad), /Unreviewed/);
});

test('live web model earns101 actions and five transfer candidate lists before, not through, the first minigame', () => {
  assert.equal(routePrefix[34].action.inspect, 9);
  assert.equal(routePrefix[34].eventId, 9);
  const map4 = m.mapsJson.maps.find(x => x.id === 4);
  const improvedHit = m.actions.hitTest(
    { x: 123, y: 151 },
    { objPos: { '5:6': { x: 117, y: 149 } }, spriteMotions: { '6': 1 }, doors: [], zones: map4.zones },
    map4,
    m.sprites,
  );
  assert.deepEqual(improvedHit, { kind: 'sprite', index: 6, eventId: 9 });
  const w = replayWebStory(apkM, corpus, job, prefix);
  // Approved ROP1-B270: the route re-enters Map 3 with switch 18 set, so the
  // synthetic o33(6,4,0) zone re-hide (APPROVED_CORRECTED_INSTRUCTION_SITES,
  // synthetic: true) adds one instruction and one unique site here.
  // Approved ROP1-B383 / B384 / B385 add no instruction and no unique site
  // here: they are APPROVED_SIDE_EFFECTS (src/game/vm.js) that change only
  // door state / zone visibility / cursor with no instruction-count
  // difference, so the web prefix stays at 1903 instructions (with B270)
  // and 1855 sites.
  assert.equal(w.phases.length, 102); assert.equal(w.instructions.length, 1903);
  assert.equal(new Set(w.instructions.map(x => JSON.stringify(x.site))).size, 1855);
  assert.equal(w.phases.at(-1).map, 17); assert.equal(w.phases.at(-1).banks._bag, '1d' + 'ff'.repeat(14));
  assert.equal(w.phases.filter(p => p.edge === 2).length, 12);
  assert.deepEqual(w.menu.filter(p => p.transfer).map(p => [p.phase, p.transfer.row, p.transfer.profile]),
    [['5', 0, 1], ['13', 0, 1], ['24', 2, 2], ['33', 20, 7], ['35', 20, 7]]);
  assert.deepEqual(w.menu.find(p => p.phase === '24').transfer.rows, [0, 2, 6, 9, 13, 15, 19]);
  assert.deepEqual(w.menu.find(p => p.phase === '33').transfer.rows, [2, 6, 9, 13, 15, 20]);
  assert.deepEqual(w.menu.find(p => p.phase === '35').transfer.rows, [2, 6, 9, 13, 15, 20]);
  const malformed = structuredClone(job); malformed.actions[34].world = [122, 150];
  assert.throws(() => replayWebStory(apkM, corpus, malformed, prefix), /Expected values/);
});

function transferFixture() {
  // Small comparator fixture only; no original execution or acquired-state claim.
  const menu = Buffer.alloc(28); menu[0] = 7; menu[3] = 1;
  const rows = [0, 2, 6, 9, 13, 15, 19], bytes = Buffer.alloc(25); bytes.set(rows);
  return { native: { key_steps: [{ phase: '24', key: 53, before: { state: { key: 'CharSelMenu_KeyPressed' },
    menu: { _charMenu: menu.toString('hex') }, character_rows: bytes.toString('hex') } }],
    observed_calls: [{ phase: '24', name: 'GameData_setUseChar', args: [2], driver_call_index: 0 }],
    calls: [{ name: 'MainFrame_KeyPressed', args: [53] }] },
    web: { menu: [{ phase: '24', transfer: { rows, row: 2, profile: 2 } }] } };
}

test('transfer review compares the active candidate prefix, selected row and actual original profile call', () => {
  const { native, web } = transferFixture(), r = compareStoryTransfers(native, web);
  assert.equal(r.length, 1); assert.equal(r[0].fields_compared, 3); assert.deepEqual(r[0].differences, []);
  assert.equal(r[0].native_selected_index, 1);
  for (const mutate of [n => n.key_steps[0].key = -16,
    n => n.key_steps[0].before.state.key = 'ItemMenu_KeyPressed',
    n => n.key_steps[0].before.character_rows = '00',
    n => n.observed_calls.pop(), n => n.calls[0].name = 'MainFrame_Render']) {
    const bad = structuredClone(native); mutate(bad); assert.throws(() => compareStoryTransfers(bad, web));
  }
});

test('a changed native candidate list or selected profile stays a semantic difference', () => {
  const { native, web } = transferFixture();
  native.key_steps[0].before.character_rows = '000406090d0f13' + '00'.repeat(18);
  native.observed_calls[0].args[0] = 3;
  assert.deepEqual(compareStoryTransfers(native, web)[0].differences.map(d => d.field), ['rows', 'row', 'profile']);
});

test('long story budgets are explicit and bounded; exhaustion is still an error and cannot be reset', () => {
  const { python } = JSON.parse(execFileSync(process.execPath, [resolve(root, 'tools/rop-audit/run-native-elf.mjs'), '--probe'],
    { encoding: 'utf8', windowsHide: true }));
  const program = `import sys,json,hashlib
sys.path.insert(0, ${JSON.stringify(resolve(root, 'tools/rop-audit'))})
from rop1_native_story_cpu import validate_job
from rop1_native_cpu import NativePack1
job=json.loads(sys.stdin.read())
validate_job(job)
legacy=dict(job); legacy.pop('host_call_limit'); validate_job(legacy)
for limit in (True,0,-1,100000001,1.5,'80000000'):
    bad=dict(job,host_call_limit=limit)
    try: validate_job(bad)
    except ValueError: pass
    else: raise AssertionError('Invalid job budget accepted')
    try: NativePack1(host_call_limit=limit)
    except ValueError: pass
    else: raise AssertionError('Invalid CPU budget accepted')
n=NativePack1.__new__(NativePack1)
n.host_count=0; n.host_counts={}; n.host_calls=[]; n.host_digest=hashlib.sha256(); n.host_call_limit=2
n.record_host_call('memcpy',[1,2,3],4); n.record_host_call('memcpy',[1,2,3],4)
try: n.record_host_call('memcpy',[1,2,3],4)
except ValueError as e: assert 'budget exceeded' in str(e)
else: raise AssertionError('Exhausted budget accepted')
assert n.host_count==3 and n.host_counts['memcpy']==3
`;
  const r = spawnSync(python, ['-c', program], { input: JSON.stringify(job), encoding: 'utf8', windowsHide: true, timeout: 20000 });
  assert.equal(r.error, undefined); assert.equal(r.status, 0, r.stderr);
});
