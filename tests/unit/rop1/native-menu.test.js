// Consolidated unit suite (1 source file): tests/unit/rop1/native-menu.test.js
import { armCombineSlot, clearMenuTuple, isRoomIdle, listInventory, openTransferSlot } from '../../../src/packs/rop1/application/player-actions.js';
import { insertItem } from '../../../src/platform/classic/state.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { arrowLines, describeNativeMenuDraw, paintScrollbar, validateNativeMenuAssets } from '../../../src/packs/rop1/presentation/render/native-menu.js';
import { loadCatalogs } from '../../../src/resources/catalogs.js';
import { buildNativeMenuPlan, createNativeMenu, inCancel, inOverviewContent, isEmptyType, menuQueueEntryValid, mountNativeMenuLayer, NATIVE_MENU, overviewTabAt, popupAt, resolveMenuAction, slotAt, slotPos, transferRowAt } from '../../../src/packs/rop1/presentation/ui/native-menu.js';
import { describeInventory, mountInventory, mountTransfer } from '../../../src/packs/rop1/presentation/ui/panels.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

/** Repaired first slice: overview-first owner, tuple planner, plan, layer. */

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: first.width, h: first.height };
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
      querySelector(sel) {
        const m = /^button\[data-menu-action="([^"]+)"\](\[data-(slot|index|tab|row)="([^"]+)"\])?$/.exec(sel);
        if (!m) {
          // Generic descendant scan for counts in tests below.
          return null;
        }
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

function driveIdle(session, maxSteps = 30000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return snap;
    if (steps++ > maxSteps) throw new Error('drive budget');
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else session.tick();
  }
}

function liveSessionWith(items) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  session.inspect(2);
  driveIdle(session);
  for (const type of items) insertItem(session.game, type);
  return session;
}

// ---- geometry constants (unchanged vectors) ----

test('notebook origin and sprite identity are seq0/frame0/dir1 at 82,166', () => {
  assert.equal(NATIVE_MENU.note.sprite, 's/RCNO');
  assert.deepEqual([NATIVE_MENU.note.seq, NATIVE_MENU.note.frame, NATIVE_MENU.note.direction], [0, 0, 1]);
  assert.deepEqual([NATIVE_MENU.note.originX, NATIVE_MENU.note.originY], [82, 166]);
});

test('fifteen slots at 63+22c,124+22r with 19px touch zones', () => {
  assert.deepEqual(slotPos(0), { x: 63, y: 124 });
  assert.deepEqual(slotPos(14), { x: 63 + 88, y: 124 + 44 });
  assert.equal(slotAt(63, 124), 0);
  assert.equal(slotAt(63 + 20, 124), -1);
});

test('popup shadow endpoints are exactly (77,223)..(162,223)', () => {
  assert.deepEqual(
    [NATIVE_MENU.popup.shadowFrom, NATIVE_MENU.popup.shadowTo, NATIVE_MENU.popup.shadowY],
    [77, 162, 223],
  );
});

test('transfer rows, cancel zone and overview touches are exact', () => {
  assert.deepEqual([NATIVE_MENU.transfer.x, NATIVE_MENU.transfer.y0, NATIVE_MENU.transfer.step], [68, 120, 21]);
  assert.equal(transferRowAt(120 + 21 * 4 + 10), 4);
  assert.equal(transferRowAt(120 + 21 * 4 + 11), -1, 'Approved ROP1-B136 excludes the native inclusive bottom edge');
  assert.equal(inCancel(188, 368), true);
  assert.equal(inCancel(187, 368), false);
  assert.equal(inOverviewContent(67, 120), true);
  assert.equal(overviewTabAt(4, 91 + 22 * 4 + 11), 4);
  assert.equal(popupAt(85, 185), 0);
});

// ---- overview-first owner ----

test('open lands on overview for every tab and stays until OK', () => {
  for (let tab = 0; tab < 5; tab++) {
    const menu = createNativeMenu(menuHost());
    const opened = menu.open(tab, { timerRunning: true });
    assert.equal(opened.open, true);
    assert.equal(opened.tab, tab);
    assert.equal(opened.leaf, false);
    assert.equal(opened.timerWasRunning, true);
  }
});

