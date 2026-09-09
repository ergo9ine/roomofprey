// Scripted item select (op15 select / op13) fills the Cursor's slot cell [+0x1a], the cell Inventory::SetInvenState
// (@0xa2b24) feeds to Menu::SetCurSel. Native chain: Cursor::ChangeItem @0x5f4d8 -> ChangeUseItem @0x93790 -> SetItemCursor
// @0x5f0e4 (`strh r6,[r4,#0x1a]` @0x5f128); op13 then runs Item::SetUseItemMode @0xa3f90 (slot := s8 [gd+0x1854] = -1).
import test from 'node:test';
import assert from 'node:assert/strict';

import { selectItem4, useItemSlot4 } from '../src/game/rop4/inventory4.js';
import { createLiveInvCells } from '../src/game/rop4/invlive4.js';

const bag = () => ({ itemSlots: [5, 12, 7], useData: [-1, -1, -1], cursorType: 0, heroChar: 0, contextByte: 0 });

test('selectItem4 stores the first bag slot holding the id in the cursor slot cell', () => {
  const game = bag();
  assert.equal(selectItem4(game, 12).selected, true);
  const cells = createLiveInvCells(() => game).cursorCells;
  assert.equal(cells.type, 1);
  assert.equal(cells.item, 12);
  assert.equal(cells.slot, 1);
});

test('an unheld id writes nothing', () => {
  const game = bag();
  game.cursorSlot4 = 2;
  assert.equal(selectItem4(game, 99).selected, false);
  assert.equal(game.cursorSlot4, 2);
});

test('the cell tap path passes its own slot', () => {
  const game = bag();
  useItemSlot4(game, 2);
  assert.equal(game.cursorSlot4, 2);
});

test('op13 / op15 through the VM leave the slot cell as native (op15: bag index; op13: -1)', async () => {
  const { RoP4GameSession } = await import('../src/game/rop4/vm-rop4.js');
  const { setSwitchPassChar4 } = await import('../src/game/rop4/state4.js');
  const run = (funcHex, prep) => {
    const map = {
      id: 920, imageId: 0, doors: [],
      functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
      conditions: { count: 2, chunks: [{ id: 0, hex: '' }, { id: 1, hex: '00' }] },
      strings: { count: 0, entries: [] },
    };
    const s = new RoP4GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: { id: 4 }, clearCount: 0 });
    s.loadMap(920);
    s.game.itemSlots = [5, 12, 7];
    prep?.(s);
    s.dispatchEvent(255, 1);
    return s.game;
  };
  assert.equal(run('0f010c').cursorSlot4, 1);
  const g13 = run('0d010c', (s) => setSwitchPassChar4(s.game, 1, 1));
  assert.equal(g13.useData[0], 12);
  assert.equal(g13.cursorSlot4, -1);
});
