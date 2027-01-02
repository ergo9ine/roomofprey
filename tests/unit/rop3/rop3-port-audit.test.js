import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { ROP3_PACK } from '../../../src/game/registry.js';
import { createRoP3PatchPolicy } from '../../../src/packs/rop3/domain/patches/policy.js';
import { RoP3GameSession } from '../../../src/packs/rop3/application/vm.js';
import { loadRoP3Scenario } from '../../../src/packs/rop3/domain/scenario.js';
import { validateRoP3BootContent } from '../../../src/packs/rop3/domain/data/catalogs.js';

import { createRoP3Boot } from '../../../src/packs/rop3/adapters/boot.js';
import { createRoP3GameOverAdapter, createRoP3NetAdapter, createRoP3RunDriver } from '../../../src/packs/rop3/presentation/ui/index.js';
import { createRoP3SavesAdapter } from '../../../src/packs/rop3/presentation/ui/saves.js';
import { createRoP3RankingStore, ROP3_RANKING_STORAGE_KEY } from '../../../src/packs/rop3/presentation/ui/offline-service.js';
import {
  RUN_SAVE_BYTES, decodeRunSave, defaultProfileSave, decodeProfileSave,
} from '../../../src/packs/rop3/domain/saves.js';

const content = JSON.parse(readFileSync(new URL('../../../public/assets3/content.json', import.meta.url), 'utf8'));
const maps = [...loadRoP3Scenario(JSON.parse(readFileSync(new URL('../../../public/assets3/maps.json', import.meta.url), 'utf8'))).byScene.values()]
  .map((m) => ({ ...m, id: m.sceneId }));
const sections = content.endings.map((r) => r.section);
function realSession(policy) {
  return new RoP3GameSession({
    maps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0, endSections: sections, policy,
  });
}

function patchCase(mode = 'patched', overrides = null) {
  const events = [];
  const policy = createRoP3PatchPolicy(mode, overrides, (e) => events.push(e.id));
  return { policy, events };
}

test('ROP3-B33 checks both real panel predicates at the inclusive five-minute boundary', () => {
  const chunk = maps.find((m) => m.id === 82).conditions.chunks[7];
  const code = Buffer.from(chunk.hex, 'hex');
  const offsets = [];
  for (let pos = 0; pos < code.length; pos += 1) {
    if (code[pos] === 0xf4) offsets.push(pos);
  }
  assert.deepEqual(offsets, [29, 48]);
  for (const active of [true, false]) {
    const { policy, events } = patchCase(active ? 'patched' : 'strict-original');
    const s = realSession(policy);
    s.mapId = 82;
    s.game.rTimerOn = true;
    s.game.rTimer.limitMs = 600000;
    for (const offset of offsets) {
      const operands = code.subarray(offset + 1, offset + 3);
      assert.deepEqual([...operands], [44, 1]);
      const node = { code: 10, operands, offset };
      for (const remaining of [300001, 300000, 299999, 46236, 44000, 43999]) {
        s.game.rTimer.elapsedMs = 600000 - remaining;
        assert.equal(s.evaluateCondition(node, 7), remaining >= (active ? 300000 : 44000));
      }
      s.game.rTimer.elapsedMs = 500000;
      assert.equal(s.evaluateCondition(node, 6), true);
      s.mapId = 81;
      assert.equal(s.evaluateCondition(node, 7), true);
      s.mapId = 82;
      assert.equal(s.evaluateCondition({ ...node, operands: [44, 0] }, 7), false);
      assert.equal(s.evaluateCondition({ ...node, operands: [43, 1] }, 7), true);
    }
    assert.deepEqual(events, active ? Array(12).fill('ROP3-B33') : []);
  }
});