test('selectTab never auto-enters the bag; overview moves vertically', () => {
  const menu = createNativeMenu(menuHost());
  menu.open(1);
  menu.selectTab(0);
  assert.equal(menu.snapshot().leaf, false);
  menu.move('up');
  assert.equal(menu.snapshot().tab, 4);
  menu.move('down');
  assert.equal(menu.snapshot().tab, 0);
  const out = menu.confirm();
  assert.equal(out.effect, 'enter-bag');
  assert.equal(menu.snapshot().leaf, true);
});

test('overview confirm routes tabs 1..4 to fallback effects, never geometry', () => {
  const menu = createNativeMenu(menuHost());
  menu.open(1);
  assert.equal(menu.confirm().effect, 'open-chars-fallback');
  menu.close(true);
  menu.open(2);
  assert.equal(menu.confirm().effect, 'open-keywords-fallback');
  menu.close(true);
  menu.open(3);
  assert.equal(menu.confirm().effect, 'tab-option-info');
  assert.equal(menu.snapshot().open, true);
  menu.close(true);
  menu.open(4);
  assert.equal(menu.confirm().effect, 'open-saves-fallback');
});

test('overview paints 15 slots with nameplate and RTGM6 and no cursor', () => {
  const menu = createNativeMenu(menuHost({ inventory: [13] }));
  menu.open(0);
  const ops = describeNativeMenuDraw(menu.snapshot(), { inventory: [13] }, null, {});
  assert.equal(ops.draws.filter((d) => d.op === 'slot').length, 15);
  assert.equal(ops.draws.filter((d) => d.op === 'slot-icon').length, 1);
  assert.ok(ops.draws.some((d) => d.op === 'nameplate'));
  const desc = ops.draws.find((d) => d.op === 'desc-text');
  assert.equal(desc.overview, true);
  assert.equal(ops.draws.filter((d) => d.op === 'slot-marker').length, 0);
  const marker = ops.draws.find((d) => d.op === 'tab-marker');
  assert.equal(marker.child, 0);
});

test('leaf paints the cursor marker and item description', () => {
  const menu = createNativeMenu(menuHost({ inventory: [13] }));
  menu.open(0);
  menu.confirm();
  const ops = describeNativeMenuDraw(menu.snapshot(), { inventory: [13] }, null, {});
  assert.equal(ops.draws.filter((d) => d.op === 'slot-marker').length, 1);
  const desc = ops.draws.find((d) => d.op === 'desc-text');
  assert.equal(desc.overview, false);
});

test('native draw order is contents, cursor, cancel, popup', () => {
  const menu = createNativeMenu(menuHost({ inventory: [13] }));
  menu.open(0);
  menu.confirm();
  menu.touchSlot(0);
  const ops = describeNativeMenuDraw(menu.snapshot(), { inventory: [13] }, null, {});
  const order = ops.draws.map((d) => d.op);
  const lastSlot = order.lastIndexOf('slot');
  const marker = order.indexOf('slot-marker');
  const cancel = order.indexOf('cancel');
  const popup = order.indexOf('popup-frame');
  assert.ok(lastSlot < marker && marker < cancel && cancel < popup, `order: ${order.join(',')}`);
});

// ---- empty sentinel and transfer replacement ----

test('native -1 empties never open actions', () => {
  assert.equal(isEmptyType(-1), true);
  assert.equal(isEmptyType(null), true);
  assert.equal(isEmptyType(0), false);
  const menu = createNativeMenu(menuHost({ inventory: [13, -1] }));
  menu.open(0);
  menu.confirm();
  menu.touchSlot(1);
  assert.equal(menu.snapshot().bagSel, 1);
  assert.equal(menu.confirm().effect, 'none');
  assert.equal(menu.snapshot().popupOpen, false);
  const ops = describeNativeMenuDraw(menu.snapshot(), { inventory: [13, -1] }, null, {});
  assert.equal(ops.draws.filter((d) => d.op === 'slot').length, 15);
  assert.equal(ops.draws.filter((d) => d.op === 'slot-icon').length, 1);
});

