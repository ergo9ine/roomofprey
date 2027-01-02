// Consolidated unit suite (9 source files): tests/unit/audit/audit-native-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { APPROVED_CHOICE_LABEL_CORRECTIONS, GameSession } from '../../../src/packs/rop1/application/vm.js';
import { reviewAllocatorLifetimeStream } from '../../../tools/rop-audit/rop1-allocator-lifetime-review.mjs';
import { extractHostFunctions, readRop1HostSources } from '../../../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { BEHAVIOR_JOBS, behaviorJobArgs, inspectBehaviorArtifact, runBehaviorBatch } from '../../../tools/rop-audit/rop1-behavior-pixel-batch.mjs';
import { compare565, nativeFrameBytes } from '../../../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { entryFrameLabel, nativeCursorFrames } from '../../../tools/rop-audit/rop1-entry-pixel-cpu-audit.mjs';
import { EVIDENCE_ARCHIVE_LIMITS, iterateEvidenceArchive, readEvidenceArchive, writeEvidenceArchive, writeEvidenceArchiveFromJsonFile } from '../../../tools/rop-audit/rop1-evidence-archive.mjs';
import { compareExpanded565 } from '../../../tools/rop-audit/rop1-mini-action-pixel-audit.mjs';
import { nativePuzzleCell, nativePuzzleMove, readReviewedNative, runFastAudit } from '../../../tools/rop-audit/rop1-minigame-fast-audit.mjs';
import * as normalRoute from '../../../tools/rop-audit/rop1-normal-earned-id0-route.mjs';
import { makeSoftwareRoom } from '../../../tools/rop-audit/rop1-scene-cpu-audit.mjs';
import { WAIT_CHOICE_LABELS } from '../../headless/fresh-ending3-route.mjs';
import { WAIT_MOVE_LABELS as E4_WAIT_MOVE_LABELS } from '../../headless/fresh-ending4-route.mjs';
import { PRESS_CHOICE_LABELS as E9_PRESS_LABELS } from '../../headless/fresh-ending9-route.mjs';
import * as routes from '../../headless/routes.mjs';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs, { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path, { basename, dirname, join, resolve, sep } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { deflateSync, gzipSync } from 'node:zlib';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop-audit-allocator-lifetime-review.test.js ---
await __suiteDescribe("rop-audit-allocator-lifetime-review", async () => {
const A=0x1000000,B=0x30000000,S='rop1-apk-v4-allocator-lifetime-v1';
const rows=[
 [S,1,'allocate',B,9,16,1,'guest:malloc','guest:malloc','allocated',null],
 [S,2,'allocate',B+16,0,8,2,'guest:calloc','guest:calloc','allocated',null],
 [S,3,'free',B,9,16,1,'guest:free','guest:malloc','freed',null],
 [S,4,'allocate',B,8,8,3,'guest:malloc','guest:malloc','allocated',null],
 [S,5,'free',B+16,0,8,2,'guest:free','guest:calloc','freed',null],
 [S,6,'free',B+16,null,null,2,'guest:free',null,'noop','already-freed-base'],
 [S,7,'free',0,null,null,null,'guest:free',null,'noop','null'],
 [S,8,'free',B+1,null,null,null,'guest:free',null,'noop','not-live-base'],
 [S,9,'allocate',null,A,null,null,'guest:malloc',null,'failed','request-too-large'],
];
function fixture(events=rows){
 const bytes=Buffer.from(events.map(r=>JSON.stringify(r)+'\n').join(''));
 const heap={allocator:'apk-v4-first-fit-8',base:B,limit_bytes:A,configured_arena_bytes:A,profile_arena_bytes:A,
  configured_capacity_matches_profile:true,alignment_bytes:8,max_request_bytes:A-7,lifetime_digest_schema:S,
  lifetime_sha256:createHash('sha256').update(bytes).digest('hex'),used_bytes:8,free_bytes:A-8,peak_used_bytes:24,
  peak_address_extent_bytes:24,largest_free_bytes:A-8,free_block_count:1,allocation_count:3,live_allocation_count:1,
  free_count:2,null_free_count:1,invalid_free_count:2,failed_allocation_count:1,reused_allocation_count:1,reused_bytes:8,
  event_count:9,receipt_limit:2,receipt_count:2};
 return{bytes,heap};
}
test('all events replay first-fit split/coalesce, dirty address reuse, noops and rejected size',()=>{
 const{bytes,heap}=fixture();const r=reviewAllocatorLifetimeStream(bytes,heap);
 assert.equal(r.event_count,9);assert.equal(r.live_allocations[0].lifetime,3);assert.equal(r.receipt_prefix.length,2);
 assert.equal(r.full_pack_parity,false);assert.equal(r.guest_execution_proven,false);
});
for(const[name,mutate]of[
 ['event omitted',r=>r.splice(2,1)],['event repeated',r=>r.splice(2,0,r[1])],
 ['lifetime reused',r=>r[3][6]=1],['wrong current freed lifetime',r=>r[4][6]=3],
 ['wrong size',r=>r[0][4]=17],['wrong rounded extent',r=>r[0][5]=24],
 ['non-first free address',r=>r[3][3]=B+24],['wrong allocation owner',r=>r[2][8]='guest:calloc'],
 ['missing owner',r=>r[0][7]=''],['wrong invalid-free reason',r=>r[7][10]='null'],
 ['fitting request reported failed',r=>{r[8][4]=8;r[8][5]=8;r[8][10]='no-fitting-free-block';}],
 ['wrong stream schema',r=>r[0][0]='other'],['extra row field',r=>r[0].push(1)],
])test(name+' is rejected even with the new raw SHA',()=>{
 const events=structuredClone(rows);mutate(events);const{bytes,heap}=fixture(events);
 assert.throws(()=>reviewAllocatorLifetimeStream(bytes,heap));
});
test('each derived final count/extent is independently checked',()=>{
 const{bytes,heap}=fixture();
 for(const k of ['used_bytes','free_bytes','peak_used_bytes','peak_address_extent_bytes','largest_free_bytes',
  'free_block_count','allocation_count','live_allocation_count','free_count','null_free_count','invalid_free_count',
  'failed_allocation_count','reused_allocation_count','reused_bytes','event_count','receipt_count'])
  assert.throws(()=>reviewAllocatorLifetimeStream(bytes,{...heap,[k]:heap[k]+1}),undefined,k);
});
test('truncated final line and corrupt raw SHA cannot be substituted',()=>{
 const{bytes,heap}=fixture(); assert.throws(()=>reviewAllocatorLifetimeStream(bytes.subarray(0,-1),heap));
 const truncated=bytes.subarray(0,-1);
 assert.throws(()=>reviewAllocatorLifetimeStream(truncated,{...heap,lifetime_sha256:createHash('sha256').update(truncated).digest('hex')}),/newline/);
});

test('actual pure Python allocator journals agree across 5000 random events and exhaustion',()=>{
 const code=`import sys,json,random
sys.path.insert(0,'tools/rop-audit')
from rop1_apk_v4_allocator import ApkV4FirstFitAllocator,HeapExhausted
a=ApkV4FirstFitAllocator(0x30000000,receipt_limit=10000)
r=random.Random(417)
for _ in range(5000):
    live=list(a.live_allocations)
    if live and r.random()<0.48:a.deallocate(r.choice(live))
    else:a.allocate(r.randrange(0,8193))
for p in list(a.live_allocations):a.deallocate(p)
a.allocate(0x1000000-7)
try:a.allocate(8)
except HeapExhausted:pass
else:raise AssertionError('exhaustion expected')
print(json.dumps({'heap':a.heap_evidence(),'rows':[x.stream_fields() for x in a.receipts]}))`;
 const raw=execFileSync(process.execPath,['scripts/run-python.mjs','-B','-c',code],
  {cwd:path.resolve(__TESTS_DIR,'..'),windowsHide:true,encoding:'utf8',timeout:30000,maxBuffer:4*1024*1024});
 const v=JSON.parse(raw),bytes=Buffer.from(v.rows.map(r=>JSON.stringify(r)+'\n').join(''));
 const result=reviewAllocatorLifetimeStream(bytes,v.heap);
 assert.equal(result.event_count,v.rows.length);assert.equal(result.failed_allocation_count,1);
 assert.equal(result.used_bytes,A);assert.equal(result.free_block_count,0);
});
});

// --- tests/rop-audit-behavior-pixel-batch.test.js ---
await __suiteDescribe("rop-audit-behavior-pixel-batch", async () => {
const fp='a'.repeat(64);
const report=()=>({pack:1,full_pack_parity:'NOT_PROVEN',status:'CHECKED_DOMAINS_MATCH',
  source_before:{fingerprint:fp},source_after:{fingerprint:fp},native_unchanged:true});
test('parallel behavior manifest is fixed, unique, and covers the separate observed owners',()=>{
  assert.equal(BEHAVIOR_JOBS.length,14);assert.equal(new Set(BEHAVIOR_JOBS.map(j=>j.name)).size,14);
  assert.ok(BEHAVIOR_JOBS.every(j=>/^rop1-[a-z-]+\.mjs$/.test(j.tool)));
  assert.deepEqual(BEHAVIOR_JOBS.slice(0,3).map(j=>j.name),['entry','mini-actions','mini-idle']);
  assert.ok(behaviorJobArgs(BEHAVIOR_JOBS[0],'out').includes('--shot-frames'));
  assert.throws(()=>behaviorJobArgs({name:'arbitrary'},'out'));
  assert.throws(()=>behaviorJobArgs(BEHAVIOR_JOBS.find(j=>j.name==='cursor-camera'),'out',{'cursor-camera':'old.json'}));
});
test('scoped matching and known differences retain distinct status and exit contracts',()=>{
  assert.equal(inspectBehaviorArtifact(report(),0,fp).accepted_scoped_result,true);
  const diff={...report(),status:'DIFFERENCES_FOUND'};
  assert.equal(inspectBehaviorArtifact(diff,1,fp).accepted_scoped_result,true);
  assert.equal(inspectBehaviorArtifact(diff,1,fp).status,'DIFFERENCES_FOUND');
  for(const [r,code] of [[diff,0],[report(),1],[{...report(),native_unchanged:false},0],
    [{...report(),source_after:{fingerprint:'b'.repeat(64)}},0],[{...report(),failures:['missing case']},0],
    [{...report(),status:'REVIEW_REQUIRED'},0]])assert.equal(inspectBehaviorArtifact(r,code,fp).accepted_scoped_result,false);
  assert.throws(()=>inspectBehaviorArtifact({...report(),pack:2},0,fp));
  assert.throws(()=>inspectBehaviorArtifact({...report(),full_pack_parity:'PASS'},0,fp));
});
test('batch rejects invalid workers and arbitrary cache keys before launching or creating output',async()=>{
  for(const workers of [0,5,1.5,NaN])await assert.rejects(runBehaviorBatch('.',`scratch/invalid-behavior-${process.pid}`,workers));
  await assert.rejects(runBehaviorBatch('.',`scratch/invalid-behavior-${process.pid}`,1,{unreviewed:'missing.json'}),/Unsupported cache/);
  await assert.rejects(runBehaviorBatch('..',`scratch/invalid-behavior-${process.pid}`,1),/own checkout/);
});
});

// --- tests/rop-audit-choice-label-corrections.test.js ---
await __suiteDescribe("rop-audit-choice-label-corrections", async () => {
// Approved ROP1-B333 (S10-01) checker pin: the headless route checkers and
// the normal second-cycle audit must map shipped choice labels to their
// declared served strings through APPROVED_CHOICE_LABEL_CORRECTIONS in
// src/game/vm.js (EventMgr_drawSelectBar 0x358d0 via EventMgr_getString
// 0x35280 serves shipped verbatim; pack 1 serves the standard spellings
// instead). Labels without a declared correction must still match verbatim.
// At the base the served helpers do not exist, so this test fails there.
test('choice label checkers map shipped labels to declared served strings', () => {
  assert.equal(typeof routes.servedChoiceLabels, 'function', 'routes.mjs exports servedChoiceLabels');
  assert.equal(typeof routes.servedChoiceLabel, 'function', 'routes.mjs exports servedChoiceLabel');
  assert.equal(typeof normalRoute.servedSecondCycleChoiceLabels, 'function', 'normal route exports servedSecondCycleChoiceLabels');
  assert.equal(APPROVED_CHOICE_LABEL_CORRECTIONS.length, 6, 'six declared corrections');
  const served = routes.servedChoiceLabels;
  const servedOne = routes.servedChoiceLabel;
  const secondCycleServed = normalRoute.servedSecondCycleChoiceLabels;
  // The five B333 sites + the B319 site, exactly as declared.
  assert.deepEqual(served(4, ['다음방으로 이동']), ['다음 방으로 이동'], 'M4 shipped -> served');
  assert.deepEqual(served(18, ['가만 두었다']), ['가만두었다'], 'M18 shipped -> served');
  assert.deepEqual(served(50, ['못생긴게 당연']), ['못생긴 게 당연'], 'M50 shipped -> served');
  assert.deepEqual(served(116, ['사건현장에 장치가 있었다']), ['사건 현장에 장치가 있었다'], 'M116 device shipped -> served');
  assert.deepEqual(served(116, ['제 3의 인물']), ['제3의 인물'], 'M116 person shipped -> served');
  assert.deepEqual(served(24, ['범인은 셋중에']), ['범인은 셋 중에'], 'M24 shipped -> served (B319)');
  assert.equal(servedOne(4, '다음방으로 이동'), '다음 방으로 이동', 'single label maps');
  // Labels without a declared correction stay verbatim (never loosened).
  assert.deepEqual(served(0, ['이건 꿈이다', '아니, 현실이다']), ['이건 꿈이다', '아니, 현실이다'], 'M0 verbatim');
  assert.deepEqual(served(4, ['확인까지 기다린다']), ['확인까지 기다린다'], 'M4 other verbatim');
  assert.deepEqual(served(18, ['눌러 보았다']), ['눌러 보았다'], 'M18 other verbatim');
  assert.deepEqual(served(24, ['범인은 외부인']), ['범인은 외부인'], 'M24 other verbatim');
  // Route constants stay shipped; the checker maps them to the live served labels.
  assert.deepEqual([...WAIT_CHOICE_LABELS], ['다음방으로 이동', '확인까지 기다린다'], 'ending3 constant stays shipped');
  assert.deepEqual(served(4, [...WAIT_CHOICE_LABELS]), ['다음 방으로 이동', '확인까지 기다린다'], 'ending3 served');
  assert.deepEqual(served(4, [...E4_WAIT_MOVE_LABELS]), ['다음 방으로 이동', '확인까지 기다린다'], 'ending4 served');
  assert.deepEqual(served(18, [...E9_PRESS_LABELS]), ['눌러 보았다', '가만두었다'], 'ending9 press served');
  // Normal second-cycle sites: the three corrected n values map, others verbatim.
  const sites = normalRoute.NORMAL_SECOND_CYCLE_CHOICE_SITES;
  const byN = new Map(sites.map((s) => [s.n, s]));
  assert.deepEqual(secondCycleServed(4, byN.get(38).labels), ['다음 방으로 이동', '확인까지 기다린다'], 'normal n38 served');
  assert.deepEqual(secondCycleServed(18, byN.get(114).labels), ['눌러 보았다', '가만두었다'], 'normal n114 served');
  assert.deepEqual(secondCycleServed(24, byN.get(157).labels), ['범인은 외부인', '범인은 셋 중에', '범인은 죽었다'], 'normal n157 served');
  assert.deepEqual(secondCycleServed(0, byN.get(4).labels), [...byN.get(4).labels], 'normal n4 verbatim');
});

test('checker served expectations match the live VM labels at the corrected sites', () => {
  // Production path: the real GameSession (src/game/vm.js) serves the
  // corrected spellings; the shipped route constants map to exactly those.
  const root = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
  const readAssetJson = (name) => JSON.parse(fs.readFileSync(path.join(root, 'public/assets', `${name}.json`), 'utf8'));
  const mapsJson = readAssetJson('maps');
  const spritesJson = readAssetJson('sprites');
  const manifest = readAssetJson('manifest');
  const imageById = new Map(manifest.images.map((img) => [img.id, img]));
  const imageDimensions = {};
  for (const map of mapsJson.maps) {
    const rec = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
    if (rec) {
      const f = imageById.get(rec.imageIds[0]);
      imageDimensions[map.imageId] = { w: f.width, h: f.height };
    }
  }
  function liveLabels(mapId, chunkId) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
    session.loadMap(mapId);
    const m = mapsJson.maps.find((x) => x.id === mapId);
    session.funcQueue = [{ id: chunkId, pc: 0, instructions: session.decodeFunction(m, chunkId) }];
    session.wait = null;
    session.dialogue = null;
    session.tick(50);
    for (let i = 0; i < 400; i++) {
      const s = session.snapshot();
      if (s.wait === 'select') return s.select.options.map((o) => o.labelText);
      if (s.wait === 'dialogue') session.advanceDialogue();
      else if (s.wait === 'popup') session.dismissPopup();
      else session.tick(500);
    }
    throw new Error(`no select at M${mapId} F${chunkId}`);
  }
  const served = routes.servedChoiceLabels;
  assert.deepEqual(liveLabels(4, 23), served(4, [...WAIT_CHOICE_LABELS]), 'M4 live equals checker served');
  assert.deepEqual(liveLabels(4, 23), ['다음 방으로 이동', '확인까지 기다린다'], 'M4 live is the served spelling');
  assert.deepEqual(liveLabels(18, 5), served(18, [...E9_PRESS_LABELS]), 'M18 live equals checker served');
  assert.deepEqual(liveLabels(18, 5), ['눌러 보았다', '가만두었다'], 'M18 live is the served spelling');
  assert.deepEqual(liveLabels(24, 6), served(24, [...normalRoute.NORMAL_SECOND_CYCLE_CHOICE_SITES.find((s) => s.n === 157).labels]), 'M24 live equals checker served');
  assert.deepEqual(liveLabels(24, 6), ['범인은 외부인', '범인은 셋 중에', '범인은 죽었다'], 'M24 live is the served spelling');
});
});

