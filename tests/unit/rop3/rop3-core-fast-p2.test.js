// Consolidated unit suite (9 source files): tests/unit/rop3/rop3-core-fast-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP3_PACK } from '../../../src/game/registry.js';
import { BGM_ID_MAX, BGM_SCENE_DEFAULT, bgmSrc, createRoP3AudioAdapter, resolveSceneMusic, SFX_ID_MAX } from '../../../src/packs/rop3/application/audio-policy.js';
import { diffRoP3Checkpoint, driftLineForRoP3, exportRoP3Checkpoint, importRoP3Checkpoint, ROP3_CHECKPOINT_EXCLUDED } from '../../../src/packs/rop3/domain/checkpoint.js';
import { FUNCTION_WIDTHS_ROP3 } from '../../../src/packs/rop3/domain/opcode.js';
import { setActiveRoP3PatchPolicy, STRICT_ROP3_PATCH_POLICY } from '../../../src/packs/rop3/domain/patches/policy.js';
import { decodeProfileSave, decodeRoP3CheckpointLanes, encodeItemSave, encodeProfileSave, encodeRoP3CheckpointLanes, encodeRunSave, incSaveCntRoP3, ITEM_SAVE_BYTES, PROFILE_SAVE_BYTES, PROFILE_SAVE_FIELDS, RECORD_NAMES, ROP3_CHECKPOINT_KIND, ROP3_CHECKPOINT_VERSION, ROP3_SAVED_LANE_BY_NAME, ROP3_SAVED_LANE_COUNT, ROP3_SAVED_LANES, RUN_SAVE_BYTES, RUN_SAVE_FIELDS } from '../../../src/packs/rop3/domain/saves.js';
import { getSwitchEventRop3, ROP3_SAVE_BANK_WIDTHS, setRoP3SaveBankByte } from '../../../src/packs/rop3/domain/state.js';
import { RoP3GameSession } from '../../../src/packs/rop3/application/vm.js';
import { createRoP3CreditsState, describeRoP3CreditsDraw, paintRoP3CreditsPlan } from '../../../src/packs/rop3/presentation/render/credits.js';
import { describeChapterClock, describeHudTitleBannerDraw, paintChapterClock, paintRoP3HudTitleBanner } from '../../../src/packs/rop3/presentation/render/hud.js';
import * as rop3Hud from '../../../src/packs/rop3/presentation/render/hud.js';
import { describeRoP3MissionPopDraw, paintRoP3MissionPop } from '../../../src/packs/rop3/presentation/render/mission-popup.js';
import { createRoP3OptState, describeRoP3OptSub, ROP3_OPT_TEXT } from '../../../src/packs/rop3/presentation/render/option-menu.js';
import { rop3BlendTableValue as blendTable, rop3Expand565 } from '../../../src/packs/rop3/presentation/render/prim565.js';
import { planRoomSprites3 } from '../../../src/packs/rop3/presentation/render/room.js';
import { describeRoP3SelectDraw, paintRoP3SelectPlan, ROP3_PAINT, rop3ClockGate, rop3SelectGeometry } from '../../../src/packs/rop3/presentation/render/select.js';
import { drawRoP3Page, drawRoP3PageAligned, layoutRoP3Text } from '../../../src/packs/rop3/presentation/render/text.js';
import { paintRoP3TimerHud, planRoP3TimerHud, ROP3_TIMER_HUD, rop3ClockDigits } from '../../../src/packs/rop3/presentation/render/timer-hud.js';
import { rop3ClockStripRead } from '../../../src/packs/rop3/domain/clock-strip.js';
import { describeRoP3TitleDraw, paintRoP3TitlePlan, titleKeyPress } from '../../../src/packs/rop3/presentation/render/title.js';
import { getCell3, getMaxFrame3, parseSpriteRecord3 } from '../../../src/packs/rop3/domain/data/sprites.js';
import { applyProfileSave, createRoP3SavesAdapter, projectProfileSave } from '../../../src/packs/rop3/presentation/ui/saves.js';
import { assertAlpha255 } from '../../../src/platform/primitives/alpha-domains.js';
import { createBitmapFont } from '../../../src/platform/classic/font.js';
import { loadWorld, newSession } from '../../fixtures/rop3-routes/lib.mjs';
import { cases as rop3Cases } from '../../headless/rop3-cases.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop3-options-sound-rows-faithful.test.js ---
await __suiteDescribe("rop3-options-sound-rows-faithful", async () => {
/** S06-07 — the Android sound-options rows use uniform CY-12+22*i pitch in onoff mode.
 *
 *  MainFrame_Initialize @0x6e680 sets _isSndVolOnOffMode to 1.
 *  OptSndMenu_Render @0x5810c: 0x58304..0x58330 tests _isSndVolOnOffMode and
 *  places row i at CY-12+22*i when 1. The gapped ladder (CY+0x26, CY+0x3c)
 *  belongs only to the unused slider mode (onoff=0) and the speed page.
 *  In game (dy=0), labels sit at Y=188/210/232; out of game (dy=-12) at 176/198/220.
 */


const LCD = { CX: 120, CY: 200, W: 240, H: 400 };
const text = (id) => `T:${id}`;

function soundRows(inGame, onoff = 1) {
  const st = createRoP3OptState({ inGame, onoff });
  st.page = 'snd';
  return describeRoP3OptSub({ st, paperMot: 0x0e, maxFrame: () => 3, lcd: LCD, text });
}

test('S06-07: Android sound labels and checkboxes use uniform CY-12+22*i pitch in onoff mode', () => {
  for (const [inGame, expected] of [[true, [188, 210, 232]], [false, [176, 198, 220]]]) {
    const draws = soundRows(inGame, 1);
    const ids = [ROP3_OPT_TEXT.snd.rows, ROP3_OPT_TEXT.snd.rows + 1, ROP3_OPT_TEXT.snd.rows + 2];
    const labels = ids.map((id) => draws.find((d) => d.kind === 'hftext' && d.text === `T:${id}`));
    assert.deepEqual(labels.map((d) => d.y), expected, `sound labels inGame=${inGame} onoff=1`);
    // the checkboxes and cursor ride the same row origins (y-3 / y-6)
    const borders = draws.filter((d) => d.kind === 'border').map((d) => d.y);
    assert.deepEqual(borders, expected.map((y) => y - 3), `checkbox rows inGame=${inGame}`);
    const cursor = draws.find((d) => d.kind === 'sprite' && d.slot === 0);
    assert.equal(cursor.y, expected[0] - 6, `row cursor inGame=${inGame}`);
  }
});

test('S06-07: unused volume slider branch (onoff=0) retains the gapped ladder', () => {
  for (const [inGame, expected] of [[true, [188, 238, 260]], [false, [176, 226, 248]]]) {
    const draws = soundRows(inGame, 0);
    const ids = [ROP3_OPT_TEXT.snd.rows, ROP3_OPT_TEXT.snd.rows + 1, ROP3_OPT_TEXT.snd.rows + 2];
    const labels = ids.map((id) => draws.find((d) => d.kind === 'hftext' && d.text === `T:${id}`));
    assert.deepEqual(labels.map((d) => d.y), expected, `sound labels inGame=${inGame} onoff=0`);
  }
});

test('the speed page keeps the gapped ladder', () => {
  for (const [inGame, expected] of [[true, [188, 238, 260]], [false, [176, 226, 248]]]) {
    const st = createRoP3OptState({ inGame });
    st.page = 'spd';
    const draws = describeRoP3OptSub({ st, paperMot: 0x0e, maxFrame: () => 3, lcd: LCD, text });
    const ids = [ROP3_OPT_TEXT.spd.rows, ROP3_OPT_TEXT.spd.rows + 1, ROP3_OPT_TEXT.spd.rows + 2];
    const labels = ids.map((id) => draws.find((d) => d.kind === 'hftext' && d.text === `T:${id}`));
    assert.deepEqual(labels.map((d) => d.y), expected, `speed labels inGame=${inGame}`);
  }
});
});

// --- tests/rop3-room-sprite-pool.test.js ---
await __suiteDescribe("rop3-room-sprite-pool", async () => {
/** RoP3 sprite-resource pool — Objects_loadObject @0x84334 /
 *  Objects_setMotion @0x83694 / Objects_drawObject @0x83abc.
 *
 *  Native model: the map's `spriteResources` list becomes a table of
 *  0x48-byte slots (id at slot+0, kind-3 frame byte at slot+0x44). A kind-3
 *  placement DRAWS the slot whose id matches the placement's resource id
 *  (value scan @0x83ce8-@0x83d34) and advances that slot's cell
 *  (@0x83d94/@0x83dd0). Objects_setMotion, however, clears the slot numbered
 *  by the PLACEMENT ordinal stored at descriptor+8 (@0x836f8, count check
 *  @0x836fc-@0x83704, clear @0x8375c-@0x83764) — the original's pool-index
 *  confusion. The port reproduces it (ORIGINAL-BUG P3-S03-01).
 *
 *  Shipped room 9 (`mf/FILE_M_09`): spriteResources [56..68,70], placement 1 is
 *  resource 68 (NO_68) in pool slot 12. Re-issuing its one-shot action 1
 *  (maxFrame 49) must leave the drawn cell at 49 and clear slot 1 (resource
 *  57) instead.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', name), 'utf8'));

function pack() {
  const maps = readJson('maps.json').maps;
  const sprites = readJson('sprites.json');
  const manifest = readJson('manifest.json');
  const defs = new Map((sprites.sprites || [])
    .filter((s) => s.kind === 'definition')
    .map((s) => [s.name, Uint8Array.from(Buffer.from(s.payloadHex, 'hex'))]));
  const images = new Map(manifest.images.map((i) => [i.id, i]));
  const records = new Map(manifest.records.map((r) => [r.name, r]));
  const containerChildren = (name) => (records.get(name)?.imageIds ?? []).map((id) => {
    const img = images.get(id);
    return img ? { width: img.width, height: img.height, id } : null;
  }).filter(Boolean);
  return { maps, defs, containerChildren };
}

function roomSession(mapId, roomId = mapId) {
  const { maps } = pack();
  const room = {
    ...maps[mapId], id: mapId, roomId,
    conditions: { count: 0, chunks: [] },
    functions: { count: 0, chunks: [] },
    strings: { count: 0, entries: [] },
  };
  const session = new RoP3GameSession({
    maps: [room], sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  session.enterMap(mapId);
  return { session, room };
}

/** The live painter's planner call (boot.js planRoomObjects) minus the canvas. */
function planner({ session, room }, { defs, containerChildren }, motionStates) {
  return (advance, only) => planRoomSprites3(room, {
    parseDefinition: (name) => defs.get(name) ?? null,
    containerChildren,
    motionStates,
    advance,
    frameCount: 0,
    objectMotion: (kind, i) => session.game.objMotion?.[`${kind}:${i}`] ?? null,
    objectShown: (kind, i) => session.game.objShow?.[`${kind}:${i}`] !== false,
    advanceOnly: new Set(only),
    sharedSpriteCell: true,
    spritePool: session.game.spritePool,
  });
}

test('[P3-S03-01] setMotion clears the sprite pool slot numbered by the PLACEMENT, not the drawn resource slot', () => {
  const { session, room } = roomSession(9);
  const p = pack();
  assert.deepEqual(session.game.spritePool.ids, [56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 70],
    'Objects_loadObject @0x84794: one 0x48 slot per spriteResources entry, in list order');
  assert.equal(room.sprites[1].resourceId, 68, 'placement 1 is NO_68');
  assert.equal(session.game.spritePool.ids.indexOf(68), 12, 'NO_68 sits in pool slot 12');

  const motionStates = new Map();
  const plan = planner({ session, room }, p, motionStates);

  // SCR_M_17 f2: the entry action 1 with hold 0 plays once to maxFrame 49.
  session._objSetMotion3(3, 1, 1, 0);
  let drawn = null;
  for (let frame = 0; frame < 60; frame += 1) {
    drawn = (plan(true, ['3:1']).find((x) => x.key === 'sp:1:68') ?? {}).drawnCell ?? null;
  }
  assert.equal(drawn, 49, 'Objects_drawObject steps +0x44 to maxFrame 49, then freezes (hold 0 -> 0xFF)');
  assert.equal(session.game.spritePool.cells[12], 49, 'the kind-3 frame lives on the drawn resource slot');
  assert.equal(motionStates.get('sp:1:68').hold, 0xff, 'the play-once hold froze');

  // Put a distinguishable value in the slot the PLACEMENT index names
  // (slot 1 = resource 57, drawn by placement 4).
  session.game.spritePool.cells[1] = 7;

  // Re-issue the same action 1 hold 0 (the shipped repeat of `27 03 01 01 00`).
  session._objSetMotion3(3, 1, 1, 0);
  const after = plan(true, ['3:1']).find((x) => x.key === 'sp:1:68');
  assert.equal(after.drawnCell, 49,
    'Objects_setMotion @0x8375c clears pool[placement 1] (resource 57), so NO_68 keeps its frozen cell 49');
  assert.equal(session.game.spritePool.cells[1], 0,
    'the cleared slot is the one numbered by the placement index (@0x836f8 ldrsb [desc+8])');
  assert.equal(session.game.spritePool.cells[12], 49,
    'the drawn resource slot (68) is NOT the target of the reset');

  // Frame 2 after the refresh: still frozen at 49 (base restart would be 1).
  const again = plan(true, ['3:1']).find((x) => x.key === 'sp:1:68');
  assert.equal(again.drawnCell, 49, 'the frozen frame stays 49 on later frames');
});

test('[P3-S03-07] the loader resets land before the first draw, so two placements of one resource draw consecutive cells', () => {
  // Room 101 (`mf/FILE_M_101`, the scene's room byte): spriteResources
  // [9,10,11,12,13]; placements 5 and 3 both use resource 12 (NO_242). The
  // native loader (GameData_setNorObjectIdx @0x4ec90 -> Objects_setMotion(3,i,
  // action,1) @0x4ecf8) clears every pool slot before Map_drawMap, so the
  // first drawn frame paints cells 0 and 1 (Objects_drawObject increments the
  // shared slot per drawn placement, @0x83d94/@0x83dd0), then 2 and 3.
  const { session, room } = roomSession(29, 101);
  assert.equal(room.sprites[3].resourceId, 12, 'placement 3 uses resource 12');
  assert.equal(room.sprites[5].resourceId, 12, 'placement 5 uses resource 12');

  const motionStates = new Map();
  const plan = planner({ session, room }, pack(), motionStates);
  const drawOrder = ['3:3', '3:5'];
  const drawn = plan(true, drawOrder)
    .filter((p) => p.key === 'sp:3:12' || p.key === 'sp:5:12')
    .map((p) => [p.key, p.drawnCell]);
  assert.deepEqual(drawn, [['sp:5:12', 0], ['sp:3:12', 1]],
    'first frame: Y-sorted placement 5 (y 78) draws cell 0, placement 3 (y 179) draws cell 1');
  const second = plan(true, drawOrder)
    .filter((p) => p.key === 'sp:3:12' || p.key === 'sp:5:12')
    .map((p) => p.drawnCell);
  assert.deepEqual(second, [2, 3], 'next frame continues 2 and 3 (no per-placement cell zeroing)');
  assert.deepEqual(session.game.spritePool.ids, [9, 10, 11, 12, 13], 'the pool is the map spriteResources list');
  assert.equal(session.game.spritePool.cells[3], 4, 'the shared pool slot advanced by both draws');
});
});

