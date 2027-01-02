// @ts-check
/** GAME-PACK 3 (RoP3) runtime OPERAND-SOURCE GUARD (conditions.md guard
 *  parts B/C/D/E). This is the deliverable that makes the mislabel class
 *  impossible to ship again:
 *
 *   - every condition evaluation records, per read/write, the ABSOLUTE guest
 *     address the predicate actually touched plus the value seen
 *     (`OperandSource.read/write` — the VM's `evaluateCondition` may not
 *     touch `game.<field>` directly for condition inputs);
 *   - after every evaluation `assertSources` diffs the recorded access list
 *     against the frozen table in `cond-sources.js` and THROWS
 *     `CondSourceMismatch` — never warns — on any of: (a) a read of a base
 *     symbol not declared for this code, (b) a declared, non-conditional
 *     read that never happened, (c) an element-size or signedness mismatch,
 *     (d) an undeclared write, or an `alwaysTrue` code returning false,
 *     (e) an indexed access outside the declared record range;
 *   - the parse-time operand DOMAIN guard (`checkOperandDomain`) asserts each
 *     frozen domain descriptor over the operand bytes;
 *   - `computeCondFingerprints` aggregates the (sites, distinct-tuples,
 *     per-slot min/max/distinct) domain fingerprint over the whole corpus —
 *     the cheap decisive test the spec calls out (a handful of small distinct
 *     values = a character/kind index; a dense spread = a map/item id — the
 *     signal that alone would have caught RoP2's cond-6 in one run).
 *
 * Recorder overhead when the probe is disabled is a single boolean check per
 * access (`record:false` never allocates). Browser-safe: no fs/process — the
 * JSONL trace artefact (guard part E) is materialised by the host/tests from
 * `session.condTrace`.
 */
import { COND_SOURCES } from './cond-sources.js';
import { PackError } from '../../../platform/primitives/errors.js';

/** Fail-closed guard error. Carries the full evaluation context so a route
 *  baseline can never be built on a silently wrong predicate. 
 * @param {any} arg1
 */
function condSourceMismatchError({ mapId = null, chunkId = null, byteOffset = null, code = null, operands = null, reason, detail = null } = {}) {
  return new PackError(
    'ROP3_COND_SOURCE_MISMATCH',
    `CondSourceMismatch [map ${mapId} chunk ${chunkId} @${byteOffset} code ${code} operands ${operands ? Array.from(operands).join(',') : '-'}]: ${reason}${detail ? ` (${detail})` : ''}`,
    {
      pack: 'rop3',
      detail,
      props: {
        mapId,
        chunkId,
        byteOffset,
        condCode: code,
        operands: operands ? Array.from(operands) : null,
        reason,
      },
    },
  );
}

/**
 * Address-tagged state accessor (guard part B). `bindings` maps every symbol
 * a condition may touch to `{ addr, read(index), write(index, value) }`
 * (state3.js `createOperandBindings` builds it over the real run banks), so
 * every predicate read goes through exactly one audited door and the recorded
 * access carries the same absolute address the frozen table names.
 */
export class OperandSource {
  /**
   * @param {any} bindings
   * @param {any} arg1
   */
  constructor(bindings, { record = true } = {}) {
    this.bindings = bindings;
    this.record = record === true;
    this.current = null;
    this.trace = null; // set by startTrace() — array of JSONL-ready lines
  }

  /**
   * @param {any} sink
   */
  startTrace(sink = []) {
    this.trace = sink;
    return sink;
  }

  stopTrace() {
    const sink = this.trace;
    this.trace = null;
    return sink;
  }

  /**
   * @param {any} ctx
   */
  beginEval(ctx) {
    if (!this.record && this.trace === null) return;
    this.current = /** @type {any} */ ({
      mapId: ctx.mapId, chunkId: ctx.chunkId, byteOffset: ctx.byteOffset,
      code: ctx.code, operands: Array.from(ctx.operands ?? []),
      reads: [], writes: [], guardRejects: [],
    });
  }

  /** Out-of-range port guard (native would read/write neighbouring bytes):
   *  records WHY declared reads may legitimately be missing. 
 * @param {any} reason
 */
  guardReject(reason) {
    if (this.current) this.current.guardRejects.push(reason);
  }

