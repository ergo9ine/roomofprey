#!/usr/bin/env node
/** Stage the served GAME-PACK 3 (검은방 3 / RoP3) directory.
 *
 * Mirror of scripts/stage-rop2-pack.mjs for pack 3: copies the processed
 * RoP3 corpus from `.analysis/rop3/assets/` into the servable pack base the
 * registry points at (`public/assets3/`, ROP3_PACK.dataBase), rewriting only
 * the manifest's media URLs from the extraction provenance prefix `/assets/`
 * to the pack-local `/assets3/` so games 1/2 trees and URLs stay untouched.
 *
 * Unlike RoP2 (whose JSON corpus was built by the .analysis/rop2/tools batch),
 * this script also REGENERATES the JSON layer by invoking
 * `scripts/build_rop3_assets.py` when the files are missing or `--build` is
 * passed — the Python side reuses RoP2's room grammar VERBATIM (byte-for-byte
 * proven on RoP3, 50/50 exact-EOF) and only the SCR 7-byte-header framing,
 * the d/DI_%02d catalogs, the HNF header-declared bank geometry and the
 * sprite-record classification are RoP3-specific (reported by the WAVE-1 job).
 *
 * Large binaries are excluded from git exactly like `public/assets/` and
 * `public/assets2/` (.gitignore: `public/assets3/`); this script is the
 * reproducible recovery step, never a runtime dependency.
 *
 * CLI: node scripts/stage-rop3-pack.mjs [--force] [--json-only] [--build]
 * Exit: 0 staged / 2 missing source corpus.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, '.analysis', 'rop3', 'assets');
const DEST = join(ROOT, 'public', 'assets3');
// read-only per-record byte dumps (one `<index>-<hash>.bin` per manifest
// record) written by scripts/extract_assets.py — the authoritative payload
// source for data records (td/, t/, s/) that the manifest carries by name only.
const RECORDS = join(ROOT, '.analysis', 'rop3', 'analysis', 'records');

/** WAVE-3 shell foundation: the `td/` touch-layout bank (four 'EAST' records,
 *  the ONLY unserved binary layer — they carry no image and no JSON payload),
 *  the shell `t/` text banks, and the shell `s/` sprite + `i/` image records
 *  every shell surface needs (spec-port/shell-surfaces.md step 18). Each is
 *  staged as its EXACT record payload bytes (validated against the manifest
 *  `size` + `sha256`, fail closed) so `src/resources/rop3/touch-layout.js` and
 *  `.../texts.js` decode real served bytes, never a rebuilt approximation. */
const SHELL_RECORDS = [
  // td/ — the EAST touch-layout bank
  'td/T_D_MM', 'td/T_D_IG', 'td/T_D_GM', 'td/T_D_MG',
  // t/ — shell text banks
  't/T_SYS', 't/T_MAINM', 't/T_GM', 't/T_S', 't/T_SKL', 't/T_HELP_Android',
  // GameFrame_loadRes @0x50e3c: Text_loadText(3, t/T_GAME) (QuickMenu notices)
  't/T_GAME',
  // s/ — shell sprite definitions
  's/SPR_GOV', 's/SPR_TITLE', 's/SPR_PRESS', 's/SPR_MMSPR', 's/SPR_GM_UP',
  // i/ — shell image records
  'i/IMG_EA', 'i/IMG_GRADE_12',
  // HelpMenu_loadRes @0x527b8: Text_loadText(2, t/T_HELP_Android), GM_LoadImage(i/IMG_GAMEINFO_HELP)
  'i/IMG_GAMEINFO_HELP',
];

function findRecordFile(index) {
  const prefix = `${String(index).padStart(4, '0')}-`;
  const file = readdirSync(RECORDS).find((f) => f.startsWith(prefix));
  return file ? join(RECORDS, file) : null;
}

/** Build the served `shell-records.json` from the raw record dumps, proving
 *  every payload against the manifest's declared size + sha256. Throws if any
 *  listed record is absent or its bytes disagree — a mis-staged bank must fail
 *  the stage, never silently degrade a shell surface to guessed rects. */
