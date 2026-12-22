// Consolidated unit suite (6 source files): tests/unit/rop6/rop6-core-fast-p3.test.js
import { describe as __suiteDescribe } from 'node:test';
import { createRoP6Boot, createRoP6PlayLoop, ROP6_SPRITE_NEVER_HIT, rop6FieldRecord } from '../../../src/packs/rop6/host/boot.js';
import { roP6QteFillRate, roP6QteTimingScalars } from '../../../src/packs/rop6/core/minigames/qte.js';
import { createRoP6Net } from '../../../src/packs/rop6/core/net.js';
import { createRoP6OfflineServer } from '../../../src/packs/rop6/core/offline-server.js';
import { createRoP6GameSwitch } from '../../../src/packs/rop6/core/save.js';
import { decodeRoP6File } from '../../../src/packs/rop6/core/script.js';
import { getRoP6Text, parseRoP6Tables } from '../../../src/packs/rop6/core/tables.js';
import { planRoP6CashShopMenu } from '../../../src/packs/rop6/render/cash-shop-painter.js';
import { parseRoP6Field, roP6FieldSpriteAreas } from '../../../src/packs/rop6/render/field.js';
import { roP6ElementSkin } from '../../../src/packs/rop6/render/inplay-art.js';
import { planRoP6PostboxMenu } from '../../../src/packs/rop6/render/post-box-painter.js';
import { planRoP6ShopMenu } from '../../../src/packs/rop6/render/shop-paint.js';
import { describeRoP6NextCut, freshRoP6Anim, parseRoP6SpriteSet } from '../../../src/packs/rop6/render/sprite.js';
import { roP6BacklogCloseSteady, roP6BacklogFrameSteady, roP6BacklogVoiceSteady, roP6ChoiceRowSteady, roP6CutAtTick, roP6CutParts, roP6MenuChromeSteady, roP6MenuRowSteady, roP6PopupOkSteady, roP6SpriteSlots7, roP6SpriteSteadyAt, roP6TitlePromptSteady } from '../../../src/packs/rop6/render/spritestate.js';
import { loadRoP6SummaryArt, paintRoP6Summary, paintRoP6SummaryPlan, planRoP6Summary, planRoP6SummaryPaint, ROP6_SUMMARY_CHROME, ROP6_SUMMARY_TEXT_STYLE } from '../../../src/packs/rop6/render/summary-paint.js';
import { createRop6AssetLoader } from '../../../src/packs/rop6/resources/assets.js';
import { mountRoP6CashShopMenu, ROP6_CASHSHOP_CASH_CAP, ROP6_CASHSHOP_FORM_ID, ROP6_CASHSHOP_REFUSALS, rop6CashShopItemsFromT21, rop6CashShopSlotTexts, runRoP6CashShopBuy } from '../../../src/packs/rop6/ui/cash-shop.js';
import { mountRoP6CollectionScreen, ROP6_COLLECTION_CLAIM_TASK, ROP6_COLLECTION_FORM, roP6CollectionRowsModel, routeRoP6CollectionIntent } from '../../../src/packs/rop6/ui/collection.js';
import { parseRoP6Form, parseRoP6Forms } from '../../../src/packs/rop6/ui/forms.js';
import { mountRoP6PostboxMenu, ROP6_POSTBOX_FORM_ID, rop6PostboxTexts } from '../../../src/packs/rop6/ui/post-box.js';
import { closeTarget, mountRoP6ShopMenu, ROP6_SHOP_BUY_TASKS, ROP6_SHOP_FORM_ID, ROP6_SHOP_REFUSALS, rop6ShopSlots } from '../../../src/packs/rop6/ui/shop.js';
import { mountRoP6SummaryScreen, ROP6_SUMMARY_RECTS, ROP6_SUMMARY_TEXT_COLORS, rop6AdjustFormTree, rop6AnchorAdjustPanel, rop6DeltaFrameDisplay, rop6DeltaFrameInit, rop6DeltaFrameUpdate, rop6ScrollEasingWindow, rop6SummaryBitGet, rop6SummaryHasValid, rop6SummaryRestX0, rop6SummaryWindow, rop6ZoomScale100 } from '../../../src/packs/rop6/ui/summary.js';
import { decodeFttEntry, parseFttContainer } from '../../../src/platform/primitives/ftt-container.js';
import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop6-pages.test.js ---
await __suiteDescribe("rop6-pages", async () => {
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

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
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
  // The shop-menu buy map: linkType -3/-1 -> T26/T24 (@T 0x1c5d4c).
  assert.deepEqual(ROP6_SHOP_BUY_TASKS, { '-3': 26, '-1': 24 });
  const buyNet = createRoP6Net({ tables: T });
  const season = buyNet.purchase({ task: 24, g_i: 0, c_i: 0, t: 0, i: 0, cl_ms_i: 0 });
  assert.equal(season.result, 0);
  assert.equal(buyNet.sd.seasonPass, 1, 'T24 [GetSeasonPassInfo(0)+0x1c]=1 @0x199e10');
  const voice = buyNet.purchase({ task: 26, g_i: 0, c_i: 0, t: 0, i: 0, cl_ms_i: 0 });
  assert.equal(voice.result, 0);
  assert.equal(buyNet.sd.fullVoiceBought, true, 'T26 SetAllVoiceBought @0x199dcc');
  assert.equal(buyNet.sd.fullVoiceBuyable, false, 'T26 SetFullVoiceBuyable(0) @0x199dc4');

  // CLAIM: trophy row 0 claim tap -> the T42 intent -> the claim exchange (pump credits grade + cash).
  const gs = createRoP6GameSwitch({ charCount: 27 });
  gs.setChallRewardable(0, 1);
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
  scr.tapMode(165, 83); scr.tapTab(380, 10);
  const rr = scr.rowRect(0);
  const intent = scr.tapRow(rr.x + 722 + 4, rr.y + 52 + 4);
  assert.equal(intent.kind, 'claim');
  assert.equal(intent.task, ROP6_COLLECTION_CLAIM_TASK, 'StartNetwork(0x2a) @0x169a32');
  const out = await routeRoP6CollectionIntent(scr, intent, { net: net2 });
  assert.equal(out.sent, true);
  assert.equal(out.exchange.task, 42);
  assert.equal(out.exchange.result, 0, 'the T42 completion pump succeeds (@B 0x1dbbe0)');
  assert.ok(out.exchange.applied.includes('t42:grade(0)=3'), 'T42 pump applies updated_rank -> SetChallengeGrade');
  assert.ok(out.exchange.applied.includes('t42:rewardable(0)=0'), 'T42 pump applies updated_reward_switch -> SetChallRewardable');
  assert.equal(gs.getChallengeGrade(0), 3);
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
  // [P6-UI-26] empty inbox: receive-all is hidden and inert (@0x16bd42).
  assert.deepEqual(box.visible, ['m_pnlTouch_CloseBtn']);
  assert.ok(!box.visible.includes('m_pnlTouch_ReceiveAllBtn'));
  const all = box.tap(976, 171); // receive-all author (181,-256,310,86)
  assert.equal(all.hit, null);
  assert.deepEqual(all.intents, []);
  const done = net3.giftReceiveAll();
  assert.equal(done.result, 0, 'T40 giftbox/receiveAll @0x16bdec answers 0');
  assert.ok(done.applied.includes('t40:point=0'), 'result_point @0x7b2b80 -> [SD+0x3c] @0x199458');
  assert.ok(done.applied.includes('t40:coupons=0'));
  assert.ok(done.applied.includes('t40:expire=0'));
  assert.ok(done.skipped.includes('t40:count(0 -> no item)'), 'count>0 required @0x1994bc-c0');
  const rowed = mountRoP6PostboxMenu(F27, INFO, {
    tables: T, list: [{ id: 7, name: 'n', count: '1', days: '1일 남음' }], cash: '0',
  });
  const rowedAll = rowed.tap(976, 171);
  assert.equal(rowedAll.button, 'receive-all');
  assert.deepEqual(rowedAll.intents, [{ type: 'postbox-receive-all', task: 40 }]);
  const one = rowed.tap(999, 256);
  assert.deepEqual(one.intents, [{ type: 'postbox-receive', row: 0, id: 7, task: 39 }]);
  const got = net3.giftReceive(7, 0);
  assert.equal(got.result, 0, 'T39 giftbox/receive @0x16cb72 answers 0');
  assert.ok(got.applied.includes('t39:point=0'), 'the shared @0x199438 leg reads result_point first');
  assert.ok(got.skipped.includes('t39:count(0 -> no item)'), 'no item lands on count 0');
});
});

