#!/usr/bin/env node
// @ts-check
// Diff-gated progressive coding standards runner (E9 + E16).
//
// Uses eslint.standards.config.mjs (zero new npm dependencies).
// Default mode (`--diff`): inspects changed/added lines in src/, server/, and
// scripts/ vs --base (default: merge-base with master, else HEAD).
// Full audit mode (`--all`): inspects all files in src/, server/, and scripts/.
//
// Usage: node scripts/qa-standards.mjs [--diff | --all] [--base REF] [--json] [--no-canary] [--] [paths...]
// With --diff, explicit paths are scoped to their changed lines; --all audits whole files.
// Exit: 0 pass | 1 findings | 2 usage/config error.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const STANDARDS_ROOTS = ['src', 'server', 'scripts'];
const SKIP_DIRS = new Set(['node_modules', '.git', '__pycache__', '.serena', 'dist', '.analysis', 'scratch', 'public', '.venv-audit', '.cache', 'reference']);

/**
 * @param {readonly string[]} argv
 * @returns {{ opts: { mode: 'diff' | 'all', base: string | null, json: boolean, canary: boolean, paths: string[], help: boolean }, errors: string[] }}
 */
export function parseStandardsArgs(argv) {
  /** @type {{ mode: 'diff' | 'all', base: string | null, json: boolean, canary: boolean, paths: string[], help: boolean }} */
  const opts = { mode: 'diff', base: null, json: false, canary: true, paths: [], help: false };
  const errors = [];
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--') {
      for (let j = i + 1; j < argv.length; j += 1) opts.paths.push(argv[j]);
      break;
    }
    if (!a.startsWith('-')) { opts.paths.push(a); continue; }
    if (a === '--diff') { opts.mode = 'diff'; continue; }
    if (a === '--all') { opts.mode = 'all'; continue; }
    if (a === '--json') { opts.json = true; continue; }
    if (a === '--no-canary') { opts.canary = false; continue; }
    if (a === '--help' || a === '-h') { opts.help = true; continue; }
    if (a === '--base' || a.startsWith('--base=')) {
      const v = a === '--base' ? argv[++i] : a.slice('--base='.length);
      if (!v) errors.push('missing value for --base');
      else opts.base = v;
      continue;
    }
    errors.push(`unknown argument: ${a}`);
  }
  return { opts, errors };
}

function toPosix(p) {
  return p.split(sep).join('/').replace(/\\/g, '/');
}

function isStandardsFile(rel) {
  if (rel.startsWith('src/') || rel.startsWith('server/')) return rel.endsWith('.js');
  if (rel.startsWith('scripts/')) return rel.endsWith('.mjs');
  return false;
}

function walkStandardsFiles(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkStandardsFiles(full, out);
    else if (entry.isFile() && isStandardsFile(toPosix(relative(ROOT, full)))) out.push(full);
  }
  return out;
}

function gitText(args) {
  const r = spawnSync('git', ['-c', 'core.quotepath=false', ...args], {
    cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, windowsHide: true,
  });
  return { status: r.status, stdout: r.stdout || '', stderr: r.stderr || '' };
}

function resolveDiffBase(baseArg) {
  if (baseArg) {
    const r = gitText(['rev-parse', '--verify', '--quiet', `${baseArg}^{commit}`]);
    if (r.status !== 0) throw new Error(`--base ${baseArg}: not a commit`);
    return r.stdout.trim();
  }
  for (const candidate of ['master', 'origin/master']) {
    const r = gitText(['merge-base', 'HEAD', candidate]);
    if (r.status === 0 && r.stdout.trim()) return r.stdout.trim();
  }
  const head = gitText(['rev-parse', '--verify', '--quiet', 'HEAD']);
  return head.status === 0 ? head.stdout.trim() : null;
}

/**
 * Parses `git diff -U0` into `Map<relPath, Set<lineNumber>>` of added/modified lines.
 * @param {string} diffText
 * @returns {Map<string, Set<number>>}
 */
export function parseDiffChangedLines(diffText) {
  const byFile = new Map();
  let curFile = null;
  for (const line of String(diffText).split(/\r?\n/)) {
    if (line.startsWith('+++ b/')) {
      curFile = line.slice(6);
      if (!byFile.has(curFile)) byFile.set(curFile, new Set());
      continue;
    }
    if (line.startsWith('+++ /dev/null')) { curFile = null; continue; }
    if (!curFile || !line.startsWith('@@ ')) continue;
    const m = /\+(\d+)(?:,(\d+))?/.exec(line);
    if (!m) continue;
    const start = Number(m[1]);
    const count = m[2] === undefined ? 1 : Number(m[2]);
    const set = byFile.get(curFile);
    for (let ln = start; ln < start + count; ln += 1) set.add(ln);
  }
  return byFile;
}

