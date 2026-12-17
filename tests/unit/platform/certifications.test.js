// Consolidated unit suite (1 source file): tests/unit/platform/certifications.test.js
import { cases } from '../../headless/cases.mjs';
import { ROP2_FAST_ENDINGS } from '../../headless/rop2-fast-routes-data.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

/** Lane definitions for pack 1 and historical sweep fixtures for packs 2/3.
 *
 * Pack 1 retains only the registered ending lane ids 0..17. These static
 * assertions do not run the game or certify an ending. Its historical run
 * records and certification assertions have been removed.
 * The pack-2/pack-3 lane and sweep checks remain unchanged.
 *
 * WHAT THIS DOES NOT PROVE: that any browser case passes TODAY. The frozen
 * copies are excerpts (run id, game, filter, gitHead, counts, drift,
 * per-case id+status, failure strings) reduced from per-run `report.json`
 * files under `.analysis/qa/`, which is GITIGNORED (`.gitignore` line 2) and
 * absent on fresh checkouts, so no committed test can re-run them. This pin
 * proves packs 2/3 HAD clean evidence recorded for their sweep lanes — it does
 * not re-prove the product, and it does not track HEAD: pack 2's LATEST
 * frozen sweep is 70/71 (`rop2-title-audio-bgm` FAIL), pinned as a
 * non-certifying qualifier fixture so 71/71 can never quietly pose as
 * current. See `tests/fixtures/certifications/certified.json` provenance and
 * `.analysis/certifications.md`. Never launches a browser; static only.
 */

const ROOT = join(dirname(fileURLToPath(__TESTS_URL)), '..');
const frozen = JSON.parse(
  readFileSync(join(ROOT, 'tests', 'fixtures', 'certifications', 'certified.json'), 'utf8'),
);

const liveById = new Map(cases.map((c) => [c.id, c]));
const pack1LaneEnding = (id) => {
  const m = /^fresh(?:-chain)?-ending(\d+)/.exec(id);
  return m ? Number(m[1]) : null;
};

test('run evidence is gitignored: the honest scope of this pin', () => {
  const gitignore = readFileSync(join(ROOT, '.gitignore'), 'utf8');
  assert.ok(
    gitignore.split('\n').some((l) => l.trim() === '.analysis/'),
    '.analysis/ must stay gitignored; if it is ever committed, this pin should be rebuilt over the real artifacts',
  );
  assert.ok(
    frozen.provenance.runEvidence.startsWith('.analysis/qa/run-'),
    'fixture provenance must keep naming the gitignored source',
  );
});

test('pack 1 source lane definitions cover endings 0-17 by name', () => {
  assert.deepEqual(Object.keys(frozen.pack1.laneByEnding).map(Number).sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]);
  for (const [ending, laneId] of Object.entries(frozen.pack1.laneByEnding)) {
    const lane = liveById.get(laneId);
    assert.ok(lane, `ending ${ending}: source lane ${laneId} must still be registered`);
    assert.equal(lane.layer, 'browser-live', `${laneId}: registered execution layer stays browser-live`);
    assert.equal(pack1LaneEnding(laneId), Number(ending), `${laneId}: lane id must encode its own ending`);
  }
});

test('pack 1 has exactly 18 ending lanes covering endings 0..17', () => {
  const lanes = cases.filter((c) => pack1LaneEnding(c.id) !== null);
  assert.equal(lanes.length, 18);
  assert.deepEqual(
    [...new Set(lanes.map((c) => pack1LaneEnding(c.id)))].sort((a, b) => a - b),
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
  );
  assert.equal(frozen.pack1.totalEndingLanes, 18);
});

