/** GAME-PACK 3 (RoP3) served-pack shape + scenario/boot proofs (node only).
 *
 * The WAVE-1 bar for `?game=3`: the staged pack's shape, the SCR 7-byte
 * header decode on real scenes, the (RoP2-proven) room grammar over all 50
 * rooms, the registry entry, and a fake-renderer boot to the first room
 * painted from RoP3's own data. Browser proof is tests/headless
 * `rop3-boot-first-room` (run by the QA host, not here).
 *
 * Counts are the measured corpus facts (.analysis/rop3/PORT_PLAN.md §3 +
 * scripts/build_rop3_assets.py stdout): 1411 records / 1653 images / 49 ogg;
 * 50 rooms (50/50 exact-EOF), 221 SCR banks (221/221 exact-EOF),
 * 2923 cond chunks, 3774 func chunks, 11455 strings, 69 doors, 381 sprites,
 * 36 static objects.
 *
 * Reads the staged served pack; the corpus presence rule mirrors
 * tests/rop2-font-atlas.test.js (a declared corpus without the staged pack is
 * a FAILURE, never a silent skip).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadRoP3Scenario, backgroundName, objectImageName, spriteName, roomPlacements } from '../src/game/rop3/scenario.js';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import {
  DEFAULT_GAME_ID,
  ROP1_PACK,
  ROP2_PACK,
  ROP3_PACK,
  SERIES_PACKS,
  getGamePack,
} from '../src/game/registry.js';
import { FUNCTION_WIDTHS, CONDITION_WIDTHS, FUNCTION_OPCODE_MAX, CONDITION_CODE_MAX } from '../src/game/script.js';
import { FUNCTION_WIDTHS_ROP2, CONDITION_WIDTHS_ROP2 } from '../src/game/rop2/opcode.js';
import {
  CONDITION_CODE_MAX_ROP3,
  CONDITION_WIDTHS_ROP3,
  FUNCTION_OPCODE_MAX_ROP3,
  FUNCTION_WIDTHS_ROP3,
  ROP3_GEOMETRY,
} from '../src/game/rop3/opcode.js';
import { loadManifest } from '../src/resources/assets.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const A3 = path.join(ROOT, 'public', 'assets3');
const CORPUS = path.join(ROOT, '.analysis', 'rop3', 'assets');
const mapsFile = [path.join(A3, 'maps.json'), path.join(CORPUS, 'maps.json')].find((p) => fs.existsSync(p));
const staged = fs.existsSync(path.join(A3, 'manifest.json'));
// Honest skip ONLY for a dev checkout with neither the corpus nor the pack.
const DEV_SKIP = !mapsFile && !staged;

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function assertPackStaged(what) {
  assert.ok(staged,
    `public/assets3/${what} is missing although this environment declares the RoP3 pack `
    + `should exist (.analysis/rop3/assets corpus present). Silently skipping served-pack `
    + `oracles is forbidden: run scripts/stage-rop3-pack.mjs and re-run.`);
}

const corpus = () => readJson(mapsFile);

/* ------------------------------- registry ------------------------------- */

