// Consolidated unit suite (14 source files): tests/unit/audit/audit-native-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { withTempDir } from '../../../scripts/lib/node-resources.mjs';
import { generateWorkflow } from '../../../tools/rop-audit/generate-workflow.mjs';
import { auditPackConfig } from '../../../tools/rop-audit/pack-config.mjs';
import { recoverResult } from '../../../tools/rop-audit/recover-workflow-result.mjs';
import { readEndingPlans, replayEnding } from '../../../tools/rop-audit/rop1-all-endings-review.mjs';
import { alphaCases, alphaCommands, nativeAlpha565, rgb565 } from '../../../tools/rop-audit/rop1-alpha-cpu-audit.mjs';
import { readAssetVfs } from '../../../tools/rop-audit/rop1-assets-fast-audit.mjs';
import { compareBytes, parseLinkedBank, parseNameCatalog } from '../../../tools/rop-audit/rop1-byte-corpus-fast-audit.mjs';
import { compareCatalogLanes, compareNativeCatalog, nativeCatalogCommands, replayCatalogLane } from '../../../tools/rop-audit/rop1-catalog-context-review.mjs';
import { checkpointMemory } from '../../../tools/rop-audit/rop1-checkpoint-fast-audit.mjs';
import { freshModelSites, unionModelSites, validateNativePredicates } from '../../../tools/rop-audit/rop1-coverage-evidence.mjs';
import { runCpuJob } from '../../../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { applyEarnedAction, choiceStateKey, earnedActions, earnedStateKey, probeEarnedAction } from '../../../tools/rop-audit/rop1-earned-actions-review.mjs';
import { applyBoundaryAction, boundaryActions, reviewContinuations, stepContinuation } from '../../../tools/rop-audit/rop1-earned-continuations-review.mjs';
import { compareEmptyNoevents, emptyNoeventCommands, emptyNoeventContract, isolationFixture, legacyGenericCollisionModel, selectEmptyNoevents, TARGET_KEYS, ZONE_EVENT } from '../../../tools/rop-audit/rop1-empty-noevent-review.mjs';
import { loadMiniExitModules } from '../../../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { COLLISION_CALLS, collisionCases } from '../../../tools/rop-audit/rop1-object-collision-cpu-audit.mjs';
import { readPack1ApkMember } from '../../../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { adaptPack1LegacyArtifact, inspectAuditArtifact, PACK1_AUDITS, runAuditPool, runRecheckBatch } from '../../../tools/rop-audit/rop1-recheck-batch.mjs';
import { parseTapCounts, passedFile, validateTestList } from '../../../tools/rop-audit/rop1-regression-pool.mjs';
import { catalogCharacterData } from '../../../tools/rop-audit/rop1-room-effects-fast-audit.mjs';
import { forkSession } from '../../../tools/rop-audit/rop1-route-branches-review.mjs';
import { entryCommands, ROOM_BOOT } from '../../../tools/rop-audit/rop1-scene-cpu-audit.mjs';
import { applyStoryAction, drainStory } from '../../../tools/rop-audit/rop1-story-route-review.mjs';
import { readMapStrings, textCommands } from '../../../tools/rop-audit/rop1-text-cpu-audit.mjs';
import { uiCommands } from '../../../tools/rop-audit/rop1-ui-cpu-audit.mjs';
import { readVmCorpus } from '../../../tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs';
import { auditWorkflowResult, ROP1_DIMENSIONS, unwrapWorkflowPayload } from '../../../tools/rop-audit/verify-result.mjs';
import { FIRST_CHAPTER_ROUTE } from '../../headless/first-chapter-data.mjs';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test, { before } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop-audit-native-full-route.test.js ---
await __suiteDescribe("rop-audit-native-full-route", async () => {
const root = resolve(__TESTS_DIR, '..');
const file = resolve(root, 'tools/rop-audit/rop1_native_full_route_cpu.py');

// Production runner imported with fake metadata/memory modules. No Unicorn import,
// no engine construction or guest execution. Original watch/commands AST is used.
const program = String.raw`
import ast, contextlib, copy, hashlib, importlib.util, io, json, pathlib, struct, sys, tempfile, time, types
root = pathlib.Path(sys.argv[1]); group = sys.argv[2]
tools = root / 'tools' / 'rop-audit'; sys.path.insert(0, str(tools))
import rop1_apk_v4_allocator as allocator
source = (tools / 'rop1_native_cpu.py').read_text(encoding='utf8')
tree = ast.parse(source)
original = next(n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == 'NativePack1')
methods = {n.name:n for n in original.body if isinstance(n, ast.FunctionDef)}
cpu = types.ModuleType('rop1_native_cpu')
cpu.apk_v4_allocator, cpu.BASE = allocator, 0x10000000
cpu.UC_HOOK_CODE, cpu.UC_ARM_REG_LR = 1, 5
class Memory:
    def __init__(self): self.hooks, self.stops = [], 0
    def hook_add(self, kind, hook, **bounds):
        self.hooks.append((hook,bounds)); return len(self.hooks)
    def ctl_remove_cache(self, *args): pass
    def reg_read(self, register): return cpu.BASE + 0x1234
    def emu_stop(self): self.stops += 1
    def emu_start(self, *args, **kwargs): raise AssertionError('Forbidden guest execution')
    def mem_read(self, address, count): return b'\0' * count
class NativeBase:
    def __init__(self, root, **kwargs):
        assert kwargs['allocator_profile'] == 'apk-v4-first-fit-8'
        assert kwargs['heap_limit_bytes'] == 0x1000000
        self.allocator = allocator.ApkV4FirstFitAllocator(0x30000000)
        self.allocations = self.allocator.requested_sizes
        self.cpu, self.observed_calls, self.hooks, self.calls = Memory(), [], [], []
        self.symbols = {'MiniGame_Finalize':0x10000100, 'MiniGame_ExitMiniGame':0x10000200}
        self.clock_ms, self.failure = 100000, None
        self.host_count, self.host_counts, self.host_call_limit = 0, {}, kwargs['host_call_limit']
        self.allocate(4, owner='host:stack-guard')
    def allocate(self, size, *, owner): return self.allocator.allocate(size, owner=owner)
    def heap_evidence(self): return self.allocator.heap_evidence()
    def require_function(self, name):
        if name not in self.symbols: raise ValueError('Unknown symbol')
    def args(self, count=4): return [0]*count
    def resolve_argument(self, value): return value
    def call(self, name, *args, **limits):
        self.calls.append({'name':name,'args':list(args)}); return 0
cpu.NativePack1 = NativeBase
for name in ('commands','watch'):
    exec(compile(ast.Module(body=[methods[name]],type_ignores=[]), str(tools/'rop1_native_cpu.py'), 'exec'), vars(cpu))
    setattr(NativeBase,name,getattr(cpu,name))
class CycleBase:
    def heap_prefix(self, name, count):
        pointer = self.u32(name)
        if not pointer: return None
        size = self.native.allocations.get(pointer)
        if size is None or size < count: raise ValueError('Unreviewed mini allocation')
        return {'pointer':pointer,'allocation_size':size,'hex':'00'*count}
cycle = types.ModuleType('rop1_native_cycle_cpu'); cycle.CycleDriver = CycleBase
cycle.BASE, cycle.ENDING_WATCHES, cycle.sha = cpu.BASE, (), lambda b: hashlib.sha256(b).hexdigest()
cycle.validate_ops = lambda *args: None
story = types.ModuleType('rop1_native_story_cpu'); story.validate_job = lambda job: None
wall = types.ModuleType('rop1_native_wall_story_cpu'); wall.validate_job = lambda job: None
timer = types.ModuleType('rop1_process_timer')
timer.create_process_timer = lambda: (_ for _ in ()).throw(AssertionError('Forbidden OS timer'))
timer.validate_closed_receipt = lambda receipt: None
for module in (cpu,cycle,story,wall,timer): sys.modules[module.__name__] = module
spec = importlib.util.spec_from_file_location('fixed_full_route',tools/'rop1_native_full_route_cpu.py')
module = importlib.util.module_from_spec(spec); sys.modules[spec.name] = module; spec.loader.exec_module(module)
def rejects(fn, kind=ValueError):
    try: fn()
    except kind: return
    raise AssertionError('Negative control accepted')
checks = []
if group == 'migration':
    tree = ast.parse((tools/'rop1_native_full_route_cpu.py').read_text(encoding='utf8'))
    actual = {n.name:n for n in tree.body if isinstance(n,ast.ClassDef)}
    folder = module.DEFAULT_INPUT.parents[2]
    names = [('NextCycleDriver','first-ending-next-cycle-cpu-2026-09-28-v1.py',set()),
             ('ChoiceDriver','choice-earned-cpu-2026-09-28-v3.py',{'drain_to','run_suffix'}),
             ('Id6Driver','mini-id6-earned-cpu-2026-09-28-v2.py',{'finish_id6'})]
    for name,filename,skip in names:
        path = folder/filename
        assert path.exists(), 'Required migration fixture missing: '+str(path)
        raw = path.read_bytes(); pin = next(p for p in module.MIGRATED_SOURCE_PINS if p['file']==filename)
        assert hashlib.sha256(raw).hexdigest()==pin['sha256']
        old = next(n for n in ast.parse(raw).body if isinstance(n,ast.ClassDef) and n.name==name)
        newmethods = {n.name:n for n in actual[name].body if isinstance(n,ast.FunctionDef)}
        for node in old.body:
            if isinstance(node,ast.FunctionDef) and node.name not in skip:
                assert ast.dump(node,include_attributes=False)==ast.dump(newmethods[node.name],include_attributes=False),name+'.'+node.name
                checks.append(name+'.'+node.name)
    raw = (tools/'rop1_native_cycle_cpu.py').read_bytes()
    old = next(n for n in ast.parse(raw).body if isinstance(n,ast.ClassDef) and n.name=='CycleDriver')
    old = copy.deepcopy(next(n for n in old.body if isinstance(n,ast.FunctionDef) and n.name=='run_cycle'))
    assert old.body[0].value.func.id=='validate_job'; old.body[0].value.func.id='validate_profile_cycle'
    new = next(n for n in actual['ProfileCycleDriver'].body if isinstance(n,ast.FunctionDef))
    assert ast.dump(old,include_attributes=False)==ast.dump(new,include_attributes=False)
    # Original192MiB bump admission and no-key final guard remain strict.
    assert '!= 0xc000000' in raw.decode()
    checks.append('profile-cycle-only-admission-changed')
elif group == 'input':
    job,pin = module.load_input(module.DEFAULT_INPUT)
    assert len(job['suffix'])==168 and job['prefix']['heap_limit_bytes']==0x1000000
    assert job['wrong_keys']==[53,53,53] and len(job['solution_keys'])==15
    assert job['prefix']['wall']['prefix']['start_map']==105
    for cap in (0xc000000,0x4000000,True):
        bad=copy.deepcopy(job['prefix']); bad['heap_limit_bytes']=cap
        rejects(lambda:module.validate_profile_cycle(bad))
    assert module.LIMITS['native_call_timeout_ms']==30000 and module.STOP['wall_seconds']==5400
    assert 'free_heap_bytes' not in module.STOP
    checks=['pinned168-plus-ID6-input','strict16MiB-not-bump-gate','no-softstop-from192MiB']
elif group == 'watch':
    native=module.FullRouteNative(root)
    native.watch('MiniGame_Finalize'); native.watch('MiniGame_Finalize')
    assert len(native.cpu.hooks)==1 and len(native.watch_requests)==2
    assert native.watch_requests[1]['reused_existing_registration'] is True
    hook=native.cpu.hooks[0][0]
    hook(native.cpu,native.symbols['MiniGame_Finalize'],4,None)
    hook(native.cpu,native.symbols['MiniGame_Finalize'],4,None)
    assert len(native.observed_calls)==2 # Real repeated entries are NEVER deduplicated.
    native.symbols['alias']=native.symbols['MiniGame_Finalize']
    rejects(lambda:native.watch('alias'))
    rejects(lambda:native.watch('MiniGame_Finalize',callback=lambda:None))
    rejects(lambda:native.watch('MiniGame_Finalize',argument_count=8))
    rejects(lambda:native.commands([{'write':{'hex':'00'}}],[],{'count':0,'timeout_ms':30000}))
    rejects(lambda:native.commands([],[],{'count':1,'timeout_ms':30000}))
    assert module.COMMAND_PROOF['new_literals']==[200000,250000]
    checks=['one-hook-two-requests-two-real-entries','alias-conflict','callback-conflict','argument-conflict','no-write','same-call-budget']
elif group == 'lifetime':
    native=module.FullRouteNative(root)
    assert native.allocator_events[0][7]=='host:stack-guard' # Constructor prefix included.
    def generation():
        out={}
        for name,size in [('info',24),('data',8)]:
            p=native.allocate(size,owner='test:'+name); a=native.allocator.live_allocation(p)
            out[name]={'pointer':p,'allocation_size':a.requested_size,'extent':a.extent,'lifetime_id':a.lifetime_id}
        return out
    first=generation()
    for value in first.values():native.allocator.deallocate(value['pointer'])
    second=generation()
    proofs=module.verify_retired_generation(first,second,native.allocator_events)
    assert all(p['same_raw_address'] for p in proofs)
    rejects(lambda:module.verify_retired_generation(first,first,native.allocator_events))
    missing=[r for r in native.allocator_events if r[2]!='free']
    rejects(lambda:module.verify_retired_generation(first,second,missing))
    proof=module.allocator_stream_proof(native)
    assert proof['events']==native.heap_evidence()['event_count']
    with tempfile.TemporaryDirectory(prefix='rop1-full-route-control-') as folder:
        path=pathlib.Path(folder)/'lifetimes.jsonl'
        receipt=module.write_allocator_stream(path,native); raw=path.read_bytes()
        assert raw.endswith(b'\n') and all(len(json.loads(line))==11 for line in raw.splitlines())
        assert hashlib.sha256(raw).hexdigest()==proof['sha256']==receipt['sha256']
        rejects(lambda:module.write_allocator_stream(path,native))
    native.allocator_events.pop()
    rejects(lambda:module.allocator_stream_proof(native))
    checks=['constructor-event-recorded','reused-address-new-lifetime','old-free-before-new-allocate','missing-free-rejected','canonical11field-JSONL','missing-stream-event-rejected']
elif group == 'observers':
    native=module.FullRouteNative(root)
    driver=object.__new__(module.FullRouteDriver); driver.native=native
    p=native.allocate(24,owner='test:live'); driver.u32=lambda name:p
    view=driver.heap_prefix('test',13)
    assert view['lifetime_id']==native.allocator.live_allocation(p).lifetime_id
    native.allocator.deallocate(p); rejects(lambda:driver.heap_prefix('test',13))
    driver.u32=lambda name:0
    driver.state=lambda:{'process':'LoadFrame_Process','render':'LoadFrame_Render','key':'MainFrame_NullKey'}
    values={'_loadWhat':8,'_loadStep':0,'_nextFrame':4}
    driver.data=lambda name,size: b'\x06' if name=='_iCurMiniIdx' else struct.pack('<i',values[name])
    value=driver.mini_value(); assert value['id']==6 and value['info'] is None and value['data'] is None
    assert value['lifecycle']=='pending-load-not-initialized'
    # Execute the exact final production guard AST; owner, bits and clear each fail closed.
    tree=ast.parse((tools/'rop1_native_full_route_cpu.py').read_text())
    cls=next(n for n in tree.body if isinstance(n,ast.ClassDef) and n.name=='FullRouteDriver')
    method=next(n for n in cls.body if isinstance(n,ast.FunctionDef) and n.name=='finish_id6')
    guard=ast.Module(body=[method.body[-1]],type_ignores=[])
    state=types.SimpleNamespace(is_idle=lambda s:True,state=lambda:{},bits=lambda:[1,1,1,1],data=lambda *args:b'\1')
    namespace={'self':state,'require':module.require}
    run=lambda:exec(compile(guard,'<actual-final-production-guard>','exec'),namespace)
    run(); state.bits=lambda:[0,1,1,1]; rejects(run)
    state.bits=lambda:[1,1,1,1]; state.data=lambda *args:b'\0'; rejects(run)
    state.data=lambda *args:b'\1'; state.is_idle=lambda s:False; rejects(run)
    checks=['live-pointer-lifetime','freed-pointer-rejected','pending-loader8-does-not-invent-allocation','final-no-key-bits-clear-owner-negatives']
elif group == 'safety':
    tree=ast.parse((tools/'rop1_native_full_route_cpu.py').read_text())
    forbidden={'mem_write','reg_write','context_save','context_restore','emu_start'}
    assert not [n for n in ast.walk(tree) if isinstance(n,ast.Call) and isinstance(n.func,ast.Attribute) and n.func.attr in forbidden]
    assert not [n for n in ast.walk(tree) if isinstance(n,ast.Import) and any('scratch' in v.name for v in n.names)]
    assert module.LIMITS['allocator_events']==300000 and module.LIMITS['native_calls']==200000
    native=module.FullRouteNative(root); driver=object.__new__(module.FullRouteDriver)
    driver.native=native; driver.started=time.perf_counter()-5401; driver.observations=[]; driver.instructions=[]
    driver.choice_samples=[]; driver.framebuffers={}; driver.phase='fake'; driver.frame=0
    driver.last_progress_call=0; driver.budget_receipts=[]
    with contextlib.redirect_stdout(io.StringIO()): rejects(lambda:driver.budget('fake'))
    assert driver.budget_receipts[0]['stop_reasons']==['wall_seconds']
    checks=['no-memory-injection-or-guest-run','no-scratch-code-import','original-budgets','wall-deadline-fails-closed']
else: raise AssertionError('Unknown test group')
print(json.dumps({'status':'PURE_CONTROLS_PASS','group':group,'checks':checks,'guest_runs':0}))
`;

for (const group of ['migration', 'input', 'watch', 'lifetime', 'observers', 'safety']) {
  test(`fixed full-route ${group}: production code with no guest execution`, () => {
    const result = spawnSync('python', ['-c', program, root, group], { encoding: 'utf8', windowsHide: true });
    assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
    const receipt = JSON.parse(result.stdout.trim());
    assert.equal(receipt.status, 'PURE_CONTROLS_PASS');
    assert.equal(receipt.guest_runs, 0);
    assert.ok(receipt.checks.length > 0);
  });
}

test('full-route CLI modes are mutually exclusive and execution remains explicit', () => {
  const text = readFileSync(file, 'utf8');
  assert.match(text, /add_mutually_exclusive_group\(required=True\)/);
  assert.match(text, /if args\.check_only:/);
  assert.match(text, /return execute\(plan, raw_job, args\.job, args\.output_dir\)/);
  assert.match(text, /historical_failure_reclassified.*False/);
});
});

