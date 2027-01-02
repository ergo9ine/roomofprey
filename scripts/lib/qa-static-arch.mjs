// @ts-check
// Architecture analysis for scripts/qa-static.mjs:
//  1. Layer inversions: a pack's core/ module importing render/ or ui/ (global
//     src/render, src/ui, or the pack-local render/ and ui/ trees); and any
//     shared src/ module (game/render/ui/minigames/resources/storage/runtime/
//     platform) importing src/packs/rop[1-6]/ (src/entry.js stays exempt as
//     the composition root); plus the pack Clean Architecture DAG:
//     domain/ must not import outer layers, application/ must not import
//     presentation/ or outer layers, presentation/ must not import
//     adapters/ or host/ (see PACK_LAYER_RULES).
//  2. Reachability: every src/**.js module must have a static path from the
//     real entry-root union (src/entry.js, the Pack 6 decode worker, server/,
//     scripts/), walking imports, re-exports, literal dynamic import() and
//     literal `new URL('...', import.meta.url)` worker/specifier patterns.
//
// Pure functions over Espree ASTs; no new npm dependencies. The caller owns the
// parser instance (ESLint's bundled espree) so one parse stack serves the gate.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

export const ARCH_BASELINE_SCHEMA = 'qa-static-arch-baseline/1';

const SKIP_DIRS = new Set([
  'node_modules', '.git', '__pycache__', '.serena', 'dist', '.analysis',
  'scratch', 'public', '.venv-audit', '.cache', 'reference',
]);
const PARSE_OPTS = Object.freeze({ ecmaVersion: 'latest', sourceType: 'module', loc: true });
const AST_SKIP_KEYS = new Set(['parent', 'loc', 'range', 'start', 'end', 'type', 'raw', 'tokens', 'comments']);
const PACK_CORE_RE = /^src\/packs\/rop[1-6]\/core\//;
const LAYER_SEGMENT_RE = /(^|\/)(?:render|ui)\//;
export const SHARED_DIR_RE = /^src\/(?:game|render|ui|minigames|resources|storage|runtime|platform)\//;
export const PACK_TARGET_RE = /^src\/packs\/rop[1-6]\//;

/**
 * @typedef {(code: string, options: { ecmaVersion: 'latest', sourceType: 'module', loc: true }) => any} EspreeParse
 * @typedef {{ parse: EspreeParse }} EspreeLike
 * @typedef {{ spec: string, line: number, kind: 'static' | 'export' | 'dynamic' | 'url' }} ModuleRef
 * @typedef {{ from: string, spec: string, line: number, target: string, kind?: 'pack-core-to-render' | 'shared-to-pack' | 'domain-layer-inversion' | 'application-layer-inversion' | 'presentation-layer-inversion' }} ArchInversion
 * @typedef {'domain-layer-inversion' | 'application-layer-inversion' | 'presentation-layer-inversion'} PackLayerInversionKind
 * @typedef {{ fromRe: RegExp, forbiddenRe: RegExp, kind: PackLayerInversionKind }} PackLayerRule
 * @typedef {{
 *   srcFiles: number,
 *   packCoreFiles: number,
 *   entryRoots: number,
 *   reachableModules: number,
 *   layerInversions: number,
 *   unreachableSrc: number,
 * }} ArchSummary
 * @typedef {{
 *   summary: ArchSummary,
 *   layerInversions: ArchInversion[],
 *   unreachableSrc: string[],
 *   reachableSrc: string[],
 * }} ArchAnalysis
 */

/** @type {PackLayerRule[]} */
export const PACK_LAYER_RULES = [
  {
    fromRe: /^src\/packs\/rop[1-6]\/domain\//,
    forbiddenRe: /(^|\/)(?:application|presentation|adapters|render|ui|host)\//,
    kind: 'domain-layer-inversion',
  },
  {
    fromRe: /^src\/packs\/rop[1-6]\/application\//,
    forbiddenRe: /(^|\/)(?:presentation|adapters|render|ui|host)\//,
    kind: 'application-layer-inversion',
  },
  {
    fromRe: /^src\/packs\/rop[1-6]\/presentation\//,
    forbiddenRe: /(^|\/)(?:adapters|host)\//,
    kind: 'presentation-layer-inversion',
  },
];

