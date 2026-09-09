/** S23-10: NetMenu_KeyPressed case 24 at 0x6ccc8 branches directly to
 *  pop {r4, pc} at 0x6cd78, ignoring all keys (Enter, '5', '1', CLR, arrows).
 *  A player cannot leave the SMS connecting screen with Enter or digit 5.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { netManageKey, createRoP2NetManage } from '../src/ui/rop2/netmanage.js';

test('S23-10: SMS connecting state 24 ignores all keys', () => {
  const s = {
    ...createRoP2NetManage(),
    netState: 24,
    cursor: 0,
  };

  const keys = ['OK', '5', '1', 'CLR', 'up', 'down', 'left', 'right'];
  for (const k of keys) {
    const res = netManageKey(s, k);
    assert.equal(res.effect, 'none', `state 24 ignores key ${k}`);
    assert.equal(res.state.netState, 24, `state remains 24 on key ${k}`);
  }
});
