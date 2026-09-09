import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { FIRST_CHAPTER_ROUTE as first } from './headless/first-chapter-data.mjs';
import { ENDING1_ROUTE as ending } from './headless/fresh-ending1-data.mjs';
import { readVmCorpus } from '../tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs';
import { chapterApproachActions, STORY_BANKS } from '../tools/rop-audit/rop1-native-story-review.mjs';
import { WALL_ENTRY, wallKeys, replayWebWall } from '../tools/rop-audit/rop1-native-wall-story-review.mjs';
import { loadCycleModules, firstEndingActions, cycleMiniPlan, nativeCycleContract, nativeCycleMini,
  replayCycleMini, replayWebCycle, compareCycleMini, cycleWallView } from '../tools/rop-audit/rop1-native-cycle-review.mjs';

const root = resolve(import.meta.dirname, '..'), m = await loadCycleModules(root), corpus = readVmCorpus(root, m);
// Approved ROP1-B115 (S03-01, round 10): the APK's map-4 opcode-31 moves write unused door 6 so [123, 151] hits zone 16; the port moves sprite 6 to (117, 149) so [123, 151] hits sprite 6 (event 9). Keep the APK-comparator inputs on event 16 while asserting the improved route on event 9.
const apkFirst = first.map(step => (step.n === 35
  ? { ...step, action: { ...step.action, inspect: 16 }, eventId: 16 }
  : step));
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
const job = { wall: { prefix: { start_map: 105, max_frames: 3000, step_ms: 55, confirm_every: 1, host_call_limit: 80000000,
  actions: chapterApproachActions(apkFirst.slice(0, 101), m.originalContext) }, entry: structuredClone(WALL_ENTRY), keys: wallKeys() },
  actions: firstEndingActions(ending, m.originalContext), heap_limit_bytes: 0xc000000 };
const limits = [{ x: 77, y: 103 }, { x: 69, y: 95 }, { x: 23, y: 49 }];

test('first-ending continuation pins52 semantic actions and emits only real input stimuli', () => {
  assert.equal(job.actions.length, 52);
  assert.deepEqual(job.actions.filter(a => a.mini !== undefined).map(a => [a.id, a.mini]), [['109', 1], ['118', 2], ['134', 3], ['137', 4], ['153', 5]]);
  assert.deepEqual(job.actions.find(a => a.id === '135'), { id: '135', keys: [49] });
  assert.deepEqual(job.actions.find(a => a.id === '149'), { id: '149', world: [115, 196] });
  for (const [id, world] of [['108', [196, 46]], ['110', [196, 46]], ['129', [196, 103]]])
    assert.deepEqual(job.actions.find(a => a.id === id).world, world);
  for (const a of job.actions.filter(a => a.world)) {
    const p = ending.find(p => String(p.n) === a.id), map = m.originalContext.mapsJson.maps.find(x => x.id === p.mapId);
    const d = m.originalContext.imageDimensions[map.imageId];
    assert.ok(a.world[0] >= 4 && a.world[0] <= d.w - 10 && a.world[1] >= 4 && a.world[1] <= d.h - 10);
  }
  const badContext = { ...m.originalContext, imageDimensions: Object.fromEntries(Object.entries(m.originalContext.imageDimensions)
    .map(([key, value]) => [key, { ...value, w: value.w - 100 }])) };
  assert.throws(() => firstEndingActions(ending, badContext));
  assert.deepEqual(job.actions.find(a => a.id === '114').keys, [-16, 53, 54, 53, 56, 54, 53, 56, 53]);
  for (const mutate of [p => p.pop(), p => p[5].action.holdMs++, p => p[10].action.transferRow++, p => p[31].action.clear = false]) {
    const bad = structuredClone(ending); mutate(bad); assert.throws(() => firstEndingActions(bad, m.originalContext));
  }
});

