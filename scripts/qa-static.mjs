#!/usr/bin/env node
// Permanent static maintenance gate — maintenance-tools owner.
//
// What it does (bug-finding only, never auto-fix, never product edits):
//  1. Official ESLint API gate (ESLint.lintFiles) over src + scripts +
//     tests + eslint.config.mjs using the repo flat config. The config
//     enables only no-undef / no-dupe-args / no-unreachable /
//     no-global-assign, so every reported error is a real bug shape.
//  2. Nonmutating negative canary via eslint.lintText: a snippet that uses
//     INITIAL_BG_RESOLUTION without importing it MUST trip no-undef. If
//     the gate ever goes blind, this phase fails instead of passing green.
//  3. Local ESM linkage over genuine parser ASTs (espree through the
//     official eslint Linter — no regex shape claims, no new deps):
//     relative import targets must resolve on disk with byte-exact case
//     (Linux hosting), and named/default imports must exist in the
//     target's export set (star re-exports expanded).
//  4. Boot-JSON validation through the genuine product loaders
//     (loadManifest / loadMaps / loadSprites / loadCatalogs /
//     loadLinkedText / isFontData). Missing extracted assets FAIL with
//     extraction instructions, never skip green.
//  5. Asset-graph integrity with the documented INITIAL_BG_RESOLUTION
//     alias rules (8 -> raw 12, 9 -> raw 11, 23 -> raw 18): map
//     backgrounds validate against the RESOLVED raw record
//     (mt/_IMG_M_{raw}); the absent literal mt/_IMG_M_23 and absent
//     native door bitmap art are never flagged when the alias is valid.
//     Door entries validate only their resourceIndex range (object art
//     pairing is UNPROVEN by design, artProven stays false).
//
// CLI: node scripts/qa-static.mjs [--out DIR]
// Exit: 0 pass | 1 findings fail | 2 blocked (eslint/globals missing).
// Temp data always under .analysis/ (default .analysis/qa-static/latest).
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { join, dirname, resolve, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const GATE_RULES = new Set(['no-undef', 'no-dupe-args', 'no-unreachable', 'no-global-assign']);
const BOOT_JSON = ['manifest.json', 'maps.json', 'sprites.json', 'font.json', 'catalogs.json', 'linked-text.json'];
const EXTRACT_HELP = 'Recovered assets are intentionally excluded from git (.gitignore: public/assets/). '
  + 'Regenerate them with the extraction pipeline (npm run extract — needs the original APK corpus; '
  + 'see scripts/extract_assets.py and docs/PORTING_PLAN.md), then re-run node scripts/qa-static.mjs. '
  + 'This failure is explicit, never a green skip.';

function parseArgs(argv) {
  const opts = { out: join(ROOT, '.analysis', 'qa-static', 'latest') };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--out') {
      const v = argv[i + 1];
      if (!v) { console.error('qa-static: --out needs a directory'); process.exit(2); }
      i += 1;
      opts.out = resolve(ROOT, v);
    } else if (argv[i] === '--help' || argv[i] === '-h') {
      console.log('qa-static — permanent static maintenance gate\nUsage: node scripts/qa-static.mjs [--out DIR]');
      process.exit(0);
    } else {
      console.error(`qa-static: unknown argument ${argv[i]}`);
      process.exit(2);
    }
  }
  return opts;
}

const sha16 = (data) => createHash('sha256').update(data).digest('hex').slice(0, 16);
const findings = [];
const phases = {};
const fail = (phase, kind, file, message) => findings.push({ phase, kind, file, message });

// ---- file walk (no new deps) ----
function walkJs(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === '__pycache__'
      || entry.name === '.serena' || entry.name === 'dist' || entry.name === '.analysis') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkJs(full, out);
    else if (entry.isFile() && (full.endsWith('.js') || full.endsWith('.mjs'))) {
      const rel = relative(ROOT, full);
      if (rel.startsWith('public' + sep)) continue;
      out.push(full);
    }
  }
  return out;
}

// Only the layers the flat config gates.
function gateFiles() {
  const all = walkJs(ROOT);
  const keep = all.filter((f) => {
    const rel = relative(ROOT, f).split(sep).join('/');
    return rel === 'eslint.config.mjs'
      || rel.startsWith('src/') || rel.startsWith('scripts/') || rel.startsWith('tests/');
  });
  // Ignore list mirror (flat config): dist/public/__pycache__ already excluded.
  return keep.sort();
}

