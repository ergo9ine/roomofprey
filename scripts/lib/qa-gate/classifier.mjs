// @ts-check
// Declarative multi-pack test classifier for scripts/qa-gate.mjs (E3 G5).
//
// Walks tests/ (*.test.js, *.test.mjs, test_*.py — plus tests/unit/** and
// tests/python/** when present) and classifies 100% of test files using
// scripts/lib/qa-gate/tiers.json so zero test files are orphaned or silently
// omitted. Pure & deterministic; no test execution here.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join, relative, sep } from 'node:path';

function toPosix(p) {
  return p.split(sep).join('/').replace(/\\/g, '/');
}

export function loadTiersConfig(configPath) {
  const doc = JSON.parse(readFileSync(configPath, 'utf8'));
  if (!doc || typeof doc !== 'object' || !Array.isArray(doc.packRules)) {
    throw new Error(`tiers config invalid: ${configPath}`);
  }
  return doc;
}

function isTestFileName(name) {
  return name.endsWith('.test.js')
    || name.endsWith('.test.mjs')
    || (name.startsWith('test_') && name.endsWith('.py'));
}

function walkTestDir(root, dirAbs, out, { recursive = false } = {}) {
  if (!existsSync(dirAbs)) return;
  for (const entry of readdirSync(dirAbs, { withFileTypes: true })) {
    const full = join(dirAbs, entry.name);
    if (entry.isFile() && isTestFileName(entry.name)) {
      out.push(toPosix(relative(root, full)));
    } else if (recursive && entry.isDirectory() && entry.name !== '__pycache__') {
      walkTestDir(root, full, out, { recursive: true });
    }
  }
}

export function discoverAllTestFiles(root) {
  const testsDir = join(root, 'tests');
  const found = [];
  walkTestDir(root, testsDir, found, { recursive: false });
  walkTestDir(root, join(testsDir, 'unit'), found, { recursive: true });
  walkTestDir(root, join(testsDir, 'python'), found, { recursive: true });
  return [...new Set(found)].sort();
}

function compileList(patterns = [], flags = '') {
  return patterns.map((p) => new RegExp(p, flags));
}

function anyMatch(regexes, text) {
  for (let i = 0; i < regexes.length; i += 1) {
    if (regexes[i].test(text)) return true;
  }
  return false;
}

function inferSubsystem(name, subsystemMap) {
  const lower = name.toLowerCase();
  for (const [sub, tokens] of Object.entries(subsystemMap || {})) {
    for (const tok of tokens) {
      if (lower.includes(tok)) return sub;
    }
  }
  return 'other';
}

function detectFlags(name, src, compiled) {
  return {
    t2Name: anyMatch(compiled.t2Name, name),
    native: anyMatch(compiled.native, src),
    apk: anyMatch(compiled.apk, src),
    analysis: anyMatch(compiled.analysis, src),
    hostAst: anyMatch(compiled.hostAst, src),
    vmStamp: anyMatch(compiled.vmStamp, src),
    vmModules: anyMatch(compiled.vmModules, src),
    skip: anyMatch(compiled.skip, src),
    browser: anyMatch(compiled.browser, src),
    spawn: anyMatch(compiled.spawn, src),
    build: anyMatch(compiled.build, src),
  };
}

function collectTags(pack, flags, isExclusive, isSlowOverride) {
  const tags = [];
  if (pack === 'python') tags.push('python');
  if (pack === 'audit-tools') tags.push('audit-tools', 'vm-modules');
  if (isExclusive) tags.push('exclusive', 'packaging');
  if (isSlowOverride) tags.push('slow-unit');
  if (flags.native) tags.push('native');
  if (flags.apk) tags.push('apk');
  if (flags.analysis) tags.push('analysis');
  if (flags.hostAst) tags.push('host-ast');
  if (flags.vmStamp) tags.push('vm-stamp');
  if (flags.vmModules && !tags.includes('vm-modules')) tags.push('vm-modules');
  if (flags.skip) tags.push('skip-guarded');
  if (flags.browser) tags.push('browser-dep');
  if (flags.spawn) tags.push('spawns-child');
  if (flags.build) tags.push('build-dep');
  return tags;
}

function collectRequires(pack, flags) {
  const reqs = [];
  if (pack === 'python' || flags.native) reqs.push('python');
  if (flags.apk) reqs.push('pack1-apk');
  if (flags.analysis) reqs.push('analysis');
  if (flags.browser) reqs.push('chrome');
  return reqs;
}