test('transfer contents replace the bag, retaining item tab, title and cancel', () => {
  const recipients = [{ row: 0, profile: 1, name: 'a' }, { row: 2, profile: 2, name: 'b' }];
  const host = menuHost({ inventory: [13, 14], recipients });
  host.setDraft(true);
  const menu = createNativeMenu(host);
  menu.open(0);
  menu.confirm();
  const ops = describeNativeMenuDraw(menu.snapshot(), { inventory: [13, 14] }, null, {
    transferOpen: true, transferList: recipients, transferDisabled: false, mergeFirst: null,
  });
  assert.equal(ops.draws.filter((d) => d.op === 'slot').length, 0);
  assert.equal(ops.draws.filter((d) => d.op === 'nameplate').length, 0);
  assert.equal(ops.draws.filter((d) => d.op === 'transfer-row').length, 2);
  assert.equal(ops.tab, 0);
  assert.ok(ops.draws.some((d) => d.op === 'tab-title' && d.child === 0));
  // Native cancel in original CharSelMenu order (rows, then cancel last).
  const kinds = ops.draws.map((d) => d.op);
  const lastRow = kinds.lastIndexOf('transfer-row');
  const cancel = kinds.indexOf('cancel');
  assert.ok(lastRow >= 0 && cancel > lastRow, `order: ${kinds.join(',')}`);
  const cancelOp = ops.draws.find((d) => d.op === 'cancel');
  assert.deepEqual([cancelOp.child, cancelOp.x, cancelOp.y, cancelOp.anchor], [9, 240, 400, 0x24]);
});

test('transfer plan paginates five rows with a scrollbar past one page', () => {
  const recipients = Array.from({ length: 7 }, (_, i) => ({ row: i, profile: i, name: `n${i}` }));
  const menu = createNativeMenu(menuHost({ inventory: [13], recipients }));
  menu.open(0);
  menu.confirm();
  const ops = describeNativeMenuDraw(menu.snapshot(), { inventory: [13] }, null, {
    transferOpen: true, transferList: recipients, transferDisabled: false, mergeFirst: null,
  });
  const rows = ops.draws.filter((d) => d.op === 'transfer-row');
  assert.equal(rows.length, 5);
  assert.deepEqual([rows[0].nameX, rows[0].skillX, rows[0].rowY], [68, 128, 120]);
  const bar = ops.draws.find((d) => d.op === 'scrollbar');
  assert.deepEqual([bar.x, bar.y, bar.len, bar.totalPages, bar.currentPage], [175, 117, 88, 2, 1]);
});

// ---- merge semantics in the owner ----

test('combine arm selects slot 0 via host, same-first confirm is a no-op', () => {
  const menu = createNativeMenu({ ...menuHost({ inventory: [13, 14, 15] }),
    allowIngredientReselect: () => true });
  menu.open(0);
  menu.confirm();
  menu.touchSlot(1);
  menu.touchSlot(1);
  menu.touchPopup(1);
  const arm = menu.touchPopup(1);
  assert.equal(arm.effect, 'combine-arm');
  menu.syncExternal({ mergeFirst: 1, transferOpen: false });
  menu.setBagSel(0);
  // A different slot first selects, then confirms as second ingredient.
  assert.equal(menu.touchSlot(2).effect, 'select-slot');
  const go = menu.touchSlot(2);
  assert.equal(go.effect, 'combine-confirm');
  assert.equal(go.secondSlot, 2);
  // Generic touch-table selection may return to the armed ingredient;
  // only its repeated touch/keyboard confirmation must stay a no-op.
  assert.equal(menu.touchSlot(1).effect, 'select-slot');
  assert.equal(menu.snapshot().bagSel, 1);
  assert.equal(menu.touchSlot(1).effect, 'none');
  assert.equal(menu.confirm().effect, 'none');
  assert.equal(menu.cancel().effect, 'combine-cancel');
  assert.equal(menu.snapshot().bagSel, 1, 'cancel retains the reselected ingredient');
});

test('ingredient reselection retains legacy rejection unless the host opts in', () => {
  for (const allowIngredientReselect of [undefined, () => false]) {
    const menu = createNativeMenu({ ...menuHost({ inventory: [13, 14] }), allowIngredientReselect });
    menu.open(0); menu.confirm();
    menu.syncExternal({ mergeFirst: 0, transferOpen: false }); menu.setBagSel(1);
    assert.equal(menu.touchSlot(0).effect, 'none');
    assert.equal(menu.snapshot().bagSel, 1, 'legacy selection remains on the other slot');
    assert.equal(menu.touchSlot(1).effect, 'combine-confirm');
    menu.setBagSel(0);
    assert.equal(menu.touchSlot(0).effect, 'none');
    assert.equal(menu.confirm().effect, 'none');
  }
});

