// Pure black-box self-test for the non-visual differential parity suite.
// Imports only public exports of tools/parity-suite/* and
// tools/diff-harness/comparator.mjs; never reads product source text and
// never launches a browser or Unicorn. Run:
//   node --experimental-vm-modules --test tests/unit/audit/parity-suite-self.test.js
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { compareStep } from '../../../tools/diff-harness/comparator.mjs';
import {
  classifyCaughtError,
  createCatchProbeCollector,
  transformCatchClauses,
} from '../../../tools/parity-suite/catch-probe-transform.mjs';
import { resolveStaticRequestPath } from '../../../tools/parity-suite/lib/browser-harness.mjs';
import {
  frameRgbaDiff,
  isFrameNearUniform,
  runContinuityCanary,
} from '../../../tools/parity-suite/lib/continuity-core.mjs';
import {
  REPORT_SCHEMA_VERSION,
  createFinding,
  createMethodReport,
  renderSummaryMarkdown,
  summarizeFindings,
} from '../../../tools/parity-suite/lib/report-schema.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..', '..');

describe('report-schema', () => {
  test('schema version is exactly parity-audit-v1', () => {
    assert.equal(REPORT_SCHEMA_VERSION, 'parity-audit-v1');
  });

  test('createFinding applies defaults and freezes the finding', () => {
    const finding = createFinding({
      pack: 1,
      method: 'static-diff',
      kind: 'opcode-missing',
      title: 'Missing opcode',
    });
    assert.equal(finding.severity, 'defect');
    assert.equal(finding.detail, '');
    assert.equal(finding.location, null);
    assert.equal(finding.reproducer, null);
    assert.equal(finding.extra, null);
    assert.ok(Object.isFrozen(finding));
  });

  test('createFinding preserves explicit fields', () => {
    const finding = createFinding({
      pack: 2,
      method: 'invariants',
      kind: 'save-corrupt',
      severity: 'warning',
      title: 'Save mismatch',
      detail: 'slot differs',
      location: 'src/example.js:12',
      reproducer: 'seed 7',
      extra: { slot: 3 },
    });
    assert.equal(finding.pack, 2);
    assert.equal(finding.method, 'invariants');
    assert.equal(finding.kind, 'save-corrupt');
    assert.equal(finding.severity, 'warning');
    assert.equal(finding.title, 'Save mismatch');
    assert.equal(finding.detail, 'slot differs');
    assert.equal(finding.location, 'src/example.js:12');
    assert.equal(finding.reproducer, 'seed 7');
    assert.deepEqual(finding.extra, { slot: 3 });
  });

  test('createFinding rejects an unknown severity', () => {
    assert.throws(
      () => createFinding({
        pack: 1, method: 'static-diff', kind: 'k', severity: 'fatal', title: 't',
      }),
      { name: 'TypeError', message: /Invalid severity "fatal"/ },
    );
  });

  test('summarizeFindings counts severities and kinds, ignoring non-objects', () => {
    const findings = [
      createFinding({ pack: 1, method: 'static-diff', kind: 'opcode-missing', severity: 'defect', title: 'a' }),
      createFinding({ pack: 1, method: 'static-diff', kind: 'opcode-missing', severity: 'defect', title: 'b' }),
      createFinding({ pack: 1, method: 'static-diff', kind: 'asset-missing', severity: 'warning', title: 'c' }),
      createFinding({ pack: 1, method: 'static-diff', kind: 'asset-missing', severity: 'triage', title: 'd' }),
      createFinding({ pack: 1, method: 'static-diff', kind: 'note', severity: 'info', title: 'e' }),
      null,
      'ignored',
      42,
    ];
    assert.deepEqual(summarizeFindings(findings), {
      total: 5,
      defect: 2,
      warning: 1,
      triage: 1,
      info: 1,
      byKind: { 'opcode-missing': 2, 'asset-missing': 2, note: 1 },
    });
    assert.deepEqual(summarizeFindings(null), {
      total: 0, defect: 0, warning: 0, triage: 0, info: 0, byKind: {},
    });
  });

  test('createMethodReport stamps schema and resolves status', () => {
    const warning = createFinding({
      pack: 1, method: 'static-diff', kind: 'asset-missing', severity: 'warning', title: 'warn',
    });
    const okReport = createMethodReport({
      pack: 1,
      method: 'static-diff',
      ok: true,
      startedAt: '2027-01-01T00:00:00.000Z',
      findings: [warning],
    });
    assert.equal(okReport.schema, 'parity-audit-v1');
    assert.equal(okReport.ok, true);
    assert.equal(okReport.status, 'ok');
    assert.deepEqual(okReport.counts, summarizeFindings([warning]));

    const defect = createFinding({
      pack: 1, method: 'static-diff', kind: 'opcode-missing', severity: 'defect', title: 'bad',
    });
    const findingsReport = createMethodReport({
      pack: 1, method: 'static-diff', ok: false, findings: [defect],
    });
    assert.equal(findingsReport.status, 'findings');
    assert.equal(findingsReport.counts.defect, 1);

    const errorReport = createMethodReport({
      pack: 1, method: 'static-diff', ok: false, findings: [],
    });
    assert.equal(errorReport.status, 'error');
    assert.equal(errorReport.counts.total, 0);

    const blockedReport = createMethodReport({
      pack: 3, method: 'continuity', ok: false, status: 'blocked', findings: [],
    });
    assert.equal(blockedReport.status, 'blocked');

    assert.throws(
      () => createMethodReport({ pack: 1, method: 'static-diff', ok: true, status: 'done' }),
      { name: 'TypeError', message: /Invalid status "done"/ },
    );
  });

  test('renderSummaryMarkdown emits table headers and ranked defects', () => {
    const defectPack2 = createFinding({
      pack: 2, method: 'invariants', kind: 'save-corrupt', severity: 'defect', title: 'Pack2 defect',
    });
    const defectPack1Static = createFinding({
      pack: 1, method: 'static-diff', kind: 'opcode-missing', severity: 'defect', title: 'Pack1 static defect',
    });
    const defectPack1Probe = createFinding({
      pack: 1, method: 'catch-probe', kind: 'swallowed-error', severity: 'defect', title: 'Pack1 probe defect',
    });
    const reports = [
      createMethodReport({ pack: 2, method: 'invariants', ok: false, findings: [defectPack2] }),
      createMethodReport({ pack: 1, method: 'static-diff', ok: false, findings: [defectPack1Static] }),
      createMethodReport({ pack: 1, method: 'catch-probe', ok: false, findings: [defectPack1Probe] }),
    ];
    const markdown = renderSummaryMarkdown(reports);
    assert.ok(markdown.startsWith('# 패리티 감사 요약 (parity-audit-v1)'));
    assert.ok(markdown.includes('총 2개 팩의 보고서에서 확정 결함(defect) 3건을 집계했다.'));
    assert.ok(markdown.includes('| 팩 | static-diff | invariants | catch-probe | continuity | lockstep |'));
    assert.ok(markdown.includes('| pack 1 | 1/0/0 · findings | — | 1/0/0 · findings | — | — |'));
    assert.ok(markdown.includes('| pack 2 | — | 1/0/0 · findings | — | — | — |'));
    assert.ok(markdown.includes('## 확정 결함 목록 (defect)'));
    const ranked = markdown.split('\n').filter((line) => /^\d+\. pack /.test(line));
    assert.equal(ranked.length, 3);
    assert.ok(ranked[0].startsWith('1. pack 1 · catch-probe'));
    assert.ok(ranked[1].startsWith('2. pack 1 · static-diff'));
    assert.ok(ranked[2].startsWith('3. pack 2 · invariants'));
    assert.ok(markdown.includes('Pack1 probe defect'));
    assert.ok(markdown.includes('Pack1 static defect'));
    assert.ok(markdown.includes('Pack2 defect'));
  });

  test('renderSummaryMarkdown reports zero defects when none exist', () => {
    const warning = createFinding({
      pack: 1, method: 'static-diff', kind: 'asset-missing', severity: 'warning', title: 'warn only',
    });
    const report = createMethodReport({
      pack: 1, method: 'static-diff', ok: true, findings: [warning],
    });
    const markdown = renderSummaryMarkdown([report]);
    assert.ok(markdown.includes('확정 결함(defect) 0건'));
    assert.ok(markdown.includes('- 확정 결함이 없다.'));
    assert.ok(renderSummaryMarkdown([]).includes('- 확정 결함이 없다.'));
  });
});

