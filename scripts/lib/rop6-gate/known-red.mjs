// Known-red allowlist: failures the gate reports but does not count against
// the exit code. Every entry is data in known-red.json and must say WHY.
//
// An entry is one of:
//   kind "unit": matches ONE failing test (or a file-level load failure) of a
//     unit suite. Fields (all that are present must match):
//       file         exact repo-relative path of the suite (posix) - REQUIRED
//       test         the failing test's FULL path (describe chain + leaf
//                    name, joined with ' > ', exactly as the report prints
//                    it) - REQUIRED. For a test cancelled by a failing
//                    parent, the parent's path: the report shows it as
//                    `cause`. For a file-level load failure, the file-level
//                    test's whole name as the TAP stream prints it.
//       line         a line number the failure points at inside the suite
//                    (any stack frame in the suite file, or the test's own
//                    location line) - optional, narrows `test` only; a line
//                    alone would also match any other test failing through
//                    that line (e.g. a shared helper), so it never stands
//                    without `test`
//       filePattern  regex tested on the suite path   } optional: a pattern
//       testPattern  regex tested on the full path    } can only narrow what
//       errorPattern regex tested on the failure      } the literals named
//                    evidence (error / code / stack, and for a file-level load
//                    failure the child's stderr comments)
//       whenMissing  repo-root-relative paths that must ALL be absent for the
//                    entry to apply (e.g. a gitignored input)
//   kind "case": matches ONE failing browser case: lane and caseId (both
//     literal, REQUIRED), errorPattern (REQUIRED, tested on the failure text),
//     caseIdPattern (optional, narrows only).
//
// An entry must name ONE known failure, so an entry that could hide a new one
// is refused at load time (the CLI exits 2), and an entry that matches a
// second, distinct failure at run time does not cover it (the second is red
// and names the entry and both failures):
//   1. Literal anchors. A unit entry names its suite by its literal path and
//      the failure by its literal full test path; a case entry names its
//      literal lane and caseId plus the failure text. A pattern never stands
//      in for an anchor: at 3d717dbb { file, testPattern: '.' } loaded and
//      turned a deliberate failure known-red (V-GT MF1). A line never stands
//      without the test: at 08e31841 { file, line: 4 } on a shared-helper
//      line hid another test's new failure, and { file, test: 'same name' }
//      hid a duplicate leaf in another describe block (V2-GT).
//   2. No catch-all patterns. Every pattern is tried on the empty string and
//      on a fixed set of unrelated probe strings (UNRELATED_PROBES plus the
//      field's own FIELD_PROBES); one that matches any of them ('.', '[\s\S]',
//      '[^]', '\w', 'e', '.+', '(?=.)', '^tests/', '^rop6-', 'ERR_ASSERTION',
//      ...) could match a new, unrelated failure and is refused, naming the
//      probe it matched.
//   3. One consumption per entry. Each entry consumes at most the one failure
//      it names per evaluation; a second distinct match is a NEW failure
//      (red). Leaves cancelled under one failed hook share their cause, so
//      they consume once together.
//   No name may be empty. A failure is known-red only when a whole-entry
//   match holds; everything else is red.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { failureEvidence, failureLines, testPath } from './tap.mjs';

const PATTERN_FIELDS = ['filePattern', 'testPattern', 'errorPattern', 'caseIdPattern'];

// Strings that no entry's pattern may match: an entry names one known failure,
// and these stand for a new, unrelated one. The character run catches every
// one-character pattern or class (printable ASCII, tab, newline); the last
// probe catches classes of letters outside ASCII (Latin-1, Hangul, CJK, an
// astral character).
export const UNRELATED_PROBES = Object.freeze([
  'x',
  'zz-unrelated-probe-7f3a',
  'Error: some new failure',
  ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~\t\n',
  '\u00e9 \ud68c\uc0c9\ub3c4\uc2dc \u4e00 \u{1f600}',
]);

