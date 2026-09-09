/**
 * Test for S13-03: Dismissing a minigame paints the old room before the deferred loader runs.
 *
 * Native references:
 * - MiniGame_ExitMiniGame @0x7d538: arms LoadFrame kind 4 @0x7d5a0 and finalizes @0x7d5a8.
 *   Performs no drawing.
 * - MiniGame_Render @0x7dd98: context-null guard @0x7ddd0..0x7ddd8 after Process skips all
 *   drawing after Exit frees the context.
 * - LoadFrame_Render @0x6d77c: returns immediately for kind 4 (0x6d798) without drawing.
 * - The origin room is drawn for the first time by the post-loader frame (EventMgr_Render
 *   @0x4c294 or GameFrame_Render @0x5229c) after LoadFrame_Process @0x6d8cc has loaded it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import { createRoP3AudioAdapter } from '../src/ui/rop3/audio.js';
import { createRoP3Boot, classifyRoP3Effect } from '../src/game/rop3/boot.js';
import { loadRoP3Scenario } from '../src/game/rop3/scenario.js';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { SUC_SWITCH, FAIL_SWITCH } from '../src/game/rop3/minigames/contract.js';
import { getSwitchEventRop3 } from '../src/game/rop3/state3.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(here, '..');
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

const PRODUCTION = new Set([
  'sceneMusicByte', 'drainRoP3Audio', 'resolveRoP3Minigame', 'rop3GameSlice', 'rop3RenderRoomWithBand',
]);
const slices = new Map();
(function walk(node) {
  if (!node?.type) return;
  if (node.type === 'FunctionDeclaration' && PRODUCTION.has(node.id?.name)) {
    slices.set(node.id.name, APP_SRC.slice(...node.range));
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
})(parse(APP_SRC, { ecmaVersion: 'latest', sourceType: 'module', range: true }));

function runSlice(names, ctx) {
  const code = [...names].filter((n) => slices.has(n)).map((n) => slices.get(n)).join('\n');
  const exposed = [...names].filter((n) => slices.has(n));
  vm.runInContext(`${code}\nglobalThis.__slice = { ${exposed.join(', ')} };`,
    vm.createContext(ctx), { timeout: 10000 });
  return ctx;
}

const scenario = loadRoP3Scenario(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'maps.json'), 'utf8')));
const REAL_MAPS = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
const DIMS = new Map([...Array(256).keys()].map((id) => [id, { w: 275, h: 206 }]));

function realSession() {
  return new RoP3GameSession({
    maps: REAL_MAPS, sprites: [], imageDimensions: DIMS, gamePack: ROP3_PACK, clearCount: 0, endSections: null,
  });
}

test('S13-03: resolveRoP3Minigame does not paint the room during result acknowledgement (suppressed while wait=loader)', async () => {
  for (const success of [false, true]) {
    const s = realSession();
    s.enterMap(39);
    s.funcQueue.length = 0;
    s.wait = 'minigame';
    s.pendingRequest = { type: 'minigame', slot: 7 };

    let roomRenderCount = 0;
    let syncSceneCount = 0;
    let resetNavCount = 0;
    let dialogueRenderCount = 0;

    const adapter = createRoP3AudioAdapter({
      createPlayer: (src) => ({ src, loop: false, volume: 1, playing: false, preload: '', play() { return Promise.resolve(); }, pause() {}, load() {} }),
      publish: () => {},
    });
    adapter.mount();

    const ctx = {
      canvas: { dataset: {} },
      rop3Fx: { seen: 0, lastMap: 39 },
      rop3Mini: { slot: 7, state: { done: false, success } },
      rop3: {
        session: s,
        classifyEffect: classifyRoP3Effect,
        pack3: { scenario },
        syncSceneFromVm() { syncSceneCount += 1; },
        renderRoom: async () => { roomRenderCount += 1; return { roomId: 39 }; },
      },
      rop3Session: { minigameResolve: (pack) => s.resolveMinigame(pack) },
      publishRoP3RoomStats() {},
      paintRoP3HudBandFromLoop: async () => {},
      rop3ResetWorldNav() { resetNavCount += 1; },
      disposeRoP3MiniGame() {},
      ROP3_MG_SUC_SWITCH: SUC_SWITCH,
      ROP3_MG_FAIL_SWITCH: FAIL_SWITCH,
      getSwitchEventRop3,
      rop3Host: { audio: adapter, saves: {} },
      requestRoP3QuickSave() {},
      publishRoP3VmState() {},
      notify() {},
      rop3SliceBusy: false,
      rop3GameStarted: true,
      rop3RoomWallPendingMs: 50,
      rop3RoomWallFracMs: 0,
      rop3Shell: { menu: null, leaf: null, collection: null },
      rop3SelectFrameNo: 0,
      rop3DialoguePaging: { pageIndex: 0 },
      syncRoP3SelectMount() {},
      rop3PublishWorld3Dispatch() {},
      rop3FinishWorldDispatchJournal() {},
      rop3PaintWaitOverlays() {},
      syncRoP3DialoguePaging() {},
      rop3ConsumeMainMenuHandoff: () => false,
      rop3PaintRoomAndDialogue: async () => { dialogueRenderCount += 1; },
    };

    runSlice(['sceneMusicByte', 'drainRoP3Audio', 'resolveRoP3Minigame', 'rop3GameSlice', 'rop3RenderRoomWithBand'], ctx);

    // Result acknowledgement:
    // APK MiniGame_ExitMiniGame @0x7d538 and MiniGame_Render @0x7dd98 draw ZERO room frames.
    await ctx.__slice.resolveRoP3Minigame(ctx.rop3Mini.state);

    assert.equal(s.wait, 'loader', 'session is waiting for loader');
    assert.equal(roomRenderCount, 0, 'ZERO room renders during acknowledgement callback');
    assert.equal(syncSceneCount, 0, 'syncSceneFromVm deferred to completed loader frame');

    // Next frame (LoadFrame_Process @0x6d8cc):
    // Loader executes enterMap(39), reloading scene resources and condition chunk 0.
    // The newly installed frame owner draws for the first time.
    await ctx.__slice.rop3GameSlice();
    assert.equal(syncSceneCount, 1, 'scene synchronized on loader completion');
    assert.equal(resetNavCount, 1, 'world navigation reset on loader completion');
    assert.equal(roomRenderCount, 1, 'origin room drawn by post-loader frame owner');

    // Subsequent slices run through the screen transition to the parked dialogue
    let slices = 0;
    while (s.wait !== 'dialogue' && slices < 20) {
      await ctx.__slice.rop3GameSlice();
      slices += 1;
    }
    assert.equal(s.wait, 'dialogue', 're-entry parked on dialogue');
    assert.ok(dialogueRenderCount >= 1, 'dialogue painted when dialogue wait reached');
  }
});

test('S13-03: boot.renderRoom suppresses rendering when session.wait === "loader"', async () => {
  const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', p), 'utf8'));
  const boot = await createRoP3Boot({
    fetchJson,
    href: 'http://audit.invalid/?game=3',
  });
  boot.session.enterMap(39);
  boot.session.wait = 'loader';

  const result = await boot.renderRoom();
  assert.equal(result, null, 'renderRoom returns null while wait=loader');
});