  /**
   * @param {any} sym
   * @param {any} arg1
   */
  read(sym, { index = null, elemSize, signed = false } = {}) {
    const b = this.bindings[sym];
    if (b === undefined) {
      throw condSourceMismatchError({
        ...(this.current ?? {}),
        reason: `predicate read an undeclared symbol ${sym}`,
      });
    }
    const value = b.read(index);
    if (this.current) {
      this.current.reads.push({ sym, addr: b.addr, elemSize, signed, index, value });
    }
    return value;
  }

  /**
   * @param {any} sym
   * @param {any} arg1
   * @param {any} value
   */
  write(sym, { index = null, elemSize = 1, signed = false } = {}, value) {
    const b = this.bindings[sym];
    if (b === undefined || typeof b.write !== 'function') {
      throw condSourceMismatchError({
        ...(this.current ?? {}),
        reason: `predicate wrote an undeclared/unwritable symbol ${sym}`,
      });
    }
    b.write(index, value);
    if (this.current) {
      this.current.writes.push({ sym, addr: b.addr, elemSize, signed, index, value });
    }
  }

  /** Guard part C — per-evaluation assertion against the frozen table.
   *  Throws (never warns); also appends the trace line when tracing. 
 * @param {any} result
 */
  endEval(result) {
    const ev = this.current;
    this.current = null;
    if (ev === null || ev === undefined) return;
    assertSources(ev, result);
    if (this.trace !== null) {
      this.trace.push({
        mapId: ev.mapId, chunkId: ev.chunkId, byteOffset: ev.byteOffset,
        code: ev.code, operands: ev.operands, result: result === true,
        reads: ev.reads.map(/** @param {any} r */ (r) => ({ sym: r.sym, addr: r.addr, elemSize: r.elemSize, signed: r.signed, index: r.index, value: r.value })),
        writes: ev.writes.map(/** @param {any} w */ (w) => ({ sym: w.sym, addr: w.addr, elemSize: w.elemSize, signed: w.signed, index: w.index, value: w.value })),
      });
    }
  }
}

/**
 * @param {any} entry
 * @param {any} index
 */
function indexOutOfWeek(entry, index) {
  if (entry.indexed !== true) return false;
  const [lo, hi] = entry.range ?? [0, -1];
  return !(Number.isInteger(index) && index >= lo && index <= hi);
}

/** @param {any} d @param {any} r @param {any} ctx @param {any} declared */
function assertDeclaredRead(d, r, ctx, declared) {
  if (d === undefined) {
    // THE mislabel canary: the predicate read a base symbol this code is
    // not declared to touch (e.g. code 7 reading a room id instead of
    // _useData+3, code 11 reading heroChar instead of _eventManager+0).
    throw condSourceMismatchError({ ...ctx, reason: `undeclared READ of ${r.sym}@${r.addr}`, detail: `code ${ctx.code} declares [${declared.reads.map(/** @param {any} x */ (x) => x.sym).join('|') || 'none'}]` });
  }
  if (d.elemSize !== r.elemSize || d.signed !== r.signed) {
    throw condSourceMismatchError({ ...ctx, reason: `READ ${r.sym} width/signedness mismatch`, detail: `observed elemSize=${r.elemSize} signed=${r.signed}, declared elemSize=${d.elemSize} signed=${d.signed}` });
  }
  if (d.addr !== r.addr) {
    // The frozen ADDRESS is the assertion: a predicate that reads the
    // right symbol name from the wrong absolute guest address (or a
    // re-pointed binding) is the mislabel class itself.
    throw condSourceMismatchError({ ...ctx, reason: `READ ${r.sym} from undeclared address`, detail: `observed ${r.addr}, frozen table ${d.addr}` });
  }
  if (indexOutOfWeek(d, r.index)) {
    throw condSourceMismatchError({ ...ctx, reason: `indexed READ ${r.sym}[${r.index}] outside declared range`, detail: `${JSON.stringify(d.range)}` });
  }
}

/** @param {any} ev @param {any} declared @param {any} ctx @returns {Map<string, boolean>} */
function assertEvReads(ev, declared, ctx) {
  const declaredReadSyms = new Map(declared.reads.map(/** @param {any} r */ (r) => [r.sym, r]));
  /** @type {Map<string, boolean>} */
  const seenReads = new Map();
  for (const r of ev.reads) {
    assertDeclaredRead(declaredReadSyms.get(r.sym), r, ctx, declared);
    seenReads.set(r.sym, true);
  }
  for (const d of declared.reads) {
    if (d.conditional === true) continue;
    if (!seenReads.has(d.sym)) {
      throw condSourceMismatchError({ ...ctx, reason: `declared non-conditional READ ${d.sym}@${d.addr} never happened`, detail: `guardRejects=${JSON.stringify(ev.guardRejects)}` });
    }
  }
  return seenReads;
}

