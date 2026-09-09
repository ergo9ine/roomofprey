// S14-02 / S14-03: the minigame op20 handoff + loader frame (loadWhat 6).
//
// Native: EventMgr_tickEvent @0x3fa04 op-0x14 arm calls MiniGame_LoadMiniGame
// @0x67ce0 (@0x3fa74) and immediately EventMgr_initTemp @0x3bcbc (@0x3fa78) ->
// EventMgr_initTextBox @0x3a3b8 (@0x3bcc8), which stores 0 into MainFrame[0]
// (`mov r5,#0` @0x3a3d8; `bl MainFrame_Get` @0x3a408; `str r5,[r0]` @0x3a410).
// MiniGame_LoadMiniGame pauses only the chapter clock (GameFrame_TimerPause
// @0x67cf4) and installs LoadFrame; it never calls GameFrame_PlaytimePause
// @0x42f98, so _lPlayTime keeps running and folds the whole real now-start
// interval later. On the next timerCB @0x68c60 (the loader callback),
// MainFrame_Process @0x5bf9c counts ONE frame (0 -> 1 at @0x5bfa4-0x5bfb4) and
// calls LoadFrame_Process @0x5b6f8, whose case 6 (@0x5b760) runs
// MiniGame_LoadRes @0x68810 synchronously and tail-calls LoadFrame_Finalize
// @0x5b628 (key-5 arm @0x5b674 -> @0x5b6b8 MiniGame_SetElementFunc @0x67d40 ->
// MainFrame_ElementAt @0x5b980 slot 0x968 = nBASE_Render). That same timerCB's
// MainFrame_Render @0x5b80c therefore runs the first MiniGame_Render @0x68620
// with MainFrame[0] == 1, and EventMgr_drawDnArrow @0x39ec4 (via
// MiniGame_DrawPopUp @0x659f4) draws the intro down-arrow iff count % 10 <= 4
// (@0x39efc): counts 1..4 visible, 5..9 hidden, 10..14 visible.
//
// The tests drive the real RoP2GameSession over shipped maps.json to the real
// op20 handoff and then run the real mountRoP2Minigame / rop2GameSlice /
// paintRoP2MiniFrame of src/app.js (via tests/helpers/rop2-mini-host.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { loadRoP2Scenario } from '../src/game/rop2/scenario.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { createRealRoP2HostContext } from './helpers/rop2-mini-host.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const appSrc = readFileSync(resolve(ROOT, 'src/app.js'), 'utf8');
const mapsPath = ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']
  .map((rel) => resolve(ROOT, rel))
  .find((abs) => existsSync(abs));
const scenario = mapsPath
  ? loadRoP2Scenario(JSON.parse(readFileSync(mapsPath, 'utf8')))
  : null;
const vmMaps = scenario
  ? [...scenario.byScene.values()].map((s) => ({
    ...s,
    id: s.sceneId,
    conditions: s.conditions,
    functions: s.functions,
    strings: s.strings,
  }))
  : null;
const imgDim = new Map();
for (let i = 0; i < 47; i += 1) imgDim.set(i, { w: 300, h: 400 });

function driveSessionToOp20(sceneId, okEventId = null) {
  assert.ok(vmMaps, 'RoP2 maps.json must be present in the checkout');
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: imgDim,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  const drainUntilMinigameOrIdle = () => {
    let guard = 0;
    let beforeOp20 = -1;
    while (guard < 600 && session.busy && session.wait !== 'minigame') {
      guard += 1;
      if (session.wait === 'dialogue') {
        beforeOp20 = session.gameFrameCount;
        session.advanceDialogue();
      } else if (session.wait === 'select') {
        session.respondSelect(0);
      } else if (session.wait === 'popup') {
        session.dismissPopup();
      } else {
        beforeOp20 = session.gameFrameCount;
        session.tick();
      }
    }
    return beforeOp20;
  };
  session.loadMap(sceneId);
  let beforeOp20 = drainUntilMinigameOrIdle();
  if (okEventId !== null && session.wait !== 'minigame') {
    for (let i = 0; i < 3; i += 1) session.tick();
    session.dispatchEvent(ROP2_PACK.triggers.ok, okEventId);
    beforeOp20 = drainUntilMinigameOrIdle();
  }
  assert.equal(session.wait, 'minigame', `scene ${sceneId} reached the real op20 minigame wait`);
  const host = createRealRoP2HostContext({
    src: appSrc,
    session,
    artDelivery: 'deferred',
    initialPumpTs: 1000,
  });
  return { host, session, beforeOp20 };
}

// The production paint path (paintRoP2MiniFrame) publishes the audited draw
// plan on the canvas dataset; the intro popup entry carries the arrow gate
// EventMgr_drawDnArrow @0x39ec4 applies (@0x39efc: count % 10 <= 4).
function popupArrow(host) {
  const raw = host.canvas.dataset.rop2MiniPaint;
  assert.ok(raw, 'the production paint ran (paintRoP2MiniFrame)');
  const popup = (JSON.parse(raw).text ?? []).find((entry) => entry.kind === 'popup');
  assert.ok(popup, 'the intro popup card was planned');
  return popup.arrow;
}

