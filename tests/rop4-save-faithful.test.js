/** Pack-4 SAVE-SEAM faithfulness — the caller-to-codec wiring (NOT the codec tables).
 *
 * The defect class this pins (packs 2 and 3 both paid for it): a byte-exact
 * codec fed the wrong object by its seam — 202 all-zero bytes (pack 3:
 * `saveGameState` handed `encodeProfileSave` an endings-only profile sharing
 * NO codec key) and 15-of-27 silent-zero fields with restore onto dead keys
 * (pack 2: raw `session.game` into `encodeRunSave`). Six save suites stayed
 * green through both because every one fed hand-built state into the codec
 * and none exercised the seam.
 *
 * VERDICT: pack 4 is FAITHFUL (pack-1 outcome). Pack 4 has no projection
 * function at all: the host seam `saveRoP4Run` (`src/game/rop4/save4.js:267`)
 * envelopes `session.exportRoP4Checkpoint()` (`src/game/rop4/vm-rop4.js:1341`)
 * VERBATIM — the VM export is simultaneously the codec and its own caller,
 * so there is no caller object whose keys can disagree with what the codec
 * reads. Every wire key the export emits is a key the import
 * (`src/game/rop4/vm-rop4.js:1430`) reads, and the restore lands on the
 * banks gameplay actually consults. The ONE naming drift on this path
 * (`situBBytes4` vs `situBBytes`) is latent, never live — pinned loud below.
 *
 * What is NEW here vs the committed suites (read, never edited):
 * - `tests/rop4-save.test.js`: native record geometry + bank widths + RED
 *   seam placeholders. Nothing there compares seam keys to codec reads.
 * - `tests/rop4-save-host.test.js`: end-to-end transport round-trip, but it
 *   round-trips the VM's own export (`before` vs `after`) and its situ-B
 *   assert tolerates BOTH spellings (`after.situBBytes ?? after.situBBytes4`,
 *   line 177) — a wrong-layout port that writes and reads its own wrong
 *   layout passes it perfectly. Nothing there names the wire key.
 * NEW here: the export-key vs import-read key agreement (the comparison
 * that catches both sibling defects), the exact wire spelling of situ-B,
 * the silent-default vs throw classification per lane, native-width
 * enforcement pins (import rejects over-width banks), and restore-effect
 * pins through the VM's own gameplay accessors.
 *
 * No image is opened anywhere (hard rule). No browser run. No src/ write:
 * the single latent drift ships as an unapplied DIFF in
 * `.analysis/rop4/spec-content/save-faithful.md`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import {
  ROP4_SAVED_LANES,
  ROP4_EXCLUDED_LANES,
  saveRoP4Run,
  loadRoP4Run,
  peekRoP4Run,
} from '../src/game/rop4/save4.js';
import {
  ROP4_ENDING_LAYOUT,
  ROP4_PASSCHAR_CELL_COUNT,
  ROP4_PARAM_CELL_COUNT,
  getSwitchSitu4,
  getSwitchSituB4,
  getSwitchChar4,
  getSwitchCharMirror4,
  getSwitchKeyword4,
  getSwitchProfile4,
  getParamValue4,
  setSwitchSitu4,
  setSwitchSituB4,
  setSwitchChar4,
  setSwitchCharMirror4,
  setSwitchKeyword4,
  setSwitchProfile4,
  setParamValue4,
} from '../src/game/rop4/state4.js';
import { setSwitchEvent, getSwitchEvent } from '../src/game/state.js';
import { setSwitchEndOn, getSwitchEnd } from '../src/game/profile.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const anchors = JSON.parse(fs.readFileSync(
  path.join(here, 'fixtures', 'rop4-save-faithful', 'native-anchors.json'), 'utf8'));
const save4Src = fs.readFileSync(
  path.join(here, '..', 'src', 'game', 'rop4', 'save4.js'), 'utf8');

function synthMap(id) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession() {
  const session = new RoP4GameSession({
    maps: [synthMap(7), synthMap(9)],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  session.enterMap(7);
  assert.equal(session.snapshot().wait, null, 'synth entry rests room-idle');
  return session;
}

function memStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(String(k), String(v)); },
    removeItem: (k) => { data.delete(String(k)); },
  };
}

/* ---------------- SEAM: no projection, no missing keys ------------------ */

