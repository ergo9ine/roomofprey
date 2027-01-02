#!/usr/bin/env node
/**
 * rop4-stage-ui.mjs - stage the pack-4 UI assets the title / menu / options /
 * help / save frames draw, into public/assets4/ui/ (a NEW directory: this script
 * never rewrites anything scripts/rop4-stage.mjs owns).
 *
 *   ui/uidata.json    df1882_0 (the 19,718-byte UIData blob, `UIData::load
 *                     @0xcee3c`) as raw bytes; parsed at runtime by
 *                     src/render/rop4/uidata.js
 *   ui/sprites.json   every sprite-def record df1946_0..df2200_0 (the UI-auto
 *                     defs: wire id w -> def 1945+w, `SP_LoadAutoSprite_
 *                     GbmDataIdx @0xcb14c`; plus the TitleFrame/popup defs
 *                     2133..2198) as raw bytes; parsed by spritedef.js
 *   ui/images/*.json  the image containers the frames load that images/ does not
 *                     serve (same roomofprey4-image-asset-v1 schema, same
 *                     decoder as scripts/rop4-stage.mjs stageImages)
 *
 * The container list is the union of the SDK resource names the shipped
 * frames request while running under Unicorn (tools/rop-audit/rop4-ui-
 * assets-cpu.py -> tests/fixtures/rop4-parity-ui/loaded-resources.json), so it
 * is derived from the binary, not from id ranges.
 *
 * Usage: node scripts/rop4-stage-ui.mjs
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { decodeContainer, decodeChild, TRANSPARENT_KEY_565 } from '../src/packs/rop4/presentation/render/image-codec.js';
import { parseRoP4SpriteDef } from '../src/packs/rop4/presentation/render/sprite-def.js';
import { parseRoP4UiData } from '../src/packs/rop4/presentation/render/ui-data.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ANALYSIS_MANIFEST = join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const R4REC = join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const DEST = join(ROOT, 'public', 'assets4');
const UI = join(DEST, 'ui');
const LOADED = join(ROOT, 'tests', 'fixtures', 'rop4-parity-ui', 'loaded-resources.json');

const sha256 = (u8) => createHash('sha256').update(u8).digest('hex');
const b64Of = (u8) => Buffer.from(u8).toString('base64');

function main() {
  if (!existsSync(ANALYSIS_MANIFEST) || !existsSync(R4REC)) {
    console.error('rop4-stage-ui: source corpus missing (.analysis/rop4)');
    process.exit(2);
  }
  const analysis = JSON.parse(readFileSync(ANALYSIS_MANIFEST, 'utf8'));
  const byName = new Map(analysis.records.filter((r) => r.name).map((r) => [r.name, r]));
  const files = new Map();
  for (const f of readdirSync(R4REC)) files.set(Number(f.slice(0, 4)), f);
  const read = (name) => {
    const rec = byName.get(name);
    if (!rec) throw new Error(`rop4-stage-ui: record ${name} not in the census`);
    const bytes = new Uint8Array(readFileSync(join(R4REC, files.get(rec.index))));
    if (bytes.length !== rec.size || sha256(bytes) !== rec.sha256) throw new Error(`rop4-stage-ui: ${name} sha drift`);
    return { rec, bytes };
  };
  mkdirSync(join(UI, 'images'), { recursive: true });

  // ---- UIData blob
  {
    const { rec, bytes } = read('df1882_0');
    const d = parseRoP4UiData(bytes);
    if (!d.exactEof || d.counts.pages !== 27 || d.counts.comps !== 685 || d.counts.frames !== 472) {
      throw new Error('rop4-stage-ui: df1882_0 does not parse to 27/685/472 exact-EOF');
    }
    writeFileSync(join(UI, 'uidata.json'), `${JSON.stringify({
      format: 'roomofprey4-uidata-v1', record: 'df1882_0',
      loader: 'UIData::load @0xcee3c (GameImpl::dynamic_ctor @0x98b50: UM_LoadRes(0x75a) @0x98c98, load @0x98cc4)',
      info: { index: rec.index, hash: rec.hash, size: rec.size, sha256: rec.sha256 }, counts: d.counts, payloadB64: b64Of(bytes),
    })}\n`, 'utf8');
  }

  // ---- sprite defs 1946..2200 (UI-auto wire defs + frame-shell defs)
  {
    const defs = {};
    let n = 0;
    for (let id = 1946; id <= 2200; id += 1) {
      const name = `df${id}_0`;
      if (!byName.has(name)) continue;
      const { bytes } = read(name);
      let def = null;
      try { def = parseRoP4SpriteDef(bytes); } catch { def = null; }
      if (!def || def.exactEof !== true) continue; // image containers / data records are not defs
      defs[id] = b64Of(bytes);
      n += 1;
    }
    writeFileSync(join(UI, 'sprites.json'), `${JSON.stringify({
      format: 'roomofprey4-ui-sprites-v1',
      framing: 'raw sprite-definition bytes, exact-EOF via src/render/rop4/spritedef.js parseRoP4SpriteDef (SP_LoadSprite @0xcaad0)',
      count: n, defs,
    })}\n`, 'utf8');
    console.log(`rop4-stage-ui: ui/sprites.json (${n} defs)`);
  }

  // ---- image containers
  {
    if (!existsSync(LOADED)) throw new Error(`rop4-stage-ui: ${LOADED} missing - run tools/rop-audit/rop4-ui-assets-cpu.py`);
    const names = JSON.parse(readFileSync(LOADED, 'utf8')).names;
    let staged = 0;
    for (const name of names) {
      if (existsSync(join(DEST, 'images', `${name}.json`))) continue; // served by the main stage
      const { rec, bytes } = read(name);
      let framed = null;
      try { framed = decodeContainer(bytes, { name, decodeChildren: false }); } catch { framed = null; }
      let kind; let kids;
      if (framed) {
        kind = 'container';
        kids = framed.children.map((c) => decodeChild(c.bytes, { name: `${name} child[${c.index}]` }));
      } else {
        let single = null;
        try { single = decodeChild(bytes, { name: `${name}:raw` }); } catch { single = null; }
        if (!single || !single.kind.startsWith('gbm')) continue; // sprite-def / data record, not an image
        kind = 'raw-single';
        kids = [single];
      }
      const doc = {
        format: 'roomofprey4-image-asset-v1', asset: name,
        record: { index: rec.index, hash: rec.hash, size: rec.size, sha256: rec.sha256 },
        kind, childCount: kids.length,
        framing: 'decodeContainer/decodeChild exact-EOF via src/render/rop4/image-codec.js (LoadSDKImage @0x6f34c; gbm2native @0x719a8)',
        transparency: `key is palette INDEX ${TRANSPARENT_KEY_565.toString(16)} (first 0xF81F entry per gbm2native @0x71ab8); black 0x0000 is opaque`,
        children: kids.map((k, i) => ({
          index: i, w: k.w, h: k.h, bpp: k.bpp, flag: k.flag, paletteCount: k.paletteCount, palette: [...k.palette],
          transparentIndex: k.transparentIndex, stride: k.stride, headerBytes: k.headerBytes, byteLength: k.byteLength,
          pixelsB64: b64Of(k.pixelBytes),
        })),
        referencedByScenes: [], referencedByBanks: [],
      };
      writeFileSync(join(UI, 'images', `${name}.json`), `${JSON.stringify(doc)}\n`, 'utf8');
      staged += 1;
    }
    console.log(`rop4-stage-ui: ui/images (${staged} new containers; ${names.length} loaded by the frames)`);
  }
}

main();
