// @ts-check
/** Strict native Script/Token primitives and bytecode decoders.
 *
 * Reconstructs guest behavior read-only; never executes ARM code.
 * Native sources: Script_Init 0x5c108, Script_getPosition 0x5c094,
 * Script_setPosition 0x5c084, Token_Init 0x5e2bc, Token_setOffset 0x5e2b4,
 * Token_setStartOffset 0x5e2d4, Token_isEnd 0x5e2dc, Token_getByte 0x5e2f0,
 * Token_getUint8 0x5e310, Token_get 0x5e338, Token_getPos 0x5e330,
 * EventMgr_doInterpreteScrit 0x39024, EventMgr_doInterpreteEvent 0x390b4,
 * EventMgr_doInterpreteSubEvent 0x391a0, EventMgr_onFunctions 0x388a0,
 * EventMgr_onConditions 0x38cc8.
 *
 * Operand widths are taken from the read-only native audit (see
 * .analysis/opencode/review-notes.md): all 60 function opcodes and all 16
 * condition codes have exact parameter byte lengths, verified by parsing the
 * full corpus (1017 function chunks, 564 condition chunks) to exact EOF.
 *
 * This module decodes structure only. It performs no game-state changes,
 * emits no effects, and implements no opcode semantics; execution is a later
 * milestone. [K-REG doc fix: J3 made unknown opcodes decode via the native
 * dispatcher's default arm (0 operands, VM no-op) instead of halting; only
 * functionWidth()/conditionWidth() still halt with UnsupportedOpcodeError.]
 * Truncated or overrun input halts with ScriptDecodeError (a RangeError
 * holding the native RangeError as `cause`, never read out of bounds,
 * unlike the native code which has no Token bounds checks). Condition
 * streams additionally enforce branch-depth and total-node caps against
 * malformed input.
 */
import { BinaryReader } from '../primitives/binary.js';

/** Native Script stores cumulative positions as signed int16: reject more. */
export const SCRIPT_CUMULATIVE_LIMIT = 32767;

/** Function instruction opcodes are bytes 0..59 (EventMgr_onFunctions). */
export const FUNCTION_OPCODE_MAX = 59;

/** Condition codes are 0..15 (EventMgr_onConditions). */
export const CONDITION_CODE_MAX = 15;

/** Condition-stream marker opening a branch table (doInterpreteSubEvent). */
export const BRANCH_MARKER = 0xff;

/**
 * Exact function-opcode parameter byte lengths, indices 0..59.
 * Verified: every corpus function chunk decodes to exact EOF with these.
 */
export const FUNCTION_WIDTHS = Object.freeze([
  2, 4, 4, 5, 0, 1, 4, 4, 0, 0,
  1, 2, 1, 3, 1, 2, 0, 2, 1, 1,
  1, 2, 1, 1, 3, 1, 1, 0, 0, 0,
  2, 6, 1, 3, 1, 3, 2, 2, 1, 1,
  0, 1, 0, 0, 5, 2, 1, 2, 1, 1,
  7, 5, 1, 2, 1, 2, 2, 2, 2, 2,
]);

/**
 * Exact condition-code parameter byte lengths, indices 0..15.
 * Verified: every corpus condition chunk parses to exact EOF with these.
 */
export const CONDITION_WIDTHS = Object.freeze([
  2, 2, 3, 7, 2, 2, 1, 1, 1, 1, 2, 3, 3, 1, 1, 0,
]);

/**
 * Game-pack decode geometry (docs/MULTI_GAME.md): the RoP1 tables as one
 * object so a non-default pack (e.g. RoP2's renumbered 78-opcode space,
 * .analysis/rop2/PORT_PLAN.md §3) can be injected into every decoder
 * without touching this module's defaults. Omitting the geometry argument
 * is byte-identical to the historical RoP1 decoding.
 */
export const ROP1_GEOMETRY = Object.freeze({
  functionWidths: FUNCTION_WIDTHS,
  functionOpcodeMax: FUNCTION_OPCODE_MAX,
  conditionWidths: CONDITION_WIDTHS,
  conditionCodeMax: CONDITION_CODE_MAX,
});

/**
 * @param {any} list
 * @param {string} label
 * @param {number} max
 * @returns {any}
 */
