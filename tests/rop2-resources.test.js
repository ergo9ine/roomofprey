/** GAME-PACK 2 (RoP2) sprite resource index + HNF font-pack decoder.
 *
 * Proves the pack-scoped RoP2 resource modules without touching game 1.
 * Reads the staged served pack when present, else the analysed corpus.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { loadRoP2Sprites, spritePair } from '../src/resources/rop2/sprites.js';
import { decodeRoP2Font, decodeHnfHeader, isRoP2FontRenderable } from '../src/render/rop2/font.js';

const spritePrimary = fileURLToPath(new URL('../public/assets2/sprites.json', import.meta.url));
const spriteFallback = fileURLToPath(new URL('../.analysis/rop2/assets/sprites.json', import.meta.url));
const spriteFile = [spritePrimary, spriteFallback].find((p) => fs.existsSync(p));

const fontPrimary = fileURLToPath(new URL('../public/assets2/font.json', import.meta.url));
const fontFallback = fileURLToPath(new URL('../.analysis/rop2/assets/font.json', import.meta.url));
const fontFile = [fontPrimary, fontFallback].find((p) => fs.existsSync(p));

function loadSprite() {
  if (!spriteFile) return null;
  return JSON.parse(fs.readFileSync(spriteFile, 'utf8'));
}

function loadFont() {
  if (!fontFile) return null;
  return JSON.parse(fs.readFileSync(fontFile, 'utf8'));
}

test('rop2 sprites: loadRoP2Sprites indexes the 460-record corpus and proves RoP1 grammar fails', (t) => {
  const json = loadSprite();
  if (!json) return t.skip('RoP2 sprites.json not staged/analysed');
  const result = loadRoP2Sprites(json);
  assert.equal(result.raw.format, 'roomofprey2-sprite-audit-v1');
  assert.equal(result.rop1GrammarExact, 0, 'RoP1 grammar matches 0/351 RoP2 definitions');
  assert.equal(result.containerCount, 109);
  assert.equal(result.definitionCount, 351);
  assert.ok(result.byName.has('sno/SPR_NO_00'));
  assert.ok(result.byName.has('iao/IMG_AO_00'));
  assert.ok(result.byName.has('ic/IMG_CU_00'));
  assert.equal(result.byName.has('ino/IMG_NO_00'), false, 'ino image containers live in the manifest, not sprites.json');
});

test('rop2 sprites: spritePair gives ino/sno naming for resource id', () => {
  assert.deepEqual(spritePair(0), { image: 'ino/IMG_NO_00', definition: 'sno/SPR_NO_00' });
  assert.deepEqual(spritePair(41), { image: 'ino/IMG_NO_41', definition: 'sno/SPR_NO_41' });
});

test('rop2 sprites: unexpected format throws', () => {
  assert.throws(() => loadRoP2Sprites({ format: 'wrong', sprites: [] }), /unexpected sprites.json/);
  assert.throws(() => loadRoP2Sprites(null), /unexpected sprites.json/);
});

test('rop2 font: decodeHnfHeader parses the HNF magic bytes and geometry', () => {
  const h = decodeHnfHeader('48 4e 46 01 08 0b');
  assert.equal(h.magic, 'HNF');
  assert.equal(h.variant, 1);
  assert.equal(h.width, 8);
  assert.equal(h.height, 11);
  assert.equal(h.extra.length, 0);
  const k = decodeHnfHeader('48 4e 46 00 10 0b 08 04 04');
  assert.equal(k.width, 16);
  assert.equal(k.height, 11);
  assert.deepEqual(k.extra, [8, 4, 4]);
  assert.throws(() => decodeHnfHeader('00 01 02'), /bad magic/);
});

test('rop2 font: decodeRoP2Font validates ASCII 8x11 and Korean 16x11 headers', (t) => {
  const json = loadFont();
  if (!json) return t.skip('RoP2 font.json not staged/analysed');
  const font = decodeRoP2Font(json);
  assert.equal(font.ascii.width, 8);
  assert.equal(font.ascii.height, 11);
  assert.equal(font.ascii.identicalToRoP1Rfte, true);
  assert.equal(font.korean.width, 16);
  assert.equal(font.korean.height, 11);
  assert.equal(font.korean.identicalToRoP1Rftk, false);
  assert.equal(font.glyphPayloadsPresent, false);
  assert.equal(font.textRenderAvailable, false);
  assert.equal(isRoP2FontRenderable(font), false, 'HNF glyph payloads are not in font.json audit');
});
