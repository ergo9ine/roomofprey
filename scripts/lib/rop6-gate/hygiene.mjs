// Stage 1 (HYGIENE): checks on the files changed versus a base.
//
//   eslint       the repo's own bug-rule config (eslint.config.mjs), JSON output
//   fffd         byte-accurate count of U+FFFD (EF BF BD); every hit line is
//                reported; deliberate literals live in hygiene-allowlist.json
//   utf8         the file decodes as strict UTF-8 (mangled Korean shows up as
//                invalid bytes or U+FFFD) and holds no NUL byte; a file with a
//                text name (.js, .md, .json, ...) is always scanned, so one
//                saved as UTF-16 is red instead of skipped as binary
//   cr           LF only: no 0x0D byte (files git marks `-text` are sealed
//                receipts and exempt; hygiene-allowlist.json can exempt more;
//                every exemption is listed, and one that rests on a
//                .gitattributes the change edits is a warning)
//   imports      every relative import / export-from / dynamic import with a
//                literal specifier / require resolves to a file on disk, and
//                so does every root-absolute module path the page imports
//                ('/src/x.js' -> src/x.js, '/__qa/x' -> tests/headless/x, the
//                qa-headless / dev-server mapping); a target that is present
//                but untracked is a warning (commit it), present but gitignored
//                is an error from src/; a file the change DELETES is looked up
//                in every other JS file, so an unchanged importer of it is red
//                as well
//   analysis     nothing under src/ may import from .analysis (gitignored)
//   read         a file in scope that cannot be read was not checked: red
//
// The pure pieces (scanFffd, countCr, isTextByName, utf16Bom, scanModuleRefs,
// resolveRef, resolveRootRef, importersOfDeleted, allowlist matching) take
// buffers/strings so tests/rop6-gate.test.js can pin them.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { catchAllProbe, UNRELATED_PROBES } from './known-red.mjs';

export const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

const BINARY_EXT = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.ico', '.ogg', '.mp3', '.wav', '.mp4', '.webm',
  '.apk', '.so', '.arm32', '.arm64', '.bin', '.zip', '.gz', '.7z', '.ttf', '.otf', '.woff', '.woff2',
  '.pdf', '.xlsx', '.dex', '.pack', '.ftt', '.lzma', '.dll', '.exe', '.pyc',
]);

const JS_EXT = new Set(['.js', '.mjs', '.cjs']);

// Text by name: these are always scanned. A NUL byte in one of them is an
// error, never a reason to treat it as binary - a module saved as UTF-16 (or
// with binary junk in it) would otherwise skip eslint, the byte checks and the
// import scan and pass the stage silently.
const TEXT_EXT = new Set([
  '.js', '.mjs', '.cjs', '.ts', '.json', '.md', '.html', '.htm', '.css', '.txt', '.yml', '.yaml', '.sh', '.py',
  '.ps1', '.bat', '.cmd', '.svg', '.xml', '.csv', '.tsv', '.webmanifest', '.toml', '.ini', '.cfg',
]);
const TEXT_NAMES = new Set(['.gitignore', '.gitattributes', '.editorconfig', '.npmrc', '.nvmrc']);

export function isTextByName(path) {
  const p = toPosix(path);
  return TEXT_EXT.has(extname(p).toLowerCase()) || TEXT_NAMES.has(p.slice(p.lastIndexOf('/') + 1));
}

// 'UTF-16LE' | 'UTF-16BE' | null from the byte order mark
export function utf16Bom(buf) {
  if (buf.length < 2) return null;
  if (buf[0] === 0xff && buf[1] === 0xfe) return 'UTF-16LE';
  if (buf[0] === 0xfe && buf[1] === 0xff) return 'UTF-16BE';
  return null;
}

// The layers eslint.config.mjs gates (mirrors gateFiles() in scripts/qa-static.mjs):
// .js/.mjs under src/, scripts/, tests/ and eslint.config.mjs itself. Other
// JavaScript (tools/ workflow scripts that return at top level, public/) is
// outside the repo's lint contract: it is still scanned for imports, but a
// file that does not parse as a module only warns there.
export function isLintContract(path) {
  const p = toPosix(path);
  if (p === 'eslint.config.mjs') return true;
  if (!(p.endsWith('.js') || p.endsWith('.mjs'))) return false;
  return p.startsWith('src/') || p.startsWith('scripts/') || p.startsWith('tests/');
}

// ---------------------------------------------------------------------------
// git
// ---------------------------------------------------------------------------

export function git(root, args, { input, allowFail = false } = {}) {
  const r = spawnSync('git', ['-c', 'core.quotepath=false', '-c', 'core.autocrlf=false', ...args], {
    cwd: root,
    input,
    maxBuffer: 512 * 1024 * 1024,
    env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
    windowsHide: true,
  });
  if (r.error) throw new Error(`git ${args[0]}: ${r.error.message}`);
  if (r.status !== 0 && !allowFail) {
    throw new Error(`git ${args.join(' ')} exited ${r.status}: ${String(r.stderr).trim().slice(0, 300)}`);
  }
  return { status: r.status, stdout: r.stdout, stderr: String(r.stderr || '') };
}