/**
 * @param {string} pack
 * @param {boolean} isExclusive
 * @param {boolean} isSlowOverride
 * @param {Record<string, boolean>} flags
 * @returns {{ tier: 'T1' | 'T2' | 'T3' | 'T4', runner: 'node-test' | 'node-test-vm-modules' | 'python-unittest' }}
 */
function resolveTierAndRunner(pack, isExclusive, isSlowOverride, flags) {
  if (pack === 'python') return { tier: 'T3', runner: 'python-unittest' };
  if (pack === 'audit-tools') return { tier: 'T3', runner: 'node-test-vm-modules' };
  if (isExclusive) return { tier: 'T4', runner: 'node-test' };
  if (flags.native || flags.apk) {
    return { tier: 'T3', runner: flags.vmModules ? 'node-test-vm-modules' : 'node-test' };
  }
  const isT2 = isSlowOverride || flags.t2Name || flags.hostAst || flags.analysis
    || flags.vmStamp || flags.vmModules || flags.skip || flags.browser || flags.spawn || flags.build;
  return {
    tier: isT2 ? 'T2' : 'T1',
    runner: flags.vmModules ? 'node-test-vm-modules' : 'node-test',
  };
}

function compilePatterns(tiersConfig) {
  const tp = tiersConfig.tierPatterns || {};
  return {
    packRules: tiersConfig.packRules.map((r) => ({ ...r, re: new RegExp(r.match) })),
    t2Name: compileList(tp.t2NamePatterns),
    native: compileList(tp.nativeContentPatterns, 'i'),
    apk: compileList(tp.apkContentPatterns),
    analysis: compileList(tp.analysisContentPatterns),
    hostAst: compileList(tp.hostAstContentPatterns),
    vmStamp: compileList(tp.vmStampContentPatterns),
    vmModules: compileList(tp.vmModulesContentPatterns),
    skip: compileList(tp.skipContentPatterns),
    browser: compileList(tp.browserContentPatterns, 'i'),
    spawn: compileList(tp.spawnContentPatterns),
    build: compileList(tp.buildContentPatterns),
  };
}

/**
 * @typedef {{
 *   path: string,
 *   name: string,
 *   pack: string,
 *   tier: 'T1' | 'T2' | 'T3' | 'T4',
 *   runner: 'node-test' | 'node-test-vm-modules' | 'python-unittest',
 *   subsystem: string,
 *   exclusive: boolean,
 *   tags: string[],
 *   requires: string[],
 * }} ClassifiedTest
 */

const UNIT_DIR_PACKS = Object.freeze({
  platform: 'shared',
  rop1: 'pack1',
  rop2: 'pack2',
  rop3: 'pack3',
  rop4: 'pack4',
  rop5: 'pack5',
  rop6: 'pack6',
  audit: 'audit-tools',
});

function packFromPath(rel, name, packRules) {
  if (rel.startsWith('tests/python/') && name.startsWith('test_') && name.endsWith('.py')) {
    return 'python';
  }
  const unitMatch = /^tests\/unit\/([^/]+)\//.exec(rel);
  if (unitMatch && Object.hasOwn(UNIT_DIR_PACKS, unitMatch[1])) {
    return UNIT_DIR_PACKS[unitMatch[1]];
  }
  const rule = packRules.find((r) => r.re.test(name));
  return rule ? rule.pack : null;
}

/**
 * Classifies every discovered test file into a canonical record.
 * Returns `{ tests, unclassified, counts }` where counts breaks down by tier & pack.
 * @param {string} root
 * @param {Record<string, any>} tiersConfig
 * @returns {{ tests: ClassifiedTest[], unclassified: string[], counts: Record<string, any> }}
 */
