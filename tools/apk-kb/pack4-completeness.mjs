#!/usr/bin/env node
/** Pack 4 (검은방 4) standalone asset COMPLETENESS verifier.
 *
 * Closes the E18 Pack 4 completeness gap by bringing Pack 4 to full parity with
 * Packs 1–3, Pack 5, and Pack 6:
 *   1. tree              public/assets4/ exact file set, sizes, SHA-256, no symlinks/twins
 *   2. vfs-reconstruct   reconstruct 29,605,200 B VFS from 2,206 records & check SHA-256 + manifest census
 *   3. images            fresh GBM decode on every staged image doc + 0 unserved decodable image records
 *   4. sprites           byte-exact payload + exact-EOF parseRoP4SpriteDef across defs/, rest/defs/, ui/sprites.json
 *   5. tables-and-text   rest/data, MX font inputs (1683..1685), ui/uidata, minimap CSVs, t_ko + ui/strings
 *   6. audio             87 OggS tracks (df1596_0..df1682_0) <-> audio.json bijection
 *   7. structured-lanes  scenario.json (172 scenes + 139 systemBanks), maps.json, textbanks.json, content.json
 *   8. coverage          100% of 2,201 native resource IDs (0..2200) served with 0 gaps / 0 out-of-range
 *   9. code              src/ Pack 4 literal paths & template families resolve on disk under public/assets4/
 *  10. pins-and-delivery docs/EXTRACTED_ASSETS.md + tests/rop6-build.test.js + .gitattributes + build.mjs + sw.js
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { REPO_ROOT } from './packs.mjs';
import { decodeRecord, decodeChild } from '../../src/packs/rop4/presentation/render/image-codec.js';
import { parseRoP4SpriteDef } from '../../src/packs/rop4/presentation/render/sprite-def.js';
import { decodeTextBank } from '../../src/packs/rop4/presentation/render/font.js';

export const PACK4_PINS = Object.freeze({
  wholeTreeFiles: 2056,
  wholeTreeBytes: 45690331,
  vfsRecords: 2206,
  resourceIds: 2201,
  audioLo: 1596,
  audioHi: 1682,
  audioCount: 87,
  scenes: 172,
  systemBanks: 139,
  catalogs: 13,
});

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const b64 = (u8) => Buffer.from(u8).toString('base64');
const unb64 = (s) => new Uint8Array(Buffer.from(s, 'base64'));
const sameBytes = (a, b) => a.length === b.length && Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
const dfId = (file) => {
  const m = /^df(\d+)_0\.json$/.exec(file);
  return m ? Number(m[1]) : null;
};

function walkTree(rootDir, base = '') {
  const files = new Map();
  const odd = [];
  for (const e of fs.readdirSync(rootDir, { withFileTypes: true })) {
    const full = path.join(rootDir, e.name);
    const rel = base ? `${base}/${e.name}` : e.name;
    const st = fs.lstatSync(full);
    if (st.isSymbolicLink()) odd.push({ rel, why: 'symlink' });
    else if (st.isDirectory()) {
      const sub = walkTree(full, rel);
      for (const [k, v] of sub.files) files.set(k, v);
      odd.push(...sub.odd);
    } else if (st.isFile()) {
      files.set(rel, { full, bytes: st.size });
    } else {
      odd.push({ rel, why: 'non-regular' });
    }
  }
  return { files, odd };
}

/** Wide container decoder for df483_0 (182-icon sheet, Item::CreateImage @0xa44d0). */
function decodeWideContainer(bytes, name) {
  const u32 = (o) => (bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16) | (bytes[o + 3] << 24)) >>> 0;
  const count = u32(0);
  let cursor = 4;
  const children = [];
  for (let i = 0; i < count; i += 1) {
    const length = u32(cursor);
    children.push(decodeChild(bytes.slice(cursor + 4, cursor + 4 + length), { name: `${name} child[${i}]` }));
    cursor += 4 + length;
  }
  if (cursor !== bytes.length) throw new Error(`${name}: cursor ${cursor} != length ${bytes.length}`);
  return children;
}

