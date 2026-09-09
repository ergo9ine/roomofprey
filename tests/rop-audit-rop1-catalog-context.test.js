import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { catalogCharacterData } from '../tools/rop-audit/rop1-room-effects-fast-audit.mjs';
import { loadMiniExitModules } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { replayCatalogLane, compareCatalogLanes, nativeCatalogCommands, compareNativeCatalog } from '../tools/rop-audit/rop1-catalog-context-review.mjs';
import { runCpuJob } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { forkSession } from '../tools/rop-audit/rop1-route-branches-review.mjs';
import { drainStory, applyStoryAction } from '../tools/rop-audit/rop1-story-route-review.mjs';
import { checkpointMemory } from '../tools/rop-audit/rop1-checkpoint-fast-audit.mjs';
import { FIRST_CHAPTER_ROUTE } from './headless/first-chapter-data.mjs';
const root = resolve(import.meta.dirname, '..');
const temp = mkdtempSync(resolve(root, 'scratch/catalog-context-tests-'));
const fixture = (async () => {
  const app = await replayCatalogLane(root, 'app'), control = await replayCatalogLane(root, 'omitted-control');
  const m = await loadMiniExitModules(root);
  const n = await runCpuJob(root, nativeCatalogCommands(app.catalog), resolve(temp, 'native.json'));
  return { app, control, m, n };
})();

test('common room loader supplies app-backed immutable character lookup functions for all catalog rows', async () => {
  const { m, app } = await fixture, data = m.originalContext.characterData;
  assert.ok(Object.isFrozen(data)); assert.equal(app.catalog.length, 25);
  for (const c of app.catalog) { assert.equal(data.profileOfRow(c.row), c.profile); assert.equal(data.profileName(c.profile), c.name); }
  assert.throws(() => catalogCharacterData({ catalog: {}, catalogs: {} }));
});

test('all18 acquired ending routes retain instructions/profiles while omitted catalogs pollute menu candidates', async () => {
  const { app, control } = await fixture, r = compareCatalogLanes(app, control);
  assert.equal(r.summary.actions, 5207);
  // Round-21 corrections raise the unique executed-site census from the shipped
  // 6708: Approved ROP1-B171 inserts Map 19's cycle>=1 F28 arm (+9 instruction
  // sites), and Approved ROP1-B172 merges Map 22's entry so F25 runs (+21 sites)
  // while F0's trailing op 32(0) is replaced by op 32(100) (1 for 1): +30.
  // Approved ROP1-B270 adds Map 3's synthetic o33(6,4,0) zone re-hide
  // (APPROVED_CORRECTED_INSTRUCTION_SITES, synthetic: true): +1 site.
  // Approved ROP1-B383 / B384 / B385 add no site here: they are
  // APPROVED_SIDE_EFFECTS (src/game/vm.js) that change only door state /
  // zone visibility / cursor with no instruction-count difference, so the
  // unique-site census stays at the web census 6739 (the APK's 6708 plus
  // 31 approved-correction sites).
  assert.equal(app.summary.unique_sites, 6739);
  assert.equal(r.summary.instruction_sequences_equal, true); assert.equal(r.summary.terminal_profiles_equal, true);
  assert.equal(r.summary.changed_char_states, 5093); assert.equal(r.summary.changed_candidates, 5093);
  assert.equal(r.summary.changed_menu_domains, 4797);
  assert.ok(r.rows.every(row => row.inventory_and_use_equal));
});

test('first catalog omission witness retains the actual removed row and never calls it a game defect', async () => {
  const { app, control } = await fixture, first = compareCatalogLanes(app, control).rows[0].differences[0];
  assert.deepEqual(first.source, { ending: 0, phase: 'first-cycle', n: 4 });
  assert.equal(first.app_char_bank, '44041011010000'); assert.equal(first.control_char_bank, '44045011010000');
  assert.deepEqual(first.removed_candidates, [{ row: 8, profile: 4 }]);
  assert.equal(first.added_candidates.length, 0);
  await assert.rejects(replayCatalogLane(root, 'native'));
});

