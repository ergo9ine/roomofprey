/**
 * Approved ROP1-B214 (S05-T07): the painted keyword page bar moves the page.
 *
 * KeywordMenu_drawBg 0x4caac..0x4cd08 draws drawScrollBar(175,138,pages,page,
 * 42): drawScrollBar 0x3aab8 -> drawArrow 0x3a978 paints the up arrow
 * x175..179 y135..141, the track (176,145,3,42) and the down arrow x175..179
 * y191..197. KeywordMenu_checkTouchPoint 0x4c0f4 never calls
 * MainFrame_checkScrollBar 0x4de3c (only CharMenu 0x2f67c and HelpMenu
 * 0x49964 do), so the APK's page bar is completely inert. The approved
 * Pack-1 correction wires exactly the painted parts -- no 35px native halves
 * and no padding around the art: up arrow = previous page, down arrow = next
 * page, the track follows the MainFrame_checkScrollBar split at
 * y+trunc(42/2)=159 (upper rows up, lower rows down). The grid keeps its own
 * pixels (tested first) and packs 2-6 keep the native inert bar.
 *
 * The last test is a full 240x400 sweep: every pixel not on the painted bar
 * must behave exactly like the native (unwired) bar does, count for count.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCatalogs, getKeywordCategory } from '../src/resources/catalogs.js';
import {
  createKeywordMenu,
  keywordTouch,
  mountKeywordMenu,
  keywordCellTouchZone,
  keywordCellZone,
  KEYWORD_CATEGORY_ARROW_ZONES,
  KEYWORD_SCROLLBAR,
  arrowLines,
} from '../src/ui/native-secondary-menu.js';
import { keywordMenuPlan } from '../src/render/native-secondary-menu.js';
import { menuDocument } from './helpers/s11-menu-dom.js';

const catalogs = loadCatalogs(JSON.parse(readFileSync(
  new URL('../public/assets/catalogs.json', import.meta.url), 'utf8',
)));

// The approved correction, declared here independently of the port constants.
const APPROVED = Object.freeze({
  up: Object.freeze({ x: 175, y: 135, w: 5, h: 7 }),
  track: Object.freeze({ x: 176, y: 145, w: 3, h: 42 }),
  down: Object.freeze({ x: 175, y: 191, w: 5, h: 7 }),
});
const SPLIT_Y = KEYWORD_SCROLLBAR.y + Math.trunc(KEYWORD_SCROLLBAR.length / 2); // 159

function fixture(page = 0) {
  const ids = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) ids.push(id);
  const keywordStates = new Array(80).fill(0);
  for (const id of ids.slice(0, 30)) keywordStates[id] = 3;
  const context = { keywordStates, catalogs, packId: 1 };
  const selectedIndex = page * 25;
  const menu = createKeywordMenu({ keywordStates, catalogs, category: 1, focus: 'grid', selectedIndex });
  assert.equal(menu.pageCount, 2);
  assert.equal(menu.page, page);
  return { context, menu, keywordStates };
}

const inside = (x, y, r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

function approvedDirection(x, y) {
  if (inside(x, y, APPROVED.up)) return -1;
  if (inside(x, y, APPROVED.down)) return 1;
  if (inside(x, y, APPROVED.track)) return y < SPLIT_Y ? -1 : 1;
  return 0;
}

test('the approved rectangles are the native drawScrollBar art', () => {
  // The arrows are the drawArrow 0x3a978 bounding boxes of the draw call
  // drawScrollBar(175,138,pages,page,42): direction 1 at (177,135) and
  // direction 2 at (177,195).
  const bbox = (segments) => {
    const xs = segments.flatMap((s) => [s.x1, s.x2]);
    const ys = segments.flatMap((s) => [s.y1, s.y2]);
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs) + 1, h: Math.max(...ys) - Math.min(...ys) + 1 };
  };
  assert.deepEqual(bbox(arrowLines(1, KEYWORD_SCROLLBAR.x + 2, KEYWORD_SCROLLBAR.y - 3)), { ...APPROVED.up });
  assert.deepEqual(bbox(arrowLines(2, KEYWORD_SCROLLBAR.x + 2, KEYWORD_SCROLLBAR.y + 15 + KEYWORD_SCROLLBAR.length)), { ...APPROVED.down });
  // The track starts at drawScrollBar's x+1,y+7 and is 3 wide, 42 high.
  assert.deepEqual({ x: KEYWORD_SCROLLBAR.x + 1, y: KEYWORD_SCROLLBAR.y + 7, w: 3, h: KEYWORD_SCROLLBAR.length },
    { ...APPROVED.track });
});

test('every painted down-arrow pixel turns to the next page', () => {
  for (let y = APPROVED.down.y; y < APPROVED.down.y + APPROVED.down.h; y++) {
    for (let x = APPROVED.down.x; x < APPROVED.down.x + APPROVED.down.w; x++) {
      const { context, menu } = fixture(0);
      const hit = keywordTouch(menu, x, y, context);
      assert.equal(hit.state.page, 1, `painted down-arrow pixel (${x},${y}) pages down`);
      assert.equal(hit.state.selectedIndex, 25);
      assert.equal(hit.effect, null);
    }
  }
});

test('every painted up-arrow pixel turns back a page', () => {
  for (let y = APPROVED.up.y; y < APPROVED.up.y + APPROVED.up.h; y++) {
    for (let x = APPROVED.up.x; x < APPROVED.up.x + APPROVED.up.w; x++) {
      const { context, menu } = fixture(1);
      const hit = keywordTouch(menu, x, y, context);
      assert.equal(hit.state.page, 0, `painted up-arrow pixel (${x},${y}) pages up`);
      assert.equal(hit.state.selectedIndex, 0);
      assert.equal(hit.effect, null);
    }
  }
});

test('every painted track pixel pages by its native half', () => {
  for (let y = APPROVED.track.y; y < APPROVED.track.y + APPROVED.track.h; y++) {
    for (let x = APPROVED.track.x; x < APPROVED.track.x + APPROVED.track.w; x++) {
      const dir = y < SPLIT_Y ? -1 : 1;
      const { context, menu } = fixture(dir < 0 ? 1 : 0);
      const hit = keywordTouch(menu, x, y, context);
      assert.equal(hit.state.page, dir < 0 ? 0 : 1, `track pixel (${x},${y}) pages ${dir < 0 ? 'up' : 'down'}`);
      assert.equal(hit.state.selectedIndex, dir < 0 ? 0 : 25);
    }
  }
});

test('page moves clamp at both ends and keep the relative cell', () => {
  const { context, menu } = fixture(0);
  // Both ends: the up arrow (175,135,5,7) and the upper track half
  // (176,145,3,42, split at y159) are no-ops on the first page.
  assert.equal(keywordTouch(menu, 177, 138, context).state, menu, 'up arrow on the first page is inert');
  assert.equal(keywordTouch(menu, 177, 150, context).state, menu, 'upper track on the first page is inert');
  const page1 = keywordTouch(menu, 177, 195, context).state;
  assert.equal(page1.page, 1);
  // The down arrow (175,191,5,7) and the lower track half are no-ops on the
  // last page too, even though the short page holds only 5 items.
  assert.equal(keywordTouch(page1, 177, 195, context).state, page1, 'down arrow on the last page is inert');
  assert.equal(keywordTouch(page1, 177, 170, context).state, page1, 'lower track on the last page is inert');

  // Relative cell through an arrow: with a full second page (43 enabled ids)
  // select cell 7 on page 0, page down -> 25 + 7 = 32, page up -> 7 again.
  const all = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) all.push(id);
  const allStates = new Array(80).fill(0);
  for (const id of all) allStates[id] = 3;
  const allContext = { keywordStates: allStates, catalogs, packId: 1 };
  const full = createKeywordMenu({ keywordStates: allStates, catalogs, category: 1, focus: 'grid', selectedIndex: 0 });
  assert.equal(full.pageCount, 2);
  const cell7 = keywordTouch(full, 66 + 22 * 2 + 1, 138 + 20 + 1, allContext).state;
  assert.equal(cell7.selectedIndex, 7);
  assert.equal(cell7.page, 0);
  const arrowDown = keywordTouch(cell7, 177, 195, allContext).state;
  assert.equal(arrowDown.selectedIndex, 32);
  assert.equal(arrowDown.page, 1);
  const arrowUp = keywordTouch(arrowDown, 177, 138, allContext).state;
  assert.equal(arrowUp.selectedIndex, 7);
  assert.equal(arrowUp.page, 0);

  // Relative cell through the track: the lower half pages down, the upper
  // half pages back, keeping the same page-local cell.
  const trackDown = keywordTouch(cell7, 177, 170, allContext).state;
  assert.equal(trackDown.selectedIndex, 32);
  assert.equal(trackDown.page, 1);
  const trackUp = keywordTouch(trackDown, 177, 150, allContext).state;
  assert.equal(trackUp.selectedIndex, 7);
  assert.equal(trackUp.page, 0);
});

test('blank pixels around the painted bar and the old 35px halves stay inert', () => {
  const { context, menu } = fixture(0);
  const blanks = [
    [199, 190], [190, 160], [165, 128], [200, 218], // old invented halves
    [174, 135], [180, 135], [177, 134], [177, 142], // around the up arrow
    [175, 160], [179, 160], [176, 144], [176, 187], // around the track
    [174, 194], [180, 194], [177, 190], [177, 198], // around the down arrow
  ];
  for (const [x, y] of blanks) {
    const hit = keywordTouch(menu, x, y, context);
    assert.equal(hit.state, menu, `blank pixel (${x},${y}) is inert`);
    assert.equal(hit.effect, null);
  }
  // The same pixels are inert for packs 2-6 too.
  for (const [x, y] of blanks) {
    const hit = keywordTouch(menu, x, y, { ...context, packId: 2 });
    assert.equal(hit.state, menu, `pack 2 blank pixel (${x},${y}) is inert`);
  }
});

test('packs 2-6 keep the painted keyword bar inert', () => {
  const { context, menu } = fixture(0);
  for (const rect of [APPROVED.up, APPROVED.track, APPROVED.down]) {
    for (let y = rect.y; y < rect.y + rect.h; y++) {
      for (let x = rect.x; x < rect.x + rect.w; x++) {
        const hit = keywordTouch(menu, x, y, { ...context, packId: 2 });
        assert.equal(hit.state, menu, `pack 2 bar pixel (${x},${y}) is inert`);
        assert.equal(hit.effect, null);
      }
    }
  }
});

test('grid pixels keep priority over the painted bar column', () => {
  const { context, menu } = fixture(0);
  // Cell 4 spans x154..165; the painted bar starts at x175, so no grid pixel
  // is taken by the bar and the native 12x14 cells keep their selection.
  const hit = keywordTouch(menu, 165, 138, context);
  assert.equal(hit.state.selectedIndex, 4, 'x165,y138 stays with keyword cell 4');
  assert.equal(hit.state.page, 0);
  for (let cell = 0; cell < 5; cell++) {
    const zone = keywordCellZone(cell);
    const probe = keywordTouch(menu, zone.x, zone.y, context);
    assert.equal(probe.state.selectedIndex, cell, `native grid cell ${cell} still selects`);
  }
});

test('the plan and the mount declare only the painted bar rectangles', () => {
  const { context, menu, keywordStates } = fixture(0);
  const plan = keywordMenuPlan(menu, context);
  const zones = plan.ops.filter((op) => op.op === 'touch-zone' && op.action.startsWith('page-'));
  assert.deepEqual(zones.map((z) => [z.action, z.x, z.y, z.w, z.h]), [
    ['page-up', 175, 135, 5, 7],
    ['page-track', 176, 145, 3, 42],
    ['page-down', 175, 191, 5, 7],
  ]);
  const pack2 = keywordMenuPlan(menu, { ...context, packId: 2 });
  assert.equal(pack2.ops.filter((op) => op.op === 'touch-zone' && op.action.startsWith('page-')).length, 0);
  assert.ok(pack2.ops.some((op) => op.op === 'scrollbar-display-only'));

  const fired = [];
  const { doc, layer } = menuDocument();
  mountKeywordMenu(doc, layer, menu, {
    packId: 1,
    keywordStates,
    pointForEvent: (event) => event?.point ?? null,
    onTouch: (x, y) => fired.push({ x, y }),
  }, null);
  const buttons = [];
  const walk = (node) => {
    if (node?.tagName === 'BUTTON' && (node.attrs['data-action'] === 'keyword-page-up'
      || node.attrs['data-action'] === 'keyword-page-track'
      || node.attrs['data-action'] === 'keyword-page-down')) buttons.push(node);
    for (const child of node?.children ?? []) walk(child);
  };
  walk(layer);
  const projected = (value, base) => Math.round((parseFloat(value) / 100) * base * 1e6) / 1e6;
  const rectOf = (b) => ({
    x: projected(b.style.left, 240),
    y: projected(b.style.top, 400),
    w: projected(b.style.width, 240),
    h: projected(b.style.height, 400),
  });
  const byAction = new Map(buttons.map((b) => [b.attrs['data-action'], b]));
  assert.deepEqual(rectOf(byAction.get('keyword-page-up')), { ...APPROVED.up });
  assert.deepEqual(rectOf(byAction.get('keyword-page-track')), { ...APPROVED.track });
  assert.deepEqual(rectOf(byAction.get('keyword-page-down')), { ...APPROVED.down });

  // The mounted track routes the pressed point, so both halves page the way
  // the canvas hit test does.
  byAction.get('keyword-page-track').fire('click', { detail: 0, point: { x: 177, y: 150 } });
  assert.deepEqual(fired.at(-1), { x: 177, y: 150 });
  assert.equal(keywordTouch(menu, fired.at(-1).x, fired.at(-1).y, context).state.page, 0);
  byAction.get('keyword-page-track').fire('click', { detail: 0, point: { x: 177, y: 170 } });
  assert.deepEqual(fired.at(-1), { x: 177, y: 170 });
  assert.equal(keywordTouch(menu, fired.at(-1).x, fired.at(-1).y, context).state.page, 1);
  byAction.get('keyword-page-down').fire('click', { detail: 0 });
  assert.deepEqual(fired.at(-1), { x: 177, y: 194 });
  assert.equal(keywordTouch(menu, fired.at(-1).x, fired.at(-1).y, context).state.page, 1);
});

test('full 240x400 sweep: only the painted bar pixels differ from the native page', () => {
  const { context, menu, keywordStates } = fixture(0);
  // Pixels of other already-approved Pack-1 corrections are covered by their
  // own tests: the painted category arrows (B211), the category icon strip
  // whose Pack-1 branch defers the rebuild (S05-T04 family), and the badge /
  // cursor-mark ring outside the native cell (B212/B219).
  const exempt = [...KEYWORD_CATEGORY_ARROW_ZONES];
  for (let i = 0; i < 3; i++) exempt.push({ x: 98 + 20 * i, y: 116, w: 13, h: 13 });
  for (let cell = 0; cell < 25; cell++) {
    const zone = keywordCellTouchZone(menu, cell, keywordStates);
    const native = keywordCellZone(cell);
    if (zone.x < native.x) exempt.push({ x: zone.x, y: zone.y, w: native.x - zone.x, h: zone.h });
    if (zone.x + zone.w > native.x + native.w) {
      exempt.push({ x: native.x + native.w, y: zone.y, w: zone.x + zone.w - (native.x + native.w), h: zone.h });
    }
    if (zone.y < native.y) exempt.push({ x: zone.x, y: zone.y, w: zone.w, h: native.y - zone.y });
    if (zone.y + zone.h > native.y + native.h) {
      exempt.push({ x: zone.x, y: native.y + native.h, w: zone.w, h: zone.y + zone.h - (native.y + native.h) });
    }
  }
  const isExempt = (x, y) => exempt.some((r) => inside(x, y, r));
  const view = (result) => ({
    page: result.state.page,
    selectedIndex: result.state.selectedIndex,
    focus: result.state.focus,
    effect: result.effect?.type ?? null,
    id: result.effect?.id ?? null,
  });
  let paged = 0;
  let compared = 0;
  let exempted = 0;
  for (let y = 0; y < 400; y++) {
    for (let x = 0; x < 240; x++) {
      const dir = approvedDirection(x, y);
      if (dir !== 0) {
        paged++;
        const expectedPage = Math.min(menu.pageCount - 1, Math.max(0, menu.page + dir));
        const hit = keywordTouch(menu, x, y, context);
        assert.equal(hit.state.page, expectedPage, `bar pixel (${x},${y}) pages ${dir < 0 ? 'up' : 'down'}`);
        if (expectedPage !== menu.page) {
          assert.equal(hit.state.selectedIndex, expectedPage * 25, `bar pixel (${x},${y}) keeps the relative cell`);
        }
        continue;
      }
      if (isExempt(x, y)) {
        exempted++;
        continue;
      }
      compared++;
      const actual = keywordTouch(menu, x, y, context);
      const native = keywordTouch(menu, x, y, { ...context, packId: 2 });
      assert.deepEqual(view(actual), view(native), `pixel (${x},${y}) matches the native page`);
    }
  }
  // 35 up + 126 track + 35 down painted pixels; every other pixel was either
  // compared with the native branch or is one of the other approved Pack-1
  // corrections listed above.
  assert.equal(paged, 5 * 7 + 3 * 42 + 5 * 7);
  assert.equal(compared + paged + exempted, 240 * 400);
});
