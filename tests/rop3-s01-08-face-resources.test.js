/** S01-08 — face IDs 9/10 use their own sprite definitions.
 *
 *  Native rule (guest3.arm32): EventMgr_loadFace @0x43aac:
 *    0x43ae4-0x43af8 computes the IMAGE-container number only (10 -> 4,
 *    9 -> 3) and 0x43b0c formats it for SP_loadSpResS.
 *    0x43b20 reloads the ORIGINAL face id into r3 before 0x43b30 formats the
 *    SPRITE name, so faces 9/10 load s/SPR_CH_09 / s/SPR_CH_10 while sharing
 *    the i/MGR_CH_03 / i/MGR_CH_04 image banks.
 *  The port remapped both names, loading the ordinary CH_03/CH_04 poses.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { rop3FaceResourceNames } from '../src/render/rop3/faces.js';
import { parseSpriteRecord3, getMaxFrame3 } from '../src/resources/rop3/sprites.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SPRITES = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'sprites.json'), 'utf8'));

const record = (name) => {
  const e = SPRITES.sprites.find((s) => s.name === name && typeof s.payloadHex === 'string');
  assert.ok(e, `${name} is staged`);
  return parseSpriteRecord3(Uint8Array.from(e.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), name);
};

test('S01-08: faces 9/10 keep their own sprite name and only remap the image bank', () => {
  assert.deepEqual(rop3FaceResourceNames(9), { sprite: 's/SPR_CH_09', images: 'i/MGR_CH_03' });
  assert.deepEqual(rop3FaceResourceNames(10), { sprite: 's/SPR_CH_10', images: 'i/MGR_CH_04' });
  // the ordinary faces and every other id stay unremapped
  assert.deepEqual(rop3FaceResourceNames(3), { sprite: 's/SPR_CH_03', images: 'i/MGR_CH_03' });
  assert.deepEqual(rop3FaceResourceNames(4), { sprite: 's/SPR_CH_04', images: 'i/MGR_CH_04' });
});

test('S01-08: the dedicated face 9/10 sprite records carry the shipped poses', () => {
  const ch03 = record('s/SPR_CH_03');
  const ch04 = record('s/SPR_CH_04');
  const ch09 = record('s/SPR_CH_09');
  const ch10 = record('s/SPR_CH_10');
  // dedicated definitions differ from the ordinary character banks
  assert.notDeepEqual(ch09, ch03, 'face 9 is not the CH_03 definition');
  assert.notDeepEqual(ch10, ch04, 'face 10 is not the CH_04 definition');
  // and the difference is observable: face 10 action 11 has 41 frames vs 37
  assert.deepEqual([getMaxFrame3(ch04, 11, 0), getMaxFrame3(ch10, 11, 0)], [37, 41],
    'SP_getMaxFrame @0x8a930 over the selected definition');
});
