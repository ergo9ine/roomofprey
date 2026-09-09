/** S23-17: Cash shop owned row price color.
 *  Native NetMenu_drawCash @0x6b448-0x6b4ac draws T_CASH[3] 보유 in
 *  0x7b986b (HF_SetColor 8099947 @0x6b464) at CX+0x2d (165, Y);
 *  unowned-unselected price 500원 is #565656.
 *  ROP2_CASH_SHOP.price has owned: '#7b986b'.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROP2_CASH_SHOP, rop2CashShopGeom, describeRoP2CashShopDraw } from '../src/render/rop2/title.js';

test('S23-17: ROP2_CASH_SHOP.price includes owned #7b986b', () => {
  assert.equal(ROP2_CASH_SHOP.price.owned, '#7b986b');
  assert.equal(rop2CashShopGeom().price.owned, '#7b986b');
});

test('S23-17: describeRoP2CashShopDraw renders owned row price as 보유 in #7b986b', () => {
  const plan = describeRoP2CashShopDraw({
    sel: 0,
    labels: ['item0', 'item1'],
    price: '500원',
    ownedLabel: '보유',
    descriptions: ['d0', 'd1'],
    owned: [false, true],
  });

  const texts = plan.draws.filter((d) => d.kind === 'text');
  // Row 0: unowned selected
  const row0Price = texts.find((d) => d.x === 165 && d.y === 155);
  assert.equal(row0Price.text, '500원');
  assert.equal(row0Price.color, '#ffffff');

  // Row 1: owned
  const row1Price = texts.find((d) => d.x === 165 && d.y === 183);
  assert.equal(row1Price.text, '보유');
  assert.equal(row1Price.color, '#7b986b');

  // Name remains #565656
  const row1Name = texts.find((d) => d.x === 113 && d.y === 183);
  assert.equal(row1Name.color, '#565656');
});