/**
 * @param {any} root
 * @param {(node: any) => void} visit
 */
function walkAst(root, visit) {
  const stack = [root];
  while (stack.length > 0) {
    const node = stack.pop();
    if (!node || typeof node.type !== 'string') continue;
    visit(node);
    for (const key in node) {
      if (AST_SKIP_KEYS.has(key)) continue;
      const child = node[key];
      if (Array.isArray(child)) {
        for (let i = 0; i < child.length; i += 1) stack.push(child[i]);
      } else if (child && typeof child.type === 'string') {
        stack.push(child);
      }
    }
  }
}

/**
 * @param {any} node
 * @returns {boolean}
 */
function isImportMetaUrl(node) {
  return Boolean(node)
    && node.type === 'MemberExpression'
    && node.object?.type === 'MetaProperty'
    && node.object.meta?.name === 'import'
    && node.property?.name === 'url';
}

/**
 * Extracts every module specifier that can form a static dependency edge:
 * import declarations, re-exports, literal dynamic import(), and literal
 * `new URL('*.js' | '*.mjs', import.meta.url)` references.
 * @param {EspreeLike} espree
 * @param {string} code
 * @returns {ModuleRef[]}
 */
export function extractModuleRefs(espree, code) {
  const ast = espree.parse(code, PARSE_OPTS);
  /** @type {ModuleRef[]} */
  const refs = [];
  for (const node of ast.body || []) {
    if (node.type !== 'ImportDeclaration'
      && node.type !== 'ExportNamedDeclaration'
      && node.type !== 'ExportAllDeclaration') continue;
    if (!node.source || typeof node.source.value !== 'string') continue;
    refs.push({
      spec: node.source.value,
      line: node.loc?.start?.line ?? 0,
      kind: node.type === 'ImportDeclaration' ? 'static' : 'export',
    });
  }
  const needsDynamicScan = /\bimport\s*\(/.test(code);
  const needsUrlScan = /\bnew\s+URL\s*\(/.test(code);
  if (!needsDynamicScan && !needsUrlScan) return refs;
  walkAst(ast, (node) => {
    if (node.type === 'ImportExpression'
      && node.source?.type === 'Literal' && typeof node.source.value === 'string') {
      refs.push({ spec: node.source.value, line: node.loc?.start?.line ?? 0, kind: 'dynamic' });
    }
    if (node.type === 'NewExpression' && node.callee?.type === 'Identifier' && node.callee.name === 'URL'
      && Array.isArray(node.arguments) && node.arguments.length >= 2
      && node.arguments[0]?.type === 'Literal' && typeof node.arguments[0].value === 'string'
      && isImportMetaUrl(node.arguments[1])) {
      const target = node.arguments[0].value;
      if (target.endsWith('.js') || target.endsWith('.mjs')) {
        refs.push({ spec: target, line: node.loc?.start?.line ?? 0, kind: 'url' });
      }
    }
  });
  return refs;
}

/**
 * Resolves a relative specifier textually to a POSIX repo-relative path.
 * Query/fragment suffixes are dropped; `..` escapes above the repo return null.
 * @param {string} fromRel
 * @param {string} spec
 * @returns {string | null}
 */
export function resolveSpecRel(fromRel, spec) {
  const clean = spec.replace(/[?#].*$/, '');
  if (!clean.startsWith('.')) return null;
  const parts = fromRel.split('/');
  parts.pop();
  for (const segment of clean.split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') {
      if (parts.length === 0) return null;
      parts.pop();
    } else {
      parts.push(segment);
    }
  }
  return parts.join('/');
}

/**
 * @param {string} targetRel
 * @returns {boolean}
 */
export function isLayerTarget(targetRel) {
  return typeof targetRel === 'string' && LAYER_SEGMENT_RE.test(targetRel);
}

/**
 * @param {string} fromRel
 * @returns {boolean}
 */
export function isSharedDir(fromRel) {
  return typeof fromRel === 'string' && SHARED_DIR_RE.test(fromRel);
}

/**
 * @param {string} targetRel
 * @returns {boolean}
 */
export function isPackTarget(targetRel) {
  return typeof targetRel === 'string' && PACK_TARGET_RE.test(targetRel);
}

/**
 * @param {string} fromRel
 * @param {string} targetRel
 * @returns {PackLayerInversionKind | null}
 */
export function classifyPackInversion(fromRel, targetRel) {
  for (const rule of PACK_LAYER_RULES) {
    if (rule.fromRe.test(fromRel) && rule.forbiddenRe.test(targetRel)) return rule.kind;
  }
  return null;
}

/**
 * @param {string} fromRel
 * @param {ModuleRef[]} refs
 * @returns {ArchInversion[]}
 */
export function findLayerInversionsForFile(fromRel, refs) {
  /** @type {ArchInversion[]} */
  const inversions = [];
  const isPackCore = PACK_CORE_RE.test(fromRel);
  const isShared = isSharedDir(fromRel);
  const isPackLayer = PACK_LAYER_RULES.some((rule) => rule.fromRe.test(fromRel));
  if (!isPackCore && !isShared && !isPackLayer) return inversions;
  for (const ref of refs) {
    if (!ref.spec.startsWith('.')) continue;
    const target = resolveSpecRel(fromRel, ref.spec);
    if (!target) continue;
    const packLayerKind = classifyPackInversion(fromRel, target);
    if (isPackCore && isLayerTarget(target)) {
      inversions.push({ from: fromRel, spec: ref.spec, line: ref.line, target, kind: 'pack-core-to-render' });
    } else if (isShared && isPackTarget(target)) {
      inversions.push({ from: fromRel, spec: ref.spec, line: ref.line, target, kind: 'shared-to-pack' });
    } else if (packLayerKind) {
      inversions.push({ from: fromRel, spec: ref.spec, line: ref.line, target, kind: packLayerKind });
    }
  }
  return inversions;
}

/**
 * @param {Iterable<string>} entryRels
 * @param {(rel: string) => string[]} expand
 * @returns {Set<string>}
 */
export function computeReachability(entryRels, expand) {
  /** @type {Set<string>} */
  const visited = new Set();
  const stack = [...entryRels];
  while (stack.length > 0) {
    const rel = String(stack.pop());
    if (visited.has(rel)) continue;
    visited.add(rel);
    for (const next of expand(rel)) {
      if (!visited.has(next)) stack.push(next);
    }
  }
  return visited;
}

/**
 * @param {string} dir
 * @param {string[]} exts
 * @param {string[]} [out]
 * @returns {string[]}
 */
function walkModuleFiles(dir, exts, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkModuleFiles(full, exts, out);
    else if (entry.isFile() && exts.some((ext) => full.endsWith(ext))) out.push(full);
  }
  return out;
}

/**
 * @param {string} fromAbs
 * @param {string} spec
 * @returns {string | null}
 */
function resolveModuleTarget(fromAbs, spec) {
  const clean = spec.replace(/[?#].*$/, '');
  if (!clean.startsWith('.')) return null;
  const base = join(dirname(fromAbs), clean);
  const candidates = [base, `${base}.js`, `${base}.mjs`, join(base, 'index.js')];
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

/**
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
function compareStrings(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * @param {ArchInversion} a
 * @param {ArchInversion} b
 * @returns {number}
 */
function compareInversions(a, b) {
  return compareStrings(a.from, b.from)
    || a.line - b.line
    || compareStrings(a.spec, b.spec)
    || compareStrings(a.target, b.target);
}

/**
 * Full architecture scan over the repository working tree. Always walks the
 * complete src/ + server/ + scripts/ graph, so --changed / --pack filtered
 * runs cannot produce false-positive unreachable findings.
 * @param {{ root: string, espree: EspreeLike }} params
 * @returns {ArchAnalysis}
 */
export function analyzeArchitecture({ root, espree }) {
  const srcFiles = walkModuleFiles(join(root, 'src'), ['.js']);
  const serverFiles = walkModuleFiles(join(root, 'server'), ['.js']);
  const scriptFiles = walkModuleFiles(join(root, 'scripts'), ['.js', '.mjs']);
  /** @type {Map<string, ModuleRef[]>} */
  const refsCache = new Map();
  /** @param {string} abs */
  const refsOf = (abs) => {
    if (refsCache.has(abs)) return refsCache.get(abs) ?? [];
    /** @type {ModuleRef[]} */
    let refs = [];
    try {
      refs = extractModuleRefs(espree, readFileSync(abs, 'utf8'));
    } catch {
      refs = []; // syntax errors are reported by the linkage phase
    }
    refsCache.set(abs, refs);
    return refs;
  };
  /** @param {string} abs */
  const relOf = (abs) => relative(root, abs).split(sep).join('/');

  const packCoreFiles = srcFiles.filter((abs) => PACK_CORE_RE.test(relOf(abs)));
  const sharedFiles = srcFiles.filter((abs) => SHARED_DIR_RE.test(relOf(abs)));
  const packLayerFiles = srcFiles.filter((abs) => PACK_LAYER_RULES.some((rule) => rule.fromRe.test(relOf(abs))));
  /** @type {ArchInversion[]} */
  const inversions = [];
  /** @type {Set<string>} */
  const seenInversions = new Set();
  for (const abs of [...packCoreFiles, ...sharedFiles, ...packLayerFiles]) {
    for (const inversion of findLayerInversionsForFile(relOf(abs), refsOf(abs))) {
      const key = `${inversion.from}\u0000${inversion.spec}\u0000${inversion.line}\u0000${inversion.target}`;
      if (seenInversions.has(key)) continue;
      seenInversions.add(key);
      inversions.push(inversion);
    }
  }
  inversions.sort(compareInversions);

  const entryRels = [
    'src/entry.js',
    'src/packs/rop6/resources/decode-worker.js',
    ...serverFiles.map(relOf),
    ...scriptFiles.map(relOf),
  ];
  /** @param {string} rel */
  const expand = (rel) => {
    const abs = join(root, rel);
    /** @type {string[]} */
    const next = [];
    for (const ref of refsOf(abs)) {
      if (!ref.spec.startsWith('.')) continue;
      const target = resolveModuleTarget(abs, ref.spec);
      if (target) next.push(relOf(target));
    }
    return next;
  };
  const reachable = computeReachability(entryRels, expand);
  const allSrcRels = srcFiles.map(relOf);
  const reachableSrc = allSrcRels.filter((rel) => reachable.has(rel)).sort(compareStrings);
  const unreachableSrc = allSrcRels.filter((rel) => !reachable.has(rel)).sort(compareStrings);

  return {
    summary: {
      srcFiles: srcFiles.length,
      packCoreFiles: packCoreFiles.length,
      entryRoots: new Set(entryRels).size,
      reachableModules: reachable.size,
      layerInversions: inversions.length,
      unreachableSrc: unreachableSrc.length,
    },
    layerInversions: inversions,
    unreachableSrc,
    reachableSrc,
  };
}

/**
 * @param {ArchAnalysis} analysis
 * @returns {{ schema: string, summary: ArchSummary, layerInversions: ArchInversion[], unreachableSrc: string[] }}
 */
export function buildArchBaseline(analysis) {
  return {
    schema: ARCH_BASELINE_SCHEMA,
    summary: { ...analysis.summary },
    layerInversions: analysis.layerInversions.map((inversion) => {
      /** @type {ArchInversion} */
      const entry = { from: inversion.from, spec: inversion.spec, line: inversion.line, target: inversion.target };
      if (inversion.kind) entry.kind = inversion.kind;
      return entry;
    }),
    unreachableSrc: [...analysis.unreachableSrc],
  };
}

/**
 * @param {unknown} doc
 * @returns {boolean}
 */
export function isValidArchBaseline(doc) {
  if (!doc || typeof doc !== 'object') return false;
  const candidate = /** @type {{ schema?: unknown, layerInversions?: unknown, unreachableSrc?: unknown }} */ (doc);
  return candidate.schema === ARCH_BASELINE_SCHEMA
    && Array.isArray(candidate.layerInversions)
    && Array.isArray(candidate.unreachableSrc);
}

/**
 * @param {ArchInversion} inversion
 * @returns {string}
 */
function inversionKey(inversion) {
  return `${inversion.from}\u0000${inversion.spec}\u0000${inversion.target}`;
}

/**
 * Ratchet: only NEW inversions / unreachable modules fail. Baseline entries
 * that disappear are fine (Stage 2 refreshes the baseline after pruning).
 * @param {ArchAnalysis} analysis
 * @param {{ layerInversions?: ArchInversion[], unreachableSrc?: string[] } | null} baselineDoc
 * @returns {{
 *   legacyInversions: number,
 *   newInversions: ArchInversion[],
 *   legacyUnreachable: number,
 *   newUnreachable: string[],
 *   totalFindings: number,
 * }}
 */
export function evaluateArchRatchet(analysis, baselineDoc) {
  const baseInversions = new Set((baselineDoc?.layerInversions || []).map(inversionKey));
  const baseUnreachable = new Set(baselineDoc?.unreachableSrc || []);
  const newInversions = analysis.layerInversions.filter((inversion) => !baseInversions.has(inversionKey(inversion)));
  const newUnreachable = analysis.unreachableSrc.filter((rel) => !baseUnreachable.has(rel));
  return {
    legacyInversions: analysis.layerInversions.length - newInversions.length,
    newInversions,
    legacyUnreachable: analysis.unreachableSrc.length - newUnreachable.length,
    newUnreachable,
    totalFindings: newInversions.length + newUnreachable.length,
  };
}

/**
 * Non-mutating negative canary. Runs the real extractor on synthetic code:
 *  (a) src/packs/rop2/core/__canary__.js importing ../render/fake.js MUST be
 *      classified as a pack-core-to-render layer inversion;
 *  (b) src/game/canary.js importing ../packs/rop1/domain/patches/policy.js
 *      MUST be classified as a shared-to-pack layer inversion;
 *  (c) an isolated synthetic src/ node MUST stay unreachable while its sibling
 *      synthetic module is reachable from the synthetic entry.
 * @param {EspreeLike} espree
 * @returns {{ ok: boolean, inversionCaught: boolean, sharedToPackCaught: boolean, unreachableCaught: boolean }}
 */
export function runArchCanary(espree) {
  const refs = extractModuleRefs(espree, "import { fake } from '../render/fake.js';\nexport const archCanaryValue = fake;\n");
  const inversions = findLayerInversionsForFile('src/packs/rop2/core/__canary__.js', refs);
  const inversionCaught = inversions.length === 1
    && inversions[0].target === 'src/packs/rop2/render/fake.js'
    && inversions[0].kind === 'pack-core-to-render';

  const sharedRefs = extractModuleRefs(
    espree,
    "import { fake } from '../packs/rop1/domain/patches/policy.js';\nexport const archCanarySharedValue = fake;\n",
  );
  const sharedInversions = findLayerInversionsForFile('src/game/canary.js', sharedRefs);
  const sharedToPackCaught = sharedInversions.length === 1
    && sharedInversions[0].target === 'src/packs/rop1/domain/patches/policy.js'
    && sharedInversions[0].kind === 'shared-to-pack';

  const graph = new Map([
    ['src/entry.js', ['src/__canary_reachable__.js']],
    ['src/__canary_reachable__.js', []],
    ['src/__canary_unreachable__.js', []],
  ]);
  const visited = computeReachability(['src/entry.js'], (rel) => graph.get(rel) || []);
  const unreachableCaught = visited.has('src/__canary_reachable__.js') && !visited.has('src/__canary_unreachable__.js');
  return {
    ok: inversionCaught && sharedToPackCaught && unreachableCaught,
    inversionCaught,
    sharedToPackCaught,
    unreachableCaught,
  };
}
