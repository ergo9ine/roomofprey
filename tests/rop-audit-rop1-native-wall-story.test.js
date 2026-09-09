import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { FIRST_CHAPTER_ROUTE as route } from './headless/first-chapter-data.mjs';
import { loadMiniExitModules } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from '../tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs';
import { chapterApproachActions, replayWebStory, projectStoryBanks } from '../tools/rop-audit/rop1-native-story-review.mjs';
import { wallKeys, WALL_ENTRY, nativeWallContract, nativeWallProjection, replayWebWall,
  projectLiveStoryBanks, wallPrefixView } from '../tools/rop-audit/rop1-native-wall-story-review.mjs';

const root = resolve(import.meta.dirname, '..'), m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m);
// Approved ROP1-B115 (S03-01, round 10): the APK's map-4 opcode-31 moves write unused door 6 so [123, 151] hits zone 16; the port moves sprite 6 to (117, 149) so [123, 151] hits sprite 6 (event 9). Keep the APK-comparator inputs on event 16 while asserting the improved route on event 9.
const apkRoute = route.map(step => (step.n === 35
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
const job = { prefix: { start_map: 105, max_frames: 3000, step_ms: 55, confirm_every: 1, host_call_limit: 80000000,
  actions: chapterApproachActions(apkRoute.slice(0, 101), m.originalContext) }, entry: structuredClone(WALL_ENTRY), keys: wallKeys() };

test('wall continuation pins only menu, coordinate and103 key inputs', () => {
  assert.equal(job.keys.length, 103); assert.deepEqual(job.keys.slice(0, 4), [53, 50, 52, -16]);
  assert.equal(job.keys.filter(k => k === 53).length, 93);
  assert.deepEqual(job.entry, { id: '102', keys: [-16, 53, 53, 53], world: [149, 54] });
  assert.equal(job.prefix.actions.length, 101);
});

test('original wall render-key-process ordering, cap and real exit are byte-pinned', () => {
  const bytes = readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'));
  const c = nativeWallContract(bytes); assert.equal(c.exit.success_flags[0], 104); assert.equal(c.reviewed.length, 6);
  const bad = Buffer.from(bytes); bad[1000] ^= 1; assert.throws(() => nativeWallContract(bad));
});

test('read-only live-bank projection agrees at idle and does not export or restore a busy save', () => {
  assert.equal(route[34].action.inspect, 9);
  assert.equal(route[34].eventId, 9);
  let s;
  const prefix = replayWebStory(apkM, corpus, job.prefix, apkRoute.slice(0, 101), v => { s = v; });
  assert.deepEqual(projectLiveStoryBanks(s), projectStoryBanks(s));
  const saved = JSON.stringify(prefix);
  s.inspect(2); assert.equal(JSON.stringify(prefix), saved, 'Continuation must not append to prefix observations');
  assert.throws(() => replayWebStory(apkM, corpus, job.prefix, apkRoute.slice(0, 101), {}));
});

test('web earns the hammer and completes real mini actions, consumes it and reaches map19', () => {
  const w = replayWebWall(apkM, corpus, job, apkRoute);
  // Approved ROP1-B270: the prefix route re-enters Map 3 with switch 18 set,
  // so the synthetic o33(6,4,0) zone re-hide (APPROVED_CORRECTED_INSTRUCTION_SITES,
  // synthetic: true) adds one instruction observation here.
  // Approved ROP1-B383 / B384 / B385 add no instruction observation here:
  // they are APPROVED_SIDE_EFFECTS (src/game/vm.js) with no
  // instruction-count difference, so the web prefix stays at 1903 (with B270).
  assert.equal(w.prefix.instructions.length, 1903); assert.equal(w.prefix.phases.at(-1).map, 17);
  assert.deepEqual(w.maps, [17, 19]); assert.deepEqual(w.phases.map(p => [p.id, p.map]), [['102', 17], ['103', 19]]);
  assert.equal(w.instructions.length, 33); assert.equal(w.phases[0].hit.eventId, 2);
  assert.equal(w.phases[0].banks._bag, '1d' + 'ff'.repeat(14)); assert.equal(w.phases[1].banks._bag, 'ff'.repeat(15));
  assert.equal(w.result.outcome, 'success'); assert.equal(w.result.successFlag, 104);
  assert.equal(w.steps.length, 103); assert.equal(w.steps[0].after.popup, -1);
  for (const i of [1, 2, 3, 19]) assert.deepEqual(w.steps[i].after, w.steps[i].before);
  assert.deepEqual(w.steps.at(-1).before.counters, [15, 15, 15, 15, 15, 15]);
  assert.equal(w.steps.at(-1).before.popup, 2); assert.deepEqual(w.steps.at(-1).after, { alive: false });
  for (const mutate of [j => j.entry.world[0]++, j => j.entry.keys.pop(), j => j.keys.pop()]) {
    const bad = structuredClone(job); mutate(bad); assert.throws(() => replayWebWall(apkM, corpus, bad, apkRoute));
  }
});

test('native mini projection reads actual allocation bytes and rejects malformed captures', () => {
  const banks = { _switchChar: '00'.repeat(7), _switchKeyword: '00'.repeat(21), _switchQuest: '00'.repeat(14),
    _switchEvent: '00'.repeat(27), _switchMap: '00'.repeat(60), _switchUnder: '00'.repeat(3), _switchNPC: '00'.repeat(143),
    _switchEnd: '00'.repeat(3), _useData: 'ff'.repeat(3), _bag: 'ff'.repeat(15), _cntClear: '00', _idxEdgeMap: 'ff'.repeat(4) };
  const v = { snapshot: { banks }, id: 0, info: { pointer: 0x30100000, allocation_size: 24, hex: '00'.repeat(12) + 'ff' },
    wall: { pointer: 0x30100100, allocation_size: 68, hex: '0005' + '0f'.repeat(6) + '00000000' } };
  assert.deepEqual(nativeWallProjection(v), { alive: true, id: 0, popup: -1, selected: 5, counters: [15, 15, 15, 15, 15, 15] });
  assert.deepEqual(nativeWallProjection({ ...v, id: -1, info: null, wall: null }), { alive: false });
  for (const mutate of [v => v.info.allocation_size = 13, v => v.wall.pointer = 0,
    v => v.wall.hex = '0006' + v.wall.hex.slice(4), v => v.info.hex = '00', v => v.id = 1,
    v => v.snapshot.banks._useData = '00']) {
    const bad = structuredClone(v); mutate(bad); assert.throws(() => nativeWallProjection(bad));
  }
});

test('an incomplete or unsealed-prefix shape cannot be promoted by the view adapter', () => {
  assert.throws(() => wallPrefixView({ schema_version: 1, kind: 'original-arm-earned-wall-story', status: 'INCOMPLETE', error: null }));
  assert.throws(() => wallPrefixView({ schema_version: 1, kind: 'original-arm-earned-wall-story', status: 'WALL_STORY_BOUNDARY_REACHED', error: null,
    prefix_boundary: { counts: { calls: 999 } }, job }));
});

test('Python and JS wall plans agree and unknown state/result inputs fail closed', () => {
  const { python } = JSON.parse(execFileSync(process.execPath, [resolve(root, 'tools/rop-audit/run-native-elf.mjs'), '--probe'], { encoding: 'utf8', windowsHide: true }));
  const code = `import json,sys,copy
sys.path.insert(0, ${JSON.stringify(resolve(root, 'tools/rop-audit'))})
from rop1_native_wall_story_cpu import validate_job,wall_keys
j=json.load(sys.stdin);validate_job(j);assert wall_keys()==j['keys']
for key,value in [('banks',{}),('result',1),('restore',{}),('script',[])]:
    bad=copy.deepcopy(j);bad[key]=value
    try:validate_job(bad)
    except ValueError:pass
    else:raise AssertionError('State injection accepted')
for kind in ['bool','entry','keys','prefix']:
    bad=copy.deepcopy(j)
    if kind=='bool':bad['keys'][0]=True
    elif kind=='entry':bad['entry']['world'][0]+=1
    elif kind=='keys':bad['keys'].pop()
    else:bad['prefix']['actions'].pop()
    try:validate_job(bad)
    except ValueError:pass
    else:raise AssertionError('Unreviewed input accepted')
`;
  const r = spawnSync(python, ['-c', code], { input: JSON.stringify(job), encoding: 'utf8', windowsHide: true, timeout: 20000 });
  assert.equal(r.error, undefined); assert.equal(r.status, 0, r.stderr);
});