/** Comment-stripped JS string & template literal extractor for assets4 path auditing. */
function extractAssets4Refs(source) {
  const stripped = source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\])\/\/[^\n]*/g, '$1');
  const literals = new Set();
  const templates = new Set();
  const litRe = /(['"])(\/?assets4\/[A-Za-z0-9_./-]+\.(?:json|ogg))\1/g;
  let m;
  while ((m = litRe.exec(stripped)) !== null) {
    literals.add(m[2].replace(/^\/?assets4\//, ''));
  }
  const tplRe = /`(\/?assets4\/[^`]+)`/g;
  while ((m = tplRe.exec(stripped)) !== null) {
    const raw = m[1].replace(/^\/?assets4\//, '');
    if (raw.includes('${')) templates.add(raw);
    else if (/\.(?:json|ogg)$/.test(raw)) literals.add(raw);
  }
  return { literals: [...literals], templates: [...templates] };
}

function collectPack4SourceFiles(root) {
  const out = [];
  const dirs = [
    path.join(root, 'src', 'packs', 'rop4'),
  ];
  const rec = (d) => {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) rec(full);
      else if (e.isFile() && e.name.endsWith('.js')) out.push(full);
    }
  };
  for (const d of dirs) rec(d);
  for (const rel of ['src/game/registry.js']) {
    const full = path.join(root, rel);
    if (fs.existsSync(full)) out.push(full);
  }
  return out;
}

export async function runPack4Completeness({
  root = REPO_ROOT,
  hash = true,
  build = false,
} = {}) {
  const t0 = Date.now();
  const A4 = path.join(root, 'public', 'assets4');
  const REF = path.join(root, 'reference', 'assets', 'rop4');
  const checks = [];
  const failures = [];

  const runCheck = async (id, title, fn) => {
    const c0 = Date.now();
    const errs = [];
    const notes = [];
    const t = {
      fail: (msg) => errs.push(msg),
      note: (msg) => notes.push(msg),
      expect: (cond, msg) => { if (!cond) errs.push(msg); return Boolean(cond); },
      equal: (got, want, msg) => {
        if (!Object.is(got, want)) errs.push(`${msg}: got ${String(got)}, want ${String(want)}`);
      },
    };
    let evidence = null;
    try {
      evidence = (await fn(t)) ?? null;
    } catch (err) {
      errs.push(`threw: ${err.message}`);
    }
    const ok = errs.length === 0;
    for (const e of errs) failures.push(`${id}: ${e}`);
    checks.push({ id, title, ok, ms: Date.now() - c0, evidence, failures: errs, notes });
    return ok;
  };

  const refManifest = readJson(path.join(REF, 'manifest.json'));
  const entries = refManifest.entries;
  const byName = new Map(entries.filter((e) => e.name).map((e) => [e.name, e]));
  const rawCache = new Map();
  const raw = (id) => {
    const name = `df${id}_0`;
    if (rawCache.has(name)) return rawCache.get(name);
    const entry = byName.get(name);
    if (!entry) throw new Error(`${name} missing from VFS manifest`);
    const bytes = new Uint8Array(fs.readFileSync(path.join(root, entry.path)));
    if (bytes.length !== entry.bytes) throw new Error(`${name} size ${bytes.length} != ${entry.bytes}`);
    if (hash && sha256(bytes) !== entry.sha256) throw new Error(`${name} sha256 mismatch`);
    rawCache.set(name, bytes);
    return bytes;
  };

  let diskTree = null;
  let diskBytes = 0;

  // 1. tree
  await runCheck('pack4.tree', 'public/assets4 tree matches reference runtime.files (files, sizes, sha256)', (t) => {
    t.equal(refManifest.runtime.root, 'public/assets4', 'runtime.root');
    diskTree = walkTree(A4);
    t.equal(diskTree.odd.length, 0, 'no symlinks or non-regular files');
    const pinned = refManifest.runtime.files;
    const pinnedKeys = Object.keys(pinned).sort();
    const diskKeys = [...diskTree.files.keys()].sort();
    t.equal(diskKeys.length, PACK4_PINS.wholeTreeFiles, 'whole-tree file count');
    const pinnedSet = new Set(pinnedKeys);
    const diskSet = new Set(diskKeys);
    const missing = pinnedKeys.filter((k) => !diskSet.has(k));
    const extra = diskKeys.filter((k) => !pinnedSet.has(k));
    if (missing.length) t.fail(`missing ${missing.length} file(s), first: ${missing[0]}`);
    if (extra.length) t.fail(`extra ${extra.length} file(s), first: ${extra[0]}`);

    const fold = new Map();
    for (const k of diskKeys) {
      const fk = k.normalize('NFC').toLowerCase();
      if (fold.has(fk)) t.fail(`case-fold twin: ${fold.get(fk)} vs ${k}`);
      fold.set(fk, k);
    }

    let badSize = 0;
    let badSha = 0;
    diskBytes = 0;
    for (const [rel, info] of diskTree.files) {
      diskBytes += info.bytes;
      const pin = pinned[rel];
      if (!pin) continue;
      if (info.bytes !== pin.bytes) {
        if (badSize === 0) t.fail(`${rel}: size ${info.bytes} != ${pin.bytes}`);
        badSize += 1;
      } else if (hash) {
        const digest = sha256(fs.readFileSync(info.full));
        if (digest !== pin.sha256) {
          if (badSha === 0) t.fail(`${rel}: sha256 mismatch`);
          badSha += 1;
        }
      }
    }
    t.equal(diskBytes, PACK4_PINS.wholeTreeBytes, 'whole-tree total bytes');
    return { files: diskKeys.length, bytes: diskBytes, hashed: hash };
  });

  // 2. vfs-reconstruct
  await runCheck('pack4.vfs-reconstruct', 'all 2,206 VFS records reconstruct container byte-exact & match staged manifest', (t) => {
    t.equal(entries.length, PACK4_PINS.vfsRecords, 'VFS record count');
    for (let id = 0; id < PACK4_PINS.resourceIds; id += 1) {
      if (!byName.has(`df${id}_0`)) {
        t.fail(`df${id}_0 missing from VFS`);
        break;
      }
    }
    const others = entries.filter((e) => !/^df\d+_0$/.test(e.name || '')).map((e) => e.name ?? '(name table)').sort();
    t.equal(JSON.stringify(others), JSON.stringify(['(name table)', 'charmap', 'index', 't_en', 't_ko']), '5 non-df engine records');

    const vfsHash = createHash('sha256');
    let vfsBytes = 0;
    const hdr = Buffer.allocUnsafe(8);
    for (let i = 0; i < entries.length; i += 1) {
      const e = entries[i];
      if (e.index !== i || e.headerOffset !== vfsBytes) {
        t.fail(`VFS offset/index mismatch at ${i}`);
        break;
      }
      hdr.writeUInt32LE(e.nameHash >>> 0, 0);
      hdr.writeUInt32LE(e.bytes >>> 0, 4);
      vfsHash.update(hdr);
      const data = fs.readFileSync(path.join(root, e.path));
      if (data.length !== e.bytes) {
        t.fail(`entry ${i} (${e.name}) size ${data.length} != ${e.bytes}`);
        break;
      }
      vfsHash.update(data);
      vfsBytes += 8 + e.bytes;
    }
    t.equal(vfsBytes, refManifest.source.container.bytes, 'reconstructed VFS bytes');
    t.equal(vfsHash.digest('hex'), refManifest.source.container.sha256, 'reconstructed VFS sha256');

    const staged = readJson(path.join(A4, 'manifest.json'));
    t.equal(staged.records.length, PACK4_PINS.vfsRecords, 'public/assets4/manifest.json records');
    for (let i = 0; i < entries.length; i += 1) {
      const r = staged.records[i];
      const e = entries[i];
      if (r.index !== i || r.size !== e.bytes || r.sha256 !== e.sha256 || r.hash !== e.nameHash.toString(16).padStart(8, '0')) {
        t.fail(`staged manifest record ${i} drift`);
        break;
      }
    }
    return { records: entries.length, vfsBytes };
  });

  // 3. images
  await runCheck('pack4.images', 'every staged image doc equals fresh GBM decode & zero decodable image records are unserved', (t) => {
    const lanes = [
      ['images', 'images'],
      ['rest/images', path.join('rest', 'images')],
      ['ui/images', path.join('ui', 'images')],
    ];
    const covered = new Set();
    let docs = 0;
    for (const [label, rel] of lanes) {
      for (const f of fs.readdirSync(path.join(A4, rel))) {
        let id = dfId(f);
        if (id === null && label === 'images' && f === 'item-icons.json') id = 483;
        if (id === null) continue;
        const doc = readJson(path.join(A4, rel, f));
        const name = `df${id}_0`;
        const entry = byName.get(name);
        if (doc.asset !== name || doc.record.size !== entry.bytes || doc.record.sha256 !== entry.sha256) {
          t.fail(`${label}/${f}: record metadata mismatch`);
          continue;
        }
        const bytes = raw(id);
        let kids;
        if (id === 483) kids = decodeWideContainer(bytes, name);
        else {
          const fresh = decodeRecord(bytes, { name });
          kids = fresh.kind === 'raw-single' ? [fresh.child] : fresh.children.map((c) => c.child);
        }
        if (doc.childCount !== kids.length || doc.children.length !== kids.length) {
          t.fail(`${label}/${f}: child count ${doc.childCount} != ${kids.length}`);
          continue;
        }
        for (let i = 0; i < kids.length; i += 1) {
          const s = doc.children[i];
          const k = kids[i];
          if (s.w !== k.w || s.h !== k.h || s.bpp !== k.bpp || s.pixelsB64 !== b64(k.pixelBytes)) {
            t.fail(`${label}/${f} child[${i}]: decoded mismatch`);
            break;
          }
        }
        covered.add(id);
        docs += 1;
      }
    }
    const restManifest = readJson(path.join(A4, 'rest', 'manifest.json'));
    t.equal(restManifest.counts.images, fs.readdirSync(path.join(A4, 'rest', 'images')).length, 'rest/images count');
    const missing = [];
    for (let id = 0; id < PACK4_PINS.resourceIds; id += 1) {
      if (covered.has(id) || (id >= PACK4_PINS.audioLo && id <= PACK4_PINS.audioHi)) continue;
      let isImg = true;
      try { decodeRecord(raw(id), { name: `df${id}_0` }); } catch { isImg = false; }
      if (isImg) missing.push(id);
    }
    t.equal(missing.length, 0, `unserved decodable images (${missing.slice(0, 5).join(',')})`);
    return { docs, distinctRecords: covered.size };
  });

  // 4. sprites
  await runCheck('pack4.sprites', 'every sprite definition (defs/, rest/defs/, ui/sprites.json) is byte-exact & exact-EOF', (t) => {
    const seen = new Set();
    const check = (id, payload, where) => {
      if (!sameBytes(payload, raw(id))) { t.fail(`${where}: payload != df${id}_0`); return; }
      const def = parseRoP4SpriteDef(payload);
      if (def.exactEof !== true) t.fail(`${where}: not exact-EOF`);
      seen.add(id);
    };
    for (const [dir, label] of [['defs', 'defs'], [path.join('rest', 'defs'), 'rest/defs']]) {
      for (const f of fs.readdirSync(path.join(A4, dir))) {
        const id = dfId(f);
        if (id === null) continue;
        const doc = readJson(path.join(A4, dir, f));
        if (doc.asset !== `df${id}_0` || doc.record.sha256 !== byName.get(`df${id}_0`).sha256) {
          t.fail(`${label}/${f}: pin mismatch`);
          continue;
        }
        check(id, unb64(doc.payloadB64), `${label}/${f}`);
      }
    }
    const ui = readJson(path.join(A4, 'ui', 'sprites.json'));
    t.equal(Object.keys(ui.defs).length, ui.count, 'ui/sprites.json count');
    for (const [id, payload] of Object.entries(ui.defs)) check(Number(id), unb64(payload), `ui/sprites.json[${id}]`);
    const defsManifest = readJson(path.join(A4, 'defs', 'manifest.json'));
    for (const rec of [...defsManifest.records, ...defsManifest.extra.records, ...defsManifest.timerSprite.records, ...defsManifest.cursorSprite.records]) {
      const id = Number(/df(\d+)_0/.exec(rec.name || rec.asset)[1]);
      if (!fs.existsSync(path.join(A4, 'defs', `df${id}_0.json`))) t.fail(`defs/df${id}_0.json missing`);
    }
    return { distinctSprites: seen.size };
  });

  // 5. tables-and-text
  await runCheck('pack4.tables-and-text', 'raw tables, MX font inputs, UI data, t_ko & ui/strings are byte-exact', (t) => {
    let rawDocs = 0;
    for (const f of fs.readdirSync(path.join(A4, 'rest', 'data'))) {
      const id = dfId(f);
      if (id === null) continue;
      const doc = readJson(path.join(A4, 'rest', 'data', f));
      if (doc.asset !== `df${id}_0` || !sameBytes(unb64(doc.payloadB64), raw(id))) t.fail(`rest/data/${f} mismatch`);
      rawDocs += 1;
    }
    t.equal(rawDocs, readJson(path.join(A4, 'rest', 'manifest.json')).counts.data, 'rest/data census');
    for (const id of [1683, 1684, 1685]) {
      t.expect(fs.existsSync(path.join(A4, 'rest', 'data', `df${id}_0.json`)), `MX font df${id}_0 present`);
    }
    const uidata = readJson(path.join(A4, 'ui', 'uidata.json'));
    t.equal(uidata.record, 'df1882_0', 'ui/uidata record');
    t.expect(sameBytes(unb64(uidata.payloadB64), raw(1882)), 'ui/uidata payload == df1882_0');
    for (const id of [1591, 1592]) {
      const doc = readJson(path.join(A4, 'data', `df${id}_0.json`));
      t.expect(sameBytes(unb64(doc.payloadB64), raw(id)), `data/df${id}_0.json == VFS`);
    }
    const tKo = byName.get('t_ko');
    const koRaw = new Uint8Array(fs.readFileSync(path.join(root, tKo.path)));
    const koDoc = readJson(path.join(A4, 'data', 't_ko.json'));
    const koFresh = decodeTextBank(koRaw, { name: 't_ko', encoding: 'utf16be' });
    t.equal(koDoc.record.sha256, tKo.sha256, 't_ko sha256');
    t.equal(koDoc.stringCount, koFresh.stringCount, 't_ko stringCount');
    const uiStrings = readJson(path.join(A4, 'ui', 'strings.json')).strings;
    t.equal(uiStrings.length, koFresh.stringCount, 'ui/strings length == t_ko');
    for (let i = 0; i < uiStrings.length; i += 1) {
      const [flag, chars, hexStr] = uiStrings[i];
      const text = Buffer.from(hexStr, 'hex').toString('utf16le');
      if (flag !== 0 || chars !== text.length || text !== koFresh.strings[i]) {
        t.fail(`ui/strings[${i}] mismatch against t_ko`);
        break;
      }
    }
    return { rawDocs, tKoStrings: koFresh.stringCount };
  });

  // 6. audio
  await runCheck('pack4.audio', 'audio ids 1596..1682 are 87 byte-exact OggS tracks matching audio.json', (t) => {
    const audio = readJson(path.join(A4, 'audio.json'));
    t.equal(audio.tracks.length, PACK4_PINS.audioCount, 'audio.json track count');
    const files = new Set(fs.readdirSync(path.join(A4, 'audio')));
    t.equal(files.size, PACK4_PINS.audioCount, 'audio/ file count');
    for (let id = PACK4_PINS.audioLo; id <= PACK4_PINS.audioHi; id += 1) {
      const entry = byName.get(`df${id}_0`);
      if (!entry || !/^public\/assets4\/audio\/[0-9a-f]{8}\.ogg$/.test(entry.path)) {
        t.fail(`df${id}_0 invalid audio pointer`);
        continue;
      }
      const bytes = fs.readFileSync(path.join(root, entry.path));
      if (bytes.subarray(0, 4).toString('latin1') !== 'OggS') t.fail(`df${id}_0 missing OggS header`);
      if (hash && sha256(bytes) !== entry.sha256) t.fail(`df${id}_0 sha256 mismatch`);
      if (!files.has(path.basename(entry.path))) t.fail(`${entry.path} missing in audio/`);
      const track = audio.tracks.find((tr) => tr.assetId === id);
      if (!track || track.byteLength !== bytes.length) t.fail(`df${id}_0 audio.json track mismatch`);
    }
    return { tracks: PACK4_PINS.audioCount };
  });

  // 7. structured-lanes
  await runCheck('pack4.structured-lanes', 'scenario, maps, textbanks & content lanes cover 0..482 and 1582..1594', (t) => {
    const scenario = readJson(path.join(A4, 'scenario.json'));
    t.equal(scenario.scenes.length, PACK4_PINS.scenes, 'scenario scenes');
    t.equal(scenario.systemBanks.length, PACK4_PINS.systemBanks, 'scenario systemBanks');
    for (let i = 0; i < scenario.scenes.length; i += 1) {
      const s = scenario.scenes[i];
      if (s.assetId !== 172 + i || s.byteLength !== byName.get(`df${s.assetId}_0`).bytes || s.consumedBytes !== s.byteLength) {
        t.fail(`scene ${i} (df${s.assetId}_0) mismatch`);
        break;
      }
    }
    for (let i = 0; i < scenario.systemBanks.length; i += 1) {
      const b = scenario.systemBanks[i];
      if (b.assetId !== 344 + i || b.byteLength !== byName.get(`df${b.assetId}_0`).bytes || b.consumedBytes !== b.byteLength) {
        t.fail(`systemBank ${i} (df${b.assetId}_0) mismatch`);
        break;
      }
    }
    const maps = readJson(path.join(A4, 'maps.json'));
    t.equal(maps.maps.length, PACK4_PINS.scenes, 'maps count');
    for (let i = 0; i < maps.maps.length; i += 1) {
      const m = maps.maps[i];
      const e = byName.get(`df${i}_0`);
      if (m.assetId !== i || m.size !== e.bytes || m.sha256 !== e.sha256) { t.fail(`map ${i} mismatch`); break; }
    }
    const textbanks = readJson(path.join(A4, 'textbanks.json'));
    t.equal(textbanks.banks.length, PACK4_PINS.systemBanks, 'textbanks count');
    for (let i = 0; i < textbanks.banks.length; i += 1) {
      const b = textbanks.banks[i];
      const e = byName.get(`df${b.assetId}_0`);
      if (b.assetId !== 344 + i || textbanks.source.recordSha256[`df${b.assetId}_0`] !== e.sha256 || b.byteLength !== e.bytes) {
        t.fail(`textbank ${i} mismatch`);
        break;
      }
    }
    const content = readJson(path.join(A4, 'content.json'));
    t.equal(content.catalogScheme.length, PACK4_PINS.catalogs, 'catalog count');
    for (const c of content.catalogScheme) {
      const e = byName.get(`df${c.assetId}_0`);
      if (content.source.recordSha256[`csv${c.csv} df${c.assetId}_0`] !== e.sha256) {
        t.fail(`catalog csv${c.csv} sha256 mismatch`);
        break;
      }
    }
    return { scenes: scenario.scenes.length, systemBanks: scenario.systemBanks.length, maps: maps.maps.length, catalogs: content.catalogScheme.length };
  });

  // 8. coverage
  await runCheck('pack4.coverage', '100% of 2,201 native resource ids (0..2200) are served by at least one lane', (t) => {
    const served = new Set();
    for (const dir of ['images', 'rest/images', 'ui/images', 'defs', 'rest/defs', 'rest/data', 'data']) {
      for (const f of fs.readdirSync(path.join(A4, ...dir.split('/')))) {
        const id = dfId(f);
        if (id !== null) served.add(id);
      }
    }
    served.add(483);
    for (const id of Object.keys(readJson(path.join(A4, 'ui', 'sprites.json')).defs)) served.add(Number(id));
    served.add(1882);
    for (let id = 0; id <= 482; id += 1) served.add(id);
    for (let id = 1582; id <= 1594; id += 1) served.add(id);
    for (let id = PACK4_PINS.audioLo; id <= PACK4_PINS.audioHi; id += 1) served.add(id);

    const unserved = [];
    for (let id = 0; id < PACK4_PINS.resourceIds; id += 1) if (!served.has(id)) unserved.push(id);
    t.equal(unserved.length, 0, `unserved resource ids (${unserved.slice(0, 5).join(',')})`);
    for (const id of served) {
      if (id < 0 || id >= PACK4_PINS.resourceIds) { t.fail(`out-of-range served id ${id}`); break; }
    }
    t.equal(served.size, PACK4_PINS.resourceIds, 'total served native resource ids');
    return { served: served.size, total: PACK4_PINS.resourceIds };
  });

  // 9. code (src/ literal & template resolution — closes E18 gap)
  await runCheck('pack4.code', 'every src/ literal path and template family under assets4/ resolves on disk', async (t) => {
    const srcFiles = collectPack4SourceFiles(root);
    const literals = new Map();
    const templates = new Set();
    for (const file of srcFiles) {
      const relSrc = path.relative(root, file).split(path.sep).join('/');
      const { literals: lits, templates: tpls } = extractAssets4Refs(fs.readFileSync(file, 'utf8'));
      for (const l of lits) {
        if (!literals.has(l)) literals.set(l, []);
        literals.get(l).push(relSrc);
      }
      for (const tp of tpls) templates.add(tp);
    }
    const diskSet = diskTree ? diskTree.files : walkTree(A4).files;
    const missingLits = [];
    for (const [rel, owners] of literals) {
      if (!diskSet.has(rel)) missingLits.push(`${rel} (from ${owners[0]})`);
    }
    for (const ml of missingLits) t.fail(`unresolved src literal assets4/${ml}`);

    // Validate every template family matches >= 1 file on disk
    const unmatchedTemplates = [];
    for (const tpl of templates) {
      const pat = new RegExp(`^${tpl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\$\\\{[^}]+\\\}/g, '[^/]+')}$`);
      let hits = 0;
      for (const k of diskSet.keys()) {
        if (pat.test(k)) { hits += 1; break; }
      }
      if (hits === 0) unmatchedTemplates.push(tpl);
    }
    for (const ut of unmatchedTemplates) t.fail(`template family matches 0 files: assets4/${ut}`);

    // Verify ROP4_PACK.bootFiles exist
    const { ROP4_PACK } = await import(pathToFileURL(path.join(root, 'src', 'game', 'registry.js')).href);
    for (const bf of ROP4_PACK.bootFiles) {
      if (!diskSet.has(bf)) t.fail(`ROP4_PACK.bootFiles missing on disk: ${bf}`);
    }
    return { sourceFiles: srcFiles.length, literals: literals.size, templates: templates.size };
  });

  // 10. pins-and-delivery (docs/EXTRACTED_ASSETS.md, rop6-build.test.js, .gitattributes, build.mjs, sw.js)
  await runCheck('pack4.pins-and-delivery', 'docs/EXTRACTED_ASSETS.md, tests/rop6-build.test.js, .gitattributes, build.mjs & sw.js align with assets4', async (t) => {
    const doc = fs.readFileSync(path.join(root, 'docs', 'EXTRACTED_ASSETS.md'), 'utf8');
    const row = `| 4 | \`public/assets4/\` | ${PACK4_PINS.wholeTreeFiles.toLocaleString('en-US')} | ${PACK4_PINS.wholeTreeBytes.toLocaleString('en-US')} |`;
    t.expect(doc.includes(row), `docs/EXTRACTED_ASSETS.md missing Pack 4 row: ${row}`);

    const buildTest = fs.readFileSync(path.join(root, 'tests', 'unit', 'rop6', 'rop6-build.test.js'), 'utf8');
    const pinRe = new RegExp(`'assets4': \\{ n: ${PACK4_PINS.wholeTreeFiles}, bytes: ${PACK4_PINS.wholeTreeBytes} \\}`);
    t.expect(pinRe.test(buildTest), 'tests/rop6-build.test.js missing matching assets4 EXPECT pin');

    const attrs = fs.readFileSync(path.join(root, '.gitattributes'), 'utf8');
    t.expect(/^public\/assets4\/\*\* -text$/m.test(attrs), '.gitattributes missing public/assets4/** -text');

    const buildSrc = fs.readFileSync(path.join(root, 'scripts', 'build.mjs'), 'utf8');
    t.expect(!/exclude.*assets4|assets4.*drop/i.test(buildSrc), 'scripts/build.mjs does not exclude assets4');

    const swSrc = fs.readFileSync(path.join(root, 'public', 'sw.js'), 'utf8');
    t.expect(/self\.addEventListener\('fetch'/.test(swSrc) && /cacheFirst\(req\)/.test(swSrc), 'public/sw.js caches same-origin GETs');
    t.expect(!/assets4/.test(swSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')), 'public/sw.js has no per-pack assets4 filter');

    let shipped = null;
    if (build) {
      const { runBuild } = await import(pathToFileURL(path.join(root, 'scripts', 'build.mjs')).href);
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rop4-complete-build-'));
      try {
        const rep = await runBuild({ rootDir: root, distDir: path.join(tmp, 'dist'), quiet: true });
        shipped = rep.byPack?.assets4 ?? null;
        t.equal(shipped?.n, PACK4_PINS.wholeTreeFiles, 'dist/assets4 file count');
        t.equal(shipped?.bytes, PACK4_PINS.wholeTreeBytes, 'dist/assets4 bytes');
      } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    }
    return { docsPinned: true, testPinned: true, buildVerified: Boolean(build), shipped };
  });

  const ok = failures.length === 0;
  return {
    tool: 'pack4-completeness',
    pack: 4,
    ok,
    ms: Date.now() - t0,
    checks,
    failures,
  };
}

const isEntry = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntry) {
  const args = process.argv.slice(2);
  const rep = await runPack4Completeness({
    hash: !args.includes('--no-hash'),
    build: args.includes('--build'),
  });
  for (const c of rep.checks) {
    console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.id}  (${c.ms} ms)  ${c.title}`);
    for (const f of c.failures) console.log(`      FAIL: ${f}`);
  }
  console.log(`pack 4 asset completeness: ${rep.ok ? 'OK' : 'FAILED'} (${rep.checks.filter((c) => c.ok).length}/${rep.checks.length} checks, ${rep.ms} ms)`);
  process.exit(rep.ok ? 0 : 1);
}
