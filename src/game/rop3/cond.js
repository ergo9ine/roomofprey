/** GAME-PACK 3 (RoP3) condition-chunk parser — the strict `ff` walker.
 *
 * Ported from `src/game/rop2/cond.js` per conditions.md step 29 with the
 * FOUR mandated changes (the byte model itself — signed branch counts, the
 * `ff ff` 2-byte skip marker, contiguous recursive windows, the node shape
 * consumed by `GameSession.evalList` — is the already-proven RoP2 machine
 * and carries over unchanged, ~90% parser reuse):
 *
 *   1. predicate byte range 0xEF..0xFE -> 0xEC..0xFE (19 codes, code =
 *      254 - byte; PORT_PLAN's "0xE0..0xFE" is wrong — 0xE0 would be code
 *      30);
 *   2. widths come from CONDITION_WIDTHS_ROP3 via the RoP3 geometry
 *      (conditionCodeMax 18 / functionOpcodeMax 106);
 *   3. the geometry guard retargeted (RoP2 hard-checked 15/77 — kept as the
 *      RoP3-shaped 18/106 check so a RoP1/RoP2 geometry cannot be silently
 *      mis-parsed by this walker);
 *   4. the "filler byte, silently skipped" leniency is REMOVED: a
 *      non-negative byte >= functionCount and any byte in 0x80..0xEB is the
 *      dispatcher's out-of-range FALSE-and-stop (EventMgr_doInterpreteEvent
 *      @0x4baa8), it is NOT filler, and the RoP3 corpus contains ZERO such
 *      bytes (2923/2923 strict exact-EOF) — so both throw
 *      ScriptDecodeError instead of silently advancing.
 *
 * Plus the parse-time operand DOMAIN guard (conditions.md step 27, guard
 * part D): every parsed cond node is asserted against the frozen
 * per-code operand domains of `cond-sources.js`. The domain test is what
 * distinguishes "character index" from "map id" without running the game.
 *
 * Pure: no DOM/process/fs, no game-state change. Out-of-range predicate
 * codes throw UnsupportedOpcodeError; truncated/overrun/malformed streams
 * and domain violations throw ScriptDecodeError.
 */
import {
  ScriptDecodeError,
  UnsupportedOpcodeError,
  conditionWidth,
  MAX_CONDITION_DEPTH,
  MAX_CONDITION_NODES,
  normalizeGeometry,
} from '../script.js';
import { checkOperandDomain } from './cond-probe.js';

const toSigned8 = (b) => (b >= 0x80 ? b - 256 : b);

function toHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

function walk(token, functionCount, geometry, ctx, budget, depth, domainLimits) {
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
      if (b >= functionCount) {
        // Native: b >= funcCount -> onConditions(254 - b) is unsigned
        // out-of-range -> FALSE and the chunk STOPS. Not filler; RoP3's
        // strict corpus has zero occurrences, so the walk reports it.
        throw new ScriptDecodeError({
          mapId, chunkId, byteOffset, opcode: b, hex,
          message: `Condition map ${mapId} chunk ${chunkId} offset ${byteOffset}: non-negative byte ${b} >= functionCount ${functionCount} is native false-and-stop, not filler (zero corpus occurrences expected)`,
        });
      }
      budget.nodes += 1;
      nodes.push({ kind: 'func', id: b, offset: byteOffset, byteOffset });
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
        branches.push(walk({ bytes, pos, end: stop }, functionCount, geometry, ctx, budget, depth + 1, domainLimits));
        pos = stop;
      }
      token.pos = pos;
      nodes.push({
        kind: 'branch', offset: byteOffset, byteOffset,
        count: n, branchCount: n, byteLengths: deltas, byteDeltas: deltas, branches,
      });
    } else if (b >= 0xec && b <= 0xfe) {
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
      // GUARD part D at parse time: frozen operand domains per code.
      const violations = checkOperandDomain(code, operands, domainLimits);
      if (violations.length > 0) {
        const v = violations[0];
        throw new ScriptDecodeError({
          mapId, chunkId, byteOffset, opcode: code, hex,
          message: `Condition map ${mapId} chunk ${chunkId} offset ${byteOffset}: code ${code} operand[${v.slot}]=${v.u} (s8 ${v.s}) violates its frozen domain ${JSON.stringify(v.pred)} — operand-space mislabel canary`,
        });
      }
      budget.nodes += 1;
      nodes.push({ kind: 'cond', code, operands, offset: byteOffset, byteOffset });
    } else {
      // 0x80..0xEB: predicate code 19..126 -> dispatcher default -> FALSE
      // and the chunk STOPS (conditions.md step 1 (e)). Not "skipped
      // filler"; the strict RoP3 walk proves zero occurrences.
      throw new ScriptDecodeError({
        mapId, chunkId, byteOffset, opcode: b, hex,
        message: `Condition map ${mapId} chunk ${chunkId} offset ${byteOffset}: predicate byte 0x${b.toString(16)} names out-of-range code ${254 - b} (19..126) — native FALSE-and-stop, not filler (zero corpus occurrences expected)`,
      });
    }
  }
  return nodes;
}

/** Flatten a parsed node tree (for fingerprint aggregation / coverage). */
export function flattenCondNodes(nodes, into = []) {
  for (const node of nodes) {
    into.push(node);
    if (node.kind === 'branch') {
      for (const branch of node.branches) flattenCondNodes(branch, into);
    }
  }
  return into;
}

/**
 * Parse one RoP3 condition chunk into eval-ready nodes with exact EOF
 * consumption (STRICT: no filler leniency). `functionCount` is the owning
 * scene's function chunk count (native u8, s16 @script+0x14 via Script_Init
 * @0x68f1c). `options.domains` optionally supplies {itemCount, poCount} for
 * the catalog-shaped parse-time domain checks.
 */
export function parseRoP3ConditionChunk(bytes, functionCount, context = {}, geometry = null, options = {}) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError('parseRoP3ConditionChunk: expected Uint8Array');
  if (!Number.isInteger(functionCount) || functionCount < 0 || functionCount > 255) {
    throw new RangeError(`parseRoP3ConditionChunk: invalid functionCount ${functionCount}`);
  }
  const raw = geometry ?? {};
  const g = normalizeGeometry(geometry);
  if (g.conditionCodeMax !== 18 || g.functionOpcodeMax !== 106 || raw.branchCountSigned === false) {
    // This parser IS the RoP3 (19-code, signed-branch, 107-op) model; refuse
    // a geometry it does not describe rather than silently mis-parse.
    throw new TypeError('parseRoP3ConditionChunk: geometry is not the RoP3 19-code / 107-opcode signed-branch pack');
  }
  const mapId = context.mapId ?? null;
  const chunkId = context.chunkId ?? null;
  const ctx = { bytes, hex: toHex(bytes), mapId, chunkId };
  return walk({ bytes, pos: 0, end: bytes.length }, functionCount, g, ctx, { nodes: 0 }, 0, options.domains ?? null);
}

/** Parse one RoP3 condition chunk, returning nodes + exact consumption. */
export function decodeRoP3Conditions(bytes, functionCount, context = {}, geometry = null, options = {}) {
  const nodes = parseRoP3ConditionChunk(bytes, functionCount, context, geometry, options);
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