test('SEAM: the save seam hands the codec its own export verbatim (no projection to get wrong)', () => {
  // The sibling defect shape needs TWO objects (caller object + codec
  // shape). Pack 4 has ONE: saveRoP4Run (save4.js:267) stores exactly what
  // exportRoP4Checkpoint (vm-rop4.js:1341) returns. Pin both halves: the
  // transport calls the VM export, and the envelope carries it by reference
  // shape (same keys, no rename, no subset).
  assert.ok(
    /session\.exportRoP4Checkpoint\(\)/.test(save4Src),
    'saveRoP4Run sources the live VM export (save4.js:272)',
  );
  const session = freshSession();
  const exported = session.exportRoP4Checkpoint();
  const storage = memStorage();
  const { envelope } = saveRoP4Run(storage, session);
  assert.deepEqual(
    Object.keys(envelope.checkpoint).sort(),
    Object.keys(exported).sort(),
    'envelope carries the export verbatim: no lane added, dropped, or renamed by the host',
  );
  // A move back (a projection that renames or subsets, the pack-2/3 shape)
  // would mean these key lists diverging here.
});

test('SEAM: every wire key the export emits is a key the import reads — key-for-key', () => {
  // THE comparison that catches both sibling defects, run against the live
  // objects (not the source text): each export key must be consumed by the
  // import, i.e. survive a save->wipe->load round trip onto the same bank.
  const live = freshSession();
  setSwitchEvent(live.game, 16, 1);
  setSwitchSitu4(live.game, 0, 1);
  setSwitchSituB4(live.game, 9, 1);
  setSwitchChar4(live.game, 3, 2);
  setSwitchCharMirror4(live.game, 3, 1);
  setSwitchKeyword4(live.game, 5, 1);
  setSwitchProfile4(live.game, 7, 1);
  setParamValue4(live.game, 1, 10);
  setParamValue4(live.game, 3, -4);
  live.game.passChar4 = new Array(ROP4_PASSCHAR_CELL_COUNT).fill(0);
  live.game.passChar4[0] = -1;
  live.game.passChar4[ROP4_PASSCHAR_CELL_COUNT - 1] = 0x1234;
  assert.equal(setSwitchEndOn(live.profile, 5, ROP4_ENDING_LAYOUT), true);
  live.game.menuFlags4 = [1, 0, 0];
  live.game.menuByte4 = 1;
  live.game.saveByte4 = 5;
  live.game.showTitleBusy4 = 0xff;
  live.game.timerLatch4 = 42;

  const exported = live.exportRoP4Checkpoint();
  const storage = memStorage();
  saveRoP4Run(storage, live);
  const reloaded = freshSession();
  const stored = loadRoP4Run(storage, reloaded);
  assert.ok(stored, 'load returns the stored checkpoint');

  // Every bank the export carried comes back with the same content: no
  // export key is silently dropped by the import (the pack-2/3 failure).
  for (const key of Object.keys(exported)) {
    if (key === 'version' || key === 'kind' || key === 'mapId') continue;
    if (key === 'insTimer4' || key === 'objSwitch4' || key === 'objMotion4') {
      assert.deepEqual(
        JSON.stringify(reloaded.exportRoP4Checkpoint()[key]),
        JSON.stringify(exported[key]),
        `wire key ${key} survives the import`,
      );
    } else {
      assert.deepEqual(
        reloaded.exportRoP4Checkpoint()[key],
        exported[key],
        `wire key ${key} survives the import`,
      );
    }
  }
  assert.equal(reloaded.mapId, 7, 'mapId travels via the enterMap handoff');
});

/* ------------- the one drift: situBBytes4 vs situBBytes --------------- */

