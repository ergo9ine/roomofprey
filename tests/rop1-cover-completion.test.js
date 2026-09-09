import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK } from '../src/game/registry.js';
import { readPack1ApkMember } from '../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { readReviewedNative } from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';

test('original normal-zero and active-skip branches converge on the same cover stores', () => {
  // 752e89ce9 repointed the native pin at the v6 APK member.
  const native = readReviewedNative(readPack1ApkMember(
    readFileSync(new URL('../roomofprey1_64bit_v6.apk', import.meta.url)),
    'assets/guest/libroomofprey1.arm32'));
  const word = at => native.read(at, 4).readUInt32LE();
  // procCamera's PC-relative GOT points this byte test at _bSkipEvent.
  assert.equal(word(0x50cd8), 0xe59f4428);
  assert.equal(word(0x50ce0), 0xe08f4004);
  assert.equal(0x50ce0 + 8 + word(0x51108) + word(0x51114), 0x76fdc);
  assert.equal(word(0x76fdc), 0x8bbd8);
  for (const [at, expected] of [
    [0x50e94, 0xe59f3278], [0x50e98, 0xe7943003], [0x50e9c, 0xe5d33000],
    [0x50ea0, 0xe3530000], [0x50ea4, 0x0a00006a], // zero skip -> normal countdown
    [0x50eac, 0xe3e01000], [0x50eb8, 0xe5c31047], // active skip -> counter=0xff, fall through
    [0x51060, 0xe5d31047], [0x51064, 0xe3510000], [0x51068, 0xe2411001],
    [0x5106c, 0xe5c31047], [0x51070, 0x1affff37], [0x51074, 0xeaffff90],
    [0x50ebc, 0xe3520006], [0x50ec0, 0x13520008], [0x50ec4, 0xe3a01000],
    [0x50ec8, 0x05c3104c], [0x50ecc, 0xe3520005], [0x50ed0, 0x13520007],
    [0x50ed4, 0x03a02001], [0x50ed8, 0xe5c3104b], [0x50edc, 0x05c3204c],
  ]) assert.equal(word(at), expected, `ARM word @${at.toString(16)}`);
});

function map(id, hex) {
  return { id, imageId: 0, doors: [], sprites: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex }] },
    strings: { entries: [] } };
}

function make(hex) {
  const options = { mapsJson: { maps: [map(900, hex), map(5, '')] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } } };
  const session = new GameSession(options);
  session.enterMap(900);
  return { session, options };
}

const cases = [
  { name: 'coverOut', hex: '2d6500', covered: true },
  { name: 'coverIn', hex: '2d0100', covered: false },
  { name: 'blindOut', hex: '2965', covered: true },
  { name: 'blindIn', hex: '2901', covered: false },
];

for (const spec of cases) {
  test(`Pack1 ${spec.name} completion writes the cover latch without advancing the next opcode`, () => {
    const { session: s, options } = make(`${spec.hex}1c`);
    assert.equal(s.snapshot().covered, false, 'normal setter does not cover the room');
    assert.equal(s.snapshot().mapEffect.counter, 1);
    s.tick();
    assert.equal(s.snapshot().mapEffect.counter, 0, 'zero counter is still an active drawing effect');
    assert.equal(s.snapshot().covered, false, 'completion has not run yet');
    s.tick();
    const settled = s.snapshot();
    assert.equal(settled.covered, spec.covered);
    assert.equal(settled.mapEffect, null);
    assert.equal(settled.wait, 'mapEffect');
    assert.equal(settled.titleCounter, null);
    assert.equal(s.drainEffects().filter(e => e.type === 'mapFxDone').length, 1);
    const saved = s.serialize();
    assert.equal(saved.mapFx.settle, true);
    const restored = GameSession.deserialize(saved, options);
    assert.equal(restored.snapshot().covered, spec.covered, 'settled save/import preserves the latch');
    for (const candidate of [s, restored]) {
      candidate.tick();
      assert.equal(candidate.snapshot().wait, 'title', 'only the next owner tick resumes bytecode');
      assert.equal(candidate.snapshot().titleCounter, 23);
      assert.equal(candidate.snapshot().covered, spec.covered);
      assert.equal(candidate.drainEffects().filter(e => e.type === 'mapFxDone').length, 0);
    }
  });
}