// --- tests/rop-audit-entry-host-owner.test.js ---
await __suiteDescribe("rop-audit-entry-host-owner", async () => {
const root = resolve(__TESTS_DIR, '..');
const auditPath = resolve(root, 'tools/rop-audit/rop1-entry-pixel-cpu-audit.mjs');
const auditSource = readFileSync(auditPath, 'utf8');
const appSource = readRop1HostSources(root);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const plain = value => JSON.parse(JSON.stringify(value));
const getters = ['getCursorX', 'getCursorY', 'getCursorShow', 'Cursor_getCursorType', 'getCursorMotion'];

// These are orchestration fixtures, NOT native evidence. Only the audited
// function is extracted; its algorithm is not copied into an expected model.
function compile(name, globals, source = auditSource) {
  // JSON fixture arrays cross VM realms. Normalize only this extracted
  // orchestration function's structural assertions, never pixel comparators.
  const realmAssert = Object.assign((...args) => assert(...args), assert, {
    deepEqual: (actual, expected, ...args) => assert.deepEqual(plain(actual), plain(expected), ...args),
  });
  const c = vm.createContext({ assert: realmAssert, resolve, fileURLToPath, pathToFileURL, vm,
    extractHostFunctions, readFileSync, sha, AUDIT_URL: pathToFileURL(auditPath).href, ...globals });
  const fn = extractHostFunctions(source, [name]).source.replaceAll('import.meta.url', 'AUDIT_URL');
  vm.runInContext(fn, c, { filename: auditPath,
    importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER });
  return c[name];
}

function frames(ids, count, reds = []) {
  const observations = [];
  for (const map of ids) for (let frame = 0; frame < count; frame++) {
    const index = observations.filter(r => r.frame).length;
    const bytes = Buffer.alloc(240 * 400 * 2);
    bytes.writeUInt16LE(((reds[index] ?? 16) >> 3) << 11, 0);
    getters.forEach((call, i) => observations.push({ call, r0: [16, 0, 1, 0, 0][i] }));
    observations.push({ frame: `entry-${map}-${frame}`, width: 240, height: 400, format: 'RGB565LE',
      sha256: sha(bytes), deflate_base64: deflateSync(bytes).toString('base64') });
  }
  return { status: 'CALLS_RETURNED', observations };
}

function ownerHost(plan) {
  const log = [], data = new Uint8ClampedArray(240 * 400 * 4);
  let next = 0, state = { mapId: 7, wait: null, error: null,
    cursor: { x: 8, y: 0, visible: true, type: 0 } };
  const ctx = { fillStyle: '#000', fillRect(x, y, w, h) {
    assert.deepEqual([x, y, w, h], [0, 0, 240, 400]);
    assert.ok(['#000', '#000000', 'black'].includes(this.fillStyle));
    data.fill(0); for (let i = 3; i < data.length; i += 4) data[i] = 255;
    log.push(['boot-black']);
  }, getImageData() { return { width: 240, height: 400, data: new Uint8ClampedArray(data) }; },
  putImageData(image) { data.set(image.data); log.push(['restore-primary']); } };
  const session = {
    evaluateAndQueue() { throw new Error('pre-C0 stub leaked'); }, pump() { throw new Error('pre-C0 stub leaked'); },
    enterMap(mapId) { state = { ...state, mapId }; log.push(['enter', mapId]); },
    drainEffects() { log.push(['drain']); return [{ type: 'mapEnter', mapId: state.mapId }]; },
    snapshot() { return { ...state, cursor: { ...state.cursor } }; },
    tick() { throw new Error('audit must call the supplied app owner, not session.tick directly'); },
    didRender() { log.push(['receipt']); },
  };
  const c = vm.createContext({ session, gameFrame: 99,
    processEffects(effects, token) { assert.equal(token, 1); log.push(['effects', effects[0]?.type]); },
    placedSprites: { reset() { log.push(['placed-reset']); }, commit(...args) { log.push(['placed-commit', ...args]); } },
    portraits: { reset() { log.push(['portrait-reset']); }, step() { log.push(['portrait-step']); } },
    buildSceneState(snapshot) {
      log.push(['build', next, snapshot.cursor.x]);
      return { cursor: { ...snapshot.cursor }, face: {}, placedAdvances: [{ resourceId: 9, rendered: next + 2 }] };
    },
    gameStep(token) {
      assert.equal(token, 1); assert.equal(Object.hasOwn(session, 'pump'), false);
      assert.equal(Object.hasOwn(session, 'evaluateAndQueue'), false);
      const step = plan[next++]; assert.ok(step); log.push(['step', next]);
      this.gameFrame = step.phase ?? 1;
      state = { ...state, wait: step.wait ?? null, skipping: step.skipping ?? false };
      this.lastSnap = session.snapshot();
      if (!step.held) this.renderGame(token);
    },
  });
  const h = { c, session, canvas: { getContext: () => ctx },
    renderer: { async render(scene) {
      log.push(['paint-start', scene.cursor.x]); await Promise.resolve();
      if (plan[next - 1]?.stale) return { status: 'stale' };
      data.fill(0); for (let i = 3; i < data.length; i += 4) data[i] = 255;
      data[0] = scene.cursor.x; log.push(['paint-end', scene.cursor.x]); return { status: 'painted' };
    } }, env: { runtime: { testFixture: true }, restore() { log.push(['env-restore']); } } };
  const compare = compile('compareEntryGroup', { makeSoftwareRoom: async () => h,
    nativeCursorFrames, entryFrameLabel, nativeFrameBytes, compare565, compareExpanded565,
    saveNativeFrame() { assert.fail('no screenshot writes in owner tests'); },
    writeFileSync() { assert.fail('no artifact writes in owner tests'); } });
  return { h, log, data, run: (native, ids, count) => compare(root, native, ids, count, '', new Set()) };
}

test('shared software host carries actual app gameStep and processEffects functions', async () => {
  const h = await makeSoftwareRoom(root);
  try {
    for (const name of ['gameStep', 'processEffects']) {
      const actual = extractHostFunctions(appSource, [name]).source.replaceAll('\r\n', '\n');
      // The shared software host receives the actual registered lane seam
      // (the per-host wrapper), not a copied monolith implementation.
      assert.ok(actual.includes(h.c[name].toString().replaceAll('\r\n', '\n')),
        `${name} shared host carries the reviewed lane seam`);
    }
    assert.ok(Object.hasOwn(h.session, 'pump') && Object.hasOwn(h.session, 'evaluateAndQueue'),
      'compareEntryGroup must explicitly retire the shared pre-C0 seams');
  } finally { h.env.restore(); }
});

test('entry adapter calls one app tick, processes entry effects, and acknowledges only the actual paint', async () => {
  const h = ownerHost([{ phase: 1 }, { phase: 2 }]);
  const result = await h.run(frames([7], 2), [7], 2);
  assert.deepEqual(plain(result.rows.map(r => r.web_mainframe)), [1, 2]);
  assert.equal(h.log.filter(r => r[0] === 'step').length, 2);
  assert.equal(h.log.filter(r => r[0] === 'effects').length, 1);
  assert.ok(h.log.findIndex(r => r[0] === 'effects') < h.log.findIndex(r => r[0] === 'step'));
  assert.equal(h.log.filter(r => r[0] === 'receipt').length, 2);
  assert.equal(h.log.filter(r => r[0] === 'portrait-step').length, 1);
  assert.equal(h.log.filter(r => r[0] === 'placed-commit').length, 2);
  const firstReceipt = h.log.findIndex(r => r[0] === 'receipt');
  assert.equal(h.log.slice(0, firstReceipt).filter(r => r[0] === 'paint-end').length, 2,
    'both primary/control finish before the single animation receipt');
  assert.equal(h.log.at(-1)[0], 'env-restore');
});

test('cursor control never replaces primary pixels, live cursor, or next held framebuffer', async () => {
  const h = ownerHost([{ phase: 1 }, { held: true, phase: 0 }, { phase: 4 }]);
  const result = await h.run(frames([7], 3), [7], 3);
  assert.deepEqual(plain(result.rows.map(r => r.different_pixels)), [1, 1, 1]);
  assert.deepEqual(plain(result.rows.map(r => r.cursor_aligned.different_pixels)), [0, 1, 0]);
  assert.deepEqual(plain(result.rows.map(r => r.web_frame_held)), [false, true, false]);
  assert.ok(result.rows.every(r => r.web_cursor.x === 8 && r.native_cursor.x === 16));
  assert.equal(h.data[0], 8, 'keep actual web pixels after control paint');
  assert.equal(h.log.filter(r => r[0] === 'receipt').length, 2);
  assert.equal(h.log.filter(r => r[0] === 'placed-commit').length, 2);
});

test('held/skip/loader frames do not even build a speculative control scene', async () => {
  for (const step of [{ held: true }, { skipping: true }, { wait: 'loader' }]) {
    const h = ownerHost([step]);
    await h.run(frames([7], 1, [0]), [7], 1);
    assert.equal(h.log.filter(r => r[0] === 'build').length, 0,
      'real buildSceneState can initialize pages or mutate portrait expression; no-paint must not build');
    assert.equal(h.log.filter(r => r[0] === 'paint-start' || r[0] === 'receipt').length, 0);
  }
});

test('opaque black boot fixture is initialized once per host, never again for another supplied map', async () => {
  const h = ownerHost([{ held: true }, {}, { held: true }, { held: true }]);
  const result = await h.run(frames([7, 8], 2, [0, 8, 8, 8]), [7, 8], 2);
  assert.deepEqual(plain(result.rows.map(r => r.different_pixels)), [0, 0, 0, 0]);
  assert.equal(h.log.filter(r => r[0] === 'boot-black').length, 1);
  assert.equal(h.data[0], 8, 'map8 retains map7 actual frame, not boot black or native cursor control');
});

test('stale paint fails closed and sends no receipt; environment always restores', async () => {
  const h = ownerHost([{ stale: true }]);
  await assert.rejects(h.run(frames([7], 1), [7], 1), /stale|painted/);
  assert.equal(h.log.filter(r => r[0] === 'receipt' || r[0] === 'placed-commit').length, 0);
  assert.equal(h.log.at(-1)[0], 'env-restore');
});

test('truncated/misordered native frames fail rather than reducing the planned denominator', async () => {
  const short = ownerHost([{}]);
  await assert.rejects(short.run(frames([7], 1), [7], 2), /frame count/);
  const wrongOrder = ownerHost([{}, {}]), native = frames([7], 2);
  native.observations.find(r => r.frame).frame = 'entry-7-1';
  await assert.rejects(wrongOrder.run(native, [7], 2), /frame order/);
  assert.equal(wrongOrder.log.at(-1)[0], 'env-restore');
});

// In-memory filesystem/fingerprint dependencies isolate source/evidence sealing.
// No native CPU, real writes, temporary checkout or altered product is used.
function sealFixture({ race = null, drift = null } = {}) {
  const cache = resolve(root, 'scratch/test-parent.json'), nativePath = resolve(root, 'scratch/test-native.json');
  const alternate = resolve(root, 'scratch/test-native-alternate.json');
  const output = resolve(root, 'scratch/test-output-never-written.json');
  const good = Buffer.from(JSON.stringify({ marker: 'original', guest_sha256: 'guest' }));
  const bad = Buffer.from(JSON.stringify({ marker: 'changed', guest_sha256: 'guest' }));
  const apk = Buffer.from('test apk');
  const parent = artifact => Buffer.from(JSON.stringify({ status: 'CHECKED_DOMAINS_MATCH',
    source_before: { fingerprint: 'old' }, source_after: { fingerprint: 'old' }, tools_unchanged: true,
    apk_unchanged: true, apk_sha256: sha(apk), supplied_maps: [7], frame_count_per_map: 1,
    native_artifacts: [{ maps: [7], path: artifact, sha256: sha(artifact === nativePath ? good : bad) }] }));
  const reads = new Map(), consumed = [], writes = [];
  let fpCalls = 0;
  const read = file => {
    const p = resolve(file), count = (reads.get(p) ?? 0) + 1; reads.set(p, count);
    if (p === resolve(root, 'public/assets/maps.json')) return Buffer.from('{"maps":[{"id":7}]}');
    if (p === resolve(root, 'roomofprey1_64bit_v6.apk')) return apk;
    if (p === cache) return parent(race === 'parent' && count === 2 ? alternate : nativePath);
    if (p === nativePath) return race === 'native' && count === 2 ? bad
      : drift === 'native' && count >= 2 ? bad : good;
    if (p === alternate) return bad;
    return Buffer.from(drift === 'tool' && p === auditPath && count > 1 ? 'changed tool' : 'stable tool');
  };
  const compareRows = [{ supplied_map: 7, frame: 0, different_pixels: 0, web_error: null,
    web_cursor: { x: 0 }, native_cursor: { x: 0 },
    exported_rgba_control: { different_pixels: 0 }, cursor_aligned: { different_pixels: 0 } }];
  const run = compile('runEntryPixelAudit', { HERE: resolve(root, 'tools/rop-audit'), performance,
    readFileSync: read, existsSync: () => false, mkdirSync() {},
    writeFileSync(path, bytes) { writes.push([path, bytes]); },
    fingerprint: () => ({ fingerprint: drift === 'source' && ++fpCalls > 1 ? 'changed' : 'current' }),
    runAuditPool: async (groups, concurrency, callback) => Promise.all(groups.map(async (group, i) => {
      try { return { value: await callback(group, i) }; }
      catch (error) { return { job: group, error: String(error) }; }
    })),
    runCpuJob() { assert.fail('cached sealing tests must never start a CPU job'); },
    verifyEntryNative() {}, entryCursorCommands() { assert.fail('cache expected'); },
    compareEntryGroup: async (_root, native) => {
      consumed.push(native.marker); return { rows: compareRows, images: [], canvas_runtime: { fixture: true } };
    },
  });
  return { consumed, reads, writes, cache, nativePath, output,
    run: () => run(root, output, { ids: [7], frameCount: 1, nativeAudit: cache }) };
}

test('cache parent parse/hash must consume the same bytes even if a later read changes', async () => {
  const h = sealFixture({ race: 'parent' });
  const result = await h.run();
  assert.ok(result.status === 'INCOMPLETE' || h.consumed.every(marker => marker === 'original'),
    'cannot claim the original parent hash while taking its artifact list from different bytes');
});

test('native cache parse/hash must consume the same bytes even if a later read changes', async () => {
  const h = sealFixture({ race: 'native' });
  const result = await h.run();
  assert.ok(result.status === 'INCOMPLETE' || h.consumed.every(marker => marker === 'original'),
    'cannot compare a changed parsed native payload while recording the original file hash');
});

test('source/tool/native changes during comparison invalidate a would-be all-pixel-match seal', async () => {
  for (const drift of ['source', 'tool', 'native']) {
    const h = sealFixture({ drift });
    const result = await h.run();
    assert.equal(result.status, 'INCOMPLETE', drift);
    assert.equal(h.writes.length, 1);
  }
});

test('a persistent native replacement after parsing cannot re-stamp the compared bytes', async () => {
  const h = sealFixture({ drift: 'native' });
  const result = await h.run();
  assert.deepEqual(h.consumed, ['original']);
  assert.equal(result.status, 'INCOMPLETE',
    'the consumed A payload must retain its digest even if all later reads return B');
  assert.equal(result.native_artifacts[0].sha256,
    sha(Buffer.from(JSON.stringify({ marker: 'original', guest_sha256: 'guest' }))));
});

test('stable sealing fixture succeeds and retains explicit non-parity limits', async () => {
  const h = sealFixture(); const result = await h.run();
  assert.equal(result.status, 'CHECKED_DOMAINS_MATCH');
  assert.equal(result.full_pack_parity, 'NOT_PROVEN');
  assert.equal(result.summary.planned_frames, 1);
  assert.equal(result.summary.compared_frames, 1);
  assert.ok(result.not_checked.some(s => /asynchronous ownership/.test(s)));
  assert.deepEqual(h.consumed, ['original']);
});
});