// --- tests/rop3-save-audio-twin.test.js ---
await __suiteDescribe("rop3-save-audio-twin", async () => {
/** Pack-3 twins of the pack-2/4 save+audio claims (WAVE twin job, owns this file only).
 *
 *  Every test below asserts something TRUE about pack 3 that packs 2 and 4
 *  already assert about themselves, but pack 3 had no equivalent assertion
 *  for. All Green by design: each pins committed behaviour (ids, opcode
 *  numbers, byte lengths, hashes, counts). No browser, no images.
 *
 *  Twins and their oracles:
 *   1. run-envelope shape        <- rop4-save-host "keys and formats" +
 *      rop2-save-inventory envelope halves ("at"/"ia" hex lengths)
 *   2. profile envelope + default<- rop4-save-host fresh-profile row +
 *      rop2-saves-profile defaults (RoP1 shape rejected there; native o_g
 *      11 B excluded here by browser-local policy, saves.js:191-195)
 *   3. hasRunSave triple gate    <- rop2-save-inventory "title probe refuses
 *      a bag-less envelope"
 *   4. published load strings    <- rop2-save-inventory 'full:508B' pin
 *   5. audio corpus tallies      <- rop2-audio corpus walk (475/1579/63) +
 *      rop4-audio 1462/4966 operand census; op28 count (26) is new anywhere
 *   6. scene-music histogram     <- rop2-audio 156-scene histogram pin
 *   7. sync-BGM / settle-blocked <- rop2-audiored adapter race pin
 *   8. title-BGM case registered <- rop2-audiored case-registry pin
 */


const here = path.dirname(fileURLToPath(__TESTS_URL));
const TALLIES = JSON.parse(
  fs.readFileSync(path.join(here, 'fixtures', 'rop3-save-audio', 'tallies.json'), 'utf8'),
);
const mapsJson = JSON.parse(
  fs.readFileSync(path.join(here, '..', 'public', 'assets3', 'maps.json'), 'utf8'),
);

/* ------------------------------------------------- samples (codec needs full rows) -- */

function sampleGame() {
  const bank = (n, seed) => Array.from({ length: n }, (_, i) => (i * 7 + seed) % 256);
  return {
    timerVisible: 1, rTimerVisible: 0, chapterTimerOn: 1,
    timerLimitMs: 3_600_000, rTimerLimitMs: -1000,
    analogKey0: [0, 4, 9, 2],
    isMiniMapOn: 1, mapId: 23, miniMapIdx: 5, heroChar: 2,
    tickTime: -1, tickEvtNum: 40,
    timeCharCurIdx: 1, timeTimeCurIdx: 7, goalIdx: -1,
    charHp: [50, 3, 7, 12, 0],
    switchCharBytes: bank(4, 1), passCharBytes: bank(4, 2),
    swEventBytes: bank(0x5e, 3), swSituBytes: bank(8, 4), eachMapSituBytes: bank(7, 5),
    norObjBytes: bank(0x114, 6), doorBytes: bank(0x45, 7), doorExistBytes: bank(0x45, 8),
    topObjBytes: bank(0x45, 9), topObjMotBytes: bank(0x8a, 10), parObjBytes: bank(0x23, 11),
    zoneObjBytes: bank(0x98, 12),
    timelineBytes: new Array(0x84).fill(0xff).map((v, i) => (i % 11 === 0 ? 3 : v)),
    timelineCharBytes: bank(4, 14),
    itemSlots: [1, 5, -90, 0],
  };
}

function sampleProfile() {
  const bank = (n, seed) => Array.from({ length: n }, (_, i) => (i * 5 + seed) % 256);
  return {
    clearCnt: 1, saveCnt: 9, invenCnt: 12, timeLCnt: 3, compPercent: 44,
    rankFlag: 1, rankFrameTimeMs: 1234567890123,
    endSwitchBytes: [0b10101010, 0xff, 0x01, 0x2a],
    missionSwitchBytes: bank(3, 1), listUpCharBytes: bank(4, 2),
    profileSwitchBytes: bank(0x1a, 3),
    playTimeMs: 54321, rankTimeMs: 999999999,
    selectSwitchBytes: bank(0x47, 4),
    keywordSwitchBytes: bank(0x35, 5),
    showCharBytes: bank(4, 6), miniMapBytes: bank(6, 7),
    padC9: 0,
  };
}

function fakeStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

function makeSession() {
  const game = { ...sampleGame(), mapId: 23, itemSlots: [1, -90, 7] };
  const profile = { ...sampleProfile() };
  return {
    game,
    profile,
    installed: [],
    saveGameState() {
      return { game: this.game, profile: this.profile, item: { itemSlots: this.game.itemSlots } };
    },
    installRunSave(decoded, opts) { this.installed.push({ decoded, opts }); },
    // [p3-G3] no-incsavecnt-on-save: saveType(0) @0x4f180 runs GameData_incSaveCnt
    // @0x4f0fc BEFORE the trio; the adapter requires the seam (fail-closed).
    // game.saveCnt is the live cell (state3.js kg_h+0x01 lane list) — the
    // profile.saveCnt seed here is the projection's OUTPUT, never its input.
    incSaveCnt() { return incSaveCntRoP3(this.game); },
  };
}

/* ------------------------------------------- 1. run-envelope on-disk shape -- */

test('twin: saveRun envelope is format+triple-halves, exact hex lengths, no option lane', () => {
  const session = makeSession();
  const storage = fakeStorage();
  const published = {};
  const adapter = createRoP3SavesAdapter({
    storage, session, publish: (k, v) => { published[k] = String(v); },
  });
  assert.equal(adapter.saveRun(), true);
  const env = JSON.parse(storage.data['roomofprey3.save.run']);
  // Twin of rop4-save-host "run checkpoint carries no option lane".
  assert.deepEqual(Object.keys(env).sort(), ['dg_u', 'format', 'it_e', 'kg_h', 'savedAtMs']);
  assert.equal(env.format, 'roomofprey3-native-save-v1'); // src/packs/rop3/presentation/ui/saves.js:39,129
  assert.equal(env.kg_h.length, PROFILE_SAVE_BYTES * 2); // 202 B -> 404 hex
  assert.equal(env.dg_u.length, RUN_SAVE_BYTES * 2); // 1099 B -> 2198 hex
  assert.equal(env.it_e.length, ITEM_SAVE_BYTES * 2); // 32 B -> 64 hex
  assert.equal(published.rop3SaveStored, '202+1099+32B@roomofprey3.save.run');
  assert.equal(adapter.envelopeKeys.runKey, ROP3_PACK.storage.savePrefix + 'run');
});

/* --------------------------------- 2. profile envelope, version, defaults -- */

test('twin: profile envelope carries format+version; foreign/corrupt falls back to the native default row', () => {
  const storage = fakeStorage();
  const adapter = createRoP3SavesAdapter({ storage, publish: () => {} });
  assert.ok(adapter.saveProfile({ options: [1, 1, 1, 4, 0, 1, 0], endings: [1, 2, 3, 4] }));
  const env = JSON.parse(storage.data['roomofprey3.profile']);
  assert.equal(env.format, ROP3_PACK.storage.profileFormat); // 'roomofprey3-profile-v1'
  assert.equal(env.format, 'roomofprey3-profile-v1');
  assert.equal(env.version, 1);
  assert.deepEqual(env.options, [1, 1, 1, 4, 0, 1, 0]);
  assert.deepEqual(env.endings, [1, 2, 3, 4]);
  assert.deepEqual(adapter.loadProfile(), { options: [1, 1, 1, 4, 0, 1, 0], endings: [1, 2, 3, 4], via: 'profile' });

  // Twin of rop4-save-host "foreign pack envelope refused": a foreign or
  // corrupt profile never throws — it falls back to the native default row.
  const foreign = fakeStorage({
    'roomofprey3.profile': JSON.stringify({ ...env, format: 'roomofprey2-native-save-v1' }),
  });
  const fb = createRoP3SavesAdapter({ storage: foreign, publish: () => {} }).loadProfile();
  assert.equal(fb.via, 'default');
  assert.deepEqual(fb.options, [5, 1, 1, 4, 0, 1, 0]); // src/packs/rop3/presentation/ui/saves.js:100
  const corrupt = fakeStorage({ 'roomofprey3.profile': '{not json' });
  assert.equal(createRoP3SavesAdapter({ storage: corrupt, publish: () => {} }).loadProfile().via, 'default');
});

/* ------------------------------------------------- 3. hasRunSave triple gate -- */

test('twin: hasRunSave refuses a trio with ANY short half (the bag-less title probe)', () => {
  const session = makeSession();
  const good = fakeStorage();
  createRoP3SavesAdapter({ storage: good, session, publish: () => {} }).saveRun();
  const env = JSON.parse(good.data['roomofprey3.save.run']);
  const mk = (patch) => fakeStorage({
    'roomofprey3.save.run': JSON.stringify({ ...env, ...patch }),
  });
  assert.equal(createRoP3SavesAdapter({ storage: good }).hasRunSave(), true);
  // Twin of rop2-save-inventory "title probe refuses a bag-less envelope".
  assert.equal(
    createRoP3SavesAdapter({ storage: mk({ it_e: env.it_e.slice(0, 8) }) }).hasRunSave(),
    false, 'short it_e offers no Continue',
  );
  assert.equal(
    createRoP3SavesAdapter({ storage: mk({ kg_h: env.kg_h.slice(0, 8) }) }).hasRunSave(),
    false, 'short kg_h offers no Continue',
  );
  assert.equal(
    createRoP3SavesAdapter({ storage: mk({ dg_u: env.dg_u.slice(0, 8) }) }).hasRunSave(),
    false, 'short dg_u offers no Continue',
  );
  assert.deepEqual({ ...RECORD_NAMES }, { kg: 'kg_h', dg: 'dg_u', it: 'it_e' });
});

/* -------------------------------------------------- 4. published load strings -- */

test('twin: loadRun publishes full:/restart:1099B (the 508B-class pin)', () => {
  const session = makeSession();
  const storage = fakeStorage();
  const published = {};
  const adapter = createRoP3SavesAdapter({
    storage, session, publish: (k, v) => { published[k] = String(v); },
  });
  assert.equal(adapter.saveRun(), true);
  assert.ok(adapter.loadRun({ full: true }));
  // Twin of rop2-save-inventory 'full:508B': the run byte count rides the string.
  assert.equal(published.rop3SaveLoaded, `full:${RUN_SAVE_BYTES}B`);
  assert.equal(published.rop3SaveLoaded, 'full:1099B');
  assert.ok(adapter.loadRun({ full: false }));
  assert.equal(published.rop3SaveLoaded, 'restart:1099B');
});

/* --------------------------------------------------- 5. audio corpus tallies -- */

function walkPack3Audio() {
  const widths = FUNCTION_WIDTHS_ROP3;
  let chunks = 0;
  let c91 = 0;
  let c92 = 0;
  let c28 = 0;
  const h91 = {};
  const h92 = {};
  for (let i = 0; i < mapsJson.scenes.length; i += 1) {
    for (const ch of mapsJson.scenes[i].functions?.chunks ?? []) {
      chunks += 1;
      const bytes = Buffer.from(ch.hex, 'hex');
      let p = 0;
      while (p < bytes.length) {
        const op = bytes[p];
        p += 1;
        const w = widths[op];
        const ops = bytes.slice(p, p + w);
        p += w;
        if (op === 91) {
          c91 += 1;
          const v = ops[0] > 127 ? ops[0] - 256 : ops[0];
          h91[v] = (h91[v] || 0) + 1;
        } else if (op === 92) {
          c92 += 1;
          h92[ops[0]] = (h92[ops[0]] || 0) + 1;
        } else if (op === 28) {
          c28 += 1;
        }
      }
    }
  }
  return { chunks, c91, c92, c28, h91, h92 };
}

test('twin: corpus tallies 865 op91 + 2341 op92 + 26 op28 over 3774 chunks, all in bounds', () => {
  // Twin of rop2-audio corpus walk (475/1579/63) and rop4-audio 1462/4966.
  // The op28 release count (26) is pinned nowhere else.
  assert.equal(mapsJson.scenes.length, 221);
  assert.equal(mapsJson.scenes.length, TALLIES.pack3.scenes);
  const { chunks, c91, c92, c28, h91, h92 } = walkPack3Audio();
  assert.equal(chunks, 3774);
  assert.equal(c91, 865);
  assert.equal(c92, 2341);
  assert.equal(c28, 26);
  assert.equal(TALLIES.pack3.c28, 26);
  // Every op91 operand is a mode (-1 stop, 100 scene-default) or a track.
  for (const v of Object.keys(h91).map(Number)) {
    assert.ok(v === -1 || v === BGM_SCENE_DEFAULT || (v >= 0 && v <= BGM_ID_MAX),
      `op91 operand ${v} outside {-1, 0..15, 100}`);
  }
  // Every op92 operand is a served effect.
  for (const v of Object.keys(h92).map(Number)) {
    assert.ok(v >= 0 && v <= SFX_ID_MAX, `op92 operand ${v} outside 0..32`);
  }
  assert.deepEqual(h91, Object.fromEntries(
    Object.entries(TALLIES.pack3.h91).map(([k, v]) => [Number(k), v]),
  ));
  assert.deepEqual(h92, Object.fromEntries(
    Object.entries(TALLIES.pack3.h92).map(([k, v]) => [Number(k), v]),
  ));
  // The signed split the reducer depends on: 374 stops, 10 restores.
  assert.equal(h91[-1], 374);
  assert.equal(h91[100], 10);
  // SFX 27/30 served but never referenced; everything else 0..32 is.
  assert.deepEqual(
    [...Array(33).keys()].filter((u) => !(u in h92)),
    [27, 30],
  );
  assert.equal(h92[7], 507, 'most frequent scripted cue');
});

/* ------------------------------------------------- 6. scene-music histogram -- */

test('twin: scene-header music distribution over 221 scenes, every default resolves', () => {
  // Twin of rop2-audio "156 banks" histogram pin.
  const hist = {};
  for (const sc of mapsJson.scenes) hist[sc.header.music] = (hist[sc.header.music] || 0) + 1;
  assert.deepEqual(hist, Object.fromEntries(
    Object.entries(TALLIES.pack3.musicHist).map(([k, v]) => [Number(k), v]),
  ));
  assert.deepEqual(hist, {
    0: 10, 1: 11, 2: 5, 3: 6, 4: 1, 5: 20,
    8: 12, 9: 11, 12: 47, 14: 1, 255: 97,
  });
  // 97 silent scenes; the loudest default is 12 (47 scenes); 6/7/10/11/13/15
  // never default but all resolve through the scripted op91 stream (twin test 5).
  for (const value of Object.keys(hist).map(Number)) {
    if (value === 255) continue;
    const { trackId } = resolveSceneMusic(value);
    assert.ok(trackId !== null && trackId <= BGM_ID_MAX, `scene default ${value} resolves`);
    assert.ok(bgmSrc(trackId).endsWith('.ogg'));
  }
});

/* --------------------------------------- 7. sync-BGM / settle-blocked gap -- */

test('twin: adapter publishes BGM synchronously but blocked only on promise settle', async () => {
  // Twin of rop2-audiored claim 3, proved against the real pack-3 adapter
  // with a deferred play() promise (no browser).
  const published = Object.create(null);
  let settle;
  const gate = new Promise((resolve, reject) => { settle = { resolve, reject }; });
  const adapter = createRoP3AudioAdapter({
    publish: (key, value) => { published[key] = String(value); },
    createPlayer: () => ({ loop: false, play: () => gate, pause() {} }),
  });
  adapter.mount();
  adapter.handle({ type: 'map', music: 5 });
  assert.equal(published.rop3AudioBgm, 'bgm:5', 'BGM intent published synchronously');
  assert.equal(
    published.rop3AudioBlocked ?? null, null,
    'blocked is NOT published synchronously — the settle race window',
  );
  settle.resolve();
  await gate.then(() => null, () => null);
  await new Promise((r) => { setTimeout(r, 0); });
  assert.equal(published.rop3AudioBlocked, '0', 'promise resolve settles the marker to 0');
});

test('twin: a rejected play() settles the marker to 1 (still loud, still gated)', async () => {
  const published = Object.create(null);
  const adapter = createRoP3AudioAdapter({
    publish: (key, value) => { published[key] = String(value); },
    createPlayer: () => ({
      loop: false,
      play: () => Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' })),
      pause() {},
    }),
  });
  adapter.mount();
  adapter.handle({ type: 'map', music: 1 });
  assert.equal(published.rop3AudioBgm, 'bgm:1', 'bgm intent published even when blocked');
  await new Promise((r) => { setTimeout(r, 25); });
  assert.equal(published.rop3AudioBlocked, '1', 'autoplay block settles the marker to 1');
  assert.equal(adapter.noteGesture(), true, 'gesture retries the blocked BGM through the direct-play path');
});

/* -------------------------------------------- 8. title-BGM case registered -- */

test('twin: rop3-title-bgm is registered as the pack-3 browser-live audio case', () => {
  // Twin of rop2-audiored claim 1. The browser run itself stays in the
  // headless lane (never executed here); this pins the registration only.
  const c = rop3Cases.find((entry) => entry.id === 'rop3-title-bgm');
  assert.ok(c, 'case present in the committed registry');
  assert.equal(c.layer, 'browser-live', 'browser-live layer');
  assert.ok(c.tags.includes('rop3'), 'rop3 tag');
  assert.ok(c.tags.includes('audio'), 'audio tag');
  assert.ok(
    String(c.run).includes("st.audioBgm === 'bgm:0'"),
    'poll still requires bgm:0 (title BGM track 0)',
  );
});
});

// --- tests/rop3-save-lanes-built.test.js ---
await __suiteDescribe("rop3-save-lanes-built", async () => {
/** Pack-3 save lanes BUILT: the 24 native fields ride the VM checkpoint (D1-D9).
 *
 * The defects `tests/rop3-save-seam-faithful.test.js` pinned green were: the
 * port zeroed analogKey0 (D1), doorBytes/doorExistBytes (D2),
 * timelineBytes/timelineCharBytes (D3), the five obj/zone banks (D4),
 * eachMapSituBytes (D5), the six kg_h meta counters (D6), the three
 * character/minimap banks (D7), playTimeMs/rankTimeMs (D8) — plus the two
 * unnumbered dg_u cursor bytes timeCharCurIdx/timeTimeCurIdx (hardcoded 0 in
 * the projection) — and vm-rop3.js had no checkpoint pair at all (D9), so a
 * reload re-locked doors and reset clues, objects, the timeline, play time
 * and the save count.
 *
 * This suite proves the build: a run with doors opened, an analog key set,
 * objects moved, two timeline entries, a nonzero play time and save count
 * exports the NATIVE bytes at the NATIVE offsets (compared against the
 * fixture's words, never hardcoded here), imports back to an identical
 * checkpoint (diff = none), installs banks BEFORE enterMap, and keeps the
 * seam-key symmetry between ROP3_SAVED_LANES and the checkpoint wire keys.
 * No image is opened anywhere (hard rule). No browser run.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const WORDS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop3-save-seam-faithful', 'native-words.json'), 'utf8'));
const PROFILE_WORDS = Object.fromEntries(WORDS.profileFields.map((f) => [f.name, f]));
const RUN_WORDS = Object.fromEntries(WORDS.runFields.map((f) => [f.name, f]));

/** Empty-bank scene: entryCount 0 takes _enterEmptyScene (no entry dispatch). */
function synthMap(id) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 0, chunks: [] },
    conditions: { count: 0, chunks: [] },
    strings: { count: 0, entries: [] },
  };
}

