#!/usr/bin/env node
// Correct app dependency versus the former omitted-catalog CONTROL. The latter
// is a harness defect, never a second game implementation or native oracle.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadMiniExitModules } from './rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';
import { readEndingPlans, replayEnding } from './rop1-all-endings-review.mjs';
import { earnedMenuActions } from './rop1-earned-actions-review.mjs';
import { objectRunnerFiles } from './rop1-residual-object-review.mjs';
import { runCpuJob, sha } from './rop1-cpu-render-harness.mjs';
import { fixedBank } from './rop1-checkpoint-fast-audit.mjs';
import { validateCallTrace } from './rop1-residual-timer-review.mjs';
import { STORY_BOOT } from './rop1-native-story-review.mjs';
const HERE = dirname(fileURLToPath(import.meta.url));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const fingerprint = root => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true }));

export async function replayCatalogLane(root, lane) {
  assert.ok(['app', 'omitted-control'].includes(lane));
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m);
  assert.ok(m.originalContext.characterData, 'The common loader must supply the actual app dependency');
  if (lane === 'omitted-control') m.originalContext = { ...m.originalContext, characterData: undefined };
  const { plans, prefix, inputs } = await readEndingPlans(root), rows = [];
  for (let id = 0; id < 18; id++) {
    const states = [];
    const r = replayEnding(m, corpus, id, plans.get(id), prefix, { onBeforeAction(s, source) {
      states.push({ source, map: s.mapId, char_bank: Buffer.from(fixedBank(s.game.charBytes, 7)).toString('hex'),
        candidates: m.actions.unlockedCharacters(s.snapshot(), m.catalogs).map(x => ({ row: x.row, profile: x.profile })),
        menu_actions: earnedMenuActions(m, s), inventory: [...s.game.itemSlots], use: [...s.game.useData] });
    } });
    rows.push({ id, status: r.status, review: r.review, planned: r.planned, actions: r.rows.length,
      states, executed: r.executed, terminal: r.terminal, profile: r.profile });
  }
  assert.ok([...inputs].every(([p, h]) => sha(readFileSync(resolve(root, p))) === h));
  const catalog = Array.from({ length: m.catalog.getRowCount(m.catalogs, 5) }, (_, row) => {
    const profile = m.catalog.getCharacterProfile(m.catalogs, row);
    return { row, profile, name: m.catalog.getProfileName(m.catalogs, profile) };
  });
  return { lane, original_map_digest: corpus.raw_map_digest, catalog_context: { ...m.catalogContext, mode: lane }, input_sha256: Object.fromEntries(inputs), catalog, rows,
    summary: { endings: rows.length, replayed: rows.filter(r => r.review === null).length,
      actions: rows.reduce((n, r) => n + r.actions, 0), instruction_observations: rows.reduce((n, r) => n + r.executed.length, 0),
      unique_sites: new Set(rows.flatMap(r => r.executed.map(JSON.stringify))).size },
    limits: ['This compares a corrected web-model dependency with the former degraded harness, not native-game parity',
      'Historical route stimuli, supplied animation receipts and rule-level minigame inputs remain explicit boundaries',
      'Same fixed ending routes do not close arbitrary menu/action sequences; previous branch coverage must be re-earned'] };
}