// --- tests/rop6-qte-geom.test.js ---
await __suiteDescribe("rop6-qte-geom", async () => {
/** P6-AS step-5 H-BA1 proofs: the QTE geometry reaches the model
 *  (BA-qte §8, AV7-confirmed well-formed — adapted to the committed
 *  spec+geom shape: surfaceW AND surfaceH ride the live surface — the
 *  model nulls unless BOTH resolve — and widgetH is a live NUMBER
 *  getter mirroring radius, 2*radius: the model takes typeof number
 *  only. Rush 5131 / release 3103 / timing 5133 / tab 3102 are all
 *  minimal [1,X,2] verdict blocks. No new reads: surface dims and the
 *  radius map are values the loop already holds.)
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };

async function bootLoop() {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  return { b, loop: createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE }) };
}
function park(loop, id) {
  loop.startBlock(id);
  let r = null;
  for (let i = 0; i < 30; i += 1) {
    r = loop.tick();
    if (r.status === 'seam') break;
  }
  assert.equal(r.status, 'seam', `block ${id} parks a verdict (${r.status})`);
  assert.ok(loop.waits().includes('qte'), `block ${id} waits qte`);
}
function qteState(loop, ticks = 5) {
  for (let i = 0; i < ticks; i += 1) loop.tick();
  return loop.verdictState().qte.state;
}

test('qte-geom: timing resolves its window from surfaceW+surfaceH (scale 100)', async () => {
  const { loop } = await bootLoop();
  park(loop, 5133); // op137 step=30 start=300 span=400
  const st = qteState(loop, 10); // PG6-30: 9-cut appear before current resolves window/scale
  assert.equal(st.scale, 100, 'letterboxed 1280 frame -> scale 100');
  assert.deepEqual(st.window, { bound: 1000, step: 30, start: 300, span: 400 }, 'roP6QteTimingScalars(30,300,400,100)');
  assert.deepEqual(st.window, roP6QteTimingScalars(30, 300, 400, 100), 'matches the committed scalar map');
});

test('qte-geom: rush resolves its rate from the live widgetH (288 -> 28.8/div)', async () => {
  const { loop } = await bootLoop();
  park(loop, 5131); // op135 rateDiv = max(10,1)
  assert.equal((await loop.qteWidgets).rush, 144, 'staged set-28 img0 lands 144 (real bytes)');
  const st = qteState(loop);
  assert.equal(st.scale, 100, 'scale resolves');
  assert.equal(st.rate, 28.799999237060547, 'f32(288/10) — widgetH 288 = 2*144 reached the model');
  assert.equal(st.rate, roP6QteFillRate(288, 10, 100), 'matches roP6QteFillRate(288,10,100)');
});

test('qte-geom: rush without widget bytes freezes (rate null, never judged, never timed out)', async () => {
  const { b, loop } = await bootLoop();
  b.assets = null; // no transport: the radius never lands (the P6-U zero-read shape)
  park(loop, 5131);
  assert.equal(await loop.qteWidgets, false, 'no loads started');
  const st = qteState(loop);
  assert.equal(st.scale, 100, 'scale still resolves (surface-held)');
  // [p6-QX2 MF1] OLD -> NEW: the unresolved widget used to read `rate 0` (a NUMBER that ran APPEAR + CURRENT into
  // a LOSE the player never earned — V-QX MF1); the device loads the widget synchronously in the element ctor
  // (LoadImgSet @0x1f44bc from Rush C1 @0x1f8af4), so the port now reads rate null and FREEZES until the bytes land.
  assert.equal(st.rate, null, 'no widgetH, no rate (nothing runs on a 0 rate anymore)');
  assert.ok(st.frozen > 0, `frozen frames counted (${st.frozen})`);
  assert.equal(st.elName, 'appear', 'APPEAR never advances without the widget');
  assert.equal(st.verdict, 0, 'nothing judged, nothing timed out (trap #4)');
});

test('qte-geom: release resolves its rate (288 -> 9.6/div)', async () => {
  const { loop } = await bootLoop();
  park(loop, 3103); // op136 rateDiv = max(30,1) (the 3103 wall)
  const got = await loop.qteWidgets;
  assert.equal(got.release, 144, 'staged set-27 img0 lands 144');
  const st = qteState(loop);
  assert.equal(st.scale, 100, 'scale resolves');
  assert.equal(st.rate, 9.600000381469727, 'f32(288/30)');
  assert.equal(st.rate, roP6QteFillRate(288, 30, 100), 'matches roP6QteFillRate(288,30,100)');
});

test('qte-geom: tab judges on the baked radius with zero reads (geom untouched)', async () => {
  const { loop } = await bootLoop();
  park(loop, 3102); // op141 tab (x 50%, y 60%, win 16)
  assert.equal(await loop.qteWidgets, false, 'tab starts no transport read (baked 75)');
  const before = qteState(loop);
  assert.equal(before.scale, null, 'tab resolves no scale (no rateOf/windowOf call — model design)');
  assert.equal(before.rate, null, 'tab resolves no rate');
  // [p6-QT] THEATER rule (QT1-tabrush.md): the ring is NOT at the surface centre — it sits at
  // (trunc(x*W/100), trunc(y*H/100)) of the 1280x768 view (op141 x 50, y 60 -> 640,460), takes touches only in
  // CURRENT (APPEAR, sprite set 29 motion 0, runs 11 frames: Base::__UpdateProc_Appear @0x1f7cd0) and judges
  // on the baked radius 75 (@0x1f8148) — still zero reads: the view is a constant, the radius is baked.
  const ringOf = () => loop.verdictState().qte.plan.find((o) => o.op === 'sprite');
  for (let i = 0; i < 60 && ringOf().state !== 'current'; i += 1) loop.tick();
  const ring = ringOf();
  assert.equal(ring.state, 'current', 'the ring left APPEAR');
  assert.deepEqual([ring.x, ring.y, ring.radius], [640, 460, 75], 'x 50% / y 60% of 1280x768; baked radius 75');
  // the old surface-centre press (640,384) is 76 from the ring centre: outside r 75, so it is judged and costs nothing
  loop.qteTouch('press', 640, 384);
  loop.tick();
  const missed = loop.verdictState().qte.state;
  assert.equal(missed.taps, 1, 'the press was judged');
  assert.equal(missed.outside, 1, '76 > 75: it hit no ring');
  assert.equal(missed.verdict, 0, 'nothing is lost by an outside press and nothing wins by itself (trap #4)');
  assert.equal(ringOf().state, 'current', 'the ring is still waiting');
  loop.qteTouch('press', ring.x, ring.y); // the published centre: dist 0 <= 75
  let r = null;
  for (let i = 0; i < 60; i += 1) {
    r = loop.tick();
    if (r.status === 'done' || r.status === 'refused') break;
  }
  assert.equal(r.status, 'done', `a press on the ring wins (${r.status})`);
  assert.equal(loop.block, 16, 'win scp 16 fires');
  assert.equal(loop.verdictState().qte, null, 'verdict consumed');
});
});

// --- tests/rop6-shop.test.js ---
await __suiteDescribe("rop6-shop", async () => {
/**
 * RoP6 (grey-city 2) hub shop screens: ShopMenu (form 30), CashShopMenu
 * (form 26), PostboxMenu (form 27) on the bridge's free economy.
 * Real gameui blobs, real SET_26/SET_07 rows, real net legs (T21/T24/T26/
 * T27/T28/T38/T40) against the in-process offline server; every behaviour
 * cites the guest binary (see src/ui/rop6/{shop,cashshop,postbox}.js).
 * Forms 26/27 are popup-frame (design = author + (640,384), EB form-37
 * precedent); form 30 is authored absolute. Tap coords below are DESIGN
 * (screen) coords with the author rect in the comment.
 * Run: node --test tests/rop6-shop.test.js
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A6 = path.join(ROOT, 'public', 'assets6');
const GUI = path.join(A6, 'blobs', 'gameui.png');
const INFO = new Uint8Array(fs.readFileSync(path.join(GUI, '0.bin')));
const F26 = new Uint8Array(fs.readFileSync(path.join(GUI, '1_25.bin')));
const F27 = new Uint8Array(fs.readFileSync(path.join(GUI, '1_26.bin')));
const F30 = new Uint8Array(fs.readFileSync(path.join(GUI, '1_29.bin')));
const T = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'xlsx.png', 'container.bin'))));

function ffds(s) {
  return [...s].filter((c) => c === '�').length;
}

function t21Items() {
  const net = createRoP6Net({ tables: T });
  const rec = net.shopStatus();
  assert.equal(rec.result, 0, 'T21 shop/status @0x175fc2 answers 0');
  return { net, rec, items: rop6CashShopItemsFromT21(rec.json) };
}

test('rop6 shop: form 30 mounts; the 8 slots are the SET_26 rows', () => {
  assert.equal(F30.length, 6248);
  const screen = mountRoP6ShopMenu(F30, INFO, { tables: T, cash: '0' });
  assert.equal(screen.formId, ROP6_SHOP_FORM_ID);
  assert.equal(screen.elements.length, 101);
  const slots = rop6ShopSlots(T);
  assert.equal(slots.length, 8);
  assert.deepEqual(slots.map((s) => s.idx), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(slots.map((s) => s.name), [
    '포인트 충전', '무료 포인트', '에피소드패키지', '쿠폰번호 입력',
    '에피소드 선택', '복장 변경', '회색 극장', '브랜드 샵',
  ]);
  assert.equal(ffds(slots.map((s) => s.name + s.desc).join('')), 0);
  assert.ok(slots[2].desc.includes('할인가'), 'package row carries the discount text');
  assert.deepEqual(slots.map((s) => s.iconSet), [333, 333, 333, 333, 333, 333, 333, 333]);
  assert.deepEqual(slots.map((s) => s.iconImg), [31, 37, 68, 34, 40, 43, 46, 49]);
  // lo16 buyKind (@0x175680): row 2 buys, the rest link. hi16 linkType
  // (@0x174cb4): 0 cashshop 1 CPA -3 dead 2 coupon 3 episode 4 costume...
  assert.deepEqual(slots.map((s) => s.buyKind), [1, 1, 0, 1, 1, 1, 1, 1]);
  assert.deepEqual(slots.map((s) => s.linkType), [0, 1, -3, 2, 3, 4, 5, 6]);
  // Hub entry (selectType 0) lands on row 0 (@0x1757f8-0e, last-match-wins).
  assert.equal(screen.selected, 0);
  assert.deepEqual(screen.visible, [
    'm_pnlTouch_Slot0', 'm_pnlTouch_Slot1', 'm_pnlTouch_Slot2', 'm_pnlTouch_Slot3',
    'm_pnlTouch_Slot4', 'm_pnlTouch_Slot5', 'm_pnlTouch_Slot6', 'm_pnlTouch_Slot7',
    'm_pnlTouch_Banner', 'm_pnlTouch_CloseBtn', 'm_pnlCashBuyBtn', 'm_pnlTouch_LinkBtn',
  ]);
});

test('rop6 shop: slot select, re-tap actions, buy popup + the dead season-pass YES', () => {
  const screen = mountRoP6ShopMenu(F30, INFO, { tables: T, cash: '777' });
  assert.equal(screen.cash, '777');
  // Slot 2 twin (867,94,198,198): first tap selects + plays the slot sound.
  const sel = screen.tap(966, 193);
  assert.equal(sel.slot, 2);
  assert.equal(sel.intents[0].type, 'shop-select');
  assert.equal(sel.intents[0].sound, 'shop_menu_item_slot', 'pc literal @0x7b1ad0 via @0x13e0d8 @0x175672');
  assert.equal(screen.selected, 2);
  assert.ok(screen.visible.includes('m_pnlTouch_BuyBtn'), 'buyKind 0 shows Buy (@0x1755a0)');
  assert.ok(!screen.visible.includes('m_pnlTouch_LinkBtn'));
  // Re-tap fires the Buy leg (@0x175686-8e): the confirm popup.
  const buy = screen.tap(966, 193);
  assert.equal(buy.intents[0].type, 'shop-popup');
  assert.equal(screen.popup.kind, 'buy-confirm');
  assert.equal(screen.popup.title, '구입 확인', 'SET_07 row 218 (content-matched)');
  assert.equal(screen.popup.body, '이 항목을 구입하시겠습니까?', 'SET_07 row 219 (content-matched)');
  // YES with shipped type -3 dispatches task 26 (full-voice buy @T 0x1c5d4c) and sets busy.
  assert.deepEqual(screen.answerPopup(true), [{ type: 'shop-buy', task: 26, slot: 2 }]);
  assert.equal(screen.busy, true);
  assert.equal(screen.popup, null);
  assert.equal(screen.settleBuy(0).type, 'shop-bought', 'NetCB clear [0x4d0] @0x174392');
  assert.equal(screen.busy, false);
  // NO closes the popup with no purchase (cbz r1 @0x174ca0).
  screen.tap(966, 193);
  assert.deepEqual(screen.answerPopup(false), [{ type: 'shop-popup-closed', kind: 'buy-confirm' }]);
  // Direct Buy-twin tap (1035,496,234,167) opens the popup too.
  const direct = screen.tap(1150, 580);
  assert.equal(direct.button, 'buy');
  assert.equal(direct.intents[0].type, 'shop-popup');
  screen.answerPopup(false);
});

test('rop6 shop: the 7 LinkBtn legs + close/banner/cashbuy coverage', () => {
  const screen = mountRoP6ShopMenu(F30, INFO, { tables: T });
  const legs = [];
  // Tap each slot twin twice (select, then re-tap = link leg @0x175696-a0).
  // Twins: row 0 (471/669/867/1065,94,198,198), row 1 (y 293).
  const twins = [
    [570, 193], [768, 193], [966, 193], [1164, 193],
    [570, 392], [768, 392], [966, 392], [1164, 392],
  ];
  twins.forEach(([x, y]) => {
    screen.tap(x, y); // select (slot 0 already selected: fires link at once)
    const t = screen.tap(x, y); // re-tap fires the action
    legs.push(t.intents[0]);
    if (screen.popup) screen.answerPopup(false); // modal popup blocks subsequent underlying taps
  });
  assert.equal(legs[0].type, 'shop-open', 'type 0 -> CashShopMenu::Create @0x180968 @0x17531c');
  assert.equal(legs[0].screen, 'cashshop');
  assert.deepEqual([legs[1].type, legs[1].name], ['shop-refused', 'shop-link-cpa-server'], 'type 1 -> CPA @0x1583dc @0x175312');
  assert.equal(legs[2].type, 'shop-popup', 'row 2 re-tap = Buy leg (buyKind 0)');
  assert.deepEqual([legs[3].type, legs[3].name], ['shop-refused', 'shop-link-coupon-webview'], 'type 2 -> WebView @0x193d24');
  assert.deepEqual([legs[4].type, legs[4].mode, legs[4].target], ['shop-close', 2, 'episode'], 'type 3 -> EpisodeMenu::Create(-1) @0x17539e');
  assert.deepEqual([legs[5].type, legs[5].mode, legs[5].target], ['shop-close', 3, 'character'], 'type 4 -> CharacterMenu::Create(0,1) @0x175394');
  assert.deepEqual([legs[6].type, legs[6].mode, legs[6].target], ['shop-close', 4, 'theater'], 'type 5 -> MistTheater via CheckClose mode 4');
  assert.deepEqual([legs[7].type, legs[7].name], ['shop-refused', 'shop-link-external'], 'type 6 -> external @0x1ed42c @0x17522a');
  // Close (0,0,116,110) -> CheckClose mode 0 -> MainMenu (hub entry from=0).
  const close = screen.tap(58, 55);
  assert.equal(close.button, 'close');
  assert.deepEqual(close.intents, [{ type: 'shop-close', mode: 0, target: 'mainmenu' }]);
  assert.equal(closeTarget({ from: 1 }, 0), 'episode', 'CheckClose [0x4c0]==1 @0x17537a');
  // Banner twin (authored shown, no bind): hit, no intent.
  const banner = screen.tap(200, 400);
  assert.equal(banner.hit, 'm_pnlTouch_Banner');
  assert.deepEqual(banner.intents, []);
  // H-AS7a: the Buy/Link twins share one rect; only the shown one wins.
  assert.equal(screen.tap(1150, 580).button, 'link', 'slot 7 selected -> Link wins, hidden Buy never');
  // PG6-06: Form 30 anchored via rop6AdjustFormTree moves m_pnlCashBuyBtn to
  // (1200, 688, 80, 80), uncovering it from Close (0, 0, 116, 110).
  const cashBuyEl = screen.elements.find((e) => e.name === 'm_pnlCashBuyBtn');
  assert.deepEqual(cashBuyEl.rect, { x: 1200, y: 688, w: 80, h: 80 });
  const cashBuyTap = screen.tap(1240, 728);
  assert.equal(cashBuyTap.button, 'cashbuy', 'CashBuyBtn (1200,688) opens cashshop');
  assert.deepEqual(cashBuyTap.intents, [{ type: 'shop-open', screen: 'cashshop' }]);
  assert.equal(screen.tap(40, 40).button, 'close', 'Close remains at top-left');
  assert.deepEqual(ROP6_SHOP_REFUSALS.map((r) => r.name), [
    'shop-link-cpa-server', 'shop-link-coupon-webview', 'shop-link-external',
    'shop-slot-marks-unmapped', 'shop-cost-unmapped',
  ]);
});

test('rop6 cashshop: form 26 mounts the bridge T21 catalog at price text', () => {
  assert.equal(F26.length, 4360);
  const { net, rec, items } = t21Items();
  assert.equal(rec.json.result_point, 0, 'fresh server cash (server+0x40)');
  assert.equal(items.length, 5, 'IAP_TABLE 5 x 0x38 @0x44e198');
  assert.deepEqual(items.map((i) => i.idx), [0, 1, 2, 3, 4]);
  assert.deepEqual(items.map((i) => i.amount), [3000, 10000, 30000, 50000, 80000]);
  assert.deepEqual(items.map((i) => i.bonus), [0, 0, 1500, 3500, 8000]);
  assert.deepEqual(items.map((i) => i.priceText), ['3300원', '11000원', '33000원', '55000원', '88000원']);
  assert.deepEqual(items.map((i) => i.pid), [
    'myst2.local.points.3000', 'myst2.local.points.10000', 'myst2.local.points.30000',
    'myst2.local.points.50000', 'myst2.local.points.80000',
  ]);
  assert.equal(ffds(items.map((i) => i.priceText).join('')), 0);
  const screen = mountRoP6CashShopMenu(F26, INFO, { tables: T, items, cash: '0' });
  assert.equal(screen.formId, ROP6_CASHSHOP_FORM_ID);
  assert.equal(screen.elements.length, 69);
  assert.equal(screen.visible.length, 10, '5 buy twins + close/coupon/freecash/help/subnotice');
  assert.ok(!screen.visible.includes('m_pnlTouch_PurchaseRestoreBtn'), 'restore hidden: no txn data @0x17f8b5');
  const t0 = rop6CashShopSlotTexts(T, items[0]);
  assert.equal(t0.name, '3000개', 'fmt SET_07 row 78, composed');
  assert.equal(t0.nameComposed, 'amount+count-suffix');
  assert.equal(t0.bonus, '', 'slot 0 has no bonus');
  assert.equal(rop6CashShopSlotTexts(T, items[2]).bonus, '+1500');
  assert.equal(t0.price, '3300원', 'bridge price_text verbatim');
  assert.equal(net.server.state.cash, 0);
});

test('rop6 cashshop: a real press+release buys; cash follows the server (saturates at 1e9)', () => {
  const { net, items } = t21Items();
  const screen = mountRoP6CashShopMenu(F26, INFO, { tables: T, items, cash: String(net.server.state.cash) });
  // Slot-0 buy twin author (-505,-167,191,293) -> design (135,217): press+release -> T27 intent.
  const tap = screen.tap(230, 363);
  assert.equal(tap.slot, 0);
  assert.equal(tap.button, 'buy');
  const buy0 = tap.intents[0];
  assert.equal(buy0.type, 'cashshop-buy');
  assert.equal(buy0.slot, 0);
  assert.equal(buy0.pid, 'myst2.local.points.3000');
  assert.equal(buy0.amount, 3000);
  assert.equal(buy0.bonus, 0);
  assert.equal(buy0.task, 27);
  // The IAP exchange: T27 begin (txn id) -> T28 end (grant), price 0.
  const first = runRoP6CashShopBuy(net, 0, items);
  assert.equal(first.bought.result, 0);
  assert.equal(first.bought.txn, '0', 'first txn id 0: +0xc2c zero-alloc @0x225220');
  assert.equal(first.bought.grant, 3000, 'grant = amount+bonus @0x225394');
  assert.equal(first.bought.cash, 3000);
  assert.equal(net.server.state.cash, 3000, 'server+0x40 moved');
  assert.equal(net.sd.point, 3000, 'T28 readPoint lands in the mirror');
  assert.deepEqual(first.tail, { type: 'cashshop-refused', name: 'cashshop-account-register-server' });
  const second = runRoP6CashShopBuy(net, 2, items);
  assert.equal(second.bought.txn, '1');
  assert.equal(second.bought.grant, 31500);
  assert.equal(net.server.state.cash, 34500);
  // The shipped free design: the CASH fn tails answer PRICE 0 (@0x11c4da).
  const server = createRoP6OfflineServer();
  const body = server.request('https://vip-myst2-gs.433live.kr:12011/fn', 'fn=BuyCash2&dealid=3').body;
  assert.ok(body.includes('"PRICE":"0"'), `free mint is shipped bytes: ${body.slice(0, 80)}`);
  // The saturating cap (server+0x40): the bridge stores min(cash+grant,
  // 1e9) — w9 = 0x3B9ACA00 @0x2253c8/@0x2253cc, cmp @0x2253d8 + csel min
  // @0x2253dc — so the player never sees above 1,000,000,000. (EA's CAP999
  // line is handed the exact 1-line fix; this test pins clamping + the
  // bridge-max bound, which hold under either constant.)
  assert.equal(ROP6_CASHSHOP_CASH_CAP, 1000000000, 'bridge truth: stored max is 1e9, not 999,999,999');
  net.server.state.cash = 999999000;
  const capped = runRoP6CashShopBuy(net, 4, items);
  assert.ok(capped.bought.cash <= 1000000000, 'saturated: never above the bridge max');
  assert.ok(capped.bought.cash > 999999000, 'saturated: the grant still landed, clamped');
  assert.ok(capped.bought.grant < 88000, '88000 grant was clamped by the cap');
  assert.throws(() => runRoP6CashShopBuy(net, 9, items), /rop6-cashshop-unknown-slot/);
  assert.deepEqual(ROP6_CASHSHOP_REFUSALS.map((r) => r.name), [
    'cashshop-coupon-webview', 'cashshop-cpa-server', 'cashshop-restore-billing', 'cashshop-account-register-server',
  ]);
});

test('rop6 cashshop: coupon/freecash/help/restore/subnotice/close + hidden-twin rule', () => {
  const { items } = t21Items();
  const screen = mountRoP6CashShopMenu(F26, INFO, { tables: T, items, cash: '0' });
  // Design coords = author + (640,384).
  assert.deepEqual(screen.tap(380, 568).intents, [{ type: 'cashshop-refused', name: 'cashshop-coupon-webview' }], 'coupon (-509,128,492,113) -> WebView @0x193d24');
  assert.equal(screen.tap(380, 568).button, 'coupon');
  assert.deepEqual(screen.tap(875, 568).intents, [{ type: 'cashshop-refused', name: 'cashshop-cpa-server' }], 'freecash (-20,128,510,113) -> CPA @0x1583dc');
  assert.deepEqual(screen.tap(1088, 172).intents, [{ type: 'cashshop-help' }], 'help (406,-253,84,82) -> Tutorial::Run @0x1548b8');
  // Restore is anchored to bottom-center (349,700,567,68) via PG6-06 and
  // is hidden until restorePending (H-AS7a bit15 rule @0x10f2f4).
  assert.equal(screen.tap(600, 730).hit, null, 'hidden restore never matches');
  const over = screen.tap(400, 420);
  assert.equal(over.slot, 1);
  assert.equal(over.button, 'buy');
  assert.equal(screen.tap(170, 160).button, 'close', 'close (-528,-273,123,102)');
  assert.deepEqual(screen.tap(170, 160).intents, [{ type: 'cashshop-close' }], 'close -> owner callback @0x17ffc0');
  const sub = screen.tap(1066, 648);
  assert.equal(sub.hit, 'm_pnlTouch_SubScriptionNotice', 'subnotice (373,245,107,38), no Btn suffix');
  assert.deepEqual(sub.intents, [], 'no bind: dead twin');
  // With a pending transaction the restore twin shows and refuses billing.
  const restoring = mountRoP6CashShopMenu(F26, INFO, { tables: T, items, cash: '0', restorePending: true });
  const rtap = restoring.tap(600, 730);
  assert.equal(rtap.button, 'restore');
  assert.deepEqual(rtap.intents, [{ type: 'cashshop-refused', name: 'cashshop-restore-billing' }]);
  // Busy swallows buys ([0x391] cbnz @0x17ffea / [0x394] ldrb @0x17ffec).
  screen.setBusy(true);
  assert.deepEqual(screen.tap(230, 363).intents, []);
  screen.setBusy(false);
});

test('rop6 postbox: form 27 mounts; T38 lists gift_count 0 and the screen closes', () => {
  assert.equal(F27.length, 1176);
  const net = createRoP6Net({ tables: T });
  const list = net.giftList();
  assert.equal(list.result, 0, 'T38 giftbox/list @0x16d130 answers 0');
  assert.equal(list.json.result.count, 0, 'bridge serves no gifts');
  assert.deepEqual(list.json.result.list, []);
  const screen = mountRoP6PostboxMenu(F27, INFO, { tables: T, list: [], cash: String(net.server.state.cash) });
  assert.equal(screen.formId, ROP6_POSTBOX_FORM_ID);
  assert.equal(screen.elements.length, 21);
  assert.equal(screen.empty, true);
  assert.deepEqual(screen.visible, ['m_pnlTouch_CloseBtn']);
  assert.ok(!screen.visible.includes('m_pnlTouch_ReceiveAllBtn'), 'P6-UI-26: empty inbox hides receive-all');
  const texts = rop6PostboxTexts(T);
  assert.equal(texts.title, '우편함', 'SET_07 row 79 (content-matched)');
  assert.equal(texts.bottom, '우편함의 선물은 보관 기한이 지나면 자동으로 삭제됩니다.', 'row 80');
  assert.equal(texts.empty, '우편함이 비어 있습니다.', 'row 81');
  assert.equal(texts.receiveTitle, '우편물 수령 ', 'row 86');
  assert.equal(ffds(texts.title + texts.bottom + texts.empty), 0);
  // Receive-all author (181,-256,310,86) -> design (821,128): hidden/inert
  // while the inbox is empty (@0x16bd42).
  const all = screen.tap(976, 171);
  assert.equal(all.hit, null, 'empty inbox never receive-alls');
  assert.deepEqual(all.intents, []);
  const done = net.giftReceiveAll();
  assert.equal(done.result, 0, 'T40 giftbox/receiveAll @0x16bdec answers 0');
  // The row-receive twin stays hidden with no rows (H-AS7a; anchored at 932,222,135,68).
  const hidden = screen.tap(999, 256);
  assert.equal(hidden.hit, null, 'hidden receive twin never wins');
  // Close author (-528,-273,123,122) -> design (112,111): owner callback [0x250] @0x16c8ae.
  const close = screen.tap(170, 170);
  assert.equal(close.button, 'close');
  assert.deepEqual(close.intents, [{ type: 'postbox-close' }]);
  // Busy swallows taps ([0x23d] @0x16bd76/@0x16c628).
  screen.setBusy(true);
  assert.deepEqual(screen.tap(976, 171).intents, []);
  screen.setBusy(false);
  // One synthetic row pins the pure row-receive intent shape (the bridge
  // never feeds rows, so this path is unit-only, flagged here).
  const rowed = mountRoP6PostboxMenu(F27, INFO, { tables: T, list: [{ id: 7, name: 'n', count: '1', days: '1일 남음' }], cash: '0' });
  const rowedAll = rowed.tap(976, 171);
  assert.equal(rowedAll.button, 'receive-all', 'a non-empty inbox arms the receive-all twin');
  assert.deepEqual(rowedAll.intents, [{ type: 'postbox-receive-all', task: 40 }]);
  assert.deepEqual(rowed.tap(999, 256).intents, [{ type: 'postbox-receive', row: 0, id: 7, task: 39 }]);
});

test('rop6 shop screens: paint plans carry device sets + texts; only placed art is real', async () => {
  const shop = mountRoP6ShopMenu(F30, INFO, { tables: T, cash: '34500' });
  const plan = planRoP6ShopMenu(shop, { texts: { topGuide: '구입할 항목을 선택하세요.', cost: '' } });
  assert.ok(plan.some((o) => o.op === 'bg'));
  const skins = plan.filter((o) => o.op === 'sprite' && o.set === 333);
  assert.ok(skins.length >= 8 + 8, `${skins.length} set-333 sprites planned (skin + slots + icons)`);
  assert.ok(skins.every((o) => o.art === 'real'), 'PG6-24: staged set-333 sprites emit real');
  assert.ok(plan.some((o) => o.op === 'text' && o.name === 'm_pnlNotice_Name' && o.text === '포인트 충전'));
  assert.ok(plan.some((o) => o.op === 'imageNumber' && o.name === 'm_pnlCashPoint' && o.set === 112 && o.baseImg === 2 && o.value === '34500'));
  assert.ok(plan.some((o) => o.op === 'banner' && o.assetRoute === 'ea-banner-bytes'));
  assert.equal(plan.filter((o) => o.op === 'twin').length, shop.visible.length);
  // D3: the plan consumes served banner names when present (concrete names
  // shaped by the SET_07 rows 140-147 patterns; the bridge serves none, so
  // this half is fed pattern-derived names, flagged synthetic-served).
  const s7 = T.sheets.SET_07;
  const dv7 = new DataView(s7.rows.buffer, s7.rows.byteOffset, s7.rows.byteLength);
  const pat = (row) => getRoP6Text(T, dv7.getUint32(row * s7.stride, true)).replace('%d', '1');
  const named = planRoP6ShopMenu(shop, { texts: {}, banners: [pat(141), pat(143)] });
  const bannerOp = named.find((o) => o.op === 'banner');
  assert.equal(bannerOp.art, 'named');
  assert.deepEqual(bannerOp.names, ['shop_1.png', 'shop_left_1.png']);
  const unnamed = planRoP6ShopMenu(shop, { texts: {}, banners: [] });
  assert.equal(unnamed.find((o) => o.op === 'banner').art, 'stand-in', 'empty list keeps the flagged stand-in');
  // Real art where the staged tree ships it: 333/0-1 only.
  const manifest = JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8'));
  const loader = createRop6AssetLoader({ manifest, fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel))) });
  const art = {
    get(set, frame) {
      return null;
    },
  };
  try {
    const img = await loader.loadImage(333, 1);
    let n = 0;
    for (let i = 3; i < img.rgba.length; i += 4) if (img.rgba[i] !== 0) n += 1;
    assert.ok(n > 1000, `333/1 ships pixels (${n})`);
    art.get = (set, frame) => (set === 333 && frame === 1 ? { pixels: n } : null);
  } catch {
    assert.fail('333/1 must ship (LeftFrame, measured 200x75)');
  }
  const real = planRoP6ShopMenu(shop, { art, texts: {} });
  assert.equal(real.find((o) => o.name === 'm_sgLeftFrame').art, 'real');
  // Cashshop + postbox plans: texts + twins + PG6-06 zero origin + PG6-24 real sprites (243/676/244 staged).
  const { items } = t21Items();
  const cash = mountRoP6CashShopMenu(F26, INFO, { tables: T, items, cash: '3000' });
  assert.deepEqual(cash.origin, { x: 0, y: 0 }, 'PG6-06: Form 26 anchored to screen coords');
  const cplan = planRoP6CashShopMenu(cash, { tables: T, texts: { title: '포인트 구입하기' } });
  assert.ok(cplan.some((o) => o.op === 'text' && o.text === '포인트 구입하기'), 'title row 77');
  // Real T21 cards from trace clips. Names row 78, prices, native bonus glyphs and tag gating per slot.
  const cardNames = ['3000개', '10000개', '30000개', '50000개', '80000개'];
  const cardPrices = ['3300원', '11000원', '33000원', '55000원', '88000원'];
  const cardNameClips = [
    { x: 145, y: 228, w: 167, h: 35 }, { x: 345, y: 228, w: 167, h: 35 },
    { x: 543, y: 228, w: 167, h: 35 }, { x: 744, y: 228, w: 167, h: 35 },
    { x: 944, y: 228, w: 167, h: 35 },
  ];
  const cardPriceClips = [
    { x: 163, y: 448, w: 135, h: 35 }, { x: 363, y: 448, w: 135, h: 35 },
    { x: 561, y: 448, w: 135, h: 35 }, { x: 762, y: 448, w: 135, h: 35 },
    { x: 962, y: 448, w: 135, h: 35 },
  ];
  const cardBonusClips = [null, null,
    { x: 554, y: 394, w: 70, h: 24 }, { x: 755, y: 394, w: 70, h: 24 },
    { x: 955, y: 394, w: 70, h: 24 }];
  const cardImageData = [32, 35, 38, 41, 44];
  const skinSlotOf = (name) => {
    const el = cash.elements.find((e) => e.name === name);
    assert.ok(el, `missing Form 26 element ${name}`);
    return roP6ElementSkin(F26, el.offset).slots[1];
  };
  for (let i = 0; i < 5; i += 1) {
    const at = (name) => cplan.find((o) => o.name === name);
    const expectedOrder = [
      `m_pnlSlot${i}_NameText`, `m_sgSlot${i}_Image`,
      ...(items[i].bonus > 0 ? [`m_sgSlot${i}_BonusBG`, `m_pnlSlot${i}_BonusText`] : []),
      `m_sgSlot${i}_BuyBtn`, `m_pnlSlot${i}_BuyBtnText`,
      ...(items[i].badge & 1 ? [`m_sgSlot${i}_BonusTag`] : []),
    ];
    assert.deepEqual(
      cplan.filter((o) => o.name?.startsWith(`m_pnlSlot${i}_`) || o.name?.startsWith(`m_sgSlot${i}_`)).map((o) => o.name),
      expectedOrder, `slot ${i} op order`,
    );
    const cardName = at(`m_pnlSlot${i}_NameText`);
    assert.equal(cardName.op, 'text');
    assert.equal(cardName.text, cardNames[i]);
    assert.deepEqual(cardName.rect, cardNameClips[i]);
    assert.deepEqual(cardName.clip, cardNameClips[i]);
    const cardPrice = at(`m_pnlSlot${i}_BuyBtnText`);
    assert.equal(cardPrice.op, 'text');
    assert.equal(cardPrice.text, cardPrices[i]);
    assert.deepEqual(cardPrice.rect, cardPriceClips[i]);
    assert.deepEqual(cardPrice.clip, cardPriceClips[i]);
    assert.equal(at(`m_sgSlot${i}_Image`).set, 243);
    assert.equal(at(`m_sgSlot${i}_Image`).frame, 1, `slot ${i} image uses steady local frame 1`);
    assert.equal(skinSlotOf(`m_sgSlot${i}_Image`).set, 243);
    assert.equal(skinSlotOf(`m_sgSlot${i}_Image`).data, cardImageData[i], `slot ${i} image local slot 1 maps to data ${cardImageData[i]}`);
    assert.equal(at(`m_sgSlot${i}_BuyBtn`).set, 243);
    assert.equal(at(`m_sgSlot${i}_BuyBtn`).frame, 1, `slot ${i} BuyBtn uses steady local frame 1`);
    assert.equal(skinSlotOf(`m_sgSlot${i}_BuyBtn`).set, 243);
    assert.equal(skinSlotOf(`m_sgSlot${i}_BuyBtn`).data, 9, `slot ${i} BuyBtn local slot 1 maps to data 9`);
    if (items[i].bonus > 0) {
      const expectedBonus = `+${items[i].bonus}`;
      const cardBonus = at(`m_pnlSlot${i}_BonusText`);
      assert.equal(cardBonus.op, 'imageNumber');
      assert.equal(cardBonus.set, 312);
      assert.equal(cardBonus.baseImg, 13);
      assert.deepEqual(cardBonus.charMap, { '+': 12, c: 11 });
      assert.equal(cardBonus.value, expectedBonus);
      assert.equal(cardBonus.glyphText, `${expectedBonus}c`);
      assert.equal(cardBonus.align, 0x12);
      assert.equal(cardBonus.alpha, 100);
      assert.deepEqual(cardBonus.rect, cardBonusClips[i]);
      assert.deepEqual(cardBonus.clip, cardBonusClips[i]);
      assert.equal(at(`m_sgSlot${i}_BonusBG`).set, 243);
      assert.equal(at(`m_sgSlot${i}_BonusBG`).frame, 1, `slot ${i} BonusBG uses steady local frame 1`);
      assert.equal(skinSlotOf(`m_sgSlot${i}_BonusBG`).set, 243);
      assert.equal(skinSlotOf(`m_sgSlot${i}_BonusBG`).data, 3, `slot ${i} BonusBG local slot 1 maps to data 3`);
    } else {
      assert.equal(at(`m_pnlSlot${i}_BonusText`), undefined, `slot ${i} has no bonus text`);
      assert.equal(at(`m_sgSlot${i}_BonusBG`), undefined, `slot ${i} has no BonusBG`);
    }
    if (items[i].badge & 1) {
      assert.equal(at(`m_sgSlot${i}_BonusTag`).set, 243);
      assert.equal(at(`m_sgSlot${i}_BonusTag`).frame, 1, `slot ${i} BonusTag uses steady local frame 1`);
      assert.equal(skinSlotOf(`m_sgSlot${i}_BonusTag`).set, 243);
      assert.equal(skinSlotOf(`m_sgSlot${i}_BonusTag`).data, 50, `slot ${i} BonusTag local slot 1 maps to data 50`);
    } else {
      assert.equal(at(`m_sgSlot${i}_BonusTag`), undefined, `slot ${i} has no BonusTag`);
    }
  }
  assert.ok(cplan.filter((o) => o.op === 'sprite').every((o) => o.art === 'real'));
  // Popup-frame rects land on-screen (anchored form, exact zoom-100 THEATER bypass).
  const twin0 = cplan.find((o) => o.op === 'twin' && o.name === 'm_pnlTouch_Slot0_BuyBtn');
  assert.deepEqual(twin0.rect, { x: 134, y: 216, w: 191, h: 292 });
  const post = mountRoP6PostboxMenu(F27, INFO, { tables: T, list: [], cash: '0' });
  assert.deepEqual(post.origin, { x: 0, y: 0 }, 'PG6-06: Form 27 anchored to screen coords');
  const ptexts = rop6PostboxTexts(T);
  const pplan = planRoP6PostboxMenu(post, { texts: ptexts });
  assert.ok(pplan.some((o) => o.op === 'text' && o.text === '우편함이 비어 있습니다.'));
  assert.ok(pplan.filter((o) => o.op === 'sprite').every((o) => o.art === 'real'));
});
});

// --- tests/rop6-spritestate.test.js ---
await __suiteDescribe("rop6-spritestate", async () => {
/** P6-VPF sprite steady-art tables: 7-slot reads + slot-1 steady + the NextCut stepper. */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const blob = (n) => new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png', `1_${n}.bin`)));
const set = (n) => parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'sprite.png', `1_${n}.bin`))), n);
const F17 = blob(16);
const F4 = blob(3);
const F29 = blob(28);
const F33 = blob(32);
const F3 = blob(2);