// --- tests/rop-audit-evidence-archive.test.js ---
await __suiteDescribe("rop-audit-evidence-archive", async () => {
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const small = { chunk_bytes: 256, literal_bytes: 64, dictionary_value_bytes: 200, dictionary_cache_bytes: 256 };
function sandbox(t) {
  const directory = mkdtempSync(join(tmpdir(), 'rop-evidence-archive-test-'));
  t.after(() => {
    const target = resolve(directory), parent = resolve(tmpdir());
    assert.ok(target.startsWith(parent + sep) && basename(target).startsWith('rop-evidence-archive-test-'));
    rmSync(target, { recursive: true, force: true });
  });
  return directory;
}
async function restored(directory, pin) {
  const parts = []; for await (const bytes of iterateEvidenceArchive({ directory, expectedManifestSha256: pin })) parts.push(Buffer.from(bytes));
  return Buffer.concat(parts);
}
function manifest(directory) { return JSON.parse(readFileSync(join(directory, 'manifest.json'), 'utf8')); }
function changeManifest(directory, mutate) { const value = manifest(directory); mutate(value); writeFileSync(join(directory, 'manifest.json'), JSON.stringify(value) + '\n'); }

test('JSON value roundtrip preserves all fields, key order, null, numbers, arrays and repeated selected objects', async t => {
  const base = sandbox(t), directory = join(base, 'archive');
  const snapshot = { map: 17, cursor: [159, 246], empty: null, use: [43, 1, -1] };
  const value = JSON.parse('{"2":2,"1":1,"__proto__":{"safe":true},"marker":["r","fake"],"text":"한글😀\\n\\u0000","rows":[]}');
  value.rows = Array.from({ length: 15 }, (_, index) => ({ index, clock: 100000 + index * 55, snapshot, menu: { open: false }, mini: null, dom: { visible: true } }));
  const expected = Buffer.from(JSON.stringify(value) + '\n'), pin = await writeEvidenceArchive({ directory, value, limits: small });
  assert.equal(pin.source.sha256, sha(expected)); assert.deepEqual(await restored(directory, pin.sha256), expected);
  assert.deepEqual(await readEvidenceArchive({ directory, expectedManifestSha256: pin.sha256 }), value);
  assert.ok(pin.stats.references > manifest(directory).dictionary.length); assert.ok(pin.chunks > 2);
  const selected = await readEvidenceArchive({ directory, selectedTopLevel: ['text', '__proto__'] });
  assert.deepEqual(Object.keys(selected), ['__proto__', 'text']); assert.equal(selected.__proto__.safe, true);
  value.rows[0].snapshot.map = 999; assert.equal((await readEvidenceArchive({ directory })).rows[0].snapshot.map, 17);
});

test('raw gzip input preserves exact bytes across UTF8/escape/container boundaries and numeric spelling', async t => {
  const base = sandbox(t), inputPath = join(base, 'input.gz'), directory = join(base, 'archive');
  const raw = Buffer.from(' { "snapshot" : {"text":"한😀\\\"\\ud800", "number":-0,"big":1e400}, "snapshot2":null, "nested":[1e-3,true,false,null,[]], "tail":"' + '界😀'.repeat(300) + '" }\r\n');
  writeFileSync(inputPath, gzipSync(raw)); const inputPin = sha(readFileSync(inputPath));
  const pin = await writeEvidenceArchiveFromJsonFile({ directory, inputPath, encoding: 'gzip', limits: small });
  assert.equal(pin.source.sha256, sha(raw)); assert.deepEqual(await restored(directory, pin.sha256), raw);
  assert.deepEqual(await readEvidenceArchive({ directory, selectedTopLevel: ['nested'] }), { nested: [0.001, true, false, null, []] });
  assert.equal(sha(readFileSync(inputPath)), inputPin);
});

test('oversized selected subtree streams inline without loss or large dictionary value', async t => {
  const directory = join(sandbox(t), 'archive'), value = { snapshot: { text: 'x'.repeat(2000) }, nulls: [null, null] };
  const pin = await writeEvidenceArchive({ directory, value, limits: small });
  assert.equal(manifest(directory).dictionary.length, 0); assert.equal(pin.source.sha256, sha(await restored(directory))); assert.deepEqual(await readEvidenceArchive({ directory }), value);
});

test('new directory required; limits cannot be raised; non-JSON values fail with retained INCOMPLETE seal', async t => {
  const base = sandbox(t), existing = join(base, 'existing'); mkdirSync(existing);
  await assert.rejects(writeEvidenceArchive({ directory: existing, value: {} }), /must be new/);
  await assert.rejects(writeEvidenceArchive({ directory: join(base, 'raised'), value: {}, limits: { source_bytes: EVIDENCE_ARCHIVE_LIMITS.source_bytes + 1 } }), /only lower/);
  for (const [name, value] of [['nan', NaN], ['undefined', { value: undefined }], ['hook', { toJSON: () => null }], ['cycle', null]]) {
    const directory = join(base, name), candidate = name === 'cycle' ? {} : value; if (name === 'cycle') candidate.self = candidate;
    await assert.rejects(writeEvidenceArchive({ directory, value: candidate })); assert.equal(manifest(directory).status, 'INCOMPLETE'); await assert.rejects(readEvidenceArchive({ directory }), /complete archive/);
  }
});

test('source, encoded, dictionary and materialization caps are enforced without success promotion', async t => {
  const base = sandbox(t);
  for (const [name, limits, value] of [
    ['source', { ...small, source_bytes: 100 }, { text: 'a'.repeat(300) }],
    ['encoded', { ...small, encoded_bytes: 100 }, { text: 'a'.repeat(300) }],
    ['dictionary', { ...small, dictionary_entries: 1 }, { a: { snapshot: { id: 1 } }, b: { snapshot: { id: 2 } } }],
  ]) {
    const directory = join(base, name); await assert.rejects(writeEvidenceArchive({ directory, value, limits })); assert.equal(manifest(directory).status, 'INCOMPLETE');
  }
  const directory = join(base, 'read'); await writeEvidenceArchive({ directory, value: { payload: 'a'.repeat(300) }, limits: small });
  await assert.rejects(readEvidenceArchive({ directory, materializedBytes: 100 }), /materialization size bound/);
  const compressed = join(base, 'compressed'), text = Array.from({ length: 256 }, (_, index) => sha(Buffer.from(String(index)))).join('');
  await assert.rejects(writeEvidenceArchive({ directory: compressed, value: { text }, limits: { ...small, archive_bytes: 2048 } }));
  assert.equal(manifest(compressed).status, 'INCOMPLETE');
});

test('tampered data/dictionary bytes, missing chunks and expected manifest mismatch are rejected', async t => {
  const base = sandbox(t);
  for (const kind of ['data', 'dict', 'missing', 'manifest']) {
    const directory = join(base, kind), pin = await writeEvidenceArchive({ directory, value: { snapshot: { id: 1 }, more: 'z'.repeat(300) }, limits: small });
    const m = manifest(directory);
    if (kind === 'manifest') changeManifest(directory, value => { value.stats.references++; });
    else {
      const file = join(directory, (kind === 'dict' ? m.dictionary_chunks : m.data_chunks)[0].file);
      if (kind === 'missing') rmSync(file); else { const bytes = readFileSync(file); bytes[10] ^= 1; writeFileSync(file, bytes); }
    }
    await assert.rejects(restored(directory, kind === 'manifest' ? pin.sha256 : undefined));
  }
});

test('malicious paths, offsets, hash references, elevated bounds and top-level index cannot evade validation', async t => {
  const base = sandbox(t);
  const mutations = [
    m => { m.data_chunks[0].file = '../outside.gz'; },
    m => { m.dictionary[0].offset++; },
    m => { m.dictionary[0].sha256 = '0'.repeat(64); },
    m => { m.limits.source_bytes++; },
    m => { m.top_level[0].start++; },
    m => { m.encoded_bytes++; },
  ];
  for (const [index, mutate] of mutations.entries()) {
    const directory = join(base, String(index)); await writeEvidenceArchive({ directory, value: { snapshot: { id: 1 }, second: [2, 3] }, limits: small });
    changeManifest(directory, mutate); await assert.rejects(readEvidenceArchive({ directory, selectedTopLevel: ['snapshot'] }));
  }
});

test('invalid JSON grammar and UTF8 produce INCOMPLETE archives', async t => {
  const base = sandbox(t), examples = [Buffer.from('{"x":01}'), Buffer.from('[1,]'), Buffer.from('{"x":"\\q"}'), Buffer.from([123, 34, 120, 34, 58, 34, 255, 34, 125]), Buffer.from('{"x":'), Buffer.from('{}{}')];
  for (const [index, bytes] of examples.entries()) {
    const inputPath = join(base, 'input' + index), directory = join(base, 'archive' + index); writeFileSync(inputPath, bytes);
    await assert.rejects(writeEvidenceArchiveFromJsonFile({ directory, inputPath, limits: small })); assert.equal(manifest(directory).status, 'INCOMPLETE');
  }
});

test('manifest itself rejects malformed UTF8 even without an external manifest pin', async t => {
  const directory = join(sandbox(t), 'archive'); await writeEvidenceArchive({ directory, value: { snapshot: { id: 1 } }, limits: small });
  const path = join(directory, 'manifest.json'), bytes = readFileSync(path), at = bytes.lastIndexOf(125);
  writeFileSync(path, Buffer.concat([bytes.subarray(0, at), Buffer.from(',"extra":"'), Buffer.from([255]), Buffer.from('"}\n')]));
  await assert.rejects(readEvidenceArchive({ directory }), /encoded data|encoding|UTF/i);
});
});

