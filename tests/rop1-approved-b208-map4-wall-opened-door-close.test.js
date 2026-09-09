/**
 * Approved ROP1-B208 (S02-X11): Map 4 (5층 / 창고) entry chunk 0 sets door 0
 * to the open state with COND 2 (EvtObject_SetDoorWH 0x39a20, operand <= 99),
 * and branches 2, 3 and 5 queue functions 2, 3 and 5, which all write the door
 * state with op 32 (EvtObject_SetDoorState 0x3a1f4): F2 -> 32(0) open, F3/F5
 * -> 32(100) closed. The wall-opened branch C11(28) -> F4 has no op 32 at all,
 * so re-entering or loading the room after the wall was cut open (bit 28) and
 * before the rod is fitted (bit 25) leaves the closed shutter rendered open
 * while event 3 still answers that it is firmly closed.
 *
 * Native evidence: VFS map 4 function 4 (0x29984, 21040400210401002f00051c)
 * has no opcode 32; functions 3 (0x29976, 210404002104010020642f00051c) and
 * 5 (0x29990, 2f000520641c) contain 20 64. The port (pack 1 only) inserts
 * 20 64 before the shipped fade 2f 00 at byte offset 8 and declares it in
 * APPROVED_CORRECTED_INSTRUCTION_SITES.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { setSwitchEvent } from '../src/game/state.js';
import { ROP1_PACK } from '../src/game/registry.js';

const root = new URL('..', import.meta.url);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const record of manifest.records) {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name || '');
  if (!match) continue;
  const first = (record.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(match[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

function drain(session, limit = 600) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

function openWallSession({ switches = [22, 24, 27, 28] } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  session.loadMap(4);
  drain(session);
  return session;
}

function mapsWithFunctionChunk(funcId, mutate) {
  const maps = JSON.parse(JSON.stringify(mapsJson));
  const map = maps.maps.find((entry) => entry.id === 4);
  const chunk = map.functions.chunks.find((entry) => entry.id === funcId);
  chunk.hex = mutate(Buffer.from(chunk.hex, 'hex')).toString('hex');
  return maps;
}

test('Approved ROP1-B208 (S02-X11): the wall-opened branch closes door 0 like its siblings', () => {
  const session = openWallSession();
  assert.equal(session.game.doors[0].state, 0, 'the closed shutter is in the closed state');

  // Sibling branches keep their shipped door commands.
  assert.equal(openWallSession({ switches: [22, 24, 27, 28, 25] }).game.doors[0].state, 0, 'rod branch F3 closes');
  assert.equal(openWallSession({ switches: [22] }).game.doors[0].state, 0, 'first-entry branch F5 closes');
  assert.equal(openWallSession({ switches: [26] }).game.doors[0].state, 1, 'opened-door branch F2 opens');

  // Leaving and returning (or loading in the room) recreates the state.
  session.loadMap(3);
  drain(session);
  session.loadMap(4);
  drain(session);
  assert.equal(session.game.doors[0].state, 0, 're-entry closes the shutter again');
});

test('Approved ROP1-B208 (S02-X11): the inserted op 32(100) sits before the shipped fade', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  const map = session.mapsById.get(4);
  const fn = session.decodeFunction(map, 4);
  assert.deepEqual(fn.map((ins) => [ins.offset, ins.opcode, Array.from(ins.operands)]), [
    [0, 33, [4, 4, 0]],
    [4, 33, [4, 1, 0]],
    [8, 32, [100]],
    [8, 47, [0, 5]],
    [11, 28, []],
  ]);
});

test('Approved ROP1-B208 (S02-X11): packs 2-6 and a non-matching function keep the shipped stream', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 4);
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const fn = session.decodeFunction(map, 4);
    assert.equal(fn.length, 4, `pack ${id} keeps four shipped instructions`);
    assert.equal(fn.some((ins) => ins.opcode === 32), false, `pack ${id} inserts nothing`);
  }

  const mutations = [
    ['prepended opcode 0x1d', (bytes) => Buffer.concat([Buffer.from([0x1d]), bytes])],
    ['fade width operand', (bytes) => {
      const edited = Buffer.from(bytes);
      assert.equal(edited[9], 0x00, 'shipped fade width operand');
      edited[9] = 0x01;
      return edited;
    }],
  ];
  for (const [label, mutate] of mutations) {
    const session = new GameSession({ mapsJson: mapsWithFunctionChunk(4, mutate), spritesJson });
    const fn = session.decodeFunction(session.mapsById.get(4), 4);
    assert.equal(fn.some((ins) => ins.opcode === 32), false, `fn 4 ${label}: no inserted door close`);
  }
});
