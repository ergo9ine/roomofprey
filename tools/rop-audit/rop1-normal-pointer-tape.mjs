// Literal pointer platform delivery only: no game, clock, selector or hit testing.
// Importing this helper delivers no input. Native/OS/compatibility-click equivalence
// is not asserted. A trusted host supplies a currently connected visible surface.
import assert from 'node:assert/strict';
import { inputNodeInfo } from './rop1-normal-dom.mjs';

export const NORMAL_POINTER_LIMITS = Object.freeze({ width: 240, height: 400, max_hold_pulses: 120,
  max_pointer_id: 0x7fffffff, max_label_chars: 128 });
const data = (value, keys, name) => {
  assert.ok(value && Object.getPrototypeOf(value) === Object.prototype, name + ' plain literal');
  assert.deepEqual(Reflect.ownKeys(value).sort(), [...keys].sort(), name + ' exact fields');
  const descriptors = Object.getOwnPropertyDescriptors(value);
  for (const key of keys) assert.ok(Object.hasOwn(descriptors[key], 'value') && descriptors[key].enumerable, name + ' data fields');
  return Object.fromEntries(keys.map(k => [k, descriptors[k].value]));
};
const integer = (n, lo, hi, label) => assert.ok(Number.isSafeInteger(n) && n >= lo && n <= hi, label);
export function validateLogicalPointerInput(value) {
  const input = data(value, ['x', 'y', 'pointerId', 'hold_pulses'], 'Pointer input');
  integer(input.x, 0, 239, 'Logical x'); integer(input.y, 0, 399, 'Logical y');
  integer(input.pointerId, 0, NORMAL_POINTER_LIMITS.max_pointer_id, 'Pointer ID');
  integer(input.hold_pulses, 1, NORMAL_POINTER_LIMITS.max_hold_pulses, 'Bounded hold pulses');
  return Object.freeze(input);
}
function surface(document, target) {
  assert.ok(document && typeof document === 'object');
  assert.ok(target && typeof target === 'object' && target.ownerDocument === document, 'Actual host surface document');
  assert.equal(target.tagName, 'CANVAS', 'Explicit original canvas surface');
  assert.equal(target.isConnected, true, 'Surface remains connected');
  for (let n = target; n && n !== document; n = n.parentElement) {
    assert.ok(n.hidden !== true && n.getAttribute?.('hidden') == null && n.getAttribute?.('inert') == null, 'No hidden/inert surface ancestry');
  }
  assert.deepEqual([target.width, target.height], [240, 400], 'Native logical surface extent');
  assert.equal(typeof target.dispatchEvent, 'function'); assert.equal(typeof target.getBoundingClientRect, 'function');
  const r = target.getBoundingClientRect();
  const rect = { left: r.left, top: r.top, width: r.width, height: r.height };
  assert.ok(Object.values(rect).every(Number.isFinite) && rect.width > 0 && rect.height > 0, 'Finite current surface rectangle');
  return Object.freeze(rect);
}
export async function replayLogicalPointerPair(options) {
  assert.ok(options && Object.getPrototypeOf(options) === Object.prototype, 'Pointer replay literal options');
  const keys = Reflect.ownKeys(options), required = ['document', 'target', 'label', 'input', 'hooks'];
  assert.deepEqual(keys.filter(k => k !== 'signal').sort(), required.sort());
  const o = data(options, keys, 'Pointer replay'), input = validateLogicalPointerInput(o.input);
  assert.ok(typeof o.label === 'string' && o.label.length <= NORMAL_POINTER_LIMITS.max_label_chars
    && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(o.label), 'Bounded pointer label');
  const hooks = data(o.hooks, ['capture', 'flush', 'pulse', 'observe', 'delivered'], 'Pointer hooks');
  for (const hook of Object.values(hooks)) assert.equal(typeof hook, 'function');
  assert.ok(o.signal === undefined || o.signal instanceof AbortSignal, 'Native AbortSignal only');
  const check = () => { if (o.signal) AbortSignal.prototype.throwIfAborted.call(o.signal); };
  check(); surface(o.document, o.target);
  const context = Object.freeze({ label: o.label, hold_pulses: input.hold_pulses });
  const deliver = type => {
    check(); const rect = surface(o.document, o.target);
    // The half-pixel interior maps back to the exact declared integer through
    // the ORIGINAL product eventLogicalPoint floor transform, without masking.
    const clientX = rect.left + (input.x + 0.5) * rect.width / 240;
    const clientY = rect.top + (input.y + 0.5) * rect.height / 400;
    assert.equal(Math.floor((clientX - rect.left) / rect.width * 240), input.x);
    assert.equal(Math.floor((clientY - rect.top) / rect.height * 400), input.y);
    const fields = { type, clientX, clientY, pointerId: input.pointerId, pointerType: 'touch',
      isPrimary: true, isTrusted: false, button: 0, buttons: type === 'pointerdown' ? 1 : 0,
      bubbles: true, cancelable: true };
    // Native pointer identity/coordinates are read-only too. Platform delivery
    // adds only target/phase/default fields; listeners cannot mutate the tuple
    // after inverse validation and make the receipt lie about the app's input.
    const event = {};
    Object.defineProperties(event, Object.fromEntries(Object.entries(fields).map(([key, value]) =>
      [key, { value, enumerable: true, writable: false, configurable: false }])));
    const before = inputNodeInfo(o.document, o.target);
    hooks.observe({ phase: 'pointer-before', type, logical: { x: input.x, y: input.y }, rect,
      clientX, clientY, target: before, input_domain: 'UNTRUSTED_CPU_DOM_POINTER_NOT_OS_TOUCH' }, context);
    o.target.dispatchEvent(event);
    for (const [key, value] of Object.entries(fields)) assert.equal(event[key], value, 'Delivered literal pointer identity');
    assert.equal(event.target?.isConnected, true, 'Delivered pointer target remains connected');
    const delivered = { type, logical: { x: input.x, y: input.y }, clientX, clientY, rect,
      pointerId: input.pointerId, pointerType: event.pointerType, isPrimary: event.isPrimary, isTrusted: false,
      target: before, actual_target: inputNodeInfo(o.document, event.target),
      active_after: inputNodeInfo(o.document, o.document.activeElement), defaultPrevented: Boolean(event.defaultPrevented),
      compatibility_click: 'NOT_DISPATCHED', implicit_focus: 'NOT_SUPPLIED', css_hit_testing: 'NOT_PROVEN' };
    hooks.delivered(delivered, context); hooks.observe({ phase: 'pointer-after', ...delivered }, context); check();
  };
  hooks.capture(o.label + '-before'); check(); deliver('pointerdown'); hooks.capture(o.label + '-pressed'); check();
  await hooks.flush(); check(); hooks.capture(o.label + '-async');
  for (let i = 0; i < input.hold_pulses; i++) {
    check(); await hooks.pulse(o.label + '-scheduled-' + (i + 1)); check();
  }
  deliver('pointerup'); hooks.capture(o.label + '-released'); check(); await hooks.flush(); check();
  return Object.freeze({ completed_pairs: 1, hold_pulses: input.hold_pulses,
    physical_touch: 'NOT_PROVEN', native_java_transform: 'NOT_EXECUTED' });
}
