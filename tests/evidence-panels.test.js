/** Evidence-only panel visibility policy (Workstream 2).
 *
 * Behavior assertions only (hidden semantics), never literal-CSS mirroring:
 * - ordinary public play hides the duplicate read-only panels once the
 *   native notebook is available;
 * - existing ?inspect=1 diagnostic mode keeps them mounted/readable;
 * - native-unavailable fallback keeps them visible;
 * - public first render starts hidden so boot never flashes them, while
 *   genuine save-slot management stays visible.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { shouldShowEvidencePanels } from '../src/ui/evidence-panels.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

test('ordinary public play hides evidence panels once native is capable', () => {
  assert.equal(shouldShowEvidencePanels('', true), false);
  assert.equal(shouldShowEvidencePanels('?foo=1', true), false);
});

test('inspect diagnostic mode keeps evidence panels readable', () => {
  assert.equal(shouldShowEvidencePanels('?inspect=1', true), true);
  assert.equal(shouldShowEvidencePanels('?inspect', true), true);
  assert.equal(shouldShowEvidencePanels('?foo=1&inspect=1', true), true);
});

test('native-unavailable fallback keeps evidence panels visible', () => {
  assert.equal(shouldShowEvidencePanels('', false), true);
  assert.equal(shouldShowEvidencePanels('?inspect=1', false), true);
});

test('no test-only capability probe remains; policy stays a pure function', () => {
  const helper = fs.readFileSync(join(ROOT, 'src', 'ui', 'evidence-panels.js'), 'utf8');
  assert.ok(!helper.includes('nativeEvidenceCapable'), 'test-only nativeEvidenceCapable probe removed');
  assert.ok(helper.includes('shouldShowEvidencePanels(search, nativeCapable = true)'), 'policy signature keeps nativeCapable default');
});

test('public first render starts evidence panels hidden without touching genuine controls', () => {
  const html = fs.readFileSync(join(ROOT, 'public', 'index.html'), 'utf8');
  const hiddenFlag = (id) => {
    const at = html.indexOf(`id="${id}"`);
    assert.ok(at >= 0, `${id} present`);
    const end = html.indexOf('>', at);
    assert.ok(end > at, `${id} tag closes`);
    return html.slice(at, end).includes('hidden');
  };
  // Evidence-only duplicates start hidden so boot never flashes them.
  for (const id of ['panel-profile', 'panel-inventory', 'panel-transfer', 'panel-chars', 'panel-keywords']) {
    assert.equal(hiddenFlag(id), true, `${id} starts hidden`);
  }
  // Genuine save-slot management stays visible; native-owned layers keep
  // their existing hidden ownership.
  assert.equal(hiddenFlag('panel-saves'), false, 'panel-saves stays visible');
  for (const id of ['panel-choice', 'panel-popup', 'panel-notice', 'panel-minigame']) {
    assert.equal(hiddenFlag(id), true, `${id} keeps existing hidden ownership`);
  }
});

test('app wires evidence visibility through hidden without clearing mounted data', () => {
  const app = fs.readFileSync(join(ROOT, 'src', 'app.js'), 'utf8');
  assert.ok(app.includes('shouldShowEvidencePanels(location.search'), 'app reads the policy from location.search');
  assert.ok(
    app.includes('shouldShowEvidencePanels(location.search, nativeMenuArtAvailable())'),
    'app feeds the real nativeMenuArtAvailable() probe into the policy',
  );
  assert.ok(!app.includes('nativeEvidenceCapable'), 'app never uses the removed test-only probe');
  // Every evidence panel toggles hidden from the same policy signal while
  // its mount* call stays intact (data never cleared).
  for (const stmt of [
    'panelInventory.hidden = !showEvidence',
    'panelTransfer.hidden = model === null || !showEvidence',
    'panelChars.hidden = !showEvidence',
    'panelKeywords.hidden = !showEvidence',
    'panelProfile.hidden = !showEvidence',
  ]) {
    assert.ok(app.includes(stmt), `app wires ${stmt}`);
  }
  for (const mount of ['mountInventory(', 'mountTransfer(', 'mountCharacters(', 'mountKeywords(', 'mountProfile(']) {
    assert.ok(app.includes(mount), `app still mounts ${mount}`);
  }
  // Genuine save-slot management is never gated by the evidence policy.
  assert.ok(app.includes('panelSaves.hidden = false'), 'saves stay owned by the game screen');
  assert.ok(!app.includes('panelSaves.hidden = !showEvidence'), 'evidence policy never touches saves');
});
