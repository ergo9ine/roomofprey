/** S23-06: Purchase-success screens (states 37/38) acknowledge any latched
 *  touch point after rendering and reopen the shop (state 30).
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - NetMenu_Render @0x6b9e0 draws NetMenu_drawCash @0x6b150 for states 30-38
 *     (@0x6bcb8; states 37/38 omit GameMenu_drawCancel @0x6b304) and then runs
 *     MainFrame_isTouchState -> NetMenu_checkTouchPoint @0x6a368 (@0x6bca0).
 *   - NetMenu_checkTouchPoint jump-table entries 37 (@0x6a424) and 38 (@0x6a428)
 *     both jump directly to @0x6a654 (`mvn r0, #4; bl MainFrame_KeyPressed;
 *     b 0x6a568`), bypassing MenuFrame_selectClear: ANY latched screen point
 *     posts OK (-5) and clears the pending touch point.
 *   - NetMenu_KeyPressed @0x6cc3c entries 37/38 (@0x6ccfc/@0x6cd00) dispatch to
 *     @0x6d004: -5 or '5' calls NetMenu_OnStateMsgOpen(1, 30) (@0x6d010..0x6d01c),
 *     reloading item ownership and reopening the shop.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import { createBitmapFont } from '../src/render/font.js';
import { layoutRoP2Text, drawRoP2Page } from '../src/render/rop2/text.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';

const root = new URL('..', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root), 'utf8');
const content = loadRoP2Content(JSON.parse(read('public/assets2/content.json')));
const manifest = JSON.parse(read('public/assets2/manifest.json'));
const spritesJson = JSON.parse(read('public/assets2/sprites.json'));
const glyphsJson = JSON.parse(read('public/assets2/font-glyphs.json'));

function payloadRec(name) {
  const e = spritesJson.sprites.find((x) => x.name === name);
  return parseSpriteRecord(Uint8Array.from(e.payloadHex.match(/../g), (hh) => Number.parseInt(hh, 16)), name);
}
function bankStubs(name) {
  const rec = manifest.records.find((r) => r.name === name);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((x) => x.id === id);
    return { width: img.width, height: img.height, px: new Uint8ClampedArray(img.width * img.height * 4) };
  });
}
const hostAssets = {
  banks: { CMENU: bankStubs('i/IMG_CMENU'), PRESS: bankStubs('i/IMG_PRESS'), GRADE: bankStubs('i/IMG_GRADE_12'), I: bankStubs('i/IMG_I') },
  sprites: { M_SUB: payloadRec('s/SPR_M_SUB'), TITLE: payloadRec('s/SPR_TITLE'), MAIN: payloadRec('s/SPR_MAIN'), CONN: payloadRec('s/SPR_CONN') },
  spriteImages: { M_SUB: bankStubs('i/IMG_M_SUB'), TITLE: bankStubs('i/IMG_TITLE'), MAIN: bankStubs('i/IMG_MAIN'), CONN: bankStubs('i/IMG_CONN') },
  font: { font: createBitmapFont(glyphsJson), layout: layoutRoP2Text, drawPage: drawRoP2Page },
};

function makeCtxDraw() {
  return {
    calls: [],
    canvas: { width: 240, height: 400 },
    save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
    beginPath() {}, rect() {}, fill() {},
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }; },
    putImageData() { this.calls.push(['putImageData']); },
    fillRect(x, y, w, h) { this.calls.push(['fillRect', x, y, w, h]); },
    drawImage() { this.calls.push(['drawImage']); },
    fillText() { this.calls.push(['fillText']); },
    measureText() { return { width: 0 }; },
  };
}

function makeCashHarness() {
  const ownedSlots = [];
  let loadCalls = 0;
  const adapter = createRoP2TitleAdapter({
    ctx: makeCtxDraw(),
    assets: () => hostAssets,
    content: () => content,
    publish: () => {},
    gameTickMs: 50,
    session: {
      titleActivate() {},
      titleHasSave: () => false,
      titleOnPhase() {},
      titleLoadItemData: () => { loadCalls += 1; },
      saveItemState: () => ({ itemSlots: [...ownedSlots] }),
      titlePurchaseItem: (item) => {
        const id = item === 0 ? 130 : 131;
        if (!ownedSlots.includes(id)) ownedSlots.push(id);
      },
    },
  });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  assert.equal(adapter.status().phase, 'menu');
  for (let i = 0; i < 4; i += 1) adapter.handleKey('down');
  adapter.handleKey('OK');
  assert.equal(adapter.status().phase, 'cash');
  assert.equal(adapter.status().cash.screen, 'shop');

  function buySelectedByKey() {
    adapter.handleKey('OK'); // shop -> detail (31/32, cashBuy=1)
    adapter.handleKey('OK'); // detail -> confirmA (33, cashBuy=1)
    adapter.handleKey('OK'); // confirmA -> confirmB (34, cashBuy=0)
    adapter.handleKey('left'); // select 예 (cashBuy=1)
    adapter.handleKey('OK'); // confirmB -> pending
    adapter.tick(50);
    adapter.tick(50);
    assert.equal(adapter.status().cash.screen, 'success');
  }

  return { adapter, ownedSlots, buySelectedByKey, getLoadCalls: () => loadCalls };
}

test('S23-06: touching any coordinate on state 37/38 purchase-success screen paints success then reopens shop', () => {
  const points = [
    [120, 200], // center
    [5, 5],     // top-left corner
    [120, 398], // bottom 9px cancel strip (selectClear is bypassed at @0x6a424/@0x6a428 -> @0x6a654)
    [235, 395], // bottom-right cancel corner
  ];

  for (const [px, py] of points) {
    const h = makeCashHarness();
    const { adapter } = h;

    // Purchase item 0 (keyword key 130 -> state 37) and acknowledge via touch at (px, py).
    h.buySelectedByKey();
    assert.equal(adapter.plan().cashState, 37);
    const loadsBefore0 = h.getLoadCalls();

    assert.equal(adapter.handlePointer(px, py), 'latched', `(${px},${py}) parks in MainFrame_setTouchPoint`);
    assert.equal(adapter.status().cash.screen, 'success', 'touch waits until NetMenu_Render tail @0x6bca0');

    adapter.tick(50);
    const painted37 = adapter.paint({ scheduled: true });
    assert.equal(painted37.kind, 'rop2-cash-success', `(${px},${py}) renders state 37 before dispatching touch`);
    assert.equal(painted37.cancel, null, 'state 37 omits GameMenu_drawCancel (@0x6b304)');
    assert.equal(adapter.status().cash.screen, 'shop', `(${px},${py}) reopens state-30 shop via NetMenu_OnStateMsgOpen(1,30)`);
    assert.deepEqual(adapter.status().cash.owned, [true, false], 'item 130 ownership reloaded');
    assert.equal(adapter.status().cash.shopSel, 1, 'shop cursor advances to unowned item 1');
    assert.equal(h.getLoadCalls(), loadsBefore0 + 1, 'titleLoadItemData called on reopen');

    // Next frame paints the reopened shop WITH cancel strip.
    adapter.tick(50);
    const paintedShop = adapter.paint({ scheduled: true });
    assert.equal(paintedShop.kind, 'rop2-cash-shop');
    assert.notEqual(paintedShop.cancel, null);

    // Purchase item 1 (profile key 131 -> state 38) and acknowledge via touch at (px, py).
    h.buySelectedByKey();
    assert.equal(adapter.plan().cashState, 38);
    const loadsBefore1 = h.getLoadCalls();

    assert.equal(adapter.handlePointer(px, py), 'latched');
    adapter.tick(50);
    const painted38 = adapter.paint({ scheduled: true });
    assert.equal(painted38.kind, 'rop2-cash-success', `(${px},${py}) renders state 38 before dispatching touch`);
    assert.equal(painted38.cancel, null, 'state 38 omits GameMenu_drawCancel (@0x6b304)');
    assert.equal(adapter.status().cash.screen, 'shop', `(${px},${py}) reopens state-30 shop from state 38`);
    assert.deepEqual(adapter.status().cash.owned, [true, true], 'both keys owned');
    assert.equal(adapter.status().cash.shopSel, -1, 'both owned sets cursor -1 (@0x6c9ec mvnne)');
    assert.equal(h.getLoadCalls(), loadsBefore1 + 1);
  }
});
