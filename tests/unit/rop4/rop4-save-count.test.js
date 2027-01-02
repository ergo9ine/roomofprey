/**
 * ROP4-B44 (S15-R4-02): the Common SAVE counter counts only completed writes.
 *
 * Native `QuickSave::Init @0xc6074` bumps `gd+0x192c` (`ROP4_COUNTER_SAVE`)
 * BEFORE `ProcessSave @0xc5ee0` writes, in modes 0 and 1, with no undo when
 * the storage group fails — so a quota failure at 48 left storage at 48 but
 * the live counter at 49, and one successful retry persisted 50 and unlocked
 * mission 8 one write early (two failures unlocked it in memory at once).
 *
 * Patched behaviour (ROP4-B44): a failed mode 0/1 write rolls the live
 * counter, the mission bits and any mission popups queued by that bump back
 * to their pre-attempt state (in place: the counter/mission/popup arrays keep
 * their identity), while the synchronous storage group still rolls the
 * persisted bytes back and the error/feedback semantics stay unchanged.
 * `strict-original` and a patched policy with ROP4-B44 disabled retain the
 * native pre-increment. ROP4-B32 (the op36 lock skipping the mode-0 bump) is
 * governed independently in both directions, and modes 2/5/6 never count.
 *
 * Driven through the real host bridge (`createRop4StorageBridge` +
 * `doSaveSlot` + the QuickSave machine) over a small synchronous storage,
 * with a real `RoP4GameSession` so `bumpCounter4` / `setMissionSwitch4` /
 * `exportRoP4Profile` are the production counter/mission code. Failures are
 * injected late in the save group (costume last, the mode-1 slot-event copy
 * after it, the profile record) and cleared in place for the retry on the
 * same profile. Callback snapshots are taken inside `onPerformed`, i.e.
 * after `performSaveGroup` has published the stored/error outcome: the
 * observer must already see the rolled-back (failure) or counted-and-
 * persisted (success) counter, mission bits and popup queue.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeCommon4, getBit4, setBit4,
  ROP4_COUNTER_MENU, ROP4_COUNTER_OK, ROP4_COUNTER_SAVE,
} from '../../../src/packs/rop4/domain/common-record.js';
import {
  createRoP4PatchPolicy, setActiveRoP4PatchPolicy,
  DEFAULT_ROP4_PATCH_POLICY, STRICT_ORIGINAL_ROP4_POLICY,
} from '../../../src/packs/rop4/domain/patches/policy.js';
import {
  rop4CostumeKey, rop4FirstSaveKey, rop4KGameKey, rop4ProfileKey,
  rop4SlotEventKey, rop4SlotKey, saveRoP4Costume, saveRoP4Profile,
} from '../../../src/packs/rop4/application/save.js';
import { RoP4GameSession } from '../../../src/packs/rop4/application/vm.js';
import { createRop4StorageBridge } from '../../../src/packs/rop4/adapters/storage-bridge.js';

after(() => setActiveRoP4PatchPolicy(null));

const SAVE_INDEX = ROP4_COUNTER_SAVE.index;
const MENU_COUNT = 7;
const OK_COUNT = 9;
const SLOT_DONE_MSG = { 0: 18, 1: 19, 2: 20 }; // rop4QuickSaveSlotText
const PATCHED = DEFAULT_ROP4_PATCH_POLICY;
const STRICT = STRICT_ORIGINAL_ROP4_POLICY;
const patchedWithout = (overrides) => createRoP4PatchPolicy('patched', overrides);

function synthMap() {
  return {
    id: 900, imageId: 0, doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function missionBytesFor(ids) {
  const bank = [0, 0, 0, 0];
  for (const id of ids) setBit4(bank, id, 1);
  return bank;
}

function makeSession(policy, { saveCounter = 48, missions = [0, 1], menuByte = 0 } = {}) {
  const session = new RoP4GameSession({
    patchPolicy: policy,
    maps: [synthMap()],
    sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 }, clearCount: 0,
  });
  session.enterMap(900);
  session.inGame4 = true;
  const counters = [0, 0, 0];
  counters[ROP4_COUNTER_MENU.index] = MENU_COUNT;
  counters[SAVE_INDEX] = saveCounter;
  counters[ROP4_COUNTER_OK.index] = OK_COUNT;
  session.game.counterBytes4 = counters;
  session.game.missionBytes4 = [0, 0, 0, 0];
  for (const id of missions) setBit4(session.game.missionBytes4, id, 1);
  session.game.menuByte4 = menuByte;
  // Distinctive unrelated Common lanes: they must survive every attempt and
  // be carried verbatim into the persisted record on success.
  session.game.compPercent4 = 0x2a;
  session.game.charMirrorBytes4[0] = 0x11;
  session.game.charMirrorBytes4[1] = 0x12;
  session.game.charMirrorBytes4[2] = 0x13;
  session.game.profileBytes4[0] = 0x21;
  session.game.keywordBytes4[0] = 0x31;
  session.game.miniMapBytes4[0] = 0x41;
  session.profile.endings[0] = 0x40;
  session.profile.endings[5] = 0x80;
  session.installCostume4(Array.from({ length: 36 }, (_, i) => (i * 3) & 0xff));
  const sentinelPopups = [{ kind: 1, id: 123 }, { kind: 0, id: 45 }];
  session.collectPopups4 = [...sentinelPopups];
  return { session, sentinelPopups };
}

function persistedEnvelope(h) {
  const raw = h.data.get(rop4ProfileKey());
  return raw ? JSON.parse(raw) : null;
}

function persistedLanes(h) {
  const env = persistedEnvelope(h);
  return env?.common ? decodeCommon4(env.common) : null;
}

function makeHarness({ policy = PATCHED, saveCounter = 48, missions = [0, 1], menuByte = 0 } = {}) {
  setActiveRoP4PatchPolicy(policy);
  const { session, sentinelPopups } = makeSession(policy, { saveCounter, missions, menuByte });
  const failKeys = new Set();
  const data = new Map([
    [rop4SlotKey(0), 'prior-slot0'], [rop4SlotKey(1), 'prior-slot1'],
    [rop4KGameKey(0), 'prior-k0'], [rop4KGameKey(1), 'prior-k1'],
    [rop4CostumeKey(), 'prior-costume'],
    [rop4SlotEventKey(0), 'prior-event0'], [rop4SlotEventKey(1), 'prior-event1'],
    ['unrelated', 'keep-me'],
  ]);
  const storage = {
    getItem(key) { return data.get(key) ?? null; },
    setItem(key, v) {
      if (failKeys.has(key)) throw new Error('quota');
      data.set(key, String(v));
    },
    removeItem(key) { data.delete(key); },
  };
  const optionsBytes = new Array(11).fill(0);
  const host = {
    ports: { storage },
    canvas: { dataset: {}, width: 400, height: 240 },
    canvasCtx: () => null,
    gate: { isCurrent: () => true },
    rop4QuickSave: null,
    playSlot: 0,
    quickSaveDef: {},
    pumpEnsure() {},
    rop4PatchPolicy: policy,
    optionsBytes,
    rop4Boot: {
      session,
      saveProfile: (store) => saveRoP4Profile(store, { ...session.exportRoP4Profile(), options: [...optionsBytes] }),
      saveCostume: (store) => saveRoP4Costume(store, session.costumeBytes4()),
    },
    publishSurface(k, v) { this.canvas.dataset[k] = v; },
  };
  createRop4StorageBridge(host);
  // The genuine prior profile on this device: Common at `saveCounter` with
  // the seeded mission/lane bytes, written before any failure is armed.
  assert.equal(host.rop4Boot.saveProfile(storage), true, 'seed profile write');
  const h = {
    host, session, data, storage, failKeys, sentinelPopups,
    callbacks: [],
    refs: {
      counters: session.game.counterBytes4,
      mission: session.game.missionBytes4,
      popups: session.collectPopups4,
    },
    seeded: null,
  };
  h.seeded = persistedLanes(h);
  assert.equal(h.seeded.counters[SAVE_INDEX], saveCounter, 'seeded persisted SAVE counter');
  assert.deepEqual(h.seeded.mission, missionBytesFor(missions), 'seeded persisted missions');
  return h;
}

function assertLive(h, { counters, missions, popups }) {
  const s = h.session;
  assert.equal(s.game.counterBytes4, h.refs.counters, 'counter array reference survives');
  assert.equal(s.game.missionBytes4, h.refs.mission, 'mission array reference survives');
  assert.equal(s.collectPopups4, h.refs.popups, 'popup queue reference survives');
  assert.deepEqual([...s.game.counterBytes4], counters, 'live counters (menu, save, ok)');
  assert.deepEqual([...s.game.missionBytes4], missionBytesFor(missions), 'live mission bits');
  assert.deepEqual(s.collectPopups4.map((p) => ({ ...p })), popups, 'live popup queue');
  for (let i = 0; i < h.sentinelPopups.length; i += 1) {
    assert.equal(s.collectPopups4[i], h.sentinelPopups[i], `sentinel popup ${i} object survives`);
  }
}

function assertPersisted(h, { saveCounter, missions }) {
  const lanes = persistedLanes(h);
  assert.ok(lanes, 'persisted Common record present');
  assert.deepEqual(lanes.counters, [MENU_COUNT, saveCounter, OK_COUNT], 'persisted counters');
  assert.deepEqual(lanes.mission, missionBytesFor(missions), 'persisted mission bits');
  for (const lane of ['endings', 'profile', 'keyword', 'miniMap', 'charMirror']) {
    assert.deepEqual(lanes[lane], h.seeded[lane], `persisted ${lane} lane unchanged`);
  }
  assert.equal(lanes.compPercent, h.seeded.compPercent, 'persisted completion lane unchanged');
}

async function flushMicrotasks() {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
}

async function untilQuickSaveOpen(h) {
  for (let i = 0; i < 20 && h.host.rop4QuickSave === null; i += 1) await Promise.resolve();
  assert.ok(h.host.rop4QuickSave, 'QuickSave machine opened');
}

/** One full mode 0/1 attempt through doSaveSlot + two machine frames + quit. */
async function attemptSave(h, { slot, mode }) {
  const ds = h.host.canvas.dataset;
  const events = [];
  const before = h.callbacks.length;
  const started = h.host.doSaveSlot(slot, {
    mode,
    onPerformed(ok) {
      const lanes = persistedLanes(h);
      h.callbacks.push({
        ok,
        counters: [...h.session.game.counterBytes4],
        counter: h.session.game.counterBytes4[SAVE_INDEX],
        mission: [...h.session.game.missionBytes4],
        mission8: getBit4(h.session.game.missionBytes4, 8),
        mission23: getBit4(h.session.game.missionBytes4, 23),
        popups: h.session.collectPopups4.map((p) => ({ ...p })),
        persistedCounter: lanes?.counters[SAVE_INDEX] ?? null,
        persistedMission: lanes ? [...lanes.mission] : null,
        error: ds.rop4SaveError ?? null,
        stored: ds.rop4SaveStored ?? null,
        qs: ds.rop4QuickSave ?? null,
      });
      events.push(`callback:${ok}`);
    },
  });
  assert.equal(started, true, 'doSaveSlot starts');
  await untilQuickSaveOpen(h);
  assert.equal(ds.rop4QuickSave, `${mode}:open`, 'Init marker published');
  h.host.quickSavePaint();
  assert.equal(ds.rop4QuickSave, `${mode}:open`, 'state 1 paint stays suppressed');
  h.host.quickSaveFrame();
  events.push(`frame:${ds.rop4QuickSave}`);
  assert.match(ds.rop4QuickSave ?? '', new RegExp(`^${mode}:state2:`), 'state 1 -> 2 frame');
  h.host.quickSaveFrame();
  events.push(`frame:${ds.rop4QuickSave}`);
  assert.match(ds.rop4QuickSave ?? '', new RegExp(`^${mode}:state3:`), 'write frame lands in state 3');
  assert.equal(events.length, 3, 'frame, callback, frame ordering');
  assert.match(events[0], /:state2:/, 'callback runs after the state-2 frame');
  assert.ok(events[1].startsWith('callback:'), 'callback runs inside the write frame');
  assert.match(events[2], /:state3:/, 'state-3 paint follows the callback');
  const mine = h.callbacks.slice(before);
  assert.equal(mine.length, 1, 'onPerformed fires exactly once per attempt');
  const cb = mine[0];
  const machine = h.host.rop4QuickSave.machine.snapshot();
  assert.equal(machine.wrote, cb.ok, 'machine wrote flag matches the callback');
  assert.equal(machine.msgId, cb.ok ? SLOT_DONE_MSG[slot] : 21, 'done/refused message id');
  if (cb.ok) {
    assert.equal(ds.rop4SaveError, undefined, 'success clears the save error');
    assert.equal(ds.rop4SaveStored, `checkpoint@${rop4SlotKey(slot)}`, 'success publishes the slot');
  } else {
    assert.match(ds.rop4SaveError ?? '', /quota/, 'failure publishes the storage error');
    assert.equal(ds.rop4SaveStored, undefined, 'failure clears the slot publish');
    assert.equal(ds.rop4KGameStored, undefined, 'failure clears the K publish');
  }
  await h.host.quickSaveQuit();
  await flushMicrotasks();
  assert.equal(h.host.rop4QuickSave, null, 'popup quit between attempts');
  return { cb, events, machine };
}