function validWidths(list, label, max) {
  if (!Array.isArray(list) || list.length !== max + 1
    || !list.every((/** @type {any} */ width) => Number.isInteger(width) && width >= 0)) {
    throw new TypeError(`script geometry: ${label} must hold ${max + 1} non-negative integer widths`);
  }
  return list;
}

/**
 * Validate a pack-supplied geometry; null/undefined selects RoP1 defaults.
 * @param {any} geometry
 */
export function normalizeGeometry(geometry) {
  if (geometry === undefined || geometry === null) return ROP1_GEOMETRY;
  if (typeof geometry !== 'object') throw new TypeError('script geometry: expected an object or nothing');
  const widthsValid = validWidths;
  const functionOpcodeMax = Number.isInteger(geometry.functionOpcodeMax)
    && geometry.functionOpcodeMax >= 0 ? geometry.functionOpcodeMax : FUNCTION_OPCODE_MAX;
  const conditionCodeMax = Number.isInteger(geometry.conditionCodeMax)
    && geometry.conditionCodeMax >= 0 ? geometry.conditionCodeMax : CONDITION_CODE_MAX;
  return Object.freeze({
    functionOpcodeMax,
    conditionCodeMax,
    functionWidths: widthsValid(geometry.functionWidths ?? FUNCTION_WIDTHS, 'functionWidths', functionOpcodeMax),
    conditionWidths: widthsValid(geometry.conditionWidths ?? CONDITION_WIDTHS, 'conditionWidths', conditionCodeMax),
  });
}

/**
 * Contextual decode failure: unknown opcode or truncated/overrun input.
 * Extends RangeError so existing bounds-error handling keeps working; the
 * original bounds error (if any) is preserved as `cause`.
 */
export class ScriptDecodeError extends RangeError {
  /**
   * @param {{mapId?:any,chunkId?:any,byteOffset?:any,opcode?:any,hex?:any,message?:any,cause?:any,code?:string,kind?:any}} [options]
   */
  constructor({
    mapId = null, chunkId = null, byteOffset = null, opcode = null, hex = null,
    message = null, cause = undefined, code = 'SCRIPT_DECODE', kind = null,
  } = {}) {
    super(
      message ?? `Script decode failure at map ${mapId} chunk ${chunkId} offset ${byteOffset}`,
      cause === undefined ? undefined : { cause },
    );
    this.name = 'ScriptDecodeError';
    this.code = code;
    this.kind = kind;
    this.mapId = mapId;
    this.chunkId = chunkId;
    this.byteOffset = byteOffset;
    this.opcode = opcode;
    this.hex = hex;
  }
}

/**
 * Factory for unknown opcodes/codes instead of skipping or faking progress.
 * @param {{kind?:any,mapId?:any,chunkId?:any,byteOffset?:any,opcode?:any,hex?:any}} [options]
 */
export function createUnsupportedOpcodeError({ kind, mapId = null, chunkId = null, byteOffset = null, opcode = null, hex = null } = {}) {
  return new ScriptDecodeError({
    code: 'UNSUPPORTED_OPCODE',
    kind,
    mapId,
    chunkId,
    byteOffset,
    opcode,
    hex,
    message: `Unsupported ${kind} opcode ${opcode} at map ${mapId} chunk ${chunkId} offset ${byteOffset}`,
  });
}

/**
 * Malformed-input guards for condition streams. Real corpus peaks at depth 1
 * and 45 nodes per chunk, so these caps never trigger on valid data.
 */
export const MAX_CONDITION_DEPTH = 32;
export const MAX_CONDITION_NODES = 10000;

/**
 * Browser-safe hex dump for diagnostics. The browser build has no Node
 * Buffer, so diagnostics must never touch it.
 */
/**
 * @param {Uint8Array} bytes
 * @returns {string}
 */
function toHex(bytes) {
  let result = '';
  for (let index = 0; index < bytes.length; index++) {
    result += bytes[index].toString(16).padStart(2, '0');
  }
  return result;
}

/**
 * @param {any} context
 */
function contextFields(context) {
  const fields = context ?? {};
  return {
    mapId: fields.mapId ?? null,
    chunkId: fields.chunkId ?? null,
  };
}

