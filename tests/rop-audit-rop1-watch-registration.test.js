import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');

// Compile only the actual watch/require_function and StoryDriver.call ASTs.
// No module imports, Unicorn engine, APK/guest, game replay or native callback
// executes. Fake hook emission is an observer contract test, not route proof.
const program = String.raw`
import ast, copy, json, sys
from pathlib import Path
root, group = Path(sys.argv[1]), sys.argv[2]
BASE, UC_HOOK_CODE, UC_ARM_REG_LR = 0x10000000, 1, 2

def method_tree(relative, owner, name):
    tree = ast.parse((root / relative).read_text(encoding='utf8'))
    cls = next(n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == owner)
    return copy.deepcopy(next(n for n in cls.body if isinstance(n, ast.FunctionDef) and n.name == name))

watch = method_tree('tools/rop-audit/rop1_native_cpu.py', 'NativePack1', 'watch')
require_function = method_tree('tools/rop-audit/rop1_native_cpu.py', 'NativePack1', 'require_function')
story_call = method_tree('tools/rop-audit/rop1_native_story_cpu.py', 'StoryDriver', 'call')
namespace = dict(BASE=BASE, UC_HOOK_CODE=UC_HOOK_CODE, UC_ARM_REG_LR=UC_ARM_REG_LR)
def compiled(method):
    target = ast.fix_missing_locations(ast.Module(body=[method], type_ignores=[]))
    values = dict(namespace)
    exec(compile(target, '<actual-source-method-only>', 'exec'), values)
    return values[method.name]

class FakeCPU:
    def __init__(self):
        self.hooks, self.caches, self.stops = [], [], 0
        self.add_failure = self.cache_failure = False
    def hook_add(self, kind, callback, *, begin, end):
        assert kind == UC_HOOK_CODE and begin == end
        if self.add_failure: raise RuntimeError('fake hook-add failure')
        self.hooks.append((begin, callback))
        return len(self.hooks)
    def ctl_remove_cache(self, begin, end):
        self.caches.append((begin, end))
        if self.cache_failure: raise RuntimeError('fake cache failure')
    def reg_read(self, register):
        assert register == UC_ARM_REG_LR
        return BASE + 0x540
    def emu_stop(self): self.stops += 1
    def emit(self, address):
        for start, callback in list(self.hooks):
            if start == address: callback(self, address, 4, None)

class Native:
    watch, require_function = compiled(watch), compiled(require_function)
    def __init__(self):
        self.cpu = FakeCPU()
        self.symbols = {'MiniGame_Finalize': BASE + 0x10, 'MiniGame_ExitMiniGame': BASE + 0x20,
                        'MiniGame_LoadMiniGame': BASE + 0x30, 'MiniGame_Initialize': BASE + 0x40,
                        'Other': BASE + 0x50, 'Alias': BASE + 0x10, '_data': BASE + 0x60}
        self.symbol_info = {name: ('STT_FUNC', 4) for name in self.symbols}
        self.symbol_info['_data'] = ('STT_OBJECT', 4)
        self.hooks, self.observed_calls, self.calls, self.arg_reads = [], [], [], []
        self.failure, self.clock_ms, self.current_args, self.events = None, 100000, list(range(12)), []
    def args(self, count):
        assert count == 12
        self.arg_reads.append(count)
        return list(self.current_args)
    def commands(self, commands, observations, limits):
        assert limits == {'count': 0, 'timeout_ms': 30000}
        assert len(commands) == 1 and set(commands[0]) == {'call', 'args'}
        self.calls.append(dict(name=commands[0]['call'], args=commands[0]['args']))
        for name, args in self.events:
            self.current_args = list(args)
            self.cpu.emit(self.symbols[name])
        observations.append({'call': commands[0]['call'], 'r0': 7})

def raises(kind, text, fn):
    try: fn()
    except kind as error: assert text in str(error), (text, error)
    else: raise AssertionError('Expected rejection: ' + text)

# Literal original pre-fix watch: negative control must reproduce two receipts
# from two registered callbacks for one fake function-entry emission.
def baseline_watch(self, name):
    self.require_function(name)
    address = self.symbols[name]
    def hook(cpu, pc, size, user):
        if len(self.observed_calls) >= 100000:
            self.failure = 'Observer budget exceeded'
            cpu.emu_stop()
            return
        self.observed_calls.append({'name': name, 'args': self.args(12),
                                    'return_to': cpu.reg_read(UC_ARM_REG_LR) - BASE})
    self.hooks.append(self.cpu.hook_add(UC_HOOK_CODE, hook, begin=address, end=address))
    self.cpu.ctl_remove_cache(BASE, BASE + 0x100000)

if group == 'duplicate':
    baseline = Native()
    baseline_watch(baseline, 'MiniGame_Finalize')
    baseline_watch(baseline, 'MiniGame_Finalize')
    baseline.cpu.emit(baseline.symbols['MiniGame_Finalize'])
    assert len(baseline.hooks) == len(baseline.cpu.caches) == len(baseline.observed_calls) == 2
    assert baseline.observed_calls[0] == baseline.observed_calls[1]
    raises(AssertionError, '', lambda: (_ for _ in ()).throw(AssertionError()) if len(baseline.observed_calls) != 1 else None)
    n = Native()
    # Original run_wall stage's real static MINI_WATCHES list, then the saved
    # nextcycle duplicate Finalize request. This is not execution of that route.
    wall_tree = ast.parse((root / 'tools/rop-audit/rop1_native_wall_story_cpu.py').read_text(encoding='utf8'))
    names = ast.literal_eval(next(x.value for x in wall_tree.body if isinstance(x, ast.Assign)
        and any(isinstance(t, ast.Name) and t.id == 'MINI_WATCHES' for t in x.targets)))
    for i, name in enumerate(names):
        n.symbols.setdefault(name, BASE + 0x100 + i * 4)
        n.symbol_info[name] = ('STT_FUNC', 4)
        n.watch(name)
    count = len(n.hooks)
    n.watch('MiniGame_Finalize')
    n.watch('MiniGame_Finalize', argument_count=12, callback=None)
    assert len(n.hooks) == len(n.cpu.caches) == count == len(names)
    n.cpu.emit(n.symbols['MiniGame_Finalize'])
    assert n.observed_calls == [{'name': 'MiniGame_Finalize', 'args': list(range(12)), 'return_to': 0x540}]
elif group == 'repeated':
    n = Native(); n.watch('MiniGame_Finalize')
    n.cpu.emit(n.symbols['MiniGame_Finalize'])
    n.watch('MiniGame_Finalize')
    n.cpu.emit(n.symbols['MiniGame_Finalize'])
    assert len(n.observed_calls) == 2 and n.observed_calls[0] == n.observed_calls[1]
    assert n.arg_reads == [12, 12] and n.cpu.caches == [(BASE, BASE + 0x100000)]
    assert len(n.observed_calls) != 1  # no payload/call/frame dedup or validator relaxation
elif group == 'isolation':
    a, b = Native(), Native()
    for n in (a, b): n.watch('MiniGame_Finalize'); n.watch('MiniGame_Finalize')
    assert a._watch_registrations is not b._watch_registrations
    a.watch('Other'); a.watch('Alias')
    a.cpu.emit(a.symbols['MiniGame_Finalize'])
    a.cpu.emit(a.symbols['Other'])
    b.cpu.emit(b.symbols['MiniGame_Finalize'])
    assert [r['name'] for r in a.observed_calls] == ['MiniGame_Finalize', 'Alias', 'Other']
    assert [r['name'] for r in b.observed_calls] == ['MiniGame_Finalize']
    assert len(a.hooks) == 3 and len(b.hooks) == 1
elif group == 'conflicts':
    n = Native(); n.watch('MiniGame_Finalize')
    for count in (0, 8, 13, True, 12.0, '12'):
        raises(ValueError, 'Conflicting native watcher request', lambda count=count: n.watch('MiniGame_Finalize', argument_count=count))
    raises(ValueError, 'Conflicting native watcher request', lambda: n.watch('MiniGame_Finalize', callback=lambda *a: None))
    original = n._watch_registrations['MiniGame_Finalize']
    for contract in ((original[0] + 4, 12, original[2]), (original[0], 8, original[2]),
                     (original[0], 12, 'different-callback-contract')):
        n._watch_registrations['MiniGame_Finalize'] = contract
        raises(ValueError, 'Conflicting native watcher registration', lambda: n.watch('MiniGame_Finalize'))
    n._watch_registrations['MiniGame_Finalize'] = original
    n.symbols['MiniGame_Finalize'] += 4
    raises(ValueError, 'Conflicting native watcher registration', lambda: n.watch('MiniGame_Finalize'))
    assert len(n.hooks) == len(n.cpu.caches) == 1 and n.observed_calls == []
elif group == 'failure':
    n = Native()
    for name in ('Unknown', '_data'):
        raises(ValueError, 'non-function', lambda name=name: n.watch(name))
    assert not hasattr(n, '_watch_registrations') and n.hooks == []
    n._watch_registrations = []
    raises(ValueError, 'Invalid native watcher registry', lambda: n.watch('Other'))
    for failure in ('add_failure', 'cache_failure'):
        n = Native(); setattr(n.cpu, failure, True)
        raises(RuntimeError, 'fake ', lambda: n.watch('MiniGame_Finalize'))
        before = (len(n.hooks), len(n.cpu.hooks), len(n.cpu.caches))
        assert n._watch_registrations['MiniGame_Finalize'] is None
        setattr(n.cpu, failure, False)
        raises(ValueError, 'Conflicting native watcher registration', lambda: n.watch('MiniGame_Finalize'))
        assert (len(n.hooks), len(n.cpu.hooks), len(n.cpu.caches)) == before
elif group == 'budget':
    class SizedLog:
        def __init__(self, count): self.count, self.last = count, None
        def __len__(self): return self.count
        def append(self, row): self.count += 1; self.last = row
    nodes = [x for x in ast.walk(watch) if isinstance(x, ast.Constant) and type(x.value) is int and x.value == 100000]
    assert len(nodes) == 1
    # Existing bounded adapter's exact literal-only cap derivation, fake-only.
    for cap in (100000, 200000):
        method = copy.deepcopy(watch)
        for x in ast.walk(method):
            if isinstance(x, ast.Constant) and type(x.value) is int and x.value == 100000: x.value = cap
        n = Native(); n.watch = compiled(method).__get__(n, Native)
        n.observed_calls = SizedLog(cap - 1)
        n.watch('MiniGame_Finalize'); n.watch('MiniGame_Finalize')
        n.cpu.emit(n.symbols['MiniGame_Finalize'])
        assert len(n.observed_calls) == cap and n.failure is None and n.cpu.stops == 0
        assert n.observed_calls.last == {'name': 'MiniGame_Finalize', 'args': list(range(12)), 'return_to': 0x540}
        n.cpu.emit(n.symbols['MiniGame_Finalize'])
        assert len(n.observed_calls) == cap and n.failure == 'Observer budget exceeded' and n.cpu.stops == 1
        assert n.arg_reads == [12] and len(n.hooks) == len(n.cpu.caches) == 1
elif group == 'binding':
    class Driver:
        call = compiled(story_call)
        def __init__(self, native):
            self.native, self.observations = native, []
            self.phase, self.frame = 'wrong', 8
    n = Native(); d = Driver(n)
    for name in ('MiniGame_LoadMiniGame', 'MiniGame_Initialize', 'MiniGame_ExitMiniGame', 'MiniGame_Finalize'):
        n.watch(name); n.watch(name)
    for index, success in enumerate((0, 1)):
        d.phase, d.frame = ('wrong' if not success else 'success'), 8 + index
        n.events = [('MiniGame_LoadMiniGame', [6] + [0] * 11), ('MiniGame_Initialize', [0] * 12)]
        assert d.call('MainFrame_Process') == 7
        n.events = [('MiniGame_ExitMiniGame', [success] + [0] * 11), ('MiniGame_Finalize', [0] * 12)]
        assert d.call('MainFrame_Render') == 7
    for i, row in enumerate(n.observed_calls):
        assert row['driver_call_index'] == i // 2 and row['frame'] == 8 + i // 4
        assert row['phase'] == ('wrong' if i < 4 else 'success') and row['clock_ms'] == 100000
    def census(rows, calls):
        groups = {name: [r for r in rows if r['name'] == name] for name in n.symbols if name != '_data'}
        assert all(len(groups[name]) == 2 for name in ('MiniGame_LoadMiniGame', 'MiniGame_Initialize', 'MiniGame_ExitMiniGame', 'MiniGame_Finalize'))
        assert [r['args'][0] for r in groups['MiniGame_LoadMiniGame']] == [6, 6]
        assert [r['args'][0] for r in groups['MiniGame_ExitMiniGame']] == [0, 1]
        assert all(calls[r['driver_call_index']]['name'] == 'MainFrame_Render' for r in groups['MiniGame_ExitMiniGame'])
    census(n.observed_calls, n.calls)
    altered = copy.deepcopy(n.observed_calls); altered.pop()
    raises(AssertionError, '', lambda: census(altered, n.calls))
    altered = copy.deepcopy(n.observed_calls); altered.append(copy.deepcopy(altered[-1]))
    raises(AssertionError, '', lambda: census(altered, n.calls))
    altered = copy.deepcopy(n.observed_calls); next(r for r in altered if r['name'] == 'MiniGame_ExitMiniGame')['args'][0] = 1
    raises(AssertionError, '', lambda: census(altered, n.calls))
    calls = copy.deepcopy(n.calls); calls[1]['name'] = 'MainFrame_Process'
    raises(AssertionError, '', lambda: census(n.observed_calls, calls))
else:
    raise AssertionError('unknown test group')
print(json.dumps({'group': group, 'status': 'PASS', 'guest_executions': 0}))
`;

function run(group) {
  const result = spawnSync(process.execPath, [resolve(root, 'scripts/run-python.mjs'), '-B', '-I', '-c', program, root, group],
    { encoding: 'utf8', windowsHide: true, timeout: 30000, maxBuffer: 1024 * 1024 });
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.deepEqual(JSON.parse(result.stdout), { group, status: 'PASS', guest_executions: 0 });
}

test('watch registration detects the original double hook and registers the earned/continuation symbol once', () => run('duplicate'));
test('two real entry emissions retain two equal receipts with unchanged args, LR and late-hook invalidation', () => run('repeated'));
test('watchers isolate different CPU instances and preserve different symbols including same-address aliases', () => run('isolation'));
test('watchers explicitly reject conflicting argument counts, callback contracts and changed addresses', () => run('conflicts'));
test('unknown/data symbols and partial hook/cache failures stay fail-closed without retry or success registration', () => run('failure'));
test('actual watch cap and literal-only bounded cap retain stop-before-record behavior', () => run('budget'));
test('actual StoryDriver call binding retains strict two-generation counts and rejects missing/repeated/wrong-owned exits', () => run('binding'));
