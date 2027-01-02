/**
 * P4-A10 regression: the chosen episode part (`cGVar+6`) must survive
 * save -> Continue per slot, and the slot list must show each slot's own
 * part instead of leaking the live session's current part into every row.
 *
 * Native chain (independent ARM32 replay): `RunEpBuyEvent @0x88f3c` writes
 * `cGVar+6` (op22 at scene 48: part 0 / 1 / 2 selects EP1 / EP2 / EP3),
 * `FS_SaveDGameData @0x8ebb0..8ebc8` stores that byte at DGame `+0xb`, and
 * `FS_LoadDGameData @0x8d9c0..8d9c4` restores it. The port mirrors the byte
 * on `session.epBuyPart4`; the NewLoad list (`new-load.js`) already reads
 * DGame `+0xb` and renders `s8(byte) + 1`, so the saved byte is the
 * 0-based part verbatim (0 -> 1부, 1 -> 2부, 2 -> 3부).
 *
 * The checkpoint lane stays version 1: a legacy v1 checkpoint without
 * `cp.epBuyPart4` is the zero install (byte 0), unconditionally — never
 * the importing session's live value and never the list provider's level.
 * Byte conventions follow the owning seam: strict u8 at the VM
 * export/import boundary (RangeError, like every other u8 lane), and the
 * `& 0xff` header-byte masking of `slotHeaderBytes` at the device/list seam.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import {
  diffRoP4Checkpoint, loadRoP4Slot, ROP4_SAVED_LANES, rop4SlotKey, saveRoP4Slot,
} from '../../../src/packs/rop4/application/save.js';
import { RoP4GameSession } from '../../../src/packs/rop4/application/vm.js';
import { createRoP4Device } from '../../../src/packs/rop4/presentation/ui/device-facade.js';

const content = JSON.parse(fs.readFileSync(new URL('../../../public/assets4/content.json', import.meta.url), 'utf8'));
const encode = (s) => Uint8Array.from(Buffer.from(s, 'utf8'));

/* Synthetic idle maps (the `rop4-domain-p6` slot fixture shape): chunk 0
 * is op17 (width 0), so `enterMap` settles idle and the checkpoint export
 * gate passes without draining scripts. */
function synthMap(id) {
  return {
    id, imageId: 0, doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function sessionAt(mapId, epBuyPart4, { heroChar = 0 } = {}) {
  const session = new RoP4GameSession({
    maps: [synthMap(7), synthMap(9)], sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 }, clearCount: 0,
  });
  session.enterMap(mapId);
  // `RunEpBuyEvent` writes this cell directly (vm.js resolveEpisodeBuy4 /
  // the op22 bought arm); setting it is the same write the export reads.
  session.epBuyPart4 = epBuyPart4;
  session.game.heroChar = heroChar;
  return session;
}

function memStorage() {
  const entries = new Map();
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => { entries.set(key, String(value)); },
    removeItem: (key) => { entries.delete(key); },
  };
}

const cloneCp = (cp) => JSON.parse(JSON.stringify(cp));

/** The 0-based part byte at DGame +0xb of a device slot header. */
const slotLevel = (device, slot) => device.fs.loadSlotData(slot)[0xb];

test('exportRoP4Checkpoint carries session.epBuyPart4 (0/1/2) verbatim at version 1', () => {
  for (const part of [0, 1, 2]) {
    const cp = sessionAt(7, part).exportRoP4Checkpoint();
    assert.equal(cp.kind, 'room-checkpoint-rop4', `part ${part}: checkpoint kind preserved`);
    assert.equal(cp.version, 1, `part ${part}: checkpoint version stays 1`);
    assert.equal(cp.epBuyPart4, part, `part ${part}: exported byte is the live cGVar+6 mirror`);
  }
});