// --- tests/rop-audit-native-reader.test.js ---
await __suiteDescribe("rop-audit-native-reader", async () => {
const ROOT = join(dirname(fileURLToPath(__TESTS_URL)), '..');
const probe = spawnSync(process.execPath, ['tools/rop-audit/run-native-elf.mjs', '--probe'], {
  cwd: ROOT, encoding: 'utf8', windowsHide: true,
});
const python = probe.status === 0 ? JSON.parse(probe.stdout).python : null;
const nativeOnly = { skip: python ? false : 'requires Python with Capstone; native audit preflight is still mandatory' };

function fixture(t, edits = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'rop-native-got-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bytes = Buffer.alloc(0x400);
  bytes.set([0x7f, 0x45, 0x4c, 0x46, 1, 1, 1]);
  bytes.writeUInt16LE(3, 0x10); // ELF shared object
  bytes.writeUInt16LE(40, 0x12); // ARM
  bytes.writeUInt32LE(1, 0x14);
  bytes.writeUInt32LE(0x34, 0x1c);
  bytes.writeUInt16LE(0x34, 0x28);
  bytes.writeUInt16LE(32, 0x2a);
  bytes.writeUInt16LE(1, 0x2c);
  bytes.writeUInt16LE(40, 0x2e);
  [1, 0x100, 0x1000, 0x1000, 0x300, 0x300, 7, 4].forEach((word, i) => {
    bytes.writeUInt32LE(word, 0x34 + i * 4);
  });
  const words = {
    0x1034: 0xe59f4044, // ldr r4,[pc,#0x44] -> literal 0x1080
    0x1038: 0xe59f6044, // ldr r6,[pc,#0x44] -> slot 0x1084 (NOT the base)
    0x103c: 0xe1a00000, // nop
    0x1040: 0xe08f4004, // add r4,pc,r4
    0x1080: 0xb8,       // 0x1040+8+0xb8 = GOT base 0x1100
    0x1084: 0x20,
    0x1120: 0x1180,
    ...edits,
  };
  for (const [va, word] of Object.entries(words)) bytes.writeUInt32LE(word, Number(va) - 0x1000 + 0x100);
  const binary = join(dir, 'fixture.arm32');
  writeFileSync(binary, bytes);
  return binary;
}

function runGot(binary, address = '0x1040') {
  return spawnSync(python, ['tools/rop-audit/native_elf.py', 'got', address, '0x1084'], {
    cwd: ROOT, env: { ...process.env, NAT_BIN: binary }, encoding: 'utf8', windowsHide: true,
  });
}

test('GOT reader selects the literal for the ADD source register, not the neighbouring slot load', nativeOnly, (t) => {
  assert.ok(python, `native reader requires Python with Capstone: ${probe.stderr}`);
  const result = runGot(fixture(t));
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /GOT base 0x1100 \(literal 0xb8 at 0x1080\); slot 0x20 -> entry 0x1120 -> value 0x1180/);
});

test('GOT reader handles negative PC-relative literal offsets', nativeOnly, (t) => {
  assert.ok(python, probe.stderr);
  const result = runGot(fixture(t, { 0x1034: 0xe51f403c, 0x1000: 0xb8 }));
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /GOT base 0x1100 \(literal 0xb8 at 0x1000\)/);
});

for (const [name, edits, reason] of [
  ['register clobber', { 0x103c: 0xe3a04001 }, /non-literal\/clobbered definition/],
  ['conditional definition', { 0x1034: 0x159f4044 }, /non-literal\/clobbered definition/],
  ['intervening branch', { 0x103c: 0xea000000 }, /across control flow/],
  ['wrong ADD site', { 0x1040: 0xe3a04001 }, /expected unconditional unshifted/],
]) {
  test(`GOT reader rejects ${name} instead of returning a plausible address`, nativeOnly, (t) => {
    assert.ok(python, probe.stderr);
    const result = runGot(fixture(t, edits));
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, reason);
    assert.doesNotMatch(result.stdout, /GOT base/);
  });
}
});

// --- tests/rop-audit-pack1-recheck-batch.test.js ---
await __suiteDescribe("rop-audit-pack1-recheck-batch", async () => {
const fp = 'a'.repeat(64), fixture = () => ({ pack: 1, status: 'DIFFERENCES_FOUND', source_before: { fingerprint: fp }, source_after: { fingerprint: fp }, tools_unchanged: true });
test('Pack1 recheck contains26 distinct present local tools including the byte corpus audit', () => {
  assert.equal(PACK1_AUDITS.length, 26); assert.equal(new Set(PACK1_AUDITS).size, 26);
  assert.ok(PACK1_AUDITS.includes('byte-corpus'));
  for (const name of PACK1_AUDITS) { assert.match(name, /^[a-z-]+$/); assert.ok(existsSync(new URL(`../tools/rop-audit/rop1-${name}-fast-audit.mjs`, __TESTS_URL))); }
});
test('bounded pool runs at most three jobs concurrently and preserves plan order', async () => {
  let active = 0, max = 0;
  const r = await runAuditPool([1, 2, 3, 4, 5, 6], 3, async n => { active++; max = Math.max(max, active); await new Promise(resolve => setImmediate(resolve)); active--; return n * 2; });
  assert.equal(max, 3); assert.equal(active, 0); assert.deepEqual(r.map(x => x.value), [2, 4, 6, 8, 10, 12]);
});
test('one failure cannot discard other jobs or leave the pool unsettled', async () => {
  const r = await runAuditPool([1, 2, 3], 2, async n => { if (n === 2) throw new Error('expected'); return n; });
  assert.equal(r[0].value, 1); assert.match(r[1].error, /expected/); assert.equal(r[2].value, 3);
});
test('pool rejects duplicate jobs and invalid concurrency', async () => {
  for (const n of [0, 5, 1.5, NaN]) await assert.rejects(runAuditPool([1], n, async () => 1));
  await assert.rejects(runAuditPool([1, 1], 2, async () => 1));
});
test('exit1 differences are retained as sealed scoped evidence', () => {
  const r = inspectAuditArtifact(fixture(), 1, fp); assert.equal(r.status, 'DIFFERENCES_FOUND'); assert.equal(r.accepted_scoped_result, true);
});
test('zero exit is not enough to accept differences or a false pass', () => {
  assert.equal(inspectAuditArtifact(fixture(), 0, fp).accepted_scoped_result, false);
  const r = fixture(); r.status = 'CHECKED_DOMAINS_MATCH'; assert.equal(inspectAuditArtifact(r, 0, fp).accepted_scoped_result, true);
  assert.equal(inspectAuditArtifact(r, 1, fp).accepted_scoped_result, false);
});
test('missing/changed fingerprints, wrong packs and changed tools fail closed', () => {
  const a = fixture(); a.source_after.fingerprint = 'b'.repeat(64); assert.equal(inspectAuditArtifact(a, 1, fp).accepted_scoped_result, false);
  assert.equal(inspectAuditArtifact(fixture(), 1, 'b'.repeat(64)).accepted_scoped_result, false);
  const b = fixture(); delete b.source_before; assert.throws(() => inspectAuditArtifact(b, 1, fp));
  const c = fixture(); c.pack = 2; assert.throws(() => inspectAuditArtifact(c, 1, fp));
  const d = fixture(); d.tools_unchanged = false; assert.equal(inspectAuditArtifact(d, 1, fp).accepted_scoped_result, false);
});
test('unknown statuses and review-required records are not promoted', () => {
  for (const status of ['PASS', 'REVIEW_REQUIRED', 'INCOMPLETE']) {
    const a = fixture(); a.status = status; assert.equal(inspectAuditArtifact(a, 0, fp).accepted_scoped_result, false);
  }
});
test('existing output directory is rejected without launching a child', async () => {
  await assert.rejects(runRecheckBatch(process.cwd(), process.cwd(), 3), /existing batch/);
});
test('legacy minigame pack omission is adapted only with its exact kind and original SHA', () => {
  const legacy = { ...fixture(), pack: undefined, audit_kind: 'rop1-minigame-native-derived-finite-domains', native_sha256: 'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930' };
  const adapted = adaptPack1LegacyArtifact('minigame', legacy); assert.equal(adapted.legacy, true); assert.equal(adapted.result.pack, 1);
  assert.equal(legacy.pack, undefined, 'Original historical artifact remains unchanged');
  for (const [name, r] of [['other', legacy], ['minigame', { ...legacy, native_sha256: 'b'.repeat(64) }], ['minigame', { ...legacy, pack: 2 }]])
    assert.equal(adaptPack1LegacyArtifact(name, r).legacy, false);
});
});