// ---- boot JSON (genuine product loaders, dynamic so phases stay ordered) ----
async function phaseBootJson() {
  const loaded = {};
  for (const name of BOOT_JSON) {
    const abs = join(ROOT, 'public', 'assets', name);
    if (!existsSync(abs)) {
      fail('boot-json', 'missing-extracted-asset', `public/assets/${name}`,
        `missing extracted asset public/assets/${name}. ${EXTRACT_HELP}`);
      continue;
    }
    let json;
    try {
      json = JSON.parse(readFileSync(abs, 'utf8'));
    } catch (error) {
      fail('boot-json', 'unparseable', `public/assets/${name}`, `invalid JSON: ${error.message}`);
      continue;
    }
    loaded[name] = json;
  }
  if (!loaded['manifest.json'] || !loaded['maps.json'] || !loaded['sprites.json']
    || !loaded['catalogs.json'] || !loaded['linked-text.json'] || !loaded['font.json']) {
    phases['boot-json'] = 'fail';
    return null;
  }
  try {
    const [{ loadManifest }, { loadMaps }, { loadSprites }, { loadCatalogs },
      { loadLinkedText }, { isFontData }] = await Promise.all([
      import('../src/resources/assets.js'),
      import('../src/resources/maps.js'),
      import('../src/resources/sprites.js'),
      import('../src/resources/catalogs.js'),
      import('../src/resources/linked-text.js'),
      import('../src/render/font.js'),
    ]);
    const manifest = loadManifest(loaded['manifest.json'], { base: '/' });
    const maps = loadMaps(loaded['maps.json']);
    loadSprites(loaded['sprites.json']);
    const catalogs = loadCatalogs(loaded['catalogs.json']);
    const linked = loadLinkedText(loaded['linked-text.json']);
    if (!isFontData(loaded['font.json'])) {
      fail('boot-json', 'invalid', 'public/assets/font.json', 'recovered font data invalid (isFontData false)');
    }
    // Dangling manifest image ids: every named record must resolve its children.
    for (const name of manifest.recordByName.keys()) {
      try {
        const { groupChildren } = await import('../src/resources/assets.js');
        groupChildren(manifest, name);
      } catch (error) {
        fail('boot-json', 'dangling-image', `manifest:${name}`, error.message);
      }
    }
    phases['boot-json'] = findings.some((f) => f.phase === 'boot-json') ? 'fail' : 'pass';
    return { manifest, maps, catalogs, linked, raw: loaded };
  } catch (error) {
    fail('boot-json', 'invalid', 'public/assets/*.json', `genuine loader rejected boot JSON: ${error.message}`);
    phases['boot-json'] = 'fail';
    return null;
  }
}

// ---- ESLint gate + negative canary (official API only) ----
async function phaseEslint(files) {
  let eslintMod;
  try {
    eslintMod = await import('eslint');
  } catch {
    phases.eslint = 'blocked';
    fail('eslint', 'blocked', 'eslint.config.mjs',
      'eslint package not installed. Runner followup: npm install --save-dev --save-exact eslint globals '
      + '(current Node-compatible exact versions), then re-run. Gate is blocked, never green.');
    return null;
  }
  const { ESLint } = eslintMod;
  let cli;
  try {
    cli = new ESLint({ fix: false });
  } catch (error) {
    phases.eslint = 'blocked';
    fail('eslint', 'blocked', 'eslint.config.mjs', `ESLint init failed (globals missing?): ${error.message}`);
    return null;
  }
  let results;
  try {
    results = await cli.lintFiles(files);
  } catch (error) {
    phases.eslint = 'blocked';
    fail('eslint', 'blocked', 'eslint.config.mjs', `lintFiles failed: ${error.message}`);
    return null;
  }
  let errorCount = 0;
  const fileSummaries = [];
  for (const result of results) {
    const rel = relative(ROOT, result.filePath).split(sep).join('/');
    const errors = result.messages.filter((m) => m.severity === 2);
    if (errors.length === 0) continue;
    errorCount += errors.length;
    let sha = 'missing';
    try { sha = sha16(readFileSync(result.filePath)); } catch { /* keep missing */ }
    fileSummaries.push({ path: rel, sha25616: sha, errors: errors.map((m) => ({
      rule: m.ruleId, line: m.line, column: m.column, message: m.message,
    })) });
    for (const m of errors) {
      fail('eslint', m.ruleId && GATE_RULES.has(m.ruleId) ? 'gate-rule' : 'gate-other', rel,
        `${m.line}:${m.column} ${m.ruleId ?? 'parse-error'} ${m.message}`);
    }
  }
  // Negative canary: missing INITIAL_BG_RESOLUTION import MUST trip no-undef.
  // Nonmutating (lintText never writes) and never regex-claimed.
  try {
    const canaryPath = join(ROOT, 'src', '__qa-static-canary__.js');
    const [canary] = await cli.lintText(
      "import { resolveInitialBg } from './resources/maps.js';\n"
      + 'export function canaryProbe(imageId) {\n'
      + '  return [resolveInitialBg(imageId), INITIAL_BG_RESOLUTION[imageId]];\n'
      + '}\n',
      { filePath: canaryPath },
    );
    const hit = (canary.messages || []).some((m) => m.ruleId === 'no-undef'
      && typeof m.message === 'string' && m.message.includes('INITIAL_BG_RESOLUTION'));
    if (!hit) {
      fail('eslint', 'canary-blind', 'src/__qa-static-canary__.js',
        'negative canary NOT flagged: snippet using INITIAL_BG_RESOLUTION without import produced no no-undef. '
        + 'The gate is blind — fix the config, do not ship this.');
    }
    phases.canary = hit ? 'pass' : 'fail';
  } catch (error) {
    phases.canary = 'blocked';
    fail('eslint', 'canary-error', 'src/__qa-static-canary__.js', `canary lintText failed: ${error.message}`);
  }
  phases.eslint = errorCount === 0 ? 'pass' : 'fail';
  return { errorCount, fileSummaries };
}

