// Method ④ silent-catch probe: Acorn AST instrumentation at test runtime.
// Zero edits to src/: catch clauses gain a same-line probe call that reports
// the caught error to globalThis.__ropCatchProbe (when installed).
import * as acorn from 'acorn';

const DEFECT_NAMES = new Set(['TypeError', 'ReferenceError', 'RangeError', 'URIError']);
const EXPECTED_NAMES = new Set([
  'SecurityError', 'AbortError', 'NotAllowedError',
  'QuotaExceededError', 'NetworkError', 'NotFoundError',
]);
const EXPECTED_MESSAGE_RE = /\b(ENOENT|ERR_MODULE_NOT_FOUND|ERR_INVALID_URL)\b/;
const SEVERITY_ORDER = { defect: 0, warning: 1, info: 2, expected: 3 };

function collectCatchClauses(ast) {
  const found = [];
  const stack = [ast];
  while (stack.length > 0) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i -= 1) stack.push(node[i]);
      continue;
    }
    if (node.type === 'CatchClause') found.push(node);
    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'start' || key === 'end') continue;
      const value = node[key];
      if (value && typeof value === 'object') stack.push(value);
    }
  }
  return found;
}

function isExpectedCatch(node, comments) {
  return comments.some((comment) => (
    comment.start >= node.body.start
    && comment.end <= node.body.end
    && /expected:/i.test(String(comment.value ?? ''))
  ));
}

function probeStatement(expr, relPath, line, isExpected, isEmpty) {
  return `globalThis.__ropCatchProbe?.(${expr}, ${JSON.stringify(relPath)}, ${line}, ${isExpected}, ${isEmpty});`;
}

function editsForCatch(node, source, relPath, comments) {
  const line = node.loc.start.line;
  const isEmpty = node.body.body.length === 0;
  const isExpected = isExpectedCatch(node, comments);
  const afterBrace = node.body.start + 1;
  if (node.param === null) {
    const text = `catch (__ropCatchErr) { ${probeStatement('__ropCatchErr', relPath, line, isExpected, isEmpty)} `;
    return [{ start: node.start, end: afterBrace, text }];
  }
  if (node.param.type === 'Identifier') {
    const text = ` ${probeStatement(node.param.name, relPath, line, isExpected, isEmpty)} `;
    return [{ start: afterBrace, end: afterBrace, text }];
  }
  const originalParam = source.slice(node.param.start, node.param.end);
  return [
    { start: node.param.start, end: node.param.end, text: '__ropCatchErr' },
    {
      start: afterBrace,
      end: afterBrace,
      text: ` ${probeStatement('__ropCatchErr', relPath, line, isExpected, isEmpty)} const ${originalParam} = __ropCatchErr; `,
    },
  ];
}

function applyEdits(source, edits) {
  const ordered = [...edits].sort((a, b) => (b.start - a.start) || (b.end - a.end));
  let code = source;
  for (const edit of ordered) {
    code = code.slice(0, edit.start) + edit.text + code.slice(edit.end);
  }
  return code;
}

export function transformCatchClauses(source, relPath = '<inline>') {
  const comments = [];
  let ast;
  try {
    ast = acorn.parse(source, {
      ecmaVersion: 'latest',
      sourceType: 'module',
      locations: true,
      onComment: comments,
    });
  } catch (err) {
    return { code: source, transformed: 0, parseError: String(err?.message ?? err) };
  }
  const catches = collectCatchClauses(ast);
  const edits = catches.flatMap((node) => editsForCatch(node, source, relPath, comments));
  return { code: applyEdits(source, edits), transformed: catches.length, parseError: null };
}

export function classifyCaughtError(errName, message = '', { isExpected = false, isEmpty = false } = {}) {
  const text = String(message ?? '');
  if (DEFECT_NAMES.has(errName)) return 'defect';
  if (errName === 'SyntaxError') {
    if (/\bJSON\b|unexpected end of json|unexpected token.*json|unterminated string in json/i.test(text)) {
      return isExpected ? 'expected' : 'info';
    }
    return 'defect';
  }
  if (EXPECTED_NAMES.has(errName) || EXPECTED_MESSAGE_RE.test(text) || isExpected) return 'expected';
  if (isEmpty && !isExpected) return 'warning';
  return 'info';
}

function extractErrorInfo(err) {
  const isObjectLike = err !== null && (typeof err === 'object' || typeof err === 'function');
  const name = isObjectLike && typeof err.name === 'string' && err.name ? err.name : 'Error';
  let message = '';
  if (isObjectLike && typeof err.message === 'string') message = err.message;
  else if (isObjectLike && err.message != null) message = String(err.message);
  else if (typeof err === 'string' || typeof err === 'number' || typeof err === 'boolean' || typeof err === 'bigint') {
    message = String(err);
  }
  const stack = isObjectLike && typeof err.stack === 'string' ? err.stack : '';
  return { name, message, stack };
}

export function createCatchProbeCollector() {
  const byKey = new Map();
  let totalCalls = 0;

  function record(err, file, line, isExpected, isEmpty) {
    const { name, message, stack } = extractErrorInfo(err);
    const eventFile = String(file ?? '<unknown>');
    const eventLine = Number.isFinite(Number(line)) ? Number(line) : 0;
    const expected = Boolean(isExpected);
    const empty = Boolean(isEmpty);
    totalCalls += 1;
    const key = `${eventFile}:${eventLine}:${name}:${message.slice(0, 160)}`;
    let entry = byKey.get(key);
    if (!entry) {
      entry = {
        file: eventFile,
        line: eventLine,
        name,
        message,
        count: 0,
        classification: classifyCaughtError(name, message, { isExpected: expected, isEmpty: empty }),
        isExpected: expected,
        isEmpty: empty,
        firstStack: stack.split('\n').slice(0, 6).join('\n'),
      };
      byKey.set(key, entry);
    }
    entry.count += 1;
    return { ...entry };
  }

  function compareEvents(a, b) {
    const bySeverity = (SEVERITY_ORDER[a.classification] ?? 99) - (SEVERITY_ORDER[b.classification] ?? 99);
    if (bySeverity !== 0) return bySeverity;
    if (b.count !== a.count) return b.count - a.count;
    if (a.file !== b.file) return a.file < b.file ? -1 : 1;
    if (a.line !== b.line) return a.line - b.line;
    if (a.name !== b.name) return a.name < b.name ? -1 : 1;
    return a.message < b.message ? -1 : (a.message > b.message ? 1 : 0);
  }

  function report() {
    const events = [...byKey.values()].map((entry) => ({ ...entry })).sort(compareEvents);
    const counts = { defect: 0, warning: 0, expected: 0, info: 0 };
    for (const event of events) counts[event.classification] = (counts[event.classification] ?? 0) + 1;
    return { totalCalls, uniqueCount: byKey.size, counts, events };
  }

  function reset() {
    byKey.clear();
    totalCalls = 0;
  }

  function getSize() {
    return byKey.size;
  }

  return { record, report, reset, getSize };
}
