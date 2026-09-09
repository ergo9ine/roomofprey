/**
 * Approved ROP1-B216 (S05-T09): the notebook overview confirm target follows
 * the drawn preview of the visible tab.
 *
 * GMenuFrame_checkPointGameMenuNote 0x3a914 tests (67, 120, 130, 130) after
 * the tab list misses. GMenuFrame_Render 0x3b4fc..0x3b528 paints the previews:
 * ItemMenu_drawBg 0x4afb0..0x4b004 places 19x19 bag boxes from (63,124)
 * (p/RMGM[4]); CharMenu_drawChar 0x2f6f4..0x2f704 places the first 5x9 sex
 * symbol at (103,116) (p/RMGC); KeywordMenu_drawTab 0x4c1fc paints 12x11
 * category icons at (98+20i,116) and KeywordMenu_drawBg places 10x12 base
 * icons at (66+22c,138+20r) with the 17x7 NEW badge at cellX-2 (x64). The
 * approved Pack-1 port unions the note target with those drawn edges per
 * visible tab; other tabs and packs 2-6 keep the native rectangle.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as nativeMenu from '../src/ui/native-menu.js';
import { menuDocument } from './helpers/s11-menu-dom.js';

const { inOverviewContent, overviewContentRect, NATIVE_MENU } = nativeMenu;

function pixels(x, y, w, h, step = 1) {
  const out = [];
  for (let py = y; py < y + h; py += step) for (let px = x; px < x + w; px += step) out.push([px, py]);
  return out;
}

test('the Pack-1 preview targets are the minimal drawn-edge unions', () => {
  assert.deepEqual({ ...overviewContentRect(0) }, { x: 63, y: 120, w: 134, h: 130 });
  assert.deepEqual({ ...overviewContentRect(1) }, { x: 67, y: 116, w: 130, h: 134 });
  assert.deepEqual({ ...overviewContentRect(2) }, { x: 64, y: 116, w: 133, h: 134 });
  assert.deepEqual({ ...overviewContentRect(3) }, { x: 67, y: 120, w: 130, h: 130 });
  assert.deepEqual({ ...overviewContentRect(4) }, { x: 67, y: 120, w: 130, h: 130 });
  assert.deepEqual({ ...overviewContentRect(null) }, { x: 67, y: 120, w: 130, h: 130 });
  // Right/bottom of the native target are preserved.
  for (const tab of [0, 1, 2]) {
    const r = overviewContentRect(tab);
    assert.equal(r.x + r.w, 197, `tab ${tab} right`);
    assert.equal(r.y + r.h, 250, `tab ${tab} bottom`);
  }
});

test('the bag preview left column opens the item tab', () => {
  // ItemMenu_drawBg boxes: p/RMGM[4] 19x19 at (63+22c, 124+22r), anchor 9.
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 5; c++) {
      const x = 63 + 22 * c;
      const y = 124 + 22 * r;
      for (const [px, py] of pixels(x, y, 19, 19)) {
        assert.equal(inOverviewContent(px, py, 0), true, `bag box ${r},${c} painted pixel (${px},${py}) confirms`);
      }
    }
  }
  // The four columns the native x67 target missed.
  for (const [px, py] of [[63, 130], [64, 130], [65, 130], [66, 130]]) {
    assert.equal(inOverviewContent(px, py, 0), true, `first bag column pixel (${px},${py}) confirms`);
  }
  assert.equal(inOverviewContent(62, 130, 0), false, 'x62 stays outside');
  assert.equal(inOverviewContent(197, 130, 0), false, 'x197 stays outside');
});

test('the character preview top rows open the character tab', () => {
  // CharMenu_drawChar sex p/RMGC 5x9 at x103..107, y116+21r..124+21r.
  for (let r = 0; r < 5; r++) {
    for (const [px, py] of pixels(103, 116 + 21 * r, 5, 9)) {
      assert.equal(inOverviewContent(px, py, 1), true, `sex symbol row ${r} painted pixel (${px},${py}) confirms`);
    }
  }
  // The four rows the native y120 target missed.
  for (const [px, py] of [[105, 116], [105, 117], [105, 118], [105, 119]]) {
    assert.equal(inOverviewContent(px, py, 1), true, `first sex row pixel (${px},${py}) confirms`);
  }
  assert.equal(inOverviewContent(105, 115, 1), false, 'y115 stays outside');
  assert.equal(inOverviewContent(105, 250, 1), false, 'y250 stays outside');
});

test('the keyword preview icons open the keyword tab', () => {
  // Category icons p/RMKW 12x11 at (98+20i,116), anchor 9.
  for (let i = 0; i < 3; i++) {
    for (const [px, py] of pixels(98 + 20 * i, 116, 12, 11)) {
      assert.equal(inOverviewContent(px, py, 2), true, `category icon ${i} painted pixel (${px},${py}) confirms`);
    }
  }
  // Base icons p/RMKW 10x12 at (66+22c, 138+20r); first column x66 and the
  // NEW badge left columns x64..65 are the drawn edge the native target missed.
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      for (const [px, py] of pixels(66 + 22 * c, 138 + 20 * r, 10, 12)) {
        assert.equal(inOverviewContent(px, py, 2), true, `base icon ${r},${c} painted pixel (${px},${py}) confirms`);
      }
    }
  }
  for (const [px, py] of [[64, 146], [65, 146], [66, 146], [66, 140]]) {
    assert.equal(inOverviewContent(px, py, 2), true, `keyword first-column pixel (${px},${py}) confirms`);
  }
  assert.equal(inOverviewContent(63, 146, 2), false, 'x63 stays outside');
});

test('the native rectangle is never shrunk and packs 2-6 keep it', () => {
  for (const tab of [0, 1, 2]) {
    for (const [px, py] of [[67, 120], [196, 249], [67, 249], [196, 120], [120, 180]]) {
      assert.equal(inOverviewContent(px, py, tab), true, `tab ${tab} native pixel (${px},${py}) still confirms`);
    }
  }
  // Packs 2-6 call without the tab and keep the APK's single rectangle.
  assert.equal(inOverviewContent(63, 130), false);
  assert.equal(inOverviewContent(105, 116), false);
  assert.equal(inOverviewContent(64, 146), false);
  assert.deepEqual({ ...NATIVE_MENU.overviewContent }, { x: 67, y: 120, w: 130, h: 130 });
});

test('the mounted overview-confirm button uses the visible tab geometry', () => {
  for (const tab of [0, 1, 2]) {
    const host = {
      getSnapshot: () => ({ inventory: [] }),
      getCatalogs: () => null,
      getTransferRecipients: () => [],
      transferDraft: () => null,
    };
    const menu = nativeMenu.createNativeMenu(host);
    menu.open(tab);
    assert.equal(menu.snapshot().tab, tab);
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
      if (node?.tagName === 'BUTTON' && node.attrs['data-menu-action'] === 'overview-confirm') buttons.push(node);
      for (const child of node?.children ?? []) walk(child);
    };
    walk(layer);
    assert.equal(buttons.length, 1);
    const rect = overviewContentRect(tab);
    assert.equal(buttons[0].style.left, `${(rect.x / 240) * 100}%`, `tab ${tab} left`);
    assert.equal(buttons[0].style.top, `${(rect.y / 400) * 100}%`, `tab ${tab} top`);
    assert.equal(buttons[0].style.width, `${(rect.w / 240) * 100}%`, `tab ${tab} width`);
    assert.equal(buttons[0].style.height, `${(rect.h / 400) * 100}%`, `tab ${tab} height`);
  }
});
