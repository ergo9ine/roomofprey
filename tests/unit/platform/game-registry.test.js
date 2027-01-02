// Consolidated unit suite (1 source file): tests/unit/platform/game-registry.test.js
import { createProfile, ENDING_BANK_BYTES, ENDING_MAX_ID, getSwitchEnd, PROFILE_LAYOUT, setSwitchEndOn } from '../../../src/platform/classic/profile.js';
import { DEFAULT_GAME_ID, getActiveGamePack, getGamePack, parseGameSelection, resolveGamePackFromSearch, ROP1_PACK, ROP2_PACK, ROP3_PACK, ROP4_PACK, SERIES_GAME_IDS, SERIES_PACKS, setActiveGamePack } from '../../../src/game/registry.js';
import { ROP1_PACK as ROP1_PACK_DIRECT } from '../../../src/game/packs/rop1-pack.js';
import { ROP2_PACK as ROP2_PACK_DIRECT } from '../../../src/game/packs/rop2-pack.js';
import { ROP3_PACK as ROP3_PACK_DIRECT } from '../../../src/game/packs/rop3-pack.js';
import { ROP4_PACK as ROP4_PACK_DIRECT } from '../../../src/game/packs/rop4-pack.js';
import { getActiveGamePack as getActiveGamePackDirect, setActiveGamePack as setActiveGamePackDirect } from '../../../src/game/active-pack.js';
import { CONDITION_CODE_MAX, CONDITION_WIDTHS, decodeFunctionChunk, FUNCTION_OPCODE_MAX, FUNCTION_WIDTHS, functionWidth, normalizeGeometry, ROP1_GEOMETRY, ScriptDecodeError } from '../../../src/platform/classic/script.js';
import { MINIGAME_IDS } from '../../../src/packs/rop1/domain/minigames/constants.js';
import { CONDITION_WIDTHS_ROP2, FUNCTION_WIDTHS_ROP2 } from '../../../src/packs/rop2/domain/opcode.js';
import { ROP3_HUD_DESCRIPTOR } from '../../../src/packs/rop3/domain/data/hud-descriptor.js';
import { bgmName } from '../../../src/resources/assets.js';
import { comingSoonMessage, seriesRowHref } from '../../../src/ui/game-select.js';
import assert from 'node:assert/strict';
import test from 'node:test';

/** Game-pack registry + multi-game foundation invariants.
 *
 * The regression promise of docs/MULTI_GAME.md: game 1 (RoP1) must read
 * EXACTLY the historical constants through the new pack plumbing, URL
 * defaults must resolve to game 1 for every parameter-less input, and
 * unported series entries resolve to fetch-free coming-soon skeletons.
 * Also proves the new additive seams (script geometry, profile layout,
 * audio templates, selector hrefs) default to the byte-identical RoP1
 * behavior while accepting a foreign pack.
 */


test('registry default is game 1 with today\'s exact asset base and boot list', () => {
  assert.equal(DEFAULT_GAME_ID, 1);
  assert.equal(getActiveGamePack(), ROP1_PACK);
  assert.equal(ROP1_PACK.id, 1);
  assert.equal(ROP1_PACK.playable, true);
  assert.equal(ROP1_PACK.dataBase, 'assets/');
  assert.deepEqual([...ROP1_PACK.bootFiles], [
    'manifest.json', 'sprites.json', 'maps.json', 'font.json', 'catalogs.json', 'linked-text.json',
  ]);
  assert.deepEqual(ROP1_PACK.logical, { width: 240, height: 400 });
});

test('game 1 pack reuses the historical engine constants by identity', () => {
  assert.equal(ROP1_PACK.opcodes.functionWidths, FUNCTION_WIDTHS);
  assert.equal(ROP1_PACK.opcodes.conditionWidths, CONDITION_WIDTHS);
  assert.equal(ROP1_PACK.opcodes.functionOpcodeMax, FUNCTION_OPCODE_MAX);
  assert.equal(ROP1_PACK.opcodes.conditionCodeMax, CONDITION_CODE_MAX);
  assert.equal(ROP1_PACK.endings.bankBytes, ENDING_BANK_BYTES);
  assert.equal(ROP1_PACK.endings.maxId, ENDING_MAX_ID);
  assert.equal(ROP1_PACK.endings.count, 18);
  assert.equal(ROP1_PACK.minigames.maxId, 6);
  assert.equal(ROP1_PACK.minigames.ids, MINIGAME_IDS);
  assert.equal(ROP1_PACK.audio.bgmPrefix, 'snd/_S_BG_');
  assert.equal(ROP1_PACK.audio.sfxPrefix, 'snd/_S_EFF_');
});