test('five mini plans keep482 presses and598 rendered frames distinct from full-story coverage', () => {
  const plans = [1, 2, 3, 4, 5].map(cycleMiniPlan);
  assert.deepEqual(plans.map(p => p.length), [11, 25, 421, 10, 15]);
  assert.deepEqual(plans.map(p => p.reduce((a, op) => a + op.frames, 0)), [127, 25, 421, 10, 15]);
  assert.equal(plans.flat().length, 482);
  assert.equal(plans[0].filter(op => op.frames === 30).length, 4);
  assert.equal(plans[1].at(-2).key, -5);
  assert.deepEqual(plans[2].filter(op => [42, 48, 35].includes(op.key)).map(op => op.key), [42, 48, 35]);
  assert.throws(() => cycleMiniPlan(6));
});

test('ARM clear-use, slate layer keys, mini dispatch and ending owner spans are byte-pinned', () => {
  const bytes = readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')), c = nativeCycleContract(bytes);
  assert.equal(c.reviewed.length, 9); assert.equal(c.clear_use_key, 49); assert.deepEqual(c.slate_layer_keys, [42, 48, 35]);
  const bad = Buffer.from(bytes); bad[1000] ^= 1; assert.throws(() => nativeCycleContract(bad));
});

test('web mini plans earn their typed outcomes without result or state injection', () => {
  const out = [1, 2, 3, 4, 5].map(id => replayCycleMini(m, id, cycleMiniPlan(id), { slateLimits: limits }));
  assert.deepEqual(out.map(o => o.result.outcome), ['success', 'success', 'return', 'success', 'success']);
  assert.deepEqual(out[1].steps.at(-2).before.board, [0, 1, 2, 3, 4, 5, 6, 7, 99]);
  assert.deepEqual(out[2].steps.at(-1).before.positions, [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }]);
  assert.deepEqual(out[3].steps.at(-1).before.digits, [9, 3, 1]);
  assert.deepEqual(out[4].steps.at(-1).before.digits, [4, 8, 6]);
  for (const o of out) assert.deepEqual(o.steps.at(-1).after, { alive: false });
  const bad = cycleMiniPlan(2); bad[1].key = 53; assert.throws(() => replayCycleMini(m, 2, bad));
});

test('actual earned wall session is handed on without mutating the earlier wall trace', () => {
  assert.equal(first[34].action.inspect, 9);
  assert.equal(first[34].eventId, 9);
  let s; const w = replayWebWall(apkM, corpus, job.wall, apkFirst, value => { s = value; });
  assert.equal(s.mapId, 19); assert.deepEqual(s.game.itemSlots, []);
  const frozen = JSON.stringify(w); s.inspect(4); assert.equal(JSON.stringify(w), frozen);
  assert.throws(() => replayWebWall(apkM, corpus, job.wall, apkFirst, {}));
});

test('all155 actual web actions reach ending1 with898 new instruction observations', () => {
  const before = JSON.stringify([first, ending]), w = replayWebCycle(apkM, corpus, job, apkFirst, ending, limits);
  // Approved ROP1-B172 merges Map 22's entry tables, so the entry no longer
  // queues function 2 after minigame 4. The four instructions it used to run
  // are fn 2's 32(100)@0, 32(101)@2, 47(0,5)@4 and 28@7: all four counts below
  // are exactly 4 lower than before the correction (2837 -> 2833, 902 -> 898).
  // Approved ROP1-B270 adds Map 3's synthetic o33(6,4,0) zone re-hide
  // (APPROVED_CORRECTED_INSTRUCTION_SITES, synthetic: true) once on the
  // prefix wall route, so the total gains one back (2833 -> 2834).
  // Approved ROP1-B383 / B384 / B385 add nothing here: they are
  // APPROVED_SIDE_EFFECTS (src/game/vm.js) with no instruction-count
  // difference, so the total stays at 2834 and the ending segment stays 898.
  assert.equal(w.wall.prefix.instructions.length + w.wall.instructions.length + w.instructions.length, 2834);
  assert.equal(w.instructions.length, 898); assert.equal(w.phases.length, 52);
  assert.deepEqual(w.phases.at(-1).pending, { type: 'gameover', id: 1 }); assert.equal(w.phases.at(-1).map, 109);
  assert.equal(w.phases.at(-1).banks._switchEnd, '020000'); assert.equal(w.minis.length, 5);
  assert.deepEqual(w.menu.find(x => x.phase === '114').transfer.rows, [4, 14]);
  assert.equal(JSON.stringify([first, ending]), before, 'Historical route data remains untouched');
});

