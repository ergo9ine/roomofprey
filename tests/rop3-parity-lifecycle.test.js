/** Pack-3 native parity — save/load lifecycle, run starts, clocks and the
 *  main-menu hand-off (audit 2026-10-01, `[rop3-parity-lifecycle]`).
 *
 * Every behaviour is pinned to the ARM words of
 * `.analysis/rop3/native/guest3.arm32` first, then exercised on the port:
 *  1. GameData_loadDataType @0x4e920: modes 0/3 wipe kg_h (initKGameData) and
 *     write the fresh trio; mode 1 with no save falls back to mode 0; mode 2
 *     re-inits dg_u (map 0) and writes it_e + dg_u only.
 *  2. Start-menu chain: Restart -> RestartQ -> mode 2; GameInit -> mode 3.
 *  3. GameData_saveKGameData: PlaytimeForRank clamp stored AND folded back;
 *     clearCnt==1 copies the clamped PLAYTIME (not GameFrame+0x50) into the
 *     rank slot.
 *  4. GameFrame_PlaytimePause: fold-on-pause, mission 9 above 8 h.
 *  5. EventMgr_tickEvent: an op28 script tail reaches LoadFrame lw5 (main
 *     menu) on the `_mapToLoad < 0` arm too; QuitGame 예 is lw5 as well.
 *  6. dg_u timers store the REMAINING time (getTimerLimit = limit - elapsed);
 *     loadTimer re-arms paused, loadRTimer needs +0x49.
 *  7. D-6: the pack-3 keydown listener unlocks audio (noteGesture).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';

import {
  encodeProfileSave, decodeProfileSave, defaultProfileSave, ROP3_PLAYTIME_CLAMP_MS,
  playtimeForRankRoP3, foldPlaytimeForSaveRoP3,
  createRoP3PlayClock, playtimeStartRoP3, playtimeAdvanceRoP3, playtimePauseRoP3,
  ROP3_PLAYTIME_MISSION_MS, PROFILE_SAVE_BYTES, encodeRunSave, decodeRunSave, RUN_SAVE_BYTES,
  setMissionSwitchRoP3, createRoP3MissionPop, pushRoP3MissionPop, stepRoP3MissionPop,
  encodeItemSave, decodeItemSave, isCollItemRop3,
} from '../src/game/rop3/saves3.js';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { createRoP3RunDriver, createRoP3HostAdapters, paintRoP3Plan } from '../src/ui/rop3/index.js';
import { createRoP3SavesAdapter } from '../src/ui/rop3/saves.js';
import { exportRoP3Checkpoint, importRoP3Checkpoint } from '../src/game/rop3/checkpoint3.js';
import { getSwitchMissionRop3 } from '../src/game/rop3/state3.js';
import { describeRoP3StartConfirmDraw, rop3TimeToChar, rop3ReadDataFloorLabel } from '../src/render/rop3/startconfirm.js';
import { createBitmapFont } from '../src/render/font.js';
import { layoutRoP3Text, drawRoP3Page } from '../src/render/rop3/text.js';
import { ROP3_MAINMENU_ROWS } from '../src/render/rop3/mainmenu.js';
import { loadTouchLayouts } from '../src/resources/rop3/touch-layout.js';

const ROOT = new URL('../', import.meta.url);
const BIN = fs.readFileSync(new URL('.analysis/rop3/native/guest3.arm32', ROOT));
const appSrc = fs.readFileSync(new URL('src/app.js', ROOT), 'utf8');

const u32 = (va) => BIN.readUInt32LE(va); // .text: file offset == VA
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

const LOAD_DATA_TYPE = 0x4e920;
const SAVE_DG = 0x4e39c;
const SAVE_KG = 0x4e714;
const SAVE_IT = 0x4e34c;
const SET_LOAD_WHAT = 0x6d750;

/* ============================ 1. native words ============================ */

test('native: loadDataType modes 0/3 = TimerInit/RTimerInit/PlaytimeInit/initDG/initKG + loadItemData/initItemData + the fresh trio', () => {
  for (const [va, slot] of [[0x4e940, 0x4e980], [0x4e944, 0x4e96c], [0x4e948, 0x4e950], [0x4e94c, 0x4e980]]) {
    assert.equal(branchTarget(va), slot, `jump-table slot @0x${va.toString(16)}`);
  }
  assert.equal(branchTarget(0x4e980), 0x50224, 'GameFrame_TimerInit');
  assert.equal(branchTarget(0x4e98c), 0x4f79c, 'GameFrame_PlaytimeInit');
  assert.equal(branchTarget(0x4e994), 0x4d87c, 'GameData_initDGameData');
  assert.equal(branchTarget(0x4e998), 0x4d5dc, 'GameData_initKGameData (the kg_h meta WIPE)');
  assert.equal(branchTarget(0x4e99c), 0x4dc50, 'GameData_loadItemData (the stored it_e)');
  assert.equal(branchTarget(0x4e9a0), 0x4d5a4, 'GameData_initItemData (coll filter / empty)');
  assert.equal(branchTarget(0x4d5b8), 0x2ec58, 'initItemData: MX_sdGetSize("it_e")');
  assert.equal(u32(0x4d5c0), 0xba000001, 'blt -> no record');
  assert.equal(branchTarget(0x4d5c8), 0x69680, 'record -> Item_removeAllExceptCollItem');
  assert.equal(branchTarget(0x4d5d0), 0x6943c, 'no record -> Item_createItem');
  assert.equal(branchTarget(0x4e9a4), SAVE_DG);
  assert.equal(branchTarget(0x4e9a8), SAVE_KG);
  assert.equal(branchTarget(0x4e9b0), SAVE_IT, 'tail b saveItemData');
  // initKGameData zeroes _switchEnd (str r4,[r7] @0x4d67c, r7 = GOT _switchEnd).
  assert.equal(u32(0x4d67c), 0xe5874000, 'str r4,[r7] @0x4d67c (_switchEnd := 0)');
});

test('native: mode 1 with no save falls back to the mode-0 new game (isLoadGDExist @0x4e9b8)', () => {
  assert.equal(u32(0x4e92c), 0xe3540001, 'cmp r4,#1');
  assert.equal(branchTarget(0x4e930), 0x4e9b8, 'beq -> the existence probe');
  assert.equal(branchTarget(0x4e9b8), 0x4d53c, 'bl GameData_isLoadGDExist');
  assert.equal(u32(0x4e9bc), 0xe2504000, 'subs r4,r0,#0 (absent -> r4 = 0)');
  assert.equal(u32(0x4e9c0), 0x13a04001, 'movne r4,#1');
  assert.equal(branchTarget(0x4e9c4), 0x4e934, 'back into the table with mode 0');
  // ContinueMenu 예 is unconditional: loadDataType(1) + lw3.
  assert.equal(u32(0x8f258), 0xe3a00001);
  assert.equal(branchTarget(0x8f25c), LOAD_DATA_TYPE);
  assert.equal(branchTarget(0x8f268), SET_LOAD_WHAT);
});

test('native: mode 2 = loadKG, initDG, loadItem + coll filter, saveItem + saveDG (kg_h NOT rewritten); map 0', () => {
  assert.equal(branchTarget(0x4e950), 0x4dcb8, 'GameData_loadKGameData');
  assert.equal(branchTarget(0x4e954), 0x4d87c, 'GameData_initDGameData');
  assert.equal(branchTarget(0x4e958), 0x4dc50, 'GameData_loadItemData');
  assert.equal(branchTarget(0x4e95c), 0x4d5a4, 'GameData_initItemData (removeAllExceptCollItem)');
  assert.equal(branchTarget(0x4e960), SAVE_IT);
  assert.equal(branchTarget(0x4e968), SAVE_DG, 'tail b saveDGameData — no saveKGameData');
  // initDGameData: _curMapNum and _mapToLoad := 0 -> lw3 enters map 0.
  assert.equal(u32(0x4d8dc), 0xe1ce50b0, 'strh r5,[lr] @0x4d8dc (_curMapNum := 0)');
  assert.equal(u32(0x4d8ec), 0xe1cc50b0, 'strh r5,[ip] @0x4d8ec (_mapToLoad := 0)');
});

