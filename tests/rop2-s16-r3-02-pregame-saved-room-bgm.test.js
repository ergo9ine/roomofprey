/** S16-02 (Round 3): Pre-game screens must not replay retained or saved room
 *  music without loading a room.
 *
 *  Native ground (libroomofprey2.arm32):
 *  - Map_eventSceneInfo @0x5de70: reads header byte 4 @0x5dea4 and calls
 *    EventMgr_setPlayBg @0x5dec4 ONLY during an actual map load (Map_loadMap).
 *  - GameData_LoadForMainMenu @0x40df4..0x41224 (called by StartMenu_OnMsgOpen
 *    @0x751b8 after MenuFrame_selectMainMenu freed BGM at @0x638ac, and by
 *    MenuFrame_selectMainMenu row 3 Collection @0x63908): restores saved RAM
 *    archive and item data with ZERO calls to Map_eventSceneInfo,
 *    EventMgr_setPlayBg, or SoundMgr.
 *  - EventMgr_onFunctions op24 @0x3efc0-0x3efcc sets em+0x45a = 1 and calls
 *    SM_ReleaseBgSnd; EventMgr_tickEvent @0x3fabc-0x3fad0 selects loadWhat 5.
 *    LoadFrame_Process arm 5 @0x5b740 releases game resources without loading a
 *    map, and LoadFrame_Finalize @0x5b6d8-0x5b6dc calls MenuFrame_OnMsgOpen(1);
 *    MenuFrame_Render @0x63fac-0x63fb0 plays BGM 0, retained across CheckPlayBGM.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import { createRoP2AudioAdapter } from '../src/ui/rop2/host/audio.js';
import { createRoP2SavesAdapter, projectRoP2RunRecord } from '../src/ui/rop2/host/saves.js';
import { createMiniGame, stepMiniGame, KEY, POPUP } from '../src/game/rop2/minigames/index.js';
import { drain, loadWorld, newSession } from './fixtures/rop2-routes/lib.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const u32 = (va) => BIN.readUInt32LE(va);
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');
const APP_AST = parse(APP_SRC, { ecmaVersion: 'latest', sourceType: 'module' });

function sliceFunctionBody(name) {
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object' || found) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) {
      found = node;
      return;
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  for (const item of APP_AST.body) walk(item);
  if (!found) throw new Error(`Missing function ${name} in src/app.js`);
  return APP_SRC.slice(found.start, found.end);
}

function sliceVarDeclarator(name) {
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'VariableDeclarator' && node.id?.name === name) found = node;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  for (const item of APP_AST.body) walk(item);
  if (!found) throw new Error(`Missing variable ${name} in src/app.js`);
  return `const ${APP_SRC.slice(found.start, found.end)};`;
}

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

test('S16-02 native words: Map_eventSceneInfo @0x5dea4/@0x5dec4, LoadForMainMenu @0x40df4..0x41224 has zero audio/scene calls, op24 @0x3efcc -> lw5 @0x5b6dc', (t) => {
  if (!BIN) return t.skip('RoP2 native binary not staged');
  assert.equal(u32(0x5dea4), 0xe5d03004, 'Map_eventSceneInfo @0x5dea4: ldrb r3, [r0, #4]');
  assert.equal(u32(0x5dec4), 0xebff72e1, 'Map_eventSceneInfo @0x5dec4: bl EventMgr_setPlayBg');
  assert.equal(u32(0x751b8), 0xebff2f0d, 'StartMenu_OnMsgOpen @0x751b8: bl GameData_LoadForMainMenu');
  assert.equal(u32(0x3efcc), 0xeb00c93e, 'EventMgr_onFunctions op24 @0x3efcc: bl SM_ReleaseBgSnd');
  assert.equal(u32(0x3facc), 0xe3a00005, 'EventMgr_tickEvent @0x3facc: mov r0, #5');
  assert.equal(u32(0x3fad0), 0xeb006eb0, 'EventMgr_tickEvent @0x3fad0: bl LoadFrame_setLoadWhat');
  assert.equal(u32(0x5b6d8), 0xe3a00001, 'LoadFrame_Finalize @0x5b6d8: mov r0, #1');
  assert.equal(u32(0x5b6dc), 0xeb002133, 'LoadFrame_Finalize @0x5b6dc: bl MenuFrame_OnMsgOpen');

  // Scan every branch/bl inside GameData_LoadForMainMenu @0x40df4..0x41224:
  // none may target Map_eventSceneInfo (@0x5de70), EventMgr_setPlayBg (@0x3aa50),
  // or SoundMgr (@0x710b0..0x71960).
  for (let pc = 0x40df4; pc < 0x41224; pc += 4) {
    const word = u32(pc);
    const hi = (word >>> 24) & 0xff;
    if (hi === 0xeb || hi === 0xea) {
      let imm = word & 0x00ffffff;
      if (imm & 0x00800000) imm -= 0x01000000;
      const target = (pc + 8 + (imm << 2)) >>> 0;
      assert.notEqual(target, 0x5de70, `LoadForMainMenu @0x${pc.toString(16)} must not call Map_eventSceneInfo`);
      assert.notEqual(target, 0x3aa50, `LoadForMainMenu @0x${pc.toString(16)} must not call EventMgr_setPlayBg`);
      assert.ok(target < 0x710b0 || target >= 0x71960, `LoadForMainMenu @0x${pc.toString(16)} must not call SoundMgr (target 0x${target.toString(16)})`);
    }
  }
});

test('S16-02 Path 1: saved scene-5 run stays silent across StartMenu reloadTitleRun and pre-game drain, then plays BGM 2 on actual Continue load', () => {
  const world = loadWorld();
  const sessionDecl = sliceVarDeclarator('rop2Session');
  const sceneMusicSrc = sliceFunctionBody('sceneMusicByte');
  const drainSrc = sliceFunctionBody('drainRoP2Audio');

  // 1. Save a legitimate run in scene 5 (header.music === 2):
  const savedSession = newSession(world);
  savedSession.loadMap(5);
  drain(savedSession);
  assert.equal(savedSession.mapId, 5);
  assert.equal(world.scenario.byScene.get(5).header.music, 2);

  const storage = makeMemoryStorage();
  const writerSaves = createRoP2SavesAdapter({
    storage,
    session: {
      saveRunRecord: () => projectRoP2RunRecord(savedSession),
      saveGameState: () => savedSession.game,
      saveItemState: () => ({ itemSlots: savedSession.game.itemSlots ?? [], collSwitch: savedSession.game.collSwitch ?? 0 }),
      saveProfileState: () => savedSession.profile,
    },
  });
  writerSaves.mount();
  assert.equal(writerSaves.saveRun(), true);

  // 2. Reopen on a fresh session at Title -> Main Menu -> Start:
  const liveSession = newSession(world);
  const dataset = {};
  const players = [];
  const audio = createRoP2AudioAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    createPlayer: (src) => {
      const el = {
        src,
        loop: false,
        volume: 1,
        plays: 0,
        pauses: 0,
        active: false,
        onended: null,
        onerror: null,
        play() { this.plays += 1; this.active = true; return Promise.resolve(); },
        pause() { this.pauses += 1; this.active = false; },
      };
      players.push(el);
      return el;
    },
  });
  audio.mount();
  audio.noteGesture();

  const scope = {
    canvas: { dataset },
    window: { close: () => {} },
    setTimeout: () => {},
    location: { pathname: '/', assign: () => {} },
    rop2KeyLatch: { code: 0 },
    rop2TakeTouchPoint: () => null,
    rop2Fx: { seen: 0, lastMap: undefined },
    rop2: {
      session: liveSession,
      pack2: { scenario: world.scenario },
    },
    rop2Host: { audio, saves: null, title: null },
    rop2StartInFlight: false,
    rop2GameStarted: false,
    installRoP2DefaultFrameRate: () => {},
    openRoP2CollectionHub: () => {},
    openRoP2TitleOptions: async () => {},
    startRoP2Run: async () => {},
    projectRoP2RunRecord,
    insertCollectionItem: () => {},
    setCollSwitch: (v) => v,
  };

  const host = new Function(
    'scope',
    `with (scope) {
      ${sessionDecl}
      ${sceneMusicSrc}
      ${drainSrc}
      return { rop2Session, drainRoP2Audio };
    }`,
  )(scope);

  const saves = createRoP2SavesAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    storage,
    session: host.rop2Session,
  });
  saves.mount();
  scope.rop2Host.saves = saves;

  const title = createRoP2TitleAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    assets: () => ({}),
    session: host.rop2Session,
  });
  scope.rop2Host.title = title;

  title.mount();
  for (let g = 0; g < 120 && title.status().phase !== 'title'; g += 1) title.tick(50);
  for (let g = 0; g < 20 && title.status().phase !== 'menu'; g += 1) {
    title.handleKey('OK');
    title.tick(50);
  }
  assert.equal(title.status().phase, 'menu');
  assert.equal(audio.status().bgmId, 0);

  // Select Start: frees BGM 0 and runs reloadTitleRun(liveSession), restoring mapId = 5 in RAM:
  title.handleKey('OK');
  assert.equal(title.status().phase, 'start');
  assert.equal(liveSession.mapId, 5, 'reloadTitleRun restored saved _curMapNum = 5');
  assert.equal(audio.status().bgmId, null, 'StartMenu entry freed BGM');

  // Scheduled pre-game slices call drainRoP2Audio() + title.tick(50) + bgmCheck:
  for (let frame = 0; frame < 3; frame += 1) {
    host.drainRoP2Audio();
    title.tick(50);
    audio.handle({ type: 'bgmCheck' });
  }
  assert.equal(dataset.rop2AudioDrainError, undefined);
  assert.equal(
    audio.status().bgmId,
    null,
    'StartMenu pre-game slices must remain silent when reloadTitleRun updated session.mapId without loading a room',
  );

  // Confirming an actual room load (Continue into scene 5) DOES select BGM 2:
  scope.rop2GameStarted = true;
  liveSession.loadMap(5);
  host.drainRoP2Audio();
  assert.equal(audio.status().bgmId, 2, 'actual gameplay load into scene 5 plays BGM 2');
});

test('S16-02 Path 2: scene-5 ending 1 op24 -> rop2ReturnToMainMenu loops BGM 0 on the main menu without re-selecting ended room music', () => {
  const world = loadWorld();
  const sessionDecl = sliceVarDeclarator('rop2Session');
  const sceneMusicSrc = sliceFunctionBody('sceneMusicByte');
  const drainSrc = sliceFunctionBody('drainRoP2Audio');
  const releaseSrc = sliceFunctionBody('rop2ReleaseRunInterpreter');
  const returnSrc = sliceFunctionBody('rop2ReturnToMainMenu');

  const session = newSession(world);
  const dataset = {};
  const audio = createRoP2AudioAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    createPlayer: (src) => ({
      src,
      loop: false,
      volume: 1,
      play() { return Promise.resolve(); },
      pause() {},
    }),
  });
  audio.mount();
  audio.noteGesture();

  const scope = {
    canvas: { dataset },
    window: { close: () => {} },
    setTimeout: () => {},
    location: { pathname: '/', assign: () => {} },
    rop2KeyLatch: { code: 0 },
    rop2TakeTouchPoint: () => null,
    rop2Fx: { seen: 0, lastMap: undefined },
    rop2: {
      menuLoading: null,
      collSaveBusy: false,
      session,
      pack2: { scenario: world.scenario },
    },
    rop2Menu: { isOpen: () => false, close: () => {} },
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2CollSaveJustSaved: false,
    publishRoP2SavePopup: () => {},
    rop2Status: () => {},
    rop2Host: {
      pendingLoadWhat3: null,
      audio,
      gameover: { unmount: () => {} },
      credits: { status: () => ({ mounted: false }), unmount: () => {} },
      saves: {
        hasRunSave: () => false,
        peekRun: () => null,
        reloadTitleRun: () => {},
        loadItemRecord: () => false,
        saveItemRecord: () => false,
      },
      title: null,
    },
    rop2StartInFlight: false,
    rop2GameStarted: true,
    installRoP2DefaultFrameRate: () => {},
    openRoP2CollectionHub: () => {},
    openRoP2TitleOptions: async () => {},
    startRoP2Run: async () => {},
    projectRoP2RunRecord,
    insertCollectionItem: () => {},
    setCollSwitch: (v) => v,
  };

  const host = new Function(
    'scope',
    `with (scope) {
      ${sessionDecl}
      ${sceneMusicSrc}
      ${drainSrc}
      ${releaseSrc}
      ${returnSrc}
      return { rop2Session, drainRoP2Audio, rop2ReturnToMainMenu };
    }`,
  )(scope);

  const title = createRoP2TitleAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    assets: () => ({}),
    session: host.rop2Session,
  });
  scope.rop2Host.title = title;

  // Boot title to main menu once so title adapter holds its realistic pre-run phase, then unmount for run:
  title.mount();
  for (let g = 0; g < 120 && title.status().phase !== 'title'; g += 1) title.tick(50);
  for (let g = 0; g < 20 && title.status().phase !== 'menu'; g += 1) {
    title.handleKey('OK');
    title.tick(50);
  }
  title.unmount();

  // 1. Enter shipped scene 5 (BGM 2) and reach ending 1 via digital lock slot 2 (9, 6, 1):
  scope.rop2GameStarted = true;
  session.loadMap(5);
  drain(session);
  host.drainRoP2Audio();
  assert.equal(audio.status().bgmId, 2, 'scene 5 plays BGM 2');

  session.inspect(8);
  drain(session);
  assert.equal(session.wait, 'minigame');
  assert.equal(session.pendingRequest.slot, 2);

  let mg = createMiniGame(2, { answer: [9, 6, 1], nowMs: 0 });
  mg = stepMiniGame(mg, KEY.OK).state; // dismiss INTRO popup
  for (const key of ['9'.charCodeAt(0), '6'.charCodeAt(0), '1'.charCodeAt(0), KEY.OK]) {
    mg = stepMiniGame(mg, key).state;
    mg = stepMiniGame(mg, { type: 'tick', nowMs: 50, frames: 1 }).state;
  }
  assert.equal(mg.popup, POPUP.SUCCESS);
  const exited = stepMiniGame(mg, KEY.OK);
  assert.equal(exited.done, true);
  assert.equal(exited.success, true);
  session.resolveMinigame({ id: 2, outcome: 'success' });
  const toGameOver = drain(session);
  assert.equal(toGameOver.terminal, 'gameover');
  assert.equal(host.rop2Session.gameoverId(), 0);

  // Dismiss ending 1: tail runs op15(0), op24 -> mapLoad(loadWhat=5) while session.mapId remains 5:
  session.resolveGameOver();
  drain(session);
  assert.equal(session.mapId, 5);
  assert.ok(
    session.effects.some((e) => e.type === 'mapLoad' && e.loadWhat === 5) || session.pendingLoader?.kind === 5,
    'ending 1 tail installs loadWhat 5',
  );

  // 2. Hand off to main menu via rop2ReturnToMainMenu:
  host.rop2ReturnToMainMenu();
  assert.equal(title.status().phase, 'menu');
  // Scheduled MenuFrame_Render starts BGM 0:
  title.tick(50);
  audio.handle({ type: 'bgmCheck' });
  assert.equal(audio.status().bgmId, 0, 'MenuFrame_Render starts BGM 0');

  // 3. Subsequent scheduled pre-game frames call drainRoP2Audio() + title.tick(50) + bgmCheck:
  for (let frame = 0; frame < 5; frame += 1) {
    host.drainRoP2Audio();
    title.tick(50);
    audio.handle({ type: 'bgmCheck' });
  }
  assert.equal(dataset.rop2AudioDrainError, undefined);
  assert.equal(
    audio.status().bgmId,
    0,
    'Main menu must retain BGM 0 across subsequent pre-game frames instead of re-applying retained scene 5 BGM 2',
  );
});
