import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCollectServices } from '../../../src/packs/rop4/presentation/ui/collection-facade.js';
import { createRoP4PatchPolicy } from '../../../src/packs/rop4/domain/patches/policy.js';
import {
  emptyCommonLanes4, encodeCommon4, set2Bit4,
} from '../../../src/packs/rop4/domain/common-record.js';
import {
  rop4ProfileKey, saveRoP4Profile, loadRoP4Profile, saveRoP4CollectionRead,
} from '../../../src/packs/rop4/application/save.js';

const content = JSON.parse(readFileSync(new URL('../../../public/assets4/content.json', import.meta.url), 'utf8'));

function viewer(mode) {
  const files = new Map();
  const storage = {
    getItem: k => files.get(k) ?? null,
    setItem: (k, v) => files.set(k, v),
    removeItem: k => files.delete(k),
  };
  const service = createCollectServices({
    device: { lanes: emptyCommonLanes4() }, content, storage: () => storage,
  });
  service.attach({ cGVar: { f0a: 0 }, patchPolicy: createRoP4PatchPolicy(mode) });
  return { storage, game: service.game };
}

for (const [lane, id] of [['endings', 4], ['endings', 39], ['keyword', 199], ['profile', 89]]) {
  test('ROP4-B35: only the read marker changes for ' + lane + ' ' + id, () => {
    for (const mode of ['strict-original', 'patched']) {
      const { storage, game } = viewer(mode);
      const lanes = emptyCommonLanes4();
      set2Bit4(lanes[lane], id, 1);
      set2Bit4(lanes[lane], id - 1, 1);
      lanes.mission[1] = 92;
      const options = [9, 5, 2];
      assert.ok(saveRoP4Profile(storage, { options, endings: lanes.endings, common: encodeCommon4(lanes) }));
      assert.equal(game.persistCollectionRead(lane, id), mode === 'patched');
      if (mode === 'patched') set2Bit4(lanes[lane], id, 2);
      const after = loadRoP4Profile(storage);
      assert.deepEqual(after.common, encodeCommon4(lanes));
      assert.deepEqual(after.endings, lanes.endings);
      assert.deepEqual(after.options, options);
      assert.equal(game.persistCollectionRead(lane, id), false);
    }
  });
}

test('a detail never unlocks an entry, invents a Common record or overwrites a damaged one', () => {
  const { storage, game } = viewer('patched');
  assert.equal(game.persistCollectionRead('endings', 0), false);
  assert.equal(storage.getItem(rop4ProfileKey()), null);
  const endings = emptyCommonLanes4().endings;
  set2Bit4(endings, 0, 1);
  saveRoP4Profile(storage, { endings });
  assert.equal(game.persistCollectionRead('endings', 1), false);
  assert.equal(game.persistCollectionRead('keyword', 0), false);
  assert.equal(game.persistCollectionRead('endings', 0), true);
  assert.equal(loadRoP4Profile(storage).common, null);
  assert.equal(loadRoP4Profile(storage).endings[0], 128);
  storage.setItem(rop4ProfileKey(), 'broken');
  assert.equal(game.persistCollectionRead('endings', 0), false);
  assert.equal(storage.getItem(rop4ProfileKey()), 'broken');
});

test('invalid ids and refused writes do not replace other Common fields', () => {
  const { storage, game } = viewer('patched');
  const lanes = emptyCommonLanes4();
  set2Bit4(lanes.endings, 2, 1);
  saveRoP4Profile(storage, { endings: lanes.endings, common: encodeCommon4(lanes) });
  const before = storage.getItem(rop4ProfileKey());
  for (const [lane, id] of [['mission', 1], ['endings', 40], ['keyword', 200], ['profile', 90], ['keyword', -1]]) {
    assert.equal(saveRoP4CollectionRead(storage, lane, id), false);
  }
  storage.setItem = () => { throw new Error('quota'); };
  assert.equal(game.persistCollectionRead('endings', 2), false);
  assert.equal(storage.getItem(rop4ProfileKey()), before);
});