function freshRoP3(mapId = 5) {
  const session = new RoP3GameSession({
    maps: [synthMap(mapId)],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK,
    clearCount: 0,
  });
  session.enterMap(mapId);
  return session;
}

/** Plant one distinctive value per new lane (the "played run"). */
function plantRun(session) {
  const g = session.game;
  setRoP3SaveBankByte(g, 'analogKey0', 0, 1);
  setRoP3SaveBankByte(g, 'analogKey0', 1, 2);
  setRoP3SaveBankByte(g, 'analogKey0', 2, 3);
  setRoP3SaveBankByte(g, 'analogKey0', 3, 4);
  setRoP3SaveBankByte(g, 'doorBytes', 7, 1); // door 7 opened
  setRoP3SaveBankByte(g, 'doorExistBytes', 7, 1);
  setRoP3SaveBankByte(g, 'doorBytes', 0, 3);
  setRoP3SaveBankByte(g, 'timelineBytes', 0, 5); // two timeline entries
  setRoP3SaveBankByte(g, 'timelineBytes', 40, 9);
  setRoP3SaveBankByte(g, 'timelineCharBytes', 0, 1);
  setRoP3SaveBankByte(g, 'timelineCharBytes', 2, 2);
  g.timeCharCurIdx = 2;
  g.timeTimeCurIdx = 9;
  setRoP3SaveBankByte(g, 'eachMapSituBytes', 2, 4);
  setRoP3SaveBankByte(g, 'norObjBytes', 100, 7); // objects moved
  setRoP3SaveBankByte(g, 'topObjBytes', 3, 2);
  setRoP3SaveBankByte(g, 'topObjMotBytes', 10, 6);
  setRoP3SaveBankByte(g, 'parObjBytes', 0, 1);
  setRoP3SaveBankByte(g, 'zoneObjBytes', 151, 8);
  g.saveCnt = 9;
  g.invenCnt = 12;
  g.timeLCnt = 3;
  // D2: compPercent is RECOMPUTED from the live collection banks at save time
  // (CollMain_checkCompPercent @0x8dd94: floor(100*sum/360)); it is never the
  // carried cell. Plant banks yielding the same distinctive 44:
  // profile(100 slots) + keyword(60 slots) + ending bit 3 = 161 -> 44.
  g.swProfileBytes = new Array(26).fill(0xff); // 100 profile slots nonzero
  g.swKeywordBytes = new Array(53).fill(0);
  for (let i = 0; i < 15; i += 1) g.swKeywordBytes[i] = 0xff; // 60 keyword slots
  g.compPercent = 0; // stale carried cell; the save path never reads it
  g.rankFlag = 1;
  g.rankFrameTimeMs = 123456789;
  setRoP3SaveBankByte(g, 'listUpCharBytes', 0, 1);
  setRoP3SaveBankByte(g, 'listUpCharBytes', 3, 4);
  setRoP3SaveBankByte(g, 'showCharBytes', 1, 6);
  setRoP3SaveBankByte(g, 'miniMapBytes', 5, 1);
  g.playTimeMs = 54321;
  g.rankTimeMs = 999999999;
  g.miniMapIdx = 2; // the raw _iMiniMapIdx byte (synthMap has no SCR header: nothing re-stamps it)
  g.itemSlots = [1, 166]; // native 166 (collection reward): the VM's u8 bag
  g.timer2.limitMs = 180000;
  g.rTimer.limitMs = 60000;
  // [rop3-parity-lifecycle] an R-timer limit only exists after RTimerOn, which
  // also sets +0x58/+0x49 (@0x4fe74/@0x4febc); loadRTimer @0x4ff2c drops the
  // limit when +0x49 is clear, so the planted state carries the flag too.
  g.rTimerOn = true;
  g.timerFlag29 = 1; // RTimerOn @0x4fe90 also stores GameFrame+0x29 = 1
  session.profile.endings = [0x08, 0, 0, 0]; // ending bit 3
  return g;
}

/* ---------------- 1. lane table: 49 lanes derived from the codec -------- */

test('ROP3_SAVED_LANES: 49 lanes (18 kg_h + 30 dg_u + it_e) mirroring the native tables', () => {
  assert.equal(ROP3_SAVED_LANE_COUNT, 49);
  assert.equal(ROP3_SAVED_LANES.length, 49);
  const kg = ROP3_SAVED_LANES.filter((l) => l.record === 'kg_h');
  const dg = ROP3_SAVED_LANES.filter((l) => l.record === 'dg_u');
  const it = ROP3_SAVED_LANES.filter((l) => l.record === 'it_e');
  assert.equal(kg.length, 18);
  assert.equal(dg.length, 30);
  assert.equal(it.length, 1);
  assert.deepEqual(kg.map((l) => l.name), PROFILE_SAVE_FIELDS.map((f) => f.name));
  assert.deepEqual(dg.map((l) => l.name), RUN_SAVE_FIELDS.map((f) => f.name));
  for (const lane of [...kg, ...dg]) {
    const table = lane.record === 'kg_h'
      ? PROFILE_SAVE_FIELDS.find((f) => f.name === lane.name)
      : RUN_SAVE_FIELDS.find((f) => f.name === lane.name);
    assert.equal(lane.offset, table.offset, `${lane.name} offset mirrors the codec`);
    assert.equal(lane.width, table.width, `${lane.name} width mirrors the codec`);
    assert.equal(lane.kind, table.kind, `${lane.name} kind mirrors the codec`);
  }
  assert.equal(it[0].name, 'itemSlots');
  assert.equal(it[0].width, ITEM_SAVE_BYTES);
  assert.equal(ROP3_CHECKPOINT_KIND, 'room-checkpoint-rop3');
  assert.equal(ROP3_CHECKPOINT_VERSION, 1);
});

/* ---------------- 2. export: native bytes at native offsets ------------- */

test('exported lanes encode the native bytes at the fixture-word offsets (24 fields)', () => {
  const session = freshRoP3();
  plantRun(session);
  const checkpoint = exportRoP3Checkpoint(session);
  assert.deepEqual(checkpoint.unsourced, {}, 'the planted run is fully sourced');
  const { kg, dg, it } = encodeRoP3CheckpointLanes(checkpoint);
  assert.equal(kg.length, PROFILE_SAVE_BYTES);
  assert.equal(dg.length, RUN_SAVE_BYTES);
  assert.equal(it.length, ITEM_SAVE_BYTES);

  // Every lane's bytes sit at the FIXTURE's offset (never hardcoded here).
  const atKg = (name) => {
    const w = PROFILE_WORDS[name];
    return [...kg.subarray(w.offset, w.offset + w.width)];
  };
  const atDg = (name) => {
    const w = RUN_WORDS[name];
    return [...dg.subarray(w.offset, w.offset + w.width)];
  };
  assert.deepEqual(atDg('analogKey0'), [1, 2, 3, 4]);
  assert.equal(atDg('doorBytes')[7], 1);
  assert.equal(atDg('doorBytes')[0], 3);
  assert.equal(atDg('doorExistBytes')[7], 1);
  assert.equal(atDg('timelineBytes')[0], 5);
  assert.equal(atDg('timelineBytes')[40], 9);
  assert.equal(atDg('timelineBytes')[1], 0xff, 'untouched timeline cells stay 0xFF empties');
  assert.deepEqual(atDg('timelineCharBytes'), [1, 0, 2, 0]);
  assert.equal(dg[RUN_WORDS.timeCharCurIdx.offset], 2);
  assert.equal(dg[RUN_WORDS.timeTimeCurIdx.offset], 9);
  assert.equal(dg[RUN_WORDS.miniMapIdx.offset], 2, 'dg_u+0x19 = _iMiniMapIdx (saveDGameData @0x4e4b8)');
  assert.equal(atDg('eachMapSituBytes')[2], 4);
  assert.equal(atDg('norObjBytes')[100], 7);
  assert.equal(atDg('topObjBytes')[3], 2);
  assert.equal(atDg('topObjMotBytes')[10], 6);
  assert.equal(atDg('parObjBytes')[0], 1);
  assert.equal(atDg('zoneObjBytes')[151], 8);
  assert.equal(kg[PROFILE_WORDS.saveCnt.offset], 9);
  assert.equal(kg[PROFILE_WORDS.invenCnt.offset], 12);
  assert.equal(kg[PROFILE_WORDS.timeLCnt.offset], 3);
  assert.equal(kg[PROFILE_WORDS.compPercent.offset], 44);
  assert.equal(kg[PROFILE_WORDS.rankFlag.offset], 1);
  assert.deepEqual(atKg('listUpCharBytes'), [1, 0, 0, 4]);
  assert.deepEqual(atKg('showCharBytes'), [0, 6, 0, 0]);
  assert.deepEqual(atKg('miniMapBytes'), [0, 0, 0, 0, 0, 1]);
  // i64 lanes little-endian at their fixture offsets.
  const i64At = (bytes, off) => {
    let u = 0n;
    for (let i = 7; i >= 0; i -= 1) u = (u << 8n) | BigInt(bytes[off + i]);
    return Number(u);
  };
  assert.equal(i64At(kg, PROFILE_WORDS.rankFrameTimeMs.offset), 123456789);
  assert.equal(i64At(kg, PROFILE_WORDS.playTimeMs.offset), 54321);
  assert.equal(i64At(kg, PROFILE_WORDS.rankTimeMs.offset), 999999999);
  // The it_e lane: live 166 stores as native 0x00A6, empty tail is 0xFFFF.
  assert.deepEqual([...it.subarray(0, 4)], [0x01, 0x00, 0xa6, 0x00]);
  assert.deepEqual([...it.subarray(4)], new Array(28).fill(0xff));
  // And the lane table agrees with the fixture words on every offset.
  for (const lane of ROP3_SAVED_LANES) {
    if (lane.name === 'itemSlots') continue;
    const words = lane.record === 'kg_h' ? PROFILE_WORDS : RUN_WORDS;
    assert.equal(lane.offset, words[lane.name].offset, `${lane.name} offset matches the fixture`);
    assert.equal(lane.width, words[lane.name].width, `${lane.name} width matches the fixture`);
  }
});

/* ---------------- 3. import: identical checkpoint (diff = none) ---------- */

test('checkpoint round-trip: import restores every lane, diff is none', () => {
  const session = freshRoP3();
  plantRun(session);
  const before = exportRoP3Checkpoint(session);
  // Through JSON (the host envelope shape): the checkpoint must be JSON-safe.
  const wire = JSON.parse(JSON.stringify(before));
  const next = freshRoP3();
  importRoP3Checkpoint(next, wire);
  assert.equal(next.mapId, 5);
  assert.equal(next.game.saveCnt, 9);
  assert.equal(next.game.playTimeMs, 54321);
  assert.equal(next.game.doorBytes[7], 1);
  assert.equal(next.game.doorExistBytes[7], 1);
  assert.equal(next.game.timelineBytes[0], 5);
  assert.equal(next.game.timelineBytes[40], 9);
  assert.equal(next.game.timelineBytes[1], 0xff);
  assert.equal(next.game.timeCharCurIdx, 2);
  assert.equal(next.game.miniMapIdx, 2);
  assert.equal(next.game.norObjBytes[100], 7);
  assert.equal(next.game.zoneObjBytes[151], 8);
  assert.equal(next.game.timer2.limitMs, 180000);
  assert.equal(next.game.timer2.paused, true, 'clocks re-arm paused (native load order)');
  assert.deepEqual(next.game.itemSlots, [1, 166]);
  assert.deepEqual(next.profile.endings, [0x08, 0, 0, 0]);
  assert.ok(next.effects.some((e) => e.type === 'checkpointLoad' && e.mapId === 5));
  const after = exportRoP3Checkpoint(next);
  assert.deepEqual(diffRoP3Checkpoint(before, after), []);
  assert.equal(driftLineForRoP3(before, after), 'drift: none');
});

/* ---------------- 4. install order: banks BEFORE enterMap --------------- */

test('import installs every bank BEFORE the map enter (pack-2 D7 lesson)', () => {
  const session = freshRoP3();
  plantRun(session);
  const checkpoint = exportRoP3Checkpoint(session);
  const next = freshRoP3();
  let seenAtEnter = null;
  const realEnter = next.enterMap.bind(next);
  next.enterMap = (mapId) => {
    // Snapshot the live banks at the moment entry STARTS (before the call).
    seenAtEnter = {
      mapId,
      doorBytes: [...next.game.doorBytes],
      doorExistBytes: [...next.game.doorExistBytes],
      timelineBytes: [...next.game.timelineBytes],
      norObjBytes: [...next.game.norObjBytes],
      eachMapSituBytes: [...next.game.eachMapSituBytes],
      saveCnt: next.game.saveCnt,
      playTimeMs: next.game.playTimeMs,
    };
    return realEnter(mapId);
  };
  importRoP3Checkpoint(next, checkpoint);
  assert.ok(seenAtEnter, 'entry ran during import');
  assert.equal(seenAtEnter.mapId, 5);
  assert.deepEqual(seenAtEnter.doorBytes, checkpoint.doorBytes, 'door bank installed before entry');
  assert.deepEqual(seenAtEnter.doorExistBytes, checkpoint.doorExistBytes);
  assert.deepEqual(seenAtEnter.timelineBytes, checkpoint.timelineBytes, 'timeline bank installed before entry');
  assert.deepEqual(seenAtEnter.norObjBytes, checkpoint.norObjBytes);
  assert.deepEqual(seenAtEnter.eachMapSituBytes, checkpoint.eachMapSituBytes);
  assert.equal(seenAtEnter.saveCnt, 9);
  assert.equal(seenAtEnter.playTimeMs, 54321);
});

/* ---------------- 5. seam-key symmetry (pack-4 pattern) ------------------ */

test('seam-key symmetry: ROP3_SAVED_LANES names equal the checkpoint wire keys', () => {
  const session = freshRoP3();
  plantRun(session);
  const checkpoint = exportRoP3Checkpoint(session);
  const wire = Object.keys(checkpoint).filter((k) => k !== 'kind' && k !== 'version' && k !== 'unsourced');
  assert.deepEqual([...wire].sort(), ROP3_SAVED_LANES.map((l) => l.name).sort());
  assert.equal(checkpoint.kind, ROP3_CHECKPOINT_KIND);
  assert.equal(checkpoint.version, ROP3_CHECKPOINT_VERSION);
  assert.deepEqual(ROP3_SAVED_LANE_BY_NAME.doorBytes, { name: 'doorBytes', record: 'dg_u', offset: 0x1af, width: 0x45, kind: 'bytes' });
});

/* ---------------- 6. fail closed BY NAME (never a silent 0) ------------- */

test('unsourced cells export native-init AND are named in checkpoint.unsourced', () => {
  const session = freshRoP3();
  plantRun(session);
  delete session.game.doorBytes;
  delete session.game.timelineBytes;
  delete session.game.saveCnt;
  delete session.game.playTimeMs;
  delete session.game.tickTimeS;
  const checkpoint = exportRoP3Checkpoint(session);
  assert.deepEqual(checkpoint.doorBytes, new Array(ROP3_SAVE_BANK_WIDTHS.doorBytes).fill(0));
  assert.deepEqual(checkpoint.timelineBytes, new Array(ROP3_SAVE_BANK_WIDTHS.timelineBytes).fill(0xff));
  assert.equal(checkpoint.saveCnt, 0);
  assert.equal(checkpoint.playTimeMs, 0);
  assert.equal(checkpoint.tickTime, -1, 'disarmed sentinel, not 0');
  for (const name of ['doorBytes', 'timelineBytes', 'saveCnt', 'playTimeMs', 'tickTime']) {
    assert.ok(typeof checkpoint.unsourced[name] === 'string' && checkpoint.unsourced[name].length > 0,
      `${name} fails closed BY NAME (got ${JSON.stringify(checkpoint.unsourced[name])})`);
  }
  // Same values from different provenance still differ.
  const full = exportRoP3Checkpoint(freshRoP3());
  assert.ok(diffRoP3Checkpoint(checkpoint, full).includes('unsourced'));
  assert.equal(driftLineForRoP3(checkpoint, checkpoint), 'drift: none');
});

/* ---------------- 7. no transient containers ride ----------------------- */

test('the checkpoint exports no transient containers', () => {
  const session = freshRoP3();
  plantRun(session);
  session.game.doors = [{ x: 1, y: 2, state: 1 }];
  session.game.zones = [{ x: 0, y: 0 }];
  session.game.parObjs = [{ x: 1 }];
  session.game.timeline = [{ charIdx: 0, evtIdx: 0, data: 5 }];
  session.game.topObjMot = [1, 2, 3];
  const checkpoint = exportRoP3Checkpoint(session);
  for (const lane of ROP3_CHECKPOINT_EXCLUDED) {
    assert.ok(!(lane in checkpoint), `checkpoint must not carry ${lane}`);
  }
  assert.equal(checkpoint.timelineBytes[0], 5, 'the BANK rides; the op106 records do not');
});

/* ---------------- 8. kg_h seam: projection reads + landing lands --------- */