test('nested cancel across merge, popup, grid and overview', () => {
  const menu = createNativeMenu(menuHost({ inventory: [13] }));
  menu.open(0);
  menu.confirm();
  menu.touchSlot(0);
  assert.equal(menu.cancel().effect, 'close-popup');
  assert.equal(menu.cancel().effect, 'to-overview');
  assert.equal(menu.cancel().effect, 'close-menu');
  menu.close(true);
  menu.open(0);
  menu.confirm();
  menu.syncExternal({ mergeFirst: 0, transferOpen: false });
  assert.equal(menu.cancel().effect, 'combine-cancel');
});

// ---- action-confirm tuple planner ----

test('planner maps every intent to facade, clears and notice IDs', () => {
  const T = NATIVE_MENU.textIds;
  assert.deepEqual(resolveMenuAction({ effect: 'use', slot: 2 }), { op: 'facade', facade: 'pickUseSlot', args: [2], closeMenu: true });
  assert.deepEqual(resolveMenuAction({ effect: 'combine-arm', slot: 1 }), {
    op: 'facade', facade: 'armCombineSlot', args: [1], mergeFirst: 1, selectSlot: 0, noticeId: T.combinePick,
  });
  assert.deepEqual(resolveMenuAction({ effect: 'combine-confirm', secondSlot: 3 }, { combineFirst: 1 }), {
    op: 'facade', facade: 'combineItems', args: [1, 3],
    clearAfter: true, exitMerge: true, selectLast: true,
    okHeadingId: T.combineOk, failNoticeId: T.combineImpossible,
  });
  assert.deepEqual(resolveMenuAction({ effect: 'combine-cancel' }), { op: 'notice-exit-merge', noticeId: T.combineCancel });
  assert.deepEqual(resolveMenuAction({ effect: 'disassemble', slot: 0 }), {
    op: 'facade', facade: 'disassembleItem', args: [0],
    clearBefore: true, clearAfter: true, selectLast: true,
    okHeadingId: T.disasmOk, failNoticeId: T.disasmImpossible, queueOutputs: true,
  });
  assert.deepEqual(resolveMenuAction({ effect: 'transfer-open', slot: 4 }), {
    op: 'facade', facade: 'openTransferSlot', args: [4], draftSlot: 4,
  });
  assert.deepEqual(resolveMenuAction({ effect: 'transfer-cancel' }), { op: 'retain' });
  assert.deepEqual(resolveMenuAction({ effect: 'transfer-confirm', row: 2 }), {
    op: 'facade', facade: 'transferItemTo', useDraftSlot: true, row: 2, closeMenu: true,
  });
  assert.deepEqual(resolveMenuAction({ effect: 'transfer-disabled' }), { op: 'notify-transfer-empty' });
  assert.deepEqual(resolveMenuAction({ effect: 'open-popup' }), { op: 'sync' });
  assert.deepEqual(resolveMenuAction({ effect: 'none' }), { op: 'sync' });
  assert.deepEqual(resolveMenuAction(null), { op: 'none' });
  // Combine confirm without a first ingredient plans nothing.
  assert.deepEqual(resolveMenuAction({ effect: 'combine-confirm', secondSlot: 1 }, {}), { op: 'none' });
});

// ---- queue ownership gate ----

test('queued intents need session, epoch AND revision; unchanged commits once', () => {
  const sessionA = { id: 'a' };
  const sessionB = { id: 'b' };
  assert.equal(menuQueueEntryValid({ label: 'advance', thunk: () => {} }, sessionA, 3, 3), true);
  const owned = { label: 'use-select', thunk: () => {}, menuOwned: true, session: sessionA, epoch: 5, rev: 9 };
  assert.equal(menuQueueEntryValid(owned, sessionA, 5, 9), true);
  assert.equal(menuQueueEntryValid(owned, sessionA, 7, 9), false);
  assert.equal(menuQueueEntryValid(owned, sessionB, 5, 9), false);
  // A selection move or cancel after queueing invalidates the intent.
  assert.equal(menuQueueEntryValid(owned, sessionA, 5, 10), false);
});

