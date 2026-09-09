/**
 * Approved ROP1-B211 (S05-T04): Pack-1 keyword category arrows.
 *
 * Native KeywordMenu_checkTouchPoint 0x4c0f4 tests only cancel, the leaf
 * icons, the three category boxes at 98+20i,116 (13x13) and the grid
 * (0x4c140..0x4c1ac); the two category arrows painted by
 * KeywordMenu_drawTab 0x4c29c..0x4c2c0 -> drawArrow 0x3a978 (direction 3 at
 * 83,121; direction 4 at 161,121) are inert. The approved port makes the
 * exact painted 7x5 glyphs actionable as previous/next category in both
 * focuses; packs 2-6 keep the APK's inert glyphs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCatalogs, getKeywordCategory } from '../src/resources/catalogs.js';
import {
  createKeywordMenu,
  keywordTouch,
  mountKeywordMenu,
  arrowLines,
  KEYWORD_CATEGORY_ARROW_ZONES,
  KEYWORD_TAB_ORIGIN,
} from '../src/ui/native-secondary-menu.js';
import { keywordMenuPlan } from '../src/render/native-secondary-menu.js';
import { menuDocument } from './helpers/s11-menu-dom.js';

const catalogs = loadCatalogs(JSON.parse(readFileSync(
  new URL('../public/assets/catalogs.json', import.meta.url), 'utf8',
)));

function bboxOfArrow(direction, x, y) {
  const segments = arrowLines(direction, x, y);
  const xs = segments.flatMap((s) => [s.x1, s.x2]);
  const ys = segments.flatMap((s) => [s.y1, s.y2]);
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs) + 1, h: Math.max(...ys) - Math.min(...ys) + 1 };
}

function keywordFixture() {
  const keywordStates = new Array(80).fill(0);
  for (let id = 0; id < 80; id++) keywordStates[id] = 3;
  const context = { keywordStates, catalogs, packId: 1 };
  return { context, menu: createKeywordMenu({ keywordStates, catalogs, category: 1 }) };
}

test('the approved arrow zones are the exact painted drawArrow extents', () => {
  assert.deepEqual(bboxOfArrow(3, 83, 121), { x: 83, y: 119, w: 7, h: 5 });
  assert.deepEqual(bboxOfArrow(4, 161, 121), { x: 157, y: 119, w: 7, h: 5 });
  assert.deepEqual(KEYWORD_CATEGORY_ARROW_ZONES.map((a) => [a.x, a.y, a.w, a.h, a.delta]),
    [[83, 119, 7, 5, -1], [157, 119, 7, 5, 1]]);
});

test('every painted arrow pixel changes the category in both focuses (Pack 1)', () => {
  for (const focus of ['category', 'grid']) {
    for (const arrow of KEYWORD_CATEGORY_ARROW_ZONES) {
      for (let y = arrow.y; y < arrow.y + arrow.h; y++) {
        for (let x = arrow.x; x < arrow.x + arrow.w; x++) {
          const { context, menu } = keywordFixture();
          const state = { ...menu, focus };
          const hit = keywordTouch(state, x, y, context);
          const expected = (state.category + arrow.delta + 3) % 3;
          assert.equal(hit.state.category, expected,
            `${focus} painted arrow pixel (${x},${y}) must move to category ${expected}`);
          assert.equal(hit.state.pendingCategory, expected);
          assert.equal(hit.state.focus, 'category', 'the tab-row arrow enters category focus like a tab icon');
        }
      }
    }
  }
});

test('packs 2-6 keep the painted arrows inert; the category icons still work', () => {
  for (const arrow of KEYWORD_CATEGORY_ARROW_ZONES) {
    const { context, menu } = keywordFixture();
    const hit = keywordTouch(menu, arrow.x + 3, arrow.y + 2, { ...context, packId: 2 });
    assert.equal(hit.state, menu, `pack 2 arrow pixel (${arrow.x + 3},${arrow.y + 2}) stays inert`);
    assert.equal(hit.effect, null);
  }
  const { context, menu } = keywordFixture();
  const icon = keywordTouch(menu, KEYWORD_TAB_ORIGIN.x + 1, KEYWORD_TAB_ORIGIN.y + 1, context);
  assert.equal(icon.state.category, 0);
  assert.equal(icon.state.pendingCategory, 0);
});

test('the mounted keyword menu exposes both arrow controls over the same art', () => {
  const { context, menu } = keywordFixture();
  const { doc, layer } = menuDocument();
  let pointed = null;
  mountKeywordMenu(doc, layer, menu, {
    packId: 1,
    onTouch: (x, y) => { pointed = { x, y }; },
  }, null);
  const buttons = [];
  const walk = (node) => {
    if (node?.tagName === 'BUTTON' && (node.attrs['data-action'] === 'keyword-category-prev'
      || node.attrs['data-action'] === 'keyword-category-next')) buttons.push(node);
    for (const child of node?.children ?? []) walk(child);
  };
  walk(layer);
  assert.deepEqual(buttons.map((b) => b.attrs['data-action']).sort(),
    ['keyword-category-next', 'keyword-category-prev']);
  const prev = buttons.find((b) => b.attrs['data-action'] === 'keyword-category-prev');
  const next = buttons.find((b) => b.attrs['data-action'] === 'keyword-category-next');
  assert.equal(prev.style.left, `${(83 / 240) * 100}%`);
  assert.equal(prev.style.top, `${(119 / 400) * 100}%`);
  assert.equal(prev.style.width, `${(7 / 240) * 100}%`);
  assert.equal(prev.style.height, `${(5 / 400) * 100}%`);
  assert.equal(next.style.left, `${(157 / 240) * 100}%`);
  for (const button of buttons) button.listeners.click[0]({ detail: 0, stopPropagation() {} });
  assert.deepEqual(pointed, { x: 158, y: 120 }, 'the mounted click routes a real point through the arrow');
  const hit = keywordTouch(menu, pointed.x, pointed.y, context);
  assert.equal(hit.state.category, 2);
});

test('the render plan declares the arrow touch zones for Pack 1 only', () => {
  const { context, menu } = keywordFixture();
  const plan = keywordMenuPlan(menu, context);
  const zones = plan.ops.filter((op) => op.op === 'touch-zone'
    && (op.action === 'category-prev' || op.action === 'category-next'));
  assert.deepEqual(zones.map((z) => [z.x, z.y, z.w, z.h, z.action]), [
    [83, 119, 7, 5, 'category-prev'],
    [157, 119, 7, 5, 'category-next'],
  ]);
  const pack2 = keywordMenuPlan(menu, { ...context, packId: 2 });
  assert.equal(pack2.ops.filter((op) => op.op === 'touch-zone'
    && (op.action === 'category-prev' || op.action === 'category-next')).length, 0);
});