test('saves.js seam: the kg_h lanes project live values and land on live keys', () => {
  const session = freshRoP3();
  const g = plantRun(session);
  const projected = projectProfileSave(g, session.profile);
  assert.equal(projected.saveCnt, 9);
  assert.equal(projected.invenCnt, 12);
  assert.equal(projected.timeLCnt, 3);
  assert.equal(projected.compPercent, 44);
  assert.equal(projected.rankFlag, 1);
  assert.equal(projected.rankFrameTimeMs, 123456789);
  assert.deepEqual(projected.listUpCharBytes, [1, 0, 0, 4]);
  assert.deepEqual(projected.showCharBytes, [0, 6, 0, 0]);
  assert.deepEqual(projected.miniMapBytes, [0, 0, 0, 0, 0, 1]);
  assert.equal(projected.playTimeMs, 54321);
  assert.equal(projected.rankTimeMs, 999999999);
  // Through the codec bytes and back onto a wiped game (both load modes).
  const stored = encodeProfileSave(projected);
  assert.equal(stored.length, PROFILE_SAVE_BYTES);
  for (const full of [true, false]) {
    const target = freshRoP3().game;
    const targetProfile = freshRoP3().profile;
    applyProfileSave(target, targetProfile, decodeProfileSave(stored), { full });
    assert.equal(target.saveCnt, 9, `full=${full}`);
    assert.equal(target.compPercent, 44, `full=${full}`);
    assert.equal(target.rankFrameTimeMs, 123456789, `full=${full}`);
    assert.deepEqual(target.listUpCharBytes, [1, 0, 0, 4], `full=${full}`);
    assert.deepEqual(target.showCharBytes, [0, 6, 0, 0], `full=${full}`);
    assert.deepEqual(target.miniMapBytes, [0, 0, 0, 0, 0, 1], `full=${full}`);
    assert.equal(target.playTimeMs, 54321, `full=${full}`);
    assert.equal(target.rankTimeMs, 999999999, `full=${full}`);
  }
});

/* ---------------- 9. lanes survive the records round-trip --------------- */

test('lanes object survives encodeRoP3CheckpointLanes/decodeRoP3CheckpointLanes', () => {
  const session = freshRoP3();
  plantRun(session);
  const checkpoint = exportRoP3Checkpoint(session);
  const lanes = {};
  for (const lane of ROP3_SAVED_LANES) lanes[lane.name] = checkpoint[lane.name];
  const back = decodeRoP3CheckpointLanes(encodeRoP3CheckpointLanes(lanes));
  for (const lane of ROP3_SAVED_LANES) {
    assert.deepEqual(back[lane.name], lanes[lane.name], `${lane.name} survives the records`);
  }
});

/* ---------------- 10. import fails closed before mutating --------------- */

test('import validates before mutating: bad kind/map/lane leaves the session untouched', () => {
  const session = freshRoP3();
  plantRun(session);
  const checkpoint = exportRoP3Checkpoint(session);
  const next = freshRoP3();
  next.game.heroChar = 4;
  const before = JSON.stringify({ heroChar: next.game.heroChar, saveCnt: next.game.saveCnt });
  assert.throws(() => importRoP3Checkpoint(next, { ...checkpoint, kind: 'room-checkpoint' }), /unsupported checkpoint/);
  assert.throws(() => importRoP3Checkpoint(next, { ...checkpoint, mapId: 99 }), /unknown map/);
  assert.throws(() => importRoP3Checkpoint(next, { ...checkpoint, doorBytes: new Array(70).fill(0) }), /past the 69-byte/);
  assert.throws(() => importRoP3Checkpoint(next, { ...checkpoint, saveCnt: 300 }), /must be a u8/);
  assert.throws(() => importRoP3Checkpoint(next, { ...checkpoint, itemSlots: new Array(17).fill(1) }), /at most 16 slots/);
  assert.equal(JSON.stringify({ heroChar: next.game.heroChar, saveCnt: next.game.saveCnt }), before);
  // And the export/import guards: a busy room throws on both sides.
  next.funcQueue.push({ id: 0, pc: 0, instructions: [] });
  assert.throws(() => exportRoP3Checkpoint(next), /room not idle/);
  assert.throws(() => importRoP3Checkpoint(next, checkpoint), /room busy/);
});

test('[P3-C31] miniMapIdx lane: the RAW byte (255 survives), never the minigame slot; a real map load re-stamps over it', () => {
  const session = freshRoP3();
  plantRun(session);
  session.game.miniMapIdx = 0xff; // scene 120's SCR[5], stored raw
  session.game.miniIdx = 10;      // a retained Grasp slot must not leak into the lane
  const checkpoint = exportRoP3Checkpoint(session);
  assert.equal(checkpoint.miniMapIdx, 255);
  assert.ok(!('miniMapIdx' in checkpoint.unsourced));
  const { dg } = encodeRoP3CheckpointLanes(checkpoint);
  assert.equal(dg[RUN_WORDS.miniMapIdx.offset], 0xff);
  const next = freshRoP3();
  importRoP3Checkpoint(next, JSON.parse(JSON.stringify(checkpoint)));
  assert.equal(next.game.miniMapIdx, 255, 'loadDGameData @0x4dfac (no SCR header to re-stamp)');
  assert.equal(next.game.miniIdx, -1, 'the minigame slot is no save lane');
  assert.deepEqual(diffRoP3Checkpoint(checkpoint, exportRoP3Checkpoint(next)), []);
  const world = loadWorld(); // continue order on REAL scenes: the loaded byte, then Map_loadMap's stamp
  for (const [scene, b5] of [[120, 255], [2, 1], [41, 10], [63, 7], [165, 44]]) {
    const s = newSession(world);
    importRoP3Checkpoint(s, { ...exportRoP3Checkpoint(newSession(world)), mapId: scene, miniMapIdx: 3 });
    assert.equal(s.game.miniMapIdx, b5, `scene ${scene}: SCR[5] wins over the loaded 3`);
  }
  delete session.game.miniMapIdx;
  const absent = exportRoP3Checkpoint(session);
  assert.equal(absent.miniMapIdx, 0);
  assert.match(absent.unsourced.miniMapIdx, /miniMapIdx/, 'fails closed BY NAME');
});
});

// --- tests/rop3-select-paint-clock.test.js ---
await __suiteDescribe("rop3-select-paint-clock", async () => {
/** Pack-3 select CLOCK proof — the digit cells come from the SERVED record.
 *
 *  Sprite 0x11/0x12 (the pair `EventMgr_drawContinue @0x42094` hands to
 *  `Gbm_getGbm bl @0x5a374` / `DM_DrawEffect bl @0x3da44`) resolves to the
 *  `_cGUIImage` Gbm bank (`[GOT+0x5a4]` word 0xa6ea4 -> struct 0xbcba8),
 *  whose record is `i/MGR_GUI` — Gbm_CreateGbmData @0x5a7ac filled once from
 *  the name literal 0x9ff50, call @0x50e24 (tails @0x809a4, @0x8dcd0). The
 *  bank's slot array is stride 0x18 (smulbb @0x5a398) with id == child
 *  ordinal, and manifest record 82 ships EXACTLY 31 children (ids 0x00..0x1E)
 *  — cell 0x11 = child 17 (9x5), cell 0x12 = child 18 (15x8). No staging was
 *  required: both PNGs are already served under public/assets3/images/.
 *
 *  This suite PLANS + PAINTS a timed select with 7 s remaining at THREE
 *  display sizes and asserts the digit cells land at the pinned
 *  (W-19 @0x47604, H-25 @0x47600) anchor on their native offsets (0x11 at
 *  x+3 `add r1,r6,#3 @0x421dc` FIRST when the gate is open, 0x12 at x
 *  `mov r1,r6 @0x4214c` ALWAYS) with NON-ZERO pixel counts decoded straight
 *  from the served PNG bytes (independent zlib oracle; images are NEVER
 *  opened/attached — dimensions, sha256 and pixel counts only). The 0x11
 *  gate runs on the live frameNo twin (mainFrame[0], units = frame mod 10
 *  <= 4 @0x420d0/@0x420d4 — gate open => BOTH cells, gate closed => 0x12
 *  only), NEVER on the countdown (native discards tens @0x420bc-@0x420c4).
 *  Untimed selects paint NO clock; a blank canvas scores 0; an absent host
 *  seam still refuses by record NAME.
 *
 *  Run individually: `node --test tests/rop3-select-paint-clock.test.js`.
 */


const ROOT = fileURLToPath(new URL('.', __TESTS_URL));
const PW = ROP3_PAINT.paint;

/* ---------------- served-record oracle (manifest + PNG bytes) ---------------- */

function servedCell(id) {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, '..', 'public', 'assets3', 'manifest.json'), 'utf8'));
  const rec = manifest.records.find((r) => r.name === PW.clock.record);
  assert.ok(rec, `${PW.clock.record} is in the manifest`);
  assert.equal(rec.index, PW.clock.recordIndex, 'manifest record index matches the table');
  assert.equal(rec.imageIds.length, 31, 'the served record carries 31 children (ids 0x00..0x1E)');
  const childIdx = PW.clock.cells[id].child;
  assert.ok(childIdx < rec.imageIds.length, 'the cell child exists in the served record');
  const imgId = rec.imageIds[childIdx];
  const entry = manifest.images.find((e) => e.id === imgId);
  assert.ok(entry, `manifest images entry for child ${childIdx}`);
  const file = path.join(ROOT, '..', 'public', entry.src.replace(/^\/+/, ''));
  const raw = fs.readFileSync(file);
  assert.equal(createHash('sha256').update(raw).digest('hex'), entry.sha256, 'served PNG sha256 matches the manifest');
  const img = decodePngRgba(raw);
  assert.deepEqual([img.width, img.height], [PW.clock.cells[id].w, PW.clock.cells[id].h],
    `cell ${id} served dimensions match the table`);
  let alpha = 0;
  for (let i = 3; i < img.px.length; i += 4) if (img.px[i] > 0) alpha += 1;
  assert.ok(alpha > 0, `cell ${id} carries ${alpha} > 0 non-transparent pixels (never zero art)`);
  return { tag: `gui${childIdx}`, width: img.width, height: img.height, px: img.px, childIdx };
}

/** Independent RGBA8 PNG decoder (node:zlib oracle — same pattern as
 *  tests/rop2-effects-paint.test.js; the image is never attached). */