test('rop3 registry entry: pack 3 is playable from assets3/ with the native geometry', () => {
  assert.equal(DEFAULT_GAME_ID, 1, 'game 1 default unchanged');
  assert.equal(ROP3_PACK.id, 3);
  assert.equal(ROP3_PACK.slug, 'rop3');
  assert.equal(ROP3_PACK.title, '검은방 3');
  assert.equal(ROP3_PACK.playable, true);
  assert.equal(ROP3_PACK.dataBase, 'assets3/');
  assert.deepEqual([...ROP3_PACK.bootFiles], ['manifest.json', 'maps.json', 'font.json']);
  // 7-byte SCR header framing keeps game 3 OUT of the RoP2 'mf-plus-ms' host gate.
  assert.equal(ROP3_PACK.scenarioSource, 'mf-plus-ms7');
  assert.notEqual(ROP3_PACK.scenarioSource, ROP2_PACK.scenarioSource);
  assert.equal(ROP3_PACK.storage.profileKey, 'roomofprey3.profile');
  assert.equal(ROP3_PACK.storage.savePrefix, 'roomofprey3.save.');
  assert.equal(ROP3_PACK.storage.checkpointFormat, 'roomofprey3-checkpoint-v1');
  assert.equal(ROP3_PACK.storage.profileFormat, 'roomofprey3-profile-v1');
  // 107 function opcodes / 19 condition codes, identity-linked to the pack tables.
  assert.equal(ROP3_PACK.opcodes.functionOpcodeMax, 106);
  assert.equal(ROP3_PACK.opcodes.conditionCodeMax, 18);
  assert.equal(ROP3_PACK.opcodes.functionWidths, FUNCTION_WIDTHS_ROP3);
  assert.equal(ROP3_PACK.opcodes.conditionWidths, CONDITION_WIDTHS_ROP3);
  assert.equal(ROP3_PACK.opcodes.functionWidths.length, 107);
  assert.equal(ROP3_PACK.opcodes.conditionWidths.length, 19);
  assert.equal(ROP3_PACK.opcodes.branchCountSigned, true);
  assert.equal(ROP3_PACK.opcodes.nulInclusiveStrings, true);
  assert.equal(FUNCTION_OPCODE_MAX_ROP3, 106);
  assert.equal(CONDITION_CODE_MAX_ROP3, 18);
  assert.equal(ROP3_GEOMETRY.functionWidths, FUNCTION_WIDTHS_ROP3);
  // 30 endings, 4-byte LSB bank, ids 0..29 (setSwitchEndOn guard <= 0x1d).
  assert.deepEqual({ ...ROP3_PACK.endings }, { count: 30, bankBytes: 4, maxId: 29 });
  // 16 minigame slots with the static SUC/FAIL switch tables (0xa8114/0xa8124).
  assert.equal(ROP3_PACK.minigames.count, 16);
  assert.equal(ROP3_PACK.minigames.maxId, 15);
  assert.deepEqual([...ROP3_PACK.minigames.successSwitches], [51, 0xff, 52, 53, 54, 56, 58, 60, 62, 64, 66, 67, 0xff, 69, 71, 73]);
  assert.deepEqual([...ROP3_PACK.minigames.failureSwitches], [0xff, 0xff, 0xff, 0xff, 55, 57, 59, 61, 63, 65, 0xff, 0xff, 0xff, 70, 72, 74]);
  // d/DI_%02d catalogs + third-gen sprite grammar + HNF font.
  assert.equal(ROP3_PACK.catalogLayout, 'rop3-di02');
  assert.equal(ROP3_PACK.spriteGrammar, 'rop3-sps3');
  assert.equal(ROP3_PACK.fontPack, 'hnf');
  assert.equal(ROP3_PACK.audio.bgmPrefix, 'snd/S_BG_');
  assert.equal(ROP3_PACK.audio.sfxPrefix, 'snd/S_EFF_');
  assert.equal(ROP3_PACK.audio.pad, 2);
  assert.equal(getGamePack(3), ROP3_PACK);
  assert.equal(SERIES_PACKS[2], ROP3_PACK);
  // Game 4 is registered and playable now; what pack 3 needs is that pack 4 is a
  // DISTINCT entry, not that it is absent — assert the separation, not the flag.
  assert.equal(SERIES_PACKS[3].playable, true, 'game 4 is registered and playable');
  assert.notEqual(SERIES_PACKS[3], ROP3_PACK);
  assert.notEqual(SERIES_PACKS[3].dataBase, ROP3_PACK.dataBase);
  assert.notEqual(SERIES_PACKS[3].scenarioSource, ROP3_PACK.scenarioSource);
});

test('packs 1 and 2 are untouched: historical constants by identity', () => {
  assert.equal(ROP1_PACK.opcodes.functionWidths, FUNCTION_WIDTHS);
  assert.equal(ROP1_PACK.opcodes.conditionWidths, CONDITION_WIDTHS);
  assert.equal(ROP1_PACK.opcodes.functionOpcodeMax, FUNCTION_OPCODE_MAX);
  assert.equal(ROP1_PACK.opcodes.conditionCodeMax, CONDITION_CODE_MAX);
  assert.equal(ROP1_PACK.dataBase, 'assets/');
  assert.equal(ROP1_PACK.storage.profileKey, 'roomofprey.profile');
  assert.equal(ROP2_PACK.opcodes.functionWidths, FUNCTION_WIDTHS_ROP2);
  assert.equal(ROP2_PACK.opcodes.conditionWidths, CONDITION_WIDTHS_ROP2);
  assert.equal(ROP2_PACK.opcodes.functionOpcodeMax, 77);
  assert.equal(ROP2_PACK.opcodes.conditionCodeMax, 15);
  assert.equal(ROP2_PACK.dataBase, 'assets2/');
  assert.equal(ROP2_PACK.scenarioSource, 'mf-plus-ms');
  assert.deepEqual({ ...ROP2_PACK.endings }, { count: 30, bankBytes: 4, maxId: 29 });
  assert.equal(ROP2_PACK.storage.profileKey, 'roomofprey2.profile');
});