test('importRoP4Checkpoint restores 0/1/2 over a disagreeing live value, with zero drift', () => {
  for (const part of [0, 1, 2]) {
    const cp = sessionAt(7, part).exportRoP4Checkpoint();
    const target = sessionAt(9, (part + 1) % 3);
    assert.notEqual(target.epBuyPart4, part, `part ${part}: target starts on a different episode`);
    target.importRoP4Checkpoint(cloneCp(cp));
    assert.equal(target.epBuyPart4, part, `part ${part}: Continue restores the saved byte, not the live one`);
    const again = target.exportRoP4Checkpoint();
    assert.equal(again.epBuyPart4, part, `part ${part}: re-export keeps the restored byte`);
    assert.deepEqual(diffRoP4Checkpoint(cp, again), [], `part ${part}: no lane drift across save -> Continue`);
  }
});

test('legacy checkpoint without epBuyPart4 imports as the zero install (0), overwriting a live 2', () => {
  const legacy = cloneCp(sessionAt(7, 2).exportRoP4Checkpoint());
  delete legacy.epBuyPart4;
  assert.equal(legacy.version, 1, 'legacy record is still a version-1 checkpoint');
  const target = sessionAt(9, 2);
  target.importRoP4Checkpoint(legacy);
  assert.equal(target.epBuyPart4, 0, 'absent lane restores byte 0, never the importing session\'s live part');
  assert.equal(target.exportRoP4Checkpoint().epBuyPart4, 0, 're-export wears the zero install explicitly');
});

test('saved lanes / drift: epBuyPart4 is a saved lane and drift names only it', () => {
  assert.ok(ROP4_SAVED_LANES.includes('epBuyPart4'), 'epBuyPart4 is listed among the checkpoint lanes');
  const base = sessionAt(7, 1).exportRoP4Checkpoint();
  assert.deepEqual(diffRoP4Checkpoint(base, cloneCp(base)), [], 'identical checkpoints do not drift');
  for (const part of [0, 2]) {
    const other = cloneCp(base);
    other.epBuyPart4 = part;
    assert.deepEqual(diffRoP4Checkpoint(base, other), ['epBuyPart4'], `1 vs ${part}: drift names epBuyPart4 alone`);
  }
  const legacy = cloneCp(base);
  delete legacy.epBuyPart4;
  const zero = cloneCp(base);
  zero.epBuyPart4 = 0;
  assert.deepEqual(diffRoP4Checkpoint(legacy, zero), [], 'absent legacy lane compares as the zero install');
  assert.deepEqual(diffRoP4Checkpoint(zero, legacy), [], 'absent-as-zero is symmetric');
  assert.deepEqual(diffRoP4Checkpoint(legacy, base), ['epBuyPart4'], 'absent (0) vs saved 1 still drifts');
});

test('importRoP4Checkpoint rejects non-u8 epBuyPart4 values (RangeError) without assigning them', () => {
  const base = sessionAt(7, 1).exportRoP4Checkpoint();
  for (const bad of [-1, 256, 1.5, Number.NaN, Number.POSITIVE_INFINITY, '1', true]) {
    const cp = structuredClone(base);
    cp.epBuyPart4 = bad;
    const target = sessionAt(9, 2);
    assert.throws(() => target.importRoP4Checkpoint(cp), RangeError, `${String(bad)} is not a u8 episode byte`);
    assert.equal(target.epBuyPart4, 2, `${String(bad)}: rejected value never lands on the session`);
  }
});

test('exportRoP4Checkpoint rejects a non-u8 live epBuyPart4 (RangeError)', () => {
  for (const bad of [-1, 256, 1.5, Number.NaN, '2']) {
    const session = sessionAt(7, bad);
    assert.throws(() => session.exportRoP4Checkpoint(), RangeError, `${String(bad)} cannot be stored as a DGame byte`);
  }
});

/* ---------------- device slot list (createRoP4Device.loadSlotData) ---------------- */

const ROOM_BY_MAP = new Map([[7, 41], [9, 43]]);

/** Three real saves in one storage: slot0 = map7/part0, slot1 = map9/part1, slot2 = map7/part2. */
function populatedStorage() {
  const storage = memStorage();
  saveRoP4Slot(storage, sessionAt(7, 0, { heroChar: 4 }), { slot: 0 });
  saveRoP4Slot(storage, sessionAt(9, 1, { heroChar: 5 }), { slot: 1 });
  saveRoP4Slot(storage, sessionAt(7, 2, { heroChar: 6 }), { slot: 2 });
  return storage;
}