test('rop6 spritestate: 7-slot reads match the record bytes (u32 = data<<16|set)', () => {
  assert.deepEqual(roP6SpriteSlots7(F17, 272), [
    { set: 73, data: 1 }, { set: 73, data: 0 }, { set: 73, data: 2 },
    { set: 0xffff, data: 0xffff }, { set: 73, data: 3 },
    { set: 0xffff, data: 0xffff }, { set: 0xffff, data: 0xffff },
  ]);
  assert.deepEqual(roP6SpriteSlots7(F17, 320).slice(0, 5), [
    { set: 73, data: 5 }, { set: 73, data: 4 }, { set: 73, data: 6 },
    { set: 0xffff, data: 0xffff }, { set: 73, data: 7 },
  ]);
  assert.deepEqual(roP6SpriteSlots7(F17, 932).slice(0, 2), [
    { set: 0xffff, data: 0xffff }, { set: 72, data: 0 },
  ]);
  assert.deepEqual(roP6SpriteSlots7(F4, 248).slice(0, 3), [
    { set: 9, data: 1 }, { set: 9, data: 0 }, { set: 9, data: 2 },
  ]);
  assert.deepEqual(roP6SpriteSlots7(F29, 464).slice(0, 2), [{ set: 326, data: 11 }, { set: 326, data: 10 }]);
  assert.deepEqual(roP6SpriteSlots7(F29, 112).slice(0, 2), [{ set: 326, data: 1 }, { set: 326, data: 0 }]);
  assert.deepEqual(roP6SpriteSlots7(F29, 580).slice(0, 2), [{ set: 326, data: 7 }, { set: 326, data: 6 }]);
  assert.deepEqual(roP6SpriteSlots7(F33, 496).slice(0, 2), [{ set: 394, data: 10 }, { set: 394, data: 9 }]);
  assert.deepEqual(roP6SpriteSlots7(F33, 412).slice(0, 2), [{ set: 394, data: 13 }, { set: 394, data: 12 }]);
  assert.deepEqual(roP6SpriteSlots7(F33, 612).slice(0, 2), [{ set: 394, data: 20 }, { set: 394, data: 19 }]);
  assert.deepEqual(roP6SpriteSlots7(F3, 372).slice(0, 2), [{ set: 12, data: 4 }, { set: 12, data: 3 }]);
  assert.throws(() => roP6SpriteSlots7(F17, F17.length), /rop6-spritestate-oob/);
});

