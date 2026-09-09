/** Original ELF/asset-backed ROP1 initial node order regressions.
 * No browser or original ARM guest is executed. The 193px case below is
 * a seeded two-resource composition, not a full-route/frame parity claim.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { nativePlacedSpriteOrder } from '../src/render/native-placed-order.js';
import { resolveSceneLayout, hitTest } from '../src/game/player-actions.js';
import { loadSprites, safeDirectionParts } from '../src/resources/sprites.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { nativeInitialOrder, readRoomEffectContract } from '../tools/rop-audit/rop1-room-effects-fast-audit.mjs';
import { readPack1ApkMember } from '../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { nameHash, readAssetVfs } from '../tools/rop-audit/rop1-assets-fast-audit.mjs';
import { decodeSlatePacked } from '../tools/rop-audit/rop1-slate-render-fast-audit.mjs';
import { decodeVisibilityPng } from '../tools/rop-audit/rop1-room-visibility-fast-audit.mjs';

const maps = JSON.parse(readFileSync(new URL('../public/assets/maps.json', import.meta.url))).maps;
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url)));
const spriteDefs = spritesJson.sprites;
const map4 = maps.find((m) => m.id === 4);
const snapshot = (extra = {}) => ({ spriteMotions: {}, objPos: {}, objShow: {}, doors: [], zones: [], ...extra });
const ids = items => items.map((item) => item.resourceId);

test('original ELF uses signed original-node Y and stable equality scan', () => {
  const proof = readRoomEffectContract(readFileSync(new URL('../.analysis/rop4/native/libroomofprey1.arm32', import.meta.url)));
  for (const [address, word] of [
    [0x4d088, 0xe1d1c0f2], // ldrsh node Y (+2)
    [0x4d0a4, 0xe1d140f2], // ldrsh inserted node Y (+2)
    [0x4d0b0, 0xba00001d], // blt: equal nodes do not stay ahead
    [0x4d0e4, 0xda000003], // ble: scan past earlier equals
    [0x4d0f4, 0xca000007], // bgt: insert before first greater Y
    [0x4d200, 0xebffff97], // addNodes -> sort
  ]) assert.equal(proof.native.read(address, 4).readUInt32LE(), word, `ARM ${address.toString(16)}`);
});

test('map4 resource15 must paint before resource17, not file-definition order', () => {
  const layout = resolveSceneLayout(map4, snapshot());
  assert.deepEqual(ids(layout.sprites), [16, 19, 17, 15, 14, 13, 18]);
  assert.deepEqual(ids(layout.spriteDrawOrder), [18, 13, 15, 19, 17, 14, 16]);
  assert.equal(layout.spriteDrawOrder.find((s) => s.resourceId === 17), layout.sprites[2]);
});

test('actual extracted app draw/phase owner consumes initial-Y order without new helper bindings', () => {
  const manifest = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url)));
  // Only the actual draw/phase functions and real resource inputs are
  // needed. No GameSession, untracked historical records, or game run.
  const c = vm.createContext({
    sprites: loadSprites(spritesJson), safeDirectionParts,
    childItems(name) {
      const record = manifest.records.find(r => r.name === name);
      assert.ok(record);
      return record.imageIds.map(id => {
        const image = manifest.images.find(im => im.id === id); assert.ok(image);
        return { url: image.src, format: image.format };
      });
    },
  });
  const extracted = extractHostFunctions(readFileSync(new URL('../src/app.js', import.meta.url), 'utf8'),
    ['mapSpriteDraws', 'normalizePlacedFrame']);
  vm.runInContext(extracted.source, c);
  const layout = resolveSceneLayout(map4, snapshot({ spriteMotions: { 3: 1 } }));
  const log = [], skipped = [];
  const draws = c.mapSpriteDraws(layout, skipped, { storedFor: () => 0 }, log);
  assert.deepEqual(skipped, []);
  assert.deepEqual(Array.from(log, entry => entry.resourceId), [18, 13, 15, 19, 17, 14, 16]);
  assert.deepEqual(Array.from(draws, entry => [entry.x, entry.y]), layout.spriteDrawOrder.map(item => [item.x, item.y]));
  assert.deepEqual(Array.from(log, entry => entry.rendered), Array(7).fill(0));
  const hidden = resolveSceneLayout(map4, snapshot({ objShow: { '5:2': false } }));
  const heldLog = [];
  c.mapSpriteDraws(hidden, [], { storedFor: () => 0 }, heldLog);
  assert.deepEqual(Array.from(heldLog, entry => entry.resourceId), [18, 13, 15, 19, 14, 16]);
});

test('every corpus room agrees with the independent original insertion algorithm', () => {
  for (const map of maps) {
    const layout = resolveSceneLayout(map, snapshot());
    assert.deepEqual(layout.spriteDrawOrder.map((s) => s.index), nativeInitialOrder(map.sprites ?? []), `map ${map.id}`);
    assert.deepEqual(layout.sprites.map((s) => s.index), (map.sprites ?? []).map((_, i) => i), 'local hit-test slots stay unchanged');
  }
});

test('moves change draw coordinates, never the initial ordering key', () => {
  const normal = resolveSceneLayout(map4, snapshot());
  const moved = resolveSceneLayout(map4, snapshot({ objPos: {
    '5:2': { x: 1, y: -300 }, '5:3': { x: 199, y: 300 }, '5:6': { x: 120, y: 142 },
  } }));
  assert.deepEqual(ids(moved.spriteDrawOrder), ids(normal.spriteDrawOrder));
  assert.deepEqual([moved.sprites[2].x, moved.sprites[2].y], [1, -300]);
  assert.deepEqual([moved.sprites[3].x, moved.sprites[3].y], [199, 300]);
  assert.deepEqual([moved.sprites[6].x, moved.sprites[6].y], [120, 142]);
});

test('equal-Y nodes retain original load slots even if the input subset is shuffled', () => {
  const definitions = [{ y: 100 }, { y: 100 }, { y: 50 }, { y: 100 }];
  const items = [3, 1, 0, 2].map(index => ({ index, x: 0, y: 999 - index }));
  assert.deepEqual(nativePlacedSpriteOrder(items, definitions).map(s => s.index), [2, 0, 1, 3]);
});

test('native signed16 Y is respected for signed and raw unsigned map words', () => {
  const definitions = [{ y: 65535 }, { y: 0 }, { y: -32768 }, { y: 32768 }, { y: 32767 }];
  const items = definitions.map((_, index) => ({ index }));
  assert.deepEqual(nativePlacedSpriteOrder(items, definitions).map(s => s.index), [2, 3, 0, 1, 4]);
});

test('NPC/character and ordinary art share one kind5 ordering and retain state/identity', () => {
  const definitions = [{ y: 210 }, { y: 80 }, { y: 210 }, { y: 160 }];
  const items = [
    { index: 0, resourceId: 16, role: 'prop', y: 1, seq: 3, visible: true },
    { index: 1, resourceId: 18, role: 'npc', y: 300, seq: 2, visible: true },
    { index: 2, resourceId: 19, role: 'npc', y: -1, seq: 1, visible: false },
    { index: 3, resourceId: 17, role: 'prop', y: 500, seq: 0, visible: true },
  ];
  const result = nativePlacedSpriteOrder(items, definitions);
  assert.deepEqual(result.map(s => s.index), [1, 3, 0, 2]);
  for (const item of result) assert.equal(item, items[item.index]);
  assert.equal(result[3].visible, false, 'ordering does not drop hidden slots or reset their phase');
});

test('motion/visibility changes do not reorder or mutate the definition/slot arrays', () => {
  const definitions = Object.freeze([Object.freeze({ y: 2 }), Object.freeze({ y: 1 })]);
  const items = Object.freeze([Object.freeze({ index: 0, seq: 7, visible: false }), Object.freeze({ index: 1, seq: 0, visible: true })]);
  assert.deepEqual(nativePlacedSpriteOrder(items, definitions), [items[1], items[0]]);
  assert.deepEqual(items.map(i => i.index), [0, 1]);
  assert.deepEqual(definitions.map(i => i.y), [2, 1]);
});

test('missing initial geometry fails openly, rather than sorting moved coordinates', () => {
  assert.throws(() => nativePlacedSpriteOrder([{ index: 4, y: 1 }], []), /original signed16 Y/);
  for (const y of [undefined, NaN, 0.5, -32769, 65536]) {
    assert.throws(() => nativePlacedSpriteOrder([{ index: 0, y: 1 }], [{ y }]), /original signed16 Y/);
  }
  assert.throws(() => nativePlacedSpriteOrder([], null), /arrays required/);
  assert.deepEqual(nativePlacedSpriteOrder([], []), []);
});

test('missing-Y synthetic hit tests retain resolved overrides and do not request draw order', () => {
  const map = { sprites: [{ resourceId: 17, eventId: 7 }] };
  const snap = snapshot({ objPos: { '5:0': { x: 20, y: 30 } } });
  const layout = resolveSceneLayout(map, snap);
  assert.deepEqual([layout.sprites[0].x, layout.sprites[0].y], [20, 30]);
  assert.deepEqual(hitTest({ x: 20, y: 30 }, snap, map, loadSprites(spritesJson)),
    { kind: 'sprite', eventId: 7, index: 0 });
  // An actual draw still fails closed: moved Y never replaces the
  // unknown native load-time Y as an invented ordering authority.
  assert.throws(() => layout.spriteDrawOrder, /original signed16 Y/);
});

test('JSON, deep equality, object keys and structured clone preserve legacy layout data', () => {
  const layout = resolveSceneLayout({ sprites: [{ resourceId: 17, eventId: 7 }] },
    snapshot({ objPos: { '5:0': { x: 20, y: 30 } } }));
  const expected = { sprites: [{ index: 0, x: 20, y: 30, seq: 0, visible: true,
    eventId: 7, resourceId: 17 }], doors: [], zones: [] };
  assert.deepEqual(Object.keys(layout), ['sprites', 'doors', 'zones']);
  assert.deepEqual(layout, expected);
  assert.equal(JSON.stringify(layout), JSON.stringify(expected));
  assert.deepEqual(structuredClone(layout), expected);
  assert.equal(Object.getOwnPropertyDescriptor(layout, 'spriteDrawOrder').enumerable, false);
  // Missing initial geometry would throw if any operation above had
  // enumerated/read the lazy render-only property.
  assert.throws(() => layout.spriteDrawOrder, /original signed16 Y/);
});

test('non-ROP1 snapshot canaries retain definition slots and serialized geometry without sorting', () => {
  const map = { sprites: [{ resourceId: 7, eventId: 1 }, { resourceId: 8, eventId: 2 }] };
  const positions = { '5:0': { x: 40, y: 200 }, '5:1': { x: 20, y: 10 } };
  for (const packId of [2, 3, 4]) {
    const layout = resolveSceneLayout(map, snapshot({ gamePack: { id: packId }, objPos: positions }));
    assert.deepEqual(ids(layout.sprites), [7, 8]);
    assert.deepEqual(layout.sprites.map(s => [s.x, s.y]), [[40, 200], [20, 10]]);
    const serialized = JSON.parse(JSON.stringify(layout));
    assert.deepEqual(Object.keys(serialized), ['sprites', 'doors', 'zones']);
    assert.deepEqual(ids(serialized.sprites), [7, 8]);
  }
});

test('render-only ordering is cached without mutating a frozen layout or local slots', () => {
  const layout = resolveSceneLayout(map4, snapshot());
  Object.freeze(layout);
  const first = layout.spriteDrawOrder;
  assert.equal(layout.spriteDrawOrder, first);
  assert.deepEqual(ids(first), [18, 13, 15, 19, 17, 14, 16]);
  assert.deepEqual(ids(layout.sprites), [16, 19, 17, 15, 14, 13, 18]);
  assert.deepEqual(Object.keys(structuredClone(layout)), ['sprites', 'doors', 'zones']);
});

function paintWords(list, images, width = 240, height = 400) {
  const out = new Uint16Array(width * height);
  for (const item of list) {
    const definition = spriteDefs.find(s => s.name === `os/_SPR_ANI_${String(item.resourceId).padStart(2, '0')}`);
    const sequence = definition.parsed.sequences[item.seq];
    assert.equal(sequence.frameCount, 1);
    const [part] = sequence.frames[0].directions[0].parts;
    const image = images.get(item.resourceId);
    for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) {
      const px = item.x + part.x + x, py = item.y + part.y + y + 97;
      if (px < 0 || px >= width || py < 0 || py >= height) continue;
      const p = (y * image.width + x) * 4;
      if (!image.rgba[p + 3]) continue;
      out[py * width + px] = (image.rgba[p] >> 3) << 11 | (image.rgba[p + 1] >> 2) << 5 | image.rgba[p + 2] >> 3;
    }
  }
  return out;
}

test('original asset15/17 seeded composition fixes exactly 193px; reversed-order control remains red', () => {
  const apk = readFileSync(new URL('../roomofprey1_64bit_v6.apk', import.meta.url));
  const records = readAssetVfs(readPack1ApkMember(apk, 'assets/data.vfs.mp3'));
  const resource = name => records.find(r => r.hash === nameHash(name)).bytes;
  const png15 = resource('o/_IMG_ANI_15').subarray(6);
  const rgba15 = decodeVisibilityPng(png15, 'png');
  const packed17 = decodeSlatePacked(resource('o/_IMG_ANI_17').subarray(8));
  assert.deepEqual([rgba15.width, rgba15.height, packed17.width, packed17.height], [60, 87, 43, 17]);
  const images = new Map([[15, rgba15], [17, { ...packed17, rgba: packed17.data }]]);
  const layout = resolveSceneLayout(map4, snapshot({ spriteMotions: { 3: 1 } }));
  const wanted = item => item.resourceId === 15 || item.resourceId === 17;
  const original = paintWords([layout.sprites[3], layout.sprites[2]], images);
  const fixed = paintWords(layout.spriteDrawOrder.filter(wanted), images);
  const wrong = paintWords(layout.sprites.filter(wanted), images);
  assert.deepEqual(fixed, original);
  let changed = 0; const bounds = [240, 400, -1, -1];
  for (let p = 0; p < original.length; p++) if (original[p] !== wrong[p]) {
    changed++; const x = p % 240, y = Math.floor(p / 240);
    bounds[0] = Math.min(bounds[0], x); bounds[1] = Math.min(bounds[1], y);
    bounds[2] = Math.max(bounds[2], x); bounds[3] = Math.max(bounds[3], y);
  }
  assert.equal(changed, 193, 'negative control preserves the exact layer defect without masking');
  assert.deepEqual(bounds, [205, 253, 235, 260]);
});
