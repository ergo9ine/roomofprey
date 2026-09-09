/**
 * Approved ROP1-B210 (S05-T03): the shared scrollbar lower half covers the
 * complete painted down arrow.
 *
 * Native MainFrame_checkScrollBar 0x4de3c tests the upper (x-10, y-10, 35,
 * half+10) then the lower (x-10, y+half, 35, half+10) half (half =
 * trunc(length/2), inclusive). drawScrollBar 0x3aab8 calls drawArrow 0x3aa30
 * with direction 2 at (x+2, y+15+length); the direction-2 loop paints rows
 * y+length+11 .. y+length+17, five columns wide. The APK lower half therefore
 * ends above a whole 5x7 arrow. The approved port keeps the 35-pixel halves
 * and extends the lower half to the last painted arrow row.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCatalogs } from '../src/resources/catalogs.js';
import {
  scrollBarHalfRects,
  createCharacterList,
  buildCharacterRows,
  characterListTouch,
  createHelpMenu,
  helpTouch,
  mountCharacterList,
  mountHelpMenu,
  CHAR_SCROLLBAR,
  HELP_GEOMETRY,
} from '../src/ui/native-secondary-menu.js';
import { createNativeMenu, mountNativeMenuLayer } from '../src/ui/native-menu.js';
import { menuDocument } from './helpers/s11-menu-dom.js';

const catalogs = loadCatalogs(JSON.parse(readFileSync(
  new URL('../public/assets/catalogs.json', import.meta.url), 'utf8',
)));

const rows = buildCharacterRows(new Array(25).fill(1), catalogs);

// drawArrow 0x3aa30 direction 2: horizontal span x-2..x+2, rows y-4..y+2.
function downArrowArt(cx, cy) {
  return { x: cx - 2, y: cy - 4, w: 5, h: 7 };
}

test('scrollBarHalfRects extends the lower half over the painted down arrow', () => {
  const chars = scrollBarHalfRects(175, 117, 88, 117);
  assert.deepEqual({ ...chars.up }, { x: 165, y: 107, w: 35, h: 54 });
  assert.deepEqual({ ...chars.down }, { x: 165, y: 161, w: 35, h: 62 });
  const nogame = scrollBarHalfRects(HELP_GEOMETRY.nogame.scrollbarHit.x,
    HELP_GEOMETRY.nogame.scrollbarHit.y, 72, HELP_GEOMETRY.nogame.scrollbar.y);
  assert.deepEqual({ ...nogame.down }, { x: 165, y: 213, w: 35, h: 55 });
  const ingame = scrollBarHalfRects(HELP_GEOMETRY.ingame.scrollbarHit.x,
    HELP_GEOMETRY.ingame.scrollbarHit.y, 72, HELP_GEOMETRY.ingame.scrollbar.y);
  assert.deepEqual({ ...ingame.down }, { x: 173, y: 179, w: 35, h: 55 });
});

test('every painted character/transfer down-arrow pixel moves the selection', () => {
  const list = createCharacterList({ rows, selectedIndex: 0 });
  const art = downArrowArt(CHAR_SCROLLBAR.x + 2, CHAR_SCROLLBAR.y + 15 + CHAR_SCROLLBAR.length);
  assert.deepEqual(art, { x: 175, y: 216, w: 5, h: 7 });
  for (let y = art.y; y < art.y + art.h; y++) {
    for (let x = art.x; x < art.x + art.w; x++) {
      const hit = characterListTouch(list, x, y, { packId: 1 });
      assert.equal(hit.state.selectedIndex, 1, `painted down-arrow pixel (${x},${y}) must scroll down`);
    }
  }
  // The native upper half and the shared boundary keep working.
  assert.equal(characterListTouch(list, 177, 160, { packId: 1 }).state.selectedIndex, 24, 'last upper-half row stays UP');
  assert.equal(characterListTouch(list, 177, 161, { packId: 1 }).state.selectedIndex, 1, 'shared row stays DOWN');
  assert.equal(characterListTouch(list, 177, 215, { packId: 1 }).state.selectedIndex, 1, 'native lower-half end still DOWN');
  assert.equal(characterListTouch(list, 177, 223, { packId: 1 }).state.selectedIndex, 0, 'one row past the arrow stays inert');
  // Blank columns of the wide native half stay inert at the far right.
  assert.equal(characterListTouch(list, 200, 218, { packId: 1 }).state.selectedIndex, 0, 'x200 is outside the 35px half');
  // Packs 2-6 keep the native short lower half.
  assert.equal(characterListTouch(list, 177, 216, { packId: 2 }).state.selectedIndex, 0, 'pack 2 y216 stays inert');
});

test('every painted help down-arrow pixel turns the page in both phases', () => {
  for (const phase of ['ingame', 'nogame']) {
    const geo = HELP_GEOMETRY[phase];
    const art = downArrowArt(geo.scrollbar.x + 2, geo.scrollbar.y + 15 + geo.scrollbar.length);
    const state = createHelpMenu({ topic: 0, phase });
    assert.ok(state.pageCount > 1);
    for (let y = art.y; y < art.y + art.h; y++) {
      for (let x = art.x; x < art.x + art.w; x++) {
        const hit = helpTouch(state, x, y, { packId: 1 });
        assert.equal(hit.state.page, 2, `${phase} painted down-arrow pixel (${x},${y}) must page down`);
      }
    }
    // The upper half is unchanged.
    assert.equal(helpTouch(state, geo.scrollbarHit.x + 1, geo.scrollbarHit.y - 10, { packId: 1 }).state.page, 2,
      `${phase} scrollbar top is UP`);
    assert.equal(helpTouch(state, art.x, art.y, { packId: 2 }).state.page, 1,
      `${phase} pack 2 keeps the painted arrow inert`);
  }
});

test('mounted character and help scroll halves use the same grown geometry', () => {
  const list = createCharacterList({ rows, selectedIndex: 0 });
  {
    const { doc, layer } = menuDocument();
    mountCharacterList(doc, layer, list, { packId: 1 }, null);
    const buttons = [];
    const walk = (node) => {
      if (node?.tagName === 'BUTTON' && node.attrs['data-action'] === 'char-scroll-down') buttons.push(node);
      for (const child of node?.children ?? []) walk(child);
    };
    walk(layer);
    assert.equal(buttons.length, 1);
    assert.equal(buttons[0].style.top, `${(161 / 400) * 100}%`);
    assert.equal(buttons[0].style.height, `${(62 / 400) * 100}%`);
  }
  for (const phase of ['ingame', 'nogame']) {
    const { doc, layer } = menuDocument();
    mountHelpMenu(doc, layer, createHelpMenu({ topic: 0, phase }), { packId: 1 }, null);
    const buttons = [];
    const walk = (node) => {
      if (node?.tagName === 'BUTTON' && node.attrs['data-action'] === 'help-page-down') buttons.push(node);
      for (const child of node?.children ?? []) walk(child);
    };
    walk(layer);
    const halves = scrollBarHalfRects(HELP_GEOMETRY[phase].scrollbarHit.x,
      HELP_GEOMETRY[phase].scrollbarHit.y, 72, HELP_GEOMETRY[phase].scrollbar.y);
    assert.equal(buttons.length, 1);
    assert.equal(buttons[0].style.top, `${(halves.down.y / 400) * 100}%`);
    assert.equal(buttons[0].style.height, `${(halves.down.h / 400) * 100}%`);
  }
});

test('the mounted transfer scrollbar matches the canvas half over the painted arrow', () => {
  // CharMenu_getScrollBarY 0x2f5e0 -> _lcdG[0x50]-0x53 = 117 at 240x400;
  // CharMenu_drawBg 0x2f8ec..0x2f90c draws drawScrollBar(175,117,pages,page,88).
  const recipients = Array.from({ length: 7 }, (_, i) => ({ row: i, profile: i, name: `n${i}` }));
  const host = {
    getSnapshot: () => ({ inventory: [13] }),
    getCatalogs: () => null,
    getTransferRecipients: () => recipients,
    transferDraft: () => ({ slot: 0 }),
    isPack1: () => true,
  };
  const menu = createNativeMenu(host);
  menu.open(0);
  menu.confirm();
  const { doc, layer } = menuDocument();
  mountNativeMenuLayer(doc, layer, menu.snapshot(), { inventory: [13] }, null, {
    pack1: () => true,
    isTransfer: () => true,
    listSlots: () => [],
    listRecipients: () => recipients,
    onTransferRow: () => {},
    onCancel: () => {},
    onTab: () => {},
    onConfirm: () => {},
  });
  const buttons = [];
  const walk = (node) => {
    if (node?.tagName === 'BUTTON' && (node.attrs['data-menu-action'] === 'transfer-scroll-up'
      || node.attrs['data-menu-action'] === 'transfer-scroll-down')) buttons.push(node);
    for (const child of node?.children ?? []) walk(child);
  };
  walk(layer);
  const rectOf = (b) => ({
    x: parseFloat(b.style.left) * 2.4,
    y: parseFloat(b.style.top) * 4,
    w: parseFloat(b.style.width) * 2.4,
    h: parseFloat(b.style.height) * 4,
  });
  const up = rectOf(buttons.find((b) => b.attrs['data-menu-action'] === 'transfer-scroll-up'));
  const down = rectOf(buttons.find((b) => b.attrs['data-menu-action'] === 'transfer-scroll-down'));
  const canvas = scrollBarHalfRects(175, 117, 88, 117);
  assert.deepEqual(up, { ...canvas.up });
  assert.deepEqual(down, { ...canvas.down });
  assert.deepEqual(up, { x: 165, y: 107, w: 35, h: 54 });
  assert.deepEqual(down, { x: 165, y: 161, w: 35, h: 62 });
  // Every painted pixel of the direction-2 arrow (x175..179, y216..222) is
  // inside the mounted lower half; blank pixels around it stay outside.
  const art = downArrowArt(177, 117 + 15 + 88);
  assert.deepEqual(art, { x: 175, y: 216, w: 5, h: 7 });
  const inside = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
  for (let y = art.y; y < art.y + art.h; y++) {
    for (let x = art.x; x < art.x + art.w; x++) {
      assert.ok(inside(down, x, y), `painted transfer down-arrow pixel (${x},${y}) is in the mounted control`);
    }
  }
  assert.equal(inside(down, 177, 223), false, 'one row past the painted arrow stays outside');
  assert.equal(inside(down, 200, 218), false, 'blank right columns stay outside the 35px half');
  assert.equal(inside(down, 177, 107), false, 'the mounted lower half does not cover the upper half');
});
