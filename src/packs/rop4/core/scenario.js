// @ts-check
/** GAME-PACK 4 (RoP4) scenario join: Band-B scene assets + Band-C system banks.
 *
 * RoP4 merges RoP2's mf/ms split: one asset per scene (assetID 172..343 =
 * scene 0..171) holds `[w0][w1][w2][map_record:4][cond][func][text]` with the
 * banks at offset 7 (`Scene::LoadScene(s)` loads `s+0xAC 0xab508`;
 * `Map::LoadSceneInfo 0xab44c` consumes bytes 3..6: A-band map file id, BGM
 * id, s8 entry, s8 background id -> asset `0x1E4+s8`). Band C (assetID
 * 344..482) reuses the identical framing for standalone event/system/text
 * banks (df436 is a degenerate all-zero empty triple; df483 is an image
 * container, not a bank — both excluded from the join with a loud error if
 * a future fixture tries to smuggle them in).
 *
 * Pack-scoped sibling of `src/game/rop2/scenario.js` / `src/game/rop3/
 * scenario.js`: same responsibilities (validate the join, decode-ready banks,
 * exact-EOF walk helpers), RoP4 shapes (no room cores yet — rooms/catalogs
 * are the P3 job; scenes key on their own id). Nothing here decodes bytecode
 * (see `./opcode.js` + `./cond.js`) or reads the DOM.
 */
import { decodeFunctionChunk, ScriptDecodeError } from '../../../platform/classic/script.js';
import { ROP4_GEOMETRY } from './opcode.js';
import { parseRoP4ConditionChunk } from './cond.js';

export const SCENE_ASSET_BASE_ROP4 = 172;
export const SCENE_COUNT_ROP4 = 172;
export const SYSTEM_BANK_LO_ROP4 = 344;
export const SYSTEM_BANK_HI_ROP4 = 482;

/** @param {any} bank @param {any} what */
function validateBank(bank, what) {
  if (!bank || typeof bank !== 'object') throw new Error(`rop4 scenario: ${what} must be an object`);
  if (!Number.isInteger(bank.count) || !Array.isArray(bank.chunks ?? bank.entries)) {
    throw new Error(`rop4 scenario: ${what} needs a count and chunks/entries`);
  }
}

/** @param {any} scene */
function validateScene(scene) {
  if (!scene || typeof scene !== 'object') throw new Error('rop4 scenario: scene must be an object');
  if (!Number.isInteger(scene.id)) throw new Error('rop4 scenario: scene needs an integer id');
  if (scene.exactEof !== true || scene.consumedBytes !== scene.byteLength) {
    throw new Error(`rop4 scenario: scene ${scene.id} is not an exact-EOF bank`);
  }
  const header = scene.header;
  if (!header || !Array.isArray(header.widths) || header.widths.length !== 3) {
    throw new Error(`rop4 scenario: scene ${scene.id} missing 3-bank width header`);
  }
  for (const w of header.widths) {
    if (w !== 0 && w !== 1 && w !== 2) {
      throw new Error(`rop4 scenario: scene ${scene.id} has non-native width ${w}`);
    }
  }
  validateBank(scene.conditions, `scene ${scene.id} conditions`);
  validateBank(scene.functions, `scene ${scene.id} functions`);
  if (!scene.strings || !Number.isInteger(scene.strings.count) || !Array.isArray(scene.strings.entries)) {
    throw new Error(`rop4 scenario: scene ${scene.id} missing text bank`);
  }
}

/**
 * Load and join a parsed `tests/fixtures/rop4-scenario/scenario.json`.
 * Returns `{ sceneCount, systemBankCount, byScene, bySystem, firstSceneId }`
 * where `byScene` maps scene id (0..171) and `bySystem` maps asset id
 * (344..482) to validated bank records. Unknown formats, count mismatches,
 * duplicate ids and non-exact-EOF banks throw rather than boot half-decoded.
 */
