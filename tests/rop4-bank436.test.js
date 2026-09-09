/** GAME-PACK 4 (RoP4) bank 436 verdict: dead content, not a decode gap, not a VM bug.
 *
 * Owns: this file + tests/fixtures/rop4-bank436/. Reads (never writes):
 * src/game/rop4/*, tests/fixtures/rop4-scenario/, tests/fixtures/rop4-entry-edges/,
 * tests/fixtures/rop4-endings/, .analysis/rop4/assets/manifest.json and
 * .analysis/rop4/analysis/records/. No browser. No src/ writes. No images.
 *
 * Question: bank 436's entry halts with `missing condition chunk 0 for map 264`
 * and there is no staged `bank_436.json`, so the image-group staging job left it
 * out (138 of 139). Is that the game or us? Three shapes were on the table:
 * (a) genuinely dead content the original also cannot enter; (b) a decode gap
 * where condition chunk 0 exists in the bytes and the fixture lost it; (c) a VM
 * lookup bug asking for a chunk the bank legitimately does not have.
 *
 * Answer pinned here: (a) dead content. The raw record df436_0 (record index
 * 1575, payloadOffset 22403250, size 10, sha256 01d448af...) is ten zero bytes;
 * the bank's own framing declares widths [0,0,0] with zero condition, zero
 * function and zero string chunks, consumed 10/10 exact-EOF. There is no
 * condition chunk 0 in the shipped bytes for ANY implementation to run, so the
 * fixture lost nothing and the VM halt is the shared engine's correct
 * fail-closed entry guard (vm.js ENTRY_CONDITION_CHUNK), not a 436-specific
 * defect. Corpus-wide, op80 value 264 (asset 172+264 = 436) has zero sites out
 * of 554, and no other static source reaches asset 436 either.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import { findOp80Targets } from '../src/game/rop4/mapfile4.js';
import { rop4MapIdOfSystemAsset } from '../src/game/rop4/boot.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const scenarioFile = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const fixtureFile = path.join(ROOT, 'tests', 'fixtures', 'rop4-bank436', 'bank436.json');
const manifestFile = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const recordsDir = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');

function loadScenario() {
  return loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

test('rop4 bank436: byte level — ten zero bytes, widths [0,0,0], 0/0/0 chunks', () => {
  const sc = loadScenario();
  const b436 = sc.bySystem.get(436);
  assert.ok(b436, 'scenario carries system bank 436');
  assert.equal(b436.assetId, 436);
  assert.deepEqual(b436.header.widths, [0, 0, 0]);
  assert.equal(b436.header.mapFile, 0);
  assert.equal(b436.functions.count, 0);
  assert.deepEqual(b436.functions.chunks, []);
  assert.equal(b436.conditions.count, 0);
  assert.deepEqual(b436.conditions.chunks, []);
  assert.equal(b436.strings.count, 0);
  assert.equal(b436.byteLength, 10);
  assert.equal(b436.consumedBytes, 10);
  assert.equal(b436.exactEof, true);
  // Raw record df436_0 (manifest index 1575, payloadOffset 22403250): the bytes
  // on disk are ten zeros, so the decoded emptiness is the content, not a loss.
  const man = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const rec = man.records.find((r) => r.name === 'df436_0');
  assert.deepEqual(
    [rec.index, rec.hash, rec.payloadOffset, rec.size],
    [1575, '07376c9b', 22403250, 10],
  );
  assert.equal(rec.sha256, '01d448afd928065458cf670b60f5a594d735af0172c8d67f22a81680132681ca');
  const raw = fs.readFileSync(path.join(recordsDir, '1575-07376c9b.bin'));
  assert.equal(raw.length, 10);
  assert.equal(Buffer.from(raw).toString('hex'), '00000000000000000000');
});

test('rop4 bank436: fixture pin agrees with the live rebuild', () => {
  const pin = JSON.parse(fs.readFileSync(fixtureFile, 'utf8'));
  const sc = loadScenario();
  const b436 = sc.bySystem.get(436);
  assert.deepEqual(b436.header.widths, pin.scenario.header.widths);
  assert.equal(b436.functions.chunks.length, pin.scenario.funcChunks);
  assert.equal(b436.conditions.chunks.length, pin.scenario.condChunks);
  assert.equal(b436.strings.entries.length, pin.scenario.strings);
  assert.equal(b436.byteLength, pin.scenario.byteLength);
  assert.equal(b436.consumedBytes, pin.scenario.consumedBytes);
  assert.equal(b436.exactEof, pin.scenario.exactEof);
  assert.equal(rop4MapIdOfSystemAsset(pin.scenario.assetId), pin.verdict.vmMapId);
});

test('rop4 bank436: no condition chunk 0 exists in the raw record (no decode gap)', () => {
  // A decode gap would need a chunk present in the bytes but absent from the
  // fixture. The wire is `[w0][w1][w2][map:4][cond][func][text]` = 3 + 4 + 0 +
  // 0 + 3 (zero-length tables) = 10 bytes consumed exactly; the bank's own
  // length table declares zero condition chunks, and the 10 raw bytes are all
  // zero. There is nothing for the fixture to have dropped.
  const sc = loadScenario();
  const b436 = sc.bySystem.get(436);
  assert.equal(b436.conditions.count, 0, 'bank declares zero condition chunks');
  assert.equal(
    b436.conditions.chunks.find((c) => c.id === 0),
    undefined,
    'condition chunk 0 absent from the decoded record',
  );
  const pin = JSON.parse(fs.readFileSync(fixtureFile, 'utf8'));
  assert.equal(pin.byteLevel.hex, '00000000000000000000');
});

test('rop4 bank436: map 264 is op80 value-space for asset 436 (boot mapping)', () => {
  // Value v loads asset 172+v (`add r0,r8,#0xac`): 172+264 = 436, and boot
  // builds the VM map id the same way (`rop4MapIdOfSystemAsset`).
  assert.equal(172 + 264, 436);
  assert.equal(rop4MapIdOfSystemAsset(436), 264);
});

test('rop4 bank436: zero op80 sites target 264 (or raw 436) out of 554 corpus-wide', () => {
  const sc = loadScenario();
  let total = 0;
  let to264 = 0;
  let toRaw436 = 0;
  let lo = Infinity;
  let hi = -Infinity;
  const walk = (record) => {
    for (const c of record.functions.chunks) {
      const targets = findOp80Targets(c.hex);
      total += targets.length;
      for (const t of targets) {
        lo = Math.min(lo, t.target);
        hi = Math.max(hi, t.target);
        if (t.target === 264) to264 += 1;
        if (t.target === 436) toRaw436 += 1;
      }
    }
  };
  for (const [, s] of sc.byScene) walk(s);
  for (const [, b] of sc.bySystem) walk(b);
  assert.equal(total, 554, 'op80 census matches the nav pin');
  assert.equal(lo, 1);
  assert.equal(hi, 310);
  assert.equal(to264, 0, 'no op80 site targets value 264 (bank 436)');
  assert.equal(toRaw436, 0, 'raw target 436 never appears (outside 0..310)');
});

test('rop4 bank436: no other static source reaches asset 436', () => {
  const cbanks = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-entry-edges', 'cbanks.json'), 'utf8'));
  const into436 = [
    ...Object.values(cbanks.bankToBank ?? {}).flat(),
    ...Object.values(cbanks.sceneToBank ?? {}).flat(),
  ].filter((e) => e.targetAsset === 436);
  assert.deepEqual(into436, [], 'no bank/scene static edge into asset 436');
  assert.equal((cbanks.bankToBank ?? {})['436'], undefined, 'bank 436 holds no outgoing op80 (zero chunks)');
  assert.equal((cbanks.bankToScene ?? {})['436'], undefined);
  // Chapter-select bank 349 arms scenes {90,98,103,113,127,138,150} + bank 380:
  // never 436 (and its scene targets can never be a system bank).
  const chapTargets = [
    ...(cbanks.bankToScene['349'] ?? []).map((e) => e.target),
    ...((cbanks.bankToBank['349'] ?? []).map((e) => e.targetAsset)),
  ];
  assert.ok(!chapTargets.includes(436), 'chapter select never targets 436');
  // Ending catalog: no system-bank site at asset 436.
  const endings = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-endings', 'endings.json'), 'utf8'));
  const at436 = [];
  for (const [eid, ed] of Object.entries(endings.endings)) {
    for (const st of ed.sites ?? []) {
      if (st.bank === 'system' && (st.asset === 436 || st.bankId === 436)) at436.push(eid);
    }
  }
  assert.deepEqual(at436, [], 'no ending unlocks from bank 436');
});

test('rop4 bank436: live VM entry fails closed naming chunk 0 for map 264', () => {
  const sc = loadScenario();
  const rec = sc.bySystem.get(436);
  // Built the way boot builds it: VM map id 264 carrying bank 436's record.
  const session = freshSession([{
    id: 264, imageId: 0, entry: rec.header?.entry, doors: [],
    functions: rec.functions, conditions: rec.conditions, strings: rec.strings,
  }]);
  let message = null;
  try {
    session.enterMap(264);
  } catch (e) {
    message = String(e?.message ?? e);
  }
  if (message === null) message = String(session.snapshot().error?.message ?? '');
  assert.match(message, /missing condition chunk 0 for map 264/);
  // Fails closed before anything scripted runs: no function effects, parked.
  assert.equal(session.effects.filter((e) => e.opcode !== undefined).length, 0);
  assert.equal(session.snapshot().error?.chunkId, 0);
});

test('rop4 bank436: the empty shape is unique — 139/139 exact-EOF still means content', () => {
  const sc = loadScenario();
  assert.equal(sc.systemBankCount, 139);
  const emptyBanks = [];
  for (const [id, b] of sc.bySystem) {
    if (b.functions.chunks.length === 0 || b.conditions.chunks.length === 0) emptyBanks.push(id);
  }
  assert.deepEqual(emptyBanks, [436], 'only bank 436 is chunk-empty');
  const emptyScenes = [];
  for (const [id, s] of sc.byScene) {
    if (s.functions.chunks.length === 0 || s.conditions.chunks.length === 0) emptyScenes.push(id);
  }
  assert.deepEqual(emptyScenes, [], 'no scene is chunk-empty');
  // So the exact-EOF walk is true about consumption AND content here: the one
  // bank with nothing to walk genuinely contains nothing (ten zero bytes).
  const pin = JSON.parse(fs.readFileSync(fixtureFile, 'utf8'));
  assert.deepEqual(pin.sweep.banksWithZeroFuncChunks, [436]);
});