/** @param {any} d @param {any} w @param {any} ctx */
function assertDeclaredWrite(d, w, ctx) {
  if (d === undefined) {
    throw condSourceMismatchError({ ...ctx, reason: `undeclared WRITE of ${w.sym}@${w.addr}` });
  }
  if (d.elemSize !== w.elemSize) {
    throw condSourceMismatchError({ ...ctx, reason: `WRITE ${w.sym} elemSize mismatch`, detail: `observed ${w.elemSize}, declared ${d.elemSize}` });
  }
  if (d.addr !== w.addr) {
    throw condSourceMismatchError({ ...ctx, reason: `WRITE ${w.sym} to undeclared address`, detail: `observed ${w.addr}, frozen table ${d.addr}` });
  }
  if (indexOutOfWeek(d, w.index)) {
    throw condSourceMismatchError({ ...ctx, reason: `indexed WRITE ${w.sym}[${w.index}] outside declared range`, detail: `${JSON.stringify(d.range)}` });
  }
}

/** @param {any} ev @param {any} declared @param {any} ctx */
function assertEvWrites(ev, declared, ctx) {
  const declaredWriteSyms = new Map(declared.writes.map(/** @param {any} w */ (w) => [w.sym, w]));
  /** @type {Map<string, boolean>} */
  const seenWrites = new Map();
  for (const w of ev.writes) {
    assertDeclaredWrite(declaredWriteSyms.get(w.sym), w, ctx);
    seenWrites.set(w.sym, true);
  }
  for (const d of declared.writes) {
    // A port guard-reject (out-of-range index the native would blindly
    // corrupt) legitimately skips the declared store; the reject itself is
    // recorded and asserted by the domain tests, and UNDECLARED writes still
    // always throw above.
    if (d.conditional === true || ev.guardRejects.length > 0) continue;
    if (!seenWrites.has(d.sym)) {
      throw condSourceMismatchError({ ...ctx, reason: `declared WRITE ${d.sym}@${d.addr} never happened` });
    }
  }
}

/** @param {any} declared @param {any} result @param {any} ctx */
function assertEvResult(declared, result, ctx) {
  if (declared.alwaysTrue === true && result !== true) {
    throw condSourceMismatchError({ ...ctx, reason: 'alwaysTrue side-effect code returned false' });
  }
  if (result !== true && result !== false) {
    throw condSourceMismatchError({ ...ctx, reason: 'condition evaluation returned a non-boolean', detail: String(result) });
  }
}

/** The frozen-table assertion itself (guard part C, checks (a)..(e)). @param {any} ev @param {any} result */
export function assertSources(ev, result) {
  const declared = COND_SOURCES[ev.code];
  if (declared === undefined) {
    throw condSourceMismatchError({ ...ev, reason: `no frozen source entry for code ${ev.code}` });
  }
  const ctx = { mapId: ev.mapId, chunkId: ev.chunkId, byteOffset: ev.byteOffset, code: ev.code, operands: ev.operands };
  assertEvReads(ev, declared, ctx);
  assertEvWrites(ev, declared, ctx);
  assertEvResult(declared, result, ctx);
}

/** Parse-time operand DOMAIN guard (guard part D). Pure data interpreter over
 *  the `operandDomain` descriptors of COND_SOURCES; throws ScriptDecodeError
 *  (via the caller) on a violation. `ctxLimits` optionally supplies
 *  { itemCount, poCount } for the catalog-shaped kinds — without them those
 *  checks are SKIPPED (never silently passes a range the port cannot see). */
/**
 * Domain-kind predicates: return true when the operand VIOLATES `pred`.
 * A kind absent from this table is an unknown descriptor (a violation
 * with a `reason`), exactly as the old switch default behaved.
 * @type {Record<string, (u: number, s: number, pred: any, limits: any) => boolean>}
 */