function decodePngRgba(raw) {
  assert.equal(raw.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  const w = raw.readUInt32BE(16);
  const h = raw.readUInt32BE(20);
  assert.equal(raw[24], 8);
  assert.equal(raw[25], 6);
  const idat = [];
  let offset = 8;
  while (offset < raw.length) {
    const len = raw.readUInt32BE(offset);
    const type = raw.subarray(offset + 4, offset + 8).toString();
    if (type === 'IDAT') idat.push(raw.subarray(offset + 8, offset + 8 + len));
    offset += 12 + len;
    if (type === 'IEND') break;
  }
  const data = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * 4;
  const px = new Uint8ClampedArray(w * h * 4);
  let pos = 0;
  for (let y = 0; y < h; y += 1) {
    const filter = data[pos++];
    for (let x = 0; x < stride; x += 1) {
      const i = y * stride + x;
      const a = x >= 4 ? px[i - 4] : 0;
      const b = y > 0 ? px[i - stride] : 0;
      const c = x >= 4 && y > 0 ? px[i - stride - 4] : 0;
      let recon = data[pos++];
      if (filter === 1) recon = (recon + a) & 0xff;
      else if (filter === 2) recon = (recon + b) & 0xff;
      else if (filter === 3) recon = (recon + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        recon = (recon + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
      } else assert.equal(filter, 0);
      px[i] = recon;
    }
  }
  return { width: w, height: h, px };
}

/* ---------------- software canvas that measures LANDED pixels ---------------- */

function makeCanvas(W, H) {
  const px = new Uint8ClampedArray(W * H * 4);
  const landed = [];
  const images = [];
  return {
    px, landed, images,
    globalAlpha: 1, fillStyle: '', textBaseline: '', textAlign: '',
    save() {}, restore() {},
    fillRect(x, y, w, h) { landed.push(['fillRect', { x, y, w, h, rgb: this.fillStyle }]); },
    fillText(t, x, y) { landed.push(['fillText', { t, x, y }]); },
    drawImage(img, x, y) {
      let covered = 0;
      for (let row = 0; row < img.height; row += 1) {
        const dy = y + row;
        if (dy < 0 || dy >= H) continue;
        for (let col = 0; col < img.width; col += 1) {
          const dx = x + col;
          if (dx < 0 || dx >= W) continue;
          const s = (row * img.width + col) * 4;
          const a = img.px[s + 3];
          if (a === 0) continue;
          const d = (dy * W + dx) * 4;
          px[d] = img.px[s]; px[d + 1] = img.px[s + 1]; px[d + 2] = img.px[s + 2];
          px[d + 3] = Math.max(px[d + 3], a);
          covered += 1;
        }
      }
      images.push({ img: img.tag, x, y, covered });
    },
  };
}

/* ---------------- the proofs ---------------- */

test('served record: i/MGR_GUI children 17/18 ARE cells 0x11/0x12 with real art', () => {
  const tens = servedCell('tens');
  const units = servedCell('units');
  assert.deepEqual([tens.childIdx, units.childIdx], [17, 18], 'slot id == child ordinal (stride 0x18, [bank+8] @0x5a39c)');
});

test('timed select @240x400 with 7 s, gate open: BOTH digit cells paint at the anchor with non-zero pixels', () => {
  // MOVE-BACK-MEANS: the turned pin below (`tens`/`units` FROM THE
  // COUNTDOWN, e.g. [7,0,7] for 7 s) goes back ONLY if the words2 clock
  // decode stops standing — the value word is mainFrame[0] (`ldr r3,[r0]
  // @0x420ac`, MainFrame_Get @0x84df8), tens is DISCARDED (`mul r2 @0x420c4`
  // overwrites), and units = frameCount mod 10 gates 0x11 (`cmp #4 @0x420d0`
  // / `ble @0x420d4`). Until then the gate runs on the live frameNo twin.
  const canvas = makeCanvas(240, 400);
  const tens = servedCell('tens');
  const units = servedCell('units');
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  const plan = describeRoP3SelectDraw({
    geometry: g, texts: ['a', 'b', 'c'], sel: 0,
    screen: { W: 240, H: 400, CX: 120 }, timer: { displaySeconds: 7, frameNo: 2 },
  });
  const clock = plan.draws.at(-1);
  assert.deepEqual([clock.kind, clock.value, clock.frameNo, clock.units, clock.gateOpen, clock.record],
    ['clock', 7, 2, 2, true, 'i/MGR_GUI'],
    'countdown 7 gates only WHETHER the op exists; units=2/gate open from frameNo 2 (frame mod 10 <= 4 @0x420d0)');
  assert.ok(!('tens' in clock), 'no stale tens field (native discards tens @0x420bc-@0x420c4)');
  const audit = paintRoP3SelectPlan(canvas, plan, { clockBank: [undefined, undefined, undefined] });
  assert.ok(audit.clock.refused, 'a 3-entry clockBank cannot carry children 17/18 — refused by name, never remapped');
  assert.match(audit.clock.refused, /i\/MGR_GUI.*children 0x11\/0x12.*not supplied/s);
  const audit2 = paintRoP3SelectPlan(canvas, plan, {
    clockBank: (() => { const bank = new Array(31); bank[17] = tens; bank[18] = units; return bank; })(),
  });
  assert.deepEqual(audit2.clock, { x: 221, y: 375, value: 7, frameNo: 2, units: 2, gateOpen: true });
  assert.deepEqual(canvas.images.map((i) => [i.img, i.x, i.y]), [
    ['gui17', 224, 375], ['gui18', 221, 375],
  ], 'cell 0x11 (child 17) at anchor+3 FIRST (@0x421dc), cell 0x12 (child 18) AT the anchor (@0x4214c)');
  assert.ok(canvas.images[0].covered > 0 && canvas.images[1].covered > 0,
    `non-zero landed pixels from the served PNGs: ${canvas.images.map((i) => i.covered).join(' / ')}`);
});

test('timed select @240x400, gate closed: ONLY the steady 0x12 cell paints (native @0x420d8 arm)', () => {
  const canvas = makeCanvas(240, 400);
  const tens = servedCell('tens');
  const units = servedCell('units');
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  const plan = describeRoP3SelectDraw({
    geometry: g, texts: ['a', 'b', 'c'], sel: 0,
    screen: { W: 240, H: 400, CX: 120 }, timer: { displaySeconds: 7, frameNo: 7 },
  });
  const clock = plan.draws.at(-1);
  assert.deepEqual([clock.frameNo, clock.units, clock.gateOpen], [7, 7, false],
    'frame 7 mod 10 = 7 > 4 closes the gate — the countdown (7 s) is irrelevant to the phase');
  const bank = new Array(31); bank[17] = tens; bank[18] = units;
  const audit = paintRoP3SelectPlan(canvas, plan, { clockBank: bank });
  assert.deepEqual(audit.clock, { x: 221, y: 375, value: 7, frameNo: 7, units: 7, gateOpen: false });
  assert.deepEqual(canvas.images.map((i) => [i.img, i.x, i.y]), [['gui18', 221, 375]],
    'gate closed paints ONLY 0x12 at (x,y)');
  assert.ok(canvas.images[0].covered > 0, 'the steady cell still puts real pixels down');
});

test('timed select @240x400 without frameNo: 0x12 lands, 0x11 fails closed by name (never a guessed phase)', () => {
  const canvas = makeCanvas(240, 400);
  const tens = servedCell('tens');
  const units = servedCell('units');
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  const plan = describeRoP3SelectDraw({
    geometry: g, texts: ['a', 'b', 'c'], sel: 0,
    screen: { W: 240, H: 400, CX: 120 }, timer: { displaySeconds: 7 },
  });
  const clock = plan.draws.at(-1);
  assert.ok(clock && clock.kind === 'clock', 'the op still exists (0x12 is unconditional natively)');
  assert.deepEqual([clock.frameNo, clock.units, clock.gateOpen], [null, null, false]);
  assert.match(plan.refused.join('\n'), /frameNo.*MainFrame_Process twin/s,
    'the refused entry names the missing live twin');
  const bank = new Array(31); bank[17] = tens; bank[18] = units;
  paintRoP3SelectPlan(canvas, plan, { clockBank: bank });
  assert.deepEqual(canvas.images.map((i) => [i.img, i.x, i.y]), [['gui18', 221, 375]],
    'without the twin the paint takes the 0x12-only shape');
});

test('rop3ClockGate: the unit is the gate (throws fail-closed, never guesses)', () => {
  assert.deepEqual(rop3ClockGate(0), { frame: 0, units: 0, gateOpen: true });
  assert.deepEqual(rop3ClockGate(4), { frame: 4, units: 4, gateOpen: true });
  assert.deepEqual(rop3ClockGate(5), { frame: 5, units: 5, gateOpen: false });
  assert.deepEqual(rop3ClockGate(1002), { frame: 0, units: 0, gateOpen: true });
  assert.throws(() => rop3ClockGate(-1), /not a usable MainFrame_Process twin/);
  assert.throws(() => rop3ClockGate(1.5), /not a usable MainFrame_Process twin/);
  assert.throws(() => rop3ClockGate('3'), /not a usable MainFrame_Process twin/);
});

test('clock gate wraps % 1002 exactly like the native MainFrame_Process reset', () => {
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  const screen = { W: 240, H: 400, CX: 120 };
  const at = (frameNo) => describeRoP3SelectDraw({
    geometry: g, texts: ['a', 'b', 'c'], sel: 0, screen, timer: { displaySeconds: 7, frameNo },
  }).draws.at(-1);
  // Native runs 0..1001 then resets to 0 (old > 1000 @0x6e4f8-@0x6e504).
  assert.deepEqual([at(1002).frameNo, at(1002).units, at(1002).gateOpen], [0, 0, true]);
  assert.deepEqual([at(1001).frameNo, at(1001).units, at(1001).gateOpen], [1001, 1, true]);
  assert.deepEqual([at(1007).frameNo, at(1007).units, at(1007).gateOpen], [5, 5, false]);
  assert.deepEqual([at(2013).frameNo, at(2013).units, at(2013).gateOpen], [9, 9, false]);
});

test('timed select @200x360 with 7 s: the anchor is live, nothing baked', () => {
  const canvas = makeCanvas(200, 360);
  const tens = servedCell('tens');
  const units = servedCell('units');
  const g = rop3SelectGeometry({ op: 88, W: 200, H: 360, rowHs: [26, 26] });
  const plan = describeRoP3SelectDraw({
    geometry: g, texts: ['yes', 'no'], sel: 0,
    screen: { W: 200, H: 360, CX: 100 }, timer: { displaySeconds: 7, frameNo: 3 },
  });
  const clock = plan.draws.at(-1);
  assert.deepEqual([clock.x, clock.y], [181, 335], '(W-19 @0x47604, H-25 @0x47600) at the second size');
  assert.deepEqual([clock.frameNo, clock.units, clock.gateOpen], [3, 3, true]);
  const bank = new Array(31); bank[17] = tens; bank[18] = units;
  const audit = paintRoP3SelectPlan(canvas, plan, { clockBank: bank });
  assert.deepEqual(audit.clock, { x: 181, y: 335, value: 7, frameNo: 3, units: 3, gateOpen: true });
  assert.deepEqual(canvas.images.map((i) => [i.img, i.x, i.y]), [
    ['gui17', 184, 335], ['gui18', 181, 335],
  ]);
  assert.ok(canvas.images.every((i) => i.covered > 0), 'both cells put real pixels on the smaller screen too');
});

test('timed select @320x480 with 7 s: anchor, box and rows stay live at the third size', () => {
  const canvas = makeCanvas(320, 480);
  const tens = servedCell('tens');
  const units = servedCell('units');
  const g = rop3SelectGeometry({ op: 87, W: 320, H: 480, rowHs: [26, 26, 26] });
  assert.deepEqual([g.boxX, g.boxY], [(320 - 193) >> 1, 480 - 121],
    'arm A: boxX=(W-193)>>1, boxY=H-121 (7*s0+6 @0x4896c region, H-0x71 @0x477dc)');
  assert.ok(g.rows.every((r) => r.w === 193), 'row width stays the pinned 193 at the third size');
  const plan = describeRoP3SelectDraw({
    geometry: g, texts: ['a', 'b', 'c'], sel: 1,
    screen: { W: 320, H: 480, CX: 160 }, timer: { displaySeconds: 7, frameNo: 14 },
  });
  assert.equal(plan.placed, true);
  assert.deepEqual([plan.frame.x, plan.frame.y, plan.frame.w, plan.frame.h], [0, 359, 320, 121],
    'the backdrop spans the full width at boxY (240-case: [0,279,240,121])');
  const clock = plan.draws.at(-1);
  assert.deepEqual([clock.x, clock.y], [301, 455], '(W-19, H-25) at 320x480');
  assert.deepEqual([clock.frameNo, clock.units, clock.gateOpen], [14, 4, true],
    'frame 14 mod 10 = 4 opens the gate (boundary)');
  const bank = new Array(31); bank[17] = tens; bank[18] = units;
  const audit = paintRoP3SelectPlan(canvas, plan, { clockBank: bank });
  assert.deepEqual(audit.clock, { x: 301, y: 455, value: 7, frameNo: 14, units: 4, gateOpen: true });
  assert.deepEqual(canvas.images.map((i) => [i.img, i.x, i.y]), [
    ['gui17', 304, 455], ['gui18', 301, 455],
  ]);
  assert.ok(canvas.images.every((i) => i.covered > 0), 'both cells put real pixels on the biggest screen too');
  assert.deepEqual(audit.texts.map((t) => [t.row, t.color]), [[0, '#c7c1b8'], [1, '#ffffff'], [2, '#c7c1b8']],
    'sel=1 colours the middle row at the third size too');
});

test('untimed select paints NO clock at all', () => {
  const canvas = makeCanvas(240, 400);
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  const base = { geometry: g, texts: ['a', 'b', 'c'], sel: 0, screen: { W: 240, H: 400, CX: 120 } };
  for (const timer of [undefined, { displaySeconds: -1 }]) {
    const plan = describeRoP3SelectDraw({ ...base, ...(timer ? { timer } : {}) });
    assert.equal(plan.draws.some((d) => d.kind === 'clock'), false, 'no STimer arm => no clock op');
    const bank = new Array(31); bank[17] = servedCell('tens'); bank[18] = servedCell('units');
    const audit = paintRoP3SelectPlan(canvas, plan, { clockBank: bank });
    assert.equal(audit.clock, null);
    assert.equal(canvas.images.length, 0, 'zero digit pixels painted');
  }
});

test('blank canvas scores 0; the seam-absent refusal names the record', () => {
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  const plan = describeRoP3SelectDraw({
    geometry: g, texts: ['a', 'b', 'c'], sel: 0,
    screen: { W: 240, H: 400, CX: 120 }, timer: { displaySeconds: 7 },
  });
  assert.throws(() => paintRoP3SelectPlan(null, plan, {}), /blank canvas scores 0/);
  assert.throws(() => paintRoP3SelectPlan({}, plan, {}), /blank canvas scores 0/);
  const canvas = makeCanvas(240, 400);
  const audit = paintRoP3SelectPlan(canvas, plan, {});
  assert.match(String(audit.clock.refused), /i\/MGR_GUI \(manifest rec 82.*not supplied/s);
  assert.equal(canvas.images.length, 0);
  let touched = 0;
  for (let i = 3; i < canvas.px.length; i += 4) if (canvas.px[i] > 0) touched += 1;
  assert.equal(touched, 0, 'the refused clock put ZERO pixels on the buffer');
  assert.ok(canvas.landed.some((l) => l[0] === 'fillRect'), 'while the backdrop rect still landed');
});
});

// --- tests/rop3-text-alpha-byte-faithful.test.js ---
await __suiteDescribe("rop3-text-alpha-byte-faithful", async () => {
/** S09-07 — room-title and mission transition text use the raw HF alpha BYTE.
 *
 *  HF_SetAlpha @0x63f3c stores its argument verbatim as a byte (@0x63f60 strb)
 *  and HF_DrawPixel @0x640c4..0x64124 blends with integer RGB565 arithmetic
 *  against 255-a (e.g. #a7a090 over black at 50 -> 0x20e3). GameFrame_drawTitle
 *  @0x4f978 supplies 0x1e/0x50/0x32 at @0x4fb44/@0x4fb50/@0x4fb88 for states 7/8/17,
 *  and MissionData_drawBase @0x347fc..0x34810 passes alpha2 through unless it
 *  is 0 or the 100 bypass. These are raw bytes (30/255 ...), not percents; the
 *  original's fades are much dimmer than the intended percentages. That is an
 *  ORIGINAL-BUG (P3-S09-07), reproduced here.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const LCD = { W: 240, H: 400, CX: 120, CY: 200 };

const fontAssets = (seen) => ({
  font: {},
  layout: () => ({ pages: [{ lines: [{ items: [{ char: 'A', drawX: 0, advance: 7, x: 0 }], width: 7 }] }] }),
  drawPage: (ctx) => { seen.push(ctx.globalAlpha); },
});

function decodePngRgba(raw) {
  const w = raw.readUInt32BE(16);
  const h = raw.readUInt32BE(20);
  const idat = [];
  let offset = 8;
  while (offset < raw.length) {
    const len = raw.readUInt32BE(offset);
    const type = raw.subarray(offset + 4, offset + 8).toString();
    if (type === 'IDAT') idat.push(raw.subarray(offset + 8, offset + 8 + len));
    offset += 12 + len;
    if (type === 'IEND') break;
  }
  const data = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * 4;
  const px = new Uint8ClampedArray(w * h * 4);
  let pos = 0;
  for (let y = 0; y < h; y += 1) {
    const filter = data[pos++];
    for (let x = 0; x < stride; x += 1) {
      const i = y * stride + x;
      const a = x >= 4 ? px[i - 4] : 0;
      const b = y > 0 ? px[i - stride] : 0;
      const c = x >= 4 && y > 0 ? px[i - stride - 4] : 0;
      let recon = data[pos++];
      if (filter === 1) recon = (recon + a) & 0xff;
      else if (filter === 2) recon = (recon + b) & 0xff;
      else if (filter === 3) recon = (recon + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        recon = (recon + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
      }
      px[i] = recon;
    }
  }
  return { width: w, height: h, px };
}

function bankChildren(manifest, name) {
  const rec = manifest.records.find((r) => r.name === name);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((e) => e.id === id);
    const file = path.join(ROOT, 'public', img.src.replace(/^\/+/, ''));
    return decodePngRgba(fs.readFileSync(file));
  });
}

function makeCanvas(W, H) {
  const px = new Uint8ClampedArray(W * H * 4);
  const state = { alpha: 1, a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const stack = [];
  const sink = {
    canvas: { width: W, height: H },
    px, W, H,
    get globalAlpha() { return state.alpha; },
    set globalAlpha(v) { state.alpha = v; },
    fillStyle: '#000000',
    save() { stack.push({ ...state, fillStyle: sink.fillStyle }); },
    restore() { const s = stack.pop(); if (s) Object.assign(state, s); },
    translate(tx, ty) { state.e += tx * state.a + ty * state.c; state.f += tx * state.b + ty * state.d; },
    scale(sx, sy) { state.a *= sx; state.b *= sy; state.c *= sx; state.d *= sy; },
    fillRect() {},
    drawImage(img, dx, dy) {
      const dw = img.width; const dh = img.height;
      for (let row = 0; row < dh; row += 1) {
        const yy = dy + row;
        if (yy < 0 || yy >= H) continue;
        for (let col = 0; col < dw; col += 1) {
          const xx = dx + col;
          if (xx < 0 || xx >= W) continue;
          const si = (row * img.width + col) * 4;
          const sa = img.px[si + 3];
          if (sa === 0) continue;
          const di = (yy * W + xx) * 4;
          px[di] = img.px[si];
          px[di + 1] = img.px[si + 1];
          px[di + 2] = img.px[si + 2];
          px[di + 3] = sa;
        }
      }
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row += 1) {
        const yy = y + row;
        if (yy < 0 || yy >= H) continue;
        for (let col = 0; col < w; col += 1) {
          const xx = x + col;
          if (xx < 0 || xx >= W) continue;
          const si = (yy * W + xx) * 4;
          const di = (row * w + col) * 4;
          data[di] = px[si];
          data[di + 1] = px[si + 1];
          data[di + 2] = px[si + 2];
          data[di + 3] = px[si + 3];
        }
      }
      return { width: w, height: h, data };
    },
    putImageData(img, x, y) {
      const { width: w, height: h, data } = img;
      for (let row = 0; row < h; row += 1) {
        const yy = y + row;
        if (yy < 0 || yy >= H) continue;
        for (let col = 0; col < w; col += 1) {
          const xx = x + col;
          if (xx < 0 || xx >= W) continue;
          const si = (row * w + col) * 4;
          const di = (yy * W + xx) * 4;
          px[di] = data[si];
          px[di + 1] = data[si + 1];
          px[di + 2] = data[si + 2];
          px[di + 3] = data[si + 3];
        }
      }
    },
    getWord565(x, y) {
      const idx = (y * W + x) * 4;
      const r = px[idx];
      const g = px[idx + 1];
      const b = px[idx + 2];
      return (((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3)) & 0xffff;
    },
  };
  return sink;
}

/** Independent APK-derived oracle for HF_DrawPixel @0x640c4..0x64124 integer RGB565 blend.
 *  Never calls implementation helpers to ensure independent test pinning.
 */
function independentHfBlend(dest, fontR, fontG, fontB, alpha) {
  if ((alpha & 0xff) === 0xff) {
    return (((fontR >> 3) << 11) | ((fontG >> 2) << 5) | (fontB >> 3)) & 0xffff;
  }
  const a = alpha & 0xff;
  const inv = 255 - a;
  const ipG = (dest & 0x7e0) >> 3;
  const ipR = (dest & 0xf800) >> 8;
  const r2B = (dest << 3) & 0xff;
  const r1G = ((inv * ipG + fontG * a) >> 5) & 0x7e0;
  const r3R = (inv * ipR + fontR * a) & 0xf800;
  const r2Full = inv * r2B + fontB * a;
  const r3B = ((r2Full << 16) >>> 27) & 0x1f;
  return (r3R | r1G | r3B) & 0xffff;
}

test('GameFrame_drawTitle states 7/8/17 use the raw HF alpha byte, not percent', () => {
  for (const [step, raw] of [[7, 30], [8, 80], [17, 50]]) {
    const seen = [];
    const ops = describeHudTitleBannerDraw({ step, roomTitle: '지하 1층', lcd: LCD });
    const text = ops.find((o) => o.kind === 'centerText');
    assert.ok(text, `state ${step} draws the room title`);
    assert.equal(text.alpha255, raw, `@0x4fb44/0x4fb50/0x4fb88 supply raw byte ${raw}`);
    const ctx = makeCanvas(240, 400);
    paintRoP3HudTitleBanner(ctx, ops, { banks: { 'i/MGR_TITLE': [{ width: 10, height: 10, px: new Uint8ClampedArray(400) }] }, font: fontAssets(seen) });
    assert.equal(seen.length, 1);
    assert.equal(seen[0], assertAlpha255(raw), `HF_SetAlpha @0x63f3c byte ${raw} -> ${raw}/255 canvas alpha`);
    assert.ok(seen[0] < 0.5, `raw byte ${raw} is a byte, not ${raw} %`);
  }
  // States without a SetAlpha call draw opaque (255).
  const seen = [];
  const plain = describeHudTitleBannerDraw({ step: 10, roomTitle: '지하 1층', lcd: LCD });
  assert.equal(plain.find((o) => o.kind === 'centerText').alpha255, 255);
  paintRoP3HudTitleBanner(makeCanvas(240, 400), plain, { banks: { 'i/MGR_TITLE': [{ width: 10, height: 10, px: new Uint8ClampedArray(400) }] }, font: fontAssets(seen) });
  assert.deepEqual(seen, [1]);
});

test('MissionData_drawBase alpha2 is the raw HF byte; the 100 bypass stays opaque', () => {
  const seen = [];
  const ops = describeRoP3MissionPopDraw({ x: 240, y: 8, alpha: 0x64, alpha2: 50, id: 3 });
  const text = ops.filter((o) => o.kind === 'text');
  assert.equal(text.length, 2);
  assert.equal(text[0].alpha255, 50, 'MissionData_drawBase @0x3480c-10 passes alpha2=0x32 to HF_SetAlpha');
  const ctx = makeCanvas(240, 400);
  paintRoP3MissionPop(ctx, ops, {
    cm: Array.from({ length: 0x20 }, () => ({ width: 10, height: 10, px: new Uint8ClampedArray(400) })),
    font: fontAssets(seen),
    text: () => '훈련',
  });
  assert.deepEqual(seen, [assertAlpha255(50), assertAlpha255(50)]);

  const bypass = describeRoP3MissionPopDraw({ x: 240, y: 8, alpha: 0x64, alpha2: 100, id: 3 });
  assert.deepEqual(bypass.filter((o) => o.kind === 'text').map((o) => o.alpha255), [255, 255], 'alpha2==100 skips HF_SetAlpha (@0x34804-08)');
});

test('GameFrame_drawTitle and MissionData_drawBase render exact HF_DrawPixel integer RGB565 over actual backgrounds', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(A3, 'manifest.json'), 'utf8'));
  const fontData = JSON.parse(fs.readFileSync(path.join(A3, 'font-glyphs.json'), 'utf8'));
  const realFont = createBitmapFont(fontData);
  const realFontAsset = { font: realFont, layout: layoutRoP3Text, drawPage: drawRoP3Page };

  const TITLE = bankChildren(manifest, 'i/MGR_TITLE');
  const CM = bankChildren(manifest, 'i/MGR_CM');

  // Shipped map-0 title: APK VFS d/DI_08 row 0 is "감옥" (bytes 060004b0a8bfc100 at offset 305854).
  // GameFrame_drawTitle @0x4f978: states 7 (alpha 30), 8 (alpha 80), 17 (alpha 50), 10 (opaque 255).
  // Native: Map_drawMapTitle @0x74b34 executes bl HF_SetColor @0x74b70 with literal 0x00ccc1a2 @0x74ba8
  // before ItemData_DrawTextAnchor @0x74b94, so banner title ink is #ccc1a2 (opaque RGB565 0xce14).
  // Compares complete glyph region over shipped i/MGR_TITLE artwork against independent APK-derived oracle.
  for (const [step, rawAlpha, expectedGlyphPixels] of [
    [7, 30, 70],
    [8, 80, 78],
    [17, 50, 78],
    [10, 255, 78],
  ]) {
    const ops = describeHudTitleBannerDraw({ step, roomTitle: '감옥', lcd: LCD });
    const cBg = makeCanvas(240, 400);
    paintRoP3HudTitleBanner(cBg, ops.filter((o) => o.kind !== 'centerText'), { banks: { 'i/MGR_TITLE': TITLE } });

    const cFull = makeCanvas(240, 400);
    paintRoP3HudTitleBanner(cFull, ops, { banks: { 'i/MGR_TITLE': TITLE }, font: realFontAsset });

    let diffCount = 0;
    for (let y = 199; y < 199 + 11; y += 1) {
      for (let x = 109; x < 109 + 22; x += 1) {
        const bgWord = cBg.getWord565(x, y);
        const fullWord = cFull.getWord565(x, y);
        if (fullWord !== bgWord) {
          diffCount += 1;
          const expected = independentHfBlend(bgWord, 0xcc, 0xc1, 0xa2, rawAlpha);
          assert.equal(fullWord, expected, `title pixel (${x},${y}) step ${step} alpha ${rawAlpha} matches native HF_DrawPixel @0x640c4`);
        }
      }
    }
    assert.equal(diffCount, expectedGlyphPixels, `step ${step} covers ${expectedGlyphPixels} glyph pixels`);
  }

  // Mission popup over shipped i/MGR_CM artwork (child 0x10 and gradient strips):
  // alpha2 = 50: raw HF byte 50 blends title (#a7a090) and label (#ac9669) against actual background.
  // Note: native HF_DrawPixel @0x640c4 over black yields 0x20e3 (correcting 0x20e2 claim).
  // alpha2 = 100 bypass: draws fully opaque (alpha 255).
  for (const [alpha2, effAlpha] of [[50, 50], [100, 255]]) {
    const ops = describeRoP3MissionPopDraw({ x: 240, y: 8, alpha: 0x64, alpha2, id: 3 });
    const cBg = makeCanvas(240, 400);
    paintRoP3MissionPop(cBg, ops.filter((o) => o.kind !== 'text'), { cm: CM });

    const cFull = makeCanvas(240, 400);
    paintRoP3MissionPop(cFull, ops, { cm: CM, font: realFontAsset, text: (op) => (op.role === 'title' ? '탈락자 발생' : '달성') });

    let diffCount = 0;
    let titleMatch = 0;
    let labelMatch = 0;
    for (let y = 21; y < 21 + 11; y += 1) {
      for (let x = 130; x < 240; x += 1) {
        const bgWord = cBg.getWord565(x, y);
        const fullWord = cFull.getWord565(x, y);
        if (fullWord !== bgWord) {
          diffCount += 1;
          const expTitle = independentHfBlend(bgWord, 167, 160, 144, effAlpha);
          const expLabel = independentHfBlend(bgWord, 172, 150, 105, effAlpha);
          if (fullWord === expTitle) {
            titleMatch += 1;
          } else if (fullWord === expLabel) {
            labelMatch += 1;
          } else {
            assert.fail(`pixel at (${x},${y}) full=0x${fullWord.toString(16)} matches neither title nor label expected blend`);
          }
        }
      }
    }
    assert.equal(diffCount, 304, `complete mission glyph region has 304 pixels (alpha2=${alpha2})`);
    assert.equal(titleMatch, 219, '219 title pixels match independent oracle');
    assert.equal(labelMatch, 85, '85 label pixels match independent oracle');
  }

  // Exact native HF_DrawPixel @0x640c4 calculation check over black (dest 0):
  // #a7a090 (167, 160, 144) with alpha 50 yields exactly 0x20e3 (rFull=8350->0x2000, gFull=8000->0x00e0, bFull=7200->0x0003).
  assert.equal(independentHfBlend(0, 167, 160, 144, 50), 0x20e3, 'HF_DrawPixel @0x640c4 gives 0x20e3 over black');
});
});