function stageShellRecords(manifestJson) {
  if (!existsSync(RECORDS)) throw new Error('stage-rop3-pack: record dump dir missing (run scripts/extract_assets.py)');
  const byName = new Map(manifestJson.records.filter((r) => r.name).map((r) => [r.name, r]));
  const records = {};
  let bytes = 0;
  for (const name of SHELL_RECORDS) {
    const rec = byName.get(name);
    if (!rec) throw new Error(`stage-rop3-pack: shell record ${name} is not in the manifest`);
    const file = findRecordFile(rec.index);
    if (!file) throw new Error(`stage-rop3-pack: raw ${String(rec.index).padStart(4, '0')}-*.bin for ${name} missing`);
    const payload = readFileSync(file);
    if (payload.length !== rec.size) {
      throw new Error(`stage-rop3-pack: ${name} raw ${payload.length} != manifest size ${rec.size}`);
    }
    const sha = createHash('sha256').update(payload).digest('hex');
    if (sha !== rec.sha256) throw new Error(`stage-rop3-pack: ${name} sha256 ${sha} != manifest ${rec.sha256}`);
    records[name] = { index: rec.index, kind: rec.kind, size: rec.size, sha256: sha, payloadHex: payload.toString('hex') };
    bytes += payload.length;
  }
  const json = {
    format: 'roomofprey3-shell-records-v1',
    sourceApkSha256: manifestJson.source?.apkSha256 ?? null,
    framing: 'raw per-record payload bytes (EAST td/ bank + u16/u16/u16-offset t/ banks + s/ sprite + i/ image), exact size + sha256 proven against the manifest',
    records,
  };
  writeFileSync(join(DEST, 'shell-records.json'), `${JSON.stringify(json)}\n`, 'utf8');
  console.log(`stage-rop3-pack: shell-records.json staged (${Object.keys(records).length} records, ${bytes} bytes proven)`);
  for (const name of SHELL_RECORDS) {
    console.log(`  ${name.padEnd(14)} idx=${String(records[name].index).padStart(4)} kind=${records[name].kind.padEnd(6)} size=${String(records[name].size).padStart(6)}B sha=${records[name].sha256.slice(0, 16)}`);
  }
}
// serve-ready content catalogs (174 items / 210 keywords / 30 endings / goals /
// missions / timeline — built by scripts/build_rop3_extras.py)
const CONTENT_SRC = join(ROOT, '.analysis', 'rop3', 'spec-content', 'content.json');
const JSON_FILES = [
  'manifest.json', 'maps.json', 'sprites.json', 'font.json',
  'catalogs.json', 'linked-text.json',
];

function runPythonBuilder() {
  const script = join(ROOT, 'scripts', 'build_rop3_assets.py');
  const res = spawnSync(process.execPath, [join(ROOT, 'scripts', 'run-python.mjs'), script], {
    cwd: ROOT, stdio: 'inherit',
  });
  if (res.status !== 0) throw new Error('stage-rop3-pack: RoP3 corpus JSON build failed');
}

function runFontGlyphs() {
  const script = join(ROOT, 'scripts', 'extract_rop3_font.mjs');
  const res = spawnSync(process.execPath, [script], { cwd: ROOT, stdio: 'inherit' });
  if (res.status !== 0) throw new Error('stage-rop3-pack: font glyph extraction failed');
}

function main() {
  const argv = process.argv.slice(2);
  const force = argv.includes('--force');
  const jsonOnly = argv.includes('--json-only');
  const build = argv.includes('--build');
  if (!existsSync(SRC)) {
    console.error(`stage-rop3-pack: source corpus missing at ${SRC}`);
    console.error('Run scripts/extract_assets.py on roomofprey3_64bit_v6.apk first (see .analysis/rop3/PORT_PLAN.md §1).');
    process.exit(2);
  }
  if (build || !existsSync(join(SRC, 'maps.json'))) runPythonBuilder();
  for (const name of JSON_FILES) {
    if (!existsSync(join(SRC, name))) throw new Error(`missing ${name} in RoP3 corpus (pass --build)`);
  }
  mkdirSync(DEST, { recursive: true });

  if (!jsonOnly) {
    if (existsSync(DEST) && force) {
      for (const dir of ['images', 'audio']) rmSync(join(DEST, dir), { recursive: true, force: true });
    }
    for (const dir of ['images', 'audio']) {
      const to = join(DEST, dir);
      if (existsSync(to) && readdirSync(to).length) continue;
      const from = join(SRC, dir);
      if (!existsSync(from)) throw new Error(`missing ${dir}/ in RoP3 corpus`);
      cpSync(from, to, { recursive: true });
    }
  }

  for (const name of JSON_FILES) {
    let text = readFileSync(join(SRC, name), 'utf8');
    if (name === 'manifest.json') {
      text = text.replaceAll('/assets/images/', '/assets3/images/').replaceAll('/assets/audio/', '/assets3/audio/');
    }
    writeFileSync(join(DEST, name), text, 'utf8');
  }

  // serve-ready content catalogs -> pack base
  if (existsSync(CONTENT_SRC)) {
    writeFileSync(join(DEST, 'content.json'), readFileSync(CONTENT_SRC, 'utf8'), 'utf8');
    console.log('stage-rop3-pack: content.json staged');
  } else {
    console.warn(`stage-rop3-pack: content.json source missing at ${CONTENT_SRC} (skipped)`);
  }
  // WAVE-3 shell foundation: the td/ EAST bank + t/ shell banks + shell i//s/
  // records as exact proven payload bytes (served fallback for touch-layout.js
  // and texts.js; the test suite reads the raw record dumps directly).
  stageShellRecords(JSON.parse(readFileSync(join(SRC, 'manifest.json'), 'utf8')));
  // RoP3 HNF glyph payload table (payload-bearing; font.json stays the audit)
  runFontGlyphs();

  console.log(`stage-rop3-pack: staged public/assets3 (${JSON_FILES.length} json + content + font-glyphs${jsonOnly ? ' [json-only]' : ' + images + audio'})`);
}

main();