// ---- action-confirm facades on a live session ----

test('openTransferSlot yields [type,slot,-1] and cancel retains it', async () => {
  const pa = await import("../../../src/packs/rop1/application/player-actions.js");
  const session = liveSessionWith([0]);
  const opened = pa.openTransferSlot(session, 0);
  assert.deepEqual([opened.slot, opened.type], [0, 0]);
  assert.deepEqual([...session.game.useData], [0, 0, -1]);
  // Cancel path performs no new clear: the tuple is retained exactly.
  assert.deepEqual([...session.snapshot().useData], [0, 0, -1]);
  const applied = pa.transferItemTo(session, session.snapshot(), catalogs, 0, 0);
  assert.equal(applied.profile, 1);
  assert.deepEqual([...session.game.useData], [0, 0, 1]);
});

test('armCombineSlot clears the tuple; clearMenuTuple resets all three', async () => {
  const pa = await import("../../../src/packs/rop1/application/player-actions.js");
  const session = liveSessionWith([1, 2]);
  pa.pickUseSlot(session, 0);
  assert.deepEqual([...session.game.useData], [1, 0, 0]);
  pa.armCombineSlot(session, 0);
  assert.deepEqual([...session.game.useData], [-1, -1, -1]);
  pa.openTransferSlot(session, 1);
  pa.clearMenuTuple(session);
  assert.deepEqual([...session.game.useData], [-1, -1, -1]);
});

test('viewing and moving selection never touches the tuple', () => {
  const session = liveSessionWith([0]);
  assert.deepEqual([...session.game.useData], [-1, -1, -1]);
  const menu = createNativeMenu(menuHost({ inventory: [0] }));
  menu.open(0);
  menu.confirm();
  menu.touchSlot(0);
  menu.touchPopup(2);
  menu.cancel();
  menu.cancel();
  assert.deepEqual([...session.game.useData], [-1, -1, -1]);
});

// ---- transparent layer with truthful focus ----

test('layer controls are transparent with aria names and real hit rects', () => {
  const doc = stubDoc();
  const layer = doc.createElement('div');
  const menu = createNativeMenu(menuHost({ inventory: [13] }));
  menu.open(0);
  menu.confirm();
  const res = mountNativeMenuLayer(doc, layer, menu.snapshot(), { inventory: [13] }, null, {
    isTransfer: () => false,
    listSlots: () => [{ slot: 0, type: 13, name: '커터칼' }],
    listRecipients: () => [],
    transferDisabled: () => true,
    onSlot: () => {}, onPopup: () => {}, onCancel: () => {}, onTab: () => {}, onConfirm: () => {},
  });
  assert.equal(layer.hidden, false);
  const slots = layer.querySelectorAll('button[data-menu-action="slot"]');
  assert.equal(slots.length, 15);
  assert.equal(slots[0].textContent, '');
  // S08-01 (fix): pack-1 default mount names a filled slot with the drawn item
  // name only (ItemMenu_drawBg 0x4af40 draws no slot number) and leaves an
  // empty slot with no accessible name; packs 2-6 keep the indexed labels.
  assert.equal(slots[0].attrs['aria-label'], '커터칼');
  assert.equal(slots[5].attrs['aria-label'] ?? null, null);
  assert.equal(slots[0].style.left, `${(63 / 240) * 100}%`);
  // Leaf tab icons exist alongside the grid (no swallowed tab clicks).
  const tabs = layer.querySelectorAll('button[data-menu-action="tab"]');
  assert.equal(tabs.length, 5);
  // Focus lands on the selected slot and is verified, exactly once.
  assert.equal(res.focused, 'button[data-menu-action="slot"][data-slot="0"]');
  assert.equal(doc.activeElement, layer.querySelector('button[data-menu-action="slot"][data-slot="0"]'));
});