/* ------------------------------ staged shape ---------------------------- */

test('rop3 staged manifest: 1411 records / 1653 images / 49 ogg, pack-local URLs', { skip: DEV_SKIP }, () => {
  assertPackStaged('manifest.json');
  const manifestJson = readJson(path.join(A3, 'manifest.json'));
  assert.equal(manifestJson.summary.recordCount, 1411);
  assert.equal(manifestJson.summary.namedRecordCount, 1410);
  assert.equal(manifestJson.summary.uniqueImages, 1653);
  assert.equal(manifestJson.summary.coveredBytes, 14783042);
  assert.equal(manifestJson.records.length, 1411);
  assert.equal(manifestJson.images.length, 1653);
  assert.equal(manifestJson.audio.length, 49);
  // Served assets were extracted from v4 and are byte-identical in v6.
  assert.equal(manifestJson.source.apkName, 'roomofprey3_64bit_v4.apk');
  assert.ok(manifestJson.images.every((i) => i.src.startsWith('/assets3/images/')), 'images rebased to /assets3/');
  assert.ok(manifestJson.audio.every((a) => a.src.startsWith('/assets3/audio/')), 'audio rebased to /assets3/');
  const corpusManifest = path.join(CORPUS, 'manifest.json');
  if (fs.existsSync(corpusManifest)) {
    const source = readJson(corpusManifest);
    assert.equal(source.images.filter((i) => i.src.startsWith('/assets/images/')).length, source.images.length,
      'the extraction provenance corpus keeps /assets/ URLs (only the served copy is rebased)');
  }
  const manifest = loadManifest(manifestJson, { base: '/' });
  for (const name of ['mf/FILE_M_00', 'ms/SCR_M_00', 'mt/IMG_M_00', 'd/DI_05', 't/HFK', 'i/MGR_TITLE', 'snd/S_BG_00.ogg']) {
    assert.ok(manifest.recordByName.has(name), `record ${name} indexed`);
  }
});

test('rop3 staged JSONs: catalogs 11 groups, sprites audit, content, font audit', { skip: DEV_SKIP }, () => {
  assertPackStaged('catalogs.json');
  const cats = readJson(path.join(A3, 'catalogs.json'));
  assert.equal(Object.keys(cats.groups).length, 11);
  const counts = Object.values(cats.groups).sort((a, b) => a.name.localeCompare(b.name)).map((g) => g.count);
  assert.deepEqual(counts, [12, 100, 174, 77, 142, 30, 210, 93, 45, 20, 118], 'DI_00..10 row counts');

  const spr = readJson(path.join(A3, 'sprites.json'));
  assert.equal(spr.format, 'roomofprey3-sprite-audit-v1');
  // third-generation grammar: 448 SPR_* definitions carry VERBATIM payloads
  // (classification by record name only; no grammar claim — sprite job's).
  assert.equal(spr.definitions, 448);
  assert.equal(spr.rop1GrammarExact, 0);
  for (const s of spr.sprites.filter((x) => x.kind === 'definition').slice(0, 50)) {
    assert.equal(s.payloadHex.length, s.byteLength * 2, `${s.name} payload verbatim`);
  }

  const content = readJson(path.join(A3, 'content.json'));
  assert.equal(content.format, 'roomofprey3-content-v1');
  assert.equal(content.endings.length, 30);
  assert.equal(content.items.length, 174);
  assert.equal(content.keywords.length, 210);
  assert.equal(content.goals.length, 93);
  assert.equal(content.missions.length, 20);
  assert.equal(content.timeline.length, 118);

  const font = readJson(path.join(A3, 'font.json'));
  assert.equal(font.tables['t/HFK'].size, 12813, 'HFK grew 7929 -> 12813');
  assert.equal(font.tables['t/HIT'].identicalToRoP2, true);
  assert.equal(font.tables['t/HCT'].identicalToRoP2, true);
});

/* ------------------------------ room parse ------------------------------ */

