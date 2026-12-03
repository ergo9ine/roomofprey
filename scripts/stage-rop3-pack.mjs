#!/usr/bin/env node
/** Stage the served GAME-PACK 3 (검은방 3 / RoP3) directory. */
import { existsSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runNodeHelper, stagePackAssets } from './lib/stage-pack.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, '.analysis', 'rop3', 'assets');
const DEST = join(ROOT, 'public', 'assets3');
const RECORDS = join(ROOT, '.analysis', 'rop3', 'analysis', 'records');

const SHELL_RECORDS = [
  'td/T_D_MM', 'td/T_D_IG', 'td/T_D_GM', 'td/T_D_MG',
  't/T_SYS', 't/T_MAINM', 't/T_GM', 't/T_S', 't/T_SKL', 't/T_HELP_Android',
  't/T_GAME',
  's/SPR_GOV', 's/SPR_TITLE', 's/SPR_PRESS', 's/SPR_MMSPR', 's/SPR_GM_UP',
  'i/IMG_EA', 'i/IMG_GRADE_12',
  'i/IMG_GAMEINFO_HELP',
];

const CONTENT_SRC = join(ROOT, '.analysis', 'rop3', 'spec-content', 'content.json');
const JSON_FILES = [
  'manifest.json', 'maps.json', 'sprites.json', 'font.json',
  'catalogs.json', 'linked-text.json',
];

function findRecordFile(index) {
  const prefix = `${String(index).padStart(4, '0')}-`;
  const file = readdirSync(RECORDS).find((f) => f.startsWith(prefix));
  return file ? join(RECORDS, file) : null;
}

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
  if (build || !existsSync(join(SRC, 'maps.json'))) {
    runNodeHelper([join(ROOT, 'scripts', 'run-python.mjs'), join(ROOT, 'scripts', 'build_rop3_assets.py')], {
      cwd: ROOT,
      errorMessage: 'stage-rop3-pack: RoP3 corpus JSON build failed',
    });
  }
  for (const name of JSON_FILES) {
    if (!existsSync(join(SRC, name))) throw new Error(`missing ${name} in RoP3 corpus (pass --build)`);
  }

  stagePackAssets({
    srcDir: SRC,
    destDir: DEST,
    jsonFiles: JSON_FILES,
    assetDirName: 'assets3',
    contentSrc: CONTENT_SRC,
    force,
    jsonOnly,
    packLabel: 'RoP3',
    stageLabel: 'stage-rop3-pack',
  });

  stageShellRecords(JSON.parse(readFileSync(join(SRC, 'manifest.json'), 'utf8')));
  runNodeHelper([join(ROOT, 'scripts', 'extract_rop3_font.mjs')], {
    cwd: ROOT,
    errorMessage: 'stage-rop3-pack: font glyph extraction failed',
  });

  console.log(`stage-rop3-pack: staged public/assets3 (${JSON_FILES.length} json + content + font-glyphs${jsonOnly ? ' [json-only]' : ' + images + audio'})`);
}

main();