/**
 * Parameter width of a function opcode; halts on unknown opcodes.
 * @param {number} opcode
 * @param {any} [context]
 * @param {any} [geometry]
 * @returns {number}
 */
export function functionWidth(opcode, context = {}, geometry = null) {
  const g = normalizeGeometry(geometry);
  if (!Number.isInteger(opcode) || opcode < 0 || opcode > g.functionOpcodeMax) {
    const { mapId, chunkId } = contextFields(context);
    throw createUnsupportedOpcodeError({
      kind: 'function', mapId, chunkId, byteOffset: context?.byteOffset ?? null, opcode,
    });
  }
  return g.functionWidths[opcode];
}

/**
 * Parameter width of a condition code; halts on unknown codes.
 * @param {number} code
 * @param {any} [context]
 * @param {any} [geometry]
 * @returns {number}
 */
export function conditionWidth(code, context = {}, geometry = null) {
  const g = normalizeGeometry(geometry);
  if (!Number.isInteger(code) || code < 0 || code > g.conditionCodeMax) {
    const { mapId, chunkId } = contextFields(context);
    throw createUnsupportedOpcodeError({
      kind: 'condition', mapId, chunkId, byteOffset: context?.byteOffset ?? null, opcode: code,
    });
  }
  return g.conditionWidths[code];
}

/**
 * Strict Script_Init 0x5c108.
 *
 * Native layout: u8 count; then count lengths as u16le when arg3 > 1 else u8;
 * cumulative end offsets stored uint16 (Script_setPosition) and read back as
 * signed int16 (Script_getPosition 0x5c094). On success the native code copies
 * the payload and returns the consumed input offset.
 *
 * Web-strict differences (never reproduce native unsafe behavior):
 * - cumulative total above 32767 is rejected (native int16 would go negative);
 * - truncated length tables or payloads throw RangeError via BinaryReader;
 * - chunk payloads are returned as immutable copies, never overread views.
 *
 * @param {BinaryReader} reader positioned at the Script_Init input.
 * @param {number} lengthWidth 1 for u8 lengths (conditions), 2 for u16le (functions).
 * @param {string} label diagnostic label for bounds errors.
 * @returns {any}
 *   chunks are [{id, position, length, bytes}]; consumed is input bytes read.
 */
export function parseScript(reader, lengthWidth, label = 'Script') {
  if (!(reader instanceof BinaryReader)) throw new TypeError(`${label}: expected BinaryReader`);
  if (lengthWidth !== 1 && lengthWidth !== 2) {
    throw new RangeError(`${label}: lengthWidth must be 1 or 2, got ${lengthWidth}`);
  }
  const offset = reader.offset;
  const count = reader.u8();
  const lengths = [];
  for (let index = 0; index < count; index++) {
    lengths.push(lengthWidth === 2 ? reader.u16() : reader.u8());
  }
  const total = lengths.reduce((sum, value) => sum + value, 0);
  if (total > SCRIPT_CUMULATIVE_LIMIT) {
    throw new RangeError(
      `${label}: cumulative script length ${total} exceeds int16 range ${SCRIPT_CUMULATIVE_LIMIT}`,
    );
  }
  const dataOffset = reader.offset;
  const chunks = [];
  let position = 0;
  for (let index = 0; index < lengths.length; index++) {
    const bytes = Uint8Array.from(reader.take(lengths[index]));
    chunks.push({ id: index, position, length: lengths[index], bytes });
    position += lengths[index];
  }
  return {
    offset, dataOffset, lengthWidth, count, length: position, chunks, consumed: reader.offset - offset,
  };
}

/**
 * Strict Token (Token_Init 0x5e2bc, Token_setOffset 0x5e2b4,
 * Token_setStartOffset 0x5e2d4, Token_isEnd 0x5e2dc, Token_getByte 0x5e2f0,
 * Token_getUint8 0x5e310, Token_get 0x5e338, Token_getPos 0x5e330).
 *
 * Native shape is {pointer, current: 0, end: arg1}. Native getByte/getUint8
 * are both unsigned byte reads with NO bounds checks; the web Token enforces
 * bounds and throws RangeError instead of overreading.
 */
