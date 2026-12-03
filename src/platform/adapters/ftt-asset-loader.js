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

const imageRel = (set, img) => `images/set${String(set).padStart(4, '0')}_img${String(img).padStart(2, '0')}.json`;

function asU8(x, what, makeError) {
  if (x instanceof Uint8Array) return x;
  if (x instanceof ArrayBuffer) return new Uint8Array(x);
  throw makeError('bad-record', `${what}: not bytes (${String(x && x.constructor && x.constructor.name)})`);
}

function decodeHotBase64(b64, what, makeError) {
  let out;
  try {
    out = base64ToU8(b64);
  } catch (err) {
    throw makeError('bad-record', `${what}: invalid base64 payload (${err?.message ?? err})`, { cause: err });
  }
  if (out.length === 0) throw makeError('bad-record', `${what}: empty base64 payload`);
  return out;
}

function resolveAtlasBit12(set, img) {
  let atlasBit12 = false;
  for (const atl of set.atlases) {
    for (const s of atl.subs) {
      if (s.img === img) atlasBit12 = (atl.flags & FTT_ATLASFLAG_FORCE_RGBA) !== 0;
    }
  }
  return atlasBit12;
}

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

function resolvePinnedContainer(m, refusedNames, name, makeError) {
  const rel = `${m.delivery.containerDir}${name}`;
  const pin = m.files && m.files[rel];
  if (pin) return { rel, pin };
  if (refusedNames.has(name)) {
    const why = (m.refused.find((r) => r.name === name) || {}).reason || 'refused at staging';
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

/**
 * Create a parameterized LRU FTT container + hot-JSON asset loader.
 *
 * @param {object} opts
 * @param {(rel: string) => Promise<Uint8Array|ArrayBuffer>} opts.fetchBytes
 * @param {(rel: string) => Promise<any>} [opts.fetchJson]
 * @param {(jsonFn: (rel: string) => Promise<any>) => Promise<any>} [opts.fetchManifest]
 * @param {object|null} [opts.manifest]
 * @param {number} [opts.decodedBudgetBytes=134217728]
 * @param {boolean} [opts.bypassHot=false]
 * @param {string} [opts.manifestKind='ftt.manifest']
 * @param {string} [opts.imageKind='ftt.image']
 * @param {string} [opts.stageHint='stage assets first']
 * @param {string} [opts.errorPrefix='ftt-asset']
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
  const makeError = (kind, message, info) => new PackError(`${codePrefix}${kind}`, `${codePrefix}${kind}: ${message}`, {
    kind,
    info: info || {},
    detail: info ?? null,
    ...(info && Object.hasOwn(info, 'cause') && info.cause !== undefined ? { cause: info.cause } : {}),
  });
  const isLoaderError = (err) => err instanceof PackError && err.code.startsWith(codePrefix);
  if (typeof fetchBytes !== 'function') {
    throw makeError('bad-manifest', 'opts.fetchBytes is required');
  }

  const stats = { containerFetches: 0, containerFetchBytes: 0, childDecodes: 0, evictions: 0 };
  let manifest = manifestOpt || null;
  let manifestP = null;
  let hotSets = null;
  let refusedNames = null;
  let indexP = null;
  const containers = new Map();
  const pendingContainers = new Map();
  let clock = 0;
  let cachedBytes = 0;

  async function fetchOne(rel) {
    let got;
    try {
      got = await fetchBytes(rel);
    } catch (err) {
      throw makeError('missing', `cannot fetch ${rel}: ${err?.message ?? err}`, { rel, cause: err });
    }
    return asU8(got, rel, makeError);
  }

  const json = fetchJson || (async (rel) => JSON.parse(new TextDecoder().decode(await fetchOne(rel))));
  const loadManifestDoc = typeof fetchManifest === 'function' ? () => fetchManifest(json) : () => json('manifest.json');

  function seedFromManifest(doc) {
    if (!doc || doc.kind !== manifestKind) {
      throw makeError('bad-manifest', `manifest kind '${doc?.kind}' (want '${manifestKind}')`);
    }
    if (!doc.delivery || !Array.isArray(doc.delivery.hotSets) || !doc.delivery.containerDir) {
      throw makeError('bad-manifest', `manifest.delivery{hotSets,containerDir} missing (${stageHint})`);
    }
    hotSets = new Set(doc.delivery.hotSets);
    refusedNames = new Set((doc.refused || []).map((r) => r.name));
  }

  async function manifestOf() {
    if (manifest) {
      if (!hotSets) seedFromManifest(manifest);
      return manifest;
    }
    if (!manifestP) {
      manifestP = (async () => {
        let doc;
        try {
          doc = await loadManifestDoc();
        } catch (err) {
          if (isLoaderError(err)) throw err;
          throw makeError('missing', `cannot fetch manifest.json: ${err?.message ?? err}`, { cause: err });
        }
        seedFromManifest(doc);
        return doc;
      })();
    }
    manifest = await manifestP;
    return manifest;
  }

  function touch(container) {
    clock += 1;
    container.touched = clock;
  }

  function evictIfNeeded(keepName) {
    if (cachedBytes <= decodedBudgetBytes) return;
    const victims = [...containers.entries()]
      .filter(([name, c]) => name !== keepName && c.held > 0)
      .sort((a, b) => a[1].touched - b[1].touched);
    for (const [name, c] of victims) {
      if (cachedBytes <= decodedBudgetBytes) break;
      containers.delete(name);
      cachedBytes -= c.held;
      stats.evictions += 1;
      if (name === 'image.png') indexP = null;
    }
  }

  async function fetchAndParseContainer(name, rel, pin) {
    const bytes = await fetchOne(rel);
    if (bytes.length !== pin.bytes) {
      throw makeError('bad-record', `container ${name}: fetched ${bytes.length} B, manifest pins ${pin.bytes} B`, { name });
    }
    let parsed;
    try {
      parsed = parseFttContainer(bytes, { name });
    } catch (err) {
      if (isPackError(err, 'FTT_ERROR')) {
        throw makeError('refused', `container ${name}: ${err.message}`, { name, cause: err });
      }
      throw err;
    }
    const cc = { name, bytes, parsed, kids: new Map(), held: bytes.length, touched: 0 };
    touch(cc);
    containers.set(name, cc);
    cachedBytes += cc.held;
    stats.containerFetches += 1;
    stats.containerFetchBytes += bytes.length;
    evictIfNeeded(name);
    return cc;
  }

  async function ensureContainer(name) {
    const m = await manifestOf();
    const { rel, pin } = resolvePinnedContainer(m, refusedNames, name, makeError);
    const cached = containers.get(name);
    if (cached) {
      touch(cached);
      return cached;
    }
    let pending = pendingContainers.get(name);
    if (!pending) {
      pending = fetchAndParseContainer(name, rel, pin);
      pendingContainers.set(name, pending);
      pending.then(
        () => { pendingContainers.delete(name); },
        () => { pendingContainers.delete(name); },
      );
    }
    const container = await pending;
    touch(container);
    return container;
  }

  async function decodeChild(name, path) {
    const c = await ensureContainer(name);
    const hit = c.kids.get(path);
    if (hit) {
      touch(c);
      return hit;
    }
    const target = findFttEntry(c.parsed, path);
    if (!target) {
      throw makeError('missing', `container ${name} has no file child ${path}`, { name, path });
    }
    const dec = decodeFttEntry(c.bytes, target, { name });
    c.kids.set(path, dec);
    c.held += dec.data.length;
    cachedBytes += dec.data.length;
    stats.childDecodes += 1;
    evictIfNeeded(name);
    return dec;
  }

  async function indexOf() {
    if (indexP) return indexP;
    const p = (async () => {
      const mapBlob = (await decodeChild('image.png', '/0')).data;
      const infoBlob = (await decodeChild('image.png', '/1')).data;
      const mappings = parseImageMappings(mapBlob);
      const { sets } = parseImageInfos(infoBlob, mappings.count);
      const byIndex = new Map();
      for (const s of sets) byIndex.set(s.index, s);
      const m = await manifestOf();
      if (m.counts && m.counts.imageSets !== sets.length) {
        throw makeError('bad-manifest', `image.png infos ${sets.length} sets, manifest pins ${m.counts.imageSets}`);
      }
      return { mappings, sets: byIndex };
    })();
    indexP = p;
    try {
      return await p;
    } catch (err) {
      indexP = null;
      throw err;
    }
  }

  async function loadViaContainer(setIndex, img) {
    const { mappings, sets } = await indexOf();
    const set = sets.get(setIndex);
    if (!set) {
      throw makeError('missing', `set ${setIndex} not in the image index`, { set: setIndex, img });
    }
    const src = setPixelSource(mappings, setIndex);
    const blob = (await decodeChild(src.file, `/${src.sub}`)).data;
    const split = splitSetPixels(set, blob.length);
    const placement = split.placements.find((p) => p.imageIndex === img);
    if (!placement) {
      throw makeError(
        'missing',
        `set ${setIndex} img ${img}: no placement in ${src.file} /${src.sub} (${split.placements.length} placed)`,
        { set: setIndex, img, src },
      );
    }
    const atlasBit12 = resolveAtlasBit12(set, img);
    const slice = blob.subarray(placement.offset, placement.offset + placement.byteLength);
    const rgba = decodeImageRgba(set.images[img], slice, { atlasBit12 });
    if (rgba.rgba.length !== rgba.width * rgba.height * 4) {
      throw makeError('bad-record', `set ${setIndex} img ${img}: ${rgba.rgba.length} B for ${rgba.width}x${rgba.height}`);
    }
    return {
      w: rgba.width,
      h: rgba.height,
      rgba: rgba.rgba,
      path: 'container',
      src: { container: src.file, child: `/${src.sub}`, blobOffset: placement.offset, blobBytes: placement.byteLength },
    };
  }

  async function loadViaHotJson(setIndex, img) {
    const rel = imageRel(setIndex, img);
    let doc;
    try {
      doc = await json(rel);
    } catch (err) {
      if (isLoaderError(err)) throw err;
      throw makeError('missing', `cannot fetch ${rel}: ${err?.message ?? err}`, { rel, cause: err });
    }
    return validateHotDoc(doc, rel, setIndex, img, imageKind, makeError);
  }

  async function loadImage(setIndex, img) {
    if (!Number.isInteger(setIndex) || !Number.isInteger(img) || setIndex < 0 || img < 0) {
      throw makeError('bad-record', `loadImage(${String(setIndex)}, ${String(img)}): non-negative ints required`);
    }
    await manifestOf();
    if (!bypassHot && hotSets.has(setIndex)) return loadViaHotJson(setIndex, img);
    return loadViaContainer(setIndex, img);
  }

  return {
    loadImage,
    ensureContainer,
    decodeChild,
    indexOf,
    stats,
    cachedBytes: () => cachedBytes,
    hotSets: async () => {
      await manifestOf();
      return [...hotSets].sort((a, b) => a - b);
    },
    clearCache() {
      containers.clear();
      cachedBytes = 0;
      indexP = null;
    },
  };
}