export function classifyTests(root, tiersConfig) {
  const files = discoverAllTestFiles(root);
  const compiled = compilePatterns(tiersConfig);
  const exclusiveSet = new Set(tiersConfig.exclusive || []);
  const slowSet = new Set(tiersConfig.slowT2Overrides || []);

  const tests = [];
  const unclassified = [];
  const byTier = { T1: 0, T2: 0, T3: 0, T4: 0 };
  const byPack = {};
  const fastByPack = {};

  for (const rel of files) {
    const name = basename(rel);
    const pack = packFromPath(rel, name, compiled.packRules);
    if (!pack) {
      unclassified.push(rel);
      continue;
    }
    const isPy = pack === 'python';
    let src = '';
    if (!isPy) {
      try {
        src = readFileSync(join(root, rel), 'utf8');
      } catch {
        src = '';
      }
    }
    const flags = isPy
      ? { t2Name: false, native: false, apk: false, analysis: false, hostAst: false, vmStamp: false, vmModules: false, skip: false, browser: false, spawn: false, build: false }
      : detectFlags(name, src, compiled);
    const isExclusive = exclusiveSet.has(rel);
    const isSlowOverride = slowSet.has(rel);
    const { tier, runner } = resolveTierAndRunner(pack, isExclusive, isSlowOverride, flags);
    const tags = collectTags(pack, flags, isExclusive, isSlowOverride);
    if (tier === 'T1') tags.unshift('fast');
    const requires = collectRequires(pack, flags);
    const subsystem = pack === 'python' || pack === 'audit-tools' ? pack : inferSubsystem(name, tiersConfig.subsystems);

    tests.push({
      path: rel,
      name,
      pack,
      tier,
      runner,
      subsystem,
      exclusive: isExclusive,
      tags,
      requires,
    });
    byTier[tier] = (byTier[tier] || 0) + 1;
    byPack[pack] = (byPack[pack] || 0) + 1;
    if (tier === 'T1') fastByPack[pack] = (fastByPack[pack] || 0) + 1;
  }

  return {
    tests,
    unclassified,
    counts: {
      total: tests.length,
      unclassified: unclassified.length,
      byTier,
      byPack,
      fastByPack,
      exclusive: tests.filter((t) => t.exclusive).length,
      native: tests.filter((t) => t.tags.includes('native') || t.tags.includes('apk')).length,
      auditTools: tests.filter((t) => t.pack === 'audit-tools').length,
      python: tests.filter((t) => t.pack === 'python').length,
    },
  };
}

function filterByPacks(all, selector) {
  const packSet = new Set(selector.packs.map((n) => `pack${n}`));
  if (selector.fast || selector.tier === 'T1') return all.filter((t) => packSet.has(t.pack) && t.tier === 'T1');
  if (selector.tier === 'T2') return all.filter((t) => packSet.has(t.pack) && (t.tier === 'T1' || t.tier === 'T2'));
  if (selector.tier === 'T3') return all.filter((t) => packSet.has(t.pack) && t.tier === 'T3');
  return all.filter((t) => packSet.has(t.pack) && !t.exclusive);
}

const TIER_FILTERS = Object.freeze({
  T1: (all) => all.filter((t) => t.tier === 'T1'),
  T2: (all) => all.filter((t) => t.tier === 'T1' || t.tier === 'T2'),
  T3: (all) => all.filter((t) => t.tier === 'T3'),
  T4: (all) => [...all],
});

function filterShared(all, selector) {
  if (selector.tier === 'T2') return all.filter((t) => t.pack === 'shared' && (t.tier === 'T1' || t.tier === 'T2'));
  if (selector.tier === 'T3') return all.filter((t) => t.pack === 'shared' && t.tier === 'T3');
  if (selector.tier === 'T4') return all.filter((t) => t.pack === 'shared');
  return all.filter((t) => t.pack === 'shared' && t.tier === 'T1');
}

function pickBaseTests(all, selector) {
  if (selector.python) return all.filter((t) => t.pack === 'python');
  if (selector.auditTools) return all.filter((t) => t.pack === 'audit-tools');
  if (selector.native) return all.filter((t) => t.tags.includes('native') || t.tags.includes('apk') || t.pack === 'python');
  if (selector.shared) return filterShared(all, selector);
  if (selector.packs && selector.packs.length > 0) return filterByPacks(all, selector);
  if (selector.fast) return TIER_FILTERS.T1(all);
  if (selector.tier && Object.hasOwn(TIER_FILTERS, selector.tier)) return TIER_FILTERS[selector.tier](all);
  return [...all];
}

// Selects tests for a CLI selector ({ tier, packs, fast, shared, native, auditTools, python, sub }).
export function selectClassifiedTests(classified, selector) {
  const picked = pickBaseTests(classified.tests, selector);
  if (!selector.sub) return picked;
  const want = String(selector.sub).toLowerCase();
  return picked.filter((t) => t.subsystem === want);
}
