// @ts-check
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildSteps, hasBrowserSlot, parseRunReviewArgs, prepareOutDir } from '../../../tools/diff-harness/rop6_run_review.mjs';

const RUN_REVIEW_SCRIPT = fileURLToPath(new URL('../../../tools/diff-harness/rop6_run_review.mjs', import.meta.url));

const OUT = path.join('out');
const INTERACTION_NAMES = ['scratch', 'mono', 'typing', 'tutorial', 'cashhelp', 'passdecode', 'overlay', 'smallgoal', 'entry'];
const built = buildSteps(OUT, null);
const steps = [built.source, ...built.laneSteps, built.review];
const byId = new Map(steps.map((step) => [step.id, step]));

/** @param {string} id @returns {Set<string>} Transitive dependencies of id. */
function closure(id) {
  const seen = new Set();
  const stack = [...(byId.get(id)?.deps ?? [])];
  while (stack.length > 0) {
    const dep = stack.pop() ?? '';
    if (!dep || seen.has(dep)) continue;
    seen.add(dep);
    stack.push(...(byId.get(dep)?.deps ?? []));
  }
  return seen;
}

/** @param {string} id @param {string} rel @returns {boolean} */
const hasFile = (id, rel) => (byId.get(id)?.files ?? []).includes(path.join(OUT, rel));

test('planning exports are importable functions', () => {
  assert.equal(typeof parseRunReviewArgs, 'function');
  assert.equal(typeof prepareOutDir, 'function');
  assert.equal(typeof buildSteps, 'function');
  assert.equal(typeof hasBrowserSlot, 'function');
});

test('parseRunReviewArgs handles defaults and help', () => {
  assert.deepEqual(parseRunReviewArgs(['--out-dir', OUT]),
    { outDir: OUT, apk: null, jobs: 3, help: false, withDiagnostics: false, withInteractions: false });
  assert.deepEqual(parseRunReviewArgs(['--out-dir', OUT, '--apk', 'a.apk', '--jobs', '8']),
    { outDir: OUT, apk: 'a.apk', jobs: 8, help: false, withDiagnostics: false, withInteractions: false });
  assert.equal(parseRunReviewArgs(['--help']).help, true);
  assert.equal(parseRunReviewArgs(['-h']).help, true);
});

test('parseRunReviewArgs handles --with-diagnostics in both modes', () => {
  assert.equal(parseRunReviewArgs(['--out-dir', OUT]).withDiagnostics, false);
  assert.deepEqual(parseRunReviewArgs(['--out-dir', OUT, '--with-diagnostics']),
    { outDir: OUT, apk: null, jobs: 3, help: false, withDiagnostics: true, withInteractions: false });
  assert.equal(parseRunReviewArgs(['--out-dir', OUT, '--apk', 'a.apk', '--jobs', '2', '--with-diagnostics']).withDiagnostics, true);
});

test('parseRunReviewArgs handles --with-interactions independently in both modes', () => {
  assert.equal(parseRunReviewArgs(['--out-dir', OUT]).withInteractions, false);
  assert.deepEqual(parseRunReviewArgs(['--out-dir', OUT, '--with-interactions']),
    { outDir: OUT, apk: null, jobs: 3, help: false, withDiagnostics: false, withInteractions: true });
  assert.deepEqual(parseRunReviewArgs(['--help']),
    { outDir: '', apk: null, jobs: 3, help: true, withDiagnostics: false, withInteractions: false });
  const both = parseRunReviewArgs(['--out-dir', OUT, '--with-diagnostics', '--with-interactions']);
  assert.equal(both.withDiagnostics, true);
  assert.equal(both.withInteractions, true);
  assert.equal(parseRunReviewArgs(['--out-dir', OUT, '--with-diagnostics']).withInteractions, false);
  assert.equal(parseRunReviewArgs(['--out-dir', OUT, '--with-interactions']).withDiagnostics, false);
});