export function nativeCatalogCommands(catalog) {
  assert.ok(catalog.length > 0 && catalog.length <= 28);
  assert.deepEqual(catalog.map(c => c.row), Array.from({ length: catalog.length }, (_, i) => i));
  return [...STORY_BOOT.map(call => ({ call })),
    ...catalog.map(c => ({ call: 'CharListInfo_getProfile', args: [c.row] })),
    ...[1, 2].flatMap(value => catalog.flatMap(c => [{ call: 'setSwitchChar', args: [c.row, value] },
      { read: { symbol: '_switchChar', size: 7 } }]))];
}
export function compareNativeCatalog(m, catalog, n) {
  validateCallTrace(nativeCatalogCommands(catalog), n);
  assert.equal(n.guest_sha256, 'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930');
  assert.equal(n.apk_sha256, 'f59c1a42021bb78f36ab18706e0c29796f748ec5b1a0f70cfc348fc4e63a846a');
  assert.equal(n.vfs_sha256, '5d4c04ceb8f6e5c1ae6ce1285ace93cb557003ca0f34ab51475ddfa394697c6b');
  assert.deepEqual(n.runtime_before, n.runtime_after);
  assert.ok(n.calls.every(c => c.pc === 0x200ff000 && c.instruction_limit === 0 && c.timeout_ms === 30000));
  const actual = n.observations.filter(o => o.call === 'CharListInfo_getProfile');
  const profiles = catalog.map((c, i) => ({ row: c.row, native: actual[i].r0, web: c.profile, equal: actual[i].r0 === c.profile }));
  const reads = n.observations.filter(o => o.read), s = new m.core.GameSession(m.originalContext), states = [];
  assert.ok(s.characterData, 'App constructor dependency is required');
  for (const value of [1, 2]) for (const c of catalog) {
    // Actual implementation of the native setSwitchChar body; direct low-level
    // control inputs, not a claim that these states were earned in a story.
    s.clearSameProfileRows(c.row); m.state.setSwitchChar(s.game, c.row, value);
    const web = Buffer.from(fixedBank(s.game.charBytes, 7)).toString('hex'), native = reads[states.length].hex;
    states.push({ row: c.row, value, native, web, equal: native === web });
  }
  return { profiles, states, differences: profiles.filter(r => !r.equal).length + states.filter(r => !r.equal).length,
    scope: 'Original RDI5 profile getters and low-level same-profile writes; not full menu or whole-game native replay' };
}

export function compareCatalogLanes(app, control) {
  assert.equal(app.lane, 'app'); assert.equal(control.lane, 'omitted-control');
  assert.equal(app.original_map_digest, control.original_map_digest);
  assert.equal(app.catalog_context.mode, 'app'); assert.equal(control.catalog_context.mode, 'omitted-control');
  assert.deepEqual(app.catalog_context, { ...control.catalog_context, mode: 'app' });
  assert.deepEqual(app.input_sha256, control.input_sha256); assert.deepEqual(app.catalog, control.catalog);
  for (const lane of [app, control]) {
    assert.deepEqual(lane.rows.map(r => r.id), Array.from({ length: 18 }, (_, i) => i));
    assert.ok(lane.rows.every(r => r.review === null && r.status === 'MODEL_ROUTE_REPLAYED' && r.actions === r.planned && r.states.length === r.actions));
    assert.equal(lane.summary.endings, lane.rows.length); assert.equal(lane.summary.replayed, lane.rows.length);
    assert.equal(lane.summary.actions, lane.rows.reduce((n, r) => n + r.actions, 0));
    for (const row of lane.rows) for (const s of row.states) {
      assert.match(s.char_bank, /^[0-9a-f]{14}$/); assert.equal(s.source.ending, row.id);
      assert.equal(new Set(s.candidates.map(c => c.row)).size, s.candidates.length);
      for (const c of s.candidates) assert.equal(lane.catalog.find(r => r.row === c.row)?.profile, c.profile);
    }
  }
  const rows = app.rows.map((a, i) => {
    const b = control.rows[i]; assert.equal(a.actions, b.actions);
    const differences = [];
    for (const [j, s] of a.states.entries()) {
      const t = b.states[j]; assert.deepEqual(s.source, t.source); assert.equal(s.map, t.map);
      const removedCandidates = t.candidates.filter(c => !s.candidates.some(x => x.row === c.row));
      const addedCandidates = s.candidates.filter(c => !t.candidates.some(x => x.row === c.row));
      const menuEqual = same(s.menu_actions, t.menu_actions), charsEqual = s.char_bank === t.char_bank;
      if (!charsEqual || removedCandidates.length || addedCandidates.length || !menuEqual)
        differences.push({ source: s.source, map: s.map, app_char_bank: s.char_bank, control_char_bank: t.char_bank,
          removed_candidates: removedCandidates, added_candidates: addedCandidates,
          app_menu_actions: s.menu_actions.length, control_menu_actions: t.menu_actions.length, menu_equal: menuEqual });
    }
    return { id: a.id, actions: a.actions, instruction_sequence_equal: same(a.executed, b.executed),
      terminal_equal: same(a.terminal, b.terminal), profile_equal: same(a.profile, b.profile),
      inventory_and_use_equal: a.states.every((s, j) => same(s.inventory, b.states[j].inventory) && same(s.use, b.states[j].use)),
      changed_char_states: differences.filter(d => d.app_char_bank !== d.control_char_bank).length,
      changed_candidates: differences.filter(d => d.removed_candidates.length || d.added_candidates.length).length,
      changed_menu_domains: differences.filter(d => !d.menu_equal).length, differences };
  });
  return { rows, summary: { endings: rows.length, actions: rows.reduce((n, r) => n + r.actions, 0),
    instruction_sequences_equal: rows.every(r => r.instruction_sequence_equal), terminal_profiles_equal: rows.every(r => r.terminal_equal && r.profile_equal),
    changed_char_states: rows.reduce((n, r) => n + r.changed_char_states, 0), changed_candidates: rows.reduce((n, r) => n + r.changed_candidates, 0),
    changed_menu_domains: rows.reduce((n, r) => n + r.changed_menu_domains, 0) } };
}

