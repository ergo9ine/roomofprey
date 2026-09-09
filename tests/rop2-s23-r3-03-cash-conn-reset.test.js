/** S23-03 (round 3) — a root-to-cash entry reloads CONN and resets its cell.
 *
 *  Native: leaving a network screen runs NetMenu_FreeRes @0x6c660 ->
 *  SP_releaseSpResS; the Gbm_ReleaseImage -> UM_knlFree path clears the
 *  SPR_CONN image pointer (@0x75f80..0x75f84). Opening the cash shop calls
 *  NetMenu_Init @0x6c7a8, which sees the zero pointer and reloads
 *  SPR_CONN/IMG_CONN (@0x6c7bc..0x6c7d8). SP_loadSprite @0x72a18..0x72a20
 *  unconditionally stores 0 at loaded-sprite +0x38; SP_loadSpResS passes
 *  _cSprConn+8 as that sprite, so _cSprConn+0x40 (the connection frame byte)
 *  resets to 0. NetMenu_Render state 2 @0x6c2f0 draws the current cell before
 *  incrementing it @0x6c31c, so the first cash connecting picture is cell 0
 *  even if the preceding ranking attempt advanced the owner to cell 1.
 *
 *  Retries and the success-to-shop path never FreeRes/Init, so they keep the
 *  loaded cell. The test drives the real title adapter end to end.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import { ROP2_MAIN_MENU_ROWS } from '../src/render/rop2/title.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';

const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8')));

function harness() {
  let now = 100000;
  let collSwitch = 0;
  const itemSlots = [];
  const purchases = [];
  const adapter = createRoP2TitleAdapter({
    gameTickMs: 50,
    now: () => now,
    content: () => content,
    publish: () => {},
    session: {
      titleActivate: () => {},
      titleHasSave: () => false,
      titleOnPhase: () => {},
      titleExit: () => {},
      titleLoadItemData: () => true,
      titlePurchaseItem: (item) => {
        const type = item === 0 ? 130 : 131;
        if (!itemSlots.includes(type)) itemSlots.push(type);
        collSwitch |= 1 << item;
        purchases.push({ item, itemSlots: [...itemSlots], collSwitch });
        return true;
      },
    },
  });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  const openRow = (i) => {
    const { x, y } = ROP2_MAIN_MENU_ROWS[i].origin;
    for (let k = 0; k < 3; k += 1) {
      adapter.handlePointer(x, y);
      if (adapter.status().phase !== 'menu') return;
      adapter.tick(50);
    }
  };
  return { adapter, openRow, purchases, advance: (ms) => { now += ms; return adapter.tick(ms); } };
}

test('S23-03: root cash entry resets the CONN cell after a ranking attempt', () => {
  const { adapter, openRow, advance } = harness();

  // Ranking row: one Yes attempt renders a 200 ms connecting frame and
  // advances the stored sprite cell to 1.
  openRow(3);
  assert.equal(adapter.status().phase, 'net');
  assert.equal(adapter.handleKey('left'), 'move');
  assert.equal(adapter.handleKey('OK'), 'net-attempt');
  for (let i = 0; i < 4; i += 1) advance(50);
  assert.equal(adapter.status().net.connCell, 1, 'ranking attempt advanced CONN to cell 1');

  // Hide enters the native retry popup; CLR closes the network owner
  // (NetMenu_ChangeMainMenuFrame -> FreeRes) back to the root.
  assert.equal(adapter.hideNotify(), 'net-fail');
  assert.equal(adapter.status().net.netState, 1);
  adapter.handleKey('CLR');
  assert.equal(adapter.status().phase, 'menu');

  // Cash row: detail -> confirm A -> confirm B(No) -> Yes -> pending.
  openRow(4);
  assert.equal(adapter.status().phase, 'cash');
  assert.equal(adapter.handleKey('OK'), 'cash-detail');
  assert.equal(adapter.handleKey('OK'), 'cash-confirm-a');
  assert.equal(adapter.handleKey('OK'), 'cash-confirm-b');
  assert.equal(adapter.handleKey('left'), 'move');
  assert.equal(adapter.handleKey('OK'), 'cash-attempt');
  assert.equal(adapter.status().cash.screen, 'pending');

  // NetMenu_Init reloaded SPR_CONN, SP_loadSprite zeroed +0x40, and the first
  // state-2 draw uses the pre-increment cell 0.
  assert.equal(adapter.status().cash.pendingCell, 0, 'cash entry reloads CONN at cell 0');
  const plan = adapter.plan();
  const sprite = plan.draws.find((d) => d.kind === 'sprite');
  assert.equal(plan.kind, 'rop2-net-connecting');
  assert.equal(sprite.cell, 0, 'first purchase connecting picture uses SPR_CONN action 0 cell 0');
});
