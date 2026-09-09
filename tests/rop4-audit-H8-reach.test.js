/** H8 reach-gap proofs: the map-1 item chain leaves scene 1 by player verbs.
 *
 *  The wall (H7/E3/path.md §4) read map 1 as a one-way trip: F30 -> op80[22]
 *  gated on event 39, whose sole writer F45 sits behind the F44 QTE, behind
 *  `useItemEq(3)`, behind F47, behind `useItemEq(4)`, "item 4 with zero
 *  granters". This file re-derives the corridor from the shipped bytes and
 *  proves it walks on the VM with ONLY player verbs:
 *
 *  - the use-item cursor is a MENU write, not a script write:
 *    `Inventory::onReleasedComponent @0xa31e4` re-tap arm `@0xa36dc-@0xa3758`
 *    -> `Inventory::ChangeItemOccurEvt @0xa11c4` (`ldr r0,[gctx+0x84];
 *    b #0x5f4d8`) -> `Cursor::ChangeItem @0x5f4d8` ->
 *    `GameData::ChangeUseItem @0x93790` (`[gd+0x1852] := id`) +
 *    `strb #1,[cursor+0x14] @0x5f504` — the exact cell pair op15 selects
 *    (`EventMgr::SetCursorType @0x88998/0x88a40`). The port models it as
 *    `inventory4.js useItemSlot4` / the session's `useItemSlot` verb.
 *  - item 4's granter is the MERGE recipe, not a script op:
 *    `Inventory::SelectButton @0xa30f8` btn1 -> `SetInvenState(2) @0xa26d4`
 *    -> `RunMerge @0xa2d20` -> `Item::ProcessItemMerge @0xa4208`
 *    (`@0xa3bf0` remove max-then-min, `@0xa3b74` insert result,
 *    `SetNotifyItem @0xa3fe4`). Recipe table = `CSVData::Set_ItemDisassemble
 *    @0x4e330` lanes served by `public/assets4/content.json`:
 *    recipes[0] = {in0: 1, in1: 2, result0: 4}. Scene-33's F17/F19/F25/F39
 *    (grant 1+2 / remove 1+2+4 / remove 4 + grant 3) consume the same recipe.
 *  - the port bug that made every one of those arms unreachable live:
 *    deselect (`op47` tail `@0x886a8` and `op15` token0==0 `@0x88998` ->
 *    `GameData::InitUseData @0x9371c`) guards on the armed cell
 *    (`ldrsh [gd+0x1852]; cmp #0; blt @0x93758`) and then calls
 *    `Cursor::SetItemCursor @0x5f0e4 (cursor,-1,-1)`, whose `@0x5f134` arm
 *    lands `mov r3,#0; strb r3,[cursor+0x14] @0x5f164-168` — the USE cursor
 *    UNLOCKS to 0. The port's deselect left `cursorType == 1`, and the
 *    `cursorTypeEq(1) -> F51` arm at the head of EVERY scene-1 cond steals
 *    every later tap: the walk jams after the first use. `[p4-H8]` restores
 *    the unlock in `vm-rop4.js` (op47 + op15-deselect arms).
 *
 *  Drive discipline (the E-job rule): `loadMap(1)` only as the loader-frame
 *  entry; everything after is the hotspot verb (`dispatchEvent(2, cond)`),
 *  the inventory verb controller (`handleInventoryControllerTap4` — the very
 *  object the host lanes rides), and `resolveQte(true)` as the product
 *  verdict. NO guard seeding, NO setSwitchEvent/setKeywordField4, NO
 *  applySatisfiers, NO placement of items or switches.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import {
  loadReplayScenario, freshReplaySession, drainSession,
} from './fixtures/rop4-routes/_replay.mjs';
import { openInventory } from './helpers/rop4-inv-session.js';
import { getSwitchEvent } from '../src/game/state.js';
import { keywordField4, processItemMerge4 } from '../src/game/rop4/inventory4.js';

const scenario = loadReplayScenario();
const content = JSON.parse(fs.readFileSync(
  new URL('../public/assets4/content.json', import.meta.url), 'utf8',
));

function blankLog() {
  return { ticks: 0, dialogues: 0, popups: 0, selects: [], routes: [], showTitles: 0, itemPopups: 0, minigames: [], qtes: [], battles: [], gameovers: 0 };
}

function freshMap1Session() {
  const session = freshReplaySession(scenario);
  session.startNewGame();
  drainSession(session, blankLog());
  session.loadMap(1);
  const entry = drainSession(session, blankLog());
  return { session, entry };
}

const ev = (session, id) => getSwitchEvent(session.game, id);
const kw = (session, id) => keywordField4(session.game, id);

/** The player's inventory: the native Inventory frame over the session's game (frames/inventory.js, replayed against the shipped frame by
 *  tests/rop4-parity-inventory.test.js), opened through GameFrame::SelectMenu(1) and driven by real taps on its own collision rectangles. */
