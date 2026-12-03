/** Regenerate `costume-catalog.json` — the P6-AM catalogue fixture. Everything
 *  is MEASURED from the shipped costume.png records (public/assets6/blobs/
 *  costume.png/0.bin + 1_0..1_27.bin) through `src/render/rop6/costume.js`,
 *  the parser derived from `cCostume_DataManager` (@0x143199/@0x144ff1/
 *  @0x1431e5/@0x14325d and the four record ctors). Run:
 *    node tests/fixtures/rop6-screens/regen-costume-catalog.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseRoP6CostumeCatalog, roP6CostumeCensus, roP6CostumeRows } from '../../../src/packs/rop6/render/costume.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(here, '..', '..', '..');
const dir = path.join(ROOT, 'public', 'assets6', 'blobs', 'costume.png');

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const info = new Uint8Array(fs.readFileSync(path.join(dir, '0.bin')));
const names = ['0.bin', 'container.bin'];
const recordFiles = [];
for (let k = 0; k < 28; k += 1) recordFiles.push(`1_${k}.bin`);
const records = recordFiles.map((f) => new Uint8Array(fs.readFileSync(path.join(dir, f))));
const cat = parseRoP6CostumeCatalog({ info, records });
const cen = roP6CostumeCensus(cat);

const shaOf = {};
for (const f of [...names, ...recordFiles]) {
  try { shaOf[f] = sha(new Uint8Array(fs.readFileSync(path.join(dir, f)))); } catch { /* container.bin may live one level up */ }
}

const models = JSON.parse(JSON.stringify(cat.models));
for (const m of models) for (const pt of m.parts) for (const c of pt.costumes) for (const mm of c.matches) delete mm.revs;

// Row-leg spot samples (the strings tests pin): first visible row per part of
// uid 0 and uid 8 (the hidden-flag character).
const samples = { uid0: { p0: null, p1: null }, uid8: { p0: null, p1: null } };
for (const uid of [0, 8]) {
  const m = cat.modelForUid(uid);
  samples[`uid${uid}`] = { p0: roP6CostumeRows(cat, m, 0), p1: roP6CostumeRows(cat, m, 1) };
}

const doc = {
  kind: 'rop6.costume-catalog-fixture',
  container: 'costume.png',
  recordsStaged: { dir: 'public/assets6/blobs/costume.png', files: Object.keys(shaOf).length },
  sha256: shaOf,
  census: {
    ...cen,
    rowSets: cen.rowSets,
    costumesPerPart: cen.costumesPerPart,
    layersPerModel: cen.layersPerModel,
  },
  models,
  samples,
};

const out = path.join(here, 'costume-catalog.json');
fs.writeFileSync(out, `${JSON.stringify(doc, null, 1)}\n`);
console.log('wrote', path.relative(ROOT, out));
console.log(JSON.stringify({
  models: cen.models, layers: cen.layers, parts: cen.parts, costumes: cen.costumes,
  listed: cen.listedCostumes, hidden: cen.hiddenCostumes, matches: cen.matches, revs: cen.revs,
  anims: cen.anims, animNodes: cen.animNodes, eofExact: cen.eofExact, negRowArt: cen.negRowArt,
  distinctRowSets: cen.distinctRowSets, names: cen.namesDecode,
}, null, 1));
