/** GAME-PACK 3 (RoP3) opcode geometry — the 107-opcode / 19-code tables.
 *
 * WAVE-2 (the VM job) replaces the WAVE-1 staging tables with the NATIVE
 * derivations frozen in `.analysis/rop3/spec-port/opcodes.md` step 1 and
 * `.analysis/rop3/spec-port/conditions.md` step 3. The widths are no longer
 * the corpus-solver's (`funcwidths-best3.json`, wrong on 17 opcodes —
 * opcodes.md step 3): they come from the handler code itself — the runtime
 * signed-byte width table at 0x9fd84 inside `EventMgr_setMovePos` (ops 1..9),
 * the per-family token prefetchers `EventMgr_getScreenEffectToken @0x42ed4`
 * (ops 63..86), `EventMgr_getTextScriptToken @0x42fe8` (ops 44..60),
 * `EventMgr_setSwitch @0x44ee0` (ops 93..106 — kills the pin file's
 * 93:1/94:1/102:2), and the inline `mov r2,#N` before `Token_get` for the
 * rest. Validation: 3774/3774 function chunks walk to exact EOF with the
 * escape rule below and ZERO per-chunk exemptions (RoP2 needed the 90:53
 * variant; RoP3 needs nothing — `FUNCTION_WIDTH_VARIANTS_ROP2` is NOT
 * ported). Condition widths: all 19 confirmed exact against the
 * `EventMgr_onConditions @0x4b54c` case bodies, 2923/2923 cond chunks
 * exact-EOF with the strict parser in `cond.js`.
 *
 * The condition LABELS are the CORRECTED semantics from `conditions.md` —
 * code 7 is the item-use ACTOR (`useCharEq`, not "curMap"), code 11 the event
 * TRIGGER-KIND byte (`eventKindEq`, not "hero"), code 12 "using item N"
 * (`useItemIdEq`, not "globalWord"), code 15 the EDGE MAP setter
 * (`setEdgeMap`, not "frameByteWr"). Operand sources are runtime-guarded by
 * `cond-sources.js` + `cond-probe.js`; the parser geometry here only carries
 * widths and names.
 */
import {
  ScriptDecodeError,
  createUnsupportedOpcodeError,
} from '../../../game/script.js';
import { hexToBytes } from '../../../game/opening.js';

/** RoP3 function opcodes are bytes 0..106 (107-op space, EventMgr_onFunctions
 *  @0x4ac58 `cmp r0,#0x6a` + `addls pc,pc,r0,lsl #2`, table 0x4AC88 — NOT
 *  0x4AC84, the out-of-range default; funcwidths-native3.json's "table0" is
 *  that off-by-one and was NOT consumed here). */
export const FUNCTION_OPCODE_MAX_ROP3 = 106;

/** RoP3 condition predicate codes are 0..18 (19 families). */
export const CONDITION_CODE_MAX_ROP3 = 18;

/** Frozen native width table, opcodes.md step 1 (operand bytes AFTER the
 *  opcode byte). Sum-checks: widths[8]=4 widths[17]=8 widths[29]=3
 *  widths[35]=4 widths[42]=6 widths[63]=2 widths[65]=2 widths[66]=3
 *  widths[67]=3 widths[69]=1 widths[75]=2 widths[77]=2 widths[78]=4
 *  widths[79]=0 widths[93]=2 widths[94]=2 widths[102]=1.
 *  The 38 residual corpus defects of the solver table resolve on exactly
 *  these 17 corrections (opcodes.md step 3): op8 1→4, op17 4→8, op29 0→3,
 *  op35 0→4, op42 0→6, op63 0→2, op65 0→2, op66 2→3, op67 0→3, op69 7→1,
 *  op75 0→2, op77 1→2, op78 0→4, op79 1→0, op93 1→2, op94 1→2, op102 2→1. */
export const FUNCTION_WIDTHS_ROP3 = Object.freeze([
  2, 4, 5, 5, 5, 1, 1, 2, 4, 5,
  2, 0, 2, 1, 0, 3, 4, 8, 1, 1,
  1, 0, 1, 2, 1, 0, 1, 1, 0, 3,
  0, 3, 3, 2, 3, 4, 1, 1, 1, 4,
  2, 2, 6, 3, 8, 6, 0, 0, 2, 3,
  3, 0, 3, 2, 2, 3, 2, 2, 0, 1,
  1, 1, 0, 2, 1, 2, 3, 3, 3, 1,
  3, 5, 3, 2, 1, 2, 1, 2, 4, 0,
  8, 1, 5, 8, 1, 2, 8, 5, 4, 7,
  6, 1, 1, 2, 2, 1, 3, 1, 2, 2,
  2, 1, 1, 1, 3, 2, 3,
]);

