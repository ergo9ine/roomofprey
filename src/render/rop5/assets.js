/** Pack-5 (Gray City) browser-side asset loader: containers-as-is + hot JSON.
 *
 * Delivery design (P5-V, see `.analysis/rop5/audit/V-assets.md` for the
 * measurement record): the 210 ftt-parseable containers are staged
 * byte-identical under `containers/`, and only the sets the shipped slice
 * (title + chapter 1) was MEASURED to read are pre-expanded to
 * `images/setNNNN_imgNN.json`. Everything else decodes on demand:
 *
 *   fetch container bytes -> parseFttContainer -> decodeFttEntry (only the
 *   children the set needs) -> splitSetPixels -> decodeImageRgba
 *
 * which is the SAME exported pipeline `scripts/rop5-stage.mjs` uses to
 * produce the staged JSON — so the two delivery paths agree byte-for-byte
 * (proven in `tests/rop5-assets.test.js` for every image of every hot set).
 * No re-encoding, no guesswork: any byte the decoder cannot account for
 * throws an `FttError` naming the container/offset/field.
 *
 * Fail-closed by name (never a silent blank):
 * - `rop5-asset-missing`    fetch failed / no shipped bytes / no placement
 * - `rop5-asset-refused`    the container is in the manifest `refused` list
 *                           or is the opaque xlsx tables container
 * - `rop5-asset-bad-manifest` / `rop5-asset-bad-record` structural mismatch
 *
 * Environment: browser + node dual. The host injects `fetchBytes(rel)`
 * (Promise<Uint8Array|ArrayBuffer>) and optional `fetchJson(rel)` over the
 * staged data base (same rel paths as `src/game/rop5/boot.js`).
 */
import {
  parseFttContainer,
  decodeFttEntry,
  parseImageMappings,
  parseImageInfos,
  setPixelSource,
  splitSetPixels,
  decodeImageRgba,
  FTT_ATLASFLAG_FORCE_RGBA,
  FttError,
} from './ftt.js';

export class Rop5AssetError extends Error {
  constructor(code, message, info) {
    super(`rop5-asset-${code}: ${message}`);
    this.name = `rop5-asset-${code}`;
    this.info = info || {};
  }
}

function asU8(x, what) {
  if (x instanceof Uint8Array) return x;
  if (x instanceof ArrayBuffer) return new Uint8Array(x);
  throw new Rop5AssetError('bad-record', `${what}: not bytes (${String(x && x.constructor && x.constructor.name)})`);
}

// Dual-environment base64 (same discipline as boot.js rop5B64ToU8).
function b64ToU8(b64, what) {
  let out;
  const nodeBuffer = globalThis.Buffer;
  if (typeof nodeBuffer !== 'undefined' && typeof nodeBuffer.from === 'function') {
    out = new Uint8Array(nodeBuffer.from(b64, 'base64'));
  } else {
    const bin = globalThis.atob(b64);
    out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  }
  if (out.length === 0) throw new Rop5AssetError('bad-record', `${what}: empty base64 payload`);
  return out;
}

const imageRel = (set, img) => `images/set${String(set).padStart(4, '0')}_img${String(img).padStart(2, '0')}.json`;

/**
 * @param {object} opts
 *   fetchBytes(rel): staged-bytes transport (required).
 *   fetchJson(rel): staged JSON transport (default: fetchBytes + JSON.parse).
 *   manifest: preloaded staged manifest (default: fetchJson('manifest.json')).
 *   decodedBudgetBytes: LRU cap over cached container bytes + decoded
 *     children (default 128 MB; evicting a container drops its children).
 *   bypassHot: always take the container path (used by the byte-equality
 *     proof; the hot JSON path then stays reachable only for other callers).
 */
