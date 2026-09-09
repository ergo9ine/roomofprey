/** Static condition-guard semantics for RoP3 ending invariants (NO VM import).
 *
 * A transcription of the corrected RoP3 `EventMgr_onConditions @0x4b54c` case
 * bodies (the 19-code table of `.analysis/rop3/spec-port/conditions.md` step
 * 7), keyed by condition CODE and evaluated against a `bankView` snapshot.
 * `extract-invariants.mjs` records the predicates on every trigger chunk;
 * `tests/rop3-ending-invariants.test.js` consumes them. The point is that
 * NOTHING here executes the VM: the guards come from scenario bytes, so a
 * VM-semantics bug cannot bake itself into this check.
 */

const toS8 = (b) => (b >= 0x80 ? b - 256 : b);
const s16 = (lo, hi) => { const u = (lo | (hi << 8)) & 0xffff; return u > 32767 ? u - 65536 : u; };
const bit = (arr, id) => (((arr ?? [])[id >> 3] ?? 0) >>> (id & 7)) & 1;
const bits2 = (arr, id) => (((arr ?? [])[id >> 2] ?? 0) >>> ((3 - (id & 3)) * 2)) & 3;

/**
 * Evaluate one recorded static gate predicate against a frozen `bankView`.
 * Returns true/false, or null when the code's source is not carried by the
 * snapshot (timer remaining / event-trigger kind) — a null never fails a check.
 */
export function guardHolds(pred, bank) {
  const op = pred.operands;
  switch (pred.code) {
    case 0: return toS8(op[0]) >= 0 && toS8(op[0]) <= 15 ? bits2(bank.char, toS8(op[0])) === toS8(op[1]) : false;
    case 1: return (bank.cursorType & 0xff) === (op[0] & 0xff);
    case 2: {
      for (let k = 0; k < 6; k += 2) {
        const id = s16(op[k], op[k + 1]);
        if (id === -1) continue;
        if (id < 0 || id >= 752) return false;
        if (bit(bank.events, id) !== 1) return false;
      }
      return true;
    }
    case 3: return toS8(op[0]) >= 0 && toS8(op[0]) <= 31 ? bit(bank.profileEndings, toS8(op[0])) === 1 : false;
    case 4: { const hp = bank.charHp?.[toS8(op[0])] ?? 0; return toS8(op[2]) === 0 ? hp < toS8(op[1]) : hp >= toS8(op[1]); }
    case 5: return (bank.inventory ?? []).includes(op[0] & 0xff);
    case 6: return bits2(bank.keyword, toS8(op[0])) === toS8(op[1]);
    case 7: return (bank.useDataChar ?? 0) === (op[0] & 0xff);
    case 8: return bits2(bank.select, (op[1] + (op[0] << 2)) & 0xff) === 1;
    case 9: return bit(bank.situ, op[0] & 0xff) === 1;
    case 10: return null; // timer remaining not carried by bankView
    case 11: return null; // event trigger-kind not carried by bankView
    case 12: return (bank.cursorType & 0xff) === 1 && ((bank.useData ?? [-1])[0] ?? -1) === (op[0] & 0xff);
    default: return null; // codes 13..18 are side-effect pseudo-conditions (always true)
  }
}