test('lost/reordered routes, corrupt banks, invented candidates and misleading totals cannot pass context comparison', async () => {
  const { app, control } = await fixture;
  for (const change of [x => x.rows.pop(), x => x.rows.reverse(), x => x.summary.actions++,
    x => x.rows[0].states[0].char_bank = '', x => x.rows[0].states[3].source.n++,
    x => x.rows[0].states[3].candidates[0].profile = 999,
    x => x.rows[0].states[3].candidates.push(x.rows[0].states[3].candidates[0]),
    x => x.rows[0].review = { error: 'route failed' }, x => x.rows[0].states.pop(),
    x => x.catalog_context.mode = 'omitted-control', x => x.catalog_context.loader_sha256 = 'changed']) {
    const bad = structuredClone(app); change(bad); assert.throws(() => compareCatalogLanes(bad, control));
  }
});

test('original ARM agrees with every RDI5 profile and 50 successive same-profile writes', async () => {
  const { m, app, n } = await fixture, r = compareNativeCatalog(m, app.catalog, n);
  assert.equal(r.profiles.length, 25); assert.equal(r.states.length, 50); assert.equal(r.differences, 0);
  assert.ok(nativeCatalogCommands(app.catalog).every(c => c.call || c.read));
});

test('native trace omissions/injections fail closed and a changed native getter remains a reported difference', async () => {
  const { m, app, n } = await fixture;
  for (const change of [x => x.observations.pop(), x => x.calls[9].args[0]++,
    x => x.observations.push({ supplied_state: { symbol: '_switchChar', hex: '00' } }),
    x => x.runtime_after.python += 'changed', x => x.guest_sha256 = '0'.repeat(64)]) {
    const bad = structuredClone(n); change(bad); assert.throws(() => compareNativeCatalog(m, app.catalog, bad));
  }
  const changed = structuredClone(n), o = changed.observations.find(o => o.call === 'CharListInfo_getProfile');
  o.r0 ^= 1; changed.calls.find(c => c.name === 'CharListInfo_getProfile').args_at_return[0] = o.r0;
  assert.equal(compareNativeCatalog(m, app.catalog, changed).differences, 1);
});

test('earned forks and real checkpoint save/load retain catalog dependencies without copying expected character bytes', async () => {
  const { m } = await fixture, s = new m.core.GameSession(m.originalContext);
  s.startNewGame(); drainStory(s);
  for (const step of FIRST_CHAPTER_ROUTE.slice(0, 3)) { applyStoryAction(m, s, step); drainStory(s); }
  const f = forkSession(s); assert.equal(f.characterData, s.characterData); assert.notEqual(f.game, s.game);
  const saves = await import(pathToFileURL(resolve(root, 'src/storage/saves.js')));
  const memory = checkpointMemory(), fingerprint = saves.fingerprintOf(JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'))));
  saves.saveGame(memory, saves.RUN_SLOT, s, { fingerprint, timerRemainingMs: 0 });
  const loaded = saves.loadGame(memory, saves.RUN_SLOT, { ...m.originalContext, profile: s.exportProfile() }, { fingerprint });
  assert.ok(loaded.session && !loaded.fallback);
  assert.equal(loaded.session.characterData.profileOfRow, m.originalContext.characterData.profileOfRow);
  assert.equal(loaded.session.characterData.profileName, m.originalContext.characterData.profileName);
});

test('context CLI rejects unknown/duplicate modes and existing output before launching workers', () => {
  const cli = resolve(root, 'tools/rop-audit/rop1-catalog-context-review.mjs');
  for (const args of [[], ['--worker', 'native'], ['--root', root, '--root', root], ['--output', cli], ['--unknown', '1']]) {
    const r = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', timeout: 10000, windowsHide: true });
    assert.notEqual(r.status, 0);
  }
});