// What every value of a field shares, so a pattern on it matches them all.
export const FIELD_PROBES = Object.freeze({
  // every suite path starts tests/ and ends .test.js
  filePattern: ['tests/zz-unrelated-probe-7f3a.test.js', 'tests/rop6-zz-unrelated-probe-7f3a.test.js'],
  testPattern: ['rop6-zz unrelated probe 7f3a: a new test fails'],
  // every case id starts with its pack and lane
  caseIdPattern: [
    'rop6-zz-unrelated-probe-7f3a', 'rop6-mobile-zz-unrelated-probe-7f3a', 'rop6-pp-zz-unrelated-probe-7f3a',
    'rop6-mg-zz-unrelated-probe-7f3a', 'rop5-zz-unrelated-probe-7f3a', 'rop1-zz-unrelated-probe-7f3a',
  ],
  // the generic keys failureEvidence() writes for ANY failure: an assertion, a
  // file that failed to load, a failed hook, a cancelled test, a TypeError
  errorPattern: [
    'error: Expected values to be strictly equal:\n\n1 !== 2\n\ncode: ERR_ASSERTION\nname: AssertionError\nfailureType: testCodeFailure\n'
      + 'stack: TestContext.<anonymous> (file:///D:/zz/tests/rop6-zz-unrelated-probe-7f3a.test.js:1:1)\nTest.runInAsyncScope (node:async_hooks:226:14)',
    'error: test failed\ncode: ERR_TEST_FAILURE\nfailureType: testCodeFailure',
    'error: zz\nfailureType: hookFailed',
    'error: test did not finish before its parent and was cancelled\ncode: ERR_TEST_FAILURE\nfailureType: cancelledByParent',
    "error: Cannot read properties of undefined (reading 'zz')\nname: TypeError",
  ],
});

// -> the first string this pattern matches ('' first), or null when it
// matches none: a pattern that matches any probe is a catch-all.
export function catchAllProbe(field, re) {
  for (const probe of ['', ...UNRELATED_PROBES, ...(FIELD_PROBES[field] || [])]) {
    if (re.test(probe)) return probe;
  }
  return null;
}

export function validateEntries(doc) {
  const problems = [];
  if (!doc || !Array.isArray(doc.entries)) return ['known-red: "entries" must be an array'];
  const ids = new Set();
  doc.entries.forEach((e, i) => {
    const where = `entries[${i}]${e && e.id ? ` (${e.id})` : ''}`;
    if (!e || typeof e !== 'object') {
      problems.push(`${where}: not an object`);
      return;
    }
    if (typeof e.id !== 'string' || e.id === '') problems.push(`${where}: id required`);
    else if (ids.has(e.id)) problems.push(`${where}: duplicate id`);
    else ids.add(e.id);
    if (typeof e.why !== 'string' || e.why.trim() === '') problems.push(`${where}: "why" required`);
    const has = (k) => e[k] !== undefined;
    for (const k of ['file', 'test', 'lane', 'caseId']) {
      if (has(k) && (typeof e[k] !== 'string' || e[k] === '')) problems.push(`${where}: ${k} must be a non-empty string`);
    }
    for (const k of PATTERN_FIELDS) {
      if (!has(k)) continue;
      if (typeof e[k] !== 'string') {
        problems.push(`${where}: ${k} must be a string`);
        continue;
      }
      let re;
      try {
        re = new RegExp(e[k]);
      } catch {
        problems.push(`${where}: ${k} is not a valid regex`);
        continue;
      }
      const probe = catchAllProbe(k, re);
      // '.*', '^', '' and friends match every name and every failure text
      if (probe === '') problems.push(`${where}: ${k} ${JSON.stringify(e[k])} matches the empty string, so it matches everything`);
      // '.', '[\s\S]', '\w', 'e', '^tests/', 'ERR_ASSERTION' ... match a new, unrelated failure too
      else if (probe !== null) problems.push(`${where}: ${k} ${JSON.stringify(e[k])} matches the unrelated probe ${JSON.stringify(probe)}, so it could hide a new failure`);
    }
    if (e.kind === 'unit') {
      if (!has('file')) problems.push(`${where}: unit entry needs the literal file (the suite's repo-relative path): a filePattern can only narrow it`);
      if (!has('test')) {
        problems.push(`${where}: unit entry needs the failure by its literal full test name (test): a line alone (line) would also match any other test failing through that line (e.g. a shared helper), and a pattern alone (testPattern, errorPattern) or a file-wide entry would hide a new failure of that file`);
      }
      if (has('line') && !(Number.isInteger(e.line) && e.line > 0)) problems.push(`${where}: line must be a positive integer`);
    } else if (e.kind === 'case') {
      if (!has('lane')) problems.push(`${where}: case entry needs lane`);
      if (!has('caseId')) problems.push(`${where}: case entry needs the literal caseId: a caseIdPattern can only narrow it`);
      if (!has('errorPattern')) problems.push(`${where}: case entry needs errorPattern (the failure text): without it any new failure of that case would pass`);
    } else {
      problems.push(`${where}: kind must be "unit" or "case"`);
    }
    if (e.whenMissing !== undefined && !(Array.isArray(e.whenMissing) && e.whenMissing.every((p) => typeof p === 'string'))) {
      problems.push(`${where}: whenMissing must be string[]`);
    }
  });
  return problems;
}