function fixture(id = 2) {
  // Synthetic projection fixture only: never counted as original execution.
  return { id, key_code: -9999, snapshot: { banks: Object.fromEntries(Object.entries(STORY_BANKS).map(([key, size]) => [key, '00'.repeat(size)])) },
    info: { pointer: 0x30100000, allocation_size: 24, hex: '00'.repeat(12) + 'ff' },
    data: { pointer: 0x30100100, allocation_size: 10, hex: '06000501040203076300' } };
}
test('raw mini projections enforce reviewed allocations, bounds and signed values', () => {
  const v = fixture(); assert.deepEqual(nativeCycleMini(v).board, [6, 0, 5, 1, 4, 2, 3, 7, 99]);
  assert.deepEqual(nativeCycleMini({ ...v, id: -1, info: null, data: null }), { alive: false });
  for (const mutate of [v => v.id = 6, v => v.key_code = '53', v => v.data.pointer = 0, v => v.data.pointer = 0x3c000000,
    v => v.data.allocation_size = 9, v => v.data.hex = '00', v => v.info.hex = '00', v => v.snapshot.banks._bag = '00']) {
    const bad = structuredClone(v); mutate(bad); assert.throws(() => nativeCycleMini(bad));
  }
  const dry = fixture(1), data = Buffer.alloc(165); data[158] = 255; data.writeBigInt64LE(1650n, 8); data.writeBigInt64LE(10000n, 56);
  dry.data = { pointer: 0x30100100, allocation_size: 392, hex: data.toString('hex') };
  const d = nativeCycleMini(dry); assert.equal(d.heat[0], 1650); assert.equal(d.stages[0], -1); assert.equal(d.delay[0], 10000);
});

test('a changed semantic mini sample remains a difference, not a normalized pass', () => {
  const v = fixture(), op = { key: 53, frames: 1 }, expected = nativeCycleMini(v);
  const rows = [{ op, before: v, after: v, ticks: [{ rendered: v }] }];
  const web = { steps: [{ op, before: structuredClone(expected), after: structuredClone(expected), ticks: [structuredClone(expected)] }] };
  assert.equal(compareCycleMini(rows, web).differences.length, 0);
  const bad = structuredClone(web); [bad.steps[0].after.board[0], bad.steps[0].after.board[1]] = [bad.steps[0].after.board[1], bad.steps[0].after.board[0]];
  assert.deepEqual(compareCycleMini(rows, bad).differences.map(d => d.at), ['0-after']);
});

test('component or incomplete traces cannot be promoted into an earned wall prefix', () => {
  for (const kind of ['original-arm-direct-mini-component', 'original-arm-earned-first-ending'])
    assert.throws(() => cycleWallView({ schema_version: 1, kind, status: 'INCOMPLETE', error: null }));
  assert.throws(() => cycleWallView({ schema_version: 1, kind: 'original-arm-earned-first-ending', status: 'FIRST_ENDING_BOUNDARY_REACHED', error: null,
    wall_boundary: { counts: { calls: 999 } } }));
});