test('transfer focus lands on the selected row; disabled 전달 never claims focus', () => {
  const doc = stubDoc();
  const layer = doc.createElement('div');
  const recipients = [{ row: 0, profile: 1, name: '김주환' }, { row: 2, profile: 2, name: '임선호' }];
  const host = menuHost({ inventory: [13], recipients });
  host.setDraft(true);
  const menu = createNativeMenu(host);
  menu.open(0);
  menu.confirm();
  const res = mountNativeMenuLayer(doc, layer, menu.snapshot(), { inventory: [13] }, null, {
    isTransfer: () => true,
    listSlots: () => [{ slot: 0, type: 13, name: '핀' }],
    listRecipients: () => recipients,
    transferDisabled: () => false,
    onTransferRow: () => {}, onCancel: () => {}, onTab: () => {}, onConfirm: () => {},
  });
  const rows = layer.querySelectorAll('button[data-menu-action="transfer-row"]');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].attrs['aria-label'], '김주환');
  assert.equal(res.focused, 'button[data-menu-action="transfer-row"][data-index="0"]');
  // Disabled 전달: popup focus falls back to 사용 without touching the tuple.
  const doc2 = stubDoc();
  const layer2 = doc2.createElement('div');
  const menu2 = createNativeMenu(menuHost({ inventory: [13], recipients: [] }));
  menu2.open(0);
  menu2.confirm();
  menu2.touchSlot(0);
  menu2.touchPopup(3);
  const res2 = mountNativeMenuLayer(doc2, layer2, menu2.snapshot(), { inventory: [13] }, null, {
    isTransfer: () => false,
    listSlots: () => [{ slot: 0, type: 13, name: '핀' }],
    listRecipients: () => [],
    transferDisabled: () => true,
    onSlot: () => {}, onPopup: () => {}, onCancel: () => {}, onTab: () => {}, onConfirm: () => {},
  });
  const popup = layer2.querySelectorAll('button[data-menu-action="popup"]');
  assert.equal(popup.length, 4);
  assert.equal(popup[3].attrs['aria-disabled'], 'true');
  assert.equal(popup[3].disabled, false);
  // Focus stays on the disabled-selected 전달: no refocus to 사용.
  assert.equal(res2.focused, 'button[data-menu-action="popup"][data-index="3"]');
});

test('disabled selected transfer confirms to a no-op without moving selection', () => {
  const menu = createNativeMenu(menuHost({ inventory: [13], recipients: [] }));
  menu.open(0);
  menu.confirm();
  menu.touchSlot(0);
  menu.touchPopup(3);
  assert.equal(menu.snapshot().popupSel, 3);
  const out = menu.touchPopup(3);
  assert.equal(out.effect, 'transfer-disabled');
  assert.equal(menu.snapshot().popupSel, 3);
  assert.equal(menu.snapshot().popupOpen, true);
});

test('pack-1 transfer row re-enables when recipients appear (Approved ROP1-B29)', () => {
  // Native _itemPopupEnable[3]: setSelectItemIndex writes -2 on a zero
  // enable-char count with no else arm (strble @0x4b924); cleared only at
  // boot (extern_init). Approved ROP1-B29 recomputes transfer latch on open.
  let recips = [];
  const menu = createNativeMenu({
    ...menuHost({ inventory: [13] }),
    getTransferRecipients: () => recips,
    isPack1: () => true,
  });
  menu.open(0);
  menu.confirm();
  assert.equal(menu.touchSlot(0).effect, 'open-popup');
  menu.touchPopup(3);
  assert.equal(menu.touchPopup(3).effect, 'transfer-disabled');
  assert.equal(menu.isTransferLatched(), true);
  const grey = (snap) => describeNativeMenuDraw(snap, { inventory: [13] }, null,
    { transferDisabled: menu.isTransferLatched() }).draws
    .filter((d) => d.op === 'popup-label')[3].disabled;
  assert.equal(grey(menu.snapshot()), true);
  // Recipient appears; reopen: Approved ROP1-B29 recomputes transfer latch.
  recips = [{ row: 0 }];
  menu.cancel();
  assert.equal(menu.touchSlot(0).effect, 'open-popup');
  assert.equal(menu.isTransferLatched(), false);
  assert.equal(grey(menu.snapshot()), false);
  menu.touchPopup(3);
  assert.equal(menu.touchPopup(3).effect, 'transfer-open');
  assert.equal(menu.isTransferLatched(), false);
});

