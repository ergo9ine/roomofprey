import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { getSwitchEvent } from '../src/game/state.js';
import { useItemOn } from '../src/game/player-actions.js';

const json = name => JSON.parse(readFileSync(new URL(`../public/assets/${name}.json`, import.meta.url), 'utf8'));
const mapsJson = json('maps'), spritesJson = json('sprites'), manifest = json('manifest');
const imageDimensions = {};
for (const record of manifest.records) if (record.name?.startsWith('mt/_IMG_M_')) {
  const image = manifest.images.find(image => image.id === record.imageIds[0]);
  imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: image.width, h: image.height };
}
function settle(session) {
  for (let steps = 0; steps < 30000; steps += 1) {
    const snap = session.snapshot();
    assert.equal(snap.error, null);
    if (['gameover', 'minigame'].includes(snap.wait) || (snap.wait === null && snap.queue.length === 0)) return;
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (['animation', 'title'].includes(snap.wait)) { session.didRender(); session.tick(); }
    else if (snap.wait === 'select') assert.fail('unexpected gas-room choice');
    else session.tick();
  }
  assert.fail('gas-room script did not settle');
}
function gasRoom() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.loadMap(17); settle(session);
  for (const event of [5, 5, 2, 2]) { session.inspect(event); settle(session); }
  assert.deepEqual(session.game.timer, { minutes: 10, running: true });
  assert.equal(getSwitchEvent(session.game, 73), 1);
  assert.ok(session.game.itemSlots.includes(29));
  session.drainEffects();
  return session;
}

// GameFrame_drawTimer 0x3d620..64c dispatches room(-1,11), but flag1 branches
// at0x3d638 to GameOver_OnMsgOpen(0),0x3d6a8..b4, bypassing ending unlock/save.
// APK mf/_FILE_M_17 F25: ending0 bytes36,00 at payload offset1134 (zero based),
// then gameover0 bytes12,00 at1138. EventMgr_setParam1 0x38830 -> setSwitchEndOn0x3c020.
for (const inMini of [false, true]) {
  test(`ROP1-B64: honest map17 ${inMini ? 'mini0' : 'room'} timeout performs Time Over unlock`, () => {
    const session = gasRoom();
    if (inMini) {
      useItemOn(session, session.game.itemSlots.indexOf(29), 2);
      settle(session);
      assert.equal(session.wait, 'minigame');
      assert.deepEqual(session.pendingRequest, { type: 'minigame', id: 0 });
      assert.deepEqual(session.game.timer, { minutes: 10, running: true });
      session.drainEffects();
      session.resolveMinigame({ id: 0, outcome: 'timeout' });
    } else {
      session.fireTimerExpiry();
    }
    settle(session);
    assert.equal(session.wait, 'gameover');
    assert.deepEqual(session.pendingRequest, { type: 'gameover', id: 0 });
    assert.equal(getSwitchEvent(session.game, 110), 1);
    assert.deepEqual(session.game.timer, { minutes: 0, running: false });
    assert.deepEqual(session.profile.endings, [1, 0, 0]);
    assert.equal(session.drainEffects().filter(effect => effect.type === 'profileSave').length, 1);
  });
}

// GameFrame_drawTimer0x3d638 skips event11 in mini mode and branches to
// GameOver_OnMsgOpen0x3ded0. Original VFS mf/_FILE_M_17 event11 selects F25,
// whose bytes36,00 at payload1134 unlock ending0 before bytes12,00 at1138.
test('ROP1-B64 real gas-room mini timeout unlocks and saves ending0 exactly once before retry', () => {
  const session = gasRoom();
  useItemOn(session, session.game.itemSlots.indexOf(29), 2);
  settle(session);
  assert.equal(session.wait, 'minigame');
  assert.deepEqual(session.profile.endings, [0, 0, 0]);
  session.drainEffects();
  session.resolveMinigame({ id: 0, outcome: 'timeout' });
  settle(session);
  assert.deepEqual(session.profile.endings, [1, 0, 0], 'mini expiry must execute the room ending-unlock script');
  const effects = session.drainEffects();
  assert.equal(effects.filter(effect => effect.type === 'profileSave').length, 1);
  assert.equal(effects.filter(effect => effect.type === 'timerExpiry').length, 1);
  assert.equal(effects.filter(effect => effect.type === 'minigameResult').length, 1);
  assert.equal(getSwitchEvent(session.game, 104), 0, 'timeout never awards mini0 success');
  assert.equal(session.pendingRequest.id, 0);
  session.resolveGameOver();
  session.tick();
  assert.equal(session.mapId, 16);
  assert.deepEqual(session.profile.endings, [1, 0, 0], 'retry retains the earned profile unlock');
  assert.equal(session.drainEffects().filter(effect => effect.type === 'profileSave').length, 0);
});