function python(code, input = '') {
  const { python } = JSON.parse(execFileSync(process.execPath, [resolve(root, 'tools/rop-audit/run-native-elf.mjs'), '--probe'], { encoding: 'utf8', windowsHide: true }));
  const r = spawnSync(python, ['-c', `import sys\nsys.path.insert(0, ${JSON.stringify(resolve(root, 'tools/rop-audit'))})\n${code}`],
    { input, encoding: 'utf8', windowsHide: true, timeout: 20000 });
  assert.equal(r.error, undefined); assert.equal(r.status, 0, r.stderr);
}
test('CPU heap default remains64MiB, declared pages cap at192MiB and exhaustion is atomic', () => {
  python(`import inspect
from rop1_native_cpu import NativePack1,HEAP,STACK,DEFAULT_HEAP_BYTES,MAX_HEAP_BYTES
assert inspect.signature(NativePack1).parameters['heap_limit_bytes'].default==0x4000000
assert HEAP+MAX_HEAP_BYTES<STACK
for limit in (True,0,0x3ffffff,0x4000001,0xc001000,0x4000000*1.0,'67108864'):
    try: NativePack1(heap_limit_bytes=limit)
    except ValueError: pass
    else: raise AssertionError('Invalid heap limit accepted')
n=NativePack1.__new__(NativePack1);n.heap_limit_bytes=DEFAULT_HEAP_BYTES;n.next_heap=HEAP+DEFAULT_HEAP_BYTES-16;n.allocations={}
assert n.allocate(0)==HEAP+DEFAULT_HEAP_BYTES-16
before=n.heap_evidence();assert before['free_bytes']==0
for size in (1,16):
    try:n.allocate(size)
    except MemoryError:pass
    else:raise AssertionError('Exhausted heap accepted')
    assert n.heap_evidence()==before
for size in (True,False,-1,0x1000001,1.5,'16'):
    try:n.allocate(size)
    except ValueError:pass
    else:raise AssertionError('Invalid allocation accepted')
    assert n.heap_evidence()==before
callbacks={};n.host_boundary=lambda name,fn:callbacks.update({name:fn})
n.attach_environment()
assert callbacks['_ZN14AndroidService13getFreeMemoryEi']()==0
assert callbacks['_ZN14AndroidService14getTotalMemoryEi']()==DEFAULT_HEAP_BYTES
n.heap_limit_bytes=MAX_HEAP_BYTES
assert callbacks['_ZN14AndroidService13getFreeMemoryEi']()==MAX_HEAP_BYTES-DEFAULT_HEAP_BYTES
assert callbacks['_ZN14AndroidService14getTotalMemoryEi']()==MAX_HEAP_BYTES
`);
});

test('Python first-ending plan rejects state injection, wrong frames and unbounded host memory', () => {
  python(`import json,copy
from rop1_native_cycle_cpu import validate_job,mini_plan
j=json.load(sys.stdin);validate_job(j)
for a in j['actions']:
    if 'mini' in a:
        assert mini_plan(a['mini'])==a['ops']
        validate_job(dict(mini=a['mini'],ops=a['ops'],step_ms=55),True)
for key,value in [('banks',{}),('result',1),('restore',{}),('heap_limit_bytes',True),('heap_limit_bytes',0x4000000)]:
    bad=copy.deepcopy(j);bad[key]=value
    try:validate_job(bad)
    except ValueError:pass
    else:raise AssertionError('Invalid cycle input accepted')
for kind in ['boolean','frame','key','missing','clear']:
    bad=copy.deepcopy(j)
    if kind=='boolean':bad['actions'][5]['ops'][0]['frames']=True
    elif kind=='frame':bad['actions'][5]['ops'][1]['frames']+=1
    elif kind=='key':bad['actions'][14]['ops'][-2]['key']=53
    elif kind=='missing':bad['actions'].pop()
    else:bad['actions'][31]['keys']=[-16]
    try:validate_job(bad)
    except ValueError:pass
    else:raise AssertionError('Unreviewed cycle plan accepted')
`, JSON.stringify(job));
});
