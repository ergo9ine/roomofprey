/**
 * Approved ROP1-B217 (S05-T10): the item action button owns its painted
 * selected underline.
 *
 * ItemPopupList_checkTouchPoint 0x4b93c tests 26x11 at (85+44c,185+19r)
 * inclusive. drawItemPopupList 0x4bc40..0x4bc5c draws the selected
 * p/RMGM[3] 36x6 underline at (98+44c,196+19r) anchor 0x11, i.e. x
 * 80+44c..115+44c and y 196+19r..201+19r, five columns left, four right and
 * six rows below the label target. The approved Pack-1 popup target is the
 * union of the label and the underline (36x17); packs 2-6 keep the native
 * 26x11 label.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NATIVE_MENU,
  popupAt,
  createNativeMenu,
  mountNativeMenuLayer,
} from '../src/ui/native-menu.js';
import { menuDocument } from './helpers/s11-menu-dom.js';

function popupHost() {
  return {
    getSnapshot: () => ({ inventory: [13] }),
    getCatalogs: () => null,
    getTransferRecipients: () => [],
    transferDraft: () => null,
  };
}

function openPopup() {
  const menu = createNativeMenu(popupHost());
  menu.open(0);
  menu.confirm();
  menu.touchSlot(0);
  assert.equal(menu.snapshot().popupOpen, true);
  return menu;
}

test('the Pack-1 action targets are the label/underline union', () => {
  for (let i = 0; i < 4; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    assert.deepEqual({ ...NATIVE_MENU.popupLabels[i].rect },
      { x: 80 + 44 * col, y: 185 + 19 * row, w: 36, h: 17 });
    assert.deepEqual({ ...NATIVE_MENU.popupLabels[i].nativeRect },
      { x: 85 + 44 * col, y: 185 + 19 * row, w: 26, h: 11 });
  }
});

test('every painted pixel of the selected underline confirms its action', () => {
  for (let i = 0; i < 4; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    // p/RMGM[3] 36x6 at (98+44c,196+19r) anchor 0x11.
    const x0 = 98 + 44 * col - 18;
    const y0 = 196 + 19 * row;
    assert.deepEqual([x0, y0], [80 + 44 * col, 196 + 19 * row]);
    for (let y = y0; y < y0 + 6; y++) {
      for (let x = x0; x < x0 + 36; x++) {
        assert.equal(popupAt(x, y, 1), i, `action ${i} painted underline pixel (${x},${y}) hits`);
      }
    }
    // Every native 26x11 pixel still hits the same action.
    const native = NATIVE_MENU.popupLabels[i].nativeRect;
    for (const [x, y] of [[native.x, native.y], [native.x + native.w - 1, native.y],
      [native.x, native.y + native.h - 1], [native.x + native.w - 1, native.y + native.h - 1]]) {
      assert.equal(popupAt(x, y, 1), i, `native action ${i} pixel (${x},${y}) still hits`);
    }
    // The union corners are live; one row/column past is not.
    assert.equal(popupAt(80 + 44 * col, 185 + 19 * row, 1), i);
    assert.equal(popupAt(115 + 44 * col, 201 + 19 * row, 1), i);
    assert.equal(popupAt(79 + 44 * col, 185 + 19 * row, 1), -1);
    assert.equal(popupAt(116 + 44 * col, 201 + 19 * row, 1), -1);
  }
  // The four unions never overlap each other.
  for (let i = 0; i < 4; i++) {
    for (let j = i + 1; j < 4; j++) {
      const a = NATIVE_MENU.popupLabels[i].rect;
      const b = NATIVE_MENU.popupLabels[j].rect;
      const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      assert.equal(overlap, false, `actions ${i} and ${j} stay disjoint`);
    }
  }
});

test('packs 2-6 keep the native label rectangle', () => {
  for (let i = 0; i < 4; i++) {
    const native = NATIVE_MENU.popupLabels[i].nativeRect;
    assert.equal(popupAt(native.x + native.w - 1, native.y + native.h - 1), i);
    assert.equal(popupAt(native.x + native.w - 1, native.y + native.h), -1);
    // The underline columns are inert for packs 2-6.
    assert.equal(popupAt(80 + 44 * (i % 2), 198 + 19 * Math.floor(i / 2)), -1);
  }
});

test('the mounted Pack-1 action buttons use the same union', () => {
  const menu = openPopup();
  const { doc, layer } = menuDocument();
  mountNativeMenuLayer(doc, layer, menu.snapshot(), { inventory: [13] }, null, {
    isTransfer: () => false,
    listSlots: () => [{ slot: 0, type: 13, name: '핀' }],
    listRecipients: () => [],
    transferDisabled: () => false,
    onSlot: () => {},
    onPopup: () => {},
    onCancel: () => {},
    onTab: () => {},
    onConfirm: () => {},
  });
  const buttons = [];
  const walk = (node) => {
    if (node?.tagName === 'BUTTON' && node.attrs['data-menu-action'] === 'popup') buttons.push(node);
    for (const child of node?.children ?? []) walk(child);
  };
  walk(layer);
  assert.equal(buttons.length, 4);
  for (const button of buttons) {
    const i = Number(button.attrs['data-index']);
    const rect = NATIVE_MENU.popupLabels[i].rect;
    assert.equal(button.style.left, `${(rect.x / 240) * 100}%`, `action ${i} left`);
    assert.equal(button.style.top, `${(rect.y / 400) * 100}%`, `action ${i} top`);
    assert.equal(button.style.width, `${(rect.w / 240) * 100}%`, `action ${i} width`);
    assert.equal(button.style.height, `${(rect.h / 400) * 100}%`, `action ${i} height`);
  }
});