/**
 * Parse `git diff --name-status -z` output, consuming 3 NUL fields for
 * rename/copy entries (`R*`/`C*`) and 2 NUL fields for single-path entries
 * so mixed status streams never desynchronize rename target extraction.
 * @param {string} nulText
 * @returns {Set<string>}
 */
export function parseNameStatusRenames(nulText) {
  const renamed = new Set();
  const tokens = nulText.split('\0');
  for (let i = 0; i < tokens.length; ) {
    const status = tokens[i++];
    if (!status) continue;
    if (status.startsWith('R') || status.startsWith('C')) {
      const newPath = tokens[i + 1];
      i += 2;
      if (status.startsWith('R') && newPath) renamed.add(newPath);
    } else {
      i += 1;
    }
  }
  return renamed;
}

function collectDiffTargets(baseArg) {
  const baseSha = resolveDiffBase(baseArg);
  const diffArgs = baseSha ? ['diff', '-U0', '--no-renames', baseSha] : ['diff', '-U0', '--no-renames'];
  const changedLinesByRel = parseDiffChangedLines(gitText(diffArgs).stdout);
  const addedFullFiles = new Set();

  // A pure `git mv` is a move, not new code: the renamed target keeps only
  // the lines actually edited inside it (rename-aware hunks), and never
  // enters the full-file audit that new files get.
  const renamedTargets = new Set();
  if (baseSha) {
    const status = gitText(['diff', '--name-status', '--diff-filter=R', '--find-renames', '-M', '-z', baseSha]).stdout;
    for (const target of parseNameStatusRenames(status)) {
      if (!isStandardsFile(target)) continue;
      renamedTargets.add(target);
      changedLinesByRel.set(target, new Set());
    }
    if (renamedTargets.size > 0) {
      const movedLines = parseDiffChangedLines(gitText(['diff', '-U0', '--find-renames', '-M', baseSha]).stdout);
      for (const target of renamedTargets) {
        changedLinesByRel.set(target, movedLines.get(target) ?? new Set());
      }
    }
  }

  for (const rel of gitText(['ls-files', '--others', '--exclude-standard', '-z']).stdout.split('\0').filter(Boolean)) {
    if (isStandardsFile(rel)) addedFullFiles.add(rel);
  }
  if (baseSha) {
    const added = gitText(['diff', '--name-only', '--diff-filter=A', '--no-renames', '-z', baseSha]).stdout;
    for (const rel of added.split('\0').filter(Boolean)) {
      if (isStandardsFile(rel) && !renamedTargets.has(rel)) addedFullFiles.add(rel);
    }
  }

  const files = new Set();
  for (const rel of [...changedLinesByRel.keys(), ...addedFullFiles]) {
    if (isStandardsFile(rel) && existsSync(join(ROOT, rel))) files.add(resolve(ROOT, rel));
  }
  return { baseSha, files: [...files].sort(), changedLinesByRel, addedFullFiles };
}

function collectExplicitPaths(paths) {
  const files = new Set();
  for (const p of paths) {
    const abs = resolve(ROOT, p);
    if (!existsSync(abs)) throw new Error(`path not found: ${p}`);
    const st = statSync(abs);
    if (st.isDirectory()) for (const f of walkStandardsFiles(abs)) files.add(f);
    else if (st.isFile()) files.add(abs);
  }
  return [...files].sort();
}

function resolveTargets(opts) {
  if (opts.paths.length > 0) {
    const explicit = collectExplicitPaths(opts.paths);
    if (opts.mode === 'all') {
      return { mode: 'all', baseSha: null, files: explicit, changedLinesByRel: null, addedFullFiles: null };
    }
    // --diff with explicit paths stays diff-scoped: only changed lines within
    // the requested files are gated (added/untracked files are checked whole).
    const target = collectDiffTargets(opts.base);
    const wanted = new Set(explicit);
    return { ...target, mode: 'diff', files: target.files.filter((file) => wanted.has(file)) };
  }
  if (opts.mode === 'all') {
    const files = [];
    for (const r of STANDARDS_ROOTS) walkStandardsFiles(join(ROOT, r), files);
    return { mode: 'all', baseSha: null, files: files.sort(), changedLinesByRel: null, addedFullFiles: null };
  }
  return { mode: 'diff', ...collectDiffTargets(opts.base) };
}

