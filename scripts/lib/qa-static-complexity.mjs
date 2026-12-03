// Streaming per-file AST complexity analyzer & baseline ratchet (E16 Wave 0).
//
// Pure functions over a single Espree AST — caller drops `ast` immediately after
// calling `analyzeComplexityAst(ast)` so zero ASTs are retained across files.
// Computes per-function: ownLoc, maxDepth, cc, cog, switchCases, ifLadder,
// ternaryChain. Zero extra npm dependencies.

export const COMPLEXITY_THRESHOLDS = Object.freeze({
  ownLoc: 120,
  maxDepth: 4,
  cc: 25,
  cog: 35,
  switchCases: 15,
  ifLadder: 5,
  ternaryChain: 2,
});

export const METRIC_KEYS = Object.freeze([
  'ownLoc',
  'maxDepth',
  'cc',
  'cog',
  'switchCases',
  'ifLadder',
  'ternaryChain',
]);

const FN_TYPES = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);
const LOOP_TYPES = new Set(['ForStatement', 'ForInStatement', 'ForOfStatement', 'WhileStatement', 'DoWhileStatement']);
const SKIP_KEYS = new Set(['parent', 'loc', 'range', 'start', 'end', 'type', 'raw', 'tokens', 'comments']);

function propertyKeyName(key) {
  if (!key) return null;
  if (key.type === 'Identifier') return key.name;
  if (key.type === 'Literal' && (typeof key.value === 'string' || typeof key.value === 'number')) {
    return String(key.value);
  }
  return null;
}

function memberPathName(node) {
  if (!node) return null;
  if (node.type === 'Identifier') return node.name;
  if (node.type !== 'MemberExpression' || node.computed) return null;
  const prop = propertyKeyName(node.property);
  const obj = node.object?.type === 'Identifier' ? node.object.name : null;
  return obj && prop ? `${obj}.${prop}` : prop;
}

function inferCallArgName(parent) {
  const callee = memberPathName(parent.callee);
  if (!callee) return null;
  const firstArg = parent.arguments?.[0];
  if (firstArg?.type === 'Literal' && typeof firstArg.value === 'string') {
    return `${callee}('${firstArg.value}')`;
  }
  return `<cb>@${callee}`;
}

function inferParentBoundName(node, parent, className) {
  if (!parent) return null;
  if (parent.type === 'MethodDefinition') {
    const method = propertyKeyName(parent.key) ?? '<computed>';
    return className ? `${className}.${method}` : method;
  }
  if (parent.type === 'Property' && parent.value === node) {
    return propertyKeyName(parent.key) ?? '<computed>';
  }
  if (parent.type === 'VariableDeclarator' && parent.init === node && parent.id?.type === 'Identifier') {
    return parent.id.name;
  }
  if (parent.type === 'AssignmentExpression' && parent.right === node) {
    return memberPathName(parent.left);
  }
  if (parent.type === 'CallExpression' && parent.arguments?.includes(node)) {
    return inferCallArgName(parent);
  }
  return null;
}

function inferFunctionName(node, parent, className, parentFnName) {
  if (node.id?.name) return node.id.name;
  const bound = inferParentBoundName(node, parent, className);
  if (bound) return bound;
  return parentFnName ? `<anon>@${parentFnName}` : '<anonymous>';
}

function locSpan(node) {
  if (!node?.loc) return 1;
  return Math.max(1, node.loc.end.line - node.loc.start.line + 1);
}

function measureIfLadder(ifNode) {
  let len = 1;
  let cur = ifNode.alternate;
  while (cur && cur.type === 'IfStatement') {
    len += 1;
    cur = cur.alternate;
  }
  return len;
}

function createFunctionState(fnNode, name, results) {
  return {
    name,
    results,
    totalLoc: locSpan(fnNode),
    childFnLocSum: 0,
    maxDepth: 0,
    maxDepthLine: fnNode.loc?.start?.line ?? 0,
    cc: 1,
    cog: 0,
    switchCases: 0,
    ifLadder: 0,
    ternaryChain: 0,
  };
}

function noteDepth(st, depth, node) {
  if (depth > st.maxDepth) {
    st.maxDepth = depth;
    st.maxDepthLine = node?.loc?.start?.line ?? st.maxDepthLine;
  }
}