test('ROP3-B34 op98 awards mission 11 once for each qualifying character, with the native cascade', () => {
  for (const active of [true, false]) {
    for (let actor = 0; actor < 5; actor += 1) {
      const { policy, events } = patchCase(active ? 'patched' : 'strict-original');
      const s = realSession(policy);
      s.game.swMissionBytes = [0xff, 0xf7, 0x07];
      s._executeSwitch(98, [actor, 4], {});
      assert.equal(s.game.swMissionBytes[1] & 8, 0);
      assert.deepEqual(events, []);
      s._executeSwitch(98, [actor, 1], {});
      assert.equal(s.game.charHp[actor], 5);
      const awarded = active || actor === 0;
      assert.deepEqual(s.game.swMissionBytes, awarded ? [255, 255, 15] : [255, 247, 7]);
      assert.deepEqual(events, active && actor !== 0 ? ['ROP3-B34'] : []);
      s._executeSwitch(98, [actor, 1], {});
      assert.deepEqual(s.game.missionPushLog ?? [], awarded ? [11, 19] : []);
    }
  }
});

test('ROP3-B35 corrects only scene 21 heading 10 while preserving its source and ending 7', () => {
  for (const active of [true, false]) {
    const { policy, events } = patchCase(active ? 'patched' : 'strict-original');
    const s = realSession(policy);
    s.mapId = 21;
    const original = '{배드엔딩5& [철의 세례]';
    assert.equal(s.mapStringSafe(10), original);
    s._executeText(55, [0, 10, 1], {});
    assert.equal(s.dialogue.rawText, active ? '{배드엔딩& [철의 세례]' : original);
    assert.equal(s.mapStringSafe(10), original);
    assert.equal(s.unlockEnding(7), true);
    assert.deepEqual(s.profile.endings, [128, 0, 0, 0]);
    assert.deepEqual(events, active ? ['ROP3-B35'] : []);
  }
});

test('B33–B35 can each be disabled in patched mode', () => {
  const { policy, events } = patchCase('patched', { 'ROP3-B33': false, 'ROP3-B34': false, 'ROP3-B35': false });
  const s = realSession(policy);
  s.mapId = 82;
  Object.assign(s.game.rTimer, { limitMs: 600000, elapsedMs: 555642 });
  s.game.rTimerOn = true;
  assert.equal(s.evaluateCondition({ code: 10, operands: [44, 1], offset: 29 }, 7), true);
  s._executeSwitch(98, [4, 6], {});
  assert.equal(s.game.swMissionBytes[1] & 8, 0);
  s.mapId = 21;
  s._executeText(55, [0, 10, 1], {});
  assert.equal(s.dialogue.rawText, '{배드엔딩5& [철의 세례]');
  assert.deepEqual(events, []);
});

test('boot rejects unreachable or truncated content before the game session can be created', async () => {
  assert.equal(validateRoP3BootContent(content), content);
  assert.equal(content.recipes[54].result0, 172);
  const failures = [
    undefined, null, {}, { ...content, items: [] }, { ...content, disassembly: null },
    { ...content, format: 'foreign' }, { ...content, missions: [] },
    { ...content, roomTitles: content.roomTitles.slice(1) },
    { ...content, items: content.items.map((r) => r.id === 111 ? { ...r, mix: [76, -1, -1, -1] } : r) },
    { ...content, items: content.items.map((r) => r.id === 173 ? { ...r, disAsm: 16 } : r) },
    { ...content, disassembly: content.disassembly.map((r) => r.id === 15 ? { ...r, outputs: [] } : r) },
    { ...content, recipes: content.recipes.filter((r) => r.id !== 54) },
    { ...content, recipes: content.recipes.map((r) => r.id === 54 ? { ...r, result0: null } : r) },
    { ...content, recipes: content.recipes.map((r) => r.id === 54 ? { ...r, result0: 174 } : r) },
    { ...content, endings: content.endings.map((r) => r.id === 26 ? { ...r, section: -1 } : r) },
    { ...content, endings: content.endings.map((r) => r.id === 26 ? { ...r, title: '' } : r) },
    { ...content, textBanks: { ...content.textBanks, 't/T_SYS': null } },
    { ...content, textBanks: { ...content.textBanks, 't/T_CASH': null } },
    { ...content, textBanks: { ...content.textBanks, 't/T_NET': { entries: [] } } },
    { ...content, textBanks: { ...content.textBanks, 't/T_SURVEY': null } },
  ];
  for (const doc of failures) {
    await assert.rejects(createRoP3Boot({
      fetchJson: async (name) => {
        if (name !== 'content.json') return {};
        if (doc === undefined) throw new Error('offline');
        return doc;
      },
    }), /필수 자료.*content\.json/);
  }
});

