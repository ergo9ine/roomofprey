import test from 'node:test';
import assert from 'node:assert/strict';
import { createNativeMenu } from '../src/ui/native-menu.js';

function fixture(packId = 1) {
  let count = 0;
  const menu = createNativeMenu({
    isPack1: () => packId === 1,
    getSnapshot: () => ({ inventory: [13] }),
    getTransferRecipients: () => Array.from({ length: count }, (_, row) => ({ row })),
  });
  return {
    menu,
    openTransfer(recipients) {
      count = recipients;
      menu.open(0);
      assert.equal(menu.confirm().effect, 'enter-bag');
      assert.equal(menu.touchSlot(0).effect, 'open-popup');
      assert.equal(menu.touchPopup(3).effect, 'select-popup');
      return menu.confirm().effect;
    },
  };
}

// Approved ROP1-B29 (S11-01): setSelectItemIndex 0x4b8b8, specifically 0x4b918..0x4b924,
// only wrote enable[3] = -2 for a nonpositive count without clearing it when recipients return.
// The port now recomputes the transfer latch whenever a popup opens.
test('S11-01 (ROP1-B29): transfer re-enables when recipients return across close/open', () => {
  const { menu, openTransfer } = fixture();
  for (const count of [0, 1, 0, 0, 1]) {
    const expected = count > 0 ? 'transfer-open' : 'transfer-disabled';
    assert.equal(openTransfer(count), expected, `recipient count ${count}`);
    assert.equal(menu.isTransferLatched(), count === 0);
    assert.equal(menu.snapshot().popupOpen, count === 0);
    menu.close();
  }
});

// ItemPopupList_extern_init 0x4bcfc clears the four enable bytes at 0x4bd10.
test('S11-01 (ROP1-B29): returning recipients re-enable transfer in the same menu owner', () => {
  const first = fixture();
  assert.equal(first.openTransfer(1), 'transfer-open');
  first.menu.close();
  assert.equal(first.openTransfer(0), 'transfer-disabled');
  first.menu.close();
  // Failed at base (73f521ea75325cc8fc42b581e2e0be4832d36652): returned 'transfer-disabled' because latch was stuck.
  assert.equal(first.openTransfer(1), 'transfer-open');
  assert.equal(first.menu.isTransferLatched(), false);
  const fresh = fixture();
  assert.equal(fresh.openTransfer(1), 'transfer-open');
  assert.equal(fresh.menu.isTransferLatched(), false);
});

test('S11-01: the shared menu does not introduce the Pack 1 latch into packs 2-6', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const { menu, openTransfer } = fixture(packId);
    assert.equal(openTransfer(0), 'transfer-disabled', `pack ${packId}`);
    assert.equal(menu.isTransferLatched(), false, `pack ${packId}`);
    menu.close();
    assert.equal(openTransfer(1), 'transfer-open', `pack ${packId}`);
  }
});
