import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { ROP6_SPRITEGROUP_STATE_SLOT, rop6SpriteGroupSlotForState } from '../../../src/packs/rop6/core/boot.js';
import { createRoP6GameSwitch } from '../../../src/packs/rop6/core/save.js';
import { ROP6_TIMER_TUTORIAL_SPEC, roP6TutorialRow } from '../../../src/packs/rop6/core/timer.js';
import { ROP6_OPT_VIB, createRoP6AudioController } from '../../../src/packs/rop6/core/audio.js';
import { ROP6_SCREENRATE_FULLVIEW, ROP6_SCREENRATE_VIEWPORT_CALLEE } from '../../../src/packs/rop6/ui/screen-rate.js';
import { ROP6_MINIGAME_OP_FORM, rop6MinigameFormForOp } from '../../../src/packs/rop6/ui/screens.js';
import {
  SITE_LIMIT,
  parseBuildArgs,
  parsePackSelection,
  runBuild,
} from '../../../scripts/build.mjs';
import {
  ROP6_CLEAR_ENDINGS,
  buildDeps,
  runClimb,
} from '../../../scripts/rop6-route-verify.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');

test('Phase 4 Pack 6: known-red allowlists are empty (0 entries) and ladder plan has 11/11 unblocked samples', () => {
  const qaKnownRed = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/lib/qa-gate/known-red.json'), 'utf8'));
  const rop6KnownRed = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/lib/rop6-gate/known-red.json'), 'utf8'));
  assert.deepEqual(qaKnownRed.entries, [], 'scripts/lib/qa-gate/known-red.json must have 0 entries');
  assert.deepEqual(rop6KnownRed.entries, [], 'scripts/lib/rop6-gate/known-red.json must have 0 entries');

  const ladderPlan = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/headless/lib/rop6-ladder-samples.plan.json'), 'utf8'));
  assert.equal(ladderPlan.samples.length, 11, 'all 11 sampled ladder plans exist');
  const blocked = ladderPlan.samples.filter((s) => s.blocked);
  assert.equal(blocked.length, 0, '0 samples remain blocked');
  for (const s of ladderPlan.samples) {
    assert.ok(Array.isArray(s.plan?.steps) && s.plan.steps.length > 0, `sample s${s.serial} has executable DSL steps`);
  }
});

test('Phase 4 Pack 6: all 5 unpinned internals are closed and verified', async () => {
  const deps = await buildDeps();

  // 1. Title SpriteGroup state slot table (cflUiSpriteGroup::ChangeState @T 0x246c68)
  assert.deepEqual(ROP6_SPRITEGROUP_STATE_SLOT, { '-1': null, 0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 3 });
  const fakeSlots = [0, 1, 2, 3, 4].map((d) => ({ set: 10, data: d }));
  assert.deepEqual(rop6SpriteGroupSlotForState(fakeSlots, 0), { set: 10, data: 0 });
  assert.deepEqual(rop6SpriteGroupSlotForState(fakeSlots, 5), { set: 10, data: 3 });
  assert.equal(rop6SpriteGroupSlotForState(fakeSlots, -1), null);

  // 2. EventTimer tutorial gate (Tutorial::Run(0x16) @T 0x1a56ec -> SET_08[0x16] switchId 21)
  assert.equal(ROP6_TIMER_TUTORIAL_SPEC.id, 0x16);
  assert.equal(ROP6_TIMER_TUTORIAL_SPEC.formId, 36);
  assert.equal(ROP6_TIMER_TUTORIAL_SPEC.switchId, 21);
  const row = roP6TutorialRow(deps.boot.tables, 0x16);
  assert.equal(row.switchId, 21);
  assert.deepEqual(row.steps, [502, 1]);
  const gs = createRoP6GameSwitch({});
  assert.equal(gs.getSwitchTutorial(21), 0);
  gs.setSwitchTutorial(21, ROP6_TIMER_TUTORIAL_SPEC.doneState);
  assert.equal(gs.getSwitchTutorial(21), 2);

  // 3. ScreenRate full-view & viewport callee pins (cflOpenglGraphics::flChangeViewport @T 0x27dea4)
  assert.equal(ROP6_SCREENRATE_FULLVIEW, 0x329dc);
  assert.equal(ROP6_SCREENRATE_VIEWPORT_CALLEE.symbol, 'cflOpenglGraphics::flChangeViewport');
  assert.equal(ROP6_SCREENRATE_VIEWPORT_CALLEE.vtblOffset, 0x18c);

  // 4. PlayVib safe navigator.vibrate guarded by option & feature check
  assert.equal(ROP6_OPT_VIB, 0x329da);
  const vibCalls = [];
  const origNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { vibrate: (ms) => { vibCalls.push(ms); return true; } },
  });
  try {
    const ctl = createRoP6AudioController({ tables: deps.boot.tables, vibEnabled: false });
    const off = ctl.execute({ k: 'PlayVib', start: 1, ms: 120 });
    assert.equal(off.vibrated, false, 'PlayVib respects vibEnabled=false');
    assert.equal(off.suppressed, true);
    assert.deepEqual(vibCalls, []);
    ctl.setVibOption(true);
    const on = ctl.execute({ k: 'PlayVib', start: 1, ms: 120 });
    assert.equal(on.vibrated, true, 'PlayVib fires navigator.vibrate when enabled');
    assert.deepEqual(vibCalls, [120]);
    const stop = ctl.execute({ k: 'PlayVib', start: 0 });
    assert.equal(stop.start, 0);
    assert.deepEqual(vibCalls, [120, 0]);
  } finally {
    if (origNav) Object.defineProperty(globalThis, 'navigator', origNav);
    else delete globalThis.navigator;
  }

  // 5. THEATER minigame ops 225..233 form re-keying
  for (let op = 225; op <= 233; op += 1) {
    assert.ok(ROP6_MINIGAME_OP_FORM[op] !== undefined, `THEATER minigame op ${op} is mapped`);
    assert.equal(rop6MinigameFormForOp(op), ROP6_MINIGAME_OP_FORM[op]);
  }
});

