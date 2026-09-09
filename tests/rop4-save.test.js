/** RoP4 save-record reverse + VM save seam (RoP4 job).
 *
 * Reverses the pack-4 progression state from the FS save/load paths of
 * `libroomofprey4.arm32` (capstone 5.0.7 re-decode, never trusted txt):
 * the SlotEventData record (0x153F B, restores `@0x8d7d4`), the DGameData
 * record (0x1582 B, restores `@0x8dad4`), their write sides (`@0x8ea20`,
 * `@0x8eca8`, all via memcpy `@0x36378`), the Common/KGame/Costume/Cash/
 * Option/Item/Version satellites, and the zero-resets (`@0x8f988`,
 * `@0x93950`). Full per-field tables live in
 * `.analysis/rop4/spec-scene/save.md`; machine-readable widths in
 * `tests/fixtures/rop4-save/layout.json`; the route-start artefact in
 * `tests/fixtures/rop4-save/minimal.json`.
 *
 * GREEN tests pin native facts (never flip when the seam lands). RED tests
 * are by design: they require the §7 seam diff from save.md
 * (state.js cloneState banks, vm.js tone/hold waits, vm-rop4.js
 * exportRoP4Checkpoint/importRoP4Checkpoint + RoP4 profile) and fail until
 * it lands. No src/ write this round.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GameSession } from '../src/game/vm.js';
import { createGameState, snapshotState } from '../src/game/state.js';
import * as state4 from '../src/game/rop4/state4.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const layout = JSON.parse(fs.readFileSync(path.join(here, 'fixtures/rop4-save/layout.json'), 'utf8'));
const minimal = JSON.parse(fs.readFileSync(path.join(here, 'fixtures/rop4-save/minimal.json'), 'utf8'));

const hex = (v) => `0x${v.toString(16).toUpperCase()}`;

// ---------- GREEN: record sizes (write lengths, both directions) ----------

test('rop4 save: native record sizes are exact', () => {
  assert.equal(layout.records.slotevent.size, 0x153f); // memset+read save @0x8e8d0 / load @0x8d640; write r6=0x1500+0x3F @0x8e8b0
  assert.equal(layout.records.dgame.size, 0x1582); // memset sb=0x1582 @0x8eb7c; memset/read @0x8d94c
  assert.equal(layout.records.common.size, 0x6a); // write @0x8e37c / read @0x8d4d0
  assert.equal(layout.records.costume.size, 0x24); // @0x8e124 / @0x8d43c
  assert.equal(layout.records.cash.size, 0x26); // @0x8e6a4 / @0x8e724
  assert.equal(layout.records.option.size, 0x0d); // @0x8e42c / @0x8d554
  assert.equal(layout.records.item.size, 0x20); // @0x8e850 / @0x8f6e4
  assert.equal(layout.records.epver.size, 0x24); // @0x8dfb0
  assert.equal(layout.records.patchver.size, 0x24); // @0x8e0a0
  assert.equal(layout.records.kgame.size, 9); // 8-byte strd @0x8f8ac + strb @0x8f8c0
});

// ---------- GREEN: lane geometry (contiguity, bounds, symmetry) ----------

function checkRecord(name, { allowVariable = [] } = {}) {
  const rec = layout.records[name];
  const lanes = rec.fields.filter((f) => f.off !== null && !f.overwrite);
  for (const f of [...lanes, ...rec.fields.filter((f) => f.overwrite)]) {
    assert.ok(Number.isInteger(f.off) && f.off >= 0, `${name} ${f.name}: bad off`);
    assert.ok(Number.isInteger(f.len) && f.len > 0, `${name} ${f.name}: bad len`);
    assert.ok(f.off + f.len <= rec.size, `${name} ${f.name}: lane ${hex(f.off)}+${hex(f.len)} overruns ${hex(rec.size)}`);
    assert.ok(typeof f.cite === 'string' && f.cite.length > 0, `${name} ${f.name}: address each (Do rule 1)`);
  }
  const sorted = [...lanes].sort((a, b) => a.off - b.off);
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1];
    const cur = sorted[i];
    assert.ok(cur.off >= prev.off + prev.len,
      `${name}: lanes overlap: ${prev.name} ${hex(prev.off)}+${hex(prev.len)} vs ${cur.name} ${hex(cur.off)}`);
  }
  // Documented overwrite lanes (save order matters): each must lie inside
  // its host lane's span — the clobber itself is the pin.
  for (const f of rec.fields.filter((f) => f.overwrite)) {
    const host = rec.fields.find((g) => g.name === f.overwrite);
    assert.ok(host && f.off >= host.off && f.off + f.len <= host.off + host.len,
      `${name}: overwrite lane ${f.name} must sit inside ${f.overwrite}`);
  }
  return sorted;
}

test('rop4 save: slotevent lanes are disjoint and inside 0x153F', () => {
  const sorted = checkRecord('slotevent');
  const last = sorted[sorted.length - 1];
  assert.equal(last.name, '+0x13B1'); // param extent is the last STATIC lane ...
  assert.equal(last.off + last.len, 0x13c0); // ... ending exactly at 0x13C0 (the @0xa44e0/@0xa4528 finalize length)
});

test('rop4 save: dgame lanes are disjoint and end at the menu tail', () => {
  const sorted = checkRecord('dgame');
  const last = sorted[sorted.length - 1];
  assert.equal(last.name, '+0x157D'); // menu bytes gd+0x1878..0x187B, normalized cmp-1 @0x8dd0c
  assert.equal(last.off + last.len, 0x1581); // +0x1581 is the last persisted byte of the 0x1582 record
});

test('rop4 save: every mapped lane cites BOTH directions', () => {
  for (const [name, rec] of Object.entries(layout.records)) {
    for (const f of rec.fields) {
      assert.ok(/@0x[0-9a-f]+/.test(f.cite), `${name} ${f.name}: cite an address per field`);
    }
  }
  // The four restore sites from the brief are all present, plus the write sides.
  // Brief numbering cites the `add` one slot before each memcpy `bl`: the
  // param rows pin both (load @0x8d7d4/8d7e0, @0x8dad4/8dadc; save @0x8ea20/8ea2c,
  // @0x8eca8/8ecbc), and keySites pins memcpy + both zero cascades.
  const allCites = Object.values(layout.records).flatMap((r) => r.fields.map((f) => f.cite)).join(' ');
  for (const site of ['@0x8d7e0', '@0x8dadc', '@0x8ea2c', '@0x8ecbc']) {
    assert.ok(allCites.includes(site), `param restore/write call ${site}`);
  }
  for (const site of layout.keySites) {
    assert.ok(['0x36378', '0x8d7d4', '0x8dad4', '0x8ea20', '0x8eca8', '0x8f988', '0x93950'].includes(site), `keySites holds ${site}`);
  }
});

// ---------- GREEN: bank map + guards ----------

test('rop4 save: audited-bank regions (widths match the accessors)', () => {
  const dgame = Object.fromEntries(layout.records.dgame.fields.map((f) => [f.name, f]));
  const common = Object.fromEntries(layout.records.common.fields.map((f) => [f.name, f]));
  const slot = Object.fromEntries(layout.records.slotevent.fields.map((f) => [f.name, f]));
  assert.equal(dgame['+0x46'].len, 15); // param x15 s8, gd+0x2FA
  assert.equal(dgame['+0x46'].gd, '0x2FA');
  assert.equal(slot['+0x13B1'].len, 15); // same bank, second record
  assert.equal(dgame['+0x5B'].len, 0xa3); // event 1-bit LSB, gd+0x5D (guard <= 0x513 = 1299 < 1304 bits)
  assert.equal(slot['+0x21'].len, 0xa3);
  assert.equal(dgame['+0xFE'].len, 8); // situ-A 1-bit LSB, gd+0x36E (64 ids)
  assert.equal(dgame['+0x106'].len, 0x17); // situ-B, gd+0x376 (184 ids; port does not bank it)
  assert.equal(dgame['+0x55'].len, 3); // char-main 2-bit MSB, gd+0x2 (guard <= 8)
  assert.equal(common['+0x10'].len, 3); // char-mirror, gd+0x50
  assert.equal(common['+0x2A'].len, 0x33); // keyword 2-bit MSB, gd+0x10B (guard <= 199 < 204 fields)
  assert.equal(common['+0x01'].len, 0x0b); // ending 2-bit MSB, gd+0x100 (NATIVE record width 11 B)
});

test('rop4 save: select bank is run-only (no record copy anywhere)', () => {
  for (const [name, rec] of Object.entries(layout.records)) {
    for (const f of rec.fields) {
      assert.notEqual(f.gd, '0x309', `${name} ${f.name}: select gd+0x309 must have no record lane`);
    }
  }
});

test('rop4 save: ending record width is the fixed 11-byte 2-bit layout', () => {
  // NATIVE record carries 11 ending bytes (Common memcpy len 0xB gd+0x100
  // @0x8e2c4; init clears gd+0x100..0x10A @0x938c8-8d8); maxId 39 stands
  // (writer guard cmp #0x270000 @0x92f84). The committed 5-byte shape was
  // the shared-profile 1-bit default, sized with a neighbour's bit order.
  assert.equal(layout.records.common.fields.find((f) => f.name === '+0x01').len, 11);
  assert.deepEqual({ ...state4.ROP4_ENDING_LAYOUT }, { bankBytes: 11, maxId: 39, bits: 2, order: 'msb' });
});

test('rop4 save: NO checksum field exists — @0x3edb8/@0x3ed00 are DES transport', () => {
  // Re-decoded capstone 5.0.7, never trusted txt. Both functions wrap the
  // same in-place block cipher @0x3e9fc (r0=1 encrypt / r0=0 decrypt) after
  // an identical 0x180-byte key-schedule swap (@0x3edec bne / @0x3ed34 beq);
  // the binary imports MX_desDecryptPKCS7 / MX_desEncryptPKCS7 + __DES_KEY__
  // (@0x178dd/@0x178fc) — the RoP2/RoP3 DES disposition, not a checksum.
  // Returns are ignored at every call site (16 decrypt + 13 encrypt); the
  // only load gate is the @0xd2abc file-read beq. No header/trailer/sidecar
  // word exists in any record, so there is no algorithm to assert and none
  // is stubbed into the seam.
  assert.match(layout.checksum.algorithm, /^NONE/);
  assert.ok(layout.checksum.compute.includes('0x3edb8'));
  assert.ok(layout.checksum.verify.includes('0x3ed00'));
  assert.ok(layout.checksum.range.includes('0x1582'), 'whole-record range pinned');
  assert.ok(layout.checksum.mismatch.includes('@0xd2abc'), 'only gate is the file read');
  assert.ok(layout.structDefinitionSite.startsWith('NONE')); // no single struct site (§0)
});

test('rop4 save: DGame +0x140A save side is a confirmed mirror, not PROVISIONAL', () => {
  // passChar gd+0x16B8 s16 x165 (330 B): load @0x8dc64 restores
  // gd+0x1680+0x38 from r4+0x1400+0xA (len 0x148+2); save @0x8ee2c stores
  // r4+0x1400+0xA from gd+0x1680+0x38 (len 0x148+2) — direction-flipped
  // memcpy @0x36378 pair, re-read save-side this round.
  const dgame = Object.fromEntries(layout.records.dgame.fields.map((f) => [f.name, f]));
  assert.ok(dgame['+0x140A'].cite.includes('@0x8dc64'), 'load side @0x8dc64');
  assert.ok(dgame['+0x140A'].cite.includes('@0x8ee2c'), 'save side @0x8ee2c');
  assert.equal(dgame['+0x140A'].len, 0x14a);
  assert.equal(dgame['+0x140A'].gd, '0x16B8');
  // No DGame lane may remain a save-mirror inference any more.
  for (const f of layout.records.dgame.fields) {
    assert.ok(!/PROVISIONAL/.test(f.cite), `dgame ${f.name} save side audited`);
  }
});

// ---------- GREEN: minimal-save artefact ----------

function buildMinimalDGame({ paramCells = [], eventBits = [], situABits = [], situBBits = [] } = {}) {
  const bytes = new Uint8Array(layout.records.dgame.size); // native memset base = zeros
  for (const cell of paramCells) bytes[0x46 + cell] = 10; // max corpus threshold 10 <= clamp 10
  for (const bit of eventBits) bytes[0x5b + (bit >> 3)] |= (1 << (bit & 7)); // 1-bit LSB-first
  for (const bit of situABits) bytes[0xfe + (bit >> 3)] |= (1 << (bit & 7));
  for (const bit of situBBits) bytes[0x106 + (bit >> 3)] |= (1 << (bit & 7));
  return bytes;
}

test('rop4 save: minimal route-start record builds at the audited offsets', () => {
  assert.equal(minimal.size, 0x1582);
  const rec = buildMinimalDGame({ paramCells: [1, 3], eventBits: [16], situABits: [0], situBBits: [9] });
  assert.equal(rec.length, 0x1582);
  assert.equal(rec[0x46 + 1], 10);
  assert.equal(rec[0x46 + 3], 10);
  assert.equal(rec[0x46 + 0], 0); // op60's cell 0 stays 0 (no corpus site reads it)
  assert.equal(rec[0x5b + 2], 1 << 0); // event bit 16, LSB-first
  assert.equal(rec[0xfe], 1); // situ-A bit 0
  assert.equal(rec[0x106 + 1], 1 << 1); // situ-B bit 9
  let nonzero = 0;
  for (const b of rec) nonzero += b === 0 ? 0 : 1;
  assert.equal(nonzero, 5); // header/timer/menu lanes stay 0 (disarmed/default)
});

// ---------- GREEN: current port banks exist (seam inputs) ----------

test('rop4 save: port banks the seam must carry exist on extended state', () => {
  const g = state4.extendRoP4State(createGameState({}));
  for (const key of ['selectBytes4', 'situBytes4', 'charBytes4', 'charMirrorBytes4', 'menuFlags4']) {
    assert.ok(Array.isArray(g[key]), `${key} banked`);
  }
  for (const key of ['frameDelay4', 'toneLeft4', 'toneBusy4', 'toneMode4']) {
    assert.equal(g[key], 0, `${key} zeroed`);
  }
});

// ---------- RED-BY-DESIGN: the VM save seam (fails until §7 lands) ----------

test('RED: deserialize accepts the tone wait with its cells', () => {
  assert.doesNotThrow(() => {
    GameSession.prototype.validateWaitPayload({
      wait: 'tone',
      game: { toneLeft4: 1, toneBusy4: 1, toneMode4: 1 },
    });
  }, 'tone (op97 TickMovie @0x86f10) must deserialize with (toneLeft4, toneBusy4, toneMode4)');
});

test('RED: deserialize accepts the unconditional hold wait', () => {
  assert.doesNotThrow(() => {
    GameSession.prototype.validateWaitPayload({ wait: 'hold', game: {} });
  }, 'hold (op35 TickMovie @0x86d88) must deserialize with no payload');
});

test('RED: snapshots carry every RoP4 bank (cloneState seam)', () => {
  const g = state4.extendRoP4State(createGameState({}));
  g.selectBytes4 = [0xff];
  g.situBytes4 = [0x01];
  g.charBytes4 = [0x10];
  g.charMirrorBytes4 = [0x20];
  g.menuFlags4 = [1, 0, 0];
  g.frameDelay4 = 3;
  g.toneLeft4 = 2;
  g.toneBusy4 = 1;
  g.toneMode4 = 1;
  const snap = snapshotState(g);
  for (const key of ['selectBytes4', 'situBytes4', 'charBytes4', 'charMirrorBytes4', 'menuFlags4',
    'frameDelay4', 'toneLeft4', 'toneBusy4', 'toneMode4']) {
    assert.ok(key in snap, `snapshotState must carry ${key} (currently dropped: no save seam)`);
  }
});

test('RED: RoP4 checkpoint + profile seam exists with native lanes', () => {
  assert.equal(typeof RoP4GameSession.prototype.exportRoP4Checkpoint, 'function');
  assert.equal(typeof RoP4GameSession.prototype.importRoP4Checkpoint, 'function');
  assert.equal(typeof RoP4GameSession.prototype.exportRoP4Profile, 'function');
  assert.equal(typeof RoP4GameSession.prototype.importRoP4Profile, 'function');
});

test('RED: cond-7/8 sibling accessors are the seam dependency', () => {
  // save.md §7c carries keywordBytes4/paramBytes4 as raw bytes until the
  // cond-7/8 diff lands getSwitchKeyword4/getParamValue4 (queued ahead).
  assert.equal(typeof state4.getParamValue4, 'function');
  assert.equal(typeof state4.getSwitchKeyword4, 'function');
});
