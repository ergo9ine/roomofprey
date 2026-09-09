/**
 * Pack-4 UI asset provider: image containers (`df<id>_0` records served as
 * images/ or ui/images/ JSON, `children[i].{w,h,...}`), sprite definitions
 * (ui/sprites.json + defs/ + rest/defs/) and the UIData blob (ui/uidata.json).
 * The frames draw synchronously (the native loads synchronously), so every record a
 * frame touches is fetched BEFORE the frame runs: `preload(names)` (async) then
 * `handle()` / `def()` (sync, throwing when a record was not preloaded).
 */
import { parseRoP4SpriteDef } from '../../render/rop4/spritedef.js';
import { parseRoP4UiData } from '../../render/rop4/uidata.js';
import { createUiSpriteBank } from '../../render/rop4/uisprite.js';

function b64Bytes(b64) {
  const NodeBuffer = globalThis.Buffer;
  if (NodeBuffer) return new Uint8Array(NodeBuffer.from(b64, 'base64'));
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i += 1) out[i] = s.charCodeAt(i);
  return out;
}

/** Containers staged under another file name: the item icon sheet df483_0 (Item::CreateImage @0xa44d0) is images/item-icons.json. */
const CONTAINER_FILE = Object.freeze({ df483_0: 'item-icons' });

export function createUiAssets({ fetchJson, root = 'assets4' }) {
  const containers = new Map();
  const defs = new Map();
  let uidata = null;
  let spriteDoc = null;
  // the records served from rest/ (rest/manifest.json): asked first, so a character sheet costs no 404 probe
  let rest = null;
  const restHas = async (kind, name) => {
    if (rest === null) {
      try {
        const m = await fetchJson(`${root}/rest/manifest.json`);
        rest = { images: new Set((m.images ?? []).map((e) => e.name)), defs: new Set((m.defs ?? []).map((e) => e.name)) };
      } catch { rest = { images: new Set(), defs: new Set() }; }
    }
    return rest[kind].has(name);
  };
  const containerDoc = async (name) => {
    if (containers.has(name)) return containers.get(name);
    let doc = null;
    const dirs = (await restHas('images', name)) ? ['rest/images'] : ['images', 'ui/images'];
    for (const dir of dirs) {
      try { doc = await fetchJson(`${root}/${dir}/${CONTAINER_FILE[name] ?? name}.json`); } catch { doc = null; }
      if (doc && Array.isArray(doc.children)) break;
      doc = null;
    }
    if (!doc) throw new Error(`rop4 ui assets: container ${name} is not served`);
    containers.set(name, doc);
    return doc;
  };
  const assets = {
    async preloadContainers(names) { await Promise.all(names.map(containerDoc)); },
    async preloadCore() {
      if (!uidata) uidata = parseRoP4UiData(b64Bytes((await fetchJson(`${root}/ui/uidata.json`)).payloadB64));
      if (!spriteDoc) spriteDoc = await fetchJson(`${root}/ui/sprites.json`);
    },
    async preloadDefs(ids) {
      await assets.preloadCore();
      for (const id of ids) {
        if (defs.has(id) || spriteDoc.defs[String(id)]) continue;
        let doc = null;
        for (const dir of (await restHas('defs', `df${id}_0`)) ? ['rest/defs'] : ['defs', 'rest/defs']) {
          try { doc = await fetchJson(`${root}/${dir}/df${id}_0.json`); } catch { doc = null; }
          if (doc?.payloadB64) break;
          doc = null;
        }
        if (!doc) throw new Error(`rop4 ui assets: sprite def df${id}_0 is not served`);
        defs.set(id, parseRoP4SpriteDef(b64Bytes(doc.payloadB64)));
      }
    },
    has: (name) => containers.has(name),
    /** The image handle `{ rec, child, w, h }` the Gfx layer draws. */
    handle(rec, child) {
      const doc = containers.get(rec);
      if (!doc) throw new Error(`rop4 ui assets: container ${rec} was not preloaded`);
      const c = doc.children[child];
      if (!c) throw new RangeError(`rop4 ui assets: ${rec} has no child ${child}`);
      return { rec, child, w: c.w, h: c.h };
    },
    /** Child count of a container (GrpMgr::GetMergedGbmImgCount). */
    count(rec) { return containers.get(rec)?.children.length ?? 0; },
    /** The staged child record (pixels) for the 565 renderer. */
    childData(rec, child) { return containers.get(rec).children[child]; },
    def(id) {
      if (defs.has(id)) return defs.get(id);
      const b64 = spriteDoc?.defs[String(id)];
      if (!b64) throw new Error(`rop4 ui assets: sprite def df${id}_0 was not preloaded`);
      defs.set(id, parseRoP4SpriteDef(b64Bytes(b64)));
      return defs.get(id);
    },
    get uiData() { if (!uidata) throw new Error('rop4 ui assets: preloadCore() first'); return uidata; },
    get sprites() { return createUiSpriteBank(spriteDoc); },
  };
  return assets;
}