test('native: start-menu chain — Restart -> RestartQ -> mode 2; GameInit -> mode 3; RestartSaved/InitComp -> lw3', () => {
  assert.equal(branchTarget(0x8edf0), 0x8c57c, 'StartMenu row 0 with data -> RestartMenu_OnMsgOpen');
  assert.equal(branchTarget(0x8f364), 0x8c4e4, 'RestartMenu 예 -> RestartQ_OnMsgOpen (NOT the load)');
  assert.equal(u32(0x8f2dc), 0xe3a00002);
  assert.equal(branchTarget(0x8f2e0), LOAD_DATA_TYPE, 'RestartQ 예 -> loadDataType(2)');
  assert.equal(u32(0x8f1d8), 0xe3a00003);
  assert.equal(branchTarget(0x8f1dc), LOAD_DATA_TYPE, 'GameInit 예 -> loadDataType(3)');
  assert.equal(branchTarget(0x8e348), SET_LOAD_WHAT, 'InitComp key -> lw3');
  assert.equal(branchTarget(0x8e380), SET_LOAD_WHAT, 'RestartSaved key -> lw3');
  assert.equal(branchTarget(0x8ee1c), LOAD_DATA_TYPE, 'row 0 with no data: loadDataType(0) direct');
});

test('native: saveKGameData stores the CLAMPED playtime, folds it back, and copies it into _lRankTime at clearCnt==1', () => {
  assert.equal(branchTarget(0x4e868), 0x4f7c4, 'bl GameFrame_PlaytimeForRank');
  assert.equal(u32(0x4e864), 0xe1c600d0, 'ldrd r0,r1,[r6] (r6 = &_lPlayTime)');
  assert.equal(u32(0x4e874), 0xe1c600f0, 'strd r0,r1,[r6] (clamp folded back)');
  assert.equal(u32(0x4e884), 0xe3500401, 'cmp clearCnt,#1');
  assert.equal(branchTarget(0x4e888), 0x4e8cc);
  assert.equal(u32(0x4e8d0), 0xe1c600d0, 'ldrd r0,r1,[r6] @0x4e8d0 — the PLAYTIME, not GameFrame+0x50');
  assert.equal(u32(0x4e8d8), 0xe1c300f0, 'strd -> _lRankTime');
  assert.equal(u32(0x4f7fc), ROP3_PLAYTIME_CLAMP_MS, 'clamp literal 0x15752618');
});

test('native: PlaytimePause folds on 0->1 and completes mission 9 above 8 h; lw3 PlaytimeStart', () => {
  assert.equal(u32(0x4fcac), 0xe1530006, 'cmp flag,new (same flag -> no-op)');
  assert.equal(u32(0x4fcec), 0xe1cc20f0, 'strd _lPlayTime (fold)');
  assert.equal(u32(0x4fd14), 0xe3a0176d);
  assert.equal(u32(0x4fd18), 0xe2811bdd, '0x1b40000 + 0x37400 = 28,800,000 ms');
  assert.equal(0x1b40000 + 0x37400, ROP3_PLAYTIME_MISSION_MS);
  assert.equal(u32(0x4fcf4), 0xe3a00009, 'mission 9');
  assert.equal(branchTarget(0x4fd00), 0x4eda4, 'b GameData_setMissionSwitch');
  assert.equal(branchTarget(0x6d968), 0x4fd30, 'LoadFrame lw3 -> GameFrame_PlaytimeStart');
  assert.equal(branchTarget(0x5919c), 0x4fc94, 'GameMenu_OnMsgOpen pauses playtime');
  assert.equal(branchTarget(0x53138), 0x4fc94, 'QuickSave_OnMsgOpen pauses playtime (fold before the write)');
});

test('native: op28 latch -> LoadFrame lw5 at the script end on BOTH _mapToLoad arms; QuitGame 예 is lw5', () => {
  assert.equal(u32(0x4b138), 0xe5c32502, 'op28 strb #1,[em,#0x502]');
  assert.equal(branchTarget(0x4bf98), 0x4bfd0, '_mapToLoad < 0 arm');
  assert.equal(branchTarget(0x4bfd4), 0x4bfa4, '... branches back to the [0x502] test');
  assert.equal(u32(0x4bfa8), 0xe5d30502, 'ldrb r0,[em,#0x502]');
  assert.equal(u32(0x4bfb4), 0xe3a00005);
  assert.equal(branchTarget(0x4bfb8), SET_LOAD_WHAT, 'setLoadWhat(5) = MAIN MENU');
  assert.equal(branchTarget(0x5942c), 0x8a410, 'QuitGame: SM_ReleaseBgSnd');
  assert.equal(u32(0x59430), 0xe3a00005);
  assert.equal(branchTarget(0x59438), SET_LOAD_WHAT, 'QuitGame: setLoadWhat(5)');
});

test('native: dg_u timer lanes are limit - accumulated elapsed; loadTimer re-arms paused, loadRTimer needs +0x49', () => {
  assert.equal(branchTarget(0x4e410), 0x50040, 'saveDGameData -> GameFrame_getTimerLimit');
  assert.equal(u32(0x50048), 0xe1c042d0, 'ldrd [frame,#0x20] (accumulated elapsed)');
  assert.equal(u32(0x50050), 0xe0522004, 'subs limit - elapsed');
  assert.equal(branchTarget(0x4e420), 0x4fdb0, 'saveDGameData -> getRTimerLimit');
  assert.equal(branchTarget(0x5026c), 0x501a8, 'loadTimer -> TimerOn(limit, +0x29)');
  assert.equal(branchTarget(0x50278), 0x500dc, '... then TimerPause(1)');
  assert.equal(u32(0x4ff2c), 0xe5d02049, 'loadRTimer ldrb [frame,#0x49]');
  assert.equal(u32(0x4fe74), 0xe5c06058, 'RTimerOn strb #1 -> +0x58');
  assert.equal(u32(0x4febc), 0xe5c46049, 'RTimerOn strb #1 -> +0x49');
});

/* ======================= 2. port behaviour (codec) ======================= */

test('kg_h codec: playtime clamp stored; clearCnt==1 rank slot = clamped playtime; RAM fold-back', () => {
  const p = { ...defaultProfileSave(), selectSwitchBytes: new Array(0x47).fill(0), keywordSwitchBytes: new Array(0x35).fill(0),
    showCharBytes: [0, 0, 0, 0], miniMapBytes: new Array(6).fill(0), padC9: 0 };
  p.clearCnt = 1; p.rankFrameTimeMs = 777; p.playTimeMs = ROP3_PLAYTIME_CLAMP_MS + 5000; p.rankTimeMs = 42;
  const back = decodeProfileSave(encodeProfileSave(p));
  assert.equal(back.playTimeMs, ROP3_PLAYTIME_CLAMP_MS, 'record+0xB9 holds the clamp');
  assert.equal(back.rankTimeMs, ROP3_PLAYTIME_CLAMP_MS, 'record+0xC1 = clamped playtime (not rankFrameTimeMs)');
  assert.equal(back.rankFrameTimeMs, 777, 'record+0x06 still the frame slot');
  p.clearCnt = 0;
  assert.equal(decodeProfileSave(encodeProfileSave(p)).rankTimeMs, 42, 'clearCnt != 1: _lRankTime as is');
  assert.equal(playtimeForRankRoP3(-5), -5, 'negative hi word returns unchanged (@0x4f7e8)');
  const g = { clearCount: 1, playTimeMs: ROP3_PLAYTIME_CLAMP_MS + 1, rankTimeMs: 3 };
  foldPlaytimeForSaveRoP3(g);
  assert.deepEqual([g.playTimeMs, g.rankTimeMs], [ROP3_PLAYTIME_CLAMP_MS, ROP3_PLAYTIME_CLAMP_MS]);
});

test('playtime clock: only running time folds; mission 9 completes above 8 h on the fold', () => {
  const game = { playTimeMs: ROP3_PLAYTIME_MISSION_MS - 100, swMissionBytes: [0, 0, 0] };
  const clock = createRoP3PlayClock();
  playtimeStartRoP3(clock);
  playtimeAdvanceRoP3(clock, 60);
  assert.equal(playtimePauseRoP3(clock, game, 1), false, 'still <= 8 h');
  assert.equal(game.playTimeMs, ROP3_PLAYTIME_MISSION_MS - 40);
  playtimeAdvanceRoP3(clock, 10_000); // paused: never counted
  assert.equal(playtimePauseRoP3(clock, game, 1), false, 'same flag: no-op');
  playtimePauseRoP3(clock, game, 0);
  playtimeAdvanceRoP3(clock, 41);
  assert.equal(playtimePauseRoP3(clock, game, 1), true, 'crossed 28,800,000 ms');
  assert.equal(game.playTimeMs, ROP3_PLAYTIME_MISSION_MS + 1);
  assert.equal(getSwitchMissionRop3(game, 9), 1);
});

/* ======================= 3. port behaviour (VM) ========================== */

