/** Port-audit pins: headline numbers from .analysis/PORT-STATUS.md re-asserted
 * against committed fixtures so they cannot silently rot.
 *
 * Owns: this file + tests/fixtures/rop4-portaudit/headlines.json.
 * Reads only (never writes): tests/fixtures/rop4-{reachreflow,coverage,drain,
 * entry-edges,reach2,verdicts,imageaudit}/ committed JSON, width tables from
 * src/game/rop{2,3}/opcode.js, phone case DEFINITIONS from tests/headless/
 * (ids + contextOptions only — never launches a browser, never runs a lane).
 * No sweeps, no browser, no images (dims/byte-lengths/counts only, never pixels).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP2 } from '../src/game/rop2/opcode.js';
import { FUNCTION_WIDTHS_ROP3 } from '../src/game/rop3/opcode.js';
import { cases } from './headless/cases.mjs';
import { cases as rop4MobileCases } from './headless/rop4-mobile.mjs';
import { cases as rop4ControlsCases } from './headless/rop4-controls.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const H = read('tests/fixtures/rop4-portaudit/headlines.json');

const RF = read('tests/fixtures/rop4-reachreflow/reflow.json');
const COV = read('tests/fixtures/rop4-coverage/coverage.json');
const DRAIN = read('tests/fixtures/rop4-drain/drain.json');
const ENTRY = read('tests/fixtures/rop4-entry-edges/closure.json');
const REACH2 = read('tests/fixtures/rop4-reach2/reach2.json');
const GAPS = read('tests/fixtures/rop4-verdicts/gap-verdicts.json');
const IMG = read('tests/fixtures/rop4-imageaudit/tallies.json');

const byId = (list, id) => list.find((c) => c.id === id);
const isPhone = (c) => c?.contextOptions?.isMobile === true;

// ---- pack 4 closure: 153/107/32 verdict, 60/95/14 live base (63/103/14 stale) ----
test('portaudit: verdict closure 153/107/32 across reflow + gap-verdicts fixtures', () => {
  assert.deepEqual(
    [RF.closures.C_verdictUnion.scenes, RF.closures.C_verdictUnion.banks, RF.closures.C_verdictUnion.endingsHit],
    [H.closure.scenes, H.closure.banks, H.closure.endings],
  );
  assert.deepEqual(
    [GAPS.fixpoint.scenes, GAPS.fixpoint.banks, GAPS.fixpoint.endingScenesHit],
    [H.closure.scenes, H.closure.banks, H.closure.endings],
  );
  assert.deepEqual(
    [ENTRY.sceneCount, ENTRY.bankCount, ENTRY.endingHitCount],
    [H.reachBase.scenes, H.reachBase.banks, H.reachBase.endings],
  );
  assert.deepEqual(
    [REACH2.restated.sceneCount, REACH2.restated.bankCount, REACH2.restated.endingsHitCount],
    [H.reachStatic.scenes, H.reachStatic.banks, H.reachStatic.endings],
  );
});

// ---- pack 4 endings: 36/40 purchased (dark 22-25), 22/40 free (0..21) ----
test('portaudit: 36/40 purchased reachable+draining, 22/40 free', () => {
  assert.equal(RF.endingsPurchased.filter((r) => r.reachSites > 0).length, H.endings.purchased);
  assert.equal(RF.endingsPurchased.filter((r) => r.drainSites > 0).length, H.endings.purchased);
  assert.deepEqual(
    RF.endingsPurchased.filter((r) => r.reachSites === 0).map((r) => r.ending),
    H.endings.dark,
  );
  assert.equal(RF.endingsFree.filter((r) => r.reachSites > 0).length, H.endings.free);
  assert.deepEqual(
    RF.endingsFree.filter((r) => r.reachSites > 0).map((r) => r.ending),
    H.endings.freeIds,
  );
  assert.equal(RF.tallies.op111sites, H.tallies.op111sites);
  assert.equal(RF.tallies.op38sites, H.tallies.op38sites);
  assert.equal(RF.tallies.op35sites, H.tallies.op35sites);
});

// ---- pack 4 VM: 106/121 run, 15 fail-closed, conds 15/19, drain 4596/4596 ----
test('portaudit: opcode census 106/121 + drain 4596/4596', () => {
  assert.equal(COV.ops.length, H.opcodes.total);
  assert.deepEqual(COV.implementedOps.length, H.opcodes.implemented);
  assert.equal(COV.ops.filter((o) => !o.impl).length, H.opcodes.failClosed);
  assert.deepEqual(COV.implementedConds, H.opcodes.implementedConds);
  assert.deepEqual(COV.ranking.slice(0, 10), H.rankingHead);
  assert.equal(COV.totals.funcSites, H.census.funcSites);
  assert.equal(COV.totals.condSites, H.census.condSites);
  const zeroUnimpl = COV.ops.filter((o) => o.sites === 0 && !o.impl).map((o) => o.op);
  assert.deepEqual(zeroUnimpl, [8, 30, 31, 32, 62, 70, 83, 84, 85, 86, 87, 96, 98, 99, 100]);
  assert.equal(DRAIN.reachable.chunks, H.drain.chunks);
  assert.equal(DRAIN.baseline, H.drain.baseline);
});

// ---- images: 1379/1379 served-vs-raw, 11,098,739 px, first room 130,492 B ----
test('portaudit: image tallies reproduce the pixel audit', () => {
  assert.equal(IMG.servedChildren, H.images.servedChildren);
  assert.equal(IMG.servedVsRawMismatch, H.images.servedVsRawMismatch);
  assert.equal(IMG.alphaMismatch, H.images.alphaMismatch);
  assert.equal(IMG.totalPixels, H.images.totalPixels);
  assert.equal(IMG.firstRoom.bytes, H.images.firstRoomBytes);
  assert.equal(IMG.stagedImagesBytes, H.images.stagedImagesBytes);
});

// ---- packs 2+3 defined space (implementation depth lives in packs23-opcodes) ----
test('portaudit: pack 2 defines 78 opcodes, pack 3 defines 107', () => {
  assert.equal(FUNCTION_WIDTHS_ROP2.length, H.packs23.pack2.defined);
  assert.equal(FUNCTION_WIDTHS_ROP3.length, H.packs23.pack3.defined);
});

// ---- phone + registry counts behind the per-pack status ----
test('portaudit: phone case counts per pack ride the phone profile', () => {
  assert.equal(rop4MobileCases.length, H.registry.pack4Phone);
  // Four controls cases: the three matrix controls (save-touch, ingame-menu-touch,
  // ingame-skip-touch) plus sibling in-flight `rop4-inventoryframe-open-touch`
  // (tests/headless/rop4-controls.mjs:392, lane-owned). If this count moves again,
  // check the lane file before assuming product change.
  assert.equal(rop4ControlsCases.length, 4);
  for (const id of ['mobile-touch-first-room', 'mobile-softkey-menu-skip']) {
    assert.ok(isPhone(byId(cases, id)), `pack1 ${id} on the phone profile`);
  }
  const p2 = ['rop2-mobile-softkey-menu-skip', 'rop2-normal-touch-first-room',
    'rop2-save-continue-run', 'rop2-minigame-touch-success', 'rop2-world-tap-object-event',
    'rop2-world-tap-door-transition', 'rop2-world-tap-banner-gate', 'rop2-world-tap-edge-cross',
    'rop2-native-menu-leaves', 'rop2-acquisition-popup', 'rop2-collection-hub'];
  const p3 = ['rop3-mobile-touch-newgame', 'rop3-mobile-softkey-menu-skip',
    'rop3-world-tap-object-event', 'rop3-world-tap-banner-gate', 'rop3-world-tap-door-transition',
    'rop3-world-tap-edge-cross', 'rop3-minigame-slot7-reached', 'rop3-minigame-slot0-gate-live'];
  for (const id of [...p2, ...p3]) assert.ok(isPhone(byId(cases, id)), `${id} on the phone profile`);
  assert.equal(p2.length + p3.length, 19, 'packs 2+3 phone-profile cases = 19 (brief said 21: see PORT-STATUS §8.5)');
});
