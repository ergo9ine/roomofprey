// TAP reader for `node --test --test-reporter=tap` output (pure, no I/O).
//
// Node's TAP stream is TAP-13 with one YAML block per test. The shapes this
// reader relies on were observed on Node 26 (see tests/rop6-gate.test.js for
// the fixtures it is pinned to):
//   - a flat file prints `# Subtest: name`, `ok|not ok N - name`, then a
//     2-space-indented YAML block (`---` ... `...`);
//   - subtests and describe() blocks are nested with 4 spaces per level and
//     are printed BEFORE their parent's line;
//   - the last top-level lines are the summary: `# tests N`, `# suites N`,
//     `# pass N`, `# fail N`, `# cancelled N`, `# skipped N`, `# todo N`,
//     `# duration_ms N` (tests = pass + fail + cancelled + skipped + todo;
//     describe blocks are counted under suites, not tests);
//   - a file that throws at import prints the uncaught error as `# ` comment
//     lines (the child's stderr) before its own `not ok 1 - <file>`;
//   - names escape `\` as `\\` and `#` as `\#`; `# SKIP` / `# TODO` at the end
//     of the line are directives.

const SUMMARY_KEYS = ['tests', 'suites', 'pass', 'fail', 'cancelled', 'skipped', 'todo', 'duration_ms'];

