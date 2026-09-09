/** Shared mirror boundary over the real native page classes and BigPopup collision routine. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeHost } from './helpers/rop4-ui-host.js';
import { activePopup, mirrorEntries } from '../src/ui/rop4/frontmount.js';
import { BigPopup } from '../src/ui/rop4/bigpopup.js';
import { BuyCollection } from '../src/ui/rop4/frames/buycollection.js';
import { Community } from '../src/ui/rop4/frames/community.js';
import { MiniGamePage } from '../src/ui/rop4/frames/minigamepage.js';
import { Redeem } from '../src/ui/rop4/frames/redeem.js';
import { CostumePageBuy } from '../src/ui/rop4/frames/costume-buy.js';

test('native online and costume modal flags expose only the original BigPopup hit rectangles', () => {
  const host = makeHost({ services: { offlineService: false } });
  for (const [Class, id, scene] of [
    [BuyCollection, 20, 16], [Community, 23, 22], [MiniGamePage, 26, 23],
    [Redeem, 29, 26], [CostumePageBuy, 19, 19],
  ]) {
    const page = new Class(host, id);
    page.UI_CreateUIScene(scene);
    page.UI_SetComponentActivated(3, true);
    const popup = page.pop ?? page.popup ?? new BigPopup(host);
    if (!page.pop && !page.popup) page.popup = popup;
    popup.initPop(200, 120, 0, -30, -1, 0, -1, 0);
    assert.equal(activePopup(page), null, `${Class.name}: initialized popup is still inactive`);
    assert.ok(mirrorEntries(page).some(row => row.comp === 3), 'ordinary return zone is available');
    if (page instanceof Redeem) page.inputMode = 2;
    else if (page.setPopupFlag) page.setPopupFlag(true);
    else page.setPopupState(true);
    assert.equal(activePopup(page), popup);
    const rows = mirrorEntries(page);
    assert.deepEqual(rows.map(row => [row.label, row.rect]), [
      ['예', { x: 149, y: 153, w: 48, h: 32 }],
      ['아니오', { x: 212, y: 153, w: 48, h: 32 }],
    ], Class.name);
    rows.forEach((row, index) => assert.equal(popup.checkTouchPosition(
      row.rect.x + 24, row.rect.y + 16), index, 'mirror centre hits the same native button'));
    popup.initPop(200, 120, 0, -30, -1, 2, -1, 0);
    assert.deepEqual(mirrorEntries(page), [], 'waiting consumes input without background return zones');
    popup.initPop(200, 120, 0, -30, -1, 1, -1, 0);
    assert.deepEqual(mirrorEntries(page).map(row => [row.label, row.rect]), [
      ['확인', { x: 182, y: 150, w: 48, h: 32 }],
    ]);
    if (page instanceof Redeem) page.inputMode = 0;
    else if (page.setPopupFlag) page.setPopupFlag(false);
    else page.setPopupState(false);
    assert.equal(activePopup(page), null);
    assert.ok(mirrorEntries(page).some(row => row.comp === 3));
  }
});

test('Redeem saved-data warning uses its native popup-state gate outside keypad mode', () => {
  const page = new Redeem(makeHost(), 29);
  page.UI_CreateUIScene(26);
  page.setPopupState(11, -1);
  assert.equal(page.inputMode, 0);
  assert.equal(activePopup(page), page.pop);
  assert.deepEqual(mirrorEntries(page).map(row => row.label), ['확인']);
  page.selectPop(0);
  assert.equal(activePopup(page), null);
});
