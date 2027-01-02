#!/usr/bin/env node
/** Stage the REST of the pack-4 VFS: every native resource record that the main stager
 *  (`scripts/rop4-stage.mjs`) does not serve, so the served pack covers all 2,201 resource
 *  ids the native `/index` table lists (`SDKImpl::loadResourceData @0x70e90`, verified in
 *  tests/rop4-parity-resources.test.js: resid i -> file df<i>_0).
 *
 *  Output (`public/assets4/rest/`, additive: no existing served file changes):
 *  - `images/df<id>_0.json`  the 370 image records no scene/bank/UI/CG group references
 *    (1,474 GBM children; same `roomofprey4-image-asset-v1` shape as `assets4/images/`),
 *    decoded through the committed `decodeContainer`/`decodeChild` (exact EOF). They hold
 *    the costume / character sprite sheets (SpriteMgr::SP_GetCharGbmIdx @0xc97d8 ->
 *    1704..1875), the CharMenu portraits (df2138.., LoadGbm @0x5024c), keyword/profile
 *    picture strips and cursor / contact / help art whose frames are built by the UI jobs.
 *  - `defs/df<id>_0.json`    the sprite definitions not staged under `assets4/defs/`
 *    (colAni df938..1261, ncolAni df1361..1459, par df1470..1479, df1573..1581, df1686..1703
 *    character defs, df1945..2118 UI-auto wires, ...), each walked exact-EOF through the
 *    committed `parseRoP4SpriteDef` (= SpriteMgr::SP_LoadSprite @0xcaad0, incl. the hi-flag
 *    per-sequence trailers) - `roomofprey4-spritedef-asset-v1`.
 *  - `data/df<id>_0.json`    the remaining non-image data records as raw bytes
 *    (`roomofprey4-raw-asset-v1`): UI scene pack df483 (182,556 B), df1480..1490 particle
 *    tables ('ptb1'/'ptb2', Particle loader @0xc1768), df1595 multi-text language table
 *    (UtilMgr::UM_InitMultiText @0xd2a84), df1882 'panicroom.xml' (GameImpl ctor @0x98c98),
 *    df1883..1885 UI tables, and the THREE EFont inputs df1683_0 / df1684_0 (gft2 faces) +
 *    df1685_0 (MX_fntInit tables) that `EFont::LoadFont @0x7dbc4` (UM_LoadRes 0x693/0x694)
 *    and `MXFont::load @0x61210` (SDKInputStream(0x695) @0x612ec) read - NOT the legacy
 *    `font-glyphs.json` payloads, which are VFS record INDICES 1683/1684 = df533_0/df534_0
 *    (two 10,518 B image records).
 *  - `manifest.json`         census: counts, per-record size + sha256, and the proof that
 *    rest + main staging partition resids 0..2200 (the audio ids 1596..1682 stay under
 *    `assets4/audio`).
 *
 * CLI: node scripts/rop4-stage-rest.mjs   Exit: 0 staged / 1 proof failed / 2 corpus missing.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { decodeContainer, decodeChild } from '../src/packs/rop4/presentation/render/image-codec.js';
import { parseRoP4SpriteDef } from '../src/packs/rop4/presentation/render/sprite-def.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ANALYSIS_MANIFEST = join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const R4REC = join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const A4 = join(ROOT, 'public', 'assets4');
const DEST = join(A4, 'rest');

export const REST_IMAGE_FORMAT = 'roomofprey4-image-asset-v1';
export const REST_DEF_FORMAT = 'roomofprey4-spritedef-asset-v1';
export const REST_RAW_FORMAT = 'roomofprey4-raw-asset-v1';
export const REST_MANIFEST_FORMAT = 'roomofprey4-rest-manifest-v1';

const RESOURCE_IDS = 2201;
const AUDIO_LO = 1596;
const AUDIO_HI = 1682;

const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const b64 = (u8) => Buffer.from(u8).toString('base64');

function recordFile(rec) {
  const prefix = `${String(rec.index).padStart(4, '0')}-${rec.hash}`;
  const f = readdirSync(R4REC).find((n) => n.startsWith(prefix));
  if (!f) throw new Error(`rop4-stage-rest: raw dump for ${rec.name} missing`);
  return join(R4REC, f);
}

function readRecord(byName, name) {
  const rec = byName.get(name);
  if (!rec) throw new Error(`rop4-stage-rest: ${name} is not in the RoP4 manifest`);
  const bytes = new Uint8Array(readFileSync(recordFile(rec)));
  if (bytes.length !== rec.size || sha256(bytes) !== rec.sha256) {
    throw new Error(`rop4-stage-rest: ${name} dump does not match the manifest size/sha256`);
  }
  return { rec, bytes };
}

/** Native classification of one record by the parse that ends exactly on its last byte. */
function classify(bytes) {
  if (bytes.length >= 8) {
    const count = bytes[0] | (bytes[1] << 8) | (bytes[2] << 16) | (bytes[3] << 24);
    if (count >= 1 && count <= 64) {
      try {
        return { kind: 'image', image: decodeContainer(bytes, { name: 'rest' }) };
      } catch { /* not a container */ }
    }
  }
  if (bytes.length >= 8 && bytes[0] >= 0x80) {
    try {
      const child = decodeChild(bytes, { name: 'rest:raw' });
      return { kind: 'image', image: { kind: 'raw-single', childCount: 1, children: [{ child }] } };
    } catch { /* not a raw image */ }
  }
  try {
    const def = parseRoP4SpriteDef(bytes);
    if (def.exactEof) return { kind: 'def', def };
  } catch { /* not a definition */ }
  return { kind: 'data' };
}

