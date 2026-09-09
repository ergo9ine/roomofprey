import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { ROP1_PACK, ROP2_PACK, ROP3_PACK, ROP4_PACK } from '../src/game/registry.js';
import { readPack1ApkMember } from '../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { readReviewedNative } from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';

function make() {
  const map = { id: 900, imageId: 0, doors: [], sprites: [], conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '2d01001c' }] }, strings: { entries: [] } };
  return new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } } });
}
test('original event owner returns waiting after procCamera clears the effect', () => {
  const native = readReviewedNative(readPack1ApkMember(readFileSync('roomofprey1_64bit_v6.apk'), 'assets/guest/libroomofprey1.arm32'));
  for (const [at, word] of [[0x37e74, 0xeb005bed], [0x37e80, 0xeb006393], [0x37e84, 0xe3a00001], [0x50ed8, 0xe5c3104b]])
    assert.equal(native.read(at, 4).readUInt32LE(), word, at.toString(16));
});
test('completion stops painting immediately but next opcode waits one owner tick, including save/import', () => {
  const s = make(); s.enterMap(900); assert.equal(s.snapshot().wait, 'mapEffect');
  s.tick(); assert.equal(s.snapshot().mapEffect.counter, 0);
  s.tick(); const settled = s.snapshot();
  assert.equal(settled.wait, 'mapEffect'); assert.equal(settled.mapEffect, null); assert.equal(settled.titleCounter, null);
  const state = s.serialize(); assert.equal(state.mapFx.settle, true);
  const resumed = GameSession.deserialize(state, { mapsJson: { maps: [...s.mapsById.values()] }, spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } } });
  for (const candidate of [s, resumed]) { candidate.tick(); assert.equal(candidate.snapshot().wait, 'title'); assert.equal(candidate.snapshot().titleCounter, 23); }
});
test('settle delay is limited to pack1; unreviewed pack defaults do not change', () => {
  for (const pack of [ROP1_PACK, ROP2_PACK, ROP3_PACK, ROP4_PACK]) {
    const s = make(); s.gamePack = pack; s.mapFx = { kind: 'coverIn', counter: 0 }; s.wait = 'mapEffect';
    let pumped = 0; s.pump = () => { pumped++; }; s.progressMapFx();
    assert.equal(pumped, pack.id === 1 ? 0 : 1); assert.equal(s.snapshot().mapEffect, null);
    if (pack.id === 1) { s.progressMapFx(); assert.equal(pumped, 1); }
  }
});

test('skip emits completion once for active effects, not again after pack1 settlement', () => {
  for (const settled of [false, true]) {
    const s = make(); s.enterMap(900);
    if (settled) { s.tick(); s.tick(); }
    const before = s.drainEffects().filter(e => e.type === 'mapFxDone');
    assert.equal(before.length, settled ? 1 : 0);
    s.setSkipEvent(true); s.tick();
    const after = s.drainEffects().filter(e => e.type === 'mapFxDone');
    assert.equal(after.length, settled ? 0 : 1);
    assert.equal(before.length + after.length, 1, 'one completion per effect');
    // f273fda09 preserves the native process boundary: the newly dispatched
    // opcode-28 title wait survives this skip frame and drains on the next.
    assert.equal(s.snapshot().wait, 'title');
    assert.equal(s.snapshot().titleCounter, 23);
    assert.equal(s.snapshot().mapEffect, null);
    assert.equal(s.mapFx, null);
    s.tick();
    assert.equal(s.snapshot().wait, null);
    assert.equal(s.snapshot().titleCounter, null);
    assert.equal(s.drainEffects().filter(e => e.type === 'mapFxDone').length, 0);
  }
});

test('skip completion suppression does not change other packs', () => {
  for (const pack of [ROP2_PACK, ROP3_PACK, ROP4_PACK]) {
    const s = make(); s.gamePack = pack;
    s.mapFx = { kind: 'coverIn', counter: 0, settle: true }; s.wait = 'mapEffect';
    s.pump = () => { s.wait = null; s.skipping = false; };
    s.setSkipEvent(true); s.tick();
    assert.deepEqual(s.drainEffects().filter(e => e.type === 'mapFxDone'),
      [{ type: 'mapFxDone', mapId: null, via: 'skip' }]);
    assert.equal(s.mapFx, null);
  }
});