test('rop3 room parse: the RoP2 grammar walks all 50 mf cores to exact EOF', { skip: !mapsFile }, () => {
  const maps = corpus();
  const scenario = loadRoP3Scenario(maps);
  assert.equal(scenario.mapCount, 50);
  assert.equal(scenario.sceneCount, 221);
  assert.equal(scenario.byRoom.size, 50);
  const ids = [...scenario.byRoom.keys()].sort((a, b) => a - b);
  assert.deepEqual([...ids.slice(0, 28)], [...Array(28).keys()], 'rooms 0..27');
  assert.deepEqual([...ids.slice(28)], [...Array(22).keys()].map((i) => i + 100), 'rooms 100..121');
  let doors = 0; let sprites = 0; let withEvent = 0; let statics = 0;
  for (const room of scenario.byRoom.values()) {
    assert.equal(room.consumedBytes, room.byteLength, `room ${room.id} exact-EOF`);
    doors += room.doors.length;
    sprites += room.sprites.length;
    withEvent += room.sprites.filter((s) => s.eventId !== null).length;
    statics += ['default', 'top', 'bottom'].reduce((n, k) => n + room.objects[k].length, 0);
    for (const door of room.doors) assert.ok(Number.isInteger(door.eventId));
  }
  assert.equal(doors, 69);
  assert.equal(sprites, 381);
  assert.equal(withEvent, 256);
  assert.equal(statics, 36);
  // Placements + RoP3 record naming (ino family renamed MGR_NO vs RoP2 IMG_NO).
  assert.deepEqual(roomPlacements(scenario.byRoom.get(0)), { doors: 1, statics: 1, sprites: 4, markers: 6 });
  assert.equal(backgroundName(3), 'mt/IMG_M_03');
  assert.equal(objectImageName(11), 'ino/MGR_NO_11');
  assert.equal(spriteName(0), 'sno/SPR_NO_00');
});

/* ---------------------------- SCR 7-byte header ------------------------- */

test('rop3 SCR banks: the 7-byte header decodes on real scenes, 221/221 exact-EOF', { skip: !mapsFile }, () => {
  const scenario = loadRoP3Scenario(corpus());
  const s0 = scenario.byScene.get(0);
  // SCR_M_00 = 01 02 01 | 00 room | ff music | 00 00 : cond u8 lengths, func u16.
  assert.deepEqual({ ...s0.header }, { widths: [1, 2, 1], condWidth: 1, funcWidth: 2, d2: 1, room: 0, music: 255, b5: 0, b6: 0 });
  assert.equal(s0.roomId, 0);
  assert.equal(s0.name, '감옥1');
  assert.equal(s0.floor, '지하1층');
  const s1 = scenario.byScene.get(1);
  assert.equal(s1.header.room, 0);
  assert.equal(s1.header.music, 1); // music lives in the SCR header (SCR[4])
  const s2 = scenario.byScene.get(2);
  assert.equal(s2.header.room, 1);
  assert.equal(s2.header.b5, 1);
  assert.equal(s2.header.b6, 1);
  // First scene 0 text bank keeps the RoP2 NUL-inside framing.
  assert.equal(s0.strings.entries[0].text.startsWith('$본 게임의 내용은'), true);
  assert.equal(s0.strings.entries[0].text.endsWith('&'), true);

  let condChunks = 0; let funcChunks = 0; let strings = 0; let exact = 0;
  for (const scene of scenario.byScene.values()) {
    exact += scene.scene.exactEof ? 1 : 0;
    condChunks += scene.conditions.count;
    funcChunks += scene.functions.count;
    strings += scene.strings.count;
    assert.ok(scene.conditions.lengthWidth === 0 || scene.conditions.lengthWidth === 1 || scene.conditions.lengthWidth === 2,
      'cond bank length width declared by header byte 0');
    assert.ok(scene.functions.lengthWidth === 0 || scene.functions.lengthWidth === 1 || scene.functions.lengthWidth === 2,
      'func bank length width declared by header byte 1');
    assert.ok(scenario.byRoom.has(scene.roomId), `scene ${scene.sceneId} links a real room`);
  }
  assert.equal(exact, 221, 'all 221 SCR banks parse to exact EOF');
  assert.equal(condChunks, 2923);
  assert.equal(funcChunks, 3774);
  assert.equal(strings, 11455);
  // The 7 empty 10-byte banks carry three zero-count banks but still a room.
  const empties = [...scenario.byScene.values()].filter((s) => s.scene.byteLength === 10);
  assert.equal(empties.length, 7);
  for (const e of empties) {
    assert.equal(e.conditions.count, 0);
    assert.equal(e.functions.count, 0);
    assert.equal(e.strings.count, 0);
  }
});