// Function-level ESLint rules report only the declaration header, so a changed
// line inside the body would otherwise bypass --diff. These rules are mapped to
// their tightest enclosing function range before the overlap test.
export const FUNCTION_SCOPE_RULES = Object.freeze(new Set([
  'complexity',
  'max-lines-per-function',
  'max-depth',
  'max-nested-callbacks',
  'max-params',
  'max-statements',
]));

const FUNCTION_NODE_TYPES = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);
const STANDARDS_PARSE_OPTS = Object.freeze({ ecmaVersion: 'latest', sourceType: 'module', loc: true });
const AST_SKIP_KEYS = new Set(['parent', 'loc', 'range', 'start', 'end', 'type', 'raw']);

/**
 * Collects every `[startLine, endLine]` range for FunctionDeclaration,
 * FunctionExpression and ArrowFunctionExpression nodes in an ESTree AST.
 * @param {any} ast
 * @returns {{ startLine: number, endLine: number }[]}
 */
export function extractFunctionRanges(ast) {
  /** @type {{ startLine: number, endLine: number }[]} */
  const ranges = [];
  /** @param {any} node */
  const visit = (node) => {
    if (!node || typeof node.type !== 'string') return;
    if (FUNCTION_NODE_TYPES.has(node.type) && node.loc) {
      ranges.push({ startLine: node.loc.start.line, endLine: node.loc.end.line });
    }
    for (const key in node) {
      if (AST_SKIP_KEYS.has(key)) continue;
      const child = node[key];
      if (Array.isArray(child)) {
        for (let i = 0; i < child.length; i += 1) visit(child[i]);
      } else if (child && typeof child.type === 'string') {
        visit(child);
      }
    }
  };
  visit(ast);
  return ranges;
}

/**
 * @param {{ startLine: number, endLine: number }[]} ranges
 * @param {number} line
 * @param {number} endLine
 * @returns {{ startLine: number, endLine: number } | null}
 */
function tightestEnclosingRange(ranges, line, endLine) {
  let best = null;
  for (const range of ranges) {
    if (range.startLine > line || range.endLine < endLine) continue;
    if (!best || (range.endLine - range.startLine) < (best.endLine - best.startLine)) best = range;
  }
  return best;
}

/**
 * @param {{ line?: number, endLine?: number, ruleId?: string | null }} message
 * @param {Set<number>} touchedLines
 * @param {{ startLine: number, endLine: number }[] | null} [functionRanges]
 * @returns {boolean}
 */
export function messageOverlapsTouchedLines(message, touchedLines, functionRanges = null) {
  const start = message.line || 0;
  const end = message.endLine || start;
  if (functionRanges && FUNCTION_SCOPE_RULES.has(message.ruleId || '')) {
    const enclosing = tightestEnclosingRange(functionRanges, start, end);
    if (enclosing) {
      for (const ln of touchedLines) {
        if (ln >= enclosing.startLine && ln <= enclosing.endLine) return true;
      }
      return false;
    }
  }
  if (touchedLines.has(start)) return true;
  for (const ln of touchedLines) {
    if (ln >= start && ln <= end) return true;
  }
  return false;
}

/**
 * @param {any[]} results
 * @param {{ mode: string, changedLinesByRel: Map<string, Set<number>> | null, addedFullFiles: Set<string> | null }} target
 * @param {any} espree
 * @returns {{ findings: any[], byRule: Record<string, number> }}
 */
function collectFindings(results, target, espree) {
  /** @type {{ file: string, line: number, column: number, rule: string, message: string }[]} */
  const findings = [];
  /** @type {Record<string, number>} */
  const byRule = {};
  /** @type {Map<string, { startLine: number, endLine: number }[] | null>} */
  const rangeCache = new Map();
  /**
   * @param {string} rel
   * @param {string} filePath
   * @returns {{ startLine: number, endLine: number }[] | null}
   */
  const rangesFor = (rel, filePath) => {
    if (rangeCache.has(rel)) return rangeCache.get(rel) ?? null;
    /** @type {{ startLine: number, endLine: number }[] | null} */
    let ranges = null;
    try {
      ranges = extractFunctionRanges(espree.parse(readFileSync(filePath, 'utf8'), STANDARDS_PARSE_OPTS));
    } catch {
      ranges = null; // unparseable files already surface as ESLint parse-error findings
    }
    rangeCache.set(rel, ranges);
    return ranges;
  };
  for (const result of results) {
    const rel = toPosix(relative(ROOT, result.filePath));
    const filterDiff = target.mode === 'diff' && !(target.addedFullFiles?.has(rel)) && Boolean(target.changedLinesByRel?.get(rel));
    const touched = filterDiff ? target.changedLinesByRel?.get(rel) ?? null : null;
    const needsRanges = touched !== null
      && result.messages.some((m) => m.severity >= 2 && FUNCTION_SCOPE_RULES.has(m.ruleId || ''));
    const ranges = needsRanges ? rangesFor(rel, result.filePath) : null;
    for (const m of result.messages) {
      if (m.severity < 2) continue;
      if (touched && !messageOverlapsTouchedLines(m, touched, ranges)) continue;
      const rule = m.ruleId || 'parse-error';
      byRule[rule] = (byRule[rule] || 0) + 1;
      findings.push({ file: rel, line: m.line || 0, column: m.column || 0, rule, message: m.message });
    }
  }
  return { findings, byRule };
}

