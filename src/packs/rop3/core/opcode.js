// @ts-check
/** GAME-PACK 3 (RoP3) opcode geometry — explicit named re-export wrapper
 * over the shared Classic tables in `src/platform/classic/opcode-tables.js`
 * (promoted verbatim values and export names; see that module for the
 * native-evidence provenance of every width). Local helpers
 * `FUNCTION_ESCAPE_BYTES`, `decodeRoP3FunctionChunk`, and
 * `assertWidthTables` stay here.
 */
import {
  ScriptDecodeError,
  createUnsupportedOpcodeError,
} from '../../../platform/classic/script.js';
import { hexToBytes } from '../../../platform/classic/opening.js';
import {
  CONDITION_CODE_MAX_ROP3,
  CONDITION_NAMES_ROP3,
  CONDITION_WIDTHS_ROP3,
  DEAD_FUNCTION_OPS_ROP3,
  FUNCTION_OPCODE_MAX_ROP3,
  FUNCTION_WIDTHS_ROP3,
  ROP3_GEOMETRY,
} from '../../../platform/classic/opcode-tables.js';

export {
  CONDITION_CODE_MAX_ROP3,
  CONDITION_NAMES_ROP3,
  CONDITION_WIDTHS_ROP3,
  DEAD_FUNCTION_OPS_ROP3,
  FUNCTION_OPCODE_MAX_ROP3,
  FUNCTION_WIDTHS_ROP3,
  ROP3_GEOMETRY,
};

/*
 * Native `EventMgr_doInterpreteScript @0x4b4ac` escape rule: an 0xFF OPCODE
 * byte in a FUNCTION stream is NOT an opcode — it consumes TWO further bytes
 * (total 3). If the first of those is zero the native falls through to
 * `onFunctions` with op = -1 (out of range → default → the 0x4ae44 skip-gated
 * epilogue); otherwise it simply resumes at the next opcode. Both are inert
 * for the port's pump policy, so the decoder records the escape as an
 * instruction with `escape: true` and `opcode: -1`, consuming 3 bytes.
 *
 * Measured fact from the wave-2 corpus re-walk: under the frozen native table
 * NO chunk ever presents 0xFF at an instruction boundary (the single escape
 * vm-runtime.md step 10 cites — SCR_M_95 F1 @23, bytes ff 00 0d — is eaten by
 * op56's 2 operands @22 under the native widths; that site only aligned to a
 * boundary under the intermediate screen-effect patch set). The rule is
 * implemented because the NATIVE has it; the walk test asserts the observed
 * escape count is 0.
 */
export const FUNCTION_ESCAPE_BYTES = 3;

/**
 * @param {any} bytes
 */
function toHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

/*
 * Decodes one RoP3 function chunk into instructions
 * [{opcode, offset, byteOffset, operands, escape?}] with EXACT EOF
 * consumption (the shared `decodeFunctionChunk` cannot be used: it has no
 * 0xFF escape and opcodes are bounded by functionOpcodeMax=106, so 0xFF
 * would throw UnsupportedOpcodeError at a legal native stream position).
 * Truncation throws ScriptDecodeError; opcode bytes 107..254 decode as
 * zero-width out-of-range instructions (native default arm @0x4ac84).
 */
/**
 * @param {any} input
 * @param {any} context
 * @param {any} geometry
 */