describe('catch-probe-transform', () => {
  test('transformCatchClauses instruments a parameterless catch', () => {
    const source = 'try { connect(); } catch {}';
    const { code, transformed, parseError } = transformCatchClauses(source, 'src/example.js');
    assert.equal(transformed, 1);
    assert.equal(parseError, null);
    assert.ok(code.includes('catch (__ropCatchErr)'));
    assert.ok(code.includes(
      'globalThis.__ropCatchProbe?.(__ropCatchErr, "src/example.js", 1, false, true);',
    ));
    assert.equal(code.split('\n').length, source.split('\n').length);
  });

  test('transformCatchClauses instruments an identifier catch in place', () => {
    const source = 'try { connect(); } catch (e) { report(e); }';
    const { code, transformed, parseError } = transformCatchClauses(source, 'src/example.js');
    assert.equal(transformed, 1);
    assert.equal(parseError, null);
    assert.ok(code.includes('catch (e)'));
    assert.ok(code.includes(
      'globalThis.__ropCatchProbe?.(e, "src/example.js", 1, false, false);',
    ));
    assert.ok(code.includes('report(e);'));
    assert.equal(code.split('\n').length, source.split('\n').length);
  });

  test('transformCatchClauses instruments a destructuring catch', () => {
    const source = 'try { connect(); } catch ({ message }) { report(message); }';
    const { code, transformed, parseError } = transformCatchClauses(source, 'src/example.js');
    assert.equal(transformed, 1);
    assert.equal(parseError, null);
    assert.ok(code.includes('catch (__ropCatchErr)'));
    assert.ok(code.includes('const { message } = __ropCatchErr;'));
    assert.ok(code.indexOf('__ropCatchProbe') < code.indexOf('const { message }'));
    assert.equal(code.split('\n').length, source.split('\n').length);
  });

  test('transformCatchClauses preserves the expected tag and marks isExpected', () => {
    const source = 'try { connect(); } catch (e) { /* expected: permission denied */ }';
    const { code, transformed, parseError } = transformCatchClauses(source, 'src/example.js');
    assert.equal(transformed, 1);
    assert.equal(parseError, null);
    assert.ok(code.includes('/* expected: permission denied */'));
    assert.ok(code.includes(
      'globalThis.__ropCatchProbe?.(e, "src/example.js", 1, true, true);',
    ));
  });

  test('transformCatchClauses preserves exact line count across mixed catches', () => {
    const source = [
      'try { a(); } catch {}',
      'try { b(); } catch (e) {',
      '  report(e);',
      '}',
      'try { c(); } catch ({ message }) {',
      '  report(message);',
      '}',
    ].join('\n');
    const result = transformCatchClauses(source, 'src/example.js');
    assert.equal(result.transformed, 3);
    assert.equal(result.parseError, null);
    assert.equal(result.code.split('\n').length, source.split('\n').length);
    assert.ok(result.code.includes('"src/example.js", 5, false, false'));
  });

  test('transformCatchClauses leaves unparseable source untouched', () => {
    const source = 'try {';
    const result = transformCatchClauses(source, 'src/example.js');
    assert.equal(result.transformed, 0);
    assert.equal(result.code, source);
    assert.equal(typeof result.parseError, 'string');
    assert.ok(result.parseError.length > 0);
  });

  test('classifyCaughtError separates defects, expected, warning and info', () => {
    for (const name of ['TypeError', 'ReferenceError', 'RangeError']) {
      assert.equal(classifyCaughtError(name, 'boom'), 'defect');
    }
    for (const name of ['AbortError', 'SecurityError']) {
      assert.equal(classifyCaughtError(name, 'boom'), 'expected');
    }
    assert.equal(
      classifyCaughtError('Error', 'boom', { isEmpty: true, isExpected: false }),
      'warning',
    );
    assert.equal(
      classifyCaughtError('Error', 'boom', { isEmpty: true, isExpected: true }),
      'expected',
    );
    assert.equal(
      classifyCaughtError('Error', 'boom', { isEmpty: false, isExpected: false }),
      'info',
    );
  });

  test('createCatchProbeCollector deduplicates by file:line:name:message', () => {
    const collector = createCatchProbeCollector();
    const first = collector.record(new TypeError('bad input'), 'src/a.js', 10, false, true);
    assert.equal(first.count, 1);
    const second = collector.record(new TypeError('bad input'), 'src/a.js', 10, false, true);
    assert.equal(second.count, 2);
    collector.record(new TypeError('bad input'), 'src/a.js', 11, false, true);
    collector.record(new TypeError('other'), 'src/a.js', 10, false, true);
    assert.equal(collector.getSize(), 3);
    const report = collector.report();
    assert.equal(report.totalCalls, 4);
    assert.equal(report.uniqueCount, 3);
    assert.deepEqual(report.counts, { defect: 3, warning: 0, expected: 0, info: 0 });
    const line10 = report.events.find((event) => event.line === 10 && event.message === 'bad input');
    assert.equal(line10.count, 2);
    assert.equal(line10.classification, 'defect');
    assert.equal(line10.file, 'src/a.js');
    assert.equal(line10.name, 'TypeError');
  });

  test('createCatchProbeCollector classifies mixed events and resets', () => {
    const collector = createCatchProbeCollector();
    const abort = new Error('aborted');
    abort.name = 'AbortError';
    collector.record(abort, 'src/b.js', 3, false, false);
    collector.record(new Error('swallowed'), 'src/b.js', 4, false, true);
    const report = collector.report();
    assert.deepEqual(report.counts, { defect: 0, warning: 1, expected: 1, info: 0 });
    assert.equal(report.events[0].classification, 'warning');
    collector.reset();
    assert.equal(collector.getSize(), 0);
    const cleared = collector.report();
    assert.equal(cleared.totalCalls, 0);
    assert.equal(cleared.uniqueCount, 0);
    assert.deepEqual(cleared.counts, { defect: 0, warning: 0, expected: 0, info: 0 });
    assert.deepEqual(cleared.events, []);
  });
});

