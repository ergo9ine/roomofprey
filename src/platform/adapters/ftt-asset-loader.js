// @ts-check
/**
 * Unified `ftt\0` LRU container & hot-JSON asset loader adapter (Packs 5 & 6,
 * `E10` §2.2 `DUP-04`).
 *
 * Consolidates the duplicated container/child LRU caching, in-flight container
 * fetch deduplication (`pendingContainers`), image-index decoding, and hot-JSON
 * validation shared by Pack 5 (`src/render/rop5/assets.js`) and Pack 6
 * (`src/render/rop6/assets.js`), giving Pack 5 in-flight dedup automatically.
 */

import {
  parseFttContainer,
  decodeFttEntry,
  findFttEntry,
  parseImageMappings,
  parseImageInfos,
  setPixelSource,
  splitSetPixels,
  decodeImageRgba,
  FTT_ATLASFLAG_FORCE_RGBA,
} from '../primitives/ftt-container.js';
import { base64ToU8 } from '../primitives/base64.js';
import { PackError, isPackError } from '../primitives/errors.js';

/**
 * @typedef {{bytes: number}} FttPin
 * @typedef {{name: string, reason?: string}} FttRefusedEntry
 * @typedef {{containerDir: string, hotSets: number[]}} FttDelivery
 * @typedef {{kind?: string, delivery?: FttDelivery, files?: Record<string, FttPin>, refused?: FttRefusedEntry[], counts?: {imageSets?: number}}} FttManifest
 * @typedef {{kind?: string, set?: number, index?: number, w: number, h: number, rgba: string, src?: unknown}} FttHotDoc
 * @typedef {{img: number, x: number, y: number}} FttAtlasSub
 * @typedef {{flags: number, w: number, h: number, formatWord: number, subs: FttAtlasSub[]}} FttAtlas
 * @typedef {{index: number, at: number, opaque0: number, countA: number, countB: number, countC: number, atlases: FttAtlas[], images: any[]}} FttImageSet
 * @typedef {{name: string, bytes: Uint8Array, parsed: any, kids: Map<string, {data: Uint8Array} & Record<string, any>>, held: number, touched: number}} FttContainerEntry
 * @typedef {{mappings: any, sets: Map<number, FttImageSet>}} FttIndex
 * @typedef {(kind: string, message: string, info?: Record<string, unknown> | null) => PackError} FttMakeError
 * @typedef {{containerFetches: number, containerFetchBytes: number, childDecodes: number, evictions: number}} FttLoaderStats
 * @typedef {object} FttAssetLoader
 * @property {(setIndex: number, img: number) => Promise<any>} loadImage
 * @property {(name: string) => Promise<FttContainerEntry>} ensureContainer
 * @property {(name: string, path: string) => Promise<{data: Uint8Array} & Record<string, any>>} decodeChild
 * @property {() => Promise<FttIndex>} indexOf
 * @property {FttLoaderStats} stats
 * @property {() => number} cachedBytes
 * @property {() => Promise<number[]>} hotSets
 * @property {() => void} clearCache
 * @typedef {object} FttLoaderState
 * @property {(rel: string) => Promise<Uint8Array|ArrayBuffer>} fetchBytes
 * @property {(rel: string) => Promise<any>} json
 * @property {() => Promise<any>} loadManifestDoc
 * @property {string} manifestKind
 * @property {string} imageKind
 * @property {string} stageHint
 * @property {boolean} bypassHot
 * @property {number} decodedBudgetBytes
 * @property {FttMakeError} makeError
 * @property {(err: unknown) => boolean} isLoaderError
 * @property {FttLoaderStats} stats
 * @property {FttManifest | null} manifest
 * @property {Promise<FttManifest> | null} manifestP
 * @property {Set<number> | null} hotSets
 * @property {Set<string> | null} refusedNames
 * @property {Promise<FttIndex> | null} indexP
 * @property {Map<string, FttContainerEntry>} containers
 * @property {Map<string, Promise<FttContainerEntry>>} pendingContainers
 * @property {number} clock
 * @property {number} cachedBytes
 */

/** @type {(set: number, img: number) => string} */
const imageRel = (set, img) => `images/set${String(set).padStart(4, '0')}_img${String(img).padStart(2, '0')}.json`;