/** @param {any} scenarioJson */
export function loadRoP4Scenario(scenarioJson) {
  if (!scenarioJson || scenarioJson.format !== 'roomofprey4-scene-audit-v1'
    || !Array.isArray(scenarioJson.scenes) || !Array.isArray(scenarioJson.systemBanks)) {
    throw new Error('rop4 scenario: unexpected scenario.json format');
  }
  if (scenarioJson.sceneCount !== scenarioJson.scenes.length
    || scenarioJson.systemBankCount !== scenarioJson.systemBanks.length) {
    throw new Error('rop4 scenario: scene/system count mismatch');
  }
  const byScene = new Map();
  for (const scene of scenarioJson.scenes) {
    validateScene(scene);
    if (byScene.has(scene.id)) throw new Error(`rop4 scenario: duplicate scene id ${scene.id}`);
    if (scene.assetId !== SCENE_ASSET_BASE_ROP4 + scene.id) {
      throw new Error(`rop4 scenario: scene ${scene.id} has non-B-band asset ${scene.assetId}`);
    }
    byScene.set(scene.id, scene);
  }
  const bySystem = new Map();
  for (const bank of scenarioJson.systemBanks) {
    validateScene(bank);
    if (bySystem.has(bank.id)) throw new Error(`rop4 scenario: duplicate system bank id ${bank.id}`);
    if (bank.assetId < SYSTEM_BANK_LO_ROP4 || bank.assetId > SYSTEM_BANK_HI_ROP4) {
      throw new Error(`rop4 scenario: system bank ${bank.id} outside band C`);
    }
    bySystem.set(bank.id, bank);
  }
  return {
    sceneCount: scenarioJson.scenes.length,
    systemBankCount: scenarioJson.systemBanks.length,
    byScene,
    bySystem,
    firstSceneId: 0,
  };
}

/** Asset name for a Band-B scene (`df<172+scene>_0`, the VFS anonymized id). */
/** @param {any} sceneId */
export function sceneAssetName(sceneId) {
  return `df${SCENE_ASSET_BASE_ROP4 + sceneId}_0`;
}

/** Asset name for a Band-C system bank (`df<assetId>_0`). */
/** @param {any} assetId */
export function systemAssetName(assetId) {
  return `df${assetId}_0`;
}

/** Background asset for a scene header (`0x1E4 + s8 bg` = df<484..>). */
/** @param {any} bg */
export function backgroundAssetName(bg) {
  return `df${0x1e4 + bg}_0`;
}

/**
 * Decode one RoP4 function chunk to an instruction stream with the 121-opcode
 * geometry. Unknown opcodes throw `UnsupportedOpcodeError` from the shared
 * decoder rather than skipping. The corpus needs no per-chunk exemptions
 * (5320/5320 walk exact-EOF under the frozen table).
 */
/** @param {any} hex @param {any} context */
export function decodeRoP4Function(hex, context = {}) {
  return decodeFunctionChunk(hexToBytes(hex), context, /** @type {any} */ (ROP4_GEOMETRY));
}

/** Decode one RoP4 condition chunk with the signed-ff grammar. */
/** @param {any} hex @param {any} functionCount @param {any} context */
export function decodeRoP4Condition(hex, functionCount, context = {}) {
  return parseRoP4ConditionChunk(hexToBytes(hex), functionCount, context, ROP4_GEOMETRY);
}

/** @param {any} record @param {any} key */
function bankChunks(record, key) {
  if (record.id === undefined) throw new Error('rop4 scenario: unknown bank');
  const bank = key === 'functions' ? record.functions : record.conditions;
  return bank?.chunks ?? [];
}

/** Decode every function chunk of a scene/system bank; reports the corpus walk. */
/** @param {any} record @param {any} key */
export function walkBankFunctions(record, key = 'functions') {
  const chunks = bankChunks(record, key);
  const result = /** @type {any} */ ({ total: chunks.length, exact: 0, failures: [] });
  for (const chunk of chunks) {
    try {
      decodeRoP4Function(chunk.hex, { mapId: record.id, chunkId: chunk.id });
      result.exact += 1;
    } catch (error) {
      if (error instanceof ScriptDecodeError) {
        result.failures.push({ bankId: record.id, chunkId: chunk.id, opcode: error.opcode ?? null });
      } else {
        throw error;
      }
    }
  }
  return result;
}

/** Decode every condition chunk of a scene/system bank; reports the corpus walk. */
/** @param {any} record */
export function walkBankConditions(record) {
  const chunks = bankChunks(record, 'conditions');
  const functionCount = (record.functions?.chunks ?? []).length;
  const result = /** @type {any} */ ({ total: chunks.length, exact: 0, failures: [] });
  for (const chunk of chunks) {
    try {
      decodeRoP4Condition(chunk.hex, functionCount, { mapId: record.id, chunkId: chunk.id });
      result.exact += 1;
    } catch (error) {
      if (error instanceof ScriptDecodeError) {
        result.failures.push({ bankId: record.id, chunkId: chunk.id, opcode: error.opcode ?? null });
      } else {
        throw error;
      }
    }
  }
  return result;
}

/** @param {any} hex */
function hexToBytes(hex) {
  if (typeof hex !== 'string') throw new TypeError('rop4 scenario: chunk hex must be a string');
  if (hex.length % 2 !== 0) throw new RangeError('rop4 scenario: odd hex length');
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}