function visitChildren(st, node, ctx) {
  for (const key in node) {
    if (SKIP_KEYS.has(key)) continue;
    const child = node[key];
    if (Array.isArray(child)) {
      for (let i = 0; i < child.length; i += 1) {
        walkBodyNode(st, child[i], node, { ...ctx, isElseIf: false });
      }
    } else if (child && typeof child.type === 'string') {
      walkBodyNode(st, child, node, { ...ctx, isElseIf: false });
    }
  }
}

function walkIfNode(st, node, ctx) {
  st.cc += 1;
  st.cog += ctx.isElseIf ? 1 : (1 + ctx.depth);
  if (!ctx.isElseIf) {
    const chain = measureIfLadder(node);
    if (chain > st.ifLadder) st.ifLadder = chain;
  }
  const nextDepth = ctx.depth + 1;
  noteDepth(st, nextDepth, node);
  walkBodyNode(st, node.test, node, { ...ctx, isElseIf: false });
  walkBodyNode(st, node.consequent, node, { ...ctx, depth: nextDepth, isElseIf: false });
  if (!node.alternate) return;
  if (node.alternate.type === 'IfStatement') {
    // else if stays at the same control-flow depth as its parent if.
    walkBodyNode(st, node.alternate, node, { ...ctx, isElseIf: true });
    return;
  }
  st.cog += 1;
  noteDepth(st, nextDepth, node.alternate);
  walkBodyNode(st, node.alternate, node, { ...ctx, depth: nextDepth, isElseIf: false });
}

function walkTryNode(st, node, ctx) {
  const nextDepth = ctx.depth + 1;
  const inner = { ...ctx, depth: nextDepth, isElseIf: false };
  noteDepth(st, nextDepth, node);
  walkBodyNode(st, node.block, node, inner);
  if (node.handler) {
    st.cc += 1;
    st.cog += 1 + ctx.depth;
    noteDepth(st, nextDepth, node.handler);
    walkBodyNode(st, node.handler.param, node.handler, inner);
    walkBodyNode(st, node.handler.body, node.handler, inner);
  }
  if (node.finalizer) {
    noteDepth(st, nextDepth, node.finalizer);
    walkBodyNode(st, node.finalizer, node, inner);
  }
}

function walkControlNode(st, node, ctx) {
  if (node.type === 'IfStatement') {
    walkIfNode(st, node, ctx);
    return true;
  }
  if (LOOP_TYPES.has(node.type)) {
    st.cc += 1;
    st.cog += 1 + ctx.depth;
    const nextDepth = ctx.depth + 1;
    noteDepth(st, nextDepth, node);
    visitChildren(st, node, { ...ctx, depth: nextDepth });
    return true;
  }
  if (node.type === 'SwitchStatement') {
    st.cog += 1 + ctx.depth;
    const count = node.cases?.length ?? 0;
    if (count > st.switchCases) st.switchCases = count;
    const nextDepth = ctx.depth + 1;
    noteDepth(st, nextDepth, node);
    visitChildren(st, node, { ...ctx, depth: nextDepth });
    return true;
  }
  if (node.type === 'TryStatement') {
    walkTryNode(st, node, ctx);
    return true;
  }
  return false;
}

