import test from 'node:test';
import assert from 'node:assert/strict';
import { predicateReadBytes, predicateCommands, comparePredicateResults } from '../tools/rop-audit/rop1-predicates-cpu-audit.mjs';

const state = () => ({ eventBytes: Array(27).fill(0), underBytes: [0, 0, 0], charBytes: Array(7).fill(0), questBytes: Array(14).fill(0),
  itemSlots: [29], useData: [29, 0, 5], useCursorIdx: 0, cursorType: 1, clearCount: 1, triggerType: 255 });
test('predicate projection retains whole addressed bytes, including non-target bits', () => {
  const s = state(), before = predicateReadBytes(s, 11, [8, 255, 255]); s.eventBytes[1] = 128;
  assert.notDeepEqual(predicateReadBytes(s, 11, [8, 255, 255]), before);
  assert.deepEqual(predicateReadBytes(s, 11, [255, 255, 255]), []);
  s.charBytes[1] = 65; assert.deepEqual(predicateReadBytes(s, 5, [7, 1]), [65]);
  s.questBytes[2] = 19; assert.deepEqual(predicateReadBytes(s, 10, [11, 1]), [19]);
});
test('condition projections preserve native item/actor/cursor/clear/trigger inputs', () => {
  const s = state();
  assert.deepEqual(predicateReadBytes(s, 6, [1]), [1]); assert.deepEqual(predicateReadBytes(s, 7, [1]), [1]);
  assert.deepEqual(predicateReadBytes(s, 8, [29]), [29]); assert.deepEqual(predicateReadBytes(s, 9, [5]), [5]);
  assert.deepEqual(predicateReadBytes(s, 13, [255]), [255]); assert.deepEqual(predicateReadBytes(s, 14, [29]), [1, 29]);
  s.useData[0] = -1; assert.deepEqual(predicateReadBytes(s, 14, [29]), [1, -1]);
});
test('non-predicate and original out-of-bank access cannot be silently projected', () => {
  for (const [code, args] of [[4, [1, 0]], [5, [128, 0]], [10, [255, 0]], [11, [254, 255, 255]], [12, [24, 255, 255]]])
    assert.throws(() => predicateReadBytes(state(), code, args));
});
test('commands expose supplied native state and run original EventMgr through real Token parsing', () => {
  const c = predicateCommands([{ id: 0, state: 0, code: 14, operands: [29], expected: true }], [state()]);
  assert.deepEqual(c.at(-1), { call: 'EventMgr_onConditions', args: [14, { token_hex: '1d' }] });
  assert.equal(c.filter(c => c.write).length, 8);
  assert.deepEqual(c.find(c => c.write?.symbol === '_bag').write.hex, '1d' + 'ff'.repeat(14));
});
test('comparison fails closed on lost rows, wrong cursor or non-boolean native returns', () => {
  const cases = [{ id: 0, state: 0, expected: true }], states = [state()];
  const good = { status: 'CALLS_RETURNED', observations: [{ call: 'Cursor_getCursorType', r0: 1 }, { call: 'EventMgr_onConditions', r0: 1 }] };
  assert.equal(comparePredicateResults(cases, states, good)[0].equal, true);
  const diff = structuredClone(good); diff.observations[1].r0 = 0;
  assert.equal(comparePredicateResults(cases, states, diff)[0].equal, false);
  for (const bad of [{ ...good, observations: [] }, { ...good, observations: [{ call: 'Cursor_getCursorType', r0: 0 }, good.observations[1]] },
    { ...good, observations: [good.observations[0], { call: 'EventMgr_onConditions', r0: 2 }] }]) assert.throws(() => comparePredicateResults(cases, states, bad));
});