function unescapeName(name) {
  return name.replace(/\\([\\#])/g, '$1');
}

// YAML scalar as Node writes it: 'single' (backslashes are NOT unescaped),
// "double" (JSON-style escapes), ~ (null), numbers, booleans, bare words.
function parseScalar(raw) {
  const text = raw.trim();
  if (text === '~' || text === 'null') return null;
  if (text === 'true') return true;
  if (text === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(text)) return Number(text);
  if (text.length >= 2 && text.startsWith("'") && text.endsWith("'")) {
    return text.slice(1, -1).replace(/''/g, "'");
  }
  if (text.length >= 2 && text.startsWith('"') && text.endsWith('"')) {
    try {
      return JSON.parse(text);
    } catch {
      return text.slice(1, -1).replace(/\\(["\\])/g, '$1').replace(/\\n/g, '\n');
    }
  }
  return text;
}

// Reads the lines between `---` and `...` into { key: value }. Block scalars
// (`key: |-`) are dedented; nested mappings are kept as dedented raw text
// (the gate only needs location / failureType / error / code / stack).
export function parseYamlBlock(blockLines, baseIndent) {
  const out = {};
  let i = 0;
  while (i < blockLines.length) {
    const line = blockLines[i];
    const indent = line.length - line.trimStart().length;
    const m = indent === baseIndent ? /^([A-Za-z_][\w.-]*):(?: (.*))?$/.exec(line.slice(indent)) : null;
    if (!m) {
      i += 1;
      continue;
    }
    const key = m[1];
    const inline = m[2] === undefined ? '' : m[2];
    let j = i + 1;
    const child = [];
    while (j < blockLines.length) {
      const next = blockLines[j];
      const nextIndent = next.length - next.trimStart().length;
      if (next.trim() === '' || nextIndent > baseIndent) {
        child.push(next);
        j += 1;
      } else {
        break;
      }
    }
    while (child.length > 0 && child[child.length - 1].trim() === '') child.pop();
    const dedent = baseIndent + 2;
    const dedented = child.map((l) => (l.trim() === '' ? '' : l.slice(Math.min(dedent, l.length - l.trimStart().length))));
    if (inline.startsWith('|') || inline.startsWith('>')) {
      out[key] = dedented.join('\n');
    } else if (inline === '') {
      out[key] = dedented.join('\n');
    } else {
      out[key] = parseScalar(inline);
    }
    i = j;
  }
  return out;
}

// parseTap(text) -> { version, tests[], plan, summary, comments[], bailout }
// Each test: { number, ok, name, depth, directive, reason, yaml, line }.
export function parseTap(text) {
  const lines = String(text).split(/\r?\n/);
  const tests = [];
  const comments = [];
  const summary = {};
  let version = null;
  let plan = null;
  let bailout = null;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line === '') continue;
    const indent = line.length - line.trimStart().length;
    const body = line.slice(indent);
    let m = /^TAP version (\d+)/.exec(body);
    if (m) {
      version = Number(m[1]);
      continue;
    }
    if (/^Bail out!/i.test(body)) {
      bailout = body;
      continue;
    }
    if (indent === 0) {
      m = /^# (tests|suites|pass|fail|cancelled|skipped|todo|duration_ms) (-?\d+(?:\.\d+)?)\s*$/.exec(line);
      if (m) {
        summary[m[1]] = Number(m[2]);
        continue;
      }
    }
    if (body.startsWith('# Subtest:')) continue;
    if (body.startsWith('#')) {
      comments.push(body.replace(/^#\s?/, ''));
      continue;
    }
    m = /^(not )?ok (\d+)(?: - (.*))?$/.exec(body);
    if (m) {
      const ok = !m[1];
      let rest = m[3] === undefined ? '' : m[3];
      let directive = null;
      let reason = '';
      const d = /(?:^|\s)#\s*(SKIP|TODO)\b(.*)$/i.exec(rest);
      if (d && !/\\$/.test(rest.slice(0, d.index))) {
        directive = d[1].toUpperCase();
        reason = d[2].trim();
        rest = rest.slice(0, d.index).trimEnd();
      }
      const test = {
        number: Number(m[2]),
        ok,
        name: unescapeName(rest),
        depth: Math.floor(indent / 4),
        directive,
        reason,
        yaml: {},
        line: i + 1,
      };
      let j = i + 1;
      if (j < lines.length && lines[j].trim() === '---') {
        const baseIndent = lines[j].length - lines[j].trimStart().length;
        const block = [];
        j += 1;
        while (j < lines.length && lines[j].trim() !== '...') {
          block.push(lines[j]);
          j += 1;
        }
        test.yaml = parseYamlBlock(block, baseIndent);
        i = j;
      }
      tests.push(test);
      continue;
    }
    m = /^(\d+)\.\.(\d+)\s*$/.exec(body);
    if (m && indent === 0) plan = { start: Number(m[1]), end: Number(m[2]) };
  }
  const hasSummary = SUMMARY_KEYS.some((k) => k in summary) && 'tests' in summary;
  return { version, tests, plan, summary: hasSummary ? summary : null, comments, bailout };
}

// Attaches `children` to every test (children are printed before their parent
// at a deeper depth) and returns the top-level tests.
export function buildTree(tests) {
  const stack = [];
  for (const t of tests) {
    t.children = [];
    t.parent = null;
    while (stack.length > 0 && stack[stack.length - 1].depth > t.depth) {
      const child = stack.pop();
      child.parent = t;
      t.children.unshift(child);
    }
    stack.push(t);
  }
  return stack;
}

// A test cancelled because its parent failed (a suite whose before() hook threw cancels every test in it)
// carries no cause of its own: the cause is the nearest ancestor that failed for a reason of its own.
// buildTree must have run.
export function rootCause(test) {
  let t = test;
  while (t.yaml.failureType === 'cancelledByParent' && t.parent) t = t.parent;
  return t;
}

// Full test path: the describe chain plus the leaf name ('outer A > same
// name'; a top-level test's path is its own name). This is what a known-red
// unit entry names: the leaf alone is ambiguous when two describes share it.
// buildTree must have run (leafFailures runs it); without parent links this
// is the leaf name.
export function testPath(test) {
  const parts = [test.name || ''];
  let p = test.parent;
  while (p) {
    parts.unshift(p.name);
    p = p.parent;
  }
  return parts.join(' > ');
}

// Failing tests that are the real cause: not ok, not a SKIP/TODO, and no
// failing descendant (a parent marked "N subtests failed" is derived).
export function leafFailures(parsed) {
  buildTree(parsed.tests);
  const out = [];
  const visit = (t) => {
    const failingKids = t.children.filter((c) => !c.ok && !c.directive);
    for (const c of t.children) visit(c);
    if (!t.ok && !t.directive && failingKids.length === 0) out.push(t);
  };
  for (const t of parsed.tests.filter((x) => x.depth === 0)) visit(t);
  return out;
}

// Counts: the runner's own summary when present, else what the `ok` lines say.
export function tapCounts(parsed) {
  if (parsed.summary) {
    const s = parsed.summary;
    return {
      tests: s.tests ?? 0,
      suites: s.suites ?? 0,
      pass: s.pass ?? 0,
      fail: s.fail ?? 0,
      cancelled: s.cancelled ?? 0,
      skipped: s.skipped ?? 0,
      todo: s.todo ?? 0,
      durationMs: s.duration_ms ?? null,
      source: 'summary',
    };
  }
  const real = parsed.tests.filter((t) => t.yaml.type !== 'suite');
  return {
    tests: real.length,
    suites: parsed.tests.length - real.length,
    pass: real.filter((t) => t.ok && !t.directive).length,
    fail: real.filter((t) => !t.ok && !t.directive).length,
    cancelled: 0,
    skipped: real.filter((t) => t.directive === 'SKIP').length,
    todo: real.filter((t) => t.directive === 'TODO').length,
    durationMs: null,
    source: 'counted',
  };
}

// Line numbers a failure points at inside `suiteFile` (repo-relative, posix):
// every stack frame in that file, then the test's own `location` line. The
// first one is the assertion site (what people quote as "file:177").
export function failureLines(test, suiteFile) {
  const want = suiteFile.replace(/\\+/g, '/').toLowerCase();
  const lines = [];
  const scan = (text) => {
    const re = /([^\s()'"]+?\.(?:mjs|cjs|js|ts)):(\d+):(\d+)/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      const file = m[1].replace(/^file:\/+/i, '').replace(/\\+/g, '/').toLowerCase();
      if (file.endsWith(want)) lines.push(Number(m[2]));
    }
  };
  if (typeof test.yaml.stack === 'string') scan(test.yaml.stack);
  if (typeof test.yaml.location === 'string') scan(test.yaml.location);
  return [...new Set(lines)];
}

// Everything a known-red pattern may look at for one failing test.
export function failureEvidence(test) {
  const y = test.yaml;
  const parts = [];
  for (const k of ['error', 'code', 'name', 'failureType', 'stack']) {
    if (y[k] !== undefined && y[k] !== null) parts.push(`${k}: ${y[k]}`);
  }
  return parts.join('\n');
}
