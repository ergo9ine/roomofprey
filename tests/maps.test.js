import test from 'node:test';
import assert from 'node:assert/strict';
import { loadMaps, backgroundName, resolveMapAssets, OPENING_MAP_ID } from '../src/resources/maps.js';

const map = {
  id: 105, path: 'mf/_FILE_M_105', imageId: 0, musicId: 0,
  imageResources: [0], spriteResources: [2],
  objects: { default: [], top: [], bottom: [] },
  doors: [{ resourceIndex: 0, x: 56, y: 45, eventId: 3 }],
  sprites: [{ resourceId: 2, x: 157, y: 107, eventId: null }],
  byteLength: 10, consumedBytes: 10,
};

test('opening map is 105 and backgrounds follow the mt pattern', () => {
  assert.equal(OPENING_MAP_ID, 105);
  assert.equal(backgroundName(map), 'mt/_IMG_M_00');
  assert.equal(backgroundName({ imageId: 35 }), 'mt/_IMG_M_35');
});

test('map audit requires exact EOF and unique ids', () => {
  const byId = loadMaps({ format: 'roomofprey-map-audit-v1', mapCount: 1, maps: [map] });
  assert.equal(byId.get(105).path, 'mf/_FILE_M_105');
  assert.throws(() => loadMaps({
    format: 'roomofprey-map-audit-v1', mapCount: 1,
    maps: [{ ...map, consumedBytes: 9 }],
  }), /unparsed/);
});

test('asset resolution keeps unproven art explicit', () => {
  const catalog = new Set(['mt/_IMG_M_00', 'os/_SPR_ANI_02', 'o/_IMG_ANI_00']);
  const resolved = resolveMapAssets(map, catalog);
  assert.equal(resolved.background, 'mt/_IMG_M_00');
  assert.equal(resolved.doors[0].artProven, false);
  assert.equal(resolved.doors[0].image, 'o/_IMG_ANI_00');
  assert.equal(resolved.sprites[0].sprite, 'os/_SPR_ANI_02');
  assert.deepEqual(resolved.warnings, []);
  const missing = resolveMapAssets(map, new Set());
  assert.ok(missing.warnings.length > 0);
});