const RUN = 'roomofprey3.save.run';
const PROFILE = ROP3_PACK.storage.profileKey;
const CASH = 'roomofprey3.save.c_d';
const PENDING = 'roomofprey3.save.pending';

function faultStorage() {
  const data = new Map();
  const fault = { read: null, write: null, remove: null };
  const writes = [];
  const storage = {
    getItem(key) {
      if (fault.read === key) throw new Error('read denied');
      return data.get(key) ?? null;
    },
    setItem(key, value) {
      if (fault.write === key) throw new Error('write denied');
      writes.push(key);
      data.set(key, String(value));
    },
    removeItem(key) {
      if (fault.remove === key) throw new Error('remove denied');
      data.delete(key);
    },
  };
  return { data, storage, fault, writes, json: (k) => JSON.parse(data.get(k)) };
}

const reward = {
  cash: [0, 0, 2, 2, 2], collItem: [0, 1, 0, 0], itemSlots: [7, 9, 167],
};

function device() {
  const store = faultStorage();
  const marks = {};
  const profile = defaultProfileSave();
  const game = decodeRunSave(new Uint8Array(RUN_SAVE_BYTES));
  const session = {
    saveGameState: () => ({ profile, game, item: { itemSlots: [7, 9] } }),
    saveProfileState: () => ({ options: [4, 1, 1, 4, 0, 1, 0], endings: [...profile.endSwitchBytes] }),
    incSaveCnt() { profile.saveCnt += 1; },
  };
  const reopen = () => createRoP3SavesAdapter({
    storage: store.storage, session, endSections: sections, publish: (key, value) => { marks[key] = value; },
  });
  const saves = reopen();
  return { ...store, marks, session, profile, saves, reopen };
}

function seedDevice() {
  const d = device();
  assert.ok(d.saves.saveRun());
  assert.ok(d.saves.saveProfile());
  assert.ok(d.saves.saveCashData({ svAnswers: Array(10).fill(3) }));
  return d;
}

test('closing the op95 popup early preserves ending 29 when 28 is later collected', () => {
  const d = seedDevice();
  d.profile.endSwitchBytes = [15, 0, 0, 0];
  d.profile.missionSwitchBytes = [16, 0, 0];
  assert.ok(d.saves.flushCollectionSave());
  const before = d.json(RUN);
  d.profile.endSwitchBytes[3] = 32;
  assert.ok(d.saves.saveProfile());
  assert.deepEqual(d.json(RUN), before);
  const opened = d.reopen();
  const first = opened.peekStoredRun();
  assert.deepEqual(first.profile.endSwitchBytes, [15, 0, 0, 32]);
  assert.equal(d.json(RUN).dg_u, before.dg_u);
  assert.equal(d.json(RUN).it_e, before.it_e);
  assert.deepEqual(d.json(PROFILE).options, [4, 1, 1, 4, 0, 1, 0]);
  const count = d.writes.length;
  opened.peekStoredRun();
  assert.equal(d.writes.length, count, 'repeated opens are read-only after reconciliation');
  d.profile.endSwitchBytes = [...first.profile.endSwitchBytes];
  d.profile.endSwitchBytes[3] |= 16;
  assert.ok(opened.flushCollectionSave());
  assert.deepEqual(d.reopen().peekStoredRun().profile.endSwitchBytes, [15, 0, 0, 48]);
  assert.deepEqual(d.json(PROFILE).endings, [15, 0, 0, 48]);
});

