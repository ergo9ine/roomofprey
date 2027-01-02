// Consolidated unit suite (1 source file): tests/unit/rop2/rop2-collection.test.js
import { setSwitchKeyword } from '../../../src/platform/classic/state.js';
import { applyCollectionRewards, COLLECTION_REWARDS, computeCompPercent, countOpenEndings, countOpenKeywords, countOpenProfiles, getCollSwitch, pendingRewards, rewardDue, setCollSwitch } from '../../../src/packs/rop2/application/collection.js';
import { applyItemLoad, decodeItemSave, encodeItemSave, ITEM_SAVE_BYTES } from '../../../src/packs/rop2/domain/saves.js';
import { setSwitchProfile } from '../../../src/packs/rop2/domain/state.js';
import { createRoP2CollectionAdapter } from '../../helpers/rop2-collection-adapter.js';
import { createRoP2SavesAdapter } from '../../../src/packs/rop2/adapters/ui/saves.js';
import { drain, loadWorld, newSession } from '../../fixtures/rop2-routes/lib.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';

/** RoP2 COLLECTION-REWARD grant — closes the "collection menu is an unwired
 *  seam" gap proven in .analysis/rop2/spec-port/_cond11-provenance.md.
 *
 *  This exercises src/game/rop2/collection.js (the fold of native
 *  Collection_checkCompPercent @0x740ec + Collection_Proc @0x7491c) and
 *  src/ui/rop2/host/collection.js, and — the point of the job — converts the
 *  twelve keyword/profile/ending cond-11 arms and the three op46 bonus-scene
 *  transitions at scenes 49/58/81/115 chunk 2 (roomId 19, the 3층 계단방) from
 *  "unreachable in the port" to a PROVEN-reachable path: the real VM enters the
 *  room, the granted key is equipped, the door hotspot fires, and op46 lands on
 *  scene 150 / 126 / 141.
 *
 *  No browser, no real localStorage (an injected storage drives the save codec).
 */



// [round-2 item 8] The live bag holds the native u8 type (Item_insertItem
// @0x56ee0 `and r4,r4,#0xff` before the strh): 130 stays 130, never s8 -126.
const KEY = { keyword: 130, profile: 131, ending: 132 };

function fakeStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

function blankGame() {
  return { itemSlots: [], keywordBytes: [], profileSwitchBytes: [], collSwitch: 0 };
}

/** Open exactly n of the given bank (keyword/profile use 2-bit rows, endings a
 *  4-byte LSB-first bit bank) — the count the native getters would report. */
function openKeywords(game, n) { for (let i = 0; i < n; i += 1) setSwitchKeyword(game, i, 1); }
function openProfiles(game, n) { for (let i = 0; i < n; i += 1) setSwitchProfile(game, i, 2); }
function openEndings(n) {
  const b = [0, 0, 0, 0];
  for (let i = 0; i < n; i += 1) b[i >> 3] |= (1 << (i & 7));
  return b;
}

/* ------------------------------------------------ percent + boundaries ------ */

test('compPercent = floor(100*(endings+profiles+keywords)/285) (Collection_checkCompPercent @0x74134-0x74160)', () => {
  assert.equal(computeCompPercent({ endCnt: 0, profileCnt: 0, keywordCnt: 0 }), 0);
  // 57 opened of 285 = exactly 20%; one total more is 20 (23.5→trunc), and the
  // full collection is 100. Reproduces the smull divide-by-285 magic.
  assert.equal(computeCompPercent({ endCnt: 20, profileCnt: 30, keywordCnt: 7 }), 20);
  assert.equal(computeCompPercent({ endCnt: 21, profileCnt: 30, keywordCnt: 7 }), 20);
  assert.equal(computeCompPercent({ endCnt: 30, profileCnt: 90, keywordCnt: 165 }), 100);
  assert.equal(computeCompPercent({ endCnt: 10, profileCnt: 40, keywordCnt: 92 }), 49); // 142/285 = 49.8 → 49
});

test('compPercent stored on game.compPercent by the grant (save record "at"+0x0D)', () => {
  const g = blankGame();
  openKeywords(g, 165);
  const r = applyCollectionRewards(g, { endings: openEndings(30) });
  assert.equal(g.compPercent, r.percent);
  assert.equal(r.percent, computeCompPercent({ endCnt: 30, profileCnt: 0, keywordCnt: 165 }));
});

/* ------------------------------------------------ exact thresholds --------- */