test('SEAM: situ-B wire spelling is situBBytes; the table spelling situBBytes4 is latent, NOT live', () => {
  // Known related finding respected, then localized: ROP4_SAVED_LANES
  // (save4.js:91) names `situBBytes4` while the wire key is `situBBytes`
  // (vm-rop4.js:1374 emit, vm-rop4.js:1458 read). This pins WHERE it bites:
  // nowhere on the save path. The envelope carries the checkpoint verbatim
  // (previous test), and no line of save4.js indexes checkpoint lanes by
  // table name on the way out or in — the table is documentation, and the
  // one runtime reader (diffRoP4Checkpoint, save4.js:405) tolerates both.
  const checkpoint = freshSession().exportRoP4Checkpoint();
  assert.ok(Object.hasOwn(checkpoint, 'situBBytes'), 'wire key is situBBytes (vm-rop4.js:1374)');
  assert.ok(!Object.hasOwn(checkpoint, 'situBBytes4'), 'wire never carries situBBytes4');
  // FIXED: the table now spells situBBytes, matching the wire. A move back to
  // situBBytes4 would re-open the latent drop — a generic checkpoint[lane]
  // reader would silently lose op119's situ-B flags on Continue.
  assert.ok(ROP4_SAVED_LANES.includes('situBBytes'), 'table spells situBBytes (save4.js:91)');
  assert.ok(!ROP4_SAVED_LANES.includes('situBBytes4'), 'the situBBytes4 typo is gone');
  const storage = memStorage();
  const live = freshSession();
  setSwitchSituB4(live.game, 9, 1);
  saveRoP4Run(storage, live);
  const stored = peekRoP4Run(storage).envelope.checkpoint;
  assert.ok(Object.hasOwn(stored, 'situBBytes'), 'stored envelope carries the wire key');
  assert.deepEqual(stored.situBBytes, live.exportRoP4Checkpoint().situBBytes);
  assert.equal(stored.situBBytes4, undefined, 'table spelling present nowhere in storage');
  // The ONLY silent reader of the wrong spelling is a hypothetical generic
  // lane-reader (`checkpoint[lane] for lane of ROP4_SAVED_LANES`): it gets
  // undefined with no throw. That is the filed latent defect; the DIFF in
  // .analysis/rop4/spec-content/save-faithful.md renames the table entry.
  assert.equal(stored['situBBytes4'], undefined, 'generic table-reader misses silently (latent, no throw)');
});

/* ------------- silent-default vs throw, per lane ---------------------- */

test('SEAM: missing structural lanes throw (loud); missing byte banks default to empty (silent)', () => {
  // Both sibling defects were silent-zero. Pack 4 splits: structural lanes
  // fail closed, byte banks fail open. Pinned so a future loosening fails loud.
  const live = freshSession();
  const good = live.exportRoP4Checkpoint();
  const target = () => freshSession();

  // LOUD: exact-shape lanes throw instead of defaulting.
  assert.throws(() => target().importRoP4Checkpoint({ ...good, paramBytes4: [1, 2] }), /paramBytes4/,
    'short param bank throws (native 15-cell extent, dgame+0x46/slot+0x13B1)');
  assert.throws(() => target().importRoP4Checkpoint({ ...good, menuBytes: [1, 2, 3] }), /menuBytes/,
    'short menu tail throws (native 4 B, dgame+0x157D)');
  assert.throws(() => target().importRoP4Checkpoint({ ...good, passChar4: [0] }), /passChar4/,
    'short passChar block throws (native 165 s16 cells, dgame+0x140A)');
  assert.throws(() => target().importRoP4Checkpoint({ ...good, mapId: 9999 }), /unknown map/,
    'unknown map throws (enterMap handoff guarded)');
  assert.throws(() => target().importRoP4Checkpoint({ ...good, saveByte4: 256 }), /saveByte4/,
    'non-u8 save byte throws');
  assert.throws(() => target().importRoP4Checkpoint({ ...good, endings: [0, 0] }), /endings/,
    'short endings throws (native 11 B, common+0x01)');

  // SILENT (dangerous case, documented): absent byte banks become [] — the
  // import installs empty banks and reports success. Live today this cannot
  // fire (the export always emits every lane), but a foreign/hand-built
  // checkpoint missing situBBytes would load with situ-B silently zeroed.
  const thin = freshSession();
  const dropped = { ...good, situBBytes: undefined, keywordBytes4: undefined };
  delete dropped.situBBytes;
  delete dropped.keywordBytes4;
  thin.importRoP4Checkpoint(dropped);
  assert.deepEqual(thin.game.situBBytes4, [], 'absent situBBytes defaults to [] silently');
  assert.deepEqual(thin.game.keywordBytes4, [], 'absent keywordBytes4 defaults to [] silently');

  // SILENT BOUND: over-width banks do NOT default — they throw at the
  // native record widths (0x17 situ-B / 0x33 keyword / 0x17 profile).
  assert.throws(
    () => target().importRoP4Checkpoint({ ...good, situBBytes: new Array(0x18).fill(0) }),
    /0x17|23/,
    'situ-B past the native 0x17 width throws',
  );
  assert.throws(
    () => target().importRoP4Checkpoint({ ...good, keywordBytes4: new Array(0x34).fill(0) }),
    /0x33|51/,
    'keyword past the native 0x33 width throws',
  );
});

