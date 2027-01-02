// Read-only loader availability gate. Import/plan never acquire or launch a runtime.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { parityJobs } from './rop1-parity-catalog.mjs';

const WORKER = 'rop1-mini-action-pixel-audit.mjs';
const JOBS = new Set(['pixel-mini-actions', 'pixel-mini-idle', 'mini-invalid4', 'mini-invalid5']);
const MAP_IDS = Object.freeze([...Array.from({ length: 52 }, (_, id) => id), ...Array.from({ length: 19 }, (_, id) => id + 100)]);
const RECORDS = '.analysis/rop1/analysis/records';
const MAX_FILE_BYTES = 64 * 1024 * 1024;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const inside = (root, path) => { const part = relative(root, path); return part !== '' && !isAbsolute(part)
  && part !== '..' && !part.startsWith('..' + sep); };
// Exact direct reads/import entries in loadDialogueChoiceModules (122..133),
// loadRoomModules (118..132), loadMiniExitModules (78..82), compareCase
// (375..387) and createMiniExitDomFactory (111..114). Import transitive/resource
// closure is still the separate inputClosure/runtime admission's responsibility.
// Pack 1's host is the modular `src/packs/rop1/` corpus (host lanes + index),
// not the retired single-file host entry.
const ROP1_HOST_FILES = Object.freeze([
  'src/packs/rop1/adapters/audio.js',
  'src/packs/rop1/adapters/boot.js',
  'src/packs/rop1/adapters/choice-terminal.js',
  'src/packs/rop1/adapters/chrome-frame.js',
  'src/packs/rop1/adapters/dialogue-reveal.js',
  'src/packs/rop1/adapters/frame-loop.js',
  'src/packs/rop1/adapters/input-router.js',
  'src/packs/rop1/adapters/keyboard-router.js',
  'src/packs/rop1/adapters/menus-secondary.js',
  'src/packs/rop1/adapters/minigames.js',
  'src/packs/rop1/adapters/minimap-hud.js',
  'src/packs/rop1/adapters/options-saves.js',
  'src/packs/rop1/adapters/room-paint.js',
  'src/packs/rop1/adapters/session-actions.js',
  'src/packs/rop1/adapters/session.js',
  'src/packs/rop1/adapters/stack.js',
  'src/packs/rop1/adapters/state.js',
  'src/packs/rop1/adapters/title-front.js',
  'src/packs/rop1/adapters/world-input.js',
  'src/packs/rop1/index.js',
]);
const FIXED_FILES = Object.freeze([
  'public/assets/manifest.json', 'public/assets/sprites.json', 'public/assets/maps.json',
  'public/assets/font.json', 'public/assets/catalogs.json',
  'tests/native-network-menu.test.js', 'tests/minigames-view.test.js', ...ROP1_HOST_FILES,
  'src/packs/rop1/application/vm.js', 'src/platform/classic/script.js', 'src/resources/assets.js', 'src/resources/sprites.js', 'src/resources/maps.js',
  'src/platform/classic/font.js', 'src/platform/classic/text.js', 'src/platform/classic/scene.js', 'src/platform/classic/viewport.js', 'src/platform/classic/background.js',
  'src/packs/rop1/application/player-actions.js', 'src/packs/rop1/presentation/ui/native-choice.js', 'src/packs/rop1/domain/native-choice-state.js', 'src/packs/rop1/presentation/ui/panels.js',
  'src/platform/classic/classic-renderer.js', 'src/platform/classic/scene-plan.js',
  'tests/helpers/legacy-canvas2d-renderer.js', 'src/packs/rop1/presentation/render/native-cursor.js', 'src/resources/catalogs.js',
  'src/platform/classic/state.js', 'src/packs/rop1/presentation/minigames/view.js', 'src/packs/rop1/presentation/minigames/index.js', 'src/packs/rop1/domain/native-random.js', 'src/platform/classic/native-hud.js',
]);
const SCOPE = 'FIXED_MINI_ACTION_LOADER_REQUIRED_INPUTS_ONLY_NOT_COMPLETE_WORKER_INVENTORY';
const NOT_CHECKED = Object.freeze([
  'Availability and declared map-record SHA do not prove semantic/game/pixel parity or original APK provenance.',
  'Separate source/runtime inputClosure admission, native/APK inputs, raster members and transitive/dynamic imports remain required.',
  'Other registered workers are NOT_APPLICABLE here, not certified dependency-complete.',
  'These read-only checks are not an atomic filesystem snapshot or a launch-time TOCTOU/security guarantee.',
]);