test('keyword grant fires at EXACTLY 165 and not one short (checkCompPercent @0x7417c cmp #0xa50000)', () => {
  const short = blankGame();
  openKeywords(short, 164);
  assert.equal(countOpenKeywords(short), 164);
  assert.deepEqual(pendingRewards({ endCnt: 0, profileCnt: 0, keywordCnt: 164 }, 0).map((r) => r.kind), [],
    '164 keywords is one short — nothing arms');
  assert.equal(rewardDue(COLLECTION_REWARDS[0], { endCnt: 0, profileCnt: 0, keywordCnt: 164 }), false);

  const hit = blankGame();
  openKeywords(hit, 165);
  assert.equal(countOpenKeywords(hit), 165);
  const granted = applyCollectionRewards(hit, { endings: openEndings(0) });
  assert.deepEqual(granted.granted.map((x) => x.type), [KEY.keyword], 'only the keyword key arms');
  assert.deepEqual(hit.itemSlots, [130], 'item 130 inserted through the port path');
  assert.equal(getCollSwitch(hit.collSwitch, 0), 1, '_switchColl bit 0 armed');
});

test('profile grant fires at EXACTLY 90 and not one short (checkCompPercent @0x7416c cmp #0x5a0000)', () => {
  const short = blankGame();
  openProfiles(short, 89);
  assert.equal(countOpenProfiles(short), 89);
  assert.equal(rewardDue(COLLECTION_REWARDS[1], { endCnt: 0, profileCnt: 89, keywordCnt: 0 }), false);
  assert.equal(applyCollectionRewards(short, { endings: openEndings(0) }).granted.length, 0);

  const hit = blankGame();
  openProfiles(hit, 90);
  const granted = applyCollectionRewards(hit, { endings: openEndings(0) });
  assert.deepEqual(granted.granted.map((x) => x.type), [KEY.profile]);
  assert.deepEqual(hit.itemSlots, [131]);
  assert.equal(getCollSwitch(hit.collSwitch, 1), 1);
});

test('ending grant fires at EXACTLY 30 and not one short (checkCompPercent @0x7415c cmp r3,#0x1e)', () => {
  assert.equal(countOpenEndings(openEndings(29)), 29);
  assert.equal(rewardDue(COLLECTION_REWARDS[2], { endCnt: 29, profileCnt: 0, keywordCnt: 0 }), false);
  const short = blankGame();
  assert.equal(applyCollectionRewards(short, { endings: openEndings(29) }).granted.length, 0);

  assert.equal(countOpenEndings(openEndings(30)), 30);
  const g = blankGame();
  const granted = applyCollectionRewards(g, { endings: openEndings(30) });
  assert.deepEqual(granted.granted.map((x) => x.type), [KEY.ending]);
  assert.deepEqual(g.itemSlots, [132]);
  assert.equal(getCollSwitch(g.collSwitch, 2), 1);
});

/* ------------------------------------------------ once-gating -------------- */

test('each grant inserts the right type EXACTLY ONCE even when the threshold is re-crossed', () => {
  const g = blankGame();
  openKeywords(g, 165);
  openProfiles(g, 90);
  const endings = openEndings(30);

  const first = applyCollectionRewards(g, { endings });
  assert.deepEqual(first.granted.map((x) => x.type).sort((a, b) => a - b), [130, 131, 132],
    'all three arm on the first pass (Collection_Proc insert order 0x84/0x83/0x82)');
  assert.equal(g.collSwitch, 0b111);

  // Re-run repeatedly with the thresholds still met: the _switchColl bit gate
  // (getCollSwitch != 0) means nothing new is inserted.
  for (let i = 0; i < 5; i += 1) {
    const again = applyCollectionRewards(g, { endings });
    assert.deepEqual(again.granted, [], 'already-armed rewards never re-grant');
  }
  assert.deepEqual(g.itemSlots.slice().sort((a, b) => a - b), [130, 131, 132].sort((a, b) => a - b));
  assert.equal(g.itemSlots.length, 3, 'exactly one of each key in the bag');
});

test('getCollSwitch/setCollSwitch mirror GameData_get/setCollSwitch bit accessors', () => {
  let cs = 0;
  for (const bit of [0, 1, 2]) {
    assert.equal(getCollSwitch(cs, bit), 0);
    cs = setCollSwitch(cs, bit, 1);
    assert.equal(getCollSwitch(cs, bit), 1);
  }
  assert.equal(cs, 0b111);
  cs = setCollSwitch(cs, 1, 0);
  assert.equal(cs, 0b101, 'setCollSwitch clears on a non-1 value (@0x40694 bic)');
  assert.throws(() => setCollSwitch(0, 8, 1), RangeError, 'idx stays within the byte');
});

