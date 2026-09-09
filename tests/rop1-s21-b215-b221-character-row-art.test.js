/**
 * Approved ROP1-B215 (S05-T08) and ROP1-B221 (S05-V01): the character row
 * target is the composite drawn row.
 *
 * CharMenu_OnMsgOpen 0x2f96c sets Menu_setTouchZone(_charMenu, 92, 11, 21);
 * CharMenu_checkTouchPoint 0x2f654 tests rows at (68, 120+21r). The drawing:
 * CharMenu_drawChar 0x2f6f4..0x2f704 paints the p/RMGC sex symbol 5x9 at
 * (108,rowY+5) anchor 0x24 -> x103..107 y rowY-4..rowY+4;
 * CharMenu_drawBg 0x2f8b0..0x2f8c8 paints the selected p/RMGM[3] 36x6
 * underline at (86,rowY+10) anchor 0x11 -> x68..103 y rowY+10..rowY+15;
 * ItemData_DrawText puts names at x68 and the job label at x128, whose
 * four-syllable jobs ink to x170. The approved Pack-1 port unions the row
 * with those drawn parts (x68..170, rowY-4..rowY+15) and keeps the row test
 * ahead of the scrollbar halves; packs 2-6 keep the native 92x11 row.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCatalogs } from '../src/resources/catalogs.js';
import {
  createCharacterList,
  buildCharacterRows,
  characterVisibleRows,
  characterRowZone,
  characterListTouch,
  mountCharacterList,
  CHAR_SCROLLBAR,
} from '../src/ui/native-secondary-menu.js';
import {
  createNativeMenu,
  mountNativeMenuLayer,
  transferRowAt,
  transferRowZone,
} from '../src/ui/native-menu.js';
import { characterListPlan } from '../src/render/native-secondary-menu.js';
import { menuDocument } from './helpers/s11-menu-dom.js';

const catalogs = loadCatalogs(JSON.parse(readFileSync(
  new URL('../public/assets/catalogs.json', import.meta.url), 'utf8',
)));
const rows = buildCharacterRows(new Array(25).fill(1), catalogs);

function list(selectedIndex = 0) {
  return createCharacterList({ rows, selectedIndex });
}

function activated(hit, rowIndex) {
  if (hit.effect?.type === 'open-character-detail') return true;
  return hit.state.selectedIndex === rowIndex && hit.state !== undefined;
}

test('the Pack-1 row is the union of the native row and the drawn parts', () => {
  for (let r = 0; r < 5; r++) {
    const zone = characterRowZone(r, 400, 1);
    assert.deepEqual({ ...zone }, { x: 68, y: 116 + 21 * r, w: 103, h: 20 }, `row ${r}`);
    const native = characterRowZone(r, 400, null);
    assert.deepEqual({ ...native }, { x: 68, y: 120 + 21 * r, w: 92, h: 11 });
  }
});

test('every pixel of the composite character row activates that row', () => {
  for (let r = 0; r < 5; r++) {
    const state = list(0);
    const zone = characterRowZone(r, 400, 1);
    for (let y = zone.y; y < zone.y + zone.h; y++) {
      for (let x = zone.x; x < zone.x + zone.w; x++) {
        const hit = characterListTouch(state, x, y, { packId: 1 });
        assert.ok(activated(hit, r), `row ${r} pixel (${x},${y}) activates row ${r}`);
      }
    }
    // Every native 92x11 pixel still activates the same row.
    const native = characterRowZone(r, 400, null);
    for (const [x, y] of [[native.x, native.y], [native.x + native.w - 1, native.y],
      [native.x, native.y + native.h - 1], [native.x + native.w - 1, native.y + native.h - 1]]) {
      assert.ok(activated(characterListTouch(state, x, y, { packId: 1 }), r),
        `native row ${r} pixel (${x},${y}) still activates`);
    }
    // The four-syllable job ink's last column is live (V01).
    assert.ok(activated(characterListTouch(state, 170, 120 + 21 * r + 4, { packId: 1 }), r),
      `job label ink x170 on row ${r} activates the row`);
    // The sex symbol top and underline bottom are live (T08).
    assert.ok(activated(characterListTouch(state, 105, 120 + 21 * r - 4, { packId: 1 }), r),
      `sex symbol top row on row ${r} activates the row`);
    assert.ok(activated(characterListTouch(state, 86, 120 + 21 * r + 15, { packId: 1 }), r),
      `selected underline bottom on row ${r} activates the row`);
  }
});

test('row pixels beat the scrollbar halves; x171+ keeps the native scrollbar', () => {
  // Row 1 covers x68..170, y137..156; the up half starts at x165.
  assert.equal(characterListTouch(list(0), 170, 137, { packId: 1 }).state.selectedIndex, 1);
  assert.equal(characterListTouch(list(0), 171, 137, { packId: 1 }).state.selectedIndex, 24,
    'x171 is outside the widened row and stays with the upper scrollbar half');
  assert.equal(characterListTouch(list(0), 165, 156, { packId: 1 }).state.selectedIndex, 1,
    'the widened row keeps x165..170 on its last row');
  // Row 4 covers y200..219; the lower half starts at y161.
  assert.equal(characterListTouch(list(0), 170, 219, { packId: 1 }).state.selectedIndex, 4);
  assert.equal(characterListTouch(list(0), 171, 219, { packId: 1 }).state.selectedIndex, 1,
    'x171 on row 4 is the lower scrollbar half');
  assert.equal(characterListTouch(list(0), 160, 219, { packId: 1 }).state.selectedIndex, 4);
  assert.equal(characterListTouch(list(0), 67, 219, { packId: 1 }).state.selectedIndex, 0,
    'x67 stays outside the row');
  assert.equal(characterListTouch(list(0), 160, 220, { packId: 1 }).state.selectedIndex, 0,
    'one row past the row union is inert (page has no next row there)');
});

test('packs 2-6 keep the native 92x11 row and its old scrollbar behavior', () => {
  assert.deepEqual({ ...characterVisibleRows(list(), 2)[0].zone }, { x: 68, y: 120, w: 92, h: 11 });
  for (const [x, y] of [[105, 116], [86, 135], [160, 124]]) {
    const state = list(0);
    const hit = characterListTouch(state, x, y, { packId: 2 });
    assert.equal(hit.state, state, `pack 2 pixel (${x},${y}) stays inert`);
    assert.equal(hit.effect, null);
  }
  assert.equal(characterListTouch(list(0), 170, 124, { packId: 2 }).state.selectedIndex, 24,
    'pack 2 x170,y124 stays in the native scrollbar half');
  assert.equal(characterListTouch(list(0), 165, 124, { packId: 2 }).state.selectedIndex, 24,
    'pack 2 x165 stays in the upper scrollbar half');
});

test('the plan and the mount declare the same composite row geometry', () => {
  const state = list(0);
  const plan = characterListPlan(state, undefined, undefined, { packId: 1 });
  const zones = plan.ops.filter((op) => op.op === 'touch-zone' && op.row !== undefined);
  assert.deepEqual(zones.map((z) => [z.x, z.y, z.w, z.h]), [
    [68, 116, 103, 20], [68, 137, 103, 20], [68, 158, 103, 20], [68, 179, 103, 20], [68, 200, 103, 20],
  ]);
  const { doc, layer } = menuDocument();
  mountCharacterList(doc, layer, state, { packId: 1 }, null);
  const buttons = [];
  const walk = (node) => {
    if (node?.tagName === 'BUTTON' && node.attrs['data-row'] !== undefined) buttons.push(node);
    for (const child of node?.children ?? []) walk(child);
  };
  walk(layer);
  assert.equal(buttons.length, 5);
  const first = buttons.find((b) => b.attrs['data-row'] === '0');
  assert.equal(first.style.top, `${(116 / 400) * 100}%`);
  assert.equal(first.style.height, `${(20 / 400) * 100}%`);
  assert.equal(first.style.width, `${(103 / 240) * 100}%`);
});

test('the transfer chooser uses the same composite geometry (Pack 1)', () => {
  for (let r = 0; r < 5; r++) {
    assert.deepEqual({ ...transferRowZone(r, 1) }, { x: 68, y: 116 + 21 * r, w: 103, h: 20 });
    assert.equal(transferRowAt(116 + 21 * r, 1), r);
    assert.equal(transferRowAt(135 + 21 * r, 1), r);
    assert.equal(transferRowAt(136 + 21 * r, 1), -1);
  }
  assert.deepEqual({ ...transferRowZone(0, null) }, { x: 68, y: 120, w: 92, h: 11 });
  assert.equal(transferRowAt(130, null), 0);
  assert.equal(transferRowAt(131, null), -1);
  // The mounted transfer rows match.
  const host = {
    getSnapshot: () => ({ inventory: [13] }),
    getCatalogs: () => null,
    getTransferRecipients: () => Array.from({ length: 7 }, (_, i) => ({ row: i, profile: i, name: `n${i}` })),
    transferDraft: () => ({ slot: 0 }),
  };
  const menu = createNativeMenu(host);
  menu.open(0);
  menu.confirm();
  const { doc, layer } = menuDocument();
  mountNativeMenuLayer(doc, layer, menu.snapshot(), { inventory: [13] }, null, {
    isTransfer: () => true,
    listSlots: () => [],
    listRecipients: () => host.getTransferRecipients(),
    transferDisabled: () => false,
    onTransferRow: () => {},
    onCancel: () => {},
    onTab: () => {},
    onConfirm: () => {},
  });
  const buttons = [];
  const walk = (node) => {
    if (node?.tagName === 'BUTTON' && node.attrs['data-menu-action'] === 'transfer-row') buttons.push(node);
    for (const child of node?.children ?? []) walk(child);
  };
  walk(layer);
  assert.equal(buttons.length, 5);
  assert.equal(buttons[0].style.top, `${(116 / 400) * 100}%`);
  assert.equal(buttons[0].style.height, `${(20 / 400) * 100}%`);
  assert.equal(buttons[0].style.width, `${(103 / 240) * 100}%`);
  assert.equal(CHAR_SCROLLBAR.x, 175);
});