/** Mode 0 under the op36 lock: refused in Init, ProcessSave never runs. */
async function attemptLockedMode0(h) {
  const ds = h.host.canvas.dataset;
  const callbacks = [];
  assert.equal(h.host.doSaveSlot(0, { mode: 0, onPerformed(ok) { callbacks.push(ok); } }), true);
  await untilQuickSaveOpen(h);
  assert.equal(ds.rop4QuickSave, '0:open', 'Init marker published');
  h.host.quickSavePaint();
  assert.match(ds.rop4QuickSave ?? '', /^0:state0:.*:msg21$/, 'cannot-save string under the lock');
  h.host.quickSaveFrame();
  h.host.quickSaveFrame();
  assert.match(ds.rop4QuickSave ?? '', /^0:state0:.*:msg21$/, 'locked machine never advances');
  assert.deepEqual(callbacks, [], 'perform/onPerformed never runs under the lock');
  const machine = h.host.rop4QuickSave.machine.snapshot();
  assert.deepEqual([machine.state, machine.wrote], [0, false], 'locked machine stays unwritten');
  await h.host.quickSaveQuit();
  await flushMicrotasks();
  assert.equal(h.host.rop4QuickSave, null, 'locked popup quit');
  return callbacks;
}

function reloadPersistedCommon(h) {
  const fresh = new RoP4GameSession({
    maps: [synthMap()],
    sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 }, clearCount: 0,
  });
  fresh.installRoP4Common(persistedEnvelope(h).common);
  return fresh;
}