function walkBodyNode(st, node, parent, ctx) {
  if (!node || typeof node.type !== 'string') return;
  if (FN_TYPES.has(node.type)) {
    st.childFnLocSum += locSpan(node);
    const childName = inferFunctionName(node, parent, ctx.curClass, st.name);
    measureFunctionMetrics(node, childName, st.results, ctx.curClass);
    return;
  }
  const nextClass = (node.type === 'ClassDeclaration' || node.type === 'ClassExpression')
    ? (node.id?.name ?? ctx.curClass)
    : ctx.curClass;
  const nextCtx = nextClass === ctx.curClass ? ctx : { ...ctx, curClass: nextClass };
  if (walkControlNode(st, node, nextCtx)) return;
  if (node.type === 'SwitchCase') {
    if (node.test !== null) st.cc += 1;
    visitChildren(st, node, nextCtx);
    return;
  }
  if (node.type === 'ConditionalExpression') {
    st.cc += 1;
    st.cog += 1 + nextCtx.depth;
    const nextTernary = nextCtx.ternaryDepth + 1;
    if (nextTernary > st.ternaryChain) st.ternaryChain = nextTernary;
    walkBodyNode(st, node.test, node, { ...nextCtx, isElseIf: false });
    walkBodyNode(st, node.consequent, node, { ...nextCtx, depth: nextCtx.depth + 1, ternaryDepth: nextTernary, isElseIf: false });
    walkBodyNode(st, node.alternate, node, { ...nextCtx, depth: nextCtx.depth + 1, ternaryDepth: nextTernary, isElseIf: false });
    return;
  }
  if (node.type === 'LogicalExpression') {
    st.cc += 1;
    if (!(parent?.type === 'LogicalExpression' && parent.operator === node.operator)) st.cog += 1;
    visitChildren(st, node, nextCtx);
    return;
  }
  if ((node.type === 'BreakStatement' || node.type === 'ContinueStatement') && node.label) {
    st.cog += 1;
    return;
  }
  visitChildren(st, node, nextCtx);
}

function measureFunctionMetrics(fnNode, name, results, className) {
  const st = createFunctionState(fnNode, name, results);
  const rootCtx = { depth: 0, ternaryDepth: 0, curClass: className, isElseIf: false };
  for (const param of fnNode.params || []) {
    walkBodyNode(st, param, fnNode, rootCtx);
  }
  walkBodyNode(st, fnNode.body, fnNode, rootCtx);

  results.push({
    name,
    line: fnNode.loc?.start?.line ?? 0,
    endLine: fnNode.loc?.end?.line ?? 0,
    totalLoc: st.totalLoc,
    ownLoc: Math.max(1, st.totalLoc - st.childFnLocSum),
    maxDepth: st.maxDepth,
    maxDepthLine: st.maxDepthLine,
    cc: st.cc,
    cog: st.cog,
    switchCases: st.switchCases,
    ifLadder: st.ifLadder,
    ternaryChain: st.ternaryChain,
  });
}

// Walks a parsed Espree Program AST once and returns per-function scalar metrics.
// Assigns stable per-file keys (`name` or `name#N` when duplicate names exist).
export function analyzeComplexityAst(ast) {
  const functions = [];
  const walkTop = (node, parent, className) => {
    if (!node || typeof node.type !== 'string') return;
    if (FN_TYPES.has(node.type)) {
      const fnName = inferFunctionName(node, parent, className, null);
      measureFunctionMetrics(node, fnName, functions, className);
      return;
    }
    const nextClass = (node.type === 'ClassDeclaration' || node.type === 'ClassExpression')
      ? (node.id?.name ?? className)
      : className;
    for (const key in node) {
      if (SKIP_KEYS.has(key)) continue;
      const child = node[key];
      if (Array.isArray(child)) {
        for (let i = 0; i < child.length; i += 1) walkTop(child[i], node, nextClass);
      } else if (child && typeof child.type === 'string') {
        walkTop(child, node, nextClass);
      }
    }
  };
  walkTop(ast, null, null);
  functions.sort((a, b) => a.line - b.line || a.endLine - b.endLine);

  const seen = new Map();
  for (const fn of functions) {
    const count = (seen.get(fn.name) || 0) + 1;
    seen.set(fn.name, count);
    fn.key = count === 1 ? fn.name : `${fn.name}#${count}`;
  }
  return functions;
}

export function exceededMetrics(fn, thresholds = COMPLEXITY_THRESHOLDS) {
  const over = [];
  for (const k of METRIC_KEYS) {
    if (fn[k] > thresholds[k]) over.push({ metric: k, value: fn[k], limit: thresholds[k] });
  }
  return over;
}

export function compactFunctionMetrics(fn) {
  return {
    ownLoc: fn.ownLoc,
    maxDepth: fn.maxDepth,
    cc: fn.cc,
    cog: fn.cog,
    switchCases: fn.switchCases,
    ifLadder: fn.ifLadder,
    ternaryChain: fn.ternaryChain,
  };
}