/** @param {unknown} x @param {string} what @param {FttMakeError} makeError @returns {Uint8Array} */
function asU8(x, what, makeError) {
  if (x instanceof Uint8Array) return x;
  if (x instanceof ArrayBuffer) return new Uint8Array(x);
  throw makeError('bad-record', `${what}: not bytes (${String(x && (/** @type {{constructor?: {name?: unknown}}} */ (x)).constructor?.name)})`);
}

/** @param {string} b64 @param {string} what @param {FttMakeError} makeError @returns {Uint8Array} */
function decodeHotBase64(b64, what, makeError) {
  let out;
  try {
    out = /** @type {Uint8Array} */ (base64ToU8(b64));
  } catch (err) {
    throw makeError('bad-record', `${what}: invalid base64 payload (${(/** @type {{message?: unknown}} */ (err))?.message ?? err})`, { cause: err });
  }
  if (out.length === 0) throw makeError('bad-record', `${what}: empty base64 payload`);
  return out;
}

/** @param {FttImageSet} set @param {number} img @returns {boolean} */
function resolveAtlasBit12(set, img) {
  let atlasBit12 = false;
  for (const atl of set.atlases) {
    for (const s of atl.subs) {
      if (s.img === img) atlasBit12 = (atl.flags & FTT_ATLASFLAG_FORCE_RGBA) !== 0;
    }
  }
  return atlasBit12;
}

/** @param {FttHotDoc} doc @param {string} rel @param {number} setIndex @param {number} img @param {string} imageKind @param {FttMakeError} makeError @returns {{w: number, h: number, rgba: Uint8Array, path: string, src: unknown}} */
function validateHotDoc(doc, rel, setIndex, img, imageKind, makeError) {
  if (!doc || doc.kind !== imageKind) {
    throw makeError('bad-record', `${rel}: kind '${doc?.kind}' (want '${imageKind}')`, { rel });
  }
  if (doc.set !== setIndex || doc.index !== img) {
    throw makeError('bad-record', `${rel}: set/index ${doc.set}/${doc.index} mismatches ${setIndex}/${img}`, { rel });
  }
  if (!Number.isInteger(doc.w) || !Number.isInteger(doc.h) || doc.w <= 0 || doc.h <= 0) {
    throw makeError('bad-record', `${rel}: bad dims ${String(doc.w)}x${String(doc.h)}`, { rel });
  }
  const rgba = decodeHotBase64(doc.rgba, rel, makeError);
  if (rgba.length !== doc.w * doc.h * 4) {
    throw makeError('bad-record', `${rel}: ${rgba.length} RGBA bytes for ${doc.w}x${doc.h}`, { rel });
  }
  return { w: doc.w, h: doc.h, rgba, path: 'hot-json', src: doc.src };
}

/** @param {FttManifest} m @param {Set<string>} refusedNames @param {string} name @param {FttMakeError} makeError @returns {{rel: string, pin: FttPin}} */
function resolvePinnedContainer(m, refusedNames, name, makeError) {
  const rel = `${(/** @type {FttDelivery} */ (m.delivery)).containerDir}${name}`;
  const pin = m.files && m.files[rel];
  if (pin) return { rel, pin };
  if (refusedNames.has(name)) {
    const why = (/** @type {{reason?: string}} */ ((/** @type {FttRefusedEntry[]} */ (m.refused)).find((r) => r.name === name) || {})).reason || 'refused at staging';
    throw makeError('refused', `container ${name}: ${why}`, { name });
  }
  if (name === 'xlsx.png') {
    throw makeError(
      'refused',
      'xlsx.png is the opaque tables container (staged whole under blobs/xlsx.png/)',
      { name },
    );
  }
  throw makeError('missing', `container ${name} is not staged (no manifest.files[${rel}])`, { rel });
}

/** @param {string} codePrefix @returns {FttMakeError} */
function createMakeError(codePrefix) {
  /** @type {FttMakeError} */ const makeError = (kind, message, info) => new PackError(`${codePrefix}${kind}`, `${codePrefix}${kind}: ${message}`, {
    kind,
    info: info || {},
    detail: info ?? null,
    ...(info && Object.hasOwn(info, 'cause') && info.cause !== undefined ? { cause: info.cause } : {}),
  });
  return makeError;
}

/** @param {string} codePrefix @returns {(err: unknown) => boolean} */
function createIsLoaderError(codePrefix) {
  /** @type {(err: unknown) => boolean} */ const isLoaderError = (err) => err instanceof PackError && err.code.startsWith(codePrefix);
  return isLoaderError;
}