test('S14-02: loader-wait slices charge the measured interval to playtime (PlaytimePause @0x42f98 folds now-start)', () => {
  const { host, session } = driveSessionToOp20(92);
  const before = session.game.playTimeMs ?? 0;
  host.mount();
  assert.equal(host.sandbox.rop2MiniMounting, true, 'the art fetch is in flight');
  // Admitted frames whose real wall intervals differ from the nominal 50 ms.
  for (const dt of [200, 700, 150]) host.sandbox.rop2GameSlice(dt);
  assert.equal(host.getMini(), null, 'art still pending: no minigame element yet');
  assert.equal((session.game.playTimeMs ?? 0) - before, 1050,
    'playtime runs through the loader wait for the full real interval, not 3 x 50 ms');
});

test('S14-03: real op20 handoff zeroes MainFrame[0] (initTemp @0x3fa78 -> initTextBox @0x3a410), loader counts 0->1 once, and first minigame frame reuses 1', async () => {
  // Scene 92 entry runs dialogue + focus/camera effects before op20(8,-1), so
  // session.gameFrameCount is non-zero (31) entering the op20 tick.
  const { host, session, beforeOp20 } = driveSessionToOp20(92);
  assert.ok(beforeOp20 > 0, `scene 92 accumulated non-zero MainFrame count (${beforeOp20}) before op20`);
  assert.equal(session.gameFrameCount, 0,
    'EventMgr_tickEvent @0x3fa78 -> EventMgr_initTemp @0x3bcbc -> EventMgr_initTextBox @0x3a410 zeroes MainFrame[0] on op20');

  // The handoff slice itself is the one counted loadWhat-6 loader frame (0 -> 1);
  // extra slices while art is still mounting do not step MainFrame[0] again.
  for (let i = 0; i < 5; i += 1) host.sandbox.rop2GameSlice(50);
  assert.equal(host.sandbox.rop2MiniMounting, true);
  assert.equal(session.gameFrameCount, 1,
    'five slices waiting for the same art request advance MainFrame[0] once (0 -> 1)');

  await host.deliverArt({ bg: null });
  await new Promise((done) => setImmediate(done)); // let the slice-started mount settle
  assert.ok(host.getMini(), 'art settled: the minigame element is installed');

  // timerCB @0x68c60 runs MainFrame_Process @0x5bf9c (0 -> 1) and MainFrame_Render
  // @0x5b80c in one callback; LoadFrame_Process case 6 @0x5b760 installs
  // MiniGame_Render @0x68620 into slot 0x968 (@0x5b980), so the first
  // MiniGame_Render reuses count 1 (loaderCounted) and subsequent callbacks
  // step 2, 3, ..., producing 1..4 visible, 5..9 hidden, 10..14 visible.
  for (let expected = 1; expected <= 14; expected += 1) {
    host.sandbox.rop2GameSlice(50);
    assert.equal(session.gameFrameCount, expected,
      `minigame frame ${expected}: MainFrame[0] === ${expected}`);
    host.paint();
    const wantArrow = (expected % 10) <= 4;
    assert.equal(popupArrow(host), wantArrow,
      `minigame frame ${expected} (count ${expected}): intro arrow visible=${wantArrow} (@0x39efc count%10<=4)`);
  }
});

test('S14-03: dialogue-to-op20 (scene 27) and fade-to-op20 (scene 89) launches both enter intro arrow phase 1..4 visible, 5..9 hidden, 10 visible', async () => {
  for (const [sceneId, okEventId, slot] of [[27, 2, 6], [89, 3, 9]]) {
    const { host, session, beforeOp20 } = driveSessionToOp20(sceneId, okEventId);
    assert.equal(session.pendingRequest?.slot, slot, `scene ${sceneId}: launched slot ${slot}`);
    assert.ok(beforeOp20 > 0, `scene ${sceneId}: non-zero MainFrame[0] (${beforeOp20}) before op20`);
    assert.equal(session.gameFrameCount, 0,
      `scene ${sceneId}: op20 handoff zeroed MainFrame[0] (@0x3fa78 -> @0x3a410)`);

    host.sandbox.rop2GameSlice(50); // loadWhat-6 loader callback: 0 -> 1
    assert.equal(session.gameFrameCount, 1, `scene ${sceneId}: loader slice count is 1`);
    await host.deliverArt({ bg: null });
    await new Promise((done) => setImmediate(done));

    const phases = [];
    for (let expected = 1; expected <= 10; expected += 1) {
      host.sandbox.rop2GameSlice(50);
      assert.equal(session.gameFrameCount, expected, `scene ${sceneId}: frame ${expected} count`);
      host.paint();
      phases.push(popupArrow(host));
    }
    assert.deepEqual(
      phases,
      [true, true, true, true, false, false, false, false, false, true],
      `scene ${sceneId}: intro arrow visible at counts 1..4, hidden at 5..9, visible at 10`,
    );
  }
});