/** Exact condition-code parameter byte lengths, indices 0..18 —
 *  conditions.md step 3, confirmed against every case body and the
 *  2923/2923 exact-EOF corpus walk. */
export const CONDITION_WIDTHS_ROP3 = Object.freeze([
  2, 1, 6, 1, 3, 1, 2, 1, 2, 1, 2, 1, 1, 6, 4, 2, 3, 7, 6,
]);

/** Native predicate names by CORRECTED RoP3 code (conditions.md steps
 *  4..22; the four fact-sheet relabels: 7 useCharEq, 11 eventKindEq,
 *  12 useItemIdEq, 15 setEdgeMap). Codes 13..18 are side-effect
 *  pseudo-conditions that always return true. */
export const CONDITION_NAMES_ROP3 = Object.freeze([
  'charSwitchEq', 'cursorTypeEq', 'defaultSwTriple', 'endBit', 'charHp', 'haveItem',
  'keywordSwitchEq', 'useCharEq', 'selectSwitchEq', 'situSwitchEq', 'timerRemain',
  'eventKindEq', 'useItemIdEq', 'setBgiType', 'setFgiRgbType', 'setEdgeMap',
  'doorWH', 'makeEventZone', 'makeParObj',
]);

/** Dead function opcodes (0 occurrences across all 3774 chunks under the
 *  frozen table): opcodes.md step 22. Still fully implemented — a mis-width
 *  would desync the walk. */
export const DEAD_FUNCTION_OPS_ROP3 = Object.freeze([0, 42, 63, 65, 66, 100]);

/** Game-3 decode geometry, shaped for `script.js` normalizeGeometry — the
 *  RoP2 grammar preserved (signed branch counts, NUL-inclusive strings). */
export const ROP3_GEOMETRY = Object.freeze({
  functionOpcodeMax: FUNCTION_OPCODE_MAX_ROP3,
  functionWidths: FUNCTION_WIDTHS_ROP3,
  conditionCodeMax: CONDITION_CODE_MAX_ROP3,
  conditionWidths: CONDITION_WIDTHS_ROP3,
  branchCountSigned: true,
  nulInclusiveStrings: true,
});

/**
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

function toHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

/**
 * Decodes one RoP3 function chunk into instructions
 * [{opcode, offset, byteOffset, operands, escape?}] with EXACT EOF
 * consumption (the shared `decodeFunctionChunk` cannot be used: it has no
 * 0xFF escape and opcodes are bounded by functionOpcodeMax=106, so 0xFF
 * would throw UnsupportedOpcodeError at a legal native stream position).
 * Truncation throws ScriptDecodeError; opcode bytes 107..254 decode as
 * zero-width out-of-range instructions (native default arm @0x4ac84).
 */
export function decodeRoP3FunctionChunk(input, context = {}, geometry = ROP3_GEOMETRY) {
  const bytes = input instanceof Uint8Array ? input : hexToBytes(input);
  const widths = geometry?.functionWidths ?? FUNCTION_WIDTHS_ROP3;
  const maxOp = geometry?.functionOpcodeMax ?? FUNCTION_OPCODE_MAX_ROP3;
  const mapId = context.mapId ?? null;
  const chunkId = context.chunkId ?? null;
  const hex = toHex(bytes);
  const instructions = [];
  let p = 0;
  while (p < bytes.length) {
    const byteOffset = p;
    const opcode = bytes[p];
    if (opcode === 0xff) {
      if (p + FUNCTION_ESCAPE_BYTES > bytes.length) {
        throw new ScriptDecodeError({
          mapId, chunkId, byteOffset, hex,
          message: `Function map ${mapId} chunk ${chunkId} offset ${byteOffset}: 0xFF escape needs ${FUNCTION_ESCAPE_BYTES} bytes, ${bytes.length - p} remain`,
        });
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
      throw createUnsupportedOpcodeError({ kind: 'function', mapId, chunkId, byteOffset, opcode, hex });
    }
    const width = widths[opcode];
    if (p + 1 + width > bytes.length) {
      throw new ScriptDecodeError({
        mapId, chunkId, byteOffset, opcode, hex,
        message: `Function map ${mapId} chunk ${chunkId} offset ${byteOffset}: opcode ${opcode} needs ${width} operand bytes, ${bytes.length - p - 1} remain`,
      });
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
