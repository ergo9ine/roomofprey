import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ROP4_CHECKPOINT_KIND, ROP4_CHECKPOINT_VERSION,
  rop4SlotKey, rop4KGameKey, rop4ProfileKey, rop4SlotEventKey, rop4CostumeKey,
  rop4FirstSaveKey, rop4RunKey, saveRoP4Profile, saveRoP4Costume, writeRoP4SaveGroup,
} from '../../../src/packs/rop4/application/save.js';
import { createRop4StorageBridge } from '../../../src/packs/rop4/adapters/storage-bridge.js';

function storageHost({ failKey = null, seed = [], failRead = false } = {}) {
  const data = new Map(seed);
  const writes = [];
  const storage = {
    getItem(key) {
      if (failRead && key === failKey) throw new Error('read blocked');
      return data.get(key) ?? null;
    },
    setItem(key, v) {
      writes.push(key);
      if (!failRead && key === failKey) throw new Error('quota');
      data.set(key, String(v));
    },
    removeItem(key) { data.delete(key); },
  };
  const endings = new Array(11).fill(0);
  endings[0] = 64;
  const session = {
    game: {}, profile: { endings }, bumpCounter4() {},
    kgame4Record: () => ({ playTimeMs: 100, allClear192E: 0 }),
    exportRoP4Checkpoint: () => ({ kind: ROP4_CHECKPOINT_KIND, version: ROP4_CHECKPOINT_VERSION, endings, mapId: 12 }),
  };
  const host = {
    ports: { storage }, canvas: { dataset: {} }, gate: { isCurrent: () => true },
    rop4QuickSave: null, playSlot: 0, quickSaveDef: {}, pumpEnsure() {},
    optionsBytes: new Array(11).fill(0),
    rop4Boot: {
      session,
      saveProfile: (s) => saveRoP4Profile(s, { endings, options: [] }),
      saveCostume: (s) => saveRoP4Costume(s, new Array(36).fill(0)),
    },
    publishSurface(k, v) { this.canvas.dataset[k] = v; },
  };
  createRop4StorageBridge(host);
  return { host, data, writes, session, ds: host.canvas.dataset };
}

async function save(host, slot = 0, mode = 0) {
  let result;
  assert.equal(host.doSaveSlot(slot, { mode, onPerformed(ok) { result = ok; } }), true);
  await Promise.resolve();
  host.quickSavePaint(); // a room overlay can finish after Init but before the first Process
  assert.equal(host.canvas.dataset.rop4QuickSave, mode + ':open');
  host.quickSaveFrame();
  assert.match(host.canvas.dataset.rop4QuickSave, /:state2:/);
  host.quickSaveFrame();
  return result;
}

test('a room repaint during QuickSave init never publishes state 1 or runs the writer', async () => {
  const { host, data, ds } = storageHost();
  assert.equal(await save(host), true);
  assert.equal(JSON.parse(data.get(rop4SlotKey(0))).checkpoint.mapId, 12);
  assert.match(ds.rop4QuickSave, /:state3:.*:msg18$/);
  assert.equal(ds.rop4SaveError, undefined);
});

for (const key of [rop4FirstSaveKey(), rop4SlotKey(0), rop4KGameKey(0), rop4ProfileKey(), rop4CostumeKey()]) {
  test('a rejected ' + key + ' write preserves the last complete save and reports failure', async () => {
    const seed = [[rop4SlotKey(0), 'prior-slot'], [rop4KGameKey(0), 'prior-k'], [rop4RunKey(), 'legacy'], ['other', 'other']];
    const { host, data, ds } = storageHost({ failKey: key, seed });
    assert.equal(await save(host), false);
    assert.deepEqual(data, new Map(seed));
    assert.ok(ds.rop4SaveError);
    assert.equal(ds.rop4SaveStored, undefined);
    assert.equal(ds.rop4KGameStored, undefined);
    assert.equal(host.rop4QuickSave.machine.snapshot().wrote, false);
    assert.match(ds.rop4QuickSave, /:state3:.*:msg21$/);
  });
}

