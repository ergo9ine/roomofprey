/**
 * Approved ROP1-B220 (S05-T13): the option row includes the complete painted
 * selected underline.
 *
 * OptionMenu_checkTouchPoint 0x5a854..0x5a87c tests (labelX, rowY-2, 110, 15)
 * while OptionMenu_drawBg 0x5aeb0..0x5aecc draws the selected p/RMGM[3] 36x6
 * underline at (labelX+20, rowY+10) anchor 0x11, i.e. x labelX+2..labelX+37,
 * y rowY+10..rowY+15. The approved Pack-1 port extends the row to
 * (labelX, rowY-2, 110, 18) so the underline's last rows respond; the native
 * 15-row area and the 110px width are unchanged.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createOptionsMenu,
  optionsTouch,
  optionRowZone,
  optionGeometryOf,
  optionRowY,
  mountOptionsMenu,
} from '../src/ui/native-secondary-menu.js';
import { menuDocument } from './helpers/s11-menu-dom.js';

function state(phase) {
  return createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase, selectedRow: 0 });
}

test('the approved row covers the complete selected underline in both phases', () => {
  for (const phase of ['ingame', 'nogame']) {
    const g = optionGeometryOf(phase);
    for (let row = 0; row < 5; row++) {
      const zone = optionRowZone(phase, row, 240, 400, 1);
      assert.equal(zone.x, g.labelX);
      assert.equal(zone.w, 110, 'the native 110px width is kept');
      assert.equal(zone.y, g.baseY - 2 + 24 * row, 'the native top is kept');
      assert.equal(zone.y + zone.h - 1, optionRowY(phase, row) + 15, 'the union reaches the underline bottom');
      // Every painted underline pixel cycles the selected row.
      for (let y = optionRowY(phase, row) + 10; y <= optionRowY(phase, row) + 15; y++) {
        for (let x = g.labelX + 2; x <= g.labelX + 37; x++) {
          const menu = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase, selectedRow: row });
          const hit = optionsTouch(menu, x, y, { packId: 1 });
          assert.equal(hit.effect?.type, 'options-apply',
            `${phase} row ${row} painted underline pixel (${x},${y}) activates the row`);
        }
      }
      // Every previously accepted native pixel still activates.
      const base = { x: g.labelX, y: g.baseY - 2 + 24 * row, w: 110, h: 15 };
      for (const [x, y] of [[base.x, base.y], [base.x + base.w - 1, base.y],
        [base.x, base.y + base.h - 1], [base.x + base.w - 1, base.y + base.h - 1]]) {
        const menu = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase, selectedRow: row });
        assert.equal(optionsTouch(menu, x, y, { packId: 1 }).effect?.type, 'options-apply',
          `${phase} row ${row} native pixel (${x},${y}) still activates`);
      }
      // One row below the union stays inert.
      const menu = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase, selectedRow: row });
      assert.equal(optionsTouch(menu, g.labelX + 1, zone.y + zone.h, { packId: 1 }).effect, null,
        `${phase} row ${row} row below the underline is inert`);
    }
  }
});

test('a non-selected row keeps selecting instead of cycling', () => {
  const menu = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'ingame', selectedRow: 0 });
  const zone = optionRowZone('ingame', 3, 240, 400, 1);
  const hit = optionsTouch(menu, zone.x + 20, zone.y + zone.h - 1, { packId: 1 });
  assert.equal(hit.state.selectedRow, 3);
  assert.equal(hit.effect, null);
});

test('the mounted option rows use the same 18-row union', () => {
  for (const phase of ['ingame', 'nogame']) {
    const { doc, layer } = menuDocument();
    mountOptionsMenu(doc, layer, state(phase), { packId: 1 }, null);
    const buttons = [];
    const walk = (node) => {
      if (node?.tagName === 'BUTTON' && node.attrs['data-action'] === 'option-select') buttons.push(node);
      if (node?.tagName === 'BUTTON' && node.attrs['data-action'] === 'option-cycle') buttons.push(node);
      for (const child of node?.children ?? []) walk(child);
    };
    walk(layer);
    assert.equal(buttons.length, 5);
    for (const button of buttons) {
      const row = Number(button.attrs['data-row']);
      const zone = optionRowZone(phase, row, 240, 400, 1);
      assert.equal(button.style.top, `${(zone.y / 400) * 100}%`);
      assert.equal(button.style.height, `${(zone.h / 400) * 100}%`);
    }
  }
});