// ---- genuine AST parse via eslint's Linter (espree, no new deps) ----
function parseWithLinter(Linter, file) {
  const linter = new Linter();
  const code = readFileSync(file, 'utf8');
  const messages = linter.verify(code, { languageOptions: { ecmaVersion: 'latest', sourceType: 'module' } }, file);
  const fatal = messages.find((m) => m.fatal);
  if (fatal) return { code, ast: null, fatal };
  return { code, ast: linter.getSourceCode().ast };
}

export function resolveRelative(fromFile, spec) {
  // ESM specifiers are URLs: query/fragment select a module instance, not a
  // filesystem name. Decode the URL path while retaining its exact case.
  let target;
  try { target = fileURLToPath(new URL(spec, pathToFileURL(fromFile))); }
  catch { return null; }
  const candidates = [target, `${target}.js`, `${target}.mjs`, `${target}/index.js`];
  for (const cand of candidates) {
    const abs = resolve(dirname(fromFile), cand);
    if (existsSync(abs) && statSync(abs).isFile()) return abs;
  }
  return null;
}

// Byte-exact case check per segment (catches Windows-tolerant mismatches for Linux hosting).
function caseExact(absPath) {
  const rel = relative(ROOT, absPath);
  if (rel.startsWith('..')) return true; // outside repo: resolver-owned, skip
  const parts = rel.split(sep);
  let cursor = ROOT;
  for (const part of parts) {
    let entries;
    try { entries = readdirSync(cursor); } catch { return true; }
    if (!entries.includes(part)) return false;
    cursor = join(cursor, part);
  }
  return true;
}

function exportNamesOf(ast) {
  const names = new Set();
  const starTargets = [];
  const reExportChecks = []; // { names:[], source }
  for (const node of ast.body) {
    if (node.type === 'ExportNamedDeclaration') {
      if (node.declaration) {
        const d = node.declaration;
        if (d.id && d.id.name) names.add(d.id.name);
        for (const decl of d.declarations || []) {
          for (const id of collectIds(decl.id)) names.add(id);
        }
      }
      for (const spec of node.specifiers || []) names.add(spec.exported.name);
      if (node.source) {
        reExportChecks.push({ names: (node.specifiers || []).map((s) => s.local.name), source: node.source.value });
      }
    } else if (node.type === 'ExportDefaultDeclaration') {
      names.add('default');
    } else if (node.type === 'ExportAllDeclaration') {
      if (node.exported) names.add(node.exported.name); // export * as ns
      else if (node.source) starTargets.push(node.source.value);
    }
  }
  return { names, starTargets, reExportChecks };
}

function collectIds(pattern, out = []) {
  if (!pattern) return out;
  if (pattern.type === 'Identifier') out.push(pattern.name);
  else if (pattern.type === 'ObjectPattern') {
    for (const p of pattern.properties) collectIds(p.value || p.argument, out);
  } else if (pattern.type === 'ArrayPattern') {
    for (const el of pattern.elements) collectIds(el, out);
  } else if (pattern.type === 'RestElement') collectIds(pattern.argument, out);
  else if (pattern.type === 'AssignmentPattern') collectIds(pattern.left, out);
  return out;
}

