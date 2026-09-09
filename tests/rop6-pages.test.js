/**
 * RoP6 pages x net (EA Round 10): ONE case — buy + claim + postbox through
 * the MOUNTED screens with real net legs against the in-process offline
 * server. The UI suites (shop/collection) own geometry + intents; this case
 * pins the EA net contract underneath: the T27/T28 buy markers, the T42
 * claim markers + medal intent, the T38/T39/T40 postbox markers. The shop
 * menu (form 30) itself is UI-only on shipped rows — no shipped linkType
 * hits ROP6_SHOP_BUY_TASKS — so the buy act runs the cashshop page (the
 * real purchase surface) plus the two mapped purchase tasks direct.
 * Run: node --test tests/rop6-pages.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFttContainer, decodeFttEntry } from '../src/render/rop6/ftt.js';
import { parseRoP6Forms } from '../src/ui/rop6/forms.js';
import { parseRoP6Tables } from '../src/game/rop6/tables.js';
import { createRoP6Net } from '../src/game/rop6/net.js';
import { createRoP6GameSwitch } from '../src/game/rop6/save.js';
import {
  mountRoP6CashShopMenu, rop6CashShopItemsFromT21, runRoP6CashShopBuy,
} from '../src/ui/rop6/cashshop.js';
import {
  ROP6_COLLECTION_CLAIM_TASK, ROP6_COLLECTION_FORM,
  mountRoP6CollectionScreen, roP6CollectionRowsModel, routeRoP6CollectionIntent,
} from '../src/ui/rop6/collection.js';
import { mountRoP6PostboxMenu } from '../src/ui/rop6/postbox.js';
import { ROP6_SHOP_BUY_TASKS } from '../src/ui/rop6/shop.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const A6 = path.join(ROOT, 'public', 'assets6');
const GUI = path.join(A6, 'blobs', 'gameui.png');
const INFO = new Uint8Array(fs.readFileSync(path.join(GUI, '0.bin')));
const F26 = new Uint8Array(fs.readFileSync(path.join(GUI, '1_25.bin')));
const F27 = new Uint8Array(fs.readFileSync(path.join(GUI, '1_26.bin')));
const T = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'xlsx.png', 'container.bin'))));

function loadForm21() {
  const bytes = new Uint8Array(fs.readFileSync(path.join(A6, 'containers', 'gameui.png')));
  const parsed = parseFttContainer(bytes, { name: 'gameui.png' });
  const kids = [];
  const walk = (l) => { for (const e of l) { if (e.file) kids.push(e); else if (e.children) walk(e.children); } };
  walk(parsed.entries);
  const dec = new Map();
  for (const k of kids) dec.set(k.path, decodeFttEntry(bytes, k, { name: 'gameui.png' }).data);
  const blobs = [];
  for (let i = 0; i < 56; i += 1) blobs.push(dec.get(`/1/${i}`));
  const { forms } = parseRoP6Forms(dec.get('/0'), blobs);
  return forms[ROP6_COLLECTION_FORM - 1];
}
const FORM21 = loadForm21();
const dvOf = (rows) => new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
const sh = (n) => T.sheets[`SET_${String(n).padStart(2, '0')}`];
function tiersOf(id) {
  const v = dvOf(sh(19).rows);
  return [v.getInt16(id * 24 + 8, true), v.getInt16(id * 24 + 0xc, true), v.getInt16(id * 24 + 0x10, true)];
}
function seedsOf(id) {
  return dvOf(sh(19).rows).getInt8(id * 24 + 0x14);
}

test('pages: cashshop buy + collection claim + postbox receive, net markers pinned', async () => {
  // BUY: slot-0 tap -> the T27 intent -> the IAP exchange (T27/T28).
  const net = createRoP6Net({ tables: T });
  const rec = net.shopStatus();
  assert.equal(rec.result, 0, 'T21 shop/status @0x175fc2 answers 0');
  const items = rop6CashShopItemsFromT21(rec.json);
  assert.equal(items.length, 5, 'IAP_TABLE 5 x 0x38 @0x44e198');
  const cash = mountRoP6CashShopMenu(F26, INFO, { tables: T, items, cash: '0' });
  const tap = cash.tap(230, 363); // slot-0 buy twin author (-505,-167,191,293)
  assert.equal(tap.slot, 0);
  assert.equal(tap.button, 'buy');
  assert.equal(tap.intents[0].type, 'cashshop-buy');
  assert.equal(tap.intents[0].task, 27, 'beginIapTransaction @0x18020d');
  const bought = runRoP6CashShopBuy(net, tap.intents[0].slot, items);
  assert.equal(bought.bought.result, 0);
  assert.equal(bought.bought.grant, 3000, 'grant = amount+bonus @0x225394');
  const t27 = net.exchanges.find((e) => e.task === 27);
  const t28 = net.exchanges.find((e) => e.task === 28);
  assert.ok(t27.applied.includes('t27:txn=0'), 'far leg @0x19a6b0: snprintf %d @0x7b2ba0 -> SD+0x340');
  assert.ok(t27.applied.includes('t27:product'), 'product_id @0x7b2b00 -> SD+0x344 @0x198ed2');
  assert.ok(t28.applied.includes('t28:point=3000'), 'T28 result_point grant (shared +0x1144 leg)');
  // The shop-menu buy map: linkType -2/-1 -> T26/T24. No shipped row
  // carries those linkTypes ([0,1,-3,2,3,4,5,6]), so the mapped tasks
  // run direct here and the guest effects pin the contract.
  assert.deepEqual(ROP6_SHOP_BUY_TASKS, { '-2': 26, '-1': 24 });
  const buyNet = createRoP6Net({ tables: T });
  const season = buyNet.purchase({ task: 24, g_i: 0, c_i: 0, t: 0, i: 0, cl_ms_i: 0 });
  assert.equal(season.result, 0);
  assert.equal(buyNet.sd.seasonPass, 1, 'T24 [GetSeasonPassInfo(0)+0x1c]=1 @0x199e10');
  const voice = buyNet.purchase({ task: 26, g_i: 0, c_i: 0, t: 0, i: 0, cl_ms_i: 0 });
  assert.equal(voice.result, 0);
  assert.equal(buyNet.sd.fullVoiceBought, true, 'T26 SetAllVoiceBought @0x199dcc');
  assert.equal(buyNet.sd.fullVoiceBuyable, false, 'T26 SetFullVoiceBuyable(0) @0x199dc4');

  // CLAIM: trophy row 0 claim tap -> the T42 intent -> the claim exchange.
  const gs = createRoP6GameSwitch({ charCount: 27 });
  let persists = 0;
  const net2 = createRoP6Net({ gs, tables: T, persist: () => { persists += 1; } });
  const model = roP6CollectionRowsModel({
    tables: T,
    sw: {
      tiers: tiersOf, getNewread: seedsOf, getGrade: () => 1, getCounter: () => 7,
      getRewardable: (i) => (i === 0 ? 1 : 0),
    },
  });
  const scr = mountRoP6CollectionScreen(FORM21, model);
  scr.tapMode(915, 83); scr.tapTab(762, 10);
  const rr = scr.rowRect(0);
  const intent = scr.tapRow(rr.x + 45 + 4, rr.y + 52 + 4);
  assert.equal(intent.kind, 'claim');
  assert.equal(intent.task, ROP6_COLLECTION_CLAIM_TASK, 'StartNetwork(0x2a) @0x169a32');
  const out = await routeRoP6CollectionIntent(scr, intent, { net: net2 });
  assert.equal(out.sent, true);
  assert.equal(out.exchange.task, 42);
  assert.equal(out.exchange.result, 0, 'the bridge echo succeeds (@0x225590)');
  assert.ok(out.exchange.skipped.includes('t42:updated_rank(absent)'), 'cbz @0x1991d2');
  assert.ok(out.exchange.skipped.includes('t42:updated_reward_switch(absent)'), 'cbz @0x1991f2');
  assert.ok(out.exchange.applied.some((a) => a.startsWith('t42:complete(0)')), 'CompleteChallenge @0x151294 @0x19921e');
  assert.ok(out.exchange.applied.some((a) => a.startsWith('t42:medal(qi=0)')), 'the medal intent rides the NetCB @0x16986c fire');
  assert.equal(persists, 1, 'the result-0 Save(6) @0x199212');
  assert.ok(out.medal, 'ShowPopup_Medal path resolves on success');

  // POSTBOX: receive-all tap -> T40; row-receive tap -> T39.
  const net3 = createRoP6Net({ tables: T });
  const list = net3.giftList();
  assert.equal(list.result, 0, 'T38 giftbox/list @0x16d130 answers 0');
  assert.ok(list.applied.includes('t38:count=0'));
  assert.ok(list.skipped.includes('t38:list(skipped:count<=0)'), 'count<=0 tails @0x199724');
  const box = mountRoP6PostboxMenu(F27, INFO, { tables: T, list: [], cash: '0' });
  const all = box.tap(976, 171); // receive-all author (181,-256,310,86)
  assert.deepEqual(all.intents, [{ type: 'postbox-receive-all', task: 40 }]);
  const done = net3.giftReceiveAll();
  assert.equal(done.result, 0, 'T40 giftbox/receiveAll @0x16bdec answers 0');
  assert.ok(done.applied.includes('t40:point=0'), 'result_point @0x7b2b80 -> [SD+0x3c] @0x199458');
  assert.ok(done.applied.includes('t40:coupons=0'));
  assert.ok(done.applied.includes('t40:expire=0'));
  assert.ok(done.skipped.includes('t40:count(0 -> no item)'), 'count>0 required @0x1994bc-c0');
  const rowed = mountRoP6PostboxMenu(F27, INFO, {
    tables: T, list: [{ id: 7, name: 'n', count: '1', days: '1일 남음' }], cash: '0',
  });
  const one = rowed.tap(230, 257);
  assert.deepEqual(one.intents, [{ type: 'postbox-receive', row: 0, id: 7, task: 39 }]);
  const got = net3.giftReceive(7, 0);
  assert.equal(got.result, 0, 'T39 giftbox/receive @0x16cb72 answers 0');
  assert.ok(got.applied.includes('t39:point=0'), 'the shared @0x199438 leg reads result_point first');
  assert.ok(got.skipped.includes('t39:count(0 -> no item)'), 'no item lands on count 0');
});
