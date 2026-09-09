import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APPROVED_CHOICE_LABEL_CORRECTIONS, GameSession } from '../src/game/vm.js';
import * as routes from './headless/routes.mjs';
import * as normalRoute from '../tools/rop-audit/rop1-normal-earned-id0-route.mjs';
import { WAIT_CHOICE_LABELS } from './headless/fresh-ending3-route.mjs';
import { WAIT_MOVE_LABELS as E4_WAIT_MOVE_LABELS } from './headless/fresh-ending4-route.mjs';
import { PRESS_CHOICE_LABELS as E9_PRESS_LABELS } from './headless/fresh-ending9-route.mjs';
// Approved ROP1-B333 (S10-01) checker pin: the headless route checkers and
// the normal second-cycle audit must map shipped choice labels to their
// declared served strings through APPROVED_CHOICE_LABEL_CORRECTIONS in
// src/game/vm.js (EventMgr_drawSelectBar 0x358d0 via EventMgr_getString
// 0x35280 serves shipped verbatim; pack 1 serves the standard spellings
// instead). Labels without a declared correction must still match verbatim.
// At the base the served helpers do not exist, so this test fails there.
test('choice label checkers map shipped labels to declared served strings', () => {
  assert.equal(typeof routes.servedChoiceLabels, 'function', 'routes.mjs exports servedChoiceLabels');
  assert.equal(typeof routes.servedChoiceLabel, 'function', 'routes.mjs exports servedChoiceLabel');
  assert.equal(typeof normalRoute.servedSecondCycleChoiceLabels, 'function', 'normal route exports servedSecondCycleChoiceLabels');
  assert.equal(APPROVED_CHOICE_LABEL_CORRECTIONS.length, 6, 'six declared corrections');
  const served = routes.servedChoiceLabels;
  const servedOne = routes.servedChoiceLabel;
  const secondCycleServed = normalRoute.servedSecondCycleChoiceLabels;
  // The five B333 sites + the B319 site, exactly as declared.
  assert.deepEqual(served(4, ['다음방으로 이동']), ['다음 방으로 이동'], 'M4 shipped -> served');
  assert.deepEqual(served(18, ['가만 두었다']), ['가만두었다'], 'M18 shipped -> served');
  assert.deepEqual(served(50, ['못생긴게 당연']), ['못생긴 게 당연'], 'M50 shipped -> served');
  assert.deepEqual(served(116, ['사건현장에 장치가 있었다']), ['사건 현장에 장치가 있었다'], 'M116 device shipped -> served');
  assert.deepEqual(served(116, ['제 3의 인물']), ['제3의 인물'], 'M116 person shipped -> served');
  assert.deepEqual(served(24, ['범인은 셋중에']), ['범인은 셋 중에'], 'M24 shipped -> served (B319)');
  assert.equal(servedOne(4, '다음방으로 이동'), '다음 방으로 이동', 'single label maps');
  // Labels without a declared correction stay verbatim (never loosened).
  assert.deepEqual(served(0, ['이건 꿈이다', '아니, 현실이다']), ['이건 꿈이다', '아니, 현실이다'], 'M0 verbatim');
  assert.deepEqual(served(4, ['확인까지 기다린다']), ['확인까지 기다린다'], 'M4 other verbatim');
  assert.deepEqual(served(18, ['눌러 보았다']), ['눌러 보았다'], 'M18 other verbatim');
  assert.deepEqual(served(24, ['범인은 외부인']), ['범인은 외부인'], 'M24 other verbatim');
  // Route constants stay shipped; the checker maps them to the live served labels.
  assert.deepEqual([...WAIT_CHOICE_LABELS], ['다음방으로 이동', '확인까지 기다린다'], 'ending3 constant stays shipped');
  assert.deepEqual(served(4, [...WAIT_CHOICE_LABELS]), ['다음 방으로 이동', '확인까지 기다린다'], 'ending3 served');
  assert.deepEqual(served(4, [...E4_WAIT_MOVE_LABELS]), ['다음 방으로 이동', '확인까지 기다린다'], 'ending4 served');
  assert.deepEqual(served(18, [...E9_PRESS_LABELS]), ['눌러 보았다', '가만두었다'], 'ending9 press served');
  // Normal second-cycle sites: the three corrected n values map, others verbatim.
  const sites = normalRoute.NORMAL_SECOND_CYCLE_CHOICE_SITES;
  const byN = new Map(sites.map((s) => [s.n, s]));
  assert.deepEqual(secondCycleServed(4, byN.get(38).labels), ['다음 방으로 이동', '확인까지 기다린다'], 'normal n38 served');
  assert.deepEqual(secondCycleServed(18, byN.get(114).labels), ['눌러 보았다', '가만두었다'], 'normal n114 served');
  assert.deepEqual(secondCycleServed(24, byN.get(157).labels), ['범인은 외부인', '범인은 셋 중에', '범인은 죽었다'], 'normal n157 served');
  assert.deepEqual(secondCycleServed(0, byN.get(4).labels), [...byN.get(4).labels], 'normal n4 verbatim');
});

test('checker served expectations match the live VM labels at the corrected sites', () => {
  // Production path: the real GameSession (src/game/vm.js) serves the
  // corrected spellings; the shipped route constants map to exactly those.
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const readAssetJson = (name) => JSON.parse(fs.readFileSync(path.join(root, 'public/assets', `${name}.json`), 'utf8'));
  const mapsJson = readAssetJson('maps');
  const spritesJson = readAssetJson('sprites');
  const manifest = readAssetJson('manifest');
  const imageById = new Map(manifest.images.map((img) => [img.id, img]));
  const imageDimensions = {};
  for (const map of mapsJson.maps) {
    const rec = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
    if (rec) {
      const f = imageById.get(rec.imageIds[0]);
      imageDimensions[map.imageId] = { w: f.width, h: f.height };
    }
  }
  function liveLabels(mapId, chunkId) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
    session.loadMap(mapId);
    const m = mapsJson.maps.find((x) => x.id === mapId);
    session.funcQueue = [{ id: chunkId, pc: 0, instructions: session.decodeFunction(m, chunkId) }];
    session.wait = null;
    session.dialogue = null;
    session.tick(50);
    for (let i = 0; i < 400; i++) {
      const s = session.snapshot();
      if (s.wait === 'select') return s.select.options.map((o) => o.labelText);
      if (s.wait === 'dialogue') session.advanceDialogue();
      else if (s.wait === 'popup') session.dismissPopup();
      else session.tick(500);
    }
    throw new Error(`no select at M${mapId} F${chunkId}`);
  }
  const served = routes.servedChoiceLabels;
  assert.deepEqual(liveLabels(4, 23), served(4, [...WAIT_CHOICE_LABELS]), 'M4 live equals checker served');
  assert.deepEqual(liveLabels(4, 23), ['다음 방으로 이동', '확인까지 기다린다'], 'M4 live is the served spelling');
  assert.deepEqual(liveLabels(18, 5), served(18, [...E9_PRESS_LABELS]), 'M18 live equals checker served');
  assert.deepEqual(liveLabels(18, 5), ['눌러 보았다', '가만두었다'], 'M18 live is the served spelling');
  assert.deepEqual(liveLabels(24, 6), served(24, [...normalRoute.NORMAL_SECOND_CYCLE_CHOICE_SITES.find((s) => s.n === 157).labels]), 'M24 live equals checker served');
  assert.deepEqual(liveLabels(24, 6), ['범인은 외부인', '범인은 셋 중에', '범인은 죽었다'], 'M24 live is the served spelling');
});