// --- tests/rop-audit-fast.test.js ---
await __suiteDescribe("rop-audit-fast", async () => {
const ROOT = resolve(dirname(fileURLToPath(__TESTS_URL)), '..');
const NATIVE = resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32');

test('native-derived touch oracle preserves inclusive, unclamped edges', () => {
  assert.deepEqual(nativePuzzleCell(82, 148), { kind: 'cell', cell: 0 });
  assert.deepEqual(nativePuzzleCell(159, 173), { kind: 'cell', cell: 2 });
  assert.deepEqual(nativePuzzleCell(160, 173), { kind: 'cell', cell: 3 });
  assert.deepEqual(nativePuzzleCell(160, 174), { kind: 'cell', cell: 6 });
  assert.deepEqual(nativePuzzleCell(82, 226), { kind: 'cell', cell: 9 });
  assert.deepEqual(nativePuzzleCell(160, 226), { kind: 'cell', cell: 12 });
  for (const point of [[81, 148], [82, 147], [161, 148], [82, 227]]) {
    assert.equal(nativePuzzleCell(...point), null);
  }
  assert.deepEqual(nativePuzzleCell(105, 240), { kind: 'confirm' });
  assert.deepEqual(nativePuzzleCell(138, 254), { kind: 'confirm' });
  assert.equal(nativePuzzleCell(139, 254), null);
  assert.equal(nativePuzzleCell(138, 255), null);
});

test('native-derived move oracle has no row wrapping and does not mutate its input', () => {
  const board = [6, 0, 5, 1, 4, 2, 3, 7, 99];
  assert.deepEqual(nativePuzzleMove(board, 6), board);
  assert.deepEqual(nativePuzzleMove(board, 5), [6, 0, 5, 1, 4, 99, 3, 7, 2]);
  assert.deepEqual(nativePuzzleMove(board, 7), [6, 0, 5, 1, 4, 2, 3, 99, 7]);
  assert.deepEqual(board, [6, 0, 5, 1, 4, 2, 3, 7, 99]);
  const wrapped = [0, 1, 99, 2, 3, 4, 5, 6, 7];
  assert.deepEqual(nativePuzzleMove(wrapped, 3), wrapped);
  for (const cell of [-1, 9, 12, 1.5]) {
    assert.throws(() => nativePuzzleMove(board, cell), /memory-layout audit/);
  }
});

test('an unreviewed binary cannot silently reuse the reviewed oracle', () => {
  assert.throws(() => readReviewedNative(Buffer.alloc(1024)), /Unreviewed native binary/);
});

test('finite-domain audit enumerates every declared case without claiming complete parity', {
  skip: !existsSync(NATIVE) && 'local reviewed ARM binary is not available',
}, async () => {
  // No source certification in this fixture-level test: a live unrelated editor
  // must not make a deterministic rule test flaky. The CLI measures both ends.
  const result = await runFastAudit(ROOT, { measureSource: false });
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(result.source_before, null);
  assert.equal(result.source_after, null);
  assert.equal(result.puzzle_permutations, 362880);
  assert.equal(result.puzzle_reachable_permutations, 181440);
  const checks = Object.fromEntries(result.checks.map((check) => [check.id, check]));
  assert.equal(checks['puzzle-answer'].cases, 362880);
  assert.equal(checks['puzzle-moves'].cases, 3265920);
  assert.equal(checks['puzzle-screen-touch'].cases, 96000);
  assert.equal(checks['steam-win-stages'].cases, 4096);
  assert.equal(checks['lock-answers'].cases, 3000);
  assert.equal(checks['lock-digit-transition'].cases, 18000);
  assert.equal(result.cases, result.checks.reduce((sum, check) => sum + check.cases, 0));
  assert.equal(result.mismatches, result.checks.reduce((sum, check) => sum + check.mismatches, 0));
  assert.ok(result.not_checked.length > 0);
  assert.match(result.runner_sha256, /^[0-9a-f]{64}$/);
  // Findings may legitimately change after a game fix; do not pin a known
  // game bug as a permanent test requirement. The oracle edges are pinned above.
  await assert.rejects(runFastAudit(ROOT, { measureSource: false }), /fresh process/);
});
});

