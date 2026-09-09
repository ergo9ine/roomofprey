// Optional normal-run evidence interning, not a product/game state store.
// Outer receipts remain distinct and ordered. Only exact selected JSON values
// share an owned frozen clone. Existing raw JSON bytes/schema remain unchanged.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

export const NORMAL_EVIDENCE_STORE_LIMITS = Object.freeze({ calls: 1000000,
  entries: 100000, unique_bytes: 128 * 1024 * 1024, value_bytes: 1024 * 1024,
  value_nodes: 1000000, copy_nodes: 20000000, depth: 128 });
const FIELDS = new Set(['snapshot', 'dom', 'menu', 'mini']);
const fail = (condition, message) => assert.ok(condition, message);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
function fixedLimits(input = {}) {
  fail(input && Object.getPrototypeOf(input) === Object.prototype, 'Plain evidence store limits');
  const result = { ...NORMAL_EVIDENCE_STORE_LIMITS };
  for (const [key, value] of Object.entries(input)) {
    fail(Object.hasOwn(result, key) && Number.isSafeInteger(value) && value > 0 && value <= result[key], 'Evidence store limits only lower fixed bounds');
    result[key] = value;
  }
  return Object.freeze(result);
}
function properties(value) {
  fail(Array.isArray(value) || Object.prototype.toString.call(value) === '[object Object]', 'Plain JSON evidence containers');
  const hook = Object.getOwnPropertyDescriptor(value, 'toJSON');
  fail(!hook || (Object.hasOwn(hook, 'value') && typeof hook.value !== 'function'), 'No evidence serialization hooks');
  return Array.isArray(value) ? null : Object.keys(value);
}
function ownValue(value, key) {
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  fail(!descriptor || Object.hasOwn(descriptor, 'value'), 'No evidence getters/setters');
  return descriptor?.value;
}
function freeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) freeze(child);
  return Object.freeze(value);
}
function setOwn(object, key, value) {
  Object.defineProperty(object, key, { value, enumerable: true, writable: true, configurable: true });
}

export function createNormalEvidenceStore({ limits: supplied } = {}) {
  const limits = fixedLimits(supplied), pool = new Map(), owned = new WeakMap();
  const counters = { calls: 0, hits: 0, misses: 0, identity_hits: 0, hash_lookups: 0,
    unique_entries: 0, unique_bytes: 0, candidate_bytes: 0, copy_calls: 0, share_calls: 0,
    by_field: Object.fromEntries([...FIELDS].map(field => [field, { calls: 0, hits: 0, entries: 0, unique_bytes: 0 }])) };
  function validate(value, active = new Set(), depth = 0, budget = { nodes: 0 }) {
    fail(++budget.nodes <= limits.value_nodes && depth <= limits.depth, 'Evidence selected-value traversal bound');
    if (!value || typeof value !== 'object') {
      fail(typeof value !== 'bigint', 'No JSON BigInt');
      if (typeof value === 'string') fail(Buffer.byteLength(value) <= limits.value_bytes, 'Evidence selected-value byte bound');
      return;
    }
    fail(!active.has(value), 'No evidence cycles'); active.add(value); const keys = properties(value);
    if (keys) for (const key of keys) validate(ownValue(value, key), active, depth + 1, budget);
    else for (let index = 0; index < value.length; index++) validate(ownValue(value, String(index)), active, depth + 1, budget);
    active.delete(value);
  }
  function intern(field, value) {
    fail(FIELDS.has(field), 'Registered evidence state field');
    fail(++counters.calls <= limits.calls, 'Evidence store call bound'); counters.by_field[field].calls++;
    if (!value || typeof value !== 'object') return value;
    const identity = owned.get(value);
    if (identity && identity.field === field) {
      counters.hits++; counters.identity_hits++; counters.by_field[field].hits++; counters.candidate_bytes += identity.bytes.length; return value;
    }
    validate(value);
    const text = JSON.stringify(value), bytes = Buffer.from(text);
    fail(bytes.length <= limits.value_bytes, 'Evidence selected-value byte bound');
    const sha256 = hash(bytes), key = field + ':' + sha256; counters.hash_lookups++; counters.candidate_bytes += bytes.length;
    const existing = pool.get(key);
    if (existing) {
      // SHA equality alone is never an equality verdict.
      fail(existing.bytes.equals(bytes), 'Evidence content hash collision');
      counters.hits++; counters.by_field[field].hits++; return existing.value;
    }
    fail(pool.size < limits.entries && counters.unique_bytes + bytes.length <= limits.unique_bytes, 'Evidence store entry/unique byte bound');
    const copy = freeze(JSON.parse(text)), entry = { field, sha256, bytes, value: copy };
    pool.set(key, entry); owned.set(copy, entry); counters.misses++; counters.unique_entries++;
    counters.unique_bytes += bytes.length; counters.by_field[field].entries++; counters.by_field[field].unique_bytes += bytes.length;
    return copy;
  }
  function transform(value, inPlace, field, active, depth, budget) {
    fail(++budget.nodes <= limits.copy_nodes && depth <= limits.depth, 'Evidence copy traversal bound');
    // Report fields such as route.mini also contain ordered receipt arrays, not
    // state objects. Traverse those normally; explicit intern() keeps its cap.
    if (FIELDS.has(field) && value && typeof value === 'object' && !Array.isArray(value)) return intern(field, value);
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
    if (typeof value === 'number') return inPlace ? value : Number.isFinite(value) ? value === 0 ? 0 : value : null;
    if (typeof value === 'undefined' || typeof value === 'function' || typeof value === 'symbol') return undefined;
    fail(value && typeof value === 'object', 'JSON evidence value'); fail(!active.has(value), 'No evidence cycles');
    active.add(value); const keys = properties(value), array = !keys, result = inPlace ? value : array ? [] : {};
    if (inPlace) fail(!Object.isFrozen(value), 'shareInPlace requires owned mutable evidence containers');
    const length = array ? value.length : keys.length;
    for (let index = 0; index < length; index++) {
      const key = array ? String(index) : keys[index], source = ownValue(value, key);
      const child = transform(source, inPlace, array ? null : key, active, depth + 1, budget);
      if (inPlace) { if (source !== child) setOwn(result, key, child); }
      else if (array) result.push(child === undefined ? null : child);
      else if (child !== undefined) setOwn(result, key, child);
    }
    active.delete(value); return result;
  }
  function copy(value) {
    counters.copy_calls++; if (value == null) return value;
    return transform(value, false, null, new Set(), 0, { nodes: 0 });
  }
  function shareInPlace(value) {
    counters.share_calls++; return transform(value, true, null, new Set(), 0, { nodes: 0 });
  }
  return Object.freeze({ intern, copy, freezeCopy: value => freeze(copy(value)), shareInPlace,
    stats: () => freeze({ ...counters, serialized_duplicate_bytes_avoided: counters.candidate_bytes - counters.unique_bytes,
      by_field: Object.fromEntries(Object.entries(counters.by_field).map(([field, data]) => [field, { ...data }])), limits }) });
}
