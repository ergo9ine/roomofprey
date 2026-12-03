// Worker thread for streaming per-file Espree AST linkage + complexity extraction.
// Drops each file's AST reference immediately after extracting scalar records so
// peak heap stays minimal while parallelizing full-repo parses across cores.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { relative, sep } from 'node:path';
import { parentPort, workerData } from 'node:worker_threads';
import { analyzeComplexityAst } from './qa-static-complexity.mjs';

const PARSE_OPTS = Object.freeze({ ecmaVersion: 'latest', sourceType: 'module', loc: true });
const COMPLEXITY_ROOTS = ['src/', 'server/', 'scripts/'];
const DYNAMIC_IMPORT_RE = /\bimport\s*\(/;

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

function collectDeclExports(declaration, names) {
  if (!declaration) return;
  if (declaration.id?.name) names.push(declaration.id.name);
  for (const decl of declaration.declarations || []) {
    for (const id of collectIds(decl.id)) names.push(id);
  }
}

function exportNamesOf(ast) {
  const names = [];
  const starTargets = [];
  const reExportChecks = [];
  for (const node of ast.body) {
    if (node.type === 'ExportNamedDeclaration') {
      collectDeclExports(node.declaration, names);
      for (const spec of node.specifiers || []) names.push(spec.exported.name);
      if (node.source) {
        reExportChecks.push({ names: (node.specifiers || []).map((s) => s.local.name), source: node.source.value });
      }
    } else if (node.type === 'ExportDefaultDeclaration') {
      names.push('default');
    } else if (node.type === 'ExportAllDeclaration') {
      if (node.exported) names.push(node.exported.name);
      else if (node.source) starTargets.push(node.source.value);
    }
  }
  return { names, starTargets, reExportChecks };
}

function scanDynamicImports(ast, dynImports) {
  const stack = [ast];
  while (stack.length > 0) {
    const node = stack.pop();
    if (!node || typeof node.type !== 'string') continue;
    if (node.type === 'ImportExpression' && node.source?.type === 'Literal' && typeof node.source.value === 'string') {
      dynImports.push({ spec: node.source.value, line: node.loc?.start?.line ?? 0 });
    }
    for (const key in node) {
      if (key === 'parent' || key === 'loc' || key === 'range' || key === 'start' || key === 'end' || key === 'type' || key === 'raw') continue;
      const child = node[key];
      if (Array.isArray(child)) {
        for (let i = 0; i < child.length; i += 1) stack.push(child[i]);
      } else if (child && typeof child.type === 'string') {
        stack.push(child);
      }
    }
  }
}

function extractImports(ast, code) {
  const imports = [];
  const dynImports = [];
  for (const node of ast.body) {
    if (node.type !== 'ImportDeclaration') continue;
    const entry = { spec: node.source.value, line: node.loc?.start?.line ?? 0, named: [], def: null, ns: null };
    for (const s of node.specifiers) {
      if (s.type === 'ImportSpecifier') entry.named.push({ imported: s.imported.name, local: s.local.name });
      else if (s.type === 'ImportDefaultSpecifier') entry.def = s.local.name;
      else if (s.type === 'ImportNamespaceSpecifier') entry.ns = s.local.name;
    }
    imports.push(entry);
  }
  if (DYNAMIC_IMPORT_RE.test(code)) scanDynamicImports(ast, dynImports);
  return { imports, dynImports };
}

const espree = createRequire(import.meta.resolve('eslint'))('espree');
const { root, files } = workerData;
const records = [];
const parseErrors = [];

for (const file of files) {
  const rel = relative(root, file).split(sep).join('/');
  let code;
  try {
    code = readFileSync(file, 'utf8');
  } catch (error) {
    parseErrors.push({ rel, message: `parser failed: ${error.message}` });
    continue;
  }
  let ast;
  try {
    ast = espree.parse(code, PARSE_OPTS);
  } catch (error) {
    if (!(error instanceof SyntaxError)) {
      parseErrors.push({ rel, message: `parser failed: ${error.message}` });
    }
    continue;
  }
  const { imports, dynImports } = extractImports(ast, code);
  const exports = exportNamesOf(ast);
  const complexity = COMPLEXITY_ROOTS.some((p) => rel.startsWith(p)) ? analyzeComplexityAst(ast) : null;
  ast = null; // drop AST reference immediately
  records.push({ file, rel, imports, dynImports, exports, complexity });
}

parentPort.postMessage({ records, parseErrors });