test('a gallery-only restore never fabricates a playable checkpoint or imports reserved bits', () => {
  const d = device();
  assert.ok(d.saves.saveProfile({ options: [1], endings: [0, 0, 0, 0xe0] }));
  assert.deepEqual(d.json(PROFILE).endings, [0, 0, 0, 32]);
  d.data.set(PROFILE, JSON.stringify({ ...d.json(PROFILE), endings: [0, 0, 0, 0xe0] }));
  const peek = d.reopen().peekStoredRun();
  assert.deepEqual(peek.profile.endSwitchBytes, [0, 0, 0, 32]);
  assert.equal(peek.hasKg, true);
  assert.equal(peek.hasDg, false);
  assert.equal(d.saves.hasRunSave(), false);
  assert.equal(d.json(RUN).it_e, undefined);
  assert.equal(d.json(RUN).dg_u, undefined);
  assert.ok(d.saves.saveCashPurchase(reward));
  const items = d.json(RUN).it_e;
  d.profile.endSwitchBytes[3] = 32;
  assert.ok(d.saves.flushCollectionSave());
  assert.equal(d.json(RUN).it_e, items);
  assert.equal(d.saves.hasRunSave(), false);
});

test('restore repairs only proven section rewards, mission 19 cascade and completion rate', () => {
  for (const [ending, mission] of [[0, 4], [24, 5], [25, 4], [26, 14], [27, null], [29, null]]) {
    const d = device();
    d.profile.endSwitchBytes[ending >> 3] |= 1 << (ending & 7);
    d.profile.rankTimeMs = 9831;
    d.profile.playTimeMs = 5612;
    d.profile.padC9 = 0x5a;
    assert.ok(d.saves.saveRun());
    assert.ok(d.saves.saveProfile());
    const original = Buffer.from(d.json(RUN).kg_h, 'hex');
    const kg = d.reopen().peekStoredRun().profile;
    const expected = [0, 0, 0];
    if (mission !== null) expected[mission >> 3] |= 1 << (mission & 7);
    assert.deepEqual(kg.missionSwitchBytes, expected);
    assert.equal(kg.clearCnt, ending === 26 ? 1 : 0);
    assert.equal(kg.rankTimeMs, 9831);
    const updated = Buffer.from(d.json(RUN).kg_h, 'hex');
    assert.deepEqual(updated.subarray(21), original.subarray(21), 'no re-encoding of unrelated lanes');
    assert.deepEqual(decodeProfileSave(updated).missionSwitchBytes, expected);
  }
  const d = device();
  d.profile.endSwitchBytes[3] = 4;
  d.profile.missionSwitchBytes = [255, 191, 7];
  assert.ok(d.saves.saveRun());
  const kg = d.reopen().peekStoredRun().profile;
  assert.deepEqual(kg.missionSwitchBytes, [255, 255, 15]);
  assert.equal(kg.compPercent, Math.floor(21 * 100 / 360));
  assert.deepEqual(d.json(PROFILE).endings, [0, 0, 0, 4]);
});

test('a failed read or invalid record cannot turn a partial collection or purchase save into a fresh run', () => {
  for (const key of [RUN, CASH, PENDING]) {
    for (const value of [null, '{', 'null', '[]', '{"format":"unknown"}']) {
      const d = seedDevice();
      if (value === null) d.fault.read = key;
      else d.data.set(key, value);
      const snapshot = new Map(d.data);
      if (key !== CASH) assert.equal(d.saves.flushCollectionSave(), false);
      if (key !== RUN) assert.equal(d.saves.saveCashData({ cash: reward.cash }), false);
      assert.equal(d.saves.saveCollectionReward(reward), false);
      assert.equal(d.saves.saveCashPurchase(reward), false);
      assert.deepEqual(d.data, snapshot);
    }
  }
  for (const field of ['kg_h', 'it_e', 'dg_u']) {
    const d = seedDevice();
    const malformed = d.json(RUN);
    malformed[field] = 'zz' + malformed[field].slice(2);
    d.data.set(RUN, JSON.stringify(malformed));
    assert.equal(d.saves.hasRunSave(), false);
    assert.equal(d.saves.saveCashPurchase(reward), false);
    assert.deepEqual(d.json(RUN), malformed);
  }
});