export function loadKnownRed(path) {
  let doc;
  try {
    doc = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(`known-red: cannot read ${path}: ${error.message}`);
  }
  const problems = validateEntries(doc);
  if (problems.length > 0) throw new Error(`known-red: ${problems.join('; ')}`);
  return doc.entries;
}

// `whenMissing` preconditions are checked against the worktree root.
function preconditionHolds(entry, root) {
  if (!entry.whenMissing || entry.whenMissing.length === 0) return true;
  return entry.whenMissing.every((p) => !existsSync(join(root, p)));
}

// failure = { file, test (tap test object) , fileLevelText? } -> entry | null
// `test` matches the failure's FULL path (describe chain + leaf name); the
// caller must have run buildTree (evaluateUnitFile does, through leafFailures).
export function matchUnitFailure(entries, { file, test, fileLevelText = '' }, root = '.') {
  const name = testPath(test);
  const lines = failureLines(test, file);
  const evidence = `${failureEvidence(test)}\n${fileLevelText}`;
  for (const e of entries) {
    if (e.kind !== 'unit') continue;
    if (e.file !== undefined && e.file !== file) continue;
    if (e.filePattern !== undefined && !new RegExp(e.filePattern).test(file)) continue;
    if (e.test !== undefined && name !== e.test) continue;
    if (e.testPattern !== undefined && !new RegExp(e.testPattern).test(name)) continue;
    if (e.line !== undefined && !lines.includes(e.line)) continue;
    if (e.errorPattern !== undefined && !new RegExp(e.errorPattern).test(evidence)) continue;
    if (!preconditionHolds(e, root)) continue;
    return e;
  }
  return null;
}

// failure = { lane, caseId, text }
export function matchCaseFailure(entries, { lane, caseId, text = '' }, root = '.') {
  for (const e of entries) {
    if (e.kind !== 'case') continue;
    if (e.lane !== lane) continue;
    if (e.caseId !== undefined && e.caseId !== caseId) continue;
    if (e.caseIdPattern !== undefined && !new RegExp(e.caseIdPattern).test(caseId)) continue;
    if (e.errorPattern !== undefined && !new RegExp(e.errorPattern).test(text)) continue;
    if (!preconditionHolds(e, root)) continue;
    return e;
  }
  return null;
}

// Entries whose target RAN and did not fail are stale ("remove me"): the
// matcher records every entry it consumed and every scope it saw.
export function staleEntries(entries, { matchedIds, ranUnitFiles, ranCases }) {
  const stale = [];
  for (const e of entries) {
    if (matchedIds.has(e.id)) continue;
    if (e.kind === 'unit' && typeof e.file === 'string' && ranUnitFiles.has(e.file)) {
      stale.push({ id: e.id, why: `${e.file} ran and no failure matched this entry (fixed? remove it)` });
    } else if (e.kind === 'case' && typeof e.caseId === 'string' && ranCases.has(`${e.lane}:${e.caseId}`)) {
      stale.push({ id: e.id, why: `${e.lane}:${e.caseId} ran and no failure matched this entry (fixed? remove it)` });
    }
  }
  return stale;
}
