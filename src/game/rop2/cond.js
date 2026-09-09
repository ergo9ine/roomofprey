/** GAME-PACK 2 (RoP2) condition-chunk parser — the `ff` func-ref/skip model.
 *
 * RoP2's `EventMgr_doInterpreteEvent @0x3f5d0` condition stream is NOT the
 * RoP1 grammar, so the shared `script.js` `parseConditionChunk` (unsigned branch
 * count, `id <= functionCount` reference, no skip marker) cannot walk it. This
 * pack-scoped parser reproduces the native byte model proven against the whole
 * corpus in `.analysis/rop2/spec-endings/walk_endings.py` (`coverage.md`:
 * 1912/1912 condition chunks parse exact-EOF):
 *
 *   - byte < 0x80: a function reference when `byte < functionCount` (queue
 *     push); otherwise it falls to the predicate call (see "any other byte").
 *   - byte == 0xff: a branch table. The count byte is SIGNED: `n <= 0` (i.e.
 *     `ff ff` = n == -1) is a 2-byte skip marker with no alternatives; `n > 0`
 *     reads `n` signed delta bytes, then `n` contiguous recursive windows
 *     `[pos, pos + delta)` (a window that under/over-runs or fails to parse is a
 *     malformed stream).
 *   - 0xef <= byte <= 0xfe: a predicate `code = 254 - byte` (0..15) with the
 *     pack's operand width (`CONDITION_WIDTHS_ROP2`, fixed here vs the
 *     funcwidths mis-mapping).
 *   - any other byte (0x80..0xee, or 0..0x7f >= functionCount): NOT filler.
 *     `EventMgr_doInterpreteEvent` @0x3f61c (`cmp r5,r2; blt` push, else) /
 *     @0x3f650 (`cmn r5,#1; bne`) both reach @0x3f620 `mvn r0,#1; rsb r0,
 *     r5,r0` → `onConditions(s8(-2 - s8(byte)))`, whose unsigned `cmp r0,
 *     #0xf; addls pc` @0x3f1cc sends every such code to the default arm
 *     @0x3f250 `mov r0,#0`: a FALSE predicate that consumes no operand and
 *     stops the current window. The parser emits it as a zero-width `cond`
 *     node with `outOfRange: true` (the corpus has none: 0 such bytes over
 *     all 1912 chunks, so this is model fidelity, never a route change).
 *
 * Output nodes are the exact shape `GameSession.evalList` consumes, so the
 * shared queue/branch-walk machinery is reused unchanged; only the byte model
 * and predicate widths differ from RoP1. Every offset stays root-chunk relative.
 *
 * Pure: no DOM/Audio/Buffer/process/fs, no game-state change. Truncated/overrun
 * input and out-of-range codes throw the shared `ScriptDecodeError` /
 * `UnsupportedOpcodeError`; the parser never reads past the chunk end.
 */
import {
  ScriptDecodeError,
  UnsupportedOpcodeError,
  conditionWidth,
  MAX_CONDITION_DEPTH,
  MAX_CONDITION_NODES,
  normalizeGeometry,
} from '../script.js';

const toSigned8 = (b) => (b >= 0x80 ? b - 256 : b);

function toHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

