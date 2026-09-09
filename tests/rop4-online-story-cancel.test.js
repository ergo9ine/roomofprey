import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';

const scenario = JSON.parse(fs.readFileSync(new URL('../public/assets4/scenario.json', import.meta.url)));

function originalSite(sceneId, functionId) {
  const scene = scenario.scenes.find(x => x.id === sceneId);
  const session = new RoP4GameSession({
    maps: [{ ...scene, imageId: 0, doors: [] }], sprites: [],
    imageDimensions: new Map([[0, { w: 400, h: 240 }]]), gamePack: { id: 4 }, clearCount: 0,
  });
  session.hostEpisodeBuy4 = true;
  session.installCash4([0, 0, 1]);
  session.loadMap(sceneId);
  session.stopScript4('original purchase site fixture');
  session.funcQueue.push({ id: functionId, pc: 0, instructions: session.decodeFunction(scene, functionId) });
  // F0 in scene89 has the native black-screen fade and script popup ahead
  // of op22. Skipping clears those script-owned waits without answering op22.
  for (let n = 0; n < 300 && session.wait !== 'episodebuy'; n += 1) {
    session.skipping = true;
    session.tick();
    if (session.wait === 'popup') session.resolvePopup();
  }
  assert.equal(session.wait, 'episodebuy');
  return session;
}

test('original episode cancel functions arm native op39 title return for scenes48/89', () => {
  const native = fs.readFileSync(new URL('../.analysis/rop4/native/libroomofprey4.arm32', import.meta.url));
  assert.equal(native.readUInt32LE(0x8b6d8), 0xe3a03001, 'op39 mov1');
  assert.equal(native.readUInt32LE(0x8b6dc), 0xe5c430b8, 'op39 EventMgr+0xb8 title flag');
  assert.equal(native.readUInt32LE(0x89470), 0xe2508000, 'TickEvent r8 receives IsCameraMoving result');
  assert.equal(native.readUInt32LE(0x89474), 0x1affffda, 'nonzero moving result returns before title flag, leaving r8=0 on title branch');
  assert.equal(native.readUInt32LE(0x895e8), 0xe3a00001, 'TickEvent ChangeFrame operation1');
  assert.equal(native.readUInt32LE(0x895ec), 0xe1a01008, 'TickEvent native title frame index');
  for (const [scene, chunk, eventId, cancelHex] of [[48, 10, 6, '5b01000527'], [89, 0, 2, '27']]) {
    const session = originalSite(scene, chunk);
    const cond = session.mapsById.get(scene).conditions.chunks.find(x => x.id === eventId);
    const target = session.mapsById.get(scene).functions.chunks.find(x => x.id === parseInt(cond.hex, 16));
    assert.equal(target.hex, cancelHex, 'original cancel condition selects original title-exit bytes');
    session.resolveEpisodeBuy4(false);
    assert.equal(session.titleFlag4, 0, 'RunEpBuyEvent @0x88f1c only dispatches t2; the decline function raises the flag');
    for (let n = 0; n < 300 && session.pendingRequest?.type !== 'titleReturn'; n += 1) {
      session.skipping = true; session.tick();
    }
    assert.equal(session.titleFlag4, 1, 'strb 1,[EventMgr,#0xb8] @0x8b6dc');
    assert.deepEqual(session.pendingRequest, { type: 'titleReturn', mapId: scene, due: true },
      'TickEvent @0x89480 -> ChangeFrame(1, 0) @0x895e8 once the decline function ran out');
    assert.equal(session.effects.some(x => x.opcode === 39 && x.type === 'soundStop'), true);
    assert.equal(session.effects.filter(x => x.type === 'titleReturn').length, 1);
    assert.equal(session.dispatchEvent(255, eventId), false, 'the freed GameFrame takes no further event');
    session.resetTransient();
    assert.equal(session.titleFlag4, 0, 'a fresh EventMgr clears +0xb8 (@0x8c024)');
    assert.equal(session.pendingRequest, null, 'a fresh game clears a stale title return');
  }
});

test('episode success keeps its VM contract; an ordinary op39 arms the same title return (strb @0x8b6dc is unconditional)', () => {
  const session = originalSite(48, 10);
  session.resolveEpisodeBuy4(true);
  assert.equal(session.titleFlag4, 0);
  assert.equal(session.pendingRequest, null);
  assert.equal(session.rop4PendingGoto, 5);
  session.stopScript4('ordinary op39 fixture');
  session.rop4PendingGoto = null;
  const map = session.mapsById.get(48);
  session.funcQueue.push({ id: 2, pc: 0, instructions: session.decodeFunction(map, 2) });
  for (let n = 0; n < 300 && session.pendingRequest === null; n += 1) {
    session.skipping = true; session.tick();
  }
  assert.equal(session.titleFlag4, 1);
  assert.deepEqual(session.pendingRequest, { type: 'titleReturn', mapId: 48, due: true },
    'scene 48 F2 run without a decline still ends at ChangeFrame(1, 0): no episode state gates the native flag');
});