const DOMAIN_VIOLATIONS = {
  /**
   * @param {any} u
   * @param {any} s
   * @param {any} pred
   */
  u8range: (u, s, pred) => !(u >= 0 && u <= pred.max),
  /**
   * @param {any} u
   * @param {any} s
   * @param {any} pred
   */
  u8lt: (u, s, pred) => !(u < pred.value),
  /**
   * @param {any} u
   * @param {any} s
   * @param {any} pred
   */
  s8le: (u, s, pred) => !(s <= pred.value),
  /**
   * @param {any} u
   * @param {any} s
   * @param {any} pred
   */
  s8range: (u, s, pred) => !(s >= pred.min && s <= pred.max),
  /**
   * @param {any} u
   * @param {any} s
   * @param {any} pred
   */
  enum: (u, s, pred) => !pred.values.includes(u),
  /**
   * @param {any} u
   * @param {any} s
   */
  doorIdx: (u, s) => {
    const m = s - 100 * Math.trunc(s / 100);
    return !(m >= 0 && m <= 9);
  },
  /**
   * @param {any} u
   * @param {any} s
   * @param {any} pred
   * @param {any} limits
   */
  itemCatalog: (u, s, pred, limits) => limits?.itemCount !== undefined && !(u < limits.itemCount),
  /**
   * @param {any} u
   * @param {any} s
   * @param {any} pred
   * @param {any} limits
   */
  poCatalog: (u, s, pred, limits) => limits?.poCount !== undefined && !(u < limits.poCount),
};
/**
 * @param {any} pred
 * @param {number} slot
 * @param {number} u
 * @param {number} s
 * @param {any} ctxLimits
 * @param {any[]} violations
 */
function collectDomainViolation(pred, slot, u, s, ctxLimits, violations) {
  const check = DOMAIN_VIOLATIONS[pred.kind];
  if (check === undefined) {
    violations.push({ slot, pred, u, s, reason: 'unknown domain descriptor' });
    return;
  }
  if (check(u, s, pred, ctxLimits)) violations.push({ slot, pred, u, s });
}

/**
 * @param {any} operands
 * @param {any} declared
 * @param {any} ctxLimits
 * @returns {any[]}
 */
function collectDomainViolations(operands, declared, ctxLimits) {
  /** @type {any[]} */
  const violations = [];
  declared.operandDomain.forEach(/** @param {any} pred @param {any} slot */ (pred, slot) => {
    if (pred === null || pred === undefined) return;
    const u = operands[slot] & 0xff;
    const s = u > 127 ? u - 256 : u;
    collectDomainViolation(pred, slot, u, s, ctxLimits, violations);
  });
  return violations;
}

/** @param {any} code @param {any} operands @param {any} [ctxLimits] @returns {any[]}  @param {any} ctxLimits*/
export function checkOperandDomain(code, operands, ctxLimits = null) {
  const declared = COND_SOURCES[code];
  if (declared === undefined) return []; // unknown code: parser rejects elsewhere
  return collectDomainViolations(operands, declared, ctxLimits);
}

/**
 * Domain FINGERPRINT aggregation (guard part D, corpus half): over parsed
 * cond nodes collect per-code { sites, distinctTuples, per-slot u8 min/max/
 * distinct }. Compare against COND_FINGERPRINT_BASELINE; a drift means a
 * label (or a width — a wrong width shifts the whole stream) is wrong.
 
 * @param {any} nodes
 */
export function computeCondFingerprints(nodes) {
  const agg = new Map();
  for (const node of nodes) {
    if (node.kind !== 'cond') continue;
    let a = agg.get(node.code);
    if (a === undefined) {
      a = { sites: 0, tuples: new Set(), slots: [] };
      agg.set(node.code, a);
    }
    const ops = Array.from(node.operands);
    a.sites += 1;
    a.tuples.add(ops.join(','));
    ops.forEach(/** @param {any} v @param {any} i */ (v, i) => {
      const s = a.slots[i] ?? (a.slots[i] = { min: v, max: v, set: new Set() });
      s.min = Math.min(s.min, v);
      s.max = Math.max(s.max, v);
      s.set.add(v);
    });
  }
  /** @type {Record<string, any>} */ const out = {};
  for (const [code, a] of agg) {
    out[code] = {
      sites: a.sites,
      distinctTuples: a.tuples.size,
      slots: a.slots.map(/** @param {any} s */ (s) => ({ min: s.min, max: s.max, distinct: s.set.size })),
    };
  }
  return out;
}