export class Token {
  /**
   * @param {Uint8Array} bytes
   * @param {string} [label]
   */
  constructor(bytes, label = 'Token') {
    if (!(bytes instanceof Uint8Array)) throw new TypeError(`${label}: expected Uint8Array`);
    this.bytes = bytes;
    this.label = label;
    this.current = 0;
    this.end = bytes.length;
  }

  get remaining() {
    return this.end - this.current;
  }

  /** Token_isEnd: current >= end. */
  isEnd() {
    return this.current >= this.end;
  }

  /** Token_getPos: current read position. */
  getPos() {
    return this.current;
  }

  /**
   * Token_setOffset: sets both current and end.
   * @param {number} current
   * @param {number} end
   */
  setOffset(current, end) {
    if (!Number.isInteger(current) || !Number.isInteger(end)) {
      throw new RangeError(`${this.label}: non-integer offset ${current}/${end}`);
    }
    if (current < 0 || end < 0 || current > end || end > this.bytes.length) {
      throw new RangeError(
        `${this.label}: invalid offset ${current}/${end} over ${this.bytes.length} bytes`,
      );
    }
    this.current = current;
    this.end = end;
    return this;
  }

  /**
   * Token_setStartOffset: sets only current.
   * @param {number} current
   */
  setStartOffset(current) {
    if (!Number.isInteger(current) || current < 0 || current > this.bytes.length) {
      throw new RangeError(`${this.label}: invalid start offset ${current}`);
    }
    this.current = current;
    return this;
  }

  /**
   * @param {number} size
   */
  requireAvailable(size) {
    if (!Number.isInteger(size) || size < 0 || size > this.remaining) {
      throw new RangeError(
        `${this.label}: need ${size} bytes at ${this.current}, ${this.remaining} remain (end ${this.end})`,
      );
    }
  }

  /** Token_getByte / Token_getUint8: both are unsigned byte reads natively. */
  getByte() {
    this.requireAvailable(1);
    return this.bytes[this.current++];
  }

  getUint8() {
    return this.getByte();
  }

  /**
   * Token_get: copies n bytes and advances current.
   * @param {number} size
   */
  get(size) {
    this.requireAvailable(size);
    const result = Uint8Array.from(this.bytes.subarray(this.current, this.current + size));
    this.current += size;
    return result;
  }
}

/**
 * Wraps a bounds failure from a Token read as a contextual ScriptDecodeError.
 * ScriptDecodeError is already in flight is rethrown untouched.
 */
/**
 * @param {Token} token
 * @param {any} mapId
 * @param {any} chunkId
 * @param {string} hex
 * @param {any} error
 * @returns {never}
 */
function truncated(token, mapId, chunkId, hex, error) {
  if (error instanceof ScriptDecodeError) throw error;
  throw new ScriptDecodeError({
    mapId,
    chunkId,
    byteOffset: token.getPos(),
    hex,
    message: `${token.label} truncated at offset ${token.getPos()}: ${error.message}`,
    cause: error,
  });
}

/**
 * @param {Token} token
 * @param {any} mapId
 * @param {any} chunkId
 * @param {string} hex
 * @returns {number}
 */
function readByte(token, mapId, chunkId, hex) {
  try {
    return token.getByte();
  } catch (error) {
    throw truncated(token, mapId, chunkId, hex, error);
  }
}

/**
 * @param {Token} token
 * @param {number} size
 * @param {any} mapId
 * @param {any} chunkId
 * @param {string} hex
 * @returns {Uint8Array}
 */
function readBytes(token, size, mapId, chunkId, hex) {
  try {
    return token.get(size);
  } catch (error) {
    throw truncated(token, mapId, chunkId, hex, error);
  }
}

/**
 * Decodes one function chunk into instructions
 * [{opcode, offset, byteOffset, operands}]. `offset` and `byteOffset` are the
 * same raw stream offset (both kept: `offset` is the historic field).
 * Operands are exact copies; the input is never mutated. Consumes exactly
 * EOF: truncated operands throw ScriptDecodeError; opcodes above the
 * geometry max decode with 0 operands (native default arm, J3) and the VM
 * executes them as no-ops.
 * @param {Uint8Array} bytes
 * @param {any} [context]
 * @param {any} [geometry]
 */