test('pack 2 browser lane is exactly the frozen 108 ids (not 29)', () => {
  const live = cases.map((c) => c.id).filter((id) => id.includes('rop2-')).sort();
  // 108 since Pre-Wave-0 fd787ac3e added 27 fresh-chain-rop2-ending*-canvas
  // lanes (plus fresh-chain-rop2-ending10-native) on the 81 below. The frozen
  // 71-case sweep still vouches for none of them; see the sweep test below.
  // 81 since the 2026-09-21 title drawBack round added rop2-title-options-
  // backdrop-live and rop2-title-start-backdrop-live (GameMenu_drawBack
  // repaints the title backdrop under the blend every frame and its
  // _iSlowLineY sweep moves — live reports on the title OPTION page) on the
  // 79 that the headless pack-2 integration round built with rop2-title-rows (the
  // phone rows-1..5 native-surface walk, sweep-title-mobile D4) and
  // rop2-options-audio-roundtrip (the title options BGM silence/ping/restore
  // lane, sweep-audio D-G) on top of the 77 that the options-leaf headless
  // round built (the in-game 8-row OptMenu leaf; before that: the four
  // headless-upgrades surface cases on the 76 the headless-upgrades job built
  // — four surface cases on the 72 that rop2-select-touch completed). The
  // "29" in this title is the old transposition, kept as the thing NOT to
  // revert to. Move-back-means: a count below 108 is a dropped case (name it
  // in the failure), never a tighter lane — re-add the case, not the pin.
  assert.equal(live.length, 108, 'pack-2 lane width is 108; the "29/29 pack 2" attribution was transposed');
  assert.deepEqual(live, [...frozen.pack2.laneIds].sort());
  assert.equal(frozen.pack2.laneWidth, 108);
  const fastLive = live.filter((id) => id.startsWith('fresh-chain-rop2-fast-ending')).sort();
  assert.deepEqual(
    fastLive,
    [...ROP2_FAST_ENDINGS].sort((a, b) => a - b).map((n) => `fresh-chain-rop2-fast-ending${n}`).sort(),
    'fast-lane ids track ROP2_FAST_ENDINGS exactly (0..29, thirty endings)',
  );
});

test('pack 3 browser lane is exactly the frozen 34 ids (not 71)', () => {
  const live = cases.map((c) => c.id).filter((id) => id.startsWith('rop3-')).sort();
  // 34 since the headless-upgrades job added five pack-3 phone cases to the 29
  // that the frozen sweep covered (rop3-keyword-list-open, rop3-item-use-touch,
  // rop3-minigame-clock, rop3-collection-ending-grid, rop3-char-list-taps). The
  // "71" in this title is the old transposition, kept as the thing NOT to revert
  // to. Move-back-means: a count below 35 is a DROPPED pack-3 case (name it in
  // the failure), never a tighter lane — re-add the case, not the pin.
  // 35 since rop3-shell2-front-net (P3-SB-19, the front/NetMenu live proof) joined the 34. A move back means that proof was lost. (The title keeps its historical 34.)
  assert.equal(live.length, 35, 'pack-3 lane width is 35; the "71/71 pack 3" attribution was transposed');
  assert.deepEqual(live, [...frozen.pack3.laneIds].sort());
  assert.equal(frozen.pack3.laneWidth, 35);
});

test('pack 2/3 observed-runs keep the certifiability criterion honest', () => {
  assert.equal(frozen.observedRuns.length, 2, 'the two preserved pack sweeps');
  for (const run of frozen.observedRuns) {
    assert.equal(run.status, 'PASS', `${run.runDir}: only clean runs may be recorded`);
    assert.equal(run.driftEntries, 0, `${run.runDir}: certifiable means drift exactly []`);
    assert.equal(run.counts.fail, 0, `${run.runDir}: no failures in a recorded run`);
    assert.equal(run.counts.pass, run.counts.total, `${run.runDir}: every planned case passed`);
    assert.ok(run.gitHead && run.gitHead.length >= 12, `${run.runDir}: gitHead provenance required`);
  }
});

const fixtureDir = join(ROOT, 'tests', 'fixtures', 'certifications');
const loadEvidence = (rel) => JSON.parse(readFileSync(join(fixtureDir, rel), 'utf8'));
const assertShaBinding = (ev, label) => {
  assert.match(ev.sha256OriginalReport, /^[0-9a-f]{64}$/, `${label}: sha256 of the gitignored original required`);
  assert.ok(ev.originalBytes > 100000, `${label}: original report size recorded (chains ~330KB, sweeps ~450-940KB)`);
  assert.ok(
    ev.sourceRunDir.startsWith('.analysis/qa/run-'),
    `${label}: frozen copy must keep naming the gitignored source run`,
  );
  assert.ok(ev.stripped.length > 0, `${label}: the reduction must say what was stripped`);
};

