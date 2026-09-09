/**
 * Approved ROP1-B172 (S02-V02): Map 22 (3층 / 계단) event 0 (room entry after
 * Minigame 4) — the APK encodes two consecutive top-level 0xFF tables:
 * table 0 `ff 01 05 f3 6c ff ff 00` (COND 11(108) -> fn 0) and table 1
 * `ff 04 ... f3 67 ff ff 01 f3 62 ff ff 02 f7 01 03 04`. Event 0 therefore
 * queues [fn 0, fn 2] on every cycle: the cycle >= 1 arm COND 7(1) -> fn 25
 * (orphaned event 10, VFS 0x4a194) is unreachable, and fn 2 adds a second
 * fadeStart and a room-title banner. Both fn 0 and fn 25 also end with
 * opcode 32 operand 0 (door[0].state = 1, EventMgr_setObjScript 0x38510 ->
 * EvtObject_SetDoorState 0x3a1f4), masked only by fn 2's op 32(100).
 *
 * The port merges the two tables into one branch table headed by
 * COND 7(1) & COND 11(108) -> fn 25 and COND 11(108) -> fn 0, and normalizes
 * the trailing op 32 operand to 100 in Map 22 functions 0 and 25.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { decodeFunctionChunk, parseConditionChunk } from '../src/game/script.js';
import { setSwitchEvent } from '../src/game/state.js';
import { ROP1_PACK } from '../src/game/registry.js';

const root = new URL('..', import.meta.url);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));

const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const r of manifest.records) {
  const m = /^mt\/_IMG_M_(\d+)$/.exec(r.name || '');
  if (!m) continue;
  const first = (r.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(m[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

function queueFor({ clearCount = 0, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, clearCount });
  const map = session.mapsById.get(22);
  session.mapId = 22;
  session.game.triggerType = 255;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 0);
  return session.evaluateAndQueue(map, chunk, 0).map((entry) => entry.id);
}

test('Approved ROP1-B172 (S02-V02): Map 22 entry queues one cycle arm, not [fn 0, fn 2]', () => {
  assert.deepEqual(queueFor({ clearCount: 1, switches: [108, 98] }), [25]);
  assert.deepEqual(queueFor({ clearCount: 2, switches: [108, 98] }), [25]);
  assert.deepEqual(queueFor({ clearCount: 0, switches: [108, 98] }), [0]);

  // Controls: the remaining arms keep the shipped 103/98/7/4 order.
  assert.deepEqual(queueFor({ clearCount: 0, switches: [103] }), [1]);
  assert.deepEqual(queueFor({ clearCount: 0, switches: [98] }), [2]);
  assert.deepEqual(queueFor({ clearCount: 1, switches: [] }), [3]);
  assert.deepEqual(queueFor({ clearCount: 0, switches: [] }), [4]);
});

test('Approved ROP1-B172 (S02-V02): Map 22 functions 0 and 25 write door[0].state = 0', () => {
  const session = new GameSession({ mapsJson, spritesJson });
  const map = session.mapsById.get(22);
  for (const funcId of [0, 25]) {
    const instructions = session.decodeFunction(map, funcId);
    const last = instructions.at(-1);
    assert.equal(last.opcode, 32);
    assert.deepEqual(Array.from(last.operands), [100], `fn ${funcId} trailing op 32 writes state 0`);
  }
  // Other functions and other packs keep their shipped opcode 32 operands.
  assert.deepEqual(Array.from(session.decodeFunction(map, 1).at(-1).operands), []);
  assert.equal(session.decodeFunction(map, 1).at(-1).opcode, 28);
  for (const id of [2, 3, 4, 5, 6]) {
    const other = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const otherMap = other.mapsById.get(22);
    assert.deepEqual(Array.from(other.decodeFunction(otherMap, 0).at(-1).operands), [0], `pack ${id} keeps fn 0 raw`);
    assert.deepEqual(Array.from(other.decodeFunction(otherMap, 25).at(-1).operands), [0], `pack ${id} keeps fn 25 raw`);
  }
});

test('Approved ROP1-B172 (S02-V02): packs 2-6 and a non-matching table keep the shipped entry', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 22);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 0);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const nodes = session.loadConditionChunk(map, bytes, 0);
    const tables = nodes.filter((node) => node.kind === 'branch');
    assert.equal(tables.length, 2, `pack ${id} keeps both shipped tables`);
    assert.equal(tables[0].branches[0].at(-1).id, 0);
    assert.equal(tables[1].branches.length, 4);
  }

  const edited = Uint8Array.from(bytes);
  const at = edited.findIndex((byte, index) => byte === 0xf3 && edited[index + 1] === 0x6c
    && edited[index + 2] === 0xff && edited[index + 3] === 0xff && edited[index + 4] === 0x00);
  assert.ok(at > 0, 'table 0 COND 11(108) -> fn 0 bytes present');
  edited[at + 4] = 0x01;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const nodes = p1.loadConditionChunk(map, edited, 0);
  assert.equal(nodes.filter((node) => node.kind === 'branch').length, 2, 'non-matching tables are left untouched');

  const vmSrc = readFileSync(new URL('../src/game/vm.js', import.meta.url), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B172 \(S02-V02\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-V02/);
});

function drain(session, limit = 2000) {
  for (let n = 0; n < limit; n++) {
    const snap = session.snapshot();
    if (snap.status !== 'waiting') return;
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'select') session.respondSelect(0);
    else if (snap.wait === 'animation' || snap.wait === 'title') session.didRender();
    session.tick();
  }
  throw new Error('drain exceeded limit');
}

test('Approved ROP1-B172 (S02-V02): corrected entry ends in the APK [fn 0, fn 2] room state', () => {
  function roomState(session) {
    const s = session.snapshot();
    return {
      eventBytes: Array.from(session.game.eventBytes),
      underBytes: Array.from(session.game.underBytes),
      charBytes: Array.from(session.game.charBytes),
      doors: session.game.doors.map((door) => ({ state: door.state, w: door.w, h: door.h })),
      objPos: { ...session.game.objPos },
      objShow: { ...session.game.objShow },
      spriteMotions: { ...session.game.spriteMotions },
      bgm: s.bgm,
      cursor: s.cursor,
      zones: s.zones,
      inventory: Array.from(session.game.itemSlots),
    };
  }

  // Both sides drive the production loadMap -> enterMap -> chunk-0 path with
  // the same pre-entry state. The reference side replaces only the pack-1
  // condition loader with the raw shipped table, which queues the APK's
  // [fn 0, fn 2] pair; the corrected side uses the merged table.
  function enter(clearCount, raw) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
    if (raw) {
      session.loadConditionChunk = (map, bytes, chunkId) => parseConditionChunk(bytes,
        map.functions.chunks.length, { mapId: map.id, chunkId }, session.scriptGeometry);
    }
    setSwitchEvent(session.game, 98, 1);
    setSwitchEvent(session.game, 108, 1);
    session.loadMap(22);
    drain(session);
    return session;
  }

  for (const clearCount of [0, 1]) {
    const base = enter(clearCount, true);
    const corrected = enter(clearCount, false);
    assert.deepEqual(roomState(corrected), roomState(base), `cycle ${clearCount} durable room state matches`);
    const baseFades = base.effects.filter((effect) => effect.type === 'fadeStart');
    const correctedFades = corrected.effects.filter((effect) => effect.type === 'fadeStart');
    assert.equal(correctedFades.length, baseFades.length - 1, 'only the unintended second fade is gone');
    const baseTitles = base.effects.filter((effect) => effect.type === 'title');
    const correctedTitles = corrected.effects.filter((effect) => effect.type === 'title');
    assert.equal(baseTitles.length, 1, 'the APK entry shows the room-title banner');
    assert.equal(correctedTitles.length, 0, 'the port entry has no unintended room-title banner');
  }
});