async function childLane(root, lane, output) {
  assert.ok(!existsSync(output));
  return new Promise((done, reject) => {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), '--root', root, '--worker', lane, '--output', output],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = ''; child.stdout.on('data', () => {}); child.stderr.on('data', x => { stderr += x; }); child.on('error', reject);
    child.on('close', code => {
      try {
        if (code || !existsSync(output)) throw new Error(`Catalog lane ${lane} failed: ${code}; ${stderr}`);
        const r = JSON.parse(readFileSync(output)); assert.equal(r.sealed, true); done(r);
      } catch (e) { reject(e); }
    });
  });
}
async function main() {
  let root = process.cwd(), output, worker; const flags = new Set(), args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const k = args[i]; assert.ok(['--root', '--output', '--worker'].includes(k) && !flags.has(k) && args[i + 1] && !args[i + 1].startsWith('--')); flags.add(k);
    const v = args[++i]; if (k === '--worker') { assert.ok(['app', 'omitted-control'].includes(v)); worker = v; }
    else if (k === '--root') root = resolve(v); else output = resolve(v);
  }
  assert.ok(output && !existsSync(output));
  const before = fingerprint(root), files = objectRunnerFiles(), started = performance.now(); let review, jobs, native;
  if (worker) review = await replayCatalogLane(root, worker);
  else {
    const paths = ['app', 'omitted-control'].map(lane => `${output}.${lane}.json`); assert.ok(paths.every(p => !existsSync(p)));
    const lanes = await Promise.all(['app', 'omitted-control'].map((lane, i) => childLane(root, lane, paths[i])));
    review = compareCatalogLanes(lanes[0], lanes[1]);
    jobs = lanes.map((r, i) => ({ path: paths[i], sha256: sha(readFileSync(paths[i])), lane: r.lane, sealed: r.sealed, summary: r.summary }));
    const m = await loadMiniExitModules(root), path = `${output}.native.json`;
    const n = await runCpuJob(root, nativeCatalogCommands(lanes[0].catalog), path);
    native = { path, sha256: sha(readFileSync(path)), ...compareNativeCatalog(m, lanes[0].catalog, n) };
  }
  const after = fingerprint(root), filesAfter = objectRunnerFiles(), sealed = before.fingerprint === after.fingerprint && same(files, filesAfter);
  const result = { schema_version: 1, pack: 1, audit_kind: 'app-catalog-versus-omitted-audit-context', full_pack_parity: 'NOT_PROVEN',
    status: sealed && (!worker || review.summary.replayed === 18) ? (worker ? 'CATALOG_LANE_REPLAYED' : 'AUDIT_CONTEXT_IMPACT_REVIEWED') : 'INCOMPLETE',
    source_before: before, source_after: after, runner_sha256: sha(JSON.stringify(files)), runner_files: files,
    sealed, ...review, ...(jobs ? { jobs, native, parallelism: 2 } : {}), duration_ms: Math.round(performance.now() - started) };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ output, status: result.status, sealed, summary: result.summary, duration_ms: result.duration_ms }));
  process.exitCode = result.status === 'INCOMPLETE' ? 2 : 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
