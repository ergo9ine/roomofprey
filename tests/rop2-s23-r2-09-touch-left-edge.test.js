/** S23-09: Ranking and purchase menus accept touches on the leftmost logical
 *  screen column (x = 0) instead of discarding them at the adapter latch.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - MainFrame_setTouchPoint @0x5be18: `ldrsh ip, [_tPointX]; cmp ip, #0;
 *     bxgt lr` (@0x5be28..0x5be30) rejects replacement ONLY when the OLD
 *     pending signed X > 0; @0x5be34..0x5be40 stores the NEW (x, y) without
 *     requiring x > 0. MainFrame_isTouchState @0x5bf60 accepts x >= 0.
 *   - MenuFrame_selectClear @0x61c28 tests (0, H-9, W, 9) = (0, 391, 240, 9)
 *     inclusively via MainFrame_isPointInZone @0x5ba4c and posts CLR (-16)
 *     (@0x61cb4..0x61cb8).
 *   - NetMenu_checkTouchPoint @0x6a368 runs MenuFrame_selectClear first on
 *     ranking states 0/1 (@0x6a740 -> menu), shop state 30 (@0x6a778 -> menu),
 *     and detail/confirm/offline states 31-35 (@0x6a574 -> state 30 shop).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import { createRoP2KeyLatch, rop2SetTouchPoint, rop2TakeTouchPoint } from '../src/ui/rop2/keylatch.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';

const root = new URL('..', import.meta.url);
const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('public/assets2/content.json', root), 'utf8')));

function makeHarness() {
  let now = 100000;
  const ownedSlots = [];
  const latch = createRoP2KeyLatch();
  const canvas = {
    width: 240,
    height: 400,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
  };
  const mapper = {
    toLogical(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: Math.min(239, Math.max(0, Math.floor(((clientX - rect.left) * 240) / rect.width))),
        y: Math.min(399, Math.max(0, Math.floor(((clientY - rect.top) * 400) / rect.height))),
      };
    },
  };
  const adapter = createRoP2TitleAdapter({
    canvas,
    mapper,
    keyLatch: latch,
    onClearTouchPoint: () => rop2TakeTouchPoint(latch),
    publish: () => {},
    gameTickMs: 50,
    now: () => now,
    content: () => content,
    session: {
      titleActivate: () => {},
      titleHasSave: () => false,
      titleOnPhase: () => {},
      titleExit: () => {},
      saveItemState: () => ({ itemSlots: [...ownedSlots] }),
      titleLoadItemData: () => true,
      titlePurchaseItem: (item) => {
        const id = item === 0 ? 130 : 131;
        if (!ownedSlots.includes(id)) ownedSlots.push(id);
        return true;
      },
    },
  });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  assert.equal(adapter.status().phase, 'menu');

  const selectMenuRow = (target) => {
    while (adapter.status().cursor !== target) adapter.handleKey('down');
    adapter.handleKey('OK');
  };
  const advance = (ms) => {
    now += ms;
    const t = rop2TakeTouchPoint(latch);
    if (t) adapter.handlePointer(t.x, t.y);
    return adapter.tick(ms);
  };
  const hostTap = (clientX, clientY) => {
    const p = mapper.toLogical(clientX, clientY);
    assert.equal(rop2SetTouchPoint(latch, p.x, p.y), true);
  };
  return { adapter, selectMenuRow, advance, hostTap };
}

test('S23-09: left-edge cancel strip touch at (0, 398) cancels ranking prompt and retry to main menu', () => {
  const { adapter, selectMenuRow, advance, hostTap } = makeHarness();

  // Ranking state 0: host two-stage latch from client (0, 398) -> logical (0, 398) -> cancels to menu.
  selectMenuRow(3);
  assert.equal(adapter.status().phase, 'net');
  assert.equal(adapter.status().net.netState, 0);
  hostTap(0, 398);
  advance(50);
  assert.equal(adapter.status().phase, 'menu', 'ranking state 0 cancels to menu via host latch at (0, 398)');

  // Also verify handleClientPointer(0, 398) directly on ranking state 0.
  selectMenuRow(3);
  assert.equal(adapter.handleClientPointer(0, 398), 'latched');
  assert.deepEqual(adapter.getTouchPoint(), { x: 0, y: 398 });
  advance(50);
  assert.equal(adapter.status().phase, 'menu', 'ranking state 0 cancels to menu on (0, 398)');

  // Ranking state 1 (after offline timeout): (0, 398) cancels to menu.
  selectMenuRow(3);
  adapter.handleKey('left'); // select 예
  adapter.handleKey('OK'); // state 2 connecting
  assert.equal(adapter.status().net.netState, 2);
  advance(60200); // > 60000 ms wall timeout -> state 1 retry
  assert.equal(adapter.status().net.netState, 1);
  assert.equal(adapter.handlePointer(0, 398), 'latched');
  advance(50);
  assert.equal(adapter.status().phase, 'menu', 'ranking state 1 cancels to menu on (0, 398)');
});

test('S23-09: left-edge cancel strip touch at (0, 398) cancels purchase shop to menu and detail/confirmations to shop', () => {
  const { adapter, selectMenuRow, advance } = makeHarness();

  // State 30 shop -> main menu on (0, 398).
  selectMenuRow(4);
  assert.equal(adapter.status().phase, 'cash');
  assert.equal(adapter.status().cash.screen, 'shop');
  assert.equal(adapter.handleClientPointer(0, 398), 'latched');
  assert.deepEqual(adapter.getTouchPoint(), { x: 0, y: 398 });
  advance(50);
  assert.equal(adapter.status().phase, 'menu', 'cash shop state 30 cancels to menu on (0, 398)');

  // Reopen shop for detail (31/32) and confirmation screens (33, 34, 35).
  selectMenuRow(4);
  assert.equal(adapter.status().cash.screen, 'shop');

  // State 31 detail (item 0) -> shop on (0, 398).
  adapter.handleKey('OK');
  assert.equal(adapter.status().cash.screen, 'detail');
  assert.equal(adapter.plan().cashState, 31);
  assert.equal(adapter.handlePointer(0, 398), 'latched');
  advance(50);
  assert.equal(adapter.status().cash.screen, 'shop', 'state 31 detail cancels to shop on (0, 398)');

  // State 32 detail (item 1) -> shop on (0, 398).
  adapter.handleKey('down');
  adapter.handleKey('OK');
  assert.equal(adapter.status().cash.screen, 'detail');
  assert.equal(adapter.plan().cashState, 32);
  assert.equal(adapter.handlePointer(0, 398), 'latched');
  advance(50);
  assert.equal(adapter.status().cash.screen, 'shop', 'state 32 detail cancels to shop on (0, 398)');

  // State 33 confirmA -> shop on (0, 398).
  adapter.handleKey('OK'); // detail
  adapter.handleKey('OK'); // confirmA (33)
  assert.equal(adapter.status().cash.screen, 'confirmA');
  assert.equal(adapter.handlePointer(0, 398), 'latched');
  advance(50);
  assert.equal(adapter.status().cash.screen, 'shop', 'state 33 confirmA cancels to shop on (0, 398)');

  // State 34 confirmB -> shop on (0, 398).
  adapter.handleKey('OK'); // detail
  adapter.handleKey('OK'); // confirmA
  adapter.handleKey('OK'); // confirmB (34)
  assert.equal(adapter.status().cash.screen, 'confirmB');
  assert.equal(adapter.handlePointer(0, 398), 'latched');
  advance(50);
  assert.equal(adapter.status().cash.screen, 'shop', 'state 34 confirmB cancels to shop on (0, 398)');

  // State 35 offline (via hideNotify during pending) -> shop on (0, 398) if tapped after cleared,
  // and verify MainFrame_setTouchPoint @0x5be18 x==0 replacement vs x>0 retention.
  assert.equal(adapter.handlePointer(0, 200), 'latched', 'x=0 miss is stored');
  assert.equal(adapter.handlePointer(0, 398), 'latched', 'pending x=0 does NOT block replacement (cmp ip, #0; bxgt lr @0x5be2c..0x5be30)');
  assert.deepEqual(adapter.getTouchPoint(), { x: 0, y: 398 });
  advance(50);
  assert.equal(adapter.status().phase, 'menu', 'replacement (0, 398) cancels shop to menu');

  selectMenuRow(4);
  assert.equal(adapter.handlePointer(1, 200), 'latched', 'x=1 miss is stored');
  assert.equal(adapter.handlePointer(0, 398), 'dropped', 'pending x>0 DOES block replacement (@0x5be2c..0x5be30)');
  assert.deepEqual(adapter.getTouchPoint(), { x: 1, y: 200 });
  advance(50);
  assert.equal(adapter.status().phase, 'cash', 'dropped (0, 398) did not cancel');
});
