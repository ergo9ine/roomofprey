// M5d-2 contract test: verifies Classic + Pack 1 + Pack 2 god-file decomposition
// (<= 800 LOC for every logic .js module), zero `export *`, zero top-level `let`,
// strict kebab-case filenames, zero layer inversions, and Deep Core contracts.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as espree from 'espree';

import { analyzeArchitecture } from '../../../scripts/lib/qa-static-arch.mjs';
import {
  ClassicFb565,
  ClassicHostKernel,
  ClassicRenderer,
  ClassicSurfaceRenderer,
} from '../../../src/platform/classic/index.js';
import { Rop2GameSession } from '../../../src/packs/rop2/application/vm.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const TARGET_DIRS = ['src/platform/classic', 'src/packs/rop1', 'src/packs/rop2'];
const KEBAB_JS_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*\.js$/;
const MAX_LOGIC_LOC = 800;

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
 * @param {string} src
 * @returns {{ hasLogic: boolean, topLevelLets: number, exportAllCount: number }}
 */
function inspectModule(src) {
  const ast = espree.parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  let topLevelLets = 0;
  let exportAllCount = 0;
  for (const node of ast.body) {
    if (node.type === 'VariableDeclaration' && node.kind === 'let') topLevelLets += node.declarations.length;
    if (node.type === 'ExportAllDeclaration') exportAllCount += 1;
  }
  const hasLogic = /\b(?:function\s+\w+|class\s+\w+|=>\s*\{)/.test(src);
  return { hasLogic, topLevelLets, exportAllCount };
}

test('Classic platform + Packs 1-2 logic modules stay <= 800 LOC', () => {
  /** @type {string[]} */
  const oversized = [];
  for (const relDir of TARGET_DIRS) {
    for (const file of walkJsFiles(path.join(ROOT, relDir))) {
      const src = fs.readFileSync(file, 'utf8');
      const loc = src.split(/\r?\n/).length;
      const { hasLogic } = inspectModule(src);
      if (hasLogic && loc > MAX_LOGIC_LOC) oversized.push(`${path.relative(ROOT, file)} (${loc})`);
    }
  }
  assert.deepEqual(oversized, [], `logic modules exceeding ${MAX_LOGIC_LOC} LOC: ${oversized.join(', ')}`);
});

test('Classic platform + Packs 1-2 have zero export *, zero top-level let, and strict kebab-case', () => {
  /** @type {string[]} */
  const issues = [];
  for (const relDir of TARGET_DIRS) {
    for (const file of walkJsFiles(path.join(ROOT, relDir))) {
      const rel = path.relative(ROOT, file);
      const base = path.basename(file);
      if (!KEBAB_JS_RE.test(base)) issues.push(`non-kebab: ${rel}`);
      const { topLevelLets, exportAllCount } = inspectModule(fs.readFileSync(file, 'utf8'));
      if (topLevelLets > 0) issues.push(`top-level let (${topLevelLets}): ${rel}`);
      if (exportAllCount > 0) issues.push(`export * (${exportAllCount}): ${rel}`);
    }
  }
  assert.deepEqual(issues, [], `module invariant failures: ${issues.join(', ')}`);
});

test('analyzeArchitecture reports zero inversions and zero unreachable src modules after M5d-2', () => {
  const analysis = analyzeArchitecture({ root: ROOT, espree });
  assert.deepEqual(analysis.layerInversions, [], 'expected 0 layer inversions');
  assert.deepEqual(analysis.unreachableSrc, [], 'expected 0 unreachable src modules');
});

test('Deep Core classes and canonical Rop2GameSession export cleanly', () => {
  assert.equal(typeof ClassicFb565, 'function');
  assert.equal(typeof ClassicHostKernel, 'function');
  assert.equal(typeof ClassicRenderer, 'function');
  assert.equal(typeof ClassicSurfaceRenderer, 'function');
  assert.equal(typeof Rop2GameSession, 'function');
  const fb = new ClassicFb565(16, 16);
  assert.equal(fb.width, 16);
  assert.equal(fb.height, 16);
});