test('a refused slot-event copy leaves the target slot and the source event intact', async () => {
  const seed = [[rop4SlotEventKey(0), 'source'], [rop4SlotEventKey(1), 'target'], [rop4SlotKey(1), 'prior']];
  const { host, data } = storageHost({ failKey: rop4SlotEventKey(1), seed });
  assert.equal(await save(host, 1, 1), false);
  assert.deepEqual(data, new Map(seed));
});

test('a missing source event does not prevent a manual save', async () => {
  const { host, data } = storageHost();
  assert.equal(await save(host, 2, 1), true);
  assert.ok(data.has(rop4SlotKey(2)));
});

test('a failed read before replacing a profile must not overwrite the unknown record', async () => {
  const seed = [[rop4ProfileKey(), 'unreadable']];
  const { host, data } = storageHost({ failKey: rop4ProfileKey(), seed, failRead: true });
  assert.equal(await save(host), false);
  assert.deepEqual(data, new Map(seed));
});

test('ending storage cannot report success for only one of the Common and K records', () => {
  const seed = [[rop4ProfileKey(), 'prior']];
  const { host, data, ds, session } = storageHost({ failKey: rop4KGameKey(0), seed });
  session.quickSave4 = { mode: 2, endingId: 0 };
  assert.equal(host.quickSavePerform(2), false);
  assert.deepEqual(data, new Map(seed));
  assert.match(ds.rop4EndingStore, /^0:(error|refused)/);
  assert.ok(ds.rop4SaveError);
});

test('a standalone costume save rolls back when its profile fails, a game save needs only the costume', () => {
  const seed = [[rop4CostumeKey(), 'prior']];
  const { host, data, ds } = storageHost({ failKey: rop4ProfileKey(), seed });
  const boot = host.rop4Boot;
  host.rop4Boot = null;
  assert.equal(host.saveCostumeRecords(boot), false);
  assert.deepEqual(data, new Map(seed));
  assert.ok(ds.rop4SaveError);
  host.rop4Boot = boot;
  assert.equal(host.saveCostumeRecords(boot), true);
  assert.notEqual(data.get(rop4CostumeKey()), 'prior');
  assert.equal(ds.rop4SaveError, undefined);
});

test('a failed ending save can retry both records without a stale error', () => {
  const { host, data, ds, session } = storageHost();
  const store = host.ports.storage;
  const write = store.setItem;
  session.quickSave4 = { mode: 2, endingId: 0 };
  store.setItem = (k, v) => {
    if (k === rop4KGameKey(0)) throw new Error('quota');
    write(k, v);
  };
  assert.equal(host.quickSavePerform(2), false);
  assert.equal(data.size, 0);
  assert.ok(ds.rop4SaveError);
  store.setItem = write;
  assert.equal(host.quickSavePerform(2), true);
  assert.ok(data.has(rop4ProfileKey()) && data.has(rop4KGameKey(0)));
  assert.match(ds.rop4EndingStore, /^0:stored:/);
  assert.equal(ds.rop4SaveError, undefined);
});

test('recovery preserves an intervening write and restores unaffected keys', () => {
  const { host, data } = storageHost({ seed: [['a', 'old'], ['b', 'old']] });
  const store = host.ports.storage;
  const write = store.setItem;
  store.setItem = (k, v) => {
    if (k === 'c') {
      data.set('b', 'other tab');
      throw new Error('quota');
    }
    write(k, v);
  };
  assert.throws(() => writeRoP4SaveGroup(store, (s) => {
    for (const k of ['a', 'b', 'c']) s.setItem(k, 'new');
  }), /rollback failed for b/);
  assert.deepEqual(data, new Map([['a', 'old'], ['b', 'other tab']]));
});

test('a rejected event save is visible even when there is no other record to roll back', () => {
  const { host, ds, data, session } = storageHost({ failKey: rop4SlotEventKey(0) });
  session.exportRoP4SlotEvent = () => ({ kind: 'slot-event-rop4', version: 1 });
  assert.equal(host.quickSavePerform(5), false);
  assert.ok(ds.rop4SaveError);
  assert.equal(ds.rop4SlotEventStored, undefined);
  assert.equal(data.size, 0);
});