// --- tests/rop-audit-packs.test.js ---
await __suiteDescribe("rop-audit-packs", async () => {
const HASH = 'd'.repeat(64);
const wrap = (source) => new Function(`return async function({agent, parallel, log}) {\n${source.replace(/^export const meta =/m, 'const meta =')}\n}`)();

test('pack scopes preserve pack 1 and add the distinct pack-4 battle/QTE owner', () => {
  assert.deepEqual(auditPackConfig(1).dimensions.map((d) => d.key), ROP1_DIMENSIONS);
  assert.equal(auditPackConfig(2).dimensions.length, 21);
  assert.equal(auditPackConfig(3).dimensions.length, 21);
  assert.equal(auditPackConfig(4).dimensions.length, 22);
  assert.equal(auditPackConfig(3).binary, '.analysis/rop3/native/guest3.arm32');
  assert.throws(() => auditPackConfig(0), /pack must/);
  assert.throws(() => generateWorkflow(1), /dedicated pack-1/);
  assert.throws(() => generateWorkflow(2, { workers: 5 }), /workers/);
});

for (const pack of [2, 3, 4]) {
  test(`pack ${pack} uses its own native/record/guard paths and passes the same result gate`, async () => {
    const source = generateWorkflow(pack, { workers: 2 });
    assert.doesNotMatch(source, /[\u0000-\u0008\u000b-\u001f\u007f]/);
    assert.doesNotMatch(source, /\.analysis\/rop1/);
    assert.ok(source.includes(auditPackConfig(pack).binary));
    assert.match(source, new RegExp(`source-fingerprint.mjs --pack ${pack}`));
    assert.ok(source.includes('table <cmp-instruction-VA-before-addls>'));
    assert.ok(!source.includes('table <addls-instruction-VA>'));
    const result = await wrap(source)({
      log() {},
      parallel: (tasks) => Promise.all(tasks.map((task) => task())),
      async agent(prompt, options) {
        if (options.label.startsWith('snapshot:')) return { fingerprint: HASH };
        assert.ok(prompt.includes(`.analysis/rop${pack}`));
        assert.ok(prompt.includes('ORIGINAL'));
        return { findings: [], coverage: { checked: ['unit fixture only'], not_checked: [] } };
      },
    });
    assert.equal(result.pack, pack);
    assert.equal(result.status, 'COMPLETE');
    const keys = auditPackConfig(pack).dimensions.map((d) => d.key);
    assert.equal(auditWorkflowResult(result, keys, { expectedPack: pack, currentSourceFingerprint: HASH }).status, 'COMPLETE');
    const wrongPack = auditWorkflowResult(result, keys, { expectedPack: 1 });
    assert.equal(wrongPack.status, 'INCOMPLETE');
    assert.match(wrongPack.errors[0], /pack mismatch/);
    assert.equal(auditWorkflowResult({ ...result, pack: undefined }, keys, { expectedPack: pack }).status, 'INCOMPLETE');
  });
}

test('rolling lanes start item 5 while item 1 is still pending, with at most four active agents', async () => {
  const source = readFileSync(new URL('../tools/rop-audit/rop1-full-audit.workflow.js', __TESTS_URL), 'utf8');
  let active = 0;
  let peak = 0;
  let firstPending = false;
  let fifthStartedBeforeFirstFinished = false;
  let finderStarts = 0;
  let releaseFirst;
  const gate = new Promise((resolve) => { releaseFirst = resolve; });
  // A timer only prevents the old wave-barrier implementation from hanging the
  // test. The assertion observes ordering, not an elapsed-time threshold.
  const rescue = setTimeout(releaseFirst, 1000);
  let result;
  try {
    result = await wrap(source)({
      log() {},
      parallel: (tasks) => Promise.all(tasks.map((task) => task())),
      async agent(_prompt, options) {
        if (options.label.startsWith('snapshot:')) return { fingerprint: HASH };
        active += 1;
        peak = Math.max(peak, active);
        const ordinal = ++finderStarts;
        if (ordinal === 1) {
          firstPending = true;
          await gate;
          firstPending = false;
        }
        if (ordinal === 5) {
          fifthStartedBeforeFirstFinished = firstPending;
          releaseFirst();
        }
        await Promise.resolve();
        active -= 1;
        return { findings: [], coverage: { checked: ['queue fixture only'], not_checked: [] } };
      },
    });
  } finally {
    clearTimeout(rescue);
    releaseFirst();
  }
  assert.equal(fifthStartedBeforeFirstFinished, true);
  assert.ok(peak <= 4, `peak ${peak}`);
  assert.equal(finderStarts, ROP1_DIMENSIONS.length);
  assert.equal(result.status, 'COMPLETE');
  assert.deepEqual(result.surfaces.map((surface) => surface.dimension), ROP1_DIMENSIONS);
});

test('a missing parallel lane cannot delete queued surface slots', async () => {
  const source = generateWorkflow(2);
  const result = await wrap(source)({
    log() {},
    parallel: async () => [],
    agent: async () => ({ fingerprint: HASH }),
  });
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.surfaces.length, 21);
  assert.ok(result.surfaces.every((surface) => surface.finder_status === 'FAILED'));
  assert.equal(auditWorkflowResult(result, auditPackConfig(2).dimensions.map((d) => d.key), { expectedPack: 2 }).status, 'INCOMPLETE');
});
});

// --- tests/rop-audit-recovery.test.js ---
await __suiteDescribe("rop-audit-recovery", async () => {
const FINGERPRINT = 'a'.repeat(64);
const fixture = () => ({ schema_version: 3, pack: 2, status: 'INCOMPLETE', surfaces: [], source_guard: { before: FINGERPRINT, after: null, status: 'SOURCE_DRIFT' } });

test('offline recovery preserves incomplete payload and missing original seal despite a current match', () => {
  const payload = fixture();
  const original = structuredClone(payload);
  const bytes = Buffer.from(JSON.stringify({ result: payload, logs: ['not needed'], workflowProgress: [{ prompt: 'not needed' }] }));
  const recovered = recoverResult(bytes, { pack: 2, currentSource: { fingerprint: FINGERPRINT }, inputPath: 'fixture.output' });
  assert.deepEqual(recovered.result, original);
  assert.deepEqual(unwrapWorkflowPayload(recovered), original);
  assert.equal(recovered.recovery.original_after_recorded, false);
  assert.equal(recovered.recovery.current_matches_initial, true);
  assert.equal(recovered.result.source_guard.after, null);
  assert.equal(recovered.independent_audit.status, 'INCOMPLETE');
  assert.equal(recovered.independent_audit.counts.source_guard_comparison, 'UNVERIFIED');
  assert.equal(recovered.recovery.input_sha256, createHash('sha256').update(bytes).digest('hex'));
  assert.equal(recovered.recovery.input_bytes, bytes.length);
  assert.equal('logs' in recovered, false);
  assert.equal('workflowProgress' in recovered, false);
});

test('recovery cannot hide current source drift or missing current source evidence', () => {
  const bytes = Buffer.from(JSON.stringify(fixture()));
  for (const currentSource of [null, { fingerprint: 'b'.repeat(64) }]) {
    const result = recoverResult(bytes, { pack: 2, currentSource });
    assert.equal(result.recovery.current_matches_initial, false);
    assert.equal(result.independent_audit.status, 'INCOMPLETE');
    assert.ok(result.independent_audit.errors.some((error) => error.includes('current source fingerprint')));
  }
});

test('recovery rejects wrong packs, journal rows, malformed JSON and truncated excerpts', () => {
  assert.throws(() => recoverResult(Buffer.from(JSON.stringify(fixture())), { pack: 1 }), /Pack mismatch/);
  assert.throws(() => recoverResult(Buffer.from('{"type":"result","result":{}}'), { pack: 2 }), /full v3/);
  assert.throws(() => recoverResult(Buffer.from('{"schema_version":3'), { pack: 2 }), SyntaxError);
  assert.throws(() => recoverResult(Buffer.from('<result>{}</result>'), { pack: 2 }), SyntaxError);
});
});

// --- tests/rop-audit-regression-pool.test.js ---
await __suiteDescribe("rop-audit-regression-pool", async () => {
const counts = { tests: 3, pass: 3, fail: 0, cancelled: 0, skipped: 0, todo: 0 };
const tap = Object.entries(counts).map(([key, value]) => `# ${key} ${value}`).join('\n');
const valid = () => ({ terminal: { code: 0, signal: null, spawn_error: null }, counts: { ...counts }, overflow: false });
test('exact LF/CRLF final counters parse without inferred zeroes', () => {
  assert.deepEqual(parseTapCounts(tap), counts); assert.deepEqual(parseTapCounts(tap.replaceAll('\n', '\r\n')), counts);
});
for (const key of Object.keys(counts)) {
  test(`missing or duplicate ${key} counter is incomplete`, () => {
    assert.equal(parseTapCounts(tap.split('\n').filter(line => !line.startsWith(`# ${key} `)).join('\n'))[key], null);
    assert.equal(parseTapCounts(tap + `\n# ${key} ${counts[key]}`)[key], null);
    const result = valid(); result.counts[key] = null; assert.equal(passedFile(result), false);
  });
}
test('a complete passing terminal is accepted only in scoped regression', () => assert.equal(passedFile(valid()), true));
for (const [name, change] of [
  ['native abort', r => { r.terminal.code = 3221226505; }],
  ['signal', r => { r.terminal.signal = 'SIGTERM'; }],
  ['spawn failure', r => { r.terminal.spawn_error = 'ENOENT'; }],
  ['truncated log', r => { r.overflow = true; }],
  ['missing pass', r => { r.counts.pass = 2; }],
  ['empty test suite', r => { r.counts.tests = r.counts.pass = 0; }],
  ...['fail', 'cancelled', 'skipped', 'todo'].map(key => [key, r => { r.counts[key] = 1; }]),
]) test(`${name} cannot become a PASS`, () => { const result = valid(); change(result); assert.equal(passedFile(result), false); });
test('finite named repository test list is preserved, not silently deduplicated', () => {
  const files = ['tests/rop1-lock-render-key-latch.test.js']; assert.equal(validateTestList(files), files);
  assert.throws(() => validateTestList([...files, ...files]), /Duplicate/);
});
for (const value of [[], ['../outside.test.js'], ['tests/a/../b.test.js'], ['tests/*.test.js'], ['src/app.js']])
  test(`invalid test list ${JSON.stringify(value)} is rejected`, () => assert.throws(() => validateTestList(value)));
});

