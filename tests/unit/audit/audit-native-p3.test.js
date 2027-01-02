// Consolidated unit suite (6 source files): tests/unit/audit/audit-native-p3.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { withTempDir } from '../../../scripts/lib/node-resources.mjs';
import * as __imp_0_actions from '../../../src/packs/rop1/application/player-actions.js';
import * as cursorModule from '../../../src/packs/rop1/presentation/render/native-cursor.js';
import { readEndingPlans, replayEnding } from '../../../tools/rop-audit/rop1-all-endings-review.mjs';
import { sha } from '../../../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { nativeMove, nativeViewport } from '../../../tools/rop-audit/rop1-cursor-fast-audit.mjs';
import { applyEarnedAction, choiceStateKey, earnedActions } from '../../../tools/rop-audit/rop1-earned-actions-review.mjs';
import { continuationStateKey, menuEdgeActions, reviewContinuations, stepContinuation } from '../../../tools/rop-audit/rop1-earned-continuations-review.mjs';
import { partitionAxis, partitionScene } from '../../../tools/rop-audit/rop1-hotspot-partition.mjs';
import { loadMiniExitModules } from '../../../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { compareCycleMini, cycleMiniPlan, cycleWallView, firstEndingActions, loadCycleModules, nativeCycleContract, nativeCycleMini, replayCycleMini, replayWebCycle } from '../../../tools/rop-audit/rop1-native-cycle-review.mjs';
import { chapterApproachActions, compareNativeStory, compareStoryTransfers, earlyRoomsActions, firstRoomActions, mapNativeStoryInstructions, nativeStoryChapterContract, nativeStoryContract, nativeStoryIdle, nativeStoryMenuContract, nativeStoryMergeContract, projectStoryBanks, replayWebStory, runNativeStory, STORY_BANKS, validateStoryTrace } from '../../../tools/rop-audit/rop1-native-story-review.mjs';
import { nativeWallContract, nativeWallProjection, projectLiveStoryBanks, replayWebWall, WALL_ENTRY, wallKeys, wallPrefixView } from '../../../tools/rop-audit/rop1-native-wall-story-review.mjs';
import { blockerHalo, collectNoeventCases, compareNoeventResults, noeventCommands, QUERY_CALLS, signedOverlap } from '../../../tools/rop-audit/rop1-noevent-priority-cpu-audit.mjs';
import { COLLISION_CALLS, collisionCases, collisionChunks, collisionCommands, compareCollisions, earnedHitProbes } from '../../../tools/rop-audit/rop1-object-collision-cpu-audit.mjs';
import { comparePredicateResults, predicateCommands, predicateReadBytes } from '../../../tools/rop-audit/rop1-predicates-cpu-audit.mjs';
import { authoredEventSources, nativeDispatchContract, residualEntries } from '../../../tools/rop-audit/rop1-residual-entry-review.mjs';
import { compareRetry, conditionQueues, projectedInputAllowed, projectedPredicate, projectFlow, projectMapEntry, projectRetry, projectWrites, retryCases, retryCommands } from '../../../tools/rop-audit/rop1-residual-flow-review.mjs';
import { comparePersistence, compareZones, OBJECT_FLAGS, objectLanes, objectRunnerFiles, persistenceCases, persistenceCommands, validateImportedCpu, zoneCommands } from '../../../tools/rop-audit/rop1-residual-object-review.mjs';
import { forkSession, liveHotspots } from '../../../tools/rop-audit/rop1-route-branches-review.mjs';
import { drainStory } from '../../../tools/rop-audit/rop1-story-route-review.mjs';
import { readVmCorpus } from '../../../tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs';
import { FIRST_CHAPTER_ROUTE } from '../../headless/first-chapter-data.mjs';
import { ENDING1_ROUTE as ending } from '../../headless/fresh-ending1-data.mjs';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test, { before } from 'node:test';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');

