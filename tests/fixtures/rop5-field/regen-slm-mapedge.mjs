// regen-slm-mapedge.mjs [p5-FB] — snapshot of the two staged tables that carry
// the node->scene edge, so drift in the staged bytes fails loudly.
//   slm.png/0.bin + /1_<slot>.bin headers  (u32@0x1c = defOffset armed by
//     LoadField @0x14f144; cflSlmField::Construct @0x196962-64)
//   SET_14 rows (SetWorldMapParam @0x179fac; stride 0x34)
// Usage: node tests/fixtures/rop5-field/regen-slm-mapedge.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const { parseRoP5SlmIndex, parseRoP5SlmRecord, roP5WorldMapRows } = await import(
  pathToFileURL(path.join(root, 'src/packs/rop5/render/field.js')).href
);
const { parseRoP5Tables } = await import(
  pathToFileURL(path.join(root, 'src/packs/rop5/core/tables.js')).href
);

const SLM = path.join(root, 'public/assets5/blobs/slm.png');
const index = parseRoP5SlmIndex(fs.readFileSync(path.join(SLM, '0.bin')));
const records = [];
for (let i = 0; i < index.count; i += 1) {
  const rec = parseRoP5SlmRecord(fs.readFileSync(path.join(SLM, `1_${i}.bin`)));
  records.push(rec);
}
const tables = parseRoP5Tables(new Uint8Array(fs.readFileSync(
  path.join(root, 'public/assets5/blobs/xlsx.png/container.bin')
)));
const s14 = tables.sheets.SET_14;

const out = {
  index: { count: index.count, identityIds: index.ids.every((v, i) => v === i) },
  records,
  set14: {
    count: s14.count,
    stride: s14.stride,
    rows: roP5WorldMapRows(tables),
  },
};
fs.writeFileSync(path.join(here, 'mapedge.json'), `${JSON.stringify(out, null, 1)}\n`);
console.log(`mapedge.json: ${records.length} records, ${out.set14.rows.length} SET_14 rows`);