function deviceWithLevelProvider(storage, levelOfMap) {
  return createRoP4Device({
    storage, content, encode,
    headerOfMap: (mapId) => ({ room: ROOM_BY_MAP.get(mapId) ?? 0, level: levelOfMap(mapId) }),
    residentGame: () => null,
  });
}

function rewriteStoredCheckpoint(storage, slot, mutate) {
  const key = rop4SlotKey(slot);
  const envelope = JSON.parse(storage.getItem(key));
  mutate(envelope.checkpoint);
  storage.setItem(key, JSON.stringify(envelope));
}

test('loadSlotData shows each slot\'s own saved part, never the current-level provider\'s', () => {
  const storage = populatedStorage();
  // The checkpoints stored through the real export seam carry the bytes.
  for (const [slot, part] of [[0, 0], [1, 1], [2, 2]]) {
    assert.equal(JSON.parse(storage.getItem(rop4SlotKey(slot))).checkpoint.epBuyPart4, part, `slot ${slot} stored part`);
  }
  // Providers disagreeing with every slot they serve: per-map swapped, a
  // fresh boot (all 0), and a live EP3 session (all 2).
  const providers = [
    (mapId) => (mapId === 7 ? 1 : 2),
    () => 0,
    () => 2,
  ];
  const expectHeader = [[41, 4, 0], [43, 5, 1], [41, 6, 2]];
  for (const provider of providers) {
    const device = deviceWithLevelProvider(storage, provider);
    for (const slot of [2, 0, 1, 2, 1, 0]) {
      const buf = device.fs.loadSlotData(slot);
      assert.equal(buf.length, 0x46, `slot ${slot}: header is the 0x46 DGame record head`);
      const [room, hero, level] = expectHeader[slot];
      assert.deepEqual([buf[0] | (buf[1] << 8), buf[2], buf[0xb]], [room, hero, level],
        `slot ${slot}: room/hero from the save, level byte from the slot's own checkpoint`);
    }
  }
});

test('loadSlotData: an absent legacy cp.epBuyPart4 reads as byte 0 while sibling slots keep theirs', () => {
  const storage = populatedStorage();
  rewriteStoredCheckpoint(storage, 1, (cp) => { delete cp.epBuyPart4; });
  const device = deviceWithLevelProvider(storage, () => 2);
  assert.deepEqual([0, 1, 2].map((slot) => slotLevel(device, slot)), [0, 0, 2],
    'slot 1 legacy byte is the zero install (not the provider\'s 2); slots 0/2 unchanged');
});

test('loadSlotData masks out-of-range stored integers to the header byte (& 0xff)', () => {
  const storage = populatedStorage();
  rewriteStoredCheckpoint(storage, 0, (cp) => { cp.epBuyPart4 = -1; });
  rewriteStoredCheckpoint(storage, 1, (cp) => { cp.epBuyPart4 = 257; });
  rewriteStoredCheckpoint(storage, 2, (cp) => { cp.epBuyPart4 = 256; });
  const device = deviceWithLevelProvider(storage, () => 2);
  assert.deepEqual([0, 1, 2].map((slot) => slotLevel(device, slot)), [255, 1, 0],
    'the list byte is the stored integer masked to u8, slot by slot');
  assert.equal(device.fs.loadSlotData(1)[2], 5, 'hero byte survives an out-of-range episode byte');
});

test('Continue per slot via the save transport restores each slot\'s own part', () => {
  const storage = populatedStorage();
  for (const [slot, part] of [[0, 0], [1, 1], [2, 2]]) {
    const target = sessionAt(9, (part + 1) % 3);
    const loaded = loadRoP4Slot(storage, target, { slot });
    assert.equal(loaded.epBuyPart4, part, `slot ${slot}: transported checkpoint carries its part`);
    assert.equal(target.epBuyPart4, part, `slot ${slot}: Continue restores its part over the live one`);
    assert.equal(target.exportRoP4Checkpoint().epBuyPart4, part, `slot ${slot}: re-export keeps its part`);
  }
});