test('queued ending effects cannot erase an unreadable or temporarily missing gallery entry', () => {
  const d = seedDevice();
  d.profile.endSwitchBytes[3] = 32;
  assert.ok(d.saves.saveProfile());
  const before = new Map(d.data);
  d.profile.endSwitchBytes[3] = 16;
  d.fault.read = PROFILE;
  assert.equal(d.saves.saveProfile(), false);
  assert.equal(d.saves.flushCollectionSave(), false);
  assert.throws(() => d.saves.freshRunBag({ requireReadable: true }), /unreadable gallery/);
  assert.deepEqual(d.data, before);
  d.fault.read = null;
  assert.equal(d.saves.saveProfile({ endings: [1] }), false);
  assert.ok(d.saves.saveProfile());
  assert.deepEqual(d.json(PROFILE).endings, [0, 0, 0, 48]);
  assert.ok(d.saves.flushCollectionSave());
  assert.deepEqual(d.json(PROFILE).endings, [0, 0, 0, 48]);
  assert.deepEqual(d.reopen().peekStoredRun().profile.endSwitchBytes, [0, 0, 0, 48]);
});

test('paired writes roll back cash, gallery and reset on either rejected key, preserving prior success markers', () => {
  for (const [method, aux, args] of [
    ['flushCollectionSave', PROFILE], ['writeFreshRun', PROFILE, { withKg: true }],
    ['saveCollectionReward', CASH, reward], ['saveCashPurchase', CASH, reward],
  ]) {
    for (const key of [RUN, aux, PENDING]) {
      const d = seedDevice();
      d.profile.endSwitchBytes[3] = 16;
      assert.ok(d.saves.flushCollectionSave());
      const snapshot = new Map(d.data);
      d.profile.endSwitchBytes[3] = 0;
      d.fault.write = key;
      assert.equal(d.saves[method](args), false);
      assert.deepEqual(d.data, snapshot, method + ' ' + key);
      assert.equal(d.marks.rop3SaveProfile, '0,0,0,16');
      assert.equal(d.marks.rop3SaveHasRun, '1');
      assert.equal(d.marks.rop3SaveCollReward, undefined);
      assert.equal(d.marks.rop3SavePurchase, undefined);
      assert.deepEqual(d.reopen().peekStoredRun().profile.endSwitchBytes, [0, 0, 0, 16]);
    }
  }
  const d = seedDevice();
  d.fault.write = RUN;
  assert.equal(d.saves.saveRun(), false);
  assert.equal(d.marks.rop3SaveHasRun, '1');
  d.fault.write = PROFILE;
  d.profile.endSwitchBytes[3] = 32;
  assert.equal(d.saves.saveProfile(), false);
  assert.equal(d.marks.rop3SaveProfile, '0,0,0,0');
});

test('a committed reset stays empty and interrupted resets recover exactly the previous gallery', () => {
  const d = seedDevice();
  d.profile.endSwitchBytes[3] = 32;
  assert.ok(d.saves.flushCollectionSave());
  const before = new Map(d.data);
  d.profile.endSwitchBytes[3] = 0;
  d.fault.remove = PENDING; // Simulate a close immediately after committing both keys.
  assert.ok(d.saves.writeFreshRun({ withKg: true }));
  const committed = new Map(d.data);
  assert.ok(committed.has(PENDING));
  assert.equal(d.reopen().hasRunSave(), true);
  assert.deepEqual(d.reopen().loadRun({ handoff: false }).profile.endSwitchBytes, [0, 0, 0, 0]);
  assert.equal(d.reopen().saveCashPurchase(reward), false, 'must retire journal before another write');
  assert.deepEqual(d.data, committed);
  d.fault.remove = null;
  assert.deepEqual(d.reopen().peekStoredRun().profile.endSwitchBytes, [0, 0, 0, 0]);
  assert.equal(d.data.has(PENDING), false);
  assert.deepEqual(d.json(PROFILE).endings, [0, 0, 0, 0]);
  // Restore the same transaction at the point just before the run write.
  d.data.set(PENDING, committed.get(PENDING));
  d.data.set(RUN, before.get(RUN));
  assert.deepEqual(d.reopen().peekStoredRun().profile.endSwitchBytes, [0, 0, 0, 32]);
  assert.deepEqual(d.data, before);
});

