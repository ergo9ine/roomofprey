// M5d-1 contract test: enforces 4-layer Clean Architecture layout, role-based
// kebab-case filenames, zero top-level mutable let singletons, zero layer
// inversions, and DI isolation across Classic platform + Packs 1-4.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as espree from 'espree';

import { analyzeArchitecture } from '../../../scripts/lib/qa-static-arch.mjs';
import { SteamMotionTracker } from '../../../src/packs/rop1/domain/minigames/steam.js';
import { createRop2Cadence } from '../../../src/packs/rop2/domain/cadence.js';
import { createRop4NativeFontStore } from '../../../src/packs/rop4/presentation/render/native-font.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const CLASSIC_PACKS = ['rop1', 'rop2', 'rop3', 'rop4'];
const EXPECTED_ROOT_ENTRIES = ['adapters', 'application', 'descriptor.js', 'domain', 'index.js', 'presentation'];
const KEBAB_JS_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*\.js$/;
const RETIRED_FUSED_NAMES = new Set([
  'cursordraw.js',
  'dialoguepaint.js',
  'efont.js',
  'endingscreen.js',
  'frontmenu.js',
  'gameover.js',
  'mainmenu.js',
  'mapdraw.js',
  'missionpop.js',
  'mxfont.js',
  'mxtext.js',
  'nativefont.js',
  'netmenu.js',
  'objectrt.js',
  'optmenu.js',
  'parpaint.js',
  'quickmenu.js',
  'quicksave.js',
  'roomfx.js',
  'roompaint.js',
  'selectbar.js',
  'showtitle.js',
  'spritedef.js',
  'startconfirm.js',
  'startmenu.js',
  'timerhud.js',
  'titleflow.js',
  'uidata.js',
  'uigfx.js',
  'uisprite.js',
  'battlehost.js',
  'bigpopup.js',
  'eventmgr.js',
  'eventpresenter.js',
  'facemachine.js',
  'framehost.js',
  'frontmount.js',
  'qtehost.js',
  'routehost.js',
  'uicore.js',
  'uitext.js',
  'gamehud.js',
]);

/**
 * @param {string} dir
 * @param {string[]} [out]
 * @returns {string[]}
 */
function walkJsFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkJsFiles(full, out);
    else if (entry.isFile() && entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

/**
 * @param {string} absFile
 * @returns {number}
 */
function countTopLevelLet(absFile) {
  const src = fs.readFileSync(absFile, 'utf8');
  const ast = espree.parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  let count = 0;
  for (const node of ast.body) {
    if (node.type === 'VariableDeclaration' && node.kind === 'let') count += node.declarations.length;
  }
  return count;
}

test('Classic packs 1-4 expose only the 4-layer Clean Architecture root layout', () => {
  for (const pack of CLASSIC_PACKS) {
    const entries = fs.readdirSync(path.join(ROOT, 'src/packs', pack)).sort();
    assert.deepEqual(entries, EXPECTED_ROOT_ENTRIES, `${pack} root layout drifted`);
  }
});

test('analyzeArchitecture reports zero layer inversions and zero unreachable src modules', () => {
  const analysis = analyzeArchitecture({ root: ROOT, espree });
  assert.deepEqual(analysis.layerInversions, [], 'expected 0 architecture layer inversions');
  assert.deepEqual(analysis.unreachableSrc, [], 'expected 0 unreachable src modules');
});

test('Classic platform + Packs 1-4 contain zero top-level mutable let singletons', () => {
  const dirs = ['src/platform/classic', ...CLASSIC_PACKS.map((p) => `src/packs/${p}`)];
  /** @type {string[]} */
  const offenders = [];
  for (const relDir of dirs) {
    for (const file of walkJsFiles(path.join(ROOT, relDir))) {
      const lets = countTopLevelLet(file);
      if (lets > 0) offenders.push(`${path.relative(ROOT, file)} (${lets})`);
    }
  }
  assert.deepEqual(offenders, [], `unexpected top-level let declarations: ${offenders.join(', ')}`);
});

test('Classic platform + Packs 1-4 filenames are strict kebab-case without retired fused names', () => {
  const dirs = ['src/platform/classic', ...CLASSIC_PACKS.map((p) => `src/packs/${p}`)];
  /** @type {string[]} */
  const bad = [];
  /** @type {string[]} */
  const retired = [];
  for (const relDir of dirs) {
    for (const file of walkJsFiles(path.join(ROOT, relDir))) {
      const base = path.basename(file);
      if (!KEBAB_JS_RE.test(base)) bad.push(path.relative(ROOT, file));
      if (RETIRED_FUSED_NAMES.has(base)) retired.push(path.relative(ROOT, file));
    }
  }
  assert.deepEqual(bad, [], `non-kebab-case filenames: ${bad.join(', ')}`);
  assert.deepEqual(retired, [], `retired fused filenames remain: ${retired.join(', ')}`);
});

test('DI controllers keep isolated per-instance state', () => {
  const steamA = new SteamMotionTracker();
  const steamB = new SteamMotionTracker();
  steamA.set(7);
  assert.equal(steamA.get(), 7);
  assert.equal(steamB.get(), 0);

  const cadA = createRop2Cadence();
  const cadB = createRop2Cadence();
  cadA.setDefaultSliceMs(142);
  cadA.installDefault();
  cadA.setNetworkCadence(true);
  assert.equal(cadA.getSliceMs(), 200);
  assert.equal(cadB.getSliceMs(), 50);
  assert.equal(cadB.getDefaultSliceMs(), 50);

  const fontA = createRop4NativeFontStore();
  const fontB = createRop4NativeFontStore();
  const fakeFont = { advance: { '41': 6 }, json: { modes: { '0': {} } } };
  fontA.set(fakeFont);
  assert.equal(fontA.getFont(), fakeFont);
  assert.equal(fontB.getFont(), null);
  assert.equal(typeof fontA.getEncoder(), 'function');
  assert.equal(fontB.getEncoder(), null);
});