function revParse(root, rev) {
  const r = git(root, ['rev-parse', '--verify', '--quiet', `${rev}^{commit}`], { allowFail: true });
  return r.status === 0 ? String(r.stdout).trim() : null;
}

// Base resolution: --base REF, else the merge-base with master (then
// origin/master), else the parent commit, else the empty tree.
export function resolveBase(root, baseArg) {
  if (baseArg) {
    const sha = revParse(root, baseArg);
    if (!sha) throw new Error(`--base ${baseArg}: not a commit in ${root}`);
    return { ref: baseArg, sha, how: '--base' };
  }
  // a missing ref makes merge-base exit nonzero: one git call per candidate
  for (const target of ['master', 'origin/master']) {
    const r = git(root, ['merge-base', 'HEAD', target], { allowFail: true });
    const sha = String(r.stdout).trim();
    if (r.status === 0 && sha !== '') return { ref: target, sha, how: `merge-base with ${target}` };
  }
  const parent = revParse(root, 'HEAD~1');
  if (parent) return { ref: 'HEAD~1', sha: parent, how: 'parent commit (no master ref)' };
  return { ref: 'empty-tree', sha: EMPTY_TREE, how: 'root commit' };
}

function splitZ(buf) {
  return String(buf).split('\0').filter((s) => s !== '');
}

// Tracked files changed in the working tree or commits since base, plus
// untracked non-ignored files. Deleted files are not returned.
export function changedFiles(root, baseSha, knownUntracked = null) {
  const diff = splitZ(git(root, ['diff', '--name-only', '--diff-filter=ACMRT', '--no-renames', '-z', baseSha]).stdout);
  const untracked = knownUntracked || splitZ(git(root, ['ls-files', '--others', '--exclude-standard', '-z']).stdout);
  const map = new Map();
  for (const p of diff) map.set(p, { path: p, untracked: false });
  for (const p of untracked) map.set(p, { path: p, untracked: true });
  return [...map.values()].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

// Tracked paths the change deletes (commits since base and the working tree;
// a rename counts as delete + add). Their importers may be unchanged files, so
// the import check looks those up separately (importersOfDeleted).
export function deletedFiles(root, baseSha) {
  return splitZ(git(root, ['diff', '--name-only', '--diff-filter=D', '--no-renames', '-z', baseSha]).stdout).sort();
}

export function allTrackedFiles(root) {
  const tracked = splitZ(git(root, ['ls-files', '-z']).stdout);
  const untracked = splitZ(git(root, ['ls-files', '--others', '--exclude-standard', '-z']).stdout);
  return {
    tracked: new Set(tracked),
    untracked: new Set(untracked),
    files: [...tracked.map((p) => ({ path: p, untracked: false })), ...untracked.map((p) => ({ path: p, untracked: true }))]
      .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)),
  };
}

// Paths git treats as `-text` (sealed bytes: CRs are deliberate there).
export function textUnsetPaths(root, paths) {
  if (paths.length === 0) return new Set();
  const r = git(root, ['check-attr', '-z', '--stdin', 'text'], { input: `${paths.join('\0')}\0`, allowFail: true });
  const parts = String(r.stdout).split('\0');
  const out = new Set();
  for (let i = 0; i + 2 < parts.length; i += 3) {
    if (parts[i + 1] === 'text' && parts[i + 2] === 'unset') out.add(parts[i]);
  }
  return out;
}

// ---------------------------------------------------------------------------
// byte checks (pure)
// ---------------------------------------------------------------------------

export function isProbablyText(path, buf) {
  if (isTextByName(path)) return true;
  if (BINARY_EXT.has(extname(path).toLowerCase())) return false;
  const n = Math.min(buf.length, 8192);
  for (let i = 0; i < n; i += 1) if (buf[i] === 0) return false;
  return true;
}

const FFFD_BYTES = Buffer.from([0xef, 0xbf, 0xbd]);

function showFffd(text) {
  return text.split(String.fromCodePoint(0xfffd)).join('<U+FFFD>');
}

// -> [{ line, count, col, text }] one record per line holding >= 1 U+FFFD.
// `text` is the line with every U+FFFD spelled <U+FFFD> (so the report
// itself carries no literal replacement character) cut to 200 chars.
export function scanFffd(buf) {
  const hits = [];
  let pos = buf.indexOf(FFFD_BYTES);
  if (pos === -1) return hits;
  let line = 1;
  let lineStart = 0;
  let scanned = 0;
  while (pos !== -1) {
    for (let i = scanned; i < pos; i += 1) {
      if (buf[i] === 0x0a) {
        line += 1;
        lineStart = i + 1;
      }
    }
    scanned = pos;
    let end = buf.indexOf(0x0a, pos);
    if (end === -1) end = buf.length;
    const last = hits[hits.length - 1];
    if (last && last.line === line) {
      last.count += 1;
    } else {
      const text = showFffd(buf.toString('utf8', lineStart, end).replace(/\r$/, ''));
      hits.push({ line, count: 1, col: pos - lineStart + 1, text: text.length > 200 ? `${text.slice(0, 200)}...` : text });
    }
    pos = buf.indexOf(FFFD_BYTES, pos + 3);
  }
  return hits;
}

