/**
 * S15-02 (pack-1 status-line sweep, accessible-name part): the title
 * ending-list cells are named with what the frame shows for the
 * selected cell in the footer — the shipped ending title for an
 * unlocked ending, RTCM10 '미확인 엔딩' for a locked one — not with
 * raw 0-based ids ('엔딩 N번').
 *
 * Native (NewGame_KeyPressed 0x5a29c row 2 (0x5a3a4..0x5a3c0) ->
 * KeywordMenu_OnMsgOpen(1); EndMenu_Render 0x4c4f4 cell loop draws
 * only getSwitchEnd/KeywordMenu_drawIcon, no numbers; footer
 * 0x4c58c..0x4c6bc draws EndData_getTitle/Outline (unlocked) or
 * RTCM10 '미확인 엔딩' (locked)).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createNativeTitleMenu,
  describeControls,
  describeEndingGrid,
  mountNativeTitleMenu,
  normalizeEndingSource,
} from '../src/ui/native-title-menu.js';
import { getRtcm } from '../src/resources/native-menu-text.js';

const endings = normalizeEndingSource([1]); // iterable of unlocked ids: only 1
const reader = {
  title: (id) => `TEST-TITLE-${id}`,
  outline: (id) => `TEST-OUTLINE-${id}`,
  dsc: (id) => `TEST-DSC-${id}`,
};

function endingsState(endingSelected = 0) {
  return { view: 'endings', endingSelected, endingDetail: null, packId: 1 };
}

test('unlocked cells are named with the shipped ending title, locked with RTCM10', () => {
  const controls = describeControls(endingsState(), endings, reader);
  const byId = new Map(controls.map((c) => [c.id, c]));
  assert.equal(byId.get('ending-0').label, '미확인 엔딩', 'locked cell 0 follows the footer');
  assert.equal(byId.get('ending-1').label, 'TEST-TITLE-1', 'unlocked cell 1 follows the footer');
  assert.equal(byId.get('ending-2').label, '미확인 엔딩', 'locked cell 2 follows the footer');
  assert.equal(byId.get('ending-17').label, '미확인 엔딩', 'locked cell 17 follows the footer');
  assert.equal(byId.get('cancel').label, '취소', 'non-ending controls are unchanged');
});

test('the cell names match the grid footer for the selected cell', () => {
  // The painted footer (describeEndingGrid) and the accessible names
  // (describeControls) read the same catalog reader: selecting a cell
  // shows exactly its accessible name in the footer.
  for (const selected of [0, 1, 2, 17]) {
    const grid = describeEndingGrid({ view: 'endings', endingSelected: selected, endingDetail: null }, endings, reader);
    const controls = describeControls(endingsState(selected), endings, reader);
    const label = controls.find((c) => c.id === `ending-${selected}`).label;
    assert.equal(label, grid.footer.title, `selected cell ${selected} footer equals its name`);
  }
});

test('without a bound source the records keep the legacy raw-id names', () => {
  const controls = describeControls(endingsState());
  const byId = new Map(controls.map((c) => [c.id, c]));
  assert.equal(byId.get('ending-0').label, '엔딩 0번');
  assert.equal(byId.get('ending-17').label, '엔딩 17번');
});

test('an unlocked cell without a catalog reader falls back to the raw id name', () => {
  const controls = describeControls(endingsState(), endings, null);
  const byId = new Map(controls.map((c) => [c.id, c]));
  assert.equal(byId.get('ending-1').label, '엔딩 1번');
});

test('mounted buttons carry the footer names as accessible labels', () => {
  const controller = createNativeTitleMenu({ createdAt: 0, now: () => 60000, endings: [1] });
  controller.skipTitleGate();
  controller.pressKey('ok');
  controller.pressKey('ok');
  controller.pressKey('down');
  controller.pressKey('down');
  controller.pressKey('ok');
  assert.equal(controller.state.view, 'endings');

  const buttons = [];
  const doc = {
    createElement: (tag) => {
      const el = {
        tagName: tag.toUpperCase(), children: [], style: {}, attrs: {}, listeners: {},
        textContent: '',
        setAttribute(k, v) { this.attrs[k] = v; },
        getAttribute(k) { return this.attrs[k]; },
        append(child) { this.children.push(child); },
        addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); },
        removeEventListener() {},
        removeChild(c) { this.children = this.children.filter((x) => x !== c); },
        get firstChild() { return this.children[0] ?? null; },
        replaceChildren(...kids) { this.children = [...kids]; },
        querySelectorAll: () => [],
        querySelector: () => null,
      };
      if (tag === 'button') buttons.push(el);
      return el;
    },
    activeElement: null,
  };
  const container = { append() {}, addEventListener() {} };
  const pack1 = mountNativeTitleMenu(doc, container, controller, { endingCatalogReader: reader });
  pack1.refresh();
  const byControl = new Map(buttons.map((b) => [b.getAttribute('data-control'), b]));
  assert.equal(byControl.get('ending-1').getAttribute('aria-label'), 'TEST-TITLE-1');
  assert.equal(byControl.get('ending-1').textContent, 'TEST-TITLE-1');
  assert.equal(byControl.get('ending-0').getAttribute('aria-label'), '미확인 엔딩');
  assert.equal(byControl.get('ending-0').textContent, '미확인 엔딩');
  pack1.unmount();

  // Packs 2-6 keep the raw id names: the host passes no reader.
  const other = mountNativeTitleMenu(doc, container, controller, {});
  other.refresh();
  const byControl2 = new Map(
    buttons.slice(buttons.length - 19).map((b) => [b.getAttribute('data-control'), b]),
  );
  assert.equal(byControl2.get('ending-1').getAttribute('aria-label'), '엔딩 1번');
  other.unmount();

  assert.equal(getRtcm(10), '미확인 엔딩', 'RTCM10 is the locked footer text');
});