test('Phase 4 Pack 6: narrow Thumb-2 cflScriptBase/QTE sub-oracle passes --probe --verify (10/10 symbols, 104/104 checks)', () => {
  const out = execFileSync(
    process.execPath,
    [path.join(ROOT, 'scripts/run-python.mjs'), path.join(ROOT, 'tools/diff-harness/pack6_vm_oracle.py'), '--probe', '--verify'],
    { cwd: ROOT, encoding: 'utf8' },
  );
  const report = JSON.parse(out);
  assert.equal(report.probe.ok, true);
  assert.equal(report.probe.symbolCount, 10);
  assert.equal(report.verify.ok, true);
  assert.deepEqual(report.verify.mismatches, []);
  assert.ok(report.verify.passed >= 104, `expected >= 104 verified vectors, got ${report.verify.passed}`);
});

test('Phase 4 Pack 6: scripts/build.mjs deploy profile flags filter Pack 6 audio without deleting cut content', async () => {
  assert.deepEqual(parsePackSelection('1,2,3,4,5'), [1, 2, 3, 4, 5]);
  assert.deepEqual(parsePackSelection('6'), [6]);
  assert.deepEqual(parseBuildArgs(['--packs=6', '--audio=reachable']), { packs: [6], audioMode: 'reachable' });
  assert.deepEqual(parseBuildArgs(['--packs=1,2,3,4,5,6', '--audio=core']), { packs: [1, 2, 3, 4, 5, 6], audioMode: 'core' });
  assert.throws(() => parseBuildArgs(['--no-bundle']), /retired/);

  // Cut-content preservation on real repo disk (P6-01 12,982 MP3s incl. 587 unreferenced; P6-04 433.png)
  const audioFiles = fs.readdirSync(path.join(ROOT, 'public/assets6/audio')).filter((f) => f.endsWith('.mp3'));
  assert.equal(audioFiles.length, 12982, 'all 12,982 Pack 6 MP3s (incl. 587 unreferenced) preserved on disk');
  const bin433 = path.join(ROOT, 'reference/assets/rop6/files/000001.bin');
  assert.equal(fs.existsSync(bin433), true, '433.png preserved at reference/assets/rop6/files/000001.bin');
  assert.equal(fs.statSync(bin433).size, 41110, '433.png byte length intact');

  // Real isolated temp build verifying --packs=6 --audio=core runs bundled and stays strictly under 1 GiB SITE_LIMIT
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'rop6-p4-build-'));
  try {
    const coreRes = await runBuild({ distDir: dist, packs: [6], audioMode: 'core', quiet: true });
    assert.equal(coreRes.bundled, true, 'canonical build always bundles via devDependencies esbuild');
    assert.equal(fs.existsSync(path.join(dist, 'src')), false, 'dist/src/ is permanently retired');
    assert.equal(fs.existsSync(path.join(dist, 'pack-manifest.v2.json')), true, 'dist/pack-manifest.v2.json emitted');
    assert.ok(coreRes.total < SITE_LIMIT, `pack6 core build fits under SITE_LIMIT (${coreRes.total} < ${SITE_LIMIT})`);
    assert.equal(coreRes.profile.withinSiteLimit, true);
    assert.equal(coreRes.trees.assets6.decision, 'core');
    assert.equal(coreRes.trees.assets6.dropped, 12430, 'core drops voice + unreferenced MP3s in dist/ only');
    assert.equal(fs.existsSync(path.join(dist, 'assets')), false, '--packs=6 omits pack 1 assets from dist/');
    assert.equal(fs.existsSync(path.join(dist, 'assets6/audio/s472.mp3')), true, 'core retains BGM MP3');
    const distAudio = fs.readdirSync(path.join(dist, 'assets6/audio')).filter((f) => f.endsWith('.mp3'));
    assert.equal(distAudio.length, 552, 'core keeps 552 BGM+SFX MP3s in dist/');
    const afterSourceAudio = fs.readdirSync(path.join(ROOT, 'public/assets6/audio')).filter((f) => f.endsWith('.mp3'));
    assert.equal(afterSourceAudio.length, 12982, 'source public/assets6/audio/ untouched (0 deletions)');
  } finally {
    fs.rmSync(dist, { recursive: true, force: true });
  }
});

test('Phase 4 Pack 6: rop6-route-verify --climb reaches 7/7 live offline endings + 395002 (bridge clear-all) + honest 390002 record', async () => {
  const deps = await buildDeps();
  const climb = runClimb(deps, { head: 1010 });
  assert.deepEqual(
    climb.playerEndings.map((e) => e.id),
    [30006, 68012, 112150, 224003, 311003, 393010, 394004],
  );
  assert.deepEqual(climb.bridgeEndings.map((e) => e.id), [395002]);
  assert.deepEqual(climb.unreachableEndings.map((u) => u.id), [390002]);
  assert.equal(climb.unreachableEndings[0].shippedOp72Callers, 0);
  for (const e of climb.endings) {
    assert.equal(e.cleared, ROP6_CLEAR_ENDINGS.includes(e.id));
  }
});