// --- tests/rop-audit-rop1-hotspot-partition.test.js ---
await __suiteDescribe("rop-audit-rop1-hotspot-partition", async () => {
  const actions = __imp_0_actions;
const moduleSet = { actions, cursorModule, sprites: new Map() };
const key = hit => hit && `${hit.kind}:${hit.index}:${hit.eventId}`;
function fixture(zones, { edges = [-1, -1, -1, -1], sprites = [] } = {}) {
  const map = { id: 9, sprites }, snap = { viewport: { dims: { w: 80, h: 60 } }, cursor: { x: 30, y: 30, type: 0 },
    doors: [], zones: zones.map((r, index) => ({ ...r, eventId: index + 2, enabled: true })), edgeMap: edges };
  return { mapId: 9, snapshot: () => structuredClone(snap), mapsById: new Map([[9, map]]) };
}
test('partition includes every inclusive boundary and an interior point, including subpixel intervals', () => {
  assert.deepEqual(partitionAxis(4, 10, [6, 6.125, 100, 6]), [4, 5, 6, 6.0625, 6.125, 8.0625, 10]);
  assert.throws(() => partitionAxis(10, 4, [])); assert.throws(() => partitionAxis(4, 10, [NaN]));
});
test('partition recovers a narrow visible strip hidden from all five legacy rectangle probes', () => {
  const s = fixture([{ x: 10, y: 10, w: 20, h: 24 }, { x: 10, y: 50, w: 20, h: 5 }, { x: 10, y: 10, w: 20, h: 45 }]);
  const old = new Set(liveHotspots(moduleSet, s).map(t => t.hit.eventId));
  const current = new Set(partitionScene(moduleSet, s).targets.map(t => t.hit.eventId));
  assert.ok(!old.has(4)); assert.ok(current.has(4));
});
test('partition matches exhaustive half-pixel probing for overlapping zones and edge priority', () => {
  for (const edges of [[-1, -1, -1, -1], [1, 2, 3, 4]]) {
    const s = fixture([{ x: 8, y: 17, w: 12, h: 9 }, { x: 29, y: 8, w: 18, h: 23 }, { x: 5, y: 8, w: 60, h: 32 }], { edges });
    const snap = s.snapshot(), hits = new Set();
    for (let x = 4; x <= 70; x += .5) for (let y = 4; y <= 50; y += .5) {
      if (actions.eligibleRoomEdge({ ...snap, cursor: { ...snap.cursor, x, y } })) continue;
      const h = actions.hitTest({ x, y }, snap, s.mapsById.get(9), moduleSet.sprites); if (h) hits.add(key(h));
    }
    assert.deepEqual(new Set(partitionScene(moduleSet, s).targets.map(t => key(t.hit))), hits);
  }
});
test('unknown sprite metadata fails closed; explicitly empty current frames never resurrect fallback collisions', () => {
  const sprite = { resourceId: 1, x: 25, y: 25, eventId: 2 }, s = fixture([], { sprites: [sprite] });
  assert.throws(() => partitionScene(moduleSet, s), /Unknown sprite collision/);
  const sprites = new Map([[actions.mapSpriteName(1), { parsed: { sequences: [{ frames: [{ directions: [] }] }] } }]]);
  assert.deepEqual(partitionScene({ ...moduleSet, sprites }, s).targets, []);
});
test('partition leaves snapshots and map objects untouched and records targets accessible only in an edge band', () => {
  const s = fixture([{ x: -4, y: 20, w: 4, h: 10 }], { edges: [-1, -1, 3, -1] }), before = JSON.stringify(s.snapshot());
  const r = partitionScene(moduleSet, s); assert.equal(r.targets.length, 0); assert.equal(r.edge_only_targets.length, 1);
  assert.equal(JSON.stringify(s.snapshot()), before);
});
});