/** @param {(rel: string) => Promise<Uint8Array|ArrayBuffer>} fetchBytes @param {FttMakeError} makeError @param {string} rel @returns {Promise<Uint8Array>} */
async function fetchOne(fetchBytes, makeError, rel) {
  let got;
  try {
    got = await fetchBytes(rel);
  } catch (err) {
    throw makeError('missing', `cannot fetch ${rel}: ${(/** @type {{message?: unknown}} */ (err))?.message ?? err}`, { rel, cause: err });
  }
  return asU8(got, rel, makeError);
}

/** @param {FttLoaderState} state @param {FttManifest} doc */
function seedFromManifest(state, doc) {
  if (!doc || doc.kind !== state.manifestKind) {
    throw state.makeError('bad-manifest', `manifest kind '${doc?.kind}' (want '${state.manifestKind}')`);
  }
  if (!doc.delivery || !Array.isArray(doc.delivery.hotSets) || !doc.delivery.containerDir) {
    throw state.makeError('bad-manifest', `manifest.delivery{hotSets,containerDir} missing (${state.stageHint})`);
  }
  state.hotSets = new Set((/** @type {FttDelivery} */ (doc.delivery)).hotSets);
  state.refusedNames = new Set((doc.refused || []).map((r) => r.name));
}

/** @param {FttLoaderState} state @returns {Promise<FttManifest>} */
async function manifestOf(state) {
  if (state.manifest) {
    if (!state.hotSets) seedFromManifest(state, state.manifest);
    return state.manifest;
  }
  if (!state.manifestP) {
    state.manifestP = (async () => {
      let doc;
      try {
        doc = await state.loadManifestDoc();
      } catch (err) {
        if (state.isLoaderError(err)) throw err;
        throw state.makeError('missing', `cannot fetch manifest.json: ${(/** @type {{message?: unknown}} */ (err))?.message ?? err}`, { cause: err });
      }
      seedFromManifest(state, doc);
      return doc;
    })();
  }
  state.manifest = await state.manifestP;
  return state.manifest;
}

/** @param {FttLoaderState} state @param {FttContainerEntry} container */
function touch(state, container) {
  state.clock += 1;
  container.touched = state.clock;
}

/** @param {FttLoaderState} state @param {string} keepName */
function evictIfNeeded(state, keepName) {
  if (state.cachedBytes <= state.decodedBudgetBytes) return;
  const victims = [...state.containers.entries()]
    .filter(([name, c]) => name !== keepName && c.held > 0)
    .sort((a, b) => a[1].touched - b[1].touched);
  for (const [name, c] of victims) {
    if (state.cachedBytes <= state.decodedBudgetBytes) break;
    state.containers.delete(name);
    state.cachedBytes -= c.held;
    state.stats.evictions += 1;
    if (name === 'image.png') state.indexP = null;
  }
}

/** @param {FttLoaderState} state @param {string} name @param {string} rel @param {FttPin} pin @returns {Promise<FttContainerEntry>} */
async function fetchAndParseContainer(state, name, rel, pin) {
  const bytes = await fetchOne(state.fetchBytes, state.makeError, rel);
  if (bytes.length !== pin.bytes) {
    throw state.makeError('bad-record', `container ${name}: fetched ${bytes.length} B, manifest pins ${pin.bytes} B`, { name });
  }
  let parsed;
  try {
    parsed = parseFttContainer(bytes, { name });
  } catch (err) {
    if (isPackError(err, 'FTT_ERROR')) {
      throw state.makeError('refused', `container ${name}: ${(/** @type {PackError} */ (err)).message}`, { name, cause: err });
    }
    throw err;
  }
  /** @type {FttContainerEntry} */ const cc = { name, bytes, parsed, kids: new Map(), held: bytes.length, touched: 0 };
  touch(state, cc);
  state.containers.set(name, cc);
  state.cachedBytes += cc.held;
  state.stats.containerFetches += 1;
  state.stats.containerFetchBytes += bytes.length;
  evictIfNeeded(state, name);
  return cc;
}

