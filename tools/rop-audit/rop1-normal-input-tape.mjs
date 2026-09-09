// Literal keyboard orchestration only. Importing this module starts nothing.
// The trusted host supplies its existing capture/flush/registered-RAF hooks;
// there is no clock, timer, game/controller action or implicit focus repair here.
import assert from 'node:assert/strict';
import { dispatchFocusedKey } from './rop1-normal-dom.mjs';

export const NORMAL_INPUT_TAPE_LIMITS = Object.freeze({ max_pairs: 256, max_hold_pulses: 120,
  max_total_hold_pulses: 4096, max_label_chars: 128 });
// Exact event tuples admitted for future earned routes. They deliver the
// literal browser key/code, NOT a native-code/action translation. In particular
// 2/8 remain the product's PC convention; no phone-keypad repair is performed.
// Symbol tuples use the explicit aliases already supported by Pack1's input
// mapper, not synthetic Shift/modifier/default-Space activation.
export const NORMAL_INPUT_KEY_TUPLES = Object.freeze([
  ['Enter', 'Enter'], ['Escape', 'Escape'], ['i', 'KeyI'],
  ['ArrowLeft', 'ArrowLeft'], ['ArrowRight', 'ArrowRight'], ['ArrowUp', 'ArrowUp'], ['ArrowDown', 'ArrowDown'],
  ...Array.from({ length: 10 }, (_, i) => [String(i), 'Digit' + i]),
  ...Array.from({ length: 10 }, (_, i) => [String(i), 'Numpad' + i]),
  ['*', 'NumpadMultiply'], ['#', 'NumpadSubtract'],
].map(tuple => Object.freeze(tuple)));
const KEY_CODES = new Set(NORMAL_INPUT_KEY_TUPLES.map(tuple => JSON.stringify(tuple)));
const INPUT_KEYS = ['key', 'code', 'hold_pulses'];
const HOOK_KEYS = ['capture', 'flush', 'pulse', 'observe', 'delivered'];

function plainData(value, keys, label) {
  assert.ok(value && Object.getPrototypeOf(value) === Object.prototype, label + ' must be a plain literal object');
  assert.deepEqual(Reflect.ownKeys(value).sort(), [...keys].sort(), label + ' exact fields');
  const descriptors = Object.getOwnPropertyDescriptors(value);
  for (const key of keys) assert.ok(Object.hasOwn(descriptors[key], 'value') && descriptors[key].enumerable,
    label + ' fields must be enumerable data, not accessors');
  return Object.fromEntries(keys.map(key => [key, descriptors[key].value]));
}

function literalInput(value) {
  const input = plainData(value, INPUT_KEYS, 'Focused input');
  assert.equal(typeof input.key, 'string'); assert.equal(typeof input.code, 'string');
  assert.ok(KEY_CODES.has(JSON.stringify([input.key, input.code])), 'Unreviewed key/code tuple');
  assert.ok(Number.isSafeInteger(input.hold_pulses) && input.hold_pulses >= 1
    && input.hold_pulses <= NORMAL_INPUT_TAPE_LIMITS.max_hold_pulses, 'Bounded literal hold_pulses');
  return Object.freeze(input);
}

/** Compile the entire finite JSON-style tape before any DOM input is delivered. */
export function validateFocusedKeyTape(tape) {
  assert.ok(Array.isArray(tape) && Object.getPrototypeOf(tape) === Array.prototype, 'Plain literal tape array');
  assert.ok(tape.length >= 1 && tape.length <= NORMAL_INPUT_TAPE_LIMITS.max_pairs, 'Bounded nonempty tape');
  assert.deepEqual(Reflect.ownKeys(tape).sort(), ['length', ...Array.from({ length: tape.length }, (_, i) => String(i))].sort(),
    'Dense tape without additional fields');
  const inputs = [], descriptors = Object.getOwnPropertyDescriptors(tape); let total = 0;
  for (let i = 0; i < tape.length; i++) {
    const descriptor = descriptors[String(i)];
    assert.ok(descriptor && Object.hasOwn(descriptor, 'value') && descriptor.enumerable, 'Literal tape element, not accessor');
    const input = literalInput(descriptor.value); inputs.push(input); total += input.hold_pulses;
  }
  assert.ok(total <= NORMAL_INPUT_TAPE_LIMITS.max_total_hold_pulses, 'Bounded total tape pulses');
  return Object.freeze(inputs);
}