test('rop6 spritestate: state->slot follows the ChangeState tbb (0/1/2/3+5/4)', () => {
  assert.deepEqual(roP6SpriteSteadyAt(F17, 272, 0), { set: 73, data: 1 });
  assert.deepEqual(roP6SpriteSteadyAt(F17, 272, 1), { set: 73, data: 0 });
  assert.deepEqual(roP6SpriteSteadyAt(F17, 272, 4), { set: 73, data: 3 });
  assert.deepEqual(roP6SpriteSteadyAt(F17, 320, 0), { set: 73, data: 5 });
  assert.deepEqual(roP6SpriteSteadyAt(F17, 320, 1), { set: 73, data: 4 });
  assert.ok(roP6SpriteSteadyAt(F17, 272, 3).refusal, 'slot 3 is none -> named refusal');
  assert.ok(roP6SpriteSteadyAt(F17, 272, 9).refusal, 'state 9 -> named refusal');
});

test('rop6 spritestate VPF3: every visible menu sprite rests at state 1 (no tap history)', () => {
  assert.deepEqual(roP6MenuRowSteady(0, 0), { sprite: 'Act', set: 73, state: 1, data: 4 });
  assert.deepEqual(roP6MenuRowSteady(3, 0), { sprite: 'NoAct', set: 76, state: 1, data: 0 });
  assert.deepEqual(roP6MenuRowSteady(2, 2), { sprite: 'Act', set: 75, state: 1, data: 4 });
  assert.deepEqual(roP6MenuRowSteady(0, 2), { sprite: 'NoAct', set: 73, state: 1, data: 0 });
  assert.deepEqual(roP6MenuChromeSteady(), {
    bg: { set: 70, state: 1, data: 0 },
    cancel: { set: 71, state: 1, data: 0 },
    sel: { set: 72, state: 1, data: 0 },
  });
  assert.throws(() => roP6MenuRowSteady(5, 0), /rop6-spritestate-menu-mode/);
});