/** @param {FttLoaderState} state @param {string} name @returns {Promise<FttContainerEntry>} */
async function ensureContainer(state, name) {
  const m = await manifestOf(state);
  const { rel, pin } = resolvePinnedContainer(m, (/** @type {Set<string>} */ (state.refusedNames)), name, state.makeError);
  const cached = state.containers.get(name);
  if (cached) {
    touch(state, cached);
    return cached;
  }
  let pending = state.pendingContainers.get(name);
  if (!pending) {
    pending = fetchAndParseContainer(state, name, rel, pin);
    state.pendingContainers.set(name, pending);
    pending.then(
      () => { state.pendingContainers.delete(name); },
      () => { state.pendingContainers.delete(name); },
    );
  }
  const container = await pending;
  touch(state, container);
  return container;
}

/** @param {FttLoaderState} state @param {string} name @param {string} path @returns {Promise<{data: Uint8Array} & Record<string, any>>} */
async function decodeChild(state, name, path) {
  const c = await ensureContainer(state, name);
  const hit = c.kids.get(path);
  if (hit) {
    touch(state, c);
    return hit;
  }
  const target = findFttEntry(c.parsed, path);
  if (!target) {
    throw state.makeError('missing', `container ${name} has no file child ${path}`, { name, path });
  }
  const dec = decodeFttEntry(c.bytes, target, { name });
  c.kids.set(path, dec);
  c.held += dec.data.length;
  state.cachedBytes += dec.data.length;
  state.stats.childDecodes += 1;
  evictIfNeeded(state, name);
  return dec;
}

/** @param {FttLoaderState} state @returns {Promise<FttIndex>} */
async function imageIndexOf(state) {
  if (state.indexP) return state.indexP;
  const p = (async () => {
    const mapBlob = (await decodeChild(state, 'image.png', '/0')).data;
    const infoBlob = (await decodeChild(state, 'image.png', '/1')).data;
    const mappings = parseImageMappings(mapBlob);
    const { sets } = parseImageInfos(infoBlob, mappings.count);
    const byIndex = new Map();
    for (const s of sets) byIndex.set(s.index, s);
    const m = await manifestOf(state);
    if (m.counts && m.counts.imageSets !== sets.length) {
      throw state.makeError('bad-manifest', `image.png infos ${sets.length} sets, manifest pins ${m.counts.imageSets}`);
    }
    return { mappings, sets: byIndex };
  })();
  state.indexP = p;
  try {
    return await p;
  } catch (err) {
    state.indexP = null;
    throw err;
  }
}

/** @param {FttLoaderState} state @param {number} setIndex @param {number} img @returns {Promise<{w: number, h: number, rgba: Uint8Array, path: string, src: {container: string, child: string, blobOffset: number, blobBytes: number}}>} */
async function loadViaContainer(state, setIndex, img) {
  const { mappings, sets } = await imageIndexOf(state);
  const set = sets.get(setIndex);
  if (!set) {
    throw state.makeError('missing', `set ${setIndex} not in the image index`, { set: setIndex, img });
  }
  const src = setPixelSource(mappings, setIndex);
  const blob = (await decodeChild(state, src.file, `/${src.sub}`)).data;
  const split = splitSetPixels(set, blob.length);
  const placement = split.placements.find((p) => p.imageIndex === img);
  if (!placement) {
    throw state.makeError(
      'missing',
      `set ${setIndex} img ${img}: no placement in ${src.file} /${src.sub} (${split.placements.length} placed)`,
      { set: setIndex, img, src },
    );
  }
  const atlasBit12 = resolveAtlasBit12(set, img);
  const slice = blob.subarray(placement.offset, placement.offset + placement.byteLength);
  const rgba = decodeImageRgba(set.images[img], slice, { atlasBit12 });
  if (rgba.rgba.length !== rgba.width * rgba.height * 4) {
    throw state.makeError('bad-record', `set ${setIndex} img ${img}: ${rgba.rgba.length} B for ${rgba.width}x${rgba.height}`);
  }
  return {
    w: rgba.width,
    h: rgba.height,
    rgba: rgba.rgba,
    path: 'container',
    src: { container: src.file, child: `/${src.sub}`, blobOffset: placement.offset, blobBytes: placement.byteLength },
  };
}

