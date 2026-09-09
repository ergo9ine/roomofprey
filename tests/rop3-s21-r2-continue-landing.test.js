/** [P3-S21-10] Continue with an existing save stages its LoadFrame lw3
 *  map/Render handoff on the next host frame.
 *
 *  Native: ContinueMenu_KeyPressed @0x8f258..@0x8f268 runs
 *  loadDataType(1) @0x4e920 and tail-calls LoadFrame_setLoadWhat(3) @0x6d750.
 *  setLoadWhat only stores _loadWhat and installs LoadFrame_Process/Render
 *  (@0x6d764-@0x6d770) — no map load, no Render. The next timer frame's
 *  LoadFrame_Process @0x6d8cc handles lw3 at @0x6d964: frees the old owner,
 *  GameFrame_PlaytimeStart @0x6d968, loads the game resources and Finalize
 *  @0x6d7e0 installs the owner for that same frame's Render.
 *
 *  The test uses the real save adapter + run driver and the production
 *  installRunSave/stageRoP3Opening/applyRoP3RunLanding/rop3Pump of src/app.js:
 *  records restore synchronously in the Continue callback, the map load and
 *  first paint wait for the next scheduled frame.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { sliceHost } from './helpers/rop3-s21-r2-host.js';
import { appSource } from './helpers/rop3-s21-r2-source.js';
import { createRoP3SavesAdapter, createRoP3RunDriver } from '../src/ui/rop3/index.js';
import { projectProfileSave, applyProfileSave } from '../src/ui/rop3/saves.js';
import { isCollItemRop3 } from '../src/game/rop3/saves3.js';

/** Extract the production pack-3 installRunSave object method. */
function rop3InstallRunSaveSeam(context) {
  const marker = '      installRunSave(decoded, options) {';
  const start = appSource.indexOf(marker, appSource.indexOf('async function startRoP3()'));
  assert.ok(start >= 0, 'src/app.js carries the pack-3 installRunSave seam');
  const end = appSource.indexOf('\n      },', start) + 9;
  return vm.runInContext(`({${appSource.slice(start, end)}})`, context).installRunSave;
}

test('S21-10: existing-save Continue restores records now and lands on the next frame', async () => {
  const h = await sliceHost({
    scene: 0,
    ctxExtra: {
      notify: () => {},
      applyProfileSave,
      isCollItemRop3,
    },
    extraFunctions: [
      'stageRoP3Opening', 'applyRoP3RunLanding', 'importRoP3RunRecord',
      'projectRoP3RunRecord', 'rop3DrawTerminalFrame',
    ],
  });
  const seam = rop3InstallRunSaveSeam(h.c);

  // Write a real save from a distinguishable run state (map 10, hero 1, bag).
  h.s.resetRoP3Run();
  h.s.enterMap(10);
  h.s.game.heroChar = 1;
  h.s.game.itemSlots = [166, 7];
  const bank = new Map();
  const storage = {
    getItem: (k) => (bank.has(k) ? bank.get(k) : null),
    setItem: (k, v) => { bank.set(k, String(v)); },
    removeItem: (k) => { bank.delete(k); },
  };
  const adapter = createRoP3SavesAdapter({
    storage,
    session: {
      saveGameState: () => ({
        game: h.c.projectRoP3RunRecord(),
        profile: projectProfileSave(h.s.game, h.s.profile),
        item: { itemSlots: h.s.game.itemSlots },
      }),
      installRunSave: seam,
    },
  });
  assert.equal(adapter.writeFreshRun({ withKg: true }), true, 'seed a valid native run envelope');
  assert.equal(adapter.hasRunSave(), true);

  // Back to the title state, exactly like Continue from the loaded title.
  h.s.resetRoP3Run();
  assert.notEqual(h.s.mapId, 10);
  assert.equal(h.s.game.heroChar, 0);
  h.log.room = 0;

  const driver = createRoP3RunDriver({
    session: { titleOnPhase: () => {} },
    saves: adapter,
    newGame: () => h.c.stageRoP3Opening(),
    title: { unmount: () => {} },
  });
  const run = await driver.start('continue');

  // ContinueMenu_KeyPressed: loadDataType(1) restored the record synchronously.
  assert.equal(run.decoded.run.mapId, 10);
  assert.equal(h.s.game.heroChar, 1, 'the record landed on the live banks in the input callback');
  assert.deepEqual([...h.s.game.itemSlots], [166, 7], 'the saved bag landed synchronously too');
  // setLoadWhat(3) only installed the loader: no map load / Render yet.
  assert.notEqual(h.s.mapId, 10, 'enterScene waits for LoadFrame_Process @0x6d964');
  assert.equal(h.log.room, 0, 'no room Render runs in the Continue callback');
  assert.equal(h.c.canvas.dataset.rop3RunRestored, undefined, 'the run hand-off has not completed');
  assert.ok(h.c.rop3PendingOpening, 'the lw3 request is staged for the next host frame');

  // The next timer frame is the lw3 Process/Render (gameStarted is still false
  // until that landing resolves, as in startRoP3Run).
  h.c.rop3GameStarted = false;
  await h.pump(1000);
  assert.equal(h.s.mapId, 10, 'LoadFrame_Process entered the saved map');
  assert.equal(h.log.room, 1, 'the landing frame painted the room exactly once');
  assert.equal(h.c.rop3PendingOpening, null, 'the staged lw3 transaction consumed');
  assert.equal(h.c.canvas.dataset.rop3RunRestored, JSON.stringify({ mapId: 10, inventory: [...h.s.snapshot().inventory] }),
    'the landing published the restored run');

  await h.pump(1060);
  assert.equal(h.log.room, 1, 'no second loader frame runs');
});
