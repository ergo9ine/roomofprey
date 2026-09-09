import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadManifest, groupChildren, stripPngTrns } from '../src/resources/assets.js';
import { loadSprites, directionParts, safeDirectionParts } from '../src/resources/sprites.js';
import { loadMaps, resolveMapAssets } from '../src/resources/maps.js';

const root = new URL('../', import.meta.url);
const readJson = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf-8'));
const manifestJson = readJson('public/assets/manifest.json');
const spriteJson = readJson('public/assets/sprites.json');
const mapJson = readJson('public/assets/maps.json');

test('p/RMI keeps 71 children with duplicates in manifest order', () => {
  const manifest = loadManifest(manifestJson);
  const children = groupChildren(manifest, 'p/RMI');
  const record = manifest.recordByName.get('p/RMI');
  assert.equal(children.length, 71);
  assert.deepEqual(children.map((c) => c.id), record.imageIds);
  assert.equal(children[4].id, 'da62dece096f4088638bb31a0b6b918100b1cf89c8ecf6db130af1b2b2efbc3e');
  assert.equal(children[35].id, children[4].id);
});

test('title sprite corpus matches native frame evidence', () => {
  const sprites = loadSprites(spriteJson);
  const rct = sprites.get('s/RCT');
  assert.deepEqual(rct.parsed.sequences.map((s) => s.frameCount), [41, 41, 41]);
  assert.deepEqual(directionParts(rct, 0, 0, 1), [
    { index: 0, flags: 0, image: 1, x: -80, y: -110, hex: '0001b092' },
  ]);
  const rmt = groupChildren(loadManifest(manifestJson), 's/RMT');
  assert.equal(rmt.length, 7);
});

test('os99 empty sequence is handled without crashing maps 43-49', () => {
  const sprites = loadSprites(spriteJson);
  const maps = loadMaps(mapJson);
  const os99 = sprites.get('os/_SPR_ANI_99');
  assert.equal(os99.parsed.sequences[0].frameCount, 0);
  assert.equal(safeDirectionParts(os99, 0, 0, 1), null);
  assert.throws(() => directionParts(os99, 0, 0, 1), RangeError);
  const catalog = new Set(manifestJson.records.map((r) => r.name).filter(Boolean));
  for (const mapId of [43, 44, 45, 46, 48, 49]) {
    const resolved = resolveMapAssets(maps.get(mapId), catalog);
    for (const item of resolved.sprites) {
      const def = sprites.get(item.sprite);
      assert.ok(def, `${item.sprite} defined`);
      safeDirectionParts(def, 0, 0, 1);
    }
  }
});

test('actual title PNGs carry tRNS that must be stripped before decode', () => {
  const manifest = loadManifest(manifestJson);
  for (const name of ['s/RPA', 's/RMT']) {
    for (const image of groupChildren(manifest, name).slice(0, 1)) {
      const bytes = new Uint8Array(readFileSync(new URL(`public/${image.src.slice(1)}`, root)));
      const { stripped } = stripPngTrns(bytes);
      assert.ok(stripped >= 1, `${name} keeps browser-visible tRNS`);
    }
  }
});