// --- tests/rop-audit-fingerprint.test.js ---
await __suiteDescribe("rop-audit-fingerprint", async () => {
const ROOT = resolve(dirname(fileURLToPath(__TESTS_URL)), '..');
const COMMAND = join(ROOT, 'tools/rop-audit/source-fingerprint.mjs');

test('source fingerprint covers guest3.arm32, native packaged data, mirrors, and changed assets', () => {
  const fixture = mkdtempSync(join(tmpdir(), 'rop-audit-fingerprint-'));
  const git = (...args) => {
    const result = spawnSync('git', ['-C', fixture, ...args], { encoding: 'utf8', windowsHide: true });
    assert.equal(result.status, 0, result.stderr);
  };
  const measure = () => {
    const result = spawnSync(process.execPath, [COMMAND, '--root', fixture, '--pack', '3'], {
      encoding: 'utf8', windowsHide: true,
    });
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  };
  try {
    git('init', '--quiet');
    writeFileSync(join(fixture, '.gitignore'), '.analysis/\npublic/assets3/\n');
    git('add', '.gitignore');
    git('-c', 'user.name=Audit fixture', '-c', 'user.email=audit@example.invalid',
      '-c', 'commit.gpgsign=false', 'commit', '--quiet', '-m', 'isolated fixture');
    for (const dir of ['.analysis/rop3/native', '.analysis/rop3/analysis/records', '.analysis/rop4/native', 'public/assets3']) {
      mkdirSync(join(fixture, dir), { recursive: true });
    }
    const guest = join(fixture, '.analysis/rop3/native/guest3.arm32');
    const mirror = join(fixture, '.analysis/rop4/native/libroomofprey3.arm32');
    const asset = join(fixture, 'public/assets3/tiny.bin');
    const packagedData = join(fixture, '.analysis/rop3/native/guest-data.bin');
    const archiveRecord = join(fixture, '.analysis/rop3/analysis/records/0000.bin');
    writeFileSync(guest, 'native A');
    writeFileSync(mirror, 'mirror A');
    writeFileSync(asset, 'asset A');
    writeFileSync(packagedData, 'data A');
    writeFileSync(archiveRecord, 'record A');
    const first = measure();
    assert.equal(measure().fingerprint, first.fingerprint);
    assert.equal(first.ignored_input_files, 5);
    writeFileSync(guest, 'native B');
    const nativeChanged = measure();
    assert.notEqual(nativeChanged.fingerprint, first.fingerprint);
    writeFileSync(mirror, 'mirror B');
    const mirrorChanged = measure();
    assert.notEqual(mirrorChanged.fingerprint, nativeChanged.fingerprint);
    writeFileSync(asset, 'asset B');
    const assetChanged = measure();
    assert.notEqual(assetChanged.fingerprint, mirrorChanged.fingerprint);
    writeFileSync(packagedData, 'data B');
    const packagedChanged = measure();
    assert.notEqual(packagedChanged.fingerprint, assetChanged.fingerprint);
    writeFileSync(archiveRecord, 'record B');
    assert.notEqual(measure().fingerprint, packagedChanged.fingerprint);
  } finally {
    // Exact disposable path returned by mkdtempSync; never a repository path.
    rmSync(fixture, { recursive: true, force: true });
  }
});
});