function navSession() {
  const mk = (id) => ({
    id, imageId: 0, doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 0, hex: '' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: 0, hex: '' }] },
    strings: { count: 0, entries: [] },
  });
  const s = new RoP3GameSession({ maps: [mk(0), mk(1)], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(1);
  return s;
}

test('VM: an op28 tail with no map hands off ONCE (lw5); resetRoP3Run re-inits the run (initDG/initKG/initValue)', () => {
  const s = navSession();
  s.execute({ id: 0, pc: 0 }, { opcode: 28, operands: [], offset: 0 });
  s.tick(50);
  assert.deepEqual(s.effects.filter((e) => e.type === 'sceneResources').map((e) => e.loadWhat), [5]);
  s.game.swEventBytes[3] = 0x55;
  s.game.playTimeMs = 1234;
  s.profile.endings = [1, 0, 0, 0];
  s.resetRoP3Run();
  assert.equal(s.game.leaveToScene, 0, 'EventMgr_initValue @0x4a980 clears [0x502]');
  assert.equal(s.game.swEventBytes[3] ?? 0, 0, 'initDGameData zeroes _switchEvent');
  assert.equal(s.game.playTimeMs, 0, 'initKGameData zeroes _lPlayTime');
  assert.equal(s.game.rankTimeMs, ROP3_PLAYTIME_CLAMP_MS, 'initKGameData seeds _lRankTime = 0x15752618');
  assert.equal(s.game.heroChar, 0);
  assert.deepEqual(s.profile.endings, [1, 0, 0, 0], 'the port endings owner is the host\'s to wipe (modes 0/3)');
  assert.equal(s.wait, null);
  s.execute({ id: 0, pc: 0 }, { opcode: 28, operands: [], offset: 0 });
  s.tick(50);
  assert.equal(s.effects.filter((e) => e.type === 'sceneResources').length, 1, 'a new run re-arms the hand-off');
});

/* ===================== 4. port behaviour (host flow) ===================== */

function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}

test('run driver: new/gameinit wipe + fresh trio + opening; continue without a save = mode 0; restart = reinit, keep-meta load, dg+it write, map-0 opening', async () => {
  const log = [];
  const saves = {
    present: false,
    hasRunSave() { return this.present; },
    loadRun: ({ full }) => { log.push(['loadRun', full]); return { run: { mapId: 9 }, profile: {}, item: { itemSlots: [] } }; },
    writeFreshRun: ({ withKg }) => log.push(['write', withKg]),
  };
  const driver = createRoP3RunDriver({
    session: { titleOnPhase: () => {} }, saves,
    newGame: () => { log.push(['opening']); return { mapId: 0 }; },
    dgReinit: () => log.push(['dgReinit']),
    resetRun: ({ wipeMeta }) => log.push(['reset', wipeMeta]),
  });
  await driver.start('new');
  assert.deepEqual(log, [['reset', true], ['write', true], ['opening']]);
  log.length = 0;
  await driver.start('gameinit');
  assert.deepEqual(log, [['reset', true], ['write', true], ['opening']], 'mode 3 = mode 0 chain');
  log.length = 0;
  const cont = await driver.start('continue');
  assert.deepEqual(log, [['reset', true], ['write', true], ['opening']], 'no save: @0x4e9b8 falls back to mode 0');
  assert.equal(cont.decoded, null);
  log.length = 0;
  saves.present = true;
  await driver.start('continue');
  assert.deepEqual(log, [['loadRun', true]]);
  log.length = 0;
  await driver.start('restart');
  assert.deepEqual(log, [['dgReinit'], ['loadRun', false], ['write', false], ['opening']]);
});

test('saves adapter: writeFreshRun(withKg:false) keeps the stored kg_h byte-for-byte; withKg:true rewrites it', () => {
  const storage = memStorage();
  const game = { itemSlots: [-90, 5], swEventBytes: new Array(94).fill(0) };
  const profile = { ...defaultProfileSave(), selectSwitchBytes: new Array(0x47).fill(0), keywordSwitchBytes: new Array(0x35).fill(0),
    showCharBytes: [0, 0, 0, 0], miniMapBytes: new Array(6).fill(0), padC9: 0 };
  let folds = 0;
  const session = {
    saveGameState: () => ({ game: { ...decodeRunSave(new Uint8Array(RUN_SAVE_BYTES)), itemSlots: game.itemSlots }, profile: { ...profile }, item: { itemSlots: game.itemSlots } }),
    foldPlaytimeForSave: () => { folds += 1; },
  };
  const errs = [];
  const adapter = createRoP3SavesAdapter({ storage, session, publish: (k, v) => { if (k === 'rop3SaveError') errs.push(v); } });
  assert.equal(adapter.writeFreshRun({ withKg: false }), false, 'mode 2 never fabricates a kg_h');
  assert.equal(adapter.writeFreshRun({ withKg: true }), true, errs.join(' | '));
  assert.equal(folds, 1, 'the kg_h write folds the playtime first');
  const env1 = JSON.parse(storage.getItem('roomofprey3.save.run'));
  assert.equal(env1.kg_h.length, PROFILE_SAVE_BYTES * 2);
  assert.equal(adapter.hasRunSave(), true, 'the trio exists right after a new game (native writes it at loadDataType)');
  const tampered = { ...env1, kg_h: 'ab'.repeat(PROFILE_SAVE_BYTES) };
  storage.setItem('roomofprey3.save.run', JSON.stringify(tampered));
  assert.equal(adapter.writeFreshRun({ withKg: false }), true);
  const env2 = JSON.parse(storage.getItem('roomofprey3.save.run'));
  assert.equal(env2.kg_h, tampered.kg_h, 'kg_h untouched by mode 2');
  assert.equal(folds, 1);
});

test('title adapter: Restart 예 -> RestartQ 예 -> RestartSaved message; cursors open on 아니오 (_isYesNoLSel 0)', () => {
  const calls = [];
  const adapters = createRoP3HostAdapters({
    session: { titleActivate: (t) => calls.push(t), titleHasSave: () => true, titleOnPhase: () => {},
      titleReadData: () => ({ hasKg: true, floor: 0, roomTitle: 'R', charName: 'C', timeText: '01:02:03' }) },
    publish: () => {},
  });
  const title = adapters.title;
  title.mount();
  assert.equal(title.handleKey('OK'), 'title-to-menu');
  title.handleKey('OK');
  assert.equal(title.status().phase, 'start');
  for (let i = 0; i < 5 && title.status().startSel !== 0; i += 1) title.handleKey('up');
  title.handleKey('OK');
  assert.equal(title.status().confirmKind, 'restart');
  assert.equal(title.plan().kind, 'rop3-start-restart', 'StartMenu_RenderCommon plan');
  assert.equal(title.handleKey('OK'), 'confirm-back', 'RestartMenu opens on 아니오 (@0x8c588 strb #0)');
  title.handleKey('OK');
  assert.equal(title.status().confirmKind, 'restart');
  title.handleKey('left');
  assert.equal(title.handleKey('OK'), 'confirm:restartQ', 'RestartMenu 예 -> RestartQ_OnMsgOpen');
  assert.equal(title.plan().kind, 'rop3-start-restartQ');
  title.handleKey('left');
  assert.equal(title.handleKey('OK'), 'message:restartSaved');
  assert.deepEqual(calls, ['confirm:restart:save'], '[P3-C26] RestartQ 예 = loadDataType(2) BEFORE the card (@0x8f2e0 < @0x8f2e8)');
  assert.equal(title.plan().kind, 'rop3-start-restartSaved');
  assert.equal(title.handleKey('OK'), 'confirm-restart-yes', 'RestartSaved key -> lw3');
  assert.deepEqual(calls, ['confirm:restart:save', 'confirm:restart:yes']);
  title.openMainMenu();
  assert.equal(title.status().phase, 'menu', 'lw5 lands on the MAIN MENU');
});

test('start-confirm plans: native geometry (RenderCommon, RestartQ, OK pops, read-data panel)', () => {
  const texts = (bank, id) => `${bank}:${id}`;
  const L = { CX: 120, CY: 200, W: 240, H: 400 };
  const cont = describeRoP3StartConfirmDraw({ kind: 'continue', yesNoSel: 1, texts, readData: { hasKg: true, floor: 3, roomTitle: 'Hall', charName: 'Kim', timeText: '00:10:05' }, lcd: L });
  const byText = (plan, t) => plan.draws.find((d) => d.text === t);
  assert.deepEqual([byText(cont, '- 5:2').x, byText(cont, '- 5:2').y], [L.CX - 0x2e, L.CY - 0x44], 'drawSubTitle(Text(5,2), CX-0x2e) @0x8ea74');
  assert.equal(byText(cont, '5:7').y, L.CY + 0x16, 'body 7 at CY+0x16');
  assert.deepEqual([byText(cont, '0:0').x, byText(cont, '0:0').y], [L.CX - 0x28, L.CY + 0x53]);
  assert.equal(byText(cont, '0:0').selected, true, '_isYesNoLSel 1: 예 selected');
  assert.equal(byText(cont, '3F Hall').x, L.CX + 3);
  assert.equal(byText(cont, '00:10:05').x, L.CX + 0x23);
  const q = describeRoP3StartConfirmDraw({ kind: 'restartQ', yesNoSel: 0, texts, lcd: L });
  assert.equal(byText(q, '5:11').y, L.CY - 5);
  assert.equal(byText(q, '0:1').x, L.CX + 0x32);
  assert.equal(byText(q, '0:1').selected, true);
  const ic = describeRoP3StartConfirmDraw({ kind: 'initComp', texts, lcd: L });
  assert.equal(byText(ic, '5:9').y, L.CY - 0xf);
  assert.equal(byText(ic, '0:25').y, L.CY + 0x41);
  const rs = describeRoP3StartConfirmDraw({ kind: 'restartSaved', texts, lcd: L });
  assert.equal(byText(rs, '5:12').y, L.CY - 7);
  const none = describeRoP3StartConfirmDraw({ kind: 'gameinit', texts, readData: { hasKg: false }, lcd: L });
  assert.ok(byText(none, '5:42') && byText(none, '5:43') && byText(none, '5:44'), 'no kg_h: Text(5,0x2a..0x2c)');
  assert.equal(rop3TimeToChar(3723999), '01:02:03');
  assert.deepEqual([0, 6, 7, 4].map(rop3ReadDataFloorLabel), ['B1', 'Park', '??', '4F']);
});