test('reward recovery retries a blocked rollback without leaking a bag grant or losing survey data', () => {
  const d = device();
  assert.ok(d.saves.saveRun());
  const original = d.data.get(RUN);
  d.fault.write = RUN;
  d.fault.remove = CASH;
  assert.equal(d.saves.saveCollectionReward(reward), false);
  assert.ok(d.data.has(PENDING));
  assert.equal(d.saves.peekStoredRun().readFailed, true);
  d.fault.write = null;
  d.fault.remove = null;
  const opened = d.reopen();
  assert.deepEqual(opened.loadCashData().collItem, [0, 0, 0, 0]);
  assert.equal(d.data.has(CASH), false);
  assert.equal(d.data.get(RUN), original);
  assert.equal(d.data.has(PENDING), false);
  assert.ok(opened.saveCashData({ svAnswers: Array(10).fill(3) }));
  assert.ok(opened.saveCollectionReward(reward));
  assert.deepEqual(opened.loadCashData().svAnswers, Array(10).fill(3));
  assert.deepEqual(opened.peekStoredRun().item.itemSlots, [7, 9, 167]);
});

test('Continue after a read denial or invalid save never enters the destructive no-save fallback', async () => {
  for (const method of ['blocked', 'corrupt']) {
    const d = seedDevice();
    if (method === 'blocked') d.fault.read = RUN;
    else d.data.set(RUN, '{');
    const before = new Map(d.data);
    const notices = [];
    const driver = createRoP3RunDriver({ session: d.session, saves: d.saves,
      onSaveError: (message) => notices.push(message),
      resetRun: () => assert.fail('unexpected reset'), newGame: () => assert.fail('unexpected opening') });
    await assert.rejects(driver.start('continue'), /읽을 수 없습니다/);
    assert.deepEqual(notices, ['저장된 게임을 읽을 수 없습니다.']);
    assert.deepEqual(d.data, before);
  }
});

test('a rejected restart or reset offers recovery without opening the completion card', () => {
  for (const mode of ['restart', 'gameinit', 'new']) {
    const d = seedDevice();
    d.profile.endSwitchBytes[3] = 32;
    assert.ok(d.saves.flushCollectionSave());
    const before = new Map(d.data);
    d.fault.write = RUN;
    const notices = [];
    const driver = createRoP3RunDriver({
      session: d.session, saves: d.saves,
      resetRun: () => { d.profile.endSwitchBytes.fill(0); },
      dgReinit: () => {}, newGame: () => assert.fail('unexpected opening'),
      onSaveError: (message) => notices.push(message),
    });
    assert.throws(() => driver.prepare(mode), /저장하지 못했습니다/);
    assert.equal(driver.prepared(), null);
    assert.equal(driver.busy(), false);
    assert.equal(notices.length, 1);
    assert.deepEqual(d.data, before);
  }
});

function rank(percent) {
  return { rankNum: 1, playTime: 70, percent, clearCnt: 1, timer: 150, phone: '' };
}

test('one malformed ranking board cannot erase the other boards', () => {
  const d = faultStorage();
  const bad = { '0': [rank(26)], '1': ['broken'], '2': [rank(12)] };
  d.data.set(ROP3_RANKING_STORAGE_KEY, JSON.stringify(bad));
  const store = createRoP3RankingStore(d.storage);
  assert.deepEqual(store.read(0), [rank(26)]);
  assert.throws(() => store.read(1), TypeError);
  store.record(0, rank(55));
  assert.deepEqual(d.json(ROP3_RANKING_STORAGE_KEY), { ...bad, '0': [rank(55)] });
  store.record(1, rank(67));
  assert.deepEqual(store.read(1), [rank(67)]);
  assert.deepEqual(store.read(2), [rank(12)]);
});

test('ranking reads show pending scores without overwriting unreadable or stale storage', () => {
  const d = faultStorage();
  const store = createRoP3RankingStore(d.storage);
  const key = ROP3_RANKING_STORAGE_KEY;
  store.record(0, rank(5));
  store.record(1, rank(10));
  const original = d.data.get(key);
  d.fault.write = key;
  store.record(0, rank(25));
  assert.deepEqual(store.read(0), [rank(25)]);
  assert.deepEqual(store.read(1), [rank(10)]);
  assert.equal(d.data.get(key), original);
  d.fault.write = null;
  d.fault.read = key;
  store.record(1, rank(50));
  assert.deepEqual(store.read(1), [rank(50)]);
  assert.equal(d.data.get(key), original);
  d.fault.read = null;
  d.data.set(key, '{');
  store.record(0, rank(75));
  assert.equal(d.data.get(key), '{');
  d.data.set(key, original);
  store.record(0, rank(90));
  assert.deepEqual(d.json(key), { '0': [rank(90)], '1': [rank(50)] });
});