// --- tests/rop3-text-rgb565-faithful.test.js ---
await __suiteDescribe("rop3-text-rgb565-faithful", async () => {
// Native HF_GetColorBy @ 0x63838, MC_grpGetPixelFromRGB @ 0x91be0, HF_DrawPixel @ 0x63f78:
// All text ink colors, including CTT escapes ($ = 0xa32d24 -> 0xa164, | = 0xab5636 -> 0xaaa6)
// and base pen colors, are quantized to RGB565 in the 16-bit framebuffer.

test('drawRoP3Page quantizes CTT escape and base colors to RGB565 (HF_GetColorBy 0x63838, MC_grpGetPixelFromRGB 0x91be0)', () => {
  const drawnGlyphs = [];
  const fakeCtx = {
    fillRect() {},
  };
  const fakeFont = {
    drawGlyph(_ctx, ch, x, y, color) {
      drawnGlyphs.push({ ch, x, y, color });
    },
  };

  // Test with '$' ($[1.밀실탈출:검은방3]) and '|'
  const layout = layoutRoP3Text('$A|B', { defaultColor: '#c7bdad' });
  drawRoP3Page(fakeCtx, fakeFont, layout.pages[0], 0, 0);

  assert.equal(drawnGlyphs.length, 2);
  // Raw $ is #a32d24; 565-quantized is #a52c21 (0xa164)
  assert.equal(drawnGlyphs[0].color, '#a52c21', 'CTT escape $ must be quantized to RGB565 #a52c21');
  // Raw | is #ab5636; 565-quantized is #ad5531 (0xaaa6)
  assert.equal(drawnGlyphs[1].color, '#ad5531', 'CTT escape | must be quantized to RGB565 #ad5531');

  // Test drawRoP3PageAligned with base color #c7bdad
  drawnGlyphs.length = 0;
  const layoutBase = layoutRoP3Text('A', { defaultColor: '#c7bdad' });
  drawRoP3PageAligned(fakeCtx, fakeFont, layoutBase.pages[0], 10, 20);
  assert.equal(drawnGlyphs.length, 1);
  // #c7bdad quantized to 565: 0xc7>>3=24 (up5=198=0xc6), 0xbd>>2=47 (up6=190=0xbe), 0xad>>3=21 (up5=173=0xad) -> #c6bead
  assert.equal(drawnGlyphs[0].color, '#c6bead', 'base color must be quantized to RGB565');
});

test('credits roll text quantizes CTT escape heading colors to RGB565', () => {
  const drawnGlyphs = [];
  const fakeCtx = {
    save() {},
    restore() {},
    fillRect() {},
    set fillStyle(_v) {},
    set globalAlpha(_v) {},
  };
  const fontAssets = {
    font: {
      font: {
        drawGlyph(_ctx, ch, x, y, color) {
          drawnGlyphs.push({ ch, x, y, color });
        },
      },
      layout: layoutRoP3Text,
      drawPage: drawRoP3Page,
    },
  };

  const state = createRoP3CreditsState({ text: '|Header', lineCount: 1 });
  const plan = describeRoP3CreditsDraw(state);
  paintRoP3CreditsPlan(fakeCtx, plan, fontAssets);

  assert.ok(drawnGlyphs.length > 0);
  assert.equal(drawnGlyphs[0].color, '#ad5531', 'heading | glyph must be drawn with RGB565 color #ad5531');
});
});

// --- tests/rop3-timer-hud-built.test.js ---
await __suiteDescribe("rop3-timer-hud-built", async () => {
/** Pack-3 TIMER HUD proof — the countdown strip GameFrame_drawTimer @0x5129c
 *  paints (paint block @0x51430, bank `i/MGR_TIMER` = `_cTimerImage @0xbcbb0`
 *  GOT+0x5d4) is BUILT and CALLED in the port: `src/packs/rop3/presentation/render/timer-hud.js`
 *  (plan + paint, every value with its address) and the seam
 *  `describeChapterClock`/`paintChapterClock` in `src/packs/rop3/presentation/render/hud.js`.
 *
 *  Proven here at the native 240x400 AND a second live size (320x480):
 *  the 8 MM:SS:CC cells land on the LIVE anchors (x = CX-0x22 with the
 *  +T/+7 advance chain @0x515a0/@0x518f8, y = the Map_getDPY @0x72408 value
 *  the reader passes), each digit is byte-exact the strip child cropped at
 *  cell*(W/11) (@0x51560 magic 0x2e8ba2e9: 99/11 = 9; colon = cell 10,
 *  crop 90 @0x51830-4), a known time renders the right digits, the alarm
 *  state flips strictly at tickSecs*1000 (> only @0x5134c-@0x51364) and
 *  agrees with the VM poll's own firing line, the strip is HIDDEN for the
 *  silent style-0 clock / unarmed clock / EventMgr-owned frames (dialogue,
 *  select, popup) and VISIBLE through the minigame PLAY frame (the block is
 *  above the @0x51330 arg gate), the expiry handoff (bit 44 + TimerOff +
 *  checkAndDoEvent(255,3)) still fires — then the strip disappears.
 *  A blank canvas scores 0; missing bank/children fail closed BY NAME.
 *  Images are NEVER opened/attached: dimensions, sha256 and pixel counts
 *  decoded straight from the served PNG bytes (independent zlib oracle,
 *  same pattern as tests/rop3-select-paint-clock.test.js).
 *
 *  Run individually: `node --test tests/rop3-timer-hud-built.test.js`.
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');

/* ---------------- served-record oracle (manifest + PNG bytes) ---------------- */

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'manifest.json'), 'utf8'));
const timerRec = manifest.records.find((r) => r.name === ROP3_TIMER_HUD.record) ?? { imageIds: [] };

function servedChild(idx) {
  const entry = manifest.images.find((e) => e.id === timerRec.imageIds[idx]);
  assert.ok(entry, `manifest images entry for child ${idx}`);
  const file = path.join(ROOT, 'public', entry.src.replace(/^\/+/, ''));
  const raw = fs.readFileSync(file);
  const sha = createHash('sha256').update(raw).digest('hex');
  assert.equal(sha, entry.sha256, `served PNG child ${idx} sha256 matches`);
  return decodePngRgba(raw);
}

