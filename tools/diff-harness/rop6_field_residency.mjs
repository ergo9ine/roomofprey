#!/usr/bin/env node
// @ts-check
/**
 * Pack 6 field art residency probe over every shipped field record.
 * Importing this module runs nothing.
 * Direct use writes one JSON object to stdout.
 * Any mismatch is reported on stderr with exit code 1.
 * The shipped loader decodes each distinct image once.
 * Only integer byte lengths from that decode are retained for probes.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packMemoryBudget } from '../../src/platform/adapters/resource-scope.js';
import { createRop6AssetLoader } from '../../src/packs/rop6/resources/assets.js';
import { createRoP6SlmResolver, parseRoP6Field } from '../../src/packs/rop6/render/field.js';
import { parseRoP6SpriteSet } from '../../src/packs/rop6/render/sprite.js';
import { createRop6AssetsHost } from '../../src/packs/rop6/host/assets-prefetch.js';

/**
 * @typedef {{
 *   map: number,
 *   bytes: Uint8Array,
 *   keys: Set<string>
 * }} FieldRecord
 *
 * @typedef {{
 *   requests: number,
 *   duplicates: number,
 *   firstDuplicateKey: string | null,
 *   keys: Set<string>
 * }} RequestState
 *
 * @typedef {{
 *   ios: boolean,
 *   budgetBytes: number
 * }} BudgetProbe
 *
 * @typedef {{
 *   map: number, maps: number[], ios: boolean, budgetBytes: number,
 *   limitBytes: number, images: number, costBytes: number, overBudget: boolean,
 *   readyFrame: number, stable: boolean, requests: number, duplicateRequests: number,
 *   missingImages: number, peakBytes: number, liveEvictions: number,
 *   retiredBytes: number, pins: number
 * }} ResidencyCase
 */

const EXPECTED_FIELDS = 542;
const EXPECTED_SPRITES = 650;
const EXPECTED_IMAGES = 1344;
const EXPECTED_PINNED = 10;
const FRAME_COUNT = 12;
const IDLE_FRAMES = 3;
const PINNED_SETS = Object.freeze([51, 52, 53, 54, 135]);
const RING_SET = 135;
const PAIR_MAPS = Object.freeze([1, 169]);

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ASSETS6 = path.join(path.resolve(HERE, '..', '..'), 'public', 'assets6');

const HELP = [
  'node tools/diff-harness/rop6_field_residency.mjs [--help]',
  '',
  'Decode measured field art sizes once and probe every field through the real assets host.',
  'Writes one JSON object to stdout and exits nonzero on any mismatch.',
].join('\n');

/** @param {boolean} ok @param {string} message @returns {void} */
function check(ok, message) {
  if (!ok) {
    throw new Error(message);
  }
}

/**
 * Return the message carried by a caught value.
 * @param {unknown} error
 * @returns {string}
 */