// Builds a deterministic baseline JSON document from Map<relPath, fn[]>.
// Stores only functions exceeding at least one threshold, keeping baseline compact.
export function buildComplexityBaseline(byFile, thresholds = COMPLEXITY_THRESHOLDS) {
  const files = {};
  let totalFiles = 0;
  let totalFunctions = 0;
  let exceededFunctions = 0;
  for (const rel of [...byFile.keys()].sort()) {
    totalFiles += 1;
    const fns = byFile.get(rel);
    totalFunctions += fns.length;
    const entries = {};
    for (const fn of fns) {
      if (exceededMetrics(fn, thresholds).length === 0) continue;
      entries[fn.key] = compactFunctionMetrics(fn);
      exceededFunctions += 1;
    }
    if (Object.keys(entries).length > 0) files[rel] = entries;
  }
  return {
    schema: 'qa-static-complexity-baseline/1',
    thresholds: { ...thresholds },
    summary: {
      filesScanned: totalFiles,
      functionsScanned: totalFunctions,
      filesWithLegacyExemptions: Object.keys(files).length,
      functionsWithLegacyExemptions: exceededFunctions,
    },
    files,
  };
}

function checkBaselinedFunction(rel, fn, over, baseFn, thresholds) {
  const regressed = [];
  for (const o of over) {
    const allowed = Math.max(thresholds[o.metric], baseFn[o.metric] ?? thresholds[o.metric]);
    if (o.value > allowed) {
      regressed.push({ metric: o.metric, value: o.value, baseline: allowed, limit: o.limit });
    }
  }
  if (regressed.length === 0) return null;
  return {
    file: rel,
    fn: fn.key,
    line: fn.line,
    regressed,
    message: `line ${fn.line} ${fn.key}: regressed beyond baseline (${regressed.map((r) => `${r.metric}=${r.value}>${r.baseline}`).join(', ')})`,
  };
}

// Evaluates measured per-file function metrics against the baseline ratchet.
// Fails only on:
//   - a new file/function exceeding COMPLEXITY_THRESHOLDS (not in baseline), OR
//   - a baselined function regressing strictly above its recorded metric ceiling.
export function evaluateComplexityRatchet(byFile, baselineDoc, thresholds = COMPLEXITY_THRESHOLDS) {
  const baseFiles = baselineDoc?.files ?? {};
  const regressions = [];
  const newViolations = [];
  let functionsAnalyzed = 0;
  let exceededCount = 0;

  for (const rel of [...byFile.keys()].sort()) {
    const fns = byFile.get(rel);
    functionsAnalyzed += fns.length;
    const baseEntries = baseFiles[rel] || null;
    for (const fn of fns) {
      const over = exceededMetrics(fn, thresholds);
      if (over.length === 0) continue;
      exceededCount += 1;
      const baseFn = baseEntries ? baseEntries[fn.key] : null;
      if (!baseFn) {
        newViolations.push({
          file: rel,
          fn: fn.key,
          line: fn.line,
          exceeded: over,
          message: `line ${fn.line} ${fn.key}: exceeds ceiling (${over.map((o) => `${o.metric}=${o.value}>${o.limit}`).join(', ')}) with no baseline exemption`,
        });
        continue;
      }
      const reg = checkBaselinedFunction(rel, fn, over, baseFn, thresholds);
      if (reg) regressions.push(reg);
    }
  }

  return {
    filesAnalyzed: byFile.size,
    functionsAnalyzed,
    exceededCount,
    regressions,
    newViolations,
    totalFindings: regressions.length + newViolations.length,
  };
}

// Nonmutating negative canary: a 7-level nested snippet MUST trip maxDepth > 4.
export function runComplexityCanary(espree) {
  const snippet = [
    'export function complexityCanary(a) {',
    '  if (a) { if (a) { if (a) { if (a) { if (a) { if (a) { if (a) { return 1; } } } } } } }',
    '  return 0;',
    '}',
    '',
  ].join('\n');
  const ast = espree.parse(snippet, { ecmaVersion: 'latest', sourceType: 'module', loc: true });
  const fns = analyzeComplexityAst(ast);
  const hit = fns.length === 1 && fns[0].maxDepth === 7 && exceededMetrics(fns[0]).some((m) => m.metric === 'maxDepth');
  return { ok: hit, measuredDepth: fns[0]?.maxDepth ?? null };
}