// --- tests/rop-audit-native-allocator-profile.test.js ---
await __suiteDescribe("rop-audit-native-allocator-profile", async () => {
const root = resolve(__TESTS_DIR, '..');

// Execute the production methods extracted from their AST, with a sparse fake
// memory/register backend. Never import NativePack1's Unicorn runtime, construct
// an engine, call emu_start, or use a guest frame as a synthetic success oracle.
const program = String.raw`
import argparse, ast, contextlib, hashlib, io, json, pathlib, re, struct, sys, types
root = pathlib.Path(sys.argv[1])
group = sys.argv[2]
tools = root / 'tools' / 'rop-audit'
sys.path.insert(0, str(tools))
import rop1_apk_v4_allocator as allocator_module
source = (tools / 'rop1_native_cpu.py').read_text(encoding='utf8')
tree = ast.parse(source)
wall_tree = ast.parse((tools / 'rop1_native_wall_story_cpu.py').read_text(encoding='utf8'))
native_class = next(n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == 'NativePack1')
methods = {n.name: n for n in native_class.body if isinstance(n, ast.FunctionDef)}
wall_class = next(n for n in wall_tree.body if isinstance(n, ast.ClassDef) and n.name == 'WallStoryDriver')
ns = dict(struct=struct, hashlib=hashlib, re=re, Path=pathlib.Path, argparse=argparse, sys=sys,
          apk_v4_allocator=allocator_module, ROOT=root, BASE=0x10000000, HEAP=0x30000000,
          REGS=(0,1,2,3), UC_ARM_REG_R0=0, UC_ARM_REG_SP=4, UC_ARM_REG_LR=5,
          UC_ARM_REG_PC=6, DEFAULT_HEAP_BYTES=0x4000000, MAX_HEAP_BYTES=0xc000000,
          BUMP_ALLOCATOR_PROFILE='monotonic-bump-no-reuse', APK_V4_ALLOCATOR_PROFILE='apk-v4-first-fit-8',
          APK_V4_ARENA_BYTES=0x1000000, APK_V4_JNI_MEMORY_BYTES=0x4000000,
          sha=lambda b: hashlib.sha256(b).hexdigest())
def install(node, namespace=ns):
    exec(compile(ast.fix_missing_locations(ast.Module(body=[node], type_ignores=[])), '<actual-production-ast>', 'exec'), namespace)
    return namespace[node.name]

class FakeCPU:
    def __init__(self):
        self.memory, self.registers = {}, {4:0x40000000,5:0x10001234}
        self.writes, self.stops, self.executions = [], 0, 0
    def mem_read(self, address, size):
        return bytes(self.memory.get(address+i, 0) for i in range(size))
    def mem_write(self, address, data):
        data = bytes(data)
        self.writes.append((address,data))
        self.memory.update({address+i:b for i,b in enumerate(data)})
    def reg_read(self, register): return self.registers.get(register,0)
    def reg_write(self, register, value): self.registers[register] = value
    def emu_stop(self): self.stops += 1
    def emu_start(self, *args, **kwargs):
        self.executions += 1
        raise AssertionError('Guest execution is forbidden in this unit test')

class FakeNative:
    def __init__(self, profile='apk-v4-first-fit-8', capacity=64):
        self.cpu, self.allocator_profile, self.heap_limit_bytes = FakeCPU(), profile, capacity
        self.next_heap, self.allocations, self.allocator = ns['HEAP'], {}, None
        if profile == 'apk-v4-first-fit-8':
            self.allocator = allocator_module.ApkV4FirstFitAllocator(ns['HEAP'], capacity)
            self.allocations = self.allocator.requested_sizes
        self.import_functions, self.failure = {}, None
        self.host_count, self.host_counts, self.host_calls = 0, {}, []
        self.host_digest, self.host_call_limit = hashlib.sha256(), 10000000
        self.boundaries, self.symbols, self.records, self.resource_reads = {}, {}, {}, []
    def host_boundary(self, name, callback): self.boundaries[name] = callback
    def data_pointer(self, target, size): return 0x10002000
    def invoke(self, name, *args):
        self.import_functions[0x20001000] = name
        for i,value in enumerate(list(args)+[0]*(4-len(args))): self.cpu.reg_write(i,value)
        self._import(self.cpu,0x20001000,4,None)
        return self.cpu.reg_read(0)
for name in ('allocate','heap_evidence','args','ret','record_host_call','_import','cstr',
             'read_u32','write_u32','read_heap','attach_environment','attach_resources','resolve_argument'):
    setattr(FakeNative,name,install(methods[name]))
ns['resource_hash'] = install(next(n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name=='resource_hash'))
heap_prefix = install(next(n for n in wall_class.body if isinstance(n,ast.FunctionDef) and n.name=='heap_prefix'))
def rejects(function, kind=ValueError):
    try: function()
    except kind: return
    raise AssertionError('Required negative control did not reject')

if group == 'admission':
    # Actual constructor prefix ends before APK I/O or Uc construction.
    init = methods['__init__']
    prefix = []
    for statement in init.body:
        if isinstance(statement,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='apk' for t in statement.targets): break
        prefix.append(statement)
    init = ast.FunctionDef(name='admit',args=init.args,body=prefix,decorator_list=[])
    admit = install(init)
    blank = types.SimpleNamespace()
    admit(blank)
    assert (blank.allocator_profile,blank.heap_limit_bytes)==('monotonic-bump-no-reuse',0x4000000)
    for capacity in (0x4000000,0xc000000): admit(blank,heap_limit_bytes=capacity)
    for capacity in (True,0x1000000,0x4000001,0xc001000): rejects(lambda c=capacity:admit(blank,heap_limit_bytes=c))
    admit(blank,allocator_profile='apk-v4-first-fit-8',heap_limit_bytes=0x1000000)
    for capacity in (True,0x1000000-4096,0x1000000+4096,0x4000000):
        rejects(lambda c=capacity:admit(blank,allocator_profile='apk-v4-first-fit-8',heap_limit_bytes=c))
    rejects(lambda:admit(blank,allocator_profile='apk-v4-first-fit-8'))
    for profile in (True,None,'v4','monotonic-bump-no-reuse '): rejects(lambda p=profile:admit(blank,allocator_profile=p))
    for t in (tree,wall_tree):
        main = next(n for n in t.body if isinstance(n,ast.FunctionDef) and n.name=='main')
        statements = []
        for statement in main.body:
            statements.append(statement)
            if isinstance(statement,ast.Assign) and any(isinstance(v,ast.Name) and v.id=='args' for v in statement.targets): break
        parser_ns=dict(ns)
        def parse(argv):
            sys.argv=['unit']+argv
            exec(compile(ast.fix_missing_locations(ast.Module(body=statements,type_ignores=[])),'<actual-cli>','exec'),parser_ns)
            return parser_ns['args']
        base=['--output',str(root/'scratch'/'unused-unit-output.json')]
        args=parse(base+['--allocator-profile','apk-v4-first-fit-8','--heap-limit-bytes','16777216'])
        admit(blank,allocator_profile=args.allocator_profile,heap_limit_bytes=args.heap_limit_bytes)
        implicit=parse(base+['--allocator-profile','apk-v4-first-fit-8'])
        rejects(lambda:admit(blank,allocator_profile=implicit.allocator_profile,heap_limit_bytes=implicit.heap_limit_bytes))
        with contextlib.redirect_stderr(io.StringIO()):
            rejects(lambda:parse(base+['--heap-limit-bytes','true']),SystemExit)
            rejects(lambda:parse(base+['--allocator-profile','true']),SystemExit)

elif group == 'legacy':
    n=FakeNative('monotonic-bump-no-reuse',0x4000000)
    p=n.invoke('malloc',1); q=n.invoke('_Znwj',0)
    assert (p,q,n.next_heap)==(0x30000000,0x30000010,0x30000020)
    n.cpu.mem_write(p,b'ABCDEFGH')
    n.invoke('free',p); n.invoke('_ZdlPv',p)
    assert n.invoke('calloc',1,7)==0x30000020
    assert n.cpu.mem_read(p,8)==b'ABCDEFGH' and n.allocations[p]==1
    assert n.heap_evidence()==dict(allocator='monotonic-bump-no-reuse',base=0x30000000,
        limit_bytes=0x4000000,used_bytes=48,free_bytes=0x4000000-48,allocation_count=3)
    n.invoke('free',p+1)
    assert n.failure.startswith('Invalid free') and n.cpu.stops==1
    old=FakeNative('monotonic-bump-no-reuse',0x4000000); del old.allocator_profile
    assert old.allocate(7)==0x30000000 and old.next_heap==0x30000010

elif group == 'reuse':
    n=FakeNative()
    p=n.invoke('malloc',7); lifetime=n.allocator.live_allocation(p).lifetime_id
    n.cpu.mem_write(p,b'abcdefgh'); n.invoke('free',p)
    assert p not in n.allocations and n.allocator.live_allocation(p) is None
    q=n.invoke('_Znwj',7)
    assert q==p and n.cpu.mem_read(q,8)==b'abcdefgh'
    assert n.allocator.live_allocation(q).lifetime_id!=lifetime
    assert n.allocations[q]==7 and n.allocator.live_allocation(q).owner=='guest:_Znwj'
    rejects(lambda:n.allocations.__setitem__(q,99),AttributeError)
    n.invoke('_ZdlPv',q)
    assert n.heap_evidence()['used_bytes']==0 and n.allocator.verify_invariants()['covered_bytes']==64
    assert n.host_count==4 and n.host_counts=={'malloc':1,'free':1,'_Znwj':1,'_ZdlPv':1}
    assert len(n.host_digest.hexdigest())==64

elif group == 'calloc':
    n=FakeNative()
    p=n.invoke('malloc',7); n.cpu.mem_write(p,b'abcdefgh'); n.invoke('free',p)
    before=len(n.cpu.writes)
    assert n.invoke('calloc',1,7)==p and n.cpu.mem_read(p,8)==b'\0'*7+b'h'
    assert n.cpu.writes[before:]==[(p,b'\0'*7)]
    n.invoke('free',p); n.cpu.mem_write(p,b'ABCDEFGH'); before=len(n.cpu.writes)
    assert n.invoke('calloc',0,0xffffffff)==p and n.cpu.mem_read(p,8)==b'ABCDEFGH'
    assert len(n.cpu.writes)==before and n.allocator.live_allocation(p).extent==8
    count=n.allocator.heap_evidence()['event_count']; before=len(n.cpu.writes)
    assert n.invoke('calloc',0x1000001,1)==0
    assert n.invoke('calloc',0xffffffff,0xffffffff)==0
    assert n.allocator.heap_evidence()['event_count']==count and len(n.cpu.writes)==before
    assert n.failure is None
    n.invoke('calloc',0x1000000,1)
    assert n.cpu.stops==1 and 'too large' in n.failure
    full=FakeNative(capacity=0x1000000)
    assert full.invoke('malloc',0xfffff9)==0x30000000
    assert full.allocator.live_allocation(0x30000000).extent==0x1000000
    assert full.heap_evidence()['free_bytes']==0

elif group == 'free_and_fragmentation':
    n=FakeNative()
    p=n.invoke('malloc',8)
    for address in (0,p+1,0x30000038): n.invoke('free',address)
    n.invoke('free',p); n.invoke('free',p)
    h=n.heap_evidence()
    assert h['null_free_count']==1 and h['invalid_free_count']==3 and h['free_count']==1
    assert n.failure is None and h['used_bytes']==0
    receipts=n.allocator.receipts
    assert [r.reason for r in receipts if r.result=='noop']==['null','not-live-base','not-live-base','already-freed-base']
    m=FakeNative(capacity=32)
    p,q,r,s=[m.invoke('malloc',8) for _ in range(4)]
    m.invoke('free',p); m.invoke('free',r)
    assert m.heap_evidence()['free_bytes']==16 and m.heap_evidence()['largest_free_bytes']==8
    m.invoke('malloc',16)
    assert m.cpu.stops==1 and 'exhausted' in m.failure and m.heap_limit_bytes==32
    m.failure=None; m.invoke('free',q)
    assert m.invoke('malloc',24)==p and m.failure is None
    assert m.allocator.verify_invariants()['status']=='PASS'

elif group == 'live_reads':
    n=FakeNative(); p=n.invoke('malloc',7); n.cpu.mem_write(p,b'abcdefg!')
    n.write_u32(0x10002000,p)
    target=dict(symbol='unit',allocation_size=7,size=7)
    writes=len(n.cpu.writes)
    assert n.read_heap(target)['hex']==b'abcdefg'.hex()
    d=types.SimpleNamespace(native=n,u32=lambda name:p)
    assert heap_prefix(d,'unit',7)['hex']==b'abcdefg'.hex()
    rejects(lambda:n.read_heap(dict(target,size=8)))
    rejects(lambda:n.read_heap(dict(target,allocation_size=8,size=8)))
    rejects(lambda:heap_prefix(d,'unit',8))
    assert len(n.cpu.writes)==writes
    n.invoke('free',p)
    rejects(lambda:n.read_heap(target)); rejects(lambda:heap_prefix(d,'unit',1))
    q=n.invoke('malloc',3)
    assert q==p
    rejects(lambda:n.read_heap(target)); rejects(lambda:heap_prefix(d,'unit',4))
    assert n.read_heap(dict(target,allocation_size=3,size=3))['hex']==b'abc'.hex()
    assert heap_prefix(d,'unit',3)['allocation_size']==3
    n.write_u32(0x10002000,p+1); rejects(lambda:n.read_heap(dict(target,allocation_size=3,size=3)))

elif group == 'jni_and_resources':
    n=FakeNative(); n.attach_environment()
    free=n.boundaries['_ZN14AndroidService13getFreeMemoryEi']
    total=n.boundaries['_ZN14AndroidService14getTotalMemoryEi']
    assert free()==total()==0x4000000
    p=n.invoke('malloc',8)
    assert n.heap_evidence()['free_bytes']==56 and free()==total()==0x4000000
    n.invoke('free',p)
    assert n.heap_evidence()['free_bytes']==64 and free()==0x4000000
    assert n.boundaries['_ZN14AndroidService9getVolumeEv']()==7
    b=FakeNative('monotonic-bump-no-reuse',0x4000000); b.attach_environment()
    b.allocate(1)
    assert b.boundaries['_ZN14AndroidService13getFreeMemoryEi']()==0x4000000-16
    assert b.boundaries['_ZN14AndroidService14getTotalMemoryEi']()==0x4000000
    n.records[ns['resource_hash']('p/test')]=b'PAYLOAD'
    n.cpu.mem_write(0x10003000,b'p/test\0'); n.attach_resources()
    load=n.boundaries['UM_LoadRes']
    p=load(0x10003000,0x10004000); q=load(0x10003000,0x10004000)
    assert p!=q and len(n.resource_reads)==2 and n.read_u32(0x10004000)==7
    assert n.allocator.live_allocation(p).owner=='host:resource'
    n.invoke('free',p); r=load(0x10003000,0x10004000)
    assert r==p and len(n.resource_reads)==3 and n.cpu.mem_read(r,7)==b'PAYLOAD'
    argument=n.resolve_argument({'text':'Hi'})
    assert n.cpu.mem_read(argument,3)==b'Hi\0' and n.allocator.live_allocation(argument).owner=='host:argument'

elif group == 'diagnostics_and_pins':
    # Execute both actual final-result profile branches, not a copied serializer.
    for t in (tree,wall_tree):
        main=next(n for n in t.body if isinstance(n,ast.FunctionDef) and n.name=='main')
        branch=next(n for n in main.body if isinstance(n,ast.If) and
                    isinstance(n.test,ast.Compare) and ast.unparse(n.test)=='native.allocator_profile == APK_V4_ALLOCATOR_PROFILE')
        n=FakeNative(); n.invoke('malloc',8); n.invoke('free',0)
        walked=[0]; verify=n.allocator.verify_invariants
        def counted(): walked[0]+=1; return verify()
        n.allocator.verify_invariants=counted
        result={}; scope=dict(ns,native=n,result=result)
        exec(compile(ast.fix_missing_locations(ast.Module(body=[branch],type_ignores=[])),'<actual-final-output>','exec'),scope)
        d=result['allocator_diagnostics']
        assert walked==[1] and d['invariants']['status']=='PASS'
        assert d['receipts']==[r.stream_fields() for r in n.allocator.receipts]
        assert result['guest_memory_service']['not_arena_budget'] is True
        assert 'receipts' not in result['heap'] and 'invariants' not in result['heap']
        scope.update(native=FakeNative('monotonic-bump-no-reuse',0x4000000),result={})
        exec(compile(ast.fix_missing_locations(ast.Module(body=[branch],type_ignores=[])),'<actual-final-output>','exec'),scope)
        assert scope['result']=={}
    runtime=next(n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name=='runtime_evidence')
    namespace=dict(ns,unicorn=types.SimpleNamespace(__version__='2.1.4',__file__=allocator_module.__file__),
                   elftools=types.SimpleNamespace(__version__='0.33',__file__=allocator_module.__file__),
                   __file__=str(tools/'rop1_native_cpu.py'))
    evidence=install(runtime,namespace)()
    path=str(pathlib.Path(allocator_module.__file__).resolve())
    assert evidence['files'][path]==hashlib.sha256(pathlib.Path(path).read_bytes()).hexdigest()
elif group == 'static_mutex':
    def mutex():
        n=FakeNative(); n.symbols['midas_mutex']=0x10082c00
        n.symbol_info={'midas_mutex':('STT_OBJECT',4)}; n.midas_mutex_held=False
        return n
    a=0x10082c00
    n=mutex()
    for _ in range(2):
        assert n.invoke('pthread_mutex_lock',a)==0 and n.failure is None and n.midas_mutex_held
        assert n.host_calls[-1]['mutex']==dict(profile='single-thread-static-normal',address=a,
                                             guest_word=0,held_before=False,held_after=True)
        assert n.invoke('pthread_mutex_unlock',a)==0 and n.failure is None and not n.midas_mutex_held
        assert n.host_calls[-1]['mutex']['held_before'] is True
    assert n.cpu.writes==[] and n.cpu.stops==n.cpu.executions==0
    assert n.host_counts==dict(pthread_mutex_lock=2,pthread_mutex_unlock=2)
    for name,held,message in [('pthread_mutex_lock',True,'Reentrant/contended'),
                              ('pthread_mutex_unlock',False,'Unbalanced')]:
        n=mutex(); n.midas_mutex_held=held; n.invoke(name,a)
        assert message in n.failure and n.cpu.stops==1 and n.midas_mutex_held is held
        assert n.cpu.writes==[] and 'mutex' not in n.host_calls[-1]
    for word in (1,2,0x2000,0x4000,0x8000,0xffff,0xffffffff):
        n=mutex(); n.write_u32(a,word); before=len(n.cpu.writes); n.invoke('pthread_mutex_lock',a)
        assert 'state/type' in n.failure and not n.midas_mutex_held and len(n.cpu.writes)==before
    for address in (0,a+1,a+4,0x30000000):
        n=mutex(); n.invoke('pthread_mutex_lock',address)
        assert 'address or definition' in n.failure and not n.midas_mutex_held and not n.cpu.writes
    for info in (('STT_FUNC',4),('STT_OBJECT',8),None):
        n=mutex(); n.symbol_info['midas_mutex']=info; n.invoke('pthread_mutex_lock',a)
        assert 'address or definition' in n.failure and not n.midas_mutex_held
    n=mutex(); n.symbols['midas_mutex']=a+4; n.invoke('pthread_mutex_lock',a)
    assert 'address or definition' in n.failure
    n=mutex(); n.invoke('pthread_mutex_init',a)
    assert n.failure=='Unimplemented host import pthread_mutex_init'
else:
    raise AssertionError('Unknown test group')
print(json.dumps(dict(status='PASS',group=group,guest_executions=0,engine_constructions=0)))
`;

for (const [group, title] of [
  ['admission', 'allocator CLI and constructor require explicit exact16MiB for v4 and reject boolean/unknown controls'],
  ['legacy', 'default bump retains16-byte alignment, historical no-reuse free and unchanged heap evidence'],
  ['reuse', 'production libc callbacks preserve dirty malloc reuse, live view, distinct lifetimes and host receipts'],
  ['calloc', 'production calloc zeros only requested bytes and preserves original zero/overflow/max-size branches'],
  ['free_and_fragmentation', 'production frees preserve native no-op diagnostics and exhaustion/coalescing without cap expansion'],
  ['live_reads', 'production native and wall heap reads reject retired/interior/padding/stale extent observations'],
  ['jni_and_resources', 'JNI fixed64MiB stays separate from live arena and repeated resource calls are not cached or skipped'],
  ['diagnostics_and_pins', 'both final serializers retain bounded diagnostics once only in new profile and pin the allocator module'],
  ['static_mutex', 'production mutex imports admit only exact static normal uncontended ownership and reject unsupported operations'],
]) {
  test(title, () => {
    const result = spawnSync(process.execPath,
      [resolve(root, 'scripts/run-python.mjs'), '-B', '-I', '-c', program, root, group],
      { cwd: root, encoding: 'utf8', windowsHide: true, timeout: 30000, maxBuffer: 1024 * 1024 });
    assert.equal(result.status, 0, result.error?.message || result.stderr || result.stdout);
    assert.deepEqual(JSON.parse(result.stdout.trim()),
      { status: 'PASS', group, guest_executions: 0, engine_constructions: 0 });
  });
}
});

