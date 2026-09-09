import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { Renderer } from '../src/render/renderer.js';
import { loadSprites, directionParts } from '../src/resources/sprites.js';

const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url)));
const sprites = loadSprites(spritesJson);
const load = (s, id) => s.execute({ id: 0, pc: 0 }, { opcode: 15, offset: 0, operands: Uint8Array.of(id, 1) });
const fresh = (id = 1) => new GameSession({ mapsJson: { maps: [] }, spritesJson, gamePack: { id } });

// Approved ROP1-B12 (S03-05): native SS_LoadSprite 0x5db50..0x5db78 installs _imgEffect
// only for s/RMES0, leaving effect 1 to draw nothing or borrow bank 0.
// Under ROP1-B12, the port selects each effect's own image bank.
test('Approved ROP1-B12 (S03-05): effect1 uses its own image bank instead of the retained effect0 bank', () => {
  const s = fresh();
  const parts = directionParts(sprites.get('s/RCES1'), 0, 0, 1);
  const calls = [];
  const renderer = Object.assign(Object.create(Renderer.prototype), {
    ctx: { drawImage: (image, x, y) => calls.push({ image, x, y }) },
  });
  load(s, 1);
  assert.equal(s.effectSprite.imageBankId, 1);
  const bank1 = Array.from({ length: 13 }, (_, i) => ({ bank: 1, child: i }));
  renderer.drawSpriteParts(bank1, parts, s.effectSprite.x, s.effectSprite.y, 1, false, true);
  assert.deepEqual(calls, [
    { image: bank1[8], x: 100, y: 164 },
    { image: bank1[5], x: 117, y: 198 },
    { image: bank1[0], x: 117, y: 183 },
  ]);
  load(s, 0);
  assert.equal(s.effectSprite.id, 0);
  assert.equal(s.effectSprite.imageBankId, 0);
  load(s, 1);
  assert.equal(s.effectSprite.id, 1);
  assert.equal(s.effectSprite.imageBankId, 1);
});

// Native SS_LoadSprite 0x5db50..0x5db78 installed _imgEffect only for s/RMES0;
// approved ROP1-B74 (S19-01) improves Pack1 so sprite 1 uses its own bank (1).
test('Approved ROP1-B74 (S19-01): effect1 uses its own bank 1', () => {
  const s = fresh();
  const parts = directionParts(sprites.get('s/RCES1'), 0, 0, 1);
  const calls = [];
  const renderer = Object.assign(Object.create(Renderer.prototype), {
    ctx: { drawImage: (image, x, y) => calls.push({ image, x, y }) },
  });
  load(s, 1);
  assert.equal(s.effectSprite.imageBankId, 1);
  const bank1 = [{ bank: 1, child: 0 }, { bank: 1, child: 1 }, { bank: 1, child: 2 }];
  renderer.drawSpriteParts(bank1, parts, s.effectSprite.x, s.effectSprite.y, 1, false, true);
  assert.deepEqual(calls, [{ image: bank1[0], x: 117, y: 183 }]);
  load(s, 0);
  assert.equal(s.effectSprite.imageBankId, 0);
  load(s, 1);
  assert.equal(s.effectSprite.id, 1);
  assert.equal(s.effectSprite.imageBankId, 1);
});

test('the retained effect-bank rule is confined to Pack1', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const s = fresh(pack);
    load(s, 0); load(s, 1);
    assert.equal(Object.hasOwn(s.effectSprite, 'imageBankId'), false);
  }
});

// SS_LoadSprite 0x5db50..0x5db78 selects GBM only for s/RMES0 in APK;
// approved ROP1-B12 (S03-05) / ROP1-B74 (S19-01) equips sprite 1 with its own bank s/RMES1.
test('Approved ROP1-B74 (S19-01): the shipped fresh opening advances sprite 1 with visible parts', () => {
  const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', import.meta.url)));
  const manifest = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url)));
  const s = new GameSession({ mapsJson, spritesJson });
  s.startNewGame({ route: 0 });
  for (let tick = 0; tick < 5; tick++) s.tick();
  assert.equal(s.mapId, 105);
  assert.equal(s.effectSprite.id, 1);
  assert.equal(s.effectSprite.imageBankId, 1);
  const calls = [];
  const renderer = Object.assign(Object.create(Renderer.prototype), {
    ctx: { drawImage: (...args) => calls.push(args) },
  });
  const initialCounter = s.effectSprite.counter;
  const rmes1 = manifest.records.find(r => r.name === 's/RMES1');
  const bank1 = rmes1.imageIds.map((id, i) => ({ id: `child_${i}` }));
  for (let frame = 0; frame < 2; frame++) {
    const parts = directionParts(sprites.get('s/RCES1'), 0, s.effectSprite.frame, 1);
    assert.ok(parts.length > 0, 'authored art exists');
    renderer.drawSpriteParts(bank1, parts, s.effectSprite.x, s.effectSprite.y, 1, false, true);
    s.didRender();
  }
  assert.ok(s.effectSprite.counter > initialCounter, 'the animation clock still advances');
  assert.ok(calls.length > 0, 'effect sprite 1 now draws visible parts');
});
