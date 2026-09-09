/** Pack-6 (회색도시 2) costume screen round-10 suite (lane owner: P6-AM).
 *
 * Buy at price 0, real T18 prices, the T15 equip round trip and the
 * character preview cell — every leg driven through the REAL net handle +
 * the REAL offline server (EA-owned, consumed here) and the REAL staged
 * bytes (costume.png catalogue, gameui form 20/3, sprite.png frame tables,
 * image sets through the frozen assets loader). Run BY NAME:
 *   node --test tests/rop6-costume.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFttContainer, decodeFttEntry } from '../src/render/rop6/ftt.js';
import { parseRoP6Forms } from '../src/ui/rop6/forms.js';
import { mountRoP6Popup } from '../src/ui/rop6/popup.js';
import {
  createRoP6CostumeStore,
  createRoP6ItemPriceInfo,
  mountRoP6CostumeScreen,
  roP6CosUiState,
} from '../src/ui/rop6/costume.js';
import {
  parseRoP6CostumeCatalog,
  roP6CostumeAnimMatch,
  roP6CostumeRestFrame,
  ROP6_COSTUME_REST_ANIM,
  ROP6_COSTUME_REST_FRAME,
} from '../src/render/rop6/costume.js';
import { parseRoP6SpriteSet } from '../src/render/rop6/sprite.js';
import { createRop6AssetLoader } from '../src/render/rop6/assets.js';
import { createRoP6Net } from '../src/game/rop6/net.js';
import { planRoP6CostumePaint, paintRoP6CostumePlan, ROP6_COSTUME_STRIP_AREAS } from '../src/render/rop6/costume-paint.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const A6 = path.join(here, '..', 'public', 'assets6');

function loadForms() {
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
  return { byId: (id) => forms[id - 1], blobs, info: dec.get('/0') };
}

function loadCatalog() {
  const dir = path.join(A6, 'blobs', 'costume.png');
  const info = new Uint8Array(fs.readFileSync(path.join(dir, '0.bin')));
  const records = [];
  for (let k = 0; k < 28; k += 1) records.push(new Uint8Array(fs.readFileSync(path.join(dir, `1_${k}.bin`))));
  return parseRoP6CostumeCatalog({ info, records });
}

function loadLoader() {
  return createRop6AssetLoader({
    fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel))),
    manifest: JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8')),
  });
}

const { byId, blobs, info: UIINFO } = loadForms();
const catalog = loadCatalog();
const spriteCache = new Map();
function spriteSetOf(set) {
  if (!spriteCache.has(set)) {
    const b = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'sprite.png', `1_${set}.bin`)));
    spriteCache.set(set, parseRoP6SpriteSet(b, set));
  }
  return spriteCache.get(set);
}

test('P6-AM r10: initCosBuyableData seeds costume 0 owned per part per char (phase 2 @0x151fdc-@0x152006)', () => {
  const store = createRoP6CostumeStore({ charCount: 2 });
  assert.equal(store.getCosBuyState(0, 0, 0), 0, 'the constructor stays the raw alloc (pinned fresh rows keep passing)');
  const out = store.initCosBuyableData();
  assert.deepEqual(out, { seeded: 2 });
  for (const i of [0, 1]) {
    for (const a of [0, 1]) {
      assert.equal(store.getCosBuyState(i, a, 0), 2, `SetCosBuyState(${i},${a},0,2) @0x151ff0/@0x152000`);
      assert.equal(store.getCosBuyState(i, a, 1), 0, 'only slot 0 is seeded');
    }
  }
  const cs = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog });
  const rows = cs.listing(0).rows;
  assert.equal(rows[0].uiState, 1, 'seeded + worn (fresh wear 0) -> uiState 1 (raw 2 current @0x184ae4-@0x184af0)');
  assert.ok(rows.slice(1).every((r) => r.uiState === 3), 'the rest stay locked (raw 0 -> 3 @0x1849bc-@0x1849c0)');
});

test('P6-AM r10: ItemPriceInfo mirrors the 20-B rows (ubfx splits, last-match-wins, NULL on empty)', () => {
  const pi = createRoP6ItemPriceInfo();
  assert.equal(pi.get(0, 0, 0), null, 'empty store reads NULL (count<=0 @0x14fb64/@0x14fb94)');
  assert.equal(pi.set(0, 0, 0, 100, 0), false, 'set with no rows is a silent no-op (cbz @0x14fb0c)');
  assert.ok(pi.make(0, 2), 'MakeCostumeInfo(0, 2) @0x14fabd');
  assert.equal(pi.count(0), 2);
  assert.equal(pi.set(0, 5, 0, 1, 1), false, 'idx >= count is a silent no-op (@0x14fb14-@0x14fb22)');
  // localIdx 0x00120_034: hi8 0x01, mid8 0x20, lo12 0x034.
  assert.ok(pi.set(0, 0, 0x120034, 5000, 10));
  assert.ok(pi.set(0, 1, 0x120034, 7000, 0));
  const hit = pi.get(0, 0x20, 0x34);
  assert.equal(hit.price, 7000, 'LAST match wins (no early exit @0x14fb74-@0x14fb86)');
  assert.equal(hit.discount, 0);
  assert.equal(hit.a, 1, 'bits[27:20] (ubfx @0x14fb26)');
  assert.equal(pi.get(0, 0x20, 0x35), null, 'c mismatch reads NULL');
  assert.equal(pi.get(1, 0x20, 0x34), null, 'other chars read NULL');
});

test('P6-AM r10: T18 through the real net handle yields zero price rows (bridge sends [])', () => {
  const store = createRoP6CostumeStore({ charCount: 1 });
  const net = createRoP6Net();
  const cs = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog, net });
  const out = cs.refreshPrices();
  assert.equal(out.fetched, true);
  assert.equal(out.items, 0, 'costume_items [] -> the ble @0x199a62-@0x199a70 calls neither Make nor Set');
  assert.equal(out.exchange.task, 18);
  assert.equal(out.exchange.result, 0);
  assert.ok(out.exchange.url.includes('costume/status'), `T18 path is costume/status, got ${out.exchange.url}`);
  assert.equal(cs.priceOf(0, 3).price, 0, 'every lookup takes the slot-list NULL leg @0x184a5c-@0x184a60');
  assert.equal(cs.priceOf(0, 3).quirk, 'rop6-ui-cos-price-uninit-slot', 'the device reads uninit slot+0x3c (new @0x1849ca); the port models 0');
  assert.ok(cs.listing(0).rows.every((r) => r.price.price === 0), 'all rows price 0 under the bridge');
});

test('P6-AM r10: injected T18-shaped rows price through GetCostumeInfo (part/cos key)', () => {
  const store = createRoP6CostumeStore({ charCount: 1 });
  const cs = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog });
  // Host-fed rows in the T18 shape (the bridge never sends any; this pins
  // the Make/Set/Get call sequence @0x199a76-@0x199aee, not live data).
  const pi = createRoP6ItemPriceInfo();
  assert.ok(pi.make(0, 1));
  // part 0 head, costume 3: b = 0, c = 3 -> localIdx 0x000003.
  assert.ok(pi.set(0, 0, 0x3, 12000, 25));
  const cs2 = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog, priceInfo: pi });
  assert.deepEqual(
    ((p) => ({ price: p.price, discount: p.discount }))(cs2.priceOf(0, 3)),
    { price: 12000, discount: 25 },
    'hit returns row price/discount (slot+0x3c @0x184a7a-@0x184a7c)',
  );
  assert.equal(cs2.priceOf(0, 2).price, 0, 'miss stays on the NULL leg');
  assert.equal(cs.priceOf(0, 3).price, 0, 'the default mount prices independently');
});

test('P6-AM r10: raw-1 row tap opens the buy question; YES sends task 23 and the grant lands owned', () => {
  const store = createRoP6CostumeStore({ charCount: 1 });
  const net = createRoP6Net();
  const popupMount = mountRoP6Popup(byId(3), blobs[2], UIINFO);
  const cs = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog, net, popupMount });
  // The buyable mark's live writers (InitServerListData via T31 cos / T37
  // cos-w_cos, T17 script value) are bridge-dead (keys absent), so the
  // TEST seeds the mark via the store verb (the NetCB writer's own entry);
  // the 1 -> 2 transition below goes through task 23, never the seed.
  store.setCosBuyState(0, 0, 3, 1);
  const tap = cs.tapCostume(620, 232);
  assert.equal(tap.economy.action, 'buy-question', 'raw 1 -> state 2 -> the question @0x182d22');
  assert.equal(tap.economy.refusal, 'rop6-ui-cos-buy-is-server-verdict', 'the TAP grants nothing (pinned tap scope)');
  const q = cs.openBuyQuestion(3, 0);
  assert.equal(q.question, 'buy');
  assert.equal(q.row.name, '젖은 머리');
  assert.equal(q.row.price, 0, 'T18-empty price at the question (slot+0x3c NULL leg)');
  assert.equal(q.popup.kind, 'point', 'ShowPopup_Point @0x18f8d8');
  assert.equal(q.popup.short, 1, 'YES/NO short (the Point legs pass 1)');
  assert.deepEqual(q.popup.buttons.filter((b) => b === 'yes' || b === 'no'), ['yes', 'no']);
  // A REAL tap on the YES sprite through the popup module (PressButton @0x18ead8).
  const yes = q.popup.hits.find((h) => h.button === 'yes');
  assert.ok(yes, 'the YES sprite resolves through the real form-3 hit list');
  const ans = cs.answerPopup(q.popup, yes.x + 1, yes.y + 1);
  assert.equal(ans.intent && ans.intent.confirm, true, 'YES confirms');
  const done = cs.answerBuyQuestion(ans.intent.confirm === true, { row: q.row });
  assert.equal(done.sent, true, 'YES sends (movs r0,#0x17 @0x1838d2, bl @0x1838dc)');
  assert.equal(done.exchange.task, 23);
  assert.equal(done.exchange.result, 0);
  assert.ok(done.exchange.url.includes('shop/purchaseItem'), `task 23 path, got ${done.exchange.url}`);
  assert.equal(done.exchange.json.result_point, 0, 'the bridge answers result_point 0 (price 0 — nothing deducts)');
  assert.equal(done.exchange.cb.cb, 'CharacterMenu::NetCB_BuyCostume', 'the T23 CB (GOT slot 0x93d660 -> @0x183785)');
  assert.equal(done.exchange.params, 'g_i=0&c_i=0&t=3&i=-1&cl_ms_i=-1', 'net.purchase guest builder: the buy-YES 4 i64s (char/part/cos @0x183758/@0x18385e/@0x183892 + explicit -1 @0x1838a4); cl_ms_i has no 5th slot');
  assert.equal(done.granted, true);
  assert.equal(done.grantedVia, 't23-leg', 'the PERMANENT T23 mirror applied the grant (EA-verified leg @0x199e16-@0x199e58)');
  assert.equal(store.getCosBuyState(0, 0, 3), 2, 'the T23 leg write lands in the 2-bit pool @0x199e58 (GS+0x344)');
  assert.equal(done.row.owned, true, 'NetCB_BuyCostume re-reads ==2 @0x1837d6-@0x1837da and the row shows owned');
  assert.equal(done.row.uiState, 0, 'owned but not worn -> uiState 0 (@0x184ae4-@0x184ae8)');
  assert.equal(done.row.art.set, 972, 'the owned row shows its real costume art, not the (100,6) icon');
});

test('P6-AM r10: buy NO sends nothing and writes nothing', () => {
  const store = createRoP6CostumeStore({ charCount: 1 });
  const net = createRoP6Net();
  const popupMount = mountRoP6Popup(byId(3), blobs[2], UIINFO);
  const cs = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog, net, popupMount });
  store.setCosBuyState(0, 0, 3, 1);
  const q = cs.openBuyQuestion(3, 0);
  const no = q.popup.hits.find((h) => h.button === 'no');
  assert.ok(no, 'the NO sprite resolves');
  const ans = cs.answerPopup(q.popup, no.x + 1, no.y + 1);
  assert.equal(ans.intent && ans.intent.confirm, false, 'NO declines');
  const done = cs.answerBuyQuestion(ans.intent.confirm === true, { row: q.row });
  assert.equal(done.sent, false, 'NO leg beq @0x1838e0 (pop/return)');
  assert.equal(net.exchanges.length, 0, 'no exchange ran');
  assert.equal(store.getCosBuyState(0, 0, 3), 1, 'the mark is untouched');
});

test('P6-AM r10: equip YES rides T15 and persists the native A-sub7 lane', () => {
  const store = createRoP6CostumeStore({ charCount: 2 });
  const net = createRoP6Net();
  const cs = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog, net });
  store.setCosBuyState(0, 0, 2, 2); // host grant (pinned pattern)
  const done = cs.answerEquipQuestion(true, { part: 0, costume: 2 });
  assert.equal(done.sent, true, 'YES sends task 15 (movs r0,#0xf @0x1839a4, bl @0x1839ae)');
  assert.equal(done.exchange.task, 15);
  assert.equal(done.exchange.result, 0);
  assert.ok(done.exchange.url.includes('costume/wear'), `T15 path, got ${done.exchange.url}`);
  assert.equal(done.exchange.cb.cb, 'CostumeMenu::NetCB');
  assert.equal(done.writes.head.written, true, 'SetCosData(char,0,2,0) @0x1997bc (gate passed: owned)');
  assert.equal(done.writes.body.written, false, 'the -1 part is refused by mode 0 (cos<0 @0x1520d6)');
  assert.equal(store.wear[0], 2, 'wear[part 0] = 2');
  // The A-sub7 round trip: SaveCosData @0x151da8 (header charCount, 2 i32/char).
  assert.equal(done.save.length, 4 + 16 * 2);
  const dv = new DataView(done.save.buffer, done.save.byteOffset, done.save.byteLength);
  assert.equal(dv.getInt32(0, true), 2, 'header = charCount');
  assert.equal(dv.getInt32(4, true), 2, 'wear[0]');
  assert.equal(dv.getInt32(4 + 4 * 4, true), -1, 'buy stays -1 (freshBuy @0x151e72)');
  const back = createRoP6CostumeStore({ charCount: 2 });
  assert.deepEqual(back.decodeLane(done.save), { charCount: 2 });
  assert.equal(back.wear[0], 2, 'the lane round-trips the worn costume');
});

test('P6-AM r10: equip NO sends nothing; default YES wears (0,0)', () => {
  const store = createRoP6CostumeStore({ charCount: 1 });
  const net = createRoP6Net();
  const cs = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog, net });
  const no = cs.answerEquipQuestion(false, { part: 0, costume: 2 });
  assert.equal(no.sent, false, 'NO leg beq @0x1839b2');
  assert.equal(net.exchanges.length, 0);
  store.initCosBuyableData(); // costume 0 owned per part (the seed's role)
  store.setCosBuyState(0, 0, 2, 2);
  store.setCosData(0, 0, 2, 0);
  assert.equal(store.wear[0], 2);
  const def = cs.answerDefaultQuestion(true);
  assert.equal(def.sent, true, 'ChangeDef YES sends task 15 (0,0) (@0x183a3c-@0x183a4e)');
  assert.equal(def.exchange.task, 15);
  assert.deepEqual(def.wear.slice(0, 2), [0, 0], 'the T15 leg wrote wear 0/0 (@0x1997bc/@0x1997f8)');
  const defNo = cs.answerDefaultQuestion(false);
  assert.equal(defNo.sent, false, 'NO leg beq @0x1839c6->@0x183a5a');
});

test('P6-AM r10: no-net / no-popup-mount fail closed by name, never a throw', () => {
  const store = createRoP6CostumeStore({ charCount: 1 });
  const bare = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog });
  assert.equal(bare.refreshPrices().refusal, 'rop6-ui-cos-price-no-net');
  assert.equal(bare.openBuyQuestion(3, 0).refusal, 'rop6-ui-cos-buy-no-popup-mount');
  assert.equal(bare.answerBuyQuestion(true, { row: { part: 0, idx: 3 } }).refusal, 'rop6-ui-cos-buy-no-net');
  assert.equal(bare.answerEquipQuestion(true, { part: 0, costume: 2 }).refusal, 'rop6-ui-cos-equip-no-net');
  assert.equal(bare.answerDefaultQuestion(true).refusal, 'rop6-ui-cos-equip-no-net');
  assert.equal(bare.answerPopup(null, 0, 0).refusal, 'rop6-ui-cos-popup-unopened');
  // The legacy tap-scope entries are untouched (pinned rows).
  assert.equal(bare.buy(4, 0).refused, 'rop6-ui-cos-buy-is-server-verdict');
  store.setCosBuyState(0, 0, 3, 1);
  assert.equal(bare.tapCostume(620, 232).economy.action, 'buy-question');
});

test('P6-AM r10: anim nodes name (layer, frameSet, extra); guards refuse by name', () => {
  assert.equal(ROP6_COSTUME_REST_ANIM, 0, 'SetCurrentAnimationIndex(0,1) @0x145d40-@0x145d46');
  assert.equal(ROP6_COSTUME_REST_FRAME, 0, '[layer,#0x14] = 0 @0x1457e6');
  const m0 = catalog.modelForUid(0);
  assert.equal(m0.anims.length, 20);
  assert.deepEqual(roP6CostumeAnimMatch(m0, 0, 0), { layer: 0, frameSet: 0, extra: 0 });
  assert.deepEqual(roP6CostumeAnimMatch(m0, 0, 1), { layer: 1, frameSet: 0, extra: 0 });
  assert.equal(roP6CostumeAnimMatch(m0, -1, 0).refusal, 'rop6-costume-anim-oob');
  assert.equal(roP6CostumeAnimMatch(m0, 99, 0).refusal, 'rop6-costume-anim-oob');
  assert.equal(
    roP6CostumeAnimMatch({ anims: [{ nodes: [[9, 0, 0]] }] }, 0, 0).refusal,
    'rop6-costume-anim-layer-mismatch',
    'node[0] must equal layerIdx (@0x1457bc-@0x1457c0)',
  );
});

test('P6-AM r10: the rest frame resolves for all 59 layers at costume 0 (census)', () => {
  let ok = 0;
  const skips = {};
  for (const m of catalog.models) {
    for (const l of m.layers) {
      const r = roP6CostumeRestFrame({ model: m, layerIdx: l.index, costumeIdx: 0, spriteSetOf });
      if (r.skipped) skips[r.skipped] = (skips[r.skipped] || 0) + 1;
      else {
        ok += 1;
        assert.ok(r.matchedSet >= 0, 'a -1 match kills the layer (@0x145880/@0x1452a6)');
        assert.ok(r.parts.length > 0, 'zero parts skips (@0x145334)');
        assert.deepEqual(r.notes, [], 'shipped node[2] is 0 everywhere (the consumer refusal stays untriggered)');
      }
    }
  }
  assert.equal(ok, 59, `every layer resolves, got skips ${JSON.stringify(skips)}`);
  assert.deepEqual(skips, {});
});

test('P6-AM r10: the preview cell paints the equipped layers with real ink', async () => {
  const loader = loadLoader();
  const store = createRoP6CostumeStore({ charCount: 1 });
  store.initCosBuyableData();
  const cs = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog });
  const plans = cs.previewPlan({ spriteSetOf });
  assert.equal(plans.layers.length, 2);
  const [l0, l1] = plans.layers;
  assert.equal(l0.matchedSet, 172, 'body layer L0 (partLink 1) cos0 -> set 172');
  assert.equal(l1.matchedSet, 173, 'head layer L1 (partLink 0) cos0 -> set 173');
  assert.equal(l0.cut.frame, 0, 'spriteData[0].cuts[0].frame of base 153');
  assert.deepEqual(l0.parts.map((p) => p.image), [1], 'frame 0 part image (base 153)');
  assert.deepEqual(l1.parts.map((p) => p.image), [43], 'frame 0 part image (base 154)');
  assert.equal(l0.flip, 0, 'data1 bit7 0, fresh FX 0 (@0x145394-@0x14539c)');
  const painted = await cs.paintPreview(plans, (s, i) => loader.loadImage(s, i), { x: 300, y: 800 });
  const ink0 = painted[0].parts[0];
  const ink1 = painted[1].parts[0];
  assert.equal(ink0.art.opaquePx, 169891, 'getImage(172,1) 482x639 real ink through the real loader');
  assert.equal(ink1.art.opaquePx, 16198, 'getImage(173,43) 156x174 real ink through the real loader');
  assert.equal(ink0.x, 300 - 262, 'x = origin + anchor + cut.dx + part.dx (all else 0)');
  assert.equal(ink0.y, 800 - 639, 'y = origin + anchor + cut.dy + part.dy');
  assert.equal(ink1.x, 300 - 77);
  assert.equal(ink1.y, 800 - 748);
  assert.ok(roP6CosUiState(2, true) === 1, 'sanity: the ui-state mapping still holds');
});

test('P6-AM r10 gate (a): buying an already-owned costume labels already-owned (no write needed)', () => {
  const store = createRoP6CostumeStore({ charCount: 1 });
  const net = createRoP6Net();
  const popupMount = mountRoP6Popup(byId(3), blobs[2], UIINFO);
  const cs = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog, net, popupMount });
  store.setCosBuyState(0, 0, 3, 2); // pre-owned before the exchange runs
  const q = cs.openBuyQuestion(3, 0);
  const done = cs.answerBuyQuestion(true, { row: q.row });
  assert.equal(done.sent, true);
  assert.equal(done.exchange.task, 23, 'the exchange still runs');
  assert.equal(done.granted, true);
  assert.equal(done.grantedVia, 'already-owned', 'gate defect (a): the bit was 2 when read — the mirror skipped the write (in-net.js leg hostless: gs lacks setCosBuyState)');
  assert.equal(store.getCosBuyState(0, 0, 3), 2);
});

test('P6-AM r10 gate (b): the display follows only landed wear writes', () => {
  const store = createRoP6CostumeStore({ charCount: 1 });
  const net = createRoP6Net();
  const cs = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog, net });
  // Costume 2 locked (fresh raw 0): the T15 mirror write is refused by the mode-0 ownership gate.
  const refused = cs.answerEquipQuestion(true, { part: 0, costume: 2 });
  assert.equal(refused.sent, true);
  assert.equal(refused.exchange.task, 15);
  assert.equal(refused.writes.head.written, false);
  assert.equal(store.wear[0], 0);
  assert.equal(refused.displayed[0], 0, 'gate defect (b): a refused write leaves the display alone (fresh display 0)');
  // Granted: the write lands and the display follows it.
  store.setCosBuyState(0, 0, 2, 2);
  const landed = cs.answerEquipQuestion(true, { part: 0, costume: 2 });
  assert.equal(landed.writes.head.written, true);
  assert.equal(store.wear[0], 2);
  assert.equal(landed.displayed[0], 2);
});

test('P6-AM r10 step c: theater-device store reads always-2 (T stub @0x1a2e44), O default unchanged', () => {
  const dev = createRoP6CostumeStore({ charCount: 1, theater: true });
  assert.equal(dev.theater, true);
  assert.equal(dev.getCosBuyState(0, 0, 3), 2, 'fresh pool still reads owned on device (unowned leg dead)');
  assert.equal(dev.getCosBuyState(0, 1, 199), 2, 'every in-pool read is 2 (movs r0,#2; bx lr)');
  assert.equal(dev.getCosBuyState(0, 0, 9999), 2, 'the stub ignores its args — no bounds check survives');
  assert.equal(dev.getCosBuyState(-1, 0, 0), 2, 'char -1 reads 2 too (the heap-leg contents stay refused, but the stub value is exact)');
  const w = dev.setCosData(0, 0, 5, 0);
  assert.equal(w.written, true, 'the mode-0 ownership gate passes on device (st=2 > 1 @0x15210a)');
  const o = createRoP6CostumeStore({ charCount: 1 });
  assert.equal(o.theater, false, 'default stays O behavior');
  assert.equal(o.getCosBuyState(0, 0, 3), 0, 'O fresh pool reads 0');
  assert.equal(o.getCosBuyState(0, 0, 9999), 0, 'O out-of-pool reads 0');
});

// [p6-VPF] F3: the mode paint plan — chrome always, strips iff catalog-fed.
test('rop6 costume VPF: ops plan pins chrome; catalog rows emit strip art', () => {
  const store = createRoP6CostumeStore({ charCount: 1 });
  const cs = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog });
  const { ops, refused } = planRoP6CostumePaint(cs);
  assert.deepEqual(refused, []);
  const blobs = new Map(ops.filter((o) => o.t === 'blob').map((o) => [o.name, o]));
  assert.deepEqual([blobs.get('contentBg').off, blobs.get('contentBg').x, blobs.get('contentBg').y], [256, 460, 0]);
  assert.equal(blobs.get('costumeTab').off, 644);
  assert.equal(blobs.get('infoTab').off, 344);
  assert.equal(blobs.get('cancel').off, 10588);
  assert.equal(blobs.get('headLeft').off, 2180);
  // Catalog-fed rows carry real (set, cut) art at the ANCHORED strip areas.
  const strips = ops.filter((o) => o.t === 'strip');
  assert.ok(strips.length > 0, 'catalog rows emit strip ops');
  assert.ok(strips.every((o) => o.rectProof === 'byte' && o.set > 0 && o.w === 162 && o.h === 162));
  const head0 = strips.find((o) => o.area === 'part0row0');
  assert.deepEqual([head0.x, head0.y], [ROP6_COSTUME_STRIP_AREAS[0].x, ROP6_COSTUME_STRIP_AREAS[0].y]);
  // Bare mount (no catalog, the menu router's shape): chrome only.
  const bare = mountRoP6CostumeScreen(byId(20), { store: createRoP6CostumeStore({ charCount: 1 }), charIndex: 0 });
  const pb = planRoP6CostumePaint(bare);
  assert.ok(pb.ops.length > 0 && pb.ops.every((o) => o.t === 'blob'));
});

// [p6-VPF] F3: the painter — chrome inks, gaps refuse, never throws.
test('rop6 costume VPF: painter inks chrome; gaps refuse, never throw', () => {
  const store = createRoP6CostumeStore({ charCount: 1 });
  const cs = mountRoP6CostumeScreen(byId(20), { store, charIndex: 0, catalog });
  const plan = planRoP6CostumePaint(cs);
  const calls = [];
  const target = {
    strip: (set, cut, x, y, w, h) => { calls.push(['strip', set, cut, x, y, w, h]); },
    blitBlob: (off, x, y) => { calls.push(['blob', off, x, y]); },
  };
  const art = { blob: () => ({}), strip: () => ({ w: 162, h: 162 }) };
  const r = paintRoP6CostumePlan(plan, target, art);
  assert.deepEqual(r.refused, []);
  assert.ok(r.painted.blob > 0 && r.painted.strip > 0);
  assert.ok(calls.some((c) => c[0] === 'blob' && c[1] === 256));
  const r2 = paintRoP6CostumePlan(plan, target, { blob: () => null, strip: () => null });
  assert.ok(r2.refused.includes('rop6-costume-blob-missing-256'));
  assert.ok(r2.refused.some((x) => x.startsWith('rop6-costume-strip-missing-')));
  const r3 = paintRoP6CostumePlan({ ops: [null, { t: 'bogus' }] }, target, art);
  assert.equal(r3.painted.skipped, 2);
});