function errorDetail(error) {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Read a supplied asset by repository relative path.
 * @param {string} rel
 * @returns {Promise<Uint8Array>}
 */
async function readAssetBytes(rel) {
  const parts = typeof rel === 'string' ? rel.split('/') : [];
  const validPath = typeof rel === 'string'
    && !rel.startsWith('/')
    && parts.some((part) => part !== '' && part !== '.')
    && parts.every((part) => part !== '..' && !part.includes('\\'));
  check(validPath, `field residency asset path is invalid (${String(rel)})`);

  try {
    return new Uint8Array(fs.readFileSync(path.join(ASSETS6, ...parts)));
  } catch (error) {
    throw new Error(`field residency asset is unreadable (${rel})`, { cause: error });
  }
}

/**
 * Sort image keys numerically by image set and image number.
 * @param {Iterable<string>} keys
 * @returns {string[]}
 */
function sortImageKeys(keys) {
  return [...keys].sort((a, b) => {
    const [aSet, aImage] = a.split(':').map(Number);
    const [bSet, bImage] = b.split(':').map(Number);
    return aSet - bSet || aImage - bImage;
  });
}

/**
 * Sum measured byte lengths for known image keys.
 * @param {Iterable<string>} keys
 * @param {Map<string, number>} sizes
 * @returns {number}
 */
function sumBytes(keys, sizes) {
  let total = 0;
  for (const key of keys) {
    const bytes = sizes.get(key);
    check(
      Number.isInteger(bytes) && bytes > 0,
      `measured field art size is missing or not positive for key ${key}`,
    );
    total += bytes;
  }
  return total;
}

/**
 * Load a sprite set through the production parser.
 * Distinct image keys are cached across every cut.
 * A cut without frame parts fails closed.
 * @param {Map<number, string[]>} cache
 * @param {number} setNo
 * @returns {Promise<string[]>}
 */
async function spriteKeysOf(cache, setNo) {
  if (cache.has(setNo)) {
    return cache.get(setNo);
  }

  const spritePath = `blobs/sprite.png/1_${setNo}.bin`;
  const spriteBytes = await readAssetBytes(spritePath);
  let parsed;
  try {
    parsed = parseRoP6SpriteSet(spriteBytes, setNo);
  } catch (error) {
    throw new Error(
      `sprite set ${setNo} could not be parsed (${errorDetail(error)})`,
      { cause: error },
    );
  }

  check(
    Number.isInteger(parsed.header?.imageSetNo) && parsed.header.imageSetNo >= 0,
    `sprite set ${setNo} has an invalid image set`,
  );
  check(
    Array.isArray(parsed.spriteDatas) && Array.isArray(parsed.frames),
    `sprite set ${setNo} has an invalid shape`,
  );

  const images = new Set();
  for (const [dataIndex, data] of parsed.spriteDatas.entries()) {
    check(
      Array.isArray(data?.cuts),
      `sprite set ${setNo} data ${dataIndex} has invalid cuts`,
    );
    for (const [cutIndex, cut] of data.cuts.entries()) {
      const frame = parsed.frames[cut?.frame];
      check(
        Array.isArray(frame?.parts),
        `sprite set ${setNo} data ${dataIndex} cut ${cutIndex} `
          + `frame ${cut?.frame} has no parts`,
      );
      for (const part of frame.parts) {
        check(
          Number.isInteger(part?.image) && part.image >= 0,
          `sprite set ${setNo} part image is invalid (${String(part?.image)})`,
        );
        images.add(part.image);
      }
    }
  }

  const keys = [...images]
    .sort((a, b) => a - b)
    .map((image) => `${parsed.header.imageSetNo}:${image}`);
  cache.set(setNo, keys);
  return keys;
}

/**
 * Create the real assets host with measured image lengths.
 * A minimal window exists only during host construction.
 * @param {number} budgetBytes
 * @param {Map<string, number>} sizes
 * @param {RequestState} state
 * @returns {any}
 */
function createProbeHost(budgetBytes, sizes, state) {
  const boot = {
    assets: {
      loadImage: async (imageSetNo, image) => {
        const key = `${imageSetNo}:${image}`;
        const byteLength = sizes.get(key);
        check(
          Number.isInteger(byteLength) && byteLength > 0,
          `host requested an unmeasured image for key ${key}`,
        );
        state.requests += 1;
        if (state.keys.has(key)) {
          state.duplicates += 1;
          if (state.firstDuplicateKey === null) {
            state.firstDuplicateKey = key;
          }
        }
        state.keys.add(key);
        return { rgba: { byteLength } };
      },
    },
  };

  const previousDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const windowStub = {
    addEventListener() {},
    removeEventListener() {},
  };

  try {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      enumerable: true,
      value: windowStub,
      writable: true,
    });
    return createRop6AssetsHost({
      boot,
      canvas: { dataset: {} },
      ctx2d: null,
      ROP6_MEM_BUDGET: budgetBytes,
      fetchBytes6: readAssetBytes,
      ROP6_TITLE_FONTS: [],
      hostState: {},
      robustHost: {},
    });
  } finally {
    if (previousDescriptor) {
      Object.defineProperty(globalThis, 'window', previousDescriptor);
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
  }
}

/**
 * Probe one field or a concurrent pair through a fresh assets host.
 * The probe runs twelve live frames and then three unused frames.
 * Failures are wrapped with the budget kind and map list.
 * @param {Map<number, FieldRecord>} fields
 * @param {Map<string, number>} sizes
 * @param {string[]} pinnedKeys
 * @param {BudgetProbe} budget
 * @param {number[]} maps
 * @returns {Promise<ResidencyCase>}
 */