test('patched mode 0: late costume failure rolls back to 48 twice, retries count 48->49->50 once, failure at 50 keeps the earned mission', async () => {
  const h = makeHarness({ policy: PATCHED, saveCounter: 48, missions: [0, 1] });
  const sentinels = h.sentinelPopups.map((p) => ({ ...p }));
  const before = new Map(h.data);

  h.failKeys.add(rop4CostumeKey()); // final write of the mode-0 group
  for (let i = 0; i < 2; i += 1) {
    const { cb } = await attemptSave(h, { slot: 0, mode: 0 });
    assert.equal(cb.ok, false, 'failed write reports false');
    assert.equal(cb.counter, 48, 'callback already sees the rolled-back counter');
    assert.equal(cb.mission8, 0, 'callback sees no mission 8');
    assert.deepEqual(cb.popups, sentinels, 'callback sees only the preserved popups');
    assert.equal(cb.persistedCounter, 48, 'callback sees the prior persisted counter');
    assert.deepEqual(cb.persistedMission, missionBytesFor([0, 1]), 'callback persisted missions');
    assert.match(cb.error ?? '', /quota/, 'callback sees the published error');
    assert.match(cb.qs ?? '', /:state2:/, 'callback fires before the state-3 paint');
    assertLive(h, { counters: [MENU_COUNT, 48, OK_COUNT], missions: [0, 1], popups: sentinels });
    assert.deepEqual(h.data, before, 'storage byte-identical after the failed group');
    assert.equal(h.data.has(rop4FirstSaveKey()), false, 'staged first-save marker rolled back');
  }

  h.failKeys.clear();
  const retry = await attemptSave(h, { slot: 0, mode: 0 });
  assert.equal(retry.cb.ok, true, 'retry succeeds');
  assert.equal(retry.cb.counter, 49, 'callback sees the single counted write');
  assert.equal(retry.cb.persistedCounter, 49, 'same-attempt persisted profile carries 49');
  assert.equal(retry.cb.mission8, 0, 'no mission at 49');
  assert.deepEqual(retry.cb.popups, sentinels, 'no popup at 49');
  assertLive(h, { counters: [MENU_COUNT, 49, OK_COUNT], missions: [0, 1], popups: sentinels });
  assertPersisted(h, { saveCounter: 49, missions: [0, 1] });
  assert.equal(h.data.get(rop4FirstSaveKey()), '0', 'first-save marker persisted');
  const loaded49 = reloadPersistedCommon(h);
  assert.equal(loaded49.game.counterBytes4[SAVE_INDEX], 49, 'a fresh load reads 49 (the control)');
  assert.equal(getBit4(loaded49.game.missionBytes4, 8), 0, 'a fresh load has no mission 8 at 49');

  const fiftieth = await attemptSave(h, { slot: 0, mode: 0 });
  const withMission = [...sentinels, { kind: 4, id: 8 }];
  assert.equal(fiftieth.cb.ok, true);
  assert.equal(fiftieth.cb.counter, 50, 'callback sees the saturating count');
  assert.equal(fiftieth.cb.mission8, 1, 'callback sees mission 8 queued by the counted write');
  assert.deepEqual(fiftieth.cb.popups, withMission, 'exactly one mission-8 popup, after the preserved queue');
  assert.equal(fiftieth.cb.persistedCounter, 50, 'same-attempt persisted profile carries 50');
  assert.deepEqual(fiftieth.cb.persistedMission, missionBytesFor([0, 1, 8]), 'persisted mission 8 in the same profile');
  assertLive(h, { counters: [MENU_COUNT, 50, OK_COUNT], missions: [0, 1, 8], popups: withMission });
  assertPersisted(h, { saveCounter: 50, missions: [0, 1, 8] });
  const loaded50 = reloadPersistedCommon(h);
  assert.equal(loaded50.game.counterBytes4[SAVE_INDEX], 50, 'a fresh load reads 50');
  assert.equal(getBit4(loaded50.game.missionBytes4, 8), 1, 'a fresh load carries mission 8');

  // A failure at the cap must not revoke the already-earned achievement.
  // Change one equip byte first: with Date.now() fixed, an unchanged costume
  // envelope would be byte-identical to disk and writeRoP4SaveGroup would
  // skip it, so the injected quota failure would never execute.
  const changedCostume = h.session.costumeBytes4();
  changedCostume[0] = (changedCostume[0] + 1) & 0xff;
  h.session.installCostume4(changedCostume);
  const before50 = new Map(h.data);
  h.failKeys.add(rop4CostumeKey());
  const failAtCap = await attemptSave(h, { slot: 0, mode: 0 });
  assert.equal(failAtCap.cb.ok, false);
  assert.equal(failAtCap.cb.counter, 50, 'earned count survives a later failure');
  assert.equal(failAtCap.cb.mission8, 1, 'earned mission survives a later failure');
  assert.deepEqual(failAtCap.cb.popups, withMission, 'no popup is removed or duplicated at the cap');
  assertLive(h, { counters: [MENU_COUNT, 50, OK_COUNT], missions: [0, 1, 8], popups: withMission });
  assert.deepEqual(h.data, before50, 'storage byte-identical after the cap failure');

  h.failKeys.clear();
  const again = await attemptSave(h, { slot: 0, mode: 0 });
  assert.equal(again.cb.ok, true);
  assert.equal(again.cb.counter, 50, 'saturated counter does not double-increment');
  assert.deepEqual(again.cb.popups, withMission, 'saturated success queues no duplicate popup');
  assertPersisted(h, { saveCounter: 50, missions: [0, 1, 8] });
  assert.equal(h.session.costumeBytes4()[0], changedCostume[0], 'changed equip survives the retry');
  assert.equal(JSON.parse(h.data.get(rop4CostumeKey())).record[0], changedCostume[0], 'changed equip persisted on retry');
});

