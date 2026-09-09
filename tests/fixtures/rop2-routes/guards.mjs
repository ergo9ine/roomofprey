/** Static condition-guard semantics for RoP2 ending invariants (NO VM import).
 *
 * A transcription of the native `EventMgr_onConditions @0x3f1c0` case bodies
 * (frozen in src/game/rop2/opcode.js + vm-rop2.js docs) keyed by condition
 * CODE, evaluated against a frozen route step bank. `extract-invariants.mjs`
 * records the predicates; `tests/rop2-ending-invariants.test.js` consumes
 * them. The point is that NOTHING here executes the VM: the guards come from
 * scenario bytes, so a VM-semantics bug cannot bake itself into this check.
 */

export const toS8 = (b) => (b >= 0x80 ? b - 256 : b);
const s16 = (lo, hi) => { const u = lo | (hi << 8); return u > 32767 ? u - 65536 : u; };
const bit = (arr, id) => (((arr ?? [])[id >> 3] ?? 0) >>> (id & 7)) & 1;
const bits2 = (arr, id) => (((arr ?? [])[id >> 2] ?? 0) >>> (6 - 2 * (id & 3))) & 3;

/**
 * Bank-checkable semantics per condition code. `check: null` families are
 * recorded in the fixture but not asserted (dynamic timer / non-gate setup).
 * Codes 1/10/11 follow the cond-semantics determination (case bodies of
 * `EventMgr_onConditions @0x3f1c0`, frozen in src/game/rop2/vm-rop2.js):
 *  - 1 `cursorTypeEq` compares the cursor MODE byte (domain {0 inspect,
 *    1 item-use, 2 give}) against the UNSIGNED operand;
 *  - 10 is the event TRIGGER-KIND byte (`_eventManager+0`) — not bank
 *    state, zero corpus sites, so not checkable;
 *  - 11 `useItemEq` is "the player is USING item N": the mode byte must be
 *    armed (`=== 1`) and the operand matches the u8 low byte of
 *    `_useData[0]` (`useData` rides in the frozen banks exactly like
 *    `useDataChar`).
 */
export const GUARD_SEMANTICS = Object.freeze({
  0: { check: 'char2bit' },
  1: { check: 'cursorMode' },
  2: { check: 'eventBits' },
  3: { check: 'profileBit' },
  4: { check: 'haveItem' },
  5: { check: 'keyword2bit' },
  6: { check: 'useChar' },
  7: { check: 'selectBit' },
  8: { check: 'situBit' },
  9: { check: null },
  10: { check: null },
  11: { check: 'useItem' },
});

/** Evaluate one recorded static guard predicate against a frozen bank. */
export function guardHolds(pred, bank) {
  const op = pred.operands;
  switch (pred.check) {
    case 'char2bit': return op[0] >= 0x80 ? false : bits2(bank.char, op[0]) === toS8(op[1]);
    case 'keyword2bit': return op[0] >= 0x80 ? false : bits2(bank.keywords, op[0]) === toS8(op[1]);
    case 'eventBits': {
      for (let k = 0; k < 6; k += 2) {
        const id = s16(op[k], op[k + 1]);
        if (id !== -1 && bit(bank.events, id) !== 1) return false;
      }
      return true;
    }
    case 'profileBit': return bit(bank.profileEndings, op[0]) === 1;
    case 'haveItem': return (bank.inventory ?? []).includes(toS8(op[0]));
    case 'cursorMode': return bank.cursorType === (op[0] & 0xff);
    case 'useItem': return bank.cursorType === 1 && (((bank.useData ?? [-1])[0] ?? -1) & 0xff) === op[0];
    case 'useChar': return (bank.useDataChar ?? 0) === op[0];
    case 'selectBit': return bit(bank.select, op[0]) === 1;
    case 'situBit': return bit(bank.situ, op[0]) === 1;
    default: return null;
  }
}