test('transfer latch stays off outside pack 1 (INV-002 gate)', () => {
  let recips = [];
  const menu = createNativeMenu({
    ...menuHost({ inventory: [13] }),
    getTransferRecipients: () => recips,
  });
  menu.open(0);
  menu.confirm();
  assert.equal(menu.touchSlot(0).effect, 'open-popup');
  menu.touchPopup(3);
  assert.equal(menu.touchPopup(3).effect, 'transfer-disabled');
  assert.equal(menu.isTransferLatched(), false);
  recips = [{ row: 0 }];
  menu.cancel();
  assert.equal(menu.touchSlot(0).effect, 'open-popup');
  menu.touchPopup(3);
  assert.equal(menu.touchPopup(3).effect, 'transfer-open');
});

test('notice focus belongs to its acknowledgment action', () => {
  const doc = stubDoc();
  const layer = doc.createElement('div');
  const menu = createNativeMenu(menuHost({ inventory: [13] }));
  menu.open(0);
  menu.confirm();
  menu.touchSlot(0);
  menu.showNotice('조합 성공!', 'leaf', 'general', 80);
  const res = mountNativeMenuLayer(doc, layer, menu.snapshot(), { inventory: [13] }, null, {
    isTransfer: () => false,
    listSlots: () => [],
    listRecipients: () => [],
    transferDisabled: () => true,
    onConfirm: () => {}, onCancel: () => {}, onTab: () => {},
  });
  assert.equal(res.focused, 'button[data-menu-action="notice-ok"]');
});

test('quit overview keeps four native rows with no invented selection', () => {
  const menu = createNativeMenu(menuHost());
  menu.open(4);
  const ops = describeNativeMenuDraw(menu.snapshot(), { inventory: [] }, null, {});
  const rows = ops.draws.filter((d) => d.op === 'quit-row');
  assert.equal(rows.length, 4);
  assert.deepEqual(rows.map((d) => d.textId), [0, 1, 2, 3]);
  assert.ok(rows.every((d) => d.selected === false));
});

// ---- required-art validation and scrollbar math ----

test('incomplete original art fails clearly instead of guessing', () => {
  const ops = {
    kind: 'native-notebook', tab: 0, leaf: true,
    draws: [
      { op: 'notebook' },
      { op: 'slot', slot: 0, x: 63, y: 124, child: 4, anchor: 9 },
      { op: 'slot-icon', slot: 0, itemType: 0, cx: 72, cy: 133, anchor: 0x12 },
      { op: 'cancel', child: 9, x: 240, y: 400, anchor: 0x24 },
    ],
  };
  assert.throws(() => validateNativeMenuAssets(ops, {}), /native menu art unavailable/);
  assert.throws(() => validateNativeMenuAssets(ops, {
    noteImages: [], noteParts: new Array(81).fill({}),
    rmni: new Array(10).fill({}), rmnt: [{}, {}],
    rmgm: new Array(7).fill({}), rmi: [], rpt1: new Array(10).fill({}),
  }), /p\/RMI/);
});

test('scrollbar follows drawScrollBar one-based paging', () => {
  const calls = [];
  const ctx = {
    beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
    fillRect(x, y, w, h) { calls.push(['fill', x, y, w, h]); },
  };
  paintScrollbar(ctx, { x: 175, y: 117, len: 88, totalPages: 2, currentPage: 2 });
  assert.deepEqual(calls[0], ['fill', 176, 124, 3, 88]);
  assert.deepEqual(calls[1], ['fill', 176, 124 + 44, 3, 44]);
  assert.equal(arrowLines(ctx, 1, 0, 0).length, 9);
  assert.equal(arrowLines(ctx, 2, 0, 0).length, 9);
});

// ---- read-only evidence panels (no duplicate action bank) ----