// --- tests/rop-audit-native-elf.test.js ---
await __suiteDescribe("rop-audit-native-elf", async () => {
const ROOT = join(dirname(fileURLToPath(__TESTS_URL)), '..');
const HELPER = 'tools/rop-audit/native_elf.py';
const P5 = '.analysis/rop5/native/assets/guest/libmyst.original.arm32';
const P6O = '.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32';
const P6T = '.analysis/rop6/native/assets/guest/libmyst2.theater.5579f076.arm32';
const P4 = '.analysis/rop4/native/libroomofprey1.arm32';

const probe = spawnSync(process.execPath, ['tools/rop-audit/run-native-elf.mjs', '--probe'], {
  cwd: ROOT, encoding: 'utf8', windowsHide: true,
});
const python = probe.status === 0 ? JSON.parse(probe.stdout).python : null;
const nativeOnly = { skip: python ? false : 'requires Python with Capstone; native audit preflight is still mandatory' };

function elf(bin, ...args) {
  return spawnSync(python, [HELPER, ...args], {
    cwd: ROOT,
    encoding: 'utf8',
    windowsHide: true,
    // V-tools2 xref RUNS its unresolved-site report in full: a pack-5 query
    // emits ~9k `#` lines, well past spawnSync's 1 MB default buffer.
    maxBuffer: 128 * 1024 * 1024,
    env: { ...process.env, NAT_BIN: join(ROOT, bin) },
  });
}

function ok(bin, ...args) {
  const r = elf(bin, ...args);
  assert.equal(r.status, 0, `${args.join(' ')}: ${r.stderr}`);
  return r.stdout;
}

test('xref finds the pack-5 LoadField caller hidden by the imm11-bit10 mask (the seven-round bug)', nativeOnly, () => {
  // FB-mapedge §0/§1: LoadState's tail b.w at 0x150d44 -> LoadField @0x14f110
  // is the ONLY caller; every prior THUMB scan (mask (w2&0xD400)==0xD400,
  // requiring BL + imm11 bit10) reported zero. Byte-pinned window:
  // 0x150d44 = fe f7 e4 b9 (w1=F7FE w2=B9E4: B.W, S=1, J1=1, J2=1, imm11=0x1E4).
  const out = ok(P5, 'xref', '0x14f110');
  assert.match(out, /^00150d44 {2}b\.w #0x14f110 <_ZN16cGameInGameState9LoadStateEa\+0x88>$/m);
  assert.match(out, /^# 1 xref\(s\) to 0x14f110 \(thumb\)$/m);
  // The old tool accepted an even vaddr; a Thumb function's symbol carries +1.
  const odd = ok(P5, 'xref', '0x14f111');
  assert.equal(odd, out);
  // LoadField's own tail exit b.w -> 0x14f094 (@0x14f15a) and its BL arm of
  // SetDefScriptOffset (@0x14f146 -> 0x14f0fa) are the other byte-pinned sites.
  assert.match(ok(P5, 'xref', '0x14f094'), /^0014f15a {2}b\.w #0x14f094 <_ZN16cGameInGameState9LoadFieldEv\+0x4a>$/m);
  assert.match(ok(P5, 'xref', '0x14f0fa'), /^0014f146 {2}bl #0x14f0fa <_ZN16cGameInGameState9LoadFieldEv\+0x36>$/m);
  // 16-bit B and B.cond also resolve now; the scan is THUMB-halfword granular.
  // V-tools2 adds TWO more edges the pre-V2 scanner was blind to, both real
  // bytes of LoadState's own switch on r1 (`cmp r1,#0xc` @0x150cc4): the
  // 32-bit conditional default `bhi.w #0x150dd6` @0x150cc6 (00 f2 86 80) and
  // case 6 of `tbh [pc,r1,lsl #1]` @0x150cca (df e8 11 f0) -> 0x150dd6
  // (table base 0x150cce, entry 6 = u16 0x84 at 0x150cda, 0x150cce + 2*0x84
  //  = 0x150dd6 exactly).
  const b16 = ok(P5, 'xref', '0x150dd6', 'thumb');
  assert.match(b16, /^00150d1e {2}b #0x150dd6/m);
  assert.match(b16, /^00150da6 {2}b #0x150dd6/m);
  assert.match(b16, /^00150cfa {2}bne #0x150dd6/m);
  assert.match(b16, /^00150cc6 {2}bhi\.w #0x150dd6/m);
  assert.match(b16, /^00150cca {2}tbh#6 #0x150dd6/m);
  assert.match(b16, /^# 5 xref\(s\) to 0x150dd6 \(thumb\)$/m);
});

test('xref keeps finding ARM b/bl encodings (pack-4 regression)', nativeOnly, () => {
  // getLinkedText @0x5dc44 in the ARM-mode pack-4 guest: 58 direct bl callers,
  // re-counted off the bytes this round; first/last site byte-pinned.
  const out = ok(P4, 'xref', '0x5dc44', 'arm');
  assert.match(out, /^0002f2f4 {2}bl #0x5dc44 <CharInfoMenu_Render\+0xb8>$/m);
  assert.match(out, /^0005bb54 {2}bl #0x5dc44 <QuitMenu_drawBg\+0x6c>$/m);
  assert.match(out, /^# 58 xref\(s\) to 0x5dc44 \(arm\)$/m);
  // Bare `xref` on the ARM-dominant binary must equal the ARM-mode scan
  // (auto mode, no THUMB pollution of ARM data words).
  assert.equal(ok(P4, 'xref', '0x5dc44'), out);
});

test('xref works on both pack-6 binaries and surfaces GameScript tail calls', nativeOnly, () => {
  // cGameScript renamed to GameScript between builds; in BOTH pack-6
  // binaries RunRunningGame reaches SetThreadFunc by one bl + two tail b.w:
  // orig @0x14ba9e/@0x14bb0c/@0x14bb18 -> 0x148b70, theater -> 0x199238.
  const o = ok(P6O, 'xref', '0x148b71');
  assert.match(o, /^0014ba9e {2}bl #0x148b70/m);
  assert.match(o, /^0014bb0c {2}b\.w #0x148b70/m);
  assert.match(o, /^# 3 xref\(s\) to 0x148b70 \(thumb\)$/m);
  const t = ok(P6T, 'xref', '0x199239');
  assert.match(t, /^0019c2c6 {2}bl #0x199238/m);
  assert.match(t, /^0019c334 {2}b\.w #0x199238/m);
  assert.match(t, /^# 3 xref\(s\) to 0x199238 \(thumb\)$/m);
});

test('dis decodes THUMB windows - B.W tail, IT block, BL, TBB - with bytes', nativeOnly, () => {
  // 0x150d44 window: pop.w / the hidden tail b.w #0x14f110 (fe f7 e4 b9).
  const tail = ok(P5, 'dis', '0x150d40', '6');
  assert.match(tail, /^00150d44 {2}fe f7 e4 b9 {1,4}b\.w {4,6}#0x14f110 <_ZN16cGameInGameState9LoadStateEa\+0x88>$/m);
  // LoadField prologue: `itt eq` @0x14f124 (04 bf) makes the compare-and-remap
  // idiom readable, then bl #0x14f0fa @0x14f146 and b.w #0x14f094 @0x14f15a.
  const field = ok(P5, 'dis', '0x14f110', '34');
  assert.match(field, /^0014f124 {2}04 bf {6,}itt {6,6}eq/m);
  assert.match(field, /^0014f146 {2}ff f7 d8 ff {1,4}bl {5,7}#0x14f0fa/m);
  assert.match(field, /^0014f15a {2}ff f7 9b bf {1,4}b\.w {4,6}#0x14f094/m);
  // TBB with its [pc, rN] operand (cGameManager::CreateEnvironment switch).
  const barrier = ok(P5, 'dis', '0x10a090', '3');
  assert.match(barrier, /^0010a094 {2}df e8 01 f0 {1,4}tbb {5,7}\[pc, r1\]/m);
  // Explicit mode override and ARM auto-detect (pack-4 is ARM-dominant).
  assert.match(ok(P5, 'dis', '0x14f111', '4', 'thumb'), /^0014f110 {2}37 b5 {6,}push/m);
  assert.match(ok(P4, 'dis', '0x5dc44', '5'), /^0005dc44 {2}1c 30 9f e5 {1,4}ldr {4,6}r3, \[pc, #0x1c\] <getLinkedText>$/m);
});

test('table reads a THUMB tbb jump table off real bytes', nativeOnly, () => {
  // cGameManager::CreateEnvironment: cmp r1,#0xb + bhi default 0x10a0ca,
  // tbb [pc,r1] @0x10a094, byte table at 0x10a098 (0a ... -> case 0 = 0x10a0ac).
  const out = ok(P5, 'table', '0x10a08c');
  assert.match(out, /^# cmp #11, tbb at 0x10a094, table base 0x10a098/m);
  assert.match(out, /^ {2}case 0 {3}target 0x10a0ac$/m);
  assert.match(out, /^ {2}case 1 {3}target 0x10a0ca$/m);
  assert.match(out, /^ {2}case 11 {2}target 0x10a0bc$/m);
  // ARM addls tables still refuse cleanly when no pair is present.
  assert.match(ok(P5, 'table', '0x14f110', 'arm'), /no `cmp #K` \+ `addls/m);
});

test('sym reads .dynsym (the only table) from all three guest binaries', nativeOnly, () => {
  const p5 = ok(P5, 'sym', 'SetThreadFunc');
  assert.match(p5, /^001108c9 size=12980 {2}_ZN11cGameScript13SetThreadFuncERP12tSCP_COMMAND$/m);
  assert.match(p5, /^# \d+ match\(es\) for 'SetThreadFunc' in 12795 symbol\(s\) read from section headers$/m);
  const po = ok(P6O, 'sym', 'SetThreadFunc');
  assert.match(po, /^00148b71 size=11984 {2}_ZN10GameScript13SetThreadFuncERP12tSCP_COMMAND$/m);
  assert.match(po, /^# 1 match\(es\) for 'SetThreadFunc' in 14819 symbol\(s\) read from section headers$/m);
  const pt = ok(P6T, 'sym', 'SetThreadFunc');
  assert.match(pt, /^00199239 size=12336 {2}_ZN10GameScript13SetThreadFuncERP12tSCP_COMMAND$/m);
  assert.match(pt, /^# 1 match\(es\) for 'SetThreadFunc' in 17260 symbol\(s\) read from section headers$/m);
  // A no-match names the table size instead of answering with silence.
  const miss = ok(P5, 'sym', 'NoSuchSym9Zzz');
  assert.match(miss, /^# 0 match\(es\) for 'NoSuchSym9Zzz' in 12795 symbol\(s\) read from section headers$/m);
});

test('PT_DYNAMIC fallback reads the same .dynsym the section headers do (real bytes, both pack-6 builds and pack 5)', nativeOnly, () => {
  const script = `
import os, sys, json
sys.path.insert(0, os.path.join('.', 'tools', 'rop-audit'))
import native_elf as ne
dyn = ne._dynamic_syms()
sec = {(nm, val): sz for nm, val, sz in ne._section_syms()}
print(json.dumps({
  'dyn': len(dyn),
  'sec': len(sec),
  'dynOnly': [nm for nm, val, sz in dyn if (nm, val) not in sec],
  'hasKnown': any(nm == os.environ['KNOWN_SYM'] and (val & 1) for nm, val, sz in dyn),
}))
`;
  for (const [bin, known] of [[P5, '_ZN11cGameScript13SetThreadFuncERP12tSCP_COMMAND'],
    [P6O, '_ZN10GameScript13SetThreadFuncERP12tSCP_COMMAND'],
    [P6T, '_ZN10GameScript13SetThreadFuncERP12tSCP_COMMAND']]) {
    const r = spawnSync(python, ['-c', script], {
      cwd: ROOT, encoding: 'utf8', windowsHide: true,
      env: { ...process.env, NAT_BIN: join(ROOT, bin), KNOWN_SYM: known },
    });
    assert.equal(r.status, 0, r.stderr);
    const got = JSON.parse(r.stdout.trim().split(/\r?\n/).pop());
    assert.ok(got.dyn > 10000, `${bin}: PT_DYNAMIC read only ${got.dyn} symbols`);
    assert.equal(got.dyn, got.sec, `${bin}: fallback and section reads disagree`);
    assert.deepEqual(got.dynOnly, [], `${bin}: fallback names absent from the section read`);
    assert.ok(got.hasKnown, `${bin}: PT_DYNAMIC fallback lost ${known}`);
  }
});

test('sym fails loudly when it cannot read a table - silence is not an answer', nativeOnly, () => {
  // A real shipped non-ELF asset (ftt container PNG): must exit nonzero and
  // say why, not print "no symbols".
  const r = elf('public/assets5/containers/image00.png', 'sym', '_ZN');
  assert.notEqual(r.status, 0);
  assert.match(r.stderr + r.stdout, /is not an ELF file/);
});

test('the wrapper resolves --bin against real guest binaries and keeps arm/thumb modes straight', nativeOnly, () => {
  const r = spawnSync(process.execPath,
    ['tools/rop-audit/run-native-elf.mjs', '--bin', P5, 'at', '0x14f110'],
    { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /_ZN16cGameInGameState9LoadFieldEv/);
});

test('xref carries TBB/TBH and delta-table edges — pack-6 game dispatch is no longer invisible', nativeOnly, () => {
  // Stage 1: `sub.w r3,r7,#0x3d / cmp r3,#0xbc / bhi.w -> 0x148e58 /
  // tbh [pc,r3,lsl#1] @0x148bc6` (bytes df e8 13 f0), halfword table base
  // @0x148bca, 189 slots for ops 61..249. op74 = case 74-61 = 13; the
  // shared fetch case @0x149168 is the cs column of eleven ops in
  // src/game/rop6/opcodes.js (61/68/74/101/120/121/151/152/200/231/237) —
  // every one is now an xref edge. Pre-V2 this query returned 0.
  const stage1 = ok(P6O, 'xref', '0x149168');
  assert.match(stage1, /^00148bc6 {2}tbh#0 #0x149168 <_ZN10GameScript13SetThreadFuncERP12tSCP_COMMAND\+0x56>$/m);
  assert.match(stage1, /^00148bc6 {2}tbh#13 #0x149168/m);
  assert.match(stage1, /^# 11 xref\(s\) to 0x149168 \(thumb\)$/m);
  assert.match(ok(P6O, 'xref', '0x14920c'), /^00148bc6 {2}tbh#186 #0x14920c/m); // op247 (247-61)
  // Stage 2: `cmp r3,#0xbb @0x148e66 / bhi.w -> 0x148ba8 / adr r1,#8 @0x148e6c
  // (base = (0x148e6c+4 & ~3) + 8 = 0x148e78) / ldr.w r2,[r1,r3,lsl#2] @0x148e6e
  // / add r1,r2 @0x148e72 / bx r1 @0x148e74` — signed u32 deltas, ops 62..249.
  // op64 = slot 2 -> 0x148e78 + s32@0x148e80 (0x1651) = 0x14a4c9 & ~1
  // = 0x14a4c8, exactly the g2 column of op64 in opcodes.js.
  const stage2 = ok(P6O, 'xref', '0x14a4c8');
  assert.match(stage2, /^00148e74 {2}bx\.lut#2 #0x14a4c8 <_ZN10GameScript13SetThreadFuncERP12tSCP_COMMAND\+0x304>$/m);
  assert.match(ok(P6O, 'xref', '0x14b748'), /^00148e74 {2}bx\.lut#83 #0x14b748/m); // op145 (145-62)
  // A resolved delta table must never show up as an unresolved site.
  assert.doesNotMatch(stage2, /# unres-indirect 00148e74 /);
  // Full-table sweep on the real bytes: stage-1 189/189 case targets in code,
  // stage-2 188/188 deltas resolving to code, op->case arithmetic exact.
  const script = `
import os, sys, json
sys.path.insert(0, os.path.join('.', 'tools', 'rop-audit'))
import native_elf as ne
s1 = ne._win(0x148bc6, 'thumb')
k1 = ne._cmp_bound(ne._hist(s1, 'thumb'), len(s1), 'r3')
base1 = 0x148bc6 + 4
ok1 = [ne._in_exec(base1 + 2 * ne._peek_u16(base1 + 2 * i)) for i in range(k1 + 1)]
s2 = ne._win(0x148e74, 'thumb')
k2 = ne._cmp_bound(ne._hist(s2, 'thumb'), len(s2) - 3, 'r3')
base2 = 0x148e78
ok2 = [ne._in_exec((base2 + ne._peek_s32(base2 + 4 * i)) & ~1) for i in range(k2 + 1)]
targets = {i: (base2 + ne._peek_s32(base2 + 4 * i)) & ~1 for i in range(k2 + 1)}
print(json.dumps({'k1': k1 + 1, 'all1': all(ok1), 'k2': k2 + 1, 'all2': all(ok2),
                  'op64': hex(targets[64 - 62]), 'op145': hex(targets[145 - 62]),
                  'op237': hex(targets[237 - 62])}))
`;
  const r = spawnSync(python, ['-c', script], {
    cwd: ROOT, encoding: 'utf8', windowsHide: true,
    env: { ...process.env, NAT_BIN: join(ROOT, P6O) },
  });
  assert.equal(r.status, 0, r.stderr);
  const sweep = JSON.parse(r.stdout.trim().split(/\r?\n/).pop());
  assert.equal(sweep.k1, 189, 'stage-1 tbh slot count');
  assert.equal(sweep.all1, true, 'stage-1 has a non-code case target');
  assert.equal(sweep.k2, 188, 'stage-2 delta slot count');
  assert.equal(sweep.all2, true, 'stage-2 has a non-code delta target');
  assert.equal(sweep.op64, '0x14a4c8');
  assert.equal(sweep.op145, '0x14b748');
  assert.equal(sweep.op237, '0x14a13c');
  // The theater binary carries its OWN re-derived dispatch table (renamed
  // build): tbh [pc,r3] @0x19928e bounded by cmp #0xbf (192 slots), case 0
  // = u16 0x2d7 at 0x199292 -> 0x199292 + 2*0x2d7 = 0x199840.
  const th = ok(P6T, 'xref', '0x199840');
  assert.match(th, /^0019928e {2}tbh#0 #0x199840/m);
  // CBZ (16-bit compare-and-branch) edges too: `cbz r0,#0x142fc6` @0x142fc0
  // (bytes 08 b1 inside cEnvironmentWorld::CreateStateInstance's switch).
  assert.match(ok(P6O, 'xref', '0x142fc6', 'thumb'), /^00142fc0 {2}cbz #0x142fc6/m);
});

test('xref names indirect sites it cannot follow instead of dropping them', nativeOnly, () => {
  // Every `blx rN` in these binaries is a virtual dispatch fed by a data
  // pointer (thousands of `ldr r3,[r0] / ldr r3,[r3,#slot] / blx r3` chains).
  // Pack 5's OnKeypress trampoline @0x1017c8: bytes 08 b5 / 03 68 / d3 f8 ac 31 /
  // 98 47 — `ldr r3,[r0]`, `ldr r3,[r3,#0x1ac]`, `blx r3`. The def chain is
  // followed exactly that deep and then the site is REPORTED by address with
  // the reason naming the data-dependent load — the old tool said nothing.
  const p5 = ok(P5, 'xref', '0x150dd6');
  assert.match(p5, /^# unres-indirect 001017c8 blx r3: ldr r3, \[r3, #0x1ac\]: base ldr r3, \[r0\]: base no def of r0 before 0x1017c2$/m);
  // Pack 6 main: same class of site is reported (cflSecureMem::cflSecureMem
  // @0x203d1c `ldr r3,[r3,#8]` after `ldr r3,[r0]` on the incoming r0, blx
  // r3 @0x203d1e) — the reason names both loads and the arg register.
  const p6 = ok(P6O, 'xref', '0x14a4c8');
  assert.match(p6, /^# unres-indirect 00203d1e blx r3: ldr r3, \[r3, #8\]: base ldr r3, \[r0\]: base no def of r0 before 0x203d14$/m);
  // The resolved-table bx must NOT appear as unresolved: the stage-2 site
  // 0x148e74 was seen, the table read, and only the queried slot is an edge.
  assert.doesNotMatch(p6, /^# unres-indirect 00148e74 /m);
  // bx lr sites are counted as returns (2472+ on pack 6 main), never edges.
  const met6 = p6.match(/^# scan met \d+ unresolved indirect call\/jump site\(s\), \d+ unreadable table\(s\), (\d+) bx-lr return\(s\)$/m);
  assert.ok(met6, 'footer present');
  assert.ok(Number(met6[1]) > 1000, 'bx-lr returns counted: %s', met6 && met6[1]);
  // A literal-pool value that decodes "successfully" but is DATA is refused,
  // not fabricated: theater 0x59774c `bx r1` — the bytes are the low half of
  // pool word 0x350047a4 (a4 47 35 00 @0x597748) and the "literal load"
  // before it reads pool word 0x3536e8. Even value + thumb bit absent = not
  // a thumb function -> reported unresolved with the value named.
  const th = ok(P6T, 'xref', '0x3536e8');
  assert.match(th, /^# unres-indirect 0059774c bx r1: resolves to 0x3536e8 .*even value in THUMB mode/m);
  // Same honesty for the NULL function-pointer slot: theater 0x1491dc
  // `blx r3` fed by a pool 0x0 -> reported as a NULL slot, not called.
  assert.match(th, /^# unres-indirect 001491dc blx r3: resolves to 0x0 \(literal 0x0 @0x1491e4\): NULL pointer slot/m);
});

test('got follows THUMB ldr/add/ldr GOT chains on pack 6 and still handles ARM (pack 4)', nativeOnly, () => {
  // GameScript::GetScriptValue<char> @0x1486d4: `ldr r4,[pc,#0xa8]` (literal
  // @0x148784 = 0x7f4a18) / `add r4, pc` @0x1486e0 -> slot 0x93d0fc (inside
  // .got [0x93c7cc,0x93fff0)) / `ldr r4,[r4]` @0x1486e2. On-disk value
  // 0x93c280 with an .rel.dyn entry -> _ZTIa (typeinfo for char): the
  // "runtime-patched strategy pointer" the port's refusals cited is now a
  // readable static chain.
  const g1 = ok(P6O, 'got', '0x1486e0');
  assert.match(g1, /slot 0x93d0fc \(literal 0x7f4a18 @0x148784\)/);
  assert.match(g1, /via consumer `r4, \[r4\]` @0x1486e2/);
  assert.match(g1, /entry 0x93d0fc -> value 0x93c280/);
  assert.match(g1, /\.rel\.dyn @0x93d0fc: R_ARM type 23/);
  assert.match(g1, /_ZTIa/);
  // The int lane: `ldr r1,[pc,#0x78]` @0x148712 (literal @0x14878c =
  // 0x7f49ea) / `add r1, pc` @0x148716 -> slot 0x93d104 -> 0x93c230 = _ZTIs.
  const g2 = ok(P6O, 'got', '0x148716');
  assert.match(g2, /slot 0x93d104 .* entry 0x93d104 -> value 0x93c230/s);
  assert.match(g2, /_ZTIs/);
  // Explicit thumb mode must agree with the auto-detected one.
  assert.equal(ok(P6O, 'got', '0x148716', 'thumb'), g2);
  // ARM contract unchanged — the docstring's own pack-4 example still
  // resolves through add rX,pc,rY + traced literal + slot literal.
  const g4 = ok(P4, 'got', '0x4f3dc', '0x4f544');
  assert.match(g4, /^GOT base 0x766b0 \(literal 0x272cc at 0x4f540\); slot 0x5f8 -> entry 0x76ca8 -> value 0x8fe5c$/m);
  assert.match(g4, /_cEvtZone/);
  // Fail-closed: a non-add address must raise, not guess.
  const bad = elf(P6O, 'got', '0x1486da');
  assert.notEqual(bad.status, 0);
});
});