// --- tests/rop-audit-rop1-approved-instruction-sites.test.js ---
await __suiteDescribe("rop-audit-rop1-approved-instruction-sites", async () => {
/**
 * Approved ROP1-B172 (S02-V02) provenance contract.
 *
 * The VM's pack-1 corrections execute instructions that are not shipped map
 * bytes: Map 22 function 0's trailing op 32(0) -> 32(100) at offset 48 and
 * function 25's at offset 62 (EvtObject_SetDoorState 0x3a1f4; EventMgr_setObjScript
 * 0x384ac maps operand 100 to door 0 state 0), Approved ROP1-B199's two Map 5
 * function 17 opcode-33 zone writes (Objects_setShow 0x5a5d4 kind 6, index 7 ->
 * shown and index 9 -> hidden), and Approved ROP1-B208's inserted Map 4
 * function 4 op 32(100) before the shipped fade at offset 8. src/game/vm.js
 * declares those exact sites once in APPROVED_CORRECTED_INSTRUCTION_SITES. The
 * audit tool must accept a corrected record only when the shipped instruction
 * it replaces (or precedes) is present at the same map/chunk/offset/opcode; any
 * other operand or position stays a provenance failure. Approved ROP1-B272
 * (S02-06) declares wholly synthetic o37(255, 250) wrong-item functions with
 * synthetic: true and no shipped boundary, and Approved ROP1-B270 (S02-04)
 * declares a wholly synthetic o33(6, 4, 0) zone re-hide on Map 3 under the
 * same flag; only the exact declared map/chunk/offset/opcode/operands are
 * accepted. Approved ROP1-B275 (S12-V01, S12-01) declares five first-entry
 * op56(id,1) write suppressions with suppressWrite: true (maps 27/28/30/31,
 * keywords 45/74/75/76/77); they produce no corrected record, the shipped
 * boundary stays valid, the production decoder keeps the instructions (with
 * their frame yields) and marks them while the clear count is 0. Approved
 * ROP1-B383 / B384 / B385 (round 37 review ruling) are declared in
 * APPROVED_SIDE_EFFECTS (src/game/vm.js) as state / zone / cursor side
 * effects after shipped anchors; they change no instruction and add no
 * instruction-count difference, so instruction provenance is unchanged.
 */

const root = resolve(__TESTS_DIR, '..');
const audit = await import(pathToFileURL(resolve(root, 'tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs')).href);
const vm = await import(pathToFileURL(resolve(root, 'src/packs/rop1/application/vm.js')).href);
const m = await audit.loadVmBoundaryModules(root);
const corpus = audit.readVmCorpus(root, m);
const mapsJson = JSON.parse(readFileSync(resolve(root, 'public/assets/maps.json'), 'utf8'));

function shippedFunction(mapId, chunkId) {
  const map = mapsJson.maps.find((entry) => entry.id === mapId);
  return Buffer.from(map.functions.chunks.find((entry) => entry.id === chunkId).hex, 'hex');
}

function shippedSite(site) {
  return m.script.decodeFunctionChunk(shippedFunction(site.map, site.chunk))
    .find((ins) => ins.offset === site.offset);
}

test('Pack 1 declares exactly the approved corrected instruction sites', () => {
  assert.ok(Array.isArray(vm.APPROVED_CORRECTED_INSTRUCTION_SITES), 'the corrected-site list is exported from vm.js');
  const sites = vm.APPROVED_CORRECTED_INSTRUCTION_SITES;
  assert.deepEqual(sites.map((site) => [site.map, site.chunk, site.offset, site.opcode, site.approved]), [
    [4, 4, 8, 32, 'ROP1-B208'],
    [5, 17, 21, 33, 'ROP1-B199'],
    [5, 17, 25, 33, 'ROP1-B199'],
    [22, 0, 48, 32, 'ROP1-B172'],
    [22, 25, 62, 32, 'ROP1-B172'],
    ...[18, 23, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49].map((map) => [map, 90, 0, 37, 'ROP1-B272']),
    [3, 90, 0, 33, 'ROP1-B270'],
    [27, 5, 108, 56, 'ROP1-B275'],
    [28, 1, 4, 56, 'ROP1-B275'],
    [30, 2, 5, 56, 'ROP1-B275'],
    [31, 2, 3, 56, 'ROP1-B275'],
    [31, 2, 6, 56, 'ROP1-B275'],
    [1, 90, 0, 2, 'ROP1-B277'],
    [1, 90, 5, 37, 'ROP1-B277'],
    [25, 0, 7, 32, 'ROP1-B276'],
    [25, 1, 7, 32, 'ROP1-B276'],
    [25, 2, 7, 32, 'ROP1-B276'],
  ]);
  // Approved ROP1-B383 / B384 / B385: no inserted-instruction declaration.
  // They are side effects (APPROVED_SIDE_EFFECTS below), not instruction
  // sites, so they must not appear here and add no instruction-count change.
  assert.equal(sites.some((site) => site.approved === 'ROP1-B383' || site.approved === 'ROP1-B384' || site.approved === 'ROP1-B385'), false,
    'side-effect corrections are not declared as instruction sites');

  const session = new vm.GameSession({ mapsJson, spritesJson: m.spritesJson });
  const nextCycle = new vm.GameSession({ mapsJson, spritesJson: m.spritesJson, clearCount: 1 });
  for (const site of sites) {
    if (site.synthetic === true) {
      const decoded = session.decodeFunction(session.mapsById.get(site.map), site.chunk);
      // Approved ROP1-B277 declares two instructions of one synthetic chunk;
      // the decoded length must equal the declared instruction count.
      const declaredCount = sites.filter((other) => other.synthetic === true
        && other.map === site.map && other.chunk === site.chunk).length;
      assert.equal(decoded.length, declaredCount,
        `synthetic map ${site.map} chunk ${site.chunk} decodes its declared instructions`);
      const ins = decoded.find((item) => item.offset === site.offset);
      assert.ok(ins && ins.opcode === site.opcode, `the production decoder executes synthetic map ${site.map} chunk ${site.chunk} at offset ${site.offset}`);
      assert.deepEqual(Array.from(ins.operands), [...site.correctedOperands],
        `the production decoder executes synthetic map ${site.map} chunk ${site.chunk}`);
      continue;
    }
    const shipped = shippedSite(site);
    assert.ok(shipped, `shipped map ${site.map} chunk ${site.chunk} has offset ${site.offset}`);
    const decoded = session.decodeFunction(session.mapsById.get(site.map), site.chunk);
    if (site.insert === true) {
      assert.equal(shipped.opcode, site.beforeOpcode);
      assert.deepEqual(Array.from(shipped.operands), [...site.beforeOperands]);
      const inserted = decoded.find((ins) => ins.offset === site.offset);
      assert.equal(inserted.opcode, site.opcode);
      assert.deepEqual(Array.from(inserted.operands), [...site.correctedOperands],
        `the production decoder executes approved site ${site.approved} map ${site.map} chunk ${site.chunk} offset ${site.offset} opcode ${site.opcode} before the shipped ${site.beforeOpcode}`);
      assert.equal(decoded.length,
        m.script.decodeFunctionChunk(shippedFunction(site.map, site.chunk)).length + 1,
        'the correction inserts exactly one instruction');
      assert.equal(decoded.filter((ins) => ins.offset === site.offset).length, 2,
        'the inserted instruction shares the shipped offset of the instruction it precedes');
      continue;
    }
    assert.equal(shipped.opcode, site.opcode);
    assert.deepEqual(Array.from(shipped.operands), [...site.originalOperands]);
    if (site.suppressWrite === true) {
      // Approved ROP1-B275 + S12-01: the production decoder keeps exactly
      // this registration (with its frame yield) at both clear counts and
      // marks it to skip only the store at clear count 0.
      const shippedLength = m.script.decodeFunctionChunk(shippedFunction(site.map, site.chunk)).length;
      assert.equal(decoded.length, shippedLength,
        'the correction never drops the shipped stream (S12-01 keeps the yield)');
      const suppressed = decoded.find((ins) => ins.offset === site.offset && ins.opcode === site.opcode);
      assert.ok(suppressed, `the production decoder keeps map ${site.map} chunk ${site.chunk} registration at clear count 0`);
      assert.deepEqual(Array.from(suppressed.operands), [...site.originalOperands]);
      assert.equal(suppressed.b275SuppressWrite, true,
        `map ${site.map} chunk ${site.chunk} registration is marked to skip its store at clear count 0`);
      const kept = nextCycle.decodeFunction(nextCycle.mapsById.get(site.map), site.chunk);
      assert.equal(kept.length, shippedLength, 'at clear count 1 the shipped stream runs as-is');
      const keptSite = kept.find((ins) => ins.offset === site.offset && ins.opcode === site.opcode);
      assert.ok(keptSite, 'the registration executes at clear count 1');
      assert.deepEqual(Array.from(keptSite.operands), [...site.originalOperands]);
      assert.equal(keptSite.b275SuppressWrite, undefined,
        'at clear count 1 the registration writes normally');
      continue;
    }

    const corrected = decoded.find((ins) => ins.offset === site.offset);
    assert.deepEqual(Array.from(corrected.operands), [...site.correctedOperands],
      `the production decoder executes map ${site.map} chunk ${site.chunk} corrected operands`);
    assert.equal(decoded.length, m.script.decodeFunctionChunk(shippedFunction(site.map, site.chunk)).length,
      'the correction only changes operands, never the instruction stream');
  }
});

test('Pack 1 side effects declare exactly the approved state corrections and add no instruction', () => {
  assert.ok(Array.isArray(vm.APPROVED_SIDE_EFFECTS), 'the side-effect list is exported from vm.js');
  const sides = vm.APPROVED_SIDE_EFFECTS;
  assert.deepEqual(sides.map((side) => [side.map, side.chunk, side.anchorOffset, side.anchorOpcode, [...side.anchorOperands], side.approved, side.kind]),
    [[7, 0, 0, 41, [5], 'ROP1-B383', 'door'],
     [7, 1, 0, 41, [5], 'ROP1-B383', 'door'],
     [15, 3, 99, 33, [6, 6, 0], 'ROP1-B384', 'zone'],
     [15, 4, 99, 33, [6, 6, 0], 'ROP1-B384', 'zone'],
     [47, 1, 0, 30, [0, 1], 'ROP1-B385', 'door']]);
  assert.deepEqual(sides.map((side) => [side.doorIndex ?? side.zoneKind, side.doorState ?? side.zoneVisible, side.zoneIndex ?? null]),
    [[5, 0, null], [5, 0, null], [6, 0, 7], [6, 0, 7], [0, 0, null]]);
  const session = new vm.GameSession({ mapsJson, spritesJson: m.spritesJson });
  for (const side of sides) {
    const shipped = m.script.decodeFunctionChunk(shippedFunction(side.map, side.chunk));
    const anchor = shipped.find((ins) => ins.offset === side.anchorOffset);
    assert.ok(anchor, `shipped map ${side.map} chunk ${side.chunk} has anchor offset ${side.anchorOffset}`);
    assert.equal(anchor.opcode, side.anchorOpcode);
    assert.deepEqual([...anchor.operands], [...side.anchorOperands]);
    const decoded = session.decodeFunction(session.mapsById.get(side.map), side.chunk);
    assert.equal(decoded.length, shipped.length,
      `side effect map ${side.map} chunk ${side.chunk} adds no instruction (no instruction-count difference)`);
    assert.deepEqual(decoded.map((ins) => [ins.offset, ins.opcode, [...ins.operands]]),
      shipped.map((ins) => [ins.offset, ins.opcode, [...ins.operands]]),
      `side effect map ${side.map} chunk ${side.chunk} leaves the shipped stream unchanged`);
  }
});

test('The audit provenance check accepts a declared correction only in place of its shipped site', () => {
  assert.equal(typeof audit.instructionProvenanceSites, 'function');
  const valid = audit.instructionProvenanceSites(corpus.sites);
  for (const site of vm.APPROVED_CORRECTED_INSTRUCTION_SITES) {
    if (site.synthetic === true) {
      const corrected = { map: site.map, chunk: site.chunk, offset: site.offset, opcode: site.opcode,
        operands: [...site.correctedOperands] };
      assert.ok(valid.has(JSON.stringify(corrected)), `Approved ${site.approved} synthetic site is accepted`);
      assert.equal(valid.has(JSON.stringify({ ...corrected, operands: [site.correctedOperands[0] + 1, site.correctedOperands[1]] })), false,
        'a fabricated operand on the declared site is rejected');
      assert.equal(valid.has(JSON.stringify({ ...corrected, operands: [...site.correctedOperands, 0] })), false,
        'an extra operand on the declared site is rejected');
      assert.equal(valid.has(JSON.stringify({ ...corrected, opcode: 31 })), false,
        'a changed opcode on the declared site is rejected');
      assert.equal(valid.has(JSON.stringify({ ...corrected, chunk: site.chunk + 1 })), false,
        'a changed chunk on the declared site is rejected');
      assert.equal(valid.has(JSON.stringify({ ...corrected, map: 99 })), false,
        'a changed map on the declared site is rejected');
      continue;
    }
    if (site.suppressWrite === true) {
      // Approved ROP1-B275 + S12-01: a write suppression declares no
      // corrected record; the shipped boundary itself stays valid and
      // nothing else is admitted.
      const boundary = { map: site.map, chunk: site.chunk, offset: site.offset, opcode: site.opcode,
        operands: [...site.originalOperands] };
      assert.ok(valid.has(JSON.stringify(boundary)), 'the shipped site is still valid');
      assert.equal(valid.has(JSON.stringify({ ...boundary, operands: [] })), false,
        'a suppression with different operands is rejected');
      assert.equal(valid.has(JSON.stringify({ ...boundary, opcode: 55 })), false,
        'a suppression with a different opcode is rejected');
      continue;
    }
    const boundary = site.insert === true
      ? { map: site.map, chunk: site.chunk, offset: site.offset, opcode: site.beforeOpcode,
        operands: [...site.beforeOperands] }
      : { map: site.map, chunk: site.chunk, offset: site.offset, opcode: site.opcode,
        operands: [...site.originalOperands] };
    const corrected = { map: site.map, chunk: site.chunk, offset: site.offset, opcode: site.opcode,
      operands: [...site.correctedOperands] };
    assert.ok(valid.has(JSON.stringify(boundary)), 'the shipped site is still valid');
    assert.ok(valid.has(JSON.stringify(corrected)), `Approved ${site.approved} corrected site is accepted`);

    // Fail closed: the same site with any other operand, opcode or chunk stays invalid.
    assert.equal(valid.has(JSON.stringify({ ...corrected, operands: [site.correctedOperands[0] + 1] })), false,
      'a fabricated operand on the declared site is rejected');
    assert.equal(valid.has(JSON.stringify({ ...corrected, operands: [...site.correctedOperands, 0] })), false,
      'an extra operand on the declared site is rejected');
    assert.equal(valid.has(JSON.stringify({ ...corrected, opcode: site.opcode === 32 ? 31 : 32 })), false,
      'a changed opcode on the declared site is rejected');
    // Approved ROP1-B276 declares consecutive chunks 0..2 at the same offset,
    // so the shifted-chunk record of one site is the corrected record of the
    // next declared site, and map 25 chunk 3 ships op 32(100) at the same
    // offset; only assert rejection when no such legitimate record exists.
    const chunkShiftIsDeclared = vm.APPROVED_CORRECTED_INSTRUCTION_SITES.some((other) => other.map === site.map
      && other.chunk === site.chunk + 1 && other.offset === site.offset && other.opcode === site.opcode
      && JSON.stringify([...other.correctedOperands]) === JSON.stringify([...site.correctedOperands]));
    const shiftedIsShipped = m.script
      .decodeFunctionChunk(shippedFunction(site.map, site.chunk + 1))
      .some((ins) => ins.offset === site.offset && ins.opcode === site.opcode
        && ins.operands.length === site.correctedOperands.length
        && site.correctedOperands.every((value, index) => ins.operands[index] === value));
    if (!chunkShiftIsDeclared && !shiftedIsShipped) {
      assert.equal(valid.has(JSON.stringify({ ...corrected, chunk: site.chunk + 1 })), false,
        'a changed chunk on the declared site is rejected');
    }

    // A corrected record without its shipped boundary is not admitted.
    const withoutBoundary = audit.instructionProvenanceSites(corpus.sites
      .filter((entry) => JSON.stringify(entry) !== JSON.stringify(boundary)));
    assert.equal(withoutBoundary.has(JSON.stringify(corrected)), false,
      'the correction is accepted only in place of the shipped boundary');
  }
  assert.equal(valid.has(JSON.stringify({ map: 22, chunk: 0, offset: 49, opcode: 32, operands: [100] })), false,
    'an unshipped offset is rejected');
  // An insertion is accepted only at its exact position: moving it is invalid.
  assert.equal(valid.has(JSON.stringify({ map: 4, chunk: 4, offset: 10, opcode: 32, operands: [100] })), false,
    'a moved Map 4 insertion is rejected');
  assert.equal(valid.has(JSON.stringify({ map: 4, chunk: 4, offset: 8, opcode: 32, operands: [101] })), false,
    'a different inserted operand is rejected');
});
});

