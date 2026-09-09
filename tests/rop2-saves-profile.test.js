/** RoP2 profile SAVE ROUND-TRIP — the session-owned option state (vm-rop2.js).
 *
 * Proves the RoP1-5-vs-RoP2-7 defect stays fixed at the exact failing seam:
 * `saveProfile` -> `persistRoP2Profile` -> `session.exportProfile()` must
 * yield SEVEN options + the 4-byte bank `encodeOptionSave` requires, the
 * bytes decode back to the same values, and a continue (adapter loadProfile
 * -> session importRoP2Profile) restores them. RoP1's 5-option shape is
 * pinned unchanged (shared profile.js/vm.js are never touched by this job).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { GameSession } from '../src/game/vm.js';
import { createProfile, DEFAULT_OPTIONS } from '../src/game/profile.js';
import {
  encodeOptionSave,
  decodeOptionSave,
  OPTION_SAVE_BYTES,
} from '../src/game/rop2/saves.js';
import { createRoP2SavesAdapter } from '../src/ui/rop2/host/saves.js';

function freshRoP2() {
  return new RoP2GameSession({ maps: [], sprites: [], gamePack: ROP2_PACK, clearCount: 0 });
}

function fakeStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

/* ------------------------------------------------------- export shape ---- */

test('RoP2 session exports SEVEN options + 4-byte bank (OptMenu_saveFile @0x466b0 cmp r3,#7)', () => {
  const session = freshRoP2();
  // 8-byte _iOptionSel RAM mirror boots at OptMenu_setFirst @0x4681c defaults.
  assert.deepEqual(session.getRoP2Options(), [1, 1, 1, 4, 0, 1, 0, 0]);
  const exported = session.exportProfile();
  assert.deepEqual(exported.options, [1, 1, 1, 4, 0, 1, 0]);
  assert.deepEqual(exported.endings, [0, 0, 0, 0]);
  // The exact seam that threw RangeError `got 5` now encodes cleanly.
  const bytes = encodeOptionSave(exported);
  assert.equal(bytes.length, OPTION_SAVE_BYTES);
});

/* -------------------------------------------------- encode -> decode ----- */

test('saved profile encodes to the 12-byte "sob" and decodes back identically', () => {
  const session = freshRoP2();
  session.setRoP2Options([0, 0, 1, 2, 1, 0, 1, 0]);
  const exported = { ...session.exportProfile(), endings: [1, 0, 4, 0] };
  const bytes = encodeOptionSave(exported);
  assert.deepEqual(Array.from(bytes.subarray(0, 7)), [0, 0, 1, 2, 1, 0, 1]);
  assert.deepEqual(Array.from(bytes.subarray(7, 11)), [1, 0, 4, 0]);
  assert.equal(bytes[11], 0); // _iDidAgreeSmsCnt: EXCLUDED consent, always 0
  const decoded = decodeOptionSave(bytes);
  assert.deepEqual(decoded.options, exported.options);
  assert.deepEqual(decoded.endings, exported.endings);
  assert.equal(decoded.smsAgreeCount, 0);
});

/* ------------------------------------------------- continue restores ---- */

test('continue restores options + endings into a fresh session (importRoP2Profile)', () => {
  const session = freshRoP2();
  session.setRoP2Options([0, 0, 1, 2, 1, 0, 1, 0]);
  const saved = { ...session.exportProfile(), endings: [1, 0, 4, 0] }; // bits 0 + 18
  const bytes = encodeOptionSave(saved);
  const decoded = decodeOptionSave(bytes);

  const next = freshRoP2();
  next.setRoP2Options([1, 1, 1, 4, 0, 1, 0, 0]);
  const installed = next.importRoP2Profile(decoded);
  assert.deepEqual(installed.options, [0, 0, 1, 2, 1, 0, 1]);
  assert.deepEqual(next.getRoP2Options(), [0, 0, 1, 2, 1, 0, 1, 0]); // row 7 RAM-only stays 0
  assert.equal(next.hasEnding(0), true);
  assert.equal(next.hasEnding(18), true);
  assert.equal(next.hasEnding(7), false);
  // [round-2 item 7] The read REPLACES the bank: OptMenu_ReadFile copies the
  // 4 stored bytes over _switchEnd (`mov r2,#4; add r1,r4,#7; ldr r0,
  // _switchEnd; bl memcpy` @0x46928-0x46938) — a RAM-only unlock absent
  // from the file does not survive (was a bits-on merge).
  const older = freshRoP2();
  older.execute({ id: 0, pc: 0, instructions: [] }, { opcode: 70, operands: Uint8Array.from([5]), offset: 0 });
  const replaced = older.importRoP2Profile(decoded);
  assert.equal(older.hasEnding(5), false, 'memcpy replaces: RAM-only ending 5 is gone');
  assert.equal(older.hasEnding(0), true);
  assert.deepEqual(older.exportProfile().endings, [1, 0, 4, 0], 'bank == the stored 4 bytes');
  assert.deepEqual(replaced.endingsRemoved, [5]);
});

test('corrupt persisted options fail closed (never silently stored)', () => {
  const session = freshRoP2();
  assert.throws(() => session.importRoP2Profile({ options: [0, 0, 1, 9, 1, 0, 1], endings: [0, 0, 0, 0] }), /outside/);
  assert.throws(() => session.importRoP2Profile({ options: [1, 1, 1, 4, 0], endings: [0, 0, 0] }), /SEVEN/);
  assert.deepEqual(session.getRoP2Options(), [1, 1, 1, 4, 0, 1, 0, 0], 'a rejected import mutates nothing');
});

/* ------------------------------------------- adapter save/continue ----- */

test('saves-adapter saveProfile -> loadProfile -> import round trip (the menu save seam)', () => {
  const session = freshRoP2();
  session.setRoP2Options([0, 1, 0, 3, 1, 1, 0, 0]);
  const published = {};
  const storage = fakeStorage();
  const adapter = createRoP2SavesAdapter({
    storage,
    publish: (k, v) => { published[k] = String(v); },
    session: { saveProfileState: () => session.exportProfile() },
  });
  assert.equal(adapter.saveProfile(), true, 'the save-row write succeeds');
  assert.equal(published.rop2SaveError, undefined, `no save error (got ${published.rop2SaveError})`);
  assert.deepEqual(published.rop2SaveProfile, '0,0,0,0');

  const loaded = adapter.loadProfile();
  assert.equal(loaded.via, 'profile');
  const next = freshRoP2();
  next.importRoP2Profile(loaded);
  assert.deepEqual(next.getRoP2Options(), [0, 1, 0, 3, 1, 1, 0, 0]);
});

/* ---------------------------------------------- RoP1 format pinned ------ */

test('RoP1 profile/save shape is untouched: 5 options, 3-byte bank', () => {
  assert.equal(DEFAULT_OPTIONS.length, 5);
  assert.deepEqual(createProfile().options, [...DEFAULT_OPTIONS]);
  const rop1 = new GameSession({ maps: [], sprites: [] });
  assert.equal(rop1.exportProfile().options.length, 5);
  assert.equal(rop1.exportProfile().endings.length, 3);
  // The codec still fails closed on the RoP1 shape (no silent widening).
  assert.throws(() => encodeOptionSave({ options: [1, 1, 1, 4, 0], endings: [0, 0, 0] }), /SEVEN/);
});