describe('continuity-core', () => {
  test('runContinuityCanary fires all five classes plus catch correlation', () => {
    const canary = runContinuityCanary();
    assert.equal(canary.ok, true);
    for (const key of [
      'abaFlickers',
      'camOscillations',
      'blankFrames',
      'artDrops',
      'canvasResizes',
      'catchCorrelatedTicks',
    ]) {
      assert.equal(canary.checks[key], true);
    }
    assert.equal(canary.result.summary.framesAnalyzed, 12);
    for (const key of ['abaFlickers', 'camOscillations', 'blankFrames', 'artDrops', 'canvasResizes']) {
      assert.ok(canary.result.summary.counts[key] > 0);
    }
    assert.ok(canary.result.summary.counts.catchCorrelatedTicks > 0);
  });

  test('frameRgbaDiff reports clean frames and ignores alpha', () => {
    const a = new Uint8Array([10, 20, 30, 255, 40, 50, 60, 255, 70, 80, 90, 255, 100, 110, 120, 255]);
    const same = new Uint8Array(a);
    assert.deepEqual(frameRgbaDiff(a, same, 2, 2), {
      changedPx: 0, totalPx: 4, pct: 0, bbox: null,
    });
    const alphaOnly = new Uint8Array(a);
    alphaOnly[3] = 0;
    alphaOnly[7] = 12;
    assert.equal(frameRgbaDiff(a, alphaOnly, 2, 2).changedPx, 0);
    const onePixel = new Uint8Array(a);
    onePixel[4] = 200;
    const diff = frameRgbaDiff(a, onePixel, 2, 2);
    assert.equal(diff.changedPx, 1);
    assert.equal(diff.pct, 25);
    assert.deepEqual(diff.bbox, { x: 1, y: 0, w: 1, h: 1 });
  });

  test('frameRgbaDiff handles mismatched and missing buffers safely', () => {
    const a = new Uint8Array([10, 20, 30, 255, 40, 50, 60, 255, 70, 80, 90, 255, 100, 110, 120, 255]);
    const expected = { changedPx: 0, totalPx: 4, pct: 0, bbox: null };
    assert.deepEqual(frameRgbaDiff(a, new Uint8Array(4), 2, 2), expected);
    assert.deepEqual(frameRgbaDiff(a, new Uint8Array(32), 2, 2), expected);
    assert.deepEqual(frameRgbaDiff(null, a, 2, 2), expected);
    assert.deepEqual(frameRgbaDiff(a, undefined, 2, 2), expected);
  });

  test('isFrameNearUniform accepts solid frames and rejects varied or invalid ones', () => {
    const solid = new Uint8Array([10, 20, 30, 255, 10, 20, 30, 255, 10, 20, 30, 0, 10, 20, 30, 128]);
    assert.deepEqual(isFrameNearUniform(solid, 2, 2), {
      uniform: true, maxSpread: 0, meanRgb: [10, 20, 30],
    });
    const varied = new Uint8Array([0, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 255, 255, 255, 255, 255]);
    const checked = isFrameNearUniform(varied, 2, 2);
    assert.equal(checked.uniform, false);
    assert.equal(checked.maxSpread, 255);
    assert.deepEqual(checked.meanRgb, [128, 128, 128]);
    const invalid = { uniform: false, maxSpread: 0, meanRgb: [0, 0, 0] };
    assert.deepEqual(isFrameNearUniform(new Uint8Array(4), 2, 2), invalid);
    assert.deepEqual(isFrameNearUniform(null, 2, 2), invalid);
    assert.deepEqual(isFrameNearUniform(undefined, 2, 2), invalid);
    assert.equal(isFrameNearUniform(solid, 0, 0).uniform, false);
  });
});