test('patched mode 0: a profile-record failure at 49 rolls back before mission 8, retry persists 50 + mission 8', async () => {
  const h = makeHarness({ policy: PATCHED, saveCounter: 49, missions: [0, 1] });
  const sentinels = h.sentinelPopups.map((p) => ({ ...p }));
  const before = new Map(h.data);

  h.failKeys.add(rop4ProfileKey());
  const failed = await attemptSave(h, { slot: 0, mode: 0 });
  assert.equal(failed.cb.ok, false);
  assert.equal(failed.cb.counter, 49, 'the saturating bump is undone at the callback');
  assert.equal(failed.cb.mission8, 0, 'no early mission 8 at the callback');
  assert.deepEqual(failed.cb.popups, sentinels, 'no early mission popup at the callback');
  assert.equal(failed.cb.persistedCounter, 49, 'persisted profile untouched');
  assertLive(h, { counters: [MENU_COUNT, 49, OK_COUNT], missions: [0, 1], popups: sentinels });
  assert.deepEqual(h.data, before, 'storage byte-identical after the failed group');

  h.failKeys.clear();
  const retried = await attemptSave(h, { slot: 0, mode: 0 });
  assert.equal(retried.cb.ok, true);
  assert.equal(retried.cb.counter, 50);
  assert.equal(retried.cb.mission8, 1);
  assert.deepEqual(retried.cb.popups, [...sentinels, { kind: 4, id: 8 }]);
  assertPersisted(h, { saveCounter: 50, missions: [0, 1, 8] });
});