function decodePngRgba(raw) {
  assert.equal(raw.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  const w = raw.readUInt32BE(16);
  const h = raw.readUInt32BE(20);
  assert.equal(raw[24], 8);
  assert.equal(raw[25], 6);
  const idat = [];
  let offset = 8;
  while (offset < raw.length) {
    const len = raw.readUInt32BE(offset);
    const type = raw.subarray(offset + 4, offset + 8).toString();
    if (type === 'IDAT') idat.push(raw.subarray(offset + 8, offset + 8 + len));
    offset += 12 + len;
    if (type === 'IEND') break;
  }
  const data = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * 4;
  const px = new Uint8ClampedArray(w * h * 4);
  let pos = 0;
  for (let y = 0; y < h; y += 1) {
    const filter = data[pos++];
    for (let x = 0; x < stride; x += 1) {
      const i = y * stride + x;
      const a = x >= 4 ? px[i - 4] : 0;
      const b = y > 0 ? px[i - stride] : 0;
      const c = x >= 4 && y > 0 ? px[i - stride - 4] : 0;
      let recon = data[pos++];
      if (filter === 1) recon = (recon + a) & 0xff;
      else if (filter === 2) recon = (recon + b) & 0xff;
      else if (filter === 3) recon = (recon + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        recon = (recon + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
      } else assert.equal(filter, 0);
      px[i] = recon;
    }
  }
  return { width: w, height: h, px };
}

/* Lazy once — proven INSIDE the first test (a top-level throw would kill the file). */
let PLATE = null;
let STRIP = null;
test('served record: i/MGR_TIMER is manifest rec 110 with the two blitted children (50x21 plate + 99x14 strip)', () => {
  assert.ok(manifest.records.some((r) => r.name === ROP3_TIMER_HUD.record), 'i/MGR_TIMER is in the pack-3 manifest');
  assert.equal(timerRec.index, ROP3_TIMER_HUD.recordIndex, 'record index matches the pinned table');
  assert.equal(timerRec.sha256, 'ae9b50fcd30ed5cf4d1dbf077d9d7427b51c91fdd7f13ee7a87c5f2ba35c52bf', 'record sha256 pinned');
  assert.equal(timerRec.imageIds.length, 2, 'the poll blits a 2-child record: plate + strip');
  PLATE = servedChild(0);
  STRIP = servedChild(1);
  assert.deepEqual([PLATE.width, PLATE.height], [50, 21], 'served plate is the 50x21 child');
  assert.deepEqual([STRIP.width, STRIP.height], [99, 14], 'served strip is the 99x14 child');
  assert.equal(STRIP.width % ROP3_TIMER_HUD.cells, 0, `strip divides into ${ROP3_TIMER_HUD.cells} cells (T=${STRIP.width / ROP3_TIMER_HUD.cells} — the @0x51560 magic /11)`);
});

/* ---------------- software canvas (measures LANDED pixels) ---------------- */

function makeCanvas(W, H) {
  const px = new Uint8ClampedArray(W * H * 4);
  // [p3-G2] transform state (translate/scale) + save/restore: the plate's
  // SECOND GM_DrawEffect pass runs with desc+0x14 = 8 (H-mirror, @0x514ec-
  // @0x514f0) through ctx.translate+scale, exactly like the room narrow-mirror
  // path. move-back-means: an identity-only sink cannot model that pass —
  // @0x51520 str #9,[sp,#0x30] pairs with the mirror word, not a plain blit.
  const state = { alpha: 1, a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const stack = [];
  const sink = {
    px, W, H,
    canvas: { width: W, height: H },
    get globalAlpha() { return state.alpha; },
    set globalAlpha(v) { state.alpha = v; },
    save() { stack.push({ ...state }); },
    restore() { const s = stack.pop(); if (s) Object.assign(state, s); },
    translate(tx, ty) { state.e += tx * state.a + ty * state.c; state.f += tx * state.b + ty * state.d; },
    scale(sx, sy) { state.a *= sx; state.b *= sy; state.c *= sx; state.d *= sy; },
    fillRect(x, y, w, h) {
      const r = parseInt(String(this.fillStyle).slice(1, 3), 16);
      const g = parseInt(String(this.fillStyle).slice(3, 5), 16);
      const b = parseInt(String(this.fillStyle).slice(5, 7), 16);
      for (let row = 0; row < h; row += 1) {
        const yy = Math.round(y + row);
        if (yy < 0 || yy >= H) continue;
        for (let col = 0; col < w; col += 1) {
          const xx = Math.round(x + col);
          if (xx < 0 || xx >= W) continue;
          const d = (yy * W + xx) * 4;
          px[d] = r; px[d + 1] = g; px[d + 2] = b; px[d + 3] = 255;
        }
      }
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row += 1) {
        for (let col = 0; col < w; col += 1) {
          const sx = x + col; const sy = y + row;
          if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue;
          const s = (sy * W + sx) * 4; const d = (row * w + col) * 4;
          data[d] = px[s]; data[d + 1] = px[s + 1]; data[d + 2] = px[s + 2]; data[d + 3] = px[s + 3];
        }
      }
      return { width: w, height: h, data };
    },
    putImageData(img, x, y) {
      const w = img.width; const h = img.height;
      for (let row = 0; row < h; row += 1) {
        for (let col = 0; col < w; col += 1) {
          const dx = x + col; const dy = y + row;
          if (dx < 0 || dy < 0 || dx >= W || dy >= H) continue;
          const s = (row * w + col) * 4; const d = (dy * W + dx) * 4;
          px[d] = img.data[s]; px[d + 1] = img.data[s + 1]; px[d + 2] = img.data[s + 2]; px[d + 3] = img.data[s + 3];
        }
      }
    },
    drawImage(img, ...a) {
      let sx = 0; let sy = 0; let sw = img.width; let sh = img.height; let dx; let dy; let dw; let dh;
      if (a.length === 2) [dx, dy] = a;
      else if (a.length === 4) { sx = 0; sy = 0; [dx, dy, dw, dh] = a; }
      else if (a.length === 8) [sx, sy, sw, sh, dx, dy, dw, dh] = a;
      else throw new Error(`canvas sink: unsupported drawImage(${a.length})`);
      dw = dw ?? img.width; dh = dh ?? img.height;
      for (let row = 0; row < dh; row += 1) {
        for (let col = 0; col < dw; col += 1) {
          const ux = dx + col + 0.5;
          const uy = dy + row + 0.5;
          const xx = Math.floor(state.a * ux + state.c * uy + state.e);
          const yy = Math.floor(state.b * ux + state.d * uy + state.f);
          if (xx < 0 || xx >= W || yy < 0 || yy >= H) continue;
          const srcY = sy + Math.min(sh - 1, Math.floor((row * sh) / dh));
          const srcX = sx + Math.min(sw - 1, Math.floor((col * sw) / dw));
          const s = (srcY * img.width + srcX) * 4;
          const sa = img.px[s + 3];
          if (sa === 0) continue;
          const d = (yy * W + xx) * 4;
          px[d] = img.px[s];
          px[d + 1] = img.px[s + 1];
          px[d + 2] = img.px[s + 2];
          px[d + 3] = Math.max(px[d + 3], Math.round(sa * state.alpha));
        }
      }
    },
  };
  return sink;
}

const wordAt = (canvas, x, y) => {
  const d = (y * canvas.W + x) * 4;
  return ((canvas.px[d] >> 3) << 11) | ((canvas.px[d + 1] >> 2) << 5) | (canvas.px[d + 2] >> 3);
};
const setWord = (canvas, x, y, word) => {
  const d = (y * canvas.W + x) * 4;
  const [r, g, b] = rop3Expand565(word);
  canvas.px[d] = r; canvas.px[d + 1] = g; canvas.px[d + 2] = b; canvas.px[d + 3] = 255;
};
const fillWord = (canvas, word) => {
  const [r, g, b] = rop3Expand565(word);
  for (let i = 0; i < canvas.px.length; i += 4) {
    canvas.px[i] = r; canvas.px[i + 1] = g; canvas.px[i + 2] = b; canvas.px[i + 3] = 255;
  }
};

const countLit = (canvas) => {
  let n = 0;
  for (let i = 3; i < canvas.px.length; i += 4) if (canvas.px[i] > 0) n += 1;
  return n;
};
const boxCount = (canvas, x, y, w, h) => {
  let n = 0;
  for (let row = 0; row < h; row += 1) {
    const yy = y + row;
    if (yy < 0 || yy >= canvas.H) continue;
    for (let col = 0; col < w; col += 1) {
      const xx = x + col;
      if (xx < 0 || xx >= canvas.W) continue;
      if (canvas.px[(yy * canvas.W + xx) * 4 + 3] > 0) n += 1;
    }
  }
  return n;
};
const boxBytes = (canvas, x, y, w, h) => {
  const out = [];
  for (let row = 0; row < h; row += 1) for (let col = 0; col < w; col += 1) {
    const d = ((y + row) * canvas.W + x + col) * 4;
    out.push(canvas.px[d], canvas.px[d + 1], canvas.px[d + 2], canvas.px[d + 3]);
  }
  return out;
};
/** What the sink LANDS for one glyph box on a blank canvas: the cropped strip
 *  cell where its alpha > 0 (1:1 crop), the plate pair under the keyed
 *  transparent pixels, else blank. This is the byte-exact oracle for
 *  "the digits ARE the strip children cropped at cell*T". */
const landedCellBytes = (p, g) => {
  const out = [];
  const plate = p.plate;
  for (let row = 0; row < g.h; row += 1) {
    const yy = g.y + row;
    for (let col = 0; col < g.w; col += 1) {
      const xx = g.x + col;
      let px4 = null;
      // reverse draw order: last cell (or plate) with alpha>0 owns the pixel
      for (let i = p.glyphs.length - 1; i >= 0; i -= 1) {
        const q = p.glyphs[i];
        if (xx < q.x || xx >= q.x + q.w || yy < q.y || yy >= q.y + q.h) continue;
        const si = ((yy - q.y) * STRIP.width + q.cropX + (xx - q.x)) * 4;
        if (STRIP.px[si + 3] > 0) { px4 = [STRIP.px[si], STRIP.px[si + 1], STRIP.px[si + 2], STRIP.px[si + 3]]; break; }
      }
      if (!px4) {
        // [p3-G2] the mirrored pair under the keyed digits: pass 1 (plain,
        // 0x10/0x21) covers [CX-50..CX] verbatim, pass 2 (H-mirror, 8/9)
        // covers [CX..CX+50] source-flipped. move-back-means: both halves
        // are the SAME 50x21 child (@0x514e8/@0x5154c bl GM_DrawEffect).
        const py = yy - plate.y;
        if (py >= 0 && py < PLATE.height && xx >= plate.x - PLATE.width && xx < plate.x + PLATE.width) {
          const srcX = xx < plate.x ? xx - (plate.x - PLATE.width) : (plate.x + PLATE.width - 1) - xx;
          const pi = (py * PLATE.width + srcX) * 4;
          if (PLATE.px[pi + 3] > 0) px4 = [PLATE.px[pi], PLATE.px[pi + 1], PLATE.px[pi + 2], PLATE.px[pi + 3]];
        }
        if (!px4) px4 = [0, 0, 0, 0];
      }
      out.push(...px4);
    }
  }
  return out;
};

/* ---------------- live display halves (NEVER baked per-size numbers) ------ */

const lcdFor = (W, H) => Object.freeze({ CX: W >> 1, CY: H >> 1, W, H, dpy: (H - 310) >> 1 }); // Map_initVar DPY (cursor3.js ROP3_DP formula)
const LCD_A = lcdFor(240, 400); // CX 120 / CY 200 / dpy 45 (ROP3_DP.y)
const LCD_B = lcdFor(320, 480); // CX 160 / CY 240 / dpy 85

/* ---------------- session helpers (faithful-suite shapes) ---------------- */

function freshRoP3() {
  return new RoP3GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
}
/** Two scenes with an empty entry chunk (faithful-suite shape) so the
 *  minigame exit can re-enter its ORIGIN (resolveMinigame -> enterMap), plus
 *  an alarm chunk (cond 1 -> empty func 1: a HIT that consumes the tick). */
function navMaps() {
  const mk = (id) => ({
    id, sceneId: id, imageId: 0, doors: [], sprites: [],
    conditions: { count: 2, chunks: [{ id: 0, hex: '' }, { id: 1, position: 0, length: 1, hex: '01' }] },
    functions: {
      count: 2,
      chunks: [
        { id: 0, position: 0, length: 0, hex: '' },
        { id: 1, position: 0, length: 0, hex: '' },
      ],
    },
    strings: { entries: [] },
  });
  return [mk(92), mk(93)];
}
function freshNavRoP3() {
  const sess = new RoP3GameSession({
    maps: navMaps(), sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  sess.enterMap(92);
  return sess;
}
function runOp(session, op, operands) {
  return session.execute({ id: 0, pc: 0 }, { opcode: op, operands: [...operands], offset: 0 });
}
const style1Armed = () => {
  const s = freshRoP3();
  runOp(s, 31, [60, 0, 1]); // 60 s chapter clock, STYLE 1 (frame+0x29)
  s.pauseRoP3Timers(false);
  return s;
};

/* ================================ the plan =============================== */

test('plan @240x400: 65432 ms paints 01:05:32 — cells, crops, x chain, live y', () => {
  const p = planRoP3TimerHud({ lcd: LCD_A, remainingMs: 65432, alarm: false, visible: true });
  assert.equal(p.cellWidth, 9, 'T = 99/11 (magic 0x2e8ba2e9 @0x51560)');
  assert.deepEqual(p.glyphs.map((g) => g.x), [86, 95, 104, 111, 120, 129, 136, 145],
    'x = CX-0x22 @0x515a0, +9 per digit, +7 after each colon @0x518f8/@0x51b08');
  assert.deepEqual(p.glyphs.map((g) => g.cropX), [0, 9, 90, 0, 45, 90, 36, 27],
    'crop = cell*T; colons at cell 10 (crop 90, @0x51830-@0x51838 mul #10)');
  assert.deepEqual(p.glyphs.map((g) => `${g.kind}:${g.cell}`),
    ['digit:0', 'digit:1', 'colon:10', 'digit:0', 'digit:5', 'colon:10', 'digit:4', 'digit:3']);
  assert.equal(p.glyphs[0].y, LCD_A.dpy, 'y = Map_getDPY @0x72408 (live 45 at 400 px)');
  assert.ok(p.glyphs.every((g) => g.w === 9 && g.h === 14), 'cell 9x14 (Gbm_getHeight(global,1) @0x51590)');
  assert.equal(p.plate.x, LCD_A.CX, 'plate x = CX (@0x514e0 r1=(s16)CX)');
  assert.equal(p.plate.y, LCD_A.dpy, 'plate y = DPY (@0x514d4 r2=(s16)Map_getDPY)');
  assert.deepEqual(p.plate.passes.map((x) => [x.mode, x.code]), [[0x10, 0x21], [0x08, 0x09]],
    'both GM_DrawEffect passes @0x514e8/@0x5154c keep their descriptor words');
  assert.deepEqual(rop3ClockDigits(65432), { minTens: 0, minOnes: 1, secTens: 0, secOnes: 5, csTens: 4, csOnes: 3 });
});

test('plan @320x480: the same time rides the LIVE halves (nothing baked)', () => {
  const p = planRoP3TimerHud({ lcd: LCD_B, remainingMs: 65432, alarm: false, visible: true });
  assert.deepEqual(p.glyphs.map((g) => g.x), [126, 135, 144, 151, 160, 169, 176, 185]);
  assert.equal(p.glyphs[0].y, 85, '(480-310)>>1 = 85, live');
  assert.equal(p.plate.x, 160);
  const q = planRoP3TimerHud({ lcd: LCD_B, frames: 1309, alarm: false, visible: true });
  assert.equal(q.remainingMs, 65450, 'frames twin: 50 ms VM tick (ROP3_TICK_MS)');
  assert.throws(() => planRoP3TimerHud({ lcd: LCD_B, remainingMs: 1, frames: 1, visible: true }), /EXACTLY ONE/);
  assert.throws(() => planRoP3TimerHud({ lcd: { CX: 120, CY: 'x', W: 240, H: 400 }, remainingMs: 1 }), /integer/);
});

/* ================================ the paint ============================== */

test('paint @240x400: per-glyph pixel counts > 0, plate pair lands, blank canvas 0', () => {
  const canvas = makeCanvas(240, 400);
  fillWord(canvas, 0x8410); // 0x808080 destination: the multiply plate needs a non-zero base
  const p = planRoP3TimerHud({ lcd: LCD_A, remainingMs: 65432, alarm: false, visible: true });
  const audit = paintRoP3TimerHud(canvas, p, { banks: { [ROP3_TIMER_HUD.record]: [PLATE, STRIP] } });
  assert.equal(audit.painted, 10, '2 plate passes + 8 cells (@0x514e8/@0x5154c + @0x51754..@0x51c2c)');
  assert.deepEqual(audit.missing, []);
  const changedInBox = (x, y, w, h) => {
    let n = 0;
    for (let row = 0; row < h; row += 1) for (let col = 0; col < w; col += 1) {
      const xx = x + col; const yy = y + row;
      if (xx < 0 || yy < 0 || xx >= 240 || yy >= 400) continue;
      if (wordAt(canvas, xx, yy) !== 0x8410) n += 1;
    }
    return n;
  };
  for (const g of p.glyphs) {
    assert.ok(changedInBox(g.x, g.y, g.w, g.h) > 0, `cell x=${g.x} paints non-zero pixels`);
  }
  assert.ok(changedInBox(p.plate.x - PLATE.width, p.plate.y, PLATE.width * 2, PLATE.height) > 0, 'the plate pair paints at [CX-50..CX+50] (pass1 0x10/0x21 + pass2 8/9)');
  // outside EVERY pinned box the canvas stays blank: the ops land WHERE the
  // addresses say and nowhere else. [p3-G2] the plate pair now spans BOTH
  // sides of CX: pass 1 (0x10/0x21) [CX-50..CX], pass 2 (8/9) [CX..CX+50]
  // — move-back-means: @0x51474 `mov r3,#0x21; str r3,[sp,#0x30]` (RIGHT|TOP)
  // puts the first 50x21 blit to the LEFT of the (s16)CX x-word.
  const inBox = (x, y) =>
    (x >= p.plate.x - PLATE.width && x < p.plate.x + PLATE.width && y >= p.plate.y && y < p.plate.y + PLATE.height) ||
    p.glyphs.some((g) => x >= g.x && x < g.x + g.w && y >= g.y && y < g.y + g.h);
  let outside = 0;
  for (let y = 0; y < 400; y += 1) for (let x = 0; x < 240; x += 1) {
    if (wordAt(canvas, x, y) !== 0x8410 && !inBox(x, y)) outside += 1;
  }
  assert.equal(outside, 0, 'no pixel lands outside the plate/glyph boxes');
  const blank = makeCanvas(240, 400);
  const hidden = planRoP3TimerHud({ lcd: LCD_A, remainingMs: 65432, alarm: false, visible: false });
  const hAudit = paintRoP3TimerHud(blank, hidden, { banks: { [ROP3_TIMER_HUD.record]: [PLATE, STRIP] } });
  assert.equal(hAudit.painted, 0, 'an invisible plan paints NOTHING (gate, not art)');
  assert.equal(countLit(blank), 0, 'blank canvas scores 0');
});

test('digits ARE the strip children cropped at cell*T through the packed 565 leaf', () => {
  const canvas = makeCanvas(240, 400);
  fillWord(canvas, 0x8410);
  const p = planRoP3TimerHud({ lcd: LCD_A, remainingMs: 65432, alarm: false, visible: true });
  const audit = paintRoP3TimerHud(canvas, p, { banks: { [ROP3_TIMER_HUD.record]: [PLATE, STRIP] } });
  // The reference starts from the plate-only frame the production painter
  // built, then walks the plan's glyphs in draw order through the native
  // mode-4 table (the same order/overlap a Canvas painter must reproduce).
  const ref = makeCanvas(240, 400);
  fillWord(ref, 0x8410);
  paintRoP3TimerHud(ref, { ...p, glyphs: [] }, { banks: { [ROP3_TIMER_HUD.record]: [PLATE, STRIP] } });
  for (const g of p.glyphs) {
    const img = audit.images.find((i) => i.kind !== undefined && i.x === g.x);
    assert.equal(img.srcX, g.cropX, `cell ${g.kind} ${g.cell} reads source x=${g.cropX}`);
    let painted = 0;
    for (let row = 0; row < g.h; row += 1) {
      for (let col = 0; col < g.w; col += 1) {
        const sx = g.cropX + col;
        if (sx < 0 || sx >= STRIP.width) continue;
        const si = (row * STRIP.width + sx) * 4;
        if (STRIP.px[si + 3] === 0) continue;
        const sr = STRIP.px[si]; const sg = STRIP.px[si + 1]; const sb = STRIP.px[si + 2];
        const xx = g.x + col; const yy = g.y + row;
        const dst = wordAt(ref, xx, yy);
        const tR = blendTable(4, sr >> 3, dst >> 11);
        const tG = blendTable(4, (sg >> 2) >> 1, ((dst >> 5) & 0x3f) >> 1);
        const tB = blendTable(4, sb >> 3, dst & 0x1f);
        const word = ((tR << 11) | ((tG << 6) & 0x7e0) | (tB & 0x1f)) & 0xffff;
        setWord(ref, xx, yy, word);
        assert.equal(wordAt(canvas, xx, yy), word,
          `cell ${g.kind} ${g.cell} row ${row} col ${col} blends strip(${g.cropX + col},${row}) over the live destination`);
        painted += 1;
      }
    }
    assert.ok(painted > 0, `cell ${g.kind} ${g.cell} has opaque pixels in its ${g.w}x${g.h} crop`);
  }
});

test('a known time renders the right digit children (different times, different boxes)', () => {
  const render = (ms) => {
    const c = makeCanvas(240, 400);
    fillWord(c, 0x8410);
    const p = planRoP3TimerHud({ lcd: LCD_A, remainingMs: ms, alarm: false, visible: true });
    paintRoP3TimerHud(c, p, { banks: { [ROP3_TIMER_HUD.record]: [PLATE, STRIP] } });
    return { c, p };
  };
  const a = render(120000); // 02:00:00
  const b = render(340000); // 05:40:00
  assert.deepEqual(a.p.glyphs.map((g) => g.cropX), [0, 18, 90, 0, 0, 90, 0, 0], '02:00:00 cells');
  assert.deepEqual(b.p.glyphs.map((g) => g.cropX), [0, 45, 90, 36, 0, 90, 0, 0], '05:40:00 cells (MM=05, SS=40)');
  assert.deepEqual(b.p.glyphs.slice(0, 2).map((g) => g.cell), [0, 5]);
  assert.deepEqual(b.p.glyphs.slice(3, 5).map((g) => g.cell), [4, 0]);
  const changed = a.p.glyphs.filter((g, i) => g.cropX !== b.p.glyphs[i].cropX).map((g) => g.x);
  assert.deepEqual(changed, [95, 111], 'only the MM-ones and SS-tens boxes differ between 02:00:00 and 05:40:00');
  for (const x of [95, 111]) {
    const g = a.p.glyphs.find((q) => q.x === x);
    assert.notDeepEqual(boxBytes(a.c, g.x, g.y, g.w, g.h), boxBytes(b.c, g.x, g.y, g.w, g.h), `box x=${x} differs`);
  }
  const zero = render(0); // the @0x5165c clamp: 00:00:00 draws cell 0 everywhere
  assert.deepEqual(zero.p.glyphs.map((g) => g.cropX), [0, 0, 90, 0, 0, 90, 0, 0]);
});

/* ================================ the reader ============================== */

test('the strip follows the timer cell the READER reads (chapter style gate, R selector)', () => {
  const armed = style1Armed();
  assert.deepEqual(rop3ClockStripRead(armed.game, null), { visible: true, mode: 0, clock: 'chapter', remainingMs: 60000, alarm: false });
  const silent = freshRoP3();
  runOp(silent, 31, [60, 0, 0]); // style 0: counts SILENTLY (@0x5131c skips the paint block)
  assert.equal(rop3ClockStripRead(silent.game, null).visible, false, 'style-0 chapter clock paints nothing');
  const notOne = freshRoP3();
  runOp(notOne, 31, [60, 0, 2]); // @0x45ba8-@0x45bb0: cmp #1 / movne #0 — only style==1 sets frame+0x29
  assert.equal(notOne.game.timer2.style, 0, 'the cell stores the normalized FLAG, never the raw operand');
  const silentRead = rop3ClockStripRead(notOne.game, null);
  assert.equal(silentRead.visible, false, 'style 2 is a SILENT clock exactly like style 0');
  assert.equal(silentRead.alarm, false, 'quiet while remain is above the line');
  notOne.game.timer2.elapsedMs = 55000; // below the (still unarmed) default? tickTimeS fresh = -1
  runOp(notOne, 34, [8, 0, 18]);
  const silentAlarm = rop3ClockStripRead(notOne.game, null);
  assert.equal(silentAlarm.visible, false, 'still invisible — the paint gate is the style byte alone (@0x5131c)');
  assert.equal(silentAlarm.alarm, true, 'the @0x51334 block sits BELOW the paint gate: a silent clock still arms its alarm');
  const rOn = freshRoP3();
  runOp(rOn, 33, [45, 0]); // GameFrame_RTimerOn @0x4fe5c: sets the frame+0x58 selector
  const read = rop3ClockStripRead(rOn.game);
  assert.equal(rOn.game.rTimerOn, true, 'op33 raises the selector');
  assert.equal(read.clock, 'r', 'digits follow the R cell');
  assert.equal(read.visible, true, 'the R pass paints on the loaded byte alone (@0x512c4 gate, no style check)');
  assert.equal(read.remainingMs, 45000);
  assert.equal(read.alarm, false);
});

test('alarm state flips strictly at tickSecs*1000 and agrees with the VM poll line', () => {
  const s = style1Armed();
  runOp(s, 34, [8, 0, 18]); // _iTimerTickTime 8 s (CONSTANT-RAM until spent)
  assert.equal(rop3ClockStripRead(s.game).alarm, false, 'remain 60000: quiet');
  s.advanceGameClock(52000); // remain 8000 == threshold
  assert.equal(rop3ClockStripRead(s.game).alarm, false, '8000 !< 8000 — STRICT (tick*1000 > remain @0x5134c-@0x51364)');
  assert.equal(s.game.tickTimeS, 8, 'nothing fired at equality');
  s.game.timer2.elapsedMs = 52001; // step one ms over the line, as any delta would
  assert.equal(rop3ClockStripRead(s.game).alarm, true, '7999 < 8000: the reader flips at the SAME line');
  assert.equal(s.advanceGameClock(1), 'alarm-silent', 'the poll trips it on its next pass (chunk 18 has no loaded map)');
  assert.equal(s.game.tickTimeS, 8, 'miss keeps the pair armed (@0x51394 beq skips the @0x51cb4 disarm)');
  assert.equal(s.game.timer2.paused, true, 'the active clock froze (@0x51368 arm)');
  const frozen = rop3ClockStripRead(s.game);
  assert.equal(frozen.alarm, true, 'held: retries on the next room-idle poll');
  assert.equal(frozen.remainingMs, 7998, 'frozen at the crossing frame; a paused clock KEEPS painting its digits');
  assert.equal(frozen.visible, true, 'freeze is not unarm — style 1, loaded, limit > 0');
});

test('hidden when the clock is off / EventMgr owns the frame; VISIBLE through minigame PLAY', () => {
  const fresh = freshRoP3();
  assert.equal(rop3ClockStripRead(fresh.game).visible, false, 'unarmed: limit 0 returns before the paint block (@0x51404)');
  const armed = style1Armed();
  for (const wait of ['dialogue', 'select', 'popup']) {
    assert.equal(rop3ClockStripRead(armed.game, wait).visible, false, `${wait}: no drawTimer runs (EventMgr owns the frame)`);
  }
  for (const wait of [null, 'yield', 'minigame', 'title']) {
    assert.equal(rop3ClockStripRead(armed.game, wait).visible, true, `${wait}: the room poll runs (minigame tail @0x7dff4)`);
  }
  assert.equal(rop3ClockStripRead(armed.game, 'minigame').mode, 1, 'arg 1 marks the PLAY-frame poll (@0x7dfe8)');
});

/* ====================== expiry handoff still fires (pinned) ============== */

test('expiry converts, the pinned handoff fires, and the strip disappears after', () => {
  const s = style1Armed();
  s.game.timer2.elapsedMs = 59900; // 100 ms of chapter time left
  assert.equal(rop3ClockStripRead(s.game).remainingMs, 100, 'derived per frame, never stored');
  s.game.timer2.elapsedMs = 60000; // overspent — the @0x5165c clamp frame
  const last = rop3ClockStripRead(s.game);
  assert.equal(last.visible, true, 'the final frame still paints (00:00:00 before TimerOff runs)');
  const p = planRoP3TimerHud({ ...last, lcd: LCD_A });
  assert.deepEqual(p.glyphs.map((g) => g.cropX), [0, 0, 90, 0, 0, 90, 0, 0], 'clamped 00:00:00');
  const seen = [];
  const orig = s.dispatchEvent.bind(s);
  s.dispatchEvent = (t, e) => { seen.push([t, e]); return orig(t, e); };
  const fired = s.advanceGameClock(50);
  assert.equal(fired, 'expiry');
  assert.equal(getSwitchEventRop3(s.game, 44), 1, 'mov r0,#0x2c @0x502ec');
  assert.equal(s.game.timer2.limitMs, 0, 'bl TimerOff @0x502f8');
  assert.ok(seen.some(([t, e]) => t === 255 && e === 3), 'checkAndDoEvent(0xFF, 3) @0x502fc/@0x50300');
  assert.ok(s.effects.some((e) => e.type === 'timerExpiry' && e.eventBit === 44));
  assert.equal(rop3ClockStripRead(s.game).visible, false, 'TimerOff -> limit 0 -> the poll returns before the paint block');
});

/* ================================ the seam =============================== */

test('hud.js seam: no timer-named export, describe+paint wired, fail closed by NAME', () => {
  assert.deepEqual(Object.keys(rop3Hud).filter((k) => /timer/i.test(k)), [], 'the faithful D2 pin stands: hud.js exports no timer readout');
  const game = style1Armed().game;
  const plan = describeChapterClock(game, LCD_A, null);
  assert.equal(plan.visible, true, 'the seam reads the live cells');
  const canvas = makeCanvas(240, 400);
  const audit = paintChapterClock(canvas, plan, { banks: { [ROP3_TIMER_HUD.record]: [PLATE, STRIP] } });
  assert.equal(audit.painted, 10);
  const suppressed = describeChapterClock(game, LCD_A, 'dialogue');
  assert.equal(suppressed.visible, false);
  assert.equal(paintChapterClock(makeCanvas(240, 400), suppressed, { banks: { [ROP3_TIMER_HUD.record]: [PLATE, STRIP] } }).painted, 0);
  assert.throws(() => paintChapterClock(canvas, plan, { banks: {} }), /i\/MGR_TIMER missing \(fail closed\)/,
    'a missing RECORD fails closed by name');
  const onlyPlate = makeCanvas(240, 400);
  const a2 = paintChapterClock(onlyPlate, plan, { banks: { [ROP3_TIMER_HUD.record]: [PLATE] } });
  assert.deepEqual(a2.missing, ['i/MGR_TIMER[1]'], 'a missing CHILD fails closed BY NAME while the plate still paints');
  assert.equal(a2.painted, 2);
  const a3 = paintChapterClock(makeCanvas(240, 400), plan, { banks: { [ROP3_TIMER_HUD.record]: [PLATE, { width: 33, height: 7, px: new Uint8ClampedArray(33 * 7 * 4) }] } });
  assert.deepEqual(a3.missing, ['i/MGR_TIMER[1]@33x7'], 'foreign strip art is refused by name (never guessed cells)');
});

test('the clock through minigames: PLAY frames accrue, nothing fires mid-play, exit converts', () => {
  // Re-pins the D1 behaviour AT THE DISPLAY LEVEL: while PLAY the strip is
  // visible and its remaining drops every frame (no free time), while the
  // @0x51330 gate keeps alarm and expiry armed-and-silent.
  const s = freshNavRoP3();
  runOp(s, 31, [60, 0, 1]);
  s.pauseRoP3Timers(false);
  runOp(s, 34, [8, 0, 1]); // alarm -> chunk 1 (HIT: consumes on the first room poll)
  runOp(s, 23, [0, -1]); // minigame slot 0 (load pauses the clocks)
  s.tick(50);
  assert.equal(s.wait, 'minigame');
  const first = rop3ClockStripRead(s.game, 'minigame');
  assert.equal(first.visible, true, 'drawTimer(1) paints mid-play (block @0x51430 is above the gate)');
  s.advanceGameClock(50); // TimerPause(0) @0x50114 restamps the first PLAY anchor
  assert.equal(rop3ClockStripRead(s.game, 'minigame').remainingMs, first.remainingMs);
  s.advanceGameClock(500);
  assert.equal(rop3ClockStripRead(s.game, 'minigame').remainingMs, first.remainingMs - 500, 'time SPENT while playing');
  assert.equal(s.game.tickTimeS, 8, 'the alarm stays armed, unconsumed');
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'no expiry under arg 1');
  assert.equal(s.effects.some((e) => e.type === 'timerAlarm' || e.type === 'timerExpiry'), false);
  s.game.timer2.elapsedMs = 59950;
  s.advanceGameClock(50); // cross the limit mid-play: fires nothing
  assert.equal(getSwitchEventRop3(s.game, 44), 0);
  s.resolveMinigame({ id: 0, outcome: 'success' });
  const pBefore = rop3ClockStripRead(s.game, null);
  assert.equal(pBefore.remainingMs, 0, '00:00:00 is what the first room poll paints');
  s.tick(50); // first room-idle drawTimer(0): the armed alarm converts first (HIT -> consume)
  assert.equal(s.game.tickTimeS, -1, 'alarm consumed on the first room poll (@0x51cb4)');
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'one poll fires ONE event (@0x51cc8 return, never expiry here)');
  s.tick(50); // second room-idle poll: the pinned expiry handoff
  assert.equal(getSwitchEventRop3(s.game, 44), 1);
  assert.equal(rop3ClockStripRead(s.game, null).visible, false, 'gone after TimerOff');
});
});