/** @param {FttLoaderState} state @param {number} setIndex @param {number} img @returns {Promise<{w: number, h: number, rgba: Uint8Array, path: string, src: unknown}>} */
async function loadViaHotJson(state, setIndex, img) {
  const rel = imageRel(setIndex, img);
  let doc;
  try {
    doc = await state.json(rel);
  } catch (err) {
    if (state.isLoaderError(err)) throw err;
    throw state.makeError('missing', `cannot fetch ${rel}: ${(/** @type {{message?: unknown}} */ (err))?.message ?? err}`, { rel, cause: err });
  }
  return validateHotDoc(doc, rel, setIndex, img, state.imageKind, state.makeError);
}

/** @param {FttLoaderState} state @param {number} setIndex @param {number} img @returns {Promise<any>} */
async function loadImage(state, setIndex, img) {
  if (!Number.isInteger(setIndex) || !Number.isInteger(img) || setIndex < 0 || img < 0) {
    throw state.makeError('bad-record', `loadImage(${String(setIndex)}, ${String(img)}): non-negative ints required`);
  }
  await manifestOf(state);
  if (!state.bypassHot && (/** @type {Set<number>} */ (state.hotSets)).has(setIndex)) return loadViaHotJson(state, setIndex, img);
  return loadViaContainer(state, setIndex, img);
}

/**
 * Create a parameterized LRU FTT container + hot-JSON asset loader.
 *
 * @param {object} opts
 * @param {(rel: string) => Promise<Uint8Array|ArrayBuffer>} opts.fetchBytes
 * @param {(rel: string) => Promise<any>} [opts.fetchJson]
 * @param {(jsonFn: (rel: string) => Promise<any>) => Promise<any>} [opts.fetchManifest]
 * @param {FttManifest|null} [opts.manifest]
 * @param {number} [opts.decodedBudgetBytes=134217728]
 * @param {boolean} [opts.bypassHot=false]
 * @param {string} [opts.manifestKind='ftt.manifest']
 * @param {string} [opts.imageKind='ftt.image']
 * @param {string} [opts.stageHint='stage assets first']
 * @param {string} [opts.errorPrefix='ftt-asset']
 * @returns {FttAssetLoader}
 */
export function createFttAssetLoader(opts) {
  const {
    fetchBytes,
    fetchJson,
    fetchManifest,
    manifest: manifestOpt,
    decodedBudgetBytes = 128 * 1024 * 1024,
    bypassHot = false,
    manifestKind = 'ftt.manifest',
    imageKind = 'ftt.image',
    stageHint = 'stage assets first',
    errorPrefix = 'ftt-asset',
  } = opts || {};

  const codePrefix = `${errorPrefix}-`;
  const makeError = createMakeError(codePrefix);
  const isLoaderError = createIsLoaderError(codePrefix);
  if (typeof fetchBytes !== 'function') {
    throw makeError('bad-manifest', 'opts.fetchBytes is required');
  }

  /** @type {(rel: string) => Promise<any>} */ const json = fetchJson || (async (rel) => JSON.parse(new TextDecoder().decode(await fetchOne(fetchBytes, makeError, rel))));
  const loadManifestDoc = typeof fetchManifest === 'function' ? () => fetchManifest(json) : () => json('manifest.json');

  /** @type {FttLoaderState} */
  const state = {
    fetchBytes,
    json,
    loadManifestDoc,
    manifestKind,
    imageKind,
    stageHint,
    bypassHot,
    decodedBudgetBytes,
    makeError,
    isLoaderError,
    stats: { containerFetches: 0, containerFetchBytes: 0, childDecodes: 0, evictions: 0 },
    manifest: manifestOpt || null,
    manifestP: null,
    hotSets: null,
    refusedNames: null,
    indexP: null,
    containers: new Map(),
    pendingContainers: new Map(),
    clock: 0,
    cachedBytes: 0,
  };

  /** @type {FttAssetLoader} */
  const loader = {
    loadImage: (setIndex, img) => loadImage(state, setIndex, img),
    ensureContainer: (name) => ensureContainer(state, name),
    decodeChild: (name, path) => decodeChild(state, name, path),
    indexOf: () => imageIndexOf(state),
    stats: state.stats,
    cachedBytes: () => state.cachedBytes,
    hotSets: async () => {
      await manifestOf(state);
      return [...(/** @type {Set<number>} */ (state.hotSets))].sort((a, b) => a - b);
    },
    clearCache() {
      state.containers.clear();
      state.cachedBytes = 0;
      state.indexP = null;
    },
  };
  return loader;
}
