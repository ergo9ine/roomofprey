import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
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
