import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');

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
