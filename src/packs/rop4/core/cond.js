// @ts-check
/** GAME-PACK 4 (RoP4) condition-chunk parser — the signed `ff` func-ref model.
 *
 * RoP4's `Interpreter::doEvent` condition stream is RoP2's byte model with a
 * wider predicate range, so this is a pack-scoped port of
 * `src/game/rop2/cond.js` (the shared `script.js` `parseConditionChunk` reads
 * an unsigned branch count and cannot walk it):
 *
 *   - byte < 0x80: a function reference when `byte < functionCount`; any
 *     non-negative byte >= functionCount is malformed (the corpus has zero:
 *     every non-negative byte in all 3894 B+C cond chunks is a valid ref).
 *   - byte == 0xff: a branch table. The count byte is SIGNED: `n <= 0`
 *     (`ff ff` = -1) is the 2-byte skip marker; `n > 0` reads `n` signed delta
 *     bytes, then `n` contiguous recursive windows `[pos, pos + delta)`.
 *   - 0xec <= byte <= 0xfe: a predicate `code = 254 - byte` (0..18) with the
 *     pack's operand width (`CONDITION_WIDTHS_ROP4`). Code 15 targets the
 *     dispatch default epilogue: hard-wired FALSE, still encoded (190 sites).
 *   - bytes 0x80..0xeb never occur in the corpus (no filler). Natively they
 *     decode to OUT-OF-RANGE POSITIVE predicate codes 19..126
 *     (`code = -2 - s8(byte)`, so 0xeb -> 19 and 0x80 -> 126; the 0xec..0xfe
 *     band decodes to the valid 18..0): `Interpreter::doEvent` feeds them to
 *     the `onCondition` vtable whose default arm returns FALSE, and the
 *     FALSE predicate STOPS the walk (`beq #0x9fd74 0x9fdac-0x9fda8`). The
 *     port fails CLOSED instead (approved divergence ROP4-B01, docs/rop4-original-bug-fixes.md: a future content change
 *     must not silently skip) — and the SAME fail-closed policy now covers
 *     the oversized branch group below, so the two out-of-model arms are
 *     modelled identically (H1 `cond-walker-bounds-policy`).
 *   - branch count > 29 is FORCED FALSE + STOP natively (`cmp r4,#0x1d;
 *     bgt #0x9ff88 0x9fdc4-cc` zeroes the result flag and returns,
 *     `0x9ff88-0x9ff90`); the parser REJECTS it (port fail-closed, same
 *     policy as the dead bytes; every shipped chunk has count <= 22).
 *
 * Proven by the whole-corpus walk in `tests/rop4-scenario.test.js`
 * (3894/3894 cond chunks parse to exact EOF). Output nodes match the shape
 * `GameSession.evalList` consumes.
 *
 * Pure: no DOM/Audio/Buffer/process/fs, no game-state change.
 */
import {
  ScriptDecodeError,
  createUnsupportedOpcodeError,
  conditionWidth,
  MAX_CONDITION_DEPTH,
  MAX_CONDITION_NODES,
  normalizeGeometry,
} from '../../../platform/classic/script.js';
import { ROP4_GEOMETRY } from './opcode.js';
import { getActiveRoP4PatchPolicy } from './patches/policy.js';

/**
 * @param {any} b
 * @returns {any}
 */
const toSigned8 = (b) => (b >= 0x80 ? b - 256 : b);

/**
 * @param {any} bytes
 * @returns {any}
 */
function toHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

/**
 * Native branch-count cap (`cmp r4,#0x1d; bgt #0x9ff88 0x9fdc4-cc`, zeroing
 * result flag and returning via `0x9ff88-0x9ff90`). Governed by `ROP4-B01`:
 * - `'patched'` (default): fail closed with `ScriptDecodeError`.
 * - `'strict-original'`: emit hard-false (`code: 15`) and stop walking the window.
 */
/**
 * @param {any} n
 * @param {any} countByte
 * @param {any} byteOffset
 * @param {any} token
 * @param {any} ctx
 * @param {any} nodes
 * @returns {any}
 */
function handleBranchCountCap(n, countByte, byteOffset, token, ctx, nodes) {
  const { mapId, chunkId, hex, policy } = ctx;
  if (policy.isEnabled('ROP4-B01')) {
    policy.patchFired({ id: 'ROP4-B01', site: 'cond.branchCap', detail: { mapId, chunkId, byteOffset, branchCount: n } });
    throw new ScriptDecodeError(/** @type {any} */ ({
      mapId, chunkId, byteOffset: token.pos - 1, opcode: countByte, hex,
      message: `Condition map ${mapId} chunk ${chunkId} offset ${byteOffset}: branch count ${n} exceeds the native 29 cap (doEvent 0x9fdc4 forces FALSE + stop, port fail-closed)`,
    }));
  }
  nodes.push({
    kind: 'cond', code: 15, operands: new Uint8Array(0), offset: byteOffset, byteOffset,
    nativeStop: 'branch-count-cap', nativeBranchCount: n,
  });
  token.pos = token.end;
}