test('frozen pack-2 sweep: 71/71 on POST-FIX code, not merely the last clean one', () => {
  const ev = loadEvidence('sweeps/pack2-clean-71.json');
  assert.equal(ev.certifying, true);
  assert.equal(ev.status, 'PASS');
  assert.deepEqual(ev.drift, [], 'certifiable means drift exactly []');
  assert.deepEqual(ev.counts, { total: 71, pass: 71, fail: 0, skipped: 0 });
  // The frozen run must postdate BOTH product fixes it is meant to vouch for —
  // the eb6d9e5 poll gate and tonight's overlay reader. The note carries which,
  // and this asserts the marker rather than accepting any clean 71/71: an older
  // green sweep would otherwise pose as current, which is exactly how the
  // pre-fix 71/71 and the transposed 29/71 survived.
  assert.ok(/POST-(FIX|OVERLAY)/.test(ev.note), 'pack-2 evidence must postdate the fixes it vouches for');
  assert.ok(ev.note.includes('does NOT prove the overlay ART'),
    'the sweep must not be read as proof the overlay art appeared');
  assert.equal(ev.game, 2);
  // The sweep covered the 71 lanes that EXISTED when it ran. The lane is 108
  // now (81 + the 27 Pre-Wave-0 fresh-chain ending canvas/native cases from
  // fd787ac3e; 81 was 79 + the two title drawBack cases of 2026-09-21):
  // rop2-select-touch plus the four headless-upgrades surface cases, the
  // options-leaf case, and the two pack-2 integration round cases
  // (rop2-title-rows, rop2-options-audio-roundtrip). Forcing equality here
  // would mean either falsifying
  // the frozen run's own id list -- claiming it exercised a case that did not
  // exist -- or refusing to ever add a pack-2 case again. So assert the true
  // relationship: the sweep is a subset of the live lane, and name exactly
  // what is newer than it.
  const sweptIds = [...ev.plannedIds].sort();
  const laneIds = [...frozen.pack2.laneIds].sort();
  assert.equal(sweptIds.length, 71, 'the frozen sweep ran 71 lanes');
  for (const id of sweptIds) {
    assert.ok(laneIds.includes(id), `swept lane ${id} must still be registered (drop-out fails loudly)`);
  }
  assert.deepEqual(
    laneIds.filter((id) => !sweptIds.includes(id)),
    [
      'fresh-chain-rop2-ending0-canvas',
      'fresh-chain-rop2-ending1-canvas',
      'fresh-chain-rop2-ending10-native',
      'fresh-chain-rop2-ending11-canvas',
      'fresh-chain-rop2-ending12-canvas',
      'fresh-chain-rop2-ending13-canvas',
      'fresh-chain-rop2-ending14-canvas',
      'fresh-chain-rop2-ending15-canvas',
      'fresh-chain-rop2-ending16-canvas',
      'fresh-chain-rop2-ending17-canvas',
      'fresh-chain-rop2-ending18-canvas',
      'fresh-chain-rop2-ending19-canvas',
      'fresh-chain-rop2-ending2-canvas',
      'fresh-chain-rop2-ending20-canvas',
      'fresh-chain-rop2-ending21-canvas',
      'fresh-chain-rop2-ending22-canvas',
      'fresh-chain-rop2-ending23-canvas',
      'fresh-chain-rop2-ending24-canvas',
      'fresh-chain-rop2-ending25-canvas',
      'fresh-chain-rop2-ending26-canvas',
      'fresh-chain-rop2-ending3-canvas',
      'fresh-chain-rop2-ending4-canvas',
      'fresh-chain-rop2-ending5-canvas',
      'fresh-chain-rop2-ending6-canvas',
      'fresh-chain-rop2-ending7-canvas',
      'fresh-chain-rop2-ending8-canvas',
      'fresh-chain-rop2-ending9-canvas',
      'rop2-gameover-script-resume',
      'rop2-minigame-timer',
      'rop2-options-audio-roundtrip',
      'rop2-options-leaf-rows',
      'rop2-quit-to-main-menu',
      'rop2-select-touch',
      'rop2-timer-hud-visible',
      'rop2-title-options-backdrop-live',
      'rop2-title-rows',
      'rop2-title-start-backdrop-live',
    ],
    'exactly thirty-seven pack-2 lanes postdate the frozen sweep (the ten prior lanes plus the 27 Pre-Wave-0 fresh-chain ending canvas/native cases from fd787ac3e, title drawBack cases included), and the sweep does not vouch for them',
  );
  assert.equal(ev.cases.length, 71);
  assert.ok(ev.cases.every((c) => c.status === 'PASS'), 'every frozen per-case status is PASS');
  assert.deepEqual(ev.failures, []);
  assertShaBinding(ev, 'pack2-clean-71.json');
});