test('patched mode 1: failure of the slot-event copy (last write) at 49 revokes mission 8 and the chained mission 23, retry persists both once', async () => {
  const almostAll = Array.from({ length: 23 }, (_, i) => i).filter((id) => id !== 8); // 0..22 except 8
  const h = makeHarness({ policy: PATCHED, saveCounter: 49, missions: almostAll });
  const sentinels = h.sentinelPopups.map((p) => ({ ...p }));
  const before = new Map(h.data);

  h.failKeys.add(rop4SlotEventKey(1)); // the mode-1 copy is the final group write
  const failed = await attemptSave(h, { slot: 1, mode: 1 });
  assert.equal(failed.cb.ok, false);
  assert.equal(failed.cb.counter, 49, 'callback sees the rolled-back counter');
  assert.equal(failed.cb.mission8, 0, 'callback sees no mission 8');
  assert.equal(failed.cb.mission23, 0, 'callback sees no chained mission 23');
  assert.deepEqual(failed.cb.popups, sentinels, 'neither transient popup survives the callback');
  assert.equal(failed.cb.persistedCounter, 49, 'persisted profile untouched');
  assert.deepEqual(failed.cb.persistedMission, missionBytesFor(almostAll), 'persisted missions untouched');
  assertLive(h, { counters: [MENU_COUNT, 49, OK_COUNT], missions: almostAll, popups: sentinels });
  assert.deepEqual(h.data, before, 'storage byte-identical, source and target events intact');
  assert.equal(h.data.get(rop4SlotEventKey(1)), 'prior-event1', 'target event not overwritten');

  h.failKeys.clear();
  const retried = await attemptSave(h, { slot: 1, mode: 1 });
  const chained = [...sentinels, { kind: 4, id: 8 }, { kind: 4, id: 23 }];
  assert.equal(retried.cb.ok, true);
  assert.equal(retried.cb.counter, 50);
  assert.equal(retried.cb.mission8, 1, 'mission 8 lands on the completed write');
  assert.equal(retried.cb.mission23, 1, 'all-missions chains to 23 on the same write');
  assert.deepEqual(retried.cb.popups, chained, 'popups append in mission-8 then mission-23 order');
  assert.equal(retried.cb.persistedCounter, 50, 'same-attempt persisted profile carries 50');
  assert.deepEqual(retried.cb.persistedMission, [0xff, 0xff, 0xff, 0x00], 'persisted missions 0..23 in the same profile');
  assertLive(h, { counters: [MENU_COUNT, 50, OK_COUNT], missions: [...almostAll, 8, 23], popups: chained });
  assertPersisted(h, { saveCounter: 50, missions: [...almostAll, 8, 23] });
  assert.equal(h.data.get(rop4SlotEventKey(1)), 'prior-event0', 'mode-1 event copy lands on success');
  assert.equal(h.data.get(rop4SlotEventKey(0)), 'prior-event0', 'source event intact');

  const again = await attemptSave(h, { slot: 1, mode: 1 });
  assert.equal(again.cb.ok, true);
  assert.equal(again.cb.counter, 50, 'no double increment past the cap');
  assert.deepEqual(again.cb.popups, chained, 'no duplicate mission popups past the cap');
});

