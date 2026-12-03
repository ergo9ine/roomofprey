import fs from 'node:fs';
import { decodeRoP6File } from '../../../src/packs/rop6/core/script.js';
import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';
import { parseFttContainer, decodeFttEntry, parseImageMappings, parseImageInfos } from '../../../src/platform/primitives/ftt-container.js';
import { parseRoP6SpriteSet } from '../../../src/packs/rop6/render/sprite.js';
import { parseRoP6SlmIndex, parseRoP6Field } from '../../../src/packs/rop6/render/field.js';

const U8 = (p) => new Uint8Array(fs.readFileSync(p));
const sortedHist = (m) => Object.fromEntries([...m.entries()].sort((a, b) => Number(a[0]) - Number(b[0])));

const corpus = decodeRoP6File(U8('public/assets6/blobs/script000.png/container.bin'), { decompress: (p) => decompressLzmaAlone(p) });
const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const fade = {};
for (const op of [158, 159, 160, 161, 162]) fade[op] = { n: 0, colors: new Map(), limits: new Map() };
const eff = {};
for (const op of [163, 164, 165, 166, 167, 168, 169, 174, 180, 181, 182, 183, 184, 185, 234]) eff[op] = 0;
const qte = {};
const tal = {};
let total = 0;
for (const chunk of Object.values(corpus.chunks)) {
  for (const blk of chunk.blocks || []) {
    for (const cmd of blk.commands) {
      total += 1;
      if (fade[cmd.op]) {
        const f = fade[cmd.op];
        f.n += 1;
        const key = `${u16(cmd.args, 0)},${u16(cmd.args, 2)},${u16(cmd.args, 4)}`;
        f.colors.set(key, (f.colors.get(key) || 0) + 1);
        f.limits.set(u16(cmd.args, 6), (f.limits.get(u16(cmd.args, 6)) || 0) + 1);
      }
      if (eff[cmd.op] !== undefined) eff[cmd.op] += 1;
      if (cmd.op >= 135 && cmd.op <= 141) qte[cmd.op] = (qte[cmd.op] || 0) + 1;
      if (cmd.op >= 142 && cmd.op <= 154 && [142, 151, 152, 153, 154].includes(cmd.op)) tal[cmd.op] = (tal[cmd.op] || 0) + 1;
    }
  }
}

const idx = parseRoP6SlmIndex(U8('public/assets6/blobs/slm.png/0.bin'));
let idsFirstNonFixed = -1;
for (let i = 0; i < idx.count; i += 1) {
  if (idx.ids[i] !== i) { idsFirstNonFixed = i; break; }
}
const idSet = new Set([...idx.ids]);
const idsGap = [...Array(543).keys()].filter((x) => !idSet.has(x) && x <= 542);
const files = fs.readdirSync('public/assets6/blobs/slm.png').filter((f) => /^1_\d+\.bin$/.test(f)).sort((a, b) => +a.slice(2, -4) - +b.slice(2, -4));
const ch = { sprite: 0, trigger: 0, other: 0 };
const zooms = new Map();
let nameUsed = 0;
let descUsed = 0;
let uidMatches = 0;
let maxField = null;
for (const f of files) {
  const p = parseRoP6Field(U8(`public/assets6/blobs/slm.png/${f}`), +f.slice(2, -4));
  for (const c of p.children) {
    if (c.type === 3) ch.sprite += 1;
    else if (c.type === 4) ch.trigger += 1;
    else ch.other += 1;
  }
  if (p.header.uid === idx.ids[+f.slice(2, -4)]) uidMatches += 1;
  zooms.set(p.header.zoom, (zooms.get(p.header.zoom) || 0) + 1);
  if (p.header.nameOff >= 0) nameUsed += 1;
  if (p.header.descOff >= 0) descUsed += 1;
  if (!maxField || p.header.w * p.header.h > maxField.w * maxField.h) maxField = { file: f, w: p.header.w, h: p.header.h };
}

const imgCont = U8('public/assets6/containers/image.png');
const parsed = parseFttContainer(imgCont, { name: 'image.png' });
function child(path) {
  let t = null;
  const walk = (list) => { for (const e of list) { if (e.file && e.path === path) t = e; else if (e.children) walk(e.children); } };
  walk(parsed.entries);
  return decodeFttEntry(imgCont, t, { name: 'image.png' }).data;
}
const mappings = parseImageMappings(child('/0'));
const info = parseImageInfos(child('/1'), mappings.count);
const sets = new Map();
for (const s of info.sets) sets.set(s.index, s);
const artSets = {};
for (const n of [155, 225, 63, 466]) {
  const sp = parseRoP6SpriteSet(U8(`public/assets6/blobs/sprite.png/1_${n}.bin`), n);
  const is = sets.get(sp.header.imageSetNo);
  const fmts = {};
  for (const im of is.images) fmts[im.format] = (fmts[im.format] || 0) + 1;
  artSets[n] = { imageSet: sp.header.imageSetNo, images: is.images.length, formats: fmts, datas: sp.header.dataCount, frames: sp.header.frameCount };
}
const allFormats = new Map();
for (const s of sets.values()) for (const im of s.images) allFormats.set(im.format, (allFormats.get(im.format) || 0) + 1);

const doc = {
  kind: 'rop6.field.census',
  provenance: 'recomputed by tests/rop6-render.test.js from public/assets6; regenerate: node scratch/rop6-field/census-gen.mjs',
  corpus: { total },
  fades: {
    total: [158, 159, 160, 161, 162].reduce((s, o) => s + fade[o].n, 0),
    byOp: Object.fromEntries([158, 159, 160, 161, 162].map((o) => [o, fade[o].n])),
    colorsByOp: Object.fromEntries([158, 159, 160, 161, 162].filter((o) => fade[o].n).map((o) => [o, sortedHist(fade[o].colors)])),
    limitsByOp: Object.fromEntries([158, 159, 160, 161, 162].filter((o) => fade[o].n).map((o) => [o, sortedHist(fade[o].limits)])),
  },
  effectOps: { ...eff, qte, talent: tal },
  fields: {
    count: idx.count,
    files: files.length,
    namesOff: idx.namesOff,
    idsFirstNonFixed,
    idsGap,
    idsMax: Math.max(...idx.ids),
    uidMatchesIndex: uidMatches,
    children: ch,
    fieldZoomValues: sortedHist(zooms),
    nameUsed,
    descUsed,
    maxField,
  },
  artSets,
  imageFormats: sortedHist(allFormats),
};
fs.writeFileSync('tests/fixtures/rop6-field/census.json', JSON.stringify(doc, null, 2) + '\n');
console.log('wrote', total, 'cmds; fades', doc.fades.total, '; fields', doc.fields.count, '; children', JSON.stringify(ch));
