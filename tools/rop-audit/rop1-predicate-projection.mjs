// Shared state/read-byte projection for the Pack 1 predicate CPU audit
// (QA-05). The projection copies the raw bytes the original ARM predicates
// read from a model checkpoint; it never retains the checkpoint session.
//
// Foot contact is not the web cursor type: `src/packs/rop1/application/vm.js`
// `evaluateCondition` supplies the native temporary cursor type 2 while
// `nativeCursorInput.contact.mode === 'foot'` (condition 6 compares 2 and
// condition 14 is false). `predicateState` therefore records the web type
// separately (`originalWebCursor`, `contactFoot`) and the effective native
// type in `cursorType`, so the supplied ARM state and the
// `Cursor_getCursorType` readback both see type 2 for foot contact.
import assert from 'node:assert/strict';
import { nativeSequenceCollisionRect } from '../../src/packs/rop1/domain/cursor-geometry.js';

export const BANKS = { eventBytes: ['_switchEvent', 27], underBytes: ['_switchUnder', 3], charBytes: ['_switchChar', 7], questBytes: ['_switchQuest', 14] };

/** True when the session's native cursor input reports foot contact. */
export function isFootContact(s) {
  return s?.nativeCursorInput?.contact?.mode === 'foot';
}

export function predicateState(s) {
  const g = s.game, state = {};
  for (const [key, [, size]] of Object.entries(BANKS)) {
    assert.ok(g[key].length <= size, `Earned ${key} exceeds original object`);
    state[key] = Array.from({ length: size }, (_, n) => g[key][n] ?? 0);
  }
  assert.ok(g.itemSlots.length <= 15 && g.itemSlots.every(i => Number.isInteger(i) && i >= 0 && i < 100));
  const contactFoot = isFootContact(s);
  state.itemSlots = [...g.itemSlots]; state.useData = [...g.useData]; state.useCursorIdx = g.useCursorIdx;
  state.originalWebCursor = g.cursorType; state.contactFoot = contactFoot;
  state.cursorType = contactFoot ? 2 : g.cursorType;
  state.clearCount = g.clearCount; state.triggerType = g.triggerType;
  return state;
}
export function predicateReadBytes(state, code, operands) {
  const byteAt = (bank, at) => { assert.ok(Number.isInteger(at) && at >= 0 && at < state[bank].length, 'Predicate reads beyond declared bank'); return state[bank][at]; };
  // Raw bytes, not model getters/booleans: a bad bit mask in the web model
  // must not collapse two native-distinguishable cases into the same key.
  switch (code) {
    case 5: assert.ok(operands[0] < 128); return [byteAt('charBytes', operands[0] >> 2)];
    case 6: return [state.cursorType];
    case 7: return [state.clearCount];
    case 8: return [...state.itemSlots];
    case 9: return [state.useData[2]];
    case 10: return [byteAt('questBytes', operands[0] >> 2)];
    case 11: return operands.filter(i => i !== 255).map(i => byteAt('eventBytes', i >> 3));
    case 12: return operands.filter(i => i !== 255).map(i => byteAt('underBytes', i >> 3));
    case 13: return [state.triggerType];
    case 14: return [state.cursorType, state.useData[0]];
    default: throw new Error('Only original pure predicates 5..14');
  }
}

/**
 * Incremental predicate-case collector (QA-05 streaming fix).
 *
 * Checkpoints are processed inside the replay callback and only their
 * projected state/read-byte cases are retained — never a forked session
 * clone per checkpoint. `add` returns false for an already-seen
 * checkpoint key without evaluating again. Cases merge only on identical
 * [predicate signature, raw read bytes]; a conflicting model outcome for
 * the same key means the projection omitted model-relevant state and
 * fails closed.
 *
 * `predicates` is a Map (or [signature, predicate] entries) as built by
 * `buildPredicateCases`; `evaluate(predicate, state)` must return the
 * model outcome (a boolean) for that checkpoint.
 */
export function createPredicateCaseCollector(predicates) {
  const entries = predicates instanceof Map ? [...predicates.entries()] : [...predicates];
  const seenCheckpoints = new Set(), states = [], stateIds = new Map(), cases = new Map();
  return {
    add(s, source, checkpointKey, evaluate) {
      if (seenCheckpoints.has(checkpointKey)) return false;
      seenCheckpoints.add(checkpointKey);
      const state = predicateState(s), stateKey = JSON.stringify(state);
      if (!stateIds.has(stateKey)) { stateIds.set(stateKey, states.length); states.push(state); }
      const stateId = stateIds.get(stateKey);
      for (const [sig, p] of entries) {
        const read = predicateReadBytes(state, p.code, p.operands);
        const expected = evaluate(p, state);
        assert.equal(typeof expected, 'boolean');
        const key = JSON.stringify([sig, read]);
        if (!cases.has(key)) cases.set(key, { id: cases.size, predicate: sig, code: p.code, operands: p.operands, read_bytes: read, state: stateId, source, expected, represented_checkpoints: 0 });
        const c = cases.get(key); assert.equal(c.expected, expected, 'Read-byte projection omitted model-relevant state'); c.represented_checkpoints++;
      }
      return true;
    },
    result() {
      return { states, cases: [...cases.values()], checkpoints: seenCheckpoints.size };
    },
  };
}

/** Signed 8-bit reinterpretation used by the native collision loader. */
export const signedByte = value => (value << 24) >> 24;

/**
 * Actual Pack 1 native cursor-contact rectangle for one sprite motion:
 * the last present direction-1 A rectangle across the whole sequence,
 * with signed-byte offsets/sizes, and a zero-extent rectangle at the
 * sprite position when no frame presents A (including an absent/empty
 * sequence). This is the `scanNativeContactSprites` path in
 * `src/packs/rop1/application/player-actions.js`; it is NOT the generic scene-layout
 * `hitTest`/`spriteCollisionRect` frame-0 A/B union.
 */
export function nativeCursorContactRect(def, x = 0, y = 0, motion = 0) {
  return nativeSequenceCollisionRect(def, x, y, motion);
}