// --- tests/rop-audit-rop1-byte-corpus.test.js ---
await __suiteDescribe("rop-audit-rop1-byte-corpus", async () => {
test('byte corpus comparison identifies a changed original byte at its exact offset', () => {
  const original = Buffer.from([0, 1, 2, 3, 255]);
  const served = Buffer.from([0, 1, 2, 4, 255]);
  const result = compareBytes(original, served);
  assert.equal(result.equal, false);
  assert.equal(result.first_different_byte, 3);
  assert.equal(result.differences, 1);
  assert.notEqual(result.original_sha256, result.served_sha256);
});

test('byte corpus comparison includes missing and appended bytes in the difference count', () => {
  const original = Buffer.from([1, 2, 3]);
  const served = Buffer.from([1, 2, 3, 4, 5]);
  assert.deepEqual([compareBytes(original, served).first_different_byte, compareBytes(original, served).differences], [3, 2]);
  assert.equal(compareBytes(original, Buffer.from(original)).equal, true);
});

test('linked bank parser rejects a lost terminator at the exact entry', () => {
  const bank = Buffer.from([8, 0, 1, 0, 6, 0, 65, 0]);
  assert.equal(parseLinkedBank(bank, 'test').entries[0].text, 'A');
  bank[7] = 66;
  assert.throws(() => parseLinkedBank(bank, 'test'), /test\[0\]: NUL/);
});

test('name catalog parser checks every source name hash and consumes all bytes', () => {
  const name = Buffer.from('a/x\0');
  const bytes = Buffer.concat([Buffer.from([1, 0, 0, 0]), name]);
  const hash = [...name.subarray(0, -1)].reduce((n, byte) => (Math.imul(n, 33) + byte) >>> 0, 5381);
  assert.equal(parseNameCatalog(bytes, new Set([hash])).count, 1);
  assert.throws(() => parseNameCatalog(Buffer.concat([bytes, Buffer.from([0])]), new Set([hash])), /exact EOF/);
});
});