describe('browser-harness resolveStaticRequestPath', () => {
  test('accepts the public entry, assets and src scripts', () => {
    assert.equal(resolveStaticRequestPath(ROOT, '/'), join(ROOT, 'public', 'index.html'));
    assert.equal(
      resolveStaticRequestPath(ROOT, '/assets/manifest.json'),
      join(ROOT, 'public', 'assets', 'manifest.json'),
    );
    assert.equal(
      resolveStaticRequestPath(ROOT, '/assets6/foo.png'),
      join(ROOT, 'public', 'assets6', 'foo.png'),
    );
    assert.equal(resolveStaticRequestPath(ROOT, '/src/entry.js'), join(ROOT, 'src', 'entry.js'));
  });

  test('rejects traversal and unpublished paths', () => {
    for (const url of [
      '/../etc/passwd',
      '/assets/../src/entry.js',
      '/.env',
      '/assets/%2e%2e/src/entry.js',
    ]) {
      assert.equal(resolveStaticRequestPath(ROOT, url), null);
    }
  });

  test('rejects bad inputs without resolving outside the root', () => {
    assert.equal(resolveStaticRequestPath(ROOT, ''), null);
    assert.equal(resolveStaticRequestPath(ROOT, null), null);
    assert.throws(() => resolveStaticRequestPath('', '/'), TypeError);
    assert.throws(() => resolveStaticRequestPath('   ', '/'), TypeError);
  });
});