/* ------------------------------------------------ save-codec round-trip ---- */

test('_switchColl round-trips through the "ia" save codec at byte 0x18', () => {
  const g = blankGame();
  openKeywords(g, 165); openProfiles(g, 90);
  applyCollectionRewards(g, { endings: openEndings(30) });
  assert.equal(g.collSwitch, 0b111);

  const record = encodeItemSave({ itemSlots: g.itemSlots, collSwitch: g.collSwitch });
  assert.equal(record.length, ITEM_SAVE_BYTES);
  assert.equal(record[0x18], 0b111, 'GameData_SaveItemData @0x40d34: _switchColl at buf[0x18]');
  const decoded = decodeItemSave(record);
  assert.equal(decoded.collSwitch, 0b111, 'GameData_LoadGame @0x4236c restores _switchColl');
  assert.deepEqual(decoded.itemSlots, g.itemSlots);
});

test('real save→load cycle (Continue, full) round-trips the granted collSwitch on the live state', () => {
  const storage = fakeStorage();
  const live = { itemSlots: [], keywordBytes: [], profileSwitchBytes: [], collSwitch: 0, mapId: 49 };
  const published = {};
  const adapter = createRoP2SavesAdapter({
    storage,
    publish: (k, v) => { published[k] = String(v); },
    session: {
      saveGameState: () => live,
      saveItemState: () => ({ itemSlots: live.itemSlots, collSwitch: live.collSwitch }),
    },
  });
  adapter.mount();

  openKeywords(live, 165); openProfiles(live, 90);
  applyCollectionRewards(live, { endings: openEndings(30) }); // grants into the live bag
  assert.equal(adapter.saveRun(), true);

  live.itemSlots = []; live.collSwitch = 0;
  const decoded = adapter.loadRun({ full: true });
  assert.ok(decoded);
  assert.equal(live.collSwitch, 0b111, 'collSwitch lands from the record');
  assert.deepEqual(live.itemSlots.slice().sort(), [130, 131, 132].sort());
});

/* ------------------------------------------------ restart keep-test -------- */

test('RESTART keep-test (Item_removeAllExceptCollItem @0x57074) survives exactly {130,131,132} — now driven by the real grant', () => {
  // A run in progress: the grant dropped the three keys into a bag that also
  // carries ordinary items. Saving persists collSwitch = 0b111 in byte 0x18.
  const storage = fakeStorage();
  const live = { itemSlots: [], keywordBytes: [], profileSwitchBytes: [], collSwitch: 0, mapId: 49 };
  const adapter = createRoP2SavesAdapter({
    storage,
    publish: () => {},
    session: {
      saveGameState: () => live,
      saveItemState: () => ({ itemSlots: live.itemSlots, collSwitch: live.collSwitch }),
    },
  });
  adapter.mount();
  openKeywords(live, 165); openProfiles(live, 90);
  applyCollectionRewards(live, { endings: openEndings(30) }); // → [130,131,132]
  live.itemSlots.push(26, 44); // ordinary items picked up later
  assert.equal(adapter.saveRun(), true);

  // Restart: initForRestart filters the LIVE RAM bag with the keep-test and
  // carries _switchColl from the record. Bag holds the keys + junk; only the
  // three collection rewards survive ((u16)(type-0x82) <= 2).
  const beforeRestart = [...live.itemSlots];
  const decoded = adapter.loadRun({ full: false });
  assert.ok(decoded);
  assert.deepEqual(live.itemSlots.slice().sort(), [130, 131, 132].sort(),
    `only {130,131,132} survive; junk ${JSON.stringify(beforeRestart)} dropped`);
  assert.ok(!live.itemSlots.includes(26) && !live.itemSlots.includes(44),
    'ordinary items do NOT survive a restart');
  assert.equal(live.collSwitch, 0b111, '_switchColl carries across the restart (record byte 0x18)');
});

test('hand-built keep-test still agrees with the codec for the granted bag', () => {
  // Live u8 bag: the three keys (130/131/132) plus two ordinary rows (7 and
  // 129) that the keep-test must drop.
  const bag = [130, 131, 132, 7, 129];
  const record = encodeItemSave({ itemSlots: bag, collSwitch: 0b111 });
  const live = { itemSlots: [...bag], collSwitch: 0 };
  applyItemLoad(live, record, { full: false });
  assert.deepEqual(live.itemSlots, [130, 131, 132]);
});

/* ------------------------------------------------ host adapter seam -------- */