test('rop3 scenario join fails loud on unknown format / unknown room link, never a silent boot', { skip: !mapsFile }, () => {
  assert.throws(() => loadRoP3Scenario({ format: 'nope' }), /unexpected maps.json/);
  const bad = structuredClone(corpus());
  bad.scenes[0].header.room = 999;
  assert.throws(() => loadRoP3Scenario(bad), /unknown room 999/);
  const stale = structuredClone(corpus());
  stale.scenes[5].exactEof = false;
  assert.throws(() => loadRoP3Scenario(stale), /not an exact-EOF bank/);
});

/* --------------------------------- boot --------------------------------- */

function fakeRenderer(dimensions = new Map()) {
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    fillRect: (x, y, w, h) => ops.push(['fillRect', x, y, w, h]),
    strokeRect: (x, y, w, h) => ops.push(['strokeRect', x, y, w, h]),
    drawImage: (img, x, y) => ops.push(['drawImage', img.__id ?? 'img', x, y]),
    beginPath: () => {},
    rect: () => {},
    roundRect: () => {},
    fill: () => {},
    // The room painter now blits wide drawEffect parts through the shared
    // pack-2 565 rasterizer (paintWidePartOp, DM_DrawEffect): the exact leaf
    // reads/writes a destination buffer. The node lane supplies a zeroed
    // source via `image.px` (the fast path) plus this scratch destination —
    // same harness shape as tests/boot-title-faithful.test.js pack-2.
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (data, x, y) => ops.push(['putImageData', x, y]),
  };
  return {
    ctx,
    ops,
    async loadImage(src) {
      const dims = dimensions.get(src) ?? { width: 240, height: 320 };
      return { __id: src, width: dims.width, height: dims.height, px: new Uint8ClampedArray(dims.width * dims.height * 4) };
    },
  };
}

async function bootPack3() {
  assertPackStaged('boot');
  const base = path.join(A3);
  const fetchJson = async (name) => readJson(path.join(base, name));
  const manifestJson = readJson(path.join(base, 'manifest.json'));
  const dimensions = new Map();
  for (const img of manifestJson.images) dimensions.set(img.src, { width: img.width, height: img.height });
  const renderer = fakeRenderer(dimensions);
  const status = { text: '' };
  const boot = await createRoP3Boot({
    renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: (t) => { status.text = t; },
  });
  return { boot, renderer, status };
}

test('rop3 boot: ?game=3 paints SCR_M_00 -> mf/FILE_M_00 from its own served data', { skip: DEV_SKIP }, async () => {
  const { boot, renderer, status } = await bootPack3();
  assert.equal(boot.ready, true);
  assert.equal(boot.sceneId, 0);
  assert.equal(boot.mapId, 0);
  assert.equal(boot.fontRenderable, true, 'the staged RoP3 glyph payload table is renderable');

  const title = await boot.paintTitle();
  assert.equal(title, 'title');
  assert.equal(status.text, '검은방 3 — 타이틀');
  assert.ok(renderer.ops.some((o) => o[0] === 'drawImage'), 'title art blitted');

  renderer.ops.length = 0;
  const first = await boot.paintFirstRoom();
  assert.equal(first.mapId, 0, 'first playable room is map 0');
  assert.equal(first.roomId, 0);
  assert.equal(first.name, '감옥1');
  assert.equal(first.doors, 1);
  assert.equal(first.sprites, 4);
  assert.ok(first.markers >= 1, `placements published (${first.markers})`);
  assert.equal(first.bgW, 280, 'the real mt/IMG_M_00 first-child bitmap');
  assert.equal(first.bgH, 280);
  assert.match(status.text, /검은방 3/, 'status names game 3');
  const bgOp = renderer.ops.filter((o) => o[0] === 'drawImage');
  assert.ok(bgOp.length >= 1, 'background painted');
  assert.equal(renderer.ops[0][0], 'fillRect', 'framebuffer cleared black first');

  // Every staged room core's background record exists in the manifest.
  const manifest = boot.pack3.manifest;
  for (const room of boot.pack3.scenario.byRoom.values()) {
    assert.ok(manifest.recordByName.has(backgroundName(room.imageId)), `room ${room.id} bg ${backgroundName(room.imageId)}`);
  }
});

