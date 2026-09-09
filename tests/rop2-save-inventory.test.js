/** RoP2 SAVE→RESTORE inventory path — the end-to-end wire for the "ia" record.
 *
 * Regression pin for the dropped-decode defect: loadRun decoded "ia" and
 * handed it to installRunSave, but applyRoP2RunLanding read only
 * decoded.run.mapId, so 이어하기/재시작 restored the room and the story flags
 * with an EMPTY bag (switches claiming already-collected items — a soft-lock).
 * The fix lives in the codec (applyItemLoad) + the host adapter (loadRun
 * calls it beside applyLoad); these tests prove the bag actually lands on the
 * live game state through the storage seam, in BOTH native load branches, and
 * that a malformed "ia" fails closed with the live state untouched.
 *
 * No browser, no real localStorage: the adapter takes an injected storage.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createRoP2SavesAdapter } from '../src/ui/rop2/host/saves.js';
import {
  applyItemLoad, encodeItemSave, decodeItemSave, ITEM_SAVE_BYTES,
} from '../src/game/rop2/saves.js';

function fakeStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

const bank = (width, salt) => Array.from({ length: width }, (_, i) => (i * 37 + salt * 11 + i * i) & 0xff);

function runState(mapId) {
  return {
    digitKey0: [-1, -1, -1], analogKey0: [-1, -1, -1, -1],
    mapId, mapTitleIdx: 3, miniMapIdx: 1, heroChar: 2, teamIdx: 0,
    clearCount: 0, compPercent: 12,
    charBytes: bank(3, 1), keywordBytes: bank(42, 2), profileSwitchBytes: bank(23, 3),
    selectBytes: bank(11, 4), eventBytes: bank(51, 5), npcBytes: bank(251, 6), doorBytes: bank(63, 7),
    passCharBytes: bank(3, 8), situBytes: bank(5, 9), eachMapSituBytes: bank(7, 10),
    keywordAccessStatus: [0, 0, 0, 2], listUpCharBytes: bank(3, 12),
    showHero: 0x281, timerRemainingMs: 12345, playTimeMs: 60000, rankTimeMs: 60000,
    timerTickTime: -1, timerTickEvtNum: -1,
  };
}

function harness(bag) {
  const storage = fakeStorage();
  const published = {};
  const live = runState(89); // the session game object: live bag lives ON it
  live.itemSlots = [...bag.itemSlots];
  live.collSwitch = bag.collSwitch;
  const ctx = {
    storage,
    publish: (k, v) => { published[k] = String(v); },
    session: {
      saveGameState: () => live,
      saveItemState: () => ({ itemSlots: live.itemSlots, collSwitch: live.collSwitch }),
    },
  };
  const adapter = createRoP2SavesAdapter(ctx);
  adapter.mount();
  return { adapter, storage, published, live, ctx };
}

test('full save → loadRun(full) restores the EXACT dense bag + collSwitch on the live state', () => {
  // A realistic late bag: ordinary ids plus the three collection rewards held
  // as the native u8 types (round-2 item 8: Item_insertItem @0x56ee0
  // `and r4,r4,#0xff` — the live bag holds 130/131/132, not s8 -126..-124).
  const bag = { itemSlots: [104, 26, 27, 44, 49, 128, 199, 130, 131, 132], collSwitch: 0b111 };
  const h = harness(bag);
  assert.equal(h.adapter.saveRun(), true);
  const env = JSON.parse(h.storage.map.get('roomofprey2.save.at'));
  assert.equal(env.ia.length, ITEM_SAVE_BYTES * 2);

  // The player "walks away": the live bag is wiped (a fresh session would be
  // empty — exactly the state the browser reload leaves the port in).
  h.live.itemSlots = [];
  h.live.collSwitch = 0;

  const decoded = h.adapter.loadRun({ full: true });
  assert.ok(decoded, 'loadRun must succeed');
  assert.deepEqual(decoded.item, bag); // the record decodes exact
  assert.deepEqual(h.live.itemSlots, bag.itemSlots, 'THE FIX: the saved dense bag is installed on the live game state, item-for-item, in order');
  assert.equal(h.live.collSwitch, 0b111, 'collSwitch lands beside it');
  assert.equal(h.published.rop2SaveLoaded, 'full:508B'); // unchanged published string

  // The stored hex speaks NATIVE: collection 130 is 0x0082, never the s8
  // sign-extension 0xFF82 the old encoder wrote (a native reader would drop
  // it via the (u16)(type-0x82)<=2 restart test; the port itself could not
  // even re-encode one it did not write).
  const iaBytes = Uint8Array.from(env.ia.match(/../g), (p) => Number.parseInt(p, 16));
  assert.deepEqual([...iaBytes.slice(14, 20)], [0x82, 0x00, 0x83, 0x00, 0x84, 0x00], 'types >= 128 serialise zero-extended'); // slots 7..9
  assert.deepEqual([...iaBytes.slice(20, 24)], [0xff, 0xff, 0xff, 0xff], 'empty tail stays 0xFFFF');
  // Re-saving the restored state is byte-stable.
  assert.equal(h.adapter.saveRun(), true);
  assert.equal(JSON.parse(h.storage.map.get('roomofprey2.save.at')).ia, env.ia);
});

test('loadRun(full=false) restart: live bag filtered to EXACTLY {130,131,132}, saved bag NOT imported', () => {
  const saved = { itemSlots: [104, 26, 130], collSwitch: 2 }; // saved bag holds one reward
  const h = harness(saved);
  assert.equal(h.adapter.saveRun(), true);
  // "Restart": initForRestart already ran; the live bag is what survives.
  // Native @0x57074 keep-test (u16 domain): 7,129 drop; 131,130 keep; 133 drop; 132 keep.
  h.live.itemSlots = [7, 131, 130, 129, 133, 132];
  h.live.collSwitch = 0;
  const decoded = h.adapter.loadRun({ full: false });
  assert.ok(decoded);
  assert.deepEqual(decoded.item, saved); // the record is still surfaced to the seam…
  assert.deepEqual(h.live.itemSlots, [131, 130, 132], '…but only the LIVE keyword/profile/ending keys survive the @0x57074 keep-test');
  assert.equal(h.live.collSwitch, 2, '_switchColl carries over from the record');
  assert.ok(!h.live.itemSlots.includes(104) && !h.live.itemSlots.includes(26), 'the saved bag is NOT restored on restart (native: the record is filtered-RAM, not re-loaded)');
  assert.equal(h.published.rop2SaveLoaded, 'restart:508B');
});

test('adapter-level fail closed: corrupt or missing "ia" REFUSES the load and touches nothing', () => {
  const bag = { itemSlots: [104, 3], collSwitch: 1 };
  const h = harness(bag);
  assert.equal(h.adapter.saveRun(), true);
  const key = 'roomofprey2.save.at';
  const good = JSON.parse(h.storage.map.get(key));

  // (a) a slot byte pair no native write can produce (0xFF82 s8 sign-extension).
  h.adapter.saveRun(); // re-normal write, then corrupt slot 1
  h.live.itemSlots = [55, 66]; h.live.collSwitch = 4; h.live.mapId = 7;
  const bad = JSON.parse(h.storage.map.get(key));
  bad.ia = bad.ia.slice(0, 4) + 'ff82' + bad.ia.slice(8); // slot 1 := 0xFF82, a form native cannot write
  h.storage.map.set(key, JSON.stringify(bad));
  assert.equal(h.adapter.loadRun({ full: true }), null);
  assert.ok(h.published.rop2SaveError, 'the error is published, never silent');
  assert.deepEqual(h.live.itemSlots, [55, 66], 'live bag untouched');
  assert.equal(h.live.collSwitch, 4);
  assert.equal(h.live.mapId, 7, 'NOT even the run half is applied — a torn install is worse than a refused load');

  // (b) a truncated "ia" hex.
  const short = JSON.parse(h.storage.map.get(key));
  short.ia = short.ia.slice(0, 8);
  h.storage.map.set(key, JSON.stringify(short));
  assert.equal(h.adapter.loadRun({ full: true }), null);
  assert.equal(h.adapter.hasRunSave(), false, 'the title probe refuses a bag-less envelope: continue is never offered for a run that cannot restore its inventory');

  // (c) an envelope with NO "ia" field at all (hand-seeded legacy blob).
  h.storage.map.set(key, JSON.stringify({ format: 'roomofprey2-native-save-v1', at: good.at }));
  assert.equal(h.adapter.hasRunSave(), false);
  assert.equal(h.adapter.loadRun({ full: true }), null);
  assert.ok(String(h.published.rop2SaveError).includes('"ia"'), String(h.published.rop2SaveError));
});

test('applyItemLoad round-trips a hand-built native-convention record (slots >= 128) into the u8 live bag', () => {
  const native = new Uint8Array(ITEM_SAVE_BYTES);
  const types = [130, 131, 132, 136, 0, 5]; // native u8 on disk
  types.forEach((t, i) => { native[i * 2] = t; native[i * 2 + 1] = 0x00; });
  for (let i = types.length; i < 12; i += 1) { native[i * 2] = 0xff; native[i * 2 + 1] = 0xff; }
  native[0x18] = 0b111;
  const live = { itemSlots: [1, 2], collSwitch: 0 };
  applyItemLoad(live, native, { full: true });
  assert.deepEqual(live.itemSlots, [130, 131, 132, 136, 0, 5], 'native record → the same u8 dense bag (round-2 item 8)');
  assert.equal(live.collSwitch, 0b111);
  // And the port writes such a bag back in the native convention (old code
  // threw "must be an s8 item id" on a native-written save; the live-space
  // round-trip proves the conversion is symmetric at the codec edge).
  assert.deepEqual([...encodeItemSave({ itemSlots: live.itemSlots, collSwitch: live.collSwitch })], [...native]);
  assert.deepEqual(decodeItemSave(native), { itemSlots: live.itemSlots, collSwitch: 0b111 });
});

test('regression: applyRoP2RunLanding alone cannot restore the bag — loadRun must (map-only digest passes without it)', () => {
  // Mirror of the landing function's proof surface (src/app.js:13289 reads
  // ONLY decoded.run.mapId): a run whose bag was dropped still "passes" a
  // map-digest check. This pins that the adapter — not the landing — owns
  // the inventory install: with NO saveItemState and NO installRunSave seam
  // at all, the bag still lands on the live state.
  const bag = { itemSlots: [44, 130], collSwitch: 5 };
  const h = harness(bag);
  assert.equal(h.adapter.saveRun(), true);
  h.live.itemSlots = [];
  h.live.collSwitch = 0;
  h.ctx.session = { saveGameState: () => h.live }; // no saveItemState, no installRunSave
  const decoded = h.adapter.loadRun({ full: true });
  assert.ok(decoded);
  assert.equal(decoded.run.mapId, 89); // the map the landing would use
  assert.deepEqual(h.live.itemSlots, bag.itemSlots, 'inventory lands through applyItemLoad ALONE — independent of the landing handoff');
  assert.equal(h.live.collSwitch, 5);
});
