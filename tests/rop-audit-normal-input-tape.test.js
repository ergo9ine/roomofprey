// Synthetic DOM/actual platform RAF queue only. No app, VM, Canvas, native
// guest, source fingerprint, browser or game/controller is executed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { parse } from 'acorn';
import { enhanceNormalDom, createSharedFrameQueue, dispatchFocusedKey } from '../tools/rop-audit/rop1-normal-dom.mjs';
import { NORMAL_INPUT_TAPE_LIMITS, NORMAL_INPUT_KEY_TUPLES, validateFocusedKeyTape, replayFocusedKeyPair,
  replayFocusedKeyTape } from '../tools/rop-audit/rop1-normal-input-tape.mjs';

const enter = () => ({ key: 'Enter', code: 'Enter', hold_pulses: 1 });
function fixture() {
  class El {
    constructor(tag) {
      this.tagName = tag.toUpperCase(); this.id = ''; this.className = ''; this.style = {};
      this.children = []; this._parent = null; this._listeners = []; this._attrs = new Map(); this.disabled = false;
    }
    addEventListener(type, fn) { this._listeners.push({ type, fn }); }
    removeEventListener(type, fn) { this._listeners = this._listeners.filter(row => row.type !== type || row.fn !== fn); }
  }
  const document = { createElement: tag => new El(tag) }, window = {}, observations = [], captures = [], inputs = [], trace = [], pulses = [];
  const dom = enhanceNormalDom({ support: { El }, dom: { document, window } }, row => observations.push(row));
  const original = dom.create('button', 'original'), next = dom.create('button', 'next'); original.focus();
  let now = 100000, flushes = 0, frames = 0;
  const control = { capture: null, flush: null, frame: null, pulse: null };
  const clock = { now: () => now, advance(value) { assert.ok(value > now); now = value; } };
  const queue = createSharedFrameQueue({ clock, observe: row => observations.push(row) });
  const callback = time => { frames++; trace.push('raf:' + time); control.frame?.(frames); queue.appRequest(callback); };
  queue.appRequest(callback);
  const hooks = {
    capture(label) { captures.push(label); trace.push('capture:' + label); control.capture?.(label); },
    async flush() { flushes++; trace.push('flush:' + flushes); await control.flush?.(flushes); },
    async pulse(label) {
      assert.equal(queue.pending().length, 1, 'Only an actually registered RAF may be pulsed');
      trace.push('pulse:' + label); const executed = queue.pulse(clock.now() + 55); pulses.push(executed);
      await control.pulse?.(pulses.length); await hooks.flush(); hooks.capture(label);
    },
    observe(row) { observations.push(row); },
    delivered(row, context) { inputs.push({ index: inputs.length, pair: context?.pair_index ?? 1, label: context?.label ?? 'sample', clock_ms: clock.now(), ...row }); trace.push('input:' + row.type); },
  };
  const options = input => ({ document, label: 'sample', input, hooks });
  return { document, dom, original, next, observations, captures, inputs, trace, pulses, queue, hooks, control, clock, options,
    counts: () => ({ flushes, frames }) };
}
const withoutIds = value => JSON.parse(JSON.stringify(value, (key, child) => key === 'node_id' ? undefined : child));
async function legacyEnter(f) {
  const label = 'sample'; f.hooks.capture(label + '-before');
  for (const type of ['keydown', 'keyup']) {
    const delivered = dispatchFocusedKey(f.document, { type, key: 'Enter', code: 'Enter', repeat: false }, f.hooks.observe);
    f.hooks.delivered(delivered);
    if (type === 'keydown') { f.hooks.capture(label + '-pressed'); await f.hooks.flush(); f.hooks.capture(label + '-async'); await f.hooks.pulse(label + '-scheduled'); }
    else { f.hooks.capture(label + '-released'); await f.hooks.flush(); }
  }
}