async function probeMaps(fields, sizes, pinnedKeys, budget, maps) {
  const probeLabel = `${budget.ios ? 'ios' : 'desktop'} maps ${maps.join('+')}`;
  let result;

  try {
    const wantSet = new Set(pinnedKeys);
    const requestsList = [];
    for (const map of maps) {
      const field = fields.get(map);
      check(Boolean(field), `probe field is missing for map ${map}`);
      for (const key of field.keys) {
        wantSet.add(key);
      }
      requestsList.push({ kind: 'field', map, bytes: field.bytes });
    }

    const want = sortImageKeys(wantSet);
    const costBytes = sumBytes(want, sizes);
    const state = {
      requests: 0,
      duplicates: 0,
      firstDuplicateKey: null,
      keys: new Set(),
    };
    const host = createProbeHost(budget.budgetBytes, sizes, state);
    const flush = () => new Promise((resolve) => {
      setImmediate(resolve);
    });

    try {
      const img = host.rop6FaImg;
      const hostAccess = typeof host.rop6FaArtReady === 'function'
        && typeof host.rop6FaWantSet === 'function'
        && Boolean(img)
        && typeof img.beginFrame === 'function'
        && typeof img.peek === 'function'
        && typeof img.stats === 'function';
      check(hostAccess, 'assets host field art access is missing');

      const limitBytes = img.maxBytes;
      check(
        Number.isInteger(limitBytes) && limitBytes >= 0,
        `field art cache limit is invalid (${String(limitBytes)})`,
      );

      let readyFrame = -1;
      let stable = true;
      let peakBytes = 0;
      let missingKeys = [...want];
      for (let frame = 0; frame < FRAME_COUNT; frame += 1) {
        img.beginFrame();
        const coverOk = host.rop6FaArtReady({ kind: 'cover' })
          && host.rop6FaWantSet(RING_SET, null, true, true);
        const fieldOk = requestsList
          .map((req) => host.rop6FaArtReady(req))
          .every(Boolean);
        await flush();
        missingKeys = want.filter((key) => !img.peek(key));
        const readyNow = coverOk && fieldOk && missingKeys.length === 0;
        if (readyFrame < 0 && readyNow) {
          readyFrame = frame;
        } else if (readyFrame >= 0 && !readyNow) {
          stable = false;
        }
        peakBytes = Math.max(peakBytes, img.bytes);
      }

      const liveEvictions = img.stats().evictions;
      for (let idle = 0; idle < IDLE_FRAMES; idle += 1) {
        img.beginFrame();
      }
      const retired = img.stats();

      result = {
        map: maps[maps.length - 1],
        maps: [...maps],
        ios: budget.ios,
        budgetBytes: budget.budgetBytes,
        limitBytes,
        images: want.length,
        costBytes,
        overBudget: costBytes > limitBytes,
        readyFrame,
        stable,
        requests: state.requests,
        duplicateRequests: state.duplicates,
        missingImages: missingKeys.length,
        peakBytes,
        liveEvictions,
        retiredBytes: retired.bytes,
        pins: retired.pinned,
      };

      check(
        readyFrame >= 0,
        `field art did not become ready within twelve frames `
          + `(readyFrame ${readyFrame})`,
      );
      check(
        stable,
        `field art readiness was not stable (readyFrame ${readyFrame})`,
      );
      check(
        missingKeys.length === 0,
        `field art images were missing at the final live frame `
          + `(missingImages ${missingKeys.length}, keys ${missingKeys.slice(0, 8).join(',')})`,
      );
      check(
        state.requests === want.length,
        `field art request count mismatch (requests ${state.requests}, wanted ${want.length})`,
      );
      check(
        state.duplicates === 0,
        `field art duplicate requests found (duplicates ${state.duplicates}, `
          + `firstKey ${state.firstDuplicateKey ?? 'none'}, requests ${state.requests})`,
      );
      check(
        state.keys.size === want.length
          && want.every((key) => state.keys.has(key)),
        `field art request keys mismatch (requestedKeys ${state.keys.size}, `
          + `wanted ${want.length})`,
      );
      check(
        peakBytes === costBytes,
        `field art peak bytes mismatch (peakBytes ${peakBytes}, costBytes ${costBytes})`,
      );
      check(
        liveEvictions === 0,
        `field art evicted live images (liveEvictions ${liveEvictions})`,
      );
      check(
        retired.bytes <= limitBytes,
        `field art did not release to its limit (retiredBytes ${retired.bytes}, `
          + `limitBytes ${limitBytes})`,
      );
      check(
        retired.pinned === pinnedKeys.length,
        `field art permanent pin count mismatch `
          + `(pins ${retired.pinned}, wanted ${pinnedKeys.length})`,
      );
    } finally {
      host.clearUiCaches();
    }
  } catch (error) {
    throw new Error(`${probeLabel} ${errorDetail(error)}`, { cause: error });
  }

  return result;
}