// --- tests/rop-audit-rop1-menu-edge.test.js ---
await __suiteDescribe("rop-audit-rop1-menu-edge", async () => {
let m, seed, returnSeed, source, corpus;
before(async () => {
  const root = resolve(__TESTS_DIR, '..'); m = await loadMiniExitModules(root); corpus = readVmCorpus(root, m);
  const { plans, prefix } = await readEndingPlans(root);
  const r = replayEnding(m, corpus, 15, plans.get(15), prefix, { onBeforeAction(s, from) {
    if (!seed && s.mapId === 29 && s.game.itemSlots.includes(39) && m.actions.isRoomIdle(s.snapshot())) { seed = forkSession(s); source = from; }
  } });
  assert.equal(r.review, null); assert.deepEqual(source, { ending: 15, phase: 'second-cycle', n: 191 });
  const other = replayEnding(m, corpus, 13, plans.get(13), prefix, { onBeforeAction(s, from) {
    if (from.phase === 'second-cycle' && from.n === 188) returnSeed = forkSession(s);
  } });
  assert.equal(other.review, null); assert.equal(returnSeed.mapId, 29);
});
test('menu item selection then genuine edge movement reaches previously missing original map29/F6', () => {
  const before = choiceStateKey(seed), pick = earnedActions(m, seed).find(a => a.kind === 'pick-use' && a.item === 39); assert.ok(pick);
  const armed = stepContinuation(m, seed, pick); assert.equal(armed.executed.length, 0);
  assert.deepEqual(armed.s.game.useData, [39, pick.slot, 0]); assert.equal(armed.s.game.cursorType, 1);
  const moved = stepContinuation(m, armed.s, { kind: 'edge', edge: 2 });
  const expected = { map: 29, chunk: 6, offset: 0, opcode: 37, operands: [255, 9] };
  assert.deepEqual(moved.executed, [expected]); assert.ok(corpus.sites.some(i => JSON.stringify(i) === JSON.stringify(expected)));
  assert.equal(moved.detail.dispatched, true); assert.ok(moved.detail.steps > 0); assert.equal(choiceStateKey(seed), before);
});

test('owned item41 then the same edge earns the alternate map27 entry and all seven F2 instructions', () => {
  const before = choiceStateKey(returnSeed), pick = menuEdgeActions(m, returnSeed, 0).find(a => a.kind === 'pick-use' && a.item === 41);
  assert.ok(pick); const armed = stepContinuation(m, returnSeed, pick);
  const moved = stepContinuation(m, armed.s, { kind: 'edge', edge: 2 });
  assert.equal(moved.detail.dispatched, true); assert.equal(moved.s.mapId, 27);
  const expected = corpus.sites.filter(i => i.map === 27 && i.chunk === 2); assert.equal(expected.length, 7);
  assert.deepEqual(moved.executed.filter(i => i.map === 27 && i.chunk === 2), expected);
  assert.equal(choiceStateKey(returnSeed), before);
});

test('finite menu-edge lane separates input stages and retains the same earned state in both stages', async () => {
  const menu = menuEdgeActions(m, seed, 0); assert.ok(menu.length);
  assert.ok(menu.every(a => ['pick-use', 'transfer-arm', 'select-use-character', 'cycle-use', 'clear-use', 'reset-use-actor'].includes(a.kind)));
  assert.deepEqual(menuEdgeActions(m, seed, 1), [{ kind: 'edge', edge: 2 }]);
  assert.notEqual(continuationStateKey(seed, 0, true), continuationStateKey(seed, 1, true));
  assert.equal(continuationStateKey(seed, 1, true), continuationStateKey(seed, 2, true));
  assert.equal(continuationStateKey(seed, 0), continuationStateKey(seed, 1));
  await assert.rejects(reviewContinuations('.', { menuEdgesOnly: true, inspectOnly: true }), /Conflicting/);
  await assert.rejects(reviewContinuations('.', { menuEdgesOnly: true, depth: 3 }), /exactly two/);
});
test('transfer, actor, cycle, reset and clear operations use earned inventory and preserve the original seed', () => {
  const before = choiceStateKey(seed), actions = earnedActions(m, seed);
  for (const kind of ['transfer-arm', 'select-use-character', 'cycle-use']) {
    const a = actions.find(a => a.kind === kind); assert.ok(a); assert.equal(stepContinuation(m, seed, a).executed.length, 0);
  }
  const armed = stepContinuation(m, seed, actions.find(a => a.kind === 'pick-use' && a.item === 39)).s;
  const reset = stepContinuation(m, armed, { kind: 'reset-use-actor' }).s;
  assert.deepEqual(reset.game.useData, [39, armed.game.useData[1], -1]); assert.equal(reset.game.cursorType, 0);
  const cleared = stepContinuation(m, armed, { kind: 'clear-use' }).s;
  assert.deepEqual(cleared.game.useData, [-1, -1, -1]); assert.equal(cleared.game.cursorType, 0); assert.equal(choiceStateKey(seed), before);
});
test('unowned item, stale slot, locked actor and busy room cannot fabricate menu state', () => {
  for (const a of [{ kind: 'pick-use', slot: 99, item: 39 }, { kind: 'pick-use', slot: 0, item: 99 }, { kind: 'transfer-arm', slot: 0, item: seed.game.itemSlots[0], row: 999 }, { kind: 'select-use-character', row: 999 }]) {
    const s = forkSession(seed); assert.throws(() => applyEarnedAction(m, s, a));
  }
  const s = forkSession(seed); s.wait = 'dialogue';
  assert.throws(() => applyEarnedAction(m, s, { kind: 'pick-use', slot: 0, item: s.game.itemSlots[0] }), /idle room/);
});
});