/**
 * Native out-of-range predicate bytes `0x80..0xeb` (`code = -2 - s8(b)` -> 19..126,
 * `0x9fdac-0x9fda8` -> `onCondition` default -> FALSE + stop). Governed by `ROP4-B01`:
 * - `'patched'` (default): fail closed with `ScriptDecodeError`.
 * - `'strict-original'`: emit hard-false (`code: 15`) and stop walking the window.
 */
/**
 * @param {any} b
 * @param {any} byteOffset
 * @param {any} token
 * @param {any} ctx
 * @param {any} nodes
 * @returns {any}
 */
function handleOutOfRangePredicate(b, byteOffset, token, ctx, nodes) {
  const { mapId, chunkId, hex, policy } = ctx;
  const nativeCode = 256 - 2 - b;
  if (policy.isEnabled('ROP4-B01')) {
    policy.patchFired({ id: 'ROP4-B01', site: 'cond.outOfRangePredicate', detail: { mapId, chunkId, byteOffset, byte: b, code: nativeCode } });
    throw new ScriptDecodeError(/** @type {any} */ ({
      mapId, chunkId, byteOffset, opcode: nativeCode, hex,
      message: `Condition map ${mapId} chunk ${chunkId} offset ${byteOffset}: byte ${b.toString(16)} decodes to out-of-range predicate code ${nativeCode} (native default FALSE + stop 0x9fdac, port fail-closed)`,
    }));
  }
  nodes.push({
    kind: 'cond', code: 15, operands: new Uint8Array(0), offset: byteOffset, byteOffset,
    nativeStop: 'out-of-range-predicate', nativeCode,
  });
  token.pos = token.end;
}

/**
 * @param {any} st
 * @returns {any}
 */
function walkFuncArm(st) {
  const { ctx, b, byteOffset, functionCount, budget, nodes } = st;
  const { hex, mapId, chunkId } = ctx;
  if (b >= functionCount) {
    throw new ScriptDecodeError(/** @type {any} */ ({
      mapId, chunkId, byteOffset, opcode: b, hex,
      message: `Condition map ${mapId} chunk ${chunkId} offset ${byteOffset}: ` +
        `function reference ${b} out of range for ${functionCount} functions`,
    }));
  }
  budget.nodes += 1;
  nodes.push({ kind: 'func', id: b, offset: byteOffset, byteOffset });
}

/**
 * @param {any} st
 * @returns {any}
 */
function walkBranchArm(st) {
  const { token, functionCount, geometry, ctx, budget, depth, nodes, byteOffset } = st;
  const { bytes, hex, mapId, chunkId } = ctx;
  if (token.pos >= token.end) {
    throw new ScriptDecodeError(/** @type {any} */ ({
      mapId, chunkId, byteOffset, hex,
      message: `Condition map ${mapId} chunk ${chunkId} offset ${byteOffset}: branch marker 0xff at end of chunk`,
    }));
  }
  const countByte = bytes[token.pos++];
  const n = toSigned8(countByte);
  if (n <= 0) return 'continue'; // `ff ff` (and any n <= 0) is the 2-byte skip marker, not a node.
  if (n > 0x1d) {
    // Native FORCES FALSE + stops the walk (never evaluates the group):
    // `cmp r4,#0x1d; bgt #0x9ff88 0x9fdc4-cc`, the return arm zeroes the
    // result flag (`mov r3,#0; str r3,[sp,#8]; b #0x9fd74 0x9ff88-90`).
    // Governed declaratively by ROP4-B01 (patched: fail-closed; strict-original:
    // native FALSE + stop). Every shipped chunk has count <= 22 (3894 chunks).
    handleBranchCountCap(n, countByte, byteOffset, token, ctx, nodes);
    return 'break';
  }
  if (token.pos + n > token.end) {
    throw new ScriptDecodeError(/** @type {any} */ ({
      mapId, chunkId, byteOffset: token.pos, hex,
      message: `Condition map ${mapId} chunk ${chunkId} offset ${byteOffset}: branch table needs ${n} deltas, ${token.end - token.pos} remain`,
    }));
  }
  const deltas = [];
  for (let i = 0; i < n; i += 1) deltas.push(toSigned8(bytes[token.pos++]));
  budget.nodes += 1;
  const branches = [];
  let pos = token.pos;
  for (const delta of deltas) {
    const stop = pos + delta;
    if (stop < pos || stop > token.end) {
      throw new ScriptDecodeError(/** @type {any} */ ({
        mapId, chunkId, byteOffset: pos, hex,
        message: `Condition map ${mapId} chunk ${chunkId} branch at ${pos}: delta ${delta} overruns window`,
      }));
    }
    branches.push(walk({ bytes, pos, end: stop }, functionCount, geometry, ctx, budget, depth + 1));
    pos = stop;
  }
  token.pos = pos;
  nodes.push({
    kind: 'branch', offset: byteOffset, byteOffset,
    count: n, branchCount: n, byteLengths: deltas, byteDeltas: deltas, branches,
  });
  return 'continue';
}

