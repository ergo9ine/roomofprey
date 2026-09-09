/**
 * Approved ROP1-B212 (S05-T05) and ROP1-B219 (S05-T12): the keyword cell
 * target and the selected ending cell include the drawn NEW badge and the
 * selected cursor mark.
 *
 * KeywordMenu_drawIcon 0x4c368..0x4c3b0 draws p/RMGM[1] (9x9, anchor 0x12)
 * on the active grid selection and p/RMGC[2|3] (17x7) at (cellX-2,cellY+8)
 * for a state-2 keyword. Menu_ProcessTouchTable 0x51d30 / 0x51df8 / 0x51e4c
 * only tests the native 12x14 cell. The approved Pack-1 port unions the
 * painted parts with the cell (never shrinks) and tests the selected cell
 * first; EndMenu_Render 0x4c4f4..0x4c528 uses the same mark on the selected
 * ending cell.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCatalogs } from '../src/resources/catalogs.js';
import {
  createKeywordMenu,
  keywordTouch,
  keywordCellZone,
  keywordCellTouchZone,
  mountKeywordMenu,
} from '../src/ui/native-secondary-menu.js';
import { keywordMenuPlan } from '../src/render/native-secondary-menu.js';
import {
  createNativeTitleMenu,
  describeControls,
  endingCellRect,
  endingCellHitRect,
  endingIdAtPoint,
  ENDING_GRID,
} from '../src/ui/native-title-menu.js';
import { menuDocument } from './helpers/s11-menu-dom.js';

const catalogs = loadCatalogs(JSON.parse(readFileSync(
  new URL('../public/assets/catalogs.json', import.meta.url), 'utf8',
)));

// KeywordMenu_drawIcon 0x4c390 -> p/RMGC 17x7 at (cellX-2, cellY+8);
// 0x4c368 -> p/RMGM[1] 9x9 at (cellX, cellY), anchor 0x12.
const BADGE = { dx: -2, dy: 8, w: 17, h: 7 };
const MARK = { dx: -4, dy: -4, w: 9, h: 9 };

function keywordFixture({ selectedIndex = 0, focus = 'grid', newCell = null } = {}) {
  const keywordStates = new Array(80).fill(3);
  const context = { keywordStates, catalogs, packId: 1 };
  const menu = createKeywordMenu({ keywordStates, catalogs, category: 0, selectedIndex, focus });
  if (newCell !== null) keywordStates[menu.enabledIds[newCell]] = 2;
  return { context, menu, keywordStates };
}

function pixels(rect) {
  const out = [];
  for (let y = rect.y; y < rect.y + rect.h; y++) {
    for (let x = rect.x; x < rect.x + rect.w; x++) out.push([x, y]);
  }
  return out;
}

test('an unselected NEW cell accepts every painted badge pixel and keeps its neighbours', () => {
  const { context, menu } = keywordFixture({ selectedIndex: 0, newCell: 1 });
  const origin = { x: 66 + 22, y: 138 };
  const badge = { x: origin.x + BADGE.dx, y: origin.y + BADGE.dy, w: BADGE.w, h: BADGE.h };
  assert.deepEqual(badge, { x: 86, y: 146, w: 17, h: 7 });
  const zone = keywordCellTouchZone(menu, 1, context.keywordStates);
  assert.deepEqual({ ...zone }, { x: 86, y: 138, w: 17, h: 15 });
  for (const [x, y] of pixels(badge)) {
    const hit = keywordTouch(menu, x, y, context);
    assert.equal(hit.state.selectedIndex, 1, `painted NEW badge pixel (${x},${y}) must select the cell`);
  }
  // Every previously accepted cell pixel still selects.
  for (const [x, y] of pixels(keywordCellZone(1))) {
    const hit = keywordTouch(menu, x, y, context);
    assert.equal(hit.state.selectedIndex, 1, `native cell pixel (${x},${y}) must keep selecting`);
  }
  // Neighbours keep all their pixels (minus the selected cell 0 itself).
  const zero = keywordCellZone(0);
  for (const [x, y] of [[zero.x, zero.y], [zero.x + 11, zero.y + 13]]) {
    const hit = keywordTouch(menu, x, y, context);
    assert.equal(hit.state.selectedIndex, 0, `neighbour cell 0 pixel (${x},${y}) stays with cell 0`);
  }
  const two = keywordCellZone(2);
  for (const [x, y] of [[two.x, two.y], [two.x + 11, two.y + 13]]) {
    const hit = keywordTouch(menu, x, y, context);
    assert.equal(hit.state.selectedIndex, 2, `neighbour cell 2 pixel (${x},${y}) stays with cell 2`);
  }
});

test('packs 2-6 keep the native 12x14 cell without the NEW badge', () => {
  const { context, menu } = keywordFixture({ selectedIndex: 0, newCell: 1 });
  assert.deepEqual({ ...keywordCellZone(1) }, { x: 88, y: 138, w: 12, h: 14 });
  for (const [x, y] of [[86, 146], [102, 152], [101, 147]]) {
    const hit = keywordTouch(menu, x, y, { ...context, packId: 2 });
    assert.equal(hit.state, menu, `pack 2 badge pixel (${x},${y}) stays inert`);
  }
});

test('the active selected cell accepts every pixel of its painted cursor mark', () => {
  const { context, menu } = keywordFixture({ selectedIndex: 1, focus: 'grid' });
  const origin = { x: 66 + 22, y: 138 };
  const mark = { x: origin.x + MARK.dx, y: origin.y + MARK.dy, w: MARK.w, h: MARK.h };
  assert.deepEqual(mark, { x: 84, y: 134, w: 9, h: 9 });
  const zone = keywordCellTouchZone(menu, 1, context.keywordStates);
  assert.deepEqual({ ...zone }, { x: 84, y: 134, w: 16, h: 18 });
  for (const [x, y] of pixels(mark)) {
    const hit = keywordTouch(menu, x, y, context);
    assert.equal(hit.effect?.type, 'open-keyword-detail',
      `painted cursor-mark pixel (${x},${y}) must confirm the selected cell`);
    assert.equal(hit.effect.id, menu.enabledIds[1]);
  }
  for (const [x, y] of pixels(keywordCellZone(1))) {
    const hit = keywordTouch(menu, x, y, context);
    assert.equal(hit.effect?.type, 'open-keyword-detail', `native cell pixel (${x},${y}) still confirms`);
  }
  // The mark of the selected cell does not steal a neighbour's pixels.
  const zero = keywordCellZone(0);
  assert.equal(keywordTouch(menu, zero.x + 11, zero.y + 13, context).state.selectedIndex, 0);
});

test('the selected NEW cell unions the mark and the badge', () => {
  const { context, menu } = keywordFixture({ selectedIndex: 1, focus: 'grid', newCell: 1 });
  const zone = keywordCellTouchZone(menu, 1, context.keywordStates);
  assert.deepEqual({ ...zone }, { x: 84, y: 134, w: 19, h: 19 });
  for (const [x, y] of [[84, 134], [102, 152], [84, 152], [102, 134]]) {
    assert.equal(keywordTouch(menu, x, y, context).effect?.type, 'open-keyword-detail',
      `selected NEW union pixel (${x},${y}) confirms`);
  }
});

test('category focus paints no cursor mark: those pixels stay inert', () => {
  const { context, menu } = keywordFixture({ selectedIndex: 1, focus: 'category' });
  assert.deepEqual({ ...keywordCellTouchZone(menu, 1, context.keywordStates) }, { x: 88, y: 138, w: 12, h: 14 });
  for (const [x, y] of [[84, 134], [88, 134], [84, 140]]) {
    const hit = keywordTouch(menu, x, y, context);
    assert.equal(hit.state, menu, `(${x},${y}) is not part of the unmarked category-focus cell`);
    assert.equal(hit.effect, null);
  }
});

test('the chosen cell is tested before its neighbours in grid focus', () => {
  const { context, menu } = keywordFixture({ selectedIndex: 1, focus: 'grid' });
  // (88,138) is inside both cell 1's base and its own mark; the selected cell
  // must answer (open detail), never a neighbour selection.
  const hit = keywordTouch(menu, 88, 138, context);
  assert.equal(hit.effect?.type, 'open-keyword-detail');
});

test('the mounted Pack-1 keyword buttons use the state-aware geometry', () => {
  const { context, menu, keywordStates } = keywordFixture({ selectedIndex: 0, newCell: 1 });
  const { doc, layer } = menuDocument();
  mountKeywordMenu(doc, layer, menu, {
    packId: 1, keywordStates, onTouch: () => {},
  }, null);
  const buttons = [];
  const walk = (node) => {
    if (node?.tagName === 'BUTTON' && node.attrs['data-action'] === 'keyword-select') buttons.push(node);
    for (const child of node?.children ?? []) walk(child);
  };
  walk(layer);
  const newButton = buttons.find((b) => Number(b.attrs['data-list-index']) === 1);
  assert.equal(newButton.style.left, `${(86 / 240) * 100}%`);
  assert.equal(newButton.style.top, `${(138 / 400) * 100}%`);
  assert.equal(newButton.style.width, `${(17 / 240) * 100}%`);
  assert.equal(newButton.style.height, `${(15 / 400) * 100}%`);
  const plan = keywordMenuPlan(menu, context);
  const op = plan.ops.find((o) => o.op === 'touch-zone' && o.listIndex === 1);
  assert.deepEqual([op.x, op.y, op.w, op.h], [86, 138, 17, 15]);
});

test('the selected ending cell accepts every pixel of the same cursor mark', () => {
  const selectedId = 6; // origin 87,140
  const origin = { x: ENDING_GRID.originX + 22, y: ENDING_GRID.originY + 20 };
  assert.deepEqual([...endingCellRect(selectedId)], [87, 140, 12, 14]);
  assert.deepEqual([...endingCellHitRect(selectedId, selectedId)], [83, 136, 16, 18]);
  const mark = { x: origin.x + MARK.dx, y: origin.y + MARK.dy, w: MARK.w, h: MARK.h };
  for (const [x, y] of pixels(mark)) {
    assert.equal(endingIdAtPoint(x, y, selectedId), selectedId,
      `painted ending cursor-mark pixel (${x},${y}) must select ending ${selectedId}`);
  }
  for (const [x, y] of pixels(endingCellRect(selectedId))) {
    assert.equal(endingIdAtPoint(x, y, selectedId), selectedId, `native ending pixel (${x},${y}) still selects`);
  }
  // An unselected cell keeps its native 12x14 rect.
  assert.deepEqual([...endingCellHitRect(5, selectedId)], [65, 140, 12, 14]);
  assert.equal(endingIdAtPoint(83, 136, null), null, 'without a selection the mark is not live');
  assert.equal(endingIdAtPoint(83, 136), null);
  // Outside the mark/base union stays inert.
  assert.equal(endingIdAtPoint(82, 136, selectedId), null);
  assert.equal(endingIdAtPoint(83, 135, selectedId), null);
  assert.equal(endingIdAtPoint(99, 154, selectedId), null);
});

test('the mounted ending controls expand only the selected cell', () => {
  const controller = createNativeTitleMenu({ createdAt: 0, now: () => 60000, endings: [3] });
  controller.skipTitleGate();
  controller.pressKey('ok'); // title -> main
  controller.pressKey('ok'); // main -> new
  controller.pressKey('down');
  controller.pressKey('down');
  controller.pressKey('ok'); // new row 2 -> endings
  assert.equal(controller.state.view, 'endings');
  const controls = describeControls(controller.state);
  const selected = controller.state.endingSelected;
  for (const control of controls) {
    if (control.id === `ending-${selected}`) {
      assert.deepEqual([...control.rect], [...endingCellHitRect(selected, selected)]);
    } else if (control.id.startsWith('ending-')) {
      const id = Number(control.id.slice('ending-'.length));
      assert.deepEqual([...control.rect], [...endingCellRect(id)]);
    }
  }
});