test('patched mode 0 failure rolls back with ROP4-B32 disabled too (B44 does not depend on B32)', async () => {
  for (const policy of [PATCHED, patchedWithout({ 'ROP4-B32': false })]) {
    const h = makeHarness({ policy, saveCounter: 48, missions: [0, 1] });
    const sentinels = h.sentinelPopups.map((p) => ({ ...p }));
    const before = new Map(h.data);
    h.failKeys.add(rop4CostumeKey());
    const failed = await attemptSave(h, { slot: 0, mode: 0 });
    assert.equal(failed.cb.ok, false);
    assert.equal(failed.cb.counter, 48, 'unlocked failure counts nothing');
    assertLive(h, { counters: [MENU_COUNT, 48, OK_COUNT], missions: [0, 1], popups: sentinels });
    assert.deepEqual(h.data, before, 'storage byte-identical');
    h.failKeys.clear();
    const retried = await attemptSave(h, { slot: 0, mode: 0 });
    assert.equal(retried.cb.counter, 49, 'retry counts exactly once');
    assertPersisted(h, { saveCounter: 49, missions: [0, 1] });
  }
});

test('strict-original retains the pre-increment: two failures leave live 50 + mission 8 while storage stays 48, retry persists without a duplicate popup', async () => {
  const h = makeHarness({ policy: STRICT, saveCounter: 48, missions: [0, 1] });
  const sentinels = h.sentinelPopups.map((p) => ({ ...p }));
  const before = new Map(h.data);
  h.failKeys.add(rop4CostumeKey());

  const first = await attemptSave(h, { slot: 0, mode: 0 });
  assert.equal(first.cb.ok, false);
  assert.equal(first.cb.counter, 49, 'strict: the Init bump is visible at the failure callback');
  assert.equal(first.cb.persistedCounter, 48, 'strict: storage still holds 48');
  assert.equal(first.cb.mission8, 0);
  assertLive(h, { counters: [MENU_COUNT, 49, OK_COUNT], missions: [0, 1], popups: sentinels });
  assert.deepEqual(h.data, before, 'strict: the group rollback still keeps storage at 48');

  const second = await attemptSave(h, { slot: 0, mode: 0 });
  assert.equal(second.cb.ok, false);
  assert.equal(second.cb.counter, 50, 'strict: the second failure saturates the live counter');
  assert.equal(second.cb.mission8, 1, 'strict: mission 8 unlocks in memory on a failed write');
  assert.deepEqual(second.cb.popups, [...sentinels, { kind: 4, id: 8 }], 'strict: the early popup is queued');
  assert.equal(second.cb.persistedCounter, 48, 'strict: storage still holds 48');
  assertLive(h, { counters: [MENU_COUNT, 50, OK_COUNT], missions: [0, 1, 8], popups: [...sentinels, { kind: 4, id: 8 }] });
  assert.deepEqual(h.data, before, 'strict: storage still byte-identical at 48');

  h.failKeys.clear();
  const retried = await attemptSave(h, { slot: 0, mode: 0 });
  assert.equal(retried.cb.ok, true);
  assert.equal(retried.cb.counter, 50, 'strict: saturated retry does not move past the cap');
  assert.deepEqual(retried.cb.popups, [...sentinels, { kind: 4, id: 8 }], 'strict: no duplicate popup on retry');
  assert.equal(retried.cb.persistedCounter, 50, 'strict: the retry finally persists 50');
  assertPersisted(h, { saveCounter: 50, missions: [0, 1, 8] });
});