test('game 1 storage namespace keeps the proven localStorage keys', async () => {
  const storageProfile = await import("../../../src/storage/profile.js");
  const saves = await import("../../../src/packs/rop1/application/saves.js");
  assert.equal(ROP1_PACK.storage.profileKey, storageProfile.PROFILE_KEY);
  assert.equal(ROP1_PACK.storage.profileFormat, storageProfile.PROFILE_FORMAT);
  assert.equal(ROP1_PACK.storage.savePrefix, saves.SAVE_KEY_PREFIX);
  assert.equal(ROP1_PACK.storage.checkpointFormat, saves.CHECKPOINT_FORMAT);
});

test('URL selection contract: every bare or invalid input stays game 1', () => {
  assert.deepEqual(parseGameSelection(''), { gameId: 1, selector: false });
  assert.deepEqual(parseGameSelection('?inspect=1'), { gameId: 1, selector: false });
  assert.deepEqual(parseGameSelection('?game=1'), { gameId: 1, selector: false });
  assert.deepEqual(parseGameSelection('?game=2&select=1'), { gameId: 2, selector: true });
  assert.deepEqual(parseGameSelection('?game=abc'), { gameId: 1, selector: false });
  assert.deepEqual(parseGameSelection('?game=0'), { gameId: 1, selector: false });
  assert.deepEqual(parseGameSelection('?game=2.5'), { gameId: 1, selector: false });
  assert.deepEqual(parseGameSelection(null), { gameId: 1, selector: false });
  assert.equal(resolveGamePackFromSearch(''), ROP1_PACK);
  assert.equal(resolveGamePackFromSearch('?game=1'), ROP1_PACK);
});

test('series packs: 1-6 listed (selector), 2 wired with the 78-op geometry, 3 with the 107-op one', () => {
  assert.deepEqual([...SERIES_GAME_IDS], [1, 2, 3, 4, 5, 6]);
  assert.equal(SERIES_PACKS.length, 6);
  assert.deepEqual(SERIES_PACKS.map((pack) => pack.id), [1, 2, 3, 4, 5, 6]);
  assert.equal(SERIES_PACKS[0].playable, true);
  assert.equal(ROP2_PACK.playable, true);
  assert.equal(ROP2_PACK.scenarioSource, 'mf-plus-ms');
  assert.equal(ROP2_PACK.dataBase, 'assets2/');
  assert.deepEqual([...ROP2_PACK.bootFiles], ['manifest.json', 'maps.json', 'sprites.json', 'font.json']);
  // Game-2 opcode geometry: the 78-opcode function space + reindexed condition
  // family, identity-linked to the pack constants (script.js accepts it).
  assert.equal(ROP2_PACK.opcodes.functionOpcodeMax, 77);
  assert.equal(ROP2_PACK.opcodes.conditionCodeMax, 15);
  assert.equal(ROP2_PACK.opcodes.functionWidths, FUNCTION_WIDTHS_ROP2);
  assert.equal(ROP2_PACK.opcodes.conditionWidths, CONDITION_WIDTHS_ROP2);
  assert.equal(ROP2_PACK.opcodes.functionWidths.length, 78);
  assert.equal(ROP2_PACK.opcodes.conditionWidths.length, 16);
  assert.equal(ROP2_PACK.opcodes.branchCountSigned, true);
  assert.equal(ROP2_PACK.opcodes.nulInclusiveStrings, true);
  assert.equal(ROP2_PACK.endings.count, 30);
  // Game 3 (RoP3) is playable at the PACK level since the WAVE-1 staging job
  // (src/packs/rop3/adapters/boot.js + public/assets3/); its distinct 7-byte SCR framing
  // gets its own scenarioSource so the RoP2 host gate never receives it.
  // Full assertions live in tests/rop3-boot.test.js.
  assert.equal(SERIES_PACKS[2].playable, true);
  assert.equal(SERIES_PACKS[2].dataBase, 'assets3/');
  assert.notEqual(SERIES_PACKS[2].scenarioSource, ROP2_PACK.scenarioSource);
  assert.equal(ROP3_PACK.hud, ROP3_HUD_DESCRIPTOR);
  assert.equal(SERIES_PACKS[2].hud, ROP3_HUD_DESCRIPTOR);
  assert.equal(ROP3_PACK.hud.touchRecord, 'td/T_D_IG');
  assert.equal(ROP3_PACK.hud.idleZones.length, 6);
  // Game 4 (RoP4) became playable when its pack was registered; it is no longer
  // the coming-soon placeholder. Pin the new shape rather than the old flag, so
  // an accidental un-registration fails here instead of passing quietly.
  const pack4 = getGamePack(4);
  assert.equal(pack4.playable, true);
  assert.equal(pack4.dataBase, 'assets4/');
  assert.ok(pack4.bootFiles.length > 0, 'pack 4 must declare boot files once playable');
  assert.notEqual(pack4.scenarioSource, ROP2_PACK.scenarioSource);
});