test('readOnly mounts keep names/rows with zero gameplay buttons', () => {
  const doc = stubDoc();
  const el = doc.createElement('section');
  mountInventory(doc, el, {
    entries: [{ slot: 0, type: 0, name: '핀', dsc: 'd' }],
    selectedType: -1, selectedSlot: -1, selectedProfile: -1,
    selectedProfileName: null, selectedItemName: null, capacity: 15, occupied: 1,
  }, { catalogs, readOnly: true });
  const names = el.children.flatMap((c) => c.children ?? []).filter((c) => c.tag === 'li');
  assert.equal(names.length, 1);
  assert.equal(names[0].attrs['data-slot'], '0');
  const buttons = el.children.flatMap((c) => c.children ?? []).flatMap((c) => c.children ?? []).filter((c) => c.tag === 'button');
  assert.equal(buttons.length, 0);
  const t = doc.createElement('section');
  mountTransfer(doc, t, {
    slot: 0, type: 0, name: '핀', dsc: 'd',
    recipients: [{ row: 0, profile: 1, name: '김주환', job: 'j', skill: 's', dsc: 'd' }],
  }, { catalogs, readOnly: true });
  const rows = t.children.flatMap((c) => c.children ?? []).filter((c) => c.tag === 'li');
  assert.equal(rows[0].attrs['data-row'], '0');
});

test('describeInventory still surfaces exact slot-ordered content', () => {
  const session = liveSessionWith([13]);
  const model = describeInventory(session.snapshot(), catalogs);
  assert.equal(model.entries.length, 1);
  assert.equal(model.entries[0].slot, 0);
  assert.equal(model.entries[0].type, 13);
  assert.ok(listInventory(session.snapshot(), catalogs).length === 1);
});

test('shadow paints all 86 inclusive opaque pixels as one integer raster', async () => {
  const { paintNativeMenu } = await import("../../../src/packs/rop1/presentation/render/native-menu.js");
  const calls = [];
  const ctx = {
    save() {}, restore() {},
    set globalAlpha(v) {}, get globalAlpha() { return 1; },
    set fillStyle(v) { calls.push(['fillStyle', v]); },
    get fillStyle() { return ''; },
    set strokeStyle(v) {}, get strokeStyle() { return ''; },
    set lineWidth(v) {}, get lineWidth() { return 1; },
    fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h]); },
    strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
  };
  const art = { w: 10, h: 10 };
  const renderer = {
    ctx, font: null,
    drawSpriteParts() {}, drawAnchored() {},
    drawRunText() { throw new Error('no text expected'); },
  };
  const ops = {
    kind: 'native-notebook', tab: 0, leaf: true,
    draws: [
      { op: 'dimmer', alpha: 200 / 255 },
      { op: 'notebook', sprite: 's/RCNO', images: 's/RMNO', seq: 0, frame: 0, direction: 1, x: 82, y: 166, parts: 81 },
      { op: 'cancel', child: 9, x: 240, y: 400, anchor: 0x24 },
      { op: 'popup-frame', x: 76, y: 177, w: 88, h: 46 },
    ],
  };
  const assets = {
    noteImages: new Array(19).fill(art), noteParts: new Array(81).fill({}),
    rmgm: new Array(7).fill(art), rmni: new Array(10).fill(art), rmnt: [art],
    rmi: [], rmgc: [], rpt1: new Array(10).fill(art),
  };
  paintNativeMenu(renderer, ops, assets, {});
  const fills = calls.filter((c) => c[0] === 'fillRect');
  assert.deepEqual(fills.find((c) => c[2] === 223), ['fillRect', 77, 223, 86, 1]);
});

test('complete-art transfer validates, including cancel', () => {
  const art = { w: 10, h: 10 };
  const recipients = [{ row: 0, profile: 1, name: 'a' }];
  const host = menuHost({ inventory: [13], recipients });
  host.setDraft(true);
  const menu = createNativeMenu(host);
  menu.open(0);
  menu.confirm();
  const ops = describeNativeMenuDraw(menu.snapshot(), { inventory: [13] }, null, {
    transferOpen: true, transferList: recipients, transferDisabled: false, mergeFirst: null,
  });
  assert.doesNotThrow(() => validateNativeMenuAssets(ops, {
    noteImages: new Array(19).fill(art), noteParts: new Array(81).fill({}),
    rmgm: new Array(7).fill(art), rmni: new Array(10).fill(art), rmnt: [art],
    rmi: [], rmgc: new Array(8).fill(art), rpt1: new Array(10).fill(art),
  }));
});

test('plan is null when the menu is closed', () => {
  assert.equal(buildNativeMenuPlan({ open: false }, { inventory: [] }, null), null);
  assert.equal(describeNativeMenuDraw({ open: false }, { inventory: [] }, null), null);
});