/**
 * @param {any} st
 * @returns {any}
 */
function walkPredicateArm(st) {
  const { token, geometry, ctx, budget, nodes, byteOffset, b } = st;
  const { bytes, hex, mapId, chunkId } = ctx;
  const code = 254 - b;
  const width = conditionWidth(code, { mapId, chunkId, byteOffset }, geometry);
  if (code < 0 || code > geometry.conditionCodeMax) {
    throw createUnsupportedOpcodeError(/** @type {any} */ ({ kind: 'condition', mapId, chunkId, byteOffset, opcode: code, hex }));
  }
  if (token.pos + width > token.end) {
    throw new ScriptDecodeError(/** @type {any} */ ({
      mapId, chunkId, byteOffset, hex,
      message: `Condition map ${mapId} chunk ${chunkId} offset ${byteOffset}: code ${code} needs ${width} bytes, ${token.end - token.pos} remain`,
    }));
  }
  const operands = Uint8Array.from(bytes.subarray(token.pos, token.pos + width));
  token.pos += width;
  budget.nodes += 1;
  nodes.push({ kind: 'cond', code, operands, offset: byteOffset, byteOffset });
}


/**
 * @param {any} token
 * @param {any} functionCount
 * @param {any} geometry
 * @param {any} ctx
 * @param {any} budget
 * @param {any} depth
 * @returns {any}
 */
function walk(token, functionCount, geometry, ctx, budget, depth) {
  const { bytes, hex, mapId, chunkId } = ctx;
  if (depth > MAX_CONDITION_DEPTH) {
    throw new ScriptDecodeError(/** @type {any} */ ({
      mapId, chunkId, byteOffset: token.pos, hex,
      message: `Condition map ${mapId} chunk ${chunkId}: branch depth ${depth} exceeds cap ${MAX_CONDITION_DEPTH}`,
    }));
  }
  /** @type {any} */
  const nodes = [];
  while (token.pos < token.end) {
    if (budget.nodes >= MAX_CONDITION_NODES) {
      throw new ScriptDecodeError(/** @type {any} */ ({
        mapId, chunkId, byteOffset: token.pos, hex,
        message: `Condition map ${mapId} chunk ${chunkId}: node count exceeds cap ${MAX_CONDITION_NODES}`,
      }));
    }
    const byteOffset = token.pos;
    const b = bytes[token.pos++];
    const st = { token, functionCount, geometry, ctx, budget, depth, nodes, byteOffset, b };
    if (b < 0x80) walkFuncArm(st);
    else if (b === 0xff) {
      if (walkBranchArm(st) === 'break') break;
    } else if (b >= 0xec && b <= 0xfe) walkPredicateArm(st);
    else {
      // 0x80..0xeb: out-of-range POSITIVE code (`254 - b` is negative here;
      // the native arm is `code = -2 - s8(b)` -> 19..126, `0x9fdac-0x9fda8`
      // -> onCondition default -> FALSE + stop the walk). Governed by ROP4-B01.
      handleOutOfRangePredicate(b, byteOffset, token, ctx, nodes);
      break;
    }
  }
  return nodes;
}

/**
 * Parse one RoP4 condition chunk into eval-ready nodes with exact EOF
 * consumption. `functionCount` is the owning scene's function chunk count.
 * Throws `ScriptDecodeError` on truncated/overrun or malformed branch windows
 * and `UnsupportedOpcodeError` on an out-of-range predicate code.
 */
/**
 * @param {any} bytes
 * @param {any} functionCount
 * @param {any} context
 * @param {any} geometry
 * @returns {any}
 */
export function parseRoP4ConditionChunk(bytes, functionCount, context = {}, geometry = null) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError('parseRoP4ConditionChunk: expected Uint8Array');
  if (!Number.isInteger(functionCount) || functionCount < 0 || functionCount > 255) {
    throw new RangeError(`parseRoP4ConditionChunk: invalid functionCount ${functionCount}`);
  }
  const g = normalizeGeometry(geometry ?? ROP4_GEOMETRY);
  if (g.functionOpcodeMax !== 120 || g.conditionCodeMax !== 18) {
    throw new TypeError('parseRoP4ConditionChunk: geometry is not the RoP4 121-opcode pack');
  }
  const mapId = context.mapId ?? null;
  const chunkId = context.chunkId ?? null;
  const policy = context.policy ?? getActiveRoP4PatchPolicy();
  const ctx = { bytes, hex: toHex(bytes), mapId, chunkId, policy };
  return walk({ bytes, pos: 0, end: bytes.length }, functionCount, g, ctx, { nodes: 0 }, 0);
}

/** Parse one RoP4 condition chunk, returning nodes + exact consumption. */
/**
 * @param {any} bytes
 * @param {any} functionCount
 * @param {any} context
 * @param {any} geometry
 * @returns {any}
 */
export function decodeRoP4Conditions(bytes, functionCount, context = {}, geometry = null) {
  const nodes = parseRoP4ConditionChunk(bytes, functionCount, context, geometry);
  return { nodes, consumed: bytes.length };
}
