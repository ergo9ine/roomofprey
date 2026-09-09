/** R52/R53/R54/R55: notebook bag lifecycle, transfer chooser, popup tab lock.
 *
 * - R52: overview preview (ItemMenu_drawBg(0)) paints the RMGM[6]
 *   nameplate empty; drawItemNameBox 0x4ae60 returns after the plate when
 *   the flag is 0 (0x4aea0..0x4aeac). The name paints in the leaf only.
 * - R53: overview confirm into tab 0 re-initializes the bag
 *   (GMenuFrame_select 0x3b0dc -> ItemMenu_OnMsgOpen(1) -> ItemMenu_init
 *   0x4b2e4: selection 0, substate 0, popup reset); transfer rows paint
 *   only inside the leaf (GMenuFrame_OnMsgGameMenu 0x3b2b8 discards the
 *   CharSelMenu owner on a tab-icon switch).
 * - R54: transfer chooser pages through the scrollbar halves
 *   (CharMenu_checkTouchPoint 0x2f66c..0x2f67c ->
 *   MainFrame_checkScrollBar(175, y, 88) 0x4de3c, unconditional), one
 *   selection step per half.
 * - R55: with the action popup open (substate 1) tab icons are inert
 *   (ItemMenu_checkTouchPoint 0x4ab74 -> ItemPopupList_checkTouchPoint
 *   0x4b93c only).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NATIVE_MENU,
  createNativeMenu,
  mountNativeMenuLayer,
} from '../src/ui/native-menu.js';
import { scrollBarHalfRects } from '../src/ui/native-secondary-menu.js';
import { describeNativeMenuDraw, paintNativeMenu } from '../src/render/native-menu.js';

function menuHost({ inventory = [], recipients = [], transferOpen = false } = {}) {
  let draft = transferOpen;
  return {
    getSnapshot: () => ({ inventory }),
    getCatalogs: () => null,
    getTransferRecipients: () => recipients,
    transferDraft: () => (draft ? { slot: 0 } : null),
    setDraft: (v) => { draft = v; },
  };
}

function stubDoc() {
  const makeEl = (tag) => {
    const el = {
      tag,
      children: [],
      attrs: {},
      listeners: {},
      style: {},
      textContent: '',
      hidden: false,
      disabled: false,
      append(child) { this.children.push(child); return child; },
      removeChild(child) { this.children = this.children.filter((c) => c !== child); return child; },
      setAttribute(key, value) { this.attrs[key] = String(value); },
      removeAttribute(key) { delete this.attrs[key]; },
      addEventListener(kind, fn) { this.listeners[kind] = fn; },
      click() { this.listeners.click?.({ stopPropagation() {} }); },
      querySelector(sel) {
        const m = /^button\[data-menu-action="([^"]+)"\](\[data-(slot|index|tab|row)="([^"]+)"\])?$/.exec(sel);
        if (!m) return null;
        const action = m[1];
        const key = m[3] ? `data-${m[3]}` : null;
        const val = m[4] ?? null;
        return el.children.find((c) => c.tag === 'button'
          && c.attrs['data-menu-action'] === action
          && (key === null || c.attrs[key] === val)) ?? null;
      },
      querySelectorAll(sel) {
        const action = /^button\[data-menu-action="([^"]+)"\]$/.exec(sel)?.[1];
        if (!action) return [];
        return el.children.filter((c) => c.tag === 'button' && c.attrs['data-menu-action'] === action);
      },
    };
    Object.defineProperty(el, 'firstChild', { get() { return this.children[0] ?? null; } });
    return el;
  };
  const doc = {
    activeElement: null,
    createElement: (tag) => {
      const el = makeEl(tag);
      el.focus = () => { doc.activeElement = el; };
      return el;
    },
    createTextNode: (text) => ({ text }),
  };
  return doc;
}

function paintAssets(extra = {}) {
  const art = { w: 10, h: 10 };
  return {
    noteImages: new Array(19).fill(art), noteParts: new Array(81).fill({}),
    rmni: new Array(10).fill(art), rmnt: [art, art, art, art, art, art],
    rmgm: new Array(7).fill(art), rmi: new Array(20).fill(art),
    rmgc: new Array(8).fill(art), rpt1: new Array(10).fill(art),
    ...extra,
  };
}

function paintHarness() {
  const texts = [];
  const ctx = {
    save() {}, restore() {},
    set globalAlpha(v) {}, get globalAlpha() { return 1; },
    set fillStyle(v) {}, get fillStyle() { return ''; },
    set strokeStyle(v) {}, get strokeStyle() { return ''; },
    set lineWidth(v) {}, get lineWidth() { return 1; },
    fillRect() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
  };
  const renderer = {
    ctx, font: null,
    drawSpriteParts() {}, drawAnchored() {},
    drawRunText(text, x, y, color, align) { texts.push({ text, x, y, color, align }); },
  };
  return { renderer, texts };
}

// ---- R52 ----

test('overview preview carries the name op flagged preview; leaf does not', () => {
  const menu = createNativeMenu(menuHost({ inventory: [13] }));
  menu.open(0);
  const preview = describeNativeMenuDraw(menu.snapshot(), { inventory: [13] }, null, {});
  const nameOp = preview.draws.find((d) => d.op === 'name');
  assert.equal(nameOp.preview, true);
  menu.confirm();
  const leaf = describeNativeMenuDraw(menu.snapshot(), { inventory: [13] }, null, {});
  assert.equal(leaf.draws.find((d) => d.op === 'name').preview, false);
});

test('overview paint leaves the nameplate empty; leaf paints the name', () => {
  const menu = createNativeMenu(menuHost({ inventory: [13] }));
  menu.open(0);
  const texts = { itemName: () => 'ITEM-NAME' };
  const before = paintHarness();
  paintNativeMenu(before.renderer, describeNativeMenuDraw(menu.snapshot(), { inventory: [13] }, null, {}), paintAssets(), texts);
  assert.ok(!before.texts.some((t) => t.text === 'ITEM-NAME'), 'overview must not paint the item name');
  menu.confirm();
  const after = paintHarness();
  paintNativeMenu(after.renderer, describeNativeMenuDraw(menu.snapshot(), { inventory: [13] }, null, {}), paintAssets(), texts);
  assert.deepEqual(after.texts.filter((t) => t.text === 'ITEM-NAME').map((t) => [t.x, t.y]), [[117, 214]]);
});

// ---- R53 ----

test('overview confirm into tab 0 resets cursor and popup (ItemMenu_init)', () => {
  const menu = createNativeMenu(menuHost({ inventory: [13, 14] }));
  menu.open(0);
  menu.confirm();
  assert.equal(menu.touchSlot(4).effect, 'select-slot');
  assert.equal(menu.snapshot().bagSel, 4);
  assert.equal(menu.cancel().effect, 'to-overview');
  const re = menu.confirm();
  assert.equal(re.effect, 'enter-bag');
  assert.equal(menu.snapshot().bagSel, 0);
  assert.equal(menu.snapshot().popupOpen, false);
  assert.equal(menu.snapshot().popupSel, 0);
});

test('re-entering the bag drops an open action popup', () => {
  const menu = createNativeMenu(menuHost({ inventory: [13] }));
  menu.open(0);
  menu.confirm();
  menu.touchSlot(0); // already selected -> opens the popup
  assert.equal(menu.snapshot().popupOpen, true);
  menu.cancel(); // close-popup
  menu.cancel(); // to-overview
  menu.confirm();
  assert.equal(menu.snapshot().popupOpen, false);
  assert.equal(menu.snapshot().popupSel, 0);
});

test('transfer rows paint only inside the leaf', () => {
  const recipients = [{ row: 0, profile: 1, name: 'a' }];
  const menu = createNativeMenu(menuHost({ inventory: [13], recipients }));
  menu.open(0);
  const overview = describeNativeMenuDraw(menu.snapshot(), { inventory: [13] }, null, {
    transferOpen: true, transferList: recipients, transferDisabled: false, mergeFirst: null,
  });
  assert.equal(overview.draws.filter((d) => d.op === 'transfer-row').length, 0);
  menu.confirm();
  const leaf = describeNativeMenuDraw(menu.snapshot(), { inventory: [13] }, null, {
    transferOpen: true, transferList: recipients, transferDisabled: false, mergeFirst: null,
  });
  assert.equal(leaf.draws.filter((d) => d.op === 'transfer-row').length, 1);
});

test('leaf tab-icon switch clears the popup and reports switch-tab', () => {
  const menu = createNativeMenu(menuHost({ inventory: [13] }));
  menu.open(0);
  menu.confirm();
  menu.touchSlot(0);
  assert.equal(menu.snapshot().popupOpen, true);
  menu.cancel();
  const out = menu.touchTab(1);
  assert.equal(out.effect, 'switch-tab');
  assert.equal(menu.snapshot().popupOpen, false);
  assert.equal(menu.snapshot().leaf, false);
});

// ---- R54 ----

test('scrollbar halves are the native 175,117,88 column split in two', () => {
  const halves = scrollBarHalfRects(175, 117, 88, 117);
  assert.deepEqual({ ...halves.up }, { x: 165, y: 107, w: 35, h: 54 });
  // Approved ROP1-B210 (S05-T03): the Pack-1 lower half also covers the drawn
  // down arrow (drawScrollBar 0x3aab8 -> drawArrow 0x3aa30, rows 216..222).
  assert.deepEqual({ ...halves.down }, { x: 165, y: 161, w: 35, h: 62 });
  // Packs 2-6 keep the native half.
  assert.deepEqual({ ...scrollBarHalfRects(175, 117, 88).down }, { x: 165, y: 161, w: 35, h: 54 });
  assert.deepEqual([NATIVE_MENU.transfer.scrollX, NATIVE_MENU.transfer.scrollY, NATIVE_MENU.transfer.scrollLen], [175, 117, 88]);
});

test('owner move pages the transfer selection one step with wrap', () => {
  const recipients = Array.from({ length: 7 }, (_, i) => ({ row: i, profile: i, name: `n${i}` }));
  const host = menuHost({ inventory: [13], recipients });
  host.setDraft(true);
  const menu = createNativeMenu(host);
  menu.open(0);
  menu.confirm();
  menu.move('down');
  assert.deepEqual([menu.snapshot().transferPage, menu.snapshot().transferSel], [0, 1]);
  menu.move('up');
  menu.move('up');
  assert.deepEqual([menu.snapshot().transferPage, menu.snapshot().transferSel], [1, 1]);
});

test('transfer mount adds scrollbar halves paging one wrapped step', () => {
  const doc = stubDoc();
  const layer = doc.createElement('div');
  const recipients = Array.from({ length: 7 }, (_, i) => ({ row: i, profile: i, name: `n${i}` }));
  const host = menuHost({ inventory: [13], recipients });
  host.setDraft(true);
  const menu = createNativeMenu(host);
  menu.open(0);
  menu.confirm();
  const fired = [];
  mountNativeMenuLayer(doc, layer, menu.snapshot(), { inventory: [13] }, null, {
    isTransfer: () => true,
    listSlots: () => [],
    listRecipients: () => recipients,
    transferDisabled: () => false,
    onTransferRow: (abs) => fired.push(abs),
    onCancel: () => {}, onTab: () => {}, onConfirm: () => {},
  });
  const up = layer.querySelectorAll('button[data-menu-action="transfer-scroll-up"]');
  const down = layer.querySelectorAll('button[data-menu-action="transfer-scroll-down"]');
  assert.equal(up.length, 1);
  assert.equal(down.length, 1);
  down[0].click();
  up[0].click();
  assert.deepEqual(fired, [1, 6]);
});

// ---- R55 ----

test('leaf tab-icon touch is inert while the action popup is open', () => {
  const menu = createNativeMenu(menuHost({ inventory: [13] }));
  menu.open(0);
  menu.confirm();
  menu.touchSlot(0);
  assert.equal(menu.snapshot().popupOpen, true);
  const out = menu.touchTab(2);
  assert.equal(out.effect, 'none');
  assert.equal(menu.snapshot().tab, 0);
  assert.equal(menu.snapshot().popupOpen, true);
});

test('leaf layer omits tab buttons while the popup is open', () => {
  const doc = stubDoc();
  const layer = doc.createElement('div');
  const menu = createNativeMenu(menuHost({ inventory: [13] }));
  menu.open(0);
  menu.confirm();
  menu.touchSlot(0);
  assert.equal(menu.snapshot().popupOpen, true);
  const handlers = {
    isTransfer: () => false,
    listSlots: () => [{ slot: 0, type: 13, name: '핀' }],
    listRecipients: () => [],
    transferDisabled: () => false,
    onSlot: () => {}, onPopup: () => {}, onCancel: () => {}, onTab: () => {}, onConfirm: () => {},
  };
  mountNativeMenuLayer(doc, layer, menu.snapshot(), { inventory: [13] }, null, handlers);
  assert.equal(layer.querySelectorAll('button[data-menu-action="tab"]').length, 0);
  assert.equal(layer.querySelectorAll('button[data-menu-action="popup"]').length, 4);
  assert.ok(layer.querySelectorAll('button[data-menu-action="slot"]').every((b) => b.disabled === true));
  // Popup closed: the five leaf tab buttons return.
  menu.cancel();
  const doc2 = stubDoc();
  const layer2 = doc2.createElement('div');
  mountNativeMenuLayer(doc2, layer2, menu.snapshot(), { inventory: [13] }, null, handlers);
  assert.equal(layer2.querySelectorAll('button[data-menu-action="tab"]').length, 5);
});
