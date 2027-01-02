import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';

import {
  FUNCTION_SCOPE_RULES,
  extractFunctionRanges,
  messageOverlapsTouchedLines,
  parseNameStatusRenames,
  runStandardsCanary,
} from '../../../scripts/qa-standards.mjs';
import {
  analyzeArchitecture,
  buildArchBaseline,
  evaluateArchRatchet,
  extractModuleRefs,
  findLayerInversionsForFile,
  runArchCanary,
} from '../../../scripts/lib/qa-static-arch.mjs';
import { classifyTests, loadTiersConfig } from '../../../scripts/lib/qa-gate/classifier.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const espree = createRequire(import.meta.resolve('eslint'))('espree');

test('qa-standards: function-scope rules overlap the whole function body, not only the header line', async () => {
  for (const rule of ['complexity', 'max-lines-per-function', 'max-depth', 'max-nested-callbacks', 'max-params', 'max-statements']) {
    assert.equal(FUNCTION_SCOPE_RULES.has(rule), true, `${rule} must be function-scoped`);
  }

  const snippet = [
    'export function rop6ComplexCanary(flag) {',
    '  const rows = [];',
    '  if (flag) {',
    '    rows.push(1);',
    '  }',
    '  if (flag) {',
    '    rows.push(2);',
    '  }',
    '  if (flag) {',
    '    rows.push(3);',
    '  }',
    '  return rows;',
    '}',
  ].join('\n');
  const ast = espree.parse(snippet, { ecmaVersion: 'latest', sourceType: 'module', loc: true });
  const ranges = extractFunctionRanges(ast);
  assert.equal(ranges.length, 1, 'one function range extracted');
  assert.equal(ranges[0].startLine, 1);
  assert.equal(ranges[0].endLine, 13);

  // ESLint reports `complexity` on the declaration header (line 1); an edited
  // line deep inside the body must still be considered touched.
  const headerMessage = { ruleId: 'complexity', line: 1, column: 1, endLine: undefined };
  assert.equal(
    messageOverlapsTouchedLines(headerMessage, new Set([9]), ranges),
    true,
    'body edit inside the enclosing function must overlap',
  );
  assert.equal(
    messageOverlapsTouchedLines(headerMessage, new Set([ranges[0].endLine + 1]), ranges),
    false,
    'edit outside the function must not overlap',
  );
  assert.equal(
    messageOverlapsTouchedLines(headerMessage, new Set([9])),
    false,
    'without ranges the legacy header-only behaviour is the blind spot being fixed',
  );
  assert.equal(
    messageOverlapsTouchedLines({ ruleId: 'no-unused-vars', line: 1 }, new Set([9]), ranges),
    false,
    'non-function rules keep the direct message-span check',
  );

  const eslint = new ESLint({
    cwd: ROOT,
    overrideConfigFile: path.join(ROOT, 'eslint.standards.config.mjs'),
    fix: false,
  });
  const canary = await runStandardsCanary(eslint);
  assert.equal(canary.ok, true, `standards canary missed: ${canary.missing.join(', ')}`);
  assert.ok(canary.triggered.includes('max-depth'), 'canary must trip max-depth');
});

test('qa-standards: rename parsing consumes mixed name-status records without desync', () => {
  const nulText = 'M\0src/a.js\0A\0src/b.js\0R100\0src/old.js\0src/new.js\0D\0src/gone.js\0C090\0src/c.js\0src/d.js\0R085\0src/o2.js\0src/n2.js\0';
  assert.deepEqual(parseNameStatusRenames(nulText), new Set(['src/new.js', 'src/n2.js']));
});