function walk(token, functionCount, geometry, ctx, budget, depth) {
  const { bytes, hex, mapId, chunkId } = ctx;
  if (depth > MAX_CONDITION_DEPTH) {
    throw new ScriptDecodeError({
      mapId, chunkId, byteOffset: token.pos, hex,
      message: `Condition map ${mapId} chunk ${chunkId}: branch depth ${depth} exceeds cap ${MAX_CONDITION_DEPTH}`,
    });
  }
  const nodes = [];
  while (token.pos < token.end) {
    if (budget.nodes >= MAX_CONDITION_NODES) {
      throw new ScriptDecodeError({
        mapId, chunkId, byteOffset: token.pos, hex,
        message: `Condition map ${mapId} chunk ${chunkId}: node count exceeds cap ${MAX_CONDITION_NODES}`,
      });
    }
    const byteOffset = token.pos;
    const b = bytes[token.pos++];
    if (b < 0x80) {
      if (b < functionCount) {
        budget.nodes += 1;
        nodes.push({ kind: 'func', id: b, offset: byteOffset, byteOffset });
      } else {
        budget.nodes += 1;
        nodes.push(outOfRangePredicate(b, byteOffset));
      }
    } else if (b === 0xff) {
      if (token.pos >= token.end) {
        throw new ScriptDecodeError({
          mapId, chunkId, byteOffset, hex,
          message: `Condition map ${mapId} chunk ${chunkId} offset ${byteOffset}: branch marker 0xff at end of chunk`,
        });
      }
      const countByte = bytes[token.pos++];
      const n = toSigned8(countByte);
      if (n <= 0) {
        // `ff ff` (and any n <= 0) is the 2-byte skip marker: consume the
        // marker + count and continue; it is not a node.
        continue;
      }
      if (token.pos + n > token.end) {
        throw new ScriptDecodeError({
          mapId, chunkId, byteOffset: token.pos, hex,
          message: `Condition map ${mapId} chunk ${chunkId} offset ${byteOffset}: branch table needs ${n} deltas, ${token.end - token.pos} remain`,
        });
      }
      const deltas = [];
      for (let i = 0; i < n; i += 1) deltas.push(toSigned8(bytes[token.pos++]));
      budget.nodes += 1;
      const branches = [];
      let pos = token.pos;
      for (const delta of deltas) {
        const stop = pos + delta;
        if (stop < pos || stop > token.end) {
          throw new ScriptDecodeError({
            mapId, chunkId, byteOffset: pos, hex,
            message: `Condition map ${mapId} chunk ${chunkId} branch at ${pos}: delta ${delta} overruns window`,
          });
        }
        branches.push(walk({ bytes, pos, end: stop }, functionCount, geometry, ctx, budget, depth + 1));
        pos = stop;
      }
      token.pos = pos;
      nodes.push({
        kind: 'branch', offset: byteOffset, byteOffset,
        count: n, branchCount: n, byteLengths: deltas, byteDeltas: deltas, branches,
      });
    } else if (b >= 0xef && b <= 0xfe) {
      const code = 254 - b;
      const width = conditionWidth(code, { mapId, chunkId, byteOffset }, geometry);
      if (code < 0 || code > geometry.conditionCodeMax) {
        throw new UnsupportedOpcodeError({ kind: 'condition', mapId, chunkId, byteOffset, opcode: code, hex });
      }
      if (token.pos + width > token.end) {
        throw new ScriptDecodeError({
          mapId, chunkId, byteOffset, hex,
          message: `Condition map ${mapId} chunk ${chunkId} offset ${byteOffset}: code ${code} needs ${width} bytes, ${token.end - token.pos} remain`,
        });
      }
      const operands = Uint8Array.from(bytes.subarray(token.pos, token.pos + width));
      token.pos += width;
      budget.nodes += 1;
      nodes.push({ kind: 'cond', code, operands, offset: byteOffset, byteOffset });
    } else {
      // 0x80..0xee: onConditions(16..126) → default arm @0x3f250 (false).
      budget.nodes += 1;
      nodes.push(outOfRangePredicate(b, byteOffset));
    }
  }
  return nodes;
}

/** The @0x3f620 predicate call for a byte that is neither a function ref,
 *  `ff`, nor a 0..15 predicate: code = s8(-2 - s8(byte)) (always outside
 *  0..15 unsigned), no operand bytes, evaluates FALSE (@0x3f250). */
function outOfRangePredicate(b, byteOffset) {
  return {
    kind: 'cond', code: toSigned8((254 - b) & 0xff), operands: new Uint8Array(0),
    offset: byteOffset, byteOffset, outOfRange: true,
  };
}

/**
 * Parse one RoP2 condition chunk into eval-ready nodes with exact EOF
 * consumption. `functionCount` is the owning scene's function chunk count
 * (native u8). Throws `ScriptDecodeError` on truncated/overrun or malformed
 * branch windows and `UnsupportedOpcodeError` on an out-of-range predicate code.
 */
export function parseRoP2ConditionChunk(bytes, functionCount, context = {}, geometry = null) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError('parseRoP2ConditionChunk: expected Uint8Array');
  if (!Number.isInteger(functionCount) || functionCount < 0 || functionCount > 255) {
    throw new RangeError(`parseRoP2ConditionChunk: invalid functionCount ${functionCount}`);
  }
  const g = normalizeGeometry(geometry);
  const mapId = context.mapId ?? null;
  const chunkId = context.chunkId ?? null;
  if (g.conditionCodeMax !== 15 || g.branchCountSigned !== true) {
    // This parser IS the RoP2 (signed-branch) model; refuse a geometry it does
    // not describe rather than silently mis-parse.
    if (g.functionOpcodeMax !== 77) {
      throw new TypeError('parseRoP2ConditionChunk: geometry is not the RoP2 78-opcode pack');
    }
  }
  const ctx = { bytes, hex: toHex(bytes), mapId, chunkId };
  return walk({ bytes, pos: 0, end: bytes.length }, functionCount, g, ctx, { nodes: 0 }, 0);
}

/** Parse one RoP2 condition chunk, returning nodes + exact consumption. */
export function decodeRoP2Conditions(bytes, functionCount, context = {}, geometry = null) {
  const nodes = parseRoP2ConditionChunk(bytes, functionCount, context, geometry);
  return { nodes, consumed: bytes.length };
}

/** Maximum branch nesting depth actually reached in a chunk (diagnostic). */
export function maxConditionDepth(nodes, depth = 1) {
  let max = depth - 1;
  for (const node of nodes) {
    if (node.kind === 'branch') {
      for (const branch of node.branches) {
        max = Math.max(max, maxConditionDepth(branch, depth + 1));
      }
    }
  }
  return max;
}

export { MAX_CONDITION_DEPTH };
