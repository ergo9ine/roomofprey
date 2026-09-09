#!/usr/bin/env node
/** Stage the served GAME-PACK 2 (검은방 2 / RoP2) directory.
 *
 * Copies the processed RoP2 corpus from `.analysis/rop2/assets/` into the
 * servable pack base the registry points at (`public/assets2/`, docs/MULTI_GAME.md
 * §2), rewriting only the manifest's media URLs from the RoP1 extraction
 * provenance prefix `/assets/` to the pack-local `/assets2/` so game-1's
 * `public/assets/` tree is never touched and RoP1 URLs stay byte-identical.
 *
 * Large binaries are excluded from git exactly like `public/assets/`
 * (.gitignore: `public/assets2/`); this script is the reproducible recovery
 * step (mirror of `npm run extract`), never a runtime dependency.
 *
 * CLI: node scripts/stage-rop2-pack.mjs [--force]
 * Exit: 0 staged / 2 missing source corpus.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, '.analysis', 'rop2', 'assets');
const DEST = join(ROOT, 'public', 'assets2');
const RECORDS = join(ROOT, '.analysis', 'rop2', 'analysis', 'records');
// serve-ready content catalogs (137 items / 165 keywords / 90 profiles / ...)
const CONTENT_SRC = join(ROOT, '.analysis', 'rop2', 'spec-content', 'content.json');
const JSON_FILES = [
  'manifest.json', 'maps.json', 'sprites.json', 'font.json',
  'catalogs.json', 'linked-text.json', 'minigames.json',
];

/** Attach the full definition payload bytes to every sprite definition record
 *  (the staged sprites.json headHex is a 32-byte preview only). Reads the raw
 *  HNF/SPR record bytes by `recordIndex` from the read-only extraction dump. */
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

function runFontGlyphs() {
  const script = join(ROOT, 'scripts', 'extract_rop2_font.mjs');
  const res = spawnSync(process.execPath, [script], { stdio: 'inherit' });
  if (res.status !== 0) throw new Error('stage-rop2-pack: font glyph extraction failed');
}

function main() {
  const argv = process.argv.slice(2);
  const force = argv.includes('--force');
  // --json-only refreshes just the JSON/derived artifacts (font, sprite payloads,
  // content) without re-copying the ~360 MB image/audio tree. Used to restage after
  // the serve-ready augmentation was added on top of an already-copied tree.
  const jsonOnly = argv.includes('--json-only');
  if (!existsSync(SRC)) {
    console.error(`stage-rop2-pack: source corpus missing at ${SRC}`);
    console.error('Run the RoP2 extraction pipeline first (see .analysis/rop2/PORT_PLAN.md §1).');
    process.exit(2);
  }
  mkdirSync(DEST, { recursive: true });

  if (!jsonOnly) {
    if (existsSync(DEST) && !force && readdirSync(DEST).length) {
      // keep the existing tree; the augmentation below still refreshes JSON artifacts
    } else if (existsSync(DEST) && force) {
      for (const dir of ['images', 'audio']) rmSync(join(DEST, dir), { recursive: true, force: true });
    }
    for (const dir of ['images', 'audio']) {
      const to = join(DEST, dir);
      if (existsSync(to) && readdirSync(to).length) continue;
      const from = join(SRC, dir);
      if (!existsSync(from)) throw new Error(`missing ${dir}/ in RoP2 corpus`);
      cpSync(from, to, { recursive: true });
    }
  }

  for (const name of JSON_FILES) {
    const from = join(SRC, name);
    if (!existsSync(from)) throw new Error(`missing ${name} in RoP2 corpus`);
    if (name === 'sprites.json') {
      const parsed = JSON.parse(readFileSync(from, 'utf8'));
      const added = augmentSpritesPayload(parsed);
      writeFileSync(join(DEST, name), JSON.stringify(parsed) + '\n', 'utf8');
      console.log(`stage-rop2-pack: sprites.json augmented with ${added} full definition payloads`);
      continue;
    }
    let text = readFileSync(from, 'utf8');
    if (name === 'manifest.json') {
      text = text.replaceAll('/assets/images/', '/assets2/images/').replaceAll('/assets/audio/', '/assets2/audio/');
    }
    writeFileSync(join(DEST, name), text, 'utf8');
  }

  // serve-ready content catalogs -> pack base
  if (existsSync(CONTENT_SRC)) {
    writeFileSync(join(DEST, 'content.json'), readFileSync(CONTENT_SRC, 'utf8'), 'utf8');
    console.log('stage-rop2-pack: content.json staged');
  } else {
    console.warn(`stage-rop2-pack: content.json source missing at ${CONTENT_SRC} (skipped)`);
  }
  // RoP2 HNF glyph payload table (payload-bearing; font.json stays the audit)
  runFontGlyphs();

  console.log(`stage-rop2-pack: staged public/assets2 (${JSON_FILES.length} json + content + font-glyphs${jsonOnly ? ' [json-only]' : ' + images + audio'})`);
}

main();
