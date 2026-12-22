/** Pack 5 remaining report: synthetic review dir only; no browser or game assets. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { generateReport, serializeInlineJson } from '../../../tools/diff-harness/rop5_remaining_report.mjs';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');
const SENTINEL = 'synthetic </script> sentinel';
const DATA_OPEN = '<script id="rop5-report-data" type="application/json">';
/** @returns {any} minimal valid layout row */
const layoutRow = () => ({ kind: 3, x: 0, y: 0, w: 10, h: 10, regIndex: 0 });
/** @param {any} [overrides] @returns {any} exact full-screen translucent rect op, with overrides */
const dimOp = (overrides = {}) => ({
  kind: 'rect', formId: 30, alpha: 204,
  box: [0, 0, 960, 640], clip: [0, 0, 960, 640],
  blend: 'source-over', color: '#000000', ...overrides,
});
/** @returns {any} minimal valid docs for the single form-30 scope */
function validDocs() {
  const sourceForms = Array.from({ length: 76 }, (_, i) => ({
    formId: i + 1, controls: i === 29 ? [layoutRow()] : [],
  }));
  const summaryForm = {
    formId: 30, base: 'SyntheticBase', verdict: 'data-only', driver: null,
    controls: 1, registered: 1, hitSamples: 1,
  };
  return {
    summary: {
      format: 'rop5-remaining-review-v1', ok: true, failures: [SENTINEL], forms: [summaryForm],
    },
    native: {
      format: 'rop5-remaining-native-v1',
      source: { format: 'rop5-form-source-v1', forms: sourceForms },
      forms: [{
        formId: 30, layout: [layoutRow()], hits: [{ x: 1, y: 1, target: 0 }],
        frames: [{ tick: 0, ops: [] }], driver: null, settled: null,
      }],
    },
    visual: {
      format: 'rop5-remaining-visual-v1', ok: true,
      frames: [{ formId: 30, tick: 0, ops: 0 }], startupFrames: [],
    },
  };
}
/** @param {string} file @param {any} value @returns {void} */
function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value)}\n`, 'utf8');
}
/** @param {(docs: any) => void} [mutate] @returns {string} */
function makeReviewDir(mutate) {
  const docs = validDocs();
  if (mutate) mutate(docs);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rop5-remaining-report-'));
  writeJson(path.join(dir, 'summary.json'), docs.summary);
  writeJson(path.join(dir, 'native.json'), docs.native);
  writeJson(path.join(dir, 'visual', 'visual.json'), docs.visual);
  for (const kind of ['ref', 'web', 'diff']) {
    fs.writeFileSync(path.join(dir, 'visual', `${kind}-30-0.png`), PNG);
  }
  return dir;
}
/** @param {string} html @returns {{ embedded: string, data: any }} */
function embeddedReport(html) {
  const open = html.indexOf(DATA_OPEN);
  if (open < 0) throw new Error('embedded report data opening tag missing');
  const start = open + DATA_OPEN.length;
  const embedded = html.slice(start, html.indexOf('</script>', start));
  return { embedded, data: JSON.parse(embedded) };
}
test('serializeInlineJson escapes script-breakout characters and round-trips', () => {
  const value = { text: '</script> & <b>' + String.fromCharCode(0x2028, 0x2029) };
  const out = serializeInlineJson(value);
  assert.ok(!out.includes('<') && !out.includes('>') && !out.includes('&'));
  assert.ok(out.includes('\\u003c/script\\u003e'));
  assert.ok(out.includes('\\u2028') && out.includes('\\u2029'));
  assert.deepEqual(JSON.parse(out), value);
  assert.throws(() => serializeInlineJson(undefined), /not JSON-serializable/);
});
test('generateReport embeds safe deduped form-30 JSON and refuses stale overwrite', () => {
  const dir = makeReviewDir();
  try {
    const result = generateReport(dir);
    assert.deepEqual(
      { forms: result.forms, images: result.images, failures: result.failures },
      { forms: 1, images: 1, failures: 1 },
    );
    assert.equal(result.outPath, path.join(dir, 'report.html'));
    const html = fs.readFileSync(result.outPath, 'utf8');
    const { embedded, data } = embeddedReport(html);
    assert.ok(!embedded.includes('</script>') && !embedded.includes(SENTINEL));
    assert.ok(embedded.includes('\\u003c/script\\u003e'));
    assert.equal(data.format, 'rop5-remaining-report-v1');
    assert.deepEqual(data.failures, [SENTINEL]);
    assert.deepEqual(data.images, [PNG.toString('base64')]);
    assert.equal(data.forms.length, 1);
    assert.equal(data.forms[0].id, 30);
    const frame = data.forms[0].genericFrames[0];
    assert.deepEqual(
      [frame.tick, frame.ops, frame.ref, frame.web, frame.diff, frame.dimOnly],
      [0, 0, 0, 0, 0, false],
    );
    assert.throws(() => generateReport(dir), /stale report already exists/);
    assert.equal(fs.readFileSync(result.outPath, 'utf8'), html);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
test('generateReport sets frame dimOnly only for the exact full-screen translucent rect', () => {
  const cases = [
    ['exact dim rect', dimOp(), true],
    ['partial box', dimOp({ box: [0, 0, 480, 640] }), false],
    ['opaque rect', dimOp({ alpha: 255 }), false],
  ];
  for (const [label, op, expected] of cases) {
    const dir = makeReviewDir((docs) => {
      docs.native.forms[0].frames[0].ops = [op];
      docs.visual.frames[0].ops = 1;
    });
    try {
      const result = generateReport(dir);
      const html = fs.readFileSync(result.outPath, 'utf8');
      const { data } = embeddedReport(html);
      assert.equal(data.forms[0].genericFrames[0].dimOnly, expected, label);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});
test('generateReport fails when a required PNG is missing', () => {
  const dir = makeReviewDir();
  try {
    fs.rmSync(path.join(dir, 'visual', 'diff-30-0.png'));
    assert.throws(() => generateReport(dir), /missing required image visual\/diff-30-0\.png/);
    assert.equal(fs.existsSync(path.join(dir, 'report.html')), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
test('generateReport fails an invalid hit target and an invalid frame tick', () => {
  const cases = [
    [(docs) => { docs.native.forms[0].hits[0].target = 99; }, /target 99 out of range/],
    [(docs) => { docs.native.forms[0].frames[0].tick = 1; }, /frame ticks must be \[0\]/],
  ];
  for (const [mutate, pattern] of cases) {
    const dir = makeReviewDir(mutate);
    try {
      assert.throws(() => generateReport(dir), pattern);
      assert.equal(fs.existsSync(path.join(dir, 'report.html')), false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});