export function decodeFunctionChunk(bytes, context = {}, geometry = null) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError('decodeFunctionChunk: expected Uint8Array');
  const g = normalizeGeometry(geometry);
  const { mapId, chunkId } = contextFields(context);
  const hex = toHex(bytes);
  const token = new Token(bytes, `Function map ${mapId} chunk ${chunkId}`);
  const instructions = [];
  while (!token.isEnd()) {
    const byteOffset = token.getPos();
    const opcode = readByte(token, mapId, chunkId, hex);
    const width = opcode <= g.functionOpcodeMax ? g.functionWidths[opcode] : 0;
    const operands = readBytes(token, width, mapId, chunkId, hex);
    instructions.push({
      opcode, offset: byteOffset, byteOffset, operands,
    });
  }
  return instructions;
}

/**
 * Decodes one function chunk, returning the AST plus exact consumption.
 * Thin wrapper over decodeFunctionChunk: on success the whole input is
 * consumed, so `consumed === bytes.length`; anything else throws.
 * @param {Uint8Array} bytes
 * @param {any} [context]
 * @param {any} [geometry]
 */
export function decodeFunctions(bytes, context = {}, geometry = null) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError('decodeFunctions: expected Uint8Array');
  const instructions = decodeFunctionChunk(bytes, context, geometry);
  return { instructions, consumed: bytes.length };
}

/**
 * @param {any} ctx
 * @param {number} byteOffset
 * @param {string} message
 * @returns {never}
 */
function conditionError(ctx, byteOffset, message) {
  throw new ScriptDecodeError({
    mapId: ctx.mapId, chunkId: ctx.chunkId, byteOffset, hex: ctx.hex, message,
  });
}

/**
 * @param {Token} token
 * @param {any} ctx
 * @param {number} length
 * @returns {any[]}
 */
function parseBranchWindow(token, ctx, length) {
  const start = token.getPos();
  if (start + length > token.end) {
    conditionError(ctx, start, `Condition map ${ctx.mapId} chunk ${ctx.chunkId} branch at ${start}: ` +
      `need ${length} bytes, ${token.end - start} remain`);
  }
  // Window onto the same chunk bytes (never a reset-to-zero copy), so
  // every nested offset and error stays root-chunk relative.
  const sub = new Token(token.bytes, `Branch map ${ctx.mapId} chunk ${ctx.chunkId}`);
  sub.setOffset(start, start + length);
  const branchNodes = parseConditionNodes(sub, { ...ctx, depth: ctx.depth + 1 });
  if (!sub.isEnd()) {
    conditionError(ctx, start, `Condition map ${ctx.mapId} chunk ${ctx.chunkId} branch at ${start}: ` +
      `${sub.remaining} unconsumed bytes of ${length}`);
  }
  token.setStartOffset(start + length);
  return branchNodes;
}

/**
 * @param {Token} token
 * @param {any} ctx
 * @param {number} byteOffset
 * @returns {any}
 */
function parseBranchTable(token, ctx, byteOffset) {
  // doInterpreteSubEvent 0x391a0: u8 count, count u8 branch lengths,
  // then count payload blocks evaluated as recursive sub-streams.
  const count = readByte(token, ctx.mapId, ctx.chunkId, ctx.hex);
  const lengths = Array.from(readBytes(token, count, ctx.mapId, ctx.chunkId, ctx.hex));
  const branches = lengths.map((/** @type {number} */ length) => parseBranchWindow(token, ctx, length));
  return {
    kind: 'branch',
    offset: byteOffset,
    byteOffset,
    count,
    branchCount: count,
    lengths,
    byteLengths: lengths,
    branches,
  };
}

/**
 * @param {Token} token
 * @param {any} ctx
 * @param {number} id
 * @param {number} byteOffset
 * @returns {any}
 */
function parseCondNode(token, ctx, id, byteOffset) {
  // Condition code: 254 - byte, valid for codes 0..15 (pack geometry may
  // widen the table; the code identity and 254-base dispatch are shared).
  // Native EventMgr_onConditions out-of-range arm (0x38cdc -> 0x38d40):
  // codes outside 0..15 read 0 operands and evaluate to false without error.
  const code = 254 - id;
  const width = (code >= 0 && code <= ctx.g.conditionCodeMax) ? ctx.g.conditionWidths[code] : 0;
  const operands = readBytes(token, width, ctx.mapId, ctx.chunkId, ctx.hex);
  return {
    kind: 'cond', code, operands, offset: byteOffset, byteOffset,
  };
}