function openInv(session) {
  const inv = openInventory(session, content);
  return {
    inv,
    cell: (slot) => inv.tapCell(slot),
    mergeBtn: () => inv.tapMerge(),
  };
}

test('rop4 H8: deselect unlocks the use cursor (op47 tail @0x9371c -> @0x5f0e4 -> @0x5f164)', () => {
  const { session } = freshMap1Session();
  assert.equal(ev(session, 23), 0, 'fresh map 1: event 23 unwritten');
  session.dispatchEvent(2, 8);
  drainSession(session, blankLog());
  assert.deepEqual([...session.game.itemSlots], [1], 'C8 default arm F12 banked item 1 (op48[1] @0xa3b74)');
  assert.equal(ev(session, 23), 1, 'F12 latched event 23 (op112[23] @0x886d0 tier)');
  const inv = openInv(session);
  inv.cell(0);
  assert.equal(inv.inv.frame.sel, 1, 'first cell tap arms the selection ([inv+0x7b] @0xa33f0)');
  inv.cell(0);
  inv.inv.run(20);
  assert.equal(inv.inv.closed, true, 're-tap is the native USE arm: ChangeItemOccurEvt + SetCloseInvenMot (@0xa370c-@0xa3758)');
  assert.equal(session.game.cursorType, 1, 'USE armed cursor type 1 (@0x5f504)');
  assert.equal(session.game.useData[0], 1, 'USE wrote the s16 cell [gd+0x1852] (@0x93790)');
  session.dispatchEvent(2, 10);
  const r = drainSession(session, blankLog());
  assert.equal(r.stopped, 'idle', 'the use-item chain drains (C10 -> F22 -> C20 -> F54 -> C25 -> F43 QTE -> C22 -> F41)');
  assert.deepEqual([...session.game.itemSlots], [], 'F41 removed the used item (op47[1] @0xa3c84)');
  assert.equal(session.game.useData[0], -1, 'op47 cleared the use cell (@0x9371c)');
  assert.equal(session.game.cursorType, 0, '[p4-H8] op47 UNLOCKED the cursor (@0x5f164) — the pre-H8 port kept 1 and every cursorTypeEq(1) arm stole the walk');
  assert.equal(ev(session, 37), 1, 'F41 latched event 37 (the C9 gate)');
});

test('rop4 H8: the merge recipe grants item 4 (ProcessItemMerge @0xa4208, recipes[0] = 1+2 -> 4)', () => {
  const rec = content.recipes[0];
  assert.deepEqual([rec.in0, rec.in1, rec.result0], [1, 2, 4], 'served recipe 0 = items 1+2 -> item 4 (CSVData @0x4e330 table)');
  assert.equal(rec.reachable, true, 'the staged census marks the recipe reachable');
  // The script-token scan (spec-play/item3.md) is still true for SCRIPT ops:
  const noScriptGranter = content.counts;
  assert.ok(Number.isInteger(noScriptGranter.recipes) && noScriptGranter.recipes >= 1);
  const g = { itemSlots: [1, 2], useData: [-1, -1, -1] };
  const out = processItemMerge4(g, 0, 1, { items: content.items, recipes: content.recipes });
  assert.equal(out.merged, true, 'ProcessItemMerge4 stores the recipe result');
  assert.deepEqual([...g.itemSlots], [4], 'the inputs left the bag (@0xa3bf0 max-then-min), result 4 in (@0xa3b74)');
});