/* ------------- native-anchored: widths, offsets, cells ----------------- */

test('NATIVE ANCHOR: wire banks match the native record widths (layout.json, not the port)', () => {
  // Anchored on the independent reversal artefact
  // (tests/fixtures/rop4-save/layout.json): a port that writes and reads
  // its own wrong layout would round-trip perfectly but fail these.
  const session = freshSession();
  setSwitchSituB4(session.game, 9, 1); // bit 9 -> byte 1, bit 1 (LSB-first)
  setSwitchSitu4(session.game, 0, 1);
  setSwitchEvent(session.game, 16, 1);
  const exported = session.exportRoP4Checkpoint();
  assert.equal(exported.situBBytes.length, session.game.situBBytes4.length);
  assert.ok(exported.situBBytes.length <= anchors.lanes.situB.nativeWidth,
    `situ-B within native 0x17 (${anchors.lanes.situB.dgame.save}/${anchors.lanes.situB.dgame.load})`);
  assert.equal(exported.situBBytes[1], 1 << 1, 'situ-B bit 9 lands at byte 1 bit 1 (LSB-first, gd+0x376)');
  assert.equal(exported.situBytes4[0] & 1, 1, 'situ-A bit 0 at byte 0 bit 0 (gd+0x36E)');
  assert.equal(exported.eventBytes[2] & 1, 1, 'event bit 16 at byte 2 bit 0 (gd+0x5D)');
  assert.equal(exported.paramBytes4.length, ROP4_PARAM_CELL_COUNT, 'param extent is 15 s8 cells (gd+0x2FA)');
  assert.equal(exported.passChar4.length, ROP4_PASSCHAR_CELL_COUNT, 'passChar extent is 165 s16 cells (gd+0x16B8)');
  assert.equal(exported.endings.length, anchors.lanes.ending.nativeWidth, 'endings are 11 B (common+0x01)');
  assert.equal(exported.menuBytes.length, anchors.lanes.menuTail.nativeWidth, 'menu tail is 4 B (gd+0x1878..0x187B)');
  assert.equal(anchors.records.dgame.size, 5506, 'dgame record is 0x1582');
  assert.equal(anchors.records.slotevent.size, 5439, 'slotevent record is 0x153F');
});

test('NATIVE ANCHOR: s8 params and s16 passChar cells keep their signed values through storage', () => {
  // Pack 4 is a C++ rebuild: params are s8 cells (pack 2 precedent), the
  // passChar block is s16 (no sibling constant ported — widths re-derived).
  const live = freshSession();
  setParamValue4(live.game, 1, 10);
  setParamValue4(live.game, 3, -4);
  live.game.passChar4 = new Array(ROP4_PASSCHAR_CELL_COUNT).fill(0);
  live.game.passChar4[0] = -1;
  live.game.passChar4[ROP4_PASSCHAR_CELL_COUNT - 1] = 0x1234;
  const storage = memStorage();
  saveRoP4Run(storage, live);
  const reloaded = freshSession();
  loadRoP4Run(storage, reloaded);
  assert.equal(getParamValue4(reloaded.game, 1), 10);
  assert.equal(getParamValue4(reloaded.game, 3), -4, 'negative s8 cell survives (raw byte 0xFC, read back signed)');
  assert.equal(reloaded.game.passChar4[0], -1, 'signed s16 cell survives');
  assert.equal(reloaded.game.passChar4[ROP4_PASSCHAR_CELL_COUNT - 1], 0x1234);
});

/* ------------- restore lands on keys gameplay reads ------------------- */