// First byte offset that is not valid UTF-8, or -1 (strict: no overlongs, no
// surrogates, nothing above U+10FFFF).
export function firstInvalidUtf8(buf) {
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(buf);
    return -1;
  } catch {
    // fall through to locate the byte
  }
  let i = 0;
  const n = buf.length;
  while (i < n) {
    const b = buf[i];
    if (b < 0x80) {
      i += 1;
      continue;
    }
    let need = 0;
    let min = 0;
    if (b >= 0xc2 && b <= 0xdf) {
      need = 1;
      min = 0x80;
    } else if (b >= 0xe0 && b <= 0xef) {
      need = 2;
      min = 0x800;
    } else if (b >= 0xf0 && b <= 0xf4) {
      need = 3;
      min = 0x10000;
    } else {
      return i;
    }
    if (i + need >= n) return i; // truncated sequence at end of file
    let cp = b & (0x3f >> need);
    for (let k = 1; k <= need; k += 1) {
      const c = buf[i + k];
      if (c === undefined || (c & 0xc0) !== 0x80) return i;
      cp = (cp << 6) | (c & 0x3f);
    }
    if (cp < min || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return i;
    i += need + 1;
  }
  return -1;
}

export function lineOfOffset(buf, offset) {
  let line = 1;
  const end = Math.min(offset, buf.length);
  for (let i = 0; i < end; i += 1) if (buf[i] === 0x0a) line += 1;
  return line;
}

// -> { count, lines: [first <= 5 line numbers] }
export function countCr(buf) {
  let count = 0;
  const lines = [];
  let line = 1;
  for (let i = 0; i < buf.length; i += 1) {
    const b = buf[i];
    if (b === 0x0d) {
      count += 1;
      if (lines.length < 5 && lines[lines.length - 1] !== line) lines.push(line);
    } else if (b === 0x0a) {
      line += 1;
    }
  }
  return { count, lines };
}

// ---------------------------------------------------------------------------
// allowlist
// ---------------------------------------------------------------------------

// Like a known-red entry, an allowlist entry exempts ONE thing, so a catch-all
// is refused at load time (V-GT: { filePattern: '.' } exempted every file):
// every entry names its literal file (a filePattern can only narrow it, and
// one that matches an unrelated probe path is refused); a U+FFFD entry also
// names the line it allows (contains or lines) - a file-only entry would
// exempt any new U+FFFD of that file - and a contains snippet found inside an
// unrelated probe string ('e', ' ', '(') would match almost any line.
export function validateAllowlist(doc) {
  const problems = [];
  if (!doc || typeof doc !== 'object') return ['hygiene-allowlist: not an object'];
  for (const section of ['fffd', 'cr']) {
    if (!Array.isArray(doc[section])) {
      problems.push(`hygiene-allowlist: "${section}" must be an array`);
      continue;
    }
    doc[section].forEach((e, i) => {
      const where = `${section}[${i}]`;
      if (!e || typeof e !== 'object') {
        problems.push(`${where}: not an object`);
        return;
      }
      if (typeof e.file !== 'string' || e.file === '') problems.push(`${where}: needs the literal file (repo-relative path): a filePattern can only narrow it`);
      if (typeof e.reason !== 'string' || e.reason.trim() === '') problems.push(`${where}: reason required`);
      if (e.filePattern !== undefined) {
        let re = null;
        try {
          re = typeof e.filePattern === 'string' ? new RegExp(e.filePattern) : null;
        } catch {
          re = null;
        }
        const probe = re ? catchAllProbe('filePattern', re) : null;
        if (!re) problems.push(`${where}: filePattern must be a valid regex string`);
        else if (probe !== null) problems.push(`${where}: filePattern ${JSON.stringify(e.filePattern)} matches the unrelated probe ${JSON.stringify(probe)}, so it could exempt any file`);
      }
      if (e.lines !== undefined && !(Array.isArray(e.lines) && e.lines.length > 0 && e.lines.every((n) => Number.isInteger(n) && n > 0))) {
        problems.push(`${where}: lines must be a non-empty array of positive integers`);
      }
      if (e.contains !== undefined) {
        if (typeof e.contains !== 'string' || e.contains === '') problems.push(`${where}: contains must be a non-empty string`);
        else if (e.contains.includes(String.fromCodePoint(0xfffd))) problems.push(`${where}: contains must not hold a literal U+FFFD`);
        else {
          const probe = UNRELATED_PROBES.find((p) => p.includes(e.contains));
          if (probe !== undefined) problems.push(`${where}: contains ${JSON.stringify(e.contains)} is found in the unrelated probe ${JSON.stringify(probe)}, so it would allow almost any line`);
        }
      }
      if (section === 'fffd' && e.contains === undefined && e.lines === undefined) {
        problems.push(`${where}: needs the line it allows (contains or lines): a file-only entry would exempt any new U+FFFD of that file`);
      }
    });
  }
  return problems;
}

