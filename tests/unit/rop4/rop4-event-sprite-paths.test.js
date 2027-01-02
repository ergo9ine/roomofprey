import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eventSpritePixelAssetUrl } from '../../../src/packs/rop4/presentation/render/images.js';
import { parseRoP4SpriteDef } from '../../../src/packs/rop4/presentation/render/sprite-def.js';
import { spriteResource } from '../../../src/packs/rop4/presentation/render/ui-sprite.js';

const read = path => JSON.parse(readFileSync(new URL('../../../public' + path, import.meta.url), 'utf8'));

test('all 36 LoadEvtSpr definitions point directly at their staged image files', () => {
  const rest = new Set(read('/assets4/rest/manifest.json').images.map(entry => entry.name));
  const secondary = new Set();
  for (let i = 0; i < 36; ++i) {
    const doc = read('/assets4/defs/df' + (1527 + i) + '_0.json');
    const def = parseRoP4SpriteDef(new Uint8Array(Buffer.from(doc.payloadB64, 'base64')));
    const names = spriteResource(def, 1491 + i).containers;
    assert.ok(names.length);
    for (const name of names) {
      const url = eventSpritePixelAssetUrl(name);
      const expected = rest.has(name) ? 'rest/images' : 'images';
      assert.equal(url, '/assets4/' + expected + '/' + name + '.json');
      assert.ok(read(url).children.length > 0);
      if (rest.has(name)) secondary.add(name);
    }
  }
  assert.equal(secondary.size, 7);
  assert.ok(secondary.has('df1504_0') && secondary.has('df1513_0'));
  assert.throws(() => eventSpritePixelAssetUrl('../df1504_0'), TypeError);
});