test('series entries 5/6: product names, landscape, placeholder-identical host fields', () => {
  const [p5, p6] = [getGamePack(5), getGamePack(6)];
  assert.equal(p5.title, '회색도시');
  assert.equal(p6.title, '회색도시 2');
  for (const pack of [p5, p6]) {
    assert.equal(pack.playable, true);
    assert.equal(pack.orientation, 'landscape');
    // Not a GAME-PACK grammar: no data base / boot files / hud / scenario source.
    assert.equal(pack.dataBase, null);
    assert.deepEqual([...pack.bootFiles], []);
    assert.equal(pack.hud, null);
    assert.equal(pack.scenarioSource, undefined);
    assert.equal(pack.storage.profileKey, 'roomofprey.profile');
  }
  assert.equal(SERIES_PACKS[4], p5);
  assert.equal(SERIES_PACKS[5], p6);
  assert.equal(resolveGamePackFromSearch('?game=5'), p5);
  assert.equal(parseGameSelection('?game=6').gameId, 6);
});

test('unknown ids resolve to coming-soon placeholders, never a crash or silent game 1', () => {
  const pack = getGamePack(9);
  assert.equal(pack.playable, false);
  assert.equal(pack.id, 9);
  assert.equal(getGamePack(2), ROP2_PACK);
  assert.equal(getGamePack(1.5), null);
});

test('setActiveGamePack publishes the chosen pack and refuses unregistered values', () => {
  try {
    setActiveGamePack(ROP2_PACK);
    assert.equal(getActiveGamePack(), ROP2_PACK);
    assert.throws(() => setActiveGamePack({ id: 'x' }), TypeError);
    assert.throws(() => setActiveGamePack(null), TypeError);
  } finally {
    setActiveGamePack(ROP1_PACK);
  }
  assert.equal(getActiveGamePack(), ROP1_PACK);
});

test('split pack modules: registry re-exports are identical objects sharing the live active-pack slot', () => {
  assert.equal(ROP1_PACK_DIRECT, ROP1_PACK);
  assert.equal(ROP2_PACK_DIRECT, ROP2_PACK);
  assert.equal(ROP3_PACK_DIRECT, ROP3_PACK);
  assert.equal(ROP4_PACK_DIRECT, ROP4_PACK);
  assert.equal(getActiveGamePackDirect, getActiveGamePack);
  assert.equal(setActiveGamePackDirect, setActiveGamePack);
  const previous = getActiveGamePack();
  try {
    setActiveGamePackDirect(ROP2_PACK);
    assert.equal(getActiveGamePack(), ROP2_PACK);
    assert.equal(getActiveGamePackDirect(), ROP2_PACK);
    setActiveGamePack(ROP1_PACK);
    assert.equal(getActiveGamePackDirect(), ROP1_PACK);
    assert.equal(getActiveGamePack(), ROP1_PACK);
  } finally {
    setActiveGamePackDirect(previous);
  }
  assert.equal(getActiveGamePack(), previous);
  assert.equal(getActiveGamePackDirect(), previous);
});