test('ROP4-B44 disabled (patched mode) retains the pre-increment in modes 0 and 1', async () => {
  const policy = patchedWithout({ 'ROP4-B44': false });
  for (const [mode, slot, failKey] of [
    [0, 0, rop4CostumeKey()],
    [1, 1, rop4SlotEventKey(1)],
  ]) {
    const h = makeHarness({ policy, saveCounter: 48, missions: [0, 1] });
    const sentinels = h.sentinelPopups.map((p) => ({ ...p }));
    const before = new Map(h.data);
    h.failKeys.add(failKey);
    const failed = await attemptSave(h, { slot, mode });
    assert.equal(failed.cb.ok, false, `mode ${mode} failure reports false`);
    assert.equal(failed.cb.counter, 49, `mode ${mode} disabled B44 keeps the pre-increment`);
    assert.equal(failed.cb.persistedCounter, 48, `mode ${mode} storage stays 48`);
    assertLive(h, { counters: [MENU_COUNT, 49, OK_COUNT], missions: [0, 1], popups: sentinels });
    assert.deepEqual(h.data, before, `mode ${mode} storage byte-identical`);

    h.failKeys.clear();
    const retried = await attemptSave(h, { slot, mode });
    assert.equal(retried.cb.ok, true);
    assert.equal(retried.cb.counter, 50, `mode ${mode} retry increments the kept 49 to 50`);
    assert.equal(retried.cb.mission8, 1, `mode ${mode} retry unlocks mission 8`);
    assert.deepEqual(retried.cb.popups, [...sentinels, { kind: 4, id: 8 }]);
    assertPersisted(h, { saveCounter: 50, missions: [0, 1, 8] });
  }
});

test('ROP4-B32 lock policy is independent of B44: locked mode 0 counts only when B32 is off', async () => {
  const cases = [
    ['patched (B32+B44)', PATCHED, 48],
    ['B44 disabled, B32 enabled', patchedWithout({ 'ROP4-B44': false }), 48],
    ['B32 disabled, B44 enabled', patchedWithout({ 'ROP4-B32': false }), 49],
    ['B32+B44 disabled', patchedWithout({ 'ROP4-B32': false, 'ROP4-B44': false }), 49],
    ['strict-original', STRICT, 49],
  ];
  for (const [label, policy, expected] of cases) {
    const h = makeHarness({ policy, saveCounter: 48, missions: [0, 1], menuByte: 1 });
    const sentinels = h.sentinelPopups.map((p) => ({ ...p }));
    const before = new Map(h.data);
    await attemptLockedMode0(h);
    assertLive(h, {
      counters: [MENU_COUNT, expected, OK_COUNT],
      missions: [0, 1],
      popups: sentinels,
    });
    assertPersisted(h, { saveCounter: 48, missions: [0, 1] });
    assert.deepEqual(h.data, before, `${label}: locked attempt writes nothing`);
  }
});