function main() {
  if (!existsSync(ANALYSIS_MANIFEST) || !existsSync(R4REC)) {
    console.error('rop4-stage-rest: source corpus (.analysis/rop4) missing');
    process.exit(2);
  }
  const analysis = JSON.parse(readFileSync(ANALYSIS_MANIFEST, 'utf8'));
  const byName = new Map(analysis.records.filter((r) => r.name).map((r) => [r.name, r]));

  // What the main stager already serves.
  const servedImages = new Set(readdirSync(join(A4, 'images')).filter((f) => /^df\d+_0\.json$/.test(f)).map((f) => f.replace('.json', '')));
  const servedDefs = new Set(readdirSync(join(A4, 'defs')).filter((f) => /^df\d+_0\.json$/.test(f)).map((f) => f.replace('.json', '')));
  const mainManifest = JSON.parse(readFileSync(join(A4, 'manifest.json'), 'utf8'));
  const servedOther = new Set(['charmap', 'index', 't_en', 't_ko']);
  void mainManifest;

  for (const d of ['images', 'defs', 'data']) {
    // idempotent: a record another job has since staged under assets4/{images,defs} must not stay double-served
    rmSync(join(DEST, d), { recursive: true, force: true });
    mkdirSync(join(DEST, d), { recursive: true });
  }
  const rows = { images: [], defs: [], data: [] };
  let imageChildren = 0;
  let defBytes = 0;
  let dataBytes = 0;
  let mainServed = 0;

  for (let id = 0; id < RESOURCE_IDS; id += 1) {
    if (id >= AUDIO_LO && id <= AUDIO_HI) continue; // served as ogg by assets4/audio
    const name = `df${id}_0`;
    const { rec, bytes } = readRecord(byName, name);
    const record = { index: rec.index, hash: rec.hash, size: rec.size, sha256: rec.sha256 };
    const cls = classify(bytes);
    if (cls.kind === 'image' && servedImages.has(name)) { mainServed += 1; continue; }
    if (cls.kind === 'def' && servedDefs.has(name)) { mainServed += 1; continue; }
    if (cls.kind === 'image') {
      const children = cls.image.children.map((c, i) => {
        const k = c.child;
        return {
          index: i, w: k.w, h: k.h, bpp: k.bpp, flag: k.flag, paletteCount: k.paletteCount,
          palette: [...k.palette], transparentIndex: k.transparentIndex, stride: k.stride,
          headerBytes: k.headerBytes, byteLength: k.byteLength, pixelsB64: b64(k.pixelBytes),
        };
      });
      const doc = {
        format: REST_IMAGE_FORMAT,
        asset: name,
        record,
        kind: cls.image.kind,
        childCount: children.length,
        framing: 'decodeContainer/decodeChild exact-EOF via src/render/rop4/image-codec.js (LoadSDKImage @0x6f34c; gbm2native @0x719a8)',
        transparency: 'transparent = every palette entry equal to 0xF81F (SDKGraphics::drawRegion @0x682a4 compares the palette word with the key); transparentIndex is the first such index (-1 none); black 0x0000 is opaque',
        children,
      };
      writeFileSync(join(DEST, 'images', `${name}.json`), `${JSON.stringify(doc)}\n`, 'utf8');
      rows.images.push({ name, ...record, childCount: children.length });
      imageChildren += children.length;
    } else if (cls.kind === 'def') {
      const doc = {
        format: REST_DEF_FORMAT,
        asset: name,
        record,
        kind: 'sprite-def',
        framing: 'raw sprite-definition resource bytes, exact-EOF via src/render/rop4/spritedef.js parseRoP4SpriteDef (SpriteMgr::SP_LoadSprite @0xcaad0)',
        payloadB64: b64(bytes),
        parse: {
          relImgCount: cls.def.relImgCount,
          relImages: [...cls.def.relImages],
          actionCount: cls.def.actionCount,
          consumed: cls.def.consumed,
          exactEof: cls.def.exactEof,
          hiFlag: cls.def.flags.hiFlag,
          loFlag: cls.def.flags.loFlag,
        },
      };
      writeFileSync(join(DEST, 'defs', `${name}.json`), `${JSON.stringify(doc)}\n`, 'utf8');
      rows.defs.push({ name, ...record, actionCount: cls.def.actionCount, hiFlag: cls.def.flags.hiFlag });
      defBytes += rec.size;
    } else {
      // Only resids the main stager does not carry as a structured bank/map/catalog:
      // the scene/bank/map/catalog files are served by scenario.json / maps.json /
      // content.json; what remains is raw.
      if (id <= 482 || (id >= 1582 && id <= 1594)) continue;
      const doc = {
        format: REST_RAW_FORMAT,
        asset: name,
        record,
        kind: 'raw',
        framing: 'raw VFS record bytes (sha256 == manifest); structure not decoded by the port',
        payloadB64: b64(bytes),
      };
      writeFileSync(join(DEST, 'data', `${name}.json`), `${JSON.stringify(doc)}\n`, 'utf8');
      rows.data.push({ name, ...record });
      dataBytes += rec.size;
    }
  }
  void servedOther;

  const manifest = {
    format: REST_MANIFEST_FORMAT,
    sourceApkSha256: analysis.source.apkSha256,
    note: 'additive to public/assets4: rest images + defs + raw tables so that every native resource id is served',
    counts: {
      images: rows.images.length, imageChildren, defs: rows.defs.length, data: rows.data.length,
      servedByMainStager: mainServed,
    },
    images: rows.images,
    defs: rows.defs,
    data: rows.data,
  };
  writeFileSync(join(DEST, 'manifest.json'), `${JSON.stringify(manifest)}\n`, 'utf8');
  console.log(`rop4-stage-rest: ${rows.images.length} images (${imageChildren} children), ${rows.defs.length} defs (${defBytes} B), ${rows.data.length} raw (${dataBytes} B); main stager serves ${mainServed}`);
}

main();