test('script geometry seam: default decodes byte-identical, foreign pack widens the opcode space', () => {
  assert.equal(normalizeGeometry(null), ROP1_GEOMETRY);
  assert.equal(normalizeGeometry(undefined), ROP1_GEOMETRY);
  // RoP1 opcode 0 carries two operand bytes; the default and the explicit
  // game-1 pack geometry must produce the identical instruction stream.
  const chunk = Uint8Array.from([0x00, 0x01, 0x02]);
  assert.deepEqual(
    decodeFunctionChunk(chunk, {}, normalizeGeometry(ROP1_PACK.opcodes)),
    decodeFunctionChunk(chunk, {}),
  );
  const tiny = normalizeGeometry({
    functionOpcodeMax: 2,
    functionWidths: [1, 0, 2],
    conditionCodeMax: CONDITION_CODE_MAX,
    conditionWidths: CONDITION_WIDTHS,
  });
  const foreign = decodeFunctionChunk(Uint8Array.from([0x00, 0x2a]), {}, tiny);
  assert.equal(foreign.length, 1);
  assert.equal(foreign[0].opcode, 0);
  assert.deepEqual(Array.from(foreign[0].operands), [0x2a]);
  // [K-REG] J3 (f976a3d5a) made out-of-range opcodes decode via the native
  // dispatcher's default arm (0 operands, VM no-op) instead of throwing; the
  // geometry seam is still proven by functionWidth + normalizeGeometry below.
  const beyond = decodeFunctionChunk(Uint8Array.from([0x03]), {}, tiny);
  assert.equal(beyond.length, 1);
  assert.equal(beyond[0].opcode, 3);
  assert.equal(beyond[0].operands.length, 0, 'opcode past the pack max takes the default arm (J3), not a halt');
  assert.throws(
    () => functionWidth(3, {}, tiny),
    (error) => error instanceof ScriptDecodeError && error.code === 'UNSUPPORTED_OPCODE' && error.opcode === 3,
  );
  assert.throws(() => normalizeGeometry({ functionOpcodeMax: 2, functionWidths: [1] }), TypeError);
});

test('profile layout seam: default keeps the 3-byte bank, RoP2 layout holds 30 endings', () => {
  assert.deepEqual(PROFILE_LAYOUT, { bankBytes: 3, maxId: 23 });
  const rop1 = createProfile();
  assert.deepEqual(rop1.endings, [0, 0, 0]);
  const rop2 = createProfile({}, { bankBytes: 4, maxId: 31 });
  assert.deepEqual(rop2.endings, [0, 0, 0, 0]);
  assert.equal(setSwitchEndOn(rop2, 30, { bankBytes: 4, maxId: 31 }), true);
  assert.equal(getSwitchEnd(rop2, 30, { bankBytes: 4, maxId: 31 }), 1);
  assert.equal(getSwitchEnd(rop2, 19, { bankBytes: 4, maxId: 31 }), 0);
  assert.throws(() => createProfile({}, { bankBytes: 4, maxId: 32 }), TypeError);
  assert.throws(() => setSwitchEndOn(rop1, 24), RangeError);
});

test('audio template seam: default names are byte-identical', () => {
  assert.equal(bgmName(1), 'snd/_S_BG_01.ogg');
  assert.equal(bgmName(1, ROP1_PACK.audio), bgmName(1));
  assert.equal(bgmName(1, { bgmPrefix: 'snd/BGM_', pad: 3, extension: '.ogg' }), 'snd/BGM_001.ogg');
});

test('selector href + skeleton helpers (pure side of src/ui/game-select.js)', () => {
  assert.equal(seriesRowHref(1, ''), '?game=1');
  assert.equal(seriesRowHref(2, '?inspect=1'), '?game=2&inspect=1');
  assert.equal(seriesRowHref(4, 'garbage'), '?game=4');
  const message = comingSoonMessage(ROP2_PACK);
  assert.match(message, /검은방 2/);
  assert.match(message, /준비 중/);
  assert.ok(!/[A-Za-z]/.test(message) && !message.includes('지금 플레이'), 'Korean only, no stale "game 1 is playable" sentence');
});