/** Known catalog selections only. No fs call and no worker-path override. */
export function requiredInputPlan(selection = 'all') {
  const selected = parityJobs(selection), applicable = selected.filter(job => JOBS.has(job.name));
  for (const job of applicable) assert.equal(job.tool, WORKER, 'Fixed mini-action worker contract changed');
  return {
    schema: 'rop1-required-input-plan-v1', scope: SCOPE,
    selected_jobs: selected.map(job => job.name), applicable_jobs: applicable.map(job => job.name),
    not_applicable_jobs: selected.filter(job => !JOBS.has(job.name)).map(job => job.name),
    worker: applicable.length ? WORKER : null,
    loader_chain: applicable.length ? ['loadMiniExitModules', 'loadRoomModules', 'loadDialogueChoiceModules', 'readCursorCorpus'] : [],
    fixed_files: applicable.length ? [...FIXED_FILES] : [],
    record_expansion: applicable.length ? { directory: RECORDS, maps: 'public/assets/maps.json', manifest: 'public/assets/manifest.json',
      field: 'maps[*].path', path_pattern: '^mf/_FILE_M_\\d{2,3}$', transform: "name.replace('/', '_') + '.bin'",
      expected_map_ids: [...MAP_IDS] } : null,
    not_checked: [...NOT_CHECKED],
  };
}

function regularNonemptyFile(root, name) {
  const path = resolve(root, name); assert.ok(inside(root, path), 'Required input outside declared root');
  let component = root;
  for (const [index, segment] of name.split('/').entries()) {
    component = resolve(component, segment);
    const stat = lstatSync(component);
    assert.equal(stat.isSymbolicLink(), false, 'Required input link/junction forbidden');
    if (index < name.split('/').length - 1) assert.ok(stat.isDirectory(), 'Required input ancestor must be a directory');
    else { assert.ok(stat.isFile() && stat.size > 0 && stat.size <= MAX_FILE_BYTES, 'Required input must be a bounded nonempty regular file');
      assert.equal(stat.nlink, 1, 'Required input hard link forbidden'); }
  }
  assert.ok(inside(root, realpathSync(path)), 'Required input real path outside declared root');
  let fd;
  try {
    fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    const before = fstatSync(fd); assert.ok(before.isFile() && before.nlink === 1 && before.size > 0 && before.size <= MAX_FILE_BYTES);
    const bytes = readFileSync(fd), after = fstatSync(fd);
    assert.deepEqual([after.dev, after.ino, after.size, after.mtimeMs, after.ctimeMs],
      [before.dev, before.ino, before.size, before.mtimeMs, before.ctimeMs], 'Required input changed during read');
    assert.equal(bytes.length, before.size, 'Required input byte length changed');
    return bytes;
  } finally { if (fd !== undefined) closeSync(fd); }
}
function jsonSource(bytes) {
  const source = bytes.toString('utf8'); assert.ok(Buffer.from(source).equals(bytes), 'Exact UTF8 required input JSON');
  return JSON.parse(source);
}

/**
 * Read-only, before native/guest launch. Failure throws with .diagnostic retaining
 * partial pins and every detected problem. Success pins must still be bound to
 * the separately saved inputClosure by the caller; no launch is performed here.
 */