export function createRop5AssetLoader(opts) {
  const {
    fetchBytes,
    fetchJson,
    manifest: manifestOpt,
    decodedBudgetBytes = 128 * 1024 * 1024,
    bypassHot = false,
  } = opts || {};
  if (typeof fetchBytes !== 'function') {
    throw new Rop5AssetError('bad-manifest', 'opts.fetchBytes is required');
  }
  const json = fetchJson || (async (rel) => JSON.parse(new TextDecoder().decode(await fetchOne(rel))));

  const stats = { containerFetches: 0, containerFetchBytes: 0, childDecodes: 0, evictions: 0 };
  let manifest = manifestOpt || null;
  let manifestP = null;
  let hotSets = null; // Set<index> | null (null = none staged hot)
  let refusedNames = null; // Set<name>
  let indexP = null; // { mappings, sets: Map<index,set> }
  const containers = new Map(); // name -> {bytes, parsed, kids: Map<path,decoded|null>, held, touched}
  let clock = 0;
  let cachedBytes = 0;

  async function fetchOne(rel) {
    let got;
    try {
      got = await fetchBytes(rel);
    } catch (err) {
      throw new Rop5AssetError('missing', `cannot fetch ${rel}: ${err?.message ?? err}`, { rel, cause: err });
    }
    return asU8(got, rel);
  }

  function seedFromManifest(doc) {
    if (!doc || doc.kind !== 'rop5.manifest') {
      throw new Rop5AssetError('bad-manifest', `manifest kind '${doc?.kind}' (want 'rop5.manifest')`);
    }
    if (!doc.delivery || !Array.isArray(doc.delivery.hotSets) || !doc.delivery.containerDir) {
      throw new Rop5AssetError(
        'bad-manifest',
        'manifest.delivery{hotSets,containerDir} missing (stage with scripts/rop5-stage.mjs after P5-V)',
      );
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
          doc = await json('manifest.json');
        } catch (err) {
          if (err instanceof Rop5AssetError) throw err;
          throw new Rop5AssetError('missing', `cannot fetch manifest.json: ${err?.message ?? err}`);
        }
        if (!doc || doc.kind !== 'rop5.manifest') {
          throw new Rop5AssetError('bad-manifest', `manifest kind '${doc?.kind}' (want 'rop5.manifest')`);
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
      .filter(([name, c]) => name !== keepName && c.kids.size > 0)
      .sort((a, b) => a[1].touched - b[1].touched);
    for (const [name, c] of victims) {
      if (cachedBytes <= decodedBudgetBytes) break;
      containers.delete(name);
      cachedBytes -= c.held;
      stats.evictions += 1;
      if (name === 'image.png') indexP = null; // the parsed index lives on this container
    }
  }

  async function ensureContainer(name) {
    const m = await manifestOf();
    const rel = `${m.delivery.containerDir}${name}`;
    const pin = m.files && m.files[rel];
    if (!pin) {
      if (refusedNames.has(name)) {
        const why = (m.refused.find((r) => r.name === name) || {}).reason || 'refused at staging';
        throw new Rop5AssetError('refused', `container ${name}: ${why}`, { name });
      }
      if (name === 'xlsx.png') {
        throw new Rop5AssetError(
          'refused',
          'xlsx.png is the opaque tables container (staged whole under blobs/xlsx.png/)',
          { name },
        );
      }
      throw new Rop5AssetError('missing', `container ${name} is not staged (no manifest.files[${rel}])`, { rel });
    }
    let c = containers.get(name);
    if (c) {
      touch(c);
      return c;
    }
    const bytes = await fetchOne(rel);
    if (bytes.length !== pin.bytes) {
      throw new Rop5AssetError(
        'bad-record',
        `container ${name}: fetched ${bytes.length} B, manifest pins ${pin.bytes} B`,
        { name },
      );
    }
    let parsed;
    try {
      parsed = parseFttContainer(bytes, { name });
    } catch (err) {
      if (err instanceof FttError) {
        throw new Rop5AssetError('refused', `container ${name}: ${err.message}`, { name, cause: err });
      }
      throw err;
    }
    c = { name, bytes, parsed, kids: new Map(), held: bytes.length, touched: 0 };
    touch(c);
    containers.set(name, c);
    cachedBytes += c.held;
    stats.containerFetches += 1;
    stats.containerFetchBytes += bytes.length;
    evictIfNeeded(name);
    return c;
  }

  /** Decode (and cache) one file child of a container. */
  async function decodeChild(name, path) {
    const c = await ensureContainer(name);
    const hit = c.kids.get(path);
    if (hit) {
      touch(c);
      return hit;
    }
    let target = null;
    const walk = (list) => {
      for (const e of list) {
        if (e.file && e.path === path) target = e;
        else if (e.children) walk(e.children);
      }
    };
    walk(c.parsed.entries);
    if (!target) {
      throw new Rop5AssetError('missing', `container ${name} has no file child ${path}`, { name, path });
    }
    const dec = decodeFttEntry(c.bytes, target, { name }); // FttError names offsets; let it surface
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
        throw new Rop5AssetError(
          'bad-manifest',
          `image.png infos ${sets.length} sets, manifest pins ${m.counts.imageSets}`,
        );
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

  /** Container path: decode exactly what one (set, img) needs. */
  async function loadViaContainer(setIndex, img) {
    const { mappings, sets } = await indexOf();
    const set = sets.get(setIndex);
    if (!set) {
      throw new Rop5AssetError('missing', `set ${setIndex} not in the image index`, { set: setIndex, img });
    }
    const src = setPixelSource(mappings, setIndex);
    const dec = await decodeChild(src.file, `/${src.sub}`);
    const blob = dec.data;
    const split = splitSetPixels(set, blob.length);
    const placement = split.placements.find((p) => p.imageIndex === img);
    if (!placement) {
      throw new Rop5AssetError(
        'missing',
        `set ${setIndex} img ${img}: no placement in ${src.file} /${src.sub} (${split.placements.length} placed)`,
        { set: setIndex, img, src },
      );
    }
    const info = set.images[img];
    let atlasBit12 = false;
    for (const atl of set.atlases) {
      for (const s of atl.subs) if (s.img === img) atlasBit12 = (atl.flags & FTT_ATLASFLAG_FORCE_RGBA) !== 0;
    }
    const rgba = decodeImageRgba(info, blob.subarray(placement.offset, placement.offset + placement.byteLength), { atlasBit12 });
    if (rgba.rgba.length !== rgba.width * rgba.height * 4) {
      throw new Rop5AssetError(
        'bad-record',
        `set ${setIndex} img ${img}: ${rgba.rgba.length} B for ${rgba.width}x${rgba.height}`,
      );
    }
    return {
      w: rgba.width,
      h: rgba.height,
      rgba: rgba.rgba,
      path: 'container',
      src: { container: src.file, child: `/${src.sub}`, blobOffset: placement.offset, blobBytes: placement.byteLength },
    };
  }

  /** Hot path: staged per-image JSON, validated like boot.js rop5CheckedImage. */
  async function loadViaHotJson(setIndex, img) {
    const rel = imageRel(setIndex, img);
    let doc;
    try {
      doc = await json(rel);
    } catch (err) {
      if (err instanceof Rop5AssetError) throw err;
      throw new Rop5AssetError('missing', `cannot fetch ${rel}: ${err?.message ?? err}`, { rel });
    }
    if (!doc || doc.kind !== 'rop5.image') {
      throw new Rop5AssetError('bad-record', `${rel}: kind '${doc?.kind}' (want 'rop5.image')`, { rel });
    }
    if (doc.set !== setIndex || doc.index !== img) {
      throw new Rop5AssetError('bad-record', `${rel}: set/index ${doc.set}/${doc.index} mismatches ${setIndex}/${img}`, { rel });
    }
    if (!Number.isInteger(doc.w) || !Number.isInteger(doc.h) || doc.w <= 0 || doc.h <= 0) {
      throw new Rop5AssetError('bad-record', `${rel}: bad dims ${String(doc.w)}x${String(doc.h)}`, { rel });
    }
    const rgba = b64ToU8(doc.rgba, rel);
    if (rgba.length !== doc.w * doc.h * 4) {
      throw new Rop5AssetError('bad-record', `${rel}: ${rgba.length} RGBA bytes for ${doc.w}x${doc.h}`, { rel });
    }
    return { w: doc.w, h: doc.h, rgba, path: 'hot-json', src: doc.src };
  }

  /** Public API: one staged image as { w, h, rgba } (+ path/src census). */
  async function loadImage(setIndex, img) {
    if (!Number.isInteger(setIndex) || !Number.isInteger(img) || setIndex < 0 || img < 0) {
      throw new Rop5AssetError('bad-record', `loadImage(${String(setIndex)}, ${String(img)}): non-negative ints required`);
    }
    const m = await manifestOf();
    if (!bypassHot && hotSets.has(setIndex)) return loadViaHotJson(setIndex, img);
    void m;
    return loadViaContainer(setIndex, img);
  }

  return {
    loadImage,
    stats,
    cachedBytes: () => cachedBytes,
    hotSets: async () => [...(await manifestOf(), hotSets)].sort((a, b) => a - b),
    clearCache() {
      containers.clear();
      cachedBytes = 0;
      indexP = null;
    },
  };
}