test('rop6 spritestate VPF3: the stepper matches NextCut tick-for-tick on every loop data', () => {
  // Closed-form pins: cut k shows for duration[k]+1 ticks; tick 0 = cut 0.
  assert.equal(roP6CutAtTick([{ duration: 0 }], 999), 0, 'single-cut datas never move');
  const durs = (ds) => ds.map((d) => ({ duration: d }));
  assert.deepEqual([0, 1, 2, 8, 9, 17, 18, 19].map((t) => roP6CutAtTick(durs([0, 0, 0, 0, 0, 0, 0, 0, 0]), t)), [0, 1, 2, 8, 0, 8, 0, 1]);
  assert.deepEqual([0, 20, 21, 23, 24, 28, 29, 31, 32].map((t) => roP6CutAtTick(durs([20, 2, 4, 2]), t)), [0, 0, 1, 1, 2, 2, 3, 3, 0]);
  assert.deepEqual([0, 59, 60, 61, 133, 134].map((t) => roP6CutAtTick(durs([59, ...Array(37).fill(1)]), t)), [0, 0, 1, 1, 37, 0]);
  assert.throws(() => roP6CutAtTick([], 0), /rop6-spritestate-no-cuts/);
  assert.throws(() => roP6CutAtTick(durs([0]), -1), /rop6-spritestate-tick/);
  // Cross-validation against the independent NextCut port on every VPF loop + single.
  const datas = [[72, 0], [9, 0], [326, 10], [326, 0], [326, 6], [394, 9], [394, 19], [394, 6], [84, 18], [84, 22], [73, 0], [73, 4], [70, 0], [71, 0], [394, 12], [12, 3]];
  for (const [sn, dn] of datas) {
    const sd = set(sn).spriteDatas[dn];
    const period = sd.cuts.reduce((a, c) => a + c.duration + 1, 0);
    let st = freshRoP6Anim(dn);
    assert.equal(roP6CutAtTick(sd.cuts, 0), st.cutIdx, `${sn}:${dn} tick 0`);
    for (let t = 1; t <= period * 2 + 3; t += 1) {
      st = describeRoP6NextCut(sd, st).state;
      assert.equal(roP6CutAtTick(sd.cuts, t), st.cutIdx, `${sn}:${dn} tick ${t}`);
    }
  }
});

test('rop6 spritestate VPF3: cut parts pin the device slot-1 frames (blob truth)', () => {
  const s73 = set(73);
  assert.deepEqual(roP6CutParts(s73, 0, 0), { frame: 0, cut: 0, parts: [{ image: 0, dx: -4, dy: 0, link: 0 }, { image: 2, dx: 41, dy: 77, link: 0 }] });
  assert.deepEqual(roP6CutParts(s73, 4, 500), { frame: 20, cut: 0, parts: [{ image: 1, dx: -4, dy: 0, link: 0 }, { image: 3, dx: 41, dy: 77, link: 0 }] });
  assert.deepEqual(roP6CutParts(set(70), 0, 0).parts.map((p) => [p.image, p.dx, p.dy]), [[0, 0, 0], [0, 0, 192], [0, 0, 384], [0, 0, 576], [0, 0, 768]]);
  assert.deepEqual(roP6CutParts(set(71), 0, 7).parts.map((p) => [p.image, p.dx, p.dy]), [[0, -4, 0], [1, 25, 10]]);
  const ch0 = roP6CutParts(set(9), 0, 0);
  assert.equal(ch0.frame, 0);
  assert.deepEqual(ch0.parts, [{ image: 0, dx: -180, dy: 0, link: 0 }, { image: 25, dx: -2, dy: 0, link: 0 }]);
  const cl0 = roP6CutParts(set(326), 10, 0);
  assert.equal(cl0.frame, 77);
  assert.equal(cl0.parts.length, 3, 'the close cut-0 carries its glow part');
  assert.deepEqual(roP6CutParts(set(394), 9, 15), { frame: 111, cut: 15, parts: [{ image: 5, dx: 0, dy: 0, link: 106 }] });
  assert.equal(roP6CutParts(set(394), 19, 0).frame, 183);
  assert.equal(roP6CutParts(set(394), 19, 60).parts.length, 3, 'the logo shine joins at cut 1');
  assert.deepEqual([roP6CutParts(set(84), 18, 0).frame, roP6CutParts(set(84), 18, 26).frame], [61, 63]);
  assert.equal(roP6CutParts(set(72), 0, 9).frame, 9);
  assert.throws(() => roP6CutParts(s73, 99, 0), /rop6-spritestate-no-data/);
});

test('rop6 spritestate VPF3: choice/backlog/title/popup steady tables (slot 1)', () => {
  assert.deepEqual(roP6ChoiceRowSteady(), { set: 9, state: 1, data: 0 });
  assert.deepEqual(roP6BacklogCloseSteady(), { set: 326, state: 1, data: 10 });
  assert.deepEqual(roP6BacklogFrameSteady(), { set: 326, state: 1, data: 0 });
  assert.deepEqual(roP6BacklogVoiceSteady(), { set: 326, state: 1, data: 6 });
  assert.deepEqual(roP6TitlePromptSteady(), {
    notice: { set: 394, state: 1, data: 9 },
    credit: { set: 394, state: 1, data: 12 },
  });
  assert.deepEqual(roP6PopupOkSteady(), { set: 12, state: 1, data: 3 });
});
});