export function preflightRequiredInputs(root, selection = 'all') {
  assert.ok(typeof root === 'string' && root.length > 0, 'Explicit checkout root required');
  const plan = requiredInputPlan(selection); root = resolve(root);
  const result = { schema: 'rop1-required-inputs-v1', scope: SCOPE, status: plan.applicable_jobs.length ? 'REQUIRED_INPUTS_PRESENT' : 'NOT_APPLICABLE',
    root, selected_jobs: plan.selected_jobs, applicable_jobs: plan.applicable_jobs, not_applicable_jobs: plan.not_applicable_jobs,
    worker: plan.worker, pins: [], record_count: 0, failures: [], not_checked: [...NOT_CHECKED] };
  if (!plan.applicable_jobs.length) return result;
  const contents = new Map(), seen = new Set();
  const reject = (path, error) => result.failures.push({ path, reason: String(error?.message ?? error) });
  const read = (name, expectedSha) => {
    assert.ok(!seen.has(name), 'Duplicate required input path'); seen.add(name);
    try {
      const bytes = regularNonemptyFile(root, name), digest = sha(bytes);
      if (expectedSha !== undefined) assert.equal(digest, expectedSha, 'Required original map record differs from manifest SHA');
      result.pins.push({ path: resolve(root, name), relative_path: name, bytes: bytes.length, sha256: digest }); contents.set(name, bytes); return bytes;
    } catch (error) { reject(name, error); return null; }
  };
  let rootValid = false;
  try {
    const stat = lstatSync(root); assert.ok(stat.isDirectory() && !stat.isSymbolicLink(), 'Checkout root must be a real directory, not a link/junction');
    assert.equal(relative(root, realpathSync(root)), '', 'Checkout root must have its canonical real path'); rootValid = true;
  } catch (error) { reject('.', error); }
  if (rootValid) {
    for (const name of plan.fixed_files) read(name);
    const documents = new Map();
    for (const name of plan.fixed_files.filter(path => path.endsWith('.json'))) if (contents.has(name)) {
      try { documents.set(name, jsonSource(contents.get(name))); } catch (error) { reject(name, error); }
    }
    try {
      const maps = documents.get(plan.record_expansion.maps), manifest = documents.get(plan.record_expansion.manifest);
      assert.ok(maps && Array.isArray(maps.maps) && manifest && Array.isArray(manifest.records), 'Required map/manifest JSON unavailable for record expansion');
      assert.deepEqual(maps.maps.map(map => map?.id), MAP_IDS, 'Exact original NPC map order/census required');
      const names = new Set(), records = [];
      for (const map of maps.maps) {
        assert.ok(typeof map.path === 'string' && /^mf\/_FILE_M_\d{2,3}$/.test(map.path), 'Fixed original map record path required');
        assert.equal(Number(map.path.split('_').at(-1)), map.id, 'Original map record identity must match map ID');
        assert.ok(!names.has(map.path), 'Duplicate original map record name'); names.add(map.path);
        const matches = manifest.records.filter(record => record && record.name === map.path);
        assert.equal(matches.length, 1, 'Exactly one manifest record for every original map');
        assert.match(matches[0].sha256 ?? '', /^[0-9a-f]{64}$/, 'Declared original map record SHA required');
        records.push({ path: RECORDS + '/' + map.path.replace('/', '_') + '.bin', sha256: matches[0].sha256 });
      }
      result.record_count = records.length;
      for (const record of records) read(record.path, record.sha256);
    } catch (error) { reject(RECORDS, error); }
  }
  if (result.failures.length) {
    result.status = 'REQUIRED_INPUTS_REJECTED';
    const error = new Error('ROP1_REQUIRED_INPUTS_UNAVAILABLE: ' + result.failures.map(failure => failure.path + ': ' + failure.reason).join('; '));
    error.code = 'ROP1_REQUIRED_INPUTS_UNAVAILABLE'; error.diagnostic = structuredClone(result); throw error;
  }
  return structuredClone(result);
}