test('module import is inert and leaves clock/RAF/DOM descriptors unchanged', () => {
  const moduleUrl = new URL('../tools/rop-audit/rop1-normal-input-tape.mjs', import.meta.url).href;
  const script = `import assert from 'node:assert/strict';
    Object.defineProperty(globalThis, 'document', { configurable:true, get(){throw Error('DOM accessed during import');} });
    Object.defineProperty(globalThis, 'requestAnimationFrame', { configurable:true, value(){throw Error('RAF during import');} });
    const names=['document','requestAnimationFrame','Date','performance','setTimeout'];
    const before=names.map(name=>Object.getOwnPropertyDescriptor(globalThis,name));
    const m=await import(${JSON.stringify(moduleUrl)});
    assert.deepEqual(names.map(name=>Object.getOwnPropertyDescriptor(globalThis,name)),before);
    assert.equal(typeof m.replayFocusedKeyPair,'function'); process.stdout.write('INERT');`;
  assert.equal(execFileSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8', windowsHide: true, cwd: process.cwd() }), 'INERT');
  const source = readFileSync(new URL('../tools/rop-audit/rop1-normal-input-tape.mjs', import.meta.url), 'utf8');
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  assert.deepEqual(ast.body.filter(n => n.type === 'ImportDeclaration').map(n => n.source.value), ['node:assert/strict', './rop1-normal-dom.mjs']);
});

test('frozen finite limits are helper limits, not changed game/profile budgets', () => {
  assert.deepEqual(NORMAL_INPUT_TAPE_LIMITS, { max_pairs: 256, max_hold_pulses: 120, max_total_hold_pulses: 4096, max_label_chars: 128 });
  assert.equal(Object.isFrozen(NORMAL_INPUT_TAPE_LIMITS), true);
  assert.throws(() => { NORMAL_INPUT_TAPE_LIMITS.max_pairs = Infinity; }, TypeError);
});

test('Enter/one pulse exactly preserves original captures, flushes, default click and input/lifecycle payloads', async () => {
  const old = fixture(), current = fixture(); let oldClicks = 0, currentClicks = 0;
  old.original.addEventListener('click', () => oldClicks++); current.original.addEventListener('click', () => currentClicks++);
  // Listener hashes are expected to differ for these distinct synthetic
  // closures; compare the dispatcher payload and execution sequence itself.
  await legacyEnter(old); const result = await replayFocusedKeyPair(current.options(enter()));
  assert.deepEqual(current.trace, old.trace); assert.deepEqual(current.captures, old.captures);
  assert.deepEqual(withoutIds(current.inputs), withoutIds(old.inputs));
  assert.deepEqual(withoutIds(current.observations.filter(r => r.phase?.startsWith('keyboard') || r.phase?.startsWith('default-enter'))),
    withoutIds(old.observations.filter(r => r.phase?.startsWith('keyboard') || r.phase?.startsWith('default-enter'))));
  assert.deepEqual(current.counts(), { flushes: 3, frames: 1 }); assert.equal(oldClicks, 1); assert.equal(currentClicks, 1);
  assert.deepEqual(result, { completed_pairs: 1, hold_pulses: 1 }); assert.equal(Object.isFrozen(result), true);
  assert.deepEqual(current.captures, ['sample-before', 'sample-pressed', 'sample-async', 'sample-scheduled', 'sample-released']);
  assert.deepEqual(Object.keys(current.inputs[0]), ['index', 'pair', 'label', 'clock_ms', 'type', 'key', 'code', 'target', 'active_after',
    'original_target_after', 'defaultPrevented', 'default_activation']);
});

test('literal held input runs precisely registered RAF callbacks without key repeat or direct clock/tick simulation', async () => {
  const f = fixture(), seen = []; f.document.addEventListener('keydown', e => seen.push([e.type, e.key, e.code, e.repeat]));
  f.document.addEventListener('keyup', e => seen.push([e.type, e.key, e.code, e.repeat]));
  await replayFocusedKeyPair(f.options({ key: '5', code: 'Digit5', hold_pulses: 3 }));
  assert.deepEqual(seen, [['keydown', '5', 'Digit5', false], ['keyup', '5', 'Digit5', false]]);
  assert.equal(f.counts().frames, 3); assert.equal(f.pulses.length, 3); assert.equal(f.clock.now(), 100165);
  assert.deepEqual(f.pulses.map(row => row.started), [[1], [2], [3]]);
  assert.deepEqual(f.pulses.map(row => row.ran.map(x => x.id)), [[1], [2], [3]]);
  assert.deepEqual(f.inputs.map(row => row.clock_ms), [100000, 100165]);
  assert.deepEqual(f.captures, ['sample-before', 'sample-pressed', 'sample-async', 'sample-scheduled-1', 'sample-scheduled-2', 'sample-scheduled-3', 'sample-released']);
});

test('keyup uses current focus while Enter default activation stays with its original keydown button', async () => {
  const f = fixture(), up = [], clicks = [];
  f.original.addEventListener('keydown', () => f.next.focus());
  f.original.addEventListener('keyup', () => up.push('original')); f.next.addEventListener('keyup', () => up.push('next'));
  f.original.addEventListener('click', () => clicks.push('original')); f.next.addEventListener('click', () => clicks.push('next'));
  await replayFocusedKeyPair(f.options(enter()));
  assert.deepEqual(up, ['next']); assert.deepEqual(clicks, ['original']);
  assert.equal(f.inputs[0].target.id, 'original'); assert.equal(f.inputs[1].target.id, 'next');
  assert.equal(f.inputs[0].default_activation.keydown_target.id, 'original'); assert.equal(f.inputs[1].default_activation.activated, false);
});

test('original target removal suppresses default click and keyup naturally falls back to body', async () => {
  const f = fixture(); let clicks = 0; f.original.addEventListener('keydown', () => f.original.remove());
  f.original.addEventListener('click', () => clicks++); await replayFocusedKeyPair(f.options(enter()));
  assert.equal(clicks, 0); assert.equal(f.inputs[0].default_activation.reason, 'original-target-disconnected');
  assert.equal(f.inputs[1].target.tag, 'BODY'); assert.equal(f.inputs[1].target.connected, true);
});

test('preventDefault preserves one genuine listener action and suppresses default Enter click', async () => {
  const f = fixture(); let actions = 0, clicks = 0;
  f.original.addEventListener('keydown', e => { actions++; e.preventDefault(); }); f.original.addEventListener('click', () => clicks++);
  await replayFocusedKeyPair(f.options(enter())); assert.equal(actions, 1); assert.equal(clicks, 0);
  assert.equal(f.inputs[0].defaultPrevented, true); assert.equal(f.inputs[0].default_activation.reason, 'prevented');
});

test('real capture listener ownership stops app bubble without invoking any private action API', async () => {
  const f = fixture(), seen = [];
  f.document.addEventListener('keydown', e => { seen.push('captured'); e.preventDefault(); e.stopPropagation(); }, { capture: true });
  f.document.addEventListener('keydown', () => seen.push('app-bubble')); f.original.addEventListener('keydown', () => seen.push('target'));
  await replayFocusedKeyPair(f.options({ key: '5', code: 'Digit5', hold_pulses: 1 })); assert.deepEqual(seen, ['captured']);
  assert.equal(f.inputs[0].defaultPrevented, true); assert.equal(f.inputs[0].default_activation.activated, false);
});

test('listener failure retains raw listener observations but creates no successful delivery, up or pulse', async () => {
  const f = fixture(), error = new Error('listener failure'); f.original.addEventListener('keydown', () => { throw error; });
  await assert.rejects(replayFocusedKeyPair(f.options(enter())), e => e === error);
  assert.deepEqual(f.captures, ['sample-before']); assert.equal(f.inputs.length, 0); assert.equal(f.counts().frames, 0);
  assert.ok(f.observations.some(row => row.phase === 'listener-after' && row.type === 'keydown'));
});

test('flush failure retains down and pressed frame with no retry, fabricated release or scheduled frame', async () => {
  const f = fixture(), error = new Error('flush failure'); f.control.flush = () => { throw error; };
  await assert.rejects(replayFocusedKeyPair(f.options(enter())), e => e === error);
  assert.deepEqual(f.inputs.map(row => row.type), ['keydown']); assert.deepEqual(f.captures, ['sample-before', 'sample-pressed']);
  assert.equal(f.pulses.length, 0); assert.equal(f.counts().frames, 0);
});

test('real RAF failure is preserved and cannot be replaced by a fake successful pulse or continuation', async () => {
  const f = fixture(), error = new Error('actual RAF failure'); f.control.frame = () => { throw error; };
  await assert.rejects(replayFocusedKeyPair(f.options({ key: '5', code: 'Digit5', hold_pulses: 3 })), e => e === error);
  assert.equal(f.counts().frames, 1); assert.equal(f.pulses.length, 0); assert.deepEqual(f.inputs.map(row => row.type), ['keydown']);
  assert.deepEqual(f.captures, ['sample-before', 'sample-pressed', 'sample-async']); assert.deepEqual(f.queue.pending(), []);
});

test('missing queued RAF fails instead of synthesizing a timer/frame/tick', async () => {
  const f = fixture(); f.queue.clear();
  await assert.rejects(replayFocusedKeyPair(f.options(enter())), /actually registered RAF/);
  assert.equal(f.clock.now(), 100000); assert.equal(f.counts().frames, 0); assert.deepEqual(f.inputs.map(row => row.type), ['keydown']);
});

test('already aborted tape has no captures, input or frame callbacks and preserves abort reason', async () => {
  const f = fixture(), abort = new AbortController(), reason = new Error('stop-before'); abort.abort(reason);
  await assert.rejects(replayFocusedKeyPair({ ...f.options(enter()), signal: abort.signal }), e => e === reason);
  assert.deepEqual(f.captures, []); assert.deepEqual(f.inputs, []); assert.equal(f.counts().frames, 0);
});

test('abort after down preserves partial input and never sends cleanup keyup or later pulses', async () => {
  const f = fixture(), abort = new AbortController(), reason = new Error('stop-in-flush'); f.control.flush = () => abort.abort(reason);
  await assert.rejects(replayFocusedKeyPair({ ...f.options(enter()), signal: abort.signal }), e => e === reason);
  assert.deepEqual(f.inputs.map(row => row.type), ['keydown']); assert.deepEqual(f.captures, ['sample-before', 'sample-pressed']);
  assert.equal(f.counts().frames, 0); assert.equal(f.counts().flushes, 1);
});

test('abort at pressed capture stops before starting asynchronous flush', async () => {
  const f = fixture(), abort = new AbortController(); f.control.capture = label => { if (label.endsWith('-pressed')) abort.abort(); };
  await assert.rejects(replayFocusedKeyPair({ ...f.options(enter()), signal: abort.signal }), { name: 'AbortError' });
  assert.equal(f.counts().flushes, 0); assert.equal(f.counts().frames, 0); assert.equal(f.inputs.length, 1);
});

test('abort inside second actual pulse retains those raw frames but sends no third pulse/up', async () => {
  const f = fixture(), abort = new AbortController(), reason = new Error('stop-in-frame'); f.control.frame = n => { if (n === 2) abort.abort(reason); };
  await assert.rejects(replayFocusedKeyPair({ ...f.options({ key: '5', code: 'Digit5', hold_pulses: 3 }), signal: abort.signal }), e => e === reason);
  assert.equal(f.counts().frames, 2); assert.equal(f.pulses.length, 2); assert.deepEqual(f.inputs.map(row => row.type), ['keydown']);
  assert.deepEqual(f.captures.slice(-2), ['sample-scheduled-1', 'sample-scheduled-2']);
});

test('finite tape compiles up front, runs in order and returns only completed pair/pulse counts', async () => {
  const f = fixture(), tape = [enter(), { key: '5', code: 'Digit5', hold_pulses: 2 }];
  const result = await replayFocusedKeyTape({ document: f.document, label: 'tape', tape, hooks: f.hooks });
  assert.deepEqual(f.inputs.map(row => [row.type, row.key]), [['keydown', 'Enter'], ['keyup', 'Enter'], ['keydown', '5'], ['keyup', '5']]);
  assert.deepEqual(f.captures, ['tape-1-before', 'tape-1-pressed', 'tape-1-async', 'tape-1-scheduled', 'tape-1-released',
    'tape-2-before', 'tape-2-pressed', 'tape-2-async', 'tape-2-scheduled-1', 'tape-2-scheduled-2', 'tape-2-released']);
  assert.deepEqual(result, { completed_pairs: 2, hold_pulses: 3 }); assert.equal(f.counts().frames, 3); assert.equal(Object.isFrozen(result), true);
  assert.deepEqual(f.inputs.map(row => [row.pair, row.label]), [[1, 'tape-1'], [1, 'tape-1'], [2, 'tape-2'], [2, 'tape-2']]);
});

test('pair context supplies frozen literal provenance without changing dispatch result fields', async () => {
  const f = fixture(), contexts = [], delivered = f.hooks.delivered, observe = f.hooks.observe;
  f.hooks.delivered = (row, context) => { contexts.push(context); assert.equal(Object.isFrozen(context), true); delivered(row, context); };
  f.hooks.observe = (row, context) => { assert.equal(Object.isFrozen(context), true); assert.equal(context.label, 'sample'); observe(row); };
  await replayFocusedKeyPair(f.options(enter()));
  assert.equal(contexts.length, 2); assert.equal(contexts[0], contexts[1]);
  assert.deepEqual(contexts[0], { label: 'sample', pair_index: 1, hold_pulses: 1 });
  assert.equal(Object.hasOwn(f.inputs[0], 'hold_pulses'), false); assert.equal(Object.hasOwn(f.inputs[0], 'pair_index'), false);
});

test('mutating caller tape during an await cannot change already compiled later inputs or hold duration', async () => {
  const f = fixture(), tape = [enter(), { key: '5', code: 'Digit5', hold_pulses: 2 }];
  f.control.flush = n => { if (n === 1) { tape[0].hold_pulses = 120; tape[1].key = 'Escape'; tape[1].code = 'Escape'; tape[1].hold_pulses = 120; tape.push(enter()); } };
  const result = await replayFocusedKeyTape({ document: f.document, label: 'tape', tape, hooks: f.hooks });
  assert.deepEqual(result, { completed_pairs: 2, hold_pulses: 3 }); assert.deepEqual(f.inputs.map(row => row.key), ['Enter', 'Enter', '5', '5']);
});

test('abort at completed first physical pair stops tape before next input and does not claim completion', async () => {
  const f = fixture(), abort = new AbortController(); f.control.capture = label => { if (label === 'tape-1-released') abort.abort(); };
  await assert.rejects(replayFocusedKeyTape({ document: f.document, label: 'tape', tape: [enter(), enter()], hooks: f.hooks, signal: abort.signal }), { name: 'AbortError' });
  assert.deepEqual(f.inputs.map(row => row.type), ['keydown', 'keyup']); assert.equal(f.counts().frames, 1);
  assert.equal(f.captures.some(label => label.startsWith('tape-2')), false);
});

for (const [name, input] of [
  ['zero', { ...enter(), hold_pulses: 0 }], ['negative', { ...enter(), hold_pulses: -1 }],
  ['fraction', { ...enter(), hold_pulses: 1.5 }], ['string', { ...enter(), hold_pulses: '1' }],
  ['boolean', { ...enter(), hold_pulses: true }], ['NaN', { ...enter(), hold_pulses: NaN }],
  ['infinite', { ...enter(), hold_pulses: Infinity }], ['above maximum', { ...enter(), hold_pulses: 121 }],
  ['unsafe integer', { ...enter(), hold_pulses: Number.MAX_SAFE_INTEGER + 1 }], ['unknown key', { ...enter(), key: 'x', code: 'KeyX' }],
  ['mismatched code', { ...enter(), code: 'Digit5' }], ['Space unsupported default', { ...enter(), key: ' ', code: 'Space' }],
  ['repeat injection', { ...enter(), repeat: true }], ['extra action callback', { ...enter(), action() {} }],
  ['missing field', { key: 'Enter', code: 'Enter' }], ['null input', null], ['array input', []],
]) test('invalid literal input rejected before side effects: ' + name, async () => {
  const f = fixture(); await assert.rejects(replayFocusedKeyPair(f.options(input)));
  assert.deepEqual(f.captures, []); assert.deepEqual(f.inputs, []); assert.equal(f.counts().frames, 0);
});

test('all and only the reviewed literal key/code pairs are accepted and compiled as frozen copies', () => {
  const pairs = [['Enter', 'Enter'], ['Escape', 'Escape'], ['i', 'KeyI'], ['ArrowLeft', 'ArrowLeft'],
    ['ArrowRight', 'ArrowRight'], ['ArrowUp', 'ArrowUp'], ['ArrowDown', 'ArrowDown'],
    ...Array.from({ length: 10 }, (_, i) => [String(i), 'Digit' + i]),
    ...Array.from({ length: 10 }, (_, i) => [String(i), 'Numpad' + i]),
    ['*', 'NumpadMultiply'], ['#', 'NumpadSubtract']];
  assert.deepEqual(NORMAL_INPUT_KEY_TUPLES, pairs);
  assert.equal(Object.isFrozen(NORMAL_INPUT_KEY_TUPLES), true);
  assert.equal(NORMAL_INPUT_KEY_TUPLES.every(Object.isFrozen), true);
  const tape = pairs.map(([key, code]) => ({ key, code, hold_pulses: 1 })), compiled = validateFocusedKeyTape(tape);
  assert.deepEqual(compiled, tape); assert.equal(Object.isFrozen(compiled), true);
  for (let i = 0; i < tape.length; i++) { assert.notEqual(compiled[i], tape[i]); assert.equal(Object.isFrozen(compiled[i]), true); }
  assert.equal(validateFocusedKeyTape([{ ...enter(), hold_pulses: 120 }])[0].hold_pulses, 120);
  assert.equal(validateFocusedKeyTape(Array.from({ length: 256 }, enter)).length, 256);
});

for (const [key, code] of NORMAL_INPUT_KEY_TUPLES) test('literal reviewed tuple delivered without native/action translation: ' + key + '/' + code, async () => {
  const f = fixture(), seen = [];
  f.document.addEventListener('keydown', e => seen.push([e.type, e.key, e.code, e.repeat]));
  f.document.addEventListener('keyup', e => seen.push([e.type, e.key, e.code, e.repeat]));
  await replayFocusedKeyPair(f.options({ key, code, hold_pulses: 2 }));
  assert.deepEqual(seen, [['keydown', key, code, false], ['keyup', key, code, false]]);
  assert.equal(f.pulses.length, 2); assert.equal(f.clock.now(), 100110);
  assert.equal(f.inputs[0].default_activation.activated, key === 'Enter');
});

test('key vocabulary does not introduce aliases, modifiers, Space defaults or arbitrary code mismatches', async () => {
  for (const [key, code] of [['5', 'Enter'], ['2', 'Digit8'], ['8', 'Digit2'], ['1', 'KeyI'],
    ['*', 'Digit8'], ['#', 'Digit3'], ['*', 'NumpadSubtract'], ['#', 'NumpadMultiply'],
    [' ', 'Space'], ['5', 'NumpadEnter'], ['I', 'KeyI'], ['m', 'KeyM']]) {
    const f = fixture(); await assert.rejects(replayFocusedKeyPair(f.options({ key, code, hold_pulses: 1 })), /Unreviewed key\/code tuple/);
    assert.deepEqual(f.inputs, []); assert.deepEqual(f.captures, []); assert.equal(f.pulses.length, 0);
  }
});

test('literal object getters, inherited fields, symbols and nonenumerable fields cannot execute or enter a tape', () => {
  let calls = 0; const getter = { ...enter() }; Object.defineProperty(getter, 'key', { enumerable: true, get() { calls++; return 'Enter'; } });
  const hidden = { ...enter() }; Object.defineProperty(hidden, 'code', { enumerable: false, value: 'Enter' });
  for (const value of [getter, hidden, Object.assign(Object.create({ extra: true }), enter()), Object.assign(Object.create(null), enter()),
    { ...enter(), [Symbol('callback')]: () => calls++ }]) assert.throws(() => validateFocusedKeyTape([value]));
  assert.equal(calls, 0);
});

test('dense bounded whole tape rejects holes/accessors/extras/overflow and invalid later rows before any input', async () => {
  const accessor = [enter()]; let reads = 0; Object.defineProperty(accessor, '0', { enumerable: true, get() { reads++; return enter(); } });
  const extra = [enter()]; extra.action = () => reads++;
  const inherited = [enter()]; Object.setPrototypeOf(inherited, Object.create(Array.prototype));
  const invalid = [[], null, {}, new Array(1), accessor, extra, inherited, Array.from({ length: 257 }, enter),
    Array.from({ length: 35 }, () => ({ ...enter(), hold_pulses: 120 })), [enter(), { ...enter(), code: 'Fake' }]];
  for (const tape of invalid) {
    const f = fixture(); await assert.rejects(replayFocusedKeyTape({ document: f.document, label: 'tape', tape, hooks: f.hooks }));
    assert.deepEqual(f.captures, []); assert.deepEqual(f.inputs, []); assert.equal(f.counts().frames, 0);
  }
  assert.equal(reads, 0);
});

test('unknown replay capabilities, missing hooks, fake signal and accessor options fail before side effects', async () => {
  const f = fixture(), base = f.options(enter()); let getters = 0;
  const accessor = { ...base }; Object.defineProperty(accessor, 'input', { enumerable: true, get() { getters++; return enter(); } });
  const hookGetter = { ...f.hooks }; Object.defineProperty(hookGetter, 'pulse', { enumerable: true, get() { getters++; return () => {}; } });
  for (const options of [null, [], { ...base, state: {} }, { ...base, GameSession: {} }, { ...base, signal: { aborted: false } },
    { ...base, hooks: { ...f.hooks, tick() {} } }, { ...base, hooks: { ...f.hooks, pulse: null } },
    { ...base, hooks: hookGetter }, accessor, { ...base, [Symbol('action')]: () => {} }]) await assert.rejects(replayFocusedKeyPair(options));
  assert.equal(getters, 0); assert.deepEqual(f.captures, []); assert.deepEqual(f.inputs, []);
});

test('labels reject empty/injected/oversized names including generated tape labels before input', async () => {
  const f = fixture();
  for (const label of ['', 'a b', '<script>', 'a\n', 'x'.repeat(129), 1]) await assert.rejects(replayFocusedKeyPair({ ...f.options(enter()), label }));
  await assert.rejects(replayFocusedKeyTape({ document: f.document, label: 'x'.repeat(128), tape: [enter()], hooks: f.hooks }));
  assert.deepEqual(f.captures, []); assert.deepEqual(f.inputs, []);
});

test('production key wrapper fixes Enter/one pulse and preserves input schema without input overrides or cleanup changes', () => {
  const source = readFileSync(new URL('../tools/rop-audit/rop1-normal-gameplay-host.mjs', import.meta.url), 'utf8');
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' }), nodes = [];
  const walk = n => { if (!n || typeof n !== 'object') return; if (n.type) nodes.push(n); for (const value of Object.values(n)) {
    if (Array.isArray(value)) value.forEach(walk); else if (value?.type) walk(value); } };
  walk(ast);
  const wrapper = nodes.filter(n => n.type === 'VariableDeclarator' && n.id.name === 'key'
    && n.init?.type === 'ArrowFunctionExpression' && n.init.async === true); assert.equal(wrapper.length, 1);
  const text = source.slice(wrapper[0].start, wrapper[0].end);
  assert.match(text, /inputCount\+\+; stage = label/);
  assert.match(text, /await replayFocusedKeyPair\(\{ document: dom\.document, label, input: \{ key: 'Enter', code: 'Enter', hold_pulses: 1 \}/);
  assert.match(text, /capture, flush, pulse, observe: detail => record\('actual-focused-key', detail\)/);
  assert.match(text, /report\.inputs\.push\(\{ index: report\.inputs\.length, pair: inputCount, label, clock_ms: clock\.now\(\), \.\.\.delivered \}\)/);
  assert.equal(/signal|state|controller|tick|GameSession/.test(text), false);
  assert.match(source, /FIRST_ROOM: 'NORMAL_FIRST_ROOM', BOOT_GATE: 'WEB_BOOT_GATE'/);
  assert.match(source, /max_pulses: 2550, max_inputs: 256, max_rows: 4096/);
  assert.match(source, /max_pulses: 96, max_inputs: 0, max_rows: 128/);
  assert.match(source, /assert\.equal\(owner\.mg, null, 'First-room profile never starts a minigame'\)/);
  assert.match(source, /attempt\('clear-raf', \(\) => frames\?\.clear\(\)\)/);
});
