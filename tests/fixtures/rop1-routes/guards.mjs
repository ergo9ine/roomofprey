/** Static condition-guard semantics for RoP1 (NO VM import).
 *
 * Transcription of `GameSession.evaluateCondition` (`src/packs/rop1/application/vm.js`,
 * cases 5..14) evaluated against a plain bank snapshot. Codes 0..4 and 15
 * are side-effect commands that always succeed and never yield a need, so
 * they are absent here by construction:
 *   0 edge-map writer, 1 BGM, 2 door setup, 3 event-zone, 4 map-image,
 *   15 title suppress.
 */

const toS8 = (b) => (b >= 0x80 ? b - 256 : b);
const bit1 = (arr, id) => (((arr ?? [])[id >> 3] ?? 0) >>> (id & 7)) & 1;
const bits2 = (arr, id) => (((arr ?? [])[id >> 2] ?? 0) >>> (6 - 2 * (id & 3))) & 3;

/**
 * Evaluate one static gate predicate against a bank snapshot.
 * Returns true/false. All pack-1 predicate codes are bank-carried, so there
 * is no null (unknown) case: a false is a genuine failure.
 */
export function guardHolds(pred, bank) {
  const op = pred.operands ?? pred.ops ?? [];
  switch (pred.code) {
    case 5: return bits2(bank.char, toS8(op[0])) === (op[1] & 0xff);
    case 6: return (bank.cursorType ?? 0) === (op[0] & 0xff);
    case 7: return (bank.clearCount ?? 0) >= (op[0] & 0xff);
    case 8: return (bank.inventory ?? []).includes(toS8(op[0]));
    case 9: return ((bank.useData ?? [-1, -1, -1])[2] ?? -1) === (op[0] & 0xff);
    case 10: return bits2(bank.quest, op[0] & 0xff) === (op[1] & 3);
    case 11: return (op[0] === 255 || bit1(bank.events, op[0]) === 1)
      && (op[1] === 255 || bit1(bank.events, op[1]) === 1)
      && (op[2] === 255 || bit1(bank.events, op[2]) === 1);
    case 12: return (op[0] === 255 || bit1(bank.under, op[0]) === 1)
      && (op[1] === 255 || bit1(bank.under, op[1]) === 1)
      && (op[2] === 255 || bit1(bank.under, op[2]) === 1);
    case 13: return (bank.triggerType ?? 255) === (op[0] & 0xff);
    case 14: return (bank.cursorType ?? 0) === 1 && ((bank.useData ?? [-1])[0] ?? -1) === (op[0] & 0xff);
    default: return null; // codes 0..4, 15: commands, always true
  }
}