async function phaseLinkage(files) {
  let Linter;
  try {
    ({ Linter } = await import('eslint'));
  } catch {
    phases.linkage = 'blocked';
    fail('linkage', 'blocked', 'eslint.config.mjs', 'linkage needs the eslint parser; blocked until runner installs eslint.');
    return;
  }
  const parsed = new Map(); // abs -> { ast, imports:[{spec,names:[{imported,local}],default,namespace,line}], dynImports:[{spec,line}] }
  for (const file of files) {
    let unit;
    try {
      unit = parseWithLinter(Linter, file);
    } catch (error) {
      fail('linkage', 'parse', relative(ROOT, file).split(sep).join('/'), `parser failed: ${error.message}`);
      continue;
    }
    if (!unit.ast) continue; // fatal parse already reported by eslint phase
    const imports = [];
    const dynImports = [];
    for (const node of unit.ast.body) {
      if (node.type === 'ImportDeclaration') {
        const entry = { spec: node.source.value, line: node.loc?.start?.line ?? 0, named: [], def: null, ns: null };
        for (const s of node.specifiers) {
          if (s.type === 'ImportSpecifier') entry.named.push({ imported: s.imported.name, local: s.local.name });
          else if (s.type === 'ImportDefaultSpecifier') entry.def = s.local.name;
          else if (s.type === 'ImportNamespaceSpecifier') entry.ns = s.local.name;
        }
        imports.push(entry);
      }
    }
    // Dynamic import() with a static string: target-existence check only.
    const visit = (node) => {
      if (!node || typeof node.type !== 'string') return;
      if (node.type === 'ImportExpression' && node.source && node.source.type === 'Literal'
        && typeof node.source.value === 'string') {
        dynImports.push({ spec: node.source.value, line: node.loc?.start?.line ?? 0 });
      }
      for (const key of Object.keys(node)) {
        if (key === 'parent') continue;
        const child = node[key];
        if (Array.isArray(child)) child.forEach(visit);
        else if (child && typeof child.type === 'string') visit(child);
      }
    };
    visit(unit.ast);
    parsed.set(file, { ast: unit.ast, imports, dynImports });
  }
  const exportsOf = new Map(); // abs -> { names, starTargets, reExportChecks }
  for (const [file, unit] of parsed) exportsOf.set(file, exportNamesOf(unit.ast));
  // Expand `export *` transitively (fixpoint over local modules).
  const expanded = new Map([...exportsOf].map(([f, e]) => [f, new Set(e.names)]));
  for (let round = 0; round < 10; round += 1) {
    let changed = false;
    for (const [file, e] of exportsOf) {
      for (const spec of e.starTargets) {
        if (!spec.startsWith('.')) continue;
        const target = resolveRelative(file, spec);
        if (!target || !expanded.has(target)) continue;
        for (const n of expanded.get(target)) {
          if (n !== 'default' && !expanded.get(file).has(n)) { expanded.get(file).add(n); changed = true; }
        }
      }
    }
    if (!changed) break;
  }
  for (const [file, unit] of parsed) {
    const rel = relative(ROOT, file).split(sep).join('/');
    for (const imp of unit.imports) {
      if (!imp.spec.startsWith('.')) continue; // packages / node builtins: resolver-owned
      const target = resolveRelative(file, imp.spec);
      if (!target) {
        fail('linkage', 'missing-target', rel, `line ${imp.line}: relative import '${imp.spec}' resolves to nothing`);
        continue;
      }
      if (!caseExact(target)) {
        fail('linkage', 'case-mismatch', rel, `line ${imp.line}: '${imp.spec}' mismatches on-disk case (breaks Linux hosting)`);
      }
      if (!parsed.has(target)) continue; // target outside gate set (e.g. fixture): existence is the check
      const names = expanded.get(target);
      for (const { imported } of imp.named) {
        if (!names.has(imported)) {
          fail('linkage', 'missing-export', rel,
            `line ${imp.line}: '${imp.spec}' has no exported name '${imported}'`);
        }
      }
      if (imp.def && !names.has('default')) {
        fail('linkage', 'missing-export', rel, `line ${imp.line}: '${imp.spec}' has no default export`);
      }
    }
    for (const dyn of unit.dynImports) {
      if (!dyn.spec.startsWith('.')) continue;
      if (!resolveRelative(file, dyn.spec)) {
        fail('linkage', 'missing-target', rel, `line ${dyn.line}: dynamic import '${dyn.spec}' resolves to nothing`);
      }
    }
    const exp = exportsOf.get(file);
    for (const check of exp.reExportChecks) {
      if (!check.source.startsWith('.')) continue;
      const target = resolveRelative(file, check.source);
      if (!target) {
        fail('linkage', 'missing-target', rel, `re-export from '${check.source}' resolves to nothing`);
        continue;
      }
      if (parsed.has(target)) {
        const names = expanded.get(target);
        for (const n of check.names) {
          if (!names.has(n)) fail('linkage', 'missing-export', rel, `re-export '${n}' missing in '${check.source}'`);
        }
      }
    }
    // getUiText(catalogs, N) numeric consumers are checked in the asset phase.
  }
  if (!phases.linkage) phases.linkage = findings.some((f) => f.phase === 'linkage') ? 'fail' : 'pass';
}