// --- tests/rop-audit-rop1-catalog-context.test.js ---
await __suiteDescribe("rop-audit-rop1-catalog-context", async () => {
const root = resolve(__TESTS_DIR, '..');
const fixture = (async () => {
  const app = await replayCatalogLane(root, 'app'), control = await replayCatalogLane(root, 'omitted-control');
  const m = await loadMiniExitModules(root);
  const n = await withTempDir('catalog-context-tests-', (temp) =>
    runCpuJob(root, nativeCatalogCommands(app.catalog), resolve(temp, 'native.json')));
  return { app, control, m, n };
})();

test('common room loader supplies app-backed immutable character lookup functions for all catalog rows', async () => {
  const { m, app } = await fixture, data = m.originalContext.characterData;
  assert.ok(Object.isFrozen(data)); assert.equal(app.catalog.length, 25);
  for (const c of app.catalog) { assert.equal(data.profileOfRow(c.row), c.profile); assert.equal(data.profileName(c.profile), c.name); }
  assert.throws(() => catalogCharacterData({ catalog: {}, catalogs: {} }));
});

test('all18 acquired ending routes retain instructions/profiles while omitted catalogs pollute menu candidates', async () => {
  const { app, control } = await fixture, r = compareCatalogLanes(app, control);
  assert.equal(r.summary.actions, 5207);
  // Round-21 corrections raise the unique executed-site census from the shipped
  // 6708: Approved ROP1-B171 inserts Map 19's cycle>=1 F28 arm (+9 instruction
  // sites), and Approved ROP1-B172 merges Map 22's entry so F25 runs (+21 sites)
  // while F0's trailing op 32(0) is replaced by op 32(100) (1 for 1): +30.
  // Approved ROP1-B270 adds Map 3's synthetic o33(6,4,0) zone re-hide
  // (APPROVED_CORRECTED_INSTRUCTION_SITES, synthetic: true): +1 site.
  // Approved ROP1-B383 / B384 / B385 add no site here: they are
  // APPROVED_SIDE_EFFECTS (src/game/vm.js) that change only door state /
  // zone visibility / cursor with no instruction-count difference, so the
  // unique-site census stays at the web census 6739 (the APK's 6708 plus
  // 31 approved-correction sites).
  assert.equal(app.summary.unique_sites, 6739);
  assert.equal(r.summary.instruction_sequences_equal, true); assert.equal(r.summary.terminal_profiles_equal, true);
  assert.equal(r.summary.changed_char_states, 5093); assert.equal(r.summary.changed_candidates, 5093);
  assert.equal(r.summary.changed_menu_domains, 4797);
  assert.ok(r.rows.every(row => row.inventory_and_use_equal));
});

test('first catalog omission witness retains the actual removed row and never calls it a game defect', async () => {
  const { app, control } = await fixture, first = compareCatalogLanes(app, control).rows[0].differences[0];
  assert.deepEqual(first.source, { ending: 0, phase: 'first-cycle', n: 4 });
  assert.equal(first.app_char_bank, '44041011010000'); assert.equal(first.control_char_bank, '44045011010000');
  assert.deepEqual(first.removed_candidates, [{ row: 8, profile: 4 }]);
  assert.equal(first.added_candidates.length, 0);
  await assert.rejects(replayCatalogLane(root, 'native'));
});

test('lost/reordered routes, corrupt banks, invented candidates and misleading totals cannot pass context comparison', async () => {
  const { app, control } = await fixture;
  for (const change of [x => x.rows.pop(), x => x.rows.reverse(), x => x.summary.actions++,
    x => x.rows[0].states[0].char_bank = '', x => x.rows[0].states[3].source.n++,
    x => x.rows[0].states[3].candidates[0].profile = 999,
    x => x.rows[0].states[3].candidates.push(x.rows[0].states[3].candidates[0]),
    x => x.rows[0].review = { error: 'route failed' }, x => x.rows[0].states.pop(),
    x => x.catalog_context.mode = 'omitted-control', x => x.catalog_context.loader_sha256 = 'changed']) {
    const bad = structuredClone(app); change(bad); assert.throws(() => compareCatalogLanes(bad, control));
  }
});

test('original ARM agrees with every RDI5 profile and 50 successive same-profile writes', async () => {
  const { m, app, n } = await fixture, r = compareNativeCatalog(m, app.catalog, n);
  assert.equal(r.profiles.length, 25); assert.equal(r.states.length, 50); assert.equal(r.differences, 0);
  assert.ok(nativeCatalogCommands(app.catalog).every(c => c.call || c.read));
});

test('native trace omissions/injections fail closed and a changed native getter remains a reported difference', async () => {
  const { m, app, n } = await fixture;
  for (const change of [x => x.observations.pop(), x => x.calls[9].args[0]++,
    x => x.observations.push({ supplied_state: { symbol: '_switchChar', hex: '00' } }),
    x => x.runtime_after.python += 'changed', x => x.guest_sha256 = '0'.repeat(64)]) {
    const bad = structuredClone(n); change(bad); assert.throws(() => compareNativeCatalog(m, app.catalog, bad));
  }
  const changed = structuredClone(n), o = changed.observations.find(o => o.call === 'CharListInfo_getProfile');
  o.r0 ^= 1; changed.calls.find(c => c.name === 'CharListInfo_getProfile').args_at_return[0] = o.r0;
  assert.equal(compareNativeCatalog(m, app.catalog, changed).differences, 1);
});

test('earned forks and real checkpoint save/load retain catalog dependencies without copying expected character bytes', async () => {
  const { m } = await fixture, s = new m.core.GameSession(m.originalContext);
  s.startNewGame(); drainStory(s);
  for (const step of FIRST_CHAPTER_ROUTE.slice(0, 3)) { applyStoryAction(m, s, step); drainStory(s); }
  const f = forkSession(s); assert.equal(f.characterData, s.characterData); assert.notEqual(f.game, s.game);
  const saves = await import(pathToFileURL(resolve(root, 'src/packs/rop1/application/saves.js')));
  const memory = checkpointMemory(), fingerprint = saves.fingerprintOf(JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'))));
  saves.saveGame(memory, saves.RUN_SLOT, s, { fingerprint, timerRemainingMs: 0 });
  const loaded = saves.loadGame(memory, saves.RUN_SLOT, { ...m.originalContext, profile: s.exportProfile() }, { fingerprint });
  assert.ok(loaded.session && !loaded.fallback);
  assert.equal(loaded.session.characterData.profileOfRow, m.originalContext.characterData.profileOfRow);
  assert.equal(loaded.session.characterData.profileName, m.originalContext.characterData.profileName);
});

test('context CLI rejects unknown/duplicate modes and existing output before launching workers', () => {
  const cli = resolve(root, 'tools/rop-audit/rop1-catalog-context-review.mjs');
  for (const args of [[], ['--worker', 'native'], ['--root', root, '--root', root], ['--output', cli], ['--unknown', '1']]) {
    const r = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', timeout: 10000, windowsHide: true });
    assert.notEqual(r.status, 0);
  }
});
});

// --- tests/rop-audit-rop1-coverage-evidence.test.js ---
await __suiteDescribe("rop-audit-rop1-coverage-evidence", async () => {
const fp = 'a'.repeat(64), runner = 'b'.repeat(64), digest = 'c'.repeat(64);
const sites = [0, 1, 2].map(offset => ({ map: 0, chunk: 1, offset, opcode: 9, operands: [] }));
const corpus = { instructions: 3, sites, raw_map_digest: digest };
const base = { full_pack_parity: 'NOT_PROVEN', original_map_digest: digest, source_fingerprint: fp, unexecuted_sites: sites.slice(1), summary: { executed: 1, remaining_unexecuted: 2, corpus: 3 } };
function report(index = 1) { return { pack: 1, full_pack_parity: 'NOT_PROVEN', source_before: { fingerprint: fp }, source_after: { fingerprint: fp },
  source_baseline: fp, runner_sha256_before: runner, runner_sha256_after: runner, original_map_digest: digest,
  audit_kind: 'earned-sequential-and-boundary-model-replay', status: 'INCOMPLETE', failures: [], cuts: [{ kind: 'action-budget' }],
  observed_sites: [sites[index]], unexecuted_sites: sites.slice(1).filter(s => s.offset !== index), witnesses: [{ new_sites: [sites[index]] }],
  summary: { observed_sites: 1, remaining_unexecuted: 1, previous_unexecuted: 2, newly_executed: 1, corpus: 3, declared_depth_exhausted: false } }; }
test('union counts overlap once and retains an explicit budget frontier as incomplete', () => {
  const r = report(), out = unionModelSites(corpus, base, [r, structuredClone(r), report(2)]);
  assert.deepEqual(out.added_by_run, [1, 0, 1]); assert.equal(out.summary.executed, 3); assert.equal(r.status, 'INCOMPLETE');
});
test('tampered original bytes, duplicate sites and inconsistent missing partitions fail closed', () => {
  for (const mutate of [r => { r.observed_sites[0].opcode = 55; }, r => r.observed_sites.push(r.observed_sites[0]), r => { r.unexecuted_sites = []; }, r => { r.witnesses = []; }]) {
    const r = structuredClone(report()); mutate(r); assert.throws(() => unionModelSites(corpus, base, [r]));
  }
});
test('changed source or runner, execution failures and unexplained incomplete statuses cannot be merged', () => {
  for (const mutate of [r => { r.source_after.fingerprint = 'wrong'; }, r => { r.runner_sha256_after = 'wrong'; }, r => r.failures.push({ error: 'boom' }), r => { r.cuts = []; }]) {
    const r = structuredClone(report()); mutate(r); assert.throws(() => unionModelSites(corpus, base, [r]));
  }
});
test('an empty input domain and baseline accounting errors cannot produce a complete-looking index', () => {
  assert.throws(() => unionModelSites(corpus, base, []));
  const b = structuredClone(base); b.summary.executed = 2; assert.throws(() => unionModelSites(corpus, b, [report()]));
});
test('native predicate differences must remain differences and never act as model-site evidence', () => {
  const r = { pack: 1, audit_kind: 'original-arm-predicates-on-earned-model-state', full_pack_parity: 'NOT_PROVEN',
    source_before: { fingerprint: fp }, source_after: { fingerprint: fp }, original_map_digest: digest,
    runner_sha256_before: runner, runner_sha256_after: runner, status: 'DIFFERENCES_FOUND',
    cases: [{ id: 0, expected: true }], rows: [{ case: 0, expected: true, actual: 0, equal: false }],
    differences: [{ case: 0, expected: true, actual: 0, equal: false }], predicates: [{ sites: [{}] }],
    summary: { native_comparisons: 1, differences: 1, original_predicate_sites: 1 } };
  assert.equal(validateNativePredicates(r, fp, digest).differences, 1);
  assert.throws(() => unionModelSites(corpus, base, [r]));
  r.status = 'DECLARED_PREDICATE_DOMAIN_MATCHED'; assert.throws(() => validateNativePredicates(r, fp, digest));
});

const context = { mode: 'app', loader_sha256: 'd'.repeat(64), catalog_asset_sha256: 'e'.repeat(64) };
const freshReport = index => ({ ...report(index), catalog_context: context });
test('fresh recount starts at zero and does not borrow previously credited target-baseline sites', () => {
  const r = freshModelSites(corpus, [freshReport(1), freshReport(2)], fp, context);
  assert.deepEqual(r.summary, { inherited_sites: 0, executed: 2, remaining_unexecuted: 1, corpus: 3 });
  assert.deepEqual(r.unexecuted_sites, [sites[0]]); assert.deepEqual(r.runs.map(r => r.union_added), [1, 1]);
});

test('fresh recount refuses old missing-catalog evidence, changed bindings and source/runner drift', () => {
  assert.throws(() => freshModelSites(corpus, [report(1)], fp, context));
  for (const mutate of [r => r.catalog_context.mode = 'omitted-control', r => r.catalog_context.loader_sha256 = '0'.repeat(64),
    r => r.source_after.fingerprint = 'changed', r => r.runner_sha256_after = 'changed']) {
    const r = structuredClone(freshReport(1)); mutate(r); assert.throws(() => freshModelSites(corpus, [r], fp, context));
  }
});

test('complete action matrix requires a full original-site partition and an exhausted input domain', () => {
  const r = { ...freshReport(1), audit_kind: 'earned-checkpoint-action-matrix', status: 'MODEL_ACTION_DOMAIN_REPLAYED',
    covered_sites: [sites[0]], unexecuted_sites: sites.slice(1), gaps: [],
    summary: { finite_domain_exhausted: true, checkpoints: 1, processed_checkpoints: 1, original_instruction_sites: 1 } };
  assert.equal(freshModelSites(corpus, [r], fp, context).summary.executed, 1);
  for (const mutate of [x => x.unexecuted_sites.pop(), x => x.covered_sites.push(sites[0]),
    x => x.gaps.push({ budget: true }), x => x.summary.processed_checkpoints = 0]) {
    const bad = structuredClone(r); mutate(bad); assert.throws(() => freshModelSites(corpus, [bad], fp, context));
  }
});

test('branch coverage derives from observed base and action instructions and never hides a remaining queue', () => {
  const r = { ...freshReport(1), audit_kind: 'earned-model-branch-closure', status: 'INCOMPLETE', max_states: 10,
    base_executed_sites: [sites[0]], rows: [{ executed: [sites[1], sites[1]] }], unexecuted_sites: [sites[2]],
    summary: { original_instruction_sites: 2, closure_exhausted: false, states: 10, consumed: 12, queued: 20 } };
  const out = freshModelSites(corpus, [r], fp, context); assert.equal(out.summary.executed, 2); assert.equal(out.runs[0].status, 'INCOMPLETE');
  for (const mutate of [x => x.base_executed_sites = [], x => x.rows[0].executed[0] = sites[2],
    x => x.summary.consumed = 20, x => x.summary.states = 9]) {
    const bad = structuredClone(r); mutate(bad); assert.throws(() => freshModelSites(corpus, [bad], fp, context));
  }
});

test('variant and targeted stops remain their declared input domains instead of becoming full closure', () => {
  for (const [kind, status] of [['fresh-input-single-choice-or-acquisition-variation', 'DECLARED_VARIANT_REPLAYS_RECORDED'],
    ['targeted-earned-input-permutations', 'DECLARED_TARGETED_REPLAYS_RECORDED']]) {
    const r = { ...freshReport(1), audit_kind: kind, status };
    assert.equal(freshModelSites(corpus, [r], fp, context).summary.executed, 1);
    assert.throws(() => freshModelSites(corpus, [{ ...r, status: 'COMPLETE' }], fp, context));
  }
});

test('fresh recount rejects empty inputs, unknown instructions and contradictory target remainder', () => {
  assert.throws(() => freshModelSites(corpus, [], fp, context));
  for (const mutate of [r => r.observed_sites.push(sites[1]), r => r.observed_sites[0] = { ...sites[1], opcode: 88 },
    r => r.unexecuted_sites.push(sites[1]), r => r.summary.observed_sites++]) {
    const r = structuredClone(freshReport(1)); mutate(r); assert.throws(() => freshModelSites(corpus, [r], fp, context));
  }
});
});

// --- tests/rop-audit-rop1-cpu-corpus.test.js ---
await __suiteDescribe("rop-audit-rop1-cpu-corpus", async () => {
const root = resolve(__TESTS_DIR, '..');
const { python } = JSON.parse(execFileSync(process.execPath, [resolve(root, 'tools/rop-audit/run-native-elf.mjs'), '--probe'], { encoding: 'utf8', windowsHide: true }));
function cpu(commands, extra = []) {
  const r = spawnSync(python, [resolve(root, 'tools/rop-audit/rop1_native_cpu.py'), '--root', root, '--job-stdin', ...extra],
    { input: JSON.stringify({ commands }), encoding: 'utf8', windowsHide: true, timeout: 60000, maxBuffer: 8 * 1024 * 1024 });
  assert.equal(r.error, undefined); assert.equal(r.signal, null); return { ...JSON.parse(r.stdout), exit: r.status };
}
test('native CPU returns real initialization and pins original bytes plus runtime', () => {
  const r = cpu([{ call: 'AndroidInit_initGlobal' }, { call: 'DM_Initialize' }, { frame: 'boot' }]);
  assert.equal(r.status, 'CALLS_RETURNED'); assert.equal(r.exit, 0); assert.equal(r.calls.length, 2);
  assert.equal(r.observations[2].format, 'RGB565LE'); assert.deepEqual(r.runtime_before, r.runtime_after);
  assert.equal(r.runtime_before.unicorn, '2.1.4'); assert.equal(r.runtime_before.pyelftools, '0.33');
  assert.match(r.guest_sha256, /^efbedbec/);
  assert.equal(Object.values(r.host_trace.by_name).reduce((a, b) => a + b, 0), r.host_trace.total);
  assert.ok(r.host_trace.recorded <= 10000); assert.match(r.host_trace.ordered_sha256, /^[0-9a-f]{64}$/);
});
test('CPU refuses unknown or data-symbol execution instead of treating it as a successful stub', () => {
  for (const name of ['NotAnOriginalSymbol', '_lcdG']) { const r = cpu([{ call: name }]); assert.equal(r.exit, 2); assert.match(r.error, /non-function/); }
});

test('late native observers invalidate cached code, without replaying old calls or changing storage', () => {
  const boot = ROOM_BOOT.map(call => ({ call }));
  const tail = [{ call: 'OptionMenu_FirstSetting' }, { call: 'OptionMenu_ReadFile' },
    { call: 'MX_desEncrypt', args: [{ hex: '0102030405060708' }, 8] },
    { call: 'MX_desDecrypt', args: [{ hex: '0102030405060708' }, 8] }];
  const names = ['MX_desEncrypt', 'MX_desDecrypt', 'OptionMenu_SaveFile'];
  const control = cpu([...boot, ...tail]), watched = cpu([...boot, ...names.map(watch => ({ watch })), ...tail]);
  assert.equal(control.exit, 0); assert.equal(watched.exit, 0);
  assert.deepEqual(watched.observed_calls.map(c => c.name),
    ['OptionMenu_SaveFile', 'MX_desEncrypt', 'MX_desDecrypt', 'MX_desEncrypt', 'MX_desDecrypt']);
  assert.deepEqual(watched.observed_calls.filter(c => c.name.startsWith('MX_des')).map(c => c.args[1]), [10, 10, 8, 8]);
  assert.deepEqual(watched.storage_events, control.storage_events);
  assert.deepEqual(watched.observations.filter(o => o.call), control.observations);
  assert.deepEqual(watched.runtime_before, watched.runtime_after);
});
test('CPU command API cannot overwrite code or exceed native data object bounds', () => {
  for (const target of [{ symbol: 'DM_Initialize', hex: '00000000' }, { symbol: '_lcdG', offset: 65536, hex: '00' }]) {
    const r = cpu([{ write: target }]); assert.equal(r.exit, 2); assert.match(r.error, /outside declared native object/);
  }
});
test('instruction exhaustion is INCOMPLETE, never a returned call', () => {
  const r = cpu([{ call: 'DM_Initialize' }], ['--instruction-limit', '1']); assert.equal(r.exit, 2); assert.match(r.error, /budget\/timeout/);
});
test('original pointer faults and malformed repeated commands remain visible', () => {
  let r = cpu([{ call: 'HF_GetLineCount', args: [0, 1000, 218] }]); assert.equal(r.exit, 2); assert.match(r.error, /Invalid memory/);
  r = cpu([{ repeat: 5001, commands: [] }]); assert.equal(r.exit, 2); assert.match(r.error, /repeat count/);
});
test('bounded Token ABI arguments are parsed by original ARM and reject empty/oversized data', () => {
  const r = cpu([{ call: 'Token_getByte', args: [{ token_hex: '81fe' }] }, { call: 'Token_isEnd', args: [{ token_hex: '00' }] }]);
  assert.equal(r.exit, 0); assert.deepEqual(r.observations.map(o => o.r0), [129, 0]);
  for (const token_hex of ['', '00'.repeat(1025)]) {
    const bad = cpu([{ call: 'Token_getByte', args: [{ token_hex }] }]);
    assert.equal(bad.exit, 2); assert.match(bad.error, /1\.\.1024/);
  }
});
test('original collision treats signed extents literally: negative one can hit while unsigned expansion changes the region', () => {
  const probes = [[132, 183, 14, 14, 141, 192, -1, -1], [146, 183, 14, 14, 141, 192, -1, -1],
    [146, 183, 14, 14, 141, 192, 255, 255], [105, 84, 14, 14, 119, 96, -20, -13], [105, 84, 14, 14, 119, 96, 236, 243]];
  const r = cpu(probes.map(args => ({ call: 'checkCollision', args })));
  assert.equal(r.exit, 0); assert.deepEqual(r.observations.map(o => o.r0), [1, 0, 1, 0, 1]);
});
test('every room entry dispatches original onMsgMapLoaded before active-owner frames, with monotonic clock', () => {
  const c = entryCommands([43, 48]), load = c.findIndex(r => r.call === 'onMsgLoadMap');
  assert.equal(c[load + 1].call, 'onMsgMapLoaded'); assert.equal(c.filter(r => r.frame).length, 24);
  const times = c.filter(r => r.clock_ms).map(r => r.clock_ms); assert.ok(times.every((t, i) => !i || t > times[i - 1]));
});
test('native minigame loader initializes once and OK release follows render-owned key consumption', () => {
  for (let id = 0; id < 7; id++) {
    const c = uiCommands(id); assert.ok(c.some(r => r.call === 'onMsgLoadMap'));
    assert.equal(c.filter(r => r.call === 'MiniGame_Initialize').length, 0);
    assert.ok(c.findIndex(r => r.frame === `mini-${id}-play-0`) < c.findIndex(r => r.call === 'MiniGame_KeyReleased'));
    assert.equal(c.filter(r => r.frame).length, 7);
  }
});
test('all3960 original map strings remain byte-bound, NUL terminated and passed to native H3', () => {
  const rows = readMapStrings(root); assert.equal(rows.length, 3960); assert.equal(new Set(rows.map(r => r.key)).size, 3960);
  const c = textCommands(rows.slice(0, 1)), draw = c.find(r => r.call === 'HF_DrawTextAnchorH3');
  assert.equal(draw.args[8], rows[0].byteLength); assert.equal(draw.args[5].hex, rows[0].hex);
});
test('alpha controls enumerate all256 values of six pairs, retaining zero-alpha early return', () => {
  const rows = alphaCases(); assert.equal(rows.length, 1536); assert.equal(alphaCommands(rows).filter(r => r.call === 'DM_FillRectAlphaRGB').length, 1536);
  assert.equal(nativeAlpha565([255, 255, 255], [0, 0, 0], 0), 65535);
  assert.equal(nativeAlpha565([0, 0, 0], [128, 128, 128], 255), rgb565([127, 127, 127]));
});
test('earned-state forks preserve prototype and isolate mutable state, not inject flags/items', async () => {
  const m = await loadMiniExitModules(root), s = new m.core.GameSession({ ...m.originalContext, clearCount: 0 }), f = forkSession(s);
  assert.equal(Object.getPrototypeOf(s), Object.getPrototypeOf(f)); assert.equal(s.mapsById, f.mapsById);
  assert.notEqual(s.profile, f.profile); f.profile.endings[0] = 255; assert.notEqual(s.profile.endings[0], 255);
  assert.doesNotMatch(readFileSync(resolve(root, 'tools/rop-audit/rop1-route-branches-review.mjs'), 'utf8'), /\.enterMap\(|\.loadMap\(|setSwitch\w*\(/);
});
test('18 ending plans earn actual ending instructions and exact profile bits from fresh profiles', async () => {
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m), { plans, prefix } = await readEndingPlans(root);
  let count = 0;
  for (let id = 0; id < 18; id++) { const r = replayEnding(m, corpus, id, plans.get(id), prefix);
    assert.equal(r.review, null, JSON.stringify({ id, review: r.review })); assert.ok(r.executed.some(i => i.opcode === 54 && i.operands[0] === id)); count += r.rows.length; }
  assert.equal(count, 5207);
});
test('all CPU corpus CLIs refuse unknown, duplicate and existing output paths', () => {
  for (const name of ['title', 'scene', 'text', 'ui', 'alpha', 'object-collision']) {
    const p = resolve(root, `tools/rop-audit/rop1-${name}-cpu-audit.mjs`);
    for (const args of [['--output', p], ['--bogus', '1'], ['--root', root, '--root', root]]) {
      const r = spawnSync(process.execPath, [p, ...args], { encoding: 'utf8', windowsHide: true }); assert.equal(r.status, 2);
    }
  }
});
});

// --- tests/rop-audit-rop1-earned-actions.test.js ---
await __suiteDescribe("rop-audit-rop1-earned-actions", async () => {
const root = resolve(__TESTS_DIR, '..'); let m;
before(async () => { m = await loadMiniExitModules(root); });
function fresh() { const s = new m.core.GameSession({ ...m.originalContext, clearCount: 0 }); s.startNewGame(); drainStory(s); return s; }
test('empty earned bag generates no supplied-item or locked-character probes', () => {
  const s = fresh(), key = earnedStateKey(s), actions = earnedActions(m, s);
  assert.ok(actions.length > 0); assert.ok(actions.every(a => a.kind === 'inspect' || a.kind === 'edge'));
  assert.equal(earnedStateKey(s), key);
});
test('forked probe preserves the earned seed exactly and executes actual map instructions', () => {
  const s = fresh(), key = earnedStateKey(s), a = earnedActions(m, s).find(a => a.kind === 'inspect');
  const r = probeEarnedAction(m, s, a);
  assert.equal(earnedStateKey(s), key); assert.equal(r.failures.length, 0); assert.equal(r.choice_nodes_remaining, 0);
  assert.ok(r.terminals.some(row => row.executed.length > 0));
  assert.ok(r.terminals.flatMap(row => row.executed).every(i => Number.isInteger(i.map) && Number.isInteger(i.offset)));
});
test('stale hotspot, fabricated item and arbitrary operation cannot dispatch', () => {
  const s = fresh(), a = earnedActions(m, s).find(a => a.kind === 'inspect');
  assert.throws(() => applyEarnedAction(m, s, { ...a, hit: { ...a.hit, eventId: 999 } }), /Target must still be live/);
  assert.throws(() => applyEarnedAction(m, s, { ...a, kind: 'use', slot: 0, item: 29 }), /Unowned slot/);
  assert.throws(() => applyEarnedAction(m, s, { kind: 'teleport', map: 109 }), /Unsupported earned action/);
});
test('choice continuations are all visited and budget exhaustion is explicit', () => {
  class Fake {
    constructor() { this.wait = 'select'; this.select = { options: [0, 1] }; this.error = null; this.mapId = 0; this.game = { itemSlots: [], useData: [] }; this.pendingRequest = null; this.calls = []; }
    get busy() { return this.wait !== null; }
    execute() {}
    drainEffects() { return []; }
    respondSelect(choice) { this.calls.push(choice); if (this.calls.length === 2) { this.wait = null; this.select = null; } }
  }
  const seed = new Fake(), r = probeEarnedAction({}, seed, { choice: 0 });
  assert.equal(r.failures.length, 0); assert.equal(r.choice_nodes, 3); assert.equal(r.choice_nodes_remaining, 0);
  assert.deepEqual(r.terminals.filter(t => t.terminal.wait === null).map(t => t.choices), [[0], [1]]);
  const capped = probeEarnedAction({}, seed, { choice: 0 }, { maxChoiceNodes: 1 });
  assert.equal(capped.choice_nodes_remaining, 2); assert.deepEqual(seed.calls, []);
});
test('tool never supplies maps, switches, items, fake successes or direct VM opcodes', () => {
  const source = readFileSync(resolve(root, 'tools/rop-audit/rop1-earned-actions-review.mjs'), 'utf8');
  assert.doesNotMatch(source, /\.enterMap\(|\.loadMap\(|setSwitch\w*\(|insertItem\(|resolveMinigame\(|\.fromJSON\(/);
  assert.match(source, /full_pack_parity: 'NOT_PROVEN'/);
});
test('choice identity excludes only request generations, never gameplay state', () => {
  const a = { game: { questBytes: [1] }, selectGen: 1, select: { id: 'one', gen: 1, options: [0, 1] } };
  const b = structuredClone(a); b.selectGen = 2; b.select.id = 'two'; b.select.gen = 2;
  assert.notEqual(earnedStateKey(a), earnedStateKey(b)); assert.equal(choiceStateKey(a), choiceStateKey(b));
  b.game.questBytes[0] = 2; assert.notEqual(choiceStateKey(a), choiceStateKey(b));
});
test('return-to-same-choice cycle is explicit and the other branch still executes', () => {
  class Loop {
    constructor() { this.wait = 'select'; this.selectGen = 0; this.select = { id: 's0', gen: 0, options: [0, 1] }; this.error = null; this.mapId = 0; this.game = { itemSlots: [], useData: [] }; this.pendingRequest = null; }
    get busy() { return this.wait !== null; }
    execute() {}
    drainEffects() { return []; }
    respondSelect(choice) { this.selectGen++; if (choice === 0) { this.select.id = `s${this.selectGen}`; this.select.gen = this.selectGen; } else { this.wait = null; this.select = null; } }
  }
  const r = probeEarnedAction({}, new Loop(), { choice: 0 });
  assert.equal(r.failures.length, 0); assert.equal(r.choice_nodes_remaining, 0); assert.equal(r.cycles.length, 1);
  assert.equal(r.terminals.at(-1).terminal.wait, null); assert.deepEqual(r.terminals.at(-1).choices, [1]);
});
test('CLI refuses duplicate options, malformed maps, invalid budgets and overwrites', () => {
  const tool = resolve(root, 'tools/rop-audit/rop1-earned-actions-review.mjs');
  for (const args of [['--output', tool], ['--root'], ['--root', '.', '--root', '.'], ['--maps', '0,'], ['--maps', '0,0'], ['--max-actions', '0'], ['--bad', 'x']]) {
    const r = spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8', windowsHide: true }); assert.equal(r.status, 2);
  }
});
});

// --- tests/rop-audit-rop1-earned-continuations.test.js ---
await __suiteDescribe("rop-audit-rop1-earned-continuations", async () => {
const root = resolve(__TESTS_DIR, '..'); let m, corpus, first; const minis = new Map(), miniPlans = new Map();
before(async () => {
  m = await loadMiniExitModules(root); corpus = readVmCorpus(root, m);
  m.saves = await import(pathToFileURL(resolve(root, 'src/packs/rop1/application/saves.js')));
  m.saveFingerprint = m.saves.fingerprintOf(JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'))));
  const { plans, prefix } = await readEndingPlans(root);
  for (const step of [...prefix, ...plans.get(10)]) if (step.action.mini !== undefined) miniPlans.set(step.action.mini, step.action);
  for (const id of [1, 10]) {
    const r = replayEnding(m, corpus, id, plans.get(id), prefix, { onBeforeAction(s) {
      if (!first && s.mapId === 0 && !s.busy) first = forkSession(s);
      if (s.wait === 'minigame' && !minis.has(s.pendingRequest.id)) minis.set(s.pendingRequest.id, forkSession(s));
    } }); assert.equal(r.review, null);
  }
  assert.equal(minis.size, 7);
});
test('save/load writes a real envelope and observes pre-return C0 without changing the seed', () => {
  const key = choiceStateKey(first), r = stepContinuation(m, first, { kind: 'save-load' });
  assert.equal(choiceStateKey(first), key); assert.ok(r.executed.length > 0);
  assert.deepEqual(r.s.game.itemSlots, first.game.itemSlots); assert.deepEqual(r.s.exportProfile(), first.exportProfile());
  assert.deepEqual(r.detail.persisted_keys, [m.saves.slotKey(m.saves.RUN_SLOT)]);
  assert.ok(r.executed.every(i => corpus.sites.some(c => JSON.stringify(c) === JSON.stringify(i))));
});
test('wrong answers earn the real failure popup and callback for all four applicable minis', () => {
  for (const id of [2, 4, 5, 6]) {
    const r = stepContinuation(m, minis.get(id), { kind: 'mini-wrong-confirm', id });
    assert.equal(r.detail.result.outcome, 'failure'); assert.equal(r.detail.result.successFlag, null);
    assert.deepEqual(r.detail.inputs, [{ type: 'confirm' }, { type: 'confirm' }, { type: 'confirm' }]);
    assert.ok(r.executed.length > 0);
  }
});
test('cancel returns only from slate; unsupported cancels cannot fabricate results', () => {
  for (const [id, s] of minis) {
    const r = stepContinuation(m, s, { kind: 'mini-cancel', id });
    if (id === 3) assert.equal(r.detail.result.outcome, 'return');
    else { assert.equal(r.detail.result, null); assert.equal(choiceStateKey(r.s), choiceStateKey(s)); }
  }
});
test('mini success is earned through the maintained actual-input plan, including ID6', () => {
  for (const [id, s] of minis) {
    const r = stepContinuation(m, s, { kind: 'mini-solve', id, plan: miniPlans.get(id) });
    assert.equal(r.detail.result.outcome, id === 3 ? 'return' : 'success');
    assert.ok(r.detail.inputs.length > 1); assert.ok(!r.detail.inputs.some(i => i.type === 'setDigits'));
  }
});
test('room timeout requires an earned running clock and a genuine retry is observed', () => {
  assert.ok(!boundaryActions(m, first, miniPlans).some(a => a.kind === 'room-timeout'));
  assert.throws(() => stepContinuation(m, first, { kind: 'room-timeout' }), /never started/);
  const seed = [...minis.values()].find(s => s.game.timer.running && s.game.timer.minutes > 0);
  assert.ok(seed); const r = stepContinuation(m, seed, { kind: 'mini-timeout', id: seed.pendingRequest.id });
  assert.equal(r.detail.result.outcome, 'timeout'); assert.equal(r.s.wait, 'gameover');
  const retry = stepContinuation(m, r.s, { kind: 'gameover-resolve', id: 0 });
  assert.equal(retry.s.mapId, 16); assert.ok(retry.executed.length);
});
test('observer restores the prototype after invalid inputs and busy-save rejection', () => {
  const execute = m.core.GameSession.prototype.execute;
  for (const [seed, action] of [[first, { kind: 'inject', map: 109 }], [minis.get(0), { kind: 'save-load' }], [minis.get(0), { kind: 'mini-cancel', id: 6 }]]) {
    assert.throws(() => stepContinuation(m, seed, action)); assert.equal(m.core.GameSession.prototype.execute, execute);
  }
});
test('two real consecutive inspect inputs preserve the original seed and execute only original sites', () => {
  const before = choiceStateKey(first), a = earnedActions(m, first).find(a => a.kind === 'inspect');
  const one = stepContinuation(m, first, a); drainStory(one.s);
  const next = earnedActions(m, one.s).find(a => a.kind === 'inspect'); assert.ok(next);
  const two = stepContinuation(m, one.s, next);
  assert.equal(choiceStateKey(first), before); assert.ok(two.executed.length);
});
test('only the real save API restores checkpoints; arbitrary state/teleport injection is absent', () => {
  const source = readFileSync(resolve(root, 'tools/rop-audit/rop1-earned-continuations-review.mjs'), 'utf8');
  assert.doesNotMatch(source, /\.enterMap\(|\.loadMap\(|setSwitch\w*\(|insertItem\(|\.deserialize\(|\.importCheckpoint\(/);
  assert.match(source, /m\.saves\.saveGame\(/); assert.match(source, /m\.saves\.loadGame\(/);
  assert.match(source, /full_pack_parity: 'NOT_PROVEN'/);
});
test('CLI rejects bad or duplicate options and existing evidence paths', () => {
  const tool = resolve(root, 'tools/rop-audit/rop1-earned-continuations-review.mjs');
  for (const args of [['--output', tool], ['--root'], ['--root', '.', '--root', '.'], ['--maps', '0,'], ['--max-actions', '0'], ['--bad'], ['--boundaries-only', '--boundaries-only']]) {
    assert.equal(spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8', windowsHide: true }).status, 2);
  }
});
});

// --- tests/rop-audit-rop1-empty-noevent.test.js ---
await __suiteDescribe("rop-audit-rop1-empty-noevent", async () => {
const root = resolve(__TESTS_DIR, '..');
const fixture = (async () => {
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m);
  // Unit-test doubles are NOT native evidence; the CLI obtains new ARM outputs.
  // Rows use the real post-QA-05 matched inputs: the native contact model
  // equals the native rect (equal: true), including zero extents for the
  // historical targets. Selection must not rely on a mismatch flag.
  const geometry = { original_map_digest: corpus.raw_map_digest, rows: collisionCases(m, corpus, m.mapsJson.maps.map(m => m.id)).map(c => {
    const k = `${c.map}/${c.index}/${c.motion}`, empty = TARGET_KEYS.includes(k), p = m.mapsJson.maps.find(m => m.id === c.map).sprites[c.index];
    return { ...c, equal: true, native_zero_extent: empty, native: empty ? { x: p.x, y: p.y, w: 0, h: 0 } : { x: 33, y: 129, w: -1, h: -1 } };
  }) };
  const records = readAssetVfs(readPack1ApkMember(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk')), 'assets/data.vfs.mp3'));
  const selected = selectEmptyNoevents(m, corpus, geometry, records), cases = selected.map(c => isolationFixture(m, c));
  return { m, corpus, geometry, records, selected, cases };
})();
function fakeNative(cases) {
  let ci = -1, c, visible, x, y;
  const result = { status: 'CALLS_RETURNED', calls: [], observations: [], observed_calls: [] };
  for (const cmd of emptyNoeventCommands(cases)) {
    if (cmd.read) {
      const buf = Buffer.alloc(cmd.read.size);
      for (const [i, p] of c.map_record.sprites.entries()) {
        const at = i * 44; buf.writeInt16LE(p.x, at); buf.writeInt16LE(p.y, at + 2); buf.writeInt32LE(p.resourceId, at + 4);
        buf[at + 16] = Number(visible && i === c.index); buf.writeInt32LE(p.eventId ?? -999, at + 28);
        if (i === c.index) buf.writeInt32LE(c.motion, at + 36);
      }
      result.observations.push({ read: cmd.read, hex: buf.toString('hex') }); continue;
    }
    const args = cmd.args ?? []; let r0 = 0;
    if (cmd.call === 'onMsgLoadMap') c = cases[++ci];
    if (cmd.call === 'Objects_setShow' && args[0] === 5 && args[1] === c.index) visible = args[2] === 1;
    if (cmd.call === 'Cursor_moveDirectX') x = args[0];
    if (cmd.call === 'Cursor_moveDirectY') y = args[0];
    if (COLLISION_CALLS.includes(cmd.call)) r0 = (args[0] === 5 ? c.native : c.zone)[['x', 'y', 'w', 'h'][COLLISION_CALLS.indexOf(cmd.call)]];
    if (cmd.call === 'checkCollision') r0 = Number(c.lane === 'known-blocker-control');
    if (cmd.call === 'getCursorX') r0 = x;
    if (cmd.call === 'getCursorY') r0 = y;
    if (cmd.call === 'getCursorColX') r0 = x - 4;
    if (cmd.call === 'getCursorColY') r0 = y - 4;
    if (cmd.call === 'getCursorColW' || cmd.call === 'getCursorColH') r0 = 14;
    if (cmd.call === 'Cursor_getCurEvtNum') r0 = visible && c.lane === 'known-blocker-control' ? -999 : ZONE_EVENT;
    r0 >>>= 0;
    result.calls.push({ name: cmd.call, args, args_at_return: [r0, 0, 0, 0] }); result.observations.push({ call: cmd.call, r0 });
  }
  return result;
}
test('all 16 unresolved cases are tied to complete 0/1-frame original records, with a separate negative-extent blocker', async () => {
  const { selected } = await fixture;
  assert.deepEqual(selected.filter(c => c.lane === 'empty-target').map(c => c.key), TARGET_KEYS);
  assert.equal(selected.filter(c => c.resource_proof.frame_count === 0).length, 6);
  assert.equal(selected.filter(c => c.lane === 'empty-target' && c.resource_proof.frame_count === 1).length, 10);
  assert.equal(selected.at(-1).key, '32/3/0'); assert.deepEqual([selected.at(-1).native.w, selected.at(-1).native.h], [-1, -1]);
  // Post-QA-05 matched geometry: contact model and native rect agree
  // (zero extents), while the separate legacy generic sampling rect that
  // the historical probe samples around stays positive.
  for (const c of selected.filter(x => x.lane === 'empty-target')) {
    assert.equal(c.equal, true, `${c.key} must be a matched contact row`);
    assert.equal(c.native_zero_extent, true);
    assert.ok(c.native.w === 0 || c.native.h === 0);
    assert.ok(c.model && (c.model.w === 0 || c.model.h === 0), `${c.key} contact model must be zero-extent`);
    assert.equal(c.model_mode, 'native-contact-empty-sequence');
    assert.ok(c.generic_model && c.generic_model.w > 0 && c.generic_model.h > 0, `${c.key} legacy generic rect must be positive`);
    assert.notDeepEqual(c.generic_model, c.model);
  }
  assert.equal(selected.at(-1).equal, true);
});
test('matched equal:true zero rows that lose any verified seal fail closed', async () => {
  const { m, corpus, geometry, records } = await fixture;
  const targetKey = TARGET_KEYS[0];
  const mutateTarget = fn => {
    const copy = structuredClone(geometry), row = copy.rows.find(r => `${r.map}/${r.index}/${r.motion}` === targetKey);
    assert.ok(row); fn(row); return copy;
  };
  // A historical-style mismatch flag is no longer acceptable input.
  assert.throws(() => selectEmptyNoevents(m, corpus, mutateTarget(r => { r.equal = false; }), records));
  assert.throws(() => selectEmptyNoevents(m, corpus, mutateTarget(r => { r.native_zero_extent = false; }), records));
  assert.throws(() => selectEmptyNoevents(m, corpus, mutateTarget(r => { r.native = { ...r.native, w: 5, h: 5 }; }), records));
  assert.throws(() => selectEmptyNoevents(m, corpus, mutateTarget(r => { r.model = { ...r.model, w: 24, h: 24 }; }), records), /Geometry drift/);
  assert.throws(() => selectEmptyNoevents(m, corpus, mutateTarget(r => { r.model_mode = 'explicit-current-frame'; }), records), /Geometry drift/);
  const { cases } = await fixture;
  assert.throws(() => isolationFixture(m, { ...cases[0], generic_model: { x: 0, y: 0, w: 0, h: 0 } }));
  assert.throws(() => isolationFixture(m, { ...cases[0], generic_model: null }));
});
test('legacy generic model reproduces the pre-QA-05 frame-0 union, fallback and radius paths separately from contact geometry', async () => {
  const { m } = await fixture;
  const present = (x, y, width, height) => ({ present: true, x, y, width, height });
  const absentRect = { present: false };
  const seq = frames => ({ frameCount: frames.length, frames });
  const frame = (a, b = absentRect) => ({ directions: [{ collisionA: a, collisionB: b }, { collisionA: absentRect, collisionB: absentRect }, { collisionA: absentRect, collisionB: absentRect }, { collisionA: absentRect, collisionB: absentRect }] });
  const moduleFor = (sequences) => ({
    ...m,
    mapsJson: { maps: [{ id: 24, sprites: [{ resourceId: 7, x: 100, y: 80 }] }] },
    sprites: new Map([[m.actions.mapSpriteName(7), { parsed: { sequences } }]]),
  });
  const at = (mod, motion) => ({ map: 24, index: 0, resource: 7, motion });
  // Secondary-only: B present, A absent -> generic union is the B rect.
  const secondary = moduleFor([seq([frame(absentRect, present(0, 0, 50, 50))])]);
  assert.deepEqual(legacyGenericCollisionModel(secondary, at(secondary, 0)), { x: 100, y: 80, w: 50, h: 50 });
  // Empty sequence: no frame -> sequence-0 fallback is also empty -> radius.
  const emptyMod = moduleFor([{ frameCount: 0, frames: [] }]);
  assert.deepEqual(legacyGenericCollisionModel(emptyMod, at(emptyMod, 0)), { x: 88, y: 68, w: 24, h: 24 });
  // Explicit frame with every rect absent: generic model is null (no union).
  const allAbsent = moduleFor([seq([frame(absentRect)])]);
  assert.equal(legacyGenericCollisionModel(allAbsent, at(allAbsent, 0)), null);
});
test('actual web selection passes the supplied zone with the eventless sprite shown or hidden', async () => {
  const { cases } = await fixture;
  assert.equal(cases.length, 17); assert.ok(cases.every(c => c.points.length === 9));
  assert.ok(cases.flatMap(c => c.points).every(p => p.model_shown.eventId === ZONE_EVENT && p.model_hidden.eventId === ZONE_EVENT));
  assert.ok(cases.every(c => c.points.every(p => p.world.x >= c.cursor_bounds.min_x && p.world.x <= c.cursor_bounds.max_x
    && p.world.y >= c.cursor_bounds.min_y && p.world.y <= c.cursor_bounds.max_y)));
});
test('CPU fixtures use original setup and full selection, never patch code or dispatch a synthetic story', async () => {
  const { cases } = await fixture, commands = emptyNoeventCommands(cases.slice(0, 4));
  assert.equal(commands.filter(c => c.call === 'Cursor_CheckObject').length, 72);
  assert.ok(commands.every(c => !c.write && !c.watch && c.call !== 'Cursor_doingOkKey'));
  assert.throws(() => emptyNoeventCommands([])); assert.throws(() => emptyNoeventCommands(cases.slice(0, 5)));
});
test('complete observations distinguish zero-size non-occlusion and known blocking control', async () => {
  const { cases } = await fixture, chosen = [cases[0], cases.at(-1)], rows = compareEmptyNoevents(chosen, fakeNative(chosen));
  assert.ok(rows.flatMap(r => r.states.flatMap(s => s.points)).every(p => p.contract_equal));
  assert.equal(rows[0].states.flatMap(s => s.points).filter(p => !p.model_equal).length, 0);
  assert.equal(rows[1].states.flatMap(s => s.points).filter(p => !p.model_equal).length, 9);
});
test('missing, duplicate, reordered and unexpected trace records fail closed', async () => {
  const { cases } = await fixture, chosen = [cases[0]];
  for (const mutate of [n => n.calls.pop(), n => n.observations.reverse(), n => n.observations.push(n.observations.at(-1)),
    n => n.observed_calls.push({ name: 'Cursor_doingOkKey' }), n => { n.status = 'INCOMPLETE'; },
    n => { n.calls[0].args_at_return[0] = NaN; n.observations[0].r0 = NaN; }]) {
    const native = fakeNative(chosen); mutate(native); assert.throws(() => compareEmptyNoevents(chosen, native));
  }
});
test('actual object resource, event, visibility and motion must match supplied state', async () => {
  const { cases } = await fixture, chosen = [cases[0]];
  for (const offset of [4, 16, 28, 36]) {
    const native = fakeNative(chosen), read = native.observations.find(o => o.read), b = Buffer.from(read.hex, 'hex');
    b[chosen[0].index * 44 + offset] ^= 1; read.hex = b.toString('hex'); assert.throws(() => compareEmptyNoevents(chosen, native));
  }
});
test('an unexpected selected event remains a mismatch rather than being forced into a pass', async () => {
  const { cases } = await fixture, chosen = [cases[0]], native = fakeNative(chosen);
  native.calls.find(c => c.name === 'Cursor_getCurEvtNum').args_at_return[0] = 123;
  native.observations.find(c => c.call === 'Cursor_getCurEvtNum').r0 = 123;
  assert.equal(compareEmptyNoevents(chosen, native)[0].states[0].points[0].contract_equal, false);
});
test('duplicate geometry keys, modified raw resources and unsupported later frames cannot close the domain', async () => {
  const { m, corpus, geometry, records } = await fixture;
  const duplicate = structuredClone(geometry); duplicate.rows.push(duplicate.rows[0]); assert.throws(() => selectEmptyNoevents(m, corpus, duplicate, records));
  const bytes = records.map(r => ({ ...r, bytes: Buffer.from(r.bytes) })), target = bytes.find(r => r.sha256 === m.sprites.get('os/_SPR_ANI_01').sha256);
  target.bytes[6] = 0; assert.throws(() => selectEmptyNoevents(m, corpus, geometry, bytes));
  const sprites = new Map(m.sprites), def = structuredClone(sprites.get('os/_SPR_ANI_01'));
  def.parsed.sequences[0].frames.push(structuredClone(def.parsed.sequences[0].frames[0])); sprites.set(def.name, def);
  assert.throws(() => selectEmptyNoevents({ ...m, sprites }, corpus, geometry, records));
});
test('native zero-extent and motion-indexed getter contracts are hash-pinned', () => {
  const bytes = readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'));
  assert.equal(emptyNoeventContract(bytes).spans.length, 5); const bad = Buffer.from(bytes); bad[0] ^= 1;
  assert.throws(() => emptyNoeventContract(bad));
});
});