test('frozen pack-3 sweep: 29/29 over the committed copy', () => {
  const ev = loadEvidence('sweeps/pack3-clean-29.json');
  assert.equal(ev.certifying, true);
  assert.equal(ev.status, 'PASS');
  assert.deepEqual(ev.drift, [], 'certifiable means drift exactly []');
  assert.deepEqual(ev.counts, { total: 29, pass: 29, fail: 0, skipped: 0 });
  assert.equal(ev.game, 3);
  // The frozen run covered the 29 lanes that EXISTED when it ran. The lane is
  // 35 now: the five headless-upgrades pack-3 phone cases plus rop3-shell2-front-net (P3-SB-19) postdate the sweep.
  // Forcing equality would mean falsifying the sweep's own id list (claiming it
  // exercised cases that did not exist) or never adding a pack-3 case again. So
  // assert the true relationship: the sweep is a subset of the live lane, and
  // name exactly what is newer than it. A drop-out (a swept id gone) fails here.
  const sweptIds = [...ev.plannedIds].sort();
  const laneIds = [...frozen.pack3.laneIds].sort();
  assert.equal(sweptIds.length, 29, 'the frozen sweep ran 29 lanes');
  for (const id of sweptIds) {
    assert.ok(laneIds.includes(id), `swept lane ${id} must still be registered (drop-out fails loudly)`);
  }
  assert.deepEqual(
    laneIds.filter((id) => !sweptIds.includes(id)),
    [
      'rop3-char-list-taps',
      'rop3-collection-ending-grid',
      'rop3-item-use-touch',
      'rop3-keyword-list-open',
      'rop3-minigame-clock',
      'rop3-shell2-front-net',
    ],
    'exactly six pack-3 lanes postdate the frozen sweep, and the sweep does not vouch for them',
  );
  assert.equal(ev.cases.length, 29);
  assert.ok(ev.cases.every((c) => c.status === 'PASS'), 'every frozen per-case status is PASS');
  assert.deepEqual(ev.failures, []);
  assertShaBinding(ev, 'pack3-clean-29.json');
});

test('70/71 qualifier lives in the test: 71/71 is the last CLEAN sweep, not the latest', () => {
  const clean = loadEvidence('sweeps/pack2-clean-71.json');
  const latest = loadEvidence('sweeps/pack2-latest-70-71.json');
  assert.equal(latest.certifying, false, 'the 70/71 record must never count as certifying evidence');
  assert.equal(latest.status, 'FAIL');
  assert.deepEqual(latest.counts, { total: 71, pass: 70, fail: 1, skipped: 0 });
  assert.deepEqual(
    latest.cases.filter((c) => c.status !== 'PASS').map((c) => c.id),
    ['rop2-title-audio-bgm'],
    'the only failing case is the known environment-shaped audio gap',
  );
  assert.notEqual(latest.runId, clean.runId, 'last clean and latest are different runs — 71/71 is not current');
  assert.notEqual(latest.gitHead, clean.gitHead, 'measured at different commits');
  assert.deepEqual(
    [...latest.plannedIds].sort(),
    [...clean.plannedIds].sort(),
    'same 71-lane filter re-measured: the lane held, one case did not',
  );
  assertShaBinding(latest, 'pack2-latest-70-71.json');
});