// ---- asset graph integrity (alias-aware, extraction-honest) ----
async function phaseAssets(ctx) {
  if (!ctx) { phases.assets = 'blocked'; return; }
  const { manifest, maps, catalogs } = ctx;
  const pad2 = (id) => String(id).padStart(2, '0');
  const { resolveInitialBg } = await import('../src/resources/maps.js');
  const names = manifest.recordByName;
  // Map backgrounds: validate the RESOLVED raw record only. The absent
  // literal mt/_IMG_M_23 (and any alias literal) is never a finding while
  // its INITIAL_BG_RESOLUTION alias is valid — native loads raw 18 there.
  for (const [id, map] of maps) {
    const resolved = resolveInitialBg(map.imageId);
    const rawName = `mt/_IMG_M_${pad2(resolved.raw)}`;
    if (!names.has(rawName)) {
      fail('assets', 'missing-background', `maps.json#${id}`,
        `map ${id} imageId ${map.imageId} resolves to raw ${resolved.raw} but ${rawName} is absent from the manifest`);
    }
    // Doors: index-range only. Native object-art pairing is UNPROVEN
    // (artProven false by design); absent door bitmaps are never findings.
    for (const [index, door] of (map.doors || []).entries()) {
      const list = map.imageResources || [];
      if (!Number.isInteger(door.resourceIndex) || door.resourceIndex < 0 || door.resourceIndex >= list.length) {
        fail('assets', 'bad-door-index', `maps.json#${id}`, `door ${index} resourceIndex ${door.resourceIndex} outside imageResources`);
      }
    }
    // Sprites: global ids must be listed AND resolve to manifest records.
    for (const sprite of map.sprites || []) {
      if (!map.spriteResources.includes(sprite.resourceId)) {
        fail('assets', 'unlisted-sprite', `maps.json#${id}`, `sprite resourceId ${sprite.resourceId} not listed in spriteResources`);
      }
      const spriteName = `os/_SPR_ANI_${pad2(sprite.resourceId)}`;
      if (!names.has(spriteName)) {
        fail('assets', 'missing-sprite', `maps.json#${id}`, `${spriteName} absent from the manifest`);
      }
    }
  }
  // Manifest media files must physically exist (extracted assets present).
  const mediaSrcs = new Set();
  for (const image of ctx.raw['manifest.json'].images || []) {
    if (typeof image.src === 'string' && image.src.startsWith('/')) mediaSrcs.add(image.src);
  }
  for (const audio of ctx.raw['manifest.json'].audio || []) {
    if (typeof audio?.src === 'string' && audio.src.startsWith('/')) mediaSrcs.add(audio.src);
  }
  for (const src of mediaSrcs) {
    const abs = join(ROOT, 'public', src.slice(1));
    if (!existsSync(abs)) {
      fail('assets', 'missing-extracted-asset', `public${src}`,
        `manifest media public${src} not on disk. ${EXTRACT_HELP}`);
    }
  }
  // Catalog/RTGM references actually consumed by the player facade:
  // every numeric getUiText id in player-actions.js + keyword category labels.
  const rtgmCount = catalogs.rtgm.entries.length;
  const paCode = readFileSync(join(ROOT, 'src', 'game', 'player-actions.js'), 'utf8');
  const usedUiIds = new Set([...paCode.matchAll(/getUiText\(\s*catalogs\s*,\s*(\d+)\s*\)/g)].map((m) => Number(m[1])));
  for (const id of usedUiIds) {
    if (!Number.isInteger(id) || id < 0 || id >= rtgmCount) {
      fail('assets', 'bad-rtgm-ref', 'src/game/player-actions.js', `getUiText id ${id} outside rtgm 0..${rtgmCount - 1}`);
    }
  }
  for (const row of catalogs.groups['6'].rows) {
    const label = 31 + row.category;
    if (label < 0 || label >= rtgmCount) {
      fail('assets', 'bad-rtgm-ref', 'catalogs:group6', `keyword category ${row.category} needs rtgm ${label}, count is ${rtgmCount}`);
    }
  }
  if (!phases.assets) phases.assets = findings.some((f) => f.phase === 'assets') ? 'fail' : 'pass';
}