function netDevice(policy) {
  const d = seedDevice();
  const adapter = createRoP3NetAdapter({
    policy, storage: d.storage, publish: (k, v) => { d.marks[k] = v; },
  }, { saves: d.saves });
  adapter.mount();
  const answer = (request) => new Promise((resolve) => {
    adapter.setOutcomeSink(resolve);
    request(adapter);
  });
  return { ...d, adapter, answer };
}

test('ROP3-D1 off uses native error states for rank, survey submission, purchase, SMS and date without writes', async () => {
  for (const p of [patchCase('strict-original'), patchCase('patched', { 'ROP3-D1': false })]) {
    const d = netDevice(p.policy);
    const before = new Map(d.data);
    const tests = [
      [(a) => a.requestRank(0, { percent: 26 }), 2],
      [(a) => a.requestRank(2, { connType: 8, surveySel: 2, selectAnswer0: 1, selectAnswer1: 3 }), 2],
      [(a) => a.requestPurchase(3), 2], [(a) => a.requestCommon(4), 23], [(a) => a.requestCommon(5), 2],
    ];
    for (const [request, target] of tests) {
      const res = await d.answer(request);
      assert.equal(res.kind, 'error');
      assert.equal(res.to, target);
      assert.deepEqual(res.calls.at(-1), ['Network_Close']);
    }
    assert.deepEqual(d.data, before);
    assert.deepEqual(p.events, []);
    assert.equal(d.marks.rop3NetPurchasePopups, undefined);
    assert.equal(d.marks.rop3NetRank, undefined);
  }
});

test('ROP3-D1 on records only played scores, grants keys and reports policy events per local request', async () => {
  const p = patchCase();
  const d = netDevice(p.policy);
  assert.equal((await d.answer((a) => a.requestRank(0, { percent: 26 }))).to, 3);
  assert.equal(d.json(ROP3_RANKING_STORAGE_KEY)[0][0].percent, 26);
  assert.equal((await d.answer((a) => a.requestPurchase(3))).to, 12);
  assert.deepEqual(d.saves.peekStoredRun().item.itemSlots, [7, 9, 166, 167]);
  assert.deepEqual(d.saves.loadCashData().collItem, [1, 1, 0, 0]);
  assert.equal((await d.answer((a) => a.requestCommon(4))).to, 22);
  assert.equal((await d.answer((a) => a.requestCommon(5))).to, 5);
  assert.deepEqual(p.events, new Array(4).fill('ROP3-D1'));
});

test('denied local purchases do not leave a false grant in RAM or a success popup', async () => {
  for (const [op, key] of [['write', CASH], ['write', RUN], ['read', CASH], ['read', RUN]]) {
    const d = netDevice(patchCase().policy);
    const before = new Map(d.data);
    d.fault[op] = key;
    const res = await d.answer((a) => a.requestPurchase(3));
    assert.equal(res.to, 2);
    assert.deepEqual(d.data, before);
    assert.deepEqual(d.adapter.globals.collItem, [0, 0, 0, 0]);
    assert.equal(d.marks.rop3NetPurchasePopups, undefined);
  }
});

test('the game-over collection popup reads the current LCD width on completion', () => {
  let width = 240;
  const adapter = createRoP3GameOverAdapter({
    content: () => content, lcdWidth: () => width,
    session: { gameoverId: () => 7, gameoverWait: () => ({ release: () => true }), gameoverCollectionSave: () => true },
  });
  adapter.mount({ endingId: 7 });
  // The patched fade (B30) takes two additional frames.
  for (let i = 0; i < 83; i += 1) adapter.tick(50);
  assert.equal(adapter.status().modalWidth, 80);
  width = 320;
  adapter.tick(50);
  adapter.tick(50);
  assert.equal(adapter.status().modalWidth, 320);
});