export function loadHygieneAllowlist(path) {
  const doc = JSON.parse(readFileSync(path, 'utf8'));
  const problems = validateAllowlist(doc);
  if (problems.length > 0) throw new Error(problems.join('; '));
  return doc;
}

function entryFileMatches(entry, file) {
  if (entry.file !== undefined && entry.file !== file) return false;
  if (entry.filePattern !== undefined && !new RegExp(entry.filePattern).test(file)) return false;
  return true;
}

// -> the allowlist entry covering this hit, or null.
export function fffdAllowedBy(allow, file, hit) {
  for (const e of allow.fffd) {
    if (!entryFileMatches(e, file)) continue;
    if (e.lines !== undefined && !e.lines.includes(hit.line)) continue;
    if (e.contains !== undefined && !hit.text.includes(e.contains)) continue;
    return e;
  }
  return null;
}

export function crAllowedBy(allow, file) {
  for (const e of allow.cr) if (entryFileMatches(e, file)) return e;
  return null;
}

// ---------------------------------------------------------------------------
// module references (acorn)
// ---------------------------------------------------------------------------

export async function loadAcorn() {
  try {
    return await import('acorn');
  } catch {
    return null;
  }
}

function literalString(node) {
  if (!node) return null;
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0 && node.quasis.length === 1) {
    return node.quasis[0].value.cooked;
  }
  return null;
}

// -> { refs: [{ kind, spec, line }], dynamicNonLiteral: n } | { error }
//   kind: import | export | dynamic | require | url
export function scanModuleRefs(source, acornMod) {
  let ast;
  try {
    ast = acornMod.parse(source, {
      ecmaVersion: 'latest',
      sourceType: 'module',
      allowHashBang: true,
      allowAwaitOutsideFunction: true,
      locations: true,
    });
  } catch (error) {
    return { error: String(error && error.message ? error.message : error) };
  }
  const refs = [];
  let dynamicNonLiteral = 0;
  const stack = [ast];
  while (stack.length > 0) {
    const node = stack.pop();
    switch (node.type) {
      case 'ImportDeclaration':
        refs.push({ kind: 'import', spec: node.source.value, line: node.loc.start.line });
        break;
      case 'ExportNamedDeclaration':
      case 'ExportAllDeclaration':
        if (node.source) refs.push({ kind: 'export', spec: node.source.value, line: node.loc.start.line });
        break;
      case 'ImportExpression': {
        const spec = literalString(node.source);
        if (spec === null) dynamicNonLiteral += 1;
        else refs.push({ kind: 'dynamic', spec, line: node.loc.start.line });
        break;
      }
      case 'CallExpression':
        if (node.callee.type === 'Identifier' && node.callee.name === 'require' && node.arguments.length > 0) {
          const spec = literalString(node.arguments[0]);
          if (spec !== null) refs.push({ kind: 'require', spec, line: node.loc.start.line });
        }
        break;
      case 'NewExpression':
        if (node.callee.type === 'Identifier' && node.callee.name === 'URL' && node.arguments.length >= 2) {
          const spec = literalString(node.arguments[0]);
          const base = node.arguments[1];
          if (spec !== null && base.type === 'MemberExpression' && base.object.type === 'MetaProperty'
            && base.property.type === 'Identifier' && base.property.name === 'url') {
            refs.push({ kind: 'url', spec, line: node.loc.start.line });
          }
        }
        break;
      default:
        break;
    }
    for (const key of Object.keys(node)) {
      if (key === 'loc') continue;
      const v = node[key];
      if (Array.isArray(v)) {
        for (let i = v.length - 1; i >= 0; i -= 1) {
          const c = v[i];
          if (c && typeof c.type === 'string') stack.push(c);
        }
      } else if (v && typeof v.type === 'string') {
        stack.push(v);
      }
    }
  }
  refs.sort((a, b) => a.line - b.line);
  return { refs, dynamicNonLiteral };
}

export function isRelativeSpec(spec) {
  return spec.startsWith('./') || spec.startsWith('../');
}