test('rop3 boot [P3-C20/S21-04]: the live opening hold parks on the first TIMED wait, runs its frames, then holds the scene-0 tap box', { skip: DEV_SKIP }, async () => {
  const { boot } = await bootPack3();
  boot.session.resetRoP3Run();
  const held = await boot.drainOpening({ holdDialogue: true });
  // [P3-S21-04] The authored op71 tone + op13[10] delay precede the disclaimer.
  // The live path must NOT drain that delay in one task: EventMgr_Render
  // @0x4bfe4 runs one tickMovie delay decrement per frame (@0x4a08c-@0x4a0a4)
  // and timerCB @0x7ea68 presents each one.
  assert.equal(held.wait, 'delay');
  assert.equal(held.steps, 0, 'no synchronous delay tick before the first Render');
  // S07-R2-08: Native timerCB @0x7ea48 runs MainFrame_Render @0x7ea6c on the same LW3
  // loader frame, and EventMgr_Render -> tickMovie @0x4a08c consumes the first decrement (10 -> 9).
  assert.equal(boot.session.delayTicks, 9, 'op13 delay after loader-frame Render decrement');
  assert.equal(held.dialogue, null, 'the disclaimer is not reached by draining the delay');
  assert.equal(held.mapId, 0);
  assert.equal(held.held, false, 'a timed wait is not a player-owned hold');

  // Nine pumped EventMgr frames burn the remaining delay down; the next script op is the
  // op54[0,1] disclaimer tap box.
  for (let i = 0; i < 9; i += 1) boot.session.tick(50);
  assert.equal(boot.session.wait, 'dialogue');
  assert.equal(boot.session.dialogue.textId, 0);
  assert.equal(boot.session.dialogue.opcode, 54);
  assert.equal(boot.session.dialogue.rawText, '$본 게임의 내용은;실제의 인물, 사건, 단체와;무관합니다.&');
  assert.equal(boot.session.dialogue.dwell, null, 'op54 with operands 0/1 is a tap box (no dwell)');

  const rawText = boot.session.dialogue.rawText;
  const opts = { mode: boot.session.dialogue.mode ?? 0, opcode: boot.session.dialogue.opcode ?? null, frameNo: 0 };
  // First Render precedes the first tickMovie: cursor 0 against the stale page len.
  const paint1 = boot.paintDialogue(rawText, opts);
  assert.equal(paint1.revealed, 0, 'the first Render paints 0 glyphs');
  // op54 drains its page on the first tick (EventMgr_setCurLineLength @0x482c0 -> @0x482d4-@0x482dc).
  const paint2 = boot.paintDialogue(rawText, opts);
  assert.equal(paint2.revealed, 56, 'op54 first-tick drain');
  assert.equal(paint2.revealComplete, true);
  // A tap box is BUSY every frame: 40 frames leave it parked (tickMovie @0x49f94).
  for (let i = 0; i < 40; i += 1) boot.session.tick(50);
  assert.equal(boot.session.wait, 'dialogue');
  assert.equal(boot.session.dialogue.textId, 0);
});

const drainWaits = (s, max = 800) => {
  let n = 0;
  while (s.busy && n < max && !s.error) {
    n += 1;
    if (s.wait === 'gameover' || s.wait === 'credits' || s.wait === 'minigame') break;
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'select') s.respondSelect(0);
    else if (s.wait === 'popup') { if (s.popup !== null) s.dismissPopup(); else s.tick(50); }
    else s.tick(50);
  }
  return n;
};
test('rop3 boot [P3-C33]: the lw3 entry clears _isNoSave (GameFrame_loadRes @0x50e80), an entry op25 still raises it, lw4 keeps it', { skip: DEV_SKIP }, async () => {
  const { boot } = await bootPack3();
  boot.session.resetRoP3Run();
  boot.session.game.noSave = true; // a previous run's op25 (the port keeps one session across runs)
  boot.enterScene(0);
  assert.equal(boot.session.game.noSave, false, 'lw3 setNoSave(0) @0x50e84');
  const { boot: b2 } = await bootPack3();
  b2.session.resetRoP3Run();
  b2.enterScene(165); // SCR_M_165 F0 runs op25 in its entry event
  drainWaits(b2.session);
  assert.equal(b2.session.wait, null);
  assert.equal(b2.session.game.noSave, true, 'the clear precedes the entry event; op25 wins');
  b2.session.enterMap(0); // lw4 twin (GameFrame_changeLoadRes @0x50d48 has no setNoSave)
  assert.equal(b2.session.game.noSave, true, 'a map change inside the run keeps the flag');
});