export function decodeRoP3FunctionChunk(input, context = {}, geometry = ROP3_GEOMETRY) {
  const bytes = input instanceof Uint8Array ? input : hexToBytes(input);
  const widths = geometry?.functionWidths ?? FUNCTION_WIDTHS_ROP3;
  const maxOp = geometry?.functionOpcodeMax ?? FUNCTION_OPCODE_MAX_ROP3;
  const mapId = context.mapId ?? null;
  const chunkId = context.chunkId ?? null;
  const hex = /** @type {any} */ (toHex(bytes));
  const instructions = [];
  let p = 0;
  while (p < bytes.length) {
    const byteOffset = /** @type {any} */ (p);
    const opcode = bytes[p];
    if (opcode === 0xff) {
      if (p + FUNCTION_ESCAPE_BYTES > bytes.length) {
        throw new ScriptDecodeError(/** @type {any} */ ({
          mapId, chunkId, byteOffset, hex,
          message: `Function map ${mapId} chunk ${chunkId} offset ${byteOffset}: 0xFF escape needs ${FUNCTION_ESCAPE_BYTES} bytes, ${bytes.length - p} remain`,
        }));
      }
      instructions.push({
        opcode: -1, escape: true, offset: byteOffset, byteOffset,
        operands: Uint8Array.from(bytes.subarray(p + 1, p + FUNCTION_ESCAPE_BYTES)),
      });
      p += FUNCTION_ESCAPE_BYTES;
      continue;
    }
    if (opcode > maxOp) {
      // [rop3-parity-vm] EventMgr_onFunctions @0x4ac7c `cmp r0,#0x6a; addls`:
      // any other byte (107..254) takes the default arm @0x4ac84 -> the skip
      // epilogue @0x4ae44 with NO Token_get (0 operand bytes). Recorded as a
      // zero-width instruction the VM executes as a yield-unless-skipping.
      if (geometry === ROP3_GEOMETRY || geometry?.functionOpcodeMax === FUNCTION_OPCODE_MAX_ROP3) {
        instructions.push({ opcode, offset: byteOffset, byteOffset, operands: new Uint8Array(0), outOfRange: true });
        p += 1;
        continue;
      }
      throw createUnsupportedOpcodeError(/** @type {any} */ ({ kind: 'function', mapId, chunkId, byteOffset, opcode, hex }));
    }
    const width = widths[opcode];
    if (p + 1 + width > bytes.length) {
      throw new ScriptDecodeError(/** @type {any} */ ({
        mapId, chunkId, byteOffset, opcode, hex,
        message: `Function map ${mapId} chunk ${chunkId} offset ${byteOffset}: opcode ${opcode} needs ${width} operand bytes, ${bytes.length - p - 1} remain`,
      }));
    }
    instructions.push({
      opcode, offset: byteOffset, byteOffset,
      operands: Uint8Array.from(bytes.subarray(p + 1, p + 1 + width)),
    });
    p += 1 + width;
  }
  return instructions;
}

/** Table integrity self-check (also used by the width-parity test). */
export function assertWidthTables() {
  if (FUNCTION_WIDTHS_ROP3.length !== FUNCTION_OPCODE_MAX_ROP3 + 1) {
    throw new RangeError(`FUNCTION_WIDTHS_ROP3: ${FUNCTION_WIDTHS_ROP3.length} entries, expected ${FUNCTION_OPCODE_MAX_ROP3 + 1}`);
  }
  if (CONDITION_WIDTHS_ROP3.length !== CONDITION_CODE_MAX_ROP3 + 1) {
    throw new RangeError(`CONDITION_WIDTHS_ROP3: ${CONDITION_WIDTHS_ROP3.length} entries, expected ${CONDITION_CODE_MAX_ROP3 + 1}`);
  }
  const checks = [[8, 4], [17, 8], [29, 3], [35, 4], [42, 6], [63, 2], [65, 2], [66, 3], [67, 3],
    [69, 1], [75, 2], [77, 2], [78, 4], [79, 0], [93, 2], [94, 2], [102, 1], [87, 5], [88, 4], [89, 7], [90, 6]];
  for (const [op, w] of checks) {
    if (FUNCTION_WIDTHS_ROP3[op] !== w) {
      throw new RangeError(`FUNCTION_WIDTHS_ROP3[${op}] = ${FUNCTION_WIDTHS_ROP3[op]}, frozen value ${w}`);
    }
  }
  return true;
}

assertWidthTables();