// --- tests/rop6-spritetap.test.js ---
await __suiteDescribe("rop6-spritetap", async () => {
/** P6-AS step-5 H-BC1 proofs: the session lists exactly the
 *  device-hittable sprites (BC-sprite-taps + AV6 gate 30/30, re-derived).
 *
 *  The device dispatches touches to type 3 (Sprite) AND type 4 (Trigger) —
 *  both share EventableBase's event lane verbatim (vtbl words 25/26 =
 *  0x1ad579/0x1ad58d identical @0x933b58/@0x933be0, re-read this round;
 *  IsHasEvent = bit12 @0x1ad57c AND sn>=0 @0x1ad584-86; Base::HitTest =
 *  -1 stub @0x1acf54). Of 279 firing sprites, 44 ship no cut-0 area, so
 *  Sprite::HitTest @0x1adfd4 returns -1 for every tap: device-untappable,
 *  pinned in ROP6_SPRITE_NEVER_HIT, never listed, uid-tap refused.
 *  Census rule (own code, reducer + AH areas fn, no BC-owned code):
 *  firing (bit12 + sn>=0) + !frameDraw + set ships + cut-0 area rects > 0.
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };
const rd = (p) => new Uint8Array(fs.readFileSync(p));

const SLM_DIR = path.join(ASSETS6, 'blobs', 'slm.png');
const SPRITE_DIR = path.join(ASSETS6, 'blobs', 'sprite.png');
const SLM_BY_UID = new Map();
for (const f of fs.readdirSync(SLM_DIR)) {
  if (!/^1_\d+\.bin$/.test(f)) continue;
  const raw = fs.readFileSync(path.join(SLM_DIR, f));
  if (raw.length > 0x10) SLM_BY_UID.set(raw.readUInt16LE(0x0e), new Uint8Array(raw));
}
const SET_CACHE = new Map();
function spriteSet(setNo) {
  if (!SET_CACHE.has(setNo)) {
    try { SET_CACHE.set(setNo, parseRoP6SpriteSet(rd(path.join(SPRITE_DIR, `1_${setNo}.bin`)), setNo)); }
    catch { SET_CACHE.set(setNo, null); }
  }
  return SET_CACHE.get(setNo);
}
function slmIndex() {
  const dv = new DataView(rd(path.join(SLM_DIR, '0.bin')).buffer);
  const n = dv.getUint32(0, true);
  const ids = [];
  for (let i = 0; i < n; i += 1) ids.push(dv.getUint32(4 + i * 4, true));
  return { n, ids };
}

function spriteCensus() {
  const { n, ids } = slmIndex();
  let firing = 0; let exact = 0; let runtime = 0; let frameDraw = 0; let setMissing = 0;
  const never = [];
  const firingIds = new Set();
  for (let i = 0; i < n; i += 1) {
    const p = parseRoP6Field(rd(path.join(SLM_DIR, `1_${i}.bin`)), ids[i]);
    for (const c of p.children) {
      if (c.type !== 3 || c.scriptNum === null) continue;
      if ((c.flags & 0x1000) === 0 || c.scriptNum < 0) continue;
      firing += 1;
      firingIds.add(`${ids[i]}:${c.uid}`);
      if (c.frameDraw) { frameDraw += 1; continue; }
      const set = spriteSet(c.setNo);
      if (!set) { setMissing += 1; continue; }
      const areas = roP6FieldSpriteAreas(
        { kind: 'sprite', frameDraw: false, setNo: c.setNo, motion: c.motion, real: { x: 0, y: 0 } },
        new Map([[c.setNo, set]]), 100);
      if (areas.rects.length === 0) { never.push(`${ids[i]}:${c.uid}`); continue; }
      if (areas.approx === 'runtime-frame') runtime += 1;
      else exact += 1;
    }
  }
  const key = (s) => { const [f, u] = s.split(':').map(Number); return f * 100000 + u; };
  never.sort((a, b) => key(a) - key(b));
  return { n, firing, exact, runtime, frameDraw, setMissing, never, firingIds };
}

test('spritetap: own census re-derives 279 firing = 195 exact + 40 runtime-frame + 44 never-hit', () => {
  const c = spriteCensus();
  assert.equal(c.n, 542, '0.bin u32@0');
  assert.equal(c.firing, 279, 'bit12 AND sn>=0');
  assert.equal(c.exact, 195, 'single-cut rows with a cut-0 area');
  assert.equal(c.runtime, 40, 'multi-cut rows, exact for the drawn frame');
  assert.equal(c.frameDraw, 0, 'bit8 clear on every firing sprite');
  assert.equal(c.setMissing, 0, 'every firing sprite set ships');
  assert.deepEqual(c.never, [...ROP6_SPRITE_NEVER_HIT], 'the pinned never-hit set re-derives exactly');
});

test('spritetap: the session lists exactly the 248 eligible sprites (235 cut-0 + 13 op122/124-activated); triggers unchanged (2245)', () => {
  const { n, ids } = slmIndex();
  const listedSprites = new Set();
  let triggers = 0;
  for (let i = 0; i < n; i += 1) {
    const rec = rop6FieldRecord(rd(path.join(SLM_DIR, `1_${i}.bin`)), ids[i]);
    const p = parseRoP6Field(rd(path.join(SLM_DIR, `1_${i}.bin`)), ids[i]);
    for (const o of rec.objects) {
      // match on (uid, scriptNo): uids collide across kinds (field 86 ships
      // trigger uid2/sn20 at 268 AND sprite uid2/sn-1 at 1512 — only the
      // trigger lists, first in table order like the device walk @0x1aaf58).
      const c = p.children.find((k) => k.uid === o.uid && k.scriptNum === o.scriptNo);
      if (c && c.type === 3) listedSprites.add(`${ids[i]}:${o.uid}`);
      else triggers += 1;
    }
  }
  const DYNAMIC_HIT = new Set([
    '6:14', '7:18', '71:15', '71:17', '93:11', '94:19', '95:12',
    '232:16', '241:12', '250:16', '260:6', '260:7', '285:12',
  ]);
  const permNeverHit = new Set(ROP6_SPRITE_NEVER_HIT.filter((k) => !DYNAMIC_HIT.has(k)));
  const c = spriteCensus();
  const expectSprites = new Set([...c.firingIds].filter((k) => !permNeverHit.has(k)));
  assert.equal(listedSprites.size, 248, `session lists 248 eligible sprites (235 cut-0 + 13 dynamic, got ${listedSprites.size})`);
  assert.deepEqual([...listedSprites].sort(), [...expectSprites].sort(), 'listed == firing minus the 31 permanently never-hit sprites');
  assert.equal(triggers, 2245, `trigger lane unchanged (${triggers})`);
});

test('spritetap: map 69 lists uid2 (sn 20) + uid3 (sn 30); permanently never-hit uid refuses', async () => {
  const rec = rop6FieldRecord(SLM_BY_UID.get(69), 69);
  assert.equal(rec.band, 69000, 'u32@+0x20');
  const byUid = new Map(rec.objects.map((o) => [o.uid, o.scriptNo]));
  assert.equal(byUid.get(2), 20, 'uid2 sprite fires sn 20');
  assert.equal(byUid.get(3), 30, 'uid3 trigger still fires sn 30');
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  loop.loadFieldBytes(SLM_BY_UID.get(69), 69);
  const tap = loop.fieldTap({ objectId: 2 });
  assert.equal(tap.refusal, undefined, `uid2 tap refuses: ${tap.refusal}`);
  assert.equal(tap.fired, 69020, '20 + band 69000 (RunEventScript @0x1aca80 -> @0x177990)');
  loop.loadFieldBytes(SLM_BY_UID.get(8), 8);
  const no = loop.fieldTap({ objectId: 3 });
  assert.ok(no.refusal, 'permanently never-hit 8:3 stays unfireable (unknown-object refusal)');
});

const CORPUS = decodeRoP6File(
  rd(path.join(ASSETS6, 'blobs', 'script000.png', 'container.bin')),
  { decompress: (p) => decompressLzmaAlone(p) });
const BY_ID = new Map();
for (const c of CORPUS.chunks) for (const b of c.blocks) BY_ID.set(b.id, b);
const u32 = (a) => (a[0] | (a[1] << 8) | (a[2] << 16) | (a[3] << 24)) >>> 0;

test('spritetap: chain links pinned in script bytes (69020 -var6-> 69028 -bit247-> 69029 -g21[110,150)-> op72(70))', () => {
  const b20 = BY_ID.get(69020);
  const legs = b20.commands.filter((c) => c.op === 3).map((c) => u32(c.args));
  assert.ok(legs.includes(69028), '69020 op3 -> 69028 ships');
  const cmds = b20.commands;
  const at = cmds.findIndex((c) => c.op === 3 && u32(c.args) === 69028);
  const gate = cmds[at - 1];
  assert.equal(gate.op, 11, 'the 69028 leg is elif-gated');
  assert.equal(gate.args[2] | (gate.args[3] << 8), 6, '... on var6');
  assert.equal(gate.args[4] | (gate.args[5] << 8), 22, '... == (subop 22)');
  assert.equal(gate.args[6] | (gate.args[7] << 8), 1, '... == 1');
  const b28 = BY_ID.get(69028);
  assert.ok(b28.commands.some((c) => c.op === 3 && u32(c.args) === 69029), '69028 op3 -> 69029 ships');
  const b29 = BY_ID.get(69029);
  const op72 = b29.commands.filter((c) => c.op === 72);
  assert.equal(op72.length, 1, 'one op72 in 69029');
  assert.equal(op72[0].args[0] | (op72[0].args[1] << 8), 70, 'ChangeMap(70,-1)');
  const conds = b29.commands.filter((c) => c.op === 10 || c.op === 11);
  assert.deepEqual(
    conds.map((c) => [c.args[2] | (c.args[3] << 8), c.args[4] | (c.args[5] << 8), c.args[6] | (c.args[7] << 8)]),
    [[21, 21, 150], [21, 21, 110]],
    'IF g21>=150 / ELIF g21>=110 (op72 lives in the [110,150) leg)');
  const rst = BY_ID.get(69002).commands.find((c) => c.op === 22);
  assert.equal(rst.args[0] | (rst.args[1] << 8), 21, '69002 assigns global[21]');
  assert.equal(u32([rst.args[4], rst.args[5], rst.args[6], rst.args[7]]), 0, '... = 0 (reset)');
  for (const [id, add] of [[69203, 90], [69201, 45]]) {
    const acc = BY_ID.get(id).commands.find((c) => c.op === 20);
    assert.equal(acc.args[0] | (acc.args[1] << 8), 21, `${id} adds to global[21]`);
    assert.equal(u32([acc.args[8], acc.args[9], acc.args[10], acc.args[11]]), add, `... += ${add}`);
  }
  let setters257 = 0; let setters247 = 0;
  for (const c of CORPUS.chunks) for (const b of c.blocks) for (const cm of b.commands) {
    if (cm.op !== 195) continue;
    const a = cm.args;
    for (let k = 0; a[k] !== undefined && a[k + 1] !== undefined; k += 2) {
      const v = (a[k] | (a[k + 1] << 8)) | 0;
      if (v === 65535) break;
      if (((v << 16) >> 16) === 257) setters257 += 1;
      if (((v << 16) >> 16) === 247) setters247 += 1;
    }
  }
  assert.ok(setters257 > 0, 'bit 257 has natural setters (prior play)');
  assert.ok(setters247 > 0, 'bit 247 has natural setters (69041-49)');
});

test('spritetap: LIVE — uid2 tap opens the op72(70) chain to map 70 hub 70000', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  const mapEvents = [];
  const drive = () => {
    for (let i = 0; i < 30000; i += 1) {
      const r = loop.tick();
      for (const e of loop.events()) {
        if (e.k === 'map') {
          mapEvents.push(e.args?.[0]);
          const bb = SLM_BY_UID.get(e.args?.[0]);
          if (bb) loop.loadFieldBytes(bb, e.args?.[0]);
        }
      }
      const waits = loop.waits();
      if (waits.includes('choice')) loop.answerChoice(0);
      if (waits.includes('text')) loop.advanceText();
      else if (waits.includes('printpopup')) loop.resolvePrintPopup();
      else if (waits.includes('itempop')) loop.closePopup();
      if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') return r;
    }
    assert.fail('drive timed out');
    return null;
  };
  for (const acc of [69203, 69201]) { // g21 = 90 + 45 = 135 (bit247 clear -> the adds run)
    loop.startBlock(acc);
    const r = drive();
    assert.equal(r.status, 'done', `accumulator ${acc} drains (${r.status})`);
  }
  b.gameSwitch.setSwitchEvent(257, 1); // prior play (ladder var6)
  b.gameSwitch.setSwitchEvent(247, 1); // prior play (69028 IF)
  loop.loadFieldBytes(SLM_BY_UID.get(69), 69);
  const tap = loop.fieldTap({ objectId: 2 });
  assert.equal(tap.fired, 69020, 'the tap fires 69020 (its sole entry)');
  const r = drive();
  assert.equal(r.status, 'done', `chain drains (${r.status})`);
  assert.ok(mapEvents.includes(70), `op72(70) executed (map events ${JSON.stringify(mapEvents)})`);
  assert.equal(loop.block, 70000, 'map 70 shows and its hub fires');
  const path = loop.crossState().path;
  assert.ok(path.includes('field-tap:2:69020'), 'cross log opens with the uid2 tap');
  assert.ok(path.includes('map-first:70000'), 'cross log ends with map 70 hub fire');
});
});

// --- tests/rop6-summary.test.js ---
await __suiteDescribe("rop6-summary", async () => {
/**
 * RoP6 (회색도시 2) Summary screen (gap G3) — story recaps per episode.
 * Real SET_18 rows, real switch bits, real form-19 bytes; every behaviour
 * cites the guest binary (see src/ui/rop6/summary.js + the CB record).
 * Run: node --test tests/rop6-summary.test.js
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A6 = path.join(ROOT, 'public', 'assets6');
const T = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'xlsx.png', 'container.bin'))));

const ffds = (s) => [...s].filter((ch) => ch === '\uFFFD').length; // decode-based: compare the real char, count must be exact
const setBit = (pool, idx) => { pool[idx >> 3] |= 1 << (7 - (idx & 7)); }; // MSB-first @0x1501aa

function makeCtx(w = 1280, h = 768) {
  const ink = new Uint8Array(w * h);
  return {
    ink, texts: [],
    setFill() {},
    fillRect(x, y, rw, rh) {
      const x0 = Math.max(0, Math.trunc(x));
      const y0 = Math.max(0, Math.trunc(y));
      const x1 = Math.min(w, Math.ceil(x + rw));
      const y1 = Math.min(h, Math.ceil(y + rh));
      for (let yy = y0; yy < y1; yy += 1) for (let xx = x0; xx < x1; xx += 1) ink[yy * w + xx] = 1;
    },
    text(str, x, y, rw, rh) {
      this.texts.push(String(str));
      this.fillRect(x, y, Math.min(rw, 40), Math.min(rh, 12));
    },
    drawImage(art, x, y, rw, rh) { this.fillRect(x, y, rw, rh); void art; },
  };
}
const inkPx = (ctx) => ctx.ink.reduce((a, b) => a + b, 0);

test('rop6 summary: SET_18 decodes to 222 typed rows; page fmt is SET_07 row 20', () => {
  const s = T.sheets.SET_18;
  assert.equal(s.count, 222);
  assert.equal(s.stride, 16);
  const dv = new DataView(s.rows.buffer, s.rows.byteOffset, s.rows.byteLength);
  const perEpi = [0, 0, 0, 0, 0, 0];
  let minImg = Infinity;
  let maxImg = -Infinity;
  let empty = 0;
  for (let r = 0; r < s.count; r += 1) {
    const epi = dv.getUint16(r * 16, true);
    assert.ok(epi <= 5, `row ${r} epi ${epi} passes the u16<=5 gate @0x157a54-5a`);
    perEpi[epi] += 1;
    const img = dv.getInt16(r * 16 + 2, true);
    if (img < minImg) minImg = img;
    if (img > maxImg) maxImg = img;
    for (const slot of [1, 2, 3]) {
      const t = getRoP6Text(T, dv.getUint32(r * 16 + slot * 4, true));
      if (!t.length) empty += 1;
      assert.equal(ffds(t), 0, `row ${r} slot ${slot} UTF-8 clean`);
    }
  }
  assert.deepEqual(perEpi, [21, 29, 27, 44, 49, 52]);
  assert.equal(empty, 0);
  assert.ok(minImg >= 0 && maxImg > minImg);
  // Page fmt: [[Xls]+0x18]+0x50 = SET_07 row 20 (stride 4); `ldr r1,[r3,#0x50]` @0x156b10.
  const s7 = T.sheets.SET_07;
  const d7 = new DataView(s7.rows.buffer, s7.rows.byteOffset, s7.rows.byteLength);
  const off = d7.getUint32(20 * s7.stride, true);
  assert.equal(off, 205545);
  const fmt = getRoP6Text(T, off);
  assert.deepEqual([...fmt].map((c) => c.codePointAt(0)), [0x25, 0x64, 0xbd80, 0x20, 0x25, 0x2e, 0x32, 0x64, 0x2e]);
});

test('rop6 summary: anchor legs reproduce the native math on shipped bytes', () => {
  const P = { w: 1280, h: 768 };
  // Inputs here are the leg's already-stored rects (at zoom 100 the
  // Construct bypass stores authored values raw, negatives included).
  assert.deepEqual(rop6AnchorAdjustPanel({ x: -639, y: -196, w: 368, h: 384 }, P, 0x44), { x: 1, y: 188, w: 368, h: 384 }); // prev twin @2392
  assert.deepEqual(rop6AnchorAdjustPanel({ x: 285, y: -196, w: 355, h: 384 }, P, 0x44), { x: 925, y: 188, w: 355, h: 384 }); // next twin @2424
  assert.deepEqual(rop6AnchorAdjustPanel({ x: -191, y: 21, w: 356, h: 35 }, P, 0x40).x, 449); // top text @1760
  assert.deepEqual(rop6AnchorAdjustPanel({ x: 0, y: 166, w: 98, h: 63 }, P, 0x80).x, 1182); // bookmark right
  assert.deepEqual(rop6AnchorAdjustPanel({ x: 259, y: 35, w: 760, h: 100 }, P, 0x08).y, 633); // body bottom
  assert.deepEqual(rop6AnchorAdjustPanel({ x: 317, y: 217, w: 640, h: 35 }, P, 0x08).y, 516); // quote bottom
  assert.deepEqual(rop6AnchorAdjustPanel({ x: -500, y: 12, w: 1000, h: 21 }, P, 0x48), { x: 140, y: 735, w: 1000, h: 21 }); // scrollpage
  assert.deepEqual(rop6AnchorAdjustPanel({ x: -4, y: 0, w: 135, h: 106 }, P, 0x00), { x: -4, y: 0, w: 135, h: 106 }); // cancel stays
  // Form 2's oversized anonymous panel @76 exercises a negative centre
  // numerator: (1280 + 1 - 1380) / 2 truncates to -49, not -50.
  assert.deepEqual(rop6AnchorAdjustPanel({ x: -49, y: -4, w: 1380, h: 254 }, P, 0x78),
    { x: -49, y: 518, w: 1380, h: 254 });
  // Round-10 legs on shipped rows from sibling CF forms (same engine fn).
  assert.deepEqual( // 0x90 x-snap: form-15 item name @404, r8=400
    rop6AnchorAdjustPanel({ x: 157, y: 365, w: 723, h: 45 }, P, 0x90, { r8: 400, r7: 0 }),
    { x: 400, y: 365, w: 723, h: 45 },
  );
  assert.deepEqual( // 0x77 true-centre no-op: form-3 popback parent @104
    rop6AnchorAdjustPanel({ x: 118, y: 122, w: 1045, h: 525 }, P, 0x77), { x: 118, y: 122, w: 1045, h: 525 },
  );
  assert.deepEqual( // 0x88 right-bottom: form-2 skip twin @868
    rop6AnchorAdjustPanel({ x: 0, y: 0, w: 100, h: 53 }, P, 0x88), { x: 1180, y: 715, w: 100, h: 53 },
  );
  assert.deepEqual( // 0x01 h-fill: form-29 scroll body @332 under its 662-tall parent, r7=9
    rop6AnchorAdjustPanel({ x: 0, y: 9, w: 34, h: 644 }, { w: 34, h: 662 }, 0x01, { r8: 0, r7: 9 }),
    { x: 0, y: 9, w: 34, h: 644 },
  );
  assert.deepEqual( // 0x80 with nonzero x: form-29 scrollbar @228 (the CB 2x term is refused)
    rop6AnchorAdjustPanel({ x: 14, y: 21, w: 34, h: 662 }, P, 0x80), { x: 1232, y: 21, w: 34, h: 662 },
  );
  assert.throws(() => rop6AnchorAdjustPanel({ x: 0, y: 0, w: 8, h: 8 }, P, 0x60), /rop6-anchor-leg-unreached/);
});

test('rop6 summary: mount opens the last tab on its last node (Appear @0x157858)', () => {
  const pool = new Uint8Array(63);
  setBit(pool, 0); setBit(pool, 1); // epi 0 rows
  setBit(pool, 21); setBit(pool, 22); setBit(pool, 23); // epi 1 rows (21..49)
  assert.equal(rop6SummaryBitGet(pool, 0), 1);
  assert.equal(rop6SummaryBitGet(pool, 2), 0);
  assert.equal(rop6SummaryBitGet(pool, -1), -1); // idx<0 guard: `cmp #0` @0x152698 + `blt` @0x1526a0
  assert.ok(rop6SummaryHasValid(pool, 222));
  assert.ok(!rop6SummaryHasValid(new Uint8Array(63), 222));
  const scr = mountRoP6SummaryScreen({ tables: T, pool, maxEpi: 1 });
  assert.equal(scr.tabCount(), 2); // clamp(maxEpi+1) @0x157982-8e
  assert.equal(scr.tab(), 1); // last tab @0x1578a2-8b0
  assert.deepEqual(scr.nodes(), [21, 22, 23]); // ascending unlocked @0x157a36-5a
  assert.equal(scr.sel(), 2); // last node @0x1578ca-8dc
  assert.equal(scr.page(), '2부 03.'); // sprintf(fmt, tab+1, sel+1): fmt @0x156b10, call @0x156b12-2c
  for (const f of [scr.title(), scr.quote(), scr.body()]) {
    assert.ok(f.length > 0);
    assert.equal(ffds(f), 0);
  }
  assert.ok(scr.imageSet() >= 0); // s16 row+2 for LoadImgSet @0x157374
});

test('rop6 summary: tab taps switch / hide / refuse exactly like the device', () => {
  const pool = new Uint8Array(63);
  setBit(pool, 0); setBit(pool, 21);
  const scr = mountRoP6SummaryScreen({ tables: T, pool, maxEpi: 1 });
  assert.deepEqual(scr.tapTab(6).refusal, 'rop6-summary-tab-oob'); // `cmp #5; bhi` @0x1577ec
  assert.deepEqual(scr.tapTab(1).why, 'same-tab'); // head no-op @0x15771c-2e
  assert.deepEqual(scr.tapTab(4).why, 'tab-hidden'); // Show(0) @0x1579f8-10
  const r = scr.tapTab(0);
  assert.equal(r.kind, 'tab');
  assert.equal(scr.tab(), 0);
  assert.equal(scr.sel(), 0); // ChangeSelectedNode(0,1) after rebuild
  assert.equal(scr.page(), '1부 01.');
  const empty = mountRoP6SummaryScreen({ tables: T, pool: new Uint8Array(63), maxEpi: 0 });
  assert.equal(empty.tab(), 0); // one tab, zero nodes
  assert.equal(empty.sel(), -1); // ChangeSelectedNode(-1,1) clears @0x156a8a
  assert.equal(empty.page(), '');
});

test('rop6 summary: scroll hold steps nodes over 9-frame ticks, clamps at ends', () => {
  const pool = new Uint8Array(63);
  for (const r of [21, 22, 23, 24]) setBit(pool, r);
  const scr = mountRoP6SummaryScreen({ tables: T, pool, maxEpi: 1 });
  assert.equal(scr.sel(), 3); // Appear opens the LAST node @0x1578ca-8dc
  assert.deepEqual(rop6SummaryWindow(0, 4), { first: 0, last: 1 }); // GetDrawItemIndex @0x19cdb5
  assert.deepEqual(rop6SummaryWindow(2, 4), { first: 1, last: 3 });
  assert.equal(rop6SummaryWindow(0, 0), null);
  assert.equal(rop6SummaryRestX0(0, 4), 0);
  assert.equal(rop6SummaryRestX0(2, 4), -542);
  assert.equal(scr.appear(), 0); // DeltaFrame starts at 0 (__Appear @0x15793e)
  assert.equal(scr.pressScroll(-1).why, 'appear'); // gated until [0x2a8]>99 @0x156912
  for (let i = 0; i < 10; i += 1) scr.tick(); // Init(0,100,10): +10/frame
  assert.equal(scr.appear(), 100);
  assert.equal(scr.pressScroll(-1).arm, 1); // prev arms [0x298]=1: CheckArea==1 @0x156920
  const t1 = scr.tick();
  assert.equal(t1.kind, 'glide-start'); // arm starts the 9-frame glide @0x19e5cd
  assert.equal(scr.sel(), 3); // the cursor commits at glide END, not at arm time
  for (let i = 0; i < 8; i += 1) scr.tick();
  const tEnd = scr.tick(); // 9th frame: commit + scroll-end sound intent @0x19d10c
  assert.equal(tEnd.kind, 'ticked');
  assert.equal(scr.sel(), 2);
  assert.equal(tEnd.sound, 'rop6-summary-scrollend-unresolved');
  scr.tick(); // hold re-arms (arm persists until release): next glide starts
  assert.equal(scr.sel(), 2); // ...but has not committed yet
  for (let i = 0; i < 9; i += 1) scr.tick();
  assert.equal(scr.sel(), 1);
  scr.releaseScroll(); // the 0-store heads @0x15690e/@0x15693a
  assert.equal(scr.scrollArm(), 0);
  scr.tick();
  assert.equal(scr.sel(), 1); // disarmed: no motion
  const btns = scr.scrollButtons();
  assert.deepEqual(btns.prev, { shown: true, state: 1 }); // VPF3: shown = slot 1 (ProcessTick @0x246e7a)
  assert.deepEqual(btns.next, { shown: true, state: 1 });
  scr.pressScroll(-1);
  for (let i = 0; i < 11; i += 1) scr.tick();
  assert.equal(scr.sel(), 0);
  scr.pressScroll(-1);
  scr.tick();
  assert.deepEqual(scr.scrollButtons().prev, { shown: false, state: 2 }); // end leg @0x156bb2
});

test('rop6 summary: point taps hit tabs, twins, cancel; start/continue stay dead', () => {
  const pool = new Uint8Array(63);
  setBit(pool, 0); setBit(pool, 21);
  const scr = mountRoP6SummaryScreen({ tables: T, pool, maxEpi: 1 });
  const t0 = scr.tap(1200, 180); // tab 0 twin (1182,166,98,63)
  assert.equal(t0.cell, 'tab0');
  assert.equal(t0.kind, 'tab');
  // Tab 2's twin (1182,309,98,63) is hidden (tabCount 2) so the tap falls
  // through to the scroll-next twin beneath it (bit15 gate @0x1bd546).
  const th = scr.tap(1200, 330);
  assert.equal(th.cell, 'next');
  const pv = scr.tap(100, 300); // prev twin (2,189,368,384)
  assert.equal(pv.cell, 'prev');
  const nx = scr.tap(1000, 300); // next twin (925,189,355,384)
  assert.equal(nx.cell, 'next');
  const cc = scr.tap(50, 50); // cancel twin (-3,0,135,106)
  assert.deepEqual([cc.kind, cc.to], ['close', 'mainmenu']); // Create(0) @0x191096
  const emb = mountRoP6SummaryScreen({ tables: T, pool, maxEpi: 1, mode: 'embedded' });
  assert.equal(emb.tap(50, 50).to, 'parent'); // Create(1) @0x178dbe
  const dead = scr.tap(600, 450); // start/continue rect (hidden)
  assert.equal(dead.kind, 'none'); // stubs @0x155e71-7d, no shower
  assert.equal(scr.tap(700, 700).kind, 'none');
});

test('rop6 summary: paint plans real content; pixels land; blank fails', async () => {
  const pool = new Uint8Array(63);
  for (const r of [21, 22, 23]) setBit(pool, r);
  const scr = mountRoP6SummaryScreen({ tables: T, pool, maxEpi: 1 });
  const plan = planRoP6Summary(scr);
  assert.equal(plan.tabs.filter((t) => t.shown).length, 2);
  assert.ok(plan.tabs[1].active);
  assert.equal(plan.texts.length, 4);
  assert.ok(plan.texts.every((t) => t.str.length > 0 && t.color === ROP6_SUMMARY_TEXT_COLORS[t.role]));
  assert.ok(plan.film.length >= 1 && plan.film.length <= 3); // [sel-1, sel+1]
  assert.ok(plan.film.some((f) => f.scale === 100));
  const ctx = makeCtx();
  const res = paintRoP6Summary(ctx, plan, { get: () => null });
  assert.ok(res.texts === 4 && res.frames === plan.film.length && res.fills > 0);
  assert.ok(inkPx(ctx) > 20000, `ink landed (${inkPx(ctx)} px)`);
  assert.ok(ctx.texts.some((t) => t.includes('부 0'))); // page string painted
  // Empty pool: no texts, no frames — a blank buffer FAILS the ink bar.
  const empty = mountRoP6SummaryScreen({ tables: T, pool: new Uint8Array(63), maxEpi: 0 });
  const ectx = makeCtx();
  const eres = paintRoP6Summary(ectx, planRoP6Summary(empty), { get: () => null });
  assert.equal(eres.texts, 0);
  assert.equal(eres.frames, 0);
  assert.ok(inkPx(ectx) < inkPx(ctx), 'empty screen paints strictly less ink');
  // Refusals never throw.
  assert.deepEqual(await loadRoP6SummaryArt(-1, async () => null), { refusal: 'rop6-summary-art-bad-set:-1' });
  assert.deepEqual(await loadRoP6SummaryArt(790, null), { refusal: 'rop6-summary-art-no-loader' });
  assert.ok((await loadRoP6SummaryArt(99999, async () => { throw new Error('nope'); })).refusal.includes('rop6-summary-art-missing'));
  // Real art through the real loader: the first epi-1 node set ships pixels.
  const manifest = JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8'));
  const loader = createRop6AssetLoader({ manifest, fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel))) });
  const art = await loadRoP6SummaryArt(scr.imageSet(), loader.loadImage);
  assert.ok(!art.refusal, `art refusal: ${art.refusal}`);
  assert.ok(art.opaquePx > 1000, `set ${art.set}/0 opaque ${art.opaquePx}`);
});

test('rop6 summary: zoom-100 scale; no CF panel align needs a refused leg', () => {
  for (const v of [0, 21, 98, 356, 1000, 1144, 1280]) {
    assert.equal(rop6ZoomScale100(v), v); // zoom 1.0 stores authored coordinates raw
  }
  for (const v of [-639, -500, -191, -4, -1]) {
    // [P6-B003 audit codex A-01] zoom 1.0 is INSIDE the Construct bypass
    // band (0.99999f..1.00001f, pool 0x3f7fff58/0x3f800054 in both guest
    // builds), so negatives store RAW too (-639 -> -639, not -638); the
    // old trunc(v+0.5) pins missed the bypass branch (@0x242abe raw stores).
    assert.equal(rop6ZoomScale100(v), v);
  }
  const seen = new Set();
  for (const fi of [1, 2, 5, 6, 14, 15, 18, 28, 30, 39, 40]) { // every CF form
    const bytes = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', `1_${fi}.bin`)));
    const form = parseRoP6Form(bytes, { formIndex: fi });
    const adj = rop6AdjustFormTree(form, bytes); // throws on a refused leg
    assert.ok(adj.size > 0);
    const walk = (cs) => {
      for (const c of cs) {
        if (c.kindName === 'Panel' || c.kind === 8) seen.add(bytes[c.offset + 0x15]);
        if (c.children) walk(c.children);
      }
    };
    walk(form.children);
  }
  for (const a of seen) { // none fires a keep-2 quarter leg
    const xk = (a >> 4) & 3; const yk = a & 3;
    const xm = (a >> 6) & 3; const ym = (a >> 2) & 3;
    assert.ok(!(xk === 2 && xm !== 0), `align 0x${a.toString(16)} fires x keep-2`);
    assert.ok(!(yk === 2 && ym !== 0), `align 0x${a.toString(16)} fires y keep-2`);
  }
});

test('rop6 summary: tree adjust reproduces the baked runtime rects from form-19 bytes', () => {
  const bytes = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '1_18.bin')));
  const form = parseRoP6Form(bytes, { formIndex: 18 });
  const adj = rop6AdjustFormTree(form, bytes);
  const at = (off) => {
    const r = adj.get(off);
    return { x: r.x, y: r.y, w: r.w, h: r.h };
  };
  assert.deepEqual(at(276), { ...ROP6_SUMMARY_RECTS.cutin }); // film BG
  assert.deepEqual(at(2360), { ...ROP6_SUMMARY_RECTS.cutinTouch });
  assert.deepEqual(at(2392), { ...ROP6_SUMMARY_RECTS.scrollPrev });
  assert.deepEqual(at(2424), { ...ROP6_SUMMARY_RECTS.scrollNext });
  assert.deepEqual(at(2712), { ...ROP6_SUMMARY_RECTS.cancel });
  assert.deepEqual(at(1760), { ...ROP6_SUMMARY_RECTS.page });
  assert.deepEqual(at(1792), { ...ROP6_SUMMARY_RECTS.title });
  assert.deepEqual(at(1824), { ...ROP6_SUMMARY_RECTS.body });
  assert.deepEqual(at(1856), { ...ROP6_SUMMARY_RECTS.quote });
  assert.deepEqual(at(1888), { ...ROP6_SUMMARY_RECTS.scrollPage });
  [560, 760, 960, 1160, 1360, 1560].forEach((off, i) => {
    assert.deepEqual(at(off), { ...ROP6_SUMMARY_RECTS.tabs[i] }, `tab ${i} panel @${off}`);
  });
  [2456, 2488, 2520, 2552, 2584, 2616].forEach((off, i) => {
    assert.deepEqual(at(off), { ...ROP6_SUMMARY_RECTS.tabs[i] }, `tab ${i} twin @${off}`);
  });
});

test('rop6 summary: DeltaFrame ramps 0->100 in 10 ticks; easing window sums exact', () => {
  const df = rop6DeltaFrameInit(0, 100, 10); // __Appear @0x15793e
  assert.equal(df.rate, 10);
  const seen = [];
  for (let i = 0; i < 10; i += 1) { rop6DeltaFrameUpdate(df); seen.push(rop6DeltaFrameDisplay(df)); }
  assert.deepEqual(seen, [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
  const out = rop6DeltaFrameInit(100, 0, 10); // __Disappear @0x156894
  for (let i = 0; i < 10; i += 1) rop6DeltaFrameUpdate(out);
  assert.equal(rop6DeltaFrameDisplay(out), 0);
  const win = rop6ScrollEasingWindow([1, 1, 1, 1, 1, 1, 1, 1, 1], 155, 155 / 9);
  assert.equal(win.length, 9);
  assert.equal(win.reduce((a, b) => a + b, 0), 155); // the @0x1563ec-@0x1563f2 correction
  assert.ok(win.every((v) => v >= 16 && v <= 18)); // near-uniform under a uniform scale
  assert.throws(() => rop6ScrollEasingWindow([1, 2], 9, 1), /nine weights/);
});

// [p6-VPF] F3: the mode paint plan — chrome blobs, film stills, four strings.
test('rop6 summary VPF: ops plan pins blobs, stills and theater text styles', () => {
  const pool = new Uint8Array(63);
  setBit(pool, 0); setBit(pool, 1);
  setBit(pool, 21); setBit(pool, 22); setBit(pool, 23);
  const scr = mountRoP6SummaryScreen({ tables: T, pool, maxEpi: 1, mode: 'embedded' });
  assert.equal(scr.tabCount(), 2);
  assert.equal(scr.tab(), 1); // __Appear opens the last tab on its last node
  const { ops, refused } = planRoP6SummaryPaint(scr);
  assert.deepEqual(refused, []);
  const blobs = ops.filter((o) => o.t === 'blob');
  const byName = new Map(blobs.map((o) => [o.name, o]));
  // Chrome at the anchored origins (cascade-verified this round).
  assert.deepEqual([byName.get('filmBg').off, byName.get('filmBg').x, byName.get('filmBg').y], [228, 0, 112]);
  assert.deepEqual([byName.get('topBg').off, byName.get('topBg').x, byName.get('topBg').y], [428, 368, 0]);
  assert.deepEqual([byName.get('bottomBg').off, byName.get('bottomBg').x, byName.get('bottomBg').y], [512, 178, 597]);
  assert.deepEqual([byName.get('bookmarkBg').off, byName.get('bookmarkBg').x, byName.get('bookmarkBg').y], [344, 1174, 160]);
  assert.equal(byName.get('cancel').off, 2256);
  // Tabs: only tabCount painted; active Act, the rest NoAct.
  assert.equal(byName.get('tab1Act').off, ROP6_SUMMARY_CHROME.tabs[1].act);
  assert.equal(byName.get('tab0NoAct').off, ROP6_SUMMARY_CHROME.tabs[0].noAct);
  assert.ok(!byName.has('tab2NoAct') && !byName.has('tab5NoAct'));
  // Stills: the window's sets at the fit boxes (byte-proven frames).
  const stills = ops.filter((o) => o.t === 'still');
  assert.ok(stills.length >= 1 && stills.length <= 3);
  assert.ok(stills.every((o) => o.rectProof === 'byte' && o.set >= 790 && o.set <= 1801));
  const sel = stills.find((o) => o.w === 512 && o.h === 384);
  assert.ok(sel, 'the selected node fills the 512x384 fit box');
  // Scroll: sel is last -> prev shown state 1, next hidden.
  assert.deepEqual([byName.get('scrollPrev').state, byName.has('scrollNext')], [1, false]);
  // Texts: centered, theater slots + colors + align 0x12.
  const texts = new Map(ops.filter((o) => o.t === 'text').map((o) => [o.area, o]));
  assert.equal(texts.size, 4);
  // EFont split: SetNOLFontColor words are outline inks (shadow,
  // channel-swapped); the glyph fill is the default white.
  assert.deepEqual([texts.get('title').x, texts.get('title').y, texts.get('title').slot, texts.get('title').mode, texts.get('title').color],
    [449 + 178, 58 + 22, 0, 0x12, 0xffffffff]);
  assert.deepEqual([texts.get('page').slot, texts.get('page').mode, texts.get('page').color], [1, 0x12, 0xffffffff]);
  assert.deepEqual([texts.get('quote').slot, texts.get('quote').mode, texts.get('quote').color], [1, 0x12, 0xffffffff]);
  assert.deepEqual([texts.get('body').slot, texts.get('body').mode, texts.get('body').color], [1, 0x12, 0xffffffff]);
  assert.equal(texts.get('title').str, scr.title());
  // The style table matches the immediates (page 0x1a738c, title 0x1a7334,
  // quote 0x1a7284, body 0x1a72dc).
  assert.deepEqual({ ...ROP6_SUMMARY_TEXT_STYLE.title }, { slot: 0, align: 0x12 });
});

// [p6-VPF] F3: the painter — populated inks, gaps refuse, empty is blank.
test('rop6 summary VPF: painter inks every layer; gaps refuse, never throw', () => {
  const pool = new Uint8Array(63);
  setBit(pool, 0); setBit(pool, 21); setBit(pool, 22);
  const scr = mountRoP6SummaryScreen({ tables: T, pool, maxEpi: 1, mode: 'embedded' });
  const plan = planRoP6SummaryPaint(scr);
  const calls = [];
  const target = {
    text: (str, x, y, o) => { calls.push(['text', str, x, y, o.color, o.slot]); },
    still: (set, x, y, w, h) => { calls.push(['still', set, x, y, w, h]); },
    blitBlob: (off, x, y, o) => { calls.push(['blob', off, x, y, o.state]); },
  };
  const art = { still: (set) => (set >= 0 ? { w: 512, h: 384 } : null), blob: () => ({}) };
  const r = paintRoP6SummaryPlan(plan, target, art);
  assert.deepEqual(r.refused, []);
  assert.ok(r.painted.text === 4 && r.painted.still > 0 && r.painted.blob > 0);
  const titleCall = calls.find((c) => c[0] === 'text' && c[1] === scr.title());
  assert.deepEqual([titleCall[2], titleCall[3], titleCall[4], titleCall[5]], [627, 80, 0xffffffff, 0]);
  // Missing art refuses by name; texts survive.
  const r2 = paintRoP6SummaryPlan(plan, target, { still: () => null, blob: () => null });
  assert.ok(r2.refused.some((x) => x.startsWith('rop6-summary-still-missing-')));
  assert.ok(r2.refused.includes('rop6-summary-blob-missing-228'));
  assert.equal(r2.painted.text, 4);
  // Empty pool: no stills, no texts (a blank buffer fails).
  const empty = mountRoP6SummaryScreen({ tables: T, pool: new Uint8Array(63), maxEpi: 0 });
  const r3 = paintRoP6SummaryPlan(planRoP6SummaryPaint(empty), target, art);
  assert.equal(r3.painted.text, 0);
  assert.equal(r3.painted.still, 0);
  assert.ok(r3.refused.includes('rop6-summary-empty-text-title'));
  // Garbage ops never throw.
  const r4 = paintRoP6SummaryPlan({ ops: [null, { t: 'bogus' }, { t: 'text' }] }, target, art);
  assert.equal(r4.painted.skipped, 3);
});
});