test('qa-static-arch: synthetic core->render inversion and isolated unreachable src node are caught', async () => {
  const canary = runArchCanary(espree);
  assert.equal(canary.inversionCaught, true, 'synthetic core -> render import must be caught');
  assert.equal(canary.unreachableCaught, true, 'synthetic isolated src node must be caught');
  assert.equal(canary.ok, true);

  const refs = extractModuleRefs(espree, "import { fake } from '../render/fake.js';\nexport const value = fake;\n");
  const inversions = findLayerInversionsForFile('src/packs/rop2/core/__canary__.js', refs);
  assert.equal(inversions.length, 1);
  assert.equal(inversions[0].spec, '../render/fake.js');
  assert.equal(inversions[0].target, 'src/packs/rop2/render/fake.js');

  const dynamicRefs = extractModuleRefs(espree, "export async function loadLazy() { return import('./lazy.js'); }\n");
  assert.equal(dynamicRefs.some((ref) => ref.kind === 'dynamic' && ref.spec === './lazy.js'), true, 'literal dynamic import is a dependency edge');
  const urlRefs = extractModuleRefs(espree, "export const workerUrl = new URL('./worker.js', import.meta.url);\n");
  assert.equal(urlRefs.some((ref) => ref.kind === 'url' && ref.spec === './worker.js'), true, 'literal new URL(.js, import.meta.url) is a dependency edge');

  const analysis = analyzeArchitecture({ root: ROOT, espree });
  const reachable = new Set(analysis.reachableSrc);
  assert.equal(reachable.has('src/storage/cloud-saves.js'), true, 'src/storage/cloud-saves.js MUST be reachable via server/save-api.js');
  assert.equal(analysis.unreachableSrc.includes('src/storage/cloud-saves.js'), false);
  assert.equal(reachable.has('src/packs/rop1/index.js'), true, 'Pack 1 bootPack1 entry is reached by the literal dynamic import in src/entry.js');
  assert.equal(reachable.has('src/packs/rop1/adapters/session.js'), true, 'the Pack-1 session host is reached from the bootPack1 entry');
  assert.equal(reachable.has('src/packs/rop1/adapters/boot.js'), true, 'the Pack-1 boot lane is reached from the session host');

  const stageAbs = path.join(ROOT, 'scripts/rop4-stage.mjs');
  const stageRefs = extractModuleRefs(espree, fs.readFileSync(stageAbs, 'utf8'));
  const stageTargets = stageRefs
    .filter((ref) => ref.spec.startsWith('.'))
    .map((ref) => path.relative(ROOT, path.resolve(path.dirname(stageAbs), ref.spec)).split(path.sep).join('/'));
  assert.ok(stageTargets.length > 0, 'scripts/rop4-stage.mjs imports local modules');
  for (const target of stageTargets) {
    assert.equal(reachable.has(target), true, `rop4-stage dependency ${target} must be reachable`);
  }

  // Ratchet: only violations absent from the baseline count as new.
  const baseline = buildArchBaseline(analysis);
  assert.equal(baseline.schema, 'qa-static-arch-baseline/1');
  const drifted = {
    ...analysis,
    layerInversions: [
      ...analysis.layerInversions,
      { from: 'src/packs/rop2/core/__drift__.js', spec: '../ui/drift.js', line: 1, target: 'src/packs/rop2/ui/drift.js' },
    ],
    unreachableSrc: [...analysis.unreachableSrc, 'src/__drift_unreachable__.js'].sort(),
  };
  const ratchet = evaluateArchRatchet(drifted, baseline);
  assert.equal(ratchet.newInversions.length, 1, 'a baseline-absent inversion is new');
  assert.equal(ratchet.newInversions[0].from, 'src/packs/rop2/core/__drift__.js');
  assert.equal(ratchet.newUnreachable.includes('src/__drift_unreachable__.js'), true, 'a baseline-absent unreachable node is new');
  assert.equal(ratchet.legacyInversions, analysis.layerInversions.length, 'baselined inversions stay legacy');
});

test('qa-gate tiers: Pack 6 split suites classify as T1/T2/T3/T4 with zero unclassified files', () => {
  const tiersConfig = loadTiersConfig(path.join(ROOT, 'scripts/lib/qa-gate/tiers.json'));
  const classified = classifyTests(ROOT, tiersConfig);
  assert.deepEqual(classified.unclassified, [], 'every test file must classify');

  const byPath = new Map(classified.tests.map((entry) => [entry.path, entry]));
  const nativeOracle = byPath.get('tests/unit/rop6/rop6-vm-oracle-native.test.js');
  assert.ok(nativeOracle, 'rop6-vm-oracle-native.test.js is classified');
  assert.equal(nativeOracle.tier, 'T3');
  assert.equal(nativeOracle.pack, 'pack6');

  const buildProfile = byPath.get('tests/unit/rop6/rop6-build-profile.test.js');
  assert.ok(buildProfile, 'rop6-build-profile.test.js is classified');
  assert.equal(buildProfile.tier, 'T4');
  assert.equal(buildProfile.pack, 'pack6');
  assert.equal(buildProfile.exclusive, true);

  // Direct host/boot.js import makes this host-ast and therefore T2 rather than fast T1.
  const completion = byPath.get('tests/unit/rop6/p4-pack6-completion.test.js');
  assert.ok(completion, 'p4-pack6-completion.test.js is classified');
  assert.equal(completion.tier, 'T2');
  assert.equal(completion.tags.includes('host-ast'), true, 'p4-pack6-completion.test.js carries the host-ast tag');
  assert.equal(completion.pack, 'pack6');

  const tutorialClock = byPath.get('tests/unit/rop6/rop6-tutorial-clock.test.js');
  assert.ok(tutorialClock, 'rop6-tutorial-clock.test.js is classified');
  assert.equal(tutorialClock.tier, 'T1');
  assert.equal(tutorialClock.tags.includes('fast'), true, 'rop6-tutorial-clock.test.js carries the fast tag');
  assert.equal(tutorialClock.pack, 'pack6');

  const patchPolicy = byPath.get('tests/unit/shared/patch-policy-unify.test.js');
  assert.ok(patchPolicy, 'patch-policy-unify.test.js is classified');
  assert.equal(patchPolicy.pack, 'shared');
});

test('eslint.standards.config.mjs: zero non-existent explicit single-file entries', async () => {
  const config = (await import('../../../eslint.standards.config.mjs')).default;
  const explicitFiles = [];
  for (const block of config) {
    for (const pattern of block.files || []) {
      if (typeof pattern !== 'string' || pattern.startsWith('!')) continue;
      if (/[*?[\]{}]/.test(pattern)) continue;
      explicitFiles.push(pattern);
    }
  }
  const missing = explicitFiles.filter((rel) => !fs.existsSync(path.join(ROOT, rel)));
  assert.deepEqual(missing, [], `stale explicit single-file overrides: ${missing.join(', ')}`);

  const source = fs.readFileSync(path.join(ROOT, 'eslint.standards.config.mjs'), 'utf8');
  assert.equal(source.includes('src/platform/adapters/logger.js'), false, 'deleted logger override stays removed');
  assert.equal(source.includes('src/game/rop3/minigames/native.js'), false, 'deleted native minigame override stays removed');
});