/**
 * Measure every shipped field once and probe each field at both pack budgets.
 * Joins probe maps 1 and 169 concurrently at each budget.
 * Only integer measured sizes and summary counts enter the returned object.
 * @returns {Promise<{
 *   format: string,
 *   ok: boolean,
 *   counts: {fields: number, sprites: number, images: number},
 *   pinned: {count: number, bytes: number, keys: string[]},
 *   budgets: BudgetProbe[],
 *   fields: Array<{map: number, images: number, bytes: number, withPinsBytes: number}>,
 *   cases: ResidencyCase[],
 *   joins: ResidencyCase[],
 *   overBudgetCases: number
 * }>}
 */
export async function buildFieldResidency() {
  const loader = createRop6AssetLoader({ fetchBytes: readAssetBytes });
  check(typeof loader.loadImage === 'function', 'asset loader image access is missing');

  const resolver = createRoP6SlmResolver(
    await readAssetBytes('blobs/slm.png/0.bin'),
  );
  const mapIds = [...resolver.ids].sort((a, b) => a - b);
  const distinctMapIds = new Set(mapIds).size;
  check(
    mapIds.length === EXPECTED_FIELDS && distinctMapIds === EXPECTED_FIELDS,
    `field record ids mismatch (count ${mapIds.length}, distinct ${distinctMapIds})`,
  );

  const spriteKeys = new Map();
  const pinnedKeySet = new Set();
  for (const setNo of PINNED_SETS) {
    const keys = await spriteKeysOf(spriteKeys, setNo);
    for (const key of keys) {
      pinnedKeySet.add(key);
    }
  }
  check(
    pinnedKeySet.size === EXPECTED_PINNED,
    `permanent field art image count mismatch (count ${pinnedKeySet.size})`,
  );

  const pinnedKeys = sortImageKeys(pinnedKeySet);
  const fields = new Map();
  for (const map of mapIds) {
    const file = resolver.fileOf(map);
    check(
      !file.refusal && typeof file.path === 'string',
      `field record file is missing for map ${map} (${file.refusal ?? 'no path'})`,
    );
    const bytes = await readAssetBytes(file.path);
    let parsed;
    try {
      parsed = parseRoP6Field(bytes, map);
    } catch (error) {
      throw new Error(
        `field record for map ${map} could not be parsed (${errorDetail(error)})`,
        { cause: error },
      );
    }
    check(
      parsed.header?.uid === map,
      `field record uid mismatch for map ${map} (uid ${String(parsed.header?.uid)})`,
    );
    const sets = [
      ...new Set(
        parsed.children
          .filter((child) => child.type === 3 && Number.isInteger(child.setNo))
          .map((child) => child.setNo),
      ),
    ];
    const keys = new Set();
    for (const setNo of sets) {
      const setKeys = await spriteKeysOf(spriteKeys, setNo);
      for (const key of setKeys) {
        keys.add(key);
      }
    }
    fields.set(map, { map, bytes, keys });
  }

  check(
    fields.size === EXPECTED_FIELDS,
    `field record count mismatch (count ${fields.size})`,
  );
  check(
    spriteKeys.size === EXPECTED_SPRITES,
    `sprite set count mismatch (count ${spriteKeys.size})`,
  );

  const allKeySet = new Set(pinnedKeySet);
  for (const keys of spriteKeys.values()) {
    for (const key of keys) {
      allKeySet.add(key);
    }
  }
  check(
    allKeySet.size === EXPECTED_IMAGES,
    `field art image count mismatch (count ${allKeySet.size})`,
  );

  const sizes = new Map();
  for (const key of sortImageKeys(allKeySet)) {
    const parts = key.split(':').map(Number);
    const imageSetNo = parts[0];
    const image = parts[1];
    check(
      parts.length === 2
        && Number.isInteger(imageSetNo) && imageSetNo >= 0
        && Number.isInteger(image) && image >= 0,
      `field art image key is invalid (${key})`,
    );

    let decoded;
    try {
      decoded = await loader.loadImage(imageSetNo, image);
    } catch (error) {
      throw new Error(
        `field art image could not be loaded for key ${key} (${errorDetail(error)})`,
        { cause: error },
      );
    }
    check(
      Boolean(decoded)
        && Number.isInteger(decoded.w) && decoded.w > 0
        && Number.isInteger(decoded.h) && decoded.h > 0,
      `decoded field art image shape is invalid for key ${key}`,
    );
    check(
      decoded.rgba?.byteLength === decoded.w * decoded.h * 4
        && decoded.rgba?.length === decoded.w * decoded.h * 4,
      `decoded field art image size mismatch for key ${key} `
        + `(w ${decoded.w}, h ${decoded.h}, byteLength ${decoded.rgba?.byteLength})`,
    );
    check(
      decoded.rgba.byteLength > 0,
      `decoded field art image size is not positive for key ${key}`,
    );
    sizes.set(key, decoded.rgba.byteLength);
  }

  check(
    sizes.size === EXPECTED_IMAGES,
    `measured field art image count mismatch (count ${sizes.size})`,
  );

  const measuredFields = mapIds.map((map) => {
    const field = fields.get(map);
    check(Boolean(field), `measured field is missing for map ${map}`);
    const withPins = new Set(pinnedKeys);
    for (const key of field.keys) {
      withPins.add(key);
    }
    return {
      map,
      images: field.keys.size,
      bytes: sumBytes(field.keys, sizes),
      withPinsBytes: sumBytes(withPins, sizes),
    };
  });

  const budgets = [true, false].map((ios) => ({
    ios,
    budgetBytes: packMemoryBudget(6, { ios }),
  }));
  check(
    budgets.every((budget) => Number.isInteger(budget.budgetBytes) && budget.budgetBytes > 0)
      && budgets[0].budgetBytes !== budgets[1].budgetBytes,
    'pack memory budgets are invalid',
  );

  const cases = [];
  for (const budget of budgets) {
    for (const map of mapIds) {
      const entry = await probeMaps(fields, sizes, pinnedKeys, budget, [map]);
      cases.push(entry);
    }
  }
  check(
    cases.length === budgets.length * EXPECTED_FIELDS,
    `field residency case count mismatch (count ${cases.length})`,
  );

  const joins = [];
  for (const budget of budgets) {
    const entry = await probeMaps(
      fields,
      sizes,
      pinnedKeys,
      budget,
      [...PAIR_MAPS],
    );
    joins.push(entry);
  }
  check(
    joins.length === budgets.length,
    `field residency pair count mismatch (count ${joins.length})`,
  );

  const overBudgetCases = [...cases, ...joins]
    .filter((entry) => entry.overBudget)
    .length;

  return {
    format: 'rop6-field-residency-v1',
    ok: true,
    counts: {
      fields: fields.size,
      sprites: spriteKeys.size,
      images: sizes.size,
    },
    pinned: {
      count: pinnedKeys.length,
      bytes: sumBytes(pinnedKeys, sizes),
      keys: pinnedKeys,
    },
    budgets,
    fields: measuredFields,
    cases,
    joins,
    overBudgetCases,
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  try {
    if (args.length === 1 && (args[0] === '--help' || args[0] === '-h')) {
      process.stdout.write(`${HELP}\n`);
    } else {
      check(args.length === 0, 'field residency arguments are invalid');
      const result = await buildFieldResidency();
      process.stdout.write(`${JSON.stringify(result)}\n`);
    }
  } catch (error) {
    process.stderr.write(`${errorDetail(error)}\n`);
    process.exitCode = 1;
  }
}