// ---- RoP2 served-pack state (HONESTY pass: REPORT staged/unstaged) ----
// The served pack (public/assets2) is git-ignored like public/assets; this
// is informational only (a genuinely unstaged dev checkout is legitimate —
// the served-atlas oracles themselves FAIL when the environment declares the
// pack should exist, see tests/rop2-font-atlas.test.js /
// tests/rop2-integration.test.js). CI reads `rop2Pack` from the report.
function phaseRoP2Pack() {
  const a2 = join(ROOT, 'public', 'assets2');
  const sourceCorpus = existsSync(join(ROOT, '.analysis', 'rop2', 'assets'));
  const served = ['manifest.json', 'maps.json', 'sprites.json', 'font.json',
    'catalogs.json', 'linked-text.json', 'minigames.json', 'content.json', 'font-glyphs.json'];
  const present = served.filter((name) => existsSync(join(a2, name)));
  const state = {
    directory: 'public/assets2',
    sourceCorpusPresent: sourceCorpus,
    staged: present.length === served.length,
    missing: served.filter((name) => !present.includes(name)),
  };
  if (sourceCorpus && !state.staged) {
    state.hint = 'the source corpus (.analysis/rop2/assets) is present but public/assets2 is incomplete: '
      + 'the served-pack oracles must be FAILING with "run: node scripts/stage-rop2-pack.mjs" — never silently skipped';
  }
  phases['rop2-pack'] = state.staged ? 'staged' : (sourceCorpus ? 'unstaged-declared-missing' : 'unstaged-dev-checkout');
  return state;
}

// ---- main ----
async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const startedAt = new Date().toISOString();
  const files = gateFiles();
  const rop2Pack = phaseRoP2Pack();
  const boot = await phaseBootJson();
  const eslintOut = await phaseEslint(files);
  if (phases.eslint !== 'blocked') await phaseLinkage(files);
  else { phases.linkage = 'blocked'; }
  await phaseAssets(boot);
  if (!phases['boot-json']) phases['boot-json'] = 'pass';

  const blocked = Object.values(phases).includes('blocked');
  const failed = findings.length > 0;
  const status = blocked ? 'BLOCKED' : failed ? 'FAIL' : 'PASS';
  const report = {
    tool: 'qa-static',
    status,
    startedAt,
    finishedAt: new Date().toISOString(),
    phases,
    rop2Pack,
    counts: { files: files.length, findings: findings.length, eslintErrors: eslintOut?.errorCount ?? null },
    eslintFiles: eslintOut?.fileSummaries ?? null,
    findings,
    configHash: sha16(readFileSync(join(ROOT, 'eslint.config.mjs'), 'utf8')),
    scriptHash: sha16(readFileSync(fileURLToPath(import.meta.url), 'utf8')),
  };
  mkdirSync(opts.out, { recursive: true });
  writeFileSync(join(opts.out, 'report.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  console.log(`qa-static: ${status} (files ${files.length}, findings ${findings.length})`);
  for (const [phase, state] of Object.entries(phases)) console.log(`  ${phase}: ${state}`);
  console.log(`  rop2 pack: ${rop2Pack.staged ? 'staged (public/assets2 complete)' : `missing ${rop2Pack.missing.join(',') || 'public/assets2'}`}`);
  if (rop2Pack.hint) console.log(`  rop2 pack: ${rop2Pack.hint}`);
  for (const f of findings.slice(0, 60)) console.log(`  [${f.phase}/${f.kind}] ${f.file}: ${f.message}`);
  if (findings.length > 60) console.log(`  ... and ${findings.length - 60} more (see report.json)`);
  console.log(`  config sha16: ${report.configHash} | script sha16: ${report.scriptHash}`);
  console.log(`  report: ${relative(ROOT, join(opts.out, 'report.json')).split(sep).join('/')}`);
  process.exit(blocked ? 2 : failed ? 1 : 0);
}

// Runs only when executed directly (import-safe for future tooling tests).
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  await main();
}
