import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { ROP1_PACK, ROP2_PACK, ROP3_PACK, ROP4_PACK } from '../src/game/registry.js';
import { readRoomEffectContract } from '../tools/rop-audit/rop1-room-effects-fast-audit.mjs';

const map = (id, entry = '') => ({
  id, imageId: 0, doors: [],
  conditions: { chunks: [{ id: 0, hex: '01' }] },
  functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: entry }] },
  strings: { entries: [] },
});
const make = (gamePack) => new GameSession({
  mapsJson: { maps: [map(900), map(901, '0501')] },
  spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } }, gamePack,
});

test('original RoP1 loader zeroes the exact byte used by its flashlight setter', () => {
  const path = new URL('../.analysis/rop4/native/libroomofprey1.arm32', import.meta.url);
  const { native } = readRoomEffectContract(readFileSync(path));
  assert.equal(native.read(0x4e540, 4).readUInt32LE(), 0xe5c3004e); // strb r0,[r3,#0x4e]
  assert.equal(native.read(0x50920, 4).readUInt32LE(), 0xe3a05000); // mov r5,#0
  assert.equal(native.read(0x50928, 4).readUInt32LE(), 0xe5c2504e); // strb r5,[r2,#0x4e]
});

test('pack1 default and explicit contexts clear stale flashlight before entry C0', () => {
  for (const pack of [undefined, ROP1_PACK]) {
    const s = make(pack);
    s.game.flashlight = true;
    s.enterMap(900);
    assert.equal(s.snapshot().flashlight, false);
    s.game.flashlight = true;
    s.enterMap(900);
    assert.equal(s.snapshot().flashlight, false, 'same-map reload also resets the loader byte');
    s.enterMap(901);
    assert.equal(s.snapshot().flashlight, true, 'destination C0 opcode5 can enable its own light');
    s.enterMap(900);
    assert.equal(s.snapshot().flashlight, false, 'light from the previous C0 does not leak');
  }
});

test('unreviewed other-pack loader contracts retain their prior flashlight value', () => {
  for (const pack of [ROP2_PACK, ROP3_PACK, ROP4_PACK]) {
    const s = make(pack);
    // The test isolates the shared loader; synthetic RoP1 C0 opcodes are
    // deliberately not sent to the other packs bytecode decoders.
    s.evaluateAndQueue = () => [];
    s.pump = () => {};
    for (const value of [true, false]) {
      s.game.flashlight = value;
      s.enterMap(900);
      assert.equal(s.snapshot().flashlight, value, `pack ${pack.id}`);
    }
  }
});