// --- tests/rop-audit-rop1-native-chapter.test.js ---
await __suiteDescribe("rop-audit-rop1-native-chapter", async () => {
const root = resolve(__TESTS_DIR, '..'), routePrefix = FIRST_CHAPTER_ROUTE.slice(0, 101);
// Reviewed route used untouched. Historical fabrication removed: step 35 was
// rewritten to inspect=16 with a hitTest override at the old [123,151] point
// to feed the obsolete payload; the guarded chapterApproachActions now rejects
// that mutation (asserted below), and real replay dispatches the live contact.
// Approved ROP1-B115 (S03-01, round 10) is retained only as a separate generic
// hitTest diagnostic control at the old coordinate (see the live-web test):
// the APK's map-4 opcode-31 moves write unused door 6 so [123, 151] hits
// zone 16, while the port moves sprite 6 to (117, 149) so [123, 151] hits
// sprite 6 (event 9). It no longer spoofs story-route hit behaviour.
const prefix = routePrefix;
const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m);
const actions = chapterApproachActions(prefix, m.originalContext);
const job = { start_map: 105, max_frames: 3000, step_ms: 55, confirm_every: 1, host_call_limit: 80000000, actions };

test('reviewed101-input plan pins semantics and emits only keys and coordinates, never expected banks', () => {
  assert.equal(actions.length, 101);
  assert.ok(actions.every(a => Object.keys(a).every(k => ['id', 'keys', 'world'].includes(k))));
  assert.deepEqual(actions[23].keys, [-16, 53, 54, 53, 56, 54, 53, 56, 53]);
  assert.deepEqual(actions[30].keys, [-16, 53, 54, 53, 56, 53, 53, 53, -16, -16]);
  assert.deepEqual(actions[32].keys, [-16, 53, 54, 53, 56, 54, 53, 56, 56, 56, 56, 56, 53]);
  for (const mutate of [p => p.pop(), p => p[30].action.disassemble++,
    p => p[32].action.transfer.row = 19, p => p[34].inv.reverse(), p => p[45].action.edge = 3,
    p => { p[34].action.inspect = 16; p[34].eventId = 16; }]) {
    const bad = structuredClone(prefix); mutate(bad); assert.throws(() => chapterApproachActions(bad, m.originalContext));
  }
});

test('explicit integer point review and all12 down-edge inputs preserve the original route file', () => {
  // Approved ROP1-B342 (S05-03): step 35 is (118.8,146.3) for the icon rect, so
  // the integer world is its authored floor [118,146] — not the historical
  // hardcoded [123,151] (rejected below in the live-web test).
  assert.deepEqual(actions[34].world, [118, 146]);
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
  // ROP1-B115 generic old-coordinate diagnostic control (separate from story
  // routing): port layout at [123,151] hits sprite 6 / event 9, while the APK
  // layout (opcode-31 wrote unused door 6 instead of sprite 6) hits zone 16.
  // Zones/doors come from a real map-4 entry snapshot; only objPos differs.
  const s4 = new m.core.GameSession({ ...m.originalContext, clearCount: 0 }); s4.enterMap(4);
  const snap4 = s4.snapshot();
  const base4 = { doors: snap4.doors, zones: snap4.zones, spriteMotions: { '6': 1 } };
  const improvedHit = m.actions.hitTest(
    { x: 123, y: 151 },
    { ...base4, objPos: { '5:6': { x: 117, y: 149 } } },
    map4,
    m.sprites,
  );
  assert.deepEqual(improvedHit, { kind: 'sprite', index: 6, eventId: 9 });
  const apkHit = m.actions.hitTest(
    { x: 123, y: 151 },
    { ...base4, objPos: { '4:6': { x: 117, y: 149 } } },
    map4,
    m.sprites,
  );
  assert.equal(apkHit?.eventId, 16, 'B115 APK-layout control still selects event 16 at the old coordinate');
  const w = replayWebStory(m, corpus, job, prefix);
  assert.deepEqual(w.phases.find(p => p.id === '35').hit, { kind: 'sprite', eventId: 9, index: 6 },
    'real phase 35 contact at the reviewed [118,146] coordinate');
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
  for (const world of [[122, 150], [123, 151]]) {
    const malformed = structuredClone(job); malformed.actions[34].world = world;
    assert.throws(() => replayWebStory(m, corpus, malformed, prefix), /Expected values/,
      `hardcoded/non-authored step-35 world ${world} must be rejected`);
  }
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
});

// --- tests/rop-audit-rop1-native-cycle.test.js ---
await __suiteDescribe("rop-audit-rop1-native-cycle", async () => {
  const first = FIRST_CHAPTER_ROUTE;
const root = resolve(__TESTS_DIR, '..'), m = await loadCycleModules(root), corpus = readVmCorpus(root, m);
// Reviewed route used untouched (see the chapter suite above): the historical
// step-35 inspect=16 fabrication and [123,151] hitTest override are removed;
// ROP1-B115 old-coordinate provenance is retained there as a generic diagnostic.
const job = { wall: { prefix: { start_map: 105, max_frames: 3000, step_ms: 55, confirm_every: 1, host_call_limit: 80000000,
  actions: chapterApproachActions(first.slice(0, 101), m.originalContext) }, entry: structuredClone(WALL_ENTRY), keys: wallKeys() },
  actions: firstEndingActions(ending, m.originalContext), heap_limit_bytes: 0xc000000 };
const limits = [{ x: 77, y: 103 }, { x: 69, y: 95 }, { x: 23, y: 49 }];

test('first-ending continuation pins52 semantic actions and emits only real input stimuli', () => {
  assert.deepEqual(job.wall.prefix.actions[34].world, [118, 146]);
  const badFirst = structuredClone(first.slice(0, 101));
  badFirst[34].action.inspect = 16; badFirst[34].eventId = 16;
  assert.throws(() => chapterApproachActions(badFirst, m.originalContext), /Unreviewed chapter input plan/);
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
  let s; const w = replayWebWall(m, corpus, job.wall, first, value => { s = value; });
  assert.deepEqual(w.prefix.phases.find(p => p.id === '35').hit, { kind: 'sprite', eventId: 9, index: 6 },
    'real phase 35 contact at the reviewed [118,146] coordinate');
  assert.equal(s.mapId, 19); assert.deepEqual(s.game.itemSlots, []);
  const frozen = JSON.stringify(w); s.inspect(4); assert.equal(JSON.stringify(w), frozen);
  assert.throws(() => replayWebWall(m, corpus, job.wall, first, {}));
});

test('all155 actual web actions reach ending1 with898 new instruction observations', () => {
  const before = JSON.stringify([first, ending]), w = replayWebCycle(m, corpus, job, first, ending, limits);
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
});

// --- tests/rop-audit-rop1-native-earlyrooms.test.js ---
await __suiteDescribe("rop-audit-rop1-native-earlyrooms", async () => {
const root = resolve(__TESTS_DIR, '..'), prefix = FIRST_CHAPTER_ROUTE.slice(0, 20);
const job = { start_map: 0, max_frames: 1500, step_ms: 55, confirm_every: 1, actions: earlyRoomsActions(prefix) };
// The CLI audits both original opening cadences. This independent cold-map0
// fixture also verifies its real C0 redirect through105/106 before the20 actions.
// Starting at0 does not skip the opening; no progress flags are supplied.
const fixture = (async () => {
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m);
  const web = replayWebStory(m, corpus, job, prefix);
  const n = await withTempDir('native-earlyrooms-tests-', (temporary) =>
    runNativeStory(root, job, resolve(temporary, 'early-rooms.json')));
  return { m, corpus, web, n };
})();

test('twenty-action input plan preserves actual combine, transfer and room-exit semantics', () => {
  assert.equal(job.actions.length, 20);
  assert.deepEqual(job.actions[10], { id: '11', keys: [-16, 53, 53, 54, 53, 54, 53, 53, -16, -16] });
  assert.deepEqual(job.actions[11], { id: '12', keys: [-16, 53, 54, 53, 54, 53, 53, 53, -16, -16] });
  assert.deepEqual(job.actions[16], { id: '17', world: [164, 142] });
  assert.equal(prefix[16].world.x, 170.8, 'Source model plan remains unchanged');
  assert.ok(job.actions.every(a => Object.keys(a).every(k => ['id', 'world', 'keys'].includes(k))));
  for (const mutate of [p => p.pop(), p => p[10].action.combine.reverse(),
    p => p[12].action.transfer.row = 1, p => p[18].mapId = 99]) {
    const bad = structuredClone(prefix); mutate(bad); assert.throws(() => earlyRoomsActions(bad));
  }
});

test('the explicitly changed map2 point stays inside the original movement domain, not a normalized CPU result', () => {
  const view = nativeViewport(174, 206), old = nativeMove({ x: 80, y: 103 }, { x: 0, y: 0 }, view, 90, 39);
  assert.deepEqual(old.cursor, { x: 164, y: 142 });
  assert.deepEqual(nativeMove({ x: 80, y: 103 }, { x: 0, y: 0 }, view, 84, 39).cursor, old.cursor);
});

test('original merge dispatch, two removals, insertion and popup/back owners are pinned', () => {
  const c = nativeStoryMergeContract(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  assert.equal(c.reviewed.length, 7); assert.match(c.guest_sha256, /^efbedbec/);
  assert.ok(c.reviewed.every(s => s.size > 0 && /^[0-9a-f]{64}$/.test(s.sha256)));
});

test('original menu keys earn both combinations and subsequent exits with no supplied banks', async () => {
  const { m, corpus, web, n } = await fixture, r = compareNativeStory(m, corpus, n, web, job);
  assert.equal(n.observer_call_binding, 1); assert.equal(r.structural_equal, true);
  assert.deepEqual(r.native_map_loads, [0, 105, 106, 0, 1, 2, 3]); assert.equal(r.rows.length, 21);
  assert.deepEqual(r.mapped.slice(0, 3).map(p => p.site), [
    { map: 0, chunk: 1, offset: 0, opcode: 32, operands: [100] },
    { map: 0, chunk: 3, offset: 0, opcode: 46, operands: [1] },
    { map: 0, chunk: 3, offset: 2, opcode: 25, operands: [105] },
  ]);
  const bag = id => n.phases.find(p => p.id === id).snapshot.banks._bag;
  assert.equal(bag('10'), '010205' + 'ff'.repeat(12));
  assert.equal(bag('11'), '0503' + 'ff'.repeat(13));
  assert.equal(bag('12'), '06' + 'ff'.repeat(14));
  assert.equal(bag('14'), '07' + 'ff'.repeat(14));
  assert.equal(bag('20'), 'ff'.repeat(15));
  assert.ok(r.rows.slice(3).every(p => p.bank_differences.length === 0));
});

test('merge effect observations are tied to the actual confirmation call and slot-removal order', async () => {
  const { n } = await fixture;
  for (const [phase, result] of [['11', 3], ['12', 6]]) {
    const effects = n.observed_calls.filter(c => c.phase === phase &&
      ['processItemMerge', 'Item_removeItem', 'Item_insertItem'].includes(c.name));
    assert.deepEqual(effects.map(c => c.name), ['processItemMerge', 'Item_removeItem', 'Item_removeItem', 'Item_insertItem']);
    assert.deepEqual(effects.slice(1).map(c => c.args[0]), [1, 0, result]);
    assert.ok(effects.every(c => c.driver_call_index === effects[0].driver_call_index));
    assert.equal(n.calls[effects[0].driver_call_index].name, 'MainFrame_KeyPressed');
    assert.deepEqual(n.calls[effects[0].driver_call_index].args, [53]);
  }
});

test('misattributed original effects and missing or reordered combination keys cannot pass', async () => {
  const { n } = await fixture;
  for (const mutate of [x => x.observed_calls.find(c => c.name === 'processItemMerge').phase = '12',
    x => x.observed_calls.find(c => c.name === 'processItemMerge').driver_call_index++,
    x => x.observed_calls.find(c => c.name === 'processItemMerge').frame++,
    x => x.observed_calls.find(c => c.name === 'processItemMerge').clock_ms++,
    x => x.key_steps.splice(x.key_steps.findIndex(c => c.phase === '11'), 1),
    x => x.key_steps.find(c => c.phase === '12').key = 54]) {
    const bad = structuredClone(n); mutate(bad); assert.throws(() => validateStoryTrace(bad, job));
  }
});

test('a wrong native combination result is reported as a difference, not overwritten with route expectations', async () => {
  const { m, corpus, web, n } = await fixture, bad = structuredClone(n);
  const original = '06' + 'ff'.repeat(14), changed = '05' + 'ff'.repeat(14);
  bad.phases.find(p => p.id === '12').snapshot.banks._bag = changed;
  // Preserve repeated receipts of the same boundary, so this reaches the
  // semantic comparator instead of just failing trace continuity validation.
  for (const step of bad.key_steps.filter(p => p.phase === '12'))
    for (const snapshot of [step.before, step.after]) if (snapshot.banks._bag === original) snapshot.banks._bag = changed;
  bad.key_steps.find(p => p.phase === '13').before.banks._bag = changed;
  const r = compareNativeStory(m, corpus, bad, web, job);
  assert.ok(r.rows.find(p => p.id === '12').bank_differences.some(d => d.field === '_bag'));
});
});