export async function runStandardsCanary(eslint) {
  const snippet = [
    'export function roP1BadPrefix(a) {',
    '  if (a) { if (a) { if (a) { if (a) { if (a) { return 1; } } } } }',
    '  try { return a; } catch {}',
    '}',
    '',
  ].join('\n');
  const [res] = await eslint.lintText(snippet, { filePath: join(ROOT, 'src', '__qa-standards-canary__.js') });
  const ruleIds = new Set((res?.messages || []).map((m) => m.ruleId));
  const missing = ['rop-standards/no-mixed-pack-prefix', 'rop-standards/no-silent-catch', 'max-depth']
    .filter((r) => !ruleIds.has(r));
  return { ok: missing.length === 0, missing, triggered: [...ruleIds].sort() };
}

function printReport(payload, asJson) {
  if (asJson) {
    process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
    return;
  }
  console.log(`qa-standards (${payload.mode}): ${payload.status} (files ${payload.filesChecked}, findings ${payload.findingCount})`);
  if (!payload.canary.ok) console.log(`  canary FAIL: missing rules ${payload.canary.missing.join(', ')}`);
  for (const f of payload.findings.slice(0, 40)) {
    console.log(`  ${f.file}:${f.line}:${f.column} [${f.rule}] ${f.message}`);
  }
  if (payload.findings.length > 40) console.log(`  ... and ${payload.findings.length - 40} more`);
}

async function main() {
  const { opts, errors } = parseStandardsArgs(process.argv.slice(2));
  if (opts.help) {
    console.log('qa-standards — progressive diff-gated coding standards\nUsage: node scripts/qa-standards.mjs [--diff | --all] [--base REF] [--json] [--no-canary] [--] [paths...]\n  --diff (default): gate only changed lines; explicit paths stay diff-scoped.\n  --all: audit whole files (use for one-off full sweeps).');
    return 0;
  }
  if (errors.length > 0) { console.error(`qa-standards: ${errors.join('; ')}`); return 2; }

  let ESLint;
  try { ({ ESLint } = await import('eslint')); } catch (error) {
    console.error(`qa-standards: eslint unavailable: ${error.message}`);
    return 2;
  }
  /** @type {any} */
  let espree;
  try {
    // Resolve through ESLint's dependency so the parser version always matches.
    const nodeModuleSpecifier = 'node:module';
    const { createRequire } = await import(nodeModuleSpecifier);
    const importMetaResolve = /** @type {{ resolve: (specifier: string) => string }} */ (
      /** @type {unknown} */ (import.meta)
    ).resolve;
    espree = createRequire(importMetaResolve('eslint'))('espree');
  } catch (error) {
    console.error(`qa-standards: bundled espree unavailable: ${error.message}`);
    return 2;
  }

  let target;
  try { target = resolveTargets(opts); } catch (error) {
    console.error(`qa-standards: ${error.message}`);
    return 2;
  }

  const eslint = new ESLint({
    cwd: ROOT,
    overrideConfigFile: join(ROOT, 'eslint.standards.config.mjs'),
    fix: false,
    concurrency: target.files.length >= 64 ? 'auto' : 'off',
  });

  const canary = opts.canary ? await runStandardsCanary(eslint) : { ok: true, skipped: true };
  const results = target.files.length > 0 ? await eslint.lintFiles(target.files) : [];
  const { findings, byRule } = collectFindings(results, target, espree);
  const ok = canary.ok && findings.length === 0;
  const payload = {
    tool: 'qa-standards',
    mode: target.mode,
    base: target.baseSha,
    status: ok ? 'PASS' : 'FAIL',
    canary,
    filesChecked: target.files.length,
    findingCount: findings.length,
    byRule,
    findings,
  };
  printReport(payload, opts.json);
  return ok ? 0 : 1;
}

if (process.argv[1] && import.meta.filename === resolve(process.argv[1])) {
  process.exit(await main());
}
