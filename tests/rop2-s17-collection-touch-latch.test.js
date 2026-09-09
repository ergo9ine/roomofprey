/** S17-15 — one pending touch per rendered Collection frame.
 *
 *  Native (libroomofprey2.arm32):
 *   - EndMenu_OnMsgOpen @0x73568 installs MainFrame_ElementPointXY, whose
 *     PointPress is MainFrame_setTouchPoint @0x5be18: 0x5be28 loads the signed
 *     pending X and 0x5be2c-0x5be30 returns when it is > 0 — the second point
 *     is DISCARDED, not queued.
 *   - EndMenu_Render draws first and only then consumes the point
 *     (@0x73a4c-@0x73a68 → EndMenu_checkTouchPoint @0x73424); the owner clears
 *     it with MainFrame_initTouchPoint @0x5be94 at 0x73454.
 *   Two presses between two renders therefore move the cursor to cell 1 and
 *  leave the grid open (the second press is lost). The adapter must not open
 *  the detail from the discarded second contact.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createRoP2CollectionHubAdapter } from '../src/ui/rop2/host/collection-hub.js';

function makeContent() {
  return {
    endings: Array.from({ length: 30 }, (_, id) => ({ id, title: `e${id}`, outline: `o${id}`, dsc: `b${id}` })),
    keywords: [{ id: 0, category: 0, roomIdx: 0, subject: 'k0', dsc: 'd0' }],
    chars: [{ id: 0, name: 'c0', job: 'j0' }],
    profiles: [],
    textBanks: {},
    keywordById: new Map(),
    charById: new Map(),
    profileById: new Map(),
    itemById: new Map(),
    roomTitleByMap: new Map(),
  };
}

function mountHub() {
  const game = { itemSlots: [], collSwitch: 0 };
  const hub = createRoP2CollectionHubAdapter({
    publish: () => {},
    content: () => makeContent(),
    assets: () => ({}),
    session: {
      saveGameState: () => game,
      saveProfileState: () => ({ endings: [0, 0, 0, 0] }),
    },
  });
  assert.equal(hub.mount(), true);
  return hub;
}

test('S17-15 second touch before the next render is dropped (MainFrame_setTouchPoint @0x5be18)', () => {
  const hub = mountHub();
  hub.handleKey('OK'); // main -> endmenu, cell 0 selected
  assert.equal(hub.status().view, 'endmenu');
  assert.equal(hub.status().sel, 0);
  // (60,175) is cell 1 (26 + 24, 167).
  assert.equal(hub.handlePointer(60, 175), 'move', 'first press moves the cursor');
  assert.equal(hub.status().sel, 1);
  assert.equal(hub.handlePointer(60, 175), 'none',
    'move back means detail:open (the discarded second contact opened the description)');
  assert.equal(hub.status().view, 'endmenu', 'the grid stays open');
  assert.equal(hub.status().sel, 1);
  // The render consumes/clears the pending point; the next press is admitted
  // and re-taps the already selected cell (OK synth).
  hub.tick(50);
  assert.equal(hub.handlePointer(60, 175), 'detail:open');
  assert.equal(hub.status().view, 'detail');
});

test('S17-15 an X=0 point is overwritten (signed pending X <= 0, @0x5be28-@0x5be30)', () => {
  const hub = mountHub();
  hub.handleKey('OK'); // main -> endmenu, cell 0 selected
  assert.equal(hub.status().view, 'endmenu');
  // X=0 is a normal left-edge contact: outside the 26.. grid, so it is not
  // a row hit, but MainFrame_setTouchPoint still stores (0,100).
  assert.equal(hub.handlePointer(0, 100), 'none');
  assert.deepEqual(hub.status().pendingTouch, { x: 0, y: 100 });
  // The native guard only rejects a pending X *greater than zero*, so the
  // next point overwrites the slot and its cell is the one processed.
  assert.equal(hub.handlePointer(60, 175), 'move', 'X=0 does not block the next point');
  assert.equal(hub.status().sel, 1);
  assert.deepEqual(hub.status().pendingTouch, { x: 60, y: 175 });
  // The rendered frame consumes the pending point (MainFrame_initTouchPoint).
  hub.tick(50);
  assert.equal(hub.status().pendingTouch, null);
  assert.equal(hub.status().touchPending, false);
});

test('S17-15 a pending point owns the only slot: a cancel-band press is dropped too', () => {
  const hub = mountHub();
  hub.handleKey('OK'); // endmenu
  assert.equal(hub.handlePointer(60, 175), 'move');
  assert.equal(hub.handlePointer(120, 395), 'none',
    'the second point never reaches MenuFrame_selectClear @0x61c28');
  assert.equal(hub.status().view, 'endmenu', 'move back means the cancel band dismissed the list');
  hub.tick(50);
});