// --- tests/rop3-title-blank-cell.test.js ---
await __suiteDescribe("rop3-title-blank-cell", async () => {
/** Pack 3 title painter — the leave-title action starts on a VALID EMPTY cell.
 *
 *  SP_drawSprite @0x8af58 draws exactly the clamped cell it is handed: the
 *  cell's part-count byte is loaded at 0x8b050 and a ZERO count branches
 *  straight to the return at 0x8afa0 (`mov r0, sb`), with no search for a
 *  later non-empty cell. s/SPR_TITLE action 5, dir 0 (the leave-title motion
 *  that Title_KeyPressed @0x3ff44 selects from idle motions 1..4, and whose
 *  cell Title_changeSprMot @0x3f8dc resets to 0) has 9 cells whose first
 *  partCount is 0 and whose second is 23. The first frame after the key must
 *  therefore paint NO TITLE parts.
 *
 *  Baseline probe: at 2ddfbaf65853b3acbb137348b5fd6fe4dc46bac3 the same call
 *  painted cell 1's 23 parts (drawSpriteCell3's firstFrame port policy).
 */

const readJson = (name) => JSON.parse(fs.readFileSync(new URL(`../public/assets3/${name}`, __TESTS_URL), 'utf8'));
const spritesJson = readJson('sprites.json');
const manifest = readJson('manifest.json');

const definition = (name) => {
  const s = spritesJson.sprites.find((x) => x.name === name && x.kind === 'definition');
  assert.ok(s, `sprite definition ${name} must be staged`);
  return parseSpriteRecord3(Uint8Array.from(s.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), name);
};
const imgs = new Map(manifest.images.map((i) => [i.id, i]));
const childDims = (recordName) => {
  const r = manifest.records.find((x) => x.name === recordName);
  assert.ok(r, `image container ${recordName} must be staged`);
  return (r.imageIds ?? []).map((id) => {
    const im = imgs.get(id);
    assert.ok(im, `image ${id} must be staged`);
    return { width: im.width, height: im.height };
  });
};
const surface = (dims, id) => ({
  __id: id, width: dims.width, height: dims.height,
  px: new Uint8ClampedArray(dims.width * dims.height * 4),
});

const SPR = { TITLE: definition('s/SPR_TITLE'), PRESS: definition('s/SPR_PRESS') };
const assets = {
  sprites: SPR,
  spriteImages: {
    TITLE: childDims('i/MGR_TITLE').map((d, i) => surface(d, `title-${i}`)),
    PRESS: childDims('i/MGR_PRESS').map((d, i) => surface(d, `press-${i}`)),
  },
  banks: {
    'i/IMG_TITLE_GRA': surface({ width: 120, height: 58 }, 'gra'),
    'i/IMG_GRADE_12': surface({ width: 70, height: 82 }, 'grade'),
    'i/IMG_EA': surface({ width: 152, height: 25 }, 'ea'),
  },
};

/** The zeroed 2D-context double the pack-3 node lane uses: the wide parts run
 *  the real 565 rasterizer and only need getImageData/putImageData. */
function makeCtx() {
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1,
    fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {},
    fillRect: (x, y, w, h) => ops.push(['fillRect', x, y, w, h]),
    drawImage: (img, x, y) => ops.push(['drawImage', img?.__id ?? 'img', x, y]),
    fillText: (t, x, y) => ops.push(['fillText', t, x, y]),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (data, x, y) => ops.push(['putImageData', x, y]),
  };
  return { ctx, ops };
}

test('S20-03: s/SPR_TITLE action 5 cell 0 is a shipped empty cell (partCount 0), cell 1 is 23', () => {
  const max = getMaxFrame3(SPR.TITLE, 5, 0);
  assert.equal(max, 8, 'action 5 has nine cells (0..8)');
  assert.equal(getCell3(SPR.TITLE, 5, 0, 0).partCount, 0, 'cell 0 has zero parts');
  assert.equal(getCell3(SPR.TITLE, 5, 0, 1).partCount, 23, 'cell 1 has 23 parts');
});

test('S20-03: the idle-title key press paints SPR_TITLE action 5 cell 0 as a blank frame', () => {
  // Title_KeyPressed @0x3ff44: idle motions 1..4 -> changeSprMot(5), titleCell = 0.
  const idle = { motion: 2, titleCell: 5, pressMot: 4, pressCell: 7, flag: 1 };
  const pressed = titleKeyPress(idle);
  assert.equal(pressed.event, null);
  assert.deepEqual([pressed.state.motion, pressed.state.titleCell], [5, 0]);

  const plan = describeRoP3TitleDraw(pressed.state);
  assert.equal(plan.draws[1].sprite, 'TITLE');
  assert.equal(plan.draws[1].action, 5);
  assert.equal(plan.draws[1].cell, 0);

  const { ctx } = makeCtx();
  const audit = paintRoP3TitlePlan(ctx, plan, assets);
  const title = audit.audit.find((a) => a.kind === 'sprite' && a.sprite === 'TITLE');
  // SP_drawSprite @0x8b050-@0x8b058: partCount 0 -> return @0x8afa0, no draw.
  // At 2ddfbaf this was 23 (cell 1 drawn one cell early).
  assert.equal(title.parts, 0, 'the first leave-title frame must not draw cell 1');
});

test('S20-03: the next animation cell still paints its 23 parts', () => {
  const plan = describeRoP3TitleDraw({ motion: 5, titleCell: 1, pressMot: 5, pressCell: 1, flag: 1 });
  const { ctx } = makeCtx();
  const audit = paintRoP3TitlePlan(ctx, plan, assets);
  const title = audit.audit.find((a) => a.kind === 'sprite' && a.sprite === 'TITLE');
  assert.equal(title.parts, 23, 'cell 1 draws normally once the state reaches it');
});
});