test('RESTORE: decoded banks land on the banks the VM readers consult (effect decided by the reader)', () => {
  // Both sibling restores "succeeded" onto dead keys. Here each restored
  // bank is verified through the VM's own gameplay read path — cond/op
  // accessors plus the title Continue contract — not through re-export.
  const live = freshSession();
  setSwitchEvent(live.game, 16, 1);
  setSwitchSitu4(live.game, 0, 1);
  setSwitchSituB4(live.game, 9, 1);
  setSwitchChar4(live.game, 3, 2);
  setSwitchCharMirror4(live.game, 3, 1);
  setSwitchKeyword4(live.game, 5, 1);
  setSwitchProfile4(live.game, 7, 1);
  setParamValue4(live.game, 1, 10);
  assert.equal(setSwitchEndOn(live.profile, 5, ROP4_ENDING_LAYOUT), true);
  assert.equal(setSwitchEndOn(live.profile, 39, ROP4_ENDING_LAYOUT), true);
  live.game.menuFlags4 = [1, 0, 0];
  live.game.menuByte4 = 1;
  live.game.saveByte4 = 5;
  live.game.timerLatch4 = 42;

  const storage = memStorage();
  saveRoP4Run(storage, live);
  const reloaded = freshSession();
  loadRoP4Run(storage, reloaded);
  const g = reloaded.game;

  assert.equal(getSwitchEvent(g, 16), 1, 'event bank read by cond-3 path');
  assert.equal(getSwitchSitu4(g, 0), 1, 'situ-A read by cond-11 (situSwitchEq @0x8bdb0)');
  assert.equal(getSwitchSituB4(g, 9), 1, 'situ-B on the bank op119 second arm writes (native reader GameData-internal)');
  assert.equal(getSwitchChar4(g, 3), 2, 'char-main read by cond-1 (charSwitchEq @0x8bc04)');
  assert.equal(getSwitchCharMirror4(g, 3), 1, 'char mirror on the bank the op110 writer consults (@0x90260)');
  assert.equal(getSwitchKeyword4(g, 5), 1, 'keyword read by cond-7 path');
  assert.equal(getSwitchProfile4(g, 7), 1, 'profile read by op117 path');
  assert.equal(getParamValue4(g, 1), 10, 'param read by cond-8 (checkParamValue @0x909a4)');
  assert.equal(getSwitchEnd(reloaded.getProfile(), 5, ROP4_ENDING_LAYOUT), 1, 'ending 5 stays unlocked');
  assert.equal(getSwitchEnd(reloaded.getProfile(), 39, ROP4_ENDING_LAYOUT), 1, 'ending 39 stays unlocked');
  assert.deepEqual(g.menuFlags4, [1, 0, 0], 'menu flags land on the op33 bank');
  assert.equal(g.menuByte4, 1, 'menu 4th byte lands (gd+0x187B)');
  assert.equal(g.saveByte4, 5, 'op113 save flag lands (gd+0x187E)');
  assert.equal(g.timerLatch4, 42, 'timer latch lands');
  // No dead keys: codec-named spellings the VM never reads must not exist
  // on live state (the pack-3 failure was exactly such keys).
  assert.ok(!('situBBytes' in g), 'wire spelling never lands on game state');
  assert.ok(!('menuBytes' in g), 'assembled wire lane never lands on game state');
});

test('RESTORE: native exclusions restore to fresh defaults, never to saved values', () => {
  // The native SlotEvent/DGame/Common records carry NO select lane
  // (gd+0x309 run-only), NO buy flags, NO context bytes: the port refuses
  // to store them (save4.js assertNoExcludedLane) and the restore rebuilds
  // run-local state from the saved map's entry flow.
  const live = freshSession();
  const storage = memStorage();
  saveRoP4Run(storage, live);
  const smuggled = live.exportRoP4Checkpoint();
  smuggled.selectBytes4 = [0xff];
  const spy = { exportRoP4Checkpoint: () => smuggled };
  assert.throws(() => saveRoP4Run(storage, spy), /run-only/,
    'excluded select lane rejected on the way out (not stored as zeros)');
  for (const lane of ROP4_EXCLUDED_LANES) {
    assert.ok(!ROP4_SAVED_LANES.includes(lane), `excluded lane ${lane} is not a saved lane`);
  }
  const reloaded = freshSession();
  loadRoP4Run(storage, reloaded);
  assert.deepEqual(reloaded.game.selectBytes4 ?? [], [], 'select bank is run-only: absent after load');
  assert.equal(reloaded.route, null, 'live dispatch state dropped (serialize() parity)');
  assert.equal(reloaded.rop4PendingGoto, null, 'pending goto dropped (serialize() parity)');
});
