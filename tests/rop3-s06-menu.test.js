/** S06 — in-game GameMenu touch/key gates (`GameMenu_checkTouchPoint @0x565d8`). */
import test from 'node:test';
import assert from 'node:assert/strict';

import { gameMenuActOutcome } from '../src/render/rop3/menu.js';

test('S06-16: only the tab acts 15000..15004 are dropped in UI2; centre 15007 still selects', () => {
  for (const act of [15000, 15001, 15002, 15003, 15004]) {
    assert.deepEqual(gameMenuActOutcome(act, { state: 2, currentTab: 0 }), { kind: 'drop' },
      `act ${act}: @0x56638-@0x56648 tests gmUiState==2`);
  }
  assert.deepEqual(gameMenuActOutcome(15007, { state: 2, currentTab: 0 }),
    { kind: 'key', key: -5 },
    'act 15007 @0x566a0 tests state==1 only, then sends OK @0x566b4');
  assert.deepEqual(gameMenuActOutcome(15007, { state: 1, currentTab: 0 }), { kind: 'drop' },
    'the open animation still refuses the centre touch');
  assert.deepEqual(gameMenuActOutcome(15005, { state: 2 }), { kind: 'key', key: -16 },
    'act 15005 has no state guard @0x566c0');
  assert.deepEqual(gameMenuActOutcome(15006, { state: 2 }), { kind: 'key', key: -16 });
});