describe('canary CLIs', () => {
  test('static-structural-diff --canary exits 0', { timeout: 120000 }, () => {
    const result = spawnSync(
      process.execPath,
      [join(ROOT, 'tools', 'parity-suite', 'static-structural-diff.mjs'), '--canary'],
      { cwd: ROOT, encoding: 'utf8' },
    );
    assert.equal(result.error, undefined);
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.match(result.stdout, /\[canary\] OK/);
  });

  test('domain-invariants --canary exits 0', { timeout: 120000 }, () => {
    const result = spawnSync(
      process.execPath,
      [join(ROOT, 'tools', 'parity-suite', 'domain-invariants.mjs'), '--canary'],
      { cwd: ROOT, encoding: 'utf8' },
    );
    assert.equal(result.error, undefined);
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const payload = JSON.parse(result.stdout.trim());
    assert.equal(payload.ok, true);
    assert.equal(payload.checks.length, 6);
    assert.ok(payload.checks.every((check) => check.ok));
  });
});

describe('comparator compareStep', () => {
  const BASE_STATE = {
    mapId: 2,
    x: 10,
    y: 20,
    owners: [1, 2],
    mainFrame: 111,
    frameVtable: 222,
    gameDataSha256: 'native-hash',
  };
  const makeObs = (state) => ({
    step: 1,
    state,
    ledgers: { audio: [], storage: [] },
    visual: { width: 2, height: 2, draws: [] },
    rng: { total_calls: 0, calls: [], state_digest: '' },
  });

  test('full scope (default) detects a 1-bit mapId mismatch', () => {
    const native = makeObs({ ...BASE_STATE });
    const js = makeObs({ ...BASE_STATE, mapId: 3 });
    const result = compareStep(native, js);
    assert.equal(result.ok, false);
    const mapDiff = result.unexplainedDiffs.find((diff) => diff.path === 'state.mapId');
    assert.ok(mapDiff);
    assert.equal(mapDiff.kind, 'int-mismatch');
    assert.equal(mapDiff.nativeValue, 2);
    assert.equal(mapDiff.jsValue, 3);
    assert.equal(mapDiff.xorMask, 1);
    assert.equal(mapDiff.differingBits, 1);
    assert.equal(compareStep(native, makeObs({ ...BASE_STATE })).ok, true);
  });

  test('semantic scope ignores raw pointer fields but still fails on mapId', () => {
    const native = makeObs({ ...BASE_STATE });
    const rawOnlyJs = makeObs({
      ...BASE_STATE,
      owners: [9, 9, 9],
      mainFrame: 999,
      frameVtable: 888,
      gameDataSha256: 'js-hash',
    });
    const semanticRaw = compareStep(native, rawOnlyJs, { channelScope: 'semantic' });
    assert.equal(semanticRaw.ok, true);
    assert.deepEqual(semanticRaw.diffs, []);
    assert.equal(compareStep(native, rawOnlyJs).ok, false);

    const withMapJs = makeObs({ ...rawOnlyJs.state, mapId: 3 });
    const semanticMap = compareStep(native, withMapJs, { channelScope: 'semantic' });
    assert.equal(semanticMap.ok, false);
    assert.deepEqual(
      semanticMap.diffs.map((diff) => diff.path),
      ['state.mapId'],
    );
    assert.equal(semanticMap.diffs[0].differingBits, 1);
    assert.equal(
      compareStep(native, makeObs({ ...BASE_STATE }), { channelScope: 'semantic' }).ok,
      true,
    );
  });
});
