// @ts-check
/**
 * Regression: CLI playthrough snapshots must use the UI manager surface
 * (960x640), not the top form's 800-wide header as `designSurface`.
 */
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { runFormProbe } from '../../../tools/diff-harness/rop5_form_probe.mjs';
import { createLiveBootHarness, runWebScenario } from '../../../tools/diff-harness/rop5_web_trace.mjs';

test('playthrough snapshot surface is cflUi.surface 960x640 with actual nodes', async (t) => {
  const snapshotsDir = mkdtempSync(path.join(tmpdir(), 'rop5-audit-capture-'));
  t.after(() => rmSync(snapshotsDir, { recursive: true, force: true }));
  const trace = await runWebScenario('ingame_qte_draw', { playthrough: true, snapshotsDir });
  assert.equal(trace.status, 'ok');
  const snapshot = JSON.parse(readFileSync(path.join(snapshotsDir, 'ingame_qte_draw.json'), 'utf8'));
  assert.deepEqual(snapshot.surface, { width: 960, height: 640 });
  assert.equal(snapshot.runtime.surfaceSource, 'cflUi.surface');
  assert.equal(snapshot.runtime.scenario, 'ingame_qte_draw');
  assert.equal(snapshot.runtime.capture, 'playthrough-end');
  assert.ok(Array.isArray(snapshot.nodes) && snapshot.nodes.length > 0);
  assert.ok(snapshot.nodes.every((n) => n.rect && [n.rect.x, n.rect.y, n.rect.w, n.rect.h].every(Number.isFinite)));
});

test('form-probe snapshot for scenario 28/29 is tagged form-probe-end with nodes for both forms', async (t) => {
  const snapshotsDir = mkdtempSync(path.join(tmpdir(), 'rop5-audit-capture-'));
  t.after(() => rmSync(snapshotsDir, { recursive: true, force: true }));
  const trace = await runWebScenario('ingame_item_info_popups_28_29', { snapshotsDir });
  assert.equal(trace.status, 'ok');
  const snapshot = JSON.parse(readFileSync(path.join(snapshotsDir, 'ingame_item_info_popups_28_29.json'), 'utf8'));
  assert.equal(snapshot.runtime.capture, 'form-probe-end');
  assert.equal(snapshot.runtime.scenario, 'ingame_item_info_popups_28_29');
  const formIds = new Set(snapshot.nodes.map((n) => n.formId));
  assert.ok(formIds.has(28));
  assert.ok(formIds.has(29));
});

test('rawImagesFor retains pre-reconciliation SET18:19 digit blits for final 137', async () => {
  const harness = createLiveBootHarness({ captureRawImages: true });
  try {
    const frames = await runFormProbe(harness, 'collection_theater_57');
    const frame = frames[0];
    const rawImages = harness.rawImagesFor(frame.ops);
    assert.ok(Array.isArray(rawImages));
    const digits = rawImages.filter((op) => op.kind === 'image' && op.setNo === 18 && op.imgNo === 19 && op.y === 608 && op.x >= 912);
    assert.deepEqual(digits.map((op) => op.x), [916, 928, 940]);
    assert.equal(digits.map((op) => Math.round(op.srcRect[0] / op.srcRect[2])).join(''), '137');
    assert.ok(frame.ops.some((op) => op.kind === 'number' && op.value === 137 && (op.box?.[0] ?? op.x) === 974));
    const emptyOps = harness.drainOps();
    assert.deepEqual(harness.rawImagesFor(emptyOps), []);
    assert.equal(harness.rawImagesFor([]), undefined);
    assert.equal(harness.rawImagesFor(frame.ops), rawImages);
  } finally {
    harness.dispose();
  }
});