test('native: confirm cursors + screens (words)', () => {
  assert.equal(u32(0x8c458) >>> 0, 0xe3a03001, 'ContinueMenu _isYesNoLSel = 1');
  for (const va of [0x8c3c0, 0x8c4f0, 0x8c588]) assert.equal(u32(va), 0xe3a03000, `@0x${va.toString(16)} _isYesNoLSel = 0`);
  assert.equal(branchTarget(0x8eae4), 0x6f1bc, 'RenderCommon drawYesNoPop');
  assert.equal(u32(0x8eab0), 0xe2861053, 'yes/no row CY+0x53');
  assert.equal(u32(0x8eab4), 0xe2866016, 'body CY+0x16');
  assert.equal(u32(0x8e480), 0xe3a0100c, 'RestartSaved body Text(5,0xc)');
  assert.equal(u32(0x8e3d8), 0xe3a01009, 'InitComp body Text(5,9)');
  assert.equal(branchTarget(0x8e41c), 0x6f294, 'InitComp drawOkPop');
});

test('[P3-C25] confirm bodies draw every HF_DrawTextAnchorH2 line at the native wrap; subtitles start at x (TS-05)', () => {
  // MainMenu_drawYesNoPop @0x6f1bc / MainMenu_drawOkPop @0x6f294 wrap + HF_DrawTextAnchorH2 words:
  assert.equal(u32(0x6f1ec), 0xe353060f, 'cmp r3,#0xf00000');
  assert.equal(u32(0x6f1f0), 0xd24aa014, 'suble sl,sl,#0x14 (W<=240 -> 220)');
  assert.equal(u32(0x6f204), 0xc3a0a0dc, 'movgt sl,#0xdc (220)');
  assert.equal(u32(0x6f248), 0xe3a04001, 'drawYesNoPop anchor = 1');
  assert.equal(u32(0x6f254), 0xe58d4010, 'str r4,[sp,#0x10]');
  assert.equal(branchTarget(0x6f25c), 0x67d78, 'bl HF_DrawTextAnchorH2');
  assert.equal(u32(0x6f2f8), 0xe3a0a001, 'drawOkPop anchor = 1');
  assert.equal(branchTarget(0x6f330), 0x67d78, 'bl HF_DrawTextAnchorH2');
  assert.equal(u32(0x67f48), 0xe353003b, 'HF_DrawTextAnchorH2: cmp r3,#0x3b (\';\' break)');
  assert.equal(u32(0x6810c), 0xe2833005, 'HF_DrawTextAnchorH2: add r3,r3,#5 (11+5 = 16 px pitch)');
  // MainMenu_drawSubTitle @0x6eb4c:
  assert.equal(u32(0x6eba0), 0xe3a0c000, 'drawSubTitle anchor = 0');
  assert.equal(branchTarget(0x6ebb8), 0x68afc, 'bl HF_DrawTextAnchorH');
  assert.equal(u32(0x68b54), 0xe3a03ffa, 'HF_DrawTextAnchorH: mov r3,#0x3e8 (width 1000)');

  const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
  const font = createBitmapFont(JSON.parse(read('public/assets3/font-glyphs.json')));
  const content = JSON.parse(read('public/assets3/content.json'));
  const entries = (name) => content.textBanks[name].entries ?? content.textBanks[name];
  const texts = (b, id) => entries(b === 5 ? 't/T_MAINM' : 't/T_SYS')[id] ?? null;
  const assets = { font: { font, layout: layoutRoP3Text, drawPage: drawRoP3Page } };

  const capture = (drawOp) => {
    const lit = new Set();
    const ctx = {
      globalAlpha: 1,
      fillStyle: '#000',
      fillRect(x, y, w, h) {
        const x0 = Math.max(0, x | 0); const x1 = Math.min(240, (x + w) | 0);
        const y0 = Math.max(0, y | 0); const y1 = Math.min(400, (y + h) | 0);
        for (let py = y0; py < y1; py += 1) {
          for (let px = x0; px < x1; px += 1) lit.add(py * 240 + px);
        }
      },
    };
    const audit = paintRoP3Plan(ctx, { kind: 'probe', draws: [drawOp] }, assets);
    const sorted = [...lit].sort((a, b) => a - b);
    const sha = createHash('sha256').update(sorted.join(',')).digest('hex');
    return { audit, sorted, count: sorted.length, sha };
  };

  // Unicorn HF_DrawTextAnchorH2(lcd, 120, y, 220, text, 0, 0, len, 1) pixel digests:
  const bodyVectors = [
    ['restart', 2, 749, '5d60931d83dc5036c65fc986b40b6750fe2f285b4723df6880a7f30c1c3a55ca'],
    ['continue', 2, 765, '2e5afe821aa643efa7ad2e7e0064b1f9b891b495ba6fbbfc9c259ab9a0c38164'],
    ['gameinit', 2, 880, '4cbe71417c3eb45271383c35fdfc4783cc1c0b66ca33992dd44ee91d4cf3caf7'],
    ['restartQ', 3, 1230, 'e294e1fb1a0dfc5667d9b0d551cf1b65aec9d42bb6daa7be557f046c81dae36a'],
    ['restartSaved', 1, 212, 'e779ce177495b18badc3fd34f1000cae00bbbf17f015023e00dc7fa512be26f8'],
    ['initComp', 1, 416, '49340bc4524d0761aeab10e704646b86c4cf03f7c52be165ba7aa11ba9bab974'],
  ];
  for (const [kind, lines, count, sha] of bodyVectors) {
    const plan = describeRoP3StartConfirmDraw({ kind, texts, readData: { hasKg: false } });
    const body = plan.draws.find((d) => d.kind === 'text-outline' && Number.isInteger(d.wrap));
    assert.ok(body, `${kind}: body op exists`);
    assert.equal(body.wrap, 220, `${kind}: wrap width 220`);
    const res = capture(body);
    assert.deepEqual(res.audit.textLines, [lines], `${kind}: line count`);
    assert.equal(res.count, count, `${kind}: lit pixel count`);
    assert.equal(res.sha, sha, `${kind}: Unicorn lit-pixel set sha256`);
  }

  // Unicorn HF_DrawTextAnchorH(lcd, 74, 132, "- "+T_MAINM[sub], len, 0) pixel digests:
  const subVectors = [
    ['restart', 159, 'b0afe5970281ca974d625e99c7f0b21ef845766356c095d81970f55987614302'],
    ['continue', 159, '429bfbe467146139c94b491db567fb9666d0f1f1b2abbcab94f690c8614636e3'],
    ['gameinit', 187, '857b0bb51e7b37cbd594534d6b727b91176156f8d92d80adf684c132ad55e3f2'],
  ];
  for (const [kind, count, sha] of subVectors) {
    const plan = describeRoP3StartConfirmDraw({ kind, texts, readData: { hasKg: false } });
    const sub = plan.draws.find((d) => d.kind === 'text-outline' && d.mode === 0);
    assert.ok(sub, `${kind}: subtitle op exists`);
    assert.deepEqual([sub.x, sub.y], [74, 132], `${kind}: subtitle origin (CX-0x2e, CY-0x44)`);
    const res = capture(sub);
    assert.equal(res.count, count, `${kind}: subtitle lit pixel count`);
    assert.equal(res.sha, sha, `${kind}: subtitle Unicorn sha256`);
    assert.equal(Math.min(...res.sorted.map((v) => v % 240)), 75, `${kind}: subtitle starts at x (TS-05)`);
  }
});

/* ======================= 5. app wiring (source pins) ===================== */