// Absolute path a relative specifier points at (query and hash dropped), or
// null for bare / absolute / URL specifiers.
export function resolveRef(fromAbs, spec) {
  if (!isRelativeSpec(spec)) return null;
  return resolve(dirname(fromAbs), spec.replace(/[?#].*$/, ''));
}

// A root-absolute specifier is a URL path on the page's origin: browser code
// (the page.evaluate bodies of tests/headless/*.mjs, src/**) imports
// '/src/<module>.js', which scripts/dev-server.mjs and scripts/qa-headless.mjs
// (mapUrl) serve from <root>/src/ (only .js/.mjs), and '/__qa/<file>', served
// from tests/headless/. Absolute path of the file, or null for any other
// root path (/assets6/... are gitignored staged bytes, not modules).
export function resolveRootRef(root, spec) {
  if (!spec.startsWith('/') || spec.startsWith('//')) return null;
  const path = spec.replace(/[?#].*$/, '');
  if (/^\/src\/.+\.m?js$/.test(path)) return resolve(root, path.slice(1));
  if (path.startsWith('/__qa/') && path.length > '/__qa/'.length) {
    let rest;
    try {
      rest = decodeURIComponent(path.slice('/__qa/'.length));
    } catch {
      rest = path.slice('/__qa/'.length);
    }
    return resolve(root, 'tests', 'headless', rest);
  }
  return null;
}

// Either kind: relative to the importing file, or root-absolute on the page.
export function resolveModuleRef(root, fromAbs, spec) {
  return resolveRef(fromAbs, spec) ?? resolveRootRef(root, spec);
}

export function mentionsAnalysis(spec) {
  return /(^|[\\/])\.analysis([\\/]|$)/.test(spec);
}

function toPosix(p) {
  return p.replace(/\\/g, '/');
}

function isFile(abs) {
  try {
    return statSync(abs).isFile();
  } catch {
    return false;
  }
}

// -> findings [{ severity: 'error'|'warn', check, file, line, message }]
// `caseMap` (optional): lower-case repo path -> the path as git knows it, so a
// specifier that only resolves because Windows ignores case is caught (it
// would fail on the Linux host).
export function checkModuleRefs({ root, file, refs, tracked, untracked, caseMap = null }) {
  const findings = [];
  const fromAbs = join(root, file);
  const underSrc = toPosix(file).startsWith('src/');
  for (const ref of refs) {
    if (underSrc && mentionsAnalysis(ref.spec)) {
      findings.push({
        severity: 'error', check: 'analysis', file, line: ref.line,
        message: `src imports from .analysis (gitignored, absent in a clean checkout): ${ref.kind} '${ref.spec}'`,
      });
    }
    if (ref.kind === 'url') continue;
    const abs = resolveModuleRef(root, fromAbs, ref.spec);
    if (abs === null) continue;
    const rel = toPosix(relative(root, abs));
    if (!isFile(abs)) {
      findings.push({
        severity: 'error', check: 'imports', file, line: ref.line,
        message: `${ref.kind} '${ref.spec}' does not resolve to a file (${rel})${tracked.has(rel) ? ' - tracked but missing from the worktree' : ''}`,
      });
    } else if (untracked.has(rel)) {
      // one warning per target (runHygiene folds these), not one per import
      findings.push({
        severity: 'warn', check: 'imports', file, line: ref.line, untrackedTarget: rel,
        message: `${ref.kind} '${ref.spec}' resolves to an untracked file (${rel}): commit it with this change`,
      });
    } else if (!tracked.has(rel)) {
      const real = caseMap ? caseMap.get(rel.toLowerCase()) : undefined;
      if (real !== undefined && real !== rel) {
        findings.push({
          severity: 'error', check: 'imports', file, line: ref.line,
          message: `${ref.kind} '${ref.spec}' differs only in letter case from ${real}: it resolves on Windows and fails on a case-sensitive host`,
        });
      } else {
        findings.push({
          severity: underSrc ? 'error' : 'warn', check: 'imports', file, line: ref.line,
          message: `${ref.kind} '${ref.spec}' resolves to a gitignored file (${rel}): absent in a clean checkout`,
        });
      }
    }
  }
  return findings;
}

// The other half of "every relative import resolves": a change that DELETES
// (or renames away) a file breaks the files that import it, and those
// importers are usually unchanged, so the changed-file scan never reads them.
// `candidates`: [{ path, source }] - JS files outside that scan. Only a file
// whose text names a deleted file's basename is parsed; a reference counts
// when it resolves to a deleted path (letter case ignored: Windows resolved it
// that way) and nothing is on disk there any more (error), or only an
// untracked copy is - absent in a clean checkout (`untracked`: warning, like
// any import of an untracked file).
// -> { scanned, unparsed, findings }
export function importersOfDeleted({ root, deleted, candidates, acornMod, untracked = new Set() }) {
  const gone = new Map(deleted.map((p) => [toPosix(p).toLowerCase(), toPosix(p)]));
  const names = [...new Set([...gone.keys()].map((p) => p.slice(p.lastIndexOf('/') + 1)))];
  const findings = [];
  let scanned = 0;
  let unparsed = 0;
  for (const { path, source } of candidates) {
    const lower = source.toLowerCase();
    if (!names.some((n) => lower.includes(n))) continue;
    scanned += 1;
    const scan = scanModuleRefs(source, acornMod);
    if (scan.error) {
      unparsed += 1;
      continue;
    }
    for (const ref of scan.refs) {
      if (ref.kind === 'url') continue;
      const abs = resolveModuleRef(root, join(root, path), ref.spec);
      if (abs === null) continue;
      const rel = toPosix(relative(root, abs));
      const target = gone.get(rel.toLowerCase());
      if (target === undefined) continue;
      if (isFile(abs)) {
        if (untracked.has(rel)) {
          findings.push({
            severity: 'warn', check: 'imports', file: path, line: ref.line, untrackedTarget: rel,
            message: `${ref.kind} '${ref.spec}' resolves only to an untracked copy of ${target}, which this change deletes from git: commit it or fix the importer`,
          });
        }
        continue;
      }
      findings.push({
        severity: 'error', check: 'imports', file: path, line: ref.line, deletedTarget: target,
        message: `${ref.kind} '${ref.spec}' points at ${target}, which this change deletes (the importer itself is unchanged)`,
      });
    }
  }
  return { scanned, unparsed, findings };
}

// ---------------------------------------------------------------------------
// eslint
// ---------------------------------------------------------------------------

function findEslintBin(root) {
  for (const base of [root, dirname(dirname(dirname(import.meta.dirname)))]) {
    const p = join(base, 'node_modules', 'eslint', 'bin', 'eslint.js');
    if (existsSync(p)) return p;
  }
  return null;
}

export function runEslint(root, files) {
  const bin = findEslintBin(root);
  if (!bin) return { ok: false, fatal: 'eslint is not installed (node_modules/eslint/bin/eslint.js not found)', problems: [], filesLinted: 0, errors: 0, warnings: 0 };
  const problems = [];
  let errors = 0;
  let warnings = 0;
  let linted = 0;
  const batches = [];
  let cur = [];
  let len = 0;
  for (const f of files) {
    if (cur.length >= 150 || len + f.length > 20000) {
      batches.push(cur);
      cur = [];
      len = 0;
    }
    cur.push(f);
    len += f.length + 1;
  }
  if (cur.length > 0) batches.push(cur);
  for (const batch of batches) {
    const r = spawnSync(process.execPath, [bin, '--format', 'json', '--no-warn-ignored', ...batch], {
      cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, windowsHide: true,
    });
    let json;
    try {
      json = JSON.parse(r.stdout);
    } catch {
      return {
        ok: false, filesLinted: linted, errors, warnings, problems,
        fatal: `eslint exited ${r.status} without JSON: ${String(r.stderr || r.stdout).trim().slice(0, 400)}`,
      };
    }
    for (const entry of json) {
      linted += 1;
      const rel = toPosix(relative(root, entry.filePath));
      for (const m of entry.messages) {
        problems.push({
          severity: m.severity === 2 ? 'error' : 'warn', check: 'eslint', file: rel, line: m.line || 0,
          message: `${m.fatal ? 'fatal' : m.ruleId || 'eslint'}: ${m.message}`,
        });
        if (m.severity === 2) errors += 1;
        else warnings += 1;
      }
    }
  }
  return { ok: errors === 0, filesLinted: linted, errors, warnings, problems };
}

// ---------------------------------------------------------------------------
// the stage
// ---------------------------------------------------------------------------

function globToRegExp(glob) {
  const esc = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*');
  return new RegExp(`^${esc}$`);
}

export function excludedBy(patterns, file) {
  return patterns.some((p) => globToRegExp(p).test(file));
}

// opts: { root, baseArg, resolved?, all, exclude[], allow, log }
//   resolved: an already resolved base (resolveBase result) to save the git calls
export async function runHygiene(opts) {
  const { root, baseArg = null, resolved = null, all = false, exclude = [], allow, log = () => {} } = opts;
  const started = Date.now();
  const base = resolved || resolveBase(root, baseArg);
  const listing = allTrackedFiles(root);
  let files = all ? listing.files : changedFiles(root, base.sha, [...listing.untracked]);
  files = files.filter((f) => !excludedBy(exclude, f.path));
  // --hygiene-all reads every file on disk, so every dead import is seen directly
  const deleted = all ? [] : deletedFiles(root, base.sha);
  const untrackedSet = listing.untracked;
  const trackedSet = listing.tracked;
  const findings = [];
  const checks = {
    read: { status: 'pass', files: 0, errors: 0 },
    eslint: { status: 'pass', files: 0, errors: 0, warnings: 0 },
    fffd: { status: 'pass', files: 0, hits: 0, allowed: 0 },
    utf8: { status: 'pass', files: 0, invalid: 0 },
    cr: { status: 'pass', files: 0, withCr: 0, exempt: 0, exemptFiles: [] },
    imports: { status: 'pass', files: 0, refs: 0, unresolved: 0, warnings: 0, deleted: deleted.length, importersScanned: 0 },
    analysis: { status: 'pass', files: 0, hits: 0 },
  };
  const usedFffd = new Set();
  const scannedFffdFiles = new Set();
  const textFiles = [];
  const textByPath = new Map();
  const jsFiles = [];
  for (const f of files) {
    const abs = join(root, f.path);
    let buf;
    try {
      buf = readFileSync(abs);
    } catch (error) {
      // --hygiene-all lists a tracked file the working tree deleted: nothing to read
      if (all && !f.untracked && error.code === 'ENOENT') continue;
      // git lists an untracked nested repository as "dir/": not this repo's files
      if (error.code === 'EISDIR') {
        findings.push({ severity: 'warn', check: 'read', file: f.path, line: 0, message: 'an untracked directory git does not descend into (a nested repository?): not checked' });
        continue;
      }
      // anything else was not checked, so the stage cannot be green
      checks.read.errors += 1;
      checks.read.status = 'fail';
      findings.push({ severity: 'error', check: 'read', file: f.path, line: 0, message: `cannot read, so it was not checked: ${error.message}` });
      continue;
    }
    checks.read.files += 1;
    if (!isProbablyText(f.path, buf)) continue;
    textFiles.push({ path: f.path, buf });
    textByPath.set(f.path, buf);
    if (JS_EXT.has(extname(f.path).toLowerCase())) jsFiles.push(f.path);
  }
  log(`hygiene: ${files.length} changed file(s)${deleted.length > 0 ? ` and ${deleted.length} deleted` : ''} vs ${base.ref} ${base.sha.slice(0, 8)} (${base.how}); ${textFiles.length} text, ${jsFiles.length} js`);

  // eslint (the gated layers only)
  const lintFiles = jsFiles.filter(isLintContract);
  checks.eslint.outsideContract = jsFiles.length - lintFiles.length;
  if (lintFiles.length > 0) {
    const lint = runEslint(root, lintFiles);
    checks.eslint.files = lint.filesLinted;
    checks.eslint.errors = lint.errors;
    checks.eslint.warnings = lint.warnings;
    if (lint.fatal) {
      checks.eslint.status = 'error';
      findings.push({ severity: 'error', check: 'eslint', file: '', line: 0, message: lint.fatal });
    } else if (lint.errors > 0) {
      checks.eslint.status = 'fail';
    }
    findings.push(...lint.problems);
  }

  // U+FFFD / UTF-8 / CR
  const textUnset = textUnsetPaths(root, textFiles.map((t) => t.path));
  const attributesChanged = !all && [...files.map((f) => f.path), ...deleted].some((p) => /(^|\/)\.gitattributes$/.test(toPosix(p)));
  for (const t of textFiles) {
    checks.fffd.files += 1;
    checks.utf8.files += 1;
    checks.cr.files += 1;
    scannedFffdFiles.add(t.path);
    for (const hit of scanFffd(t.buf)) {
      checks.fffd.hits += hit.count;
      const entry = fffdAllowedBy(allow, t.path, hit);
      if (entry) {
        checks.fffd.allowed += hit.count;
        usedFffd.add(entry);
      } else {
        checks.fffd.status = 'fail';
        findings.push({
          severity: 'error', check: 'fffd', file: t.path, line: hit.line,
          message: `U+FFFD x${hit.count} at col ${hit.col}: ${hit.text}`,
        });
      }
    }
    // one utf8 finding per file: the first invalid byte, else the first NUL
    // (NUL is valid UTF-8, but a text file holding one is UTF-16 or binary junk)
    const bad = firstInvalidUtf8(t.buf);
    const nul = bad === -1 ? t.buf.indexOf(0) : -1;
    if (bad !== -1 || nul !== -1) {
      const bom = utf16Bom(t.buf);
      const why = bom ? ` (${bom} byte order mark: the file was saved as UTF-16; re-save it as UTF-8, then re-run for U+FFFD)` : '';
      checks.utf8.invalid += 1;
      checks.utf8.status = 'fail';
      findings.push({
        severity: 'error', check: 'utf8', file: t.path, line: lineOfOffset(t.buf, bad !== -1 ? bad : nul),
        message: bad !== -1 ? `invalid UTF-8 byte at offset ${bad}${why}` : `NUL byte at offset ${nul}: a text file must be UTF-8 without NUL${why || ' (UTF-16 or binary content?)'}`,
      });
    }
    const cr = countCr(t.buf);
    if (cr.count > 0) {
      checks.cr.withCr += 1;
      const allowedBy = crAllowedBy(allow, t.path);
      if (textUnset.has(t.path) || allowedBy) {
        checks.cr.exempt += 1;
        checks.cr.exemptFiles.push({ file: t.path, crs: cr.count, by: allowedBy ? 'hygiene-allowlist.json cr[]' : 'git attribute -text' });
        // an exemption the change grants itself is shown, not taken silently
        if (!allowedBy && attributesChanged) {
          checks.cr.warnings = (checks.cr.warnings || 0) + 1;
          findings.push({
            severity: 'warn', check: 'cr', file: t.path, line: cr.lines[0] || 0,
            message: `${cr.count} CR byte(s) exempt only because git marks the file -text, and this change edits a .gitattributes: confirm the exemption is meant`,
          });
        }
      } else {
        checks.cr.status = 'fail';
        findings.push({
          severity: 'error', check: 'cr', file: t.path, line: cr.lines[0] || 0,
          message: `${cr.count} CR byte(s) (first at line ${cr.lines.join(', ')}): LF only`,
        });
      }
    }
  }

  // imports + .analysis
  const caseMap = new Map();
  for (const p of [...trackedSet, ...untrackedSet]) caseMap.set(p.toLowerCase(), p);
  const untrackedTargets = new Map();
  const needAcorn = jsFiles.length > 0 || deleted.length > 0;
  const acornMod = needAcorn ? await loadAcorn() : null;
  if (needAcorn && !acornMod) {
    checks.imports.status = 'error';
    findings.push({ severity: 'error', check: 'imports', file: '', line: 0, message: 'acorn is not installed: cannot scan imports (node_modules/acorn)' });
  } else {
    for (const path of jsFiles) {
      const scan = scanModuleRefs(textByPath.get(path).toString('utf8'), acornMod);
      checks.imports.files += 1;
      if (toPosix(path).startsWith('src/')) checks.analysis.files += 1;
      if (scan.error) {
        const gated = isLintContract(path);
        if (gated) checks.imports.status = 'fail';
        else checks.imports.warnings += 1;
        findings.push({
          severity: gated ? 'error' : 'warn', check: 'imports', file: path, line: 0,
          message: `cannot parse for the import scan${gated ? '' : ' (outside the lint contract: not a module?)'}: ${scan.error}`,
        });
        continue;
      }
      checks.imports.refs += scan.refs.length;
      for (const f of checkModuleRefs({ root, file: path, refs: scan.refs, tracked: trackedSet, untracked: untrackedSet, caseMap })) {
        if (f.untrackedTarget) {
          if (!untrackedTargets.has(f.untrackedTarget)) untrackedTargets.set(f.untrackedTarget, new Set());
          untrackedTargets.get(f.untrackedTarget).add(path);
          continue;
        }
        findings.push(f);
        if (f.check === 'analysis') {
          checks.analysis.hits += 1;
          checks.analysis.status = 'fail';
        } else if (f.severity === 'error') {
          checks.imports.unresolved += 1;
          checks.imports.status = 'fail';
        } else {
          checks.imports.warnings += 1;
        }
      }
    }
    if (deleted.length > 0) {
      // every JS file outside the scan above that names a deleted file (cheap text
      // filter here; importersOfDeleted parses and resolves the survivors)
      const inScan = new Set(jsFiles);
      const gone = new Set(deleted);
      const names = [...new Set(deleted.map((p) => p.slice(p.lastIndexOf('/') + 1).toLowerCase()))];
      const candidates = [];
      for (const p of [...trackedSet, ...untrackedSet]) {
        if (inScan.has(p) || gone.has(p) || !JS_EXT.has(extname(p).toLowerCase()) || excludedBy(exclude, p)) continue;
        let source;
        try {
          source = readFileSync(join(root, p), 'utf8');
        } catch {
          continue; // not on disk: itself deleted or never checked out
        }
        const lower = source.toLowerCase();
        if (names.some((n) => lower.includes(n))) candidates.push({ path: p, source });
      }
      const back = importersOfDeleted({ root, deleted, candidates, acornMod, untracked: untrackedSet });
      checks.imports.importersScanned = back.scanned;
      for (const f of back.findings) {
        if (f.untrackedTarget) {
          if (!untrackedTargets.has(f.untrackedTarget)) untrackedTargets.set(f.untrackedTarget, new Set());
          untrackedTargets.get(f.untrackedTarget).add(f.file);
          continue;
        }
        findings.push(f);
        checks.imports.unresolved += 1;
        checks.imports.status = 'fail';
      }
    }
    for (const [target, importers] of untrackedTargets) {
      checks.imports.warnings += 1;
      findings.push({
        severity: 'warn', check: 'imports', file: target, line: 0,
        message: `untracked file imported by ${[...importers].join(', ')}: commit it with this change`,
      });
    }
  }

  const staleAllowlist = [];
  for (const e of allow.fffd) {
    if (usedFffd.has(e)) continue;
    if (typeof e.file === 'string' && scannedFffdFiles.has(e.file)) {
      staleAllowlist.push({ file: e.file, contains: e.contains || null, why: 'file was scanned and no U+FFFD hit used this allowlist entry' });
    }
  }

  const failing = Object.values(checks).some((c) => c.status !== 'pass');
  return {
    id: 'hygiene',
    status: failing ? 'fail' : 'pass',
    durationMs: Date.now() - started,
    base: { ref: base.ref, sha: base.sha, how: base.how },
    scope: all ? 'all tracked + untracked files' : 'files changed vs base',
    changed: files.map((f) => f.path),
    changedCount: files.length,
    deleted,
    deletedCount: deleted.length,
    checks,
    findings,
    staleAllowlist,
    note: files.length > 0 ? ''
      : deleted.length > 0 ? `only deletions vs base (${deleted.length}): the files that import them were checked`
        : 'no changed files vs base (nothing to check)',
  };
}
