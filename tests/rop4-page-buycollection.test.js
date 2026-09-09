/** BuyCollection page expectations reread from the shipped ARM guest:
 * Init 0x4dd24, SlotListInit 0x4d230, SlotState 0x4caf4, DrawSlotText 0x4c634,
 * SelectSlot 0x4c3f4, PurchaseRequest 0x4c2f4, SetPopupState 0x4b7c4,
 * SelectPop 0x4cfa4, EpisodePatchResult 0x4bec4, ClosePage 0x4d6c4.
 * Fixtures use the real frontend, device, Network facade and local reply service.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { createFrontEnd } from '../src/ui/rop4/frontend.js';
import { BuyCollection } from '../src/ui/rop4/frames/buycollection.js';
import { createRoP4Device } from '../src/ui/rop4/device.js';
import { createCollectServices } from '../src/ui/rop4/collect-device.js';
import { createRoP4OfflineService } from '../src/ui/rop4/offline-service.js';
import { Menu } from '../src/ui/rop4/menu.js';
import { BigPopup } from '../src/ui/rop4/bigpopup.js';
import { mirrorEntries } from '../src/ui/rop4/frontmount.js';
import { loadRoP4Cash, loadRoP4CashHave, saveRoP4Cash } from '../src/game/rop4/save4.js';

const content = JSON.parse(fs.readFileSync(new URL('../public/assets4/content.json', import.meta.url), 'utf8'));
const fetchJson = async path => JSON.parse(fs.readFileSync(new URL(`../public/${path}`, import.meta.url), 'utf8'));
const pause = () => new Promise(resolve => setTimeout(resolve, 2));
const memoryStorage = () => {
  const entries = new Map();
  return { entries, getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, String(value)), removeItem: key => entries.delete(key) };
};

async function runtime({ storage = memoryStorage(), offline = true, bought = [0, 0, 0], caller = 0, id = 20, slide = 0, entryEpisode = null } = {}) {
  if (storage.getItem('roomofprey4.save.cash') === null) saveRoP4Cash(storage, bought);
  const device = createRoP4Device({ storage, content, encode: s => Uint8Array.from(Buffer.from(s, 'utf8')) });
  const services = createCollectServices({ device, content, storage: () => storage });
  services.storage = storage;
  services.offlineService = offline ? createRoP4OfflineService({ storage }) : false;
  let clock = 1000;
  const fe = await createFrontEnd({ fetchJson, services, now: () => clock });
  fe.host.options[10] = slide;
  fe.start(caller === 11 || caller === 12 ? caller : 0);
  if (entryEpisode !== null) fe.frame.episode = entryEpisode;
  fe.host.cVar.c8 = caller;
  fe.host.changeFrame(2, id);
  settle(fe, id);
  return { fe, page: fe.frame, storage, services, device, advance: ms => { clock += ms; } };
}

function settle(fe, id, max = 120) {
  for (let n = 0; n < max && (fe.frame?.id !== id || fe.host.cVar.op !== 0); n += 1) fe.tick();
  assert.equal(fe.frame?.id, id);
  assert.equal(fe.host.cVar.op, 0);
}

function tap(fe, component) {
  const { x, y } = fe.rectCenter(component);
  fe.pointer('press', x, y);
  fe.tick();
  fe.pointer('release', x, y);
  fe.tick();
}

function tapPopup(fe, choice) {
  const p = fe.frame.popup;
  const x = p.mode === 1 ? p.x + 6 : choice === 0 ? p.x - 27 : p.x + 36;
  const y = p.y + (p.mode === 1 ? 46 : 49);
  fe.pointer('press', x, y);
  fe.tick();
  fe.pointer('release', x, y);
  fe.tick();
}

async function replies(fe, predicate) {
  for (let n = 0; n < 30 && !predicate(); n += 1) { await pause(); fe.tick(); }
  assert.ok(predicate(), 'the deferred local result reaches its native page arm');
}

const networkCalls = fe => fe.takeRequests().filter(r => [
  'Network_setCashItem', 'Network_Connect', 'MTX_Result_CB', 'Patch_InitPatchNetwork',
  'Network_RequestEPDownload', 'Patch_Result', 'EpisodePatchResult', 'Network_Error',
].includes(r[0]));

const ROWS = [
  { id: 20, state: 0, tab: 4, action: 6, flags: [0, 1, 0], names: [0x30, 0x31, 0x32], prices: [0x28, 0x36, 0x2a], footer: 0x2f },
  { id: 21, state: 1, tab: 5, action: 7, flags: [0, 0, 0], names: [0x3d, 0x3e, 0x3f], prices: [0x29, 0x29, 0x2b], footer: 0x3c },
  { id: 22, state: 2, tab: 25, action: 15, flags: [0, 1, 0], names: [0x44, 0x45, 0x46], prices: [0x2d, 0x36, 0x2d], footer: 0x43 },
];

test('the shared browser mirror follows the native popup flag and exposes only modal controls', async () => {
  const { page } = await runtime({ offline: false });
  assert.ok(mirrorEntries(page).some(entry => entry.comp === 9));
  page.setPopupState(0);
  assert.equal(page.popupFlag, false, 'initializing popup content does not activate the native modal');
  page.setPopupFlag(true);
  assert.deepEqual(mirrorEntries(page).map(entry => [entry.comp, entry.j, entry.rect]), [
    [-1, 0, { x: 149, y: 153, w: 48, h: 32 }],
    [-1, 1, { x: 212, y: 153, w: 48, h: 32 }],
  ]);
  page.setPopupState(1);
  assert.deepEqual(mirrorEntries(page), [], 'connecting has no actionable modal buttons');
  page.setPopupState(2);
  assert.deepEqual(mirrorEntries(page).map(entry => entry.rect), [{ x: 182, y: 150, w: 48, h: 32 }]);
  page.selectPop(0);
  assert.equal(page.popupFlag, false);
  assert.ok(mirrorEntries(page).some(entry => entry.comp === 9));
});

for (const row of ROWS) {
  test(`native frame ${row.id}: catalogue state, components and SDKString draw order`, async () => {
    const { fe, page, storage } = await runtime({ id: row.id });
    assert.ok(page instanceof BuyCollection);
    assert.equal(fe.host.cGVar.buyCollection, page);
    assert.ok(page.menu instanceof Menu);
    assert.ok(page.popup instanceof BigPopup);
    assert.equal(page.UI_GetSceneIndex(), 16);
    assert.equal(page.getBCFState(), row.state);
    assert.equal(page.selectedTab, row.tab);
    assert.equal(page.UI_GetComponentAction(1), row.action);
    assert.equal(page.UI_GetComponentAction(row.tab), 1);
    assert.equal(page.menu.getMaxSel(), 3);
    assert.equal(page.menu.getCurSel(), 0);
    assert.deepEqual(page.slotFlags, row.flags);
    for (const comp of [1, 2, 9, 10, 11, 14, 15, 16, 22]) assert.equal(page.UI_GetComponentActivated(comp), 1, `active component ${comp}`);
    assert.equal(page.UI_GetComponentActivated(3), 0, 'SlotListInit @0x4d230 leaves component 3 inactive; 22 is the close');
    for (const comp of [8, 12, 13, 17]) assert.equal(page.UI_GetComponentActivated(comp), 0, `unused component ${comp}`);
    const ops = fe.tick();
    const text = ops.filter(op => op.op === 'text');
    const expected = row.names.flatMap((name, n) => [
      [row.prices[n], 245, 120 + [-53, -27, -1][n], 1], [name, 105, 120 + [-53, -27, -1][n], 0],
    ]);
    const rowOps = text.filter(op => row.names.includes(op.id) || row.prices.includes(op.id));
    assert.deepEqual(rowOps.map(op => [op.id, op.x, op.y, op.args[3]]), expected, '0x4c634 draws each price before its row name');
    for (const [n, op] of rowOps.entries()) {
      assert.equal(op.w, 200);
      const original = fe.host.strings.get(op.id);
      assert.equal(op.enc, original.enc);
      assert.equal(op.hex, original.hex, 'CP949/UTF-16 SDKString bytes survive the draw call');
      const ownedOrDisabled = row.flags[Math.floor(n / 2)] !== 0;
      assert.deepEqual(op.args.slice(4), [ownedOrDisabled ? 0x260b00 : 0xcbc4ba, ownedOrDisabled ? 0x645a4e : 0x222222, 1, 0, 0], 'DrawSlotText @0x4c634 fg at [sp,#0x14]');
    }
    const footer = text.find(op => op.id === row.footer && op.x === 102 && op.y === 182 && op.w === 200);
    assert.ok(footer, 'idle description drawn');
    assert.deepEqual(footer.args.slice(4), [0xcbc4ba, 0x222222, 1, 0, 0], 'DrawSlotText description @0x4ca20 fg 0xcbc4ba');
    assert.deepEqual(loadRoP4Cash(storage), [0, 0, 0], 'mounting the catalogue grants nothing');
  });
}

test('native rows select first, confirm second; unavailable and owned rows stay disabled', async () => {
  const { fe, page, storage } = await runtime();
  tap(fe, 9);
  assert.equal(page.menu.getCurSel(), 0);
  assert.equal(page.slotSelected, true);
  assert.equal(page.getPopupFlag(), false);
  assert.equal(page.UI_GetComponentAction(9), 1);
  const selected = fe.ops.find(op => op.op === 'text' && op.id === 0x33 && op.w === 220);
  assert.ok(selected, 'selected description drawn');
  assert.deepEqual(selected.args.slice(4), [0xcbc4ba, 0x222222, 1, 0, 0], 'selected description keeps native fg');
  tap(fe, 9);
  assert.equal(page.popupState, 0);
  assert.equal(page.getPopupFlag(), true);
  assert.equal(page.popup.msg.id, 0x106);
  assert.deepEqual([page.popup.x, page.popup.y, page.popup.d, page.popup.mode, page.popup.type], [200, 120, -50, 0, 1]);
  page.selectPop(1);
  assert.equal(page.getPopupFlag(), false);
  assert.deepEqual(loadRoP4Cash(storage), [0, 0, 0], 'price cancellation grants nothing');
  fe.host.game.setBuyItem(0, 0, 1);
  page.slotState();
  assert.deepEqual(page.slotFlags, [2, 0, 1]);
  tap(fe, 9);
  assert.equal(page.getPopupFlag(), false);
  assert.equal(page.UI_GetComponentAction(9), 2);
  const blocked = await runtime();
  tap(blocked.fe, 10);
  assert.equal(blocked.page.getPopupFlag(), false);
  assert.equal(blocked.page.UI_GetComponentAction(10), 2);
  assert.equal(blocked.page.slotSelected, true, 'released tail 0x4da4c sets the first-selection latch even for an unavailable row');
  tap(blocked.fe, 9);
  assert.equal(blocked.page.popupState, 0, 'the next release on the default selected row consequently confirms immediately');
  assert.equal(blocked.page.getPopupFlag(), true);
});

test('dragging off a selected row cancels pressed art without opening its confirmation', async () => {
  const { fe, page } = await runtime({ id: 21 });
  const p = fe.rectCenter(10);
  fe.pointer('press', p.x, p.y);
  fe.tick();
  fe.pointer('drag', 0, 0);
  fe.pointer('drag', 0, 0);
  fe.tick();
  fe.pointer('release', 0, 0);
  fe.tick();
  assert.equal(page.getPopupFlag(), false);
  assert.equal(page.UI_GetComponentAction(10), 0);
  assert.equal(page.menu.getCurSel(), 0);
});

test('real BigPopup touch confirms, acknowledges and cancels through the native touchProc', async () => {
  const { fe, page, storage } = await runtime({ id: 21 });
  tap(fe, 9);
  tap(fe, 9);
  assert.equal(page.popupState, 0);
  tapPopup(fe, 0);
  assert.equal(page.popupState, 1);
  assert.equal(fe.host.network.pending.kind, 2);
  assert.deepEqual(loadRoP4Cash(storage), [0, 0, 0]);
  await replies(fe, () => page.popupState === 2 && fe.host.network.pending === null);
  tapPopup(fe, 0);
  assert.equal(page.getPopupFlag(), false);
  assert.deepEqual(loadRoP4Cash(storage), [0, 1, 0]);
  page.menu.setCurSel(1);
  page.setPopupFlag(true);
  page.setPopupState(0);
  const p = page.popup;
  fe.pointer('press', p.x - 27, p.y + 49);
  fe.tick();
  fe.pointer('drag', 0, 0);
  fe.pointer('drag', 0, 0);
  fe.tick();
  fe.pointer('release', p.x - 27, p.y + 49);
  fe.tick();
  assert.equal(page.popupState, 0, 'dragging off the confirmation cancels the native pressed-button gate');
  assert.equal(fe.host.network.pending, null);
  tapPopup(fe, 1);
  assert.equal(page.getPopupFlag(), false);
  assert.deepEqual(loadRoP4Cash(storage), [0, 1, 0], 'touch cancellation does not grant the next bonus');
});

// GameData::SetSwitchBuyComp 0x917cc grants the two-bit masks, never the page notification.
const PRODUCTS = [
  [20, 0, 0, [1, 0, 0]], [20, 1, 1, [2, 0, 0]], [20, 2, 2, [3, 0, 0]],
  [21, 0, 3, [0, 1, 0]], [21, 1, 4, [0, 2, 0]], [21, 2, 5, [0, 3, 0]],
  [22, 0, 42, [0, 0, 1]], [22, 1, 43, [0, 0, 2]], [22, 2, 44, [0, 0, 3]],
];
// Price table 0xf2f18 and confirmation SDKString lookup in SetPopupState 0x4b7c4.
const CONFIRM_PRICES = { 0: 0x106, 1: 0x108, 2: 0x109, 3: 0x108, 4: 0x108, 5: 0x10a, 42: 0x10c, 43: 0x10c, 44: 0x10c };

for (const [id, choice, item, expected] of PRODUCTS) {
  test(`product ${item}: native setter/result sequence, exact bits and reload persistence`, async () => {
    const { fe, page, storage } = await runtime({ id });
    page.menu.setCurSel(choice); // Native selection memory fixture; availability is tested through actual component taps above.
    page.setPopupFlag(true);
    page.setPopupState(0);
    assert.equal(page.popup.msg.id, CONFIRM_PRICES[item], '500/800/1000, 800/800/1200 and 2000/2000/2000 use original purchase text');
    assert.equal(page.popup.msg.hex, fe.host.strings.get(CONFIRM_PRICES[item]).hex);
    fe.takeRequests();
    page.selectPop(0);
    assert.equal(page.popupState, 1);
    assert.equal(page.getPopupFlag(), true);
    assert.equal(fe.host.network.pending.kind, 2);
    assert.deepEqual(loadRoP4Cash(storage), [0, 0, 0], 'Network_Connect does not grant synchronously');
    await replies(fe, () => page.popupState === 2 && fe.host.network.pending === null);
    assert.deepEqual(loadRoP4Cash(storage), expected);
    assert.deepEqual(loadRoP4CashHave(storage), new Array(35).fill(0), 'catalogue products do not invent costume rewards');
    const sequence = networkCalls(fe);
    assert.deepEqual(sequence.slice(0, 3), [['Network_setCashItem', item], ['Network_Connect', 2], ['MTX_Result_CB', 0, 0]]);
    const patches = sequence.filter(r => r[0] === 'Patch_InitPatchNetwork').map(r => r[1]);
    assert.deepEqual(patches, item === 42 ? [1] : item === 44 ? [1, 2] : []);
    if (item === 42 || item === 44) {
      assert.equal(page.latestResult.status, 50);
      assert.equal(page.latestResult.alreadyLatest, true);
      assert.equal(page.episodeResult.status, 0, 'bundled content uses the explicit native catalogue success adapter');
    }
    page.selectPop(0);
    assert.equal(page.getPopupFlag(), false);
    assert.equal(page.connectAt, null);
    const flags = choice === 2 ? [2, 2, 2] : id === 20 || choice === 0 ? [2, 0, 1] : [0, 2, 1];
    assert.deepEqual(page.slotFlags, flags, 'purchase acknowledgement refreshes native owned/unavailable row state');
    fe.tick();
    assert.equal(fe.ops.filter(op => op.op === 'text' && op.id === 0x37).length, flags.filter(flag => flag === 2).length);
    const reloaded = createRoP4Device({ storage, content, encode: () => new Uint8Array() });
    for (let type = 0; type < 3; type += 1) for (let bit = 0; bit < 2; bit += 1) {
      assert.equal(reloaded.game.getBuyItem(type, bit), (expected[type] >> bit) & 1, `reload type ${type} bit ${bit}`);
    }
  });
}

test('native MTX gate rejects error results; retry, error cancellation and unsolicited results grant nothing', async () => {
  const { fe, page, storage } = await runtime({ offline: false });
  page.setPopupFlag(true);
  page.purchaseRequest();
  assert.equal(fe.host.network.nativeResultMTX(1, 0), false);
  assert.equal(page.popupState, 3);
  assert.equal(page.popup.msg.id, 0x39);
  assert.deepEqual(loadRoP4Cash(storage), [0, 0, 0]);
  assert.equal(fe.host.network.nativeResultMTX(0, 0), false, 'a callback without a pending request cannot grant');
  page.selectPop(0);
  assert.equal(page.popupState, 1);
  assert.equal(fe.host.network.pending.kind, 2);
  fe.host.network.error();
  page.selectPop(1);
  assert.equal(page.getPopupFlag(), false);
  assert.deepEqual(loadRoP4Cash(storage), [0, 0, 0]);
  page.setBuyComp(2, true, -1);
  assert.equal(page.popupState, 2);
  assert.deepEqual(loadRoP4Cash(storage), [0, 0, 0], 'SetBuyComp is a notification, not a second grant writer');
});

test('the original no-reply purchase times out strictly after 30000 ms through Process', async () => {
  const { fe, page, storage, advance } = await runtime({ offline: false });
  page.setPopupFlag(true);
  page.purchaseRequest();
  advance(30000);
  fe.tick();
  assert.equal(page.popupState, 1);
  assert.equal(fe.host.network.pending.kind, 2);
  advance(1);
  fe.tick();
  assert.equal(page.popupState, 3);
  assert.equal(fe.host.network.pending, null);
  assert.deepEqual(loadRoP4Cash(storage), [0, 0, 0]);
});

test('MTX error -9 independently satisfies the shipped pending-result gate', async () => {
  const { fe, page, storage } = await runtime({ id: 21, offline: false });
  page.setPopupFlag(true);
  page.purchaseRequest();
  assert.equal(fe.host.network.nativeResultMTX(1, -9), true);
  assert.equal(page.popupState, 2);
  assert.deepEqual(loadRoP4Cash(storage), [0, 1, 0]);
  assert.equal(fe.host.network.nativeResultMTX(1, -9), false, 'the same completed callback cannot grant twice');
});

test('all native popup texts, modes and offsets remain reachable; acknowledgements follow SelectPop', async () => {
  const { fe, page, storage } = await runtime({ offline: false });
  const cases = [
    [0, 0x106, 0, -50, 1], [1, null, 2, -40, 0], [2, 0x10e, 1, -30, 0],
    [3, 0x39, 0, -40, 0], [5, null, 1, -40, 0], [6, 0x3a, 0, -50, 0],
    [7, 0x3b, 1, -40, 0], [8, 0xcf, 1, -40, 0], [9, 0x117, 1, -30, 0],
    [10, 0x118, 1, -40, 0], [11, 0x119, 1, -30, 0], [12, 0x11a, 0, -65, 0],
  ];
  for (const [state, text, mode, d, type] of cases) {
    page.setPopupFlag(true);
    page.setPopupState(state, state === 5 ? fe.host.strings.get(0x3a) : null);
    assert.equal(page.popupState, state);
    assert.equal(page.popup.msg?.id ?? null, text);
    assert.deepEqual([page.popup.x, page.popup.y, page.popup.c, page.popup.d, page.popup.mode, page.popup.type], [200, 120, 0, d, mode, type]);
    assert.doesNotThrow(() => fe.tick(), `popup ${state} draws through BigPopup`);
    if (state === 1) {
      page.selectPop(0);
      assert.equal(page.getPopupFlag(), true, 'connecting has no confirmation button');
    } else if (state === 5) {
      page.selectPop(0);
      assert.equal(page.popupState, 6, 'returned detail goes to the native download failure retry');
      page.selectPop(1);
    } else if (state === 12) {
      page.selectPop(0);
      assert.equal(page.popupState, 0, 'charge confirmation opens price confirmation');
      page.selectPop(1);
    } else {
      page.selectPop(mode === 0 ? 1 : 0);
      assert.equal(page.getPopupFlag(), false, `popup ${state} acknowledgement/cancel closes`);
    }
  }
  assert.deepEqual(loadRoP4Cash(storage), [0, 0, 0]);
});

test('returned native detail preserves CP949 bytes and draws after the modal, stopping at its native NUL', async () => {
  const { fe, page } = await runtime({ offline: false });
  page.setPopupFlag(true);
  page.setPopupState(5, Uint8Array.from([0xb0, 0xa1, 0, 0x41])); // Native char* fixture: CP949 first character, terminator, unreachable tail.
  const ops = fe.tick();
  const message = ops.find(op => op.op === 'text' && op.id === null && op.x === 200 && op.y === 90);
  assert.ok(message);
  assert.equal(message.w, 400);
  assert.equal(message.enc, 0x41);
  assert.equal(message.hex, 'b0a1');
  assert.deepEqual(message.args, [0, 0, 2, 1, 0xcbc4ba, 0x222222, 1, 0, 0]);
  const button = ops.findIndex(op => op.op === 'text' && op.id === 0x21);
  assert.ok(button !== -1 && button < ops.indexOf(message), '0x4d14c draws BigPopup before the returned detail');
  const dim = ops.findIndex(op => op.op === 'fillA' && op.argb === 0x96000000);
  assert.ok(dim !== -1 && dim < button, 'the native page dims its rows before its modal');
  page.setPopupState(5, new Uint8Array(1002).fill(0x41));
  const capped = fe.tick().find(op => op.op === 'text' && op.id === null && op.x === 200 && op.y === 90);
  assert.equal(capped.hex.length, 2000, '0x4d14c limits the server char* detail to 1000 bytes');
  assert.equal(capped.args[2], 1000);
  page.selectPop(0);
  assert.equal(page.popupState, 6);
  assert.equal(page.popupMessage, null);
});

test('episode result gates preserve versions, raw status 50 and retry episode selection', async () => {
  const { fe, page, storage, services } = await runtime({ id: 22, offline: false });
  const version = Array.from({ length: 36 }, (_, n) => n);
  const offline = createRoP4OfflineService({ storage });
  offline.versions.save(1, version);
  offline.versions.save(2, version.map(n => 255 - n));
  const before = Object.fromEntries(storage.entries);
  page.setPopupFlag(true);
  page.setPopupState(1);
  page.episodePatchResult(1, 50);
  assert.equal(page.popupState, 1, 'native EpisodePatchResult(50) has no catalogue completion arm');
  page.episodePatchResult(2, 51);
  assert.equal(page.popupState, 7);
  for (const status of [1, 101, 103, 104, 105, 106, 107]) {
    page.episodePatchResult(2, status);
    assert.equal(page.popupState, 6);
    page.episodePatchResult(2, status, fe.host.strings.get(0x3a));
    assert.equal(page.popupState, 5);
  }
  page.selectPop(0);
  assert.equal(page.popupState, 6);
  fe.takeRequests();
  page.selectPop(0);
  fe.tick();
  assert.ok(networkCalls(fe).some(r => r[0] === 'Patch_InitPatchNetwork' && r[1] === 2));
  assert.equal(fe.host.network.pending.kind, 5);
  page.patchResult(50, null, 2);
  assert.equal(page.popupState, 2);
  assert.equal(page.latestResult.alreadyLatest, true);
  assert.deepEqual(Object.fromEntries(storage.entries), before, 'neither raw nor adapted already-latest writes the 36-byte satellites');
  assert.equal(services.offlineService, false);
});

test('episode bundle local replies check EP2 then EP3 without altering either version satellite', async () => {
  const { fe, page, storage, services } = await runtime({ id: 22 });
  const version = Array.from({ length: 36 }, (_, n) => n + 1);
  services.offlineService.versions.save(1, version);
  services.offlineService.versions.save(2, version.map(n => n + 36));
  const before = [1, 2].map(ep => storage.getItem(`roomofprey4.save.episode-version.${ep}`));
  page.menu.setCurSel(2);
  page.setPopupFlag(true);
  fe.takeRequests();
  page.purchaseRequest();
  await replies(fe, () => page.popupState === 2 && fe.host.network.pending === null);
  assert.deepEqual(networkCalls(fe).filter(r => r[0] === 'Patch_InitPatchNetwork'), [['Patch_InitPatchNetwork', 1], ['Patch_InitPatchNetwork', 2]]);
  assert.deepEqual([1, 2].map(ep => storage.getItem(`roomofprey4.save.episode-version.${ep}`)), before);
  assert.deepEqual(loadRoP4Cash(storage), [0, 0, 3]);
});

test('MenuFrame episode entry consumes its native selector and preselects the appropriate catalogue row', async () => {
  for (const [entryEpisode, bought, choice, info] of [
    [3, [0, 0, 0], 0, 0x47], [4, [0, 0, 0], 2, 0x49], [4, [0, 0, 1], 1, 0x48],
  ]) {
    const { fe, page } = await runtime({ id: 22, entryEpisode, bought });
    assert.equal(page.prev.id, 0);
    assert.equal(page.prev.episode, -1, 'SlotListInit consumes MenuFrame +0x86 once');
    assert.equal(page.menu.getCurSel(), choice);
    assert.equal(page.slotSelected, true);
    assert.equal(page.UI_GetComponentAction(9 + choice), 1);
    assert.equal(page.UI_GetComponentAction(14 + choice), 1);
    assert.ok(fe.tick().some(op => op.op === 'text' && op.id === info && op.w === 220));
  }
});

test('server-5 Network_Error retains its original status-0 patch completion workaround', async () => {
  const { fe, page, storage } = await runtime({ id: 22, offline: false });
  page.menu.setCurSel(2);
  page.setPopupFlag(true);
  page.setPopupState(1);
  page.setPopupState(4);
  assert.equal(fe.host.network.pending.kind, 5);
  assert.equal(fe.host.network.payload.patch, 1);
  fe.host.network.error();
  assert.deepEqual(page.episodeResult, { episode: 1, status: 0, message: null });
  assert.equal(fe.host.network.pending.kind, 5, 'bundle error workaround advances to the second patch gate');
  assert.equal(fe.host.network.payload.patch, 2);
  fe.host.network.error();
  assert.deepEqual(page.episodeResult, { episode: 2, status: 0, message: null });
  assert.equal(page.popupState, 2);
  assert.equal(fe.host.network.pending, null);
  assert.deepEqual(loadRoP4Cash(storage), [0, 0, 0], 'a patch error/result never supplies an unbilled purchase grant');
});

test('catalogue tabs and coupon/costume transitions replace second state and preserve the caller', async () => {
  const { fe, services } = await runtime();
  for (const [tab, id] of [[5, 21], [25, 22], [4, 20], [27, 29]]) {
    fe.takeRequests();
    tap(fe, tab);
    assert.ok(fe.takeRequests().some(r => r[0] === 'ChangeFrame' && r[1] === 5 && r[2] === id));
    settle(fe, id);
    assert.equal(fe.frame.prev.id, 0);
    assert.equal(fe.host.cVar.c8, 0);
  }
  fe.host.changeFrame(5, 20);
  settle(fe, 20);
  tap(fe, 6);
  assert.equal(fe.frame.popupState, 8, 'the native costume tab requires saved Common data');
  fe.frame.selectPop(0);
  services.fs.saveCommonDGameData();
  assert.equal(services.fs.isExistCGData(), true);
  fe.takeRequests();
  tap(fe, 6);
  assert.ok(fe.takeRequests().some(r => r[0] === 'ChangeFrame' && r[1] === 5 && r[2] === 16));
  settle(fe, 16);
  assert.equal(fe.frame.prev.id, 0);
  for (const caller of [11, 12]) {
    const restricted = await runtime({ caller });
    assert.equal(restricted.page.UI_GetComponentActivated(4), 1);
    for (const comp of [5, 6, 25, 27]) {
      assert.equal(restricted.page.UI_GetComponentActivated(comp), 0, `native Init suppresses catalogue tab ${comp} from slot caller ${caller}`);
    }
  }
});

test('direct catalogue close returns to callers 11/12 or menu, while detail close only restores its tab', async () => {
  for (const caller of [0, 11, 12, 26]) {
    const { fe, page } = await runtime({ caller });
    fe.takeRequests();
    tap(fe, 22); // native close is 22; component 3 stays inactive per SlotListInit @0x4d230
    const parent = caller === 11 || caller === 12 ? caller : 0;
    assert.ok(fe.takeRequests().some(r => r[0] === 'ChangeFrame' && r[1] === 3 && r[2] === parent));
    settle(fe, parent);
    assert.equal(fe.frame.prev, null);
    assert.notEqual(fe.host.cGVar.buyCollection, page);
  }
  for (const { id, state, tab } of ROWS) {
    const { fe, page } = await runtime({ id });
    page.setBCFState(4);
    fe.takeRequests();
    page.closePage();
    assert.equal(page.getBCFState(), state);
    assert.equal(page.selectedTab, tab);
    assert.equal(fe.frame, page);
    assert.ok(!fe.takeRequests().some(r => r[0] === 'ChangeFrame'));
  }
});

test('inactive component 3 keeps its native close handler without a reachable control', async () => {
  const { fe, page } = await runtime();
  assert.equal(page.UI_GetComponentActivated(3), 0);
  fe.takeRequests(); fe.host.takeRequests();
  page.onReleasedComponent(3);
  assert.ok(fe.host.takeRequests().some(r => r[0] === 'ChangeFrame' && r[1] === 3 && r[2] === 0));
});

test('action 13 opens and action 14 closes only after their real sprite callbacks', async () => {
  const { fe, page } = await runtime({ caller: 12, id: 21, slide: 1 });
  assert.equal(page.UI_GetComponentAction(1), 13);
  assert.equal(page.UI_GetComponentActivated(9), 0);
  for (let n = 0; n < 80 && page.UI_GetComponentAction(1) === 13; n += 1) fe.tick();
  assert.equal(page.UI_GetComponentAction(1), 7);
  assert.equal(page.UI_GetComponentActivated(9), 1);
  assert.equal(fe.host.cGVar.f7d, 1);
  fe.takeRequests();
  const { x, y } = fe.rectCenter(22);
  fe.pointer('press', x, y);
  fe.tick();
  fe.pointer('release', x, y);
  assert.equal(page.UI_GetComponentAction(1), 14);
  assert.equal(page.UI_GetComponentActivated(3), 0);
  assert.equal(page.UI_GetComponentActivated(22), 0);
  assert.ok(!fe.takeRequests().some(r => r[0] === 'ChangeFrame'));
  settle(fe, 12);
  assert.ok(fe.takeRequests().some(r => r[0] === 'ChangeFrame' && r[1] === 3 && r[2] === 12));
});