test('host collection adapter drives the pure grant through the ctx.session seam', () => {
  const published = {};
  const game = { itemSlots: [], keywordBytes: [], profileSwitchBytes: [], collSwitch: 0 };
  const endings = openEndings(30);
  openKeywords(game, 165); openProfiles(game, 90);
  const adapter = createRoP2CollectionAdapter({
    publish: (k, v) => { published[k] = String(v); },
    session: {
      saveGameState: () => game,
      saveProfileState: () => ({ endings }),
    },
  });
  adapter.mount();
  assert.equal(adapter.paint(), null, 'no visual surface');
  assert.equal(adapter.handlePointer(), null);
  const res = adapter.checkAndGrant();
  assert.deepEqual(res.granted.map((x) => x.type).sort(), [130, 131, 132]);
  assert.equal(game.collSwitch, 0b111);
  assert.equal(published.rop2CollSwitch, '7');
  assert.equal(published.rop2CollPercent, '100');
  assert.deepEqual(adapter.counts(), { endCnt: 30, profileCnt: 90, keywordCnt: 165 });
});

/* ------------------------------------------------ THE POINT: reachability -- */

const BONUS = { 130: 150, 131: 126, 132: 141 }; // cond-11 operand → op46 target scene

function enterStairsRoom(sceneId) {
  const world = loadWorld();
  const session = newSession(world);
  session.effects = [];
  session.loadMap(sceneId);
  drain(session); // room 19 entry chunk settles the scene to idle
  assert.equal(session.mapId, sceneId, 'idle on the 3층 계단방 scene');
  return { world, session };
}

function grantAndEquip(session, type) {
  openKeywords(session.game, 165);
  openProfiles(session.game, 90);
  for (let id = 0; id < 30; id += 1) session.profile.endings[id >> 3] |= (1 << (id & 7));
  const res = applyCollectionRewards(session.game, { endings: session.profile.endings });
  assert.deepEqual(res.granted.map((x) => x.type).sort(), [130, 131, 132]);
  const slot = session.game.itemSlots.findIndex((t) => (t & 0xff) === type);
  assert.ok(slot >= 0, `granted ${type} is in the bag`);
  session.selectUseSlot(slot); // equip (ItemPop_select @0x58980) arms cursorType 1 + useData[0]=type
  assert.equal(session.game.cursorType, 1);
  assert.equal((session.game.useData[0] & 0xff), type, 'cond-11 useItemEq operand now matches');
}

// Scenes 58/81/115 carry the same arms but ALSO gate them on a story event bit
// (cond 2, e.g. event 109 in scene 115) that only a scripted op71 can raise, so
// scene 49 is the clean cond-11-only site that isolates the grant.
for (const [sceneId, type, target] of [[49, 130, 150], [49, 131, 126], [49, 132, 141]]) {
  test(`bonus scene ${target} is REACHABLE once granted: scene ${sceneId}/C2 op46 fires when item ${type} is used`, () => {
    const { session } = enterStairsRoom(sceneId);
    grantAndEquip(session, type);
    const before = session.effects.length;
    session.dispatchEvent(2, 2); // item-use (trigger 2) on the door eventId-2 hotspot of room 19 → cond chunk 2
    // The function crosses op10's native delay ([ev+4] frames, tickMovie case
    // 10 @0x3df9c) and op54's native Map_isEffOn ramp before op46. Stop as
    // soon as those automatic waits release so we do not walk the bonus scene
    // itself into its credits park.
    for (let i = 0; i < 400 && (session.wait === 'yield' || session.wait === 'screenFx' || session.wait === 'delay'); i += 1) session.tick();
    const fresh = session.effects.slice(before);
    const trans = fresh.find((e) => e.type === 'transition' && e.mapId === sceneId);
    assert.ok(trans, 'the cond-11 arm executed its func and hit op46');
    assert.equal(trans.via, 'op46');
    assert.equal(trans.targetMapId, target, `op46 jumps to bonus scene ${target}`);
  });
}

test('the SAME arm is UNREACHABLE without the grant (the dead arm the gap left behind)', () => {
  const { session } = enterStairsRoom(49);
  // Nothing granted, nothing equipped: cond-11 is false for all three keys, so
  // chunk C2 never reaches an op46 into a bonus scene.
  assert.equal(session.game.cursorType, 0);
  const before = session.effects.length;
  session.dispatchEvent(2, 2);
  const fresh = session.effects.slice(before);
  const toBonus = fresh.filter((e) => e.type === 'transition'
    && [150, 126, 141].includes(e.targetMapId));
  assert.deepEqual(toBonus, [], 'no bonus-scene op46 fires without the granted key');
});