/**
 * @param {Token} token
 * @param {any} ctx
 * @returns {any[]}
 */
function parseConditionNodes(token, ctx) {
  const { functionCount, mapId, chunkId, hex, depth, budget } = ctx;
  if (depth > MAX_CONDITION_DEPTH) {
    conditionError(ctx, token.getPos(), `Condition map ${mapId} chunk ${chunkId}: branch depth ${depth} ` +
      `exceeds cap ${MAX_CONDITION_DEPTH}`);
  }
  const nodes = [];
  while (!token.isEnd()) {
    if (budget.nodes >= MAX_CONDITION_NODES) {
      conditionError(ctx, token.getPos(), `Condition map ${mapId} chunk ${chunkId}: node count ` +
        `exceeds cap ${MAX_CONDITION_NODES}`);
    }
    const byteOffset = token.getPos();
    const id = readByte(token, mapId, chunkId, hex);
    // Native dispatch order (doInterpreteEvent 0x390b4): function bound first
    // (ble), then the 0xFF branch marker, else a condition code (254 - byte).
    if (id <= functionCount) {
      budget.nodes += 1;
      nodes.push({ kind: 'func', id, offset: byteOffset, byteOffset });
    } else if (id === BRANCH_MARKER) {
      const node = parseBranchTable(token, ctx, byteOffset);
      budget.nodes += 1;
      nodes.push(node);
    } else {
      const node = parseCondNode(token, ctx, id, byteOffset);
      budget.nodes += 1;
      nodes.push(node);
    }
  }
  return nodes;
}

/**
 * Parses one condition chunk into event nodes with exact EOF consumption.
 * functionCount is the owning map's function chunk count as a native u8
 * (integer 0..255). Native dispatch: a byte at or below functionCount is a
 * function reference (equality is invalid and rejected), 0xFF opens a
 * recursive branch table, and any other byte is a condition encoded as
 * (254 - byte), valid for codes 0..15. All nested offsets stay root-chunk
 * relative. nodes are:
 * - {kind:'func', id, offset, byteOffset}
 * - {kind:'cond', code, operands, offset, byteOffset}
 * - {kind:'branch', offset, byteOffset, count, branchCount, lengths,
 *    byteLengths, branches}
 * Empty chunks yield []. The input is never mutated. Truncated containers,
 * out-of-range function references, and trailing unconsumed branch bytes
 * throw ScriptDecodeError; unknown codes throw UnsupportedOpcodeError.
 * @param {Uint8Array} bytes
 * @param {number} functionCount
 * @param {any} [context]
 * @param {any} [geometry]
 */
export function parseConditionChunk(bytes, functionCount, context = {}, geometry = null) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError('parseConditionChunk: expected Uint8Array');
  if (!Number.isInteger(functionCount) || functionCount < 0 || functionCount > 255) {
    throw new RangeError(`parseConditionChunk: invalid functionCount ${functionCount}`);
  }
  const g = normalizeGeometry(geometry);
  const { mapId, chunkId } = contextFields(context);
  const hex = toHex(bytes);
  const token = new Token(bytes, `Condition map ${mapId} chunk ${chunkId}`);
  return parseConditionNodes(token, {
    functionCount, mapId, chunkId, hex, depth: 0, budget: { nodes: 0 }, g,
  });
}

/**
 * Parses one condition chunk, returning the AST plus exact consumption.
 * Thin wrapper over parseConditionChunk: on success the whole input is
 * consumed, so `consumed === bytes.length`; empty streams yield [].
 * @param {Uint8Array} bytes
 * @param {number} functionCount
 * @param {any} [context]
 * @param {any} [geometry]
 */
export function decodeConditions(bytes, functionCount, context = {}, geometry = null) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError('decodeConditions: expected Uint8Array');
  const nodes = parseConditionChunk(bytes, functionCount, context, geometry);
  return { nodes, consumed: bytes.length };
}