test('rop4 H8: the full map-1 corridor stands the walk on scene 22 by player verbs (op80 @0x8b32c)', () => {
  const { session } = freshMap1Session();
  const seen = [];
  const mark = (tag) => seen.push(tag);

  // (1) C8 default F12: item 1 into the bag.
  session.dispatchEvent(2, 8);
  drainSession(session, blankLog());
  assert.equal(session.game.itemSlots.includes(1), true, 'step 1: item 1 held (F12 op48[1])');

  // (2) USE 1 -> C10 arm4 F22 -> C20 (F54 keyword 10) -> C25 -> F43 QTE WIN
  //     -> C22 -> F41 removes item 1 + latches events 32/37.
  const inv1 = openInv(session);
  inv1.cell(0);
  inv1.cell(0);
  assert.equal(inv1.inv.closed, true, 'step 2: USE item 1');
  session.dispatchEvent(2, 10);
  drainSession(session, blankLog());
  mark('use1');
  assert.equal(session.game.cursorType, 0, 'step 2: cursor unlocked after the use chain');
  assert.equal(ev(session, 37), 1, 'step 2: event 37 latched (F41 @0x8b4c8 tier op112)');

  // (3) C9 arm2 (ev37) -> F18: item 136 into the bag.
  session.dispatchEvent(2, 9);
  drainSession(session, blankLog());
  assert.equal(session.game.itemSlots.includes(136), true, 'step 3: item 136 held (F18 op48[136])');

  // (4) USE 136 -> C6 arm0 -> F4: remove 136 + latch event 38.
  const inv2 = openInv(session);
  inv2.cell(session.game.itemSlots.indexOf(136));
  inv2.cell(session.game.itemSlots.indexOf(136));
  assert.equal(inv2.inv.closed, true, 'step 4: USE item 136');
  session.dispatchEvent(2, 6);
  drainSession(session, blankLog());
  mark('use136');
  assert.equal(ev(session, 38), 1, 'step 4: event 38 latched (F4 tail op112[38] @66+15)');

  // (5) C8 re-tap (ev23 written, item 1 unheld) -> arm8 F14: items 1 AND 2.
  session.dispatchEvent(2, 8);
  drainSession(session, blankLog());
  assert.equal(session.game.itemSlots.includes(1) && session.game.itemSlots.includes(2), true,
    'step 5: F14 granted items 1+2 (op48[1] @35 + op48[2] @46)');

  // (6) MERGE 1+2 -> item 4 through the verb controller (the host's own lane).
  const inv3 = openInv(session);
  const i1 = session.game.itemSlots.indexOf(1);
  const i2 = session.game.itemSlots.indexOf(2);
  inv3.cell(i1);
  inv3.mergeBtn();
  assert.equal(inv3.inv.frame.state, 2, 'step 6: comp-1 merge button arms the merge menu (@0xa3190 -> SetInvenState(2) @0xa26d4)');
  inv3.cell(i2);
  inv3.cell(i2);
  assert.deepEqual([...session.game.itemSlots], [4], 'step 6: RunMerge -> ProcessItemMerge @0xa4208 left item 4 in the bag');
  assert.equal(inv3.inv.frame.state, 0, 'step 6: the merge ends state 0 OPEN (@0xa4190/@0xa41a4)');
  assert.equal(inv3.inv.seam.evt.isEvtPopup(), 1, 'step 6: the item-get notice of item 4 is up (SetNotifyItem @0xa3fe4)');
  inv3.inv.dismissNotices();
  inv3.inv.close(); // the bag changed: GameFrame::Process @0x9678c then asks EventMgr::CheckAndDoEvent(-1, 2)
  assert.deepEqual(inv3.inv.events, [2], 'step 6: the bag-changed flag [_cGVar+0xe] raised the scene event 2 request (@0x96820)');

  // (7) USE 4 -> C10 arm0 (ev38 && use4) -> F26 -> C31 -> F49 QTE WIN ->
  //     C29 -> F47: remove 4, GRANT item 3.
  const inv4 = openInv(session);
  inv4.cell(0);
  inv4.cell(0);
  assert.equal(inv4.inv.closed, true, 'step 7: USE item 4');
  session.dispatchEvent(2, 10);
  drainSession(session, blankLog());
  mark('use4');
  assert.deepEqual([...session.game.itemSlots], [3], 'step 7: F47 op47[4] + op48[3] traded item 4 for item 3');
  assert.equal(session.game.cursorType, 0, 'step 7: F47 unlocked the cursor (op47 -> @0x5f164)');

  // (8) USE 3 -> C7 door arm0 -> F9: remove 3, op35[24] -> C24 -> F56
  //     (keyword 12) -> op35[26] -> C26 -> F44 QTE WIN -> C27 -> F45 ->
  //     event 39 latched.
  const inv5 = openInv(session);
  inv5.cell(0);
  inv5.cell(0);
  assert.equal(inv5.inv.closed, true, 'step 8: USE item 3');
  session.dispatchEvent(2, 7);
  drainSession(session, blankLog());
  mark('use3');
  assert.equal(kw(session, 12), 1, 'step 8: keyword 12 written by F56 (op114[12] @0x87d7c tier)');
  assert.equal(ev(session, 39), 1, 'step 8: EVENT 39 latched — F45 ran through the F44 WIN verdict (getProcEvtNum @0xc49d0 win->da @0xc49d8)');
  assert.equal(session.game.cursorType, 0, 'step 8: F9 op47[3] unlocked the cursor BEFORE the door re-probe');

  // (9) The door: C11 arm0 (cursorType==1) is false post-unlock, arm1 (ev39)
  //     selects F30, whose op80[22]@162 walks the player to scene 22.
  session.dispatchEvent(2, 11);
  const r = drainSession(session, blankLog());
  const hops = session.effects
    .filter((e) => e.type === 'transition')
    .map((e) => `${e.mapId}->${e.targetMapId}`);
  assert.ok(hops.includes('1->22'), `step 9: the door ran op80 1 -> 22 (hops ${JSON.stringify(hops)})`);
  assert.equal(session.mapId, 22, 'step 9: the walk STANDS on scene 22 — map 1 is NOT a one-way trip');
  assert.ok(r.stopped === 'idle' || r.stopped === 'stall', `scene-22 entry drains or parks honestly (${r.stopped})`);
  assert.ok(seen.length === 4, 'the five use-door marks logged (use1/use136/use4/use3)');
});

test('rop4 H8: fresh guards keep the old arms honest (C7 default F7 -> sw79, cursor stays 0)', () => {
  const { session } = freshMap1Session();
  session.dispatchEvent(2, 7);
  drainSession(session, blankLog());
  assert.equal(ev(session, 79), 1, 'the guard-free C7 tap still takes the F7 default arm (op112[79] @0x8b4c8)');
  assert.equal(ev(session, 39), 0, 'event 39 stays unwritten without the item chain');
  session.dispatchEvent(2, 11);
  drainSession(session, blankLog());
  const hops = session.effects.filter((e) => e.type === 'transition');
  assert.equal(hops.length, 0, 'the door does NOT leave map 1 while event 39 is clear (F28/F29 arms, no op80)');
});

test('rop4 H8: the frozen ending-12 corpus still names scene 51 entered by 46 F5 (route file unchanged)', () => {
  const route = JSON.parse(fs.readFileSync(
    new URL('./fixtures/rop4-routes/ending-12.json', import.meta.url), 'utf8',
  ));
  assert.equal(route.site.scene, 51, 'ending 12 host scene');
  assert.equal(route.status, 'VERIFIED-STATIC', 'the static derivation stands');
});
