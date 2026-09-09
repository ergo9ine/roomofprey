/**
 * Approved ROP1-B209 (S05-T01): Pack-1 leaf-strip touch zones.
 *
 * Native GMenuFrame_checkPointGameMenuIcon 0x3b2c8 calls
 * MainFrame_checkPointSelectList 0x4dd04 with (x=13, y=iconY-6=95, w=15,
 * h=15, step=22, count=5). GMenuFrame_drawNoteBg 0x3ade0 draws the same
 * icons with Gbm_DrawGbmImg(_imgNoteIcon, i|i+5, 19, 101+22i, anchor 0x12):
 * GM_CalcAnchor 0x3faa4 subtracts w>>1 / h>>1. The shipped p/RMNI children
 * are 12x13, 12x13, 10x14, 14x13, 12x12, so the Keywords icon paints
 * x14..23 y138..151 and the Options icon x12..25 y161..173. The APK's
 * 15x15 leaf rectangles miss the Keywords top row and the Options left
 * column. The approved Pack-1 port grows exactly those two zones to the
 * union with the drawn art and leaves packs 2-6 on the native strip.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as nativeMenu from '../src/ui/native-menu.js';
import { menuDocument } from './helpers/s11-menu-dom.js';

const { NAV_ICONS, artRect } = (() => {
  const manifest = JSON.parse(readFileSync(
    new URL('../public/assets/manifest.json', import.meta.url), 'utf8',
  ));
  const record = manifest.records.find((row) => row.name === 'p/RMNI');
  const byId = new Map(manifest.images.map((image) => [image.id, image]));
  const dims = record.imageIds.slice(0, 5).map((id) => {
    const image = byId.get(id);
    return { w: image.width, h: image.height };
  });
  // GMenuFrame_drawNoteBg 0x3ade0: icon origin (19, 101+22i), anchor 0x12.
  const artRect = (tab) => ({
    x: 19 - (dims[tab].w >> 1), y: 101 + 22 * tab - (dims[tab].h >> 1),
    w: dims[tab].w, h: dims[tab].h,
  });
  return { NAV_ICONS: dims, artRect };
})();

test('the shipped p/RMNI leaf icon sizes match the native note draw', () => {
  assert.deepEqual(NAV_ICONS.map((d) => `${d.w}x${d.h}`),
    ['12x13', '12x13', '10x14', '14x13', '12x12']);
});

test('Pack-1 leaf hit test contains every painted pixel of each leaf icon', () => {
  assert.equal(typeof nativeMenu.leafTabAt, 'function', 'Pack-1 leaf hit test is missing');
  for (let tab = 0; tab < 5; tab++) {
    const art = artRect(tab);
    for (let y = art.y; y < art.y + art.h; y++) {
      for (let x = art.x; x < art.x + art.w; x++) {
        assert.equal(nativeMenu.leafTabAt(x, y, 1), tab,
          `Pack-1 leaf icon ${tab} painted pixel (${x},${y}) must activate tab ${tab}`);
      }
    }
  }
  // The dead APK pixels the finding named now activate their own tab.
  assert.equal(nativeMenu.leafTabAt(16, 138, 1), 2);
  assert.equal(nativeMenu.leafTabAt(14, 138, 1), 2);
  assert.equal(nativeMenu.leafTabAt(12, 162, 1), 3);
  assert.equal(nativeMenu.leafTabAt(12, 161, 1), 3);
});

test('Pack-1 leaf zones never shrink the native 15x15 strip', () => {
  for (let tab = 0; tab < 5; tab++) {
    for (let y = 95 + 22 * tab; y < 110 + 22 * tab; y++) {
      for (let x = 13; x < 28; x++) {
        assert.equal(nativeMenu.leafTabAt(x, y, 1), tab,
          `native pixel (${x},${y}) must keep activating tab ${tab}`);
      }
    }
  }
  // Neighbouring controls keep their pixels: x12 at the Keywords row is not
  // part of the Keywords zone, and the added row y138 is not tab 1.
  assert.equal(nativeMenu.leafTabAt(12, 140, 1), -1);
  assert.equal(nativeMenu.leafTabAt(16, 137, 1), -1);
  assert.equal(nativeMenu.leafTabAt(16, 111, 1), -1);
  assert.equal(nativeMenu.leafTabAt(16, 109, 1), 0);
  assert.equal(nativeMenu.leafTabAt(16, 117, 1), 1);
});

test('packs 2-6 keep the native 15x15 leaf strip', () => {
  assert.equal(nativeMenu.leafTabAt(16, 138, 2), -1);
  assert.equal(nativeMenu.leafTabAt(12, 162, 2), -1);
  assert.equal(nativeMenu.leafTabAt(12, 161, 2), -1);
  assert.equal(nativeMenu.leafTabAt(14, 140, 2), 2);
  assert.equal(nativeMenu.leafTabAt(13, 161, 2), 3);
  assert.deepEqual({ ...nativeMenu.leafTabZone(2, 2) }, { x: 13, y: 139, w: 15, h: 15 });
  assert.deepEqual({ ...nativeMenu.leafTabZone(3, 2) }, { x: 13, y: 161, w: 15, h: 15 });
});

test('the mounted leaf buttons use the same grown geometry as the hit test', () => {
  const host = {
    getSnapshot: () => ({ inventory: [] }),
    getCatalogs: () => null,
    getTransferRecipients: () => [],
    transferDraft: () => null,
  };
  const menu = nativeMenu.createNativeMenu(host);
  menu.open(0);
  menu.confirm();
  assert.equal(menu.snapshot().leaf, true);
  const { doc, layer } = menuDocument();
  nativeMenu.mountNativeMenuLayer(doc, layer, menu.snapshot(), { inventory: [] }, null, {
    isTransfer: () => false,
    listSlots: () => [],
    listRecipients: () => [],
    transferDisabled: () => false,
    onTab: () => {},
    onConfirm: () => {},
    onCancel: () => {},
  });
  const buttons = [];
  const walk = (node) => {
    if (node?.tagName === 'BUTTON' && node.attrs['data-menu-action'] === 'tab') buttons.push(node);
    for (const child of node?.children ?? []) walk(child);
  };
  walk(layer);
  assert.equal(buttons.length, 5);
  const pct = (v, base) => `${(v / base) * 100}%`;
  for (const button of buttons) {
    const tab = Number(button.attrs['data-tab']);
    const zone = nativeMenu.leafTabZone(tab, 1);
    assert.equal(button.style.left, pct(zone.x, 240), `tab ${tab} left`);
    assert.equal(button.style.top, pct(zone.y, 400), `tab ${tab} top`);
    assert.equal(button.style.width, pct(zone.w, 240), `tab ${tab} width`);
    assert.equal(button.style.height, pct(zone.h, 400), `tab ${tab} height`);
  }
});