function hostOptions(options, payloadKey) {
  assert.ok(options && Object.getPrototypeOf(options) === Object.prototype, 'Plain replay options');
  const keys = Reflect.ownKeys(options);
  assert.deepEqual(keys.filter(key => key !== 'signal').sort(), ['document', 'label', payloadKey, 'hooks'].sort(), 'Exact replay options');
  const descriptors = Object.getOwnPropertyDescriptors(options);
  for (const key of keys) assert.ok(Object.hasOwn(descriptors[key], 'value') && descriptors[key].enumerable, 'Replay option data fields');
  const { document, label, hooks, signal } = options;
  assert.ok(document && typeof document === 'object', 'Actual host document required');
  assert.ok(typeof label === 'string' && label.length <= NORMAL_INPUT_TAPE_LIMITS.max_label_chars
    && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(label), 'Bounded literal input label');
  const boundHooks = plainData(hooks, HOOK_KEYS, 'Host hooks');
  for (const key of HOOK_KEYS) assert.equal(typeof boundHooks[key], 'function', 'Host hook ' + key);
  assert.ok(signal === undefined || signal instanceof AbortSignal, 'Native AbortSignal only');
  const checkAbort = () => { if (signal) AbortSignal.prototype.throwIfAborted.call(signal); };
  return { document, label, hooks: Object.freeze(boundHooks), checkAbort };
}

async function replayPair(host, input, label, pairIndex = 1) {
  const { document, hooks, checkAbort } = host;
  const context = Object.freeze({ label, pair_index: pairIndex, hold_pulses: input.hold_pulses });
  const observe = detail => hooks.observe(detail, context);
  checkAbort(); hooks.capture(label + '-before'); checkAbort();
  const down = dispatchFocusedKey(document, { type: 'keydown', key: input.key, code: input.code, repeat: false }, observe);
  hooks.delivered(down, context); checkAbort(); hooks.capture(label + '-pressed'); checkAbort();
  await hooks.flush(); checkAbort(); hooks.capture(label + '-async');
  for (let i = 0; i < input.hold_pulses; i++) {
    checkAbort();
    // Preserve the old single-pulse label exactly; only new multi-pulse tapes
    // use numbered scheduled labels. The hook runs the real host RAF queue.
    await hooks.pulse(label + '-scheduled' + (input.hold_pulses === 1 ? '' : '-' + (i + 1)));
    checkAbort();
  }
  const up = dispatchFocusedKey(document, { type: 'keyup', key: input.key, code: input.code, repeat: false }, observe);
  hooks.delivered(up, context); checkAbort(); hooks.capture(label + '-released'); checkAbort(); await hooks.flush(); checkAbort();
  // Failure/abort preserves partial observations and throws. It never adds
  // retry input, fabricated pulses or an unrequested cleanup keyup.
}

/** One down, exactly N host-scheduled pulses, then up at the CURRENT focus. */
export async function replayFocusedKeyPair(options) {
  const host = hostOptions(options, 'input'), input = literalInput(options.input);
  await replayPair(host, input, host.label);
  return Object.freeze({ completed_pairs: 1, hold_pulses: input.hold_pulses });
}

/** Explicit finite tape; there is no route selection or automatic continuation. */
export async function replayFocusedKeyTape(options) {
  const host = hostOptions(options, 'tape'), tape = validateFocusedKeyTape(options.tape);
  assert.ok(host.label.length + 1 + String(tape.length).length <= NORMAL_INPUT_TAPE_LIMITS.max_label_chars, 'Bounded generated pair labels');
  let total = 0;
  for (const [index, input] of tape.entries()) { await replayPair(host, input, host.label + '-' + (index + 1), index + 1); total += input.hold_pulses; }
  return Object.freeze({ completed_pairs: tape.length, hold_pulses: total });
}