for (const spec of cases) {
  test(`Pack1 active skip ${spec.name} applies completion once`, () => {
    const { session: s } = make(`${spec.hex}1c`);
    s.drainEffects();
    s.setSkipEvent(true);
    s.tick();
    assert.equal(s.snapshot().covered, spec.covered);
    assert.equal(s.snapshot().mapEffect, null);
    // f273fda09 preserves the native process boundary: a newly dispatched
    // opcode-28 title wait is not drained on this same skip frame.
    assert.equal(s.snapshot().wait, 'title');
    assert.equal(s.snapshot().titleCounter, 23);
    assert.equal(s.drainEffects().filter(e => e.type === 'mapFxDone').length, 1);
    s.tick();
    assert.equal(s.snapshot().wait, null);
    assert.equal(s.snapshot().titleCounter, null);
    assert.equal(s.drainEffects().filter(e => e.type === 'mapFxDone').length, 0);
  });
}

test('Pack1 completed coverOut is held until the destination map loader clears it', () => {
  const { session: s } = make('2d65001905'); // CoverOut(101,0), map 5.
  s.tick(); s.tick();
  assert.equal(s.snapshot().covered, true);
  s.tick();
  assert.equal(s.snapshot().wait, 'yield', 'map-change opcode keeps its existing S-class yield');
  assert.equal(s.snapshot().mapId, 900);
  assert.equal(s.snapshot().covered, true);
  s.tick();
  assert.equal(s.snapshot().wait, 'loader');
  assert.equal(s.snapshot().mapId, 900);
  assert.equal(s.snapshot().covered, true, 'loader reservation still renders the old covered room');
  s.tick();
  assert.equal(s.snapshot().mapId, 5);
  assert.equal(s.snapshot().covered, false, 'loadResource clears the destination latch');
});

test('Pack1 CoverIn and BlindIn clear the same-map latch set by completed CoverOut', () => {
  for (const reveal of ['2d0100', '2901']) {
    const { session: s } = make(`2d6500${reveal}1c`);
    s.tick(); s.tick();
    assert.equal(s.snapshot().covered, true);
    s.tick();
    assert.equal(s.snapshot().wait, 'mapEffect');
    assert.equal(s.snapshot().mapEffect.counter, 1);
    assert.equal(s.snapshot().covered, false, 'inward setter reveals the map immediately');
    s.tick(); s.tick();
    assert.equal(s.snapshot().covered, false, 'inward completion preserves the cleared latch');
  }
});

test('Pack1 flash preserves both cover latch values on normal and active-skip completion', () => {
  for (const covered of [false, true]) for (const skip of [false, true]) {
    const { session: s } = make(`${covered ? '2d6500' : ''}30011c`);
    if (covered) { s.tick(); s.tick(); s.tick(); }
    assert.equal(s.snapshot().mapEffect.kind, 'flash');
    assert.equal(s.snapshot().covered, covered);
    s.drainEffects();
    if (skip) s.setSkipEvent(true);
    s.tick();
    if (!skip) s.tick();
    assert.equal(s.snapshot().mapEffect, null);
    assert.equal(s.snapshot().covered, covered);
    assert.equal(s.drainEffects().filter(e => e.type === 'mapFxDone').length, 1);
  }
});

test('other packs retain their existing completion and skip behavior', () => {
  for (const pack of [ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK]) {
    for (const skip of [false, true]) for (const covered of [false, true]) {
      const { session: s } = make('2d6500');
      // Share the existing map-effect execution seam without using another pack's opcode grammar.
      s.gamePack = pack;
      s.game.covered = covered;
      s.mapFx.counter = 0;
      let pumped = 0;
      s.pump = () => { pumped++; s.wait = null; s.skipping = false; };
      s.drainEffects();
      if (skip) { s.setSkipEvent(true); s.tickSkipping(); } else s.progressMapFx();
      assert.equal(s.snapshot().covered, covered, `pack ${pack.id}, skip ${skip}`);
      assert.equal(s.mapFx, null);
      assert.equal(pumped, skip ? 2 : 1,
        'other packs retain their post-skip tickNormal continuation as well as completion');
      assert.equal(s.drainEffects().filter(e => e.type === 'mapFxDone').length, 1);
    }
  }
});