test('cli --help documents --with-interactions in the usage line', () => {
  const help = spawnSync(process.execPath, [RUN_REVIEW_SCRIPT, '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0);
  assert.ok(help.stdout.includes('--with-interactions'));
  assert.ok(help.stdout.includes('--with-diagnostics'));
  const usage = help.stdout.split('\n').find((line) => line.startsWith('Usage ')) ?? '';
  assert.ok(usage.includes('[--with-diagnostics] [--with-interactions]'));
  assert.ok(help.stdout.includes('nine independent interaction reviews'));
  assert.ok(help.stdout.includes('interactions/entry/entry.json'));
});

test('parseRunReviewArgs bounds jobs to 1 through 8', () => {
  for (const jobs of ['1', '2', '8']) {
    assert.equal(parseRunReviewArgs(['--out-dir', OUT, '--jobs', jobs]).jobs, Number(jobs));
  }
  for (const jobs of ['0', '9', '1.5', 'abc']) {
    assert.throws(() => parseRunReviewArgs(['--out-dir', OUT, '--jobs', jobs]), /--jobs/);
  }
  assert.throws(() => parseRunReviewArgs([]), /--out-dir is required/);
  assert.throws(() => parseRunReviewArgs(['--out-dir', OUT, '--bogus']), /Unknown option/);
  assert.throws(() => parseRunReviewArgs(['--out-dir', OUT, '--apk', '']), /--apk/);
});

test('prepareOutDir creates and accepts empty and rejects stale output', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rop6-run-review-'));
  try {
    const nested = path.join(tmp, 'a', 'b');
    prepareOutDir(nested);
    assert.equal(fs.statSync(nested).isDirectory(), true);
    prepareOutDir(nested);
    fs.writeFileSync(path.join(nested, 'stale.json'), '{}');
    assert.throws(() => prepareOutDir(nested), /must be new or empty/);
    const file = path.join(tmp, 'file');
    fs.writeFileSync(file, 'x');
    assert.throws(() => prepareOutDir(file), /is not a directory/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('form-paint is independent and form-images needs both inputs directly', () => {
  assert.deepEqual(byId.get('form-paint')?.deps, []);
  assert.equal(closure('form-paint').has('reference-theater'), false);
  assert.deepEqual(byId.get('form-images')?.deps, ['form-paint', 'reference-theater']);
  const deps = closure('form-images');
  assert.ok(deps.has('form-paint'));
  assert.ok(deps.has('reference-theater'));
});

test('form-replay needs web paint and both variant references', () => {
  const replay = byId.get('form-replay');
  assert.deepEqual(replay?.deps, ['form-paint', 'reference-theater', 'reference-original']);
  assert.equal(replay?.args[1], path.join('tools', 'diff-harness', 'pack6_form_replay.py'));
  assert.ok(replay?.args.includes('--dir'));
  assert.ok((replay?.args ?? []).includes(OUT));
  assert.ok(hasFile('form-replay', path.join('isolated', 'replay.json')));
});

test('trace-review is source independent with static and event pair inputs', () => {
  const deps = closure('trace-review');
  for (const id of ['native-all', 'web-all', 'native-events', 'web-events']) {
    assert.ok(deps.has(id));
  }
  assert.equal(deps.has('source'), false);
  assert.equal(byId.get('trace-review')?.deps.includes('source'), false);
});

test('lane graph has unique ids known deps and no cycle', () => {
  assert.equal(byId.size, steps.length);
  for (const step of steps) {
    for (const dep of step.deps) assert.ok(byId.has(dep));
  }
  const indegree = new Map(steps.map((step) => [step.id, step.deps.length]));
  const queue = steps.filter((step) => step.deps.length === 0).map((step) => step.id);
  let visited = 0;
  while (queue.length > 0) {
    const id = queue.shift() ?? '';
    visited += 1;
    for (const step of steps) {
      if (!step.deps.includes(id)) continue;
      indegree.set(step.id, (indegree.get(step.id) ?? 0) - 1);
      if (indegree.get(step.id) === 0) queue.push(step.id);
    }
  }
  assert.equal(visited, steps.length);
});

test('required lane outputs are declared', () => {
  const expected = [
    ['source', 'source.json'],
    ['reference-theater', 'reference-theater.json'],
    ['forms-theater', 'forms-theater.json'],
    ['reference-original', 'reference-original.json'],
    ['forms-original', 'forms-original.json'],
    ['diff-static', 'static.json'],
    ['diff-events', 'events.json'],
    ['trace-review', 'trace-images.json'],
    ['form-paint', path.join('isolated', 'web.json')],
    ['form-images', path.join('isolated', 'images.json')],
    ['form-replay', path.join('isolated', 'replay.json')],
    ['ui-audit', path.join('live', 'live.json')],
    ['visual-parity', path.join('visual', 'report.json')],
    ['review', 'report.html'],
    ['review', 'summary.json'],
  ];
  for (const [id, rel] of expected) assert.ok(hasFile(id, rel), `${id} should require ${rel}`);
});

test('apk is forwarded only to the source step', () => {
  const withApk = buildSteps(OUT, path.join('x.apk'));
  assert.ok(withApk.source.args.includes(path.join('x.apk')));
  const laneArgs = withApk.laneSteps.flatMap((step) => step.args);
  assert.equal(laneArgs.includes(path.join('x.apk')), false);
  assert.equal(built.source.args.includes('--apk'), false);
});

test('buildSteps without diagnostics keeps the 18 step default unchanged', () => {
  assert.deepEqual(buildSteps(OUT, null, false), buildSteps(OUT, null));
  assert.deepEqual(buildSteps(OUT, null, false, false), buildSteps(OUT, null));
  assert.equal(steps.length, 18);
  assert.equal(built.laneSteps.length, 16);
  for (const id of ['popup-review', 'episode-review', 'menu-review', 'cashshop-review']) {
    assert.equal(byId.has(id), false);
  }
  for (const name of INTERACTION_NAMES) assert.equal(byId.has(`${name}-review`), false);
  assert.deepEqual(byId.get('visual-parity')?.files, [path.join(OUT, 'visual', 'report.json')]);
});

test('buildSteps with diagnostics adds popup first and three unique steps after visual-parity', () => {
  const diag = buildSteps(OUT, null, true);
  const diagSteps = [diag.source, ...diag.laneSteps, diag.review];
  const diagById = new Map(diagSteps.map((step) => [step.id, step]));
  assert.equal(diagSteps.length, 22);
  assert.equal(diag.laneSteps.length, 20);
  assert.equal(diagById.size, diagSteps.length);
  for (const target of diagSteps) {
    for (const dep of target.deps) assert.ok(diagById.has(dep));
  }
  assert.equal(diag.laneSteps[0]?.id, 'popup-review');
  assert.deepEqual(diagById.get('popup-review')?.deps, []);
  assert.equal(hasBrowserSlot('popup-review', ['form-paint', 'ui-audit']), true);
  const visualIndex = diag.laneSteps.findIndex((step) => step.id === 'visual-parity');
  assert.ok(diag.laneSteps.findIndex((step) => step.id === 'popup-review') < visualIndex);
  for (const id of ['episode-review', 'menu-review', 'cashshop-review']) {
    assert.deepEqual(diagById.get(id)?.deps, ['visual-parity']);
    assert.ok(diag.laneSteps.findIndex((step) => step.id === id) > visualIndex);
  }
  for (const target of diag.laneSteps) {
    if (target.id !== 'popup-review') assert.equal(target.deps.includes('popup-review'), false, target.id);
  }
  assert.equal(diagSteps[diagSteps.length - 1]?.id, 'review');
});

test('diagnostic steps use pyCmd args without a nested launcher', () => {
  const diag = buildSteps(OUT, null, true);
  const diagById = new Map(diag.laneSteps.map((step) => [step.id, step]));
  const popup = diagById.get('popup-review');
  const episode = diagById.get('episode-review');
  const menu = diagById.get('menu-review');
  const cashshop = diagById.get('cashshop-review');
  assert.ok(popup?.args[0]?.endsWith(path.join('scripts', 'run-python.mjs')));
  assert.equal(popup?.args[1], path.join('tools', 'diff-harness', 'pack6_popup_review.py'));
  assert.deepEqual(popup?.args.slice(2), ['--out-dir', path.join(OUT, 'popup')]);
  assert.ok(episode?.args[0]?.endsWith(path.join('scripts', 'run-python.mjs')));
  assert.equal(episode?.args[1], path.join('tools', 'diff-harness', 'pack6_episode_review.py'));
  assert.ok(episode?.args.includes('--web'));
  assert.ok(episode?.args.includes(path.join(OUT, 'visual', 'episode_menu_default.web.png')));
  assert.ok(episode?.args.includes('--aligned-web'));
  assert.ok(episode?.args.includes(path.join(OUT, 'visual', 'episode_menu_default.tick45.png')));
  assert.ok(episode?.args.includes('--out-dir'));
  assert.ok(episode?.args.includes(path.join(OUT, 'episode')));
  assert.equal(menu?.args[1], path.join('tools', 'diff-harness', 'pack6_menu_review.py'));
  assert.ok(menu?.args.includes('--visual-dir'));
  assert.ok(menu?.args.includes(path.join(OUT, 'visual')));
  assert.ok(menu?.args.includes('--out-dir'));
  assert.ok(menu?.args.includes(path.join(OUT, 'menus')));
  assert.equal(cashshop?.args[1], path.join('tools', 'diff-harness', 'pack6_cashshop_review.py'));
  assert.ok(cashshop?.args.includes('--web'));
  assert.ok(cashshop?.args.includes(path.join(OUT, 'visual', 'cashshop_default.dismissed.png')));
  assert.ok(cashshop?.args.includes('--shop-web'));
  assert.ok(cashshop?.args.includes(path.join(OUT, 'visual', 'shop_default.web.png')));
  assert.ok(cashshop?.args.includes('--out-dir'));
  assert.ok(cashshop?.args.includes(path.join(OUT, 'cashshop')));
  for (const target of [popup, episode, menu, cashshop]) {
    assert.equal((target?.args ?? []).some((arg) => arg.includes('rop6_run_review.mjs')), false);
  }
});

test('diagnostic steps and diag visual-parity declare required outputs', () => {
  const diag = buildSteps(OUT, null, true);
  const diagById = new Map(diag.laneSteps.map((step) => [step.id, step]));
  /** @param {string} id @param {string} rel @returns {boolean} */
  const hasDiagFile = (id, rel) => (diagById.get(id)?.files ?? []).includes(path.join(OUT, rel));
  const expected = [
    ['popup-review', path.join('popup', 'popup.json')],
    ['episode-review', path.join('episode', 'episode.json')],
    ['episode-review', path.join('episode', 'native.png')],
    ['episode-review', path.join('episode', 'shared.png')],
    ['episode-review', path.join('episode', 'diff.png')],
    ['menu-review', path.join('menus', 'menus.json')],
    ['cashshop-review', path.join('cashshop', 'cashshop.json')],
    ['cashshop-review', path.join('cashshop', 'original.native.png')],
    ['cashshop-review', path.join('cashshop', 'theater.native.png')],
    ['cashshop-review', path.join('cashshop', 'shared.png')],
    ['cashshop-review', path.join('cashshop', 'shop.theater.native.png')],
    ['cashshop-review', path.join('cashshop', 'shop.original.native.png')],
    ['visual-parity', path.join('visual', 'episode_menu_default.tick45.png')],
    ['visual-parity', path.join('visual', 'episode_menu_default.tick45.json')],
    ['visual-parity', path.join('visual', 'cashshop_default.dismissed.png')],
    ['visual-parity', path.join('visual', 'mainmenu_rest.dismissed.png')],
    ['visual-parity', path.join('visual', 'collection_main.dismissed.png')],
  ];
  for (const [id, rel] of expected) assert.ok(hasDiagFile(id, rel), `${id} should require ${rel}`);
  const popupCases = ['ok', 'yn', 'bronze', 'silver', 'gold', 'points', 'cap', 'negative'];
  for (const name of popupCases) {
    assert.ok(hasDiagFile('popup-review', path.join('popup', `${name}.native.png`)));
    assert.ok(hasDiagFile('popup-review', path.join('popup', `${name}.web.png`)));
  }
  assert.deepEqual(diagById.get('popup-review')?.files, [
    path.join(OUT, 'popup', 'popup.json'),
    ...popupCases.flatMap((name) => [
      path.join(OUT, 'popup', `${name}.native.png`),
      path.join(OUT, 'popup', `${name}.web.png`),
    ]),
  ]);
  assert.equal(diagById.get('popup-review')?.files.length, 17);
  for (const name of ['collection_main', 'summary_default', 'mainmenu_rest', 'title_idle', 'options_default']) {
    assert.ok(hasDiagFile('menu-review', path.join('menus', `${name}.native.png`)));
  }
  assert.equal(hasFile('visual-parity', path.join('visual', 'episode_menu_default.tick45.png')), false);
  assert.equal(hasFile('visual-parity', path.join('visual', 'episode_menu_default.tick45.json')), false);
  assert.equal(hasFile('visual-parity', path.join('visual', 'cashshop_default.dismissed.png')), false);
  assert.equal(hasFile('visual-parity', path.join('visual', 'mainmenu_rest.dismissed.png')), false);
  assert.equal(hasFile('visual-parity', path.join('visual', 'collection_main.dismissed.png')), false);
  assert.deepEqual(diagById.get('visual-parity')?.files, [
    path.join(OUT, 'visual', 'report.json'),
    path.join(OUT, 'visual', 'episode_menu_default.tick45.png'),
    path.join(OUT, 'visual', 'episode_menu_default.tick45.json'),
    path.join(OUT, 'visual', 'cashshop_default.dismissed.png'),
    path.join(OUT, 'visual', 'mainmenu_rest.dismissed.png'),
    path.join(OUT, 'visual', 'collection_main.dismissed.png'),
  ]);
});

test('apk stays exclusive to source with diagnostics', () => {
  const apkPath = path.join('x.apk');
  const diag = buildSteps(OUT, apkPath, true);
  assert.ok(diag.source.args.includes(apkPath));
  for (const target of [...diag.laneSteps, diag.review]) {
    assert.equal(target.args.includes(apkPath), false, target.id);
    assert.equal(target.args.includes('--apk'), false, target.id);
  }
});

test('hasBrowserSlot caps exactly the four browser lanes at two active', () => {
  const browserIds = ['form-paint', 'form-replay', 'ui-audit', 'visual-parity'];
  const twoActive = ['form-paint', 'ui-audit'];
  for (const id of browserIds) {
    assert.equal(byId.has(id), true, id);
    assert.equal(hasBrowserSlot(id, []), true, id);
    assert.equal(hasBrowserSlot(id, ['form-paint']), true, id);
    assert.equal(hasBrowserSlot(id, twoActive), false, id);
    assert.equal(hasBrowserSlot(id, new Set(twoActive)), false, id);
  }
  for (const target of steps) {
    if (browserIds.includes(target.id)) continue;
    assert.equal(hasBrowserSlot(target.id, twoActive), true, target.id);
  }
  const afterCompletion = twoActive.filter((id) => id !== 'ui-audit');
  for (const id of browserIds) {
    assert.equal(hasBrowserSlot(id, afterCompletion), true, id);
  }
  assert.equal(hasBrowserSlot('visual-parity', []), true);
});

test('buildSteps with only interactions adds nine independent steps last', () => {
  const withInteractions = buildSteps(OUT, null, false, true);
  const allSteps = [withInteractions.source, ...withInteractions.laneSteps, withInteractions.review];
  const byId2 = new Map(allSteps.map((step) => [step.id, step]));
  assert.equal(allSteps.length, 27);
  assert.equal(withInteractions.laneSteps.length, 25);
  assert.equal(byId2.size, allSteps.length);
  for (const target of allSteps) {
    for (const dep of target.deps) assert.ok(byId2.has(dep), `${target.id} dep ${dep}`);
  }
  assert.deepEqual(withInteractions.laneSteps.slice(-9).map((step) => step.id),
    INTERACTION_NAMES.map((name) => `${name}-review`));
  assert.equal(allSteps[allSteps.length - 1]?.id, 'review');
  for (const id of ['popup-review', 'episode-review', 'menu-review', 'cashshop-review']) {
    assert.equal(byId2.has(id), false);
  }
  assert.deepEqual(byId2.get('visual-parity')?.files, [path.join(OUT, 'visual', 'report.json')]);
  for (const name of INTERACTION_NAMES) {
    const target = byId2.get(`${name}-review`);
    assert.deepEqual(target?.deps, []);
    assert.equal(hasBrowserSlot(`${name}-review`, ['form-paint', 'ui-audit']), true);
    for (const other of allSteps) assert.equal(other.deps.includes(`${name}-review`), false, other.id);
  }
});

test('interaction steps use pyCmd args with exact paths and declare one output each', () => {
  const withInteractions = buildSteps(OUT, null, false, true);
  const byId2 = new Map(withInteractions.laneSteps.map((step) => [step.id, step]));
  for (const name of INTERACTION_NAMES) {
    const target = byId2.get(`${name}-review`);
    assert.ok(target?.args[0]?.endsWith(path.join('scripts', 'run-python.mjs')), name);
    assert.equal(target?.args[1], path.join('tools', 'diff-harness', `pack6_${name}_review.py`));
    assert.deepEqual(target?.args.slice(2), ['--out-dir', path.join(OUT, 'interactions', name)]);
    assert.deepEqual(target?.files, [path.join(OUT, 'interactions', name, `${name}.json`)]);
    assert.deepEqual(target?.dirs, []);
    assert.equal((target?.args ?? []).some((arg) => arg.includes('rop6_run_review.mjs')), false);
  }
});

test('buildSteps with both flags keeps diagnostics and appends interactions', () => {
  const diag = buildSteps(OUT, null, true);
  const both = buildSteps(OUT, null, true, true);
  const allSteps = [both.source, ...both.laneSteps, both.review];
  const byId2 = new Map(allSteps.map((step) => [step.id, step]));
  assert.equal(allSteps.length, 31);
  assert.equal(both.laneSteps.length, 29);
  assert.equal(byId2.size, allSteps.length);
  assert.deepEqual(both.laneSteps.slice(0, diag.laneSteps.length), diag.laneSteps);
  assert.deepEqual(both.laneSteps.slice(-9).map((step) => step.id),
    INTERACTION_NAMES.map((name) => `${name}-review`));
  assert.equal(byId2.get('popup-review')?.deps.length, 0);
  for (const id of ['episode-review', 'menu-review', 'cashshop-review']) {
    assert.deepEqual(byId2.get(id)?.deps, ['visual-parity']);
  }
  for (const target of allSteps) {
    for (const dep of target.deps) assert.ok(byId2.has(dep), `${target.id} dep ${dep}`);
  }
});

test('apk stays exclusive to source with interactions and both flags', () => {
  const apkPath = path.join('x.apk');
  for (const builtSteps of [buildSteps(OUT, apkPath, false, true), buildSteps(OUT, apkPath, true, true)]) {
    assert.ok(builtSteps.source.args.includes(apkPath));
    for (const target of [...builtSteps.laneSteps, builtSteps.review]) {
      assert.equal(target.args.includes(apkPath), false, target.id);
      assert.equal(target.args.includes('--apk'), false, target.id);
    }
  }
});

test('final review receives --with-diagnostics only in diagnostics mode', () => {
  const plain = buildSteps(OUT, null);
  const diag = buildSteps(OUT, null, true);
  assert.deepEqual(plain.review.args.slice(1), ['--dir', OUT]);
  assert.deepEqual(diag.review.args.slice(1), ['--dir', OUT, '--with-diagnostics']);
  for (const target of [plain.source, ...plain.laneSteps, diag.source, ...diag.laneSteps]) {
    assert.equal(target.args.includes('--with-diagnostics'), false, target.id);
  }
});

test('review and lanes never receive --with-interactions', () => {
  const plain = buildSteps(OUT, null);
  const interactions = buildSteps(OUT, null, false, true);
  const diag = buildSteps(OUT, null, true);
  const both = buildSteps(OUT, null, true, true);
  assert.deepEqual(interactions.review.args.slice(1), ['--dir', OUT]);
  assert.deepEqual(both.review.args.slice(1), ['--dir', OUT, '--with-diagnostics']);
  for (const builtSteps of [plain, interactions, diag, both]) {
    for (const target of [builtSteps.source, ...builtSteps.laneSteps, builtSteps.review]) {
      assert.equal(target.args.includes('--with-interactions'), false, target.id);
    }
  }
});
