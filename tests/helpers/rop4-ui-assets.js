/** Node-side synchronous loader for the staged pack-4 UI assets (tests only; the
 *  browser host fetches the same files through src/ui/rop4/assets.js). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseRoP4SpriteDef } from '../../src/packs/rop4/presentation/render/sprite-def.js';
import { parseRoP4UiData } from '../../src/packs/rop4/presentation/render/ui-data.js';
import { createUiSpriteBank } from '../../src/packs/rop4/presentation/render/ui-sprite.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const A4 = path.join(ROOT, 'public', 'assets4');

const containers = new Map();
export function container(name) {
  if (!containers.has(name)) {
    for (const dir of ['images', 'ui/images', 'rest/images']) {
      const f = path.join(A4, dir, `${name === 'df483_0' ? 'item-icons' : name}.json`); // the item icon sheet (Item::CreateImage @0xa44d0)
      if (fs.existsSync(f)) { containers.set(name, JSON.parse(fs.readFileSync(f, 'utf8'))); break; }
    }
    if (!containers.has(name)) throw new Error(`container ${name} is not staged (scripts/rop4-stage-ui.mjs)`);
  }
  return containers.get(name);
}

/** The image handle the Gfx layer takes: { rec, child, w, h }. */
export function imageHandle(rec, child) {
  const c = container(rec).children[child];
  if (!c) throw new Error(`${rec} has no child ${child}`);
  return { rec, child, w: c.w, h: c.h };
}

const b64 = (s) => new Uint8Array(Buffer.from(s, 'base64'));
let uiSprites = null;
export function uiSpriteDoc() {
  if (!uiSprites) uiSprites = JSON.parse(fs.readFileSync(path.join(A4, 'ui', 'sprites.json'), 'utf8'));
  return uiSprites;
}

const defCache = new Map();
/** Parsed definition df<id>_0 from ui/sprites.json, defs/ or rest/defs/. */
export function loadDef(id) {
  if (!defCache.has(id)) {
    const doc = uiSpriteDoc();
    if (doc.defs[String(id)]) defCache.set(id, parseRoP4SpriteDef(b64(doc.defs[String(id)])));
    else {
      for (const dir of ['defs', 'rest/defs']) {
        const f = path.join(A4, dir, `df${id}_0.json`);
        if (fs.existsSync(f)) { defCache.set(id, parseRoP4SpriteDef(b64(JSON.parse(fs.readFileSync(f, 'utf8')).payloadB64))); break; }
      }
    }
    if (!defCache.has(id)) throw new Error(`sprite def df${id}_0 is not staged`);
  }
  return defCache.get(id);
}

let uidata = null;
export function uiData() {
  if (!uidata) uidata = parseRoP4UiData(b64(JSON.parse(fs.readFileSync(path.join(A4, 'ui', 'uidata.json'), 'utf8')).payloadB64));
  return uidata;
}
export function uiSpriteBank() { return createUiSpriteBank(uiSpriteDoc()); }

/** The asset interface the frame host consumes (same shape as src/ui/rop4/assets.js, but synchronous lazy fs reads). */
export function nodeAssets() {
  return {
    has: (name) => { try { container(name); return true; } catch { return false; } },
    handle: (rec, child) => imageHandle(rec, child),
    count: (rec) => container(rec).children.length,
    childData: (rec, child) => container(rec).children[child],
    def: (id) => loadDef(id),
    get uiData() { return uiData(); },
    get sprites() { return uiSpriteBank(); },
  };
}

let strDoc = null;
export function uiStringsDoc() {
  if (!strDoc) strDoc = JSON.parse(fs.readFileSync(path.join(A4, 'ui', 'strings.json'), 'utf8'));
  return strDoc;
}
