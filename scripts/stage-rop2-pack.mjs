#!/usr/bin/env node
/** Stage the served GAME-PACK 2 (검은방 2 / RoP2) directory. */
import { existsSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runNodeHelper, stagePackAssets } from './lib/stage-pack.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, '.analysis', 'rop2', 'assets');
const DEST = join(ROOT, 'public', 'assets2');
const RECORDS = join(ROOT, '.analysis', 'rop2', 'analysis', 'records');
const CONTENT_SRC = join(ROOT, '.analysis', 'rop2', 'spec-content', 'content.json');
const JSON_FILES = [
  'manifest.json', 'maps.json', 'sprites.json', 'font.json',
  'catalogs.json', 'linked-text.json', 'minigames.json',
];

function augmentSpritesPayload(spritesJson) {
  const fileForIndex = new Map();
  for (const f of readdirSync(RECORDS)) {
    const m = /^(\d{4})-/.exec(f);
    if (m) fileForIndex.set(Number(m[1]), join(RECORDS, f));
  }
  let added = 0;
  for (const sprite of spritesJson.sprites || []) {
    if (sprite.kind !== 'definition' || !Number.isInteger(sprite.recordIndex)) continue;
    const file = fileForIndex.get(sprite.recordIndex);
    if (!file || !existsSync(file)) continue;
    const bytes = readFileSync(file);
    if (Number.isInteger(sprite.byteLength) && bytes.length !== sprite.byteLength) {
      throw new Error(`stage-rop2-pack: sprite ${sprite.name} raw ${bytes.length} != declared ${sprite.byteLength}`);
    }
    sprite.payloadHex = bytes.toString('hex');
    added += 1;
  }
  if (!added) throw new Error('stage-rop2-pack: no sprite definition payloads augmented');
  return added;
}

function main() {
  const argv = process.argv.slice(2);
  const force = argv.includes('--force');
  const jsonOnly = argv.includes('--json-only');
  if (!existsSync(SRC)) {
    console.error(`stage-rop2-pack: source corpus missing at ${SRC}`);
    console.error('Run the RoP2 extraction pipeline first (see .analysis/rop2/PORT_PLAN.md §1).');
    process.exit(2);
  }

  stagePackAssets({
    srcDir: SRC,
    destDir: DEST,
    jsonFiles: JSON_FILES,
    assetDirName: 'assets2',
    contentSrc: CONTENT_SRC,
    force,
    jsonOnly,
    packLabel: 'RoP2',
    stageLabel: 'stage-rop2-pack',
    onJson(name, from, to) {
      if (name !== 'sprites.json') return false;
      const parsed = JSON.parse(readFileSync(from, 'utf8'));
      const added = augmentSpritesPayload(parsed);
      writeFileSync(to, JSON.stringify(parsed) + '\n', 'utf8');
      console.log(`stage-rop2-pack: sprites.json augmented with ${added} full definition payloads`);
      return true;
    },
  });

  runNodeHelper([join(ROOT, 'scripts', 'extract_rop2_font.mjs')], {
    errorMessage: 'stage-rop2-pack: font glyph extraction failed',
  });

  console.log(`stage-rop2-pack: staged public/assets2 (${JSON_FILES.length} json + content + font-glyphs${jsonOnly ? ' [json-only]' : ' + images + audio'})`);
}

main();