test('app: gameinit, restart landing, lw5 hand-offs, timer lanes and the playtime clock are wired', () => {
  assert.match(appSrc, /target === 'confirm:restart:save' \|\| target === 'confirm:gameinit:save'\) \{[\s\S]{0,200}rop3RunDriver\.prepare\(/);
  assert.match(appSrc, /target === 'confirm:gameinit:yes'\) \{ void startRoP3Run\('gameinit'\)/);
  assert.match(appSrc, /if \(options\?\.full === false\) \{ importRoP3RunRecord\(decoded, \{ full: false \}\); return; \}/,
    'mode 2 never lands on the saved map');
  assert.match(appSrc, /rop3ReturnToMainMenu\('lw5:op28'\)/);
  assert.match(appSrc, /rop3ReturnToMainMenu\('lw5:quit'\)/);
  assert.match(appSrc, /if \(rop3ConsumeMainMenuHandoff\(\)\) return;/);
  assert.match(appSrc, /timerLimitMs: remaining\(chapter\)/, 'dg_u+0x03 = getTimerLimit (remaining)');
  assert.match(appSrc, /rTimerLimitMs: remaining\(r\)/);
  // [rop3-parity-title-menu] the slice is one MyTimer period: 50 ms on the
  // menu rate (MyTimer_setFrameRateMenu @0x7e934) and 1000/_iOptionSpeed[cell 6]
  // once GameFrame_SetElementFunc @0x503b8 applies the default rate
  // (MyTimer_setFrameRate @0x7e8d4) — still folded before the QuickSave write.
  // [rop3-parity-minigames] GameFrame_PlaytimeStart/Pause (@0x4fd30/@0x4fc94)
  // read MC_knlCurrentTime: the fold is the slice's REAL whole ms (the pump
  // period is only the no-pump fallback). Move back means a frame-counted clock.
  assert.match(appSrc, /rop3PlaytimeSlice\(playMs\); \/\/ before the QuickSave write/);
  assert.match(appSrc, /typeof rop3PlayWallPendingMs === 'number' \? rop3PlayWallPendingMs : rop3FramePeriodMs/);
  assert.match(appSrc, /playtimeStartRoP3\(rop3PlayClock\); \/\/ LoadFrame lw3/);
  assert.match(appSrc, /foldPlaytimeForSave\(\) \{/);
});

test('pump cadence: one native one-shot deadline with the timerLoop 10 ms early window, re-armed from the frame start', () => {
  // [SB-03/P3-C37] Native, read directly: timerCB @0x7ea48 stores the frame
  // start BEFORE Process+Render (`strd r0,r1,[r3]` @0x7ea64) and tail-branches
  // to MyTimer_setTimerAfterPaint @0x7e94c (@0x7eaac), which computes
  // elapsed = now - frameStart (ldrd @0x7e968), remaining = period - elapsed
  // (ldrd period @0x7e974) with a 10 ms floor (cmp @0x7e9b0, mov #0xa
  // @0x7e9b8): the cadence is anchored to the actual frame start. The period
  // itself is the 64-bit integer divide 1000/fps (@0x7e8d4 mov r0,#0x3e8; bl
  // divide @0x7e8e0; strd @0x7e8e4) — the port's Math.trunc matches.
  assert.equal(u32(0x7ea64), 0xe1c300f0, 'strd frame-start @0x7ea64');
  assert.equal(branchTarget(0x7eaac), 0x7e94c, 'timerCB tails to setTimerAfterPaint');
  assert.equal(u32(0x7e968), 0xe1c360d0, 'ldrd frame-start @0x7e968');
  assert.equal(u32(0x7e974), 0xe1c360d8, 'ldrd period @0x7e974');
  assert.equal(u32(0x7e9b0), 0xe356000a, 'cmp remaining,#0xa (10 ms floor)');
  assert.equal(u32(0x7e9b8), 0xe3a0600a, 'mov r6,#0xa (floor value)');
  assert.equal(u32(0x7e8d4), 0xe3a00ffa, 'mov r0,#0x3e8 (1000) @0x7e8d4');
  assert.equal(branchTarget(0x7e8e0), 0x9ccc8, '64-bit divide @0x7e8e0');
  assert.equal(u32(0x7e8e4), 0xe1c400f8, 'strd period @0x7e8e4');
  // [P3-S21-12] MIDASKernelManager::timerLoop @0x9a7c0: the 10 ms slack
  // (`mov r6,#0xa` @0x9a7d4) is ADDED to the current time (@0x9a810-@0x9a81c)
  // and the deadline test dispatches only when now+10 > deadline STRICTLY
  // (`cmp r0,r2; bhi 0x9a820` @0x9a8f4-@0x9a8f8).
  assert.equal(u32(0x9a7d4), 0xe3a0600a, 'timerLoop slack = 10 ms @0x9a7d4');
  assert.equal(u32(0x9a8f4), 0xe1500002, 'cmp now+10, deadline @0x9a8f4');
  assert.equal(branchTarget(0x9a8f8), 0x9a820, 'strict bhi dispatches @0x9a8f8');
  // Default speed: _iOptionSpeed cell 4 = 19 fps -> period 52 ms. On a 60 Hz
  // display the 10 ms early window permits a 50 ms steady cadence instead of
  // 66.7 ms. The initial 10 ms start/show arm is due at the first 16.7 ms poll.
  const period = Math.trunc(1000 / 19);
  assert.equal(period, 52);
  const run = (useSlack) => {
    let deadline = 10; let slices = 0; let first = null;
    for (let i = 0; i < 600; i += 1) { // 600 rAF at 60 Hz ~ 10 s
      const now = (i * 1000) / 60;
      if ((useSlack ? now + 10 : now) > deadline) {
        if (first === null) first = now;
        slices += 1;
        deadline = now + Math.max(period, 10); // timerCB re-arms from this frame's start
      }
    }
    return { slices, first };
  };
  const exact = run(false);
  assert.equal(exact.first, 1000 / 60, 'initial 10 ms arm is due at the first 16.7 ms poll even without slack');
  assert.equal(exact.slices, 150, 'without slack, subsequent 52 ms arms wait for the 66.7 ms poll');
  const native = run(true);
  assert.equal(native.first, 1000 / 60, 'MyTimer_setTimer @0x7ea1c starts with 10 ms');
  assert.equal(native.slices, 200, 'native slack: 20 callbacks per second after the 10 ms boundary arm');
  // The production start/show arms are checked below; a fixture's defensive
  // unarmed fallback is not evidence for MyTimer_setTimer.
  assert.match(appSrc, /const mainFrameDue = \(now \+ 10\) > pumpState\._hostPumpDeadline;/,
    'strict now+10 > deadline (timerLoop @0x9a8f4-@0x9a8f8)');
  // [S18-01] MyTimer_setTimerAfterPaint @0x7e94c measures the finish clock at
  // 0x7e954 and computes max(10, period - (finish-start)); MC_knlSetTimer
  // @0x9392c then samples MIDASKernelManager::currentTime AGAIN and adds the
  // delay (@0x9393c/@0x93950), so the deadline uses the second arm sample.
  assert.match(appSrc, /pumpState\._hostPumpDeadline = armNow \+ Math\.max\(10, rop3FramePeriodMs - elapsed\);/,
    'the next deadline is the second currentTime sample + max(10, period - measured cost)');
  assert.ok(appSrc.includes('rop3FramePeriodMs = Math.trunc(1000 / fps);'),
    'the period stays the native integer divide (no un-truncated fast clock)');
});

test('[P3-S21-12] timer start / show arms 10 ms deadline (MyTimer_setTimer @0x7ea1c/0x7ea2c)', () => {
  // 0x7ea1c mov r2, #10
  // 0x7ea2c bl MC_knlStartTimer
  // 0x7ea38 b MyTimer_setFrameRateMenu (20fps, 50ms)
  assert.equal(u32(0x7ea1c), 0xe3a0200a, 'mov r2, #10 @0x7ea1c (initial delay 10ms)');
  assert.equal(branchTarget(0x7ea2c), 0x26fe4, 'bl MC_knlStartTimer @0x7ea2c');
  assert.equal(branchTarget(0x7ea38), 0x7e934, 'b MyTimer_setFrameRateMenu @0x7ea38');
  assert.match(appSrc, /rop3\.session\._hostPumpDeadline = showNow \+ 10;/, 'MainFrame_ShowNotify MyTimer_setTimer arms initial 10 ms deadline');
  // [S18-02] The arm lives in the same wall domain timerLoop compares against.
  assert.match(appSrc, /rop3\.session\._hostPumpDeadline = \(typeof rop3WallNow === 'function' \? rop3WallNow\(\) : Date\.now\(\)\) \+ 10;/, 'startRoP3 arms initial 10 ms deadline on the wall clock');
});

test('app D-6: the pack-3 keydown listener unlocks audio first (keyboard-only players)', () => {
  const at = appSrc.indexOf("// ------------------- keyboard routing (native keypad aliases) ------------");
  assert.ok(at > 0, 'pack-3 keyboard routing block found');
  const block = appSrc.slice(at, at + 900);
  assert.match(block, /document\.addEventListener\('keydown'[\s\S]*rop3Host\.audio\.noteGesture\(\)/);
});

/* ============ 6. timer +0x29, checkpoint timers, mission queue ============ */

test('native: MissionData push/pop + drawPop state machine words', () => {
  assert.equal(branchTarget(0x4edd4), 0x34338, 'setMissionSwitch pushes BEFORE the bit write');
  assert.equal(branchTarget(0x4ee1c), 0x34338, '19-all cascade pushes 0x13 (no already-set test)');
  assert.equal(branchTarget(0x6e674), 0x349e0, 'MainFrame_Render -> MissionData_drawPop every frame');
  assert.equal(u32(0x34b6c), 0xe3a02011, 'state 1 holds frames 0..0x11');
  assert.equal(u32(0x3498c), 0xe3a02014, '20-slot queue (memset 0x14)');
  assert.equal(branchTarget(0x34c34), 0x3495c, 'queue empty after state 1 -> MissionData_Init, state 3');
});

test('mission queue: push order, 2+18+1 frames per toast, swap state for a second id, slide-out', () => {
  const g = { swMissionBytes: [0, 0, 0] };
  assert.equal(setMissionSwitchRoP3(g, 3, 1), true);
  assert.equal(setMissionSwitchRoP3(g, 3, 1), false, 'already set: early return, no push');
  setMissionSwitchRoP3(g, 7, 1);
  assert.deepEqual(g.missionPushLog, [3, 7]);
  const q = createRoP3MissionPop();
  for (const id of g.missionPushLog) pushRoP3MissionPop(q, id);
  const frames = [];
  for (let i = 0; i < 60; i += 1) frames.push(stepRoP3MissionPop(q, 240));
  const states = frames.map((f) => (f ? `${f.state}:${f.id}` : '-'));
  assert.deepEqual(states.slice(0, 2), ['0:3', '0:3'], 'slide-in 2 frames');
  assert.deepEqual([frames[0].x, frames[1].x], [249, 246]);
  assert.equal(states.slice(2, 20).every((v) => v === '1:3'), true, '18 held frames');
  // MissionData_drawPop @0x34b94 draws drawBase BEFORE @0x34bac pops the next
  // id, so the state-2 swap frame still paints the OLD id (S06-04).
  assert.equal(states[20], '2:3', 'swap frame still draws the old id');
  assert.equal(states.slice(21, 39).every((v) => v === '1:7'), true);
  assert.equal(states[39], '3:7', 'slide-out frame');
  assert.equal(frames[39].x, 244);
  assert.equal(states[40], '-', 'idle');
  const all = { swMissionBytes: [0xff, 0xff, 0x07] }; // 0..0x12 set
  setMissionSwitchRoP3(all, 0x13, 0); // value != 1 path: push, write, cascade
  assert.deepEqual(all.missionPushLog, [0x13, 0x13]);
});

test('VM: op101 / ending cascade go through GameData_setMissionSwitch (push log)', () => {
  const s = navSession();
  s.execute({ id: 0, pc: 0 }, { opcode: 101, operands: [2], offset: 0 });
  assert.deepEqual(s.game.missionPushLog, [2]);
});

test('native: setSelectSwitch (158,1) -> mission 13 tail words', () => {
  assert.equal(u32(0x4ee7c), 0xe3550001, 'cmp r5,#1');
  assert.equal(u32(0x4ee80), 0x0354009e, 'cmpeq r4,#0x9e');
  assert.equal(u32(0x4ee84), 0x0a000000, 'beq the mission arm');
  assert.equal(u32(0x4ee8c), 0xe3a0000d, 'mov r0,#13');
  assert.equal(u32(0x4ee90), 0xe3a01001, 'mov r1,#1');
  assert.equal(branchTarget(0x4ee98), 0x4eda4, 'b GameData_setMissionSwitch');
});

test('VM: op104 (158,1) and the scene-76 row-2 commit go through GameData_setMissionSwitch (push log)', () => {
  const s = navSession();
  s.execute({ id: 0, pc: 0 }, { opcode: 104, operands: [39, 2, 1], offset: 0 });
  assert.deepEqual(s.game.missionPushLog, [13]);
  assert.equal(getSwitchMissionRop3(s.game, 13), 1);
  const c = navSession();
  c.execute({ id: 0, pc: 0 }, { opcode: 89, operands: [10, 1, 104, 105, 106, 107, 39], offset: 0 });
  assert.equal(c.wait, 'select');
  c.moveSelectCursor(2 - c.select.selected);
  c.beginSelectConfirm(2, c.select.id);
  assert.deepEqual(c.game.missionPushLog, [13]);
  assert.equal(getSwitchMissionRop3(c.game, 13), 1);
});

test('GameFrame+0x29: TimerOn style / RTimerOn 1, sticky through TimerOff, zeroed by initDGameData', () => {
  const s = navSession();
  s.execute({ id: 0, pc: 0 }, { opcode: 31, operands: [10, 0, 1], offset: 0 });
  assert.equal(s.game.timerFlag29, 1);
  s.execute({ id: 0, pc: 0 }, { opcode: 31, operands: [0, 0, 0], offset: 0 }); // TimerOff
  assert.equal(s.game.timerFlag29, 1, 'TimerOff/TimerInit never clear +0x29');
  s.execute({ id: 0, pc: 0 }, { opcode: 31, operands: [10, 0, 0], offset: 0 });
  assert.equal(s.game.timerFlag29, 0, 'style 0');
  s.execute({ id: 0, pc: 0 }, { opcode: 33, operands: [5, 0], offset: 0 });
  assert.equal(s.game.timerFlag29, 1, 'RTimerOn stores 1');
  s.tick(50);
  s.resetRoP3Run();
  assert.equal(s.game.timerFlag29, 0);
});

test('checkpoint3: timer lanes are the REMAINING time; R timer needs +0x49 on import', () => {
  const s = navSession();
  s.execute({ id: 0, pc: 0 }, { opcode: 31, operands: [100, 0, 1], offset: 0 });
  s.tick(50);
  s.game.timer2.elapsedMs = 30000;
  s.game.itemSlots = [];
  const cp = exportRoP3Checkpoint(s);
  assert.equal(cp.timerLimitMs, 70000, 'getTimerLimit = limit - elapsed');
  assert.equal(cp.timerVisible, 1);
  assert.equal(cp.chapterTimerOn, 0);
  const n = navSession();
  importRoP3Checkpoint(n, { ...cp, mapId: 1, rTimerLimitMs: 5000 });
  assert.equal(n.game.timer2.limitMs, 70000);
  assert.equal(n.game.timer2.paused, true);
  assert.equal(n.game.rTimer.limitMs, 0, 'loadRTimer: +0x49 clear -> RTimerInit');
});

test('app: start-menu init loads the saved run RAM, read-data seam, show re-stamp, mission pop slice', () => {
  assert.match(appSrc, /titleStartMenuInit\(\) \{/);
  assert.match(appSrc, /applyProfileSave\(g, rop3\.session\.profile, peek\.profile, \{ full: true \}\)/);
  assert.match(appSrc, /titleReadData\(\) \{/);
  assert.match(appSrc, /GameFrame_ShowNotify @0x50154/);
  assert.match(appSrc, /playtimePauseRoP3\(rop3PlayClock, rop3\.session\.game, 0\)/);
  assert.match(appSrc, /rop3MissionPopSlice\(\); \/\/ MissionData_drawPop/);
  assert.match(appSrc, /timerVisible: g\.timerFlag29 \? 1 : 0/);
});

test('run driver [P3-C35]: modes 0/3 and the mode-1 fallback open the run with the stored coll items (loadItemData + initItemData before the trio)', async () => {
  const storage = memStorage();
  const runKey = 'roomofprey3.save.run';
  const hex = (b) => Array.from(b, (v) => v.toString(16).padStart(2, '0')).join('');
  const unhex = (s) => Uint8Array.from(s.match(/../g), (h) => Number.parseInt(h, 16));
  const live = { itemSlots: [12, 34] }; // the previous run's RAM bag
  const profile = { ...defaultProfileSave(), selectSwitchBytes: new Array(0x47).fill(0), keywordSwitchBytes: new Array(0x35).fill(0),
    showCharBytes: [0, 0, 0, 0], miniMapBytes: new Array(6).fill(0), padC9: 0 };
  const session = {
    titleOnPhase: () => {},
    installFreshRunBag: (slots) => { live.itemSlots = [...slots]; },
    saveGameState: () => ({ game: { ...decodeRunSave(new Uint8Array(RUN_SAVE_BYTES)) }, profile: { ...profile }, item: { itemSlots: live.itemSlots } }),
    foldPlaytimeForSave: () => {},
  };
  const errs = [];
  const saves = createRoP3SavesAdapter({ storage, session, publish: (k, v) => { if (k === 'rop3SaveError') errs.push(v); } });
  const driver = createRoP3RunDriver({ session, saves, resetRun: () => { live.itemSlots = []; }, newGame: () => ({ mapId: 0 }) });
  const seed = (env) => storage.setItem(runKey, JSON.stringify({ format: 'roomofprey3-native-save-v1', savedAtMs: 1, ...env }));
  const kgHex = hex(encodeProfileSave(defaultProfileSave()));
  const stored = () => decodeItemSave(unhex(JSON.parse(storage.getItem(runKey)).it_e)).itemSlots;
  // Unicorn loadDataType(0): stored [a6,05,a9,20,a7] -> bag [a6,a9,a7]; writes dg_u, kg_h, it_e.
  seed({ kg_h: kgHex, dg_u: hex(new Uint8Array(RUN_SAVE_BYTES)), it_e: hex(encodeItemSave({ itemSlots: [0xa6, 0x05, 0xa9, 0x20, 0xa7] })) });
  await driver.start('new');
  assert.deepEqual(driver.order(), ['title-exit', 'reset:wipe-meta', 'seed:coll-bag', 'write:kg+dg+it', 'new']);
  assert.deepEqual(live.itemSlots, [166, 169, 167]);
  assert.deepEqual(stored(), [166, 169, 167], 'the fresh trio saved the seeded bag');
  await driver.start('gameinit'); // mode 3 = the mode-0 chain
  assert.deepEqual(live.itemSlots, [166, 169, 167]);
  // Unicorn loadDataType(1) with it_e + kg_h but no dg_u: isLoadGDExist false -> mode 0 -> [a8,a6].
  seed({ kg_h: kgHex, it_e: hex(encodeItemSave({ itemSlots: [0xa8, 0x11, 0xa6] })) });
  await driver.start('continue');
  assert.deepEqual(driver.order(), ['title-exit', 'continue:no-save->mode0', 'reset:wipe-meta', 'seed:coll-bag', 'write:kg+dg+it', 'new']);
  assert.deepEqual(live.itemSlots, [168, 166]);
  // No record: Item_createItem — an empty bag, and the trio is still written.
  storage.removeItem(runKey);
  live.itemSlots = [12];
  await driver.start('new');
  assert.deepEqual(live.itemSlots, []);
  assert.deepEqual(stored(), []);
  assert.deepEqual(errs, []);
  // The seeded key arms and passes the special-route gate (useItemIdEq 166: 37C9/69C9/109C9/155C9).
  const map = { id: 0, imageId: 0, doors: [], conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 0, hex: '' }] },
    functions: { count: 0, chunks: [] }, strings: { count: 0, entries: [] } };
  const s = new RoP3GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(0);
  s.game.itemSlots = [166, 169, 167];
  s.confirmItemUseSlot(0);
  assert.equal(s.evaluateCondition({ kind: 'cond', code: 12, operands: Uint8Array.from([166]), offset: 0 }, 0), true);
});

test('app seam [P3-C35]: installFreshRunBag copies the stored coll items, import landing filters 166..169', () => {
  const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
  let method = null;
  function walk(node) {
    if (!node?.type) return;
    if (node.type === 'VariableDeclarator' && node.id?.name === 'rop3Session') {
      for (const p of node.init.properties) {
        if (p.key?.name === 'installFreshRunBag') method = appSrc.slice(...p.range);
      }
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value?.type) walk(value);
    }
  }
  walk(parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
  assert.ok(method, 'installFreshRunBag in rop3Session');
  const ctx = vm.createContext({ rop3: { session: { game: { itemSlots: [1] } } } });
  vm.runInContext(`globalThis.s = {${method}};`, ctx);
  ctx.s.installFreshRunBag([166, 169]);
  assert.deepEqual([...ctx.rop3.session.game.itemSlots], [166, 169]);
  ctx.s.installFreshRunBag(null);
  assert.deepEqual([...ctx.rop3.session.game.itemSlots], []);
  assert.match(appSrc, /if \(Array\.isArray\(raw\)\) g\.itemSlots = raw\.filter\(\(t\) => isCollItemRop3\(t\)\);/);
  const imp = appSrc.slice(appSrc.indexOf('function importRoP3RunRecord'), appSrc.indexOf('// ================= RO P3 SHELL'));
  assert.doesNotMatch(imp, /0xa8/, 'no hand-typed coll range is left in the landing');
});

test('[P3-C26] native: loadDataType runs before the result card opens; the card key is lw3 only', () => {
  assert.equal(branchTarget(0x8f2e0), LOAD_DATA_TYPE, 'RestartQ 예: bl GameData_loadDataType(2) @0x8f2e0');
  assert.equal(branchTarget(0x8f2e8), 0x8e280, '... then b RestartSaved_OnMsgOpen @0x8f2e8');
  assert.equal(branchTarget(0x8f1dc), LOAD_DATA_TYPE, 'GameInit 예: bl GameData_loadDataType(3) @0x8f1dc');
  assert.equal(branchTarget(0x8f1e4), 0x8e1ec, '... then b InitComp_OnMsgOpen @0x8f1e4');
  assert.equal(u32(0x8e340), 0xe3a00003, 'InitComp_KeyPressed: mov r0,#3 @0x8e340');
  assert.equal(branchTarget(0x8e348), SET_LOAD_WHAT, 'InitComp_KeyPressed: b LoadFrame_setLoadWhat @0x8e348');
  assert.equal(u32(0x8e378), 0xe3a00003, 'RestartSaved_KeyPressed: mov r0,#3 @0x8e378');
  assert.equal(branchTarget(0x8e380), SET_LOAD_WHAT, 'RestartSaved_KeyPressed: b LoadFrame_setLoadWhat @0x8e380');
});

test('[P3-C26] title adapter: GameInit 예 calls confirm:gameinit:save before InitComp; a refused prepare returns to the start menu', () => {
  const calls = [];
  const title = createRoP3HostAdapters({
    session: {
      titleActivate: (t) => calls.push(t),
      titleHasSave: () => true,
      titleOnPhase() {},
      titleReadData: () => ({ hasKg: false }),
    },
    publish: () => {},
  }).title;
  title.mount();
  title.handleKey('OK');
  title.handleKey('OK');
  while (title.status().startSel !== 4) title.handleKey('down');
  title.handleKey('OK');
  assert.equal(title.status().confirmKind, 'gameinit');
  title.handleKey('left');
  assert.equal(title.handleKey('OK'), 'message:initComp');
  assert.deepEqual(calls, ['confirm:gameinit:save'], 'GameInit 예 persists before InitComp opens');
  assert.equal(title.handleKey('OK'), 'confirm-gameinit');
  assert.deepEqual(calls, ['confirm:gameinit:save', 'confirm:gameinit:yes']);

  const refused = createRoP3HostAdapters({
    session: {
      titleActivate: (t) => { if (t.endsWith(':save')) throw new Error('corrupt store'); },
      titleHasSave: () => true,
      titleOnPhase() {},
      titleReadData: () => ({ hasKg: false }),
    },
    publish: () => {},
  }).title;
  refused.mount();
  refused.handleKey('OK');
  refused.handleKey('OK');
  while (refused.status().startSel !== 4) refused.handleKey('down');
  refused.handleKey('OK');
  refused.handleKey('left');
  assert.equal(refused.handleKey('OK'), 'confirm-seam-refused');
  assert.equal(refused.status().phase, 'start');
  assert.equal(refused.status().seamBlocked, true);
});

test('[P3-C26] run driver: prepare() persists loadDataType(2|3); start() after it is lw3 only', async () => {
  const base = memStorage();
  let writes = 0;
  const counted = {
    getItem: (k) => base.getItem(k),
    setItem: (k, v) => { writes += 1; base.setItem(k, v); },
    removeItem: (k) => base.removeItem(k),
  };
  const runKey = 'roomofprey3.save.run';
  const hex = (b) => Array.from(b, (v) => v.toString(16).padStart(2, '0')).join('');
  const unhex = (s) => Uint8Array.from(s.match(/../g), (h) => Number.parseInt(h, 16));
  const live = { itemSlots: [12, 34] };
  const profile = {
    ...defaultProfileSave(), selectSwitchBytes: new Array(0x47).fill(0), keywordSwitchBytes: new Array(0x35).fill(0),
    showCharBytes: [0, 0, 0, 0], miniMapBytes: new Array(6).fill(0), padC9: 0,
  };
  const session = {
    titleOnPhase: () => {},
    installFreshRunBag: (slots) => { live.itemSlots = [...slots]; },
    installRunSave: (decoded) => { live.itemSlots = decoded.item.itemSlots.filter((t) => isCollItemRop3(t)); },
    saveGameState: () => ({ game: { ...decodeRunSave(new Uint8Array(RUN_SAVE_BYTES)) }, profile: { ...profile }, item: { itemSlots: live.itemSlots } }),
    foldPlaytimeForSave: () => {},
  };
  const saves = createRoP3SavesAdapter({ storage: counted, session, publish: () => {} });
  const calls = [];
  const driver = createRoP3RunDriver({
    session,
    saves,
    resetRun: () => { calls.push('reset'); live.itemSlots = []; },
    dgReinit: () => { calls.push('dgReinit'); },
    newGame: () => { calls.push('opening'); return { mapId: 0 }; },
  });
  const seed = (env) => base.setItem(runKey, JSON.stringify({ format: 'roomofprey3-native-save-v1', savedAtMs: 1, ...env }));
  const dgOld = hex(encodeRunSave({ ...decodeRunSave(new Uint8Array(RUN_SAVE_BYTES)), mapId: 9 }));
  const itOld = hex(encodeItemSave({ itemSlots: [0xa6, 0x05] }));

  // gameinit (mode 3): prepare() runs reset + coll-bag seed + fresh trio write BEFORE the card key
  seed({ kg_h: 'ab'.repeat(PROFILE_SAVE_BYTES), dg_u: dgOld, it_e: itOld });
  writes = 0;
  driver.prepare('gameinit');
  assert.deepEqual(driver.order(), ['reset:wipe-meta', 'seed:coll-bag', 'write:kg+dg+it']);
  assert.equal(writes, 1, 'loadDataType(3) persisted before InitComp opens');
  const storedGi = JSON.parse(base.getItem(runKey));
  assert.notEqual(storedGi.kg_h, 'ab'.repeat(PROFILE_SAVE_BYTES), 'kg_h wiped and rewritten');
  assert.equal(decodeRunSave(unhex(storedGi.dg_u)).mapId, 0, 'dg_u reset to map 0');
  assert.deepEqual(decodeItemSave(unhex(storedGi.it_e)).itemSlots, [166], 'coll item 166 preserved');
  assert.equal(createRoP3SavesAdapter({ storage: counted, session, publish: () => {} }).hasRunSave(), true);
  await driver.start('gameinit');
  assert.deepEqual(driver.order(), ['reset:wipe-meta', 'seed:coll-bag', 'write:kg+dg+it', 'title-exit', 'new']);
  assert.equal(writes, 1, 'InitComp key performs lw3 only — no second write');
  assert.deepEqual(calls, ['reset', 'opening']);

  // restart (mode 2): prepare() runs dgReinit + loadRun(full:false) + write(withKg:false) BEFORE the card key
  const kgSeed = hex(encodeProfileSave(defaultProfileSave()));
  seed({ kg_h: kgSeed, dg_u: dgOld, it_e: itOld });
  writes = 0;
  calls.length = 0;
  driver.prepare('restart');
  assert.deepEqual(driver.order(), ['dg-reinit', 'loadRun:restart', 'write:dg+it']);
  assert.equal(writes, 1, 'loadDataType(2) persisted before RestartSaved opens');
  const storedRs = JSON.parse(base.getItem(runKey));
  assert.equal(storedRs.kg_h, kgSeed, 'mode 2 keeps kg_h byte-identical');
  assert.deepEqual(decodeItemSave(unhex(storedRs.it_e)).itemSlots, [166]);
  assert.equal(decodeRunSave(unhex(storedRs.dg_u)).mapId, 0, 'dg_u reset from map 9 to map 0');
  await driver.start('restart');
  assert.deepEqual(driver.order(), ['dg-reinit', 'loadRun:restart', 'write:dg+it', 'title-exit', 'new']);
  assert.equal(writes, 1, 'RestartSaved key performs lw3 only — no second write');
  assert.deepEqual(calls, ['dgReinit', 'opening']);

  // fail closed when no stored run exists
  base.removeItem(runKey);
  assert.throws(() => driver.prepare('restart'), /no stored run/);
  assert.equal(driver.prepared(), null);

  // legacy start('gameinit') without prepare() still runs the full chain
  await driver.start('gameinit');
  assert.deepEqual(driver.order().slice(0, 2), ['title-exit', 'reset:wipe-meta']);
});

test('[P3-C49] title adapter: entering Start observes start; CLR from Start observes start-cancel then menu', () => {
  const phases = [];
  const title = createRoP3HostAdapters({
    session: {
      titleActivate: () => {},
      titleHasSave: () => false,
      titleOnPhase: (ph) => phases.push(ph),
      titleReadData: () => ({ hasKg: false }),
    },
    publish: () => {},
  }).title;
  title.mount();
  assert.deepEqual(phases, ['title']);
  title.handleKey('OK');
  assert.deepEqual(phases, ['title', 'menu']);
  title.handleKey('OK');
  assert.deepEqual(phases, ['title', 'menu', 'start']);
  assert.equal(title.handleKey('CLR'), 'dismiss');
  assert.deepEqual(phases, ['title', 'menu', 'start', 'start-cancel', 'menu']);
});

test('[SB-13: TS-21 / back tap / touch SFX] StartMenu_KeyPressed drops CLR on a moving paper; act 15000 is -16; touch moves play SM_PlayEff(0,0)', async () => {
  const phases = []; const sfx = []; let ready = false;
  const layouts = loadTouchLayouts(JSON.parse(fs.readFileSync(new URL('../public/assets3/shell-records.json', import.meta.url), 'utf8')));
  const title = createRoP3HostAdapters({
    session: { titleActivate: () => {}, titleHasSave: () => false, titleOnPhase: (ph) => phases.push(ph),
      titleReadData: () => ({ hasKg: false }), titleTouchSfx: (id) => sfx.push(id) },
    titleNative: { paint() {}, key: () => 'menu', paintMenu() {}, resetMenu() {}, paintStart() {}, openStart() {}, startMoved() {}, startReady: () => ready },
    touch: () => layouts, publish: () => {},
  }).title;
  title.mount();
  title.handleKey('OK'); // Title_KeyPressed (native seam returns 'menu') -> main menu
  const r1 = ROP3_MAINMENU_ROWS[1].rect;
  // MainMenu_Render 0x70edc consumes the point after the paint, not at DOWN.
  assert.equal(title.handlePointer(r1.x + 38, r1.y + 13), 'touch-pending');
  assert.equal(title.status().menuSel, 0);
  await title.tick();
  assert.equal(title.status().menuSel, 1);
  assert.deepEqual(sfx, [0], 'MainMenu_checkTouchPoint SM_PlayEff(0,0) @0x70b78');
  title.handleKey('up');
  assert.deepEqual(sfx, [0], 'key moves are silent (no SM_PlayEff caller in the key arms)');
  title.handleKey('OK'); // row 0 -> StartMenu_OnMsgOpen(1)
  assert.equal(phases.at(-1), 'start');
  assert.equal(title.handleKey('CLR'), 'paper-moving', 'StartMenu_KeyPressed @0x8ee40-@0x8ee50: isMovingPaperMot first');
  assert.equal(phases.at(-1), 'start', 'no loaded-BGM restore, no MainMenu_OnMsgOpen(0)');
  assert.equal(title.handlePointer(118, 229), 'touch-pending', 'StartMenu_Render @0x8ebd8 retains the point while paperMot != 0x11');
  assert.equal(title.status().startSel, 0);
  await title.tick();
  assert.equal(title.status().startSel, 0, 'a blocked render does not consume the point');
  ready = true;
  await title.tick();
  assert.equal(title.status().startSel, 2, 'row 2 (act 15003), cursor 0 -> 2');
  assert.deepEqual(sfx, [0, 0], 'StartMenu_checkTouchPoint SM_PlayEff(0,0) @0x8eb7c');
  assert.equal(title.handlePointer(215, 111), 'touch-pending', 'act 15000 waits for the render tail');
  await title.tick();
  assert.deepEqual(phases.slice(-2), ['start-cancel', 'menu'], 'the -16 arm: loaded-BGM restore, then MainMenu_OnMsgOpen(0)');
  assert.deepEqual(sfx, [0, 0], 'the back tap plays nothing');
  title.handleKey('OK'); // main cursor survived (MainMenu_OnMsgOpen(0) skips initVal) -> start again
  assert.equal(phases.at(-1), 'start');
  assert.equal(title.handleKey('CLR'), 'dismiss', 'settled paper: CLR runs the -16 arm');
  assert.deepEqual(phases.slice(-2), ['start-cancel', 'menu']);
});