test('patched: a locked mode-0 attempt neither counts nor poisons the profile; unlocking saves, and locked mode 1 still saves', async () => {
  const h = makeHarness({ policy: PATCHED, saveCounter: 48, missions: [0, 1], menuByte: 1 });
  const sentinels = h.sentinelPopups.map((p) => ({ ...p }));
  const before = new Map(h.data);
  await attemptLockedMode0(h);
  assertLive(h, { counters: [MENU_COUNT, 48, OK_COUNT], missions: [0, 1], popups: sentinels });
  assert.deepEqual(h.data, before, 'locked attempt left storage untouched');

  h.session.game.menuByte4 = 0;
  const unlocked = await attemptSave(h, { slot: 0, mode: 0 });
  assert.equal(unlocked.cb.ok, true, 'save works once the lock clears');
  assert.equal(unlocked.cb.counter, 49, 'the locked attempt contributed no count');
  assertPersisted(h, { saveCounter: 49, missions: [0, 1] });

  // The op36 lock refuses only mode 0 (QuickSave::Init @0xc60c4): a manual
  // mode-1 save under the lock writes and counts normally.
  h.session.game.menuByte4 = 1;
  const manual = await attemptSave(h, { slot: 1, mode: 1 });
  assert.equal(manual.cb.ok, true, 'mode 1 is not refused by the lock');
  assert.equal(manual.cb.counter, 50, 'mode 1 under the lock still counts its completed write');
  assert.equal(manual.cb.mission8, 1);
  assertPersisted(h, { saveCounter: 50, missions: [0, 1, 8] });
});

test('modes 2, 5 and 6 never move the SAVE counter, on failure or success', async () => {
  const h = makeHarness({ policy: PATCHED, saveCounter: 48, missions: [0, 1] });
  const sentinels = h.sentinelPopups.map((p) => ({ ...p }));
  const ds = h.host.canvas.dataset;
  const assertUncounted = (label) => {
    assert.equal(h.session.game.counterBytes4[SAVE_INDEX], 48, `${label}: SAVE counter unmoved`);
    assertLive(h, { counters: [MENU_COUNT, 48, OK_COUNT], missions: [0, 1], popups: sentinels });
    assertPersisted(h, { saveCounter: 48, missions: [0, 1] });
  };

  // Mode 2 (Common + K): a late K failure keeps storage whole; success
  // rewrites the profile at the same counter.
  h.session.quickSave4 = { mode: 2, endingId: 0 };
  let before = new Map(h.data);
  h.failKeys.add(rop4KGameKey(0));
  assert.equal(h.host.quickSavePerform(2), false, 'mode 2 late failure reports false');
  assert.match(ds.rop4EndingStore ?? '', /^0:refused/, 'mode 2 failure feedback unchanged');
  assert.match(ds.rop4SaveError ?? '', /quota/, 'mode 2 error publish unchanged');
  assert.deepEqual(h.data, before, 'mode 2 failure keeps prior records');
  assertUncounted('mode 2 failure');

  h.failKeys.clear();
  assert.equal(h.host.quickSavePerform(2), true, 'mode 2 retry succeeds');
  assert.match(ds.rop4EndingStore ?? '', /^0:stored:/, 'mode 2 success feedback unchanged');
  assert.equal(ds.rop4SaveError, undefined, 'mode 2 success clears the error');
  assertUncounted('mode 2 success');
  assert.notEqual(h.data.get(rop4KGameKey(0)), 'prior-k0', 'mode 2 success writes the K record');

  // Mode 5 (chapter checkpoint): writes only the slot-event record.
  before = new Map(h.data);
  h.failKeys.add(rop4SlotEventKey(0));
  assert.equal(h.host.quickSavePerform(5), false, 'mode 5 failure reports false');
  assert.match(ds.rop4SaveError ?? '', /quota/);
  assert.deepEqual(h.data, before, 'mode 5 failure keeps prior records');
  assertUncounted('mode 5 failure');

  h.failKeys.clear();
  const profileBeforeMode5 = h.data.get(rop4ProfileKey());
  assert.equal(h.host.quickSavePerform(5), true, 'mode 5 retry succeeds');
  assert.equal(h.data.get(rop4ProfileKey()), profileBeforeMode5, 'mode 5 does not rewrite the profile');
  assert.equal(JSON.parse(h.data.get(rop4SlotEventKey(0))).format, 'roomofprey4-slotevent-v1', 'mode 5 writes the slot-event record');
  assertUncounted('mode 5 success');

  // Mode 6 (chapter load): reads on exit, writes nothing.
  before = new Map(h.data);
  assert.equal(h.host.quickSavePerform(6), true, 'mode 6 reports true');
  assert.deepEqual(h.data, before, 'mode 6 writes nothing');
  assertUncounted('mode 6');
});
